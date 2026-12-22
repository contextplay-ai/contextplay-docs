# Node.js app 4: one agent with two tools

**Do** · Beginner · 10 minutes · Node.js 20 or later and `my-app/helpers.mjs` from app 2 · offline

A visitor asks two things at once: when Orbit opens and what a ticket costs. The agent needs both tools, one after the other. You tell it to use one tool only. Where does the difference show up: in one call, or in the whole run?

Everything on this page runs on your machine with synthetic data and a deterministic stand-in for the model. There is no server, no network and no model key.

## What you will do

- Write an agent that loops, picking one tool per turn until it finishes.
- Replay an edit to the step that picks tools, in prompt scope on two different turns and in workflow scope.
- See an edit change which tools run and how many times.
- Record one observation event for each model call, with a turn number on each `decide` call.

## Before you begin

Finish [Before you begin](example-node.md#before-you-begin) on the index page. You also need `my-app/helpers.mjs` from [app 2](example-node-rag.md#the-shared-helper-file). This page builds on the agent in [app 3](example-node-one-tool.md). Run every command from `museum-node`.

## The app

The agent now has two tools and a loop. On each turn the model picks the next tool, or decides it has finished. A turn is one pass of the loop: one `decide` call and, if the model names a tool, one tool call. Turn is the one new word on this page. The question needs both tools, so the agent chains them.

Save this as `my-app/4-agent-tools.mjs`.

```js
// Example 4: one agent, two tools, a loop. Synthetic catalog, deterministic stand-in model, offline.
import { fileURLToPath } from "node:url";

const catalog = { Orbit: { hours: "10:30 in Hall B", ticket: 12 }, Tides: { hours: "14:00 in Hall A", ticket: 8 } };

export const toolLog = [];

export const tools = {
  lookupHours(exhibit) {
    toolLog.push(`lookupHours(${exhibit})`);
    return `${exhibit} opens at ${catalog[exhibit].hours}.`;
  },
  lookupTicket(exhibit) {
    toolLog.push(`lookupTicket(${exhibit})`);
    return `A ticket for ${exhibit} costs ${catalog[exhibit].ticket} credits.`;
  },
};

export const context = {
  decide: { instruction: "Call every tool the question needs, one per turn, then finish." },
  answer: { instruction: "Answer with the notes." },
};

export function buildRequest(step, recipe, input) {
  if (step === "decide") {
    return { instruction: recipe.instruction, question: input.question, notes: [...input.notes], tools: Object.keys(tools) };
  }
  return { instruction: recipe.instruction, question: input.question, notes: [...input.notes] };
}

// The stand-in model. decide picks the next tool from the question and the notes so far.
export function callModel(step, request) {
  if (step === "decide") {
    const wanted = [];
    if (/open/.test(request.question)) wanted.push("lookupHours");
    if (/cost/.test(request.question) && !/lookupHours only/.test(request.instruction)) wanted.push("lookupTicket");
    const next = wanted[request.notes.length];
    if (!next) return { tool: "finish" };
    return { tool: next, argument: /Orbit|Tides/.exec(request.question)[0] };
  }
  const opening = /Begin with "([^"]*)"/.exec(request.instruction);
  return (opening ? opening[1] + " " : "") + request.notes.join(" ");
}

// The agent loop: decide, run the tool, keep the result as a note, repeat until finish.
export function flow(entry, call) {
  const notes = [];
  for (let turn = 1; turn <= 4; turn++) {
    const action = call("decide", { question: entry.question, notes });
    if (action.tool === "finish") break;
    notes.push(tools[action.tool](action.argument));
  }
  return call("answer", { question: entry.question, notes });
}

export function run(entry) {
  return flow(entry, (step, input) => callModel(step, buildRequest(step, context[step], input)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log("answer:", run({ question: "When does Orbit open and what does a ticket cost?" }));
  console.log("tool calls:", toolLog);
}
```

## Step by step

What is new:

1. There are two tools, `lookupHours` and `lookupTicket`. Both read the same synthetic catalog.
2. `flow` is a loop. Each pass is one turn. It runs `decide`, and if the model names a tool, it runs that tool and keeps the result in `notes`. When the model returns `{ tool: "finish" }`, the loop ends and `answer` runs. The loop stops after four turns at most.
3. The `decide` request now carries `notes`, the tool results so far. That is how the model knows what it has already done. `[...input.notes]` copies the list, so a later `notes.push` cannot change a request that was already sent.
4. The `decide` stand-in builds a list of wanted tools. It wants `lookupHours` if the question contains `open`. It wants `lookupTicket` if the question contains `cost`, unless the instruction says `lookupHours only`. It returns the wanted tool at position `notes.length`, or `finish` when the list is used up.
5. The `decide` step runs several times in one app run. It is still one step with one instruction.

## Where ContextPlay comes in

Save this as `my-app/4-agent-tools.contextplay.mjs`. `4-agent-tools.mjs` does not change.

```js
import { Experiment } from "contextplay";
import { observer, show } from "./helpers.mjs";
import { buildRequest, callModel, context, flow, toolLog, tools } from "./4-agent-tools.mjs";

const entry = { question: "When does Orbit open and what does a ticket cost?" };
const experiment = new Experiment(context, buildRequest, callModel, flow);
const edit = { step: "decide", field: "instruction", value: "Call lookupHours only, then finish." };

// Prompt scope, first turn: no notes yet.
const firstTurn = { step: "decide", inputs: { question: entry.question, notes: [] } };
show("prompt scope, decide turn 1", experiment.run("prompt", edit, { snapshot: firstTurn, compare: true }));

// Prompt scope, second turn: the saved input holds the note from the first tool.
const secondTurn = { step: "decide", inputs: { question: entry.question, notes: ["Orbit opens at 10:30 in Hall B."] } };
show("prompt scope, decide turn 2", experiment.run("prompt", edit, { snapshot: secondTurn, compare: true }));
console.log("  tool calls:", toolLog.length);

// Workflow scope: each arm runs the whole loop.
const full = experiment.run("workflow", edit, { entry, compare: true });
show("workflow scope", full);
console.log("  tool calls:", toolLog);

// Observation: the same loop with awaited model calls.
toolLog.length = 0;
const observed = observer(context, buildRequest, callModel);
const answer = await observed.run("museum-4", async () => {
  const notes = [];
  for (let turn = 1; turn <= 4; turn++) {
    const action = await observed.call("decide", { question: entry.question, notes }, turn);
    if (action.tool === "finish") break;
    notes.push(tools[action.tool](action.argument));
  }
  return observed.call("answer", { question: entry.question, notes });
});
console.log("observation");
console.log("  answer:", answer);
await observed.print();
```

The lines added, and what each one does.

| Line | What it does |
| --- | --- |
| `const edit = {...}` | This time the edit is on `decide`, the step that picks tools. It tells the agent to use one tool |
| `const firstTurn = {...}` | A saved input for the first `decide` call: the question and no notes |
| `const secondTurn = {...}` | A saved input for the second `decide` call: the question and the first tool result |
| The two `experiment.run("prompt", ...)` lines | Prompt scope tests one call. A step that runs three times has three possible saved inputs, and you choose which one to test |
| `experiment.run("workflow", ...)` | Runs the whole loop in each arm |
| `observed.call("decide", {...}, turn)` | The third argument sets the event's `turn`, so the three `decide` events can be told apart |

## Run it

Run the app first, without ContextPlay.

```sh
node my-app/4-agent-tools.mjs
```

```text
answer: Orbit opens at 10:30 in Hall B. A ticket for Orbit costs 12 credits.
tool calls: [ 'lookupHours(Orbit)', 'lookupTicket(Orbit)' ]
```

What this shows. The agent took three turns: hours, ticket, finish. Then `answer` joined the two notes.

## Try one edit

This time the edit is on `decide`, the step that picks tools. The file runs it in prompt scope on turn 1, in prompt scope on turn 2, then in workflow scope.

| Arm | `decide` instruction | Scopes run |
| --- | --- | --- |
| Baseline | `Call every tool the question needs, one per turn, then finish.` | Prompt on turn 1, prompt on turn 2, workflow |
| Candidate | `Call lookupHours only, then finish.` | Prompt on turn 1, prompt on turn 2, workflow |

Run the ContextPlay file.

```sh
node my-app/4-agent-tools.contextplay.mjs
```

```text
prompt scope, decide turn 1
  baseline:  {"tool":"lookupHours","argument":"Orbit"}
  candidate: {"tool":"lookupHours","argument":"Orbit"}
  baseline steps:  decide
  candidate steps: decide
  edited step ran: true
prompt scope, decide turn 2
  baseline:  {"tool":"lookupTicket","argument":"Orbit"}
  candidate: {"tool":"finish"}
  baseline steps:  decide
  candidate steps: decide
  edited step ran: true
  tool calls: 0
workflow scope
  baseline:  "Orbit opens at 10:30 in Hall B. A ticket for Orbit costs 12 credits."
  candidate: "Orbit opens at 10:30 in Hall B."
  baseline steps:  decide > decide > decide > answer
  candidate steps: decide > decide > answer
  edited step ran: true
  tool calls: [ 'lookupHours(Orbit)', 'lookupTicket(Orbit)', 'lookupHours(Orbit)' ]
observation
  answer: Orbit opens at 10:30 in Hall B. A ticket for Orbit costs 12 credits.
  decide turn 1 complete metadata 64400637b28a
  decide turn 2 complete metadata 82523c90d087
  decide turn 3 complete metadata d0ba25aee2d5
  answer turn 1 complete metadata af3ba8444273
  events: 4 delivered: 4
```

What this shows.

- Prompt scope on turn 1 shows no difference. Both arms ask for `lookupHours`. If you stopped here, you would think the edit does nothing.
- Prompt scope on turn 2 shows the difference in one call. The baseline asks for `lookupTicket`. The candidate returns `finish`. In prompt scope the `result` is the model's response for that one call, which here is an object.
- Workflow scope shows what the difference does to the app. The candidate arm took one turn fewer, called one tool instead of two, and gave a shorter answer.
- The tool log for the workflow comparison has three entries: two from the baseline arm and one from the candidate arm. An edit can change which tools run and how many times.
- Observation recorded four events for four model calls. The `turn` values 1, 2 and 3 mark the three `decide` calls.

| Question | Scope that answers it |
| --- | --- |
| What does this one call return with the new instruction? | Prompt |
| Does the agent take a different path with the new instruction? | Workflow |
| What is the final answer with the new instruction? | Workflow |

## If something went wrong

If Node.js says it cannot find `helpers.mjs`, save the file from [app 2](example-node-rag.md#the-shared-helper-file) under that exact name in `my-app`. For every other error, see the [troubleshooting table on the index page](example-node.md#if-something-went-wrong).

## What you learned

- A step that runs several times has several possible saved inputs. Pick the turn you want to test.
- Prompt scope on one turn can show no difference while the whole run changes. Workflow scope shows what the edit does to the app.
- An edit can change which tools run and how many times.
- Every model here is a stand-in. See [what the series proves and what it does not](example-node.md#what-the-series-proves-and-what-it-does-not).

## Next

- Previous: [App 3: one agent with one tool](example-node-one-tool.md)
- Next: [App 5: two agents with four tools](example-node-multi-agent.md)
- [Node.js index and setup](example-node.md)

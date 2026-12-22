# Node.js app 5: two agents with four tools

**Do** · Beginner · 10 minutes · Node.js 20 or later and `my-app/helpers.mjs` from app 2 · offline

A researcher agent gathers the facts. A writer agent turns them into a reply. You edit the researcher, and the final answer changes, even though the writer's instruction did not. How do you see why?

Everything on this page runs on your machine with synthetic data and a deterministic stand-in for the model. There is no server, no network and no model key.

## What you will do

- Write a team of two agents, each with its own two tools.
- Replay an edit to the writer in prompt scope and in workflow scope.
- Replay an edit to the researcher in workflow scope, and prove that the writer received a different request.
- Record one observation event for each model call of both agents.

## Before you begin

Finish [Before you begin](example-node.md#before-you-begin) on the index page. You also need `my-app/helpers.mjs` from [app 2](example-node-rag.md#the-shared-helper-file). This page reuses the agent loop from [app 4](example-node-many-tools.md). Run every command from `museum-node`.

## The app

Two agents work in sequence. A researcher gathers facts with two lookup tools. A writer turns the research into a reply with two wording tools. What the researcher passes to the writer is the [handoff](glossary.md#core-ideas).

Save this as `my-app/5-team.mjs`.

```js
// Example 5: two agents, each with its own tools. Synthetic data, deterministic stand-in model, offline.
import { fileURLToPath } from "node:url";

const catalog = { Orbit: { hours: "10:30 in Hall B", ticket: 12 }, Tides: { hours: "14:00 in Hall A", ticket: 8 } };

export const toolLog = [];

// Each agent owns a separate set of tools.
export const tools = {
  researcher: {
    lookupHours(exhibit) {
      toolLog.push(`researcher.lookupHours(${exhibit})`);
      return `${exhibit} opens at ${catalog[exhibit].hours}.`;
    },
    lookupTicket(exhibit) {
      toolLog.push(`researcher.lookupTicket(${exhibit})`);
      return `A ticket for ${exhibit} costs ${catalog[exhibit].ticket} credits.`;
    },
  },
  writer: {
    greeting(audience) {
      toolLog.push(`writer.greeting(${audience})`);
      return `Hello, ${audience}.`;
    },
    signOff() {
      toolLog.push("writer.signOff()");
      return "Enjoy your visit.";
    },
  },
};

export const context = {
  researcher: { instruction: "Call every tool the question needs, one per turn, then finish with the notes." },
  writer: { instruction: "Greet the visitor, then give the research." },
};

export function buildRequest(step, recipe, input) {
  return { instruction: recipe.instruction, task: input.task, notes: [...input.notes], tools: Object.keys(tools[step]) };
}

// The stand-in model. Each agent picks its next tool, or finishes with a text.
export function callModel(step, request) {
  if (step === "researcher") {
    const wanted = [];
    if (/open/.test(request.task)) wanted.push("lookupHours");
    if (/cost/.test(request.task) && !/lookupHours only/.test(request.instruction)) wanted.push("lookupTicket");
    const next = wanted[request.notes.length];
    if (!next) return { tool: "finish", text: request.notes.join(" ") };
    return { tool: next, argument: /Orbit|Tides/.exec(request.task)[0] };
  }
  const wanted = ["greeting"];
  if (/sign-off/.test(request.instruction)) wanted.push("signOff");
  const next = wanted[request.notes.length];
  if (!next) return { tool: "finish", text: [request.notes[0], request.task, ...request.notes.slice(1)].join(" ") };
  return { tool: next, argument: "visitor" };
}

// One agent: loop until the model finishes. The same loop serves both agents.
function agent(name, task, call) {
  const notes = [];
  for (let turn = 1; turn <= 4; turn++) {
    const action = call(name, { task, notes });
    if (action.tool === "finish") return action.text;
    notes.push(tools[name][action.tool](action.argument));
  }
  throw new Error(`${name} did not finish`);
}

// The team: the researcher's final text is the handoff. It becomes the writer's task.
export function flow(entry, call) {
  const handoff = agent("researcher", entry.question, call);
  return agent("writer", handoff, call);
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

1. `tools` has one group for each agent. The researcher can call `lookupHours` and `lookupTicket`. The writer can call `greeting` and `signOff`. `tools[name]` selects the group, so an agent cannot call the other agent's tools.
2. `context` has one step for each agent, `researcher` and `writer`. Each agent has its own instruction.
3. `buildRequest` is the same for both agents. The request holds the instruction, the agent's `task`, its notes so far and the names of its own tools.
4. `callModel` has one branch for each agent. The researcher branch is the `decide` logic from [app 4](example-node-many-tools.md). When it finishes, it returns its notes as `text`. The writer branch always wants `greeting`, and wants `signOff` too if its instruction mentions a `sign-off`. When it finishes, it returns the greeting, then the task, then any other notes.
5. `agent(name, task, call)` is the loop from app 4, shared by both agents. It returns the finishing text.
6. `flow` runs the researcher with the question as its task. The researcher's text is the handoff. `flow` then runs the writer with the handoff as its task.

## Where ContextPlay comes in

Save this as `my-app/5-team.contextplay.mjs`. `5-team.mjs` does not change.

```js
import { Experiment, digest } from "contextplay";
import { observer, show } from "./helpers.mjs";
import { buildRequest, callModel, context, flow, toolLog, tools } from "./5-team.mjs";

const entry = { question: "When does Orbit open and what does a ticket cost?" };
const experiment = new Experiment(context, buildRequest, callModel, flow);
const handoff = "Orbit opens at 10:30 in Hall B. A ticket for Orbit costs 12 credits.";

// Edit 1: the writer. Prompt scope uses the writer's last turn as the saved input.
const writerEdit = { step: "writer", field: "instruction", value: "Greet the visitor, give the research, then add a sign-off." };
const lastTurn = { step: "writer", inputs: { task: handoff, notes: ["Hello, visitor."] } };
show("writer edit, prompt scope", experiment.run("prompt", writerEdit, { snapshot: lastTurn, compare: true }));
console.log("  tool calls:", toolLog.length);

const writerFull = experiment.run("workflow", writerEdit, { entry, compare: true });
show("writer edit, workflow scope", writerFull);
console.log("  tool calls:", toolLog.length, "last:", toolLog.at(-1));

// Edit 2: the researcher. The handoff changes, so the writer's request changes too.
toolLog.length = 0;
const researcherEdit = { step: "researcher", field: "instruction", value: "Call lookupHours only, then finish with the notes." };
const researcherFull = experiment.run("workflow", researcherEdit, { entry, compare: true });
show("researcher edit, workflow scope", researcherFull);
console.log("  tool calls:", toolLog.length);
const firstWriter = arm => arm.calls.find(call => call.step === "writer").request;
console.log("  writer received the same request:",
  digest(firstWriter(researcherFull.baseline)) === digest(firstWriter(researcherFull.candidate)));

// Observation: the same team with awaited model calls.
toolLog.length = 0;
const observed = observer(context, buildRequest, callModel);
async function observedAgent(name, task) {
  const notes = [];
  for (let turn = 1; turn <= 4; turn++) {
    const action = await observed.call(name, { task, notes }, turn);
    if (action.tool === "finish") return action.text;
    notes.push(tools[name][action.tool](action.argument));
  }
  throw new Error(`${name} did not finish`);
}
const answer = await observed.run("museum-5", async () =>
  observedAgent("writer", await observedAgent("researcher", entry.question)));
console.log("observation");
console.log("  answer:", answer);
await observed.print();
```

The lines added, and what each one does.

| Line | What it does |
| --- | --- |
| `const handoff = "..."` | The researcher's finishing text from the run in [Run it](#run-it), used to build a saved input for the writer |
| `const writerEdit = {...}` | Edit 1 tells the writer to add a sign-off |
| `const lastTurn = {...}` | A saved input for the writer's second call: the handoff as its task, and the greeting already in its notes |
| `const researcherEdit = {...}` | Edit 2 tells the researcher to use one tool. The writer's instruction is not edited |
| `firstWriter(arm)` | Finds the writer's first call in an arm and returns its request |
| `digest(...) === digest(...)` | Compares the writer's first request in the two arms without printing them |
| `observedAgent` | The `agent` loop with `await`, for observation |

## Run it

Run the app first, without ContextPlay.

```sh
node my-app/5-team.mjs
```

```text
answer: Hello, visitor. Orbit opens at 10:30 in Hall B. A ticket for Orbit costs 12 credits.
tool calls: [
  'researcher.lookupHours(Orbit)',
  'researcher.lookupTicket(Orbit)',
  'writer.greeting(visitor)'
]
```

What this shows. The researcher called its two tools and finished. The writer called `greeting` and finished. The baseline writer instruction does not mention a sign-off, so `signOff` did not run.

## Try one edit

This file tries two edits, one at a time. Each comparison changes one instruction and leaves the other as it is.

| Edit | Step | Baseline instruction | Candidate instruction | Scopes run |
| --- | --- | --- | --- | --- |
| 1 | `writer` | `Greet the visitor, then give the research.` | `Greet the visitor, give the research, then add a sign-off.` | Prompt, then workflow |
| 2 | `researcher` | `Call every tool the question needs, one per turn, then finish with the notes.` | `Call lookupHours only, then finish with the notes.` | Workflow |

Run the ContextPlay file.

```sh
node my-app/5-team.contextplay.mjs
```

```text
writer edit, prompt scope
  baseline:  {"tool":"finish","text":"Hello, visitor. Orbit opens at 10:30 in Hall B. A ticket for Orbit costs 12 credits."}
  candidate: {"tool":"signOff","argument":"visitor"}
  baseline steps:  writer
  candidate steps: writer
  edited step ran: true
  tool calls: 0
writer edit, workflow scope
  baseline:  "Hello, visitor. Orbit opens at 10:30 in Hall B. A ticket for Orbit costs 12 credits."
  candidate: "Hello, visitor. Orbit opens at 10:30 in Hall B. A ticket for Orbit costs 12 credits. Enjoy your visit."
  baseline steps:  researcher > researcher > researcher > writer > writer
  candidate steps: researcher > researcher > researcher > writer > writer > writer
  edited step ran: true
  tool calls: 7 last: writer.signOff()
researcher edit, workflow scope
  baseline:  "Hello, visitor. Orbit opens at 10:30 in Hall B. A ticket for Orbit costs 12 credits."
  candidate: "Hello, visitor. Orbit opens at 10:30 in Hall B."
  baseline steps:  researcher > researcher > researcher > writer > writer
  candidate steps: researcher > researcher > writer > writer
  edited step ran: true
  tool calls: 5
  writer received the same request: false
observation
  answer: Hello, visitor. Orbit opens at 10:30 in Hall B. A ticket for Orbit costs 12 credits.
  researcher turn 1 complete metadata e2568b341992
  researcher turn 2 complete metadata c361a45e07c7
  researcher turn 3 complete metadata 9effd452b0a0
  writer turn 1 complete metadata ac7f98f26aa7
  writer turn 2 complete metadata 38130aee268c
  events: 5 delivered: 5
```

What this shows.

- Writer edit, prompt scope. One writer call ran in each arm. The baseline finishes with the reply. The candidate asks for the `signOff` tool instead. Prompt scope stops there: it does not run the tool or the writer's next turn. No tool ran.
- Writer edit, workflow scope. The candidate arm has one more `writer` call, and its final answer ends with **Enjoy your visit.** The researcher ran the same three calls in both arms. Seven tools ran: three in the baseline arm and four in the candidate arm, the last being `writer.signOff()`.
- Researcher edit, workflow scope. The edit is on the researcher, but the final answer comes from the writer, and it changed. The candidate researcher made one call fewer, so its handoff is shorter. **writer received the same request: false** confirms it: the writer's instruction is the same in both arms, and its task is not. Five tools ran: three in the baseline arm and two in the candidate arm.
- Observation. Five events for five model calls, three from the researcher and two from the writer. Three tools ran during this observed run and none has an event.

An edit to an early agent reaches a later agent through the handoff. Prompt scope on the writer cannot show that, because its saved input fixes the handoff. Workflow scope can.

## If something went wrong

If Node.js says it cannot find `helpers.mjs`, save the file from [app 2](example-node-rag.md#the-shared-helper-file) under that exact name in `my-app`. For every other error, see the [troubleshooting table on the index page](example-node.md#if-something-went-wrong).

## What you learned

- An edit to an early step can change later steps through what it passes on. Workflow scope shows that.
- Prompt scope on a later agent fixes the handoff in its saved input, so it cannot show the effect of an earlier edit.
- Comparing digests tells you whether two requests are equal without printing them.
- Every model here is a stand-in. See [what the series proves and what it does not](example-node.md#what-the-series-proves-and-what-it-does-not).

## Next

- Previous: [App 4: one agent with two tools](example-node-many-tools.md)
- [Node.js index and setup](example-node.md)
- [Examples index](examples-index.md)
- [Create a workspace and replay from the command line](cli-workspace.md)

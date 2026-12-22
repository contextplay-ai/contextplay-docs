# Node.js app 3: one agent with one tool

**Do** · Beginner · 10 minutes · Node.js 20 or later and `my-app/helpers.mjs` from app 2 · offline

The help desk now looks the hours up itself. The model asks for a tool, the app runs it, and the model answers with the result. When you replay the whole app with an edit, does the tool run again?

Everything on this page runs on your machine with synthetic data and a deterministic stand-in for the model. There is no server, no network and no model key.

## What you will do

- Write an agent with two steps and one tool.
- Replay an edit to the last step in prompt scope, where no tool runs, and in workflow scope, where the tool runs once in each arm.
- Record one observation event for each model call, and see that the tool has none.
- Ask about another exhibit by changing only the starting input.

## Before you begin

Finish [Before you begin](example-node.md#before-you-begin) on the index page. You also need `my-app/helpers.mjs` from [app 2](example-node-rag.md#the-shared-helper-file). Run every command from `museum-node`.

## The app

An [agent](glossary.md#framework-words) is a model that chooses an action, such as calling a tool, before it answers. A [tool](glossary.md#framework-words) is a function the app runs when the model asks for it. Agent and tool are the two new words on this page. This agent has one tool, which looks up opening hours.

Save this as `my-app/3-agent-tool.mjs`.

```js
// Example 3: one agent, one tool. Synthetic catalog, deterministic stand-in model, offline.
import { fileURLToPath } from "node:url";

const catalog = { Orbit: "10:30 in Hall B", Tides: "14:00 in Hall A" };

// Every tool call is logged here, so you can see when replay runs a tool.
export const toolLog = [];

export const tools = {
  lookupHours(exhibit) {
    toolLog.push(`lookupHours(${exhibit})`);
    return `${exhibit} opens at ${catalog[exhibit]}.`;
  },
};

export const context = {
  decide: { instruction: "Call lookupHours for the exhibit the visitor names." },
  answer: { instruction: "Answer with the tool result." },
};

export function buildRequest(step, recipe, input) {
  if (step === "decide") {
    return { instruction: recipe.instruction, question: input.question, tools: Object.keys(tools) };
  }
  return { instruction: recipe.instruction, question: input.question, result: input.result };
}

// The stand-in model. decide names a tool and an argument. answer writes the reply.
export function callModel(step, request) {
  if (step === "decide") {
    return { tool: "lookupHours", argument: /Orbit|Tides/.exec(request.question)[0] };
  }
  const opening = /Begin with "([^"]*)"/.exec(request.instruction);
  return (opening ? opening[1] + " " : "") + request.result;
}

// The agent: ask the model which tool to call, run the tool, ask the model to answer.
export function flow(entry, call) {
  const action = call("decide", { question: entry.question });
  const result = tools[action.tool](action.argument);
  return call("answer", { question: entry.question, result });
}

export function run(entry) {
  return flow(entry, (step, input) => callModel(step, buildRequest(step, context[step], input)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log("answer:", run({ question: "When does Orbit open?" }));
  console.log("tool calls:", toolLog);
}
```

## Step by step

What is new:

1. `catalog` is the data the tool reads. `tools.lookupHours(exhibit)` returns a sentence built from it. Each call also appends a line to `toolLog`.
2. `context` has two steps. `decide` is the model call that picks a tool. `answer` is the model call that writes the reply. Each step has its own instruction, so each can be edited alone.
3. `buildRequest` builds a different request for each step. The `decide` request lists the tool names. The `answer` request carries the tool result. A tool result is context too: the model receives it.
4. `callModel` handles both steps. For `decide` it returns an object, `{ tool, argument }`. It finds the exhibit name in the question. For `answer` it returns the tool result, with the `Begin with` rule from [app 1](example-node-simple-prompt.md).
5. `flow` is the agent. It runs `decide`, runs the tool the model named, then runs `answer` with the result.

## Where ContextPlay comes in

Save this as `my-app/3-agent-tool.contextplay.mjs`. `3-agent-tool.mjs` does not change.

```js
import { Experiment } from "contextplay";
import { observer, show } from "./helpers.mjs";
import { buildRequest, callModel, context, flow, toolLog, tools } from "./3-agent-tool.mjs";

const entry = { question: "When does Orbit open?" };
const experiment = new Experiment(context, buildRequest, callModel, flow);
const edit = { step: "answer", field: "instruction", value: 'Answer with the tool result. Begin with "Today:".' };

// Prompt scope: the saved input holds a tool result recorded earlier. No tool runs.
const saved = { step: "answer", inputs: { question: entry.question, result: "Orbit opens at 10:30 in Hall B." } };
const single = experiment.run("prompt", edit, { snapshot: saved, compare: true });
show("prompt scope", single);
console.log("  tool calls:", toolLog.length);

// Workflow scope: each arm runs the agent from the question, so each arm calls the tool.
const full = experiment.run("workflow", edit, { entry, compare: true });
show("workflow scope", full);
console.log("  tool calls:", toolLog);

// Observation: the same agent with awaited model calls.
toolLog.length = 0;
const observed = observer(context, buildRequest, callModel);
const answer = await observed.run("museum-3", async () => {
  const action = await observed.call("decide", { question: entry.question });
  const result = tools[action.tool](action.argument);
  return observed.call("answer", { question: entry.question, result });
});
console.log("observation");
console.log("  answer:", answer);
console.log("  tool calls:", toolLog);
await observed.print();
```

The lines added, and what each one does.

| Line | What it does |
| --- | --- |
| `new Experiment(context, buildRequest, callModel, flow)` | The same single line. The tool is not passed to the SDK. It stays inside `flow` |
| `const edit = {...}` | Edits the `answer` step. The `decide` step keeps its instruction |
| `const saved = {...}` | The saved input for `answer`: the question and a tool result. You supply the tool result, so no tool has to run |
| `experiment.run("workflow", ...)` | Runs the whole agent in each arm |
| The `async` block after `observed.run` | The same three lines as `flow`, with `await` in front of each model call. Observation needs an asynchronous client, and `flow` is synchronous, so the three lines are written twice |

## Run it

Run the app first, without ContextPlay.

```sh
node my-app/3-agent-tool.mjs
```

```text
answer: Orbit opens at 10:30 in Hall B.
tool calls: [ 'lookupHours(Orbit)' ]
```

What this shows. The model asked for `lookupHours` with `Orbit`, the app ran the tool once, and the model answered with the result.

## Try one edit

The edit is on the `answer` step. The `decide` step keeps its instruction. The file runs the edit in prompt scope, then in workflow scope.

| Arm | `answer` instruction | Scopes run |
| --- | --- | --- |
| Baseline | `Answer with the tool result.` | Prompt, then workflow |
| Candidate | `Answer with the tool result. Begin with "Today:".` | Prompt, then workflow |

Run the ContextPlay file.

```sh
node my-app/3-agent-tool.contextplay.mjs
```

```text
prompt scope
  baseline:  "Orbit opens at 10:30 in Hall B."
  candidate: "Today: Orbit opens at 10:30 in Hall B."
  baseline steps:  answer
  candidate steps: answer
  edited step ran: true
  tool calls: 0
workflow scope
  baseline:  "Orbit opens at 10:30 in Hall B."
  candidate: "Today: Orbit opens at 10:30 in Hall B."
  baseline steps:  decide > answer
  candidate steps: decide > answer
  edited step ran: true
  tool calls: [ 'lookupHours(Orbit)', 'lookupHours(Orbit)' ]
observation
  answer: Orbit opens at 10:30 in Hall B.
  tool calls: [ 'lookupHours(Orbit)' ]
  decide turn 1 complete metadata 13b9eda417e3
  answer turn 1 complete metadata b8d8bb0b30df
  events: 2 delivered: 2
```

What this shows.

- Prompt scope ran `answer` alone. `tool calls` is **0**: the tool result came from the saved input.
- Workflow scope ran `decide`, the tool and `answer` in each arm. The tool log has two entries, one for the baseline arm and one for the candidate arm.
- Both scopes give the same pair of answers here, because the edit is on the last step and the tool returns the same sentence each time.
- Observation recorded two events, one for each model call. The tool ran once and has no event.

This is what a workflow replay does with tools in `Experiment`: it runs them for real, once in each arm. `Experiment` does not record, stub or skip them. That is safe for a tool that reads data. For a tool with a side effect, such as sending a message, replace it with a function that stages the action before you run a workflow comparison. Use prompt scope when you want no tool to run at all.

### Ask about another exhibit

The catalog in this app also holds `Tides`. Save this as `my-app/try-tides.mjs`.

```js
import { Experiment } from "contextplay";
import { show } from "./helpers.mjs";
import { buildRequest, callModel, context, flow, toolLog } from "./3-agent-tool.mjs";

const experiment = new Experiment(context, buildRequest, callModel, flow);
const edit = { step: "answer", field: "instruction", value: 'Answer with the tool result. Begin with "Today:".' };
show("Tides", experiment.run("workflow", edit, { entry: { question: "When does Tides open?" }, compare: true }));
console.log("  tool calls:", toolLog);
```

```sh
node my-app/try-tides.mjs
```

```text
Tides
  baseline:  "Tides opens at 14:00 in Hall A."
  candidate: "Today: Tides opens at 14:00 in Hall A."
  baseline steps:  decide > answer
  candidate steps: decide > answer
  edited step ran: true
  tool calls: [ 'lookupHours(Tides)', 'lookupHours(Tides)' ]
```

The same edit, a different starting input. Workflow scope needs a new `entry` and nothing else, because the agent looks up the fact itself.

## If something went wrong

If Node.js says it cannot find `helpers.mjs`, save the file from [app 2](example-node-rag.md#the-shared-helper-file) under that exact name in `my-app`. For every other error, see the [troubleshooting table on the index page](example-node.md#if-something-went-wrong).

## What you learned

- A tool result is context: it is inside the request the model receives.
- Prompt scope runs one model call with a saved input. No tool runs.
- Workflow scope runs the whole flow in each arm. Tools run for real, once in each arm.
- `Lab` records the model calls and not the tool.
- Every model here is a stand-in. See [what the series proves and what it does not](example-node.md#what-the-series-proves-and-what-it-does-not).

## Next

- Previous: [App 2: retrieval before the answer](example-node-rag.md)
- Next: [App 4: one agent with two tools](example-node-many-tools.md)
- [Node.js index and setup](example-node.md)

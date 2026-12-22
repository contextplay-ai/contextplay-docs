# Node.js: five apps from one prompt to a team of agents

**Beginner** · 60 minutes · Node.js 20 or later, npm · offline

A museum help desk answers one question: when does the Orbit exhibit open? The first version is one model call. The last version is two agents with four tools. At each size, how do you change what one call is told, run it again, and compare the two answers without touching the app code?

Everything on this page runs on your machine with synthetic data and a deterministic stand-in for the model. There is no server, account or model key. The `npm install` step is the one step that uses the network.

## What you will do

- Build five small apps in plain JavaScript: a single prompt, retrieval, one agent with one tool, one agent with two tools, and two agents with four tools.
- Add ContextPlay to each app with the published `contextplay@0.1.0` package and see the exact lines added.
- Change **Orbit opens at 10:30 in Hall B.** into **Today: Orbit opens at 10:30 in Hall B.** by editing an instruction, not the code.
- Compare each edit in prompt scope and, where the app has more than one step, in workflow scope.
- See what a workflow replay does with tools: **tool calls: [ 'lookupHours(Orbit)', 'lookupHours(Orbit)' ]**, one real call per arm.
- Record observation events for each app and read every field.

## Before you begin

You need Node.js 20 or later and npm. You do not need the examples repository, Python or Rust for this page. The commands here were run with Node.js 26.15.0.

Make a new project directory, add a `my-app` folder for the source files, and install the SDK.

```sh
mkdir museum-node
cd museum-node
mkdir my-app
npm install contextplay@0.1.0
node -p "require('./node_modules/contextplay/package.json').version"
```

```text
0.1.0
```

![Terminal showing this command and its output](screenshots/term-2306eb8f64d0.png)

`npm install` also prints a line such as `added 1 package`. The package has no dependencies of its own. The last command is a **Check**: it prints the installed version.

Run every command on this page from `museum-node`.

### What the Node.js SDK can and cannot do

This page uses two classes from the package: `Experiment` for replay and `Lab` for observation. The facts below are about those two classes. They come from the type declarations in the installed package, `node_modules/contextplay/dist/index.d.ts`, and from the runs on this page.

| Feature | Supported | Evidence |
| --- | --- | --- |
| Replay in prompt scope | Yes | `Experiment.run("prompt", ...)` |
| Replay in workflow scope | Yes | `Experiment.run("workflow", ...)` |
| Asynchronous model calls inside an `Experiment` | No | An `async` function fails with `infer must be a synchronous callback` |
| A tool concept in `Experiment` | No | `Experiment` takes a release, `render`, `infer` and `workflow`. Tools are ordinary code inside `workflow` |
| Observation of model calls | Yes | `Lab.wrap` records one event for each `generate` call |
| Observation of tools or retrievers with `Lab` | No | `Lab` has `run`, `observe`, `wrap` and `wrapStream`. None of them takes a tool |
| Framework adapters | No | No file in the package mentions LangChain or LangGraph. You pass your own functions |

The package exports more than these two classes, for example `ProviderReplayVault` for approved capture of provider requests and `ManifestCache` for signed releases. This page does not use or test them.

Four terms appear on every example.

- Context is what a model call is told: here, an instruction.
- An edit is one change to the context: one field of one step gets a new value.
- Replay runs a call again with an edit applied. The run without the edit is the baseline arm. The run with the edit is the candidate arm. An arm is one of those two runs.
- Scope says how much runs. Prompt scope runs one model call alone. Workflow scope runs the whole app from its starting input.

## Example 1: a single prompt

One model call. The app gets a question and a fact, and the model writes the answer.

### 1.1 Write the app

Save this as `my-app/1-prompt.mjs`. The `.mjs` extension tells Node.js the file is an ES module, so `import` and `export` work.

```js
// Example 1: one model call. Synthetic data, deterministic stand-in model, offline.
import { fileURLToPath } from "node:url";

// The context: what each model call is told, kept apart from the code.
export const context = {
  answer: { instruction: "Answer with the fact." },
};

// Build the request the model receives for one step.
export function buildRequest(step, recipe, input) {
  return { instruction: recipe.instruction, question: input.question, fact: input.fact };
}

// The stand-in model. It follows one rule: Begin with "...".
export function callModel(step, request) {
  const opening = /Begin with "([^"]*)"/.exec(request.instruction);
  return (opening ? opening[1] + " " : "") + request.fact;
}

// The flow: which steps run, in which order. Here, one step.
export function flow(entry, call) {
  return call("answer", entry);
}

// Run the flow with the context above.
export function run(entry) {
  return flow(entry, (step, input) => callModel(step, buildRequest(step, context[step], input)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(run({ question: "When does Orbit open?", fact: "Orbit opens at 10:30 in Hall B." }));
}
```

Read it from the top.

1. `context` is an object keyed by step name. A step is one named model call. This app has one step, `answer`. The value, `{ instruction: "Answer with the fact." }`, is the step's recipe: the fields of context that step uses.
2. `buildRequest(step, recipe, input)` builds the request: the exact object the model receives. It combines the recipe's instruction with the input, which is the question and the fact.
3. `callModel(step, request)` is the model call. A real app would call a model provider here. This stand-in is deterministic: the same request always gives the same answer. It returns the fact. If the instruction contains `Begin with "..."`, it puts the quoted text first. That one rule lets you see an instruction change an answer.
4. `flow(entry, call)` says which steps run and in which order. `entry` is the starting input. `call(step, input)` runs one step. This flow runs `answer` once.
5. `run(entry)` connects the parts. Its `call` looks up the step's recipe in `context`, builds the request and calls the model.
6. The last three lines run the app when you start this file with `node`. They do nothing when another file imports it.

Every example on this page keeps this shape: `context`, `buildRequest`, `callModel`, `flow`. That shape is the whole integration cost. If your prompts are written inside your functions, move them into one object first.

### 1.2 Run the app

```sh
node my-app/1-prompt.mjs
```

```text
Orbit opens at 10:30 in Hall B.
```

![Terminal showing this command and its output](screenshots/term-db58e3105d51.png)

What this shows. The app works with no ContextPlay code in it. The instruction did not ask for an opening, so the answer is the fact.

### 1.3 Add ContextPlay

You do not change `1-prompt.mjs`. You add a second file that imports the app's four parts. Save this as `my-app/1-prompt.contextplay.mjs`.

```js
import { Delivery, Experiment, Lab, digest } from "contextplay";
import { buildRequest, callModel, context, flow } from "./1-prompt.mjs";

const entry = { question: "When does Orbit open?", fact: "Orbit opens at 10:30 in Hall B." };

// Replay: hand the app's four parts to an Experiment.
const experiment = new Experiment(context, buildRequest, callModel, flow);
const edit = { step: "answer", field: "instruction", value: 'Answer with the fact. Begin with "Today:".' };
const report = experiment.run("prompt", edit, {
  snapshot: { step: "answer", inputs: entry },
  compare: true,
});
console.log(JSON.stringify(report, null, 2));

// Observation: wrap the model behind an async client and record metadata.
const events = [];
const delivery = new Delivery(async batch => { events.push(...batch); });
const lab = new Lab(delivery);
const client = lab.wrap({ generate: async request => callModel("answer", request) });
const answer = await lab.run(
  () => lab.observe({ path: "museum/answer" }, () =>
    client.generate(buildRequest("answer", context.answer, entry))),
  "museum-1",
);
await delivery.close();
console.log("observed answer:", answer);
console.log(JSON.stringify(events, null, 2));
console.log("same request as the baseline call:",
  events[0].invocation.request_hash === digest(report.baseline.calls[0].request));
```

These are the lines added, and what each one does.

| Line | What it does |
| --- | --- |
| `import { Delivery, Experiment, Lab, digest } from "contextplay"` | Loads the SDK. `Experiment` does replay. `Lab` and `Delivery` do observation. `digest` computes a SHA-256 fingerprint of a JSON value |
| `new Experiment(context, buildRequest, callModel, flow)` | Gives the SDK your four parts. The SDK calls them the release, `render`, `infer` and `workflow`. A release is the approved context. The SDK copies it and never changes yours |
| `const edit = { step, field, value }` | Names one field of one step and its new value. The step and field must exist in the release, and the value must have the same type |
| `experiment.run("prompt", edit, {...})` | Runs the `answer` step alone. `snapshot` is the saved input: the step name and the input that step receives. `compare: true` asks for a baseline arm as well as the candidate arm |
| `new Delivery(async batch => {...})` | A queue that hands batches of events to your function. Here the function appends them to an array, so nothing leaves the process |
| `new Lab(delivery)` | The observation recorder |
| `lab.wrap({ generate })` | Wraps a model client. The client is any object with an `async generate(request)` method. The wrapped client records one event for each call |
| `lab.run(callback, "museum-1")` | Groups the calls inside `callback` under one run ID |
| `lab.observe({ path: "museum/answer" }, callback)` | Labels the calls inside `callback`. The last part of the path becomes the event's `step` |
| `await delivery.close()` | Waits until queued events have reached your function |

The replay half and the observation half are separate. Replay needs synchronous functions. Observation wraps an asynchronous client. That is why the observation half calls `buildRequest` and `callModel` itself instead of going through `flow`.

### 1.4 Compare the edit and read the report

```sh
node my-app/1-prompt.contextplay.mjs
```

```text
{
  "baseline": {
    "scope": "prompt",
    "revision": "e3d7f74ecb8502645c70fdea266de76e25950c7d9df16d86fc4f3d7811d24654",
    "calls": [
      {
        "step": "answer",
        "inputs": {
          "question": "When does Orbit open?",
          "fact": "Orbit opens at 10:30 in Hall B."
        },
        "request": {
          "instruction": "Answer with the fact.",
          "question": "When does Orbit open?",
          "fact": "Orbit opens at 10:30 in Hall B."
        },
        "response": "Orbit opens at 10:30 in Hall B.",
        "release": "e3d7f74ecb8502645c70fdea266de76e25950c7d9df16d86fc4f3d7811d24654"
      }
    ],
    "result": "Orbit opens at 10:30 in Hall B.",
    "visited": true
  },
  "candidate": {
    "scope": "prompt",
    "revision": "dbeabe3dc6664c5c432e51ee4b7ad1c1160348bb350204f8973f36df74504709",
    "calls": [
      {
        "step": "answer",
        "inputs": {
          "question": "When does Orbit open?",
          "fact": "Orbit opens at 10:30 in Hall B."
        },
        "request": {
          "instruction": "Answer with the fact. Begin with \"Today:\".",
          "question": "When does Orbit open?",
          "fact": "Orbit opens at 10:30 in Hall B."
        },
        "response": "Today: Orbit opens at 10:30 in Hall B.",
        "release": "dbeabe3dc6664c5c432e51ee4b7ad1c1160348bb350204f8973f36df74504709"
      }
    ],
    "result": "Today: Orbit opens at 10:30 in Hall B.",
    "visited": true
  }
}
observed answer: Orbit opens at 10:30 in Hall B.
[
  {
    "id": "<event id>",
    "invocation": {
      "run_id": "museum-1",
      "path": "museum/answer",
      "step": "answer",
      "turn": 1,
      "attempt": 1,
      "release": "",
      "fidelity": "metadata",
      "boundary": "client_request",
      "format": 1,
      "request_hash": "5beda1cc84850010a64d63b70dbe4a44d876443bbf8dcc263880f0729fdeba6f",
      "status": "complete"
    }
  }
]
same request as the baseline call: true
```

![Terminal showing this command and its output](screenshots/term-f86012837185.png)

The first JSON object is the replay report. It has two arms, `baseline` and `candidate`. Each arm has the same fields.

| Field | Meaning | In this run |
| --- | --- | --- |
| `scope` | How much ran | `prompt`: one model call |
| `revision` | The digest of the context this arm used. A digest is a SHA-256 fingerprint: equal digests mean equal content | The two arms differ, because the candidate context holds the edit |
| `calls` | One entry for each model call in the arm, in order | One call |
| `calls[].step` | Which step ran | `answer` |
| `calls[].inputs` | What the step received | The question and the fact, the same in both arms |
| `calls[].request` | What `buildRequest` returned, and so what the model received | The `instruction` line is the single difference between the arms |
| `calls[].response` | What `callModel` returned | The candidate starts with `Today:` |
| `calls[].release` | The digest of the context that call used | Equal to the arm's `revision` |
| `result` | The arm's final answer. In prompt scope it is the one call's response | **Orbit opens at 10:30 in Hall B.** and **Today: Orbit opens at 10:30 in Hall B.** |
| `visited` | Whether the edited step ran in this arm | `true` |

The edit changed the answer. `1-prompt.mjs` did not change, and `context` in that file still holds the old instruction.

This app has one step, so workflow scope would run the same single call. Example 2 is the first app where the two scopes differ.

### 1.5 Read the observation event

Observation records metadata about model calls as they happen. The second JSON block in the output above is the list of events: one event for the one `generate` call.

| Field | Meaning |
| --- | --- |
| `id` | A random ID for this event. It changes on every run |
| `run_id` | The ID you passed to `lab.run` |
| `path`, `step` | The label you passed to `lab.observe`, and its last part |
| `turn`, `attempt` | Counters you can set in `lab.observe`. Both default to 1 |
| `release` | The digest of a signed release, when the `Lab` is given one. This `Lab` has none, so it is empty |
| `fidelity` | `metadata` means the event holds no request text and no answer |
| `boundary` | `client_request`: the event was recorded where the app calls the model client |
| `format` | The event format version |
| `request_hash` | The digest of the request. It identifies the request without storing it |
| `status` | `complete`. A call that throws records `error`, or `cancelled` for an abort |

The last output line compares that `request_hash` with the digest of the baseline call's request in the replay report. It prints **same request as the baseline call: true**. The observed call and the replayed baseline call sent the same request.

**Limit.** This event does not contain the question, the fact or the answer, so you cannot replay from it. Observation never enables replay by itself. Replay needs a saved input that you provide and approve, which is what `snapshot` is.

## Example 2: retrieval before the answer

The app no longer receives the fact. It finds it. This pattern is called retrieval-augmented generation, or RAG: retrieve text first, then give that text to the model.

The retriever here is a keyword matcher over four synthetic documents. There is no vector database, no embedding model and no network.

### 2.1 Add the shared helper file

Examples 2 to 5 print comparisons and events the same way, so that code lives in one helper file. Save this as `my-app/helpers.mjs`.

```js
// Shared by examples 2 to 5: print a comparison, and record observation events.
import { Delivery, Lab } from "contextplay";

// Print both arms of one comparison in a few lines.
export function show(label, report) {
  const { baseline, candidate } = report;
  console.log(label);
  console.log("  baseline: ", JSON.stringify(baseline.result));
  console.log("  candidate:", JSON.stringify(candidate.result));
  console.log("  baseline steps: ", baseline.calls.map(call => call.step).join(" > "));
  console.log("  candidate steps:", candidate.calls.map(call => call.step).join(" > "));
  console.log("  edited step ran:", candidate.visited);
}

// Build an observed model call from the app's own request builder and model.
export function observer(context, buildRequest, callModel) {
  const events = [];
  const delivery = new Delivery(async batch => { events.push(...batch); });
  const lab = new Lab(delivery);
  return {
    // Run one whole app run under one run ID.
    run: (id, callback) => lab.run(callback, id),
    // One model call: same request, same model, behind an async client.
    call(step, input, turn = 1) {
      const client = lab.wrap({ generate: async request => callModel(step, request) });
      return lab.observe({ path: `museum/${step}`, turn }, () =>
        client.generate(buildRequest(step, context[step], input)));
    },
    // Wait for delivery, then print one line per event.
    async print() {
      await delivery.close();
      for (const { invocation } of events) {
        console.log(`  ${invocation.step} turn ${invocation.turn} ${invocation.status}`,
          invocation.fidelity, invocation.request_hash.slice(0, 12));
      }
      console.log("  events:", events.length, "delivered:", delivery.metrics().delivered);
    },
  };
}
```

There is nothing new in it. `show` prints the `result`, the `calls` and `visited` from a report, the fields you read in Example 1. `observer` is the `Delivery`, `Lab`, `wrap`, `run` and `observe` code from Example 1, packaged so each example can write `observed.call(step, input)`. `delivery.metrics()` returns counters, and `delivered` is the number of events your function received.

### 2.2 Write the retrieval app

Save this as `my-app/2-rag.mjs`.

```js
// Example 2: retrieve, then answer. Synthetic documents, keyword retriever, offline.
import { fileURLToPath } from "node:url";

export const documents = [
  { id: "orbit-hours", text: "Orbit opens at 10:30 in Hall B." },
  { id: "orbit-close", text: "Orbit closes at 17:00 on weekdays." },
  { id: "cafe-hours", text: "The cafe opens at 09:00." },
  { id: "tides-talk", text: "Tide pool talks start at 14:00 in Hall A." },
];

// Count how often the retriever runs, so you can see when replay calls it.
export const counters = { retrieve: 0 };

// The retriever: score each document by the question words it contains. Keep the top two.
export function retrieve(question) {
  counters.retrieve++;
  const words = question.toLowerCase().match(/[a-z]{4,}/g) ?? [];
  return documents
    .map(document => ({
      document,
      score: words.filter(word => document.text.toLowerCase().includes(word)).length,
    }))
    .filter(scored => scored.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 2)
    .map(scored => scored.document.text);
}

export const context = {
  answer: { instruction: "Answer from the first source only." },
};

// The retrieved text goes into the request, next to the instruction.
export function buildRequest(step, recipe, input) {
  return { instruction: recipe.instruction, question: input.question, sources: input.sources };
}

// The stand-in model. It follows one rule: use all sources, or only the first.
export function callModel(step, request) {
  if (/all sources/.test(request.instruction)) return request.sources.join(" ");
  return request.sources[0];
}

export function flow(entry, call) {
  const sources = retrieve(entry.question);
  return call("answer", { question: entry.question, sources });
}

export function run(entry) {
  return flow(entry, (step, input) => callModel(step, buildRequest(step, context[step], input)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const question = "When does Orbit open?";
  console.log("retrieved:", retrieve(question));
  console.log("answer:", run({ question }));
}
```

What is new compared with Example 1:

1. `documents` is the knowledge base: four short synthetic texts held in memory.
2. `retrieve(question)` takes the words of four letters or more from the question. It scores each document by how many of those words it contains, drops documents that score zero, and returns the text of the top two.
3. `counters.retrieve` goes up by one each time the retriever runs. The app does not need it. It is there so you can see what replay does.
4. `buildRequest` puts the retrieved texts into the request as `sources`. The model receives two kinds of context in one request: the instruction, which you wrote, and the sources, which the retriever found.
5. `callModel` follows one rule again. If the instruction says `all sources`, it joins every source. Otherwise it returns the first source.
6. `flow` now has two parts: retrieve, then the `answer` step. Retrieval is ordinary code. It is not a step, because it is not a model call.

### 2.3 Run the retrieval app

```sh
node my-app/2-rag.mjs
```

```text
retrieved: [
  'Orbit opens at 10:30 in Hall B.',
  'Orbit closes at 17:00 on weekdays.'
]
answer: Orbit opens at 10:30 in Hall B.
```

![Terminal showing this command and its output](screenshots/term-6d6b764359ee.png)

What this shows. The question words of four letters or more are `when`, `does`, `orbit` and `open`. The first document contains two of them, so it ranks first. The second document contains one. The model was told to use the first source only, so the answer is the opening time.

### 2.4 Add ContextPlay to the retrieval app

Save this as `my-app/2-rag.contextplay.mjs`.

```js
import { Experiment } from "contextplay";
import { observer, show } from "./helpers.mjs";
import { buildRequest, callModel, context, counters, flow, retrieve } from "./2-rag.mjs";

const entry = { question: "When does Orbit open?" };
const experiment = new Experiment(context, buildRequest, callModel, flow);
const edit = { step: "answer", field: "instruction", value: "Answer from all sources." };

// Prompt scope: the saved input already holds the retrieved text.
const saved = { step: "answer", inputs: { question: entry.question, sources: retrieve(entry.question) } };
counters.retrieve = 0;
const single = experiment.run("prompt", edit, { snapshot: saved, compare: true });
show("prompt scope", single);
console.log("  retriever runs:", counters.retrieve);
console.log("  candidate request:", JSON.stringify(single.candidate.calls[0].request));

// Workflow scope: each arm starts from the question, so each arm retrieves.
counters.retrieve = 0;
const full = experiment.run("workflow", edit, { entry, compare: true });
show("workflow scope", full);
console.log("  retriever runs:", counters.retrieve);

// Observation: one event per model call. The retriever is not a model call.
const observed = observer(context, buildRequest, callModel);
const answer = await observed.run("museum-2", () =>
  observed.call("answer", { question: entry.question, sources: retrieve(entry.question) }));
console.log("observation");
console.log("  answer:", answer);
await observed.print();
```

The lines added, and what each one does.

| Line | What it does |
| --- | --- |
| `new Experiment(context, buildRequest, callModel, flow)` | The same single line as Example 1. The app file is not changed |
| `const edit = {...}` | Changes the `answer` instruction from the first source to all sources. The retrieved text stays the same. The edit changes how the model uses it |
| `const saved = {...}` | The saved input for prompt scope. It includes `sources`, so the retrieved text is fixed before the comparison starts |
| `experiment.run("prompt", edit, { snapshot: saved, compare: true })` | Runs the `answer` call alone, twice |
| `experiment.run("workflow", edit, { entry, compare: true })` | Runs `flow` from the question, twice. `entry` is the starting input |
| `counters.retrieve = 0` | Resets the counter before each comparison so the printed number belongs to that comparison |
| `observed.call("answer", {...})` | One observed model call. The retriever runs as ordinary code in the argument |

### 2.5 Compare the retrieval edit in both scopes

```sh
node my-app/2-rag.contextplay.mjs
```

```text
prompt scope
  baseline:  "Orbit opens at 10:30 in Hall B."
  candidate: "Orbit opens at 10:30 in Hall B. Orbit closes at 17:00 on weekdays."
  baseline steps:  answer
  candidate steps: answer
  edited step ran: true
  retriever runs: 0
  candidate request: {"instruction":"Answer from all sources.","question":"When does Orbit open?","sources":["Orbit opens at 10:30 in Hall B.","Orbit closes at 17:00 on weekdays."]}
workflow scope
  baseline:  "Orbit opens at 10:30 in Hall B."
  candidate: "Orbit opens at 10:30 in Hall B. Orbit closes at 17:00 on weekdays."
  baseline steps:  answer
  candidate steps: answer
  edited step ran: true
  retriever runs: 2
observation
  answer: Orbit opens at 10:30 in Hall B.
  answer turn 1 complete metadata 939e166f3897
  events: 1 delivered: 1
```

![Terminal showing this command and its output](screenshots/term-83197f40c575.png)

What this shows.

- `candidate request` is the proof that retrieved text is context. Both documents are inside the request the model received, next to the instruction.
- The edit did not change the sources. It changed the instruction, and the candidate answer now uses the second source too. Whether a closing time belongs in this answer is your judgment. The comparison shows you both answers side by side.
- In prompt scope, `retriever runs` is **0**. The call ran alone with the sources from the saved input.
- In workflow scope, `retriever runs` is **2**. Each arm ran `flow` from the question, so each arm retrieved once.
- `baseline steps` lists `answer` and nothing else in both scopes. Steps are model calls. The retriever ran in workflow scope, but it is not in `calls`.
- Observation recorded one event, for the one model call. The last value on the event line is the first 12 characters of `request_hash`.

| Scope | What ran in each arm | When to use it |
| --- | --- | --- |
| Prompt | The `answer` call, with saved sources | You want to test wording against fixed retrieved text |
| Workflow | The retriever, then the `answer` call | You want the retrieval that happens today to feed the call |

**Limit.** `Experiment` does not record the retriever in a replay report, and `Lab` does not record it in observation. If you need to know what was retrieved, log it yourself, as `counters` does here.

## Example 3: one agent with one tool

An agent is a model that chooses an action, such as calling a tool, before it answers. A tool is a function the app runs when the model asks for it. This agent has one tool, which looks up opening hours.

### 3.1 Write the single-tool agent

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

What is new:

1. `catalog` is the data the tool reads. `tools.lookupHours(exhibit)` returns a sentence built from it. Each call also appends a line to `toolLog`.
2. `context` has two steps. `decide` is the model call that picks a tool. `answer` is the model call that writes the reply. Each step has its own instruction, so each can be edited alone.
3. `buildRequest` builds a different request for each step. The `decide` request lists the tool names. The `answer` request carries the tool result. A tool result is context too: the model receives it.
4. `callModel` handles both steps. For `decide` it returns an object, `{ tool, argument }`. It finds the exhibit name in the question. For `answer` it returns the tool result, with the `Begin with` rule from Example 1.
5. `flow` is the agent. It runs `decide`, runs the tool the model named, then runs `answer` with the result.

### 3.2 Run the single-tool agent

```sh
node my-app/3-agent-tool.mjs
```

```text
answer: Orbit opens at 10:30 in Hall B.
tool calls: [ 'lookupHours(Orbit)' ]
```

![Terminal showing this command and its output](screenshots/term-16253abf1c20.png)

What this shows. The model asked for `lookupHours` with `Orbit`, the app ran the tool once, and the model answered with the result.

### 3.3 Add ContextPlay to the single-tool agent

Save this as `my-app/3-agent-tool.contextplay.mjs`.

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

### 3.4 Compare the single-tool edit in both scopes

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

![Terminal showing this command and its output](screenshots/term-a2206b40bb33.png)

What this shows.

- Prompt scope ran `answer` alone. `tool calls` is **0**: the tool result came from the saved input.
- Workflow scope ran `decide`, the tool and `answer` in each arm. The tool log has two entries, one for the baseline arm and one for the candidate arm.
- Both scopes give the same pair of answers here, because the edit is on the last step and the tool returns the same sentence each time.
- Observation recorded two events, one for each model call. The tool ran once and has no event.

This is what a workflow replay does with tools in `Experiment`: it runs them for real, once in each arm. `Experiment` does not record, stub or skip them. That is safe for a tool that reads data. For a tool with a side effect, such as sending a message, replace it with a function that stages the action before you run a workflow comparison. Use prompt scope when you want no tool to run at all.

## Example 4: one agent with two tools

The agent now has two tools and a loop. On each turn the model picks the next tool, or decides it has finished. The question needs both tools, so the agent chains them.

### 4.1 Write the two-tool agent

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

What is new:

1. There are two tools, `lookupHours` and `lookupTicket`. Both read the same synthetic catalog.
2. `flow` is a loop. Each pass is one turn. It runs `decide`, and if the model names a tool, it runs that tool and keeps the result in `notes`. When the model returns `{ tool: "finish" }`, the loop ends and `answer` runs. The loop stops after four turns at most.
3. The `decide` request now carries `notes`, the tool results so far. That is how the model knows what it has already done. `[...input.notes]` copies the list, so a later `notes.push` cannot change a request that was already sent.
4. The `decide` stand-in builds a list of wanted tools. It wants `lookupHours` if the question contains `open`. It wants `lookupTicket` if the question contains `cost`, unless the instruction says `lookupHours only`. It returns the wanted tool at position `notes.length`, or `finish` when the list is used up.
5. The `decide` step runs several times in one app run. It is still one step with one instruction.

### 4.2 Run the two-tool agent

```sh
node my-app/4-agent-tools.mjs
```

```text
answer: Orbit opens at 10:30 in Hall B. A ticket for Orbit costs 12 credits.
tool calls: [ 'lookupHours(Orbit)', 'lookupTicket(Orbit)' ]
```

![Terminal showing this command and its output](screenshots/term-45df7d0e81f9.png)

What this shows. The agent took three turns: hours, ticket, finish. Then `answer` joined the two notes.

### 4.3 Add ContextPlay to the two-tool agent

Save this as `my-app/4-agent-tools.contextplay.mjs`.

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

### 4.4 Compare the two-tool edit in both scopes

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

![Terminal showing this command and its output](screenshots/term-385fdc1dd9fe.png)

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

## Example 5: two agents with four tools

Two agents work in sequence. A researcher gathers facts with two lookup tools. A writer turns the research into a reply with two wording tools. What the researcher passes to the writer is the handoff.

### 5.1 Write the team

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

What is new:

1. `tools` has one group for each agent. The researcher can call `lookupHours` and `lookupTicket`. The writer can call `greeting` and `signOff`. `tools[name]` selects the group, so an agent cannot call the other agent's tools.
2. `context` has one step for each agent, `researcher` and `writer`. Each agent has its own instruction.
3. `buildRequest` is the same for both agents. The request holds the instruction, the agent's `task`, its notes so far and the names of its own tools.
4. `callModel` has one branch for each agent. The researcher branch is the `decide` logic from Example 4. When it finishes, it returns its notes as `text`. The writer branch always wants `greeting`, and wants `signOff` too if its instruction mentions a `sign-off`. When it finishes, it returns the greeting, then the task, then any other notes.
5. `agent(name, task, call)` is the loop from Example 4, shared by both agents. It returns the finishing text.
6. `flow` runs the researcher with the question as its task. The researcher's text is the handoff. `flow` then runs the writer with the handoff as its task.

### 5.2 Run the team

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

![Terminal showing this command and its output](screenshots/term-1cd6a188ccfe.png)

What this shows. The researcher called its two tools and finished. The writer called `greeting` and finished. The baseline writer instruction does not mention a sign-off, so `signOff` did not run.

### 5.3 Add ContextPlay to the team

Save this as `my-app/5-team.contextplay.mjs`.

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
| `const handoff = "..."` | The researcher's finishing text from the run in 5.2, used to build a saved input for the writer |
| `const writerEdit = {...}` | Edit 1 tells the writer to add a sign-off |
| `const lastTurn = {...}` | A saved input for the writer's second call: the handoff as its task, and the greeting already in its notes |
| `const researcherEdit = {...}` | Edit 2 tells the researcher to use one tool. The writer's instruction is not edited |
| `firstWriter(arm)` | Finds the writer's first call in an arm and returns its request |
| `digest(...) === digest(...)` | Compares the writer's first request in the two arms without printing them |
| `observedAgent` | The `agent` loop with `await`, for observation |

### 5.4 Compare two edits across the team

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

![Terminal showing this command and its output](screenshots/term-b4169b6c5ad5.png)

What this shows.

- Writer edit, prompt scope. One writer call ran in each arm. The baseline finishes with the reply. The candidate asks for the `signOff` tool instead. Prompt scope stops there: it does not run the tool or the writer's next turn. No tool ran.
- Writer edit, workflow scope. The candidate arm has one more `writer` call, and its final answer ends with **Enjoy your visit.** The researcher ran the same three calls in both arms. Seven tools ran: three in the baseline arm and four in the candidate arm, the last being `writer.signOff()`.
- Researcher edit, workflow scope. The edit is on the researcher, but the final answer comes from the writer, and it changed. The candidate researcher made one call fewer, so its handoff is shorter. **writer received the same request: false** confirms it: the writer's instruction is the same in both arms, and its task is not. Five tools ran: three in the baseline arm and two in the candidate arm.
- Observation. Five events for five model calls, three from the researcher and two from the writer. Three tools ran during this observed run and none has an event.

An edit to an early agent reaches a later agent through the handoff. Prompt scope on the writer cannot show that, because its saved input fixes the handoff. Workflow scope can.

## Try it yourself

### Ask about another exhibit

The catalog in Example 3 also holds `Tides`. Save this as `my-app/try-tides.mjs`.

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

![Terminal showing this command and its output](screenshots/term-593fe7279292.png)

The same edit, a different starting input. Workflow scope needs a new `entry` and nothing else, because the agent looks up the fact itself.

### Make the SDK reject bad input

Each line below is a mistake the SDK catches before it runs anything. Save this as `my-app/try-mistakes.mjs`.

```js
import { Experiment } from "contextplay";
import { buildRequest, callModel, context, flow } from "./1-prompt.mjs";

const experiment = new Experiment(context, buildRequest, callModel, flow);
const entry = { question: "When does Orbit open?", fact: "Orbit opens at 10:30 in Hall B." };
const saved = { snapshot: { step: "answer", inputs: entry } };
const good = { step: "answer", field: "instruction", value: "Answer with the fact." };

const attempts = {
  "a field that is not in the context": () =>
    experiment.run("prompt", { step: "answer", field: "tone", value: "warm" }, saved),
  "a number for a text field": () =>
    experiment.run("prompt", { step: "answer", field: "instruction", value: 7 }, saved),
  "prompt scope without a saved input": () => experiment.run("prompt", good, {}),
  "workflow scope without an entry": () => experiment.run("workflow", good, {}),
  "an async model function": () =>
    new Experiment(context, buildRequest, async (step, request) => callModel(step, request), flow)
      .run("prompt", good, saved),
};

for (const [label, attempt] of Object.entries(attempts)) {
  try {
    attempt();
  } catch (error) {
    console.log(`${label}: ${error.message}`);
  }
}
```

```sh
node my-app/try-mistakes.mjs
```

```text
a field that is not in the context: unknown step or field
a number for a text field: incompatible field type
prompt scope without a saved input: prompt invocation inputs required
workflow scope without an entry: workflow entry required
an async model function: infer must be a synchronous callback
```

![Terminal showing this command and its output](screenshots/term-ef4d149ed1b2.png)

The last line is the limit that matters most. Most Node.js model clients are asynchronous, and `Experiment` does not accept an asynchronous model function. Inside a replay, use a deterministic or recorded stand-in, as every example on this page does.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `Error [ERR_MODULE_NOT_FOUND]: Cannot find package 'contextplay'` | You ran `node` from a directory that has no `node_modules/contextplay` above the file | Run `npm install contextplay@0.1.0` in `museum-node`, and keep the files under `museum-node/my-app` |
| `Error [ERR_MODULE_NOT_FOUND]: Cannot find module` naming `helpers.mjs` or an example file | A file from an earlier step is missing or has a different name | Save the file under the exact name shown in that step |
| `unknown step or field` | The edit names a step or field that is not in the context object | Check the spelling of `step` and `field` against `context` |
| `incompatible field type` | The edit's value has a different type from the current value | Give a string for a string field, a number for a number field |
| `prompt invocation inputs required` | A prompt scope run has no `snapshot` with `inputs` | Pass `snapshot: { step, inputs }` |
| `workflow entry required` | A workflow scope run has no `entry` | Pass `entry` |
| `infer must be a synchronous callback` | The model function is `async` | Use a synchronous stand-in inside `Experiment` |

For other problems, see [troubleshooting](troubleshooting.md).

## What you learned

- An app is ready for ContextPlay when it has four parts: a context object, a function that builds a request, a function that calls the model, and a flow that receives `call`.
- Adding replay is one line, `new Experiment(context, buildRequest, callModel, flow)`. The app file does not change.
- An edit names one step, one field and a new value. The app's own context is never modified.
- Prompt scope runs one model call with a saved input. No retriever and no tool runs.
- Workflow scope runs the whole flow in each arm. Retrievers and tools run for real, once in each arm.
- Retrieved text and tool results are context: they are inside the request the model receives.
- A step that runs several times has several possible saved inputs. Pick the turn you want to test.
- An edit to an early step can change later steps through what it passes on. Workflow scope shows that.
- Observation records one metadata event for each wrapped model call, with a digest of the request and no content.

**Limit.** Every model on this page is a deterministic stand-in with one or two rules. The comparisons prove which calls ran, what each call received and how the answers differ. They do not prove how a real model would respond to the same edit. `Lab` does not observe tools or retrievers, `Experiment` does not accept asynchronous functions, and the observation events on this page cannot be replayed.

For the terms used here, see the [glossary](glossary.md). For the same ideas in Go and Java, where the clients observe and do not replay locally, see [Go](example-go.md) and [Java](example-java.md). For streamed model output, see [streaming capture](example-streaming.md).

## Next

- [Examples index](examples-index.md)
- [Create a workspace and replay from the command line](cli-workspace.md)
- [Tour the Studio click by click](studio.md)
- [All pages](README.md)

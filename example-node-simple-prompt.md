# Node.js app 1: a single prompt

**Do** · Beginner · 10 minutes · Node.js 20 or later and the `museum-node` folder from setup · offline

A visitor asks when Orbit opens. Your app makes one model call and answers **Orbit opens at 10:30 in Hall B.** You want the answer to start with **Today:**. Can you get that by editing one instruction and leaving the code alone?

Everything on this page runs on your machine with synthetic data and a deterministic stand-in for the model. There is no server, no network and no model key.

## What you will do

- Write a one-call app in plain JavaScript.
- Add ContextPlay in a second file, without changing the app file.
- Replay the call in prompt scope with one edit, and read both arms of the report.
- Record one observation event and read every field.
- Make the SDK reject five kinds of bad input.

## Before you begin

Finish [Before you begin](example-node.md#before-you-begin) on the index page. You need the `museum-node` folder with `contextplay@0.1.0` installed and an empty `my-app` folder. Run every command from `museum-node`.

## The app

One model call. The app gets a question and a fact, and the model writes the answer.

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

## Step by step

Read it from the top.

1. `context` is an object keyed by step name. A step is one named model call. This app has one step, `answer`. The value, `{ instruction: "Answer with the fact." }`, is the step's recipe: the fields of context that step uses. Recipe is the one new word on this page. It is the name this series gives one step's entry in `context`.
2. `buildRequest(step, recipe, input)` builds the request: the exact object the model receives. It combines the recipe's instruction with the input, which is the question and the fact.
3. `callModel(step, request)` is the model call. A real app would call a model provider here. This stand-in is deterministic: the same request always gives the same answer. It returns the fact. If the instruction contains `Begin with "..."`, it puts the quoted text first. That one rule lets you see an instruction change an answer.
4. `flow(entry, call)` says which steps run and in which order. `entry` is the starting input. `call(step, input)` runs one step. This flow runs `answer` once.
5. `run(entry)` connects the parts. Its `call` looks up the step's recipe in `context`, builds the request and calls the model.
6. The last three lines run the app when you start this file with `node`. They do nothing when another file imports it.

Every app in this series keeps this shape: `context`, `buildRequest`, `callModel`, `flow`. That shape is the whole integration cost. If your prompts are written inside your functions, move them into one object first.

## Where ContextPlay comes in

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

The whole file is new, and the app file stays as it was. These are the lines added, and what each one does.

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

## Run it

Run the app first, with no ContextPlay code in it.

```sh
node my-app/1-prompt.mjs
```

```text
Orbit opens at 10:30 in Hall B.
```

What this shows. The app works with no ContextPlay code in it. The instruction did not ask for an opening, so the answer is the fact.

## Try one edit

The edit changes one field of one step. The comparison runs in prompt scope: the `answer` call alone, from the saved input in `snapshot`.

| Arm | `answer` instruction | Scope |
| --- | --- | --- |
| Baseline | `Answer with the fact.` | Prompt |
| Candidate | `Answer with the fact. Begin with "Today:".` | Prompt |

Run the ContextPlay file. It prints the replay report, then the observed answer and the observation event.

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

### Read the replay report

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

This app has one step, so workflow scope would run the same single call. [App 2](example-node-rag.md) is the first app where the two scopes differ.

### Read the observation event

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

## If something went wrong

Find your error in the [troubleshooting table on the index page](example-node.md#if-something-went-wrong). To see those errors on purpose, run the file below.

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

The last line is the limit that matters most. Most Node.js model clients are asynchronous, and `Experiment` does not accept an asynchronous model function. Inside a replay, use a deterministic or recorded stand-in, as every app in this series does.

## What you learned

- An app is ready for ContextPlay when it has four parts: a context object, a function that builds a request, a function that calls the model, and a flow that receives `call`.
- Adding replay is one line, `new Experiment(context, buildRequest, callModel, flow)`. The app file does not change.
- An edit names one step, one field and a new value. The app's own context is never modified.
- Prompt scope runs one model call with a saved input.
- Observation records one metadata event for each wrapped model call, with a digest of the request and no content.
- Every model here is a stand-in. See [what the series proves and what it does not](example-node.md#what-the-series-proves-and-what-it-does-not).

## Next

- Previous: [Node.js index and setup](example-node.md)
- Next: [App 2: retrieval before the answer](example-node-rag.md)
- [All five Node.js apps](example-node.md#the-five-apps)

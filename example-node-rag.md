# Node.js app 2: retrieval before the answer

**Do** · Beginner · 10 minutes · Node.js 20 or later and the `museum-node` folder from setup · offline

The app no longer receives the fact. It has to find it among four short documents first. If you change the instruction, does the model see different sources, or does it use the same sources differently?

Everything on this page runs on your machine with synthetic data and a deterministic stand-in for the model. There is no server, no network and no model key.

## What you will do

- Write the helper file that apps 2 to 5 share.
- Write an app that retrieves text, then answers from it.
- Replay one edit in prompt scope and in workflow scope, and count how often the retriever runs in each.
- See the retrieved text inside the request the model received.

## Before you begin

Finish [Before you begin](example-node.md#before-you-begin) on the index page and [app 1](example-node-simple-prompt.md). This page uses the four-part shape and the report fields from app 1. Run every command from `museum-node`.

## The app

The app no longer receives the fact. It finds it. This pattern is called retrieval-augmented generation, or [RAG](glossary.md#framework-words): retrieve text first, then give that text to the model. A retriever is the code that does the finding. RAG and retriever are the two new words on this page.

The retriever here is a keyword matcher over four synthetic documents. There is no vector database, no embedding model and no network.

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

## Step by step

What is new compared with [app 1](example-node-simple-prompt.md):

1. `documents` is the knowledge base: four short synthetic texts held in memory.
2. `retrieve(question)` takes the words of four letters or more from the question. It scores each document by how many of those words it contains, drops documents that score zero, and returns the text of the top two.
3. `counters.retrieve` goes up by one each time the retriever runs. The app does not need it. It is there so you can see what replay does.
4. `buildRequest` puts the retrieved texts into the request as `sources`. The model receives two kinds of context in one request: the instruction, which you wrote, and the sources, which the retriever found.
5. `callModel` follows one rule again. If the instruction says `all sources`, it joins every source. Otherwise it returns the first source.
6. `flow` now has two parts: retrieve, then the `answer` step. Retrieval is ordinary code. It is not a step, because it is not a model call.

## Where ContextPlay comes in

You add two files. The first is a helper that the next pages import too. The second hands this app to ContextPlay.

### The shared helper file

Apps 2 to 5 print comparisons and events the same way, so that code lives in one helper file. Save this as `my-app/helpers.mjs`.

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

There is nothing new in it. `show` prints the `result`, the `calls` and `visited` from a report, the fields you read in [app 1](example-node-simple-prompt.md#read-the-replay-report). `observer` is the `Delivery`, `Lab`, `wrap`, `run` and `observe` code from app 1, packaged so each app can write `observed.call(step, input)`. `delivery.metrics()` returns counters, and `delivered` is the number of events your function received.

### The ContextPlay file

Save this as `my-app/2-rag.contextplay.mjs`. `2-rag.mjs` does not change.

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
| `new Experiment(context, buildRequest, callModel, flow)` | The same single line as app 1. The app file is not changed |
| `const edit = {...}` | Changes the `answer` instruction from the first source to all sources. The retrieved text stays the same. The edit changes how the model uses it |
| `const saved = {...}` | The saved input for prompt scope. It includes `sources`, so the retrieved text is fixed before the comparison starts |
| `experiment.run("prompt", edit, { snapshot: saved, compare: true })` | Runs the `answer` call alone, twice |
| `experiment.run("workflow", edit, { entry, compare: true })` | Runs `flow` from the question, twice. `entry` is the starting input |
| `counters.retrieve = 0` | Resets the counter before each comparison so the printed number belongs to that comparison |
| `observed.call("answer", {...})` | One observed model call. The retriever runs as ordinary code in the argument |

## Run it

Run the app first, without ContextPlay.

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

What this shows. The question words of four letters or more are `when`, `does`, `orbit` and `open`. The first document contains two of them, so it ranks first. The second document contains one. The model was told to use the first source only, so the answer is the opening time.

## Try one edit

The edit is on the `answer` step. The file runs it twice: once in prompt scope and once in workflow scope.

| Arm | `answer` instruction | Scopes run |
| --- | --- | --- |
| Baseline | `Answer from the first source only.` | Prompt, then workflow |
| Candidate | `Answer from all sources.` | Prompt, then workflow |

Run the ContextPlay file.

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

## If something went wrong

If Node.js says it cannot find `helpers.mjs`, save the file from [The shared helper file](#the-shared-helper-file) under that exact name in `my-app`. For every other error, see the [troubleshooting table on the index page](example-node.md#if-something-went-wrong).

## What you learned

- Retrieved text is context: it is inside the request the model receives.
- Prompt scope runs one model call with a saved input. No retriever runs.
- Workflow scope runs the whole flow in each arm. The retriever runs for real, once in each arm.
- Neither replay nor observation records the retriever. Log it yourself if you need it.
- Every model here is a stand-in. See [what the series proves and what it does not](example-node.md#what-the-series-proves-and-what-it-does-not).

## Next

- Previous: [App 1: a single prompt](example-node-simple-prompt.md)
- Next: [App 3: one agent with one tool](example-node-one-tool.md)
- [Node.js index and setup](example-node.md)

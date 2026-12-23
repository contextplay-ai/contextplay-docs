# Node.js: answer from your documents (RAG)

**Do** · Level 2 of 5 · 10 minutes · Node.js 20 or later, an Anthropic key · needs network

A visitor asks, "Can I take my backpack into Orbit?" Your app searches the museum guide, picks two pages and answers from them. You want each answer to name the page it used. Will a new instruction do that, given exactly the same pages?

This pattern is called retrieval-augmented generation, or RAG. ContextPlay saves the pages the search found, so you can change the instruction and keep the pages fixed.

[![The search runs once. The two pages it finds go to the current instruction and to the edited instruction, and give a baseline answer and a candidate answer](diagrams/example-rag.svg)](diagrams/example-rag.svg)

You write two small files. Each run of the app makes three short model calls, billed to your own key.

## 1. Set up

If you did another Node.js level, keep its folder and terminal and go to step 3. After another framework, open a new terminal first.

```sh
mkdir museum-node
cd museum-node
npm init -y
npm install contextplay@0.1.0 @anthropic-ai/sdk@1.25.0
export ANTHROPIC_API_KEY="paste-your-key-here"
```

This page uses Claude. The [LangChain examples](example-langchain.md) also run on OpenAI, but they use Python. To stay in Node.js, change `ask.mjs` in step 2 so that it turns the request into OpenAI's form and the reply back into Claude's.

[Choose a model and set up your key](example-real-models.md) covers other models, cost and data retention.

## 2. Write the script that asks Claude

Create a file named `ask.mjs` with this content:

```js
import { json } from "node:stream/consumers";

import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic();
const request = await json(process.stdin);
const reply = await client.messages.create({
  model: process.env.MODEL ?? "claude-opus-5-6",
  max_tokens: 16000,
  ...request,
});
console.log(JSON.stringify(reply.content));
```

The script reads one request, sends it to Claude and prints the content of the reply as JSON. It uses the key you exported, and Claude Opus 5.6 unless you set `MODEL`. `max_tokens` is the limit for one reply, hidden reasoning included.

Why a separate script? ContextPlay calls your functions one after the other and refuses promises. Anthropic's Node.js client always returns one. So your app starts this script for each model call and waits until it has finished.

## 3. Add a small guide and a search

Create a second file named `rag.mjs`. Every other JavaScript block on this page goes into it, in order.

```js
import { execFileSync } from "node:child_process";

import { Experiment } from "contextplay";

const GUIDE = {
  hours: "The museum opens at 10:00 and closes at 17:00. Orbit opens at 10:30 in Hall B.",
  bags: "Backpacks go in the free lockers by the main entrance. Handbags may stay with you.",
  tickets: "An adult ticket costs 12 euros. A child ticket costs 5 euros.",
  food: "The cafe in Hall A serves lunch from 12:00. No food in the exhibit halls.",
  access: "Every hall has a step-free entrance. The help desk lends wheelchairs for free.",
};

function words(text) {
  const found = text.toLowerCase().match(/[a-z]+/g) ?? [];
  return new Set(found.map((word) => word.replace(/s+$/, "")));
}

/** Return the two pages that share the most words with the question. */
function search(question) {
  const asked = words(question);
  const shared = (name) => [...words(GUIDE[name])].filter((word) => asked.has(word)).length;
  const best = Object.keys(GUIDE).sort((a, b) => shared(b) - shared(a));
  return best.slice(0, 2).map((name) => `[${name}] ${GUIDE[name]}`);
}
```

`GUIDE` is a five-page document. `search` counts shared words and returns the two best pages. For real documents, let `search` ask your vector store. Keep what it returns: a list of texts, each with its page name in front. If your store's client returns a promise, move the call into a small script and run it the way step 5 runs `ask.mjs`.

## 4. Write the instruction you want to change

```js
const INSTRUCTION =
  "You run a museum help desk. Answer from the guide pages only. Reply in one sentence.";
const RELEASE = { answer: { instruction: INSTRUCTION } };
```

`INSTRUCTION` is your prompt. `RELEASE` tells ContextPlay which instruction it may change. This app has one model step, named `answer`.

## 5. Connect ContextPlay

```js
function render(step, recipe, inputs) {
  const pages = inputs.pages.join("\n");
  const content = `Guide pages:\n${pages}\n\nQuestion: ${inputs.question}`;
  return { system: recipe.instruction, messages: [{ role: "user", content }] };
}

function infer(step, request) {
  const input = JSON.stringify(request);
  const reply = execFileSync(process.execPath, ["ask.mjs"], { input, encoding: "utf8" });
  return JSON.parse(reply).find((block) => block.type === "text").text;
}
```

- `render` builds the request from an instruction, the pages and the question. `recipe` holds the current instruction or the edited one.
- `infer` runs `ask.mjs` with that request. It is the only place in this file that calls the model. Claude replies with a list of blocks, and some hold its hidden reasoning, so `infer` returns the text block only.

## 6. Write the workflow

```js
function workflow(question, invoke) {
  const pages = search(question);
  return invoke("answer", { question, pages });
}
```

The workflow is your app: search first, then answer. ContextPlay calls `workflow` for you and passes in `invoke`. Only the answer needs a model, so only that line goes through `invoke`. ContextPlay saves what you pass to it: the question and the pages together.

## 7. Run the app and look at what was saved

```js
const experiment = new Experiment(RELEASE, render, infer, workflow);
const question = "Can I take my backpack into Orbit?";
const first = experiment.run("workflow", undefined, { entry: question }).candidate;
const saved = first.calls[0];
console.log(["pages", ...saved.inputs.pages].join("\n  "));
console.log("app       ", first.result);
```

`"workflow"` runs the whole app. `undefined` stands where the edit will go. A single run is always named `candidate`, even without an edit.

`saved.inputs` is exactly what the model step received. When an answer is wrong, look here first: did the search find the right page?

## 8. Change the instruction and compare

```js
const value = INSTRUCTION + " End with the name of the page you used.";
const edit = { step: "answer", field: "instruction", value };
const arms = experiment.run("prompt", edit, { snapshot: saved, compare: true });
for (const [arm, run] of Object.entries(arms)) {
  console.log(arm.padEnd(10), run.result);
}
```

`"prompt"` repeats the model step from the saved input. The search does not run again. `baseline` uses the current instruction and `candidate` uses the edited one.

Run the file:

```sh
node rag.mjs
```

```text
pages
  [hours] The museum opens at 10:00 and closes at 17:00. Orbit opens at 10:30 in Hall B.
  [bags] Backpacks go in the free lockers by the main entrance. Handbags may stay with you.
app        No. Backpacks go in the free lockers by the main entrance.
baseline   No. Backpacks go in the free lockers by the main entrance.
candidate  No. Backpacks go in the free lockers by the main entrance (guide page: bags).
```

The answers come from a scripted test model, so your wording will differ. The two pages are always the same. **Check** that only `candidate` names a page.

## What happened

| Line | Scope | Searches | Model calls |
| --- | --- | ---: | ---: |
| `app` | `"workflow"` | 1 | 1 |
| `baseline` | `"prompt"` | 0 | 1 |
| `candidate` | `"prompt"` | 0 | 1 |

`baseline` and `candidate` read the same two pages, so the search cannot explain a difference between them. To keep the edit, copy the new sentence into `INSTRUCTION` and put your next idea in `value`.

**Limit.** This comparison tests the instruction, not the search. An edit cannot change your own code. To test a change to `search`, run this file before and after it, and compare the pages and the `app` lines.

A live model can word an answer differently each time, so run the comparison a few times before you decide.

## If it does not match

- **`Command failed`** with `ask.mjs` in it: the script that asks Claude stopped. Read the first error in the output. The rest repeats it.
- **`Could not resolve authentication method`**: the key is not set in this terminal. Run the `export` line again.
- **`Cannot find module`** or **`Cannot find package`**: you are in another folder, a file has another name or the packages are missing. Go to `museum-node`, check both file names and run the `npm install` line again.
- **A `404` error that names a model**: `MODEL` is still set in this terminal from another framework's page, or your account cannot use that model. Run `unset MODEL`, or set it to a model you can use. **Not verified here.** This comes from the Claude API documentation, not from a run.
- **The `[bags]` page is missing from `pages`**: check the text of `GUIDE` and `search` against step 3.
- **The candidate names no page**: print `run.calls[0].request` in the loop, and check that the last one contains your new sentence.

## See the same edit in Studio

![ContextPlay Studio with the museum guide workflow: the two retrieved pages, the edited instruction and both answers](screenshots/studio-museum-rag.png)

Studio is ContextPlay's web interface, and it runs on your own machine. This is the same question and edit there, offline and with a scripted model. Studio runs its own copy of the workflow, not your JavaScript file, so its call counts differ. [Open the museum workflows in Studio](studio-museum.md) shows how to get this screen.

## Next

- [Node.js: one agent with one tool](example-node-one-tool.md) lets the model decide when to look something up.
- [All five Node.js examples](example-node.md)
- [Save a call and replay it later](saved-inputs.md). The page uses Python.

# Node.js: one prompt

**Do** · Level 1 of 5 · 10 minutes · Node.js 20 or later, an Anthropic key · needs network

A visitor asks the museum help desk, "When does Orbit open?" Your Node.js app answers in one sentence. Now you want every answer to start with "Today:". Does one extra sentence in the instruction do that, and does anything else change?

Find out by asking the same saved question twice: once with the current instruction, once with the edited one.

[![One saved question goes to the current instruction and to the edited instruction, and gives a baseline answer and a candidate answer](diagrams/example-simple-prompt.svg)](diagrams/example-simple-prompt.svg)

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

## 3. Write the instruction you want to change

Create a second file named `simple-prompt.mjs`. Every other JavaScript block on this page goes into it, in order.

```js
import { execFileSync } from "node:child_process";

import { Experiment } from "contextplay";

const INSTRUCTION =
  "You run a museum help desk. Orbit opens at 10:30 in Hall B. Reply in one sentence.";
const RELEASE = { reply: { instruction: INSTRUCTION } };
```

`INSTRUCTION` is the text you may know as the system prompt. `RELEASE` tells ContextPlay which instruction it may change. It has one entry for each model step, and this app has one step, named `reply`.

## 4. Connect ContextPlay

ContextPlay needs three small functions from you: `render`, `infer` and, in the next step, `workflow`.

```js
function render(step, recipe, inputs) {
  return { system: recipe.instruction, messages: [{ role: "user", content: inputs }] };
}

function infer(step, request) {
  const input = JSON.stringify(request);
  const reply = execFileSync(process.execPath, ["ask.mjs"], { input, encoding: "utf8" });
  return JSON.parse(reply).find((block) => block.type === "text").text;
}
```

- `render` builds the request from an instruction and an input. `recipe` holds the current instruction or the edited one.
- `infer` runs `ask.mjs` with that request. It is the only place in this file that calls the model. Claude replies with a list of blocks, and some hold its hidden reasoning, so `infer` returns the text block only.

## 5. Write the workflow

```js
function workflow(question, invoke) {
  return invoke("reply", question);
}
```

`workflow` is your app: what happens between a question and its answer. This one is a single model call. ContextPlay calls `workflow` for you and passes in `invoke`, which stands where a direct model call would be. ContextPlay then saves the question, calls your `render` and `infer`, saves the answer and returns it.

## 6. Run the app once

```js
const experiment = new Experiment(RELEASE, render, infer, workflow);
const question = "When does Orbit open?";
const first = experiment.run("workflow", undefined, { entry: question }).candidate;
console.log("app       ", first.result);
```

`"workflow"` runs the whole app. `undefined` stands where the edit will go. A single run is always named `candidate`, even without an edit. Afterwards `first.calls` holds the one saved call: its step, input, request and response. It stays in memory. ContextPlay writes no file.

## 7. Change the instruction and compare

```js
const value = INSTRUCTION + " Start with 'Today:'.";
const edit = { step: "reply", field: "instruction", value };
const saved = first.calls[0];
const arms = experiment.run("prompt", edit, { snapshot: saved, compare: true });
for (const [arm, run] of Object.entries(arms)) {
  console.log(arm.padEnd(10), run.result);
}
```

`edit` names the step, the field and its new value. `"prompt"` asks the model the saved question again without running the workflow. `compare: true` asks twice: `baseline` uses the current instruction and `candidate` uses the edited one. Each of the two is called an arm.

Run the file:

```sh
node simple-prompt.mjs
```

```text
app        Orbit opens at 10:30 in Hall B.
baseline   Orbit opens at 10:30 in Hall B.
candidate  Today: Orbit opens at 10:30 in Hall B.
```

These lines come from a scripted test model, so your wording will differ. **Check** that only `candidate` starts with `Today:`, and that the time and the hall are the same in all three.

## What happened

`app` ran the whole app. That is workflow scope. `baseline` and `candidate` each repeated the one saved call, and nothing else ran. That is prompt scope.

In the output above, the extra sentence changed the start of the answer and nothing else. It is the only difference between the last two requests. To keep the edit, copy the new sentence into `INSTRUCTION` and put your next idea in `value`. ContextPlay never changes your file.

With one prompt, you could also call the model twice yourself. ContextPlay helps most when a search, a tool or another agent comes before the call. It has the input saved, so none of that runs again.

**Limit.** A live model can word the same answer differently each time. Run the comparison a few times before you decide.

## If it does not match

- **`Command failed`** with `ask.mjs` in it: the script that asks Claude stopped. Read the first error in the output. The rest repeats it.
- **`Could not resolve authentication method`**: the key is not set in this terminal. Run the `export` line again.
- **`Cannot find module`** or **`Cannot find package`**: you are in another folder, a file has another name or the packages are missing. Go to `museum-node`, check both file names and run the `npm install` line again.
- **A `404` error that names a model**: `MODEL` is still set in this terminal from another framework's page, or your account cannot use that model. Run `unset MODEL`, or set it to a model you can use. **Not verified here.** This comes from the Claude API documentation, not from a run.
- **`ReferenceError`**: a JavaScript block is missing or out of order.
- **Every answer starts with `Today:`**: the new sentence is already in `INSTRUCTION`. Take it out there, or put another idea in `value`.

## See the same edit in Studio

![ContextPlay Studio with the one-step museum workflow: the edited instruction and the baseline and candidate answers](screenshots/studio-museum-simple-prompt.png)

Studio is ContextPlay's web interface, and it runs on your own machine. This is the same question and edit there, offline and with a scripted model. Studio runs its own copy of the workflow, not your JavaScript file, so its call counts differ. [Open the museum workflows in Studio](studio-museum.md) shows how to get this screen.

## Next

- [Node.js: answer from your documents](example-node-rag.md) adds a search before the model call.
- [All five Node.js examples](example-node.md)
- [Use ContextPlay in your own app](your-own-app.md). The page uses Python.

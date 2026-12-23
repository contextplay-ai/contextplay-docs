# Node.js: one agent with one tool

**Do** · Level 3 of 5 · 15 minutes · Node.js 20 or later, an Anthropic key · needs network

A visitor asks, "When does Orbit open today?" The model cannot know, so it asks for a tool. Your code looks up the time, and the model writes the answer. You want the answer to name the hall first. Can you test that without running the tool again?

Yes. ContextPlay saves what each model call received, including the tool's result. You replay only the last call, the one that writes the answer.

[![The tool runs once. Its result goes to the current instruction and to the edited instruction, and gives a baseline answer and a candidate answer](diagrams/example-one-tool.svg)](diagrams/example-one-tool.svg)

You write two small files. The run shown below made four model calls. The model decides when to use its tool, so yours can make more or fewer. Each call is billed to your own key.

## 1. Set up

If you did another Node.js level, keep its folder and terminal and go to step 3. After another framework, open a new terminal first.

```sh
mkdir museum-node
cd museum-node
npm init -y
npm install contextplay@0.1.0 @anthropic-ai/sdk@1.25.0
export ANTHROPIC_API_KEY="paste-your-key-here"
```

This page uses Claude. The [LangChain examples](example-langchain.md) also run on OpenAI, but they use Python. To stay in Node.js, change `ask.mjs` in step 2 so that it turns the request, with its tools and tool results, into OpenAI's form and the reply back into Claude's.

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

## 3. Write the tool

Create a second file named `one-tool.mjs`. Every other JavaScript block on this page goes into it, in order.

```js
import { execFileSync } from "node:child_process";

import { Experiment } from "contextplay";

const TIMES = { orbit: "Orbit opens at 10:30 in Hall B." };

function getOpeningTime({ exhibit }) {
  console.log(`  tool: get_opening_time(${exhibit})`);
  return TIMES[exhibit.toLowerCase()] ?? "No exhibit has that name.";
}

const TOOLS = [
  {
    name: "get_opening_time",
    description: "Return today's opening time and hall for one exhibit.",
    input_schema: {
      type: "object",
      properties: { exhibit: { type: "string" } },
      required: ["exhibit"],
    },
  },
];
```

A tool is a function the model may ask for. `TOOLS` describes it to the model: its name, what it returns and the input it needs. The model reads the description to decide when to ask. The `console.log` line lets you see each time the tool really runs.

## 4. Write the instruction you want to change

```js
const INSTRUCTION =
  "You run a museum help desk. Look up times with your tool. Reply in one sentence.";
const RELEASE = { desk: { instruction: INSTRUCTION } };
```

`INSTRUCTION` is your prompt. `RELEASE` tells ContextPlay which instruction it may change. The agent is one step, named `desk`.

## 5. Connect ContextPlay

```js
function render(step, recipe, inputs) {
  return { system: recipe.instruction, tools: TOOLS, messages: inputs };
}

function infer(step, request) {
  const input = JSON.stringify(request);
  return JSON.parse(execFileSync(process.execPath, ["ask.mjs"], { input, encoding: "utf8" }));
}
```

- `render` puts the instruction and the tool in front of the conversation so far. `recipe` holds the current instruction or the edited one.
- `infer` runs `ask.mjs` with that request. It is the only place in this file that calls the model. It returns every block of the reply, because one of them may ask for a tool.

## 6. Build the agent

```js
const text = (reply) => reply.find((block) => block.type === "text").text;

function workflow(question, invoke) {
  const messages = [{ role: "user", content: question }];
  for (let turn = 0; turn < 10; turn++) {
    const reply = invoke("desk", messages);
    const uses = reply.filter((block) => block.type === "tool_use");
    if (uses.length === 0) return text(reply);
    const results = uses.map((use) => ({
      type: "tool_result",
      tool_use_id: use.id,
      content: getOpeningTime(use.input),
    }));
    messages.push({ role: "assistant", content: reply }, { role: "user", content: results });
  }
  throw new Error("The agent did not finish in 10 turns.");
}
```

Claude replies with a list of blocks. `text` finds the one that holds the answer.

`workflow` is the usual agent loop. Each turn asks the model. If the reply asks for a tool, your code runs it, adds the reply and the result to the conversation and asks again. If not, the loop ends. The limit of 10 turns stops an agent that keeps asking, because every turn costs money.

One line belongs to ContextPlay: `invoke("desk", messages)`. `invoke` is the function ContextPlay gives to `workflow`. Each pass through it saves one call.

## 7. Run the agent once

```js
const experiment = new Experiment(RELEASE, render, infer, workflow);
const question = "When does Orbit open today?";
const first = experiment.run("workflow", undefined, { entry: question }).candidate;
console.log("app       ", first.result);
```

`"workflow"` runs the whole agent. `undefined` stands where the edit will go. A single run is always named `candidate`, even without an edit.

`first.calls` now holds every model call the agent made. In the first one the model asked for the tool. In the last one it read the tool's result and wrote the answer.

## 8. Replay only the last call

The saved turns can hold Claude's hidden reasoning, even if you never asked for it. That reasoning belongs to the instruction it was written under. Under another one, Claude can refuse it with an error. So take it out first:

```js
/** Keep what each turn said and which tools it called. Drop the hidden reasoning. */
function plain(messages) {
  const hidden = ["thinking", "redacted_thinking"];
  const spoken = (blocks) => blocks.filter((block) => !hidden.includes(block.type));
  return messages.map((turn) =>
    turn.role === "assistant" ? { ...turn, content: spoken(turn.content) } : turn,
  );
}
```

Then replay the call:

```js
const lastCall = first.calls.at(-1);
const saved = { step: "desk", inputs: plain(lastCall.inputs) };
const value = INSTRUCTION + " Name the hall before the time.";
const edit = { step: "desk", field: "instruction", value };
const arms = experiment.run("prompt", edit, { snapshot: saved, compare: true });
for (const [arm, run] of Object.entries(arms)) {
  console.log(arm.padEnd(10), text(run.result));
}
```

`saved` is the conversation right before the final answer: the question, the tool request and the tool's result. `"prompt"` sends it to the model twice: `baseline` uses the current instruction and `candidate` uses the edited one.

`lastCall` also holds the request that was sent, hidden reasoning included. ContextPlay refuses a saved call whose input no longer matches its request. So `saved` takes only the step and the cleaned input.

Run the file:

```sh
node one-tool.mjs
```

```text
  tool: get_opening_time(Orbit)
app        Orbit opens at 10:30 in Hall B.
baseline   Orbit opens at 10:30 in Hall B.
candidate  Go to Hall B: Orbit opens at 10:30.
```

The answers come from a scripted test model, so your wording will differ. **Check** two things: the `tool:` line appears above `app` and never below it, and `candidate` names the hall first.

## What happened

| Line | Scope | Model calls | Tool runs |
| --- | --- | ---: | ---: |
| `app` | `"workflow"` | 2 | 1 |
| `baseline` | `"prompt"` | 1 | 0 |
| `candidate` | `"prompt"` | 1 | 0 |

The replay did not touch your tool. That matters when a tool is slow, costs money or sends something. To keep the edit, copy the new sentence into `INSTRUCTION` and put your next idea in `value`.

**Limit.** This tests how the agent writes its answer. It does not test whether the edited instruction would still make the agent ask for the tool. Level 4 tests that.

A live model can word an answer differently each time, so run the comparison a few times before you decide.

## If it does not match

- **`Command failed`** with `ask.mjs` in it: the script that asks Claude stopped. Read the first error in the output. The rest repeats it.
- **`Could not resolve authentication method`**: the key is not set in this terminal. Run the `export` line again.
- **`Cannot find module`** or **`Cannot find package`**: you are in another folder, a file has another name or the packages are missing. Go to `museum-node`, check both file names and run the `npm install` line again.
- **A `404` error that names a model**: `MODEL` is still set in this terminal from another framework's page, or your account cannot use that model. Run `unset MODEL`, or set it to a model you can use. **Not verified here.** This comes from the Claude API documentation, not from a run.
- **A `400` error that mentions a `thinking` block**: the saved turns still hold hidden reasoning. Check that `saved` uses `plain(...)`.
- **`Cannot read properties of undefined (reading 'text')`**: the model asked for the tool again. A prompt replay makes one call and runs no tool. Run the file again.
- **No `tool:` line appears**: the model answered without looking. Check the description and the instruction against steps 3 and 4.

## See the same edit in Studio

![ContextPlay Studio with the one-tool museum workflow: the saved tool result, the edited instruction and both answers](screenshots/studio-museum-one-tool.png)

Studio is ContextPlay's web interface, and it runs on your own machine. This is the same question and edit there, offline and with a scripted model. Studio runs its own copy of the workflow, not your JavaScript file, so its call counts differ. [Open the museum workflows in Studio](studio-museum.md) shows how to get this screen.

## Next

- [Node.js: one agent with several tools and reasoning](example-node-many-tools.md) compares whole runs, tool choices included.
- [All five Node.js examples](example-node.md)
- [Replay one call](replay-one-call.md). The page uses Python.

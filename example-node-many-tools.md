# Node.js: one agent with several tools and reasoning

**Do** · Level 4 of 5 · 15 minutes · Node.js 20 or later, an Anthropic key · needs network

"Two adults, one child, one backpack: when can we see Orbit, and what do we pay?" The agent has to reason: which facts does it need, which tool has each one, and what is the total? Its answer forgets the backpack. You add a sentence: "Check the rule for any bag first." Does the agent now look it up?

An edit like this can change which tools the agent picks. One saved call cannot show that, so you run the whole agent twice and compare the two runs.

[![The same question goes to the planner with the current instruction and to the planner with the edited instruction. Each one chooses its own tools and gives its own answer](diagrams/example-many-tools.svg)](diagrams/example-many-tools.svg)

You write two files. The run shown below made seven model calls. The model decides which tools to use, so yours can make more or fewer. Each call is billed to your own key.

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

## 3. Write three tools

Create a second file named `many-tools.mjs`. Every other JavaScript block on this page goes into it, in order.

```js
import { execFileSync } from "node:child_process";

import { Experiment } from "contextplay";

const EXHIBITS = { orbit: "Orbit opens at 10:30 in Hall B." };
const PRICES = { adult: "An adult ticket costs 12 euros.", child: "A child ticket costs 5 euros." };
const BAGS = { backpack: "Backpacks go in the free lockers by the main entrance." };

const FUNCTIONS = {
  get_exhibit: ({ name }) => EXHIBITS[name.toLowerCase()] ?? "No exhibit has that name.",
  get_ticket_price: ({ visitor }) => PRICES[visitor.toLowerCase()] ?? "Use adult or child.",
  get_bag_rule: ({ bag }) => BAGS[bag.toLowerCase()] ?? "Small bags may stay with you.",
};

/** The input of a tool that needs one piece of text. */
function needs(name) {
  return { type: "object", properties: { [name]: { type: "string" } }, required: [name] };
}

const TOOLS = [
  {
    name: "get_exhibit",
    description: "Return the opening time and hall of one exhibit.",
    input_schema: needs("name"),
  },
  {
    name: "get_ticket_price",
    description: "Return the ticket price for one visitor type: adult or child.",
    input_schema: needs("visitor"),
  },
  {
    name: "get_bag_rule",
    description: "Return the museum rule for one kind of bag, such as backpack.",
    input_schema: needs("bag"),
  },
];
```

`FUNCTIONS` holds the code of each tool. `TOOLS` describes the same three tools to the model: a name, what it returns and the input it needs. The model reads the descriptions and picks.

## 4. Write the instruction you want to change

```js
const INSTRUCTION =
  "You plan museum visits. Look up every fact with a tool. Use at most three sentences.";
const RELEASE = { planner: { instruction: INSTRUCTION } };
```

`INSTRUCTION` is your prompt. `RELEASE` tells ContextPlay which instruction it may change. The agent is one step, named `planner`.

## 5. Connect ContextPlay

```js
function render(step, recipe, inputs) {
  return {
    system: recipe.instruction,
    output_config: { effort: "medium" },
    tools: TOOLS,
    messages: inputs,
  };
}

function infer(step, request) {
  const input = JSON.stringify(request);
  return JSON.parse(execFileSync(process.execPath, ["ask.mjs"], { input, encoding: "utf8" }));
}
```

- `render` puts the instruction and the tools in front of the conversation so far. `recipe` holds the current instruction or the edited one. The model reasons before it acts: it plans which tool to call, reads the result and plans again. `effort` sets how much. `high` reasons longer and costs more, and can lead to more tool calls. Both runs use the same level.
- `infer` runs `ask.mjs` with that request. It is the only place in this file that calls the model. It returns every block of the reply, because some of them may ask for tools.

## 6. Build the agent

```js
const text = (reply) => reply.find((block) => block.type === "text").text;
const toolUses = (reply) => reply.filter((block) => block.type === "tool_use");

function workflow(question, invoke) {
  const messages = [{ role: "user", content: question }];
  for (let turn = 0; turn < 10; turn++) {
    const reply = invoke("planner", messages);
    const uses = toolUses(reply);
    if (uses.length === 0) return text(reply);
    const results = uses.map((use) => ({
      type: "tool_result",
      tool_use_id: use.id,
      content: FUNCTIONS[use.name](use.input),
    }));
    messages.push({ role: "assistant", content: reply }, { role: "user", content: results });
  }
  throw new Error("The agent did not finish in 10 turns.");
}
```

Claude replies with a list of blocks. `text` finds the one that holds the answer, and `toolUses` finds the ones that ask for a tool.

`workflow` is the usual agent loop. Each turn asks the model. If the reply asks for tools, your code runs them, adds the reply and the results to the conversation and asks again. If not, the loop ends. The limit of 10 turns stops an agent that keeps asking, because every turn costs money.

One line belongs to ContextPlay: `invoke("planner", messages)`. `invoke` is the function ContextPlay gives to `workflow`. Every model call in the loop goes through it and is saved.

## 7. Compare two whole runs

```js
const question =
  "Two adults, one child, one backpack: when can we see Orbit, and what do we pay?";
const value = INSTRUCTION + " Check the rule for any bag first.";
const edit = { step: "planner", field: "instruction", value };
const experiment = new Experiment(RELEASE, render, infer, workflow);
const arms = experiment.run("workflow", edit, { entry: question, compare: true });
for (const [arm, run] of Object.entries(arms)) {
  const uses = run.calls.flatMap((call) => toolUses(call.response));
  console.log(`${arm}: ${run.calls.length} model calls`);
  console.log("  tools ", uses.map((use) => use.name).join(", "));
  console.log("  answer", run.result);
}
```

`"workflow"` runs the whole agent from the question. With `compare: true` it does so twice: `baseline` with the current instruction, then `candidate` with the edited one. Each run saves its own calls, so you can list the tools each one asked for.

Run the file:

```sh
node many-tools.mjs
```

```text
baseline: 3 model calls
  tools  get_exhibit, get_ticket_price, get_ticket_price
  answer Orbit opens at 10:30 in Hall B. You pay 29 euros.
candidate: 4 model calls
  tools  get_exhibit, get_ticket_price, get_ticket_price, get_bag_rule
  answer Orbit opens at 10:30 in Hall B. You pay 29 euros. Backpacks go in a locker.
```

This output comes from a scripted test model, so your calls and wording will differ. **Check** the two `tools` lines: only `candidate` should list `get_bag_rule`. If both do, the agent looked the rule up anyway, and this time the extra sentence made no difference. A live model can pick other tools on the next run, so run the file a few times before you keep or drop the sentence.

## What happened

Both runs went through the whole agent, tools included. That is workflow scope. In the output above, the extra sentence led to one more tool run and one more fact in the answer. To keep the edit, copy the sentence into `INSTRUCTION` and put your next idea in `value`.

**Limit.** Every tool really runs, both times. Before you compare an agent that sends mail or takes payments, swap those tools for test versions.

## If it does not match

- **`Command failed`** with `ask.mjs` in it: the script that asks Claude stopped. Read the first error in the output. The rest repeats it.
- **`Could not resolve authentication method`**: the key is not set in this terminal. Run the `export` line again.
- **`Cannot find module`** or **`Cannot find package`**: you are in another folder, a file has another name or the packages are missing. Go to `museum-node`, check both file names and run the `npm install` line again.
- **A `404` error that names a model**: `MODEL` is still set in this terminal from another framework's page, or your account cannot use that model. Run `unset MODEL`, or set it to a model you can use. **Not verified here.** This comes from the Claude API documentation, not from a run.
- **An answer misses a fact, or says there is no such exhibit**: the model used another spelling, so the tool found nothing. Add `console.log(uses);` as the last line of the last loop to see what it asked for.
- **`The agent did not finish in 10 turns.`**: the model keeps asking for tools. Check the tables and descriptions against step 3.

## See the same edit in Studio

![ContextPlay Studio with the planner workflow: the edited instruction, the calls of each run and both answers](screenshots/studio-museum-many-tools.png)

Studio is ContextPlay's web interface, and it runs on your own machine. This is the same question and edit there, offline and with a scripted model. Studio runs its own copy of the workflow, not your JavaScript file, so its call counts differ. Its scripted model cannot choose tools, so both runs list the same three. [Open the museum workflows in Studio](studio-museum.md) shows how to get this screen.

## Next

- [Node.js: a team of agents with tools and reasoning](example-node-multi-agent.md) splits this work between three agents.
- [All five Node.js examples](example-node.md)
- [Replay a whole workflow](replay-workflow.md). The page uses Python.

# Node.js: a team of agents with tools and reasoning

**Do** · Level 5 of 5 · 20 minutes · Node.js 20 or later, an Anthropic key · needs network

"Two adults, one child, one backpack: when can we see Orbit, and what do we pay?" This time a team answers, and each agent reasons about its own part. A scout looks up the hall, the time and the bag rule. A cashier adds up the tickets. A host writes one reply from their notes.

You want the reply to show how the price adds up: 12 + 12 + 5 = 29. The cashier works out the price, but the visitor only reads the host. If you change the cashier's instruction, does the change reach the visitor?

[![The scout and the cashier each read the question. The host reads the question and both answers, and writes one reply. The edited instruction goes to the cashier only](diagrams/example-agents-in-order.svg)](diagrams/example-agents-in-order.svg)

You write two files. The run shown below made 14 model calls. The agents decide which tools to use, so yours can make more or fewer. Each call is billed to your own key.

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

## 3. Write the tools and hand them out

Create a second file named `multi-agent.mjs`. Every other JavaScript block on this page goes into it, in order.

```js
import { execFileSync } from "node:child_process";

import { Experiment } from "contextplay";

const EXHIBITS = { orbit: "Orbit opens at 10:30 in Hall B." };
const PRICES = { adult: "An adult ticket costs 12 euros.", child: "A child ticket costs 5 euros." };
const BAGS = { backpack: "Backpacks go in the free lockers by the main entrance." };

const FUNCTIONS = {
  get_exhibit: ({ name }) => EXHIBITS[name.toLowerCase()] ?? "No exhibit has that name.",
  get_bag_rule: ({ bag }) => BAGS[bag.toLowerCase()] ?? "Small bags may stay with you.",
  get_ticket_price: ({ visitor }) => PRICES[visitor.toLowerCase()] ?? "Use adult or child.",
  add_up: ({ prices }) => String(prices.reduce((sum, price) => sum + price, 0)),
};

/** The input of a tool that needs one value: text, unless you name another type. */
function needs(name, type = { type: "string" }) {
  return { type: "object", properties: { [name]: type }, required: [name] };
}

const TOOLS = {
  scout: [
    {
      name: "get_exhibit",
      description: "Return the opening time and hall of one exhibit.",
      input_schema: needs("name"),
    },
    {
      name: "get_bag_rule",
      description: "Return the museum rule for one kind of bag, such as backpack.",
      input_schema: needs("bag"),
    },
  ],
  cashier: [
    {
      name: "get_ticket_price",
      description: "Return the ticket price for one visitor type: adult or child.",
      input_schema: needs("visitor"),
    },
    {
      name: "add_up",
      description: "Add a list of ticket prices in euros.",
      input_schema: needs("prices", { type: "array", items: { type: "integer" } }),
    },
  ],
};
```

`FUNCTIONS` holds the code of each tool. `TOOLS` describes the tools to the model and gives each agent its own. The host has none: it only writes.

## 4. Write one instruction per agent

```js
const RELEASE = {
  scout: { instruction: "Look up the time, the hall and the bag rule. Use two sentences." },
  cashier: { instruction: "Look up each ticket price and add them up. Use one sentence." },
  host: { instruction: "Write one friendly reply from the notes. Leave no fact out." },
};
```

`RELEASE` tells ContextPlay which instructions it may change. With three entries, you can edit one agent and leave the other two alone.

## 5. Connect ContextPlay

```js
function render(step, recipe, inputs) {
  const request = {
    system: recipe.instruction,
    output_config: { effort: "medium" },
    messages: inputs,
  };
  if (TOOLS[step]) request.tools = TOOLS[step];
  return request;
}

function infer(step, request) {
  const input = JSON.stringify(request);
  return JSON.parse(execFileSync(process.execPath, ["ask.mjs"], { input, encoding: "utf8" }));
}
```

- `render` puts that agent's instruction and tools in front of its conversation. `recipe` holds that agent's instruction, current or edited. `effort` sets how much each agent reasons before it calls a tool or answers.
- `infer` runs `ask.mjs` with that request. It is the only place in this file that calls the model.

Both receive `step`, the name of the agent that is asking.

## 6. Build the agents

```js
const text = (reply) => reply.find((block) => block.type === "text").text;

/** One agent is a small loop: the model asks for tools until it can answer. */
function runAgent(step, question, invoke) {
  const messages = [{ role: "user", content: question }];
  for (let turn = 0; turn < 10; turn++) {
    const reply = invoke(step, messages);
    const uses = reply.filter((block) => block.type === "tool_use");
    if (uses.length === 0) return text(reply);
    const results = uses.map((use) => ({
      type: "tool_result",
      tool_use_id: use.id,
      content: FUNCTIONS[use.name](use.input),
    }));
    messages.push({ role: "assistant", content: reply }, { role: "user", content: results });
  }
  throw new Error(`The ${step} did not finish in 10 turns.`);
}
```

The scout and the cashier share this loop. Each turn asks the model. If the reply asks for tools, your code runs them, adds the reply and the results to the conversation and asks again. If not, the loop ends and `text` picks the answer out of the reply.

`invoke(step, messages)` is the ContextPlay line. ContextPlay gives `invoke` to `workflow`, which you write next. It saves each call under the agent's own name. The limit of 10 turns stops an agent that keeps asking for tools, because every turn costs money.

## 7. Connect the team

```js
function workflow(question, invoke) {
  const facts = runAgent("scout", question, invoke);
  const price = runAgent("cashier", question, invoke);
  const notes = `Question: ${question}\nScout: ${facts}\nCashier: ${price}`;
  return text(invoke("host", [{ role: "user", content: notes }]));
}
```

The workflow runs the agents in order. The scout and the cashier each read the question. The host reads the question and their final texts, not their tool calls or their reasoning. This is the handoff: the host knows the price only through the cashier's sentence.

## 8. Edit one agent and compare two whole runs

```js
const question =
  "Two adults, one child, one backpack: when can we see Orbit, and what do we pay?";
const value = RELEASE.cashier.instruction + " Show the sum.";
const edit = { step: "cashier", field: "instruction", value };
const experiment = new Experiment(RELEASE, render, infer, workflow);
const arms = experiment.run("workflow", edit, { entry: question, compare: true });
for (const [arm, run] of Object.entries(arms)) {
  console.log(`${arm}: ${run.calls.length} model calls`);
  for (const step of Object.keys(RELEASE)) {
    const last = run.calls.findLast((call) => call.step === step);
    console.log(`  ${step.padEnd(8)}${text(last.response)}`);
  }
}
```

`"workflow"` runs the whole team from the question, twice: `baseline` uses your three instructions, and `candidate` changes the cashier's only. The loop prints the last thing each agent said.

Run the file:

```sh
node multi-agent.mjs
```

```text
baseline: 7 model calls
  scout   Orbit opens at 10:30 in Hall B. Backpacks go in a locker.
  cashier You pay 29 euros.
  host    Orbit opens at 10:30 in Hall B. You pay 29 euros. Backpacks go in a locker.
candidate: 7 model calls
  scout   Orbit opens at 10:30 in Hall B. Backpacks go in a locker.
  cashier You pay 12 + 12 + 5 = 29 euros.
  host    Orbit opens at 10:30 in Hall B. You pay 12 + 12 + 5 = 29 euros. Backpacks go in a locker.
```

This output comes from a scripted test model, so your calls and wording will differ. **Check** the `cashier` lines first: only `candidate` shows the sum. Then read the `host` lines to see whether the sum reached the visitor.

## What happened

| Agent | Instruction in `candidate` | Its last message |
| --- | --- | --- |
| Scout | Unchanged | Unchanged |
| Cashier | Edited | Now shows the sum |
| Host | Unchanged | Now shows the sum, because it reads the cashier's note |

You edited one agent and saw the effect on another one.

If a live host drops the sum, test a second edit. One run tests one edit, so first write `Show the sum.` into the cashier's text in `RELEASE`. Then change both `cashier` names in step 8 to `host`, and `Show the sum.` to `Keep the sum.`

**Limit.** A live model can change the scout's words too, although nobody edited it. Compare the facts, not the exact words, and run the comparison a few times before you decide.

Every tool really runs, both times. Before you compare a team that sends mail or takes payments, swap those tools for test versions.

## If it does not match

- **`Command failed`** with `ask.mjs` in it: the script that asks Claude stopped. Read the first error in the output. The rest repeats it.
- **`Could not resolve authentication method`**: the key is not set in this terminal. Run the `export` line again.
- **`Cannot find module`** or **`Cannot find package`**: you are in another folder, a file has another name or the packages are missing. Go to `museum-node`, check both file names and run the `npm install` line again.
- **A `404` error that names a model**: `MODEL` is still set in this terminal from another framework's page, or your account cannot use that model. Run `unset MODEL`, or set it to a model you can use. **Not verified here.** This comes from the Claude API documentation, not from a run.
- **The host leaves out a fact**: print `run.calls.at(-1).request` and check that the notes contain it. If they do not, look at the agent before it.
- **`unknown step or field`**: `step` and `field` in `edit` must be names from `RELEASE`, such as `cashier` and `instruction`.

## See the same edit in Studio

![ContextPlay Studio with the three-agent museum workflow: the scout, cashier and host, and both replies](screenshots/studio-museum-multi-agent.png)

Studio is ContextPlay's web interface, and it runs on your own machine. This is the same question and edit there, offline and with a scripted model. Studio runs its own copy of the workflow, not your JavaScript file, so its call counts differ. [Open the museum workflows in Studio](studio-museum.md) shows how to get this screen.

## Next

- [Use ContextPlay in your own app](your-own-app.md) applies these steps to code you already have. The page uses Python.
- [All five Node.js examples](example-node.md)
- [Replay a whole workflow](replay-workflow.md). The page uses Python.

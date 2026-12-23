# Node.js examples

**Do** · Beginner to advanced · 10 to 20 minutes per level · Node.js 20 or later, an Anthropic key · needs network

You have a Node.js app that calls Claude and an idea for a better instruction. These five small apps show how to try it: change the instruction, run the old and the new version, and compare. They use Anthropic's own Node.js SDK and no framework.

| Level | You build | You learn to |
| --- | --- | --- |
| [1. One prompt](example-node-simple-prompt.md) | A help desk that answers one question | Compare an old and a new instruction |
| [2. Answer from your documents (RAG)](example-node-rag.md) | A search over a small museum guide | Change the instruction and keep the pages it found |
| [3. One agent, one tool](example-node-one-tool.md) | An agent that looks up a time | Replay the last call without running the tool again |
| [4. One agent, several tools, reasoning](example-node-many-tools.md) | An agent that plans a visit | See whether an edit changes the tools the agent picks |
| [5. A team of agents, several tools, reasoning](example-node-multi-agent.md) | A scout, a cashier and a host | Edit one agent and follow the effect to the last one |

Every page stands alone: you set up, build two files step by step, run the app and read the result. Start with level 1 if ContextPlay is new to you. Otherwise open the level that looks like your app.

These pages use Claude. The [LangChain examples](example-langchain.md) also run on OpenAI, but they use Python. To stay in Node.js, change `ask.mjs`, the short script that sends each request, so that it turns the request into OpenAI's form and the reply back into Claude's.

## Where ContextPlay fits

Your app stays plain JavaScript. In the place where it calls the model, one call changes. Before:

```js
const { content } = await client.messages.create({
  model: MODEL, max_tokens: 16000, system: INSTRUCTION, messages,
});
```

After:

```js
const content = invoke("desk", messages);
```

`"desk"` is the name you give this model step. `invoke` saves what the step received, calls the model through your own function and saves the answer. Around your code you write four small things:

| You write | What it is for |
| --- | --- |
| `RELEASE` | The instructions ContextPlay may change, one entry per step |
| `render` | Builds the request from an instruction and an input |
| `infer` | Sends the request. The only place that calls the model |
| `workflow` | Runs your app. ContextPlay calls it and passes in `invoke` |

The `await` is gone, because ContextPlay runs ordinary functions only. An `async` one fails with an error such as `infer must be a synchronous callback`. Anthropic's client needs `await`, so its call moves into the script `ask.mjs`. `infer` starts that script and waits until it has finished.

**Limit.** The same goes for the rest of your workflow. If a search or a tool needs `await`, move it into a small script too.

Saved calls stay in your program's memory. ContextPlay writes no file and sends nothing over the network.

## Seven words these pages use

| Word | Meaning |
| --- | --- |
| Context | Everything the model receives in one call. On these pages you edit one part of it, the instruction |
| Step | A named place in your app that calls the model. An agent with tools calls it several times, and an edit applies to every one of those calls |
| Arm | One of the two runs in a comparison |
| Baseline | The arm with your current instruction |
| Candidate | The arm with your edited instruction. A single run has this name too |
| Prompt scope | Repeat one saved call. No other step and no tool runs |
| Workflow scope | Run the whole app again, tools included |

## More with Node.js

- [Follow a streamed answer](example-streaming.md): record how each stream ended. The page uses Python and links to the Node.js version.
- [Node.js SDK README](https://github.com/contextplay-ai/contextplay/blob/main/sdk/typescript/README.md): use the package with TypeScript.

## Next

- [Node.js: one prompt](example-node-simple-prompt.md)
- [Use ContextPlay in your own app](your-own-app.md). The page uses Python.
- [The same five levels in other frameworks](examples-index.md)

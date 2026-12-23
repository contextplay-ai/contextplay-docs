# LangGraph examples

**Do** · Beginner to advanced · 10 to 20 minutes per level · Python 3.11 or later, an Anthropic or OpenAI key · needs network

You have a LangGraph app and an idea for a better instruction. These five small apps show how to try it: change the instruction, run the old and the new version, and compare. Each one runs on a real Claude or OpenAI model.

| Level | You build | You learn to |
| --- | --- | --- |
| [1. One prompt](example-langgraph-simple-prompt.md) | A help desk that answers one question | Compare an old and a new instruction |
| [2. Answer from your documents (RAG)](example-langgraph-rag.md) | A search over a small museum guide | Change the instruction and keep the pages it found |
| [3. One agent, one tool](example-langgraph-one-tool.md) | An agent that looks up a time | Replay the last call without running the tool again |
| [4. One agent, several tools, reasoning](example-langgraph-many-tools.md) | An agent that plans a visit | See whether an edit changes the tools the agent picks |
| [5. A team of agents, several tools, reasoning](example-langgraph-multi-agent.md) | A scout, a cashier and a host | Edit one agent and follow the effect to the last one |

Every page stands alone: you set up, build one file step by step, run it and read the result. Start with level 1 if ContextPlay is new to you. Otherwise open the level that looks like your app.

## Where ContextPlay fits

Your graph stays a normal LangGraph graph. Inside a node, the model call changes. Before:

```python
system = {"role": "system", "content": INSTRUCTION}
reply = model.invoke([system, *state["messages"]])
```

After:

```python
reply = invoke("desk", state["messages"])
```

`"desk"` is the name you give this model step. The instruction moves out of the node and into `RELEASE`, where ContextPlay can change it. If it stays in the node too, the model reads the old and the new one together. `invoke` saves what the step received, calls the model through your own function and saves the answer. Around the graph you write four small things:

| You write | What it is for |
| --- | --- |
| `RELEASE` | The instructions ContextPlay may change, one entry per step |
| `render` | Builds the request from an instruction and an input |
| `infer` | Sends the request. The only place that calls the model |
| `workflow` | Builds and runs your graph. ContextPlay calls it and passes in `invoke` |

Write all three functions with `def`, not `async def`. Saved calls stay in your program's memory. ContextPlay writes no file and sends nothing over the network.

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

## If your app looks different

You can skip this until you connect an app of your own.

| Your graph has | What to do |
| --- | --- |
| A checkpointer | Use a new `thread_id` for every run, such as `str(uuid.uuid4())`. With a shared one, `candidate` also reads what `baseline` asked and answered. Claude can refuse that request |
| `async def` nodes | Start the graph inside `workflow` with `asyncio.run(graph.ainvoke(...))`. Call `invoke` without `await`, and let `infer` call `model.invoke`, not `model.ainvoke` |
| `create_agent` inside a node | That agent calls the model for you. [LangChain examples](example-langchain.md#where-contextplay-fits) shows the function that connects it |

## More with LangGraph

- [Edit one side of a branch](example-langgraph-branch.md): a router picks one of two nodes, and you see which one your edit reached.
- [Add ContextPlay to a four-agent research app](example-langgraph-research-agents.md): a longer app with a PDF, web search and four agents.
- [Replay a reviewed app with the launcher](replay-launcher.md): one command, for a small offline script that a colleague approved.
- [Record which calls ran](observe.md) without saving their text. The LangGraph hooks are in [the integration notes](integrations.md#langgraph).

## Next

- [LangGraph: one prompt](example-langgraph-simple-prompt.md)
- [Use ContextPlay in your own app](your-own-app.md)
- [The same five levels in other frameworks](examples-index.md)

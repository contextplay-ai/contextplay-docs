# LangChain examples

**Do** · Beginner to advanced · 10 to 20 minutes per level · Python 3.11 or later, an Anthropic or OpenAI key · needs network

You have a LangChain app and an idea for a better instruction. These five small apps show how to try it: change the instruction, run the old and the new version, and compare. Each one runs on a real Claude or OpenAI model.

| Level | You build | You learn to |
| --- | --- | --- |
| [1. One prompt](example-langchain-simple-prompt.md) | A help desk that answers one question | Compare an old and a new instruction |
| [2. Answer from your documents (RAG)](example-langchain-rag.md) | A search over a small museum guide | Change the instruction and keep the pages it found |
| [3. One agent, one tool](example-langchain-one-tool.md) | An agent that looks up a time | Replay the last call without running the tool again |
| [4. One agent, several tools, reasoning](example-langchain-many-tools.md) | An agent that plans a visit | See whether an edit changes the tools the agent picks |
| [5. A team of agents, several tools, reasoning](example-langchain-multi-agent.md) | A host who asks a scout and a cashier | Edit one agent and follow the effect to the host |

Every page stands alone: you set up, build one file step by step, run it and read the result. Start with level 1 if ContextPlay is new to you. Otherwise open the level that looks like your app.

## Where ContextPlay fits

Your app stays a normal LangChain app. If your code calls the model itself, as in levels 1 and 2, that call changes. Before:

```python
system = {"role": "system", "content": INSTRUCTION}
reply = model.invoke([system, *messages])
```

After:

```python
reply = invoke("desk", messages)
```

`"desk"` is the name you give this model step. The instruction moves into `RELEASE`, where ContextPlay can change it. If it stays in `messages` too, the model reads the old and the new one together. `invoke` saves what the step received, calls the model through your own function and saves the answer.

If you use `create_agent`, as in levels 3 to 5, the agent calls the model for you. Before:

```python
agent = create_agent(model, TOOLS, system_prompt=INSTRUCTION)
```

After:

```python
@wrap_model_call
def through_contextplay(request, handler):
    return invoke("desk", request.messages)


agent = create_agent(model, TOOLS, middleware=[through_contextplay])
```

`through_contextplay` is a middleware: a function that sits between the agent and the model. Every model call of the agent passes through it, and this is the one place where ContextPlay joins in. The instruction moves from `system_prompt` to `RELEASE`, where ContextPlay can change it. Build the agent inside `workflow`, because ContextPlay passes a new `invoke` to that function for every run.

Around the app you write four small things:

| You write | What it is for |
| --- | --- |
| `RELEASE` | The instructions ContextPlay may change, one entry per step |
| `render` | Builds the request from an instruction and an input |
| `infer` | Sends the request. The only place that calls the model |
| `workflow` | Builds and runs your app. ContextPlay calls it and passes in `invoke` |

With `create_agent`, `infer` also tells the model which tools exist: `model.bind_tools(TOOLS).invoke(request)`. The agent still runs them.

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

| Your agent has | What to do |
| --- | --- |
| A checkpointer | Use a new `thread_id` for every run, such as `str(uuid.uuid4())`. With a shared one, `candidate` also reads what `baseline` asked and answered. Claude can refuse that request |
| Other middleware | Put `through_contextplay` last in the list, so that the others still run |
| Middleware that changes the model, the tools or the settings | The change does not reach the model. Make it in `infer` |
| Middleware that adds system prompt text, for example with `@dynamic_prompt` | The text is lost without an error. Add it in `render` |
| `response_format` | Take it off the agent. With it, `structured_response` is `None`, and an agent without tools can call the model again and again |
| `async def` tools, or another need for `agent.ainvoke` | Write `async def through_contextplay` and let it return `await asyncio.to_thread(invoke, "desk", request.messages)`. Inside `workflow`, start the agent with `asyncio.run(agent.ainvoke(...))` |

## More with LangChain

- [Replay a reviewed app with the launcher](replay-launcher.md): one command, for a small offline script that a colleague approved.
- [Record which calls ran](observe.md) without saving their text. The LangChain hook is in [the integration notes](integrations.md#langchain).

## Next

- [LangChain: one prompt](example-langchain-simple-prompt.md)
- [Use ContextPlay in your own app](your-own-app.md)
- [The same five levels in other frameworks](examples-index.md)

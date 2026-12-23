# Deep Agents examples

**Do** · Beginner to advanced · 10 to 20 minutes per level · Python 3.11 or later, an Anthropic or OpenAI key · needs network

You have a Deep Agents app and an idea for a better instruction. These five small apps show how to try it: change the instruction, run the old and the new version, and compare. Each one runs on a real Claude or OpenAI model.

| Level | You build | You learn to |
| --- | --- | --- |
| [1. One prompt](example-deepagents-simple-prompt.md) | A help desk that answers one question | Compare an old and a new instruction |
| [2. Answer from your documents (RAG)](example-deepagents-rag.md) | A search over a small museum guide | Change the instruction and keep the pages it found |
| [3. One agent, one tool](example-deepagents-one-tool.md) | An agent that looks up a time | Replay the last call without running the tool again |
| [4. One agent, several tools, reasoning](example-deepagents-many-tools.md) | An agent that plans a visit | See whether an edit changes the tools the agent picks |
| [5. A team of agents, several tools, reasoning](example-deepagents-multi-agent.md) | A host who asks a scout and a cashier | Edit one agent and follow the effect to the host |

Every page stands alone: you set up, build one file step by step, run it and read the result. Start with level 1 if ContextPlay is new to you. Otherwise open the level that looks like your app.

## Where ContextPlay fits

Your app stays a normal deep agent. The agent calls the model for you, so you put one small function between the two. Before:

```python
agent = create_deep_agent(model, TOOLS, system_prompt=INSTRUCTION)
```

After:

```python
@wrap_model_call
def through_contextplay(request, handler):
    tools = [convert_to_openai_tool(each) for each in request.tools]
    return invoke("desk", {"messages": request.messages, "tools": tools})


agent = create_deep_agent(model, TOOLS, middleware=[through_contextplay])
```

`through_contextplay` is a middleware: a function that sits between the agent and the model. Every model call of the agent passes through it, and this is the one place where ContextPlay joins in. The instruction moves from `system_prompt` to `RELEASE`, where ContextPlay can change it. Build the agent inside `workflow`, because ContextPlay passes a new `invoke` to that function for every run.

`"desk"` is the name you give this model step. ContextPlay gives you `invoke`: it saves what the step received, calls the model through your own function and saves the answer. A deep agent brings tools of its own, such as `read_file` and `task`, so the tools go along with the messages. `convert_to_openai_tool` writes each tool down as plain data that can be saved and sent again.

Around the agent you write four small things:

| You write | What it is for |
| --- | --- |
| `RELEASE` | The instructions ContextPlay may change, one entry per step |
| `render` | Builds the request from an instruction and an input |
| `infer` | Sends the request. The only place that calls the model |
| `workflow` | Builds and runs your agent. ContextPlay calls it and passes in `invoke` |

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
| Subagents | Give each one its own middleware, as level 5 shows. Without it a subagent still answers, but ContextPlay does not save its calls and no edit reaches them |
| The built-in `general-purpose` helper, which every deep agent can call | The same is true for this one. To cover it, add a subagent of your own with that name and the middleware |
| `system_prompt`, `memory` or `skills` | Their text does not reach the model. Add what it needs in `render` |
| `response_format` | It has no effect, and `structured_response` is `None` |
| A checkpointer | Use a new `thread_id` for every run, such as `str(uuid.uuid4())`. With a shared one, `candidate` also reads what `baseline` asked and answered. Claude can refuse that request |
| Other middleware | Put `through_contextplay` last in the list, so that the others still run. A model that they choose has no effect |
| A retry or fallback middleware | It cannot rescue a failed call, because ContextPlay ends the run at the first error. To retry, set `max_retries` in `init_chat_model`. The default is 2 |
| MCP tools, which need `agent.ainvoke` | Write `async def through_contextplay` and change `invoke("desk", ...)` in it to `await asyncio.to_thread(invoke, "desk", ...)`. Inside `workflow`, start the agent with `asyncio.run(agent.ainvoke(...))` |
| A tool that the provider runs itself, such as Claude's web search | It is a dictionary already. In the list, write `each if isinstance(each, dict) else convert_to_openai_tool(each)` |
| A [harness profile](https://docs.langchain.com/oss/python/deepagents/profiles) | Its prompt text does not reach the model, and tools that it hides are offered again. Deep Agents has a profile built in for some models, such as Claude Sonnet 4.6 |
| Prompt caching for Claude | Deep Agents' own caching is off |

Each arm of a comparison reports `visited`. It is `False` when that run never reached the edited step.

## More with Deep Agents

- [Replay a reviewed app with the launcher](replay-launcher.md): one command, for a small offline script that a colleague approved.
- [Record which calls ran](observe.md) without saving their text. The Deep Agents hooks are in [the integration notes](integrations.md#deep-agents).

## Next

- [Deep Agents: one prompt](example-deepagents-simple-prompt.md)
- [Use ContextPlay in your own app](your-own-app.md)
- [The same five levels in other frameworks](examples-index.md)

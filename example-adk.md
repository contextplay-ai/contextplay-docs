# Google ADK examples

**Do** · Beginner to advanced · 10 to 20 minutes per level · Python 3.11 or later, an Anthropic or OpenAI key · needs network

You have a Google ADK app and an idea for a better instruction. These five small apps show how to try it: change the instruction, run the old and the new version, and compare. Each one runs on a real Claude or OpenAI model.

| Level | You build | You learn to |
| --- | --- | --- |
| [1. One prompt](example-adk-simple-prompt.md) | A help desk that answers one question | Compare an old and a new instruction |
| [2. Answer from your documents (RAG)](example-adk-rag.md) | A search over a small museum guide | Change the instruction and keep the pages it found |
| [3. One agent, one tool](example-adk-one-tool.md) | An agent that looks up a time | Replay the last call without running the tool again |
| [4. One agent, several tools, reasoning](example-adk-many-tools.md) | An agent that plans a visit | See whether an edit changes the tools the agent picks |
| [5. A team of agents, several tools, reasoning](example-adk-multi-agent.md) | A host with a scout and a cashier | Edit one agent and follow the effect to the host |

Every page stands alone: you set up, build one file step by step, run it and read the result. Start with level 1 if ContextPlay is new to you. Otherwise open the level that looks like your app.

## Where ContextPlay fits

Your agent stays a normal ADK agent. Its instruction moves out and one callback goes in. Before:

```python
agent = LlmAgent(name="desk", model=model, instruction=INSTRUCTION)
```

After:

```python
async def through_contextplay(callback_context, llm_request):
    return await asyncio.to_thread(invoke, "desk", llm_request)


agent = LlmAgent(name="desk", model=model, before_model_callback=through_contextplay)
```

ADK runs `before_model_callback` right before each model call and hands it the request. Yours passes that request to `invoke`. `"desk"` is the name you give this model step. `invoke` saves what the step received, calls the model through your own function and saves the answer. The callback returns that answer, so ADK does not call the model itself.

The instruction moves out of the agent and into `RELEASE`, where ContextPlay can change it. If it stays in the agent too, the model reads the old and the new one together.

Around the agent you write four small things:

| You write | What it is for |
| --- | --- |
| `RELEASE` | The instructions ContextPlay may change, one entry per step |
| `render` | Adds an instruction to the request ADK prepared |
| `infer` | Sends the request. The only place that calls the model |
| `workflow` | Builds and runs your agent. ContextPlay calls it and passes in `invoke` |

Write all three functions with `def`, not `async def`. ADK itself is async, so the pages start it with `asyncio.run(...)`. Saved calls stay in your program's memory. ContextPlay writes no file and sends nothing over the network.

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

| Your app has | What to do |
| --- | --- |
| A `root_agent` in `agent.py` | Leave that file as it is and let `workflow` run a copy of the agent, as shown [below](#an-agent-in-agentpy) |
| `{placeholders}` in an instruction | ADK fills them only in an agent's own `instruction`. Keep those sentences in the agent that `workflow` runs, and move only the rest to `RELEASE`. ContextPlay cannot edit the sentences that stay |
| A `before_model_callback` already | Keep it, first in a list: `before_model_callback=[yours, through_contextplay]` |
| An `after_model_callback` | ADK skips it, because `through_contextplay` returns the answer. Call it yourself in `through_contextplay`, on the answer from `invoke` |
| One runner or one session for everything | Make a new `InMemoryRunner` inside `workflow`, as on these pages. Each run then starts a new session. In a shared one, `candidate` also reads what `baseline` asked and answered |
| `AnthropicLlm` in place of LiteLLM | Keep it in your agents. Only `infer` calls the model, and it can use LiteLLM as on these pages |
| A notebook or an async function around it | Write `await asyncio.to_thread(experiment.run, "workflow", entry=question)` in place of `experiment.run(...)` |

### An agent in `agent.py`

`adk create` makes a project like this, and `adk web` and `adk run` load `root_agent` from it. In a new file next to the agent's folder, import the agent and copy it with two changes:

```python
from museum_agent.agent import root_agent

RELEASE = {"desk": {"instruction": root_agent.instruction}}


def workflow(question, invoke):
    async def through_contextplay(callback_context, llm_request):
        return await asyncio.to_thread(invoke, "desk", llm_request)

    agent = root_agent.clone(
        update={"instruction": "", "before_model_callback": through_contextplay}
    )
    events = asyncio.run(InMemoryRunner(agent).run_debug(question, quiet=True))
    return text(events[-1])
```

The imports, `model`, `render`, `infer` and `text` are the same as on [level 1](example-adk-simple-prompt.md). For a team, copy each agent this way and add the copies to the host's update, as `"sub_agents": [...]`.

## More with Google ADK

- [Replay a reviewed app with the launcher](replay-launcher.md): one command, for a small offline script that a colleague approved.
- [Record which calls ran](observe.md) without saving their text. The ADK hooks are in [the integration notes](integrations.md#google-adk).

## Next

- [Google ADK: one prompt](example-adk-simple-prompt.md)
- [Use ContextPlay in your own app](your-own-app.md)
- [The same five levels in other frameworks](examples-index.md)

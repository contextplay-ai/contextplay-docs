# Plain Python examples

**Do** · Beginner to advanced · 10 to 20 minutes per level · Python 3.11 or later, an Anthropic key · needs network

You have a Python app that calls Claude directly and an idea for a better instruction. These five small apps show how to try it: change the instruction, run the old and the new version, and compare. They use Anthropic's own Python SDK and no framework.

These pages are the best start if you use no framework, or one that is not listed in [Examples](examples-index.md).

| Level | You build | You learn to |
| --- | --- | --- |
| [1. One prompt](example-python-simple-prompt.md) | A help desk that answers one question | Compare an old and a new instruction |
| [2. Answer from your documents (RAG)](example-python-rag.md) | A search over a small museum guide | Change the instruction and keep the pages it found |
| [3. One agent, one tool](example-python-one-tool.md) | An agent that looks up a time | Replay the last call without running the tool again |
| [4. One agent, several tools, reasoning](example-python-many-tools.md) | An agent that plans a visit | See whether an edit changes the tools the agent picks |
| [5. A team of agents, several tools, reasoning](example-python-multi-agent.md) | A scout, a cashier and a host | Edit one agent and follow the effect to the last one |

Every page stands alone: you set up, build one file step by step, run it and read the result. Start with level 1 if ContextPlay is new to you. Otherwise open the level that looks like your app.

These pages use Claude. To use OpenAI, start from the [LangChain examples](example-langchain.md), which take either provider. If your app calls OpenAI's own SDK and has no tools, [Use ContextPlay in your own app](your-own-app.md#if-your-app-looks-different) shows what to change.

## Where ContextPlay fits

Your app stays normal Python. In the place where it calls the model, one call changes. Before:

```python
response = client.messages.create(
    model=MODEL, max_tokens=16000, system=INSTRUCTION, messages=messages
)
```

After:

```python
reply = invoke("desk", messages)
```

`"desk"` is the name you give this model step. `invoke` saves what the step received, calls the model through your own function and saves the answer. Around your code you write four small things:

| You write | What it is for |
| --- | --- |
| `RELEASE` | The instructions ContextPlay may change, one entry per step |
| `render` | Builds the request from an instruction and an input |
| `infer` | Sends the request. The only place that calls the model |
| `workflow` | Runs your app. ContextPlay calls it and passes in `invoke` |

The `client.messages.create` line moves into `infer`, and the instruction into `RELEASE`.

`reply` is not the SDK's `response` object. It is what `infer` returns: the answer's text on levels 1 and 2, a list of content blocks on levels 3 to 5.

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

| Your app | What to do |
| --- | --- |
| Is async | Start it inside `workflow` with `asyncio.run(...)`, and call `invoke` without `await`. In `infer`, use the normal client, `Anthropic()`, not `AsyncAnthropic()` |
| Streams its answers | In `infer`, read `client.messages.stream(...)` to its end. Return the text or the blocks of `stream.get_final_message()`, not the message itself |
| Uses a framework that is not listed | Put the framework's own model call in `infer` |

## More with plain Python

- [Replay a reviewed app with the launcher](replay-launcher.md): one command, for a small offline script that a colleague approved.
- [Record which calls ran](observe.md) without saving their text.
- [Follow a streamed answer](example-streaming.md): record how each stream ended.

## Next

- [Plain Python: one prompt](example-python-simple-prompt.md)
- [Use ContextPlay in your own app](your-own-app.md)
- [The same five levels in other frameworks](examples-index.md)

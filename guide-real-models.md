# Guided path 5: Use a real model with OpenAI or Claude

**Advanced** · Step 5 of 5 · 30 minutes · calls a paid API with your own key

[Start here](start-here.md) · [Set up](guide-setup.md) · [LangGraph](guide-langgraph.md) · [Deep Agents](guide-deepagents.md) · [CLI and Studio](guide-studio.md) · **Real models**

Every earlier page used an offline stand-in model. On this page the same tide example calls a real model. You ask Claude or an OpenAI model to write the gate instruction, then compare `open the gate` with `close the gate` in LangGraph, LangChain and Deep Agents.

This is the only page in the guided path that leaves your machine. Each example sends six short requests to the provider you choose, billed to your account. Nothing is sent to ContextPlay.

| Level | You will | New idea |
| ---: | --- | --- |
| [1](#level-1-add-a-provider-to-your-environment) | Install the provider packages and set a key | Provider |
| [2](#level-2-write-the-shared-file) | Put the approved context and the model call in one file | One place calls the provider |
| [3](#level-3-langgraph) | Compare the edit in a LangGraph graph | Same graph, real answers |
| [4](#level-4-langchain) | Compare the edit in LangChain agents | `create_agent` and middleware |
| [5](#level-5-deep-agents) | Compare the edit in deep agents | `create_deep_agent` |
| [6](#level-6-read-real-results) | Read answers that vary | What a comparison proves with a real model |

**Before you start:** finish [Set up once](guide-setup.md) and Level 9 of [LangGraph](guide-langgraph.md#level-9-compare-an-edit-in-your-own-graph) or [Deep Agents](guide-deepagents.md#level-9-compare-an-edit-in-your-own-agents). You should be in the `contextplay-examples` directory. The planner is not needed here.

## Level 1: Add a provider to your environment

Add the LangChain provider packages to the environment of each framework you want to run. The `langchain-core` pin keeps the versions the earlier pages checked.

```sh
uv pip install --python .venv-langgraph/bin/python langchain-anthropic langchain-openai 'langchain-core==1.9.5'
uv pip install --python .venv-deepagents/bin/python langchain-anthropic langchain-openai 'langchain-core==1.9.5'
```

LangChain has had no environment so far. Create one the same way as the others.

```sh
uv venv --python 3.13 .venv-langchain
uv pip install --python .venv-langchain/bin/python -r langchain/standalone/requirements.txt contextplay==0.1.0 langchain-anthropic langchain-openai 'langchain-core==1.9.5'
```

Then choose a provider and give it your key. Use a key from your own account, keep it out of files, and set it only in the terminal you run from.

| Provider | Set in your terminal | Default model | Change the model with |
| --- | --- | --- | --- |
| Claude | `PROVIDER=claude` and `ANTHROPIC_API_KEY` | `claude-opus-5-5` | `ANTHROPIC_MODEL` |
| OpenAI | `PROVIDER=openai` and `OPENAI_API_KEY` | `gpt-6.3-astra` | `OPENAI_MODEL` |

```text
export PROVIDER=claude
export ANTHROPIC_API_KEY=<your key>
```

For OpenAI, set `PROVIDER=openai` and `OPENAI_API_KEY` instead. Model names change over time. If the default is refused, set the model variable to a current name from your provider's model list.

The examples send no sampling settings, such as temperature, because current Claude models reject them.

## Level 2: Write the shared file

All three frameworks share the same approved context, the same edit and the same provider call. Put them in one file. If you have no `my-app` folder yet, create it.

```sh
mkdir -p my-app
```

Save this as `my-app/real_common.py`.

```python
"""Shared by the real-model examples: approved context, the provider call and the comparison."""

import os
from collections.abc import Callable

os.environ.update(LANGSMITH_TRACING="false", LANGCHAIN_TRACING_V2="false")

from langchain_core.language_models.fake_chat_models import FakeListChatModel

from contextplay import Edit, Experiment

# The context you approved earlier: one entry per model call ("step").
RELEASE = {
    "extract": {"instruction": "Reply with only the 24-hour time (HH:MM) found in the message."},
    "write": {"instruction": "Write one short sentence telling the survey team to open the gate at the given time."},
}
EDIT = Edit(
    "write",
    "instruction",
    "Write one short sentence telling the survey team to close the gate at the given time.",
)
ENTRY = "North Pier low tide: 06:40."


def chat_model():
    """Return the chat model for PROVIDER=claude (default) or PROVIDER=openai."""
    if os.environ.get("PROVIDER", "claude") == "openai":
        from langchain_openai import ChatOpenAI

        return ChatOpenAI(model=os.environ.get("OPENAI_MODEL", "gpt-6.3-astra"))
    from langchain_anthropic import ChatAnthropic

    return ChatAnthropic(model=os.environ.get("ANTHROPIC_MODEL", "claude-opus-5-5"), max_tokens=1024)


def render(step, recipe, inputs):
    """Build the request for one call from its recipe and its input."""
    return [
        {"role": "system", "content": recipe["instruction"]},
        {"role": "user", "content": inputs},
    ]


def infer(step, request):
    """Send one request to the real provider. This is the only place that does."""
    return chat_model().invoke(request).text.strip()


class StepModel(FakeListChatModel):
    """Adapter for agents: hands the agent's last message to one ContextPlay step."""

    reply: Callable[[str], str]

    def bind_tools(self, tools, **kwargs):
        return self

    def _call(self, messages, stop=None, run_manager=None, **kwargs):
        return self.reply(messages[-1].text)


def compare(workflow):
    """Run the edit in prompt scope and workflow scope and print each arm."""
    experiment = Experiment(RELEASE, render, infer, workflow)
    prompt = experiment.run("prompt", EDIT, snapshot={"step": "write", "inputs": "06:40"}, compare=True)
    full = experiment.run("workflow", EDIT, entry=ENTRY, compare=True)
    for scope, arms in (("prompt", prompt), ("workflow", full)):
        for arm, data in arms.items():
            steps = [call["step"] for call in data["calls"]]
            print(f"{scope:8} {arm:9} {steps} -> {data['result']}")
```

Read four things in it.

- `RELEASE` and `EDIT` are now real instructions, written for a model to follow.
- `chat_model` picks Claude or OpenAI from `PROVIDER`.
- `infer` is the only function that contacts the provider. In prompt scope ContextPlay calls it once for each arm. In workflow scope your framework reaches it through `invoke`.
- `StepModel` is the adapter that lets an agent framework route its model call into `invoke`. The graph in Level 3 does not need it. The agents in Levels 4 and 5 do.

## Level 3: LangGraph

Save this as `my-app/real_langgraph.py`. The graph is the one from the LangGraph page. Only the import of the shared file is new.

```python
"""LangGraph with a real model: compare one edit in both scopes."""

import asyncio
from types import SimpleNamespace

from real_common import compare

from langgraph.graph import END, START, StateGraph
from typing_extensions import TypedDict

from contextplay.integrations import Observer
from contextplay.integrations.langgraph import capture_node

events = []
observer = Observer(SimpleNamespace(offer=lambda event: events.append(event) or True))


class State(TypedDict):
    text: str


def workflow(entry, invoke):
    """Your graph. Every model call goes through invoke(step, inputs)."""

    async def pick_time(state: State) -> State:
        return {"text": invoke("extract", state["text"])}

    async def write_instruction(state: State) -> State:
        return {"text": invoke("write", state["text"])}

    graph = StateGraph(State)
    graph.add_node("pick_time", capture_node(observer, "pick_time", pick_time))
    graph.add_node("write_instruction", capture_node(observer, "write_instruction", write_instruction))
    graph.add_edge(START, "pick_time")
    graph.add_edge("pick_time", "write_instruction")
    graph.add_edge("write_instruction", END)
    with observer.run():
        return asyncio.run(graph.compile().ainvoke({"text": entry}))["text"]


compare(workflow)
print("observed:", ", ".join(event["kind"] for event in events))
```

Run it. This sends six requests to your provider.

```text
.venv-langgraph/bin/python my-app/real_langgraph.py
```

The shape of the output is fixed. The wording of each answer comes from the model, so yours will differ.

```text
prompt   baseline  ['write'] -> <a sentence about opening the gate at 06:40>
prompt   candidate ['write'] -> <a sentence about closing the gate at 06:40>
workflow baseline  ['extract', 'write'] -> <a sentence about opening the gate at 06:40>
workflow candidate ['extract', 'write'] -> <a sentence about closing the gate at 06:40>
observed: task, task, task, task
```

Prompt scope made two requests, one for each arm. Workflow scope made four: `extract` and `write` in each arm.

## Level 4: LangChain

Save this as `my-app/real_langchain.py`. Two agents built with `create_agent` run in sequence, each with `CaptureMiddleware`.

```python
"""LangChain agents with a real model: compare one edit in both scopes."""

from types import SimpleNamespace

from real_common import StepModel, compare

from langchain.agents import create_agent

from contextplay.integrations import Observer
from contextplay.integrations.langchain import CaptureMiddleware

events = []
observer = Observer(SimpleNamespace(offer=lambda event: events.append(event) or True))


def workflow(entry, invoke):
    """Two agents in sequence. Every model call goes through invoke(step, inputs)."""
    text = entry
    with observer.run():
        for step in ("extract", "write"):
            agent = create_agent(
                model=StepModel(responses=[], reply=lambda text, step=step: invoke(step, text)),
                middleware=[CaptureMiddleware(observer, name=step)],
            )
            result = agent.invoke({"messages": [{"role": "user", "content": text}]})
            text = result["messages"][-1].text
    return text


compare(workflow)
print("observed:", ", ".join(event["kind"] for event in events))
```

```text
.venv-langchain/bin/python my-app/real_langchain.py
```

The output has the same four lines, then `observed: model, model, model, model`: the middleware recorded one model event for each agent in each workflow arm.

## Level 5: Deep Agents

Save this as `my-app/real_deepagents.py`. It differs from the LangChain file in two places: `create_deep_agent`, and `framework="deepagents"` on the middleware.

```python
"""Deep Agents with a real model: compare one edit in both scopes."""

from types import SimpleNamespace

from real_common import StepModel, compare

from deepagents import create_deep_agent

from contextplay.integrations import Observer
from contextplay.integrations.langchain import CaptureMiddleware

events = []
observer = Observer(SimpleNamespace(offer=lambda event: events.append(event) or True))


def workflow(entry, invoke):
    """Two deep agents in sequence. Every model call goes through invoke(step, inputs)."""
    text = entry
    with observer.run():
        for step in ("extract", "write"):
            agent = create_deep_agent(
                model=StepModel(responses=[], reply=lambda text, step=step: invoke(step, text)),
                middleware=[CaptureMiddleware(observer, name=step, framework="deepagents")],
            )
            result = agent.invoke({"messages": [{"role": "user", "content": text}]})
            text = result["messages"][-1].text
    return text


compare(workflow)
print("observed:", ", ".join(event["kind"] for event in events))
```

```text
.venv-deepagents/bin/python my-app/real_deepagents.py
```

The output has the same four lines, then `observed: model, model, model, model`.

**Limit.** In Levels 4 and 5 the adapter passes only the text of the last message to `invoke`. The agent's own system prompt, message history and tool bindings do not reach the provider. That is enough to compare an instruction. An agent that needs its history or tools in the request needs a fuller adapter, and the [integration guide](integrations.md) describes the hooks to build one on.

## Level 6: Read real results

With the stand-in model, the same request always gave the same answer. A real model does not promise that, which changes how you read a comparison.

| Question | With a real model |
| --- | --- |
| Did the edit reach the model? | Yes, if the candidate lists the step you edited. The request is built by `render`, not by the model. |
| Is the candidate better? | One pair of answers cannot tell you. Run several inputs, and several times each. |
| Why do prompt scope and workflow scope word the answer differently? | The model varied, even though the `write` request was the same. With the stand-in they matched exactly. |
| What did `extract` return? | In workflow scope it is a real model answer. If it returns extra words, `write` receives them. Check `data["calls"]` for each step's request. |

To judge a candidate properly, score it on a set of cases and keep the evidence. [CLI and Studio](guide-studio.md#level-6-search-candidates) walks through that on the offline workspace.

**Before you point this at a real app.** Workflow scope with `compare=True` runs your whole workflow twice, once per arm, including every tool call and side effect, and every model call is billed. Use test doubles for anything that sends, writes or charges.

## How these examples were checked

The six combinations, three frameworks with two providers, were run against a local stand-in for the two provider APIs. That confirmed the requests: the model name, the system instruction and the user message arrive as written, and each example makes six requests. They were not run against the live OpenAI or Claude services, so the real answers above are described and not quoted. For the same reason this page has no screenshots.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| An authentication error | The key variable is not set in this terminal, or it belongs to the other provider | Set the key that matches `PROVIDER` |
| A model-not-found error | The default model name is not available to your account | Set `ANTHROPIC_MODEL` or `OPENAI_MODEL` to a model you can use |
| `No module named 'real_common'` | The file is not beside the example | Keep all four files in `my-app` |
| `No module named 'langchain_anthropic'` or `'langchain_openai'` | The provider packages are missing from this environment | Run the install line from Level 1 for this environment |
| The `write` answer contains more than a time | `extract` returned extra words | Tighten the `extract` instruction, then compare again |

## What you can do now

- Route a real Claude or OpenAI call through `infer` and keep everything else unchanged.
- Compare an instruction edit in LangGraph, LangChain and Deep Agents.
- Read a comparison whose answers vary, and say what it does and does not prove.

**Limits to remember.** A comparison on one input says nothing about quality in general. Your provider bills every request. Prompts and answers go to that provider under your account's terms.

## You have finished the guided path

[Start here](start-here.md#after-the-guided-path) lists the reference guides for team review, signed releases and operations.

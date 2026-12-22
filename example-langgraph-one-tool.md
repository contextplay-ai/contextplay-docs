# LangGraph agent with one tool

**Do** · Intermediate · 20 minutes · Python 3.13 through uv · offline

A surveyor types, "Check the tide at North Pier." The model cannot read the tide board itself. It asks for a tool, the app runs the tool, and the model phrases the result: **North Pier: low tide at 06:40.** When you compare an edit to this agent, does the tool run again?

An [agent](glossary.md#framework-words) is a model call in a loop: the model may ask for a [tool](glossary.md#framework-words), the app runs the tool, and the model sees the result and answers. A tool is a function the app runs when the model asks for it. This page has one agent and one tool. The model and the tide board are offline stand-ins with synthetic data, so nothing needs a server or a model key.

## What you will do

- Read the loop `survey`, `tools`, `survey`, and see the model called twice.
- Observe **model=2, tool=1** with no code change.
- Record the tool's name with a hook inside the tool.
- Compare one edit and see **Survey team, North Pier: low tide at 06:40.**
- Count what the comparison ran, tools included.

## Before you begin

Do the one-time setup in [Before you begin](example-langgraph.md#before-you-begin) on the LangGraph page. This page builds on [the simple prompt](example-langgraph-simple-prompt.md) and [RAG](example-langgraph-rag.md), where you met `capture_node`, `observer.observed` and saved inputs.

## The app

This is the whole file, `langgraph/standalone/tools.py`. You do not need to save anything.

```python
"""Check the North Pier tide board with a native function tool."""

import logging
from typing import Any

from langchain_core.language_models.fake_chat_models import FakeMessagesListChatModel
from langchain_core.messages import AIMessage, BaseMessage, ToolMessage
from langchain_core.outputs import ChatGeneration, ChatResult
from langchain_core.tools import tool
from langgraph.graph import END, START, MessagesState, StateGraph
from langgraph.prebuilt import ToolNode, tools_condition
from langsmith import tracing_context


@tool
def read_tide_board(station: str) -> str:
    """Read the locally supplied low-tide time for a survey station."""
    return {"North Pier": "low tide at 06:40"}[station]


class SurveyModel(FakeMessagesListChatModel):
    """Request a native tool call, then phrase the reading returned by the tool."""

    def bind_tools(self, tools: Any, **kwargs: Any) -> "SurveyModel":
        """Accept the tool bindings for this fixed offline scenario."""
        return self

    def _generate(
        self,
        messages: list[BaseMessage],
        stop: list[str] | None = None,
        run_manager: Any = None,
        **kwargs: Any,
    ) -> ChatResult:
        latest = messages[-1]
        if isinstance(latest, ToolMessage):
            answer = AIMessage(content=f"North Pier: {latest.text}.")
        else:
            answer = AIMessage(content="", tool_calls=[{
                "name": "read_tide_board", "args": {"station": "North Pier"}, "id": "reading",
            }])
        return ChatResult(generations=[ChatGeneration(message=answer)])


def run() -> str:
    """Let the survey node request a tool and route its result through the graph."""
    model = SurveyModel(responses=[]).bind_tools([read_tide_board])

    def survey(state: MessagesState) -> MessagesState:
        return {"messages": [model.invoke(state["messages"])]}

    graph = StateGraph(MessagesState)
    graph.add_node("survey", survey)
    graph.add_node("tools", ToolNode([read_tide_board]))
    graph.add_edge(START, "survey")
    graph.add_conditional_edges("survey", tools_condition)
    graph.add_edge("tools", "survey")
    result = graph.compile().invoke({"messages": [("user", "Check the tide at North Pier.")]})
    return result["messages"][-1].text


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    with tracing_context(enabled=False):
        logging.info("%s", run())
```

## Step by step

1. `read_tide_board`. The `@tool` decorator turns a function into a LangChain tool. This one returns a synthetic reading for one station.
2. `SurveyModel`. The stand-in model, built on a LangChain fake chat model class. `bind_tools` accepts the tool list and returns the model as it is.
3. `_generate`. The model's behavior. It looks at the last message. If that message is a tool result (`ToolMessage`), it phrases the reading as the final answer. Otherwise it returns an empty message that carries a tool call: the name `read_tide_board` and the argument `North Pier`.
4. `survey`. The agent node. It calls the model with all messages so far and adds the reply.
5. `ToolNode([read_tide_board])`. LangGraph's prebuilt node that runs whichever tool the last model message asked for, and adds the result as a `ToolMessage`.
6. `add_conditional_edges("survey", tools_condition)`. After `survey`, LangGraph calls `tools_condition`. If the last message asks for a tool, the graph goes to the `tools` node. Otherwise it ends.
7. `add_edge("tools", "survey")`. After the tool runs, the graph goes back to `survey`.

So the path is `survey`, `tools`, `survey`, then the end. The model is called twice. On the second call, the tool result is in its message list. A tool result is context for the model call that follows it.

## Where ContextPlay comes in

### With no code change: the launcher

```sh
.venv-langgraph/bin/python langgraph/standalone/tools.py
.venv-langgraph/bin/python scripts/observe.py langgraph langgraph/standalone/tools.py
```

```text
North Pier: low tide at 06:40.
North Pier: low tide at 06:40.
ContextPlay langgraph · complete · graph=1, model=2, tool=1 · dropped=0 · run <run id>
```

What this shows. `model=2` is the `survey` node running twice: once to ask for the tool, once to phrase its result. `tool=1` is the single run of `read_tide_board`. The launcher counts a tool call when Python enters LangChain's tool runner, with no change to the app.

What observation records about a tool call is that a tool was entered, in which run, and in what order. It does not record the tool's name here, its argument `North Pier`, or its result `low tide at 06:40`.

### In the code: four changes

Four places in the code change.

```python
@tool
def read_tide_board(station: str) -> str:
    """Read the locally supplied low-tide time for a survey station."""
    with observer.observed("langgraph", "tool", "read_tide_board"):
        return {"North Pier": "low tide at 06:40"}[station]
```

```python
        instruction, latest = messages[0].text, messages[-1]
        if isinstance(latest, ToolMessage):
            answer = AIMessage(content=f"{instruction} {latest.text}.")
```

```python
    async def survey(state: MessagesState) -> MessagesState:
        return {"messages": [invoke("survey", state["messages"])]}

    graph.add_node("survey", capture_node(observer, "survey", survey))
    graph.add_node("tools", capture_node(observer, "tools", ToolNode([read_tide_board]).ainvoke))
```

| Change | Why |
| --- | --- |
| `with observer.observed("langgraph", "tool", "read_tide_board"):` inside the tool | Records one `tool` event, with the tool's name, each time the tool runs. |
| The stand-in reads `messages[0]` as its instruction | The original wrote `North Pier:` into the answer itself. Now that text comes from the instruction, so an edit can change it. |
| `invoke("survey", state["messages"])` | The model call goes through `invoke`. Its input is the whole message list. |
| `capture_node(observer, "survey", survey)` | One `task` event per run of the agent node. |
| `capture_node(observer, "tools", ToolNode([...]).ainvoke)` | The prebuilt tool node can be wrapped too. Pass its `ainvoke` method as the function. |

Compared with `tools.py`, the new file adds the `asyncio`, `sys` and `SimpleNamespace` imports and the three `contextplay` imports, drops `logging`, and no longer imports `END`. It adds `RELEASE`, `ENTRY`, `events` and `observer`, the `observed` block inside the tool, `render`, `infer` and `direct`. The stand-in reads its instruction from `messages[0]` and the model is built once at module level. `run()` becomes `workflow(entry, invoke)`, with the changes in the table above. `kinds` and the `compare` branch are new.

Save this as `my-app/tool_cp.py`.

```python
"""The tide tool app from langgraph/standalone/tools.py, with ContextPlay added."""

import asyncio
import sys
from types import SimpleNamespace
from typing import Any

from langchain_core.language_models.fake_chat_models import FakeMessagesListChatModel
from langchain_core.messages import AIMessage, BaseMessage, ToolMessage
from langchain_core.outputs import ChatGeneration, ChatResult
from langchain_core.tools import tool
from langgraph.graph import START, MessagesState, StateGraph
from langgraph.prebuilt import ToolNode, tools_condition
from langsmith import tracing_context

from contextplay import Edit, Experiment
from contextplay.integrations import Observer
from contextplay.integrations.langgraph import capture_node

RELEASE = {"survey": {"instruction": "North Pier:"}}
ENTRY = "Check the tide at North Pier."

events = []
observer = Observer(SimpleNamespace(offer=lambda event: events.append(event) or True))


@tool
def read_tide_board(station: str) -> str:
    """Read the locally supplied low-tide time for a survey station."""
    with observer.observed("langgraph", "tool", "read_tide_board"):
        return {"North Pier": "low tide at 06:40"}[station]


class SurveyModel(FakeMessagesListChatModel):
    """Request a native tool call, then phrase the reading as instructed."""

    def bind_tools(self, tools: Any, **kwargs: Any) -> "SurveyModel":
        """Accept the tool bindings for this fixed offline scenario."""
        return self

    def _generate(
        self,
        messages: list[BaseMessage],
        stop: list[str] | None = None,
        run_manager: Any = None,
        **kwargs: Any,
    ) -> ChatResult:
        instruction, latest = messages[0].text, messages[-1]
        if isinstance(latest, ToolMessage):
            answer = AIMessage(content=f"{instruction} {latest.text}.")
        else:
            answer = AIMessage(content="", tool_calls=[{
                "name": "read_tide_board", "args": {"station": "North Pier"}, "id": "reading",
            }])
        return ChatResult(generations=[ChatGeneration(message=answer)])


model = SurveyModel(responses=[]).bind_tools([read_tide_board])


def render(step, recipe, inputs):
    """The request is the instruction plus every message so far, tool results included."""
    return {"system": recipe["instruction"], "messages": inputs}


def infer(step, request):
    return model.invoke([("system", request["system"]), *request["messages"]])


def direct(step, inputs):
    return infer(step, render(step, RELEASE[step], inputs))


def workflow(entry, invoke):
    """Let the survey node request a tool and route its result through the graph."""

    async def survey(state: MessagesState) -> MessagesState:
        return {"messages": [invoke("survey", state["messages"])]}

    graph = StateGraph(MessagesState)
    graph.add_node("survey", capture_node(observer, "survey", survey))
    graph.add_node("tools", capture_node(observer, "tools", ToolNode([read_tide_board]).ainvoke))
    graph.add_edge(START, "survey")
    graph.add_conditional_edges("survey", tools_condition)
    graph.add_edge("tools", "survey")
    with observer.run("survey-run"):
        result = asyncio.run(graph.compile().ainvoke({"messages": [("user", entry)]}))
    return result["messages"][-1].text


def kinds():
    return ", ".join(f"{event['kind']}:{event['path'][-1]}" for event in events)


if __name__ == "__main__":
    with tracing_context(enabled=False):
        if sys.argv[1:] == ["compare"]:
            experiment = Experiment(RELEASE, render, infer, workflow)
            edit = Edit("survey", "instruction", "Survey team, North Pier:")
            full = experiment.run("workflow", edit, entry=ENTRY, compare=True)
            for arm, data in full.items():
                print("workflow", arm, [call["step"] for call in data["calls"]], "->", data["result"])
            print("workflow events:", kinds())
            events.clear()
            saved = full["baseline"]["calls"][-1]["inputs"]
            print("saved input:", [type(message).__name__ for message in saved])
            alone = experiment.run("prompt", edit, snapshot={"step": "survey", "inputs": saved}, compare=True)
            for arm, data in alone.items():
                print("prompt", arm, [call["step"] for call in data["calls"]], "->", data["result"].text)
            print("prompt events:", kinds() or "none")
        else:
            print(workflow(ENTRY, direct))
            for event in events:
                print(event["kind"], event["path"], event["status"])
```

1. `RELEASE`. One step, `survey`, whose instruction is `North Pier:`. The stand-in puts its instruction in front of the tool result. A real model would interpret a fuller instruction.
2. `events` and `observer`. Defined before the tool this time, because the tool body uses the observer.
3. `render`. The request is the instruction plus every message so far. On the agent's second call, that list includes the tool result.
4. `infer`. Sends the instruction as a system message, followed by the messages. It returns the model's reply as a message object, because the graph needs the tool call inside it.
5. `workflow`. The same loop as the original app, with the hooks from the blocks above.
6. `kinds`. A helper that formats the recorded events as `kind:name`.
7. The `compare` branch. Runs workflow scope first, then takes a saved input from that run for prompt scope. You read it in [Try one edit](#try-one-edit).

## Run it

```sh
.venv-langgraph/bin/python my-app/tool_cp.py
```

```text
North Pier: low tide at 06:40.
task ['survey'] complete
tool ['tools', 'read_tide_board'] complete
task ['tools'] complete
task ['survey'] complete
```

What this shows. The answer is the same as the original app's. Then four events.

| Event | Kind | Path | What happened |
| --- | --- | --- | --- |
| 1 | `task` | `survey` | The agent node ran. The model asked for the tool. |
| 2 | `tool` | `tools`, `read_tide_board` | The tool ran, inside the `tools` node. |
| 3 | `task` | `tools` | The `tools` node finished. |
| 4 | `task` | `survey` | The agent node ran again and phrased the result. |

This is more than the launcher's `model=2, tool=1`. You now have the tool's name, the node it ran in, the order, and a `complete` status for each. You still do not have the argument or the result. Observation records that a tool ran, not what it returned.

## Try one edit

The edit changes the agent's instruction from `North Pier:` to `Survey team, North Pier:`.

The agent makes two model calls with the same step name, `survey`. Workflow scope runs both, with the tool between them. For prompt scope you must choose one call and give it a saved input. The file takes that input from the workflow run it has already made:

```python
saved = full["baseline"]["calls"][-1]["inputs"]
alone = experiment.run("prompt", edit, snapshot={"step": "survey", "inputs": saved}, compare=True)
```

`full["baseline"]["calls"][-1]` is the last model call of the baseline arm. Its `inputs` are the messages that call received, including the tool result. That is a saved input captured from a real run.

```sh
.venv-langgraph/bin/python my-app/tool_cp.py compare
```

```text
workflow baseline ['survey', 'survey'] -> North Pier: low tide at 06:40.
workflow candidate ['survey', 'survey'] -> Survey team, North Pier: low tide at 06:40.
workflow events: task:survey, tool:read_tide_board, task:tools, task:survey, task:survey, tool:read_tide_board, task:tools, task:survey
saved input: ['HumanMessage', 'AIMessage', 'ToolMessage']
prompt baseline ['survey'] -> North Pier: low tide at 06:40.
prompt candidate ['survey'] -> Survey team, North Pier: low tide at 06:40.
prompt events: none
```

What this shows.

- The two `workflow` lines: each arm made two model calls, and the candidate's answer starts with the edited instruction.
- `workflow events`: eight events, the four from [Run it](#run-it) twice. `tool:read_tide_board` appears twice. The tool ran once in the baseline arm and once again in the candidate arm.
- `saved input`: the three messages the last call received: the user's question, the model's tool request and the tool result.
- The two `prompt` lines: each arm made one model call from the saved input, and the answers match workflow scope.
- `prompt events: none`: no node ran and no tool ran.

So, plainly: does a workflow-scope comparison run tools again? Yes. `Experiment` calls your `workflow` function once per arm, and your graph does everything it normally does, tool calls included. Prompt scope does not run tools. It reuses the tool result that is already in the saved input.

| | Prompt scope | Workflow scope |
| --- | --- | --- |
| Model calls per arm | 1 | 2 |
| Tool runs per arm | 0 | 1 |
| Tool result comes from | The saved input | A fresh tool call |

**Limit.** A tool that sends a message, writes a record or charges an account does so once per arm in workflow scope. Give such tools stand-in versions before you compare.

### Count what the comparison ran

Run the same comparison under the observation launcher.

```sh
.venv-langgraph/bin/python scripts/observe.py langgraph my-app/tool_cp.py compare > /dev/null
```

```text
ContextPlay langgraph · complete · graph=2, model=6, tool=2 · dropped=0 · run <run id>
```

Work the numbers out from the comparison output in [Try one edit](#try-one-edit). Workflow scope ran two graphs, each with two model calls and one tool call. Prompt scope added two model calls and nothing else. That is two graphs, six model calls and two tool calls.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `ModuleNotFoundError: No module named 'contextplay'` | The command used `python3`, not the environment | Start the command with `.venv-langgraph/bin/python` |
| `ModuleNotFoundError: No module named 'langgraph.graph'` | Your script is in the examples root, or you ran `python -c` from there, so Python found the local `langgraph/` folder first | Save your script in `my-app/` and run it as `my-app/<name>.py` |
| `TypeError: object dict can't be used in 'await' expression` | A node wrapped with `capture_node` is a plain `def` | Declare the node with `async def` |
| `TypeError: No synchronous function provided to "<node>"` | A graph with `async` nodes was started with `invoke` | Start it with `ainvoke` inside `asyncio.run` |
| `ValueError: wrong selected step` | In prompt scope, the snapshot's `step` differs from the edit's step | Give the snapshot the same step the edit changes |

The full table is in [If something went wrong](example-langgraph.md#if-something-went-wrong) on the LangGraph page.

## What you learned

- A tool result is context for the model call that follows it.
- `observer.observed` inside a tool records the tool's name and order. It records neither the argument nor the result.
- Workflow scope calls your `workflow` once per arm, so tools run again in every arm. Prompt scope runs no tools. It reuses the tool result already in the saved input.

## Next

- Next: [One agent with three tools](example-langgraph-many-tools.md)
- Previous: [RAG: retrieve notes, then answer](example-langgraph-rag.md)
- All LangGraph pages: [LangGraph in five examples](example-langgraph.md)

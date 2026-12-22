# LangGraph agent with three tools

**Do** · Intermediate · 20 minutes · Python 3.13 through uv · offline

A surveyor asks, "What should the survey team know at North Pier?" The agent has three tools and uses two of them. It finds the station code, then reads one board for that station. Which board it reads depends on one line of its instruction. What happens to the tool calls when you edit that line?

The model and the three boards are offline stand-ins with synthetic data. Nothing needs a server or a model key.

## What you will do

- Read an agent that chains two of its three tools.
- Wrap every tool from outside, without editing the tools.
- See which two tools ran, and in what order.
- Edit `Report the tide.` to `Report the wind.` and see the candidate read a different board: **North Pier: wind 12 knots from the west.**
- See why prompt scope on the final call shows no difference.

## Before you begin

Do the one-time setup in [Before you begin](example-langgraph.md#before-you-begin) on the LangGraph page. This page builds on [the one-tool agent](example-langgraph-one-tool.md).

## The app

Save this as `my-app/multi_tools.py`.

```python
"""One survey agent with three tools: find the station, then read one board."""

from typing import Any

from langchain_core.language_models.fake_chat_models import FakeMessagesListChatModel
from langchain_core.messages import AIMessage, ToolMessage
from langchain_core.outputs import ChatGeneration, ChatResult
from langchain_core.tools import tool
from langgraph.graph import START, MessagesState, StateGraph
from langgraph.prebuilt import ToolNode, tools_condition
from langsmith import tracing_context

INSTRUCTION = "Report the tide."


@tool
def find_station(place: str) -> str:
    """Return the station code for a place name."""
    return {"North Pier": "NP-1"}[place]


@tool
def read_tide(station: str) -> str:
    """Return the low-tide time for a station code."""
    return {"NP-1": "low tide at 06:40"}[station]


@tool
def read_wind(station: str) -> str:
    """Return the wind reading for a station code."""
    return {"NP-1": "wind 12 knots from the west"}[station]


TOOLS = [find_station, read_tide, read_wind]


def request(name: str, **args: str) -> AIMessage:
    """A model message that asks for one tool."""
    return AIMessage(content="", tool_calls=[{"name": name, "args": args, "id": name}])


class SurveyModel(FakeMessagesListChatModel):
    """A stand-in agent model: find the station, pick a board, then report."""

    def bind_tools(self, tools: Any, **kwargs: Any) -> "SurveyModel":
        return self

    def _generate(self, messages, stop=None, run_manager=None, **kwargs) -> ChatResult:
        instruction, latest = messages[0].text, messages[-1]
        if not isinstance(latest, ToolMessage):
            answer = request("find_station", place="North Pier")
        elif latest.name == "find_station":
            board = "read_wind" if "wind" in instruction else "read_tide"
            answer = request(board, station=latest.text)
        else:
            answer = AIMessage(content=f"North Pier: {latest.text}.")
        return ChatResult(generations=[ChatGeneration(message=answer)])


model = SurveyModel(responses=[]).bind_tools(TOOLS)


def survey(state: MessagesState) -> MessagesState:
    return {"messages": [model.invoke([("system", INSTRUCTION), *state["messages"]])]}


def run(question: str = "What should the survey team know at North Pier?") -> str:
    graph = StateGraph(MessagesState)
    graph.add_node("survey", survey)
    graph.add_node("tools", ToolNode(TOOLS))
    graph.add_edge(START, "survey")
    graph.add_conditional_edges("survey", tools_condition)
    graph.add_edge("tools", "survey")
    result = graph.compile().invoke({"messages": [("user", question)]})
    return result["messages"][-1].text


if __name__ == "__main__":
    with tracing_context(enabled=False):
        print(run(), flush=True)
```

## Step by step

1. `INSTRUCTION`. The agent's instruction: `Report the tide.`
2. The three tools. `find_station` turns a place name into a station code. `read_tide` and `read_wind` each return one synthetic reading for a station code.
3. `TOOLS`. The list of tools the agent may use.
4. `request`. A helper that builds a model message asking for one tool.
5. `SurveyModel._generate`. The stand-in agent. It has three cases. If the last message is not a tool result, it asks for `find_station`. If the last tool result came from `find_station`, it picks a board: `read_wind` when its instruction mentions wind, otherwise `read_tide`. It passes the station code from the tool result as the argument. In any other case it writes the final answer from the last tool result.
6. `survey`. The agent node. It sends the instruction as a system message, followed by all messages so far.
7. `run`. The same loop as [the one-tool agent](example-langgraph-one-tool.md): `survey`, then `tools` while the model keeps asking, then the end.

Two things are new compared with the one-tool agent. The result of one tool becomes the argument of the next. And the instruction decides which tool is called, not only how the answer is worded.

## Where ContextPlay comes in

### With no code change: the launcher

```sh
.venv-langgraph/bin/python my-app/multi_tools.py
.venv-langgraph/bin/python scripts/observe.py langgraph my-app/multi_tools.py
```

```text
North Pier: low tide at 06:40.
North Pier: low tide at 06:40.
ContextPlay langgraph · complete · graph=1, model=3, tool=2 · dropped=0 · run <run id>
```

What this shows. Three model calls: ask for the station, ask for a board, write the answer. Two tool runs. The summary does not say which two of the three tools ran. For that you need names, and names come from hooks.

### In the code: wrap the tools from outside

In [the one-tool agent](example-langgraph-one-tool.md) you added a line inside the tool. With several tools, or tools you do not own, wrap them from outside. The new file adds this function.

```python
def watched(plain):
    """Return a copy of a tool that records one tool event around each call."""

    def call(**args):
        with observer.observed("langgraph", "tool", plain.name):
            return plain.func(**args)

    return StructuredTool.from_function(
        call, name=plain.name, description=plain.description, args_schema=plain.args_schema
    )


WATCHED = [watched(plain) for plain in TOOLS]
```

| Line | What it does |
| --- | --- |
| `def call(**args):` | A new function with the same arguments as the tool. |
| `with observer.observed("langgraph", "tool", plain.name):` | One `tool` event, named after the tool, around each call. |
| `plain.func(**args)` | Runs the original tool function. |
| `StructuredTool.from_function(...)` | Builds a LangChain tool with the same name, description and argument schema as the original. |
| `WATCHED = [...]` | A watched copy of every tool. The graph's `ToolNode` gets this list. |

The tools in `multi_tools.py` are not edited. The rest of the change is the same as in the one-tool agent: an async agent node that calls `invoke`, and `capture_node` around both nodes.

The new file imports `INSTRUCTION`, `TOOLS` and `model` from `multi_tools.py` unchanged. The rest is ContextPlay wiring: `RELEASE`, `ENTRY`, `events` and `observer`, `watched` and `WATCHED`, `render`, `infer`, `direct`, `workflow` with the async agent node, `capture_node` and `observer.run`, `tools_run`, and the two branches at the bottom.

Save this as `my-app/multi_tools_cp.py`.

```python
"""The three-tool survey agent from multi_tools.py, with ContextPlay added."""

import asyncio
import sys
from types import SimpleNamespace

from langchain_core.tools import StructuredTool
from langgraph.graph import START, MessagesState, StateGraph
from langgraph.prebuilt import ToolNode, tools_condition
from langsmith import tracing_context

from contextplay import Edit, Experiment
from contextplay.integrations import Observer
from contextplay.integrations.langgraph import capture_node

from multi_tools import INSTRUCTION, TOOLS, model

RELEASE = {"survey": {"instruction": INSTRUCTION}}
ENTRY = "What should the survey team know at North Pier?"

events = []
observer = Observer(SimpleNamespace(offer=lambda event: events.append(event) or True))


def watched(plain):
    """Return a copy of a tool that records one tool event around each call."""

    def call(**args):
        with observer.observed("langgraph", "tool", plain.name):
            return plain.func(**args)

    return StructuredTool.from_function(
        call, name=plain.name, description=plain.description, args_schema=plain.args_schema
    )


WATCHED = [watched(plain) for plain in TOOLS]


def render(step, recipe, inputs):
    return {"system": recipe["instruction"], "messages": inputs}


def infer(step, request):
    return model.invoke([("system", request["system"]), *request["messages"]])


def direct(step, inputs):
    return infer(step, render(step, RELEASE[step], inputs))


def workflow(entry, invoke):
    async def survey(state: MessagesState) -> MessagesState:
        return {"messages": [invoke("survey", state["messages"])]}

    graph = StateGraph(MessagesState)
    graph.add_node("survey", capture_node(observer, "survey", survey))
    graph.add_node("tools", capture_node(observer, "tools", ToolNode(WATCHED).ainvoke))
    graph.add_edge(START, "survey")
    graph.add_conditional_edges("survey", tools_condition)
    graph.add_edge("tools", "survey")
    with observer.run("survey-run"):
        result = asyncio.run(graph.compile().ainvoke({"messages": [("user", entry)]}))
    return result["messages"][-1].text


def tools_run():
    return [event["path"][-1] for event in events if event["kind"] == "tool"]


if __name__ == "__main__":
    with tracing_context(enabled=False):
        if sys.argv[1:] == ["compare"]:
            experiment = Experiment(RELEASE, render, infer, workflow)
            edit = Edit("survey", "instruction", "Report the wind.")
            full = experiment.run("workflow", edit, entry=ENTRY, compare=True)
            for arm, data in full.items():
                print("workflow", arm, len(data["calls"]), "model calls ->", data["result"])
            print("tools that ran:", tools_run())
            events.clear()
            for number, label in ((1, "choosing call"), (2, "final call")):
                saved = full["baseline"]["calls"][number]["inputs"]
                arms = experiment.run("prompt", edit, snapshot={"step": "survey", "inputs": saved}, compare=True)
                for arm, data in arms.items():
                    reply = data["result"]
                    asked = [call["name"] for call in reply.tool_calls]
                    print(f"prompt {label}, {arm}:", reply.text or f"asks for {asked}")
            print("tools that ran in prompt scope:", tools_run())
        else:
            print(workflow(ENTRY, direct))
            for event in events:
                print(event["kind"], event["path"], event["status"])
```

1. The import from `multi_tools`. The instruction, the tools and the model are reused as they are.
2. `RELEASE`. One step, `survey`.
3. `watched` and `WATCHED`. The wrapper from the block above.
4. `render`, `infer`, `direct`. The same as in [the one-tool agent](example-langgraph-one-tool.md).
5. `workflow`. The agent loop with hooks. `ToolNode(WATCHED)` runs the watched copies.
6. `tools_run`. A helper that lists the names in the recorded `tool` events.
7. The `compare` branch. Workflow scope first, then prompt scope on two different calls.

## Run it

```sh
.venv-langgraph/bin/python my-app/multi_tools_cp.py
```

```text
North Pier: low tide at 06:40.
task ['survey'] complete
tool ['tools', 'find_station'] complete
task ['tools'] complete
task ['survey'] complete
tool ['tools', 'read_tide'] complete
task ['tools'] complete
task ['survey'] complete
```

What this shows. Seven events tell the whole story of the run.

| Events | What happened |
| --- | --- |
| `task survey` | The agent ran and asked for a tool. |
| `tool find_station`, `task tools` | `find_station` ran inside the `tools` node. |
| `task survey` | The agent ran again and asked for a second tool. |
| `tool read_tide`, `task tools` | `read_tide` ran. `read_wind` did not. |
| `task survey` | The agent ran a third time and wrote the answer. |

The launcher told you two tools ran. The hooks tell you which two, and in what order.

## Try one edit

The edit changes the instruction from `Report the tide.` to `Report the wind.` In this app the instruction decides which board the agent reads, so the edit should change a tool call, not only the wording.

The file runs workflow scope, then prompt scope on two different saved calls: the call where the agent chooses a board, and the final call.

```sh
.venv-langgraph/bin/python my-app/multi_tools_cp.py compare
```

```text
workflow baseline 3 model calls -> North Pier: low tide at 06:40.
workflow candidate 3 model calls -> North Pier: wind 12 knots from the west.
tools that ran: ['find_station', 'read_tide', 'find_station', 'read_wind']
prompt choosing call, baseline: asks for ['read_tide']
prompt choosing call, candidate: asks for ['read_wind']
prompt final call, baseline: North Pier: low tide at 06:40.
prompt final call, candidate: North Pier: low tide at 06:40.
tools that ran in prompt scope: []
```

What this shows.

- The two `workflow` lines: the candidate gives a different reading. The edit changed what the agent did, and the final answer followed.
- `tools that ran`: the baseline arm ran `find_station` and `read_tide`. The candidate arm ran `find_station` and `read_wind`. Both arms ran real tools.
- `prompt choosing call`: the second model call alone, from its saved input. The baseline asks for `read_tide` and the candidate asks for `read_wind`. The result of this call is a tool request, and prompt scope stops there. No tool runs.
- `prompt final call`: the third model call alone. Both arms give the same answer. The saved input already contains the tide reading, so the edited instruction has nothing left to change.
- `tools that ran in prompt scope: []`: confirmed, none.

This is the clearest case for having two scopes.

| Scope | Call | Shows the edit's effect | Why |
| --- | --- | --- | --- |
| Prompt | Choosing call | Yes, as a different tool request | The edited call is the one that decides. |
| Prompt | Final call | No | The decision was made earlier and is fixed in the saved input. |
| Workflow | All three | Yes, as a different answer | The edited decision flows through a real tool call. |

**Limit.** A prompt-scope comparison that shows no difference does not prove an edit is harmless. It may have been run on a call that comes after the edit takes effect.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `ModuleNotFoundError: No module named 'langgraph.graph'` | Your script is in the examples root, or you ran `python -c` from there, so Python found the local `langgraph/` folder first | Save your script in `my-app/` and run it as `my-app/<name>.py` |
| `ModuleNotFoundError: No module named 'multi_tools'` | The file with ContextPlay imports the app file, and that file is not saved in `my-app/` yet | Save `my-app/multi_tools.py` from [The app](#the-app) first |
| `TypeError: object dict can't be used in 'await' expression` | A node wrapped with `capture_node` is a plain `def` | Declare the node with `async def` |
| `TypeError: No synchronous function provided to "<node>"` | A graph with `async` nodes was started with `invoke` | Start it with `ainvoke` inside `asyncio.run` |
| `ValueError: unknown step or field` | The `Edit` names a step or a field that is not in the release | Use a step and a field that exist in your release dictionary |
| `ValueError: wrong selected step` | In prompt scope, the snapshot's `step` differs from the edit's step | Give the snapshot the same step the edit changes |

The full table is in [If something went wrong](example-langgraph.md#if-something-went-wrong) on the LangGraph page.

## What you learned

- A wrapper made with `StructuredTool.from_function` records a `tool` event for every tool, without editing the tools.
- An edit can change what an agent does, not only what it says. Workflow scope shows that. Prompt scope shows it only on the call that decides.
- Equal answers in prompt scope do not prove an edit is harmless.

## Next

- Next: [Two agents with four tools](example-langgraph-multi-agent.md)
- Previous: [One agent with one tool](example-langgraph-one-tool.md)
- All LangGraph pages: [LangGraph in five examples](example-langgraph.md)

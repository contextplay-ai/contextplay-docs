# LangGraph team: two agents with four tools

**Do** · Advanced · 20 minutes · Python 3.13 through uv · offline

The team plans the survey gate for North Pier. A researcher agent finds the low-tide time with two tools. A writer agent plans the gate with two tools of its own and answers **Open the survey gate at 06:10. Crew B is on duty.** You change only the writer's instruction. What runs again, and what does the writer receive from the researcher?

The researcher's answer is handed to the writer. That value is called the [handoff](glossary.md#core-ideas): the value one step or agent passes to the next. Both agents run on one offline stand-in model with synthetic data, so nothing needs a server or a model key.

## What you will do

- Read a graph with two agents, each with its own tools and its own message list.
- Wrap all four tools and all four nodes, and tell the researcher's events from the writer's.
- Edit the writer's instruction and see **Close the survey gate at 06:10. Crew B is on duty.**
- Read the handoff the writer received, `NP-1 low tide 06:40`.

## Before you begin

Do the one-time setup in [Before you begin](example-langgraph.md#before-you-begin) on the LangGraph page. This page uses the `watched` wrapper from [the three-tool agent](example-langgraph-many-tools.md).

## The app

Save this as `my-app/team_tools.py`.

```python
"""Two agents, each with two tools: a researcher reads the tide, a writer plans the gate."""

import re
from typing import Annotated, Any

from langchain_core.language_models.fake_chat_models import FakeMessagesListChatModel
from langchain_core.messages import AIMessage, AnyMessage, ToolMessage
from langchain_core.outputs import ChatGeneration, ChatResult
from langchain_core.tools import tool
from langgraph.graph import END, START, StateGraph
from langgraph.graph.message import add_messages
from langgraph.prebuilt import ToolNode, tools_condition
from langsmith import tracing_context
from typing_extensions import TypedDict

INSTRUCTIONS = {
    "researcher": "Report the low tide for the station.",
    "writer": "Open the survey gate",
}


@tool
def find_station(place: str) -> str:
    """Return the station code for a place name."""
    return {"North Pier": "NP-1"}[place]


@tool
def read_tide(station: str) -> str:
    """Return the low-tide time for a station code."""
    return {"NP-1": "06:40"}[station]


@tool
def gate_time(low_tide: str) -> str:
    """Return the gate time: 30 minutes before low tide."""
    hours, minutes = map(int, low_tide.split(":"))
    total = hours * 60 + minutes - 30
    return f"{total // 60:02d}:{total % 60:02d}"


@tool
def crew_on_duty(station: str) -> str:
    """Return the crew rostered at a station."""
    return {"NP-1": "Crew B"}[station]


RESEARCH_TOOLS = [find_station, read_tide]
WRITER_TOOLS = [gate_time, crew_on_duty]


def request(name: str, **args: str) -> AIMessage:
    """A model message that asks for one tool."""
    return AIMessage(content="", tool_calls=[{"name": name, "args": args, "id": name}])


class TeamModel(FakeMessagesListChatModel):
    """A stand-in model for both agents. The instruction decides which agent it plays."""

    def bind_tools(self, tools: Any, **kwargs: Any) -> "TeamModel":
        return self

    def _generate(self, messages, stop=None, run_manager=None, **kwargs) -> ChatResult:
        instruction, latest = messages[0].text, messages[-1]
        results = {m.name: m.text for m in messages if isinstance(m, ToolMessage)}
        if instruction == INSTRUCTIONS["researcher"]:
            if "find_station" not in results:
                answer = request("find_station", place="North Pier")
            elif "read_tide" not in results:
                answer = request("read_tide", station=results["find_station"])
            else:
                answer = AIMessage(content=f"{results['find_station']} low tide {results['read_tide']}")
        elif "gate_time" not in results:
            answer = request("gate_time", low_tide=re.search(r"\d\d:\d\d", messages[1].text).group())
        elif "crew_on_duty" not in results:
            answer = request("crew_on_duty", station=messages[1].text.split()[0])
        else:
            line = f"{instruction} at {results['gate_time']}. {results['crew_on_duty']} is on duty."
            answer = AIMessage(content=line)
        return ChatResult(generations=[ChatGeneration(message=answer)])


model = TeamModel(responses=[])


class State(TypedDict, total=False):
    research: Annotated[list[AnyMessage], add_messages]
    writing: Annotated[list[AnyMessage], add_messages]


def researcher(state: State) -> State:
    return {"research": [model.invoke([("system", INSTRUCTIONS["researcher"]), *state["research"]])]}


def writer(state: State) -> State:
    handoff = ("user", state["research"][-1].text)
    reply = model.invoke([("system", INSTRUCTIONS["writer"]), handoff, *state.get("writing", [])])
    return {"writing": [reply]}


def run(question: str = "Plan the survey gate for North Pier.") -> str:
    graph = StateGraph(State)
    graph.add_node("researcher", researcher)
    graph.add_node("research_tools", ToolNode(RESEARCH_TOOLS, messages_key="research"))
    graph.add_node("writer", writer)
    graph.add_node("writer_tools", ToolNode(WRITER_TOOLS, messages_key="writing"))
    graph.add_edge(START, "researcher")
    graph.add_conditional_edges(
        "researcher", lambda state: tools_condition(state, messages_key="research"),
        {"tools": "research_tools", END: "writer"},
    )
    graph.add_edge("research_tools", "researcher")
    graph.add_conditional_edges(
        "writer", lambda state: tools_condition(state, messages_key="writing"),
        {"tools": "writer_tools", END: END},
    )
    graph.add_edge("writer_tools", "writer")
    result = graph.compile().invoke({"research": [("user", question)]})
    return result["writing"][-1].text


if __name__ == "__main__":
    with tracing_context(enabled=False):
        print(run(), flush=True)
```

## Step by step

1. `INSTRUCTIONS`. One instruction per agent. The writer's, `Open the survey gate`, is the one you will edit.
2. The researcher's tools. `find_station` returns a station code. `read_tide` returns the low-tide time for it.
3. The writer's tools. `gate_time` subtracts 30 minutes from a time. `crew_on_duty` returns the crew at a station.
4. `RESEARCH_TOOLS` and `WRITER_TOOLS`. Each agent gets its own list.
5. `TeamModel._generate`. One stand-in plays both agents and tells them apart by instruction. It first collects the tool results it can see into `results`. As the researcher, it asks for `find_station`, then `read_tide`, then answers with the station and the time. As the writer, it reads the handoff in `messages[1]`, asks for `gate_time`, then `crew_on_duty`, then writes the final line starting with its instruction.
6. `State`. Two message lists, `research` and `writing`. Each agent works in its own list, so one agent's tool calls do not appear in the other's history. `add_messages` tells LangGraph to append to a list.
7. `researcher`. The first agent node. It calls the model with its instruction and the `research` messages.
8. `writer`. The second agent node. It takes the text of the researcher's last message as the handoff. It calls the model with its instruction, the handoff, and its own `writing` messages.
9. The two `ToolNode` lines. One tool node per agent. `messages_key` tells each which message list to read and write.
10. The first conditional edge. After `researcher`: if the last research message asks for a tool, go to `research_tools`. Otherwise go on to `writer`.
11. The second conditional edge. After `writer`: if the last writing message asks for a tool, go to `writer_tools`. Otherwise end.

```text
START -> researcher <-> research_tools
             |
             v  (handoff: the researcher's answer)
           writer <-> writer_tools
             |
             v
            END
```

## Where ContextPlay comes in

### With no code change: the launcher

```sh
.venv-langgraph/bin/python my-app/team_tools.py
.venv-langgraph/bin/python scripts/observe.py langgraph my-app/team_tools.py
```

```text
Open the survey gate at 06:10. Crew B is on duty.
Open the survey gate at 06:10. Crew B is on duty.
ContextPlay langgraph · complete · graph=1, model=6, tool=4 · dropped=0 · run <run id>
```

What this shows. The low tide is 06:40, so the gate time is 06:10. Six model calls: three per agent. Four tool runs: two per agent. The summary cannot say which agent made which call.

The examples repository has a smaller relative of this app, `langgraph/standalone/team.py`: a survey agent with one tool, then a dispatch agent with none. Its tool and its survey model are the ones you read in [the one-tool agent](example-langgraph-one-tool.md). The graph part of the file is this.

```python
    dispatch_model = SurveyModel(responses=[], dispatch=True)

    def dispatch(state: MessagesState) -> MessagesState:
        reading = next(message.text for message in state["messages"] if isinstance(message, ToolMessage))
        return {"messages": [dispatch_model.invoke([("user", reading)])]}

    graph = StateGraph(MessagesState)
    graph.add_node("survey", survey)
    graph.add_node("tools", ToolNode([read_tide_board]))
    graph.add_edge(START, "survey")
    graph.add_node("dispatch", dispatch)
    graph.add_conditional_edges("survey", tools_condition, {"tools": "tools", END: "dispatch"})
    graph.add_edge("dispatch", END)
    graph.add_edge("tools", "survey")
```

- The conditional edge has a mapping. Where the one-tool agent ended, this graph goes on to `dispatch`.
- `dispatch` searches the shared message list for the tool result and sends only that text to its own model. That text is the handoff. Both agents share one message list here, where your team keeps two.

Observe it the same way.

```sh
.venv-langgraph/bin/python scripts/observe.py langgraph langgraph/standalone/team.py
```

```text
Field dispatch for North Pier: low tide at 06:40.
ContextPlay langgraph · complete · graph=1, model=3, tool=1 · dropped=0 · run <run id>
```

### In the code: the same additions, once per agent

Nothing here is new. The team uses the same three additions as [the one-tool agent](example-langgraph-one-tool.md) and [the three-tool agent](example-langgraph-many-tools.md), once per agent.

```python
    async def researcher(state: State) -> State:
        return {"research": [invoke("researcher", state["research"])]}

    async def writer(state: State) -> State:
        handoff = ("user", state["research"][-1].text)
        return {"writing": [invoke("writer", [handoff, *state.get("writing", [])])]}

    research_tools = ToolNode([watched(plain) for plain in RESEARCH_TOOLS], messages_key="research")
    writer_tools = ToolNode([watched(plain) for plain in WRITER_TOOLS], messages_key="writing")

    graph.add_node("researcher", capture_node(observer, "researcher", researcher))
    graph.add_node("research_tools", capture_node(observer, "research_tools", research_tools.ainvoke))
    graph.add_node("writer", capture_node(observer, "writer", writer))
    graph.add_node("writer_tools", capture_node(observer, "writer_tools", writer_tools.ainvoke))
```

| Addition | Where |
| --- | --- |
| `invoke("researcher", ...)` and `invoke("writer", ...)` | Each agent's model call goes through `invoke` with its own step name. |
| `watched(plain)` | Every tool in both lists gets a watched copy. |
| `capture_node(observer, ...)` | All four nodes: two agents and two tool nodes. |

The writer's input is worth a look. It is the handoff message followed by the writer's own messages. So the handoff is part of the writer's context, and it will show up in the recorded call.

The new file imports `INSTRUCTIONS`, `RESEARCH_TOOLS`, `WRITER_TOOLS`, `State` and `model` from `team_tools.py` unchanged. The rest is ContextPlay wiring: `RELEASE`, `ENTRY`, `events` and `observer`, `watched`, `render`, `infer`, `direct`, `build` with the changes in the block above and the same edges as `team_tools.py`, `workflow` with `observer.run`, `tools_run`, and the two branches at the bottom.

Save this as `my-app/team_tools_cp.py`.

```python
"""The two-agent tide team from team_tools.py, with ContextPlay added."""

import asyncio
import sys
from collections import Counter
from types import SimpleNamespace

from langchain_core.tools import StructuredTool
from langgraph.graph import END, START, StateGraph
from langgraph.prebuilt import ToolNode, tools_condition
from langsmith import tracing_context

from contextplay import Edit, Experiment
from contextplay.integrations import Observer
from contextplay.integrations.langgraph import capture_node, discover

from team_tools import INSTRUCTIONS, RESEARCH_TOOLS, WRITER_TOOLS, State, model

RELEASE = {
    "researcher": {"instruction": INSTRUCTIONS["researcher"]},
    "writer": {"instruction": INSTRUCTIONS["writer"]},
}
ENTRY = "Plan the survey gate for North Pier."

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


def render(step, recipe, inputs):
    return {"system": recipe["instruction"], "messages": inputs}


def infer(step, request):
    return model.invoke([("system", request["system"]), *request["messages"]])


def direct(step, inputs):
    return infer(step, render(step, RELEASE[step], inputs))


def build(invoke):
    async def researcher(state: State) -> State:
        return {"research": [invoke("researcher", state["research"])]}

    async def writer(state: State) -> State:
        handoff = ("user", state["research"][-1].text)
        return {"writing": [invoke("writer", [handoff, *state.get("writing", [])])]}

    research_tools = ToolNode([watched(plain) for plain in RESEARCH_TOOLS], messages_key="research")
    writer_tools = ToolNode([watched(plain) for plain in WRITER_TOOLS], messages_key="writing")

    graph = StateGraph(State)
    graph.add_node("researcher", capture_node(observer, "researcher", researcher))
    graph.add_node("research_tools", capture_node(observer, "research_tools", research_tools.ainvoke))
    graph.add_node("writer", capture_node(observer, "writer", writer))
    graph.add_node("writer_tools", capture_node(observer, "writer_tools", writer_tools.ainvoke))
    graph.add_edge(START, "researcher")
    graph.add_conditional_edges(
        "researcher", lambda state: tools_condition(state, messages_key="research"),
        {"tools": "research_tools", END: "writer"},
    )
    graph.add_edge("research_tools", "researcher")
    graph.add_conditional_edges(
        "writer", lambda state: tools_condition(state, messages_key="writing"),
        {"tools": "writer_tools", END: END},
    )
    graph.add_edge("writer_tools", "writer")
    return graph.compile()


def workflow(entry, invoke):
    with observer.run("team-run"):
        result = asyncio.run(build(invoke).ainvoke({"research": [("user", entry)]}))
    return result["writing"][-1].text


def tools_run():
    return dict(Counter(event["path"][-1] for event in events if event["kind"] == "tool"))


if __name__ == "__main__":
    with tracing_context(enabled=False):
        if sys.argv[1:] == ["compare"]:
            experiment = Experiment(RELEASE, render, infer, workflow)
            edit = Edit("writer", "instruction", "Close the survey gate")
            full = experiment.run("workflow", edit, entry=ENTRY, compare=True)
            for arm, data in full.items():
                steps = dict(Counter(call["step"] for call in data["calls"]))
                print("workflow", arm, steps, "->", data["result"])
            print("handoff to the writer:", full["candidate"]["calls"][3]["inputs"][0])
            print("tools that ran:", tools_run())
            events.clear()
            saved = full["baseline"]["calls"][-1]["inputs"]
            alone = experiment.run("prompt", edit, snapshot={"step": "writer", "inputs": saved}, compare=True)
            for arm, data in alone.items():
                print("prompt", arm, [call["step"] for call in data["calls"]], "->", data["result"].text)
            print("tools that ran in prompt scope:", tools_run())
        else:
            for edge in discover(build(direct), "tide-team")["edges"]:
                print("edge:", edge["from"], "->", edge["to"], "(conditional)" if edge["conditional"] else "(always)")
            print(workflow(ENTRY, direct))
            for event in events:
                print(event["kind"], event["path"], event["status"])
```

1. `RELEASE`. Two steps, `researcher` and `writer`, one per agent.
2. `watched`, `render`, `infer`, `direct`. The same as in [the three-tool agent](example-langgraph-many-tools.md).
3. `build(invoke)`. The team graph with the hooks from the block above. The edges are the same as in `team_tools.py`.
4. `workflow`. Runs the graph inside `observer.run("team-run")` and returns the writer's last message.
5. `tools_run`. Counts the recorded `tool` events by name.
6. The `else` branch. Prints the edges from `discover`, runs once, prints the events.
7. The `compare` branch. Workflow scope, then prompt scope on the writer's final call.

## Run it

```sh
.venv-langgraph/bin/python my-app/team_tools_cp.py
```

```text
edge: research_tools -> researcher (always)
edge: researcher -> research_tools (conditional)
edge: researcher -> writer (conditional)
edge: writer -> writer_tools (conditional)
edge: writer_tools -> writer (always)
Open the survey gate at 06:10. Crew B is on duty.
task ['researcher'] complete
tool ['research_tools', 'find_station'] complete
task ['research_tools'] complete
task ['researcher'] complete
tool ['research_tools', 'read_tide'] complete
task ['research_tools'] complete
task ['researcher'] complete
task ['writer'] complete
tool ['writer_tools', 'gate_time'] complete
task ['writer_tools'] complete
task ['writer'] complete
tool ['writer_tools', 'crew_on_duty'] complete
task ['writer_tools'] complete
task ['writer'] complete
```

What this shows.

- The five `edge` lines come from `discover`, before anything ran. Three edges are conditional: the two tool loops and the handoff from `researcher` to `writer`. A graph with conditional edges can take different paths on different inputs.
- Then the answer.
- Then fourteen events. Read them in two halves.

| Events | Agent | What happened |
| --- | --- | --- |
| 1 to 7 | Researcher | The agent ran three times. Between runs, `find_station` and then `read_tide` ran inside `research_tools`. |
| 8 to 14 | Writer | The agent ran three times. Between runs, `gate_time` and then `crew_on_duty` ran inside `writer_tools`. |

Every tool event carries the tool node it ran in as the first part of its path. That is how you tell the researcher's tools from the writer's. The launcher's `model=6, tool=4` is the same run, counted without names.

## Try one edit

The edit is the one from the top of this page: the writer's instruction changes from `Open the survey gate` to `Close the survey gate`. The researcher is not edited.

```sh
.venv-langgraph/bin/python my-app/team_tools_cp.py compare
```

```text
workflow baseline {'researcher': 3, 'writer': 3} -> Open the survey gate at 06:10. Crew B is on duty.
workflow candidate {'researcher': 3, 'writer': 3} -> Close the survey gate at 06:10. Crew B is on duty.
handoff to the writer: ('user', 'NP-1 low tide 06:40')
tools that ran: {'find_station': 2, 'read_tide': 2, 'gate_time': 2, 'crew_on_duty': 2}
prompt baseline ['writer'] -> Open the survey gate at 06:10. Crew B is on duty.
prompt candidate ['writer'] -> Close the survey gate at 06:10. Crew B is on duty.
tools that ran in prompt scope: {}
```

What this shows.

- The two `workflow` lines: each arm made three researcher calls and three writer calls. The candidate says **Close the survey gate at 06:10. Crew B is on duty.**
- `handoff to the writer`: the first input of the writer's first call in the candidate arm. It is the researcher's answer, `NP-1 low tide 06:40`. The handoff is recorded as part of the writer's inputs, so you can check what one agent passed to the other.
- `tools that ran`: every one of the four tools ran twice, once per arm. Workflow scope repeated the researcher's tools too, although the edit only touches the writer.
- The two `prompt` lines: the writer's final call alone, from the inputs saved in the baseline arm. One model call per arm, and the same two answers.
- `tools that ran in prompt scope: {}`: none.

| | Prompt scope on the writer's final call | Workflow scope |
| --- | --- | --- |
| Model calls per arm | 1 | 6 |
| Tool runs per arm | 0 | 4 |
| Researcher runs | No | Yes |
| Use it to | Try wording for the writer quickly | Confirm the edit holds through both agents and all tools |

**Limit.** In this team, the edited writer still asked for the same tools. If an edit changed which tools the writer calls, prompt scope on the final call would not show it, as you saw in [the three-tool agent](example-langgraph-many-tools.md#try-one-edit).

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `ModuleNotFoundError: No module named 'langgraph.graph'` | Your script is in the examples root, or you ran `python -c` from there, so Python found the local `langgraph/` folder first | Save your script in `my-app/` and run it as `my-app/<name>.py` |
| `ModuleNotFoundError: No module named 'team_tools'` | The file with ContextPlay imports the app file, and that file is not saved in `my-app/` yet | Save `my-app/team_tools.py` from [The app](#the-app) first |
| `TypeError: object dict can't be used in 'await' expression` | A node wrapped with `capture_node` is a plain `def` | Declare the node with `async def` |
| `TypeError: No synchronous function provided to "<node>"` | A graph with `async` nodes was started with `invoke` | Start it with `ainvoke` inside `asyncio.run` |
| `ValueError: wrong selected step` | In prompt scope, the snapshot's `step` differs from the edit's step | Give the snapshot the same step the edit changes |

The full table is in [If something went wrong](example-langgraph.md#if-something-went-wrong) on the LangGraph page.

## What you learned

- Each agent's model call goes through `invoke` with its own step name, so one edit can target one agent.
- The handoff is recorded as part of the next agent's inputs, so you can check what one agent passed to the other.
- Workflow scope repeated every tool of both agents, although the edit touched only the writer. Prompt scope on the writer's final call ran no tools.

## Next

- Next: [Optional: a graph with a conditional branch](example-langgraph-branch.md)
- Previous: [One agent with three tools](example-langgraph-many-tools.md)
- All LangGraph pages: [LangGraph in five examples](example-langgraph.md)

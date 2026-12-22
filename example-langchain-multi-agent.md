# LangChain team: two agents with four tools

**Do** · Advanced · 30 minutes · Python 3.13 through uv · offline

A researcher reads the tide and the wind. A writer turns those readings into **Dispatch: Crew B opens the North Pier gate at 07:00. Wind 12 knots.** You edit only the writer. When you compare, does the researcher run again, and does the writer still get the same readings?

This page answers that. Everything runs on your machine with synthetic readings and offline stand-in models. No server, no model key and no network call is needed.

## What you will do

- Write a team of two agents, each with a system prompt and two tools of its own.
- Give each agent its own hook and read ten events across both agents.
- Compare an edit to the writer, and check that the writer received the same handoff in both arms.

## Before you begin

Finish [Before you begin](example-langchain.md#before-you-begin) on the LangChain index page once, and read [4. One agent with two tools](example-langchain-many-tools.md) first.

## The app

The last app is a team. One agent collects information and hands it to a second agent. The text that passes from one agent to the next is the [handoff](glossary.md#core-ideas).

### The repository's team file

The repository's team is `langchain/standalone/team.py`. Its imports, its `read_tide_board` tool and its last four lines match `langchain/standalone/tools.py` on the [one-tool page](example-langchain-one-tool.md#the-repositorys-tool-file). These are the two parts that differ.

```python
class SurveyModel(FakeMessagesListChatModel):
    """Request a native tool call, then phrase the reading returned by the tool."""

    dispatch: bool = False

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
        if self.dispatch:
            answer = AIMessage(content=f"Field dispatch for North Pier: {latest.text}.")
            return ChatResult(generations=[ChatGeneration(message=answer)])
        if isinstance(latest, ToolMessage):
            answer = AIMessage(content=f"North Pier: {latest.text}.")
        else:
            answer = AIMessage(content="", tool_calls=[{
                "name": "read_tide_board", "args": {"station": "North Pier"}, "id": "reading",
            }])
        return ChatResult(generations=[ChatGeneration(message=answer)])
```

```python
def run() -> str:
    """Run the survey agent with its native tool loop."""
    survey = create_agent(model=SurveyModel(responses=[]), tools=[read_tide_board])
    result = survey.invoke({"messages": [("user", "Check the tide at North Pier.")]})
    reading = next(message.text for message in result["messages"] if isinstance(message, ToolMessage))
    dispatch = create_agent(model=SurveyModel(responses=[], dispatch=True))
    result = dispatch.invoke({"messages": [("user", reading)]})
    return result["messages"][-1].text
```

1. `dispatch: bool = False` is a switch on the stand-in model. When it is on, the model writes the dispatch and never asks for a tool.
2. The first `create_agent` builds the survey agent from [the repository's tool file](example-langchain-one-tool.md#the-repositorys-tool-file), with its tool.
3. `reading = next(...)` picks the tool result out of the survey agent's messages. This is the handoff.
4. The second `create_agent` builds the dispatch agent. It has no tools.
5. `dispatch.invoke(...)` sends only the handoff to the dispatch agent as its user message.

```sh
.venv-langchain/bin/python langchain/standalone/team.py
```

```text
Field dispatch for North Pier: low tide at 06:40.
```

The survey agent made two model calls and one tool call. The dispatch agent made one model call. Only `low tide at 06:40` crossed from the first agent to the second.

### The lesson file with the hooks in place

The lesson file `langchain/team.py` shows a second way to build a team, with hooks in place: one agent runs inside a tool of another. This is its `run` function.

```python
def run(lesson: Inputs) -> str:
    """Observe the delegation, child lookup and final response separately."""
    @tool
    def research(exhibit: str) -> str:
        """Ask the catalog specialist to verify the opening information."""
        child = create_agent(
            model=use_tool(lesson, "lookup", {"exhibit": exhibit}, step="research"),
            tools=[catalog_tool(lesson)],
            middleware=[CaptureMiddleware(lesson.observer, name="researcher")],
        )
        result = child.invoke({"messages": [{"role": "user", "content": exhibit}]})
        return result["messages"][-1].text

    parent = create_agent(
        model=use_tool(lesson, "research", {"exhibit": lesson.exhibit}),
        tools=[research],
        middleware=[CaptureMiddleware(lesson.observer, name="writer")],
    )
    result = parent.invoke({"messages": [{"role": "user", "content": lesson.exhibit}]})
    return lesson.stage(result["messages"][-1].text)
```

The parent agent, named `writer`, has a `research` tool. Inside that tool a child agent, named `researcher`, runs with its own `lookup` tool. Each agent has its own `CaptureMiddleware`, and both report to the same observer.

```sh
.venv-langchain/bin/python langchain/team.py
```

```text
Visitor information: Orbit opens at 10:30 in Hall B.
ContextPlay events: model, model, tool, model, tool, model
```

Six events. An event is recorded when its call ends, so a call that contains other calls appears after them. The lesson prints only the kinds. Printing the `path` field of the same six events gives this table.

| Event | Kind | Path | The call |
| ---: | --- | --- | --- |
| 1 | model | `writer` | The parent asks for the `research` tool. |
| 2 | model | `research`, `researcher` | Inside the tool, the child asks for `lookup`. |
| 3 | tool | `research`, `lookup` | The child's `lookup` tool runs. |
| 4 | model | `research`, `researcher` | The child writes its answer. |
| 5 | tool | `research` | The parent's `research` tool ends. It contained events 2 to 4. |
| 6 | model | `writer` | The parent writes the final answer. |

The path shows nesting: events 2 to 4 start with `research` because they ran inside that tool call.

The standalone team has one tool in total, and its stand-in ignores instructions. The version you write next keeps its shape, two agents in sequence with a handoff, and gives each agent a system prompt and two tools of its own.

### The survey team you write

Save this as `my-app/survey_team.py`.

```python
"""Example 5: two agents, each with its own two tools."""

import re
from datetime import datetime, timedelta

from kit import StandInModel, call, rule, tool_results
from langchain.agents import create_agent
from langchain_core.tools import tool
from langsmith import tracing_context

RESEARCHER_PROMPT = "You collect readings for the survey team. Start every answer with: Readings"
WRITER_PROMPT = (
    "You write the dispatch for the survey crew. Minutes after low tide: 20. "
    "Start every answer with: Dispatch"
)
STATION = "North Pier"


@tool
def read_tide_board(station: str) -> str:
    """Read the low-tide time for a survey station."""
    return {"North Pier": "06:40"}[station]


@tool
def read_wind(station: str) -> str:
    """Read the wind speed for a survey station."""
    return {"North Pier": "12 knots"}[station]


@tool
def lookup_crew(station: str) -> str:
    """Find the crew on duty at a survey station."""
    return {"North Pier": "Crew B"}[station]


@tool
def add_minutes(time: str, minutes: int) -> str:
    """Add minutes to a 24-hour HH:MM time."""
    return (datetime.strptime(time, "%H:%M") + timedelta(minutes=minutes)).strftime("%H:%M")


def researcher_brain(request: list[dict]) -> dict:
    """Stand-in for the researcher's model: read the tide, read the wind, then report both."""
    results = tool_results(request)
    station = request[1]["content"]
    if "read_tide_board" not in results:
        return {"content": "", "tool_calls": [call("read_tide_board", station=station)]}
    if "read_wind" not in results:
        return {"content": "", "tool_calls": [call("read_wind", station=station)]}
    opening = rule(request, "Start every answer with")
    return {"content": f"{opening}: {station} low tide {results['read_tide_board']}, wind {results['read_wind']}."}


def writer_brain(request: list[dict]) -> dict:
    """Stand-in for the writer's model: find the crew, work out the gate time, then write the dispatch."""
    results = tool_results(request)
    readings = request[1]["content"]
    if "lookup_crew" not in results:
        return {"content": "", "tool_calls": [call("lookup_crew", station=STATION)]}
    if "add_minutes" not in results:
        tide = re.search(r"\d\d:\d\d", readings).group()
        delay = int(rule(request, "Minutes after low tide"))
        return {"content": "", "tool_calls": [call("add_minutes", time=tide, minutes=delay)]}
    opening = rule(request, "Start every answer with")
    wind = readings.split("wind ")[1]
    return {"content": f"{opening}: {results['lookup_crew']} opens the {STATION} gate at {results['add_minutes']}. Wind {wind}"}


def run(station: str = STATION) -> str:
    """Run the researcher, hand its report to the writer, return the dispatch."""
    researcher = create_agent(
        model=StandInModel(responses=[], brain=researcher_brain),
        tools=[read_tide_board, read_wind],
        system_prompt=RESEARCHER_PROMPT,
    )
    writer = create_agent(
        model=StandInModel(responses=[], brain=writer_brain),
        tools=[lookup_crew, add_minutes],
        system_prompt=WRITER_PROMPT,
    )
    readings = researcher.invoke({"messages": [("user", station)]})["messages"][-1].text
    return writer.invoke({"messages": [("user", readings)]})["messages"][-1].text


if __name__ == "__main__":
    with tracing_context(enabled=False):
        print(run())
```

## Step by step

1. There are two system prompts, one for each agent. The writer's prompt holds the delay rule.
2. There are four tools. `read_tide_board` and `read_wind` return readings. `lookup_crew` returns the crew on duty. `add_minutes` is the tool from the [two-tool agent](example-langchain-many-tools.md#the-app).
3. `researcher_brain` asks for the tide, then the wind, then reports both in one sentence. The station comes from `request[1]`, the user message.
4. `writer_brain` asks for the crew, then works out the gate time with `add_minutes`, then writes the dispatch. It finds the tide time in the readings it was given, and copies the wind from them.
5. `run` builds both agents. Each gets only its own tools: the researcher cannot look up crews, and the writer cannot read the tide board.
6. `readings = researcher.invoke(...)["messages"][-1].text` takes the researcher's final answer. The next line passes only that text to the writer as its user message. That is the handoff.

## Where ContextPlay comes in

Each agent gets its own hook with its own name. Both hooks report to the same observer. Save this as `my-app/survey_team_observed.py`.

```python
"""Example 5 with observation: one hook for each agent, one shared observer."""

from kit import StandInModel, observer, print_events                      # changed
from langchain.agents import create_agent
from langsmith import tracing_context
from survey_team import (
    RESEARCHER_PROMPT, STATION, WRITER_PROMPT, add_minutes, lookup_crew,
    read_tide_board, read_wind, researcher_brain, writer_brain,
)

from contextplay.integrations.langchain import CaptureMiddleware          # added


def run(station: str = STATION) -> str:
    """Same team as survey_team.py, plus one hook for each agent."""
    researcher = create_agent(
        model=StandInModel(responses=[], brain=researcher_brain),
        tools=[read_tide_board, read_wind],
        system_prompt=RESEARCHER_PROMPT,
        middleware=[CaptureMiddleware(observer, name="researcher")],      # added
    )
    writer = create_agent(
        model=StandInModel(responses=[], brain=writer_brain),
        tools=[lookup_crew, add_minutes],
        system_prompt=WRITER_PROMPT,
        middleware=[CaptureMiddleware(observer, name="writer")],          # added
    )
    with observer.run():                                                  # added
        readings = researcher.invoke({"messages": [("user", station)]})["messages"][-1].text
        return writer.invoke({"messages": [("user", readings)]})["messages"][-1].text


if __name__ == "__main__":
    with tracing_context(enabled=False):
        print(run())
    print_events()                                                        # added
```

| Marked line | What it does |
| --- | --- |
| `from kit import ... observer, print_events` | The observer and the printer. |
| `from contextplay.integrations.langchain import CaptureMiddleware` | The hook. |
| `middleware=[CaptureMiddleware(observer, name="researcher")]` | The researcher's hook. |
| `middleware=[CaptureMiddleware(observer, name="writer")]` | The writer's hook. |
| `with observer.run():` | One block around both agents, so all events share one run identifier. |
| `print_events()` | Prints what the sink received. |

## Run it

Run the team as you wrote it.

```sh
.venv-langchain/bin/python my-app/survey_team.py
```

```text
Dispatch: Crew B opens the North Pier gate at 07:00. Wind 12 knots.
```

Six model turns and four tool calls produced this line. `Crew B` came from the writer's tool. `07:00` came from the tide time in the handoff plus the writer's delay. `12 knots` came from the researcher's tool, through the handoff.

Now run the observed version.

```sh
.venv-langchain/bin/python my-app/survey_team_observed.py
```

```text
Dispatch: Crew B opens the North Pier gate at 07:00. Wind 12 knots.
event 1: model path=['researcher'] status=complete parent=none messages_digest=yes
event 2: tool  path=['read_tide_board'] status=complete parent=1 messages_digest=no
event 3: model path=['researcher'] status=complete parent=none messages_digest=yes
event 4: tool  path=['read_wind'] status=complete parent=3 messages_digest=no
event 5: model path=['researcher'] status=complete parent=none messages_digest=yes
event 6: model path=['writer'] status=complete parent=none messages_digest=yes
event 7: tool  path=['lookup_crew'] status=complete parent=6 messages_digest=no
event 8: model path=['writer'] status=complete parent=none messages_digest=yes
event 9: tool  path=['add_minutes'] status=complete parent=8 messages_digest=no
event 10: model path=['writer'] status=complete parent=none messages_digest=yes
```

| Events | Meaning |
| --- | --- |
| 1 to 5 | The researcher: a model turn, `read_tide_board`, a model turn, `read_wind`, and the model turn that writes the report. The model events carry the path `researcher`. |
| 6 to 10 | The writer: a model turn, `lookup_crew`, a model turn, `add_minutes`, and the model turn that writes the dispatch. The model events carry the path `writer`. |
| `parent=` on each tool | The model turn of the same agent that requested the tool: 1, 3, 6 and 8. |

The path tells you which agent made each model call. No event links event 5 to event 6. The handoff is a plain Python variable, so observation does not see it.

## Try one edit

The edit changes the writer's opening words from `Dispatch` to `Urgent dispatch`. The researcher is not edited. Save this as `my-app/survey_team_compare.py`.

```python
"""Example 5 with a comparison: edit the writer, rerun the whole team."""

from typing import Any

from kit import StandInModel, events, observer, print_arms
from langchain.agents import create_agent
from langsmith import tracing_context
from survey_team import (
    RESEARCHER_PROMPT, STATION, WRITER_PROMPT, add_minutes, lookup_crew,
    read_tide_board, read_wind, researcher_brain, writer_brain,
)

from contextplay import Edit, Experiment
from contextplay.integrations.langchain import CaptureMiddleware

RELEASE = {
    "researcher": {"system_prompt": RESEARCHER_PROMPT},
    "writer": {"system_prompt": WRITER_PROMPT},
}
EDIT = Edit("writer", "system_prompt", WRITER_PROMPT.replace("with: Dispatch", "with: Urgent dispatch"))
BRAINS = {"researcher": researcher_brain, "writer": writer_brain}


def render(step: str, recipe: dict[str, Any], inputs: list[dict]) -> list[dict]:
    """Build the request for one model call: that step's system prompt, then the messages."""
    return [{"role": "system", "content": recipe["system_prompt"]}, *inputs]


def infer(step: str, request: list[dict]) -> dict:
    """Send one request to the model of the step that asked."""
    return BRAINS[step](request)


def workflow(entry: str, invoke: Any) -> str:
    """The team from survey_team_observed.py. Each agent's model calls go through invoke."""
    researcher = create_agent(
        model=StandInModel(responses=[], brain=lambda messages: invoke("researcher", messages)),
        tools=[read_tide_board, read_wind],
        middleware=[CaptureMiddleware(observer, name="researcher")],
    )
    writer = create_agent(
        model=StandInModel(responses=[], brain=lambda messages: invoke("writer", messages)),
        tools=[lookup_crew, add_minutes],
        middleware=[CaptureMiddleware(observer, name="writer")],
    )
    with observer.run():
        readings = researcher.invoke({"messages": [("user", entry)]})["messages"][-1].text
        return writer.invoke({"messages": [("user", readings)]})["messages"][-1].text


if __name__ == "__main__":
    experiment = Experiment(RELEASE, render, infer, workflow)
    with tracing_context(enabled=False):
        full = experiment.run("workflow", EDIT, entry=STATION, compare=True)
        print_arms("workflow", full)
        print("tool events after workflow scope:", [event["path"][-1] for event in events if event["kind"] == "tool"])

        # The saved input: the messages the writer's last model call received in the baseline arm.
        saved = {"step": "writer", "inputs": full["baseline"]["calls"][5]["inputs"]}
        single = experiment.run("prompt", EDIT, snapshot=saved, compare=True)
        print_arms("prompt", single)
        print("events after prompt scope:", len(events))

    handoff = full["candidate"]["calls"][3]["inputs"][0]["content"]
    print("handoff to the writer:", handoff)
    same = full["baseline"]["calls"][3]["inputs"] == full["candidate"]["calls"][3]["inputs"]
    print("same handoff in both arms:", same)
```

1. `RELEASE` has two steps, one for each agent, each with its own `system_prompt`.
2. `EDIT` targets the `writer` step only.
3. `BRAINS` maps each step to its stand-in. `infer` picks the right one by step name.
4. `render` receives the recipe of the step that is running, so each agent gets its own system prompt.
5. In `workflow`, each agent's model routes to `invoke` with its own step name.
6. `full["baseline"]["calls"][5]["inputs"]` is the input of the sixth model call, the writer's last. That is the saved input for prompt scope.
7. `full["candidate"]["calls"][3]["inputs"][0]["content"]` is the first message of the writer's first call: the handoff.

```sh
.venv-langchain/bin/python my-app/survey_team_compare.py
```

```text
workflow baseline  calls=['researcher', 'researcher', 'researcher', 'writer', 'writer', 'writer'] visited=True -> Dispatch: Crew B opens the North Pier gate at 07:00. Wind 12 knots.
workflow candidate calls=['researcher', 'researcher', 'researcher', 'writer', 'writer', 'writer'] visited=True -> Urgent dispatch: Crew B opens the North Pier gate at 07:00. Wind 12 knots.
tool events after workflow scope: ['read_tide_board', 'read_wind', 'lookup_crew', 'add_minutes', 'read_tide_board', 'read_wind', 'lookup_crew', 'add_minutes']
prompt   baseline  calls=['writer'] visited=True -> Dispatch: Crew B opens the North Pier gate at 07:00. Wind 12 knots.
prompt   candidate calls=['writer'] visited=True -> Urgent dispatch: Crew B opens the North Pier gate at 07:00. Wind 12 knots.
events after prompt scope: 20
handoff to the writer: Readings: North Pier low tide 06:40, wind 12 knots.
same handoff in both arms: True
```

| Line | Meaning |
| --- | --- |
| `workflow baseline` | Six model calls: three for the researcher, three for the writer. |
| `workflow candidate` | The same six calls. The dispatch opens with **Urgent dispatch**. `visited=True`: the edited `writer` step ran. |
| `tool events after workflow scope` | All four tools ran in each arm: eight tool events. The researcher and its tools ran again in the candidate arm, although only the writer was edited. |
| `prompt baseline`, `prompt candidate` | The writer's last model call alone, from the saved input. The same two answers. |
| `events after prompt scope: 20` | Ten events for each workflow arm. Prompt scope added none: no agent and no tool ran. |
| `handoff to the writer` | What the writer received from the researcher. |
| `same handoff in both arms: True` | The researcher produced the same handoff in both arms, so the two dispatches differ only because of the edit. |

With several agents, workflow scope reruns everything before the edited call as well as everything after it. That costs more calls. It also proves something prompt scope cannot: that the edited agent still gets the handoff it needs from the real upstream agent.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `ModuleNotFoundError: No module named 'langchain.agents'` | Your script is in the repository root, so Python imported the local `langchain/` directory | Move the script into `my-app/` |
| `ModuleNotFoundError: No module named 'kit'` | `kit.py` is not in the same folder as the script | Save `kit.py` in `my-app/`, beside the example |
| `ModuleNotFoundError: No module named 'contextplay'` | The command used `python3`, not the environment | Start the command with `.venv-langchain/bin/python` |
| `ValueError: unknown step or field` | The `Edit` names a step or field that is not in `RELEASE` | Make the first two arguments of `Edit` match a step and a field in `RELEASE` |

The [troubleshooting table on the index page](example-langchain.md#if-something-went-wrong) has every case for these pages.

## What you learned

- A team of agents can pass one plain Python value, the handoff, from one agent to the next.
- Give each agent its own `CaptureMiddleware` with its own name, and both report to one observer. The path tells you which agent made each model call. Observation does not see the handoff.
- Workflow scope reruns every agent and tool in each arm, including the ones before the edited call. Prompt scope runs one model call from a saved input.

## Next

- Previous: [4. One agent with two tools](example-langchain-many-tools.md)
- Next: [Try it yourself](example-langchain.md#try-it-yourself) on the LangChain index, then the [examples index](examples-index.md)
- All LangChain pages: [LangChain index](example-langchain.md#the-five-workflows)

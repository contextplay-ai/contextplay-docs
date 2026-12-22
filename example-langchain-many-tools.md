# LangChain agent with two tools

**Do** · Intermediate · 25 minutes · Python 3.13 through uv · offline

The gate opens 20 minutes after low tide, so the app says **gate opens 07:00**. The team asks for 30 minutes. One scope answers **07:10** and the other still answers **07:00**. Which answer shows the effect of your edit, and why do the two differ?

This page answers that. Everything runs on your machine with synthetic readings and an offline stand-in model. No server, no model key and no network call is needed.

## What you will do

- Write an agent that chains two tools: it reads the low-tide time, then asks a second tool to add a delay.
- Read five events that show which tool ran after which model turn.
- Compare an edit that changes a tool request, and see **gate opens 07:10** in workflow scope and **gate opens 07:00** in prompt scope.

## Before you begin

Finish [Before you begin](example-langchain.md#before-you-begin) on the LangChain index page once, and read [3. One agent with one tool](example-langchain-one-tool.md) first. This page uses its hook and its comparison.

## The app

This agent chains two tools. It reads the low-tide time, then asks a second tool to add a delay to it. The delay comes from the system prompt, so an edit to the prompt changes what the agent asks the second tool. The repository has no multi-tool file, so you write this one.

Save this as `my-app/gate_agent.py`.

```python
"""Example 4: one agent that chains two tools."""

from datetime import datetime, timedelta

from kit import StandInModel, call, rule, tool_results
from langchain.agents import create_agent
from langchain_core.tools import tool
from langsmith import tracing_context

SYSTEM_PROMPT = (
    "You schedule the North Pier survey gate. Minutes after low tide: 20. "
    "Start every answer with: Gate plan"
)
QUESTION = "When does the North Pier gate open?"


@tool
def read_tide_board(station: str) -> str:
    """Read the low-tide time for a survey station."""
    return {"North Pier": "06:40"}[station]


@tool
def add_minutes(time: str, minutes: int) -> str:
    """Add minutes to a 24-hour HH:MM time."""
    return (datetime.strptime(time, "%H:%M") + timedelta(minutes=minutes)).strftime("%H:%M")


def brain(request: list[dict]) -> dict:
    """Stand-in for the model: read the tide, add the delay, then write the plan."""
    results = tool_results(request)
    if "read_tide_board" not in results:
        return {"content": "", "tool_calls": [call("read_tide_board", station="North Pier")]}
    if "add_minutes" not in results:
        delay = int(rule(request, "Minutes after low tide"))
        return {"content": "", "tool_calls": [call("add_minutes", time=results["read_tide_board"], minutes=delay)]}
    opening = rule(request, "Start every answer with")
    return {"content": f"{opening}: low tide {results['read_tide_board']}, gate opens {results['add_minutes']}."}


def run(question: str = QUESTION) -> str:
    """Build the agent with both tools and ask it one question."""
    agent = create_agent(
        model=StandInModel(responses=[], brain=brain),
        tools=[read_tide_board, add_minutes],
        system_prompt=SYSTEM_PROMPT,
    )
    result = agent.invoke({"messages": [("user", question)]})
    return result["messages"][-1].text


if __name__ == "__main__":
    with tracing_context(enabled=False):
        print(run())
```

## Step by step

1. `SYSTEM_PROMPT` has two rules: the delay, `Minutes after low tide: 20`, and the opening words.
2. `read_tide_board` returns the low-tide time. `add_minutes` adds a number of minutes to a time. Both are plain functions marked with `@tool`.
3. `brain` is a three-turn policy. With no results, it asks for `read_tide_board`. With the tide but no gate time, it asks for `add_minutes`, passing the tide time it received and the delay it reads from the system prompt. With both results, it writes the plan.
4. `tools=[read_tide_board, add_minutes]` gives the agent both tools. The model decides which to call on each turn.

## Where ContextPlay comes in

Save this as `my-app/gate_agent_observed.py`. The added lines are the same as in the [one-tool agent](example-langchain-one-tool.md#where-contextplay-comes-in). One hook covers both tools.

```python
"""Example 4 with observation: the same hook records both tools."""

from gate_agent import QUESTION, SYSTEM_PROMPT, add_minutes, brain, read_tide_board
from kit import StandInModel, observer, print_events                      # changed
from langchain.agents import create_agent
from langsmith import tracing_context

from contextplay.integrations.langchain import CaptureMiddleware          # added


def run(question: str = QUESTION) -> str:
    """Same agent as gate_agent.py, plus the hook."""
    agent = create_agent(
        model=StandInModel(responses=[], brain=brain),
        tools=[read_tide_board, add_minutes],
        system_prompt=SYSTEM_PROMPT,
        middleware=[CaptureMiddleware(observer, name="gate-planner")],    # added
    )
    with observer.run():                                                  # added
        result = agent.invoke({"messages": [("user", question)]})
    return result["messages"][-1].text


if __name__ == "__main__":
    with tracing_context(enabled=False):
        print(run())
    print_events()                                                        # added
```

| Marked line | What it does |
| --- | --- |
| `from kit import ... observer, print_events` | The observer and the printer. |
| `from contextplay.integrations.langchain import CaptureMiddleware` | The hook. |
| `middleware=[CaptureMiddleware(observer, name="gate-planner")]` | Attaches the hook. One hook covers the agent's model calls and both of its tools. |
| `with observer.run():` | One run identifier. The hook also needs it to link each tool event to its model call. |
| `print_events()` | Prints what the sink received. |

## Run it

Run the agent as you wrote it.

```sh
.venv-langchain/bin/python my-app/gate_agent.py
```

```text
Gate plan: low tide 06:40, gate opens 07:00.
```

Three model turns and two tool calls. The output of the first tool, `06:40`, became an argument of the second, and `06:40` plus 20 minutes is `07:00`.

Now run the observed version.

```sh
.venv-langchain/bin/python my-app/gate_agent_observed.py
```

```text
Gate plan: low tide 06:40, gate opens 07:00.
event 1: model path=['gate-planner'] status=complete parent=none messages_digest=yes
event 2: tool  path=['read_tide_board'] status=complete parent=1 messages_digest=no
event 3: model path=['gate-planner'] status=complete parent=none messages_digest=yes
event 4: tool  path=['add_minutes'] status=complete parent=3 messages_digest=no
event 5: model path=['gate-planner'] status=complete parent=none messages_digest=yes
```

| Event | Meaning |
| --- | --- |
| `event 1: model` | Turn one: the model asks for `read_tide_board`. |
| `event 2: tool path=['read_tide_board'] ... parent=1` | The first tool, requested by event 1. |
| `event 3: model` | Turn two: the model asks for `add_minutes`. |
| `event 4: tool path=['add_minutes'] ... parent=3` | The second tool, requested by event 3. |
| `event 5: model` | Turn three: the model writes the plan. |

The events show the chain: which tool ran after which model turn. They do not show that `06:40` passed from one tool to the next, because arguments and results are not recorded.

## Try one edit

The edit changes the delay from 20 minutes to 30. Save this as `my-app/gate_agent_compare.py`.

```python
"""Example 4 with a comparison: an edit that changes what the agent asks a tool."""

from typing import Any

from gate_agent import QUESTION, SYSTEM_PROMPT, add_minutes, brain, read_tide_board
from kit import StandInModel, events, observer, print_arms
from langchain.agents import create_agent
from langsmith import tracing_context

from contextplay import Edit, Experiment
from contextplay.integrations.langchain import CaptureMiddleware

RELEASE = {"planner": {"system_prompt": SYSTEM_PROMPT}}
EDIT = Edit("planner", "system_prompt", SYSTEM_PROMPT.replace("low tide: 20", "low tide: 30"))


def render(step: str, recipe: dict[str, Any], inputs: list[dict]) -> list[dict]:
    """Build the request for one model call: the system prompt first, then the messages."""
    return [{"role": "system", "content": recipe["system_prompt"]}, *inputs]


def infer(step: str, request: list[dict]) -> dict:
    """Send one request to the model. Here the model is the stand-in brain."""
    return brain(request)


def workflow(entry: str, invoke: Any) -> str:
    """The agent from gate_agent_observed.py. Every model call goes through invoke."""
    agent = create_agent(
        model=StandInModel(responses=[], brain=lambda messages: invoke("planner", messages)),
        tools=[read_tide_board, add_minutes],
        middleware=[CaptureMiddleware(observer, name="gate-planner")],
    )
    with observer.run():
        result = agent.invoke({"messages": [("user", entry)]})
    return result["messages"][-1].text


if __name__ == "__main__":
    experiment = Experiment(RELEASE, render, infer, workflow)
    with tracing_context(enabled=False):
        full = experiment.run("workflow", EDIT, entry=QUESTION, compare=True)
        print_arms("workflow", full)
        print("tool events after workflow scope:", [event["path"][-1] for event in events if event["kind"] == "tool"])

        baseline_calls = full["baseline"]["calls"]
        # Prompt scope on the second model call: the one that decides what to ask add_minutes.
        second = experiment.run("prompt", EDIT, snapshot={"step": "planner", "inputs": baseline_calls[1]["inputs"]}, compare=True)
        print_arms("prompt 2", second)
        # Prompt scope on the third model call: its saved input already holds the baseline tool results.
        third = experiment.run("prompt", EDIT, snapshot={"step": "planner", "inputs": baseline_calls[2]["inputs"]}, compare=True)
        print_arms("prompt 3", third)
        print("events after prompt scope:", len(events))
```

1. `EDIT` builds the new system prompt by replacing `low tide: 20` with `low tide: 30`.
2. `render`, `infer` and `workflow` follow the [one-tool comparison](example-langchain-one-tool.md#try-one-edit), with both tools in the list.
3. After workflow scope, the script prints the tool events by name.
4. It then runs prompt scope twice, from two different saved inputs. `baseline_calls[1]["inputs"]` is the input of the second model call, which decides what to ask `add_minutes`. `baseline_calls[2]["inputs"]` is the input of the third model call, which writes the plan.

```sh
.venv-langchain/bin/python my-app/gate_agent_compare.py
```

```text
workflow baseline  calls=['planner', 'planner', 'planner'] visited=True -> Gate plan: low tide 06:40, gate opens 07:00.
workflow candidate calls=['planner', 'planner', 'planner'] visited=True -> Gate plan: low tide 06:40, gate opens 07:10.
tool events after workflow scope: ['read_tide_board', 'add_minutes', 'read_tide_board', 'add_minutes']
prompt 2 baseline  calls=['planner'] visited=True -> [('add_minutes', {'time': '06:40', 'minutes': 20})]
prompt 2 candidate calls=['planner'] visited=True -> [('add_minutes', {'time': '06:40', 'minutes': 30})]
prompt 3 baseline  calls=['planner'] visited=True -> Gate plan: low tide 06:40, gate opens 07:00.
prompt 3 candidate calls=['planner'] visited=True -> Gate plan: low tide 06:40, gate opens 07:00.
events after prompt scope: 10
```

| Line | Meaning |
| --- | --- |
| `workflow baseline` | Three model calls. The gate opens at **07:00**. |
| `workflow candidate` | Three model calls with the edit. The gate opens at **07:10**. |
| `tool events after workflow scope` | Both tools ran in each arm: four tool events. In the candidate arm `add_minutes` ran again with the new delay, which is where `07:10` comes from. |
| `prompt 2 baseline`, `prompt 2 candidate` | The second model call alone. Its reply is a tool request, and the edit changed the request from `minutes: 20` to `minutes: 30`. No tool ran. |
| `prompt 3 baseline`, `prompt 3 candidate` | The third model call alone. Both arms say **07:00**. |
| `events after prompt scope: 10` | The ten events from workflow scope. Prompt scope added none. |

The `prompt 3` lines are the lesson of this page. The saved input of the third call already holds the baseline's tool result, `07:00`. Prompt scope does not run `add_minutes` again, so the candidate still reports `07:00`, even though its system prompt says 30 minutes.

| Question | Prompt scope | Workflow scope |
| --- | --- | --- |
| Do tools run? | No. Tool results come from the saved input. | Yes, in each arm, with whatever arguments that arm's model requests. |
| Can an edit change a tool request? | You can see the changed request in the model's reply. | The changed request runs. |
| Can an edit change a later tool result? | No. | Yes. |

**Limit.** Prompt scope answers "what does this one call do with this input". When an edit changes what earlier calls or tools produce, only workflow scope shows the effect.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `ModuleNotFoundError: No module named 'langchain.agents'` | Your script is in the repository root, so Python imported the local `langchain/` directory | Move the script into `my-app/` |
| `ModuleNotFoundError: No module named 'kit'` | `kit.py` is not in the same folder as the script | Save `kit.py` in `my-app/`, beside the example |
| `ModuleNotFoundError: No module named 'contextplay'` | The command used `python3`, not the environment | Start the command with `.venv-langchain/bin/python` |
| `ValueError: unknown step or field` | The `Edit` names a step or field that is not in `RELEASE` | Make the first two arguments of `Edit` match a step and a field in `RELEASE` |

The [troubleshooting table on the index page](example-langchain.md#if-something-went-wrong) has every case for these pages.

## What you learned

- The output of one tool can become an argument of the next. The events show the order of the calls, not the values that passed between them.
- An edit to a system prompt can change what the agent asks a tool.
- Prompt scope shows the changed request in the model's reply, but no tool runs. Workflow scope runs the changed request, so a later tool result can change.

## Next

- Previous: [3. One agent with one tool](example-langchain-one-tool.md)
- Next: [5. Two agents with four tools](example-langchain-multi-agent.md)
- All LangChain pages: [LangChain index](example-langchain.md#the-five-workflows)

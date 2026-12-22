# Deep Agents example 4: a single agent with multiple tools

**Do** · Intermediate · 20 minutes · Python 3.13 through uv · offline

The survey team asks when the North Pier gate may open. The agent reads the tide board, then feeds the time into a second tool that works out the gate window. It answers `North Pier: low tide at 06:40, gate window 06:10 to 07:10.` The team wants only the window. Can you change that without touching the tools?

This page uses synthetic data and runs offline. You need no server and no model key.

## What you will do

- Write a deep agent with two tools, where the second tool needs the first tool's result.
- Add one `CaptureMiddleware` and read five events that show the agent's chain of decisions.
- Compare an edit and see **North Pier: gate window 06:10 to 07:10.** beside the original.
- See that workflow scope runs both tools in both arms.

## Before you begin

Do the one-time setup in [Before you begin](example-deepagents.md#before-you-begin) on the Deep Agents page. You need `my-app/watch.py` and `my-app/standin.py`. Finish [3. One tool](example-deepagents-one-tool.md) first.

## The app

Here one agent has two tools and uses both in order. The second tool needs the first tool's result. The repository has no file for this shape, so you write one.

Save this as `my-app/two_tools_agent.py`.

```python
"""One agent, two tools: read the tide, then work out the gate window from it."""

from datetime import datetime, timedelta

from deepagents import create_deep_agent
from langchain_core.tools import tool

from standin import ScriptedModel

BOARD = {"North Pier": "low tide at 06:40"}


@tool
def read_tide_board(station: str) -> str:
    """Read the low-tide time for a survey station."""
    return BOARD[station]


@tool
def gate_window(low_tide: str) -> str:
    """Work out when the survey gate may be open: 30 minutes each side of low tide."""
    tide = datetime.strptime(low_tide, "%H:%M")
    start, end = tide - timedelta(minutes=30), tide + timedelta(minutes=30)
    return f"gate window {start:%H:%M} to {end:%H:%M}"


def decide(request: str, results: list[str]):
    """Pick the next tool from what is known so far."""
    if not results:
        return "read_tide_board", {"station": "North Pier"}
    if len(results) == 1:
        return "gate_window", {"low_tide": results[0][-5:]}
    return None


def answer(results: str) -> str:
    """The stand-in's answer: both tool results in one sentence."""
    return "North Pier: " + ", ".join(results.splitlines()) + "."


def run(request: str = "When may the North Pier gate open?", answer=answer) -> str:
    """Ask the agent a question that needs both tools."""
    agent = create_deep_agent(
        model=ScriptedModel(decide=decide, answer=answer),
        tools=[read_tide_board, gate_window],
        system_prompt="Report the tide and the gate window.",
    )
    result = agent.invoke({"messages": [("user", request)]})
    return result["messages"][-1].text


if __name__ == "__main__":
    print(run(), flush=True)
```

## Step by step

1. `read_tide_board` returns the low-tide reading for a station.
2. `gate_window` takes a time and returns the window from 30 minutes before to 30 minutes after.
3. `decide` is where the stand-in picks a tool. With no result it asks for the board. With one result it takes the last five characters, the time, and asks for the window. With two results it answers.
4. `answer` joins both tool results into one sentence.
5. `run` gives the agent both tools.

## Where ContextPlay comes in

Save this as `my-app/two_tools_observed.py`. It reuses the tools and rules from `two_tools_agent.py`. Three lines are added, marked `# added`.

```python
"""two_tools_agent.py with ContextPlay observation added."""

from deepagents import create_deep_agent

from contextplay.integrations.langchain import CaptureMiddleware

from standin import ScriptedModel
from two_tools_agent import answer, decide, gate_window, read_tide_board
from watch import observer, show


def run(request: str = "When may the North Pier gate open?", answer=answer) -> str:
    """Ask the agent a question that needs both tools."""
    agent = create_deep_agent(
        model=ScriptedModel(decide=decide, answer=answer),
        tools=[read_tide_board, gate_window],
        system_prompt="Report the tide and the gate window.",
        middleware=[CaptureMiddleware(observer, name="survey", framework="deepagents")],  # added
    )
    with observer.run():  # added
        result = agent.invoke({"messages": [("user", request)]})
    return result["messages"][-1].text


if __name__ == "__main__":
    print(run())
    show()  # added
```

| Line | What it does |
| --- | --- |
| `middleware=[CaptureMiddleware(observer, name="survey", framework="deepagents")]` | Reports every model call and tool call of the agent under the name `survey`. |
| `with observer.run():` | Groups the events into one run. |
| `show()` | Prints them. |

One `CaptureMiddleware` covers the whole agent, however many tools it has. You do not add anything per tool. The `answer=answer` parameter of `run` is the seam that [Try one edit](#try-one-edit) uses.

## Run it

### Run the app as it is

```sh
.venv-deepagents/bin/python my-app/two_tools_agent.py
```

```text
North Pier: low tide at 06:40, gate window 06:10 to 07:10.
```

Three model calls ran: one to ask for each tool and one to answer. A real model chooses tools by reading their descriptions. This stand-in follows `decide`.

### Run the observed copy

```sh
.venv-deepagents/bin/python my-app/two_tools_observed.py
```

```text
North Pier: low tide at 06:40, gate window 06:10 to 07:10.
model complete survey
tool  complete read_tide_board
model complete survey
tool  complete gate_window
model complete survey
```

| Order | Event | Meaning |
| ---: | --- | --- |
| 1 | `model … survey` | The agent asked for `read_tide_board`. |
| 2 | `tool … read_tide_board` | The board was read. |
| 3 | `model … survey` | The agent asked for `gate_window`. |
| 4 | `tool … gate_window` | The window was worked out. |
| 5 | `model … survey` | The agent answered. |

The events show which tool ran after which model call. That order is the agent's chain of decisions. There is no `read` event, because these tools do not call `approved_read`.

## Try one edit

The call to edit is the last one, which receives both tool results. Save this as `my-app/two_tools_experiment.py`.

```python
"""Compare one edit to the single agent with two tools."""

from contextplay import Edit, Experiment

from two_tools_observed import run
from watch import count, report

RELEASE = {"report": {"instruction": "Report the tide and the gate window."}}
EDIT = Edit("report", "instruction", "Report only the gate window.")
RESULTS = "low tide at 06:40\ngate window 06:10 to 07:10"


def render(step, recipe, inputs):
    """Build the request for one step from its recipe and its input."""
    return {"system": recipe["instruction"], "user": inputs}


def infer(step, request):
    """Offline stand-in for a model. It understands two instructions."""
    lines = request["user"].splitlines()
    if "only the gate window" in request["system"]:
        lines = lines[-1:]
    return "North Pier: " + ", ".join(lines) + "."


def workflow(entry, invoke):
    """Run the real agent. The answering call goes through invoke with both tool results."""
    return run(entry, answer=lambda results: invoke("report", results))


if __name__ == "__main__":
    experiment = Experiment(RELEASE, render, infer, workflow)
    saved = {"step": "report", "inputs": RESULTS}
    report("prompt", experiment.run("prompt", EDIT, snapshot=saved, compare=True))
    print("tool events after prompt scope:", count("tool"))
    arms = experiment.run("workflow", EDIT, entry="When may the North Pier gate open?", compare=True)
    report("workflow", arms)
    print("tool events after workflow scope:", count("tool"))
    print("candidate request:", arms["candidate"]["calls"][0]["request"])
```

1. `RELEASE` holds the instruction `Report the tide and the gate window.`
2. `EDIT` changes it to `Report only the gate window.`
3. `RESULTS` is the saved input for prompt scope: both tool results, one per line.
4. `infer` is the stand-in model. Under the candidate instruction it keeps only the last line.
5. `workflow` passes both tool results to `invoke`. The shared `ScriptedModel` hands every tool result to its `answer` function, not only the last one.

```sh
.venv-deepagents/bin/python my-app/two_tools_experiment.py
```

```text
prompt   baseline  ['report'] visited=True -> North Pier: low tide at 06:40, gate window 06:10 to 07:10.
prompt   candidate ['report'] visited=True -> North Pier: gate window 06:10 to 07:10.
tool events after prompt scope: 0
workflow baseline  ['report'] visited=True -> North Pier: low tide at 06:40, gate window 06:10 to 07:10.
workflow candidate ['report'] visited=True -> North Pier: gate window 06:10 to 07:10.
tool events after workflow scope: 4
candidate request: {'system': 'Report only the gate window.', 'user': 'low tide at 06:40\ngate window 06:10 to 07:10'}
```

What this shows:

- The candidate drops the tide reading from the answer. The instruction changed which tool result the answer uses.
- Both tool results are still in the candidate's request. The tools ran and returned the same text. Only the instruction differs.
- Prompt scope ran no tool. Workflow scope ran both tools in both arms: four tool events.
- The two scopes agree, because the saved input matches what the tools return.

**Limit.** The two tool-choosing calls follow `decide` and do not go through `invoke`. This comparison cannot show whether a new instruction would make a real model pick different tools.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `ModuleNotFoundError: No module named 'watch'` or `'standin'` | A helper file is missing from `my-app` | Save both files from [Save two helper files](example-deepagents.md#save-two-helper-files) |
| `ValueError: unknown step or field` from `Experiment` | The `Edit` names a step or field that is not in the release | Use a step and field that exist in `RELEASE` |
| Candidate equals baseline and `visited=False` | The answering call did not go through `invoke` | Pass `answer=` into `run`, as `workflow` does above |

The full table is on the [Deep Agents page](example-deepagents.md#if-something-went-wrong). More help is in [troubleshooting](troubleshooting.md).

## What you learned

- One `CaptureMiddleware` covers every tool of one agent.
- The order of `model` and `tool` events is the agent's chain of decisions.
- An edit to the answering instruction can change which tool result the answer uses, while the tools return the same text.
- Workflow scope ran both tools again in each arm. The tool-choosing calls stayed outside `Experiment`.

## Next

- Previous: [3. Single agent with a single tool](example-deepagents-one-tool.md)
- Next: [5. Multiple agents with multiple tools](example-deepagents-multi-agent.md)
- All five workflows: [Deep Agents in five examples](example-deepagents.md)

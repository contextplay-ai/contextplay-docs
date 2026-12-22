# Deep Agents example 5: multiple agents with multiple tools

**Do** · Advanced · 30 minutes · Python 3.13 through uv · offline

A dispatcher agent sends the surveyor to read the tide board, then sends the gatekeeper to work out the gate window. It writes `Open the survey gate at 06:40. Window: 06:10 to 07:10.` Three agents ran. Can you see which agent made which call, and change the dispatcher's wording while both subagents still run?

This page uses synthetic data and runs offline. You need no server and no model key.

## What you will do

- Write a team: a dispatcher with two subagents, each with its own tool.
- Cover every subagent with `instrument` and read events such as **model complete task > surveyor**.
- Compare an edit through the whole team and see **Close the survey gate at 06:40. Window: 06:10 to 07:10.**
- Break the seam on purpose and see **visited=False**.

## Before you begin

Do the one-time setup in [Before you begin](example-deepagents.md#before-you-begin) on the Deep Agents page. You need `my-app/watch.py` and `my-app/standin.py`. Finish [4. Two tools](example-deepagents-many-tools.md) first: this team uses the same two tools.

## The app

The dispatcher is the main agent. It has two subagents. The surveyor has the tide board tool. The gatekeeper has the gate window tool. The dispatcher has neither. It delegates through the built-in `task` tool.

The repository has two team files, and neither has this shape. `deepagents/standalone/team.py` runs two separate deep agents one after the other, with no `task` call and no subagent. The lesson `deepagents/team.py` has one subagent with one tool. This example extends the lesson's shape to two subagents, each with its own tool, so you write it yourself.

Save this as `my-app/team_agent.py`.

```python
"""A dispatcher with two subagents. Each subagent has its own tool."""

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
    return f"{start:%H:%M} to {end:%H:%M}"


def surveyor_decide(request: str, results: list[str]):
    """The surveyor reads the board for the station it was given."""
    return None if results else ("read_tide_board", {"station": request})


def gatekeeper_decide(request: str, results: list[str]):
    """The gatekeeper works out the window for the time it was given."""
    return None if results else ("gate_window", {"low_tide": request})


def dispatcher_decide(request: str, results: list[str]):
    """The dispatcher delegates twice: first the reading, then the window."""
    if not results:
        return "task", {"subagent_type": "surveyor", "description": request}
    if len(results) == 1:
        return "task", {"subagent_type": "gatekeeper", "description": results[0]}
    return None


def survey(reading: str) -> str:
    """The surveyor's answer: only the time."""
    return reading[-5:]


def window(result: str) -> str:
    """The gatekeeper's answer: the window as the tool gave it."""
    return result


def dispatch(results: str) -> str:
    """The dispatcher's answer: the gate instruction."""
    time, span = results.splitlines()
    return f"Open the survey gate at {time}. Window: {span}."


def subagents(survey=survey, window=window) -> list[dict]:
    """Declare the two subagents as dictionaries."""
    return [
        {
            "name": "surveyor",
            "description": "Read the tide board for one station.",
            "system_prompt": "Read the board once, then return only the time.",
            "tools": [read_tide_board],
            "model": ScriptedModel(decide=surveyor_decide, answer=survey),
        },
        {
            "name": "gatekeeper",
            "description": "Work out the gate window for one low-tide time.",
            "system_prompt": "Use gate_window once, then return the window.",
            "tools": [gate_window],
            "model": ScriptedModel(decide=gatekeeper_decide, answer=window),
        },
    ]


def run(station: str = "North Pier", survey=survey, window=window, dispatch=dispatch) -> str:
    """Build the team and ask about one station."""
    dispatcher = create_deep_agent(
        model=ScriptedModel(decide=dispatcher_decide, answer=dispatch),
        system_prompt="Delegate the reading and the window, then write the gate instruction.",
        subagents=subagents(survey, window),
    )
    result = dispatcher.invoke({"messages": [("user", station)]})
    return result["messages"][-1].text


if __name__ == "__main__":
    print(run(), flush=True)
```

## Step by step

1. The two tools are the ones from [example 4](example-deepagents-many-tools.md).
2. `surveyor_decide` and `gatekeeper_decide` are the subagents' rules. Each asks for its own tool once, using the text it was given.
3. `dispatcher_decide` is the main agent's rule. First it asks for `task` with `subagent_type` set to `surveyor`. Then it asks for `task` again, for the `gatekeeper`, and passes on the surveyor's answer. Then it answers.
4. `survey`, `window` and `dispatch` are the three final answers.
5. `subagents` declares each subagent as a dictionary: `name`, `description`, `system_prompt`, `tools` and `model`. Deep Agents builds a child agent from each dictionary.
6. `run` builds the dispatcher with `subagents=...` and no tools of its own.

Follow one run. The dispatcher starts the surveyor, which reads the board and answers `06:40`. The dispatcher starts the gatekeeper with `06:40`, which answers `06:10 to 07:10`. The dispatcher writes the instruction.

## Where ContextPlay comes in

A `CaptureMiddleware` covers one agent. Each subagent is its own agent, so each needs its own. The hook `instrument` adds them for you and returns a coverage report. Coverage says, for each subagent, whether a hook could be added to it. Save this as `my-app/team_observed.py`.

```python
"""team_agent.py with ContextPlay observation added."""

from deepagents import create_deep_agent

from contextplay.integrations.deepagents import instrument
from contextplay.integrations.langchain import CaptureMiddleware

from standin import ScriptedModel
from team_agent import dispatch, dispatcher_decide, subagents, survey, window
from watch import observer, show


def run(station: str = "North Pier", survey=survey, window=window, dispatch=dispatch) -> str:
    """Build the covered team and ask about one station."""
    children, coverage = instrument(observer, subagents(survey, window))  # added
    for child in coverage["children"]:  # added
        if child["coverage"] != "child_middleware":  # added
            raise ValueError(f'{child["name"]} is missing observation middleware')  # added
    dispatcher = create_deep_agent(
        model=ScriptedModel(decide=dispatcher_decide, answer=dispatch),
        system_prompt="Delegate the reading and the window, then write the gate instruction.",
        subagents=children,  # changed
        middleware=[CaptureMiddleware(observer, name="dispatcher", framework="deepagents")],  # added
    )
    with observer.run():  # added
        result = dispatcher.invoke({"messages": [("user", station)]})
    return result["messages"][-1].text


if __name__ == "__main__":
    print(run())
    show()  # added
```

| Line | What it does |
| --- | --- |
| `instrument(observer, subagents(survey, window))` | Takes the subagent dictionaries before the dispatcher is built. Returns copies with middleware added, and a coverage report. |
| The `for` loop | Reads the report and stops the run if any subagent is not covered. |
| `subagents=children` | Gives the dispatcher the covered copies. |
| `middleware=[CaptureMiddleware(observer, name="dispatcher", ...)]` | Covers the dispatcher itself. `instrument` covers children only. |
| `with observer.run():` and `show()` | Work as before. |

How `instrument` works. This is the whole function in `contextplay/integrations/deepagents.py`.

```python
def instrument(
    observer: Observer, children: Sequence[Mapping[str, Any]],
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """Install distinct middleware on declarative children and report compiled gaps."""
    configured = []
    coverage = []
    names = set()
    for child in children:
        name = label(child.get("name"))
        if name is None or name in names:
            raise ValueError("each Deep Agents child must have a distinct stable name")
        names.add(name)
        copy = dict(child)
        mode = "missing_child_middleware"
        if "runnable" not in child:
            middleware = list(child.get("middleware", ()))
            if not any(isinstance(item, CaptureMiddleware) for item in middleware):
                middleware.insert(0, CaptureMiddleware(observer, name=name, framework="deepagents"))
            copy["middleware"] = middleware
            mode = "child_middleware"
        coverage.append({"name": name, "coverage": mode})
        configured.append(copy)
    return configured, {"capabilities": capabilities("deepagents"), "children": coverage}
```

- Each child needs a `name` that is a label and is not repeated. Otherwise the function raises `ValueError`.
- It copies each dictionary. Your originals are not modified.
- A child declared as a dictionary gets a `CaptureMiddleware` named after the child, placed first in its `middleware` list. If it already has one, it is left alone. Its coverage is `child_middleware`.
- A child with a `runnable` key was compiled into an agent before `instrument` saw it. Middleware cannot be added to it. Its coverage is `missing_child_middleware`.
- `instrument` never refuses to continue. It reports the gap, and your code decides. This example raises.

## Run it

### Run the app as it is, and count its calls

The first command runs the team. The second runs it again through the launcher.

```sh
.venv-deepagents/bin/python my-app/team_agent.py
.venv-deepagents/bin/python scripts/observe.py deepagents my-app/team_agent.py
```

```text
Open the survey gate at 06:40. Window: 06:10 to 07:10.
Open the survey gate at 06:40. Window: 06:10 to 07:10.
ContextPlay deepagents · complete · graph=1, model=7, tool=4 · dropped=0 · run <run id>
```

The launcher counts seven model calls and four tool calls. Two of the four are `task`. It reports `graph=1`, although three agents ran. Its profile counts a graph when Python enters the graph's `invoke` method. In this version of Deep Agents the `task` tool runs a compiled subagent through the graph's `stream` method, which the profile does not list. The launcher also cannot say which calls belong to which agent. Hooks can.

### Run the observed copy

```sh
.venv-deepagents/bin/python my-app/team_observed.py
```

```text
Open the survey gate at 06:40. Window: 06:10 to 07:10.
model complete dispatcher
model complete task > surveyor
tool  complete task > read_tide_board
model complete task > surveyor
tool  complete task
model complete dispatcher
model complete task > gatekeeper
tool  complete task > gate_window
model complete task > gatekeeper
tool  complete task
model complete dispatcher
```

| Order | Event | Meaning |
| ---: | --- | --- |
| 1 | `model … dispatcher` | The dispatcher asked for `task`, naming the surveyor. |
| 2 | `model … task > surveyor` | Inside `task`, the surveyor asked for its tool. |
| 3 | `tool … task > read_tide_board` | The surveyor's tool ran. |
| 4 | `model … task > surveyor` | The surveyor answered `06:40`. |
| 5 | `tool … task` | The first `task` returned, after everything inside it. |
| 6 | `model … dispatcher` | The dispatcher asked for `task` again, naming the gatekeeper. |
| 7 | `model … task > gatekeeper` | The gatekeeper asked for its tool. |
| 8 | `tool … task > gate_window` | The gatekeeper's tool ran. |
| 9 | `model … task > gatekeeper` | The gatekeeper answered with the window. |
| 10 | `tool … task` | The second `task` returned. |
| 11 | `model … dispatcher` | The dispatcher wrote the instruction. |

The counts match the launcher: seven model events and four tool events. The hooks add what the launcher could not: each call's agent, and the nesting under `task`.

## Try one edit

This example has three answering calls, so the release has three steps. The edit targets the last one, the dispatcher. Save this as `my-app/team_experiment.py`.

```python
"""Compare one edit to the dispatcher of the team."""

from contextplay import Edit, Experiment

from team_observed import run
from watch import count, report

RELEASE = {
    "survey": {"instruction": "Return only the time."},
    "window": {"instruction": "Return the gate window."},
    "dispatch": {"instruction": "Open the survey gate"},
}
EDIT = Edit("dispatch", "instruction", "Close the survey gate")


def render(step, recipe, inputs):
    """Build the request for one step from its recipe and its input."""
    return {"system": recipe["instruction"], "user": inputs}


def infer(step, request):
    """Offline stand-in for three models, one per step."""
    if step == "survey":
        return request["user"][-5:]
    if step == "window":
        return request["user"]
    time, span = request["user"].splitlines()
    return f'{request["system"]} at {time}. Window: {span}.'


def workflow(entry, invoke):
    """Run the real team. Each answering call goes through invoke."""
    return run(
        entry,
        survey=lambda reading: invoke("survey", reading),
        window=lambda result: invoke("window", result),
        dispatch=lambda results: invoke("dispatch", results),
    )


if __name__ == "__main__":
    experiment = Experiment(RELEASE, render, infer, workflow)
    saved = {"step": "dispatch", "inputs": "06:40\n06:10 to 07:10"}
    report("prompt", experiment.run("prompt", EDIT, snapshot=saved, compare=True))
    print("events after prompt scope:", count("model"), "model,", count("tool"), "tool")
    arms = experiment.run("workflow", EDIT, entry="North Pier", compare=True)
    report("workflow", arms)
    print("events after workflow scope:", count("model"), "model,", count("tool"), "tool")
    for call in arms["candidate"]["calls"]:
        print(call["step"], "request:", call["request"])
```

1. `RELEASE` has a step for each agent's answer: `survey`, `window` and `dispatch`.
2. `EDIT` changes the dispatcher's instruction from `Open the survey gate` to `Close the survey gate`.
3. `infer` stands in for three models. For `dispatch` it joins the instruction, the time and the window.
4. `workflow` runs the real team and routes all three answers through `invoke`.
5. `saved` is the dispatcher's input for prompt scope: the two subagent answers, one per line. Each is a [handoff](glossary.md#core-ideas), the value one step passes to the next.

```sh
.venv-deepagents/bin/python my-app/team_experiment.py
```

```text
prompt   baseline  ['dispatch'] visited=True -> Open the survey gate at 06:40. Window: 06:10 to 07:10.
prompt   candidate ['dispatch'] visited=True -> Close the survey gate at 06:40. Window: 06:10 to 07:10.
events after prompt scope: 0 model, 0 tool
workflow baseline  ['survey', 'window', 'dispatch'] visited=True -> Open the survey gate at 06:40. Window: 06:10 to 07:10.
workflow candidate ['survey', 'window', 'dispatch'] visited=True -> Close the survey gate at 06:40. Window: 06:10 to 07:10.
events after workflow scope: 14 model, 8 tool
survey request: {'system': 'Return only the time.', 'user': 'low tide at 06:40'}
window request: {'system': 'Return the gate window.', 'user': '06:10 to 07:10'}
dispatch request: {'system': 'Close the survey gate', 'user': '06:40\n06:10 to 07:10'}
```

What this shows:

- Prompt scope ran one step, `dispatch`, from the saved handoffs. No agent was built: zero events.
- Workflow scope ran the whole team in each arm. The steps list shows all three answers going through `invoke`, in order.
- Fourteen model events and eight tool events are two full runs of the team. Both subagents and both tools ran again in each arm.
- The three request lines are the candidate arm. Only the `dispatch` request carries the edit. The subagents' requests are the same as in the baseline.
- The dispatcher's `user` part is `06:40` and `06:10 to 07:10`. The subagents' answers are the dispatcher's context.

| | Prompt scope | Workflow scope |
| --- | --- | --- |
| Starts from | The saved handoffs `06:40` and `06:10 to 07:10` | The station name `North Pier` |
| Steps per arm | `dispatch` | `survey`, `window`, `dispatch` |
| Agents built | None | The dispatcher and both subagents |
| Tools run per arm | 0 | 4, of which 2 are `task` |
| Use it to | Try wording quickly | Confirm the edit holds through the team |

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `ValueError: ... is missing observation middleware` from `team_observed.py` | A subagent reached `instrument` already compiled, with a `runnable` key | Declare the subagent as a dictionary, as `subagents` does |
| `ValueError: each Deep Agents child must have a distinct stable name` | Two subagents share a name, or a name is not a label | Give each subagent its own short name |
| `ValueError: wrong selected step` from `Experiment` | In prompt scope, the `snapshot` step differs from the `Edit` step | Give both the same step name |
| Candidate equals baseline and `visited=False` | A model call did not go through `invoke` | Route that call through `invoke`. The next section shows this failure |

The full table is on the [Deep Agents page](example-deepagents.md#if-something-went-wrong). More help is in [troubleshooting](troubleshooting.md).

### Break the seam on purpose

What happens when a model call does not go through `invoke`? Save this as `my-app/bypass.py`.

```python
"""Show what happens when one model call does not go through invoke."""

from contextplay import Experiment

from team_experiment import EDIT, RELEASE, infer, render
from team_observed import run
from watch import report


def bypass(entry, invoke):
    """The dispatcher answers by itself. Only the two subagents use invoke."""
    return run(
        entry,
        survey=lambda reading: invoke("survey", reading),
        window=lambda result: invoke("window", result),
    )


arms = Experiment(RELEASE, render, infer, bypass).run(
    "workflow", EDIT, entry="North Pier", compare=True
)
report("workflow", arms)
```

```sh
.venv-deepagents/bin/python my-app/bypass.py
```

```text
workflow baseline  ['survey', 'window'] visited=False -> Open the survey gate at 06:40. Window: 06:10 to 07:10.
workflow candidate ['survey', 'window'] visited=False -> Open the survey gate at 06:40. Window: 06:10 to 07:10.
```

The dispatcher's model answered with the plain `dispatch` function. `Experiment` never saw that call. The candidate still says `Open`, the steps list has no `dispatch`, and no error is raised. `visited=False` is the only signal.

The same thing happens if you pass a real chat model straight to `create_deep_agent`. The model calls its provider directly, `invoke` is never called, and the edit never applies. To compare edits with a real model, keep a seam model in the agent and put the provider call in `infer`.

**Check.** After every workflow comparison, read `visited` on the candidate arm. If it is `False`, the two results tell you nothing about your edit.

## What you learned

- Each subagent is its own agent and needs its own `CaptureMiddleware`. `instrument` adds them to subagents declared as dictionaries and reports the ones it cannot cover.
- Events nest under `task`, and a `task` event comes after everything inside it.
- The launcher counted one graph for three agents. The hooks named each agent.
- Prompt scope ran the dispatcher alone from saved handoffs. Workflow scope ran both subagents and all four tools again in each arm.
- A call that skips `invoke` leaves the candidate unchanged and shows `visited=False`, with no error.

## Next

- Previous: [4. Single agent with multiple tools](example-deepagents-many-tools.md)
- Next: [Try it yourself](example-deepagents.md#try-it-yourself) on the Deep Agents page
- All five workflows: [Deep Agents in five examples](example-deepagents.md)

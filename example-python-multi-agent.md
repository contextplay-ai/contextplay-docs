# Plain Python: two agents with tools

**Do** · Intermediate · 15 minutes · Python 3.13 through uv · offline

The guide is now a team. A researcher reads the catalog and a writer drafts the answer, which lands in an outbox. You change the writer's wording and replay the whole team. How many answers are in the outbox afterwards?

The catalog and the outbox are synthetic and live in memory. Nothing is sent. Everything runs offline, with no server and no model key. The model is a stand-in function.

## What you will do

- Read `python/team.py`, two agents that share the work.
- See the three lines ContextPlay adds, and read which agent used which tool.
- Compare one edit to the writer and see `staged: 2` in workflow scope.

## Before you begin

Finish [Before you begin](example-python.md#before-you-begin) on the Plain Python page. Read the [one-tool page](example-python-one-tool.md) first. This page reuses its tool and driver.

## The app

The largest app splits the work between two agents. A researcher reads the catalog. A writer turns what the researcher found into an answer. The answer is then staged in an outbox. Passing the researcher's result to the writer is a [handoff](glossary.md#core-ideas): the value one step or agent passes to the next.

This is the full source of `python/team.py`.

```python
"""Explicit local orchestration, with an in-memory outbox as the final consumer."""

from __future__ import annotations

import logging
from collections.abc import Callable
from types import SimpleNamespace
from typing import Protocol

from contextplay.integrations import Observer


class Inputs(Protocol):
    """Values and callbacks supplied for one run."""

    observer: Observer
    invoke: Callable[[str, str], str]
    exhibit: str
    lookup: Callable[[str], str]
    stage: Callable[[str], str]


def research(lesson: Inputs, exhibit: str) -> str:
    """Restrict catalog access to the research role."""
    with lesson.observer.observed("python", "agent", "researcher"):
        with lesson.observer.observed("python", "tool", "lookup"):
            found = lesson.lookup(exhibit)
        return lesson.invoke("research", found)


def run(lesson: Inputs) -> str:
    """Give the writer only the returned evidence and preview its message."""
    evidence = research(lesson, lesson.exhibit)
    with lesson.observer.observed("python", "agent", "writer"):
        answer = lesson.invoke("answer", evidence)
    return lesson.stage(answer)


def main() -> None:
    """Run the native workflow and report locally observed event kinds."""
    events: list[dict[str, object]] = []

    def offer(event: dict[str, object]) -> bool:
        events.append(event)
        return True

    observer = Observer(SimpleNamespace(offer=offer))
    exhibit = "Orbit"
    fact = "Orbit opens at 10:30 in Hall B."

    def lookup(name: str) -> str:
        if name != exhibit:
            raise ValueError("Unknown exhibit")
        return fact

    staged: list[str] = []

    def stage(answer: str) -> str:
        staged.append(answer)
        return answer

    def invoke(step: str, text: str) -> str:
        return "Visitor information: " + text if step == "answer" else text

    with observer.run():
        result = run(SimpleNamespace(
            observer=observer,
            invoke=invoke,
            exhibit=exhibit,
            lookup=lookup,
            stage=stage,
        ))
    logging.info("%s", result)
    logging.info("ContextPlay events: %s", ", ".join(str(event["kind"]) for event in events))


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    main()
```

## Step by step

Read it in this order.

1. `Inputs` gains `stage`, a second tool. In `main`, `stage` appends a finished answer to the list `staged`. Nothing is sent anywhere.
2. `research` is the first agent. It calls the `lookup` tool, then makes a model call for the step `research` with what the tool returned.
3. `run` calls `research` and keeps its return value in `evidence`. This is the handoff: the writer receives `evidence` and nothing else from the researcher.
4. The writer is the second agent. It makes a model call for the step `answer` with the evidence.
5. `run` ends by calling `lesson.stage(answer)`, which stores the answer in the outbox.
6. The app now makes two model calls, `research` and `answer`, and two tool calls, `lookup` and `stage`. Only the researcher can reach the catalog.

## Where ContextPlay comes in

Three `with` lines add observation.

```python
    with lesson.observer.observed("python", "agent", "researcher"):    # 1
        with lesson.observer.observed("python", "tool", "lookup"):     # 2
            found = lesson.lookup(exhibit)
        return lesson.invoke("research", found)

    with lesson.observer.observed("python", "agent", "writer"):        # 3
        answer = lesson.invoke("answer", evidence)
    return lesson.stage(answer)                                        # not wrapped
```

| Line | What it does |
| --- | --- |
| 1 | Wraps the researcher agent |
| 2 | Wraps the researcher's tool call, inside the researcher block |
| 3 | Wraps the writer agent |

Two things are left unwrapped: both model calls and the `stage` tool. They run, and no event is reported for them. If you want an event for `stage`, wrap it the same way as `lookup`.

## Run it

```sh
.venv-python/bin/python python/team.py
```

```text
Visitor information: Orbit opens at 10:30 in Hall B.
ContextPlay events: tool, agent, agent
```

Save this as `my-app/try_team.py`.

```python
"""Observe python/team.py, then compare one edit to the writer's answer step."""

import sys
from pathlib import Path
from types import SimpleNamespace

from contextplay import Edit, Experiment
from contextplay.integrations import Observer

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "python"))
import show  # my-app/show.py
import team  # python/team.py, unchanged

FACT = "Orbit opens at 10:30 in Hall B."
RELEASE = {"research": {"prefix": ""}, "answer": {"prefix": "Visitor information: "}}
EVENTS = []
LOOKUPS = []
STAGED = []
observer = Observer(SimpleNamespace(offer=lambda event: EVENTS.append(event) or True))


def lookup(name):
    """The researcher's tool: read one fact from an in-memory catalog."""
    LOOKUPS.append(name)
    return {"Orbit": FACT}[name]


def stage(answer):
    """The writer's tool: put the answer in an in-memory outbox. Nothing is sent."""
    STAGED.append(answer)
    return answer


def render(step, recipe, text):
    """Build the request the model call receives."""
    return {"instruction": recipe["prefix"], "text": text}


def infer(step, request):
    """Stand-in model: put the instruction in front of the text."""
    return request["instruction"] + request["text"]


def direct(step, text):
    """A normal model call with the released wording. No ContextPlay involved."""
    return infer(step, render(step, RELEASE[step], text))


def workflow(entry, invoke):
    """Run the real team function. Only its model calls are swapped for invoke."""
    return team.run(SimpleNamespace(
        observer=observer, invoke=invoke, exhibit=entry, lookup=lookup, stage=stage,
    ))


lab = Experiment(RELEASE, render, infer, workflow)
edit = Edit("answer", "prefix", "Today: ")
mode = sys.argv[1]

if mode == "observe":
    with observer.run():
        print(workflow("Orbit", direct))
    show.events(EVENTS)
elif mode == "prompt":
    show.report(lab.run("prompt", edit, snapshot={"step": "answer", "inputs": FACT}, compare=True))
else:
    show.report(lab.run("workflow", edit, entry="Orbit", compare=True))
print("observation events:", len(EVENTS), "| lookup ran:", len(LOOKUPS), "| staged:", len(STAGED))
```

`RELEASE` now has two steps. `research` has an empty prefix, so the stand-in model returns its input unchanged. `answer` has the prefix you edit. Both tools count their runs.

```sh
.venv-python/bin/python my-app/try_team.py observe
```

```text
Visitor information: Orbit opens at 10:30 in Hall B.
#  kind   path                    status    parent
1  tool   researcher/lookup       complete  researcher
2  agent  researcher              complete  -
3  agent  writer                  complete  -
observation events: 3 | lookup ran: 1 | staged: 1
```

What this shows:

| Event | Meaning |
| --- | --- |
| 1 `tool researcher/lookup` | The catalog lookup ran inside the researcher. Its parent is `researcher`, not `writer`. |
| 2 `agent researcher` | The researcher finished |
| 3 `agent writer` | The writer ran after the researcher and finished |

The path column answers a question that matters in a team: which agent used which tool. Here only the researcher touched the catalog.

The last line says `staged: 1`, yet there is no `stage` event. The tool ran and observation did not report it, because it is not wrapped. An empty spot in the events does not prove that nothing ran there.

## Try one edit

The edit targets the writer: the `prefix` of `answer` becomes `Today: `.

```sh
.venv-python/bin/python my-app/try_team.py prompt
```

```text
prompt    baseline   answer            Visitor information: Orbit opens at 10:30 in Hall B.
prompt    candidate  answer            Today: Orbit opens at 10:30 in Hall B.
observation events: 0 | lookup ran: 0 | staged: 0
```

What this shows: the writer's model call ran alone in each arm. The researcher did not run, the catalog was not read and nothing was staged. The input stands in for the handoff. You supplied the evidence the researcher would have passed on.

```sh
.venv-python/bin/python my-app/try_team.py workflow
```

```text
workflow  baseline   research, answer  Visitor information: Orbit opens at 10:30 in Hall B.
workflow  candidate  research, answer  Today: Orbit opens at 10:30 in Hall B.
observation events: 6 | lookup ran: 2 | staged: 2
```

What this shows:

- Each arm made both model calls, `research` then `answer`. The writer received its input through the real handoff.
- `lookup ran: 2`: the catalog was read once in each arm.
- `staged: 2`: an answer was staged once in each arm. The baseline answer and the candidate answer are both in the outbox now.

That last point is the one to remember. A workflow-scope comparison runs your whole workflow function twice. A [side effect](glossary.md#core-ideas) is anything a workflow does besides returning an answer, such as sending or writing. Tools with side effects run twice too. Here the outbox is a list in memory. With a real mail or payment tool, pass a harmless replacement into `workflow`, the same way this driver passes its own `lookup` and `stage`.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `ModuleNotFoundError: No module named 'contextplay'` | The command used `python3` or another environment | Use `.venv-python/bin/python` exactly as written |
| `ModuleNotFoundError: No module named 'show'` | `my-app/show.py` is missing, or a driver file was saved outside `my-app` | Save every file under `my-app/` with the name the page gives |
| `IndexError: list index out of range` from a `try_` file | The word after the file name is missing | Add `observe`, `prompt` or `workflow` |

The setup rows are on the [Plain Python page](example-python.md#if-something-went-wrong). More cases are in [Troubleshooting](troubleshooting.md).

## What you learned

- The path of a tool event names the agent that called it, so you can see which agent used which tool.
- Calls you do not wrap produce no event. An empty spot in the events does not prove that nothing ran there.
- In prompt scope your input stands in for the handoff. The researcher does not run.
- Workflow scope runs the whole team once in each arm. The writer receives its input through the real handoff, and every tool runs again.

**Limit.** The model here is a stand-in function, so these comparisons prove that the edit reached the call and changed its request. They say nothing about the quality of a real model's answer. The SDK `Experiment` does not isolate tools: in workflow scope they run for real, side effects included.

## Next

- Previous: [One agent with two tools](example-python-many-tools.md)
- Next: [Replay a registered chain through the planner](example-python-launcher.md)
- Back to the start: [Plain Python, end to end](example-python.md)

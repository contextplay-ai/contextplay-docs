# Plain Python: one agent with one tool

**Do** · Intermediate · 15 minutes · Python 3.13 through uv · offline

The visitor desk no longer receives the Orbit fact. It has to fetch it from the catalog. When you replay the desk with new wording, does the catalog lookup run again?

The catalog is synthetic and lives in memory. Everything runs offline, with no server and no model key. The model is a stand-in function.

## What you will do

- Read `python/tools.py`, an agent with one tool.
- See the two lines ContextPlay adds, and read a tool event whose parent is the agent.
- Compare one edit and see `lookup ran: 0` in prompt scope and `lookup ran: 2` in workflow scope.

## Before you begin

Finish [Before you begin](example-python.md#before-you-begin) on the Plain Python page. This page reuses the driver pattern from the [simple prompt page](example-python-simple-prompt.md).

## The app

An [agent](glossary.md#framework-words) is a part of an app that decides what to do and may use tools. A [tool](glossary.md#framework-words) is a function the agent calls to read or change something outside the model. Here the visitor desk agent has one tool, a catalog lookup.

This is the full source of `python/tools.py`. The imports and the last three lines are the same as in the [simple prompt app](example-python-simple-prompt.md#the-app).

```python
"""Allow exactly one catalog read, then answer from the returned evidence."""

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


def run(lesson: Inputs) -> str:
    """Correlate the read with its caller through the observer context."""
    with lesson.observer.observed("python", "agent", "visitor_desk"):
        with lesson.observer.observed("python", "tool", "lookup"):
            found = lesson.lookup(lesson.exhibit)
        return lesson.invoke("answer", found)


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

    def invoke(step: str, text: str) -> str:
        return "Visitor information: " + text if step == "answer" else text

    with observer.run():
        result = run(SimpleNamespace(
            observer=observer,
            invoke=invoke,
            exhibit=exhibit,
            lookup=lookup,
        ))
    logging.info("%s", result)
    logging.info("ContextPlay events: %s", ", ".join(str(event["kind"]) for event in events))


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    main()
```

## Step by step

Read it in this order.

1. `Inputs` now has an `exhibit` name in place of the fact, and a `lookup` function. The app no longer receives the fact. It has to fetch it.
2. `run` is the agent. It calls the tool, `lesson.lookup(lesson.exhibit)`, and keeps what the tool returns in `found`.
3. `run` then makes one model call, `lesson.invoke("answer", found)`. The tool result is the input of the model call. A tool result is context too.
4. In `main`, `lookup` is the tool. It returns the fact for `Orbit` and raises an error for any other name.
5. `invoke` is the same stand-in model as in the simple prompt app.

## Where ContextPlay comes in

Without ContextPlay, `run` would be two lines.

```python
def run(lesson: Inputs) -> str:
    found = lesson.lookup(lesson.exhibit)
    return lesson.invoke("answer", found)
```

Two `with` lines add observation.

```python
    with lesson.observer.observed("python", "agent", "visitor_desk"):    # 1
        with lesson.observer.observed("python", "tool", "lookup"):       # 2
            found = lesson.lookup(lesson.exhibit)
        return lesson.invoke("answer", found)
```

| Line | What it does |
| --- | --- |
| 1 | Wraps everything the agent does. The kind is `agent` and the name is `visitor_desk`. |
| 2 | Wraps the tool call. The kind is `tool` and the name is `lookup`. Because this block is inside block 1, its event records block 1 as its parent. |

The observer is created in `main` with the same lines as in the simple prompt app.

Notice what is not wrapped. The model call on the last line has no `observed` block of its own. It runs inside the agent block, and no separate `model` event is reported for it. Observation reports what you wrap and nothing else.

## Run it

```sh
.venv-python/bin/python python/tools.py
```

```text
Visitor information: Orbit opens at 10:30 in Hall B.
ContextPlay events: tool, agent
```

For the details and the comparison, save a driver file.

Save this as `my-app/try_tools.py`.

```python
"""Observe python/tools.py, then compare one edit to its answer step."""

import sys
from pathlib import Path
from types import SimpleNamespace

from contextplay import Edit, Experiment
from contextplay.integrations import Observer

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "python"))
import show  # my-app/show.py
import tools  # python/tools.py, unchanged

FACT = "Orbit opens at 10:30 in Hall B."
RELEASE = {"answer": {"prefix": "Visitor information: "}}
EVENTS = []
LOOKUPS = []
observer = Observer(SimpleNamespace(offer=lambda event: EVENTS.append(event) or True))


def lookup(name):
    """The tool: read one fact from an in-memory catalog and count the read."""
    LOOKUPS.append(name)
    return {"Orbit": FACT}[name]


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
    """Run the real app function. Only its model call is swapped for invoke."""
    return tools.run(SimpleNamespace(observer=observer, invoke=invoke, exhibit=entry, lookup=lookup))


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
print("observation events:", len(EVENTS), "| lookup ran:", len(LOOKUPS))
```

This is the driver from the simple prompt page with one addition. The `lookup` tool here appends to `LOOKUPS` each time it runs, so the last line can print how many times the tool ran.

```sh
.venv-python/bin/python my-app/try_tools.py observe
```

```text
Visitor information: Orbit opens at 10:30 in Hall B.
#  kind   path                    status    parent
1  tool   visitor_desk/lookup     complete  visitor_desk
2  agent  visitor_desk            complete  -
observation events: 2 | lookup ran: 1
```

What this shows:

| Event | Meaning |
| --- | --- |
| 1 `tool visitor_desk/lookup` | The tool `lookup` ran inside the agent `visitor_desk` and returned without an error. The `parent` column names the agent. |
| 2 `agent visitor_desk` | The agent block finished without an error |

The tool event comes first because an event is reported when its block ends, and the inner block ends first.

This is everything observation records about a tool call: that a tool with this name ran, inside which agent, and whether it finished. It does not record the argument `Orbit` or the returned fact.

## Try one edit

The edit is the same as on the simple prompt page: the `prefix` of `answer` becomes `Today: `. Run it in prompt scope.

```sh
.venv-python/bin/python my-app/try_tools.py prompt
```

```text
prompt    baseline   answer            Visitor information: Orbit opens at 10:30 in Hall B.
prompt    candidate  answer            Today: Orbit opens at 10:30 in Hall B.
observation events: 0 | lookup ran: 0
```

What this shows: both arms ran the `answer` call alone. `lookup ran: 0` means the tool did not run. You supplied the tool result yourself as the input, in `snapshot=`.

Now workflow scope.

```sh
.venv-python/bin/python my-app/try_tools.py workflow
```

```text
workflow  baseline   answer            Visitor information: Orbit opens at 10:30 in Hall B.
workflow  candidate  answer            Today: Orbit opens at 10:30 in Hall B.
observation events: 4 | lookup ran: 2
```

What this shows: the same two answers, and `lookup ran: 2`. In workflow scope the whole `run` function executes once in each arm, so the tool ran again in each arm: once for the baseline and once for the candidate. The four events are one `tool` and one `agent` for each arm.

So the plain answer to "do tools run again in a workflow-scope replay?" is yes, with the SDK `Experiment`. It replaces the model calls and nothing else. Every tool your `workflow` function calls runs for real, once in each arm. That is harmless for a read from an in-memory catalog. It matters for a tool that sends, pays or writes. The [two-agent page](example-python-multi-agent.md) shows that case.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `ModuleNotFoundError: No module named 'contextplay'` | The command used `python3` or another environment | Use `.venv-python/bin/python` exactly as written |
| `ModuleNotFoundError: No module named 'show'` | `my-app/show.py` is missing, or a driver file was saved outside `my-app` | Save every file under `my-app/` with the name the page gives |
| `IndexError: list index out of range` from a `try_` file | The word after the file name is missing | Add `observe`, `prompt` or `workflow` |

The setup rows are on the [Plain Python page](example-python.md#if-something-went-wrong). More cases are in [Troubleshooting](troubleshooting.md).

## What you learned

- Wrap a tool call inside an agent block and its event names the agent as its parent.
- Observation records that a tool ran, inside which agent, and whether it finished. It does not record the argument or the result.
- A tool result is context. It arrives in the request as the input of the model call.
- Prompt scope runs the model call with the tool result you supply. The tool does not run.
- Workflow scope runs the whole workflow function once in each arm. The tool runs again each time.

**Limit.** The model here is a stand-in function, so these comparisons prove that the edit reached the call and changed its request. They say nothing about the quality of a real model's answer. The SDK `Experiment` does not isolate tools: in workflow scope they run for real.

## Next

- Previous: [Retrieval: find a note, then answer from it](example-python-rag.md)
- Next: [One agent with two tools](example-python-many-tools.md)
- Back to the start: [Plain Python, end to end](example-python.md)

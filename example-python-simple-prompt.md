# Plain Python: a simple prompt

**Do** · Intermediate · 10 minutes · Python 3.13 through uv · offline

A visitor asks the museum guide "When does Orbit open?" The guide makes one model call and answers **Visitor information: Orbit opens at 10:30 in Hall B.** How do you see that the call ran, and how do you try new wording on it without rewriting the app?

The model here is a stand-in: a plain function that returns the same text for the same request. The data is synthetic. Everything runs offline, with no server and no model key.

## What you will do

- Read `python/prompt.py`, the smallest app on this track: one model call.
- See the lines ContextPlay adds to observe it, and read the one event it reports.
- Compare one edit in prompt scope and see **Today: Orbit opens at 10:30 in Hall B.** beside **Visitor information: Orbit opens at 10:30 in Hall B.**

## Before you begin

Finish [Before you begin](example-python.md#before-you-begin) on the Plain Python page. You need `.venv-python` and `my-app/show.py`. Work in the `contextplay-examples` directory.

## The app

The smallest app makes one model call. A visitor fact goes in. An answer with a fixed opening comes out.

This is the full source of `python/prompt.py`.

```python
"""Start with the smallest possible application binding."""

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
    fact: str


def run(lesson: Inputs) -> str:
    """Use the single editable answer step without an agent or a tool."""
    with lesson.observer.observed("python", "model", "answer"):
        return lesson.invoke("answer", lesson.fact)


def main() -> None:
    """Run the native workflow and report locally observed event kinds."""
    events: list[dict[str, object]] = []

    def offer(event: dict[str, object]) -> bool:
        events.append(event)
        return True

    observer = Observer(SimpleNamespace(offer=offer))
    fact = "Orbit opens at 10:30 in Hall B."

    def invoke(step: str, text: str) -> str:
        return "Visitor information: " + text if step == "answer" else text

    with observer.run():
        result = run(SimpleNamespace(
            observer=observer,
            invoke=invoke,
            fact=fact,
        ))
    logging.info("%s", result)
    logging.info("ContextPlay events: %s", ", ".join(str(event["kind"]) for event in events))


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    main()
```

## Step by step

Read it in this order.

1. `Inputs` lists what one run needs: an `observer`, an `invoke` function and a `fact`. It is a type description. It runs no code.
2. `run` is the app. It makes one model call by calling `lesson.invoke("answer", lesson.fact)`. The first argument is the name of the step. The second is the text the step receives.
3. `invoke` is the model call. The app does not create it. The caller passes it in. This matters later: whoever calls `run` decides how the model call is made.
4. `main` builds the three inputs and calls `run`. Its `invoke` is a stand-in model. For the step `answer` it puts `Visitor information: ` in front of the text.
5. The last two `logging.info` lines print the answer and the kinds of the observed events.

## Where ContextPlay comes in

Without ContextPlay, `run` would be one line.

```python
def run(lesson: Inputs) -> str:
    return lesson.invoke("answer", lesson.fact)
```

These are the lines that add observation.

```python
from contextplay.integrations import Observer                       # 1

    with lesson.observer.observed("python", "model", "answer"):     # 2
        return lesson.invoke("answer", lesson.fact)

    events: list[dict[str, object]] = []                            # 3

    def offer(event: dict[str, object]) -> bool:                    # 3
        events.append(event)
        return True

    observer = Observer(SimpleNamespace(offer=offer))               # 4

    with observer.run():                                            # 5
        result = run(...)
```

| Line | What it does |
| --- | --- |
| 1 | Imports `Observer`, the SDK class that creates observation events |
| 2 | Wraps the model call. `observed` takes three labels: the framework (`python`), the kind of thing being wrapped (`model`) and a name (`answer`). When the block ends, the observer reports one event. |
| 3 | Defines where events go. The observer calls `offer` once for each event. Here `offer` appends the event to a list. |
| 4 | Creates the observer and gives it that destination. The destination is called a [sink](glossary.md#observation-and-the-example-runner): the object that receives events from an observer. Any object with an `offer` method works. |
| 5 | Groups every event inside the block under one run ID |

The `with` block on line 2 is the [hook](glossary.md#observation-and-the-example-runner) for plain Python. A hook is a small call in your own code that reports events with names you choose. It does not change what the wrapped code returns. If the wrapped code raises an error, the event is still reported, with the status `error`.

The driver file you save in [Run it](#run-it) adds two more names from the SDK. `Experiment` runs a comparison and `Edit` describes one change. [Add ContextPlay to the app you already have](your-own-app.md#5-create-the-experiment-and-try-one-edit) explains both.

## Run it

Run the file as it is.

```sh
.venv-python/bin/python python/prompt.py
```

```text
Visitor information: Orbit opens at 10:30 in Hall B.
ContextPlay events: model
```

The first line is the answer. The second line says one event was observed, of kind `model`. To see the whole event, drive the same `run` function from a file of your own.

Save this as `my-app/try_prompt.py`.

```python
"""Observe python/prompt.py, then compare one edit to its answer step."""

import json
import sys
from pathlib import Path
from types import SimpleNamespace

from contextplay import Edit, Experiment
from contextplay.integrations import Observer

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "python"))
import prompt  # python/prompt.py, unchanged
import show  # my-app/show.py

FACT = "Orbit opens at 10:30 in Hall B."
RELEASE = {"answer": {"prefix": "Visitor information: "}}
EVENTS = []
observer = Observer(SimpleNamespace(offer=lambda event: EVENTS.append(event) or True))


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
    return prompt.run(SimpleNamespace(observer=observer, invoke=invoke, fact=entry))


lab = Experiment(RELEASE, render, infer, workflow)
edit = Edit("answer", "prefix", "Today: ")
mode = sys.argv[1]

if mode == "observe":
    with observer.run():
        print(workflow(FACT, direct))
    show.events(EVENTS)
    print(json.dumps(EVENTS[0], indent=2))
elif mode == "prompt":
    show.report(lab.run("prompt", edit, snapshot={"step": "answer", "inputs": FACT}, compare=True))
    print("observation events:", len(EVENTS))
else:
    show.report(lab.run("workflow", edit, entry=FACT, compare=True))
    print("observation events:", len(EVENTS))
```

The file has three jobs, chosen by the word after its name. The top half is shared.

- The `sys.path.insert` line lets this file import `python/prompt.py` from the repository. The import runs none of its code, because `main` only runs when the file is started directly.
- `RELEASE` holds the wording of the `answer` step. `render` and `infer` split the stand-in model into two parts: build the request, then answer it.
- `direct` joins them back into a normal model call. `workflow` calls the real `prompt.run` with whatever `invoke` it is given.

Run the `observe` job.

```sh
.venv-python/bin/python my-app/try_prompt.py observe
```

```text
Visitor information: Orbit opens at 10:30 in Hall B.
#  kind   path                    status    parent
1  model  answer                  complete  -
{
  "format": 1,
  "id": "<id>",
  "run_id": "<run id>",
  "invocation_id": "<id>",
  "attempt": 0,
  "framework": "python",
  "kind": "model",
  "boundary": "framework_hook",
  "fidelity": "metadata",
  "path": [
    "answer"
  ],
  "status": "complete",
  "duration_ms": 0
}
```

What this shows: one event, printed twice. The table is the short form. The JSON is the whole event. The three IDs change on every run.

| Field | Value | Meaning |
| --- | --- | --- |
| `format` | `1` | The layout version of the event |
| `id` | changes | Identifies this event |
| `run_id` | changes | Shared by every event inside one `observer.run()` block |
| `invocation_id` | changes | Identifies the wrapped call. A child event points at it with `parent_id`. |
| `attempt` | `0` | A counter that `observed` blocks leave at 0 |
| `framework` | `python` | The first label you passed to `observed` |
| `kind` | `model` | The second label: what sort of thing was wrapped |
| `boundary` | `framework_hook` | Where the event was taken. Every event on these pages has this value, from `observed` blocks and from the launcher on the [launcher page](example-python-launcher.md). |
| `fidelity` | `metadata` | The event holds labels and timing only |
| `path` | `answer` | The third label, after the names of any enclosing blocks |
| `status` | `complete` | The wrapped code returned without an error |
| `duration_ms` | `0` | How long the block took, in milliseconds. The stand-in model is instant. |

Look for what is missing. The event has no instruction, no fact and no answer. Observation is a record of metadata about a call. It tells you that a model call named `answer` ran. It does not hold what the call received, so it cannot run the call again. Replay needs approved inputs, which you supply in the next step.

## Try one edit

Now try new wording. An edit is one change to the context of one call. This edit sets the `prefix` of the step `answer` to `Today: `.

```sh
.venv-python/bin/python my-app/try_prompt.py prompt
```

```text
prompt    baseline   answer            Visitor information: Orbit opens at 10:30 in Hall B.
prompt    candidate  answer            Today: Orbit opens at 10:30 in Hall B.
observation events: 0
```

What this shows: each line is one arm, a complete run. The columns are the scope, the arm, the model calls the arm made and its result.

- The baseline arm used `RELEASE` as it is and returned **Visitor information: Orbit opens at 10:30 in Hall B.**
- The candidate arm used `RELEASE` with the edit applied and returned **Today: Orbit opens at 10:30 in Hall B.**
- `observation events: 0` is the proof that `prompt.run` did not run. In prompt scope the `Experiment` calls `render` and `infer` for the one step you named. The app function is skipped.

The input came from you, in `snapshot={"step": "answer", "inputs": FACT}`. That is the approved input for this replay.

This app has one step, so workflow scope adds little. The [retrieval page](example-python-rag.md) uses it.

### Try a second model call

Run the repository's instrumented chain. `python/chain.py` is `python/prompt.py` with a second wrapped model call, `research`, in front of `answer`.

```sh
.venv-python/bin/python python/chain.py
```

```text
Visitor information: Orbit opens at 10:30 in Hall B.
ContextPlay events: model, model
```

Two wrapped model calls report two `model` events.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `ModuleNotFoundError: No module named 'contextplay'` | The command used `python3` or another environment | Use `.venv-python/bin/python` exactly as written |
| `ModuleNotFoundError: No module named 'show'` | `my-app/show.py` is missing, or a driver file was saved outside `my-app` | Save every file under `my-app/` with the name the page gives |
| `IndexError: list index out of range` from a `try_` file | The word after the file name is missing | Add `observe`, `prompt` or `workflow` |

The setup rows are on the [Plain Python page](example-python.md#if-something-went-wrong). More cases are in [Troubleshooting](troubleshooting.md).

## What you learned

- In plain Python the observation hook is a `with observer.observed(framework, kind, name):` block around a call.
- An event records a kind, a path of names, a status and a parent. It never records text. Calls you do not wrap produce no event.
- The SDK `Experiment` needs four things from an app: its wording, a function that builds a request, a function that calls the model, and a workflow function.
- An app is ready for that when its model calls go through one function that the caller can replace.
- Prompt scope runs one model call with inputs you supply. The app function does not run.

**Limit.** The model here is a stand-in function, so this comparison proves that the edit reached the call and changed its request. It says nothing about the quality of a real model's answer.

## Next

- Next: [Retrieval: find a note, then answer from it](example-python-rag.md)
- Back to the start: [Plain Python, end to end](example-python.md)

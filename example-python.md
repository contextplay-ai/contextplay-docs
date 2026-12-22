# Plain Python, end to end

**Intermediate** · 60 minutes · Python 3.13 through uv, Rust for the planner in part 6 · offline

A museum runs a small visitor guide. It answers questions such as "When does Orbit open?" from a catalog of synthetic facts. The guide starts as one model call and grows into a team of two agents with tools. At each size, how do you see what the app does, and how do you try new wording on one call without rewriting the app?

This page uses plain Python functions and no framework. Every model on this page is a stand-in: a plain function that returns the same text for the same request. Nothing leaves your machine.

## What you will do

- Read five complete apps, from one model call to two agents with tools, line by line.
- Add observation to each one and read every event it reports, such as `tool   visitor_desk/lookup     complete  visitor_desk`.
- Compare one edit on each app and see **Today: Orbit opens at 10:30 in Hall B.** beside **Visitor information: Orbit opens at 10:30 in Hall B.**
- Change how a retrieved note is used and see **Orbit opens at 10:30 in Hall B. Last entry to Orbit is at 16:00.**
- Count tool runs and see `lookup ran: 0` in prompt scope and `lookup ran: 2` in workflow scope.
- Replay a registered chain through the planner and see **HANDLE GENTLY | Glass Laboratory Jars**.

## Before you begin

You need the tools, the examples and the planner from [Set up once](setup.md). Work in the `contextplay-examples` directory. If you are new to the words baseline, candidate, arm and scope, read [Your first replay](first-replay.md) first.

Create the environment for the plain Python examples. If you made `.venv-python` on the first replay page, skip the first two lines.

```sh
uv venv --python 3.13 .venv-python
uv pip install --python .venv-python/bin/python -r python/standalone/requirements.txt contextplay==0.1.0
.venv-python/bin/python -c 'from importlib.metadata import version; print("sdk", version("contextplay"))'
```

```text
sdk 0.1.0
```

![Terminal showing this command and its output](screenshots/term-c1ee39684beb.png)

Make a folder for the files you write on this page. The examples repository stays as it is.

```sh
mkdir -p my-app
ls -d my-app
```

```text
my-app
```

![Terminal showing this command and its output](screenshots/term-cf87e15b49dc.png)

Every part of this page prints two kinds of tables: observation events and comparison reports. Put the printing code in one helper so the examples stay short.

Save this as `my-app/show.py`.

```python
"""Print observation events and comparison reports as short tables."""


def events(items):
    """One line per observation event, in the order the events were reported."""
    names = {event["invocation_id"]: event["path"][-1] for event in items}
    print(f"{'#':<3}{'kind':<7}{'path':<24}{'status':<10}parent")
    for number, event in enumerate(items, 1):
        parent = names.get(event.get("parent_id"), "-")
        print(f"{number:<3}{event['kind']:<7}{'/'.join(event['path']):<24}{event['status']:<10}{parent}")


def report(arms):
    """One line per arm: scope, arm name, the model calls it made, and its result."""
    for name, arm in arms.items():
        steps = ", ".join(call["step"] for call in arm["calls"])
        print(f"{arm['scope']:<10}{name:<11}{steps:<18}{arm['result']}")
```

The helper has no ContextPlay logic. `events` prints four fields of each event. `report` prints one line for each arm of a comparison. You meet both outputs in part 1.

### How each part is organized

Each of the five parts follows the same four moves.

| Move | What you do |
| --- | --- |
| Read | Read the full source of the app, block by block |
| Observe | See the exact lines that add observation, and what each one does |
| Run | Run the app and read the events one by one |
| Compare | Try one edit with the SDK `Experiment` class and read the report |

Three of the apps are files in the examples repository: `python/prompt.py`, `python/tools.py` and `python/team.py`. You write the other two yourself.

| Part | App | Source |
| --- | --- | --- |
| 1 | Simple prompt: one model call | `python/prompt.py` |
| 2 | Retrieval: find a note, then answer from it | `my-app/rag.py`, written here |
| 3 | One agent with one tool | `python/tools.py` |
| 4 | One agent with two tools | `my-app/multi_tools.py`, written here |
| 5 | Two agents with tools | `python/team.py` |
| 6 | A registered chain, replayed through the planner | `python/standalone/chain.py` |

## 1. Simple prompt: one model call

The smallest app makes one model call. A visitor fact goes in. An answer with a fixed opening comes out.

### Read the prompt app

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

Read it in this order.

1. `Inputs` lists what one run needs: an `observer`, an `invoke` function and a `fact`. It is a type description. It runs no code.
2. `run` is the app. It makes one model call by calling `lesson.invoke("answer", lesson.fact)`. The first argument is the name of the step. The second is the text the step receives.
3. `invoke` is the model call. The app does not create it. The caller passes it in. This matters later: whoever calls `run` decides how the model call is made.
4. `main` builds the three inputs and calls `run`. Its `invoke` is a stand-in model. For the step `answer` it puts `Visitor information: ` in front of the text.
5. The last two `logging.info` lines print the answer and the kinds of the observed events.

### See the lines that observe the prompt app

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
| 4 | Creates the observer and gives it that destination. The destination is called a sink. Any object with an `offer` method works. |
| 5 | Groups every event inside the block under one run ID |

The `with` block on line 2 is the hook for plain Python. It does not change what the wrapped code returns. If the wrapped code raises an error, the event is still reported, with the status `error`.

### Run the prompt app and read its event

Run the file as it is.

```sh
.venv-python/bin/python python/prompt.py
```

```text
Visitor information: Orbit opens at 10:30 in Hall B.
ContextPlay events: model
```

![Terminal showing this command and its output](screenshots/term-ba4e8a3a1a02.png)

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

![Terminal showing this command and its output](screenshots/term-1f1fc09caa21.png)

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
| `boundary` | `framework_hook` | Where the event was taken. Every event on this page has this value, from `observed` blocks and from the launcher in part 6. |
| `fidelity` | `metadata` | The event holds labels and timing only |
| `path` | `answer` | The third label, after the names of any enclosing blocks |
| `status` | `complete` | The wrapped code returned without an error |
| `duration_ms` | `0` | How long the block took, in milliseconds. The stand-in model is instant. |

Look for what is missing. The event has no instruction, no fact and no answer. Observation is a record of metadata about a call. It tells you that a model call named `answer` ran. It does not hold what the call received, so it cannot run the call again. Replay needs approved inputs, which you supply in the next step.

### Compare one edit on the prompt app

Now try new wording. An edit is one change to the context of one call. This edit sets the `prefix` of the step `answer` to `Today: `.

```sh
.venv-python/bin/python my-app/try_prompt.py prompt
```

```text
prompt    baseline   answer            Visitor information: Orbit opens at 10:30 in Hall B.
prompt    candidate  answer            Today: Orbit opens at 10:30 in Hall B.
observation events: 0
```

![Terminal showing this command and its output](screenshots/term-4bf2474f6f3e.png)

What this shows: each line is one arm, a complete run. The columns are the scope, the arm, the model calls the arm made and its result.

- The baseline arm used `RELEASE` as it is and returned **Visitor information: Orbit opens at 10:30 in Hall B.**
- The candidate arm used `RELEASE` with the edit applied and returned **Today: Orbit opens at 10:30 in Hall B.**
- `observation events: 0` is the proof that `prompt.run` did not run. In prompt scope the `Experiment` calls `render` and `infer` for the one step you named. The app function is skipped.

The input came from you, in `snapshot={"step": "answer", "inputs": FACT}`. That is the approved input for this replay.

This app has one step, so workflow scope adds little. Part 2 uses it.

## 2. Retrieval: find a note, then answer from it

Many apps look something up before they call the model, then give the model what they found. This pattern is called retrieval-augmented generation, or RAG. The retrieved text is context: the model receives it alongside the instruction.

No file in the examples repository does this, so you write one. It keeps three synthetic notes in memory and picks one with a keyword match. There is no database, no network and no embedding model.

### Read the retrieval app

Save this as `my-app/rag.py`.

```python
"""Answer a visitor question from a small set of museum notes. Offline, synthetic data."""

NOTES = [
    "Orbit opens at 10:30 in Hall B. Last entry to Orbit is at 16:00.",
    "Tickets cost 12 credits. Members enter free.",
    "The cafe on Level 2 closes at 17:00.",
]
PROMPTS = {"answer": {"instruction": "Reply with the first sentence of the note."}}


def retrieve(question):
    """Keyword retriever: return the note that shares the most words with the question."""
    asked = set(question.lower().strip("?").split())
    return max(NOTES, key=lambda note: len(asked & set(note.lower().replace(".", "").split())))


def build_request(step, prompt, inputs):
    """Everything the model receives: the instruction, the retrieved note and the question."""
    return {"instruction": prompt["instruction"], "note": inputs["note"], "question": inputs["question"]}


def model(step, request):
    """Stand-in model. It follows two instructions and always answers the same way."""
    if "first sentence" in request["instruction"]:
        return request["note"].split(". ")[0] + "."
    return request["note"]


def call(step, inputs):
    """Make one model call with the instruction this app ships."""
    return model(step, build_request(step, PROMPTS[step], inputs))


def run(question, call=call):
    """Retrieve one note, then answer from it."""
    note = retrieve(question)
    return call("answer", {"question": question, "note": note})


if __name__ == "__main__":
    print(run("When does Orbit open?"))
```

Read it in this order.

1. `NOTES` is the document set: three short synthetic notes.
2. `PROMPTS` holds the wording the app ships. There is one step, `answer`, with one field, `instruction`.
3. `retrieve` is the retriever. It splits the question into lowercase words, counts how many of them appear in each note, and returns the note with the most matches. The same question always returns the same note.
4. `build_request` builds the request: everything the model receives. It has three parts: the `instruction`, the retrieved `note` and the `question`.
5. `model` is the stand-in model. If the instruction contains `first sentence`, it returns the first sentence of the note. Otherwise it returns the whole note. A real model would read the instruction. This one checks for two words.
6. `call` makes one model call with the shipped instruction.
7. `run` is the app: retrieve, then call the model with the question and the note. It takes `call` as a parameter with a default. That one parameter lets a test or an `Experiment` supply a different model call without changing the function.

Run it.

```sh
.venv-python/bin/python my-app/rag.py
```

```text
Orbit opens at 10:30 in Hall B.
```

![Terminal showing this command and its output](screenshots/term-2375ccd84e54.png)

The retriever chose the first note, because it is the only one that contains the word `orbit`. The model returned its first sentence.

### See the lines that observe the retrieval app

Here is the same app with observation added. Each added or changed line ends with a comment.

Save this as `my-app/rag_observed.py`.

```python
"""Answer a visitor question from a small set of museum notes. Offline, synthetic data."""

from types import SimpleNamespace  # added

from contextplay.integrations import Observer  # added

NOTES = [
    "Orbit opens at 10:30 in Hall B. Last entry to Orbit is at 16:00.",
    "Tickets cost 12 credits. Members enter free.",
    "The cafe on Level 2 closes at 17:00.",
]
PROMPTS = {"answer": {"instruction": "Reply with the first sentence of the note."}}


def retrieve(question):
    """Keyword retriever: return the note that shares the most words with the question."""
    asked = set(question.lower().strip("?").split())
    return max(NOTES, key=lambda note: len(asked & set(note.lower().replace(".", "").split())))


def build_request(step, prompt, inputs):
    """Everything the model receives: the instruction, the retrieved note and the question."""
    return {"instruction": prompt["instruction"], "note": inputs["note"], "question": inputs["question"]}


def model(step, request):
    """Stand-in model. It follows two instructions and always answers the same way."""
    if "first sentence" in request["instruction"]:
        return request["note"].split(". ")[0] + "."
    return request["note"]


def call(step, inputs):
    """Make one model call with the instruction this app ships."""
    return model(step, build_request(step, PROMPTS[step], inputs))


def run(question, observer, call=call):  # changed: takes an observer
    """Retrieve one note, then answer from it."""
    with observer.observed("python", "read", "retrieve"):  # added
        note = retrieve(question)
    with observer.observed("python", "model", "answer"):  # added
        return call("answer", {"question": question, "note": note})


if __name__ == "__main__":
    events = []  # added
    observer = Observer(SimpleNamespace(offer=lambda event: events.append(event) or True))  # added
    with observer.run():  # added
        print(run("When does Orbit open?", observer))
    print("ContextPlay events:", ", ".join(event["kind"] for event in events))  # added
```

| Added line | What it does |
| --- | --- |
| The two imports | Bring in `Observer` and `SimpleNamespace`, a standard library class used to make a small object |
| `def run(question, observer, call=call)` | The app receives the observer from its caller |
| `observer.observed("python", "read", "retrieve")` | Wraps the retrieval. The kind `read` marks a lookup of stored data. |
| `observer.observed("python", "model", "answer")` | Wraps the model call |
| `events = []` and `observer = Observer(...)` | Create a list and an observer that appends each event to it |
| `with observer.run():` | Groups the events of this run under one run ID |
| The last `print` | Prints the kinds of the events |

Nothing else changed. `retrieve`, `build_request`, `model` and `call` are the same as before.

### Run the retrieval app and read its events

```sh
.venv-python/bin/python my-app/rag_observed.py
```

```text
Orbit opens at 10:30 in Hall B.
ContextPlay events: read, model
```

![Terminal showing this command and its output](screenshots/term-33ba7a810281.png)

The answer is the same as before. For the event details, save a driver file like the one in part 1.

Save this as `my-app/try_rag.py`.

```python
"""Observe my-app/rag_observed.py, then compare one edit to its answer instruction."""

import json
import sys
from types import SimpleNamespace

from contextplay import Edit, Experiment
from contextplay.integrations import Observer

import rag_observed as rag
import show

QUESTION = sys.argv[2] if len(sys.argv) > 2 else "When does Orbit open?"
EVENTS = []
observer = Observer(SimpleNamespace(offer=lambda event: EVENTS.append(event) or True))


def workflow(entry, invoke):
    """Run the real app function. Only its model call is swapped for invoke."""
    return rag.run(entry, observer, call=invoke)


lab = Experiment(rag.PROMPTS, rag.build_request, rag.model, workflow)
edit = Edit("answer", "instruction", "Reply with the whole note.")
mode = sys.argv[1]

if mode == "observe":
    with observer.run():
        print(rag.run(QUESTION, observer))
    show.events(EVENTS)
elif mode == "prompt":
    inputs = {"question": QUESTION, "note": rag.NOTES[0]}
    arms = lab.run("prompt", edit, snapshot={"step": "answer", "inputs": inputs}, compare=True)
    show.report(arms)
    print("observation events:", len(EVENTS))
    print(json.dumps(arms["candidate"]["calls"][0]["request"], indent=2))
else:
    arms = lab.run("workflow", edit, entry=QUESTION, compare=True)
    show.report(arms)
    print("observation events:", len(EVENTS))
```

The `Experiment` line shows how little glue this app needs. The app's own `PROMPTS`, `build_request` and `model` are passed in directly. `workflow` calls the app's own `run` and hands it `invoke` as the model call.

```sh
.venv-python/bin/python my-app/try_rag.py observe
```

```text
Orbit opens at 10:30 in Hall B.
#  kind   path                    status    parent
1  read   retrieve                complete  -
2  model  answer                  complete  -
```

![Terminal showing this command and its output](screenshots/term-93337a950442.png)

What this shows: two events, in the order the two blocks finished.

| Event | Meaning |
| --- | --- |
| 1 `read retrieve` | The retrieval ran and returned without an error |
| 2 `model answer` | The model call ran and returned without an error |

The `parent` column shows `-` for both, because neither block is inside another. Neither event holds the question or the note.

### Compare one edit on the retrieval app

The shipped instruction is `Reply with the first sentence of the note.` The edit changes it to `Reply with the whole note.` The retrieved note stays the same. Only the way the model is told to use it changes.

Start with prompt scope: the model call alone.

```sh
.venv-python/bin/python my-app/try_rag.py prompt
```

```text
prompt    baseline   answer            Orbit opens at 10:30 in Hall B.
prompt    candidate  answer            Orbit opens at 10:30 in Hall B. Last entry to Orbit is at 16:00.
observation events: 0
{
  "instruction": "Reply with the whole note.",
  "note": "Orbit opens at 10:30 in Hall B. Last entry to Orbit is at 16:00.",
  "question": "When does Orbit open?"
}
```

![Terminal showing this command and its output](screenshots/term-a3bef463e6bf.png)

What this shows:

- The baseline answer is the first sentence. The candidate answer is **Orbit opens at 10:30 in Hall B. Last entry to Orbit is at 16:00.**
- The JSON block is the request the candidate arm sent to the model. The `note` field is the retrieved text. It sits in the request beside the instruction. This is what "the retrieved text is context" means.
- `observation events: 0` shows that `rag.run` did not run, so the retriever did not run. In prompt scope you supply the note yourself, in `inputs`.

Now workflow scope: the whole app, from the question.

```sh
.venv-python/bin/python my-app/try_rag.py workflow
```

```text
workflow  baseline   answer            Orbit opens at 10:30 in Hall B.
workflow  candidate  answer            Orbit opens at 10:30 in Hall B. Last entry to Orbit is at 16:00.
observation events: 4
```

![Terminal showing this command and its output](screenshots/term-a68c46ca5b1d.png)

What this shows: the same two answers. This time each arm ran `rag.run`, so the retriever ran once in each arm. The four events are one `read` and one `model` for each of the two arms.

| Scope | You supply | Retriever runs | Model calls in each arm |
| --- | --- | --- | --- |
| Prompt | The question and the note | No | `answer` |
| Workflow | The question | Yes, once in each arm | `answer` |

Workflow scope lets the retriever choose the note. Ask about tickets and the same edit applies to a different note.

```sh
.venv-python/bin/python my-app/try_rag.py workflow "How much are tickets?"
```

```text
workflow  baseline   answer            Tickets cost 12 credits.
workflow  candidate  answer            Tickets cost 12 credits. Members enter free.
observation events: 4
```

![Terminal showing this command and its output](screenshots/term-a52025522e77.png)

## 3. One agent with one tool

An agent is a part of an app that decides what to do and may use tools. A tool is a function the agent calls to read or change something outside the model. Here the visitor desk agent has one tool, a catalog lookup.

### Read the single-tool app

This is the full source of `python/tools.py`. The imports and the last three lines are the same as in part 1.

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

Read it in this order.

1. `Inputs` now has an `exhibit` name in place of the fact, and a `lookup` function. The app no longer receives the fact. It has to fetch it.
2. `run` is the agent. It calls the tool, `lesson.lookup(lesson.exhibit)`, and keeps what the tool returns in `found`.
3. `run` then makes one model call, `lesson.invoke("answer", found)`. The tool result is the input of the model call. A tool result is context too.
4. In `main`, `lookup` is the tool. It returns the fact for `Orbit` and raises an error for any other name.
5. `invoke` is the same stand-in model as in part 1.

### See the lines that observe the single-tool app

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

The observer is created in `main` with the same lines as in part 1.

Notice what is not wrapped. The model call on the last line has no `observed` block of its own. It runs inside the agent block, and no separate `model` event is reported for it. Observation reports what you wrap and nothing else.

### Run the single-tool app and read its events

```sh
.venv-python/bin/python python/tools.py
```

```text
Visitor information: Orbit opens at 10:30 in Hall B.
ContextPlay events: tool, agent
```

![Terminal showing this command and its output](screenshots/term-63eea2655e2b.png)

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

This is the driver from part 1 with one addition. The `lookup` tool here appends to `LOOKUPS` each time it runs, so the last line can print how many times the tool ran.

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

![Terminal showing this command and its output](screenshots/term-a7b8eaaa269c.png)

What this shows:

| Event | Meaning |
| --- | --- |
| 1 `tool visitor_desk/lookup` | The tool `lookup` ran inside the agent `visitor_desk` and returned without an error. The `parent` column names the agent. |
| 2 `agent visitor_desk` | The agent block finished without an error |

The tool event comes first because an event is reported when its block ends, and the inner block ends first.

This is everything observation records about a tool call: that a tool with this name ran, inside which agent, and whether it finished. It does not record the argument `Orbit` or the returned fact.

### Compare one edit on the single-tool app

The edit is the same as in part 1: the `prefix` of `answer` becomes `Today: `. Run it in prompt scope.

```sh
.venv-python/bin/python my-app/try_tools.py prompt
```

```text
prompt    baseline   answer            Visitor information: Orbit opens at 10:30 in Hall B.
prompt    candidate  answer            Today: Orbit opens at 10:30 in Hall B.
observation events: 0 | lookup ran: 0
```

![Terminal showing this command and its output](screenshots/term-92bf3707b536.png)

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

![Terminal showing this command and its output](screenshots/term-806bc3c4aaf8.png)

What this shows: the same two answers, and `lookup ran: 2`. In workflow scope the whole `run` function executes once in each arm, so the tool ran again in each arm: once for the baseline and once for the candidate. The four events are one `tool` and one `agent` for each arm.

So the plain answer to "do tools run again in a workflow-scope replay?" is yes, with the SDK `Experiment`. It replaces the model calls and nothing else. Every tool your `workflow` function calls runs for real, once in each arm. That is harmless for a read from an in-memory catalog. It matters for a tool that sends, pays or writes. Part 5 shows that case.

## 4. One agent with two tools

A larger agent has several tools and chooses between them. In this app a first model call makes a plan: which tools to use. The agent runs those tools and a second model call writes the answer. The second tool uses the result of the first, so the tools form a chain.

### Read the two-tool app

Save this as `my-app/multi_tools.py`.

```python
"""A visitor desk agent that picks between two tools. Offline, synthetic data."""

HOURS = {"Orbit": "Orbit opens at 10:30 in Hall B."}
ROUTES = {"Hall B": "Hall B is on Level 1, past the cafe."}
PROMPTS = {
    "plan": {"instruction": "Name the tools to use: hours, route or both."},
    "answer": {"instruction": "Visitor information:"},
}


def find_hours(exhibit):
    """Tool 1: read the opening time of an exhibit."""
    return HOURS[exhibit]


def find_route(hall):
    """Tool 2: read the directions to a hall."""
    return ROUTES[hall]


def build_request(step, prompt, text):
    """Everything one model call receives: its instruction and its input text."""
    return {"instruction": prompt["instruction"], "text": text}


def model(step, request):
    """Stand-in model. The same request always returns the same text."""
    if step == "plan":
        return "hours,route" if "get there" in request["text"] else "hours"
    return f"{request['instruction']} {request['text']}"


def call(step, text):
    """Make one model call with the instruction this app ships."""
    return model(step, build_request(step, PROMPTS[step], text))


def run(question, call=call):
    """The agent: ask the model for a plan, run the chosen tools, then answer."""
    plan = call("plan", question)
    exhibit = next(name for name in HOURS if name in question)
    facts = [find_hours(exhibit)]
    if "route" in plan:
        hall = facts[0].split(" in ")[1].rstrip(".")
        facts.append(find_route(hall))
    return call("answer", " ".join(facts))


if __name__ == "__main__":
    print(run("When does Orbit open and how do I get there?"))
```

Read it in this order.

1. `HOURS` and `ROUTES` are the two synthetic data sets, one for each tool.
2. `PROMPTS` now has two steps, `plan` and `answer`, because the app makes two model calls.
3. `find_hours` and `find_route` are the tools. Each reads one value.
4. `build_request` and `call` work as in part 2.
5. `model` is the stand-in model. For the step `plan` it returns `hours,route` when the question contains `get there`, and `hours` otherwise. For the step `answer` it puts the instruction in front of the text.
6. `run` is the agent. It asks the model for a plan. It always runs `find_hours`. It runs `find_route` only when the plan includes `route`.
7. The line `hall = facts[0].split(" in ")[1].rstrip(".")` is the chain. It takes `Hall B` out of the first tool's result and passes it to the second tool.
8. The last line of `run` joins the tool results and passes them to the `answer` call.

```sh
.venv-python/bin/python my-app/multi_tools.py
```

```text
Visitor information: Orbit opens at 10:30 in Hall B. Hall B is on Level 1, past the cafe.
```

![Terminal showing this command and its output](screenshots/term-1fb662507f57.png)

### See the lines that observe the two-tool app

Save this as `my-app/multi_tools_observed.py`.

```python
"""A visitor desk agent that picks between two tools. Offline, synthetic data."""

from types import SimpleNamespace  # added

from contextplay.integrations import Observer  # added

HOURS = {"Orbit": "Orbit opens at 10:30 in Hall B."}
ROUTES = {"Hall B": "Hall B is on Level 1, past the cafe."}
PROMPTS = {
    "plan": {"instruction": "Name the tools to use: hours, route or both."},
    "answer": {"instruction": "Visitor information:"},
}
TOOL_RUNS = []  # added: counts tool runs for this page


def find_hours(exhibit):
    """Tool 1: read the opening time of an exhibit."""
    TOOL_RUNS.append("find_hours")  # added
    return HOURS[exhibit]


def find_route(hall):
    """Tool 2: read the directions to a hall."""
    TOOL_RUNS.append("find_route")  # added
    return ROUTES[hall]


def build_request(step, prompt, text):
    """Everything one model call receives: its instruction and its input text."""
    return {"instruction": prompt["instruction"], "text": text}


def model(step, request):
    """Stand-in model. The same request always returns the same text."""
    if step == "plan":
        return "hours,route" if "get there" in request["text"] else "hours"
    return f"{request['instruction']} {request['text']}"


def call(step, text):
    """Make one model call with the instruction this app ships."""
    return model(step, build_request(step, PROMPTS[step], text))


def run(question, observer, call=call):  # changed: takes an observer
    """The agent: ask the model for a plan, run the chosen tools, then answer."""
    with observer.observed("python", "agent", "desk"):  # added
        with observer.observed("python", "model", "plan"):  # added
            plan = call("plan", question)
        exhibit = next(name for name in HOURS if name in question)
        with observer.observed("python", "tool", "find_hours"):  # added
            facts = [find_hours(exhibit)]
        if "route" in plan:
            hall = facts[0].split(" in ")[1].rstrip(".")
            with observer.observed("python", "tool", "find_route"):  # added
                facts.append(find_route(hall))
        with observer.observed("python", "model", "answer"):  # added
            return call("answer", " ".join(facts))


if __name__ == "__main__":
    events = []  # added
    observer = Observer(SimpleNamespace(offer=lambda event: events.append(event) or True))  # added
    with observer.run():  # added
        print(run("When does Orbit open and how do I get there?", observer))
    print("ContextPlay events:", ", ".join(event["kind"] for event in events))  # added
```

| Added line | What it does |
| --- | --- |
| `observed("python", "agent", "desk")` | Wraps the whole agent. Every block inside it gets `desk` as its parent. |
| `observed("python", "model", "plan")` | Wraps the first model call |
| `observed("python", "tool", "find_hours")` | Wraps the first tool call |
| `observed("python", "tool", "find_route")` | Wraps the second tool call. It sits inside the `if`, so it reports an event only when the tool runs. |
| `observed("python", "model", "answer")` | Wraps the second model call |
| `TOOL_RUNS` and the two `append` lines | Not observation. They count tool runs so this page can show them. |
| The lines under `if __name__` | Create the observer, as in part 2 |

This time every call is wrapped, both model calls and both tools. Compare that with part 3, where the model call was left unwrapped.

### Run the two-tool app and read its events

```sh
.venv-python/bin/python my-app/multi_tools_observed.py
```

```text
Visitor information: Orbit opens at 10:30 in Hall B. Hall B is on Level 1, past the cafe.
ContextPlay events: model, tool, tool, model, agent
```

![Terminal showing this command and its output](screenshots/term-d691bd63bc36.png)

Save this as `my-app/try_multi_tools.py`.

```python
"""Observe my-app/multi_tools_observed.py, then compare one edit to its answer step."""

import sys
from types import SimpleNamespace

from contextplay import Edit, Experiment
from contextplay.integrations import Observer

import multi_tools_observed as app
import show

QUESTION = sys.argv[2] if len(sys.argv) > 2 else "When does Orbit open and how do I get there?"
FACTS = "Orbit opens at 10:30 in Hall B. Hall B is on Level 1, past the cafe."
EVENTS = []
observer = Observer(SimpleNamespace(offer=lambda event: EVENTS.append(event) or True))


def workflow(entry, invoke):
    """Run the real agent function. Only its model calls are swapped for invoke."""
    return app.run(entry, observer, call=invoke)


lab = Experiment(app.PROMPTS, app.build_request, app.model, workflow)
edit = Edit("answer", "instruction", "Today:")
mode = sys.argv[1]

if mode == "observe":
    with observer.run():
        print(app.run(QUESTION, observer))
    show.events(EVENTS)
elif mode == "prompt":
    show.report(lab.run("prompt", edit, snapshot={"step": "answer", "inputs": FACTS}, compare=True))
else:
    show.report(lab.run("workflow", edit, entry=QUESTION, compare=True))
print("observation events:", len(EVENTS), "| tool runs:", ", ".join(app.TOOL_RUNS) or "none")
```

```sh
.venv-python/bin/python my-app/try_multi_tools.py observe
```

```text
Visitor information: Orbit opens at 10:30 in Hall B. Hall B is on Level 1, past the cafe.
#  kind   path                    status    parent
1  model  desk/plan               complete  desk
2  tool   desk/find_hours         complete  desk
3  tool   desk/find_route         complete  desk
4  model  desk/answer             complete  desk
5  agent  desk                    complete  -
observation events: 5 | tool runs: find_hours, find_route
```

![Terminal showing this command and its output](screenshots/term-ae08a05688d7.png)

What this shows:

| Event | Meaning |
| --- | --- |
| 1 `model desk/plan` | The planning model call ran inside the agent `desk` |
| 2 `tool desk/find_hours` | The first tool ran |
| 3 `tool desk/find_route` | The second tool ran, because the plan included `route` |
| 4 `model desk/answer` | The answering model call ran |
| 5 `agent desk` | The agent block finished. It is last because it is the outer block. |

The events show the order of calls and which agent owned each one. They show that two tools ran. They do not show the plan text, the hall name or the answer.

Ask a question that needs one tool only. The observation changes with the agent's choice.

```sh
.venv-python/bin/python my-app/try_multi_tools.py observe "When does Orbit open?"
```

```text
Visitor information: Orbit opens at 10:30 in Hall B.
#  kind   path                    status    parent
1  model  desk/plan               complete  desk
2  tool   desk/find_hours         complete  desk
3  model  desk/answer             complete  desk
4  agent  desk                    complete  -
observation events: 4 | tool runs: find_hours
```

![Terminal showing this command and its output](screenshots/term-03fee6f72c98.png)

There is no `find_route` event. The plan was `hours`, so the agent skipped the second tool.

### Compare one edit on the two-tool app

The edit changes the `instruction` of the `answer` step from `Visitor information:` to `Today:`. The `plan` step is left alone.

```sh
.venv-python/bin/python my-app/try_multi_tools.py prompt
```

```text
prompt    baseline   answer            Visitor information: Orbit opens at 10:30 in Hall B. Hall B is on Level 1, past the cafe.
prompt    candidate  answer            Today: Orbit opens at 10:30 in Hall B. Hall B is on Level 1, past the cafe.
observation events: 0 | tool runs: none
```

![Terminal showing this command and its output](screenshots/term-50fc0b6449c7.png)

What this shows: only the `answer` call ran in each arm. No tool ran and no plan was made. The input was the joined tool results, which the driver supplies as `FACTS`.

```sh
.venv-python/bin/python my-app/try_multi_tools.py workflow
```

```text
workflow  baseline   plan, answer      Visitor information: Orbit opens at 10:30 in Hall B. Hall B is on Level 1, past the cafe.
workflow  candidate  plan, answer      Today: Orbit opens at 10:30 in Hall B. Hall B is on Level 1, past the cafe.
observation events: 10 | tool runs: find_hours, find_route, find_hours, find_route
```

![Terminal showing this command and its output](screenshots/term-3d2f50e4cc85.png)

What this shows:

- The steps column now reads `plan, answer`. Each arm made both model calls.
- The edit named `answer`, so the `plan` call used the shipped instruction in both arms.
- `tool runs` lists four runs: both tools in the baseline arm, then both tools in the candidate arm. The tools ran again in every arm.
- The ten events are five for each arm, the same five as in the observe run.

| Scope | Model calls in each arm | Tool runs in each arm |
| --- | --- | --- |
| Prompt | `answer` | None |
| Workflow | `plan`, `answer` | `find_hours`, `find_route` |

## 5. Two agents with tools

The largest app splits the work between two agents. A researcher reads the catalog. A writer turns what the researcher found into an answer. The answer is then staged in an outbox. Passing the researcher's result to the writer is a handoff.

### Read the team app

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

Read it in this order.

1. `Inputs` gains `stage`, a second tool. In `main`, `stage` appends a finished answer to the list `staged`. Nothing is sent anywhere.
2. `research` is the first agent. It calls the `lookup` tool, then makes a model call for the step `research` with what the tool returned.
3. `run` calls `research` and keeps its return value in `evidence`. This is the handoff: the writer receives `evidence` and nothing else from the researcher.
4. The writer is the second agent. It makes a model call for the step `answer` with the evidence.
5. `run` ends by calling `lesson.stage(answer)`, which stores the answer in the outbox.
6. The app now makes two model calls, `research` and `answer`, and two tool calls, `lookup` and `stage`. Only the researcher can reach the catalog.

### See the lines that observe the team app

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

### Run the team app and read its events

```sh
.venv-python/bin/python python/team.py
```

```text
Visitor information: Orbit opens at 10:30 in Hall B.
ContextPlay events: tool, agent, agent
```

![Terminal showing this command and its output](screenshots/term-249b991788d5.png)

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

![Terminal showing this command and its output](screenshots/term-b33b8167edbb.png)

What this shows:

| Event | Meaning |
| --- | --- |
| 1 `tool researcher/lookup` | The catalog lookup ran inside the researcher. Its parent is `researcher`, not `writer`. |
| 2 `agent researcher` | The researcher finished |
| 3 `agent writer` | The writer ran after the researcher and finished |

The path column answers a question that matters in a team: which agent used which tool. Here only the researcher touched the catalog.

The last line says `staged: 1`, yet there is no `stage` event. The tool ran and observation did not report it, because it is not wrapped. An empty spot in the events does not prove that nothing ran there.

### Compare one edit on the team app

The edit targets the writer: the `prefix` of `answer` becomes `Today: `.

```sh
.venv-python/bin/python my-app/try_team.py prompt
```

```text
prompt    baseline   answer            Visitor information: Orbit opens at 10:30 in Hall B.
prompt    candidate  answer            Today: Orbit opens at 10:30 in Hall B.
observation events: 0 | lookup ran: 0 | staged: 0
```

![Terminal showing this command and its output](screenshots/term-42785b033de0.png)

What this shows: the writer's model call ran alone in each arm. The researcher did not run, the catalog was not read and nothing was staged. The input stands in for the handoff. You supplied the evidence the researcher would have passed on.

```sh
.venv-python/bin/python my-app/try_team.py workflow
```

```text
workflow  baseline   research, answer  Visitor information: Orbit opens at 10:30 in Hall B.
workflow  candidate  research, answer  Today: Orbit opens at 10:30 in Hall B.
observation events: 6 | lookup ran: 2 | staged: 2
```

![Terminal showing this command and its output](screenshots/term-6ba3e5f4aac0.png)

What this shows:

- Each arm made both model calls, `research` then `answer`. The writer received its input through the real handoff.
- `lookup ran: 2`: the catalog was read once in each arm.
- `staged: 2`: an answer was staged once in each arm. The baseline answer and the candidate answer are both in the outbox now.

That last point is the one to remember. A workflow-scope comparison runs your whole workflow function twice. Tools with side effects run twice too. Here the outbox is a list in memory. With a real mail or payment tool, pass a harmless replacement into `workflow`, the same way this driver passes its own `lookup` and `stage`.

## 6. Replay a registered chain through the planner

Parts 1 to 5 used the SDK `Experiment` class from your own driver files. The examples repository also has a ready launcher, `scripts/replay.py`, that replays one specific kind of app without any driver code: a chain of two model calls, registered in a YAML file. The launcher asks the planner before it runs anything. The planner is a separate program that checks whether a replay is allowed and how many model calls it may make.

Point this terminal at the planner you installed in [Set up once](setup.md).

```sh
export CONTEXTPLAY_PLANNER_EXECUTABLE="$HOME/.contextplay-plan/bin/contextplay-plan"
test -x "$CONTEXTPLAY_PLANNER_EXECUTABLE" && echo "planner ready"
```

```text
planner ready
```

![Terminal showing this command and its output](screenshots/term-3cf55c279220.png)

### Read the chain app

The files in `python/standalone/` tell a different story: a parcel desk that prints handling labels. They do not import ContextPlay at all. This is the full source of `python/standalone/chain.py`.

```python
"""Normalize the contents and then format a shipping label."""

import logging


def extract(entry: str) -> str:
    """Normalize the parcel contents."""
    return entry.strip().title()


def write(text: str, instruction: str = "FRAGILE") -> str:
    """Format a label with its handling instruction."""
    return f"{instruction} | {text}"


def run(entry: str = "  glass laboratory jars  ") -> str:
    """Pass the normalized contents into the label step."""
    return write(extract(entry))


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    logging.info("%s", run())
```

1. `extract` is the first stand-in model call. It trims the spaces and capitalizes each word.
2. `write` is the second. It puts an instruction in front of the text. The instruction has a default value, `FRAGILE`. That default is the context you will edit.
3. `run` is the chain. The output of `extract` is the input of `write`.

```sh
.venv-python/bin/python python/standalone/chain.py
```

```text
FRAGILE | Glass Laboratory Jars
```

![Terminal showing this command and its output](screenshots/term-f51328868295.png)

### Observe the chain without editing it

Parts 1 to 5 added `with` lines to the app. When you cannot or do not want to edit a file, the launcher `scripts/observe.py` observes it from outside. It runs the script once and reports an event each time a function you name is entered.

Run it first with its default settings.

```sh
.venv-python/bin/python scripts/observe.py python python/standalone/chain.py
```

```text
FRAGILE | Glass Laboratory Jars
ContextPlay python · complete · task=1 · dropped=0 · run <run id>
```

![Terminal showing this command and its output](screenshots/term-9436b0f4cd4c.png)

The second line is the summary. `task=1` means one event of kind `task`: the script itself started. Plain Python has no standard model function to watch, so by default the launcher knows nothing more.

To tell it which functions matter, pass a YAML file. This is `python/standalone/observe.yaml`.

```yaml
python:
  script:
    model: model
    extract: model
    write: model
    lookup: tool
    researcher: agent
    writer: agent
```

Each line maps a function name in the script to an event kind. `extract: model` reads as: count each entry into the function `extract` as a `model` event.

```sh
.venv-python/bin/python scripts/observe.py --config python/standalone/observe.yaml python python/standalone/chain.py
```

```text
FRAGILE | Glass Laboratory Jars
ContextPlay python · complete · model=2 · dropped=0 · run <run id>
```

![Terminal showing this command and its output](screenshots/term-a13e329f4c84.png)

| Part of the summary | Meaning |
| --- | --- |
| `python` | The profile you chose on the command line |
| `complete` | The script ran to its end |
| `model=2` | Two `model` events: one entry into `extract` and one into `write` |
| `dropped=0` | No event was discarded. The launcher keeps at most 128. |
| `run <run id>` | The ID of this run. It changes every time. |

The same YAML file covers the other three scripts in the folder. They are the parcel desk versions of parts 1, 3 and 5.

```sh
.venv-python/bin/python scripts/observe.py --config python/standalone/observe.yaml python python/standalone/prompt.py
.venv-python/bin/python scripts/observe.py --config python/standalone/observe.yaml python python/standalone/tools.py
.venv-python/bin/python scripts/observe.py --config python/standalone/observe.yaml python python/standalone/team.py
```

```text
FRAGILE | Glass jars
ContextPlay python · complete · model=1 · dropped=0 · run <run id>
P-104 | ROUTE TO Dock 7
ContextPlay python · complete · model=1, tool=1 · dropped=0 · run <run id>
P-104 | DISPATCH TO Dock 7
ContextPlay python · complete · agent=2, model=1, tool=1 · dropped=0 · run <run id>
```

![Terminal showing this command and its output](screenshots/term-1c0c83d29009.png)

| Script | What it does | Events |
| --- | --- | --- |
| `prompt.py` | One function named `model` formats a label | One model |
| `tools.py` | `lookup` reads a destination, then `model` formats a routing label | One model, one tool |
| `team.py` | `researcher` calls `lookup`, then `writer` calls `model` | Two agents, one model, one tool |

This kind of observation records less than the `with` blocks: a kind and a count, with no names and no parent. Its status is `attempted`, because it sees a function start and not finish. As always, observation alone does not make replay possible. Only `chain.py` can be replayed, because only `chain.py` is registered.

### Read the registration

The launcher refuses to replay a script unless a reviewed file beside it says how. This is `python/standalone/replay.yaml`, without its comments.

```yaml
format: two-call-v1
framework: python
script: chain.py
sha256: b5a8313ef76c961c468536cd403a5280a55fc45c67829feee330740b6adc10c7
packages: {}
binding: python/writer
root: run
first: extract
writer: write
policy: offline-no-tools
base: FRAGILE
draft: HANDLE GENTLY
entry: '  glass laboratory jars  '
text: Glass Laboratory Jars
input_pattern: ' *[a-zA-Z]+(?: [a-zA-Z]+)* *'
text_pattern: '[a-zA-Z]+(?: [a-zA-Z]+)*'
ttl_seconds: 3600
timeout_seconds: 45
max_inferences: 4
```

A file like this is a profile: the approved description of one app for replay.

| Field | Meaning |
| --- | --- |
| `script`, `sha256` | The file to run and the digest of its exact bytes. If the file changes, the launcher refuses. |
| `packages` | Package versions the script needs. Plain Python needs none. |
| `root`, `first`, `writer` | The three functions: the chain, its first call and the call you may edit |
| `binding` | The name of the editable call in reports |
| `policy` | `offline-no-tools`: the replay may not open network connections or start programs |
| `base`, `draft` | The instruction the app ships and the edit to try |
| `entry`, `text` | The approved inputs: `entry` for the whole chain, `text` for the writer alone |
| `input_pattern`, `text_pattern` | The shape any other input must match |
| `ttl_seconds` | How long a saved input stays valid |
| `timeout_seconds` | The time limit for one arm |
| `max_inferences` | The budget: the most model calls one replay may make, both arms together |

### Replay the writer alone

```sh
.venv-python/bin/python scripts/replay.py python prompt --compare | grep -E '"(scope|budget|result|inferences|target)"|"writer"'
```

```text
  "scope": "prompt",
  "budget": 2,
      "result": "FRAGILE | Glass Laboratory Jars",
        "writer"
      "inferences": 1,
      "target": "visited",
      "result": "HANDLE GENTLY | Glass Laboratory Jars",
        "writer"
      "inferences": 1,
      "target": "visited",
```

![Terminal showing this command and its output](screenshots/term-258fb94f72fd.png)

The command reads as: replay the `python` profile in `prompt` scope, and `--compare` adds the baseline arm. The `grep` keeps the lines that matter. Run the command without it to see the whole JSON report.

| Line | Meaning |
| --- | --- |
| `"scope": "prompt"` | Only the writer ran |
| `"budget": 2` | The planner allowed two model calls: one for each arm |
| First `result` | The baseline arm: **FRAGILE \| Glass Laboratory Jars** |
| Second `result` | The candidate arm: **HANDLE GENTLY \| Glass Laboratory Jars** |
| `"writer"` | The arm's trace: the calls it made. Here, the writer only. |
| `"inferences": 1` | The arm made one model call |
| `"target": "visited"` | The arm reached the edited call |

`chain.py` was not edited. The launcher ran each arm in a fresh process and passed `HANDLE GENTLY` as the `instruction` argument of `write`.

### Replay the whole chain

```sh
.venv-python/bin/python scripts/replay.py python workflow --compare | grep -E '"(scope|budget|result|inferences)"|"(root|extract|writer)"'
```

```text
  "scope": "workflow",
  "budget": 4,
      "result": "FRAGILE | Glass Laboratory Jars",
        "root",
        "extract",
        "writer"
      "inferences": 2,
      "result": "HANDLE GENTLY | Glass Laboratory Jars",
        "root",
        "extract",
        "writer"
      "inferences": 2,
```

![Terminal showing this command and its output](screenshots/term-10514327991c.png)

What this shows: each arm started at `run`, which the trace calls `root`, then ran `extract`, then the writer. `root` is the chain function, not a model call, so each arm counts two inferences. Two arms of two calls use the whole budget of four.

Each report also carries digests. A digest is a fingerprint of a value. Compare the writer's request across the two scopes.

```sh
.venv-python/bin/python scripts/replay.py python prompt --compare | grep writer_request_sha256
.venv-python/bin/python scripts/replay.py python workflow --compare | grep writer_request_sha256
```

```text
      "writer_request_sha256": "e190e10eaf3293e7d5ad9b39ffe716fc289348e7c59e4c3102a0ed312701ba99",
      "writer_request_sha256": "3e1841c1f0b4832248100d57b44be9a32184c2e86e3d442360ff00c458c35092",
      "writer_request_sha256": "e190e10eaf3293e7d5ad9b39ffe716fc289348e7c59e4c3102a0ed312701ba99",
      "writer_request_sha256": "3e1841c1f0b4832248100d57b44be9a32184c2e86e3d442360ff00c458c35092",
```

![Terminal showing this command and its output](screenshots/term-d4271340b0fe.png)

Lines 1 and 3 are the baseline arms. Lines 2 and 4 are the candidate arms. Each pair is equal, so the writer received the same request whether it ran alone or inside the chain.

### Save the handoff and replay from it

The text that `extract` passes to the writer is the handoff. The launcher can save it during a workflow run. A later prompt-scope replay then starts from that saved input.

```sh
rm -f handoff.json run.json
.venv-python/bin/python scripts/replay.py python workflow --save handoff.json > run.json
grep -E '"(format|entry|text|instruction)"' handoff.json
```

```text
  "format": "writer-input-v1",
  "entry": "  glass laboratory jars  ",
    "text": "Glass Laboratory Jars",
    "instruction": "FRAGILE"
```

![Terminal showing this command and its output](screenshots/term-d83f245e61dc.png)

`handoff.json` is the saved input. It holds the entry of the chain and the request the writer would receive with the shipped instruction. The report in `run.json` holds a receipt: the digest of the saved file. Replay from the saved input by passing both.

```sh
receipt=$(.venv-python/bin/python -c 'import json; print(json.load(open("run.json"))["saved_sha256"])')
.venv-python/bin/python scripts/replay.py python prompt --saved handoff.json --sha256 "$receipt" --compare | grep '"result"'
```

```text
      "result": "FRAGILE | Glass Laboratory Jars",
      "result": "HANDLE GENTLY | Glass Laboratory Jars",
```

![Terminal showing this command and its output](screenshots/term-d1843833e1fc.png)

Now change the saved file and try again.

```sh
.venv-python/bin/python -c 'import pathlib; p = pathlib.Path("handoff.json"); p.write_text(p.read_text().replace("Jars", "Jugs"))'
.venv-python/bin/python scripts/replay.py python prompt --saved handoff.json --sha256 "$receipt" --compare
rm -f handoff.json run.json
```

```text
Experiment refused. Check the pinned script, dependencies, planner, inputs and budget.
```

![Terminal showing this command and its output](screenshots/term-14ba193f8a53.png)

The file no longer matches its receipt, so the launcher refuses before any model call. The last line of the block deletes both files.

## Try it yourself

Try your own wording on the registered chain. `--edit` replaces the draft and `--input` replaces the writer's text.

```sh
.venv-python/bin/python scripts/replay.py python prompt --input 'Ceramic Cups' --edit 'KEEP UPRIGHT' | grep '"result"'
```

```text
      "result": "KEEP UPRIGHT | Ceramic Cups",
```

![Terminal showing this command and its output](screenshots/term-8b3c9be55bf4.png)

There is one result because `--compare` was left off. The report has only the candidate arm.

Run the repository's instrumented chain. `python/chain.py` is `python/prompt.py` with a second wrapped model call, `research`, in front of `answer`.

```sh
.venv-python/bin/python python/chain.py
```

```text
Visitor information: Orbit opens at 10:30 in Hall B.
ContextPlay events: model, model
```

![Terminal showing this command and its output](screenshots/term-38eefebcd40f.png)

Two wrapped model calls report two `model` events.

Give prompt scope an input that does not fit. The driver for part 2 always supplies the Orbit note in prompt scope, whatever the question is.

```sh
.venv-python/bin/python my-app/try_rag.py prompt "How much are tickets?" | head -n 2
```

```text
prompt    baseline   answer            Orbit opens at 10:30 in Hall B.
prompt    candidate  answer            Orbit opens at 10:30 in Hall B. Last entry to Orbit is at 16:00.
```

![Terminal showing this command and its output](screenshots/term-0b6ab8f88952.png)

The question is about tickets and the answer is about Orbit. Prompt scope does not check that your input is the one the app would have produced. It runs the call with what you supply. Workflow scope, as you saw in part 2, lets the retriever choose and answers about tickets.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `A virtual environment already exists` from `uv venv` | You created the environment on an earlier page | Skip the first two lines of the environment block |
| `ModuleNotFoundError: No module named 'contextplay'` | The command used `python3` or another environment | Use `.venv-python/bin/python` exactly as written |
| `ModuleNotFoundError: No module named 'show'` | `my-app/show.py` is missing, or a driver file was saved outside `my-app` | Save every file under `my-app/` with the name the page gives |
| `IndexError: list index out of range` from a `try_` file | The word after the file name is missing | Add `observe`, `prompt` or `workflow` |
| `Experiment refused.` on every `scripts/replay.py` command | `CONTEXTPLAY_PLANNER_EXECUTABLE` is not set in this terminal | Run the `export` line at the start of part 6 again |
| `Experiment refused.` after `--input` | The input does not match the pattern in `replay.yaml`, for example it contains digits | Use letters and single spaces |
| `Experiment refused.` with `--saved` | The saved file no longer matches its receipt | Save a new handoff and use its new receipt |
| `Experiment refused.` with `--save` | The file named after `--save` already exists | Delete it or choose a new name |
| `ContextPlay python · complete · no matching entries` | The script has no function named in the YAML file | Add your function names to a copy of `observe.yaml` |

`Experiment refused.` is one message for many causes. The launcher does not say which check failed. More cases are in [Troubleshooting](troubleshooting.md).

## What you learned

- In plain Python the observation hook is a `with observer.observed(framework, kind, name):` block around a call.
- An event records a kind, a path of names, a status and a parent. It never records text. Calls you do not wrap produce no event.
- The SDK `Experiment` needs four things from an app: its wording, a function that builds a request, a function that calls the model, and a workflow function.
- An app is ready for that when its model calls go through one function that the caller can replace.
- Retrieved text and tool results are context. They arrive in the request beside the instruction.
- Prompt scope runs one model call with inputs you supply. Retrievers, tools and other steps do not run.
- Workflow scope runs the whole workflow function once in each arm. Retrievers and tools run again each time.
- The launcher `scripts/replay.py` replays a registered two-call chain after the planner approves the budget.

**Limit.** Every model here is a stand-in function, so these comparisons prove that an edit reached a call and changed its request. They say nothing about the quality of a real model's answer. The SDK `Experiment` does not isolate tools: in workflow scope they run for real. The launcher replays one shape of app only, a registered chain of two synchronous functions. It separates arms into processes. It is not an operating system sandbox, so run it on reviewed, offline scripts.

The terms on this page are defined in the [glossary](glossary.md). Other frameworks are listed in the [examples index](examples-index.md).

## Next

- [Examples index](examples-index.md)
- [Create a workspace and replay from the command line](cli-workspace.md)
- [Tour the Studio click by click](studio.md)
- [All pages](README.md)

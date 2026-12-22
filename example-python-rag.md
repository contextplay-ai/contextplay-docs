# Plain Python: retrieval

**Do** · Intermediate · 15 minutes · Python 3.13 through uv · offline

A visitor asks "When does Orbit open?" This time the guide looks up a note first, then answers from it. What does the model receive, and what happens when you change how it uses the note?

The notes are synthetic and live in memory. There is no database, no network, no server and no model key. The model is a stand-in function.

## What you will do

- Write `my-app/rag.py`, a retriever and one model call.
- Add observation and read a `read` event beside a `model` event.
- Compare one edit in prompt scope and in workflow scope, and see **Orbit opens at 10:30 in Hall B. Last entry to Orbit is at 16:00.**

## Before you begin

Finish [Before you begin](example-python.md#before-you-begin) on the Plain Python page. This page reuses the driver pattern from the [simple prompt page](example-python-simple-prompt.md).

## The app

Many apps look something up before they call the model, then give the model what they found. This pattern is called retrieval-augmented generation, or [RAG](glossary.md#framework-words): retrieve text that matches the question, then give it to the model as context. The retrieved text is context: the model receives it alongside the instruction.

No file in the examples repository does this, so you write one. It keeps three synthetic notes in memory and picks one with a keyword match. There is no database, no network and no embedding model.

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

## Step by step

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

The retriever chose the first note, because it is the only one that contains the word `orbit`. The model returned its first sentence.

## Where ContextPlay comes in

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

## Run it

```sh
.venv-python/bin/python my-app/rag_observed.py
```

```text
Orbit opens at 10:30 in Hall B.
ContextPlay events: read, model
```

The answer is the same as before. For the event details, save a driver file like the one on the [simple prompt page](example-python-simple-prompt.md#run-it).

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

What this shows: two events, in the order the two blocks finished.

| Event | Meaning |
| --- | --- |
| 1 `read retrieve` | The retrieval ran and returned without an error |
| 2 `model answer` | The model call ran and returned without an error |

The `parent` column shows `-` for both, because neither block is inside another. Neither event holds the question or the note.

## Try one edit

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

### Give prompt scope an input that does not fit

The driver on this page always supplies the Orbit note in prompt scope, whatever the question is.

```sh
.venv-python/bin/python my-app/try_rag.py prompt "How much are tickets?" | head -n 2
```

```text
prompt    baseline   answer            Orbit opens at 10:30 in Hall B.
prompt    candidate  answer            Orbit opens at 10:30 in Hall B. Last entry to Orbit is at 16:00.
```

The question is about tickets and the answer is about Orbit. Prompt scope does not check that your input is the one the app would have produced. It runs the call with what you supply. Workflow scope, as you saw above, lets the retriever choose and answers about tickets.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `ModuleNotFoundError: No module named 'contextplay'` | The command used `python3` or another environment | Use `.venv-python/bin/python` exactly as written |
| `ModuleNotFoundError: No module named 'show'` | `my-app/show.py` is missing, or a driver file was saved outside `my-app` | Save every file under `my-app/` with the name the page gives |
| `IndexError: list index out of range` from a `try_` file | The word after the file name is missing | Add `observe`, `prompt` or `workflow` |

The setup rows are on the [Plain Python page](example-python.md#if-something-went-wrong). More cases are in [Troubleshooting](troubleshooting.md).

## What you learned

- The kind `read` marks a lookup of stored data. Wrap the retriever and it reports its own event.
- Retrieved text and tool results are context. They arrive in the request beside the instruction.
- Prompt scope runs one model call with inputs you supply. Retrievers, tools and other steps do not run.
- Workflow scope runs the whole workflow function once in each arm. Retrievers and tools run again each time.

**Limit.** The model here is a stand-in function, so these comparisons prove that the edit reached the call and changed its request. They say nothing about the quality of a real model's answer.

## Next

- Previous: [Simple prompt: one model call](example-python-simple-prompt.md)
- Next: [One agent with one tool](example-python-one-tool.md)
- Back to the start: [Plain Python, end to end](example-python.md)

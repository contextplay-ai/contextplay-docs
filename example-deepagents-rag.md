# Deep Agents example 2: RAG, answer from retrieved text

**Do** · Beginner · 20 minutes · Python 3.13 through uv · offline

Someone asks the agent "When is low tide at North Pier?" It searches three field notes, finds `tide-notes` and answers `Low tide is at 06:40.` The team wants the answer to quote the note and name it. Can you change how the agent uses the note without changing which note it finds?

This page uses three synthetic notes held in memory and runs offline. There is no vector database, no embedding model, no server and no model key.

## What you will do

- Write a deep agent that retrieves one note with a tool, then answers from it.
- Report which note was read, and in what version, with `approved_read`.
- Read the events and see the read happen inside the tool.
- Compare an edit and see **tide-notes says: "North Pier low tide is at 06:40."** beside the original.

## Before you begin

Do the one-time setup in [Before you begin](example-deepagents.md#before-you-begin) on the Deep Agents page. You need `my-app/watch.py` and `my-app/standin.py`. Finish [1. Simple prompt](example-deepagents-simple-prompt.md) first: this page reuses its hook and its seam.

## The app

[RAG](glossary.md#framework-words) stands for retrieval-augmented generation. The program first retrieves text that matches the question, then gives that text to the model as context. The repository has no Deep Agents RAG file, so you write one.

In a deep agent, retrieval is something the agent does, so it is a tool. This page uses a retrieval tool for two reasons. The tool is your code, so you can call `approved_read` inside it at the moment the read succeeds. And the tool result is a message the model receives, so the retrieved text is visibly context. The built-in file tools belong to the library, and this page did not test a variant that keeps documents in the virtual file system.

The retriever is a keyword match over three synthetic notes held in memory.

Save this as `my-app/rag_agent.py`.

```python
"""RAG: retrieve one field note by keyword, then answer from the retrieved text."""

import re

from deepagents import create_deep_agent
from langchain_core.tools import tool

from standin import ScriptedModel

NOTES = {
    "tide-notes": "North Pier low tide is at 06:40.",
    "gate-rules": "The survey gate opens only at low tide.",
    "wind-notes": "Wind at North Pier is 12 knots.",
}


def words(text: str) -> set[str]:
    """Lower-case words of a text, without punctuation."""
    return set(re.findall(r"[a-z0-9:]+", text.lower()))


def retrieve(query: str) -> tuple[str, str]:
    """Return the name and text of the note that shares the most words with the query."""
    name = max(NOTES, key=lambda name: len(words(query) & words(NOTES[name])))
    return name, NOTES[name]


@tool
def search_notes(query: str) -> str:
    """Find the field note that best matches a question."""
    name, text = retrieve(query)
    return f"[{name}] {text}"


def decide(request: str, results: list[str]):
    """Search once with the user's question, then answer."""
    return None if results else ("search_notes", {"query": request})


def answer(notes: str) -> str:
    """The stand-in's answer: the time found in the retrieved note."""
    return "Low tide is at " + re.search(r"\d\d:\d\d", notes).group() + "."


def run(question: str = "When is low tide at North Pier?", answer=answer) -> str:
    """Ask the agent a question that needs the field notes."""
    agent = create_deep_agent(
        model=ScriptedModel(decide=decide, answer=answer),
        tools=[search_notes],
        system_prompt="Answer from the field notes.",
    )
    result = agent.invoke({"messages": [("user", question)]})
    return result["messages"][-1].text


if __name__ == "__main__":
    print(run(), flush=True)
```

## Step by step

1. `NOTES` is the document set: three short notes, each with a name.
2. `words` splits a text into lower-case words.
3. `retrieve` scores each note by how many words it shares with the query and returns the best one. That is the whole retriever.
4. `@tool` turns `search_notes` into a tool. Its docstring is the description a real model would read. It returns the note's name in brackets, then its text.
5. `decide` is the stand-in's rule. With no tool result yet, ask for `search_notes` with the user's question. With a result, answer.
6. `answer` is the stand-in's final text. It finds the time in the retrieved note.
7. `run` builds the agent with the tool and asks the question.

## Where ContextPlay comes in

Save this as `my-app/rag_observed.py`. It imports the unchanged parts from `rag_agent.py` and repeats only the two blocks that change. Added lines are marked `# added`.

```python
"""rag_agent.py with ContextPlay observation added."""

from deepagents import create_deep_agent
from langchain_core.tools import tool

from contextplay import digest
from contextplay.integrations.deepagents import approved_read
from contextplay.integrations.langchain import CaptureMiddleware

from rag_agent import answer, decide, retrieve
from standin import ScriptedModel
from watch import observer, show


@tool
def search_notes(query: str) -> str:
    """Find the field note that best matches a question."""
    name, text = retrieve(query)
    approved_read(observer, name, digest(text), "memory")  # added
    return f"[{name}] {text}"


def run(question: str = "When is low tide at North Pier?", answer=answer) -> str:
    """Ask the agent a question that needs the field notes."""
    agent = create_deep_agent(
        model=ScriptedModel(decide=decide, answer=answer),
        tools=[search_notes],
        system_prompt="Answer from the field notes.",
        middleware=[CaptureMiddleware(observer, name="guide", framework="deepagents")],  # added
    )
    with observer.run():  # added
        result = agent.invoke({"messages": [("user", question)]})
    return result["messages"][-1].text


if __name__ == "__main__":
    print(run())
    show()  # added
```

| Line | What it does |
| --- | --- |
| `approved_read(observer, name, digest(text), "memory")` | Reports one `read` event when a note is retrieved. It names the note and gives a digest of its text as the version. |
| `middleware=[CaptureMiddleware(...)]` | Reports the agent's model and tool calls under the name `guide`. |
| `with observer.run():` | Groups the events into one run. |
| `show()` | Prints them. |

The `answer=answer` parameter of `run` is the seam from [example 1](example-deepagents-simple-prompt.md#where-contextplay-comes-in). [Try one edit](#try-one-edit) uses it.

How `approved_read` works. This is the whole function in `contextplay/integrations/deepagents.py`.

```python
def approved_read(observer: Observer, source: str, version: str, kind: str) -> None:
    """Record an explicitly approved file or memory version without capturing content."""
    if kind not in {"file", "memory"} or not label(source) or not label(version):
        raise ValueError("approved read requires a safe identity, version and supported kind")
    span = observer.new("read", kind)
    observer.emit(span, "deepagents", "framework_hook", "complete", source=source, native_event_id=version)
```

- `kind` must be `file` or `memory`. Anything else raises `ValueError`.
- `source` and `version` must be labels: short identifiers made of letters, digits and the characters `._:/@-`. Free text is rejected.
- The event stores `source` in its `source` field and `version` in its `native_event_id` field.
- The text that was read is never passed in. You pass a version. `digest(text)` changes when the text changes and does not reveal it.

Nothing calls `approved_read` for you. You place it where your code reads the source.

## Run it

### Run the app as it is

```sh
.venv-deepagents/bin/python my-app/rag_agent.py
```

```text
Low tide is at 06:40.
```

The question shares six words with `tide-notes`, four with `wind-notes` and three with `gate-rules`. So the retriever returns `tide-notes`, and the answer comes from it.

### Run the observed copy

```sh
.venv-deepagents/bin/python my-app/rag_observed.py
```

```text
Low tide is at 06:40.
model complete guide
read  complete search_notes > memory  source=tide-notes
tool  complete search_notes
model complete guide
```

| Order | Event | Why it appears here |
| ---: | --- | --- |
| 1 | `model … guide` | The first model call finishes. It asked for `search_notes`. |
| 2 | `read … search_notes > memory` | Inside the tool, `approved_read` emits at once. The path shows it happened inside `search_notes`. The source is `tide-notes`. |
| 3 | `tool … search_notes` | The tool returns, so its event comes after the read it contains. |
| 4 | `model … guide` | The second model call finishes with the answer. |

Observation tells you that retrieval ran, which note was read and in what version. It does not hold the note's text or the question.

## Try one edit

The call to edit is the second model call, the one that answers from the retrieved note. Its instruction says how to use that note. Save this as `my-app/rag_experiment.py`.

```python
"""Compare one edit to the instruction that tells the model how to use retrieved text."""

import re

from contextplay import Edit, Experiment

from rag_observed import run
from watch import count, report

RELEASE = {"answer": {"instruction": "Answer from the notes in one short sentence."}}
EDIT = Edit("answer", "instruction", "Quote the note and name its source.")
QUESTION = "When is low tide at North Pier?"
RETRIEVED = "[tide-notes] North Pier low tide is at 06:40."


def render(step, recipe, inputs):
    """Put the instruction, the question and the retrieved text into one request."""
    return {
        "system": recipe["instruction"],
        "user": f'Question: {inputs["question"]}\nNotes: {inputs["notes"]}',
    }


def infer(step, request):
    """Offline stand-in for a model. It understands two instructions."""
    source, text = re.search(r"Notes: \[(.+?)\] (.+)", request["user"]).groups()
    if "Quote the note" in request["system"]:
        return f'{source} says: "{text}"'
    return "Low tide is at " + re.search(r"\d\d:\d\d", text).group() + "."


def workflow(entry, invoke):
    """Run the real agent. The answering call goes through invoke with the retrieved text."""
    return run(entry, answer=lambda notes: invoke("answer", {"question": entry, "notes": notes}))


if __name__ == "__main__":
    experiment = Experiment(RELEASE, render, infer, workflow)
    saved = {"step": "answer", "inputs": {"question": QUESTION, "notes": RETRIEVED}}
    arms = experiment.run("prompt", EDIT, snapshot=saved, compare=True)
    report("prompt", arms)
    print("retrievals after prompt scope:", count("read"))
    arms = experiment.run("workflow", EDIT, entry=QUESTION, compare=True)
    report("workflow", arms)
    print("retrievals after workflow scope:", count("read"))
    request = arms["candidate"]["calls"][0]["request"]
    print("candidate system:", request["system"])
    print("candidate user:", request["user"].replace("\n", " | "))
```

1. `RELEASE` has one step, `answer`. Its instruction asks for one short sentence.
2. `EDIT` replaces that instruction with `Quote the note and name its source.`
3. `render` builds the request. The `user` part contains the question and the retrieved note. This is where retrieved text becomes context.
4. `infer` is the stand-in model. It reads the note out of the request. Under the baseline instruction it returns the time in a sentence. Under the candidate instruction it quotes the note and names its source.
5. `workflow` runs the real agent. The seam here passes a dictionary to `invoke`: the question and the retrieved note.
6. `RETRIEVED` is the saved input for prompt scope: the note text you approved for replay.

```sh
.venv-deepagents/bin/python my-app/rag_experiment.py
```

```text
prompt   baseline  ['answer'] visited=True -> Low tide is at 06:40.
prompt   candidate ['answer'] visited=True -> tide-notes says: "North Pier low tide is at 06:40."
retrievals after prompt scope: 0
workflow baseline  ['answer'] visited=True -> Low tide is at 06:40.
workflow candidate ['answer'] visited=True -> tide-notes says: "North Pier low tide is at 06:40."
retrievals after workflow scope: 2
candidate system: Quote the note and name its source.
candidate user: Question: When is low tide at North Pier? | Notes: [tide-notes] North Pier low tide is at 06:40.
```

What this shows:

- The same retrieved note produces two different answers. The edit changed how the note is used, not which note was found.
- In prompt scope the retriever did not run: `retrievals after prompt scope: 0`. The note came from `RETRIEVED`.
- In workflow scope the retriever ran once per arm: `retrievals after workflow scope: 2`. Each arm asked the question, searched and answered.
- The last two lines print the candidate's request. The `user` part holds the retrieved note. The model receives it as context, next to the instruction. The `|` marks a line break.
- Both scopes give the same pair of answers, because the workflow retrieved the same note you saved.

**Limit.** The stand-in's first call, the one that asks for `search_notes`, follows `decide` and does not go through `invoke`. `Experiment` does not record it and cannot edit it.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `ModuleNotFoundError: No module named 'watch'` or `'standin'` | A helper file is missing from `my-app` | Save both files from [Save two helper files](example-deepagents.md#save-two-helper-files) |
| `ValueError: approved read requires a safe identity, version and supported kind` | The `kind` is not `file` or `memory`, or the source or version is free text | Pass a label as the source, `digest(text)` as the version and `"memory"` as the kind |
| Candidate equals baseline and `visited=False` | The answering call did not go through `invoke` | Pass `answer=` into `run`, as `workflow` does above |

The full table is on the [Deep Agents page](example-deepagents.md#if-something-went-wrong). More help is in [troubleshooting](troubleshooting.md).

## What you learned

- In a deep agent, retrieval is a tool, and the tool result is context for the next model call.
- `approved_read` reports which source your code read and a digest of its version. It never receives the text.
- An inner event appears before the outer event that contains it: the `read` comes before its `tool`.
- Prompt scope ran the answering call from a saved note, with no retrieval. Workflow scope retrieved again in each arm.

## Next

- Previous: [1. Simple prompt](example-deepagents-simple-prompt.md)
- Next: [3. Single agent with a single tool](example-deepagents-one-tool.md)
- All five workflows: [Deep Agents in five examples](example-deepagents.md)

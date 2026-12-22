# LangChain RAG: answer from retrieved notes

**Do** · Beginner · 20 minutes · Python 3.13 through uv · offline

A crew member asks: "When does the North Pier gate open?" The app finds two notes that match and answers from the first one. The team wants both notes quoted. Can you change how the model uses the notes and keep the retriever as it is?

This page shows you how. Everything runs on your machine with four synthetic notes and an offline stand-in model. No server, no model key and no network call is needed.

## What you will do

- Write a LangChain app that retrieves two notes by keyword and answers from them.
- Record the retrieval and the model call as two events, **read** and **model**.
- Compare one edit to how the notes are used, and see that retrieved text arrives inside the request as context.

## Before you begin

Finish [Before you begin](example-langchain.md#before-you-begin) on the LangChain index page once, and read [1. Simple prompt](example-langchain-simple-prompt.md) first. This page reuses its hook and its comparison.

## The app

[RAG](glossary.md#framework-words) stands for retrieval-augmented generation. The app first retrieves text that matches the question, then gives that text to the model with the question. The retrieved text is context: the model receives it and answers from it.

This example keeps four synthetic notes in a list and retrieves by counting shared words. There is no vector database, no embedding model and no network call. The repository has no RAG file, so you write this one.

Save this as `my-app/rag.py`.

```python
"""Example 2: retrieve notes with a keyword search, then answer from them."""

import re

from kit import StandInModel, rule
from langchain_core.prompts import ChatPromptTemplate
from langsmith import tracing_context

NOTES = [
    "North Pier low tide is at 06:40.",
    "The North Pier survey gate opens 20 minutes after low tide.",
    "South Quay low tide is at 07:15.",
    "The harbour office closes at 17:00.",
]
INSTRUCTION = "Answer the question from the notes. Notes to quote: first. Start every answer with: From the notes"
QUESTION = "When does the North Pier gate open?"


def words(text: str) -> set[str]:
    """Split text into lower-case words."""
    return set(re.findall(r"[a-z]+", text.lower()))


def retrieve(question: str, limit: int = 2) -> list[str]:
    """Keyword retriever: return the notes that share the most words with the question."""
    ranked = sorted(NOTES, key=lambda note: len(words(question) & words(note)), reverse=True)
    return ranked[:limit]


def user_message(notes: list[str], question: str) -> str:
    """Put the retrieved notes and the question into one message."""
    return "Notes:\n" + "\n".join(f"- {note}" for note in notes) + f"\nQuestion: {question}"


def brain(request: list[dict]) -> dict:
    """Stand-in for the model: quote the first note or all notes, as the instruction says."""
    notes = [line[2:] for line in request[-1]["content"].splitlines() if line.startswith("- ")]
    quoted = notes[:1] if rule(request, "Notes to quote") == "first" else notes
    return {"content": f"{rule(request, 'Start every answer with')}: {' '.join(quoted)}"}


def run(question: str = QUESTION) -> str:
    """Retrieve, build the prompt, call the model once."""
    notes = retrieve(question)
    model = StandInModel(responses=[], brain=brain)
    prompt = ChatPromptTemplate.from_messages([("system", INSTRUCTION), ("user", "{message}")])
    return (prompt | model).invoke({"message": user_message(notes, question)}).text


if __name__ == "__main__":
    with tracing_context(enabled=False):
        print("retrieved:", retrieve(QUESTION))
        print(run())
```

## Step by step

1. `NOTES` is the document set: four short sentences.
2. `INSTRUCTION` has two rules. `Notes to quote: first` tells the stand-in how to use the retrieved notes. `Start every answer with: From the notes` sets the opening.
3. `words` splits a text into lower-case words.
4. `retrieve` is the retriever. It ranks the notes by how many words each shares with the question and returns the top two. It is ordinary Python, not a model call.
5. `user_message` writes the retrieved notes as a bulleted list, followed by the question. This is how the retrieved text enters the model's context.
6. `brain` reads the notes back out of the user message. If the instruction says `first`, it quotes the first note. Otherwise it quotes all of them.
7. `run` retrieves, builds the prompt and calls the model once through the same pipe as the [simple prompt app](example-langchain-simple-prompt.md#step-by-step).

## Where ContextPlay comes in

Save this as `my-app/rag_observed.py`.

```python
"""Example 2 with observation: one event for the retrieval, one for the model call."""

from kit import StandInModel, observer, print_events                      # changed
from langchain.agents import create_agent                                 # added
from langsmith import tracing_context
from rag import INSTRUCTION, QUESTION, brain, retrieve, user_message

from contextplay.integrations.langchain import CaptureMiddleware          # added


def run(question: str = QUESTION) -> str:
    """Retrieve, then call the model once through an agent that has no tools."""
    model = StandInModel(responses=[], brain=brain)
    agent = create_agent(                                                 # added
        model=model,
        system_prompt=INSTRUCTION,
        middleware=[CaptureMiddleware(observer, name="answer")],
    )
    with observer.run():                                                  # added
        with observer.observed("langchain", "read", "notes"):             # added
            notes = retrieve(question)
        result = agent.invoke({"messages": [("user", user_message(notes, question))]})
    return result["messages"][-1].text


if __name__ == "__main__":
    with tracing_context(enabled=False):
        print(run())
    print_events()                                                        # added
```

The marked lines match the [simple prompt app](example-langchain-simple-prompt.md#where-contextplay-comes-in), with one new line.

| Marked line | What it does |
| --- | --- |
| `from kit import ... observer, print_events` | Brings in the observer and the event printer from `kit.py`. |
| `from langchain.agents import create_agent` | The agent builder. |
| `from contextplay.integrations.langchain import CaptureMiddleware` | The hook. This is the only ContextPlay import. |
| `agent = create_agent(...)` | The model call, through an agent with the hook named `answer`. |
| `with observer.run():` | One run identifier for the retrieval and the model call. |
| `with observer.observed("langchain", "read", "notes"):` | Records the retrieval. `CaptureMiddleware` sees model and tool calls only, and the retriever is neither. `observer.observed(framework, kind, name)` records one event around any block of code. `read` is the kind for fetching data. |
| `print_events()` | Prints what the sink received. |

`read` is a [kind](glossary.md#observation-and-the-example-runner): the label on an event that says what sort of call it was.

## Run it

Run the app as you wrote it.

```sh
.venv-langchain/bin/python my-app/rag.py
```

```text
retrieved: ['The North Pier survey gate opens 20 minutes after low tide.', 'North Pier low tide is at 06:40.']
From the notes: The North Pier survey gate opens 20 minutes after low tide.
```

The first line shows what the retriever returned for the question `When does the North Pier gate open?`. The gate note shares four words with the question and the tide note shares two, so they rank first and second. The second line is the answer: the opening words, then the first note only.

Now run the observed version.

```sh
.venv-langchain/bin/python my-app/rag_observed.py
```

```text
From the notes: The North Pier survey gate opens 20 minutes after low tide.
event 1: read  path=['notes'] status=complete parent=none messages_digest=no
event 2: model path=['answer'] status=complete parent=none messages_digest=yes
```

| Event | Meaning |
| --- | --- |
| `event 1: read path=['notes']` | The retrieval ran and ended without an error. The event has no digest and does not say which notes came back. |
| `event 2: model path=['answer']` | The model call. Its digest covers the instruction and the user message, which includes the retrieved notes. |

## Try one edit

The edit changes one rule in the instruction, from `Notes to quote: first` to `Notes to quote: all`. The retriever and the notes stay the same. Save this as `my-app/rag_compare.py`.

```python
"""Example 2 with a comparison: edit how the model uses the retrieved notes."""

from typing import Any

from kit import StandInModel, events, observer, print_arms
from langchain.agents import create_agent
from langsmith import tracing_context
from rag import INSTRUCTION, QUESTION, brain, retrieve, user_message

from contextplay import Edit, Experiment
from contextplay.integrations.langchain import CaptureMiddleware

RELEASE = {"answer": {"instruction": INSTRUCTION}}
EDIT = Edit(
    "answer",
    "instruction",
    "Answer the question from the notes. Notes to quote: all. Start every answer with: From the notes",
)


def render(step: str, recipe: dict[str, Any], inputs: list[dict]) -> list[dict]:
    """Build the request: the instruction first, then the message that holds the notes."""
    return [{"role": "system", "content": recipe["instruction"]}, *inputs]


def infer(step: str, request: list[dict]) -> dict:
    """Send one request to the model. Here the model is the stand-in brain."""
    return brain(request)


def workflow(entry: str, invoke: Any) -> str:
    """The app from rag_observed.py. Retrieval is unchanged. The model call goes through invoke."""
    model = StandInModel(responses=[], brain=lambda messages: invoke("answer", messages))
    agent = create_agent(model=model, middleware=[CaptureMiddleware(observer, name="answer")])
    with observer.run():
        with observer.observed("langchain", "read", "notes"):
            notes = retrieve(entry)
        result = agent.invoke({"messages": [("user", user_message(notes, entry))]})
    return result["messages"][-1].text


if __name__ == "__main__":
    experiment = Experiment(RELEASE, render, infer, workflow)
    with tracing_context(enabled=False):
        full = experiment.run("workflow", EDIT, entry=QUESTION, compare=True)
        print_arms("workflow", full)
        print("events after workflow scope:", ", ".join(event["kind"] for event in events))

        # The saved input: the message, with its retrieved notes, from the baseline arm.
        saved = {"step": "answer", "inputs": full["baseline"]["calls"][0]["inputs"]}
        single = experiment.run("prompt", EDIT, snapshot=saved, compare=True)
        print_arms("prompt", single)
        print("events after prompt scope:", len(events))

    for message in full["candidate"]["calls"][0]["request"]:
        print(f"candidate request, {message['role']}: {message['content']!r}")
```

1. `RELEASE` and `EDIT` name one step, `answer`, and its `instruction` field.
2. `render` and `infer` are the same as in the [simple prompt comparison](example-langchain-simple-prompt.md#try-one-edit).
3. `workflow` is `rag_observed.py` with the model routed through `invoke`. The retrieval lines are untouched: retrieval is part of your app, so workflow scope runs it.
4. Workflow scope runs first this time. The saved input for prompt scope is then taken from it: `full["baseline"]["calls"][0]["inputs"]` is the message, with its retrieved notes, that the model call received in the baseline arm.
5. The last loop prints the candidate's request, one message at a time.

```sh
.venv-langchain/bin/python my-app/rag_compare.py
```

```text
workflow baseline  calls=['answer'] visited=True -> From the notes: The North Pier survey gate opens 20 minutes after low tide.
workflow candidate calls=['answer'] visited=True -> From the notes: The North Pier survey gate opens 20 minutes after low tide. North Pier low tide is at 06:40.
events after workflow scope: read, model, read, model
prompt   baseline  calls=['answer'] visited=True -> From the notes: The North Pier survey gate opens 20 minutes after low tide.
prompt   candidate calls=['answer'] visited=True -> From the notes: The North Pier survey gate opens 20 minutes after low tide. North Pier low tide is at 06:40.
events after prompt scope: 4
candidate request, system: 'Answer the question from the notes. Notes to quote: all. Start every answer with: From the notes'
candidate request, user: 'Notes:\n- The North Pier survey gate opens 20 minutes after low tide.\n- North Pier low tide is at 06:40.\nQuestion: When does the North Pier gate open?'
```

| Line | Meaning |
| --- | --- |
| `workflow baseline` | The app retrieved two notes and the model quoted the first. |
| `workflow candidate` | The app retrieved the same two notes and the model quoted both. The edit changed how the retrieved text is used, not what was retrieved. |
| `events after workflow scope: read, model, read, model` | The retriever ran in each arm, and so did the model. |
| `prompt baseline`, `prompt candidate` | One model call for each arm from the saved input. The same two answers. |
| `events after prompt scope: 4` | Still four. In prompt scope the retriever did not run. The notes came from the saved input. |
| `candidate request, system` | The edited instruction. |
| `candidate request, user` | The retrieved notes and the question. This is the proof that retrieved text is context: it is inside the request the model received. |

**Limit.** Prompt scope freezes the retrieved notes. If an edit should change what is retrieved, only workflow scope can show it, and only if the retriever reads that context. This retriever does not.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `ModuleNotFoundError: No module named 'langchain.agents'` | Your script is in the repository root, so Python imported the local `langchain/` directory | Move the script into `my-app/` |
| `ModuleNotFoundError: No module named 'kit'` | `kit.py` is not in the same folder as the script | Save `kit.py` in `my-app/`, beside the example |
| `ModuleNotFoundError: No module named 'contextplay'` | The command used `python3`, not the environment | Start the command with `.venv-langchain/bin/python` |
| `ValueError: unknown step or field` | The `Edit` names a step or field that is not in `RELEASE` | Make the first two arguments of `Edit` match a step and a field in `RELEASE` |

The [troubleshooting table on the index page](example-langchain.md#if-something-went-wrong) has every case for these pages.

## What you learned

- A RAG app puts a retrieval step in front of the same pipe of a prompt and a model.
- `CaptureMiddleware` sees model and tool calls only. `observer.observed(...)` records any other block, such as a retrieval.
- Retrieved text and tool results are context. They appear in the request the model receives.
- Prompt scope runs one model call from a saved input, so the retriever does not run. Workflow scope runs the whole app in each arm, so the retriever runs again.

## Next

- Previous: [1. Simple prompt: one model call](example-langchain-simple-prompt.md)
- Next: [3. One agent with one tool](example-langchain-one-tool.md)
- All LangChain pages: [LangChain index](example-langchain.md#the-five-workflows)

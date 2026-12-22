# LangGraph RAG: retrieve notes, then answer

**Do** · Beginner · 15 minutes · Python 3.13 through uv · offline

A surveyor asks, "When does the survey gate open?" The app looks through three notes, picks one, and hands it to the model. Is that note part of the context you can test? It is, and on this page you find it inside the request the model received.

[RAG](glossary.md#framework-words) stands for retrieval-augmented generation. The app first retrieves text that is relevant to the question, then gives that text to the model along with the question. The retrieved text is context, exactly like an instruction is.

This example uses three synthetic notes held in memory and a keyword retriever. There is no vector database, no embedding model and no network. The model is an offline stand-in, so nothing needs a server or a model key.

## What you will do

- Read and run a two-node graph: `retrieve`, then `answer`.
- Add a `read` event around the retrieval, and read the graph's edges with `discover`.
- Edit the instruction so the answer ends with **(source: gate-rules)**, in prompt scope and in workflow scope.
- See the retrieved note inside the request the model received.

## Before you begin

Do the one-time setup in [Before you begin](example-langgraph.md#before-you-begin) on the LangGraph page. This page builds on [the simple prompt](example-langgraph-simple-prompt.md), where you met `capture_node`, `render`, `infer` and `direct`.

## The app

Save this as `my-app/rag.py`.

```python
"""Answer a survey question from a small set of notes: retrieve, then answer."""

import sys

from langchain_core.language_models.fake_chat_models import FakeListChatModel
from langgraph.graph import END, START, StateGraph
from langsmith import tracing_context
from typing_extensions import TypedDict

# Synthetic documents. A real app would keep these in a search index.
NOTES = {
    "gate-rules": "The survey gate opens 30 minutes before low tide.",
    "boot-rules": "Wear steel boots on the pier deck.",
    "radio-rules": "Use radio channel 12 on North Pier.",
}
INSTRUCTION = "Answer with the note."
SKIP = {"the", "a", "on", "does", "when", "which", "do", "i", "is", "what"}


def words(text: str) -> set[str]:
    """Lowercase words without punctuation or filler words."""
    return {word.strip(".,?").lower() for word in text.split()} - SKIP


def search(question: str) -> str:
    """Keyword retriever: return the note that shares the most words with the question."""
    name = max(NOTES, key=lambda key: len(words(question) & words(NOTES[key])))
    return f"[{name}] {NOTES[name]}"


class OfflineModel(FakeListChatModel):
    """A stand-in model. It answers with the note it was given, as instructed."""

    def _call(self, messages, stop=None, run_manager=None, **kwargs):
        instruction, prompt = messages[0].text, messages[-1].text
        note = prompt.split("\n")[1]
        name, text = note[1:].split("] ", 1)
        return f"{text} (source: {name})" if "source" in instruction else text


model = OfflineModel(responses=[])


class State(TypedDict, total=False):
    question: str
    notes: str
    answer: str


def retrieve(state: State) -> State:
    return {"notes": search(state["question"])}


def answer(state: State) -> State:
    prompt = f"Notes:\n{state['notes']}\nQuestion: {state['question']}"
    return {"answer": model.invoke([("system", INSTRUCTION), ("user", prompt)]).text}


def run(question: str = "When does the survey gate open?") -> str:
    graph = StateGraph(State)
    graph.add_node("retrieve", retrieve)
    graph.add_node("answer", answer)
    graph.add_edge(START, "retrieve")
    graph.add_edge("retrieve", "answer")
    graph.add_edge("answer", END)
    return graph.compile().invoke({"question": question})["answer"]


if __name__ == "__main__":
    with tracing_context(enabled=False):
        print(run(*sys.argv[1:2]), flush=True)
```

## Step by step

1. `NOTES`. Three short synthetic documents, each with a name.
2. `INSTRUCTION`. The instruction for the one model call.
3. `SKIP` and `words`. `words` turns a sentence into a set of lowercase words, without punctuation and without filler words such as "the".
4. `search`. The retriever: the function that finds the text. It scores each note by how many words it shares with the question and returns the best one, with its name in square brackets in front.
5. `OfflineModel`. The stand-in model. It reads the instruction from the system message. It finds the note on the second line of the user message. It answers with the note's text. If the instruction contains the word "source", it also names the note.
6. `State`. The graph state has three fields: the `question`, the retrieved `notes` and the `answer`. `total=False` lets a run start with only the question.
7. `retrieve`. The first node. It calls `search` and stores the result. It makes no model call.
8. `answer`. The second node. It builds one prompt from the notes and the question, then makes the model call.
9. `run`. Two nodes in a line: start, `retrieve`, `answer`, end.

The line to notice is in `answer`: the prompt is `Notes:`, then the retrieved text, then the question. Whatever the retriever returns is what the model reads.

## Where ContextPlay comes in

### With no code change: the launcher

```sh
.venv-langgraph/bin/python my-app/rag.py
.venv-langgraph/bin/python my-app/rag.py "Which radio channel do I use?"
.venv-langgraph/bin/python scripts/observe.py langgraph my-app/rag.py
```

```text
The survey gate opens 30 minutes before low tide.
Use radio channel 12 on North Pier.
The survey gate opens 30 minutes before low tide.
ContextPlay langgraph · complete · graph=1, model=1 · dropped=0 · run <run id>
```

What this shows.

- Line one answers the default question, "When does the survey gate open?", from the `gate-rules` note.
- Line two answers a different question from a different note. The retriever chose it by shared words.
- Lines three and four are the observed run: one graph, one model call.

The launcher's summary has no entry for the retrieval. `search` is your own Python function, and the profile only names framework functions. To see the retrieval, you need a hook.

### In the code: a hook around the retrieval

The new file imports the notes, the retriever and the model from `rag.py` unchanged. It rebuilds the two nodes with these differences.

```python
    async def retrieve(state: State) -> State:
        with observer.observed("langgraph", "read", "search"):
            return {"notes": search(state["question"])}

    async def answer(state: State) -> State:
        inputs = {"question": state["question"], "notes": state["notes"]}
        return {"answer": invoke("answer", inputs)}

    graph.add_node("retrieve", capture_node(observer, "retrieve", retrieve))
    graph.add_node("answer", capture_node(observer, "answer", answer))
```

| Line | Why |
| --- | --- |
| `async def` on both nodes | So that `capture_node` can await them. |
| `with observer.observed("langgraph", "read", "search"):` | A second kind of hook. It records one event around any block of code. The arguments are the framework, the kind of event and a name. The kind `read` marks a lookup. |
| `inputs = {"question": ..., "notes": ...}` | The input of the model call is both the question and the retrieved notes. |
| `invoke("answer", inputs)` | The model call, routed through `invoke`. |
| `capture_node(observer, ...)` on both nodes | One `task` event per node run. |

The new file imports `INSTRUCTION`, `State`, `model` and `search` from `rag.py` unchanged. The rest is ContextPlay wiring: `RELEASE`, `ENTRY`, `render`, `infer`, `direct`, `events` and `observer`, `build` with the two nodes changed as in the table above, `workflow` with `observer.run`, `show`, and the two branches at the bottom.

Save this as `my-app/rag_cp.py`.

```python
"""The notes app from rag.py, with ContextPlay added."""

import asyncio
import sys
from types import SimpleNamespace

from langgraph.graph import END, START, StateGraph
from langsmith import tracing_context

from contextplay import Edit, Experiment
from contextplay.integrations import Observer
from contextplay.integrations.langgraph import capture_node, discover

from rag import INSTRUCTION, State, model, search

RELEASE = {"answer": {"instruction": INSTRUCTION}}
ENTRY = "When does the survey gate open?"


def render(step, recipe, inputs):
    """The retrieved notes are part of the request, beside the question."""
    prompt = f"Notes:\n{inputs['notes']}\nQuestion: {inputs['question']}"
    return {"system": recipe["instruction"], "user": prompt}


def infer(step, request):
    return model.invoke([("system", request["system"]), ("user", request["user"])]).text


def direct(step, inputs):
    return infer(step, render(step, RELEASE[step], inputs))


events = []
observer = Observer(SimpleNamespace(offer=lambda event: events.append(event) or True))


def build(invoke):
    async def retrieve(state: State) -> State:
        with observer.observed("langgraph", "read", "search"):
            return {"notes": search(state["question"])}

    async def answer(state: State) -> State:
        inputs = {"question": state["question"], "notes": state["notes"]}
        return {"answer": invoke("answer", inputs)}

    graph = StateGraph(State)
    graph.add_node("retrieve", capture_node(observer, "retrieve", retrieve))
    graph.add_node("answer", capture_node(observer, "answer", answer))
    graph.add_edge(START, "retrieve")
    graph.add_edge("retrieve", "answer")
    graph.add_edge("answer", END)
    return graph.compile()


def workflow(entry, invoke):
    with observer.run("notes-run"):
        return asyncio.run(build(invoke).ainvoke({"question": entry}))["answer"]


def show(scope, arms):
    for arm, data in arms.items():
        steps = [call["step"] for call in data["calls"]]
        print(f"{scope:8} {arm:9} {steps} -> {data['result']}")


if __name__ == "__main__":
    with tracing_context(enabled=False):
        if sys.argv[1:] == ["compare"]:
            experiment = Experiment(RELEASE, render, infer, workflow)
            edit = Edit("answer", "instruction", "Answer with the note and name its source.")
            saved = {"question": ENTRY, "notes": "[gate-rules] The survey gate opens 30 minutes before low tide."}
            show("prompt", experiment.run("prompt", edit, snapshot={"step": "answer", "inputs": saved}, compare=True))
            events.clear()
            full = experiment.run("workflow", edit, entry=ENTRY, compare=True)
            show("workflow", full)
            request = full["candidate"]["calls"][0]["request"]
            print("candidate system:", request["system"])
            print("candidate user:", request["user"].split("\n"))
            print("hook events:", ", ".join(event["path"][-1] for event in events))
        else:
            print("edges:", discover(build(direct), "notes")["edges"])
            print(workflow(ENTRY, direct))
            for event in events:
                print(event["kind"], event["path"], event["status"])
```

1. The import from `rag`. The instruction, the state, the model and the retriever are reused as they are.
2. `RELEASE`. One step, `answer`. Retrieval is not a step, because it is not a model call.
3. `render`. This is where the retrieved text becomes context. The request's `user` field is the notes, then the question, in the same layout `rag.py` used.
4. `infer` and `direct`. The same as in [the simple prompt](example-langgraph-simple-prompt.md).
5. `build(invoke)`. The graph with the hooks from the block above.
6. `workflow`. Runs the graph inside `observer.run("notes-run")`.
7. `show`. Prints one line per arm: scope, arm, the steps that made model calls, and the result.
8. The `else` branch. Prints the graph's edges with `discover`, runs once, prints the events.

`discover(port, name)` is a third hook. It takes a compiled graph and asks LangGraph for its declared nodes and edges. It does not run any node. It leaves out the edges that touch the start and the end.

## Run it

```sh
.venv-langgraph/bin/python my-app/rag_cp.py
```

```text
edges: [{'from': 'retrieve', 'to': 'answer', 'conditional': False}]
The survey gate opens 30 minutes before low tide.
read ['retrieve', 'search'] complete
task ['retrieve'] complete
task ['answer'] complete
```

What this shows.

- `edges`: the result of `discover`, printed before anything ran. One edge, from `retrieve` to `answer`, and it is not conditional.
- Line two is the answer.
- The last three lines are the events, in the order they were recorded.

| Event | Kind | Path | What it tells you |
| --- | --- | --- | --- |
| 1 | `read` | `retrieve`, `search` | The retrieval ran. The path has two parts because the event was opened inside the `retrieve` node. |
| 2 | `task` | `retrieve` | The `retrieve` node finished. |
| 3 | `task` | `answer` | The `answer` node finished. |

The `read` event comes before the `task` event of the node that contains it. An event is recorded when its block ends, and the inner block ends first.

None of the three events holds the question, the note or the answer. A hook event is still metadata only.

## Try one edit

The edit changes how the model uses the retrieved text. The original instruction is `Answer with the note.` The edit is `Answer with the note and name its source.`

This app has a step before the model call, so there are two scopes to try.

- Prompt scope runs the `answer` call alone. You give it a [saved input](glossary.md#core-ideas): the input of one call, kept so that a replay can start from it. Here it is a question and the notes text, written out by hand in `saved`.
- Workflow scope runs your `workflow` function from the question. The retriever runs again and its result reaches the model.

```sh
.venv-langgraph/bin/python my-app/rag_cp.py compare
```

```text
prompt   baseline  ['answer'] -> The survey gate opens 30 minutes before low tide.
prompt   candidate ['answer'] -> The survey gate opens 30 minutes before low tide. (source: gate-rules)
workflow baseline  ['answer'] -> The survey gate opens 30 minutes before low tide.
workflow candidate ['answer'] -> The survey gate opens 30 minutes before low tide. (source: gate-rules)
candidate system: Answer with the note and name its source.
candidate user: ['Notes:', '[gate-rules] The survey gate opens 30 minutes before low tide.', 'Question: When does the survey gate open?']
hook events: search, retrieve, answer, search, retrieve, answer
```

What this shows.

- Lines one and two are prompt scope. The same note went to both arms. The candidate adds **(source: gate-rules)**, because the edited instruction told the model to name its source.
- Lines three and four are workflow scope. The answers match prompt scope.
- `candidate system` and `candidate user` are the request the model received in the workflow candidate arm. The retrieved note is in the request, between `Notes:` and the question. That is the proof that retrieved text is context.
- `hook events` lists what the hooks recorded during workflow scope: the search and both nodes, twice. Each arm ran the retriever again.

| | Prompt scope | Workflow scope |
| --- | --- | --- |
| Starts from | The saved question and notes | The question only |
| Retriever runs | No | Yes, once per arm |
| Model calls per arm | 1 | 1 |
| Tells you | What the edited instruction does with this exact note | What the app answers when retrieval and the edit work together |

**Limit.** Prompt scope shows the edit on the note you saved. If the retriever would return a different note for the real question, only workflow scope shows that.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `ModuleNotFoundError: No module named 'langgraph.graph'` | Your script is in the examples root, or you ran `python -c` from there, so Python found the local `langgraph/` folder first | Save your script in `my-app/` and run it as `my-app/<name>.py` |
| `ModuleNotFoundError: No module named 'rag'` | The file with ContextPlay imports the app file, and that file is not saved in `my-app/` yet | Save `my-app/rag.py` from [The app](#the-app) first |
| `TypeError: object dict can't be used in 'await' expression` | A node wrapped with `capture_node` is a plain `def` | Declare the node with `async def` |
| `TypeError: No synchronous function provided to "<node>"` | A graph with `async` nodes was started with `invoke` | Start it with `ainvoke` inside `asyncio.run` |
| `ValueError: wrong selected step` | In prompt scope, the snapshot's `step` differs from the edit's step | Give the snapshot the same step the edit changes |

The full table is in [If something went wrong](example-langgraph.md#if-something-went-wrong) on the LangGraph page.

## What you learned

- Retrieved text is context. It reaches the model inside the request, and the recorded call shows it.
- `observer.observed` records one event around any block, such as a retrieval. `discover` reads the graph's shape without running it.
- Prompt scope runs one model call from a saved input and runs no retriever. Workflow scope runs the whole graph once per arm, retriever included.

## Next

- Next: [One agent with one tool](example-langgraph-one-tool.md)
- Previous: [Simple prompt: one model call](example-langgraph-simple-prompt.md)
- All LangGraph pages: [LangGraph in five examples](example-langgraph.md)

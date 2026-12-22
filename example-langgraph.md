# LangGraph in five examples, from one prompt to a team of agents

**Beginner to advanced** · 120 minutes · Python 3.13, uv, the planner for section 7 · offline

A tide board says North Pier low tide is at 06:40. A survey team uses small LangGraph apps to read the board, look up rules and plan when to open the survey gate. Each app makes model calls, and each call receives context: an instruction, a retrieved note, a tool result. How do you see what an app did, change the context of one call, and compare the two answers, while the app's logic stays as it is?

This page answers that with five complete examples, simple to advanced. You read every line of each app first. Then you add ContextPlay to that same code and see exactly which lines changed. Every model on this page is a small offline stand-in, so nothing leaves your machine and every answer is the same on every run.

## What you will do

- Read, run and observe five LangGraph apps: a single prompt, retrieval (RAG), one agent with one tool, one agent with three tools, and two agents with four tools.
- Observe each app twice: with no code change, where the summary for the single prompt reads **graph=1, model=1**, and with hooks in the code, where events carry your own node and tool names.
- Compare one edit in each app with the SDK class `Experiment`. In the tool example the candidate answers **Survey team, North Pier: low tide at 06:40.**
- See that the text a retriever returns is context the model receives, and edit the instruction so the answer ends with **(source: gate-rules)**.
- See what replay does with tools: in workflow scope the tools run again in every arm, and in prompt scope they do not run at all.
- Replay a reviewed app with the launcher and the planner, where the candidate answers **Close the survey gate at 06:40.**

Each example follows the same five sub-steps.

| Sub-step | What happens |
| --- | --- |
| 1. Read the app | The full source, then a numbered walk through it. |
| 2. Run and observe it unchanged | The app's answer, then an observation with no code change. |
| 3. Add ContextPlay to the code | The lines that change, then the full new file. |
| 4. Run it and read the events | The observation output, explained event by event. |
| 5. Compare one edit | The baseline and the candidate answer, in one or both scopes. |

The examples stand alone. You can stop after any of them.

| Section | Example | Model calls | Tools | App file | File with ContextPlay |
| --- | --- | ---: | ---: | --- | --- |
| 1 | Simple prompt | 1 | 0 | `langgraph/standalone/prompt.py` | `my-app/prompt_cp.py` |
| 2 | RAG | 1 | 0 | `my-app/rag.py` | `my-app/rag_cp.py` |
| 3 | One agent, one tool | 2 | 1 | `langgraph/standalone/tools.py` | `my-app/tool_cp.py` |
| 4 | One agent, three tools | 3 | 2 used | `my-app/multi_tools.py` | `my-app/multi_tools_cp.py` |
| 5 | Two agents, four tools | 6 | 4 | `my-app/team_tools.py` | `my-app/team_tools_cp.py` |
| 6 | Optional: a conditional branch | 2 | 0 | `my-app/desk.py` | The same file |

Sections 7 and 8 then cover the replay launcher and the lesson files that ship with the examples.

## Before you begin

Finish [setup.md](setup.md) first. You need `git` and `uv`. Section 7 also needs the planner, a small program that approves each launcher replay and sets its budget, the number of model calls it may make. Unfamiliar words are collected in [glossary.md](glossary.md).

Open a terminal in the root of your `contextplay-examples` clone. Create the LangGraph environment if you have not done so yet.

```sh
uv venv --python 3.13 .venv-langgraph
uv pip install --python .venv-langgraph/bin/python -r langgraph/standalone/requirements.txt contextplay==0.1.0
```

Then run this block in the same terminal. The first line tells replay where the planner is. The second line makes the folder for the code you write. The third line checks the environment.

```sh
export CONTEXTPLAY_PLANNER_EXECUTABLE="$HOME/.contextplay-plan/bin/contextplay-plan"
mkdir -p my-app
.venv-langgraph/bin/python -c 'from importlib.metadata import version; print(version("contextplay"), version("langgraph"), version("langchain-core"))'
```

```text
0.1.0 1.3.3 1.9.5
```

![Terminal showing this command and its output](screenshots/term-06e662a96690.png)

**If it does not match**, recreate the environment with the two `uv` lines above. The observation launcher checks these exact versions.

Three things to know before the first example.

- Every command starts with `.venv-langgraph/bin/python`. That is the Python inside the environment you created. A bare `python3` does not have the packages.
- The files you write go in `my-app/`. The separate folder is required. The examples directory contains its own folder named `langgraph`, and Python looks in the script's folder first. A script saved in the examples root would import that folder in place of the installed LangGraph package.
- The apps you only read live in `langgraph/standalone/`. None of them imports ContextPlay.

## 1. Simple prompt: one model call

The smallest possible graph: one node that makes one model call. The app drafts a reminder for the survey team.

### 1.1 Read the single prompt app

This is the whole file, `langgraph/standalone/prompt.py`. You do not need to save anything.

```python
"""Draft a reminder for the North Pier low-tide survey."""

import logging

from langchain_core.language_models.fake_chat_models import FakeListChatModel
from langgraph.graph import END, START, MessagesState, StateGraph
from langsmith import tracing_context


def run() -> str:
    """Run one model node and return the reminder."""
    model = FakeListChatModel(responses=["Check the tide board before opening North Pier."])

    def draft(state: MessagesState) -> MessagesState:
        return {"messages": [model.invoke(state["messages"])]}

    graph = StateGraph(MessagesState)
    graph.add_node("draft", draft)
    graph.add_edge(START, "draft")
    graph.add_edge("draft", END)
    answer = graph.compile().invoke({"messages": [("user", "Draft a reminder for North Pier.")]})
    return answer["messages"][-1].text


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    with tracing_context(enabled=False):
        logging.info("%s", run())
```

Walk through it from the top.

1. The imports. `FakeListChatModel` is a chat model from LangChain that returns answers from a list. `StateGraph`, `START`, `END` and `MessagesState` come from LangGraph. `tracing_context` comes from LangSmith.
2. The model. `FakeListChatModel(responses=[...])` stands in for a real model. It always answers with the one sentence in its list, so the app runs offline.
3. The node. `draft` is a node: a function that receives the graph state and returns an update to it. Here the state is a list of messages. The node calls the model with those messages and adds the model's reply to the list.
4. The graph. `StateGraph(MessagesState)` creates a graph whose state is a list of messages. `add_node("draft", draft)` registers the function under a name. The two `add_edge` lines set the path: start, then `draft`, then end.
5. The run. `graph.compile()` turns the description into something runnable. `.invoke(...)` runs it once with one user message. The answer is the text of the last message in the final state.
6. The entry point. `tracing_context(enabled=False)` turns LangSmith tracing off for this run, even if your shell turns it on. `logging.info` prints the answer.

The one model call is `model.invoke(state["messages"])`. Its context is the message list. Keep that line in mind: it is the line ContextPlay cares about.

### 1.2 Run and observe the single prompt app

Run the app as it is.

```sh
.venv-langgraph/bin/python langgraph/standalone/prompt.py
```

```text
Check the tide board before opening North Pier.
```

![Terminal showing this command and its output](screenshots/term-d4a9b8c94976.png)

Now observe it. Observation records metadata about calls: which kind of call ran, and how many times. It never records prompt text, tool results or answers. The first way to get it needs no code change at all. Put the launcher `scripts/observe.py` and the word `langgraph` in front of the script path. Add `--out` to keep the events in a file.

```sh
.venv-langgraph/bin/python scripts/observe.py --out prompt-report.json langgraph langgraph/standalone/prompt.py
.venv-langgraph/bin/python -c 'import json; r = json.load(open("prompt-report.json")); print(r["script_status"], r["entries"], [e["kind"] for e in r["events"]])'
```

```text
Check the tide board before opening North Pier.
ContextPlay langgraph · complete · graph=1, model=1 · dropped=0 · run <run id>
complete {'graph': 1, 'model': 1} ['graph', 'model']
```

![Terminal showing this command and its output](screenshots/term-496bb3b40f2d.png)

What this shows. Line one is the app's own output, unchanged. Line two is the observation summary.

| Part | Meaning |
| --- | --- |
| `langgraph` | The profile you chose. A profile is a reviewed description of what the launcher may look at. This one lives in `scripts/observe.yaml`. |
| `complete` | The script ran to its end. |
| `graph=1` | A compiled graph was started once. |
| `model=1` | A chat model was entered once. |
| `dropped=0` | No events were discarded. The launcher keeps at most 128 events for one run. |
| `run <run id>` | A new identifier for this run. It changes every time. |

Line three is the second command reading the report back: the script status, the counts, and the kind of each event in order.

How does the launcher know what to count? The `langgraph` profile names functions inside the installed packages.

```yaml
langgraph:
  langgraph: &graph
    version: 1.3.3
    files:
      langgraph/pregel/main.py: {Pregel.invoke: graph, Pregel.ainvoke: graph}
  langchain-core: &models
    version: 1.9.5
    files:
      langchain_core/language_models/chat_models.py:
        BaseChatModel.generate: model
        BaseChatModel.agenerate: model
      langchain_core/tools/base.py: {BaseTool.run: tool, BaseTool.arun: tool}
```

Each time Python enters one of those functions, the launcher adds one event of the named kind. It does not read arguments, results or local variables. The `version` lines are pins: if your installed version differs, the launcher stops before your script starts.

Open `prompt-report.json` in an editor. This is the second of its two events. The identifiers differ on your machine.

```json
{
  "format": 1,
  "id": "<event id>",
  "run_id": "<run id>",
  "invocation_id": "<invocation id>",
  "attempt": 0,
  "framework": "langgraph",
  "kind": "model",
  "boundary": "framework_hook",
  "fidelity": "metadata",
  "path": [
    "model"
  ],
  "status": "attempted"
}
```

| Field | Meaning |
| --- | --- |
| `id` | The identifier of this event. |
| `run_id` | The run the event belongs to. Both events share it, and it matches the summary line. |
| `invocation_id` | The identifier of this one call. |
| `kind` | What was entered: `graph`, `model` or `tool`. |
| `boundary` | Where the event was taken. `framework_hook` means at a framework function. |
| `fidelity` | `metadata` means the event holds no content. |
| `path` | The name of the call. The launcher only knows the kind, so the path is `model`. |
| `status` | `attempted` means the function was entered. The launcher does not see how it ended. |

Look for the reminder text in the file. It is not there. Delete the report when you have looked. The launcher never overwrites one.

```sh
rm prompt-report.json && echo removed
```

```text
removed
```

![Terminal showing this command and its output](screenshots/term-cdca7cec0bc4.png)

**Limit.** The launcher runs your script once, for real, with its normal permissions. Observation does not make a run safe, and observation alone never enables replay. Replay needs approved inputs.

### 1.3 Add ContextPlay to the single prompt app

The launcher sees the app from outside. Two things need code inside the app.

- A hook: a small call in your code that records an event with your own name on it. For LangGraph nodes the hook is `capture_node`.
- A comparison: running a call again with an edit applied. An edit is one changed field of one call's context. Running a call again this way is called replay. The SDK class for it is `Experiment`.

Here is the graph part of the app before and after. Before:

```python
    model = FakeListChatModel(responses=["Check the tide board before opening North Pier."])

    def draft(state: MessagesState) -> MessagesState:
        return {"messages": [model.invoke(state["messages"])]}

    graph.add_node("draft", draft)
    answer = graph.compile().invoke({"messages": [("user", "Draft a reminder for North Pier.")]})
```

After:

```python
    async def draft(state: MessagesState) -> MessagesState:
        return {"messages": [("ai", invoke("draft", state["messages"][-1].text))]}

    graph.add_node("draft", capture_node(observer, "draft", draft))
    with observer.run("reminder-run"):
        answer = asyncio.run(graph.compile().ainvoke({"messages": [("user", entry)]}))
```

| Change | Why |
| --- | --- |
| `def` becomes `async def` | `capture_node` awaits the node function, so the node must be async. |
| `draft` becomes `capture_node(observer, "draft", draft)` | The hook. Each time the node runs, one event named `draft` is recorded. |
| `with observer.run("reminder-run"):` | Groups the events recorded inside the block into one run with that identifier. |
| `.invoke(` becomes `asyncio.run(....ainvoke(` | A graph with async nodes must be started with `ainvoke`. |
| `model.invoke(...)` becomes `invoke("draft", ...)` | The model call is routed through a function the app receives. This is what lets a comparison swap the instruction. |

One more change is not in the graph. The original stand-in model returns one fixed sentence whatever it is told, so no edit could ever change its answer. The new file gives the stand-in an instruction to follow, as a real model has. With the original instruction it produces the same sentence as before.

Save this as `my-app/prompt_cp.py`.

```python
"""The reminder app from langgraph/standalone/prompt.py, with ContextPlay added."""

import asyncio
import sys
from types import SimpleNamespace

from langchain_core.language_models.fake_chat_models import FakeListChatModel
from langgraph.graph import END, START, MessagesState, StateGraph
from langsmith import tracing_context

from contextplay import Edit, Experiment
from contextplay.integrations import Observer
from contextplay.integrations.langgraph import capture_node

# The release: the approved context of each model call, as plain data.
RELEASE = {"draft": {"instruction": "Check the tide board before opening"}}
ENTRY = "Draft a reminder for North Pier."


class OfflineModel(FakeListChatModel):
    """A stand-in model that follows its instruction: instruction, then the place."""

    def _call(self, messages, stop=None, run_manager=None, **kwargs):
        instruction, request = messages[0].text, messages[-1].text
        place = request.removeprefix("Draft a reminder for ").rstrip(".")
        return f"{instruction} {place}."


model = OfflineModel(responses=[])


def render(step, recipe, inputs):
    """Build the request for one call from its context and its input."""
    return {"system": recipe["instruction"], "user": inputs}


def infer(step, request):
    """Send one request to the model and return its answer."""
    return model.invoke([("system", request["system"]), ("user", request["user"])]).text


def direct(step, inputs):
    """Make one model call with the release as it is."""
    return infer(step, render(step, RELEASE[step], inputs))


events = []
observer = Observer(SimpleNamespace(offer=lambda event: events.append(event) or True))


def workflow(entry, invoke):
    """Run one model node and return the reminder."""

    async def draft(state: MessagesState) -> MessagesState:
        return {"messages": [("ai", invoke("draft", state["messages"][-1].text))]}

    graph = StateGraph(MessagesState)
    graph.add_node("draft", capture_node(observer, "draft", draft))
    graph.add_edge(START, "draft")
    graph.add_edge("draft", END)
    with observer.run("reminder-run"):
        answer = asyncio.run(graph.compile().ainvoke({"messages": [("user", entry)]}))
    return answer["messages"][-1].text


if __name__ == "__main__":
    with tracing_context(enabled=False):
        if sys.argv[1:] == ["compare"]:
            experiment = Experiment(RELEASE, render, infer, workflow)
            edit = Edit("draft", "instruction", "Check the wind flag before opening")
            arms = experiment.run("prompt", edit, snapshot={"step": "draft", "inputs": ENTRY}, compare=True)
            for arm, data in arms.items():
                print(arm, "->", data["result"])
            call = arms["candidate"]["calls"][0]
            print("candidate request:", call["request"])
            print("edited step ran:", arms["candidate"]["visited"])
            print("release unchanged:", experiment.release == RELEASE)
            print("hook events:", len(events))
        else:
            print(workflow(ENTRY, direct))
            for event in events:
                print(event["kind"], event["path"], event["status"], event["run_id"])
```

Read the new parts in order.

1. `RELEASE`. The release is the approved context of each model call, written as plain data. Each key is a step: the name of one model call. This app has one step, `draft`, with one field, `instruction`.
2. `ENTRY`. The app's input, the same user message as before.
3. `OfflineModel`. The stand-in model. It reads the system message as its instruction and the last message as the request. It answers with the instruction, then the place named in the request.
4. `render(step, recipe, inputs)`. Builds the request for one call. `recipe` is that step's entry in the release. The instruction becomes `system` and the input becomes `user`.
5. `infer(step, request)`. Sends one request to the model and returns the answer. With a real model, this is the function that holds your client call.
6. `direct(step, inputs)`. One model call with the release as it is: render, then infer. The app uses it for a normal run.
7. `events` and `observer`. An `Observer` sends each event to a sink: any object with an `offer(event)` method. Here the sink appends to a list, so the file can print what was recorded. The `or True` tells the observer the event was accepted.
8. `workflow(entry, invoke)`. The graph from the "after" block. It receives `invoke` as an argument and uses it for the model call.
9. The `else` branch. A normal run: `workflow(ENTRY, direct)`, then one line per recorded event.
10. The `compare` branch. The comparison. You read it in step 1.5.

What does `capture_node` do? Its source in the SDK is short. It returns a new function that LangGraph calls in place of yours. When the node runs, that function asks LangGraph for the current thread, task and checkpoint identifiers. It opens one event of kind `task` with the name you gave. It awaits your function and returns the result unchanged. Then it closes the event with status `complete`, or `error` if your function raised.

### 1.4 Run the single prompt app and read its event

```sh
.venv-langgraph/bin/python my-app/prompt_cp.py
```

```text
Check the tide board before opening North Pier.
task ['draft'] complete reminder-run
```

![Terminal showing this command and its output](screenshots/term-5a73718f9a54.png)

What this shows.

- Line one is the answer. It is the same sentence the original app printed.
- Line two is the one event the hook recorded, as kind, path, status and run identifier.

Compare this event with the launcher's event from step 1.2.

| | Launcher event | Hook event |
| --- | --- | --- |
| Code change | None | `capture_node` around the node |
| `kind` | `model` | `task` |
| `path` | `model` | `draft`, the name you chose |
| `status` | `attempted`: the function was entered | `complete`: your node finished without an error |
| `run_id` | Random | `reminder-run`, the one you passed |

The two kinds of observation add up. Run the new file under the launcher and you get both. The `> /dev/null` hides the file's own output so that only the launcher's summary shows.

```sh
.venv-langgraph/bin/python scripts/observe.py langgraph my-app/prompt_cp.py > /dev/null
```

```text
ContextPlay langgraph · complete · graph=1, model=1 · dropped=0 · run <run id>
```

![Terminal showing this command and its output](screenshots/term-cf45b320f8f9.png)

### 1.5 Compare one edit to the single prompt

The team wants the reminder to mention the wind flag. Try that wording without changing `RELEASE`.

A comparison has two sides, called arms. The baseline arm uses the release as it is. The candidate arm uses the release with your edit applied. These are the lines in the `compare` branch that do the work.

```python
experiment = Experiment(RELEASE, render, infer, workflow)
edit = Edit("draft", "instruction", "Check the wind flag before opening")
arms = experiment.run("prompt", edit, snapshot={"step": "draft", "inputs": ENTRY}, compare=True)
```

| Line | What it does |
| --- | --- |
| `Experiment(RELEASE, render, infer, workflow)` | Takes a private copy of the release and remembers your three functions. |
| `Edit("draft", "instruction", "...")` | The edit: in step `draft`, set the field `instruction` to the new value. The step and field must exist in the release, and the value must have the same type as the old one. |
| `experiment.run("prompt", ...)` | Runs in prompt scope. Scope is how much of the app runs. Prompt scope runs only the edited call. |
| `snapshot={"step": "draft", "inputs": ENTRY}` | The saved input for that call: which step, and what it receives. |
| `compare=True` | Also run the baseline arm. Without it you get the candidate only. |

```sh
.venv-langgraph/bin/python my-app/prompt_cp.py compare
```

```text
baseline -> Check the tide board before opening North Pier.
candidate -> Check the wind flag before opening North Pier.
candidate request: {'system': 'Check the wind flag before opening', 'user': 'Draft a reminder for North Pier.'}
edited step ran: True
release unchanged: True
hook events: 0
```

![Terminal showing this command and its output](screenshots/term-7bc074f0b3e8.png)

What this shows, line by line.

- `baseline`: the answer with the release as it is.
- `candidate`: the answer with the edit. Only the instruction differs.
- `candidate request`: the exact request your `render` built in the candidate arm. The edited instruction is in `system`. Unlike an observation event, an `Experiment` result holds content, because you asked to compare answers.
- `edited step ran: True`: the result field `visited`. The candidate did reach the edited step.
- `release unchanged: True`: the edit was applied to a copy. Your `RELEASE` is as you wrote it.
- `hook events: 0`: prompt scope called `render` and `infer` directly. It never built the graph, so no node ran and no hook fired.

Each arm in the result is a dictionary with five fields.

| Field | Meaning |
| --- | --- |
| `scope` | `prompt` or `workflow`. |
| `revision` | A digest of the context that arm used. A digest is a fingerprint: different context gives a different digest. |
| `calls` | Every model call the arm made, in order. Each one has `step`, `inputs`, `request`, `response` and `release`. |
| `result` | What the arm returned. |
| `visited` | Whether the edited step ran in this arm. |

This app has one model call, so prompt scope covers all of it. The next example has a step before the model call, and that is where the second scope starts to matter.

## 2. RAG: retrieve notes, then answer

RAG stands for retrieval-augmented generation. The app first retrieves text that is relevant to the question, then gives that text to the model along with the question. The retrieved text is context, exactly like an instruction is.

This example uses three synthetic notes held in memory and a keyword retriever. There is no vector database, no embedding model and no network.

### 2.1 Read the RAG app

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

1. `NOTES`. Three short synthetic documents, each with a name.
2. `INSTRUCTION`. The instruction for the one model call.
3. `SKIP` and `words`. `words` turns a sentence into a set of lowercase words, without punctuation and without filler words such as "the".
4. `search`. The retriever. It scores each note by how many words it shares with the question and returns the best one, with its name in square brackets in front.
5. `OfflineModel`. The stand-in model. It reads the instruction from the system message. It finds the note on the second line of the user message. It answers with the note's text. If the instruction contains the word "source", it also names the note.
6. `State`. The graph state has three fields: the `question`, the retrieved `notes` and the `answer`. `total=False` lets a run start with only the question.
7. `retrieve`. The first node. It calls `search` and stores the result. It makes no model call.
8. `answer`. The second node. It builds one prompt from the notes and the question, then makes the model call.
9. `run`. Two nodes in a line: start, `retrieve`, `answer`, end.

The line to notice is in `answer`: the prompt is `Notes:`, then the retrieved text, then the question. Whatever the retriever returns is what the model reads.

### 2.2 Run and observe the RAG app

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

![Terminal showing this command and its output](screenshots/term-4ab19605c0a9.png)

What this shows.

- Line one answers the default question, "When does the survey gate open?", from the `gate-rules` note.
- Line two answers a different question from a different note. The retriever chose it by shared words.
- Lines three and four are the observed run: one graph, one model call.

The launcher's summary has no entry for the retrieval. `search` is your own Python function, and the profile only names framework functions. To see the retrieval, you need a hook.

### 2.3 Add ContextPlay to the RAG app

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
4. `infer` and `direct`. The same as in example 1.
5. `build(invoke)`. The graph with the hooks from the block above.
6. `workflow`. Runs the graph inside `observer.run("notes-run")`.
7. `show`. Prints one line per arm: scope, arm, the steps that made model calls, and the result.
8. The `else` branch. Prints the graph's edges with `discover`, runs once, prints the events.

`discover(port, name)` is a third hook. It takes a compiled graph and asks LangGraph for its declared nodes and edges. It does not run any node. It leaves out the edges that touch the start and the end.

### 2.4 Run the RAG app and read its events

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

![Terminal showing this command and its output](screenshots/term-b71299502f32.png)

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

### 2.5 Compare one edit to the RAG instruction

The edit changes how the model uses the retrieved text. The original instruction is `Answer with the note.` The edit is `Answer with the note and name its source.`

This app has a step before the model call, so there are two scopes to try.

- Prompt scope runs the `answer` call alone. You give it a saved input: a question and the notes text, written out by hand in `saved`.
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

![Terminal showing this command and its output](screenshots/term-faa95486f00e.png)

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

## 3. One agent with one tool

An agent is a model call in a loop: the model may ask for a tool, the app runs the tool, and the model sees the result and answers. This example has one agent and one tool.

### 3.1 Read the single tool app

This is the whole file, `langgraph/standalone/tools.py`. You do not need to save anything.

```python
"""Check the North Pier tide board with a native function tool."""

import logging
from typing import Any

from langchain_core.language_models.fake_chat_models import FakeMessagesListChatModel
from langchain_core.messages import AIMessage, BaseMessage, ToolMessage
from langchain_core.outputs import ChatGeneration, ChatResult
from langchain_core.tools import tool
from langgraph.graph import END, START, MessagesState, StateGraph
from langgraph.prebuilt import ToolNode, tools_condition
from langsmith import tracing_context


@tool
def read_tide_board(station: str) -> str:
    """Read the locally supplied low-tide time for a survey station."""
    return {"North Pier": "low tide at 06:40"}[station]


class SurveyModel(FakeMessagesListChatModel):
    """Request a native tool call, then phrase the reading returned by the tool."""

    def bind_tools(self, tools: Any, **kwargs: Any) -> "SurveyModel":
        """Accept the tool bindings for this fixed offline scenario."""
        return self

    def _generate(
        self,
        messages: list[BaseMessage],
        stop: list[str] | None = None,
        run_manager: Any = None,
        **kwargs: Any,
    ) -> ChatResult:
        latest = messages[-1]
        if isinstance(latest, ToolMessage):
            answer = AIMessage(content=f"North Pier: {latest.text}.")
        else:
            answer = AIMessage(content="", tool_calls=[{
                "name": "read_tide_board", "args": {"station": "North Pier"}, "id": "reading",
            }])
        return ChatResult(generations=[ChatGeneration(message=answer)])


def run() -> str:
    """Let the survey node request a tool and route its result through the graph."""
    model = SurveyModel(responses=[]).bind_tools([read_tide_board])

    def survey(state: MessagesState) -> MessagesState:
        return {"messages": [model.invoke(state["messages"])]}

    graph = StateGraph(MessagesState)
    graph.add_node("survey", survey)
    graph.add_node("tools", ToolNode([read_tide_board]))
    graph.add_edge(START, "survey")
    graph.add_conditional_edges("survey", tools_condition)
    graph.add_edge("tools", "survey")
    result = graph.compile().invoke({"messages": [("user", "Check the tide at North Pier.")]})
    return result["messages"][-1].text


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    with tracing_context(enabled=False):
        logging.info("%s", run())
```

1. `read_tide_board`. The `@tool` decorator turns a function into a LangChain tool. This one returns a synthetic reading for one station.
2. `SurveyModel`. The stand-in model, built on a LangChain fake chat model class. `bind_tools` accepts the tool list and returns the model as it is.
3. `_generate`. The model's behavior. It looks at the last message. If that message is a tool result (`ToolMessage`), it phrases the reading as the final answer. Otherwise it returns an empty message that carries a tool call: the name `read_tide_board` and the argument `North Pier`.
4. `survey`. The agent node. It calls the model with all messages so far and adds the reply.
5. `ToolNode([read_tide_board])`. LangGraph's prebuilt node that runs whichever tool the last model message asked for, and adds the result as a `ToolMessage`.
6. `add_conditional_edges("survey", tools_condition)`. After `survey`, LangGraph calls `tools_condition`. If the last message asks for a tool, the graph goes to the `tools` node. Otherwise it ends.
7. `add_edge("tools", "survey")`. After the tool runs, the graph goes back to `survey`.

So the path is `survey`, `tools`, `survey`, then the end. The model is called twice. On the second call, the tool result is in its message list. A tool result is context for the model call that follows it.

### 3.2 Run and observe the single tool app

```sh
.venv-langgraph/bin/python langgraph/standalone/tools.py
.venv-langgraph/bin/python scripts/observe.py langgraph langgraph/standalone/tools.py
```

```text
North Pier: low tide at 06:40.
North Pier: low tide at 06:40.
ContextPlay langgraph · complete · graph=1, model=2, tool=1 · dropped=0 · run <run id>
```

![Terminal showing this command and its output](screenshots/term-d6daec720d75.png)

What this shows. `model=2` is the `survey` node running twice: once to ask for the tool, once to phrase its result. `tool=1` is the single run of `read_tide_board`. The launcher counts a tool call when Python enters LangChain's tool runner, with no change to the app.

What observation records about a tool call is that a tool was entered, in which run, and in what order. It does not record the tool's name here, its argument `North Pier`, or its result `low tide at 06:40`.

### 3.3 Add ContextPlay to the single tool app

Four places in the code change.

```python
@tool
def read_tide_board(station: str) -> str:
    """Read the locally supplied low-tide time for a survey station."""
    with observer.observed("langgraph", "tool", "read_tide_board"):
        return {"North Pier": "low tide at 06:40"}[station]
```

```python
        instruction, latest = messages[0].text, messages[-1]
        if isinstance(latest, ToolMessage):
            answer = AIMessage(content=f"{instruction} {latest.text}.")
```

```python
    async def survey(state: MessagesState) -> MessagesState:
        return {"messages": [invoke("survey", state["messages"])]}

    graph.add_node("survey", capture_node(observer, "survey", survey))
    graph.add_node("tools", capture_node(observer, "tools", ToolNode([read_tide_board]).ainvoke))
```

| Change | Why |
| --- | --- |
| `with observer.observed("langgraph", "tool", "read_tide_board"):` inside the tool | Records one `tool` event, with the tool's name, each time the tool runs. |
| The stand-in reads `messages[0]` as its instruction | The original wrote `North Pier:` into the answer itself. Now that text comes from the instruction, so an edit can change it. |
| `invoke("survey", state["messages"])` | The model call goes through `invoke`. Its input is the whole message list. |
| `capture_node(observer, "survey", survey)` | One `task` event per run of the agent node. |
| `capture_node(observer, "tools", ToolNode([...]).ainvoke)` | The prebuilt tool node can be wrapped too. Pass its `ainvoke` method as the function. |

Save this as `my-app/tool_cp.py`.

```python
"""The tide tool app from langgraph/standalone/tools.py, with ContextPlay added."""

import asyncio
import sys
from types import SimpleNamespace
from typing import Any

from langchain_core.language_models.fake_chat_models import FakeMessagesListChatModel
from langchain_core.messages import AIMessage, BaseMessage, ToolMessage
from langchain_core.outputs import ChatGeneration, ChatResult
from langchain_core.tools import tool
from langgraph.graph import START, MessagesState, StateGraph
from langgraph.prebuilt import ToolNode, tools_condition
from langsmith import tracing_context

from contextplay import Edit, Experiment
from contextplay.integrations import Observer
from contextplay.integrations.langgraph import capture_node

RELEASE = {"survey": {"instruction": "North Pier:"}}
ENTRY = "Check the tide at North Pier."

events = []
observer = Observer(SimpleNamespace(offer=lambda event: events.append(event) or True))


@tool
def read_tide_board(station: str) -> str:
    """Read the locally supplied low-tide time for a survey station."""
    with observer.observed("langgraph", "tool", "read_tide_board"):
        return {"North Pier": "low tide at 06:40"}[station]


class SurveyModel(FakeMessagesListChatModel):
    """Request a native tool call, then phrase the reading as instructed."""

    def bind_tools(self, tools: Any, **kwargs: Any) -> "SurveyModel":
        """Accept the tool bindings for this fixed offline scenario."""
        return self

    def _generate(
        self,
        messages: list[BaseMessage],
        stop: list[str] | None = None,
        run_manager: Any = None,
        **kwargs: Any,
    ) -> ChatResult:
        instruction, latest = messages[0].text, messages[-1]
        if isinstance(latest, ToolMessage):
            answer = AIMessage(content=f"{instruction} {latest.text}.")
        else:
            answer = AIMessage(content="", tool_calls=[{
                "name": "read_tide_board", "args": {"station": "North Pier"}, "id": "reading",
            }])
        return ChatResult(generations=[ChatGeneration(message=answer)])


model = SurveyModel(responses=[]).bind_tools([read_tide_board])


def render(step, recipe, inputs):
    """The request is the instruction plus every message so far, tool results included."""
    return {"system": recipe["instruction"], "messages": inputs}


def infer(step, request):
    return model.invoke([("system", request["system"]), *request["messages"]])


def direct(step, inputs):
    return infer(step, render(step, RELEASE[step], inputs))


def workflow(entry, invoke):
    """Let the survey node request a tool and route its result through the graph."""

    async def survey(state: MessagesState) -> MessagesState:
        return {"messages": [invoke("survey", state["messages"])]}

    graph = StateGraph(MessagesState)
    graph.add_node("survey", capture_node(observer, "survey", survey))
    graph.add_node("tools", capture_node(observer, "tools", ToolNode([read_tide_board]).ainvoke))
    graph.add_edge(START, "survey")
    graph.add_conditional_edges("survey", tools_condition)
    graph.add_edge("tools", "survey")
    with observer.run("survey-run"):
        result = asyncio.run(graph.compile().ainvoke({"messages": [("user", entry)]}))
    return result["messages"][-1].text


def kinds():
    return ", ".join(f"{event['kind']}:{event['path'][-1]}" for event in events)


if __name__ == "__main__":
    with tracing_context(enabled=False):
        if sys.argv[1:] == ["compare"]:
            experiment = Experiment(RELEASE, render, infer, workflow)
            edit = Edit("survey", "instruction", "Survey team, North Pier:")
            full = experiment.run("workflow", edit, entry=ENTRY, compare=True)
            for arm, data in full.items():
                print("workflow", arm, [call["step"] for call in data["calls"]], "->", data["result"])
            print("workflow events:", kinds())
            events.clear()
            saved = full["baseline"]["calls"][-1]["inputs"]
            print("saved input:", [type(message).__name__ for message in saved])
            alone = experiment.run("prompt", edit, snapshot={"step": "survey", "inputs": saved}, compare=True)
            for arm, data in alone.items():
                print("prompt", arm, [call["step"] for call in data["calls"]], "->", data["result"].text)
            print("prompt events:", kinds() or "none")
        else:
            print(workflow(ENTRY, direct))
            for event in events:
                print(event["kind"], event["path"], event["status"])
```

1. `RELEASE`. One step, `survey`, whose instruction is `North Pier:`. The stand-in puts its instruction in front of the tool result. A real model would interpret a fuller instruction.
2. `events` and `observer`. Defined before the tool this time, because the tool body uses the observer.
3. `render`. The request is the instruction plus every message so far. On the agent's second call, that list includes the tool result.
4. `infer`. Sends the instruction as a system message, followed by the messages. It returns the model's reply as a message object, because the graph needs the tool call inside it.
5. `workflow`. The same loop as the original app, with the hooks from the blocks above.
6. `kinds`. A helper that formats the recorded events as `kind:name`.
7. The `compare` branch. Runs workflow scope first, then takes a saved input from that run for prompt scope. You read it in step 3.5.

### 3.4 Run the single tool app and read its events

```sh
.venv-langgraph/bin/python my-app/tool_cp.py
```

```text
North Pier: low tide at 06:40.
task ['survey'] complete
tool ['tools', 'read_tide_board'] complete
task ['tools'] complete
task ['survey'] complete
```

![Terminal showing this command and its output](screenshots/term-859a300d165a.png)

What this shows. The answer is the same as the original app's. Then four events.

| Event | Kind | Path | What happened |
| --- | --- | --- | --- |
| 1 | `task` | `survey` | The agent node ran. The model asked for the tool. |
| 2 | `tool` | `tools`, `read_tide_board` | The tool ran, inside the `tools` node. |
| 3 | `task` | `tools` | The `tools` node finished. |
| 4 | `task` | `survey` | The agent node ran again and phrased the result. |

This is more than the launcher's `model=2, tool=1`. You now have the tool's name, the node it ran in, the order, and a `complete` status for each. You still do not have the argument or the result. Observation records that a tool ran, not what it returned.

### 3.5 Compare one edit to the tool agent

The edit changes the agent's instruction from `North Pier:` to `Survey team, North Pier:`.

The agent makes two model calls with the same step name, `survey`. Workflow scope runs both, with the tool between them. For prompt scope you must choose one call and give it a saved input. The file takes that input from the workflow run it has already made:

```python
saved = full["baseline"]["calls"][-1]["inputs"]
alone = experiment.run("prompt", edit, snapshot={"step": "survey", "inputs": saved}, compare=True)
```

`full["baseline"]["calls"][-1]` is the last model call of the baseline arm. Its `inputs` are the messages that call received, including the tool result. That is a saved input captured from a real run.

```sh
.venv-langgraph/bin/python my-app/tool_cp.py compare
```

```text
workflow baseline ['survey', 'survey'] -> North Pier: low tide at 06:40.
workflow candidate ['survey', 'survey'] -> Survey team, North Pier: low tide at 06:40.
workflow events: task:survey, tool:read_tide_board, task:tools, task:survey, task:survey, tool:read_tide_board, task:tools, task:survey
saved input: ['HumanMessage', 'AIMessage', 'ToolMessage']
prompt baseline ['survey'] -> North Pier: low tide at 06:40.
prompt candidate ['survey'] -> Survey team, North Pier: low tide at 06:40.
prompt events: none
```

![Terminal showing this command and its output](screenshots/term-8e29c7335f85.png)

What this shows.

- The two `workflow` lines: each arm made two model calls, and the candidate's answer starts with the edited instruction.
- `workflow events`: eight events, the four from step 3.4 twice. `tool:read_tide_board` appears twice. The tool ran once in the baseline arm and once again in the candidate arm.
- `saved input`: the three messages the last call received: the user's question, the model's tool request and the tool result.
- The two `prompt` lines: each arm made one model call from the saved input, and the answers match workflow scope.
- `prompt events: none`: no node ran and no tool ran.

So, plainly: does a workflow-scope comparison run tools again? Yes. `Experiment` calls your `workflow` function once per arm, and your graph does everything it normally does, tool calls included. Prompt scope does not run tools. It reuses the tool result that is already in the saved input.

| | Prompt scope | Workflow scope |
| --- | --- | --- |
| Model calls per arm | 1 | 2 |
| Tool runs per arm | 0 | 1 |
| Tool result comes from | The saved input | A fresh tool call |

**Limit.** A tool that sends a message, writes a record or charges an account does so once per arm in workflow scope. Use test doubles for such tools before you compare.

## 4. One agent with three tools

The agent now has three tools. It chains two of them: first it finds the station code, then it reads one board for that station. Which board it reads depends on its instruction.

### 4.1 Read the multi-tool app

Save this as `my-app/multi_tools.py`.

```python
"""One survey agent with three tools: find the station, then read one board."""

from typing import Any

from langchain_core.language_models.fake_chat_models import FakeMessagesListChatModel
from langchain_core.messages import AIMessage, ToolMessage
from langchain_core.outputs import ChatGeneration, ChatResult
from langchain_core.tools import tool
from langgraph.graph import START, MessagesState, StateGraph
from langgraph.prebuilt import ToolNode, tools_condition
from langsmith import tracing_context

INSTRUCTION = "Report the tide."


@tool
def find_station(place: str) -> str:
    """Return the station code for a place name."""
    return {"North Pier": "NP-1"}[place]


@tool
def read_tide(station: str) -> str:
    """Return the low-tide time for a station code."""
    return {"NP-1": "low tide at 06:40"}[station]


@tool
def read_wind(station: str) -> str:
    """Return the wind reading for a station code."""
    return {"NP-1": "wind 12 knots from the west"}[station]


TOOLS = [find_station, read_tide, read_wind]


def request(name: str, **args: str) -> AIMessage:
    """A model message that asks for one tool."""
    return AIMessage(content="", tool_calls=[{"name": name, "args": args, "id": name}])


class SurveyModel(FakeMessagesListChatModel):
    """A stand-in agent model: find the station, pick a board, then report."""

    def bind_tools(self, tools: Any, **kwargs: Any) -> "SurveyModel":
        return self

    def _generate(self, messages, stop=None, run_manager=None, **kwargs) -> ChatResult:
        instruction, latest = messages[0].text, messages[-1]
        if not isinstance(latest, ToolMessage):
            answer = request("find_station", place="North Pier")
        elif latest.name == "find_station":
            board = "read_wind" if "wind" in instruction else "read_tide"
            answer = request(board, station=latest.text)
        else:
            answer = AIMessage(content=f"North Pier: {latest.text}.")
        return ChatResult(generations=[ChatGeneration(message=answer)])


model = SurveyModel(responses=[]).bind_tools(TOOLS)


def survey(state: MessagesState) -> MessagesState:
    return {"messages": [model.invoke([("system", INSTRUCTION), *state["messages"]])]}


def run(question: str = "What should the survey team know at North Pier?") -> str:
    graph = StateGraph(MessagesState)
    graph.add_node("survey", survey)
    graph.add_node("tools", ToolNode(TOOLS))
    graph.add_edge(START, "survey")
    graph.add_conditional_edges("survey", tools_condition)
    graph.add_edge("tools", "survey")
    result = graph.compile().invoke({"messages": [("user", question)]})
    return result["messages"][-1].text


if __name__ == "__main__":
    with tracing_context(enabled=False):
        print(run(), flush=True)
```

1. `INSTRUCTION`. The agent's instruction: `Report the tide.`
2. The three tools. `find_station` turns a place name into a station code. `read_tide` and `read_wind` each return one synthetic reading for a station code.
3. `TOOLS`. The list of tools the agent may use.
4. `request`. A helper that builds a model message asking for one tool.
5. `SurveyModel._generate`. The stand-in agent. It has three cases. If the last message is not a tool result, it asks for `find_station`. If the last tool result came from `find_station`, it picks a board: `read_wind` when its instruction mentions wind, otherwise `read_tide`. It passes the station code from the tool result as the argument. In any other case it writes the final answer from the last tool result.
6. `survey`. The agent node. It sends the instruction as a system message, followed by all messages so far.
7. `run`. The same loop as example 3: `survey`, then `tools` while the model keeps asking, then the end.

Two things are new compared with example 3. The result of one tool becomes the argument of the next. And the instruction decides which tool is called, not only how the answer is worded.

### 4.2 Run and observe the multi-tool app

```sh
.venv-langgraph/bin/python my-app/multi_tools.py
.venv-langgraph/bin/python scripts/observe.py langgraph my-app/multi_tools.py
```

```text
North Pier: low tide at 06:40.
North Pier: low tide at 06:40.
ContextPlay langgraph · complete · graph=1, model=3, tool=2 · dropped=0 · run <run id>
```

![Terminal showing this command and its output](screenshots/term-968d27c8317b.png)

What this shows. Three model calls: ask for the station, ask for a board, write the answer. Two tool runs. The summary does not say which two of the three tools ran. For that you need names, and names come from hooks.

### 4.3 Add ContextPlay to the multi-tool app

In example 3 you added a line inside the tool. With several tools, or tools you do not own, wrap them from outside. The new file adds this function.

```python
def watched(plain):
    """Return a copy of a tool that records one tool event around each call."""

    def call(**args):
        with observer.observed("langgraph", "tool", plain.name):
            return plain.func(**args)

    return StructuredTool.from_function(
        call, name=plain.name, description=plain.description, args_schema=plain.args_schema
    )


WATCHED = [watched(plain) for plain in TOOLS]
```

| Line | What it does |
| --- | --- |
| `def call(**args):` | A new function with the same arguments as the tool. |
| `with observer.observed("langgraph", "tool", plain.name):` | One `tool` event, named after the tool, around each call. |
| `plain.func(**args)` | Runs the original tool function. |
| `StructuredTool.from_function(...)` | Builds a LangChain tool with the same name, description and argument schema as the original. |
| `WATCHED = [...]` | A watched copy of every tool. The graph's `ToolNode` gets this list. |

The tools in `multi_tools.py` are not edited. The rest of the change is the same as in example 3: an async agent node that calls `invoke`, and `capture_node` around both nodes.

Save this as `my-app/multi_tools_cp.py`.

```python
"""The three-tool survey agent from multi_tools.py, with ContextPlay added."""

import asyncio
import sys
from types import SimpleNamespace

from langchain_core.tools import StructuredTool
from langgraph.graph import START, MessagesState, StateGraph
from langgraph.prebuilt import ToolNode, tools_condition
from langsmith import tracing_context

from contextplay import Edit, Experiment
from contextplay.integrations import Observer
from contextplay.integrations.langgraph import capture_node

from multi_tools import INSTRUCTION, TOOLS, model

RELEASE = {"survey": {"instruction": INSTRUCTION}}
ENTRY = "What should the survey team know at North Pier?"

events = []
observer = Observer(SimpleNamespace(offer=lambda event: events.append(event) or True))


def watched(plain):
    """Return a copy of a tool that records one tool event around each call."""

    def call(**args):
        with observer.observed("langgraph", "tool", plain.name):
            return plain.func(**args)

    return StructuredTool.from_function(
        call, name=plain.name, description=plain.description, args_schema=plain.args_schema
    )


WATCHED = [watched(plain) for plain in TOOLS]


def render(step, recipe, inputs):
    return {"system": recipe["instruction"], "messages": inputs}


def infer(step, request):
    return model.invoke([("system", request["system"]), *request["messages"]])


def direct(step, inputs):
    return infer(step, render(step, RELEASE[step], inputs))


def workflow(entry, invoke):
    async def survey(state: MessagesState) -> MessagesState:
        return {"messages": [invoke("survey", state["messages"])]}

    graph = StateGraph(MessagesState)
    graph.add_node("survey", capture_node(observer, "survey", survey))
    graph.add_node("tools", capture_node(observer, "tools", ToolNode(WATCHED).ainvoke))
    graph.add_edge(START, "survey")
    graph.add_conditional_edges("survey", tools_condition)
    graph.add_edge("tools", "survey")
    with observer.run("survey-run"):
        result = asyncio.run(graph.compile().ainvoke({"messages": [("user", entry)]}))
    return result["messages"][-1].text


def tools_run():
    return [event["path"][-1] for event in events if event["kind"] == "tool"]


if __name__ == "__main__":
    with tracing_context(enabled=False):
        if sys.argv[1:] == ["compare"]:
            experiment = Experiment(RELEASE, render, infer, workflow)
            edit = Edit("survey", "instruction", "Report the wind.")
            full = experiment.run("workflow", edit, entry=ENTRY, compare=True)
            for arm, data in full.items():
                print("workflow", arm, len(data["calls"]), "model calls ->", data["result"])
            print("tools that ran:", tools_run())
            events.clear()
            for number, label in ((1, "choosing call"), (2, "final call")):
                saved = full["baseline"]["calls"][number]["inputs"]
                arms = experiment.run("prompt", edit, snapshot={"step": "survey", "inputs": saved}, compare=True)
                for arm, data in arms.items():
                    reply = data["result"]
                    asked = [call["name"] for call in reply.tool_calls]
                    print(f"prompt {label}, {arm}:", reply.text or f"asks for {asked}")
            print("tools that ran in prompt scope:", tools_run())
        else:
            print(workflow(ENTRY, direct))
            for event in events:
                print(event["kind"], event["path"], event["status"])
```

1. The import from `multi_tools`. The instruction, the tools and the model are reused as they are.
2. `RELEASE`. One step, `survey`.
3. `watched` and `WATCHED`. The wrapper from the block above.
4. `render`, `infer`, `direct`. The same as in example 3.
5. `workflow`. The agent loop with hooks. `ToolNode(WATCHED)` runs the watched copies.
6. `tools_run`. A helper that lists the names in the recorded `tool` events.
7. The `compare` branch. Workflow scope first, then prompt scope on two different calls.

### 4.4 Run the multi-tool app and read its events

```sh
.venv-langgraph/bin/python my-app/multi_tools_cp.py
```

```text
North Pier: low tide at 06:40.
task ['survey'] complete
tool ['tools', 'find_station'] complete
task ['tools'] complete
task ['survey'] complete
tool ['tools', 'read_tide'] complete
task ['tools'] complete
task ['survey'] complete
```

![Terminal showing this command and its output](screenshots/term-e3f48c7e64f7.png)

What this shows. Seven events tell the whole story of the run.

| Events | What happened |
| --- | --- |
| `task survey` | The agent ran and asked for a tool. |
| `tool find_station`, `task tools` | `find_station` ran inside the `tools` node. |
| `task survey` | The agent ran again and asked for a second tool. |
| `tool read_tide`, `task tools` | `read_tide` ran. `read_wind` did not. |
| `task survey` | The agent ran a third time and wrote the answer. |

The launcher told you two tools ran. The hooks tell you which two, and in what order.

### 4.5 Compare one edit to the multi-tool agent

The edit changes the instruction from `Report the tide.` to `Report the wind.` In this app the instruction decides which board the agent reads, so the edit should change a tool call, not only the wording.

The file runs workflow scope, then prompt scope on two different saved calls: the call where the agent chooses a board, and the final call.

```sh
.venv-langgraph/bin/python my-app/multi_tools_cp.py compare
```

```text
workflow baseline 3 model calls -> North Pier: low tide at 06:40.
workflow candidate 3 model calls -> North Pier: wind 12 knots from the west.
tools that ran: ['find_station', 'read_tide', 'find_station', 'read_wind']
prompt choosing call, baseline: asks for ['read_tide']
prompt choosing call, candidate: asks for ['read_wind']
prompt final call, baseline: North Pier: low tide at 06:40.
prompt final call, candidate: North Pier: low tide at 06:40.
tools that ran in prompt scope: []
```

![Terminal showing this command and its output](screenshots/term-9e4cdb18aeac.png)

What this shows.

- The two `workflow` lines: the candidate gives a different reading. The edit changed what the agent did, and the final answer followed.
- `tools that ran`: the baseline arm ran `find_station` and `read_tide`. The candidate arm ran `find_station` and `read_wind`. Both arms ran real tools.
- `prompt choosing call`: the second model call alone, from its saved input. The baseline asks for `read_tide` and the candidate asks for `read_wind`. The result of this call is a tool request, and prompt scope stops there. No tool runs.
- `prompt final call`: the third model call alone. Both arms give the same answer. The saved input already contains the tide reading, so the edited instruction has nothing left to change.
- `tools that ran in prompt scope: []`: confirmed, none.

This is the clearest case for having two scopes.

| Scope | Call | Shows the edit's effect | Why |
| --- | --- | --- | --- |
| Prompt | Choosing call | Yes, as a different tool request | The edited call is the one that decides. |
| Prompt | Final call | No | The decision was made earlier and is fixed in the saved input. |
| Workflow | All three | Yes, as a different answer | The edited decision flows through a real tool call. |

**Limit.** A prompt-scope comparison that shows no difference does not prove an edit is harmless. It may have been run on a call that comes after the edit takes effect.

## 5. Two agents with four tools

The last of the five examples is a team. A researcher agent finds the low-tide time with two tools. A writer agent plans the gate with two tools of its own. The researcher's answer is handed to the writer. That value is called the handoff.

### 5.1 Read the team app

Save this as `my-app/team_tools.py`.

```python
"""Two agents, each with two tools: a researcher reads the tide, a writer plans the gate."""

import re
from typing import Annotated, Any

from langchain_core.language_models.fake_chat_models import FakeMessagesListChatModel
from langchain_core.messages import AIMessage, AnyMessage, ToolMessage
from langchain_core.outputs import ChatGeneration, ChatResult
from langchain_core.tools import tool
from langgraph.graph import END, START, StateGraph
from langgraph.graph.message import add_messages
from langgraph.prebuilt import ToolNode, tools_condition
from langsmith import tracing_context
from typing_extensions import TypedDict

INSTRUCTIONS = {
    "researcher": "Report the low tide for the station.",
    "writer": "Open the survey gate",
}


@tool
def find_station(place: str) -> str:
    """Return the station code for a place name."""
    return {"North Pier": "NP-1"}[place]


@tool
def read_tide(station: str) -> str:
    """Return the low-tide time for a station code."""
    return {"NP-1": "06:40"}[station]


@tool
def gate_time(low_tide: str) -> str:
    """Return the gate time: 30 minutes before low tide."""
    hours, minutes = map(int, low_tide.split(":"))
    total = hours * 60 + minutes - 30
    return f"{total // 60:02d}:{total % 60:02d}"


@tool
def crew_on_duty(station: str) -> str:
    """Return the crew rostered at a station."""
    return {"NP-1": "Crew B"}[station]


RESEARCH_TOOLS = [find_station, read_tide]
WRITER_TOOLS = [gate_time, crew_on_duty]


def request(name: str, **args: str) -> AIMessage:
    """A model message that asks for one tool."""
    return AIMessage(content="", tool_calls=[{"name": name, "args": args, "id": name}])


class TeamModel(FakeMessagesListChatModel):
    """A stand-in model for both agents. The instruction decides which agent it plays."""

    def bind_tools(self, tools: Any, **kwargs: Any) -> "TeamModel":
        return self

    def _generate(self, messages, stop=None, run_manager=None, **kwargs) -> ChatResult:
        instruction, latest = messages[0].text, messages[-1]
        results = {m.name: m.text for m in messages if isinstance(m, ToolMessage)}
        if instruction == INSTRUCTIONS["researcher"]:
            if "find_station" not in results:
                answer = request("find_station", place="North Pier")
            elif "read_tide" not in results:
                answer = request("read_tide", station=results["find_station"])
            else:
                answer = AIMessage(content=f"{results['find_station']} low tide {results['read_tide']}")
        elif "gate_time" not in results:
            answer = request("gate_time", low_tide=re.search(r"\d\d:\d\d", messages[1].text).group())
        elif "crew_on_duty" not in results:
            answer = request("crew_on_duty", station=messages[1].text.split()[0])
        else:
            line = f"{instruction} at {results['gate_time']}. {results['crew_on_duty']} is on duty."
            answer = AIMessage(content=line)
        return ChatResult(generations=[ChatGeneration(message=answer)])


model = TeamModel(responses=[])


class State(TypedDict, total=False):
    research: Annotated[list[AnyMessage], add_messages]
    writing: Annotated[list[AnyMessage], add_messages]


def researcher(state: State) -> State:
    return {"research": [model.invoke([("system", INSTRUCTIONS["researcher"]), *state["research"]])]}


def writer(state: State) -> State:
    handoff = ("user", state["research"][-1].text)
    reply = model.invoke([("system", INSTRUCTIONS["writer"]), handoff, *state.get("writing", [])])
    return {"writing": [reply]}


def run(question: str = "Plan the survey gate for North Pier.") -> str:
    graph = StateGraph(State)
    graph.add_node("researcher", researcher)
    graph.add_node("research_tools", ToolNode(RESEARCH_TOOLS, messages_key="research"))
    graph.add_node("writer", writer)
    graph.add_node("writer_tools", ToolNode(WRITER_TOOLS, messages_key="writing"))
    graph.add_edge(START, "researcher")
    graph.add_conditional_edges(
        "researcher", lambda state: tools_condition(state, messages_key="research"),
        {"tools": "research_tools", END: "writer"},
    )
    graph.add_edge("research_tools", "researcher")
    graph.add_conditional_edges(
        "writer", lambda state: tools_condition(state, messages_key="writing"),
        {"tools": "writer_tools", END: END},
    )
    graph.add_edge("writer_tools", "writer")
    result = graph.compile().invoke({"research": [("user", question)]})
    return result["writing"][-1].text


if __name__ == "__main__":
    with tracing_context(enabled=False):
        print(run(), flush=True)
```

1. `INSTRUCTIONS`. One instruction per agent. The writer's, `Open the survey gate`, is the one you will edit.
2. The researcher's tools. `find_station` returns a station code. `read_tide` returns the low-tide time for it.
3. The writer's tools. `gate_time` subtracts 30 minutes from a time. `crew_on_duty` returns the crew at a station.
4. `RESEARCH_TOOLS` and `WRITER_TOOLS`. Each agent gets its own list.
5. `TeamModel._generate`. One stand-in plays both agents and tells them apart by instruction. It first collects the tool results it can see into `results`. As the researcher, it asks for `find_station`, then `read_tide`, then answers with the station and the time. As the writer, it reads the handoff in `messages[1]`, asks for `gate_time`, then `crew_on_duty`, then writes the final line starting with its instruction.
6. `State`. Two message lists, `research` and `writing`. Each agent works in its own list, so one agent's tool calls do not appear in the other's history. `add_messages` tells LangGraph to append to a list.
7. `researcher`. The first agent node. It calls the model with its instruction and the `research` messages.
8. `writer`. The second agent node. It takes the text of the researcher's last message as the handoff. It calls the model with its instruction, the handoff, and its own `writing` messages.
9. The two `ToolNode` lines. One tool node per agent. `messages_key` tells each which message list to read and write.
10. The first conditional edge. After `researcher`: if the last research message asks for a tool, go to `research_tools`. Otherwise go on to `writer`.
11. The second conditional edge. After `writer`: if the last writing message asks for a tool, go to `writer_tools`. Otherwise end.

```text
START -> researcher <-> research_tools
             |
             v  (handoff: the researcher's answer)
           writer <-> writer_tools
             |
             v
            END
```

### 5.2 Run and observe the team app

```sh
.venv-langgraph/bin/python my-app/team_tools.py
.venv-langgraph/bin/python scripts/observe.py langgraph my-app/team_tools.py
```

```text
Open the survey gate at 06:10. Crew B is on duty.
Open the survey gate at 06:10. Crew B is on duty.
ContextPlay langgraph · complete · graph=1, model=6, tool=4 · dropped=0 · run <run id>
```

![Terminal showing this command and its output](screenshots/term-583b20c25257.png)

What this shows. The low tide is 06:40, so the gate time is 06:10. Six model calls: three per agent. Four tool runs: two per agent. The summary cannot say which agent made which call.

The examples repository has a smaller relative of this app, `langgraph/standalone/team.py`: a survey agent with one tool, then a dispatch agent with none. Its tool and its survey model are the ones you read in example 3. The graph part of the file is this.

```python
    dispatch_model = SurveyModel(responses=[], dispatch=True)

    def dispatch(state: MessagesState) -> MessagesState:
        reading = next(message.text for message in state["messages"] if isinstance(message, ToolMessage))
        return {"messages": [dispatch_model.invoke([("user", reading)])]}

    graph = StateGraph(MessagesState)
    graph.add_node("survey", survey)
    graph.add_node("tools", ToolNode([read_tide_board]))
    graph.add_edge(START, "survey")
    graph.add_node("dispatch", dispatch)
    graph.add_conditional_edges("survey", tools_condition, {"tools": "tools", END: "dispatch"})
    graph.add_edge("dispatch", END)
    graph.add_edge("tools", "survey")
```

- The conditional edge has a mapping. Where example 3 ended, this graph goes on to `dispatch`.
- `dispatch` searches the shared message list for the tool result and sends only that text to its own model. That text is the handoff. Both agents share one message list here, where your team keeps two.

Observe it the same way.

```sh
.venv-langgraph/bin/python scripts/observe.py langgraph langgraph/standalone/team.py
```

```text
Field dispatch for North Pier: low tide at 06:40.
ContextPlay langgraph · complete · graph=1, model=3, tool=1 · dropped=0 · run <run id>
```

![Terminal showing this command and its output](screenshots/term-9ffbf2b8939d.png)

### 5.3 Add ContextPlay to the team app

Nothing here is new. The team uses the same three additions as examples 3 and 4, once per agent.

```python
    async def researcher(state: State) -> State:
        return {"research": [invoke("researcher", state["research"])]}

    async def writer(state: State) -> State:
        handoff = ("user", state["research"][-1].text)
        return {"writing": [invoke("writer", [handoff, *state.get("writing", [])])]}

    research_tools = ToolNode([watched(plain) for plain in RESEARCH_TOOLS], messages_key="research")
    writer_tools = ToolNode([watched(plain) for plain in WRITER_TOOLS], messages_key="writing")

    graph.add_node("researcher", capture_node(observer, "researcher", researcher))
    graph.add_node("research_tools", capture_node(observer, "research_tools", research_tools.ainvoke))
    graph.add_node("writer", capture_node(observer, "writer", writer))
    graph.add_node("writer_tools", capture_node(observer, "writer_tools", writer_tools.ainvoke))
```

| Addition | Where |
| --- | --- |
| `invoke("researcher", ...)` and `invoke("writer", ...)` | Each agent's model call goes through `invoke` with its own step name. |
| `watched(plain)` | Every tool in both lists gets a watched copy. |
| `capture_node(observer, ...)` | All four nodes: two agents and two tool nodes. |

The writer's input is worth a look. It is the handoff message followed by the writer's own messages. So the handoff is part of the writer's context, and it will show up in the recorded call.

Save this as `my-app/team_tools_cp.py`.

```python
"""The two-agent tide team from team_tools.py, with ContextPlay added."""

import asyncio
import sys
from collections import Counter
from types import SimpleNamespace

from langchain_core.tools import StructuredTool
from langgraph.graph import END, START, StateGraph
from langgraph.prebuilt import ToolNode, tools_condition
from langsmith import tracing_context

from contextplay import Edit, Experiment
from contextplay.integrations import Observer
from contextplay.integrations.langgraph import capture_node, discover

from team_tools import INSTRUCTIONS, RESEARCH_TOOLS, WRITER_TOOLS, State, model

RELEASE = {
    "researcher": {"instruction": INSTRUCTIONS["researcher"]},
    "writer": {"instruction": INSTRUCTIONS["writer"]},
}
ENTRY = "Plan the survey gate for North Pier."

events = []
observer = Observer(SimpleNamespace(offer=lambda event: events.append(event) or True))


def watched(plain):
    """Return a copy of a tool that records one tool event around each call."""

    def call(**args):
        with observer.observed("langgraph", "tool", plain.name):
            return plain.func(**args)

    return StructuredTool.from_function(
        call, name=plain.name, description=plain.description, args_schema=plain.args_schema
    )


def render(step, recipe, inputs):
    return {"system": recipe["instruction"], "messages": inputs}


def infer(step, request):
    return model.invoke([("system", request["system"]), *request["messages"]])


def direct(step, inputs):
    return infer(step, render(step, RELEASE[step], inputs))


def build(invoke):
    async def researcher(state: State) -> State:
        return {"research": [invoke("researcher", state["research"])]}

    async def writer(state: State) -> State:
        handoff = ("user", state["research"][-1].text)
        return {"writing": [invoke("writer", [handoff, *state.get("writing", [])])]}

    research_tools = ToolNode([watched(plain) for plain in RESEARCH_TOOLS], messages_key="research")
    writer_tools = ToolNode([watched(plain) for plain in WRITER_TOOLS], messages_key="writing")

    graph = StateGraph(State)
    graph.add_node("researcher", capture_node(observer, "researcher", researcher))
    graph.add_node("research_tools", capture_node(observer, "research_tools", research_tools.ainvoke))
    graph.add_node("writer", capture_node(observer, "writer", writer))
    graph.add_node("writer_tools", capture_node(observer, "writer_tools", writer_tools.ainvoke))
    graph.add_edge(START, "researcher")
    graph.add_conditional_edges(
        "researcher", lambda state: tools_condition(state, messages_key="research"),
        {"tools": "research_tools", END: "writer"},
    )
    graph.add_edge("research_tools", "researcher")
    graph.add_conditional_edges(
        "writer", lambda state: tools_condition(state, messages_key="writing"),
        {"tools": "writer_tools", END: END},
    )
    graph.add_edge("writer_tools", "writer")
    return graph.compile()


def workflow(entry, invoke):
    with observer.run("team-run"):
        result = asyncio.run(build(invoke).ainvoke({"research": [("user", entry)]}))
    return result["writing"][-1].text


def tools_run():
    return dict(Counter(event["path"][-1] for event in events if event["kind"] == "tool"))


if __name__ == "__main__":
    with tracing_context(enabled=False):
        if sys.argv[1:] == ["compare"]:
            experiment = Experiment(RELEASE, render, infer, workflow)
            edit = Edit("writer", "instruction", "Close the survey gate")
            full = experiment.run("workflow", edit, entry=ENTRY, compare=True)
            for arm, data in full.items():
                steps = dict(Counter(call["step"] for call in data["calls"]))
                print("workflow", arm, steps, "->", data["result"])
            print("handoff to the writer:", full["candidate"]["calls"][3]["inputs"][0])
            print("tools that ran:", tools_run())
            events.clear()
            saved = full["baseline"]["calls"][-1]["inputs"]
            alone = experiment.run("prompt", edit, snapshot={"step": "writer", "inputs": saved}, compare=True)
            for arm, data in alone.items():
                print("prompt", arm, [call["step"] for call in data["calls"]], "->", data["result"].text)
            print("tools that ran in prompt scope:", tools_run())
        else:
            for edge in discover(build(direct), "tide-team")["edges"]:
                print("edge:", edge["from"], "->", edge["to"], "(conditional)" if edge["conditional"] else "(always)")
            print(workflow(ENTRY, direct))
            for event in events:
                print(event["kind"], event["path"], event["status"])
```

1. `RELEASE`. Two steps, `researcher` and `writer`, one per agent.
2. `watched`, `render`, `infer`, `direct`. The same as in example 4.
3. `build(invoke)`. The team graph with the hooks from the block above. The edges are the same as in `team_tools.py`.
4. `workflow`. Runs the graph inside `observer.run("team-run")` and returns the writer's last message.
5. `tools_run`. Counts the recorded `tool` events by name.
6. The `else` branch. Prints the edges from `discover`, runs once, prints the events.
7. The `compare` branch. Workflow scope, then prompt scope on the writer's final call.

### 5.4 Run the team app and read its events

```sh
.venv-langgraph/bin/python my-app/team_tools_cp.py
```

```text
edge: research_tools -> researcher (always)
edge: researcher -> research_tools (conditional)
edge: researcher -> writer (conditional)
edge: writer -> writer_tools (conditional)
edge: writer_tools -> writer (always)
Open the survey gate at 06:10. Crew B is on duty.
task ['researcher'] complete
tool ['research_tools', 'find_station'] complete
task ['research_tools'] complete
task ['researcher'] complete
tool ['research_tools', 'read_tide'] complete
task ['research_tools'] complete
task ['researcher'] complete
task ['writer'] complete
tool ['writer_tools', 'gate_time'] complete
task ['writer_tools'] complete
task ['writer'] complete
tool ['writer_tools', 'crew_on_duty'] complete
task ['writer_tools'] complete
task ['writer'] complete
```

![Terminal showing this command and its output](screenshots/term-1fe1d3b932c1.png)

What this shows.

- The five `edge` lines come from `discover`, before anything ran. Three edges are conditional: the two tool loops and the handoff from `researcher` to `writer`. A graph with conditional edges can take different paths on different inputs.
- Then the answer.
- Then fourteen events. Read them in two halves.

| Events | Agent | What happened |
| --- | --- | --- |
| 1 to 7 | Researcher | The agent ran three times. Between runs, `find_station` and then `read_tide` ran inside `research_tools`. |
| 8 to 14 | Writer | The agent ran three times. Between runs, `gate_time` and then `crew_on_duty` ran inside `writer_tools`. |

Every tool event carries the tool node it ran in as the first part of its path. That is how you tell the researcher's tools from the writer's. The launcher's `model=6, tool=4` is the same run, counted without names.

### 5.5 Compare one edit to the writer agent

The edit is the one from the top of this page: the writer's instruction changes from `Open the survey gate` to `Close the survey gate`. The researcher is not edited.

```sh
.venv-langgraph/bin/python my-app/team_tools_cp.py compare
```

```text
workflow baseline {'researcher': 3, 'writer': 3} -> Open the survey gate at 06:10. Crew B is on duty.
workflow candidate {'researcher': 3, 'writer': 3} -> Close the survey gate at 06:10. Crew B is on duty.
handoff to the writer: ('user', 'NP-1 low tide 06:40')
tools that ran: {'find_station': 2, 'read_tide': 2, 'gate_time': 2, 'crew_on_duty': 2}
prompt baseline ['writer'] -> Open the survey gate at 06:10. Crew B is on duty.
prompt candidate ['writer'] -> Close the survey gate at 06:10. Crew B is on duty.
tools that ran in prompt scope: {}
```

![Terminal showing this command and its output](screenshots/term-6395ad0b78eb.png)

What this shows.

- The two `workflow` lines: each arm made three researcher calls and three writer calls. The candidate says **Close the survey gate at 06:10. Crew B is on duty.**
- `handoff to the writer`: the first input of the writer's first call in the candidate arm. It is the researcher's answer, `NP-1 low tide 06:40`. The handoff is recorded as part of the writer's inputs, so you can check what one agent passed to the other.
- `tools that ran`: every one of the four tools ran twice, once per arm. Workflow scope repeated the researcher's tools too, although the edit only touches the writer.
- The two `prompt` lines: the writer's final call alone, from the inputs saved in the baseline arm. One model call per arm, and the same two answers.
- `tools that ran in prompt scope: {}`: none.

| | Prompt scope on the writer's final call | Workflow scope |
| --- | --- | --- |
| Model calls per arm | 1 | 6 |
| Tool runs per arm | 0 | 4 |
| Researcher runs | No | Yes |
| Use it to | Try wording for the writer quickly | Confirm the edit holds through both agents and all tools |

**Limit.** In this team, the edited writer still asked for the same tools. If an edit changed which tools the writer calls, prompt scope on the final call would not show it, as you saw in example 4.

## 6. Optional: a graph with a conditional branch

One more shape, shorter. A router is a first model call that decides which of two nodes answers. Only one of them runs. This example is one file with the app, the hooks and the comparison together.

The story changes for this one: a visitor asks a library help desk a question. The `route` step answers `hours` or `loans`. Then either the `hours` node or the `loans` node replies. The edit changes the instruction of the `loans` node only.

Save this as `my-app/desk.py`.

```python
"""A library help desk: route a question to one of two reply nodes."""

import asyncio
import sys
from types import SimpleNamespace

from langchain_core.language_models.fake_chat_models import FakeListChatModel
from langgraph.graph import END, START, StateGraph
from langsmith import tracing_context
from typing_extensions import TypedDict

from contextplay import Edit, Experiment
from contextplay.integrations import Observer
from contextplay.integrations.langgraph import capture_node, discover

# The release: one entry per model call.
RELEASE = {
    "route": {"instruction": "Answer with one word: hours or loans."},
    "hours": {"instruction": "Our hours:"},
    "loans": {"instruction": "Our loan rule:"},
}

# Synthetic facts each reply node hands to its model call.
FACTS = {
    "hours": "we open at 09:00 and close at 17:30.",
    "loans": "you can renew a book twice.",
}


class OfflineModel(FakeListChatModel):
    """A stand-in chat model. The same messages always give the same answer."""

    def _call(self, messages, stop=None, run_manager=None, **kwargs):
        instruction, text = messages[0].text, messages[-1].text
        if instruction == RELEASE["route"]["instruction"]:
            return "loans" if "renew" in text.lower() else "hours"
        return f"{instruction} {text}"


model = OfflineModel(responses=[])


def render(step, recipe, inputs):
    return {"system": recipe["instruction"], "user": inputs}


def infer(step, request):
    return model.invoke([("system", request["system"]), ("user", request["user"])]).text


events = []
observer = Observer(SimpleNamespace(offer=lambda event: events.append(event) or True))


class State(TypedDict, total=False):
    question: str
    route: str
    answer: str


def build(invoke):
    """Build the graph. Every model call goes through invoke(step, inputs)."""

    async def route(state: State) -> State:
        return {"route": invoke("route", state["question"])}

    async def hours(state: State) -> State:
        return {"answer": invoke("hours", FACTS["hours"])}

    async def loans(state: State) -> State:
        return {"answer": invoke("loans", FACTS["loans"])}

    graph = StateGraph(State)
    graph.add_node("route", capture_node(observer, "route", route))
    graph.add_node("hours", capture_node(observer, "hours", hours))
    graph.add_node("loans", capture_node(observer, "loans", loans))
    graph.add_edge(START, "route")
    graph.add_conditional_edges("route", lambda state: state["route"], ["hours", "loans"])
    graph.add_edge("hours", END)
    graph.add_edge("loans", END)
    return graph.compile()


def workflow(entry, invoke):
    with observer.run():
        return asyncio.run(build(invoke).ainvoke({"question": entry}))["answer"]


if __name__ == "__main__":
    question = sys.argv[1] if len(sys.argv) > 1 else "Can I renew my book?"
    experiment = Experiment(RELEASE, render, infer, workflow)
    edit = Edit("loans", "instruction", "Good news:")

    for edge in discover(build(None), "help-desk")["edges"]:
        print("edge:", edge)

    with tracing_context(enabled=False):
        arms = experiment.run("workflow", edit, entry=question, compare=True)
        alone = experiment.run("prompt", edit, snapshot={"step": "loans", "inputs": FACTS["loans"]})
    for arm, data in arms.items():
        steps = [call["step"] for call in data["calls"]]
        print(f"{arm:9} {steps} -> {data['result']}")
    print("edited step ran:", arms["candidate"]["visited"])
    print("prompt scope:", alone["candidate"]["result"])
    print("hook events:", ", ".join(event["path"][-1] for event in events))
```

Most of the file is the pattern you know. These are the new parts.

| Part | What it does |
| --- | --- |
| `RELEASE` | Three steps. `route` decides, `hours` and `loans` reply. |
| `FACTS` | Synthetic data. Each reply node hands one fact to its model call. |
| `OfflineModel._call` | For the route instruction it answers `loans` if the question contains "renew", otherwise `hours`. For any other instruction it puts the instruction in front of the text. |
| `add_conditional_edges("route", lambda state: state["route"], ["hours", "loans"])` | The branch. After `route`, LangGraph reads the chosen name from the state and goes to that node. |
| `discover(build(None), "help-desk")` | Builds the graph only to read its shape. No node runs, so `invoke` is never called. |
| `sys.argv[1]` | Lets you pass a different question on the command line. |
| `Edit("loans", "instruction", "Good news:")` | The edit touches one node of the three. |
| The `alone = ...` line | The same edit in prompt scope, on the `loans` step with its fact as input. |

Run it with the default question, then with a question the router sends the other way.

```sh
.venv-langgraph/bin/python my-app/desk.py
.venv-langgraph/bin/python my-app/desk.py "When do you open?"
```

```text
edge: {'from': 'route', 'to': 'hours', 'conditional': True}
edge: {'from': 'route', 'to': 'loans', 'conditional': True}
baseline  ['route', 'loans'] -> Our loan rule: you can renew a book twice.
candidate ['route', 'loans'] -> Good news: you can renew a book twice.
edited step ran: True
prompt scope: Good news: you can renew a book twice.
hook events: route, loans, route, loans
edge: {'from': 'route', 'to': 'hours', 'conditional': True}
edge: {'from': 'route', 'to': 'loans', 'conditional': True}
baseline  ['route', 'hours'] -> Our hours: we open at 09:00 and close at 17:30.
candidate ['route', 'hours'] -> Our hours: we open at 09:00 and close at 17:30.
edited step ran: False
prompt scope: Good news: you can renew a book twice.
hook events: route, hours, route, hours
```

![Terminal showing this command and its output](screenshots/term-eefffc49c108.png)

What this shows. The first seven lines are the first question, "Can I renew my book?"

- Both edges leave `route` and both are conditional.
- Both arms ran `route`, then `loans`. The candidate answers with the edited instruction.
- `edited step ran: True`: this question reaches the edited node.

The last seven lines are the second question.

- Both arms ran `route`, then `hours`. The `loans` step is in neither list.
- The baseline and the candidate give the same answer. The edit is in place, and it made no difference.
- `edited step ran: False` says why. The edited step was not visited.
- The prompt scope line still shows the edited wording. Prompt scope runs the `loans` step directly and never asks the router.
- The hook events agree: `route` and `hours`, twice.

| Question | Path | Baseline and candidate | `visited` |
| --- | --- | --- | --- |
| Can I renew my book? | `route`, `loans` | Differ | `True` |
| When do you open? | `route`, `hours` | Equal | `False` |

**Limit.** Equal answers with `visited` false prove nothing about the edit. To judge an edit to a branch, use inputs that take that branch. Read `visited` before you read the answers.

## 7. Replay a reviewed app with the launcher

In examples 1 to 6 you wrote the comparison yourself with `Experiment`. Nothing checked what you ran. The examples repository also has a stricter path: the replay launcher, `scripts/replay.py`. It is built on the same `Experiment` class, and it adds a reviewed replay profile, the planner and a budget. It needs no change to the app.

### 7.1 Read the two-step chain

The launcher's LangGraph app is `langgraph/standalone/chain.py`. It has two nodes and two model calls. It does not import ContextPlay.

```python
"""Extract a survey time and turn it into a gate instruction."""

import logging
import re
from collections.abc import Callable
from typing import Any

from langchain_core.callbacks import CallbackManagerForLLMRun
from langchain_core.language_models.fake_chat_models import FakeListChatModel
from langchain_core.messages import BaseMessage
from langgraph.graph import END, START, MessagesState, StateGraph
from langsmith import tracing_context


def extract(entry: str) -> str:
    """Read the 24-hour time from a tide board entry."""
    reading = re.fullmatch(r"[^:\n]+ low tide: ((?:[01][0-9]|2[0-3]):[0-5][0-9])\.", entry)
    if reading is None:
        raise ValueError("Expected a tide board entry such as 'North Pier low tide: 06:40.'")
    return reading.group(1)


def write(text: str, instruction: str = "Open the survey gate") -> str:
    """Turn the extracted time into a gate instruction."""
    return f"{instruction} at {text}."


class OfflineModel(FakeListChatModel):
    """Run one local provider inside a native chat model call."""

    provider: Callable[[str], str]

    def _call(
        self,
        messages: list[BaseMessage],
        stop: list[str] | None = None,
        run_manager: CallbackManagerForLLMRun | None = None,
        **kwargs: Any,
    ) -> str:
        return self.provider(messages[-1].text)


def run(entry: str = "North Pier low tide: 06:40.") -> str:
    """Pass the time through graph state into the instruction node."""
    reader = OfflineModel(responses=[], provider=extract)
    writer = OfflineModel(responses=[], provider=write)

    def pick_time(state: MessagesState) -> MessagesState:
        return {"messages": [reader.invoke(state["messages"])]}

    def write_instruction(state: MessagesState) -> MessagesState:
        return {"messages": [writer.invoke([("user", state["messages"][-1].text)])]}

    graph = StateGraph(MessagesState)
    graph.add_node("pick_time", pick_time)
    graph.add_node("write_instruction", write_instruction)
    graph.add_edge(START, "pick_time")
    graph.add_edge("pick_time", "write_instruction")
    graph.add_edge("write_instruction", END)
    answer = graph.compile().invoke({"messages": [("user", entry)]})
    return answer["messages"][-1].text


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    with tracing_context(enabled=False):
        logging.info("%s", run())
```

1. `extract` and `write`. Two ordinary functions that play the part of a model. `extract` reads `06:40` out of the board entry. `write` puts an instruction in front of the time. The default instruction, `Open the survey gate`, is the context you will edit.
2. `OfflineModel`. A real LangChain chat model class. Its `_call` passes the last message to one of those functions.
3. `run`. Builds a reader model and a writer model, two nodes and three edges: start, `pick_time`, `write_instruction`, end.
4. `pick_time`. Calls the reader with the board entry. The reply is `06:40`.
5. `write_instruction`. Calls the writer with one new user message holding only the time. That time is the handoff.

```sh
.venv-langgraph/bin/python langgraph/standalone/chain.py
.venv-langgraph/bin/python scripts/observe.py langgraph langgraph/standalone/chain.py
```

```text
Open the survey gate at 06:40.
Open the survey gate at 06:40.
ContextPlay langgraph · complete · graph=1, model=2 · dropped=0 · run <run id>
```

![Terminal showing this command and its output](screenshots/term-04c14a8e6edc.png)

### 7.2 Read the replay profile

The launcher does not accept any script. It needs a replay profile: a reviewed file that names the script, pins its exact contents, and lists the approved inputs. The chain's profile is `langgraph/standalone/replay.yaml`.

```yaml
# External registration for this reviewed offline app. Recheck the source before changing the pin.
format: two-call-v1
framework: langgraph
script: chain.py
sha256: abbfd45240425d8f5d917bf3c60745573e7e695db34e6098d9c47c00a8df6a7d
packages:
  langgraph: 1.3.3
  langchain-core: 1.9.5
binding: langgraph/writer
root: run
first: extract
writer: write
policy: offline-no-tools
# Only the writer instruction changes. Select a different candidate with --edit.
base: Open the survey gate
draft: Close the survey gate
# Workflow starts at entry. The isolated writer starts at text.
entry: 'North Pier low tide: 06:40.'
text: 06:40
input_pattern: '[A-Za-z -]+ low tide: (?:[01][0-9]|2[0-3]):[0-5][0-9]\.'
text_pattern: (?:[01][0-9]|2[0-3]):[0-5][0-9]
# Saved input lifetime, per-arm deadline and total budget including comparison.
ttl_seconds: 3600
timeout_seconds: 45
max_inferences: 4
```

| Field | Meaning |
| --- | --- |
| `script`, `sha256` | The approved file and the SHA-256 digest of its contents. Change one byte of `chain.py` and it no longer matches. |
| `packages` | The package versions the review covered. |
| `binding` | The name of the place where the writer reads its context: `langgraph/writer`. |
| `root`, `first`, `writer` | The three functions in the script: `run`, `extract` and `write`. |
| `policy` | `offline-no-tools` is the only value the launcher accepts. While an arm runs, the launcher refuses network connections and new processes, and it allows only the three functions named above, in order. |
| `base` | The original instruction. |
| `draft` | The edited instruction. A draft is an edit that has not been approved as the new original. |
| `entry` | The approved input for the whole graph. |
| `text` | The approved input for the writer alone. It is the handoff. |
| `input_pattern`, `text_pattern` | The shapes any replacement input must match. |
| `ttl_seconds` | How long a saved input stays valid. |
| `timeout_seconds` | The deadline for one arm. |
| `max_inferences` | The budget: the most model calls one command may make, comparison included. |

Before anything runs, the launcher asks the planner whether the experiment is allowed. The planner is the small program you installed in setup. It checks the request against the budget and answers with the exact steps to run. If the planner is missing or says no, nothing runs.

### 7.3 Compare the edit in prompt scope

`--compare` runs the baseline arm beside the candidate arm.

```sh
.venv-langgraph/bin/python scripts/replay.py langgraph prompt --compare
```

```text
{
  "format": "two-call-v1",
  "id": "<run id>",
  "binding": "langgraph/writer",
  "scope": "prompt",
  "build": "cd0c182dcab0e9321b5db9a840798a2abb6035852e69e15622eeed6e2a95d5eb",
  "release": "a3823509f0f81b45d82cbd375b081b28545e132a6a7f0f22513358c2dc48a832",
  "draft": "c1d835986573b81ee0ce9e451630b58191df42482789e8d3fa48f4a6248ca645",
  "budget": 2,
  "arms": {
    "baseline": {
      "result": "Open the survey gate at 06:40.",
      "trace": [
        "writer"
      ],
      "inferences": 1,
      "writer_request_sha256": "d253d5c6cec1ad3b6093052d57c7638aa5c38987b978ed13a13b94266ad34a1d",
      "target": "visited",
      "revision": "a3823509f0f81b45d82cbd375b081b28545e132a6a7f0f22513358c2dc48a832"
    },
    "candidate": {
      "result": "Close the survey gate at 06:40.",
      "trace": [
        "writer"
      ],
      "inferences": 1,
      "writer_request_sha256": "2c2a357fa4fcb702421dc9542ccf2448c5c54c82257fd000cc24218ec314f584",
      "target": "visited",
      "revision": "f676009289eacf84824a6e5801fcd38e3fee7eaf6016c55c9ac9a103c98fd8aa"
    }
  }
}
```

![Terminal showing this command and its output](screenshots/term-ba7c0c110cf9.png)

What this shows. Start with the two `result` lines: the baseline says **Open the survey gate at 06:40.** and the candidate says **Close the survey gate at 06:40.**

| Field | Meaning |
| --- | --- |
| `id` | The identifier of this report. It is new each time. |
| `binding` | The call that was edited. |
| `scope` | `prompt`: only the writer ran, with the profile's `text` as its input. |
| `build` | A digest of the profile, the Python version and the SDK version. |
| `release` | A digest of the original context. |
| `draft` | A digest of the edit you tried. |
| `budget` | The model calls the planner approved for this command. Two arms with one call each make 2. |
| `result` | The answer of that arm. |
| `trace` | The steps that ran in that arm, in order. |
| `inferences` | The model calls that arm made. |
| `writer_request_sha256` | The digest of the exact request the writer received. |
| `target` | `visited` means the edited call ran in this arm. |
| `revision` | A digest of the context that arm used. The baseline's equals `release`. |

The `extract` call does not appear. In prompt scope the writer is given `06:40` directly.

### 7.4 Compare the edit in workflow scope

Workflow scope starts from the profile's `entry` and runs the real graph. The report has the same fields, so filter it to the lines that change.

```sh
.venv-langgraph/bin/python scripts/replay.py langgraph workflow --compare | grep -E '"(scope|budget|result|inferences|root|extract|writer|writer_request_sha256)"'
```

```text
  "scope": "workflow",
  "budget": 4,
      "result": "Open the survey gate at 06:40.",
        "root",
        "extract",
        "writer"
      "inferences": 2,
      "writer_request_sha256": "d253d5c6cec1ad3b6093052d57c7638aa5c38987b978ed13a13b94266ad34a1d",
      "result": "Close the survey gate at 06:40.",
        "root",
        "extract",
        "writer"
      "inferences": 2,
      "writer_request_sha256": "2c2a357fa4fcb702421dc9542ccf2448c5c54c82257fd000cc24218ec314f584",
```

![Terminal showing this command and its output](screenshots/term-228a972f96a4.png)

What this shows.

- `"budget": 4`: two arms with two model calls each. That equals the profile's `max_inferences`, so this command uses the whole budget.
- Each `trace` is `root`, `extract`, `writer`. `root` is the script's `run` function, which builds the graph. It is not a model call. `writer` is the report's name for the `write` function.
- `"inferences": 2`: model calls only, so `root` adds none.
- Each `writer_request_sha256` equals the one for the same arm in step 7.3. The writer received exactly the same request whether it ran alone or inside the graph.

Each arm ran in its own process, from a copy of `chain.py` in a temporary directory.

| | `scripts/replay.py` on the chain | `Experiment` in your own file |
| --- | --- | --- |
| Works on | A script with a reviewed replay profile | Any app whose model calls go through `invoke` |
| Change to the app | None | Model calls routed through `invoke` |
| Planner and budget | The planner approves the run and sets the budget | Not used. Nothing limits the number of calls. |
| Arms run in | Separate processes, from a copy of the script | The same process as your file |
| Inputs | Approved in the profile | Whatever you pass |
| Tools | Not supported. Only the two-call shape of `chain.py` can be registered. | Run again in each workflow arm |

**Limit.** Equal digests prove the requests were identical. They say nothing about whether a real model would give a better answer.

## 8. Find the same hooks in the lesson files

The four files directly in `langgraph/` are the repository's own lessons about hooks. They use a second synthetic story, a museum guide, and each prints the kinds of events it recorded. You now know everything they use.

```sh
.venv-langgraph/bin/python langgraph/prompt.py
.venv-langgraph/bin/python langgraph/chain.py
.venv-langgraph/bin/python langgraph/tools.py
.venv-langgraph/bin/python langgraph/team.py
```

```text
Visitor information: Orbit opens at 10:30 in Hall B.
ContextPlay events: task
Visitor information: Orbit opens at 10:30 in Hall B.
ContextPlay events: task, task
Visitor information: Orbit opens at 10:30 in Hall B.
ContextPlay events: tool, task, task
Visitor information: Orbit opens at 10:30 in Hall B.
ContextPlay events: tool, task, task, task
```

![Terminal showing this command and its output](screenshots/term-5bf8d6e429ac.png)

| Lesson | Line to find in the file | Hook | You used it in |
| --- | --- | --- | --- |
| `langgraph/prompt.py` | `capture_node(lesson.observer, "writer", answer)` | `capture_node` on one node | Example 1 |
| `langgraph/chain.py` | `discover(port, "museum")["edges"]` | `discover` as a guard on the graph's shape | Examples 2 and 5 |
| `langgraph/tools.py` | `with lesson.observer.observed("langgraph", "tool", "lookup")` | `observed` inside a tool | Example 3 |
| `langgraph/team.py` | `fork_checkpoint(port, thread)` | `fork_checkpoint` | New, below |

Two of these deserve a closer look.

`discover` as a guard. `langgraph/chain.py` does not print the edges. It compares them with what it expects and stops if they differ.

```python
    port = graph.compile()
    if discover(port, "museum")["edges"] != [{"from": "researcher", "to": "writer", "conditional": False}]:
        raise ValueError("Unexpected handoff")
```

If someone rewires the graph, the lesson stops before a single model call is made. Use this when an edit depends on a handoff.

`fork_checkpoint`. `langgraph/team.py` compiles its graph with a checkpointer, which is LangGraph's store for the state of each thread. It runs the graph once, then copies the finished state.

```python
    port = parent.compile(checkpointer=InMemorySaver())

    async def preview() -> str:
        thread = {"configurable": {"thread_id": lesson.run_id}}
        await port.ainvoke({"text": lesson.exhibit}, thread)
        _, copy = await fork_checkpoint(port, thread)
        return lesson.stage(copy.values["text"])
```

The source of `fork_checkpoint` does this, in order.

1. It reads the current state of the thread you name.
2. It refuses unless that thread has a checkpoint, has no node left to run and is not interrupted. The error is `fork requires an existing completed checkpoint`.
3. It makes a new thread whose identifier starts with `contextplay-fork-`.
4. It writes a deep copy of the state's values to the new thread.
5. It returns the new thread's configuration and its state.

The original thread is only read. The lesson takes the answer from the copy and passes it to `stage`, a stand-in for showing a preview. Look at the lesson's output again: one `tool` event and three `task` events. The graph ran once. If the fork had run the nodes again, there would be eight events. Copying state does not rerun the tool.

| Hook | You give it | It gives you | Runs your nodes | Use it when |
| --- | --- | --- | --- | --- |
| `capture_node(observer, name, function)` | An async node function | The same node, plus one `task` event per run | Yes, when the graph runs | A count is not enough and you want to know which nodes ran, in what order, and whether each finished |
| `observer.observed(framework, kind, name)` | A block of code | One event of the kind you name around that block | It runs the block | Something inside a node matters by itself: a tool call or a retrieval |
| `discover(port, workflow_id)` | A compiled graph | Its nodes and edges as data | No | An edit depends on the graph's shape and you want to check it before anything runs |
| `fork_checkpoint(port, config)` | A compiled graph and a finished thread | A new thread with a copy of the state | No | A run has finished and you want to work from its state without touching its thread. The graph must be compiled with a checkpointer. |

## Try it yourself

Change the wording and the input of the tide chain. The replay launcher takes `--edit` to replace the draft instruction and `--input` to replace the input, for one command only. In prompt scope the input is the writer's input. In workflow scope it is the whole board entry.

```sh
.venv-langgraph/bin/python scripts/replay.py langgraph prompt --input '17:25' --edit 'Inspect the gate' | grep '"result"'
.venv-langgraph/bin/python scripts/replay.py langgraph workflow --input 'North Pier low tide: 17:25.' --edit 'Inspect the gate' --compare | grep '"result"'
```

```text
      "result": "Inspect the gate at 17:25.",
      "result": "Open the survey gate at 17:25.",
      "result": "Inspect the gate at 17:25.",
```

![Terminal showing this command and its output](screenshots/term-e1abc33dd9f7.png)

The first command has no `--compare`, so it prints only the candidate. The second prints the baseline, then the candidate. Nothing was written back to `replay.yaml`.

Offer an input the profile does not approve. The profile's `text_pattern` accepts a 24-hour time and nothing else.

```sh
.venv-langgraph/bin/python scripts/replay.py langgraph prompt --input 'noon' --edit 'Inspect the gate'
```

```text
Experiment refused. Check the pinned script, dependencies, planner, inputs and budget.
```

![Terminal showing this command and its output](screenshots/term-88d1b0fd4580.png)

The refusal comes before any arm starts. No model call was made.

Count what a comparison really did. Run the tool comparison from example 3 under the observation launcher.

```sh
.venv-langgraph/bin/python scripts/observe.py langgraph my-app/tool_cp.py compare > /dev/null
```

```text
ContextPlay langgraph · complete · graph=2, model=6, tool=2 · dropped=0 · run <run id>
```

![Terminal showing this command and its output](screenshots/term-5447caf7ce48.png)

Work the numbers out from step 3.5. Workflow scope ran two graphs, each with two model calls and one tool call. Prompt scope added two model calls and nothing else. That is two graphs, six model calls and two tool calls.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `Experiment refused. Check the pinned script, dependencies, planner, inputs and budget.` on the first replay | `CONTEXTPLAY_PLANNER_EXECUTABLE` is not set in this terminal | Run the `export` line from "Before you begin" again |
| The same refusal after `--input` | The input does not match the profile's pattern | Use a 24-hour `HH:MM` time in prompt scope, or a full board entry in workflow scope |
| `ModuleNotFoundError: No module named 'contextplay'` | The command used `python3`, not the environment | Start the command with `.venv-langgraph/bin/python` |
| `ModuleNotFoundError: No module named 'langgraph.graph'` | Your script is in the examples root, or you ran `python -c` from there, so Python found the local `langgraph/` folder first | Save your script in `my-app/` and run it as `my-app/<name>.py` |
| `ModuleNotFoundError: No module named 'rag'`, or the same for `multi_tools` or `team_tools` | The file with ContextPlay imports the app file, and that file is not saved in `my-app/` yet | Save the app file from sub-step 1 of that example first |
| `Observation setup failed before execution: [Errno 17] File exists` | The `--out` file already exists | Delete it or choose a new name |
| `TypeError: object dict can't be used in 'await' expression` | A node wrapped with `capture_node` is a plain `def` | Declare the node with `async def` |
| `TypeError: No synchronous function provided to "<node>"` | A graph with `async` nodes was started with `invoke` | Start it with `ainvoke` inside `asyncio.run` |
| `ValueError: unknown step or field` | The `Edit` names a step or a field that is not in the release | Use a step and a field that exist in your release dictionary |
| `ValueError: wrong selected step` | In prompt scope, the snapshot's `step` differs from the edit's step | Give the snapshot the same step the edit changes |

More failures and their fixes are in [troubleshooting.md](troubleshooting.md).

## What you learned

- A LangGraph app needs no change to be observed. The launcher counts graph, model and tool entries and records no content.
- Hooks add names. `capture_node` records one `task` event per node run, `observer.observed` records an event around a tool or a retrieval, and `discover` reads the graph's shape without running it.
- To compare an edit in your own graph, you give `Experiment` a release as data, a `render`, an `infer`, and a `workflow` whose model calls go through `invoke`.
- Retrieved text and tool results are context. They reach the model inside the request, and the recorded call shows them.
- Prompt scope runs one model call from a saved input and runs no tools. Workflow scope runs the whole graph once per arm, tools included.
- An edit can change what an agent does, not only what it says. Workflow scope shows that. Prompt scope shows it only on the call that decides.
- In a graph with a branch, `visited` tells you whether the input reached the edited step.
- The replay launcher adds a reviewed profile, the planner and a budget around the same comparison, with no change to the app.

**Limit.** Every model on this page is an offline stand-in, so nothing here measures real model quality. `Experiment` in your own file has no planner and no budget, and workflow scope repeats every tool call and side effect once per arm. The launchers run reviewed scripts in separate processes, which is not a security sandbox.

## Next

- [Examples index](examples-index.md)
- [Create a workspace and replay from the command line](cli-workspace.md)
- [Tour the Studio click by click](studio.md)
- [All pages](README.md)

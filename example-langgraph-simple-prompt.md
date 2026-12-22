# LangGraph simple prompt: one model call

**Do** · Beginner · 20 minutes · Python 3.13 through uv · offline

The survey team wants a reminder before anyone opens North Pier. One LangGraph node makes one model call and drafts it: **Check the tide board before opening North Pier.** Can you see that call, then try new wording for it, while the app's logic stays as it is?

This is the smallest possible graph: one node that makes one model call. The model is an offline stand-in and the data is synthetic. Nothing needs a server, the network or a model key.

## What you will do

- Read and run a one-node graph.
- Observe it with no code change and see **graph=1, model=1**.
- Add a hook so the event carries your own node name, `draft`.
- Compare one edit in prompt scope and see **Check the wind flag before opening North Pier.**

## Before you begin

Do the one-time setup in [Before you begin](example-langgraph.md#before-you-begin) on the LangGraph page. Work in the root of your `contextplay-examples` clone, with `.venv-langgraph` and the `my-app/` folder ready.

## The app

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

## Step by step

Walk through it from the top.

1. The imports. `FakeListChatModel` is a chat model from LangChain that returns answers from a list. `StateGraph`, `START`, `END` and `MessagesState` come from LangGraph. `tracing_context` comes from LangSmith.
2. The model. `FakeListChatModel(responses=[...])` stands in for a real model. It always answers with the one sentence in its list, so the app runs offline.
3. The node. `draft` is a node. A node is a function that receives the graph state and returns an update to it. Here the state is a list of messages. The node calls the model with those messages and adds the model's reply to the list.
4. The graph. `StateGraph(MessagesState)` creates a graph whose state is a list of messages. `add_node("draft", draft)` registers the function under a name. The two `add_edge` lines set the path: start, then `draft`, then end.
5. The run. `graph.compile()` turns the description into something runnable. `.invoke(...)` runs it once with one user message. The answer is the text of the last message in the final state.
6. The entry point. `tracing_context(enabled=False)` turns LangSmith tracing off for this run, even if your shell turns it on. `logging.info` prints the answer.

The one model call is `model.invoke(state["messages"])`. Its context is the message list. Keep that line in mind: it is the line ContextPlay cares about.

## Where ContextPlay comes in

ContextPlay meets this app in two ways. First from outside, with no code change. Then inside, with a few lines.

### With no code change: the launcher

Run the app as it is.

```sh
.venv-langgraph/bin/python langgraph/standalone/prompt.py
```

```text
Check the tide board before opening North Pier.
```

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

What this shows. Line one is the app's own output, unchanged. Line two is the observation summary.

| Part | Meaning |
| --- | --- |
| `langgraph` | The profile you chose. A [profile](glossary.md#observation-and-the-example-runner) here is a reviewed description of what the launcher may look at. This one lives in `scripts/observe.yaml`. |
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

**Limit.** The launcher runs your script once, for real, with its normal permissions. Observation does not make a run safe, and observation alone never enables replay. Replay needs approved inputs.

### In the code: a hook and a comparison

The launcher sees the app from outside. Two things need code inside the app.

- A [hook](glossary.md#observation-and-the-example-runner): a small call in your code that records an event with your own name on it. For LangGraph nodes the hook is `capture_node`.
- A comparison: running a call again with an edit applied. An edit is one changed field of one call's context. Running a call again this way is replay. The SDK class for it is `Experiment`.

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

Compared with `prompt.py`, the new file adds the `asyncio`, `sys` and `SimpleNamespace` imports and the three `contextplay` imports, and drops `logging`. It adds `RELEASE`, `ENTRY`, the stand-in `OfflineModel`, `render`, `infer`, `direct`, `events` and `observer`. `run()` becomes `workflow(entry, invoke)`, with the changes in the table above. The bottom block gains the `compare` branch.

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
7. `events` and `observer`. An `Observer` sends each event to any object with an `offer(event)` method. Here that object appends to a list, so the file can print what was recorded. The `or True` tells the observer the event was accepted.
8. `workflow(entry, invoke)`. The graph from the "after" block. It receives `invoke` as an argument and uses it for the model call.
9. The `else` branch. A normal run: `workflow(ENTRY, direct)`, then one line per recorded event.
10. The `compare` branch. The comparison. You read it in [Try one edit](#try-one-edit).

What does `capture_node` do? Its source in the SDK is short. It returns a new function that LangGraph calls in place of yours. When the node runs, that function asks LangGraph for the current thread, task and checkpoint identifiers. It opens one event of kind `task` with the name you gave. It awaits your function and returns the result unchanged. Then it closes the event with status `complete`, or `error` if your function raised.

## Run it

```sh
.venv-langgraph/bin/python my-app/prompt_cp.py
```

```text
Check the tide board before opening North Pier.
task ['draft'] complete reminder-run
```

What this shows.

- Line one is the answer. It is the same sentence the original app printed.
- Line two is the one event the hook recorded, as kind, path, status and run identifier.

Compare this event with the launcher's event from [With no code change](#with-no-code-change-the-launcher).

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

## Try one edit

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
| `snapshot={"step": "draft", "inputs": ENTRY}` | The input for that call: which step, and what it receives. |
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

This app has one model call, so prompt scope covers all of it. The [RAG page](example-langgraph-rag.md) has a step before the model call, and that is where the second scope starts to matter.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `ModuleNotFoundError: No module named 'contextplay'` | The command used `python3`, not the environment | Start the command with `.venv-langgraph/bin/python` |
| `ModuleNotFoundError: No module named 'langgraph.graph'` | Your script is in the examples root, or you ran `python -c` from there, so Python found the local `langgraph/` folder first | Save your script in `my-app/` and run it as `my-app/<name>.py` |
| `Observation setup failed before execution: [Errno 17] File exists` | The `--out` file already exists | Delete it or choose a new name |
| `TypeError: object dict can't be used in 'await' expression` | A node wrapped with `capture_node` is a plain `def` | Declare the node with `async def` |
| `TypeError: No synchronous function provided to "<node>"` | A graph with `async` nodes was started with `invoke` | Start it with `ainvoke` inside `asyncio.run` |
| `ValueError: unknown step or field` | The `Edit` names a step or a field that is not in the release | Use a step and a field that exist in your release dictionary |
| `ValueError: wrong selected step` | In prompt scope, the snapshot's `step` differs from the edit's step | Give the snapshot the same step the edit changes |

The full table is in [If something went wrong](example-langgraph.md#if-something-went-wrong) on the LangGraph page. More failures and their fixes are in [troubleshooting.md](troubleshooting.md).

## What you learned

- A LangGraph app needs no change to be observed. The launcher counts graph and model entries and records no content.
- `capture_node` around a node records one `task` event per run, with the name you choose and a `complete` or `error` status.
- To compare an edit in your own graph, you give `Experiment` a release as data, a `render`, an `infer`, and a `workflow` whose model calls go through `invoke`.
- Prompt scope ran only the edited call. No node ran and no hook fired. Your `RELEASE` stayed as you wrote it.

**Limit.** The model is a stand-in, so this page measures nothing about real model quality. It shows that the edit reached the request and changed the answer.

## Next

- Next: [RAG: retrieve notes, then answer](example-langgraph-rag.md)
- Previous and setup: [LangGraph in five examples](example-langgraph.md)

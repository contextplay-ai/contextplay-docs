# LangGraph conditional branch: a router picks one node

**Do** · Intermediate · 10 minutes · Python 3.13 through uv · offline

A visitor asks a library help desk, "Can I renew my book?" A first model call decides which node replies. You edit the reply of the `loans` node. Then a second visitor asks, "When do you open?", and the answers come out equal. Did your edit do nothing, or did it never run?

This page is optional. It shows one more graph shape, shorter. A router is a first model call that decides which of two nodes answers. Only one of them runs. The model is an offline stand-in and the facts are synthetic, so nothing needs a server or a model key.

## What you will do

- Read one file with the app, the hooks and the comparison together.
- See both edges leave `route`, both conditional.
- Compare an edit to the `loans` node with a question that reaches it, and with one that does not.
- Read `visited` before you read the answers.

## Before you begin

Do the one-time setup in [Before you begin](example-langgraph.md#before-you-begin) on the LangGraph page. This page uses `capture_node` and `discover` from [the simple prompt](example-langgraph-simple-prompt.md) and [RAG](example-langgraph-rag.md).

## The app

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

## Step by step

Most of the file is the pattern you know from the earlier pages. Walk through the app part from the top.

1. `State`. Three fields: the `question`, the `route` the router chose, and the `answer`.
2. `build(invoke)`. Three async nodes. `route` sends the question to its model call and stores the chosen name. `hours` and `loans` each send one fact to their own model call and store the answer.
3. The edges. Start goes to `route`. A conditional edge goes from `route` to `hours` or `loans`. Both reply nodes go to the end.
4. `workflow(entry, invoke)`. Runs the graph once from the question and returns the answer.

These parts of the app are new.

| Part | What it does |
| --- | --- |
| `FACTS` | Synthetic data. Each reply node hands one fact to its model call. |
| `OfflineModel._call` | For the route instruction it answers `loans` if the question contains "renew", otherwise `hours`. For any other instruction it puts the instruction in front of the text. |
| `add_conditional_edges("route", lambda state: state["route"], ["hours", "loans"])` | The branch. After `route`, LangGraph reads the chosen name from the state and goes to that node. |
| `sys.argv[1]` | Lets you pass a different question on the command line. |

## Where ContextPlay comes in

Here the app and ContextPlay share one file, and there is no version without ContextPlay. The ContextPlay parts are the three `contextplay` imports, `RELEASE`, `render`, `infer`, `events` and `observer`, the `invoke` calls and the three `capture_node` wraps inside `build`, `observer.run()` in `workflow`, and the `Experiment`, `Edit` and `discover` lines in the `__main__` block. These are the ones that are new since the earlier pages.

| Part | What it does |
| --- | --- |
| `RELEASE` | Three steps. `route` decides, `hours` and `loans` reply. |
| `discover(build(None), "help-desk")` | Builds the graph only to read its shape. No node runs, so `invoke` is never called. |
| `Edit("loans", "instruction", "Good news:")` | The edit touches one node of the three. |
| The `alone = ...` line | The same edit in prompt scope, on the `loans` step with its fact as input. |

## Run it

The file runs the comparison every time. Run it with the default question, then with a question the router sends the other way.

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

## Try one edit

The edit is `Edit("loans", "instruction", "Good news:")`, compared in workflow scope and in prompt scope. Read the output from [Run it](#run-it) in two halves.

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

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `ModuleNotFoundError: No module named 'langgraph.graph'` | Your script is in the examples root, or you ran `python -c` from there, so Python found the local `langgraph/` folder first | Save your script in `my-app/` and run it as `my-app/<name>.py` |
| `TypeError: object dict can't be used in 'await' expression` | A node wrapped with `capture_node` is a plain `def` | Declare the node with `async def` |
| `TypeError: No synchronous function provided to "<node>"` | A graph with `async` nodes was started with `invoke` | Start it with `ainvoke` inside `asyncio.run` |
| `ValueError: unknown step or field` | The `Edit` names a step or a field that is not in the release | Use a step and a field that exist in your release dictionary |
| `ValueError: wrong selected step` | In prompt scope, the snapshot's `step` differs from the edit's step | Give the snapshot the same step the edit changes |

The full table is in [If something went wrong](example-langgraph.md#if-something-went-wrong) on the LangGraph page.

## What you learned

- In a graph with a branch, `visited` tells you whether the input reached the edited step.
- Equal answers with `visited` false prove nothing about the edit. Choose inputs that take the edited branch.
- Prompt scope runs the edited step directly and never asks the router.
- `discover` shows a branch as conditional edges before anything runs.

## Next

- Next: [Replay a reviewed app with the launcher](example-langgraph-launcher.md)
- Previous: [Two agents with four tools](example-langgraph-multi-agent.md)
- All LangGraph pages: [LangGraph in five examples](example-langgraph.md)

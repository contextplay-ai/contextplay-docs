# LangGraph: edit one side of a branch

**Do** · Extra · 10 minutes · Python 3.11 or later, an Anthropic or OpenAI key · needs network

Your help desk has two desks. A router reads the question and picks one: hours or tickets. You edit the instruction of the tickets desk, ask "When does Orbit open?", and both answers come out the same. Is the edit useless, or did it never run?

Check that before you compare answers. ContextPlay tells you for each run whether it reached the step you edited.

[![A router sends the question to the hours desk or to the tickets desk. The edited instruction is on the tickets desk only](diagrams/example-branch.svg)](diagrams/example-branch.svg)

You write one file. Each run of it makes eight short model calls, billed to your own key.

## 1. Set up

If you did another LangGraph level, keep its folder and terminal and go to step 2. After another framework, open a new terminal first.

```sh
mkdir museum-langgraph
cd museum-langgraph
python3 -m venv .venv
.venv/bin/python -m pip install contextplay==0.1.0 langgraph==1.3.3 langchain==1.7.0 \
  langchain-anthropic==1.9.3 langchain-openai==1.8.11
export ANTHROPIC_API_KEY="paste-your-key-here"
```

To use OpenAI, replace the last line with these two:

```sh
export OPENAI_API_KEY="paste-your-key-here"
export MODEL="openai:gpt-6.3-astra"
```

[Choose a model and set up your key](example-real-models.md) covers other models, cost and data retention.

## 2. Write one instruction per step

Create a file named `branch.py`. Every Python block on this page goes into it, in order.

```python
import os

from langchain.chat_models import init_chat_model
from langgraph.graph import START, StateGraph
from typing_extensions import TypedDict

from contextplay import Edit, Experiment

model = init_chat_model(os.environ.get("MODEL", "anthropic:claude-opus-5-6"))

RELEASE = {
    "route": {"instruction": "Which desk should answer? Reply with one word: hours or tickets."},
    "hours": {"instruction": "Orbit opens at 10:30 in Hall B. Reply in one sentence."},
    "tickets": {"instruction": "An adult ticket costs 12 euros. Reply in one sentence."},
}
```

`RELEASE` tells ContextPlay which instructions it may change. The app has three steps: `route` picks a desk, and `hours` and `tickets` each answer one kind of question.

## 3. Connect ContextPlay

```python
def render(step, recipe, inputs):
    return [
        {"role": "system", "content": recipe["instruction"]},
        {"role": "user", "content": inputs},
    ]


def infer(step, request):
    return model.invoke(request).text
```

- `render` builds the request from a step's instruction and an input.
- `infer` sends the request. It is the only place in this file that calls the model.

## 4. Build the graph with its branch

```python
class State(TypedDict):
    question: str
    answer: str


def workflow(question, invoke):
    def pick(state):
        choice = invoke("route", state["question"]).lower()
        return "tickets" if "tickets" in choice else "hours"

    def hours(state):
        return {"answer": invoke("hours", state["question"])}

    def tickets(state):
        return {"answer": invoke("tickets", state["question"])}

    graph = StateGraph(State)
    graph.add_node("hours", hours)
    graph.add_node("tickets", tickets)
    graph.add_conditional_edges(START, pick, ["hours", "tickets"])
    return graph.compile().invoke({"question": question})["answer"]
```

`pick` is the router. It asks the model for one word and returns the name of a node. `add_conditional_edges` sends the question to that node, so only one of the two desks answers.

The ContextPlay lines are the three `invoke` calls that start with a step name. `invoke` is the function ContextPlay gives to `workflow`. The router's call goes through it too, so ContextPlay knows which way the run went. The last line, `graph.compile().invoke(...)`, is LangGraph's own.

## 5. Ask one question for each side

```python
edit = Edit("tickets", "instruction", RELEASE["tickets"]["instruction"] + " Start with 'Today:'.")
experiment = Experiment(RELEASE, render, infer, workflow)
for question in ("What does an adult ticket cost?", "When does Orbit open?"):
    print(question)
    for arm, run in experiment.run("workflow", edit, entry=question, compare=True).items():
        steps = " > ".join(call["step"] for call in run["calls"])
        print(f"  {arm:10}{steps}, reached the edited step: {run['visited']}")
        print(f"  {'':10}{run['result']}")
```

The edit changes the tickets desk only. `"workflow"` runs the whole graph from the question, twice: `baseline` with your current instructions, `candidate` with the edited one. The first question should go to the edited desk. The second should not.

`run["calls"]` lists the steps that ran, in order. `run["visited"]` is `True` when the run reached the edited step.

Run the file:

```sh
.venv/bin/python branch.py
```

```text
What does an adult ticket cost?
  baseline  route > tickets, reached the edited step: True
            An adult ticket costs 12 euros.
  candidate route > tickets, reached the edited step: True
            Today: An adult ticket costs 12 euros.
When does Orbit open?
  baseline  route > hours, reached the edited step: False
            Orbit opens at 10:30 in Hall B.
  candidate route > hours, reached the edited step: False
            Orbit opens at 10:30 in Hall B.
```

This output comes from a scripted test model, so your wording will differ. **Check** the `reached the edited step` part first. Compare the two answers only where it says `True`.

## What happened

| Question | Path | Reached the edit | What the answers tell you |
| --- | --- | --- | --- |
| Adult ticket | `route`, `tickets` | Yes | The edit works: `candidate` starts with "Today:" |
| Orbit | `route`, `hours` | No | Nothing about the edit, because it never ran |

Equal answers can mean two things: the edit changed nothing, or the run took the other side. `visited` tells you which. To test an edit to one side of a branch, use questions that go to that side.

**Limit.** With a live model the router is a model call too. The two runs can go different ways for the same question, although nobody edited the router. Compare the paths before you compare the answers.

## If it does not match

- **`Anthropic authentication failed: no API key or authorization credentials were provided`**, or **`Missing credentials`** with OpenAI: the key is not set in this terminal. Run the `export` lines again.
- **Both questions go to `hours`**: the router did not answer with the word `tickets`. Print `run["calls"][0]["response"]` to see what it said.
- **`unknown step or field`**: the first two arguments of `Edit` must be names from `RELEASE`, such as `"tickets"` and `"instruction"`.

## Next

- [All five LangGraph examples](example-langgraph.md)
- [Replay a whole workflow](replay-workflow.md)
- [Use ContextPlay in your own app](your-own-app.md)

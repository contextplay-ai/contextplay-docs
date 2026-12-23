# LangGraph: one prompt

**Do** · Level 1 of 5 · 10 minutes · Python 3.11 or later, an Anthropic or OpenAI key · needs network

A visitor asks the museum help desk, "When does Orbit open?" Your LangGraph app answers in one sentence. Now you want every answer to start with "Today:". Does one extra sentence in the instruction do that, and does anything else change?

Find out by asking the same saved question twice: once with the current instruction, once with the edited one.

[![One saved question goes to the current instruction and to the edited instruction, and gives a baseline answer and a candidate answer](diagrams/example-simple-prompt.svg)](diagrams/example-simple-prompt.svg)

You write one file. Each run of it makes three short model calls, billed to your own key.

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

## 2. Write the instruction you want to change

Create a file named `simple_prompt.py`. Every Python block on this page goes into it, in order.

```python
import os

from langchain.chat_models import init_chat_model
from langgraph.graph import START, StateGraph
from typing_extensions import TypedDict

from contextplay import Edit, Experiment

model = init_chat_model(os.environ.get("MODEL", "anthropic:claude-opus-5-6"))

INSTRUCTION = "You run a museum help desk. Orbit opens at 10:30 in Hall B. Reply in one sentence."
RELEASE = {"reply": {"instruction": INSTRUCTION}}
```

`INSTRUCTION` is the text you may know as the system prompt. `RELEASE` tells ContextPlay which instruction it may change. It has one entry for each model step, and this app has one step, named `reply`.

## 3. Connect ContextPlay

ContextPlay needs three small functions from you: `render`, `infer` and, in the next step, `workflow`.

```python
def render(step, recipe, inputs):
    return [
        {"role": "system", "content": recipe["instruction"]},
        {"role": "user", "content": inputs},
    ]


def infer(step, request):
    return model.invoke(request).text
```

- `render` builds the request from an instruction and an input. `recipe` holds the current instruction or the edited one.
- `infer` sends the request. It is the only place in this file that calls the model.

## 4. Build the graph

```python
class State(TypedDict):
    question: str
    answer: str


def workflow(question, invoke):
    def reply(state):
        return {"answer": invoke("reply", state["question"])}

    graph = StateGraph(State)
    graph.add_node("reply", reply)
    graph.add_edge(START, "reply")
    return graph.compile().invoke({"question": question})["answer"]
```

`workflow` builds an ordinary graph with one node and runs it. ContextPlay calls `workflow` for you and passes in `invoke`. You use `invoke` in one line, where a direct model call would be: `invoke("reply", state["question"])`. ContextPlay then saves the question, calls your `render` and `infer`, saves the answer and returns it to the node.

## 5. Run the app once

```python
experiment = Experiment(RELEASE, render, infer, workflow)
first = experiment.run("workflow", entry="When does Orbit open?")["candidate"]
print("app       ", first["result"])
```

`"workflow"` runs the whole graph. A single run is always named `candidate`, even without an edit. Afterwards `first["calls"]` holds the one saved call: its step, input, request and response. It stays in memory. ContextPlay writes no file.

## 6. Change the instruction and compare

```python
edit = Edit("reply", "instruction", INSTRUCTION + " Start with 'Today:'.")
saved = first["calls"][0]
for arm, run in experiment.run("prompt", edit, snapshot=saved, compare=True).items():
    print(f"{arm:10} {run['result']}")
```

`Edit` names the step, the field and its new text. `"prompt"` asks the model the saved question again without running the graph. `compare=True` asks twice: `baseline` uses the current instruction and `candidate` uses the edited one. Each of the two is called an arm.

Run the file:

```sh
.venv/bin/python simple_prompt.py
```

```text
app        Orbit opens at 10:30 in Hall B.
baseline   Orbit opens at 10:30 in Hall B.
candidate  Today: Orbit opens at 10:30 in Hall B.
```

These lines come from a scripted test model, so your wording will differ. **Check** that only `candidate` starts with `Today:`, and that the time and the hall are the same in all three.

## What happened

`app` ran the whole graph. That is workflow scope. `baseline` and `candidate` each repeated the one saved call, and nothing else ran. That is prompt scope.

In the output above, the extra sentence changed the start of the answer and nothing else. It is the only difference between the last two requests. To keep the edit, copy the new sentence into `INSTRUCTION` and put your next idea in `Edit`. ContextPlay never changes your file.

With one prompt, you could also call the model twice yourself. ContextPlay helps most when a search, a tool or another agent comes before the call. It has the input saved, so none of that runs again.

**Limit.** A live model can word the same answer differently each time. Run the comparison a few times before you decide.

## If it does not match

- **`Anthropic authentication failed: no API key or authorization credentials were provided`**, or **`Missing credentials`** with OpenAI: the key is not set in this terminal. Run the `export` lines again.
- **`NameError`**: a Python block is missing or out of order.
- **Every answer starts with `Today:`**: the new sentence is already in `INSTRUCTION`. Take it out there, or put another idea in `Edit`.

## See the same edit in Studio

![ContextPlay Studio with the one-step museum workflow: the edited instruction and the baseline and candidate answers](screenshots/studio-museum-simple-prompt.png)

Studio is ContextPlay's web interface, and it runs on your own machine. This is the same question and edit there, offline and with a scripted model. Studio runs its own copy of the workflow, not your Python file, so its call counts differ. [Open the museum workflows in Studio](studio-museum.md) shows how to get this screen.

## Next

- [LangGraph: answer from your documents](example-langgraph-rag.md) adds a search before the model call.
- [All five LangGraph examples](example-langgraph.md)
- [Use ContextPlay in your own app](your-own-app.md)

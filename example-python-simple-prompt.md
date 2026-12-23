# Plain Python: one prompt

**Do** · Level 1 of 5 · 10 minutes · Python 3.11 or later, an Anthropic key · needs network

A visitor asks the museum help desk, "When does Orbit open?" Your app sends the question to Claude and gets one sentence back. Now you want every answer to start with "Today:". Does one extra sentence in the instruction do that, and does anything else change?

Find out by asking the same saved question twice: once with the current instruction, once with the edited one.

[![One saved question goes to the current instruction and to the edited instruction, and gives a baseline answer and a candidate answer](diagrams/example-simple-prompt.svg)](diagrams/example-simple-prompt.svg)

You write one file. Each run of it makes three short model calls, billed to your own key.

## 1. Set up

If you did another plain Python level, keep its folder and terminal and go to step 2. After another framework, open a new terminal first.

```sh
mkdir museum-python
cd museum-python
python3 -m venv .venv
.venv/bin/python -m pip install contextplay==0.1.0 anthropic==2.25.0
export ANTHROPIC_API_KEY="paste-your-key-here"
```

These pages use Claude. To use OpenAI, start from the [LangChain examples](example-langchain.md), which take either provider.

[Choose a model and set up your key](example-real-models.md) covers other models, cost and data retention.

## 2. Write the instruction you want to change

Create a file named `simple_prompt.py`. Every Python block on this page goes into it, in order.

```python
import os

import anthropic

from contextplay import Edit, Experiment

INSTRUCTION = "You run a museum help desk. Orbit opens at 10:30 in Hall B. Reply in one sentence."
RELEASE = {"reply": {"instruction": INSTRUCTION}}
```

`INSTRUCTION` is the text you may know as the system prompt. `RELEASE` tells ContextPlay which instruction it may change. It has one entry for each model step, and this app has one step, named `reply`.

## 3. Connect ContextPlay

ContextPlay needs three small functions from you: `render`, `infer` and, in the next step, `workflow`.

```python
client = anthropic.Anthropic()
MODEL = os.environ.get("MODEL", "claude-opus-5-6")


def render(step, recipe, inputs):
    return {"system": recipe["instruction"], "messages": [{"role": "user", "content": inputs}]}


def infer(step, request):
    response = client.messages.create(model=MODEL, max_tokens=16000, **request)
    return "".join(block.text for block in response.content if block.type == "text")
```

- `render` builds the request from an instruction and an input. `recipe` holds the current instruction or the edited one.
- `infer` sends the request. It is the only place in this file that calls the model.

`client` reads your key from `ANTHROPIC_API_KEY`. Claude replies with a list of blocks, and some hold its hidden reasoning. The last line keeps the text. `max_tokens` is the limit for one reply, reasoning included.

## 4. Write the app

```python
def workflow(question, invoke):
    return invoke("reply", question)
```

`workflow` is your app: one question in, one answer out. ContextPlay calls it for you and passes in `invoke`, which stands where a direct model call would be. ContextPlay then saves the question, calls your `render` and `infer`, saves the answer and returns it. In a larger app, the rest of your code goes into `workflow` too.

## 5. Run the app once

```python
experiment = Experiment(RELEASE, render, infer, workflow)
first = experiment.run("workflow", entry="When does Orbit open?")["candidate"]
print("app       ", first["result"])
```

`"workflow"` runs the whole app. A single run is always named `candidate`, even without an edit. Afterwards `first["calls"]` holds the one saved call: its step, input, request and response. It stays in memory. ContextPlay writes no file.

## 6. Change the instruction and compare

```python
edit = Edit("reply", "instruction", INSTRUCTION + " Start with 'Today:'.")
saved = first["calls"][0]
for arm, run in experiment.run("prompt", edit, snapshot=saved, compare=True).items():
    print(f"{arm:10} {run['result']}")
```

`Edit` names the step, the field and its new text. `"prompt"` asks the model the saved question again without running the rest of the app. `compare=True` asks twice: `baseline` uses the current instruction and `candidate` uses the edited one. Each of the two is called an arm.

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

`app` ran the whole app. That is workflow scope. `baseline` and `candidate` each repeated the one saved call, and nothing else ran. That is prompt scope.

In the output above, the extra sentence changed the start of the answer and nothing else. It is the only difference between the last two requests. To keep the edit, copy the new sentence into `INSTRUCTION` and put your next idea in `Edit`. ContextPlay never changes your file.

With one prompt, you could also call the model twice yourself. ContextPlay helps most when a search, a tool or another agent comes before the call. It has the input saved, so none of that runs again.

**Limit.** A live model can word the same answer differently each time. Run the comparison a few times before you decide.

## If it does not match

- **`Could not resolve authentication method`**: the key is not set in this terminal. Run the `export` line again.
- **A `404` error that names a model**: `MODEL` is still set in this terminal from another framework's page, or your account cannot use that model. Run `unset MODEL`, or set it to a model you can use. **Not verified here.** This comes from the Claude API documentation, not from a run.
- **`NameError`**: a Python block is missing or out of order.
- **Every answer starts with `Today:`**: the new sentence is already in `INSTRUCTION`. Take it out there, or put another idea in `Edit`.

## See the same edit in Studio

![ContextPlay Studio with the one-step museum workflow: the edited instruction and the baseline and candidate answers](screenshots/studio-museum-simple-prompt.png)

Studio is ContextPlay's web interface, and it runs on your own machine. This is the same question and edit there, offline and with a scripted model. Studio runs its own copy of the workflow, not your Python file, so its call counts differ. [Open the museum workflows in Studio](studio-museum.md) shows how to get this screen.

## Next

- [Plain Python: answer from your documents](example-python-rag.md) adds a search before the model call.
- [All five plain Python examples](example-python.md)
- [Use ContextPlay in your own app](your-own-app.md)

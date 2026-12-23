# Google ADK: one prompt

**Do** · Level 1 of 5 · 10 minutes · Python 3.11 or later, an Anthropic or OpenAI key · needs network

A visitor asks the museum help desk, "When does Orbit open?" Your Google ADK app answers in one sentence. Now you want every answer to start with "Today:". Does one extra sentence in the instruction do that, and does anything else change?

Find out by asking the same saved question twice: once with the current instruction, once with the edited one.

[![One saved question goes to the current instruction and to the edited instruction, and gives a baseline answer and a candidate answer](diagrams/example-simple-prompt.svg)](diagrams/example-simple-prompt.svg)

You write one file. Each run of it makes three short model calls, billed to your own key.

## 1. Set up

If you did another Google ADK level, keep its folder and terminal and go to step 2. After another framework, open a new terminal first.

```sh
mkdir museum-adk
cd museum-adk
python3 -m venv .venv
.venv/bin/python -m pip install contextplay==0.1.0 google-adk==2.16.1 litellm==1.114.2
export ANTHROPIC_API_KEY="paste-your-key-here"
```

To use OpenAI, replace the last line with these two:

```sh
export OPENAI_API_KEY="paste-your-key-here"
export MODEL="openai/gpt-6.3-astra"
```

These pages use LiteLLM, because one line of code then works for both Claude and OpenAI. [Choose a model and set up your key](example-real-models.md) covers other models, cost and data retention.

## 2. Write the instruction you want to change

Create a file named `simple_prompt.py`. Every Python block on this page goes into it, in order.

```python
import asyncio
import logging
import os

import litellm
from google.adk.agents import LlmAgent
from google.adk.models.lite_llm import LiteLlm
from google.adk.runners import InMemoryRunner

from contextplay import Edit, Experiment

litellm.suppress_debug_info = True  # hide its help texts
logging.getLogger("LiteLLM").setLevel(logging.ERROR)  # hide its notes about event loops
model = LiteLlm(os.environ.get("MODEL", "anthropic/claude-opus-5-6"))

INSTRUCTION = "You run a museum help desk. Orbit opens at 10:30 in Hall B. Reply in one sentence."
RELEASE = {"reply": {"instruction": INSTRUCTION}}
```

`INSTRUCTION` is the text you may know as the system prompt. `RELEASE` tells ContextPlay which instruction it may change. It has one entry for each model step, and this app has one step, named `reply`. The two lines above `model` keep LiteLLM's own messages out of your output.

## 3. Connect ContextPlay

ContextPlay needs three small functions from you: `render`, `infer` and, in the next step, `workflow`. `text` is a helper that reads an answer.

```python
def render(step, recipe, inputs):
    inputs.append_instructions([recipe["instruction"]])
    return inputs


def infer(step, request):
    async def ask():
        async for response in model.generate_content_async(request):
            return response

    return asyncio.run(ask())


def text(response):
    return "".join(part.text for part in response.content.parts if part.text and not part.thought)
```

- `render` builds the request from an instruction and an input. ADK has already prepared the request, so `render` only adds the instruction to it. `recipe` holds the current instruction or the edited one.
- `infer` sends the request. It is the only place in this file that calls the model. ADK's model call is asynchronous, so `asyncio.run` waits for the answer.
- `text` joins the words of an answer and leaves out the model's hidden reasoning.

## 4. Build the agent

```python
def workflow(question, invoke):
    async def through_contextplay(callback_context, llm_request):
        return await asyncio.to_thread(invoke, "reply", llm_request)

    agent = LlmAgent(name="reply", model=model, before_model_callback=through_contextplay)
    events = asyncio.run(InMemoryRunner(agent).run_debug(question, quiet=True))
    return text(events[-1])
```

This is an ordinary ADK agent with one extra argument: `before_model_callback`. When ADK is ready to call the model:

1. ADK prepares the request and hands it to the callback.
2. The callback passes it to `invoke`, the function ContextPlay gives to `workflow`.
3. `invoke` saves the request, calls your `render` and `infer`, and saves the answer.
4. The callback returns that answer. ADK uses it and does not call the model itself.

Three more things to know:

- The agent has no `instruction`, because `render` adds it. In your own app, move that text to `RELEASE`. [If your app looks different](example-adk.md#if-your-app-looks-different) lists what else to look for.
- `asyncio.to_thread` is there because ADK is asynchronous and `invoke` is not.
- `run_debug` is ADK's short way to ask one question. It returns a list of events, and the last one holds the answer.

## 5. Run the app once

```python
experiment = Experiment(RELEASE, render, infer, workflow)
first = experiment.run("workflow", entry="When does Orbit open?")["candidate"]
print("app       ", first["result"])
```

`"workflow"` runs the whole agent. A single run is always named `candidate`, even without an edit. Afterwards `first["calls"]` holds the one saved call: its step, input, request and response. It stays in memory. ContextPlay writes no file.

## 6. Change the instruction and compare

```python
edit = Edit("reply", "instruction", INSTRUCTION + " Start with 'Today:'.")
saved = {"step": "reply", "inputs": first["calls"][0]["inputs"]}
for arm, run in experiment.run("prompt", edit, snapshot=saved, compare=True).items():
    print(f"{arm:10} {text(run['result'])}")
```

`Edit` names the step, the field and its new text. `saved` is the step and the input it received. `"prompt"` asks the model the saved question again without running the agent. `compare=True` asks twice: `baseline` uses the current instruction and `candidate` uses the edited one. Each of the two is called an arm.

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

`app` ran the whole agent. That is workflow scope. `baseline` and `candidate` each repeated the one saved call, and nothing else ran. That is prompt scope.

In the output above, the extra sentence changed the start of the answer and nothing else. It is the only difference between the last two requests. To keep the edit, copy the new sentence into `INSTRUCTION` and put your next idea in `Edit`. ContextPlay never changes your file.

With one prompt, you could also call the model twice yourself. ContextPlay helps most when a search, a tool or another agent comes before the call. It has the input saved, so none of that runs again.

**Limit.** A live model can word the same answer differently each time. Run the comparison a few times before you decide.

## If it does not match

- **`Missing Anthropic API Key`**, or **`Missing credentials`** with OpenAI: the key is not set in this terminal. Run the `export` lines again.
- **`LLM Provider NOT provided`**: the model name needs a slash after the provider, as in `openai/gpt-6.3-astra`.
- **`NameError`**: a Python block is missing or out of order.
- **Every answer starts with `Today:`**: the new sentence is already in `INSTRUCTION`. Take it out there, or put another idea in `Edit`.

## See the same edit in Studio

![ContextPlay Studio with the one-step museum workflow: the edited instruction and the baseline and candidate answers](screenshots/studio-museum-simple-prompt.png)

Studio is ContextPlay's web interface, and it runs on your own machine. This is the same question and edit there, offline and with a scripted model. Studio runs its own copy of the workflow, not your Python file, so its call counts differ. [Open the museum workflows in Studio](studio-museum.md) shows how to get this screen.

## Next

- [Google ADK: answer from your documents](example-adk-rag.md) adds a search before the model call.
- [All five Google ADK examples](example-adk.md)
- [Use ContextPlay in your own app](your-own-app.md)

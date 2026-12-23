# CrewAI: one prompt

**Do** · Level 1 of 5 · 10 minutes · Python 3.11 to 3.13 (CrewAI does not support 3.14 or later), an Anthropic or OpenAI key · needs network

A visitor asks the museum help desk, "When does Orbit open?" Your CrewAI app answers in one sentence. Now you want every answer to start with "Today:". Does one extra sentence in the instruction do that, and does anything else change?

Find out by asking the same saved question twice: once with the current instruction, once with the edited one.

[![One saved question goes to the current instruction and to the edited instruction, and gives a baseline answer and a candidate answer](diagrams/example-simple-prompt.svg)](diagrams/example-simple-prompt.svg)

You write one file. Each run of it makes three short model calls, billed to your own key.

## 1. Set up

If you did another CrewAI level, keep its folder and terminal and go to step 2. After another framework, open a new terminal first.

CrewAI does not support Python 3.14 or later. If `python3 --version` prints 3.14 or higher, write `python3.13` in place of `python3` below.

```sh
mkdir museum-crewai
cd museum-crewai
python3 -m venv .venv
.venv/bin/python -m pip install contextplay==0.1.0 "crewai[anthropic]==1.15.52"
export CREWAI_TRACING_ENABLED=false
export ANTHROPIC_API_KEY="paste-your-key-here"
```

To use OpenAI, replace the last line with these two:

```sh
export OPENAI_API_KEY="paste-your-key-here"
export MODEL="openai/gpt-6.3-astra"
```

The `CREWAI_TRACING_ENABLED` line turns off a question. Without it, CrewAI pauses on a first run and asks `View trace? [y/N]`.

[Choose a model and set up your key](example-real-models.md) covers other models, cost and data retention.

## 2. Write the instruction you want to change

Create a file named `simple_prompt.py`. Every Python block on this page goes into it, in order.

```python
import logging
import os
from typing import Any

from crewai import LLM, Agent, BaseLLM, Crew, Task

from contextplay import Edit, Experiment

logging.getLogger("crewai").setLevel(logging.ERROR)  # hide its notes about token counting
# GPT-6 needs OpenAI's Responses API for tools. Claude ignores this setting.
llm = LLM(model=os.environ.get("MODEL", "anthropic/claude-opus-5-6"), api="responses")

INSTRUCTION = "Orbit opens at 10:30 in Hall B. Reply in one sentence."
RELEASE = {"reply": {"instruction": INSTRUCTION}}
```

`INSTRUCTION` is the part of the system prompt you want to test. CrewAI writes the rest from the agent's `role`, `goal` and `backstory`. `RELEASE` tells ContextPlay which instruction it may change. It has one entry for each model step, and this app has one step, named `reply`.

## 3. Connect ContextPlay

ContextPlay needs three small functions from you: `render`, `infer` and, in step 5, `workflow`.

```python
def render(step, recipe, inputs):
    system, *turns = inputs["messages"]
    system["content"] += "\n\n" + recipe["instruction"]
    return {"messages": [system, *turns], "tools": inputs["tools"]}


def infer(step, request):
    return llm.call(request["messages"], tools=request["tools"])
```

- `render` builds the request from an instruction and an input. `recipe` holds the current instruction or the edited one. The input is what CrewAI prepared: its messages, and its tools if there are any. CrewAI writes the first message itself, to describe the agent. `render` adds your instruction to the end of it.
- `infer` sends the request. It is the only place in this file that calls the model.

## 4. Pass CrewAI's model calls to ContextPlay

```python
class ThroughContextPlay(BaseLLM):
    """The model that CrewAI sees. It hands every call to ContextPlay."""

    step: str
    invoke: Any
    context_window_size: int = 200_000  # without it CrewAI assumes 4096 and cuts long tool results

    def supports_function_calling(self):  # without it CrewAI describes tools in the prompt text
        return True

    def call(self, messages, tools=None, **_):
        return self.invoke(self.step, {"messages": messages, "tools": tools})
```

CrewAI calls the model itself, somewhere inside `kickoff`. You have no line to change there, so you give CrewAI this small class. CrewAI takes it for a model and runs `call` for every request. `call` hands the messages and tools to `invoke`, the function ContextPlay gives to `workflow`. ContextPlay saves them, calls your `render` and `infer`, saves the answer and returns it to CrewAI.

The class is the same on all five levels. Its two settings, the window size and `supports_function_calling`, matter once an agent has tools.

## 5. Build the crew

```python
def workflow(question, invoke):
    desk = Agent(
        role="Museum help desk",
        goal="Answer the visitor's question",
        backstory="You work at the front desk.",
        llm=ThroughContextPlay(model=llm.model, step="reply", invoke=invoke),
    )
    task = Task(description=question, expected_output="A reply to the visitor", agent=desk)
    return Crew(agents=[desk], tasks=[task]).kickoff().raw
```

`workflow` builds an ordinary crew with one agent and one task, and runs it. ContextPlay calls `workflow` for you and passes in `invoke`. One line belongs to ContextPlay: `llm=ThroughContextPlay(...)`. It stands where `llm=llm` would be. It names the step, `reply`, and passes `invoke` on. CrewAI requires a `model` name here, but the `llm` in `infer` decides which model answers.

## 6. Run the app once

```python
experiment = Experiment(RELEASE, render, infer, workflow)
first = experiment.run("workflow", entry="When does Orbit open?")["candidate"]
print("app       ", first["result"])
```

`"workflow"` runs the whole crew. A single run is always named `candidate`, even without an edit. Afterwards `first["calls"]` holds the one saved call: its step, input, request and response. It stays in memory. ContextPlay writes no file. The request starts with this message. CrewAI wrote the first two lines, and `render` added your instruction:

```text
You are Museum help desk. You work at the front desk.
Your personal goal is: Answer the visitor's question

Orbit opens at 10:30 in Hall B. Reply in one sentence.
```

## 7. Change the instruction and compare

```python
edit = Edit("reply", "instruction", INSTRUCTION + " Start with 'Today:'.")
saved = first["calls"][0]
for arm, run in experiment.run("prompt", edit, snapshot=saved, compare=True).items():
    print(f"{arm:10} {run['result']}")
```

`Edit` names the step, the field and its new text. `"prompt"` asks the model the saved question again without running the crew. `compare=True` asks twice: `baseline` uses the current instruction and `candidate` uses the edited one. Each of the two is called an arm.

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

`app` ran the whole crew. That is workflow scope. `baseline` and `candidate` each repeated the one saved call, and nothing else ran. That is prompt scope.

In the output above, the extra sentence changed the start of the answer and nothing else. It is the only difference between the last two requests. To keep the edit, copy the new sentence into `INSTRUCTION` and put your next idea in `Edit`. ContextPlay never changes your file.

With one prompt, you could also call the model twice yourself. ContextPlay helps most when a search, a tool or another agent comes before the call. It has the input saved, so none of that runs again.

**Limit.** A live model can word the same answer differently each time. Run the comparison a few times before you decide.

## If it does not match

- **`ANTHROPIC_API_KEY is required for model 'claude-opus-5-6' but is not set`**: the key is not set in this terminal. Run the `export` lines again. You do not need the `.env` file that the message suggests.
- **`OPENAI_API_KEY is required for model`**: with Claude, `MODEL` is left over from another framework, so run `unset MODEL`. With OpenAI, the key is not set.
- **`IndexError: list index out of range`**: ContextPlay saved no call. Check that the agent has `llm=ThroughContextPlay(...)`.
- **`NameError`**: a Python block is missing or out of order.
- **Every answer starts with `Today:`**: the new sentence is already in `INSTRUCTION`. Take it out there, or put another idea in `Edit`.

## See the same edit in Studio

![ContextPlay Studio with the one-step museum workflow: the edited instruction and the baseline and candidate answers](screenshots/studio-museum-simple-prompt.png)

Studio is ContextPlay's web interface, and it runs on your own machine. This is the same question and edit there, offline and with a scripted model. Studio runs its own copy of the workflow, not your Python file, so its call counts differ. [Open the museum workflows in Studio](studio-museum.md) shows how to get this screen.

## Next

- [CrewAI: answer from your documents](example-crewai-rag.md) adds a search before the model call.
- [All five CrewAI examples](example-crewai.md)
- [Use ContextPlay in your own app](your-own-app.md)

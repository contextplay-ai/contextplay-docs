# CrewAI: one agent with one tool

**Do** · Level 3 of 5 · 15 minutes · Python 3.11 to 3.13 (CrewAI does not support 3.14 or later), an Anthropic or OpenAI key · needs network

A visitor asks, "When does Orbit open today?" The model cannot know, so it asks for a tool. Your code looks up the time, and the model writes the answer. You want the answer to name the hall first. Can you test that without running the tool again?

Yes. ContextPlay saves what each model call received, including the tool's result. You replay only the last call, the one that writes the answer.

[![The tool runs once. Its result goes to the current instruction and to the edited instruction, and gives a baseline answer and a candidate answer](diagrams/example-one-tool.svg)](diagrams/example-one-tool.svg)

You write one file. The run shown below made four model calls. The model decides when to use its tool, so yours can make more or fewer. Each call is billed to your own key.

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

## 2. Write the tool

Create a file named `one_tool.py`. Every Python block on this page goes into it, in order.

```python
import logging
import os
from typing import Any

from crewai import LLM, Agent, BaseLLM, Crew, Task
from crewai.tools import tool

from contextplay import Edit, Experiment

TIMES = {"orbit": "Orbit opens at 10:30 in Hall B."}


@tool
def get_opening_time(exhibit: str) -> str:
    """Return today's opening time and hall for one exhibit."""
    print(f"  tool: get_opening_time({exhibit})")
    return TIMES.get(exhibit.lower(), "No exhibit has that name.")
```

A tool is a function the model may ask for. The model reads the docstring to decide when. The `print` line lets you see each time the tool really runs.

## 3. Write the instruction you want to change

```python
logging.getLogger("crewai").setLevel(logging.ERROR)  # hide its notes about token counting
# GPT-6 needs OpenAI's Responses API for tools. Claude ignores this setting.
llm = LLM(model=os.environ.get("MODEL", "anthropic/claude-opus-5-6"), api="responses")

INSTRUCTION = "Look up times with your tool. Reply in one sentence."
RELEASE = {"desk": {"instruction": INSTRUCTION}}
```

`RELEASE` tells ContextPlay which instruction it may change. The agent is one step, named `desk`.

## 4. Connect ContextPlay

```python
def render(step, recipe, inputs):
    system, *turns = inputs["messages"]
    system["content"] += "\n\n" + recipe["instruction"]
    return {"messages": [system, *turns], "tools": inputs["tools"]}


def infer(step, request):
    return llm.call(request["messages"], tools=request["tools"])
```

- `render` builds the request from an instruction and what CrewAI prepared: the conversation so far and the agent's tools. `recipe` holds the current instruction or the edited one. The first message is CrewAI's own description of the agent. `render` adds your instruction to the end of it.
- `infer` sends the request. It is the only place in this file that calls the model. It returns a sentence, or a list of the tools the model asks for.

## 5. Pass CrewAI's model calls to ContextPlay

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

The two settings tell CrewAI that this model reads long inputs and can ask for tools.

## 6. Build the agent

```python
def workflow(question, invoke):
    desk = Agent(
        role="Museum help desk",
        goal="Answer the visitor's question",
        backstory="You work at the front desk.",
        tools=[get_opening_time],
        llm=ThroughContextPlay(model=llm.model, step="desk", invoke=invoke),
    )
    task = Task(description=question, expected_output="A reply to the visitor", agent=desk)
    return Crew(agents=[desk], tasks=[task]).kickoff().raw
```

`kickoff` runs CrewAI's usual agent loop. It calls the model. If the model asks for a tool, CrewAI runs it and calls the model again. If not, the task is done.

One line belongs to ContextPlay: `llm=ThroughContextPlay(...)`. It stands where `llm=llm` would be. Each model call in the loop goes through it and is saved. CrewAI requires a `model` name here, but the `llm` in `infer` decides which model answers.

## 7. Run the agent once

```python
experiment = Experiment(RELEASE, render, infer, workflow)
first = experiment.run("workflow", entry="When does Orbit open today?")["candidate"]
print("app       ", first["result"])
```

A single run is always named `candidate`, even without an edit. `first["calls"]` now holds every model call the agent made. In the first one the model asked for the tool. In the last one it read the tool's result and wrote the answer.

## 8. Replay only the last call

```python
saved = first["calls"][-1]
edit = Edit("desk", "instruction", INSTRUCTION + " Name the hall before the time.")
for arm, run in experiment.run("prompt", edit, snapshot=saved, compare=True).items():
    print(f"{arm:10} {run['result']}")
```

`saved` holds the conversation right before the final answer: the question, the tool request and the tool's result. `"prompt"` sends it to the model twice: `baseline` uses the current instruction and `candidate` uses the edited one.

You pass in the whole saved call, and ContextPlay checks it first. It rebuilds the request from the saved input and your current instruction. If the result differs from the saved request, it refuses the replay. So you never compare against a request your app did not send.

Run the file:

```sh
.venv/bin/python one_tool.py
```

```text
  tool: get_opening_time(Orbit)
app        Orbit opens at 10:30 in Hall B.
baseline   Orbit opens at 10:30 in Hall B.
candidate  Go to Hall B: Orbit opens at 10:30.
```

The answers come from a scripted test model, so your wording will differ. **Check** two things: the `tool:` line appears above `app` and never below it, and `candidate` names the hall first.

## What happened

| Line | Scope | Model calls | Tool runs |
| --- | --- | ---: | ---: |
| `app` | `"workflow"` | 2 | 1 |
| `baseline` | `"prompt"` | 1 | 0 |
| `candidate` | `"prompt"` | 1 | 0 |

The replay did not touch your tool. That matters when a tool is slow, costs money or sends something. To keep the edit, copy the new sentence into `INSTRUCTION` and put your next idea in `Edit`.

**Limit.** This tests how the agent writes its answer. It does not test whether the edited instruction would still make the agent ask for the tool. Level 4 tests that.

A live model can word an answer differently each time, so run the comparison a few times before you decide.

## If it does not match

- **`ANTHROPIC_API_KEY is required for model 'claude-opus-5-6' but is not set`**: the key is not set in this terminal. Run the `export` lines again. You do not need the `.env` file that the message suggests.
- **`OPENAI_API_KEY is required for model`**: with Claude, `MODEL` is left over from another framework, so run `unset MODEL`. With OpenAI, the key is not set.
- **`IndexError: list index out of range`**: ContextPlay saved no call. Check that the agent has `llm=ThroughContextPlay(...)`.
- **`baseline` or `candidate` shows a list with `get_opening_time` in it**: the model asked for the tool again. A prompt replay makes one call and runs no tool. Run the file again.
- **No `tool:` line appears**: the model answered without looking. Check the docstring and the instruction against steps 2 and 3.

## See the same edit in Studio

![ContextPlay Studio with the one-tool museum workflow: the saved tool result, the edited instruction and both answers](screenshots/studio-museum-one-tool.png)

Studio is ContextPlay's web interface, and it runs on your own machine. This is the same question and edit there, offline and with a scripted model. Studio runs its own copy of the workflow, not your Python file, so its call counts differ. [Open the museum workflows in Studio](studio-museum.md) shows how to get this screen.

## Next

- [CrewAI: one agent with several tools and reasoning](example-crewai-many-tools.md) compares whole runs, tool choices included.
- [All five CrewAI examples](example-crewai.md)
- [Replay one call](replay-one-call.md)

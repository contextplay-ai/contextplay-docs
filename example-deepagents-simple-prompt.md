# Deep Agents: one prompt

**Do** · Level 1 of 5 · 10 minutes · Python 3.11 or later, an Anthropic or OpenAI key · needs network

A visitor asks the museum help desk, "When does Orbit open?" Your deep agent answers in one sentence. Now you want every answer to start with "Today:". Does one extra sentence in the instruction do that, and does anything else change?

Find out by asking the same saved question twice: once with the current instruction, once with the edited one.

[![One saved question goes to the current instruction and to the edited instruction, and gives a baseline answer and a candidate answer](diagrams/example-simple-prompt.svg)](diagrams/example-simple-prompt.svg)

You write one file. Each run of it makes three model calls, or more if the model tries one of the agent's built-in tools. Each call is billed to your own key. Deep Agents also sends the definitions of its built-in tools with every call, about 10,000 characters.

## 1. Set up

If you did another Deep Agents level, keep its folder and terminal and go to step 2. After another framework, open a new terminal first.

```sh
mkdir museum-deepagents
cd museum-deepagents
python3 -m venv .venv
.venv/bin/python -m pip install contextplay==0.1.0 deepagents==0.7.53 \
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

from deepagents import create_deep_agent
from langchain.agents.middleware import wrap_model_call
from langchain.chat_models import init_chat_model
from langchain_core.utils.function_calling import convert_to_openai_tool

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
    system = {"role": "system", "content": recipe["instruction"]}
    return {"messages": [system, *inputs["messages"]], "tools": inputs["tools"]}


def infer(step, request):
    return model.bind_tools(request["tools"]).invoke(request["messages"])
```

- `render` builds the request from an instruction and an input. `recipe` holds the current instruction or the edited one. The input holds the messages and the agent's tools.
- `infer` tells the model which tools the agent has and sends the messages. It is the only place in this file that calls the model.

## 4. Build the agent

```python
def workflow(question, invoke):
    @wrap_model_call
    def through_contextplay(request, handler):
        tools = [convert_to_openai_tool(each) for each in request.tools]
        return invoke("reply", {"messages": request.messages, "tools": tools})

    agent = create_deep_agent(model, middleware=[through_contextplay])
    state = agent.invoke({"messages": [{"role": "user", "content": question}]})
    return state["messages"][-1].text
```

`create_deep_agent` builds an agent that brings its own tools. They read, write and search files that live in the agent's memory, not on your disk. One more, `task`, starts a helper agent. This question needs none of them.

The agent makes the model call, so you have no `model.invoke` line to change. You add a middleware instead: a function that sits between the agent and the model. `@wrap_model_call` hands every model call to `through_contextplay`, and that function passes the messages and the tools to `invoke`. ContextPlay calls `workflow` for you and passes in `invoke`. The line with `invoke("reply", ...)` is the one place where ContextPlay joins in: it saves the messages and the tools, calls your `render` and `infer`, saves the answer and returns it to the agent.

Three details:

- `convert_to_openai_tool` writes a tool down as plain data: its name, its description and its inputs. That is all a model sees of a tool, so ContextPlay can save this list and send the same one again. Despite the name, it works for Claude too.
- The agent gets no `system_prompt`. `render` adds the instruction, so ContextPlay can change it.
- `handler` would call the model directly. `infer` does that here, so `handler` stays unused.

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
    print(f"{arm:10} {run['result'].text}")
```

`Edit` names the step, the field and its new text. `saved` holds the question and the tools from the first run. `"prompt"` sends them to the model again without running the agent. `compare=True` asks twice: `baseline` uses the current instruction and `candidate` uses the edited one. Each of the two is called an arm.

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

- **`Anthropic authentication failed: no API key or authorization credentials were provided`**, or **`Missing credentials`** with OpenAI: the key is not set in this terminal. Run the `export` lines again.
- **`NameError`**: a Python block is missing or out of order.
- **`IndexError: list index out of range`**: ContextPlay saved no call. Check that `create_deep_agent` has `middleware=[through_contextplay]`.
- **`baseline` or `candidate` shows no answer**: the model asked for one of the agent's built-in tools. A prompt replay makes one call and runs no tool. Run the file again.
- **Every answer starts with `Today:`**: the new sentence is already in `INSTRUCTION`. Take it out there, or put another idea in `Edit`.
- **`CanonicalizationError`**: `saved` holds more than the step and its inputs. Copy its line from step 6 again.

## See the same edit in Studio

![ContextPlay Studio with the one-step museum workflow: the edited instruction and the baseline and candidate answers](screenshots/studio-museum-simple-prompt.png)

Studio is ContextPlay's web interface, and it runs on your own machine. This is the same question and edit there, offline and with a scripted model. Studio runs its own copy of the workflow, not your Python file, so its call counts differ. [Open the museum workflows in Studio](studio-museum.md) shows how to get this screen.

## Next

- [Deep Agents: answer from your documents](example-deepagents-rag.md) adds a search before the model call.
- [All five Deep Agents examples](example-deepagents.md)
- [Use ContextPlay in your own app](your-own-app.md)

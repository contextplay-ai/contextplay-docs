# Deep Agents: one agent with one tool

**Do** · Level 3 of 5 · 15 minutes · Python 3.11 or later, an Anthropic or OpenAI key · needs network

A visitor asks, "When does Orbit open today?" The model cannot know, so it asks for a tool. Your code looks up the time, and the model writes the answer. You want the answer to name the hall first. Can you test that without running the tool again?

Yes. ContextPlay saves what each model call received, including the tool's result. You replay only the last call, the one that writes the answer.

[![The tool runs once. Its result goes to the current instruction and to the edited instruction, and gives a baseline answer and a candidate answer](diagrams/example-one-tool.svg)](diagrams/example-one-tool.svg)

You write one file. The run shown below made four model calls. The model decides when to use its tool, so yours can make more or fewer. Each call is billed to your own key. Deep Agents also sends the definitions of its built-in tools with every call, about 10,000 characters.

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

## 2. Write the tool

Create a file named `one_tool.py`. Every Python block on this page goes into it, in order.

```python
import os

from deepagents import create_deep_agent
from langchain.agents.middleware import wrap_model_call
from langchain.chat_models import init_chat_model
from langchain.messages import AIMessage
from langchain.tools import tool
from langchain_core.utils.function_calling import convert_to_openai_tool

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
model = init_chat_model(os.environ.get("MODEL", "anthropic:claude-opus-5-6"))

INSTRUCTION = "You run a museum help desk. Look up times with your tool. Reply in one sentence."
RELEASE = {"desk": {"instruction": INSTRUCTION}}
```

`RELEASE` tells ContextPlay which instruction it may change. The agent is one step, named `desk`.

## 4. Connect ContextPlay

```python
def render(step, recipe, inputs):
    system = {"role": "system", "content": recipe["instruction"]}
    return {"messages": [system, *inputs["messages"]], "tools": inputs["tools"]}


def infer(step, request):
    return model.bind_tools(request["tools"]).invoke(request["messages"])
```

- `render` puts the instruction in front of the conversation so far and passes the agent's tools on. `recipe` holds the current instruction or the edited one.
- `infer` tells the model which tools the agent has and sends the messages. It is the only place in this file that calls the model. It returns the whole message, because the message may ask for a tool.

## 5. Build the agent

```python
def workflow(question, invoke):
    @wrap_model_call
    def through_contextplay(request, handler):
        tools = [convert_to_openai_tool(each) for each in request.tools]
        return invoke("desk", {"messages": request.messages, "tools": tools})

    agent = create_deep_agent(model, [get_opening_time], middleware=[through_contextplay])
    state = agent.invoke({"messages": [{"role": "user", "content": question}]})
    return state["messages"][-1].text
```

`create_deep_agent` builds an agent with your tool and a few of its own. Those are for helper agents and for files, which it keeps in memory and not on your disk. The agent calls the model. If the model asks for a tool, the agent runs it and calls the model again. If not, the agent is done.

The agent makes the model calls, so you have no `model.invoke` line to change. You add a middleware instead: a function that sits between the agent and the model. `@wrap_model_call` hands every model call to `through_contextplay`, and that function passes the messages and the tools to `invoke`, which ContextPlay gives to `workflow`. This is the one place where ContextPlay joins in. Each pass through it saves one call.

Three details:

- `convert_to_openai_tool` writes a tool down as plain data: its name, its description and its inputs. ContextPlay can save this list and send the same one again. Despite the name, it works for Claude too.
- The agent gets no `system_prompt`. `render` adds the instruction, so ContextPlay can change it.
- `handler` would call the model directly. `infer` does that here, so `handler` stays unused.

## 6. Run the agent once

```python
experiment = Experiment(RELEASE, render, infer, workflow)
first = experiment.run("workflow", entry="When does Orbit open today?")["candidate"]
print("app       ", first["result"])
```

A single run is always named `candidate`, even without an edit. `first["calls"]` now holds every model call the agent made. In the first one the model asked for the tool. In the last one it read the tool's result and wrote the answer.

## 7. Replay only the last call

The saved turns can hold the model's hidden reasoning, even if you never asked for it. That reasoning belongs to the instruction it was written under. Under another one, Claude can refuse it with an error and OpenAI drops it without one. So take it out first:

```python
def plain(messages):
    """Keep what each turn said and which tools it called. Drop the hidden reasoning."""
    return [
        AIMessage(turn.text, tool_calls=turn.tool_calls) if isinstance(turn, AIMessage) else turn
        for turn in messages
    ]
```

Then replay the call:

```python
last_call = first["calls"][-1]["inputs"]
saved = {"step": "desk", "inputs": {**last_call, "messages": plain(last_call["messages"])}}
edit = Edit("desk", "instruction", INSTRUCTION + " Name the hall before the time.")
for arm, run in experiment.run("prompt", edit, snapshot=saved, compare=True).items():
    print(f"{arm:10} {run['result'].text}")
```

`saved` keeps the tools of the last call and its conversation: the question, the tool request and the tool's result. `"prompt"` sends them to the model twice: `baseline` uses the current instruction and `candidate` uses the edited one. `infer` returned a whole message, so the code prints its `.text`.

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

- **`Anthropic authentication failed: no API key or authorization credentials were provided`**, or **`Missing credentials`** with OpenAI: the key is not set in this terminal. Run the `export` lines again.
- **`IndexError: list index out of range`**: ContextPlay saved no call. Check that `create_deep_agent` has `middleware=[through_contextplay]`.
- **A `400` error that mentions a `thinking` block**: the saved turns still hold hidden reasoning. Check that `saved` uses `plain(...)`.
- **`CanonicalizationError`**: `saved` holds more than the step and its input. Copy its line from step 7 again.
- **`baseline` or `candidate` shows no answer**: the model asked for the tool again. A prompt replay makes one call and runs no tool. Run the file again.
- **No `tool:` line appears**: the model answered without looking. Check the docstring and the instruction against steps 2 and 3.

## See the same edit in Studio

![ContextPlay Studio with the one-tool museum workflow: the saved tool result, the edited instruction and both answers](screenshots/studio-museum-one-tool.png)

Studio is ContextPlay's web interface, and it runs on your own machine. This is the same question and edit there, offline and with a scripted model. Studio runs its own copy of the workflow, not your Python file, so its call counts differ. [Open the museum workflows in Studio](studio-museum.md) shows how to get this screen.

## Next

- [Deep Agents: one agent with several tools and reasoning](example-deepagents-many-tools.md) compares whole runs, tool choices included.
- [All five Deep Agents examples](example-deepagents.md)
- [Replay one call](replay-one-call.md)

# Google ADK: one agent with one tool

**Do** · Level 3 of 5 · 15 minutes · Python 3.11 or later, an Anthropic or OpenAI key · needs network

A visitor asks, "When does Orbit open today?" The model cannot know, so it asks for a tool. Your code looks up the time, and the model writes the answer. You want the answer to name the hall first. Can you test that without running the tool again?

Yes. ContextPlay saves what each model call received, including the tool's result. You replay only the last call, the one that writes the answer.

[![The tool runs once. Its result goes to the current instruction and to the edited instruction, and gives a baseline answer and a candidate answer](diagrams/example-one-tool.svg)](diagrams/example-one-tool.svg)

You write one file. The run shown below made four model calls. The model decides when to use its tool, so yours can make more or fewer. Each call is billed to your own key.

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

## 2. Write the tool

Create a file named `one_tool.py`. Every Python block on this page goes into it, in order.

```python
import asyncio
import logging
import os

import litellm
from google.adk.agents import LlmAgent
from google.adk.models.lite_llm import LiteLlm
from google.adk.runners import InMemoryRunner

from contextplay import Edit, Experiment

TIMES = {"orbit": "Orbit opens at 10:30 in Hall B."}


def get_opening_time(exhibit: str) -> str:
    """Return today's opening time and hall for one exhibit."""
    print(f"  tool: get_opening_time({exhibit})")
    return TIMES.get(exhibit.lower(), "No exhibit has that name.")
```

ADK takes a plain function as a tool. The model reads the docstring to decide when to ask for it. The `print` line lets you see each time the tool really runs.

## 3. Write the instruction you want to change

```python
litellm.suppress_debug_info = True  # hide its help texts
logging.getLogger("LiteLLM").setLevel(logging.ERROR)  # hide its notes about event loops
model = LiteLlm(os.environ.get("MODEL", "anthropic/claude-opus-5-6"))

INSTRUCTION = "You run a museum help desk. Look up times with your tool. Reply in one sentence."
RELEASE = {"desk": {"instruction": INSTRUCTION}}
```

`RELEASE` tells ContextPlay which instruction it may change. The agent is one step, named `desk`. The two lines above `model` keep LiteLLM's own messages out of your output.

## 4. Connect ContextPlay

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

- `render` adds the instruction to the request. `recipe` holds the current instruction or the edited one. ADK has already prepared the rest: the conversation so far and the tool.
- `infer` sends the request. It is the only place in this file that calls the model. It returns the whole response, because the response may ask for a tool. ADK's model call is asynchronous, so `asyncio.run` waits for it.
- `text` joins the words of a response and leaves out the model's hidden reasoning.

## 5. Build the agent

```python
def workflow(question, invoke):
    async def through_contextplay(callback_context, llm_request):
        return await asyncio.to_thread(invoke, "desk", llm_request)

    agent = LlmAgent(
        name="desk",
        model=model,
        tools=[get_opening_time],
        before_model_callback=through_contextplay,
    )
    events = asyncio.run(InMemoryRunner(agent).run_debug(question, quiet=True))
    return text(events[-1])
```

This is an ordinary ADK agent. ADK calls the model. If the model asks for a tool, ADK runs it and calls the model again with the result. If not, the run ends. The agent has no `instruction`, because `render` adds it.

One argument belongs to ContextPlay: `before_model_callback`. For each model call:

1. ADK prepares the request and hands it to the callback.
2. The callback passes it to `invoke`, the function ContextPlay gives to `workflow`.
3. `invoke` saves the request, calls your `render` and `infer`, and saves the answer.
4. The callback returns that answer. ADK uses it and does not call the model itself.

`asyncio.to_thread` is there because ADK is asynchronous and `invoke` is not.

## 6. Run the agent once

```python
experiment = Experiment(RELEASE, render, infer, workflow)
first = experiment.run("workflow", entry="When does Orbit open today?")["candidate"]
print("app       ", first["result"])
```

A single run is always named `candidate`, even without an edit. `first["calls"]` now holds every model call the agent made. In the first one the model asked for the tool. In the last one it read the tool's result and wrote the answer.

## 7. Replay only the last call

With Claude, the saved turns can hold the model's hidden reasoning, even if you never asked for it. That reasoning belongs to the instruction it was written under, and Claude can refuse it with an error under another one. So take it out first:

```python
def plain(request):
    """Keep what each turn said and which tools it called. Drop the hidden reasoning."""
    for turn in request.contents:
        turn.parts = [part for part in turn.parts if not part.thought]
    return request
```

Then replay the call:

```python
last_call = first["calls"][-1]
saved = {"step": "desk", "inputs": plain(last_call["inputs"])}
edit = Edit("desk", "instruction", INSTRUCTION + " Name the hall before the time.")
for arm, run in experiment.run("prompt", edit, snapshot=saved, compare=True).items():
    print(f"{arm:10} {text(run['result'])}")
```

`saved` is the conversation right before the final answer: the question, the tool request and the tool's result. `"prompt"` sends it to the model twice: `baseline` uses the current instruction and `candidate` uses the edited one.

`saved` holds only the step and its input. ContextPlay accepts a whole saved call only if its request is plain text, lists and dictionaries. This one is an ADK request object.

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

- **`Missing Anthropic API Key`**, or **`AuthenticationError: OpenAIException`** with OpenAI: the key is not set in this terminal, or OpenAI refused it. Run the `export` lines again.
- **`LLM Provider NOT provided`**: the model name needs a slash after the provider, as in `openai/gpt-6.3-astra`.
- **A `BadRequestError` that mentions a `thinking` block**: the saved turns still hold hidden reasoning. Check that `saved` uses `plain(...)`.
- **`CanonicalizationError`**: `saved` holds more than the step and its input. Copy its line from step 7 again.
- **`baseline` or `candidate` shows no answer**: the model asked for the tool again. A prompt replay makes one call and runs no tool. Run the file again.
- **No `tool:` line appears**: the model answered without looking. Check the docstring and the instruction against steps 2 and 3.

## See the same edit in Studio

![ContextPlay Studio with the one-tool museum workflow: the saved tool result, the edited instruction and both answers](screenshots/studio-museum-one-tool.png)

Studio is ContextPlay's web interface, and it runs on your own machine. This is the same question and edit there, offline and with a scripted model. Studio runs its own copy of the workflow, not your Python file, so its call counts differ. [Open the museum workflows in Studio](studio-museum.md) shows how to get this screen.

## Next

- [Google ADK: one agent with several tools and reasoning](example-adk-many-tools.md) compares whole runs, tool choices included.
- [All five Google ADK examples](example-adk.md)
- [Replay one call](replay-one-call.md)

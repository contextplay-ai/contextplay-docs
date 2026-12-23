# Plain Python: one agent with one tool

**Do** · Level 3 of 5 · 15 minutes · Python 3.11 or later, an Anthropic key · needs network

A visitor asks, "When does Orbit open today?" The model cannot know, so it asks for a tool. Your code looks up the time, and the model writes the answer. You want the answer to name the hall first. Can you test that without running the tool again?

Yes. ContextPlay saves what each model call received, including the tool's result. You replay only the last call, the one that writes the answer.

[![The tool runs once. Its result goes to the current instruction and to the edited instruction, and gives a baseline answer and a candidate answer](diagrams/example-one-tool.svg)](diagrams/example-one-tool.svg)

You write one file. The run shown below made four model calls. The model decides when to use its tool, so yours can make more or fewer. Each call is billed to your own key.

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

## 2. Write the tool

Create a file named `one_tool.py`. Every Python block on this page goes into it, in order.

```python
import os

import anthropic

from contextplay import Edit, Experiment

TIMES = {"orbit": "Orbit opens at 10:30 in Hall B."}


def get_opening_time(exhibit):
    print(f"  tool: get_opening_time({exhibit})")
    return TIMES.get(exhibit.lower(), "No exhibit has that name.")


TOOLS = [
    {
        "name": "get_opening_time",
        "description": "Return today's opening time and hall for one exhibit.",
        "input_schema": {
            "type": "object",
            "properties": {"exhibit": {"type": "string"}},
            "required": ["exhibit"],
        },
    }
]


def run_tool(call):
    result = get_opening_time(**call["input"])
    return {"type": "tool_result", "tool_use_id": call["id"], "content": result}
```

A tool is a function the model may ask for. `TOOLS` tells the model its name, what it does and what it takes. The model reads the description to decide when to ask. `run_tool` runs the function and wraps the result for Claude. The `print` line lets you see each time the tool really runs.

## 3. Write the instruction you want to change

```python
INSTRUCTION = "You run a museum help desk. Look up times with your tool. Reply in one sentence."
RELEASE = {"desk": {"instruction": INSTRUCTION}}
```

`RELEASE` tells ContextPlay which instruction it may change. The agent is one step, named `desk`.

## 4. Connect ContextPlay

```python
client = anthropic.Anthropic()
MODEL = os.environ.get("MODEL", "claude-opus-5-6")


def render(step, recipe, inputs):
    return {"system": recipe["instruction"], "tools": TOOLS, "messages": inputs}


def infer(step, request):
    response = client.messages.create(model=MODEL, max_tokens=16000, **request)
    return [block.to_dict() for block in response.content]
```

- `render` builds the request: the instruction, the tools and the conversation so far. `recipe` holds the current instruction or the edited one.
- `infer` sends the request. It is the only place in this file that calls the model. It returns every block of the reply, because one of them may ask for a tool.

`client` reads your key from `ANTHROPIC_API_KEY`. Claude replies with a list of blocks: hidden reasoning, text and tool requests. `to_dict()` makes each one a plain dictionary, so you can save it and send it back unchanged.

## 5. Build the agent

```python
def text_of(blocks):
    return "".join(block["text"] for block in blocks if block["type"] == "text")


def workflow(question, invoke):
    messages = [{"role": "user", "content": question}]
    while True:
        reply = invoke("desk", messages)
        messages.append({"role": "assistant", "content": reply})
        calls = [block for block in reply if block["type"] == "tool_use"]
        if not calls:
            return text_of(reply)
        messages.append({"role": "user", "content": [run_tool(call) for call in calls]})
```

This is the usual agent loop. It asks the model. If the reply asks for tools, the loop runs them, sends all the results back in one turn and asks again. If not, the reply is the answer.

Each reply goes back exactly as it came, hidden reasoning included. Claude continues from it.

One line belongs to ContextPlay: `invoke("desk", messages)`. `invoke` is the function ContextPlay gives to `workflow`. Each pass through it saves one call.

If your app uses the SDK's `tool_runner`, write this loop in its place. The runner calls the model and your tools by itself, so ContextPlay cannot save each call.

## 6. Run the agent once

```python
experiment = Experiment(RELEASE, render, infer, workflow)
first = experiment.run("workflow", entry="When does Orbit open today?")["candidate"]
print("app       ", first["result"])
```

A single run is always named `candidate`, even without an edit. `first["calls"]` now holds every model call the agent made. In the first one the model asked for the tool. In the last one it read the tool's result and wrote the answer.

## 7. Replay only the last call

The saved turns can hold Claude's hidden reasoning, even if you never asked for it. That reasoning belongs to the instruction it was written under. Under another one, Claude can refuse it with an error. So take it out first:

```python
def plain(messages):
    """Keep what each turn said and which tools it called. Drop the hidden reasoning."""
    hidden = ("thinking", "redacted_thinking")
    turns = []
    for turn in messages:
        if turn["role"] == "assistant":
            turn = {**turn, "content": [b for b in turn["content"] if b["type"] not in hidden]}
        turns.append(turn)
    return turns
```

Then replay the call:

```python
last_call = first["calls"][-1]
saved = {"step": "desk", "inputs": plain(last_call["inputs"])}
edit = Edit("desk", "instruction", INSTRUCTION + " Name the hall before the time.")
for arm, run in experiment.run("prompt", edit, snapshot=saved, compare=True).items():
    print(f"{arm:10} {text_of(run['result'])}")
```

`saved` is the conversation right before the final answer: the question, the tool request and the tool's result. `"prompt"` sends it to the model twice: `baseline` uses the current instruction and `candidate` uses the edited one.

`last_call` also holds the request that was sent, hidden reasoning included. ContextPlay refuses a saved call whose input no longer matches its request. So `saved` takes only the step and the cleaned input.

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

- **`Could not resolve authentication method`**: the key is not set in this terminal. Run the `export` line again.
- **A `404` error that names a model**: `MODEL` is still set in this terminal from another framework's page, or your account cannot use that model. Run `unset MODEL`, or set it to a model you can use. **Not verified here.** This comes from the Claude API documentation, not from a run.
- **A `400` error that mentions `thinking` blocks**: the saved turns still hold hidden reasoning. Check that `saved` uses `plain(...)`.
- **`original request cannot be reconstructed`**: `saved` still holds the recorded request. Give it `step` and `inputs` only.
- **`baseline` or `candidate` shows no answer**: the model asked for the tool again. A prompt replay makes one call and runs no tool. Run the file again.
- **No `tool:` line appears**: the model answered without looking. Check the description and the instruction against steps 2 and 3.

## See the same edit in Studio

![ContextPlay Studio with the one-tool museum workflow: the saved tool result, the edited instruction and both answers](screenshots/studio-museum-one-tool.png)

Studio is ContextPlay's web interface, and it runs on your own machine. This is the same question and edit there, offline and with a scripted model. Studio runs its own copy of the workflow, not your Python file, so its call counts differ. [Open the museum workflows in Studio](studio-museum.md) shows how to get this screen.

## Next

- [Plain Python: one agent with several tools and reasoning](example-python-many-tools.md) compares whole runs, tool choices included.
- [All five plain Python examples](example-python.md)
- [Replay one call](replay-one-call.md)

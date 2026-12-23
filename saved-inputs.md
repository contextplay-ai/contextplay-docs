# Save a call and replay it later

**Do** · Beginner · 15 minutes · Python 3.11 or later, an Anthropic key · needs network

Yesterday your app gave a weak answer. Today you want to try a better instruction on exactly the same input. But the program has ended, and the saved call went with it.

So write the call to a file. This page saves one call as JSON, loads it in a later run and replays it with an edit. Then it shows what happens when somebody has changed the file.

The first run makes four short model calls, billed to your own key. Each later run makes two.

## 1. Set up

If you did another guide or a plain Python example, keep its folder and terminal and go to step 2. After a framework example, open a new terminal first.

```sh
mkdir museum
cd museum
python3 -m venv .venv
.venv/bin/python -m pip install contextplay==0.1.0 anthropic==2.25.0
export ANTHROPIC_API_KEY="paste-your-key-here"
```

[Choose a model and set up your key](example-real-models.md) covers other models, cost and data retention.

## 2. Write the app

Create a file named `saved_inputs.py`. The Python blocks in steps 2 to 5 go into it, in order.

```python
import json
import os
from pathlib import Path

import anthropic

from contextplay import Edit, Experiment

client = anthropic.Anthropic()
MODEL = os.environ.get("MODEL", "claude-opus-5-6")

GUIDE = (
    "The museum opens at 10:00 and closes at 17:00. Orbit opens at 10:30 in Hall B. "
    "The cafe in Hall A serves lunch from 12:00."
)

RELEASE = {
    "find": {"instruction": "Look up the time and the hall. Use one sentence."},
    "answer": {"instruction": "Write one friendly reply from the notes. Leave no fact out."},
}
```

This is a museum help desk with two model calls. `find` looks up a fact in the guide. `answer` turns the fact into a reply. `RELEASE` holds their instructions, the texts ContextPlay may change.

```python
def render(step, recipe, inputs):
    return {
        "system": recipe["instruction"],
        "messages": [{"role": "user", "content": inputs}],
    }


def infer(step, request):
    reply = client.messages.create(model=MODEL, max_tokens=16000, **request)
    return "".join(block.text for block in reply.content if block.type == "text")


def workflow(question, invoke):
    fact = invoke("find", f"Guide: {GUIDE}\nQuestion: {question}")
    return invoke("answer", f"Question: {question}\nNotes: {fact}")
```

`render` builds a request, `infer` sends it, and `workflow` makes the two calls. [Use ContextPlay in your own app](your-own-app.md) explains these functions one by one.

## 3. Save the call

```python
experiment = Experiment(RELEASE, render, infer, workflow)
file = Path("saved_call.json")
if not file.exists():
    first = experiment.run("workflow", entry="When does Orbit open?")["candidate"]
    file.write_text(json.dumps(first["calls"][-1], indent=2))
    print("saved     ", file)
```

The first time, this runs the app and writes its last call to `saved_call.json`. After that the file is there, so the app does not run again.

The call holds its step, input, request and answer, and a fingerprint of your instructions. [Replay one call](replay-one-call.md) shows one and explains every field.

## 4. Load it and replay it

```python
saved = json.loads(file.read_text())
edit = Edit("answer", "instruction", RELEASE["answer"]["instruction"] + " Start with 'Today:'.")
for arm, run in experiment.run("prompt", edit, snapshot=saved, compare=True).items():
    print(f"{arm:10} {run['result']}")
```

Pass the loaded call as `snapshot`, as if it had never left memory. `Edit` names the step, the field and its new text. `baseline` uses the current instruction and `candidate` uses the edited one.

## 5. Change the input and see it refused

```python
saved["inputs"] += " Orbit is closed today."
try:
    experiment.run("prompt", edit, snapshot=saved)
except ValueError as error:
    print("refused   ", error)
```

This plays the part of somebody who changes the input. ContextPlay builds the request again from that input and compares it with the saved request. The two do not match, so it refuses before it calls the model.

Run the file:

```sh
.venv/bin/python saved_inputs.py
```

```text
saved      saved_call.json
baseline   Orbit opens at 10:30 in Hall B.
candidate  Today: Orbit opens at 10:30 in Hall B.
refused    original request cannot be reconstructed
```

These lines come from a scripted test model, so your wording will differ. **Check** that only `candidate` starts with `Today:`, and that the last line starts with `refused`.

Now run the same command again. The `saved` line is gone. This time the saved input came from the file, and the app itself did not run.

## What ContextPlay checks

| What changed since you saved | What happens |
| --- | --- |
| The input in the file | Refused: `original request cannot be reconstructed` |
| Your `render` function builds another request | Refused: `original request cannot be reconstructed` |
| Any text in `RELEASE` | Refused: `release mismatch` |
| The answer in the file | Not noticed. A replay never uses it |
| The input and the request, in the same way | Not noticed. They still match each other |

A refusal happens before any model call, so it costs nothing.

**Limit.** This check catches accidents. It cannot prove that nobody rewrote the whole file. If you need that, note the file's SHA-256 somewhere else and compare it before you load the file:

```sh
shasum -a 256 saved_call.json
```

## After you keep an edit

You copy the new sentence into `RELEASE`. From now on the old file is refused with `release mismatch`. You have two choices:

- **Save again.** Delete `saved_call.json` and run the file once.
- **Keep the old input.** Add this line under the one with `json.loads`:

~~~python
saved = {"step": saved["step"], "inputs": saved["inputs"]}
~~~

It keeps the step and the input and drops the rest. ContextPlay then has nothing to compare, so it skips the check. The changed input in step 5 is no longer refused either.

## Look after the file

`saved_call.json` is plain text. Anyone who can open it can read the question, the notes, your instructions and the answer. Save made-up or approved data only, keep the file out of Git, and delete it when you are done:

```sh
rm saved_call.json
```

## If it does not match

- **`Could not resolve authentication method`**: the key is not set in this terminal. Run the `export` line again.
- **`release mismatch`**: a text in `RELEASE` changed after you saved. [After you keep an edit](#after-you-keep-an-edit) shows two ways on.
- **`is not JSON serializable`**: an input, a request or an answer holds an object. Let `render` and `infer` return plain text, lists and dictionaries.

## Next

- [Replay one call](replay-one-call.md) reads every field of a result.
- [Replay a whole workflow](replay-workflow.md) shows an edit's effect on later steps.
- [Replay a reviewed app with the launcher](replay-launcher.md) saves inputs with a receipt.

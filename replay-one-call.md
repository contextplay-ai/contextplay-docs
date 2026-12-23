# Replay one call

**Do** · Beginner · 15 minutes · Python 3.11 or later, an Anthropic key · needs network

Your app makes two model calls, and you want to change the wording of the second one. Do you have to run the whole app again to see what the new wording does?

No. ContextPlay saved what that call received. It can send the same input again, once with the current instruction and once with the edited one, and run nothing else. This is called prompt scope. This page does it once, then reads the result field by field.

A run of the file makes four short model calls, billed to your own key.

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

Create a file named `replay_one_call.py`. The Python blocks in steps 2, 3 and 4 go into it, in order.

```python
import json
import os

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

`render` builds a request, `infer` sends it, and `workflow` makes the two calls. Each call goes through `invoke`, so ContextPlay can save it. [Use ContextPlay in your own app](your-own-app.md) explains these functions one by one.

## 3. Look at a saved call

```python
experiment = Experiment(RELEASE, render, infer, workflow)
first = experiment.run("workflow", entry="When does Orbit open?")["candidate"]
saved = first["calls"][-1]
print(json.dumps(saved, indent=2))
```

This runs the app once and prints the last of its two saved calls. In step 4 you run the file, and its output starts with this:

```text
{
  "step": "answer",
  "inputs": "Question: When does Orbit open?\nNotes: Orbit opens at 10:30 in Hall B.",
  "request": {
    "system": "Write one friendly reply from the notes. Leave no fact out.",
    "messages": [
      {
        "role": "user",
        "content": "Question: When does Orbit open?\nNotes: Orbit opens at 10:30 in Hall B."
      }
    ]
  },
  "response": "Orbit opens at 10:30 in Hall B.",
  "release": "6bb0cc5d03279ba7a720fdb54028607eaa0a5b3e4f131c3681283acaf40084fc"
}
```

| Field | What it holds |
| --- | --- |
| `step` | The name of the call, as in `RELEASE` |
| `inputs` | What your workflow handed to `invoke` |
| `request` | What `render` built from the instruction and the input. This is the context the model received |
| `response` | What `infer` returned |
| `release` | A fingerprint of all the texts in `RELEASE` at that moment |

The saved call lives in memory. ContextPlay writes nothing to disk.

## 4. Replay it with an edit

```python
edit = Edit("answer", "instruction", RELEASE["answer"]["instruction"] + " Start with 'Today:'.")
report = experiment.run("prompt", edit, snapshot=saved, compare=True)
for arm, run in report.items():
    print(arm)
    print("  scope   ", run["scope"])
    print("  calls   ", [call["step"] for call in run["calls"]])
    print("  system  ", run["calls"][0]["request"]["system"])
    print("  result  ", run["result"])
    print("  visited ", run["visited"])

baseline, candidate = report["baseline"], report["candidate"]
print("same input:   ", baseline["calls"][0]["inputs"] == candidate["calls"][0]["inputs"])
print("same revision:", baseline["revision"] == candidate["revision"])
```

`Edit` names the step, the field and its new text. `"prompt"` repeats the one call you pass as `snapshot`. `compare=True` repeats it twice: `baseline` uses the current instruction and `candidate` uses the edited one.

Run the file:

```sh
.venv/bin/python replay_one_call.py
```

After the saved call, it prints both runs. ContextPlay calls each of them an arm:

```text
baseline
  scope    prompt
  calls    ['answer']
  system   Write one friendly reply from the notes. Leave no fact out.
  result   Orbit opens at 10:30 in Hall B.
  visited  True
candidate
  scope    prompt
  calls    ['answer']
  system   Write one friendly reply from the notes. Leave no fact out. Start with 'Today:'.
  result   Today: Orbit opens at 10:30 in Hall B.
  visited  True
same input:    True
same revision: False
```

This output comes from a scripted test model, so the `result` lines will differ for you. **Check** the last two lines. They are the same with every model: one input, two sets of instructions.

## 5. Read the result

| Field | In this run | What it tells you |
| --- | --- | --- |
| `scope` | `prompt` | One call ran, not the whole app |
| `calls` | `answer` only | Every model call this arm made, each with the five fields from step 3. `find` is missing because it did not run |
| `request` in each call | Differs in `system` | What was sent to the model |
| `result` | The reply | In prompt scope, the answer to that one call |
| `visited` | `True` | The edited step ran. In prompt scope it always does |
| `revision` | Different in each arm | A fingerprint of the instructions this arm used. The baseline's equals the `release` of the saved call |

Without `compare=True`, the report holds `candidate` only.

## Why both arms get the same input

Suppose you ran the whole app twice instead. `find` could word its note differently each time. Then `answer` would work from two different notes, and you could not tell whether the new reply came from your edit or from the new note. With one saved input, the instruction is the only difference.

The baseline is a new call too, not the saved answer. That way both arms ask the same model in the same way, one after the other.

**Limit.** A live model can word the same answer differently each time, so repeat the comparison a few times. And you saw one call only. This does not show what the rest of an app would do with the new reply.

## Try an input of your own

You can also type the input. Replace the line that starts with `saved =` with this:

~~~python
saved = {
    "step": "answer",
    "inputs": "Question: When does Orbit open?\nNotes: Orbit opens at 11:00 in Hall C.",
}
~~~

Both arms now answer from your note. There is no saved request here, so ContextPlay has nothing to check your input against.

## If it does not match

- **`Could not resolve authentication method`**: the key is not set in this terminal. Run the `export` line again.
- **`wrong selected step`**: the saved call and the edit name different steps. Pick the call you want from `first["calls"]`.
- **`prompt invocation inputs required`**: `snapshot=saved` is missing.
- **`release mismatch`** or **`original request cannot be reconstructed`**: your instructions or your `render` changed after the call was saved. [Save a call and replay it later](saved-inputs.md) explains both.

## Next

- [Replay a whole workflow](replay-workflow.md) shows what later steps do with an edited answer.
- [Save a call and replay it later](saved-inputs.md) keeps the input in a file.
- [Plain Python examples](example-python.md) go from one prompt to a team of agents.

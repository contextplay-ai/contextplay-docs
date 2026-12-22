# Your first replay

**Beginner** · 10 minutes · Python 3.13 through uv · offline

A visitor asks a museum guide app when the Orbit exhibit opens. The app answers **Visitor information: Orbit opens at 10:30 in Hall B.** The museum wants the answer to start with "Today:". Can you try that wording and see the new answer, without touching the app?

This page uses plain Python and no framework. Everything runs on your machine with synthetic data. No account, no server, no model key and no planner.

## What you will do

- Run a five-line demonstration and see **Changed input      rejected before inference**.
- Run the app unchanged and see **Visitor information: Orbit opens at 10:30 in Hall B.**
- Try one edit on one call and see **Today: Orbit opens at 10:30 in Hall B.** beside the original answer.
- Read every field of the report.
- Run the same edit through the whole app and see the steps `research` and `answer`.

## Before you begin

You need the tools and the examples from [Set up once](setup.md). Work in the `contextplay-examples` directory.

Create an environment for the plain Python examples. An environment is a folder that holds one set of Python packages. This one holds only the ContextPlay SDK, because the plain Python examples need no framework.

```sh
uv venv --python 3.13 .venv-python
uv pip install --python .venv-python/bin/python -r python/standalone/requirements.txt contextplay==0.1.0
.venv-python/bin/python -c 'from importlib.metadata import version; print("sdk", version("contextplay"))'
```

```text
sdk 0.1.0
```

![Terminal showing this command and its output](screenshots/term-c1ee39684beb.png)

The last line proves the SDK is installed in `.venv-python`. The two `uv` commands also print progress lines, which are left out here.

## 1. Run the quickstart

Start by running a finished example, so you see where this page is going. The file `python/quickstart.py` holds a tiny app and five checks on it.

```sh
.venv-python/bin/python python/quickstart.py
```

```text
Released answer    Visitor information: Orbit opens at 10:30 in Hall B.
One prompt         Today: Orbit opens at 10:30 in Hall B.
Full workflow      Today: Orbit opens at 10:30 in Hall B.
Saved input        Today: Orbit opens at 10:30 in Hall B.
Changed input      rejected before inference
```

![Terminal showing this command and its output](screenshots/term-d05ee3f4f622.png)

What this shows: Each line is one way of running the same app.

| Line | What ran | What it tells you |
| --- | --- | --- |
| `Released answer` | The app with the wording it has today | This is the answer you start from |
| `One prompt` | Only the answer step, with the new wording | The edit changes the answer |
| `Full workflow` | Both steps, with the new wording | The edit still works inside the whole app |
| `Saved input` | Only the answer step, fed from a call recorded in an earlier run | A recorded call can be run again |
| `Changed input` | Nothing | A recorded call that was altered is refused before any model call |

The script prints only a summary. In the next steps you build the same thing yourself and read the full report.

## 2. Read the four parts of the app

Open `python/quickstart.py`. These lines are the whole app.

```python
fact = "Orbit opens at 10:30 in Hall B."
release = {"research": {"prefix": ""}, "answer": {"prefix": "Visitor information: "}}

def render(step: str, recipe: dict[str, str], text: str) -> dict[str, str]:
    return {"instruction": recipe["prefix"], "text": text}

def infer(step: str, request: dict[str, str]) -> str:
    # An offline provider makes the effect of the edit easy to see.
    return request["instruction"] + request["text"]

def workflow(entry: str, invoke: Invoke) -> str:
    fact = invoke("research", entry)
    return invoke("answer", fact)

lab = Experiment(release, render, infer, workflow)
edit = Edit("answer", "prefix", "Today: ")
```

The app makes two model calls, one after the other. Each call is a step with a name: `research`, then `answer`.

| Part | What it is | In this app |
| --- | --- | --- |
| `release` | The approved wording for every step. This wording is the context you can change. | `answer` has the prefix `Visitor information: `. `research` has an empty prefix. |
| `render` | Builds the request: everything one model call receives | The step's prefix as `instruction`, plus the input `text` |
| `infer` | Makes the model call | A stand-in model that puts the instruction in front of the text |
| `workflow` | The app itself: which steps run, in which order | `research` runs first. Its return value is the input to `answer`. |

The stand-in model is not a real model. It is a plain function that always returns the same text for the same request. That keeps the page offline and makes the effect of an edit visible in the answer.

The last two lines are ContextPlay. `Experiment` takes the four parts. An edit is one change to the context of one call. `Edit("answer", "prefix", "Today: ")` reads as: on the step `answer`, set the field `prefix` to `Today: `. The edit is a value in memory. It does not rewrite `release`.

## 3. Save your own copy

The quickstart keeps everything inside one function and prints a summary. To see the full report, save the same four parts in a file of your own.

Save this as `first_report.py` in the `contextplay-examples` directory.

```python
"""Print the full report for one edit. Synthetic data, offline, no model key."""

import json
import sys

from contextplay import Edit, Experiment

FACT = "Orbit opens at 10:30 in Hall B."
RELEASE = {"research": {"prefix": ""}, "answer": {"prefix": "Visitor information: "}}


def render(step, recipe, text):
    """Build the request one model call receives."""
    return {"instruction": recipe["prefix"], "text": text}


def infer(step, request):
    """Stand in for a model: put the instruction in front of the text."""
    return request["instruction"] + request["text"]


def workflow(entry, invoke):
    """The app: research first, then answer from what research returned."""
    fact = invoke("research", entry)
    return invoke("answer", fact)


lab = Experiment(RELEASE, render, infer, workflow)
mode = sys.argv[1] if len(sys.argv) > 1 else "unchanged"
wording = sys.argv[2] if len(sys.argv) > 2 else "Today: "
edit = Edit("answer", "prefix", wording)

if mode == "unchanged":
    report = lab.run("workflow", entry=FACT)
    print(report["candidate"]["result"])
elif mode == "prompt":
    report = lab.run("prompt", edit, snapshot={"step": "answer", "inputs": FACT}, compare=True)
    print(json.dumps(report, indent=2))
else:
    report = lab.run("workflow", edit, entry=FACT, compare=True)
    print(json.dumps(report, indent=2))
```

The top half is the app from step 2. The bottom half picks one of three runs from the word you type after the file name.

| You type | What the file calls | Meaning |
| --- | --- | --- |
| nothing | `lab.run("workflow", entry=FACT)` | Run the whole app. No edit. |
| `prompt` | `lab.run("prompt", edit, snapshot=..., compare=True)` | Run only the `answer` step, with and without the edit |
| `workflow` | `lab.run("workflow", edit, entry=FACT, compare=True)` | Run the whole app, with and without the edit |

## 4. Run the app unchanged

Before you change anything, see what the app does today.

```sh
.venv-python/bin/python first_report.py
```

```text
Visitor information: Orbit opens at 10:30 in Hall B.
```

![Terminal showing this command and its output](screenshots/term-b953b8dca4ae.png)

What this shows: Both steps ran with the wording in `RELEASE`. No edit was passed, so nothing was changed. This is the same answer as the `Released answer` line in step 1.

## 5. Try one edit on one call

Now run only the `answer` step, twice: once with today's wording and once with your edit. Running a call again with an edit applied is called a replay.

```sh
.venv-python/bin/python first_report.py prompt
```

```text
{
  "baseline": {
    "scope": "prompt",
    "revision": "6d8b91dec85508edd6fd34bce08b8b7ff4ea3512b0f672484efa759bdc95b7e9",
    "calls": [
      {
        "step": "answer",
        "inputs": "Orbit opens at 10:30 in Hall B.",
        "request": {
          "instruction": "Visitor information: ",
          "text": "Orbit opens at 10:30 in Hall B."
        },
        "response": "Visitor information: Orbit opens at 10:30 in Hall B.",
        "release": "6d8b91dec85508edd6fd34bce08b8b7ff4ea3512b0f672484efa759bdc95b7e9"
      }
    ],
    "result": "Visitor information: Orbit opens at 10:30 in Hall B.",
    "visited": true
  },
  "candidate": {
    "scope": "prompt",
    "revision": "33f1efb02004efed5a2ad1b89f55456e2e06315676e2cedafdd54e5739587fad",
    "calls": [
      {
        "step": "answer",
        "inputs": "Orbit opens at 10:30 in Hall B.",
        "request": {
          "instruction": "Today: ",
          "text": "Orbit opens at 10:30 in Hall B."
        },
        "response": "Today: Orbit opens at 10:30 in Hall B.",
        "release": "33f1efb02004efed5a2ad1b89f55456e2e06315676e2cedafdd54e5739587fad"
      }
    ],
    "result": "Today: Orbit opens at 10:30 in Hall B.",
    "visited": true
  }
}
```

![Terminal showing this command and its output](screenshots/term-c7ba6fcace91.png)

What this shows: The report has two top-level blocks, `baseline` and `candidate`. Each block is an arm: one complete run.

- The baseline arm uses the release as it is. Its `result` is **Visitor information: Orbit opens at 10:30 in Hall B.**
- The candidate arm uses the release with your edit applied. Its `result` is **Today: Orbit opens at 10:30 in Hall B.**

The two arms received the same input. The only difference between them is the edit. So the difference between the two results is the effect of the edit.

Three arguments in the `lab.run` call shaped this run.

| Argument | Value | What it does |
| --- | --- | --- |
| First argument | `"prompt"` | Chooses prompt scope: run one call alone |
| `snapshot=` | `{"step": "answer", "inputs": FACT}` | Names the call to run and supplies its input. You supply the input because `research` does not run. |
| `compare=` | `True` | Adds the baseline arm. Without it the report has only the candidate arm. |

## 6. Read the report field by field

Look at the candidate arm from step 5. Every arm has the same five fields.

| Field | Value in the candidate arm | Meaning |
| --- | --- | --- |
| `scope` | `prompt` | How much of the app ran. Prompt scope runs one call alone. |
| `revision` | `33f1efb0...` | A digest of the wording this arm used |
| `calls` | One entry | Every model call the arm made, in order |
| `result` | `Today: Orbit opens at 10:30 in Hall B.` | What the arm returned |
| `visited` | `true` | The arm reached the edited step |

A digest is a fingerprint of a value: 64 characters computed from the value with SHA-256. The same value always gives the same digest. A different value gives a different one. You compare digests to check that two values are the same without reading them.

The baseline `revision` starts with `6d8b91de`. The candidate `revision` starts with `33f1efb0`. They differ because the candidate wording contains your edit.

Each entry in `calls` describes one model call.

| Field | Value in the candidate arm | Meaning |
| --- | --- | --- |
| `step` | `answer` | Which call this is |
| `inputs` | `Orbit opens at 10:30 in Hall B.` | The text the step was given |
| `request` | `instruction` and `text` | What `render` built. This is everything the model received. |
| `response` | `Today: Orbit opens at 10:30 in Hall B.` | What `infer` returned |
| `release` | `33f1efb0...` | The digest of the wording used for this call. It equals the arm's `revision`. |

**Check.** Compare the two `request` blocks. The `text` lines are identical. The `instruction` lines differ: `Visitor information: ` in the baseline, `Today: ` in the candidate. That one line is your edit.

## 7. Run the edit through the whole app

Prompt scope skipped `research`. Workflow scope runs the app from its start, so every step runs and the edited call gets its input from the step before it.

```sh
.venv-python/bin/python first_report.py workflow | grep -E '"(scope|step|result)"'
```

The full report has the same shape as in step 5, with two entries in each `calls` list. The `grep` keeps the lines to read first.

```text
    "scope": "workflow",
        "step": "research",
        "step": "answer",
    "result": "Visitor information: Orbit opens at 10:30 in Hall B.",
    "scope": "workflow",
        "step": "research",
        "step": "answer",
    "result": "Today: Orbit opens at 10:30 in Hall B.",
```

What this shows: The first four lines are the baseline arm and the last four are the candidate arm. Each arm now ran `research`, then `answer`. The results are the same as in prompt scope.

| Scope | You supply | Steps in each arm | Use it to answer |
| --- | --- | --- | --- |
| Prompt | The input of one call, with `snapshot=` | `answer` | Does the edit change this one call the way I want? |
| Workflow | The input of the whole app, with `entry=` | `research`, `answer` | Does the edit still work when the call runs inside the app? |

**Check.** Run the command again without the `| grep ...` part and find the `answer` entry in the candidate arm. Its `request` is the same as the candidate `request` in step 5. The edited call received the same thing in both scopes.

The `revision` values also match step 5: `6d8b91de...` for the baseline and `33f1efb0...` for the candidate. The release did not change between runs. `first_report.py` did not change either.

## Try it yourself

Try other wording. The second word after the file name replaces `Today: `. Keep the space at the end, inside the quotes.

```sh
.venv-python/bin/python first_report.py prompt "Welcome: " | grep '"result"'
```

```text
    "result": "Visitor information: Orbit opens at 10:30 in Hall B.",
    "result": "Welcome: Orbit opens at 10:30 in Hall B.",
```

![Terminal showing this command and its output](screenshots/term-53e6ae09a959.png)

The baseline is the same as before. Only the candidate follows your wording.

Then edit a field that does not exist. In `first_report.py`, change `Edit("answer", "prefix", wording)` to `Edit("answer", "tone", wording)` and run the file again.

```sh
.venv-python/bin/python first_report.py prompt 2>&1 | tail -n 1
```

```text
ValueError: unknown step or field
```

![Terminal showing this command and its output](screenshots/term-6ff7a07b950a.png)

An edit can only change a field that the release already has. Change `"tone"` back to `"prefix"` before you go on.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `ModuleNotFoundError: No module named 'contextplay'` | You ran the file with `python3` or another environment | Use `.venv-python/bin/python` exactly as written |
| `can't open file` for `first_report.py` or `python/quickstart.py` | You are not in the `contextplay-examples` directory, or the file was saved elsewhere | `cd` into `contextplay-examples` and save the file there |
| `ValueError: unknown step or field` | The edit names a step or field that is not in `RELEASE` | Use `Edit("answer", "prefix", ...)` |

More cases are in [Troubleshooting](troubleshooting.md).

## What you learned

- Context is the wording a model call receives. Here it is the `prefix` of each step.
- An edit changes one field of one step. It never rewrites the release.
- A replay runs a call again with the edit applied.
- The baseline arm uses today's wording. The candidate arm uses your edit. Each arm is one complete run.
- Prompt scope runs one call alone. Workflow scope runs the whole app.
- A digest is a fingerprint. Equal digests mean equal values.

**Limit.** The model here is a stand-in function. This page proves that the edit reached the call and changed the request. It says nothing about how a real model would answer. You also supplied every input yourself. Replaying a call from a real app needs approved inputs, which later pages cover.

All the terms are in the [glossary](glossary.md). The plain Python examples continue in [Plain Python, end to end](example-python.md).

## Next

- [Observe an app without recording its text](observe.md)
- [All pages](README.md)

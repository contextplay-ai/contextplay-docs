# Add ContextPlay to the app you already have

**Do** · Beginner · 20 minutes · Python 3.13 through uv · offline

You have a working app. It makes two model calls, the wording is typed into the code as string constants, and one plain function talks to the model. The lessons so far built an app out of four parts: `release`, `render`, `infer` and `workflow`. Your app was not written that way. Which lines of your code become which part, and how much of it do you have to change?

This page takes a small app with no ContextPlay in it and adds ContextPlay in five steps. The promise to keep is: change the context, keep the code. At the end you count the lines to see how well it held.

Everything runs on your machine with synthetic data. No account, no server, no model key and no planner.

## What you will do

- Run an ordinary two-call app and see **Visitor information: Orbit opens at 10:30 in Hall B.**
- Move the wording, the request, the model call and the control flow into the four parts, one step at a time.
- Run the changed app and see `same answer`.
- Try one edit in prompt scope and in workflow scope, and read **Today: Orbit opens at 10:30 in Hall B.** beside the baseline.
- Count the lines: 14 of the original 19 are untouched, 5 are rewritten and 12 are new.

## Before you begin

You have read [Zero to first replay](https://github.com/contextplay-ai/contextplay-tutorials/blob/main/start/first-replay.md), so edit, baseline, candidate and scope are familiar. You need `uv`. [Set up once](setup.md) shows how to check it. You do not need the examples repository.

Work in an empty folder of your own. Create an environment that holds the ContextPlay SDK.

```sh
uv venv --python 3.13 .venv-python
uv pip install --python .venv-python/bin/python contextplay==0.1.0
.venv-python/bin/python -c 'from importlib.metadata import version; print("sdk", version("contextplay"))'
```

```text
sdk 0.1.0
```

The two `uv` commands also print progress lines, which are left out here. In a real project you install `contextplay==0.1.0` into the environment your app already uses.

## The app before

This is a museum help desk. It makes two model calls in sequence. The research call returns a fact. The answer call turns the fact into a reply for the visitor.

Save this as `help_desk.py`.

```python
"""Museum help desk: research a fact, then answer the visitor."""

RESEARCH_PREFIX = ""
ANSWER_PREFIX = "Visitor information: "


def call_model(instruction, text):
    """Stand in for a model: put the instruction in front of the text."""
    return instruction + text


def help_desk(note):
    """Research first, then answer from what research returned."""
    fact = call_model(RESEARCH_PREFIX, note)
    return call_model(ANSWER_PREFIX, fact)


if __name__ == "__main__":
    print(help_desk("Orbit opens at 10:30 in Hall B."))
```

The file has three things most apps have.

| In the file | What it is |
| --- | --- |
| `RESEARCH_PREFIX`, `ANSWER_PREFIX` | The wording, typed into the code as string constants |
| `call_model` | The one function that talks to the model |
| `help_desk` | The control flow: which calls run, and in which order |

`call_model` is a stand-in model. It puts the instruction in front of the text, so the page runs offline and an edit shows up in the answer. Your real model call goes inside this function, unchanged. `RESEARCH_PREFIX` is empty because the stand-in would print any wording in front of the fact. With a real model it would hold a real instruction.

Run the app and keep its answer in a file. You compare against it later.

```sh
.venv-python/bin/python help_desk.py
.venv-python/bin/python help_desk.py > before.txt
```

```text
Visitor information: Orbit opens at 10:30 in Hall B.
```

What this shows: the app works, and it does not import ContextPlay. The first command prints the answer. The second writes the same answer to `before.txt` and prints nothing.

## The change, step by step

Each step shows lines to remove, marked `-`, and lines to add, marked `+`. Lines with no mark stay as they are. Edit `help_desk.py` in place.

The file does not run between step 1 and step 4, because the steps depend on each other. You run it again in step 5.

### 1. Lift the wording into `release`

The release is the approved wording, one entry per step. An edit can only reach wording that is in the release. So the first move is to take the wording you want to be able to change out of the constants and put it in one dictionary.

```diff
-RESEARCH_PREFIX = ""
-ANSWER_PREFIX = "Visitor information: "
+# ContextPlay release: the wording you can change, one entry per step.
+RELEASE = {"research": {"prefix": ""}, "answer": {"prefix": "Visitor information: "}}
```

What moved: the two strings. Their values are the same as before.

What is new: each model call now has a step name, `research` and `answer`, and each piece of wording has a field name, `prefix`. You choose both names. An edit names a step and a field, so pick names you would recognise in a report.

Wording you leave in the code still works. It cannot be edited from outside.

### 2. Build the request in `render`

Before, each call site built the request without saying so: it passed a constant and a text to `call_model`. `render` does that in one place. It receives the step name, that step's entry from the release, and the input. It returns the request: everything one model call receives.

Add this function below `call_model`.

```diff
+def render(step, recipe, text):  # ContextPlay render
+    """Build the request one model call receives."""
+    return {"instruction": recipe["prefix"], "text": text}
```

What moved: nothing yet. This function is new. It states how wording and input combine, which the old call sites did inline.

Why it exists: ContextPlay runs `render` once with the released wording and once with your edit. The two requests differ only where the edit lands. That is what makes the baseline and the candidate comparable.

The shape of the request is yours. Here it is a dictionary with `instruction` and `text`. In your app it is whatever your model call needs, such as a list of messages.

### 3. Wrap the model call in `infer`

`infer` receives the step name and the request from `render`. It returns the response. Your app already has a function that calls the model, so `infer` hands the request to it.

Add this function below `render`.

```diff
+def infer(step, request):  # ContextPlay infer
+    """Make the model call with the function the app already had."""
+    return call_model(request["instruction"], request["text"])
```

What moved: nothing. `call_model` stays exactly as it is.

Why it exists: it is the single door every model call goes through, in every arm. ContextPlay records the request and the response at that door.

### 4. Express the control flow with `invoke`

The control flow is the body of `help_desk`: research first, then answer from what research returned. It stays. Two things change. The function takes a second parameter, `invoke`, and each model call goes through it.

```diff
-def help_desk(note):
+def workflow(note, invoke):  # ContextPlay workflow
     """Research first, then answer from what research returned."""
-    fact = call_model(RESEARCH_PREFIX, note)
-    return call_model(ANSWER_PREFIX, fact)
+    fact = invoke("research", note)
+    return invoke("answer", fact)
```

What moved: the function is renamed `workflow`, so that the name `help_desk` stays free for step 5. The two calls keep their order and their inputs.

What `invoke("answer", fact)` does: it looks up the wording for the step `answer`, calls `render` with it, calls `infer` with the request, records the call and returns the response. The call site names a step. It no longer names a constant. That is the reason an edit can change the wording without changing this function.

ContextPlay supplies `invoke`. You never write it.

### 5. Create the `Experiment` and try one edit

Add the import at the top of the file, below the first line.

```diff
+from contextplay import Experiment  # ContextPlay
```

Then hand the four parts to an `Experiment`, and give `help_desk` back to the rest of your code. Add these lines below `workflow`.

```diff
+lab = Experiment(RELEASE, render, infer, workflow)  # ContextPlay
+
+
+def help_desk(note):
+    """Run the app with the released wording. No edit is applied."""
+    return lab.run("workflow", entry=note)["candidate"]["result"]  # ContextPlay
```

`help_desk(note)` has the same name and the same parameter as before, so every caller keeps working. `lab.run("workflow", entry=note)` runs the whole app with the released wording. No edit is passed and no comparison is asked for, so the report has one arm. That arm is always named `candidate`, even though nothing was changed.

Run the app again and compare its answer with the one you kept.

```sh
.venv-python/bin/python help_desk.py
.venv-python/bin/python help_desk.py > after.txt
diff before.txt after.txt && echo same answer
```

```text
Visitor information: Orbit opens at 10:30 in Hall B.
same answer
```

What this shows: the changed app returns the same released answer as the app you started with. `diff` printed nothing, which means the two files are identical. This ran in workflow scope with no edit.

Now try an edit. Keep it out of the app. Save this as `try_edit.py` beside `help_desk.py`.

```python
"""Try one edit on the help desk. Synthetic data, offline, no model key."""

import json
import sys

from contextplay import Edit

from help_desk import lab

NOTE = "Orbit opens at 10:30 in Hall B."
edit = Edit("answer", "prefix", "Today: ")

if sys.argv[1:] == ["workflow"]:
    report = lab.run("workflow", edit, entry=NOTE, compare=True)
else:
    report = lab.run("prompt", edit, snapshot={"step": "answer", "inputs": NOTE}, compare=True)
print(json.dumps(report, indent=2))
```

`Edit("answer", "prefix", "Today: ")` reads as: on the step `answer`, set the field `prefix` to `Today: `. Those are the names you chose in step 1.

Run it in prompt scope first. The `grep` keeps the lines to read first. Remove it to read the full report.

```sh
.venv-python/bin/python try_edit.py | grep -E '"(scope|step|instruction|result)"'
```

```text
    "scope": "prompt",
        "step": "answer",
          "instruction": "Visitor information: ",
    "result": "Visitor information: Orbit opens at 10:30 in Hall B.",
    "scope": "prompt",
        "step": "answer",
          "instruction": "Today: ",
    "result": "Today: Orbit opens at 10:30 in Hall B.",
```

What this shows: the first four lines are the baseline arm and the last four are the candidate arm. This is prompt scope, so each arm ran the `answer` call alone, from the input in `snapshot`. `research` did not run and neither did `workflow`. The baseline `result` is the line in `before.txt`. The candidate differs in one place: the `instruction` that `render` built.

Then run the same edit in workflow scope.

```sh
.venv-python/bin/python try_edit.py workflow | grep -E '"(scope|step|result)"'
```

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

What this shows: this is workflow scope, so each arm ran your `workflow` function from its entry: `research`, then `answer`. The edited call got its input from the step before it, the way it does in the app. The results match prompt scope.

**Check.** Open `help_desk.py`. `RELEASE` still says `Visitor information: `. The edit lived in `try_edit.py` and in memory. Run `.venv-python/bin/python help_desk.py` once more and it prints **Visitor information: Orbit opens at 10:30 in Hall B.** again.

## The app after

This is the whole of `help_desk.py` after the five steps. The `# ContextPlay` comments mark what exists because of ContextPlay. A comment on a `def` line covers that whole function. The comment above `RELEASE` covers `RELEASE`.

```python
"""Museum help desk: research a fact, then answer the visitor."""

from contextplay import Experiment  # ContextPlay

# ContextPlay release: the wording you can change, one entry per step.
RELEASE = {"research": {"prefix": ""}, "answer": {"prefix": "Visitor information: "}}


def call_model(instruction, text):
    """Stand in for a model: put the instruction in front of the text."""
    return instruction + text


def render(step, recipe, text):  # ContextPlay render
    """Build the request one model call receives."""
    return {"instruction": recipe["prefix"], "text": text}


def infer(step, request):  # ContextPlay infer
    """Make the model call with the function the app already had."""
    return call_model(request["instruction"], request["text"])


def workflow(note, invoke):  # ContextPlay workflow
    """Research first, then answer from what research returned."""
    fact = invoke("research", note)
    return invoke("answer", fact)


lab = Experiment(RELEASE, render, infer, workflow)  # ContextPlay


def help_desk(note):
    """Run the app with the released wording. No edit is applied."""
    return lab.run("workflow", entry=note)["candidate"]["result"]  # ContextPlay


if __name__ == "__main__":
    print(help_desk("Orbit opens at 10:30 in Hall B."))
```

## Your code and the part it becomes

| Your code before | The ContextPlay part it becomes | In the file after |
| --- | --- | --- |
| The constants `RESEARCH_PREFIX` and `ANSWER_PREFIX` | `release` | `RELEASE`, one entry per step |
| The arguments at each call site, `call_model(ANSWER_PREFIX, fact)` | `render` | `render` builds `{"instruction": ..., "text": ...}` |
| `call_model`, the function that talks to the model | `infer` | `infer` calls `call_model`, which is unchanged |
| The body of `help_desk`: two calls in order | `workflow` | `workflow(note, invoke)`, with `invoke` at each call |
| `help_desk(note)`, the function your callers use | Not a part. It stays. | `help_desk(note)` runs the workflow through `lab` |
| Nothing | `Experiment` | `lab`, built once from the four parts |
| Nothing | `Edit` | In `try_edit.py`, outside the app |

## What changed and what did not

Count it. The file went from 19 lines to 39. A line-by-line `diff` of the two files reports 5 lines removed and 25 lines added.

**What did not change: 14 of the original 19 lines.**

- `call_model`, all three lines. The model call is the same.
- The last two lines. The app starts the same way and prints the same thing.
- The two docstrings.
- Seven blank lines.

Three things also stayed the same that a line count does not show.

- Callers still write `help_desk(note)`. The function behind that name is new, and its name and parameter are the old ones.
- The two calls run in the same order and pass the same values.
- The released answer is the same. `diff before.txt after.txt` printed nothing.

**What was rewritten: 5 lines, which became 4.**

| Line before | Line after | Kind of change |
| --- | --- | --- |
| `RESEARCH_PREFIX = ""` | An entry in the `RELEASE` line | Moved. Same value. |
| `ANSWER_PREFIX = "Visitor information: "` | An entry in the same `RELEASE` line | Moved. Same value. |
| `def help_desk(note):` | `def workflow(note, invoke):` | Renamed, one parameter added |
| `fact = call_model(RESEARCH_PREFIX, note)` | `fact = invoke("research", note)` | The call names a step |
| `return call_model(ANSWER_PREFIX, fact)` | `return invoke("answer", fact)` | The call names a step |

**What is new: 12 lines.** They are the import, the comment above `RELEASE`, `render` with three lines, `infer` with three lines, the `lab` line and the new `help_desk` with three lines. Three of the 12 use the SDK: the import, the `Experiment(...)` line and the `lab.run(...)` line. The rest is your own logic, written as functions where it used to be inline.

That accounts for the `diff`. The 25 added lines are the 4 rewritten lines, the 12 new lines and 9 blank lines.

So the honest answer is: the code is not untouched. You restructure it once, mostly by adding. After that, changing the context needs no code change at all. `try_edit.py` changed the answer and `help_desk.py` stayed as it was.

Two more things are different, and they do not show in a line count.

- `help_desk` now runs through `lab.run` on every call. ContextPlay copies the entry, the requests and the result, and records each call, also when there is no edit.
- Workflow scope with `compare=True` runs `workflow` once per arm. Anything in `workflow` that sends, writes or charges happens once per arm. This app has no such line. If yours does, read [Replay a whole workflow with an edit](replay-workflow.md) before you compare.

## If your app looks different

| Your app | What to do |
| --- | --- |
| It makes one model call | Do the same five steps. The release has one entry and the workflow is one line: `return invoke("answer", note)`. Both scopes then run the same single step. |
| Its model call is `async` | Keep `infer` an ordinary function and wait for the async work inside it, for example with `asyncio.run(...)`. An `async def infer` is refused with `TypeError: infer must be a synchronous callback`. The rules are in [Local SDK experiment isolation](experiment-isolation.md). |
| It uses a framework | Open the index page for your framework. Each one has the setup for that framework and links its example pages in order: [plain Python](example-python.md), [LangGraph](example-langgraph.md), [LangChain](example-langchain.md), [Deep Agents](example-deepagents.md), [Google ADK](example-adk.md), [CrewAI](example-crewai.md), [Node.js](example-node.md). |
| You want to see which calls it makes before you change anything | Observe it. Observation records that calls ran and never their text, and the app file is not edited. It does not make a call replayable. See [Observe an app without recording its text](observe.md). |
| You want the app file to stay free of ContextPlay imports | Describe the app in a `replay.yaml` profile beside it. The profile pins the file, names the call that may be edited and approves the inputs. That route needs the planner from [Set up once](setup.md). See [Write a replay profile](profiles.md). |
| You want a real model | Put your real call inside `call_model`. Nothing else on this page changes, and ContextPlay sends nothing anywhere. This page did not run a real model. [Use a real model with OpenAI or Claude](example-real-models.md) does, with your own key, and explains how to read answers that vary. |

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `ModuleNotFoundError: No module named 'contextplay'` | You ran the file with `python3` or another environment | Use `.venv-python/bin/python` exactly as written |
| `ValueError: unknown step or field` | The edit names a step or a field that is not in `RELEASE` | Use the names from step 1: `Edit("answer", "prefix", ...)` |
| `NameError: name 'RESEARCH_PREFIX' is not defined` when you run between steps | The file is half changed | Finish through step 5, then compare your file with [The app after](#the-app-after) |
| `diff` prints lines and no `same answer` | A value changed when you moved it into `RELEASE` | Check the space at the end of `"Visitor information: "` |

More cases are in [Troubleshooting](troubleshooting.md).

## What you learned

- The wording you want to change becomes the `release`. Wording left in the code cannot be edited.
- The way a call site combines wording and input becomes `render`.
- The function that talks to the model stays as it is. `infer` calls it.
- The control flow stays as it is. Each model call goes through `invoke` and names a step.
- Callers keep `help_desk(note)`. The edit lives in a separate file.
- Here that cost 5 rewritten lines and 12 new lines, once. The released answer stayed the same.

**Limit.** The model here is a stand-in function. This page proves three things for one input: the changed app returns the same released answer, the edit reaches the `answer` call, and the edit does not rewrite the release. It says nothing about how a real model would answer, about other inputs, or about what the extra copying costs in a large app.

All the terms are in the [glossary](glossary.md).

## Next

- [Plain Python, end to end](example-python.md)
- [Observe an app without recording its text](observe.md)
- [All pages](README.md)

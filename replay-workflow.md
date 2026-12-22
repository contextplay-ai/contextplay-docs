# Replay a whole workflow with an edit

**Beginner to intermediate** · 30 minutes · Python 3.13, uv, the planner · offline

In [replay one call](replay-one-call.md) the writer answered **Close the survey gate at 06:40.** But you handed it `06:40` yourself. In the real app, the time comes from a tide board entry, through a graph, and only then reaches the writer. Does the edited writer still get the right time when the whole chain runs?

## What you will do

- Run the same edit through the whole chain and see the trace `root`, `extract`, `writer`.
- Compare both arms and see two model calls per arm and a budget of `4`.
- Compare request digests between prompt scope and workflow scope, and learn what equal digests prove.
- Find the first divergence between two arms: **first divergence: write**.
- Watch a side effect run once per arm: **notices after workflow scope: 2**.
- Choose between prompt scope and workflow scope with a comparison table.

## Before you begin

You need the tools from [setup](setup.md): `git`, `uv`, and the planner installed in your home directory. Work in the root of your `contextplay-examples` clone. Every command on this page runs from there.

Create the LangGraph environment, point ContextPlay at the planner, and run the app once. If `.venv-langgraph` already exists, skip the two `uv` lines.

```sh
uv venv --python 3.13 .venv-langgraph
uv pip install --python .venv-langgraph/bin/python -r langgraph/standalone/requirements.txt contextplay==0.1.0
export CONTEXTPLAY_PLANNER_EXECUTABLE="$HOME/.contextplay-plan/bin/contextplay-plan"
.venv-langgraph/bin/python langgraph/standalone/chain.py
```

```text
Open the survey gate at 06:40.
```

![Terminal showing this command and its output](screenshots/term-8a3b1cceca6f.png)

The `uv` lines print their own progress first. The last line is the app's answer.

This page uses the same app and the same profile as [replay one call](replay-one-call.md). Here is the short version, in case you start here.

| Piece | File | What it is |
| --- | --- | --- |
| The app | `langgraph/standalone/chain.py` | A LangGraph workflow with two model calls. `extract` reads the time from a board entry. `write` turns the time into a gate instruction. `run` builds the graph and runs both. |
| The profile | `langgraph/standalone/replay.yaml` | A YAML file beside the app. It pins the app file, names the call you may change, and approves the inputs. |
| The edit | In the profile | One changed field of one call: the writer's instruction, from `Open the survey gate` to `Close the survey gate`. |
| The launcher | `scripts/replay.py` | The script that applies the edit and runs the app again. Running again is a replay. |

The models are offline stand-ins. They answer on your machine, the same way every time.

## 1. Run the candidate through the whole chain

The scope of a replay is how much of the app runs. Prompt scope ran the writer alone. Workflow scope starts from the app's own input and runs everything.

The command is the one from the previous page with one word changed: `workflow` in place of `prompt`.

```sh
.venv-langgraph/bin/python scripts/replay.py langgraph workflow
```

```text
{
  "format": "two-call-v1",
  "id": "<run id>",
  "binding": "langgraph/writer",
  "scope": "workflow",
  "build": "cd0c182dcab0e9321b5db9a840798a2abb6035852e69e15622eeed6e2a95d5eb",
  "release": "a3823509f0f81b45d82cbd375b081b28545e132a6a7f0f22513358c2dc48a832",
  "draft": "c1d835986573b81ee0ce9e451630b58191df42482789e8d3fa48f4a6248ca645",
  "budget": 2,
  "arms": {
    "candidate": {
      "result": "Close the survey gate at 06:40.",
      "trace": [
        "root",
        "extract",
        "writer"
      ],
      "inferences": 2,
      "writer_request_sha256": "2c2a357fa4fcb702421dc9542ccf2448c5c54c82257fd000cc24218ec314f584",
      "target": "visited",
      "revision": "f676009289eacf84824a6e5801fcd38e3fee7eaf6016c55c9ac9a103c98fd8aa"
    }
  }
}
```

![Terminal showing this command and its output](screenshots/term-9edf12cc7604.png)

What this shows:

The answer is the same as in prompt scope: **Close the survey gate at 06:40.** Four fields are different, and they tell you that more of the app ran.

| Field | Prompt scope | Workflow scope | Why |
| --- | --- | --- | --- |
| `scope` | `prompt` | `workflow` | You asked for the whole workflow. |
| `trace` | `writer` | `root`, `extract`, `writer` | The graph ran from the start. |
| `inferences` | `1` | `2` | Both model calls ran. |
| `budget` | `1` | `2` | The planner approved two model calls for this command. |

The `trace` is the list of steps that ran, in order.

| Trace entry | Function in the app | What happened |
| --- | --- | --- |
| `root` | `run` | The app built its graph and started it on the board entry `North Pier low tide: 06:40.` This is not a model call. |
| `extract` | `extract` | The first model call read `06:40` from the entry. |
| `writer` | `write` | The second model call wrote the instruction, with your edit applied. |

`inferences` counts model calls, so it counts `extract` and `writer` and leaves out `root`.

The board entry came from the `entry` line of the profile. The time `06:40` did not come from the profile this time. The app's own `extract` call produced it, and the graph passed it to the writer. What one step passes to the next is a handoff.

The run with your edit is the candidate. Each run inside a replay is an arm. Without `--compare`, the candidate is the only arm.

**If it does not match** Your `id` is always different. Your `build` can differ if your Python 3.13 patch version is not 3.13.12. Every other value should be identical.

## 2. Compare both arms

Add `--compare` to run the original wording through the whole chain too. That arm is the baseline.

Save the report to a file this time. You use it again in later steps. The second command prints one line per arm.

```sh
.venv-langgraph/bin/python scripts/replay.py langgraph workflow --compare > workflow.json
.venv-langgraph/bin/python -c 'import json; r = json.load(open("workflow.json")); print("budget", r["budget"]); [print(name, arm["trace"], arm["inferences"], arm["result"]) for name, arm in r["arms"].items()]'
```

```text
budget 4
baseline ['root', 'extract', 'writer'] 2 Open the survey gate at 06:40.
candidate ['root', 'extract', 'writer'] 2 Close the survey gate at 06:40.
```

![Terminal showing this command and its output](screenshots/term-ec67a035696e.png)

What this shows:

- Each arm ran the whole chain. Both traces are `root`, `extract`, `writer`.
- Each arm made two model calls, so the command made four.
- `budget` is `4`. The budget is the number of model calls the planner approved for the command. The profile allows at most four (`max_inferences: 4`), so a workflow comparison uses all of it.
- The baseline says **Open the survey gate at 06:40.** and the candidate says **Close the survey gate at 06:40.**

The whole app ran twice. Each arm started in its own fresh process and built its own graph. Keep that in mind for step 6.

## 3. Compare the digests between the two scopes

You now have two ways to get the candidate answer: the writer alone, and the writer inside the graph. Did the writer receive the same request both times?

The report answers that with `writer_request_sha256`. A digest is a short fingerprint of some bytes. This one is the digest of the exact request the writer received: the name of the call, the text and the instruction.

Run the prompt scope comparison into a second file, then print the digest of every arm in both files.

```sh
.venv-langgraph/bin/python scripts/replay.py langgraph prompt --compare > prompt.json
.venv-langgraph/bin/python -c 'import json
for scope in ("prompt", "workflow"):
    for name, arm in json.load(open(scope + ".json"))["arms"].items():
        print(scope, name, arm["writer_request_sha256"])'
```

```text
prompt baseline d253d5c6cec1ad3b6093052d57c7638aa5c38987b978ed13a13b94266ad34a1d
prompt candidate 2c2a357fa4fcb702421dc9542ccf2448c5c54c82257fd000cc24218ec314f584
workflow baseline d253d5c6cec1ad3b6093052d57c7638aa5c38987b978ed13a13b94266ad34a1d
workflow candidate 2c2a357fa4fcb702421dc9542ccf2448c5c54c82257fd000cc24218ec314f584
```

![Terminal showing this command and its output](screenshots/term-e3956d93422d.png)

What this shows:

- The two `candidate` lines are equal. The writer received the same request alone and inside the graph.
- The two `baseline` lines are equal for the same reason.
- Within one scope, the baseline and the candidate differ. They should: the instruction is part of the request, and the instruction is what you edited.

### What equal digests prove

| Equal candidate digests prove | They do not prove |
| --- | --- |
| The writer in the real graph received the same text as the writer you ran alone. Here: `06:40`. | That the answer is good. A digest describes the request, not the quality of the result. |
| Both received the same instruction: your edit. | That another input behaves the same way. The digest covers this one input. |
| The prompt scope run was a fair stand-in for the real handoff, for this input. | That a real model answers the same way twice. The models here always do. A real model may not. |
| | Anything about steps other than the writer. The report has no digest for `extract`. |

One more detail. If a workflow run never reaches the edited call, the report says `"target": "skipped"` and the digest is empty. There is nothing to compare in that case.

## 4. Change the workflow input

In workflow scope, `--input` replaces the app's input: a whole board entry, not a time. Try a different pier and a different time.

```sh
.venv-langgraph/bin/python scripts/replay.py langgraph workflow --input 'South Quay low tide: 17:25.' | grep -E '"(result|writer_request_sha256)"'
.venv-langgraph/bin/python scripts/replay.py langgraph prompt --input '17:25' | grep -E '"(result|writer_request_sha256)"'
```

```text
      "result": "Close the survey gate at 17:25.",
      "writer_request_sha256": "61e8f51396b2be987940c0143e6b40eeaed88d8beab42b3c08aafbcd154c632c",
      "result": "Close the survey gate at 17:25.",
      "writer_request_sha256": "61e8f51396b2be987940c0143e6b40eeaed88d8beab42b3c08aafbcd154c632c",
```

![Terminal showing this command and its output](screenshots/term-25af0009cc5c.png)

What this shows:

- The first pair of lines is workflow scope. The app read `17:25` out of the new entry and handed it to the writer.
- The second pair is prompt scope, where you typed `17:25` yourself.
- The digests are equal again. The pier name is not in the writer's request, so it does not affect the digest.

The two scopes take different inputs. If you give workflow scope a bare time, it is refused, because the profile's `input_pattern` expects a whole board entry.

```sh
.venv-langgraph/bin/python scripts/replay.py langgraph workflow --input '17:25'
echo "exit code: $?"
```

```text
Experiment refused. Check the pinned script, dependencies, planner, inputs and budget.
exit code: 2
```

![Terminal showing this command and its output](screenshots/term-414a3c0de337.png)

Nothing ran. A refusal happens before any arm starts, and it is never retried for you.

## 5. Find the first divergence

When two arms give different results, the next question is where they first differed. That step is the first divergence: the first step, in order, where the baseline and the candidate have a different request or a different response.

Read it from the report you saved in step 2.

```sh
.venv-langgraph/bin/python -c 'import json
arms = json.load(open("workflow.json"))["arms"]
base, cand = arms["baseline"], arms["candidate"]
print("same trace:", base["trace"] == cand["trace"])
print("same writer request:", base["writer_request_sha256"] == cand["writer_request_sha256"])
print("same result:", base["result"] == cand["result"])'
```

```text
same trace: True
same writer request: False
same result: False
```

![Terminal showing this command and its output](screenshots/term-6be1727b56ef.png)

What this shows:

- Both arms took the same path: `root`, `extract`, `writer`.
- Both arms started from the same board entry, so `extract` received the same input in both. The launcher also checks that `extract` handed the same text to the writer in both arms. If it had not, the whole comparison would be refused.
- The writer's request differs. So the first divergence is the writer, which is the call you edited.

That is the result you want from an edit. The arms are identical up to the edited call and differ from there on. If the first divergence were an earlier step, something other than your edit would be changing the run.

This launcher's report does not name the first divergence in a field. You read it from the traces and digests, as above. The `contextplay replay` command of the CLI does name it, in a report field called `first_divergence`.

## 6. Watch a side effect run in every arm

A side effect is anything a workflow does besides returning an answer: sending a message, writing a row, charging a card. Workflow scope runs the whole workflow, so it runs the side effects too. With `--compare` it runs them twice.

The tide board app has no side effects, so you cannot see this with it. Write a small workflow that has one. It uses `Experiment` from the ContextPlay SDK, the same class the launcher uses to run each arm.

Make a folder for your own code.

```sh
mkdir -p my-app
ls -d my-app
```

```text
my-app
```

![Terminal showing this command and its output](screenshots/term-cf87e15b49dc.png)

Save this as `my-app/two_arms.py`.

```python
"""Count a side effect and find the first divergence between two workflow arms."""

import re

from contextplay import Edit, Experiment

RELEASE = {
    "extract": {"instruction": "Return only the time."},
    "write": {"instruction": "Open the survey gate"},
}
notices = []


def render(step, recipe, inputs):
    """Build the request for one call from its recipe and its input."""
    return {"system": recipe["instruction"], "user": inputs}


def infer(step, request):
    """Offline stand-in for a model client."""
    if step == "extract":
        return re.search(r"\d\d:\d\d", request["user"]).group()
    return f'{request["system"]} at {request["user"]}.'


def workflow(entry, invoke):
    """Two model calls, then a side effect: a notice goes out."""
    time = invoke("extract", entry)
    answer = invoke("write", time)
    notices.append(answer)
    return answer


experiment = Experiment(RELEASE, render, infer, workflow)
edit = Edit("write", "instruction", "Close the survey gate")

experiment.run("prompt", edit, snapshot={"step": "write", "inputs": "06:40"}, compare=True)
print("notices after prompt scope:", len(notices))

arms = experiment.run("workflow", edit, entry="North Pier low tide: 06:40.", compare=True)
print("notices after workflow scope:", len(notices))
for notice in notices:
    print("  sent:", notice)

for base, cand in zip(arms["baseline"]["calls"], arms["candidate"]["calls"]):
    same = base["request"] == cand["request"] and base["response"] == cand["response"]
    print(f'{base["step"]:8} {"same" if same else "differs"}')
    if not same:
        print("first divergence:", base["step"])
        break
```

The lines that matter:

| Lines | What they do |
| --- | --- |
| `RELEASE` | The original context for each model call, as plain data. A release is context that has been approved for use. |
| `render` | Builds the request for one call from its context and its input. |
| `infer` | Answers one request. Here it is an offline stand-in. |
| `workflow` | The app. It makes every model call through `invoke`, then appends to `notices`. That append is the side effect. |
| `Edit("write", "instruction", ...)` | The edit: one changed field of one call. |
| `experiment.run("prompt", ...)` | Prompt scope: the `write` call alone, from the input you give in `snapshot`. |
| `experiment.run("workflow", ...)` | Workflow scope: the whole `workflow` function, from `entry`. |
| The last loop | Walks the calls of both arms in order and stops at the first one that differs. |

Run it.

```sh
.venv-langgraph/bin/python my-app/two_arms.py
```

```text
notices after prompt scope: 0
notices after workflow scope: 2
  sent: Open the survey gate at 06:40.
  sent: Close the survey gate at 06:40.
extract  same
write    differs
first divergence: write
```

![Terminal showing this command and its output](screenshots/term-5cf849a1b498.png)

What this shows:

- **notices after prompt scope: 0** Prompt scope ran the `write` call in two arms and never ran the `workflow` function. No notice went out.
- **notices after workflow scope: 2** Workflow scope ran the `workflow` function once per arm. Two notices went out: one with the old wording and one with the wording you were only trying.
- `extract  same` and `write    differs` are the walk from step 5, this time over the recorded calls. The `extract` call had the same request and the same response in both arms. The `write` call did not.
- **first divergence: write** The arms first differ at the call you edited.

Here the side effect is a Python list. In a real app the second notice would be a real message that says `Close the survey gate`, sent to real people, from an experiment.

### Before you run a real workflow

- Workflow scope runs everything in the workflow, once per arm. Every tool call, write and send happens for real unless you replace it.
- Use test doubles for anything that sends, writes or charges. Run against test data, not production.
- The candidate arm runs wording that nobody has approved yet. Treat its output as an experiment, not as a result to act on.
- The launcher in this repository adds some protection. Each arm runs in a fresh process, in a temporary folder, without the credentials in your environment. It blocks network connections and blocks starting other programs. It does not block file access. It is process separation, not an operating system sandbox.
- Run only scripts and profiles you have reviewed.

## 7. Choose a scope

Use the scope that answers your question with the least running.

| Question | Prompt scope | Workflow scope |
| --- | --- | --- |
| What runs? | The edited call alone | The whole app, from its own input |
| Where does the call's input come from? | You supply it: the profile's `text`, `--input`, or a saved input | The app produces it from the entry |
| Steps per arm in this example | `writer` | `root`, `extract`, `writer` |
| Model calls per arm in this example | 1 | 2 |
| Budget with `--compare` in this example | 2 | 4 |
| Do side effects run? | No. The workflow function does not run. | Yes, once per arm |
| What does it show? | What the call answers for one input | That the app hands the call that input, and what the whole run returns |
| What does it miss? | Whether the real handoff matches your input, and anything after the call | Nothing about other inputs. It costs more and can cause side effects. |
| Use it when | You are trying wording and want a quick answer | You have wording you like and need to confirm it in the real chain |

A good routine uses both. Try wording in prompt scope until you like it. Then run workflow scope once and check that the candidate digests are equal. Equal digests connect the two: the quick runs were testing the request the real app sends.

Remove the files you made.

```sh
rm workflow.json prompt.json
rm -r my-app
ls -d my-app workflow.json prompt.json 2>/dev/null | wc -l | tr -d ' '
```

```text
0
```

![Terminal showing this command and its output](screenshots/term-e2edcf72b998.png)

## Try it yourself

Try different wording through the whole chain, with both arms.

```sh
.venv-langgraph/bin/python scripts/replay.py langgraph workflow --edit 'Inspect the gate' --compare | grep '"result"'
```

```text
      "result": "Open the survey gate at 06:40.",
      "result": "Inspect the gate at 06:40.",
```

![Terminal showing this command and its output](screenshots/term-643fe2d0cf40.png)

Then see the planner enforce a budget. Copy the app and its profile, lower the budget in the copy from four model calls to two, and ask for a workflow comparison. `--profile` tells the launcher to use the copy.

```sh
mkdir -p my-app
cp -r langgraph/standalone my-app/tide
.venv-langgraph/bin/python -c 'import pathlib; p = pathlib.Path("my-app/tide/replay.yaml"); p.write_text(p.read_text().replace("max_inferences: 4", "max_inferences: 2"))'
.venv-langgraph/bin/python scripts/replay.py langgraph workflow --compare --profile my-app/tide/replay.yaml
.venv-langgraph/bin/python scripts/replay.py langgraph workflow --profile my-app/tide/replay.yaml | grep -E '"(budget|result)"'
rm -r my-app
```

```text
Experiment refused. Check the pinned script, dependencies, planner, inputs and budget.
  "budget": 2,
      "result": "Close the survey gate at 06:40.",
```

![Terminal showing this command and its output](screenshots/term-e337caed8ca6.png)

The comparison needs four model calls and the copy allows two, so the planner refuses it. No arm starts. The candidate alone needs two, so it runs.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `Experiment refused.` on every replay command | `CONTEXTPLAY_PLANNER_EXECUTABLE` is not set in this terminal, or the planner is not installed | Run the `export` line from "Before you begin". If the file is missing, install the planner from [setup](setup.md). |
| `Experiment refused.` with `--input` in workflow scope | The input is not a whole board entry | Pass an entry shaped like `South Quay low tide: 17:25.`, with the final full stop |
| `Experiment refused.` with `--compare` in workflow scope only | The profile's `max_inferences` is below `4` | Restore the profile with `git checkout -- langgraph/standalone` |
| `ModuleNotFoundError: No module named 'contextplay'` | The command used `python3` instead of the environment | Use `.venv-langgraph/bin/python` exactly as written |
| `FileNotFoundError` for `workflow.json` or `prompt.json` | Step 2 or step 3 was skipped, or the files were already removed | Run steps 2 and 3 again |
| `A virtual environment already exists` from `uv venv` | You created the environment earlier | Skip the two `uv` lines |

More cases are in [troubleshooting](troubleshooting.md).

## What you learned

- Workflow scope runs the whole app from its own input. The trace shows every step, and `inferences` counts the model calls.
- With `--compare`, the whole app runs once per arm. Here that is four model calls, which is the full budget.
- Equal `writer_request_sha256` values in prompt scope and workflow scope prove the edited call received the same request both ways.
- The first divergence is the first step where the arms differ. For a clean edit, it is the call you edited.
- Side effects run in every arm of a workflow replay. Prompt scope does not run the workflow, so it causes none.
- Prompt scope is for trying wording. Workflow scope is for confirming it.

**Limit** A workflow replay checks one input, with offline stand-in models. It does not show how the edit behaves on other inputs or with a real model. Equal digests describe the request, not the quality of the answer.

Terms on this page are collected in the [glossary](glossary.md). To capture the handoff from a workflow run and reuse it, continue with [saved inputs](saved-inputs.md). The other examples are listed in the [examples index](examples-index.md).

## Next

- [Save a handoff and replay from it](saved-inputs.md)
- [All pages](README.md)

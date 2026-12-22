# Replay one call with an edit

**Beginner** · 25 minutes · Python 3.13, uv, the planner · offline

A tide board says `North Pier low tide: 06:40.` A small LangGraph app reads the time and writes `Open the survey gate at 06:40.` The survey team now wants to close the gate at low tide. What would the writer say with the new wording, if you change nothing in the app?

## What you will do

- Run the app as written and see **Open the survey gate at 06:40.**
- Run one call again with an edit and see **Close the survey gate at 06:40.**
- Put the original answer and the new answer side by side with `--compare`.
- Read every field of the JSON report.
- Change the input to `17:25` and the wording to `Inspect the gate` from the command line.
- See an input that is not approved stopped with **Experiment refused.**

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

The `export` line lasts for the current terminal only. Run it again in every new terminal.

## 1. Read the app

You are about to run part of this app again. Read it first, so you know what the parts are.

Open `langgraph/standalone/chain.py`. This is the whole file.

```python
"""Extract a survey time and turn it into a gate instruction."""

import logging
import re
from collections.abc import Callable
from typing import Any

from langchain_core.callbacks import CallbackManagerForLLMRun
from langchain_core.language_models.fake_chat_models import FakeListChatModel
from langchain_core.messages import BaseMessage
from langgraph.graph import END, START, MessagesState, StateGraph
from langsmith import tracing_context


def extract(entry: str) -> str:
    """Read the 24-hour time from a tide board entry."""
    reading = re.fullmatch(r"[^:\n]+ low tide: ((?:[01][0-9]|2[0-3]):[0-5][0-9])\.", entry)
    if reading is None:
        raise ValueError("Expected a tide board entry such as 'North Pier low tide: 06:40.'")
    return reading.group(1)


def write(text: str, instruction: str = "Open the survey gate") -> str:
    """Turn the extracted time into a gate instruction."""
    return f"{instruction} at {text}."


class OfflineModel(FakeListChatModel):
    """Run one local provider inside a native chat model call."""

    provider: Callable[[str], str]

    def _call(
        self,
        messages: list[BaseMessage],
        stop: list[str] | None = None,
        run_manager: CallbackManagerForLLMRun | None = None,
        **kwargs: Any,
    ) -> str:
        return self.provider(messages[-1].text)


def run(entry: str = "North Pier low tide: 06:40.") -> str:
    """Pass the time through graph state into the instruction node."""
    reader = OfflineModel(responses=[], provider=extract)
    writer = OfflineModel(responses=[], provider=write)

    def pick_time(state: MessagesState) -> MessagesState:
        return {"messages": [reader.invoke(state["messages"])]}

    def write_instruction(state: MessagesState) -> MessagesState:
        return {"messages": [writer.invoke([("user", state["messages"][-1].text)])]}

    graph = StateGraph(MessagesState)
    graph.add_node("pick_time", pick_time)
    graph.add_node("write_instruction", write_instruction)
    graph.add_edge(START, "pick_time")
    graph.add_edge("pick_time", "write_instruction")
    graph.add_edge("write_instruction", END)
    answer = graph.compile().invoke({"messages": [("user", entry)]})
    return answer["messages"][-1].text


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    with tracing_context(enabled=False):
        logging.info("%s", run())
```

What this shows:

The app has three functions that matter.

| Function | What it is | What it does |
| --- | --- | --- |
| `run` | The whole workflow | Builds a two-node graph and runs it on the board entry |
| `extract` | The first model call | Reads `06:40` out of `North Pier low tide: 06:40.` |
| `write` | The second model call | Turns `06:40` into `Open the survey gate at 06:40.` |

`OfflineModel` is a stand-in for a real model. It answers on your machine, the same way every time. No request leaves your computer.

Look at the `write` function. It receives two things: the `text` (the time) and an `instruction` (the wording). Together they are the **context** of that call: everything the call receives before it answers.

The file does not import ContextPlay. Nothing on this page changes it.

## 2. Read the profile

ContextPlay does not guess which call you may change. A **profile** says so. A profile is a small YAML file beside the app that names the call, the original wording, the new wording and the inputs that are approved for replay.

Open `langgraph/standalone/replay.yaml`. This is the whole file.

```yaml
# External registration for this reviewed offline app. Recheck the source before changing the pin.
format: two-call-v1
framework: langgraph
script: chain.py
sha256: abbfd45240425d8f5d917bf3c60745573e7e695db34e6098d9c47c00a8df6a7d
packages:
  langgraph: 1.3.3
  langchain-core: 1.9.5
binding: langgraph/writer
root: run
first: extract
writer: write
policy: offline-no-tools
# Only the writer instruction changes. Select a different candidate with --edit.
base: Open the survey gate
draft: Close the survey gate
# Workflow starts at entry. The isolated writer starts at text.
entry: 'North Pier low tide: 06:40.'
text: 06:40
input_pattern: '[A-Za-z -]+ low tide: (?:[01][0-9]|2[0-3]):[0-5][0-9]\.'
text_pattern: (?:[01][0-9]|2[0-3]):[0-5][0-9]
# Saved input lifetime, per-arm deadline and total budget including comparison.
ttl_seconds: 3600
timeout_seconds: 45
max_inferences: 4
```

### What each line means

| Line | Meaning |
| --- | --- |
| `script`, `sha256` | The app file and the SHA-256 of its exact bytes. This is the pin. If the file changes, replay refuses to run. |
| `packages` | The package versions that were reviewed. Other versions are refused. |
| `binding` | The name ContextPlay uses for the call you may change. Here it is `langgraph/writer`. |
| `root`, `first`, `writer` | The three functions from step 1: the workflow, the first call and the call you may change. |
| `policy` | `offline-no-tools`: the replay runs offline and no tools run. |
| `base` | The original instruction. |
| `draft` | The new instruction to try. A **draft** is a change you are trying that nobody has released yet. |
| `entry` | The approved input for the whole workflow. You use it on the next page. |
| `text` | The approved input for the writer alone. You use it on this page. |
| `input_pattern`, `text_pattern` | The shape other inputs must have to be accepted. |
| `ttl_seconds` | How long a saved input stays valid. See [saved inputs](saved-inputs.md). |
| `timeout_seconds` | The deadline for one run of the app. |
| `max_inferences` | The **budget**: the most model calls one command may make. |

The difference between `base` and `draft` is the **edit**. An edit is one changed field of one call. Here the field is the writer's instruction, and it changes from `Open the survey gate` to `Close the survey gate`.

Check the pin yourself. The digest of the file on disk must equal the `sha256` line. A **digest** is a short fingerprint of some bytes: change one byte and the digest changes.

```sh
shasum -a 256 langgraph/standalone/chain.py
```

```text
abbfd45240425d8f5d917bf3c60745573e7e695db34e6098d9c47c00a8df6a7d  langgraph/standalone/chain.py
```

![Terminal showing this command and its output](screenshots/term-678c2d7c8ae5.png)

**Check** The first column equals the `sha256` line in the profile.

## 3. Run only the candidate

Now run the writer again with the edit applied. Running a call again is a **replay**. The side of a replay that has your edit is the **candidate**.

The command names the launcher script, the profile to use (`langgraph`) and the scope (`prompt`). The **scope** is how much of the app runs. **Prompt scope** runs one call: the one the edit targets.

```sh
.venv-langgraph/bin/python scripts/replay.py langgraph prompt
```

```text
{
  "format": "two-call-v1",
  "id": "<run id>",
  "binding": "langgraph/writer",
  "scope": "prompt",
  "build": "cd0c182dcab0e9321b5db9a840798a2abb6035852e69e15622eeed6e2a95d5eb",
  "release": "a3823509f0f81b45d82cbd375b081b28545e132a6a7f0f22513358c2dc48a832",
  "draft": "c1d835986573b81ee0ce9e451630b58191df42482789e8d3fa48f4a6248ca645",
  "budget": 1,
  "arms": {
    "candidate": {
      "result": "Close the survey gate at 06:40.",
      "trace": [
        "writer"
      ],
      "inferences": 1,
      "writer_request_sha256": "2c2a357fa4fcb702421dc9542ccf2448c5c54c82257fd000cc24218ec314f584",
      "target": "visited",
      "revision": "f676009289eacf84824a6e5801fcd38e3fee7eaf6016c55c9ac9a103c98fd8aa"
    }
  }
}
```

![Terminal showing this command and its output](screenshots/term-b5c0f3edf96f.png)

The answer is on the `result` line: **Close the survey gate at 06:40.** The app file did not change. The edit came from the profile.

### What this shows, field by field

This is the whole report. Every replay command on this page prints one like it.

The top of the report describes the command.

| Field | Value here | Meaning |
| --- | --- | --- |
| `format` | `two-call-v1` | The name of this report layout. It matches the `format` line of the profile. |
| `id` | `<run id>` | A new random identifier for this run. It is different every time. |
| `binding` | `langgraph/writer` | The call the edit targets, as named in the profile. |
| `scope` | `prompt` | How much of the app ran. Here: the writer alone. |
| `build` | `cd0c182d...` | A digest of the reviewed setup: the profile's pins and rules, the Python version and the SDK version. |
| `release` | `a3823509...` | A digest of the original context: the binding with the `base` instruction. A **release** is context that has been approved for use. Your edit never changes this value. |
| `draft` | `c1d83598...` | A digest of the change you tried: the binding, the `base` instruction and the edited instruction. |
| `budget` | `1` | How many model calls the planner approved for this command. |
| `arms` | one entry | The runs that completed. An **arm** is one side of a replay. |

The **planner** is the small program you installed in setup. The launcher asks it for permission before anything runs. The planner checks the scope and the budget, then answers with the exact runs that are allowed.

Each arm has six fields.

| Field | Value here | Meaning |
| --- | --- | --- |
| `result` | `Close the survey gate at 06:40.` | The answer this arm produced. |
| `trace` | `["writer"]` | The steps that ran, in order. `writer` is the report's name for the `write` function. |
| `inferences` | `1` | How many model calls this arm made. |
| `writer_request_sha256` | `2c2a357f...` | A digest of the exact request the writer received: the binding, the text and the instruction. |
| `target` | `visited` | The edited call ran. The other possible value is `skipped`, for a run that never reached it. |
| `revision` | `f6760092...` | A digest of the context this arm ran with. Here that is the context with your edit in it. |

**If it does not match** Your `id` is always different. Your `build` can differ if your Python 3.13 patch version is not 3.13.12, because the Python version is part of that digest. Every other value should be identical to the one shown.

## 4. Run both arms with `--compare`

One answer alone does not tell you what changed. Add `--compare` to run the original wording too. The arm with the original context is the **baseline**.

The filter after the `|` keeps the lines you need for this step. Remove it to read the full report.

```sh
.venv-langgraph/bin/python scripts/replay.py langgraph prompt --compare | grep -E '"(budget|baseline|candidate|result|inferences|revision)"'
```

```text
  "budget": 2,
    "baseline": {
      "result": "Open the survey gate at 06:40.",
      "inferences": 1,
      "revision": "a3823509f0f81b45d82cbd375b081b28545e132a6a7f0f22513358c2dc48a832"
    "candidate": {
      "result": "Close the survey gate at 06:40.",
      "inferences": 1,
      "revision": "f676009289eacf84824a6e5801fcd38e3fee7eaf6016c55c9ac9a103c98fd8aa"
```

![Terminal showing this command and its output](screenshots/term-194c3c9ecac7.png)

What this shows:

- `arms` now holds two arms. The baseline says **Open the survey gate at 06:40.** The candidate says **Close the survey gate at 06:40.**
- Both arms received the same input, `06:40`. The only difference between them is the instruction. That is why you can trust the comparison.
- `budget` is `2`: one model call per arm.
- The baseline `revision` equals the `release` value from step 3. The baseline ran the released context, unchanged. The candidate `revision` is different because it holds your edit.

Each arm starts in its own fresh process. The baseline cannot leak anything into the candidate.

## 5. See what did not run

Prompt scope is small on purpose. Print the two fields that prove how small.

```sh
.venv-langgraph/bin/python scripts/replay.py langgraph prompt --compare > report.json
.venv-langgraph/bin/python -c 'import json; [print(name, arm["trace"], arm["inferences"], arm["target"]) for name, arm in json.load(open("report.json"))["arms"].items()]'
```

```text
baseline ['writer'] 1 visited
candidate ['writer'] 1 visited
```

![Terminal showing this command and its output](screenshots/term-5ffde528fcc6.png)

What this shows:

Each arm ran one step, `writer`, and made one model call. Compare that with the app in step 1.

| Part of the app | Ran in prompt scope? | How you can tell |
| --- | --- | --- |
| `write`, the edited call | Yes, once per arm | `trace` is `['writer']` |
| `extract`, the first call | No | It is not in `trace`, and `inferences` is `1`, not `2` |
| `run`, the graph | No | The workflow step is not in `trace`. The graph is never built. |
| Tools | No | The profile's policy is `offline-no-tools` |
| Network | No | The launcher blocks network connections inside each arm |

So where did `06:40` come from, if `extract` never ran? From the `text` line of the profile. In prompt scope the writer is handed its input directly. Nobody checked that the real graph would hand it the same thing. The next page, [replay a whole workflow](replay-workflow.md), does that check.

Remove the file when you have looked.

```sh
rm report.json
.venv-langgraph/bin/python scripts/replay.py langgraph prompt | grep '"result"'
```

```text
      "result": "Close the survey gate at 06:40.",
```

![Terminal showing this command and its output](screenshots/term-3d526b378e58.png)

## 6. Change the input with `--input`

The profile approves one input, `06:40`. To try another time, pass `--input`. In prompt scope, `--input` is the writer's input: a time, not a whole board entry.

```sh
.venv-langgraph/bin/python scripts/replay.py langgraph prompt --input '17:25' --compare | grep -E '"(result|writer_request_sha256)"'
```

```text
      "result": "Open the survey gate at 17:25.",
      "writer_request_sha256": "ece1f189bbf01e2ad4f2c3268b9ae6eeac1fbf47b8f9accf5e343a3aa956881b",
      "result": "Close the survey gate at 17:25.",
      "writer_request_sha256": "61e8f51396b2be987940c0143e6b40eeaed88d8beab42b3c08aafbcd154c632c",
```

![Terminal showing this command and its output](screenshots/term-d94022ea5db6.png)

What this shows:

- Both arms now answer for `17:25`. The first pair of lines is the baseline, the second is the candidate.
- Both `writer_request_sha256` values changed from the ones in step 3 and step 4. The request contains the text, so a new text gives a new digest.
- `--input` lasts for this one command. The profile still says `text: 06:40`.

`17:25` is accepted because it matches the profile's `text_pattern`, a 24-hour `HH:MM` time. Step 8 shows what happens when an input does not match.

## 7. Change the wording with `--edit`

The profile's draft says `Close the survey gate`. To try other wording, pass `--edit`. It replaces the draft instruction for this one command.

```sh
.venv-langgraph/bin/python scripts/replay.py langgraph prompt --edit 'Inspect the gate' --compare | grep -E '"(release|draft|result)"'
```

```text
  "release": "a3823509f0f81b45d82cbd375b081b28545e132a6a7f0f22513358c2dc48a832",
  "draft": "3cc0865ffbcd5c18e18fa7105c5e2b8cd8b81ebadeeb262f8f8aa7c7e5bfd915",
      "result": "Open the survey gate at 06:40.",
      "result": "Inspect the gate at 06:40.",
```

![Terminal showing this command and its output](screenshots/term-8a73713ecb9d.png)

What this shows:

- The candidate now says **Inspect the gate at 06:40.** The baseline is unchanged.
- `release` is the same value as in step 3. The original context was not touched.
- `draft` is a new value, because the change you tried is different.

An edit is temporary. Nothing is written back to the app or to the profile. Confirm that the profile still holds the original two lines.

```sh
grep -E '^(base|draft):' langgraph/standalone/replay.yaml
```

```text
base: Open the survey gate
draft: Close the survey gate
```

![Terminal showing this command and its output](screenshots/term-734bc49ae3ff.png)

You can combine both flags in one command.

```sh
.venv-langgraph/bin/python scripts/replay.py langgraph prompt --input '17:25' --edit 'Inspect the gate' | grep '"result"'
```

```text
      "result": "Inspect the gate at 17:25.",
```

![Terminal showing this command and its output](screenshots/term-adcfb813da22.png)

Without `--compare`, only the candidate runs, so there is one `result` line.

## 8. Try an input that is not approved

Replay only runs on inputs the profile approves. Try an input that is not a 24-hour time, then print the exit code of the command.

```sh
.venv-langgraph/bin/python scripts/replay.py langgraph prompt --input 'noon'
echo "exit code: $?"
```

```text
Experiment refused. Check the pinned script, dependencies, planner, inputs and budget.
exit code: 2
```

![Terminal showing this command and its output](screenshots/term-98d157816a4b.png)

What this shows:

- **Experiment refused.** is the whole answer. There is no report and no `result`.
- The exit code is `2`. A completed replay exits with `0`.
- `noon` does not match `text_pattern`, so the launcher stopped before it asked the planner and before it started any arm. No model call ran.
- The message is the same for every refusal. It lists the five things to check: the pinned script, the dependencies, the planner, the inputs and the budget. It does not say which one failed.
- A refused command is never retried for you.

This is the rule to remember: replay needs approved inputs. **Observation**, which records that calls happened, never enables replay by itself. Someone has to write the profile, and review the app it pins, before any call can run again.

## Try it yourself

Try a time at the edge of the pattern, with your own wording and both arms.

```sh
.venv-langgraph/bin/python scripts/replay.py langgraph prompt --input '23:59' --edit 'Lock the gate' --compare | grep '"result"'
```

```text
      "result": "Open the survey gate at 23:59.",
      "result": "Lock the gate at 23:59.",
```

![Terminal showing this command and its output](screenshots/term-8ed1b650038a.png)

Then try a time that looks right but is not a real 24-hour time.

```sh
.venv-langgraph/bin/python scripts/replay.py langgraph prompt --input '25:00'
```

```text
Experiment refused. Check the pinned script, dependencies, planner, inputs and budget.
```

![Terminal showing this command and its output](screenshots/term-dedfec250735.png)

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `Experiment refused.` on every replay command, including step 3 | `CONTEXTPLAY_PLANNER_EXECUTABLE` is not set in this terminal, or the planner is not installed | Run the `export` line from "Before you begin". If the file is missing, install the planner from [setup](setup.md). |
| `ModuleNotFoundError: No module named 'contextplay'` | The command used `python3` instead of the environment | Use `.venv-langgraph/bin/python` exactly as written |
| `Experiment refused.` after you edited `langgraph/standalone/chain.py` | The file no longer matches the `sha256` pin in the profile | Restore it with `git checkout -- langgraph/standalone` |
| `Experiment refused.` with `--input` | The input does not match `text_pattern` | In prompt scope, pass a 24-hour time such as `17:25`, not a board entry |
| `Experiment refused.` with `--edit ''` | The edit is empty | Pass at least one printable character on a single line |
| `A virtual environment already exists` from `uv venv` | You created the environment earlier | Skip the two `uv` lines |

More cases are in [troubleshooting](troubleshooting.md).

## What you learned

- An edit is one changed field of one call. Here it is the writer's instruction.
- A profile names the call, pins the app and approves the inputs. Replay refuses anything outside it.
- Prompt scope runs the edited call alone. `trace` and `inferences` show that the first call, the graph and tools did not run.
- `--compare` adds the baseline arm, in its own process, with the same input.
- `--input` and `--edit` change one command. Nothing is written back.
- `release` identifies the original context, `draft` identifies your change, and `writer_request_sha256` identifies the exact request the writer received.

**Limit** Prompt scope shows what the writer says for an input you chose. It does not show that the real workflow hands the writer that input, and it shows nothing about steps that come after. The models here are offline stand-ins, so the answers say nothing about the quality of a real model.

Terms on this page are collected in the [glossary](glossary.md). The other examples are listed in the [examples index](examples-index.md).

## Next

- [Replay a whole workflow with an edit](replay-workflow.md)
- [All pages](README.md)

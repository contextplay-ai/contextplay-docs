# Replay a reviewed LangGraph app with the launcher

**Do** · Advanced · 20 minutes · Python 3.13 through uv, the planner · offline

On the earlier pages you wrote each comparison yourself with `Experiment`. Nothing checked what you ran. What if a reviewer must approve the script, its inputs and the number of model calls before any arm starts?

The examples repository has that stricter path: the replay launcher, `scripts/replay.py`. It is built on the same `Experiment` class, and it adds a reviewed replay profile, the planner and a budget. It needs no change to the app. The app's two model calls are offline stand-ins with synthetic data, so nothing needs a server or a model key. The planner runs on your machine.

## What you will do

- Read a two-step chain that does not import ContextPlay.
- Read the replay profile that registers it.
- Compare the edit in prompt scope and see **Close the survey gate at 06:40.**
- Compare it in workflow scope and see the writer receive the same request.
- Try your own wording and input, and see an input the profile does not approve refused before any model call.

## Before you begin

Do the one-time setup in [Before you begin](example-langgraph.md#before-you-begin) on the LangGraph page, including the planner. The `export CONTEXTPLAY_PLANNER_EXECUTABLE` line must have run in this terminal.

## The app

The launcher's LangGraph app is `langgraph/standalone/chain.py`. It has two nodes and two model calls. It does not import ContextPlay.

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

## Step by step

1. `extract` and `write`. Two ordinary functions that play the part of a model. `extract` reads `06:40` out of the board entry. `write` puts an instruction in front of the time. The default instruction, `Open the survey gate`, is the context you will edit.
2. `OfflineModel`. A real LangChain chat model class. Its `_call` passes the last message to one of those functions.
3. `run`. Builds a reader model and a writer model, two nodes and three edges: start, `pick_time`, `write_instruction`, end.
4. `pick_time`. Calls the reader with the board entry. The reply is `06:40`.
5. `write_instruction`. Calls the writer with one new user message holding only the time. That time is the handoff.

## Where ContextPlay comes in

ContextPlay adds no line to `chain.py`. It reads the app from outside, and it adds one reviewed file beside it.

### With no code change: observe it

```sh
.venv-langgraph/bin/python langgraph/standalone/chain.py
.venv-langgraph/bin/python scripts/observe.py langgraph langgraph/standalone/chain.py
```

```text
Open the survey gate at 06:40.
Open the survey gate at 06:40.
ContextPlay langgraph · complete · graph=1, model=2 · dropped=0 · run <run id>
```

### The replay profile

The launcher does not accept any script. It needs a [replay profile](glossary.md#observation-and-the-example-runner): a reviewed file that names the script, pins its exact contents, and lists the approved inputs. The chain's profile is `langgraph/standalone/replay.yaml`.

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

| Field | Meaning |
| --- | --- |
| `script`, `sha256` | The approved file and the SHA-256 digest of its contents. Change one byte of `chain.py` and it no longer matches. |
| `packages` | The package versions the review covered. |
| `binding` | The [binding](glossary.md#observation-and-the-example-runner): the name of the place where the writer reads its context, `langgraph/writer`. It is the one call that may be edited. |
| `root`, `first`, `writer` | The three functions in the script: `run`, `extract` and `write`. |
| `policy` | `offline-no-tools` is the only value the launcher accepts. While an arm runs, the launcher refuses network connections and new processes, and it allows only the three functions named above, in order. |
| `base` | The original instruction. |
| `draft` | The edited instruction. A [draft](glossary.md#core-ideas) is an edit that has not been approved as the new original. |
| `entry` | The approved input for the whole graph. |
| `text` | The approved input for the writer alone. It is the handoff. |
| `input_pattern`, `text_pattern` | The shapes any replacement input must match. |
| `ttl_seconds` | How long a saved input stays valid. |
| `timeout_seconds` | The deadline for one arm. |
| `max_inferences` | The budget: the most model calls one command may make, comparison included. |

Before anything runs, the launcher asks the planner whether the experiment is allowed. The planner is the small program you installed in setup. It checks the request against the budget and answers with the exact steps to run. If the planner is missing or says no, nothing runs.

## Run it

### Prompt scope

`--compare` runs the baseline arm beside the candidate arm.

```sh
.venv-langgraph/bin/python scripts/replay.py langgraph prompt --compare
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
  "budget": 2,
  "arms": {
    "baseline": {
      "result": "Open the survey gate at 06:40.",
      "trace": [
        "writer"
      ],
      "inferences": 1,
      "writer_request_sha256": "d253d5c6cec1ad3b6093052d57c7638aa5c38987b978ed13a13b94266ad34a1d",
      "target": "visited",
      "revision": "a3823509f0f81b45d82cbd375b081b28545e132a6a7f0f22513358c2dc48a832"
    },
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

What this shows. Start with the two `result` lines: the baseline says **Open the survey gate at 06:40.** and the candidate says **Close the survey gate at 06:40.**

| Field | Meaning |
| --- | --- |
| `id` | The identifier of this report. It is new each time. |
| `binding` | The call that was edited. |
| `scope` | `prompt`: only the writer ran, with the profile's `text` as its input. |
| `build` | A digest of the profile, the Python version and the SDK version. |
| `release` | A digest of the original context. |
| `draft` | A digest of the edit you tried. |
| `budget` | The model calls the planner approved for this command. Two arms with one call each make 2. |
| `result` | The answer of that arm. |
| `trace` | The steps that ran in that arm, in order. |
| `inferences` | The model calls that arm made. |
| `writer_request_sha256` | The digest of the exact request the writer received. |
| `target` | `visited` means the edited call ran in this arm. |
| `revision` | A digest of the context that arm used. The baseline's equals `release`. |

The `extract` call does not appear. In prompt scope the writer is given `06:40` directly.

### Workflow scope

Workflow scope starts from the profile's `entry` and runs the real graph. The report has the same fields, so filter it to the lines that change.

```sh
.venv-langgraph/bin/python scripts/replay.py langgraph workflow --compare | grep -E '"(scope|budget|result|inferences|root|extract|writer|writer_request_sha256)"'
```

```text
  "scope": "workflow",
  "budget": 4,
      "result": "Open the survey gate at 06:40.",
        "root",
        "extract",
        "writer"
      "inferences": 2,
      "writer_request_sha256": "d253d5c6cec1ad3b6093052d57c7638aa5c38987b978ed13a13b94266ad34a1d",
      "result": "Close the survey gate at 06:40.",
        "root",
        "extract",
        "writer"
      "inferences": 2,
      "writer_request_sha256": "2c2a357fa4fcb702421dc9542ccf2448c5c54c82257fd000cc24218ec314f584",
```

What this shows.

- `"budget": 4`: two arms with two model calls each. That equals the profile's `max_inferences`, so this command uses the whole budget.
- Each `trace` is `root`, `extract`, `writer`. `root` is the script's `run` function, which builds the graph. It is not a model call. `writer` is the report's name for the `write` function.
- `"inferences": 2`: model calls only, so `root` adds none.
- Each `writer_request_sha256` equals the one for the same arm in [prompt scope](#prompt-scope). The writer received exactly the same request whether it ran alone or inside the graph.

Each arm ran in its own process, from a copy of `chain.py` in a temporary directory.

| | `scripts/replay.py` on the chain | `Experiment` in your own file |
| --- | --- | --- |
| Works on | A script with a reviewed replay profile | Any app whose model calls go through `invoke` |
| Change to the app | None | Model calls routed through `invoke` |
| Planner and budget | The planner approves the run and sets the budget | Not used. Nothing limits the number of calls. |
| Arms run in | Separate processes, from a copy of the script | The same process as your file |
| Inputs | Approved in the profile | Whatever you pass |
| Tools | Not supported. Only the two-call shape of `chain.py` can be registered. | Run again in each workflow arm |

**Limit.** Equal digests prove the requests were identical. They say nothing about whether a real model would give a better answer.

## Try one edit

Change the wording and the input of the tide chain. The replay launcher takes `--edit` to replace the draft instruction and `--input` to replace the input, for one command only. In prompt scope the input is the writer's input. In workflow scope it is the whole board entry.

```sh
.venv-langgraph/bin/python scripts/replay.py langgraph prompt --input '17:25' --edit 'Inspect the gate' | grep '"result"'
.venv-langgraph/bin/python scripts/replay.py langgraph workflow --input 'North Pier low tide: 17:25.' --edit 'Inspect the gate' --compare | grep '"result"'
```

```text
      "result": "Inspect the gate at 17:25.",
      "result": "Open the survey gate at 17:25.",
      "result": "Inspect the gate at 17:25.",
```

The first command has no `--compare`, so it prints only the candidate. The second prints the baseline, then the candidate. Nothing was written back to `replay.yaml`.

Offer an input the profile does not approve. The profile's `text_pattern` accepts a 24-hour time and nothing else.

```sh
.venv-langgraph/bin/python scripts/replay.py langgraph prompt --input 'noon' --edit 'Inspect the gate'
```

```text
Experiment refused. Check the pinned script, dependencies, planner, inputs and budget.
```

The refusal comes before any arm starts. No model call was made.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `Experiment refused. Check the pinned script, dependencies, planner, inputs and budget.` on the first replay | `CONTEXTPLAY_PLANNER_EXECUTABLE` is not set in this terminal | Run the `export` line from [Before you begin](example-langgraph.md#before-you-begin) on the LangGraph page again |
| The same refusal after `--input` | The input does not match the profile's pattern | Use a 24-hour `HH:MM` time in prompt scope, or a full board entry in workflow scope |
| `ModuleNotFoundError: No module named 'contextplay'` | The command used `python3`, not the environment | Start the command with `.venv-langgraph/bin/python` |
| `ModuleNotFoundError: No module named 'langgraph.graph'` | Your script is in the examples root, or you ran `python -c` from there, so Python found the local `langgraph/` folder first | Save your script in `my-app/` and run it as `my-app/<name>.py` |

The full table is in [If something went wrong](example-langgraph.md#if-something-went-wrong) on the LangGraph page.

## What you learned

- The replay launcher adds a reviewed profile, the planner and a budget around the same comparison, with no change to the app.
- The profile pins the script by digest and approves the inputs. An input outside its patterns is refused before any arm starts.
- Equal `writer_request_sha256` values in both scopes prove the writer received the same request.

**Limit.** The launchers run reviewed scripts in separate processes, which is not a security sandbox.

## Next

- Next: [Find the same hooks in the lesson files](example-langgraph.md#find-the-same-hooks-in-the-lesson-files)
- Previous: [Optional: a graph with a conditional branch](example-langgraph-branch.md)
- [Create a workspace and replay from the command line](cli-workspace.md)
- All LangGraph pages: [LangGraph in five examples](example-langgraph.md)

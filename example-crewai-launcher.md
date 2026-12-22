# CrewAI launcher: replay the repository's chain with no code changes

**Do** · Intermediate · 15 minutes · Python 3.13 through uv · offline

A repair order reads `Gasket kit GX-42: 2`. A two-task crew turns it into `Dispatch note: Reserve two Gasket kit GX-42 units.` You want to try `Priority dispatch` on the writer, but this time you do not want to add a single line to the app. Can you replay it in both scopes from the command line?

The app uses synthetic data and a stand-in model. It runs offline on your machine, with no server and no model key.

## What you will do

- Run and observe `crewai/standalone/chain.py` and see **agent=2, graph=1, model=2, task=2**.
- Read the registration file that lets the launcher replay it.
- Compare `Dispatch note` with `Priority dispatch` in prompt scope (**budget 2**) and in workflow scope (**budget 4**).
- Check that the writer received the same request in both scopes.
- Run the repository's own instrumented CrewAI lessons.

## Before you begin

Finish the one-time setup in [CrewAI: Before you begin](example-crewai.md#before-you-begin), including the `export CONTEXTPLAY_PLANNER_EXECUTABLE=...` line. This page uses the planner and the budget defined there. It helps to have worked through [the simple prompt page](example-crewai-simple-prompt.md), which explains scopes and arms.

## The app

The repository also ships a replay [launcher](glossary.md#observation-and-the-example-runner), `scripts/replay.py`. Replay runs a call again with an edit applied. The launcher replays one registered script per framework without any code in that script. For CrewAI that script is `crewai/standalone/chain.py`.

`crewai/standalone/chain.py` has two tasks and two model calls. This file is already in your clone.

```python
"""Extract repair order quantities and turn them into a dispatch note."""

from __future__ import annotations

import logging
import os
import re
from typing import Any

if __name__ == "__main__":
    # CrewAI reads its telemetry opt-out before the application creates a crew.
    os.environ["CREWAI_DISABLE_TELEMETRY"] = "true"
    os.environ["CREWAI_TRACING_ENABLED"] = "false"

from crewai import Agent, BaseLLM, Crew, Process, Task


def extract(entry: str) -> str:
    """Turn a repair order for two parts into a reservation request."""
    part, _, quantity = entry.partition(": ")
    if not part or quantity != "2":
        raise ValueError("This example expects a part and quantity of two.")
    return f"Reserve two {part} units."


def write(text: str, instruction: str = "Dispatch note") -> str:
    """Label the extracted reservation with the requested note heading."""
    return f"{instruction}: {text}"


class OfflineModel(BaseLLM):
    """Answer the task from its actual CrewAI message history."""

    def call(self, messages: str | list[dict[str, Any]], **kwargs: Any) -> str:
        """Return a deterministic answer through CrewAI."""
        text = messages if isinstance(messages, str) else "\n".join(
            item["content"] for item in messages if isinstance(item.get("content"), str)
        )
        if "[Extract]" in text:
            entry = re.search(r"^Repair order: ([^\n]+)$", text, re.MULTILINE)
            if not entry:
                raise ValueError("The extraction task requires a repair order.")
            return f"Final Answer: {extract(entry[1])}"
        draft = re.search(r"^This is the context you're working with:\n([^\n]+)$", text, re.MULTILINE)
        if not draft:
            raise ValueError("CrewAI did not pass the extraction to the writer.")
        return f"Final Answer: {write(draft[1])}"


def run(entry: str = "Gasket kit GX-42: 2") -> str:
    """Run the native CrewAI workflow with its local model."""
    model = OfflineModel(model="offline-repair-model")
    writer = Agent(
        role="Writer", goal="Write concise repair shop purchase notes", backstory="You order spare parts.",
        llm=model, allow_delegation=False, max_iter=4, max_retry_limit=0,
    )
    extractor = Agent(
        role="Extractor", goal="Identify the part and quantity", backstory="You source parts for a repair shop.",
        llm=model, allow_delegation=False, max_iter=4, max_retry_limit=0,
    )
    extract_task = Task(
        name="extract", description="[Extract] Identify the part and quantity.\nRepair order: {order}",
        expected_output="One concise finding.", agent=extractor,
    )
    write_task = Task(
        name="write", description="[Write] Draft a note from the preceding task.",
        expected_output="A one-line purchasing note.", agent=writer, context=[extract_task],
    )
    crew = Crew(
        agents=[extractor, writer], tasks=[extract_task, write_task], process=Process.sequential, tracing=False,
        verbose=False, cache=False, memory=False, planning=False, share_crew=False,
    )
    return crew.kickoff(inputs={"order": entry}).raw


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    logging.info("%s", run())
```

## Step by step

1. `extract(entry)` and `write(text, instruction)` are two plain functions at the top of the file. They hold what the two model calls do. `write` takes its heading as the argument `instruction`, with `Dispatch note` as the default.
2. `OfflineModel.call` tells the two tasks apart by the marker `[Extract]`. For the extraction task it calls `extract` on the repair order. For the writer task it calls `write` on the line CrewAI passed along.
3. `context=[extract_task]` on the writer task makes CrewAI put the extraction's output into the writer's prompt, after the line `This is the context you're working with:`. That is the handoff between the two tasks.
4. `Process.sequential` runs the extraction task and then the writer task.
5. `run(entry)` is the entry function. It starts the whole crew from one line of text.

## Where ContextPlay comes in

ContextPlay adds no line to `chain.py`. The file beside it, `crewai/standalone/replay.yaml`, registers the chain for replay:

```sh
cat crewai/standalone/replay.yaml
```

```text
# External registration for this reviewed offline app. Recheck the source before changing the pin.
format: two-call-v1
framework: crewai
script: chain.py
sha256: f498dceba83d77ad942d3a82a20bba5a233eae02a4346c72617723dc588a6ce4
packages:
  crewai: 1.15.52
binding: crewai/writer
root: run
first: extract
writer: write
policy: offline-no-tools
# Only the writer instruction changes. Select a different candidate with --edit.
base: Dispatch note
draft: Priority dispatch
# Workflow starts at entry. The isolated writer starts at text.
entry: 'Gasket kit GX-42: 2'
text: Reserve two Gasket kit GX-42 units.
input_pattern: '[A-Za-z0-9 -]+: 2'
text_pattern: Reserve two [A-Za-z0-9 -]+ units\.
# Saved input lifetime, per-arm deadline and total budget including comparison.
ttl_seconds: 3600
timeout_seconds: 45
max_inferences: 4
```

| Field | Meaning |
| --- | --- |
| `script`, `sha256` | The one file this registration covers, pinned by digest. If the file changes, the launcher refuses |
| `packages` | The exact `crewai` version required |
| `root`, `first`, `writer` | The entry function and the two model functions in the script |
| `format: two-call-v1` | The only shape the launcher accepts: one entry function and two model functions, called in that order |
| `policy: offline-no-tools` | A fixed label for that shape. The launcher's worker process refuses network connections and new processes |
| `base`, `draft` | The approved writer instruction and the draft. A [draft](glossary.md#core-ideas) is an edit you are trying |
| `entry`, `text` | The workflow input and the saved input for the writer |
| `max_inferences` | The budget: at most 4 model calls for one comparison |

Both scopes are supported for `chain.py`. Nothing else is: `prompt.py`, `tools.py`, `team.py` and the files in `my-app` have no registration, and none of them has the two-call shape. For those you use `Experiment`, as in [the five workflow pages](example-crewai.md#the-pages-in-order).

The launcher edits the `instruction` argument of `write`. That is why `chain.py` keeps its model logic in top-level functions: the launcher can find `run`, `extract` and `write` by name and watch each call.

## Run it

Run it unchanged, then observe it.

```sh
.venv-crewai/bin/python crewai/standalone/chain.py
.venv-crewai/bin/python scripts/observe.py crewai crewai/standalone/chain.py
```

```text
Dispatch note: Reserve two Gasket kit GX-42 units.
Dispatch note: Reserve two Gasket kit GX-42 units.
ContextPlay crewai · complete · agent=2, graph=1, model=2, task=2 · dropped=0 · run <run id>
```

What this shows. The answer appears twice, once per command. The summary counts one crew, two tasks, two agents and two model calls.

### Run the repository's instrumented lessons

The repository has its own instrumented CrewAI files: `crewai/prompt.py`, `crewai/chain.py`, `crewai/tools.py` and `crewai/team.py`. They use the same `Listener` and `listen` you added by hand, in a museum story. Their model is CrewAI's own OpenAI adapter connected to a mock transport inside the process, so it announces its model calls without any extra lines. Each file prints its answer and the kind of every event.

```sh
.venv-crewai/bin/python crewai/prompt.py
.venv-crewai/bin/python crewai/chain.py
.venv-crewai/bin/python crewai/tools.py
.venv-crewai/bin/python crewai/team.py
```

```text
Visitor information: Orbit opens at 10:30 in Hall B.
ContextPlay events: graph, task, agent, model, model, agent, task, graph
Visitor information: Orbit opens at 10:30 in Hall B.
ContextPlay events: graph, task, agent, model, model, agent, task, task, agent, model, model, agent, task, graph
Visitor information: Orbit opens at 10:30 in Hall B.
ContextPlay events: graph, task, agent, model, model, tool, tool, model, model, agent, task, graph
Visitor information: Orbit opens at 10:30 in Hall B.
ContextPlay events: graph, task, agent, model, model, tool, tool, model, model, agent, task, task, agent, model, model, agent, task, graph
```

What this shows. Each file prints the same answer and a different event list.

| File | Events | Reading |
| --- | --- | --- |
| `crewai/prompt.py` | Eight events | The sequence from [the simple prompt comparison](example-crewai-simple-prompt.md#try-one-edit) |
| `crewai/chain.py` | Fourteen events | One crew with two tasks. Each task has an agent and one model call |
| `crewai/tools.py` | Twelve events | The sequence from [the one-tool comparison](example-crewai-one-tool.md#try-one-edit) |
| `crewai/team.py` | Eighteen events | A research task with a tool, then a writer task |

These files print log lines that start with `HTTP Request: POST https://fixture.invalid`, `OpenAI API usage` or `OpenAI: Successfully validated tool`. [CrewAI: Before you begin](example-crewai.md#before-you-begin) explains them. Nothing leaves your machine.

## Try one edit

The registration's draft changes the writer instruction from `Dispatch note` to `Priority dispatch`. Compare it in prompt scope first, then in workflow scope.

### Compare in prompt scope

`--compare` runs the baseline arm beside the candidate arm, each in its own process. The launcher first asks the planner whether the comparison fits the budget.

```sh
.venv-crewai/bin/python scripts/replay.py crewai prompt --compare
```

```text
  "scope": "prompt",
  "budget": 2,
      "result": "Dispatch note: Reserve two Gasket kit GX-42 units.",
        "writer"
      "inferences": 1,
      "writer_request_sha256": "b5d63513f8e002c29d966ef8bed9afd441c95af3d5aeee678e3f1c1f982e3b0b",
      "result": "Priority dispatch: Reserve two Gasket kit GX-42 units.",
        "writer"
      "inferences": 1,
      "writer_request_sha256": "7b906aa7690e77c57d573c2076aaadd680783d0ea69a41123055d4db7ca96f7d",
```

What this shows. These are selected lines of a longer JSON report. `budget` is 2: one model call per arm. Each arm's trace holds one step, `writer`. The baseline starts with `Dispatch note` and the candidate with `Priority dispatch`. `writer_request_sha256` is a digest of the request the writer received.

### Compare in workflow scope

```sh
.venv-crewai/bin/python scripts/replay.py crewai workflow --compare
```

```text
  "scope": "workflow",
  "budget": 4,
      "result": "Dispatch note: Reserve two Gasket kit GX-42 units.",
        "root",
        "extract",
        "writer"
      "inferences": 2,
      "writer_request_sha256": "b5d63513f8e002c29d966ef8bed9afd441c95af3d5aeee678e3f1c1f982e3b0b",
      "result": "Priority dispatch: Reserve two Gasket kit GX-42 units.",
        "root",
        "extract",
        "writer"
      "inferences": 2,
      "writer_request_sha256": "7b906aa7690e77c57d573c2076aaadd680783d0ea69a41123055d4db7ca96f7d",
```

What this shows. Each arm now ran `root`, `extract` and `writer`. `root` is the script's entry function and is not a model call, so each arm made 2 inferences and the budget is 4.

**Check.** The candidate's `writer_request_sha256` is the same in both reports. The writer received the same request whether it ran alone or after the extraction task.

**Limit.** The launcher gives process separation, not an operating system sandbox. Run only reviewed, offline scripts with it.

### Try your own wording

Give the launcher your own wording and your own entry. `--edit` replaces the draft for this run, and in workflow scope `--input` replaces the entry.

```sh
.venv-crewai/bin/python scripts/replay.py crewai workflow --compare --edit "Rush order" --input "Filter kit AB-17: 2"
```

```text
      "result": "Dispatch note: Reserve two Filter kit AB-17 units.",
      "result": "Rush order: Reserve two Filter kit AB-17 units.",
```

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `Experiment refused. Check the pinned script, dependencies, planner, inputs and budget.` | `CONTEXTPLAY_PLANNER_EXECUTABLE` is not set in this shell, or `--input` does not fit the scope | Run the `export` lines from [CrewAI: Before you begin](example-crewai.md#before-you-begin). In workflow scope, `--input` must look like `Part name: 2` |
| The launcher refuses `chain.py` after you edited it | The file no longer matches the `sha256` pinned in `replay.yaml` | Restore the file. The registration covers only the reviewed version |

More cases are in [CrewAI: If something went wrong](example-crewai.md#if-something-went-wrong).

## What you learned

- `scripts/replay.py crewai` replays `crewai/standalone/chain.py` with no code in the script. A reviewed `replay.yaml` pins the file, the package version, the functions and the budget.
- The launcher supports both scopes for `chain.py` and for no other CrewAI file. For the other apps you use `Experiment`.
- Prompt scope runs the writer alone with a budget of 2. Workflow scope runs the whole chain with a budget of 4.
- Equal `writer_request_sha256` values show that the writer received the same request in both scopes.

## Next

- Previous: [Multiple agents with multiple tools](example-crewai-multi-agent.md)
- Next: [Create a workspace and replay from the command line](cli-workspace.md)
- Back to [CrewAI: five examples](example-crewai.md)

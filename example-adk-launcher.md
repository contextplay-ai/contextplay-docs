# Google ADK launcher: replay the repository's chain

**Do** · Intermediate · 20 minutes · Python 3.13 through uv and the planner · offline

The repository ships a two-agent chain that writes `Dispatch note: Reserve two Gasket kit GX-42 units.` Can you replay it with `Priority dispatch` as the heading without adding a single line of ContextPlay code to it?

Everything on this page is synthetic and offline. A stand-in model answers, so you need no server and no model key.

## What you will do

- Run and observe `adk/standalone/chain.py` and see **agent=3, model=2**.
- Read the registration file `adk/standalone/replay.yaml`.
- Compare `Priority dispatch` in prompt scope and in workflow scope with `scripts/replay.py`.
- Check that the writer received the same request in both scopes.
- Run the repository's instrumented ADK lessons.

## Before you begin

Do the one-time setup in [Google ADK: Before you begin](example-adk.md#before-you-begin). It creates `.venv-adk`, the `my-app` folder and the planner setting. Work in the root of your `contextplay-examples` clone. This page needs `CONTEXTPLAY_PLANNER_EXECUTABLE` from that setup. The [Multi-agent](example-adk-multi-agent.md) page explains `SequentialAgent` and handoffs.

## The app

The repository also ships a replay launcher, `scripts/replay.py`. Two words are new here. A **launcher** runs an example without changing its source. A **draft** is an edit you are trying that is not approved yet. Both are in the Glossary, under [observation](glossary.md#observation-and-the-example-runner) and [core ideas](glossary.md#core-ideas). The launcher replays one registered script per framework without any code in that script. For Google ADK that script is `adk/standalone/chain.py`.

`adk/standalone/chain.py` has two agents and two model calls. This file is already in your clone.

```python
"""Extract repair order quantities and turn them into a dispatch note."""

from __future__ import annotations

import asyncio
from collections.abc import AsyncGenerator
import logging

from google.adk.agents import LlmAgent, SequentialAgent
from google.adk.models import BaseLlm, LlmRequest, LlmResponse
from google.adk.runners import InMemoryRunner
from google.genai import types


def user_text(request: LlmRequest) -> str:
    """Read the submitted text from the ADK conversation."""
    for content in request.contents:
        if content.role == "user":
            for part in content.parts or ():
                if part.text:
                    return part.text
    raise ValueError("The workflow requires a text input.")


def extract(entry: str) -> str:
    """Turn a repair order for two parts into a reservation request."""
    part, _, quantity = entry.partition(": ")
    if not part or quantity != "2":
        raise ValueError("This example expects a part and quantity of two.")
    return f"Reserve two {part} units."


def write(text: str, instruction: str = "Dispatch note") -> str:
    """Label the extracted reservation with the requested note heading."""
    return f"{instruction}: {text}"


class OfflineModel(BaseLlm):
    """Respond deterministically to the same requests an ADK model receives."""

    stage: str

    async def generate_content_async(
        self, llm_request: LlmRequest, stream: bool = False,
    ) -> AsyncGenerator[LlmResponse, None]:
        """Read the request and emit one native ADK response."""
        if self.stage == "extract":
            answer = extract(user_text(llm_request))
        else:
            config = llm_request.config
            instruction = config.system_instruction if config else None
            if not isinstance(instruction, str) or not instruction.startswith("Draft from: <draft>"):
                raise ValueError("The previous agent did not supply a draft.")
            source, marker, _ = instruction.removeprefix("Draft from: <draft>").partition("</draft>")
            if not marker or not source:
                raise ValueError("The draft is empty or incomplete.")
            answer = write(source)
        yield LlmResponse(content=types.Content(role="model", parts=[types.Part(text=answer)]))


async def execute(entry: str) -> str:
    """Run a fresh in-memory ADK session."""
    extractor = LlmAgent(
        name="extractor", model=OfflineModel(model="offline-repair-model", stage="extract"),
        instruction="Extract the part name and quantity.", output_key="draft",
    )
    writer = LlmAgent(
        name="writer", model=OfflineModel(model="offline-repair-model", stage="write"),
        instruction="Draft from: <draft>{draft}</draft>",
    )
    agent = SequentialAgent(name="repair_chain", sub_agents=[extractor, writer])
    runner = InMemoryRunner(agent=agent, app_name="repair_orders")
    session = await runner.session_service.create_session(app_name=runner.app_name, user_id="buyer")
    message = types.Content(role="user", parts=[types.Part(text=entry)])
    answer = ""
    async for event in runner.run_async(user_id="buyer", session_id=session.id, new_message=message):
        if event.author == "writer" and event.is_final_response() and event.content:
            text = "".join(part.text or "" for part in event.content.parts or ())
            if text:
                answer = text
    if not answer:
        raise RuntimeError("The writer did not return a final answer.")
    return answer


def run(entry: str = "Gasket kit GX-42: 2") -> str:
    """Run the native ADK workflow with its local model."""
    return asyncio.run(execute(entry))


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    logging.info("%s", run())
```

## Step by step

1. `extract(entry)` and `write(text, instruction)` are two plain functions at the top of the file. They hold what the two model calls do. `write` takes its heading as the argument `instruction`, with `Dispatch note` as the default.
2. `OfflineModel` has a `stage`. In the `extract` stage it calls `extract` on the user text. In the `write` stage it calls `write` on the draft.
3. The extractor agent has `output_key="draft"`, so ADK stores its answer in session state under `draft`.
4. The writer's instruction is `Draft from: <draft>{draft}</draft>`. ADK fills in the stored draft, which is the handoff between the two agents.
5. `SequentialAgent` runs the extractor and then the writer.
6. `run(entry)` is the entry function. It starts the whole chain from one line of text.

## Where ContextPlay comes in

No line is added to `chain.py`. ContextPlay comes in through a registration file beside it and through the launcher.

The file beside it, `adk/standalone/replay.yaml`, registers the chain for replay:

```sh
cat adk/standalone/replay.yaml
```

```text
# External registration for this reviewed offline app. Recheck the source before changing the pin.
format: two-call-v1
framework: adk
script: chain.py
sha256: 402307592f57b9ed4c32fdeb6904e1fb4eb62d318bce10052a0d2786d22022fe
packages:
  google-adk: 2.16.1
binding: adk/writer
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
| `packages` | The exact `google-adk` version required |
| `root`, `first`, `writer` | The entry function and the two model functions in the script |
| `format: two-call-v1` | The only shape the launcher accepts: one entry function and two model functions, called in that order |
| `policy: offline-no-tools` | A fixed label for that shape. The launcher's worker process refuses network connections and new processes |
| `base`, `draft` | The approved writer instruction and the draft. A draft is an edit you are trying |
| `entry`, `text` | The workflow input and the saved input for the writer |
| `max_inferences` | The budget: at most 4 model calls for one comparison |

Both scopes are supported for `chain.py`. Nothing else is: `prompt.py`, `tools.py`, `team.py` and the files in `my-app` have no registration, and none of them has the two-call shape. For those you use `Experiment`, as on the five workflow pages from [Simple prompt](example-adk-simple-prompt.md) to [Multi-agent](example-adk-multi-agent.md).

The launcher edits the `instruction` argument of `write`. That is why `chain.py` keeps its model logic in top-level functions: the launcher can find `run`, `extract` and `write` by name and watch each call.

## Run it

Run it unchanged, then observe it.

```sh
.venv-adk/bin/python adk/standalone/chain.py
.venv-adk/bin/python scripts/observe.py adk adk/standalone/chain.py
```

```text
Dispatch note: Reserve two Gasket kit GX-42 units.
Dispatch note: Reserve two Gasket kit GX-42 units.
ContextPlay google-adk · complete · agent=3, model=2 · dropped=0 · run <run id>
```

What this shows. The answer appears twice, once per command. The summary counts three agents, which are the sequential agent and its two sub-agents, and two model calls.

### Run the repository's instrumented lessons

The repository has its own instrumented ADK files: `adk/prompt.py`, `adk/chain.py`, `adk/tools.py` and `adk/team.py`. They use the same `Callbacks` and `observe_events` you added by hand, in a museum story. Each prints its answer and the kind of every event.

```sh
.venv-adk/bin/python adk/prompt.py
.venv-adk/bin/python adk/chain.py
.venv-adk/bin/python adk/tools.py
.venv-adk/bin/python adk/team.py
```

```text
Visitor information: Orbit opens at 10:30 in Hall B.
ContextPlay events: model, model, agent
Visitor information: Orbit opens at 10:30 in Hall B.
ContextPlay events: model, model, agent, model, model, agent
Visitor information: Orbit opens at 10:30 in Hall B.
ContextPlay events: model, model, agent, tool, tool, agent, model, model, agent
Visitor information: Orbit opens at 10:30 in Hall B.
ContextPlay events: model, model, agent, tool, tool, agent, model, model, agent, model, model, agent, agent
```

What this shows. Each file prints the same answer and a different event list.

| File | Events | Reading |
| --- | --- | --- |
| `adk/prompt.py` | `model, model, agent` | The sequence from [Simple prompt](example-adk-simple-prompt.md#run-the-comparison-and-read-the-events) |
| `adk/chain.py` | That sequence twice | A researcher, then a writer |
| `adk/tools.py` | Nine events | The sequence from [One tool](example-adk-one-tool.md#try-one-edit) |
| `adk/team.py` | Thirteen events | A researcher with a tool, a writer, and one more `agent` event at the end |

The last `agent` event in `adk/team.py` comes from a third agent, `_StageAnswer`. It is a custom agent with no model. It reads the writer's answer from session state and emits one event of its own, which `observe_events` records.

## Try one edit

The registration holds the edit: `base: Dispatch note` is the baseline and `draft: Priority dispatch` is the candidate.

### Compare in prompt scope

`--compare` runs the baseline arm beside the candidate arm, each in its own process. The launcher first asks the planner whether the comparison fits the budget.

```sh
.venv-adk/bin/python scripts/replay.py adk prompt --compare
```

```text
  "scope": "prompt",
  "budget": 2,
      "result": "Dispatch note: Reserve two Gasket kit GX-42 units.",
        "writer"
      "inferences": 1,
      "writer_request_sha256": "f7583a336a50768b02b11474cdf5f57192e67a8ed5aa88dde95b81bda5634a5e",
      "result": "Priority dispatch: Reserve two Gasket kit GX-42 units.",
        "writer"
      "inferences": 1,
      "writer_request_sha256": "eb2e6540b4ade9bc44e1f41617939eb43bacf077b928171e8a34aca7c9c7439d",
```

What this shows. These are selected lines of a longer JSON report. `budget` is 2: one model call per arm. Each arm's trace holds one step, `writer`. The baseline starts with `Dispatch note` and the candidate with `Priority dispatch`. `writer_request_sha256` is a digest of the request the writer received.

### Compare in workflow scope

```sh
.venv-adk/bin/python scripts/replay.py adk workflow --compare
```

```text
  "scope": "workflow",
  "budget": 4,
      "result": "Dispatch note: Reserve two Gasket kit GX-42 units.",
        "root",
        "extract",
        "writer"
      "inferences": 2,
      "writer_request_sha256": "f7583a336a50768b02b11474cdf5f57192e67a8ed5aa88dde95b81bda5634a5e",
      "result": "Priority dispatch: Reserve two Gasket kit GX-42 units.",
        "root",
        "extract",
        "writer"
      "inferences": 2,
      "writer_request_sha256": "eb2e6540b4ade9bc44e1f41617939eb43bacf077b928171e8a34aca7c9c7439d",
```

What this shows. Each arm now ran `root`, `extract` and `writer`. `root` is the script's entry function and is not a model call, so each arm made 2 inferences and the budget is 4.

**Check.** The candidate's `writer_request_sha256` is the same in both reports. The writer received the same request whether it ran alone or after the extractor.

**Limit.** The launcher gives process separation, not an operating system sandbox. Run only reviewed, offline scripts with it.

### Try your own wording

Give the launcher your own wording and your own saved input. `--edit` replaces the draft for this run, and in prompt scope `--input` replaces the writer's saved input.

```sh
.venv-adk/bin/python scripts/replay.py adk prompt --compare --edit "Rush order" --input "Reserve two Filter kit AB-17 units."
```

```text
      "result": "Dispatch note: Reserve two Filter kit AB-17 units.",
      "result": "Rush order: Reserve two Filter kit AB-17 units.",
```

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `ModuleNotFoundError: No module named 'google.adk'` | The command used another framework's environment | Start the command with `.venv-adk/bin/python` |
| `Experiment refused. Check the pinned script, dependencies, planner, inputs and budget.` | `CONTEXTPLAY_PLANNER_EXECUTABLE` is not set in this shell, or `--input` does not fit the scope | Run the `export` line from "Before you begin". In prompt scope, `--input` must look like `Reserve two ... units.` |

If the launcher refuses because the script changed, the file no longer matches the `sha256` in `replay.yaml`. Restore `adk/standalone/chain.py` from your clone.

More symptoms are in the [Google ADK troubleshooting table](example-adk.md#if-something-went-wrong) and in [Troubleshooting](troubleshooting.md).

## What you learned

- The launcher replays a registered two-call script with no ContextPlay code in it.
- `replay.yaml` pins the script by digest and the package version, and names the entry function, the two model functions, the baseline and the draft.
- `scripts/replay.py adk` supports both scopes for `adk/standalone/chain.py` and for no other ADK file.
- An equal `writer_request_sha256` in both scopes shows the writer received the same request alone and after the extractor.

## Next

- Previous: [Multi-agent](example-adk-multi-agent.md)
- All Google ADK pages: [Google ADK](example-adk.md)

# CrewAI with one tool: a single agent with a single tool

**Do** · Beginner · 15 minutes · Python 3.13 through uv · offline

The buyer needs to know whether Cedar Parts has gasket kit GX-42 in stock. The model cannot know that. It asks the app to run a supplier lookup and writes `Stock note: Cedar Parts has 7 GX-42 kits and ships Thursday.` The buyer wants `Stock check` instead. If you compare that edit, how many times does the lookup run again?

The app uses a synthetic supplier lookup and a stand-in model. It runs offline on your machine, with no server and no model key.

## What you will do

- Run a crew whose agent asks CrewAI to run a tool, and see **Stock note: Cedar Parts has 7 GX-42 kits and ships Thursday.**
- Observe it and see two model turns and one tool run: **model=2, task=1, tool=1**.
- Compare an edit and count the tool runs: **tool runs 0** in prompt scope, **tool runs 2** in workflow scope.
- Read the tool events between the two model turns.

## Before you begin

Finish the one-time setup in [CrewAI: Before you begin](example-crewai.md#before-you-begin) and work through [the simple prompt page](example-crewai-simple-prompt.md) first. This page reuses its hook and its `Experiment` without explaining them again.

## The app

A [tool](glossary.md#framework-words) is a function the model can ask the app to run. This example is `crewai/standalone/tools.py` from the repository. This file is already in your clone.

```python
"""Use a local supplier lookup to prepare a stock note."""

from __future__ import annotations

import logging
import os
import json
import re
from typing import Any

if __name__ == "__main__":
    # CrewAI reads its telemetry opt-out before the application creates a crew.
    os.environ["CREWAI_DISABLE_TELEMETRY"] = "true"
    os.environ["CREWAI_TRACING_ENABLED"] = "false"

from crewai import Agent, BaseLLM, Crew, Process, Task
from crewai.tools import tool


@tool("lookup_supplier")
def lookup_supplier(sku: str) -> str:
    """Read local inventory and the next dispatch day for a replacement part."""
    if sku != "GX-42":
        raise ValueError(f"Unknown part {sku!r}")
    return f"Cedar Parts has 7 {sku} kits and ships Thursday."


class OfflineModel(BaseLLM):
    """Answer the task from its actual CrewAI message history."""

    def call(self, messages: str | list[dict[str, Any]], **kwargs: Any) -> str:
        """Return a deterministic answer or request a tool through CrewAI."""
        text = messages if isinstance(messages, str) else "\n".join(
            item["content"] for item in messages if isinstance(item.get("content"), str)
        )
        result = re.search(r"^Observation: (Cedar Parts .+)$", text, re.MULTILINE)
        if result:
            return "Final Answer: " + "Stock note: " + result[1]
        sku = re.search(r"^Part SKU: (.+)$", text, re.MULTILINE)
        if not sku:
            raise ValueError("The task requires a part SKU.")
        arguments = json.dumps({"sku": sku[1]})
        return f"Thought: Look up the part.\nAction: lookup_supplier\nAction Input: {arguments}"


def run() -> str:
    """Run the native CrewAI workflow with its local model."""
    model = OfflineModel(model="offline-repair-model")
    writer = Agent(
        role="Writer", goal="Write concise repair shop purchase notes", backstory="You order spare parts.",
        llm=model, allow_delegation=False, max_iter=4, max_retry_limit=0,
    )
    write = Task(
        name="write", description="Check local supplier stock.\nPart SKU: {sku}",
        expected_output="A one-line purchasing note.", agent=writer, tools=[lookup_supplier],
    )
    crew = Crew(
        agents=[writer], tasks=[write], process=Process.sequential, tracing=False,
        verbose=False, cache=False, memory=False, planning=False, share_crew=False,
    )
    return crew.kickoff(inputs={"sku": "GX-42"}).raw


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    logging.info("%s", run())
```

## Step by step

1. `@tool("lookup_supplier")` turns an ordinary function into a CrewAI tool with that name. CrewAI describes the tool to the model using the name, the argument types and the docstring.
2. `tools=[lookup_supplier]` on the `Task` makes the tool available for that task.
3. The model does not run the tool. It replies with three lines of text: a `Thought:`, an `Action:` with the tool name, and an `Action Input:` with the arguments as JSON. That reply means: please run this tool with these arguments.
4. CrewAI runs the function, appends the result to the conversation on a line that starts with `Observation:`, and calls the model again.
5. `OfflineModel.call` handles both turns. It first looks for an `Observation:` line with the stock sentence. If it finds one, it gives the final answer. If not, it asks for the lookup.

So one task leads to two model calls with one tool run between them.

## Where ContextPlay comes in

Save this as `my-app/crewai_tool_cp.py`. Every added or changed line ends with `# observe` or `# compare`.

```python
"""The CrewAI tool example with ContextPlay: observe each call, then compare one edit."""

from __future__ import annotations

import json
import os
import re
from typing import Any

# CrewAI reads its telemetry opt-out before the application creates a crew.
os.environ["CREWAI_DISABLE_TELEMETRY"] = "true"
os.environ["CREWAI_TRACING_ENABLED"] = "false"

from crewai import Agent, BaseLLM, Crew, Process, Task
from crewai.events.types.llm_events import LLMCallType  # observe
from crewai.llms.base_llm import llm_call_context  # observe
from crewai.tools import tool

from contextplay import Edit, Experiment  # compare
from contextplay.integrations import Observer  # observe
from contextplay.integrations.crewai import Listener, listen  # observe

# compare: the approved context, one entry per model call ("step").
RELEASE = {"write": {"instruction": "Stock note"}}
TOOL_RUNS: list[str] = []  # counts real tool executions for this page
EVENTS: list[dict[str, Any]] = []  # observe: every event lands here


class Sink:  # observe
    """Keep events in a list in this process."""

    def offer(self, event: dict[str, Any]) -> bool:
        EVENTS.append(event)
        return True


OBSERVER = Observer(Sink())  # observe


@tool("lookup_supplier")
def lookup_supplier(sku: str) -> str:
    """Read local inventory and the next dispatch day for a replacement part."""
    if sku != "GX-42":
        raise ValueError(f"Unknown part {sku!r}")
    TOOL_RUNS.append("lookup_supplier")
    return f"Cedar Parts has 7 {sku} kits and ships Thursday."


def render(step: str, recipe: dict[str, Any], inputs: str) -> dict[str, str]:  # compare
    """Build the request for one call from its recipe and its input."""
    return {"instruction": recipe["instruction"], "text": inputs}


def infer(step: str, request: dict[str, str]) -> str:  # compare
    """The stand-in model. The request decides the whole answer."""
    return f'{request["instruction"]}: {request["text"]}'


class OfflineModel(BaseLLM):
    """Answer the task from its actual CrewAI message history."""

    invoke: Any = None  # compare: supplied by the experiment

    def call(self, messages: str | list[dict[str, Any]], **kwargs: Any) -> str:
        """Report the model call on CrewAI's event bus around the real work."""
        task, agent = kwargs.get("from_task"), kwargs.get("from_agent")
        with llm_call_context():  # observe
            self._emit_call_started_event(messages, from_task=task, from_agent=agent)  # observe
            answer = self.reply(messages)
            self._emit_call_completed_event(answer, LLMCallType.LLM_CALL, task, agent, messages)  # observe
            return answer

    def reply(self, messages: str | list[dict[str, Any]]) -> str:
        """Ask for the lookup first, then write from its result."""
        text = messages if isinstance(messages, str) else "\n".join(
            item["content"] for item in messages if isinstance(item.get("content"), str)
        )
        result = re.search(r"^Observation: (Cedar Parts .+)$", text, re.MULTILINE)
        if result:
            return "Final Answer: " + self.invoke("write", result[1])  # compare
        sku = re.search(r"^Part SKU: (.+)$", text, re.MULTILINE)
        if not sku:
            raise ValueError("The task requires a part SKU.")
        arguments = json.dumps({"sku": sku[1]})
        return f"Thought: Look up the part.\nAction: lookup_supplier\nAction Input: {arguments}"


def workflow(entry: str, invoke: Any) -> str:  # compare: was run()
    """Run the native CrewAI workflow. Every answer goes through invoke."""
    model = OfflineModel(model="offline-repair-model", invoke=invoke)
    writer = Agent(
        role="Writer", goal="Write concise repair shop purchase notes", backstory="You order spare parts.",
        llm=model, allow_delegation=False, max_iter=4, max_retry_limit=0,
    )
    write = Task(
        name="write", description="Check local supplier stock.\nPart SKU: {sku}",
        expected_output="A one-line purchasing note.", agent=writer, tools=[lookup_supplier],
    )
    crew = Crew(
        agents=[writer], tasks=[write], process=Process.sequential, tracing=False,
        verbose=False, cache=False, memory=False, planning=False, share_crew=False,
    )
    with OBSERVER.run() as run_id:  # observe: one run ID per arm
        listener = Listener(OBSERVER, run_id, [crew, write, writer, model])  # observe
        with listen(listener):  # observe
            return crew.kickoff(inputs={"sku": entry}).raw


if __name__ == "__main__":
    experiment = Experiment(RELEASE, render, infer, workflow)
    edit = Edit("write", "instruction", "Stock check")
    saved = "Cedar Parts has 7 GX-42 kits and ships Thursday."
    prompt = experiment.run("prompt", edit, snapshot={"step": "write", "inputs": saved}, compare=True)
    print("after prompt scope: events", len(EVENTS), "tool runs", len(TOOL_RUNS))
    full = experiment.run("workflow", edit, entry="GX-42", compare=True)
    print("after workflow scope: events", len(EVENTS), "tool runs", len(TOOL_RUNS))
    for scope, arms in (("prompt", prompt), ("workflow", full)):
        for arm, data in arms.items():
            steps = [call["step"] for call in data["calls"]]
            print(f"{scope:8} {arm:9} {steps} -> {data['result']}")
    print("events in the workflow baseline arm:")
    for event in EVENTS:
        if event["run_id"] == EVENTS[0]["run_id"]:
            name = event["path"][-1:] if event["kind"] in ("tool", "read") else []
            print(" ", event["kind"], event["status"], *name)
```

No new hook line is needed for the tool. CrewAI announces tool usage on the same event bus, and the `Listener` already subscribes to it. The tool belongs to the task `write`, which is in the listener's list, so its events are accepted.

`TOOL_RUNS.append("lookup_supplier")` inside the tool counts real executions, so you can see when the tool runs. It is not part of ContextPlay.

Look at where `self.invoke("write", result[1])` sits. Only the second model turn, the one that writes the note, goes through the experiment. The first turn, which asks for the tool, stays inside the model class. That turn is observed by the hook, but it is not a step in `RELEASE` and cannot be edited.

## Run it

```sh
.venv-crewai/bin/python crewai/standalone/tools.py
```

```text
Stock note: Cedar Parts has 7 GX-42 kits and ships Thursday.
```

What this shows. The sentence after `Stock note:` is the tool's result. The model never knew it. CrewAI ran the lookup and gave the result back to the model as context for the second call.

### Observe the tool app

```sh
.venv-crewai/bin/python scripts/observe.py crewai crewai/standalone/tools.py
```

```text
ContextPlay crewai · complete · agent=1, graph=1, model=2, task=1, tool=1 · dropped=0 · run <run id>
```

What this shows. `model=2` is the two model turns: one to ask for the tool, one to answer. `tool=1` is the single run of `lookup_supplier`. The script counted the tool run without recording the part number or the stock sentence.

## Try one edit

The edit changes the `instruction` of the `write` step from `Stock note` to `Stock check`. The file runs it in prompt scope and then in workflow scope, each with a baseline arm beside a candidate arm, and counts the tool runs after each scope.

```sh
.venv-crewai/bin/python my-app/crewai_tool_cp.py
```

```text
after prompt scope: events 0 tool runs 0
after workflow scope: events 24 tool runs 2
prompt   baseline  ['write'] -> Stock note: Cedar Parts has 7 GX-42 kits and ships Thursday.
prompt   candidate ['write'] -> Stock check: Cedar Parts has 7 GX-42 kits and ships Thursday.
workflow baseline  ['write'] -> Stock note: Cedar Parts has 7 GX-42 kits and ships Thursday.
workflow candidate ['write'] -> Stock check: Cedar Parts has 7 GX-42 kits and ships Thursday.
events in the workflow baseline arm:
  graph attempted
  task attempted
  agent attempted
  model attempted
  model unknown
  tool attempted lookup_supplier
  tool complete lookup_supplier
  model attempted
  model unknown
  agent complete
  task complete
  graph complete
```

What this shows.

- After prompt scope there are 0 events and 0 tool runs. Prompt scope ran the `write` step alone from the saved input, `Cedar Parts has 7 GX-42 kits and ships Thursday.` The saved input is the tool result, so the tool was not needed.
- After workflow scope there are 24 events and 2 tool runs. Workflow scope runs the whole crew once per arm. The tool ran again in the baseline arm and again in the candidate arm.
- Each arm lists one step, `['write']`, although two model calls happened. The tool-choosing turn is not a step.

The twelve events of one arm, in order:

| Events | Meaning |
| --- | --- |
| `graph attempted`, `task attempted`, `agent attempted` | The crew, the task and the agent start |
| `model attempted`, `model unknown` | First model turn. The model asks for the tool |
| `tool attempted lookup_supplier`, `tool complete lookup_supplier` | CrewAI runs the tool. The event carries the tool name and nothing the tool read or returned |
| `model attempted`, `model unknown` | Second model turn. The model writes the note |
| `agent complete`, `task complete`, `graph complete` | The agent, the task and the crew finish |

**Limit.** A workflow-scope comparison runs every tool again, in both arms. If a tool sends, writes or charges, replace it with a test double before you compare.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| The hook records `graph`, `task`, `agent` and `tool` events but no `model` events | The model class does not announce its calls on CrewAI's event bus | Keep the announcement lines from [the simple prompt page](example-crewai-simple-prompt.md#where-contextplay-comes-in) |
| `tool runs` is higher than you expect | Workflow scope runs every tool again in every arm | Compare in prompt scope from a saved tool result, or replace the tool with a test double |

Install and import errors are in [CrewAI: If something went wrong](example-crewai.md#if-something-went-wrong).

## What you learned

- A CrewAI tool is a function decorated with `@tool`. The model asks for it with `Action:` and `Action Input:`, and CrewAI runs it and returns an `Observation:`.
- One task with one tool makes two model calls. Only the answering turn is a step in `RELEASE`.
- The same `Listener` records tool events with the tool name and nothing the tool read or returned.
- Prompt scope starts from the saved tool result and runs no tool. Workflow scope runs the tool again in every arm.

## Next

- Previous: [Retrieval: answer from passages found in a handbook](example-crewai-rag.md)
- Next: [Single agent with multiple tools](example-crewai-many-tools.md)
- Back to [CrewAI: five examples](example-crewai.md)

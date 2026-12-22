# CrewAI with many agents: multiple agents with multiple tools

**Do** · Intermediate · 15 minutes · Python 3.13 through uv · offline

The shop now runs a crew of two. A researcher checks shelf and price, then hands its findings to a writer, which checks the budget and writes `Buyer brief: ...`. The manager wants the writer to say `Approved order` instead. Can you change the writer alone, inside the whole crew, and see what each agent and tool did?

The app uses three synthetic lookups and a stand-in model. It runs offline on your machine, with no server and no model key.

## What you will do

- Run a two-agent crew and see **Buyer brief: Shelf count: 7 GX-42 kits. Unit price: 18.50 per GX-42 kit. Budget left: 400.00 this month.**
- Observe it and see **agent=2, graph=1, model=5, task=2, tool=3**.
- Compare an edit to the writer and see **Approved order: Shelf count: 7 GX-42 kits. Unit price: 18.50 per GX-42 kit. Budget left: 400.00 this month.**
- Learn what a workflow comparison does with tools: **tool runs 6** for three tools and two arms.

## Before you begin

Finish the one-time setup in [CrewAI: Before you begin](example-crewai.md#before-you-begin) and work through [the many-tools page](example-crewai-many-tools.md) first. This page reuses its two tools.

## The app

The last app is a crew of two. A researcher uses two tools and hands its findings to a writer, which uses a third tool of its own.

Save this as `my-app/crewai_team.py`.

```python
"""A researcher with two lookups hands findings to a writer with a budget lookup."""

from __future__ import annotations

import json
import logging
import os
import re
from typing import Any

if __name__ == "__main__":
    # CrewAI reads its telemetry opt-out before the application creates a crew.
    os.environ["CREWAI_DISABLE_TELEMETRY"] = "true"
    os.environ["CREWAI_TRACING_ENABLED"] = "false"

from crewai import Agent, BaseLLM, Crew, Process, Task
from crewai.tools import tool


@tool("check_stock")
def check_stock(sku: str) -> str:
    """Read how many kits of a replacement part are on the shelf."""
    if sku != "GX-42":
        raise ValueError(f"Unknown part {sku!r}")
    return f"Shelf count: 7 {sku} kits."


@tool("check_price")
def check_price(sku: str) -> str:
    """Read the current price of one kit of a replacement part."""
    if sku != "GX-42":
        raise ValueError(f"Unknown part {sku!r}")
    return f"Unit price: 18.50 per {sku} kit."


@tool("check_budget")
def check_budget(month: str) -> str:
    """Read what is left of the parts budget for a month."""
    if month != "current":
        raise ValueError(f"Unknown month {month!r}")
    return "Budget left: 400.00 this month."


def action(name: str, **arguments: str) -> str:
    """Write the text a model uses to ask CrewAI to run a tool."""
    return f"Thought: I need {name}.\nAction: {name}\nAction Input: {json.dumps(arguments)}"


class OfflineModel(BaseLLM):
    """Answer the task from its actual CrewAI message history."""

    def call(self, messages: str | list[dict[str, Any]], **kwargs: Any) -> str:
        """Play the researcher or the writer, one model turn at a time."""
        text = messages if isinstance(messages, str) else "\n".join(
            item["content"] for item in messages if isinstance(item.get("content"), str)
        )
        if "[Research]" in text:
            sku = re.search(r"^Part SKU: (.+)$", text, re.MULTILINE)
            if not sku:
                raise ValueError("The task requires a part SKU.")
            stock = re.search(r"^Observation: (Shelf count: .+)$", text, re.MULTILINE)
            price = re.search(r"^Observation: (Unit price: .+)$", text, re.MULTILINE)
            if not stock:
                return action("check_stock", sku=sku[1])
            if not price:
                return action("check_price", sku=sku[1])
            return f"Final Answer: {stock[1]} {price[1]}"
        findings = re.search(r"^Shelf count: .+$", text, re.MULTILINE)
        if not findings:
            raise ValueError("CrewAI did not pass the research to the writer.")
        funds = re.search(r"^Observation: (Budget left: .+)$", text, re.MULTILINE)
        if not funds:
            return action("check_budget", month="current")
        return f"Final Answer: Buyer brief: {findings[0]} {funds[1]}"


def run() -> str:
    """Run the native CrewAI workflow with its local model."""
    model = OfflineModel(model="offline-repair-model")
    researcher = Agent(
        role="Researcher", goal="Check shelf and price data", backstory="You source parts for a repair shop.",
        llm=model, allow_delegation=False, max_iter=6, max_retry_limit=0,
    )
    writer = Agent(
        role="Writer", goal="Write concise repair shop purchase notes", backstory="You order spare parts.",
        llm=model, allow_delegation=False, max_iter=6, max_retry_limit=0,
    )
    research = Task(
        name="research", description="[Research] Check stock and price.\nPart SKU: {sku}",
        expected_output="Two facts on one line.", agent=researcher, tools=[check_stock, check_price],
    )
    write = Task(
        name="write", description="[Write] Check the budget, then draft a brief from the preceding task.",
        expected_output="A one-line buyer brief.", agent=writer, context=[research], tools=[check_budget],
    )
    crew = Crew(
        agents=[researcher, writer], tasks=[research, write], process=Process.sequential, tracing=False,
        verbose=False, cache=False, memory=False, planning=False, share_crew=False,
    )
    return crew.kickoff(inputs={"sku": "GX-42"}).raw


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    logging.info("%s", run())
```

## Step by step

1. There are two `Agent` objects, a researcher and a writer, and two `Task` objects, one for each.
2. The `research` task has `tools=[check_stock, check_price]`. The `write` task has `tools=[check_budget]`. In this crew each task offers only its own tools to its agent.
3. `context=[research]` on the `write` task tells CrewAI to put the output of the `research` task into the writer's prompt. Passing one agent's output to the next is called a [handoff](glossary.md#core-ideas). Here task context carries the handoff.
4. `Process.sequential` runs `research` first and `write` second.
5. One `OfflineModel` serves both agents. It tells the tasks apart by the markers `[Research]` and `[Write]` in the task descriptions.
6. As researcher it chains the two lookups and reports both sentences. As writer it finds the researcher's line that starts with `Shelf count:`, asks for the budget, and writes the brief.
7. `action(name, **arguments)` accepts any arguments, because `check_budget` takes a month and the other tools take a part number.

## Where ContextPlay comes in

Save this as `my-app/crewai_team_cp.py`. Every added or changed line ends with `# observe` or `# compare`.

```python
"""The CrewAI team example with ContextPlay: observe each call, then compare one edit."""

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
RELEASE = {
    "research": {"instruction": "Findings"},
    "write": {"instruction": "Buyer brief"},
}
TOOL_RUNS: list[str] = []  # counts real tool executions for this page
EVENTS: list[dict[str, Any]] = []  # observe: every event lands here


class Sink:  # observe
    """Keep events in a list in this process."""

    def offer(self, event: dict[str, Any]) -> bool:
        EVENTS.append(event)
        return True


OBSERVER = Observer(Sink())  # observe


@tool("check_stock")
def check_stock(sku: str) -> str:
    """Read how many kits of a replacement part are on the shelf."""
    if sku != "GX-42":
        raise ValueError(f"Unknown part {sku!r}")
    TOOL_RUNS.append("check_stock")
    return f"Shelf count: 7 {sku} kits."


@tool("check_price")
def check_price(sku: str) -> str:
    """Read the current price of one kit of a replacement part."""
    if sku != "GX-42":
        raise ValueError(f"Unknown part {sku!r}")
    TOOL_RUNS.append("check_price")
    return f"Unit price: 18.50 per {sku} kit."


@tool("check_budget")
def check_budget(month: str) -> str:
    """Read what is left of the parts budget for a month."""
    if month != "current":
        raise ValueError(f"Unknown month {month!r}")
    TOOL_RUNS.append("check_budget")
    return "Budget left: 400.00 this month."


def action(name: str, **arguments: str) -> str:
    """Write the text a model uses to ask CrewAI to run a tool."""
    return f"Thought: I need {name}.\nAction: {name}\nAction Input: {json.dumps(arguments)}"


def render(step: str, recipe: dict[str, Any], inputs: str) -> dict[str, str]:  # compare
    """Build the request for one call from its recipe and its input."""
    return {"instruction": recipe["instruction"], "text": inputs}


def infer(step: str, request: dict[str, str]) -> str:  # compare
    """The stand-in model. The researcher reports facts. The writer adds a heading."""
    if step == "research":
        return request["text"]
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
        """Play the researcher or the writer, one model turn at a time."""
        text = messages if isinstance(messages, str) else "\n".join(
            item["content"] for item in messages if isinstance(item.get("content"), str)
        )
        if "[Research]" in text:
            sku = re.search(r"^Part SKU: (.+)$", text, re.MULTILINE)
            if not sku:
                raise ValueError("The task requires a part SKU.")
            stock = re.search(r"^Observation: (Shelf count: .+)$", text, re.MULTILINE)
            price = re.search(r"^Observation: (Unit price: .+)$", text, re.MULTILINE)
            if not stock:
                return action("check_stock", sku=sku[1])
            if not price:
                return action("check_price", sku=sku[1])
            return "Final Answer: " + self.invoke("research", f"{stock[1]} {price[1]}")  # compare
        findings = re.search(r"^Shelf count: .+$", text, re.MULTILINE)
        if not findings:
            raise ValueError("CrewAI did not pass the research to the writer.")
        funds = re.search(r"^Observation: (Budget left: .+)$", text, re.MULTILINE)
        if not funds:
            return action("check_budget", month="current")
        return "Final Answer: " + self.invoke("write", f"{findings[0]} {funds[1]}")  # compare


def workflow(entry: str, invoke: Any) -> str:  # compare: was run()
    """Run the native CrewAI workflow. Every answer goes through invoke."""
    model = OfflineModel(model="offline-repair-model", invoke=invoke)
    researcher = Agent(
        role="Researcher", goal="Check shelf and price data", backstory="You source parts for a repair shop.",
        llm=model, allow_delegation=False, max_iter=6, max_retry_limit=0,
    )
    writer = Agent(
        role="Writer", goal="Write concise repair shop purchase notes", backstory="You order spare parts.",
        llm=model, allow_delegation=False, max_iter=6, max_retry_limit=0,
    )
    research = Task(
        name="research", description="[Research] Check stock and price.\nPart SKU: {sku}",
        expected_output="Two facts on one line.", agent=researcher, tools=[check_stock, check_price],
    )
    write = Task(
        name="write", description="[Write] Check the budget, then draft a brief from the preceding task.",
        expected_output="A one-line buyer brief.", agent=writer, context=[research], tools=[check_budget],
    )
    crew = Crew(
        agents=[researcher, writer], tasks=[research, write], process=Process.sequential, tracing=False,
        verbose=False, cache=False, memory=False, planning=False, share_crew=False,
    )
    with OBSERVER.run() as run_id:  # observe: one run ID per arm
        listener = Listener(OBSERVER, run_id, [crew, research, write, researcher, writer, model])  # observe
        with listen(listener):  # observe
            return crew.kickoff(inputs={"sku": entry}).raw


if __name__ == "__main__":
    experiment = Experiment(RELEASE, render, infer, workflow)
    edit = Edit("write", "instruction", "Approved order")
    saved = "Shelf count: 7 GX-42 kits. Unit price: 18.50 per GX-42 kit. Budget left: 400.00 this month."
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

Three things differ from the single-agent examples.

| Line | What it does |
| --- | --- |
| `Listener(OBSERVER, run_id, [crew, research, write, researcher, writer, model])` | The list now names both tasks and both agents. A task that is missing from the list is not recorded |
| `RELEASE` with `research` and `write` | Two steps, one per agent's answering turn |
| `self.invoke("research", ...)` and `self.invoke("write", ...)` | Each agent's answering turn goes through the experiment under its own step name |

There is still one `listen` block around the one `kickoff`. A crew has one event bus subscription, however many agents it has.

## Run it

```sh
.venv-crewai/bin/python my-app/crewai_team.py
```

```text
Buyer brief: Shelf count: 7 GX-42 kits. Unit price: 18.50 per GX-42 kit. Budget left: 400.00 this month.
```

What this shows. The brief contains three facts from three tools. The first two crossed from the researcher to the writer through task context.

### Observe the team app

```sh
.venv-crewai/bin/python scripts/observe.py crewai my-app/crewai_team.py
```

```text
ContextPlay crewai · complete · agent=2, graph=1, model=5, task=2, tool=3 · dropped=0 · run <run id>
```

What this shows. `graph=1` is the crew. `task=2` and `agent=2` are the two tasks and the agent that worked on each. `model=5` is three researcher turns and two writer turns. `tool=3` is one run of each tool.

## Try one edit

The edit changes the writer's instruction from `Buyer brief` to `Approved order`. The researcher's step is left alone. The file runs the edit in prompt scope and then in workflow scope, each with a baseline arm beside a candidate arm.

```sh
.venv-crewai/bin/python my-app/crewai_team_cp.py
```

```text
after prompt scope: events 0 tool runs 0
after workflow scope: events 52 tool runs 6
prompt   baseline  ['write'] -> Buyer brief: Shelf count: 7 GX-42 kits. Unit price: 18.50 per GX-42 kit. Budget left: 400.00 this month.
prompt   candidate ['write'] -> Approved order: Shelf count: 7 GX-42 kits. Unit price: 18.50 per GX-42 kit. Budget left: 400.00 this month.
workflow baseline  ['research', 'write'] -> Buyer brief: Shelf count: 7 GX-42 kits. Unit price: 18.50 per GX-42 kit. Budget left: 400.00 this month.
workflow candidate ['research', 'write'] -> Approved order: Shelf count: 7 GX-42 kits. Unit price: 18.50 per GX-42 kit. Budget left: 400.00 this month.
events in the workflow baseline arm:
  graph attempted
  task attempted
  agent attempted
  model attempted
  model unknown
  tool attempted check_stock
  tool complete check_stock
  model attempted
  model unknown
  tool attempted check_price
  tool complete check_price
  model attempted
  model unknown
  agent complete
  task complete
  task attempted
  agent attempted
  model attempted
  model unknown
  tool attempted check_budget
  tool complete check_budget
  model attempted
  model unknown
  agent complete
  task complete
  graph complete
```

What this shows.

- Prompt scope ran `['write']` alone. Its saved input is the text the writer's answering turn received: the findings plus the budget sentence. No crew started, no tool ran and no event was recorded.
- Workflow scope ran `['research', 'write']` in each arm. The researcher ran before the edited writer, so the candidate answer is built from findings produced in that same arm.
- Workflow scope ran 6 tools: three tools in each of two arms. Every tool of every task runs again in every arm.
- Workflow scope recorded 52 events, 26 per arm.

The 26 events of one arm follow the crew's order of work.

| Events | Meaning |
| --- | --- |
| Line 1 | The crew starts |
| Lines 2 to 15 | The `research` task: task and agent start, three model turns with `check_stock` and `check_price` between them, agent and task finish |
| Lines 16 to 25 | The `write` task: task and agent start, two model turns with `check_budget` between them, agent and task finish |
| Line 26 | The crew finishes |

The two scopes answer different questions. Prompt scope shows what the writer does with a known input, at the cost of one model call per arm. Workflow scope shows the edit inside the whole crew, at the cost of five model calls and three tool runs per arm.

### Try your own wording

Try a different edit on the crew without changing any file. This runs workflow scope only.

```sh
.venv-crewai/bin/python -P -c "
import sys; sys.path.insert(0, 'my-app')
import crewai_team_cp as app
from contextplay import Edit, Experiment
experiment = Experiment(app.RELEASE, app.render, app.infer, app.workflow)
arms = experiment.run('workflow', Edit('write', 'instruction', 'Hold for review'), entry='GX-42', compare=True)
for arm, data in arms.items():
    print(arm, '->', data['result'])"
```

```text
baseline -> Buyer brief: Shelf count: 7 GX-42 kits. Unit price: 18.50 per GX-42 kit. Budget left: 400.00 this month.
candidate -> Hold for review: Shelf count: 7 GX-42 kits. Unit price: 18.50 per GX-42 kit. Budget left: 400.00 this month.
```

Only the candidate changes. `RELEASE` in the file still says `Buyer brief`.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| Events for one task are missing | The task is not in the `Listener` list | Name every task and every agent in the list, as `workflow` does |
| An error that says `CrewAI did not pass the research to the writer.` | The `write` task lost `context=[research]`, so the findings never reached the writer | Keep `context=[research]` on the `write` task |
| `ValueError: wrong selected step` | In prompt scope, the `snapshot` step differs from the edited step | Give the same step name in `snapshot` and in `Edit` |

Install and import errors are in [CrewAI: If something went wrong](example-crewai.md#if-something-went-wrong).

## What you learned

- A crew with two agents runs two tasks in order. `context=[research]` carries the researcher's output to the writer as a handoff.
- One `Listener` and one `listen` block cover the whole crew, as long as its list names every task and agent.
- Each agent's answering turn is its own step in `RELEASE`, so you can edit the writer and leave the researcher alone.
- Prompt scope runs the writer alone from a saved input. Workflow scope runs both agents and every tool again in each arm: **tool runs 6** for three tools and two arms.

**Limit.** Every model on this page is a deterministic stand-in. The comparison proves which request each call received and that only the edited field changed. It says nothing about how a real model would answer.

## Next

- Previous: [Single agent with multiple tools](example-crewai-many-tools.md)
- Next: [Replay the repository's chain with the launcher](example-crewai-launcher.md)
- Back to [CrewAI: five examples](example-crewai.md)

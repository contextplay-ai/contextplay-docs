# CrewAI with many tools: a single agent with multiple tools

**Do** · Intermediate · 15 minutes · Python 3.13 through uv · offline

A customer wants a quote for gasket kit GX-42. The agent checks the shelf, then the price, and writes `Quote: Shelf count: 7 GX-42 kits. Unit price: 18.50 per GX-42 kit.` The shop wants `Firm quote` on the heading. Which tool ran when, and what does the edit cost in tool runs?

The app uses two synthetic lookups and a stand-in model. It runs offline on your machine, with no server and no model key.

## What you will do

- Run one agent that chains two tools and see **Quote: Shelf count: 7 GX-42 kits. Unit price: 18.50 per GX-42 kit.**
- Observe it and see **model=3, task=1, tool=2**.
- Compare an edit and see **tool runs 4** after workflow scope.
- Read the chain in the events: `check_stock` between the first two model turns, `check_price` between the last two.

## Before you begin

Finish the one-time setup in [CrewAI: Before you begin](example-crewai.md#before-you-begin) and work through [the one-tool page](example-crewai-one-tool.md) first. This page builds on its tool loop.

## The app

Here one agent has two tools and chains them: it checks stock, then price, then writes a quote from both results.

Save this as `my-app/crewai_multitool.py`.

```python
"""Chain two local lookups, stock then price, to prepare a quote."""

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


def action(name: str, sku: str) -> str:
    """Write the text a model uses to ask CrewAI to run a tool."""
    return f"Thought: I need {name}.\nAction: {name}\nAction Input: {json.dumps({'sku': sku})}"


class OfflineModel(BaseLLM):
    """Answer the task from its actual CrewAI message history."""

    def call(self, messages: str | list[dict[str, Any]], **kwargs: Any) -> str:
        """Ask for the next missing lookup, or write the quote once both are in."""
        text = messages if isinstance(messages, str) else "\n".join(
            item["content"] for item in messages if isinstance(item.get("content"), str)
        )
        sku = re.search(r"^Part SKU: (.+)$", text, re.MULTILINE)
        if not sku:
            raise ValueError("The task requires a part SKU.")
        stock = re.search(r"^Observation: (Shelf count: .+)$", text, re.MULTILINE)
        price = re.search(r"^Observation: (Unit price: .+)$", text, re.MULTILINE)
        if not stock:
            return action("check_stock", sku[1])
        if not price:
            return action("check_price", sku[1])
        return f"Final Answer: Quote: {stock[1]} {price[1]}"


def run() -> str:
    """Run the native CrewAI workflow with its local model."""
    model = OfflineModel(model="offline-repair-model")
    quoter = Agent(
        role="Quoter", goal="Quote spare parts from shelf and price data", backstory="You price repair jobs.",
        llm=model, allow_delegation=False, max_iter=6, max_retry_limit=0,
    )
    quote = Task(
        name="quote", description="Check stock, then price, then write a quote.\nPart SKU: {sku}",
        expected_output="A one-line quote.", agent=quoter, tools=[check_stock, check_price],
    )
    crew = Crew(
        agents=[quoter], tasks=[quote], process=Process.sequential, tracing=False,
        verbose=False, cache=False, memory=False, planning=False, share_crew=False,
    )
    return crew.kickoff(inputs={"sku": "GX-42"}).raw


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    logging.info("%s", run())
```

## Step by step

1. `check_stock` and `check_price` are two tools made with `@tool`. Each returns one sentence.
2. `tools=[check_stock, check_price]` on the task makes both available. The model picks one by writing its name after `Action:`.
3. `action(name, sku)` builds the three lines of text that ask CrewAI to run a tool.
4. `OfflineModel.call` decides the next move from the `Observation:` lines so far. If no stock observation exists it asks for `check_stock`. If no price observation exists it asks for `check_price`. When both exist it gives the final answer.
5. CrewAI repeats the loop from [the one-tool page](example-crewai-one-tool.md#step-by-step) until the model writes `Final Answer:`. The order is model, tool, model, tool, model.
6. `max_iter=6` on the agent is the largest number of loop rounds CrewAI allows. Three model turns fit inside it.

## Where ContextPlay comes in

Save this as `my-app/crewai_multitool_cp.py`. Every added or changed line ends with `# observe` or `# compare`.

```python
"""The CrewAI two-tool example with ContextPlay: observe each call, then compare one edit."""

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
RELEASE = {"write": {"instruction": "Quote"}}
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


def action(name: str, sku: str) -> str:
    """Write the text a model uses to ask CrewAI to run a tool."""
    return f"Thought: I need {name}.\nAction: {name}\nAction Input: {json.dumps({'sku': sku})}"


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
        """Ask for the next missing lookup, or write the quote once both are in."""
        text = messages if isinstance(messages, str) else "\n".join(
            item["content"] for item in messages if isinstance(item.get("content"), str)
        )
        sku = re.search(r"^Part SKU: (.+)$", text, re.MULTILINE)
        if not sku:
            raise ValueError("The task requires a part SKU.")
        stock = re.search(r"^Observation: (Shelf count: .+)$", text, re.MULTILINE)
        price = re.search(r"^Observation: (Unit price: .+)$", text, re.MULTILINE)
        if not stock:
            return action("check_stock", sku[1])
        if not price:
            return action("check_price", sku[1])
        return "Final Answer: " + self.invoke("write", f"{stock[1]} {price[1]}")  # compare


def workflow(entry: str, invoke: Any) -> str:  # compare: was run()
    """Run the native CrewAI workflow. Every answer goes through invoke."""
    model = OfflineModel(model="offline-repair-model", invoke=invoke)
    quoter = Agent(
        role="Quoter", goal="Quote spare parts from shelf and price data", backstory="You price repair jobs.",
        llm=model, allow_delegation=False, max_iter=6, max_retry_limit=0,
    )
    quote = Task(
        name="quote", description="Check stock, then price, then write a quote.\nPart SKU: {sku}",
        expected_output="A one-line quote.", agent=quoter, tools=[check_stock, check_price],
    )
    crew = Crew(
        agents=[quoter], tasks=[quote], process=Process.sequential, tracing=False,
        verbose=False, cache=False, memory=False, planning=False, share_crew=False,
    )
    with OBSERVER.run() as run_id:  # observe: one run ID per arm
        listener = Listener(OBSERVER, run_id, [crew, quote, quoter, model])  # observe
        with listen(listener):  # observe
            return crew.kickoff(inputs={"sku": entry}).raw


if __name__ == "__main__":
    experiment = Experiment(RELEASE, render, infer, workflow)
    edit = Edit("write", "instruction", "Firm quote")
    saved = "Shelf count: 7 GX-42 kits. Unit price: 18.50 per GX-42 kit."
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

Nothing new is needed for a second tool. The one `Listener` receives every tool announcement for its task, and each `tool` event carries the name of the tool that ran.

The experiment has one step, `write`. Its input is the two observations joined into one string. Both tool-choosing turns stay inside the model class.

## Run it

```sh
.venv-crewai/bin/python my-app/crewai_multitool.py
```

```text
Quote: Shelf count: 7 GX-42 kits. Unit price: 18.50 per GX-42 kit.
```

What this shows. The quote joins the two tool results in the order the agent requested them.

### Observe the two-tool app

```sh
.venv-crewai/bin/python scripts/observe.py crewai my-app/crewai_multitool.py
```

```text
ContextPlay crewai · complete · agent=1, graph=1, model=3, task=1, tool=2 · dropped=0 · run <run id>
```

What this shows. Three model turns and two tool runs, from one agent on one task. The script works on your own file as well as on the repository's files, because it watches CrewAI and not your code.

## Try one edit

The edit changes the `instruction` of the `write` step from `Quote` to `Firm quote`. The file runs it in prompt scope and then in workflow scope, each with a baseline arm beside a candidate arm.

```sh
.venv-crewai/bin/python my-app/crewai_multitool_cp.py
```

```text
after prompt scope: events 0 tool runs 0
after workflow scope: events 32 tool runs 4
prompt   baseline  ['write'] -> Quote: Shelf count: 7 GX-42 kits. Unit price: 18.50 per GX-42 kit.
prompt   candidate ['write'] -> Firm quote: Shelf count: 7 GX-42 kits. Unit price: 18.50 per GX-42 kit.
workflow baseline  ['write'] -> Quote: Shelf count: 7 GX-42 kits. Unit price: 18.50 per GX-42 kit.
workflow candidate ['write'] -> Firm quote: Shelf count: 7 GX-42 kits. Unit price: 18.50 per GX-42 kit.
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
  graph complete
```

What this shows.

- Prompt scope: 0 events and 0 tool runs. The saved input already holds both observations.
- Workflow scope: 32 events and 4 tool runs. Two tools ran in each of two arms.
- The events show the chain. `check_stock` runs between the first and second model turns, and `check_price` between the second and third. The tool name in each `tool` event tells you which tool the agent picked.

Sixteen events per arm break down as six for the start and end of the crew, task and agent, six for three model turns, and four for two tool runs.

**Limit.** Workflow scope runs both tools again in both arms. If a tool sends, writes or charges, replace it with a test double before you compare.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| The hook records `tool` events but no `model` events | The model class does not announce its calls on CrewAI's event bus | Keep the announcement lines from [the simple prompt page](example-crewai-simple-prompt.md#where-contextplay-comes-in) |
| `tool runs` is higher than you expect | Workflow scope runs every tool again in every arm | Compare in prompt scope from a saved input that holds both observations |

Install and import errors are in [CrewAI: If something went wrong](example-crewai.md#if-something-went-wrong).

## What you learned

- One agent can chain tools. The model picks each one by name, and CrewAI loops until `Final Answer:`.
- A second tool needs no new hook line. Each `tool` event names the tool that ran, so the events show the order of the chain.
- Both tool-choosing turns stay outside `RELEASE`. Only the answering turn is a step.
- Prompt scope starts from the joined observations and runs no tool. Workflow scope runs both tools in each arm.

## Next

- Previous: [Single agent with a single tool](example-crewai-one-tool.md)
- Next: [Multiple agents with multiple tools](example-crewai-multi-agent.md)
- Back to [CrewAI: five examples](example-crewai.md)

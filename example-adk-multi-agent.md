# Google ADK multi-agent: two agents and three tools

**Do** · Intermediate · 30 minutes · Python 3.13 through uv · offline

A researcher agent checks stock and price. A writer agent checks the budget and writes `Buyer brief: ...`. The buyer wants the brief to start with `Approved order`. Can you change the writer alone and still see the whole team run?

Everything on this page is synthetic and offline. A stand-in model answers, so you need no server and no model key.

## What you will do

- Run a two-agent team and see **Buyer brief: 7 GX-42 kits are in stock. One GX-42 kit costs 18.50. The parts budget has 400.00 left.**
- Observe it and see **agent=3, model=5, tool=3**.
- Put the hook on both agents and read 24 events per arm.
- Compare an edit to the writer and see **Approved order: 7 GX-42 kits are in stock. One GX-42 kit costs 18.50. The parts budget has 400.00 left.**
- Learn what a workflow comparison does with tools: **tool runs 6** for three tools and two arms.

## Before you begin

Do the one-time setup in [Google ADK: Before you begin](example-adk.md#before-you-begin). It creates `.venv-adk`, the `my-app` folder and the planner setting. Work in the root of your `contextplay-examples` clone. Finish [Many tools](example-adk-many-tools.md) first. This page splits that app into two agents.

## The app

The last app is a team. A researcher agent uses two tools and hands its findings to a writer agent, which uses a third tool of its own. One term is new: **handoff**, the value one agent passes to the next. It is in the [Glossary](glossary.md#core-ideas).

Save this as `my-app/adk_team.py`.

```python
"""A researcher with two lookups hands findings to a writer with a budget lookup."""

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


def check_stock(sku: str) -> dict[str, str]:
    """Read how many kits of a replacement part are on the shelf."""
    if sku != "GX-42":
        raise ValueError(f"Unknown part {sku!r}")
    return {"fact": f"7 {sku} kits are in stock."}


def check_price(sku: str) -> dict[str, str]:
    """Read the current price of one kit of a replacement part."""
    if sku != "GX-42":
        raise ValueError(f"Unknown part {sku!r}")
    return {"fact": f"One {sku} kit costs 18.50."}


def check_budget() -> dict[str, str]:
    """Read what is left of this month's parts budget."""
    return {"fact": "The parts budget has 400.00 left."}


def tool_facts(request: LlmRequest) -> dict[str, str]:
    """Collect the tool results that ADK has added to the conversation so far."""
    facts = {}
    for content in request.contents:
        for part in content.parts or ():
            result = part.function_response
            if result and isinstance((result.response or {}).get("fact"), str):
                facts[result.name] = result.response["fact"]
    return facts


def call(name: str, **args: str) -> LlmResponse:
    """Build the response a model gives when it wants ADK to run a tool."""
    return LlmResponse(content=types.Content(role="model", parts=[
        types.Part.from_function_call(name=name, args=args),
    ]))


def say(text: str) -> LlmResponse:
    """Build the response a model gives when it answers in text."""
    return LlmResponse(content=types.Content(role="model", parts=[types.Part(text=text)]))


class OfflineModel(BaseLlm):
    """Respond deterministically to the same requests an ADK model receives."""

    stage: str

    async def generate_content_async(
        self, llm_request: LlmRequest, stream: bool = False,
    ) -> AsyncGenerator[LlmResponse, None]:
        """Play the researcher or the writer, one model turn at a time."""
        facts = tool_facts(llm_request)
        if self.stage == "research":
            for name in ("check_stock", "check_price"):
                if name not in facts:
                    yield call(name, sku=user_text(llm_request))
                    return
            yield say(f"{facts['check_stock']} {facts['check_price']}")
            return
        if "check_budget" not in facts:
            yield call("check_budget")
            return
        config = llm_request.config
        instruction = config.system_instruction if config else None
        if not isinstance(instruction, str) or not instruction.startswith("Write from: <findings>"):
            raise ValueError("The researcher did not supply findings.")
        findings = instruction.removeprefix("Write from: <findings>").partition("</findings>")[0]
        yield say(f"Buyer brief: {findings} {facts['check_budget']}")


async def execute() -> str:
    """Run a fresh in-memory ADK session."""
    researcher = LlmAgent(
        name="researcher", model=OfflineModel(model="offline-repair-model", stage="research"),
        instruction="Check stock and price for the part.", output_key="findings",
        tools=[check_stock, check_price],
    )
    writer = LlmAgent(
        name="writer", model=OfflineModel(model="offline-repair-model", stage="write"),
        instruction="Write from: <findings>{findings}</findings>", tools=[check_budget],
    )
    agent = SequentialAgent(name="purchasing_team", sub_agents=[researcher, writer])
    runner = InMemoryRunner(agent=agent, app_name="repair_orders")
    session = await runner.session_service.create_session(app_name=runner.app_name, user_id="buyer")
    message = types.Content(role="user", parts=[types.Part(text="GX-42")])
    answer = ""
    async for event in runner.run_async(user_id="buyer", session_id=session.id, new_message=message):
        if event.author == "writer" and event.is_final_response() and event.content:
            text = "".join(part.text or "" for part in event.content.parts or ())
            if text:
                answer = text
    if not answer:
        raise RuntimeError("The writer did not return a final answer.")
    return answer


def run() -> str:
    """Run the native ADK workflow with its local model."""
    return asyncio.run(execute())


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    logging.info("%s", run())
```

## Step by step

1. There are two `LlmAgent` objects. The researcher owns `check_stock` and `check_price`. The writer owns `check_budget`. An agent can only call its own tools.
2. `SequentialAgent(name="purchasing_team", sub_agents=[researcher, writer])` is a workflow agent. It has no model. It runs its sub-agents one after the other.
3. `output_key="findings"` on the researcher tells ADK to store the researcher's final answer in session state under `findings`.
4. The writer's instruction contains `{findings}`, so ADK inserts that state value before the writer's model call. Passing one agent's output to the next agent is called a handoff. Here session state carries the handoff.
5. `call(...)` and `say(...)` are two small helpers. `call` builds a function call reply and `say` builds a text reply.
6. `OfflineModel` has a `stage` field so one class can play both roles. As researcher it chains the two lookups and reports both facts. As writer it asks for the budget, reads the findings out of its instruction, and writes the brief.
7. The loop in `execute` keeps only the final event authored by `writer`. The researcher's answer is an intermediate result.

## Where ContextPlay comes in

Save this as `my-app/adk_team_cp.py`.

```python
"""The ADK team example with ContextPlay: observe each call, then compare one edit."""

from __future__ import annotations

import asyncio
from collections.abc import AsyncGenerator
from typing import Any

from google.adk.agents import LlmAgent, SequentialAgent
from google.adk.models import BaseLlm, LlmRequest, LlmResponse
from google.adk.runners import InMemoryRunner
from google.genai import types

from contextplay import Edit, Experiment  # compare
from contextplay.integrations import Observer  # observe
from contextplay.integrations.google_adk import Callbacks  # observe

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


def render(step: str, recipe: dict[str, Any], inputs: str) -> dict[str, str]:  # compare
    """Build the request for one call from its recipe and its input."""
    return {"instruction": recipe["instruction"], "text": inputs}


def infer(step: str, request: dict[str, str]) -> str:  # compare
    """The stand-in model. The researcher reports facts. The writer adds a heading."""
    if step == "research":
        return request["text"]
    return f'{request["instruction"]}: {request["text"]}'


def user_text(request: LlmRequest) -> str:
    """Read the submitted text from the ADK conversation."""
    for content in request.contents:
        if content.role == "user":
            for part in content.parts or ():
                if part.text:
                    return part.text
    raise ValueError("The workflow requires a text input.")


def check_stock(sku: str) -> dict[str, str]:
    """Read how many kits of a replacement part are on the shelf."""
    if sku != "GX-42":
        raise ValueError(f"Unknown part {sku!r}")
    TOOL_RUNS.append("check_stock")
    return {"fact": f"7 {sku} kits are in stock."}


def check_price(sku: str) -> dict[str, str]:
    """Read the current price of one kit of a replacement part."""
    if sku != "GX-42":
        raise ValueError(f"Unknown part {sku!r}")
    TOOL_RUNS.append("check_price")
    return {"fact": f"One {sku} kit costs 18.50."}


def check_budget() -> dict[str, str]:
    """Read what is left of this month's parts budget."""
    TOOL_RUNS.append("check_budget")
    return {"fact": "The parts budget has 400.00 left."}


def tool_facts(request: LlmRequest) -> dict[str, str]:
    """Collect the tool results that ADK has added to the conversation so far."""
    facts = {}
    for content in request.contents:
        for part in content.parts or ():
            result = part.function_response
            if result and isinstance((result.response or {}).get("fact"), str):
                facts[result.name] = result.response["fact"]
    return facts


def call(name: str, **args: str) -> LlmResponse:
    """Build the response a model gives when it wants ADK to run a tool."""
    return LlmResponse(content=types.Content(role="model", parts=[
        types.Part.from_function_call(name=name, args=args),
    ]))


def say(text: str) -> LlmResponse:
    """Build the response a model gives when it answers in text."""
    return LlmResponse(content=types.Content(role="model", parts=[types.Part(text=text)]))


class OfflineModel(BaseLlm):
    """Hand each ADK model request to the experiment."""

    stage: str
    invoke: Any  # compare: supplied by the experiment

    async def generate_content_async(
        self, llm_request: LlmRequest, stream: bool = False,
    ) -> AsyncGenerator[LlmResponse, None]:
        """Play the researcher or the writer, one model turn at a time."""
        facts = tool_facts(llm_request)
        if self.stage == "research":
            for name in ("check_stock", "check_price"):
                if name not in facts:
                    yield call(name, sku=user_text(llm_request))
                    return
            yield say(self.invoke("research", f"{facts['check_stock']} {facts['check_price']}"))  # compare
            return
        if "check_budget" not in facts:
            yield call("check_budget")
            return
        config = llm_request.config
        instruction = config.system_instruction if config else None
        if not isinstance(instruction, str) or not instruction.startswith("Write from: <findings>"):
            raise ValueError("The researcher did not supply findings.")
        findings = instruction.removeprefix("Write from: <findings>").partition("</findings>")[0]
        yield say(self.invoke("write", f"{findings} {facts['check_budget']}"))  # compare


async def execute(entry: str, invoke: Any, run_id: str) -> str:
    """Run a fresh in-memory ADK session."""
    callbacks = Callbacks(OBSERVER)  # observe
    hooks = {  # observe: the same five callbacks go on both agents
        "before_model_callback": callbacks.before_model_callback,
        "after_model_callback": callbacks.after_model_callback,
        "on_model_error_callback": callbacks.on_model_error_callback,
        "before_tool_callback": callbacks.before_tool_callback,
        "after_tool_callback": callbacks.after_tool_callback,
    }
    researcher = LlmAgent(
        name="researcher", model=OfflineModel(model="offline-repair-model", stage="research", invoke=invoke),
        instruction="Check stock and price for the part.", output_key="findings",
        tools=[check_stock, check_price], **hooks,  # observe
    )
    writer = LlmAgent(
        name="writer", model=OfflineModel(model="offline-repair-model", stage="write", invoke=invoke),
        instruction="Write from: <findings>{findings}</findings>", tools=[check_budget], **hooks,  # observe
    )
    agent = SequentialAgent(name="purchasing_team", sub_agents=[researcher, writer])
    runner = InMemoryRunner(agent=agent, app_name="repair_orders")
    session = await runner.session_service.create_session(
        app_name=runner.app_name, user_id="buyer",
    )
    message = types.Content(role="user", parts=[types.Part(text=entry)])
    stream = runner.run_async(  # observe: the run ID becomes ADK's invocation ID
        user_id="buyer", session_id=session.id, invocation_id=run_id, new_message=message,
    )
    answer = ""
    async for event in callbacks.observe_events(stream, session_id=session.id):  # observe
        if event.author == "writer" and event.is_final_response() and event.content:
            text = "".join(part.text or "" for part in event.content.parts or ())
            if text:
                answer = text
    if not answer:
        raise RuntimeError("The writer did not return a final answer.")
    return answer


def workflow(entry: str, invoke: Any) -> str:  # compare: was run()
    """Run the native ADK workflow. Every answer goes through invoke."""
    with OBSERVER.run() as run_id:  # observe: one run ID per arm
        return asyncio.run(execute(entry, invoke, run_id))


if __name__ == "__main__":
    experiment = Experiment(RELEASE, render, infer, workflow)
    edit = Edit("write", "instruction", "Approved order")
    saved = "7 GX-42 kits are in stock. One GX-42 kit costs 18.50. The parts budget has 400.00 left."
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
            print(" ", event["kind"], event["status"], "/".join(event["path"]))
```

Three things differ from the single-agent pages, such as [Many tools](example-adk-many-tools.md).

| Line | What it does |
| --- | --- |
| `hooks = {...}` and `**hooks` on both agents | Callbacks belong to an agent. Each `LlmAgent` that should be observed needs them. The sequential agent has no model and no tools, so it needs none |
| `RELEASE` with `research` and `write` | Two steps, one per agent's answering turn |
| `self.invoke("research", ...)` and `self.invoke("write", ...)` | Each agent's answering turn goes through the experiment under its own step name |

`observe_events` still wraps the one runner stream. Events from both agents pass through it, each with its own author.

## Run it

### Run the team app

```sh
.venv-adk/bin/python my-app/adk_team.py
```

```text
Buyer brief: 7 GX-42 kits are in stock. One GX-42 kit costs 18.50. The parts budget has 400.00 left.
```

What this shows. The brief contains three facts from three tools. The first two crossed from the researcher to the writer through session state.

### Observe the team app

```sh
.venv-adk/bin/python scripts/observe.py adk my-app/adk_team.py
```

```text
ContextPlay google-adk · complete · agent=3, model=5, tool=3 · dropped=0 · run <run id>
```

What this shows. `agent=3` counts the sequential agent and its two sub-agents. `model=5` is three researcher turns and two writer turns. `tool=3` is one run of each tool.

## Try one edit

The edit changes the writer's instruction from `Buyer brief` to `Approved order`. The researcher's step is left alone.

```sh
.venv-adk/bin/python my-app/adk_team_cp.py
```

```text
after prompt scope: events 0 tool runs 0
after workflow scope: events 48 tool runs 6
prompt   baseline  ['write'] -> Buyer brief: 7 GX-42 kits are in stock. One GX-42 kit costs 18.50. The parts budget has 400.00 left.
prompt   candidate ['write'] -> Approved order: 7 GX-42 kits are in stock. One GX-42 kit costs 18.50. The parts budget has 400.00 left.
workflow baseline  ['research', 'write'] -> Buyer brief: 7 GX-42 kits are in stock. One GX-42 kit costs 18.50. The parts budget has 400.00 left.
workflow candidate ['research', 'write'] -> Approved order: 7 GX-42 kits are in stock. One GX-42 kit costs 18.50. The parts budget has 400.00 left.
events in the workflow baseline arm:
  model attempted researcher
  model unknown researcher
  agent unknown researcher
  tool attempted check_stock
  tool complete check_stock
  agent unknown researcher
  model attempted researcher
  model unknown researcher
  agent unknown researcher
  tool attempted check_price
  tool complete check_price
  agent unknown researcher
  model attempted researcher
  model unknown researcher
  agent unknown researcher
  model attempted writer
  model unknown writer
  agent unknown writer
  tool attempted check_budget
  tool complete check_budget
  agent unknown writer
  model attempted writer
  model unknown writer
  agent unknown writer
```

What this shows.

- Prompt scope ran `['write']` alone. Its saved input is the text the writer's answering turn received: the findings plus the budget fact. No agent ran, no tool ran and no event was recorded.
- Workflow scope ran `['research', 'write']` in each arm. The researcher ran before the edited writer, so the candidate answer is built from findings produced in that same arm.
- Workflow scope ran 6 tools: three tools in each of two arms. Every tool of every agent runs again in every arm.
- Workflow scope recorded 48 events, 24 per arm.

The 24 events of one arm follow the team's order of work.

| Events | Meaning |
| --- | --- |
| Lines 1 to 12 | The researcher asks for `check_stock`, then `check_price`. Each round is a model turn, a function call event, a tool run and a function response event |
| Lines 13 to 15 | The researcher's third model turn and its final answer, stored as `findings` |
| Lines 16 to 21 | The writer asks for `check_budget` and ADK runs it |
| Lines 22 to 24 | The writer's second model turn and the final answer |

The sequential agent `purchasing_team` appears in no event. It has no callbacks, and no runner event names it as author.

The two scopes answer different questions. Prompt scope shows what the writer does with a known input, at the cost of one model call per arm. Workflow scope shows the edit inside the whole team, at the cost of five model calls and three tool runs per arm.

### Try your own wording

Try a different edit on the team without changing any file.

```sh
.venv-adk/bin/python -c "
import sys; sys.path.insert(0, 'my-app')
import adk_team_cp as app
from contextplay import Edit, Experiment
experiment = Experiment(app.RELEASE, app.render, app.infer, app.workflow)
arms = experiment.run('workflow', Edit('write', 'instruction', 'Hold for review'), entry='GX-42', compare=True)
for arm, data in arms.items():
    print(arm, '->', data['result'])"
```

```text
baseline -> Buyer brief: 7 GX-42 kits are in stock. One GX-42 kit costs 18.50. The parts budget has 400.00 left.
candidate -> Hold for review: 7 GX-42 kits are in stock. One GX-42 kit costs 18.50. The parts budget has 400.00 left.
```

Only the candidate changes. `RELEASE` in the file still says `Buyer brief`.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `ModuleNotFoundError: No module named 'google.adk'` | The command used another framework's environment | Start the command with `.venv-adk/bin/python` |
| `ModuleNotFoundError: No module named 'contextplay'` from `scripts/observe.py` | The command used `python3`, not the environment | Start the command with `.venv-adk/bin/python` |
| `ValueError: unknown step or field` | The `Edit` names a step or field that is not in `RELEASE` | Use a step and field that exist, such as `Edit("write", "instruction", ...)` |
| `ValueError: wrong selected step` | In prompt scope, the `snapshot` step differs from the edited step | Give the same step name in `snapshot` and in `Edit` |
| `TypeError: workflow must be a synchronous callback` | `workflow` was written as `async def` | Keep `workflow` synchronous and call `asyncio.run(...)` inside it, as the examples do |

The line `DeprecationWarning: SequentialAgent is deprecated` is expected with Google ADK 2.16.1. The [Before you begin](example-adk.md#before-you-begin) table lists it.

More symptoms are in the [Google ADK troubleshooting table](example-adk.md#if-something-went-wrong) and in [Troubleshooting](troubleshooting.md).

## What you learned

- `SequentialAgent` runs sub-agents in order. `output_key` and an `{name}` template in the next instruction carry the handoff through session state.
- Callbacks belong to each `LlmAgent`. The sequential agent has none and appears in no event.
- Each agent's answering turn can be its own step in `RELEASE`.
- Prompt scope tests the writer on a known input. Workflow scope runs every agent and every tool again in each arm.

## Next

- Previous: [Many tools](example-adk-many-tools.md)
- Next: [Launcher](example-adk-launcher.md)
- All Google ADK pages: [Google ADK](example-adk.md)

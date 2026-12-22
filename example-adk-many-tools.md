# Google ADK with many tools: one agent chains two lookups

**Do** · Intermediate · 20 minutes · Python 3.13 through uv · offline

The buyer wants a quote, so the agent checks stock, then price, and writes `Quote: 7 GX-42 kits are in stock. One GX-42 kit costs 18.50.` With two tools, how do you see which one ran when, and does the hook need anything new?

Everything on this page is synthetic and offline. A stand-in model answers, so you need no server and no model key.

## What you will do

- Run an agent that chains two tools and see **Quote: 7 GX-42 kits are in stock. One GX-42 kit costs 18.50.**
- Observe it and see **agent=1, model=3, tool=2**.
- Add ContextPlay with no new hook and read the chain in the events.
- Compare the edit `Firm quote` and see **tool runs 4** after workflow scope.

## Before you begin

Do the one-time setup in [Google ADK: Before you begin](example-adk.md#before-you-begin). It creates `.venv-adk`, the `my-app` folder and the planner setting. Work in the root of your `contextplay-examples` clone. Finish [One tool](example-adk-one-tool.md) first. This page adds a second tool to that app.

## The app

Here one agent has two tools and chains them: it checks stock, then price, then writes a quote from both results. No new term appears on this page.

Save this as `my-app/adk_multitool.py`.

```python
"""Chain two local lookups, stock then price, to prepare a quote."""

from __future__ import annotations

import asyncio
from collections.abc import AsyncGenerator
import logging

from google.adk.agents import LlmAgent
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


def tool_facts(request: LlmRequest) -> dict[str, str]:
    """Collect the tool results that ADK has added to the conversation so far."""
    facts = {}
    for content in request.contents:
        for part in content.parts or ():
            result = part.function_response
            if result and isinstance((result.response or {}).get("fact"), str):
                facts[result.name] = result.response["fact"]
    return facts


class OfflineModel(BaseLlm):
    """Respond deterministically to the same requests an ADK model receives."""

    async def generate_content_async(
        self, llm_request: LlmRequest, stream: bool = False,
    ) -> AsyncGenerator[LlmResponse, None]:
        """Ask for the next missing lookup, or write the quote once both are in."""
        facts = tool_facts(llm_request)
        for name in ("check_stock", "check_price"):
            if name not in facts:
                yield LlmResponse(content=types.Content(role="model", parts=[
                    types.Part.from_function_call(name=name, args={"sku": user_text(llm_request)}),
                ]))
                return
        answer = f"Quote: {facts['check_stock']} {facts['check_price']}"
        yield LlmResponse(content=types.Content(role="model", parts=[types.Part(text=answer)]))


async def execute() -> str:
    """Run a fresh in-memory ADK session."""
    agent = LlmAgent(
        name="quoter", model=OfflineModel(model="offline-repair-model"),
        instruction="Check stock, then price, then write a quote.", tools=[check_stock, check_price],
    )
    runner = InMemoryRunner(agent=agent, app_name="repair_orders")
    session = await runner.session_service.create_session(app_name=runner.app_name, user_id="buyer")
    message = types.Content(role="user", parts=[types.Part(text="GX-42")])
    answer = ""
    async for event in runner.run_async(user_id="buyer", session_id=session.id, new_message=message):
        if event.author == "quoter" and event.is_final_response() and event.content:
            text = "".join(part.text or "" for part in event.content.parts or ())
            if text:
                answer = text
    if not answer:
        raise RuntimeError("The quoter did not return a final answer.")
    return answer


def run() -> str:
    """Run the native ADK workflow with its local model."""
    return asyncio.run(execute())


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    logging.info("%s", run())
```

## Step by step

1. `check_stock` and `check_price` are two function tools. Each returns a dictionary with one `fact`.
2. `tools=[check_stock, check_price]` gives both to the agent. The model sees two tool descriptions and picks one by name.
3. `tool_facts(request)` walks the conversation and collects every function response so far, keyed by tool name. This is how a model class learns which tools have already run.
4. `OfflineModel` decides the next move from those facts. If the stock fact is missing it asks for `check_stock`. If the price fact is missing it asks for `check_price`. When both are present it writes the quote.

5. ADK repeats the loop from the [One tool](example-adk-one-tool.md#step-by-step) page until the model answers in text: model, tool, model, tool, model.

## Where ContextPlay comes in

Save this as `my-app/adk_multitool_cp.py`.

```python
"""The ADK two-tool example with ContextPlay: observe each call, then compare one edit."""

from __future__ import annotations

import asyncio
from collections.abc import AsyncGenerator
from typing import Any

from google.adk.agents import LlmAgent
from google.adk.models import BaseLlm, LlmRequest, LlmResponse
from google.adk.runners import InMemoryRunner
from google.genai import types

from contextplay import Edit, Experiment  # compare
from contextplay.integrations import Observer  # observe
from contextplay.integrations.google_adk import Callbacks  # observe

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


def render(step: str, recipe: dict[str, Any], inputs: str) -> dict[str, str]:  # compare
    """Build the request for one call from its recipe and its input."""
    return {"instruction": recipe["instruction"], "text": inputs}


def infer(step: str, request: dict[str, str]) -> str:  # compare
    """The stand-in model. The request decides the whole answer."""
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


def tool_facts(request: LlmRequest) -> dict[str, str]:
    """Collect the tool results that ADK has added to the conversation so far."""
    facts = {}
    for content in request.contents:
        for part in content.parts or ():
            result = part.function_response
            if result and isinstance((result.response or {}).get("fact"), str):
                facts[result.name] = result.response["fact"]
    return facts


class OfflineModel(BaseLlm):
    """Hand each ADK model request to the experiment."""

    invoke: Any  # compare: supplied by the experiment

    async def generate_content_async(
        self, llm_request: LlmRequest, stream: bool = False,
    ) -> AsyncGenerator[LlmResponse, None]:
        """Ask for the next missing lookup, or write the quote once both are in."""
        facts = tool_facts(llm_request)
        for name in ("check_stock", "check_price"):
            if name not in facts:
                yield LlmResponse(content=types.Content(role="model", parts=[
                    types.Part.from_function_call(name=name, args={"sku": user_text(llm_request)}),
                ]))
                return
        answer = self.invoke("write", f"{facts['check_stock']} {facts['check_price']}")  # compare
        yield LlmResponse(content=types.Content(role="model", parts=[types.Part(text=answer)]))


async def execute(entry: str, invoke: Any, run_id: str) -> str:
    """Run a fresh in-memory ADK session."""
    callbacks = Callbacks(OBSERVER)  # observe
    agent = LlmAgent(
        name="quoter", model=OfflineModel(model="offline-repair-model", invoke=invoke),
        instruction="Check stock, then price, then write a quote.", tools=[check_stock, check_price],
        before_model_callback=callbacks.before_model_callback,  # observe
        after_model_callback=callbacks.after_model_callback,  # observe
        on_model_error_callback=callbacks.on_model_error_callback,  # observe
        before_tool_callback=callbacks.before_tool_callback,  # observe
        after_tool_callback=callbacks.after_tool_callback,  # observe
    )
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
        if event.author == "quoter" and event.is_final_response() and event.content:
            text = "".join(part.text or "" for part in event.content.parts or ())
            if text:
                answer = text
    if not answer:
        raise RuntimeError("The quoter did not return a final answer.")
    return answer


def workflow(entry: str, invoke: Any) -> str:  # compare: was run()
    """Run the native ADK workflow. Every answer goes through invoke."""
    with OBSERVER.run() as run_id:  # observe: one run ID per arm
        return asyncio.run(execute(entry, invoke, run_id))


if __name__ == "__main__":
    experiment = Experiment(RELEASE, render, infer, workflow)
    edit = Edit("write", "instruction", "Firm quote")
    saved = "7 GX-42 kits are in stock. One GX-42 kit costs 18.50."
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

No new hook is needed for a second tool. The same five callbacks on the agent cover every tool the agent owns, and each `tool` event carries the name of the tool that ran.

The experiment has one step, `write`. Its input is the two facts joined into one string. Both tool-choosing turns stay inside the model class.

## Run it

### Run the two-tool app

```sh
.venv-adk/bin/python my-app/adk_multitool.py
```

```text
Quote: 7 GX-42 kits are in stock. One GX-42 kit costs 18.50.
```

What this shows. The quote joins the two tool results in the order the agent requested them.

### Observe the two-tool app

```sh
.venv-adk/bin/python scripts/observe.py adk my-app/adk_multitool.py
```

```text
ContextPlay google-adk · complete · agent=1, model=3, tool=2 · dropped=0 · run <run id>
```

What this shows. Three model turns and two tool runs, from one agent. The script works on your own file as well as on the repository's files, because it watches Google ADK and not your code.

## Try one edit

Your file holds the edit: `Edit("write", "instruction", "Firm quote")`. It runs in prompt scope from the two saved facts, then in workflow scope from the entry `GX-42`.

```sh
.venv-adk/bin/python my-app/adk_multitool_cp.py
```

```text
after prompt scope: events 0 tool runs 0
after workflow scope: events 30 tool runs 4
prompt   baseline  ['write'] -> Quote: 7 GX-42 kits are in stock. One GX-42 kit costs 18.50.
prompt   candidate ['write'] -> Firm quote: 7 GX-42 kits are in stock. One GX-42 kit costs 18.50.
workflow baseline  ['write'] -> Quote: 7 GX-42 kits are in stock. One GX-42 kit costs 18.50.
workflow candidate ['write'] -> Firm quote: 7 GX-42 kits are in stock. One GX-42 kit costs 18.50.
events in the workflow baseline arm:
  model attempted quoter
  model unknown quoter
  agent unknown quoter
  tool attempted check_stock
  tool complete check_stock
  agent unknown quoter
  model attempted quoter
  model unknown quoter
  agent unknown quoter
  tool attempted check_price
  tool complete check_price
  agent unknown quoter
  model attempted quoter
  model unknown quoter
  agent unknown quoter
```

What this shows.

- Prompt scope: 0 events and 0 tool runs. The saved input already holds both facts.
- Workflow scope: 30 events and 4 tool runs. Two tools ran in each of two arms.
- The events show the chain. `check_stock` runs between the first and second model turns, and `check_price` between the second and third. The tool name in each `tool` event tells you which tool the agent picked.

Fifteen events per arm break down as three model turns with two events each, two tool runs with two events each, and five runner events.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `ModuleNotFoundError: No module named 'google.adk'` | The command used another framework's environment | Start the command with `.venv-adk/bin/python` |
| `ModuleNotFoundError: No module named 'contextplay'` from `scripts/observe.py` | The command used `python3`, not the environment | Start the command with `.venv-adk/bin/python` |
| `ValueError: unknown step or field` | The `Edit` names a step or field that is not in `RELEASE` | Use a step and field that exist, such as `Edit("write", "instruction", ...)` |
| `ValueError: wrong selected step` | In prompt scope, the `snapshot` step differs from the edited step | Give the same step name in `snapshot` and in `Edit` |
| `TypeError: workflow must be a synchronous callback` | `workflow` was written as `async def` | Keep `workflow` synchronous and call `asyncio.run(...)` inside it, as the examples do |

More symptoms are in the [Google ADK troubleshooting table](example-adk.md#if-something-went-wrong) and in [Troubleshooting](troubleshooting.md).

## What you learned

- One agent can own several tools. The model picks one by name, and ADK loops until the model answers in text.
- The same five callbacks cover every tool an agent owns. Each `tool` event carries the name of the tool that ran.
- In workflow scope every tool runs again in each arm: two tools in two arms is four tool runs.

## Next

- Previous: [One tool](example-adk-one-tool.md)
- Next: [Multi-agent](example-adk-multi-agent.md)
- All Google ADK pages: [Google ADK](example-adk.md)

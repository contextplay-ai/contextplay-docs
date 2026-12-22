# Google ADK with one tool: a single agent and a single tool

**Do** · Beginner · 20 minutes · Python 3.13 through uv · offline

The buyer types `GX-42`. The agent asks a supplier lookup for stock and writes `Stock note: Cedar Parts has 7 GX-42 kits and ships Thursday.` You want the heading to read `Stock check`. If you compare that edit, does the lookup run again?

Everything on this page is synthetic and offline. A stand-in model answers, so you need no server and no model key.

## What you will do

- Run an agent that calls one tool and see **Stock note: Cedar Parts has 7 GX-42 kits and ships Thursday.**
- Observe it and see **agent=1, model=2, tool=1**.
- Add the two tool callbacks and read the **tool attempted** and **tool complete** events.
- Compare an edit and count the tool runs in each scope: **tool runs 0** in prompt scope, **tool runs 2** in workflow scope.

## Before you begin

Do the one-time setup in [Google ADK: Before you begin](example-adk.md#before-you-begin). It creates `.venv-adk`, the `my-app` folder and the planner setting. Work in the root of your `contextplay-examples` clone. Finish [Simple prompt](example-adk-simple-prompt.md) first. This page reuses its hook and experiment.

## The app

A **tool** is a function the model can ask the app to run. It is the one new term on this page, listed in the [Glossary](glossary.md#framework-words). This example is `adk/standalone/tools.py` from the repository. This file is already in your clone.

```python
"""Use a local supplier lookup to prepare a stock note."""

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


def lookup_supplier(sku: str) -> dict[str, str]:
    """Read local inventory and the next dispatch day for a replacement part."""
    if sku != "GX-42":
        raise ValueError(f"Unknown part {sku!r}")
    return {"stock": f"Cedar Parts has 7 {sku} kits and ships Thursday."}


class OfflineModel(BaseLlm):
    """Respond deterministically to the same requests an ADK model receives."""

    async def generate_content_async(
        self, llm_request: LlmRequest, stream: bool = False,
    ) -> AsyncGenerator[LlmResponse, None]:
        """Read the request and emit one native ADK response."""
        for content in reversed(llm_request.contents):
            for part in content.parts or ():
                result = part.function_response
                if result and result.name == "lookup_supplier":
                    fact = (result.response or {}).get("stock")
                    if isinstance(fact, str):
                        yield LlmResponse(content=types.Content(
                            role="model", parts=[types.Part(text="Stock note: " + fact)],
                        ))
                        return
        yield LlmResponse(content=types.Content(role="model", parts=[
            types.Part.from_function_call(name="lookup_supplier", args={"sku": user_text(llm_request)}),
        ]))
        return


async def execute() -> str:
    """Run a fresh in-memory ADK session."""
    agent = LlmAgent(
        name="writer", model=OfflineModel(model="offline-repair-model"),
        instruction="Look up the part and prepare a stock note.", tools=[lookup_supplier],
    )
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

1. `lookup_supplier(sku)` is an ordinary Python function with type hints and a docstring. It returns a dictionary.
2. `tools=[lookup_supplier]` gives the function to the agent. ADK wraps it as a function tool and describes it to the model.
3. The model does not run the tool. It replies with a function call part, built here with `types.Part.from_function_call(name=..., args=...)`. That reply means: please run this tool with these arguments.
4. ADK runs the function, adds the result to the conversation as a function response part, and calls the model again.
5. `OfflineModel` handles both turns. It first searches the conversation for a `function_response` named `lookup_supplier`. If it finds one, it writes the stock note from the result. If not, it asks for the lookup.

So one user message leads to two model calls with one tool run between them.

## Where ContextPlay comes in

Save this as `my-app/adk_tool_cp.py`.

```python
"""The ADK tool example with ContextPlay: observe each call, then compare one edit."""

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
RELEASE = {"write": {"instruction": "Stock note"}}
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


def lookup_supplier(sku: str) -> dict[str, str]:
    """Read local inventory and the next dispatch day for a replacement part."""
    if sku != "GX-42":
        raise ValueError(f"Unknown part {sku!r}")
    TOOL_RUNS.append("lookup_supplier")
    return {"stock": f"Cedar Parts has 7 {sku} kits and ships Thursday."}


class OfflineModel(BaseLlm):
    """Hand each ADK model request to the experiment."""

    invoke: Any  # compare: supplied by the experiment

    async def generate_content_async(
        self, llm_request: LlmRequest, stream: bool = False,
    ) -> AsyncGenerator[LlmResponse, None]:
        """Ask for the lookup first, then write from its result."""
        for content in reversed(llm_request.contents):
            for part in content.parts or ():
                result = part.function_response
                if result and result.name == "lookup_supplier":
                    fact = (result.response or {}).get("stock")
                    if isinstance(fact, str):
                        answer = self.invoke("write", fact)  # compare
                        yield LlmResponse(content=types.Content(
                            role="model", parts=[types.Part(text=answer)],
                        ))
                        return
        yield LlmResponse(content=types.Content(role="model", parts=[
            types.Part.from_function_call(name="lookup_supplier", args={"sku": user_text(llm_request)}),
        ]))
        return


async def execute(entry: str, invoke: Any, run_id: str) -> str:
    """Run a fresh in-memory ADK session."""
    callbacks = Callbacks(OBSERVER)  # observe
    agent = LlmAgent(
        name="writer", model=OfflineModel(model="offline-repair-model", invoke=invoke),
        instruction="Look up the part and prepare a stock note.", tools=[lookup_supplier],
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
            print(" ", event["kind"], event["status"], "/".join(event["path"]))
```

Two callbacks are new on the agent.

| Line | What it does |
| --- | --- |
| `before_tool_callback=callbacks.before_tool_callback` | ADK calls it before each tool run. It records a `tool` event with status `attempted`, named after the tool |
| `after_tool_callback=callbacks.after_tool_callback` | ADK calls it after the tool returns. It records a `tool` event with status `complete` |

The SDK source says the first records "the tool identity without retaining argument values" and the second reports the result boundary "without capturing tool output". An event carries the tool name and nothing the tool read or returned.

Two more lines are specific to this page. `TOOL_RUNS.append("lookup_supplier")` inside the tool counts real executions, so you can see when the tool runs. It is not part of ContextPlay.

Look at where `self.invoke("write", fact)` sits. Only the second model turn, the one that writes the note, goes through the experiment. The first turn, which asks for the tool, stays inside the model class. That turn is observed by the hook, but it is not a step in `RELEASE` and cannot be edited.

## Run it

### Run the tool app

```sh
.venv-adk/bin/python adk/standalone/tools.py
```

```text
Stock note: Cedar Parts has 7 GX-42 kits and ships Thursday.
```

What this shows. The sentence after `Stock note:` is the tool's result. The model never knew it. ADK ran the lookup and gave the result back to the model as context for the second call.

### Observe the tool app

```sh
.venv-adk/bin/python scripts/observe.py adk adk/standalone/tools.py
```

```text
ContextPlay google-adk · complete · agent=1, model=2, tool=1 · dropped=0 · run <run id>
```

What this shows. `model=2` is the two model turns: one to ask for the tool, one to answer. `tool=1` is the single run of `lookup_supplier`. The script counted the tool run without recording the part number or the stock sentence.

## Try one edit

Your file holds the edit: `Edit("write", "instruction", "Stock check")`. It runs in prompt scope from the saved tool result, then in workflow scope from the entry `GX-42`.

```sh
.venv-adk/bin/python my-app/adk_tool_cp.py
```

```text
after prompt scope: events 0 tool runs 0
after workflow scope: events 18 tool runs 2
prompt   baseline  ['write'] -> Stock note: Cedar Parts has 7 GX-42 kits and ships Thursday.
prompt   candidate ['write'] -> Stock check: Cedar Parts has 7 GX-42 kits and ships Thursday.
workflow baseline  ['write'] -> Stock note: Cedar Parts has 7 GX-42 kits and ships Thursday.
workflow candidate ['write'] -> Stock check: Cedar Parts has 7 GX-42 kits and ships Thursday.
events in the workflow baseline arm:
  model attempted writer
  model unknown writer
  agent unknown writer
  tool attempted lookup_supplier
  tool complete lookup_supplier
  agent unknown writer
  model attempted writer
  model unknown writer
  agent unknown writer
```

What this shows.

- After prompt scope there are 0 events and 0 tool runs. Prompt scope ran the `write` step alone from the saved input, `Cedar Parts has 7 GX-42 kits and ships Thursday.` The saved input is the tool result, so the tool was not needed.
- After workflow scope there are 18 events and 2 tool runs. Workflow scope runs the whole app once per arm. The tool ran again in the baseline arm and again in the candidate arm.
- Each arm lists one step, `['write']`, although two model calls happened. The tool-choosing turn is not a step.

The nine events of one arm, in order:

| Events | Meaning |
| --- | --- |
| `model attempted writer`, `model unknown writer` | First model turn. The model asks for the tool |
| `agent unknown writer` | The runner emits the function call as an event |
| `tool attempted lookup_supplier`, `tool complete lookup_supplier` | ADK runs the tool |
| `agent unknown writer` | The runner emits the function response as an event |
| `model attempted writer`, `model unknown writer` | Second model turn. The model writes the note |
| `agent unknown writer` | The runner emits the final answer |

**Limit.** A workflow-scope comparison runs every tool again, in both arms. If a tool sends, writes or charges, replace it with a test double before you compare.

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

- A tool is a plain function in `tools=[...]`. The model asks for it with a function call part, and ADK runs it and returns a function response part.
- `before_tool_callback` and `after_tool_callback` record the tool name and status, never its arguments or result.
- Only the model turn that goes through `invoke` is a step. The tool-choosing turn is observed but cannot be edited.
- Prompt scope starts from the saved tool result, so the tool does not run. Workflow scope runs the tool again in each arm.

## Next

- Previous: [Retrieval](example-adk-rag.md)
- Next: [Many tools](example-adk-many-tools.md)
- All Google ADK pages: [Google ADK](example-adk.md)

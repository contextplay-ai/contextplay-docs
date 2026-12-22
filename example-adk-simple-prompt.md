# Google ADK simple prompt: one agent, one model call

**Do** · Beginner · 25 minutes · Python 3.13 through uv · offline

A repair shop app turns a request into `Order note: Gasket kit GX-42 is needed Friday.` The buyer wants the note to start with `Urgent order`. How do you try that wording on the one model call, and see what the agent did, without rewriting the app?

Everything on this page is synthetic and offline. A stand-in model answers, so you need no server and no model key.

## What you will do

- Run a one-call ADK app and see **Order note: Gasket kit GX-42 is needed Friday.**
- Observe it without editing it and see **agent=1, model=1**.
- Add the ADK hook, `Callbacks`, and read the events **model attempted writer**, **model unknown writer** and **agent unknown writer**.
- Compare an edit and see the candidate answer **Urgent order: Gasket kit GX-42 is needed Friday.**

## Before you begin

Do the one-time setup in [Google ADK: Before you begin](example-adk.md#before-you-begin). It creates `.venv-adk`, the `my-app` folder and the planner setting. Work in the root of your `contextplay-examples` clone.

## The app

The smallest ADK app has one agent that makes one model call. This example is `adk/standalone/prompt.py` from the repository. This is the whole file. You do not need to save it. It is already in your clone.

```python
"""Turn a repair request into a purchase note."""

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


class OfflineModel(BaseLlm):
    """Respond deterministically to the same requests an ADK model receives."""

    async def generate_content_async(
        self, llm_request: LlmRequest, stream: bool = False,
    ) -> AsyncGenerator[LlmResponse, None]:
        """Read the request and emit one native ADK response."""
        answer = "Order note: " + user_text(llm_request)
        yield LlmResponse(content=types.Content(role="model", parts=[types.Part(text=answer)]))


async def execute() -> str:
    """Run a fresh in-memory ADK session."""
    agent = LlmAgent(
        name="writer", model=OfflineModel(model="offline-repair-model"),
        instruction="Write a concise purchase note.",
    )
    runner = InMemoryRunner(agent=agent, app_name="repair_orders")
    session = await runner.session_service.create_session(app_name=runner.app_name, user_id="buyer")
    message = types.Content(role="user", parts=[types.Part(text="Gasket kit GX-42 is needed Friday.")])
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

Read it from the bottom up, in the order it runs.

1. `run()` starts the app. ADK is asynchronous, so `run` uses `asyncio.run` to drive the coroutine `execute`.
2. `LlmAgent(...)` creates an agent. An agent in ADK is a named unit that owns a model and an instruction. The instruction is the system text the model receives on every call.
3. `InMemoryRunner(agent=agent, app_name=...)` creates a runner. The runner is the engine that drives an agent: it sends the request to the model, runs tools, and reports progress.
4. `create_session(...)` creates a session. A session is one conversation. It keeps the messages so far and a small dictionary named state. `InMemoryRunner` keeps sessions in memory, so nothing is written to disk.
5. `types.Content(role="user", parts=[types.Part(text=...)])` is the user message. ADK messages are made of parts. A part can be text, a request to call a tool, or a tool result.
6. `runner.run_async(...)` returns a stream of events. An event is one thing that happened in the run, such as a model reply. Each event has an `author`, the name of the agent that produced it.
7. The loop keeps the text of the event for which `is_final_response()` is true. That event is the agent's finished answer.
8. `OfflineModel` stands in for a real model. ADK calls `generate_content_async` with an `LlmRequest` that holds the instruction and the messages. The stand-in reads the user text and yields one `LlmResponse`. A real model class has the same method and sends the request to a provider instead.

Context is everything a model call receives: here the instruction and the user message. The stand-in answers from that context alone, so the same context always gives the same answer.

## Where ContextPlay comes in

You add two things to the app. Three words are new on this page.

- A **hook** is a small call in your own code that reports events. For Google ADK the hook is `Callbacks` from `contextplay.integrations.google_adk`. ADK lets you attach callbacks to an agent, which are functions ADK calls before and after each model call and tool call. `Callbacks` provides ready-made ones that record an event each time.
- An **event** is one observation record: the kind of call, its status and its path. It never holds prompt text or answers.
- The experiment. `Experiment` from `contextplay` runs your app twice, once with the approved context and once with one edit, and returns both answers. How much of the app it runs is the **scope**, explained in [Try one edit](#try-one-edit).

All three words are in the [Glossary](glossary.md#core-ideas), under core ideas and [observation](glossary.md#observation-and-the-example-runner).

Save this as `my-app/adk_prompt_cp.py`. It is the file from [The app](#the-app) with ContextPlay added. Every added or changed line ends with `# observe` or `# compare`.

```python
"""The ADK prompt example with ContextPlay: observe each call, then compare one edit."""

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
RELEASE = {"write": {"instruction": "Order note"}}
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


class OfflineModel(BaseLlm):
    """Hand each ADK model request to the experiment."""

    invoke: Any  # compare: supplied by the experiment

    async def generate_content_async(
        self, llm_request: LlmRequest, stream: bool = False,
    ) -> AsyncGenerator[LlmResponse, None]:
        """Read the request and emit one native ADK response."""
        answer = self.invoke("write", user_text(llm_request))  # compare
        yield LlmResponse(content=types.Content(role="model", parts=[types.Part(text=answer)]))


async def execute(entry: str, invoke: Any, run_id: str) -> str:
    """Run a fresh in-memory ADK session."""
    callbacks = Callbacks(OBSERVER)  # observe
    agent = LlmAgent(
        name="writer", model=OfflineModel(model="offline-repair-model", invoke=invoke),
        instruction="Write a concise purchase note.",
        before_model_callback=callbacks.before_model_callback,  # observe
        after_model_callback=callbacks.after_model_callback,  # observe
        on_model_error_callback=callbacks.on_model_error_callback,  # observe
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
    edit = Edit("write", "instruction", "Urgent order")
    saved = "Gasket kit GX-42 is needed Friday."
    prompt = experiment.run("prompt", edit, snapshot={"step": "write", "inputs": saved}, compare=True)
    print("after prompt scope: events", len(EVENTS))
    full = experiment.run("workflow", edit, entry=saved, compare=True)
    print("after workflow scope: events", len(EVENTS))
    for scope, arms in (("prompt", prompt), ("workflow", full)):
        for arm, data in arms.items():
            steps = [call["step"] for call in data["calls"]]
            print(f"{scope:8} {arm:9} {steps} -> {data['result']}")
    print("events in the workflow baseline arm:")
    for event in EVENTS:
        if event["run_id"] == EVENTS[0]["run_id"]:
            print(" ", event["kind"], event["status"], "/".join(event["path"]))
```

### The observation lines

The observation hook changes two places. This is the agent before:

```python
    agent = LlmAgent(
        name="writer", model=OfflineModel(model="offline-repair-model"),
        instruction="Write a concise purchase note.",
    )
```

And after:

```python
    callbacks = Callbacks(OBSERVER)  # observe
    agent = LlmAgent(
        name="writer", model=OfflineModel(model="offline-repair-model", invoke=invoke),
        instruction="Write a concise purchase note.",
        before_model_callback=callbacks.before_model_callback,  # observe
        after_model_callback=callbacks.after_model_callback,  # observe
        on_model_error_callback=callbacks.on_model_error_callback,  # observe
    )
```

The event loop before:

```python
    async for event in runner.run_async(user_id="buyer", session_id=session.id, new_message=message):
```

And after:

```python
    stream = runner.run_async(  # observe: the run ID becomes ADK's invocation ID
        user_id="buyer", session_id=session.id, invocation_id=run_id, new_message=message,
    )
    answer = ""
    async for event in callbacks.observe_events(stream, session_id=session.id):  # observe
```

Here is what each `# observe` line does.

| Line | What it does |
| --- | --- |
| `EVENTS`, `Sink`, `OBSERVER = Observer(Sink())` | An `Observer` builds events and hands each one to a sink. This sink appends to a list in memory. Nothing is sent anywhere |
| `callbacks = Callbacks(OBSERVER)` | Creates the ADK hook around the observer |
| `before_model_callback=` | ADK calls it before each model call. It records a `model` event with status `attempted` |
| `after_model_callback=` | ADK calls it when a model reply exists. It records a `model` event with status `unknown` |
| `on_model_error_callback=` | ADK calls it when a model call fails. It records a `model` event with status `error` |
| `invocation_id=run_id` | Gives ADK your run ID, so every event of this run carries the same `run_id` |
| `callbacks.observe_events(stream, ...)` | Wraps the runner's event stream. It records one `agent` event for each ADK event and passes the event on unchanged |
| `with OBSERVER.run() as run_id:` | Creates one run ID for one execution of the workflow |

The status names come from the SDK source, `contextplay/integrations/google_adk.py`. `attempted` means ADK was about to call the model. Another callback could still cancel the call, so the hook does not claim that it happened. `unknown` means ADK reported a reply, and the hook cannot tell from a callback whether a provider was contacted. The callbacks return nothing, so they never change what ADK does.

### The comparison lines

Here is what each `# compare` line does.

| Line | What it does |
| --- | --- |
| `RELEASE = {"write": {"instruction": "Order note"}}` | The release: the approved context as plain data. It has one entry per model call, called a step. The `write` step has one field, `instruction` |
| `render(step, recipe, inputs)` | Builds the request for one call from the step's fields and the call's input |
| `infer(step, request)` | Sends one request to the model. Here it is the stand-in model. With a real model, this is where your client call goes |
| `invoke: Any` on `OfflineModel` | A slot for a function that the experiment supplies |
| `self.invoke("write", user_text(llm_request))` | The model call. The ADK model class no longer answers by itself. It passes the step name and the text ADK delivered to `invoke`, which calls `render` and then `infer` |
| `workflow(entry, invoke)` | Runs the real ADK app from its entry input. It replaces `run()` and passes `invoke` down to the model |
| `Experiment(RELEASE, render, infer, workflow)` | Ties the four pieces together |
| `Edit("write", "instruction", "Urgent order")` | An edit: a change to one field of one step. The release is never modified |

One consequence matters. The wording under test now lives in `RELEASE`, not in the `LlmAgent` constructor. `Experiment` can only change context that it renders, so the text you want to edit must come from the release through `render`. The agent's own `instruction=` argument stays as it was and is not edited.

## Run it

First run the app as it is, then watch it without changing it. You run your new file in [Try one edit](#try-one-edit).

### Run the app unchanged

```sh
.venv-adk/bin/python adk/standalone/prompt.py
```

```text
Order note: Gasket kit GX-42 is needed Friday.
```

What this shows. The agent made one model call. The stand-in put `Order note:` in front of the request text. Nothing left your machine.

### Observe the app without editing it

Observation records metadata about calls: which calls ran and how often. It never records prompt text, tool arguments, tool results or answers. The script `scripts/observe.py` runs your file unchanged and counts the calls for you.

```sh
.venv-adk/bin/python scripts/observe.py adk adk/standalone/prompt.py
```

```text
Order note: Gasket kit GX-42 is needed Friday.
ContextPlay google-adk · complete · agent=1, model=1 · dropped=0 · run <run id>
```

What this shows. The first line is the app's own answer, unchanged. The second line is the observation summary.

| Part of the summary | Meaning |
| --- | --- |
| `google-adk` | The framework the profile is for |
| `complete` | The script ran to the end without an error |
| `agent=1` | One agent started |
| `model=1` | One model call started |
| `dropped=0` | No event was thrown away. The script keeps at most 128 events per run |
| `run <run id>` | An identifier for this run. It is different every time |

The first argument, `adk`, selects a profile. A profile is a reviewed list of places to watch. The `adk` profile in `scripts/observe.yaml` names three functions inside Google ADK 2.16.1:

| Function in Google ADK | Counted as |
| --- | --- |
| `BaseAgent.run_async` | `agent` |
| `call_llm_async` | `model` |
| `FunctionTool.run_async` | `tool` |

The script counts each time one of these functions is entered. It never reads their arguments or results. It refuses to run if the installed `google-adk` version differs from the profile.

**Limit.** Observation alone never enables replay. Counting calls tells you what ran. To run a call again with a change, you need approved inputs, which the file in [Where ContextPlay comes in](#where-contextplay-comes-in) adds.

## Try one edit

Your file already holds the edit: `Edit("write", "instruction", "Urgent order")`. It runs once in each scope.

`Experiment.run` takes a scope. A scope says how much of the app runs.

| Scope | What runs | Input it needs |
| --- | --- | --- |
| Prompt scope | One step alone: `render` then `infer`. ADK does not start | A saved input: the input that step received, given as `snapshot` |
| Workflow scope | The whole app through `workflow`, with the edit applied to one step | The entry: the input the app starts from |

With `compare=True` each scope runs twice. Each run is called an arm. The baseline arm uses the release as approved. The candidate arm uses the release with the edit applied.

### Run the comparison and read the events

```sh
.venv-adk/bin/python my-app/adk_prompt_cp.py
```

```text
after prompt scope: events 0
after workflow scope: events 6
prompt   baseline  ['write'] -> Order note: Gasket kit GX-42 is needed Friday.
prompt   candidate ['write'] -> Urgent order: Gasket kit GX-42 is needed Friday.
workflow baseline  ['write'] -> Order note: Gasket kit GX-42 is needed Friday.
workflow candidate ['write'] -> Urgent order: Gasket kit GX-42 is needed Friday.
events in the workflow baseline arm:
  model attempted writer
  model unknown writer
  agent unknown writer
```

What this shows. Read the output in three parts.

The first two lines count events. Prompt scope produced 0 events, because ADK never started: the experiment called `render` and `infer` directly. Workflow scope produced 6 events: 3 for each arm.

The next four lines are the comparison.

| Line | Meaning |
| --- | --- |
| `prompt   baseline  ['write']` | Prompt scope, approved wording. One step ran, `write`. The answer starts with `Order note` |
| `prompt   candidate ['write']` | Prompt scope, edited wording. The answer starts with `Urgent order` |
| `workflow baseline  ['write']` | The real ADK agent ran with the approved wording |
| `workflow candidate ['write']` | The real ADK agent ran with the edit |

The last three lines are the events of one arm, in order. Each line shows the event's kind, its status and its path.

| Event | Recorded by | Meaning |
| --- | --- | --- |
| `model attempted writer` | `before_model_callback` | The agent named `writer` was about to call its model |
| `model unknown writer` | `after_model_callback` | ADK reported a model reply for `writer` |
| `agent unknown writer` | `observe_events` | The runner emitted one event authored by `writer`: its final answer |

Compare this with the observation summary in [Run it](#run-it). The script counted one model entry. The hook records two events for the same call, one before and one after. Both describe one model call.

### Look inside one event and one report

An event is a small dictionary. Print the first event of a run to see every field. This command imports your file and runs the workflow once with a fixed answer.

```sh
.venv-adk/bin/python -c "
import sys, json; sys.path.insert(0, 'my-app')
import adk_prompt_cp as app
app.workflow('Gasket kit GX-42 is needed Friday.', lambda step, text: 'Order note: ' + text)
print(json.dumps(app.EVENTS[0], indent=2))"
```

```text
{
  "format": 1,
  "id": "<id>",
  "run_id": "<run id>",
  "invocation_id": "<id>",
  "attempt": 0,
  "framework": "google-adk",
  "kind": "model",
  "boundary": "framework_hook",
  "fidelity": "metadata",
  "path": [
    "writer"
  ],
  "status": "attempted",
  "requested_model": "offline-repair-model",
  "session_id": "<id>"
}
```

What this shows. The identifiers change on every run and are shown as `<run id>` and `<id>`. One line is left out: `duration_ms`, the milliseconds between creating the observation and recording it, which varies from run to run.

| Field | Meaning |
| --- | --- |
| `run_id` | The run this event belongs to |
| `invocation_id` | The identifier of this one observation |
| `framework`, `kind`, `status` | `google-adk`, the kind of call, and how far it got |
| `boundary` | `framework_hook`: the event came from a framework callback |
| `fidelity` | `metadata`: the event holds no prompt text and no answer |
| `path` | The names that lead to this call. Here the agent name |
| `requested_model` | The model name the request asked for |
| `session_id` | The ADK session the call ran in |

The request text, `Gasket kit GX-42 is needed Friday.`, appears nowhere in the event.

Now print the full report of a prompt-scope comparison.

```sh
.venv-adk/bin/python -c "
import sys, json; sys.path.insert(0, 'my-app')
import adk_prompt_cp as app
from contextplay import Edit, Experiment
experiment = Experiment(app.RELEASE, app.render, app.infer, app.workflow)
arms = experiment.run('prompt', Edit('write', 'instruction', 'Urgent order'),
                      snapshot={'step': 'write', 'inputs': 'Gasket kit GX-42 is needed Friday.'}, compare=True)
print(json.dumps(arms, indent=2))"
```

```text
{
  "baseline": {
    "scope": "prompt",
    "revision": "bca942cdf2c8caff38f96c06e599643f5addacab081c11e8b6c89dc1054476df",
    "calls": [
      {
        "step": "write",
        "inputs": "Gasket kit GX-42 is needed Friday.",
        "request": {
          "instruction": "Order note",
          "text": "Gasket kit GX-42 is needed Friday."
        },
        "response": "Order note: Gasket kit GX-42 is needed Friday.",
        "release": "bca942cdf2c8caff38f96c06e599643f5addacab081c11e8b6c89dc1054476df"
      }
    ],
    "result": "Order note: Gasket kit GX-42 is needed Friday.",
    "visited": true
  },
  "candidate": {
    "scope": "prompt",
    "revision": "f1d5a78869630a2eaf964ebb3057bcf32a9f3d5536d7aeda4f5a05c6b929bba8",
    "calls": [
      {
        "step": "write",
        "inputs": "Gasket kit GX-42 is needed Friday.",
        "request": {
          "instruction": "Urgent order",
          "text": "Gasket kit GX-42 is needed Friday."
        },
        "response": "Urgent order: Gasket kit GX-42 is needed Friday.",
        "release": "f1d5a78869630a2eaf964ebb3057bcf32a9f3d5536d7aeda4f5a05c6b929bba8"
      }
    ],
    "result": "Urgent order: Gasket kit GX-42 is needed Friday.",
    "visited": true
  }
}
```

What this shows. The report has one entry per arm.

| Field | Meaning |
| --- | --- |
| `scope` | The scope that ran |
| `revision` | A digest of the context this arm used. A digest is a fixed-length fingerprint of data. The two arms differ because the instruction differs |
| `calls` | Every model call the arm made, with its step, its inputs, the rendered request and the response |
| `calls[].release` | The same digest as `revision`, stored with each call |
| `result` | The arm's final answer |
| `visited` | Whether the step named in the edit ran in this arm. `true` in both arms here, because `write` ran in both |

Unlike events, the report holds full text. It stays in your process unless you write it somewhere.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `ModuleNotFoundError: No module named 'google.adk'` | The command used another framework's environment | Start the command with `.venv-adk/bin/python` |
| `ModuleNotFoundError: No module named 'contextplay'` from `scripts/observe.py` | The command used `python3`, not the environment | Start the command with `.venv-adk/bin/python` |
| `Observation setup failed before execution: No package metadata was found for crewai` | The profile name does not match the environment | Use `adk` as the first argument of `scripts/observe.py` |
| `ValueError: unknown step or field` | The `Edit` names a step or field that is not in `RELEASE` | Use a step and field that exist, such as `Edit("write", "instruction", ...)` |
| `ValueError: wrong selected step` | In prompt scope, the `snapshot` step differs from the edited step | Give the same step name in `snapshot` and in `Edit` |
| `TypeError: workflow must be a synchronous callback` | `workflow` was written as `async def` | Keep `workflow` synchronous and call `asyncio.run(...)` inside it, as the examples do |

More symptoms are in the [Google ADK troubleshooting table](example-adk.md#if-something-went-wrong) and in [Troubleshooting](troubleshooting.md).

## What you learned

- An ADK app is built from an agent, a runner, a session and a stream of events.
- `scripts/observe.py adk` counts agent and model entries in an ADK file without editing it.
- The ADK hook is `Callbacks`. Three model callbacks go on the `LlmAgent`, and `observe_events` wraps the runner's event stream.
- Events hold names, kinds and statuses. They hold no prompt text and no answers.
- `Experiment` compares one edit in prompt scope and workflow scope once your model call goes through `invoke` and the wording lives in `RELEASE`.

**Limit.** The model here is a deterministic stand-in. The comparison proves which request the call received and that only the edited field changed. It says nothing about how a real model would answer.

## Next

- Next: [Retrieval](example-adk-rag.md)
- All Google ADK pages: [Google ADK](example-adk.md)

# Google ADK: five examples from one prompt to a team with tools

**Beginner to intermediate** · 90 minutes · Python 3.13, uv · offline

A repair shop orders spare parts with small Google ADK apps. The first one turns a request into `Order note: Gasket kit GX-42 is needed Friday.` The buyer now wants the note to start with `Urgent order`. How do you see what each agent, model call and tool did, and try new wording on one call, without rewriting the app?

Google ADK (Agent Development Kit) is Google's Python framework for building agents that call models and tools. This page teaches it from zero through five apps of growing size. Each app gets the same treatment: read the code, run it, observe it, add the ContextPlay hook, then compare one edit.

## What you will do

- Run a one-call ADK app and see **Order note: Gasket kit GX-42 is needed Friday.**
- Observe it without editing it and see **agent=1, model=1**.
- Add the ADK hook, `Callbacks`, and read the events **model attempted writer**, **model unknown writer** and **agent unknown writer**.
- Compare an edit and see the candidate answer **Urgent order: Gasket kit GX-42 is needed Friday.**
- Do the same for retrieval, one tool, two tools and a two-agent team, ending with **Approved order: 7 GX-42 kits are in stock. One GX-42 kit costs 18.50. The parts budget has 400.00 left.**
- Learn what a workflow comparison does with tools: **tool runs 6** for three tools and two arms.

## Before you begin

Finish [Set up](setup.md) first. You need `git`, `uv` and Python 3.13, and you work in the root of your `contextplay-examples` clone.

Create the Google ADK environment. Google ADK gets its own environment so that its pinned packages stay apart from the other frameworks. The requirements file pins `google-adk==2.16.1`. The last line prints the two versions so you can check the install.

```sh
uv venv --python 3.13 .venv-adk
uv pip install --python .venv-adk/bin/python -r adk/standalone/requirements.txt contextplay==0.1.0
.venv-adk/bin/python -c "from importlib.metadata import version; print(version('google-adk'), version('contextplay'))"
```

```text
2.16.1 0.1.0
```

![Terminal showing this command and its output](screenshots/term-9083c6e2fcdf.png)

The two `uv` commands print install progress above that line. The package metadata of `google-adk` 2.16.1 and `contextplay` 0.1.0 both declare Python 3.11 or newer. The observation script in step 1.3 needs CPython 3.12 or newer. This page was run on Python 3.13.

Point the shell at the planner. The planner is a small program that checks a replay against its budget before anything runs. A budget is the largest number of model calls a comparison may make. Only section 6 needs the planner, and you installed it in [Set up](setup.md).

```sh
export CONTEXTPLAY_PLANNER_EXECUTABLE="$HOME/.contextplay-plan/bin/contextplay-plan"
mkdir -p my-app
ls -d my-app
```

```text
my-app
```

![Terminal showing this command and its output](screenshots/term-72d11a38b4d3.png)

You save your own files in `my-app`, so that they stay apart from the repository's own files.

Three kinds of lines appear in your terminal that this page leaves out of the output blocks. They are expected.

| Line contains | Why it appears |
| --- | --- |
| `Skipping missing token usage metadata` | The offline model reports no token counts, and ADK says so once per model call |
| `DeprecationWarning: SequentialAgent is deprecated` | Google ADK 2.16.1 warns about the agent type used in examples 5 and 6 |
| `agent = SequentialAgent(` | The source line that the warning points to |

## 1. Simple prompt: one agent, one model call

The smallest ADK app has one agent that makes one model call. This example is `adk/standalone/prompt.py` from the repository.

### 1.1 Read the app

This is the whole file. You do not need to save it. It is already in your clone.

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

### 1.2 Run the app unchanged

```sh
.venv-adk/bin/python adk/standalone/prompt.py
```

```text
Order note: Gasket kit GX-42 is needed Friday.
```

![Terminal showing this command and its output](screenshots/term-873cad8cb125.png)

What this shows. The agent made one model call. The stand-in put `Order note:` in front of the request text. Nothing left your machine.

### 1.3 Observe the app without editing it

Observation records metadata about calls: which calls ran and how often. It never records prompt text, tool arguments, tool results or answers. The script `scripts/observe.py` runs your file unchanged and counts the calls for you.

```sh
.venv-adk/bin/python scripts/observe.py adk adk/standalone/prompt.py
```

```text
Order note: Gasket kit GX-42 is needed Friday.
ContextPlay google-adk · complete · agent=1, model=1 · dropped=0 · run <run id>
```

![Terminal showing this command and its output](screenshots/term-37adb180309f.png)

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

**Limit.** Observation alone never enables replay. Counting calls tells you what ran. To run a call again with a change, you need approved inputs, which the next step adds.

### 1.4 Add the hook and the experiment

Now you integrate ContextPlay into the code. Two things are added to the app:

- The hook. For Google ADK the hook is `Callbacks` from `contextplay.integrations.google_adk`. ADK lets you attach callbacks to an agent, which are functions ADK calls before and after each model call and tool call. `Callbacks` provides ready-made ones that record an event each time.
- The experiment. `Experiment` from `contextplay` runs your app twice, once with the approved context and once with one edit, and returns both answers.

Save this as `my-app/adk_prompt_cp.py`. It is the file from step 1.1 with ContextPlay added. Every added or changed line ends with `# observe` or `# compare`.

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

`Experiment.run` takes a scope. A scope says how much of the app runs.

| Scope | What runs | Input it needs |
| --- | --- | --- |
| Prompt scope | One step alone: `render` then `infer`. ADK does not start | A saved input: the input that step received, given as `snapshot` |
| Workflow scope | The whole app through `workflow`, with the edit applied to one step | The entry: the input the app starts from |

With `compare=True` each scope runs twice. Each run is called an arm. The baseline arm uses the release as approved. The candidate arm uses the release with the edit applied.

### 1.5 Run the comparison and read the events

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

![Terminal showing this command and its output](screenshots/term-6f5d11b32f0a.png)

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

Compare this with step 1.3. The script counted one model entry. The hook records two events for the same call, one before and one after. Both describe one model call.

### 1.6 Look inside one event and one report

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

![Terminal showing this command and its output](screenshots/term-73e65f1611a8.png)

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

![Terminal showing this command and its output](screenshots/term-9425ec89df1c.png)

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

## 2. Retrieval: answer from passages found in a manual

Retrieval-augmented generation, or RAG, means the app first looks up relevant text and then gives that text to the model as context. This example uses a three-entry manual held in a dictionary and a keyword retriever. There is no vector database, no embedding model and no network.

### 2.1 Read the retrieval app

Save this as `my-app/adk_rag.py`.

```python
"""Answer a repair question from passages retrieved out of a small manual."""

from __future__ import annotations

import asyncio
from collections.abc import AsyncGenerator
import logging

from google.adk.agents import LlmAgent
from google.adk.models import BaseLlm, LlmRequest, LlmResponse
from google.adk.runners import InMemoryRunner
from google.genai import types

MANUAL = {
    "gx-42-fit": "Gasket kit GX-42 fits pump models P2 and P3.",
    "gx-42-torque": "Tighten GX-42 cover bolts to 12 Nm.",
    "returns": "Unopened kits can be returned within 30 days.",
}


def retrieve(question: str, limit: int = 2) -> str:
    """Rank manual entries by shared words and return the best ones as text."""
    words = {word.strip("?.,").lower() for word in question.split()}
    scored = []
    for name, text in MANUAL.items():
        overlap = words & {word.strip("?.,").lower() for word in text.split()}
        if overlap:
            scored.append((-len(overlap), name, text))
    return "\n".join(f"[{name}] {text}" for _, name, text in sorted(scored)[:limit])


def answer(instruction: str, passages: str) -> str:
    """Stand in for a model: answer from the first passage, as instructed."""
    name, _, text = passages.splitlines()[0].removeprefix("[").partition("] ")
    if "name the source" in instruction:
        return f"{text} Source: {name}."
    return text


class OfflineModel(BaseLlm):
    """Respond deterministically to the same requests an ADK model receives."""

    async def generate_content_async(
        self, llm_request: LlmRequest, stream: bool = False,
    ) -> AsyncGenerator[LlmResponse, None]:
        """Read the instruction and passages ADK sends and emit one response."""
        system = llm_request.config.system_instruction if llm_request.config else None
        if not isinstance(system, str) or "<passages>\n" not in system:
            raise ValueError("ADK did not supply the retrieved passages.")
        instruction, _, rest = system.partition("\n<passages>\n")
        passages = rest.partition("\n</passages>")[0]
        text = answer(instruction, passages)
        yield LlmResponse(content=types.Content(role="model", parts=[types.Part(text=text)]))


async def execute(question: str) -> str:
    """Retrieve first, then run a fresh in-memory ADK session that holds the passages."""
    agent = LlmAgent(
        name="advisor", model=OfflineModel(model="offline-repair-model"),
        instruction="Answer from the passages.\n<passages>\n{passages}\n</passages>",
    )
    runner = InMemoryRunner(agent=agent, app_name="repair_manual")
    session = await runner.session_service.create_session(
        app_name=runner.app_name, user_id="mechanic", state={"passages": retrieve(question)},
    )
    message = types.Content(role="user", parts=[types.Part(text=question)])
    result = ""
    async for event in runner.run_async(user_id="mechanic", session_id=session.id, new_message=message):
        if event.author == "advisor" and event.is_final_response() and event.content:
            text = "".join(part.text or "" for part in event.content.parts or ())
            if text:
                result = text
    if not result:
        raise RuntimeError("The advisor did not return a final answer.")
    return result


def run(question: str = "What torque do the GX-42 cover bolts need?") -> str:
    """Run the native ADK workflow with its local model."""
    return asyncio.run(execute(question))


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    logging.info("%s", retrieve("What torque do the GX-42 cover bolts need?"))
    logging.info("%s", run())
```

1. `MANUAL` holds three synthetic passages, each under a short name.
2. `retrieve(question)` splits the question into lowercase words. It scores each passage by how many of those words it shares, and returns the two best as lines of the form `[name] text`.
3. `execute` calls `retrieve` and passes the result to `create_session(..., state={"passages": ...})`. Session state is ADK's dictionary of values for one conversation.
4. The agent's instruction contains `{passages}`. Before each model call, ADK replaces a name in braces with the value of that key in session state. This is how the retrieved text reaches the model: as part of the instruction.
5. `OfflineModel` reads the instruction ADK sends in `llm_request.config.system_instruction`. It splits the text into the instruction sentence and the passages.
6. `answer(instruction, passages)` is the stand-in for the model's reasoning. It answers with the first passage. If the instruction says to name the source, it adds the passage name.

### 2.2 Run the retrieval app

```sh
.venv-adk/bin/python my-app/adk_rag.py
```

```text
[gx-42-torque] Tighten GX-42 cover bolts to 12 Nm.
[gx-42-fit] Gasket kit GX-42 fits pump models P2 and P3.
Tighten GX-42 cover bolts to 12 Nm.
```

![Terminal showing this command and its output](screenshots/term-77ee6fc9d94d.png)

What this shows. The first two lines are what the retriever found, best match first. The torque passage shares the most words with the question. The last line is the agent's answer, taken from the first passage. The retrieved text is context: the model received it inside the instruction and answered from it.

### 2.3 Observe the retrieval app

```sh
.venv-adk/bin/python scripts/observe.py adk my-app/adk_rag.py
```

```text
ContextPlay google-adk · complete · agent=1, model=1 · dropped=0 · run <run id>
```

![Terminal showing this command and its output](screenshots/term-922bcacff33f.png)

What this shows. One agent and one model call, the same as example 1. The retriever is a plain Python function, and the `adk` profile watches only functions inside Google ADK. The script cannot see the lookup. The hook in the next step can.

### 2.4 Add ContextPlay to the retrieval app

Save this as `my-app/adk_rag_cp.py`.

```python
"""The ADK retrieval example with ContextPlay: observe each call, then compare one edit."""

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

MANUAL = {
    "gx-42-fit": "Gasket kit GX-42 fits pump models P2 and P3.",
    "gx-42-torque": "Tighten GX-42 cover bolts to 12 Nm.",
    "returns": "Unopened kits can be returned within 30 days.",
}
# compare: the approved context, one entry per model call ("step").
RELEASE = {"answer": {"instruction": "Answer from the passages."}}
EVENTS: list[dict[str, Any]] = []  # observe: every event lands here


class Sink:  # observe
    """Keep events in a list in this process."""

    def offer(self, event: dict[str, Any]) -> bool:
        EVENTS.append(event)
        return True


OBSERVER = Observer(Sink())  # observe


def retrieve(question: str, limit: int = 2) -> str:
    """Rank manual entries by shared words and return the best ones as text."""
    words = {word.strip("?.,").lower() for word in question.split()}
    scored = []
    for name, text in MANUAL.items():
        overlap = words & {word.strip("?.,").lower() for word in text.split()}
        if overlap:
            scored.append((-len(overlap), name, text))
    with OBSERVER.observed("google-adk", "read", "retrieve"):  # observe: one read event
        return "\n".join(f"[{name}] {text}" for _, name, text in sorted(scored)[:limit])


def render(step: str, recipe: dict[str, Any], inputs: dict[str, str]) -> dict[str, str]:  # compare
    """Build the request: the instruction, the retrieved passages and the question."""
    return {"instruction": recipe["instruction"], "passages": inputs["passages"],
            "question": inputs["question"]}


def infer(step: str, request: dict[str, str]) -> str:  # compare
    """The stand-in model: answer from the first passage, as instructed."""
    name, _, text = request["passages"].splitlines()[0].removeprefix("[").partition("] ")
    if "name the source" in request["instruction"]:
        return f"{text} Source: {name}."
    return text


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
        """Read the passages and question ADK sends and emit one response."""
        system = llm_request.config.system_instruction if llm_request.config else None
        if not isinstance(system, str) or "<passages>\n" not in system:
            raise ValueError("ADK did not supply the retrieved passages.")
        passages = system.partition("<passages>\n")[2].partition("\n</passages>")[0]
        inputs = {"question": user_text(llm_request), "passages": passages}
        text = self.invoke("answer", inputs)  # compare
        yield LlmResponse(content=types.Content(role="model", parts=[types.Part(text=text)]))


async def execute(question: str, invoke: Any, run_id: str) -> str:
    """Retrieve first, then run a fresh in-memory ADK session that holds the passages."""
    callbacks = Callbacks(OBSERVER)  # observe
    agent = LlmAgent(
        name="advisor", model=OfflineModel(model="offline-repair-model", invoke=invoke),
        instruction="Use these passages.\n<passages>\n{passages}\n</passages>",
        before_model_callback=callbacks.before_model_callback,  # observe
        after_model_callback=callbacks.after_model_callback,  # observe
        on_model_error_callback=callbacks.on_model_error_callback,  # observe
    )
    runner = InMemoryRunner(agent=agent, app_name="repair_manual")
    session = await runner.session_service.create_session(
        app_name=runner.app_name, user_id="mechanic",
        state={"passages": retrieve(question)},
    )
    message = types.Content(role="user", parts=[types.Part(text=question)])
    stream = runner.run_async(  # observe: the run ID becomes ADK's invocation ID
        user_id="mechanic", session_id=session.id, invocation_id=run_id, new_message=message,
    )
    answer = ""
    async for event in callbacks.observe_events(stream, session_id=session.id):  # observe
        if event.author == "advisor" and event.is_final_response() and event.content:
            text = "".join(part.text or "" for part in event.content.parts or ())
            if text:
                answer = text
    if not answer:
        raise RuntimeError("The advisor did not return a final answer.")
    return answer


def workflow(entry: str, invoke: Any) -> str:  # compare: was run()
    """Run the native ADK workflow. Every answer goes through invoke."""
    with OBSERVER.run() as run_id:  # observe: one run ID per arm
        return asyncio.run(execute(entry, invoke, run_id))


if __name__ == "__main__":
    experiment = Experiment(RELEASE, render, infer, workflow)
    edit = Edit("answer", "instruction", "Answer from the passages and name the source.")
    saved = {
        "question": "What torque do the GX-42 cover bolts need?",
        "passages": "[gx-42-torque] Tighten GX-42 cover bolts to 12 Nm.",
    }
    prompt = experiment.run("prompt", edit, snapshot={"step": "answer", "inputs": saved}, compare=True)
    print("after prompt scope: events", len(EVENTS))
    full = experiment.run("workflow", edit, entry=saved["question"], compare=True)
    print("after workflow scope: events", len(EVENTS))
    for scope, arms in (("prompt", prompt), ("workflow", full)):
        for arm, data in arms.items():
            steps = [call["step"] for call in data["calls"]]
            print(f"{scope:8} {arm:9} {steps} -> {data['result']}")
    print("candidate request:", full["candidate"]["calls"][0]["request"])
    print("events in the workflow baseline arm:")
    for event in EVENTS:
        if event["run_id"] == EVENTS[0]["run_id"]:
            print(" ", event["kind"], event["status"], "/".join(event["path"]))
```

The model callbacks, `observe_events` and the run ID are the same as in example 1. Three things are new.

| Line | What it does |
| --- | --- |
| `with OBSERVER.observed("google-adk", "read", "retrieve"):` | Records one event of kind `read` named `retrieve` around the lookup. `observed` sets the status to `complete` when the block ends without an error |
| `inputs = {"question": ..., "passages": ...}` then `self.invoke("answer", inputs)` | The step's input is now two values: the question and the passages ADK delivered |
| `render` returning `instruction`, `passages` and `question` | The request the model receives. The retrieved passages are a named part of it |

The agent's `instruction=` argument changes from `Answer from the passages.` to `Use these passages.` The sentence that tells the model how to use the passages moved into `RELEASE`, where an edit can reach it. The `{passages}` template stays in the agent, so ADK still delivers the retrieved text.

### 2.5 Compare an edit to how the passages are used

The edit changes the instruction from `Answer from the passages.` to `Answer from the passages and name the source.` The retrieved text stays the same. Only how the model is told to use it changes.

```sh
.venv-adk/bin/python my-app/adk_rag_cp.py
```

```text
after prompt scope: events 0
after workflow scope: events 8
prompt   baseline  ['answer'] -> Tighten GX-42 cover bolts to 12 Nm.
prompt   candidate ['answer'] -> Tighten GX-42 cover bolts to 12 Nm. Source: gx-42-torque.
workflow baseline  ['answer'] -> Tighten GX-42 cover bolts to 12 Nm.
workflow candidate ['answer'] -> Tighten GX-42 cover bolts to 12 Nm. Source: gx-42-torque.
candidate request: {'instruction': 'Answer from the passages and name the source.', 'passages': '[gx-42-torque] Tighten GX-42 cover bolts to 12 Nm.\n[gx-42-fit] Gasket kit GX-42 fits pump models P2 and P3.', 'question': 'What torque do the GX-42 cover bolts need?'}
events in the workflow baseline arm:
  read complete retrieve
  model attempted advisor
  model unknown advisor
  agent unknown advisor
```

![Terminal showing this command and its output](screenshots/term-a480cf9a6ac9.png)

What this shows.

- In prompt scope, the saved input holds one passage. The retriever did not run and ADK did not start, so there are 0 events. The candidate adds `Source: gx-42-torque.`
- In workflow scope, each arm ran the retriever and the real agent. Both arms retrieved the same two passages and differ only in the instruction.
- The `candidate request` line is the exact request the model received in the candidate arm. It has the edited instruction, both retrieved passages and the question. This is the proof that the retrieved text is context for the call.
- `read complete retrieve` is the lookup. It comes first because the app retrieves before the agent runs. Then come the three events you know from example 1, now with the agent name `advisor`.

Workflow scope produced 8 events: 4 for each arm. The retriever ran once per arm.

**Limit.** The stand-in model reacts to the words `name the source`. A real model decides for itself how to follow an instruction, so the comparison shows you what changed in the request and the answer, not whether the new answer is better.

## 3. Single agent with a single tool

A tool is a function the model can ask the app to run. This example is `adk/standalone/tools.py` from the repository.

### 3.1 Read the tool app

This file is already in your clone.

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

1. `lookup_supplier(sku)` is an ordinary Python function with type hints and a docstring. It returns a dictionary.
2. `tools=[lookup_supplier]` gives the function to the agent. ADK wraps it as a function tool and describes it to the model.
3. The model does not run the tool. It replies with a function call part, built here with `types.Part.from_function_call(name=..., args=...)`. That reply means: please run this tool with these arguments.
4. ADK runs the function, adds the result to the conversation as a function response part, and calls the model again.
5. `OfflineModel` handles both turns. It first searches the conversation for a `function_response` named `lookup_supplier`. If it finds one, it writes the stock note from the result. If not, it asks for the lookup.

So one user message leads to two model calls with one tool run between them.

### 3.2 Run the tool app

```sh
.venv-adk/bin/python adk/standalone/tools.py
```

```text
Stock note: Cedar Parts has 7 GX-42 kits and ships Thursday.
```

![Terminal showing this command and its output](screenshots/term-e41697c54303.png)

What this shows. The sentence after `Stock note:` is the tool's result. The model never knew it. ADK ran the lookup and gave the result back to the model as context for the second call.

### 3.3 Observe the tool app

```sh
.venv-adk/bin/python scripts/observe.py adk adk/standalone/tools.py
```

```text
ContextPlay google-adk · complete · agent=1, model=2, tool=1 · dropped=0 · run <run id>
```

![Terminal showing this command and its output](screenshots/term-0bd1a275307a.png)

What this shows. `model=2` is the two model turns: one to ask for the tool, one to answer. `tool=1` is the single run of `lookup_supplier`. The script counted the tool run without recording the part number or the stock sentence.

### 3.4 Add ContextPlay to the tool app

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

### 3.5 Compare an edit and count the tool runs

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

![Terminal showing this command and its output](screenshots/term-7ea8060e6335.png)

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

## 4. Single agent with multiple tools

Here one agent has two tools and chains them: it checks stock, then price, then writes a quote from both results.

### 4.1 Read the two-tool app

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

1. `check_stock` and `check_price` are two function tools. Each returns a dictionary with one `fact`.
2. `tools=[check_stock, check_price]` gives both to the agent. The model sees two tool descriptions and picks one by name.
3. `tool_facts(request)` walks the conversation and collects every function response so far, keyed by tool name. This is how a model class learns which tools have already run.
4. `OfflineModel` decides the next move from those facts. If the stock fact is missing it asks for `check_stock`. If the price fact is missing it asks for `check_price`. When both are present it writes the quote.
5. ADK repeats the loop from example 3 until the model answers in text: model, tool, model, tool, model.

### 4.2 Run the two-tool app

```sh
.venv-adk/bin/python my-app/adk_multitool.py
```

```text
Quote: 7 GX-42 kits are in stock. One GX-42 kit costs 18.50.
```

![Terminal showing this command and its output](screenshots/term-f26385251cd5.png)

What this shows. The quote joins the two tool results in the order the agent requested them.

### 4.3 Observe the two-tool app

```sh
.venv-adk/bin/python scripts/observe.py adk my-app/adk_multitool.py
```

```text
ContextPlay google-adk · complete · agent=1, model=3, tool=2 · dropped=0 · run <run id>
```

![Terminal showing this command and its output](screenshots/term-5bde3d65efbd.png)

What this shows. Three model turns and two tool runs, from one agent. The script works on your own file as well as on the repository's files, because it watches Google ADK and not your code.

### 4.4 Add ContextPlay to the two-tool app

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

### 4.5 Compare an edit across two tools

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

![Terminal showing this command and its output](screenshots/term-397ebf84c5df.png)

What this shows.

- Prompt scope: 0 events and 0 tool runs. The saved input already holds both facts.
- Workflow scope: 30 events and 4 tool runs. Two tools ran in each of two arms.
- The events show the chain. `check_stock` runs between the first and second model turns, and `check_price` between the second and third. The tool name in each `tool` event tells you which tool the agent picked.

Fifteen events per arm break down as three model turns with two events each, two tool runs with two events each, and five runner events.

## 5. Multiple agents with multiple tools

The last app is a team. A researcher agent uses two tools and hands its findings to a writer agent, which uses a third tool of its own.

### 5.1 Read the team app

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

1. There are two `LlmAgent` objects. The researcher owns `check_stock` and `check_price`. The writer owns `check_budget`. An agent can only call its own tools.
2. `SequentialAgent(name="purchasing_team", sub_agents=[researcher, writer])` is a workflow agent. It has no model. It runs its sub-agents one after the other.
3. `output_key="findings"` on the researcher tells ADK to store the researcher's final answer in session state under `findings`.
4. The writer's instruction contains `{findings}`, so ADK inserts that state value before the writer's model call. Passing one agent's output to the next agent is called a handoff. Here session state carries the handoff.
5. `call(...)` and `say(...)` are two small helpers. `call` builds a function call reply and `say` builds a text reply.
6. `OfflineModel` has a `stage` field so one class can play both roles. As researcher it chains the two lookups and reports both facts. As writer it asks for the budget, reads the findings out of its instruction, and writes the brief.
7. The loop in `execute` keeps only the final event authored by `writer`. The researcher's answer is an intermediate result.

### 5.2 Run the team app

```sh
.venv-adk/bin/python my-app/adk_team.py
```

```text
Buyer brief: 7 GX-42 kits are in stock. One GX-42 kit costs 18.50. The parts budget has 400.00 left.
```

![Terminal showing this command and its output](screenshots/term-44426c617ccf.png)

What this shows. The brief contains three facts from three tools. The first two crossed from the researcher to the writer through session state.

### 5.3 Observe the team app

```sh
.venv-adk/bin/python scripts/observe.py adk my-app/adk_team.py
```

```text
ContextPlay google-adk · complete · agent=3, model=5, tool=3 · dropped=0 · run <run id>
```

![Terminal showing this command and its output](screenshots/term-d50477972cb2.png)

What this shows. `agent=3` counts the sequential agent and its two sub-agents. `model=5` is three researcher turns and two writer turns. `tool=3` is one run of each tool.

### 5.4 Add ContextPlay to the team app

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

Three things differ from the single-agent examples.

| Line | What it does |
| --- | --- |
| `hooks = {...}` and `**hooks` on both agents | Callbacks belong to an agent. Each `LlmAgent` that should be observed needs them. The sequential agent has no model and no tools, so it needs none |
| `RELEASE` with `research` and `write` | Two steps, one per agent's answering turn |
| `self.invoke("research", ...)` and `self.invoke("write", ...)` | Each agent's answering turn goes through the experiment under its own step name |

`observe_events` still wraps the one runner stream. Events from both agents pass through it, each with its own author.

### 5.5 Compare an edit to the writer inside the team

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

![Terminal showing this command and its output](screenshots/term-940db5e62d5c.png)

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

## 6. Replay the repository's chain with the launcher

The repository also ships a replay launcher, `scripts/replay.py`. Replay runs a call again with an edit applied. The launcher replays one registered script per framework without any code in that script. For Google ADK that script is `adk/standalone/chain.py`.

### 6.1 Know what the launcher supports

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

1. `extract(entry)` and `write(text, instruction)` are two plain functions at the top of the file. They hold what the two model calls do. `write` takes its heading as the argument `instruction`, with `Dispatch note` as the default.
2. `OfflineModel` has a `stage`. In the `extract` stage it calls `extract` on the user text. In the `write` stage it calls `write` on the draft.
3. The extractor agent has `output_key="draft"`, so ADK stores its answer in session state under `draft`.
4. The writer's instruction is `Draft from: <draft>{draft}</draft>`. ADK fills in the stored draft, which is the handoff between the two agents.
5. `SequentialAgent` runs the extractor and then the writer.
6. `run(entry)` is the entry function. It starts the whole chain from one line of text.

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

![Terminal showing this command and its output](screenshots/term-910c30a50720.png)

What this shows. The answer appears twice, once per command. The summary counts three agents, which are the sequential agent and its two sub-agents, and two model calls.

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

![Terminal showing this command and its output](screenshots/term-47d86a7d4910.png)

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

Both scopes are supported for `chain.py`. Nothing else is: `prompt.py`, `tools.py`, `team.py` and the files in `my-app` have no registration, and none of them has the two-call shape. For those you use `Experiment`, as in examples 1 to 5.

The launcher edits the `instruction` argument of `write`. That is why `chain.py` keeps its model logic in top-level functions: the launcher can find `run`, `extract` and `write` by name and watch each call.

### 6.2 Compare in prompt scope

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

![Terminal showing this command and its output](screenshots/term-28d1a9c4c274.png)

What this shows. These are selected lines of a longer JSON report. `budget` is 2: one model call per arm. Each arm's trace holds one step, `writer`. The baseline starts with `Dispatch note` and the candidate with `Priority dispatch`. `writer_request_sha256` is a digest of the request the writer received.

### 6.3 Compare in workflow scope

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

![Terminal showing this command and its output](screenshots/term-046b937cb55c.png)

What this shows. Each arm now ran `root`, `extract` and `writer`. `root` is the script's entry function and is not a model call, so each arm made 2 inferences and the budget is 4.

**Check.** The candidate's `writer_request_sha256` is the same in both reports. The writer received the same request whether it ran alone or after the extractor.

**Limit.** The launcher gives process separation, not an operating system sandbox. Run only reviewed, offline scripts with it.

### 6.4 Run the repository's instrumented lessons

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

![Terminal showing this command and its output](screenshots/term-8f80c738507c.png)

What this shows. Each file prints the same answer and a different event list.

| File | Events | Reading |
| --- | --- | --- |
| `adk/prompt.py` | `model, model, agent` | The sequence from step 1.5 |
| `adk/chain.py` | That sequence twice | A researcher, then a writer |
| `adk/tools.py` | Nine events | The sequence from step 3.5 |
| `adk/team.py` | Thirteen events | A researcher with a tool, a writer, and one more `agent` event at the end |

The last `agent` event in `adk/team.py` comes from a third agent, `_StageAnswer`. It is a custom agent with no model. It reads the writer's answer from session state and emits one event of its own, which `observe_events` records.

## Try it yourself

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

![Terminal showing this command and its output](screenshots/term-10eea9be6e14.png)

Only the candidate changes. `RELEASE` in the file still says `Buyer brief`.

Give the launcher your own wording and your own saved input. `--edit` replaces the draft for this run, and in prompt scope `--input` replaces the writer's saved input.

```sh
.venv-adk/bin/python scripts/replay.py adk prompt --compare --edit "Rush order" --input "Reserve two Filter kit AB-17 units."
```

```text
      "result": "Dispatch note: Reserve two Filter kit AB-17 units.",
      "result": "Rush order: Reserve two Filter kit AB-17 units.",
```

![Terminal showing this command and its output](screenshots/term-956f2994a8c1.png)

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `ModuleNotFoundError: No module named 'google.adk'` | The command used another framework's environment | Start the command with `.venv-adk/bin/python` |
| `ModuleNotFoundError: No module named 'contextplay'` from `scripts/observe.py` | The command used `python3`, not the environment | Start the command with `.venv-adk/bin/python` |
| `Observation setup failed before execution: No package metadata was found for crewai` | The profile name does not match the environment | Use `adk` as the first argument of `scripts/observe.py` |
| `Experiment refused. Check the pinned script, dependencies, planner, inputs and budget.` | `CONTEXTPLAY_PLANNER_EXECUTABLE` is not set in this shell, or `--input` does not fit the scope | Run the `export` line from "Before you begin". In prompt scope, `--input` must look like `Reserve two ... units.` |
| `ValueError: unknown step or field` | The `Edit` names a step or field that is not in `RELEASE` | Use a step and field that exist, such as `Edit("write", "instruction", ...)` |
| `ValueError: wrong selected step` | In prompt scope, the `snapshot` step differs from the edited step | Give the same step name in `snapshot` and in `Edit` |
| `TypeError: workflow must be a synchronous callback` | `workflow` was written as `async def` | Keep `workflow` synchronous and call `asyncio.run(...)` inside it, as the examples do |

More cases are in [Troubleshooting](troubleshooting.md).

## What you learned

- An ADK app is built from agents, a runner, a session and a stream of events. Tools are plain functions, and session state carries a handoff between agents.
- `scripts/observe.py adk` counts agent, model and tool entries in any ADK file without editing it.
- The ADK hook is `Callbacks`. Three model callbacks and two tool callbacks go on each `LlmAgent`, and `observe_events` wraps the runner's event stream.
- Events hold names, kinds and statuses. They hold no prompt text, no tool arguments and no answers.
- `Experiment` compares one edit in prompt scope and workflow scope once your model calls go through `invoke` and the wording lives in `RELEASE`.
- Retrieved passages and tool results are context. In prompt scope they come from the saved input. In workflow scope the retriever and every tool run again in each arm.
- `scripts/replay.py adk` supports both scopes for `adk/standalone/chain.py` and for no other ADK file.

**Limit.** Every model on this page is a deterministic stand-in. The comparisons prove which request each call received and that only the edited field changed. They say nothing about how a real model would answer. The glossary of terms is in [Glossary](glossary.md).

## Next

- [Examples index](examples-index.md)
- [Create a workspace and replay from the command line](cli-workspace.md)
- [Tour the Studio click by click](studio.md)
- [All pages](README.md)

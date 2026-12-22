# CrewAI simple prompt: one agent, one task

**Do** · Beginner · 25 minutes · Python 3.13 through uv · offline

A buyer at the repair shop sends `Gasket kit GX-42 is needed Friday.` and the crew answers `Order note: Gasket kit GX-42 is needed Friday.` The buyer wants the note to start with `Urgent order`. Can you try that wording on the one model call, and see what the crew did, without rewriting the crew?

The app uses synthetic data and a stand-in model. It runs offline on your machine, with no server and no model key.

## What you will do

- Read a one-task crew and see **Order note: Gasket kit GX-42 is needed Friday.**
- Observe it without editing it and see **agent=1, graph=1, model=1, task=1**.
- Add the CrewAI hook, a scoped `Listener` around `kickoff`, and read the events from **graph attempted** to **graph complete**.
- Compare an edit and see the candidate answer **Urgent order: Gasket kit GX-42 is needed Friday.**
- Look inside one event and one comparison report.

## Before you begin

Finish the one-time setup in [CrewAI: Before you begin](example-crewai.md#before-you-begin). You need `.venv-crewai`, the `export` lines in this shell and the `my-app` folder, in the root of your `contextplay-examples` clone.

## The app

The smallest crew has one agent that completes one task with one model call. This example is `crewai/standalone/prompt.py` from the repository. This is the whole file. You do not need to save it. It is already in your clone.

```python
"""Turn a repair request into a purchase note."""

from __future__ import annotations

import logging
import os
from typing import Any

if __name__ == "__main__":
    # CrewAI reads its telemetry opt-out before the application creates a crew.
    os.environ["CREWAI_DISABLE_TELEMETRY"] = "true"
    os.environ["CREWAI_TRACING_ENABLED"] = "false"

from crewai import Agent, BaseLLM, Crew, Process, Task


class OfflineModel(BaseLLM):
    """Answer the task from its actual CrewAI message history."""

    def call(self, messages: str | list[dict[str, Any]], **kwargs: Any) -> str:
        """Return a deterministic answer or request a tool through CrewAI."""
        text = messages if isinstance(messages, str) else "\n".join(
            item["content"] for item in messages if isinstance(item.get("content"), str)
        )
        request = text.partition("Repair request: ")[2].splitlines()
        if not request:
            raise ValueError("The task requires a repair request.")
        return "Final Answer: Order note: " + request[0]


def run() -> str:
    """Run the native CrewAI workflow with its local model."""
    model = OfflineModel(model="offline-repair-model")
    writer = Agent(
        role="Writer", goal="Write concise repair shop purchase notes", backstory="You order spare parts.",
        llm=model, allow_delegation=False, max_iter=4, max_retry_limit=0,
    )
    write = Task(
        name="write", description="Write a purchase note.\nRepair request: {request}",
        expected_output="A one-line purchasing note.", agent=writer,
    )
    crew = Crew(
        agents=[writer], tasks=[write], process=Process.sequential, tracing=False,
        verbose=False, cache=False, memory=False, planning=False, share_crew=False,
    )
    return crew.kickoff(inputs={"request": "Gasket kit GX-42 is needed Friday."}).raw


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    logging.info("%s", run())
```

## Step by step

Read it in the order it runs.

1. The two `os.environ` lines switch off CrewAI telemetry and tracing. CrewAI reads them when it is imported, so they come before `from crewai import ...`.
2. `Agent(...)` creates an agent. An agent in CrewAI is a worker described by a `role`, a `goal` and a `backstory`. CrewAI writes those three texts into the prompt. `llm=model` gives the agent its model.
3. `Task(...)` creates a task. A task is one piece of work: a `description` of what to do, the `expected_output`, and the `agent` that does it.
4. The description contains `{request}`. Names in braces are placeholders that CrewAI fills in from the inputs you pass when the crew starts.
5. `Crew(agents=[...], tasks=[...], process=Process.sequential, ...)` creates a crew. A crew is the group of agents and the list of tasks they work through. `Process.sequential` means the tasks run in the order listed. The remaining flags switch off caching, memory, planning and sharing so that the run is the same every time.
6. `crew.kickoff(inputs={"request": ...})` starts the crew. It fills the placeholders, runs every task, and returns a result object. `.raw` is the final answer as text.
7. `OfflineModel` stands in for a real model. CrewAI calls `call` with the messages it built from the role, the goal, the backstory and the task. The stand-in finds the line after `Repair request:` and answers from it.
8. The answer starts with `Final Answer:`. CrewAI agents work in a loop of thinking and acting, and that prefix is how a model tells CrewAI the loop is finished.

Context is everything a model call receives: here the role texts and the task description with the request filled in. The stand-in answers from that context alone, so the same context always gives the same answer.

## Where ContextPlay comes in

ContextPlay comes in at two levels. The first, observation, needs no change to your file. You run it in [Run it](#run-it). The second adds two things to the app:

- The hook. A [hook](glossary.md#observation-and-the-example-runner) is a small call in your own code that reports events. For CrewAI the hook is `Listener` together with `listen`, both from `contextplay.integrations.crewai`. CrewAI announces what it does on an event bus: a crew started, a task finished, a tool ran. `listen` subscribes to that bus for the length of one `with` block, and the `Listener` turns each announcement into a ContextPlay event.
- The experiment. `Experiment` from `contextplay` runs your app twice, once with the approved context and once with one edit, and returns both answers.

Save this as `my-app/crewai_prompt_cp.py`. It is the app above with ContextPlay added. Every added or changed line ends with `# observe` or `# compare`.

```python
"""The CrewAI prompt example with ContextPlay: observe each call, then compare one edit."""

from __future__ import annotations

import os
from typing import Any

# CrewAI reads its telemetry opt-out before the application creates a crew.
os.environ["CREWAI_DISABLE_TELEMETRY"] = "true"
os.environ["CREWAI_TRACING_ENABLED"] = "false"

from crewai import Agent, BaseLLM, Crew, Process, Task
from crewai.events.types.llm_events import LLMCallType  # observe
from crewai.llms.base_llm import llm_call_context  # observe

from contextplay import Edit, Experiment  # compare
from contextplay.integrations import Observer  # observe
from contextplay.integrations.crewai import Listener, listen  # observe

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
        """Hand the repair request to the experiment and return its answer."""
        text = messages if isinstance(messages, str) else "\n".join(
            item["content"] for item in messages if isinstance(item.get("content"), str)
        )
        request = text.partition("Repair request: ")[2].splitlines()
        if not request:
            raise ValueError("The task requires a repair request.")
        return "Final Answer: " + self.invoke("write", request[0])  # compare


def workflow(entry: str, invoke: Any) -> str:  # compare: was run()
    """Run the native CrewAI workflow. Every answer goes through invoke."""
    model = OfflineModel(model="offline-repair-model", invoke=invoke)
    writer = Agent(
        role="Writer", goal="Write concise repair shop purchase notes", backstory="You order spare parts.",
        llm=model, allow_delegation=False, max_iter=4, max_retry_limit=0,
    )
    write = Task(
        name="write", description="Write a purchase note.\nRepair request: {request}",
        expected_output="A one-line purchasing note.", agent=writer,
    )
    crew = Crew(
        agents=[writer], tasks=[write], process=Process.sequential, tracing=False,
        verbose=False, cache=False, memory=False, planning=False, share_crew=False,
    )
    with OBSERVER.run() as run_id:  # observe: one run ID per arm
        listener = Listener(OBSERVER, run_id, [crew, write, writer, model])  # observe
        with listen(listener):  # observe
            return crew.kickoff(inputs={"request": entry}).raw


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
            name = event["path"][-1:] if event["kind"] in ("tool", "read") else []
            print(" ", event["kind"], event["status"], *name)
```

### The `# observe` lines

The observation hook changes two places. This is the kickoff before:

```python
    return crew.kickoff(inputs={"request": "Gasket kit GX-42 is needed Friday."}).raw
```

And after:

```python
    with OBSERVER.run() as run_id:  # observe: one run ID per arm
        listener = Listener(OBSERVER, run_id, [crew, write, writer, model])  # observe
        with listen(listener):  # observe
            return crew.kickoff(inputs={"request": entry}).raw
```

The model class before had one method, `call`, which did the work. After, the work moves to `reply` and `call` reports the model call around it:

```python
    def call(self, messages: str | list[dict[str, Any]], **kwargs: Any) -> str:
        """Report the model call on CrewAI's event bus around the real work."""
        task, agent = kwargs.get("from_task"), kwargs.get("from_agent")
        with llm_call_context():  # observe
            self._emit_call_started_event(messages, from_task=task, from_agent=agent)  # observe
            answer = self.reply(messages)
            self._emit_call_completed_event(answer, LLMCallType.LLM_CALL, task, agent, messages)  # observe
            return answer
```

Here is what each `# observe` line does.

| Line | What it does |
| --- | --- |
| `EVENTS`, `Sink`, `OBSERVER = Observer(Sink())` | An `Observer` builds events and hands each one to a [sink](glossary.md#observation-and-the-example-runner), the object that receives them. This sink appends to a list in memory. Nothing is sent anywhere |
| `with OBSERVER.run() as run_id:` | Creates one run ID for one execution of the crew |
| `Listener(OBSERVER, run_id, [crew, write, writer, model])` | Creates the hook for this run. The list names the objects that belong to it: the crew, its tasks, its agents and its model. Announcements from any other crew in the same process are ignored |
| `with listen(listener):` | Subscribes to CrewAI's event bus when the block starts and unsubscribes when it ends. Events are recorded only for a kickoff inside the block |
| `with llm_call_context():` and the two `_emit_call_..._event` lines | Announce the start and the end of the model call on CrewAI's event bus |

The last row needs an explanation. The `Listener` can only record what CrewAI announces. CrewAI's own model classes for hosted providers announce every model call. A hand-written `BaseLLM` subclass, like this stand-in, announces nothing unless you add these lines. `_emit_call_started_event` and `_emit_call_completed_event` are the helper methods of `BaseLLM` that CrewAI's provider classes call. With a real provider model you do not write them. [See what the hook records without announcements](#see-what-the-hook-records-without-announcements) shows what happens if you leave them out.

The SDK source, `contextplay/integrations/crewai.py`, maps CrewAI's announcements to events like this:

| CrewAI announces | Event kind | Status |
| --- | --- | --- |
| Crew kickoff started, completed, failed | `graph` | `attempted`, `complete`, `error` |
| Task started, completed, failed | `task` | `attempted`, `complete`, `error` |
| Agent execution started, completed, error | `agent` | `attempted`, `complete`, `error` |
| Model call started, completed, failed | `model` | `attempted`, `unknown`, `error` |
| Tool usage started, finished, error | `tool` | `attempted`, `complete`, `error` |

A finished model call gets the status `unknown`, not `complete`. The hook learns that CrewAI has a reply. It cannot tell from the announcement whether a provider was contacted.

### The `# compare` lines

Here is what each `# compare` line does.

| Line | What it does |
| --- | --- |
| `RELEASE = {"write": {"instruction": "Order note"}}` | The release: the approved context as plain data. It has one entry per model call, called a step. The `write` step has one field, `instruction` |
| `render(step, recipe, inputs)` | Builds the request for one call from the step's fields and the call's input |
| `infer(step, request)` | Sends one request to the model. Here it is the stand-in model. With a real model, this is where your client call goes |
| `invoke: Any = None` on `OfflineModel` | A slot for a function that the experiment supplies |
| `self.invoke("write", request[0])` | The model call. The CrewAI model class no longer answers by itself. It passes the step name and the text CrewAI delivered to `invoke`, which calls `render` and then `infer` |
| `workflow(entry, invoke)` | Runs the real crew from its entry input. It replaces `run()` and passes `invoke` down to the model |
| `Experiment(RELEASE, render, infer, workflow)` | Ties the four pieces together |
| `Edit("write", "instruction", "Urgent order")` | An edit: a change to one field of one step. The release is never modified |

One consequence matters. The wording under test now lives in `RELEASE`, not in the `Task` description. `Experiment` can only change context that it renders, so the text you want to edit must come from the release through `render`. The agent's role texts and the task description stay as they were and are not edited.

`Experiment.run` takes a scope. A scope says how much of the app runs.

| Scope | What runs | Input it needs |
| --- | --- | --- |
| Prompt scope | One step alone: `render` then `infer`. No crew starts | A saved input: the input that step received, given as `snapshot` |
| Workflow scope | The whole crew through `workflow`, with the edit applied to one step | The entry: the input the crew starts from |

With `compare=True` each scope runs twice. Each run is called an arm. The baseline arm uses the release as approved. The candidate arm uses the release with the edit applied.

## Run it

Run the app unchanged first.

```sh
.venv-crewai/bin/python crewai/standalone/prompt.py
```

```text
Order note: Gasket kit GX-42 is needed Friday.
```

What this shows. The crew ran one task with one model call. The stand-in put `Order note:` in front of the request text. Nothing left your machine.

### Observe the app without editing it

Observation records metadata about calls: which calls ran and how often. It never records prompt text, tool arguments, tool results or answers. The script `scripts/observe.py` runs your file unchanged and counts the calls for you.

```sh
.venv-crewai/bin/python scripts/observe.py crewai crewai/standalone/prompt.py
```

```text
Order note: Gasket kit GX-42 is needed Friday.
ContextPlay crewai · complete · agent=1, graph=1, model=1, task=1 · dropped=0 · run <run id>
```

What this shows. The first line is the app's own answer, unchanged. The second line is the observation summary.

| Part of the summary | Meaning |
| --- | --- |
| `crewai` | The framework the profile is for |
| `complete` | The script ran to the end without an error |
| `graph=1` | One crew started. ContextPlay calls a whole workflow a graph |
| `task=1` | One task started |
| `agent=1` | One agent started work on a task |
| `model=1` | One model call started |
| `dropped=0` | No event was thrown away. The script keeps at most 128 events per run |
| `run <run id>` | An identifier for this run. It is different every time |

The first argument, `crewai`, selects a profile. A profile is a reviewed list of places to watch. The `crewai` profile in `scripts/observe.yaml` names these functions inside CrewAI 1.15.52:

| Function in CrewAI | Counted as |
| --- | --- |
| `Crew.kickoff` | `graph` |
| `Task.execute_sync`, `Task.execute_async` | `task` |
| `Agent.execute_task` | `agent` |
| `get_llm_response`, `aget_llm_response` | `model` |
| `CrewStructuredTool.invoke`, `CrewStructuredTool.ainvoke` | `tool` |

The script counts each time one of these functions is entered. It never reads their arguments or results. It refuses to run if the installed `crewai` version differs from the profile.

**Limit.** Observation alone never enables replay. Counting calls tells you what ran. To run a call again with a change, you need approved inputs, which the `# compare` lines in [Where ContextPlay comes in](#where-contextplay-comes-in) add.

## Try one edit

The edit changes the `instruction` of the `write` step from `Order note` to `Urgent order`. The file runs it in prompt scope and then in workflow scope, each with a baseline arm beside a candidate arm.

```sh
.venv-crewai/bin/python my-app/crewai_prompt_cp.py
```

```text
after prompt scope: events 0
after workflow scope: events 16
prompt   baseline  ['write'] -> Order note: Gasket kit GX-42 is needed Friday.
prompt   candidate ['write'] -> Urgent order: Gasket kit GX-42 is needed Friday.
workflow baseline  ['write'] -> Order note: Gasket kit GX-42 is needed Friday.
workflow candidate ['write'] -> Urgent order: Gasket kit GX-42 is needed Friday.
events in the workflow baseline arm:
  graph attempted
  task attempted
  agent attempted
  model attempted
  model unknown
  agent complete
  task complete
  graph complete
```

What this shows. Read the output in three parts.

The first two lines count events. Prompt scope produced 0 events, because no crew started: the experiment called `render` and `infer` directly. Workflow scope produced 16 events: 8 for each arm.

The next four lines are the comparison.

| Line | Meaning |
| --- | --- |
| `prompt   baseline  ['write']` | Prompt scope, approved wording. One step ran, `write`. The answer starts with `Order note` |
| `prompt   candidate ['write']` | Prompt scope, edited wording. The answer starts with `Urgent order` |
| `workflow baseline  ['write']` | The real crew ran with the approved wording |
| `workflow candidate ['write']` | The real crew ran with the edit |

The last eight lines are the events of one arm, in order. They nest like the crew itself.

| Event | Meaning |
| --- | --- |
| `graph attempted` | `kickoff` started the crew |
| `task attempted` | The task `write` started |
| `agent attempted` | The agent began work on the task |
| `model attempted` | The model call started |
| `model unknown` | CrewAI has a model reply |
| `agent complete` | The agent finished |
| `task complete` | The task finished |
| `graph complete` | The crew finished |

Compare this with the observation summary in [Run it](#run-it). The script counted one entry each for graph, task, agent and model. The hook records a start and an end for each, so the same run gives eight events.

### Look inside one event

An event is a small dictionary. Print the first model event of a run to see its fields. This command imports your file and runs the workflow once with a fixed answer.

```sh
.venv-crewai/bin/python -P -c "
import sys, json; sys.path.insert(0, 'my-app')
import crewai_prompt_cp as app
app.workflow('Gasket kit GX-42 is needed Friday.', lambda step, text: 'Order note: ' + text)
print(json.dumps([event for event in app.EVENTS if event['kind'] == 'model'][0], indent=2))"
```

```text
{
  "format": 1,
  "run_id": "<run id>",
  "invocation_id": "<id>",
  "attempt": 0,
  "framework": "crewai",
  "kind": "model",
  "boundary": "framework_hook",
  "fidelity": "metadata",
  "path": [
    "graph",
    "<id>",
    "model"
  ],
  "status": "attempted",
  "messages_digest": "cd81598ae4fd30be4764a1b1644fe82ddbc3216fe10c1be31b6ac5645f3161c9",
  "parent_id": "<id>",
  "task_id": "<id>",
  "source": "<id>",
  "requested_model": "offline-repair-model",
  "native_event_id": "<id>"
}
```

What this shows. The identifiers change on every run and are shown as `<run id>` and `<id>`. Two lines are left out because they vary: the event's own `id`, and `duration_ms`, the milliseconds between creating the observation and recording it.

| Field | Meaning |
| --- | --- |
| `run_id` | The run this event belongs to |
| `invocation_id` | The identifier of this one model call. The `attempted` and `unknown` events of one call share it |
| `framework`, `kind`, `status` | `crewai`, the kind of call, and how far it got |
| `boundary` | `framework_hook`: the event came from the framework's own announcement |
| `fidelity` | `metadata`: the event holds no prompt text and no answer |
| `path` | Where the call sits: inside the graph, inside the task with this identifier |
| `messages_digest` | A digest of the messages the model received. A [digest](glossary.md#core-ideas) is a fixed-length fingerprint of data. It lets you tell whether two calls got the same messages without storing them |
| `parent_id`, `task_id`, `source` | Identifiers that link the call to the observation above it, to its task and to the object that announced it |
| `requested_model` | The model name the call asked for |

The request text, `Gasket kit GX-42 is needed Friday.`, appears nowhere in the event.

### See what the hook records without announcements

Now see what the hook records when the model class announces nothing. This command replaces `call` with a version that only does the work.

```sh
.venv-crewai/bin/python -P -c "
import sys; sys.path.insert(0, 'my-app')
import crewai_prompt_cp as app
app.OfflineModel.call = lambda self, messages, **kwargs: self.reply(messages)
app.workflow('Gasket kit GX-42 is needed Friday.', lambda step, text: 'Order note: ' + text)
print(', '.join(event['kind'] for event in app.EVENTS))"
```

```text
graph, task, agent, agent, task, graph
```

What this shows. Six events and no `model` event. The model call still happened, and the observation script in [Run it](#run-it) still counts it, because the script watches a function inside CrewAI. The `Listener` depends on announcements. If your model events are missing, the model class is not announcing its calls.

### Read the full report

Last, print the full report of a prompt-scope comparison.

```sh
.venv-crewai/bin/python -P -c "
import sys, json; sys.path.insert(0, 'my-app')
import crewai_prompt_cp as app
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
| `revision` | A digest of the context this arm used. The two arms differ because the instruction differs |
| `calls` | Every model call the arm made, with its step, its inputs, the rendered request and the response |
| `calls[].release` | The same digest as `revision`, stored with each call |
| `result` | The arm's final answer |
| `visited` | Whether the step named in the edit ran in this arm. `true` in both arms here, because `write` ran in both |

Unlike events, the report holds full text. It stays in your process unless you write it somewhere.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| The hook records `graph`, `task` and `agent` events but no `model` events | The model class does not announce its calls on CrewAI's event bus | Keep the `with llm_call_context():` and `_emit_call_..._event` lines from [Where ContextPlay comes in](#where-contextplay-comes-in) |
| `ValueError: unknown step or field` | The `Edit` names a step or field that is not in `RELEASE` | Use a step and field that exist, such as `Edit("write", "instruction", ...)` |
| `ValueError: wrong selected step` | In prompt scope, the `snapshot` step differs from the edited step | Give the same step name in `snapshot` and in `Edit` |

Install and import errors are in [CrewAI: If something went wrong](example-crewai.md#if-something-went-wrong).

## What you learned

- A CrewAI app is built from an agent, a task and a crew, started with `kickoff`.
- `scripts/observe.py crewai` counts crew, task, agent and model entries without editing your file.
- The CrewAI hook is a `Listener` inside `with listen(listener):` around `kickoff`. It records only what CrewAI announces, so a hand-written model class must announce its calls.
- Events hold names, kinds, statuses and digests. They hold no prompt text and no answers. The comparison report holds full text and stays in your process.
- `Experiment` compares one edit in prompt scope (one step, no crew) and workflow scope (the whole crew) once the model call goes through `invoke` and the wording lives in `RELEASE`.

**Limit.** The model is a deterministic stand-in. The comparison proves which request each arm sent and that only the edited field changed. It says nothing about how a real model would answer.

## Next

- Previous: [CrewAI: five examples](example-crewai.md)
- Next: [Retrieval: answer from passages found in a handbook](example-crewai-rag.md)
- Back to [CrewAI: five examples](example-crewai.md)

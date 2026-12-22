# CrewAI: five examples from one task to a crew with tools

**Beginner to intermediate** · 90 minutes · Python 3.13, uv · offline

A repair shop orders spare parts with small CrewAI apps. The first one turns a request into `Order note: Gasket kit GX-42 is needed Friday.` The buyer now wants the note to start with `Urgent order`. How do you see what each task, agent, model call and tool did, and try new wording on one call, without rewriting the crew?

CrewAI is a Python framework in which agents with roles carry out tasks together as a crew. This page teaches it from zero through five apps of growing size. Each app gets the same treatment: read the code, run it, observe it, add the ContextPlay hook, then compare one edit.

## What you will do

- Run a one-task crew and see **Order note: Gasket kit GX-42 is needed Friday.**
- Observe it without editing it and see **agent=1, graph=1, model=1, task=1**.
- Add the CrewAI hook, a scoped `Listener` around `kickoff`, and read the events from **graph attempted** to **graph complete**.
- Compare an edit and see the candidate answer **Urgent order: Gasket kit GX-42 is needed Friday.**
- Do the same for retrieval, one tool, two tools and a two-agent crew, ending with **Approved order: Shelf count: 7 GX-42 kits. Unit price: 18.50 per GX-42 kit. Budget left: 400.00 this month.**
- Learn what a workflow comparison does with tools: **tool runs 6** for three tools and two arms.

## Before you begin

Finish [Set up](setup.md) first. You need `git`, `uv` and Python 3.13, and you work in the root of your `contextplay-examples` clone.

Create the CrewAI environment. CrewAI gets its own environment so that its pinned packages stay apart from the other frameworks. The requirements file pins `crewai==1.15.52`. The last line prints the two versions so you can check the install.

```sh
uv venv --python 3.13 .venv-crewai
uv pip install --python .venv-crewai/bin/python -r crewai/standalone/requirements.txt contextplay==0.1.0
.venv-crewai/bin/python -P -c "from importlib.metadata import version; print(version('crewai'), version('contextplay'))"
```

```text
1.15.52 0.1.0
```

![Terminal showing this command and its output](screenshots/term-8d0ba3def400.png)

The two `uv` commands print install progress above that line. The package metadata of `crewai` 1.15.52 declares Python `<3.14,>=3.10`, and `contextplay` 0.1.0 declares 3.11 or newer. The observation script in step 1.3 needs CPython 3.12 or newer. Use Python 3.13, which satisfies all three.

Switch off CrewAI telemetry and tracing for this shell, point the shell at the planner, and make a folder for your own files. The planner is a small program that checks a replay against its budget before anything runs. A budget is the largest number of model calls a comparison may make. Only section 6 needs the planner, and you installed it in [Set up](setup.md).

```sh
export CREWAI_DISABLE_TELEMETRY=true
export CREWAI_TRACING_ENABLED=false
export OTEL_SDK_DISABLED=true
export CONTEXTPLAY_PLANNER_EXECUTABLE="$HOME/.contextplay-plan/bin/contextplay-plan"
mkdir -p my-app
ls -d my-app
```

```text
my-app
```

![Terminal showing this command and its output](screenshots/term-d549fd56327e.png)

You save your own files in `my-app`. Keep them in that folder. The clone has its own folder named `crewai/`, and a script saved beside it would import that folder instead of the installed CrewAI package. For the same reason, the short `python -c` commands on this page use `-P`, which keeps the current directory off Python's import path.

Some lines appear in your terminal that this page leaves out of the output blocks. They are expected.

| Line starts with | Why it appears |
| --- | --- |
| `Using an approximate input token count` | The offline model reports no token counts, and CrewAI estimates them once per model call |
| `HTTP Request: POST https://fixture.invalid` | Step 6.4 only. The lesson's model answers from a mock transport inside the process. Nothing leaves your machine |
| `OpenAI API usage` and `OpenAI: Successfully validated tool` | Step 6.4 only. Log lines from CrewAI's model adapter in the same lesson files |

## 1. Simple prompt: one agent, one task

The smallest crew has one agent that completes one task with one model call. This example is `crewai/standalone/prompt.py` from the repository.

### 1.1 Read the app

This is the whole file. You do not need to save it. It is already in your clone.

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

### 1.2 Run the app unchanged

```sh
.venv-crewai/bin/python crewai/standalone/prompt.py
```

```text
Order note: Gasket kit GX-42 is needed Friday.
```

![Terminal showing this command and its output](screenshots/term-7ea55046d3ce.png)

What this shows. The crew ran one task with one model call. The stand-in put `Order note:` in front of the request text. Nothing left your machine.

### 1.3 Observe the app without editing it

Observation records metadata about calls: which calls ran and how often. It never records prompt text, tool arguments, tool results or answers. The script `scripts/observe.py` runs your file unchanged and counts the calls for you.

```sh
.venv-crewai/bin/python scripts/observe.py crewai crewai/standalone/prompt.py
```

```text
Order note: Gasket kit GX-42 is needed Friday.
ContextPlay crewai · complete · agent=1, graph=1, model=1, task=1 · dropped=0 · run <run id>
```

![Terminal showing this command and its output](screenshots/term-df4f816c47ee.png)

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

**Limit.** Observation alone never enables replay. Counting calls tells you what ran. To run a call again with a change, you need approved inputs, which the next step adds.

### 1.4 Add the hook and the experiment

Now you integrate ContextPlay into the code. Two things are added to the app:

- The hook. For CrewAI the hook is `Listener` together with `listen`, both from `contextplay.integrations.crewai`. CrewAI announces what it does on an event bus: a crew started, a task finished, a tool ran. `listen` subscribes to that bus for the length of one `with` block, and the `Listener` turns each announcement into a ContextPlay event.
- The experiment. `Experiment` from `contextplay` runs your app twice, once with the approved context and once with one edit, and returns both answers.

Save this as `my-app/crewai_prompt_cp.py`. It is the file from step 1.1 with ContextPlay added. Every added or changed line ends with `# observe` or `# compare`.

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
| `EVENTS`, `Sink`, `OBSERVER = Observer(Sink())` | An `Observer` builds events and hands each one to a sink. This sink appends to a list in memory. Nothing is sent anywhere |
| `with OBSERVER.run() as run_id:` | Creates one run ID for one execution of the crew |
| `Listener(OBSERVER, run_id, [crew, write, writer, model])` | Creates the hook for this run. The list names the objects that belong to it: the crew, its tasks, its agents and its model. Announcements from any other crew in the same process are ignored |
| `with listen(listener):` | Subscribes to CrewAI's event bus when the block starts and unsubscribes when it ends. Events are recorded only for a kickoff inside the block |
| `with llm_call_context():` and the two `_emit_call_..._event` lines | Announce the start and the end of the model call on CrewAI's event bus |

The last row needs an explanation. The `Listener` can only record what CrewAI announces. CrewAI's own model classes for hosted providers announce every model call. A hand-written `BaseLLM` subclass, like this stand-in, announces nothing unless you add these lines. `_emit_call_started_event` and `_emit_call_completed_event` are the helper methods of `BaseLLM` that CrewAI's provider classes call. With a real provider model you do not write them. Step 1.6 shows what the hook records without them.

The SDK source, `contextplay/integrations/crewai.py`, maps CrewAI's announcements to events like this:

| CrewAI announces | Event kind | Status |
| --- | --- | --- |
| Crew kickoff started, completed, failed | `graph` | `attempted`, `complete`, `error` |
| Task started, completed, failed | `task` | `attempted`, `complete`, `error` |
| Agent execution started, completed, error | `agent` | `attempted`, `complete`, `error` |
| Model call started, completed, failed | `model` | `attempted`, `unknown`, `error` |
| Tool usage started, finished, error | `tool` | `attempted`, `complete`, `error` |

A finished model call gets the status `unknown`, not `complete`. The hook learns that CrewAI has a reply. It cannot tell from the announcement whether a provider was contacted.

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

### 1.5 Run the comparison and read the events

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

![Terminal showing this command and its output](screenshots/term-eb89348f6ec2.png)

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

Compare this with step 1.3. The script counted one entry each for graph, task, agent and model. The hook records a start and an end for each, so the same run gives eight events.

### 1.6 Look inside one event and one report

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

![Terminal showing this command and its output](screenshots/term-bc73f3649a5e.png)

What this shows. The identifiers change on every run and are shown as `<run id>` and `<id>`. Two lines are left out because they vary: the event's own `id`, and `duration_ms`, the milliseconds between creating the observation and recording it.

| Field | Meaning |
| --- | --- |
| `run_id` | The run this event belongs to |
| `invocation_id` | The identifier of this one model call. The `attempted` and `unknown` events of one call share it |
| `framework`, `kind`, `status` | `crewai`, the kind of call, and how far it got |
| `boundary` | `framework_hook`: the event came from the framework's own announcement |
| `fidelity` | `metadata`: the event holds no prompt text and no answer |
| `path` | Where the call sits: inside the graph, inside the task with this identifier |
| `messages_digest` | A digest of the messages the model received. A digest is a fixed-length fingerprint of data. It lets you tell whether two calls got the same messages without storing them |
| `parent_id`, `task_id`, `source` | Identifiers that link the call to the observation above it, to its task and to the object that announced it |
| `requested_model` | The model name the call asked for |

The request text, `Gasket kit GX-42 is needed Friday.`, appears nowhere in the event.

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

![Terminal showing this command and its output](screenshots/term-9be8994c0051.png)

What this shows. Six events and no `model` event. The model call still happened, and the script in step 1.3 still counts it, because the script watches a function inside CrewAI. The `Listener` depends on announcements. If your model events are missing, the model class is not announcing its calls.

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

![Terminal showing this command and its output](screenshots/term-ff05707f1356.png)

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

## 2. Retrieval: answer from passages found in a handbook

Retrieval-augmented generation, or RAG, means the app first looks up relevant text and then gives that text to the model as context. This example uses a three-entry handbook held in a dictionary and a keyword retriever. There is no vector database, no embedding model and no network.

### 2.1 Read the retrieval app

Save this as `my-app/crewai_rag.py`.

```python
"""Answer a warranty question from passages retrieved out of a small handbook."""

from __future__ import annotations

import logging
import os
from typing import Any

if __name__ == "__main__":
    # CrewAI reads its telemetry opt-out before the application creates a crew.
    os.environ["CREWAI_DISABLE_TELEMETRY"] = "true"
    os.environ["CREWAI_TRACING_ENABLED"] = "false"

from crewai import Agent, BaseLLM, Crew, Process, Task

HANDBOOK = {
    "warranty-seals": "Pump seals carry a 12 month warranty.",
    "warranty-labor": "Labor is covered for 90 days after a repair.",
    "counter-hours": "The parts counter opens at 08:00 on weekdays.",
}


def retrieve(question: str, limit: int = 2) -> str:
    """Rank handbook entries by shared words and return the best ones as text."""
    words = {word.strip("?.,").lower() for word in question.split()}
    scored = []
    for name, text in HANDBOOK.items():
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


class OfflineModel(BaseLLM):
    """Answer the task from its actual CrewAI message history."""

    def call(self, messages: str | list[dict[str, Any]], **kwargs: Any) -> str:
        """Read the instruction and passages CrewAI sends and return one answer."""
        text = messages if isinstance(messages, str) else "\n".join(
            item["content"] for item in messages if isinstance(item.get("content"), str)
        )
        instruction = text.partition("Instruction: ")[2].splitlines()
        passages = text.partition("Passages:\n")[2].partition("\nEnd of passages.")[0]
        if not instruction or not passages:
            raise ValueError("The task requires an instruction and passages.")
        return "Final Answer: " + answer(instruction[0], passages)


def run(question: str = "How long is the warranty on pump seals?") -> str:
    """Retrieve first, then run the native CrewAI workflow with its local model."""
    model = OfflineModel(model="offline-repair-model")
    advisor = Agent(
        role="Advisor", goal="Answer repair shop questions from the handbook", backstory="You staff the counter.",
        llm=model, allow_delegation=False, max_iter=4, max_retry_limit=0,
    )
    reply = Task(
        name="reply",
        description=("Instruction: Answer from the passages.\nQuestion: {question}\n"
                     "Passages:\n{passages}\nEnd of passages."),
        expected_output="A one-line answer.", agent=advisor,
    )
    crew = Crew(
        agents=[advisor], tasks=[reply], process=Process.sequential, tracing=False,
        verbose=False, cache=False, memory=False, planning=False, share_crew=False,
    )
    return crew.kickoff(inputs={"question": question, "passages": retrieve(question)}).raw


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    logging.info("%s", retrieve("How long is the warranty on pump seals?"))
    logging.info("%s", run())
```

1. `HANDBOOK` holds three synthetic passages, each under a short name.
2. `retrieve(question)` splits the question into lowercase words. It scores each passage by how many of those words it shares, and returns the two best as lines of the form `[name] text`.
3. The task description has two placeholders, `{question}` and `{passages}`, and a first line that starts with `Instruction:`.
4. `run` calls `retrieve` and passes the result to `crew.kickoff(inputs={"question": ..., "passages": ...})`. CrewAI fills both placeholders. This is how the retrieved text reaches the model: as part of the task description.
5. `OfflineModel.call` reads the messages CrewAI built. It takes the line after `Instruction:` and the text between `Passages:` and `End of passages.`
6. `answer(instruction, passages)` is the stand-in for the model's reasoning. It answers with the first passage. If the instruction says to name the source, it adds the passage name.

### 2.2 Run the retrieval app

```sh
.venv-crewai/bin/python my-app/crewai_rag.py
```

```text
[warranty-seals] Pump seals carry a 12 month warranty.
[counter-hours] The parts counter opens at 08:00 on weekdays.
Pump seals carry a 12 month warranty.
```

![Terminal showing this command and its output](screenshots/term-a0d1d4d1d26d.png)

What this shows. The first two lines are what the retriever found, best match first. The seals passage shares the words `warranty`, `pump` and `seals` with the question. The second passage shares only `the` and `on`, which shows how crude a keyword retriever is. The last line is the crew's answer, taken from the first passage. The retrieved text is context: the model received it inside the task and answered from it.

### 2.3 Observe the retrieval app

```sh
.venv-crewai/bin/python scripts/observe.py crewai my-app/crewai_rag.py
```

```text
ContextPlay crewai · complete · agent=1, graph=1, model=1, task=1 · dropped=0 · run <run id>
```

![Terminal showing this command and its output](screenshots/term-23498e188bb0.png)

What this shows. One crew, one task, one agent and one model call, the same as example 1. The retriever is a plain Python function, and the `crewai` profile watches only functions inside CrewAI. The script cannot see the lookup. The hook in the next step can.

### 2.4 Add ContextPlay to the retrieval app

Save this as `my-app/crewai_rag_cp.py`.

```python
"""The CrewAI retrieval example with ContextPlay: observe each call, then compare one edit."""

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

HANDBOOK = {
    "warranty-seals": "Pump seals carry a 12 month warranty.",
    "warranty-labor": "Labor is covered for 90 days after a repair.",
    "counter-hours": "The parts counter opens at 08:00 on weekdays.",
}
# compare: the approved context, one entry per model call ("step").
RELEASE = {"reply": {"instruction": "Answer from the passages."}}
EVENTS: list[dict[str, Any]] = []  # observe: every event lands here


class Sink:  # observe
    """Keep events in a list in this process."""

    def offer(self, event: dict[str, Any]) -> bool:
        EVENTS.append(event)
        return True


OBSERVER = Observer(Sink())  # observe


def retrieve(question: str, limit: int = 2) -> str:
    """Rank handbook entries by shared words and return the best ones as text."""
    words = {word.strip("?.,").lower() for word in question.split()}
    scored = []
    for name, text in HANDBOOK.items():
        overlap = words & {word.strip("?.,").lower() for word in text.split()}
        if overlap:
            scored.append((-len(overlap), name, text))
    with OBSERVER.observed("crewai", "read", "retrieve"):  # observe: one read event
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
        """Read the question and passages CrewAI sends and return one answer."""
        text = messages if isinstance(messages, str) else "\n".join(
            item["content"] for item in messages if isinstance(item.get("content"), str)
        )
        question = text.partition("Question: ")[2].splitlines()
        passages = text.partition("Passages:\n")[2].partition("\nEnd of passages.")[0]
        if not question or not passages:
            raise ValueError("The task requires a question and passages.")
        inputs = {"question": question[0], "passages": passages}
        return "Final Answer: " + self.invoke("reply", inputs)  # compare


def workflow(question: str, invoke: Any) -> str:  # compare: was run()
    """Run the native CrewAI workflow. Every answer goes through invoke."""
    model = OfflineModel(model="offline-repair-model", invoke=invoke)
    advisor = Agent(
        role="Advisor", goal="Answer repair shop questions from the handbook", backstory="You staff the counter.",
        llm=model, allow_delegation=False, max_iter=4, max_retry_limit=0,
    )
    reply = Task(
        name="reply",
        description="Question: {question}\nPassages:\n{passages}\nEnd of passages.",
        expected_output="A one-line answer.", agent=advisor,
    )
    crew = Crew(
        agents=[advisor], tasks=[reply], process=Process.sequential, tracing=False,
        verbose=False, cache=False, memory=False, planning=False, share_crew=False,
    )
    with OBSERVER.run() as run_id:  # observe: one run ID per arm
        listener = Listener(OBSERVER, run_id, [crew, reply, advisor, model])  # observe
        with listen(listener):  # observe
            inputs = {"question": question, "passages": retrieve(question)}
            return crew.kickoff(inputs=inputs).raw


if __name__ == "__main__":
    experiment = Experiment(RELEASE, render, infer, workflow)
    edit = Edit("reply", "instruction", "Answer from the passages and name the source.")
    saved = {
        "question": "How long is the warranty on pump seals?",
        "passages": "[warranty-seals] Pump seals carry a 12 month warranty.",
    }
    prompt = experiment.run("prompt", edit, snapshot={"step": "reply", "inputs": saved}, compare=True)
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
            name = event["path"][-1:] if event["kind"] in ("tool", "read") else []
            print(" ", event["kind"], event["status"], *name)
```

The `Listener`, `listen`, the run ID and the model announcements are the same as in example 1. Three things are new.

| Line | What it does |
| --- | --- |
| `with OBSERVER.observed("crewai", "read", "retrieve"):` | Records one event of kind `read` named `retrieve` around the lookup. `observed` sets the status to `complete` when the block ends without an error |
| `inputs = {"question": ..., "passages": ...}` then `self.invoke("reply", inputs)` | The step's input is now two values: the question and the passages CrewAI delivered |
| `render` returning `instruction`, `passages` and `question` | The request the model receives. The retrieved passages are a named part of it |

The task description loses its `Instruction:` line. The sentence that tells the model how to use the passages moved into `RELEASE`, where an edit can reach it. The `{passages}` placeholder stays in the task, so CrewAI still delivers the retrieved text.

The call to `retrieve` moved inside the `with OBSERVER.run()` block, so the `read` event carries the same run ID as the crew's events.

### 2.5 Compare an edit to how the passages are used

The edit changes the instruction from `Answer from the passages.` to `Answer from the passages and name the source.` The retrieved text stays the same. Only how the model is told to use it changes.

```sh
.venv-crewai/bin/python my-app/crewai_rag_cp.py
```

```text
after prompt scope: events 0
after workflow scope: events 18
prompt   baseline  ['reply'] -> Pump seals carry a 12 month warranty.
prompt   candidate ['reply'] -> Pump seals carry a 12 month warranty. Source: warranty-seals.
workflow baseline  ['reply'] -> Pump seals carry a 12 month warranty.
workflow candidate ['reply'] -> Pump seals carry a 12 month warranty. Source: warranty-seals.
candidate request: {'instruction': 'Answer from the passages and name the source.', 'passages': '[warranty-seals] Pump seals carry a 12 month warranty.\n[counter-hours] The parts counter opens at 08:00 on weekdays.', 'question': 'How long is the warranty on pump seals?'}
events in the workflow baseline arm:
  read complete retrieve
  graph attempted
  task attempted
  agent attempted
  model attempted
  model unknown
  agent complete
  task complete
  graph complete
```

![Terminal showing this command and its output](screenshots/term-b213bc3eb0a2.png)

What this shows.

- In prompt scope, the saved input holds one passage. The retriever did not run and no crew started, so there are 0 events. The candidate adds `Source: warranty-seals.`
- In workflow scope, each arm ran the retriever and the real crew. Both arms retrieved the same two passages and differ only in the instruction.
- The `candidate request` line is the exact request the model received in the candidate arm. It has the edited instruction, both retrieved passages and the question. This is the proof that the retrieved text is context for the call.
- `read complete retrieve` is the lookup. It comes first because the app retrieves before `kickoff`. Then come the eight events you know from example 1.

Workflow scope produced 18 events: 9 for each arm. The retriever ran once per arm.

**Limit.** The stand-in model reacts to the words `name the source`. A real model decides for itself how to follow an instruction, so the comparison shows you what changed in the request and the answer, not whether the new answer is better.

## 3. Single agent with a single tool

A tool is a function the model can ask the app to run. This example is `crewai/standalone/tools.py` from the repository.

### 3.1 Read the tool app

This file is already in your clone.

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

1. `@tool("lookup_supplier")` turns an ordinary function into a CrewAI tool with that name. CrewAI describes the tool to the model using the name, the argument types and the docstring.
2. `tools=[lookup_supplier]` on the `Task` makes the tool available for that task.
3. The model does not run the tool. It replies with three lines of text: a `Thought:`, an `Action:` with the tool name, and an `Action Input:` with the arguments as JSON. That reply means: please run this tool with these arguments.
4. CrewAI runs the function, appends the result to the conversation on a line that starts with `Observation:`, and calls the model again.
5. `OfflineModel.call` handles both turns. It first looks for an `Observation:` line with the stock sentence. If it finds one, it gives the final answer. If not, it asks for the lookup.

So one task leads to two model calls with one tool run between them.

### 3.2 Run the tool app

```sh
.venv-crewai/bin/python crewai/standalone/tools.py
```

```text
Stock note: Cedar Parts has 7 GX-42 kits and ships Thursday.
```

![Terminal showing this command and its output](screenshots/term-189e0cd2bf9f.png)

What this shows. The sentence after `Stock note:` is the tool's result. The model never knew it. CrewAI ran the lookup and gave the result back to the model as context for the second call.

### 3.3 Observe the tool app

```sh
.venv-crewai/bin/python scripts/observe.py crewai crewai/standalone/tools.py
```

```text
ContextPlay crewai · complete · agent=1, graph=1, model=2, task=1, tool=1 · dropped=0 · run <run id>
```

![Terminal showing this command and its output](screenshots/term-f5e2c6e7d2a7.png)

What this shows. `model=2` is the two model turns: one to ask for the tool, one to answer. `tool=1` is the single run of `lookup_supplier`. The script counted the tool run without recording the part number or the stock sentence.

### 3.4 Add ContextPlay to the tool app

Save this as `my-app/crewai_tool_cp.py`.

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

### 3.5 Compare an edit and count the tool runs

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

![Terminal showing this command and its output](screenshots/term-fd9188811223.png)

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

## 4. Single agent with multiple tools

Here one agent has two tools and chains them: it checks stock, then price, then writes a quote from both results.

### 4.1 Read the two-tool app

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

1. `check_stock` and `check_price` are two tools made with `@tool`. Each returns one sentence.
2. `tools=[check_stock, check_price]` on the task makes both available. The model picks one by writing its name after `Action:`.
3. `action(name, sku)` builds the three lines of text that ask CrewAI to run a tool.
4. `OfflineModel.call` decides the next move from the `Observation:` lines so far. If no stock observation exists it asks for `check_stock`. If no price observation exists it asks for `check_price`. When both exist it gives the final answer.
5. CrewAI repeats the loop from example 3 until the model writes `Final Answer:`. The order is model, tool, model, tool, model.
6. `max_iter=6` on the agent is the largest number of loop rounds CrewAI allows. Three model turns fit inside it.

### 4.2 Run the two-tool app

```sh
.venv-crewai/bin/python my-app/crewai_multitool.py
```

```text
Quote: Shelf count: 7 GX-42 kits. Unit price: 18.50 per GX-42 kit.
```

![Terminal showing this command and its output](screenshots/term-bff979598303.png)

What this shows. The quote joins the two tool results in the order the agent requested them.

### 4.3 Observe the two-tool app

```sh
.venv-crewai/bin/python scripts/observe.py crewai my-app/crewai_multitool.py
```

```text
ContextPlay crewai · complete · agent=1, graph=1, model=3, task=1, tool=2 · dropped=0 · run <run id>
```

![Terminal showing this command and its output](screenshots/term-473a493f5572.png)

What this shows. Three model turns and two tool runs, from one agent on one task. The script works on your own file as well as on the repository's files, because it watches CrewAI and not your code.

### 4.4 Add ContextPlay to the two-tool app

Save this as `my-app/crewai_multitool_cp.py`.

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

### 4.5 Compare an edit across two tools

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

![Terminal showing this command and its output](screenshots/term-8bfc54b90383.png)

What this shows.

- Prompt scope: 0 events and 0 tool runs. The saved input already holds both observations.
- Workflow scope: 32 events and 4 tool runs. Two tools ran in each of two arms.
- The events show the chain. `check_stock` runs between the first and second model turns, and `check_price` between the second and third. The tool name in each `tool` event tells you which tool the agent picked.

Sixteen events per arm break down as six for the start and end of the crew, task and agent, six for three model turns, and four for two tool runs.

## 5. Multiple agents with multiple tools

The last app is a crew of two. A researcher uses two tools and hands its findings to a writer, which uses a third tool of its own.

### 5.1 Read the team app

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

1. There are two `Agent` objects, a researcher and a writer, and two `Task` objects, one for each.
2. The `research` task has `tools=[check_stock, check_price]`. The `write` task has `tools=[check_budget]`. In this crew each task offers only its own tools to its agent.
3. `context=[research]` on the `write` task tells CrewAI to put the output of the `research` task into the writer's prompt. Passing one agent's output to the next is called a handoff. Here task context carries the handoff.
4. `Process.sequential` runs `research` first and `write` second.
5. One `OfflineModel` serves both agents. It tells the tasks apart by the markers `[Research]` and `[Write]` in the task descriptions.
6. As researcher it chains the two lookups and reports both sentences. As writer it finds the researcher's line that starts with `Shelf count:`, asks for the budget, and writes the brief.
7. `action(name, **arguments)` accepts any arguments, because `check_budget` takes a month and the other tools take a part number.

### 5.2 Run the team app

```sh
.venv-crewai/bin/python my-app/crewai_team.py
```

```text
Buyer brief: Shelf count: 7 GX-42 kits. Unit price: 18.50 per GX-42 kit. Budget left: 400.00 this month.
```

![Terminal showing this command and its output](screenshots/term-9cbaee4b2a4f.png)

What this shows. The brief contains three facts from three tools. The first two crossed from the researcher to the writer through task context.

### 5.3 Observe the team app

```sh
.venv-crewai/bin/python scripts/observe.py crewai my-app/crewai_team.py
```

```text
ContextPlay crewai · complete · agent=2, graph=1, model=5, task=2, tool=3 · dropped=0 · run <run id>
```

![Terminal showing this command and its output](screenshots/term-30110f588b3f.png)

What this shows. `graph=1` is the crew. `task=2` and `agent=2` are the two tasks and the agent that worked on each. `model=5` is three researcher turns and two writer turns. `tool=3` is one run of each tool.

### 5.4 Add ContextPlay to the team app

Save this as `my-app/crewai_team_cp.py`.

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

### 5.5 Compare an edit to the writer inside the crew

The edit changes the writer's instruction from `Buyer brief` to `Approved order`. The researcher's step is left alone.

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

![Terminal showing this command and its output](screenshots/term-6a7850185d6b.png)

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

## 6. Replay the repository's chain with the launcher

The repository also ships a replay launcher, `scripts/replay.py`. Replay runs a call again with an edit applied. The launcher replays one registered script per framework without any code in that script. For CrewAI that script is `crewai/standalone/chain.py`.

### 6.1 Know what the launcher supports

`crewai/standalone/chain.py` has two tasks and two model calls. This file is already in your clone.

```python
"""Extract repair order quantities and turn them into a dispatch note."""

from __future__ import annotations

import logging
import os
import re
from typing import Any

if __name__ == "__main__":
    # CrewAI reads its telemetry opt-out before the application creates a crew.
    os.environ["CREWAI_DISABLE_TELEMETRY"] = "true"
    os.environ["CREWAI_TRACING_ENABLED"] = "false"

from crewai import Agent, BaseLLM, Crew, Process, Task


def extract(entry: str) -> str:
    """Turn a repair order for two parts into a reservation request."""
    part, _, quantity = entry.partition(": ")
    if not part or quantity != "2":
        raise ValueError("This example expects a part and quantity of two.")
    return f"Reserve two {part} units."


def write(text: str, instruction: str = "Dispatch note") -> str:
    """Label the extracted reservation with the requested note heading."""
    return f"{instruction}: {text}"


class OfflineModel(BaseLLM):
    """Answer the task from its actual CrewAI message history."""

    def call(self, messages: str | list[dict[str, Any]], **kwargs: Any) -> str:
        """Return a deterministic answer through CrewAI."""
        text = messages if isinstance(messages, str) else "\n".join(
            item["content"] for item in messages if isinstance(item.get("content"), str)
        )
        if "[Extract]" in text:
            entry = re.search(r"^Repair order: ([^\n]+)$", text, re.MULTILINE)
            if not entry:
                raise ValueError("The extraction task requires a repair order.")
            return f"Final Answer: {extract(entry[1])}"
        draft = re.search(r"^This is the context you're working with:\n([^\n]+)$", text, re.MULTILINE)
        if not draft:
            raise ValueError("CrewAI did not pass the extraction to the writer.")
        return f"Final Answer: {write(draft[1])}"


def run(entry: str = "Gasket kit GX-42: 2") -> str:
    """Run the native CrewAI workflow with its local model."""
    model = OfflineModel(model="offline-repair-model")
    writer = Agent(
        role="Writer", goal="Write concise repair shop purchase notes", backstory="You order spare parts.",
        llm=model, allow_delegation=False, max_iter=4, max_retry_limit=0,
    )
    extractor = Agent(
        role="Extractor", goal="Identify the part and quantity", backstory="You source parts for a repair shop.",
        llm=model, allow_delegation=False, max_iter=4, max_retry_limit=0,
    )
    extract_task = Task(
        name="extract", description="[Extract] Identify the part and quantity.\nRepair order: {order}",
        expected_output="One concise finding.", agent=extractor,
    )
    write_task = Task(
        name="write", description="[Write] Draft a note from the preceding task.",
        expected_output="A one-line purchasing note.", agent=writer, context=[extract_task],
    )
    crew = Crew(
        agents=[extractor, writer], tasks=[extract_task, write_task], process=Process.sequential, tracing=False,
        verbose=False, cache=False, memory=False, planning=False, share_crew=False,
    )
    return crew.kickoff(inputs={"order": entry}).raw


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    logging.info("%s", run())
```

1. `extract(entry)` and `write(text, instruction)` are two plain functions at the top of the file. They hold what the two model calls do. `write` takes its heading as the argument `instruction`, with `Dispatch note` as the default.
2. `OfflineModel.call` tells the two tasks apart by the marker `[Extract]`. For the extraction task it calls `extract` on the repair order. For the writer task it calls `write` on the line CrewAI passed along.
3. `context=[extract_task]` on the writer task makes CrewAI put the extraction's output into the writer's prompt, after the line `This is the context you're working with:`. That is the handoff between the two tasks.
4. `Process.sequential` runs the extraction task and then the writer task.
5. `run(entry)` is the entry function. It starts the whole crew from one line of text.

Run it unchanged, then observe it.

```sh
.venv-crewai/bin/python crewai/standalone/chain.py
.venv-crewai/bin/python scripts/observe.py crewai crewai/standalone/chain.py
```

```text
Dispatch note: Reserve two Gasket kit GX-42 units.
Dispatch note: Reserve two Gasket kit GX-42 units.
ContextPlay crewai · complete · agent=2, graph=1, model=2, task=2 · dropped=0 · run <run id>
```

![Terminal showing this command and its output](screenshots/term-4e252aa90c3d.png)

What this shows. The answer appears twice, once per command. The summary counts one crew, two tasks, two agents and two model calls.

The file beside it, `crewai/standalone/replay.yaml`, registers the chain for replay:

```sh
cat crewai/standalone/replay.yaml
```

```text
# External registration for this reviewed offline app. Recheck the source before changing the pin.
format: two-call-v1
framework: crewai
script: chain.py
sha256: f498dceba83d77ad942d3a82a20bba5a233eae02a4346c72617723dc588a6ce4
packages:
  crewai: 1.15.52
binding: crewai/writer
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

![Terminal showing this command and its output](screenshots/term-60ed1a36a445.png)

| Field | Meaning |
| --- | --- |
| `script`, `sha256` | The one file this registration covers, pinned by digest. If the file changes, the launcher refuses |
| `packages` | The exact `crewai` version required |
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
.venv-crewai/bin/python scripts/replay.py crewai prompt --compare
```

```text
  "scope": "prompt",
  "budget": 2,
      "result": "Dispatch note: Reserve two Gasket kit GX-42 units.",
        "writer"
      "inferences": 1,
      "writer_request_sha256": "b5d63513f8e002c29d966ef8bed9afd441c95af3d5aeee678e3f1c1f982e3b0b",
      "result": "Priority dispatch: Reserve two Gasket kit GX-42 units.",
        "writer"
      "inferences": 1,
      "writer_request_sha256": "7b906aa7690e77c57d573c2076aaadd680783d0ea69a41123055d4db7ca96f7d",
```

![Terminal showing this command and its output](screenshots/term-fc3dd1d5c043.png)

What this shows. These are selected lines of a longer JSON report. `budget` is 2: one model call per arm. Each arm's trace holds one step, `writer`. The baseline starts with `Dispatch note` and the candidate with `Priority dispatch`. `writer_request_sha256` is a digest of the request the writer received.

### 6.3 Compare in workflow scope

```sh
.venv-crewai/bin/python scripts/replay.py crewai workflow --compare
```

```text
  "scope": "workflow",
  "budget": 4,
      "result": "Dispatch note: Reserve two Gasket kit GX-42 units.",
        "root",
        "extract",
        "writer"
      "inferences": 2,
      "writer_request_sha256": "b5d63513f8e002c29d966ef8bed9afd441c95af3d5aeee678e3f1c1f982e3b0b",
      "result": "Priority dispatch: Reserve two Gasket kit GX-42 units.",
        "root",
        "extract",
        "writer"
      "inferences": 2,
      "writer_request_sha256": "7b906aa7690e77c57d573c2076aaadd680783d0ea69a41123055d4db7ca96f7d",
```

![Terminal showing this command and its output](screenshots/term-09e0e342b701.png)

What this shows. Each arm now ran `root`, `extract` and `writer`. `root` is the script's entry function and is not a model call, so each arm made 2 inferences and the budget is 4.

**Check.** The candidate's `writer_request_sha256` is the same in both reports. The writer received the same request whether it ran alone or after the extraction task.

**Limit.** The launcher gives process separation, not an operating system sandbox. Run only reviewed, offline scripts with it.

### 6.4 Run the repository's instrumented lessons

The repository has its own instrumented CrewAI files: `crewai/prompt.py`, `crewai/chain.py`, `crewai/tools.py` and `crewai/team.py`. They use the same `Listener` and `listen` you added by hand, in a museum story. Their model is CrewAI's own OpenAI adapter connected to a mock transport inside the process, so it announces its model calls without any extra lines. Each file prints its answer and the kind of every event.

```sh
.venv-crewai/bin/python crewai/prompt.py
.venv-crewai/bin/python crewai/chain.py
.venv-crewai/bin/python crewai/tools.py
.venv-crewai/bin/python crewai/team.py
```

```text
Visitor information: Orbit opens at 10:30 in Hall B.
ContextPlay events: graph, task, agent, model, model, agent, task, graph
Visitor information: Orbit opens at 10:30 in Hall B.
ContextPlay events: graph, task, agent, model, model, agent, task, task, agent, model, model, agent, task, graph
Visitor information: Orbit opens at 10:30 in Hall B.
ContextPlay events: graph, task, agent, model, model, tool, tool, model, model, agent, task, graph
Visitor information: Orbit opens at 10:30 in Hall B.
ContextPlay events: graph, task, agent, model, model, tool, tool, model, model, agent, task, task, agent, model, model, agent, task, graph
```

![Terminal showing this command and its output](screenshots/term-47cd4e1124aa.png)

What this shows. Each file prints the same answer and a different event list.

| File | Events | Reading |
| --- | --- | --- |
| `crewai/prompt.py` | Eight events | The sequence from step 1.5 |
| `crewai/chain.py` | Fourteen events | One crew with two tasks. Each task has an agent and one model call |
| `crewai/tools.py` | Twelve events | The sequence from step 3.5 |
| `crewai/team.py` | Eighteen events | A research task with a tool, then a writer task |

## Try it yourself

Try a different edit on the crew without changing any file.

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

![Terminal showing this command and its output](screenshots/term-7b1b583fa01c.png)

Only the candidate changes. `RELEASE` in the file still says `Buyer brief`.

Give the launcher your own wording and your own entry. `--edit` replaces the draft for this run, and in workflow scope `--input` replaces the entry.

```sh
.venv-crewai/bin/python scripts/replay.py crewai workflow --compare --edit "Rush order" --input "Filter kit AB-17: 2"
```

```text
      "result": "Dispatch note: Reserve two Filter kit AB-17 units.",
      "result": "Rush order: Reserve two Filter kit AB-17 units.",
```

![Terminal showing this command and its output](screenshots/term-5bda54ab4086.png)

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `ModuleNotFoundError: No module named 'crewai'` | The command used another framework's environment | Start the command with `.venv-crewai/bin/python` |
| `ImportError: cannot import name 'Agent' from 'crewai'` with a path that ends in `contextplay-examples/crewai/__init__.py` | Python imported the clone's `crewai/` folder. This happens with `python -c` from the clone root, or with a script saved in the clone root | Add `-P` to `python -c` commands, and keep your scripts in `my-app` |
| `ModuleNotFoundError: No module named 'contextplay'` from `scripts/observe.py` | The command used `python3`, not the environment | Start the command with `.venv-crewai/bin/python` |
| `Observation setup failed before execution: No package metadata was found for google-adk` | The profile name does not match the environment | Use `crewai` as the first argument of `scripts/observe.py` |
| The hook records `graph`, `task` and `agent` events but no `model` events | The model class does not announce its calls on CrewAI's event bus | Use one of CrewAI's provider model classes, or add the announcement lines from step 1.4 |
| `Experiment refused. Check the pinned script, dependencies, planner, inputs and budget.` | `CONTEXTPLAY_PLANNER_EXECUTABLE` is not set in this shell, or `--input` does not fit the scope | Run the `export` lines from "Before you begin". In workflow scope, `--input` must look like `Part name: 2` |
| `ValueError: unknown step or field` | The `Edit` names a step or field that is not in `RELEASE` | Use a step and field that exist, such as `Edit("write", "instruction", ...)` |
| `ValueError: wrong selected step` | In prompt scope, the `snapshot` step differs from the edited step | Give the same step name in `snapshot` and in `Edit` |

More cases are in [Troubleshooting](troubleshooting.md).

## What you learned

- A CrewAI app is built from agents, tasks and a crew, started with `kickoff`. Tools are decorated functions, and task context carries a handoff between agents.
- `scripts/observe.py crewai` counts crew, task, agent, model and tool entries in any CrewAI file without editing it.
- The CrewAI hook is a `Listener` that names the crew's objects, used inside `with listen(listener):` around `kickoff`. It records what CrewAI announces on its event bus.
- Events hold names, kinds and statuses. They hold no prompt text, no tool arguments and no answers.
- `Experiment` compares one edit in prompt scope and workflow scope once your model calls go through `invoke` and the wording lives in `RELEASE`.
- Retrieved passages and tool results are context. In prompt scope they come from the saved input. In workflow scope the retriever and every tool run again in each arm.
- `scripts/replay.py crewai` supports both scopes for `crewai/standalone/chain.py` and for no other CrewAI file.

**Limit.** Every model on this page is a deterministic stand-in. The comparisons prove which request each call received and that only the edited field changed. They say nothing about how a real model would answer. The glossary of terms is in [Glossary](glossary.md).

## Next

- [Examples index](examples-index.md)
- [Create a workspace and replay from the command line](cli-workspace.md)
- [Tour the Studio click by click](studio.md)
- [All pages](README.md)

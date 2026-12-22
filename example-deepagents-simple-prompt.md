# Deep Agents example 1: a simple prompt

**Do** · Beginner · 20 minutes · Python 3.13 through uv · offline

A survey lead asks a deep agent for a reminder about North Pier. It writes `Check the tide board before opening North Pier.` The lead wants it to start with the word "Reminder". Can you try that wording without touching the agent's code path?

This page uses synthetic data and runs offline. You need no server and no model key.

## What you will do

- Read the smallest deep agent: one model, one call, no tool of its own.
- Count its calls from outside with the launcher, then add one hook and read the event **model complete reminder**.
- Compare one edit to the instruction and see **Reminder: Check the tide board before opening North Pier.** beside the original.
- See that prompt scope builds no agent and workflow scope runs the real agent once per arm.

## Before you begin

Do the one-time setup in [Before you begin](example-deepagents.md#before-you-begin) on the Deep Agents page. You need the `.venv-deepagents` environment, the `my-app` folder and `my-app/watch.py`.

## The app

The repository has this example already: `deepagents/standalone/prompt.py`.

```python
"""Draft a reminder for the North Pier low-tide survey."""

import logging
from typing import Any

from langchain_core.language_models.fake_chat_models import FakeListChatModel
from deepagents import create_deep_agent
from langsmith import tracing_context


class ReminderModel(FakeListChatModel):
    """Return the fixture response with Deep Agents' default tools bound."""

    def bind_tools(self, tools: Any, **kwargs: Any) -> "ReminderModel":
        """Accept tool bindings without requesting any tool calls."""
        return self


def run() -> str:
    """Ask a deep agent to draft a reminder."""
    model = ReminderModel(responses=["Check the tide board before opening North Pier."])
    agent = create_deep_agent(model=model, system_prompt="Draft concise field reminders.")
    answer = agent.invoke({"messages": [("user", "Draft a reminder for North Pier.")]})
    return answer["messages"][-1].text


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    with tracing_context(enabled=False):
        logging.info("%s", run())
```

## Step by step

1. The imports bring in a test model from LangChain, `create_deep_agent`, and a switch for LangSmith tracing. Nothing is imported from ContextPlay.
2. `ReminderModel` extends `FakeListChatModel`, a model that returns the strings in `responses`, in order.
3. `bind_tools` returns the model unchanged. The agent offers its built-in tools, and this model never asks for one.
4. In `run`, the model gets one fixed response: the reminder sentence.
5. `create_deep_agent(model=..., system_prompt=...)` builds the agent. `system_prompt` is your instruction to the model.
6. `agent.invoke({"messages": [("user", ...)]})` sends one user message and runs the loop until the model answers.
7. `answer["messages"][-1].text` reads the text of the last message, which is the model's answer.
8. The last block prints the answer with tracing turned off.

## Where ContextPlay comes in

A [hook](glossary.md#observation-and-the-example-runner) is a line in your own code that reports events with the names you choose. Deep Agents has three hooks.

| Hook | What it reports | Import from |
| --- | --- | --- |
| `CaptureMiddleware` | Each model call and tool call of one agent | `contextplay.integrations.langchain` |
| `approved_read` | Which version of a source your code read | `contextplay.integrations.deepagents` |
| `instrument` | Adds the middleware to subagents and tells you which it could not cover | `contextplay.integrations.deepagents` |

This example needs only the first. Save this copy of the file as `my-app/prompt_observed.py`. Every changed line ends with a comment. Lines marked `# observation` add the hook. Lines marked `# seam` prepare the comparison in [Try one edit](#try-one-edit). A seam is the place where the model's answer is produced by a function you can swap.

```python
"""deepagents/standalone/prompt.py with ContextPlay added."""

import logging
from collections.abc import Callable
from typing import Any

from langchain_core.language_models.fake_chat_models import FakeListChatModel
from deepagents import create_deep_agent
from langsmith import tracing_context

from contextplay.integrations.langchain import CaptureMiddleware  # observation
from watch import events, observer, show  # observation


def draft(text: str) -> str:  # seam
    """The stand-in's fixed answer."""
    return "Check the tide board before opening North Pier."


class ReminderModel(FakeListChatModel):
    """Return the fixture response with Deep Agents' default tools bound."""

    answer: Callable[[str], str] = draft  # seam

    def bind_tools(self, tools: Any, **kwargs: Any) -> "ReminderModel":
        """Accept tool bindings without requesting any tool calls."""
        return self

    def _call(self, messages, stop=None, run_manager=None, **kwargs) -> str:  # seam
        return self.answer(messages[-1].text)  # seam


def run(request: str = "Draft a reminder for North Pier.", answer=draft) -> str:  # seam
    """Ask a deep agent to draft a reminder."""
    model = ReminderModel(responses=[], answer=answer)  # seam
    agent = create_deep_agent(
        model=model,
        system_prompt="Draft concise field reminders.",
        middleware=[CaptureMiddleware(observer, name="reminder", framework="deepagents")],  # observation
    )
    with observer.run():  # observation
        state = agent.invoke({"messages": [("user", request)]})  # seam
    return state["messages"][-1].text  # seam


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    with tracing_context(enabled=False):
        logging.info("%s", run())
    show()  # observation
    print("fields:", ", ".join(sorted(events[0])))  # observation
```

The observation lines, one by one:

| Line | What it does |
| --- | --- |
| `from contextplay.integrations.langchain import CaptureMiddleware` | Imports the hook. Deep Agents uses LangChain middleware, so the hook lives in the LangChain module. |
| `from watch import events, observer, show` | Brings in the observer and the event list from your helper file. |
| `middleware=[CaptureMiddleware(observer, name="reminder", framework="deepagents")]` | Adds the hook to this agent. `name` is the label that appears in events. `framework` fills the `framework` field of each event. Its default is `langchain`, so you set it. |
| `with observer.run():` | Gives every event created inside the block the same `run_id`. |
| `show()` and the `print` after it | Display what was recorded. |

The seam lines move the fixed answer into a function named `draft`, and give the model an `answer` field that `_call` uses. The answer is the same. [Try one edit](#try-one-edit) explains why the seam is there.

How `CaptureMiddleware` works, according to the SDK source in `contextplay/integrations/langchain.py`:

- The agent calls the middleware's `wrap_model_call` around every model call and its `wrap_tool_call` around every tool call.
- Around a model call it lets the call run, then emits one `model` event. The status is `complete`, or `error` if the call raised, or `cancelled`.
- The `model` event carries `messages_digest`, a digest of the request messages.
- It remembers the identifiers of the tool calls a model asked for. When one of those tools runs, the `tool` event gets a `parent_id` that points back to the model call.
- Around a tool call it emits one `tool` event named after the tool.
- It never changes the request, the response or the tool result.

An event is emitted when its call finishes, not when it starts. That rule explains the order of events in every later example.

## Run it

### Run the app as it is

```sh
.venv-deepagents/bin/python deepagents/standalone/prompt.py
```

```text
Check the tide board before opening North Pier.
```

One model call ran. No tool ran.

### Count calls from outside, without changing the code

The launcher `scripts/observe.py` runs an unchanged script once and counts calls from outside. Its first argument is the framework and its second is the script.

```sh
.venv-deepagents/bin/python scripts/observe.py deepagents deepagents/standalone/prompt.py
```

```text
Check the tide board before opening North Pier.
ContextPlay deepagents · complete · graph=1, model=1 · dropped=0 · run <run id>
```

| Part | Meaning |
| --- | --- |
| `complete` | The script ran to its end. |
| `graph=1` | One agent was invoked. A deep agent is a LangGraph graph. |
| `model=1` | A chat model was entered once. |
| `dropped=0` | No event was discarded. The launcher keeps at most 128 events per run. |
| `run <run id>` | A new identifier for this run. |

The file `scripts/observe.yaml` lists what the launcher counts for `deepagents`: entry into a graph's `invoke`, a chat model's `generate` and a tool's `run`. It never reads arguments or results. It also cannot name a call. For names you add a hook, as in the copy above.

### Run the copy with the hook

```sh
.venv-deepagents/bin/python my-app/prompt_observed.py
```

```text
Check the tide board before opening North Pier.
model complete reminder
fields: attempt, boundary, duration_ms, fidelity, format, framework, id, invocation_id, kind, messages_digest, path, run_id, status
```

What this shows:

- Line 1 is the answer, unchanged by the hook.
- Line 2 is the one event: kind `model`, status `complete`, and the path `reminder`, the name you chose.
- Line 3 lists every field of that event. No field holds the prompt or the answer.

| Field | Meaning |
| --- | --- |
| `kind` | `model`, `tool` or `read`. |
| `status` | `complete`: the hook saw the call finish. The launcher in [Count calls from outside](#count-calls-from-outside-without-changing-the-code) records `attempted`, because it sees only the start. |
| `path` | The names from the outermost call to this one. |
| `messages_digest` | A fingerprint of the request messages, not their text. |
| `fidelity` | `metadata`. The event carries no content. |
| `boundary` | `framework_hook`. The event came from a framework hook. |
| `run_id` | The same on every event of one run. |
| `id`, `invocation_id` | Unique identifiers for the event and the call. |
| `duration_ms`, `attempt`, `format`, `framework` | How long the call took, a retry counter, the event format version and the value you passed as `framework`. |

## Try one edit

Now try different wording. The SDK class `Experiment` compares an edit for you. You give it four things.

| You supply | What it is |
| --- | --- |
| A [release](glossary.md#core-ideas) | The approved context for each step, as plain data. A step is one model call that answers. |
| `render` | A function that builds one request from a step's recipe and its input. |
| `infer` | A function that sends one request to your model and returns the answer. |
| `workflow` | A function that runs your agent. It receives `invoke` and must make each answering model call through `invoke(step, inputs)`. |

That last rule is what the seam lines are for. `run` takes an `answer` function and the model calls it with the text of the last message. Here you pass `lambda text: invoke("reminder", text)`. `Experiment` then looks up the instruction, applies the edit in the candidate arm, calls `render`, calls `infer` and records the call.

Save this as `my-app/prompt_experiment.py`.

```python
"""Compare one edit to the single prompt."""

from contextplay import Edit, Experiment

from prompt_observed import run
from watch import count, report

RELEASE = {"reminder": {"instruction": "Draft concise field reminders."}}
EDIT = Edit("reminder", "instruction", "Draft concise field reminders. Start with the word Reminder.")
REQUEST = "Draft a reminder for North Pier."


def render(step, recipe, inputs):
    """Build the request for one step from its recipe and its input."""
    return {"system": recipe["instruction"], "user": inputs}


def infer(step, request):
    """Offline stand-in for a model. It understands one extra instruction."""
    text = "Check the tide board before opening North Pier."
    return "Reminder: " + text if "Start with the word Reminder" in request["system"] else text


def workflow(entry, invoke):
    """Run the real agent. Its model call goes through invoke."""
    return run(entry, answer=lambda text: invoke("reminder", text))


if __name__ == "__main__":
    experiment = Experiment(RELEASE, render, infer, workflow)
    arms = experiment.run("prompt", EDIT, snapshot={"step": "reminder", "inputs": REQUEST}, compare=True)
    report("prompt", arms)
    print("model events after prompt scope:", count("model"))
    arms = experiment.run("workflow", EDIT, entry=REQUEST, compare=True)
    report("workflow", arms)
    print("model events after workflow scope:", count("model"))
    print("candidate request:", arms["candidate"]["calls"][0]["request"])
```

1. `RELEASE` has one step, `reminder`, with one field, `instruction`. Its value is the agent's system prompt from [The app](#the-app).
2. `EDIT` says: in step `reminder`, replace the field `instruction` with the longer sentence.
3. `render` turns the recipe and the input into a request with a `system` part and a `user` part.
4. `infer` stands in for a model. A real model would follow the instruction. This one checks whether the instruction contains `Start with the word Reminder` and answers accordingly.
5. `workflow` runs the real agent from `prompt_observed.py` and routes its model call through `invoke`.
6. `experiment.run("prompt", EDIT, snapshot=..., compare=True)` is prompt scope. The `snapshot` names the step and gives its saved input. `compare=True` adds the baseline arm.
7. `experiment.run("workflow", EDIT, entry=REQUEST, compare=True)` is workflow scope. `entry` is passed to `workflow`.

```sh
.venv-deepagents/bin/python my-app/prompt_experiment.py
```

```text
prompt   baseline  ['reminder'] visited=True -> Check the tide board before opening North Pier.
prompt   candidate ['reminder'] visited=True -> Reminder: Check the tide board before opening North Pier.
model events after prompt scope: 0
workflow baseline  ['reminder'] visited=True -> Check the tide board before opening North Pier.
workflow candidate ['reminder'] visited=True -> Reminder: Check the tide board before opening North Pier.
model events after workflow scope: 2
candidate request: {'system': 'Draft concise field reminders. Start with the word Reminder.', 'user': 'Draft a reminder for North Pier.'}
```

What this shows:

- Each line names the scope, the arm, the steps that went through `invoke`, the `visited` flag and the result.
- The baseline is the original answer. The candidate starts with **Reminder:**. Only the instruction changed.
- `visited=True` means the edited step ran in that arm.
- After prompt scope there are no model events. Prompt scope calls `render` and `infer` directly and never builds the agent.
- After workflow scope there are two model events. The real agent ran once per arm, and the hook saw each run.
- The last line is the candidate's request: the edited instruction and the user message. That is everything `infer` received.

Each arm of the result is a dictionary with five keys.

| Key | Meaning |
| --- | --- |
| `scope` | `prompt` or `workflow`. |
| `revision` | A digest of the context this arm used. |
| `calls` | One record per call made through `invoke`: `step`, `inputs`, `request`, `response` and `release`. |
| `result` | What the step or the workflow returned. |
| `visited` | Whether the edited step ran in this arm. |

Unlike observation events, `calls` holds content. It stays in your process. Nothing here writes it to disk.

**Limit.** The seam forwards only the text of the last message. The agent's own `system_prompt` argument, earlier messages and the list of built-in tools do not reach `render` or `infer`. `Experiment` edits the instruction in `RELEASE`. It does not change the `system_prompt` you passed to `create_deep_agent`.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `ImportError: cannot import name 'create_deep_agent' from 'deepagents'` | Your script is saved in the examples root, so Python imports the local `deepagents` folder | Save the script in `my-app` and run it as `my-app/<file>.py` |
| `ModuleNotFoundError: No module named 'watch'` | The helper file is missing from `my-app` | Save it from [Save two helper files](example-deepagents.md#save-two-helper-files) |
| Candidate equals baseline and `visited=False` | A model call did not go through `invoke` | Pass `answer=` into `run`, as `workflow` does above |

The full table is on the [Deep Agents page](example-deepagents.md#if-something-went-wrong). More help is in [troubleshooting](troubleshooting.md).

## What you learned

- The launcher counts calls without changing your code, but it cannot name them. A hook can.
- `CaptureMiddleware(observer, name=..., framework="deepagents")` reports each model call of one agent, by name, with no prompt or answer text.
- An event is emitted when its call finishes.
- A seam routes the answering call through `invoke`, so `Experiment` can apply your edit.
- Prompt scope ran one call from a saved input and built no agent. Workflow scope ran the real agent once per arm.

## Next

- Previous: [Deep Agents setup](example-deepagents.md#before-you-begin)
- Next: [2. RAG: answer from retrieved text](example-deepagents-rag.md)
- All five workflows: [Deep Agents in five examples](example-deepagents.md)

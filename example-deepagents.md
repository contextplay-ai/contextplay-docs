# Deep Agents in five examples, from one prompt to a team

**Beginner to advanced** · 120 minutes · Python 3.13, uv, the planner · offline

A tide board says low tide at North Pier is at 06:40. A deep agent reads it and writes `Open the survey gate at 06:40.` The survey team now wants different wording. Can you see what the agent did, and try new wording, without rewriting the agent?

This page answers that with five complete examples, from one model call to a team of agents. For each one you read the code, add ContextPlay to it, read what observation recorded, and compare one edit.

## What you will do

- Read five Deep Agents programs line by line: a simple prompt, RAG, one tool, two tools, and a team with subagents.
- Add the three Deep Agents hooks and read events such as **model complete task > surveyor**.
- Compare an edit to the prompt: **Reminder: Check the tide board before opening North Pier.**
- Change how retrieved text is used: **tide-notes says: "North Pier low tide is at 06:40."**
- Compare an edit through a whole team: **Close the survey gate at 06:40. Window: 06:10 to 07:10.**
- See that workflow scope runs tools again, and what a call that skips ContextPlay looks like: **visited=False**.

## Before you begin

You have finished [setup](setup.md). You are in the root of your `contextplay-examples` clone. Every command on this page starts there.

Create the Deep Agents environment. It holds the four pinned packages from `deepagents/standalone/requirements.txt` (`deepagents==0.7.53`, `langgraph==1.3.3`, `langchain==1.7.0`, `langchain-core==1.9.5`) and the ContextPlay SDK.

```sh
uv venv --python 3.13 .venv-deepagents
uv pip install --python .venv-deepagents/bin/python -r deepagents/standalone/requirements.txt contextplay==0.1.0
```

Point this terminal at the planner. Only the first item in "Try it yourself" needs it.

```sh
export CONTEXTPLAY_PLANNER_EXECUTABLE="$HOME/.contextplay-plan/bin/contextplay-plan"
```

Make a folder for the files you write on this page.

```sh
mkdir -p my-app
```

The folder matters. The examples directory already contains folders named `deepagents` and `langchain`. A script saved in the root would import those folders in place of the installed packages. A script inside `my-app` does not have that problem.

### What a deep agent is

Deep Agents is a Python library built on LangChain and LangGraph. One function, `create_deep_agent`, returns an agent with these parts already attached.

| Part | Plain meaning |
| --- | --- |
| Main agent | A loop. The model answers, or asks for a tool. If it asks, the tool runs and the model is called again with the result. |
| Middleware | Code that wraps each model call and each tool call. The library uses middleware to add its built-in tools. You can add your own. |
| Virtual file system | A set of files kept in the agent's state, not on your disk. The model reads and writes them with file tools. |
| Subagents | Helper agents with their own instructions, tools and message history. The main agent starts one with a tool named `task` and gets back only its final answer. |

A model call is one request to a chat model. The context of a call is everything the model receives: the system prompt, the messages and any tool result. ContextPlay works on that context.

Every model on this page is an offline stand-in. It follows a fixed rule, so each answer is the same on every run and nothing leaves your machine.

### The ContextPlay words this page uses

| Term | Meaning |
| --- | --- |
| Observation | A record of metadata about calls: which kind ran, in what order, under what name. Never prompt text, tool results or answers. |
| Edit | One changed field of one call, for example a new instruction. |
| Replay | Running a call again with an edit applied. |
| Arm | One side of a comparison. The baseline arm uses the original context. The candidate arm uses your edit. |
| Scope | How much runs. Prompt scope runs only the edited call, from a saved input. Workflow scope runs the whole agent. |
| Digest | A SHA-256 fingerprint of some data. It identifies the data without revealing it. |

Observation never enables replay by itself, because it keeps no inputs. Replay needs approved inputs that you supply.

### Save two helper files

Two small files are shared by the examples. Save this as `my-app/watch.py`.

```python
"""Shared ContextPlay plumbing for the examples in my-app."""

import os
from types import SimpleNamespace

os.environ.update(LANGSMITH_TRACING="false", LANGCHAIN_TRACING_V2="false")

from contextplay.integrations import Observer

events = []
observer = Observer(SimpleNamespace(offer=lambda event: events.append(event) or True))


def show() -> None:
    """Print one line per observation event: kind, status, path and source."""
    for event in events:
        source = f'  source={event["source"]}' if "source" in event else ""
        print(f'{event["kind"]:5} {event["status"]:8} {" > ".join(event["path"])}{source}')


def count(kind: str) -> int:
    """Count the observation events of one kind."""
    return sum(event["kind"] == kind for event in events)


def report(scope: str, arms: dict) -> None:
    """Print one line per arm of an Experiment result."""
    for arm, data in arms.items():
        steps = [call["step"] for call in data["calls"]]
        print(f"{scope:8} {arm:9} {steps} visited={data['visited']} -> {data['result']}")
```

| Piece | What it does |
| --- | --- |
| `os.environ.update(...)` | Turns off LangSmith tracing, so nothing is uploaded. |
| `events` | A Python list. Every observation event on this page ends up here. |
| `Observer(...)` | The SDK object that creates events. It hands each one to a sink, which is any object with an `offer(event)` method. Here the sink appends to the list. |
| `show` | Prints one line per event. |
| `count` | Counts events of one kind. You use it to see whether tools ran. |
| `report` | Prints one line per arm of a comparison. |

Save this as `my-app/standin.py`. Examples 2, 4 and 5 use it as their model.

```python
"""A deterministic stand-in for a chat model, shared by the examples in my-app."""

import os
from collections.abc import Callable
from typing import Any
from uuid import uuid4

os.environ.update(LANGSMITH_TRACING="false", LANGCHAIN_TRACING_V2="false")

from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage, HumanMessage, ToolMessage
from langchain_core.outputs import ChatGeneration, ChatResult


class ScriptedModel(BaseChatModel):
    """Follow a fixed rule: ask for the next tool, or answer from the tool results."""

    decide: Callable[[str, list[str]], tuple[str, dict[str, str]] | None]
    answer: Callable[[str], str]

    @property
    def _llm_type(self) -> str:
        return "scripted-offline"

    def bind_tools(self, tools: Any, **kwargs: Any) -> "ScriptedModel":
        return self

    def _generate(self, messages, stop=None, run_manager=None, **kwargs):
        request = next(m.text for m in messages if isinstance(m, HumanMessage))
        results = [m.text for m in messages if isinstance(m, ToolMessage)]
        choice = self.decide(request, results)
        if choice is None:
            message = AIMessage(content=self.answer("\n".join(results)))
        else:
            name, args = choice
            call = {"name": name, "args": args, "id": str(uuid4())}
            message = AIMessage(content="", tool_calls=[call])
        return ChatResult(generations=[ChatGeneration(message=message)])
```

`ScriptedModel` is a chat model that never contacts a provider. You give it two functions.

| Piece | What it does |
| --- | --- |
| `decide(request, results)` | Receives the user's message and the tool results so far. Returns the next tool to ask for, as a name and arguments, or `None` when it is time to answer. |
| `answer(results)` | Receives the tool results, one per line, and returns the final text. |
| `bind_tools` | The method an agent calls to tell a model which tools exist. This stand-in accepts them and follows its rule. |
| `_generate` | Called once per model call. It returns either a request for one tool or the final answer. |

A real model chooses tools by reading their descriptions. This stand-in follows `decide`. That keeps every run identical, and it means nothing here measures model quality.

## 1. Simple prompt: one model call

The smallest deep agent has one model and no tools of its own. The repository has this example already: `deepagents/standalone/prompt.py`.

### 1.1 Read the source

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

1. The imports bring in a test model from LangChain, `create_deep_agent`, and a switch for LangSmith tracing. Nothing is imported from ContextPlay.
2. `ReminderModel` extends `FakeListChatModel`, a model that returns the strings in `responses`, in order.
3. `bind_tools` returns the model unchanged. The agent offers its built-in tools, and this model never asks for one.
4. In `run`, the model gets one fixed response: the reminder sentence.
5. `create_deep_agent(model=..., system_prompt=...)` builds the agent. `system_prompt` is your instruction to the model.
6. `agent.invoke({"messages": [("user", ...)]})` sends one user message and runs the loop until the model answers.
7. `answer["messages"][-1].text` reads the text of the last message, which is the model's answer.
8. The last block prints the answer with tracing turned off.

```sh
.venv-deepagents/bin/python deepagents/standalone/prompt.py
```

```text
Check the tide board before opening North Pier.
```

![Terminal showing this command and its output](screenshots/term-d021e00f069e.png)

One model call ran. No tool ran.

### 1.2 Observe it without changing the code

The launcher `scripts/observe.py` runs an unchanged script once and counts calls from outside. Its first argument is the framework and its second is the script.

```sh
.venv-deepagents/bin/python scripts/observe.py deepagents deepagents/standalone/prompt.py
```

```text
Check the tide board before opening North Pier.
ContextPlay deepagents · complete · graph=1, model=1 · dropped=0 · run <run id>
```

![Terminal showing this command and its output](screenshots/term-ab5c92e9132d.png)

| Part | Meaning |
| --- | --- |
| `complete` | The script ran to its end. |
| `graph=1` | One agent was invoked. A deep agent is a LangGraph graph. |
| `model=1` | A chat model was entered once. |
| `dropped=0` | No event was discarded. The launcher keeps at most 128 events per run. |
| `run <run id>` | A new identifier for this run. |

The file `scripts/observe.yaml` lists what the launcher counts for `deepagents`: entry into a graph's `invoke`, a chat model's `generate` and a tool's `run`. It never reads arguments or results. It also cannot name a call. For names you add a hook.

### 1.3 Add ContextPlay to the code

A hook is a line in your own code that reports events with the names you choose. Deep Agents has three hooks.

| Hook | What it reports | Import from |
| --- | --- | --- |
| `CaptureMiddleware` | Each model call and tool call of one agent | `contextplay.integrations.langchain` |
| `approved_read` | Which version of a source your code read | `contextplay.integrations.deepagents` |
| `instrument` | Adds the middleware to subagents and tells you which it could not cover | `contextplay.integrations.deepagents` |

This example needs only the first. Save this copy of the file as `my-app/prompt_observed.py`. Every changed line ends with a comment. Lines marked `# observation` add the hook. Lines marked `# seam` prepare the comparison in step 1.5. On this page a seam is the place where the model's answer is produced by a function you can swap.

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

1. `from contextplay.integrations.langchain import CaptureMiddleware` imports the hook. Deep Agents uses LangChain middleware, so the hook lives in the LangChain module.
2. `from watch import events, observer, show` brings in the observer and the event list from your helper file.
3. `middleware=[CaptureMiddleware(observer, name="reminder", framework="deepagents")]` adds the hook to this agent. `name` is the label that appears in events. `framework` fills the `framework` field of each event. Its default is `langchain`, so you set it.
4. `with observer.run():` gives every event created inside the block the same `run_id`.
5. `show()` and the `print` after it display what was recorded.

The seam lines move the fixed answer into a function named `draft`, and give the model an `answer` field that `_call` uses. The answer is the same. Step 1.5 explains why the seam is there.

How `CaptureMiddleware` works, according to the SDK source in `contextplay/integrations/langchain.py`:

- The agent calls the middleware's `wrap_model_call` around every model call and its `wrap_tool_call` around every tool call.
- Around a model call it lets the call run, then emits one `model` event. The status is `complete`, or `error` if the call raised, or `cancelled`.
- The `model` event carries `messages_digest`, a digest of the request messages.
- It remembers the identifiers of the tool calls a model asked for. When one of those tools runs, the `tool` event gets a `parent_id` that points back to the model call.
- Around a tool call it emits one `tool` event named after the tool.
- It never changes the request, the response or the tool result.

An event is emitted when its call finishes, not when it starts. That rule explains the order of events in every later example.

### 1.4 Run it and read the events

```sh
.venv-deepagents/bin/python my-app/prompt_observed.py
```

```text
Check the tide board before opening North Pier.
model complete reminder
fields: attempt, boundary, duration_ms, fidelity, format, framework, id, invocation_id, kind, messages_digest, path, run_id, status
```

![Terminal showing this command and its output](screenshots/term-6fba80b7098d.png)

What this shows:

- Line 1 is the answer, unchanged by the hook.
- Line 2 is the one event: kind `model`, status `complete`, and the path `reminder`, the name you chose.
- Line 3 lists every field of that event. No field holds the prompt or the answer.

| Field | Meaning |
| --- | --- |
| `kind` | `model`, `tool` or `read`. |
| `status` | `complete`: the hook saw the call finish. The launcher in step 1.2 records `attempted`, because it sees only the start. |
| `path` | The names from the outermost call to this one. |
| `messages_digest` | A fingerprint of the request messages, not their text. |
| `fidelity` | `metadata`. The event carries no content. |
| `boundary` | `framework_hook`. The event came from a framework hook. |
| `run_id` | The same on every event of one run. |
| `id`, `invocation_id` | Unique identifiers for the event and the call. |
| `duration_ms`, `attempt`, `format`, `framework` | How long the call took, a retry counter, the event format version and the value you passed as `framework`. |

### 1.5 Compare an edit to the instruction

Now try different wording. The SDK class `Experiment` compares an edit for you. You give it four things.

| You supply | What it is |
| --- | --- |
| A release | The approved context for each step, as plain data. A step is one model call that answers. |
| `render` | A function that builds one request from a step's recipe and its input. |
| `infer` | A function that sends one request to your model and returns the answer. |
| `workflow` | A function that runs your agent. It receives `invoke` and must make each answering model call through `invoke(step, inputs)`. |

That last rule is what the seam lines in step 1.3 are for. `run` takes an `answer` function and the model calls it with the text of the last message. Here you pass `lambda text: invoke("reminder", text)`. `Experiment` then looks up the instruction, applies the edit in the candidate arm, calls `render`, calls `infer` and records the call.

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

1. `RELEASE` has one step, `reminder`, with one field, `instruction`. Its value is the agent's system prompt from step 1.1.
2. `EDIT` says: in step `reminder`, replace the field `instruction` with the longer sentence.
3. `render` turns the recipe and the input into a request with a `system` part and a `user` part.
4. `infer` stands in for a model. A real model would follow the instruction. This one checks whether the instruction contains `Start with the word Reminder` and answers accordingly.
5. `workflow` runs the real agent from step 1.3 and routes its model call through `invoke`.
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

![Terminal showing this command and its output](screenshots/term-0dcd1437a22e.png)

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

## 2. RAG: answer from retrieved text

RAG stands for retrieval-augmented generation. The program first retrieves text that matches the question, then gives that text to the model as context. The repository has no Deep Agents RAG file, so you write one.

In a deep agent, retrieval is something the agent does, so it is a tool. This page uses a retrieval tool for two reasons. The tool is your code, so you can call `approved_read` inside it at the moment the read succeeds. And the tool result is a message the model receives, so the retrieved text is visibly context. The built-in file tools belong to the library, and this page did not test a variant that keeps documents in the virtual file system.

The retriever is a keyword match over three synthetic notes held in memory. There is no vector database, no embedding model and no network.

### 2.1 Read the RAG source

Save this as `my-app/rag_agent.py`.

```python
"""RAG: retrieve one field note by keyword, then answer from the retrieved text."""

import re

from deepagents import create_deep_agent
from langchain_core.tools import tool

from standin import ScriptedModel

NOTES = {
    "tide-notes": "North Pier low tide is at 06:40.",
    "gate-rules": "The survey gate opens only at low tide.",
    "wind-notes": "Wind at North Pier is 12 knots.",
}


def words(text: str) -> set[str]:
    """Lower-case words of a text, without punctuation."""
    return set(re.findall(r"[a-z0-9:]+", text.lower()))


def retrieve(query: str) -> tuple[str, str]:
    """Return the name and text of the note that shares the most words with the query."""
    name = max(NOTES, key=lambda name: len(words(query) & words(NOTES[name])))
    return name, NOTES[name]


@tool
def search_notes(query: str) -> str:
    """Find the field note that best matches a question."""
    name, text = retrieve(query)
    return f"[{name}] {text}"


def decide(request: str, results: list[str]):
    """Search once with the user's question, then answer."""
    return None if results else ("search_notes", {"query": request})


def answer(notes: str) -> str:
    """The stand-in's answer: the time found in the retrieved note."""
    return "Low tide is at " + re.search(r"\d\d:\d\d", notes).group() + "."


def run(question: str = "When is low tide at North Pier?", answer=answer) -> str:
    """Ask the agent a question that needs the field notes."""
    agent = create_deep_agent(
        model=ScriptedModel(decide=decide, answer=answer),
        tools=[search_notes],
        system_prompt="Answer from the field notes.",
    )
    result = agent.invoke({"messages": [("user", question)]})
    return result["messages"][-1].text


if __name__ == "__main__":
    print(run(), flush=True)
```

1. `NOTES` is the document set: three short notes, each with a name.
2. `words` splits a text into lower-case words.
3. `retrieve` scores each note by how many words it shares with the query and returns the best one. That is the whole retriever.
4. `@tool` turns `search_notes` into a tool. Its docstring is the description a real model would read. It returns the note's name in brackets, then its text.
5. `decide` is the stand-in's rule. With no tool result yet, ask for `search_notes` with the user's question. With a result, answer.
6. `answer` is the stand-in's final text. It finds the time in the retrieved note.
7. `run` builds the agent with the tool and asks the question.

```sh
.venv-deepagents/bin/python my-app/rag_agent.py
```

```text
Low tide is at 06:40.
```

![Terminal showing this command and its output](screenshots/term-21cb911f9460.png)

The question shares six words with `tide-notes`, four with `wind-notes` and three with `gate-rules`. So the retriever returns `tide-notes`, and the answer comes from it.

### 2.2 Add observation to the RAG agent

Save this as `my-app/rag_observed.py`. It imports the unchanged parts from `rag_agent.py` and repeats only the two blocks that change. Added lines are marked.

```python
"""rag_agent.py with ContextPlay observation added."""

from deepagents import create_deep_agent
from langchain_core.tools import tool

from contextplay import digest
from contextplay.integrations.deepagents import approved_read
from contextplay.integrations.langchain import CaptureMiddleware

from rag_agent import answer, decide, retrieve
from standin import ScriptedModel
from watch import observer, show


@tool
def search_notes(query: str) -> str:
    """Find the field note that best matches a question."""
    name, text = retrieve(query)
    approved_read(observer, name, digest(text), "memory")  # added
    return f"[{name}] {text}"


def run(question: str = "When is low tide at North Pier?", answer=answer) -> str:
    """Ask the agent a question that needs the field notes."""
    agent = create_deep_agent(
        model=ScriptedModel(decide=decide, answer=answer),
        tools=[search_notes],
        system_prompt="Answer from the field notes.",
        middleware=[CaptureMiddleware(observer, name="guide", framework="deepagents")],  # added
    )
    with observer.run():  # added
        result = agent.invoke({"messages": [("user", question)]})
    return result["messages"][-1].text


if __name__ == "__main__":
    print(run())
    show()  # added
```

1. `approved_read(observer, name, digest(text), "memory")` reports one `read` event when a note is retrieved. It names the note and gives a digest of its text as the version.
2. `middleware=[CaptureMiddleware(...)]` reports the agent's model and tool calls under the name `guide`.
3. `with observer.run():` groups the events into one run.
4. `show()` prints them.

How `approved_read` works. This is the whole function in `contextplay/integrations/deepagents.py`.

```python
def approved_read(observer: Observer, source: str, version: str, kind: str) -> None:
    """Record an explicitly approved file or memory version without capturing content."""
    if kind not in {"file", "memory"} or not label(source) or not label(version):
        raise ValueError("approved read requires a safe identity, version and supported kind")
    span = observer.new("read", kind)
    observer.emit(span, "deepagents", "framework_hook", "complete", source=source, native_event_id=version)
```

- `kind` must be `file` or `memory`. Anything else raises `ValueError`.
- `source` and `version` must be labels: short identifiers made of letters, digits and the characters `._:/@-`. Free text is rejected.
- The event stores `source` in its `source` field and `version` in its `native_event_id` field.
- The text that was read is never passed in. You pass a version. `digest(text)` changes when the text changes and does not reveal it.

Nothing calls `approved_read` for you. You place it where your code reads the source.

### 2.3 Run the RAG agent and read the events

```sh
.venv-deepagents/bin/python my-app/rag_observed.py
```

```text
Low tide is at 06:40.
model complete guide
read  complete search_notes > memory  source=tide-notes
tool  complete search_notes
model complete guide
```

![Terminal showing this command and its output](screenshots/term-ecb28ba0a6e7.png)

| Order | Event | Why it appears here |
| ---: | --- | --- |
| 1 | `model … guide` | The first model call finishes. It asked for `search_notes`. |
| 2 | `read … search_notes > memory` | Inside the tool, `approved_read` emits at once. The path shows it happened inside `search_notes`. The source is `tide-notes`. |
| 3 | `tool … search_notes` | The tool returns, so its event comes after the read it contains. |
| 4 | `model … guide` | The second model call finishes with the answer. |

Observation tells you that retrieval ran, which note was read and in what version. It does not hold the note's text or the question.

### 2.4 Compare an edit to how retrieved text is used

The call to edit is the second model call, the one that answers from the retrieved note. Its instruction says how to use that note. Save this as `my-app/rag_experiment.py`.

```python
"""Compare one edit to the instruction that tells the model how to use retrieved text."""

import re

from contextplay import Edit, Experiment

from rag_observed import run
from watch import count, report

RELEASE = {"answer": {"instruction": "Answer from the notes in one short sentence."}}
EDIT = Edit("answer", "instruction", "Quote the note and name its source.")
QUESTION = "When is low tide at North Pier?"
RETRIEVED = "[tide-notes] North Pier low tide is at 06:40."


def render(step, recipe, inputs):
    """Put the instruction, the question and the retrieved text into one request."""
    return {
        "system": recipe["instruction"],
        "user": f'Question: {inputs["question"]}\nNotes: {inputs["notes"]}',
    }


def infer(step, request):
    """Offline stand-in for a model. It understands two instructions."""
    source, text = re.search(r"Notes: \[(.+?)\] (.+)", request["user"]).groups()
    if "Quote the note" in request["system"]:
        return f'{source} says: "{text}"'
    return "Low tide is at " + re.search(r"\d\d:\d\d", text).group() + "."


def workflow(entry, invoke):
    """Run the real agent. The answering call goes through invoke with the retrieved text."""
    return run(entry, answer=lambda notes: invoke("answer", {"question": entry, "notes": notes}))


if __name__ == "__main__":
    experiment = Experiment(RELEASE, render, infer, workflow)
    saved = {"step": "answer", "inputs": {"question": QUESTION, "notes": RETRIEVED}}
    arms = experiment.run("prompt", EDIT, snapshot=saved, compare=True)
    report("prompt", arms)
    print("retrievals after prompt scope:", count("read"))
    arms = experiment.run("workflow", EDIT, entry=QUESTION, compare=True)
    report("workflow", arms)
    print("retrievals after workflow scope:", count("read"))
    request = arms["candidate"]["calls"][0]["request"]
    print("candidate system:", request["system"])
    print("candidate user:", request["user"].replace("\n", " | "))
```

1. `RELEASE` has one step, `answer`. Its instruction asks for one short sentence.
2. `EDIT` replaces that instruction with `Quote the note and name its source.`
3. `render` builds the request. The `user` part contains the question and the retrieved note. This is where retrieved text becomes context.
4. `infer` is the stand-in model. It reads the note out of the request. Under the baseline instruction it returns the time in a sentence. Under the candidate instruction it quotes the note and names its source.
5. `workflow` runs the real agent. The seam here passes a dictionary to `invoke`: the question and the retrieved note.
6. `RETRIEVED` is the saved input for prompt scope: the note text you approved for replay.

```sh
.venv-deepagents/bin/python my-app/rag_experiment.py
```

```text
prompt   baseline  ['answer'] visited=True -> Low tide is at 06:40.
prompt   candidate ['answer'] visited=True -> tide-notes says: "North Pier low tide is at 06:40."
retrievals after prompt scope: 0
workflow baseline  ['answer'] visited=True -> Low tide is at 06:40.
workflow candidate ['answer'] visited=True -> tide-notes says: "North Pier low tide is at 06:40."
retrievals after workflow scope: 2
candidate system: Quote the note and name its source.
candidate user: Question: When is low tide at North Pier? | Notes: [tide-notes] North Pier low tide is at 06:40.
```

![Terminal showing this command and its output](screenshots/term-54e23968cc17.png)

What this shows:

- The same retrieved note produces two different answers. The edit changed how the note is used, not which note was found.
- In prompt scope the retriever did not run: `retrievals after prompt scope: 0`. The note came from `RETRIEVED`.
- In workflow scope the retriever ran once per arm: `retrievals after workflow scope: 2`. Each arm asked the question, searched and answered.
- The last two lines print the candidate's request. The `user` part holds the retrieved note. The model receives it as context, next to the instruction. The `|` marks a line break.
- Both scopes give the same pair of answers, because the workflow retrieved the same note you saved.

**Limit.** The stand-in's first call, the one that asks for `search_notes`, follows `decide` and does not go through `invoke`. `Experiment` does not record it and cannot edit it.

## 3. Single agent with a single tool

The repository has this example: `deepagents/standalone/tools.py`. One deep agent has one tool, `read_tide_board`.

### 3.1 Read the single-tool source

```python
"""Check the North Pier tide board with a native function tool."""

import logging
from typing import Any

from langchain_core.language_models.fake_chat_models import FakeMessagesListChatModel
from langchain_core.messages import AIMessage, BaseMessage, ToolMessage
from langchain_core.outputs import ChatGeneration, ChatResult
from langchain_core.tools import tool
from deepagents import create_deep_agent
from langsmith import tracing_context


@tool
def read_tide_board(station: str) -> str:
    """Read the locally supplied low-tide time for a survey station."""
    return {"North Pier": "low tide at 06:40"}[station]


class SurveyModel(FakeMessagesListChatModel):
    """Request a native tool call, then phrase the reading returned by the tool."""

    def bind_tools(self, tools: Any, **kwargs: Any) -> "SurveyModel":
        """Accept the tool bindings for this fixed offline scenario."""
        return self

    def _generate(
        self,
        messages: list[BaseMessage],
        stop: list[str] | None = None,
        run_manager: Any = None,
        **kwargs: Any,
    ) -> ChatResult:
        latest = messages[-1]
        if isinstance(latest, ToolMessage):
            answer = AIMessage(content=f"North Pier: {latest.text}.")
        else:
            answer = AIMessage(content="", tool_calls=[{
                "name": "read_tide_board", "args": {"station": "North Pier"}, "id": "reading",
            }])
        return ChatResult(generations=[ChatGeneration(message=answer)])


def run() -> str:
    """Run the survey agent with its native tool loop."""
    survey = create_deep_agent(model=SurveyModel(responses=[]), tools=[read_tide_board])
    result = survey.invoke({"messages": [("user", "Check the tide at North Pier.")]})
    return result["messages"][-1].text


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    with tracing_context(enabled=False):
        logging.info("%s", run())
```

1. `@tool` turns `read_tide_board` into a tool. It looks the station up in a small dictionary.
2. `SurveyModel` is the offline model. Its `_generate` method looks at the last message.
3. On the first call the last message is the user's. The model returns an `AIMessage` with `tool_calls`: a request to run `read_tide_board` for `North Pier`.
4. The agent runs the tool and appends a `ToolMessage` holding `low tide at 06:40`.
5. On the second call the last message is that `ToolMessage`. The model answers with the reading in a sentence.
6. `create_deep_agent(model=..., tools=[read_tide_board])` adds your tool to the built-in ones.

```sh
.venv-deepagents/bin/python deepagents/standalone/tools.py
.venv-deepagents/bin/python scripts/observe.py deepagents deepagents/standalone/tools.py
```

```text
North Pier: low tide at 06:40.
North Pier: low tide at 06:40.
ContextPlay deepagents · complete · graph=1, model=2, tool=1 · dropped=0 · run <run id>
```

![Terminal showing this command and its output](screenshots/term-0d968baa6b8b.png)

The launcher counts two model calls and one tool call: ask, run, answer.

### 3.2 Add ContextPlay to the single-tool agent

Save this copy as `my-app/tool_observed.py`. Changed lines are marked as in step 1.3.

```python
"""deepagents/standalone/tools.py with ContextPlay added."""

import logging
from collections.abc import Callable
from typing import Any

from langchain_core.language_models.fake_chat_models import FakeMessagesListChatModel
from langchain_core.messages import AIMessage, BaseMessage, ToolMessage
from langchain_core.outputs import ChatGeneration, ChatResult
from langchain_core.tools import tool
from deepagents import create_deep_agent
from langsmith import tracing_context

from contextplay import digest  # observation
from contextplay.integrations.deepagents import approved_read  # observation
from contextplay.integrations.langchain import CaptureMiddleware  # observation
from watch import observer, show  # observation


@tool
def read_tide_board(station: str) -> str:
    """Read the locally supplied low-tide time for a survey station."""
    reading = {"North Pier": "low tide at 06:40"}[station]
    approved_read(observer, "tide-board", digest(reading), "memory")  # observation
    return reading


def phrase(reading: str) -> str:  # seam
    """The stand-in's answer: the reading in a sentence."""
    return f"North Pier: {reading}."


class SurveyModel(FakeMessagesListChatModel):
    """Request a native tool call, then phrase the reading returned by the tool."""

    answer: Callable[[str], str] = phrase  # seam

    def bind_tools(self, tools: Any, **kwargs: Any) -> "SurveyModel":
        """Accept the tool bindings for this fixed offline scenario."""
        return self

    def _generate(
        self,
        messages: list[BaseMessage],
        stop: list[str] | None = None,
        run_manager: Any = None,
        **kwargs: Any,
    ) -> ChatResult:
        latest = messages[-1]
        if isinstance(latest, ToolMessage):
            answer = AIMessage(content=self.answer(latest.text))  # seam
        else:
            answer = AIMessage(content="", tool_calls=[{
                "name": "read_tide_board", "args": {"station": "North Pier"}, "id": "reading",
            }])
        return ChatResult(generations=[ChatGeneration(message=answer)])


def run(request: str = "Check the tide at North Pier.", answer=phrase) -> str:  # seam
    """Run the survey agent with its native tool loop."""
    survey = create_deep_agent(
        model=SurveyModel(responses=[], answer=answer),  # seam
        tools=[read_tide_board],
        middleware=[CaptureMiddleware(observer, name="survey", framework="deepagents")],  # observation
    )
    with observer.run():  # observation
        result = survey.invoke({"messages": [("user", request)]})
    return result["messages"][-1].text


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    with tracing_context(enabled=False):
        logging.info("%s", run())
    show()  # observation
```

The observation lines:

1. Three imports: `digest`, `approved_read` and `CaptureMiddleware`.
2. Inside the tool, `approved_read(observer, "tide-board", digest(reading), "memory")` reports which version of the board was read.
3. `middleware=[CaptureMiddleware(observer, name="survey", framework="deepagents")]` reports the agent's calls.
4. `with observer.run():` and `show()` work as before.

The seam lines move the answer sentence into `phrase` and let `run` accept a different `answer` function.

### 3.3 Run the single-tool agent and read the events

```sh
.venv-deepagents/bin/python my-app/tool_observed.py
```

```text
North Pier: low tide at 06:40.
model complete survey
read  complete read_tide_board > memory  source=tide-board
tool  complete read_tide_board
model complete survey
```

![Terminal showing this command and its output](screenshots/term-e2ae24553203.png)

| Order | Event | Meaning |
| ---: | --- | --- |
| 1 | `model … survey` | The first model call finished. It asked for the tool. |
| 2 | `read … read_tide_board > memory` | Inside the tool, the board was read. Source `tide-board`. |
| 3 | `tool … read_tide_board` | The tool returned. |
| 4 | `model … survey` | The second model call wrote the answer. |

What observation records about a tool call: that it ran, its name, its status, how long it took and which model call asked for it. It does not record the argument `North Pier` or the result `low tide at 06:40`.

### 3.4 Compare an edit to the single-tool agent

The call to edit is the second model call, which turns the tool result into the answer. Save this as `my-app/tool_experiment.py`.

```python
"""Compare one edit to the single agent with a single tool."""

from contextplay import Edit, Experiment

from tool_observed import run
from watch import count, report

RELEASE = {"report": {"instruction": "Report the reading."}}
EDIT = Edit("report", "instruction", "Report the reading in capitals.")


def render(step, recipe, inputs):
    """Build the request for one step from its recipe and its input."""
    return {"system": recipe["instruction"], "user": inputs}


def infer(step, request):
    """Offline stand-in for a model. It understands one extra instruction."""
    text = f'North Pier: {request["user"]}.'
    return text.upper() if "in capitals" in request["system"] else text


def workflow(entry, invoke):
    """Run the real agent. The answering call goes through invoke with the tool result."""
    return run(entry, answer=lambda reading: invoke("report", reading))


if __name__ == "__main__":
    experiment = Experiment(RELEASE, render, infer, workflow)
    saved = {"step": "report", "inputs": "low tide at 06:40"}
    report("prompt", experiment.run("prompt", EDIT, snapshot=saved, compare=True))
    print("tool events after prompt scope:", count("tool"))
    arms = experiment.run("workflow", EDIT, entry="Check the tide at North Pier.", compare=True)
    report("workflow", arms)
    print("tool events after workflow scope:", count("tool"))
    print("candidate request:", arms["candidate"]["calls"][0]["request"])
```

1. `RELEASE` has one step, `report`, with the instruction `Report the reading.`
2. `EDIT` changes it to `Report the reading in capitals.`
3. `infer` is the stand-in model. It writes the sentence, in capitals when the instruction asks.
4. `workflow` runs the real agent. The answering call passes the tool result to `invoke`.
5. `saved` is the input for prompt scope: the tool result `low tide at 06:40`.

```sh
.venv-deepagents/bin/python my-app/tool_experiment.py
```

```text
prompt   baseline  ['report'] visited=True -> North Pier: low tide at 06:40.
prompt   candidate ['report'] visited=True -> NORTH PIER: LOW TIDE AT 06:40.
tool events after prompt scope: 0
workflow baseline  ['report'] visited=True -> North Pier: low tide at 06:40.
workflow candidate ['report'] visited=True -> NORTH PIER: LOW TIDE AT 06:40.
tool events after workflow scope: 2
candidate request: {'system': 'Report the reading in capitals.', 'user': 'low tide at 06:40'}
```

![Terminal showing this command and its output](screenshots/term-5ef09d25fc7a.png)

What this shows:

- The baseline is the original sentence. The candidate is the same sentence in capitals.
- Prompt scope ran no tool. The tool result came from `saved`.
- Workflow scope ran the tool again, once in each arm: two tool events. The tool result is not reused from an earlier run.
- The candidate request shows the tool result as the `user` part. A tool result is context for the call that follows it.

**Limit.** Because workflow scope runs tools again, a tool that sends, writes or charges does so once per arm. Use a test double for such a tool before you compare in workflow scope.

## 4. Single agent with multiple tools

Here one agent has two tools and uses both in order. The second tool needs the first tool's result. The repository has no file for this shape, so you write one.

### 4.1 Read the two-tool source

Save this as `my-app/two_tools_agent.py`.

```python
"""One agent, two tools: read the tide, then work out the gate window from it."""

from datetime import datetime, timedelta

from deepagents import create_deep_agent
from langchain_core.tools import tool

from standin import ScriptedModel

BOARD = {"North Pier": "low tide at 06:40"}


@tool
def read_tide_board(station: str) -> str:
    """Read the low-tide time for a survey station."""
    return BOARD[station]


@tool
def gate_window(low_tide: str) -> str:
    """Work out when the survey gate may be open: 30 minutes each side of low tide."""
    tide = datetime.strptime(low_tide, "%H:%M")
    start, end = tide - timedelta(minutes=30), tide + timedelta(minutes=30)
    return f"gate window {start:%H:%M} to {end:%H:%M}"


def decide(request: str, results: list[str]):
    """Pick the next tool from what is known so far."""
    if not results:
        return "read_tide_board", {"station": "North Pier"}
    if len(results) == 1:
        return "gate_window", {"low_tide": results[0][-5:]}
    return None


def answer(results: str) -> str:
    """The stand-in's answer: both tool results in one sentence."""
    return "North Pier: " + ", ".join(results.splitlines()) + "."


def run(request: str = "When may the North Pier gate open?", answer=answer) -> str:
    """Ask the agent a question that needs both tools."""
    agent = create_deep_agent(
        model=ScriptedModel(decide=decide, answer=answer),
        tools=[read_tide_board, gate_window],
        system_prompt="Report the tide and the gate window.",
    )
    result = agent.invoke({"messages": [("user", request)]})
    return result["messages"][-1].text


if __name__ == "__main__":
    print(run(), flush=True)
```

1. `read_tide_board` returns the low-tide reading for a station.
2. `gate_window` takes a time and returns the window from 30 minutes before to 30 minutes after.
3. `decide` is where the stand-in picks a tool. With no result it asks for the board. With one result it takes the last five characters, the time, and asks for the window. With two results it answers.
4. `answer` joins both tool results into one sentence.
5. `run` gives the agent both tools.

```sh
.venv-deepagents/bin/python my-app/two_tools_agent.py
```

```text
North Pier: low tide at 06:40, gate window 06:10 to 07:10.
```

![Terminal showing this command and its output](screenshots/term-c3851f7992be.png)

Three model calls ran: one to ask for each tool and one to answer. A real model chooses tools by reading their descriptions. This stand-in follows `decide`.

### 4.2 Add observation to the two-tool agent

Save this as `my-app/two_tools_observed.py`. It reuses the tools and rules from step 4.1. Three lines are added.

```python
"""two_tools_agent.py with ContextPlay observation added."""

from deepagents import create_deep_agent

from contextplay.integrations.langchain import CaptureMiddleware

from standin import ScriptedModel
from two_tools_agent import answer, decide, gate_window, read_tide_board
from watch import observer, show


def run(request: str = "When may the North Pier gate open?", answer=answer) -> str:
    """Ask the agent a question that needs both tools."""
    agent = create_deep_agent(
        model=ScriptedModel(decide=decide, answer=answer),
        tools=[read_tide_board, gate_window],
        system_prompt="Report the tide and the gate window.",
        middleware=[CaptureMiddleware(observer, name="survey", framework="deepagents")],  # added
    )
    with observer.run():  # added
        result = agent.invoke({"messages": [("user", request)]})
    return result["messages"][-1].text


if __name__ == "__main__":
    print(run())
    show()  # added
```

One `CaptureMiddleware` covers the whole agent, however many tools it has. You do not add anything per tool.

### 4.3 Run the two-tool agent and read the events

```sh
.venv-deepagents/bin/python my-app/two_tools_observed.py
```

```text
North Pier: low tide at 06:40, gate window 06:10 to 07:10.
model complete survey
tool  complete read_tide_board
model complete survey
tool  complete gate_window
model complete survey
```

![Terminal showing this command and its output](screenshots/term-522c4a138aeb.png)

| Order | Event | Meaning |
| ---: | --- | --- |
| 1 | `model … survey` | The agent asked for `read_tide_board`. |
| 2 | `tool … read_tide_board` | The board was read. |
| 3 | `model … survey` | The agent asked for `gate_window`. |
| 4 | `tool … gate_window` | The window was worked out. |
| 5 | `model … survey` | The agent answered. |

The events show which tool ran after which model call. That order is the agent's chain of decisions. There is no `read` event, because these tools do not call `approved_read`.

### 4.4 Compare an edit to the two-tool agent

The call to edit is the last one, which receives both tool results. Save this as `my-app/two_tools_experiment.py`.

```python
"""Compare one edit to the single agent with two tools."""

from contextplay import Edit, Experiment

from two_tools_observed import run
from watch import count, report

RELEASE = {"report": {"instruction": "Report the tide and the gate window."}}
EDIT = Edit("report", "instruction", "Report only the gate window.")
RESULTS = "low tide at 06:40\ngate window 06:10 to 07:10"


def render(step, recipe, inputs):
    """Build the request for one step from its recipe and its input."""
    return {"system": recipe["instruction"], "user": inputs}


def infer(step, request):
    """Offline stand-in for a model. It understands two instructions."""
    lines = request["user"].splitlines()
    if "only the gate window" in request["system"]:
        lines = lines[-1:]
    return "North Pier: " + ", ".join(lines) + "."


def workflow(entry, invoke):
    """Run the real agent. The answering call goes through invoke with both tool results."""
    return run(entry, answer=lambda results: invoke("report", results))


if __name__ == "__main__":
    experiment = Experiment(RELEASE, render, infer, workflow)
    saved = {"step": "report", "inputs": RESULTS}
    report("prompt", experiment.run("prompt", EDIT, snapshot=saved, compare=True))
    print("tool events after prompt scope:", count("tool"))
    arms = experiment.run("workflow", EDIT, entry="When may the North Pier gate open?", compare=True)
    report("workflow", arms)
    print("tool events after workflow scope:", count("tool"))
    print("candidate request:", arms["candidate"]["calls"][0]["request"])
```

1. `RELEASE` holds the instruction `Report the tide and the gate window.`
2. `EDIT` changes it to `Report only the gate window.`
3. `RESULTS` is the saved input for prompt scope: both tool results, one per line.
4. `infer` is the stand-in model. Under the candidate instruction it keeps only the last line.
5. `workflow` passes both tool results to `invoke`. The shared `ScriptedModel` hands every tool result to its `answer` function, not only the last one.

```sh
.venv-deepagents/bin/python my-app/two_tools_experiment.py
```

```text
prompt   baseline  ['report'] visited=True -> North Pier: low tide at 06:40, gate window 06:10 to 07:10.
prompt   candidate ['report'] visited=True -> North Pier: gate window 06:10 to 07:10.
tool events after prompt scope: 0
workflow baseline  ['report'] visited=True -> North Pier: low tide at 06:40, gate window 06:10 to 07:10.
workflow candidate ['report'] visited=True -> North Pier: gate window 06:10 to 07:10.
tool events after workflow scope: 4
candidate request: {'system': 'Report only the gate window.', 'user': 'low tide at 06:40\ngate window 06:10 to 07:10'}
```

![Terminal showing this command and its output](screenshots/term-9752c7f43d65.png)

What this shows:

- The candidate drops the tide reading from the answer. The instruction changed which tool result the answer uses.
- Both tool results are still in the candidate's request. The tools ran and returned the same text. Only the instruction differs.
- Prompt scope ran no tool. Workflow scope ran both tools in both arms: four tool events.
- The two scopes agree, because the saved input matches what the tools return.

**Limit.** The two tool-choosing calls follow `decide` and do not go through `invoke`. This comparison cannot show whether a new instruction would make a real model pick different tools.

## 5. Multiple agents with multiple tools

The last example is a team. A main agent, the dispatcher, has two subagents. The surveyor has the tide board tool. The gatekeeper has the gate window tool. The dispatcher has neither. It delegates through the built-in `task` tool.

The repository has two team files, and neither has this shape. `deepagents/standalone/team.py` runs two separate deep agents one after the other, with no `task` call and no subagent. The lesson `deepagents/team.py` has one subagent with one tool. This example extends the lesson's shape to two subagents, each with its own tool, so you write it yourself.

### 5.1 Read the team source

Save this as `my-app/team_agent.py`.

```python
"""A dispatcher with two subagents. Each subagent has its own tool."""

from datetime import datetime, timedelta

from deepagents import create_deep_agent
from langchain_core.tools import tool

from standin import ScriptedModel

BOARD = {"North Pier": "low tide at 06:40"}


@tool
def read_tide_board(station: str) -> str:
    """Read the low-tide time for a survey station."""
    return BOARD[station]


@tool
def gate_window(low_tide: str) -> str:
    """Work out when the survey gate may be open: 30 minutes each side of low tide."""
    tide = datetime.strptime(low_tide, "%H:%M")
    start, end = tide - timedelta(minutes=30), tide + timedelta(minutes=30)
    return f"{start:%H:%M} to {end:%H:%M}"


def surveyor_decide(request: str, results: list[str]):
    """The surveyor reads the board for the station it was given."""
    return None if results else ("read_tide_board", {"station": request})


def gatekeeper_decide(request: str, results: list[str]):
    """The gatekeeper works out the window for the time it was given."""
    return None if results else ("gate_window", {"low_tide": request})


def dispatcher_decide(request: str, results: list[str]):
    """The dispatcher delegates twice: first the reading, then the window."""
    if not results:
        return "task", {"subagent_type": "surveyor", "description": request}
    if len(results) == 1:
        return "task", {"subagent_type": "gatekeeper", "description": results[0]}
    return None


def survey(reading: str) -> str:
    """The surveyor's answer: only the time."""
    return reading[-5:]


def window(result: str) -> str:
    """The gatekeeper's answer: the window as the tool gave it."""
    return result


def dispatch(results: str) -> str:
    """The dispatcher's answer: the gate instruction."""
    time, span = results.splitlines()
    return f"Open the survey gate at {time}. Window: {span}."


def subagents(survey=survey, window=window) -> list[dict]:
    """Declare the two subagents as dictionaries."""
    return [
        {
            "name": "surveyor",
            "description": "Read the tide board for one station.",
            "system_prompt": "Read the board once, then return only the time.",
            "tools": [read_tide_board],
            "model": ScriptedModel(decide=surveyor_decide, answer=survey),
        },
        {
            "name": "gatekeeper",
            "description": "Work out the gate window for one low-tide time.",
            "system_prompt": "Use gate_window once, then return the window.",
            "tools": [gate_window],
            "model": ScriptedModel(decide=gatekeeper_decide, answer=window),
        },
    ]


def run(station: str = "North Pier", survey=survey, window=window, dispatch=dispatch) -> str:
    """Build the team and ask about one station."""
    dispatcher = create_deep_agent(
        model=ScriptedModel(decide=dispatcher_decide, answer=dispatch),
        system_prompt="Delegate the reading and the window, then write the gate instruction.",
        subagents=subagents(survey, window),
    )
    result = dispatcher.invoke({"messages": [("user", station)]})
    return result["messages"][-1].text


if __name__ == "__main__":
    print(run(), flush=True)
```

1. The two tools are the ones from example 4.
2. `surveyor_decide` and `gatekeeper_decide` are the subagents' rules. Each asks for its own tool once, using the text it was given.
3. `dispatcher_decide` is the main agent's rule. First it asks for `task` with `subagent_type` set to `surveyor`. Then it asks for `task` again, for the `gatekeeper`, and passes on the surveyor's answer. Then it answers.
4. `survey`, `window` and `dispatch` are the three final answers.
5. `subagents` declares each subagent as a dictionary: `name`, `description`, `system_prompt`, `tools` and `model`. Deep Agents builds a child agent from each dictionary.
6. `run` builds the dispatcher with `subagents=...` and no tools of its own.

```sh
.venv-deepagents/bin/python my-app/team_agent.py
.venv-deepagents/bin/python scripts/observe.py deepagents my-app/team_agent.py
```

```text
Open the survey gate at 06:40. Window: 06:10 to 07:10.
Open the survey gate at 06:40. Window: 06:10 to 07:10.
ContextPlay deepagents · complete · graph=1, model=7, tool=4 · dropped=0 · run <run id>
```

![Terminal showing this command and its output](screenshots/term-09bbb869730f.png)

Follow one run. The dispatcher starts the surveyor, which reads the board and answers `06:40`. The dispatcher starts the gatekeeper with `06:40`, which answers `06:10 to 07:10`. The dispatcher writes the instruction.

The launcher counts seven model calls and four tool calls. Two of the four are `task`. It reports `graph=1`, although three agents ran. Its profile counts a graph when Python enters the graph's `invoke` method. In this version of Deep Agents the `task` tool runs a compiled subagent through the graph's `stream` method, which the profile does not list. The launcher also cannot say which calls belong to which agent. Hooks can.

### 5.2 Add observation to the team

A `CaptureMiddleware` covers one agent. Each subagent is its own agent, so each needs its own. The hook `instrument` adds them for you. Save this as `my-app/team_observed.py`.

```python
"""team_agent.py with ContextPlay observation added."""

from deepagents import create_deep_agent

from contextplay.integrations.deepagents import instrument
from contextplay.integrations.langchain import CaptureMiddleware

from standin import ScriptedModel
from team_agent import dispatch, dispatcher_decide, subagents, survey, window
from watch import observer, show


def run(station: str = "North Pier", survey=survey, window=window, dispatch=dispatch) -> str:
    """Build the covered team and ask about one station."""
    children, coverage = instrument(observer, subagents(survey, window))  # added
    for child in coverage["children"]:  # added
        if child["coverage"] != "child_middleware":  # added
            raise ValueError(f'{child["name"]} is missing observation middleware')  # added
    dispatcher = create_deep_agent(
        model=ScriptedModel(decide=dispatcher_decide, answer=dispatch),
        system_prompt="Delegate the reading and the window, then write the gate instruction.",
        subagents=children,  # changed
        middleware=[CaptureMiddleware(observer, name="dispatcher", framework="deepagents")],  # added
    )
    with observer.run():  # added
        result = dispatcher.invoke({"messages": [("user", station)]})
    return result["messages"][-1].text


if __name__ == "__main__":
    print(run())
    show()  # added
```

1. `instrument(observer, subagents(survey, window))` takes the subagent dictionaries before the dispatcher is built. It returns copies with middleware added, and a coverage report.
2. The `for` loop reads the report and stops the run if any subagent is not covered.
3. `subagents=children` gives the dispatcher the covered copies.
4. `middleware=[CaptureMiddleware(observer, name="dispatcher", ...)]` covers the dispatcher itself. `instrument` covers children only.
5. `with observer.run():` and `show()` work as before.

How `instrument` works. This is the whole function in `contextplay/integrations/deepagents.py`.

```python
def instrument(
    observer: Observer, children: Sequence[Mapping[str, Any]],
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """Install distinct middleware on declarative children and report compiled gaps."""
    configured = []
    coverage = []
    names = set()
    for child in children:
        name = label(child.get("name"))
        if name is None or name in names:
            raise ValueError("each Deep Agents child must have a distinct stable name")
        names.add(name)
        copy = dict(child)
        mode = "missing_child_middleware"
        if "runnable" not in child:
            middleware = list(child.get("middleware", ()))
            if not any(isinstance(item, CaptureMiddleware) for item in middleware):
                middleware.insert(0, CaptureMiddleware(observer, name=name, framework="deepagents"))
            copy["middleware"] = middleware
            mode = "child_middleware"
        coverage.append({"name": name, "coverage": mode})
        configured.append(copy)
    return configured, {"capabilities": capabilities("deepagents"), "children": coverage}
```

- Each child needs a `name` that is a label and is not repeated. Otherwise the function raises `ValueError`.
- It copies each dictionary. Your originals are not modified.
- A child declared as a dictionary gets a `CaptureMiddleware` named after the child, placed first in its `middleware` list. If it already has one, it is left alone. Its coverage is `child_middleware`.
- A child with a `runnable` key was compiled into an agent before `instrument` saw it. Middleware cannot be added to it. Its coverage is `missing_child_middleware`.
- `instrument` never refuses to continue. It reports the gap, and your code decides. This example raises.

### 5.3 Run the team and read the events

```sh
.venv-deepagents/bin/python my-app/team_observed.py
```

```text
Open the survey gate at 06:40. Window: 06:10 to 07:10.
model complete dispatcher
model complete task > surveyor
tool  complete task > read_tide_board
model complete task > surveyor
tool  complete task
model complete dispatcher
model complete task > gatekeeper
tool  complete task > gate_window
model complete task > gatekeeper
tool  complete task
model complete dispatcher
```

![Terminal showing this command and its output](screenshots/term-db8a26c859f8.png)

| Order | Event | Meaning |
| ---: | --- | --- |
| 1 | `model … dispatcher` | The dispatcher asked for `task`, naming the surveyor. |
| 2 | `model … task > surveyor` | Inside `task`, the surveyor asked for its tool. |
| 3 | `tool … task > read_tide_board` | The surveyor's tool ran. |
| 4 | `model … task > surveyor` | The surveyor answered `06:40`. |
| 5 | `tool … task` | The first `task` returned, after everything inside it. |
| 6 | `model … dispatcher` | The dispatcher asked for `task` again, naming the gatekeeper. |
| 7 | `model … task > gatekeeper` | The gatekeeper asked for its tool. |
| 8 | `tool … task > gate_window` | The gatekeeper's tool ran. |
| 9 | `model … task > gatekeeper` | The gatekeeper answered with the window. |
| 10 | `tool … task` | The second `task` returned. |
| 11 | `model … dispatcher` | The dispatcher wrote the instruction. |

The counts match the launcher: seven model events and four tool events. The hooks add what the launcher could not: each call's agent, and the nesting under `task`.

### 5.4 Compare an edit through the team

This example has three answering calls, so the release has three steps. The edit targets the last one, the dispatcher. Save this as `my-app/team_experiment.py`.

```python
"""Compare one edit to the dispatcher of the team."""

from contextplay import Edit, Experiment

from team_observed import run
from watch import count, report

RELEASE = {
    "survey": {"instruction": "Return only the time."},
    "window": {"instruction": "Return the gate window."},
    "dispatch": {"instruction": "Open the survey gate"},
}
EDIT = Edit("dispatch", "instruction", "Close the survey gate")


def render(step, recipe, inputs):
    """Build the request for one step from its recipe and its input."""
    return {"system": recipe["instruction"], "user": inputs}


def infer(step, request):
    """Offline stand-in for three models, one per step."""
    if step == "survey":
        return request["user"][-5:]
    if step == "window":
        return request["user"]
    time, span = request["user"].splitlines()
    return f'{request["system"]} at {time}. Window: {span}.'


def workflow(entry, invoke):
    """Run the real team. Each answering call goes through invoke."""
    return run(
        entry,
        survey=lambda reading: invoke("survey", reading),
        window=lambda result: invoke("window", result),
        dispatch=lambda results: invoke("dispatch", results),
    )


if __name__ == "__main__":
    experiment = Experiment(RELEASE, render, infer, workflow)
    saved = {"step": "dispatch", "inputs": "06:40\n06:10 to 07:10"}
    report("prompt", experiment.run("prompt", EDIT, snapshot=saved, compare=True))
    print("events after prompt scope:", count("model"), "model,", count("tool"), "tool")
    arms = experiment.run("workflow", EDIT, entry="North Pier", compare=True)
    report("workflow", arms)
    print("events after workflow scope:", count("model"), "model,", count("tool"), "tool")
    for call in arms["candidate"]["calls"]:
        print(call["step"], "request:", call["request"])
```

1. `RELEASE` has a step for each agent's answer: `survey`, `window` and `dispatch`.
2. `EDIT` changes the dispatcher's instruction from `Open the survey gate` to `Close the survey gate`.
3. `infer` stands in for three models. For `dispatch` it joins the instruction, the time and the window.
4. `workflow` runs the real team and routes all three answers through `invoke`.
5. `saved` is the dispatcher's input for prompt scope: the two subagent answers, one per line. Each is a handoff, the value one step passes to the next.

```sh
.venv-deepagents/bin/python my-app/team_experiment.py
```

```text
prompt   baseline  ['dispatch'] visited=True -> Open the survey gate at 06:40. Window: 06:10 to 07:10.
prompt   candidate ['dispatch'] visited=True -> Close the survey gate at 06:40. Window: 06:10 to 07:10.
events after prompt scope: 0 model, 0 tool
workflow baseline  ['survey', 'window', 'dispatch'] visited=True -> Open the survey gate at 06:40. Window: 06:10 to 07:10.
workflow candidate ['survey', 'window', 'dispatch'] visited=True -> Close the survey gate at 06:40. Window: 06:10 to 07:10.
events after workflow scope: 14 model, 8 tool
survey request: {'system': 'Return only the time.', 'user': 'low tide at 06:40'}
window request: {'system': 'Return the gate window.', 'user': '06:10 to 07:10'}
dispatch request: {'system': 'Close the survey gate', 'user': '06:40\n06:10 to 07:10'}
```

![Terminal showing this command and its output](screenshots/term-f66f0d33a9ac.png)

What this shows:

- Prompt scope ran one step, `dispatch`, from the saved handoffs. No agent was built: zero events.
- Workflow scope ran the whole team in each arm. The steps list shows all three answers going through `invoke`, in order.
- Fourteen model events and eight tool events are two full runs of the team. Both subagents and both tools ran again in each arm.
- The three request lines are the candidate arm. Only the `dispatch` request carries the edit. The subagents' requests are the same as in the baseline.
- The dispatcher's `user` part is `06:40` and `06:10 to 07:10`. The subagents' answers are the dispatcher's context.

| | Prompt scope | Workflow scope |
| --- | --- | --- |
| Starts from | The saved handoffs `06:40` and `06:10 to 07:10` | The station name `North Pier` |
| Steps per arm | `dispatch` | `survey`, `window`, `dispatch` |
| Agents built | None | The dispatcher and both subagents |
| Tools run per arm | 0 | 4, of which 2 are `task` |
| Use it to | Try wording quickly | Confirm the edit holds through the team |

## Try it yourself

### Replay the repository's two-step chain with the launcher

The repository has one more standalone app, `deepagents/standalone/chain.py`. Two deep agents run one after the other: the first reads the time, the second writes `Open the survey gate at 06:40.` For this one shape the repository ships a launcher, `scripts/replay.py`, and a reviewed profile, `deepagents/standalone/replay.yaml`. The profile holds the approved inputs, the baseline instruction and a draft instruction. The planner approves the run and sets its budget, the number of model calls allowed.

```sh
.venv-deepagents/bin/python scripts/replay.py deepagents prompt --compare | grep -E '"(scope|budget|result|inferences|writer_request_sha256)"'
.venv-deepagents/bin/python scripts/replay.py deepagents workflow --compare | grep -E '"(scope|budget|result|inferences|writer_request_sha256)"'
```

```text
  "scope": "prompt",
  "budget": 2,
      "result": "Open the survey gate at 06:40.",
      "inferences": 1,
      "writer_request_sha256": "f5b04c4f147cc21220636c86870de9323748e88424d0450d1d5e5645e9099eeb",
      "result": "Close the survey gate at 06:40.",
      "inferences": 1,
      "writer_request_sha256": "1acb4611048c22e12907be3620c16a2ec945c1e311dbdbc51e4f39c29f108560",
  "scope": "workflow",
  "budget": 4,
      "result": "Open the survey gate at 06:40.",
      "inferences": 2,
      "writer_request_sha256": "f5b04c4f147cc21220636c86870de9323748e88424d0450d1d5e5645e9099eeb",
      "result": "Close the survey gate at 06:40.",
      "inferences": 2,
      "writer_request_sha256": "1acb4611048c22e12907be3620c16a2ec945c1e311dbdbc51e4f39c29f108560",
```

![Terminal showing this command and its output](screenshots/term-d0f35fb57eb0.png)

In each report the first result is the baseline and the second is the candidate. `inferences` counts model calls per arm: one in prompt scope, two in workflow scope. The `writer_request_sha256` digests match across the two scopes, so the second agent received the same request either way. `chain.py` was not edited. This launcher replays only apps with that two-call shape and a reviewed profile.

### Break the seam on purpose

What happens when a model call does not go through `invoke`? Save this as `my-app/bypass.py`.

```python
"""Show what happens when one model call does not go through invoke."""

from contextplay import Experiment

from team_experiment import EDIT, RELEASE, infer, render
from team_observed import run
from watch import report


def bypass(entry, invoke):
    """The dispatcher answers by itself. Only the two subagents use invoke."""
    return run(
        entry,
        survey=lambda reading: invoke("survey", reading),
        window=lambda result: invoke("window", result),
    )


arms = Experiment(RELEASE, render, infer, bypass).run(
    "workflow", EDIT, entry="North Pier", compare=True
)
report("workflow", arms)
```

```sh
.venv-deepagents/bin/python my-app/bypass.py
```

```text
workflow baseline  ['survey', 'window'] visited=False -> Open the survey gate at 06:40. Window: 06:10 to 07:10.
workflow candidate ['survey', 'window'] visited=False -> Open the survey gate at 06:40. Window: 06:10 to 07:10.
```

![Terminal showing this command and its output](screenshots/term-d4f17db8006c.png)

The dispatcher's model answered with the plain `dispatch` function. `Experiment` never saw that call. The candidate still says `Open`, the steps list has no `dispatch`, and no error is raised. `visited=False` is the only signal.

The same thing happens if you pass a real chat model straight to `create_deep_agent`. The model calls its provider directly, `invoke` is never called, and the edit never applies. To compare edits with a real model, keep a seam model in the agent and put the provider call in `infer`.

**Check.** After every workflow comparison, read `visited` on the candidate arm. If it is `False`, the two results tell you nothing about your edit.

### Run the repository's own hook lessons

The repository has four lesson files that use the same three hooks on a museum story. Each prints its answer and the kind of each event.

```sh
.venv-deepagents/bin/python deepagents/prompt.py
.venv-deepagents/bin/python deepagents/chain.py
.venv-deepagents/bin/python deepagents/tools.py
.venv-deepagents/bin/python deepagents/team.py
```

```text
Visitor information: Orbit opens at 10:30 in Hall B.
ContextPlay events: model
Visitor information: Orbit opens at 10:30 in Hall B.
ContextPlay events: model, model
Visitor information: Orbit opens at 10:30 in Hall B.
ContextPlay events: model, read, tool, model
Visitor information: Orbit opens at 10:30 in Hall B.
ContextPlay events: model, model, tool, model, tool, model
```

![Terminal showing this command and its output](screenshots/term-009374463801.png)

| Lesson | Hook to find in the file | Same shape as |
| --- | --- | --- |
| `deepagents/prompt.py` | `CaptureMiddleware(lesson.observer, name="writer", framework="deepagents")` | Example 1 |
| `deepagents/chain.py` | One `CaptureMiddleware` per agent, inside a loop over two steps | Two agents in a row |
| `deepagents/tools.py` | `approved_read(lesson.observer, "museum", digest(fact), "memory")` | Example 3 |
| `deepagents/team.py` | `instrument(lesson.observer, [...])` and the coverage check | Example 5 with one subagent |

Open each file and find the line. The event lists read the same way as yours. In the team lesson the six events are: the parent asks for `task`, the researcher asks for its tool, the tool runs, the researcher answers, `task` returns, the parent answers.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `ImportError: cannot import name 'create_deep_agent' from 'deepagents'` | Your script is saved in the examples root, so Python imports the local `deepagents` folder | Save the script in `my-app` and run it as `my-app/<file>.py` |
| `ModuleNotFoundError: No module named 'langchain.agents'` from a `python -c` command | The command ran in the examples root, so the local `langchain` folder was imported | Put the code in a file inside `my-app` and run the file |
| `ModuleNotFoundError: No module named 'contextplay'` | The command used `python3` and not the environment | Use `.venv-deepagents/bin/python` exactly as written |
| `ModuleNotFoundError: No module named 'watch'` or `'standin'` | A helper file is missing from `my-app` | Save both files from "Before you begin" |
| `Experiment refused.` from `scripts/replay.py` | `CONTEXTPLAY_PLANNER_EXECUTABLE` is not set in this terminal | Run the `export` line in "Before you begin" |
| `ValueError: unknown step or field` from `Experiment` | The `Edit` names a step or field that is not in the release | Use a step and field that exist in `RELEASE` |
| `ValueError: wrong selected step` from `Experiment` | In prompt scope, the `snapshot` step differs from the `Edit` step | Give both the same step name |
| `TypeError: incompatible field type` from `Experiment` | The `Edit` value has a different type from the field it replaces | Pass a string for a string field |
| Candidate equals baseline and `visited=False` | A model call did not go through `invoke` | Route that call through `invoke`, as in step 1.5 |

More help is in [troubleshooting](troubleshooting.md).

## What you learned

- A deep agent is a main agent loop with middleware, a virtual file system and subagents started through the `task` tool.
- `CaptureMiddleware(observer, name=..., framework="deepagents")` reports the model and tool calls of one agent, by name.
- `approved_read` reports which version of a source your code read. `instrument` covers subagents declared as dictionaries and reports the ones it cannot cover.
- Events are emitted when a call finishes, so an inner event appears before the outer event that contains it.
- Retrieved text and tool results are context: they appear in the request of the call that follows them.
- `Experiment` compares an edit when you supply a release, `render`, `infer` and a workflow that makes its answering calls through `invoke`.
- Prompt scope runs one call from a saved input and runs no tool. Workflow scope runs the whole agent, and every tool and subagent runs again in each arm.

| Example | Hooks used | Edited call | Baseline | Candidate |
| --- | --- | --- | --- | --- |
| 1. Simple prompt | `CaptureMiddleware` | `reminder` | Check the tide board before opening North Pier. | Reminder: Check the tide board before opening North Pier. |
| 2. RAG | `CaptureMiddleware`, `approved_read` | `answer` | Low tide is at 06:40. | tide-notes says: "North Pier low tide is at 06:40." |
| 3. One tool | `CaptureMiddleware`, `approved_read` | `report` | North Pier: low tide at 06:40. | NORTH PIER: LOW TIDE AT 06:40. |
| 4. Two tools | `CaptureMiddleware` | `report` | North Pier: low tide at 06:40, gate window 06:10 to 07:10. | North Pier: gate window 06:10 to 07:10. |
| 5. Team | `CaptureMiddleware`, `instrument` | `dispatch` | Open the survey gate at 06:40. Window: 06:10 to 07:10. | Close the survey gate at 06:40. Window: 06:10 to 07:10. |

**Limit.** Every model here is an offline stand-in, and each `infer` understands only the instructions written into it. Nothing on this page says anything about real model quality. Observation never enables replay by itself: each comparison needed the saved input or the entry you passed to `Experiment`. Calls that choose a tool follow a fixed rule and do not go through `invoke`, so they cannot be edited here. The seam forwards the last message or the tool results, not the agent's system prompt, history or tool list. A model call that does not go through `invoke` is invisible to `Experiment`. The launcher counts one graph for an agent with subagents.

The terms on this page are collected in the [glossary](glossary.md). More walkthroughs are in the [examples index](examples-index.md). New to ContextPlay? Start with the [introduction](intro.md).

## Next

- [Examples index](examples-index.md)
- [Create a workspace and replay from the command line](cli-workspace.md)
- [Tour the Studio click by click](studio.md)
- [All pages](README.md)

# Walk through LangChain end to end

**Beginner to advanced** · 120 minutes · Python 3.13, uv · offline

The North Pier tide board says low tide is at 06:40. A LangChain app reads readings like that one and writes messages for the survey team. The team keeps asking for different wording and different rules. How do you see what each model call does, change the context of one call, and compare the two answers, without rewriting the app?

This page answers that with five complete examples. You read each one as code, add ContextPlay to it line by line, and compare one edit.

| Example | What the app does | Model calls | Tool calls |
| --- | --- | ---: | ---: |
| [1. Simple prompt](#1-simple-prompt-one-model-call) | Writes a reminder | 1 | 0 |
| [2. RAG](#2-rag-answer-from-retrieved-notes) | Finds notes by keyword, answers from them | 1 | 0 |
| [3. One agent, one tool](#3-one-agent-with-one-tool) | Reads the tide board | 2 | 1 |
| [4. One agent, two tools](#4-one-agent-with-two-tools) | Reads the tide, then works out a gate time | 3 | 2 |
| [5. Two agents, four tools](#5-two-agents-with-four-tools) | A researcher hands readings to a writer | 6 | 4 |

Everything runs on your machine with synthetic data. Every model on this page is an offline stand-in: a Python function that returns a predictable answer. No account, key or network call is needed after the install.

## What you will do

- Write five LangChain apps and see **Reminder: check the tide board before opening North Pier.** grow into **Dispatch: Crew B opens the North Pier gate at 07:00. Wind 12 knots.**
- Add the ContextPlay hook, `CaptureMiddleware`, and read the events it records, from **event 1: model** up to ten events across two agents.
- Compare one edit in each app with the SDK's `Experiment` and read both answers, for example **Tide report: North Pier low tide at 06:40.** beside **Survey notice: North Pier low tide at 06:40.**
- See retrieved text arrive as context, and change how the model uses it.
- See that workflow scope runs tools again and prompt scope does not, including a case where that changes the answer: **gate opens 07:10** in one scope and **gate opens 07:00** in the other.

## Before you begin

Finish [setup](setup.md) first. You need `git` and `uv`, with Python 3.13 through uv. The planner from setup is used only once, in "Try it yourself".

Work in the root of your `contextplay-examples` clone for the whole page. Every command starts there.

Create the LangChain environment. The requirements file pins `langchain==1.7.0` and `langchain-core==1.9.5`. The last argument adds the ContextPlay SDK.

```sh
uv venv --python 3.13 .venv-langchain
uv pip install --python .venv-langchain/bin/python -r langchain/standalone/requirements.txt contextplay==0.1.0
```

Create a folder for the files you write on this page.

```sh
mkdir -p my-app
```

The folder matters. The examples repository has its own directory named `langchain/`. Python looks in a script's own folder first, so a script saved in the repository root would import that local directory in place of the installed LangChain package. A script in `my-app/` does not have that problem.

Always run scripts with `.venv-langchain/bin/python`, as the commands below do.

### Words used from the start

| Term | Meaning |
| --- | --- |
| Context | What a model call receives: an instruction, a system prompt, retrieved text, a tool result. |
| Observation | A record of metadata about calls: which calls ran, in what order, and how they ended. It holds no prompt text, tool results or answers. |
| Edit | A change to one field of the context of one call. |
| Replay | Running a call again with an edit applied. |
| Baseline | A run with the current context. |
| Candidate | A run with the edit applied. |
| Arm | One of those two runs. A comparison has a baseline arm and a candidate arm. |
| Scope | How much of the app a replay runs. Prompt scope runs one model call from a saved input. Workflow scope runs the whole app from its entry. |

### Save the shared helpers

All five examples share one small file. It holds the stand-in model, the observer and two functions that print results. Save this as `my-app/kit.py`.

```python
"""Shared helpers for the LangChain walkthrough: a stand-in model and two printers."""

from collections.abc import Callable
from types import SimpleNamespace
from typing import Any

from langchain_core.language_models.fake_chat_models import FakeMessagesListChatModel
from langchain_core.messages import AIMessage, BaseMessage, convert_to_openai_messages
from langchain_core.outputs import ChatGeneration, ChatResult

from contextplay.integrations import Observer


class StandInModel(FakeMessagesListChatModel):
    """Offline chat model. Its reply comes from a plain Python function, the brain."""

    brain: Callable[[list[dict]], dict]

    def bind_tools(self, tools: Any, **kwargs: Any) -> "StandInModel":
        return self

    def _generate(
        self,
        messages: list[BaseMessage],
        stop: list[str] | None = None,
        run_manager: Any = None,
        **kwargs: Any,
    ) -> ChatResult:
        reply = self.brain(convert_to_openai_messages(messages))
        return ChatResult(generations=[ChatGeneration(message=AIMessage(**reply))])


def rule(request: list[dict], key: str) -> str:
    """Read one 'key: value' rule from the system message, the first message of a request."""
    return request[0]["content"].split(f"{key}: ")[1].split(".")[0]


def tool_results(request: list[dict]) -> dict[str, str]:
    """Collect the tool results in a request, by tool name."""
    return {message["name"]: message["content"] for message in request if message["role"] == "tool"}


def call(name: str, **arguments: Any) -> dict:
    """Describe one tool request the way a chat model does."""
    return {"name": name, "args": arguments, "id": name}


# Observation: every event the hook reports lands in this list.
events: list[dict] = []
observer = Observer(SimpleNamespace(offer=lambda event: events.append(event) or True))


def print_events() -> None:
    """Print one line for each observation event received so far."""
    numbers = {event["invocation_id"]: number for number, event in enumerate(events, start=1)}
    for number, event in enumerate(events, start=1):
        parent = numbers.get(event.get("parent_id"), "none")
        digest = "yes" if "messages_digest" in event else "no"
        print(f"event {number}: {event['kind']:5} path={event['path']} status={event['status']} "
              f"parent={parent} messages_digest={digest}")


def print_arms(scope: str, arms: dict) -> None:
    """Print one line for each arm of a comparison: its calls and its last model reply."""
    for arm, data in arms.items():
        steps = [step["step"] for step in data["calls"]]
        reply = data["calls"][-1]["response"]
        last = reply["content"] or [(request["name"], request["args"]) for request in reply["tool_calls"]]
        print(f"{scope:8} {arm:9} calls={steps} visited={data['visited']} -> {last}")
```

Read it once now. Every example imports from it.

1. `StandInModel` is a LangChain chat model that never contacts a provider. It extends `FakeMessagesListChatModel`, a test model that ships with LangChain. When LangChain calls the model, `_generate` converts the messages to plain dictionaries with `convert_to_openai_messages`, passes them to the `brain` function, and wraps the reply in an `AIMessage`. Each example supplies its own `brain`.
2. `bind_tools` is the method LangChain calls to tell a model which tools exist. The stand-in ignores the list and returns itself.
3. `rule` reads one rule out of the system message. The instructions on this page end with rules such as `Start every answer with: Reminder`. A real model reads an instruction as language. The stand-in can only look for these fixed phrases, and that is enough to make its answer depend on the instruction.
4. `tool_results` collects the tool results a request holds, by tool name.
5. `call` builds one tool request: the tool's name, its arguments and an identifier.
6. `events` and `observer` are the observation side. An `Observer` needs a sink: any object with an `offer(event)` method. This sink appends each event to the `events` list.
7. `print_events` prints one line for each event: its kind, its path, its status, the event that caused it, and whether it carries a digest of the messages. A digest is a fingerprint computed from content. It lets you tell whether two contents are equal without storing them.
8. `print_arms` prints one line for each arm of a comparison: which calls ran, whether the edited call was reached, and the last model reply.

`kit.py` contains no ContextPlay hook and no edit. Those arrive in the examples.

## 1. Simple prompt: one model call

The smallest LangChain program fills a prompt and calls a model once. You start from the repository's own file, then write a version whose answer depends on its instruction.

### 1.1 Start from the repository's prompt file

The repository's simple prompt is `langchain/standalone/prompt.py`. Open it. This is the whole file.

```python
"""Draft a reminder for the North Pier low-tide survey."""

import logging

from langchain_core.language_models.fake_chat_models import FakeListChatModel
from langchain_core.prompts import ChatPromptTemplate
from langsmith import tracing_context


def run() -> str:
    """Render the prompt and return the model's reminder."""
    model = FakeListChatModel(responses=["Check the tide board before opening North Pier."])
    prompt = ChatPromptTemplate.from_template("Draft a reminder for {station}.")
    return (prompt | model).invoke({"station": "North Pier"}).text


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    with tracing_context(enabled=False):
        logging.info("%s", run())
```

1. `FakeListChatModel(responses=[...])` is an offline stand-in for a chat model. It returns the listed answer and contacts nothing.
2. `ChatPromptTemplate.from_template(...)` builds a prompt with one blank, `{station}`.
3. `prompt | model` is the LangChain pipe. It joins two parts into a chain: the output of the prompt becomes the input of the model.
4. `.invoke({"station": "North Pier"})` fills the blank and runs the chain once. `.text` reads the answer text from the message the model returns.
5. `tracing_context(enabled=False)` turns LangSmith tracing off for this run, even if your shell turns it on.

```sh
.venv-langchain/bin/python langchain/standalone/prompt.py
```

```text
Check the tide board before opening North Pier.
```

![Terminal showing this command and its output](screenshots/term-325f2eed8dfc.png)

The line is the stand-in's fixed answer. The file does not import ContextPlay.

The repository also has a lesson file, `langchain/prompt.py`, that makes one model call with the ContextPlay hook in place. It tells a second story, a museum guide. This is its `run` function.

```python
def run(lesson: Inputs) -> str:
    """A single model response with ContextPlay installed as middleware."""
    agent = create_agent(model=writer(lesson), middleware=[CaptureMiddleware(lesson.observer, name="writer")])
    result = agent.invoke({"messages": [{"role": "user", "content": lesson.fact}]})
    return result["messages"][-1].text
```

The model call sits inside `create_agent`, and the hook is the `middleware=[CaptureMiddleware(lesson.observer, name="writer")]` argument. Step 1.4 explains each part. The `lesson` object carries the observer and the stand-in for that file.

```sh
.venv-langchain/bin/python langchain/prompt.py
```

```text
Visitor information: Orbit opens at 10:30 in Hall B.
ContextPlay events: model
```

![Terminal showing this command and its output](screenshots/term-d91ca930d901.png)

The second line lists the kind of each event the hook recorded: one model call.

The standalone file fits this example with one gap. Its stand-in returns the same sentence whatever the prompt says, so no edit to the prompt can change the answer. The version you write next keeps the same pipe and uses a stand-in that reads its instruction.

### 1.2 Read the reminder code

Save this as `my-app/reminder.py`.

```python
"""Example 1: one prompt, one model call."""

from kit import StandInModel, rule
from langchain_core.prompts import ChatPromptTemplate
from langsmith import tracing_context

INSTRUCTION = "Write a one-line reminder for the station. Start every answer with: Reminder"
STATION = "North Pier"


def brain(request: list[dict]) -> dict:
    """Stand-in for the model: follow the opening rule, then name the station."""
    opening = rule(request, "Start every answer with")
    station = request[-1]["content"]
    return {"content": f"{opening}: check the tide board before opening {station}."}


def run(station: str = STATION) -> str:
    """Fill the prompt and call the model once."""
    model = StandInModel(responses=[], brain=brain)
    prompt = ChatPromptTemplate.from_messages([("system", INSTRUCTION), ("user", "{station}")])
    return (prompt | model).invoke({"station": station}).text


if __name__ == "__main__":
    with tracing_context(enabled=False):
        print(run())
```

1. `INSTRUCTION` is the context of the model call. It ends with the rule the stand-in follows.
2. `brain` is the stand-in's behavior. It receives the request as a list of messages. It reads the opening words from the system message, which is first, and the station from the user message, which is last.
3. `ChatPromptTemplate.from_messages([...])` builds a prompt with two messages. The system message is the instruction. The user message has one blank, `{station}`.
4. `prompt | model` is the same pipe as in the repository file.
5. `.invoke({"station": station})` fills the blank and runs the chain once.

### 1.3 Run the reminder

```sh
.venv-langchain/bin/python my-app/reminder.py
```

```text
Reminder: check the tide board before opening North Pier.
```

![Terminal showing this command and its output](screenshots/term-92668118f6b3.png)

The answer opens with **Reminder**, taken from the instruction, and names the station from the user message. The file does not import ContextPlay.

### 1.4 Add observation to the reminder

The ContextPlay hook for LangChain is `CaptureMiddleware`. Middleware is LangChain's name for code that wraps each model call and each tool call of an agent. An agent is built with `create_agent`. A bare pipe has no place for middleware, so the observed version makes the same model call through an agent that has no tools.

Save this as `my-app/reminder_observed.py`. The comments on the right mark every line that differs from `reminder.py`.

```python
"""Example 1 with observation: the model call now runs inside an agent with the hook."""

from kit import StandInModel, observer, print_events                      # changed
from langchain.agents import create_agent                                 # added
from langsmith import tracing_context
from reminder import INSTRUCTION, STATION, brain

from contextplay.integrations.langchain import CaptureMiddleware          # added


def run(station: str = STATION) -> str:
    """Call the model once, through an agent that has no tools."""
    model = StandInModel(responses=[], brain=brain)
    agent = create_agent(                                                 # added
        model=model,
        system_prompt=INSTRUCTION,
        middleware=[CaptureMiddleware(observer, name="reminder")],
    )
    with observer.run():                                                  # added
        result = agent.invoke({"messages": [("user", station)]})
    return result["messages"][-1].text


if __name__ == "__main__":
    with tracing_context(enabled=False):
        print(run())
    print_events()                                                        # added
```

| Marked line | What it does |
| --- | --- |
| `from kit import ... observer, print_events` | Brings in the observer and the event printer from `kit.py`. |
| `from langchain.agents import create_agent` | The agent builder. |
| `from contextplay.integrations.langchain import CaptureMiddleware` | The hook. This is the only ContextPlay import. |
| `agent = create_agent(...)` | Replaces `prompt \| model`. `system_prompt=INSTRUCTION` sends the instruction as the first message, as the prompt template did. `middleware=[CaptureMiddleware(observer, name="reminder")]` attaches the hook and labels this agent's calls `reminder`. |
| `with observer.run():` | Gives every event inside the block one shared run identifier. |
| `print_events()` | Prints what the sink received. |

`CaptureMiddleware` takes three arguments.

| Argument | Default | Meaning |
| --- | --- | --- |
| `observer` | required | The `Observer` that receives the events. |
| `name` | `"agent"` | A label for this agent. It becomes the `path` of its model events. |
| `framework` | `"langchain"` | The value written to each event's `framework` field. |

```sh
.venv-langchain/bin/python my-app/reminder_observed.py
```

```text
Reminder: check the tide board before opening North Pier.
event 1: model path=['reminder'] status=complete parent=none messages_digest=yes
```

![Terminal showing this command and its output](screenshots/term-c08850f579af.png)

The first line is the app's answer, unchanged. The second line is the one event the hook recorded.

| Part | Meaning |
| --- | --- |
| `model` | The kind of call. The hook records `model` and `tool` events. |
| `path=['reminder']` | The `name` you gave the hook. |
| `status=complete` | The call ended without an error. The other values the hook writes are `error` and `cancelled`. |
| `parent=none` | No other event caused this call. |
| `messages_digest=yes` | The event carries a digest of the messages the model received. It does not carry the messages. |

The full event has these fields: `format`, `id`, `run_id`, `invocation_id`, `attempt`, `framework`, `kind`, `boundary`, `fidelity`, `path`, `status`, `duration_ms` and `messages_digest`. `fidelity` is `metadata`. None of the fields holds the prompt or the answer.

**Limit.** Observation tells you what ran. Observation never enables replay by itself: replay needs approved inputs and a way to rebuild the request. The next step adds both.

### 1.5 Compare an edit to the reminder instruction

Now change the instruction from `Start every answer with: Reminder` to `Start every answer with: Safety notice` and compare the answers. The tool for this is the SDK class `Experiment`. It needs four things from you.

| You give it | What it is |
| --- | --- |
| A release | The current, approved context as a dictionary: one entry for each step, one field for each piece of context. A step is one named model call. |
| `render(step, recipe, inputs)` | A function that builds the request for one model call from the step's context, called the recipe, and the call's input. |
| `infer(step, request)` | A function that sends one request to the model and returns the reply. |
| `workflow(entry, invoke)` | Your app. It must make every model call through `invoke(step, inputs)`. |

`Experiment` controls the context by controlling what `render` receives. In the baseline arm, `render` gets the release. In the candidate arm, it gets the release with your edit applied. Your `workflow` code is identical in both arms.

Save this as `my-app/reminder_compare.py`.

```python
"""Example 1 with a comparison: edit the instruction, keep the code."""

from typing import Any

from kit import StandInModel, events, observer, print_arms
from langchain.agents import create_agent
from langsmith import tracing_context
from reminder import INSTRUCTION, STATION, brain

from contextplay import Edit, Experiment
from contextplay.integrations.langchain import CaptureMiddleware

RELEASE = {"reminder": {"instruction": INSTRUCTION}}
EDIT = Edit(
    "reminder",
    "instruction",
    "Write a one-line reminder for the station. Start every answer with: Safety notice",
)


def render(step: str, recipe: dict[str, Any], inputs: list[dict]) -> list[dict]:
    """Build the request for one model call: the instruction first, then the messages."""
    return [{"role": "system", "content": recipe["instruction"]}, *inputs]


def infer(step: str, request: list[dict]) -> dict:
    """Send one request to the model. Here the model is the stand-in brain."""
    return brain(request)


def workflow(entry: str, invoke: Any) -> str:
    """The app from reminder_observed.py. Its model call goes through invoke."""
    model = StandInModel(responses=[], brain=lambda messages: invoke("reminder", messages))
    agent = create_agent(model=model, middleware=[CaptureMiddleware(observer, name="reminder")])
    with observer.run():
        result = agent.invoke({"messages": [("user", entry)]})
    return result["messages"][-1].text


if __name__ == "__main__":
    experiment = Experiment(RELEASE, render, infer, workflow)
    saved = {"step": "reminder", "inputs": [{"role": "user", "content": STATION}]}
    with tracing_context(enabled=False):
        arms = experiment.run("prompt", EDIT, snapshot=saved, compare=True)
        print_arms("prompt", arms)
        print("candidate request:", arms["candidate"]["calls"][0]["request"])
        print("events after prompt scope:", len(events))
        full = experiment.run("workflow", EDIT, entry=STATION, compare=True)
        print_arms("workflow", full)
        print("events after workflow scope:", len(events))
```

1. `RELEASE` has one step, `reminder`, with one field, `instruction`. It reuses the text from `reminder.py`.
2. `EDIT` is `Edit(step, field, value)`: replace the `instruction` field of the `reminder` step.
3. `render` puts the instruction in front of the messages. The result is the full request.
4. `infer` is the model. Here it calls the same `brain` as before.
5. `workflow` is the app from step 1.4 with two changes. The model's `brain` now calls `invoke("reminder", messages)`, which runs `render` and then `infer`. The agent no longer gets `system_prompt=`, because `render` adds the instruction. If a copy stayed in `create_agent`, it would keep the baseline wording in both arms.
6. `saved` is the saved input for prompt scope: the step to run and the messages that call receives. Here that is one user message.
7. `experiment.run("prompt", EDIT, snapshot=saved, compare=True)` runs prompt scope. `compare=True` adds the baseline arm.
8. `experiment.run("workflow", EDIT, entry=STATION, compare=True)` runs workflow scope from the entry, the station name.

```sh
.venv-langchain/bin/python my-app/reminder_compare.py
```

```text
prompt   baseline  calls=['reminder'] visited=True -> Reminder: check the tide board before opening North Pier.
prompt   candidate calls=['reminder'] visited=True -> Safety notice: check the tide board before opening North Pier.
candidate request: [{'role': 'system', 'content': 'Write a one-line reminder for the station. Start every answer with: Safety notice'}, {'role': 'user', 'content': 'North Pier'}]
events after prompt scope: 0
workflow baseline  calls=['reminder'] visited=True -> Reminder: check the tide board before opening North Pier.
workflow candidate calls=['reminder'] visited=True -> Safety notice: check the tide board before opening North Pier.
events after workflow scope: 2
```

![Terminal showing this command and its output](screenshots/term-3f06bae7365b.png)

| Line | Meaning |
| --- | --- |
| `prompt baseline` | One call to the `reminder` step with the release. The answer opens with **Reminder**. |
| `prompt candidate` | The same call with the edit. The answer opens with **Safety notice**. `visited=True` means the edited step ran in this arm. |
| `candidate request` | The exact request the candidate's model call received. The edited instruction is in it. |
| `events after prompt scope: 0` | Prompt scope called `render` and `infer` directly. The agent did not run, so the hook recorded nothing. |
| `workflow baseline`, `workflow candidate` | The whole app ran once for each arm. The same two answers. |
| `events after workflow scope: 2` | The agent ran twice, once for each arm, and the hook recorded one model event each time. |

With one model call, the two scopes give the same answers. They differ in what runs: prompt scope runs one call from a saved input, and workflow scope runs your app. The later examples make that difference visible.

`reminder.py` did not change, and `workflow` has no branch for the candidate. The only difference between the arms is the recipe that `render` received.

## 2. RAG: answer from retrieved notes

RAG stands for retrieval-augmented generation. The app first retrieves text that matches the question, then gives that text to the model with the question. The retrieved text is context: the model receives it and answers from it.

This example keeps four synthetic notes in a list and retrieves by counting shared words. There is no vector database, no embedding model and no network call. The repository has no RAG file, so you write this one.

### 2.1 Read the RAG code

Save this as `my-app/rag.py`.

```python
"""Example 2: retrieve notes with a keyword search, then answer from them."""

import re

from kit import StandInModel, rule
from langchain_core.prompts import ChatPromptTemplate
from langsmith import tracing_context

NOTES = [
    "North Pier low tide is at 06:40.",
    "The North Pier survey gate opens 20 minutes after low tide.",
    "South Quay low tide is at 07:15.",
    "The harbour office closes at 17:00.",
]
INSTRUCTION = "Answer the question from the notes. Notes to quote: first. Start every answer with: From the notes"
QUESTION = "When does the North Pier gate open?"


def words(text: str) -> set[str]:
    """Split text into lower-case words."""
    return set(re.findall(r"[a-z]+", text.lower()))


def retrieve(question: str, limit: int = 2) -> list[str]:
    """Keyword retriever: return the notes that share the most words with the question."""
    ranked = sorted(NOTES, key=lambda note: len(words(question) & words(note)), reverse=True)
    return ranked[:limit]


def user_message(notes: list[str], question: str) -> str:
    """Put the retrieved notes and the question into one message."""
    return "Notes:\n" + "\n".join(f"- {note}" for note in notes) + f"\nQuestion: {question}"


def brain(request: list[dict]) -> dict:
    """Stand-in for the model: quote the first note or all notes, as the instruction says."""
    notes = [line[2:] for line in request[-1]["content"].splitlines() if line.startswith("- ")]
    quoted = notes[:1] if rule(request, "Notes to quote") == "first" else notes
    return {"content": f"{rule(request, 'Start every answer with')}: {' '.join(quoted)}"}


def run(question: str = QUESTION) -> str:
    """Retrieve, build the prompt, call the model once."""
    notes = retrieve(question)
    model = StandInModel(responses=[], brain=brain)
    prompt = ChatPromptTemplate.from_messages([("system", INSTRUCTION), ("user", "{message}")])
    return (prompt | model).invoke({"message": user_message(notes, question)}).text


if __name__ == "__main__":
    with tracing_context(enabled=False):
        print("retrieved:", retrieve(QUESTION))
        print(run())
```

1. `NOTES` is the document set: four short sentences.
2. `INSTRUCTION` has two rules. `Notes to quote: first` tells the stand-in how to use the retrieved notes. `Start every answer with: From the notes` sets the opening.
3. `words` splits a text into lower-case words.
4. `retrieve` is the retriever. It ranks the notes by how many words each shares with the question and returns the top two. It is ordinary Python, not a model call.
5. `user_message` writes the retrieved notes as a bulleted list, followed by the question. This is how the retrieved text enters the model's context.
6. `brain` reads the notes back out of the user message. If the instruction says `first`, it quotes the first note. Otherwise it quotes all of them.
7. `run` retrieves, builds the prompt and calls the model once through the same pipe as example 1.

### 2.2 Run the RAG app

```sh
.venv-langchain/bin/python my-app/rag.py
```

```text
retrieved: ['The North Pier survey gate opens 20 minutes after low tide.', 'North Pier low tide is at 06:40.']
From the notes: The North Pier survey gate opens 20 minutes after low tide.
```

![Terminal showing this command and its output](screenshots/term-af7d3161ede9.png)

The first line shows what the retriever returned for the question `When does the North Pier gate open?`. The gate note shares four words with the question and the tide note shares two, so they rank first and second. The second line is the answer: the opening words, then the first note only.

### 2.3 Add observation to the RAG app

Save this as `my-app/rag_observed.py`.

```python
"""Example 2 with observation: one event for the retrieval, one for the model call."""

from kit import StandInModel, observer, print_events                      # changed
from langchain.agents import create_agent                                 # added
from langsmith import tracing_context
from rag import INSTRUCTION, QUESTION, brain, retrieve, user_message

from contextplay.integrations.langchain import CaptureMiddleware          # added


def run(question: str = QUESTION) -> str:
    """Retrieve, then call the model once through an agent that has no tools."""
    model = StandInModel(responses=[], brain=brain)
    agent = create_agent(                                                 # added
        model=model,
        system_prompt=INSTRUCTION,
        middleware=[CaptureMiddleware(observer, name="answer")],
    )
    with observer.run():                                                  # added
        with observer.observed("langchain", "read", "notes"):             # added
            notes = retrieve(question)
        result = agent.invoke({"messages": [("user", user_message(notes, question))]})
    return result["messages"][-1].text


if __name__ == "__main__":
    with tracing_context(enabled=False):
        print(run())
    print_events()                                                        # added
```

The marked lines match example 1, with one new line.

| Marked line | What it does |
| --- | --- |
| `agent = create_agent(...)` | The model call, through an agent with the hook named `answer`. |
| `with observer.run():` | One run identifier for the retrieval and the model call. |
| `with observer.observed("langchain", "read", "notes"):` | Records the retrieval. `CaptureMiddleware` sees model and tool calls only, and the retriever is neither. `observer.observed(framework, kind, name)` records one event around any block of code. `read` is the kind for fetching data. |

```sh
.venv-langchain/bin/python my-app/rag_observed.py
```

```text
From the notes: The North Pier survey gate opens 20 minutes after low tide.
event 1: read  path=['notes'] status=complete parent=none messages_digest=no
event 2: model path=['answer'] status=complete parent=none messages_digest=yes
```

![Terminal showing this command and its output](screenshots/term-b019ee4dfd32.png)

| Event | Meaning |
| --- | --- |
| `event 1: read path=['notes']` | The retrieval ran and ended without an error. The event has no digest and does not say which notes came back. |
| `event 2: model path=['answer']` | The model call. Its digest covers the instruction and the user message, which includes the retrieved notes. |

### 2.4 Compare an edit to how the notes are used

The edit changes one rule in the instruction, from `Notes to quote: first` to `Notes to quote: all`. The retriever and the notes stay the same. Save this as `my-app/rag_compare.py`.

```python
"""Example 2 with a comparison: edit how the model uses the retrieved notes."""

from typing import Any

from kit import StandInModel, events, observer, print_arms
from langchain.agents import create_agent
from langsmith import tracing_context
from rag import INSTRUCTION, QUESTION, brain, retrieve, user_message

from contextplay import Edit, Experiment
from contextplay.integrations.langchain import CaptureMiddleware

RELEASE = {"answer": {"instruction": INSTRUCTION}}
EDIT = Edit(
    "answer",
    "instruction",
    "Answer the question from the notes. Notes to quote: all. Start every answer with: From the notes",
)


def render(step: str, recipe: dict[str, Any], inputs: list[dict]) -> list[dict]:
    """Build the request: the instruction first, then the message that holds the notes."""
    return [{"role": "system", "content": recipe["instruction"]}, *inputs]


def infer(step: str, request: list[dict]) -> dict:
    """Send one request to the model. Here the model is the stand-in brain."""
    return brain(request)


def workflow(entry: str, invoke: Any) -> str:
    """The app from rag_observed.py. Retrieval is unchanged. The model call goes through invoke."""
    model = StandInModel(responses=[], brain=lambda messages: invoke("answer", messages))
    agent = create_agent(model=model, middleware=[CaptureMiddleware(observer, name="answer")])
    with observer.run():
        with observer.observed("langchain", "read", "notes"):
            notes = retrieve(entry)
        result = agent.invoke({"messages": [("user", user_message(notes, entry))]})
    return result["messages"][-1].text


if __name__ == "__main__":
    experiment = Experiment(RELEASE, render, infer, workflow)
    with tracing_context(enabled=False):
        full = experiment.run("workflow", EDIT, entry=QUESTION, compare=True)
        print_arms("workflow", full)
        print("events after workflow scope:", ", ".join(event["kind"] for event in events))

        # The saved input: the message, with its retrieved notes, from the baseline arm.
        saved = {"step": "answer", "inputs": full["baseline"]["calls"][0]["inputs"]}
        single = experiment.run("prompt", EDIT, snapshot=saved, compare=True)
        print_arms("prompt", single)
        print("events after prompt scope:", len(events))

    for message in full["candidate"]["calls"][0]["request"]:
        print(f"candidate request, {message['role']}: {message['content']!r}")
```

1. `RELEASE` and `EDIT` name one step, `answer`, and its `instruction` field.
2. `render` and `infer` are the same as in example 1.
3. `workflow` is `rag_observed.py` with the model routed through `invoke`. The retrieval lines are untouched: retrieval is part of your app, so workflow scope runs it.
4. Workflow scope runs first this time. The saved input for prompt scope is then taken from it: `full["baseline"]["calls"][0]["inputs"]` is the message, with its retrieved notes, that the model call received in the baseline arm.
5. The last loop prints the candidate's request, one message at a time.

```sh
.venv-langchain/bin/python my-app/rag_compare.py
```

```text
workflow baseline  calls=['answer'] visited=True -> From the notes: The North Pier survey gate opens 20 minutes after low tide.
workflow candidate calls=['answer'] visited=True -> From the notes: The North Pier survey gate opens 20 minutes after low tide. North Pier low tide is at 06:40.
events after workflow scope: read, model, read, model
prompt   baseline  calls=['answer'] visited=True -> From the notes: The North Pier survey gate opens 20 minutes after low tide.
prompt   candidate calls=['answer'] visited=True -> From the notes: The North Pier survey gate opens 20 minutes after low tide. North Pier low tide is at 06:40.
events after prompt scope: 4
candidate request, system: 'Answer the question from the notes. Notes to quote: all. Start every answer with: From the notes'
candidate request, user: 'Notes:\n- The North Pier survey gate opens 20 minutes after low tide.\n- North Pier low tide is at 06:40.\nQuestion: When does the North Pier gate open?'
```

![Terminal showing this command and its output](screenshots/term-d03de99418cf.png)

| Line | Meaning |
| --- | --- |
| `workflow baseline` | The app retrieved two notes and the model quoted the first. |
| `workflow candidate` | The app retrieved the same two notes and the model quoted both. The edit changed how the retrieved text is used, not what was retrieved. |
| `events after workflow scope: read, model, read, model` | The retriever ran in each arm, and so did the model. |
| `prompt baseline`, `prompt candidate` | One model call for each arm from the saved input. The same two answers. |
| `events after prompt scope: 4` | Still four. In prompt scope the retriever did not run. The notes came from the saved input. |
| `candidate request, system` | The edited instruction. |
| `candidate request, user` | The retrieved notes and the question. This is the proof that retrieved text is context: it is inside the request the model received. |

**Limit.** Prompt scope freezes the retrieved notes. If an edit should change what is retrieved, only workflow scope can show it, and only if the retriever reads that context. This retriever does not.

## 3. One agent with one tool

An agent is a loop. The model may ask for a tool. LangChain runs the tool and adds the result to the conversation. The model then sees the result and either asks for another tool or answers.

### 3.1 Start from the repository's tool file

The repository's single-tool agent is `langchain/standalone/tools.py`. This is the whole file.

```python
"""Check the North Pier tide board with a native function tool."""

import logging
from typing import Any

from langchain_core.language_models.fake_chat_models import FakeMessagesListChatModel
from langchain_core.messages import AIMessage, BaseMessage, ToolMessage
from langchain_core.outputs import ChatGeneration, ChatResult
from langchain_core.tools import tool
from langchain.agents import create_agent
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
    survey = create_agent(model=SurveyModel(responses=[]), tools=[read_tide_board])
    result = survey.invoke({"messages": [("user", "Check the tide at North Pier.")]})
    return result["messages"][-1].text


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    with tracing_context(enabled=False):
        logging.info("%s", run())
```

1. `@tool` turns `read_tide_board` into a LangChain tool. The function's docstring becomes the tool's description. The data is a fixed dictionary.
2. `SurveyModel` is the offline model. `bind_tools` is the method LangChain calls to tell a model which tools exist. This model ignores the list and returns itself.
3. `_generate` is the model's whole policy. If the last message is a tool result, a `ToolMessage`, it writes the final answer from it. Otherwise it asks for `read_tide_board`.
4. `tool_calls=[{...}]` is how a model asks for a tool: a name, the arguments and an identifier.
5. `create_agent(model=..., tools=[...])` builds the agent loop from a model and a list of tools.
6. `survey.invoke(...)` runs the loop. The result holds every message of the conversation, and the last one is the answer.

```sh
.venv-langchain/bin/python langchain/standalone/tools.py
```

```text
North Pier: low tide at 06:40.
```

![Terminal showing this command and its output](screenshots/term-af1678c2c492.png)

The model ran twice. On the first turn it asked for the tool. LangChain ran `read_tide_board("North Pier")` and added `low tide at 06:40` to the conversation. On the second turn the model put `North Pier:` in front of that result.

The lesson file `langchain/tools.py` is the same kind of agent with the hook in place. This is its `run` function.

```python
def run(lesson: Inputs) -> str:
    """LangChain runs lookup and sends its ToolMessage back to the model."""
    agent = create_agent(
        model=use_tool(lesson, "lookup", {"exhibit": lesson.exhibit}),
        tools=[catalog_tool(lesson)],
        middleware=[CaptureMiddleware(lesson.observer, name="guide")],
    )
    result = agent.invoke({"messages": [{"role": "user", "content": lesson.exhibit}]})
    return result["messages"][-1].text
```

`use_tool` builds a stand-in with the same two-turn policy, and `catalog_tool` builds a `lookup` tool. The hook is again one `middleware=[...]` argument, here named `guide`.

```sh
.venv-langchain/bin/python langchain/tools.py
```

```text
Visitor information: Orbit opens at 10:30 in Hall B.
ContextPlay events: model, tool, model
```

![Terminal showing this command and its output](screenshots/term-3221f6a933dd.png)

Three events in the order the calls ended: the model turn that asked for `lookup`, the tool, and the model turn that wrote the answer.

The standalone agent has no system prompt, and its stand-in writes the same answer every time. The version you write next is the same agent with a system prompt that the stand-in follows, so there is context to edit.

### 3.2 Read the tide agent code

Save this as `my-app/tide_agent.py`.

```python
"""Example 3: one agent with one tool."""

from kit import StandInModel, call, rule, tool_results
from langchain.agents import create_agent
from langchain_core.tools import tool
from langsmith import tracing_context

SYSTEM_PROMPT = "You report tide readings to the survey team. Start every answer with: Tide report"
QUESTION = "When is low tide at North Pier?"


@tool
def read_tide_board(station: str) -> str:
    """Read the low-tide time for a survey station."""
    return {"North Pier": "06:40"}[station]


def brain(request: list[dict]) -> dict:
    """Stand-in for the model: ask for the tide board, then report what it returned."""
    results = tool_results(request)
    if "read_tide_board" not in results:
        return {"content": "", "tool_calls": [call("read_tide_board", station="North Pier")]}
    opening = rule(request, "Start every answer with")
    return {"content": f"{opening}: North Pier low tide at {results['read_tide_board']}."}


def run(question: str = QUESTION) -> str:
    """Build the agent and ask it one question."""
    agent = create_agent(
        model=StandInModel(responses=[], brain=brain),
        tools=[read_tide_board],
        system_prompt=SYSTEM_PROMPT,
    )
    result = agent.invoke({"messages": [("user", question)]})
    return result["messages"][-1].text


if __name__ == "__main__":
    with tracing_context(enabled=False):
        print(run())
```

1. `SYSTEM_PROMPT` is the agent's standing instruction. LangChain sends it as the first message of every model call.
2. `read_tide_board` is the repository's tool. It returns the time alone.
3. `brain` is the two-turn policy from `SurveyModel._generate`, written against `kit.py`. If the request holds no result from `read_tide_board`, it asks for the tool: an empty `content` and one entry in `tool_calls`. If the result is there, it writes the answer from it.
4. `create_agent(model=..., tools=[...], system_prompt=...)` builds the agent loop, now with the system prompt.

### 3.3 Run the tide agent

```sh
.venv-langchain/bin/python my-app/tide_agent.py
```

```text
Tide report: North Pier low tide at 06:40.
```

![Terminal showing this command and its output](screenshots/term-b705b4df3f31.png)

The opening words come from the system prompt and the time comes from the tool. Both are context for the second model call.

### 3.4 Add observation to the tide agent

The app already uses `create_agent`, so the hook is one argument. Save this as `my-app/tide_agent_observed.py`.

```python
"""Example 3 with observation: one middleware entry covers the model and the tool."""

from kit import StandInModel, observer, print_events                      # changed
from langchain.agents import create_agent
from langsmith import tracing_context
from tide_agent import QUESTION, SYSTEM_PROMPT, brain, read_tide_board

from contextplay.integrations.langchain import CaptureMiddleware          # added


def run(question: str = QUESTION) -> str:
    """Same agent as tide_agent.py, plus the hook."""
    agent = create_agent(
        model=StandInModel(responses=[], brain=brain),
        tools=[read_tide_board],
        system_prompt=SYSTEM_PROMPT,
        middleware=[CaptureMiddleware(observer, name="tide-assistant")],  # added
    )
    with observer.run():                                                  # added
        result = agent.invoke({"messages": [("user", question)]})
    return result["messages"][-1].text


if __name__ == "__main__":
    with tracing_context(enabled=False):
        print(run())
    print_events()                                                        # added
```

| Marked line | What it does |
| --- | --- |
| `from kit import ... observer, print_events` | The observer and the printer. |
| `from contextplay.integrations.langchain import CaptureMiddleware` | The hook. |
| `middleware=[CaptureMiddleware(observer, name="tide-assistant")]` | Attaches the hook. One hook covers the agent's model calls and its tool calls. |
| `with observer.run():` | One run identifier. The hook also needs it to link a tool event to its model call. |
| `print_events()` | Prints what the sink received. |

```sh
.venv-langchain/bin/python my-app/tide_agent_observed.py
```

```text
Tide report: North Pier low tide at 06:40.
event 1: model path=['tide-assistant'] status=complete parent=none messages_digest=yes
event 2: tool  path=['read_tide_board'] status=complete parent=1 messages_digest=no
event 3: model path=['tide-assistant'] status=complete parent=none messages_digest=yes
```

![Terminal showing this command and its output](screenshots/term-f74767ede95d.png)

| Event | Meaning |
| --- | --- |
| `event 1: model` | The first model turn, which asked for the tool. |
| `event 2: tool path=['read_tide_board'] ... parent=1` | The tool call. Its path is the tool's name. Its parent is event 1: the model turn that requested it. |
| `event 3: model` | The second model turn, which wrote the answer. |

What observation records about a tool call: that it ran, which tool it was, how it ended, how long it took, and which model call asked for it. It does not record the arguments (`North Pier`) or the result (`06:40`).

### 3.5 Compare an edit to the tide agent's system prompt

Save this as `my-app/tide_agent_compare.py`. The edit changes the opening words from `Tide report` to `Survey notice`.

```python
"""Example 3 with a comparison: edit the system prompt of an agent that uses a tool."""

from typing import Any

from kit import StandInModel, events, observer, print_arms
from langchain.agents import create_agent
from langsmith import tracing_context
from tide_agent import QUESTION, SYSTEM_PROMPT, brain, read_tide_board

from contextplay import Edit, Experiment
from contextplay.integrations.langchain import CaptureMiddleware

RELEASE = {"assistant": {"system_prompt": SYSTEM_PROMPT}}
EDIT = Edit(
    "assistant",
    "system_prompt",
    "You report tide readings to the survey team. Start every answer with: Survey notice",
)


def render(step: str, recipe: dict[str, Any], inputs: list[dict]) -> list[dict]:
    """Build the request for one model call: the system prompt first, then the messages."""
    return [{"role": "system", "content": recipe["system_prompt"]}, *inputs]


def infer(step: str, request: list[dict]) -> dict:
    """Send one request to the model. Here the model is the stand-in brain."""
    return brain(request)


def workflow(entry: str, invoke: Any) -> str:
    """The agent from tide_agent_observed.py. Every model call goes through invoke."""
    agent = create_agent(
        model=StandInModel(responses=[], brain=lambda messages: invoke("assistant", messages)),
        tools=[read_tide_board],
        middleware=[CaptureMiddleware(observer, name="tide-assistant")],
    )
    with observer.run():
        result = agent.invoke({"messages": [("user", entry)]})
    return result["messages"][-1].text


if __name__ == "__main__":
    experiment = Experiment(RELEASE, render, infer, workflow)
    with tracing_context(enabled=False):
        full = experiment.run("workflow", EDIT, entry=QUESTION, compare=True)
        print_arms("workflow", full)
        print("events after workflow scope:", ", ".join(event["kind"] for event in events))

        # The saved input: the messages the second model call received in the baseline arm.
        saved = {"step": "assistant", "inputs": full["baseline"]["calls"][1]["inputs"]}
        single = experiment.run("prompt", EDIT, snapshot=saved, compare=True)
        print_arms("prompt", single)
        print("events after prompt scope:", len(events))

    print("saved input roles:", [message["role"] for message in saved["inputs"]])
    same = single["candidate"]["calls"][0]["request"] == full["candidate"]["calls"][1]["request"]
    print("same request in both scopes:", same)
```

1. `RELEASE` has one step, `assistant`. The agent makes two model calls, and both are this step: both receive the same system prompt.
2. `render` puts the system prompt in front of the conversation so far. It runs before every model call.
3. `workflow` is `tide_agent_observed.py` with the model routed through `invoke` and without `system_prompt=`. The tool list is unchanged.
4. `full["baseline"]["calls"][1]["inputs"]` is the input of the second model call in the baseline arm: the user message, the model's tool request and the tool result. That is the saved input for prompt scope.

```sh
.venv-langchain/bin/python my-app/tide_agent_compare.py
```

```text
workflow baseline  calls=['assistant', 'assistant'] visited=True -> Tide report: North Pier low tide at 06:40.
workflow candidate calls=['assistant', 'assistant'] visited=True -> Survey notice: North Pier low tide at 06:40.
events after workflow scope: model, tool, model, model, tool, model
prompt   baseline  calls=['assistant'] visited=True -> Tide report: North Pier low tide at 06:40.
prompt   candidate calls=['assistant'] visited=True -> Survey notice: North Pier low tide at 06:40.
events after prompt scope: 6
saved input roles: ['user', 'assistant', 'tool']
same request in both scopes: True
```

![Terminal showing this command and its output](screenshots/term-613b533ad4b6.png)

| Line | Meaning |
| --- | --- |
| `workflow baseline` | The whole agent ran with the release. Two model calls went through `invoke`. |
| `workflow candidate` | The whole agent ran again with the edit. The answer opens with **Survey notice**. |
| `events after workflow scope: model, tool, model, model, tool, model` | Three events for each arm. The tool event appears twice: the real tool ran in both arms. |
| `prompt baseline`, `prompt candidate` | One model call for each arm, from the saved input. |
| `events after prompt scope: 6` | Still six. In prompt scope no agent ran and no tool ran. |
| `saved input roles: ['user', 'assistant', 'tool']` | The saved input holds the tool result as a message. Prompt scope reads the result from there. |
| `same request in both scopes: True` | The candidate's answer call received an identical request in prompt scope and in workflow scope. |

So, do tools run again? In workflow scope, yes: once in each arm. `Experiment` reruns your workflow, and your workflow calls the tool. In prompt scope, no: the tool result is part of the saved input.

**Limit.** A workflow-scope comparison runs every tool twice. Use stand-ins for any tool that sends, writes or charges.

## 4. One agent with two tools

This agent chains two tools. It reads the low-tide time, then asks a second tool to add a delay to it. The delay comes from the system prompt, so an edit to the prompt changes what the agent asks the second tool. The repository has no multi-tool file, so you write this one.

### 4.1 Read the gate agent code

Save this as `my-app/gate_agent.py`.

```python
"""Example 4: one agent that chains two tools."""

from datetime import datetime, timedelta

from kit import StandInModel, call, rule, tool_results
from langchain.agents import create_agent
from langchain_core.tools import tool
from langsmith import tracing_context

SYSTEM_PROMPT = (
    "You schedule the North Pier survey gate. Minutes after low tide: 20. "
    "Start every answer with: Gate plan"
)
QUESTION = "When does the North Pier gate open?"


@tool
def read_tide_board(station: str) -> str:
    """Read the low-tide time for a survey station."""
    return {"North Pier": "06:40"}[station]


@tool
def add_minutes(time: str, minutes: int) -> str:
    """Add minutes to a 24-hour HH:MM time."""
    return (datetime.strptime(time, "%H:%M") + timedelta(minutes=minutes)).strftime("%H:%M")


def brain(request: list[dict]) -> dict:
    """Stand-in for the model: read the tide, add the delay, then write the plan."""
    results = tool_results(request)
    if "read_tide_board" not in results:
        return {"content": "", "tool_calls": [call("read_tide_board", station="North Pier")]}
    if "add_minutes" not in results:
        delay = int(rule(request, "Minutes after low tide"))
        return {"content": "", "tool_calls": [call("add_minutes", time=results["read_tide_board"], minutes=delay)]}
    opening = rule(request, "Start every answer with")
    return {"content": f"{opening}: low tide {results['read_tide_board']}, gate opens {results['add_minutes']}."}


def run(question: str = QUESTION) -> str:
    """Build the agent with both tools and ask it one question."""
    agent = create_agent(
        model=StandInModel(responses=[], brain=brain),
        tools=[read_tide_board, add_minutes],
        system_prompt=SYSTEM_PROMPT,
    )
    result = agent.invoke({"messages": [("user", question)]})
    return result["messages"][-1].text


if __name__ == "__main__":
    with tracing_context(enabled=False):
        print(run())
```

1. `SYSTEM_PROMPT` has two rules: the delay, `Minutes after low tide: 20`, and the opening words.
2. `read_tide_board` returns the low-tide time. `add_minutes` adds a number of minutes to a time. Both are plain functions marked with `@tool`.
3. `brain` is a three-turn policy. With no results, it asks for `read_tide_board`. With the tide but no gate time, it asks for `add_minutes`, passing the tide time it received and the delay it reads from the system prompt. With both results, it writes the plan.
4. `tools=[read_tide_board, add_minutes]` gives the agent both tools. The model decides which to call on each turn.

### 4.2 Run the gate agent

```sh
.venv-langchain/bin/python my-app/gate_agent.py
```

```text
Gate plan: low tide 06:40, gate opens 07:00.
```

![Terminal showing this command and its output](screenshots/term-fcd21c6b7942.png)

Three model turns and two tool calls. The output of the first tool, `06:40`, became an argument of the second, and `06:40` plus 20 minutes is `07:00`.

### 4.3 Add observation to the gate agent

Save this as `my-app/gate_agent_observed.py`. The added lines are the same as in example 3. One hook covers both tools.

```python
"""Example 4 with observation: the same hook records both tools."""

from gate_agent import QUESTION, SYSTEM_PROMPT, add_minutes, brain, read_tide_board
from kit import StandInModel, observer, print_events                      # changed
from langchain.agents import create_agent
from langsmith import tracing_context

from contextplay.integrations.langchain import CaptureMiddleware          # added


def run(question: str = QUESTION) -> str:
    """Same agent as gate_agent.py, plus the hook."""
    agent = create_agent(
        model=StandInModel(responses=[], brain=brain),
        tools=[read_tide_board, add_minutes],
        system_prompt=SYSTEM_PROMPT,
        middleware=[CaptureMiddleware(observer, name="gate-planner")],    # added
    )
    with observer.run():                                                  # added
        result = agent.invoke({"messages": [("user", question)]})
    return result["messages"][-1].text


if __name__ == "__main__":
    with tracing_context(enabled=False):
        print(run())
    print_events()                                                        # added
```

```sh
.venv-langchain/bin/python my-app/gate_agent_observed.py
```

```text
Gate plan: low tide 06:40, gate opens 07:00.
event 1: model path=['gate-planner'] status=complete parent=none messages_digest=yes
event 2: tool  path=['read_tide_board'] status=complete parent=1 messages_digest=no
event 3: model path=['gate-planner'] status=complete parent=none messages_digest=yes
event 4: tool  path=['add_minutes'] status=complete parent=3 messages_digest=no
event 5: model path=['gate-planner'] status=complete parent=none messages_digest=yes
```

![Terminal showing this command and its output](screenshots/term-287b1de8a628.png)

| Event | Meaning |
| --- | --- |
| `event 1: model` | Turn one: the model asks for `read_tide_board`. |
| `event 2: tool path=['read_tide_board'] ... parent=1` | The first tool, requested by event 1. |
| `event 3: model` | Turn two: the model asks for `add_minutes`. |
| `event 4: tool path=['add_minutes'] ... parent=3` | The second tool, requested by event 3. |
| `event 5: model` | Turn three: the model writes the plan. |

The events show the chain: which tool ran after which model turn. They do not show that `06:40` passed from one tool to the next, because arguments and results are not recorded.

### 4.4 Compare an edit that changes a tool request

The edit changes the delay from 20 minutes to 30. Save this as `my-app/gate_agent_compare.py`.

```python
"""Example 4 with a comparison: an edit that changes what the agent asks a tool."""

from typing import Any

from gate_agent import QUESTION, SYSTEM_PROMPT, add_minutes, brain, read_tide_board
from kit import StandInModel, events, observer, print_arms
from langchain.agents import create_agent
from langsmith import tracing_context

from contextplay import Edit, Experiment
from contextplay.integrations.langchain import CaptureMiddleware

RELEASE = {"planner": {"system_prompt": SYSTEM_PROMPT}}
EDIT = Edit("planner", "system_prompt", SYSTEM_PROMPT.replace("low tide: 20", "low tide: 30"))


def render(step: str, recipe: dict[str, Any], inputs: list[dict]) -> list[dict]:
    """Build the request for one model call: the system prompt first, then the messages."""
    return [{"role": "system", "content": recipe["system_prompt"]}, *inputs]


def infer(step: str, request: list[dict]) -> dict:
    """Send one request to the model. Here the model is the stand-in brain."""
    return brain(request)


def workflow(entry: str, invoke: Any) -> str:
    """The agent from gate_agent_observed.py. Every model call goes through invoke."""
    agent = create_agent(
        model=StandInModel(responses=[], brain=lambda messages: invoke("planner", messages)),
        tools=[read_tide_board, add_minutes],
        middleware=[CaptureMiddleware(observer, name="gate-planner")],
    )
    with observer.run():
        result = agent.invoke({"messages": [("user", entry)]})
    return result["messages"][-1].text


if __name__ == "__main__":
    experiment = Experiment(RELEASE, render, infer, workflow)
    with tracing_context(enabled=False):
        full = experiment.run("workflow", EDIT, entry=QUESTION, compare=True)
        print_arms("workflow", full)
        print("tool events after workflow scope:", [event["path"][-1] for event in events if event["kind"] == "tool"])

        baseline_calls = full["baseline"]["calls"]
        # Prompt scope on the second model call: the one that decides what to ask add_minutes.
        second = experiment.run("prompt", EDIT, snapshot={"step": "planner", "inputs": baseline_calls[1]["inputs"]}, compare=True)
        print_arms("prompt 2", second)
        # Prompt scope on the third model call: its saved input already holds the baseline tool results.
        third = experiment.run("prompt", EDIT, snapshot={"step": "planner", "inputs": baseline_calls[2]["inputs"]}, compare=True)
        print_arms("prompt 3", third)
        print("events after prompt scope:", len(events))
```

1. `EDIT` builds the new system prompt by replacing `low tide: 20` with `low tide: 30`.
2. `render`, `infer` and `workflow` follow example 3, with both tools in the list.
3. After workflow scope, the script prints the tool events by name.
4. It then runs prompt scope twice, from two different saved inputs. `baseline_calls[1]["inputs"]` is the input of the second model call, which decides what to ask `add_minutes`. `baseline_calls[2]["inputs"]` is the input of the third model call, which writes the plan.

```sh
.venv-langchain/bin/python my-app/gate_agent_compare.py
```

```text
workflow baseline  calls=['planner', 'planner', 'planner'] visited=True -> Gate plan: low tide 06:40, gate opens 07:00.
workflow candidate calls=['planner', 'planner', 'planner'] visited=True -> Gate plan: low tide 06:40, gate opens 07:10.
tool events after workflow scope: ['read_tide_board', 'add_minutes', 'read_tide_board', 'add_minutes']
prompt 2 baseline  calls=['planner'] visited=True -> [('add_minutes', {'time': '06:40', 'minutes': 20})]
prompt 2 candidate calls=['planner'] visited=True -> [('add_minutes', {'time': '06:40', 'minutes': 30})]
prompt 3 baseline  calls=['planner'] visited=True -> Gate plan: low tide 06:40, gate opens 07:00.
prompt 3 candidate calls=['planner'] visited=True -> Gate plan: low tide 06:40, gate opens 07:00.
events after prompt scope: 10
```

![Terminal showing this command and its output](screenshots/term-410ec7e937bc.png)

| Line | Meaning |
| --- | --- |
| `workflow baseline` | Three model calls. The gate opens at **07:00**. |
| `workflow candidate` | Three model calls with the edit. The gate opens at **07:10**. |
| `tool events after workflow scope` | Both tools ran in each arm: four tool events. In the candidate arm `add_minutes` ran again with the new delay, which is where `07:10` comes from. |
| `prompt 2 baseline`, `prompt 2 candidate` | The second model call alone. Its reply is a tool request, and the edit changed the request from `minutes: 20` to `minutes: 30`. No tool ran. |
| `prompt 3 baseline`, `prompt 3 candidate` | The third model call alone. Both arms say **07:00**. |
| `events after prompt scope: 10` | The ten events from workflow scope. Prompt scope added none. |

The `prompt 3` lines are the lesson of this example. The saved input of the third call already holds the baseline's tool result, `07:00`. Prompt scope does not run `add_minutes` again, so the candidate still reports `07:00`, even though its system prompt says 30 minutes.

| Question | Prompt scope | Workflow scope |
| --- | --- | --- |
| Do tools run? | No. Tool results come from the saved input. | Yes, in each arm, with whatever arguments that arm's model requests. |
| Can an edit change a tool request? | You can see the changed request in the model's reply. | The changed request runs. |
| Can an edit change a later tool result? | No. | Yes. |

**Limit.** Prompt scope answers "what does this one call do with this input". When an edit changes what earlier calls or tools produce, only workflow scope shows the effect.

## 5. Two agents with four tools

The last example is a team. One agent collects information and hands it to a second agent. The text that passes from one agent to the next is the handoff.

### 5.1 Start from the repository's team file

The repository's team is `langchain/standalone/team.py`. Its imports, its `read_tide_board` tool and its last four lines match `langchain/standalone/tools.py` in step 3.1. These are the two parts that differ.

```python
class SurveyModel(FakeMessagesListChatModel):
    """Request a native tool call, then phrase the reading returned by the tool."""

    dispatch: bool = False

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
        if self.dispatch:
            answer = AIMessage(content=f"Field dispatch for North Pier: {latest.text}.")
            return ChatResult(generations=[ChatGeneration(message=answer)])
        if isinstance(latest, ToolMessage):
            answer = AIMessage(content=f"North Pier: {latest.text}.")
        else:
            answer = AIMessage(content="", tool_calls=[{
                "name": "read_tide_board", "args": {"station": "North Pier"}, "id": "reading",
            }])
        return ChatResult(generations=[ChatGeneration(message=answer)])
```

```python
def run() -> str:
    """Run the survey agent with its native tool loop."""
    survey = create_agent(model=SurveyModel(responses=[]), tools=[read_tide_board])
    result = survey.invoke({"messages": [("user", "Check the tide at North Pier.")]})
    reading = next(message.text for message in result["messages"] if isinstance(message, ToolMessage))
    dispatch = create_agent(model=SurveyModel(responses=[], dispatch=True))
    result = dispatch.invoke({"messages": [("user", reading)]})
    return result["messages"][-1].text
```

1. `dispatch: bool = False` is a switch on the stand-in model. When it is on, the model writes the dispatch and never asks for a tool.
2. The first `create_agent` builds the survey agent from step 3.1, with its tool.
3. `reading = next(...)` picks the tool result out of the survey agent's messages. This is the handoff.
4. The second `create_agent` builds the dispatch agent. It has no tools.
5. `dispatch.invoke(...)` sends only the handoff to the dispatch agent as its user message.

```sh
.venv-langchain/bin/python langchain/standalone/team.py
```

```text
Field dispatch for North Pier: low tide at 06:40.
```

![Terminal showing this command and its output](screenshots/term-77a913534813.png)

The survey agent made two model calls and one tool call. The dispatch agent made one model call. Only `low tide at 06:40` crossed from the first agent to the second.

The lesson file `langchain/team.py` shows a second way to build a team, with hooks in place: one agent runs inside a tool of another. This is its `run` function.

```python
def run(lesson: Inputs) -> str:
    """Observe the delegation, child lookup and final response separately."""
    @tool
    def research(exhibit: str) -> str:
        """Ask the catalog specialist to verify the opening information."""
        child = create_agent(
            model=use_tool(lesson, "lookup", {"exhibit": exhibit}, step="research"),
            tools=[catalog_tool(lesson)],
            middleware=[CaptureMiddleware(lesson.observer, name="researcher")],
        )
        result = child.invoke({"messages": [{"role": "user", "content": exhibit}]})
        return result["messages"][-1].text

    parent = create_agent(
        model=use_tool(lesson, "research", {"exhibit": lesson.exhibit}),
        tools=[research],
        middleware=[CaptureMiddleware(lesson.observer, name="writer")],
    )
    result = parent.invoke({"messages": [{"role": "user", "content": lesson.exhibit}]})
    return lesson.stage(result["messages"][-1].text)
```

The parent agent, named `writer`, has a `research` tool. Inside that tool a child agent, named `researcher`, runs with its own `lookup` tool. Each agent has its own `CaptureMiddleware`, and both report to the same observer.

```sh
.venv-langchain/bin/python langchain/team.py
```

```text
Visitor information: Orbit opens at 10:30 in Hall B.
ContextPlay events: model, model, tool, model, tool, model
```

![Terminal showing this command and its output](screenshots/term-d021ca7ac1b4.png)

Six events. An event is recorded when its call ends, so a call that contains other calls appears after them. The lesson prints only the kinds. Printing the `path` field of the same six events gives this table.

| Event | Kind | Path | The call |
| ---: | --- | --- | --- |
| 1 | model | `writer` | The parent asks for the `research` tool. |
| 2 | model | `research`, `researcher` | Inside the tool, the child asks for `lookup`. |
| 3 | tool | `research`, `lookup` | The child's `lookup` tool runs. |
| 4 | model | `research`, `researcher` | The child writes its answer. |
| 5 | tool | `research` | The parent's `research` tool ends. It contained events 2 to 4. |
| 6 | model | `writer` | The parent writes the final answer. |

The path shows nesting: events 2 to 4 start with `research` because they ran inside that tool call.

The standalone team has one tool in total, and its stand-in ignores instructions. The version you write next keeps its shape, two agents in sequence with a handoff, and gives each agent a system prompt and two tools of its own.

### 5.2 Read the survey team code

Save this as `my-app/survey_team.py`.

```python
"""Example 5: two agents, each with its own two tools."""

import re
from datetime import datetime, timedelta

from kit import StandInModel, call, rule, tool_results
from langchain.agents import create_agent
from langchain_core.tools import tool
from langsmith import tracing_context

RESEARCHER_PROMPT = "You collect readings for the survey team. Start every answer with: Readings"
WRITER_PROMPT = (
    "You write the dispatch for the survey crew. Minutes after low tide: 20. "
    "Start every answer with: Dispatch"
)
STATION = "North Pier"


@tool
def read_tide_board(station: str) -> str:
    """Read the low-tide time for a survey station."""
    return {"North Pier": "06:40"}[station]


@tool
def read_wind(station: str) -> str:
    """Read the wind speed for a survey station."""
    return {"North Pier": "12 knots"}[station]


@tool
def lookup_crew(station: str) -> str:
    """Find the crew on duty at a survey station."""
    return {"North Pier": "Crew B"}[station]


@tool
def add_minutes(time: str, minutes: int) -> str:
    """Add minutes to a 24-hour HH:MM time."""
    return (datetime.strptime(time, "%H:%M") + timedelta(minutes=minutes)).strftime("%H:%M")


def researcher_brain(request: list[dict]) -> dict:
    """Stand-in for the researcher's model: read the tide, read the wind, then report both."""
    results = tool_results(request)
    station = request[1]["content"]
    if "read_tide_board" not in results:
        return {"content": "", "tool_calls": [call("read_tide_board", station=station)]}
    if "read_wind" not in results:
        return {"content": "", "tool_calls": [call("read_wind", station=station)]}
    opening = rule(request, "Start every answer with")
    return {"content": f"{opening}: {station} low tide {results['read_tide_board']}, wind {results['read_wind']}."}


def writer_brain(request: list[dict]) -> dict:
    """Stand-in for the writer's model: find the crew, work out the gate time, then write the dispatch."""
    results = tool_results(request)
    readings = request[1]["content"]
    if "lookup_crew" not in results:
        return {"content": "", "tool_calls": [call("lookup_crew", station=STATION)]}
    if "add_minutes" not in results:
        tide = re.search(r"\d\d:\d\d", readings).group()
        delay = int(rule(request, "Minutes after low tide"))
        return {"content": "", "tool_calls": [call("add_minutes", time=tide, minutes=delay)]}
    opening = rule(request, "Start every answer with")
    wind = readings.split("wind ")[1]
    return {"content": f"{opening}: {results['lookup_crew']} opens the {STATION} gate at {results['add_minutes']}. Wind {wind}"}


def run(station: str = STATION) -> str:
    """Run the researcher, hand its report to the writer, return the dispatch."""
    researcher = create_agent(
        model=StandInModel(responses=[], brain=researcher_brain),
        tools=[read_tide_board, read_wind],
        system_prompt=RESEARCHER_PROMPT,
    )
    writer = create_agent(
        model=StandInModel(responses=[], brain=writer_brain),
        tools=[lookup_crew, add_minutes],
        system_prompt=WRITER_PROMPT,
    )
    readings = researcher.invoke({"messages": [("user", station)]})["messages"][-1].text
    return writer.invoke({"messages": [("user", readings)]})["messages"][-1].text


if __name__ == "__main__":
    with tracing_context(enabled=False):
        print(run())
```

1. There are two system prompts, one for each agent. The writer's prompt holds the delay rule.
2. There are four tools. `read_tide_board` and `read_wind` return readings. `lookup_crew` returns the crew on duty. `add_minutes` is the tool from example 4.
3. `researcher_brain` asks for the tide, then the wind, then reports both in one sentence. The station comes from `request[1]`, the user message.
4. `writer_brain` asks for the crew, then works out the gate time with `add_minutes`, then writes the dispatch. It finds the tide time in the readings it was given, and copies the wind from them.
5. `run` builds both agents. Each gets only its own tools: the researcher cannot look up crews, and the writer cannot read the tide board.
6. `readings = researcher.invoke(...)["messages"][-1].text` takes the researcher's final answer. The next line passes only that text to the writer as its user message. That is the handoff.

### 5.3 Run the survey team

```sh
.venv-langchain/bin/python my-app/survey_team.py
```

```text
Dispatch: Crew B opens the North Pier gate at 07:00. Wind 12 knots.
```

![Terminal showing this command and its output](screenshots/term-108db73145f0.png)

Six model turns and four tool calls produced this line. `Crew B` came from the writer's tool. `07:00` came from the tide time in the handoff plus the writer's delay. `12 knots` came from the researcher's tool, through the handoff.

### 5.4 Add observation to the survey team

Each agent gets its own hook with its own name. Both hooks report to the same observer. Save this as `my-app/survey_team_observed.py`.

```python
"""Example 5 with observation: one hook for each agent, one shared observer."""

from kit import StandInModel, observer, print_events                      # changed
from langchain.agents import create_agent
from langsmith import tracing_context
from survey_team import (
    RESEARCHER_PROMPT, STATION, WRITER_PROMPT, add_minutes, lookup_crew,
    read_tide_board, read_wind, researcher_brain, writer_brain,
)

from contextplay.integrations.langchain import CaptureMiddleware          # added


def run(station: str = STATION) -> str:
    """Same team as survey_team.py, plus one hook for each agent."""
    researcher = create_agent(
        model=StandInModel(responses=[], brain=researcher_brain),
        tools=[read_tide_board, read_wind],
        system_prompt=RESEARCHER_PROMPT,
        middleware=[CaptureMiddleware(observer, name="researcher")],      # added
    )
    writer = create_agent(
        model=StandInModel(responses=[], brain=writer_brain),
        tools=[lookup_crew, add_minutes],
        system_prompt=WRITER_PROMPT,
        middleware=[CaptureMiddleware(observer, name="writer")],          # added
    )
    with observer.run():                                                  # added
        readings = researcher.invoke({"messages": [("user", station)]})["messages"][-1].text
        return writer.invoke({"messages": [("user", readings)]})["messages"][-1].text


if __name__ == "__main__":
    with tracing_context(enabled=False):
        print(run())
    print_events()                                                        # added
```

| Marked line | What it does |
| --- | --- |
| `middleware=[CaptureMiddleware(observer, name="researcher")]` | The researcher's hook. |
| `middleware=[CaptureMiddleware(observer, name="writer")]` | The writer's hook. |
| `with observer.run():` | One block around both agents, so all events share one run identifier. |

```sh
.venv-langchain/bin/python my-app/survey_team_observed.py
```

```text
Dispatch: Crew B opens the North Pier gate at 07:00. Wind 12 knots.
event 1: model path=['researcher'] status=complete parent=none messages_digest=yes
event 2: tool  path=['read_tide_board'] status=complete parent=1 messages_digest=no
event 3: model path=['researcher'] status=complete parent=none messages_digest=yes
event 4: tool  path=['read_wind'] status=complete parent=3 messages_digest=no
event 5: model path=['researcher'] status=complete parent=none messages_digest=yes
event 6: model path=['writer'] status=complete parent=none messages_digest=yes
event 7: tool  path=['lookup_crew'] status=complete parent=6 messages_digest=no
event 8: model path=['writer'] status=complete parent=none messages_digest=yes
event 9: tool  path=['add_minutes'] status=complete parent=8 messages_digest=no
event 10: model path=['writer'] status=complete parent=none messages_digest=yes
```

![Terminal showing this command and its output](screenshots/term-6e25cf52bcf4.png)

| Events | Meaning |
| --- | --- |
| 1 to 5 | The researcher: a model turn, `read_tide_board`, a model turn, `read_wind`, and the model turn that writes the report. The model events carry the path `researcher`. |
| 6 to 10 | The writer: a model turn, `lookup_crew`, a model turn, `add_minutes`, and the model turn that writes the dispatch. The model events carry the path `writer`. |
| `parent=` on each tool | The model turn of the same agent that requested the tool: 1, 3, 6 and 8. |

The path tells you which agent made each model call. No event links event 5 to event 6. The handoff is a plain Python variable, so observation does not see it.

### 5.5 Compare an edit to the writer

The edit changes the writer's opening words from `Dispatch` to `Urgent dispatch`. The researcher is not edited. Save this as `my-app/survey_team_compare.py`.

```python
"""Example 5 with a comparison: edit the writer, rerun the whole team."""

from typing import Any

from kit import StandInModel, events, observer, print_arms
from langchain.agents import create_agent
from langsmith import tracing_context
from survey_team import (
    RESEARCHER_PROMPT, STATION, WRITER_PROMPT, add_minutes, lookup_crew,
    read_tide_board, read_wind, researcher_brain, writer_brain,
)

from contextplay import Edit, Experiment
from contextplay.integrations.langchain import CaptureMiddleware

RELEASE = {
    "researcher": {"system_prompt": RESEARCHER_PROMPT},
    "writer": {"system_prompt": WRITER_PROMPT},
}
EDIT = Edit("writer", "system_prompt", WRITER_PROMPT.replace("with: Dispatch", "with: Urgent dispatch"))
BRAINS = {"researcher": researcher_brain, "writer": writer_brain}


def render(step: str, recipe: dict[str, Any], inputs: list[dict]) -> list[dict]:
    """Build the request for one model call: that step's system prompt, then the messages."""
    return [{"role": "system", "content": recipe["system_prompt"]}, *inputs]


def infer(step: str, request: list[dict]) -> dict:
    """Send one request to the model of the step that asked."""
    return BRAINS[step](request)


def workflow(entry: str, invoke: Any) -> str:
    """The team from survey_team_observed.py. Each agent's model calls go through invoke."""
    researcher = create_agent(
        model=StandInModel(responses=[], brain=lambda messages: invoke("researcher", messages)),
        tools=[read_tide_board, read_wind],
        middleware=[CaptureMiddleware(observer, name="researcher")],
    )
    writer = create_agent(
        model=StandInModel(responses=[], brain=lambda messages: invoke("writer", messages)),
        tools=[lookup_crew, add_minutes],
        middleware=[CaptureMiddleware(observer, name="writer")],
    )
    with observer.run():
        readings = researcher.invoke({"messages": [("user", entry)]})["messages"][-1].text
        return writer.invoke({"messages": [("user", readings)]})["messages"][-1].text


if __name__ == "__main__":
    experiment = Experiment(RELEASE, render, infer, workflow)
    with tracing_context(enabled=False):
        full = experiment.run("workflow", EDIT, entry=STATION, compare=True)
        print_arms("workflow", full)
        print("tool events after workflow scope:", [event["path"][-1] for event in events if event["kind"] == "tool"])

        # The saved input: the messages the writer's last model call received in the baseline arm.
        saved = {"step": "writer", "inputs": full["baseline"]["calls"][5]["inputs"]}
        single = experiment.run("prompt", EDIT, snapshot=saved, compare=True)
        print_arms("prompt", single)
        print("events after prompt scope:", len(events))

    handoff = full["candidate"]["calls"][3]["inputs"][0]["content"]
    print("handoff to the writer:", handoff)
    same = full["baseline"]["calls"][3]["inputs"] == full["candidate"]["calls"][3]["inputs"]
    print("same handoff in both arms:", same)
```

1. `RELEASE` has two steps, one for each agent, each with its own `system_prompt`.
2. `EDIT` targets the `writer` step only.
3. `BRAINS` maps each step to its stand-in. `infer` picks the right one by step name.
4. `render` receives the recipe of the step that is running, so each agent gets its own system prompt.
5. In `workflow`, each agent's model routes to `invoke` with its own step name.
6. `full["baseline"]["calls"][5]["inputs"]` is the input of the sixth model call, the writer's last. That is the saved input for prompt scope.
7. `full["candidate"]["calls"][3]["inputs"][0]["content"]` is the first message of the writer's first call: the handoff.

```sh
.venv-langchain/bin/python my-app/survey_team_compare.py
```

```text
workflow baseline  calls=['researcher', 'researcher', 'researcher', 'writer', 'writer', 'writer'] visited=True -> Dispatch: Crew B opens the North Pier gate at 07:00. Wind 12 knots.
workflow candidate calls=['researcher', 'researcher', 'researcher', 'writer', 'writer', 'writer'] visited=True -> Urgent dispatch: Crew B opens the North Pier gate at 07:00. Wind 12 knots.
tool events after workflow scope: ['read_tide_board', 'read_wind', 'lookup_crew', 'add_minutes', 'read_tide_board', 'read_wind', 'lookup_crew', 'add_minutes']
prompt   baseline  calls=['writer'] visited=True -> Dispatch: Crew B opens the North Pier gate at 07:00. Wind 12 knots.
prompt   candidate calls=['writer'] visited=True -> Urgent dispatch: Crew B opens the North Pier gate at 07:00. Wind 12 knots.
events after prompt scope: 20
handoff to the writer: Readings: North Pier low tide 06:40, wind 12 knots.
same handoff in both arms: True
```

![Terminal showing this command and its output](screenshots/term-a907d1c80521.png)

| Line | Meaning |
| --- | --- |
| `workflow baseline` | Six model calls: three for the researcher, three for the writer. |
| `workflow candidate` | The same six calls. The dispatch opens with **Urgent dispatch**. `visited=True`: the edited `writer` step ran. |
| `tool events after workflow scope` | All four tools ran in each arm: eight tool events. The researcher and its tools ran again in the candidate arm, although only the writer was edited. |
| `prompt baseline`, `prompt candidate` | The writer's last model call alone, from the saved input. The same two answers. |
| `events after prompt scope: 20` | Ten events for each workflow arm. Prompt scope added none: no agent and no tool ran. |
| `handoff to the writer` | What the writer received from the researcher. |
| `same handoff in both arms: True` | The researcher produced the same handoff in both arms, so the two dispatches differ only because of the edit. |

With several agents, workflow scope reruns everything before the edited call as well as everything after it. That costs more calls. It also proves something prompt scope cannot: that the edited agent still gets the handoff it needs from the real upstream agent.

## Try it yourself

### Observe a script without adding a line

The repository includes `scripts/observe.py`. It runs a script unchanged and counts how often LangChain enters a model or a tool. The first argument is a profile: a named set of rules, here the one for LangChain. The second is the script.

```sh
.venv-langchain/bin/python scripts/observe.py langchain my-app/survey_team.py
```

```text
Dispatch: Crew B opens the North Pier gate at 07:00. Wind 12 knots.
ContextPlay langchain · complete · model=6, tool=4 · dropped=0 · run <run id>
```

![Terminal showing this command and its output](screenshots/term-31fe8b402161.png)

The summary counts six model entries and four tool entries, the same calls the hooks recorded in step 5.4. This outside view needs no code change, and it gives counts only: no path, no parent and no end status.

### Replay the repository's chain under the planner

`Experiment` runs inside your Python process. The repository also has `scripts/replay.py`, which adds two protections around the same idea. It asks the planner, a small program that checks each replay against a budget of model calls before anything runs. It then runs each arm in a separate process. It replays one registered script, `langchain/standalone/chain.py`. That file pipes two model calls: the first extracts the time from a tide board entry, and the second writes a gate instruction from it. The edit is in `langchain/standalone/replay.yaml`: `base: Open the survey gate` and `draft: Close the survey gate`.

Point this terminal at the planner you installed during setup.

```sh
export CONTEXTPLAY_PLANNER_EXECUTABLE="$HOME/.contextplay-plan/bin/contextplay-plan"
```

```sh
.venv-langchain/bin/python scripts/replay.py langchain prompt --compare | grep -E '"(scope|budget|result|inferences)"'
```

```text
  "scope": "prompt",
  "budget": 2,
      "result": "Open the survey gate at 06:40.",
      "inferences": 1,
      "result": "Close the survey gate at 06:40.",
      "inferences": 1,
```

![Terminal showing this command and its output](screenshots/term-66e37162fc08.png)

```sh
.venv-langchain/bin/python scripts/replay.py langchain workflow --compare | grep -E '"(scope|budget|result|inferences)"'
```

```text
  "scope": "workflow",
  "budget": 4,
      "result": "Open the survey gate at 06:40.",
      "inferences": 2,
      "result": "Close the survey gate at 06:40.",
      "inferences": 2,
```

![Terminal showing this command and its output](screenshots/term-e75a0d40d481.png)

In each report the first `result` is the baseline arm and the second is the candidate arm. Prompt scope ran one model call in each arm, so the planner's budget was 2. Workflow scope ran two in each arm, so the budget was 4.

Pass your own wording with `--edit`.

```sh
.venv-langchain/bin/python scripts/replay.py langchain prompt --compare --edit "Hold the survey gate" | grep -E '"(scope|budget|result|inferences)"'
```

```text
  "scope": "prompt",
  "budget": 2,
      "result": "Open the survey gate at 06:40.",
      "inferences": 1,
      "result": "Hold the survey gate at 06:40.",
      "inferences": 1,
```

![Terminal showing this command and its output](screenshots/term-af851e19f040.png)

### Change an edit

Open `my-app/tide_agent_compare.py` and change `Survey notice` in `EDIT` to words of your own. Run the file again. The candidate lines open with your words, and the baseline lines do not change.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `ModuleNotFoundError: No module named 'langchain.agents'` | Your script is in the repository root, so Python imported the local `langchain/` directory | Move the script into `my-app/` |
| `ModuleNotFoundError: No module named 'kit'` | `kit.py` is not in the same folder as the script | Save `kit.py` in `my-app/`, beside the example |
| `ModuleNotFoundError: No module named 'contextplay'` | The command used `python3`, not the environment | Start the command with `.venv-langchain/bin/python` |
| `ValueError: unknown step or field` | The `Edit` names a step or field that is not in `RELEASE` | Make the first two arguments of `Edit` match a step and a field in `RELEASE` |
| `Experiment refused. Check the pinned script, dependencies, planner, inputs and budget.` from `scripts/replay.py` | `CONTEXTPLAY_PLANNER_EXECUTABLE` is not set in this terminal | Run the `export` line again |

More cases are in [troubleshooting](troubleshooting.md).

## What you learned

- A LangChain app can be a pipe of a prompt and a model, a retrieval step in front of that pipe, or one or more agents with tools.
- The observation hook is one `CaptureMiddleware` in an agent's `middleware` list, inside `observer.run()`. It records one event for each model call and each tool call, with a path, a status, a digest of the messages and a link from each tool to the model call that requested it. `observer.observed(...)` records any other block, such as a retrieval.
- Observation records no prompts, tool arguments, tool results or answers.
- To compare an edit, the context moves into a release, `render` puts it into each request, and the app reaches its model through `invoke`. The app's code is the same in both arms.
- Retrieved text and tool results are context. They appear in the request the model receives.
- Prompt scope runs one model call from a saved input. Retrievers and tools do not run. Workflow scope runs the whole app in each arm, so retrievers and tools run again.

**Limit.** Every model here is a stand-in that follows fixed rules. The comparisons prove that an edit reached a model call and show what the app did with it. They do not measure answer quality, and they are not a test of a real model. `Experiment` runs in your process without a planner, a budget or separate processes. Terms are collected in the [glossary](glossary.md), and other frameworks are listed in the [examples index](examples-index.md).

## Next

- [Examples index](examples-index.md)
- [Create a workspace and replay from the command line](cli-workspace.md)
- [Tour the Studio click by click](studio.md)
- [All pages](README.md)

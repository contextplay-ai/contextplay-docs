# LangChain simple prompt: one model call

**Do** · Beginner · 20 minutes · Python 3.13 through uv · offline

The survey team wants every reminder to open with **Safety notice** in place of **Reminder**. The app makes one model call. Can you try the new wording and see both answers side by side, without touching the app's code?

This page shows you how. Everything runs on your machine with synthetic data and an offline stand-in model. No server, no model key and no network call is needed.

## What you will do

- Write a one-call LangChain app that prints **Reminder: check the tide board before opening North Pier.**
- Add the ContextPlay hook, `CaptureMiddleware`, and read the one event it records: **event 1: model**.
- Compare one edit to the instruction and read **Reminder** beside **Safety notice**, in prompt scope and in workflow scope.

## Before you begin

Finish [Before you begin](example-langchain.md#before-you-begin) on the LangChain index page once. You need the `.venv-langchain` environment, the `my-app/` folder and `my-app/kit.py`. Run every command from the root of your `contextplay-examples` clone.

## The app

The smallest LangChain program fills a prompt and calls a model once. You start from the repository's own file, then write a version whose answer depends on its instruction.

### The repository's prompt file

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

The line is the stand-in's fixed answer. The file does not import ContextPlay.

### The lesson file with the hook in place

The repository also has a lesson file, `langchain/prompt.py`, that makes one model call with the ContextPlay hook in place. It tells a second story, a museum guide. This is its `run` function.

```python
def run(lesson: Inputs) -> str:
    """A single model response with ContextPlay installed as middleware."""
    agent = create_agent(model=writer(lesson), middleware=[CaptureMiddleware(lesson.observer, name="writer")])
    result = agent.invoke({"messages": [{"role": "user", "content": lesson.fact}]})
    return result["messages"][-1].text
```

The model call sits inside `create_agent`, and the hook is the `middleware=[CaptureMiddleware(lesson.observer, name="writer")]` argument. [Where ContextPlay comes in](#where-contextplay-comes-in) explains each part. The `lesson` object carries the observer and the stand-in for that file.

```sh
.venv-langchain/bin/python langchain/prompt.py
```

```text
Visitor information: Orbit opens at 10:30 in Hall B.
ContextPlay events: model
```

The second line lists the kind of each event the hook recorded: one model call.

The standalone file fits this example with one gap. Its stand-in returns the same sentence whatever the prompt says, so no edit to the prompt can change the answer. The version you write next keeps the same pipe and uses a stand-in that reads its instruction.

### The reminder you write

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

## Step by step

1. `INSTRUCTION` is the context of the model call. It ends with the rule the stand-in follows.
2. `brain` is the stand-in's behavior. It receives the request as a list of messages. It reads the opening words from the system message, which is first, and the station from the user message, which is last.
3. `ChatPromptTemplate.from_messages([...])` builds a prompt with two messages. The system message is the instruction. The user message has one blank, `{station}`.
4. `prompt | model` is the same pipe as in the repository file.
5. `.invoke({"station": station})` fills the blank and runs the chain once.

## Where ContextPlay comes in

The ContextPlay hook for LangChain is `CaptureMiddleware`. [Middleware](glossary.md#framework-words) is LangChain's name for code that wraps each model call and each tool call of an agent. An agent is built with `create_agent`. A bare pipe has no place for middleware, so the observed version makes the same model call through an agent that has no tools.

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

## Run it

Run the app as you wrote it.

```sh
.venv-langchain/bin/python my-app/reminder.py
```

```text
Reminder: check the tide board before opening North Pier.
```

The answer opens with **Reminder**, taken from the instruction, and names the station from the user message. The file does not import ContextPlay.

Now run the observed version.

```sh
.venv-langchain/bin/python my-app/reminder_observed.py
```

```text
Reminder: check the tide board before opening North Pier.
event 1: model path=['reminder'] status=complete parent=none messages_digest=yes
```

The first line is the app's answer, unchanged. The second line is the one event the hook recorded.

| Part | Meaning |
| --- | --- |
| `model` | The kind of call. The hook records `model` and `tool` events. |
| `path=['reminder']` | The `name` you gave the hook. |
| `status=complete` | The call ended without an error. The other values the hook writes are `error` and `cancelled`. |
| `parent=none` | No other event caused this call. |
| `messages_digest=yes` | The event carries a digest of the messages the model received. It does not carry the messages. |

The full event has these fields: `format`, `id`, `run_id`, `invocation_id`, `attempt`, `framework`, `kind`, `boundary`, `fidelity`, `path`, `status`, `duration_ms` and `messages_digest`. `fidelity` is `metadata`. None of the fields holds the prompt or the answer.

**Limit.** Observation tells you what ran. Observation never enables replay by itself: replay needs approved inputs and a way to rebuild the request. [Try one edit](#try-one-edit) adds both.

## Try one edit

Now change the instruction from `Start every answer with: Reminder` to `Start every answer with: Safety notice` and compare the answers. The tool for this is the SDK class `Experiment`. It needs four things from you. The first is a [release](glossary.md#core-ideas): the current, approved context, which an edit never changes.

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
5. `workflow` is the observed app from [Where ContextPlay comes in](#where-contextplay-comes-in) with two changes. The model's `brain` now calls `invoke("reminder", messages)`, which runs `render` and then `infer`. The agent no longer gets `system_prompt=`, because `render` adds the instruction. If a copy stayed in `create_agent`, it would keep the baseline wording in both arms.
6. `saved` is the [saved input](glossary.md#core-ideas) for prompt scope: the step to run and the messages that call receives. Here that is one user message.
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

| Line | Meaning |
| --- | --- |
| `prompt baseline` | One call to the `reminder` step with the release. The answer opens with **Reminder**. |
| `prompt candidate` | The same call with the edit. The answer opens with **Safety notice**. `visited=True` means the edited step ran in this arm. |
| `candidate request` | The exact request the candidate's model call received. The edited instruction is in it. |
| `events after prompt scope: 0` | Prompt scope called `render` and `infer` directly. The agent did not run, so the hook recorded nothing. |
| `workflow baseline`, `workflow candidate` | The whole app ran once for each arm. The same two answers. |
| `events after workflow scope: 2` | The agent ran twice, once for each arm, and the hook recorded one model event each time. |

With one model call, the two scopes give the same answers. They differ in what runs: prompt scope runs one call from a saved input, and workflow scope runs your app. The later pages make that difference visible.

`reminder.py` did not change, and `workflow` has no branch for the candidate. The only difference between the arms is the recipe that `render` received.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `ModuleNotFoundError: No module named 'langchain.agents'` | Your script is in the repository root, so Python imported the local `langchain/` directory | Move the script into `my-app/` |
| `ModuleNotFoundError: No module named 'kit'` | `kit.py` is not in the same folder as the script | Save `kit.py` in `my-app/`, beside the example |
| `ModuleNotFoundError: No module named 'contextplay'` | The command used `python3`, not the environment | Start the command with `.venv-langchain/bin/python` |
| `ValueError: unknown step or field` | The `Edit` names a step or field that is not in `RELEASE` | Make the first two arguments of `Edit` match a step and a field in `RELEASE` |

The [troubleshooting table on the index page](example-langchain.md#if-something-went-wrong) has every case for these pages.

## What you learned

- A LangChain app can be a pipe of a prompt and a model. To observe it, make the same call through `create_agent`.
- The observation hook is one `CaptureMiddleware` in an agent's `middleware` list, inside `observer.run()`. It records one event for each model call, with a path, a status and a digest of the messages.
- Observation records no prompts, tool arguments, tool results or answers.
- To compare an edit, the context moves into a release, `render` puts it into each request, and the app reaches its model through `invoke`. The app's code is the same in both arms.
- With one model call, prompt scope and workflow scope give the same answers. Prompt scope ran no agent, so the hook recorded nothing.

## Next

- Previous: [the LangChain index and setup](example-langchain.md)
- Next: [2. RAG: answer from retrieved notes](example-langchain-rag.md)
- All LangChain pages: [LangChain index](example-langchain.md#the-five-workflows)

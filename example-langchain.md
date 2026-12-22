# Walk through LangChain end to end

**Do** · Beginner to advanced · 120 minutes for all five pages · Python 3.13 through uv · offline

The North Pier tide board says low tide is at 06:40. A LangChain app reads readings like that one and writes messages for the survey team. The team keeps asking for different wording and different rules. How do you see what each model call does, change the context of one call, and compare the two answers, without rewriting the app?

**Change the context. Keep the code.** This page sets you up once. Five short pages then each teach one complete app. On each page you read the app as code, add ContextPlay to it line by line, and compare one edit.

Everything runs on your machine with synthetic data. Every model in these pages is an offline stand-in: a Python function that returns a predictable answer. No server, no account, no model key and no network call is needed after the install.

## The five workflows

Work through them in order. Each page builds on the one before it.

| Page | What the app does | Model calls | Tool calls |
| --- | --- | ---: | ---: |
| [1. Simple prompt](example-langchain-simple-prompt.md) | Writes a reminder | 1 | 0 |
| [2. RAG](example-langchain-rag.md) | Finds notes by keyword, answers from them | 1 | 0 |
| [3. One agent, one tool](example-langchain-one-tool.md) | Reads the tide board | 2 | 1 |
| [4. One agent, two tools](example-langchain-many-tools.md) | Reads the tide, then works out a gate time | 3 | 2 |
| [5. Two agents, four tools](example-langchain-multi-agent.md) | A researcher hands readings to a writer | 6 | 4 |

## What you will do

- Write five LangChain apps and see **Reminder: check the tide board before opening North Pier.** grow into **Dispatch: Crew B opens the North Pier gate at 07:00. Wind 12 knots.**
- Add the ContextPlay hook, `CaptureMiddleware`, and read the events it records, from **event 1: model** up to ten events across two agents.
- Compare one edit in each app with the SDK's `Experiment` and read both answers, for example **Tide report: North Pier low tide at 06:40.** beside **Survey notice: North Pier low tide at 06:40.**
- See retrieved text arrive as context, and change how the model uses it.
- See that workflow scope runs tools again and prompt scope does not, including a case where that changes the answer: **gate opens 07:10** in one scope and **gate opens 07:00** in the other.

## Before you begin

Finish [setup](setup.md) first. You need `git` and `uv`, with Python 3.13 through uv. The planner from setup is used only once, in [Try it yourself](#try-it-yourself).

Work in the root of your `contextplay-examples` clone for all five pages. Every command starts there.

Create the LangChain environment. The requirements file pins `langchain==1.7.0` and `langchain-core==1.9.5`. The last argument adds the ContextPlay SDK.

```sh
uv venv --python 3.13 .venv-langchain
uv pip install --python .venv-langchain/bin/python -r langchain/standalone/requirements.txt contextplay==0.1.0
```

Create a folder for the files you write in these pages.

```sh
mkdir -p my-app
```

The folder matters. The examples repository has its own directory named `langchain/`. Python looks in a script's own folder first, so a script saved in the repository root would import that local directory in place of the installed LangChain package. A script in `my-app/` does not have that problem.

Always run scripts with `.venv-langchain/bin/python`, as the commands in these pages do.

### Words from earlier pages

These words come from the earlier pages of the path. The [glossary](glossary.md#core-ideas) has them all.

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

All five apps share one small file. It holds the stand-in model, the observer and two functions that print results. Save this as `my-app/kit.py`.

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

Read it once now. Every page imports from it.

1. `StandInModel` is a LangChain chat model that never contacts a provider. It extends `FakeMessagesListChatModel`, a test model that ships with LangChain. When LangChain calls the model, `_generate` converts the messages to plain dictionaries with `convert_to_openai_messages`, passes them to the `brain` function, and wraps the reply in an `AIMessage`. Each app supplies its own `brain`.
2. `bind_tools` is the method LangChain calls to tell a model which tools exist. The stand-in ignores the list and returns itself.
3. `rule` reads one rule out of the system message. The instructions in these pages end with rules such as `Start every answer with: Reminder`. A real model reads an instruction as language. The stand-in can only look for these fixed phrases, and that is enough to make its answer depend on the instruction.
4. `tool_results` collects the tool results a request holds, by tool name.
5. `call` builds one tool request: the tool's name, its arguments and an identifier.
6. `events` and `observer` are the observation side. An `Observer` needs a [sink](glossary.md#observation-and-the-example-runner): the object that receives events, here any object with an `offer(event)` method. This sink appends each event to the `events` list.
7. `print_events` prints one line for each event: its kind, its path, its status, the event that caused it, and whether it carries a digest of the messages. A [digest](glossary.md#core-ideas) is a fingerprint computed from content. It lets you tell whether two contents are equal without storing them.
8. `print_arms` prints one line for each arm of a comparison: which calls ran, whether the edited call was reached, and the last model reply.

`kit.py` contains no ContextPlay [hook](glossary.md#observation-and-the-example-runner) and no edit. A hook is the small call in your own code that reports events. The hook and the edits arrive in the workflow pages.

Now open [1. Simple prompt](example-langchain-simple-prompt.md).

## Try it yourself

Do these after the five pages.

### Observe a script without adding a line

The repository includes `scripts/observe.py`. It runs a script unchanged and counts how often LangChain enters a model or a tool. The first argument is a profile: a named set of rules, here the one for LangChain. The second is the script.

```sh
.venv-langchain/bin/python scripts/observe.py langchain my-app/survey_team.py
```

```text
Dispatch: Crew B opens the North Pier gate at 07:00. Wind 12 knots.
ContextPlay langchain · complete · model=6, tool=4 · dropped=0 · run <run id>
```

The summary counts six model entries and four tool entries, the same calls the hooks recorded on the [two-agent page](example-langchain-multi-agent.md#run-it). This outside view needs no code change, and it gives counts only: no path, no parent and no end status.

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

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `ModuleNotFoundError: No module named 'langchain.agents'` | Your script is in the repository root, so Python imported the local `langchain/` directory | Move the script into `my-app/` |
| `ModuleNotFoundError: No module named 'kit'` | `kit.py` is not in the same folder as the script | Save `kit.py` in `my-app/`, beside the example |
| `ModuleNotFoundError: No module named 'contextplay'` | The command used `python3`, not the environment | Start the command with `.venv-langchain/bin/python` |
| `ValueError: unknown step or field` | The `Edit` names a step or field that is not in `RELEASE` | Make the first two arguments of `Edit` match a step and a field in `RELEASE` |
| `Experiment refused. Check the pinned script, dependencies, planner, inputs and budget.` from `scripts/replay.py` | `CONTEXTPLAY_PLANNER_EXECUTABLE` is not set in this terminal | Run the `export` line again |

More cases are in [troubleshooting](troubleshooting.md).

## What the comparisons prove

**Limit.** Every model here is a stand-in that follows fixed rules. The comparisons prove that an edit reached a model call and show what the app did with it. They do not measure answer quality, and they are not a test of a real model. `Experiment` runs in your process without a planner, a budget or separate processes. Terms are collected in the [glossary](glossary.md), and other frameworks are listed in the [examples index](examples-index.md).

## Next

- [Examples index](examples-index.md)
- [Create a workspace and replay from the command line](cli-workspace.md)
- [Tour the Studio click by click](studio.md)
- [All pages](README.md)

# Deep Agents in five examples, from one prompt to a team

**Do** · Beginner to advanced · 120 minutes · Python 3.13, uv, the planner · offline

A tide board says low tide at North Pier is at 06:40. A deep agent reads it and writes `Open the survey gate at 06:40.` The survey team now wants different wording. Can you see what the agent did, and try new wording, without rewriting the agent?

**Change the context. Keep the code.**

This page is the start of five short pages, from one model call to a team of agents. On each one you read the code, add ContextPlay to it, read what observation recorded, and compare one edit. Every example uses synthetic data and runs offline. You need no server and no model key.

## What you will do

- Read five Deep Agents programs line by line: a simple prompt, RAG, one tool, two tools, and a team with subagents.
- Add the three Deep Agents hooks and read events such as **model complete task > surveyor**.
- Compare an edit to the prompt: **Reminder: Check the tide board before opening North Pier.**
- Change how retrieved text is used: **tide-notes says: "North Pier low tide is at 06:40."**
- Compare an edit through a whole team: **Close the survey gate at 06:40. Window: 06:10 to 07:10.**
- See that workflow scope runs tools again, and what a call that skips ContextPlay looks like: **visited=False**.

## The five workflows

Do the setup in [Before you begin](#before-you-begin) once. Then open the pages in this order. Each page builds on the one before it.

| Page | What the agent does | Hooks used | Edited call | Baseline | Candidate |
| --- | --- | --- | --- | --- | --- |
| [1. Simple prompt](example-deepagents-simple-prompt.md) | One model call, no tool of its own | `CaptureMiddleware` | `reminder` | Check the tide board before opening North Pier. | Reminder: Check the tide board before opening North Pier. |
| [2. RAG](example-deepagents-rag.md) | Retrieves a note, then answers from it | `CaptureMiddleware`, `approved_read` | `answer` | Low tide is at 06:40. | tide-notes says: "North Pier low tide is at 06:40." |
| [3. One tool](example-deepagents-one-tool.md) | Reads the tide board with one tool | `CaptureMiddleware`, `approved_read` | `report` | North Pier: low tide at 06:40. | NORTH PIER: LOW TIDE AT 06:40. |
| [4. Two tools](example-deepagents-many-tools.md) | Uses two tools in order | `CaptureMiddleware` | `report` | North Pier: low tide at 06:40, gate window 06:10 to 07:10. | North Pier: gate window 06:10 to 07:10. |
| [5. Team](example-deepagents-multi-agent.md) | A dispatcher with two subagents | `CaptureMiddleware`, `instrument` | `dispatch` | Open the survey gate at 06:40. Window: 06:10 to 07:10. | Close the survey gate at 06:40. Window: 06:10 to 07:10. |

## Before you begin

You have finished [setup](setup.md). You are in the root of your `contextplay-examples` clone. Every command on these pages starts there.

Create the Deep Agents environment. It holds the four pinned packages from `deepagents/standalone/requirements.txt` (`deepagents==0.7.53`, `langgraph==1.3.3`, `langchain==1.7.0`, `langchain-core==1.9.5`) and the ContextPlay SDK.

```sh
uv venv --python 3.13 .venv-deepagents
uv pip install --python .venv-deepagents/bin/python -r deepagents/standalone/requirements.txt contextplay==0.1.0
```

Point this terminal at the planner. Only the first item in [Try it yourself](#try-it-yourself) needs it.

```sh
export CONTEXTPLAY_PLANNER_EXECUTABLE="$HOME/.contextplay-plan/bin/contextplay-plan"
```

Make a folder for the files you write on these pages.

```sh
mkdir -p my-app
```

The folder matters. The examples directory already contains folders named `deepagents` and `langchain`. A script saved in the root would import those folders in place of the installed packages. A script inside `my-app` does not have that problem.

### What a deep agent is

Deep Agents is a Python library built on LangChain and LangGraph. One function, `create_deep_agent`, returns a [deep agent](glossary.md#framework-words): a main agent with these parts already attached.

| Part | Plain meaning |
| --- | --- |
| Main agent | A loop. The model answers, or asks for a tool. If it asks, the tool runs and the model is called again with the result. |
| [Middleware](glossary.md#framework-words) | Code that wraps each model call and each tool call. The library uses middleware to add its built-in tools. You can add your own. |
| Virtual file system | A set of files kept in the agent's state, not on your disk. The model reads and writes them with file tools. |
| Subagents | Helper agents with their own instructions, tools and message history. The main agent starts one with a tool named `task` and gets back only its final answer. |

A model call is one request to a chat model. The context of a call is everything the model receives: the system prompt, the messages and any tool result. ContextPlay works on that context.

Every model on these pages is an offline stand-in. It follows a fixed rule, so each answer is the same on every run and nothing leaves your machine.

### The ContextPlay words these pages use

You met these words in [Zero to first replay](https://github.com/contextplay-ai/contextplay-tutorials/blob/main/start/first-replay.md). They are collected in the [glossary](glossary.md#core-ideas).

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
| `events` | A Python list. Every observation event on these pages ends up here. |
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

Your setup is done. Start with [1. Simple prompt](example-deepagents-simple-prompt.md).

## Try it yourself

Do these after the five pages.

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

In each report the first result is the baseline and the second is the candidate. `inferences` counts model calls per arm: one in prompt scope, two in workflow scope. The `writer_request_sha256` digests match across the two scopes, so the second agent received the same request either way. `chain.py` was not edited. This launcher replays only apps with that two-call shape and a reviewed profile.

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

| Lesson | Hook to find in the file | Same shape as |
| --- | --- | --- |
| `deepagents/prompt.py` | `CaptureMiddleware(lesson.observer, name="writer", framework="deepagents")` | [Example 1](example-deepagents-simple-prompt.md) |
| `deepagents/chain.py` | One `CaptureMiddleware` per agent, inside a loop over two steps | Two agents in a row |
| `deepagents/tools.py` | `approved_read(lesson.observer, "museum", digest(fact), "memory")` | [Example 3](example-deepagents-one-tool.md) |
| `deepagents/team.py` | `instrument(lesson.observer, [...])` and the coverage check | [Example 5](example-deepagents-multi-agent.md) with one subagent |

Open each file and find the line. The event lists read the same way as yours. In the team lesson the six events are: the parent asks for `task`, the researcher asks for its tool, the tool runs, the researcher answers, `task` returns, the parent answers.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `ImportError: cannot import name 'create_deep_agent' from 'deepagents'` | Your script is saved in the examples root, so Python imports the local `deepagents` folder | Save the script in `my-app` and run it as `my-app/<file>.py` |
| `ModuleNotFoundError: No module named 'langchain.agents'` from a `python -c` command | The command ran in the examples root, so the local `langchain` folder was imported | Put the code in a file inside `my-app` and run the file |
| `ModuleNotFoundError: No module named 'contextplay'` | The command used `python3` and not the environment | Use `.venv-deepagents/bin/python` exactly as written |
| `ModuleNotFoundError: No module named 'watch'` or `'standin'` | A helper file is missing from `my-app` | Save both files from [Save two helper files](#save-two-helper-files) |
| `Experiment refused.` from `scripts/replay.py` | `CONTEXTPLAY_PLANNER_EXECUTABLE` is not set in this terminal | Run the `export` line in [Before you begin](#before-you-begin) |
| `ValueError: unknown step or field` from `Experiment` | The `Edit` names a step or field that is not in the release | Use a step and field that exist in `RELEASE` |
| `ValueError: wrong selected step` from `Experiment` | In prompt scope, the `snapshot` step differs from the `Edit` step | Give both the same step name |
| `TypeError: incompatible field type` from `Experiment` | The `Edit` value has a different type from the field it replaces | Pass a string for a string field |
| Candidate equals baseline and `visited=False` | A model call did not go through `invoke` | Route that call through `invoke`, as in [Try one edit](example-deepagents-simple-prompt.md#try-one-edit) on the simple prompt page. [Break the seam on purpose](example-deepagents-multi-agent.md#break-the-seam-on-purpose) shows the failure |

More help is in [troubleshooting](troubleshooting.md).

## What you learned

- A deep agent is a main agent loop with middleware, a virtual file system and subagents started through the `task` tool.
- `CaptureMiddleware(observer, name=..., framework="deepagents")` reports the model and tool calls of one agent, by name.
- `approved_read` reports which version of a source your code read. `instrument` covers subagents declared as dictionaries and reports the ones it cannot cover.
- Events are emitted when a call finishes, so an inner event appears before the outer event that contains it.
- Retrieved text and tool results are context: they appear in the request of the call that follows them.
- `Experiment` compares an edit when you supply a release, `render`, `infer` and a workflow that makes its answering calls through `invoke`.
- Prompt scope runs one call from a saved input and runs no tool. Workflow scope runs the whole agent, and every tool and subagent runs again in each arm.

**Limit.** Every model here is an offline stand-in, and each `infer` understands only the instructions written into it. Nothing on these pages says anything about real model quality. Observation never enables replay by itself: each comparison needed the saved input or the entry you passed to `Experiment`. Calls that choose a tool follow a fixed rule and do not go through `invoke`, so they cannot be edited here. The seam forwards the last message or the tool results, not the agent's system prompt, history or tool list. A model call that does not go through `invoke` is invisible to `Experiment`. The launcher counts one graph for an agent with subagents.

The terms on these pages are collected in the [glossary](glossary.md). More walkthroughs are in the [examples index](examples-index.md). New to ContextPlay? Open [Start here](start-here.md).

## Next

- [1. Simple prompt](example-deepagents-simple-prompt.md)
- [Examples index](examples-index.md)
- [Create a workspace and replay from the command line](cli-workspace.md)
- [Tour the Studio click by click](studio.md)
- [All pages](README.md)

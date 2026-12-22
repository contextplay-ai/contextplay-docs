# Deep Agents example 3: a single agent with a single tool

**Do** · Intermediate · 20 minutes · Python 3.13 through uv · offline

A surveyor asks the agent to check the tide at North Pier. The agent asks for its one tool, `read_tide_board`, gets `low tide at 06:40` and writes `North Pier: low tide at 06:40.` What does ContextPlay record about that tool call, and what happens to the tool when you compare an edit?

This page uses a synthetic tide board and runs offline. You need no server and no model key.

## What you will do

- Read a deep agent with one tool: ask, run the tool, answer.
- Add `CaptureMiddleware` and `approved_read`, and read four events.
- Compare an edit and see **NORTH PIER: LOW TIDE AT 06:40.** beside the original.
- See that workflow scope runs the tool again in each arm.

## Before you begin

Do the one-time setup in [Before you begin](example-deepagents.md#before-you-begin) on the Deep Agents page. You need `my-app/watch.py`. Finish [2. RAG](example-deepagents-rag.md) first: this page uses `approved_read` the same way.

## The app

The repository has this example: `deepagents/standalone/tools.py`. One deep agent has one tool, `read_tide_board`.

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

## Step by step

1. `@tool` turns `read_tide_board` into a tool. It looks the station up in a small dictionary.
2. `SurveyModel` is the offline model. Its `_generate` method looks at the last message.
3. On the first call the last message is the user's. The model returns an `AIMessage` with `tool_calls`: a request to run `read_tide_board` for `North Pier`.
4. The agent runs the tool and appends a `ToolMessage` holding `low tide at 06:40`.
5. On the second call the last message is that `ToolMessage`. The model answers with the reading in a sentence.
6. `create_deep_agent(model=..., tools=[read_tide_board])` adds your tool to the built-in ones.

## Where ContextPlay comes in

Save this copy as `my-app/tool_observed.py`. Changed lines are marked as in [example 1](example-deepagents-simple-prompt.md#where-contextplay-comes-in): `# observation` adds a hook, `# seam` prepares the comparison.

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

| Line | What it does |
| --- | --- |
| Three imports | `digest`, `approved_read` and `CaptureMiddleware`. |
| `approved_read(observer, "tide-board", digest(reading), "memory")` | Inside the tool, reports which version of the board was read. |
| `middleware=[CaptureMiddleware(observer, name="survey", framework="deepagents")]` | Reports the agent's calls. |
| `with observer.run():` and `show()` | Work as before. |

The seam lines move the answer sentence into `phrase` and let `run` accept a different `answer` function.

## Run it

### Run the app as it is, and count its calls

The first command runs the app. The second runs it again through the launcher, which counts calls from outside.

```sh
.venv-deepagents/bin/python deepagents/standalone/tools.py
.venv-deepagents/bin/python scripts/observe.py deepagents deepagents/standalone/tools.py
```

```text
North Pier: low tide at 06:40.
North Pier: low tide at 06:40.
ContextPlay deepagents · complete · graph=1, model=2, tool=1 · dropped=0 · run <run id>
```

The launcher counts two model calls and one tool call: ask, run, answer.

### Run the observed copy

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

| Order | Event | Meaning |
| ---: | --- | --- |
| 1 | `model … survey` | The first model call finished. It asked for the tool. |
| 2 | `read … read_tide_board > memory` | Inside the tool, the board was read. Source `tide-board`. |
| 3 | `tool … read_tide_board` | The tool returned. |
| 4 | `model … survey` | The second model call wrote the answer. |

What observation records about a tool call: that it ran, its name, its status, how long it took and which model call asked for it. It does not record the argument `North Pier` or the result `low tide at 06:40`.

## Try one edit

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

What this shows:

- The baseline is the original sentence. The candidate is the same sentence in capitals.
- Prompt scope ran no tool. The tool result came from `saved`.
- Workflow scope ran the tool again, once in each arm: two tool events. The tool result is not reused from an earlier run.
- The candidate request shows the tool result as the `user` part. A tool result is context for the call that follows it.

**Limit.** Because workflow scope runs tools again, a tool with a [side effect](glossary.md#core-ideas), such as sending, writing or charging, does it once per arm. Use a test double for such a tool before you compare in workflow scope.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `ImportError: cannot import name 'create_deep_agent' from 'deepagents'` | Your script is saved in the examples root, so Python imports the local `deepagents` folder | Save the script in `my-app` and run it as `my-app/<file>.py` |
| `ModuleNotFoundError: No module named 'contextplay'` | The command used `python3` and not the environment | Use `.venv-deepagents/bin/python` exactly as written |
| Candidate equals baseline and `visited=False` | The answering call did not go through `invoke` | Pass `answer=` into `run`, as `workflow` does above |

The full table is on the [Deep Agents page](example-deepagents.md#if-something-went-wrong). More help is in [troubleshooting](troubleshooting.md).

## What you learned

- A tool call is a loop: the model asks, the tool runs, the model answers from the result.
- Observation records that a tool ran, its name, status, duration and the model call that asked for it. It never records the argument or the result.
- A tool result is context for the call that follows it.
- Workflow scope runs the tool again in each arm. Prompt scope runs no tool.

## Next

- Previous: [2. RAG: answer from retrieved text](example-deepagents-rag.md)
- Next: [4. Single agent with multiple tools](example-deepagents-many-tools.md)
- All five workflows: [Deep Agents in five examples](example-deepagents.md)

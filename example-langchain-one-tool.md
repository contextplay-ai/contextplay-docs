# LangChain agent with one tool

**Do** · Intermediate · 25 minutes · Python 3.13 through uv · offline

The app asks the tide board for North Pier and reports **Tide report: North Pier low tide at 06:40.** The team wants the report to open with **Survey notice**. If you compare the two wordings, does the tide board get read again?

This page answers that. Everything runs on your machine with a synthetic tide board and an offline stand-in model. No server, no model key and no network call is needed.

## What you will do

- Write an agent that reads the tide board with one tool and reports the time.
- Add the hook as one argument and read three events: a model turn, the tool, a model turn.
- Compare one edit to the system prompt, and see that workflow scope runs the tool again and prompt scope does not.

## Before you begin

Finish [Before you begin](example-langchain.md#before-you-begin) on the LangChain index page once, and read [2. RAG](example-langchain-rag.md) first.

## The app

An [agent](glossary.md#framework-words) is a loop. The model may ask for a [tool](glossary.md#framework-words), a function the app runs when the model asks for it. LangChain runs the tool and adds the result to the conversation. The model then sees the result and either asks for another tool or answers.

### The repository's tool file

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

The model ran twice. On the first turn it asked for the tool. LangChain ran `read_tide_board("North Pier")` and added `low tide at 06:40` to the conversation. On the second turn the model put `North Pier:` in front of that result.

### The lesson file with the hook in place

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

Three events in the order the calls ended: the model turn that asked for `lookup`, the tool, and the model turn that wrote the answer.

The standalone agent has no system prompt, and its stand-in writes the same answer every time. The version you write next is the same agent with a system prompt that the stand-in follows, so there is context to edit.

### The tide agent you write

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

## Step by step

1. `SYSTEM_PROMPT` is the agent's standing instruction. LangChain sends it as the first message of every model call.
2. `read_tide_board` is the repository's tool. It returns the time alone.
3. `brain` is the two-turn policy from `SurveyModel._generate`, written against `kit.py`. If the request holds no result from `read_tide_board`, it asks for the tool: an empty `content` and one entry in `tool_calls`. If the result is there, it writes the answer from it.
4. `create_agent(model=..., tools=[...], system_prompt=...)` builds the agent loop, now with the system prompt.

## Where ContextPlay comes in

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

## Run it

Run the agent as you wrote it.

```sh
.venv-langchain/bin/python my-app/tide_agent.py
```

```text
Tide report: North Pier low tide at 06:40.
```

The opening words come from the system prompt and the time comes from the tool. Both are context for the second model call.

Now run the observed version.

```sh
.venv-langchain/bin/python my-app/tide_agent_observed.py
```

```text
Tide report: North Pier low tide at 06:40.
event 1: model path=['tide-assistant'] status=complete parent=none messages_digest=yes
event 2: tool  path=['read_tide_board'] status=complete parent=1 messages_digest=no
event 3: model path=['tide-assistant'] status=complete parent=none messages_digest=yes
```

| Event | Meaning |
| --- | --- |
| `event 1: model` | The first model turn, which asked for the tool. |
| `event 2: tool path=['read_tide_board'] ... parent=1` | The tool call. Its path is the tool's name. Its parent is event 1: the model turn that requested it. |
| `event 3: model` | The second model turn, which wrote the answer. |

What observation records about a tool call: that it ran, which tool it was, how it ended, how long it took, and which model call asked for it. It does not record the arguments (`North Pier`) or the result (`06:40`).

## Try one edit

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

### Change the edit yourself

Open `my-app/tide_agent_compare.py` and change `Survey notice` in `EDIT` to words of your own. Run the file again. The candidate lines open with your words, and the baseline lines do not change.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `ModuleNotFoundError: No module named 'langchain.agents'` | Your script is in the repository root, so Python imported the local `langchain/` directory | Move the script into `my-app/` |
| `ModuleNotFoundError: No module named 'kit'` | `kit.py` is not in the same folder as the script | Save `kit.py` in `my-app/`, beside the example |
| `ModuleNotFoundError: No module named 'contextplay'` | The command used `python3`, not the environment | Start the command with `.venv-langchain/bin/python` |
| `ValueError: unknown step or field` | The `Edit` names a step or field that is not in `RELEASE` | Make the first two arguments of `Edit` match a step and a field in `RELEASE` |

The [troubleshooting table on the index page](example-langchain.md#if-something-went-wrong) has every case for these pages.

## What you learned

- An agent built with `create_agent` already has a place for middleware, so the hook is one argument.
- One `CaptureMiddleware` records each model call and each tool call, with a link from the tool to the model call that requested it.
- Observation records no prompts, tool arguments, tool results or answers.
- Tool results are context. They appear in the request the model receives.
- Prompt scope reads the tool result from the saved input, so the tool does not run. Workflow scope runs the tool again in each arm.

## Next

- Previous: [2. RAG: answer from retrieved notes](example-langchain-rag.md)
- Next: [4. One agent with two tools](example-langchain-many-tools.md)
- All LangChain pages: [LangChain index](example-langchain.md#the-five-workflows)

# Google ADK retrieval: answer from passages found in a manual

**Do** · Beginner · 20 minutes · Python 3.13 through uv · offline

A mechanic asks: what torque do the GX-42 cover bolts need? The app looks the answer up in a small manual and replies `Tighten GX-42 cover bolts to 12 Nm.` What if the answer should also name its source? Which part of the request do you change, and does the lookup run again?

Everything on this page is synthetic and offline. A stand-in model answers, so you need no server and no model key.

## What you will do

- Run a retrieval app and see the two passages it found, then **Tighten GX-42 cover bolts to 12 Nm.**
- Observe it and see that the lookup is invisible to the script: **agent=1, model=1**.
- Add ContextPlay and record the lookup as a **read complete retrieve** event.
- Compare an edit and see the candidate answer **Tighten GX-42 cover bolts to 12 Nm. Source: gx-42-torque.**

## Before you begin

Do the one-time setup in [Google ADK: Before you begin](example-adk.md#before-you-begin). It creates `.venv-adk`, the `my-app` folder and the planner setting. Work in the root of your `contextplay-examples` clone. Finish [Simple prompt](example-adk-simple-prompt.md) first. This page reuses its hook and experiment.

## The app

**RAG**, retrieval-augmented generation, means the app first looks up relevant text and then gives that text to the model as context. It is the one new term on this page, listed in the [Glossary](glossary.md#framework-words). This example uses a three-entry manual held in a dictionary and a keyword retriever. There is no vector database, no embedding model and no network.

Save this as `my-app/adk_rag.py`.

```python
"""Answer a repair question from passages retrieved out of a small manual."""

from __future__ import annotations

import asyncio
from collections.abc import AsyncGenerator
import logging

from google.adk.agents import LlmAgent
from google.adk.models import BaseLlm, LlmRequest, LlmResponse
from google.adk.runners import InMemoryRunner
from google.genai import types

MANUAL = {
    "gx-42-fit": "Gasket kit GX-42 fits pump models P2 and P3.",
    "gx-42-torque": "Tighten GX-42 cover bolts to 12 Nm.",
    "returns": "Unopened kits can be returned within 30 days.",
}


def retrieve(question: str, limit: int = 2) -> str:
    """Rank manual entries by shared words and return the best ones as text."""
    words = {word.strip("?.,").lower() for word in question.split()}
    scored = []
    for name, text in MANUAL.items():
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


class OfflineModel(BaseLlm):
    """Respond deterministically to the same requests an ADK model receives."""

    async def generate_content_async(
        self, llm_request: LlmRequest, stream: bool = False,
    ) -> AsyncGenerator[LlmResponse, None]:
        """Read the instruction and passages ADK sends and emit one response."""
        system = llm_request.config.system_instruction if llm_request.config else None
        if not isinstance(system, str) or "<passages>\n" not in system:
            raise ValueError("ADK did not supply the retrieved passages.")
        instruction, _, rest = system.partition("\n<passages>\n")
        passages = rest.partition("\n</passages>")[0]
        text = answer(instruction, passages)
        yield LlmResponse(content=types.Content(role="model", parts=[types.Part(text=text)]))


async def execute(question: str) -> str:
    """Retrieve first, then run a fresh in-memory ADK session that holds the passages."""
    agent = LlmAgent(
        name="advisor", model=OfflineModel(model="offline-repair-model"),
        instruction="Answer from the passages.\n<passages>\n{passages}\n</passages>",
    )
    runner = InMemoryRunner(agent=agent, app_name="repair_manual")
    session = await runner.session_service.create_session(
        app_name=runner.app_name, user_id="mechanic", state={"passages": retrieve(question)},
    )
    message = types.Content(role="user", parts=[types.Part(text=question)])
    result = ""
    async for event in runner.run_async(user_id="mechanic", session_id=session.id, new_message=message):
        if event.author == "advisor" and event.is_final_response() and event.content:
            text = "".join(part.text or "" for part in event.content.parts or ())
            if text:
                result = text
    if not result:
        raise RuntimeError("The advisor did not return a final answer.")
    return result


def run(question: str = "What torque do the GX-42 cover bolts need?") -> str:
    """Run the native ADK workflow with its local model."""
    return asyncio.run(execute(question))


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    logging.info("%s", retrieve("What torque do the GX-42 cover bolts need?"))
    logging.info("%s", run())
```

## Step by step

1. `MANUAL` holds three synthetic passages, each under a short name.
2. `retrieve(question)` splits the question into lowercase words. It scores each passage by how many of those words it shares, and returns the two best as lines of the form `[name] text`.
3. `execute` calls `retrieve` and passes the result to `create_session(..., state={"passages": ...})`. Session state is ADK's dictionary of values for one conversation.
4. The agent's instruction contains `{passages}`. Before each model call, ADK replaces a name in braces with the value of that key in session state. This is how the retrieved text reaches the model: as part of the instruction.
5. `OfflineModel` reads the instruction ADK sends in `llm_request.config.system_instruction`. It splits the text into the instruction sentence and the passages.
6. `answer(instruction, passages)` is the stand-in for the model's reasoning. It answers with the first passage. If the instruction says to name the source, it adds the passage name.

## Where ContextPlay comes in

Save this as `my-app/adk_rag_cp.py`.

```python
"""The ADK retrieval example with ContextPlay: observe each call, then compare one edit."""

from __future__ import annotations

import asyncio
from collections.abc import AsyncGenerator
from typing import Any

from google.adk.agents import LlmAgent
from google.adk.models import BaseLlm, LlmRequest, LlmResponse
from google.adk.runners import InMemoryRunner
from google.genai import types

from contextplay import Edit, Experiment  # compare
from contextplay.integrations import Observer  # observe
from contextplay.integrations.google_adk import Callbacks  # observe

MANUAL = {
    "gx-42-fit": "Gasket kit GX-42 fits pump models P2 and P3.",
    "gx-42-torque": "Tighten GX-42 cover bolts to 12 Nm.",
    "returns": "Unopened kits can be returned within 30 days.",
}
# compare: the approved context, one entry per model call ("step").
RELEASE = {"answer": {"instruction": "Answer from the passages."}}
EVENTS: list[dict[str, Any]] = []  # observe: every event lands here


class Sink:  # observe
    """Keep events in a list in this process."""

    def offer(self, event: dict[str, Any]) -> bool:
        EVENTS.append(event)
        return True


OBSERVER = Observer(Sink())  # observe


def retrieve(question: str, limit: int = 2) -> str:
    """Rank manual entries by shared words and return the best ones as text."""
    words = {word.strip("?.,").lower() for word in question.split()}
    scored = []
    for name, text in MANUAL.items():
        overlap = words & {word.strip("?.,").lower() for word in text.split()}
        if overlap:
            scored.append((-len(overlap), name, text))
    with OBSERVER.observed("google-adk", "read", "retrieve"):  # observe: one read event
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


def user_text(request: LlmRequest) -> str:
    """Read the submitted text from the ADK conversation."""
    for content in request.contents:
        if content.role == "user":
            for part in content.parts or ():
                if part.text:
                    return part.text
    raise ValueError("The workflow requires a text input.")


class OfflineModel(BaseLlm):
    """Hand each ADK model request to the experiment."""

    invoke: Any  # compare: supplied by the experiment

    async def generate_content_async(
        self, llm_request: LlmRequest, stream: bool = False,
    ) -> AsyncGenerator[LlmResponse, None]:
        """Read the passages and question ADK sends and emit one response."""
        system = llm_request.config.system_instruction if llm_request.config else None
        if not isinstance(system, str) or "<passages>\n" not in system:
            raise ValueError("ADK did not supply the retrieved passages.")
        passages = system.partition("<passages>\n")[2].partition("\n</passages>")[0]
        inputs = {"question": user_text(llm_request), "passages": passages}
        text = self.invoke("answer", inputs)  # compare
        yield LlmResponse(content=types.Content(role="model", parts=[types.Part(text=text)]))


async def execute(question: str, invoke: Any, run_id: str) -> str:
    """Retrieve first, then run a fresh in-memory ADK session that holds the passages."""
    callbacks = Callbacks(OBSERVER)  # observe
    agent = LlmAgent(
        name="advisor", model=OfflineModel(model="offline-repair-model", invoke=invoke),
        instruction="Use these passages.\n<passages>\n{passages}\n</passages>",
        before_model_callback=callbacks.before_model_callback,  # observe
        after_model_callback=callbacks.after_model_callback,  # observe
        on_model_error_callback=callbacks.on_model_error_callback,  # observe
    )
    runner = InMemoryRunner(agent=agent, app_name="repair_manual")
    session = await runner.session_service.create_session(
        app_name=runner.app_name, user_id="mechanic",
        state={"passages": retrieve(question)},
    )
    message = types.Content(role="user", parts=[types.Part(text=question)])
    stream = runner.run_async(  # observe: the run ID becomes ADK's invocation ID
        user_id="mechanic", session_id=session.id, invocation_id=run_id, new_message=message,
    )
    answer = ""
    async for event in callbacks.observe_events(stream, session_id=session.id):  # observe
        if event.author == "advisor" and event.is_final_response() and event.content:
            text = "".join(part.text or "" for part in event.content.parts or ())
            if text:
                answer = text
    if not answer:
        raise RuntimeError("The advisor did not return a final answer.")
    return answer


def workflow(entry: str, invoke: Any) -> str:  # compare: was run()
    """Run the native ADK workflow. Every answer goes through invoke."""
    with OBSERVER.run() as run_id:  # observe: one run ID per arm
        return asyncio.run(execute(entry, invoke, run_id))


if __name__ == "__main__":
    experiment = Experiment(RELEASE, render, infer, workflow)
    edit = Edit("answer", "instruction", "Answer from the passages and name the source.")
    saved = {
        "question": "What torque do the GX-42 cover bolts need?",
        "passages": "[gx-42-torque] Tighten GX-42 cover bolts to 12 Nm.",
    }
    prompt = experiment.run("prompt", edit, snapshot={"step": "answer", "inputs": saved}, compare=True)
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
            print(" ", event["kind"], event["status"], "/".join(event["path"]))
```

The model callbacks, `observe_events` and the run ID are the same as in [Simple prompt](example-adk-simple-prompt.md#where-contextplay-comes-in). Three things are new.

| Line | What it does |
| --- | --- |
| `with OBSERVER.observed("google-adk", "read", "retrieve"):` | Records one event of kind `read` named `retrieve` around the lookup. `observed` sets the status to `complete` when the block ends without an error |
| `inputs = {"question": ..., "passages": ...}` then `self.invoke("answer", inputs)` | The step's input is now two values: the question and the passages ADK delivered |
| `render` returning `instruction`, `passages` and `question` | The request the model receives. The retrieved passages are a named part of it |

The agent's `instruction=` argument changes from `Answer from the passages.` to `Use these passages.` The sentence that tells the model how to use the passages moved into `RELEASE`, where an edit can reach it. The `{passages}` template stays in the agent, so ADK still delivers the retrieved text.

## Run it

### Run the retrieval app

```sh
.venv-adk/bin/python my-app/adk_rag.py
```

```text
[gx-42-torque] Tighten GX-42 cover bolts to 12 Nm.
[gx-42-fit] Gasket kit GX-42 fits pump models P2 and P3.
Tighten GX-42 cover bolts to 12 Nm.
```

What this shows. The first two lines are what the retriever found, best match first. The torque passage shares the most words with the question. The last line is the agent's answer, taken from the first passage. The retrieved text is context: the model received it inside the instruction and answered from it.

### Observe the retrieval app

```sh
.venv-adk/bin/python scripts/observe.py adk my-app/adk_rag.py
```

```text
ContextPlay google-adk · complete · agent=1, model=1 · dropped=0 · run <run id>
```

What this shows. One agent and one model call, the same as on the [Simple prompt](example-adk-simple-prompt.md) page. The retriever is a plain Python function, and the `adk` profile watches only functions inside Google ADK. The script cannot see the lookup. The hook in [Where ContextPlay comes in](#where-contextplay-comes-in) can.

## Try one edit

Your file holds the edit. It changes the instruction from `Answer from the passages.` to `Answer from the passages and name the source.` The retrieved text stays the same. Only how the model is told to use it changes. The file runs it in prompt scope, then in workflow scope.

```sh
.venv-adk/bin/python my-app/adk_rag_cp.py
```

```text
after prompt scope: events 0
after workflow scope: events 8
prompt   baseline  ['answer'] -> Tighten GX-42 cover bolts to 12 Nm.
prompt   candidate ['answer'] -> Tighten GX-42 cover bolts to 12 Nm. Source: gx-42-torque.
workflow baseline  ['answer'] -> Tighten GX-42 cover bolts to 12 Nm.
workflow candidate ['answer'] -> Tighten GX-42 cover bolts to 12 Nm. Source: gx-42-torque.
candidate request: {'instruction': 'Answer from the passages and name the source.', 'passages': '[gx-42-torque] Tighten GX-42 cover bolts to 12 Nm.\n[gx-42-fit] Gasket kit GX-42 fits pump models P2 and P3.', 'question': 'What torque do the GX-42 cover bolts need?'}
events in the workflow baseline arm:
  read complete retrieve
  model attempted advisor
  model unknown advisor
  agent unknown advisor
```

What this shows.

- In prompt scope, the saved input holds one passage. The retriever did not run and ADK did not start, so there are 0 events. The candidate adds `Source: gx-42-torque.`
- In workflow scope, each arm ran the retriever and the real agent. Both arms retrieved the same two passages and differ only in the instruction.
- The `candidate request` line is the exact request the model received in the candidate arm. It has the edited instruction, both retrieved passages and the question. This is the proof that the retrieved text is context for the call.

- `read complete retrieve` is the lookup. It comes first because the app retrieves before the agent runs. Then come the three events you know from [Simple prompt](example-adk-simple-prompt.md#run-the-comparison-and-read-the-events), now with the agent name `advisor`.

Workflow scope produced 8 events: 4 for each arm. The retriever ran once per arm.

**Limit.** The stand-in model reacts to the words `name the source`. A real model decides for itself how to follow an instruction, so the comparison shows you what changed in the request and the answer, not whether the new answer is better.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `ModuleNotFoundError: No module named 'google.adk'` | The command used another framework's environment | Start the command with `.venv-adk/bin/python` |
| `ValueError: unknown step or field` | The `Edit` names a step or field that is not in `RELEASE` | Use a step and field that exist, such as `Edit("write", "instruction", ...)` |
| `ValueError: wrong selected step` | In prompt scope, the `snapshot` step differs from the edited step | Give the same step name in `snapshot` and in `Edit` |
| `TypeError: workflow must be a synchronous callback` | `workflow` was written as `async def` | Keep `workflow` synchronous and call `asyncio.run(...)` inside it, as the examples do |

If the run stops with `ValueError: ADK did not supply the retrieved passages.`, the agent's instruction lost its `{passages}` template. Keep `{passages}` in the `instruction=` argument, as the file does.

More symptoms are in the [Google ADK troubleshooting table](example-adk.md#if-something-went-wrong) and in [Troubleshooting](troubleshooting.md).

## What you learned

- Session state carries values into an instruction. ADK replaces `{passages}` with the state value before each model call.
- Retrieved passages are context. In prompt scope they come from the saved input. In workflow scope the retriever runs again in each arm.
- `OBSERVER.observed(...)` records a `read` event around code that ADK does not own.

## Next

- Previous: [Simple prompt](example-adk-simple-prompt.md)
- Next: [One tool](example-adk-one-tool.md)
- All Google ADK pages: [Google ADK](example-adk.md)

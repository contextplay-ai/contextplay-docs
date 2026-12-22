# CrewAI retrieval: answer from passages found in a handbook

**Do** · Beginner · 15 minutes · Python 3.13 through uv · offline

A customer at the parts counter asks `How long is the warranty on pump seals?` The crew looks it up in the shop handbook and answers `Pump seals carry a 12 month warranty.` The counter manager wants every answer to name its source. Can you change how the model is told to use the passages, and prove the passages it received stayed the same?

The app uses a synthetic three-entry handbook and a stand-in model. It runs offline on your machine, with no server and no model key.

## What you will do

- Run a crew that answers from retrieved passages and see **Pump seals carry a 12 month warranty.**
- Observe it and see that the counts match the simple prompt: **agent=1, graph=1, model=1, task=1**.
- Record the lookup itself as a **read complete retrieve** event.
- Compare an edit to the instruction and see the candidate **Pump seals carry a 12 month warranty. Source: warranty-seals.**

## Before you begin

Finish the one-time setup in [CrewAI: Before you begin](example-crewai.md#before-you-begin) and work through [the simple prompt page](example-crewai-simple-prompt.md) first. This page reuses its hook and its `Experiment` without explaining them again.

## The app

[RAG](glossary.md#framework-words), short for retrieval-augmented generation, means the app first looks up relevant text and then gives that text to the model as context. This example uses a three-entry handbook held in a dictionary and a keyword retriever. There is no vector database, no embedding model and no network.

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

## Step by step

1. `HANDBOOK` holds three synthetic passages, each under a short name.
2. `retrieve(question)` splits the question into lowercase words. It scores each passage by how many of those words it shares, and returns the two best as lines of the form `[name] text`.
3. The task description has two placeholders, `{question}` and `{passages}`, and a first line that starts with `Instruction:`.
4. `run` calls `retrieve` and passes the result to `crew.kickoff(inputs={"question": ..., "passages": ...})`. CrewAI fills both placeholders. This is how the retrieved text reaches the model: as part of the task description.
5. `OfflineModel.call` reads the messages CrewAI built. It takes the line after `Instruction:` and the text between `Passages:` and `End of passages.`
6. `answer(instruction, passages)` is the stand-in for the model's reasoning. It answers with the first passage. If the instruction says to name the source, it adds the passage name.

## Where ContextPlay comes in

Save this as `my-app/crewai_rag_cp.py`. Every added or changed line ends with `# observe` or `# compare`.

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

The `Listener`, `listen`, the run ID and the model announcements are the same as in [the simple prompt page](example-crewai-simple-prompt.md#where-contextplay-comes-in). Three things are new.

| Line | What it does |
| --- | --- |
| `with OBSERVER.observed("crewai", "read", "retrieve"):` | Records one event of kind `read` named `retrieve` around the lookup. `observed` sets the status to `complete` when the block ends without an error |
| `inputs = {"question": ..., "passages": ...}` then `self.invoke("reply", inputs)` | The step's input is now two values: the question and the passages CrewAI delivered |
| `render` returning `instruction`, `passages` and `question` | The request the model receives. The retrieved passages are a named part of it |

The task description loses its `Instruction:` line. The sentence that tells the model how to use the passages moved into `RELEASE`, where an edit can reach it. The `{passages}` placeholder stays in the task, so CrewAI still delivers the retrieved text.

The call to `retrieve` moved inside the `with OBSERVER.run()` block, so the `read` event carries the same run ID as the crew's events.

## Run it

```sh
.venv-crewai/bin/python my-app/crewai_rag.py
```

```text
[warranty-seals] Pump seals carry a 12 month warranty.
[counter-hours] The parts counter opens at 08:00 on weekdays.
Pump seals carry a 12 month warranty.
```

What this shows. The first two lines are what the retriever found, best match first. The seals passage shares the words `warranty`, `pump` and `seals` with the question. The second passage shares only `the` and `on`, which shows how crude a keyword retriever is. The last line is the crew's answer, taken from the first passage. The retrieved text is context: the model received it inside the task and answered from it.

### Observe the retrieval app

```sh
.venv-crewai/bin/python scripts/observe.py crewai my-app/crewai_rag.py
```

```text
ContextPlay crewai · complete · agent=1, graph=1, model=1, task=1 · dropped=0 · run <run id>
```

What this shows. One crew, one task, one agent and one model call, the same as [the simple prompt](example-crewai-simple-prompt.md#run-it). The retriever is a plain Python function, and the `crewai` profile watches only functions inside CrewAI. The script cannot see the lookup. The hook in [Where ContextPlay comes in](#where-contextplay-comes-in) can.

## Try one edit

The edit changes the instruction from `Answer from the passages.` to `Answer from the passages and name the source.` The retrieved text stays the same. Only how the model is told to use it changes. The file runs the edit in prompt scope and then in workflow scope, each with a baseline arm beside a candidate arm.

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

What this shows.

- In prompt scope, the saved input holds one passage. The retriever did not run and no crew started, so there are 0 events. The candidate adds `Source: warranty-seals.`
- In workflow scope, each arm ran the retriever and the real crew. Both arms retrieved the same two passages and differ only in the instruction.
- The `candidate request` line is the exact request the model received in the candidate arm. It has the edited instruction, both retrieved passages and the question. This is the proof that the retrieved text is context for the call.
- `read complete retrieve` is the lookup. It comes first because the app retrieves before `kickoff`. Then come the eight events you know from [the simple prompt](example-crewai-simple-prompt.md#try-one-edit).

Workflow scope produced 18 events: 9 for each arm. The retriever ran once per arm.

**Limit.** The stand-in model reacts to the words `name the source`. A real model decides for itself how to follow an instruction, so the comparison shows you what changed in the request and the answer, not whether the new answer is better.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| The candidate answer does not change | The stand-in model reacts only to the words `name the source` | Keep those words in the edit, or change `infer` |
| `ValueError: unknown step or field` | The `Edit` names a step or field that is not in `RELEASE` | Use `Edit("reply", "instruction", ...)` |

Install and import errors are in [CrewAI: If something went wrong](example-crewai.md#if-something-went-wrong).

## What you learned

- Retrieved passages reach a CrewAI model through task placeholders, so they are context for the call.
- `scripts/observe.py crewai` sees only CrewAI's own functions. `OBSERVER.observed("crewai", "read", "retrieve")` records your own lookup as a `read` event.
- Moving the instruction from the task description into `RELEASE` lets an edit reach it while the passages stay the same.
- In prompt scope the passages come from the saved input. In workflow scope the retriever runs again in each arm.

## Next

- Previous: [Simple prompt: one agent, one task](example-crewai-simple-prompt.md)
- Next: [Single agent with a single tool](example-crewai-one-tool.md)
- Back to [CrewAI: five examples](example-crewai.md)

# CrewAI: answer from your documents (RAG)

**Do** · Level 2 of 5 · 10 minutes · Python 3.11 to 3.13 (CrewAI does not support 3.14 or later), an Anthropic or OpenAI key · needs network

A visitor asks, "Can I take my backpack into Orbit?" Your app searches the museum guide, picks two pages and answers from them. You want each answer to name the page it used. Will a new instruction do that, given exactly the same pages?

This pattern is called retrieval-augmented generation, or RAG. ContextPlay saves the pages the search found, so you can change the instruction and keep the pages fixed.

[![The search runs once. The two pages it finds go to the current instruction and to the edited instruction, and give a baseline answer and a candidate answer](diagrams/example-rag.svg)](diagrams/example-rag.svg)

You write one file. Each run of it makes three short model calls, billed to your own key.

## 1. Set up

If you did another CrewAI level, keep its folder and terminal and go to step 2. After another framework, open a new terminal first.

CrewAI does not support Python 3.14 or later. If `python3 --version` prints 3.14 or higher, write `python3.13` in place of `python3` below.

```sh
mkdir museum-crewai
cd museum-crewai
python3 -m venv .venv
.venv/bin/python -m pip install contextplay==0.1.0 "crewai[anthropic]==1.15.52"
export CREWAI_TRACING_ENABLED=false
export ANTHROPIC_API_KEY="paste-your-key-here"
```

To use OpenAI, replace the last line with these two:

```sh
export OPENAI_API_KEY="paste-your-key-here"
export MODEL="openai/gpt-6.3-astra"
```

The `CREWAI_TRACING_ENABLED` line turns off a question. Without it, CrewAI pauses on a first run and asks `View trace? [y/N]`.

[Choose a model and set up your key](example-real-models.md) covers other models, cost and data retention.

## 2. Add a small guide and a search

Create a file named `rag.py`. Every Python block on this page goes into it, in order.

```python
import logging
import os
import re
from typing import Any

from crewai import LLM, Agent, BaseLLM, Crew, Task

from contextplay import Edit, Experiment

GUIDE = {
    "hours": "The museum opens at 10:00 and closes at 17:00. Orbit opens at 10:30 in Hall B.",
    "bags": "Backpacks go in the free lockers by the main entrance. Handbags may stay with you.",
    "tickets": "An adult ticket costs 12 euros. A child ticket costs 5 euros.",
    "food": "The cafe in Hall A serves lunch from 12:00. No food in the exhibit halls.",
    "access": "Every hall has a step-free entrance. The help desk lends wheelchairs for free.",
}


def words(text):
    return {word.rstrip("s") for word in re.findall(r"[a-z]+", text.lower())}


def search(question):
    """Return the two pages that share the most words with the question."""

    def shared(name):
        return len(words(question) & words(GUIDE[name]))

    best = sorted(GUIDE, key=shared, reverse=True)[:2]
    return [f"[{name}] {GUIDE[name]}" for name in best]
```

`GUIDE` is a five-page document. `search` counts shared words and returns the two best pages. For real documents, let `search` ask your vector store. Keep what it returns: a list of texts, each with its page name in front. Nothing else on this page changes.

## 3. Write the instruction you want to change

```python
logging.getLogger("crewai").setLevel(logging.ERROR)  # hide its notes about token counting
# GPT-6 needs OpenAI's Responses API for tools. Claude ignores this setting.
llm = LLM(model=os.environ.get("MODEL", "anthropic/claude-opus-5-6"), api="responses")

INSTRUCTION = "Answer from the guide pages only. Reply in one sentence."
RELEASE = {"answer": {"instruction": INSTRUCTION}}
```

`RELEASE` tells ContextPlay which instruction it may change. This app has one model step, named `answer`.

## 4. Connect ContextPlay

```python
def render(step, recipe, inputs):
    system, *turns = inputs["messages"]
    system["content"] += "\n\n" + recipe["instruction"]
    return {"messages": [system, *turns], "tools": inputs["tools"]}


def infer(step, request):
    return llm.call(request["messages"], tools=request["tools"])
```

- `render` builds the request from an instruction and what CrewAI prepared: its messages, and its tools if there are any. `recipe` holds the current instruction or the edited one. The first message is CrewAI's own description of the agent. `render` adds your instruction to the end of it.
- `infer` sends the request. It is the only place in this file that calls the model.

## 5. Pass CrewAI's model calls to ContextPlay

```python
class ThroughContextPlay(BaseLLM):
    """The model that CrewAI sees. It hands every call to ContextPlay."""

    step: str
    invoke: Any
    context_window_size: int = 200_000  # without it CrewAI assumes 4096 and cuts long tool results

    def supports_function_calling(self):  # without it CrewAI describes tools in the prompt text
        return True

    def call(self, messages, tools=None, **_):
        return self.invoke(self.step, {"messages": messages, "tools": tools})
```

CrewAI calls the model itself, somewhere inside `kickoff`. You have no line to change there, so you give CrewAI this small class. CrewAI takes it for a model and runs `call` for every request. `call` hands the messages and tools to `invoke`, the function ContextPlay gives to `workflow`. ContextPlay saves them, calls your `render` and `infer`, saves the answer and returns it to CrewAI.

The class is the same on all five levels. Its two settings, the window size and `supports_function_calling`, matter once an agent has tools.

## 6. Build the crew

```python
def workflow(question, invoke):
    pages = "\n".join(search(question))
    desk = Agent(
        role="Museum help desk",
        goal="Answer the visitor's question",
        backstory="You work at the front desk.",
        llm=ThroughContextPlay(model=llm.model, step="answer", invoke=invoke),
    )
    task = Task(
        description=f"{question}\n\nGuide pages:\n{pages}",
        expected_output="A reply to the visitor",
        agent=desk,
    )
    return Crew(agents=[desk], tasks=[task]).kickoff().raw
```

Your own code searches first. Then the question and the two pages go into the task, and CrewAI puts the task into the model's input.

One line belongs to ContextPlay: `llm=ThroughContextPlay(...)`. It stands where `llm=llm` would be. Through it, ContextPlay saves that input: the question and the pages together. CrewAI requires a `model` name here, but the `llm` in `infer` decides which model answers.

## 7. Run the app and look at what was saved

```python
experiment = Experiment(RELEASE, render, infer, workflow)
first = experiment.run("workflow", entry="Can I take my backpack into Orbit?")["candidate"]
saved = first["calls"][0]
print(saved["inputs"]["messages"][-1]["content"].strip())
print("app       ", first["result"])
```

A single run is always named `candidate`, even without an edit. `saved["inputs"]` is exactly what CrewAI prepared for the model step. Its last message is the task. When an answer is wrong, look here first: did the search find the right page?

## 8. Change the instruction and compare

```python
edit = Edit("answer", "instruction", INSTRUCTION + " End with the name of the page you used.")
for arm, run in experiment.run("prompt", edit, snapshot=saved, compare=True).items():
    print(f"{arm:10} {run['result']}")
```

`"prompt"` repeats the model step from the saved input. The search does not run again. `baseline` uses the current instruction and `candidate` uses the edited one.

Run the file:

```sh
.venv/bin/python rag.py
```

```text
Current Task: Can I take my backpack into Orbit?

Guide pages:
[hours] The museum opens at 10:00 and closes at 17:00. Orbit opens at 10:30 in Hall B.
[bags] Backpacks go in the free lockers by the main entrance. Handbags may stay with you.

This is the expected criteria for your final answer: A reply to the visitor
you MUST return the actual complete content as the final answer, not a summary.

Provide your complete response:
app        No. Backpacks go in the free lockers by the main entrance.
baseline   No. Backpacks go in the free lockers by the main entrance.
candidate  No. Backpacks go in the free lockers by the main entrance (guide page: bags).
```

Everything above `app` is the saved task: your question, the two pages and a few lines that CrewAI adds. The answers come from a scripted test model, so your wording will differ. The two pages are always the same. **Check** that only `candidate` names a page.

## What happened

| Line | Scope | Searches | Model calls |
| --- | --- | ---: | ---: |
| `app` | `"workflow"` | 1 | 1 |
| `baseline` | `"prompt"` | 0 | 1 |
| `candidate` | `"prompt"` | 0 | 1 |

`baseline` and `candidate` read the same two pages, so the search cannot explain a difference between them. To keep the edit, copy the new sentence into `INSTRUCTION` and put your next idea in `Edit`.

**Limit.** This comparison tests the instruction, not the search. `Edit` cannot change your own code. To test a change to `search`, run this file before and after it, and compare the pages and the `app` lines.

A live model can word an answer differently each time, so run the comparison a few times before you decide.

## If it does not match

- **`ANTHROPIC_API_KEY is required for model 'claude-opus-5-6' but is not set`**: the key is not set in this terminal. Run the `export` lines again. You do not need the `.env` file that the message suggests.
- **`OPENAI_API_KEY is required for model`**: with Claude, `MODEL` is left over from another framework, so run `unset MODEL`. With OpenAI, the key is not set.
- **The `[bags]` page is missing from the printed task**: check the text of `GUIDE` and `search` against step 2.
- **The candidate names no page**: print `run["calls"][0]["request"]` in the loop, and check that the last one contains your new sentence.

## See the same edit in Studio

![ContextPlay Studio with the museum guide workflow: the two retrieved pages, the edited instruction and both answers](screenshots/studio-museum-rag.png)

Studio is ContextPlay's web interface, and it runs on your own machine. This is the same question and edit there, offline and with a scripted model. Studio runs its own copy of the workflow, not your Python file, so its call counts differ. [Open the museum workflows in Studio](studio-museum.md) shows how to get this screen.

## Next

- [CrewAI: one agent with one tool](example-crewai-one-tool.md) lets the model decide when to look something up.
- [All five CrewAI examples](example-crewai.md)
- [Save a call and replay it later](saved-inputs.md)

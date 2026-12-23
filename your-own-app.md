# Use ContextPlay in your own app

**Do** · Beginner · 15 minutes · Python 3.11 or later, an Anthropic key · needs network

You have an app that works. It calls a model twice, and both instructions are typed into the code. Now you want to try a new wording and compare it with the old one. How much of your app has to change?

Four small things. This page starts from an ordinary app, makes the four changes and compares one edit. A table at the end shows what each part of your own code becomes.

A run of the finished file makes four short model calls, billed to your own key.

## 1. Set up

If you did another guide or a plain Python example, keep its folder and terminal and go to step 2. After a framework example, open a new terminal first.

```sh
mkdir museum
cd museum
python3 -m venv .venv
.venv/bin/python -m pip install contextplay==0.1.0 anthropic==2.25.0
export ANTHROPIC_API_KEY="paste-your-key-here"
```

[Choose a model and set up your key](example-real-models.md) covers other models, cost and data retention.

## 2. Look at the app you have

This museum help desk knows nothing about ContextPlay. The first call finds the fact in a guide. The second call turns the fact into a reply. You do not need to save it.

<!-- Tilde fence on purpose: check.py compares only the backtick blocks with your_own_app.py. -->

~~~python
import os

import anthropic

client = anthropic.Anthropic()
MODEL = os.environ.get("MODEL", "claude-opus-5-6")

GUIDE = (
    "The museum opens at 10:00 and closes at 17:00. Orbit opens at 10:30 in Hall B. "
    "The cafe in Hall A serves lunch from 12:00."
)


def ask(instruction, text):
    reply = client.messages.create(
        model=MODEL,
        max_tokens=16000,
        system=instruction,
        messages=[{"role": "user", "content": text}],
    )
    return "".join(block.text for block in reply.content if block.type == "text")


def help_desk(question):
    fact = ask(
        "Look up the time and the hall. Use one sentence.",
        f"Guide: {GUIDE}\nQuestion: {question}",
    )
    return ask(
        "Write one friendly reply from the notes. Leave no fact out.",
        f"Question: {question}\nNotes: {fact}",
    )


print(help_desk("When does Orbit open?"))
~~~

Your app probably has the same three parts: instructions, a function that calls the model, and a function that makes the calls in order.

## 3. Make four small changes

Create a file named `your_own_app.py`. Every Python block from here on goes into it, in order. The top is the same as before, plus one import.

```python
import os

import anthropic

from contextplay import Edit, Experiment

client = anthropic.Anthropic()
MODEL = os.environ.get("MODEL", "claude-opus-5-6")

GUIDE = (
    "The museum opens at 10:00 and closes at 17:00. Orbit opens at 10:30 in Hall B. "
    "The cafe in Hall A serves lunch from 12:00."
)
```

### Change 1: name your instructions

```python
RELEASE = {
    "find": {"instruction": "Look up the time and the hall. Use one sentence."},
    "answer": {"instruction": "Write one friendly reply from the notes. Leave no fact out."},
}
```

`RELEASE` holds the texts ContextPlay may change, one entry per model call. You choose the names, here `find` and `answer`. Text you leave elsewhere in your code keeps working, but an edit cannot reach it.

### Change 2: build the request in `render`

```python
def render(step, recipe, inputs):
    return {
        "system": recipe["instruction"],
        "messages": [{"role": "user", "content": inputs}],
    }
```

This is the first half of `ask`. It puts an instruction and an input together and sends nothing. ContextPlay calls it with three things: `step` is the name of the call, `recipe` is that call's entry in `RELEASE`, with your edit in it when there is one, and `inputs` is what you passed to `invoke`.

### Change 3: send the request in `infer`

```python
def infer(step, request):
    reply = client.messages.create(model=MODEL, max_tokens=16000, **request)
    return "".join(block.text for block in reply.content if block.type == "text")
```

This is the second half of `ask`. It is the only place in the file that calls the model. Claude's reply can hold reasoning blocks next to the text, so `infer` keeps the text only.

### Change 4: make each call through `invoke`

```python
def workflow(question, invoke):
    fact = invoke("find", f"Guide: {GUIDE}\nQuestion: {question}")
    return invoke("answer", f"Question: {question}\nNotes: {fact}")
```

This was `help_desk`. The calls and their order stay the same. Each one now names a step instead of carrying an instruction. ContextPlay passes `invoke` to you. It looks up the instruction, calls your `render` and `infer`, saves the call and returns the answer.

## 4. Run your app once

```python
experiment = Experiment(RELEASE, render, infer, workflow)
first = experiment.run("workflow", entry="When does Orbit open?")["candidate"]
for call in first["calls"]:
    print(f"{call['step']:10} {call['response']}")
```

`"workflow"` runs your whole function. Afterwards `first["result"]` is the reply, as before, and `first["calls"]` holds both saved calls. A single run is always named `candidate`, even without an edit.

## 5. Compare one edit

```python
edit = Edit("answer", "instruction", RELEASE["answer"]["instruction"] + " Start with 'Today:'.")
saved = first["calls"][-1]
for arm, run in experiment.run("prompt", edit, snapshot=saved, compare=True).items():
    print(f"{arm:10} {run['result']}")
```

`Edit` names the step, the field and its new text. `"prompt"` repeats the last call from its saved input, without running the first call again. `baseline` uses the current instruction and `candidate` uses the edited one.

Run the file:

```sh
.venv/bin/python your_own_app.py
```

```text
find       Orbit opens at 10:30 in Hall B.
answer     Orbit opens at 10:30 in Hall B.
baseline   Orbit opens at 10:30 in Hall B.
candidate  Today: Orbit opens at 10:30 in Hall B.
```

These lines come from a scripted test model, so your wording will differ. **Check** that only `candidate` starts with `Today:`.

To keep the edit, copy the new sentence into `RELEASE` and put your next idea in `Edit`. ContextPlay never changes your file.

**Limit.** This is one edit on one question. Try the questions your users really ask before you decide.

## What you have, and what you write

| What you have | What you write |
| --- | --- |
| An instruction typed into the code | An entry in `RELEASE` |
| Code that builds the request | `render(step, recipe, inputs)` |
| Code that sends the request | `infer(step, request)` |
| A model call | `invoke("step", inputs)` |
| The function that makes the calls in order | `workflow(entry, invoke)` |
| Search, tools, parsing, `if` statements | Nothing. They stay in `workflow` |
| A new wording to try | `Edit("step", "instruction", "new text")` |

The rest of your app can go on calling `help_desk(question)`. Let it return `experiment.run("workflow", entry=question)["candidate"]["result"]`.

## If your app looks different

- **It uses a framework.** The four parts are the same: [LangGraph](example-langgraph.md), [LangChain](example-langchain.md), [Deep Agents](example-deepagents.md), [Google ADK](example-adk.md), [CrewAI](example-crewai.md) and [Node.js](example-node.md).
- **It calls OpenAI.** Let `render` return `{"instructions": recipe["instruction"], "input": inputs}`, and let `infer` return `client.responses.create(model=MODEL, **request).output_text`.
- **A prompt is one f-string with data in it.** Keep the text in `RELEASE` and leave the gaps in it: `"Write a reply to {name}. Use only these notes: {notes}"`. Pass the values as a dictionary, `invoke("answer", {"name": name, "notes": notes})`. In `render`, fill the gaps with `recipe["instruction"].format(**inputs)`.
- **Each call has its own model or limit.** Choose them in `infer`, by the name in `step`.
- **It is `async`.** Keep `render`, `infer` and `workflow` plain functions, and call `experiment.run` from plain code. In `workflow`, start your app with `asyncio.run(...)`, and call `invoke` without `await`. In `infer`, use the normal client, `Anthropic()`, not `AsyncAnthropic()`. If your library has only an async client, create it inside the function that you pass to `asyncio.run(...)`. Shared between calls, it can send a request twice or stop with `Event loop is closed`.
- **It remembers earlier questions.** Start every run with an empty memory: a new session, thread or history. Otherwise `candidate` also reads what `baseline` asked and answered.
- **It sends, writes or charges something.** Read [Replay a whole workflow](replay-workflow.md) first. A workflow comparison runs everything twice.
- **You cannot change the file.** ContextPlay can count its calls from the outside, but it cannot replay them. [Watch a script from the outside](observe.md#6-watch-a-script-from-the-outside) shows how. You need Python 3.12 or later.

## If it does not match

- **`Could not resolve authentication method`**: the key is not set in this terminal. Run the `export` line again.
- **`unknown step or field`**: the first two arguments of `Edit` must be names from `RELEASE`.
- **`wrong selected step`**: the edit and the saved call name different steps. To edit `find`, use `saved = first["calls"][0]`.
- **`KeyError`** with a step name: `invoke` was given a name that is not in `RELEASE`.
- **`infer must be a synchronous callback`**: `infer` is an `async def`. Make it a plain function.

## Next

- [Replay one call](replay-one-call.md) reads the result field by field.
- [Replay a whole workflow](replay-workflow.md) shows an edit's effect on later steps.
- [Plain Python examples](example-python.md) go from one prompt to a team of agents.

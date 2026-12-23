# Google ADK: answer from your documents (RAG)

**Do** · Level 2 of 5 · 10 minutes · Python 3.11 or later, an Anthropic or OpenAI key · needs network

A visitor asks, "Can I take my backpack into Orbit?" Your app searches the museum guide, picks two pages and answers from them. You want each answer to name the page it used. Will a new instruction do that, given exactly the same pages?

This pattern is called retrieval-augmented generation, or RAG. ContextPlay saves the pages the search found, so you can change the instruction and keep the pages fixed.

[![The search runs once. The two pages it finds go to the current instruction and to the edited instruction, and give a baseline answer and a candidate answer](diagrams/example-rag.svg)](diagrams/example-rag.svg)

You write one file. Each run of it makes three short model calls, billed to your own key.

## 1. Set up

If you did another Google ADK level, keep its folder and terminal and go to step 2. After another framework, open a new terminal first.

```sh
mkdir museum-adk
cd museum-adk
python3 -m venv .venv
.venv/bin/python -m pip install contextplay==0.1.0 google-adk==2.16.1 litellm==1.114.2
export ANTHROPIC_API_KEY="paste-your-key-here"
```

To use OpenAI, replace the last line with these two:

```sh
export OPENAI_API_KEY="paste-your-key-here"
export MODEL="openai/gpt-6.3-astra"
```

These pages use LiteLLM, because one line of code then works for both Claude and OpenAI. [Choose a model and set up your key](example-real-models.md) covers other models, cost and data retention.

## 2. Add a small guide and a search

Create a file named `rag.py`. Every Python block on this page goes into it, in order.

```python
import asyncio
import logging
import os
import re

import litellm
from google.adk.agents import LlmAgent
from google.adk.models.lite_llm import LiteLlm
from google.adk.runners import InMemoryRunner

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
litellm.suppress_debug_info = True  # hide its help texts
logging.getLogger("LiteLLM").setLevel(logging.ERROR)  # hide its notes about event loops
model = LiteLlm(os.environ.get("MODEL", "anthropic/claude-opus-5-6"))

INSTRUCTION = "You run a museum help desk. Answer from the guide pages only. Reply in one sentence."
RELEASE = {"answer": {"instruction": INSTRUCTION}}
```

`RELEASE` tells ContextPlay which instruction it may change. This app has one model step, named `answer`. The two lines above `model` keep LiteLLM's own messages out of your output.

## 4. Connect ContextPlay

```python
def render(step, recipe, inputs):
    inputs.append_instructions([recipe["instruction"]])
    return inputs


def infer(step, request):
    async def ask():
        async for response in model.generate_content_async(request):
            return response

    return asyncio.run(ask())


def text(response):
    return "".join(part.text for part in response.content.parts if part.text and not part.thought)
```

- `render` builds the request from an instruction and an input. `recipe` holds the current instruction or the edited one. ADK has already prepared the request, with the pages and the question in it, so `render` only adds the instruction.
- `infer` sends the request. It is the only place in this file that calls the model. ADK's model call is asynchronous, so `asyncio.run` waits for the answer.
- `text` joins the words of an answer and leaves out the model's hidden reasoning.

## 5. Build the agent

```python
def workflow(question, invoke):
    async def through_contextplay(callback_context, llm_request):
        return await asyncio.to_thread(invoke, "answer", llm_request)

    pages = "\n".join(search(question))
    message = f"Guide pages:\n{pages}\n\nQuestion: {question}"
    agent = LlmAgent(name="answer", model=model, before_model_callback=through_contextplay)
    events = asyncio.run(InMemoryRunner(agent).run_debug(message, quiet=True))
    return text(events[-1])
```

Your code searches first. Then it sends the pages and the question to the agent in one message. The agent has no `instruction`, because `render` adds it.

One argument belongs to ContextPlay: `before_model_callback`. When ADK is ready to call the model:

1. ADK prepares the request and hands it to the callback.
2. The callback passes it to `invoke`, the function ContextPlay gives to `workflow`.
3. `invoke` saves the request, calls your `render` and `infer`, and saves the answer.
4. The callback returns that answer. ADK uses it and does not call the model itself.

`asyncio.to_thread` is there because ADK is asynchronous and `invoke` is not.

## 6. Run the app and look at what was saved

```python
experiment = Experiment(RELEASE, render, infer, workflow)
first = experiment.run("workflow", entry="Can I take my backpack into Orbit?")["candidate"]
saved = {"step": "answer", "inputs": first["calls"][0]["inputs"]}
print(saved["inputs"].contents[0].parts[0].text)
print("app       ", first["result"])
```

A single run is always named `candidate`, even without an edit. `saved["inputs"]` is the request ADK prepared for the model step. Its `contents` are the conversation, and the first message holds the pages and the question. When an answer is wrong, look here first: did the search find the right page?

## 7. Change the instruction and compare

```python
edit = Edit("answer", "instruction", INSTRUCTION + " End with the name of the page you used.")
for arm, run in experiment.run("prompt", edit, snapshot=saved, compare=True).items():
    print(f"{arm:10} {text(run['result'])}")
```

`"prompt"` repeats the model step from the saved input. The search does not run again. `baseline` uses the current instruction and `candidate` uses the edited one.

Run the file:

```sh
.venv/bin/python rag.py
```

```text
Guide pages:
[hours] The museum opens at 10:00 and closes at 17:00. Orbit opens at 10:30 in Hall B.
[bags] Backpacks go in the free lockers by the main entrance. Handbags may stay with you.

Question: Can I take my backpack into Orbit?
app        No. Backpacks go in the free lockers by the main entrance.
baseline   No. Backpacks go in the free lockers by the main entrance.
candidate  No. Backpacks go in the free lockers by the main entrance (guide page: bags).
```

The answers come from a scripted test model, so your wording will differ. The two pages are always the same. **Check** that only `candidate` names a page.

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

- **`Missing Anthropic API Key`**, or **`Missing credentials`** with OpenAI: the key is not set in this terminal. Run the `export` lines again.
- **`LLM Provider NOT provided`**: the model name needs a slash after the provider, as in `openai/gpt-6.3-astra`.
- **The `[bags]` page is missing**: check the text of `GUIDE` and `search` against step 2.
- **The candidate names no page**: print `run["calls"][0]["request"].config.system_instruction` in the loop, and check that the last one contains your new sentence.

## See the same edit in Studio

![ContextPlay Studio with the museum guide workflow: the two retrieved pages, the edited instruction and both answers](screenshots/studio-museum-rag.png)

Studio is ContextPlay's web interface, and it runs on your own machine. This is the same question and edit there, offline and with a scripted model. Studio runs its own copy of the workflow, not your Python file, so its call counts differ. [Open the museum workflows in Studio](studio-museum.md) shows how to get this screen.

## Next

- [Google ADK: one agent with one tool](example-adk-one-tool.md) lets the model decide when to look something up.
- [All five Google ADK examples](example-adk.md)
- [Save a call and replay it later](saved-inputs.md)

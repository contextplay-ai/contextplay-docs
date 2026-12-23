# Plain Python: answer from your documents (RAG)

**Do** · Level 2 of 5 · 10 minutes · Python 3.11 or later, an Anthropic key · needs network

A visitor asks, "Can I take my backpack into Orbit?" Your app searches the museum guide, picks two pages and answers from them. You want each answer to name the page it used. Will a new instruction do that, given exactly the same pages?

This pattern is called retrieval-augmented generation, or RAG. ContextPlay saves the pages the search found, so you can change the instruction and keep the pages fixed.

[![The search runs once. The two pages it finds go to the current instruction and to the edited instruction, and give a baseline answer and a candidate answer](diagrams/example-rag.svg)](diagrams/example-rag.svg)

You write one file. Each run of it makes three short model calls, billed to your own key.

## 1. Set up

If you did another plain Python level, keep its folder and terminal and go to step 2. After another framework, open a new terminal first.

```sh
mkdir museum-python
cd museum-python
python3 -m venv .venv
.venv/bin/python -m pip install contextplay==0.1.0 anthropic==2.25.0
export ANTHROPIC_API_KEY="paste-your-key-here"
```

These pages use Claude. To use OpenAI, start from the [LangChain examples](example-langchain.md), which take either provider.

[Choose a model and set up your key](example-real-models.md) covers other models, cost and data retention.

## 2. Add a small guide and a search

Create a file named `rag.py`. Every Python block on this page goes into it, in order.

```python
import os
import re

import anthropic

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
INSTRUCTION = "You run a museum help desk. Answer from the guide pages only. Reply in one sentence."
RELEASE = {"answer": {"instruction": INSTRUCTION}}
```

`RELEASE` tells ContextPlay which instruction it may change. This app has one model step, named `answer`.

## 4. Connect ContextPlay

```python
client = anthropic.Anthropic()
MODEL = os.environ.get("MODEL", "claude-opus-5-6")


def render(step, recipe, inputs):
    pages = "\n".join(inputs["pages"])
    content = f"Guide pages:\n{pages}\n\nQuestion: {inputs['question']}"
    return {"system": recipe["instruction"], "messages": [{"role": "user", "content": content}]}


def infer(step, request):
    response = client.messages.create(model=MODEL, max_tokens=16000, **request)
    return "".join(block.text for block in response.content if block.type == "text")
```

- `render` builds the request from an instruction, the pages and the question. `recipe` holds the current instruction or the edited one.
- `infer` sends the request. It is the only place in this file that calls the model.

`client` reads your key from `ANTHROPIC_API_KEY`. Claude replies with a list of blocks, and some hold its hidden reasoning. The last line keeps the text.

## 5. Write the app

```python
def workflow(question, invoke):
    pages = search(question)
    return invoke("answer", {"question": question, "pages": pages})
```

ContextPlay calls `workflow` for you and passes in `invoke`. The app searches, then answers. Only the answer needs the model, so only that line goes through `invoke`. ContextPlay saves what you pass to it: the question and the pages together.

## 6. Run the app and look at what was saved

```python
experiment = Experiment(RELEASE, render, infer, workflow)
first = experiment.run("workflow", entry="Can I take my backpack into Orbit?")["candidate"]
saved = first["calls"][0]
print("pages", *saved["inputs"]["pages"], sep="\n  ")
print("app       ", first["result"])
```

A single run is always named `candidate`, even without an edit. `saved["inputs"]` is exactly what the model step received. When an answer is wrong, look here first: did the search find the right page?

## 7. Change the instruction and compare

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
pages
  [hours] The museum opens at 10:00 and closes at 17:00. Orbit opens at 10:30 in Hall B.
  [bags] Backpacks go in the free lockers by the main entrance. Handbags may stay with you.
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

- **`Could not resolve authentication method`**: the key is not set in this terminal. Run the `export` line again.
- **A `404` error that names a model**: `MODEL` is still set in this terminal from another framework's page, or your account cannot use that model. Run `unset MODEL`, or set it to a model you can use. **Not verified here.** This comes from the Claude API documentation, not from a run.
- **The `[bags]` page is missing from `pages`**: check the text of `GUIDE` and `search` against step 2.
- **The candidate names no page**: print `run["calls"][0]["request"]` in the loop, and check that the last one contains your new sentence.

## See the same edit in Studio

![ContextPlay Studio with the museum guide workflow: the two retrieved pages, the edited instruction and both answers](screenshots/studio-museum-rag.png)

Studio is ContextPlay's web interface, and it runs on your own machine. This is the same question and edit there, offline and with a scripted model. Studio runs its own copy of the workflow, not your Python file, so its call counts differ. [Open the museum workflows in Studio](studio-museum.md) shows how to get this screen.

## Next

- [Plain Python: one agent with one tool](example-python-one-tool.md) lets the model decide when to look something up.
- [All five plain Python examples](example-python.md)
- [Save a call and replay it later](saved-inputs.md)

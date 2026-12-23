# Deep Agents: answer from your documents (RAG)

**Do** · Level 2 of 5 · 10 minutes · Python 3.11 or later, an Anthropic or OpenAI key · needs network

A visitor asks, "Can I take my backpack into Orbit?" Your app searches the museum guide, picks two pages and answers from them. You want each answer to name the page it used. Will a new instruction do that, given exactly the same pages?

This pattern is called retrieval-augmented generation, or RAG. ContextPlay saves the pages the search found, so you can change the instruction and keep the pages fixed.

[![The search runs once. The two pages it finds go to the current instruction and to the edited instruction, and give a baseline answer and a candidate answer](diagrams/example-rag.svg)](diagrams/example-rag.svg)

You write one file. Each run of it makes three model calls, or more if the model tries one of the agent's built-in tools. Each call is billed to your own key. Deep Agents also sends the definitions of its built-in tools with every call, about 10,000 characters.

## 1. Set up

If you did another Deep Agents level, keep its folder and terminal and go to step 2. After another framework, open a new terminal first.

```sh
mkdir museum-deepagents
cd museum-deepagents
python3 -m venv .venv
.venv/bin/python -m pip install contextplay==0.1.0 deepagents==0.7.53 \
  langchain-anthropic==1.9.3 langchain-openai==1.8.11
export ANTHROPIC_API_KEY="paste-your-key-here"
```

To use OpenAI, replace the last line with these two:

```sh
export OPENAI_API_KEY="paste-your-key-here"
export MODEL="openai:gpt-6.3-astra"
```

[Choose a model and set up your key](example-real-models.md) covers other models, cost and data retention.

## 2. Add a small guide and a search

Create a file named `rag.py`. Every Python block on this page goes into it, in order.

```python
import os
import re

from deepagents import create_deep_agent
from langchain.agents.middleware import wrap_model_call
from langchain.chat_models import init_chat_model
from langchain_core.utils.function_calling import convert_to_openai_tool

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

`GUIDE` is a five-page document. `search` counts shared words and returns the two best pages. For real documents, let `search` ask your vector store. Keep what it returns: a list of texts, each with its page name in front. LangChain stores return `Document` objects, so build each text from `metadata` and `page_content`. Nothing else on this page changes.

## 3. Write the instruction you want to change

```python
model = init_chat_model(os.environ.get("MODEL", "anthropic:claude-opus-5-6"))

INSTRUCTION = "You run a museum help desk. Answer from the guide pages only. Reply in one sentence."
RELEASE = {"answer": {"instruction": INSTRUCTION}}
```

`RELEASE` tells ContextPlay which instruction it may change. This app has one model step, named `answer`.

## 4. Connect ContextPlay

```python
def render(step, recipe, inputs):
    system = {"role": "system", "content": recipe["instruction"]}
    return {"messages": [system, *inputs["messages"]], "tools": inputs["tools"]}


def infer(step, request):
    return model.bind_tools(request["tools"]).invoke(request["messages"])
```

- `render` puts the instruction in front of the messages and passes the agent's tools on. `recipe` holds the current instruction or the edited one.
- `infer` tells the model which tools the agent has and sends the messages. It is the only place in this file that calls the model.

You add no tools in this app, but a deep agent always brings a few of its own. They are for helper agents and for files, which it keeps in memory and not on your disk.

## 5. Build the agent

```python
def workflow(question, invoke):
    @wrap_model_call
    def through_contextplay(request, handler):
        tools = [convert_to_openai_tool(each) for each in request.tools]
        return invoke("answer", {"messages": request.messages, "tools": tools})

    pages = "\n".join(search(question))
    content = f"Guide pages:\n{pages}\n\nQuestion: {question}"
    agent = create_deep_agent(model, middleware=[through_contextplay])
    state = agent.invoke({"messages": [{"role": "user", "content": content}]})
    return state["messages"][-1].text
```

Your own code searches first. Then the agent gets the two pages and the question in one message. To let the agent decide when to search, hand it `search` as a tool instead, the way level 3 does with its tool.

`through_contextplay` is a middleware: a function that sits between the agent and the model. It passes the messages and the tools to `invoke`, which ContextPlay gives to `workflow`. This is the one place where ContextPlay joins in: it saves both, pages included.

Three details:

- `convert_to_openai_tool` writes a tool down as plain data: its name, its description and its inputs. ContextPlay can save this list and send the same one again. Despite the name, it works for Claude too.
- The agent gets no `system_prompt`. `render` adds the instruction, so ContextPlay can change it.
- `handler` would call the model directly. `infer` does that here, so `handler` stays unused.

## 6. Run the app and look at what was saved

```python
experiment = Experiment(RELEASE, render, infer, workflow)
first = experiment.run("workflow", entry="Can I take my backpack into Orbit?")["candidate"]
saved = {"step": "answer", "inputs": first["calls"][0]["inputs"]}
print(saved["inputs"]["messages"][0].text)
print("app       ", first["result"])
```

A single run is always named `candidate`, even without an edit. `saved["inputs"]` is exactly what the model step received: the messages and the tools. The first message holds the pages. When an answer is wrong, look here first: did the search find the right page?

## 7. Change the instruction and compare

```python
edit = Edit("answer", "instruction", INSTRUCTION + " End with the name of the page you used.")
for arm, run in experiment.run("prompt", edit, snapshot=saved, compare=True).items():
    print(f"{arm:10} {run['result'].text}")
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

- **`Anthropic authentication failed: no API key or authorization credentials were provided`**, or **`Missing credentials`** with OpenAI: the key is not set in this terminal. Run the `export` lines again.
- **`IndexError: list index out of range`**: ContextPlay saved no call. Check that `create_deep_agent` has `middleware=[through_contextplay]`.
- **`baseline` or `candidate` shows no answer**: the model asked for one of the agent's built-in tools. A prompt replay makes one call and runs no tool. Run the file again.
- **The `[bags]` page is missing**: check the text of `GUIDE` and `search` against step 2.
- **The candidate names no page**: print `run["calls"][0]["request"]["messages"][0]` in the loop, and check that the last one contains your new sentence.

## See the same edit in Studio

![ContextPlay Studio with the museum guide workflow: the two retrieved pages, the edited instruction and both answers](screenshots/studio-museum-rag.png)

Studio is ContextPlay's web interface, and it runs on your own machine. This is the same question and edit there, offline and with a scripted model. Studio runs its own copy of the workflow, not your Python file, so its call counts differ. [Open the museum workflows in Studio](studio-museum.md) shows how to get this screen.

## Next

- [Deep Agents: one agent with one tool](example-deepagents-one-tool.md) lets the model decide when to look something up.
- [All five Deep Agents examples](example-deepagents.md)
- [Save a call and replay it later](saved-inputs.md)

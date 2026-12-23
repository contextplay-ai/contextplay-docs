# Google ADK: one agent with several tools and reasoning

**Do** · Level 4 of 5 · 15 minutes · Python 3.11 or later, an Anthropic or OpenAI key · needs network

"Two adults, one child, one backpack: when can we see Orbit, and what do we pay?" The agent has to reason: which facts does it need, which tool has each one, and what is the total? Its answer forgets the backpack. You add a sentence: "Check the rule for any bag first." Does the agent now look it up?

An edit like this can change which tools the agent picks. One saved call cannot show that, so you run the whole agent twice and compare the two runs.

[![The same question goes to the planner with the current instruction and to the planner with the edited instruction. Each one chooses its own tools and gives its own answer](diagrams/example-many-tools.svg)](diagrams/example-many-tools.svg)

You write one file. The run shown below made seven model calls. The model decides which tools to use, so yours can make more or fewer. Each call is billed to your own key.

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

## 2. Write three tools

Create a file named `many_tools.py`. Every Python block on this page goes into it, in order.

```python
import asyncio
import logging
import os

import litellm
from google.adk.agents import LlmAgent
from google.adk.models.lite_llm import LiteLlm
from google.adk.runners import InMemoryRunner

from contextplay import Edit, Experiment

EXHIBITS = {"orbit": "Orbit opens at 10:30 in Hall B."}
PRICES = {"adult": "An adult ticket costs 12 euros.", "child": "A child ticket costs 5 euros."}
BAGS = {"backpack": "Backpacks go in the free lockers by the main entrance."}


def get_exhibit(name: str) -> str:
    """Return the opening time and hall of one exhibit."""
    return EXHIBITS.get(name.lower(), "No exhibit has that name.")


def get_ticket_price(visitor: str) -> str:
    """Return the ticket price for one visitor type: adult or child."""
    return PRICES.get(visitor.lower(), "Use adult or child.")


def get_bag_rule(bag: str) -> str:
    """Return the museum rule for one kind of bag, such as backpack."""
    return BAGS.get(bag.lower(), "Small bags may stay with you.")
```

ADK takes plain functions as tools. Each one answers one kind of question. The model reads the docstrings and picks.

## 3. Write the instruction you want to change

```python
litellm.suppress_debug_info = True  # hide its help texts
logging.getLogger("LiteLLM").setLevel(logging.ERROR)  # hide its notes about event loops
model = LiteLlm(os.environ.get("MODEL", "anthropic/claude-opus-5-6"), reasoning_effort="medium")

INSTRUCTION = "You plan museum visits. Look up every fact with a tool. Use at most three sentences."
RELEASE = {"planner": {"instruction": INSTRUCTION}}
```

The model reasons before it acts: it plans which tool to call, reads the result and plans again. `reasoning_effort` sets how much. `high` reasons longer and costs more, and can lead to more tool calls. Both runs use the same level. `RELEASE` tells ContextPlay which instruction it may change. The agent is one step, named `planner`. The two lines above `model` keep LiteLLM's own messages out of your output.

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

- `render` adds the instruction to the request. `recipe` holds the current instruction or the edited one. ADK has already prepared the rest: the conversation so far and the tools.
- `infer` sends the request. It is the only place in this file that calls the model. ADK's model call is asynchronous, so `asyncio.run` waits for the response.
- `text` joins the words of a response and leaves out the model's hidden reasoning.

## 5. Build the agent

```python
def workflow(question, invoke):
    async def through_contextplay(callback_context, llm_request):
        return await asyncio.to_thread(invoke, "planner", llm_request)

    agent = LlmAgent(
        name="planner",
        model=model,
        tools=[get_exhibit, get_ticket_price, get_bag_rule],
        before_model_callback=through_contextplay,
    )
    events = asyncio.run(InMemoryRunner(agent).run_debug(question, quiet=True))
    return text(events[-1])
```

ADK calls the model, runs the tools it asks for and calls the model again with the results, until the model answers. The agent has no `instruction`, because `render` adds it.

One argument belongs to ContextPlay: `before_model_callback`. For each model call:

1. ADK prepares the request and hands it to the callback.
2. The callback passes it to `invoke`, the function ContextPlay gives to `workflow`.
3. `invoke` saves the request, calls your `render` and `infer`, and saves the answer.
4. The callback returns that answer. ADK uses it and does not call the model itself.

`asyncio.to_thread` is there because ADK is asynchronous and `invoke` is not.

## 6. Compare two whole runs

```python
question = "Two adults, one child, one backpack: when can we see Orbit, and what do we pay?"
edit = Edit("planner", "instruction", INSTRUCTION + " Check the rule for any bag first.")
experiment = Experiment(RELEASE, render, infer, workflow)
for arm, run in experiment.run("workflow", edit, entry=question, compare=True).items():
    tools = [t.name for call in run["calls"] for t in call["response"].get_function_calls()]
    print(f"{arm}: {len(run['calls'])} model calls")
    print("  tools ", ", ".join(tools))
    print("  answer", run["result"])
```

`"workflow"` runs the whole agent from the question. With `compare=True` it does so twice: `baseline` with the current instruction, then `candidate` with the edited one. Each run saves its own calls, so you can list the tools each one asked for.

Run the file:

```sh
.venv/bin/python many_tools.py
```

```text
baseline: 3 model calls
  tools  get_exhibit, get_ticket_price, get_ticket_price
  answer Orbit opens at 10:30 in Hall B. You pay 29 euros.
candidate: 4 model calls
  tools  get_exhibit, get_ticket_price, get_ticket_price, get_bag_rule
  answer Orbit opens at 10:30 in Hall B. You pay 29 euros. Backpacks go in a locker.
```

This output comes from a scripted test model, so your calls and wording will differ. **Check** the two `tools` lines: only `candidate` should list `get_bag_rule`. If both do, the agent looked the rule up anyway, and this time the extra sentence made no difference. A live model can pick other tools on the next run, so run the file a few times before you keep or drop the sentence.

## What happened

Both runs went through the whole agent, tools included. That is workflow scope. In the output above, the extra sentence led to one more tool run and one more fact in the answer. To keep the edit, copy the sentence into `INSTRUCTION` and put your next idea in `Edit`.

**Limit.** Every tool really runs, both times. Before you compare an agent that sends mail or takes payments, swap those tools for test versions.

## If it does not match

- **`Missing Anthropic API Key`**, or **`AuthenticationError: OpenAIException`** with OpenAI: the key is not set in this terminal, or OpenAI refused it. Run the `export` lines again.
- **`LLM Provider NOT provided`**: the model name needs a slash after the provider, as in `openai/gpt-6.3-astra`.
- **An answer misses a fact, or says there is no such exhibit**: the model used another spelling, so the tool found nothing. Add `print([call["response"].get_function_calls() for call in run["calls"]])` as the last line of the loop to see what it asked for.
- **The run does not end**: the model keeps asking for tools. Press `Ctrl+C`, then check the tables and docstrings against step 2. ADK's own limit, `max_llm_calls`, does not count calls that go through this callback.

## See the same edit in Studio

![ContextPlay Studio with the planner workflow: the edited instruction, the calls of each run and both answers](screenshots/studio-museum-many-tools.png)

Studio is ContextPlay's web interface, and it runs on your own machine. This is the same question and edit there, offline and with a scripted model. Studio runs its own copy of the workflow, not your Python file, so its call counts differ. Its scripted model cannot choose tools, so both runs list the same three. [Open the museum workflows in Studio](studio-museum.md) shows how to get this screen.

## Next

- [Google ADK: a team of agents with tools and reasoning](example-adk-multi-agent.md) splits this work between three agents.
- [All five Google ADK examples](example-adk.md)
- [Replay a whole workflow](replay-workflow.md)

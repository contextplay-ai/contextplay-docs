# CrewAI: a team of agents with tools and reasoning

**Do** · Level 5 of 5 · 20 minutes · Python 3.11 to 3.13 (CrewAI does not support 3.14 or later), an Anthropic or OpenAI key · needs network

"Two adults, one child, one backpack: when can we see Orbit, and what do we pay?" This time a team answers, and each agent reasons about its own part. A scout looks up the hall, the time and the bag rule. A cashier adds up the tickets. A host writes one reply from their notes.

You want the reply to show how the price adds up: 12 + 12 + 5 = 29. The cashier works out the price, but the visitor only reads the host. If you change the cashier's instruction, does the change reach the visitor?

[![The scout and the cashier each read the question. The host reads the question and both answers, and writes one reply. The edited instruction goes to the cashier only](diagrams/example-agents-in-order.svg)](diagrams/example-agents-in-order.svg)

You write one file. The run shown below made 14 model calls. The agents decide which tools to use, so yours can make more or fewer. Each call is billed to your own key.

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

## 2. Write the tools and hand them out

Create a file named `multi_agent.py`. Every Python block on this page goes into it, in order.

```python
import logging
import os
from typing import Any

from crewai import LLM, Agent, BaseLLM, Crew, Task
from crewai.tools import tool

from contextplay import Edit, Experiment

EXHIBITS = {"orbit": "Orbit opens at 10:30 in Hall B."}
PRICES = {"adult": "An adult ticket costs 12 euros.", "child": "A child ticket costs 5 euros."}
BAGS = {"backpack": "Backpacks go in the free lockers by the main entrance."}


@tool
def get_exhibit(name: str) -> str:
    """Return the opening time and hall of one exhibit."""
    return EXHIBITS.get(name.lower(), "No exhibit has that name.")


@tool
def get_bag_rule(bag: str) -> str:
    """Return the museum rule for one kind of bag, such as backpack."""
    return BAGS.get(bag.lower(), "Small bags may stay with you.")


@tool
def get_ticket_price(visitor: str) -> str:
    """Return the ticket price for one visitor type: adult or child."""
    return PRICES.get(visitor.lower(), "Use adult or child.")


@tool
def add_up(prices: list[int]) -> int:
    """Add a list of ticket prices in euros."""
    return sum(prices)


TOOLS = {"scout": [get_exhibit, get_bag_rule], "cashier": [get_ticket_price, add_up]}
```

`TOOLS` gives each agent its own tools. The host has none: it only writes.

## 3. Write one instruction per agent

```python
logging.getLogger("crewai").setLevel(logging.ERROR)  # hide its notes about token counting
name = os.environ.get("MODEL", "anthropic/claude-opus-5-6")
# Both settings are for OpenAI: GPT-6 needs its Responses API for tools. Claude ignores them.
llm = LLM(model=name, api="responses", reasoning_effort="medium")

RELEASE = {
    "scout": {"instruction": "Look up the time, the hall and the bag rule. Use two sentences."},
    "cashier": {"instruction": "Look up each ticket price and add them up. Use one sentence."},
    "host": {"instruction": "Write one friendly reply from the notes. Leave no fact out."},
}
```

`RELEASE` tells ContextPlay which instructions it may change. With three entries, you can edit one agent and leave the other two alone.

`reasoning_effort` sets how much each agent reasons before it calls a tool or answers, for OpenAI models. CrewAI does not send it to Claude, which reasons at its own default.

## 4. Connect ContextPlay

```python
def render(step, recipe, inputs):
    system, *turns = inputs["messages"]
    system["content"] += "\n\n" + recipe["instruction"]
    return {"messages": [system, *turns], "tools": inputs["tools"]}


def infer(step, request):
    return llm.call(request["messages"], tools=request["tools"])
```

- `render` builds the request from one agent's instruction and what CrewAI prepared for that agent: the conversation so far and its tools. `recipe` holds that agent's instruction, current or edited. The first message is CrewAI's own description of the agent. `render` adds the instruction to the end of it.
- `infer` sends the request. It is the only place in this file that calls the model.

Both receive `step`, the name of the agent that is asking.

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

The two settings tell CrewAI that this model reads long inputs and can ask for tools.

## 6. Build the agents

```python
def make_agent(step, goal, invoke):
    return Agent(
        role=f"Museum {step}",
        goal=goal,
        backstory="You work at the front desk.",
        tools=TOOLS.get(step, []),
        llm=ThroughContextPlay(model=llm.model, step=step, invoke=invoke),
    )
```

The three agents share this function. `llm=ThroughContextPlay(...)` is the ContextPlay line. It stands where `llm=llm` would be, and it saves each call under the agent's own name. CrewAI requires a `model` name here, but the `llm` in `infer` decides which model answers.

## 7. Connect the team

```python
def workflow(question, invoke):
    scout = make_agent("scout", "Find the facts the visitor needs", invoke)
    cashier = make_agent("cashier", "Work out what the visitor pays", invoke)
    host = make_agent("host", "Answer the visitor's question", invoke)

    facts = Task(description=question, expected_output="The facts", agent=scout)
    price = Task(description=question, expected_output="The price", agent=cashier, context=[])
    reply = Task(
        description=question,
        expected_output="A reply to the visitor",
        agent=host,
        context=[facts, price],
    )
    return Crew(agents=[scout, cashier, host], tasks=[facts, price, reply]).kickoff().raw
```

The crew works through the tasks in order. `context` lists the earlier tasks whose answers a task may read:

- `context=[]` keeps the scout's notes away from the cashier. Without it, CrewAI hands over the answers of all earlier tasks.
- `context=[facts, price]` gives the host both answers. It gets the final text only, not the tool calls or the reasoning.

This is the handoff: the host knows the price only through the cashier's sentence.

## 8. Edit one agent and compare two whole runs

```python
question = "Two adults, one child, one backpack: when can we see Orbit, and what do we pay?"
edit = Edit("cashier", "instruction", RELEASE["cashier"]["instruction"] + " Show the sum.")
experiment = Experiment(RELEASE, render, infer, workflow)
for arm, run in experiment.run("workflow", edit, entry=question, compare=True).items():
    print(f"{arm}: {len(run['calls'])} model calls")
    for step in RELEASE:
        last = [call for call in run["calls"] if call["step"] == step][-1]
        print(f"  {step:8}{last['response']}")
```

`"workflow"` runs the whole team from the question, twice: `baseline` uses your three instructions, and `candidate` changes the cashier's only. The loop prints the last thing each agent said.

Run the file:

```sh
.venv/bin/python multi_agent.py
```

```text
baseline: 7 model calls
  scout   Orbit opens at 10:30 in Hall B. Backpacks go in a locker.
  cashier You pay 29 euros.
  host    Orbit opens at 10:30 in Hall B. You pay 29 euros. Backpacks go in a locker.
candidate: 7 model calls
  scout   Orbit opens at 10:30 in Hall B. Backpacks go in a locker.
  cashier You pay 12 + 12 + 5 = 29 euros.
  host    Orbit opens at 10:30 in Hall B. You pay 12 + 12 + 5 = 29 euros. Backpacks go in a locker.
```

This output comes from a scripted test model, so your calls and wording will differ. **Check** the `cashier` lines first: only `candidate` shows the sum. Then read the `host` lines to see whether the sum reached the visitor.

## What happened

| Agent | Instruction in `candidate` | Its last message |
| --- | --- | --- |
| Scout | Unchanged | Unchanged |
| Cashier | Edited | Now shows the sum |
| Host | Unchanged | Now shows the sum, because it reads the cashier's note |

You edited one agent and saw the effect on another one.

If a live host drops the sum, test a second edit. One run tests one edit, so first write `Show the sum.` into the cashier's text in `RELEASE`. Then change both `"cashier"` names in the `Edit` line to `"host"`, and `Show the sum.` to `Keep the sum.`

**Limit.** A live model can change the scout's words too, although nobody edited it. Compare the facts, not the exact words, and run the comparison a few times before you decide.

Every tool really runs, both times. Before you compare a team that sends mail or takes payments, swap those tools for test versions.

## If it does not match

- **`ANTHROPIC_API_KEY is required for model 'claude-opus-5-6' but is not set`**: the key is not set in this terminal. Run the `export` lines again. You do not need the `.env` file that the message suggests.
- **`OPENAI_API_KEY is required for model`**: with Claude, `MODEL` is left over from another framework, so run `unset MODEL`. With OpenAI, the key is not set.
- **The host leaves out a fact**: print `run["calls"][-1]["request"]` and check that the notes contain it. If they do not, look at the agent before it.
- **`unknown step or field`**: the first two arguments of `Edit` must be names from `RELEASE`, such as `"cashier"` and `"instruction"`.

## See the same edit in Studio

![ContextPlay Studio with the three-agent museum workflow: the scout, cashier and host, and both replies](screenshots/studio-museum-multi-agent.png)

Studio is ContextPlay's web interface, and it runs on your own machine. This is the same question and edit there, offline and with a scripted model. Studio runs its own copy of the workflow, not your Python file, so its call counts differ. [Open the museum workflows in Studio](studio-museum.md) shows how to get this screen.

## Next

- [Use ContextPlay in your own app](your-own-app.md) applies these steps to code you already have.
- [All five CrewAI examples](example-crewai.md)
- [Replay a whole workflow](replay-workflow.md)

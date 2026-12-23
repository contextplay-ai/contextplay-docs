# CrewAI: one agent with several tools and reasoning

**Do** · Level 4 of 5 · 15 minutes · Python 3.11 to 3.13 (CrewAI does not support 3.14 or later), an Anthropic or OpenAI key · needs network

"Two adults, one child, one backpack: when can we see Orbit, and what do we pay?" The agent has to reason: which facts does it need, which tool has each one, and what is the total? Its answer forgets the backpack. You add a sentence: "Check the rule for any bag first." Does the agent now look it up?

An edit like this can change which tools the agent picks. One saved call cannot show that, so you run the whole agent twice and compare the two runs.

[![The same question goes to the planner with the current instruction and to the planner with the edited instruction. Each one chooses its own tools and gives its own answer](diagrams/example-many-tools.svg)](diagrams/example-many-tools.svg)

You write one file. The run shown below made seven model calls. The model decides which tools to use, so yours can make more or fewer. Each call is billed to your own key.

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

## 2. Write three tools

Create a file named `many_tools.py`. Every Python block on this page goes into it, in order.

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
def get_ticket_price(visitor: str) -> str:
    """Return the ticket price for one visitor type: adult or child."""
    return PRICES.get(visitor.lower(), "Use adult or child.")


@tool
def get_bag_rule(bag: str) -> str:
    """Return the museum rule for one kind of bag, such as backpack."""
    return BAGS.get(bag.lower(), "Small bags may stay with you.")
```

Each tool answers one kind of question. The model reads the docstrings and picks.

## 3. Write the instruction you want to change

```python
logging.getLogger("crewai").setLevel(logging.ERROR)  # hide its notes about token counting
name = os.environ.get("MODEL", "anthropic/claude-opus-5-6")
# Both settings are for OpenAI: GPT-6 needs its Responses API for tools. Claude ignores them.
llm = LLM(model=name, api="responses", reasoning_effort="medium")

INSTRUCTION = "Look up every fact with a tool. Use at most three sentences."
RELEASE = {"planner": {"instruction": INSTRUCTION}}
```

The model reasons before it acts: it decides which tool to call, reads the result and decides again. This is the model's own reasoning, not CrewAI's `reasoning` or `planning_config` option. Those make extra model calls. `reasoning_effort` sets how much the model reasons, for OpenAI models. `high` reasons longer and costs more, and can lead to more tool calls. Both runs use the same level. CrewAI does not send it to Claude, which reasons at its own default. `RELEASE` tells ContextPlay which instruction it may change. The agent is one step, named `planner`.

## 4. Connect ContextPlay

```python
def render(step, recipe, inputs):
    system, *turns = inputs["messages"]
    system["content"] += "\n\n" + recipe["instruction"]
    return {"messages": [system, *turns], "tools": inputs["tools"]}


def infer(step, request):
    return llm.call(request["messages"], tools=request["tools"])
```

- `render` builds the request from an instruction and what CrewAI prepared: the conversation so far and the agent's tools. `recipe` holds the current instruction or the edited one. The first message is CrewAI's own description of the agent. `render` adds your instruction to the end of it.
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

The two settings tell CrewAI that this model reads long inputs and can ask for tools.

## 6. Build the agent

```python
def workflow(question, invoke):
    planner = Agent(
        role="Museum visit planner",
        goal="Answer the visitor's question",
        backstory="You work at the front desk.",
        tools=[get_exhibit, get_ticket_price, get_bag_rule],
        llm=ThroughContextPlay(model=llm.model, step="planner", invoke=invoke),
    )
    task = Task(description=question, expected_output="A reply to the visitor", agent=planner)
    return Crew(agents=[planner], tasks=[task]).kickoff().raw
```

`kickoff` calls the model, runs the tools it asks for and calls it again, until the model answers. One line belongs to ContextPlay: `llm=ThroughContextPlay(...)`. It stands where `llm=llm` would be. Every model call in the loop goes through it and is saved. CrewAI requires a `model` name here, but the `llm` in `infer` decides which model answers.

## 7. Compare two whole runs

```python
question = "Two adults, one child, one backpack: when can we see Orbit, and what do we pay?"
edit = Edit("planner", "instruction", INSTRUCTION + " Check the rule for any bag first.")
experiment = Experiment(RELEASE, render, infer, workflow)
for arm, run in experiment.run("workflow", edit, entry=question, compare=True).items():
    turns = run["calls"][-1]["inputs"]["messages"]
    tools = [turn["name"] for turn in turns if turn["role"] == "tool"]
    print(f"{arm}: {len(run['calls'])} model calls")
    print("  tools ", ", ".join(tools))
    print("  answer", run["result"])
```

`"workflow"` runs the whole agent from the question. With `compare=True` it does so twice: `baseline` with the current instruction, then `candidate` with the edited one. Each run saves its own calls. The last saved call holds the whole conversation, so you can list the tools that ran.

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

- **`ANTHROPIC_API_KEY is required for model 'claude-opus-5-6' but is not set`**: the key is not set in this terminal. Run the `export` lines again. You do not need the `.env` file that the message suggests.
- **`OPENAI_API_KEY is required for model`**: with Claude, `MODEL` is left over from another framework, so run `unset MODEL`. With OpenAI, the key is not set.
- **An answer misses a fact, or says there is no such exhibit**: the model used another spelling, so the tool found nothing. Add `print(turns)` as the last line of the loop to see what it asked for.
- **A run makes many more calls than shown**: the model keeps asking for tools. CrewAI stops it after 25 rounds at the latest and asks for a final answer. Check the tables and docstrings against step 2.

## See the same edit in Studio

![ContextPlay Studio with the planner workflow: the edited instruction, the calls of each run and both answers](screenshots/studio-museum-many-tools.png)

Studio is ContextPlay's web interface, and it runs on your own machine. This is the same question and edit there, offline and with a scripted model. Studio runs its own copy of the workflow, not your Python file, so its call counts differ. Its scripted model cannot choose tools, so both runs list the same three. [Open the museum workflows in Studio](studio-museum.md) shows how to get this screen.

## Next

- [CrewAI: a team of agents with tools and reasoning](example-crewai-multi-agent.md) splits this work between three agents.
- [All five CrewAI examples](example-crewai.md)
- [Replay a whole workflow](replay-workflow.md)

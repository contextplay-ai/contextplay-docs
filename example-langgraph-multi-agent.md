# LangGraph: a team of agents with tools and reasoning

**Do** · Level 5 of 5 · 20 minutes · Python 3.11 or later, an Anthropic or OpenAI key · needs network

"Two adults, one child, one backpack: when can we see Orbit, and what do we pay?" This time a team answers, and each agent reasons about its own part. A scout looks up the hall, the time and the bag rule. A cashier adds up the tickets. A host writes one reply from their notes.

You want the reply to show how the price adds up: 12 + 12 + 5 = 29. The cashier works out the price, but the visitor only reads the host. If you change the cashier's instruction, does the change reach the visitor?

[![The scout and the cashier each read the question. The host reads the question and both answers, and writes one reply. The edited instruction goes to the cashier only](diagrams/example-agents-in-order.svg)](diagrams/example-agents-in-order.svg)

You write one file. The run shown below made 14 model calls. The agents decide which tools to use, so yours can make more or fewer. Each call is billed to your own key.

## 1. Set up

If you did another LangGraph level, keep its folder and terminal and go to step 2. After another framework, open a new terminal first.

```sh
mkdir museum-langgraph
cd museum-langgraph
python3 -m venv .venv
.venv/bin/python -m pip install contextplay==0.1.0 langgraph==1.3.3 langchain==1.7.0 \
  langchain-anthropic==1.9.3 langchain-openai==1.8.11
export ANTHROPIC_API_KEY="paste-your-key-here"
```

To use OpenAI, replace the last line with these two:

```sh
export OPENAI_API_KEY="paste-your-key-here"
export MODEL="openai:gpt-6.3-astra"
```

[Choose a model and set up your key](example-real-models.md) covers other models, cost and data retention.

## 2. Write the tools and hand them out

Create a file named `multi_agent.py`. Every Python block on this page goes into it, in order.

```python
import os

from langchain.chat_models import init_chat_model
from langchain.tools import tool
from langgraph.graph import START, MessagesState, StateGraph
from langgraph.prebuilt import ToolNode, tools_condition
from typing_extensions import TypedDict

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
name = os.environ.get("MODEL", "anthropic:claude-opus-5-6")
model = init_chat_model(name, reasoning_effort="medium")
```

`TOOLS` gives each agent its own tools. The host has none: it only writes. `reasoning_effort` sets how much each agent reasons before it calls a tool or answers.

## 3. Write one instruction per agent

```python
RELEASE = {
    "scout": {"instruction": "Look up the time, the hall and the bag rule. Use two sentences."},
    "cashier": {"instruction": "Look up each ticket price and add them up. Use one sentence."},
    "host": {"instruction": "Write one friendly reply from the notes. Leave no fact out."},
}
```

`RELEASE` tells ContextPlay which instructions it may change. With three entries, you can edit one agent and leave the other two alone.

## 4. Connect ContextPlay

```python
def render(step, recipe, inputs):
    return [{"role": "system", "content": recipe["instruction"]}, *inputs]


def infer(step, request):
    tools = TOOLS.get(step)
    return (model.bind_tools(tools) if tools else model).invoke(request)
```

- `render` puts that agent's instruction in front of its conversation. `recipe` holds that agent's instruction, current or edited.
- `infer` sends the request with that agent's tools. It is the only place in this file that calls the model.

Both receive `step`, the name of the agent that is asking.

## 5. Build the agents

```python
def run_agent(step, text, invoke):
    """One agent is a small graph: the model asks for tools until it can answer."""

    def think(state):
        return {"messages": [invoke(step, state["messages"])]}

    graph = StateGraph(MessagesState)
    graph.add_node("think", think)
    graph.add_node("tools", ToolNode(TOOLS[step]))
    graph.add_edge(START, "think")
    graph.add_conditional_edges("think", tools_condition)
    graph.add_edge("tools", "think")
    state = graph.compile().invoke({"messages": [{"role": "user", "content": text}]})
    return state["messages"][-1].text
```

The scout and the cashier share this loop. `invoke(step, state["messages"])` is the ContextPlay line. ContextPlay gives `invoke` to `workflow`, which you write next. It saves each call under the agent's own name.

## 6. Connect the team

```python
class Visit(TypedDict):
    question: str
    facts: str
    price: str
    reply: str


def workflow(question, invoke):
    def scout(state):
        return {"facts": run_agent("scout", state["question"], invoke)}

    def cashier(state):
        return {"price": run_agent("cashier", state["question"], invoke)}

    def host(state):
        notes = f"Question: {state['question']}\nScout: {state['facts']}\nCashier: {state['price']}"
        return {"reply": invoke("host", [{"role": "user", "content": notes}]).text}

    team = StateGraph(Visit)
    team.add_node("scout", scout)
    team.add_node("cashier", cashier)
    team.add_node("host", host)
    team.add_edge(START, "scout")
    team.add_edge("scout", "cashier")
    team.add_edge("cashier", "host")
    return team.compile().invoke({"question": question})["reply"]
```

The outer graph runs the agents in order. The scout and the cashier each read the question. The host reads the question and their final texts, not their tool calls or their reasoning. This is the handoff: the host knows the price only through the cashier's sentence.

## 7. Edit one agent and compare two whole runs

```python
question = "Two adults, one child, one backpack: when can we see Orbit, and what do we pay?"
edit = Edit("cashier", "instruction", RELEASE["cashier"]["instruction"] + " Show the sum.")
experiment = Experiment(RELEASE, render, infer, workflow)
for arm, run in experiment.run("workflow", edit, entry=question, compare=True).items():
    print(f"{arm}: {len(run['calls'])} model calls")
    for step in RELEASE:
        last = [call for call in run["calls"] if call["step"] == step][-1]
        print(f"  {step:8}{last['response'].text}")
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

- **`Anthropic authentication failed: no API key or authorization credentials were provided`**, or **`Missing credentials`** with OpenAI: the key is not set in this terminal. Run the `export` lines again.
- **The host leaves out a fact**: print `run["calls"][-1]["request"]` and check that the notes contain it. If they do not, look at the agent before it.
- **`unknown step or field`**: the first two arguments of `Edit` must be names from `RELEASE`, such as `"cashier"` and `"instruction"`.

## See the same edit in Studio

![ContextPlay Studio with the three-agent museum workflow: the scout, cashier and host, and both replies](screenshots/studio-museum-multi-agent.png)

Studio is ContextPlay's web interface, and it runs on your own machine. This is the same question and edit there, offline and with a scripted model. Studio runs its own copy of the workflow, not your Python file, so its call counts differ. [Open the museum workflows in Studio](studio-museum.md) shows how to get this screen.

## Next

- [Use ContextPlay in your own app](your-own-app.md) applies these steps to code you already have.
- [All five LangGraph examples](example-langgraph.md)
- [Replay a whole workflow](replay-workflow.md)

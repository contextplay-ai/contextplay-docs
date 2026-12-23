# LangChain: a team of agents with tools and reasoning

**Do** · Level 5 of 5 · 20 minutes · Python 3.11 or later, an Anthropic or OpenAI key · needs network

"Two adults, one child, one backpack: when can we see Orbit, and what do we pay?" This time a team answers, and each agent reasons about its own part. A host takes the question and asks two specialists. A scout looks up the hall, the time and the bag rule. A cashier adds up the tickets. The host writes one reply from what they say.

You want the reply to show how the price adds up: 12 + 12 + 5 = 29. The cashier works out the price, but the visitor only reads the host. If you change the cashier's instruction, does the change reach the visitor?

[![The question goes to the host. The host asks the scout and the cashier, and writes one reply from their answers. The edited instruction goes to the cashier only](diagrams/example-host-and-specialists.svg)](diagrams/example-host-and-specialists.svg)

You write one file. The run shown below made 16 model calls. The agents decide which tools to use, so yours can make more or fewer. Each call is billed to your own key.

## 1. Set up

If you did another LangChain level, keep its folder and terminal and go to step 2. After another framework, open a new terminal first.

```sh
mkdir museum-langchain
cd museum-langchain
python3 -m venv .venv
.venv/bin/python -m pip install contextplay==0.1.0 langchain==1.7.0 \
  langchain-anthropic==1.9.3 langchain-openai==1.8.11
export ANTHROPIC_API_KEY="paste-your-key-here"
```

To use OpenAI, replace the last line with these two:

```sh
export OPENAI_API_KEY="paste-your-key-here"
export MODEL="openai:gpt-6.3-astra"
```

[Choose a model and set up your key](example-real-models.md) covers other models, cost and data retention.

## 2. Write four tools

Create a file named `multi_agent.py`. Every Python block on this page goes into it, in order.

```python
import os

from langchain.agents import create_agent
from langchain.agents.middleware import wrap_model_call
from langchain.chat_models import init_chat_model
from langchain.tools import tool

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


name = os.environ.get("MODEL", "anthropic:claude-opus-5-6")
model = init_chat_model(name, reasoning_effort="medium")
```

The first two tools are for the scout, the last two for the cashier. You hand them out in step 6. `reasoning_effort` sets how much each agent reasons before it calls a tool or answers.

## 3. Write one instruction per agent

```python
RELEASE = {
    "host": {
        "instruction": (
            "Ask the scout and the cashier, then write one friendly reply. Leave no fact out."
        )
    },
    "scout": {"instruction": "Look up the time, the hall and the bag rule. Use two sentences."},
    "cashier": {"instruction": "Look up each ticket price and add them up. Use one sentence."},
}
```

`RELEASE` tells ContextPlay which instructions it may change. With three entries, you can edit one agent and leave the other two alone.

## 4. Connect ContextPlay

```python
def render(step, recipe, inputs):
    system = {"role": "system", "content": recipe["instruction"]}
    return {"messages": [system, *inputs["messages"]], "tools": inputs["tools"]}


def infer(step, request):
    return model.bind_tools(request["tools"]).invoke(request["messages"])
```

- `render` puts that agent's instruction in front of its conversation. `recipe` holds that agent's instruction, current or edited.
- `infer` tells the model which tools that agent has and sends the messages. It is the only place in this file that calls the model.

Each agent has its own tools. That is why `inputs` holds two things here: the messages and the tools.

## 5. Build the agents

```python
def run_agent(step, tools, text, invoke):
    """Run one agent until it answers, and return its final text only."""

    @wrap_model_call
    def through_contextplay(request, handler):
        tool_data = model.bind_tools(request.tools).kwargs["tools"]
        return invoke(step, {"messages": request.messages, "tools": tool_data})

    agent = create_agent(model, tools, middleware=[through_contextplay])
    state = agent.invoke({"messages": [{"role": "user", "content": text}]})
    return state["messages"][-1].text
```

All three agents use this function. `create_agent` is LangChain's usual agent loop: it calls the model and runs the tools the model asks for, until the model answers.

`through_contextplay` is a middleware: a function that sits between the agent and the model. It passes the conversation and the agent's tools to `invoke`, which ContextPlay gives to `workflow` in the next step. This is the one place where ContextPlay joins in. It saves each call under the agent's own name. The agents get no `system_prompt`, because `render` adds the instruction.

`tool_data` is the tool list that LangChain would send to the model, as plain data: each tool's name, description and inputs. ContextPlay copies what you pass to `invoke`, and it cannot copy a tool that holds an open connection.

## 6. Connect the team

```python
def workflow(question, invoke):
    @tool
    def ask_scout(request: str) -> str:
        """Ask the scout about opening times, halls and bag rules."""
        return run_agent("scout", [get_exhibit, get_bag_rule], request, invoke)

    @tool
    def ask_cashier(request: str) -> str:
        """Ask the cashier what a group of visitors pays."""
        return run_agent("cashier", [get_ticket_price, add_up], request, invoke)

    return run_agent("host", [ask_scout, ask_cashier], question, invoke)
```

The host's two tools are the other agents. LangChain calls this pattern [subagents](https://docs.langchain.com/oss/python/langchain/multi-agent/subagents). The host reads the two docstrings, decides whom to ask and writes the `request`. When it asks both at once, LangChain runs them side by side.

Each agent hands back its final text only, not its tool calls or its reasoning. So the host knows the price only through the cashier's sentence.

## 7. Edit one agent and compare two whole runs

```python
question = "Two adults, one child, one backpack: when can we see Orbit, and what do we pay?"
edit = Edit("cashier", "instruction", RELEASE["cashier"]["instruction"] + " Show the sum.")
experiment = Experiment(RELEASE, render, infer, workflow)
for arm, run in experiment.run("workflow", edit, entry=question, compare=True).items():
    print(f"{arm}: {len(run['calls'])} model calls")
    for step in RELEASE:
        said = [call["response"].text for call in run["calls"] if call["step"] == step]
        print(f"  {step:8}{said[-1] if said else 'was not asked'}")
```

`"workflow"` runs the whole team from the question, twice: `baseline` uses your three instructions, and `candidate` changes the cashier's only. The loop finds each agent's calls by name and prints the last thing it said.

Run the file:

```sh
.venv/bin/python multi_agent.py
```

```text
baseline: 8 model calls
  host    Orbit opens at 10:30 in Hall B. You pay 29 euros. Backpacks go in a locker.
  scout   Orbit opens at 10:30 in Hall B. Backpacks go in a locker.
  cashier You pay 29 euros.
candidate: 8 model calls
  host    Orbit opens at 10:30 in Hall B. You pay 12 + 12 + 5 = 29 euros. Backpacks go in a locker.
  scout   Orbit opens at 10:30 in Hall B. Backpacks go in a locker.
  cashier You pay 12 + 12 + 5 = 29 euros.
```

This output comes from a scripted test model, so your calls and wording will differ. **Check** the `cashier` lines first: only `candidate` shows the sum. Then read the `host` lines to see whether the sum reached the visitor.

## What happened

| Agent | Instruction in `candidate` | Its last message |
| --- | --- | --- |
| Host | Unchanged | Now shows the sum, because it reads the cashier's answer |
| Scout | Unchanged | Unchanged |
| Cashier | Edited | Now shows the sum |

You edited one agent and saw the effect on another one.

If a live host drops the sum, test a second edit. One run tests one edit, so first write `Show the sum.` into the cashier's text in `RELEASE`. Then change both `"cashier"` names in the `Edit` line to `"host"`, and `Show the sum.` to `Keep the sum.`

**Limit.** A live model can change the scout's words too, although nobody edited it: the host writes a new request in each run. Compare the facts, not the exact words, and run the comparison a few times before you decide.

Every tool really runs, both times. Before you compare a team that sends mail or takes payments, swap those tools for test versions.

## If it does not match

- **`Anthropic authentication failed: no API key or authorization credentials were provided`**, or **`Missing credentials`** with OpenAI: the key is not set in this terminal. Run the `export` lines again.
- **`0 model calls`**: the agents answered, but not through ContextPlay. Check that `create_agent` has `middleware=[through_contextplay]`.
- **A line says `was not asked`**: the host answered without that agent. Check the two docstrings in step 6 and the host's instruction.
- **The host leaves out a fact**: print `run["calls"][-1]["request"]["messages"]` and look for it in the results of `ask_scout` and `ask_cashier`. If it is not there, look at the agent that should have found it.
- **`unknown step or field`**: the first two arguments of `Edit` must be names from `RELEASE`, such as `"cashier"` and `"instruction"`.

## See the same edit in Studio

![ContextPlay Studio with the three-agent museum workflow: the scout, cashier and host, and both replies](screenshots/studio-museum-multi-agent.png)

Studio is ContextPlay's web interface, and it runs on your own machine. This is the same question and edit there, offline and with a scripted model. Studio runs its own copy of the workflow, not your Python file, so its call counts differ. [Open the museum workflows in Studio](studio-museum.md) shows how to get this screen.

## Next

- [Use ContextPlay in your own app](your-own-app.md) applies these steps to code you already have.
- [All five LangChain examples](example-langchain.md)
- [Replay a whole workflow](replay-workflow.md)

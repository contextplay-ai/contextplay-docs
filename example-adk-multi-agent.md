# Google ADK: a team of agents with tools and reasoning

**Do** · Level 5 of 5 · 20 minutes · Python 3.11 or later, an Anthropic or OpenAI key · needs network

"Two adults, one child, one backpack: when can we see Orbit, and what do we pay?" This time a team answers, and each agent reasons about its own part. A host takes the question and asks two specialists. The scout looks up the hall, the time and the bag rule. The cashier adds up the tickets. The host writes one reply from what they say.

You want the reply to show how the price adds up: 12 + 12 + 5 = 29. The cashier works out the price, but the visitor only reads the host. If you change the cashier's instruction, does the change reach the visitor?

[![The question goes to the host. The host asks the scout and the cashier, then writes one reply. The edited instruction goes to the cashier only](diagrams/example-host-and-specialists.svg)](diagrams/example-host-and-specialists.svg)

You write one file. The run shown below made 16 model calls. The agents decide which tools to use, so yours can make more or fewer. Each call is billed to your own key.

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

## 2. Write the tools and hand them out

Create a file named `multi_agent.py`. Every Python block on this page goes into it, in order.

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


def get_bag_rule(bag: str) -> str:
    """Return the museum rule for one kind of bag, such as backpack."""
    return BAGS.get(bag.lower(), "Small bags may stay with you.")


def get_ticket_price(visitor: str) -> str:
    """Return the ticket price for one visitor type: adult or child."""
    return PRICES.get(visitor.lower(), "Use adult or child.")


def add_up(prices: list[int]) -> int:
    """Add a list of ticket prices in euros."""
    return sum(prices)


TOOLS = {"scout": [get_exhibit, get_bag_rule], "cashier": [get_ticket_price, add_up]}
litellm.suppress_debug_info = True  # hide its help texts
logging.getLogger("LiteLLM").setLevel(logging.ERROR)  # hide its notes about event loops
model = LiteLlm(os.environ.get("MODEL", "anthropic/claude-opus-5-6"), reasoning_effort="medium")
```

`TOOLS` gives each specialist its own tools. `reasoning_effort` sets how much each agent reasons before it calls a tool or answers. The two lines above `model` keep LiteLLM's own messages out of your output.

## 3. Write one instruction per agent

```python
RELEASE = {
    "scout": {"instruction": "Look up the time, the hall and the bag rule. Use two sentences."},
    "cashier": {"instruction": "Look up each ticket price and add them up. Use one sentence."},
    "host": {
        "instruction": (
            "Ask the scout and the cashier, then write one friendly reply. Leave no fact out."
        )
    },
}
```

`RELEASE` tells ContextPlay which instructions it may change. With three entries, you can edit one agent and leave the other two alone.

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

- `render` adds that agent's instruction to the request. `recipe` holds that agent's instruction, current or edited. ADK has already prepared the rest: the agent's conversation and its tools.
- `infer` sends the request. It is the only place in this file that calls the model. ADK's model call is asynchronous, so `asyncio.run` waits for the response.
- `text` joins the words of a response and leaves out the model's hidden reasoning.

## 5. Build the specialists

```python
def specialist(name, description, hook):
    return LlmAgent(
        name=name,
        description=description,
        model=model,
        tools=TOOLS[name],
        mode="single_turn",
        disallow_transfer_to_parent=True,
        disallow_transfer_to_peers=True,
        before_model_callback=hook,
    )
```

The scout and the cashier share this function.

- `mode="single_turn"` makes the agent a helper. It gets one request, answers it and never talks to the visitor.
- The two `disallow_transfer` settings keep it from passing the request on to another agent.
- `description` tells the host what to ask this agent for.
- `hook` is the ContextPlay callback from the next step.

ADK's guide [Build collaborative agent teams](https://adk.dev/workflows/collaboration/) describes the other modes.

## 6. Build the team

```python
def workflow(question, invoke):
    async def through_contextplay(callback_context, llm_request):
        return await asyncio.to_thread(invoke, callback_context.agent_name, llm_request)

    scout = specialist("scout", "Knows opening times, halls and bag rules.", through_contextplay)
    cashier = specialist("cashier", "Knows ticket prices and totals.", through_contextplay)
    host = LlmAgent(
        name="host",
        model=model,
        sub_agents=[scout, cashier],
        before_model_callback=through_contextplay,
    )
    events = asyncio.run(InMemoryRunner(host).run_debug(question, quiet=True))
    return text(events[-1])
```

`sub_agents` puts the scout and the cashier in the host's team. Because of `mode="single_turn"`, ADK offers them to the host as tools. The host decides whom to ask and writes the request. When it asks both at once, ADK runs them side by side.

This is the handoff. A specialist sees only the host's request, not the visitor's question. The host sees only the specialist's final text, not its tool calls or its reasoning. It knows the price only through the cashier's sentence.

All three agents share one callback. For each model call:

1. ADK prepares the request and hands it to the callback.
2. The callback passes it to `invoke`, the function ContextPlay gives to `workflow`, under the agent's own name, `callback_context.agent_name`.
3. `invoke` saves the request, calls your `render` and `infer`, and saves the answer.
4. The callback returns that answer. ADK uses it and does not call the model itself.

`asyncio.to_thread` is there because ADK is asynchronous and `invoke` is not.

## 7. Edit one agent and compare two whole runs

```python
question = "Two adults, one child, one backpack: when can we see Orbit, and what do we pay?"
edit = Edit("cashier", "instruction", RELEASE["cashier"]["instruction"] + " Show the sum.")
experiment = Experiment(RELEASE, render, infer, workflow)
for arm, run in experiment.run("workflow", edit, entry=question, compare=True).items():
    print(f"{arm}: {len(run['calls'])} model calls")
    last = {call["step"]: text(call["response"]) for call in run["calls"]}
    for step in RELEASE:
        print(f"  {step:8}{last.get(step, 'was not asked')}")
```

`"workflow"` runs the whole team from the question, twice: `baseline` uses your three instructions, and `candidate` changes the cashier's only. `last` keeps the last thing each agent said.

Run the file:

```sh
.venv/bin/python multi_agent.py
```

```text
baseline: 8 model calls
  scout   Orbit opens at 10:30 in Hall B. Backpacks go in a locker.
  cashier You pay 29 euros.
  host    Orbit opens at 10:30 in Hall B. You pay 29 euros. Backpacks go in a locker.
candidate: 8 model calls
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
| Host | Unchanged | Now shows the sum, because it reads the cashier's answer |

You edited one agent and saw the effect on another one.

If a live host drops the sum, test a second edit. One run tests one edit, so first write `Show the sum.` into the cashier's text in `RELEASE`. Then change both `"cashier"` names in the `Edit` line to `"host"`, and `Show the sum.` to `Keep the sum.`

**Limit.** A live host words its requests anew in every run. The scout's answer can change too, although nobody edited it. Compare the facts, not the exact words, and run the comparison a few times before you decide.

Every tool really runs, both times. Before you compare a team that sends mail or takes payments, swap those tools for test versions.

## If it does not match

- **`Missing Anthropic API Key`**, or **`AuthenticationError: OpenAIException`** with OpenAI: the key is not set in this terminal, or OpenAI refused it. Run the `export` lines again.
- **`LLM Provider NOT provided`**: the model name needs a slash after the provider, as in `openai/gpt-6.3-astra`.
- **A line says `was not asked`**: the host answered without that agent. If that is the cashier, your edit was not tested. Check the two descriptions in step 6 and the host's instruction, then run the file again.
- **The host leaves out a fact**: print `run["calls"][-1]["request"].contents` and check that a specialist's answer contains it. If not, look at that specialist.

## See the same edit in Studio

![ContextPlay Studio with the three-agent museum workflow: the scout, cashier and host, and both replies](screenshots/studio-museum-multi-agent.png)

Studio is ContextPlay's web interface, and it runs on your own machine. This is the same question and edit there, offline and with a scripted model. Studio runs its own copy of the workflow, not your Python file, so its call counts differ. [Open the museum workflows in Studio](studio-museum.md) shows how to get this screen.

## Next

- [Use ContextPlay in your own app](your-own-app.md) applies these steps to code you already have.
- [All five Google ADK examples](example-adk.md)
- [Replay a whole workflow](replay-workflow.md)

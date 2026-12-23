# Plain Python: a team of agents with tools and reasoning

**Do** · Level 5 of 5 · 20 minutes · Python 3.11 or later, an Anthropic key · needs network

"Two adults, one child, one backpack: when can we see Orbit, and what do we pay?" This time a team answers, and each agent reasons about its own part. A scout looks up the hall, the time and the bag rule. A cashier adds up the tickets. A host writes one reply from their notes.

You want the reply to show how the price adds up: 12 + 12 + 5 = 29. The cashier works out the price, but the visitor only reads the host. If you change the cashier's instruction, does the change reach the visitor?

[![The scout and the cashier each read the question. The host reads the question and both answers, and writes one reply. The edited instruction goes to the cashier only](diagrams/example-agents-in-order.svg)](diagrams/example-agents-in-order.svg)

You write one file. The run shown below made 14 model calls. The agents decide which tools to use, so yours can make more or fewer. Each call is billed to your own key.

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

## 2. Write the tools and hand them out

Create a file named `multi_agent.py`. Every Python block on this page goes into it, in order.

```python
import os

import anthropic

from contextplay import Edit, Experiment

EXHIBITS = {"orbit": "Orbit opens at 10:30 in Hall B."}
PRICES = {"adult": "An adult ticket costs 12 euros.", "child": "A child ticket costs 5 euros."}
BAGS = {"backpack": "Backpacks go in the free lockers by the main entrance."}


def get_exhibit(name):
    """Return the opening time and hall of one exhibit."""
    return EXHIBITS.get(name.lower(), "No exhibit has that name.")


def get_bag_rule(bag):
    """Return the museum rule for one kind of bag, such as backpack."""
    return BAGS.get(bag.lower(), "Small bags may stay with you.")


def get_ticket_price(visitor):
    """Return the ticket price for one visitor type: adult or child."""
    return PRICES.get(visitor.lower(), "Use adult or child.")


def add_up(prices):
    """Add a list of ticket prices in euros."""
    return str(sum(prices))
```

Each function answers one kind of question. Next, decide which agent gets which one.

```python
def describe(function, **arguments):
    """Tell the model what a function is called, what it does and what it takes."""
    schema = {"type": "object", "properties": arguments, "required": list(arguments)}
    return {"name": function.__name__, "description": function.__doc__, "input_schema": schema}


TEXT = {"type": "string"}
NUMBERS = {"type": "array", "items": {"type": "integer"}}
TOOLS = {
    "scout": [describe(get_exhibit, name=TEXT), describe(get_bag_rule, bag=TEXT)],
    "cashier": [describe(get_ticket_price, visitor=TEXT), describe(add_up, prices=NUMBERS)],
}
FUNCTIONS = {
    "get_exhibit": get_exhibit,
    "get_bag_rule": get_bag_rule,
    "get_ticket_price": get_ticket_price,
    "add_up": add_up,
}


def run_tool(call):
    result = FUNCTIONS[call["name"]](**call["input"])
    return {"type": "tool_result", "tool_use_id": call["id"], "content": result}
```

- `describe` turns a function into the dictionary Claude expects. The function's name and docstring become `name` and `description`. The other arguments become `input_schema`: `prices=NUMBERS` says that `add_up` takes a list of whole numbers called `prices`.
- `TOOLS` gives each agent its own tools. The host has none: it only writes.
- `run_tool` runs the function an agent picked and wraps the result for Claude.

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
client = anthropic.Anthropic()
MODEL = os.environ.get("MODEL", "claude-opus-5-6")


def render(step, recipe, inputs):
    request = {"system": recipe["instruction"], "messages": inputs}
    if step in TOOLS:
        request["tools"] = TOOLS[step]
    return request


def infer(step, request):
    response = client.messages.create(
        model=MODEL, max_tokens=16000, output_config={"effort": "medium"}, **request
    )
    return [block.to_dict() for block in response.content]
```

- `render` builds the request: that agent's instruction, its conversation and its tools, if it has any. `recipe` holds that agent's instruction, current or edited.
- `infer` sends the request. It is the only place in this file that calls the model.

Both receive `step`, the name of the agent that is asking. `client` reads your key from `ANTHROPIC_API_KEY`. `effort` sets how much each agent reasons before it calls a tool or answers. `to_dict()` makes each block of the reply a plain dictionary, so you can save it and send it back unchanged.

## 5. Build the agents

```python
def text_of(blocks):
    return "".join(block["text"] for block in blocks if block["type"] == "text")


def run_agent(step, text, invoke):
    """One agent is a loop: the model asks for tools until it can answer."""
    messages = [{"role": "user", "content": text}]
    while True:
        reply = invoke(step, messages)
        messages.append({"role": "assistant", "content": reply})
        calls = [block for block in reply if block["type"] == "tool_use"]
        if not calls:
            return text_of(reply)
        messages.append({"role": "user", "content": [run_tool(call) for call in calls]})
```

The three agents share this loop. It asks the model, runs the tools it asks for, sends all the results back in one turn and asks again. It ends when a reply asks for no tool. The host has no tools, so it is done after one call.

`invoke(step, messages)` is the ContextPlay line. ContextPlay gives `invoke` to `workflow`, which you write next. It saves each call under the agent's own name.

## 6. Connect the team

```python
def workflow(question, invoke):
    facts = run_agent("scout", question, invoke)
    price = run_agent("cashier", question, invoke)
    notes = f"Question: {question}\nScout: {facts}\nCashier: {price}"
    return run_agent("host", notes, invoke)
```

The agents run in order. The scout and the cashier each read the question. The host reads the question and their final texts, not their tool calls or their reasoning. This is the handoff: the host knows the price only through the cashier's sentence.

## 7. Edit one agent and compare two whole runs

```python
question = "Two adults, one child, one backpack: when can we see Orbit, and what do we pay?"
edit = Edit("cashier", "instruction", RELEASE["cashier"]["instruction"] + " Show the sum.")
experiment = Experiment(RELEASE, render, infer, workflow)
for arm, run in experiment.run("workflow", edit, entry=question, compare=True).items():
    print(f"{arm}: {len(run['calls'])} model calls")
    for step in RELEASE:
        last = [call for call in run["calls"] if call["step"] == step][-1]
        print(f"  {step:8}{text_of(last['response'])}")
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

- **`Could not resolve authentication method`**: the key is not set in this terminal. Run the `export` line again.
- **A `404` error that names a model**: `MODEL` is still set in this terminal from another framework's page, or your account cannot use that model. Run `unset MODEL`, or set it to a model you can use. **Not verified here.** This comes from the Claude API documentation, not from a run.
- **The host leaves out a fact**: print `run["calls"][-1]["request"]` and check that the notes contain it. If they do not, look at the agent before it.
- **`unknown step or field`**: the first two arguments of `Edit` must be names from `RELEASE`, such as `"cashier"` and `"instruction"`.

## See the same edit in Studio

![ContextPlay Studio with the three-agent museum workflow: the scout, cashier and host, and both replies](screenshots/studio-museum-multi-agent.png)

Studio is ContextPlay's web interface, and it runs on your own machine. This is the same question and edit there, offline and with a scripted model. Studio runs its own copy of the workflow, not your Python file, so its call counts differ. [Open the museum workflows in Studio](studio-museum.md) shows how to get this screen.

## Next

- [Use ContextPlay in your own app](your-own-app.md) applies these steps to code you already have.
- [All five plain Python examples](example-python.md)
- [Replay a whole workflow](replay-workflow.md)

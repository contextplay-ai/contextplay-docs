# Plain Python: one agent with several tools and reasoning

**Do** · Level 4 of 5 · 15 minutes · Python 3.11 or later, an Anthropic key · needs network

"Two adults, one child, one backpack: when can we see Orbit, and what do we pay?" The agent has to reason: which facts does it need, which tool has each one, and what is the total? Its answer forgets the backpack. You add a sentence: "Check the rule for any bag first." Does the agent now look it up?

An edit like this can change which tools the agent picks. One saved call cannot show that, so you run the whole agent twice and compare the two runs.

[![The same question goes to the planner with the current instruction and to the planner with the edited instruction. Each one chooses its own tools and gives its own answer](diagrams/example-many-tools.svg)](diagrams/example-many-tools.svg)

You write one file. The run shown below made seven model calls. The model decides which tools to use, so yours can make more or fewer. Each call is billed to your own key.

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

## 2. Write three tools

Create a file named `many_tools.py`. Every Python block on this page goes into it, in order.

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


def get_ticket_price(visitor):
    """Return the ticket price for one visitor type: adult or child."""
    return PRICES.get(visitor.lower(), "Use adult or child.")


def get_bag_rule(bag):
    """Return the museum rule for one kind of bag, such as backpack."""
    return BAGS.get(bag.lower(), "Small bags may stay with you.")
```

Each function answers one kind of question.

```python
def describe(function, **arguments):
    """Tell the model what a function is called, what it does and what it takes."""
    schema = {"type": "object", "properties": arguments, "required": list(arguments)}
    return {"name": function.__name__, "description": function.__doc__, "input_schema": schema}


TEXT = {"type": "string"}
TOOLS = [
    describe(get_exhibit, name=TEXT),
    describe(get_ticket_price, visitor=TEXT),
    describe(get_bag_rule, bag=TEXT),
]
FUNCTIONS = {
    "get_exhibit": get_exhibit,
    "get_ticket_price": get_ticket_price,
    "get_bag_rule": get_bag_rule,
}


def run_tool(call):
    result = FUNCTIONS[call["name"]](**call["input"])
    return {"type": "tool_result", "tool_use_id": call["id"], "content": result}
```

- `describe` turns a function into the dictionary Claude expects. The function's name and docstring become `name` and `description`. The other arguments become `input_schema`: `visitor=TEXT` says that `get_ticket_price` takes one text called `visitor`. The model reads the descriptions and picks.
- `run_tool` runs the function the model picked and wraps the result for Claude.

## 3. Write the instruction you want to change

```python
INSTRUCTION = "You plan museum visits. Look up every fact with a tool. Use at most three sentences."
RELEASE = {"planner": {"instruction": INSTRUCTION}}
```

`RELEASE` tells ContextPlay which instruction it may change. The agent is one step, named `planner`.

## 4. Connect ContextPlay

```python
client = anthropic.Anthropic()
MODEL = os.environ.get("MODEL", "claude-opus-5-6")


def render(step, recipe, inputs):
    return {"system": recipe["instruction"], "tools": TOOLS, "messages": inputs}


def infer(step, request):
    response = client.messages.create(
        model=MODEL, max_tokens=16000, output_config={"effort": "medium"}, **request
    )
    return [block.to_dict() for block in response.content]
```

- `render` builds the request: the instruction, the tools and the conversation so far. `recipe` holds the current instruction or the edited one.
- `infer` sends the request. It is the only place in this file that calls the model.

`client` reads your key from `ANTHROPIC_API_KEY`. The model reasons before it acts: it plans which tool to call, reads the result and plans again. `effort` sets how much. `high` reasons longer and costs more, and can lead to more tool calls. Both runs use the same level. `to_dict()` makes each block of the reply a plain dictionary, so you can save it and send it back unchanged.

## 5. Build the agent

```python
def text_of(blocks):
    return "".join(block["text"] for block in blocks if block["type"] == "text")


def workflow(question, invoke):
    messages = [{"role": "user", "content": question}]
    while True:
        reply = invoke("planner", messages)
        messages.append({"role": "assistant", "content": reply})
        calls = [block for block in reply if block["type"] == "tool_use"]
        if not calls:
            return text_of(reply)
        messages.append({"role": "user", "content": [run_tool(call) for call in calls]})
```

The loop asks the model, runs the tools it asks for, sends all the results back in one turn and asks again. It ends when a reply asks for no tool. Each reply goes back exactly as it came, hidden reasoning included.

One line belongs to ContextPlay: `invoke("planner", messages)`. `invoke` is the function ContextPlay gives to `workflow`. Every model call in the loop goes through it and is saved.

## 6. Compare two whole runs

```python
question = "Two adults, one child, one backpack: when can we see Orbit, and what do we pay?"
edit = Edit("planner", "instruction", INSTRUCTION + " Check the rule for any bag first.")
experiment = Experiment(RELEASE, render, infer, workflow)
for arm, run in experiment.run("workflow", edit, entry=question, compare=True).items():
    blocks = [block for call in run["calls"] for block in call["response"]]
    tools = [block["name"] for block in blocks if block["type"] == "tool_use"]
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

- **`Could not resolve authentication method`**: the key is not set in this terminal. Run the `export` line again.
- **A `404` error that names a model**: `MODEL` is still set in this terminal from another framework's page, or your account cannot use that model. Run `unset MODEL`, or set it to a model you can use. **Not verified here.** This comes from the Claude API documentation, not from a run.
- **An answer misses a fact, or says there is no such exhibit**: the model used another spelling, so the tool found nothing. Add `print([block["input"] for block in blocks if block["type"] == "tool_use"])` as the last line of the last loop to see what it asked for.
- **The run does not end**: the model keeps asking for tools. Press `Ctrl+C`, then check the tables and docstrings against step 2.

## See the same edit in Studio

![ContextPlay Studio with the planner workflow: the edited instruction, the calls of each run and both answers](screenshots/studio-museum-many-tools.png)

Studio is ContextPlay's web interface, and it runs on your own machine. This is the same question and edit there, offline and with a scripted model. Studio runs its own copy of the workflow, not your Python file, so its call counts differ. Its scripted model cannot choose tools, so both runs list the same three. [Open the museum workflows in Studio](studio-museum.md) shows how to get this screen.

## Next

- [Plain Python: a team of agents with tools and reasoning](example-python-multi-agent.md) splits this work between three agents.
- [All five plain Python examples](example-python.md)
- [Replay a whole workflow](replay-workflow.md)

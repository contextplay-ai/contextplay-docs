# Deep Agents: one agent with several tools and reasoning

**Do** · Level 4 of 5 · 15 minutes · Python 3.11 or later, an Anthropic or OpenAI key · needs network

"Two adults, one child, one backpack: when can we see Orbit, and what do we pay?" The agent has to reason: which facts does it need, which tool has each one, and what is the total? Its answer forgets the backpack. You add a sentence: "Check the rule for any bag first." Does the agent now look it up?

An edit like this can change which tools the agent picks. One saved call cannot show that, so you run the whole agent twice and compare the two runs.

[![The same question goes to the planner with the current instruction and to the planner with the edited instruction. Each one chooses its own tools and gives its own answer](diagrams/example-many-tools.svg)](diagrams/example-many-tools.svg)

You write one file. The run shown below made seven model calls. The model decides which tools to use, so yours can make more or fewer. Each call is billed to your own key. Deep Agents also sends the definitions of its built-in tools with every call, about 10,000 characters.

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

## 2. Write three tools

Create a file named `many_tools.py`. Every Python block on this page goes into it, in order.

```python
import os

from deepagents import create_deep_agent
from langchain.agents.middleware import wrap_model_call
from langchain.chat_models import init_chat_model
from langchain.tools import tool
from langchain_core.utils.function_calling import convert_to_openai_tool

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


TOOLS = [get_exhibit, get_ticket_price, get_bag_rule]
```

Each tool answers one kind of question. The model reads the docstrings and picks.

## 3. Write the instruction you want to change

```python
name = os.environ.get("MODEL", "anthropic:claude-opus-5-6")
model = init_chat_model(name, reasoning_effort="medium")

INSTRUCTION = "You plan museum visits. Look up every fact with a tool. Use at most three sentences."
RELEASE = {"planner": {"instruction": INSTRUCTION}}
```

The model reasons before it acts: it plans which tool to call, reads the result and plans again. `reasoning_effort` sets how much. `high` reasons longer and costs more, and can lead to more tool calls. Both runs use the same level. `RELEASE` tells ContextPlay which instruction it may change. The agent is one step, named `planner`.

## 4. Connect ContextPlay

```python
def render(step, recipe, inputs):
    system = {"role": "system", "content": recipe["instruction"]}
    return {"messages": [system, *inputs["messages"]], "tools": inputs["tools"]}


def infer(step, request):
    return model.bind_tools(request["tools"]).invoke(request["messages"])
```

- `render` puts the instruction in front of the conversation so far and passes the agent's tools on. `recipe` holds the current instruction or the edited one.
- `infer` tells the model which tools the agent has and sends the messages. It is the only place in this file that calls the model.

## 5. Build the agent

```python
def workflow(question, invoke):
    @wrap_model_call
    def through_contextplay(request, handler):
        tools = [convert_to_openai_tool(each) for each in request.tools]
        return invoke("planner", {"messages": request.messages, "tools": tools})

    agent = create_deep_agent(model, TOOLS, middleware=[through_contextplay])
    state = agent.invoke({"messages": [{"role": "user", "content": question}]})
    return state["messages"][-1].text
```

`create_deep_agent` builds an agent with your three tools and a few of its own. Those are for helper agents and for files, which it keeps in memory and not on your disk. The agent calls the model, runs the tools the model asks for and calls the model again, until the model answers.

`through_contextplay` is a middleware: a function that sits between the agent and the model. It passes the messages and the tools to `invoke`, which ContextPlay gives to `workflow`. This is the one place where ContextPlay joins in: every model call in the loop goes through it and is saved.

Three details:

- `convert_to_openai_tool` writes a tool down as plain data: its name, its description and its inputs. ContextPlay can save this list and send the same one again. Despite the name, it works for Claude too.
- The agent gets no `system_prompt`. `render` adds the instruction, so ContextPlay can change it.
- `handler` would call the model directly. `infer` does that here, so `handler` stays unused.

## 6. Compare two whole runs

```python
question = "Two adults, one child, one backpack: when can we see Orbit, and what do we pay?"
edit = Edit("planner", "instruction", INSTRUCTION + " Check the rule for any bag first.")
experiment = Experiment(RELEASE, render, infer, workflow)
for arm, run in experiment.run("workflow", edit, entry=question, compare=True).items():
    tools = [t["name"] for call in run["calls"] for t in call["response"].tool_calls]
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

- **`Anthropic authentication failed: no API key or authorization credentials were provided`**, or **`Missing credentials`** with OpenAI: the key is not set in this terminal. Run the `export` lines again.
- **`0 model calls`**: the agent answered, but not through ContextPlay. Check that `create_deep_agent` has `middleware=[through_contextplay]`.
- **An answer misses a fact, or says there is no such exhibit**: the model used another spelling, so the tool found nothing. Add `print([call["response"].tool_calls for call in run["calls"]])` as the last line of the loop to see what it asked for.
- **`tools` lists `task`**: the agent gave work to its built-in helper. ContextPlay does not save the helper's calls, and your edit does not reach them. Run the file again, or cover the helper as [the overview](example-deepagents.md#if-your-app-looks-different) explains.
- **The run does not end**: the model keeps asking for tools. Press `Ctrl+C`, then check the tables and docstrings against step 2.

## See the same edit in Studio

![ContextPlay Studio with the planner workflow: the edited instruction, the calls of each run and both answers](screenshots/studio-museum-many-tools.png)

Studio is ContextPlay's web interface, and it runs on your own machine. This is the same question and edit there, offline and with a scripted model. Studio runs its own copy of the workflow, not your Python file, so its call counts differ. Its scripted model cannot choose tools, so both runs list the same three. [Open the museum workflows in Studio](studio-museum.md) shows how to get this screen.

## Next

- [Deep Agents: a team of agents with tools and reasoning](example-deepagents-multi-agent.md) splits this work between three agents.
- [All five Deep Agents examples](example-deepagents.md)
- [Replay a whole workflow](replay-workflow.md)

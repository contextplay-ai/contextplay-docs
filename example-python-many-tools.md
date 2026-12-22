# Plain Python: one agent with two tools

**Do** · Intermediate · 15 minutes · Python 3.13 through uv · offline

A visitor asks "When does Orbit open and how do I get there?" The desk now has two tools and must choose between them. How do you see which tools it chose, and does your edit change that choice?

The data is synthetic and lives in memory. Everything runs offline, with no server and no model key. The model is a stand-in function.

## What you will do

- Write `my-app/multi_tools.py`, an agent that plans, then runs one or two tools.
- Wrap every call and read five events in the order they finished.
- Compare one edit and see the tools run again in every arm in workflow scope.

## Before you begin

Finish [Before you begin](example-python.md#before-you-begin) on the Plain Python page. Read the [one-tool page](example-python-one-tool.md) first. This page builds on its agent and tool events.

## The app

A larger agent has several tools and chooses between them. In this app a first model call makes a plan: which tools to use. The agent runs those tools and a second model call writes the answer. The second tool uses the result of the first, so the tools form a chain.

Save this as `my-app/multi_tools.py`.

```python
"""A visitor desk agent that picks between two tools. Offline, synthetic data."""

HOURS = {"Orbit": "Orbit opens at 10:30 in Hall B."}
ROUTES = {"Hall B": "Hall B is on Level 1, past the cafe."}
PROMPTS = {
    "plan": {"instruction": "Name the tools to use: hours, route or both."},
    "answer": {"instruction": "Visitor information:"},
}


def find_hours(exhibit):
    """Tool 1: read the opening time of an exhibit."""
    return HOURS[exhibit]


def find_route(hall):
    """Tool 2: read the directions to a hall."""
    return ROUTES[hall]


def build_request(step, prompt, text):
    """Everything one model call receives: its instruction and its input text."""
    return {"instruction": prompt["instruction"], "text": text}


def model(step, request):
    """Stand-in model. The same request always returns the same text."""
    if step == "plan":
        return "hours,route" if "get there" in request["text"] else "hours"
    return f"{request['instruction']} {request['text']}"


def call(step, text):
    """Make one model call with the instruction this app ships."""
    return model(step, build_request(step, PROMPTS[step], text))


def run(question, call=call):
    """The agent: ask the model for a plan, run the chosen tools, then answer."""
    plan = call("plan", question)
    exhibit = next(name for name in HOURS if name in question)
    facts = [find_hours(exhibit)]
    if "route" in plan:
        hall = facts[0].split(" in ")[1].rstrip(".")
        facts.append(find_route(hall))
    return call("answer", " ".join(facts))


if __name__ == "__main__":
    print(run("When does Orbit open and how do I get there?"))
```

## Step by step

Read it in this order.

1. `HOURS` and `ROUTES` are the two synthetic data sets, one for each tool.
2. `PROMPTS` now has two steps, `plan` and `answer`, because the app makes two model calls.
3. `find_hours` and `find_route` are the tools. Each reads one value.
4. `build_request` and `call` work as in the [retrieval app](example-python-rag.md#the-app).
5. `model` is the stand-in model. For the step `plan` it returns `hours,route` when the question contains `get there`, and `hours` otherwise. For the step `answer` it puts the instruction in front of the text.
6. `run` is the agent. It asks the model for a plan. It always runs `find_hours`. It runs `find_route` only when the plan includes `route`.
7. The line `hall = facts[0].split(" in ")[1].rstrip(".")` is the chain. It takes `Hall B` out of the first tool's result and passes it to the second tool.
8. The last line of `run` joins the tool results and passes them to the `answer` call.

```sh
.venv-python/bin/python my-app/multi_tools.py
```

```text
Visitor information: Orbit opens at 10:30 in Hall B. Hall B is on Level 1, past the cafe.
```

## Where ContextPlay comes in

Save this as `my-app/multi_tools_observed.py`.

```python
"""A visitor desk agent that picks between two tools. Offline, synthetic data."""

from types import SimpleNamespace  # added

from contextplay.integrations import Observer  # added

HOURS = {"Orbit": "Orbit opens at 10:30 in Hall B."}
ROUTES = {"Hall B": "Hall B is on Level 1, past the cafe."}
PROMPTS = {
    "plan": {"instruction": "Name the tools to use: hours, route or both."},
    "answer": {"instruction": "Visitor information:"},
}
TOOL_RUNS = []  # added: counts tool runs for this page


def find_hours(exhibit):
    """Tool 1: read the opening time of an exhibit."""
    TOOL_RUNS.append("find_hours")  # added
    return HOURS[exhibit]


def find_route(hall):
    """Tool 2: read the directions to a hall."""
    TOOL_RUNS.append("find_route")  # added
    return ROUTES[hall]


def build_request(step, prompt, text):
    """Everything one model call receives: its instruction and its input text."""
    return {"instruction": prompt["instruction"], "text": text}


def model(step, request):
    """Stand-in model. The same request always returns the same text."""
    if step == "plan":
        return "hours,route" if "get there" in request["text"] else "hours"
    return f"{request['instruction']} {request['text']}"


def call(step, text):
    """Make one model call with the instruction this app ships."""
    return model(step, build_request(step, PROMPTS[step], text))


def run(question, observer, call=call):  # changed: takes an observer
    """The agent: ask the model for a plan, run the chosen tools, then answer."""
    with observer.observed("python", "agent", "desk"):  # added
        with observer.observed("python", "model", "plan"):  # added
            plan = call("plan", question)
        exhibit = next(name for name in HOURS if name in question)
        with observer.observed("python", "tool", "find_hours"):  # added
            facts = [find_hours(exhibit)]
        if "route" in plan:
            hall = facts[0].split(" in ")[1].rstrip(".")
            with observer.observed("python", "tool", "find_route"):  # added
                facts.append(find_route(hall))
        with observer.observed("python", "model", "answer"):  # added
            return call("answer", " ".join(facts))


if __name__ == "__main__":
    events = []  # added
    observer = Observer(SimpleNamespace(offer=lambda event: events.append(event) or True))  # added
    with observer.run():  # added
        print(run("When does Orbit open and how do I get there?", observer))
    print("ContextPlay events:", ", ".join(event["kind"] for event in events))  # added
```

| Added line | What it does |
| --- | --- |
| `observed("python", "agent", "desk")` | Wraps the whole agent. Every block inside it gets `desk` as its parent. |
| `observed("python", "model", "plan")` | Wraps the first model call |
| `observed("python", "tool", "find_hours")` | Wraps the first tool call |
| `observed("python", "tool", "find_route")` | Wraps the second tool call. It sits inside the `if`, so it reports an event only when the tool runs. |
| `observed("python", "model", "answer")` | Wraps the second model call |
| `TOOL_RUNS` and the two `append` lines | Not observation. They count tool runs so this page can show them. |
| The lines under `if __name__` | Create the observer, as in the retrieval app |

This time every call is wrapped, both model calls and both tools. Compare that with the [one-tool app](example-python-one-tool.md#where-contextplay-comes-in), where the model call was left unwrapped.

## Run it

```sh
.venv-python/bin/python my-app/multi_tools_observed.py
```

```text
Visitor information: Orbit opens at 10:30 in Hall B. Hall B is on Level 1, past the cafe.
ContextPlay events: model, tool, tool, model, agent
```

Save this as `my-app/try_multi_tools.py`. It works like the driver on the retrieval page. Its last line lists every tool run, in order.

```python
"""Observe my-app/multi_tools_observed.py, then compare one edit to its answer step."""

import sys
from types import SimpleNamespace

from contextplay import Edit, Experiment
from contextplay.integrations import Observer

import multi_tools_observed as app
import show

QUESTION = sys.argv[2] if len(sys.argv) > 2 else "When does Orbit open and how do I get there?"
FACTS = "Orbit opens at 10:30 in Hall B. Hall B is on Level 1, past the cafe."
EVENTS = []
observer = Observer(SimpleNamespace(offer=lambda event: EVENTS.append(event) or True))


def workflow(entry, invoke):
    """Run the real agent function. Only its model calls are swapped for invoke."""
    return app.run(entry, observer, call=invoke)


lab = Experiment(app.PROMPTS, app.build_request, app.model, workflow)
edit = Edit("answer", "instruction", "Today:")
mode = sys.argv[1]

if mode == "observe":
    with observer.run():
        print(app.run(QUESTION, observer))
    show.events(EVENTS)
elif mode == "prompt":
    show.report(lab.run("prompt", edit, snapshot={"step": "answer", "inputs": FACTS}, compare=True))
else:
    show.report(lab.run("workflow", edit, entry=QUESTION, compare=True))
print("observation events:", len(EVENTS), "| tool runs:", ", ".join(app.TOOL_RUNS) or "none")
```

```sh
.venv-python/bin/python my-app/try_multi_tools.py observe
```

```text
Visitor information: Orbit opens at 10:30 in Hall B. Hall B is on Level 1, past the cafe.
#  kind   path                    status    parent
1  model  desk/plan               complete  desk
2  tool   desk/find_hours         complete  desk
3  tool   desk/find_route         complete  desk
4  model  desk/answer             complete  desk
5  agent  desk                    complete  -
observation events: 5 | tool runs: find_hours, find_route
```

What this shows:

| Event | Meaning |
| --- | --- |
| 1 `model desk/plan` | The planning model call ran inside the agent `desk` |
| 2 `tool desk/find_hours` | The first tool ran |
| 3 `tool desk/find_route` | The second tool ran, because the plan included `route` |
| 4 `model desk/answer` | The answering model call ran |
| 5 `agent desk` | The agent block finished. It is last because it is the outer block. |

The events show the order of calls and which agent owned each one. They show that two tools ran. They do not show the plan text, the hall name or the answer.

Ask a question that needs one tool only. The observation changes with the agent's choice.

```sh
.venv-python/bin/python my-app/try_multi_tools.py observe "When does Orbit open?"
```

```text
Visitor information: Orbit opens at 10:30 in Hall B.
#  kind   path                    status    parent
1  model  desk/plan               complete  desk
2  tool   desk/find_hours         complete  desk
3  model  desk/answer             complete  desk
4  agent  desk                    complete  -
observation events: 4 | tool runs: find_hours
```

There is no `find_route` event. The plan was `hours`, so the agent skipped the second tool.

## Try one edit

The edit changes the `instruction` of the `answer` step from `Visitor information:` to `Today:`. The `plan` step is left alone.

```sh
.venv-python/bin/python my-app/try_multi_tools.py prompt
```

```text
prompt    baseline   answer            Visitor information: Orbit opens at 10:30 in Hall B. Hall B is on Level 1, past the cafe.
prompt    candidate  answer            Today: Orbit opens at 10:30 in Hall B. Hall B is on Level 1, past the cafe.
observation events: 0 | tool runs: none
```

What this shows: only the `answer` call ran in each arm. No tool ran and no plan was made. The input was the joined tool results, which the driver supplies as `FACTS`.

```sh
.venv-python/bin/python my-app/try_multi_tools.py workflow
```

```text
workflow  baseline   plan, answer      Visitor information: Orbit opens at 10:30 in Hall B. Hall B is on Level 1, past the cafe.
workflow  candidate  plan, answer      Today: Orbit opens at 10:30 in Hall B. Hall B is on Level 1, past the cafe.
observation events: 10 | tool runs: find_hours, find_route, find_hours, find_route
```

What this shows:

- The steps column now reads `plan, answer`. Each arm made both model calls.
- The edit named `answer`, so the `plan` call used the shipped instruction in both arms.
- `tool runs` lists four runs: both tools in the baseline arm, then both tools in the candidate arm. The tools ran again in every arm.
- The ten events are five for each arm, the same five as in the observe run.

| Scope | Model calls in each arm | Tool runs in each arm |
| --- | --- | --- |
| Prompt | `answer` | None |
| Workflow | `plan`, `answer` | `find_hours`, `find_route` |

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `ModuleNotFoundError: No module named 'contextplay'` | The command used `python3` or another environment | Use `.venv-python/bin/python` exactly as written |
| `ModuleNotFoundError: No module named 'show'` | `my-app/show.py` is missing, or a driver file was saved outside `my-app` | Save every file under `my-app/` with the name the page gives |
| `IndexError: list index out of range` from a `try_` file | The word after the file name is missing | Add `observe`, `prompt` or `workflow` |

The setup rows are on the [Plain Python page](example-python.md#if-something-went-wrong). More cases are in [Troubleshooting](troubleshooting.md).

## What you learned

- Wrap each model call and each tool, and the events show the order of calls and which agent owned each one.
- A tool that does not run reports no event, so the events change with the agent's choice.
- An edit to one step leaves the other steps on their shipped wording.
- Prompt scope runs the edited call alone. No plan is made and no tool runs.
- Workflow scope runs the whole agent once in each arm. Every tool it chooses runs again each time.

**Limit.** The model here is a stand-in function, so these comparisons prove that the edit reached the call and changed its request. They say nothing about the quality of a real model's answer. The SDK `Experiment` does not isolate tools: in workflow scope they run for real.

## Next

- Previous: [One agent with one tool](example-python-one-tool.md)
- Next: [Two agents with tools](example-python-multi-agent.md)
- Back to the start: [Plain Python, end to end](example-python.md)

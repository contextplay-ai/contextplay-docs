# Guided path 2: LangGraph from first run to your own graph

**Beginner to advanced** · Step 2 of 5 · 45 minutes · offline

[Start here](start-here.md) · [Set up](guide-setup.md) · **LangGraph** · [Deep Agents](guide-deepagents.md) · [CLI and Studio](guide-studio.md) · [Real models](guide-real-models.md)

A tide board says **North Pier low tide: 06:40.** A LangGraph app reads the time and writes `Open the survey gate at 06:40.` The survey team now wants to **close** the gate. On this page you try that wording without editing the graph, then do the same thing in a graph of your own.

Work through the levels in order. Each one has a command, the output you should see, and one idea to take away.

| Level | You will | New idea |
| ---: | --- | --- |
| [1](#level-1-run-the-app-unchanged) | Run the app as written | The app does not know about ContextPlay |
| [2](#level-2-observe-it) | Count the calls it makes | Observation |
| [3](#level-3-edit-one-call) | Try new wording on one call | Edit, baseline, candidate, prompt scope |
| [4](#level-4-run-the-full-workflow) | Try the same wording through the whole graph | Workflow scope, request digests |
| [5](#level-5-try-your-own-wording-and-input) | Change the wording and the input from the command line | Edits are temporary |
| [6](#level-6-save-a-handoff-and-reuse-it) | Save what the graph handed to the writer and reuse it | Saved inputs and receipts |
| [7](#level-7-observe-tools-and-teams) | Observe a tool call and a two-agent graph | What observation can and cannot do |
| [8](#level-8-add-hooks-inside-your-graph) | Mark nodes in code with `capture_node` | Hooks |
| [9](#level-9-compare-an-edit-in-your-own-graph) | Write one file that compares an edit in your own graph | `Experiment` |

**Before you start:** finish [Set up once](guide-setup.md). You should be in the `contextplay-examples` directory, with the `.venv-langgraph` environment created and this line run in the current terminal:

```sh
export CONTEXTPLAY_PLANNER_EXECUTABLE="$HOME/.contextplay-plan/bin/contextplay-plan"
```

## Level 1: Run the app unchanged

The app is [langgraph/standalone/chain.py](https://github.com/contextplay-ai/contextplay-examples/blob/main/langgraph/standalone/chain.py). It is an ordinary `StateGraph` with two nodes and two model calls. It does not import ContextPlay.

| Node | Model call | What it does |
| --- | --- | --- |
| `pick_time` | `extract` | Reads `06:40` from the board entry |
| `write_instruction` | `write` | Turns the time into a gate instruction |

```sh
.venv-langgraph/bin/python langgraph/standalone/chain.py
```

```text
Open the survey gate at 06:40.
```

![Terminal showing this output for Level 1, Run the app unchanged](screenshots/langgraph-01.png)

The models are small offline stand-ins, so the answer is the same every time and nothing leaves your machine.

**Takeaway.** You start from an app that already works. Nothing on this page edits `chain.py`.

## Level 2: Observe it

**Observation** counts which calls ran. It never records prompt text, tool results or answers. You get it by changing the command, not the code.

```sh
.venv-langgraph/bin/python scripts/observe.py langgraph langgraph/standalone/chain.py
```

```text
Open the survey gate at 06:40.
ContextPlay langgraph · complete · graph=1, model=2 · dropped=0 · run <run id>
```

![Terminal showing this output for Level 2, Observe it](screenshots/langgraph-02.png)

The answer is unchanged. The new line says the script completed, one graph ran, a chat model was entered twice, and no events were dropped. The run id is new each time.

To keep the details, add `--out` with a file name that does not exist yet.

```sh
.venv-langgraph/bin/python scripts/observe.py --out chain-report.json langgraph langgraph/standalone/chain.py
.venv-langgraph/bin/python -c 'import json; r = json.load(open("chain-report.json")); print(r["script_status"], r["entries"], [e["kind"] for e in r["events"]])'
```

```text
Open the survey gate at 06:40.
ContextPlay langgraph · complete · graph=1, model=2 · dropped=0 · run <run id>
complete {'graph': 1, 'model': 2} ['graph', 'model', 'model']
```

![Terminal showing this output for Level 2, Observe it](screenshots/langgraph-03.png)

Open `chain-report.json`. Each event has a `kind`, a `status` of `attempted` and identifiers. There is no prompt and no answer in the file. Delete it when you have looked.

```sh
rm chain-report.json
```

**Takeaway.** Observation tells you *what ran*. It is safe to add because it carries no content. For the same reason it cannot rerun anything: that is replay, next.

## Level 3: Edit one call

Now the real question: what would the writer say with a different instruction?

Five words are enough for the rest of the page.

| Word | Meaning here |
| --- | --- |
| **Edit** | One changed field of one call. Here: the writer's instruction, `Open the survey gate` → `Close the survey gate`. |
| **Arm** | One side of a comparison. The report lists both under `arms`. |
| **Baseline** | The arm with the original instruction. |
| **Candidate** | The arm with your edit. |
| **Scope** | How much of the app runs. **Prompt scope** runs only the edited call. |

Run the writer alone, with and without the edit. `--compare` adds the baseline next to the candidate.

```sh
.venv-langgraph/bin/python scripts/replay.py langgraph prompt --compare | grep -E '"(scope|result|inferences)"'
```

```text
  "scope": "prompt",
      "result": "Open the survey gate at 06:40.",
      "inferences": 1,
      "result": "Close the survey gate at 06:40.",
      "inferences": 1,
```

![Terminal showing this output for Level 3, Edit one call](screenshots/langgraph-04.png)

The first result is the baseline and the second is the candidate. Each made one model call (`inferences`). The `extract` call never ran: in prompt scope the writer is given its input, `06:40`, directly.

Where did the edit come from? Not from the app. It lives in [langgraph/standalone/replay.yaml](https://github.com/contextplay-ai/contextplay-examples/blob/main/langgraph/standalone/replay.yaml), a small file beside the script:

```yaml
script: chain.py
writer: write                  # the call you may edit
base: Open the survey gate     # baseline instruction
draft: Close the survey gate   # candidate instruction
entry: 'North Pier low tide: 06:40.'   # workflow scope starts here
text: 06:40                             # prompt scope starts here
max_inferences: 4              # budget the planner enforces
```

The file also pins the SHA-256 of `chain.py` and the package versions. If the script or its packages change, replay refuses to run until someone reviews the change.

Run the command once more without `| grep ...` to read the full report. The fields you will use:

| Field | Meaning |
| --- | --- |
| `arms.baseline`, `arms.candidate` | The two arms |
| `result` | The answer of that arm |
| `trace` | The steps that ran, in order |
| `inferences` | Model calls in that arm |
| `writer_request_sha256` | The digest (a SHA-256 fingerprint) of the exact request the writer received |
| `budget` | Model calls the planner allowed for the whole command |

**Takeaway.** Prompt scope is the fastest way to see an edit: one call, a fixed input, two answers side by side.

## Level 4: Run the full workflow

Prompt scope trusted that the writer would receive `06:40`. **Workflow scope** checks that. It starts from the board entry and runs the real graph, so `extract` runs before the edited writer.

```sh
.venv-langgraph/bin/python scripts/replay.py langgraph workflow --compare | grep -E '"(scope|result|inferences|writer_request_sha256)"'
```

```text
  "scope": "workflow",
      "result": "Open the survey gate at 06:40.",
      "inferences": 2,
      "writer_request_sha256": "d253d5c6cec1ad3b6093052d57c7638aa5c38987b978ed13a13b94266ad34a1d",
      "result": "Close the survey gate at 06:40.",
      "inferences": 2,
      "writer_request_sha256": "2c2a357fa4fcb702421dc9542ccf2448c5c54c82257fd000cc24218ec314f584",
```

![Terminal showing this output for Level 4, Run the full workflow](screenshots/langgraph-05.png)

Each arm now makes two model calls. In the full report each `trace` is `root`, `extract`, `writer`: `root` is the script's `run` function that builds the graph, and `writer` is the report's name for the `write` call.

Now compare the candidate's `writer_request_sha256` with the one from prompt scope:

```sh
.venv-langgraph/bin/python scripts/replay.py langgraph prompt --compare | grep writer_request_sha256
```

```text
      "writer_request_sha256": "d253d5c6cec1ad3b6093052d57c7638aa5c38987b978ed13a13b94266ad34a1d",
      "writer_request_sha256": "2c2a357fa4fcb702421dc9542ccf2448c5c54c82257fd000cc24218ec314f584",
```

![Terminal showing this output for Level 4, Run the full workflow](screenshots/langgraph-06.png)

The candidate digests are equal in both scopes. That proves the writer received exactly the same request whether it ran alone or inside the graph.

| Scope | Starts from | Steps per arm | Model calls per arm | Use it to |
| --- | --- | --- | ---: | --- |
| Prompt | `06:40` | writer | 1 | Iterate quickly on wording |
| Workflow | `North Pier low tide: 06:40.` | root → extract → writer | 2 | Confirm the edit holds in the real graph |

**Takeaway.** Use prompt scope to iterate and workflow scope to confirm. Matching digests connect the two.

## Level 5: Try your own wording and input

You do not have to edit `replay.yaml` to try something else. `--edit` replaces the draft instruction and `--input` replaces the input, for this command only.

```sh
.venv-langgraph/bin/python scripts/replay.py langgraph prompt --input '17:25' --edit 'Inspect the gate' | grep '"result"'
.venv-langgraph/bin/python scripts/replay.py langgraph workflow --input 'North Pier low tide: 17:25.' --edit 'Inspect the gate' | grep '"result"'
```

```text
      "result": "Inspect the gate at 17:25.",
      "result": "Inspect the gate at 17:25.",
```

![Terminal showing this output for Level 5, Try your own wording and input](screenshots/langgraph-07.png)

Note the two inputs. Prompt scope takes the writer's input (`17:25`). Workflow scope takes the app's input (the whole board entry). Without `--compare`, only the candidate runs.

**Try it.** Run the prompt command with your own `--edit` text. Then run it with `--input 'noon'`. The second is refused: the profile only accepts a 24-hour `HH:MM` time, and a refused experiment makes no model call.

**Takeaway.** Edits are temporary and nothing is written back. The app and its profile stay as they were.

## Level 6: Save a handoff and reuse it

In Level 3 someone had to know that the writer's input is `06:40`. In a real graph you would rather capture what the graph actually handed over. `--save` does that. Use it with synthetic data only: the file is readable text.

```sh
.venv-langgraph/bin/python scripts/replay.py langgraph workflow --save handoff.json > run.json
receipt=$(.venv-langgraph/bin/python -c 'import json; print(json.load(open("run.json"))["saved_sha256"])')
.venv-langgraph/bin/python scripts/replay.py langgraph prompt --saved handoff.json --sha256 "$receipt" --compare | grep '"result"'
```

```text
      "result": "Open the survey gate at 06:40.",
      "result": "Close the survey gate at 06:40.",
```

![Terminal showing this output for Level 6, Save a handoff and reuse it](screenshots/langgraph-08.png)

The workflow ran once and saved the writer's input to `handoff.json`. The second command replayed only the writer from that file. The **receipt** is the digest of the saved file. Keep it apart from the file, because it is what detects changes:

```sh
.venv-langgraph/bin/python -c 'import pathlib; p = pathlib.Path("handoff.json"); p.write_text(p.read_text().replace("06:40", "07:40"))'
.venv-langgraph/bin/python scripts/replay.py langgraph prompt --saved handoff.json --sha256 "$receipt" --compare
```

```text
Experiment refused. Check the pinned script, dependencies, planner, inputs and budget.
```

![Terminal showing this output for Level 6, Save a handoff and reuse it](screenshots/langgraph-09.png)

The changed file no longer matches its receipt, so nothing ran. A saved handoff also expires after one hour. Clean up:

```sh
rm handoff.json run.json
```

**Takeaway.** Run the workflow once, then iterate on the one call you care about from a verified saved input.

## Level 7: Observe tools and teams

Real graphs call tools and have more than one agent. The same directory has two larger apps. Observe them exactly as in Level 2.

```sh
.venv-langgraph/bin/python scripts/observe.py langgraph langgraph/standalone/tools.py
.venv-langgraph/bin/python scripts/observe.py langgraph langgraph/standalone/team.py
```

```text
North Pier: low tide at 06:40.
ContextPlay langgraph · complete · graph=1, model=2, tool=1 · dropped=0 · run <run id>
Field dispatch for North Pier: low tide at 06:40.
ContextPlay langgraph · complete · graph=1, model=3, tool=1 · dropped=0 · run <run id>
```

![Terminal showing this output for Level 7, Observe tools and teams](screenshots/langgraph-10.png)

| App | Graph | Why these counts |
| --- | --- | --- |
| [tools.py](https://github.com/contextplay-ai/contextplay-examples/blob/main/langgraph/standalone/tools.py) | One agent, a `ToolNode` and conditional routing | One model call requests `read_tide_board`, the tool runs, a second call phrases the reading |
| [team.py](https://github.com/contextplay-ai/contextplay-examples/blob/main/langgraph/standalone/team.py) | A survey agent with the tool, then a dispatch agent | The two survey calls and the tool, plus one dispatch call |

To observe your own LangGraph app the same way, keep your usual command and put the launcher in front of the script. The launcher runs your script once, with its normal permissions and side effects, so use your app's test mode.

```text
python /path/to/contextplay-examples/scripts/observe.py --out run.json langgraph app.py --your-usual-flags
```

**Limit.** The launcher can *observe* any graph whose package versions match [observe.yaml](https://github.com/contextplay-ai/contextplay-examples/blob/main/scripts/observe.yaml). It can *replay* only apps with the two-call shape of `chain.py`. For anything else, including graphs with tools, you compare edits with `Experiment`, which is Level 9.

**Takeaway.** Start every new app with observation. It needs no code change and shows you which call to edit.

## Level 8: Add hooks inside your graph

The launcher counts framework entries from outside. A **hook** in your code gives each event your own node name. For LangGraph the hook is `capture_node`: wrap the function you pass to `add_node`. The node must be `async`.

```python
from contextplay.integrations.langgraph import capture_node

graph.add_node("writer", capture_node(observer, "writer", answer))
```

Four short lessons show the hook on the shapes you met above. They use a second synthetic story, a museum guide, and print the kinds of events the hooks recorded.

```sh
.venv-langgraph/bin/python langgraph/prompt.py
.venv-langgraph/bin/python langgraph/chain.py
.venv-langgraph/bin/python langgraph/tools.py
.venv-langgraph/bin/python langgraph/team.py
```

```text
Visitor information: Orbit opens at 10:30 in Hall B.
ContextPlay events: task
Visitor information: Orbit opens at 10:30 in Hall B.
ContextPlay events: task, task
Visitor information: Orbit opens at 10:30 in Hall B.
ContextPlay events: tool, task, task
Visitor information: Orbit opens at 10:30 in Hall B.
ContextPlay events: tool, task, task, task
```

![Terminal showing this output for Level 8, Add hooks inside your graph](screenshots/langgraph-11.png)

Open each file beside its output.

| Lesson | Read this in the file | What it adds |
| --- | --- | --- |
| [prompt.py](https://github.com/contextplay-ai/contextplay-examples/blob/main/langgraph/prompt.py) | `capture_node(lesson.observer, "writer", answer)` | One wrapped node, one `task` event |
| [chain.py](https://github.com/contextplay-ai/contextplay-examples/blob/main/langgraph/chain.py) | `discover(port, "museum")["edges"]` | Reads the compiled graph's nodes and edges without running it, so you can check the handoff you expect |
| [tools.py](https://github.com/contextplay-ai/contextplay-examples/blob/main/langgraph/tools.py) | `with lesson.observer.observed("langgraph", "tool", "lookup")` | A `tool` event from inside a real `ToolNode` call |
| [team.py](https://github.com/contextplay-ai/contextplay-examples/blob/main/langgraph/team.py) | `fork_checkpoint(port, thread)` | A research subgraph, and a copy of a finished checkpoint into a fresh thread so a preview does not rerun the tool |

Every event is created inside `with observer.run():`, which groups them into one run. In these lessons the observer keeps events in a Python list. [Native observations](integrations.md#quick-start) shows how to deliver them to a ContextPlay service instead.

**Takeaway.** `capture_node` names your nodes, `discover` checks the shape, and `observer.run()` groups one run. Hooks still record no prompt text.

## Level 9: Compare an edit in your own graph

Now put it together in a graph you own. The launcher's replay only fits the two-call shape of `chain.py`. For your own graph, the SDK's `Experiment` is the integration you write. It is shown here on a two-node graph with no tools. You supply four things:

| You supply | What it is | In the file below |
| --- | --- | --- |
| `release` | The approved context for each model call, as plain data | `RELEASE` |
| `render` | Builds one request from a recipe and an input | `render` |
| `infer` | Sends one request to your model | `infer` |
| `workflow` | Runs your graph, making every model call through `invoke(step, inputs)` | `workflow` |

The one change to your app is that last rule: nodes call `invoke("write", text)` instead of calling the model directly. That is what lets ContextPlay swap the instruction for the candidate and run one step alone.

Make a folder for your own code. It must be a separate folder: the examples directory has its own `langgraph/` folder, and a script saved beside it would import that folder instead of the installed package.

```sh
mkdir -p my-app
```

Save this as `my-app/my_graph.py`.

```python
"""Your own LangGraph app: observe two nodes, then compare one edit in both scopes."""

import asyncio
import os
import re
from types import SimpleNamespace

os.environ.update(LANGSMITH_TRACING="false", LANGCHAIN_TRACING_V2="false")

from langgraph.graph import END, START, StateGraph
from typing_extensions import TypedDict

from contextplay import Edit, Experiment
from contextplay.integrations import Observer
from contextplay.integrations.langgraph import capture_node, discover

# The context you approved earlier: one entry per model call ("step").
RELEASE = {
    "extract": {"instruction": "Return only the time."},
    "write": {"instruction": "Open the survey gate"},
}


def render(step, recipe, inputs):
    """Build the request for one call from its recipe and its input."""
    return {"system": recipe["instruction"], "user": inputs}


def infer(step, request):
    """Stand-in for your model client. Replace the body with a real call later."""
    if step == "extract":
        return re.search(r"\d\d:\d\d", request["user"]).group()
    return f'{request["system"]} at {request["user"]}.'


events = []
observer = Observer(SimpleNamespace(offer=lambda event: events.append(event) or True))


class State(TypedDict):
    text: str


def workflow(entry, invoke):
    """Your graph. Every model call goes through invoke(step, inputs)."""

    async def pick_time(state: State) -> State:
        return {"text": invoke("extract", state["text"])}

    async def write_instruction(state: State) -> State:
        return {"text": invoke("write", state["text"])}

    graph = StateGraph(State)
    graph.add_node("pick_time", capture_node(observer, "pick_time", pick_time))
    graph.add_node("write_instruction", capture_node(observer, "write_instruction", write_instruction))
    graph.add_edge(START, "pick_time")
    graph.add_edge("pick_time", "write_instruction")
    graph.add_edge("write_instruction", END)
    compiled = graph.compile()
    assert discover(compiled, "tide")["edges"] == [
        {"from": "pick_time", "to": "write_instruction", "conditional": False}
    ]
    with observer.run():
        return asyncio.run(compiled.ainvoke({"text": entry}))["text"]


experiment = Experiment(RELEASE, render, infer, workflow)
edit = Edit("write", "instruction", "Close the survey gate")

prompt = experiment.run(
    "prompt", edit, snapshot={"step": "write", "inputs": "06:40"}, compare=True
)
full = experiment.run("workflow", edit, entry="North Pier low tide: 06:40.", compare=True)

for scope, arms in (("prompt", prompt), ("workflow", full)):
    for arm, data in arms.items():
        steps = [call["step"] for call in data["calls"]]
        print(f"{scope:8} {arm:9} {steps} -> {data['result']}")
print("observed:", ", ".join(event["kind"] for event in events))
```

```sh
.venv-langgraph/bin/python my-app/my_graph.py
```

```text
prompt   baseline  ['write'] -> Open the survey gate at 06:40.
prompt   candidate ['write'] -> Close the survey gate at 06:40.
workflow baseline  ['extract', 'write'] -> Open the survey gate at 06:40.
workflow candidate ['extract', 'write'] -> Close the survey gate at 06:40.
observed: task, task, task, task
```

![Terminal showing this output for Level 9, Compare an edit in your own graph](screenshots/langgraph-12.png)

Read the output against the levels above:

- **Prompt scope** ran only `write`, from the `snapshot` you gave it (Level 3).
- **Workflow scope** ran your real graph from `entry`, so `extract` ran first (Level 4).
- `Edit("write", "instruction", ...)` changed one field of one step. `RELEASE` was never modified (Level 5).
- The four `task` events are the two wrapped nodes in each of the two workflow arms. Prompt scope does not build the graph, so it adds none (Level 8).

**Before you point this at a real app.** Workflow scope with `compare=True` runs your whole workflow twice, once per arm, including every tool call and side effect. Use test doubles for anything that sends, writes or charges.

**Make it yours.**

1. Change the edit text and run again. Only the candidate lines change.
2. Replace the body of `infer` with a call to your real model client. Everything else stays. That step uses your own credentials and is no longer offline.

**Takeaway.** `Experiment` needs your approved context as data and your model calls routed through `invoke`. With those two things in place, your graph can compare an edit in both scopes.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `Experiment refused.` on the first replay | `CONTEXTPLAY_PLANNER_EXECUTABLE` is not set in this terminal | Run the `export` line at the top of this page |
| `Experiment refused.` after editing a file | `chain.py` or `replay.yaml` changed, so the pin no longer matches | `git checkout -- langgraph/standalone` |
| `No module named 'yaml'` or `'langgraph'` | The command used `python3`, not the environment | Use `.venv-langgraph/bin/python` exactly as written |
| `File exists` from `--out` or `--save` | Reports are never overwritten | Choose a new file name or delete the old file |
| Only one `result` line | `--compare` was left off | Add `--compare` to get the baseline too |
| Observation stops before the script starts | An installed package differs from the pinned version | Recreate the environment from [Set up once](guide-setup.md#3-create-the-environment-for-your-framework) |

## What you can do now

- Run and observe a LangGraph app without changing it.
- Try an edit on one call, then confirm it through the whole graph, and prove both saw the same request.
- Capture a real handoff and replay from it.
- Add `capture_node` hooks and compare edits in your own graph with `Experiment`.

**Limits to remember.** Everything here used offline stand-in models, so it says nothing about real model quality. The launchers run trusted, reviewed scripts in a separate process, which is not a security sandbox.

## Next

**[Guided path 3: Deep Agents from first run to your own agents →](guide-deepagents.md)** covers the same levels for `create_deep_agent`, middleware and subagents.

Only using LangGraph? Skip to [Guided path 4: CLI and Studio](guide-studio.md).

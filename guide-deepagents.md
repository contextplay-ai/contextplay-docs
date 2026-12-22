# Guided path 3: Deep Agents from first run to your own agents

**Beginner to advanced** · Step 3 of 5 · 45 minutes · offline

[Start here](start-here.md) · [Set up](guide-setup.md) · [LangGraph](guide-langgraph.md) · **Deep Agents** · [CLI and Studio](guide-studio.md) · [Real models](guide-real-models.md)

A tide board says **North Pier low tide: 06:40.** Two deep agents read the time and write `Open the survey gate at 06:40.` The survey team now wants to **close** the gate. On this page you try that wording without editing the agents, then do the same thing in agents of your own.

This page stands on its own. If you did the LangGraph page, the levels are the same and you can move quickly to [Level 7](#level-7-observe-tools-and-teams), where Deep Agents starts to differ.

| Level | You will | New idea |
| ---: | --- | --- |
| [1](#level-1-run-the-app-unchanged) | Run the app as written | The app does not know about ContextPlay |
| [2](#level-2-observe-it) | Count the calls it makes | Observation |
| [3](#level-3-edit-one-call) | Try new wording on one call | Edit, baseline, candidate, prompt scope |
| [4](#level-4-run-the-full-workflow) | Try the same wording through both agents | Workflow scope, request digests |
| [5](#level-5-try-your-own-wording-and-input) | Change the wording and the input from the command line | Edits are temporary |
| [6](#level-6-save-a-handoff-and-reuse-it) | Save what the first agent handed to the writer and reuse it | Saved inputs and receipts |
| [7](#level-7-observe-tools-and-teams) | Observe a tool call and a two-agent team | What observation can and cannot do |
| [8](#level-8-add-hooks-inside-your-agents) | Add middleware, record a source, cover a subagent | Hooks |
| [9](#level-9-compare-an-edit-in-your-own-agents) | Write one file that compares an edit in your own agents | `Experiment` |

**Before you start:** finish [Set up once](guide-setup.md), including the [Deep Agents environment](guide-setup.md#deep-agents). You should be in the `contextplay-examples` directory, with this line run in the current terminal:

```sh
export CONTEXTPLAY_PLANNER_EXECUTABLE="$HOME/.contextplay-plan/bin/contextplay-plan"
```

## Level 1: Run the app unchanged

The app is [deepagents/standalone/chain.py](https://github.com/contextplay-ai/contextplay-examples/blob/main/deepagents/standalone/chain.py). It builds two agents with `create_deep_agent` and passes the first agent's answer to the second. It does not import ContextPlay.

| Agent | Model call | What it does |
| --- | --- | --- |
| `reader` | `extract` | Reads `06:40` from the board entry |
| `writer` | `write` | Turns the time into a gate instruction |

```sh
.venv-deepagents/bin/python deepagents/standalone/chain.py
```

```text
Open the survey gate at 06:40.
```

![Terminal showing this output for Level 1, Run the app unchanged](screenshots/deepagents-01.png)

The models are small offline stand-ins, so the answer is the same every time and nothing leaves your machine.

**Takeaway.** You start from an app that already works. Nothing on this page edits `chain.py`.

## Level 2: Observe it

**Observation** counts which calls ran. It never records prompt text, tool results or answers. You get it by changing the command, not the code.

```sh
.venv-deepagents/bin/python scripts/observe.py deepagents deepagents/standalone/chain.py
```

```text
Open the survey gate at 06:40.
ContextPlay deepagents · complete · graph=2, model=2 · dropped=0 · run <run id>
```

![Terminal showing this output for Level 2, Observe it](screenshots/deepagents-02.png)

The answer is unchanged. The new line says the script completed, two agent graphs ran (each deep agent is a graph), a chat model was entered twice, and no events were dropped. The run id is new each time.

To keep the details, add `--out` with a file name that does not exist yet.

```sh
.venv-deepagents/bin/python scripts/observe.py --out chain-report.json deepagents deepagents/standalone/chain.py
.venv-deepagents/bin/python -c 'import json; r = json.load(open("chain-report.json")); print(r["script_status"], r["entries"])'
```

```text
Open the survey gate at 06:40.
ContextPlay deepagents · complete · graph=2, model=2 · dropped=0 · run <run id>
complete {'graph': 2, 'model': 2}
```

![Terminal showing this output for Level 2, Observe it](screenshots/deepagents-03.png)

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
.venv-deepagents/bin/python scripts/replay.py deepagents prompt --compare | grep -E '"(scope|result|inferences)"'
```

```text
  "scope": "prompt",
      "result": "Open the survey gate at 06:40.",
      "inferences": 1,
      "result": "Close the survey gate at 06:40.",
      "inferences": 1,
```

![Terminal showing this output for Level 3, Edit one call](screenshots/deepagents-04.png)

The first result is the baseline and the second is the candidate. Each made one model call (`inferences`). The `extract` call never ran: in prompt scope the writer is given its input, `06:40`, directly.

Where did the edit come from? Not from the app. It lives in [deepagents/standalone/replay.yaml](https://github.com/contextplay-ai/contextplay-examples/blob/main/deepagents/standalone/replay.yaml), a small file beside the script:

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

Prompt scope trusted that the writer would receive `06:40`. **Workflow scope** checks that. It starts from the board entry and runs the real Deep Agents code, so `extract` runs before the edited writer.

```sh
.venv-deepagents/bin/python scripts/replay.py deepagents workflow --compare | grep -E '"(scope|result|inferences|writer_request_sha256)"'
```

```text
  "scope": "workflow",
      "result": "Open the survey gate at 06:40.",
      "inferences": 2,
      "writer_request_sha256": "f5b04c4f147cc21220636c86870de9323748e88424d0450d1d5e5645e9099eeb",
      "result": "Close the survey gate at 06:40.",
      "inferences": 2,
      "writer_request_sha256": "1acb4611048c22e12907be3620c16a2ec945c1e311dbdbc51e4f39c29f108560",
```

![Terminal showing this output for Level 4, Run the full workflow](screenshots/deepagents-05.png)

Each arm now makes two model calls. In the full report each `trace` is `root`, `extract`, `writer`: `root` is the script's `run` function that builds both agents, and `writer` is the report's name for the `write` call.

Now compare with prompt scope:

```sh
.venv-deepagents/bin/python scripts/replay.py deepagents prompt --compare | grep writer_request_sha256
```

```text
      "writer_request_sha256": "f5b04c4f147cc21220636c86870de9323748e88424d0450d1d5e5645e9099eeb",
      "writer_request_sha256": "1acb4611048c22e12907be3620c16a2ec945c1e311dbdbc51e4f39c29f108560",
```

![Terminal showing this output for Level 4, Run the full workflow](screenshots/deepagents-06.png)

The candidate digests are equal in both scopes. That proves the writer received exactly the same request whether it ran alone or after the first agent.

| Scope | Starts from | Steps per arm | Model calls per arm | Use it to |
| --- | --- | --- | ---: | --- |
| Prompt | `06:40` | writer | 1 | Iterate quickly on wording |
| Workflow | `North Pier low tide: 06:40.` | root → extract → writer | 2 | Confirm the edit holds through both agents |

**Takeaway.** Use prompt scope to iterate and workflow scope to confirm. Matching digests connect the two.

## Level 5: Try your own wording and input

You do not have to edit `replay.yaml` to try something else. `--edit` replaces the draft instruction and `--input` replaces the input, for this command only.

```sh
.venv-deepagents/bin/python scripts/replay.py deepagents prompt --input '17:25' --edit 'Inspect the gate' | grep '"result"'
.venv-deepagents/bin/python scripts/replay.py deepagents workflow --input 'North Pier low tide: 17:25.' --edit 'Inspect the gate' | grep '"result"'
```

```text
      "result": "Inspect the gate at 17:25.",
      "result": "Inspect the gate at 17:25.",
```

![Terminal showing this output for Level 5, Try your own wording and input](screenshots/deepagents-07.png)

Note the two inputs. Prompt scope takes the writer's input (`17:25`). Workflow scope takes the app's input (the whole board entry). Without `--compare`, only the candidate runs.

**Try it.** Run the prompt command with your own `--edit` text. Then run it with `--input 'noon'`. The second is refused: the profile only accepts a 24-hour `HH:MM` time, and a refused experiment makes no model call.

**Takeaway.** Edits are temporary and nothing is written back. The app and its profile stay as they were.

## Level 6: Save a handoff and reuse it

In Level 3 someone had to know that the writer's input is `06:40`. With real agents you would rather capture what the first agent actually handed over. `--save` does that. Use it with synthetic data only: the file is readable text.

```sh
.venv-deepagents/bin/python scripts/replay.py deepagents workflow --save handoff.json > run.json
receipt=$(.venv-deepagents/bin/python -c 'import json; print(json.load(open("run.json"))["saved_sha256"])')
.venv-deepagents/bin/python scripts/replay.py deepagents prompt --saved handoff.json --sha256 "$receipt" --compare | grep '"result"'
```

```text
      "result": "Open the survey gate at 06:40.",
      "result": "Close the survey gate at 06:40.",
```

![Terminal showing this output for Level 6, Save a handoff and reuse it](screenshots/deepagents-08.png)

The workflow ran once and saved the writer's input to `handoff.json`. The second command replayed only the writer from that file. The **receipt** is the digest of the saved file. Keep it apart from the file, because it is what detects changes:

```sh
.venv-deepagents/bin/python -c 'import pathlib; p = pathlib.Path("handoff.json"); p.write_text(p.read_text().replace("06:40", "07:40"))'
.venv-deepagents/bin/python scripts/replay.py deepagents prompt --saved handoff.json --sha256 "$receipt" --compare
```

```text
Experiment refused. Check the pinned script, dependencies, planner, inputs and budget.
```

![Terminal showing this output for Level 6, Save a handoff and reuse it](screenshots/deepagents-09.png)

The changed file no longer matches its receipt, so nothing ran. A saved handoff also expires after one hour. Clean up:

```sh
rm handoff.json run.json
```

**Takeaway.** Run the workflow once, then iterate on the one call you care about from a verified saved input.

## Level 7: Observe tools and teams

Real agents call tools and work in teams. The same directory has two larger apps. Observe them exactly as in Level 2.

```sh
.venv-deepagents/bin/python scripts/observe.py deepagents deepagents/standalone/tools.py
.venv-deepagents/bin/python scripts/observe.py deepagents deepagents/standalone/team.py
```

```text
North Pier: low tide at 06:40.
ContextPlay deepagents · complete · graph=1, model=2, tool=1 · dropped=0 · run <run id>
Field dispatch for North Pier: low tide at 06:40.
ContextPlay deepagents · complete · graph=2, model=3, tool=1 · dropped=0 · run <run id>
```

![Terminal showing this output for Level 7, Observe tools and teams](screenshots/deepagents-10.png)

| App | Agents | Why these counts |
| --- | --- | --- |
| [tools.py](https://github.com/contextplay-ai/contextplay-examples/blob/main/deepagents/standalone/tools.py) | One deep agent with `read_tide_board` | One model call requests the tool, the tool runs, a second call phrases the reading |
| [team.py](https://github.com/contextplay-ai/contextplay-examples/blob/main/deepagents/standalone/team.py) | A survey agent with the tool, then a dispatch agent | Two agent graphs: the two survey calls and the tool, plus one dispatch call |

To observe your own Deep Agents app the same way, keep your usual command and put the launcher in front of the script. The launcher runs your script once, with its normal permissions and side effects, so use your app's test mode.

```text
python /path/to/contextplay-examples/scripts/observe.py --out run.json deepagents app.py --your-usual-flags
```

**Limit.** The launcher can *observe* any app whose package versions match [observe.yaml](https://github.com/contextplay-ai/contextplay-examples/blob/main/scripts/observe.yaml). It can *replay* only apps with the two-call shape of `chain.py`. For anything else, including agents with tools and subagents, you compare edits with `Experiment`, which is Level 9.

**Takeaway.** Start every new app with observation. It needs no code change and shows you which call to edit.

## Level 8: Add hooks inside your agents

The launcher counts framework entries from outside. A **hook** in your code gives each event your own agent name. Deep Agents has three.

| Hook | Use it to | Import from |
| --- | --- | --- |
| `CaptureMiddleware` | Record the model and tool calls of one agent | `contextplay.integrations.langchain` |
| `approved_read` | Record *which version* of a source a tool read, without its content | `contextplay.integrations.deepagents` |
| `instrument` | Add middleware to subagents and report any that are not covered | `contextplay.integrations.deepagents` |

The basic hook is one item in the `middleware` list. Set `framework="deepagents"`.

```python
from contextplay.integrations.langchain import CaptureMiddleware

agent = create_deep_agent(
    model=model,
    middleware=[CaptureMiddleware(observer, name="writer", framework="deepagents")],
)
```

Four short lessons show the hooks on the shapes you met above. They use a second synthetic story, a museum guide, and print the kinds of events the hooks recorded.

```sh
.venv-deepagents/bin/python deepagents/prompt.py
.venv-deepagents/bin/python deepagents/chain.py
.venv-deepagents/bin/python deepagents/tools.py
.venv-deepagents/bin/python deepagents/team.py
```

```text
Visitor information: Orbit opens at 10:30 in Hall B.
ContextPlay events: model
Visitor information: Orbit opens at 10:30 in Hall B.
ContextPlay events: model, model
Visitor information: Orbit opens at 10:30 in Hall B.
ContextPlay events: model, read, tool, model
Visitor information: Orbit opens at 10:30 in Hall B.
ContextPlay events: model, model, tool, model, tool, model
```

![Terminal showing this output for Level 8, Add hooks inside your agents](screenshots/deepagents-11.png)

Open each file beside its output.

| Lesson | Read this in the file | What it adds |
| --- | --- | --- |
| [prompt.py](https://github.com/contextplay-ai/contextplay-examples/blob/main/deepagents/prompt.py) | `CaptureMiddleware(lesson.observer, name="writer", framework="deepagents")` | One agent, one `model` event |
| [chain.py](https://github.com/contextplay-ai/contextplay-examples/blob/main/deepagents/chain.py) | The `for step in ("research", "answer")` loop | Two fresh agents with separate histories. Only the last answer is passed on |
| [tools.py](https://github.com/contextplay-ai/contextplay-examples/blob/main/deepagents/tools.py) | `approved_read(lesson.observer, "museum", digest(fact), "memory")` | A `read` event naming the source and a digest of what was read, next to the `tool` event |
| [team.py](https://github.com/contextplay-ai/contextplay-examples/blob/main/deepagents/team.py) | `children, report = instrument(lesson.observer, [...])` | A researcher subagent reached through the built-in `task` tool, with its own middleware |

The team lesson is the one to copy for subagents. `instrument` returns the child declarations with middleware added, plus a coverage report. The lesson refuses to run if the researcher is not covered:

```python
children, report = instrument(observer, [{"name": "researcher", ...}])
if report["children"][0]["coverage"] != "child_middleware":
    raise ValueError("Researcher is missing observation middleware")
parent = create_deep_agent(model=model, subagents=children, middleware=[...])
```

Its six events read in order: the parent asks for the `task` tool (`model`), the researcher asks for its lookup (`model`), the lookup runs (`tool`), the researcher answers (`model`), the `task` tool returns (`tool`), and the parent writes (`model`).

Every event is created inside `with observer.run():`, which groups them into one run. In these lessons the observer keeps events in a Python list. [Native observations](integrations.md#quick-start) shows how to deliver them to a ContextPlay service instead.

**Takeaway.** Middleware covers one agent. `instrument` covers its subagents and tells you what it missed. `approved_read` records a source version, never its content.

## Level 9: Compare an edit in your own agents

Now put it together in agents you own. The launcher's replay only fits the two-call shape of `chain.py`. For your own agents, the SDK's `Experiment` is the integration you write. It is shown here on two agents with no tools. You supply four things:

| You supply | What it is | In the file below |
| --- | --- | --- |
| `release` | The approved context for each model call, as plain data | `RELEASE` |
| `render` | Builds one request from a recipe and an input | `render` |
| `infer` | Sends one request to your model | `infer` |
| `workflow` | Runs your agents, making every model call through `invoke(step, inputs)` | `workflow` |

The one change to your app is that last rule: each agent's model calls `invoke("write", text)` instead of answering directly. That is what lets ContextPlay swap the instruction for the candidate and run one step alone.

Make a folder for your own code. It must be a separate folder: the examples directory has its own `deepagents/` folder, and a script saved beside it would import that folder instead of the installed package.

```sh
mkdir -p my-app
```

Save this as `my-app/my_agents.py`.

```python
"""Your own Deep Agents app: observe two agents, then compare one edit in both scopes."""

import os
import re
from collections.abc import Callable
from types import SimpleNamespace

os.environ.update(LANGSMITH_TRACING="false", LANGCHAIN_TRACING_V2="false")

from deepagents import create_deep_agent
from langchain_core.language_models.fake_chat_models import FakeListChatModel

from contextplay import Edit, Experiment
from contextplay.integrations import Observer
from contextplay.integrations.langchain import CaptureMiddleware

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


class OfflineModel(FakeListChatModel):
    """A chat model that hands the last message to one ContextPlay step."""

    reply: Callable[[str], str]

    def bind_tools(self, tools, **kwargs):
        return self

    def _call(self, messages, stop=None, run_manager=None, **kwargs):
        return self.reply(messages[-1].text)


events = []
observer = Observer(SimpleNamespace(offer=lambda event: events.append(event) or True))


def workflow(entry, invoke):
    """Your agents. Every model call goes through invoke(step, inputs)."""
    text = entry
    with observer.run():
        for step in ("extract", "write"):
            agent = create_deep_agent(
                model=OfflineModel(responses=[], reply=lambda text, step=step: invoke(step, text)),
                middleware=[CaptureMiddleware(observer, name=step, framework="deepagents")],
            )
            result = agent.invoke({"messages": [{"role": "user", "content": text}]})
            text = result["messages"][-1].text
    return text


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
.venv-deepagents/bin/python my-app/my_agents.py
```

```text
prompt   baseline  ['write'] -> Open the survey gate at 06:40.
prompt   candidate ['write'] -> Close the survey gate at 06:40.
workflow baseline  ['extract', 'write'] -> Open the survey gate at 06:40.
workflow candidate ['extract', 'write'] -> Close the survey gate at 06:40.
observed: model, model, model, model
```

![Terminal showing this output for Level 9, Compare an edit in your own agents](screenshots/deepagents-12.png)

Read the output against the levels above:

- **Prompt scope** ran only `write`, from the `snapshot` you gave it (Level 3).
- **Workflow scope** ran your real agents from `entry`, so `extract` ran first (Level 4).
- `Edit("write", "instruction", ...)` changed one field of one step. `RELEASE` was never modified (Level 5).
- The four `model` events are the two agents in each of the two workflow arms. Prompt scope does not build the agents, so it adds none (Level 8).

`OfflineModel` is the adapter that routes each agent's model call into `invoke`. Keep it when you move to a real model, and put the provider call in `infer`. If you pass a real chat model straight to `create_deep_agent`, the call bypasses `Experiment` and the edit never applies.

**Limit.** This adapter forwards only the text of the last message. The agent's system prompt, message history and tool bindings do not reach `render`. An agent that needs them needs a fuller adapter.

**Before you point this at a real app.** Workflow scope with `compare=True` runs your whole workflow twice, once per arm, including every tool call and side effect. Use test doubles for anything that sends, writes or charges.

**Make it yours.**

1. Change the edit text and run again. Only the candidate lines change.
2. Replace the body of `infer` with a call to your real model client. That step uses your own credentials and is no longer offline.
3. Give one agent a subagent and cover it with `instrument`, as in the team lesson of Level 8.

**Takeaway.** `Experiment` needs your approved context as data and your model calls routed through `invoke`. With those two things in place, your agents can compare an edit in both scopes.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `Experiment refused.` on the first replay | `CONTEXTPLAY_PLANNER_EXECUTABLE` is not set in this terminal | Run the `export` line at the top of this page |
| `Experiment refused.` after editing a file | `chain.py` or `replay.yaml` changed, so the pin no longer matches | `git checkout -- deepagents/standalone` |
| `No module named 'yaml'` or `'deepagents'` | The command used `python3` or the LangGraph environment | Use `.venv-deepagents/bin/python` exactly as written |
| `File exists` from `--out` or `--save` | Reports are never overwritten | Choose a new file name or delete the old file |
| Only one `result` line | `--compare` was left off | Add `--compare` to get the baseline too |
| Observation stops before the script starts | An installed package differs from the pinned version | Recreate the environment from [Set up once](guide-setup.md#3-create-the-environment-for-your-framework) |

## What you can do now

- Run and observe a Deep Agents app without changing it.
- Try an edit on one call, then confirm it through both agents, and prove both saw the same request.
- Capture a real handoff and replay from it.
- Add middleware, cover subagents and compare edits in your own agents with `Experiment`.

**Limits to remember.** Everything here used offline stand-in models, so it says nothing about real model quality. The launchers run trusted, reviewed scripts in a separate process, which is not a security sandbox.

## Next

**[Guided path 4: CLI and Studio from first replay to a release →](guide-studio.md)** keeps an edit, scores it on test cases, releases it and rolls it back.

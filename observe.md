# Observe an app without recording its text

**Beginner** · 30 minutes · Python 3.13 · offline

A survey team at North Pier runs a small LangGraph app. It drafts a reminder: `Check the tide board before opening North Pier.` Before anyone changes the app, the team wants to know which calls it makes. Can you find that out without editing the app and without copying any of its text?

That is what observation does. Observation is a record of which calls ran: one small metadata entry per call, and never the words that went in or came out.

## What you will do

- Run four apps unchanged, then observe each one and read summaries such as **graph=1, model=3, tool=1**.
- Read the rules file that decides which calls are counted.
- Write the observations to a file with `--out` and read every field of one event.
- Check that the file contains none of the app's text: the search prints **0**.
- Observe a script of your own and label its functions, ending with **model=1, task=1, tool=1**.
- See why an observation cannot run a call again.

## Before you begin

You have finished [Set up](setup.md). You are in the root of your `contextplay-examples` clone.

This page uses the LangGraph track. A track is one framework's set of examples together with its own Python environment. Create the environment if you have not already:

```sh
uv venv --python 3.13 .venv-langgraph
uv pip install --python .venv-langgraph/bin/python -r langgraph/standalone/requirements.txt contextplay==0.1.0
```

Create a folder for the files you write on this page:

```sh
mkdir -p my-app
```

Observation does not use the planner. You do not need `CONTEXTPLAY_PLANNER_EXECUTABLE` for anything here.

## 1. Run the app as it is

Start with the app alone, so you know what its normal output looks like.

```sh
.venv-langgraph/bin/python langgraph/standalone/prompt.py
```

```text
Check the tide board before opening North Pier.
```

![Terminal showing this command and its output](screenshots/term-d4a9b8c94976.png)

What this shows: `langgraph/standalone/prompt.py` is an ordinary LangGraph app. It builds a graph with one node, and that node makes one model call. The model is an offline stand-in that always returns the same sentence, so nothing leaves your machine. The file does not import ContextPlay.

## 2. Observe the same run

Now put the observation launcher in front of the same file. The launcher is `scripts/observe.py`. It takes two things: the track name (`langgraph`) and the script to run.

```sh
.venv-langgraph/bin/python scripts/observe.py langgraph langgraph/standalone/prompt.py
```

```text
Check the tide board before opening North Pier.
ContextPlay langgraph · complete · graph=1, model=1 · dropped=0 · run <run id>
```

![Terminal showing this command and its output](screenshots/term-0dd68b852a6f.png)

What this shows: the first line is the app's own output, unchanged. The launcher ran your script once, in the same process, and added one summary line at the end. Read the summary from left to right:

| Part | Meaning |
| --- | --- |
| `ContextPlay langgraph` | The track whose rules were used. |
| `complete` | The script finished normally. The other values are `error` and `cancelled`. |
| `graph=1, model=1` | One graph was started and one chat model call was started. |
| `dropped=0` | No observations were thrown away. The launcher keeps at most 128 per run. |
| `run <run id>` | A random identifier for this run. It is new every time. |

The `<run id>` is a value such as `f3680d9d-d191-4ef2-8b14-14e8008849c5`. This page writes `<run id>` because yours will differ.

## 3. Read the rules that decide what is counted

The launcher does not guess what a model call is. A rules file lists the exact framework functions to count. Print the LangGraph section of `scripts/observe.yaml`:

```sh
sed -n '8,19p' scripts/observe.yaml
```

```text
langgraph:
  langgraph: &graph
    version: 1.3.3
    files:
      langgraph/pregel/main.py: {Pregel.invoke: graph, Pregel.ainvoke: graph}
  langchain-core: &models
    version: 1.9.5
    files:
      langchain_core/language_models/chat_models.py:
        BaseChatModel.generate: model
        BaseChatModel.agenerate: model
      langchain_core/tools/base.py: {BaseTool.run: tool, BaseTool.arun: tool}
```

![Terminal showing this command and its output](screenshots/term-f7ae59167bbb.png)

What this shows, line by line:

- `langgraph:` at the left margin is the track name you typed on the command line.
- The indented `langgraph:` and `langchain-core:` are installed Python packages. `&graph` and `&models` are YAML anchors. They let other tracks in the same file reuse these blocks.
- `version` is a pin. The launcher compares it with the installed package before it runs your script. If they differ, it stops and your script does not start.
- `files` lists source files inside the package. Each one maps a function name to a kind.
- A kind is the label an observation gets. `Pregel.invoke: graph` means: each time the function `Pregel.invoke` is entered, record one observation of kind `graph`.

So the counts in step 2 mean something exact. `graph=1` says LangGraph's `Pregel.invoke` was entered once. `model=1` says LangChain's `BaseChatModel.generate` was entered once.

The launcher accepts six kinds:

| Kind | Used for | Appears in the LangGraph track |
| --- | --- | --- |
| `graph` | A whole graph or crew starting | Yes |
| `model` | A chat model call starting | Yes |
| `tool` | A tool call starting | Yes |
| `task` | A unit of work, such as a script or a crew task | No |
| `agent` | An agent starting | No |
| `read` | An approved read of a file or memory version | No |

How does the launcher see a function being entered? It uses `sys.monitoring`, a feature of Python 3.12 and later that reports when a function starts. The launcher receives the function's file and name and nothing else. It does not read arguments, return values or local variables. That is why it has no text to record.

## 4. Observe a chain of two model calls

The next app makes two model calls. The first reads a time from a tide board entry. The second turns the time into an instruction.

```sh
.venv-langgraph/bin/python scripts/observe.py langgraph langgraph/standalone/chain.py
```

```text
Open the survey gate at 06:40.
ContextPlay langgraph · complete · graph=1, model=2 · dropped=0 · run <run id>
```

![Terminal showing this command and its output](screenshots/term-2b847afa3b68.png)

What this shows: still one graph, and now `model=2`. The count went up because `BaseChatModel.generate` was entered twice, once in each node of the graph.

## 5. Observe a tool call

The third app gives the model a tool named `read_tide_board`. The model asks for the tool, the tool runs, and the model phrases the result.

```sh
.venv-langgraph/bin/python scripts/observe.py langgraph langgraph/standalone/tools.py
```

```text
North Pier: low tide at 06:40.
ContextPlay langgraph · complete · graph=1, model=2, tool=1 · dropped=0 · run <run id>
```

![Terminal showing this command and its output](screenshots/term-c7195166f086.png)

What this shows: a new kind, `tool=1`. It comes from the rule `BaseTool.run: tool`. There are two model calls because the model is called once to request the tool and once more to phrase the reading.

## 6. Observe a team of two agents

The fourth app has two agents. A survey agent calls the tool. A dispatch agent receives the reading and writes the final message.

```sh
.venv-langgraph/bin/python scripts/observe.py langgraph langgraph/standalone/team.py
```

```text
Field dispatch for North Pier: low tide at 06:40.
ContextPlay langgraph · complete · graph=1, model=3, tool=1 · dropped=0 · run <run id>
```

![Terminal showing this command and its output](screenshots/term-9ffbf2b8939d.png)

What this shows: `model=3`. Two calls belong to the survey agent and one to the dispatch agent. The summary does not say which call belongs to which agent, because the rules count framework functions, not your node names.

You have now observed every standalone file in the track:

| File | What it does | Summary |
| --- | --- | --- |
| `prompt.py` | One model call | `graph=1, model=1` |
| `chain.py` | Two model calls in a row | `graph=1, model=2` |
| `tools.py` | A model call, a tool call, a model call | `graph=1, model=2, tool=1` |
| `team.py` | Two agents and one tool | `graph=1, model=3, tool=1` |

## 7. Write the observations to a file

The summary line shows counts only. To keep each observation, add `--out` with the name of a file that does not exist yet. Then print the top of the file.

```sh
.venv-langgraph/bin/python scripts/observe.py --out team-report.json langgraph langgraph/standalone/team.py
head -n 26 team-report.json
```

```text
Field dispatch for North Pier: low tide at 06:40.
ContextPlay langgraph · complete · graph=1, model=3, tool=1 · dropped=0 · run <run id>
{
  "run_id": "<run id>",
  "framework": "langgraph",
  "script_status": "complete",
  "entries": {
    "graph": 1,
    "model": 3,
    "tool": 1
  },
  "dropped": 0,
  "events": [
    {
      "format": 1,
      "id": "<event id>",
      "run_id": "<run id>",
      "invocation_id": "<invocation id>",
      "attempt": 0,
      "framework": "langgraph",
      "kind": "graph",
      "boundary": "framework_hook",
      "fidelity": "metadata",
      "path": [
        "graph"
      ],
      "status": "attempted"
    },
```

![Terminal showing this command and its output](screenshots/term-0b29bbd995bc.png)

The three identifiers are random values that look like the run id. They are shown as placeholders because yours will differ.

What this shows: the file is a report with two parts. The top part repeats the summary line as data:

| Field | Meaning |
| --- | --- |
| `run_id` | The same run id as the summary line. |
| `framework` | The track. |
| `script_status` | `complete`, `error` or `cancelled`. |
| `entries` | The counts per kind. |
| `dropped` | How many observations were thrown away after the limit of 128. |
| `events` | The list of observations, in the order they happened. |

Each item in `events` is one event: the record of one function being entered. The next step reads one field by field.

Now list the kind and status of every event in the file:

```sh
.venv-langgraph/bin/python -c 'import json; r = json.load(open("team-report.json")); print([(e["kind"], e["status"]) for e in r["events"]])'
```

```text
[('graph', 'attempted'), ('model', 'attempted'), ('tool', 'attempted'), ('model', 'attempted'), ('model', 'attempted')]
```

![Terminal showing this command and its output](screenshots/term-152659558640.png)

What this shows: five events, in order. The graph starts, the survey agent calls the model, the tool runs, the survey agent calls the model again, and the dispatch agent calls the model. The order tells you more than the counts did.

## 8. Read one event field by field

Every event from the launcher has the same eleven fields. Print the field names of the first event to confirm:

```sh
.venv-langgraph/bin/python -c 'import json; r = json.load(open("team-report.json")); print(sorted(r["events"][0]))'
```

```text
['attempt', 'boundary', 'fidelity', 'format', 'framework', 'id', 'invocation_id', 'kind', 'path', 'run_id', 'status']
```

![Terminal showing this command and its output](screenshots/term-27747d6aa0ee.png)

| Field | Value in the report | Meaning |
| --- | --- | --- |
| `format` | `1` | The version of the event layout. |
| `id` | random | Identifies this one event. |
| `run_id` | random, shared | The same for every event in one run. It groups them. |
| `invocation_id` | random | Identifies the call this event belongs to. |
| `attempt` | `0` | A retry counter. The launcher always writes `0` because it does not track retries. |
| `framework` | `langgraph` | The track that produced the event. |
| `kind` | `graph`, `model` or `tool` | The label from the rules file. |
| `boundary` | `framework_hook` | Where the event was taken: at a framework function. |
| `fidelity` | `metadata` | How much was recorded. The SDK always writes `metadata`: names and identifiers, never content. |
| `path` | `["graph"]` | The position of the call. The launcher records only the kind here. |
| `status` | `attempted` | The call was started. |

Two details matter when you read these fields.

First, `status` is `attempted`, not `complete`. The launcher records an event when a function is entered. It does not wait for the function to return, so it cannot say whether that call succeeded. For the same reason the launcher removes the `duration_ms` field that the SDK would add.

Second, compare this list with what a model call contains. There is no field for a prompt, an instruction, a message, a tool argument, a tool result or an answer. The event layout has no place to put them.

## 9. Check that the file holds no text

Do not take the table's word for it. Search the report for words that the app printed or used.

```sh
grep -c -i -E 'tide|06:40|North Pier|dispatch' team-report.json
```

```text
0
```

![Terminal showing this command and its output](screenshots/term-7bcfb082a033.png)

What this shows: `grep -c` counts matching lines, and the count is **0**. The app's final message was `Field dispatch for North Pier: low tide at 06:40.` None of those words reached the file.

**Limit.** This search proves the absence of these four patterns in this file. The stronger reason is in step 3: the launcher never receives arguments or results, so it has nothing to write.

The report is also private to your user account. Check its permissions:

```sh
.venv-langgraph/bin/python -c 'import os; print(oct(os.stat("team-report.json").st_mode & 0o777))'
```

```text
0o600
```

![Terminal showing this command and its output](screenshots/term-0f3d3bfc6982.png)

What this shows: `0o600` means the owner can read and write the file and nobody else can open it.

## 10. See that a report is never overwritten

Run the same `--out` command a second time.

```sh
.venv-langgraph/bin/python scripts/observe.py --out team-report.json langgraph langgraph/standalone/team.py
```

```text
usage: observe.py [-h] [--config CONFIG] [--out OUT] [--collector COLLECTOR]
                  {python,langchain,langgraph,deepagents,adk,crewai} script
                  ...
observe.py: error: Observation setup failed before execution: [Errno 17] File exists: 'team-report.json'
```

![Terminal showing this command and its output](screenshots/term-7cbf7224b97e.png)

What this shows: the launcher refuses to replace an existing report. The words `before execution` are exact: your script did not run, which is why its output line is missing. The launcher checks everything it can before it starts your app.

Remove the report so the next steps start clean:

```sh
rm team-report.json
```

## 11. Observe a script of your own

The launcher works on any Python script, not only the examples. Save this as `my-app/desk.py`. It is a help desk that answers a question about opening hours. It uses plain Python and no framework.

```python
"""Answer a visitor question from a small opening-hours table."""

import sys

HOURS = {"library": "09:00 to 17:00", "archive": "10:00 to 14:00"}


def lookup(room: str) -> str:
    """Stand-in for a tool: read the opening hours for one room."""
    return HOURS[room]


class Desk:
    """A one-person help desk."""

    def answer(self, room: str) -> str:
        """Stand-in for a model call: phrase the hours as a sentence."""
        return f"The {room} is open {lookup(room)}."


def main() -> None:
    rooms = sys.argv[1:] or ["library"]
    desk = Desk()
    for room in rooms:
        print(desk.answer(room), flush=True)


if __name__ == "__main__":
    main()
```

Run it alone, then observe it. Plain Python has its own track name, `python`.

```sh
.venv-langgraph/bin/python my-app/desk.py
.venv-langgraph/bin/python scripts/observe.py python my-app/desk.py
```

```text
The library is open 09:00 to 17:00.
The library is open 09:00 to 17:00.
ContextPlay python · complete · task=1 · dropped=0 · run <run id>
```

![Terminal showing this command and its output](screenshots/term-97c1f8fcc55d.png)

What this shows: the first line is the plain run. The next two lines are the observed run. The summary says `task=1` and nothing more. The `python` section of `scripts/observe.yaml` has a single rule, `script: {'<module>': task}`, which counts the script starting. Plain Python has no standard model interface, so the launcher cannot know that `Desk.answer` plays the role of a model call. You tell it in the next step.

The `python` track pins no packages, which is why it runs in the LangGraph environment.

## 12. Label your own functions

Write a rules file of your own. Save this as `my-app/observe.yaml`:

```yaml
python:
  script:
    main: task
    Desk.answer: model
    lookup: tool
```

Each line maps a function in your script to a kind. `script` means "the script named on the command line". Pass the file with `--config`:

```sh
.venv-langgraph/bin/python scripts/observe.py --config my-app/observe.yaml python my-app/desk.py
```

```text
The library is open 09:00 to 17:00.
ContextPlay python · complete · model=1, task=1, tool=1 · dropped=0 · run <run id>
```

![Terminal showing this command and its output](screenshots/term-41a61ab37c7a.png)

What this shows: three events, one for each function you labelled. You did not edit `desk.py`.

The name on the left of each rule is the function's qualified name, which is the name Python gives a function including what it is defined inside:

| Where the function is defined | Qualified name to write |
| --- | --- |
| At the top level of the file | `lookup` |
| As a method of a class | `Desk.answer` |
| Inside another function named `run` | `run.<locals>.draft` |

A kind must be one of the six in step 3. A name that matches no function is not an error. It produces no events.

## 13. Pass arguments and observe a failure

Anything you write after the script name goes to your script, not to the launcher. Ask about two rooms:

```sh
.venv-langgraph/bin/python scripts/observe.py --config my-app/observe.yaml python my-app/desk.py library archive
```

```text
The library is open 09:00 to 17:00.
The archive is open 10:00 to 14:00.
ContextPlay python · complete · model=2, task=1, tool=2 · dropped=0 · run <run id>
```

![Terminal showing this command and its output](screenshots/term-bd5fcc362d87.png)

What this shows: `Desk.answer` and `lookup` each ran twice, so `model=2` and `tool=2`. The script still started once, so `task=1`.

Now ask about a room that is not in the table. The script fails with a `KeyError`. The command keeps only the two lines that matter from the error output.

```sh
.venv-langgraph/bin/python scripts/observe.py --config my-app/observe.yaml python my-app/desk.py cellar 2>&1 | grep -E 'ContextPlay|KeyError'
```

```text
ContextPlay python · error · model=1, task=1, tool=1 · dropped=0 · run <run id>
KeyError: 'cellar'
```

![Terminal showing this command and its output](screenshots/term-e14632831bb9.png)

What this shows: the status is now `error`. The three events are still there, because each function was entered before `lookup` failed. This is what `attempted` means in practice: the call started, and the event does not say how it ended. The launcher does not hide the failure. Your script's error and its exit code pass through unchanged, and the launcher does not run the script a second time.

## 14. Point the launcher at a collector that is not running

A collector is a ContextPlay service that receives observations over HTTP. The launcher can send the events of a run to one with `--collector`. This step uses an address where nothing is listening, to show what happens to your app when delivery fails.

```sh
.venv-langgraph/bin/python scripts/observe.py --collector http://127.0.0.1:8432/observations langgraph langgraph/standalone/prompt.py
```

```text
Check the tide board before opening North Pier.
ContextPlay collector unavailable. No workflow retry was attempted.
ContextPlay langgraph · complete · graph=1, model=1 · dropped=0 · run <run id>
```

![Terminal showing this command and its output](screenshots/term-d1d6afd84798.png)

What this shows: the app's answer is unchanged and the status is still `complete`. The launcher tried to send the events after the script finished, failed, said so and did nothing else. An observation failure never changes the result of your app, and the launcher never reruns your app to try again.

The launcher only accepts a collector on your own machine. The address must use `http`, the host `127.0.0.1` or `::1`, and a path ending in `/observations`.

**Limit.** This page did not send events to a running collector. It shows only the failure path.

## 15. Why observation alone cannot replay a call

Replay means running a call again, usually with one piece of its context changed. Context is what a model call receives: an instruction, a system prompt, a tool result. To run a call again you need that context back.

An observation does not have it. Compare what you recorded with what a second run of the chain's writer call would need:

| To run the writer call again you need | Is it in an event? |
| --- | --- |
| The instruction it was given (`Open the survey gate`) | No |
| The input it received (`06:40`) | No |
| The app's starting input (`North Pier low tide: 06:40.`) | No |
| Which function in which file makes the call | No. The event holds a kind, not a location in your code. |
| Proof that the file has not changed since | No |
| A limit on how many model calls may run | No |

The events tell you that a graph ran and that a chat model was entered twice. You cannot rebuild a request from that, and nothing in ContextPlay tries to.

Replay gets its inputs from a different place: a file that a person wrote and approved. For the chain, that file is `langgraph/standalone/replay.yaml`. Print the three lines that hold the text an event lacks:

```sh
grep -E '^(base|entry|text):' langgraph/standalone/replay.yaml
```

```text
base: Open the survey gate
entry: 'North Pier low tide: 06:40.'
text: 06:40
```

![Terminal showing this command and its output](screenshots/term-bba166f9a330.png)

What this shows: the instruction and both inputs are written down here, on purpose, by someone who decided this synthetic text may be used again. That file is called a profile, and [Write a replay profile](profiles.md) explains every line of it.

This is a rule you can rely on. Observation never enables replay by itself. Replay needs approved inputs. Turning observation on, in any app, does not create a store of prompts that someone could later run again.

| | Observation | Replay |
| --- | --- | --- |
| What you change | The command | Nothing in the app. You add a profile beside it |
| What is recorded | Kinds, identifiers, status | Results of the arms you asked for |
| Holds prompt or answer text | Never | Yes, from the approved inputs |
| Runs your app | Once, as usual | Once per arm, in a separate process |
| Needs the planner | No | Yes |

## Try it yourself

### Fill the limit of 128 events

Ask the help desk about 70 rooms. Each room makes two events, and the script start makes one, so the run offers 141. The command hides the 70 answers and keeps the summary.

```sh
.venv-langgraph/bin/python scripts/observe.py --config my-app/observe.yaml python my-app/desk.py $(for i in $(seq 70); do printf 'library '; done) > /dev/null
```

```text
ContextPlay python · complete · model=64, task=1, tool=63 · dropped=13 · run <run id>
```

![Terminal showing this command and its output](screenshots/term-9bf2a6f315bd.png)

The launcher kept the first 128 events and counted the other 13 in `dropped`. Your script still ran all 70 answers. A full buffer loses observations, never work.

### Observe the same chain in another track

The LangChain track tells the same tide story without a graph. Create its environment and change only the track name in the command.

```sh
uv venv --python 3.13 .venv-langchain
uv pip install --python .venv-langchain/bin/python -r langchain/standalone/requirements.txt contextplay==0.1.0
```

Then observe the chain:

```sh
.venv-langchain/bin/python scripts/observe.py langchain langchain/standalone/chain.py
```

```text
Open the survey gate at 06:40.
ContextPlay langchain · complete · model=2 · dropped=0 · run <run id>
```

![Terminal showing this command and its output](screenshots/term-58d9c572784d.png)

There is no `graph` count because the `langchain` rules list no graph function.

The same command pattern was checked on all six tracks. Each needs its own environment, created the same way with the track name changed. The stories and the counts differ:

| Track | `prompt.py` | `chain.py` | `tools.py` | `team.py` |
| --- | --- | --- | --- | --- |
| `python` | `task=1` | `task=1` | `task=1` | `task=1` |
| `langchain` | `model=1` | `model=2` | `model=2, tool=1` | `model=3, tool=1` |
| `langgraph` | `graph=1, model=1` | `graph=1, model=2` | `graph=1, model=2, tool=1` | `graph=1, model=3, tool=1` |
| `deepagents` | `graph=1, model=1` | `graph=2, model=2` | `graph=1, model=2, tool=1` | `graph=2, model=3, tool=1` |
| `adk` | `agent=1, model=1` | `agent=3, model=2` | `agent=1, model=2, tool=1` | `agent=3, model=3, tool=1` |
| `crewai` | `agent=1, graph=1, model=1, task=1` | `agent=2, graph=1, model=2, task=2` | `agent=1, graph=1, model=2, task=1, tool=1` | `agent=2, graph=1, model=3, task=2, tool=1` |

The `python` track counts only the script start unless you pass a rules file, as you did in step 12. The track ships one at `python/standalone/observe.yaml`.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `ModuleNotFoundError: No module named 'contextplay'` | The command used `python3` instead of the environment | Use `.venv-langgraph/bin/python` as written |
| `Observation setup failed before execution: [Errno 17] File exists` | The `--out` file already exists | Delete it or choose a new name |
| `Observation setup failed before execution: langgraph 1.3.3 differs from the profile pin 1.3.2` | The installed package and the `version` in the rules file differ. The message calls the track section a profile | Recreate the environment from "Before you begin", or correct the `version` in your own rules file |
| `Observation setup failed before execution: No package metadata was found for crewai` | The track name does not match the environment | Use the track that the environment was built for |
| `Observation setup failed before execution: Invalid qualified name or observation kind` | A rules file uses a kind outside the six in step 3 | Use `graph`, `agent`, `task`, `model`, `tool` or `read` |
| Summary says `no matching entries` | No rule matched a function that ran, often a misspelt qualified name | Check the names against the table in step 12 |
| `Observation setup failed before execution: Use a numeric loopback HTTP observations endpoint` | The `--collector` address is not on your own machine | Use `http://127.0.0.1:<port>/observations` |

For anything else, see [Troubleshooting](troubleshooting.md).

## What you learned

- Observation needs a different command, not different code. The app's output and exit code stay the same.
- The rules file maps exact framework functions to kinds, and pins the package versions it was written for.
- A summary gives counts per kind. A report from `--out` gives one event per call, in order.
- An event has eleven fields. None of them can hold a prompt, an input or an answer.
- `attempted` means a call started. It does not say whether the call succeeded.
- A custom rules file labels the functions of your own script without editing it.
- Observation never enables replay by itself. Replay needs approved inputs, which live in a profile.

**Limit.** The launcher observes one trusted script, once, with its normal permissions and side effects. It is not a sandbox. It counts only the functions listed in the rules file, so a call made through any other function is not counted. The checks on this page used offline stand-in models and synthetic data.

New terms on this page are collected in the [Glossary](glossary.md).

## Next

- [Replay one call with an edit](replay-one-call.md)
- [All pages](README.md)

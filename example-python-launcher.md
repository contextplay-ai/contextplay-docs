# Plain Python: replay a registered chain through the planner

**Do** · Intermediate · 20 minutes · Python 3.13 through uv, Rust for the planner · offline

A parcel desk prints the label **FRAGILE | Glass Laboratory Jars**. You want to try **HANDLE GENTLY** in its place. The script imports nothing from ContextPlay and you may not edit it. Can you still replay it with new wording?

The parcel data is synthetic. Everything runs offline, with no server and no model key. The model calls are stand-in functions.

## What you will do

- Observe `python/standalone/chain.py` from outside, without editing it.
- Read the reviewed YAML file that registers the chain for replay.
- Replay the writer alone and the whole chain, and see **HANDLE GENTLY | Glass Laboratory Jars**.
- Save the handoff, replay from it, and watch the launcher refuse a changed file.

## Before you begin

Finish [Before you begin](example-python.md#before-you-begin) on the Plain Python page. Read the [two-agent page](example-python-multi-agent.md) first for the word handoff.

The earlier pages used the SDK `Experiment` class from your own driver files. The examples repository also has a ready [launcher](glossary.md#observation-and-the-example-runner), `scripts/replay.py`. A launcher runs an example without changing its source. This one replays one specific kind of app without any driver code: a chain of two model calls, registered in a YAML file. The launcher asks the [planner](glossary.md#observation-and-the-example-runner) before it runs anything. The planner is a separate program that checks whether a replay is allowed and how many model calls it may make.

Point this terminal at the planner you installed in [Set up once](setup.md).

```sh
export CONTEXTPLAY_PLANNER_EXECUTABLE="$HOME/.contextplay-plan/bin/contextplay-plan"
test -x "$CONTEXTPLAY_PLANNER_EXECUTABLE" && echo "planner ready"
```

```text
planner ready
```

## The app

The files in `python/standalone/` tell a different story: a parcel desk that prints handling labels. They do not import ContextPlay at all. This is the full source of `python/standalone/chain.py`.

```python
"""Normalize the contents and then format a shipping label."""

import logging


def extract(entry: str) -> str:
    """Normalize the parcel contents."""
    return entry.strip().title()


def write(text: str, instruction: str = "FRAGILE") -> str:
    """Format a label with its handling instruction."""
    return f"{instruction} | {text}"


def run(entry: str = "  glass laboratory jars  ") -> str:
    """Pass the normalized contents into the label step."""
    return write(extract(entry))


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(message)s")
    logging.info("%s", run())
```

## Step by step

1. `extract` is the first stand-in model call. It trims the spaces and capitalizes each word.
2. `write` is the second. It puts an instruction in front of the text. The instruction has a default value, `FRAGILE`. That default is the context you will edit.
3. `run` is the chain. The output of `extract` is the input of `write`.

```sh
.venv-python/bin/python python/standalone/chain.py
```

```text
FRAGILE | Glass Laboratory Jars
```

## Where ContextPlay comes in

`chain.py` has no ContextPlay lines. ContextPlay comes in from outside, through two launchers and two YAML files beside the script.

### Observe the chain without editing it

The earlier pages added `with` lines to the app. When you cannot or do not want to edit a file, the launcher `scripts/observe.py` observes it from outside. It runs the script once and reports an event each time a function you name is entered.

Run it first with its default settings.

```sh
.venv-python/bin/python scripts/observe.py python python/standalone/chain.py
```

```text
FRAGILE | Glass Laboratory Jars
ContextPlay python · complete · task=1 · dropped=0 · run <run id>
```

The second line is the summary. `task=1` means one event of kind `task`: the script itself started. Plain Python has no standard model function to watch, so by default the launcher knows nothing more.

To tell it which functions matter, pass a YAML file. This is `python/standalone/observe.yaml`.

```yaml
python:
  script:
    model: model
    extract: model
    write: model
    lookup: tool
    researcher: agent
    writer: agent
```

Each line maps a function name in the script to an event kind. `extract: model` reads as: count each entry into the function `extract` as a `model` event.

```sh
.venv-python/bin/python scripts/observe.py --config python/standalone/observe.yaml python python/standalone/chain.py
```

```text
FRAGILE | Glass Laboratory Jars
ContextPlay python · complete · model=2 · dropped=0 · run <run id>
```

| Part of the summary | Meaning |
| --- | --- |
| `python` | The profile you chose on the command line |
| `complete` | The script ran to its end |
| `model=2` | Two `model` events: one entry into `extract` and one into `write` |
| `dropped=0` | No event was discarded. The launcher keeps at most 128. |
| `run <run id>` | The ID of this run. It changes every time. |

The same YAML file covers the other three scripts in the folder. They are the parcel desk versions of the [simple prompt](example-python-simple-prompt.md), [one-tool](example-python-one-tool.md) and [two-agent](example-python-multi-agent.md) apps.

```sh
.venv-python/bin/python scripts/observe.py --config python/standalone/observe.yaml python python/standalone/prompt.py
.venv-python/bin/python scripts/observe.py --config python/standalone/observe.yaml python python/standalone/tools.py
.venv-python/bin/python scripts/observe.py --config python/standalone/observe.yaml python python/standalone/team.py
```

```text
FRAGILE | Glass jars
ContextPlay python · complete · model=1 · dropped=0 · run <run id>
P-104 | ROUTE TO Dock 7
ContextPlay python · complete · model=1, tool=1 · dropped=0 · run <run id>
P-104 | DISPATCH TO Dock 7
ContextPlay python · complete · agent=2, model=1, tool=1 · dropped=0 · run <run id>
```

| Script | What it does | Events |
| --- | --- | --- |
| `prompt.py` | One function named `model` formats a label | One model |
| `tools.py` | `lookup` reads a destination, then `model` formats a routing label | One model, one tool |
| `team.py` | `researcher` calls `lookup`, then `writer` calls `model` | Two agents, one model, one tool |

This kind of observation records less than the `with` blocks: a kind and a count, with no names and no parent. Its status is `attempted`, because it sees a function start and not finish. As always, observation alone does not make replay possible. Only `chain.py` can be replayed, because only `chain.py` is registered.

### Read the registration

The launcher refuses to replay a script unless a reviewed file beside it says how. This is `python/standalone/replay.yaml`, without its comments.

```yaml
format: two-call-v1
framework: python
script: chain.py
sha256: b5a8313ef76c961c468536cd403a5280a55fc45c67829feee330740b6adc10c7
packages: {}
binding: python/writer
root: run
first: extract
writer: write
policy: offline-no-tools
base: FRAGILE
draft: HANDLE GENTLY
entry: '  glass laboratory jars  '
text: Glass Laboratory Jars
input_pattern: ' *[a-zA-Z]+(?: [a-zA-Z]+)* *'
text_pattern: '[a-zA-Z]+(?: [a-zA-Z]+)*'
ttl_seconds: 3600
timeout_seconds: 45
max_inferences: 4
```

A file like this is a [profile](glossary.md#observation-and-the-example-runner): the approved description of one app for replay.

| Field | Meaning |
| --- | --- |
| `script`, `sha256` | The file to run and the digest of its exact bytes. If the file changes, the launcher refuses. |
| `packages` | Package versions the script needs. Plain Python needs none. |
| `root`, `first`, `writer` | The three functions: the chain, its first call and the call you may edit |
| `binding` | The name of the editable call in reports |
| `policy` | `offline-no-tools`: the replay may not open network connections or start programs |
| `base`, `draft` | The instruction the app ships and the edit to try |
| `entry`, `text` | The approved inputs: `entry` for the whole chain, `text` for the writer alone |
| `input_pattern`, `text_pattern` | The shape any other input must match |
| `ttl_seconds` | How long a saved input stays valid |
| `timeout_seconds` | The time limit for one arm |
| `max_inferences` | The budget: the most model calls one replay may make, both arms together |

## Run it

### Replay the writer alone

```sh
.venv-python/bin/python scripts/replay.py python prompt --compare | grep -E '"(scope|budget|result|inferences|target)"|"writer"'
```

```text
  "scope": "prompt",
  "budget": 2,
      "result": "FRAGILE | Glass Laboratory Jars",
        "writer"
      "inferences": 1,
      "target": "visited",
      "result": "HANDLE GENTLY | Glass Laboratory Jars",
        "writer"
      "inferences": 1,
      "target": "visited",
```

The command reads as: replay the `python` profile in `prompt` scope, and `--compare` adds the baseline arm. The `grep` keeps the lines that matter. Run the command without it to see the whole JSON report.

| Line | Meaning |
| --- | --- |
| `"scope": "prompt"` | Only the writer ran |
| `"budget": 2` | The planner allowed two model calls: one for each arm |
| First `result` | The baseline arm: **FRAGILE \| Glass Laboratory Jars** |
| Second `result` | The candidate arm: **HANDLE GENTLY \| Glass Laboratory Jars** |
| `"writer"` | The arm's trace: the calls it made. Here, the writer only. |
| `"inferences": 1` | The arm made one model call |
| `"target": "visited"` | The arm reached the edited call |

`chain.py` was not edited. The launcher ran each arm in a fresh process and passed `HANDLE GENTLY` as the `instruction` argument of `write`.

### Replay the whole chain

```sh
.venv-python/bin/python scripts/replay.py python workflow --compare | grep -E '"(scope|budget|result|inferences)"|"(root|extract|writer)"'
```

```text
  "scope": "workflow",
  "budget": 4,
      "result": "FRAGILE | Glass Laboratory Jars",
        "root",
        "extract",
        "writer"
      "inferences": 2,
      "result": "HANDLE GENTLY | Glass Laboratory Jars",
        "root",
        "extract",
        "writer"
      "inferences": 2,
```

What this shows: each arm started at `run`, which the trace calls `root`, then ran `extract`, then the writer. `root` is the chain function, not a model call, so each arm counts two inferences. Two arms of two calls use the whole budget of four.

Each report also carries digests. A digest is a fingerprint of a value. Compare the writer's request across the two scopes.

```sh
.venv-python/bin/python scripts/replay.py python prompt --compare | grep writer_request_sha256
.venv-python/bin/python scripts/replay.py python workflow --compare | grep writer_request_sha256
```

```text
      "writer_request_sha256": "e190e10eaf3293e7d5ad9b39ffe716fc289348e7c59e4c3102a0ed312701ba99",
      "writer_request_sha256": "3e1841c1f0b4832248100d57b44be9a32184c2e86e3d442360ff00c458c35092",
      "writer_request_sha256": "e190e10eaf3293e7d5ad9b39ffe716fc289348e7c59e4c3102a0ed312701ba99",
      "writer_request_sha256": "3e1841c1f0b4832248100d57b44be9a32184c2e86e3d442360ff00c458c35092",
```

Lines 1 and 3 are the baseline arms. Lines 2 and 4 are the candidate arms. Each pair is equal, so the writer received the same request whether it ran alone or inside the chain.

### Save the handoff and replay from it

The text that `extract` passes to the writer is the handoff. The launcher can save it during a workflow run. A later prompt-scope replay then starts from that saved input.

```sh
rm -f handoff.json run.json
.venv-python/bin/python scripts/replay.py python workflow --save handoff.json > run.json
grep -E '"(format|entry|text|instruction)"' handoff.json
```

```text
  "format": "writer-input-v1",
  "entry": "  glass laboratory jars  ",
    "text": "Glass Laboratory Jars",
    "instruction": "FRAGILE"
```

`handoff.json` is the saved input. It holds the entry of the chain and the request the writer would receive with the shipped instruction. The report in `run.json` holds a receipt: the digest of the saved file. Replay from the saved input by passing both.

```sh
receipt=$(.venv-python/bin/python -c 'import json; print(json.load(open("run.json"))["saved_sha256"])')
.venv-python/bin/python scripts/replay.py python prompt --saved handoff.json --sha256 "$receipt" --compare | grep '"result"'
```

```text
      "result": "FRAGILE | Glass Laboratory Jars",
      "result": "HANDLE GENTLY | Glass Laboratory Jars",
```

Now change the saved file and try again.

```sh
.venv-python/bin/python -c 'import pathlib; p = pathlib.Path("handoff.json"); p.write_text(p.read_text().replace("Jars", "Jugs"))'
.venv-python/bin/python scripts/replay.py python prompt --saved handoff.json --sha256 "$receipt" --compare
rm -f handoff.json run.json
```

```text
Experiment refused. Check the pinned script, dependencies, planner, inputs and budget.
```

The file no longer matches its receipt, so the launcher refuses before any model call. The last line of the block deletes both files.

## Try one edit

Try your own wording on the registered chain. `--edit` replaces the draft and `--input` replaces the writer's text.

```sh
.venv-python/bin/python scripts/replay.py python prompt --input 'Ceramic Cups' --edit 'KEEP UPRIGHT' | grep '"result"'
```

```text
      "result": "KEEP UPRIGHT | Ceramic Cups",
```

There is one result because `--compare` was left off. The report has only the candidate arm.

This ran in prompt scope: the writer alone, with your input in place of the handoff.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `Experiment refused.` on every `scripts/replay.py` command | `CONTEXTPLAY_PLANNER_EXECUTABLE` is not set in this terminal | Run the `export` line in [Before you begin](#before-you-begin) again |
| `Experiment refused.` after `--input` | The input does not match the pattern in `replay.yaml`, for example it contains digits | Use letters and single spaces |
| `Experiment refused.` with `--saved` | The saved file no longer matches its receipt | Save a new handoff and use its new receipt |
| `Experiment refused.` with `--save` | The file named after `--save` already exists | Delete it or choose a new name |
| `ContextPlay python · complete · no matching entries` | The script has no function named in the YAML file | Add your function names to a copy of `observe.yaml` |

`Experiment refused.` is one message for many causes. The launcher does not say which check failed. More cases are in [Troubleshooting](troubleshooting.md).

## What you learned

- The launcher `scripts/observe.py` observes a script from outside. It records a kind and a count for each function you name in a YAML file.
- The launcher `scripts/replay.py` replays a registered two-call chain after the planner approves the budget.
- A reviewed `replay.yaml` registers one app: its exact bytes, its approved inputs, the call you may edit and the budget.
- A saved handoff replays only with its receipt. A changed file is refused before any model call.

**Limit.** Every model here is a stand-in function, so these comparisons prove that an edit reached a call and changed its request. They say nothing about the quality of a real model's answer. The launcher replays one shape of app only, a registered chain of two synchronous functions. It separates arms into processes. It is not an operating system sandbox, so run it on reviewed, offline scripts.

## Next

- Previous: [Two agents with tools](example-python-multi-agent.md)
- Back to the start: [Plain Python, end to end](example-python.md)
- [Create a workspace and replay from the command line](cli-workspace.md)
- [Tour the Studio click by click](studio.md)

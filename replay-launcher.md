# Replay a reviewed app with the launcher

**Do** · Intermediate · 15 minutes · Python 3.12 or later, Git, Rust 1.89 or later · set-up needs network, replays are offline

A colleague read a small app line by line and approved it for replay. You want to try another instruction on it. How do you do that without touching its code, and what stops you from running something nobody approved?

You use the launcher: one command, no Python to write. It reads a profile, a small file from the person who reviewed the app. The profile says which script may run, which instruction may change, which inputs are allowed and how many model calls you may make. The launcher refuses everything else.

The launcher lives in the ContextPlay examples repository, so this page starts with a clone of it. The apps there use offline stand-ins for the model.

**Limit.** The launcher cannot replay an app that calls Claude or OpenAI, because it gives the script no network and no key. It also accepts one shape only: two text steps, one after the other. For any other app, [use ContextPlay in your own code](your-own-app.md).

## 1. Set up

```sh
git clone https://github.com/contextplay-ai/contextplay-examples.git
cd contextplay-examples
python3 -m venv .venv
.venv/bin/python -m pip install contextplay==0.1.0
cargo install --locked contextplay-plan --version 0.1.0 --root "$HOME/.contextplay-plan"
export CONTEXTPLAY_PLANNER_EXECUTABLE="$HOME/.contextplay-plan/bin/contextplay-plan"
```

`cargo` comes with [Rust](https://www.rust-lang.org/tools/install). It builds the planner, a small program that has to approve every replay before anything runs. The build can take a few minutes. A warning about your `PATH` at the end is fine, because the `export` line names the full path. Run that line again in each new terminal.

## 2. Meet the app

The clone has a reviewed app for plain Python: `python/standalone/chain.py`. It writes a parcel label in two steps. These are its functions:

```python
def extract(entry: str) -> str:
    """Normalize the parcel contents."""
    return entry.strip().title()


def write(text: str, instruction: str = "FRAGILE") -> str:
    """Format a label with its handling instruction."""
    return f"{instruction} | {text}"


def run(entry: str = "  glass laboratory jars  ") -> str:
    """Pass the normalized contents into the label step."""
    return write(extract(entry))
```

`extract` and `write` stand in for two model calls. Run the app once:

```sh
.venv/bin/python python/standalone/chain.py
```

```text
FRAGILE | Glass Laboratory Jars
```

The profile lies beside the app, in `replay.yaml`. Four of its lines matter now:

| Line in the profile | Value | Used for |
| --- | --- | --- |
| `base` | `FRAGILE` | The instruction the app uses today |
| `draft` | `HANDLE GENTLY` | The edit to try |
| `text` | `Glass Laboratory Jars` | The input when you replay the last call alone |
| `entry` | `glass laboratory jars`, with spaces around it | The input when you replay the whole app |

## 3. Replay the last call

```sh
.venv/bin/python scripts/replay.py python prompt --compare
```

`python` is the framework. `prompt` is the scope: run the last call alone, from the approved `text`. With `--compare` it runs twice, first with `base` and then with `draft`. The launcher prints a report:

```text
{
  "format": "two-call-v1",
  "id": "<report id>",
  "binding": "python/writer",
  "scope": "prompt",
  "build": "<digest>",
  "release": "<digest>",
  "draft": "<digest>",
  "budget": 2,
  "arms": {
    "baseline": {
      "result": "FRAGILE | Glass Laboratory Jars",
      "trace": [
        "writer"
      ],
      "inferences": 1,
      "writer_request_sha256": "<digest>",
      "target": "visited",
      "revision": "<digest>"
    },
    "candidate": {
      "result": "HANDLE GENTLY | Glass Laboratory Jars",
      "trace": [
        "writer"
      ],
      "inferences": 1,
      "writer_request_sha256": "<digest>",
      "target": "visited",
      "revision": "<digest>"
    }
  }
}
```

Read it from the inside out:

| Field | What it tells you |
| --- | --- |
| `result` | The answer of this arm. `baseline` used `FRAGILE`, `candidate` used the edit |
| `trace` | The steps that ran. `writer` is the report's name for the last call |
| `inferences` | Model calls in this arm |
| `target` | `visited` means the arm reached the call you edited |
| `budget` | Model calls the planner approved for the whole command |

A `<digest>` is a fingerprint of 64 characters. It changes when the thing behind it changes. [Replay profile reference](profiles-reference.md) explains each one.

**Check** that the two results differ in the instruction and in nothing else.

## 4. Replay the whole app

```sh
.venv/bin/python scripts/replay.py python workflow --compare \
  | grep -E '"(scope|budget|result|inferences)"'
```

```text
  "scope": "workflow",
  "budget": 4,
      "result": "FRAGILE | Glass Laboratory Jars",
      "inferences": 2,
      "result": "HANDLE GENTLY | Glass Laboratory Jars",
      "inferences": 2,
```

`workflow` starts from `entry` and runs both steps in each arm, so it needs four model calls instead of two. The answers match step 3. That tells you the approved `text` is what the first step really hands over.

## 5. Try your own words

```sh
.venv/bin/python scripts/replay.py python prompt --edit "KEEP UPRIGHT" --input "Ceramic Cups" \
  | grep '"result"'
```

```text
      "result": "KEEP UPRIGHT | Ceramic Cups",
```

`--edit` replaces `draft` for this one command. `--input` replaces `text`, or `entry` when the scope is `workflow`. No file changes. Without `--compare`, only the candidate runs.

## 6. See a refusal

The profile allows letters and spaces as contents. Try a digit:

```sh
.venv/bin/python scripts/replay.py python prompt --input "Jars 2"
```

```text
Experiment refused. Check the pinned script, dependencies, planner, inputs and budget.
```

No step ran. You get the same line when somebody changed the script after the review, when a pinned package has another version, or when a command needs more model calls than the profile allows.

## 7. Save an input for later

So far the last call started from the `text` in the profile. It can also start from what the first step produced in a run of yours. Save that input, then replay from the file:

```sh
.venv/bin/python scripts/replay.py python workflow --save handoff.json > run.json
RECEIPT=$(grep saved_sha256 run.json | cut -d '"' -f 4)
.venv/bin/python scripts/replay.py python prompt --saved handoff.json --sha256 "$RECEIPT" \
  | grep '"result"'
```

```text
      "result": "HANDLE GENTLY | Glass Laboratory Jars",
```

`--save` writes a new file, and the report contains its receipt. The receipt is the file's digest. If the file changes, it no longer fits the receipt and the launcher refuses it. This profile lets a saved input live for one hour. The launcher never replaces a file, so delete `handoff.json` before you run this step again.

## The same commands for other frameworks

Each framework has its own reviewed app and its own environment. This is LangGraph:

```sh
python3 -m venv .venv-langgraph
.venv-langgraph/bin/python -m pip install contextplay==0.1.0 \
  -r langgraph/standalone/requirements.txt
.venv-langgraph/bin/python scripts/replay.py langgraph workflow --compare \
  | grep '"result"'
```

```text
      "result": "Open the survey gate at 06:40.",
      "result": "Close the survey gate at 06:40.",
```

For another framework, put its name in place of `langgraph` in all these lines: `langchain`, `deepagents`, `adk` or `crewai`. LangChain and Deep Agents print the same two lines. Google ADK and CrewAI print these:

```text
      "result": "Dispatch note: Reserve two Gasket kit GX-42 units.",
      "result": "Priority dispatch: Reserve two Gasket kit GX-42 units.",
```

CrewAI needs Python 3.12 or 3.13.

## If it does not match

- **`Experiment refused` on every command**: the planner variable is not set in this terminal. Run the `export` line again. If that does not help, check that `.venv/bin/python --version` prints 3.12 or later.
- **`Experiment refused` for one framework only**: the environment and the framework name do not belong together. `langgraph` needs `.venv-langgraph`.
- **`Experiment refused` in step 7 only**: `handoff.json` exists already, or it is more than an hour old. Delete it and run the step again.
- **Any other refusal**: a small helper prints the reason. [Write a replay profile](profiles.md#6-change-the-script-and-see-it-refused) has it.
- **`cargo: command not found`**: install Rust, then open a new terminal.

**Limit.** The stand-in models show that an edit reaches the right call. They do not show how a live model would answer. The launcher blocks network connections and new processes. A script can still read and change your files, so use it only for scripts that somebody has read.

## Next

- [Write a replay profile](profiles.md) for a script of your own.
- [Replay profile reference](profiles-reference.md) lists every field, option and refusal.
- [Examples](examples-index.md) on Claude and OpenAI.

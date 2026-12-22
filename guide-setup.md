# Guided path 1: Set up once

**Beginner** · Step 1 of 5 · 10 minutes · installs use the network once

[Start here](start-here.md) · **Set up** · [LangGraph](guide-langgraph.md) · [Deep Agents](guide-deepagents.md) · [CLI and Studio](guide-studio.md) · [Real models](guide-real-models.md)

This page installs everything the guided path needs. You do it once. Every later command runs on your machine with synthetic data: no account, no server and no model key. Only the installs on this page use the network.

## What you are installing

| Piece | What it is for | Where it comes from |
| --- | --- | --- |
| Examples | Small LangGraph and Deep Agents apps to practise on | `contextplay-examples` on GitHub |
| Python SDK | Observation hooks and the `Experiment` class | `contextplay==0.1.0` on PyPI |
| Planner | A small program that approves each replay before it runs | `contextplay-plan` 0.1.0 on crates.io |

You do not need a checkout of the ContextPlay core repository for anything on this path.

## 1. Check your tools

You need Git, [uv](https://docs.astral.sh/uv/), and Rust with Cargo (1.89 or newer). uv downloads Python 3.13 for you if it is missing. Rust is only used to install the planner, which Levels 3 to 6 of each framework page need. The other levels run without it.

```sh
git --version
uv --version
cargo --version
```

Each command prints a version. If one is missing, install it first: [uv](https://docs.astral.sh/uv/getting-started/installation/), [Rust](https://www.rust-lang.org/tools/install).

## 2. Get the examples

```sh
git clone https://github.com/contextplay-ai/contextplay-examples.git
cd contextplay-examples
```

**Every command in the guided path runs from this `contextplay-examples` directory.**

## 3. Create the environment for your framework

Each framework gets its own environment so their packages never conflict. Create the one you plan to follow. You can create the other later.

### LangGraph

```sh
uv venv --python 3.13 .venv-langgraph
uv pip install --python .venv-langgraph/bin/python -r langgraph/standalone/requirements.txt contextplay==0.1.0
```

### Deep Agents

```sh
uv venv --python 3.13 .venv-deepagents
uv pip install --python .venv-deepagents/bin/python -r deepagents/standalone/requirements.txt contextplay==0.1.0
```

Keep the pinned versions in the requirements files. The examples check them before they run.

## 4. Install the planner

Replay asks the planner for permission before any model call runs. Install it once, into your home directory. Cargo compiles it from source, so the first install can take a few minutes.

```sh
cargo install --locked contextplay-plan --version 0.1.0 --root "$HOME/.contextplay-plan"
```

Then tell ContextPlay where it is.

```sh
export CONTEXTPLAY_PLANNER_EXECUTABLE="$HOME/.contextplay-plan/bin/contextplay-plan"
```

**The `export` line lasts only for the current terminal.** Run it again whenever you open a new one. Forgetting it is the most common cause of `Experiment refused.` later.

## 5. Check the setup

Use the interpreter for the environment you created.

```sh
.venv-langgraph/bin/python -c 'from importlib.metadata import version; print("sdk", version("contextplay"))'
test -x "$CONTEXTPLAY_PLANNER_EXECUTABLE" && echo "planner ready"
```

```text
sdk 0.1.0
planner ready
```

![Terminal showing this output for 5. Check the setup](screenshots/setup-01.png)

For Deep Agents, replace `.venv-langgraph` with `.venv-deepagents` in the first command.

## If something went wrong

| Symptom | Fix |
| --- | --- |
| `uv: command not found` or `cargo: command not found` | Install the tool from step 1, then open a new terminal. |
| `sdk` line fails with `PackageNotFoundError` | You used `python3` or another environment. Use the `.venv-.../bin/python` path exactly as written. |
| No `planner ready` line | Run the `export` line from step 4 again in this terminal. |
| The install cannot reach PyPI or crates.io | The installs need the network once. Everything after this page is offline. |

## Next

**[Guided path 2: LangGraph from first run to your own graph →](guide-langgraph.md)**

Using Deep Agents instead? Go straight to [Guided path 3: Deep Agents](guide-deepagents.md). It stands on its own.

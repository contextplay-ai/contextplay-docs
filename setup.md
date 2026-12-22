# Set up once

**Do** · Beginner · 10 minutes · Git, uv, Rust · installs use the network once

This is the one-time setup the [Do](do.md) pages share. New to ContextPlay? You do not need it yet: [Learn](https://github.com/contextplay-ai/contextplay-tutorials/blob/main/start/README.md) starts with nothing installed, and its first replay needs only Git and Python.

You are about to run small AI apps on your own machine and change what their model calls receive. This page installs the pieces every other page uses. What do you need, and how do you know it worked?

## What you will do

- Check three tools: Git, uv and Cargo.
- Download the examples.
- Create one Python environment.
- Install the planner and see **planner ready**.

Everything after this page runs offline with synthetic data: no account, no server, no model key.

## What you are installing

| Piece | What it is for | Where it comes from |
| --- | --- | --- |
| Examples | Small apps to practise on, one set per framework | `contextplay-examples` on GitHub |
| Python SDK | The hooks that observe an app and the `Experiment` class that compares an edit | `contextplay==0.1.0` on PyPI |
| Planner | A small program that checks each replay before any model call runs | `contextplay-plan` 0.1.0 on crates.io |

Two more pieces are optional. Install them when a page asks for them.

| Piece | Used by | Install |
| --- | --- | --- |
| CLI and Studio | [Your first CLI workspace](cli-workspace.md), [Studio tour](studio.md) | `cargo install --locked contextplay --version 0.1.0` |
| Node.js SDK | [Node.js example](example-node.md) | `npm install contextplay@0.1.0` |

## 1. Check your tools

You need Git, [uv](https://docs.astral.sh/uv/) and Rust with Cargo, version 1.89 or newer. uv is a Python package manager. It downloads Python 3.13 for you if it is missing. Cargo is the Rust build tool. You only use it to install the planner.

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

Stay in this `contextplay-examples` directory. The example pages run every command from here.

## 3. Create an environment

Each framework gets its own environment, so their packages never conflict. An environment is a folder that holds one set of Python packages. Start with LangGraph. Each example page tells you how to create its own environment in the same way.

```sh
uv venv --python 3.13 .venv-langgraph
uv pip install --python .venv-langgraph/bin/python -r langgraph/standalone/requirements.txt contextplay==0.1.0
```

The first line creates the folder `.venv-langgraph`. The second installs LangGraph at the version the examples expect, and the ContextPlay SDK. Keep the pinned versions. The examples check them before they run.

## 4. Install the planner

Before a replay runs, ContextPlay asks the planner whether the request is allowed. The planner is a separate program, so you install it once into your home directory. Cargo compiles it from source, so the first install can take a few minutes.

```sh
cargo install --locked contextplay-plan --version 0.1.0 --root "$HOME/.contextplay-plan"
```

Then tell ContextPlay where it is.

```sh
export CONTEXTPLAY_PLANNER_EXECUTABLE="$HOME/.contextplay-plan/bin/contextplay-plan"
```

**Limit.** The `export` line lasts only for the current terminal. Run it again whenever you open a new one. Forgetting it is the most common cause of `Experiment refused.` later.

## 5. Check the setup

```sh
.venv-langgraph/bin/python -c 'from importlib.metadata import version; print("sdk", version("contextplay"))'
test -x "$CONTEXTPLAY_PLANNER_EXECUTABLE" && echo "planner ready"
```

```text
sdk 0.1.0
planner ready
```

The first line proves the SDK is installed in the environment. The second proves the planner file exists and can run.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `uv: command not found` or `cargo: command not found` | The tool is not installed, or the terminal is old | Install it from step 1, then open a new terminal |
| The `sdk` line fails with `PackageNotFoundError` | You used `python3` or another environment | Use the `.venv-langgraph/bin/python` path exactly as written |
| No `planner ready` line | The variable is not set in this terminal | Run the `export` line from step 4 again |
| An install cannot reach PyPI or crates.io | The installs need the network once | Connect, install, then work offline |

## What you learned

- The examples, the SDK and the planner are three separate installs.
- Each framework has its own environment, named `.venv-<framework>`.
- The planner variable must be set in every new terminal.

## Next

- [Do](do.md)
- [All pages](README.md)

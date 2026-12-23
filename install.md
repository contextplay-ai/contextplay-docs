# Install ContextPlay 0.1.0

**Look up** · Reference · packages, install commands and checks

Which package do you need? Pick a row, then run the lines in its section.

| You want to | Package | Where it is published |
| --- | --- | --- |
| Compare prompts in a Python app | [Python SDK](#python-sdk) | [PyPI](https://pypi.org/project/contextplay/0.1.0/) |
| Compare prompts in a Node.js app | [Node.js SDK](#nodejs-sdk) | [npm](https://www.npmjs.com/package/contextplay) |
| Work in a terminal or in the browser | [Command line and Studio](#command-line-and-studio) | [crates.io](https://crates.io/crates/contextplay) |
| Build the planner into a Rust program | [Rust planner](#rust-planner) | [crates.io](https://crates.io/crates/contextplay-plan) |

Both SDKs can compare local functions without a running server or a model key.

## Python SDK

You need Python 3.11 or later. Run this in your project folder:

```sh
python3 -m venv .venv
.venv/bin/python -m pip install contextplay==0.1.0
.venv/bin/python -c 'from importlib.metadata import version; print(version("contextplay"))'
```

```text
0.1.0
```

Next, [use ContextPlay in your own app](your-own-app.md). [Install only the Python integration you use](python-install.md) lists the optional add-ons for LangGraph, LangChain, Deep Agents, Google ADK and CrewAI.

## Node.js SDK

You need Node.js 20 or later. Run this in your project folder:

```sh
npm install contextplay@0.1.0
node --input-type=module -e 'import { Experiment } from "contextplay"; console.log(Experiment.name)'
```

```text
Experiment
```

[Node.js examples](example-node.md) builds small apps with it. To work on the SDK itself, [install it from source](https://github.com/contextplay-ai/contextplay/blob/main/sdk/typescript/README.md#install-from-source).

## Command line and Studio

One Cargo package holds the `contextplay` command and Studio, its browser view. You need Linux or macOS, a C toolchain, [Rust](https://www.rust-lang.org/tools/install) 1.89 or later with Cargo, and Python 3.11 or later.

```sh
cargo install --locked contextplay --version 0.1.0
contextplay --version
```

```text
contextplay 0.1.0
```

[Create a workspace](cli-workspace.md) is your first step in the terminal.

### Start the installed Studio

Studio shows a workspace in your browser. [Tour Studio](studio.md) creates a workspace, starts Studio and opens the right page.

**Limit.** Keep this version on trusted synthetic workloads. Customer data, untrusted code and paid team releases need separate qualification.

## Rust planner

The planner is a library for programs that plan replays themselves. The `contextplay` command already contains it. Run this in your Rust project:

```sh
cargo add contextplay-plan@=0.1.0
```

[Rust replay decisions](planner.md) explains what it decides. The optional [native packages](native-packages.md) bring it to Python and Node.js, with their own steps for each platform.

## Run the current workbench from source

The Cargo package holds the Studio of release 0.1.0. The [Research walkthrough](platform-workbench.md) and the [Slides walkthrough](workbench.md) describe the current source. To follow them, run the server from a clone. You need Git, [uv](https://docs.astral.sh/uv/getting-started/installation/) and Rust.

```sh
git clone --recurse-submodules https://github.com/contextplay-ai/contextplay.git
cd contextplay
uv sync --locked
cargo run --locked -- serve
```

Open `http://127.0.0.1:8417/` for the workbench, or `http://127.0.0.1:8417/slides.html` for Slides Studio.

## If a check does not match

An error or another version usually means that a different virtual environment, project folder or package registry is active. Run the lines of the section again, in the same folder and terminal.

## Next

- [Examples](examples-index.md) builds a small app in your framework, step by step.
- [Create a workspace and replay from the command line](cli-workspace.md)
- [Private offline pilot deployment](deployment.md) before you start a shared pilot. [Continuous integration and release packages](ci.md) covers release checks.

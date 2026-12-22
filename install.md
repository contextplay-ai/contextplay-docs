# Install ContextPlay 0.1.0

**Look up** · Reference · [All shelves](README.md)

Choose the package for your application. The SDKs can compare local functions without a running server or a model key.

| Package | Install | Getting started |
| --- | --- | --- |
| [Python SDK](https://pypi.org/project/contextplay/0.1.0/) | `python -m pip install contextplay==0.1.0` | [Run a prompt comparison](https://github.com/contextplay-ai/contextplay/blob/main/sdk/python/README.md) |
| [Node.js SDK](https://www.npmjs.com/package/contextplay) | `npm install contextplay@0.1.0` | [Try both scopes](https://github.com/contextplay-ai/contextplay/blob/main/sdk/typescript/README.md) |
| [Rust planner](https://crates.io/crates/contextplay-plan) | `cargo add contextplay-plan@=0.1.0` | [Planner and renderer](https://github.com/contextplay-ai/contextplay/tree/main/crates/contextplay-plan) |
| [Studio and CLI](https://crates.io/crates/contextplay) | `cargo install --locked contextplay --version 0.1.0` | Create a local workspace below. |

The CLI and Studio use the same Cargo package. Add the planner crate to a Rust project when embedding the planner directly. See the [SDK source installation](https://github.com/contextplay-ai/contextplay/blob/main/sdk/typescript/README.md#install-from-source) for work on the Node.js SDK.

### Start the installed studio

Use Linux or macOS with a C toolchain, Rust 1.89+ and Python 3.11+. After installing the CLI, create a fresh directory. Run `init` before creating the virtual environment. It only writes into an empty directory.

```sh
unset CONTEXTPLAY_URL CONTEXTPLAY_CONFIG CONTEXTPLAY_TOKEN
mkdir contextplay-demo && cd contextplay-demo
contextplay init
python3 -m venv .venv
.venv/bin/python -m pip install 'contextplay[worker]==0.1.0'
contextplay replay
contextplay replay --mode workflow --compare
contextplay serve
```

The isolated trace contains `title`. The workflow trace contains `outline`, `title` and `layout`. Open [localhost:8417](http://127.0.0.1:8417) to inspect the runs. Keep this version on trusted synthetic workloads. Customer data, untrusted code and paid team releases need separate qualification.

## Run the current workbench from source

The Cargo command above installs the Studio bundled with release 0.1.0. To follow the current workbench guides before the next Studio release, clone the source and run the server from the checkout. The Python and Node.js SDKs can still be installed independently at 0.1.0.

```sh
git clone --recurse-submodules https://github.com/contextplay-ai/contextplay.git
cd contextplay
uv sync --locked
cargo run --locked -- serve
```

Open the [ContextPlay workbench](http://127.0.0.1:8417/) or go directly to [Slides Studio](http://127.0.0.1:8417/slides.html). See the [Research walkthrough](platform-workbench.md) and the [Slides walkthrough](workbench.md).

## Check your installation

Run the check for your installed package. A missing version can indicate that a different virtual environment or registry is active.

```sh
python -c 'from importlib.metadata import version; print(version("contextplay"))'
node --input-type=module -e 'import { Experiment } from "contextplay"; console.log(Experiment.name)'
contextplay --version
```

The Python version is `0.1.0`, Node prints `Experiment`, and the CLI reports `contextplay 0.1.0`. The built-in worker needs the [worker extra](python-install.md). The Rust planner is a separate library for applications that embed planning. The optional [native bindings](native-packages.md) have platform-specific installation steps.

## Next steps

- Copy one [framework workflow](https://github.com/contextplay-ai/contextplay-examples) and run it directly with its dependencies.
- Follow the [prompt comparison](https://github.com/contextplay-ai/contextplay/blob/main/sdk/python/README.md) to change one field and check both arms.
- Read the [deployment guide](deployment.md) before starting a shared pilot. Review [release verification](ci.md) separately from package installation.

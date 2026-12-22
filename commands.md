# Command reference

**Look up** · Reference · command flags and report fields

Which flag sets the edit, and what does an `attempted` entry prove? This page lists the observer and replay commands for the six standalone chains, with their flags and report fields. The chains use synthetic data and run offline, with no server and no model key.

These commands run from a clone of the core repository, in the `contextplay` directory. The guided pages run the same scripts from the examples repository: [Observe an app](observe.md) and [Replay one call with an edit](replay-one-call.md).

## Commands

### `observe.py --out FILE PROFILE SCRIPT`

Observe one foreground execution. The optional JSON report records a run ID, script status, entry counts and a bounded metadata batch. Method entries have status `attempted`. They do not prove completion, cost or tool success.

### `observe.py --config FILE …`

Use a local profile mapping installed Python method names to observation kinds. The observer does not inspect function arguments, model responses or child processes.

### `replay.py TRACK prompt|workflow`

Select one of the six standalone chains and the execution scope. Use `--edit` to change the writer instruction and `--compare` to include the baseline.

## Run and observe a standalone chain

Clone [ContextPlay](https://github.com/contextplay-ai/contextplay) with `git clone --recurse-submodules https://github.com/contextplay-ai/contextplay.git` and run these commands from the `contextplay` directory with CPython 3.13 and uv. The first install may download packages. The example runs offline.

```sh
uv venv --python 3.13 .venv-demo
uv pip install --python .venv-demo/bin/python . langgraph==1.3.3 langchain-core==1.9.5
```

Run the original script.

```sh
.venv-demo/bin/python examples/langgraph/standalone/chain.py
```

The chain returns `Open the survey gate at 06:40.`

Observe the same script.

```sh
.venv-demo/bin/python scripts/observe.py --out chain.json langgraph examples/langgraph/standalone/chain.py
```

The answer stays the same. The observer adds one graph entry and two model entries. Choose a fresh report filename on each run.

## The six standalone chains

Each chain is one independent file. Each block installs the dependencies, runs the chain and observes it.

### LangGraph

A StateGraph passes the tide time to the writer node through graph state.

```sh
uv pip install --python .venv-demo/bin/python . langgraph==1.3.3 langchain-core==1.9.5
.venv-demo/bin/python examples/langgraph/standalone/chain.py
.venv-demo/bin/python scripts/observe.py langgraph examples/langgraph/standalone/chain.py
```

Output: `Open the survey gate at 06:40.`

1 graph entry · 2 model entries · no tool calls.

### Python

Two standard-library functions normalize the parcel contents and then format a shipping label.

```sh
uv pip install --python .venv-demo/bin/python .
.venv-demo/bin/python examples/python/standalone/chain.py
.venv-demo/bin/python scripts/observe.py --config examples/python/standalone/observe.yaml python examples/python/standalone/chain.py
```

Output: `FRAGILE | Glass Laboratory Jars`

2 model entries · no tool calls.

### LangChain

A runnable sequence passes the extracted tide time to the writer.

```sh
uv pip install --python .venv-demo/bin/python . langchain==1.7.0 langchain-core==1.9.5
.venv-demo/bin/python examples/langchain/standalone/chain.py
.venv-demo/bin/python scripts/observe.py langchain examples/langchain/standalone/chain.py
```

Output: `Open the survey gate at 06:40.`

2 model entries · no tool calls.

### Deep Agents

One native agent extracts the tide time. Another agent writes the gate instruction.

```sh
uv pip install --python .venv-demo/bin/python . deepagents==0.7.53 langchain==1.7.0 langgraph==1.3.3 langchain-core==1.9.5
.venv-demo/bin/python examples/deepagents/standalone/chain.py
.venv-demo/bin/python scripts/observe.py deepagents examples/deepagents/standalone/chain.py
```

Output: `Open the survey gate at 06:40.`

2 graph entries · 2 model entries · no tool calls.

### Google ADK

A sequential agent carries the reservation from the extractor to the writer through ADK session state.

```sh
uv pip install --python .venv-demo/bin/python . google-adk==2.16.1
.venv-demo/bin/python examples/adk/standalone/chain.py
.venv-demo/bin/python scripts/observe.py adk examples/adk/standalone/chain.py
```

Output: `Dispatch note: Reserve two Gasket kit GX-42 units.`

3 agent entries · 2 model entries · no tool calls.

### CrewAI

A sequential crew passes the extraction task's result to the writer through task context. Use a separate environment if package requirements conflict.

```sh
uv pip install --python .venv-demo/bin/python . crewai==1.15.52
.venv-demo/bin/python examples/crewai/standalone/chain.py
.venv-demo/bin/python scripts/observe.py crewai examples/crewai/standalone/chain.py
```

Output: `Dispatch note: Reserve two Gasket kit GX-42 units.`

1 graph entry · 2 agent entries · 2 task entries · 2 model entries · no tool calls.

## Observe your own workflow

Keep your interpreter, working directory, file and arguments. Add the observer, its profile and a fresh report path.

```sh
# Your original command
python app.py --region west

# Your next run with observation enabled
python /path/to/contextplay/scripts/observe.py --out run.json langchain app.py --region west
```

The launcher executes trusted code once with its normal permissions and effects. Use your application's test mode for paid calls or side effects. A profile maps selected Python function entries, and an installed version mismatch stops the script before execution.

For a plain Python app, use `--config` with your own profile to map functions. The standalone chain uses `examples/python/standalone/observe.yaml`.

## Run a replay locally

The optional replay command uses a registered standalone chain and a deterministic local model.

```sh
uv sync --locked
uv pip install --python .venv/bin/python langgraph==1.3.3 langchain-core==1.9.5
cargo build --locked -p contextplay-plan

.venv/bin/python scripts/replay.py langgraph prompt
.venv/bin/python scripts/replay.py langgraph workflow
.venv/bin/python scripts/replay.py langgraph workflow --edit 'Close the survey gate' --compare
```

| Scope | What runs |
| --- | --- |
| Prompt scope | Calls only the selected writer with a supplied target input. A tide reading is already available to the writer. |
| Workflow scope | Runs from the tide board entry, then passes the derived time to the writer. The edit follows the selected writer call. |

`--edit` sets the writer's instruction. Without it, the chain uses its configured draft. `--compare` asks for both the original and edited arms. Observation reports do not supply replayable prompts or inputs.

The same edit in each scope, for the LangGraph chain. In prompt scope the tide board step is skipped. In workflow scope it runs from the tide board entry.

| Scope | Command | Target input | Result | What ran |
| --- | --- | --- | --- | --- |
| Prompt | `.venv/bin/python scripts/replay.py langgraph prompt --edit 'Close the survey gate'` | `06:40` | `Close the survey gate at 06:40.` | 1 model call · uses the supplied tide time |
| Workflow | `.venv/bin/python scripts/replay.py langgraph workflow --edit 'Close the survey gate'` | `06:40` | `Close the survey gate at 06:40.` | 2 model calls · derives the tide time |
| Prompt | `.venv/bin/python scripts/replay.py langgraph prompt --edit 'Open the survey gate'` | `06:40` | `Open the survey gate at 06:40.` | 1 model call · uses the supplied tide time |
| Workflow | `.venv/bin/python scripts/replay.py langgraph workflow --edit 'Open the survey gate'` | `06:40` | `Open the survey gate at 06:40.` | 2 model calls · derives the tide time |

## Review and release

In the registered Workflow Workbench, edit a selected call or test changes across multiple context paths. Compare the candidate with the baseline in the scope you need.

Save the context version you want to keep, gather evaluation evidence and review the candidate under your release policy. When an eligible version is approved, move it to the release channel your application resolves.

[Review a candidate in the workbench](platform-workbench.md#review-and-release) · [Team release governance](governance.md)

## Operations

Keep local examples, live application effects and team recovery as separate operational paths.

### Local reports and privacy

No collector is contacted by default. The observer report contains metadata and the application's own logs remain separate. Keep a report only where your project permits it.

### Troubleshoot a missing observer entry

Check your CPython version, package pins and function mappings. A native extension, child process or different call path can fall outside the selected profile. Check the report's dropped count before comparing entries.

### Team pilot and recovery

Use [`docs/deployment.md`](https://github.com/contextplay-ai/contextplay/blob/6a8aa809229f64531c3f832197d6ed4e62192f41/docs/deployment.md) and [`docs/operations.md`](https://github.com/contextplay-ai/contextplay/blob/6a8aa809229f64531c3f832197d6ed4e62192f41/docs/operations.md) for the authenticated offline pilot. Team deployment and recovery are independent of the example launcher. Restore into a fresh environment, and verify against the independently retained deletion checkpoint before resuming access.

## Next

- [Install ContextPlay 0.1.0](install.md)
- [Troubleshooting](troubleshooting.md)
- [Glossary](glossary.md)

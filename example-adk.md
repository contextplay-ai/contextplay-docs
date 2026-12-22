# Google ADK: five examples from one prompt to a team with tools

**Do** · Beginner to intermediate · 90 minutes for all six pages · Python 3.13 through uv · offline

A repair shop orders spare parts with small Google ADK apps. The first one turns a request into `Order note: Gasket kit GX-42 is needed Friday.` The buyer now wants the note to start with `Urgent order`. How do you see what each agent, model call and tool did, and try new wording on one call, without rewriting the app?

**Change the context. Keep the code.**

Google ADK (Agent Development Kit) is Google's Python framework for building agents that call models and tools. These pages teach it from zero through five apps of growing size, one app per page. Each app gets the same treatment: read the code, run it, observe it, add the ContextPlay hook, then compare one edit.

Every page is synthetic and offline. A stand-in model answers, so you need no server and no model key.

## What you will do

- Run a one-call ADK app and see **Order note: Gasket kit GX-42 is needed Friday.**
- Observe it without editing it and see **agent=1, model=1**.
- Add the ADK hook, `Callbacks`, and read the events **model attempted writer**, **model unknown writer** and **agent unknown writer**.
- Compare an edit and see the candidate answer **Urgent order: Gasket kit GX-42 is needed Friday.**
- Do the same for retrieval, one tool, two tools and a two-agent team, ending with **Approved order: 7 GX-42 kits are in stock. One GX-42 kit costs 18.50. The parts budget has 400.00 left.**
- Learn what a workflow comparison does with tools: **tool runs 6** for three tools and two arms.

## Before you begin

Do this once. Every Google ADK page uses it.

Finish [Set up](setup.md) first. You need `git`, `uv` and Python 3.13, and you work in the root of your `contextplay-examples` clone.

Create the Google ADK environment. Google ADK gets its own environment so that its pinned packages stay apart from the other frameworks. The requirements file pins `google-adk==2.16.1`. The last line prints the two versions so you can check the install.

```sh
uv venv --python 3.13 .venv-adk
uv pip install --python .venv-adk/bin/python -r adk/standalone/requirements.txt contextplay==0.1.0
.venv-adk/bin/python -c "from importlib.metadata import version; print(version('google-adk'), version('contextplay'))"
```

```text
2.16.1 0.1.0
```

The two `uv` commands print install progress above that line. The package metadata of `google-adk` 2.16.1 and `contextplay` 0.1.0 both declare Python 3.11 or newer. The observation script, which you first run on the [Simple prompt](example-adk-simple-prompt.md#run-it) page, needs CPython 3.12 or newer. These pages were run on Python 3.13.

Point the shell at the planner. The planner is a small program that checks a replay against its budget before anything runs. A budget is the largest number of model calls a comparison may make. Only the [Launcher](example-adk-launcher.md) page needs the planner, and you installed it in [Set up](setup.md). Both words are in the [Glossary](glossary.md#observation-and-the-example-runner).

```sh
export CONTEXTPLAY_PLANNER_EXECUTABLE="$HOME/.contextplay-plan/bin/contextplay-plan"
mkdir -p my-app
ls -d my-app
```

```text
my-app
```

You save your own files in `my-app`, so that they stay apart from the repository's own files.

Three kinds of lines appear in your terminal that these pages leave out of the output blocks. They are expected.

| Line contains | Why it appears |
| --- | --- |
| `Skipping missing token usage metadata` | The offline model reports no token counts, and ADK says so once per model call |
| `DeprecationWarning: SequentialAgent is deprecated` | Google ADK 2.16.1 warns about the agent type used on the [Multi-agent](example-adk-multi-agent.md) and [Launcher](example-adk-launcher.md) pages |
| `agent = SequentialAgent(` | The source line that the warning points to |

## The pages in order

Read them in this order. Each page builds on the one before.

| Page | App | What you see |
| --- | --- | --- |
| 1. [Simple prompt](example-adk-simple-prompt.md) | One agent, one model call | `agent=1, model=1`, then `Urgent order: Gasket kit GX-42 is needed Friday.` |
| 2. [Retrieval](example-adk-rag.md) | An agent that answers from passages found in a manual | A `read complete retrieve` event and `Source: gx-42-torque.` in the candidate |
| 3. [One tool](example-adk-one-tool.md) | A single agent with a single tool | `tool runs 2` after workflow scope |
| 4. [Many tools](example-adk-many-tools.md) | A single agent that chains two tools | `check_stock` and `check_price` events in order |
| 5. [Multi-agent](example-adk-multi-agent.md) | A researcher and a writer with three tools | `tool runs 6` and `Approved order: ...` |
| 6. [Launcher](example-adk-launcher.md) | The repository's two-call chain, replayed with no code added | `writer_request_sha256` equal in both scopes |

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `ModuleNotFoundError: No module named 'google.adk'` | The command used another framework's environment | Start the command with `.venv-adk/bin/python` |
| `ModuleNotFoundError: No module named 'contextplay'` from `scripts/observe.py` | The command used `python3`, not the environment | Start the command with `.venv-adk/bin/python` |
| `Observation setup failed before execution: No package metadata was found for crewai` | The profile name does not match the environment | Use `adk` as the first argument of `scripts/observe.py` |
| `Experiment refused. Check the pinned script, dependencies, planner, inputs and budget.` | `CONTEXTPLAY_PLANNER_EXECUTABLE` is not set in this shell, or `--input` does not fit the scope | Run the `export` line from "Before you begin". In prompt scope, `--input` must look like `Reserve two ... units.` |
| `ValueError: unknown step or field` | The `Edit` names a step or field that is not in `RELEASE` | Use a step and field that exist, such as `Edit("write", "instruction", ...)` |
| `ValueError: wrong selected step` | In prompt scope, the `snapshot` step differs from the edited step | Give the same step name in `snapshot` and in `Edit` |
| `TypeError: workflow must be a synchronous callback` | `workflow` was written as `async def` | Keep `workflow` synchronous and call `asyncio.run(...)` inside it, as the examples do |

More cases are in [Troubleshooting](troubleshooting.md).

## What you learned

Across the six pages you learn this.

- An ADK app is built from agents, a runner, a session and a stream of events. Tools are plain functions, and session state carries a handoff between agents.
- `scripts/observe.py adk` counts agent, model and tool entries in any ADK file without editing it.
- The ADK hook is `Callbacks`. Three model callbacks and two tool callbacks go on each `LlmAgent`, and `observe_events` wraps the runner's event stream.
- Events hold names, kinds and statuses. They hold no prompt text, no tool arguments and no answers.
- `Experiment` compares one edit in prompt scope and workflow scope once your model calls go through `invoke` and the wording lives in `RELEASE`.
- Retrieved passages and tool results are context. In prompt scope they come from the saved input. In workflow scope the retriever and every tool run again in each arm.
- `scripts/replay.py adk` supports both scopes for `adk/standalone/chain.py` and for no other ADK file.

**Limit.** Every model on these pages is a deterministic stand-in. The comparisons prove which request each call received and that only the edited field changed. They say nothing about how a real model would answer. The glossary of terms is in [Glossary](glossary.md).

## Next

- Start with [Simple prompt](example-adk-simple-prompt.md)
- [Examples index](examples-index.md)
- [Create a workspace and replay from the command line](cli-workspace.md)
- [Tour the Studio click by click](studio.md)
- [All pages](README.md)

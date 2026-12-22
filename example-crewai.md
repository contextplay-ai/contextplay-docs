# CrewAI: five examples from one task to a crew with tools

**Do** · Beginner to intermediate · 90 minutes · Python 3.13 through uv · offline

A repair shop orders spare parts with small CrewAI apps. The first one turns a request into `Order note: Gasket kit GX-42 is needed Friday.` The buyer now wants the note to start with `Urgent order`. How do you see what each task, agent, model call and tool did, and try new wording on one call, without rewriting the crew?

Change the context. Keep the code.

Every app on these pages uses synthetic data and a stand-in model. Everything runs offline on your machine, with no server and no model key.

CrewAI is a Python framework in which agents with roles carry out tasks together as a crew. These pages teach it from zero through five apps of growing size, one app per page. Each app gets the same treatment: read the code, run it, observe it, add the ContextPlay hook, then compare one edit. A sixth page replays the repository's own chain with the launcher.

## What you will do

- Run a one-task crew and see **Order note: Gasket kit GX-42 is needed Friday.**
- Observe it without editing it and see **agent=1, graph=1, model=1, task=1**.
- Add the CrewAI hook, a scoped `Listener` around `kickoff`, and read the events from **graph attempted** to **graph complete**.
- Compare an edit and see the candidate answer **Urgent order: Gasket kit GX-42 is needed Friday.**
- Do the same for retrieval, one tool, two tools and a two-agent crew, ending with **Approved order: Shelf count: 7 GX-42 kits. Unit price: 18.50 per GX-42 kit. Budget left: 400.00 this month.**
- Learn what a workflow comparison does with tools: **tool runs 6** for three tools and two arms.

## Before you begin

Finish [Set up](setup.md) first. You need `git`, `uv` and Python 3.13, and you work in the root of your `contextplay-examples` clone. You do this setup once. Every page below assumes it.

Create the CrewAI environment. CrewAI gets its own environment so that its pinned packages stay apart from the other frameworks. The requirements file pins `crewai==1.15.52`. The last line prints the two versions so you can check the install.

```sh
uv venv --python 3.13 .venv-crewai
uv pip install --python .venv-crewai/bin/python -r crewai/standalone/requirements.txt contextplay==0.1.0
.venv-crewai/bin/python -P -c "from importlib.metadata import version; print(version('crewai'), version('contextplay'))"
```

```text
1.15.52 0.1.0
```

The two `uv` commands print install progress above that line. The package metadata of `crewai` 1.15.52 declares Python `<3.14,>=3.10`, and `contextplay` 0.1.0 declares 3.11 or newer. The observation script, `scripts/observe.py`, needs CPython 3.12 or newer. You first run it in [the simple prompt page](example-crewai-simple-prompt.md#run-it). Use Python 3.13, which satisfies all three.

Switch off CrewAI telemetry and tracing for this shell, point the shell at the planner, and make a folder for your own files. The [planner](glossary.md#observation-and-the-example-runner) is a small program that checks a replay against its budget before anything runs. A [budget](glossary.md#observation-and-the-example-runner) is the largest number of model calls a comparison may make. Only [the launcher page](example-crewai-launcher.md) needs the planner, and you installed it in [Set up](setup.md).

```sh
export CREWAI_DISABLE_TELEMETRY=true
export CREWAI_TRACING_ENABLED=false
export OTEL_SDK_DISABLED=true
export CONTEXTPLAY_PLANNER_EXECUTABLE="$HOME/.contextplay-plan/bin/contextplay-plan"
mkdir -p my-app
ls -d my-app
```

```text
my-app
```

You save your own files in `my-app`. Keep them in that folder. The clone has its own folder named `crewai/`, and a script saved beside it would import that folder instead of the installed CrewAI package. For the same reason, the short `python -c` commands on these pages use `-P`, which keeps the current directory off Python's import path.

Some lines appear in your terminal that these pages leave out of the output blocks. They are expected.

| Line starts with | Why it appears |
| --- | --- |
| `Using an approximate input token count` | The offline model reports no token counts, and CrewAI estimates them once per model call |
| `HTTP Request: POST https://fixture.invalid` | [The instrumented lessons](example-crewai-launcher.md#run-the-repositorys-instrumented-lessons) only. The lesson's model answers from a mock transport inside the process. Nothing leaves your machine |
| `OpenAI API usage` and `OpenAI: Successfully validated tool` | [The instrumented lessons](example-crewai-launcher.md#run-the-repositorys-instrumented-lessons) only. Log lines from CrewAI's model adapter in the same lesson files |

## The pages in order

Work through them in this order. Each page builds on the one before it.

| Page | The app | What you see at the end |
| --- | --- | --- |
| 1. [Simple prompt: one agent, one task](example-crewai-simple-prompt.md) | One agent, one task, one model call | The hook's eight events and the candidate **Urgent order: Gasket kit GX-42 is needed Friday.** |
| 2. [Retrieval: answer from passages found in a handbook](example-crewai-rag.md) | A keyword retriever feeds passages into the task | A `read` event for the lookup and the candidate that names its source |
| 3. [Single agent with a single tool](example-crewai-one-tool.md) | One agent asks CrewAI to run one tool | Two model turns, one tool run per arm |
| 4. [Single agent with multiple tools](example-crewai-many-tools.md) | One agent chains two tools | Three model turns and **tool runs 4** across two arms |
| 5. [Multiple agents with multiple tools](example-crewai-multi-agent.md) | A researcher hands findings to a writer | **Approved order: ...** and **tool runs 6** |
| 6. [Replay the repository's chain with the launcher](example-crewai-launcher.md) | `crewai/standalone/chain.py`, replayed with no code changes | Both scopes from `scripts/replay.py` |

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `ModuleNotFoundError: No module named 'crewai'` | The command used another framework's environment | Start the command with `.venv-crewai/bin/python` |
| `ImportError: cannot import name 'Agent' from 'crewai'` with a path that ends in `contextplay-examples/crewai/__init__.py` | Python imported the clone's `crewai/` folder. This happens with `python -c` from the clone root, or with a script saved in the clone root | Add `-P` to `python -c` commands, and keep your scripts in `my-app` |
| `ModuleNotFoundError: No module named 'contextplay'` from `scripts/observe.py` | The command used `python3`, not the environment | Start the command with `.venv-crewai/bin/python` |
| `Observation setup failed before execution: No package metadata was found for google-adk` | The profile name does not match the environment | Use `crewai` as the first argument of `scripts/observe.py` |
| The hook records `graph`, `task` and `agent` events but no `model` events | The model class does not announce its calls on CrewAI's event bus | Use one of CrewAI's provider model classes, or add the announcement lines from [Where ContextPlay comes in](example-crewai-simple-prompt.md#where-contextplay-comes-in) |
| `Experiment refused. Check the pinned script, dependencies, planner, inputs and budget.` | `CONTEXTPLAY_PLANNER_EXECUTABLE` is not set in this shell, or `--input` does not fit the scope | Run the `export` lines from [Before you begin](#before-you-begin). In workflow scope, `--input` must look like `Part name: 2` |
| `ValueError: unknown step or field` | The `Edit` names a step or field that is not in `RELEASE` | Use a step and field that exist, such as `Edit("write", "instruction", ...)` |
| `ValueError: wrong selected step` | In prompt scope, the `snapshot` step differs from the edited step | Give the same step name in `snapshot` and in `Edit` |

More cases are in [Troubleshooting](troubleshooting.md).

## What you learned

- A CrewAI app is built from agents, tasks and a crew, started with `kickoff`. Tools are decorated functions, and task context carries a handoff between agents.
- `scripts/observe.py crewai` counts crew, task, agent, model and tool entries in any CrewAI file without editing it.
- The CrewAI hook is a `Listener` that names the crew's objects, used inside `with listen(listener):` around `kickoff`. It records what CrewAI announces on its event bus.
- Events hold names, kinds and statuses. They hold no prompt text, no tool arguments and no answers.
- `Experiment` compares one edit in prompt scope and workflow scope once your model calls go through `invoke` and the wording lives in `RELEASE`.
- Retrieved passages and tool results are context. In prompt scope they come from the saved input. In workflow scope the retriever and every tool run again in each arm.
- `scripts/replay.py crewai` supports both scopes for `crewai/standalone/chain.py` and for no other CrewAI file.

**Limit.** Every model on these pages is a deterministic stand-in. The comparisons prove which request each call received and that only the edited field changed. They say nothing about how a real model would answer. The glossary of terms is in [Glossary](glossary.md).

## Next

- Start with [Simple prompt: one agent, one task](example-crewai-simple-prompt.md)
- [Examples index](examples-index.md)
- [Create a workspace and replay from the command line](cli-workspace.md)
- [Tour the Studio click by click](studio.md)
- [All pages](README.md)

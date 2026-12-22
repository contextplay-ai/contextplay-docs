# LangGraph in five examples, from one prompt to a team of agents

**Do** · Beginner to advanced · 120 minutes for every page · Python 3.13, uv, the planner for the launcher page · offline

A tide board says North Pier low tide is at 06:40. A survey team uses small LangGraph apps to read the board, look up rules and plan when to open the survey gate. Each app makes model calls, and each call receives context: an instruction, a retrieved note, a tool result. How do you see what an app did, change the context of one call, and compare the two answers, while the app's logic stays as it is?

**Change the context. Keep the code.**

These pages answer that with five complete examples, simple to advanced, one page each. On each page you read every line of the app first. Then you add ContextPlay to that same code and see exactly which lines changed. Every model here is a small offline stand-in and every input is synthetic. Nothing leaves your machine, there is no server and no model key, and every answer is the same on every run.

## What you will do

- Read, run and observe five LangGraph apps: [a single prompt](example-langgraph-simple-prompt.md), [retrieval (RAG)](example-langgraph-rag.md), [one agent with one tool](example-langgraph-one-tool.md), [one agent with three tools](example-langgraph-many-tools.md), and [two agents with four tools](example-langgraph-multi-agent.md).
- Observe each app twice: with no code change, where the summary for the single prompt reads **graph=1, model=1**, and with hooks in the code, where events carry your own node and tool names.
- Compare one edit in each app with the SDK class `Experiment`. In the tool example the candidate answers **Survey team, North Pier: low tide at 06:40.**
- See that the text a retriever returns is context the model receives, and edit the instruction so the answer ends with **(source: gate-rules)**.
- See what replay does with tools: in workflow scope the tools run again in every arm, and in prompt scope they do not run at all.
- Replay a reviewed app with [the launcher and the planner](example-langgraph-launcher.md), where the candidate answers **Close the survey gate at 06:40.**

## The pages, in order

The examples stand alone. You can stop after any of them.

| Page | Example | Model calls | Tools | App file | File with ContextPlay |
| --- | --- | ---: | ---: | --- | --- |
| 1 | [Simple prompt](example-langgraph-simple-prompt.md) | 1 | 0 | `langgraph/standalone/prompt.py` | `my-app/prompt_cp.py` |
| 2 | [RAG](example-langgraph-rag.md) | 1 | 0 | `my-app/rag.py` | `my-app/rag_cp.py` |
| 3 | [One agent, one tool](example-langgraph-one-tool.md) | 2 | 1 | `langgraph/standalone/tools.py` | `my-app/tool_cp.py` |
| 4 | [One agent, three tools](example-langgraph-many-tools.md) | 3 | 2 used | `my-app/multi_tools.py` | `my-app/multi_tools_cp.py` |
| 5 | [Two agents, four tools](example-langgraph-multi-agent.md) | 6 | 4 | `my-app/team_tools.py` | `my-app/team_tools_cp.py` |
| 6 | [Optional: a conditional branch](example-langgraph-branch.md) | 2 | 0 | `my-app/desk.py` | The same file |
| 7 | [Replay a reviewed app with the launcher](example-langgraph-launcher.md) | 2 | 0 | `langgraph/standalone/chain.py` | None. The launcher needs no change to the app |

Pages 1 to 5 follow the same order.

| Part of the page | What happens |
| --- | --- |
| The app | The full source. |
| Step by step | A numbered walk through it. |
| Where ContextPlay comes in | The app's answer and an observation with no code change. Then the lines that change, and the full new file. |
| Run it | The observation output, explained event by event. |
| Try one edit | The baseline and the candidate answer, in one or both scopes. |

After the pages, [Find the same hooks in the lesson files](#find-the-same-hooks-in-the-lesson-files) below maps what you learned onto the lesson files that ship with the examples.

## Before you begin

Finish [Set up once](setup.md) and [Zero to first replay](https://github.com/contextplay-ai/contextplay-tutorials/blob/main/start/first-replay.md) first. The second page teaches the words these pages build on: release, step, edit, arm and scope. You need `git` and `uv`. The [launcher page](example-langgraph-launcher.md) also needs the planner, a small program that approves each launcher replay and sets its [budget](glossary.md#observation-and-the-example-runner), the number of model calls it may make. Unfamiliar words are collected in [glossary.md](glossary.md).

Open a terminal in the root of your `contextplay-examples` clone. Create the LangGraph environment if you have not done so yet.

```sh
uv venv --python 3.13 .venv-langgraph
uv pip install --python .venv-langgraph/bin/python -r langgraph/standalone/requirements.txt contextplay==0.1.0
```

Then run this block in the same terminal. The first line tells replay where the planner is. The second line makes the folder for the code you write. The third line checks the environment.

```sh
export CONTEXTPLAY_PLANNER_EXECUTABLE="$HOME/.contextplay-plan/bin/contextplay-plan"
mkdir -p my-app
.venv-langgraph/bin/python -c 'from importlib.metadata import version; print(version("contextplay"), version("langgraph"), version("langchain-core"))'
```

```text
0.1.0 1.3.3 1.9.5
```

**If it does not match**, recreate the environment with the two `uv` lines above. The observation [launcher](glossary.md#observation-and-the-example-runner) checks these exact versions. A launcher is a script in the examples repository, `scripts/observe.py` or `scripts/replay.py`, that runs an app without changing its source.

Three things to know before the first example.

- Every command starts with `.venv-langgraph/bin/python`. That is the Python inside the environment you created. A bare `python3` does not have the packages.
- The files you write go in `my-app/`. The separate folder is required. The examples directory contains its own folder named `langgraph`, and Python looks in the script's folder first. A script saved in the examples root would import that folder in place of the installed LangGraph package.
- The apps you only read live in `langgraph/standalone/`. None of them imports ContextPlay.

Start with [the simple prompt](example-langgraph-simple-prompt.md).

## Find the same hooks in the lesson files

Read this after the pages. The four files directly in `langgraph/` are the repository's own lessons about hooks. They use a second synthetic story, a museum guide, and each prints the kinds of events it recorded. You now know everything they use.

```sh
.venv-langgraph/bin/python langgraph/prompt.py
.venv-langgraph/bin/python langgraph/chain.py
.venv-langgraph/bin/python langgraph/tools.py
.venv-langgraph/bin/python langgraph/team.py
```

```text
Visitor information: Orbit opens at 10:30 in Hall B.
ContextPlay events: task
Visitor information: Orbit opens at 10:30 in Hall B.
ContextPlay events: task, task
Visitor information: Orbit opens at 10:30 in Hall B.
ContextPlay events: tool, task, task
Visitor information: Orbit opens at 10:30 in Hall B.
ContextPlay events: tool, task, task, task
```

| Lesson | Line to find in the file | Hook | You used it in |
| --- | --- | --- | --- |
| `langgraph/prompt.py` | `capture_node(lesson.observer, "writer", answer)` | `capture_node` on one node | [Simple prompt](example-langgraph-simple-prompt.md) |
| `langgraph/chain.py` | `discover(port, "museum")["edges"]` | `discover` as a guard on the graph's shape | [RAG](example-langgraph-rag.md) and [two agents](example-langgraph-multi-agent.md) |
| `langgraph/tools.py` | `with lesson.observer.observed("langgraph", "tool", "lookup")` | `observed` inside a tool | [One tool](example-langgraph-one-tool.md) |
| `langgraph/team.py` | `fork_checkpoint(port, thread)` | `fork_checkpoint` | New, below |

Two of these deserve a closer look.

`discover` as a guard. `langgraph/chain.py` does not print the edges. It compares them with what it expects and stops if they differ.

```python
    port = graph.compile()
    if discover(port, "museum")["edges"] != [{"from": "researcher", "to": "writer", "conditional": False}]:
        raise ValueError("Unexpected handoff")
```

If someone rewires the graph, the lesson stops before a single model call is made. Use this when an edit depends on a handoff.

`fork_checkpoint`. `langgraph/team.py` compiles its graph with a checkpointer. A checkpointer is LangGraph's store for the state of each thread. The lesson runs the graph once, then copies the finished state.

```python
    port = parent.compile(checkpointer=InMemorySaver())

    async def preview() -> str:
        thread = {"configurable": {"thread_id": lesson.run_id}}
        await port.ainvoke({"text": lesson.exhibit}, thread)
        _, copy = await fork_checkpoint(port, thread)
        return lesson.stage(copy.values["text"])
```

The source of `fork_checkpoint` does this, in order.

1. It reads the current state of the thread you name.
2. It refuses unless that thread has a checkpoint, has no node left to run and is not interrupted. The error is `fork requires an existing completed checkpoint`.
3. It makes a new thread whose identifier starts with `contextplay-fork-`.
4. It writes a deep copy of the state's values to the new thread.
5. It returns the new thread's configuration and its state.

The original thread is only read. The lesson takes the answer from the copy and passes it to `stage`, a stand-in for showing a preview. Look at the lesson's output again: one `tool` event and three `task` events. The graph ran once. If the fork had run the nodes again, there would be eight events. Copying state does not rerun the tool.

| Hook | You give it | It gives you | Runs your nodes | Use it when |
| --- | --- | --- | --- | --- |
| `capture_node(observer, name, function)` | An async node function | The same node, plus one `task` event per run | Yes, when the graph runs | A count is not enough and you want to know which nodes ran, in what order, and whether each finished |
| `observer.observed(framework, kind, name)` | A block of code | One event of the kind you name around that block | It runs the block | Something inside a node matters by itself: a tool call or a retrieval |
| `discover(port, workflow_id)` | A compiled graph | Its nodes and edges as data | No | An edit depends on the graph's shape and you want to check it before anything runs |
| `fork_checkpoint(port, config)` | A compiled graph and a finished thread | A new thread with a copy of the state | No | A run has finished and you want to work from its state without touching its thread. The graph must be compiled with a checkpointer. |

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `Experiment refused. Check the pinned script, dependencies, planner, inputs and budget.` on the first replay | `CONTEXTPLAY_PLANNER_EXECUTABLE` is not set in this terminal | Run the `export` line from [Before you begin](#before-you-begin) again |
| The same refusal after `--input` | The input does not match the profile's pattern | Use a 24-hour `HH:MM` time in prompt scope, or a full board entry in workflow scope |
| `ModuleNotFoundError: No module named 'contextplay'` | The command used `python3`, not the environment | Start the command with `.venv-langgraph/bin/python` |
| `ModuleNotFoundError: No module named 'langgraph.graph'` | Your script is in the examples root, or you ran `python -c` from there, so Python found the local `langgraph/` folder first | Save your script in `my-app/` and run it as `my-app/<name>.py` |
| `ModuleNotFoundError: No module named 'rag'`, or the same for `multi_tools` or `team_tools` | The file with ContextPlay imports the app file, and that file is not saved in `my-app/` yet | Save the app file from "The app" on that example's page first |
| `Observation setup failed before execution: [Errno 17] File exists` | The `--out` file already exists | Delete it or choose a new name |
| `TypeError: object dict can't be used in 'await' expression` | A node wrapped with `capture_node` is a plain `def` | Declare the node with `async def` |
| `TypeError: No synchronous function provided to "<node>"` | A graph with `async` nodes was started with `invoke` | Start it with `ainvoke` inside `asyncio.run` |
| `ValueError: unknown step or field` | The `Edit` names a step or a field that is not in the release | Use a step and a field that exist in your release dictionary |
| `ValueError: wrong selected step` | In prompt scope, the snapshot's `step` differs from the edit's step | Give the snapshot the same step the edit changes |

More failures and their fixes are in [troubleshooting.md](troubleshooting.md).

## What you learned

- A LangGraph app needs no change to be observed. The launcher counts graph, model and tool entries and records no content.
- Hooks add names. `capture_node` records one `task` event per node run, `observer.observed` records an event around a tool or a retrieval, and `discover` reads the graph's shape without running it.
- To compare an edit in your own graph, you give `Experiment` a release as data, a `render`, an `infer`, and a `workflow` whose model calls go through `invoke`.
- Retrieved text and tool results are context. They reach the model inside the request, and the recorded call shows them.
- Prompt scope runs one model call from a saved input and runs no tools. Workflow scope runs the whole graph once per arm, tools included.
- An edit can change what an agent does, not only what it says. Workflow scope shows that. Prompt scope shows it only on the call that decides.
- In a graph with a branch, `visited` tells you whether the input reached the edited step.
- The replay launcher adds a reviewed profile, the planner and a budget around the same comparison, with no change to the app.

**Limit.** Every model on these pages is an offline stand-in, so nothing here measures real model quality. `Experiment` in your own file has no planner and no budget, and workflow scope repeats every tool call and side effect once per arm. The launchers run reviewed scripts in separate processes, which is not a security sandbox.

## Next

- [Simple prompt: one model call](example-langgraph-simple-prompt.md), the first page
- [Examples index](examples-index.md)
- [Create a workspace and replay from the command line](cli-workspace.md)
- [Tour the Studio click by click](studio.md)
- [All pages](README.md)

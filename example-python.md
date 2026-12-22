# Plain Python, end to end

**Do** · Intermediate · 90 minutes for all six pages · Python 3.13 through uv, Rust for the planner on the last page · offline

A museum runs a small visitor guide. It answers questions such as "When does Orbit open?" from a catalog of synthetic facts. The guide starts as one model call and grows into a team of two agents with tools. At each size, how do you see what the app does, and how do you try new wording on one call without rewriting the app?

These pages use plain Python functions and no framework. Every model is a stand-in: a plain function that returns the same text for the same request. The data is synthetic. Everything runs offline, with no server and no model key. Nothing leaves your machine.

Each page adds [observation](glossary.md#core-ideas) to one app. Observation is a record of which calls ran. It holds no prompt text, tool results or answers.

## What you will do

- Read five complete apps, from one model call to two agents with tools, line by line. Each app has its own page.
- Add observation to each one and read every event it reports, such as `tool   visitor_desk/lookup     complete  visitor_desk`.
- Compare one edit on each app and see **Today: Orbit opens at 10:30 in Hall B.** beside **Visitor information: Orbit opens at 10:30 in Hall B.**
- Change how a retrieved note is used and see **Orbit opens at 10:30 in Hall B. Last entry to Orbit is at 16:00.**
- Count tool runs and see `lookup ran: 0` in prompt scope and `lookup ran: 2` in workflow scope.
- Replay a registered chain through the planner and see **HANDLE GENTLY | Glass Laboratory Jars**.

## Before you begin

You need the tools, the examples and the planner from [Set up once](setup.md). Work in the `contextplay-examples` directory. If you are new to the words baseline, candidate, arm and scope, read [Zero to first replay](https://github.com/contextplay-ai/contextplay-tutorials/blob/main/start/first-replay.md) first.

Create the environment for the plain Python examples. If `.venv-python` already exists, skip the first two lines.

```sh
uv venv --python 3.13 .venv-python
uv pip install --python .venv-python/bin/python -r python/standalone/requirements.txt contextplay==0.1.0
.venv-python/bin/python -c 'from importlib.metadata import version; print("sdk", version("contextplay"))'
```

```text
sdk 0.1.0
```

Make a folder for the files you write on these pages. The examples repository stays as it is.

```sh
mkdir -p my-app
ls -d my-app
```

```text
my-app
```

Every page prints two kinds of tables: observation events and comparison reports. An [event](glossary.md#observation-and-the-example-runner) is one observation record. Put the printing code in one helper so the examples stay short.

Save this as `my-app/show.py`.

```python
"""Print observation events and comparison reports as short tables."""


def events(items):
    """One line per observation event, in the order the events were reported."""
    names = {event["invocation_id"]: event["path"][-1] for event in items}
    print(f"{'#':<3}{'kind':<7}{'path':<24}{'status':<10}parent")
    for number, event in enumerate(items, 1):
        parent = names.get(event.get("parent_id"), "-")
        print(f"{number:<3}{event['kind']:<7}{'/'.join(event['path']):<24}{event['status']:<10}{parent}")


def report(arms):
    """One line per arm: scope, arm name, the model calls it made, and its result."""
    for name, arm in arms.items():
        steps = ", ".join(call["step"] for call in arm["calls"])
        print(f"{arm['scope']:<10}{name:<11}{steps:<18}{arm['result']}")
```

The helper has no ContextPlay logic. `events` prints four fields of each event. `report` prints one line for each arm of a comparison. You meet both outputs on the [simple prompt page](example-python-simple-prompt.md).

## See the whole idea in one run

Start by running a finished example, so you see where these pages are going. The file `python/quickstart.py` holds a tiny app and five checks on it.

```sh
.venv-python/bin/python python/quickstart.py
```

```text
Released answer    Visitor information: Orbit opens at 10:30 in Hall B.
One prompt         Today: Orbit opens at 10:30 in Hall B.
Full workflow      Today: Orbit opens at 10:30 in Hall B.
Saved input        Today: Orbit opens at 10:30 in Hall B.
Changed input      rejected before inference
```

What this shows: Each line is one way of running the same app.

| Line | What ran | What it tells you |
| --- | --- | --- |
| `Released answer` | The app with the wording it has today | This is the answer you start from |
| `One prompt` | Only the answer step, with the new wording | The edit changes the answer |
| `Full workflow` | Both steps, with the new wording | The edit still works inside the whole app |
| `Saved input` | Only the answer step, fed from a call recorded in an earlier run | A recorded call can be run again |
| `Changed input` | Nothing | A recorded call that was altered is refused before any model call |

The script prints only a summary. The pages below build each kind of app step by step.

## The pages in order

Three of the apps are files in the examples repository: `python/prompt.py`, `python/tools.py` and `python/team.py`. You write the other two yourself. Read the pages in order. Each one builds on the page before it.

| Page | App | Source |
| --- | --- | --- |
| 1 | [Simple prompt: one model call](example-python-simple-prompt.md) | `python/prompt.py` |
| 2 | [Retrieval: find a note, then answer from it](example-python-rag.md) | `my-app/rag.py`, written there |
| 3 | [One agent with one tool](example-python-one-tool.md) | `python/tools.py` |
| 4 | [One agent with two tools](example-python-many-tools.md) | `my-app/multi_tools.py`, written there |
| 5 | [Two agents with tools](example-python-multi-agent.md) | `python/team.py` |
| 6 | [A registered chain, replayed through the planner](example-python-launcher.md) | `python/standalone/chain.py` |

### How each page is organized

Pages 1 to 5 follow the same four moves.

| Move | Section | What you do |
| --- | --- | --- |
| Read | The app, Step by step | Read the full source of the app, block by block |
| Observe | Where ContextPlay comes in | See the exact lines that add observation, and what each one does |
| Run | Run it | Run the app and read the events one by one |
| Compare | Try one edit | Try one edit with the SDK `Experiment` class and read the report |

Page 6 uses a ready launcher in place of your own driver files.

## If something went wrong

These rows cover the setup on this page. Each workflow page lists the problems that belong to it.

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `A virtual environment already exists` from `uv venv` | You created the environment on an earlier page | Skip the first two lines of the environment block |
| `ModuleNotFoundError: No module named 'contextplay'` | The command used `python3` or another environment | Use `.venv-python/bin/python` exactly as written |
| `ModuleNotFoundError: No module named 'show'` | `my-app/show.py` is missing, or a driver file was saved outside `my-app` | Save every file under `my-app/` with the name the page gives |

More cases are in [Troubleshooting](troubleshooting.md).

## Next

- Start with [Simple prompt: one model call](example-python-simple-prompt.md)
- [Examples index](examples-index.md), which lists the other frameworks
- [Glossary](glossary.md), which defines the terms on these pages
- [Create a workspace and replay from the command line](cli-workspace.md)
- [Tour the Studio click by click](studio.md)
- [All pages](README.md)

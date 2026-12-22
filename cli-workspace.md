# Create a workspace and replay from the command line

**Beginner** · 45 minutes · Rust with Cargo, Python 3.11 or newer · offline after install

A slide deck app writes the title **A practical introduction to keyboard shortcuts for beginners**. The title is 60 characters long, the slide fits 36, and so the title wraps onto a second line. The app asks a model for the title with the instruction `Write a descriptive title.` If you change that one instruction, does the title fit, and can you find out without touching the app?

This page answers that with the `contextplay` command line tool. It is the first of three pages that share one directory. [Evaluate an edit](cli-evaluate.md) and [Release and roll back](cli-release.md) continue from where this page stops.

## What you will do

- Create a workspace and see `"status":"initialized"`.
- Read a plan that makes no model call: `prompt 1 slides/title#title.instruction`.
- Replay one call and get **Keyboard shortcuts for beginners**.
- Replay the full workflow and watch the layout change from `wrap` to `single line`.
- Run all seven replay modes and see what each one runs.

## Before you begin

You need:

- Linux or macOS.
- Rust with Cargo, version 1.89 or newer, and a C toolchain. [Set up](setup.md) covers both.
- Python 3.11 or newer as `python3`.

Install the command line tool. It compiles from crates.io and takes a few minutes.

```sh
cargo install --locked contextplay --version 0.1.0
```

Start in a directory where you can make a new folder, outside any repository. Step 2 creates `contextplay-demo` there.

You do not need the examples clone or the planner for these three pages.

## 1. Check the command line tool

Confirm that your shell finds the tool and that it is the release these pages use.

```sh
contextplay --version
```

```text
contextplay 0.1.0
```

![Terminal showing this command and its output](screenshots/term-c5d75b927622.png)

Now list what it can do.

```sh
contextplay --help
```

```text
ContextPlay · inspect and test a prompt or an entire workflow

Usage: contextplay [OPTIONS] <COMMAND>

Commands:
  init       Create an offline starter workspace in the empty current directory
  platform   Discover workflows, preview runs, compare contexts and manage a release
  serve      Start the HTTP API and built web workbench
  collect    Accept authenticated team capture batches on an isolated listener
  placement  Install signed placement records on the authoritative team database
  worker     Claim and process queued team experiments
  workspace  Inspect the complete local project
  calls      List captured invocations, optionally filtering run, binding, visit or attempt
  replay     Execute one draft. Use --dry-run to see the plan without inference
  draft      Save a reusable title edit
  version    Lock a previously saved draft
  search     Evaluate the development grid
  case       Save a labeled regression case into a development dataset
  evaluate   Score the candidate on a dataset and produce evidence
  promote    Move the current channel using immutable evidence
  rollback   Restore the immediately previous revision as a new generation
  api        Call a project endpoint. Supply a JSON/YAML file or '-' to POST, omit for GET
  help       Print this message or the help of the given subcommand(s)

Options:
      --config <CONFIG>    [env: CONTEXTPLAY_CONFIG=] [default: config.yaml]
      --remote <REMOTE>    Call a running server. Authentication reads CONTEXTPLAY_TOKEN [env: CONTEXTPLAY_URL=]
      --routing <ROUTING>  Route a client operation using a signed workspace directory and local endpoints
      --key <KEY>          Reuse a key when retrying the same mutation
  -h, --help               Print help
  -V, --version            Print version
```

![Terminal showing this command and its output](screenshots/term-c0eb7ecf46a2.png)

What this shows: the tool has one subcommand per task. Every subcommand prints JSON, so you can save the output to a file and read fields from it.

| Command | What it does | Where it is covered |
| --- | --- | --- |
| `init` | Creates a starter workspace | This page, step 2 |
| `workspace` | Prints everything the workspace holds | This page, step 5 |
| `calls` | Lists recorded model calls | This page, steps 6 and 13 |
| `replay` | Runs a call or the workflow again with an edit | This page, steps 7 to 15 |
| `draft`, `version`, `case`, `search`, `evaluate` | Keep an edit and score it | [Evaluate an edit](cli-evaluate.md) |
| `promote`, `rollback`, `api` | Release an edit and read state | [Release and roll back](cli-release.md) |

The commands `platform`, `serve`, `collect`, `placement` and `worker`, and the options `--remote` and `--routing`, belong to the browser Studio and the team service. These three pages do not use them.

## 2. Create the workspace

A workspace is one directory that holds a configuration file, a workflow and its history. `init` writes a starter workspace into the current directory. It only works in an empty directory, so make a new one.

The first line clears three environment variables. If one of them is set, the tool reads another configuration or talks to a remote service instead of your directory.

```sh
unset CONTEXTPLAY_URL CONTEXTPLAY_CONFIG CONTEXTPLAY_TOKEN
mkdir contextplay-demo
cd contextplay-demo
contextplay init
```

```text
{"config":"config.yaml","status":"initialized","worker":"contextplay[worker]==0.1.0"}
```

![Terminal showing this command and its output](screenshots/term-74fd44c6133f.png)

What this shows:

- `"status":"initialized"` means the files were written.
- `"config":"config.yaml"` names the configuration file. Every later command reads it from the current directory.
- `"worker":"contextplay[worker]==0.1.0"` names a Python package the workspace still needs. You install it in the next step.

Every later command on these three pages runs from `contextplay-demo`.

## 3. Install the worker

The worker is a small Python program that runs the steps of the starter workflow when a replay needs them. The command line tool looks for it in a virtual environment named `.venv` inside the workspace.

Create `.venv` after `init`, never before. `init` refuses a directory that already contains anything.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install --quiet --disable-pip-version-check 'contextplay[worker]==0.1.0'
```

The command prints nothing when it succeeds. From here on, the pages also use `.venv/bin/python` to pick fields out of saved JSON files. That is only for reading. It never changes the workspace.

## 4. Tour the files

Look at what `init` and the worker install put in the directory.

```sh
ls -A
```

```text
.venv
config.yaml
web
workflows
```

![Terminal showing this command and its output](screenshots/term-f5a12f7519eb.png)

| Path | What it is |
| --- | --- |
| `config.yaml` | The workspace configuration. You read it below. |
| `.venv` | The virtual environment with the worker. You created it in step 3. |
| `web/dist` | The files of the browser Studio. The `serve` command uses them. This page does not. |
| `workflows/research.yaml` | A second sample workflow for the `platform` commands. This page does not use it. |

One more path appears later. The first command that reads the workspace creates `.contextplay/studio.sqlite3`, a local database with the history.

### The top-level settings

`config.yaml` is long because it also carries settings for the team service. Print the lines that matter here.

```sh
grep -E '^(project|listen|database|web_dir|seed_demo_invocation|draft_prompt|layout_limit|entry):' config.yaml
```

```text
project: studio
listen: 127.0.0.1:8417
database: .contextplay/studio.sqlite3
web_dir: web/dist
seed_demo_invocation: true
draft_prompt: Write a short title.
layout_limit: 36
entry: {brief: "Keyboard shortcuts: Use the keys to navigate faster.", audience: beginners}
```

![Terminal showing this command and its output](screenshots/term-79a5f13b07af.png)

| Key | Meaning |
| --- | --- |
| `project` | The name of this project. It appears in the JSON that `workspace` prints. |
| `listen` | The address the `serve` command would use. It is a loopback address, so it stays on your machine. |
| `database` | Where the history is stored, relative to `config.yaml`. |
| `web_dir` | Where the Studio files are. |
| `seed_demo_invocation` | When `true`, the workspace starts with one recorded call, so you have something to replay. |
| `draft_prompt` | The edit that `replay` tries when you do not name one. |
| `layout_limit` | The number of characters that fit on one line of the slide. |
| `entry` | The default input to the workflow: a brief and an audience. |

### The workflow settings

The starter workflow is called slides. It has three steps:

1. `outline` is a model call. It reads the brief and returns the topic.
2. `title` is a model call. It reads the topic and the audience and returns a title.
3. `layout` is a plain function. It counts the characters of the title and returns `single line` or `wrap`.

The instructions the two model calls use are in the configuration.

```sh
sed -n '/^baseline:/,/^layout_limit:/p' config.yaml
```

```text
baseline:
  outline: {instruction: Extract the topic.}
  title: {instruction: Write a descriptive title., include_audience: true}
draft_prompt: Write a short title.
available_prompts:
  - Write a descriptive title.
  - Write a short title.
  - Write a question.
layout_limit: 36
```

![Terminal showing this command and its output](screenshots/term-2707fdda3031.png)

- `baseline` is the context the app uses today: one instruction for `outline`, and one instruction plus a switch for `title`. The switch `include_audience` decides whether the audience is sent to the model.
- `available_prompts` lists the only three title instructions this workspace accepts. The starter has no real model. It has an offline stand-in that knows these three instructions and nothing else.

### The worker settings

```sh
grep -E '^  (executable|pythonpath|timeout_ms|max_inferences|max_parallel|slides_max_attempts):' config.yaml
```

```text
  executable: .venv/bin/python
  pythonpath: .venv
  timeout_ms: 60000
  max_inferences: 512
  max_parallel: 4
  slides_max_attempts: 1
```

![Terminal showing this command and its output](screenshots/term-bad33d5ea1bc.png)

`executable` and `pythonpath` point at the `.venv` you created. `timeout_ms` and `max_inferences` are the budget of one command: how long it may run and how many model calls it may make. `max_parallel` and `slides_max_attempts` limit parallel work and retries.

### The datasets

```sh
sed -n '/^datasets:/,$p' config.yaml
```

```text
datasets:
  - id: titles-dev
    split: development
    cases:
      - {id: d1, entry: {brief: "Keyboard shortcuts: Tips", audience: beginners}}
      - {id: d2, entry: {brief: "Page layout: Tips", audience: beginners}}
      - {id: d3, entry: {brief: "Color themes: Tips", audience: beginners}}
  - id: titles-holdout
    split: holdout
    cases:
      - {id: h1, entry: {brief: "Text styles: Tips", audience: beginners}}
      - {id: h2, entry: {brief: "Chart labels: Tips", audience: beginners}}
      - {id: h3, entry: {brief: "Font size: Tips", audience: beginners}}
```

![Terminal showing this command and its output](screenshots/term-c0b3b89e8088.png)

A dataset is a list of test inputs. The starter has two, with three cases each. You use them in [Evaluate an edit](cli-evaluate.md).

The `platform:` block in the file holds settings for the `platform` commands and the team service. These pages leave it alone.

## 5. Inspect the workspace

`workspace` prints everything the workspace holds as one JSON document. It is long, so save it and read it in parts.

```sh
contextplay workspace > workspace.json
.venv/bin/python -c 'import json; w = json.load(open("workspace.json")); [print(k + ":", type(w[k]).__name__, len(w[k]) if isinstance(w[k], (list, dict)) else w[k]) for k in sorted(w)]'
```

```text
audit: list 1
available_prompts: list 3
channel: dict 3
datasets: list 2
default_draft: dict 1
drafts: list 0
entry: dict 2
evaluations: list 0
experiments: list 0
invocation: dict 22
invocations: list 1
layout_limit: int 36
profile: str offline
project: str studio
target: str slides/title#title.instruction
versions: list 1
```

![Terminal showing this command and its output](screenshots/term-f927218fe388.png)

What this shows: each line is one key, its type, and either its size or its value.

| Key | Meaning |
| --- | --- |
| `project`, `profile` | The project name, and the model profile. The profile `offline` means the stand-in model. |
| `target` | The one place in the context that this workspace lets you edit. |
| `entry`, `layout_limit`, `available_prompts`, `default_draft` | The values you saw in `config.yaml`. |
| `channel` | What production uses now. |
| `invocation`, `invocations` | The recorded model calls. `invocation` is the seeded one. |
| `datasets` | The two datasets. |
| `drafts`, `versions`, `experiments`, `evaluations`, `audit` | History. Most of it is empty until you create some. |

Read the target and the channel.

```sh
.venv/bin/python -c 'import json; w = json.load(open("workspace.json")); c = w["channel"]; print("target", w["target"]); print("generation", c["generation"]); print("revision", c["revision"][:12]); print("title", c["bundle"]["title"])'
```

```text
target slides/title#title.instruction
generation 1
revision 93fda5c69e0d
title {'include_audience': True, 'instruction': 'Write a descriptive title.'}
```

![Terminal showing this command and its output](screenshots/term-65328d1cf76e.png)

- The target reads as path, then slot. `slides/title` is the path of the title call. `title.instruction` is the slot: the named part of that call's context that you may edit.
- The channel holds a bundle, which is the full set of instructions the app uses. The bundle has a revision, which is the digest of its content. A digest is a fingerprint: the same content always gives the same digest. The pages print the first 12 characters.
- `generation` counts how many times production has changed. It starts at 1.

The database now exists.

```sh
ls .contextplay
```

```text
studio.sqlite3
```

![Terminal showing this command and its output](screenshots/term-cbaf0cdcb97b.png)

## 6. Look at the recorded call

`calls` lists the model calls the workspace has on record. A new workspace has one: the seeded title call from one run of the slides workflow.

```sh
contextplay calls > calls.json
.venv/bin/python -c 'import json; c = json.load(open("calls.json"))[0]; [print(k + ":", c[k]) for k in ("id", "run_id", "path", "step", "visit", "attempt", "status", "fidelity", "inputs", "response")]; [print(m["role"] + ":", m["content"]) for m in c["request"]["messages"]]; s = c["slots"][0]; print("slot:", s["id"], "at", s["pointer"])'
```

```text
id: demo-title
run_id: demo-slides
path: slides/title
step: title
visit: 1
attempt: 1
status: complete
fidelity: exact
inputs: {'audience': 'beginners', 'topic': 'Keyboard shortcuts'}
response: A practical introduction to keyboard shortcuts for beginners
system: Write a descriptive title.
user: Audience: beginners
user: Keyboard shortcuts
slot: title.instruction at /messages/0/content
```

![Terminal showing this command and its output](screenshots/term-49cb836410da.png)

What this shows:

- `id` names this call. `run_id` names the run of the workflow it belongs to.
- `path` and `step` say which call of the workflow this is.
- `visit` counts how many times the run reached this step. `attempt` counts retries of one visit. Both are 1 here.
- `inputs` are the saved inputs: the values the step received, a topic and an audience.
- The three `system` and `user` lines are the exact request the model received. The `system` line is the instruction. This is the context of the call.
- `response` is the answer the model gave: the long title.
- `slot` says where the editable instruction sits in the request: message 0, field `content`.
- `fidelity: exact` means the record holds the complete request, not a summary.

This record is why replay works here. A record with only metadata, such as timing and token counts, is an observation. An observation cannot be replayed by itself. Replay needs the saved inputs and the exact request.

## 7. Read a plan before anything runs

A replay runs a call again with an edit applied. An edit is one change to the context. Before you run one, ask for the plan. `--dry-run` prints what a replay would do and makes no model call.

```sh
contextplay replay --dry-run > plan.json
.venv/bin/python -c 'import json; p = json.load(open("plan.json")); print(p["scope"], p["inferences"], p["target"]); [print(c["op"], c["pointer"] + ":", c["before"], "->", c["after"]) for c in p["changes"]]'
```

```text
prompt 1 slides/title#title.instruction
replace /messages/0/content: Write a descriptive title. -> Write a short title.
```

![Terminal showing this command and its output](screenshots/term-16754f3c2f82.png)

Read the first line as: prompt scope, one model call, aimed at the title instruction. The second line is the edit. You did not name an edit, so the plan uses `draft_prompt` from `config.yaml`.

The plan has more fields. Print the rest.

```sh
.venv/bin/python -c 'import json; p = json.load(open("plan.json")); [print(k + ":", p[k][:12] if k in ("revision", "candidate_revision", "plan_digest", "input_digest", "policy") else p[k]) for k in sorted(p) if k not in ("changes", "scope", "target", "inferences")]'
```

```text
baseline_generation: 1
blockers: []
candidate_revision: 15e40f5ae311
compare: False
cost_ceiling_usd: 0
entry: None
fidelity: exact
fixture_reads: 0
input_digest: 5af75abeebef
invocation_id: demo-title
live_writes: 0
max_attempts: 1
plan_digest: 6a67193e3765
policy: c4dedd053061
provider: offline
revision: 93fda5c69e0d
timeout_ms: 60000
tool_executions: 0
```

![Terminal showing this command and its output](screenshots/term-92219f5a499a.png)

| Field | Meaning |
| --- | --- |
| `invocation_id` | The recorded call the replay starts from. |
| `compare` | Whether a second arm runs. You turn it on in step 9. |
| `revision` | The baseline: the bundle the recorded call used. |
| `candidate_revision` | The candidate: the same bundle with your edit applied. |
| `baseline_generation` | The generation of production when the plan was made. |
| `provider`, `cost_ceiling_usd` | Which model would be called and the most it could cost. Here the offline stand-in, at no cost. |
| `fixture_reads`, `tool_executions`, `live_writes` | How many saved tool results the replay would read, how many tools it would run, and how many writes it would make outside the workspace. All zero. |
| `max_attempts`, `timeout_ms` | The budget: the most model attempts and the longest run time. |
| `fidelity` | `exact`, because the plan starts from a complete record. |
| `blockers` | Reasons the replay cannot run. Empty means it can. |
| `plan_digest`, `input_digest`, `policy` | Digests of the plan, of the inputs, and of the workspace rules. You use `plan_digest` in step 15. |
| `entry` | The workflow input. It is `None` because prompt scope does not start the workflow. |

**Check** the target and the change in the plan first. It costs nothing.

## 8. Replay one call

Run the plan. Scope says how much of the app runs. In prompt scope only the title call runs, alone, with the saved inputs of the recorded call.

```sh
contextplay replay > prompt.json
.venv/bin/python -c 'import json; r = json.load(open("prompt.json")); c = r["candidate"]; print(r["status"], "|", c["status"], "|", c["result"], "|", c["trace"], "|", c["counts"]); [print(m["role"] + ":", m["content"]) for m in c["calls"][0]["request"]["messages"]]'
```

```text
completed | success | Keyboard shortcuts for beginners | ['title'] | {'fixture_read': 0, 'model': 1, 'tool': 0, 'write': 0}
system: Write a short title.
user: Audience: beginners
user: Keyboard shortcuts
```

![Terminal showing this command and its output](screenshots/term-b0f9b864cbf4.png)

What this shows:

- `completed` is the status of the whole replay. `success` is the status of the candidate run.
- **Keyboard shortcuts for beginners** is the new title. It is 32 characters, under the limit of 36.
- `['title']` is the trace: the steps that ran, in order.
- `counts` shows one model call, and no tool, no saved tool result and no write.
- The last three lines are the request the model received. Only the `system` line differs from step 6.

The application code did not change and the recorded call did not change. The replay made a new record next to it.

## 9. Compare the baseline with the candidate

One answer is hard to judge alone. `--compare` runs two arms. The baseline arm runs the call with the original context. The candidate arm runs it with your edit.

```sh
contextplay replay --compare > compare.json
.venv/bin/python -c 'import json; r = json.load(open("compare.json")); print("inferences", r["plan"]["inferences"], "| first_divergence", r["first_divergence"]); [print(k, "|", r[k]["result"]) for k in ("baseline", "candidate")]'
```

```text
inferences 2 | first_divergence title
baseline | A practical introduction to keyboard shortcuts for beginners
candidate | Keyboard shortcuts for beginners
```

![Terminal showing this command and its output](screenshots/term-46741266a3e0.png)

What this shows: two model calls ran, one per arm. `first_divergence` names the first step where the two arms gave different results. With one step, that is `title`.

## 10. Choose a different edit

Three options change what the candidate uses.

`--prompt` names the instruction on the command line.

```sh
contextplay replay --prompt 'Write a question.' > question.json
.venv/bin/python -c 'import json; print(json.load(open("question.json"))["candidate"]["result"])'
```

```text
How do you use keyboard shortcuts for beginners?
```

![Terminal showing this command and its output](screenshots/term-a148de0c7ed6.png)

`--file` reads the instruction from a file. This suits long instructions. You cannot combine it with `--prompt`.

```sh
echo 'Write a question.' > question.txt
contextplay replay --file question.txt > question.json
.venv/bin/python -c 'import json; print(json.load(open("question.json"))["candidate"]["result"])'
```

```text
How do you use keyboard shortcuts for beginners?
```

![Terminal showing this command and its output](screenshots/term-a1ebf5b36601.png)

`--include-audience false` changes a second part of the context: it stops sending the audience to the model. Here it is combined with the original instruction.

```sh
contextplay replay --prompt 'Write a descriptive title.' --include-audience false > no-audience.json
.venv/bin/python -c 'import json; c = json.load(open("no-audience.json"))["candidate"]; print(c["result"]); [print(m["role"] + ":", m["content"]) for m in c["calls"][0]["request"]["messages"]]'
```

```text
A practical introduction to keyboard shortcuts
system: Write a descriptive title.
user: Keyboard shortcuts
```

![Terminal showing this command and its output](screenshots/term-f6d8473c4b13.png)

The request now has two messages. The `Audience: beginners` message is gone, and so is the end of the title.

An instruction outside `available_prompts` is refused. The offline stand-in has no answer for it.

```sh
contextplay replay --prompt 'Write a poem.'
echo "exit code $?"
```

```text
{"code":"UNSUPPORTED_PROMPT","message":"Select an approved local instruction for the title binding","trace_id":"<id>"}
exit code 1
```

![Terminal showing this command and its output](screenshots/term-13c1cd1636fa.png)

Errors are printed as one JSON line with a `code`, a `message` and a `trace_id`, and the exit code is 1. The `trace_id` is different every time.

## 11. Choose the call and the inputs

So far every replay started from the seeded call, because it is the only title call the workspace began with. Two options change the starting point.

Name a call by its `id` to start from that call. This is the same replay as step 8, written out in full.

```sh
contextplay replay demo-title > prompt.json
.venv/bin/python -c 'import json; r = json.load(open("prompt.json")); print(r["plan"]["invocation_id"], "|", r["candidate"]["result"])'
```

```text
demo-title | Keyboard shortcuts for beginners
```

![Terminal showing this command and its output](screenshots/term-51adb5c5c734.png)

`--inputs` skips the recorded call and supplies the saved inputs directly, as a JSON or YAML file. The title step takes exactly two inputs, `topic` and `audience`.

```sh
echo '{"topic":"Colors","audience":"artists"}' > colors.json
contextplay replay --inputs colors.json --compare > colors-run.json
.venv/bin/python -c 'import json; r = json.load(open("colors-run.json")); print(r["plan"]["invocation_id"], r["plan"]["fidelity"]); [print(k, "|", r[k]["result"]) for k in ("baseline", "candidate")]'
```

```text
None approved_fixture
baseline | A practical introduction to colors for artists
candidate | Colors for artists
```

![Terminal showing this command and its output](screenshots/term-a3112e9ff63e.png)

`None` means no recorded call was used. `approved_fixture` means the replay ran on inputs you supplied, not on an exact record.

Write `-` in place of the file name to read the inputs from standard input.

```sh
echo '{"topic":"Colors","audience":"artists"}' | contextplay replay --inputs - > colors-run.json
.venv/bin/python -c 'import json; print(json.load(open("colors-run.json"))["candidate"]["result"])'
```

```text
Colors for artists
```

![Terminal showing this command and its output](screenshots/term-3f878618bdd1.png)

You cannot give both a call `id` and `--inputs`. They are two answers to the same question.

## 12. Replay the full workflow

The short title is under the limit. Does the slide lay out on one line? That is decided by a later step, so prompt scope cannot tell you. Workflow scope runs the whole workflow, from the entry to the final result.

```sh
contextplay replay --mode workflow --compare > workflow.json
.venv/bin/python -c 'import json; r = json.load(open("workflow.json")); print(r["status"], r["plan"]["inferences"], r["first_divergence"]); [print(k, "|", r[k]["result"]["title"], "|", r[k]["result"]["characters"], "|", r[k]["result"]["layout"], "|", r[k]["trace"]) for k in ("baseline", "candidate")]'
```

```text
completed 4 title
baseline | A practical introduction to keyboard shortcuts for beginners | 60 | wrap | ['outline', 'title', 'layout']
candidate | Keyboard shortcuts for beginners | 32 | single line | ['outline', 'title', 'layout']
```

![Terminal showing this command and its output](screenshots/term-e70e7c189c12.png)

What this shows:

- Four model calls ran: `outline` and `title` in each of the two arms. `layout` is a function, so it is not counted.
- The trace of each arm lists all three steps.
- The baseline title is 60 characters and wraps. The candidate title is 32 characters and fits on a single line.
- `first_divergence` is `title`. The `outline` step gave the same topic in both arms, so the difference began at the title.

Workflow scope does not start from a recorded call. It starts from an entry. With no option, it uses `entry` from `config.yaml`. `--entry` reads another one from a JSON or YAML file.

```sh
cat > entry.yaml <<'EOF'
brief: "Page layout: Margins and grids."
audience: designers
EOF
contextplay replay --mode workflow --entry entry.yaml --compare > layout-run.json
.venv/bin/python -c 'import json; r = json.load(open("layout-run.json")); [print(k, "|", r[k]["result"]["title"], "|", r[k]["result"]["layout"]) for k in ("baseline", "candidate")]'
```

```text
baseline | A practical introduction to page layout for designers | wrap
candidate | Page layout for designers | single line
```

![Terminal showing this command and its output](screenshots/term-327c8eb733de.png)

The `outline` step took the part of the brief before the colon as the topic. The rest of the workflow followed from it.

### Edit one visit with `--target-visit`

A workflow can reach the same step more than once. Each time is a visit. The starter entry accepts `title_visits`, which makes the slides workflow run the title step that many times. `--target-visit` applies the edit to one visit and leaves the others on the baseline.

```sh
cat > entry-twice.yaml <<'EOF'
brief: "Page layout: Margins and grids."
audience: designers
title_visits: 2
EOF
contextplay replay --mode workflow --entry entry-twice.yaml --target-visit 2 > twice.json
.venv/bin/python -c 'import json; c = json.load(open("twice.json"))["candidate"]; print(c["trace"]); [print(x["step"], "| visit", x["visit"], "| edited", x["targeted"], "|", x["response"]) for x in c["calls"]]'
```

```text
['outline', 'title', 'title', 'layout']
outline | visit 1 | edited False | Page layout
title | visit 1 | edited False | A practical introduction to page layout for designers
title | visit 2 | edited True | Page layout for designers
```

![Terminal showing this command and its output](screenshots/term-3316511c402b.png)

What this shows: the title step ran twice. Visit 1 used the original instruction and gave the long title. Visit 2 used the edit. The `targeted` field marks the calls the edit applied to.

## 13. Filter the list of calls

Every replay stored the calls it made. The list is longer now.

```sh
contextplay calls > calls.json
.venv/bin/python -c 'import json; c = json.load(open("calls.json")); print(len(c), "calls"); [print(p, sum(1 for x in c if x["path"] == p)) for p in ("slides/outline", "slides/title")]'
```

```text
22 calls
slides/outline 5
slides/title 17
```

![Terminal showing this command and its output](screenshots/term-54094c39720c.png)

`calls` has four filters. Each one keeps the calls whose field equals the value you give.

| Filter | Keeps calls where |
| --- | --- |
| `--run <RUN>` | `run_id` is this run |
| `--path <PATH>` | `path` is this call of the workflow |
| `--visit <VISIT>` | `visit` is this number |
| `--attempt <ATTEMPT>` | `attempt` is this number |

Filter by run. The seeded run is named `demo-slides`.

```sh
contextplay calls --run demo-slides > filtered.json
.venv/bin/python -c 'import json; [print(c["id"], "|", c["path"], "|", c["response"]) for c in json.load(open("filtered.json"))]'
```

```text
demo-title | slides/title | A practical introduction to keyboard shortcuts for beginners
```

![Terminal showing this command and its output](screenshots/term-f484ebdddad0.png)

Filter by path. The newest call comes first.

```sh
contextplay calls --path slides/outline > filtered.json
.venv/bin/python -c 'import json; [print(c["path"], "|", c["inputs"]["brief"], "->", c["response"]) for c in json.load(open("filtered.json"))]'
```

```text
slides/outline | Page layout: Margins and grids. -> Page layout
slides/outline | Page layout: Margins and grids. -> Page layout
slides/outline | Page layout: Margins and grids. -> Page layout
slides/outline | Keyboard shortcuts: Use the keys to navigate faster. -> Keyboard shortcuts
slides/outline | Keyboard shortcuts: Use the keys to navigate faster. -> Keyboard shortcuts
```

![Terminal showing this command and its output](screenshots/term-5f8d45bab8c3.png)

Combine filters to narrow the list. Only the two-visit replay reached a second visit.

```sh
contextplay calls --path slides/title --visit 2 --attempt 1 > filtered.json
.venv/bin/python -c 'import json; [print(c["path"], "| visit", c["visit"], "| attempt", c["attempt"], "|", c["response"]) for c in json.load(open("filtered.json"))]'
```

```text
slides/title | visit 2 | attempt 1 | Page layout for designers
```

![Terminal showing this command and its output](screenshots/term-e6016538469c.png)

**Limit** `calls` reads the 50 newest calls and filters those. In a workspace with more than 50 calls, an old call such as `demo-title` no longer appears in it.

## 14. Run every replay mode

`--mode` takes seven values. You have used two of them: `prompt`, the default, and `workflow`. Run all seven with the default edit and print one line for each.

```sh
for mode in inspect call prompt rebuild node branch workflow; do
  contextplay replay --mode "$mode" > "mode-$mode.json"
  .venv/bin/python -c 'import json, sys; r = json.load(open(sys.argv[1])); c = r["candidate"]; print(r["scope"], "|", r["plan"]["inferences"], "|", c["status"], "|", c["trace"], "|", c["result"])' "mode-$mode.json"
done
```

```text
inspect | 0 | recorded | [] | A practical introduction to keyboard shortcuts for beginners
call | 1 | success | ['title'] | Keyboard shortcuts for beginners
prompt | 1 | success | ['title'] | Keyboard shortcuts for beginners
rebuild | 1 | success | ['title'] | Keyboard shortcuts for beginners
node | 1 | success | ['title'] | Keyboard shortcuts for beginners
branch | 1 | success | ['title', 'layout'] | {'characters': 32, 'layout': 'single line', 'title': 'Keyboard shortcuts for beginners'}
workflow | 2 | success | ['outline', 'title', 'layout'] | {'characters': 32, 'layout': 'single line', 'title': 'Keyboard shortcuts for beginners'}
```

![Terminal showing this command and its output](screenshots/term-f6eda2cbc43d.png)

Each line shows the mode, the number of model calls, the status, the trace and the result. All seven modes work in the starter workspace.

| Mode | Starts from | What runs | Result |
| --- | --- | --- | --- |
| `inspect` | A recorded call | Nothing. It returns the recorded answer. | The recorded title |
| `call` | A recorded call or `--inputs` | The title call, with the instruction replaced inside the recorded request | A title |
| `prompt` | A recorded call or `--inputs` | The title call. It can also apply `--include-audience`. | A title |
| `rebuild` | A recorded call | The title call, on a request built again from the saved inputs | A title |
| `node` | A recorded call | The title step, run by the worker | A title |
| `branch` | A recorded call | The title step and the `layout` step after it | Title, characters, layout |
| `workflow` | An entry | Every step | Title, characters, layout |

In this workspace `call`, `prompt`, `rebuild` and `node` give the same title for the default edit. They differ in what they accept. The next four commands show the edges.

`inspect` makes no model call, so it has nothing to compare.

```sh
contextplay replay --mode inspect --compare
```

```text
{"code":"INVALID_INPUT","message":"Inspect has no fresh inference or edit to validate","trace_id":"<id>"}
```

![Terminal showing this command and its output](screenshots/term-81ea77bf6623.png)

`call` keeps the recorded request and swaps only the instruction. It refuses an edit that would change the shape of the request.

```sh
contextplay replay --mode call --include-audience false
```

```text
{"code":"REBUILD_REQUIRED","message":"Change context settings using rebuild or the high-level prompt action","trace_id":"<id>"}
```

![Terminal showing this command and its output](screenshots/term-5e5f8900e868.png)

The message tells you what to use. `prompt` and `rebuild` both accept this edit, as step 10 showed for `prompt`.

`rebuild`, `node` and `branch` need a recorded call. They refuse `--inputs`.

```sh
contextplay replay --mode rebuild --inputs colors.json
```

```text
{"code":"FIXTURE_MISS","message":"Choose an approved saved invocation","trace_id":"<id>"}
```

![Terminal showing this command and its output](screenshots/term-9773e5821d73.png)

`branch` is the middle ground between prompt scope and workflow scope. It starts at the recorded title call and continues downstream. It does not run `outline` again.

```sh
contextplay replay --mode branch --compare > branch.json
.venv/bin/python -c 'import json; r = json.load(open("branch.json")); print("inferences", r["plan"]["inferences"], "| first_divergence", r["first_divergence"]); [print(k, "|", r[k]["result"]["layout"], "|", r[k]["trace"]) for k in ("baseline", "candidate")]'
```

```text
inferences 2 | first_divergence title
baseline | wrap | ['title', 'layout']
candidate | single line | ['title', 'layout']
```

![Terminal showing this command and its output](screenshots/term-98a4b72efdbb.png)

Two model calls gave the same layout answer that took four in step 12.

Workflow mode has its own rules for the starting point. It takes `--entry`, never a call `id` or `--inputs`. The other modes never take `--entry`. The tool checks this before it reads the workspace.

```sh
contextplay replay --mode workflow demo-title
contextplay replay --entry entry.yaml
```

```text
{"code":"CLI_ERROR","message":"A fresh workflow takes --entry"}
{"code":"CLI_ERROR","message":"--entry requires --mode workflow"}
```

![Terminal showing this command and its output](screenshots/term-acc8d73453c5.png)

## 15. Pin a replay to the plan you read

Between the moment you read a plan and the moment you run it, the workspace can change. Two options make the replay refuse to run if it did.

`--expected-plan-digest` takes the `plan_digest` of an earlier `--dry-run`. The replay runs only if its plan is still the same.

```sh
digest=$(.venv/bin/python -c 'import json; print(json.load(open("plan.json"))["plan_digest"])')
contextplay replay --expected-plan-digest "$digest" > pinned.json
.venv/bin/python -c 'import json; r = json.load(open("pinned.json")); print(r["status"], "|", r["candidate"]["result"])'
```

```text
completed | Keyboard shortcuts for beginners
```

![Terminal showing this command and its output](screenshots/term-b9794825c320.png)

Ask for something the plan did not cover, and the digest no longer matches.

```sh
contextplay replay --expected-plan-digest "$digest" --compare
```

```text
{"code":"STALE_PLAN","message":"Review a new replay plan for the current release and inputs","trace_id":"<id>"}
```

![Terminal showing this command and its output](screenshots/term-b4a3e7242d24.png)

`--expected-slot-hash` takes the digest of the instruction you believe you are replacing. The recorded call carries it in `slots`. If the instruction in the call is a different one, the replay stops.

```sh
slot=$(.venv/bin/python -c 'import json; print(json.load(open("workspace.json"))["invocation"]["slots"][0]["hash"])')
contextplay replay --prompt 'Write a question.' --expected-slot-hash "$slot" > question.json
.venv/bin/python -c 'import json; print(json.load(open("question.json"))["candidate"]["result"])'
```

```text
How do you use keyboard shortcuts for beginners?
```

![Terminal showing this command and its output](screenshots/term-55769e47919d.png)

Now pass the digest of another instruction. The call made in step 8 carries the digest of `Write a short title.`

```sh
other=$(.venv/bin/python -c 'import json; print(json.load(open("prompt.json"))["candidate"]["calls"][0]["slots"][0]["hash"])')
contextplay replay --prompt 'Write a question.' --expected-slot-hash "$other"
```

```text
{"code":"STALE_SLOT","message":"The selected slot changed since the draft was prepared","trace_id":"<id>"}
```

![Terminal showing this command and its output](screenshots/term-83b016339586.png)

## 16. Point the tool at a workspace with `--config`

Every command so far found `config.yaml` in the current directory. `--config` names it from anywhere. It goes before the subcommand. Paths inside the file, such as the database, are read relative to the file.

```sh
(cd .. && contextplay --config contextplay-demo/config.yaml calls --run demo-slides > contextplay-demo/filtered.json)
.venv/bin/python -c 'import json; [print(c["id"], "|", c["response"]) for c in json.load(open("filtered.json"))]'
```

```text
demo-title | A practical introduction to keyboard shortcuts for beginners
```

![Terminal showing this command and its output](screenshots/term-92465bf7d563.png)

The environment variable `CONTEXTPLAY_CONFIG` does the same. That is why step 2 cleared it.

The other global option on these pages, `--key`, is for commands that change the workspace. [Release and roll back](cli-release.md) covers it.

## Try it yourself

Replay your own topic in prompt scope. Any topic and audience work, because the stand-in builds the title from them.

```sh
echo '{"topic":"Speaker notes","audience":"teachers"}' | contextplay replay --inputs - --compare > notes.json
.venv/bin/python -c 'import json; r = json.load(open("notes.json")); [print(k, "|", r[k]["result"]) for k in ("baseline", "candidate")]'
```

```text
baseline | A practical introduction to speaker notes for teachers
candidate | Speaker notes for teachers
```

![Terminal showing this command and its output](screenshots/term-b1185f7ecab0.png)

Skip the title step. The starter entry also accepts `skip_title`. The workflow then stops after `outline`, and the replay reports that the edit was never reached.

```sh
cat > entry-skip.yaml <<'EOF'
brief: "Page layout: Margins and grids."
audience: designers
skip_title: true
EOF
contextplay replay --mode workflow --entry entry-skip.yaml > skip.json
.venv/bin/python -c 'import json; c = json.load(open("skip.json"))["candidate"]; print(c["status"], "|", c["trace"], "|", c["result"])'
```

```text
target_not_reached | ['outline'] | None
```

![Terminal showing this command and its output](screenshots/term-0babbe6cb556.png)

A replay that says `target_not_reached` did not test your edit. Read the status before you read the result.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `{"code":"CLI_ERROR","message":"Run contextplay init in an empty directory"}` | The directory has files in it, for example a `.venv` | Make a new directory and run `init` there first |
| `{"code":"CLI_ERROR","message":"Create .venv and install contextplay[worker]==0.1.0 in it before running this workspace"}` | The worker is not installed | Run the two lines of step 3 from `contextplay-demo` |
| `{"code":"CLI_ERROR","message":"CONFIG_ERROR: No such file or directory (os error 2)"}` | You are not in `contextplay-demo` | Change into it, or pass `--config` as in step 16 |
| A `CLI_ERROR` whose message starts with `error sending request for url` | `CONTEXTPLAY_URL` is set, so the tool calls a remote service | Run the `unset` line of step 2 |
| `UNSUPPORTED_PROMPT` | The instruction is not one of the three in `available_prompts` | Use one of the three, with the exact spelling and the final period |
| `STALE_PLAN` | The options differ from the `--dry-run` that produced the digest | Run `--dry-run` again with the same options and use the new digest |
| `calls --run demo-slides` prints `[]` | The workspace has more than 50 calls | Name the call directly: `contextplay replay demo-title` |

More help is in [Troubleshooting](troubleshooting.md).

## What you learned

- A workspace is a directory with `config.yaml`, a worker in `.venv` and a local database.
- `workspace` prints everything. `calls` lists the recorded calls and filters them by run, path, visit and attempt.
- `replay --dry-run` prints a plan and runs nothing.
- `replay` runs the candidate. `--compare` adds the baseline arm and reports the first divergence.
- `--prompt`, `--file` and `--include-audience` choose the edit. A call `id`, `--inputs` or `--entry` chooses the starting point.
- Prompt scope tests one call. Workflow scope tests what the edit does to later steps. The other five modes sit between or beside them.

**Limit** The model here is an offline stand-in that knows three instructions. A shorter title in this workspace says nothing about what a real model would write. The replays also only prove what ran: one call, or one synthetic workflow, on the inputs you gave.

The terms on this page are collected in the [Glossary](glossary.md).

## Next

- [Evaluate an edit from the command line](cli-evaluate.md)
- [All pages](README.md)

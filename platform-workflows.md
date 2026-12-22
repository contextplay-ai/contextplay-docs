# Register, test and release your own workflow from the command line

**Advanced** · 60 minutes · Rust, uv, Python 3.13 · offline

A support team has a two-step workflow. The first step summarizes a customer ticket. The second step drafts a reply and follows one shared tone rule: "Be brief and polite." Someone wants to change that rule to "Be warm and specific." How do you register this workflow, try the change, prove it on test cases and stage it, without touching application code?

This page answers that with the `contextplay platform` command group. Its own help describes it in one line: "Discover workflows, preview runs, compare contexts and manage a release".

## What you will do

- Register a workflow from a YAML file and see **trusted_catalog: false** next to its name.
- Plan a run without a model call, then run the plan and read **Be brief and polite. Summary: My invoice is wrong**.
- Save a version with one edit, branch it, and diff it down to one path: **/reply/draft/system_prompt**.
- Run a baseline arm and a candidate arm side by side and find the **first_divergence**.
- Import two datasets, run an experiment matrix with `--check`, and see the exit code change from **1** to **0**.
- Review and stage the winner, edit a shared component, read a trace, and see which commands need the team service.
- See each result in the browser workbench.

## How the pieces fit

Read this table once. Each term is explained again in the step that uses it.

| Term | Meaning on this page |
| --- | --- |
| Workflow manifest | A YAML file that declares a workflow: its input, its agents, each model call and the context each call receives. |
| Context | What one model call receives: system prompt, user prompt, model settings and more. |
| Binding | The public name of one model call, written `agent/call`, for example `reply/draft`. |
| Component | A shared piece of context with a project-wide ID, so you can find every call that uses it. |
| Version | A saved, unchangeable map of context overrides. Its ID is a SHA-256 digest of its content. |
| Branch | A named pointer to a version. It moves forward when you save on it. |
| Plan | A stored preview of exactly which calls a run will make. Nothing runs yet. |
| Run | The result of executing one plan. |
| Dataset split | The role of a set of test cases: `development`, `selection` or `holdout`. |
| Experiment matrix | A list of candidate edits to try against a dataset. |
| Release evidence | A digest-sealed record that a winner passed the holdout cases. |
| Review | A recorded decision that approves or rejects that evidence for one environment. |

## Before you begin

You need the CLI from [Set up once](setup.md):

```sh
cargo install --locked contextplay --version 0.1.0
contextplay --version
```

```text
contextplay 0.1.0
```

![Terminal showing this command and its output](screenshots/term-0fd5d8255f48.png)

Create a workspace in a new, empty directory. The first line clears settings that would point the CLI at a remote service. Run `init` before you create the Python environment, because `init` only writes into an empty directory.

```sh
unset CONTEXTPLAY_URL CONTEXTPLAY_CONFIG CONTEXTPLAY_TOKEN
mkdir contextplay-demo
cd contextplay-demo
contextplay init
uv venv --quiet --python 3.13 .venv
uv pip install --quiet --python .venv/bin/python 'contextplay[worker]==0.1.0'
```

```text
{"config":"config.yaml","status":"initialized","worker":"contextplay[worker]==0.1.0"}
```

![Terminal showing this command and its output](screenshots/term-c75c2aaf6d01.png)

`init` writes `config.yaml`, a `workflows` directory and the browser files. The worker is the Python program that executes workflow calls. The CLI starts it from `.venv` for every plan and run.

Keep one terminal open for the whole page. Later steps store IDs in shell variables such as `BASE` and `PLAN`. A new terminal loses them.

Most commands print a large JSON document. To keep the output readable, you save each result to a file and print only the fields you need. Save this file as `pick.py`:

```python
"""Print chosen fields from a JSON file.

Usage: pick.py FILE path [path ...]
       pick.py --raw FILE path
A path is a list of keys and list positions joined by dots, for example items.0.id
"""
import json
import sys

raw = sys.argv[1] == "--raw"
name, paths = (sys.argv[2], sys.argv[3:]) if raw else (sys.argv[1], sys.argv[2:])
with open(name, encoding="utf-8") as handle:
    document = json.load(handle)
for path in paths:
    value = document
    for key in path.split("."):
        value = value[int(key)] if isinstance(value, list) else value[key]
    print(value if raw else f"{path}: {json.dumps(value)}")
```

`pick.py` prints each field as `path: value`. With `--raw` it prints the bare value, which is how you copy an ID into a shell variable.

## 1. Look at the catalog

The catalog is the list of workflows this workspace knows. `platform show` with no arguments prints it.

```sh
contextplay platform show > catalog.json
.venv/bin/python pick.py catalog.json items.0.id items.0.name items.0.actor items.0.trusted_catalog
```

```text
items.0.id: "research"
items.0.name: "research"
items.0.actor: "config"
items.0.trusted_catalog: true
```

![Terminal showing this command and its output](screenshots/term-997cf0160ce0.png)

What this shows:

- `items.0.id` is the workflow ID you type in every later command.
- `actor` is who registered it. `config` means it came from `config.yaml`, under `platform.workflows`.
- `trusted_catalog: true` marks a workflow the operator listed in the config file. A workflow you import yourself is never marked trusted.

So a fresh workspace already contains one registered workflow named `research`. Its manifest is the file `workflows/research.yaml`. Try to register that file again:

```sh
contextplay platform import workflows/research.yaml
```

```text
{"code":"CONFLICT","message":"Workflow ID has already been registered","trace_id":"<trace id>"}
```

![Terminal showing this command and its output](screenshots/term-b18c583db381.png)

A workflow ID can be registered once. That is why this page uses a new, smaller manifest with its own ID. The `trace_id` in an error is a random label for that one request. Yours differs.

## 2. Write a workflow manifest

A workflow manifest is a YAML file that describes a whole workflow as data. ContextPlay reads it, so it can run any call of the workflow, alone or together, with the context you choose.

Save this file as `helpdesk.yaml`:

```yaml
format: 1
id: helpdesk
entry_schema:
  type: object
  required: [ticket]
  properties:
    ticket: {type: string, minLength: 1, maxLength: 200}
  additionalProperties: false
fragments:
  tone: Be brief and polite.
  reply_rule: {$include: tone}
component_ids:
  tone: house-tone
models:
  offline: {provider: offline, name: "offline-standard:1"}
output_agent: reply
agents:
  - id: triage
    calls:
      - id: summarize
        context:
          system_prompt: Summarize the ticket in one line.
          user_prompt: "Ticket: {{ entry.ticket }}"
          model: {id: offline}
        offline_output: "Summary: {{ entry.ticket }}"
  - id: reply
    depends_on: [triage]
    calls:
      - id: draft
        context:
          system_prompt: {$include: reply_rule}
          user_prompt: "{{ upstream.triage }}"
          model: {id: offline}
        offline_output: "{{ context.system_prompt }} {{ context.user_prompt }}"
```

Every field, top to bottom:

| Field | What it does |
| --- | --- |
| `format: 1` | The manifest format. `1` is the only accepted value. |
| `id` | The workflow ID. It must be new in this workspace. |
| `entry_schema` | A JSON Schema for the input of a run. Here the input is an object with one string, `ticket`. Any other input is refused. |
| `fragments` | Named pieces of context you can reuse. `tone` is plain text. `reply_rule` includes `tone`. |
| `{$include: name}` | Replaced by the fragment with that name when you register. It must be the whole value of a field. |
| `component_ids` | Gives a fragment a project-wide component ID. The fragment `tone` becomes the component `house-tone`. |
| `models` | Named models that calls can select. `provider: offline` is a built-in model that makes no network call. The other accepted provider is `ollama`, which stays disabled unless an operator enables it. |
| `output_agent` | The agent whose result is the result of the workflow. |
| `agents` | The steps of the workflow. Each agent has an `id` and one or more `calls`. |
| `depends_on` | The agents that must finish first. `reply` waits for `triage`. |
| `calls[].id` | The name of one model call. Together with the agent it forms the binding `reply/draft`. |
| `calls[].context` | The context of the call. `system_prompt`, `user_prompt` and `model` are three of the eleven editable dimensions. |
| `{{ entry.ticket }}` | A template. It reads the `ticket` field of the run input. |
| `{{ upstream.triage }}` | Reads the result of the agent `triage`. |
| `offline_output` | What the offline model answers for this call. `{{ context.system_prompt }}` copies the system prompt the call received into the answer. |

The last row is what makes this workflow useful for learning. The offline model for `reply/draft` repeats its system prompt and its user prompt. When you change the system prompt, you can see the change in the output.

**Limit.** The offline model does not think. It fills in a template. Every result on this page proves that the right context reached the right call. It proves nothing about how a real model would answer.

## 3. Register the manifest

`platform import` reads the file, resolves the fragments, checks the workflow with the worker and stores it. `--name` sets a display name.

```sh
contextplay platform import helpdesk.yaml --name 'Helpdesk replies' > registered.json
.venv/bin/python pick.py registered.json id name actor trusted_catalog origin discovery.edges
.venv/bin/python pick.py registered.json manifest.agents.1.calls.0.context.system_prompt lock.fragments
.venv/bin/python pick.py registered.json discovery.workflow_digest default_version
BASE=$(.venv/bin/python pick.py --raw registered.json default_version)
```

```text
id: "helpdesk"
name: "Helpdesk replies"
actor: "local"
trusted_catalog: false
origin: null
discovery.edges: [{"from": "triage", "to": "reply"}]
manifest.agents.1.calls.0.context.system_prompt: "Be brief and polite."
lock.fragments: [{"consumers": ["reply/draft"], "digest": "2e6a5066238a52f180785e9830d63be5afb9b62b6bb4947397e3ef405670a5c0", "name": "reply_rule"}, {"consumers": ["fragment/reply_rule"], "digest": "2e6a5066238a52f180785e9830d63be5afb9b62b6bb4947397e3ef405670a5c0", "name": "tone"}]
discovery.workflow_digest: "82505707d87d90d5f0ea6db773a44739866e7dbae194b3a859a62750159df1d1"
default_version: "bc3395a0c890b1bb37e97774db637d5eb4c2c4c2ecd54b279a97e7dd31caac4c"
```

![Terminal showing this command and its output](screenshots/term-27567fd95f8a.png)

What this shows:

- `actor: "local"` and `trusted_catalog: false`: you registered it, not the config file.
- `origin: null`: the manifest came from a plain file. Importing from a Git commit records the commit here. See [Try it yourself](#try-it-yourself).
- `discovery.edges` is the dependency graph the worker found: `triage` feeds `reply`.
- `manifest...system_prompt` is now the text `Be brief and polite.`. The `$include` was resolved at registration.
- `lock.fragments` records each fragment, a digest of its resolved value and its `consumers`. A digest is a SHA-256 fingerprint: the same content always gives the same digest. `reply_rule` is used by the call `reply/draft`. `tone` is used by `fragment/reply_rule`.
- `workflow_digest` is the fingerprint of the resolved manifest. Plans, runs and evidence all carry it, so a result can never be attached to a different workflow.
- `default_version` is the ID of the first version. It has no overrides, so it means "the context exactly as the manifest declares it". You stored it in `BASE`.

Because IDs here are digests of content, your `default_version` and `workflow_digest` match the ones printed above.

### See the workflow in the browser

The same workspace has a browser view, the workbench. Open a second terminal, change into `contextplay-demo` and start the server. Leave it running, and keep typing the commands of this page in the first terminal.

```sh
contextplay serve
```

```text
ContextPlay at http://127.0.0.1:8417
```

![Terminal showing this command and its output](screenshots/term-58cd53d4c9a2.png)

Open `http://127.0.0.1:8417/` in a browser. The page opens on **Playground** with the research workflow. In the **Workflow** list at the top right, choose **Helpdesk replies**. Then click **Reply** in the **Workflow graph**.

![Workbench Playground for Helpdesk replies with the Reply agent selected and the system prompt Be brief and polite](screenshots/platform-01-playground.png)

The graph shows **Entry input**, **Triage**, **Reply** and **Final output**, with the count **2 agents · 2 call bindings**. The **Context editor** shows the **System prompt** of the selected call. It reads `Be brief and polite.` and is marked **Inherited**, which means no version overrides it. The line under the editor is the path of the field: `reply / draft / system_prompt`.

After each later step, reload the page so that it shows the new records. The address keeps `?workflow=helpdesk`, so the workflow stays selected.

## 4. Show one workflow and its records

`platform show` takes up to three arguments: a workflow, a collection and a record ID.

```sh
contextplay platform show helpdesk branches > branches.json
.venv/bin/python pick.py branches.json items.0.id items.0.generation items.0.version
contextplay platform show helpdesk bindings
```

```text
items.0.id: "main"
items.0.generation: 1
items.0.version: "bc3395a0c890b1bb37e97774db637d5eb4c2c4c2ecd54b279a97e7dd31caac4c"
{
  "generation": 1,
  "items": [
    {
      "activate_at": null,
      "call": "draft",
      "name": "reply/draft",
      "proposal": null,
      "proposal_digest": null,
      "status": "active",
      "sunset_at": null,
      "target": "reply"
    },
    {
      "activate_at": null,
      "call": "summarize",
      "name": "triage/summarize",
      "proposal": null,
      "proposal_digest": null,
      "status": "active",
      "sunset_at": null,
      "target": "triage"
    }
  ]
}
```

![Terminal showing this command and its output](screenshots/term-f313fd960ab0.png)

What this shows:

- A new workflow has one branch, `main`, at `generation` 1. It points at the default version. Step 9 explains branches and generations.
- A binding is the public name of one model call. The workflow has two: `triage/summarize` and `reply/draft`. `target` is the agent and `call` is the call inside it. Both are `active`.

These collections answer in a local workspace:

| Command | Lists |
| --- | --- |
| `platform show helpdesk` | The whole workflow record |
| `platform show helpdesk versions` | Saved versions |
| `platform show helpdesk branches` | Branches |
| `platform show helpdesk bindings` | Public call names |
| `platform show helpdesk plans` | Stored plans |
| `platform show helpdesk runs` | Completed runs |
| `platform show helpdesk datasets` | Dataset versions |
| `platform show helpdesk experiments` | Experiments |
| `platform show helpdesk reviews` | Reviews |
| `platform show helpdesk environments` | Environments and what is staged in each |
| `platform show helpdesk audit` | Release transitions, newest first |

Add an ID as the third argument to read one record, for example `platform show helpdesk branches main`.

## 5. Plan a run without calling a model

A plan is a stored preview. It lists exactly which calls would run and what each call would receive. Nothing is executed. You review the plan first and run it second.

The input of a run goes in a file. `--scope workflow` selects the whole workflow, from the input to the final output.

```sh
printf '%s\n' '{"ticket":"My invoice is wrong"}' > ticket.json
contextplay platform plan helpdesk "$BASE" --scope workflow --input ticket.json > plan.json
.venv/bin/python pick.py plan.json scope estimated_calls decision.action.kind decision.occurrences
.venv/bin/python pick.py plan.json baseline max_calls plan_ttl_seconds preview.candidate.steps
.venv/bin/python pick.py plan.json preview.candidate.requests.0.request.messages
PLAN=$(.venv/bin/python pick.py --raw plan.json id)
DIGEST=$(.venv/bin/python pick.py --raw plan.json plan_digest)
```

```text
scope: "workflow"
estimated_calls: 2
decision.action.kind: "run_root"
decision.occurrences: [{"agent": "reply", "call": "draft", "visit": 1}, {"agent": "triage", "call": "summarize", "visit": 1}]
baseline: null
max_calls: 512
plan_ttl_seconds: 900
preview.candidate.steps: ["triage", "reply"]
preview.candidate.requests.0.request.messages: [{"content": "Summarize the ticket in one line.", "role": "system"}, {"content": "Ticket: My invoice is wrong", "role": "user"}]
```

![Terminal showing this command and its output](screenshots/term-1419acea4742.png)

What this shows:

- The second argument, `$BASE`, is the candidate: the version whose context the run uses.
- `scope` is how much of the workflow runs. The four scopes are in the table below.
- `estimated_calls: 2`: the plan would make two model calls.
- `decision` comes from the planner, the component that checks a request before any call runs. `run_root` means "start at the workflow input". `occurrences` lists each approved call with its visit number. A visit counts repeats of the same call. Both calls run once here.
- `baseline: null`: this plan has one arm. An arm is one execution of the scope with one version. Step 10 adds a second arm.
- `max_calls` is the budget, the upper limit of model calls this plan may make. Set a lower one with `--max-calls`.
- `plan_ttl_seconds: 900`: the plan expires after 15 minutes. After that, make a new plan.
- `preview...messages` is the exact request for the first call, with your ticket already filled in.

You also stored two values. `PLAN` is the plan ID. `DIGEST` is the `plan_digest`, a fingerprint of the plan you reviewed.

| Scope | What runs | Needs |
| --- | --- | --- |
| `workflow` | Every call, starting from the input | Only the input |
| `prompt` | One call | `--target` and `--call`, plus saved outputs when the call reads another agent |
| `agent` | Every call of one agent | `--target`, plus saved outputs when the agent depends on another |
| `downstream` | One agent and every agent after it | `--target`, plus saved outputs when the agent depends on another |

## 6. Run the plan

`platform run` executes a stored plan. `--expected-plan-digest` makes the run refuse unless the plan is the one you reviewed. First see the refusal, with a wrong digest:

```sh
contextplay platform run helpdesk "$PLAN" --expected-plan-digest bad
```

```text
{"code":"STALE_PLAN","message":"Plan integrity could not be verified. Review a fresh plan.","trace_id":"<trace id>"}
```

![Terminal showing this command and its output](screenshots/term-a3de0f1176f7.png)

Now run it with the digest from the preview:

```sh
contextplay platform run helpdesk "$PLAN" --expected-plan-digest "$DIGEST" > run.json
.venv/bin/python pick.py run.json status actual_calls baseline candidate.status candidate.steps
.venv/bin/python pick.py run.json candidate.outputs candidate.output candidate.counts candidate.metrics.cost_usd
RUN=$(.venv/bin/python pick.py --raw run.json id)
```

```text
status: "completed"
actual_calls: 2
baseline: null
candidate.status: "success"
candidate.steps: ["triage", "reply"]
candidate.outputs: {"reply": "Be brief and polite. Summary: My invoice is wrong", "triage": "Summary: My invoice is wrong"}
candidate.output: "Be brief and polite. Summary: My invoice is wrong"
candidate.counts: {"fixture_read": 0, "model": 2, "tool": 0, "write": 0}
candidate.metrics.cost_usd: 0
```

![Terminal showing this command and its output](screenshots/term-35b9f3f67303.png)

What this shows:

- `status: "completed"` and `candidate.status: "success"`: the run finished and its one arm succeeded. The command exits with a nonzero code when either is different.
- `actual_calls: 2` matches the two calls the plan estimated.
- `candidate.steps` is the order the agents ran in.
- `candidate.outputs` holds the result of each agent. `triage` produced `Summary: My invoice is wrong`.
- `candidate.output` is the result of the workflow: **Be brief and polite. Summary: My invoice is wrong**. It is the system prompt of `reply/draft`, then the summary from `triage`.
- `candidate.counts` counts what happened: 2 model calls, 0 tool calls, 0 fixture reads, 0 writes.
- `cost_usd: 0`: the offline model costs nothing.

The full report in `run.json` also holds the request and response of each call and an ordered event list. Step 17 reads that list.

### See the run in the browser

Reload the page and click **Runs** in the sidebar. Under **Run history**, click **Inspect** on the only run.

![Run details in the workbench showing a successful candidate output with 2 model calls and the messages of the Triage Summarize call](screenshots/platform-02-run-details.png)

**Candidate output** is marked **Success**, with **Model calls** 2 and the output text from the terminal. Under **Model calls**, the first call is open: `Triage / Summarize · visit 1`. **Ordered messages** shows the system and user message that call received.

## 7. Save a version of context overrides

An edit on this page is an override: a new value for one dimension of one call. A version is a saved map of overrides, laid out as agent, then call, then dimension. A version never changes after you save it.

Save this file as `warm.yaml`:

```yaml
reply:
  draft:
    system_prompt: Be warm and specific.
```

It says: for the agent `reply`, the call `draft`, replace the `system_prompt`. Every other dimension keeps the value from the manifest.

```sh
contextplay platform version helpdesk warm.yaml --parent "$BASE" > warm.json
.venv/bin/python pick.py warm.json id parent_version context
.venv/bin/python pick.py warm.json effective_context.reply.draft.system_prompt effective_context.triage.summarize.system_prompt
WARM=$(.venv/bin/python pick.py --raw warm.json id)
```

```text
id: "fdd3b9e12d59602b7f7cd78a4468aa6677bb345f7c6e08eea3377aa6c4740178"
parent_version: "bc3395a0c890b1bb37e97774db637d5eb4c2c4c2ecd54b279a97e7dd31caac4c"
context: {"reply": {"draft": {"system_prompt": "Be warm and specific."}}}
effective_context.reply.draft.system_prompt: "Be warm and specific."
effective_context.triage.summarize.system_prompt: "Summarize the ticket in one line."
```

![Terminal showing this command and its output](screenshots/term-9acec3a8f7b7.png)

What this shows:

- `id` is the version ID, a digest of its content. Saving the same file again returns the same ID.
- `parent_version` records which version this one was made from. `--parent` sets it.
- `context` is the complete map of overrides in this version. It holds only what you changed.
- `effective_context` is what each call receives: the manifest values with the overrides applied. `reply/draft` has the new prompt. `triage/summarize` is untouched.

Saving a version changes nothing that runs. No branch moved and nothing was released.

## 8. Diff two versions

`platform diff` compares the effective context of two versions and lists each changed path.

```sh
contextplay platform diff helpdesk "$BASE" "$WARM"
```

```text
{
  "after": "fdd3b9e12d59602b7f7cd78a4468aa6677bb345f7c6e08eea3377aa6c4740178",
  "before": "bc3395a0c890b1bb37e97774db637d5eb4c2c4c2ecd54b279a97e7dd31caac4c",
  "changes": [
    {
      "after": "Be warm and specific.",
      "before": "Be brief and polite.",
      "op": "replace",
      "path": "/reply/draft/system_prompt"
    }
  ],
  "resource": "versions"
}
```

![Terminal showing this command and its output](screenshots/term-57573e7f83f1.png)

What this shows:

- `changes` has one entry, so the two versions differ in exactly one place.
- `path` is `/reply/draft/system_prompt`: agent, call, dimension.
- `op: "replace"` with `before` and `after` shows the old and the new value.
- `resource: "versions"` says version IDs were compared. Step 11 compares runs.

## 9. Branch and save on the branch

A branch is a name that points at a version. A version ID is long and never changes. A branch name is short and moves forward each time you save on it. `platform branch` takes the workflow, a new branch name and the version to start from.

```sh
contextplay platform branch helpdesk friendly "$BASE" > branch.json
.venv/bin/python pick.py branch.json id generation version
contextplay platform version helpdesk warm.yaml --branch friendly --generation 1 > /dev/null
contextplay platform show helpdesk branches friendly > friendly.json
.venv/bin/python pick.py friendly.json id generation version
```

```text
id: "friendly"
generation: 1
version: "bc3395a0c890b1bb37e97774db637d5eb4c2c4c2ecd54b279a97e7dd31caac4c"
id: "friendly"
generation: 2
version: "fdd3b9e12d59602b7f7cd78a4468aa6677bb345f7c6e08eea3377aa6c4740178"
```

![Terminal showing this command and its output](screenshots/term-51232768796e.png)

What this shows:

- The new branch starts at `generation` 1 and points at the default version.
- `platform version ... --branch friendly --generation 1` saves the version and moves the branch to it. `--generation` is the generation you expect the branch to be at.
- After the save the branch is at generation 2 and points at the warm version from step 7.

The generation is a counter that protects you from overwriting someone else's work. Send the same command again, still claiming generation 1:

```sh
contextplay platform version helpdesk warm.yaml --branch friendly --generation 1
```

```text
{"code":"STALE_GENERATION","message":"Expected generation 1, found 2","trace_id":"<trace id>"}
```

![Terminal showing this command and its output](screenshots/term-ee8c55f192ff.png)

The branch is already at generation 2, so the save is refused and the branch does not move.

### See versions and branches in the browser

Reload the page and click **Versions**.

![Versions view listing the house-tone component, two bindings, two context versions and the branches friendly and main](screenshots/platform-03-versions.png)

**Context versions** lists the warm version as `fdd3b9e12d · from bc3395a0c8` above **Default · bc3395a0c8**. The short codes are the first ten characters of the IDs in your terminal. **Branches** shows **friendly** at Generation 2 and **main** at Generation 1. **Binding directory** lists the two bindings from step 4. **Shared components** lists `house-tone`, which step 16 uses.

## 10. Compare a baseline arm and a candidate arm

One run of the new version shows its output. It does not show what changed. For that you run two arms from the same input: a baseline arm with the old version and a candidate arm with the new one. Add `--baseline` to the plan.

```sh
contextplay platform plan helpdesk "$WARM" --scope workflow --input ticket.json --baseline "$BASE" > pair-plan.json
.venv/bin/python pick.py pair-plan.json estimated_calls decision.arm_inferences decision.total_inferences diff
```

```text
estimated_calls: 4
decision.arm_inferences: 2
decision.total_inferences: 4
diff: [{"after": "Be warm and specific.", "before": "Be brief and polite.", "op": "replace", "path": "/reply/draft/system_prompt"}]
```

![Terminal showing this command and its output](screenshots/term-bf783a5c94de.png)

What this shows:

- `arm_inferences: 2`: each arm makes two model calls.
- `total_inferences: 4` and `estimated_calls: 4`: two arms, two calls each.
- `diff` is the context difference between the two versions, known before anything runs.

Run the paired plan:

```sh
contextplay platform run helpdesk "$(.venv/bin/python pick.py --raw pair-plan.json id)" --expected-plan-digest "$(.venv/bin/python pick.py --raw pair-plan.json plan_digest)" > pair-run.json
.venv/bin/python pick.py pair-run.json status actual_calls failed_arms baseline.output candidate.output first_divergence
PAIR=$(.venv/bin/python pick.py --raw pair-run.json id)
```

```text
status: "completed"
actual_calls: 4
failed_arms: 0
baseline.output: "Be brief and polite. Summary: My invoice is wrong"
candidate.output: "Be warm and specific. Summary: My invoice is wrong"
first_divergence: {"agent": "reply", "call": "draft", "index": 1, "visit": 1}
```

![Terminal showing this command and its output](screenshots/term-3895bb472b51.png)

What this shows:

- `actual_calls: 4` and `failed_arms: 0`: both arms ran completely.
- `baseline.output` still starts with `Be brief and polite.`. `candidate.output` starts with `Be warm and specific.`.
- `first_divergence` names the first call where the two arms differ: `reply/draft`, visit 1. `index: 1` is its position in the list of calls, counted from 0. The call before it, `triage/summarize`, was identical in both arms.

### See the comparison in the browser

Reload the page, click **Runs**, and click **Inspect** on the top run in **Run history**. The newest run is listed first.

![Run details for the paired run showing Fresh baseline comparison, the first visible divergence at Reply Draft visit 1 and the candidate output Be warm and specific](screenshots/platform-04-paired-run.png)

**Fresh baseline comparison** appears only for a run with two arms. **First visible divergence** reads `Reply / Draft / visit 1`, the same call the terminal named. **Candidate output** shows the new reply. Open **Structural comparison** to read the differences path by path.

## 11. Diff two runs

`platform diff --runs` compares the candidate arm of two runs, field by field. Compare the single run from step 6 with the paired run from step 10. The report is long because digests and timings differ too, so print three telling paths:

```sh
contextplay platform diff helpdesk "$RUN" "$PAIR" --runs > run-diff.json
.venv/bin/python -c 'import json; [print(c["path"], "|", c["before"], "->", c["after"]) for c in json.load(open("run-diff.json"))["changes"] if c["path"] in ("/calls/1/request/messages/0/content", "/output", "/metrics/tokens")]'
```

```text
/calls/1/request/messages/0/content | Be brief and polite. -> Be warm and specific.
/metrics/tokens | 631 -> 633
/output | Be brief and polite. Summary: My invoice is wrong -> Be warm and specific. Summary: My invoice is wrong
```

![Terminal showing this command and its output](screenshots/term-2f78ed731465.png)

What this shows:

- `/calls/1/request/messages/0/content` is the system message of the second call. It changed from the old rule to the new one.
- `/metrics/tokens` rose by 2. The offline model does not count real tokens. It estimates them from the size of the request and the answer.
- `/output` is the workflow result.

No path under `/calls/0` holds a changed request or response, because `triage/summarize` received the same context in both runs. Open `run-diff.json` to see every path.

## 12. Replay one call from saved outputs

Running the whole workflow to test one call is wasteful when the workflow is large. Prompt scope runs one call. Here that call is `reply/draft`, and its user prompt reads the result of `triage`. That result has to come from somewhere. First plan without it:

```sh
contextplay platform plan helpdesk "$WARM" --scope prompt --target reply --call draft --input ticket.json
```

```text
{"code":"BOUNDARY_REQUIRED","message":"verified prior outputs for this workflow and entry are required","trace_id":"<trace id>"}
```

![Terminal showing this command and its output](screenshots/term-150eca509685.png)

The plan is refused. The fix is `--boundary-run`: the ID of a completed workflow run with the same input. ContextPlay takes the saved `triage` output from that run and feeds it to the call.

```sh
contextplay platform plan helpdesk "$WARM" --scope prompt --target reply --call draft --input ticket.json --boundary-run "$PAIR" > prompt-plan.json
.venv/bin/python pick.py prompt-plan.json scope estimated_calls decision.action
contextplay platform run helpdesk "$(.venv/bin/python pick.py --raw prompt-plan.json id)" > prompt-run.json
.venv/bin/python pick.py prompt-run.json actual_calls candidate.steps candidate.output
```

```text
scope: "prompt"
estimated_calls: 1
decision.action: {"kind": "infer_one", "occurrence": {"agent": "reply", "call": "draft", "visit": 1}}
actual_calls: 1
candidate.steps: ["reply"]
candidate.output: "Be warm and specific. Summary: My invoice is wrong"
```

![Terminal showing this command and its output](screenshots/term-dfaf16462246.png)

What this shows:

- `infer_one` means the planner approved exactly one call: `reply/draft`, visit 1.
- `actual_calls: 1`: only that call ran. `triage` did not run again.
- The output is the same as the candidate arm in step 10, at half the calls.

This is replay in prompt scope. It works because a completed run holds saved outputs for the same workflow and the same input. Change the ticket and the boundary no longer fits.

## 13. Import datasets with a split

One ticket is an anecdote. A dataset is a named list of test cases. Each case has an `id`, an `input` and `checks` on the output. A dataset version never changes after import.

The split is the role a dataset plays:

| Split | Used for |
| --- | --- |
| `development` | Trying candidates and choosing a winner |
| `selection` | An optional second set for choosing among the best candidates |
| `holdout` | Confirming the winner on cases that played no part in choosing it |

Save this file as `development.yaml`:

```yaml
name: helpdesk-development
split: development
cases:
  - id: invoice
    group: billing
    input: {ticket: My invoice is wrong}
    checks:
      - {path: "", contains: warm}
```

Save this file as `holdout.yaml`:

```yaml
name: helpdesk-holdout
split: holdout
cases:
  - id: password
    group: account
    input: {ticket: I cannot reset my password}
    checks:
      - {path: "", contains: warm}
```

Field by field:

| Field | What it does |
| --- | --- |
| `name` | A label for the dataset. |
| `split` | The role, from the table above. |
| `cases[].id` | A name for the case. The two splits must not share case IDs, inputs or groups. |
| `cases[].group` | A label for the independent source of a case, such as one customer. |
| `cases[].input` | The run input. It must fit the `entry_schema` of the manifest. |
| `cases[].checks` | Assertions on the output. `path` is a JSON Pointer into the result. The empty path `""` means the whole result. `contains` passes when the text is found. The other check types are `equals`, `excludes` and `exists`. |

Both cases ask the same question: does the reply contain the word `warm`?

```sh
contextplay platform dataset helpdesk development.yaml > dev.json
contextplay platform dataset helpdesk holdout.yaml > hold.json
.venv/bin/python pick.py dev.json name split version case_count cases.0.id
.venv/bin/python pick.py hold.json name split version case_count
.venv/bin/python -c 'import json; print("cases" in json.load(open("hold.json")))'
DEV=$(.venv/bin/python pick.py --raw dev.json id)
HOLD=$(.venv/bin/python pick.py --raw hold.json id)
```

```text
name: "helpdesk-development"
split: "development"
version: 1
case_count: 1
cases.0.id: "invoice"
name: "helpdesk-holdout"
split: "holdout"
version: 1
case_count: 1
False
```

![Terminal showing this command and its output](screenshots/term-36902cc39693.png)

What this shows:

- Each import returns a dataset `version` and a `case_count`.
- The development response includes its `cases`. The holdout response does not: the last line prints `False`. Holdout cases stay in the store so that nobody tunes a candidate against them.
- `DEV` and `HOLD` now hold the two dataset IDs.

### See the datasets in the browser

Reload the page and click **Datasets**.

![Dataset catalog with helpdesk-holdout marked Holdout and helpdesk-development marked Development, one case each](screenshots/platform-05-datasets.png)

Both datasets are listed with their split and case count. The development dataset has a **Cases and output checks** section you can open. The holdout dataset shows the line "Independent holdout case bodies are private." in its place.

## 14. Run an experiment matrix with a check

An experiment matrix lists candidate values for one or more dimensions. ContextPlay builds a version for each combination and runs each one against every development case, paired with the baseline. Check results give each candidate a `quality` score from 0 to 1.

Write the matrix. The shell fills in the baseline version and the development dataset:

```sh
cat > matrix.yaml <<EOF
baseline: $BASE
scope: workflow
dataset: $DEV
dimensions:
  - path: /reply/draft/system_prompt
    values:
      - Be warm and specific.
      - Be terse.
EOF
contextplay platform experiment helpdesk matrix.yaml --check > exp-dev.json
echo "exit code: $?"
.venv/bin/python pick.py exp-dev.json status estimated_calls actual_calls
.venv/bin/python pick.py exp-dev.json variants.0.context variants.0.metrics.quality variants.0.baseline_metrics.quality
.venv/bin/python pick.py exp-dev.json variants.1.context variants.1.metrics.quality
.venv/bin/python pick.py exp-dev.json winner winner_version release_decision evidence
```

```text
exit code: 1
status: "completed"
estimated_calls: 8
actual_calls: 8
variants.0.context: {"reply": {"draft": {"system_prompt": "Be warm and specific."}}}
variants.0.metrics.quality: 1.0
variants.0.baseline_metrics.quality: 0.0
variants.1.context: {"reply": {"draft": {"system_prompt": "Be terse."}}}
variants.1.metrics.quality: 0.0
winner: "variant-1"
winner_version: "fdd3b9e12d59602b7f7cd78a4468aa6677bb345f7c6e08eea3377aa6c4740178"
release_decision: {"reasons": ["INDEPENDENT_HOLDOUT_REQUIRED"], "status": "review_required"}
evidence: null
```

![Terminal showing this command and its output](screenshots/term-c89da5ea2e3a.png)

What this shows:

- `dimensions` in the file has one path with two values, so the matrix has two variants.
- `actual_calls: 8`: two variants, one case, two arms, two calls per arm.
- `variant-1`, "Be warm and specific.", scores `quality` 1.0. Its output contains `warm`. The baseline scores 0.0.
- `variant-2`, "Be terse.", scores 0.0.
- `winner` is `variant-1`. `winner_version` is the version saved for it. It equals the `WARM` ID from step 7, because the content is the same.
- `evidence: null` and `release_decision.status: "review_required"` with the reason `INDEPENDENT_HOLDOUT_REQUIRED`: a winner on development cases is not release evidence.
- **exit code: 1**. `--check` makes the command fail unless the experiment completed and produced release evidence. The experiment itself completed. The JSON still went to standard output.

Release evidence is a record that the winner, and only the winner, was run once against the holdout cases and passed. Add the holdout dataset and run again:

```sh
printf 'holdout: %s\n' "$HOLD" >> matrix.yaml
contextplay platform experiment helpdesk matrix.yaml --check > exp.json
echo "exit code: $?"
.venv/bin/python pick.py exp.json status actual_calls winner release_decision
.venv/bin/python pick.py exp.json holdout.completed_pairs holdout.metrics.quality holdout.baseline_metrics.quality
.venv/bin/python pick.py exp.json evidence.claim.execution evidence.claim.grader evidence.claim.quality_gate
.venv/bin/python pick.py exp.json holdout.paired_quality.independent_groups holdout.paired_quality.minimum_groups holdout.paired_quality.unavailable_reason
EXP=$(.venv/bin/python pick.py --raw exp.json id)
```

```text
exit code: 0
status: "completed"
actual_calls: 12
winner: "variant-1"
release_decision: {"reasons": [], "status": "eligible"}
holdout.completed_pairs: 1
holdout.metrics.quality: 1.0
holdout.baseline_metrics.quality: 0.0
evidence.claim.execution: "offline"
evidence.claim.grader: "assertions-v1"
evidence.claim.quality_gate: {"independent_groups": 1, "labeled_cases": 1, "required_slices_checked": 0, "status": "eligible", "temporal_order_checked": false}
holdout.paired_quality.independent_groups: 1
holdout.paired_quality.minimum_groups: 5
holdout.paired_quality.unavailable_reason: "INSUFFICIENT_SOURCE_GROUPS"
```

![Terminal showing this command and its output](screenshots/term-bf80ae96e4e2.png)

What this shows:

- `actual_calls: 12`: the 8 development calls, plus 4 for the winner and the baseline on the holdout case.
- `holdout.metrics.quality: 1.0` against a baseline of 0.0, on a ticket the search never saw.
- `release_decision.status: "eligible"` with no reasons, and `evidence` is now an object with a `claim` and a `digest`.
- `claim.execution: "offline"` and `claim.grader: "assertions-v1"` state how the evidence was made: offline runs, scored by your checks.
- `quality_gate` shows the thresholds that were applied: 1 labeled case, 1 independent group.
- **exit code: 0**. Use this command in CI: it fails the build until a change has passing evidence.

**Limit.** Read the last line of the output. `paired_quality` is a statistical confidence estimate, and it is unavailable: it needs 5 independent groups and this holdout has 1. The gate passed because the starter `config.yaml` sets tutorial thresholds under `platform.evaluation`: `min_independent_groups: 1` and `min_holdout_quality: 1.0`. One synthetic case and an offline model that repeats its prompt prove the mechanism works. They are not evidence about a real model. Raise the thresholds and add cases before you rely on this gate.

The help lists an `--optimize` flag. In this local workspace the same matrix file gave the same variants, scores, winner and release decision with and without it.

### See the experiment in the browser

Reload the page and click **Experiments**. Under **Experiment history**, click **Inspect** on the top entry.

![Experiment results with 2 variants, 12 model calls, winner variant-1, release decision Eligible and holdout paired quality unavailable](screenshots/platform-06-experiment.png)

The tiles repeat the terminal: **Variants** 2, **Model calls** 12, **Winner** variant-1, **Evidence** Ready for review. **Release decision** is **Eligible**. The table ranks Variant 1 with quality 1 above Variant 2 with quality 0. **Holdout paired quality** shows the limit in plain words: 1 independent source group, 5 required, and "Too few independent source groups."

## 15. Submit a review and stage the winner

`platform submit` sends a file to one named resource of a workflow. It is how review and release requests are made. A review records a decision about one experiment for one environment. An environment is a named place a version is released to, such as `staging`.

```sh
printf '{"experiment":"%s","environment":"staging","decision":"approve","notes":"Reviewed the holdout evidence."}\n' "$EXP" > review.json
contextplay platform submit helpdesk reviews review.json > reviewed.json
.venv/bin/python pick.py reviewed.json decision environment reviewer expected_generation version
```

```text
decision: "approve"
environment: "staging"
reviewer: "local"
expected_generation: 0
version: "fdd3b9e12d59602b7f7cd78a4468aa6677bb345f7c6e08eea3377aa6c4740178"
```

![Terminal showing this command and its output](screenshots/term-d778304ddaab.png)

What this shows:

- The review file names the experiment, the environment and the decision.
- `reviewer: "local"`: in a local workspace there is one actor, and it may review its own experiment. The team service separates the reviewer from the author.
- `version` is the winner. The review is tied to that exact version and to the evidence digest.
- `expected_generation: 0`: the `staging` environment has never been changed.

A review moves nothing. A transition does. The `stage` action puts the reviewed version into `staging`:

```sh
printf '{"environment":"staging","action":"stage","review":"%s","expected_generation":0}\n' "$(.venv/bin/python pick.py --raw reviewed.json id)" > stage.json
contextplay platform submit helpdesk transitions stage.json > staged.json
.venv/bin/python pick.py staged.json id generation version previous canary
```

```text
id: "staging"
generation: 1
version: "fdd3b9e12d59602b7f7cd78a4468aa6677bb345f7c6e08eea3377aa6c4740178"
previous: "bc3395a0c890b1bb37e97774db637d5eb4c2c4c2ecd54b279a97e7dd31caac4c"
canary: null
```

![Terminal showing this command and its output](screenshots/term-40fcd9a6868e.png)

What this shows:

- `staging` is now at `generation` 1 and holds the warm version.
- `previous` is the version it replaced: the default one.
- `canary: null`: no partial rollout is active.

An application asks which version to use with the `resolve` resource:

```sh
printf '%s\n' '{"environment":"staging"}' > resolve.json
contextplay platform submit helpdesk resolve resolve.json > resolved.json
.venv/bin/python pick.py resolved.json environment generation canary context version
```

```text
environment: "staging"
generation: 1
canary: false
context: {"reply": {"draft": {"system_prompt": "Be warm and specific."}}}
version: "fdd3b9e12d59602b7f7cd78a4468aa6677bb345f7c6e08eea3377aa6c4740178"
```

![Terminal showing this command and its output](screenshots/term-76a46c2278e8.png)

`context` is the override map an application would apply: the new tone rule for `reply/draft`. This is the release: the context changed and the code did not.

### See the release in the browser

Reload the page and click **Releases**.

![Releases view with Staging at generation 1 on version fdd3b9e12d, Production at generation 0, one approving review and one audit log entry](screenshots/platform-07-releases.png)

**Staging** is at Generation 1 and its **Stable version** is `fdd3b9e12d`, the warm version. **Production** is still at Generation 0 on the default version. **Reviews** holds your approval for Staging. **Audit log** has one entry: `Staging · Stage · generation 1`.

## 16. Find and edit a shared component

In step 2 you gave the fragment `tone` the component ID `house-tone`. A component is a shared piece of context with a project-wide ID. Three commands work with it.

`component-impact` lists the registered workflows that depend on a component:

```sh
contextplay platform component-impact house-tone
```

```text
{
  "component": "house-tone",
  "items": [
    {
      "bindings": {
        "reply/draft": [
          "system_prompt"
        ]
      },
      "direct_bindings": {},
      "downstream_agents": [
        "reply"
      ],
      "fragment": "tone",
      "id": "helpdesk",
      "reverse_dependencies": {
        "tone": [
          "reply_rule"
        ]
      },
      "revision": "84f06d1994669557cf00dce57bb2a02f62f65ed4aea772d0e5e0d505f08511e1"
    }
  ],
  "scope": "visible_workflows"
}
```

![Terminal showing this command and its output](screenshots/term-afbcdab6a08b.png)

What this shows:

- `items` has one workflow, `helpdesk`. A second workflow that maps a fragment to `house-tone` would appear here too.
- `bindings` lists the calls and dimensions the component reaches: the `system_prompt` of `reply/draft`.
- `direct_bindings` is empty and `reverse_dependencies` shows why: the call includes `reply_rule`, and `reply_rule` includes `tone`.
- `downstream_agents` lists the agents affected by a change.
- `revision` is a digest that identifies the current content of the component.
- The report holds no prompt text.

`component-source` reads the content pinned to one version:

```sh
contextplay platform component-source helpdesk "$BASE" house-tone > source.json
.venv/bin/python pick.py source.json component fragment basis source_json
REVISION=$(.venv/bin/python pick.py --raw source.json revision)
```

```text
component: "house-tone"
fragment: "tone"
basis: "registration"
source_json: "\"Be brief and polite.\""
```

![Terminal showing this command and its output](screenshots/term-c2e137abfb19.png)

`basis: "registration"` means this content came from the manifest. `source_json` is the content as JSON text.

`component-revision` changes a component on one branch, in two steps. The first step is a preview. It needs a branch, the generation of that branch and the revision you are replacing. Use a new branch that has no overrides:

```sh
contextplay platform branch helpdesk tone-edit "$BASE" > /dev/null
printf '%s\n' 'Be brief, polite and concrete.' > tone.yaml
contextplay platform component-revision helpdesk house-tone tone.yaml --branch tone-edit --generation 1 --revision "$REVISION" > tone-preview.json
.venv/bin/python pick.py tone-preview.json branch generation bindings changes
contextplay platform show helpdesk branches tone-edit > tone-branch.json
.venv/bin/python pick.py tone-branch.json generation
```

```text
branch: "tone-edit"
generation: 1
bindings: {"reply/draft": ["system_prompt"]}
changes: [{"after": "Be brief, polite and concrete.", "before": "Be brief and polite.", "op": "replace", "path": "/reply/draft/system_prompt"}]
generation: 1
```

![Terminal showing this command and its output](screenshots/term-2ac9c62dd5f9.png)

What this shows:

- `changes` lists every context field the edit would change, with `before` and `after`.
- The branch is still at generation 1. A preview saves nothing.
- The preview also returns a `preview_digest`, a fingerprint of what you reviewed.

The second step repeats the command and adds `--apply` with that digest:

```sh
contextplay platform component-revision helpdesk house-tone tone.yaml --branch tone-edit --generation 1 --revision "$REVISION" --apply "$(.venv/bin/python pick.py --raw tone-preview.json preview_digest)" > tone-saved.json
.venv/bin/python pick.py tone-saved.json generation version.context version.parent_version
contextplay platform component-source helpdesk "$(.venv/bin/python pick.py --raw tone-saved.json version.id)" house-tone > source-after.json
.venv/bin/python pick.py source-after.json basis source_json
```

```text
generation: 2
version.context: {"reply": {"draft": {"system_prompt": "Be brief, polite and concrete."}}}
version.parent_version: "bc3395a0c890b1bb37e97774db637d5eb4c2c4c2ecd54b279a97e7dd31caac4c"
basis: "component_revision"
source_json: "\"Be brief, polite and concrete.\""
```

![Terminal showing this command and its output](screenshots/term-af870b61ec41.png)

What this shows:

- The branch moved to generation 2 and points at a new version.
- That version carries the new text for `reply/draft`.
- `basis: "component_revision"`: on this version the component content comes from your edit, not from the manifest.

Only the branch `tone-edit` changed. `main`, `friendly` and `staging` keep their versions. To release this edit you would run steps 10 to 15 with the new version.

### See the component in the browser

Reload the page and click **Versions**. Under **Shared components**, click **Inspect** next to `house-tone`.

![Dialog for the house-tone component showing its current revision, one visible registration for helpdesk and the component text Be brief and polite](screenshots/platform-08-component.png)

The dialog is the browser form of `component-impact` and `component-source`. **Visible registrations · 1** lists `helpdesk`, the call `reply/draft`, the include chain `tone → reply_rule` and the affected agent. The browser is looking at the branch `main`, so **Component text** still reads `Be brief and polite.`. Your edit lives on `tone-edit` only. Click **Cancel** to close the dialog.

## 17. Inspect a trace

There are two different things called a trace here. Know which one you are reading.

The first is inside every run report. It is the ordered list of events of that run:

```sh
.venv/bin/python -c 'import json; [print(e["sequence"], e["kind"], "/".join(x for x in (e.get("agent"), e.get("call")) if x)) for e in json.load(open("run.json"))["candidate"]["trace"]]'
```

```text
1 agent_start triage
2 model_start triage/summarize
3 model_end triage/summarize
4 agent_end triage
5 agent_start reply
6 model_start reply/draft
7 model_end reply/draft
8 agent_end reply
```

![Terminal showing this command and its output](screenshots/term-d809cf958533.png)

Each line is one event: its sequence number, its kind, and the agent with the call when there is one. This is the fastest way to see what a platform run did, in order.

The second is the `platform trace` command. It does not read platform runs. Ask it for the run from step 6:

```sh
contextplay platform trace helpdesk "$RUN"
```

```text
{"code":"NOT_FOUND","message":"The requested platform resource does not exist","trace_id":"<trace id>"}
```

![Terminal showing this command and its output](screenshots/term-05ab917d8238.png)

`platform trace` reads observation metadata: small event records that an application sends while it runs. Each record says that something happened and in what order. It carries no prompt and no answer. Send two such records by hand. They arrive out of order, and the one in the middle is missing.

Save this file as `events.json`:

```json
{"producer": "probe", "events": [
  {"protocol": "1.0", "id": "end", "run": "ticket/1", "invocation": "draft", "attempt": 1, "seq": 3, "parents": [], "kind": "complete", "boundary": "client", "fidelity": "opaque", "policy": "eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee", "artifact": null},
  {"protocol": "1.0", "id": "start", "run": "ticket/1", "invocation": "draft", "attempt": 1, "seq": 1, "parents": [], "kind": "request", "boundary": "client", "fidelity": "opaque", "policy": "eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee", "artifact": null}
]}
```

| Event field | Meaning |
| --- | --- |
| `protocol` | The event format. It must be `1.0`. |
| `id` | A unique name for the event. |
| `run` | The run the event belongs to. You choose it. Here it is `ticket/1`. |
| `invocation` | The call inside that run. |
| `attempt` | Which try of the call, counted from 1. |
| `seq` | The position of the event inside the attempt, counted from 1. Position 1 is always the `request` event. |
| `parents` | A list of other invocation names this one follows from. Empty here. |
| `kind` | One of `request`, `part`, `complete`, `failed` or `cancelled`. `request` starts an attempt. The last three end it. |
| `boundary` | Where the event was recorded: `framework`, `client` or `transport`. |
| `fidelity` | How faithful the recorder says its view was: `complete`, `transformed`, `incomplete` or `opaque`. |
| `policy` | 64 lowercase hexadecimal characters that name the capture policy. This value is a placeholder. |
| `artifact` | `null` or a reference label. `null` here, so only metadata is sent. |

```sh
contextplay platform submit helpdesk events:batch events.json
contextplay platform trace helpdesk ticket/1 > trace-1.json
.venv/bin/python pick.py trace-1.json outcome revision event_count nodes.0.attempts.0.events nodes.0.attempts.0.missing_ranges replay_eligible
```

```text
{
  "accepted": 2,
  "accepted_ids": [
    "end",
    "start"
  ],
  "duplicate": 0,
  "duplicate_ids": [],
  "revisions": {
    "ticket/1": 1
  }
}
outcome: "incomplete"
revision: 1
event_count: 2
nodes.0.attempts.0.events: ["start", "end"]
nodes.0.attempts.0.missing_ranges: [[2, 2]]
replay_eligible: false
```

![Terminal showing this command and its output](screenshots/term-1681142765f5.png)

What this shows:

- The batch was accepted: 2 events, 0 duplicates. The trace for `ticket/1` is at revision 1.
- The trace puts the events in sequence order, `start` then `end`, although `end` arrived first.
- `missing_ranges: [[2, 2]]`: sequence number 2 never arrived, so the `outcome` is `incomplete`.
- `replay_eligible: false`. This is always false for a trace. Observation never enables replay by itself: replay needs approved inputs, and a trace holds none.

Save this file as `events-late.json`:

```json
{"producer": "probe", "events": [
  {"protocol": "1.0", "id": "middle", "run": "ticket/1", "invocation": "draft", "attempt": 1, "seq": 2, "parents": [], "kind": "part", "boundary": "client", "fidelity": "opaque", "policy": "eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee", "artifact": null}
]}
```

```sh
contextplay platform submit helpdesk events:batch events-late.json > /dev/null
contextplay platform trace helpdesk ticket/1 > trace-2.json
.venv/bin/python pick.py trace-2.json outcome revision event_count nodes.0.attempts.0.events nodes.0.attempts.0.missing_ranges
contextplay platform trace helpdesk ticket/1 --revision 1 > trace-old.json
.venv/bin/python pick.py trace-old.json outcome revision event_count
contextplay platform trace helpdesk --outcome complete > trace-list.json
.venv/bin/python pick.py trace-list.json items.0.run items.0.outcome items.0.revision items.0.event_count
```

```text
outcome: "complete"
revision: 2
event_count: 3
nodes.0.attempts.0.events: ["start", "middle", "end"]
nodes.0.attempts.0.missing_ranges: []
outcome: "incomplete"
revision: 1
event_count: 2
items.0.run: "ticket/1"
items.0.outcome: "complete"
items.0.revision: 2
items.0.event_count: 3
```

![Terminal showing this command and its output](screenshots/term-b48b37894e42.png)

What this shows:

- The late event filled the gap. Revision 2 is `complete` with three events in order.
- `--revision 1` still returns the earlier, incomplete view. A trace revision is never rewritten.
- Without a run argument, `platform trace` lists traces. `--outcome` filters the list. `--binding`, `--workflow-version`, `--since` and `--until` filter it too, and `--limit` with `--cursor` pages through it.
- Add `--fragments` to a run to list its raw events in arrival order instead of the assembled view.

## 18. Know what needs the team service

Everything so far ran in one local workspace with one actor. Some commands exist for the team service, which adds shared storage on PostgreSQL, separate identities and a job queue. In a local workspace they answer with an error. These are the real answers.

`--queue` hands a run or an experiment to a team worker through the PostgreSQL queue:

```sh
contextplay platform run helpdesk "$PLAN" --queue
```

```text
{"code":"NOT_FOUND","message":"The requested platform resource does not exist","trace_id":"<trace id>"}
```

![Terminal showing this command and its output](screenshots/term-11ff968956db.png)

There is no queue in a local workspace, so the route does not exist. `platform experiment --queue` gives the same answer. `--queue` cannot be combined with `--check`.

Governed review resources need a governed team:

```sh
printf '%s\n' '{}' > empty.json
contextplay platform submit helpdesk signoffs empty.json
```

```text
{"code":"POLICY_DENIED","message":"A governed team is required","trace_id":"<trace id>"}
```

![Terminal showing this command and its output](screenshots/term-1a65e50ad853.png)

`platform submit` accepts 17 resources. This is what each did in the local workspace:

| Resource | Purpose | Local result |
| --- | --- | --- |
| `reviews` | Approve or reject an experiment for an environment | Works (step 15) |
| `transitions` | Stage, canary, promote or roll back an environment | `stage` works (step 15) |
| `resolve` | Ask which version an environment serves | Works (step 15) |
| `merge` | Merge a version into a branch | Works ([Try it yourself](#try-it-yourself)) |
| `events:batch` | Send observation metadata for traces | Works (step 17) |
| `signoffs` | Owner signoff before review | `POLICY_DENIED`: A governed team is required |
| `exceptions` | Request an exception | `POLICY_DENIED`: A governed team is required |
| `exception-decisions` | Decide an exception | `POLICY_DENIED`: A governed team is required |
| `followups` | Record follow-up work | `POLICY_DENIED`: A governed team is required |
| `binding-renames` | Propose a new public call name | `POLICY_DENIED`: Current governed binding authority is required |
| `binding-archives` | Propose to retire a public call name | `POLICY_DENIED`: Current governed binding authority is required |
| `binding-decisions` | Decide a rename or archive | `POLICY_DENIED`: Current governed binding authority is required |
| `revision-scan` | Find old versions to collect | `POLICY_DENIED`: Revision collection is disabled for this workflow |
| `revision-collect` | Remove collected versions | `POLICY_DENIED`: Revision collection is disabled for this workflow |
| `revoke` | Withdraw a released version | An empty object gives `INVALID_INPUT`: environment must be a nonempty string |
| `telemetry` | Report canary measurements | An empty object gives `INVALID_INPUT`: environment must be a nonempty string |
| `observations` | Send an observation batch | An empty object gives `INVALID_INPUT`: Expected an observation batch object |

**Not verified here.** The team service with PostgreSQL was not started for this page, so none of the `POLICY_DENIED` resources, `--queue`, or the `canary`, `promote` and `rollback` transitions were run to success. `revoke`, `telemetry` and `observations` were only sent an empty object, which each refused as invalid input.

The browser draws the same line. Click **Operations** in the sidebar: it shows **Team connection required**.

When you finish the page, stop the server with Ctrl+C in the second terminal.

## Try it yourself

Each variation continues in the same terminal.

### Merge two versions into a branch

Save a second edit that touches a different call, then preview a merge of it into `friendly`. `base` is the version both sides started from.

```sh
printf '%s\n' '{"triage":{"summarize":{"system_prompt":"Summarize the ticket in five words."}}}' > short.json
contextplay platform version helpdesk short.json --parent "$BASE" > short-version.json
printf '{"branch":"friendly","source":"%s","base":"%s","expected_generation":2,"preview":true}\n' "$(.venv/bin/python pick.py --raw short-version.json id)" "$BASE" > merge.json
contextplay platform submit helpdesk merge merge.json > merge-preview.json
.venv/bin/python pick.py merge-preview.json generation changes context
```

```text
generation: 2
changes: [{"after": "Summarize the ticket in five words.", "before": "Summarize the ticket in one line.", "op": "replace", "path": "/triage/summarize/system_prompt"}]
context: {"reply": {"draft": {"system_prompt": "Be warm and specific."}}, "triage": {"summarize": {"system_prompt": "Summarize the ticket in five words."}}}
```

![Terminal showing this command and its output](screenshots/term-9c5607c891aa.png)

The merged `context` holds both edits, and the branch is still at generation 2. Change `"preview":true` to `"preview":false` in `merge.json` and submit again to save the merge. Two edits to the same dimension do not merge: the answer is `CONFLICT` with the message `Both branches changed /reply/draft/system_prompt`.

### Run one call with a value you type

Without a saved run, `--direct-upstream` supplies the `triage` result from a file.

```sh
printf '%s\n' '{"triage":"Summary: the printer is on fire"}' > upstream.json
contextplay platform plan helpdesk "$WARM" --scope prompt --target reply --call draft --input ticket.json --direct-upstream upstream.json > direct-plan.json
contextplay platform run helpdesk "$(.venv/bin/python pick.py --raw direct-plan.json id)" > direct-run.json
.venv/bin/python pick.py direct-run.json actual_calls candidate.output
```

```text
actual_calls: 1
candidate.output: "Be warm and specific. Summary: the printer is on fire"
```

![Terminal showing this command and its output](screenshots/term-57afd094cab3.png)

### Register from a Git commit

`--commit` reads the manifest from a commit in the current Git repository, not from the working file. It needs the full commit ID. The copy below gets a new workflow ID, because `helpdesk` is taken.

```sh
git init --quiet
sed 's/^id: helpdesk/id: helpdesk-git/' helpdesk.yaml > helpdesk-git.yaml
git add helpdesk-git.yaml
git -c user.name=demo -c user.email= commit --quiet -m 'Add helpdesk manifest'
contextplay platform import helpdesk-git.yaml --commit "$(git rev-parse HEAD)" > registered-git.json
.venv/bin/python pick.py registered-git.json id origin.kind origin.path
```

```text
id: "helpdesk-git"
origin.kind: "git"
origin.path: "helpdesk-git.yaml"
```

![Terminal showing this command and its output](screenshots/term-718d8f210e7c.png)

`origin` now records the kind of source, the commit and the path. Edits to the working file that are not committed are ignored.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `{"code":"CLI_ERROR","message":"Create .venv and install contextplay[worker]==0.1.0 in it before running this workspace"}` | The worker is not installed in `.venv` | Run the two `uv` lines in "Before you begin" from `contextplay-demo` |
| `{"code":"CONFLICT","message":"Workflow ID has already been registered", ...}` | You imported a manifest whose `id` exists | Change `id` in the manifest, or keep using the registered workflow |
| `{"code":"NOT_FOUND","message":"The requested platform resource does not exist", ...}` | A wrong workflow ID, collection or record ID | Check the spelling of each argument |
| `{"code":"INVALID_INPUT","message":"candidate must be a nonempty string", ...}` or `plan must be a nonempty string` | A shell variable such as `BASE` or `PLAN` is empty, often because you opened a new terminal | Print it with `echo "$BASE"`. Run the step that sets it again |
| `{"code":"STALE_PLAN","message":"Plan integrity could not be verified. Review a fresh plan.", ...}` | The value after `--expected-plan-digest` is not the `plan_digest` of that plan | Read `plan_digest` from the plan file again, or make a new plan and use its ID and digest |
| `{"code":"STALE_GENERATION","message":"Expected generation 1, found 2", ...}` | The branch moved since you read it | Read the branch with `platform show helpdesk branches NAME` and send the generation it reports |
| `{"code":"BOUNDARY_REQUIRED","message":"verified prior outputs for this workflow and entry are required", ...}` | A scoped plan needs the output of an earlier agent | Add `--boundary-run` with a completed workflow run for the same input, or `--direct-upstream` |
| `{"code":"ENTRY_SCHEMA","message":"value does not satisfy its declared schema", ...}` | The input file does not fit `entry_schema` | Use an object with one `ticket` string |
| `{"code":"BUDGET_EXCEEDED","message":"Selected scope exceeds a model call limit", ...}` | `--max-calls` is lower than the calls the plan needs | Raise `--max-calls`. A paired workflow plan here needs 4 |
| `{"code":"CONFLICT","message":"The branch has an explicit override for an affected dimension", ...}` | `component-revision` on a branch whose version already overrides that field | Use a branch without an override on that field, as step 16 does |
| `{"code":"CLI_ERROR","message":"Supply a full Git commit ID"}` | `--commit` got a short ID | Pass `"$(git rev-parse HEAD)"` |
| `platform experiment --check` exits with 1 and prints a normal result | The experiment has no release evidence | Add a `holdout` dataset to the matrix file |

Errors are printed to standard error as one JSON line, and the command exits with code 1.

## What you learned

- A workflow manifest declares agents, calls and context as data. `platform import` registers it and pins it by digest.
- A plan previews a run without a model call. A run executes one plan and refuses a digest it does not recognize.
- A version is a saved map of overrides. A branch is a moving name for a version, guarded by a generation counter.
- `--baseline` runs a baseline arm and a candidate arm from the same input. `platform diff` compares versions or runs path by path.
- Prompt scope runs one call from the saved outputs of an earlier run.
- A dataset has a split. An experiment matrix picks a winner on development cases, and release evidence exists only after the winner passes the holdout.
- `platform submit` records a review, stages a version and resolves an environment.
- A component gives shared context a project-wide ID. `component-impact`, `component-source` and `component-revision` find, read and change it on one branch.
- `platform trace` reads observation metadata. It never makes a run replayable.

**Limit.** Every run here used the offline model and synthetic tickets. The page proves that registration, planning, versioning, comparison, evaluation and staging work as a mechanism. It does not show answer quality from a real model, statistical confidence, governed team review, the PostgreSQL queue, canary rollout, promotion or rollback.

## Next

- [Run a shared team service on one machine](team-service.md)
- [All pages](README.md)

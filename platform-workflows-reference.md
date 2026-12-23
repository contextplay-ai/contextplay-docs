# Workflow reference

**Look up** · Reference · manifest fields, platform commands, tests, releases and messages

Which fields can a manifest have? How do you run a test in CI? What does `STALE_GENERATION` mean? Find the parts of `contextplay platform` here. New to it? [Register your own workflow](platform-workflows.md) takes 20 minutes.

The commands on this page run in the folder `museum-studio` of that guide. This helper reads one value out of a JSON answer. Paste it into your terminal first:

```sh
field() {
  .venv/bin/python -c '
import json, sys
value = json.load(sys.stdin)
for key in sys.argv[1].split("."):
    value = value[int(key)] if isinstance(value, list) else value[key]
print(value)' "$1"
}
```

## Commands

Write `contextplay platform` before each of these.

| Command | What it does | In Studio |
| --- | --- | --- |
| `show [WORKFLOW] [COLLECTION] [ID]` | Prints all workflows, one workflow, its [records](#records) of one kind, or one record | The pages in the menu |
| `import FILE` | Registers a manifest. `--name` sets the name that Studio shows | **Import workflow**, for a manifest in JSON |
| `version WORKFLOW FILE` | Saves an edit as a version | **Save version** |
| `branch WORKFLOW NAME VERSION` | Makes a branch that points at a version | **Create branch** |
| `diff WORKFLOW BEFORE AFTER` | Lists what differs between two versions or, with `--runs`, between two runs | **Compare versions**, **Compare runs** |
| `plan WORKFLOW VERSION`, `run WORKFLOW PLAN` | Show what a run will do, then run it. A plan calls no model | **Run prompt**, **Run agent**, **Run downstream**, **Run workflow** |
| `dataset WORKFLOW FILE` | Stores a set of test questions | **Import dataset**. In 0.1.0 it fails for your own workflow |
| `experiment WORKFLOW FILE` | Tests one or more edits on a set | **New matrix**, **Run experiment**, **Optimize** |
| `submit WORKFLOW REQUEST FILE` | Sends a review, a release, a merge or another request | **Review evidence**, **Stage**, **Promote**, **Merge branches** and others |
| `component-impact`, `component-source`, `component-revision` | Find, read and change [shared text](#shared-text) | **Inspect** under **Shared components** |
| `trace WORKFLOW [RUN]` | Reads the [events that your app sent](#events-from-your-app) | None |

- The answer is JSON. An error is one line of JSON on standard error, with exit code 1.
- `FILE` is YAML or JSON. Use `-` to read it from standard input.
- A command needs an ID in full. Studio shows the first ten characters.
- You can use the commands while Studio is open. Reload the page to see the change.

[Command reference](commands.md) lists the options that go before `platform`.

## Manifest fields

[Step 2 of the guide](platform-workflows.md#2-describe-the-app-in-a-file) shows a complete manifest. A name with `[]` belongs to each entry of a list.

| Field | What it holds |
| --- | --- |
| `format` | Always `1` |
| `id` | The name of the workflow in every command. A workspace accepts each `id` once |
| `entry_schema` | What goes into the app, as a JSON Schema. Any other input is refused |
| `models` | The [models](#models) that the calls can use |
| `agents` | The steps of the app. Each has an `id` and `calls` |
| `agents[].depends_on` | The steps that must finish first |
| `agents[].output_schema` | Optional: the shape of the step's result, as a JSON Schema |
| `calls[].id` | The name of a model call. Step and call together, such as `reply/write`, are its public name, the binding |
| `calls[].context` | What the call receives. It has eleven fields: `system_prompt`, `user_prompt`, `few_shot`, `rag`, `memory`, `tools`, `history`, `model`, `upstream`, `output_schema` and `context_window`. [Editable context](runtime.md#editable-context) explains each one |
| `calls[].visits` | How often the call runs, from 1 to 8. Without it, once |
| `calls[].offline_output`, `calls[].offline_tools` | What the scripted model answers, and which tools it asks for. See [Scripted answers](#scripted-answers) |
| `tool_bindings` | What a tool does: `fixture` returns a saved result, `stage` records the request and runs nothing |
| `fixtures` | The saved results of the tools |
| `output_agent` | The step whose result is the final output |
| `fragments`, `component_ids` | [Shared text](#shared-text) |
| `limits` | Caps for one run. Without it: `model_calls: 32`, `tool_calls: 32`, `total_tokens: 262144`, `timeout_seconds: 30`. The highest values are 128, 128, 1048576 and 120 |

### Models

| `provider` | Who answers |
| --- | --- |
| `offline` | A script. No network and no cost |
| `ollama` | A model on your own machine. Set `allow_ollama: true` in `config.yaml`, and list the manifest there under `platform.workflows`. An imported workflow cannot use it |

A manifest cannot name a Claude or OpenAI model. Those run in your app, and the [examples](examples-index.md) show how to test an edit there.

In the context, `model: {id: scripted, max_output_tokens: 512}` picks a model by its name under `models`. An answer over `max_output_tokens` fails. The default is 128, the highest value is 4096. The scripted model counts each character as one token, and its request for a tool counts too. In `help-desk` that request holds your instruction, so 512 is enough for about 390 characters, and 4096 for about 3,900.

### Templates

| Template | What it becomes |
| --- | --- |
| `{{ entry.question }}` | A field of the input |
| `{{ upstream.lookup }}` | The result of the step `lookup`, which must be in `depends_on` |
| `{{ internal.write.output }}` | The answer of an earlier call in the same step |
| `{{ internal.write.tools.TOOL.result }}` | What the tool `TOOL` returned to an earlier call in the same step |
| `{{ context.system_prompt }}` | The instruction that this call received. Works in `offline_output` and `offline_tools` only |

### Scripted answers

The scripted model does not think. It fills in `offline_output` and returns it. An edit changes the answer only when the script looks at the instruction. There are two ways:

- **Repeat it.** `offline_output: "{{ context.system_prompt }}"` answers with the instruction itself.
- **Look it up.** The model asks for a tool, with the instruction as the argument, and `fixtures` holds one result for each instruction. `help-desk` does this.

Both show that an edit reaches the right call. Neither shows how a real model would answer.

| Field of a fixture | What it holds |
| --- | --- |
| `agent`, `call`, `name` | The step, the call and the tool |
| `arguments` | The arguments that must match, character by character |
| `result` | What the tool returns for them |
| `schema_digest` | A fingerprint of the tool's `parameters` |
| `version` | A label of your choice |

When you change `parameters`, the fingerprint changes too. Save this as `digest.py` to compute it:

```python
import sys, yaml
from contextplay.render import digest

for agent in yaml.safe_load(open(sys.argv[1]))["agents"]:
    for call in agent["calls"]:
        for tool in call["context"].get("tools", []):
            print(tool["name"], digest(tool["parameters"]))
```

```sh
.venv/bin/python digest.py help-desk.yaml
```

```text
scripted_answer 75a5e4a28847ac8454e5095a6432fb3ee2525292ce6dcd6654b014f9d23ed4fa
```

In `help-desk`, every question gets the same answer. To give each question its own:

1. Add `question: {type: string}` to `properties` of the tool.
2. Add `question: "{{ entry.question }}"` to `arguments` under `offline_tools`.
3. Compute the new fingerprint and write it under `schema_digest`.
4. Write one fixture for each pair of instruction and question, with both under `arguments`.

A workspace keeps the file as you imported it. To add an instruction or a question later, change the file, give it a new `id` and import it again.

## Shared text

Write a sentence once under `fragments`, and put it into calls with `$include`. `component_ids` gives it a name for the whole workspace. [Share one sentence between calls](shared-text.md) builds the workflow `two-desks` and changes its sentence in Studio. These commands do the same:

```sh
contextplay platform component-impact house-voice
BASE=$(contextplay platform show two-desks | field default_version)
contextplay platform branch two-desks voice-edit "$BASE"
contextplay platform component-source two-desks "$BASE" house-voice > source.json
echo 'Reply in one short sentence.' > voice.yaml
contextplay platform component-revision two-desks house-voice voice.yaml --branch voice-edit \
  --generation 1 --revision "$(field revision < source.json)" > preview.json
contextplay platform component-revision two-desks house-voice voice.yaml --branch voice-edit \
  --generation 1 --revision "$(field revision < source.json)" \
  --apply "$(field preview_digest < preview.json)" > saved.json
```

- `component-impact` lists the calls and fields that read the sentence, in every workflow of the workspace.
- The first `component-revision` saves nothing. `changes` in `preview.json` lists every field that the edit touches. The second one, with `--apply`, saves the edit.
- Only the branch you name moves. Other branches, other workflows and all releases keep the old sentence.
- `$include` must be the whole value of a field. A fragment can also point at another fragment: `reply_rule: {$include: voice}`.

## Records

`contextplay platform show help-desk versions` prints the versions. Add an ID to read one of them. These are the collections:

| Collection | What it lists |
| --- | --- |
| `versions` | Saved edits. `context` is your edit, `effective_context` is what each call receives with it |
| `branches` | Branches, each with its `version` and `generation` |
| `bindings` | The public names of the calls |
| `plans`, `runs` | Plans, and the runs made from them |
| `datasets` | Test sets. The cases of a `holdout` set stay hidden |
| `experiments`, `reviews` | Test results, and the decisions about them |
| `environments` | What is released where. An environment appears after its first release |
| `audit` | Every release and rollback, newest first |

## Versions and branches

A version file names the step, the call and the field, with the new value. Save this as `today.yaml`:

```yaml
reply:
  write:
    system_prompt: >-
      You run a museum help desk. Orbit opens at 10:30 in Hall B. Reply in one sentence.
      Start with 'Today:'.
```

- The file holds all edits of the version. A field that is missing keeps the value from the manifest.
- A field is replaced as a whole, also when it is a list.
- `--parent VERSION` records which version you started from. Without it, that is `default_version`, the one with no edits. With `--branch`, leave it out: the parent is then the version that the branch has now.
- `--branch NAME --generation N` also moves a branch to the new version. `N` is the generation that the branch has now. Each save adds 1.
- The ID comes from the edits and the parent. The same two always give the same ID.

`submit WORKFLOW merge FILE` brings the edits of another version into a branch:

```json
{"branch": "main", "source": "ID", "base": "ID", "expected_generation": 2, "preview": true}
```

`source` is the version to bring in. `base` is the version that both sides started from. With `"preview": true` nothing is saved. If both sides changed the same field, the merge stops with `CONFLICT`.

## Plans and runs

This saves the edit, plans a run with the old and the new instruction, and runs that plan:

```sh
OLD=$(contextplay platform show help-desk | field default_version)
NEW=$(contextplay platform version help-desk today.yaml --parent "$OLD" | field id)
echo '{"question":"When does Orbit open?"}' > question.json
contextplay platform plan help-desk "$NEW" --scope workflow --input question.json \
  --baseline "$OLD" > plan.json
contextplay platform run help-desk "$(field id < plan.json)" \
  --expected-plan-digest "$(field plan_digest < plan.json)" > run.json
field baseline.output < run.json
field candidate.output < run.json
```

```text
Orbit opens at 10:30 in Hall B.
Today: Orbit opens at 10:30 in Hall B.
```

Each scope is a button in Studio: **Run prompt**, **Run agent**, **Run downstream** and **Run workflow**.

| `--scope` | What runs | It also needs |
| --- | --- | --- |
| `prompt` | One call. No tool runs | `--target STEP --call CALL`, or `--binding STEP/CALL` |
| `agent` | All calls of one step | `--target STEP` |
| `downstream` | One step and every step after it | `--target STEP` |
| `workflow` | The whole app | Nothing |

Does the part you run read the result of an earlier step? Then add that result, in one of two ways. `--boundary-run RUN` takes it from a finished workflow run with the same input. `--direct-upstream FILE` takes it from a file, such as `{"lookup": "Orbit is closed today."}`.

| Option | What it does |
| --- | --- |
| `--baseline VERSION` | Runs a second version on the same input, for comparison |
| `--max-calls N` | The most model calls the plan may make. The default is 512 |
| `--visit N`, `--edit-scope FILE` | Choose one visit of a call that runs more than once. See [single-visit drafts](visit-scope.md) |
| `--expected-plan-digest DIGEST` | For `run`: refuses any plan but the one you looked at |

A plan is valid for 15 minutes. Until then you can run it again.

| Field of a run | What it tells you |
| --- | --- |
| `status` | `completed` or `failed`. The exit code is 0 only when the run and the candidate succeeded |
| `candidate`, `baseline` | The two arms. Each has `output`, the `outputs` of all steps, and `calls` with every request and answer |
| `first_divergence` | The first call where the arms differ |
| `actual_calls` | How many model calls were made |
| `candidate.counts` | Model calls, tool calls, fixtures read and writes |
| `candidate.trace` | What happened, in order |

## Test sets

The file for `dataset` holds one set of questions. [Step 3 of the guide](platform-workflows.md#3-write-the-test-questions) shows two.

| Field | What it holds |
| --- | --- |
| `name` | A name for the set. Import a changed set under the same name, and it becomes version 2 |
| `split` | `development` to choose an edit, `holdout` for the final check. `selection` is an optional second round between them |
| `cases` | The questions, up to 64 |

| Field of a case | What it holds |
| --- | --- |
| `id` | A name for the case |
| `input` | The input. Or write `run` with the ID of a finished workflow run, to use its input |
| `checks` | What the answer must do. See the next table |
| `group` | Optional: where the case comes from, such as one customer |

Two sets with a different `split` cannot share a case ID, an input or a group.

Each check has a `path` and one test. The path `""` is the whole answer, and `/report` is its field `report`.

| Test | It passes when |
| --- | --- |
| `contains: "Today:"` | The text has these characters in it |
| `excludes: "Hall C"` | The text does not. An edit that fails this test cannot be released |
| `equals: "Closed."` | The value is exactly this |
| `exists: true` | There is a value |

## Run a test in CI

An experiment tries each value on each question, next to the baseline. This is the test from the guide, as commands:

```sh
echo '{"environment": "production"}' > production.json
OLD=$(contextplay platform submit help-desk resolve production.json | field version)
FIRST=$(contextplay platform dataset help-desk questions.yaml | field id)
FINAL=$(contextplay platform dataset help-desk final-check.yaml | field id)
cat > matrix.yaml <<EOF
baseline: $OLD
scope: workflow
dataset: $FIRST
holdout: $FINAL
objectives:
  - {metric: quality, direction: maximize, threshold: 1.0}
dimensions:
  - path: /reply/write/system_prompt
    values:
      - >-
        You run a museum help desk. Orbit opens at 10:30 in Hall B. Reply in one sentence.
        Start with 'Today:'.
EOF
contextplay platform experiment help-desk matrix.yaml --check > experiment.json
echo "exit code: $?"
```

```text
exit code: 0
```

With `--check`, the exit code is 0 only when the winner passed every check of both sets. For the first set, `threshold: 1.0` asks for that. Without it, the best value wins even when it failed some checks. On a new machine, make a workspace and import the manifest first, as in the guide.

| Field of the matrix | What it holds |
| --- | --- |
| `baseline` | The version to compare with. For a release, it must be the one that `production` has now. In Studio, choose it under **Baseline version** |
| `scope` | `workflow`. Another scope works, but you cannot release its winner |
| `dataset`, `selection`, `holdout` | The IDs of the test sets. Only `dataset` is required |
| `dimensions` | What to change: a `path` of step, call and field, and the `values` to try. With two paths, every combination is tried |
| `repeats` | How often each question is asked, from 1 to 10 |
| `objectives` | What makes a winner. Without it, `quality`: the share of tests that passed. An entry looks like `{metric: tokens, direction: minimize}`. `latency_ms` and `cost_usd` work too. With `threshold`, a winner must be at least as good as that number |

In Studio, **Optimize** opens this test with two objectives filled in: `quality`, then `tokens`. In a local workspace, the option `--optimize` changes nothing.

`winner_version` in the answer is the ID of the best version. `release_decision` says whether you may release it:

| Reason | What to do |
| --- | --- |
| `INDEPENDENT_HOLDOUT_REQUIRED` | Add a `holdout` set |
| `INCOMPLETE_HOLDOUT` | A question of the final check could not run. Compare it with `entry_schema` and `fixtures` |
| `INSUFFICIENT_LABELS` | Give every case of the `holdout` set a check. `exists: true` alone is not enough |
| `HOLDOUT_QUALITY_OR_OBJECTIVE_FAILED` | The winner failed the final check. Try another edit |
| `FORBIDDEN_OUTPUT` | An `excludes` test failed. Try another edit |
| `NO_ELIGIBLE_CANDIDATE` | Every value failed. Read `variants` |
| `FULL_WORKFLOW_REQUIRED` | Use `scope: workflow` |
| `RELEASE_CONTRACT_MODIFIED` | The edit changes a tool or an output schema. Change the manifest instead, and import it under a new `id` |

**Limit.** A new workspace accepts one question as a final check. `min_independent_groups: 1` and `min_holdout_quality: 1.0`, under `platform.evaluation` in `config.yaml`, set that. `paired_quality`, a statistical estimate, needs at least 5 groups. [Release-quality evidence](platform-api.md#release-quality-evidence) explains every setting.

## Reviews and releases

A release takes two requests: a review of the experiment, then a move. This puts the winner of `experiment.json` on `staging`:

```sh
cat > review.json <<EOF
{"experiment": "$(field id < experiment.json)", "environment": "staging", "decision": "approve"}
EOF
contextplay platform submit help-desk reviews review.json > approval.json
cat > stage.json <<EOF
{"environment": "staging", "action": "stage", "review": "$(field id < approval.json)",
 "expected_generation": $(field expected_generation < approval.json)}
EOF
contextplay platform submit help-desk transitions stage.json
```

`expected_generation` is the generation that the environment has now. The answer to a review holds it. For a request without a review, read `generation` in the answer of `contextplay platform show help-desk environments production`. Before the first release it is 0, and `show` answers `NOT_FOUND`.

| `action` | What it does |
| --- | --- |
| `stage` | Puts the version on `staging` |
| `promote` | Puts the version on another environment, such as `production` |
| `canary` | Gives the version to a part of an environment. Add `"percent": 10` |
| `rollback` | Ends a canary, or goes back to the version before. It needs no `review` |

- `promote` and `canary` need the same version and the same experiment on `staging` first.
- Each environment needs its own review.
- A review ends one hour after the test. Then `staging` refuses `resolve`, and you test, review and stage again. `production` keeps its version. `review_seconds` in `config.yaml` sets the time.

Two more requests go through `submit help-desk`:

- `resolve` answers which version is released. Its file is `{"environment": "production"}`. Add `"cohort_key": "visitor-17"` to take part in a canary: the same key always gets the same version.
- `revoke` blocks a bad version in one environment for good, and that environment goes back to its last good one. Send one request for each environment that has the version. The file has `environment`, `expected_generation`, `version` and `reason`.

## Events from your app

Your app can send small records while it runs: this call started, this call ended. `submit WORKFLOW events:batch FILE` stores them, and `trace WORKFLOW` lists them. They hold no question and no answer, so you cannot replay them. [Stream metadata and trace revisions](traces.md) has an example to try and lists the fields of a record.

| Option of `trace` | What it does |
| --- | --- |
| `RUN` | Shows one run, put in order. `missing_ranges` lists the numbers that never arrived |
| `--revision N` | With `RUN`: the run as it was after change `N` |
| `--fragments` | With `RUN`: the records in the order of arrival |
| `--outcome`, `--binding`, `--workflow-version`, `--since`, `--until` | Filter the list |
| `--limit`, `--cursor` | Page through a long answer |

`platform trace` does not know the runs of `platform run`. Their steps are in `candidate.trace` of the run.

## Import from a Git commit

`contextplay platform import help-desk.yaml --commit "$(git rev-parse HEAD)"` reads the file as it is in that commit, not as it is on your disk. The path starts at the top of the repository. `origin` in the answer records the commit and the path.

## What needs the team service

These requests fail in a local workspace. [Run a shared team service](team-service.md) sets up a team.

| Request | Answer in a local workspace |
| --- | --- |
| `run --queue`, `experiment --queue` | `NOT_FOUND`. There is no queue |
| `submit` with `signoffs`, `exceptions`, `exception-decisions` or `followups` | `POLICY_DENIED`: `A governed team is required` |
| `submit` with `binding-renames`, `binding-archives` or `binding-decisions` | `POLICY_DENIED`: `Current governed binding authority is required` |
| `submit` with `revision-scan` or `revision-collect` | `POLICY_DENIED`: `Revision collection is disabled for this workflow` |

**Not verified here.** `submit` also takes `telemetry`, the measurements of a canary, and `observations`. This page did not try them with real data. [Generic platform API](platform-api.md#monitor-a-canary-and-revoke-a-version) and the [Send observations reference](send-observations-reference.md) describe them.

## Messages and fixes

| Message | Likely cause | Fix |
| --- | --- | --- |
| `CONFLICT`: `Workflow ID has already been registered` | A manifest with this `id` is in the workspace | Change the `id` |
| `INVALID_INPUT`: `invalid registered data at agents.1.depend_on` | A field that does not exist, or a wrong value. Counting starts at 0, so `agents.1` is the second step | Correct the field that the message names |
| `invalid registered data at` with nothing behind it | A name that the file does not define, two steps with the same name, or steps that wait for each other | Compare the names of steps, calls, tools and models in `agents`, `depends_on`, `output_agent`, `tool_bindings` and `fixtures` |
| `invalid registered data at fixtures.0.schema_digest` | The fingerprint is missing | Compute it with [`digest.py`](#scripted-answers) |
| `FIXTURE_MISS` | No fixture has these arguments, or `schema_digest` does not fit the tool | Compare the text character by character, then the fingerprint |
| `SOURCE_MISSING`: `template source 'entry.query' is unavailable` | A template names a field that is not there | Correct the name. For `upstream`, add the step to `depends_on` |
| `BUDGET_EXCEEDED`: `model output exceeds the configured limit` | The answer, or the instruction that the script looks up, is too long for `max_output_tokens` | Raise it in the `model` of the call |
| `BUDGET_EXCEEDED`: `Selected scope exceeds a model call limit` | `--max-calls` or `limits` is too low | Raise it |
| `BUDGET_EXCEEDED`: `Operation needs 140 arms; maximum is 128` | Too many values, questions or repeats | Try fewer, or raise `max_trials` in `config.yaml` |
| `ENTRY_SCHEMA`: `value does not satisfy its declared schema` | The input does not fit `entry_schema` | Correct the input |
| `PROVIDER_DISABLED` | The workflow uses Ollama | See [Models](#models) |
| `BOUNDARY_REQUIRED` | The part you run reads an earlier step | Add `--boundary-run` or `--direct-upstream` |
| `STALE_PLAN` | The digest belongs to another plan, or the plan is too old | Make a new plan |
| `STALE_GENERATION`: `Expected generation 1, found 2` | The branch or the environment has moved | Read it again and use the new number |
| `NOT_FOUND` | A wrong name, or a short ID | Use the ID in full |
| `... must be a nonempty string` | A variable is empty, often in a new terminal | Set it again |
| `Dataset splits share case IDs, inputs, or grouping keys` | A stored set with another `split` has the same case ID, question or group | Change it in the set that was refused. A stored set stays, also after you import a new version of it |
| `The branch has an explicit override for an affected dimension` | The branch has its own text in this field | Use a branch without that edit |
| `Evidence must compare the approved candidate with the active stable version` | The test compared your edit with another version than the one on `production` | Test again, with the version on `production` as the `baseline` |
| `Stage the exact candidate and evidence before promotion or canary rollout` | `staging` has another version, or the same one from another experiment | Stage this one first |
| `Staging requires current approval for this build. Review and stage the candidate again.` | The review has ended | Test, review and stage again |
| `Supply a full Git commit ID` | `--commit` got a short ID | Use `"$(git rev-parse HEAD)"` |

## Next

- [Register your own workflow](platform-workflows.md) uses the main parts in order.
- [Registered workflow runtime](runtime.md) explains how a manifest runs.
- [Generic platform API](platform-api.md) has the same requests over HTTP.

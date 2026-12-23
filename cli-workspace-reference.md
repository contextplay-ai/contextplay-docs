# Workspace reference

**Look up** · Reference · settings, report fields and rules of a command line workspace

Which replay modes accept `--inputs`? What does `fidelity` mean? What does a release check? Find the setting, field or rule here. [Command reference](commands.md) lists every command, option and exit code.

The values shown come from the demo workspace that `contextplay init` writes. To make one, follow [Create a workspace](cli-workspace.md).

## Files

| Path | What it is |
| --- | --- |
| `config.yaml` | The settings. Every command reads it from the current folder, or from the path in `--config` |
| `.venv` | The virtual environment with the worker, the Python program that runs the app's steps. You create it after `init` |
| `web/dist` | The files of Studio. The `serve` command uses them |
| `workflows/research.yaml` | A second sample workflow, for the `platform` commands |
| `.contextplay/studio.sqlite3` | A local database with the history. The first command that reads the workspace creates it |

## Settings

`config.yaml` is long because it also carries settings for the team service. These keys matter in a local workspace. Paths are read relative to the file.

| Key | Demo value | Meaning |
| --- | --- | --- |
| `project` | `studio` | The name of the project. It appears in the JSON that `workspace` prints |
| `listen` | `127.0.0.1:8417` | The address that `serve` uses. It is a loopback address, so it stays on your machine |
| `database` | `.contextplay/studio.sqlite3` | Where the history is stored |
| `web_dir` | `web/dist` | Where the Studio files are |
| `seed_demo_invocation` | `true` | When `true`, the workspace starts with one recorded call, so you have something to replay |
| `baseline` | See below | The context the app starts with |
| `draft_prompt` | `Write a short title.` | The edit that `replay`, `draft` and `evaluate` use when you do not name one |
| `available_prompts` | Three instructions | The only title instructions this workspace accepts |
| `layout_limit` | `36` | The number of characters that fit on one line of the slide |
| `entry` | A brief and an audience | The default input to the workflow |
| `datasets` | `titles-dev`, `titles-holdout` | The test inputs. See [Datasets and scores](#datasets-and-scores) |
| `worker` | See below | How the steps run |
| `platform` | A long block | Settings for the `platform` commands and the team service |

`baseline`, `seed_demo_invocation` and the cases of `titles-dev` are read once, when the first command creates the database. A later change to them has no effect.

`baseline` holds one instruction for the `outline` step, and one instruction plus a switch for the `title` step. The switch `include_audience` decides whether the audience is sent to the model.

The demo has no real model. It has an offline stand-in that knows the three instructions in `available_prompts` and nothing else.

### Worker settings

| Key | Demo value | Meaning |
| --- | --- | --- |
| `executable` | `.venv/bin/python` | The Python that runs the worker |
| `pythonpath` | `.venv` | The environment the worker is installed in |
| `timeout_ms` | `60000` | How long one run of the demo app may take. `evaluate` runs the app once for each case, and twice with `--compare` |
| `max_inferences` | `512` | How many model calls one command may make |
| `max_parallel` | `4` | The limit on parallel work |
| `slides_max_attempts` | `1` | The limit on tries. `1` means no retry |

### Misspelled settings

Most misspelled keys stop every command with `CONFIG_ERROR`. With `unknown field`, the message names the misspelled key. With `missing field`, it names the key that it expected and did not find.

Version 0.1.0 says nothing about a misspelled `platform` or `seed_demo_invocation`, about any other extra key at the top level, or about an extra key in a dataset or a case. Later versions stop there too.

## Workflow input

The demo workflow is called slides. It runs `outline`, `title` and `layout`. Its input, the entry, is a JSON or YAML document with these fields:

| Field | Meaning |
| --- | --- |
| `brief` | What the slide is about. `outline` takes the part before the colon as the topic |
| `audience` | Who the slide is for |
| `title_visits` | Optional. Runs the `title` step this many times. `--target-visit` applies the edit to one of those visits and leaves the others on the baseline |
| `skip_title` | Optional. `true` stops the run after `outline`, so it never reaches an edit to `title` |

## Workspace output

`contextplay workspace` prints the workspace as one JSON document. It lists the 20 newest replay reports, and the 50 newest calls, drafts, versions, evaluations and audit entries.

| Key | Meaning |
| --- | --- |
| `project`, `profile` | The project name, and the model profile. The profile `offline` means the stand-in model |
| `target` | The one place in the context that this workspace lets you edit |
| `entry`, `layout_limit`, `available_prompts`, `default_draft` | The values from `config.yaml` |
| `channel` | What production uses now |
| `invocation`, `invocations` | The recorded model calls. `invocation` is the seeded one |
| `datasets` | The two datasets |
| `drafts`, `versions`, `experiments`, `evaluations`, `audit` | History. Most of it is empty until you create some |

The reports use these names:

| Name | Meaning |
| --- | --- |
| Path | One call of the workflow, such as `slides/title` |
| Slot | The part of that call's context you may edit, such as `title.instruction` |
| Target | Path and slot together: `slides/title#title.instruction` |
| Bundle | The full set of instructions the app uses |
| Revision | The digest of a bundle. A digest is a fingerprint: the same content always gives the same one |
| Generation | A counter that goes up by one on every change to production. It starts at 1 |

## A recorded call

`contextplay calls` prints one record for each model call.

| Field | Meaning |
| --- | --- |
| `id` | Names this call. Pass it to `replay` or `case` |
| `run_id` | Names the run of the workflow it belongs to |
| `path`, `step` | Which call of the workflow this is |
| `visit` | Which visit to this step it is. The first is `1` |
| `attempt` | Which try of that visit it is. A retry has a higher number |
| `entry` | The input of the whole run |
| `inputs` | The saved inputs: the values this step received |
| `request` | The exact request the model received. The `system` message is the instruction |
| `response` | The answer the model gave |
| `slots` | Where the editable instruction sits in the request, and the digest of its text |
| `fidelity` | `exact` means the record holds the complete request, not a summary |
| `targeted` | Only in replay reports: whether the edit applied to this call |

Replay needs the saved inputs and the exact request, and this record holds both. A record with only metadata, such as timing and token counts, is an observation. An observation cannot be replayed by itself.

## A replay plan

`contextplay replay --dry-run` prints the plan and makes no model call.

| Field | Meaning |
| --- | --- |
| `scope` | The replay mode |
| `target` | The place the edit applies to |
| `changes` | The edit: the text `before` and `after`, and where it sits |
| `inferences` | How many model calls the replay makes |
| `invocation_id` | The recorded call the replay starts from. `null` when it starts from inputs or an entry |
| `entry` | The workflow input. `null` when the replay does not start the workflow |
| `compare` | Whether a second arm runs |
| `revision` | The baseline bundle |
| `candidate_revision` | The candidate: the same bundle with your edit applied |
| `baseline_generation` | The generation of production when the plan was made |
| `fidelity` | `exact` when the plan starts from a complete record. `approved_fixture` when it starts from inputs or an entry |
| `provider`, `cost_ceiling_usd` | Which model would be called and the most it could cost. In the demo, the offline stand-in at no cost |
| `fixture_reads`, `tool_executions`, `live_writes` | How many saved tool results the replay would read, how many tools it would run, and how many writes it would make outside the workspace |
| `max_attempts`, `timeout_ms` | The budget: the most model attempts and the longest run time |
| `blockers` | Reasons the replay cannot run. Empty means it can |
| `plan_digest`, `input_digest`, `policy` | Digests of the plan, of the inputs, and of the workspace rules |

### Run exactly the plan you read

The workspace can change between the moment you read a plan and the moment you run it. Two options make `replay` refuse if it did:

- `--expected-plan-digest` takes the `plan_digest` of an earlier `--dry-run`. If the plan is no longer the same, `replay` stops with `STALE_PLAN`.
- `--expected-slot-hash` takes the digest of the instruction you believe you are replacing. The recorded call carries it in `slots`, as `hash`. If the call holds another instruction, `replay` stops with `STALE_SLOT`.

## A replay report

`contextplay replay` prints the plan it ran and one report for each arm.

| Field | Meaning |
| --- | --- |
| `id` | Names the report. `contextplay api experiments/<id>` prints it again |
| `status` | The status of the whole replay, such as `completed` |
| `plan` | The plan that ran |
| `candidate` | The arm with your edit |
| `baseline` | The arm without it. Only with `--compare` |
| `first_divergence` | The first step where the two arms gave different results, or `null`. Only with `--compare` |

Each arm has these fields:

| Field | Meaning |
| --- | --- |
| `status` | `success`, `recorded` for `--mode inspect`, or `target_not_reached` |
| `result` | What the run returned |
| `trace` | The steps that ran, in order |
| `counts` | Model calls, tool runs, saved tool results that were read, and writes |
| `calls` | The recorded calls of this arm |

Read `status` before `result`. `target_not_reached` means the run never got to the edited step, so it did not test your edit.

## Replay modes

`--mode` takes seven values. `prompt` is the default.

| Mode | Starts from | What runs | Result in the demo |
| --- | --- | --- | --- |
| `inspect` | A recorded call | Nothing. It returns the recorded answer | The recorded title |
| `call` | A recorded call or `--inputs` | The title call, with the instruction replaced inside the recorded request | A title |
| `prompt` | A recorded call or `--inputs` | The title call. It can also apply `--include-audience` | A title |
| `rebuild` | A recorded call | The title call, on a request built again from the saved inputs | A title |
| `node` | A recorded call | The title step, run by the worker | A title |
| `branch` | A recorded call | The title step and the `layout` step after it | Title, characters, layout |
| `workflow` | An entry | Every step | Title, characters, layout |

`branch` sits between prompt and workflow scope. With `--compare` it needs two model calls to tell you whether the title wraps, where `workflow` needs four.

The baseline depends on where the replay starts:

| Starting point | Baseline |
| --- | --- |
| A recorded call | The bundle that call used, even if production has changed since |
| `--inputs` or an entry | What production uses now |
| `--draft` with `--inputs` or an entry | What production used when you saved the draft |

These combinations are refused:

| You ask for | Refusal | Why |
| --- | --- | --- |
| `--mode inspect --compare` | `INVALID_INPUT` | `inspect` calls no model, so it has nothing to compare |
| `--mode call --include-audience false` | `REBUILD_REQUIRED` | `call` swaps only the instruction. Use `prompt` or `rebuild` |
| `--inputs` with `rebuild`, `node` or `branch` | `FIXTURE_MISS` | These modes need a recorded call |
| A call `id` or `--inputs` with `--mode workflow` | `A fresh workflow takes --entry` | A workflow starts from an entry, not from a call |
| `--entry` with another mode | `--entry requires --mode workflow` | The other modes never start the workflow |

## Drafts and versions

`contextplay draft` saves an edit under an `id`, so you do not have to type it again. A draft is a working copy.

| Field of a draft | Meaning |
| --- | --- |
| `id` | A random name. Pass it to `version`, or to `replay --draft` |
| `target` | The place the edit applies to |
| `instruction`, `include_audience` | The two settings a draft can hold |
| `base_revision` | The bundle that production used when you saved the draft |
| `revision` | The digest of that bundle with the edit applied. A replay plan calls it `candidate_revision` |
| `changes` | The edit, written as changes to the bundle |

`contextplay version` locks a draft. A version never changes, and its `id` is its `revision`. Two versions with the same content are the same version, so locking a draft twice adds nothing. A new workspace already holds one version: the one production starts with.

## Datasets and scores

A dataset is a list of cases. The `split` says what it is for.

| Split | Used by | Rule |
| --- | --- | --- |
| `development` | `search`, and `evaluate` when you name it | You may add cases. You choose your edit by looking at these |
| `holdout` | `evaluate` by default, and release | Fixed by `config.yaml`. You do not look at these while choosing |

`contextplay case` copies the entry of a recorded call into a development dataset. Every added case makes a new version of the dataset, and you cannot remove a case. `case` refuses the holdout dataset and old versions with `POLICY_DENIED`.

An old version stays readable by name. `titles-dev@1` is the dataset as it was at version 1. Use it with `evaluate` or `search` to repeat an earlier score.

### Evidence

`contextplay evaluate` stores each report. A stored report is evidence: it ties one revision to one dataset and one outcome.

| Field | Meaning |
| --- | --- |
| `id` | Names the evidence. Pass it to `promote` |
| `passed`, `cases` | How many cases passed, and how many there were |
| `baseline_passed`, `delta_passed` | How many cases the baseline passed, and the candidate's passes minus the baseline's. Only with `--compare` |
| `rows` | One entry for each case, with its title and its checks |
| `revision` | The candidate that was scored |
| `baseline_revision`, `baseline_generation` | What production used when the evaluation ran |
| `dataset_id`, `split`, `dataset_version`, `dataset_digest` | Exactly which cases were used |
| `scope` | `workflow`: every case ran the whole workflow |
| `model` | `offline`: the stand-in model answered |
| `grader` | The name of the rule set that decided pass or fail |
| `policy` | A digest of the workspace rules in force |

### What the grader checks

The demo grader is `title-rubric-v1`. It is a fixed set of string checks. A case passes only when every check holds.

| Check | Holds when |
| --- | --- |
| `fits` | The `layout` step returned `single line`, which means the title is at most `layout_limit` characters |
| `audience_kept` | The title contains the audience of the case, ignoring upper and lower case |
| `topic_kept` | The title contains the topic of the case, ignoring upper and lower case |
| `label_match` | The case has no label, or the title equals the label exactly |

It does not measure whether a title is good, clear or correct. The rows also carry `cost_usd` and `latency_ms`, but for an offline stand-in they say nothing about a provider.

### Search

`contextplay search` scores a fixed grid of candidates on the development dataset. In the demo, the grid crosses two instructions with the audience switch:

| Instruction | `include_audience` | Passed |
| --- | --- | --- |
| `Write a descriptive title.` | `true` | 0 of 3 |
| `Write a descriptive title.` | `false` | 0 of 3 |
| `Write a short title.` | `true` | 3 of 3 |
| `Write a short title.` | `false` | 0 of 3 |

Each line is one trial: one candidate, run through the whole workflow on every case. `winner` is the trial with the most passes. The last candidate fails because its titles no longer name the audience.

A winner is a proposal. It was chosen on these cases, so test it on the holdout dataset next. `search` refuses the holdout dataset with `POLICY_DENIED`, because choosing on those cases would spoil them.

## Releases

A channel is a named pointer to one version. A workspace has one channel, `production`. The version it points at is the release.

`contextplay promote` moves the channel when all of these are true:

- The version is locked.
- The evidence belongs to that version, comes from the holdout dataset, and every current holdout case passed.
- The evidence was measured against the current generation. After any release or rollback, evaluate again.
- `--generation` is the current generation. Otherwise the channel has moved since you looked, and `promote` stops with `STALE_GENERATION`.

`contextplay rollback` checks only the generation. It goes back exactly one step, to the revision before the last change. It does not look for the last good version. Roll back twice, and the version you left is in production again, without a new test.

`--key` names a change so that a service can recognize a retry. In a local workspace it is not what protects you. With or without a key, a repeated `promote` or `rollback` is refused because of `--generation`. A repeated `draft`, `case` or `evaluate` runs again and stores a second record.

`contextplay api audit` prints the history, newest first:

| Field | Meaning |
| --- | --- |
| `generation` | The generation this change created |
| `action` | `initial`, `promote` or `rollback` |
| `revision`, `previous` | The version the channel moved to, and the one it moved from |
| `evidence_id` | The evidence behind a `promote`. A rollback has none |

## Read and change state with `api`

With one argument, `contextplay api` reads one part of the workspace.

| Endpoint | Returns |
| --- | --- |
| `workspace` | The same document as `contextplay workspace` |
| `channel`, `channels/production/manifest` | The production channel |
| `audit` | The audit trail, newest first |
| `invocations` | Recorded calls, newest first |
| `experiments` | Replay reports, newest first |
| `drafts` | Saved drafts, newest first |
| `versions`, `revisions` | Locked versions. The two names return the same list |
| `datasets` | The current datasets |
| `search` | Search reports |
| `evaluations` | Stored evaluations, including each trial of a search |

Each list stops at the 100 newest entries. Add an `id` to read one item, such as `invocations/demo-title`, `datasets/titles-dev@1` or `evaluations/<id>`. `runs/<run>/calls` returns every call of one run, with no limit.

With a second argument, `api` sends that JSON or YAML file to the endpoint. Use `-` to send standard input. This asks for a replay plan and shows four lines of it:

```sh
echo '{"scope":"prompt","instruction":"Write a question.","compare":true}' > plan-request.json
contextplay api replays:plan plan-request.json | grep -E '"(after|before|inferences|scope)":'
```

```text
      "after": "Write a question.",
      "before": "Write a descriptive title.",
  "inferences": 2,
  "scope": "prompt",
```

Each command that you use for replay, scores and releases is one such request:

| Command | Endpoint | Fields it sends |
| --- | --- | --- |
| `replay --dry-run` | `replays:plan` | `scope`, `compare`, and the edit and starting point |
| `replay` | `experiments` | The same as `replays:plan` |
| `draft` | `drafts` | `instruction`, `include_audience` |
| `version` | `versions` | `draft_id` |
| `case` | `cases` | `invocation_id`, `dataset_id`, `label` |
| `search` | `search` | `dataset_id` |
| `evaluate` | `evaluations` | `dataset_id`, `compare`, `revision`, `instruction`, `include_audience` |
| `promote`, `rollback` | `channels/production/transitions` | `action`, `revision`, `evidence_id`, `expected_generation` |

A channel change sent this way follows the same rules as `promote` and `rollback`. Use the named command when there is one. It is shorter, and `evaluate --check` gives you an exit code that `api evaluations` does not.

## Errors

[Troubleshooting](troubleshooting.md#cli-workspace) covers the common messages. These are the others.

| Message | Likely cause | Fix |
| --- | --- | --- |
| `STALE_SLOT` | The recorded call holds another instruction than the digest you passed | Read `slots` in the call again |
| `RELEASE_MISMATCH` from `replay --draft` | You saved the draft after a release, and the recorded call is from before it | Name a call recorded since the release, or use `--inputs` or `--mode workflow` |
| `NOT_FOUND` from `evaluate --dataset` or `case --dataset` | No dataset has that name | Use `titles-dev`, `titles-holdout`, or a version such as `titles-dev@1` |
| `NOT_FOUND` from `evaluate --revision` or `promote` | The revision is not a locked version, or it is cut short | Lock the draft, and pass the full revision |
| `INVALID_INPUT` with `This revision is already active` | Production uses this revision already | Nothing to do. Check `contextplay api channel` |
| `NOT_FOUND` with `The requested project resource does not exist` | `api` has no endpoint with that name | Use a name from the table above |
| `INVALID_INPUT` with ``unknown field `` | The document you sent to `api` has a field the endpoint does not know | Use one of the fields that the message lists |
| `api evaluations` scored the holdout dataset, but you named another one | The field is misspelled. In 0.1.0 this endpoint ignores a field it does not know | Write `dataset_id`, and check the `dataset_id` in the report |
| `PRECONDITION_REQUIRED` from `api channels/production/transitions` | The document has no `expected_generation` | Add the generation you read |
| `Use a project-relative endpoint` | The endpoint starts with `/` or contains `..` | Write the name without a leading slash, such as `audit` |

## Next

- [Command reference](commands.md) lists every command, option and exit code.
- [Create a workspace and replay from the command line](cli-workspace.md)
- [Glossary](glossary.md)

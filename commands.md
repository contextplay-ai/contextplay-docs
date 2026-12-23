# Command reference

**Look up** · Reference · every `contextplay` command, option and exit code

Which option sets the edit? What does exit code 2 mean? Find any part of the `contextplay` command here. [Workspace reference](cli-workspace-reference.md) explains the reports that the commands print.

New to the command? [Create a workspace](cli-workspace.md) takes 15 minutes.

`contextplay <command> --help` prints the options of one command.

## Commands

| Command | What it does |
| --- | --- |
| `init` | Creates an offline demo workspace in an empty folder |
| `workspace` | Prints the current state and the newest history |
| [`calls`](#calls) | Lists recorded model calls |
| [`replay`](#replay) | Runs a call or the whole workflow again with an edit |
| [`draft`, `version`](#draft-and-version) | Save an edit, then lock it |
| [`case`, `search`, `evaluate`](#case-search-and-evaluate) | Add a test case, score several edits, score one edit |
| [`promote`, `rollback`](#promote-and-rollback) | Release a version, or go back to the one before |
| [`api`](#api) | Reads or changes one part of the workspace |
| [`serve`](#servers) | Starts Studio and the HTTP API |
| [`collect`, `placement`, `worker`](#servers) | Run parts of the team service |
| `platform` | Works with workflows that you register. See [Register your own workflow](platform-workflows.md) |

Except for the servers, every command prints JSON, so you can save the output to a file or read one field from it.

## Options for every command

These go before the command, as in `contextplay --config demo/config.yaml calls`.

| Option | Meaning |
| --- | --- |
| `--config <FILE>` | The settings file of the workspace. Without it, `config.yaml` in the current folder. The variable `CONTEXTPLAY_CONFIG` does the same |
| `--remote <URL>` | Calls a running service instead of the local workspace. The variable `CONTEXTPLAY_URL` does the same. The token comes from `CONTEXTPLAY_TOKEN` |
| `--routing <FILE>` | Finds the service through a signed directory. See [Move a workspace between service cells](placement.md) |
| `--key <KEY>` | Names a change, so that a service can recognize a retry. See [Releases](cli-workspace-reference.md#releases) |

## `calls`

Each filter keeps the calls whose field equals the value you give. You can combine filters.

| Filter | Keeps calls where |
| --- | --- |
| `--run <RUN>` | `run_id` is this run |
| `--path <PATH>` | `path` is this call of the workflow, such as `slides/title` |
| `--visit <VISIT>` | `visit` is this number |
| `--attempt <ATTEMPT>` | `attempt` is this number |

**Limit.** `calls` reads the 50 newest calls and filters those. In a workspace with more than 50 calls, an old call such as `demo-title` no longer appears, and `--run` can print an empty list. `contextplay api runs/<run>/calls` always returns every call of one run. Versions after 0.1.0 do that for `--run` too.

## `replay`

`contextplay replay [ID]` starts from the recorded call with that `id`. Without an ID it starts from `demo-title`, the call every demo workspace comes with.

| Option | Meaning |
| --- | --- |
| `--mode <MODE>` | How much of the app runs. The default is `prompt`. See [Replay modes](cli-workspace-reference.md#replay-modes) |
| `--prompt <TEXT>` | The edit: a title instruction |
| `--file <FILE>` | The edit, read from a file. Not with `--prompt` |
| `--include-audience <true or false>` | Whether the audience is sent to the model |
| `--draft <ID>` | A saved draft as the edit. Not with `--prompt`, `--file` or `--include-audience` |
| `--inputs <FILE>` | Starts from inputs instead of a recorded call: a document with `topic` and `audience`. Not with an ID |
| `--entry <FILE>` | The workflow input: a document with `brief` and `audience`. Only with `--mode workflow`. Without it, `entry` from `config.yaml` |
| `--target-visit <NUMBER>` | With `--mode workflow`, applies the edit to one visit of the title step, from 1 to 8 |
| `--compare` | Also runs the baseline |
| `--dry-run` | Prints the plan and calls no model |
| `--expected-plan-digest <DIGEST>` | Runs only if the plan is still the one you read. Not with `--dry-run` |
| `--expected-slot-hash <DIGEST>` | Runs only if the call still holds the instruction you expect |

If you name no edit, the candidate uses `draft_prompt` from `config.yaml`.

`--inputs` and `--entry` read JSON or YAML. Every file option accepts `-` for standard input.

## `draft` and `version`

| Option of `draft` | Meaning |
| --- | --- |
| `--instruction <TEXT>` | The title instruction, on the command line |
| `--file <FILE>` | The title instruction, read from a file. Not with `--instruction` |
| `--include-audience <true or false>` | Whether the audience is sent to the model |

With no option, `draft` saves `draft_prompt` from `config.yaml`. `contextplay version <ID>` locks the draft with that `id`.

## `case`, `search` and `evaluate`

`contextplay case <ID>` saves the recorded call with that `id` as a test case.

| Option of `case` | Meaning |
| --- | --- |
| `--dataset <DATASET>` | Required. A development dataset, such as `titles-dev` |
| `--label <TEXT>` | The exact title you expect for this case |

`contextplay search` scores a fixed set of edits on the development dataset. `--dataset` names another development dataset, or an old version such as `titles-dev@1`.

`contextplay evaluate` scores one edit.

| Option of `evaluate` | Meaning |
| --- | --- |
| `--revision <REVISION>` | The locked version to score |
| `--prompt <TEXT>` | A title instruction to score without saving it. Not with `--revision` |
| `--include-audience <true or false>` | Whether the audience is sent to the model. Not with `--revision` |
| `--dataset <DATASET>` | The cases to use. Without it, the holdout dataset |
| `--compare` | Also scores the baseline on each case |
| `--check` | Makes the [exit code](#exit-codes) follow the result |

If you name no edit, `evaluate` scores `draft_prompt` from `config.yaml`.

## `promote` and `rollback`

| Argument | Meaning |
| --- | --- |
| `<REVISION>` | The locked version to release. Only for `promote` |
| `--evidence <EVIDENCE>` | The `id` of a stored evaluation that supports it. Only for `promote` |
| `--generation <GENERATION>` | The generation you looked at before deciding |

All of them are required. [Releases](cli-workspace-reference.md#releases) lists what each command checks.

## `api`

`contextplay api <ENDPOINT>` reads one part of the workspace. `contextplay api <ENDPOINT> <FILE>` sends a JSON or YAML file to it. [Read and change state](cli-workspace-reference.md#read-and-change-state-with-api) lists the endpoints.

## Servers

| Command | Options | Page |
| --- | --- | --- |
| `serve` | `--listen <ADDRESS>` replaces `listen` from `config.yaml`. `--team <FILE>` starts the team service, with PostgreSQL and sign-in | [Tour Studio](studio.md), [Run a shared team service](team-service.md) |
| `collect` | `--team <FILE>` is required. `--listen <ADDRESS>` is `127.0.0.1:8418` by default | [Send observations to a service](send-observations.md) |
| `worker` | `--team <FILE>` is required. `--once` runs one queued job and stops | [Run a shared team service](team-service.md) |
| `placement` | `--team <FILE>` is required | [Move a workspace between service cells](placement.md) |

## Exit codes

| Exit code | Meaning | Where the detail is |
| --- | --- | --- |
| 0 | The command worked. With `--check`, every case passed and there was at least one case | The report on standard output |
| 1 | With `--check`, a case failed. Or the command hit an error | The report on standard output, or a JSON error on standard error |
| 2 | The options are wrong | A usage message on standard error |

A JSON error is one line with a `code` and a `message`. Most also have a `trace_id`, which is different every time. [Troubleshooting](troubleshooting.md#cli-workspace) explains the codes.

Without `--check`, `evaluate` exits with 0 whenever it produced a report, even if every case failed.

## Next

- [Workspace reference](cli-workspace-reference.md) explains the settings, the reports and the release rules.
- [Install ContextPlay 0.1.0](install.md)
- [Troubleshooting](troubleshooting.md)

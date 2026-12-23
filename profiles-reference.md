# Replay profile reference

**Look up** · Reference · profile fields, script rules, launcher options, report fields and refusals

You want to know what a line of a profile means, or why the launcher refused a replay. To write your first profile, start with [Write a replay profile](profiles.md). To set up the launcher, `scripts/replay.py`, start with [Replay a reviewed app with the launcher](replay-launcher.md).

## Fields of a profile

All 19 fields are required. The launcher refuses any other field, and a field that appears twice.

| Field | What it says | Accepted values |
| --- | --- | --- |
| `format` | The shape of the script: two calls in a row | `two-call-v1` |
| `framework` | The name you type after `scripts/replay.py` | One of the six [framework names](#launcher-options) |
| `script` | The file to run, in the same folder as the profile | Letters, digits, `_` and `-`, then `.py` |
| `sha256` | The digest of that file | 64 characters from `0-9` and `a-f` |
| `packages` | The package versions the script was reviewed with | One `name: version` per line, or `{}` |
| `binding` | Your name for the last call | Up to 100 letters, digits, `_`, `/` and `-` |
| `root` | The function that runs the whole script | A function name that does not start with `_` |
| `first` | The function that makes the first call | The same |
| `writer` | The function that makes the last call | The same |
| `policy` | The script uses no network and no tools | `offline-no-tools` |
| `base` | The instruction the script uses today | Text |
| `draft` | The edit to try when you leave out `--edit` | Text |
| `entry` | The input of the whole script | Text that fits `input_pattern` |
| `text` | The input of the last call | Text that fits `text_pattern` |
| `input_pattern` | What an input of the whole script may look like | A regular expression for the whole text |
| `text_pattern` | What the first call may hand to the last call | The same |
| `ttl_seconds` | How long a saved input can be used | 1 to 86400 |
| `timeout_seconds` | The longest time for one arm | 1 to 120 |
| `max_inferences` | The most model calls for one command | 1 to 4 |

- **Text** is one line of at most 1024 bytes. The same limit holds for every answer.
- **Quotes.** YAML reads `4471` and `10:30` as numbers. Write `"4471"` and `"10:30"`.
- **Files.** The profile and the script have at most 65,536 bytes each and are not symbolic links.
- **Data.** Use invented data in `entry` and `text`. People read, copy and commit a profile.

## Rules for the script

- It is one file and imports nothing that lies beside it.
- `root`, `first` and `writer` are three different functions at the top level of the file, without `async` and without `yield`.
- `root` and `first` take one argument each.
- `writer` takes two. The second is named `instruction`, and its default is exactly `base`.
- `root` calls `first` once, then `writer` once. It hands over exactly what `first` returned and passes no instruction of its own.
- Each of the three returns one line of text.

Each arm runs a copy of the script in a new process and an otherwise empty folder. The script cannot see your environment variables, and a network connection or a new process ends the arm. **Limit.** The script can still read and change your files. Use the launcher for scripts that somebody has read.

## Model calls per command

| Command | Arms | Model calls per arm | Model calls in all |
| --- | --- | --- | --- |
| `prompt` | 1 | 1 | 1 |
| `prompt --compare` | 2 | 1 | 2 |
| `workflow` | 1 | 2 | 2 |
| `workflow --compare` | 2 | 2 | 4 |

The launcher refuses a command when the last number is higher than `max_inferences`.

## Launcher options

```text
replay.py FRAMEWORK prompt|workflow [options]
```

`FRAMEWORK` is `python`, `langgraph`, `langchain`, `deepagents`, `adk` or `crewai`.

| Option | What it does |
| --- | --- |
| `--profile FILE` | Uses this profile. Without it, the launcher reads `<framework>/standalone/replay.yaml` |
| `--edit TEXT` | Tries this instruction in place of `draft` |
| `--input TEXT` | Replaces `text` in prompt scope and `entry` in workflow scope |
| `--compare` | Runs the baseline first, then the candidate. Without it, only the candidate runs |
| `--save FILE` | Saves the input of the last call in a new file. Workflow scope only |
| `--saved FILE` | Starts from a saved input. Needs `--sha256` |
| `--sha256 RECEIPT` | The receipt you got when you saved the input |

The exit code is 0 after a report, 2 after a refusal or a mistyped option, and 130 after Ctrl+C.

## Fields of the report

| Field | Meaning |
| --- | --- |
| `format` | `two-call-v1` |
| `id` | Random, one per command |
| `binding` | The call you edited |
| `scope` | How much ran: `prompt` or `workflow` |
| `build` | Digest of what was approved: the profile without `draft`, `entry` and `text`, plus the versions of Python and the SDK |
| `release` | Digest of `base` |
| `draft` | Digest of `base` and the edit together |
| `budget` | Model calls approved for this command |
| `arms` | `candidate`, and `baseline` when you compare |
| `saved_sha256` | The receipt of the file you saved. Only with `--save` |

Each arm has these fields:

| Field | Meaning |
| --- | --- |
| `result` | The answer of the last call in prompt scope, or of the whole script in workflow scope |
| `trace` | The functions that ran, in order: `root`, `extract` (your `first`) and `writer` |
| `inferences` | Model calls this arm made |
| `writer_request_sha256` | Digest of what the last call received, or `null` if it did not run |
| `target` | `visited` if the last call ran, `skipped` if `root` stopped before it |
| `revision` | Digest of the instruction in this arm. The baseline has the same digest as `release` |

Equal digests mean equal contents. Two reports with the same `build`, for example, used the same script, limits and versions.

## Refusals

Every refusal prints this line and no report:

```text
Experiment refused. Check the pinned script, dependencies, planner, inputs and budget.
```

To see the reason, run the same command with [`my-app/why.py`](profiles.md#6-change-the-script-and-see-it-refused). The launcher checks the profile first, then a saved input. Then it asks the planner, and only then does an arm start.

### In the profile

| Reason | What to do |
| --- | --- |
| `Missing local input or symbolic link` | The profile or the script is not there, or it is a link. Check `--profile` and `script` |
| `Oversized input` | Make the file smaller than 65,536 bytes |
| `Ambiguous fields` | A field appears twice. Remove one |
| `Field required` | Add the field named above this message |
| `Extra inputs are not permitted` | Remove the field, or correct its spelling |
| `Input should be a valid string` | Put quotes around the value |
| `Input should be less than or equal to 4` | Choose a number inside the range of that field |
| `String should match pattern` | `sha256` is not a digest yet, or `script` or `binding` has a character that is not allowed |
| `Invalid binding` | Give `root`, `first` and `writer` three different names that do not start with `_` |
| `WRONG_BUILD` | The script changed. Read the change, then write the new digest |
| `No package metadata was found for langgraph` | Use the environment that has this package |
| `Unsupported package version` | Install the version in `packages`, or review the new one and change the line |
| `Invalid fixture text` | A text is empty, has more than one line, is too long or does not fit its pattern |
| `unterminated character set` | A pattern is not a valid regular expression. Other mistakes have other messages |
| `Profile or Python runtime mismatch` | Type the framework that the profile names, and use Python 3.12 or later |

### In a saved input

| Reason | What to do |
| --- | --- |
| `A saved fixture requires its separate SHA-256 receipt` | Add `--sha256`, and leave out `--input` |
| `Missing saved input` | Add `--saved` to go with `--sha256` |
| `Saved input digest mismatch` | The file changed, or the receipt belongs to another file |
| `Stale or incomplete saved input` | It is older than `ttl_seconds`, or the build changed. Save a new one |
| `Saving requires workflow scope and a new path` | Use `workflow` and a new file name. Leave out `--saved` |
| `Cannot save a skipped writer` | The last call did not run, so there is no input to save |

### From the planner

| Reason | What to do |
| --- | --- |
| `the planner executable needs an absolute path` | Write the full path in `CONTEXTPLAY_PLANNER_EXECUTABLE` |
| `local replay planner could not provide a decision` | Set the variable in this terminal, and check that the program is there |
| `BUDGET_EXCEEDED` | Leave out `--compare`, or raise `max_inferences` |

### While an arm runs

| Reason | What to do |
| --- | --- |
| `Offline arm refused or incomplete` | Check the script against [its rules](#rules-for-the-script). Run it without the launcher to see its own errors |
| `timed out after` | One arm took longer than `timeout_seconds`, the number that follows |

## What a saved input holds

`--save` writes a file that only you can read. The receipt is the digest of that file. Keep the two apart: whoever can change both can make them match again.

| Field | Meaning |
| --- | --- |
| `format` | `writer-input-v1` |
| `build` | The `build` of the run that saved it |
| `entry` | The input of the whole script |
| `reconstructed_base` | What the last call received, with `base` as the instruction |
| `candidate_sha256` | Digest of what the last call received in the candidate |
| `expires` | The end of its life, in seconds since 1970 |

**Limit.** `entry` and `reconstructed_base` hold text as it is. Treat the file like the data in it.

## Next

- [Write a replay profile](profiles.md)
- [Replay a reviewed app with the launcher](replay-launcher.md)
- [Troubleshooting](troubleshooting.md)

# Write a replay profile

**Intermediate** · 45 minutes · Python 3.13, the planner · offline

A tide board says `North Pier low tide: 06:40.` A LangGraph app reads the time and writes `Open the survey gate at 06:40.` The survey team wants to try `Close the survey gate` instead. Before ContextPlay runs that call again, something has to state which file is trusted, which function may be edited, which input is approved and how many model calls may run. What is that statement, who checks it, and what happens when one line of it is wrong?

The statement is a profile. A profile is a small YAML file, named `replay.yaml`, that registers one app for replay. Replay means running a call again with one piece of its context changed. Context is what a model call receives, such as an instruction.

## What you will do

- Run a comparison that a profile allows and see **Close the survey gate at 06:40.**
- Read all 19 fields of the LangGraph profile and check three of them by hand.
- Send a request to the planner yourself and read its decision: **"ok":true** and **"inferences":2**.
- Make the planner refuse with **BUDGET_EXCEEDED**, **STALE** and **WRONG_BUILD**.
- Break a copy of the profile six ways and see **Experiment refused.** each time, with the reason.
- Write a profile for an app of your own and compare **Ship order 4471 today.** with **Hold order 4471 today.**

## Before you begin

You have finished [Set up](setup.md). You are in the root of your `contextplay-examples` clone.

This page uses the LangGraph track. Create its environment if you have not already:

```sh
uv venv --python 3.13 .venv-langgraph
uv pip install --python .venv-langgraph/bin/python -r langgraph/standalone/requirements.txt contextplay==0.1.0
```

Tell ContextPlay where the planner is. Run this in every new terminal:

```sh
export CONTEXTPLAY_PLANNER_EXECUTABLE="$HOME/.contextplay-plan/bin/contextplay-plan"
```

Create two folders. `my-app` holds the files you write. `lab` holds copies that you break on purpose.

```sh
mkdir -p my-app lab
```

## 1. Run a comparison that the profile allows

Start with a replay that works, so you know what the profile makes possible.

```sh
.venv-langgraph/bin/python scripts/replay.py langgraph prompt --compare
```

```text
{
  "format": "two-call-v1",
  "id": "<run id>",
  "binding": "langgraph/writer",
  "scope": "prompt",
  "build": "cd0c182dcab0e9321b5db9a840798a2abb6035852e69e15622eeed6e2a95d5eb",
  "release": "a3823509f0f81b45d82cbd375b081b28545e132a6a7f0f22513358c2dc48a832",
  "draft": "c1d835986573b81ee0ce9e451630b58191df42482789e8d3fa48f4a6248ca645",
  "budget": 2,
  "arms": {
    "baseline": {
      "result": "Open the survey gate at 06:40.",
      "trace": [
        "writer"
      ],
      "inferences": 1,
      "writer_request_sha256": "d253d5c6cec1ad3b6093052d57c7638aa5c38987b978ed13a13b94266ad34a1d",
      "target": "visited",
      "revision": "a3823509f0f81b45d82cbd375b081b28545e132a6a7f0f22513358c2dc48a832"
    },
    "candidate": {
      "result": "Close the survey gate at 06:40.",
      "trace": [
        "writer"
      ],
      "inferences": 1,
      "writer_request_sha256": "2c2a357fa4fcb702421dc9542ccf2448c5c54c82257fd000cc24218ec314f584",
      "target": "visited",
      "revision": "f676009289eacf84824a6e5801fcd38e3fee7eaf6016c55c9ac9a103c98fd8aa"
    }
  }
}
```

![Terminal showing this command and its output](screenshots/term-ba7c0c110cf9.png)

What this shows: `scripts/replay.py` is the replay launcher. You gave it a track (`langgraph`), a scope (`prompt`) and `--compare`. It printed one report.

| Term | Meaning here |
| --- | --- |
| Arm | One run inside a comparison. The report has two, under `arms`. |
| Baseline | The arm with the original instruction. It answered `Open the survey gate at 06:40.` |
| Candidate | The arm with the edit applied. It answered `Close the survey gate at 06:40.` |
| Edit | One changed field of one call. Here the writer's instruction. |
| Scope | How much of the app runs. Prompt scope runs the edited call alone. Workflow scope runs the whole app. |
| Inference | One model call. Each arm made one. |
| Budget | The most inferences the whole command may make. Here `2`. |
| Digest | A SHA-256 fingerprint: 64 characters that change if the data changes. `build`, `release` and `draft` are digests. |

You did not name a file, an instruction or an input. All of that came from the profile. With no `--profile` flag, the launcher reads `<track>/standalone/replay.yaml`.

If your `build` value differs, your Python patch version or SDK version differs from the ones used for this page. Step 5 explains what goes into it.

## 2. Read the whole profile

Print the profile for the LangGraph chain.

```sh
cat langgraph/standalone/replay.yaml
```

```text
# External registration for this reviewed offline app. Recheck the source before changing the pin.
format: two-call-v1
framework: langgraph
script: chain.py
sha256: abbfd45240425d8f5d917bf3c60745573e7e695db34e6098d9c47c00a8df6a7d
packages:
  langgraph: 1.3.3
  langchain-core: 1.9.5
binding: langgraph/writer
root: run
first: extract
writer: write
policy: offline-no-tools
# Only the writer instruction changes. Select a different candidate with --edit.
base: Open the survey gate
draft: Close the survey gate
# Workflow starts at entry. The isolated writer starts at text.
entry: 'North Pier low tide: 06:40.'
text: 06:40
input_pattern: '[A-Za-z -]+ low tide: (?:[01][0-9]|2[0-3]):[0-5][0-9]\.'
text_pattern: (?:[01][0-9]|2[0-3]):[0-5][0-9]
# Saved input lifetime, per-arm deadline and total budget including comparison.
ttl_seconds: 3600
timeout_seconds: 45
max_inferences: 4
```

![Terminal showing this command and its output](screenshots/term-2da391a025cc.png)

What this shows: 19 fields in five groups. The app, `chain.py`, does not mention this file. The profile sits beside the app and points at it. Someone who reviewed `chain.py` wrote the profile, and the first comment says so.

The next three steps go through the groups. All 19 fields are required. A field that is not in this list is refused, and so is a field that appears twice.

## 3. Check the fields that identify the app

The first group says which code is trusted.

| Field | Value | What it promises | Accepted values |
| --- | --- | --- | --- |
| `format` | `two-call-v1` | The shape of app this profile describes: two model calls in a row. | Only `two-call-v1`. |
| `framework` | `langgraph` | The track. It must equal the track on the command line. | `python`, `langgraph`, `langchain`, `deepagents`, `adk`, `crewai`. |
| `script` | `chain.py` | The app file. It must sit in the same folder as the profile. | A file name with letters, digits, `_` or `-`, ending in `.py`. No folders. |
| `sha256` | `abbfd4...` | The digest of the exact bytes of the script that was reviewed. | 64 lowercase hexadecimal characters. |
| `packages` | two pins | The exact installed version of each package the script depends on. | A map of package name to version. It may be empty: `{}`. |

You can check the two pins yourself. First compute the digest of `chain.py`:

```sh
.venv-langgraph/bin/python -c 'import hashlib, pathlib; print(hashlib.sha256(pathlib.Path("langgraph/standalone/chain.py").read_bytes()).hexdigest())'
```

```text
abbfd45240425d8f5d917bf3c60745573e7e695db34e6098d9c47c00a8df6a7d
```

![Terminal showing this command and its output](screenshots/term-3e3425a58ff4.png)

What this shows: the same 64 characters as the `sha256` field. The launcher does this comparison before it imports the script. If one byte of `chain.py` changes, the digests differ and nothing runs.

Now print the installed versions of the two packages:

```sh
.venv-langgraph/bin/python -c 'from importlib.metadata import version; print(version("langgraph"), version("langchain-core"))'
```

```text
1.3.3 1.9.5
```

![Terminal showing this command and its output](screenshots/term-d5d6931bd647.png)

What this shows: both match the `packages` field. A different version of a framework can change how a call is made, so the launcher refuses to run until someone reviews the change and updates the pin.

## 4. Check the fields that name the call and the edit

The second and third groups say which call may change and what the change is.

| Field | Value | What it promises |
| --- | --- | --- |
| `binding` | `langgraph/writer` | A name you choose for the one call that may be edited. It appears in the report and in the planner request. Up to 100 letters, digits, `_`, `/` or `-`. |
| `root` | `run` | The function that runs the whole app. It takes one argument: the app input. |
| `first` | `extract` | The function that makes the first model call. It takes one argument. |
| `writer` | `write` | The function that makes the second model call. This is the call the binding names. It takes two arguments, and the second is named `instruction`. |
| `policy` | `offline-no-tools` | The only accepted value. Each arm runs in a fresh process with no credentials in its environment. Network connections and child processes are refused. |
| `base` | `Open the survey gate` | The instruction the app uses today. It must equal the default value of `instruction` in the script. |
| `draft` | `Close the survey gate` | The instruction the candidate arm uses. `--edit` replaces it for one command. |

A draft is a proposed change that is not approved yet. A release is the approved context an app runs with today. In this profile `base` is the release and `draft` is the draft. The `release` and `draft` values in the report are digests of the two.

The three function names must be different, must be defined at the top level of the script, and must not start with `_`. Look at the writer in the script:

```sh
grep -n -A 2 '^def write' langgraph/standalone/chain.py
```

```text
23:def write(text: str, instruction: str = "Open the survey gate") -> str:
24-    """Turn the extracted time into a gate instruction."""
25-    return f"{instruction} at {text}."
```

![Terminal showing this command and its output](screenshots/term-fc39d57c1f03.png)

What this shows: the second argument is named `instruction` and its default is `Open the survey gate`, the same text as `base`. This is how the launcher knows that the profile and the code agree about today's instruction. If they disagree, the arm refuses to run.

The `instruction` argument is also the edit point. The candidate arm calls `write` with the draft as `instruction`. The file `chain.py` is never modified.

## 5. Check the fields for inputs and limits

The fourth group holds the approved inputs. The fifth group holds limits.

| Field | Value | What it promises |
| --- | --- | --- |
| `entry` | `North Pier low tide: 06:40.` | The app input. Workflow scope starts here. |
| `text` | `06:40` | The writer's input. Prompt scope starts here. |
| `input_pattern` | a regular expression | What an app input must look like. `entry` and any `--input` in workflow scope must match all of it. |
| `text_pattern` | a regular expression | What a writer input must look like. `text`, any `--input` in prompt scope and the output of `first` must match all of it. |
| `ttl_seconds` | `3600` | How long a saved input stays usable after `--save`. From 1 to 86400. |
| `timeout_seconds` | `45` | The deadline for one arm. The arm's process is stopped when it passes. From 1 to 120. |
| `max_inferences` | `4` | The budget: the most inferences one command may make, across all arms. From 1 to 4. |

`text` is a handoff: the value one call passes to the next. In the app, `extract` produces `06:40` and hands it to `write`. Prompt scope skips `extract`, so the profile has to supply the handoff.

A saved input is a handoff that a workflow run wrote to a file so that later prompt-scope runs can start from it. `ttl_seconds` limits how long such a file is accepted.

Every text value must be one printable line of at most 1024 bytes. The profile file itself must be at most 65,536 bytes and must not be a symbolic link.

The budget needed depends on scope and on `--compare`:

| Command | Arms | Inferences per arm | Budget needed |
| --- | --- | --- | --- |
| `prompt` | 1 | 1 | 1 |
| `prompt --compare` | 2 | 1 | 2 |
| `workflow` | 1 | 2 | 2 |
| `workflow --compare` | 2 | 2 | 4 |

The report in step 1 said `"budget": 2`, which is the second row.

One more value in the report comes from the profile. `build` is a digest of every profile field except `draft`, `entry` and `text`, together with your Python version and the SDK version. Try a different edit and look at `build` and `draft`:

```sh
.venv-langgraph/bin/python scripts/replay.py langgraph prompt --edit 'Inspect the survey gate' | grep -E '"(build|draft|result)"'
```

```text
  "build": "cd0c182dcab0e9321b5db9a840798a2abb6035852e69e15622eeed6e2a95d5eb",
  "draft": "73783b07a9c2ce2094d82eb908730840900d22f3f721b4b7805c11a2d878f591",
      "result": "Inspect the survey gate at 06:40.",
```

![Terminal showing this command and its output](screenshots/term-54edc9ec3450.png)

What this shows: `build` equals the value in step 1, and `draft` is new. A new wording does not change the build. A new script digest, package pin, function name, pattern or limit does. Without `--compare` there is one arm, so one `result`.

## 6. Meet the planner

The launcher does not decide by itself what may run. It asks the planner.

The planner is a small program named `contextplay-plan`. It reads one JSON document, writes one JSON decision, and exits. It runs no model, opens no file and makes no network connection. Its only job is to say yes or no to a described replay, and to say which arms may run and how many inferences they may use in total.

You can talk to it directly. Save this as `my-app/plan-request.json`. It describes the comparison from step 1.

```json
{
  "format": "contextplay-plan-v1",
  "request": {
    "input": {"kind": "direct", "binding": "langgraph/writer"},
    "patch": {
      "binding": "langgraph/writer",
      "slot": "instruction",
      "expected": "token-for-open-the-survey-gate",
      "value": "Close the survey gate"
    },
    "compare": true,
    "max_inferences": 4
  },
  "environment": {
    "bindings": [
      {"binding": "langgraph/writer", "slot": "instruction", "current": "token-for-open-the-survey-gate"}
    ],
    "build": "build-1",
    "inert_provider": true,
    "isolated_root": true,
    "root_inferences": 2
  }
}
```

The document has two halves. `request` is what the caller wants. `environment` is what the launcher states to be true after it has checked the profile.

| Part | Field | Meaning |
| --- | --- | --- |
| `request` | `input` | Where the run starts. `direct` with a binding means prompt scope. `workflow` with a build means workflow scope. |
| `request` | `patch` | The edit: which binding, which slot of it, the value expected there now, and the new value. |
| `request` | `compare` | Whether a baseline arm runs too. |
| `request` | `max_inferences` | The budget from the profile. |
| `environment` | `bindings` | The calls that exist and the current value of each slot. |
| `environment` | `build` | The build digest of the registered app. |
| `environment` | `inert_provider` | The model call has no outside effects. |
| `environment` | `isolated_root` | The whole app can run in isolation. |
| `environment` | `root_inferences` | How many inferences one full run of the app makes. |

The launcher fills `expected` and `current` with a digest of `base`. This hand-written document uses a readable label instead. The planner only compares the two strings.

Send the document to the planner. `python3 -m json.tool` formats the one-line answer.

```sh
"$CONTEXTPLAY_PLANNER_EXECUTABLE" < my-app/plan-request.json
"$CONTEXTPLAY_PLANNER_EXECUTABLE" < my-app/plan-request.json | python3 -m json.tool
```

```text
{"format":"contextplay-plan-v1","ok":true,"actions":[{"kind":"infer_one","patch":null},{"kind":"infer_one","patch":{"binding":"langgraph/writer","slot":"instruction","expected":"token-for-open-the-survey-gate","value":"Close the survey gate"}}],"inferences":2}
{
    "format": "contextplay-plan-v1",
    "ok": true,
    "actions": [
        {
            "kind": "infer_one",
            "patch": null
        },
        {
            "kind": "infer_one",
            "patch": {
                "binding": "langgraph/writer",
                "slot": "instruction",
                "expected": "token-for-open-the-survey-gate",
                "value": "Close the survey gate"
            }
        }
    ],
    "inferences": 2
}
```

![Terminal showing this command and its output](screenshots/term-45137c38ddae.png)

What this shows: `"ok": true` means the replay is authorized. The rest is exactly what is authorized.

- `actions` is the ordered list of arms. Each `infer_one` is one isolated model call.
- The first action has `"patch": null`. That is the baseline. It always comes first.
- The second action carries the patch. That is the candidate.
- `inferences` is `2`: the total for both arms. The launcher printed this as `"budget": 2` in step 1.

The launcher compares this decision with the arms it expects. If they differ in any way, it refuses. Then it runs each action in its own fresh process and nothing else.

**Limit.** The planner trusts the `environment` half. It does not read `chain.py`, compute a digest or check a package version. Those checks belong to the launcher, which runs them before it asks. The planner decides. It does not verify facts and it does not run anything.

## 7. Make the planner refuse

A refusal is a decision too. Ask for the same comparison with a budget of one inference.

```sh
sed 's/"max_inferences": 4/"max_inferences": 1/' my-app/plan-request.json | "$CONTEXTPLAY_PLANNER_EXECUTABLE"
```

```text
{"format":"contextplay-plan-v1","ok":false,"code":"BUDGET_EXCEEDED"}
```

![Terminal showing this command and its output](screenshots/term-4f0da91e7471.png)

What this shows: `"ok": false` and a code. Two arms of one inference need two, and the budget is one. A refusal contains no actions, so there is nothing to run.

Now pretend the app's instruction changed after the edit was written. The patch expects one value and the environment reports another.

```sh
sed 's/"current": "token-for-open-the-survey-gate"/"current": "token-for-a-newer-release"/' my-app/plan-request.json | "$CONTEXTPLAY_PLANNER_EXECUTABLE"
```

```text
{"format":"contextplay-plan-v1","ok":false,"code":"STALE"}
```

![Terminal showing this command and its output](screenshots/term-68d96d324e74.png)

What this shows: `STALE` means the edit was written against a release that is no longer current. Applying it would overwrite something the author of the edit never saw.

Last, ask for workflow scope against a build that is not the registered one.

```sh
sed 's/{"kind": "direct", "binding": "langgraph\/writer"}/{"kind": "workflow", "build": "build-2"}/' my-app/plan-request.json | "$CONTEXTPLAY_PLANNER_EXECUTABLE"
```

```text
{"format":"contextplay-plan-v1","ok":false,"code":"WRONG_BUILD"}
```

![Terminal showing this command and its output](screenshots/term-8b5cbd817e48.png)

What this shows: the request names `build-2` and the environment says `build-1`. The planner will not start a whole app that is not the registered build.

The planner has nine refusal codes. Each one was produced for this page by changing one part of `my-app/plan-request.json`.

| Code | The planner refuses because | Change that produces it |
| --- | --- | --- |
| `INVALID_INPUT` | The document is not a complete, well-formed request. | Send `{}`. |
| `NOT_FOUND` | No binding in the environment matches the patch. | Rename the binding inside `bindings`. |
| `AMBIGUOUS` | More than one binding matches the patch. | List the same binding and slot twice. |
| `STALE` | The value the patch expects is not the current one. | Change `current`. |
| `EFFECT_RISK` | The call or the app is not declared free of outside effects. | Set `inert_provider` to `false`. |
| `MISSING_INPUT` | The input for the run is not complete. | Use the input `{"kind": "captured", "binding": "langgraph/writer", "complete": false}`. |
| `WRONG_TARGET` | The input belongs to a different binding than the patch. | Change the binding inside `input`. |
| `WRONG_BUILD` | Workflow scope names a build that is not the registered one. | Use a `workflow` input with another build. |
| `BUDGET_EXCEEDED` | The arms need more inferences than `max_inferences`. | Lower `max_inferences`. |

## 8. Break the file digest

Now break the profile itself. Work on copies in `lab`, so the real example stays intact. The profile must sit beside its script, so copy both. This command copies the script and writes a profile whose digest starts with `0` instead of `a`.

```sh
cp langgraph/standalone/chain.py lab/chain.py
sed 's/^sha256: abbf/sha256: 0bbf/' langgraph/standalone/replay.yaml > lab/replay.yaml
.venv-langgraph/bin/python scripts/replay.py langgraph prompt --profile lab/replay.yaml --compare
echo "exit code: $?"
```

```text
Experiment refused. Check the pinned script, dependencies, planner, inputs and budget.
exit code: 2
```

![Terminal showing this command and its output](screenshots/term-829f774fc900.png)

What this shows: `--profile` points the launcher at your copy. The launcher refused, printed one line and exited with code `2`. No arm ran and no model call was made.

The message is the same for every refusal. It does not say which check failed. To see the reason while you are learning, use a small helper. Save this as `my-app/why.py`:

```python
"""Say which check refuses a replay profile. Runs no arm and no model call."""

import os
import sys
from pathlib import Path

sys.path.insert(0, "scripts")
import replay

path, scope = Path(sys.argv[1]), sys.argv[2]
compare = "--compare" in sys.argv[3:]
planner = Path(os.environ["CONTEXTPLAY_PLANNER_EXECUTABLE"])

try:
    profile, _ = replay.load(path)
except Exception as exc:
    reason = " ".join(line.strip() for line in str(exc).splitlines()[:3])
    sys.exit(f"profile check refused: {reason}")
try:
    decision = replay.plan(profile, scope, profile.draft, compare, planner)
except Exception as exc:
    sys.exit(f"planner refused: {exc}")
print(f"profile check passed, planner allows {decision['inferences']} inferences")
```

The helper imports the launcher and calls its first two stages: `load`, which checks the profile, and `plan`, which asks the planner. It stops before any arm runs.

```sh
.venv-langgraph/bin/python my-app/why.py lab/replay.yaml prompt --compare
```

```text
profile check refused: WRONG_BUILD
```

![Terminal showing this command and its output](screenshots/term-785373c54bff.png)

What this shows: the launcher's own profile check failed with `WRONG_BUILD`. The digest in the profile does not match the script, so the script is not the reviewed build. The planner was never asked.

The same thing happens when the profile is right and the script changes. Restore the profile, then add one comment line to the copied script:

```sh
cp langgraph/standalone/replay.yaml lab/replay.yaml
echo '# a comment added after review' >> lab/chain.py
.venv-langgraph/bin/python scripts/replay.py langgraph prompt --profile lab/replay.yaml --compare
.venv-langgraph/bin/python my-app/why.py lab/replay.yaml prompt --compare
```

```text
Experiment refused. Check the pinned script, dependencies, planner, inputs and budget.
profile check refused: WRONG_BUILD
```

![Terminal showing this command and its output](screenshots/term-53d0cd60ea15.png)

What this shows: a comment changes no behavior, and the launcher still refuses. The digest covers bytes, not meaning. Any change to the script needs a new review and a new pin.

## 9. Break a package pin

Restore the script. Then write a profile that pins a LangGraph version you do not have installed.

```sh
cp langgraph/standalone/chain.py lab/chain.py
sed 's/langgraph: 1.3.3/langgraph: 1.3.2/' langgraph/standalone/replay.yaml > lab/replay.yaml
.venv-langgraph/bin/python scripts/replay.py langgraph prompt --profile lab/replay.yaml --compare
.venv-langgraph/bin/python my-app/why.py lab/replay.yaml prompt --compare
```

```text
Experiment refused. Check the pinned script, dependencies, planner, inputs and budget.
profile check refused: Unsupported package version
```

![Terminal showing this command and its output](screenshots/term-588980efbe8c.png)

What this shows: the profile says `1.3.2` and the environment has `1.3.3`. The launcher does not install or change packages. It refuses, and a person decides whether to fix the environment or review the new version and change the pin.

## 10. Name a step that does not exist

Write a profile whose `writer` names a function that `chain.py` does not define.

```sh
sed 's/^writer: write/writer: compose/' langgraph/standalone/replay.yaml > lab/replay.yaml
.venv-langgraph/bin/python scripts/replay.py langgraph prompt --profile lab/replay.yaml --compare
.venv-langgraph/bin/python my-app/why.py lab/replay.yaml prompt --compare
```

```text
Experiment refused. Check the pinned script, dependencies, planner, inputs and budget.
profile check passed, planner allows 2 inferences
```

![Terminal showing this command and its output](screenshots/term-07b14ab39160.png)

What this shows: the launcher refused, and the helper found nothing wrong. Both are correct. The helper covers two stages, and this breakage is caught at a third. There are three:

| Stage | Who checks | What is checked | Refused in this step |
| --- | --- | --- | --- |
| 1. Profile check | The launcher | Field shapes, the script digest, package pins, inputs against patterns | No. `compose` is a valid name. |
| 2. Plan | The planner | Binding, current value, scope, budget | No. The planner does not read the script. |
| 3. Arm | A fresh process per arm | The script defines the three functions with the right arguments, and only the planned calls happen | Yes. There is no function named `compose`. |

The arm process starts, finds two of the three functions, and stops before it calls anything. The launcher reports the same single line.

## 11. Set the budget too low

Write a profile that allows one inference. Then ask for a comparison, which needs two.

```sh
sed 's/^max_inferences: 4/max_inferences: 1/' langgraph/standalone/replay.yaml > lab/replay.yaml
.venv-langgraph/bin/python scripts/replay.py langgraph prompt --profile lab/replay.yaml --compare
.venv-langgraph/bin/python my-app/why.py lab/replay.yaml prompt --compare
```

```text
Experiment refused. Check the pinned script, dependencies, planner, inputs and budget.
planner refused: BUDGET_EXCEEDED
```

![Terminal showing this command and its output](screenshots/term-b4d31ff71efc.png)

What this shows: the profile passed the launcher's check, and this time the planner said no. It is the same `BUDGET_EXCEEDED` you produced by hand in step 7.

The budget is a ceiling, not a switch. The same profile still allows a run that fits. Drop `--compare`:

```sh
.venv-langgraph/bin/python scripts/replay.py langgraph prompt --profile lab/replay.yaml | grep -E '"(budget|result)"'
```

```text
  "budget": 1,
      "result": "Close the survey gate at 06:40.",
```

![Terminal showing this command and its output](screenshots/term-2d4f42cfd660.png)

What this shows: one arm, one inference, inside a budget of one. Only the candidate ran.

## 12. Add a field that is not allowed

Add a line that the profile format does not know.

```sh
cp langgraph/standalone/replay.yaml lab/replay.yaml
echo 'owner: survey-team' >> lab/replay.yaml
.venv-langgraph/bin/python scripts/replay.py langgraph prompt --profile lab/replay.yaml --compare
.venv-langgraph/bin/python my-app/why.py lab/replay.yaml prompt --compare
```

```text
Experiment refused. Check the pinned script, dependencies, planner, inputs and budget.
profile check refused: 1 validation error for Profile owner Extra inputs are not permitted [type=extra_forbidden, input_value='survey-team', input_type=str]
```

![Terminal showing this command and its output](screenshots/term-774b7501ce45.png)

What this shows: an unknown field is refused, not ignored. A misspelt field name therefore cannot silently fall back to a default. Every field of a profile is read, and nothing else is accepted.

You have now seen each stage refuse. Remove the copies:

```sh
rm -r lab
```

## 13. Write a small app of your own

Now register an app of your own. Save this as `my-app/orders.py`. It reads an order number from a status line and writes a shipping instruction.

```python
"""Read an order number from a status line and write a shipping instruction."""

import re

from langgraph.graph import END, START, StateGraph
from typing_extensions import TypedDict


def extract(entry: str) -> str:
    """Stand-in for the first model call: read the four-digit order number."""
    found = re.fullmatch(r"Order ([0-9]{4}) status: [a-z]+\.", entry)
    if found is None:
        raise ValueError("Expected a line such as 'Order 4471 status: packed.'")
    return found.group(1)


def write(text: str, instruction: str = "Ship order") -> str:
    """Stand-in for the second model call: turn the number into an instruction."""
    return f"{instruction} {text} today."


class State(TypedDict):
    text: str


def run(entry: str = "Order 4471 status: packed.") -> str:
    """Build the graph and pass the order number from the first node to the second."""

    def pick_order(state: State) -> State:
        return {"text": extract(state["text"])}

    def write_instruction(state: State) -> State:
        return {"text": write(state["text"])}

    graph = StateGraph(State)
    graph.add_node("pick_order", pick_order)
    graph.add_node("write_instruction", write_instruction)
    graph.add_edge(START, "pick_order")
    graph.add_edge("pick_order", "write_instruction")
    graph.add_edge("write_instruction", END)
    return graph.compile().invoke({"text": entry})["text"]


if __name__ == "__main__":
    print(run(), flush=True)
```

Run it as an ordinary script first.

```sh
.venv-langgraph/bin/python my-app/orders.py
```

```text
Ship order 4471 today.
```

![Terminal showing this command and its output](screenshots/term-63f5aa661e17.png)

What this shows: the app works alone and does not import ContextPlay. The two functions `extract` and `write` stand in for model calls, so the page stays offline.

The app has the shape that the `two-call-v1` format requires. Check your own apps against this list before you write a profile:

| Rule | In `orders.py` |
| --- | --- |
| One file, with no imports from files beside it. Each arm runs a copy of the script alone in a temporary folder. | Only `re`, `langgraph` and `typing_extensions` are imported. |
| Three different top-level functions. None is `async` and none is a generator. | `run`, `extract`, `write` |
| The root takes one argument and returns the final text. | `run(entry)` |
| The first function takes one argument and returns one line of text. | `extract(entry)` |
| The writer takes two arguments. The second is named `instruction` and its default is the base. | `write(text, instruction="Ship order")` |
| The root calls the first function once, then the writer once, and gives the writer exactly what the first function returned. | `pick_order`, then `write_instruction` |
| The root calls the writer with the default instruction, not one of its own. | `write(state["text"])` |
| No network, no child processes, no tools. | True |

## 14. Write the profile for your app

A profile needs the digest of your script. Compute it into a shell variable and print it:

```sh
digest=$(.venv-langgraph/bin/python -c 'import hashlib, pathlib; print(hashlib.sha256(pathlib.Path("my-app/orders.py").read_bytes()).hexdigest())')
echo "$digest"
```

```text
14eb8add7515e2c763b9d3aeb1b016f49a111d3feb0bd72111ca08eab5d16d30
```

![Terminal showing this command and its output](screenshots/term-16e2ab9b35b3.png)

Your value is the digest of your own file. It matches this one only if your file is the same byte for byte.

Now write the profile beside the script. The command puts your digest on the `sha256` line.

```sh
cat > my-app/replay.yaml <<EOF
format: two-call-v1
framework: langgraph
script: orders.py
sha256: $digest
packages:
  langgraph: 1.3.3
binding: orders/writer
root: run
first: extract
writer: write
policy: offline-no-tools
base: Ship order
draft: Hold order
entry: 'Order 4471 status: packed.'
text: '4471'
input_pattern: 'Order [0-9]{4} status: [a-z]+\.'
text_pattern: '[0-9]{4}'
ttl_seconds: 600
timeout_seconds: 30
max_inferences: 4
EOF
grep -c '^[a-z_0-9]*:' my-app/replay.yaml
```

```text
19
```

![Terminal showing this command and its output](screenshots/term-33a1e4f0dfa0.png)

What this shows: the file was written. The count is the number of lines that start a field at the left margin: all 19.

Each choice you made, and why:

| Field | Your value | Why |
| --- | --- | --- |
| `framework` | `langgraph` | You run it with the `langgraph` track and its environment. |
| `script` | `orders.py` | The file beside this profile. |
| `sha256` | your digest | You read the script and decided it may be replayed. |
| `packages` | `langgraph: 1.3.3` | The framework the script is built on. Pin each package whose version could change how your calls are made. |
| `binding` | `orders/writer` | A name for the editable call. It is yours to choose. |
| `root`, `first`, `writer` | `run`, `extract`, `write` | The three functions in the script. |
| `base` | `Ship order` | The default of `instruction` in `write`. |
| `draft` | `Hold order` | The wording you want to try. |
| `entry` | `Order 4471 status: packed.` | A synthetic app input. |
| `text` | `'4471'` | What `extract` returns for that entry. The quotes make it text. Without them YAML reads a number, and the profile is refused. |
| `input_pattern`, `text_pattern` | two patterns | The only shapes of input you approve for replay. |
| `ttl_seconds`, `timeout_seconds`, `max_inferences` | `600`, `30`, `4` | Ten minutes for saved inputs, 30 seconds per arm, enough budget for a workflow comparison. |

Use synthetic data in `entry` and `text`. A profile is a plain text file that people read and commit.

## 15. Run a comparison with your profile

Check the profile with the helper, then run prompt scope.

```sh
.venv-langgraph/bin/python my-app/why.py my-app/replay.yaml prompt --compare
.venv-langgraph/bin/python scripts/replay.py langgraph prompt --profile my-app/replay.yaml --compare | grep -E '"(binding|scope|budget|result|inferences)"'
```

```text
profile check passed, planner allows 2 inferences
  "binding": "orders/writer",
  "scope": "prompt",
  "budget": 2,
      "result": "Ship order 4471 today.",
      "inferences": 1,
      "result": "Hold order 4471 today.",
      "inferences": 1,
```

![Terminal showing this command and its output](screenshots/term-bdf1b18356ee.png)

What this shows: the baseline is `Ship order 4471 today.` and the candidate is `Hold order 4471 today.` Only `write` ran, once per arm, starting from the `text` in your profile.

Now run workflow scope. It starts from `entry` and runs your real graph.

```sh
.venv-langgraph/bin/python scripts/replay.py langgraph workflow --profile my-app/replay.yaml --compare | grep -E '"(scope|budget|result|inferences)"|"root"|"extract"|"writer"'
```

```text
  "scope": "workflow",
  "budget": 4,
      "result": "Ship order 4471 today.",
        "root",
        "extract",
        "writer"
      "inferences": 2,
      "result": "Hold order 4471 today.",
        "root",
        "extract",
        "writer"
      "inferences": 2,
```

![Terminal showing this command and its output](screenshots/term-c4fdb654d9f8.png)

What this shows: each arm ran `root`, then `extract`, then `writer`. Those are the report's names for your `run`, `extract` and `write`. Each arm made two inferences, so the command used the whole budget of four. The same answers came out of the full graph as out of the single call.

**Check.** You compared an edit in your own app in both scopes. You did not edit `orders.py`, and `scripts/replay.py` was not changed for your app. The profile is the only thing you added.

## 16. Change the app and pin it again

A profile is a promise about one exact file. See what happens when the file moves on. Add a comment to your script and run the comparison again.

```sh
echo '# packing team asked for clearer wording' >> my-app/orders.py
.venv-langgraph/bin/python scripts/replay.py langgraph prompt --profile my-app/replay.yaml --compare
.venv-langgraph/bin/python my-app/why.py my-app/replay.yaml prompt --compare
```

```text
Experiment refused. Check the pinned script, dependencies, planner, inputs and budget.
profile check refused: WRONG_BUILD
```

![Terminal showing this command and its output](screenshots/term-6e9473b106b4.png)

What this shows: your own profile now refuses your own app, for the same reason as in step 8.

The fix is a decision, not a command. Read the change. If it is what you intend to replay, write the new digest into the profile:

```sh
.venv-langgraph/bin/python -c 'import hashlib, pathlib, re; d = hashlib.sha256(pathlib.Path("my-app/orders.py").read_bytes()).hexdigest(); p = pathlib.Path("my-app/replay.yaml"); p.write_text(re.sub(r"(?m)^sha256: .*$", "sha256: " + d, p.read_text()))'
.venv-langgraph/bin/python scripts/replay.py langgraph prompt --profile my-app/replay.yaml --compare | grep '"result"'
```

```text
      "result": "Ship order 4471 today.",
      "result": "Hold order 4471 today.",
```

![Terminal showing this command and its output](screenshots/term-4fa812af5771.png)

What this shows: with the new pin the comparison runs again. The `build` digest in the report is now different, because `sha256` is part of it. Any saved input made under the old build is no longer accepted.

## Try it yourself

### Try another edit and another input

`--edit` and `--input` replace `draft` and the input for one command. The input must match the pattern in your profile.

```sh
.venv-langgraph/bin/python scripts/replay.py langgraph workflow --profile my-app/replay.yaml --input 'Order 9003 status: boxed.' --edit 'Gift-wrap order' | grep '"result"'
```

```text
      "result": "Gift-wrap order 9003 today.",
```

![Terminal showing this command and its output](screenshots/term-aea2950f932f.png)

Then try an input your pattern does not approve. It has five digits, and `input_pattern` allows four.

```sh
.venv-langgraph/bin/python scripts/replay.py langgraph workflow --profile my-app/replay.yaml --input 'Order 90031 status: boxed.'
```

```text
Experiment refused. Check the pinned script, dependencies, planner, inputs and budget.
```

![Terminal showing this command and its output](screenshots/term-840f299e566d.png)

### Remove the quotes around a number

Write a second profile beside the first, with `text: 4471` unquoted, and ask the helper why it fails.

```sh
sed "s/^text: '4471'/text: 4471/" my-app/replay.yaml > my-app/unquoted.yaml
.venv-langgraph/bin/python my-app/why.py my-app/unquoted.yaml prompt --compare
rm my-app/unquoted.yaml
```

```text
profile check refused: 1 validation error for Profile text Input should be a valid string [type=string_type, input_value=4471, input_type=int]
```

![Terminal showing this command and its output](screenshots/term-85e24fea0909.png)

The profile check does not convert types. A value that YAML reads as a number is refused where text is required.

### Use another track

The launcher and the profile format are the same for every track. This was checked on all six: with each track's own environment, `scripts/replay.py <track> prompt --compare` and `scripts/replay.py <track> workflow --compare` both ran. Only the track name changes. Each track has its own profile at `<track>/standalone/replay.yaml`:

| Track | `binding` | `base` | `draft` | `packages` |
| --- | --- | --- | --- | --- |
| `python` | `python/writer` | `FRAGILE` | `HANDLE GENTLY` | none |
| `langchain` | `langchain/writer` | `Open the survey gate` | `Close the survey gate` | `langchain`, `langchain-core` |
| `langgraph` | `langgraph/writer` | `Open the survey gate` | `Close the survey gate` | `langgraph`, `langchain-core` |
| `deepagents` | `deepagents/writer` | `Open the survey gate` | `Close the survey gate` | `deepagents`, `langgraph`, `langchain`, `langchain-core` |
| `adk` | `adk/writer` | `Dispatch note` | `Priority dispatch` | `google-adk` |
| `crewai` | `crewai/writer` | `Dispatch note` | `Priority dispatch` | `crewai` |

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `Experiment refused.` on the first command of the page | `CONTEXTPLAY_PLANNER_EXECUTABLE` is not set in this terminal | Run the `export` line in "Before you begin" |
| `KeyError: 'CONTEXTPLAY_PLANNER_EXECUTABLE'` from `my-app/why.py` | The same variable is not set | Run the `export` line in "Before you begin" |
| `profile check refused: WRONG_BUILD` | The script changed after the digest was written, or the digest was copied from another file | Review the script, then write its digest again as in step 16 |
| `profile check refused: Unsupported package version` | An installed package differs from a pin in `packages` | Recreate the environment, or review the new version and change the pin |
| `profile check refused: ... Input should be a valid string` | A value such as `4471` is not quoted | Put quotes around it |
| `profile check refused: ... Extra inputs are not permitted` | A field name is misspelt or not part of the format | Use only the 19 fields in step 2 |
| `profile check refused: Invalid fixture text` | `entry` or `text` does not match its pattern | Fix the value or the pattern |
| `planner refused: BUDGET_EXCEEDED` | The command needs more inferences than `max_inferences` | Raise `max_inferences` up to 4, or drop `--compare` |
| The helper passes and `scripts/replay.py` still refuses | The arm stage refused: a function name, an argument, the `base` text, or the track on the command line does not match | Check the script against the list in step 13 and `framework` against the track |
| `ModuleNotFoundError: No module named 'replay'` from `my-app/why.py` | The helper was run from another folder | Run it from the root of `contextplay-examples` |

For anything else, see [Troubleshooting](troubleshooting.md).

## What you learned

- A profile registers one reviewed script for replay. The app does not know the profile exists.
- The profile pins the script by digest and its packages by version. Any change to either refuses replay until a person reviews it.
- The profile names the one call that may be edited, the base and draft instructions, the approved inputs and the budget.
- Refusals come from three stages: the launcher's profile check, the planner, and the arm process.
- The planner is a separate program. It authorizes an ordered list of arms and a total number of inferences. It runs nothing.
- Every refusal prints the same line and exits with code 2, and no model call is made.
- You can register an app of your own by writing a profile beside it. You do not change the launcher.

**Limit.** The `two-call-v1` format fits one shape of app: two calls in a row, no tools, a budget of at most four inferences. It does not cover apps with tools, more calls or other edit points. The stand-in models here are offline functions, so nothing on this page says how a real model would answer. A profile records that a person reviewed a file. It does not prove the review was careful. The launcher runs trusted scripts in a separate process, which is not a security sandbox.

New terms on this page are collected in the [Glossary](glossary.md). To see which calls an app makes before you write a profile for it, read [Observe an app without recording its text](observe.md).

## Next

- [Examples index](examples-index.md)
- [All pages](README.md)

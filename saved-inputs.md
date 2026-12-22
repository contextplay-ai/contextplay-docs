# Save a handoff and replay from it

**Intermediate** · 30 minutes · Python 3.13, uv, the planner · offline

The tide board app reads `06:40` from `North Pier low tide: 06:40.` and hands it to the writer. When you replayed the writer alone, you typed `06:40` yourself and trusted that it was right. Can you capture what the workflow really handed over, and replay from that, with proof that nobody changed it in between?

## What you will do

- Run the workflow once with `--save` and get a file, `handoff.json`, plus a receipt digest.
- Read every field of the saved file.
- Replay the writer alone from the saved file and see **Close the survey gate at 06:40.**
- Replay the whole workflow against the saved file and see it agree.
- Change one value in the file and see **Experiment refused.**
- Learn what the receipt protects, what it cannot protect, and how to handle the file.

## Before you begin

This page builds on [replay one call](replay-one-call.md) and [replay a whole workflow](replay-workflow.md). Read those first if the words scope, arm, baseline and candidate are new.

You need the tools from [setup](setup.md): `git`, `uv`, and the planner installed in your home directory. Work in the root of your `contextplay-examples` clone. Every command on this page runs from there.

Create the LangGraph environment, point ContextPlay at the planner, and run the app once. If `.venv-langgraph` already exists, skip the two `uv` lines.

```sh
uv venv --python 3.13 .venv-langgraph
uv pip install --python .venv-langgraph/bin/python -r langgraph/standalone/requirements.txt contextplay==0.1.0
export CONTEXTPLAY_PLANNER_EXECUTABLE="$HOME/.contextplay-plan/bin/contextplay-plan"
.venv-langgraph/bin/python langgraph/standalone/chain.py
```

```text
Open the survey gate at 06:40.
```

![Terminal showing this command and its output](screenshots/term-8a3b1cceca6f.png)

The `uv` lines print their own progress first. The last line is the app's answer.

Here are the pieces this page uses.

| Piece | File | What it is |
| --- | --- | --- |
| The app | `langgraph/standalone/chain.py` | A LangGraph workflow with two model calls. `extract` reads the time from a board entry. `write`, the writer, turns the time into a gate instruction. |
| The profile | `langgraph/standalone/replay.yaml` | A YAML file beside the app. It pins the app file, names the call you may change, and approves the inputs. |
| The edit | In the profile | One changed field of one call: the writer's instruction, from `Open the survey gate` to `Close the survey gate`. |
| The launcher | `scripts/replay.py` | The script that applies the edit and runs the app again. Running again is a replay. |

Two values on this page are different on every run, so the page shows them as placeholders.

| Placeholder | What you see in its place |
| --- | --- |
| `<receipt>` | 64 hexadecimal characters |
| `<expires>` | A ten-digit number |

## 1. Save the handoff from a workflow run

A handoff is what one step of a workflow passes to the next. In this app, the handoff to the writer is the time that `extract` produced.

Prompt scope needs that value as its input. So far it came from the `text` line of the profile, which a person wrote. A saved input is the same value captured from a real workflow run instead. You get one by adding `--save` and a file name to a workflow scope replay.

The first command saves the handoff to `handoff.json` and the report to `run.json`. The second prints three lines of the report.

```sh
.venv-langgraph/bin/python scripts/replay.py langgraph workflow --save handoff.json > run.json
grep -E '"(scope|result|saved_sha256)"' run.json
```

```text
  "scope": "workflow",
      "result": "Close the survey gate at 06:40.",
  "saved_sha256": "<receipt>"
```

![Terminal showing this command and its output](screenshots/term-5ed6e1b9d1e4.png)

What this shows:

- The replay ran in workflow scope, so the whole app ran: the graph, `extract`, then the writer with the edit applied.
- There is one `result`, so one arm ran: the candidate. You did not pass `--compare`.
- The report has a new last field, `saved_sha256`. That is the receipt. Step 3 explains it.
- A new file, `handoff.json`, now exists.

`--save` has two rules. It works in workflow scope only, because prompt scope has no handoff to capture. And the file must not exist yet: the launcher never overwrites a saved input.

## 2. Read the saved file

The saved input is plain JSON. Print it.

```sh
cat handoff.json
```

```text
{
  "format": "writer-input-v1",
  "build": "cd0c182dcab0e9321b5db9a840798a2abb6035852e69e15622eeed6e2a95d5eb",
  "entry": "North Pier low tide: 06:40.",
  "reconstructed_base": {
    "binding": "langgraph/writer",
    "text": "06:40",
    "instruction": "Open the survey gate"
  },
  "candidate_sha256": "2c2a357fa4fcb702421dc9542ccf2448c5c54c82257fd000cc24218ec314f584",
  "expires": <expires>
}
```

![Terminal showing this command and its output](screenshots/term-ecfb8838e3ad.png)

What this shows:

| Field | Meaning |
| --- | --- |
| `format` | The name of this file layout. |
| `build` | A digest of the reviewed setup: the profile's pins and rules, the Python version and the SDK version. A digest is a short fingerprint of some bytes. The file is only accepted by the same build. |
| `entry` | The input the workflow started from. |
| `reconstructed_base` | The writer's request, rebuilt with the original instruction. |
| `reconstructed_base.binding` | The profile's name for the call you may change. |
| `reconstructed_base.text` | The handoff: the time the writer received from `extract` in the real run. |
| `reconstructed_base.instruction` | The original instruction from the profile, `Open the survey gate`. |
| `candidate_sha256` | The digest of the request the writer received in the run you saved. That run had the edit applied. |
| `expires` | When the file stops being accepted, as a Unix time in seconds. It is one hour after the save, from `ttl_seconds: 3600` in the profile. |

Look closely at `reconstructed_base`. Only the candidate ran during the save, and its instruction was `Close the survey gate`. The file does not store that request. It stores the observed text together with the original instruction. That gives every later replay a clean starting point: a baseline to compare against, and a base to apply any edit to.

**If it does not match** Your `build` can differ if your Python 3.13 patch version is not 3.13.12. Your `expires` is always different.

The file is readable by anyone who can open it. The launcher creates it so that only your user account can read and write it. Check the permission bits.

```sh
.venv-langgraph/bin/python -c 'import os; print(oct(os.stat("handoff.json").st_mode & 0o777))'
```

```text
0o600
```

![Terminal showing this command and its output](screenshots/term-79a0ace282db.png)

`0o600` means read and write for the owner, and nothing for anyone else. That limits who can open the file on this machine. It does not hide the contents: the time and the board entry are in plain text.

## 3. Keep the receipt

The receipt is the SHA-256 digest of the saved file, byte for byte. The launcher printed it in the report as `saved_sha256`. It is not stored inside `handoff.json`.

Put the receipt in a shell variable, then check it against the file yourself.

```sh
receipt=$(.venv-langgraph/bin/python -c 'import json; print(json.load(open("run.json"))["saved_sha256"])')
test "$receipt" = "$(shasum -a 256 handoff.json | cut -d ' ' -f 1)" && echo "receipt matches file"
```

```text
receipt matches file
```

![Terminal showing this command and its output](screenshots/term-d8ed0dda937b.png)

What this shows:

- The first line reads `saved_sha256` out of `run.json` into `$receipt`.
- The second line computes the SHA-256 of `handoff.json` with `shasum` and compares the two. They are equal.

The receipt is how a later replay knows the file is the one that was saved. Every replay from a saved input needs both: the file with `--saved`, and the receipt with `--sha256`. The launcher computes the digest of the file again and compares. If one byte of the file changed, the digests differ and nothing runs.

That only works if the receipt is kept apart from the file. Step 8 shows why.

## 4. Replay the writer alone from the saved input

Use the saved input in prompt scope. Prompt scope runs the edited call alone. The writer now gets its text from the file, not from the profile.

```sh
.venv-langgraph/bin/python scripts/replay.py langgraph prompt --saved handoff.json --sha256 "$receipt" --compare | grep -E '"(scope|budget|result|inferences|writer_request_sha256)"'
```

```text
  "scope": "prompt",
  "budget": 2,
      "result": "Open the survey gate at 06:40.",
      "inferences": 1,
      "writer_request_sha256": "d253d5c6cec1ad3b6093052d57c7638aa5c38987b978ed13a13b94266ad34a1d",
      "result": "Close the survey gate at 06:40.",
      "inferences": 1,
      "writer_request_sha256": "2c2a357fa4fcb702421dc9542ccf2448c5c54c82257fd000cc24218ec314f584",
```

![Terminal showing this command and its output](screenshots/term-fe75beed77af.png)

What this shows:

- Two arms ran. The first three lines after `budget` are the baseline, with the original instruction. The last three are the candidate, with the edit.
- Each arm made one model call. `extract` did not run, and the graph was not built.
- The candidate's `writer_request_sha256` equals the `candidate_sha256` in the file. The writer alone received the same request as the writer inside the workflow run you saved.

Before any arm started, the launcher checked the saved input.

| Check | What is compared |
| --- | --- |
| Receipt | The SHA-256 of the file against `--sha256` |
| Layout | The file has exactly the six fields from step 2 |
| Build | `build` in the file against the current profile, Python version and SDK version |
| Lifetime | `expires` is in the future, and no further away than `ttl_seconds` |
| Shape | `entry` and `text` match the profile's `input_pattern` and `text_pattern` |
| Base | `reconstructed_base` equals the request built from the profile's binding and original instruction |

If any check fails, the replay is refused and no model call runs.

## 5. Replay the whole workflow against the saved input

You can also use the saved input in workflow scope. The launcher starts the app from the saved `entry` and runs the whole chain again. Then it does one more check: the text that `extract` produces now must equal the `text` in the file.

```sh
.venv-langgraph/bin/python scripts/replay.py langgraph workflow --saved handoff.json --sha256 "$receipt" | grep -E '"(scope|budget|result|inferences|writer_request_sha256)"'
```

```text
  "scope": "workflow",
  "budget": 2,
      "result": "Close the survey gate at 06:40.",
      "inferences": 2,
      "writer_request_sha256": "2c2a357fa4fcb702421dc9542ccf2448c5c54c82257fd000cc24218ec314f584",
```

![Terminal showing this command and its output](screenshots/term-2d44ce66a647.png)

What this shows:

- The whole app ran again: two model calls in the one arm.
- The new extraction agreed with the saved handoff. If it had not, the replay would have been refused.
- The digest is the same one again, `2c2a357f...`. The saved run, the writer alone, and this new workflow run all sent the writer the same request.

Use this when you want to confirm that the app still hands the writer what the file says it did.

## 6. Try new wording from the saved input

A saved input is not tied to the edit that was running when you saved it. Pass `--edit` to try other wording against the same captured handoff.

```sh
.venv-langgraph/bin/python scripts/replay.py langgraph prompt --saved handoff.json --sha256 "$receipt" --edit 'Inspect the gate' --compare | grep '"result"'
```

```text
      "result": "Open the survey gate at 06:40.",
      "result": "Inspect the gate at 06:40.",
```

![Terminal showing this command and its output](screenshots/term-4df285479162.png)

What this shows:

- The baseline is the same as before. It comes from `reconstructed_base`.
- The candidate uses your new wording on the captured text.

This is the routine a saved input is for. Run the workflow once and save the handoff. Then try as many edits as you like on the one call, each as a single model call, from an input you can verify.

You cannot combine `--saved` with `--input`. The input comes from the file or from the command line, never both. Step 7 shows that refusal.

## 7. See a changed file refused

Now play the part of someone who changes the saved input. Work on a copy, so the original stays valid. The second command changes the handoff time in the copy from `06:40` to `07:40`.

```sh
cp handoff.json tampered.json
.venv-langgraph/bin/python -c 'import pathlib; p = pathlib.Path("tampered.json"); p.write_text(p.read_text().replace("\"text\": \"06:40\"", "\"text\": \"07:40\""))'
grep '"text"' tampered.json
.venv-langgraph/bin/python scripts/replay.py langgraph prompt --saved tampered.json --sha256 "$receipt" --compare
echo "exit code: $?"
```

```text
    "text": "07:40",
Experiment refused. Check the pinned script, dependencies, planner, inputs and budget.
exit code: 2
```

![Terminal showing this command and its output](screenshots/term-48f6fe79223c.png)

What this shows:

- The copy now says `07:40`.
- The replay was refused. The digest of `tampered.json` no longer equals the receipt.
- The exit code is `2`. There is no report, and no model call ran.

The message is the same for every refusal. It does not say which check failed.

A wrong receipt, a missing receipt and an extra `--input` are refused the same way, even with the untouched file.

```sh
.venv-langgraph/bin/python scripts/replay.py langgraph prompt --saved handoff.json --sha256 0000000000000000000000000000000000000000000000000000000000000000
.venv-langgraph/bin/python scripts/replay.py langgraph prompt --saved handoff.json
.venv-langgraph/bin/python scripts/replay.py langgraph prompt --saved handoff.json --sha256 "$receipt" --input '17:25'
```

```text
Experiment refused. Check the pinned script, dependencies, planner, inputs and budget.
Experiment refused. Check the pinned script, dependencies, planner, inputs and budget.
Experiment refused. Check the pinned script, dependencies, planner, inputs and budget.
```

![Terminal showing this command and its output](screenshots/term-36e1131e0af3.png)

| Command | Why it is refused |
| --- | --- |
| First | The receipt is not the digest of the file. |
| Second | There is no receipt. A saved input is never accepted on its own. |
| Third | `--saved` and `--input` were both given. |

The original file with the right receipt still works. A refusal changes nothing.

```sh
.venv-langgraph/bin/python scripts/replay.py langgraph prompt --saved handoff.json --sha256 "$receipt" | grep '"result"'
```

```text
      "result": "Close the survey gate at 06:40.",
```

![Terminal showing this command and its output](screenshots/term-393d6917a0d9.png)

## 8. See what the receipt cannot protect

The receipt detects a changed file. It cannot detect a changed file whose receipt was changed too. Anyone who controls both can replace both.

Compute a new receipt for the tampered copy, and use it.

```sh
forged=$(shasum -a 256 tampered.json | cut -d ' ' -f 1)
.venv-langgraph/bin/python scripts/replay.py langgraph prompt --saved tampered.json --sha256 "$forged" | grep '"result"'
```

```text
      "result": "Close the survey gate at 07:40.",
```

![Terminal showing this command and its output](screenshots/term-e7a039c17275.png)

What this shows:

The replay ran, and the writer answered for `07:40`, a time no tide board ever showed. The file and the receipt agree with each other, so the receipt check passes. The other checks pass too: `07:40` is a valid time, and the build and lifetime are unchanged.

Workflow scope catches this particular change, because it runs the app again and compares.

```sh
.venv-langgraph/bin/python scripts/replay.py langgraph workflow --saved tampered.json --sha256 "$forged"
echo "exit code: $?"
```

```text
Experiment refused. Check the pinned script, dependencies, planner, inputs and budget.
exit code: 2
```

![Terminal showing this command and its output](screenshots/term-a229e617764b.png)

The file's `entry` still says `North Pier low tide: 06:40.` The app extracted `06:40` from it. The file claims the handoff was `07:40`. The two disagree, so the replay is refused.

Two lessons follow.

- Keep the receipt somewhere the file's editors cannot reach. A receipt stored beside the file protects nothing.
- When it matters that the handoff is real, confirm it in workflow scope, as in step 5.

## 9. Handle saved inputs safely

A saved input is a convenience for synthetic data. Treat it with these rules.

| Rule | Why |
| --- | --- |
| Save synthetic values only | The file holds the workflow input and the handoff in plain text. It is not encrypted. |
| Keep the receipt apart from the file | The receipt detects changes only if the person who changes the file cannot also change the receipt. |
| Expect it to expire | The file is refused one hour after the save. Save a new one when you need it. |
| Expect it to be tied to the build | If the app file, the package versions, the profile's rules, the Python version or the SDK version change, the file is refused. |
| Use a new file name each time | `--save` refuses to overwrite an existing file. |
| Delete the files when you finish | The file, the report with the receipt, and any copies. |

A saved input does not replace approval. The profile still decides which call may be edited and which shapes of input are accepted. The file only supplies one value inside those limits.

Delete the files from this page.

```sh
rm handoff.json run.json tampered.json
ls handoff.json run.json tampered.json 2>/dev/null | wc -l | tr -d ' '
```

```text
0
```

![Terminal showing this command and its output](screenshots/term-c562c839ffa0.png)

## Try it yourself

Save the handoff for a different board entry, then replay the writer from it.

```sh
.venv-langgraph/bin/python scripts/replay.py langgraph workflow --input 'South Quay low tide: 17:25.' --save quay.json > quay-run.json
receipt=$(.venv-langgraph/bin/python -c 'import json; print(json.load(open("quay-run.json"))["saved_sha256"])')
grep -E '"(entry|text)"' quay.json
.venv-langgraph/bin/python scripts/replay.py langgraph prompt --saved quay.json --sha256 "$receipt" --compare | grep '"result"'
rm quay.json quay-run.json
```

```text
  "entry": "South Quay low tide: 17:25.",
    "text": "17:25",
      "result": "Open the survey gate at 17:25.",
      "result": "Close the survey gate at 17:25.",
```

![Terminal showing this command and its output](screenshots/term-db92c90df7a1.png)

Then watch a saved input expire. Copy the app and its profile, and shorten the lifetime in the copy from one hour to two seconds. `--profile` tells the launcher to use the copy. Save, replay at once, wait three seconds, and replay again.

```sh
mkdir -p my-app
cp -r langgraph/standalone my-app/tide
.venv-langgraph/bin/python -c 'import pathlib; p = pathlib.Path("my-app/tide/replay.yaml"); p.write_text(p.read_text().replace("ttl_seconds: 3600", "ttl_seconds: 2"))'
.venv-langgraph/bin/python scripts/replay.py langgraph workflow --profile my-app/tide/replay.yaml --save short.json > short-run.json
receipt=$(.venv-langgraph/bin/python -c 'import json; print(json.load(open("short-run.json"))["saved_sha256"])')
.venv-langgraph/bin/python scripts/replay.py langgraph prompt --profile my-app/tide/replay.yaml --saved short.json --sha256 "$receipt" | grep '"result"'
sleep 3
.venv-langgraph/bin/python scripts/replay.py langgraph prompt --profile my-app/tide/replay.yaml --saved short.json --sha256 "$receipt"
rm -r my-app short.json short-run.json
```

```text
      "result": "Close the survey gate at 06:40.",
Experiment refused. Check the pinned script, dependencies, planner, inputs and budget.
```

![Terminal showing this command and its output](screenshots/term-e252ef47e59b.png)

The first replay ran inside the two seconds. The second came after the file expired, so it was refused. The file and the receipt were both untouched.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `Experiment refused.` on every replay command | `CONTEXTPLAY_PLANNER_EXECUTABLE` is not set in this terminal, or the planner is not installed | Run the `export` line from "Before you begin". If the file is missing, install the planner from [setup](setup.md). |
| `Experiment refused.` from `--save`, and `run.json` is empty | The file named after `--save` already exists, or the scope is `prompt` | Remove the old file or choose a new name, and use `workflow` scope |
| `Experiment refused.` from `--saved` in a new terminal | `$receipt` is empty, because shell variables do not carry over | Set `receipt` again from `run.json`, as in step 3 |
| `Experiment refused.` from `--saved` after a break | More than one hour passed since the save | Delete the files and save a new handoff |
| `Experiment refused.` from `--saved` after you edited the profile or upgraded a package | The `build` in the file no longer matches | Restore the reviewed setup, or save a new handoff |
| `JSONDecodeError` when reading `run.json` | The save was refused, so `run.json` is empty | Fix the cause of the refusal and save again |
| `ModuleNotFoundError: No module named 'contextplay'` | The command used `python3` instead of the environment | Use `.venv-langgraph/bin/python` exactly as written |

More cases are in [troubleshooting](troubleshooting.md).

## What you learned

- A saved input captures the handoff a real workflow run passed to the writer, with the workflow entry and the original instruction.
- `--save` works in workflow scope and prints a receipt: the SHA-256 digest of the saved file.
- `--saved` with `--sha256` replays from the file, in prompt scope or workflow scope. `--edit` still works. `--input` does not.
- A changed file, a wrong receipt and a missing receipt are all refused before any model call.
- In workflow scope, the app's new extraction must equal the saved handoff.
- The file is readable text, lasts one hour and is tied to the build.

**Limit** The receipt proves the file is the one that was saved, only for someone who holds a receipt the file's editor could not change. It does not prove the saved values are correct, and it does not hide them. Everything here used offline stand-in models and synthetic data.

Terms on this page are collected in the [glossary](glossary.md). The other examples are listed in the [examples index](examples-index.md).

## Next

- [Write a replay profile](profiles.md)
- [All pages](README.md)

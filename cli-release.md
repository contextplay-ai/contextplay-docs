# Release and roll back from the command line

**Do** · Intermediate · 15 minutes · the `contextplay` command, Python 3.11 or later · offline

The instruction `Write a short title.` passed its test cases, but the slide app still uses the old one. How do you switch the app over, and how do you get back if the new instruction turns out wrong?

Release the edit together with the test it passed, then roll it back. ContextPlay keeps a history of both changes.

This guide uses the demo workspace that comes with the command. A scripted stand-in plays the model, so nothing here calls Claude or OpenAI and you need no key. `promote` and `rollback` work on this demo app only. To compare prompts in your own app with a real model, follow [Use ContextPlay in your own app](your-own-app.md).

## 1. Set up

If you did [Create a workspace](cli-workspace.md), open a terminal in `contextplay-demo` and go to step 2. If not, [install the command](cli-workspace.md#1-install-the-command) and create the workspace:

```sh
unset CONTEXTPLAY_URL CONTEXTPLAY_CONFIG CONTEXTPLAY_TOKEN
mkdir contextplay-demo
cd contextplay-demo
contextplay init
python3 -m venv .venv
.venv/bin/python -m pip install --quiet 'contextplay[worker]==0.1.0'
```

## 2. Lock the edit and test it

A release needs two things: a version, which is a locked copy of your instructions, and evidence, which is a saved test result for that version. Make both:

```sh
field() { .venv/bin/python -c 'import json, sys; print(json.load(sys.stdin)[sys.argv[1]])' "$1"; }
draft=$(contextplay draft --instruction 'Write a short title.' | field id)
revision=$(contextplay version "$draft" | field revision)
contextplay evaluate --revision "$revision" > evaluation.json
evidence=$(field id < evaluation.json)
grep -E '"(cases|passed|split)": ["0-9]' evaluation.json
```

```text
  "cases": 3,
  "passed": 3,
  "split": "holdout"
```

The commands print JSON. In this guide, `grep` keeps the lines you need and leaves out the rest. `field` is a small helper that reads one value. `$revision` now names the version and `$evidence` names the test result.

The version passed all 3 holdout cases, the ones kept aside for the final test. [Evaluate an edit](cli-evaluate.md) explains the scores.

## 3. See what production uses

`production` is a channel: a pointer to the version your app should use.

```sh
contextplay api channel | grep -E '"(generation|instruction)":'
```

```text
      "instruction": "Extract the topic."
      "instruction": "Write a descriptive title."
  "generation": 1,
```

The two instructions belong to the app's two model steps. The second one writes the title, and it is still the old one. `generation` counts the changes to the channel. A new workspace is at generation 1.

## 4. Release the version

```sh
contextplay promote "$revision" --evidence "$evidence" --generation 1 \
  | grep -E '"(generation|instruction)":'
```

```text
      "instruction": "Extract the topic."
      "instruction": "Write a short title."
  "generation": 2,
```

Production now points at your version. `--generation 1` tells ContextPlay which state you looked at before you decided. Step 5 shows why it asks.

Run the whole app to see the effect:

```sh
contextplay replay --mode workflow --compare | grep -E '"(layout|title)":'
```

```text
      "layout": "single line",
      "title": "Keyboard shortcuts for beginners"
      "layout": "single line",
      "title": "Keyboard shortcuts for beginners"
```

This is workflow scope. The first pair is the baseline, which is whatever production uses, so it gives the short title now. The candidate is the same instruction and gives the same title.

## 5. Try the same release twice

A teammate looked at generation 1 too, and releases a moment after you:

```sh
contextplay promote "$revision" --evidence "$evidence" --generation 1
```

```text
{"code":"STALE_GENERATION","message":"The expected production pin is stale","trace_id":"<id>"}
```

ContextPlay refuses and changes nothing, because the channel is no longer at generation 1. Nobody can replace a release they have not seen. `<id>` stands for a random value.

## 6. Roll back

```sh
contextplay rollback --generation 2 | grep -E '"(generation|instruction)":'
```

```text
      "instruction": "Extract the topic."
      "instruction": "Write a descriptive title."
  "generation": 3,
```

Production uses the old instruction again. The generation went up to 3 and not back to 1, because a rollback is a new change. It needs no evidence, and it always goes back exactly one step.

## 7. Read the history

```sh
contextplay api audit | grep -E '"(action|generation)":'
```

```text
    "action": "rollback",
    "generation": 3,
    "action": "promote",
    "generation": 2,
    "action": "initial",
    "generation": 1,
```

The newest change comes first. In the full output, a `promote` entry also names its evidence, so you can find the test behind a release.

## 8. Release again from a script

Evidence counts only for the generation it was measured against. Production has moved since step 2, so test again before you promote:

```sh
generation=$(contextplay api channel | field generation)
if contextplay evaluate --revision "$revision" --check > evaluation.json; then
  contextplay promote "$revision" --evidence "$(field id < evaluation.json)" \
    --generation "$generation" | grep '"generation":'
fi
```

```text
  "generation": 4,
```

Keep this order in a script: read the generation, test, then promote with that test and that generation.

`--check` makes `evaluate` fail when a case fails, so a bad edit never reaches `promote`.

**Limit.** This is a workspace for one person on one machine. The release is a pointer in a local database, and the test behind it ran on a stand-in model. This guide does not show approvals, signed releases, or how a running app picks up the new instruction.

## See the history in Studio

Start Studio in the workspace and leave it running:

```sh
contextplay serve
```

Open `http://127.0.0.1:8417/slides.html`, choose **Versions** and scroll to **Channel history**.

![ContextPlay Studio, Channel history: rollback at generation 3, promote at generation 2, initial at generation 1](screenshots/studio-tour-69-channel-history.png)

The picture shows the history after step 7. Yours also lists the release from step 8. Press `Ctrl+C` in the terminal to stop Studio.

## If it does not match

- **`STALE_GENERATION`**: production moved. Run step 3 again and decide with the number it prints.
- **`HOLDOUT_FAILED`**: the evidence is from `titles-dev`, or from before production last moved. Run the step 8 block.
- **`NOT_FOUND`** from `promote`: `$revision` or `$evidence` is empty, often because you opened a new terminal. Run the step 2 block again.

[Troubleshooting](troubleshooting.md) covers more messages.

## Next

- [Workspace reference](cli-workspace-reference.md#releases) lists every release rule and what `api` can read and change.
- [Run a shared team service on one machine](team-service.md) gives several people one workspace.
- [Register your own workflow](platform-workflows.md) tests and releases an edit in an app of your own, with a scripted model.

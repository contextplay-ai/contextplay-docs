# Evaluate an edit from the command line

**Do** · Intermediate · 15 minutes · the `contextplay` command, Python 3.11 or later · offline

The instruction `Write a short title.` made one slide title fit on one line. Your users bring other topics. Does the edit hold for those too, and can a script check it before every release?

Score the edit on a set of test inputs, turn the score into an exit code, and save the edit that passed.

This guide uses the demo workspace that comes with the command. A scripted stand-in plays the model, so nothing here calls Claude or OpenAI and you need no key. `evaluate` works on this demo app only. To compare prompts in your own app with a real model, follow [Use ContextPlay in your own app](your-own-app.md).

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

The demo app makes a slide title in three steps: `outline` finds the topic, `title` writes the title, and `layout` checks whether it fits on one line.

## 2. Look at the test inputs

The workspace comes with two sets of test inputs, at the end of `config.yaml`:

```sh
sed -n '/^datasets:/,$p' config.yaml
```

```yaml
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

Each set is a dataset. Each case in it is one input for the whole app.

- `titles-dev` is for choosing. Try edits on it as often as you like, and add cases to it.
- `titles-holdout` is for the final test. You do not look at it while you choose, so a pass there means more.

## 3. Score the edit

```sh
contextplay evaluate --prompt 'Write a short title.' --dataset titles-dev \
  --compare > evaluation.json
grep -E '"(baseline_passed|cases|dataset_id|passed)": ["0-9]' evaluation.json
```

```text
  "baseline_passed": 0,
  "cases": 3,
  "dataset_id": "titles-dev",
  "passed": 3,
```

`evaluate` ran the whole app on each case, so this is workflow scope. `--compare` scored the current instruction as well. The file holds the full report, and `grep` shows four lines of it.

**Check** the two scores. The new instruction passed all 3 cases. The current one passed none.

A case passes when all of these hold:

| Check | Holds when |
| --- | --- |
| `fits` | The title fits on one line |
| `topic_kept` | The title contains the topic of the case |
| `audience_kept` | The title contains the audience of the case |

## 4. Stop a script when an edit fails

`--check` turns the score into an exit code. Try it on an instruction that writes longer titles:

```sh
contextplay evaluate --prompt 'Write a question.' --dataset titles-dev --check > failing.json
echo "exit code $?"
```

```text
exit code 1
```

You still get the report. Read why the first case failed:

```sh
grep -m 5 -E '^      "(audience_kept|fits|passed|title|topic_kept)":' failing.json
```

```text
      "audience_kept": true,
      "fits": false,
      "passed": false,
      "title": "How do you use keyboard shortcuts for beginners?",
      "topic_kept": true
```

The title kept its topic and its audience, but it is too long for one line.

In a script, use the command as the condition:

```sh
if contextplay evaluate --prompt 'Write a short title.' --dataset titles-dev \
  --check > evaluation.json; then
  echo "gate passed"
else
  echo "gate failed"
fi
```

```text
gate passed
```

The exit code is 0 only when every case passes. [Command reference](commands.md#exit-codes) lists the other codes.

## 5. Add a case

When a result is worth keeping, save its call as a case, so every later score on `titles-dev` includes it. `--label` adds a fourth check: the title must be exactly this text.

```sh
contextplay case demo-title --dataset titles-dev \
  --label 'Keyboard shortcuts for beginners' > case.json
contextplay evaluate --prompt 'Write a short title.' --dataset titles-dev \
  | grep -E '"(cases|dataset_version|passed)": [0-9]'
```

```text
  "cases": 4,
  "dataset_version": 2,
  "passed": 4,
```

`demo-title` is the saved call that every new workspace starts with. `titles-dev` now has four cases, and the edit passes all of them. You cannot remove a case, and the holdout dataset accepts none.

## 6. Keep the edit that passed

So far the edit lives only on your command line. Save it as a draft, then lock the draft as a version:

```sh
field() { .venv/bin/python -c 'import json, sys; print(json.load(sys.stdin)[sys.argv[1]])' "$1"; }
draft=$(contextplay draft --instruction 'Write a short title.' | field id)
contextplay version "$draft" | grep -E '"(include_audience|instruction|revision)":'
```

```text
      "instruction": "Extract the topic."
      "include_audience": true,
      "instruction": "Write a short title."
  "revision": "15e40f5ae311e450b3f9e394a88d903bd43956b1195033fa5474040e22b4eff8"
```

`field` is a small helper that reads one value from the JSON, here the draft's `id`.

A version holds every instruction of the app and never changes. Its `revision` is a fingerprint of that content, so the same instructions always get the same revision. You release a version by its revision.

Now run the final test, once. Without `--dataset`, `evaluate` uses the holdout cases:

```sh
contextplay evaluate --prompt 'Write a short title.' --compare \
  | grep -E '"(baseline_passed|cases|dataset_id|passed)": ["0-9]'
```

```text
  "baseline_passed": 0,
  "cases": 3,
  "dataset_id": "titles-holdout",
  "passed": 3,
```

**Limit.** The checks measure a length and look for two words. They do not judge whether a title is good. The stand-in builds each title from a fixed pattern, so these scores say nothing about Claude or OpenAI.

## See the scores in Studio

Start Studio in the workspace and leave it running:

```sh
contextplay serve
```

Open `http://127.0.0.1:8417/slides.html` and choose **Evaluations**. Set **Candidate** to `15e40f5a`, the start of your revision. Turn on **Compare with production**, then choose **Run evaluation**.

![ContextPlay Studio, Evaluations: three holdout cases with the new title, the baseline title, and a pass for fit, topic and audience](screenshots/studio-tour-59-evaluation-compare.png)

These are the three holdout cases from step 6. Press `Ctrl+C` in the terminal to stop Studio.

## If it does not match

- **`UNSUPPORTED_PROMPT`**: the stand-in knows only `Write a descriptive title.`, `Write a short title.` and `Write a question.` Copy one of them with its final period.
- **`NOT_FOUND`** from `version`: `$draft` is empty, often because you opened a new terminal. Run the step 6 block again.
- **`POLICY_DENIED`** from `case`: you named the holdout dataset. Use `titles-dev`.

[Troubleshooting](troubleshooting.md) covers more messages.

## Next

- [Release and roll back from the command line](cli-release.md) makes this version the one your app uses.
- [Workspace reference](cli-workspace-reference.md#datasets-and-scores) explains the full report, and `search`, which scores four edits at once.
- [Tour Studio](studio.md)

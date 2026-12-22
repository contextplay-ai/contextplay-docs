# Evaluate an edit from the command line

**Intermediate** · 40 minutes · the workspace from the previous page · offline

In [Create a workspace and replay](cli-workspace.md) the instruction `Write a short title.` turned a wrapping slide title into **Keyboard shortcuts for beginners**. That was one input. A deck app writes titles for every topic its users bring. Does the edit hold on other inputs, and how do you turn "it looked fine once" into a result that a script can check?

## What you will do

- Save the edit as a draft and lock it as a version with revision `15e40f5ae311`.
- Search four candidates on the development dataset and see `3 of 3` for one of them.
- Save a replayed call as a labeled case and watch the dataset move to `version 2`.
- Evaluate the version on the holdout dataset: `titles-holdout holdout | 3 of 3`.
- Gate a script with `--check` and read the exit codes `0`, `1` and `2`.

## Before you begin

Finish [Create a workspace and replay](cli-workspace.md) first. This page uses its `contextplay-demo` directory and two files you made there, `entry.yaml` and `question.txt`.

Open a terminal in `contextplay-demo`. Clear the three environment variables again in case this is a new terminal, then confirm that production is where the first page left it.

```sh
unset CONTEXTPLAY_URL CONTEXTPLAY_CONFIG CONTEXTPLAY_TOKEN
contextplay api channel > channel.json
.venv/bin/python -c 'import json; c = json.load(open("channel.json")); print("generation", c["generation"], "|", c["bundle"]["title"]["instruction"])'
```

```text
generation 1 | Write a descriptive title.
```

![Terminal showing this command and its output](screenshots/term-ffd207c89ef7.png)

**If it does not match** you are in another directory, or you have already released something. Start again with a new workspace.

## 1. Save the edit as a draft

On the first page the edit lived only on the command line. Each `replay` needed `--prompt` again, or fell back to the default. A draft is an edit that the workspace keeps under an `id`.

```sh
contextplay draft --instruction 'Write a short title.' > draft.json
.venv/bin/python -c 'import json; d = json.load(open("draft.json")); print("target", d["target"]); print("instruction", d["instruction"], "| include_audience", d["include_audience"]); print("base_revision", d["base_revision"][:12], "-> revision", d["revision"][:12]); [print(c["op"], c["pointer"] + ":", c["before"], "->", c["after"]) for c in d["changes"]]'
```

```text
target slides/title#title.instruction
instruction Write a short title. | include_audience True
base_revision 93fda5c69e0d -> revision 15e40f5ae311
replace /title/instruction: Write a descriptive title. -> Write a short title.
```

![Terminal showing this command and its output](screenshots/term-594ca2a57006.png)

What this shows:

- `target` is the place the edit applies to: the instruction slot of the title call.
- `instruction` and `include_audience` are the two settings a draft can hold.
- `base_revision` is the bundle that production uses now. The bundle is the full set of instructions of the workflow.
- `revision` is the digest of that bundle with the edit applied. A digest is a fingerprint of content. It is the same `15e40f5ae311` that the replay plans called `candidate_revision`.
- The last line is the edit, written as a change to the bundle.

The file also holds the draft's `id`. It is random, so yours differs from anyone else's. Keep it in a shell variable.

```sh
draft=$(.venv/bin/python -c 'import json; print(json.load(open("draft.json"))["id"])')
```

## 2. Save a second draft and replay it

`draft` takes the same three options as the edit options of `replay`.

| Option | Meaning |
| --- | --- |
| `--instruction <TEXT>` | The title instruction, on the command line |
| `--file <FILE>` | The title instruction, read from a file. You cannot combine it with `--instruction`. |
| `--include-audience <true or false>` | Whether the audience is sent to the model |

With no option, `draft` saves `draft_prompt` from `config.yaml`.

Save a draft that changes both settings. `question.txt` holds `Write a question.` from the first page.

```sh
contextplay draft --file question.txt --include-audience false > question-draft.json
question=$(.venv/bin/python -c 'import json; print(json.load(open("question-draft.json"))["id"])')
.venv/bin/python -c 'import json; d = json.load(open("question-draft.json")); print("revision", d["revision"][:12]); [print(c["op"], c["pointer"] + ":", c["before"], "->", c["after"]) for c in d["changes"]]'
```

```text
revision 0e38bd2a6d90
replace /title/include_audience: True -> False
replace /title/instruction: Write a descriptive title. -> Write a question.
```

![Terminal showing this command and its output](screenshots/term-cae0c2b4ce15.png)

Two settings changed, so the draft lists two changes and has another revision.

Replay a saved draft with `--draft`. It replaces `--prompt`, `--file` and `--include-audience`, and you cannot combine it with them.

```sh
contextplay replay --draft "$question" --compare > question-run.json
.venv/bin/python -c 'import json; r = json.load(open("question-run.json")); [print(k, "|", r[k]["result"]) for k in ("baseline", "candidate")]'
```

```text
baseline | A practical introduction to keyboard shortcuts for beginners
candidate | How do you use keyboard shortcuts?
```

![Terminal showing this command and its output](screenshots/term-f14eebcbb3a6.png)

The candidate is a question, and it no longer names the audience.

List the drafts the workspace holds. The newest comes first.

```sh
contextplay api drafts > drafts.json
.venv/bin/python -c 'import json; [print(d["revision"][:12], "|", d["instruction"], "| include_audience", d["include_audience"]) for d in json.load(open("drafts.json"))]'
```

```text
0e38bd2a6d90 | Write a question. | include_audience False
15e40f5ae311 | Write a short title. | include_audience True
```

![Terminal showing this command and its output](screenshots/term-e41ad8eaec1e.png)

`api` reads a part of the workspace by name. [Release and roll back](cli-release.md) covers it in full.

## 3. Lock the draft as a version

A draft is a working copy. A version is a locked bundle that never changes. Everything from here on, evaluation and release, refers to a version by its revision, never to loose text.

```sh
contextplay version "$draft" > version.json
revision=$(.venv/bin/python -c 'import json; print(json.load(open("version.json"))["revision"])')
.venv/bin/python -c 'import json; v = json.load(open("version.json")); print("revision", v["revision"][:12], "| id equals revision", v["id"] == v["revision"]); print("base_revision", v["base_revision"][:12]); print("title", v["bundle"]["title"])'
```

```text
revision 15e40f5ae311 | id equals revision True
base_revision 93fda5c69e0d
title {'include_audience': True, 'instruction': 'Write a short title.'}
```

![Terminal showing this command and its output](screenshots/term-6ad09c58c2e7.png)

What this shows: the `id` of a version is its revision. Because the revision is a digest of the content, two versions with the same content are the same version. Lock the draft again and nothing new appears.

```sh
contextplay version "$draft" > /dev/null
contextplay api versions > versions.json
.venv/bin/python -c 'import json; [print(v["revision"][:12], "|", v["bundle"]["title"]["instruction"]) for v in json.load(open("versions.json"))]'
```

```text
15e40f5ae311 | Write a short title.
93fda5c69e0d | Write a descriptive title.
```

![Terminal showing this command and its output](screenshots/term-d8f8dfe85d45.png)

There are two versions: yours, and the one the workspace started with.

## 4. Read the two datasets

A dataset is a list of cases. A case is one input to the workflow, here a brief and an audience. The starter has two datasets.

```sh
contextplay api datasets > datasets.json
.venv/bin/python -c 'import json; [print(d["id"], "|", d["split"], "| version", d["version"], "|", [c["entry"]["brief"] for c in d["cases"]]) for d in json.load(open("datasets.json"))]'
```

```text
titles-dev | development | version 1 | ['Keyboard shortcuts: Tips', 'Page layout: Tips', 'Color themes: Tips']
titles-holdout | holdout | version 1 | ['Text styles: Tips', 'Chart labels: Tips', 'Font size: Tips']
```

![Terminal showing this command and its output](screenshots/term-a592c9c958fe.png)

The `split` says what a dataset is for.

| Split | Used by | Rule |
| --- | --- | --- |
| `development` | `search`, and `evaluate` when you name it | You may add cases. You choose your edit by looking at these. |
| `holdout` | `evaluate` by default, and release | Fixed by `config.yaml`. You do not look at these while choosing. |

The reason for two is the same as in any test. If you pick the edit that does best on a set of cases, its score on that same set flatters it. The holdout cases played no part in the choice, so a pass there means more.

## 5. Search the candidates

`search` scores a fixed grid of candidates on the development dataset. In the starter the grid crosses two instructions with the audience switch, which gives four candidates.

```sh
contextplay search > search.json
.venv/bin/python -c 'import json; s = json.load(open("search.json")); [print(t["passed"], "of", t["cases"], "|", t["bundle"]["title"]["instruction"], "| audience", t["bundle"]["title"]["include_audience"], "|", t["revision"][:12]) for t in s["trials"]]; print("winner", s["winner"]["revision"][:12], "on", s["dataset_id"], "version", s["dataset_version"])'
```

```text
0 of 3 | Write a descriptive title. | audience True | 93fda5c69e0d
0 of 3 | Write a descriptive title. | audience False | ffbfa5ea79f4
3 of 3 | Write a short title. | audience True | 15e40f5ae311
0 of 3 | Write a short title. | audience False | 8869c5793d08
winner 15e40f5ae311 on titles-dev version 1
```

![Terminal showing this command and its output](screenshots/term-b12dbb39585b.png)

What this shows:

- Each line is one trial: one candidate run on every case. For each case the whole workflow ran, in workflow scope.
- Only one candidate passes all three cases: the short instruction with the audience.
- The `winner` is the trial with the most passes. Its revision is the one you locked in step 3.

Why did the short instruction fail without the audience? Each trial keeps one row per case. Read the rows of the last trial.

```sh
.venv/bin/python -c 'import json; t = json.load(open("search.json"))["trials"][3]; [print(r["id"], "|", r["title"], "| fits", r["fits"], "| audience_kept", r["audience_kept"], "| passed", r["passed"]) for r in t["rows"]]'
```

```text
d1 | Keyboard shortcuts | fits True | audience_kept False | passed False
d2 | Page layout | fits True | audience_kept False | passed False
d3 | Color themes | fits True | audience_kept False | passed False
```

![Terminal showing this command and its output](screenshots/term-06ddd0dbb5f5.png)

The titles fit, but they lost the audience, and the grader requires it. Step 10 lists everything the grader checks.

A winner is a proposal. It was chosen on these cases, so it has not been tested yet.

## 6. Save a call as a case

The development dataset grows from real runs. When a replay gives a result you want to keep getting, save its call as a case. `case` takes the `id` of a recorded title call and copies the entry of its run into a development dataset.

First make the call. Replay the workflow on the designer entry from the first page, and take the `id` of the title call from the report.

```sh
contextplay replay --mode workflow --entry entry.yaml > layout-run.json
call=$(.venv/bin/python -c 'import json; print(json.load(open("layout-run.json"))["candidate"]["calls"][-1]["id"])')
.venv/bin/python -c 'import json; c = json.load(open("layout-run.json"))["candidate"]["calls"][-1]; print(c["path"], "|", c["entry"], "|", c["response"])'
```

```text
slides/title | {'audience': 'designers', 'brief': 'Page layout: Margins and grids.'} | Page layout for designers
```

![Terminal showing this command and its output](screenshots/term-b9fe065cc49b.png)

Now save it. `--dataset` names the dataset and is required. `--label` is optional. It records the exact title you expect for this case.

```sh
contextplay case "$call" --dataset titles-dev --label 'Page layout for designers' > case.json
.venv/bin/python -c 'import json; c = json.load(open("case.json")); print(c["dataset_id"], "version", c["dataset_version"], "|", len(c["dataset"]["cases"]), "cases"); print(c["case"]["entry"], "| label", c["case"]["label"])'
```

```text
titles-dev version 2 | 4 cases
{'audience': 'designers', 'brief': 'Page layout: Margins and grids.'} | label Page layout for designers
```

![Terminal showing this command and its output](screenshots/term-f3001713812f.png)

What this shows: `titles-dev` now has four cases and is at version 2. Every added case makes a new version of the dataset. The old version stays readable under the name `titles-dev@1`.

The holdout dataset does not accept cases.

```sh
contextplay case "$call" --dataset titles-holdout
```

```text
{"code":"POLICY_DENIED","message":"Saved cases may only be appended to a current development dataset","trace_id":"<id>"}
```

![Terminal showing this command and its output](screenshots/term-55906b70b4c4.png)

## 7. Search again on the larger dataset

```sh
contextplay search > search.json
.venv/bin/python -c 'import json; s = json.load(open("search.json")); [print(t["passed"], "of", t["cases"], "|", t["bundle"]["title"]["instruction"], "| audience", t["bundle"]["title"]["include_audience"]) for t in s["trials"]]; print("winner", s["winner"]["revision"][:12], "on", s["dataset_id"], "version", s["dataset_version"])'
```

```text
0 of 4 | Write a descriptive title. | audience True
0 of 4 | Write a descriptive title. | audience False
4 of 4 | Write a short title. | audience True
0 of 4 | Write a short title. | audience False
winner 15e40f5ae311 on titles-dev version 2
```

![Terminal showing this command and its output](screenshots/term-23d7316e6333.png)

The same candidate wins, now on four cases, one of them with a label.

`--dataset` chooses the dataset. Name an old version to repeat an earlier search exactly.

```sh
contextplay search --dataset titles-dev@1 > search-v1.json
.venv/bin/python -c 'import json; s = json.load(open("search-v1.json")); print([str(t["passed"]) + " of " + str(t["cases"]) for t in s["trials"]], "on", s["dataset_id"], "version", s["dataset_version"])'
```

```text
['0 of 3', '0 of 3', '3 of 3', '0 of 3'] on titles-dev version 1
```

![Terminal showing this command and its output](screenshots/term-277deee8d226.png)

`search` refuses the holdout dataset. Choosing a candidate on holdout cases would spoil them.

```sh
contextplay search --dataset titles-holdout
```

```text
{"code":"POLICY_DENIED","message":"Search may use development evidence only","trace_id":"<id>"}
```

![Terminal showing this command and its output](screenshots/term-696be409931f.png)

## 8. Evaluate the version on the holdout dataset

`evaluate` scores one candidate on one dataset and stores the result. A stored result is evidence: a record that ties one revision to one dataset and one outcome. Release requires it.

`--revision` names the version to score. With no `--dataset`, `evaluate` uses the holdout dataset.

```sh
contextplay evaluate --revision "$revision" > evaluation.json
.venv/bin/python -c 'import json; e = json.load(open("evaluation.json")); print(e["dataset_id"], e["split"], "|", e["passed"], "of", e["cases"]); [print(r["id"], r["passed"], "|", r["title"]) for r in e["rows"]]'
```

```text
titles-holdout holdout | 3 of 3
h1 True | Text styles for beginners
h2 True | Chart labels for beginners
h3 True | Font size for beginners
```

![Terminal showing this command and its output](screenshots/term-ca7079a9b50e.png)

All three holdout cases pass. Now read what makes this result evidence.

```sh
.venv/bin/python -c 'import json; e = json.load(open("evaluation.json")); [print(k + ":", e[k][:12] if k in ("revision", "baseline_revision", "dataset_digest", "policy") else e[k]) for k in ("revision", "baseline_revision", "baseline_generation", "dataset_id", "dataset_version", "dataset_digest", "scope", "model", "grader", "policy")]'
```

```text
revision: 15e40f5ae311
baseline_revision: 93fda5c69e0d
baseline_generation: 1
dataset_id: titles-holdout
dataset_version: 1
dataset_digest: 99f6095af8c2
scope: workflow
model: offline
grader: title-rubric-v1
policy: c4dedd053061
```

![Terminal showing this command and its output](screenshots/term-d47cb8c56b2b.png)

| Field | Meaning |
| --- | --- |
| `revision` | The candidate that was scored |
| `baseline_revision`, `baseline_generation` | What production used when the evaluation ran |
| `dataset_id`, `dataset_version`, `dataset_digest` | Exactly which cases were used |
| `scope` | `workflow`: every case ran the whole workflow |
| `model` | `offline`: the stand-in model answered |
| `grader` | The name of the rule set that decided pass or fail |
| `policy` | A digest of the workspace rules in force |

The evidence also has an `id`. The release page uses it.

### Add the baseline with `--compare`

`--compare` also scores the baseline on each case, so you see what the edit changed. `--dataset` moves the evaluation to another dataset.

```sh
contextplay evaluate --revision "$revision" --dataset titles-dev --compare > dev-evaluation.json
.venv/bin/python -c 'import json; e = json.load(open("dev-evaluation.json")); print(e["dataset_id"], e["split"], "| candidate", e["passed"], "| baseline", e["baseline_passed"], "| delta", e["delta_passed"]); [print(r["topic"], "|", r["baseline"]["title"], "->", r["title"]) for r in e["rows"]]'
```

```text
titles-dev development | candidate 4 | baseline 0 | delta 4
Keyboard shortcuts | A practical introduction to keyboard shortcuts for beginners -> Keyboard shortcuts for beginners
Page layout | A practical introduction to page layout for beginners -> Page layout for beginners
Color themes | A practical introduction to color themes for beginners -> Color themes for beginners
Page layout | A practical introduction to page layout for designers -> Page layout for designers
```

![Terminal showing this command and its output](screenshots/term-3269d6799ac0.png)

`delta_passed` is the candidate's passes minus the baseline's. Each row starts with the topic of its case. The last row is the case you saved.

### Evaluate an edit you have not saved

You do not need a draft or a version to evaluate. `--prompt` and `--include-audience` describe the candidate directly, as they do for `replay`. You cannot combine them with `--revision`.

```sh
contextplay evaluate --prompt 'Write a question.' --include-audience false > question-evaluation.json
.venv/bin/python -c 'import json; e = json.load(open("question-evaluation.json")); print(e["revision"][:12], "|", e["passed"], "of", e["cases"]); [print(r["id"], r["passed"], "|", r["title"]) for r in e["rows"]]'
```

```text
0e38bd2a6d90 | 0 of 3
h1 False | How do you use text styles?
h2 False | How do you use chart labels?
h3 False | How do you use font size?
```

![Terminal showing this command and its output](screenshots/term-583f4ee1c2e0.png)

The revision is the one your second draft had. The question fails every case. With no option at all, `evaluate` scores `draft_prompt` from `config.yaml`.

## 9. Gate a script with `--check`

By default `evaluate` exits with code 0 whenever it produced a report, even a failing one. `--check` makes the exit code follow the result. That lets a script or a CI job stop on a failing edit.

A passing evaluation exits with 0.

```sh
contextplay evaluate --revision "$revision" --check > evaluation.json
echo "exit code $?"
```

```text
exit code 0
```

![Terminal showing this command and its output](screenshots/term-9a46ff74e77e.png)

A failing evaluation exits with 1. The report is still written, so you can read why.

```sh
contextplay evaluate --prompt 'Write a descriptive title.' --check > failing.json
echo "exit code $?"
.venv/bin/python -c 'import json; e = json.load(open("failing.json")); print(e["passed"], "of", e["cases"])'
```

```text
exit code 1
0 of 3
```

![Terminal showing this command and its output](screenshots/term-1716cccd717b.png)

The same evaluation without `--check` exits with 0.

```sh
contextplay evaluate --prompt 'Write a descriptive title.' > failing.json
echo "exit code $?"
```

```text
exit code 0
```

![Terminal showing this command and its output](screenshots/term-a56bd180f804.png)

An evaluation that cannot run also exits with 1. This time there is no report. The error goes to standard error as one JSON line.

```sh
contextplay evaluate --dataset titles-test --check > error.json
echo "exit code $?"
```

```text
{"code":"NOT_FOUND","message":"The requested project object does not exist","trace_id":"<id>"}
exit code 1
```

![Terminal showing this command and its output](screenshots/term-f89de4b13201.png)

A command line that breaks the option rules exits with 2 before anything runs.

```sh
contextplay evaluate --revision "$revision" --prompt 'Write a question.'
echo "exit code $?"
```

```text
error: the argument '--revision <REVISION>' cannot be used with '--prompt <PROMPT>'

Usage: contextplay evaluate --revision <REVISION>

For more information, try '--help'.
exit code 2
```

![Terminal showing this command and its output](screenshots/term-cde173880bb0.png)

| Exit code | Meaning | Where the detail is |
| --- | --- | --- |
| 0 | The command worked. With `--check`, every case passed and there was at least one case. | The report on standard output |
| 1 | With `--check`, a case failed. Or the command hit an error. | The report on standard output, or a JSON error on standard error |
| 2 | The options are wrong | A usage message on standard error |

In a script, use the command as the condition.

```sh
if contextplay evaluate --revision "$revision" --check > evaluation.json; then
  echo "gate passed"
else
  echo "gate failed"
fi
```

```text
gate passed
```

![Terminal showing this command and its output](screenshots/term-72b615e41b21.png)

`evaluation.json` now holds the newest passing evidence for your revision. The release page reads it.

## 10. Know what the grader measures

The evidence names its grader: `title-rubric-v1`. It is synthetic. It is a fixed set of string checks written for this starter, not a judgment of quality. Each row of a report shows the checks. Print them for the two failing evaluations.

```sh
.venv/bin/python -c 'import json
for name in ("failing.json", "question-evaluation.json"):
    r = json.load(open(name))["rows"][0]
    print(r["title"]); print("  fits", r["fits"], "| audience_kept", r["audience_kept"], "| topic_kept", r["topic_kept"], "| label_match", r["label_match"], "| passed", r["passed"])'
```

```text
A practical introduction to text styles for beginners
  fits False | audience_kept True | topic_kept True | label_match True | passed False
How do you use text styles?
  fits True | audience_kept False | topic_kept True | label_match True | passed False
```

![Terminal showing this command and its output](screenshots/term-948de633fcb5.png)

The long title keeps the audience and the topic but does not fit. The question fits but drops the audience. A case passes only when every check holds.

| Check | Holds when |
| --- | --- |
| `fits` | The `layout` step returned `single line`, which means the title is at most `layout_limit` characters |
| `audience_kept` | The title contains the audience of the case, ignoring upper and lower case |
| `topic_kept` | The title contains the topic of the case, ignoring upper and lower case |
| `label_match` | The case has no label, or the title equals the label exactly |

What the grader does not measure:

- Whether the title is good, clear or correct. It looks for substrings and a length.
- Anything about a real model. The stand-in builds titles from a fixed pattern, so the same input always gives the same title.
- Cost or speed in any useful sense. The rows carry `cost_usd` and `latency_ms`, but for an offline stand-in they say nothing about a provider.

Passing evidence here proves that the release steps work from end to end. It does not prove that `Write a short title.` is a better instruction for a real model.

## Try it yourself

Evaluate on a pinned dataset version. `titles-dev@1` is the dataset as it was before you added a case.

```sh
contextplay evaluate --revision "$revision" --dataset titles-dev@1 --check > pinned-evaluation.json
echo "exit code $?"
.venv/bin/python -c 'import json; e = json.load(open("pinned-evaluation.json")); print(e["dataset_id"], "version", e["dataset_version"], "|", e["passed"], "of", e["cases"])'
```

```text
exit code 0
titles-dev version 1 | 3 of 3
```

![Terminal showing this command and its output](screenshots/term-095dffa1176d.png)

See a label fail. Save the same call again with a label the workflow does not produce. A case cannot be removed afterwards, so this changes `titles-dev` for good. The release page does not depend on it.

```sh
contextplay case "$call" --dataset titles-dev --label 'Layout basics' > /dev/null
contextplay evaluate --revision "$revision" --dataset titles-dev --check > label-evaluation.json
echo "exit code $?"
.venv/bin/python -c 'import json; e = json.load(open("label-evaluation.json")); print(e["dataset_id"], "version", e["dataset_version"], "|", e["passed"], "of", e["cases"]); r = e["rows"][-1]; print(r["title"], "| label", r["label"], "| label_match", r["label_match"])'
```

```text
exit code 1
titles-dev version 3 | 4 of 5
Page layout for designers | label Layout basics | label_match False
```

![Terminal showing this command and its output](screenshots/term-378ae2a04450.png)

The version before the bad label still passes. Pin it by name.

```sh
contextplay evaluate --revision "$revision" --dataset titles-dev@2 --check > pinned-evaluation.json
echo "exit code $?"
```

```text
exit code 0
```

![Terminal showing this command and its output](screenshots/term-596f2ef1fce8.png)

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `UNSUPPORTED_PROMPT` from `draft` or `evaluate` | The instruction is not one of the three in `available_prompts` | Use one of the three, with the exact spelling and the final period |
| `NOT_FOUND` from `version` | The draft `id` is wrong, or `$draft` is empty in a new terminal | Set it again: read `id` from `draft.json` as in step 1 |
| `NOT_FOUND` from `evaluate --revision` | `$revision` is empty or is not a locked version | Read `revision` from `version.json` as in step 3 |
| `NOT_FOUND` from `evaluate --dataset` or `case --dataset` | No dataset has that name | Use `titles-dev`, `titles-holdout`, or a version such as `titles-dev@1` |
| `POLICY_DENIED` from `case` | The dataset is the holdout, or an old version of a dataset | Save cases into `titles-dev` |
| `POLICY_DENIED` from `search` | The dataset is the holdout | Search `titles-dev` and keep the holdout for `evaluate` |
| Exit code 2 and a `cannot be used with` message | Two options that exclude each other | Follow the usage line the message prints |

More help is in [Troubleshooting](troubleshooting.md).

## What you learned

- A draft keeps an edit. A version locks it. A version is named by its revision, the digest of its bundle.
- A development dataset is for choosing and can grow with `case`. A holdout dataset is for testing and is fixed.
- `search` scores a grid of candidates on development cases and names a winner.
- `evaluate` scores one candidate and stores evidence. `--compare` adds the baseline. `--dataset` chooses the cases.
- `--check` turns the result into an exit code: 0 for all passed, 1 for a failure or an error, 2 for wrong options.

**Limit** The grader is a synthetic rubric and the model is an offline stand-in. Passing cases say nothing about real model quality. An evaluation is also only as broad as its dataset: three holdout cases here.

The terms on this page are collected in the [Glossary](glossary.md).

## Next

- [Release and roll back from the command line](cli-release.md)
- [All pages](README.md)

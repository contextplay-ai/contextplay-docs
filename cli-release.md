# Release and roll back from the command line

**Intermediate** · 35 minutes · the workspace from the previous two pages · offline

You have a locked version of the title instruction and evidence that it passes three holdout cases. The slide deck app still writes **A practical introduction to keyboard shortcuts for beginners**, because production still points at the old instruction. How do you move production to the new version, make sure nobody overwrites a release they have not seen, and get back if the release turns out wrong?

## What you will do

- Read production: `generation 1 | Write a descriptive title.`
- Promote your version with its evidence and see `generation 2 | Write a short title.`
- Repeat the command and get `STALE_GENERATION`.
- Roll back to `generation 3 | Write a descriptive title.` and read the audit trail.
- See old evidence refused with `HOLDOUT_FAILED`, then evaluate again and promote.
- Read and change the workspace through `api`.

## Before you begin

Finish [Create a workspace and replay](cli-workspace.md) and [Evaluate an edit](cli-evaluate.md) first. This page uses the `contextplay-demo` directory and the files `version.json` and `evaluation.json` that the second page wrote.

Open a terminal in `contextplay-demo`. Shell variables do not survive a new terminal, so read the revision and the evidence `id` back from the files.

```sh
unset CONTEXTPLAY_URL CONTEXTPLAY_CONFIG CONTEXTPLAY_TOKEN
revision=$(.venv/bin/python -c 'import json; print(json.load(open("version.json"))["revision"])')
evidence=$(.venv/bin/python -c 'import json; print(json.load(open("evaluation.json"))["id"])')
.venv/bin/python -c 'import json; e = json.load(open("evaluation.json")); print("revision", e["revision"][:12], "|", e["split"], e["passed"], "of", e["cases"], "| baseline_generation", e["baseline_generation"])'
```

```text
revision 15e40f5ae311 | holdout 3 of 3 | baseline_generation 1
```

![Terminal showing this command and its output](screenshots/term-c763b63cdf57.png)

**If it does not match** run step 9 of [Evaluate an edit](cli-evaluate.md) again. It writes `evaluation.json`.

## 1. Read the production channel

A channel is a named pointer to one version. This workspace has one channel, `production`. It answers the question "which instructions does the app use now?" The version it points at is the release.

```sh
contextplay api channels/production/manifest > before.json
.venv/bin/python -c 'import json; m = json.load(open("before.json")); print("generation", m["generation"], "|", m["bundle"]["title"]["instruction"]); print("revision", m["revision"][:12]); print(sorted(m))'
```

```text
generation 1 | Write a descriptive title.
revision 93fda5c69e0d
['bundle', 'generation', 'revision']
```

![Terminal showing this command and its output](screenshots/term-d5730ce81d75.png)

What this shows:

- `bundle` is the full set of instructions in the release.
- `revision` is the digest of that bundle. It is the version the workspace started with.
- `generation` is a counter. Every change to the channel adds one. A new workspace is at generation 1.

`contextplay api channel` is a shorter name for the same document.

## 2. Read the audit trail

The audit trail is the list of every change to the channel. Read it before you add to it.

```sh
contextplay api audit > audit.json
.venv/bin/python -c 'import json; [print(a["generation"], a["action"], a["revision"][:12], "| previous", (a["previous"] or "none")[:12], "| evidence", "yes" if a.get("evidence_id") else "no") for a in reversed(json.load(open("audit.json")))]'
```

```text
1 initial 93fda5c69e0d | previous none | evidence no
```

![Terminal showing this command and its output](screenshots/term-92ab241a8001.png)

One entry: generation 1 was the `initial` state, with nothing before it.

## 3. See what a release refuses

`promote` moves the channel to a version. It takes three things, and all three are required.

| Argument | Meaning |
| --- | --- |
| `<REVISION>` | The locked version to release |
| `--evidence <EVIDENCE>` | The `id` of a stored evaluation that supports it |
| `--generation <GENERATION>` | The generation you looked at before deciding |

Before you use it for real, try two releases that must not go through.

Evidence from the development dataset is not enough. On the second page you saved `dev-evaluation.json`, a passing evaluation of the same revision on `titles-dev`.

```sh
dev=$(.venv/bin/python -c 'import json; print(json.load(open("dev-evaluation.json"))["id"])')
contextplay promote "$revision" --evidence "$dev" --generation 1
echo "exit code $?"
```

```text
{"code":"HOLDOUT_FAILED","message":"The pinned release requires passing evidence on every current holdout case","trace_id":"<id>"}
exit code 1
```

![Terminal showing this command and its output](screenshots/term-3d2f4f8659b4.png)

The message says what counts: passing evidence on every current holdout case. Development cases were used to choose the edit, so they cannot also clear it for release.

There is also nothing to roll back to yet.

```sh
contextplay rollback --generation 1
```

```text
{"code":"ROLLBACK_UNAVAILABLE","message":"No immediately previous revision is available","trace_id":"<id>"}
```

![Terminal showing this command and its output](screenshots/term-3ac87269c119.png)

Neither command changed the channel. Refusals print one JSON line and exit with code 1. The `trace_id` differs every time.

## 4. Promote the version

Now use the holdout evidence. `--generation 1` says: "I read the channel at generation 1 and I am replacing that."

`--key release-1` is a global option, so it goes before the subcommand. It attaches a name of your choice to this change. Step 6 comes back to it.

```sh
contextplay --key release-1 promote "$revision" --evidence "$evidence" --generation 1 > after.json
echo "exit code $?"
.venv/bin/python -c 'import json; m = json.load(open("after.json")); print("generation", m["generation"], "|", m["bundle"]["title"]["instruction"]); print("revision", m["revision"][:12])'
```

```text
exit code 0
generation 2 | Write a short title.
revision 15e40f5ae311
```

![Terminal showing this command and its output](screenshots/term-9d3f65e75d89.png)

What this shows: `promote` prints the new state of the channel. Production now points at your version, and the generation is 2.

## 5. See the release take effect

The release changes what the baseline is. On the first page a workflow replay compared the old instruction with the new one. Run the same command now.

```sh
contextplay replay --mode workflow --compare > released.json
.venv/bin/python -c 'import json; r = json.load(open("released.json")); print("first_divergence", r["first_divergence"]); [print(k, "|", r[k]["result"]["title"], "|", r[k]["result"]["layout"]) for k in ("baseline", "candidate")]'
```

```text
first_divergence None
baseline | Keyboard shortcuts for beginners | single line
candidate | Keyboard shortcuts for beginners | single line
```

![Terminal showing this command and its output](screenshots/term-21e4a741f147.png)

Both arms give the short title on a single line, and there is no divergence. The baseline arm runs the release, and the release is now the short instruction. The default candidate has nothing left to change.

## 6. Hit the stale-generation refusal

Suppose you run the same command again. Perhaps the first answer got lost, or a teammate read the channel a minute ago and decided on the same release.

```sh
contextplay --key release-1 promote "$revision" --evidence "$evidence" --generation 1
echo "exit code $?"
```

```text
{"code":"STALE_GENERATION","message":"The expected production pin is stale","trace_id":"<id>"}
exit code 1
```

![Terminal showing this command and its output](screenshots/term-ea2a717a96ac.png)

`STALE_GENERATION` means: you said you were replacing generation 1, but the channel is no longer at generation 1. The command changed nothing.

This check is what keeps two people from overwriting each other. Each one states the generation they looked at. The first release moves the counter, and the second one is told to look again.

### What `--key` does here

The help text for `--key` reads `Reuse a key when retrying the same mutation`. The command line tool sends the key along with any command that changes the workspace, so that a service can recognise a retry.

In a local workspace the key is not what protects you. The retry above reused `release-1` and was still treated as a new request. The generation check refused it. So, in this workspace:

- A retried `promote` or `rollback` is safe because of `--generation`, with or without `--key`.
- A retried `draft`, `case` or `evaluate` runs again and stores a second record.

This page could not show a retry that returns the first answer, so treat `--key` as a label for the change and rely on the generation.

## 7. Roll back

`rollback` moves the channel to the revision it pointed at immediately before. It takes the generation you looked at, for the same reason `promote` does. It needs no evidence.

```sh
contextplay rollback --generation 2 > rollback.json
.venv/bin/python -c 'import json; m = json.load(open("rollback.json")); print("generation", m["generation"], "|", m["bundle"]["title"]["instruction"]); print("revision", m["revision"][:12])'
```

```text
generation 3 | Write a descriptive title.
revision 93fda5c69e0d
```

![Terminal showing this command and its output](screenshots/term-c9145833f0d0.png)

What this shows: production is back on the original instruction. The generation did not go back to 1. It went forward to 3. A rollback is a new change that points at an old version. Nothing is erased.

## 8. Read the audit trail again

```sh
contextplay api audit > audit.json
.venv/bin/python -c 'import json; [print(a["generation"], a["action"], a["revision"][:12], "| previous", (a["previous"] or "none")[:12], "| evidence", "yes" if a.get("evidence_id") else "no") for a in reversed(json.load(open("audit.json")))]'
```

```text
1 initial 93fda5c69e0d | previous none | evidence no
2 promote 15e40f5ae311 | previous 93fda5c69e0d | evidence yes
3 rollback 93fda5c69e0d | previous 15e40f5ae311 | evidence no
```

![Terminal showing this command and its output](screenshots/term-8e3be0483950.png)

Each line is one generation: the action, the revision the channel moved to, the revision it moved from, and whether evidence was attached. The promotion carries evidence. The rollback does not.

The promotion entry stores the `id` of the evidence, so you can go from a release to the evaluation behind it.

```sh
contextplay api audit > audit.json
used=$(.venv/bin/python -c 'import json; print([a for a in json.load(open("audit.json")) if a["action"] == "promote"][0]["evidence_id"])')
contextplay api "evaluations/$used" > used.json
.venv/bin/python -c 'import json; e = json.load(open("used.json")); print(e["dataset_id"], "|", e["passed"], "of", e["cases"], "|", e["grader"], "| revision", e["revision"][:12])'
```

```text
titles-holdout | 3 of 3 | title-rubric-v1 | revision 15e40f5ae311
```

![Terminal showing this command and its output](screenshots/term-9c417bba2179.png)

## 9. Promote again with fresh evidence

You decide the release was right after all. The evidence from before is still stored. Use it with the current generation.

```sh
contextplay promote "$revision" --evidence "$evidence" --generation 3
echo "exit code $?"
```

```text
{"code":"HOLDOUT_FAILED","message":"The pinned release requires passing evidence on every current holdout case","trace_id":"<id>"}
exit code 1
```

![Terminal showing this command and its output](screenshots/term-edcda2ba28e4.png)

It is refused. The evidence did not get worse. It got old. An evaluation records the generation of production at the time it ran, and that evidence says `baseline_generation 1`. Production is at generation 3 now. Evidence is only accepted for the generation it was measured against.

Evaluate again and promote with the new evidence.

```sh
contextplay evaluate --revision "$revision" --check > evaluation.json
evidence=$(.venv/bin/python -c 'import json; print(json.load(open("evaluation.json"))["id"])')
contextplay promote "$revision" --evidence "$evidence" --generation 3 > after.json
.venv/bin/python -c 'import json; e = json.load(open("evaluation.json")); m = json.load(open("after.json")); print("evidence baseline_generation", e["baseline_generation"]); print("generation", m["generation"], "|", m["bundle"]["title"]["instruction"])'
```

```text
evidence baseline_generation 3
generation 4 | Write a short title.
```

![Terminal showing this command and its output](screenshots/term-b3b2fc60987a.png)

In a script, this is the order to keep: read the generation, evaluate with `--check`, promote with that evidence and that generation. If anything moved in between, the promotion is refused and the script starts over.

## 10. Read state through `api`

`workspace` prints everything at once. `api` reads one part by name. With one argument it reads. You have used it for `drafts`, `versions`, `datasets`, `channel` and `audit`.

These names each return a whole collection or document.

```sh
for endpoint in workspace channel channels/production/manifest audit invocations experiments drafts versions revisions datasets search evaluations; do
  contextplay api "$endpoint" > api.json
  .venv/bin/python -c 'import json, sys; print(sys.argv[1], "|", type(json.load(open("api.json"))).__name__)' "$endpoint"
done
```

```text
workspace | dict
channel | dict
channels/production/manifest | dict
audit | list
invocations | list
experiments | list
drafts | list
versions | list
revisions | list
datasets | list
search | list
evaluations | list
```

![Terminal showing this command and its output](screenshots/term-92f22c69994c.png)

| Endpoint | Returns |
| --- | --- |
| `workspace` | The same document as `contextplay workspace` |
| `channel`, `channels/production/manifest` | The production channel |
| `audit` | The audit trail, newest first |
| `invocations` | Recorded calls, newest first |
| `experiments` | Replay reports, newest first |
| `drafts` | Saved drafts |
| `versions`, `revisions` | Locked versions. The two names return the same list. |
| `datasets` | The current datasets |
| `search` | Search reports |
| `evaluations` | Stored evaluations, including each trial of a search |

Add an `id` to read one item. The `id` values come from files you saved on the three pages.

```sh
draft=$(.venv/bin/python -c 'import json; print(json.load(open("draft.json"))["id"])')
experiment=$(.venv/bin/python -c 'import json; print(json.load(open("released.json"))["id"])')
searched=$(.venv/bin/python -c 'import json; print(json.load(open("search.json"))["id"])')
for endpoint in invocations/demo-title runs/demo-slides/calls "experiments/$experiment" "drafts/$draft" "versions/$revision" "revisions/$revision" datasets/titles-dev datasets/titles-dev@1 "search/$searched" "evaluations/$evidence"; do
  contextplay api "$endpoint" > api.json
  .venv/bin/python -c 'import json, sys; d = json.load(open("api.json")); print(sys.argv[1].split("/")[0], "|", type(d).__name__, "|", len(d), "keys" if isinstance(d, dict) else "call")' "$endpoint"
done
```

```text
invocations | dict | 22 keys
runs | list | 1 call
experiments | dict | 7 keys
drafts | dict | 9 keys
versions | dict | 6 keys
revisions | dict | 6 keys
datasets | dict | 4 keys
datasets | dict | 4 keys
search | dict | 5 keys
evaluations | dict | 17 keys
```

![Terminal showing this command and its output](screenshots/term-f453e678a4aa.png)

Each line shows the first part of the endpoint, the type of the answer, and its size. `runs/<run>/calls` is the one that returns a list: every call of one run. Unlike `contextplay calls`, it is not limited to the 50 newest calls.

An endpoint is a path inside the project. A name the project does not have is refused, and so is a path that starts with `/` or contains `..`.

```sh
contextplay api reports
contextplay api /workspace
```

```text
{"code":"NOT_FOUND","message":"The requested project resource does not exist","trace_id":"<id>"}
{"code":"CLI_ERROR","message":"Use a project-relative endpoint"}
```

![Terminal showing this command and its output](screenshots/term-90a208e16491.png)

## 11. Change state through `api`

Give `api` a second argument and it sends a document to the endpoint in place of reading from it. The second argument is a JSON or YAML file, or `-` for standard input.

Each command on these three pages is one such request. The command builds the document from its options.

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

Ask for a plan from a JSON file. This is `contextplay replay --dry-run --prompt 'Write a question.' --compare` written by hand.

```sh
echo '{"scope":"prompt","instruction":"Write a question.","compare":true}' > plan-request.json
contextplay api replays:plan plan-request.json > api-plan.json
.venv/bin/python -c 'import json; p = json.load(open("api-plan.json")); print(p["scope"], p["inferences"], p["target"]); [print(c["before"], "->", c["after"]) for c in p["changes"]]'
```

```text
prompt 2 slides/title#title.instruction
Write a descriptive title. -> Write a question.
```

![Terminal showing this command and its output](screenshots/term-296aea8c96e3.png)

The baseline in this plan is still the descriptive instruction. A replay of a recorded call starts from the bundle that call used, and `demo-title` was recorded before any release.

Save a draft from YAML on standard input.

```sh
echo 'instruction: Write a question.' | contextplay api drafts - > api-draft.json
.venv/bin/python -c 'import json; d = json.load(open("api-draft.json")); print(d["instruction"], "| base_revision", d["base_revision"][:12])'
```

```text
Write a question. | base_revision 15e40f5ae311
```

![Terminal showing this command and its output](screenshots/term-71485e3549cd.png)

The draft's base is the short-title version, because that is the release now.

Fields are checked. A field the endpoint does not know is refused, and the message lists the ones it accepts.

```sh
echo '{"prompt":"Write a question."}' | contextplay api drafts -
```

```text
{"code":"INVALID_INPUT","message":"unknown field `prompt`, expected one of `instruction`, `include_audience`, `draft_id`, `revision`, `target`","trace_id":"<id>"}
```

![Terminal showing this command and its output](screenshots/term-f545cb3b14ef.png)

A change to the channel sent this way follows the same rules as `promote` and `rollback`. Leave out the generation and it is refused.

```sh
echo '{"action":"rollback"}' | contextplay api channels/production/transitions -
```

```text
{"code":"PRECONDITION_REQUIRED","message":"Provide the expected generation","trace_id":"<id>"}
```

![Terminal showing this command and its output](screenshots/term-0864ef370519.png)

Add the generation and it goes through. This leaves production on the original instruction, which is a tidy place to end.

```sh
echo '{"action":"rollback","expected_generation":4}' | contextplay api channels/production/transitions - > rollback.json
.venv/bin/python -c 'import json; m = json.load(open("rollback.json")); print("generation", m["generation"], "|", m["bundle"]["title"]["instruction"])'
```

```text
generation 5 | Write a descriptive title.
```

![Terminal showing this command and its output](screenshots/term-f373d4c08f04.png)

Use the named commands when one exists. They are shorter, and `evaluate --check` gives you an exit code that `api evaluations` does not. Use `api` to read one thing, or from a tool that already builds JSON.

## Try it yourself

Roll back a rollback. Production is at generation 5 on the original instruction. The revision immediately before it is the short-title version.

```sh
contextplay rollback --generation 5 > rollback.json
.venv/bin/python -c 'import json; m = json.load(open("rollback.json")); print("generation", m["generation"], "|", m["bundle"]["title"]["instruction"])'
contextplay api audit > audit.json
.venv/bin/python -c 'import json; [print(a["generation"], a["action"], a["revision"][:12], "| evidence", "yes" if a.get("evidence_id") else "no") for a in reversed(json.load(open("audit.json")))]'
```

```text
generation 6 | Write a short title.
1 initial 93fda5c69e0d | evidence no
2 promote 15e40f5ae311 | evidence yes
3 rollback 93fda5c69e0d | evidence no
4 promote 15e40f5ae311 | evidence yes
5 rollback 93fda5c69e0d | evidence no
6 rollback 15e40f5ae311 | evidence no
```

![Terminal showing this command and its output](screenshots/term-b6dd0bf9bfc1.png)

Read generation 6 with care. `rollback` restores whatever came immediately before, and here that was the promoted version. It went back into production without new evidence. A rollback is always one step back. It is not "return to the last known good version".

Pass a generation that is already behind. The channel is at generation 6.

```sh
contextplay rollback --generation 5
```

```text
{"code":"STALE_GENERATION","message":"The expected production pin is stale","trace_id":"<id>"}
```

![Terminal showing this command and its output](screenshots/term-e0c497897aee.png)

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `STALE_GENERATION` | The channel is not at the generation you passed | Read `generation` from `contextplay api channel` and decide again with that number |
| `HOLDOUT_FAILED` with evidence that passed | The evidence is from a development dataset, or it was measured against an earlier generation | Run `contextplay evaluate --revision "$revision" --check` now and use the new `id` |
| `ROLLBACK_UNAVAILABLE` | The channel is at generation 1 and has no previous revision | Nothing to undo. Promote first. |
| `NOT_FOUND` from `promote` | `$revision` or `$evidence` is empty or wrong, often in a new terminal | Run the block in "Before you begin" again |
| `INVALID_INPUT` with `This revision is already active` | The revision you promote is the release already | Nothing to do. Check `contextplay api channel`. |
| `PRECONDITION_REQUIRED` from `api channels/production/transitions` | The document has no `expected_generation` | Add the generation you read |
| `{"code":"CLI_ERROR","message":"Use a project-relative endpoint"}` | The endpoint starts with `/` or contains `..` | Write the name without a leading slash, such as `audit` |

More help is in [Troubleshooting](troubleshooting.md).

## What you learned

- The production channel points at one version, the release. Its generation counts every change.
- `promote` needs a locked version, passing holdout evidence measured against the current generation, and the generation you read.
- A wrong generation is refused with `STALE_GENERATION`. That check, not `--key`, protects a retry in a local workspace.
- `rollback` steps back exactly one revision and records a new generation. It needs no evidence.
- The audit trail keeps every change with the evidence that supported it.
- `api` reads any part of the workspace by name, and with a document it makes the same requests the named commands make.

**Limit** This is a local workspace for one person. The release here is a pointer in a local database, guarded by synthetic evidence from an offline stand-in model. It shows the order of the steps. It does not show approvals, shared review, signed releases, or how a running app picks up the channel.

The terms on this page are collected in the [Glossary](glossary.md).

## Next

- [Tour the Studio click by click](studio.md)
- [All pages](README.md)

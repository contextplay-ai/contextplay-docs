# Guided path 4: CLI and Studio from first replay to a release

**Beginner to advanced** · Step 4 of 5 · 40 minutes · offline after install

[Start here](start-here.md) · [Set up](guide-setup.md) · [LangGraph](guide-langgraph.md) · [Deep Agents](guide-deepagents.md) · **CLI and Studio** · [Real models](guide-real-models.md)

A slide is titled **A practical introduction to keyboard shortcuts for beginners**. It wraps onto two lines. On this page you try a shorter title instruction, prove it on test cases, release it, roll it back, and then do the same in the browser.

The framework pages compared an edit. This page covers what comes after: keeping the edit, scoring it and shipping it.

| Level | You will | New idea |
| ---: | --- | --- |
| [1](#level-1-install-the-cli-and-create-a-workspace) | Install the `contextplay` command and create a workspace | Workspace |
| [2](#level-2-read-the-plan-before-anything-runs) | See what a replay would do without running it | Plan |
| [3](#level-3-replay-one-call) | Replay the title call, then with your own inputs | Captured call |
| [4](#level-4-run-the-full-workflow) | Run the edit through outline, title and layout | First divergence |
| [5](#level-5-save-a-draft-and-lock-a-version) | Keep the edit as a draft and freeze it | Draft, version, revision |
| [6](#level-6-search-candidates) | Score four candidate recipes on development cases | Search |
| [7](#level-7-evaluate-on-held-out-cases) | Score the frozen version on cases it has not seen | Evidence |
| [8](#level-8-promote-and-roll-back) | Release the version, then undo it | Generation, audit |
| [9](#level-9-do-it-in-the-studio) | Repeat the comparison in the browser | Studio |

This page is independent of the framework pages. It uses its own workspace and does not need the examples clone or the planner.

## Level 1: Install the CLI and create a workspace

You need Rust with Cargo (1.89 or newer), a C toolchain, Python 3.11 or newer, and Linux or macOS. The install compiles from crates.io and takes a few minutes.

```sh
cargo install --locked contextplay --version 0.1.0
contextplay --version
```

```text
contextplay 0.1.0
```

![Terminal showing this output for Level 1, Install the CLI and create a workspace](screenshots/studio-01.png)

Create a workspace in a new, empty directory outside any repository. The first line clears settings that would point the CLI at a remote service. Run `init` before creating the virtual environment, because `init` only writes into an empty directory.

```sh
unset CONTEXTPLAY_URL CONTEXTPLAY_CONFIG CONTEXTPLAY_TOKEN
mkdir contextplay-demo
cd contextplay-demo
contextplay init
python3 -m venv .venv
.venv/bin/python -m pip install --quiet 'contextplay[worker]==0.1.0'
```

```text
{"config":"config.yaml","status":"initialized","worker":"contextplay[worker]==0.1.0"}
```

![Terminal showing this output for Level 1, Install the CLI and create a workspace](screenshots/studio-02.png)

**Every later command on this page runs from `contextplay-demo`.** The workspace holds a `config.yaml`, a synthetic slides workflow with three steps (`outline`, `title`, `layout`), one recorded run of it, and a local database. Nothing leaves your machine.

**Takeaway.** A workspace is one directory with a config, a workflow and its history.

## Level 2: Read the plan before anything runs

`--dry-run` prints the plan for a replay without making a model call. The workspace ships with a suggested edit to the title instruction.

```sh
contextplay replay --dry-run > plan.json
.venv/bin/python -c 'import json; p = json.load(open("plan.json")); print(p["scope"], p["inferences"], p["target"]); [print(c["before"], "->", c["after"]) for c in p["changes"]]'
```

```text
prompt 1 slides/title#title.instruction
Write a descriptive title. -> Write a short title.
```

![Terminal showing this output for Level 2, Read the plan before anything runs](screenshots/studio-03.png)

Read it as: prompt scope, one model call, targeting the `instruction` field of the `slides/title` call, changing it from the first text to the second.

**Takeaway.** Check the target and the change in the plan first. It costs nothing.

## Level 3: Replay one call

Run the plan. Only the title call runs, with the topic and audience from the recorded run.

```sh
contextplay replay > prompt.json
.venv/bin/python -c 'import json; c = json.load(open("prompt.json"))["candidate"]; print(c["result"], c["trace"])'
```

```text
Keyboard shortcuts for beginners ['title']
```

![Terminal showing this output for Level 3, Replay one call](screenshots/studio-04.png)

The full report in `prompt.json` shows the exact request the model received, including each message. Open it and find `request`.

To try the same edit on inputs of your own, pass them as JSON.

```sh
echo '{"topic":"Colors","audience":"artists"}' | contextplay replay --inputs - > colors.json
.venv/bin/python -c 'import json; c = json.load(open("colors.json"))["candidate"]; print(c["result"], c["trace"])'
```

```text
Colors for artists ['title']
```

![Terminal showing this output for Level 3, Replay one call](screenshots/studio-05.png)

**Takeaway.** A captured call gives prompt scope a real input. `--inputs` replaces it.

## Level 4: Run the full workflow

Does the shorter title fix the layout? Run the whole workflow with and without the edit.

```sh
contextplay replay --mode workflow --compare > workflow.json
.venv/bin/python -c 'import json; r = json.load(open("workflow.json")); print(r["status"], r["plan"]["inferences"], r["first_divergence"]); [print(k, "|", r[k]["result"]["title"], "|", r[k]["result"]["layout"], "|", r[k]["trace"]) for k in ("baseline", "candidate")]'
```

```text
completed 4 title
baseline | A practical introduction to keyboard shortcuts for beginners | wrap | ['outline', 'title', 'layout']
candidate | Keyboard shortcuts for beginners | single line | ['outline', 'title', 'layout']
```

![Terminal showing this output for Level 4, Run the full workflow](screenshots/studio-06.png)

Four model calls ran: outline and title in each of the two arms. `layout` is a function, not a model call. `first_divergence` names the first step where the arms differ, here `title`. The baseline wraps and the candidate fits on a single line.

**Takeaway.** Workflow scope shows the downstream effect of an edit, and `first_divergence` tells you where it began.

## Level 5: Save a draft and lock a version

So far the edit lived only in each command. A **draft** keeps it. A **version** freezes a draft so it can never change. The frozen recipe is identified by its **revision**, the digest of its content.

```sh
contextplay draft --instruction 'Write a short title.' > draft.json
draft=$(.venv/bin/python -c 'import json; print(json.load(open("draft.json"))["id"])')
contextplay version "$draft" > version.json
revision=$(.venv/bin/python -c 'import json; print(json.load(open("version.json"))["revision"])')
.venv/bin/python -c 'import json; d = json.load(open("draft.json")); print(d["target"]); [print(c["before"], "->", c["after"]) for c in d["changes"]]'
echo "revision ${revision:0:12}"
```

```text
slides/title#title.instruction
Write a descriptive title. -> Write a short title.
revision 15e40f5ae311
```

![Terminal showing this output for Level 5, Save a draft and lock a version](screenshots/studio-07.png)

Keep this terminal open. The later levels use `$revision`.

**Takeaway.** Drafts are editable. Versions are frozen. Everything after this point refers to a revision, never to loose text.

## Level 6: Search candidates

One input is not evidence. `search` runs a grid of candidate recipes over a **development dataset** of three cases and scores each with the workspace's grader.

```sh
contextplay search > search.json
.venv/bin/python -c 'import json; s = json.load(open("search.json")); [print(t["passed"], "of", t["cases"], "|", t["bundle"]["title"]["instruction"], "| audience", t["bundle"]["title"]["include_audience"]) for t in s["trials"]]; print("winner", s["winner"]["revision"][:12], "on", s["dataset_id"])'
```

```text
0 of 3 | Write a descriptive title. | audience True
0 of 3 | Write a descriptive title. | audience False
3 of 3 | Write a short title. | audience True
0 of 3 | Write a short title. | audience False
winner 15e40f5ae311 on titles-dev
```

![Terminal showing this output for Level 6, Search candidates](screenshots/studio-08.png)

The grid crosses two instructions with whether the audience is sent as context. Only the short instruction with the audience passes all three cases. The winner's revision is the one you froze in Level 5. Each row in `search.json` records the title, its length and whether it fits.

**Takeaway.** Search compares several candidates on the same cases. A winner is a proposal, not a release.

## Level 7: Evaluate on held-out cases

A candidate chosen on development cases must be checked on cases that played no part in choosing it. `evaluate` scores a frozen revision on the **holdout dataset** and stores the result as **evidence**. `--check` makes the command fail if any case fails, so it can gate a script.

```sh
contextplay evaluate --revision "$revision" --check > evaluation.json
echo "exit code $?"
evidence=$(.venv/bin/python -c 'import json; print(json.load(open("evaluation.json"))["id"])')
.venv/bin/python -c 'import json; e = json.load(open("evaluation.json")); print(e["dataset_id"], e["split"], e["passed"], "of", e["cases"]); [print(r["id"], r["passed"], "|", r["title"]) for r in e["rows"]]'
```

```text
exit code 0
titles-holdout holdout 3 of 3
h1 True | Text styles for beginners
h2 True | Chart labels for beginners
h3 True | Font size for beginners
```

![Terminal showing this output for Level 7, Evaluate on held-out cases](screenshots/studio-09.png)

**Takeaway.** Evidence ties one revision to one dataset and one result. Promotion requires it.

## Level 8: Promote and roll back

The **production channel** points at the revision applications should use. Each change to it increases the **generation** by one. Look at it, then promote your revision with its evidence.

```sh
contextplay api channels/production/manifest > before.json
.venv/bin/python -c 'import json; m = json.load(open("before.json")); print("generation", m["generation"], "|", m["bundle"]["title"]["instruction"])'
contextplay promote "$revision" --evidence "$evidence" --generation 1 > after.json
.venv/bin/python -c 'import json; m = json.load(open("after.json")); print("generation", m["generation"], "|", m["bundle"]["title"]["instruction"])'
```

```text
generation 1 | Write a descriptive title.
generation 2 | Write a short title.
```

![Terminal showing this output for Level 8, Promote and roll back](screenshots/studio-10.png)

`--generation 1` says "I looked at generation 1". If someone else released in the meantime, your command is refused instead of overwriting their change. Try it by repeating the promotion:

```sh
contextplay promote "$revision" --evidence "$evidence" --generation 1
```

```text
{"code":"STALE_GENERATION","message":"The expected production pin is stale","trace_id":"<id>"}
```

![Terminal showing this output for Level 8, Promote and roll back](screenshots/studio-11.png)

Now undo the release. Rollback does not rewrite history. It creates generation 3, pointing at the earlier revision.

```sh
contextplay rollback --generation 2 > rollback.json
.venv/bin/python -c 'import json; m = json.load(open("rollback.json")); print("generation", m["generation"], "|", m["bundle"]["title"]["instruction"])'
contextplay api audit > audit.json
.venv/bin/python -c 'import json; [print(a["generation"], a["action"], a["revision"][:12]) for a in reversed(json.load(open("audit.json")))]'
```

```text
generation 3 | Write a descriptive title.
1 initial 93fda5c69e0d
2 promote 15e40f5ae311
3 rollback 93fda5c69e0d
```

![Terminal showing this output for Level 8, Promote and roll back](screenshots/studio-12.png)

**Takeaway.** A release moves a pointer, guarded by evidence and by the generation you inspected. The audit trail keeps every move.

## Level 9: Do it in the Studio

The Studio is the same workspace in a browser. Start the server and leave it running.

```sh
contextplay serve
```

```text
ContextPlay at http://127.0.0.1:8417
```

Open [http://127.0.0.1:8417/slides.html](http://127.0.0.1:8417/slides.html). The server listens only on your machine. Stop it with Ctrl+C when you are done.

![The Studio workbench with the workflow map, the title instruction and the slide preview](screenshots/studio-ui-01-workbench.png)

### Replay one prompt

1. In **Workflow map**, the **Title** step is selected. This is the call you are editing.
2. In **Title instruction**, the **System instruction** box holds `Write a short title.`
3. Choose **Run this prompt**. A **Review execution plan** dialog opens. This is the plan from Level 2: one model call, offline, no tools and no external writes.

![The Review execution plan dialog showing one model call, an offline destination and zero external writes](screenshots/studio-ui-02-plan.png)

4. Choose **Execute**. **Slide preview** shows the candidate, `Keyboard shortcuts for beginners`, at 32 characters, and **Experiment result** appears below it.

![Slide preview showing the candidate title at 32 characters after the prompt replay](screenshots/studio-ui-03-result.png)

### Compare both arms

5. Turn on **Compare with baseline**. The label under **Run this prompt** changes from 1 call to 2 calls.
6. Choose **Run this prompt**, then **Execute**. **Experiment result** shows **Baseline replay** and **Candidate** side by side.

![Experiment result with the baseline replay and the candidate side by side](screenshots/studio-ui-04-compare.png)

### Run the full workflow

7. Choose **Run full workflow**, then **Execute**. This is Level 4. **First divergence** names `title`. The baseline layout is `wrap` and the candidate layout is `single line`.

![The full workflow result with first divergence at title, baseline layout wrap and candidate layout single line](screenshots/studio-ui-05-workflow.png)

### Change the inputs

8. Under **Inputs & context**, choose **Test inputs**. **Brief** and **Audience** are the workflow entry fields. The **Prompt input mode** list also offers **Direct test input**, the Studio counterpart of `--inputs` in Level 3.

![The Test inputs tab with the Brief and Audience fields](screenshots/studio-ui-06-inputs.png)

### Save the draft

9. Choose **Save draft** at the top of the page. A **Draft saved** dialog shows the short id of the draft. This is Level 5.

![The Draft saved dialog showing the short id of the saved draft](screenshots/studio-ui-07-draft.png)

### Scenarios, evaluations and versions

10. Choose **Scenarios** in the sidebar. The page lists the `titles dev` and `titles holdout` datasets from Levels 6 and 7, three cases each. Each row has an **Open in workbench** button.

![The Scenarios page listing the development and holdout cases](screenshots/studio-ui-08-scenarios.png)

11. Choose **Evaluations**. **Run evaluation** is Level 7 and **Run recipe search** is Level 6. Pick a dataset and a candidate first.

![The Evaluations page with the dataset and candidate selectors](screenshots/studio-ui-09-evaluations.png)

12. Choose **Versions**. **Production** shows revision `93fda5c6` at generation 3, which is where Level 8 left the channel. **Channel history** lists the same three entries as the audit trail: initial, promote, rollback.

![The Versions page showing production at generation 3, recipe versions, release evidence and channel history](screenshots/studio-ui-10-versions.png)

Steps 1 to 12 were clicked through on the 0.1.0 release, and the images are captures of that session. **Run evaluation**, **Run recipe search**, **Create version from draft**, **Publish**, **Roll back**, **Open draft**, **Open in workbench** and **Direct test input** were not used for this guide. Use the CLI levels above for those.

The terminal images on the guided path pages are renderings of the recorded command output, not photographs of a terminal window.

**Limit.** These labels are from the Studio bundled with release 0.1.0. The [Slides walkthrough](workbench.md) and the [workbench walkthrough](platform-workbench.md) describe the newer Studio that you run [from source](install.md#run-the-current-workbench-from-source), so their labels differ.

**Takeaway.** The Studio and the CLI are two views of one workspace. Anything you save in one appears in the other.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `init` refuses to run | The directory is not empty | Run it in a new directory, before creating `.venv` |
| A replay fails to start the worker | The worker package is missing | Run the `pip install` line from Level 1 with `.venv/bin/python` |
| `STALE_GENERATION` on your first promotion | The channel has already moved | Read the current generation from `contextplay api channels/production/manifest` and pass that number |
| `serve` cannot bind | Another process is using port 8417 | Stop the other server, or change `listen` in `config.yaml` |
| The CLI talks to a remote service | `CONTEXTPLAY_URL` is set | Run the `unset` line from Level 1 |

## What you can do now

- Plan, replay and compare an edit from the terminal.
- Keep an edit as a draft and freeze it as a version.
- Search candidates, evaluate the winner on held-out cases and keep the evidence.
- Promote a version, see a stale release refused, roll back and read the audit trail.
- Find the same steps in the Studio.

**Limits to remember.** The workspace uses an offline stand-in model and a synthetic grader, so passing cases say nothing about real model quality. This is a single-user local workspace. Shared review, approvals and signed releases belong to the team service, described in [Governed releases](governance.md) and the [Team pilot](team.md).

## Next

**[Guided path 5: Use a real model with OpenAI or Claude →](guide-real-models.md)**

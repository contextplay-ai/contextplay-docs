# Slides Studio reference

**Look up** · Reference · every control, value and message of Slides Studio

What does this switch do? Why is **Publish** gray? Find any control or message of Slides Studio here. It is the page at `/slides.html` that [Tour Studio](studio.md) walks through.

The examples come from a new local workspace, where the model is scripted. [Workspace reference](cli-workspace-reference.md) explains the fields of the reports.

## Menu and top bar

| Control | What it does |
| --- | --- |
| **Workbench**, **Scenarios**, **Evaluations**, **Versions** | Open the four pages described below |
| **ContextPlay Platform** | Opens the Playground at `/`, where your own workflows run. **Slides Studio** in its menu brings you back |
| **Workbench guide** | Shows four lines about the workbench |
| **Connection** | Asks for the token of a team workspace. A local workspace needs none: leave the field empty |
| **Production** | The first eight characters of the version that production uses now. Opens **Versions** |
| **Synthetic data** | A label: all data here is made up |

Saved drafts, cases, versions and releases survive a reload. The result on screen and an unsaved edit do not.

## Workflow map

Choosing a step changes the line below the map and nothing else. The editor always edits **Title**.

| Step | What the line shows |
| --- | --- |
| **Slide brief** | **Workflow entry**: the brief that the full workflow starts from |
| **Outline** | **Output to Title**: the topic in the selected recording |
| **Title** | **Selected binding**: `slides.title`, the name of this model call |
| **Layout** | **Title budget**: 36 characters per line |

## Title instruction

| Control | What it does |
| --- | --- |
| **System instruction** | The instruction for the title model. The scripted model accepts the three presets only |
| **Presets** | Fills the box with `Write a descriptive title.`, `Write a short title.` or `Write a question.` |
| **Reset to recorded** | Puts back the instruction and the audience switch of the recorded call |
| **Include audience** | When off, the message with the audience is left out of the context |
| **Compare with baseline** | When on, each run also runs the baseline, with as many calls again |
| **Run this prompt** | Runs the title call alone. This is prompt scope |
| **Run full workflow** | Runs outline, title and layout. This is workflow scope |
| **Save draft** | Saves the instruction and the audience switch under an ID |
| **Open draft** | Loads a saved draft. It appears after the first save |

The baseline depends on the run. On a recorded call, **Run this prompt** repeats the recorded request unchanged. With your own inputs, and in the full workflow, the baseline uses the instruction that production has now.

## Slide preview

| Part | Meaning |
| --- | --- |
| **Recorded**, **Baseline replay**, **Candidate** | Whose title you see: from the recording, the baseline or your edit |
| **Title length** | The number of characters in the title |
| **Layout preview** | Worked out from the recorded title. No layout step ran |
| **Layout outcome** | **Single line** or **Wraps** after a full workflow. **Not measured** after a prompt run |
| **Line budget** | The most characters that fit on one line: 36 |
| **Draft changed** | You changed something after this run |

## Inputs and context

### Captured messages

**Recorded invocation** lists the saved model calls, newest first. Your own runs appear in it after you reload the page. A title call is listed by its topic and an outline call by a long ID. **exact** says that the request was saved as it was sent, so a replay can rebuild it.

The button on each message, such as **Outline**, opens the place it came from in **Source provenance**. **Inspect call** shows the recorded result and runs nothing.

### Source provenance

| Row | Where the message came from |
| --- | --- |
| **System instruction** | **Versioned title recipe**: the instruction in use when the call was recorded |
| **Audience** | **Workflow entry input**: the input of the whole run |
| **Topic** | **Outline step output**: the step before |

**Invocation and release metadata** opens the raw record. [A recorded call](cli-workspace-reference.md#a-recorded-call) explains its fields.

### Test inputs

| Control | What it feeds |
| --- | --- |
| **Prompt input mode**: **Recorded invocation** | **Run this prompt** uses the selected recording |
| **Prompt input mode**: **Direct test input** | **Run this prompt** uses the fields **Topic** and **Audience** that appear. No recording is needed |
| **Workflow entry**: **Brief**, **Audience** | **Run full workflow** starts from these two fields |

### Routing controls

Some workflows call the same step more than once. These controls make the sample do that, so you can aim your edit at one visit. Open **Test inputs**, then **Routing controls**. They change **Run full workflow** only.

![The Test inputs tab with Routing controls open: two title visits, and the draft applied to title visit 2 only](screenshots/studio-tour-39-routing-set.png)

| Control | What it does |
| --- | --- |
| **Title visits** | How often the title step runs, from 1 to 8. The last title sets the layout |
| **Apply draft to** | **Every title visit**, or one of them. Other visits use the current release |
| **Skip the title binding** | Leaves the title step out |

With the settings in the picture, each arm says **Title visit 2 · 1 matching attempt**. With **Skip the title binding**, both arms say **target not reached**. The run finished, but it never came to the step you edited, so it says nothing about your edit.

## Review execution plan

**Run this prompt**, **Run full workflow** and **Inspect call** show this dialog first. **Execute** starts the run. **Cancel** closes the dialog, and nothing runs. **Run evaluation** and **Run recipe search** start at once.

| First line | What will run |
| --- | --- |
| **Run this prompt using the selected capture.** | The recorded call, with your instruction |
| **Rebuild context using the selected capture.** | The recorded call without its audience message |
| **Run this prompt using direct test inputs.** | The title call, with your **Topic** and **Audience** |
| **Run full workflow using a fresh workflow entry.** | Every step, from your **Brief** and **Audience** |
| **Inspect captured call using the selected capture.** | Nothing. Studio reads the recording |

| Value | Meaning |
| --- | --- |
| **Maximum model calls** | The most calls this run may make |
| **Destination** | **offline**: the scripted model. Nothing leaves your machine |
| **Cost ceiling** | The most this run may cost |
| **Input fidelity** | **exact**: the recorded request. **approved fixture**: test inputs that the workspace allows |
| **Tool executions**, **External writes** | Both 0: no tool runs, and nothing outside the workspace changes |
| **Request and field changes** | Each change to the request, with its text before and after |

## Experiment result

| Part | Meaning |
| --- | --- |
| **Baseline replay**, **Candidate** | The two arms. Without **Compare with baseline** you see the candidate only |
| **First divergence** | The first step where the two arms differ |
| **Trace and staged effects** | The steps that ran, and each model call. `"targeted": true` marks the call that used your edit |
| **Execution plan and request diff** | The plan you approved |
| **Inputs or draft changed** | You changed something after this run. Run again for a result that fits |

[A replay report](cli-workspace-reference.md#a-replay-report) explains the fields.

## Scenarios

A dataset is a list of test cases. **titles dev** is for trying ideas. **titles holdout** is for the final check, on cases that played no part in your choice. Below each list you see its version and size, such as **1 · 3 cases**.

| Control | What it does |
| --- | --- |
| **Open in workbench** | Loads the case into **Test inputs** |
| **Save captured case** | Adds the selected recording to **titles dev**. You cannot add to the holdout |
| **Case label** | The exact title you expect. The case passes only when the title equals it. Leave it empty for no expected title |

## Evaluations

![The Evaluations page: 3 of 3 holdout cases passed, with a pass for fit, topic and audience](screenshots/studio-tour-57-evaluation-holdout.png)

| Control | What it does |
| --- | --- |
| **Dataset** | The cases to run |
| **Candidate** | A saved version, or the current draft. A draft is saved as a version first |
| **Compare with production** | Adds the title that production gives for each case. The marks still describe the candidate |
| **Run evaluation** | Runs the full workflow on every case and marks each title |
| **Run recipe search** | Tries the descriptive and the short instruction, each with and without the audience, on **titles dev** |
| **Use winner in draft** | Puts the best of the four in the editor. Nothing is released |

**Fit** means the title is on one line. **Topic** and **Audience** mean the title names them. No column shows the label check, so you can see **4/5 passed** while every row says **Pass**.

## Versions

![The Versions page: production at generation 1, two versions, three rows of evidence and the channel history](screenshots/studio-tour-62-versions.png)

| Part | Meaning |
| --- | --- |
| **Create version from draft** | Freezes the draft. The ID comes from the content, so the same draft gives the same ID |
| **Production** | The version in use. **Generation** goes up by one with each release and each rollback |
| **Release evidence** | One row for each evaluation and each search trial. **Stale** means production has moved since |
| **Publish** | Points production at this version |
| **Roll back** | Points production at the version before, as a new generation. Gray at generation 1 |
| **Channel history** | Every move of production, newest first |

**Publish** is gray unless all of these are true: the evidence comes from **titles holdout**, every case passed, production has not moved since, and production does not use this version already.

## The same from the command line

Studio and the `contextplay` command work on the same workspace. `FILE` holds the inputs as JSON. `CALL`, `DRAFT`, `REVISION` and `EVIDENCE` are IDs. A command needs the whole ID, not the eight characters that Studio shows. You find it with `contextplay calls`, `contextplay api drafts`, `contextplay api versions` and `contextplay api evaluations`. `N` is the generation that **Versions** shows now.

| In Studio | Command |
| --- | --- |
| **Inspect call** | `contextplay replay --mode inspect` |
| **Run this prompt** | `contextplay replay --mode call` |
| **Compare with baseline** | Add `--compare` |
| **Include audience** off | `contextplay replay --mode rebuild --include-audience false` |
| **Direct test input** | `contextplay replay --inputs FILE` with `{"topic":"Colors","audience":"artists"}` |
| **Run full workflow** | `contextplay replay --mode workflow --entry FILE` with `brief` and `audience` |
| **Title visits**, **Apply draft to** | Put `"title_visits":2` in that file and add `--target-visit 2` |
| **Recorded invocation** | `contextplay calls` |
| **Save draft** | `contextplay draft --instruction 'Write a short title.'` |
| **Create version from draft** | `contextplay version DRAFT` |
| **Save captured case** | `contextplay case --dataset titles-dev --label 'LABEL' CALL` |
| **Run evaluation** | `contextplay evaluate --revision REVISION`, with `--dataset titles-dev` or `--compare` |
| **Run recipe search** | `contextplay search` |
| **Publish** | `contextplay promote REVISION --evidence EVIDENCE --generation N` |
| **Roll back** | `contextplay rollback --generation N` |

[Command reference](commands.md) has every option.

## Messages and fixes

| What you see | Likely cause | Fix |
| --- | --- | --- |
| **Select an approved local instruction for the title binding** | The box holds text that is not a preset | Choose a preset and run again |
| **This invocation does not contain the selected title binding** | **Recorded invocation** is on an outline call | Choose an entry named by a topic |
| **Run this prompt** ignores the recording you chose | **Prompt input mode** is **Direct test input** | Open **Test inputs** and choose **Recorded invocation** |
| **4/5 passed**, and every row says **Pass** | The label of a case is not equal to its title | Use the exact title as the label, or none |
| Every **Publish** button is gray | See the four conditions in [Versions](#versions) | Run a new evaluation on **titles holdout · holdout** |

[Troubleshooting](troubleshooting.md#cli-workspace) covers messages of the `contextplay` command and of the other tools.

## Next

- [Tour Studio](studio.md) uses the main controls in order.
- [Workspace reference](cli-workspace-reference.md) explains settings, plans, reports and releases.
- [Register your own workflow](platform-workflows.md) takes you to the Playground.

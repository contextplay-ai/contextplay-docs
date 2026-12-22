# Tour the Studio click by click

**Beginner** · 60 minutes · Rust with Cargo, Python 3.11 or newer, a browser · offline

A slide is titled **A practical introduction to keyboard shortcuts for beginners**. The title is 60 characters long and the slide fits 36 on a line, so it wraps. The Studio is the browser view of a ContextPlay workspace. Can you find a shorter title instruction, test it and ship it without leaving the browser?

This page clicks every control the Studio has, one step at a time, with a screenshot after each step. Nothing leaves your machine. The model is an offline stand-in and all data is synthetic.

## What you will do

- Read the workbench: the workflow map, the title instruction, the slide preview and the recorded messages.
- Replay the title call with a new instruction and see **Keyboard shortcuts for beginners** at **32 characters**.
- Run the full workflow and see **First divergence title**, with the layout going from **wrap** to **single line**.
- Replay with your own inputs and see **Colors for artists**.
- Save a draft, save a test case, run evaluations and see **3/3 passed**.
- Publish the new instruction to production at **Generation 2**, then roll back to **Generation 3**.

## Before you begin

You need the `contextplay` command, version 0.1.0. [Set up](setup.md) installs it with `cargo install --locked contextplay --version 0.1.0`.

Create a workspace in a new, empty directory named `contextplay-demo`. A workspace is one directory that holds a config file, a sample workflow, one recorded run of it and a local database.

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

![Terminal showing this command and its output](screenshots/term-0499e5f6e71b.png)

The first line clears settings that would point the command at a remote service. `contextplay init` writes the workspace and prints the one line above. The last two lines install the worker, the Python package that runs the sample workflow when you replay it. Run `init` before you create `.venv`, because `init` only writes into an empty directory.

The sample workflow makes a slide in three steps. **Outline** is a model call that extracts a topic from a brief. **Title** is a model call that writes a title. **Layout** is a plain function that checks whether the title fits on one line.

## 1. Start the Studio

The Studio is served by the same command that created the workspace. Run this from `contextplay-demo` and leave it running.

```sh
contextplay serve
```

```text
ContextPlay at http://127.0.0.1:8417
```

![Terminal showing this command and its output](screenshots/term-58cd53d4c9a2.png)

Open `http://127.0.0.1:8417/slides.html` in a browser. The address `127.0.0.1` means the server listens only on your own machine.

![The Studio workbench as it first opens, with the sidebar on the left and the Context workbench page on the right](screenshots/studio-tour-01-open-studio.png)

**Check**: the page heading reads **Context workbench** and the top bar shows a green **Synthetic data** label.

## 2. Find your way around the workbench

Scroll down once to see the whole page. Every later step uses one of these regions.

![The whole workbench page: sidebar, top bar, Workflow map, Title instruction, Slide preview, and Inputs and context](screenshots/studio-tour-02-workbench-layout.png)

| Region | Where | What it is for |
| --- | --- | --- |
| Sidebar, upper part | Left | The four pages: **Workbench**, **Scenarios**, **Evaluations**, **Versions** |
| Sidebar, lower part | Left | **ContextPlay Platform**, **Workbench guide**, **Connection**, and the label **Local workspace** |
| Top bar | Top | The current page name, the **Synthetic data** label and the **Production** pin |
| **Workflow map** | First card | The steps of the workflow, in order |
| **Title instruction** | Left card | The editor for your edit, and the buttons that run it |
| **Slide preview** | Right card | The slide title, its length and whether it fits |
| **Inputs & context** | Bottom card | The messages the model received, where each came from, and the inputs for test runs |

The **Production** pin shows `93fda5c6`. That is the first eight characters of a digest. A digest is a fingerprint computed from content: the same content always gives the same digest. Here it identifies the set of instructions that production uses now.

## 3. Select each step in the workflow map

The **Workflow map** shows four buttons joined by arrows. The label on the right, **2 model steps · 1 function**, counts them. Choose each button and read the line under the map.

Choose **Slide brief**. The line reads **Workflow entry** followed by `Keyboard shortcuts: Use the keys to navigate faster.` This is the input the whole workflow starts from.

![Workflow map with Slide brief selected, showing the workflow entry text](screenshots/studio-tour-03-map-brief.png)

Choose **Outline**. The line reads **Output to Title** followed by `Keyboard shortcuts`. This is the topic the outline step passed to the title step in the recorded run.

![Workflow map with Outline selected, showing its output to the title step](screenshots/studio-tour-04-map-outline.png)

Choose **Layout**. The line reads **Title budget** followed by `36 characters per line`. A title longer than 36 characters wraps.

![Workflow map with Layout selected, showing the title budget of 36 characters per line](screenshots/studio-tour-05-map-layout.png)

Choose **Title** again. The line reads **Selected binding** followed by `slides.title`. A binding is the name of one model call inside the workflow. The small dot on the **Title** button marks it as the call you can edit.

![Workflow map with Title selected, showing the selected binding slides.title](screenshots/studio-tour-06-map-title.png)

What this shows: selecting a step changes only the line under the map. The rest of the page stays the same. In this Studio the editor always targets the title call.

## 4. Read the Title instruction card

This card holds your edit. An edit is a change to the context of one call. Context is everything the model receives for that call: here, a system instruction and two user messages.

![The Title instruction card with the instruction box, two switches and two run buttons](screenshots/studio-tour-07-title-instruction.png)

| Part | What it means |
| --- | --- |
| **Draft** tag | The text in the box is your working copy. Nothing is saved yet. |
| **System instruction** box | The instruction the title model will receive. It opens with `Write a short title.`, the edit the workspace suggests. |
| `title.instruction` | The name of the field you are editing. |
| **Presets** menu | Three ready-made instructions. Step 5 uses it. |
| **Reset to recorded** | Puts back what the recorded run used. Step 7 uses it. |
| **Include audience** | Whether the audience is sent to the title model. Step 6 uses it. |
| **Compare with baseline** | Whether to also run an unchanged version next to yours. Step 15 uses it. |
| **Run this prompt** | Runs the title call alone. The label under it reads **1 call · Recorded input**. |
| **Run full workflow** | Runs outline, title and layout. The label under it reads **2 calls · Includes layout**. |

## 5. Choose an instruction preset

Open the **Presets** menu and choose **Descriptive title**. The box changes to `Write a descriptive title.` and the menu goes back to showing **Presets**.

![Title instruction card after choosing the Descriptive title preset](screenshots/studio-tour-08-preset-descriptive.png)

Now choose **Question**. The box changes to `Write a question.`

![Title instruction card after choosing the Question preset](screenshots/studio-tour-09-preset-question.png)

| Preset | Text placed in the box |
| --- | --- |
| **Descriptive title** | `Write a descriptive title.` |
| **Short title** | `Write a short title.` |
| **Question** | `Write a question.` |

What this shows: a preset only fills the box. Nothing runs. You can also type in the box, but the offline model in this workspace accepts only these three texts. "Try it yourself" shows what happens with any other text.

## 6. Turn the Include audience switch off

Choose the **Include audience** switch so it turns grey.

![Title instruction card with the Include audience switch turned off](screenshots/studio-tour-10-include-audience-off.png)

What this shows: the switch is part of your edit. When it is off, a replay leaves the `Audience: beginners` message out of the context. Nothing runs yet, and the labels under the two run buttons do not change. Step 17 runs with the switch off.

## 7. Reset to recorded

Choose **Reset to recorded**, the link under the box.

![Title instruction card after Reset to recorded, showing Write a descriptive title and Include audience on](screenshots/studio-tour-11-reset-to-recorded.png)

The box now reads `Write a descriptive title.` and **Include audience** is on again. Those are the values the recorded run used, so the reset undid both changes from steps 5 and 6.

Put your edit back before you continue. Open **Presets** and choose **Short title**.

![Title instruction card with the Short title preset restored](screenshots/studio-tour-12-preset-short.png)

**Check**: the box reads `Write a short title.` and **Include audience** is on.

## 8. Read the Slide preview

The right card draws the slide.

![Slide preview showing the recorded title wrapping over three lines, 60 characters, Wraps, line budget 36 characters](screenshots/studio-tour-13-slide-preview.png)

| Part | Value now | Meaning |
| --- | --- | --- |
| Label at the top right | **Recorded** | The title shown is the one the recorded run produced, not a new result. |
| Slide | **A practical introduction to keyboard shortcuts for beginners** | The recorded title. |
| **Title length** | **60 characters** | The count of characters in the title. |
| **Layout preview** | **Wraps** | 60 is more than the budget, so the title needs more than one line. |
| **Line budget** | **36 characters** | The limit the layout step uses. |

The footer reads **Captured title with a synthetic layout preview.** The Studio worked out **Wraps** from the length. No layout step ran.

## 9. Read the captured messages

Scroll to **Inputs & context**. The **Captured messages** tab is open. It shows the exact messages the title model received in the recorded run.

![Inputs and context card on the Captured messages tab with three numbered messages](screenshots/studio-tour-14-captured-messages.png)

| No. | Role | Content | Button on the right |
| --- | --- | --- | --- |
| 01 | system | `Write a descriptive title.` | **Recipe** |
| 02 | user | `Audience: beginners` | **Entry input** |
| 03 | user | `Keyboard shortcuts` | **Outline** |

**Recorded invocation** is a menu of recorded calls. An invocation is one recorded model call. A new workspace has one, named **Keyboard shortcuts**. The green **exact** label is the fidelity of the recording: the request was stored exactly as it was sent, so a replay can rebuild it.

The button on each row names where that message came from. Step 10 follows one.

## 10. Follow a message to its source

Choose **Outline** on row 03. The card switches to the **Source provenance** tab and highlights **Topic**.

![Source provenance tab with System instruction, Audience and Topic rows, Topic highlighted](screenshots/studio-tour-15-source-provenance.png)

| Row | Origin shown | Value | Status |
| --- | --- | --- | --- |
| **System instruction** | Versioned title recipe | `Write a descriptive title.` | **Sent** |
| **Audience** | Workflow entry input | `beginners` | **Sent** |
| **Topic** | Outline step output | `Keyboard shortcuts` | **Sent** |

Provenance means origin. The instruction came from the versioned recipe, the audience came from the workflow input, and the topic came from the outline step. **Recipe** and **Entry input** on the other rows open this same tab with their own row highlighted.

Choose **Invocation and release metadata** to open the raw record.

![Source provenance tab with Invocation and release metadata expanded, showing a JSON record](screenshots/studio-tour-16-source-metadata.png)

| Field | Meaning |
| --- | --- |
| `id` | The name of the recorded call, `demo-title`. |
| `revision` | The full digest of the instructions in use when the call was recorded. It starts with `93fda5c6`. |
| `fidelity` | `exact`, as in step 9. |
| `slots` | The editable fields. There is one, `title.instruction`, at `/messages/0/content`, the first message. |
| `reads` | The values the call read from elsewhere: `outline.topic` and `entry.audience`. |

## 11. Open the Test inputs tab

Choose **Test inputs**.

![Test inputs tab showing Prompt input mode, and the Workflow entry fields Brief and Audience](screenshots/studio-tour-17-test-inputs.png)

- **Prompt input mode** is set to **Recorded invocation**. **Run this prompt** will use the inputs of the recorded call. The other choice is **Direct test input**, used in step 18.
- **Workflow entry** holds **Brief** and **Audience**. **Run full workflow** starts from these two fields.

Choose **Routing controls** to open the last group.

![Test inputs tab with Routing controls expanded: Skip the title binding, Title visits, Apply draft to](screenshots/studio-tour-18-routing-controls.png)

**Skip the title binding**, **Title visits** and **Apply draft to** change how the full workflow runs. Step 20 uses them. Close the group again and choose **Captured messages** to return to the first tab.

## 12. Inspect the recorded call

Choose **Inspect call** at the top right of **Inputs & context**. A dialog titled **Review execution plan** opens.

![Review execution plan dialog for Inspect captured call, showing Maximum model calls 0](screenshots/studio-tour-19-inspect-plan.png)

The first line reads **Inspect captured call using the selected capture.** **Maximum model calls** is **0**. Inspecting reads the recording and runs nothing. Choose **Execute**.

A card titled **Capture inspection** appears. Choose **Trace and staged effects** and **Execution plan and request diff** to open both groups.

![Capture inspection card with the recorded output, 0 model calls, and both detail groups expanded](screenshots/studio-tour-20-inspect-result.png)

**Recorded output** shows the recorded title with the status **recorded** and **0 model calls**. In the first group `trace` is empty, because no step ran, and `counts` shows `"model": 0`. In the second group `"scope": "inspect"` and `"inferences": 0` say the same thing.

CLI equivalent: `contextplay replay --mode inspect`.

## 13. Run this prompt and review the plan

A replay runs a recorded call again with your edit applied. Before anything runs, the Studio shows a plan. Choose **Run this prompt**, then choose **Request and field changes** in the dialog.

![Review execution plan dialog for Run this prompt, with Request and field changes expanded to show one replace operation](screenshots/studio-tour-21-plan-dialog.png)

The first line reads **Run this prompt using the selected capture.**

| Fact | Value | Meaning |
| --- | --- | --- |
| **Maximum model calls** | **1** | The most model calls this run may make. This is its budget. |
| **Destination** | **offline** | The model is the offline stand-in. No network request is made. |
| **Cost ceiling** | **$0.00** | The most the run may cost. |
| **Input fidelity** | **exact** | The inputs are the exact recorded request. |
| **Tool executions** | **0** | No tools will run. |
| **External writes** | **0** | Nothing outside the workspace will be written. |

**Request and field changes** lists what your edit changes in the request:

```json
[
  {
    "after": "Write a short title.",
    "before": "Write a descriptive title.",
    "op": "replace",
    "pointer": "/messages/0/content"
  }
]
```

One operation replaces the content of message 0, the system instruction. Nothing else in the request changes. **Cancel** closes the dialog without running.

## 14. Execute and read the Experiment result

Choose **Execute**.

![Workbench after the prompt replay: Slide preview shows Keyboard shortcuts for beginners at 32 characters, and an Experiment result card appears](screenshots/studio-tour-22-prompt-result.png)

Two things changed.

- **Slide preview** now has two buttons, **Recorded** and **Candidate**, with **Candidate** selected. It shows **Keyboard shortcuts for beginners**, **Title length 32 characters** and **Layout outcome Not measured**. The candidate is the result of the run that used your edit. Layout is not measured because only the title call ran.
- A new **Experiment result** card shows one box named **Candidate** with the status **success**, the title, and **1 model calls · 0 ms · $0.00**.

Choose **Trace and staged effects** and **Execution plan and request diff** to open both groups.

![Experiment result card with Trace and staged effects and Execution plan and request diff expanded](screenshots/studio-tour-23-prompt-result-details.png)

**Trace and staged effects** shows what ran:

```json
{
  "trace": [
    "title"
  ],
  "attempts": [
    {
      "step": "title",
      "visit": 1,
      "attempt": 1,
      "targeted": true,
      "dispatch": "dispatched",
      "release": "15e40f5ae311e450b3f9e394a88d903bd43956b1195033fa5474040e22b4eff8"
    }
  ],
  "counts": {
    "fixture_read": 0,
    "model": 1,
    "tool": 0,
    "write": 0
  },
  "release": "93fda5c69e0d3907dcebbe69ef8d4ed471bd6ddd462367e7781cc72787030bb5"
}
```

| Field | Meaning |
| --- | --- |
| `trace` | The steps that ran, in order. Only `title`. |
| `attempts` | One entry per model call. `targeted: true` marks the call your edit applied to. |
| `attempts[0].release` | The digest of the instructions that call used. It starts with `15e40f5a`, your edit. |
| `counts` | One model call, no tools, no writes. |
| `release` (last line) | The digest production uses, `93fda5c6`. |

**Execution plan and request diff** shows the plan that was approved. The lines that matter are `"scope": "call"`, `"inferences": 1`, `"target": "slides/title#title.instruction"`, and the same `changes` list as in step 13. Scope says how much of the workflow a replay runs: one call (prompt scope) or every step (workflow scope). This run is prompt scope. The Studio writes `call` for a prompt-scope replay of a recorded call, and `prompt` when you type the inputs yourself, as in step 18. `plan_digest` is the fingerprint of the plan. The Studio sends it back when you choose **Execute**, so the run is refused if the plan changed in between.

CLI equivalent: `contextplay replay --mode call`.

## 15. Compare with baseline

One result does not show what changed. Turn on **Compare with baseline**.

![Workbench after turning on Compare with baseline: the labels read 2 calls and 4 calls, and amber labels mark the old result as out of date](screenshots/studio-tour-24-compare-on.png)

The labels under the buttons now read **2 calls · Recorded input** and **4 calls · Includes layout**. Two amber labels appear: **Draft changed** on **Slide preview** and **Inputs or draft changed** on **Experiment result**. They warn that the result on screen came from different settings.

Choose **Run this prompt**. The plan now shows **Maximum model calls 2**.

![Review execution plan dialog with Compare with baseline on, showing Maximum model calls 2](screenshots/studio-tour-25-compare-plan.png)

Choose **Execute**.

![Experiment result with First divergence title, a Baseline replay box and a Candidate box side by side](screenshots/studio-tour-26-compare-result.png)

The result now has two arms. An arm is one of the two runs in a comparison.

| Arm | Instruction used | Title |
| --- | --- | --- |
| **Baseline replay** | The recorded request, unchanged: `Write a descriptive title.` | **A practical introduction to keyboard shortcuts for beginners** |
| **Candidate** | Your edit, `Write a short title.` | **Keyboard shortcuts for beginners** |

The baseline is the unchanged run you compare against. When you replay a recording, the baseline arm sends the recorded request again as it was. When you run with direct inputs (step 18) or run the full workflow (step 16), the baseline arm uses the instructions production has now. In this workspace both are `Write a descriptive title.` until step 35. **First divergence title** names the first step where the two arms differ.

**Slide preview** now has three buttons. Choose **Baseline replay**.

![Slide preview with the Baseline replay button selected, showing the 60 character baseline title](screenshots/studio-tour-27-preview-baseline.png)

| Button | Shows |
| --- | --- |
| **Recorded** | The title stored in the recording, drawn as a slide |
| **Baseline replay** | The title the baseline arm produced now, **60 characters** |
| **Candidate** | The title the candidate arm produced now, **32 characters** |

Choose **Candidate** again before you continue.

CLI equivalent: `contextplay replay --mode call --compare`.

## 16. Run the full workflow

A shorter title is only useful if it fixes the layout. Choose **Run full workflow** and open **Request and field changes**.

![Review execution plan dialog for Run full workflow, showing Maximum model calls 4 and Input fidelity approved fixture](screenshots/studio-tour-28-workflow-plan.png)

The first line reads **Run full workflow using a fresh workflow entry.** The run starts from the **Brief** and **Audience** fields, not from the recording. **Maximum model calls** is **4**: outline and title, in each of two arms. **Input fidelity** reads **approved fixture**, which means the inputs are test data the workspace allows, not a recording. Choose **Execute**.

![Full workflow result: the slide shows the candidate title on a single line, and both arms list their layout](screenshots/studio-tour-29-workflow-result.png)

| Arm | Title | Model calls | Layout |
| --- | --- | --- | --- |
| **Baseline replay** | **A practical introduction to keyboard shortcuts for beginners** | 2 | **wrap** |
| **Candidate** | **Keyboard shortcuts for beginners** | 2 | **single line** |

**Slide preview** now draws the candidate as a slide, with **Layout outcome Single line**. The footer reads **Layout measured using the synthetic character budget.** This time the layout step ran. The millisecond figures differ on every run.

Open the three detail groups.

![Full workflow result with the trace of both arms and the execution plan expanded](screenshots/studio-tour-30-workflow-result-details.png)

In both arms `trace` reads `outline`, `title`, `layout`. In the candidate arm the `title` attempt has `targeted: true` and a `release` that starts with `15e40f5a`. The `outline` attempt has `targeted: false` and uses `93fda5c6`. Your edit touched one call and nothing else. In the plan, `"scope": "workflow"` and `"inferences": 4`.

CLI equivalent: `contextplay replay --mode workflow --compare`.

## 17. Replay without the audience

Now use the switch from step 6. Turn **Include audience** off and choose **Run this prompt**.

![Review execution plan dialog titled with Rebuild context, listing three request changes](screenshots/studio-tour-31-rebuild-plan.png)

The first line now reads **Rebuild context using the selected capture.** Removing a message changes the shape of the request, so the Studio rebuilds the context instead of swapping one field. **Request and field changes** is already open and lists three operations: replace the instruction, replace message 1 with the topic, and remove message 2. Together they drop `Audience: beginners`. Choose **Execute**.

![Rebuild context result: baseline keeps the long title, candidate reads Keyboard shortcuts at 18 characters](screenshots/studio-tour-32-rebuild-result.png)

The label on **Experiment result** reads **Rebuild context**. The candidate title is **Keyboard shortcuts**, **18 characters**. Without the audience message the model has no audience to mention.

Turn **Include audience** on again before you continue.

CLI equivalent: `contextplay replay --mode rebuild --include-audience false --prompt 'Write a short title.' --compare`.

## 18. Replay with a direct test input

So far every prompt run used the recorded inputs. You can type your own. Choose **Test inputs**, then set **Prompt input mode** to **Direct test input**. Two new fields appear. Type `Colors` in **Topic** and `artists` in the **Audience** field beside it.

![Test inputs tab in Direct test input mode with Topic set to Colors and Audience set to artists](screenshots/studio-tour-33-direct-input.png)

The label under **Run this prompt** now reads **2 calls · Direct input**. Choose **Run this prompt**.

![Review execution plan dialog reading Run this prompt using direct test inputs](screenshots/studio-tour-34-direct-plan.png)

The first line reads **Run this prompt using direct test inputs.** and **Input fidelity** is **approved fixture**. Choose **Execute**.

![Direct input result: baseline A practical introduction to colors for artists, candidate Colors for artists](screenshots/studio-tour-35-direct-result.png)

| Arm | Title |
| --- | --- |
| **Baseline replay** | **A practical introduction to colors for artists** |
| **Candidate** | **Colors for artists**, **18 characters** |

What this shows: a prompt replay does not need a recording when you supply the inputs the call reads. **Topic** and **Audience** are those two inputs.

CLI equivalent: `contextplay replay --inputs FILE --compare`, where the file holds `{"topic":"Colors","audience":"artists"}`.

## 19. Run the full workflow with your own brief

**Topic** feeds the title call directly. The full workflow starts one step earlier, from a brief. Under **Workflow entry**, replace **Brief** with `Colors: Pick a palette that reads well.` and the **Audience** below it with `artists`.

![Test inputs tab with the Workflow entry Brief set to Colors: Pick a palette that reads well, and Audience set to artists](screenshots/studio-tour-36-own-brief.png)

Choose **Run full workflow**.

![Review execution plan dialog for the full workflow with the new brief, Maximum model calls 4](screenshots/studio-tour-37-own-brief-plan.png)

Choose **Execute**.

![Full workflow result for the Colors brief: baseline wraps, candidate Colors for artists fits on a single line](screenshots/studio-tour-38-own-brief-result.png)

| Arm | Title | Layout |
| --- | --- | --- |
| **Baseline replay** | **A practical introduction to colors for artists** | **wrap** |
| **Candidate** | **Colors for artists** | **single line** |

The outline step turned your brief into the topic `Colors`, and the title step used it. In the **Workflow map**, **Slide brief** now shows your brief. **Outline** still shows `Keyboard shortcuts`, because that line always reads from the selected recording, not from the last run.

The two pairs of fields are separate. **Topic** and **Audience** feed **Run this prompt**. **Brief** and **Audience** under **Workflow entry** feed **Run full workflow**.

CLI equivalent: `contextplay replay --mode workflow --compare --entry FILE`, where the file holds `{"brief":"Colors: Pick a palette that reads well.","audience":"artists"}`.

## 20. Use the routing controls

Some workflows call the same step more than once. The routing controls let the sample workflow do that, so you can aim your edit at one visit. Open **Routing controls**. Set **Title visits** to `2` and set **Apply draft to** to **Title visit 2 only**.

![Routing controls with Title visits set to 2 and Apply draft to set to Title visit 2 only](screenshots/studio-tour-39-routing-set.png)

The label under **Run full workflow** now reads **6 calls · Includes layout**. Choose **Run full workflow**.

![Review execution plan dialog saying Apply the draft only to title visit 2, Maximum model calls 6](screenshots/studio-tour-40-routing-plan.png)

The dialog adds a line: **Apply the draft only to title visit 2. All other visits use the current release.** A release is the set of instructions production uses now. Choose **Execute**, then open **Trace and staged effects** under **Candidate**.

![Result with two title visits: both arms show Title visit 2 and 1 matching attempt, and the candidate trace lists title twice](screenshots/studio-tour-41-routing-result.png)

Each arm reads **Title visit 2 · 1 matching attempt** and **3 model calls**. The candidate `trace` is `outline`, `title`, `title`, `layout`. The first title visit has `targeted: false` and uses `93fda5c6`. The second has `targeted: true` and uses `15e40f5a`. The note under the controls explains the outcome: **The last title sets the layout.**

Now tick **Skip the title binding**. The label under **Run full workflow** drops to **2 calls · Includes layout**. Choose **Run full workflow**.

![Review execution plan dialog saying This entry will skip the selected visit, Maximum model calls 2](screenshots/studio-tour-42-skip-plan.png)

The dialog reads **Apply the draft only to title visit 2. This entry will skip the selected visit.** **Request and field changes** is an empty list. Choose **Execute**.

![Result when the title step is skipped: both arms read target not reached](screenshots/studio-tour-43-skip-result.png)

Both arms show the status **target not reached** and **1 model calls**. **Slide preview** reads **The workflow did not reach the title step.** The run finished, but your edit had nothing to apply to. That is a result to recognise, not an error.

Put the controls back before you continue: untick **Skip the title binding**, set **Title visits** to `1` and set **Apply draft to** to **Every title visit**.

CLI equivalent: `contextplay replay --mode workflow --compare --entry FILE --target-visit 2`, with `"title_visits":2` added to the entry file.

## 21. Save a draft

Your edit lives only in this browser tab. A draft is a saved copy of an edit that you can open again later. Scroll to the top and choose **Save draft**.

![Draft saved dialog showing the eight character id of the new draft](screenshots/studio-tour-44-draft-saved.png)

A dialog titled **Draft saved** reads **Your title recipe draft is saved as** followed by an eight character id. Your id differs from the one in the picture. The only button is **Cancel**, and it closes the dialog. The draft stays saved.

A new button, **Open draft**, now sits beside **Save draft**. It appears once the workspace has at least one draft.

CLI equivalent: `contextplay draft --instruction 'Write a short title.'`.

## 22. Open the draft again

Change the editor first, so you can see the draft come back. Choose the **Question** preset and turn **Include audience** off. Then choose **Open draft**.

![Open saved draft dialog with a Draft menu listing Write a short title and the draft id](screenshots/studio-tour-45-open-draft-dialog.png)

The dialog **Open saved draft** has a **Draft** menu. Each entry shows the instruction and the short id. Choose **Open draft** in the dialog.

![Workbench after opening the draft: the instruction reads Write a short title and Include audience is on, with Open draft beside Save draft](screenshots/studio-tour-46-draft-opened.png)

The box reads `Write a short title.` again and **Include audience** is on. A draft stores both the instruction and the switch.

## 23. Choose another recorded invocation

Every model call your runs made was recorded. First point prompt runs back at recordings: choose **Test inputs** and set **Prompt input mode** to **Recorded invocation**. Then choose **Captured messages** and open the **Recorded invocation** menu.

The menu is now long. After the steps above it has 24 entries. Title calls are named by their topic, so several entries read **Colors** or **Keyboard shortcuts**. Outline calls are named by a long id. Choose the first entry named **Colors**.

![Workbench with a Colors invocation selected: the preview shows its recorded title and the messages show Audience: artists](screenshots/studio-tour-47-invocation-colors.png)

The messages now read `Audience: artists` and `Colors`, and **Slide preview** shows that call's recorded title. The **Experiment result** card is gone, because it belonged to the previous selection. Choose **Run this prompt**, then **Execute**.

![Replay of the Colors invocation: baseline A practical introduction to colors for artists, candidate Colors for artists](screenshots/studio-tour-48-invocation-colors-result.png)

The plan read **Run this prompt using the selected capture.** The candidate is **Colors for artists**. You replayed a call that one of your own earlier runs recorded.

Now choose the first entry that is named by a long id.

![Inputs and context for an outline invocation: the system message reads Extract the topic and the user message is the brief](screenshots/studio-tour-49-invocation-outline.png)

This is an outline call. Its messages are `Extract the topic.` and the brief. Choose **Run this prompt**.

![Red alert at the top of the workbench: This invocation does not contain the selected title binding](screenshots/studio-tour-50-invocation-outline-refused.png)

No dialog opens. A red alert reads **This invocation does not contain the selected title binding**. The editor targets the title call, and an outline call has no title instruction to replace. Choose the cross at the right of the alert to dismiss it.

Return to the first recording before you continue: open **Recorded invocation** and choose the last entry in the list. The messages read `Audience: beginners` and `Keyboard shortcuts` again.

**If it does not match**: if **Run this prompt** shows **Direct input** under it, the run ignores the menu. Set **Prompt input mode** to **Recorded invocation**.

CLI equivalent: `contextplay calls` lists the recorded invocations.

## 24. Open the Scenarios page

One input is not proof. A dataset is a list of test cases. Choose **Scenarios** in the sidebar.

![Scenarios page listing the titles dev dataset and the titles holdout dataset, three cases each](screenshots/studio-tour-51-scenarios.png)

| Dataset | Label | Cases | Used for |
| --- | --- | --- | --- |
| **titles dev** | **development** | Keyboard shortcuts, Page layout, Color themes | Trying ideas and choosing between them |
| **titles holdout** | **holdout** | Text styles, Chart labels, Font size | The final check, on cases that played no part in choosing |

Each row shows the case name, its brief, its audience and an **Open in workbench** button. The footer of each card reads **1 · 3 cases**: dataset version 1, three cases.

## 25. Save the captured call as a case

You can turn the selected recording into a development case. Choose **Save captured case**. In **Case label**, type `Keyboard shortcuts for beginners`.

![Save captured case dialog with the Development dataset menu and the Case label field filled in](screenshots/studio-tour-52-save-case-dialog.png)

The **Development dataset** menu offers only **titles dev**. Holdout datasets cannot be changed from here. Choose **Save case**.

![Scenarios page after saving: titles dev has a fourth case named Keyboard shortcuts for beginners](screenshots/studio-tour-53-case-saved.png)

**titles dev** now has a fourth row, and its footer reads **2 · 4 cases**. The dataset moved to version 2.

The label is more than a name. An evaluation passes a labelled case only when the generated title equals the label exactly. That is why this step uses the title you expect, **Keyboard shortcuts for beginners**. An empty label adds the case with no expected title. "Try it yourself" shows a label that does not match.

CLI equivalent: `contextplay case --dataset titles-dev --label 'Keyboard shortcuts for beginners' demo-title`.

## 26. Open a case in the workbench

In **titles holdout**, choose **Open in workbench** on the **Chart labels** row.

![Workbench after opening the Chart labels case: Direct test input mode with Topic Chart labels and Brief Chart labels: Tips](screenshots/studio-tour-54-case-in-workbench.png)

The Studio returns to the workbench with **Test inputs** open and **Prompt input mode** set to **Direct test input**. **Topic** reads `Chart labels`, **Brief** reads `Chart labels: Tips` and both audiences read `beginners`. **Slide preview** still shows the recorded title until you run something. Choose **Run full workflow**, then **Execute**.

![Full workflow result for the Chart labels case: baseline wraps, candidate Chart labels for beginners fits on a single line](screenshots/studio-tour-55-case-workflow-result.png)

| Arm | Title | Layout |
| --- | --- | --- |
| **Baseline replay** | **A practical introduction to chart labels for beginners** | **wrap** |
| **Candidate** | **Chart labels for beginners** | **single line** |

## 27. Open the Evaluations page

An evaluation runs one set of instructions over every case in a dataset and scores each result. Choose **Evaluations** in the sidebar.

![Evaluations page with the Regression evaluation card and the Recipe search card](screenshots/studio-tour-56-evaluations.png)

| Control | Value now | Meaning |
| --- | --- | --- |
| **Dataset** | **titles holdout · holdout** | The cases to run |
| **Candidate** | **Version current workbench draft** | What to score. The other entry, `93fda5c6`, is the production instructions. |
| **Compare with production** | off | Whether to also run production on each case |
| **Run evaluation** | | Starts the evaluation |
| **Run recipe search** | | Tries a grid of instructions on the development dataset |

## 28. Run an evaluation on the holdout dataset

Leave the controls as they are and choose **Run evaluation**.

![Evaluation results on the holdout dataset: 3/3 passed, three rows with Pass under Fit, Topic and Audience](screenshots/studio-tour-57-evaluation-holdout.png)

An **Evaluation results** card appears with **3/3 passed**.

| Case | Title | Fit | Topic | Audience |
| --- | --- | --- | --- | --- |
| Text styles | Text styles for beginners | Pass | Pass | Pass |
| Chart labels | Chart labels for beginners | Pass | Pass | Pass |
| Font size | Font size for beginners | Pass | Pass | Pass |

**Fit** means the title fits the line budget. **Topic** means the title kept the topic. **Audience** means the title kept the audience.

The footer reads **Candidate** `15e40f5a` **· Evidence** and an id. Two things happened before the scoring. The Studio saved your draft and froze it as a version, a copy that can never change. A version is identified by its revision, the digest of its content. `15e40f5a` is the revision of `Write a short title.` with the audience included. Evidence is the stored result of one evaluation: one revision, one dataset, one score. The **Candidate** menu now also lists `15e40f5a`.

CLI equivalent: `contextplay evaluate --revision REVISION`.

## 29. Run an evaluation on the development dataset

Set **Dataset** to **titles dev · development**. Set **Candidate** to `15e40f5a`, so the Studio scores the existing version instead of making another one. Choose **Run evaluation**.

![Evaluation results on the development dataset: 4/4 passed, including the case saved in step 25](screenshots/studio-tour-58-evaluation-dev.png)

The card reads **4/4 passed**. The fourth row is the case you saved in step 25. It passes because the title equals its label.

CLI equivalent: `contextplay evaluate --dataset titles-dev --revision REVISION`.

## 30. Compare with production

Set **Dataset** back to **titles holdout · holdout**, tick **Compare with production** and choose **Run evaluation**.

![Evaluation results with Compare with production on: each row shows the candidate title and a Baseline line under it](screenshots/studio-tour-59-evaluation-compare.png)

The card still reads **3/3 passed**. Each row now has a second line, such as **Baseline · A practical introduction to text styles for beginners**. That is the title the production instructions give for the same case. The pass marks describe the candidate.

CLI equivalent: `contextplay evaluate --revision REVISION --compare`.

## 31. Run a recipe search

A search compares several candidates on the same cases. Choose **Run recipe search**.

![Search results table with four rows and the label Candidate found, above the evaluation results](screenshots/studio-tour-60-recipe-search.png)

A **Search results** card appears above the evaluation results, labelled **Candidate found**.

| Instruction | Audience included | Cases passed |
| --- | --- | --- |
| Write a descriptive title. | Yes | 0/4 |
| Write a descriptive title. | No | 0/4 |
| Write a short title. | Yes | 4/4 |
| Write a short title. | No | 0/4 |

The search crossed two instructions with the audience on and off, on the four development cases. Only the short instruction with the audience passes every case. A winner is a proposal, not a release.

Choose **Use winner in draft**.

![Workbench after Use winner in draft: the instruction reads Write a short title and Include audience is on](screenshots/studio-tour-61-winner-in-draft.png)

The Studio returns to the workbench and loads the winner into the editor: `Write a short title.` with **Include audience** on. Here that matches what you already had.

CLI equivalent: `contextplay search`.

## 32. Open the Versions page

Choose **Versions** in the sidebar.

![Versions page with the Production card at generation 1, two recipe versions, three evidence rows and one history entry](screenshots/studio-tour-62-versions.png)

| Card | Shows now |
| --- | --- |
| **Production** | **Current revision** `93fda5c6`, **Generation 1**, **Title instruction Write a descriptive title.**, and a **Roll back** button |
| **Recipe versions** | `15e40f5a` Write a short title. Included, and `93fda5c6` Write a descriptive title. Included |
| **Release evidence** | Three rows for `15e40f5a`: 3/3, 4/4 and 3/3, each labelled **Local evaluation** |
| **Channel history** | One entry: **initial**, `93fda5c6`, **Generation 1** |

The production channel is a pointer to the revision your application should use. Each time the pointer moves, the generation goes up by one. **Roll back** is disabled, because at generation 1 there is nothing earlier to return to.

## 33. Create a version from the draft

Choose **Create version from draft**.

![Version created dialog reading Candidate revision 15e40f5a is ready for evaluation](screenshots/studio-tour-63-version-created.png)

The dialog **Version created** reads **Candidate revision** `15e40f5a` **is ready for evaluation.** The revision is the same one as before, because the content is the same and a revision is a digest of content. **Recipe versions** still has two rows. Choose **Cancel** to close the dialog.

CLI equivalent: `contextplay version DRAFT`, with the id of a saved draft.

## 34. Read the release evidence

Look at **Release evidence** again. It now has seven rows.

![Release evidence table with seven rows; only the two 3/3 rows have an active Publish button](screenshots/studio-tour-64-release-evidence.png)

| Candidate | Cases passed | Source | **Publish** |
| --- | --- | --- | --- |
| `8869c579` | 0/4 | Search trial | Disabled |
| `15e40f5a` | 4/4 | Search trial | Disabled |
| `ffbfa5ea` | 0/4 | Search trial | Disabled |
| `93fda5c6` | 0/4 | Search trial | Disabled |
| `15e40f5a` | 3/3 | Step 30, holdout | Enabled |
| `15e40f5a` | 4/4 | Step 29, development | Disabled |
| `15e40f5a` | 3/3 | Step 28, holdout | Enabled |

The four new rows are the trials of the search in step 31. They were stored as evidence when the search ran, and the table picked them up when step 33 reloaded the workspace.

**Publish** is enabled only when the evidence is from the holdout dataset, every case passed, and the revision is not already in production. A perfect score on development cases is not enough. The table has no dataset column, so tell the rows apart by their case counts: holdout has three cases and development has four.

## 35. Publish the candidate

Choose **Publish** on the first enabled row.

![Publish candidate dialog reading Move production to revision 15e40f5a](screenshots/studio-tour-65-publish-dialog.png)

The dialog **Publish candidate** reads **Move production to revision 15e40f5a.** and **Production generation 1 will advance only if the service accepts the transition.** The service checks that production is still at generation 1. If someone else had released in the meantime, the publish would be refused. Choose **Publish**.

![Versions page after publishing: production at revision 15e40f5a, generation 2, with the evaluation rows marked Stale](screenshots/studio-tour-66-published.png)

| What | Before | After |
| --- | --- | --- |
| **Current revision** | `93fda5c6` | `15e40f5a` |
| **Generation** | 1 | **2** |
| **Title instruction** | Write a descriptive title. | **Write a short title.** |
| **Production** pin in the top bar | `93fda5c6` | `15e40f5a` |
| **Roll back** | Disabled | Enabled |
| **Channel history** | initial | **promote**, `15e40f5a`, **Generation 2**, above initial |

The three evaluation rows are now labelled **Stale** and every **Publish** button is disabled. Evidence records the generation it was measured against. Once production moves, that evidence no longer describes the current state. The four search rows keep the label **Local evaluation** and stay disabled, because they are development results.

CLI equivalent: `contextplay promote REVISION --evidence EVIDENCE --generation 1`.

## 36. Roll back

Choose **Roll back**.

![Roll back production dialog reading Restore the previous audited revision as a new production generation](screenshots/studio-tour-67-rollback-dialog.png)

The dialog **Roll back production** reads **Restore the previous audited revision as a new production generation.** and **Production generation 2 will advance only if the service accepts the transition.** Choose **Roll back**.

![Production card after the rollback: revision 93fda5c6, generation 3, Write a descriptive title](screenshots/studio-tour-68-rolled-back.png)

**Current revision** is `93fda5c6` again, **Title instruction** is **Write a descriptive title.**, and **Generation** is **3**. A rollback does not erase generation 2. It adds a new generation that points at the earlier revision. **Roll back** stays enabled.

CLI equivalent: `contextplay rollback --generation 2`.

## 37. Read the channel history

Scroll to **Channel history**.

![Channel history listing rollback at generation 3, promote at generation 2 and initial at generation 1](screenshots/studio-tour-69-channel-history.png)

| Entry | Revision | Generation |
| --- | --- | --- |
| **rollback** | `93fda5c6` | 3 |
| **promote** | `15e40f5a` | 2 |
| **initial** | `93fda5c6` | 1 |

The newest entry is at the top. Every move of the pointer is kept.

The **Production** pin in the top bar is also a link. Choose **Workbench** in the sidebar, then choose the pin.

![Versions page reached by choosing the Production pin, which now shows 93fda5c6](screenshots/studio-tour-70-production-pin.png)

The pin opens the **Versions** page from any page and always shows the current production revision.

## 38. Open the Workbench guide

Choose **Workbench** in the sidebar, then **Workbench guide** in the lower part of the sidebar.

![Workbench guide dialog with four numbered lines](screenshots/studio-tour-71-workbench-guide.png)

A dialog lists four lines:

1. Inspect the title call and follow each message to its source.
2. Edit an instruction or switch the audience context. The offline model recognizes the three presets.
3. Run the title alone to read its text, or run the full slide workflow to measure layout.
4. Evaluate a version on the holdout dataset, then review its release evidence in Versions.

It is a reminder of the path you have followed. It changes nothing. Choose **Cancel** to close it.

## 39. Open Connection

Choose **Connection**.

![Workspace connection dialog with a Bearer token field and a Connect button](screenshots/studio-tour-72-connection.png)

The dialog **Workspace connection** reads **Enter a team bearer token to access a configured team workspace. Local mode works with an empty token.** A local workspace needs no token. Leave **Bearer token** empty and choose **Connect**.

The Studio loads the workspace again. The **Experiment result** card disappears, and saved drafts, cases, versions and history remain. **Cancel** closes the dialog and keeps the page as it was.

## 40. Open ContextPlay Platform

Choose **ContextPlay Platform**.

![The ContextPlay Platform page: a dark sidebar and a Playground for a Research assistant workflow](screenshots/studio-tour-73-platform.png)

The link leaves the Studio and opens `http://127.0.0.1:8417/`. This is a different application served by the same command. Its sidebar lists **Playground**, **Runs**, **Datasets**, **Experiments**, **Versions**, **Releases** and **Operations**, and it opens on a sample workflow named **Research assistant**. This page does not cover it.

Choose **Slides Studio** near the bottom of that sidebar to return. The Studio loads fresh: the editor shows `Write a short title.`, **Compare with baseline** is off, and the last result is gone. Everything you saved is still there.

## Try it yourself

Start each of these from the workbench after step 40, with **Compare with baseline** off.

### Type an instruction the offline model does not know

Type `Write a title in five words.` in the **System instruction** box and choose **Run this prompt**.

![Red alert at the top of the workbench: Select an approved local instruction for the title binding](screenshots/studio-tour-74-refused-instruction.png)

No plan dialog opens. A red alert reads **Select an approved local instruction for the title binding**. The offline stand-in knows only the three presets. Dismiss the alert with the cross.

### Run the Question preset through the workflow

Choose the **Question** preset, then **Run full workflow**, then **Execute**.

![Full workflow result for the Question preset: How do you use keyboard shortcuts for beginners, 48 characters, Wraps](screenshots/studio-tour-75-question-workflow.png)

With the comparison off there is one arm. **Candidate** reads **How do you use keyboard shortcuts for beginners?** at **48 characters**, and **Layout outcome** is **Wraps**. A different instruction is not always a better one.

### Publish again after the rollback

Choose the **Short title** preset. Open **Evaluations** and choose **Run evaluation**. The card reads **3/3 passed**. Open **Versions**. A new first row in **Release evidence** reads `15e40f5a`, 3/3, **Local evaluation**, with **Publish** enabled. Choose **Publish**. The dialog names **Production generation 3**. Choose **Publish** again.

![Versions page after the second publish: production at 15e40f5a, generation 4, and four history entries](screenshots/studio-tour-76-published-again.png)

**Production** reads `15e40f5a` at **Generation 4**, and **Channel history** has a second **promote** entry at the top. The new evidence is itself marked **Stale** now. Fresh evidence is needed for each publish.

### Save a case whose label does not match

Open **Scenarios**, choose **Save captured case**, type `Keyboard shortcuts` in **Case label** and choose **Save case**. Open **Evaluations**, set **Dataset** to **titles dev · development** and choose **Run evaluation**.

![Evaluation results reading 4/5 passed while every row shows Pass in all three columns](screenshots/studio-tour-77-label-mismatch.png)

The card reads **4/5 passed**, yet every row shows **Pass** in all three columns. The new case fails because its label, `Keyboard shortcuts`, is not equal to the generated title, **Keyboard shortcuts for beginners**. The table has no column for the label check.

When you finish, go to the terminal that runs `contextplay serve` and press Ctrl+C. The workspace stays in `contextplay-demo`. Run `contextplay serve` there again to pick up where you stopped.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `{"code":"CLI_ERROR","message":"Run contextplay init in an empty directory"}` | `init` ran in a directory that already has files | Run `init` in a new directory, before you create `.venv` |
| `contextplay serve` prints a `CLI_ERROR` whose message starts with `Address already in use` | Another server is using the port | Stop the other server, or run `contextplay serve --listen 127.0.0.1:8418` and use that port in the address |
| Red alert **Select an approved local instruction for the title binding** | The instruction box holds text that is not one of the three presets | Choose a preset, then run again |
| Red alert **This invocation does not contain the selected title binding** | The **Recorded invocation** menu is on an outline call | Choose an entry named by a topic, or the last entry in the list |
| **Run this prompt** ignores the invocation you selected | **Prompt input mode** is **Direct test input** | Choose **Test inputs** and set the mode to **Recorded invocation** |
| An evaluation reads one case short, such as **4/5 passed**, with every row showing **Pass** | A saved case has a label that is not equal to the generated title | Save cases with the exact expected title as the label, or with an empty label |
| Every **Publish** button is disabled | The evidence is from the development dataset, or it is **Stale**, or its revision is already in production | Run a new evaluation on **titles holdout · holdout**, then publish that row |
| **Roll back** is disabled | Production is at generation 1 | Publish once first |
| A result shows the amber label **Inputs or draft changed** | You changed the editor or the inputs after the run | Run again to get a result for the current settings |

More help is in [Troubleshooting](troubleshooting.md).

## What you learned

- The workbench shows one call in full: its messages, where each message came from, and the field you can edit.
- Every run starts with a plan that states the maximum model calls, the destination, the cost ceiling and the exact request changes. Nothing runs until you choose **Execute**.
- **Run this prompt** replays one call. **Run full workflow** runs every step, so it can show a downstream effect such as layout.
- **Compare with baseline** adds a second arm and names the first step where the arms differ.
- A draft is editable and a version is frozen. A version is identified by a revision, and the same content always gives the same revision.
- Evidence ties one revision to one dataset and one score. Only complete holdout evidence against the current generation can be published.
- Publishing and rolling back each add a generation. The history keeps every move.
- The Studio and the `contextplay` command work on the same workspace. Each step above names the matching command.

**Limit**: the model here is an offline stand-in that knows three instructions, and the grader is synthetic. Passing cases prove that the Studio works, not that a title is good. The workspace ships with one recording already approved for replay. In your own application, observation alone does not enable replay: replay needs approved inputs. This page covers the Studio in release 0.1.0 for a single local user. Terms used here are defined in the [Glossary](glossary.md).

## Next

- [Register, test and release your own workflow from the command line](platform-workflows.md)
- [All pages](README.md)

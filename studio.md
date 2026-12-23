# Tour Studio

**Do** · Beginner · 15 minutes · Rust 1.89 or later, Python 3.11 or later, a browser · offline after the install

A slide is titled **A practical introduction to keyboard shortcuts for beginners**. That is 60 characters. A line on the slide holds 36, so the title wraps. Would a shorter instruction fix it? Find out in Studio, ContextPlay's local web page, without writing code.

A small sample workflow makes the slide in three steps. **Outline** reads a brief and names the topic. **Title** writes the title. **Layout** checks whether the title fits on one line. The model is scripted, so you need no key and nothing leaves your machine.

## 1. Start Studio

Every workspace contains the sample. If you have a workspace from [the museum workflows](studio-museum.md), run `contextplay serve` in it. Otherwise make one. You need Linux or macOS, a C toolchain, [Rust](https://www.rust-lang.org/tools/install) 1.89 or later with Cargo, and Python 3.11 or later. [Install the command](cli-workspace.md#1-install-the-command) helps if one of them is missing.

```sh
cargo install --locked contextplay --version 0.1.0
mkdir studio-tour
cd studio-tour
contextplay init
python3 -m venv .venv
.venv/bin/python -m pip install 'contextplay[worker]==0.1.0'
contextplay serve
```

`serve` prints an address and keeps running:

```text
ContextPlay at http://127.0.0.1:8417
```

Open `http://127.0.0.1:8417/slides.html`. This page is **Slides Studio**. The address without `slides.html` opens the **Playground**, the place for the museum workflows and for your own.

## 2. Look around

![Slides Studio as it opens: a menu on the left, then the cards Workflow map, Title instruction, Slide preview, and Inputs and context](screenshots/studio-tour-02-workbench-layout.png)

| Card | What it is for |
| --- | --- |
| **Workflow map** | The steps, in order |
| **Title instruction** | Your edit, and the buttons that run it |
| **Slide preview** | The title and its length: **60 characters**, **Wraps** |
| **Inputs & context** | The messages the model received in one saved call |

## 3. Pick a call

In **Workflow map**, choose each step and read the line below the steps. For **Outline** it shows the topic that went on to the title step. Then choose **Title**. The dot marks the call you can edit.

![The Workflow map with Title selected and the line Selected binding slides.title below it](screenshots/studio-tour-06-map-title.png)

Scroll down to **Inputs & context**. These are the three messages that **Title** received:

![The three messages of the title call: the instruction, the audience and the topic](screenshots/studio-tour-14-captured-messages.png)

The first message is the instruction. The audience comes from the workflow input, and the topic comes from **Outline**. Together they are the context of this call.

## 4. Change the instruction

The saved call used `Write a descriptive title.` In the **Title instruction** card, the box already suggests another one. Open **Presets**, try all three, then choose **Short title**:

![The Title instruction card with Write a short title in the box, next to the slide preview, where the recorded title still wraps](screenshots/studio-tour-12-preset-short.png)

The scripted model knows the three presets and nothing else, so keep to them here.

Now turn on **Compare with baseline**. Studio will run two versions: the old instruction, called the baseline, and yours, called the candidate.

## 5. Review the plan

Choose **Run this prompt**. Nothing runs yet: Studio shows a plan first. Open **Request and field changes**.

![The Review execution plan dialog: 2 model calls at most, destination offline, and one change from the old to the new instruction](screenshots/studio-tour-25-compare-plan.png)

**Check** two things. **Maximum model calls** says 2, one for each version. The list of changes has one entry: your instruction. Then choose **Execute**.

## 6. Compare the two titles

Scroll down to the **Experiment result** card:

![The Experiment result card with the long baseline title on the left and the short candidate title on the right](screenshots/studio-tour-26-compare-result.png)

| Arm | Scope | Title | Length |
| --- | --- | --- | ---: |
| **Baseline replay** | Prompt | A practical introduction to keyboard shortcuts for beginners | 60 |
| **Candidate** | Prompt | Keyboard shortcuts for beginners | 32 |

Both versions read the same saved messages. You changed the instruction and nothing else, so the instruction is why the titles differ.

This run repeated one call. The layout step did not run, so **Layout outcome** says **Not measured**.

## 7. Run the whole workflow

Does the short title fit on the slide? Choose **Run full workflow**. The plan now allows 4 calls: **Outline** and **Title**, once for each version. Choose **Execute** and scroll down to **Experiment result** again.

![The full workflow result: the slide shows the short title on one line, the baseline wraps](screenshots/studio-tour-29-workflow-result.png)

| Arm | Scope | Model calls | Layout |
| --- | --- | ---: | --- |
| **Baseline replay** | Workflow | 2 | **wrap** |
| **Candidate** | Workflow | 2 | **single line** |

It fits. The single call in step 6 could not tell you that, because layout is a later step.

**Limit.** The titles are scripted. The run shows that your edit reached the title call and what it changed further on. It does not show that a real model would write a good title.

## 8. Save a version

So far your edit lives in this browser tab only. Choose **Versions** in the menu on the left, then **Create version from draft**. Studio answers that candidate revision `15e40f5a` is ready for evaluation. Choose **Cancel** to close the message. The version stays in the list.

![The Versions page: production is still on 93fda5c6, and the new version 15e40f5a is in the list](screenshots/studio-tour-63-version-created.png)

A version is a copy that never changes. Its ID comes from its content, so you see `15e40f5a` too.

Production still points at the old instruction, `93fda5c6`. Saving a version releases nothing.

To stop Studio, press `Ctrl+C` in its terminal. The workspace keeps your version.

## If it does not match

- **Select an approved local instruction for the title binding**: the box holds text that is not a preset. Choose **Short title** again.
- **Inputs or draft changed**: you changed a setting after the run. Run again for a result that fits it.
- **`command not found: contextplay`**, or **`No matching distribution found`**: [Create a workspace](cli-workspace.md#if-it-does-not-match) has the fix.
- **`Run contextplay init in an empty directory`**: the folder has files in it. Start in a new one.
- **`Address already in use`**: another program uses port 8417. Start with `contextplay serve --listen 127.0.0.1:8418`.

## Next

- [Open the museum workflows in Studio](studio-museum.md) runs five example apps in the Playground.
- [Slides Studio reference](studio-reference.md) lists every control and message, with test cases, evaluations and releases.
- [Register your own workflow](platform-workflows.md) brings your steps and instructions into the Playground.

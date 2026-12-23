# Create a workspace and replay from the command line

**Do** · Beginner · 15 minutes · Rust with Cargo, Python 3.11 or later · offline after the install

A slide app writes the title "A practical introduction to keyboard shortcuts for beginners". That is 60 characters. One line of the slide holds 36, so the title wraps. The app asks a model for the title with the instruction `Write a descriptive title.` Would `Write a short title.` give you a title that fits?

Find out from your terminal. The `contextplay` command runs the old and the new instruction on the same saved input, then on the whole app.

This guide uses the demo workspace that comes with the command. A scripted stand-in plays the model, so nothing here calls Claude or OpenAI and you need no key. `replay` works on this demo app only. To compare prompts in your own app with a real model, follow [Use ContextPlay in your own app](your-own-app.md).

## 1. Install the command

You need Linux or macOS, a C toolchain, [Rust](https://www.rust-lang.org/tools/install) 1.89 or later with Cargo, and Python 3.11 or later. Check it with `python3 --version`: the one that comes with Apple's tools can be 3.9, which is too old. On macOS the C toolchain comes with Apple's command line tools, on Ubuntu with the package `build-essential`.

```sh
cargo install --locked contextplay --version 0.1.0
contextplay --version
```

```text
contextplay 0.1.0
```

Cargo compiles the command on your machine, which can take a few minutes.

## 2. Create a workspace

A workspace is one folder that holds an app's settings, its workflow and its history. `init` writes the demo app into an empty folder:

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

- The first line clears settings that would point the command at another workspace or a remote service.
- The last two lines install the worker, the Python program that runs the app's steps. Create `.venv` after `init`, because `init` only accepts an empty folder. If pip adds a notice about a newer version, ignore it.

The demo app makes a slide title in three steps:

| Step | What it does |
| --- | --- |
| `outline` | A model call. Reads the brief and returns the topic |
| `title` | A model call. Writes a title from the topic and the audience |
| `layout` | A plain function. Counts the characters and returns `single line` or `wrap` |

## 3. Look at the saved call

The workspace starts with one saved model call: the `title` step of an earlier run.

```sh
contextplay calls | grep -E '"(content|response)":'
```

```text
          "content": "Write a descriptive title.",
          "content": "Audience: beginners",
          "content": "Keyboard shortcuts",
    "response": "A practical introduction to keyboard shortcuts for beginners",
```

The commands print JSON. `grep` keeps the lines you need here. Leave it out to see the whole record.

The three `content` lines are what the model received. The first one is the instruction, the text you want to change. `response` is what the model answered.

## 4. Read the plan

Ask what a replay would do before you run it. `--dry-run` calls no model.

```sh
contextplay replay --compare --dry-run | grep -E '"(after|before|inferences|scope)":'
```

```text
      "after": "Write a short title.",
      "before": "Write a descriptive title.",
  "inferences": 2,
  "scope": "prompt",
```

`before` and `after` are your edit. You did not name one, so ContextPlay took `draft_prompt` from `config.yaml`. `inferences` counts the model calls: one with the old instruction and one with the new.

## 5. Replay the saved call with both instructions

```sh
contextplay replay --compare | grep '"result":'
```

```text
    "result": "A practical introduction to keyboard shortcuts for beginners",
    "result": "Keyboard shortcuts for beginners",
```

The first line is the baseline, the current instruction. The second line is the candidate, your edit. Both used the same saved topic and audience, so only the instruction can explain the difference.

This is prompt scope: the `title` step ran alone. The new title is shorter, but you have not seen what the `layout` step makes of it.

## 6. Run the whole app with both instructions

```sh
contextplay replay --mode workflow --compare | grep -E '"(characters|layout|title)":'
```

```text
      "characters": 60,
      "layout": "wrap",
      "title": "A practical introduction to keyboard shortcuts for beginners"
      "characters": 32,
      "layout": "single line",
      "title": "Keyboard shortcuts for beginners"
```

This is workflow scope: all three steps ran, once with each instruction. The first three lines are the baseline and the last three are the candidate.

**Check** the two `layout` lines. The old title wraps. The new one fits on a single line.

## 7. Try your own edit

`--prompt` names another instruction:

```sh
contextplay replay --prompt 'Write a question.' | grep '"result":'
```

```text
    "result": "How do you use keyboard shortcuts for beginners?",
```

The stand-in knows three instructions: `Write a descriptive title.`, `Write a short title.` and `Write a question.` It refuses any other text.

`--entry` gives the whole app another brief:

```sh
cat > entry.yaml <<'EOF'
brief: "Page layout: Margins and grids."
audience: designers
EOF
contextplay replay --mode workflow --entry entry.yaml --compare | grep '"title":'
```

```text
      "title": "A practical introduction to page layout for designers"
      "title": "Page layout for designers"
```

## What happened

| Step | Scope | What ran | Model calls |
| ---: | --- | --- | ---: |
| 4 | Prompt | Nothing, you only read the plan | 0 |
| 5 | Prompt | `title`, once per instruction | 2 |
| 6 | Workflow | All three steps, once per instruction | 4 |

`layout` is plain code, so it does not count as a model call. The app still uses its old instruction: a replay only adds a record to the workspace.

**Limit.** The stand-in builds each title from a fixed pattern. This guide shows how the commands work, not what a real model would write.

## See the same edit in Studio

Studio shows this workspace in your browser. Start it and leave it running:

```sh
contextplay serve
```

```text
ContextPlay at http://127.0.0.1:8417
```

Open `http://127.0.0.1:8417/slides.html`. Turn on **Compare with baseline**, choose **Run full workflow**, then choose **Execute**.

![ContextPlay Studio after a full workflow run: the baseline title wraps and the candidate title fits on a single line](screenshots/studio-tour-29-workflow-result.png)

These are the titles and layouts from step 6. Press `Ctrl+C` in the terminal to stop Studio.

## If it does not match

- **`command not found: contextplay`**: Cargo puts the command in `$HOME/.cargo/bin`. Add that folder to your `PATH`.
- **`Run contextplay init in an empty directory`**: the folder already has files in it, for example a `.venv`. Make a new folder and run `init` there first.
- **`No matching distribution found for contextplay[worker]==0.1.0`**: this `python3` is older than 3.11. Install a newer [Python](https://www.python.org/downloads/), delete `.venv` and run the last two lines of step 2 with it, for example `python3.13 -m venv .venv`.
- **`Create .venv and install contextplay[worker]==0.1.0 in it before running this workspace`**: the worker is missing. Run the last two lines of step 2 again, inside `contextplay-demo`.
- **`CONFIG_ERROR: No such file or directory`**: you are in another folder. Go back to `contextplay-demo`.

[Troubleshooting](troubleshooting.md) covers more messages.

## Next

- [Evaluate an edit from the command line](cli-evaluate.md) tests the new instruction on more inputs.
- [Workspace reference](cli-workspace-reference.md) explains every setting, field and replay mode.
- [Tour Studio](studio.md)

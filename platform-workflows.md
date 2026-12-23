# Register your own workflow

**Do** · Intermediate · 20 minutes · Rust 1.89 or later, Python 3.11 or later, a browser · offline after the install

You want to change one sentence in your app's instruction. Will the answers still be right? Describe the app in one file and write down a few test questions. Studio, ContextPlay's local web page, runs the old and the new instruction on each question. Only an edit that passes the final check can be released.

The example is the museum help desk, an app with one step that answers questions about a show named Orbit. A script plays the model, because Studio cannot call Claude or OpenAI. You need no key.

## 1. Make a workspace

If you have the folder `museum-studio` from [Open the museum workflows in Studio](studio-museum.md), go there. Otherwise make it. You need Linux or macOS, a C toolchain, [Rust](https://www.rust-lang.org/tools/install) 1.89 or later with Cargo, and Python 3.11 or later. [Install the command](cli-workspace.md#1-install-the-command) helps if one of them is missing.

```sh
cargo install --locked contextplay --version 0.1.0
mkdir museum-studio
cd museum-studio
contextplay init
python3 -m venv .venv
.venv/bin/python -m pip install 'contextplay[worker]==0.1.0'
```

## 2. Describe the app in a file

Save this as `help-desk.yaml`. A file like this is called a manifest. It lists the steps of an app and what each model call receives. Your own code stays as it is.

```yaml
format: 1
id: help-desk
output_agent: reply
entry_schema:
  type: object
  required: [question]
  properties:
    question: {enum: ["When does Orbit open?", "Where is Orbit?"]}
models:
  scripted: {provider: offline, name: scripted-model}

agents:
  - id: reply
    calls:
      # The call you edit. It looks its answer up in the script at the end of this file.
      - id: write
        context:
          system_prompt: &instruction >-
            You run a museum help desk. Orbit opens at 10:30 in Hall B. Reply in one sentence.
          user_prompt: "{{ entry.question }}"
          model: {id: scripted, max_output_tokens: 512}
          tools:
            - name: scripted_answer
              description: Return the answer written for this instruction.
              parameters: {type: object, properties: {instruction: {type: string}}}
        offline_output: Press Run workflow to see the answer.
        offline_tools:
          - name: scripted_answer
            arguments: {instruction: "{{ context.system_prompt }}"}
      # Passes that answer on as the final output.
      - id: send
        context:
          user_prompt: "{{ internal.write.tools.scripted_answer.result }}"
          model: {id: scripted, max_output_tokens: 512}
        offline_output: "{{ context.user_prompt }}"

# The script: one answer for the instruction above, one for the edited instruction.
tool_bindings: {scripted_answer: fixture}
fixtures:
  - agent: reply
    call: write
    name: scripted_answer
    schema_digest: &script 75a5e4a28847ac8454e5095a6432fb3ee2525292ce6dcd6654b014f9d23ed4fa
    version: v1
    arguments: {instruction: *instruction}
    result: Orbit opens at 10:30 in Hall B.
  - agent: reply
    call: write
    name: scripted_answer
    schema_digest: *script
    version: v1
    arguments:
      instruction: >-
        You run a museum help desk. Orbit opens at 10:30 in Hall B. Reply in one sentence.
        Start with 'Today:'.
    result: "Today: Orbit opens at 10:30 in Hall B."
```

For your own app, change these parts:

| Part | What to write |
| --- | --- |
| `id` | A name. A workspace accepts each name once |
| `entry_schema` | What goes into the app. The sample allows two questions. For any question, write `question: {type: string}` |
| `agents` | The steps. A step with `depends_on: [other]` waits for the step `other` |
| `calls` | The model calls of a step. `context` holds what a call receives: instruction, message, model, tools |
| `{{ ... }}` | A blank that is filled in during the run. `{{ entry.question }}` is the question |
| `max_output_tokens` | The room for an instruction or an answer. `512` is enough for about 390 characters. For more, write `4096` in both places. That is enough for about 3,900 |
| `fixtures`, `offline_output` | The script: the answers of the model. In the sample, every question gets the same answer. [Scripted answers](platform-workflows-reference.md#scripted-answers) shows how to give each question its own |

[Workflow reference](platform-workflows-reference.md) explains the fields.

## 3. Write the test questions

One right answer can be luck, so test on more than one question. Keep two sets apart. You choose your edit with the first set. The second set is the final check, on questions that played no part in the choice.

Save the first set as `questions.yaml`:

```yaml
name: questions-to-try
split: development
cases:
  - id: time
    input: {question: "When does Orbit open?"}
    checks:
      - {path: "", contains: "Today:"}
```

Save the second set as `final-check.yaml`:

```yaml
name: final-check
split: holdout
cases:
  - id: place
    input: {question: "Where is Orbit?"}
    checks:
      - {path: "", contains: "Today:"}
```

`split` says which set it is. The check passes when the answer contains `Today:`. The empty `path` stands for the whole answer.

## 4. Register the files and start Studio

```sh
contextplay platform import help-desk.yaml --name 'My help desk'
contextplay platform dataset help-desk questions.yaml
contextplay platform dataset help-desk final-check.yaml
contextplay serve
```

The first three commands print what they stored. `serve` prints an address and keeps running:

```text
ContextPlay at http://127.0.0.1:8417
```

Open the address. If Studio is still running from the museum page, `serve` stops with `Address already in use`. Reload the open page instead.

In the menu at the top right, choose **My help desk**.

## 5. Save your edit as a version

Look at the **Context editor** card. Its menu says **Write**, and the box holds the instruction from your file. Select all of it and paste this over it:

`You run a museum help desk. Orbit opens at 10:30 in Hall B. Reply in one sentence. Start with 'Today:'.`

**Check** that the cursor stands right after the last period. If it is below the text, you copied a line break too. Press `Backspace` until it is gone, because the script knows only the exact text.

Press **Save version** at the top right. In the dialog, keep the branch **main** and press **Save version** again.

A version is a saved copy that never changes. The branch **main** now points at yours. Nothing is released yet.

## 6. Test the old and the new instruction

Open **Experiments** in the menu on the left and press **New matrix**. Studio has already filled in the old version as the baseline, your first set of questions, and both instructions under **Values (JSON array)**. One choice is left: under **Independent holdout**, choose **final-check**.

![The Create experiment matrix dialog with final-check chosen under Independent holdout, and both instructions under Values](screenshots/studio-museum-matrix.png)

Scroll to the end of the dialog and press **Run matrix**.

![The Experiment results card: two variants, variant 1 is the winner with quality 1, and the release decision is Eligible](screenshots/studio-museum-results.png)

| What you see | What it means |
| --- | --- |
| **Variant 1**, quality 1 | The new instruction. Every check on the first set passed |
| **Variant 2**, quality 0 | The old instruction. Its answer did not contain `Today:` |
| **Winner** | The best variant. Studio then ran it on the final check |
| **Release decision**: **Eligible** | The winner passed the final check too |

The scope is workflow: Studio ran the whole app for each question.

**Limit.** One question per set and a scripted model show how the test works. They do not show that the edit is good. For your own app, write many more questions, and expect different answers from a real model. Studio also accepts a winner that failed a question of the first set. To refuse it, write `1` under **Hard cutoff** in the dialog.

## 7. Release the new version

1. Press **Review for release**. Keep **Staging** and **Approve**, then press **Record review**. Studio opens the **Releases** page.
2. On the **Staging** card, press **Stage**. In the dialog, press **Stage** again.

![The Releases page: Staging is at generation 1 with the new version, Production is at generation 0 with the old one](screenshots/studio-museum-release.png)

**Staging** now shows your version. **Production** still shows the old one. Each release adds 1 to the generation of its card.

## 8. Read the release from your app

Studio does not change your app. Your app, or the script that deploys it, asks which version is released. Try it in a second terminal, in the same folder:

```sh
printf '%s\n' '{"environment":"staging"}' > staging.json
contextplay platform submit help-desk resolve staging.json
```

The answer is JSON. `context` holds the new instruction under `reply` and `write`, the names from your manifest. `version` holds the ID that **Staging** shows, in full.

`context` holds only your edits. Ask for `production`, and it is `{}`, because nothing is released there: your app keeps its own instruction. A misspelled environment gets the same answer.

## If it does not match

- **`command not found: contextplay`**, or **`No matching distribution found`**: [Create a workspace](cli-workspace.md#if-it-does-not-match) has the fix.
- **`Workflow ID has already been registered`**: the workspace knows this `id`. Change the `id` in the file, and use the new one in every command.
- **`readJson is not defined`**: you pressed **Import dataset** in Studio. In release 0.1.0 that button fails for a workflow of your own. Use the commands in step 4.
- **Rejected** instead of **Eligible**: the pasted instruction differs from the script, often by one space or by a line break at the end. Under **Variant 1**, **Case and repeat results** then says `FIXTURE_MISS`. Repeat steps 5 and 6.
- **Review Required** instead of **Eligible**: **Independent holdout** was on **None**. Run the matrix again with **final-check**. With **Incomplete Holdout** below it, a question of the final check could not run. Compare it with `entry_schema` and `fixtures`.
- **`Staging requires current approval for this build`** in step 8: a review ends one hour after the test. Repeat steps 6 and 7.

## Next

- [Workflow reference](platform-workflows-reference.md) lists the fields, commands and messages, and shows how to run this test in CI.
- [Run a shared team service](team-service.md) gives reviews and releases to more than one person.
- [Tour Studio](studio.md)

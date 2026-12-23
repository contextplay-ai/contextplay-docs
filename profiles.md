# Write a replay profile

**Do** · Intermediate · 20 minutes · Python 3.12 or later, Git, Rust 1.89 or later · set-up needs network, replays are offline

You wrote a small two-step script and read every line of it. Now a colleague wants to try other instructions on it. You are fine with that, as long as nothing else runs. How do you tell the launcher what you approve?

You write a profile: a short YAML file beside the script. It names the script, the one instruction that may change, the inputs you allow and the most model calls a command may make. The launcher refuses everything else.

On this page you register a script of your own and replay it. Then you change the script and see the profile stop it.

The launcher can replay scripts of this shape only:

- One function makes the first call, one makes the last call, and one runs both in that order.
- The last call takes the text and an `instruction`. The default of `instruction` is the wording you use today.
- Each call returns one line of text. There are no tools and there is no network.

If your app looks different or calls a real model, [use ContextPlay in your own app](your-own-app.md) instead. That way works with any shape.

## 1. Set up

```sh
git clone https://github.com/contextplay-ai/contextplay-examples.git
cd contextplay-examples
python3 -m venv .venv
.venv/bin/python -m pip install contextplay==0.1.0
cargo install --locked contextplay-plan --version 0.1.0 --root "$HOME/.contextplay-plan"
export CONTEXTPLAY_PLANNER_EXECUTABLE="$HOME/.contextplay-plan/bin/contextplay-plan"
```

If you did [Replay a reviewed app with the launcher](replay-launcher.md), keep its folder and terminal and go to step 2. That page explains these lines.

## 2. Write a script with two steps

Make a folder for your own files:

```sh
mkdir my-app
```

Create a file in it named `notice.py`:

```python
def extract(entry):
    """Stands in for the first model call: find the time."""
    return entry.split(" at ")[1].split(" in ")[0]


def write(text, instruction="Doors open at"):
    """Stands in for the second model call: write the notice."""
    return f"{instruction} {text}."


def run(entry="Orbit opens at 10:30 in Hall B."):
    return write(extract(entry))


if __name__ == "__main__":
    print(run())
```

```sh
.venv/bin/python my-app/notice.py
```

```text
Doors open at 10:30.
```

## 3. Write the profile

Create `my-app/replay.yaml`:

```yaml
format: two-call-v1
framework: python
script: notice.py
sha256: added-in-step-4
packages: {}
binding: notice/writer
root: run
first: extract
writer: write
policy: offline-no-tools
base: Doors open at
draft: Please arrive at
entry: Orbit opens at 10:30 in Hall B.
text: "10:30"
input_pattern: '[A-Z][a-z]+ opens at [0-9]{2}:[0-9]{2} in Hall [A-Z]\.'
text_pattern: "[0-9]{2}:[0-9]{2}"
ttl_seconds: 3600
timeout_seconds: 45
max_inferences: 4
```

Each group of lines is one thing you approve:

| Lines | What you say with them |
| --- | --- |
| `script`, `sha256` | This file, exactly as I read it. Step 4 fills in the digest |
| `packages` | These package versions. This script needs none |
| `root`, `first`, `writer` | The function that runs both calls, the first call and the last call |
| `binding` | My name for the call that may be edited |
| `base`, `draft` | Today's instruction, and the edit to try |
| `entry`, `text` | The input of the whole script, and the input of the last call alone |
| `input_pattern`, `text_pattern` | What any other input must look like, as regular expressions |
| `max_inferences` | The most model calls for one command. A comparison of the whole script needs 4 |

The other lines can stay as they are. [Replay profile reference](profiles-reference.md) explains all 19.

Keep the quotes around `"10:30"`. Without them YAML reads this time as a number, and the launcher refuses the profile.

## 4. Pin the script

A digest is a fingerprint of a file. This writes the digest of your script into the profile:

```sh
DIGEST=$(shasum -a 256 my-app/notice.py | cut -c 1-64)
sed -i.bak "s/^sha256: .*/sha256: $DIGEST/" my-app/replay.yaml
```

Do this only when you have read the script. From now on the profile fits this file and no other. If your system has no `shasum`, write `sha256sum` in place of `shasum -a 256`.

## 5. Replay your script

Replay the last call alone, then the whole script:

```sh
.venv/bin/python scripts/replay.py python prompt --profile my-app/replay.yaml --compare \
  | grep -E '"(scope|budget|result)"'
.venv/bin/python scripts/replay.py python workflow --profile my-app/replay.yaml --compare \
  | grep -E '"(scope|budget|result)"'
```

```text
  "scope": "prompt",
  "budget": 2,
      "result": "Doors open at 10:30.",
      "result": "Please arrive at 10:30.",
  "scope": "workflow",
  "budget": 4,
      "result": "Doors open at 10:30.",
      "result": "Please arrive at 10:30.",
```

`--profile` points the launcher at your file. In each scope the first result is the baseline and the second is the candidate. **Check** that both scopes show the same two results. If they differ, the `text` line is not what your first step returns.

Your colleague can now try other wording with `--edit "See you at"`. Your script does not change.

## 6. Change the script and see it refused

Add a comment to the script and replay it again:

```sh
echo "# Ask the doors team first." >> my-app/notice.py
.venv/bin/python scripts/replay.py python prompt --profile my-app/replay.yaml
```

```text
Experiment refused. Check the pinned script, dependencies, planner, inputs and budget.
```

The launcher prints this line for every refusal. To see the reason, create `my-app/why.py`. It runs the launcher and adds one line:

```python
import sys

sys.path.insert(0, "scripts")
import replay

try:
    replay.main()
except SystemExit as refusal:
    print("Reason:", refusal.__context__)
```

Run it in place of `scripts/replay.py`:

```sh
.venv/bin/python my-app/why.py python prompt --profile my-app/replay.yaml
```

```text
Experiment refused. Check the pinned script, dependencies, planner, inputs and budget.
Reason: WRONG_BUILD
```

`WRONG_BUILD` means the script no longer fits its digest. Even a comment counts, because nobody has approved the new file yet. Read the change. If you agree with it, pin the script again:

```sh
DIGEST=$(shasum -a 256 my-app/notice.py | cut -c 1-64)
sed -i.bak "s/^sha256: .*/sha256: $DIGEST/" my-app/replay.yaml
.venv/bin/python scripts/replay.py python prompt --profile my-app/replay.yaml | grep '"result"'
```

```text
      "result": "Please arrive at 10:30.",
```

**Limit.** A profile says that somebody approved one exact file. It does not say that they read it well, and the script can still read and change your files.

## If it does not match

Run the same command with `my-app/why.py` and look at the reason:

- **`WRONG_BUILD`**: the script changed. Do step 4 again.
- **`Input should be a valid string`**: a value needs quotes, such as `"10:30"`.
- **`Invalid fixture text`**: `entry` or `text` does not fit its pattern.
- **`local replay planner could not provide a decision`**: run the `export` line from step 1 again.
- **`Offline arm refused or incomplete`**: the script opens a network connection, or it does not do what the profile says. Compare the three function names, and `base` with the default of `instruction`.

[Replay profile reference](profiles-reference.md) has the other reasons.

## Next

- [Replay profile reference](profiles-reference.md) lists every field, option and refusal.
- [Replay a reviewed app with the launcher](replay-launcher.md) has a reviewed app for each framework.
- [Use ContextPlay in your own app](your-own-app.md)

# Record which calls ran

**Do** · Beginner · 15 minutes · Python 3.12 or later, an Anthropic key · needs network

Your help desk app answers a visitor. Which calls does it make for that one question, in what order, and how does each one end? You want to know this without storing what visitors write.

ContextPlay calls this an observation: one small event per call, with the kind of call, its name, how it ended and how long it took. The event never holds the text.

You record two calls from inside your own file. Then you watch the same file from the outside, for the day you cannot edit a script. Each run of the file makes one short model call, billed to your own key.

## 1. Set up

If you did another guide or a plain Python example, keep its folder and terminal and go to step 2. After a framework example, open a new terminal first.

```sh
mkdir museum
cd museum
python3 -m venv .venv
.venv/bin/python -m pip install contextplay==0.1.0 anthropic==2.25.0
export ANTHROPIC_API_KEY="paste-your-key-here"
```

[Choose a model and set up your key](example-real-models.md) covers other models, cost and data retention.

## 2. Write the app

Create a file named `help_desk.py`. Every Python block on this page goes into it, in order.

```python
import json
import os

import anthropic

from contextplay import Delivery
from contextplay.integrations import Observer

client = anthropic.Anthropic()
MODEL = os.environ.get("MODEL", "claude-opus-5-6")
INSTRUCTION = "You run a museum help desk. Answer from the fact. Reply in one sentence."
TIMES = {"orbit": "Orbit opens at 10:30 in Hall B."}


def get_opening_time(exhibit):
    return TIMES[exhibit]


def write_answer(question, fact):
    reply = client.messages.create(
        model=MODEL,
        max_tokens=16000,
        system=INSTRUCTION,
        messages=[{"role": "user", "content": f"Question: {question}\nFact: {fact}"}],
    )
    return "".join(block.text for block in reply.content if block.type == "text")
```

This is an ordinary app. One function looks up the time. The other asks Claude to write the answer.

## 3. Record both calls

```python
events = []
delivery = Delivery(events.extend)
observer = Observer(delivery)

with observer.run():
    with observer.observed("python", "tool", "get_opening_time"):
        fact = get_opening_time("orbit")
    with observer.observed("python", "model", "write_answer"):
        answer = write_answer("When does Orbit open?", fact)

delivery.close()
```

- `Observer` makes one event per call. `Delivery` hands the events to a function of yours in the background. Here that function is `events.extend`, which puts them in a list.
- `observer.run()` gives both calls the same run id.
- `observer.observed("python", "model", "write_answer")` records whatever runs inside its `with` block: the framework, the kind of call and a name you choose. It does not look inside the call, so an OpenAI call works the same way.
- `delivery.close()` waits up to 3 seconds for the last events to arrive.

## 4. Print the events and save them

```python
print(answer)
for event in events:
    print(f"{event['kind']:6}{event['path'][-1]:18}{event['status']}")
with open("events.json", "w") as file:
    json.dump(events, file, indent=2)
```

Run the file:

```sh
.venv/bin/python help_desk.py
```

```text
Orbit opens at 10:30 in Hall B.
tool  get_opening_time  complete
model write_answer      complete
```

The answer comes from a scripted test model, so your wording will differ. **Check** that the `tool` line comes before the `model` line.

So the app made two calls for this question: first the lookup, then the model. The events do not tell you whether the answer is right. For that you still read the answer.

## 5. Read one event

Open `events.json`. It holds two events. This is the second one, for the model call:

```json
{
  "format": 1,
  "id": "<event id>",
  "run_id": "<run id>",
  "invocation_id": "<call id>",
  "attempt": 0,
  "framework": "python",
  "kind": "model",
  "boundary": "framework_hook",
  "fidelity": "metadata",
  "path": [
    "write_answer"
  ],
  "status": "complete",
  "duration_ms": 6
}
```

The ids are random and the duration changes, so yours will differ. Five fields are worth reading first:

| Field | What it tells you |
| --- | --- |
| `run_id` | Which run the call belongs to. Both events have the same one |
| `kind` | The sort of call, such as `model`, `tool` or `agent` |
| `path` | The name you gave. A call recorded inside another call shows both names |
| `status` | `complete`, `error` or `cancelled` |
| `duration_ms` | How long the call took, in milliseconds |

Now search the file for words from the question, the fact and the instruction:

```sh
grep -c -E "Orbit|10:30|museum" events.json
```

```text
0
```

`grep -c` counts the lines that match. There are none.

An event also leaves out what a tool received and returned, and the message of an error.

An observation cannot be replayed, because it does not hold what the model received. To run a call again with an edit, you need a saved input: see [Replay one call](replay-one-call.md).

**Limit.** The names are yours, so keep visitor data out of them. ContextPlay records only what you wrap: a call outside a `with` block leaves no event.

## 6. Watch a script from the outside

Some scripts you cannot edit. For those, the ContextPlay examples repository has a launcher: it runs a script once and counts the functions you name. Get the repository:

```sh
git clone https://github.com/contextplay-ai/contextplay-examples.git
```

Say which functions to count. Create a file named `rules.yaml`:

```yaml
python:
  script:
    get_opening_time: tool
    write_answer: model
```

Run your file through the launcher:

```sh
.venv/bin/python contextplay-examples/scripts/observe.py --config rules.yaml \
  python help_desk.py
```

```text
Orbit opens at 10:30 in Hall B.
tool  get_opening_time  complete
model write_answer      complete
ContextPlay python · complete · model=1, tool=1 · dropped=0 · run <run id>
```

The first three lines are your app's own output. The launcher adds the last one. It does not need the lines you wrote in step 3, and it did not change your file.

| Part of the summary line | Meaning |
| --- | --- |
| `python` | The framework you named in the command |
| `complete` | The script ended normally. The other values are `error` and `cancelled` |
| `model=1, tool=1` | How often a function of each kind started |
| `dropped=0` | Calls left out. The launcher counts the first 128 of a run |
| `run <run id>` | A new random id for every run |

To save the events, add `--out report.json` before `python`. They say `attempted` and have no duration, because the launcher sees a function start and not how it ends.

The same command works for a LangGraph, LangChain, Deep Agents, Google ADK or CrewAI script. Name its tool functions in `rules.yaml` and keep the word `python`. To count the model calls inside a framework too, see [Versions the launcher expects](observe-reference.md#versions-the-launcher-expects).

## If it does not match

- **`Could not resolve authentication method`**: the key is not set in this terminal. Run the `export` line again.
- **`no matching entries`** in the summary line, or a function is missing from it: check the spelling in `rules.yaml`. The launcher counts only functions that are written in the script file itself, not those in a file that the script imports.
- **`Use CPython 3.12 or later for script observation`**: step 6 needs a newer Python. Steps 1 to 5 also work on Python 3.11.

## Next

- [Observation reference](observe-reference.md) has every field, kind and launcher option.
- [Send observations to a service](send-observations.md)
- [Replay one call](replay-one-call.md)

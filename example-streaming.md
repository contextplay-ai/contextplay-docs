# Follow a streamed answer

**Do** · Intermediate · 10 minutes · Python 3.11 or later, an Anthropic key · needs network

Two visitors ask the museum help desk, "When does Orbit open?" Your app shows Claude's answer piece by piece as it arrives. The first visitor reads it all. The second closes the page after a word or two. Later you look at your log and see two calls that look alike. Which answer was read to its end?

ContextPlay can sit between the stream and your app and note how each stream ended. This is observation: it records that a call ran, never its text.

You write one file. Each run of it makes two short model calls, billed to your own key.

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

## 2. Create the recorder

Create a file named `example_streaming.py`. Every Python block on this page goes into it, in order.

```python
import os
import secrets

import anthropic

from contextplay import Delivery
from contextplay.streams import StreamIdentity, StreamObserver, StreamPolicy

events = []
delivery = Delivery(events.extend)
policy = StreamPolicy(sample_per_million=1_000_000, chunks_per_part=1)
observer = StreamObserver(delivery, policy, secrets.token_bytes(32))
```

- `events` collects what the recorder writes. Here it is a list in memory.
- `Delivery` moves events to that list in the background, so recording never holds up the answer.
- `StreamPolicy` says how much to record. `sample_per_million=1_000_000` follows every stream. `chunks_per_part=1` writes one event for each piece of text.
- `StreamObserver` is the recorder. The random key matters only when you follow some of the streams: it decides which ones.

## 3. Put the recorder around the stream

```python
client = anthropic.Anthropic()
MODEL = os.environ.get("MODEL", "claude-opus-5-6")
INSTRUCTION = "You run a museum help desk. Orbit opens at 10:30 in Hall B. Reply in one sentence."


def answer(visitor, question, leaves_early=False):
    call = StreamIdentity(run=visitor, invocation="answer")
    with client.messages.stream(
        model=MODEL,
        max_tokens=16000,
        system=INSTRUCTION,
        messages=[{"role": "user", "content": question}],
    ) as stream:
        for text in observer.stream(call, stream.text_stream):
            print(text, end="", flush=True)
            if leaves_early:
                break
    print()
```

This is ordinary streaming code with Anthropic's SDK. Two lines belong to ContextPlay:

- `StreamIdentity` names the stream: which run it belongs to, and which call in that run. In a real app, give every run a new name.
- `observer.stream(call, stream.text_stream)` stands where `stream.text_stream` would be. It hands your loop every piece unchanged and counts the pieces as they pass.

## 4. Answer both visitors

```python
answer("first-visitor", "When does Orbit open?")
answer("second-visitor", "When does Orbit open?", leaves_early=True)

delivery.close()
for visitor in ("first-visitor", "second-visitor"):
    kinds = [event["kind"] for event in events if event["run"] == visitor]
    print(f"{visitor:15} {' '.join(kinds)}")
```

`delivery.close()` waits up to 3 seconds for the last event to arrive. Run the file:

```sh
.venv/bin/python example_streaming.py
```

```text
Orbit opens at 10:30 in Hall B.
Orbit opens at 10:30 in Hall B.
first-visitor   request part complete
second-visitor  request part cancelled
```

These lines come from a scripted test model that sends the whole sentence as one piece. Claude sends several, so your second answer stops part way and your first visitor has more `part` events. **Check** that the first visitor's line ends with `complete` and the second one's with `cancelled`.

## What the events say

Every stream starts with `request`. One `part` follows for each piece your app received. The last event says how the stream ended:

| Last event | What happened |
| --- | --- |
| `complete` | Your app read the stream to its end. |
| `cancelled` | Your app stopped reading first. |
| `failed` | Claude or the network raised an error part way. Your app still gets that error. |

If a stream has none of these three, the program stopped first or the event was lost. Treat that answer as unfinished.

An event also holds the run, the call, the attempt and its position in the stream. It holds no text, so you cannot replay a call from it.

**Limit.** `complete` means that the stream ended without an error. It does not mean that the answer is right or whole. An answer cut off at `max_tokens` also ends with `complete`. To see that, read `stream.get_final_message().stop_reason` after the loop.

## Use it in your app

- **Long answers:** raise `chunks_per_part`, for example to 16. One `part` then stands for up to 16 pieces.
- **Async code:** use `anthropic.AsyncAnthropic()` and `async for text in observer.astream(call, stream.text_stream)`.
- **Node.js:** the `contextplay` package has the same `StreamObserver`. [SDK setup](traces.md#sdk-setup) shows it.
- **A provider that calls your function for each piece:** use `observer.push`, described in [Callback providers](traces.md#callback-providers).

## If it does not match

- **`Could not resolve authentication method`**: the key is not set in this terminal. Run the `export` line again.
- **`NameError`**: a Python block is missing or out of order.
- **`invalid stream identity`**: a run or call name has a space or another character that is not allowed. Use letters, digits, `.`, `_`, `/` and `-`.

## Next

- [Send observations to a service](send-observations.md) sets up a place where your team can read events.
- [Send observations reference](send-observations-reference.md#where-each-kind-of-event-goes) has the address for stream events.
- [Replay one call](replay-one-call.md) saves a call with its text, so you can change it and compare.

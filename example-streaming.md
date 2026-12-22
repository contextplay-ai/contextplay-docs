# Streaming capture: follow a model stream chunk by chunk

**Intermediate** · 30 minutes · Python 3.13 through uv, Node.js 20 or later, npm · offline

A museum assistant streams its answer in three chunks: the word `Orbit`, then two pieces of a proposed tool call that says which hall. Sometimes a stream like this stops early, skips a piece, or fails and is tried again. The answer on screen can look the same either way. How do you tell a stream that finished properly from one that did not, without reading what was in it?

Everything on this page runs on your machine with synthetic data and a scripted stand-in for the model provider. There is no server, account or model key. Installing the two packages uses the network. The examples themselves do not.

## What you will do

- Run `streaming/push.py` and read the four events a complete stream produces: **request**, **part**, **part**, **complete**.
- Read the Python adapter section by section and see the three calls a provider makes: `next`, `end` and `error`.
- Run all eight scenarios and see which end as **complete**, **incomplete**, **cancelled** or **failed**.
- Run the same scenarios with the Node.js SDK and get the same lines.
- Change `streaming/config.yaml` and predict how many events appear.

## Before you begin

### What streaming capture is for

Many model providers send an answer as a stream: a series of small pieces called chunks, delivered one at a time. A stream can go wrong in ways a single response cannot. It can end without its final chunk, skip a chunk, be cancelled by the app, or fail part way.

Streaming capture is observation for streams. Observation records metadata about calls. For a stream, ContextPlay sits between the provider and your app, passes each chunk to your app unchanged, and counts. It records whether the stream started, how many groups of chunks arrived, and how it ended. It never reads or stores chunk content.

This page uses the callback style, where the provider calls your code for each chunk. The examples call it a push stream.

| You get | You do not get |
| --- | --- |
| One event when the request starts | The text of any chunk |
| One event for each group of chunks | A copy of the request |
| One event when the stream ends as complete, failed or cancelled | Anything you could replay from |

Observation never enables replay by itself: replay needs approved inputs, and these events hold none.

### Where the example runs

The example keeps its events in a list in memory. It does not need a ContextPlay server, and this page does not start one.

### Set up Python

You are in the root of your `contextplay-examples` clone. The streaming example has no requirements file. It needs the `contextplay` package and nothing else, so the environment block is shorter than on the framework pages.

```sh
uv venv --python 3.13 .venv-streaming
uv pip install --python .venv-streaming/bin/python contextplay==0.1.0
.venv-streaming/bin/python -c "from contextplay.streams import StreamObserver; print(StreamObserver.__name__)"
```

```text
StreamObserver
```

![Terminal showing this command and its output](screenshots/term-b166a3007d17.png)

`uv` also prints the packages it installs. The last command is a **Check**: it prints the name of the class the example uses.

Node.js is set up in step 5.

## 1. Run a complete stream

Run the example with the argument `complete`. The provider sends three chunks, marks the third as final, and signals the end.

```sh
.venv-streaming/bin/python streaming/push.py complete
```

```text
{
  "statuses": [
    "complete"
  ],
  "chunks": 3,
  "closed": 1,
  "events": [
    {
      "protocol": "1.0",
      "id": "<event id>",
      "run": "museum",
      "invocation": "answer",
      "attempt": 1,
      "seq": 1,
      "parents": [],
      "kind": "request",
      "boundary": "client",
      "fidelity": "opaque",
      "policy": "66987a9c595e101e917d8adc1d07e137e8f8293b2b51ebfb32d63d98630a6380",
      "artifact": null
    },
    {
      "protocol": "1.0",
      "id": "<event id>",
      "run": "museum",
      "invocation": "answer",
      "attempt": 1,
      "seq": 2,
      "parents": [],
      "kind": "part",
      "boundary": "client",
      "fidelity": "opaque",
      "policy": "66987a9c595e101e917d8adc1d07e137e8f8293b2b51ebfb32d63d98630a6380",
      "artifact": null
    },
    {
      "protocol": "1.0",
      "id": "<event id>",
      "run": "museum",
      "invocation": "answer",
      "attempt": 1,
      "seq": 3,
      "parents": [],
      "kind": "part",
      "boundary": "client",
      "fidelity": "opaque",
      "policy": "66987a9c595e101e917d8adc1d07e137e8f8293b2b51ebfb32d63d98630a6380",
      "artifact": null
    },
    {
      "protocol": "1.0",
      "id": "<event id>",
      "run": "museum",
      "invocation": "answer",
      "attempt": 1,
      "seq": 4,
      "parents": [],
      "kind": "complete",
      "boundary": "client",
      "fidelity": "opaque",
      "policy": "66987a9c595e101e917d8adc1d07e137e8f8293b2b51ebfb32d63d98630a6380",
      "artifact": null
    }
  ]
}
```

![Terminal showing this command and its output](screenshots/term-e107ab5b26d6.png)

Each `<event id>` is a random UUID that changes on every run. Everything else is the same each time.

What this shows. The first three fields come from the example program.

| Field | Meaning |
| --- | --- |
| `statuses` | How each stream attempt ended, as the app saw it. One attempt, `complete` |
| `chunks` | How many chunks the app received. All three |
| `closed` | How many times the app's subscription to the provider was closed. Once. Cleanup ran |

The `events` list comes from ContextPlay. There are four events for three chunks.

| Field | Meaning |
| --- | --- |
| `protocol` | The stream event format, `1.0` |
| `id` | A random ID for this event |
| `run` | The run the stream belongs to. The example names it `museum` |
| `invocation` | The model call the stream belongs to. The example names it `answer` |
| `attempt` | Which try at this call. `1` is the first |
| `seq` | The position of this event in the attempt, starting at 1. This counts events, not chunks |
| `parents` | The parent labels passed in the stream's identity. The example passes none |
| `kind` | What happened: `request`, `part`, `complete`, `failed` or `cancelled` |
| `boundary` | `client`: recorded where the app meets the provider's client |
| `fidelity` | `opaque`: the event holds no content |
| `policy` | A SHA-256 fingerprint of the capture settings in `streaming/config.yaml`. You change it in step 7 |
| `artifact` | Always `null` in this example. No content is attached |

Read the four `kind` values in order.

1. `request`: the stream started.
2. `part`: the first two chunks arrived. The settings group chunks two at a time, and one `part` event stands for one full group.
3. `part`: the third chunk arrived. The stream ended with one chunk left over, so the remainder is reported as a last `part`.
4. `complete`: the provider marked a final chunk, the sequence had no gaps, and the provider signalled the end.

The program prints through Python's logging, which writes to standard error. That matters in step 3, where you pipe the output into another program.

## 2. Read the Python adapter

Open `streaming/push.py`. It is 102 lines. An adapter is the code that connects a provider's stream to ContextPlay. This step walks through the file in four parts.

### The imports and the scenario names

```python
from contextplay import Delivery
from contextplay.streams import PushHooks, StreamIdentity, StreamObserver, StreamPolicy

MODES = ("complete", "gap", "missing", "late", "early", "cancel", "failure", "retry")
```

- `Delivery` is a queue that hands batches of events to a function you choose.
- `StreamObserver` is the object that watches a stream. `StreamPolicy` holds its settings. `StreamIdentity` names one stream attempt. `PushHooks` is what the provider calls.
- `MODES` lists the eight scenarios. Each one makes the scripted provider behave in a different way.

### The scripted provider

This code is inside `run`. It plays the part of the model provider.

```python
    # The model emits one text chunk and two fragments of the same tool argument.
    chunks = [(0, "Orbit"), (1, '{"hall":'), (1, '"B"}')]
```

```python
        def subscribe(hooks: PushHooks[tuple[int, str]]) -> Callable[[], None]:
            """Return the provider unsubscribe handle immediately, before the first callback."""
            def send(index: int) -> None:
                nonlocal handle, stopped_by_demo
                if index == 1 and scenario == "failure":
                    hooks.error(failure)
                    return
                if index == 1 and scenario == "cancel":
                    stopped_by_demo = True
                    subscription.cancel()
                    return
                if index == len(chunks):
                    hooks.end()
                    return
                seq = index + 1 + int(scenario == "gap" and index > 0)
                final = index == (1 if scenario == "late" else 2) and scenario != "missing"
                if hooks.next(chunks[index], seq, final):
                    handle = loop.call_soon(send, index + 1)

            def unsubscribe() -> None:
                nonlocal closed
                handle.cancel()
                closed += 1

            handle = loop.call_soon(send, 0)
            return unsubscribe
```

- `chunks` is the synthetic stream. Each chunk is a pair: a part index and a piece of text. Index `0` is answer text. Index `1` is a tool call the model proposes, split across two chunks. Nothing runs that tool call.
- `subscribe(hooks)` is the function ContextPlay calls to start the stream. It must return a function that stops the stream, here `unsubscribe`. In a real adapter, this is where you register a listener with your provider.
- `hooks.next(chunk, seq, final)` hands one chunk to ContextPlay. `seq` is the chunk's position in the stream, starting at 1. `final` says whether the provider marked this chunk as the last. It returns `True` if the provider should continue and `False` if it should stop.
- `hooks.end()` says the provider has nothing more to send.
- `hooks.error(failure)` says the provider failed, and passes the original error.
- The `if` lines are the scenarios. `failure` reports an error before the second chunk. `cancel` cancels the app's task at the same point. `gap` adds one to every sequence number after the first, so sequence 2 is missing. `late` puts the final marker on chunk 2 and then sends chunk 3. `missing` never sets the final marker.
- `unsubscribe` cancels the next scheduled send and adds one to `closed`.

### The consumer and the call to ContextPlay

```python
        def consume(value: tuple[int, str]) -> bool:
            """The application receives the native object and owns the stop decision."""
            assert value is chunks[len(received)]
            received.append(value)
            return scenario != "early"

        try:
            identity = StreamIdentity(run_id, "answer", attempt)
            subscription = asyncio.create_task(observer.push(identity, subscribe, consume))
            status = await subscription
        except asyncio.CancelledError:
            if owner.cancelling() or not stopped_by_demo:
                raise
            status = "cancelled"
        except OSError as error:
            if error is not failure:
                raise
            status = "failed"
        statuses.append(status)
        delivered += len(received)
```

- `consume(value)` is your app's code. It receives each chunk. The `assert` checks that it is the very same object the provider sent: ContextPlay passes chunks through without copying or changing them. Returning `False` tells the provider to stop. The `early` scenario does that after the first chunk.
- `StreamIdentity(run_id, "answer", attempt)` names this stream attempt: the run, the model call and the attempt number.
- `observer.push(identity, subscribe, consume)` is the integration. It calls `subscribe`, passes each chunk to `consume`, records events, and returns `"complete"`, `"incomplete"` or `"cancelled"`.
- A provider failure is not returned. It is raised as the original error. The `except OSError` block checks that it is the same error object and records the status `failed`.
- A cancelled task raises `asyncio.CancelledError`, and the example records `cancelled`.

The loop around this code runs once for most scenarios. For `retry` it runs twice: first as `failure`, then as `complete`, with attempt numbers 1 and 2. The app decides to retry. ContextPlay does not retry anything.

### Setting up the observer

```python
async def demo(mode: str) -> dict[str, Any]:
    """Keep capture in memory and handle cancellation at the application boundary."""
    events: list[dict[str, Any]] = []
    delivery = Delivery(events.extend)
    policy = StreamPolicy.model_validate_json(Path(__file__).with_name("config.yaml").read_text())
    observer = StreamObserver(delivery, policy, secrets.token_bytes(32))
    try:
        report = await run(observer, mode, "museum")
    finally:
        if not await asyncio.to_thread(delivery.close):
            raise TimeoutError("The local queue did not drain")
    return {**report, "events": events}
```

- `Delivery(events.extend)` sends each batch of events to `events.extend`, which appends them to a list. Nothing leaves the process.
- `StreamPolicy.model_validate_json(...)` reads the settings from `config.yaml`, the file next to the program.
- `StreamObserver(delivery, policy, secrets.token_bytes(32))` creates the observer. The third argument is a sampling key of 32 random bytes. Step 7 explains sampling.
- `delivery.close` waits until every queued event has been delivered.
- The result is the report from `run` with the `events` list added. That is the JSON you saw in step 1.

## 3. See a stream that did not finish

The full JSON is long. Create a short script that prints one line for each run. It reads the JSON from standard input.

```sh
cat > stream_summary.py <<'EOF'
"""Print one line per streaming report read from standard input."""
import json
import sys

report = json.load(sys.stdin)
events = " ".join(f"{e['attempt']}.{e['seq']}:{e['kind']}" for e in report["events"])
print(f"statuses={','.join(report['statuses'])} chunks={report['chunks']} closed={report['closed']} events={events or 'none'}")
EOF
```

Each event becomes `attempt.seq:kind`, so `1.2:part` is the second event of attempt 1, a `part`.

Now run the `gap` scenario, where the provider skips sequence number 2. `2>&1` sends the program's output, which is on standard error, into the pipe.

```sh
.venv-streaming/bin/python streaming/push.py complete 2>&1 | .venv-streaming/bin/python stream_summary.py
.venv-streaming/bin/python streaming/push.py gap 2>&1 | .venv-streaming/bin/python stream_summary.py
```

```text
statuses=complete chunks=3 closed=1 events=1.1:request 1.2:part 1.3:part 1.4:complete
statuses=incomplete chunks=3 closed=1 events=1.1:request 1.2:part 1.3:part
```

![Terminal showing this command and its output](screenshots/term-c4cf3699b3c4.png)

What this shows. The first line is step 1 again in the short form. The second line is the gap.

- `chunks=3`: the app still received all three chunks. A gap in the sequence numbers does not stop delivery.
- `closed=1`: cleanup still ran once.
- `statuses=incomplete`: `observer.push` returned `incomplete`, because the sequence numbers were 1, 3 and 4.
- The events end at `1.3:part`. There is no fourth event. An incomplete stream has no terminal event.

That missing last event is the signal. Anything that reads these events later sees a request with parts and no `complete`, and knows the stream cannot be trusted as whole, even though the provider signalled the end.

## 4. Run all eight scenarios

```sh
for mode in complete gap missing late early cancel failure retry; do
  printf '%-9s' "$mode"
  .venv-streaming/bin/python streaming/push.py "$mode" 2>&1 | .venv-streaming/bin/python stream_summary.py
done
```

```text
complete statuses=complete chunks=3 closed=1 events=1.1:request 1.2:part 1.3:part 1.4:complete
gap      statuses=incomplete chunks=3 closed=1 events=1.1:request 1.2:part 1.3:part
missing  statuses=incomplete chunks=3 closed=1 events=1.1:request 1.2:part 1.3:part
late     statuses=incomplete chunks=3 closed=1 events=1.1:request 1.2:part 1.3:part
early    statuses=cancelled chunks=1 closed=1 events=1.1:request 1.2:part 1.3:cancelled
cancel   statuses=cancelled chunks=1 closed=1 events=1.1:request 1.2:part 1.3:cancelled
failure  statuses=failed chunks=1 closed=1 events=1.1:request 1.2:part 1.3:failed
retry    statuses=failed,complete chunks=4 closed=2 events=1.1:request 1.2:part 1.3:failed 2.1:request 2.2:part 2.3:part 2.4:complete
```

![Terminal showing this command and its output](screenshots/term-5a441d0e2086.png)

What this shows. Each line is one scenario.

| Scenario | What the provider or app does | Result | Last event |
| --- | --- | --- | --- |
| `complete` | Chunks 1, 2, 3, a final marker on 3, then the end | complete | `complete` |
| `gap` | The provider skips sequence 2 | incomplete | none |
| `missing` | The provider ends without a final marker | incomplete | none |
| `late` | Chunk 3 arrives after the final marker on chunk 2 | incomplete | none |
| `early` | The app's consumer returns `False` after the first chunk | cancelled | `cancelled` |
| `cancel` | The app cancels its task after the first chunk | cancelled | `cancelled` |
| `failure` | The provider reports an error after the first chunk | failed | `failed` |
| `retry` | The app starts a second attempt after the first fails | failed, then complete | `complete` |

Four things to notice.

- A stream is **complete** when three things are all true: the sequence numbers are contiguous, a final marker was seen and nothing came after it, and the provider signalled the end. `gap`, `missing` and `late` each break one of those.
- In `early`, `cancel` and `failure` the app received one chunk. The single `part` event is that one chunk, reported as a remainder when the stream stopped.
- `closed` is 1 in every single-attempt scenario. The unsubscribe function runs exactly once however the stream ends.
- In `retry`, the two attempts share the invocation `answer` and have attempt numbers 1 and 2. Each attempt starts again at `seq` 1. Four chunks reached the app: one from the failed attempt and three from the second.

The provider's error message in this example is the text `private provider detail`. It is not in any event. Events hold a kind, not a message.

## 5. Run the same scenarios in Node.js

The Node.js SDK has the same observer. Install the published package in the examples clone.

```sh
npm install contextplay@0.1.0
node -p "require('./node_modules/contextplay/package.json').version"
```

```text
0.1.0
```

![Terminal showing this command and its output](screenshots/term-ace36f8d320c.png)

The checked-in `streaming/push.mjs` imports the SDK from a path that exists only inside a checkout of the core repository, `../../sdk/typescript/dist/index.js`. From a clone of the examples repository that import fails. Make a copy that imports the installed package instead. The copy stays in `streaming/` because the program reads `config.yaml` from its own directory.

```sh
sed 's#../../sdk/typescript/dist/index.js#contextplay#' streaming/push.mjs > streaming/push-npm.mjs
grep -n '"contextplay"' streaming/push-npm.mjs
```

```text
6:import {Delivery, StreamObserver} from "contextplay";
```

![Terminal showing this command and its output](screenshots/term-f78c9d5f2270.png)

`sed` replaced one import path and nothing else. Now run the eight scenarios. Node.js prints to standard output, so there is no `2>&1`.

```sh
for mode in complete gap missing late early cancel failure retry; do
  printf '%-9s' "$mode"
  node streaming/push-npm.mjs "$mode" | .venv-streaming/bin/python stream_summary.py
done
```

```text
complete statuses=complete chunks=3 closed=1 events=1.1:request 1.2:part 1.3:part 1.4:complete
gap      statuses=incomplete chunks=3 closed=1 events=1.1:request 1.2:part 1.3:part
missing  statuses=incomplete chunks=3 closed=1 events=1.1:request 1.2:part 1.3:part
late     statuses=incomplete chunks=3 closed=1 events=1.1:request 1.2:part 1.3:part
early    statuses=cancelled chunks=1 closed=1 events=1.1:request 1.2:part 1.3:cancelled
cancel   statuses=cancelled chunks=1 closed=1 events=1.1:request 1.2:part 1.3:cancelled
failure  statuses=failed chunks=1 closed=1 events=1.1:request 1.2:part 1.3:failed
retry    statuses=failed,complete chunks=4 closed=2 events=1.1:request 1.2:part 1.3:failed 2.1:request 2.2:part 2.3:part 2.4:complete
```

![Terminal showing this command and its output](screenshots/term-03aca9309a66.png)

What this shows. The eight lines are identical to the Python lines in step 4. The two SDKs follow the same rules for the same stream.

## 6. Read the Node.js adapter

Open `streaming/push.mjs`. It is 60 lines and has the same parts as the Python file. These are the lines that touch ContextPlay.

```js
import {Delivery, StreamObserver} from "../../sdk/typescript/dist/index.js";
```

```js
    const identity = {run: runId, invocation: "answer", attempt: index + 1};
    try {
      report.statuses.push(await observer.push(identity, subscribe, consume, controller.signal));
    } catch (error) {
      if (error === failure) report.statuses.push("failed");
      else if (controller.signal.aborted && error === controller.signal.reason) report.statuses.push("cancelled");
      else throw error;
    }
```

```js
  const policy = JSON.parse(readFileSync(new URL("config.yaml", import.meta.url)));
  const events = [];
  const delivery = new Delivery(batch => events.push(...batch));
  const observer = new StreamObserver(delivery, policy, randomBytes(32));
  const report = await run(observer, mode, "museum").finally(() => delivery.close());
  console.log(JSON.stringify({...report, events}, null, 2));
```

| Python | Node.js | Same job |
| --- | --- | --- |
| `StreamIdentity(run_id, "answer", attempt)` | `{run: runId, invocation: "answer", attempt: index + 1}` | Name the stream attempt |
| `observer.push(identity, subscribe, consume)` | `observer.push(identity, subscribe, consume, controller.signal)` | Observe one stream |
| `asyncio` task cancellation | An `AbortController` signal as the fourth argument | Let the app cancel |
| `Delivery(events.extend)` | `new Delivery(batch => events.push(...batch))` | Keep events in memory |
| `StreamPolicy.model_validate_json(...)` | `JSON.parse(readFileSync(...))` | Read the settings |
| `secrets.token_bytes(32)` | `randomBytes(32)` | Make a sampling key |

`config.yaml` is written in JSON syntax, which is also valid YAML. That is why the Node.js program can read it with `JSON.parse`.

In both languages `subscribe` and `consume` must be ordinary synchronous functions. The Node.js SDK rejects asynchronous ones with `stream subscribe and consume must be synchronous functions`.

## 7. Change the capture settings

Look at the settings file.

```sh
cat streaming/config.yaml
```

```text
{
  "sample_per_million": 1000000,
  "chunks_per_part": 2
}
```

![Terminal showing this command and its output](screenshots/term-f0d2bb161b52.png)

| Setting | Meaning | Allowed values |
| --- | --- | --- |
| `chunks_per_part` | How many chunks one `part` event stands for | 1 to 4096 |
| `sample_per_million` | How many runs out of every million are captured. This is sampling: recording some runs and not others | 0 to 1,000,000 |

With `1000000`, every run is captured. Which runs are picked at a lower rate depends on the run ID and the sampling key. The example makes a new random key on every start, so at a rate between the two ends a run may be captured on one start and not on the next.

Set `chunks_per_part` to 1 and run `complete` in both SDKs. The prediction: three `part` events, one for each chunk.

```sh
printf '{\n  "sample_per_million": 1000000,\n  "chunks_per_part": 1\n}\n' > streaming/config.yaml
.venv-streaming/bin/python streaming/push.py complete 2>&1 | .venv-streaming/bin/python stream_summary.py
node streaming/push-npm.mjs complete | .venv-streaming/bin/python stream_summary.py
node streaming/push-npm.mjs complete | grep -m1 policy
```

```text
statuses=complete chunks=3 closed=1 events=1.1:request 1.2:part 1.3:part 1.4:part 1.5:complete
statuses=complete chunks=3 closed=1 events=1.1:request 1.2:part 1.3:part 1.4:part 1.5:complete
      "policy": "77089362ebec6a75f7704989e46220e6651520b271670a48c0f66fdccfdc48e5",
```

![Terminal showing this command and its output](screenshots/term-7aafdfb2eaee.png)

What this shows. There are three `part` events now, and five events in all. The `policy` value is different from the one in step 1, because it is a fingerprint of the settings. Events captured under different settings can be told apart.

Restore the checked-in file before you continue.

```sh
git checkout streaming/config.yaml
cat streaming/config.yaml
```

```text
Updated 1 path from the index
{
  "sample_per_million": 1000000,
  "chunks_per_part": 2
}
```

![Terminal showing this command and its output](screenshots/term-f9fee645c2a5.png)

The first line is `git` confirming that it restored the file.

## Try it yourself

### Group all chunks into one part

Set `chunks_per_part` to 16. Three chunks never fill a group of 16, so predict one `part` event: the remainder, reported at the end.

```sh
printf '{\n  "sample_per_million": 1000000,\n  "chunks_per_part": 16\n}\n' > streaming/config.yaml
.venv-streaming/bin/python streaming/push.py complete 2>&1 | .venv-streaming/bin/python stream_summary.py
node streaming/push-npm.mjs complete | .venv-streaming/bin/python stream_summary.py
```

```text
statuses=complete chunks=3 closed=1 events=1.1:request 1.2:part 1.3:complete
statuses=complete chunks=3 closed=1 events=1.1:request 1.2:part 1.3:complete
```

![Terminal showing this command and its output](screenshots/term-ffb0b5708afa.png)

A larger group size means fewer events for long streams.

### Capture nothing

Set `sample_per_million` to 0. Predict that the app behaves the same and no event is recorded.

```sh
printf '{\n  "sample_per_million": 0,\n  "chunks_per_part": 2\n}\n' > streaming/config.yaml
.venv-streaming/bin/python streaming/push.py complete 2>&1 | .venv-streaming/bin/python stream_summary.py
node streaming/push-npm.mjs complete | .venv-streaming/bin/python stream_summary.py
git checkout streaming/config.yaml
```

```text
statuses=complete chunks=3 closed=1 events=none
statuses=complete chunks=3 closed=1 events=none
Updated 1 path from the index
```

![Terminal showing this command and its output](screenshots/term-a0dc16450228.png)

The three chunks still arrived, the status is still `complete` and cleanup still ran. Capture is separate from delivery: turning capture off changes what is recorded, not what your app receives. The last command restores the settings file.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `Error [ERR_MODULE_NOT_FOUND]: Cannot find module` with a path ending in `sdk/typescript/dist/index.js`, imported from `streaming/push.mjs` | You ran the checked-in `push.mjs` from a clone of the examples repository. Its import path exists only inside a core checkout | Run the `sed` command in step 5 and use `streaming/push-npm.mjs` |
| `ModuleNotFoundError: No module named 'contextplay'` | You ran `push.py` with a Python that is not the `.venv-streaming` one | Start the command with `.venv-streaming/bin/python` |
| `push.py: error: argument mode: invalid choice` | The scenario name is misspelled | Use one of the eight names in step 4 |
| `Error: invalid stream policy or sampling key` from Node.js | A value in `config.yaml` is out of range, for example `chunks_per_part` set to 0 | Run `git checkout streaming/config.yaml` |
| `json.decoder.JSONDecodeError: Expecting value` from `stream_summary.py` | The command before the pipe printed an error instead of JSON, or `2>&1` is missing on a Python command | Run the command before the pipe by itself and read its message |

For other problems, see [troubleshooting](troubleshooting.md).

## What you learned

- Streaming capture is observation for streams. It passes each chunk to your app unchanged and records metadata.
- An adapter gives ContextPlay three signals from the provider: `next` for each chunk with its sequence number and final marker, `end`, and `error`.
- A captured stream is a `request` event, `part` events for groups of chunks, and one terminal event: `complete`, `failed` or `cancelled`.
- An incomplete stream has no terminal event. A gap, a missing final marker or a chunk after the final marker each make a stream incomplete.
- A retry is a new attempt of the same invocation. The app starts it.
- `chunks_per_part` sets how many chunks one `part` stands for. `sample_per_million` sets how many runs are captured. Neither changes what the app receives.
- The Python and Node.js SDKs produce the same events for the same stream.

**Limit.** The provider on this page is a scripted stand-in on one machine, with events kept in memory. The page does not prove anything about a hosted provider's stream, and it does not send events to a collector. Stream events hold no content, so they cannot be used for replay. For terms, see the [glossary](glossary.md). For streams observed from Go and Java, see [Go](example-go.md) and [Java](example-java.md). For observation and replay of ordinary calls in Node.js, see [Node.js](example-node.md).

## Next

- [Examples index](examples-index.md)
- [Use a real model with OpenAI or Claude](example-real-models.md)
- [All pages](README.md)

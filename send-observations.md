# Send observations to a service

**Intermediate** · 30 minutes · Python 3, the team service from the previous page · offline

A museum runs a small guide app. A visitor names a room and the app's model answers with a one-line welcome. So far the app could only print what it observed to its own terminal. The museum's team wants those observations in the shared service, where a colleague can see them. How does the app send them, what exactly arrives, and what happens to the visitor when the service is down?

This page uses the real collector from the released CLI (`contextplay collect`), running on loopback next to the team service. It is the same single-machine trial with synthetic data as [Run a shared team service on one machine](team-service.md). It is not production guidance.

## What you will do

- Start the collector and see **ContextPlay collector at http://127.0.0.1:8443**.
- Run a small Python app with an offline model and see **"delivered": 3**.
- Read the three observations on the service side as a different member: **3 calls**.
- Confirm that the room names and the answers did not arrive: a search prints **0**.
- Stop the collector and see the app keep answering while it reports **"export_failed": 3**.
- Switch delivery to mandatory and see the app refuse to answer: **blocked: mandatory capture collector rejected the event**.

## Before you begin

Finish steps 1 to 13 of [Run a shared team service on one machine](team-service.md) and skip its "Stop and clean up" section. This page needs, from that page:

- the `contextplay-demo` directory, with `team.env`, `team.yaml` and `.venv`;
- the throwaway PostgreSQL cluster running on port 8444;
- the team service running on port 8442, with its process id in `serve.pid`.

The `.venv` already holds the Python SDK, because `contextplay[worker]==0.1.0` includes it.

Work in `contextplay-demo`. Load the keys and confirm the service still knows the watcher.

```sh
. ./team.env
export CONTEXTPLAY_URL=http://127.0.0.1:8442
CONTEXTPLAY_TOKEN="$CONTEXTPLAY_WATCHER_TOKEN" contextplay workspace > workspace.json
.venv/bin/python -c 'import json; t = json.load(open("workspace.json"))["team"]; print(t["actor"], t["tenant"])'
```

```text
watcher sandbox
```

![Terminal showing this command and its output](screenshots/term-5909d30c4f20.png)

**If it does not match:** an `UNAUTHORIZED` answer or a connection error means the service or the database is not running. Go back to the previous page and start them again.

## 1. Give the app an identity and start the collector

An observation is a small record about one model call: which run it belonged to, which step made it, whether it finished. A collector is a second listener of the team service that accepts only these records. It has its own port, so the app that sends observations never talks to the port your team uses for everything else.

The app needs two things: a token of its own, and a member entry with the `collector` role. That role allows sending observations and nothing else.

First add one more token to `team.env`.

```sh
echo "export CONTEXTPLAY_APP_TOKEN='$(openssl rand -base64 32)'" >> team.env
. ./team.env
cut -d= -f1 team.env | tail -n 1
```

```text
export CONTEXTPLAY_APP_TOKEN
```

![Terminal showing this command and its output](screenshots/term-8c7ffb85f601.png)

Now rewrite the team file. Compared with the previous page it has two additions: a `collector` block, and a third member in the `sandbox` tenant named `museum-app`.

```sh
cat > team.yaml <<'EOF'
database_env: CONTEXTPLAY_DB_URL
signing_key_env: CONTEXTPLAY_SIGNING_KEY
objects: .contextplay/objects
manifest_seconds: 300
review_seconds: 3600
lease_seconds: 60
poll_ms: 500
collector:
  enabled: true
  split: true
tenants:
  - name: sandbox
    key_env: CONTEXTPLAY_SANDBOX_KEY
    members:
      - actor: author
        token_env: CONTEXTPLAY_AUTHOR_TOKEN
        roles: [viewer, payload, editor, replay]
      - actor: watcher
        token_env: CONTEXTPLAY_WATCHER_TOKEN
        roles: [viewer, payload]
      - actor: museum-app
        token_env: CONTEXTPLAY_APP_TOKEN
        roles: [collector]
  - name: partner
    key_env: CONTEXTPLAY_PARTNER_KEY
    members:
      - actor: peer
        token_env: CONTEXTPLAY_PEER_TOKEN
        roles: [viewer, payload]
EOF
```

This block prints nothing.

| Field | Meaning |
| --- | --- |
| `collector.enabled` | Turns on the collector's own limits for observation batches. This page keeps every limit at its default. |
| `collector.split` | Moves observation intake off the main port and onto the separate `contextplay collect` listener. `split` requires `enabled`. |
| `actor: museum-app` | The app's name in the service's records. |
| `roles: [collector]` | The app may send observations. Step 4 shows the service refusing it a read. |

The service reads the team file only at start. Stop the running service, then start both listeners. The two `contextplay` server commands refuse to start while `CONTEXTPLAY_URL` is set, so unset it first and set it again afterwards.

```sh
kill "$(cat serve.pid)"
sleep 1
unset CONTEXTPLAY_URL
contextplay serve --team team.yaml --listen 127.0.0.1:8442 > serve.log 2>&1 &
echo $! > serve.pid
contextplay collect --team team.yaml --listen 127.0.0.1:8443 > collect.log 2>&1 &
echo $! > collect.pid
sleep 3
cat serve.log collect.log
export CONTEXTPLAY_URL=http://127.0.0.1:8442
```

```text
ContextPlay Ed25519 verification key <verification key>
ContextPlay at http://127.0.0.1:8442
ContextPlay Ed25519 verification key <verification key>
ContextPlay collector at http://127.0.0.1:8443
```

![Terminal showing this command and its output](screenshots/term-8ca737df08a9.png)

What this shows:

- Two processes now share one team file and one database. The first is the service your team uses. The second is the collector.
- Both print the same verification key, because both read the same signing key.
- **ContextPlay collector at http://127.0.0.1:8443** is the address the app will send to.

The annotated example file in the ContextPlay source says the first start with `enabled: true` records the collector settings for each tenant, and that changing the limits later needs further steps. This page did not change them and does not cover that.

## 2. Write the app

The app has no real model. `OfflineModel` is a deterministic stand-in: it reads the last message and returns a fixed sentence. Everything else is what a real app would do.

Save this file as `museum_app.py` in `contextplay-demo`.

```python
"""A small museum guide that sends observations to a ContextPlay collector."""
import json
import os
import sys

from contextplay import CaptureUnavailable, Delivery, DeliveryPolicy, Invocation, Lab, http_sink, observation

ROOMS = ["Fossil hall", "Meteorite room", "Night tour"]


class OfflineModel:
    """A deterministic stand-in for a model client. It makes no network call."""

    def generate(self, **request):
        room = request["messages"][-1]["content"]
        return f"Welcome to the {room.lower()}"


run_id = sys.argv[1]
required = len(sys.argv) > 2 and sys.argv[2] == "required"

sink = http_sink(os.environ["CONTEXTPLAY_EVENTS_URL"], token=os.environ["CONTEXTPLAY_APP_TOKEN"])
policy = DeliveryPolicy(capacity=16, batch=4, required=required, acknowledgement_seconds=3.0)
delivery = Delivery(sink, policy=policy)
lab = Lab(delivery)
model = lab.wrap(OfflineModel())

with lab.run(run_id):
    for turn, room in enumerate(ROOMS, 1):
        with observation(Invocation(path="museum/guide/welcome", turn=turn)):
            try:
                answer = model.generate(
                    model="offline",
                    messages=[
                        {"role": "system", "content": "Greet the visitor in one line."},
                        {"role": "user", "content": room},
                    ],
                )
                print("answer:", answer)
            except CaptureUnavailable as error:
                print("blocked:", error)

print("queue drained:", delivery.close())
metrics = delivery.metrics()
print(json.dumps({key: metrics.get(key, 0) for key in ("admitted", "delivered", "export_failed", "acknowledgement_timeouts")}))
```

Read it from the middle outwards. The delivery path has four parts.

| Line | What it does |
| --- | --- |
| `http_sink(url, token=...)` | Builds a function that posts a batch of observations to one address, with the token in the request. A sink is where observations go. It accepts only `https` addresses, or `http` on loopback. |
| `DeliveryPolicy(...)` | The settings for the queue between your app and the sink. Step 3 explains each one. |
| `Delivery(sink, policy=policy)` | Starts a background thread with a bounded queue. Your app puts observations in the queue and moves on. The thread sends them in batches. |
| `Lab(delivery)` and `lab.wrap(OfflineModel())` | Wraps the model client. Each `generate` call still reaches the original client with the same arguments. The wrapper adds one observation per call. |

Three more lines name what is observed.

| Line | What it does |
| --- | --- |
| `with lab.run(run_id):` | Groups every call inside the block under one run id, taken from the command line. |
| `with observation(Invocation(path="museum/guide/welcome", turn=turn)):` | Labels the next call with a path (which step of the app made it) and a turn number. |
| `delivery.close()` | Stops accepting observations and waits up to three seconds for the queue to empty. It returns `True` when the queue emptied. |

The last two lines print four counters from `delivery.metrics()`. You read them in every step from here on.

## 3. Run the app with the collector up

Tell the app where the collector is. The address is the collector's port, then the project name `studio`, then the `events:batch` endpoint.

```sh
export CONTEXTPLAY_EVENTS_URL=http://127.0.0.1:8443/v1/projects/studio/events:batch
.venv/bin/python museum_app.py museum-1
```

```text
answer: Welcome to the fossil hall
answer: Welcome to the meteorite room
answer: Welcome to the night tour
queue drained: True
{"admitted": 3, "delivered": 3, "export_failed": 0, "acknowledgement_timeouts": 0}
```

![Terminal showing this command and its output](screenshots/term-c445bc4762ec.png)

What this shows:

- The three answers come from `OfflineModel`. Wrapping the client did not change them.
- **queue drained: True** means the background thread emptied the queue before the app exited. It does not say whether the collector accepted anything.
- `admitted` counts observations that entered the queue. `delivered` counts observations the sink sent without an error. Both are 3, so every observation was accepted by the collector.
- `export_failed` counts observations in a batch the sink could not send. `acknowledgement_timeouts` matters only for mandatory delivery, in step 6.

These are the delivery settings the app uses.

| Setting | Value here | Meaning |
| --- | --- | --- |
| `capacity` | 16 | The most observations the queue holds at once. When it is full, a new observation is dropped and counted, and the app keeps running. The default is 64. |
| `batch` | 4 | The most observations sent in one request. The default is 8. |
| `required` | `False` in this step | Whether a model call must wait for the collector. `False` means delivery is optional: the app never waits. |
| `acknowledgement_seconds` | 3.0 | With `required=True`, how long a call waits for the collector's answer. The default is 1.0. |

`DeliveryPolicy` has more settings that this page leaves at their defaults and does not exercise: size limits for one observation, one batch and the whole queue, and a small store for late errors. The sink itself gives each request two seconds, a value fixed in the SDK source.

## 4. Find the observations on the service

The app cannot read what it sent. A member with `viewer` and `payload` can. Ask as the watcher, with the ordinary `contextplay calls` command, filtered to the run.

```sh
CONTEXTPLAY_TOKEN="$CONTEXTPLAY_WATCHER_TOKEN" contextplay calls --run museum-1 > calls.json
.venv/bin/python -c 'import json; c = json.load(open("calls.json")); print(len(c), "calls"); [print(x["turn"], x["path"], x["step"], x["status"], x["fidelity"]) for x in sorted(c, key=lambda x: x["turn"])]'
```

```text
3 calls
1 museum/guide/welcome welcome complete metadata
2 museum/guide/welcome welcome complete metadata
3 museum/guide/welcome welcome complete metadata
```

![Terminal showing this command and its output](screenshots/term-767b69c4b03b.png)

What this shows:

- The service holds three records for run `museum-1`, one per model call.
- `path` and `turn` are the labels from the `Invocation` in the app. `step` is the last part of the path.
- `status` is `complete` because each call returned normally.
- `fidelity` is `metadata`. Fidelity says how much of a call was recorded. `metadata` is the lowest level: facts about the call, without its content.

Now check who else can see them.

```sh
CONTEXTPLAY_TOKEN="$CONTEXTPLAY_PEER_TOKEN" contextplay calls --run museum-1
CONTEXTPLAY_TOKEN="$CONTEXTPLAY_APP_TOKEN" contextplay calls --run museum-1
echo "exit code $?"
```

```text
[]
{"code":"FORBIDDEN","message":"No access to this operation","trace_id":"<trace id>"}
exit code 1
```

![Terminal showing this command and its output](screenshots/term-47702c577e0b.png)

What this shows:

- The peer is in the `partner` tenant and gets an empty list. The observations belong to the tenant of the token that sent them.
- The app's own token is refused when it tries to read. The `collector` role covers sending only.

## 5. Confirm that only metadata arrived

List every field of one stored record, then search the whole answer for the text the app handled.

```sh
.venv/bin/python -c 'import json; c = json.load(open("calls.json")); print(sorted(c[0]))'
grep -c -e "Fossil" -e "Meteorite" -e "Greet the visitor" -e "Welcome to" calls.json
```

```text
['attempt', 'boundary', 'fidelity', 'format', 'id', 'path', 'release', 'request_hash', 'run_id', 'status', 'step', 'turn']
0
```

![Terminal showing this command and its output](screenshots/term-959c9ef46f79.png)

What this shows:

| Field | Meaning |
| --- | --- |
| `id` | A random id for this record. |
| `run_id`, `path`, `step`, `turn` | The labels you saw in step 4. |
| `attempt` | The retry number that the app assigns. The app never retried, so it is 1. |
| `status`, `fidelity` | As in step 4. |
| `boundary` | Where the record was taken. `client_request` means at the app's call to its model client. |
| `format` | The version of the record layout. |
| `release` | The release the app was pinned to. It is empty, because this app does not load a release. |
| `request_hash` | A digest of the request: a fixed-length fingerprint. Two identical requests give the same digest. The request cannot be read back from it. |

The search prints **0**. The room names, the system prompt and the answers are not in what the service returns. There is no field that could hold them.

**Limit:** this check reads what the service returns to a member through its API. It does not inspect the database or the files on disk.

You can see the same thing in the browser. Open `http://127.0.0.1:8442/slides.html` and connect as the watcher, as in step 13 of the previous page. Scroll to **Inputs & context**. Open the **Recorded invocation** list and choose the first entry. A record with no readable title shows its record id, and the newest record is first. At this point the first entry is one of the three the app sent.

![Slides Studio connected as the watcher. Under Inputs and context, the Recorded invocation list shows a record id with a green metadata tag, and below it the message Request messages unavailable. This capture has no observed request messages. The slide preview reads No title generated.](screenshots/team-05-metadata-observation.png)

The tag next to the list reads **metadata**, and the panel says **Request messages unavailable**. The slide preview says **No title generated**, because this workbench was built for the starter project's title step and the record carries no content to show.

An observation at this level tells you that a call happened. It cannot be replayed: there is no saved input to run again. Replay needs approved inputs, which this page does not send.

## 6. Make delivery mandatory

Optional delivery never slows the app down, and it can lose observations. Some teams want the opposite: no model call unless it is recorded. That is `required=True`. The app turns it on when you pass `required` as the second argument.

```sh
.venv/bin/python museum_app.py museum-2 required
CONTEXTPLAY_TOKEN="$CONTEXTPLAY_WATCHER_TOKEN" contextplay calls --run museum-2 > calls2.json
.venv/bin/python -c 'import json, collections; c = json.load(open("calls2.json")); print(len(c), "calls", sorted(collections.Counter(x["status"] for x in c).items()))'
```

```text
answer: Welcome to the fossil hall
answer: Welcome to the meteorite room
answer: Welcome to the night tour
queue drained: True
{"admitted": 6, "delivered": 6, "export_failed": 0, "acknowledgement_timeouts": 0}
6 calls [('complete', 3), ('incomplete', 3)]
```

![Terminal showing this command and its output](screenshots/term-9c9c6d37a1c4.png)

What this shows:

- The answers are the same. The collector was up, so nothing was blocked.
- The app now sends six observations for three calls. Before each call, the wrapper sends a record with status `incomplete` and waits for the collector to accept it. After the call, it sends the `complete` record and waits again.
- Each wait lasts at most `acknowledgement_seconds`. If no answer comes in time, the call fails and `acknowledgement_timeouts` goes up. That did not happen here.

## 7. Stop the collector and keep serving visitors

Now see what a visitor experiences when the collector is down. Stop it, then run the app with optional delivery.

```sh
kill "$(cat collect.pid)"
sleep 1
.venv/bin/python museum_app.py museum-3
CONTEXTPLAY_TOKEN="$CONTEXTPLAY_WATCHER_TOKEN" contextplay calls --run museum-3
```

```text
answer: Welcome to the fossil hall
answer: Welcome to the meteorite room
answer: Welcome to the night tour
queue drained: True
{"admitted": 3, "delivered": 0, "export_failed": 3, "acknowledgement_timeouts": 0}
[]
```

![Terminal showing this command and its output](screenshots/term-8c20b3f501ce.png)

What this shows:

- The visitor still gets all three answers. The app did not raise an error and did not slow down.
- **"delivered": 0** and **"export_failed": 3**: every observation entered the queue, the sink could not connect, and all three were counted as failed.
- **queue drained: True** again. The queue is empty because the failed observations were discarded, not because they arrived. Read `delivered`, not this line, to know what reached the collector.
- The service has no record of run `museum-3`.

There is no retry. In the SDK source, a batch that fails is counted and dropped. The SDK logs one line per failed batch at debug level on the logger `contextplay.delivery`, with the error type and no address. When this page ran with debug logging on, the line was `capture delivery failed (URLError)`.

## 8. Run mandatory delivery with the collector down

Keep the collector stopped and run the app in mandatory mode.

```sh
.venv/bin/python museum_app.py museum-4 required
```

```text
blocked: mandatory capture collector rejected the event
blocked: mandatory capture collector rejected the event
blocked: mandatory capture collector rejected the event
queue drained: True
{"admitted": 3, "delivered": 0, "export_failed": 3, "acknowledgement_timeouts": 0}
```

![Terminal showing this command and its output](screenshots/term-85e948e07d85.png)

What this shows:

- The wrapper raised `CaptureUnavailable` before each model call. The app caught it and printed **blocked**. `OfflineModel.generate` never ran, so there are no answers.
- Only three observations were admitted: the three `incomplete` records sent before each call. None was delivered.
- This is the trade you choose with `required`. Optional delivery keeps the visitor served and loses the record. Mandatory delivery keeps the record complete and stops the visitor.

## 9. Bring the collector back

Start the collector again and check two things: that new runs arrive, and that the lost run stays lost.

```sh
unset CONTEXTPLAY_URL
contextplay collect --team team.yaml --listen 127.0.0.1:8443 > collect.log 2>&1 &
echo $! > collect.pid
sleep 3
export CONTEXTPLAY_URL=http://127.0.0.1:8442
.venv/bin/python museum_app.py museum-5
CONTEXTPLAY_TOKEN="$CONTEXTPLAY_WATCHER_TOKEN" contextplay calls > all.json
.venv/bin/python -c 'import json, collections; c = json.load(open("all.json")); [print(run, n) for run, n in sorted(collections.Counter(x["run_id"] for x in c if x["run_id"].startswith("museum-")).items())]'
```

```text
answer: Welcome to the fossil hall
answer: Welcome to the meteorite room
answer: Welcome to the night tour
queue drained: True
{"admitted": 3, "delivered": 3, "export_failed": 0, "acknowledgement_timeouts": 0}
museum-1 3
museum-2 6
museum-5 3
```

![Terminal showing this command and its output](screenshots/term-919564440491.png)

What this shows:

- Run `museum-5` was delivered. Nothing in the app had to change after the outage.
- Runs `museum-3` and `museum-4` are absent. Each app process had its own queue in memory, and those processes ended long ago. Nothing was stored for later.

## Try it yourself

Both variations use the service and the collector, which are still running.

### Look at one observation before it is sent

A sink is any function that takes a list of observations. Pass `events.extend` and the observations land in a Python list instead of going over the network. Save this as `local_sink.py`.

```python
import json

from contextplay import Delivery, Lab

events = []
delivery = Delivery(events.extend)
model = Lab(delivery).wrap(type("Model", (), {"generate": lambda self, **request: "Welcome"})())
model.generate(model="offline", messages=[{"role": "user", "content": "Fossil hall"}])
delivery.close()
print(json.dumps(events[0]["invocation"], indent=2))
```

```sh
.venv/bin/python local_sink.py
```

```text
{
  "run_id": "<run id>",
  "path": "slides/title",
  "step": "title",
  "turn": 1,
  "attempt": 1,
  "release": "",
  "fidelity": "metadata",
  "boundary": "client_request",
  "format": 1,
  "request_hash": "fb5b20d64b553778b2e2e3652c35d9968dc989a391f7af93adc58a5c1e65c5d1",
  "status": "complete"
}
```

![Terminal showing this command and its output](screenshots/term-411ca7924957.png)

This is the record as the app builds it, before any network call. The text `Fossil hall` is already gone. With no `lab.run` and no `observation` block, the SDK picks a random run id and the default path `slides/title`.

### Send to the wrong port

With `split: true`, the service's main port refuses observations. Point the app at port 8442 for one run.

```sh
CONTEXTPLAY_EVENTS_URL=http://127.0.0.1:8442/v1/projects/studio/events:batch .venv/bin/python museum_app.py museum-6
```

```text
answer: Welcome to the fossil hall
answer: Welcome to the meteorite room
answer: Welcome to the night tour
queue drained: True
{"admitted": 3, "delivered": 0, "export_failed": 3, "acknowledgement_timeouts": 0}
```

![Terminal showing this command and its output](screenshots/term-16908ce336ae.png)

The app looks the same as with the collector down: answers, and `export_failed` 3. A wrong address, a wrong token and a stopped collector all end in this counter. Watch `export_failed` in your own app, because nothing else reports the loss.

## Stop and clean up

Stop the three processes you started, by their saved ids, and delete the database folder.

```sh
kill "$(cat collect.pid)" "$(cat serve.pid)"
pg_ctl -D pgdata -m fast stop
rm -rf pgdata
unset CONTEXTPLAY_URL CONTEXTPLAY_EVENTS_URL
```

```text
waiting for server to shut down.... done
server stopped
```

![Terminal showing this command and its output](screenshots/term-bd24691a8e8c.png)

`team.env` still holds the generated keys. Delete the whole `contextplay-demo` directory when you are done.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `{"code":"CLI_ERROR","message":"The collect command requires collector.split"}` in `collect.log` | The team file has no `collector` block with `split: true`. | Rewrite `team.yaml` as in step 1 and restart both listeners. |
| `{"code":"CLI_ERROR","message":"Unset CONTEXTPLAY_URL to serve locally"}` in `serve.log`, or `Unset CONTEXTPLAY_URL to collect locally` in `collect.log` | `CONTEXTPLAY_URL` was set when you started a listener. | Run `unset CONTEXTPLAY_URL`, start the listener, then export the variable again. |
| The app prints `"delivered": 0, "export_failed": 3` | The collector is stopped, the address points at port 8442, or `CONTEXTPLAY_APP_TOKEN` does not match the running service. | Check `collect.log`, `CONTEXTPLAY_EVENTS_URL` and run `. ./team.env`. |
| `{"code":"NOT_FOUND","message":"Unknown route on this listener",...}` from a `contextplay` command | The command was sent to the collector's port. The collector accepts observation batches only. | Point `CONTEXTPLAY_URL` at port 8442. |
| `KeyError: 'CONTEXTPLAY_EVENTS_URL'` from the app | The variable is not set in this terminal. | Run the `export` line from step 3. |

## What you learned

- An app sends observations through three SDK pieces: `http_sink` (where), `Delivery` with a `DeliveryPolicy` (how), and `Lab.wrap` (what).
- `contextplay collect --team <file>` is a separate listener for observation batches. It needs `collector.enabled` and `collector.split` in the team file, and a member with the `collector` role.
- What arrives at the default level is metadata: run id, path, turn, status and a request digest. The prompt and the answer do not arrive.
- With optional delivery, a stopped collector costs you the observations and nothing else. There is no retry.
- With `required=True`, a stopped collector stops the model call with `CaptureUnavailable`.
- `delivery.metrics()` is how you see loss: compare `delivered` with `admitted`, and watch `export_failed`.

**Limit:** this page ran one app process on loopback with static tokens, default collector limits and three calls per run. It did not test load, queue overflow, the size limits, HTTPS, the `approved-fixtures` capture level or streaming calls. An observation at the `metadata` level never enables replay by itself: replay needs approved inputs.

## Next

- [Glossary](glossary.md)
- [Troubleshooting](troubleshooting.md)
- [All pages](README.md)

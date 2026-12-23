# Send observations reference

**Look up** · Reference · addresses, delivery settings, lost events and a separate collector

Your app reports its calls to a team service, and you want to change how. To set that up first, follow [Send observations to a service](send-observations.md). The commands on this page run in the second terminal of that guide.

## Where each kind of event goes

| You record with | Address after `/v1/projects/studio/` | Read it with |
| --- | --- | --- |
| `Observer`, `InstrumentedClient` or a framework hook | `platform/workflows/research/observations` | `contextplay platform show research observations` |
| The [Go](example-go.md) or [Java](example-java.md) client | The same | The same |
| `StreamObserver`, for a [streamed answer](example-streaming.md) | `platform/workflows/research/events:batch` | `contextplay platform trace research` |
| `Lab` | `events:batch` | `contextplay calls --run <run id>` |

- `research` is the workflow of the demo project. Put the name of a workflow in your project there.
- To send, a member needs the role `collector`. The role `editor` can send too, except stream events.
- To read, a member needs `viewer` and `payload`. Members of another tenant do not see your events.
- The service refuses an event at the wrong address, and the event counts as lost.

## Send events from Go or Java

The Go and Java programs print Claude's answer first and then the events as JSON. You need steps 1 to 5 of [Run a shared team service on one machine](team-service.md), and not the Python app. In the folder of your program, save the part that starts with `{`:

```sh
go run . | sed -n '/^{/,$p' > events.json
```

For Java, write `java -cp client Museum.java` in place of `go run .`. Then submit the file in the second terminal of the service guide, with the app's token. If the file is in another folder, write its path:

```sh
CONTEXTPLAY_TOKEN="$APP_TOKEN" contextplay platform submit research observations events.json \
  | grep -E '"(accepted|duplicate)"'
```

```text
  "accepted": 1,
  "duplicate": 0,
```

You can submit the same file again. The service then answers `"accepted": 0` and `"duplicate": 1`. To send from inside a program, use `ObserveWorkflow` in Go or `observeWorkflow` in Java. [Go and JVM project clients](remote-clients.md#observe-a-local-application) describes both.

## Delivery settings

Pass settings as a policy: `Delivery(sink, policy=DeliveryPolicy(capacity=128, batch=16))`. The table follows the source code of the SDK.

| Setting | Default | Allowed | Meaning |
| --- | ---: | ---: | --- |
| `capacity` | 64 | 1 to 16384 | How many events the queue holds. When it is full, new events are dropped |
| `batch` | 8 | 1 to 100 | How many events go into one request. At most `capacity` |
| `max_event_bytes` | 65536 | 256 to 524288 | Size of one event |
| `max_batch_bytes` | 524288 | 256 to 1048576 | Size of one request |
| `max_queue_bytes` | 1048576 | 256 to 67108864 | Size of the whole queue |
| `required` | `False` | | Whether a call waits for the service: see [Mandatory delivery](#mandatory-delivery) |
| `acknowledgement_seconds` | 1.0 | up to 10 | How long such a call waits |
| `late_error_capacity` | 0 | 0 to 4096 | How many lost events with the status `error` or `cancelled` to keep in memory. `delivery.drain_late_errors()` returns them |
| `late_error_bytes` | 65536 | 256 to 4194304 | Size of all kept events |
| `late_error_seconds` | 60 | up to 3600 | How long they are kept |

- `DeliveryPolicy.from_yaml("delivery.yaml")` reads the same settings from a file.
- `http_sink` gives each request two seconds and does not follow redirects. It accepts `https` addresses, and `http` only on your own machine.
- A failed request is not repeated, and nothing is stored on disk.

## Count lost events

`delivery.metrics()` counts events since the program started. A counter that is still zero can be missing, so read it with `.get("delivered", 0)`.

| Counter | What it counts |
| --- | --- |
| `admitted` | Events that entered the queue |
| `delivered` | Events that the service accepted |
| `export_failed` | Events in a failed request. They are lost |
| `metadata_dropped` | Events that found the queue full or closed. They are lost |
| `rejected_unsafe_or_oversize` | Events that never entered the queue: too large, with an unknown field, or with text that looks like a key |
| `acknowledgement_timeouts` | Calls that waited too long with `required=True` |

`delivery.close()` returns `True` when the queue is empty. That is also the case when every event was lost, so read the counters. After `close()`, the number of lost events is `admitted` plus `metadata_dropped` plus `rejected_unsafe_or_oversize`, minus `delivered`.

To see why a request failed, turn on debug logging for `contextplay.delivery`. The line `capture delivery failed (HTTPError)` means that the service refused the events, for example because of a wrong token. `URLError` means that nothing answered. The line never holds the address or the event.

## Mandatory delivery

Normally a call goes on when its event cannot be sent. Some teams want the opposite: no model call without a record. In `museum_app.py`, replace the two `contextplay` imports:

```python
from types import SimpleNamespace

from contextplay import Delivery, DeliveryPolicy, http_sink
from contextplay.integrations import InstrumentedClient, Observer
```

Then replace the `delivery` and `observer` lines:

```python
policy = DeliveryPolicy(required=True, acknowledgement_seconds=3.0)
delivery = Delivery(http_sink(SERVICE, token=os.environ["APP_TOKEN"]), policy=policy)
observer = Observer(delivery)
model = InstrumentedClient(
    observer, SimpleNamespace(generate=client.messages.create), provider="anthropic"
)
```

Last, call `model.generate(...)` instead of `client.messages.create(...)`. `InstrumentedClient` wraps a method named `generate`, and `SimpleNamespace` gives Anthropic's method that name.

With the service running, the app now prints `delivered 3 lost 0`: one event before the call, one after it, and one from the `observed` block.

| The service is | What happens |
| --- | --- |
| Running | The call waits until the service has accepted an event with the status `attempted`. After the call it waits again, for `complete` |
| Down | `generate` raises `CaptureUnavailable: mandatory capture collector rejected the event`. The model is not called, so the visitor gets no answer |

An `observed` block never waits, also not with `required=True`. Only a wrapped client does.

## Record calls with Lab

`Lab` files a model call next to the project's own calls, so `contextplay calls` lists it. It has its own address. Save this as `lab_app.py`:

```python
import os
from types import SimpleNamespace

import anthropic

from contextplay import Delivery, Invocation, Lab, http_sink, observation

client = anthropic.Anthropic()
MODEL = os.environ.get("MODEL", "claude-opus-5-6")
INSTRUCTION = "You run a museum help desk. Orbit opens at 10:30 in Hall B. Reply in one sentence."

CALLS = "http://127.0.0.1:8442/v1/projects/studio/events:batch"
delivery = Delivery(http_sink(CALLS, token=os.environ["APP_TOKEN"]))
lab = Lab(delivery)
model = lab.wrap(SimpleNamespace(generate=client.messages.create))

with lab.run("visitor-4"), observation(Invocation(path="help-desk/answer")):
    reply = model.generate(
        model=MODEL,
        max_tokens=16000,
        system=INSTRUCTION,
        messages=[{"role": "user", "content": "When does Orbit open?"}],
    )
delivery.close()
```

Run it. It prints nothing. Then read the record as the watcher:

```sh
.venv/bin/python lab_app.py
contextplay calls --run visitor-4
```

```json
[
  {
    "attempt": 1,
    "boundary": "client_request",
    "fidelity": "metadata",
    "format": 1,
    "id": "<record id>",
    "path": "help-desk/answer",
    "release": "",
    "request_hash": "<digest>",
    "run_id": "visitor-4",
    "status": "complete",
    "step": "answer",
    "turn": 1
  }
]
```

| Field | Meaning |
| --- | --- |
| `id` | A random id for this record |
| `run_id`, `path`, `turn`, `attempt` | What you passed to `lab.run` and `Invocation`. `turn` and `attempt` are 1 unless you set them |
| `step` | The last part of `path` |
| `status` | `complete`, `error` or `cancelled`. With `required=True` there is one more record per call, `incomplete`, from before the call |
| `fidelity` | How much was recorded. `metadata` is the lowest level: facts about the call, without its content |
| `boundary` | Where the record was made. `client_request` means at the call to the model client |
| `format` | The version of the record layout |
| `release` | The release that the app was pinned to. Empty, because this app loads none |
| `request_hash` | A fingerprint of the request. The same request gives the same value, and nobody can read the request from it |

In Studio, the record is on the page `http://127.0.0.1:8442/slides.html`, under **Inputs & context**. Open the list **Recorded invocation** and choose the first entry:

![Studio connected as the watcher. The list Recorded invocation shows a record id with the tag metadata. Below it the panel says Request messages unavailable.](screenshots/team-05-metadata-observation.png)

The tag **metadata** and the text **Request messages unavailable** say the same as the JSON: the content did not arrive. This page was made for the demo's slides, so the preview says **No title generated**.

## A separate collector

By default, apps send events to the port that your team uses for everything else. A collector gives events a port of their own.

**Limit.** Try this in a throwaway project only. After the first start with a collector, the service starts only with the same `collector` block, members and roles. [Protecting team capture intake](collector.md) covers the limits. [Change a pinned policy](intake.md#change-a-pinned-policy) shows how to change any of this later.

Add this block to `team.yaml`, above `tenants`:

```yaml
collector:
  enabled: true
  split: true
```

Stop the service and start it again. Then start the collector in a third terminal:

```sh
. ./team.env
contextplay collect --team team.yaml --listen 127.0.0.1:8443
```

```text
ContextPlay Ed25519 verification key <verification key>
ContextPlay collector at http://127.0.0.1:8443
```

- Change the port in the app's address to 8443. Port 8442 now refuses events.
- The collector takes events and nothing else. Reading still goes to port 8442.
- `enabled` turns on limits for incoming events. `split` moves them to the second port, and needs `enabled`.

## Messages

| Message | What to do |
| --- | --- |
| `delivered 0 lost 1` in the guide's app | The service is stopped, or the address or the token is wrong. Debug logging tells you which |
| `capture sink requires HTTPS or an HTTP loopback endpoint` | Use `https`, or `http://127.0.0.1` on your own machine. Leave out a user name and anything after `?` |
| `NOT_FOUND`: `The requested platform resource does not exist` | The project has no workflow with this name |
| `NOT_FOUND`: `Unknown route on this listener` | You sent a command to the collector. Point `CONTEXTPLAY_URL` at port 8442 |
| `The collect command requires collector.split` | Add the `collector` block to `team.yaml` |
| `Unset CONTEXTPLAY_URL to collect locally` | Run `unset CONTEXTPLAY_URL` in the terminal that starts the collector |
| `Collector-bound scopes cannot reopen with collector admission disabled`, or `Collector policy changed without an exact next epoch and trusted replacement` | The `collector` block, a member or a role changed after the first start with a collector. Undo the change |

## Next

- [Send observations to a service](send-observations.md)
- [Observation reference](observe-reference.md) explains the fields of an event.
- [Team service reference](team-service-reference.md)

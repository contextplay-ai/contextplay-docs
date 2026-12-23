# Send observations to a service

**Do** · Intermediate · 15 minutes · a running team service, an Anthropic key · needs network

The museum's help desk app answers visitors with Claude. A colleague asks: which calls did the app make today, and did one fail? You want to share that, and you do not want to share what visitors wrote.

Let the app report its calls to your team service. ContextPlay calls such a report an observation: one small event per call, with its name, how it ended and how long it took. The event never holds the text.

This page continues [Run a shared team service on one machine](team-service.md). Keep that service running and use its second terminal, in the folder `team-demo`. Each run of the app makes one short model call, billed to your own key.

## 1. Get ready

Install Anthropic's SDK next to ContextPlay and set your key:

```sh
.venv/bin/python -m pip install --quiet anthropic==2.25.0
export ANTHROPIC_API_KEY="paste-your-key-here"
```

[Choose a model and set up your key](example-real-models.md) covers other models, cost and data retention.

## 2. Connect the app to the service

Create a file named `museum_app.py`. Both Python blocks on this page go into it, in order.

```python
import os
import sys

import anthropic

from contextplay import Delivery, http_sink
from contextplay.integrations import Observer

client = anthropic.Anthropic()
MODEL = os.environ.get("MODEL", "claude-opus-5-6")
INSTRUCTION = "You run a museum help desk. Orbit opens at 10:30 in Hall B. Reply in one sentence."

SERVICE = "http://127.0.0.1:8442/v1/projects/studio/platform/workflows/research/observations"
delivery = Delivery(http_sink(SERVICE, token=os.environ["APP_TOKEN"]))
observer = Observer(delivery)
```

- `http_sink` sends events to the service. `APP_TOKEN` is the token of the member `museum-app`, whose role is `collector`.
- `Delivery` puts events in a queue and sends them in the background, so no visitor waits for the service.
- The address names the project, `studio`, and a workflow. The service files every event under a workflow it knows. The demo project has one, `research`, so this trial uses it. For your own app, [register your own workflow](platform-workflows.md) and put its name there.

## 3. Report each call

Add the rest of the app:

```python
def answer(question):
    with observer.observed("python", "model", "answer"):
        reply = client.messages.create(
            model=MODEL,
            max_tokens=16000,
            system=INSTRUCTION,
            messages=[{"role": "user", "content": question}],
        )
    return "".join(block.text for block in reply.content if block.type == "text")


with observer.run(sys.argv[1]):
    print(answer("When does Orbit open?"))

delivery.close()
counts = delivery.metrics()
delivered = counts.get("delivered", 0)
lost = counts.get("admitted", 0) + counts.get("metadata_dropped", 0) - delivered
print("delivered", delivered, "lost", lost)
```

- The `observed` block makes one event for the call inside it. You give it the framework, the kind of call and a name. It does not look inside, so a call to OpenAI works the same way.
- `observer.run` gives every event of one run the same id. Here the id comes from the command line.
- `delivery.close()` waits up to three seconds until the queue is empty. Call it when your app shuts down.
- `lost` counts every event that did not arrive: its request failed, the queue was full, or it still waited at the end.

Run it:

```sh
.venv/bin/python museum_app.py visitor-1
```

```text
Orbit opens at 10:30 in Hall B.
delivered 1 lost 0
```

The answer comes from a scripted test model, so your wording will differ. `delivered 1` means that the service accepted the event.

## 4. Read the event as your colleague

Switch to the watcher's token and list the events:

```sh
export CONTEXTPLAY_TOKEN="$WATCHER_TOKEN"
contextplay platform show research observations
```

```json
{
  "items": [
    {
      "attempt": 0,
      "boundary": "framework_hook",
      "duration_ms": 7,
      "fidelity": "metadata",
      "format": 1,
      "framework": "python",
      "id": "<event id>",
      "invocation_id": "<call id>",
      "kind": "model",
      "path": [
        "answer"
      ],
      "run_id": "visitor-1",
      "status": "complete"
    }
  ]
}
```

This is the whole event. It has no field for the question, the instruction or the answer, so nobody can replay this call from it.

`status` is `complete` because the call returned. A call that raises an error is reported as `error`. `duration_ms` is the length of the call in milliseconds, and a real model takes longer than the scripted one. [Observation reference](observe-reference.md#fields-of-an-event) explains the other fields.

The app itself cannot read this list. The role `collector` is for sending only.

## 5. Find it in Studio

1. Open `http://127.0.0.1:8442/` and click **Connection**.
2. Leave **Project ID** as it is. Paste the watcher's token into **Bearer token** and click **Connect**. `printenv WATCHER_TOKEN` prints the token.
3. Below the workflow graph, open **Integration observations · 1 run**, then **Observed run visitor-1 · 1 invocations**.

![Studio's Playground. Below the workflow graph, Integration observations lists Observed run visitor-1 with one call, answer](screenshots/team-06-observations.png)

You see the name of your call, `answer`. The graph above it belongs to the demo workflow, not to your app.

## 6. Stop the service and ask again

What does a visitor notice when the service is down? Press Ctrl+C in the first terminal. Then run the app in the second one:

```sh
.venv/bin/python museum_app.py visitor-2
```

```text
Orbit opens at 10:30 in Hall B.
delivered 0 lost 1
```

The visitor still gets an answer. The event is gone, because `Delivery` does not try again. Start the service in the first terminal:

```sh
contextplay serve --team team.yaml --listen 127.0.0.1:8442
```

Look for both visitors in the second terminal:

```sh
contextplay platform show research observations | grep run_id
```

```text
      "run_id": "visitor-1",
```

`visitor-2` is missing. Check the count of lost events in your own app, because nothing else reports it.

When you are done, stop everything as in [step 8 of the team service page](team-service.md#8-stop-the-service).

**Limit.** This was one app on the same machine as the service. The page did not test many calls at once, a full queue or HTTPS.

## If it does not match

- **`delivered 0 lost 1`** while the service runs: the address or the token is wrong. Compare `SERVICE` with step 2 and run `. ./team.env` again.
- **`KeyError: 'APP_TOKEN'`**: this terminal does not have the tokens. Run `. ./team.env`.
- **`Could not resolve authentication method`**: the Anthropic key is not set. Run the `export` line from step 1.

## Next

- [Send observations reference](send-observations-reference.md) covers Go, Java and streams, the delivery settings, and how to refuse a call that cannot be recorded.
- [Record which calls ran](observe.md) records a tool call next to the model call.
- [Use ContextPlay in your own app](your-own-app.md) keeps the input too, so that you can replay a call.

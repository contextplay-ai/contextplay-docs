# Java: observe a museum help desk

**Beginner** · 30 minutes · JDK 25 or later, or Docker; Git; uv · offline

A visitor asks when the Orbit exhibit opens. A researcher looks up the museum catalog, and a writer answers **Today: Orbit opens at 10:30 in Hall B.** The program is one Java file. Which of its methods ran, in what order, and what did ContextPlay record about each one?

Everything on this page runs on your machine with synthetic data and a deterministic stand-in for the model. There is no server, account or model key. The clone, and the first download of a Docker image if you use Docker, are the steps that use the network.

## What you will do

- Learn what the JVM client does: it records observation, and it can call a ContextPlay service. It does not edit or replay on your machine.
- Compile `Museum.java` together with the one client source file it needs.
- Run the `prompt` lesson and read both recorded events field by field.
- Read `examples/jvm/Museum.java` section by section and see the wrappers that add ContextPlay to a Java method.
- Run the `team` lesson and see **catalog_reads: 1**, **messages_staged: 1** and nine events.
- Write your own small program that observes a retried model call: attempt 1 **error**, attempt 2 **complete**.
- Learn where editing happens instead.

## Before you begin

### What the JVM client is

The JVM client lives in the core repository under `sdk/jvm-client`, in the package `ai.contextplay`. It has two parts.

| Part | Class | What it does | Used on this page |
| --- | --- | --- | --- |
| Observation recorder | `ObservationRecorder` | Records metadata about code you wrap: what ran, in what order, how each call ended | Yes |
| Remote client | `Client` | Sends requests to a ContextPlay service over HTTP | No. It needs a running service |

Observation records metadata about calls. It does not record prompts or answers. The JVM client has no local replay: it cannot change the context of a call and run it again on your machine. Step 7 says where that happens.

### Get the code

There is no published JAR. You compile the client from source. Clone core with its submodules. A submodule is another repository checked out inside this one. Core mounts the examples repository at `examples/`.

Run this from the directory where you keep your checkouts.

```sh
git clone --recurse-submodules https://github.com/contextplay-ai/contextplay.git
cd contextplay
```

Run every command on this page from the `contextplay` directory.

### Choose how to run the JDK

The client needs JDK 25 or later. The commands on this page start with a shell function named `jdk`, so the same command works with a local JDK or with Docker. Define it once in your shell. Pick one of the two blocks.

If you have Docker and no JDK 25, use this block. It is how every command on this page was run, with OpenJDK 25.0.5.1 inside the official `eclipse-temurin:25-jdk` image.

```sh
jdk() { docker run --rm --network none -v "$PWD":/w -w /w eclipse-temurin:25-jdk "$@"; }
```

| Part | Meaning |
| --- | --- |
| `--rm` | Remove the container when the command ends |
| `--network none` | Give the container no network. The run is offline by construction |
| `-v "$PWD":/w` | Mount the core checkout at `/w` inside the container |
| `-w /w` | Start in that directory |
| `"$@"` | Run the command you pass, for example `javac` or `java` |

If you have JDK 25 or later installed, with `java` and `javac` from the same JDK, use this block instead. It runs the command you pass with no container.

**Not verified here.** This native form was not run, because the machine these pages were written on has no JDK; the same `javac` and `java` commands ran inside the `eclipse-temurin:25-jdk` container.

```sh
jdk() { "$@"; }
```

### Add a small formatter

The program prints one long line of JSON. Two helpers make it readable. The first is a function that runs Python 3.13 through uv without creating a project.

```sh
pyr() { uv run --no-project --python 3.13 python "$@"; }
```

The second is a short script that prints one line for each event. Create it in the core checkout's `tmp` directory, which Git ignores.

```sh
mkdir -p tmp
cat > tmp/events.py <<'EOF'
"""Print an observation snapshot as one line per event."""
import json
import sys

snapshot = json.load(sys.stdin)
for key, value in snapshot.items():
    if key != "events":
        print(f"{key}: {value}")


def short(value):
    """Keep the counter at the end of an ID. The part before it changes on every run."""
    return value.rsplit("-", 1)[-1] if value else "-"


print(f"{'id':<3}{'call':<5}{'parent':<7}{'kind':<9}{'attempt':<8}{'status':<11}{'boundary':<15}path")
for event in snapshot["events"]:
    line = (
        f"{short(event['id']):<3}{short(event['invocation_id']):<5}{short(event.get('parent_id')):<7}"
        f"{event['kind']:<9}{event['attempt']:<8}{event['status']:<11}{event['boundary']:<15}"
        f"{' > '.join(event['path'])}"
    )
    if "stream" in event:
        line += f"  stream={json.dumps(event['stream'], separators=(',', ':'))}"
    print(line)
EOF
```

The script reads JSON from standard input. It prints every top-level field except `events`, then a table with one row for each event. You will use it from step 4.

## 1. Compile the example with the client

The example needs one class from the client, `ObservationRecorder`. Compile that source file and the example together into `tmp/museum`.

```sh
jdk javac --release 25 -proc:none -d tmp/museum sdk/jvm-client/src/main/java/ai/contextplay/ObservationRecorder.java examples/jvm/Museum.java
ls tmp/museum
```

```text
Museum.class
ai
```

![Terminal showing this command and its output](screenshots/term-260d88c9f762.png)

What this shows. `javac` printed nothing, which means the compile succeeded. `ls` shows the compiled example, `Museum.class`, and the `ai` directory that holds the compiled `ai.contextplay.ObservationRecorder`.

| Flag | Meaning |
| --- | --- |
| `--release 25` | Compile for Java 25. The recorder uses scoped values, a Java 25 feature |
| `-proc:none` | Do not run annotation processors. None are needed |
| `-d tmp/museum` | Write the class files under `tmp/museum` |

The example's own README builds a JAR with `scripts/package-clients.py` instead. That route needs a Python environment and `gofmt` as well as the JDK. It was not run for this page. Every result here comes from the direct `javac` command above.

## 2. Run the smallest lesson

The example has four lessons. Start with `prompt`: one model call that answers from a fact it is given. `-cp tmp/museum` tells `java` where the class files are. `python -m json.tool` formats the JSON so you can read it.

```sh
jdk java -cp tmp/museum Museum prompt | pyr -m json.tool
```

```text
{
    "lesson": "prompt",
    "answer": "Today: Orbit opens at 10:30 in Hall B.",
    "catalog_reads": 0,
    "messages_staged": 0,
    "events": [
        {
            "format": 1,
            "id": "<recorder id>-2",
            "run_id": "museum-<run id>",
            "invocation_id": "<recorder id>-1",
            "attempt": 1,
            "framework": "jvm",
            "kind": "provider",
            "boundary": "client_request",
            "fidelity": "metadata",
            "path": [
                "answer"
            ],
            "status": "complete",
            "duration_ms": <milliseconds>
        },
        {
            "format": 1,
            "id": "<recorder id>-3",
            "run_id": "museum-<run id>",
            "invocation_id": "<recorder id>-1",
            "attempt": 0,
            "framework": "jvm",
            "kind": "model",
            "boundary": "framework_hook",
            "fidelity": "metadata",
            "path": [
                "answer"
            ],
            "status": "complete",
            "duration_ms": <milliseconds>
        }
    ]
}
```

![Terminal showing this command and its output](screenshots/term-16401ac58d3d.png)

`<recorder id>` and `<run id>` are random UUIDs. They change on every run. Each `<milliseconds>` is a small number that also varies. In these runs the provider attempt took 0 or 1 millisecond and the model call 1 or 2.

What this shows. The first four fields come from the program.

| Field | Meaning |
| --- | --- |
| `lesson` | The lesson you chose |
| `answer` | What the app answered. **Today:** is part of the app's normal answer here. Nothing was edited |
| `catalog_reads` | How many times the app looked up its catalog. This lesson is given the fact, so 0 |
| `messages_staged` | How many messages the app prepared to send. A staged message is held in memory and not sent. 0 in this lesson |

The `events` array comes from ContextPlay. One model call produced two events. Each event has the same fields.

| Field | Meaning |
| --- | --- |
| `format` | The event format version |
| `id` | The ID of this event. It ends in a counter: `2`, then `3` |
| `run_id` | The run this event belongs to. The program made it from a random UUID |
| `invocation_id` | The ID of the call the event describes. Both events share one, ending in `1`: they describe the same model call |
| `attempt` | `1` on the provider event: the first try at reaching the provider. `0` on events that are not provider attempts |
| `framework` | Always `jvm` for this client |
| `kind` | What was wrapped. `model` is the model call as the app sees it. `provider` is one attempt to reach the model provider inside that call |
| `boundary` | Where the event was recorded. `framework_hook` is the wrapped code. `client_request` is the provider attempt |
| `fidelity` | `metadata`: the event holds no prompt, no answer and no digest of the request |
| `path` | The labels of the wrappers from the outside in. Here one label, `answer` |
| `status` | How the call ended: `complete`, `error` or `cancelled`. A streamed provider attempt can also end as `incomplete` |
| `duration_ms` | How long the call took, in whole milliseconds |

The provider event comes first because events are recorded when a call ends, and the provider attempt ends before the model call that contains it.

## 3. Read the program

Open `examples/jvm/Museum.java` in an editor. It is 61 lines. This step walks through it in four parts.

### The import, the fact and the state

```java
import ai.contextplay.ObservationRecorder;
import java.nio.charset.StandardCharsets;
import java.util.UUID;

/** Four offline application callbacks with explicit ContextPlay observation. */
final class Museum {
    private static final String FACT = "Orbit opens at 10:30 in Hall B.";

    private int catalogReads;
    private String stagedMessage;
```

- `import ai.contextplay.ObservationRecorder;` is the one ContextPlay import. The other two imports are the Java standard library.
- `FACT` is the one synthetic fact in the example.
- `catalogReads` counts catalog lookups. `stagedMessage` holds one message the app has prepared and not sent.

### The tool and the two model calls, where ContextPlay wraps code

```java
    private String lookup() {
        return ObservationRecorder.tool("lookup", () -> {
            catalogReads++;
            return FACT;
        });
    }

    private static String research(String fact) {
        return ObservationRecorder.model("research", () -> ObservationRecorder.providerAttempt(() -> fact));
    }

    private static String answer(String fact) {
        return ObservationRecorder.model("answer", () -> ObservationRecorder.providerAttempt(() -> "Today: " + fact));
    }
```

This is the integration. Each wrapper is a static method that takes a label and a lambda. It runs the lambda once, returns what the lambda returns, and records one event.

- `ObservationRecorder.tool("lookup", ...)` wraps a tool: code the app runs to fetch data. It records an event of kind `tool` with the label `lookup`.
- `ObservationRecorder.model("research", ...)` and `model("answer", ...)` wrap the two model calls. Each records an event of kind `model`.
- `ObservationRecorder.providerAttempt(...)` marks one attempt to reach the model provider inside a model call. It records an event of kind `provider`. A real app would make its HTTP request inside this lambda. Here the lambda returns a fixed string. `"Today: " + fact` is where the answer's first word comes from.
- The wrappers find the active recorder by themselves. You do not pass it in. Outside an active recorder, every wrapper runs its lambda and records nothing.

One `model` and one `providerAttempt` explain step 2: two events with one `invocation_id`.

### The team and the four lessons

```java
    private String team() {
        String notes = ObservationRecorder.agent("researcher", () -> research(lookup()));
        return ObservationRecorder.agent("writer", () -> {
            // Staging holds one preview in memory. There is no delivery client.
            stagedMessage = answer(notes);
            return stagedMessage;
        });
    }

    private String run(String lesson) {
        return switch (lesson) {
            case "prompt" -> answer(FACT);
            case "chain" -> ObservationRecorder.graph("museum", () -> answer(research(FACT)));
            case "tools" -> ObservationRecorder.graph("museum", () -> answer(lookup()));
            case "team" -> ObservationRecorder.graph("museum", this::team);
            default -> throw new IllegalArgumentException("choose prompt, chain, tools, or team");
        };
    }
```

- `ObservationRecorder.agent("researcher", ...)` wraps an agent: a named part of the app that does several things. The researcher looks up the catalog and calls the `research` model. Its result is `notes`.
- The `writer` agent calls the `answer` model with the notes and keeps the result in `stagedMessage`. Nothing sends it.
- `run` picks the lesson. `prompt` is one model call with no wrapper around it. The other three lessons run inside `ObservationRecorder.graph("museum", ...)`, which records one more event of kind `graph` for the whole lesson.
- The wrappers available are `graph`, `agent`, `task`, `tool` and `model`, plus `providerAttempt`.

### Starting a recorder and taking the snapshot

```java
    public static void main(String[] args) {
        if (args.length > 1) {
            throw new IllegalArgumentException("choose one museum lesson");
        }
        String lesson = args.length == 0 ? "team" : args[0];
        var museum = new Museum();
        var observations = new ObservationRecorder("museum-" + UUID.randomUUID());
        String result = observations.where(() -> museum.run(lesson));

        String batch = new String(observations.snapshot().orElseThrow(), StandardCharsets.UTF_8);
        String events = batch.substring("{\"events\":".length(), batch.length() - 1);
        // Only the selected lesson and the fixed synthetic answer enter the output beside the event array.
        System.out.printf("{\"lesson\":\"%s\",\"answer\":\"%s\",\"catalog_reads\":%d,\"messages_staged\":%d,\"events\":%s}%n",
                lesson, result, museum.catalogReads, museum.stagedMessage == null ? 0 : 1, events);
    }
}
```

- The lesson defaults to `team`. One argument picks another lesson. Two arguments are an error.
- `new ObservationRecorder("museum-" + UUID.randomUUID())` creates the recorder for one run. The argument is the run ID. It must be fresh and must not contain anything sensitive. This constructor uses the default limits: at most 128 events and 262,144 bytes of JSON for the run.
- `observations.where(() -> museum.run(lesson))` runs the lesson with the recorder active. This is the opt-in. Wrappers inside the lambda record into `observations`. When `where` returns, the recorder is no longer active.
- `observations.snapshot()` returns an `Optional<byte[]>` holding the events as JSON, in the form `{"events":[...]}`. It is empty if nothing was recorded. It does not send anything.
- The last lines cut the `events` array out of the snapshot and print it next to the app's own fields.

The program makes no HTTP request. The snapshot stays in memory until the program prints it.

## 4. Run the team lesson

Now run the largest lesson and read it with the `events.py` script.

```sh
jdk java -cp tmp/museum Museum team | pyr tmp/events.py
```

```text
lesson: team
answer: Today: Orbit opens at 10:30 in Hall B.
catalog_reads: 1
messages_staged: 1
id call parent kind     attempt status     boundary       path
4  3    2      tool     0       complete   framework_hook museum > researcher > lookup
6  5    2      provider 1       complete   client_request museum > researcher > research
7  5    2      model    0       complete   framework_hook museum > researcher > research
8  2    1      agent    0       complete   framework_hook museum > researcher
11 10   9      provider 1       complete   client_request museum > writer > answer
12 10   9      model    0       complete   framework_hook museum > writer > answer
13 9    1      agent    0       complete   framework_hook museum > writer
14 1    -      graph    0       complete   framework_hook museum
```

![Terminal showing this command and its output](screenshots/term-ef1a454bed7c.png)

What this shows. The first four lines are the app's fields. The researcher looked up the catalog once, and the writer staged one message.

The table has nine events. The script shows the counter at the end of each ID and hides the random part.

| Column | Field in the event | Meaning |
| --- | --- | --- |
| `id` | `id` | The event's counter |
| `call` | `invocation_id` | The call the event describes |
| `parent` | `parent_id` | The call that contains this one. `-` means none |
| `kind`, `attempt`, `status`, `boundary` | The same fields | As in step 2 |
| `path` | `path` | The labels from the outside in |

Read the rows against the code in step 3.

- The last row is the graph, call `1`. It has no parent, and every path starts with its label, `museum`.
- Rows `4` to `8` are the researcher, call `2`, whose parent is the graph. The `lookup` tool, call `3`, and the `research` model, call `5`, both have parent `2`.
- Rows `11` to `13` are the writer, call `9`. The `answer` model, call `10`, has parent `9`.
- Each model call has two rows with the same `call` value: its provider attempt and the model call itself.
- A wrapper's row comes after the rows of everything inside it, because an event is recorded when its call ends. That is why the graph is last.

## 5. Run the two middle lessons

```sh
jdk java -cp tmp/museum Museum chain | pyr tmp/events.py
```

```text
lesson: chain
answer: Today: Orbit opens at 10:30 in Hall B.
catalog_reads: 0
messages_staged: 0
id call parent kind     attempt status     boundary       path
3  2    1      provider 1       complete   client_request museum > research
4  2    1      model    0       complete   framework_hook museum > research
6  5    1      provider 1       complete   client_request museum > answer
7  5    1      model    0       complete   framework_hook museum > answer
8  1    -      graph    0       complete   framework_hook museum
```

![Terminal showing this command and its output](screenshots/term-d7c323080316.png)

```sh
jdk java -cp tmp/museum Museum tools | pyr tmp/events.py
```

```text
lesson: tools
answer: Today: Orbit opens at 10:30 in Hall B.
catalog_reads: 1
messages_staged: 0
id call parent kind     attempt status     boundary       path
3  2    1      tool     0       complete   framework_hook museum > lookup
5  4    1      provider 1       complete   client_request museum > answer
6  4    1      model    0       complete   framework_hook museum > answer
7  1    -      graph    0       complete   framework_hook museum
```

![Terminal showing this command and its output](screenshots/term-6bd41a79472b.png)

What this shows. `chain` runs two model calls inside the graph. `tools` looks up the catalog once and then answers. All four lessons give the same answer.

| Lesson | What the app does | Catalog reads | Messages staged | Events |
| --- | --- | ---: | ---: | ---: |
| `prompt` | answer | 0 | 0 | 2 |
| `chain` | graph: research, then answer | 0 | 0 | 5 |
| `tools` | graph: lookup, then answer | 1 | 0 | 4 |
| `team` | graph: researcher (lookup, research), then writer (answer) | 1 | 1 | 9 |

## 6. Observe your own code

The example always succeeds. This step writes a small program of your own that observes a model call whose first provider attempt fails, and a tool whose label is not valid.

```sh
mkdir -p tmp/tide
cat > tmp/tide/Tide.java <<'EOF'
import ai.contextplay.ObservationRecorder;
import java.nio.charset.StandardCharsets;

/** Observe one retried model call and one rejected label. Synthetic data, offline. */
final class Tide {
    private static int calls;

    // A stand-in provider that fails once, then answers.
    private static String provider() {
        calls++;
        if (calls == 1) {
            throw new IllegalStateException("synthetic timeout");
        }
        return "Open at 06:40";
    }

    public static void main(String[] args) {
        // At most eight events and 4,096 bytes for this run.
        var observations = new ObservationRecorder("tide-board-1", 8, 4096);

        String answer = observations.where(() -> ObservationRecorder.model("writer", () -> {
            try {
                return ObservationRecorder.providerAttempt(Tide::provider);
            } catch (IllegalStateException failure) {
                // The application decides to retry. Each attempt is observed.
                return ObservationRecorder.providerAttempt(Tide::provider);
            }
        }));

        // A label with a space is not valid. The callback still runs. Its event is dropped.
        String table = observations.where(() -> ObservationRecorder.tool("tide table", () -> "06:40"));

        String batch = new String(observations.snapshot().orElseThrow(), StandardCharsets.UTF_8);
        String events = batch.substring("{\"events\":".length(), batch.length() - 1);
        System.out.printf("{\"answer\":\"%s\",\"table\":\"%s\",\"dropped_invalid\":%d,\"events\":%s}%n",
                answer, table, observations.loss().invalid(), events);
    }
}
EOF
jdk javac --release 25 -proc:none -d tmp/tide/classes sdk/jvm-client/src/main/java/ai/contextplay/ObservationRecorder.java tmp/tide/Tide.java
jdk java -cp tmp/tide/classes Tide | pyr tmp/events.py
```

```text
answer: Open at 06:40
table: 06:40
dropped_invalid: 1
id call parent kind     attempt status     boundary       path
2  1    -      provider 1       error      client_request writer
3  1    -      provider 2       complete   client_request writer
4  1    -      model    0       complete   framework_hook writer
```

![Terminal showing this command and its output](screenshots/term-abb458459654.png)

What this shows.

- The model call `writer` has two provider rows. Attempt `1` ended with **error**, because the lambda threw. Attempt `2` ended with **complete**. The recorder numbers attempts in the order they start. Your code decides whether to retry.
- The exception still reached your `catch` block. A wrapper records the outcome and then lets the original result or exception through.
- The model call itself ended with `complete`, because your lambda returned a value after the retry.
- The exception message, `synthetic timeout`, is not in any event. Events hold a status, not a message.
- `table: 06:40` shows the tool lambda ran and returned its value. `dropped_invalid: 1` shows its event was dropped: a label may hold letters, digits and the characters `. _ : / @ -`, and must start with a letter or digit. Observation never stops your code from running.
- The three-argument constructor lowered the limits for this run to 8 events and 4,096 bytes. `observations.loss()` reports dropped events in three counts: invalid, event limit and byte limit.

Use the same pattern in your own app: one `ObservationRecorder` for each run, `where` around the code that opts in, a wrapper around each piece of code you want to see, and `providerAttempt` around each real provider request inside a model wrapper. Use fixed labels from your code. Never put request text in a label.

## 7. Where editing happens instead

Observation tells you which calls ran. It does not let you change one. An edit is a change to the context of one call. Replay runs the call again with the edit applied, as a baseline arm without the edit and a candidate arm with it.

The events on this page hold no prompt text, no tool results, no answers and no request digests. Observation never enables replay by itself: replay needs approved inputs and a way to rebuild the call, and these events carry neither.

| Route | Where it runs | From Java |
| --- | --- | --- |
| Node.js SDK | Your machine | Not from Java. See [Node.js](example-node.md) for local replay with plain functions |
| Python SDK | Your machine | Not from Java. See the [examples index](examples-index.md) |
| A workflow registered on a ContextPlay service | The service | The remote client's `planWorkflow` and `runWorkflow` methods |

The remote client also has `observeWorkflow`, which uploads a snapshot such as the ones on this page, and `observedGraph`, which reads back the graph the service built from it. Uploading is always an explicit call in your code.

**Limit.** This page does not run the service route. It needs a running service, a project and a bearer token with the right permissions.

## Try it yourself

### Observe a streamed answer

A second example, `examples/jvm/stream/StreamMuseum.java`, observes a model that returns its answer in chunks. Compile it, then run its `complete` mode and its `gap` mode, where the provider skips a sequence number.

```sh
jdk javac --release 25 -proc:none -d tmp/stream sdk/jvm-client/src/main/java/ai/contextplay/ObservationRecorder.java examples/jvm/stream/StreamMuseum.java
jdk java -cp tmp/stream StreamMuseum complete | pyr tmp/events.py
jdk java -cp tmp/stream StreamMuseum gap | pyr tmp/events.py
```

```text
id call parent kind     attempt status     boundary       path
2  1    -      provider 1       complete   client_request answer  stream={"chunks":3,"sequence_ok":true,"final_seen":true,"exhausted":true}
3  1    -      model    0       complete   framework_hook answer
id call parent kind     attempt status     boundary       path
2  1    -      provider 1       incomplete client_request answer  stream={"chunks":3,"sequence_ok":false,"final_seen":true,"exhausted":true}
3  1    -      model    0       complete   framework_hook answer
```

![Terminal showing this command and its output](screenshots/term-bbba513aca88.png)

The provider event has an extra `stream` object: how many chunks arrived, whether their sequence numbers were contiguous, whether a final marker was seen, and whether the stream reached its end. With a gap, `sequence_ok` is `false` and the status is **incomplete**. No chunk content is recorded. [Streaming capture](example-streaming.md) covers the same idea in Python and Node.js.

### Ask for a lesson that does not exist

```sh
jdk java -cp tmp/museum Museum guide
```

```text
Exception in thread "main" java.lang.IllegalArgumentException: choose prompt, chain, tools, or team
	at Museum.run(Museum.java:42)
```

![Terminal showing this command and its output](screenshots/term-32aecac618a7.png)

The program rejects the name with an exception. The lines after these two are the rest of the stack trace.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `error: release version 25 not supported` | `javac` is older than JDK 25. This message came from JDK 21 | Install JDK 25 or later, or use the Docker form of `jdk` |
| `Error: Could not find or load main class Museum` | The `-cp` directory does not hold the compiled classes | Run the compile command in step 1 first, and pass the same directory to `-cp` |
| `IllegalArgumentException: choose prompt, chain, tools, or team` | The lesson name is misspelled | Use one of the four names, or give no name to run `team` |
| `IllegalArgumentException: choose one museum lesson` | More than one argument after the class name | Pass one lesson name |
| `pyr: command not found` | The `pyr` function is not defined in this shell | Run the `pyr` block from "Add a small formatter" again |
| `jdk: command not found` | The `jdk` function is not defined in this shell. Functions do not carry over to a new terminal | Run one `jdk` block from "Choose how to run the JDK" again |

For other problems, see [troubleshooting](troubleshooting.md).

## What you learned

- The JVM client records observation and can call a service. It does not edit or replay locally.
- Observation in Java is one recorder for each run, `where` around the code that opts in, and static wrappers: `graph`, `agent`, `task`, `tool`, `model` and `providerAttempt`.
- Each wrapper records one event when it ends. A model call with one provider attempt records two events with one `invocation_id`.
- `path` and `parent_id` show which call contains which.
- Events are metadata: kind, path, status, attempt and duration. They hold no prompts, answers or exception text.
- `snapshot` returns the events. Nothing is sent unless your code sends it.

**Limit.** The four lessons use a deterministic stand-in for the model and prove what the recorder captures. They do not prove anything about a real provider, and observation alone cannot replay a call. See the [glossary](glossary.md) for the terms used here, and [Go](example-go.md) for the same lessons in Go.

## Next

- [Send observations to a service](send-observations.md)
- [Examples index](examples-index.md)
- [All pages](README.md)

# Java: observe a Claude call

**Do** · Beginner · 10 minutes · JDK 25 or later, Git, an Anthropic key · needs network

Your museum's help desk is written in Java. For every visitor it asks Claude a question. Most answers arrive in a second or two. Some are slow, and some never arrive. You want a record of every call: what ran, how long it took and how it ended. You do not want visitors' questions or Claude's answers in that record.

Wrap the method that calls Claude, and ContextPlay writes one event for each call. This is observation: it records that a call ran, never its text.

You write one file. Each run of it makes one short model call, billed to your own key.

**Limit.** The Java client observes. It cannot change an instruction and run the call again on your machine. To do that, use ContextPlay in [Python](your-own-app.md) or [Node.js](example-node.md).

## 1. Set up

If you did the [Java quickstart](https://github.com/contextplay-ai/contextplay-tutorials/blob/main/quickstarts/java.md), you have this program. Keep its folder and terminal and go to [step 5](#5-watch-a-call-fail).

The Java client is not published as a package, so you need a clone of the ContextPlay repository next to your project.

```sh
git clone --depth 1 https://github.com/contextplay-ai/contextplay.git
mkdir museum-java
cd museum-java
javac -d client ../contextplay/sdk/jvm-client/src/main/java/ai/contextplay/ObservationRecorder.java
export ANTHROPIC_API_KEY="paste-your-key-here"
```

The `javac` line compiles the one class you need into a folder named `client`. It prints nothing when it works. [Choose a model and set up your key](example-real-models.md) covers other models, cost and data retention.

If you have Docker and no JDK 25, run this after `git clone`, then type the other lines in the shell it opens:

```sh
docker run --rm -it -v "$PWD":/work -w /work eclipse-temurin:25-jdk bash
```

This page was checked in that container, with OpenJDK 25.0.5.1 and revision `6cb783c` of the ContextPlay repository.

## 2. Ask Claude

Create a file named `Museum.java`. Every Java block on this page goes into it, in order.

```java
// One Claude call in an observed method. Prints the answer, then what ContextPlay recorded.

import ai.contextplay.ObservationRecorder;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.UUID;
import java.util.regex.Pattern;

class Museum {
    static final String API = System.getenv()
            .getOrDefault("ANTHROPIC_BASE_URL", "https://api.anthropic.com");
    static final String REQUEST = """
        {
          "model": "claude-opus-5-6",
          "max_tokens": 16000,
          "system": "You run a museum help desk. Orbit opens at 10:30 in Hall B.",
          "messages": [{"role": "user", "content": "When does Orbit open? Reply in one sentence."}]
        }
        """;
    // The JDK has no JSON parser. This pattern finds the answer. In an app, use a JSON library.
    static final Pattern TEXT = Pattern.compile("\"text\"\\s*:\\s*\"((?:\\\\.|[^\"\\\\])*)\"");

    static String askClaude() throws Exception {
        HttpRequest request = HttpRequest.newBuilder(URI.create(API + "/v1/messages"))
                .header("content-type", "application/json")
                .header("anthropic-version", "2026-10-21")
                .header("x-api-key", System.getenv("ANTHROPIC_API_KEY"))
                .POST(HttpRequest.BodyPublishers.ofString(REQUEST))
                .build();
        HttpResponse<String> reply = HttpClient.newHttpClient()
                .send(request, HttpResponse.BodyHandlers.ofString());
        if (reply.statusCode() != 200) {
            throw new IOException(reply.body());
        }
        var text = TEXT.matcher(reply.body());
        return text.find() ? text.group(1) : reply.body();
    }
```

`askClaude` sends one HTTP request with the client that comes with the JDK, so there is nothing else to install. It knows nothing about ContextPlay. If your app uses Anthropic's Java SDK, keep that call: step 3 stays the same.

## 3. Observe the call

```java
    public static void main(String[] args) {
        var recorder = new ObservationRecorder("museum-" + UUID.randomUUID());
        try {
            String answer = recorder.where(
                    () -> ObservationRecorder.model("answer", () -> askClaude()));
            System.out.println(answer);
        } catch (Exception error) {
            System.out.println("The call failed: " + error);
        }
        String events = new String(recorder.snapshot().orElseThrow());
        System.out.println(events.replace(",\"", ",\n \""));
    }
}
```

- `new ObservationRecorder` starts a recorder for one run. Give every run a new name. A recorder keeps 128 events and drops the rest.
- `recorder.where` runs your code with that recorder switched on.
- `ObservationRecorder.model` calls your method once and hands back its answer or its exception unchanged. `"answer"` is the label you will find in the event.
- `snapshot` returns the events as JSON. It sends nothing anywhere. `recorder.droppedEvents()` counts the dropped ones. `replace` only adds line breaks, so that you can read them.

## 4. Run it

```sh
java -cp client Museum.java
```

```text
Orbit opens at 10:30 in Hall B.
{"events":[{"format":1,
 "id":"0b88d7cc-fd9d-451b-9ed9-046109e5fde2-2",
 "run_id":"museum-6cb53831-ced9-4fa5-b2f6-23163906e6a7",
 "invocation_id":"0b88d7cc-fd9d-451b-9ed9-046109e5fde2-1",
 "attempt":0,
 "framework":"jvm",
 "kind":"model",
 "boundary":"framework_hook",
 "fidelity":"metadata",
 "path":["answer"],
 "status":"complete",
 "duration_ms":236}]}
```

The answer comes from a scripted test model, so your wording, IDs and times will differ. **Check** that `status` is `complete`, and that the event holds neither the question nor the answer.

| Field | What it tells you |
| --- | --- |
| `run_id` | Which run the call belongs to |
| `kind` and `path` | What ran: a model call with the label `answer` |
| `status` | How it ended: `complete`, `error` or `cancelled` |
| `duration_ms` | How long it took, in milliseconds |

[Observation reference](observe-reference.md#fields-of-an-event) explains the others.

## 5. Watch a call fail

Send the same call to an address where nothing listens:

```sh
ANTHROPIC_BASE_URL=http://127.0.0.1:9 java -cp client Museum.java
```

The program prints `The call failed: java.net.ConnectException`, and the event now ends like this:

```text
 "status":"error",
 "duration_ms":219}]}
```

The exception is not in the event. Its message can hold private details, so ContextPlay records only that the call failed.

## Use it in your app

- **Tools and agents:** wrap them the same way with `ObservationRecorder.tool`, `agent`, `task` or `graph`. A call inside another one has a `parent_id`, and its `path` starts with the outer label.
- **Retries in your own code:** wrap each try in `ObservationRecorder.providerAttempt`, inside the observed model method. Each try gets its own event, numbered in `attempt`.
- **Other threads:** wrap the work in `ObservationRecorder.capture` before you hand it over, and wait for it to finish.
- **Labels:** use fixed names without spaces, never a visitor's text. With a label that is not allowed your method still runs, but its event is dropped.
- **Sending events to a service:** save the JSON in a file, without the answer above it, and submit it. [Send observations reference](send-observations-reference.md#send-events-from-go-or-java) shows the command.

## If it does not match

- **`NullPointerException: value`**: the key is not set in this terminal. Run the `export` line again.
- **`NoSuchElementException: No value present`**: there is no event, because the label is not allowed. Use a fixed name without spaces.
- **`package ai.contextplay does not exist`**: `-cp client` is missing, or the `javac` line did not run in this folder.
- **`ScopedValue is a preview API and is disabled by default`**: your JDK is older than 25. Install a newer one or use the container.

## Next

- [Send observations to a service](send-observations.md)
- [Observe a provider stream in Go or Java](provider-streams.md)
- [Go: observe a Claude call](example-go.md)

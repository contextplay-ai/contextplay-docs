# Go: observe a museum help desk

**Beginner** · 30 minutes · Go 1.22 or later, or Docker; Git; uv · offline

A visitor asks when the Orbit exhibit opens. A researcher reads the museum catalog, and a guide answers **Today: Orbit opens at 10:30 in Hall B.** The program is ordinary Go. Which of its functions ran, in what order, and what did ContextPlay record about each one?

Everything on this page runs on your machine with synthetic data and a deterministic stand-in for the model. There is no server, account or model key. The clone, and the first download of a Docker image if you use Docker, are the steps that use the network.

## What you will do

- Learn what the Go client does: it records observation, and it can call a ContextPlay service. It does not edit or replay on your machine.
- Run the `prompt` lesson and read both recorded events field by field.
- Read `examples/go/main.go` section by section and see the three calls that add ContextPlay to a Go function.
- Run the `team` lesson and see **catalog_reads: 1**, **messages_staged: 1** and seven events.
- Write your own small program that observes a retried model call: attempt 1 **error**, attempt 2 **complete**.
- Learn where editing happens instead.

## Before you begin

### What the Go client is

The Go module `contextplay.dev/sdk/go-client` has two parts.

| Part | What it does | Used on this page |
| --- | --- | --- |
| Observation recorder | Records metadata about functions you wrap: which ran, in what order, how each ended | Yes |
| Remote client | Sends requests to a ContextPlay service over HTTP | No. It needs a running service |

Observation records metadata about calls. It does not record prompts or answers. The Go client has no local replay: it cannot change the context of a call and run it again on your machine. Step 6 says where that happens.

### Get the code

The example program imports the Go client from the core repository, and there is no published module to download. Clone core with its submodules. A submodule is another repository checked out inside this one. Core mounts the examples repository at `examples/`.

Run this from the directory where you keep your checkouts.

```sh
git clone --recurse-submodules https://github.com/contextplay-ai/contextplay.git
cd contextplay/sdk/go-client
```

Run every command on this page from `contextplay/sdk/go-client`. That directory is the Go module, so `go run` can resolve the import from there.

### Choose how to run Go

The commands on this page use a shell function named `gorun`, so the same command works with a local Go toolchain or with Docker. Define it once in your shell. Pick one of the two blocks.

If you have Docker and no Go toolchain, use this block. It is how every command on this page was run, with Go 1.22.12 inside the official `golang:1.22` image.

```sh
gorun() { docker run --rm --network none -v "$PWD/../..":/w -w /w/sdk/go-client -e GOPROXY=off -e GOWORK=off golang:1.22 go run "$@"; }
```

| Part | Meaning |
| --- | --- |
| `--rm` | Remove the container when the command ends |
| `--network none` | Give the container no network. The run is offline by construction |
| `-v "$PWD/../..":/w` | Mount the core checkout, two levels up, at `/w` inside the container |
| `-w /w/sdk/go-client` | Start in the Go module directory |
| `-e GOPROXY=off` | Stop Go from downloading modules. The client needs the standard library and nothing else |
| `-e GOWORK=off` | Ignore any `go.work` file in a parent directory, so Go uses this module alone |

If you have Go 1.22 or later installed, use this block instead.

**Not verified here.** This native form was not run, because the machine these pages were written on has no Go toolchain; the same `go run` command with the same two variables ran inside the `golang:1.22` container.

```sh
gorun() { GOPROXY=off GOWORK=off go run "$@"; }
```

### Add a small formatter

The program prints one long line of JSON. Two helpers make it readable. The first is a function that runs Python 3.13 through uv without creating a project.

```sh
pyr() { uv run --no-project --python 3.13 python "$@"; }
```

The second is a short script that prints one line for each event. Create it in the core checkout's `tmp` directory, which Git ignores.

```sh
mkdir -p ../../tmp
cat > ../../tmp/events.py <<'EOF'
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

The script reads JSON from standard input. It prints every top-level field except `events`, then a table with one row for each event. You will use it from step 3.

## 1. Run the smallest lesson

The example has four lessons. Start with `prompt`: one model call that answers from a fact it is given. `python -m json.tool` formats the JSON so you can read it.

```sh
gorun ../../examples/go/main.go prompt | pyr -m json.tool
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
            "id": "go-<recorder id>-2",
            "run_id": "museum-<run id>",
            "invocation_id": "go-<recorder id>-1",
            "attempt": 1,
            "framework": "go",
            "kind": "provider",
            "boundary": "client_request",
            "fidelity": "metadata",
            "path": [
                "answer"
            ],
            "status": "complete",
            "duration_ms": 0
        },
        {
            "format": 1,
            "id": "go-<recorder id>-3",
            "run_id": "museum-<run id>",
            "invocation_id": "go-<recorder id>-1",
            "attempt": 0,
            "framework": "go",
            "kind": "model",
            "boundary": "framework_hook",
            "fidelity": "metadata",
            "path": [
                "answer"
            ],
            "status": "complete",
            "duration_ms": 0
        }
    ]
}
```

![Terminal showing this command and its output](screenshots/term-76b61354df49.png)

`<recorder id>` is 32 random hexadecimal characters and `<run id>` is a timestamp. Both change on every run.

What this shows. The first four fields come from the program.

| Field | Meaning |
| --- | --- |
| `lesson` | The lesson you chose |
| `answer` | What the app answered. **Today:** is part of the app's normal answer here. Nothing was edited |
| `catalog_reads` | How many times the app read its catalog. This lesson is given the fact, so 0 |
| `messages_staged` | How many messages the app prepared to send. A staged message is held in memory and not sent. 0 in this lesson |

The `events` array comes from ContextPlay. One model call produced two events. Each event has the same fields.

| Field | Meaning |
| --- | --- |
| `format` | The event format version |
| `id` | The ID of this event. It ends in a counter: `2`, then `3` |
| `run_id` | The run this event belongs to. The program made it from the current time |
| `invocation_id` | The ID of the function call the event describes. Both events share one, ending in `1`: they describe the same model call |
| `attempt` | `1` on the provider event: the first try at reaching the provider. `0` on events that are not provider attempts |
| `framework` | Always `go` for this client |
| `kind` | What was wrapped. `model` is the model call as the app sees it. `provider` is one attempt to reach the model provider inside that call |
| `boundary` | Where the event was recorded. `framework_hook` is the wrapped function. `client_request` is the provider attempt |
| `fidelity` | `metadata`: the event holds no prompt, no answer and no digest of the request |
| `path` | The labels of the wrapped functions from the outside in. Here one label, `answer` |
| `status` | How the call ended: `complete`, `error` or `cancelled`. A streamed provider attempt can also end as `incomplete` |
| `duration_ms` | How long the call took, in whole milliseconds. The stand-in model returns at once, so 0 |

The provider event comes first because events are recorded when a call ends, and the provider attempt ends before the model call that contains it.

## 2. Read the program

Open `../../examples/go/main.go` in an editor. It is 150 lines. This step walks through it in six parts.

### The import and the data

```go
import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"strings"
	"time"

	cp "contextplay.dev/sdk/go-client"
)

const orbitFact = "Orbit opens at 10:30 in Hall B."

type museum struct {
	catalog      map[string]string
	catalogReads int
	staged       string
}

type lessonResult struct {
	Lesson         string          `json:"lesson"`
	Answer         string          `json:"answer"`
	CatalogReads   int             `json:"catalog_reads"`
	MessagesStaged int             `json:"messages_staged"`
	Events         json.RawMessage `json:"events"`
}
```

- `cp "contextplay.dev/sdk/go-client"` imports the ContextPlay Go client under the short name `cp`. Every other import is the Go standard library.
- `orbitFact` is the one synthetic fact in the example.
- `museum` is the app's state: a catalog, a count of catalog reads, and one staged message.
- `lessonResult` is what the program prints. Its `json` tags are the field names you saw in step 1. `Events` is `json.RawMessage`, so the events are copied into the output as they are.

### The model stand-in, where ContextPlay wraps a call

Jump to the end of the file. This is the part that matters most.

```go
func research(ctx context.Context, fact string) (string, error) {
	return localModel(ctx, "research", func() string {
		return strings.TrimSpace(fact)
	})
}

func writeAnswer(ctx context.Context, fact string) (string, error) {
	return localModel(ctx, "answer", func() string {
		return "Today: " + fact
	})
}

// Each lesson supplies a deterministic stand-in for one provider attempt.
func localModel(ctx context.Context, name string, respond func() string) (string, error) {
	return cp.Observe(ctx, cp.ObservationModel, name, func(ctx context.Context) (string, error) {
		return cp.ObserveProvider(ctx, func(context.Context) (string, error) {
			return respond(), nil
		})
	})
}
```

- `research` and `writeAnswer` are the two model calls of the app. Each passes a label and a function to `localModel`. `writeAnswer` returns `"Today: " + fact`, which is where the answer's first word comes from.
- `localModel` is the integration. `cp.Observe(ctx, cp.ObservationModel, name, callback)` runs `callback` once and records one event of kind `model` with the label `name`. It returns whatever `callback` returns.
- Inside it, `cp.ObserveProvider(ctx, callback)` marks one attempt to reach the provider. It records one event of kind `provider`. A real app would make its HTTP request to the model provider inside this callback. Here the callback returns a fixed string.
- The `ctx` that `cp.Observe` passes to its callback carries the current position in the call tree. Pass it on to nested calls. That is how `ObserveProvider` knows which model call it belongs to.

These two wrappers explain step 1: one `Observe` and one `ObserveProvider` gave two events with one `invocation_id`.

### The tool and the two agents

```go
func (session *museum) readCatalog(ctx context.Context) (string, error) {
	return cp.Observe(ctx, cp.ObservationTool, "catalog", func(context.Context) (string, error) {
		session.catalogReads++
		return session.catalog["Orbit"], nil
	})
}

func (session *museum) team(ctx context.Context) (string, error) {
	fact, err := cp.Observe(ctx, cp.ObservationAgent, "researcher", func(ctx context.Context) (string, error) {
		fact, err := session.readCatalog(ctx)
		if err != nil {
			return "", err
		}
		return research(ctx, fact)
	})
	if err != nil {
		return "", err
	}
	return cp.Observe(ctx, cp.ObservationAgent, "guide", func(ctx context.Context) (string, error) {
		answer, err := writeAnswer(ctx, fact)
		if err != nil {
			return "", err
		}
		if session.staged != "" {
			return "", errors.New("a message is already staged")
		}
		session.staged = answer
		return answer, nil
	})
}
```

- `readCatalog` is a tool: a function the app runs to fetch data. It is wrapped with the kind `cp.ObservationTool` and the label `catalog`. It counts each read.
- `team` wraps two agents with the kind `cp.ObservationAgent`. An agent here is a named part of the app that does several things.
- The `researcher` agent reads the catalog, then calls the `research` model. Both calls receive the agent's `ctx`, so their events have the path `researcher > catalog` and `researcher > research`.
- The `guide` agent calls the `answer` model, then stores the answer in `session.staged`. That is the staged message. Nothing sends it.
- The kinds available are `ObservationGraph`, `ObservationAgent`, `ObservationTask`, `ObservationTool` and `ObservationModel`.

### Starting a run and choosing a lesson

```go
func run(args []string) (lessonResult, error) {
	lesson := "team"
	if len(args) > 1 {
		return lessonResult{}, errors.New("usage: main.go [prompt|chain|tools|team]")
	}
	if len(args) == 1 {
		lesson = args[0]
	}
	runID := fmt.Sprintf("museum-%d", time.Now().UnixNano())
	observation, err := cp.NewObservationRun(runID, cp.ObservationLimits{})
	if err != nil {
		return lessonResult{}, err
	}
	ctx := observation.Context(context.Background())
	session := museum{catalog: map[string]string{"Orbit": orbitFact}}
	var answer string
	switch lesson {
	case "prompt":
		answer, err = writeAnswer(ctx, orbitFact)
	case "chain":
		var fact string
		fact, err = research(ctx, orbitFact)
		if err == nil {
			answer, err = writeAnswer(ctx, fact)
		}
	case "tools":
		var fact string
		fact, err = session.readCatalog(ctx)
		if err == nil {
			answer, err = writeAnswer(ctx, fact)
		}
	case "team":
		answer, err = session.team(ctx)
	default:
		return lessonResult{}, errors.New("choose prompt, chain, tools, or team")
	}
	if err != nil {
		return lessonResult{}, err
	}
```

- The lesson defaults to `team`. One argument picks another lesson. Two arguments are an error.
- `cp.NewObservationRun(runID, cp.ObservationLimits{})` creates the recorder for one run. The run ID must be fresh and must not contain anything sensitive. Empty limits mean the defaults: at most 128 events and 256 KiB of JSON for the run.
- `observation.Context(context.Background())` returns a `ctx` that carries the recorder. Every wrapper that receives this `ctx`, or a child of it, records into this run. A wrapper that receives a context without a recorder runs its callback and records nothing.
- The `switch` is the four lessons. `prompt` is one model call. `chain` is two model calls in sequence. `tools` is a catalog read, then a model call. `team` is the two agents.

### Taking the snapshot

```go
	batch, loss := observation.Snapshot()
	if len(batch) == 0 || loss != (cp.ObservationLoss{}) {
		return lessonResult{}, errors.New("museum observation is incomplete")
	}
	var snapshot struct {
		Events json.RawMessage `json:"events"`
	}
	if err := json.Unmarshal(batch, &snapshot); err != nil {
		return lessonResult{}, err
	}
	result := lessonResult{Lesson: lesson, Answer: answer, CatalogReads: session.catalogReads, Events: snapshot.Events}
	if session.staged != "" {
		result.MessagesStaged = 1
	}
	return result, nil
}
```

- `observation.Snapshot()` returns the recorded events as JSON bytes, in the form `{"events":[...]}`, and a loss report. It does not send anything and it does not empty the recorder.
- `cp.ObservationLoss` counts events that were dropped: for an invalid label, for the event limit, or for the byte limit. The program treats any loss as a failure.
- The rest copies the `events` array into the result next to the app's own fields.

### The entry point

```go
func main() {
	result, err := run(os.Args[1:])
	if err == nil {
		err = json.NewEncoder(os.Stdout).Encode(result)
	}
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
```

- `main` passes the command-line arguments to `run`.
- If `run` succeeds, `main` writes the result to standard output as one line of JSON.
- If either step fails, it prints the error to standard error and exits with status 1. The section "Ask for a lesson that does not exist" shows that path.

The program makes no HTTP request. The snapshot stays in memory until the program prints it.

## 3. Run the team lesson

Now run the largest lesson and read it with the `events.py` script.

```sh
gorun ../../examples/go/main.go team | pyr ../../tmp/events.py
```

```text
lesson: team
answer: Today: Orbit opens at 10:30 in Hall B.
catalog_reads: 1
messages_staged: 1
id call parent kind     attempt status     boundary       path
3  2    1      tool     0       complete   framework_hook researcher > catalog
5  4    1      provider 1       complete   client_request researcher > research
6  4    1      model    0       complete   framework_hook researcher > research
7  1    -      agent    0       complete   framework_hook researcher
a  9    8      provider 1       complete   client_request guide > answer
b  9    8      model    0       complete   framework_hook guide > answer
c  8    -      agent    0       complete   framework_hook guide
```

![Terminal showing this command and its output](screenshots/term-60d502b30a66.png)

What this shows. The first four lines are the app's fields. The researcher read the catalog once, and the guide staged one message.

The table has seven events. The script shows the counter at the end of each ID and hides the random part.

| Column | Field in the event | Meaning |
| --- | --- | --- |
| `id` | `id` | The event's counter. Counters are written in base 36, so `a`, `b` and `c` follow `9` |
| `call` | `invocation_id` | The function call the event describes |
| `parent` | `parent_id` | The call that contains this one. `-` means none |
| `kind`, `attempt`, `status`, `boundary` | The same fields | As in step 1 |
| `path` | `path` | The labels from the outside in |

Read the rows against the code in step 2.

- Rows `3` to `7` are the researcher. The agent is call `1`. The catalog tool, call `2`, and the `research` model, call `4`, both have parent `1`.
- Rows `a` to `c` are the guide. The agent is call `8`. The `answer` model, call `9`, has parent `8`.
- Each model call has two rows with the same `call` value: its provider attempt and the model call itself.
- An agent's row comes after the rows of everything inside it, because an event is recorded when its call ends.

## 4. Run the two middle lessons

```sh
gorun ../../examples/go/main.go chain | pyr ../../tmp/events.py
```

```text
lesson: chain
answer: Today: Orbit opens at 10:30 in Hall B.
catalog_reads: 0
messages_staged: 0
id call parent kind     attempt status     boundary       path
2  1    -      provider 1       complete   client_request research
3  1    -      model    0       complete   framework_hook research
5  4    -      provider 1       complete   client_request answer
6  4    -      model    0       complete   framework_hook answer
```

![Terminal showing this command and its output](screenshots/term-92043c2808c4.png)

```sh
gorun ../../examples/go/main.go tools | pyr ../../tmp/events.py
```

```text
lesson: tools
answer: Today: Orbit opens at 10:30 in Hall B.
catalog_reads: 1
messages_staged: 0
id call parent kind     attempt status     boundary       path
2  1    -      tool     0       complete   framework_hook catalog
4  3    -      provider 1       complete   client_request answer
5  3    -      model    0       complete   framework_hook answer
```

![Terminal showing this command and its output](screenshots/term-9a1d9b32ba8e.png)

What this shows. `chain` runs two model calls, `research` then `answer`, with no agent around them, so no row has a parent. `tools` reads the catalog once and then answers. All four lessons give the same answer.

| Lesson | What the app does | Catalog reads | Messages staged | Events |
| --- | --- | ---: | ---: | ---: |
| `prompt` | answer | 0 | 0 | 2 |
| `chain` | research, then answer | 0 | 0 | 4 |
| `tools` | catalog, then answer | 1 | 0 | 3 |
| `team` | researcher (catalog, research), then guide (answer) | 1 | 1 | 7 |

## 5. Observe your own function

The example always succeeds. This step writes a small program of your own that observes a model call whose first provider attempt fails, and a tool whose label is not valid.

Create the file in the core checkout's `tmp` directory, which Git ignores.

```sh
mkdir -p ../../tmp/tide
cat > ../../tmp/tide/main.go <<'EOF'
// Observe one retried model call and one rejected label. Synthetic data, offline.
package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"

	cp "contextplay.dev/sdk/go-client"
)

func main() {
	// At most eight events for this run. Zero fields would mean the defaults.
	run, err := cp.NewObservationRun("tide-board-1", cp.ObservationLimits{MaxEvents: 8})
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	ctx := run.Context(context.Background())

	// A stand-in provider that fails once, then answers.
	calls := 0
	provider := func(context.Context) (string, error) {
		calls++
		if calls == 1 {
			return "", errors.New("synthetic timeout")
		}
		return "Open at 06:40", nil
	}

	answer, err := cp.Observe(ctx, cp.ObservationModel, "writer", func(ctx context.Context) (string, error) {
		answer, err := cp.ObserveProvider(ctx, provider)
		if err != nil {
			// The application decides to retry. Each attempt is observed.
			answer, err = cp.ObserveProvider(ctx, provider)
		}
		return answer, err
	})
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}

	// A label with a space is not valid. The callback still runs. Its event is dropped.
	table, _ := cp.Observe(ctx, cp.ObservationTool, "tide table", func(context.Context) (string, error) {
		return "06:40", nil
	})

	batch, loss := run.Snapshot()
	var snapshot struct {
		Events json.RawMessage `json:"events"`
	}
	if err := json.Unmarshal(batch, &snapshot); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	json.NewEncoder(os.Stdout).Encode(map[string]any{
		"answer": answer, "table": table, "dropped_invalid": loss.Invalid, "events": snapshot.Events,
	})
}
EOF
gorun ../../tmp/tide/main.go | pyr ../../tmp/events.py
```

```text
answer: Open at 06:40
dropped_invalid: 1
table: 06:40
id call parent kind     attempt status     boundary       path
2  1    -      provider 1       error      client_request writer
3  1    -      provider 2       complete   client_request writer
4  1    -      model    0       complete   framework_hook writer
```

![Terminal showing this command and its output](screenshots/term-e07119cbb2c4.png)

What this shows.

- The model call `writer` has two provider rows. Attempt `1` ended with **error**. Attempt `2` ended with **complete**. The client numbers attempts in the order they start. Your code decides whether to retry.
- The model call itself ended with `complete`, because your callback returned no error after the retry.
- The text of the error, `synthetic timeout`, is not in any event. Events hold a status, not a message.
- `table: 06:40` shows the tool callback ran and returned its value. `dropped_invalid: 1` shows its event was dropped: a label may hold letters, digits and the characters `. _ : / @ -`, and must start with a letter or digit. Observation never stops your function from running.
- `cp.ObservationLimits{MaxEvents: 8}` lowered the event limit for this run. Three events fit.

Use the same three calls in your own app: `NewObservationRun` once for each run, `Observe` around each function you want to see, and `ObserveProvider` around each real provider request inside a model callback. Use fixed labels from your code. Never put request text in a label.

## 6. Where editing happens instead

Observation tells you which calls ran. It does not let you change one. An edit is a change to the context of one call. Replay runs the call again with the edit applied, as a baseline arm without the edit and a candidate arm with it.

The events on this page hold no prompt text, no tool results, no answers and no request digests. Observation never enables replay by itself: replay needs approved inputs and a way to rebuild the call, and these events carry neither.

| Route | Where it runs | From Go |
| --- | --- | --- |
| Node.js SDK | Your machine | Not from Go. See [Node.js](example-node.md) for local replay with plain functions |
| Python SDK | Your machine | Not from Go. See the [examples index](examples-index.md) |
| A workflow registered on a ContextPlay service | The service | The remote client's `PlanWorkflow` and `RunWorkflow` methods |

The remote client also has `ObserveWorkflow`, which uploads a snapshot such as the ones on this page, and `ObservedGraph`, which reads back the graph the service built from it. Uploading is always an explicit call in your code.

**Limit.** This page does not run the service route. It needs a running service, a project and a bearer token with the right permissions.

## Try it yourself

### Observe a streamed answer

A second example, `examples/go/stream/main.go`, observes a model that returns its answer in chunks. Run its `complete` mode, then its `gap` mode, where the provider skips a sequence number.

```sh
gorun ../../examples/go/stream/main.go complete | pyr ../../tmp/events.py
```

```text
id call parent kind     attempt status     boundary       path
2  1    -      provider 1       complete   client_request answer  stream={"chunks":3,"sequence_ok":true,"final_seen":true,"exhausted":true}
3  1    -      model    0       complete   framework_hook answer
```

![Terminal showing this command and its output](screenshots/term-6cfed7e64358.png)

```sh
gorun ../../examples/go/stream/main.go gap | pyr ../../tmp/events.py
```

```text
id call parent kind     attempt status     boundary       path
2  1    -      provider 1       incomplete client_request answer  stream={"chunks":3,"sequence_ok":false,"final_seen":true,"exhausted":true}
3  1    -      model    0       complete   framework_hook answer
```

![Terminal showing this command and its output](screenshots/term-9ca6bd3369c7.png)

The provider event has an extra `stream` object: how many chunks arrived, whether their sequence numbers were contiguous, whether a final marker was seen, and whether the stream reached its end. With a gap, `sequence_ok` is `false` and the status is **incomplete**. No chunk content is recorded. [Streaming capture](example-streaming.md) covers the same idea in Python and Node.js.

### Ask for a lesson that does not exist

```sh
gorun ../../examples/go/main.go guide
```

```text
choose prompt, chain, tools, or team
exit status 1
```

![Terminal showing this command and its output](screenshots/term-ba26ca1e6bcc.png)

The program checks the lesson name before it runs anything.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `choose prompt, chain, tools, or team` | The lesson name is misspelled | Use one of the four names, or give no name to run `team` |
| `usage: main.go [prompt\|chain\|tools\|team]` | More than one argument after the file name | Pass one lesson name |
| `no required module provides package contextplay.dev/sdk/go-client: go.mod file not found in current directory or any parent directory` | `go run` was started outside `sdk/go-client` | Change to `contextplay/sdk/go-client` and use the path `../../examples/go/main.go` |
| `stat ../../examples/go/main.go: no such file or directory` | You are not in `sdk/go-client`, or core was cloned without submodules and `examples/` is empty | Clone again with `--recurse-submodules` |
| `pyr: command not found` | The `pyr` function is not defined in this shell | Run the `pyr` block from "Add a small formatter" again |
| `gorun: command not found` | The `gorun` function is not defined in this shell. Functions do not carry over to a new terminal | Run one `gorun` block from "Choose how to run Go" again |

For other problems, see [troubleshooting](troubleshooting.md).

## What you learned

- The Go client records observation and can call a service. It does not edit or replay locally.
- Three calls add observation to Go code: `NewObservationRun`, `Observe` and `ObserveProvider`. The `ctx` carries the recorder and the call tree.
- Each wrapped function records one event when it ends. A model call with one provider attempt records two events with one `invocation_id`.
- `path` and `parent_id` show which call contains which.
- Events are metadata: kind, path, status, attempt and duration. They hold no prompts, answers or error text.
- `Snapshot` returns the events and a loss report. Nothing is sent unless your code sends it.

**Limit.** The four lessons use a deterministic stand-in for the model and prove what the recorder captures. They do not prove anything about a real provider, and observation alone cannot replay a call. See the [glossary](glossary.md) for the terms used here, and [Java](example-java.md) for the same lessons on the JVM.

## Next

- [Send observations to a service](send-observations.md)
- [Examples index](examples-index.md)
- [All pages](README.md)

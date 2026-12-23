# Go: observe a Claude call

**Do** · Beginner · 10 minutes · Go 1.25 or later, Git, an Anthropic key · needs network

Your museum's help desk is written in Go. For every visitor it asks Claude a question. Most answers arrive in a second or two. Some are slow, and some never arrive. You want a record of every call: what ran, how long it took and how it ended. You do not want visitors' questions or Claude's answers in that record.

Wrap the function that calls Claude, and ContextPlay writes one event for each call. This is observation: it records that a call ran, never its text.

You write one file. Each run of it makes one short model call, billed to your own key.

**Limit.** The Go client observes. It cannot change an instruction and run the call again on your machine. To do that, use ContextPlay in [Python](your-own-app.md) or [Node.js](example-node.md).

## 1. Set up

If you did the [Go quickstart](https://github.com/contextplay-ai/contextplay-tutorials/blob/main/quickstarts/go.md), you have this program. Keep its folder and terminal and go to [step 5](#5-watch-a-call-fail).

The Go client is not published as a module, so you need a clone of the ContextPlay repository next to your project.

```sh
git clone --depth 1 https://github.com/contextplay-ai/contextplay.git
mkdir museum-go
cd museum-go
go mod init museum
go mod edit -replace contextplay.dev/sdk/go-client=../contextplay/sdk/go-client
go get contextplay.dev/sdk/go-client github.com/anthropics/anthropic-sdk-go/v2@v2.25.0
export ANTHROPIC_API_KEY="paste-your-key-here"
```

The `-replace` line tells Go to take the client from your clone. [Choose a model and set up your key](example-real-models.md) covers other models, cost and data retention.

If you have Docker and no Go, run this after `git clone`, then type the other lines in the shell it opens:

```sh
docker run --rm -it -v "$PWD":/work -w /work golang:1.25-alpine sh
```

This page was checked in that container, with Go 1.25.14 and revision `6cb783c` of the ContextPlay repository.

## 2. Ask Claude

Create a file named `main.go`. Every Go block on this page goes into it, in order.

```go
// One Claude call in an observed function. Prints the answer, then what ContextPlay recorded.
package main

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"log"
	"math/rand/v2"

	contextplay "contextplay.dev/sdk/go-client"
	"github.com/anthropics/anthropic-sdk-go/v2"
)

const instruction = "You run a museum help desk. " +
	"Orbit opens at 10:30 in Hall B. Reply in one sentence."

func askClaude(ctx context.Context, question string) (string, error) {
	client := anthropic.NewClient()
	reply, err := client.Messages.New(ctx, anthropic.MessageNewParams{
		Model:     "claude-opus-5-6",
		MaxTokens: 16000,
		System:    []anthropic.TextBlockParam{{Text: instruction}},
		Messages: []anthropic.MessageParam{
			anthropic.NewUserMessage(anthropic.NewTextBlock(question)),
		},
	})
	if err != nil {
		return "", err
	}
	answer := ""
	for _, block := range reply.Content {
		if text, ok := block.AsAny().(anthropic.TextBlock); ok {
			answer += text.Text
		}
	}
	return answer, nil
}
```

`askClaude` is ordinary code with Anthropic's Go SDK. It knows nothing about ContextPlay.

## 3. Observe the call

```go
func main() {
	name := fmt.Sprintf("museum-%d", rand.Uint64())
	run, err := contextplay.NewObservationRun(name, contextplay.ObservationLimits{})
	if err != nil {
		log.Fatal(err)
	}

	ctx := run.Context(context.Background())
	answer, err := contextplay.Observe(ctx, contextplay.ObservationModel, "answer",
		func(ctx context.Context) (string, error) {
			return askClaude(ctx, "When does Orbit open?")
		})
	if err != nil {
		answer = "The call failed: " + err.Error()
	}
	fmt.Println(answer)

	events, _ := run.Snapshot()
	var pretty bytes.Buffer
	json.Indent(&pretty, events, "", "  ")
	fmt.Println(&pretty)
}
```

- `NewObservationRun` starts a recorder for one run. Give every run a new name. A recorder keeps 128 events and drops the rest.
- `run.Context` puts the recorder into a context. Pass that context on to what you want to observe.
- `Observe` calls your function once and hands back its answer or its error unchanged. `"answer"` is the label you will find in the event.
- `Snapshot` returns the events as JSON. It sends nothing anywhere. Its second value counts the dropped events.

## 4. Run it

```sh
go run .
```

```text
Orbit opens at 10:30 in Hall B.
{
  "events": [
    {
      "format": 1,
      "id": "go-78762fd2df6bd0128b41d311ca439ba7-2",
      "run_id": "museum-8111973953043726754",
      "invocation_id": "go-78762fd2df6bd0128b41d311ca439ba7-1",
      "attempt": 0,
      "framework": "go",
      "kind": "model",
      "boundary": "framework_hook",
      "fidelity": "metadata",
      "path": [
        "answer"
      ],
      "status": "complete",
      "duration_ms": 4
    }
  ]
}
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
ANTHROPIC_BASE_URL=http://127.0.0.1:9 go run .
```

The program prints `The call failed:` with the reason, and the event now ends like this:

```text
      "status": "error",
      "duration_ms": 1407
```

The reason is not in the event. Error messages can hold private details, so ContextPlay records only that the call failed.

## Use it in your app

- **Tools and agents:** wrap them the same way with `ObservationTool`, `ObservationAgent`, `ObservationTask` or `ObservationGraph`. Pass on the context your function receives. The inner event then has a `parent_id`, and its `path` starts with the outer label.
- **Retries in your own code:** wrap each try in `contextplay.ObserveProvider`, inside the observed model function. Each try gets its own event, numbered in `attempt`.
- **Labels:** use fixed names without spaces, never a visitor's text. With a label that is not allowed your function still runs, but its event is dropped.
- **Sending events to a service:** save the JSON in a file, without the answer above it, and submit it. [Send observations reference](send-observations-reference.md#send-events-from-go-or-java) shows the command.

## If it does not match

- **`no Anthropic credentials found`**: the key is not set in this terminal. Run the `export` line again.
- **`no required module provides package contextplay.dev/sdk/go-client`**: run the `go mod edit` and `go get` lines in this folder.
- **`requires go >= 1.25`**: your Go is older. Install a newer one or use the container.

## Next

- [Send observations to a service](send-observations.md)
- [Observe a provider stream in Go or Java](provider-streams.md)
- [Java: observe a Claude call](example-java.md)

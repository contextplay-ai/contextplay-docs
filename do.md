# Do

**Do** · index · one task per page

You have a task. Find it below and open one page. Every page names what you need at the top and gives a command to run and the output to expect. The examples use synthetic data and run offline unless the page says otherwise.

New to ContextPlay? Start with [lesson 1](start-here.md) first.

Most pages here start from the same one-time install: [Set up once](setup.md).

## Add it to your app

| Task | Page |
| --- | --- |
| Add ContextPlay to the app you already have | [Your own app](your-own-app.md) |
| Describe your app in `replay.yaml` so the tools can replay it | [Write a replay profile](profiles.md) |

## Observe and replay

| Task | Page |
| --- | --- |
| Count the model and tool calls an app makes, without recording its text | [Observe an app](observe.md) |
| Change the wording of one call and compare the answers | [Replay one call](replay-one-call.md) |
| Run the same edit through the whole app | [Replay a whole workflow](replay-workflow.md) |
| Capture what one step passed to the next and replay from that point | [Save a handoff and replay from it](saved-inputs.md) |

## Build the five workflows in your framework

Each framework has the same five workflows, one page each: a simple prompt, RAG, one agent with one tool, one agent with several tools, and several agents with several tools. Every page shows the full source, explains it step by step and marks the lines ContextPlay adds.

| Framework | Start at |
| --- | --- |
| Plain Python | [Plain Python](example-python.md) |
| LangGraph | [LangGraph](example-langgraph.md) |
| LangChain | [LangChain](example-langchain.md) |
| Deep Agents | [Deep Agents](example-deepagents.md) |
| Google ADK | [Google ADK](example-adk.md) |
| CrewAI | [CrewAI](example-crewai.md) |
| Node.js | [Node.js](example-node.md) |

The [examples index](examples-index.md) links every workflow page in one table.

| Other cases | Page |
| --- | --- |
| Observe a Go app | [Go](example-go.md) |
| Observe a Java app | [Java](example-java.md) |
| Follow a model stream chunk by chunk | [Streaming capture](example-streaming.md) |
| Use a real model with your own OpenAI or Claude key | [Real models](example-real-models.md) |

## Use the command line and the Studio

| Task | Page |
| --- | --- |
| Create a workspace and replay from the command line | [CLI workspace](cli-workspace.md) |
| Score an edit over a set of cases | [Evaluate an edit](cli-evaluate.md) |
| Release an approved edit, then roll it back | [Release and roll back](cli-release.md) |
| Do the same work in the browser | [Studio tour](studio.md) |
| Register, test and release your own workflow | [Your own workflow on the platform](platform-workflows.md) |

## Work as a team

| Task | Page |
| --- | --- |
| Run a shared service on one machine | [Team service](team-service.md) |
| Report your app's calls to that service | [Send observations](send-observations.md) |

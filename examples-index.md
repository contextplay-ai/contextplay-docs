# Examples index

**Beginner** · reference · nothing to install

You know which framework your app uses, or which kind of app you are building. This page takes you straight to a worked example of it.

Every example on these pages shows the full source, explains it step by step, shows the exact lines that add ContextPlay, and then compares one edit. All of them run offline with a stand-in model and synthetic data.

## Five kinds of app in every framework

Each framework page builds the same five kinds of app, from simple to advanced.

| Example | Kind of app | What it teaches |
| ---: | --- | --- |
| 1 | Simple prompt | One model call. Where the context lives and how one edit changes the answer |
| 2 | RAG | Retrieve text, then answer from it. The retrieved text is context too |
| 3 | One agent, one tool | What observation records about a tool call |
| 4 | One agent, several tools | Editing the call that chooses a tool, and the call that writes the answer |
| 5 | Several agents, several tools | The handoff between agents, and which agent's call you edit |

| Framework | 1. Simple prompt | 2. RAG | 3. One tool | 4. Several tools | 5. Several agents |
| --- | --- | --- | --- | --- | --- |
| [Plain Python](example-python.md) | [Example 1](example-python.md#1-simple-prompt-one-model-call) | [Example 2](example-python.md#2-retrieval-find-a-note-then-answer-from-it) | [Example 3](example-python.md#3-one-agent-with-one-tool) | [Example 4](example-python.md#4-one-agent-with-two-tools) | [Example 5](example-python.md#5-two-agents-with-tools) |
| [LangGraph](example-langgraph.md) | [Example 1](example-langgraph.md#1-simple-prompt-one-model-call) | [Example 2](example-langgraph.md#2-rag-retrieve-notes-then-answer) | [Example 3](example-langgraph.md#3-one-agent-with-one-tool) | [Example 4](example-langgraph.md#4-one-agent-with-three-tools) | [Example 5](example-langgraph.md#5-two-agents-with-four-tools) |
| [LangChain](example-langchain.md) | [Example 1](example-langchain.md#1-simple-prompt-one-model-call) | [Example 2](example-langchain.md#2-rag-answer-from-retrieved-notes) | [Example 3](example-langchain.md#3-one-agent-with-one-tool) | [Example 4](example-langchain.md#4-one-agent-with-two-tools) | [Example 5](example-langchain.md#5-two-agents-with-four-tools) |
| [Deep Agents](example-deepagents.md) | [Example 1](example-deepagents.md#1-simple-prompt-one-model-call) | [Example 2](example-deepagents.md#2-rag-answer-from-retrieved-text) | [Example 3](example-deepagents.md#3-single-agent-with-a-single-tool) | [Example 4](example-deepagents.md#4-single-agent-with-multiple-tools) | [Example 5](example-deepagents.md#5-multiple-agents-with-multiple-tools) |
| [Google ADK](example-adk.md) | [Example 1](example-adk.md#1-simple-prompt-one-agent-one-model-call) | [Example 2](example-adk.md#2-retrieval-answer-from-passages-found-in-a-manual) | [Example 3](example-adk.md#3-single-agent-with-a-single-tool) | [Example 4](example-adk.md#4-single-agent-with-multiple-tools) | [Example 5](example-adk.md#5-multiple-agents-with-multiple-tools) |
| [CrewAI](example-crewai.md) | [Example 1](example-crewai.md#1-simple-prompt-one-agent-one-task) | [Example 2](example-crewai.md#2-retrieval-answer-from-passages-found-in-a-handbook) | [Example 3](example-crewai.md#3-single-agent-with-a-single-tool) | [Example 4](example-crewai.md#4-single-agent-with-multiple-tools) | [Example 5](example-crewai.md#5-multiple-agents-with-multiple-tools) |
| [Node.js](example-node.md) | [Example 1](example-node.md#example-1-a-single-prompt) | [Example 2](example-node.md#example-2-retrieval-before-the-answer) | [Example 3](example-node.md#example-3-one-agent-with-one-tool) | [Example 4](example-node.md#example-4-one-agent-with-two-tools) | [Example 5](example-node.md#example-5-two-agents-with-four-tools) |

**Limit.** In workflow scope every retriever and tool runs again in each arm. If your tools send, write or charge, read [Replay a whole workflow with an edit](replay-workflow.md) before you compare a real app.

## How each framework connects to ContextPlay

| Framework | Hook you add | Page |
| --- | --- | --- |
| Plain Python | `observer.observed` around the call | [Plain Python](example-python.md) |
| LangGraph | `capture_node` around the function you pass to `add_node` | [LangGraph](example-langgraph.md) |
| LangChain | `CaptureMiddleware` in the agent's middleware list | [LangChain](example-langchain.md) |
| Deep Agents | `CaptureMiddleware` with `framework="deepagents"`, plus `approved_read` and `instrument` | [Deep Agents](example-deepagents.md) |
| Google ADK | `Callbacks` on each agent, and the runner's event stream | [Google ADK](example-adk.md) |
| CrewAI | A scoped `Listener` around `kickoff` | [CrewAI](example-crewai.md) |
| Node.js | `Lab` for observation, `Experiment` for comparison | [Node.js](example-node.md) |

## Other languages and special cases

| You want to | Page | Note |
| --- | --- | --- |
| Observe a Go program | [Go](example-go.md) | Observation only. The commands were run in a container |
| Observe a Java program | [Java](example-java.md) | Observation only. Needs JDK 25. The commands were run in a container |
| Record a model answer that streams in pieces | [Streaming capture](example-streaming.md) | Python and Node.js |
| Use Claude or an OpenAI model in place of the stand-in | [Use a real model](example-real-models.md) | Calls a paid API with your own key. Checked against a local stand-in for the provider, not the live service |

## Examples by task

| Task | Page |
| --- | --- |
| See which calls an app makes, without changing its source | [Observe an app](observe.md) |
| Try one edit on one call | [Replay one call with an edit](replay-one-call.md) |
| Run the same edit through the whole app | [Replay a whole workflow with an edit](replay-workflow.md) |
| Reuse the input one step passed to the next | [Save a handoff and replay from it](saved-inputs.md) |
| Register your own app for the example launcher | [Write a replay profile](profiles.md) |
| Keep edits, test them on datasets and release one | [Create a workspace](cli-workspace.md), [Evaluate an edit](cli-evaluate.md), [Release and roll back](cli-release.md) |
| Do the same in a browser | [Tour the Studio](studio.md) |
| Declare your own workflow as a YAML file and test it | [Register your own workflow](platform-workflows.md) |
| Share a service with a team | [Run a shared team service](team-service.md), [Send observations to a service](send-observations.md) |

## Next

- [Plain Python, end to end](example-python.md)
- [Create a workspace and replay from the command line](cli-workspace.md)
- [All pages](README.md)

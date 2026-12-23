# Examples

**Look up** · Index · 2 minutes · nothing to install · offline

What are you building? Find the kind of app below, then open it in your framework. Every page builds one small file step by step, runs it on a real model, and compares an old and a new instruction with ContextPlay. The whole example is on the page.

## Pick the kind of app

All examples tell the same story: a museum help desk that grows from one prompt to a team of agents.

| Kind of app | What you build | What ContextPlay shows you |
| --- | --- | --- |
| 1. One prompt | A help desk that answers one question | The old and the new answer, side by side |
| 2. Your documents (RAG) | A desk that answers from a small museum guide | What the edit changed while the pages it found stayed the same |
| 3. One agent, one tool | An agent that looks up a time | A new last answer, without running the tool again |
| 4. One agent, several tools, reasoning | An agent that plans a visit | Which tools the agent picks before and after the edit |
| 5. Several agents, several tools, reasoning | A scout, a cashier and a host | How an edit to one agent reaches the final answer |

## Pick your framework

| Framework | 1. One prompt | 2. Your documents | 3. One tool | 4. Several tools | 5. A team |
| --- | --- | --- | --- | --- | --- |
| [LangGraph](example-langgraph.md) | [Level 1](example-langgraph-simple-prompt.md) | [Level 2](example-langgraph-rag.md) | [Level 3](example-langgraph-one-tool.md) | [Level 4](example-langgraph-many-tools.md) | [Level 5](example-langgraph-multi-agent.md) |
| [LangChain](example-langchain.md) | [Level 1](example-langchain-simple-prompt.md) | [Level 2](example-langchain-rag.md) | [Level 3](example-langchain-one-tool.md) | [Level 4](example-langchain-many-tools.md) | [Level 5](example-langchain-multi-agent.md) |
| [Deep Agents](example-deepagents.md) | [Level 1](example-deepagents-simple-prompt.md) | [Level 2](example-deepagents-rag.md) | [Level 3](example-deepagents-one-tool.md) | [Level 4](example-deepagents-many-tools.md) | [Level 5](example-deepagents-multi-agent.md) |
| [Google ADK](example-adk.md) | [Level 1](example-adk-simple-prompt.md) | [Level 2](example-adk-rag.md) | [Level 3](example-adk-one-tool.md) | [Level 4](example-adk-many-tools.md) | [Level 5](example-adk-multi-agent.md) |
| [CrewAI](example-crewai.md) | [Level 1](example-crewai-simple-prompt.md) | [Level 2](example-crewai-rag.md) | [Level 3](example-crewai-one-tool.md) | [Level 4](example-crewai-many-tools.md) | [Level 5](example-crewai-multi-agent.md) |
| [Plain Python](example-python.md) | [Level 1](example-python-simple-prompt.md) | [Level 2](example-python-rag.md) | [Level 3](example-python-one-tool.md) | [Level 4](example-python-many-tools.md) | [Level 5](example-python-multi-agent.md) |
| [Node.js](example-node.md) | [Level 1](example-node-simple-prompt.md) | [Level 2](example-node-rag.md) | [Level 3](example-node-one-tool.md) | [Level 4](example-node-many-tools.md) | [Level 5](example-node-multi-agent.md) |

Each page stands alone. Start with level 1 if ContextPlay is new to you. The page of each framework, such as [LangGraph](example-langgraph.md), shows what changes in your code. The five frameworks run on Claude or OpenAI. Plain Python and Node.js run on Claude, through Anthropic's own SDK.

## More examples

| You want to | Page |
| --- | --- |
| Set up a key, choose a model and see what a run costs | [Choose a model and set up your key](example-real-models.md) |
| See the same five apps in the browser, without a key | [Open the museum workflows in Studio](studio-museum.md) |
| Edit one side of a branch in a graph | [LangGraph: edit one side of a branch](example-langgraph-branch.md) |
| Add ContextPlay to an existing four-agent LangGraph app and replay one agent. Needs an OpenAI or Claude key and a Tavily key | [Research agents](example-langgraph-research-agents.md) |
| Record an answer that arrives in pieces | [Follow a streamed answer](example-streaming.md) |
| Record which calls a Go or Java app makes | [Go](example-go.md), [Java](example-java.md) |
| Replay a small offline script that a colleague approved | [Replay a reviewed app with the launcher](replay-launcher.md) |

## Next

- [Use ContextPlay in your own app](your-own-app.md)
- [Replay one call](replay-one-call.md)
- [All tasks](do.md)

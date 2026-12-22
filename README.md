<img src="site/mark.svg" width="54" alt="ContextPlay">

# ContextPlay handbook

**Change the context. Keep the code.** Edit prompts and instructions at one call or across several workflow nodes. Compare outputs with a baseline, refine the context and release the version you approve without editing application code.

[Interactive walkthrough](https://contextplay-ai.github.io/contextplay/docs/) · [Local preview and contributions](CONTRIBUTING.md) · [Start the studio](https://github.com/contextplay-ai/contextplay/blob/6a8aa809229f64531c3f832197d6ed4e62192f41/README.md#run-locally) · [Example library](https://github.com/contextplay-ai/contextplay/blob/6a8aa809229f64531c3f832197d6ed4e62192f41/examples/standalone.md) · [Operations](https://github.com/contextplay-ai/contextplay/blob/6a8aa809229f64531c3f832197d6ed4e62192f41/ops/RUNBOOK.md)

## Start here

New to ContextPlay? Read the pages in order, top to bottom. Every page gives you a command to run and the output to expect. Steps 1 to 8 run on your machine with synthetic data: no account, no server and no model key. Three later pages need more, and each says so at the top: the Go and Java pages need Go or Java, or Docker, the team service uses PostgreSQL, and the real model page uses your own OpenAI or Claude key.

| Step | Page | You finish with |
| ---: | --- | --- |
| 1 | [What ContextPlay is](intro.md) | The idea in plain words and the words every page uses |
| 2 | [Set up once](setup.md) | The examples, the Python SDK and the planner installed and checked |
| 3 | [Your first replay](first-replay.md) | One edit tried on one call, with the two answers side by side |

## Learn the core skills

Five skills, each on its own page. Take them in order the first time.

| Step | Page | You learn to |
| ---: | --- | --- |
| 4 | [Observe an app without recording its text](observe.md) | Count the model and tool calls an app makes |
| 5 | [Replay one call with an edit](replay-one-call.md) | Change the wording of one call and compare the answers |
| 6 | [Replay a whole workflow with an edit](replay-workflow.md) | Run the same edit through the whole app |
| 7 | [Save a handoff and replay from it](saved-inputs.md) | Capture what one step passed to the next and replay from that point |
| 8 | [Write a replay profile](profiles.md) | Describe your app in `replay.yaml` so the tools can replay it |

## Follow your framework

Pick the page for the framework you use. Each one builds the same five apps from the simplest to the most involved, shows the full source, explains it step by step and marks the lines that ContextPlay adds.

| The five apps | What it is |
| --- | --- |
| Simple prompt | One model call |
| RAG | Retrieve documents, then answer from them |
| One agent, one tool | An agent that calls a single tool |
| One agent, multiple tools | An agent that chooses between tools |
| Multiple agents, multiple tools | A team of agents, each with its own tools |

| Framework | Page |
| --- | --- |
| Plain Python | [Plain Python, end to end](example-python.md) |
| LangGraph | [LangGraph in five examples](example-langgraph.md) |
| LangChain | [Walk through LangChain end to end](example-langchain.md) |
| Deep Agents | [Deep Agents in five examples](example-deepagents.md) |
| Google ADK | [Google ADK: five examples](example-adk.md) |
| CrewAI | [CrewAI: five examples](example-crewai.md) |
| Node.js | [Node.js: five apps](example-node.md) |

The [examples index](examples-index.md) links every example on every page. Four more pages cover other cases:

- [Go: observe a museum help desk](example-go.md)
- [Java: observe a museum help desk](example-java.md)
- [Streaming capture: follow a model stream chunk by chunk](example-streaming.md)
- [Use a real model with OpenAI or Claude](example-real-models.md), with your own key

## Use the command line and the Studio

| Page | You finish with |
| --- | --- |
| [Create a workspace and replay from the command line](cli-workspace.md) | A workspace, a planned replay and its result |
| [Evaluate an edit from the command line](cli-evaluate.md) | An edit scored over a set of cases |
| [Release and roll back from the command line](cli-release.md) | An approved edit released, then rolled back |
| [Tour the Studio click by click](studio.md) | The same work done in the browser, with a screenshot for each click |
| [Register, test and release your own workflow](platform-workflows.md) | Your own workflow registered, tested and released |

## Work as a team

| Page | You finish with |
| --- | --- |
| [Run a shared team service on one machine](team-service.md) | A service that several people can use |
| [Send observations to a service](send-observations.md) | Your app reporting its calls to that service |

## Get help

- [Glossary](glossary.md): every term on one page
- [Troubleshooting](troubleshooting.md): each error message, its cause and the fix
- [Start here](start-here.md): a one-page route, with links to the beginner program in the tutorials repository

## Advanced reference

The pages above cover the whole path. The [advanced reference](advanced-reference.md) lists every other handbook page: architecture, deployment, operations, API contracts and measurements. You do not need it to finish the path.

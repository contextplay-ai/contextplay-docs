# Start here

**Change the context. Keep the code.** New to ContextPlay? This is the front door. Read this page (3 minutes), then follow the guided path in order. You never have to choose what to read next.

## What ContextPlay does

An AI app makes model calls. Each call is given some **context**: an instruction, a system prompt, a tool result. When an answer is wrong, you usually want to change that context, not the code around it.

ContextPlay lets you change the context of one call, run it again, and read the original answer beside the new one. Your application code stays as it is.

The example used throughout: a tide board says low tide is at 06:40, and an app writes `Open the survey gate at 06:40.` The team now wants `Close the survey gate at 06:40.` You will try that wording on one call, then through the whole app, without editing the app.

## The guided path

Five pages, in order. Each step has a command to run and the exact output to expect. Steps 1 to 4 run on your machine with synthetic data: no account, no server, no model key. They include screenshots of the terminal and the Studio. Step 5 is optional and uses your own OpenAI or Claude key.

| Step | Page | You finish with | Time |
| ---: | --- | --- | ---: |
| 1 | [Set up once](guide-setup.md) | The examples, the Python SDK and the planner installed and checked | 10 min |
| 2 | [LangGraph from first run to your own graph](guide-langgraph.md) | An edit compared in a graph you wrote | 45 min |
| 3 | [Deep Agents from first run to your own agents](guide-deepagents.md) | The same for agents, middleware and subagents | 45 min |
| 4 | [CLI and Studio from first replay to a release](guide-studio.md) | An edit planned, replayed, evaluated, promoted and rolled back, then repeated in the browser | 40 min |
| 5 | [Use a real model with OpenAI or Claude](guide-real-models.md) | LangGraph, LangChain and Deep Agents examples wired to a provider with your own key | 30 min |

Steps 2, 3 and 4 each stand alone. If you only use one framework, do step 1 and then that page. Step 4 needs only Rust and Python.

**[Begin: Set up once →](guide-setup.md)**

## What each framework page teaches

Both pages climb the same nine levels, from basic to advanced.

| Level | Feature | In one line |
| ---: | --- | --- |
| 1 | Run | Start from an app that works and is never edited |
| 2 | Observe | Count the model and tool calls. No prompt text is recorded |
| 3 | Edit one call | Try new wording on a single call and compare two answers |
| 4 | Full workflow | Run the same edit through the whole app and prove the call saw the same request |
| 5 | Your wording, your input | Change the edit and the input from the command line |
| 6 | Saved handoff | Capture what the app passed to a call, then replay from it |
| 7 | Tools and teams | Observe tool calls and multi-agent apps |
| 8 | Hooks | Name your own nodes and agents in code |
| 9 | Your own app | Compare an edit in an app you wrote, with the SDK's `Experiment` |

## Five words you will meet

| Word | Meaning |
| --- | --- |
| **Observe** | Record which calls ran, never their text. Safe to add anywhere. |
| **Replay** | Run a call again with an edit applied. |
| **Edit** | One changed field of one call, such as its instruction. |
| **Baseline / candidate** | The run without your edit, and the run with it. |
| **Scope** | How much runs. *Prompt scope* runs one call. *Workflow scope* runs the whole app. |

Observation and replay are different things. Observing an app does not let you replay it, because observation keeps no content.

## After the guided path

The path covers the SDK, the CLI, the local Studio and a local release. These pages take you further. They are reference guides, not step-by-step lessons, and some need a source checkout or a running service.

| You want to | Read | Needs |
| --- | --- | --- |
| Use the newer Studio built from source | [Run the current workbench from source](install.md#run-the-current-workbench-from-source), then the [workbench walkthrough](platform-workbench.md) | A source checkout |
| Search many candidates and score them on held-out cases | [Campaigns](campaign.md) | A source checkout |
| Review and release an approved change | [Governed releases](governance.md) | The team service |
| Send observations to a service | [Native observations](integrations.md) | A running ContextPlay service |
| Understand why a replay was refused | [Rust replay decisions](planner.md) | Nothing |
| Share experiments with a team | [Team pilot](team.md), then [Private installation](deployment.md) | PostgreSQL |

The pages in this table are not covered by the guided path. The [handbook index](README.md#reference) groups every guide by topic.

## Other ways in

- The [tutorials repository](https://github.com/contextplay-ai/contextplay-tutorials) has quickstarts for LangChain, Google ADK, CrewAI, Node.js, Go and Java, a playbook for recording a decision, a glossary and a troubleshooting page.
- The [examples repository](https://github.com/contextplay-ai/contextplay-examples) holds every runnable file used on these pages.

**Limit.** The guided path uses offline stand-in models. A passing example says nothing about model quality or production capacity.

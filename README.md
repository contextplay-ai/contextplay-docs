<img src="site/mark.svg" width="54" alt="ContextPlay">

# ContextPlay handbook

**Change the context. Keep the code.** You have an idea for a better instruction in your AI app. ContextPlay runs the app with the old and the new one and shows you both answers. Your app keeps the instruction it has until you decide.

**New here?** Open [lesson 1](https://contextplay-ai.github.io/contextplay/docs/). It runs in your browser, takes five minutes and needs no key.

## What do you want to do?

| You want to | Open | You need |
| --- | --- | --- |
| Build a small app and compare two instructions | [Examples](examples-index.md) | 10 to 20 minutes, an Anthropic or OpenAI key |
| Add ContextPlay to the app you already have | [Use ContextPlay in your own app](your-own-app.md) | 15 minutes, an Anthropic key |
| See the example apps in the browser | [Open the museum workflows in Studio](studio-museum.md) | 15 minutes, Rust and Python, no key |

## Examples in your framework

[LangGraph](example-langgraph.md) · [LangChain](example-langchain.md) · [Deep Agents](example-deepagents.md) · [Google ADK](example-adk.md) · [CrewAI](example-crewai.md) · [plain Python](example-python.md) · [Node.js](example-node.md)

Each has five levels: one prompt, your documents (RAG), one tool, several tools, and a team of agents. Every page builds the whole app step by step and runs it on a real model.

## What a comparison looks like

[![One saved question goes to the current instruction and to the edited instruction, and gives a baseline answer and a candidate answer](diagrams/example-simple-prompt.svg)](diagrams/example-simple-prompt.svg)

A visitor asks the museum help desk, "When does Orbit open?" You want the answer to start with "Today:".

| Run | The instruction ends with | Answer |
| --- | --- | --- |
| Baseline, what you have now | `Reply in one sentence.` | Orbit opens at 10:30 in Hall B. |
| Candidate, with your edit | `Reply in one sentence. Start with 'Today:'.` | Today: Orbit opens at 10:30 in Hall B. |

These answers come from a scripted test model. A live model may word them differently.

## Everything else

| Shelf | What is on it |
| --- | --- |
| [Learn](https://github.com/contextplay-ai/contextplay-tutorials/blob/main/start/README.md) | Lessons in order, for your first hour |
| [Do](do.md) | One task per page, such as testing or releasing an edit |
| [Look up](look-up.md) | Words, commands, settings and errors |
| [Internals](advanced-reference.md) | How ContextPlay is built and operated |

To preview or change this handbook, read [Contributing](CONTRIBUTING.md).

<!-- Publish order: merge contextplay-tutorials (beginner-program) first. The tutorials links below say blob/main, so the files must be on main before this page merges. Gate: in contextplay-tutorials, run python3 scripts/check_links.py --tutorials-ref origin/main ../contextplay-docs/start-here.md -->

# Start here

**Beginner** · 5 minutes to choose a route · no install to read

A visitor asks when Orbit opens. A research step finds the time, and an answer step writes "Visitor information: Orbit opens at 10:30 in Hall B." You want the answer to start with "Today:". Can you try that wording without changing the code that calls the model?

That is the question ContextPlay answers. You edit the context of one call, run it again, and read the original answer beside the edited one. This handbook is the full reference for the platform. If you are new, learn the idea first in the beginner program in the [tutorials repository](https://github.com/contextplay-ai/contextplay-tutorials), then come back here for detail.

The beginner program runs on your machine with synthetic data. No hosted service, account or model key. Installs and clones use the network.

## Choose your route

| If you | Open |
| --- | --- |
| Want a first replay in about 10 minutes | [Zero to first replay](https://github.com/contextplay-ai/contextplay-tutorials/blob/main/start/first-replay.md) |
| Want the whole learning path and its time estimates | [Start here in the tutorials](https://github.com/contextplay-ai/contextplay-tutorials/blob/main/start/README.md) |
| Already use LangGraph, LangChain, Deep Agents, Google ADK, CrewAI, Node.js, Go or Java | [Pick your framework](https://github.com/contextplay-ai/contextplay-tutorials/blob/main/quickstarts/README.md) |
| Want to see every runnable example with its expected output | [Example gallery](https://github.com/contextplay-ai/contextplay-tutorials/blob/main/gallery/README.md) |
| Have a real change to try and want a procedure | [Playbook](https://github.com/contextplay-ai/contextplay-tutorials/blob/main/playbook/README.md) |
| Met an unfamiliar word or an error message | [Glossary](https://github.com/contextplay-ai/contextplay-tutorials/blob/main/reference/glossary.md) · [Troubleshooting](https://github.com/contextplay-ai/contextplay-tutorials/blob/main/reference/troubleshooting.md) |

## Two ideas to hold on to

Observation and replay are different. Observation records metadata about calls: which steps ran and how often, never their text. Replay runs a call again with your edit applied, and it needs approved inputs and a way to reconstruct the call. Observing a workflow does not let you replay it.

Scope decides how much runs. Prompt scope runs one selected call with an input you supply. Workflow scope starts at the workflow entry, so the steps before the edited call run first. The tutorials show both scopes for the same edit, and the report shows which steps ran in each.

## When to come back to the handbook

| You want to | Read |
| --- | --- |
| Install the SDKs, the planner or the Studio | [Install ContextPlay 0.1.0](install.md) |
| Attach observation to a framework you already run | [Native observations and framework discovery](integrations.md) |
| Observe from Go or Java | [Go and JVM project clients](remote-clients.md) |
| Understand why the planner refused a run | [Rust replay decisions](planner.md) |
| Compare prompts in the browser workbench | [ContextPlay workbench](platform-workbench.md) |
| Review and release approved context | [Governed releases for registered workflows](governance.md) |

**Limit.** The beginner program uses fixtures only. A passing example says nothing about model quality or production capacity.

## Next

- [Zero to first replay](https://github.com/contextplay-ai/contextplay-tutorials/blob/main/start/first-replay.md) gets you a baseline and a candidate in about 10 minutes.
- [Learn by doing](README.md#learn-by-doing) lists the handbook chapters to follow afterwards.

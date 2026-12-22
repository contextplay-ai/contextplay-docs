# Node.js: five apps from one prompt to a team of agents

**Do** · Beginner · 60 minutes: 10 to set up, then 10 per app · Node.js 20 or later, npm · needs network

**Change the context. Keep the code.**

A museum help desk answers one question: when does the Orbit exhibit open? The first version is one model call. The last version is two agents with four tools. At each size, how do you change what one call is told, run it again, and compare the two answers without touching the app code?

Everything in this series runs on your machine with synthetic data and a deterministic stand-in for the model. There is no server, account or model key. The `npm install` step on this page is the one step that uses the network. The five app pages are offline.

## What you will do

- Build five small apps in plain JavaScript, one page each: a single prompt, retrieval, one agent with one tool, one agent with two tools, and two agents with four tools.
- Add ContextPlay to each app with the published `contextplay@0.1.0` package and see the exact lines added.
- Change **Orbit opens at 10:30 in Hall B.** into **Today: Orbit opens at 10:30 in Hall B.** by editing an instruction, not the code.
- Compare each edit in prompt scope and, where the app has more than one step, in workflow scope.
- See what a workflow replay does with tools: **tool calls: [ 'lookupHours(Orbit)', 'lookupHours(Orbit)' ]**, one real call per arm.
- Record observation events for each app and read every field.

## Before you begin

You need Node.js 20 or later and npm. You do not need the examples repository, Python or Rust for this series. The commands here were run with Node.js 26.15.0.

Make a new project directory, add a `my-app` folder for the source files, and install the SDK.

```sh
mkdir museum-node
cd museum-node
mkdir my-app
npm install contextplay@0.1.0
node -p "require('./node_modules/contextplay/package.json').version"
```

```text
0.1.0
```

`npm install` also prints a line such as `added 1 package`. The package has no dependencies of its own. The last command is a **Check**: it prints the installed version.

Run every command in this series from `museum-node`.

### What the Node.js SDK can and cannot do

The series uses two classes from the package: `Experiment` for replay and `Lab` for observation. The facts below are about those two classes. They come from the type declarations in the installed package, `node_modules/contextplay/dist/index.d.ts`, and from the runs in this series.

| Feature | Supported | Evidence |
| --- | --- | --- |
| Replay in prompt scope | Yes | `Experiment.run("prompt", ...)` |
| Replay in workflow scope | Yes | `Experiment.run("workflow", ...)` |
| Asynchronous model calls inside an `Experiment` | No | An `async` function fails with `infer must be a synchronous callback` |
| A tool concept in `Experiment` | No | `Experiment` takes a release, `render`, `infer` and `workflow`. Tools are ordinary code inside `workflow` |
| Observation of model calls | Yes | `Lab.wrap` records one event for each `generate` call |
| Observation of tools or retrievers with `Lab` | No | `Lab` has `run`, `observe`, `wrap` and `wrapStream`. None of them takes a tool |
| Framework adapters | No | No file in the package mentions LangChain or LangGraph. You pass your own functions |

The package exports more than these two classes, for example `ProviderReplayVault` for approved capture of provider requests and `ManifestCache` for signed releases. This series does not use or test them.

### Four words every app uses

These words are taught in [Zero to first replay](https://github.com/contextplay-ai/contextplay-tutorials/blob/main/start/first-replay.md), [Replay one call with an edit](replay-one-call.md) and [Replay a whole workflow](replay-workflow.md). Here is what each means in this series. The [glossary](glossary.md#core-ideas) has them all.

- Context is what a model call is told: here, an instruction.
- An edit is one change to the context: one field of one step gets a new value.
- Replay runs a call again with an edit applied. The run without the edit is the baseline arm. The run with the edit is the candidate arm. An arm is one of those two runs.
- Scope says how much runs. Prompt scope runs one model call alone. Workflow scope runs the whole app from its starting input.

## The five apps

Take them in order. Each page builds on the one before it.

| Order | Page | The app | What the page adds |
| ---: | --- | --- | --- |
| 1 | [A single prompt](example-node-simple-prompt.md) | One model call | The app's four parts, the first replay in prompt scope, one observation event, and the inputs the SDK rejects |
| 2 | [Retrieval before the answer](example-node-rag.md) | Retrieve, then answer | The shared helper file, and the first app where prompt scope and workflow scope differ |
| 3 | [One agent with one tool](example-node-one-tool.md) | An agent that calls one tool | What a workflow replay does with a tool: it runs it once in each arm |
| 4 | [One agent with two tools](example-node-many-tools.md) | An agent that chains two tools in a loop | An edit that changes which tools run, and how to pick the turn you test |
| 5 | [Two agents with four tools](example-node-multi-agent.md) | A researcher hands off to a writer | An edit to the first agent that changes the second agent's request |

## If something went wrong

Every app page points here. Each row is an error the series can produce, its cause and the fix.

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `Error [ERR_MODULE_NOT_FOUND]: Cannot find package 'contextplay'` | You ran `node` from a directory that has no `node_modules/contextplay` above the file | Run `npm install contextplay@0.1.0` in `museum-node`, and keep the files under `museum-node/my-app` |
| `Error [ERR_MODULE_NOT_FOUND]: Cannot find module` naming `helpers.mjs` or an example file | A file from an earlier step is missing or has a different name | Save the file under the exact name shown in that step |
| `unknown step or field` | The edit names a step or field that is not in the context object | Check the spelling of `step` and `field` against `context` |
| `incompatible field type` | The edit's value has a different type from the current value | Give a string for a string field, a number for a number field |
| `prompt invocation inputs required` | A prompt scope run has no `snapshot` with `inputs` | Pass `snapshot: { step, inputs }` |
| `workflow entry required` | A workflow scope run has no `entry` | Pass `entry` |
| `infer must be a synchronous callback` | The model function is `async` | Use a synchronous stand-in inside `Experiment` |

For other problems, see [troubleshooting](troubleshooting.md).

## What the series proves and what it does not

**Limit.** Every model in this series is a deterministic stand-in with one or two rules. The comparisons prove which calls ran, what each call received and how the answers differ. They do not prove how a real model would respond to the same edit. `Lab` does not observe tools or retrievers, `Experiment` does not accept asynchronous functions, and the observation events in this series cannot be replayed.

For the terms used here, see the [glossary](glossary.md). For the same ideas in Go and Java, where the clients observe and do not replay locally, see [Go](example-go.md) and [Java](example-java.md). For streamed model output, see [streaming capture](example-streaming.md).

## Next

- [Start with app 1: a single prompt](example-node-simple-prompt.md)
- [Examples index](examples-index.md)
- [Create a workspace and replay from the command line](cli-workspace.md)
- [Tour the Studio click by click](studio.md)
- [All pages](README.md)

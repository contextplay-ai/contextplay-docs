# Glossary

**Look up** · Reference · nothing to install

You met a word on another page and want to know what it means here. Each word has a short meaning and a page that shows it in use. New to ContextPlay? The first table is all you need.

## Core ideas

| Word | Meaning | See it in |
| --- | --- | --- |
| Context | Everything the model receives in one call: the instruction, the question, documents and tool results | [Replay one call](replay-one-call.md) |
| Instruction | The part of the context that tells the model what to do. Some libraries call it the system prompt | [Use ContextPlay in your own app](your-own-app.md) |
| Step | A place in your app that calls the model, under a name you choose. An agent with tools calls it several times | [Use ContextPlay in your own app](your-own-app.md) |
| Release | The instructions your app uses today, one entry per step | [Use ContextPlay in your own app](your-own-app.md) |
| Recipe | The entry of one step in the release. `render` receives it, with your edit in it for the candidate | [Use ContextPlay in your own app](your-own-app.md) |
| Entry | The input to the whole app | [Replay a whole workflow](replay-workflow.md) |
| Edit | A new value for one field of one step, such as its instruction. It never changes the release | [Replay one call](replay-one-call.md) |
| Replay | Running one call, or the whole app, again with an edit | [Replay one call](replay-one-call.md) |
| Baseline | The run with the instructions you have now | [Replay one call](replay-one-call.md) |
| Candidate | The run with your edit | [Replay one call](replay-one-call.md) |
| Arm | One of these two runs | [Replay one call](replay-one-call.md) |
| Scope | How much of your app a replay runs: one call or everything | [Which scope to use](replay-workflow.md#which-scope-to-use) |
| Prompt scope | One model call runs alone, on its saved input. No other step and no tool runs | [Replay one call](replay-one-call.md) |
| Workflow scope | The whole app runs from the start, once per arm. Its tools run again too | [Replay a whole workflow](replay-workflow.md) |
| Saved call | One model call as ContextPlay keeps it: the step, its input, the request and the answer | [Replay one call](replay-one-call.md) |
| Saved input | What a step received before it called the model. A prompt-scope replay starts from it | [Save a call and replay it later](saved-inputs.md) |
| Snapshot | The saved call or input that you pass to a prompt-scope replay, as in `snapshot=saved` | [Replay one call](replay-one-call.md) |
| Visited | Whether a run used the step you edited | [Replay a whole workflow](replay-workflow.md#6-read-the-result) |
| Request | The exact object your app sends to the model | [Replay one call](replay-one-call.md) |
| Handoff | What one step or agent passes to the next | [A team of agents](example-langgraph-multi-agent.md) |
| Side effect | Anything an app does besides returning an answer, such as sending an email | [Replay a whole workflow](replay-workflow.md) |
| Digest | A fingerprint of some content. The same content always gives the same digest | [Workspace reference](cli-workspace-reference.md) |
| Revision | The digest of a full set of instructions. The two arms have different revisions | [Replay one call](replay-one-call.md) |
| Observation | A record of which calls ran, without their text. You cannot replay from it | [Record which calls ran](observe.md) |
| Studio | ContextPlay's web page. It runs on your own machine | [Tour Studio](studio.md) |
| Stand-in | A script that plays the model, so you need no key. The command line, Studio and launcher guides use one. The output shown on the example pages comes from one too | [Create a workspace](cli-workspace.md) |

## Framework words

| Word | Meaning | See it in |
| --- | --- | --- |
| Tool | A function your app runs when the model asks for it | [One agent, one tool](example-langgraph-one-tool.md) |
| Agent | A model in a loop. It may ask for a tool, reads the result and goes on until it can answer | [One agent, one tool](example-langgraph-one-tool.md) |
| Subagent | An agent that another agent asks for help with one part of a task | [Deep Agents: a team](example-deepagents-multi-agent.md) |
| Deep agent | An agent from the Deep Agents library. It brings its own tools for files and for asking subagents | [Deep Agents examples](example-deepagents.md) |
| RAG | Retrieval-augmented generation: your app finds the documents that match a question and gives them to the model | [Answer from your documents](example-langgraph-rag.md) |
| Middleware | The name in LangChain and Deep Agents for code that sits between the agent and the model | [LangChain examples](example-langchain.md) |
| Callback | The name in Google ADK for a function of yours that ADK calls at a set moment, such as before each model call | [Google ADK examples](example-adk.md) |
| Hook | Any place where a framework runs your code. Middleware and callbacks are hooks | [Integration notes](integrations.md) |
| Streaming | The answer arrives in pieces while the model is still writing | [Follow a streamed answer](example-streaming.md) |

## Observation and the example runner

| Word | Meaning | See it in |
| --- | --- | --- |
| Event | One record in an observation: the kind of call, its name, how it ended and how long it took | [Record which calls ran](observe.md) |
| Kind | The sort of call an event is about, such as `model`, `tool` or `agent` | [Observation reference](observe-reference.md#kinds) |
| Run id | A random id that all events of one run share | [Record which calls ran](observe.md) |
| Sink | The function that receives your events | [Observation reference](observe-reference.md) |
| Delivery | The part of the SDK that passes events to the sink in the background | [Record which calls ran](observe.md) |
| Launcher | Two scripts in the ContextPlay examples repository, `observe.py` and `replay.py`. They run an app without a change to its file | [Replay a reviewed app](replay-launcher.md) |
| Rules | The file that says which functions `observe.py` counts. Some error messages call it a profile | [Observation reference](observe-reference.md#launcher-rules) |
| Profile | The reviewed file `replay.yaml`. It says which script may run, what may change and how many model calls a command may make | [Write a replay profile](profiles.md) |
| Planner | The program `contextplay-plan`. It has to approve every launcher replay before anything runs | [Replay a reviewed app](replay-launcher.md) |
| Budget | The most model calls one command may make, both arms together | [Replay a reviewed app](replay-launcher.md) |
| Trace | The steps an arm ran, in order | [Replay a reviewed app](replay-launcher.md) |
| Receipt | The digest of a saved input file. A changed file no longer fits its receipt | [Replay a reviewed app](replay-launcher.md) |
| Binding | The name of the one call a launcher replay may change, such as `python/writer` | [Write a replay profile](profiles.md) |

## Command line workspace

These words come from [Create a workspace](cli-workspace.md), [Evaluate an edit](cli-evaluate.md) and [Release and roll back](cli-release.md). The [Workspace reference](cli-workspace-reference.md) has every field.

| Word | Meaning |
| --- | --- |
| Workspace | A folder with the settings, the workflow and the history of one app |
| Worker | The Python program that runs the app's steps |
| Inference | One model call |
| Model profile | Which model answers. `offline` is the stand-in |
| Plan | What a replay would do, shown before it calls a model |
| Draft | The new value of an edit. In a workspace it is saved under an id. Your app does not use it yet |
| Version | A locked copy of all instructions. It never changes, and its revision is its name |
| Case, dataset | One test input, and a set of them |
| Label | The exact answer you expect for a case |
| Development, holdout | The dataset you choose an edit on, and the one you keep aside for the final test |
| Evidence | A saved test result for one version |
| Channel | A pointer to the version your app should use, such as `production` |
| Generation | A number that goes up by one with every change of the channel. A new workspace starts at 1. ContextPlay refuses a change based on an old number |
| Promote, roll back | Point the channel at a tested version, or back at the one before |
| Audit trail | The history of the channel, newest change first |

## Your own workflow

These words come from [Register your own workflow](platform-workflows.md) and its [reference](platform-workflows-reference.md).

| Word | Meaning |
| --- | --- |
| Manifest | A YAML file that describes your workflow: its input, its agents, its model calls and the context of each call |
| Catalog | The list of workflows a workspace knows |
| Fragment | A named piece of context that several calls can reuse |
| Component | A fragment with an id for the whole project, so you can find every call that uses it |
| Override | A new value for one part of one call. A version stores its edits this way |
| Branch | A named pointer to a version. It moves forward when you save on it |
| Experiment matrix | A list of candidates, each run on a dataset beside the baseline |
| Review | A recorded decision about a test result |
| Environment | A named place you release a version to, such as `staging` |

## Team service

These words come from [Run a shared team service](team-service.md) and [Send observations to a service](send-observations.md). The [Team service reference](team-service-reference.md) explains the roles and messages.

| Word | Meaning |
| --- | --- |
| Team service | One shared ContextPlay service for several people. It asks for a token on every request |
| Tenant | One team with its own copy of the project |
| Actor, role | A member of the team, and what this member may do |
| Token | The secret a client sends to say which member it is |
| Queue, job | The slow replays that wait for a worker, and one of them |
| Collector | The part of the service that accepts observations and nothing else |

## Next

- [Look up](look-up.md) lists all reference pages.
- [Troubleshooting](troubleshooting.md) explains error messages.
- [Start here](start-here.md)

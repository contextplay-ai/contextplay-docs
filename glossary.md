# Glossary

**Look up** · Reference · nothing to install

Every page uses these words in the same way. Each entry says what the word means and names a page that shows it in a real run.

## Core ideas

| Word | Meaning | See it in |
| --- | --- | --- |
| Context | Everything a model call receives: an instruction, a system prompt, retrieved text, a tool result | [Replay one call with an edit](replay-one-call.md#1-read-the-app) |
| Model call | One request to a model. Also called an inference | [Plain Python: a simple prompt](example-python-simple-prompt.md#step-by-step) |
| Step | One named model call in an app | [Plain Python: a simple prompt](example-python-simple-prompt.md#step-by-step) |
| Request | The exact object one model call receives | [Replay one call with an edit](replay-one-call.md) |
| Observation | A record of which calls ran. It holds metadata, never prompt text, tool results or answers. It does not make a call replayable by itself | [Observe an app](observe.md) |
| Edit | One change to one field of one step | [Replay one call with an edit](replay-one-call.md) |
| Replay | Run a call, or the whole app, again with an edit applied | [Replay one call with an edit](replay-one-call.md) |
| Arm | One run inside a comparison | [Replay one call with an edit](replay-one-call.md#what-this-shows-field-by-field) |
| Baseline | The arm that uses the approved context as it is | [Zero to first replay](https://github.com/contextplay-ai/contextplay-tutorials/blob/main/start/first-replay.md#2-what-ran) |
| Candidate | The arm that uses your edit | [Zero to first replay](https://github.com/contextplay-ai/contextplay-tutorials/blob/main/start/first-replay.md#2-what-ran) |
| Scope | How much of the app a replay runs | [Replay a whole workflow](replay-workflow.md) |
| Prompt scope | Run one model call alone, from an input you supply. No other step, retriever or tool runs | [Replay one call with an edit](replay-one-call.md) |
| Workflow scope | Run the whole app from its entry, once per arm. Retrievers and tools run again in every arm | [Replay a whole workflow](replay-workflow.md) |
| Digest | A SHA-256 fingerprint of some content. Equal digests mean equal content | [Replay a whole workflow](replay-workflow.md) |
| Release | The approved context, one entry per step. An edit never changes it | [Zero to first replay](https://github.com/contextplay-ai/contextplay-tutorials/blob/main/start/first-replay.md#2-what-ran) |
| Draft | A change you are trying that is not approved yet | [Evaluate an edit](cli-evaluate.md) |
| Handoff | The value one step or agent passes to the next | [Save a handoff](saved-inputs.md) |
| Saved input | A handoff captured from a workflow run, so a later prompt-scope replay can start from it | [Save a handoff](saved-inputs.md) |
| Receipt | The digest of a saved input file. Keep it apart from the file | [Save a handoff](saved-inputs.md) |
| First divergence | The first step, in order, where the baseline and the candidate differ | [Replay a whole workflow](replay-workflow.md) |
| Side effect | Anything a workflow does besides returning an answer, such as sending or writing | [Replay a whole workflow](replay-workflow.md) |
| Stand-in model | A plain function that returns the same text for the same request. The examples use one so nothing needs a model key | [Zero to first replay](https://github.com/contextplay-ai/contextplay-tutorials/blob/main/start/first-replay.md#2-what-ran) |

## Observation and the example runner

| Word | Meaning | See it in |
| --- | --- | --- |
| Track | One framework's set of examples with its own Python environment, such as `.venv-langgraph` | [Set up once](setup.md) |
| Event | One observation record | [Observe an app](observe.md) |
| Kind | The label on an event: `graph`, `agent`, `task`, `model`, `tool` or `read` | [Observe an app](observe.md) |
| Run id | A random identifier shared by every event of one run | [Observe an app](observe.md) |
| Hook | A small call in your own code that reports events with names you choose. Each framework has its own | [Examples index](examples-index.md) |
| Sink | The object that receives events from an observer | [Send observations to a service](send-observations.md) |
| Launcher | The scripts `scripts/observe.py` and `scripts/replay.py` in the examples repository. They run an example without changing its source | [Observe an app](observe.md) |
| Trace | The list of steps an arm ran, in order | [Replay a whole workflow](replay-workflow.md) |
| Planner | The program `contextplay-plan`. The launcher asks it to approve a replay before any model call runs. It runs nothing itself | [Write a replay profile](profiles.md) |
| Budget | The most model calls one command may make, all arms together | [Write a replay profile](profiles.md) |
| Binding | The name of the one call that may be edited, such as `langgraph/writer` | [Write a replay profile](profiles.md) |
| Build | A digest of the profile, the Python version and the SDK version. It differs between machines | [Write a replay profile](profiles.md) |

**Limit.** The word profile has three meanings. Each page says which one it uses.

| Where | Profile means |
| --- | --- |
| Replay with the launcher | The reviewed YAML file `replay.yaml` that registers one app for replay. See [Write a replay profile](profiles.md) |
| Observation with the launcher | One framework's section of `scripts/observe.yaml`, the list of functions to watch. See [Observe an app](observe.md) |
| CLI workspace | Which model answers. `offline` is the stand-in. See [Create a workspace](cli-workspace.md) |

## CLI workspace, evaluation and release

| Word | Meaning | See it in |
| --- | --- | --- |
| Workspace | One directory that holds a configuration file, a workflow and its history | [Create a workspace](cli-workspace.md) |
| Worker | A small Python program in the workspace's `.venv` that runs workflow steps when a replay needs them | [Create a workspace](cli-workspace.md) |
| Call, invocation | One recorded model call, with its saved inputs, request and response | [Create a workspace](cli-workspace.md) |
| Run | One execution of the workflow | [Create a workspace](cli-workspace.md) |
| Path, slot, target | The name of one call, the editable part of its context, and the two together | [Create a workspace](cli-workspace.md) |
| Visit, attempt | How many times a run reached a step, and how many times that visit was retried | [Create a workspace](cli-workspace.md) |
| Entry | The input to the whole workflow | [Create a workspace](cli-workspace.md) |
| Plan | What a replay would do, shown before any model call | [Create a workspace](cli-workspace.md) |
| Bundle, revision | The full set of instructions the workflow uses, and the digest that names it | [Evaluate an edit](cli-evaluate.md) |
| Version | A locked bundle that never changes | [Evaluate an edit](cli-evaluate.md) |
| Dataset, case, label | A list of test inputs, one input, and the exact title expected for it | [Evaluate an edit](cli-evaluate.md) |
| Development dataset | Cases you choose an edit on | [Evaluate an edit](cli-evaluate.md) |
| Holdout dataset | Fixed cases that played no part in the choice | [Evaluate an edit](cli-evaluate.md) |
| Search, trial | Scoring a fixed grid of candidates, and one candidate run on every case | [Evaluate an edit](cli-evaluate.md) |
| Grader | The rule set that decides pass or fail. The starter uses a synthetic one | [Evaluate an edit](cli-evaluate.md) |
| Evidence | A stored evaluation that ties one revision to one dataset and one outcome | [Evaluate an edit](cli-evaluate.md) |
| Channel | A named pointer to one version. The starter has `production` | [Release and roll back](cli-release.md) |
| Generation | A counter that goes up by one on every change to a channel. It refuses a change made against an old state | [Release and roll back](cli-release.md) |
| Promote, rollback | Move the channel to a version with evidence, and move it back to the revision before | [Release and roll back](cli-release.md) |
| Audit trail | The list of every change to the channel | [Release and roll back](cli-release.md) |
| Fidelity | How much of a call was recorded. Exact means the request was stored as sent. Metadata means facts about the call without its content | [Tour the Studio](studio.md) |
| Provenance | Where each message in a request came from | [Tour the Studio](studio.md) |

## Your own workflow on the platform commands

| Word | Meaning | See it in |
| --- | --- | --- |
| Workflow manifest | A YAML file that declares a workflow as data: its input, agents, model calls and the context each call receives | [Register your own workflow](platform-workflows.md) |
| Catalog | The list of workflows registered in a workspace | [Register your own workflow](platform-workflows.md) |
| Fragment, component | A named, reusable piece of context, and a fragment with a project-wide ID | [Register your own workflow](platform-workflows.md) |
| Override | A new value for one part of one call. The form an edit takes in a version | [Register your own workflow](platform-workflows.md) |
| Branch | A named pointer to a version that moves forward when you save on it | [Register your own workflow](platform-workflows.md) |
| Dataset split | The role a dataset plays: development, selection or holdout | [Register your own workflow](platform-workflows.md) |
| Experiment matrix | A list of candidate values, each run against a dataset beside the baseline | [Register your own workflow](platform-workflows.md) |
| Release evidence | A sealed record that the winner ran against the holdout cases and passed | [Register your own workflow](platform-workflows.md) |
| Review, environment, transition | A recorded decision on evidence, a named place a version is released to, and a request that changes it | [Register your own workflow](platform-workflows.md) |

## Team service

| Word | Meaning | See it in |
| --- | --- | --- |
| Team service | A shared ContextPlay service that stores state in PostgreSQL and requires a token on every request | [Run a shared team service](team-service.md) |
| Team file | The YAML file that names tenants, members and roles | [Run a shared team service](team-service.md) |
| Tenant | A group with its own separate copy of the project | [Run a shared team service](team-service.md) |
| Actor, role, token | A named member, a permission word, and the secret a client sends to say which actor it is | [Run a shared team service](team-service.md) |
| Queue, job | The list of experiments waiting to run, and one of them | [Run a shared team service](team-service.md) |
| Collector | A second listener of the team service that accepts only observation batches | [Send observations to a service](send-observations.md) |
| Delivery | The SDK's background queue between an app and the sink | [Send observations to a service](send-observations.md) |

## Framework words

| Word | Meaning | See it in |
| --- | --- | --- |
| Agent | A model call in a loop that may ask for a tool and then sees its result | [Examples index](examples-index.md) |
| Tool | A function the app runs when the model asks for it | [Examples index](examples-index.md) |
| RAG | Retrieve text that matches the question, then give it to the model as context | [Examples index](examples-index.md) |
| Middleware | LangChain's name for code that wraps each model call and tool call of an agent | [LangChain](example-langchain.md) |
| Deep agent | A main agent with middleware, a virtual file system and subagents | [Deep Agents](example-deepagents.md) |
| Streaming capture | Observation for an answer that arrives in pieces. The pieces pass through unchanged | [Streaming capture](example-streaming.md) |

## Next

- [Troubleshooting](troubleshooting.md)
- [All pages](README.md)

# Observation reference

**Look up** · Reference · event fields, kinds and launcher options

You recorded some events and want to know what a field, a status or an option means. To record your first events, start with [Record which calls ran](observe.md).

An event comes from one of two places. Your own code makes one when a call inside an `observed` block ends. The launcher, `scripts/observe.py` in the [examples repository](https://github.com/contextplay-ai/contextplay-examples), makes one when a function in its rules starts.

## Fields of an event

| Field | From your own code | From the launcher |
| --- | --- | --- |
| `format` | `1`, the version of this list of fields | The same |
| `id` | Random, one per event | The same |
| `run_id` | Shared by every call inside one `observer.run()` | Shared by the whole run of the script |
| `invocation_id` | Random, one per call | The same |
| `attempt` | `0`. An `observed` block does not count retries | `0` |
| `framework` | The name you pass | The name you type, with `google-adk` for `adk` |
| `kind` | The kind you pass | The kind in the rules |
| `boundary` | `framework_hook`. A wrapped client sends `client_request` | `framework_hook` |
| `fidelity` | `metadata`: names and ids, never content | The same |
| `path` | The names, outermost call first | The kind |
| `status` | `complete`, `error` or `cancelled` | `attempted`: the function started |
| `duration_ms` | Milliseconds from start to end | Not present |
| `parent_id` | The `invocation_id` of the call around this one | Not present |

No field holds an instruction, a message, a tool argument, a result or an error text. That is also why you cannot replay an event: there is no request in it.

A framework hook or a wrapped client can add more names and digests: `requested_model`, `observed_model`, `request_digest`, `messages_digest`, `task_id`, `checkpoint_id`, `session_id`, `native_event_id` and `source`. `Delivery` refuses every other field, such as `prompt`.

## Kinds

| Kind | Use it for |
| --- | --- |
| `model` | A model call |
| `tool` | A tool call |
| `agent` | One agent at work |
| `graph` | A whole graph or crew |
| `task` | A unit of work, such as a script or a crew's task |
| `read` | A read of a file or a memory entry |
| `provider` | One request to the model's provider, from a wrapped client. The launcher's rules do not accept it |

## In your own code

| You want | Do this |
| --- | --- |
| One run id for several calls | Put them inside one `with observer.run():`. Without it, every call gets its own run id |
| A call inside another call | Nest the blocks. The inner event has both names in `path`. It arrives first, because it ends first |
| An async call | Put the same `with` block around the `await` |
| Events in a service instead of a list | [Send observations to a service](send-observations.md) |
| A ready hook for your framework | The [integration notes](integrations.md) for [LangChain](integrations.md#langchain), [LangGraph](integrations.md#langgraph), [Deep Agents](integrations.md#deep-agents), [Google ADK](integrations.md#google-adk) and [CrewAI](integrations.md#crewai) |

- **Names** have up to 128 letters, digits or `.` `_` `:` `/` `@` `-`, and start with a letter or a digit. Any other name is not recorded, and the event shows its kind instead.
- **A failing call** gives an event with the status `error`. The error itself still reaches your app.
- **A failing sink** does not stop your app. The sink is the function you gave to `Delivery`. If it raises an error, those events are lost and your app goes on.
- **A slow sink** does not slow your app down. `Delivery` holds up to 64 waiting events and passes them on in groups of up to 8. When it is full, new events are dropped. `Delivery(sink, capacity=256)` holds more.
- **`delivery.metrics()`** counts what happened to them. A counter that is still zero is missing, so read it with `.get("metadata_dropped", 0)`. [Count lost events](send-observations-reference.md#count-lost-events) lists the names.
- **`delivery.close()`** waits up to 3 seconds and returns `True` when nothing is left to pass on.

## Launcher options

```text
observe.py [--config FILE] [--out FILE] [--collector URL] FRAMEWORK SCRIPT [ARGUMENTS]
```

| Part | What it does |
| --- | --- |
| `FRAMEWORK` | `python`, `langchain`, `langgraph`, `deepagents`, `adk` or `crewai` |
| `SCRIPT` | Runs once, in the same process, with its usual permissions and effects |
| `ARGUMENTS` | Everything after the script goes to the script |
| `--config FILE` | Uses your rules instead of `scripts/observe.yaml` |
| `--out FILE` | Saves a report in a new file that only you can read |
| `--collector URL` | Also sends the events to a workspace on your own machine. It needs the whole address, shown below |

The launcher needs Python 3.12 or later. It leaves the script's output, errors and exit code as they are, and it never runs the script twice. The summary line goes to the error stream, so in a pipe it can appear before the script's own output.

The launcher does not read function arguments or model answers, and it does not see native extensions or child processes. If the script makes paid calls or changes data, use its test mode.

For a workspace that you started with `contextplay serve`, the address for `--collector` is:

```text
http://127.0.0.1:8417/v1/projects/studio/platform/workflows/research/observations
```

`contextplay platform show research observations` lists what arrived. A [team service](team-service.md) refuses these events, because the launcher sends no token. Report to a team from [your own code](send-observations.md).

[Troubleshooting](troubleshooting.md#observation) explains the launcher's messages.

A report holds `run_id`, `framework`, `script_status`, `entries` (the counts), `dropped` and `events`.

## Launcher rules

A rules file maps function names to kinds. This one shows the four forms a name can have:

```yaml
python:
  script:
    <module>: task
    lookup: tool
    Desk.answer: agent
    Desk.answer.<locals>.phrase: model
```

| Name | Which function |
| --- | --- |
| `<module>` | The script itself starting |
| `lookup` | A function at the top level of the file |
| `Desk.answer` | A method of the class `Desk` |
| `Desk.answer.<locals>.phrase` | A function defined inside that method |

A name that matches nothing is not an error. It gives no events. The same goes for a function in a file that the script imports: `script:` covers one file.

## Versions the launcher expects

The launcher can count the model calls inside a framework. Leave out `--config` and write the framework's name instead of `python`. `scripts/observe.yaml` then says which functions to count, and the exact version they were checked in.

| Framework | Expected versions | Kinds it counts |
| --- | --- | --- |
| `langchain` | langchain 1.7.0, langchain-core 1.9.5 | `model`, `tool` |
| `langgraph` | langgraph 1.3.3, langchain-core 1.9.5 | `graph`, `model`, `tool` |
| `deepagents` | deepagents 0.7.53, langgraph 1.3.3, langchain-core 1.9.5 | `graph`, `model`, `tool` |
| `adk` | google-adk 2.16.1 | `agent`, `model`, `tool` |
| `crewai` | crewai 1.15.52 | `graph`, `task`, `agent`, `model`, `tool` |
| `python` | None | `task`, for the script itself. Your own rules can count more |

With any other version the launcher stops before your script runs. You have two ways out:

- Install the expected versions in the script's environment. For LangGraph, LangChain and Deep Agents, this is enough: `.venv/bin/python -m pip install langgraph==1.3.3 langchain-core==1.9.5`.
- Copy `scripts/observe.yaml`, change the version, and pass your copy with `--config`. Then check that the counts are what you expect: the functions may have moved.

## Next

- [Record which calls ran](observe.md)
- [Send observations to a service](send-observations.md)
- [Troubleshooting](troubleshooting.md)

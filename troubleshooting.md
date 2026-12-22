# Troubleshooting

**Look up** · Reference · nothing to install

Something printed an error. Find the message below, read the likely cause, apply the fix. Every row was reproduced while the pages in this handbook were written.

## Start with these three checks

Most problems on the example pages come from one of three things.

| Check | Why |
| --- | --- |
| Use the environment's interpreter, such as `.venv-langgraph/bin/python`, never `python3` | The SDK and the framework are installed only in that environment |
| Run the planner `export` line from [Set up once](setup.md) in every new terminal, with an absolute path | A missing or relative planner path refuses every replay |
| Save your own scripts under `my-app/`, never in the examples root | The folders `langgraph/`, `langchain/`, `deepagents/` and `crewai/` in the examples root hide the installed packages of the same name |

## Setup and environments

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `uv: command not found` or `cargo: command not found` | The tool is not installed, or the terminal is old | Install it, then open a new terminal |
| `ModuleNotFoundError: No module named 'contextplay'` | The command used `python3` or another environment | Use the `.venv-<track>/bin/python` path shown on the page |
| `A virtual environment already exists` from `uv venv` | You created this environment on an earlier page | Skip the two `uv` lines |
| `ModuleNotFoundError: No module named 'langgraph.graph'` or `'langchain.agents'` | A script in the examples root, or `python -c` run from it, imported the local folder | Save the script under `my-app/` |
| `ImportError: cannot import name 'create_deep_agent' from 'deepagents'` | The same cause, for Deep Agents | Save the script under `my-app/` |
| `ImportError: cannot import name 'Agent' from 'crewai'` | The same cause, for CrewAI | Save the script under `my-app/`, and use `python -P -c` for one-line commands |
| `ModuleNotFoundError: No module named 'google.adk'` or `'crewai'` | The command used another track's environment | Use `.venv-adk` or `.venv-crewai` |
| `ModuleNotFoundError` for a helper such as `kit`, `watch`, `show` or `rag` | A file from an earlier step is missing from `my-app/` | Save every file the page lists, under the exact name |

## Observation

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `Observation setup failed before execution: [Errno 17] File exists` | The `--out` file already exists | Delete it or choose a new name |
| `... differs from the profile pin ...` | An installed package differs from the version in the rules file | Recreate the environment |
| `No package metadata was found for ...` | The track name does not match the environment | Use the track the environment was built for |
| `Invalid qualified name or observation kind` | The rules file uses an unknown kind | Use `graph`, `agent`, `task`, `model`, `tool` or `read` |
| The summary says `no matching entries` | No rule matched a function that ran. A misspelt name is not an error | Check the function names in your copy of `observe.yaml` |
| `Use a numeric loopback HTTP observations endpoint` | The collector address is not a loopback address | Use `http://127.0.0.1:<port>/observations` |
| `ContextPlay collector unavailable. No workflow retry was attempted.` | Nothing is listening at the collector address | Start the collector or drop the option. The app's own result is not affected |
| The summary line appears before the app's output | The summary goes to the error stream and the output was piped | Read it in a terminal, or set `PYTHONUNBUFFERED=1` |
| A CrewAI hook shows `graph`, `task` and `agent` events but no `model` events | The model class does not announce its calls to CrewAI | See [CrewAI](example-crewai.md), which shows the lines to add |

## Replay with the example launcher

The launcher prints one message for every refusal: `Experiment refused. Check the pinned script, dependencies, planner, inputs and budget.` Use this table to find the cause. [Write a replay profile](profiles.md) gives you a small helper that prints the real reason.

| When it is refused | Likely cause | Fix |
| --- | --- | --- |
| On every replay command | The planner variable is not set in this terminal, or its path is relative | Run the `export` line with an absolute path |
| After you edited an example file | The file no longer matches the digest in its profile | Restore it with `git checkout`, or review the file and update the profile |
| With `--input` in prompt scope | The input does not match the profile's pattern | For the tide example, pass a 24-hour `HH:MM` time |
| With `--input` in workflow scope | The scope expects a full entry, not a bare value | For the tide example, pass a full board line ending in a full stop |
| With an empty `--edit` | An edit cannot be empty | Pass one line of text |
| Only with `--compare` in workflow scope | The profile's budget is lower than the comparison needs | Restore the profile, or drop `--compare` |
| With `--save` | The target file exists, or the scope is prompt | Use a new file name and workflow scope |
| With `--saved` | The file changed, the receipt is wrong or empty, `--input` was also given, the saved input is over an hour old, or the build changed | Save a new handoff and use its receipt |

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `json.decoder.JSONDecodeError: Expecting value` when reading `run.json` | A refused save left an empty file | Fix the refusal, then save again |
| `ValueError: unknown step or field` | The edit names a step or field that is not in the release | Use names that exist in the release |
| `ValueError: wrong selected step` | In prompt scope, the saved input names a different step from the edit | Make them match |
| `TypeError: incompatible field type` | The edit's value has a different type from the field | Pass the same type |
| The candidate equals the baseline and the report says `visited` is false | The model call did not go through the function ContextPlay swaps | Route the call through it. See [Deep Agents](example-deepagents.md) |
| `TypeError: workflow must be a synchronous callback` | The workflow function is `async` | Keep it synchronous and run the event loop inside |
| `TypeError: object dict can't be used in 'await' expression` | The LangGraph hook wraps a function that is not `async` | Write the node as `async def` |

## Node.js

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `Cannot find package 'contextplay'` | The script is outside the project directory | Run `npm install contextplay@0.1.0` in the project, and keep files under it |
| `infer must be a synchronous callback` | The model function is `async` | Use a synchronous stand-in for comparisons |
| `prompt invocation inputs required` | Prompt scope has no saved input | Pass `snapshot` with the step and its inputs |
| `workflow entry required` | Workflow scope has no entry | Pass `entry` |
| `Cannot find module '.../sdk/typescript/dist/index.js'` from `streaming/push.mjs` | That import exists only in a core checkout | Use the copy described in [Streaming capture](example-streaming.md) |

## CLI workspace

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `Run contextplay init in an empty directory` | The directory has files, for example `.venv` | Make a new directory and run `init` first |
| `Create .venv and install contextplay[worker]==0.1.0 in it before running this workspace` | The worker is not installed. Release 0.1.0 needs it for every command. Later releases need it only when the command can start it: `replay` in `workflow`, `node` or `branch` mode (with `--dry-run` too), `search`, `evaluate`, `promote`, `rollback`, `platform`, `serve`, `worker`, or `api` with a file or a `platform/` endpoint | Run the environment lines on the page inside the workspace. After 0.1.0, `workspace`, `calls`, `draft`, `version`, `case`, other `api` reads and `replay` in its other modes work without the worker |
| `CONFIG_ERROR: No such file or directory` | You are not in the workspace directory | Change into it |
| ``CONFIG_ERROR: unknown field `layout_limits`, expected one of ...`` | `config.yaml` has a top-level key that ContextPlay does not know. The message names it and its line | Correct the spelling or remove the key |
| `error sending request for url` | `CONTEXTPLAY_URL` is set, so the CLI calls a server | Unset it |
| `{"code":"CLI_ERROR","message":"Set the remote URL to an origin without a path, query or fragment"}` | `--remote` or `CONTEXTPLAY_URL` holds more than an origin, such as `http://127.0.0.1:8417/v1` | Keep the scheme, host and port only: `http://127.0.0.1:8417` |
| `{"code":"HTTP_ERROR","message":"Failed to buffer the request body: length limit exceeded","status":413}` | The request body is over the size limit, 1 MiB in a local workspace | Send a smaller entry or file |
| `HOST_DENIED` "Open the local server as localhost or its loopback address" | The browser or client reached the local server under another host name | Open it as `localhost` or `127.0.0.1`, with the port that `serve` printed |
| `Address already in use` from `contextplay serve` | Another program uses the port | Stop it, or pass `--listen 127.0.0.1:<port>` |
| `UNSUPPORTED_PROMPT`, or the Studio alert "Select an approved local instruction" | The instruction is not one of the three the starter allows | Use one exactly as listed, with its final full stop |
| `STALE_PLAN` | The options differ from the dry run that gave the digest | Dry-run again with the same options |
| `calls --run` prints `[]` for a run that exists | Release 0.1.0 searches only the 50 newest calls. Later releases read the whole run | Read the run through `contextplay api` as [Create a workspace](cli-workspace.md) shows |
| `NOT_FOUND` after a step that used a shell variable | The variable is empty in a new terminal | Read the id back from the saved JSON file |
| `POLICY_DENIED` from `case` or `search` | The dataset is the holdout | Use the development dataset |
| `STALE_GENERATION` | The channel has moved since you read it | Read the channel again and pass its current generation |
| `HOLDOUT_FAILED` with passing evidence | The evidence is from the development dataset or an earlier generation | Evaluate on the holdout again now, and use the new id |
| An evaluation reads one short, such as **4/5 passed**, with every row passing | A saved case's label is not equal to the generated title | Save the case with the exact expected title, or with no label |
| Every **Publish** button is disabled | The evidence is from development, stale, or already in production | Run a new holdout evaluation |
| `ROLLBACK_UNAVAILABLE`, or **Roll back** disabled | The channel is at generation 1 | There is nothing to undo yet |

## Your own workflow on the platform commands

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `CONFLICT` "Workflow ID has already been registered" | The manifest's `id` is taken | Change the `id` |
| `NOT_FOUND` with `--queue` | Queued runs need the team service | Drop `--queue` in a local workspace |
| `INVALID_INPUT` "... must be a nonempty string" | A shell variable is empty | Rerun the step that sets it |
| `BOUNDARY_REQUIRED` | A scoped plan needs an earlier agent's output | Add `--boundary-run` with a completed workflow run |
| `BUDGET_EXCEEDED` | `--max-calls` is lower than the plan needs | Raise it |
| `--check` exits 1 with a normal result | The experiment has no holdout dataset, so there is no release evidence | Add a holdout dataset to the matrix |
| `POLICY_DENIED` "A governed team is required" | The action needs the team service | It cannot run in a local workspace |

## Team service and sending observations

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `Unset CONTEXTPLAY_URL to serve locally` | The variable is set in the terminal that starts a listener | Unset it, start the listener, then set it again for clients |
| `The collect command requires collector.split` | The team file lacks the collector block | Add it and restart both listeners |
| `UNAUTHORIZED` | No token, or a token the service does not know | Load the team's tokens and pass one |
| `FORBIDDEN` "No access to this operation" | The member's roles do not cover the operation | Use a member with the role |
| A job stays `queued` | No worker has run | Run the worker once |
| The app reports `"delivered": 0` with `export_failed` above zero | The collector is stopped, the address is wrong, or the token is wrong. The SDK does not retry, and all three look the same | Check the collector, the address and the token, then send again |
| `Unknown route on this listener` | A command went to the collector port, or observations went to the API port | Use the API port for commands and the collector port for observations |

## Next

- [Glossary](glossary.md)
- [All pages](README.md)

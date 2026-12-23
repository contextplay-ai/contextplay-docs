# Troubleshooting

**Look up** · Reference · nothing to install

Something printed an error, or a result does not look like the page. Search this page for a few words of the message, read the cause, then apply the fix. Every message here was seen while the handbook was written. A row that comes from a provider's documentation instead says **Not verified here.**

## Start with these four checks

| Check | Why |
| --- | --- |
| Run your file with the folder's own Python, `.venv/bin/python file.py`, never `python3 file.py` | ContextPlay and your framework are installed only there |
| Run the `export` line with your key again in every new terminal | A key you export is gone when the terminal closes |
| Give each framework its own folder and `.venv` | CrewAI needs an older `anthropic` package than the other pages |
| Check that `.venv/bin/python --version` prints 3.11 or later | With an older Python, pip stops with `No matching distribution found for contextplay`. Install a newer [Python](https://www.python.org/downloads/), delete `.venv` and create it again with that one, for example `python3.13 -m venv .venv` |

## Keys and models

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `Anthropic authentication failed: no API key or authorization credentials were provided`, `Could not resolve authentication method`, `Missing Anthropic API Key`, or `ANTHROPIC_API_KEY is required for model` | The Claude key is not set in this terminal. Each framework says it in its own words | Run the `export ANTHROPIC_API_KEY` line again |
| `Missing credentials`, or `AuthenticationError: OpenAIException` with Google ADK | The OpenAI key is not set in this terminal. Google ADK also prints the second message when OpenAI refuses the key | Run the `export OPENAI_API_KEY` line again. If the message comes back, create a new key |
| `OPENAI_API_KEY is required for model` with CrewAI | `MODEL` is left over from another framework, or the OpenAI key is not set | For Claude, run `unset MODEL`. For OpenAI, run the `export OPENAI_API_KEY` line again |
| `Unable to infer model provider` with LangGraph, LangChain or Deep Agents, or `LLM Provider NOT provided` with Google ADK | `MODEL` has another framework's form | Run `unset MODEL`, or use [the form for your framework](example-real-models.md#2-choose-a-model) |
| `Connection error`, `Connection refused`, `Connection to ... failed` or `Cannot connect to host` | Your computer cannot reach the provider | Check your network or proxy |
| A `400` error that mentions `thinking` | A replay sent Claude's hidden reasoning under a new instruction. Claude can refuse it, because it belongs to the old one | Leave it out with `plain(...)`, as [level 3](example-langgraph-one-tool.md) of the examples does |
| An answer is empty or stops early | The model declined, or the answer hit the length limit | Print the model's stop reason in `infer`. `refusal` means it declined, `max_tokens` means it was cut off. **Not verified here.** |

**Not verified here.** The examples were not run against the live services. The providers' documentation explains these answers:

| Answer | What it means | What to do |
| --- | --- | --- |
| `401` | The key is wrong, has expired or was deleted | Create a new key and set it |
| `404` | The model name is wrong, or your account cannot use that model | Run `unset MODEL`, or choose another model |
| `400` with `must have data retention enabled` | Your organization has zero data retention | Use Claude Opus 5.5 |
| `402` | There is a problem with the payment details of your Anthropic account | Check them in the Claude Console |
| Any answer that mentions credit, `insufficient_quota`, a spend limit or a usage limit | Your account needs credit or a higher limit | Add credit or raise the limit in the provider's console. Waiting a minute does not help |
| Any other `429` | Too many requests | Wait a minute and run it again |

OpenAI may also ask you to verify your organization before you can use a model. See its [organization settings](https://platform.openai.com/settings/organization/general) and [limits](https://platform.openai.com/settings/organization/limits).

[Choose a model and set up your key](example-real-models.md) explains both providers.

## Experiments in your code

Python and Node.js print the same messages unless a row says otherwise. The fixes show Python.

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `unknown step or field` | The first two arguments of `Edit` are not names from `RELEASE` | Copy the names from `RELEASE` |
| `KeyError` with a step name, or `unknown workflow step` in Node.js | `invoke` was called with a name that is not in `RELEASE` | Use the same name in both places |
| `incompatible field type` | The new value has another type than the old one | Pass text for text, a number for a number |
| `prompt invocation inputs required` | Prompt scope has no saved call | Pass `snapshot=saved` |
| `workflow entry required` | Workflow scope has no input | Pass `entry=question` |
| `wrong selected step` | The saved call and the edit name different steps | Pick the call you want from `first["calls"]` |
| `choose prompt or workflow` | The first argument of `run` is another word | Use `"prompt"` or `"workflow"` |
| `release mismatch` | A text in `RELEASE` changed after the call was saved | Save the call again, or see [Save a call and replay it later](saved-inputs.md) |
| `original request cannot be reconstructed` | `render` or the saved input changed after the call was saved | Save the call again, or pass only `step` and `inputs` |
| `CanonicalizationError: unsupported type` in Python | The saved call holds framework objects, such as LangChain messages | Pass only `step` and `inputs` |
| `canonicalization requires a JSON value` in Node.js | The saved call holds a date or an `undefined` field | Pass only `step` and `inputs`, or build the request from plain values |
| `infer must be a synchronous callback`, also with `render` or `workflow` | The function is an `async def` | Make it a plain function. For an async app, see [If your app looks different](your-own-app.md#if-your-app-looks-different) |
| `is not JSON serializable` when you save a call | An input, a request or an answer holds an object | Return plain text, lists and dictionaries from `render` and `infer` |
| `0 model calls`, `IndexError` on `first["calls"]`, or `visited` is `False` in every run | The app called the model directly, so ContextPlay saw nothing | Send every model call through `invoke` |
| `visited` is `False` in one run | That run took a path without the edited step | Nothing is broken. [LangGraph: edit one side of a branch](example-langgraph-branch.md) shows how to read it |
| Both answers already show the edit | The new sentence is in `RELEASE` and in `Edit` | Take it out of `RELEASE`. Or keep it there and put your next idea in `Edit` |
| The run does not end | The model keeps asking for tools | Press `Ctrl+C`, then check the tool descriptions and what the tools return |

## Observation

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `Observation setup failed before execution: [Errno 17] File exists` | The `--out` file already exists | Delete it or choose a new name |
| `... differs from the profile pin ...` | An installed package is newer or older than the launcher expects | Install the version that the message names, or see [the expected versions](observe-reference.md#versions-the-launcher-expects) |
| `No package metadata was found for ...` | The framework you named is not in this environment | Name the framework the environment was built for |
| `Invalid qualified name or observation kind` | The rules file uses an unknown kind | Use `graph`, `agent`, `task`, `model`, `tool` or `read` |
| The summary says `no matching entries` | No rule matched a function that ran. A misspelt name is not an error | Check the function names in the rules file that you pass with `--config`. The launcher counts only functions in the script file itself |
| `Use a numeric loopback HTTP observations endpoint` | The address uses a name such as `localhost`, or does not end in `/observations` | Copy [the whole address](observe-reference.md#launcher-options) |
| `ContextPlay collector unavailable. No workflow retry was attempted.` | Nothing is listening at the address, the address is not complete, the service does not know the workflow, or it is a team service | Start the workspace and copy [the whole address](observe-reference.md#launcher-options), or drop the option. The app's own result is not affected |
| The summary line appears before the app's output | The summary goes to the error stream and the output was piped | Read it in a terminal, or set `PYTHONUNBUFFERED=1` |
| `TypeError: object dict can't be used in 'await' expression` | The LangGraph hook wraps a function that is not `async` | Write the node as `async def` |
| A CrewAI hook shows `graph`, `task` and `agent` events but no `model` events | The model object is not in the `Listener` list | Add the `llm` that `infer` calls to that list. See [CrewAI](integrations.md#crewai) |

## Replay with the example launcher

The launcher prints one message for every refusal: `Experiment refused. Check the pinned script, dependencies, planner, inputs and budget.` Use this table to find the cause. [Write a replay profile](profiles.md#6-change-the-script-and-see-it-refused) has a small helper that prints the real reason, and the [profile reference](profiles-reference.md#refusals) lists every reason.

| When it is refused | Likely cause | Fix |
| --- | --- | --- |
| On every replay command | The planner variable is not set in this terminal, or its path is relative | Run the `export` line with an absolute path |
| After you edited an example file | The file no longer matches the digest in its profile | Restore it with `git checkout`, or review the file and update the profile |
| With `--input` | The input does not fit the pattern in the profile, and each scope has its own | Look at `text_pattern` for `prompt` and at `input_pattern` for `workflow` |
| With an empty `--edit` | An edit cannot be empty | Pass one line of text |
| Only with `--compare` in workflow scope | The profile's budget is lower than the comparison needs | Restore the profile, or drop `--compare` |
| With `--save` | The target file exists, or the scope is prompt | Use a new file name and workflow scope |
| With `--saved` | The file changed, the receipt is wrong or empty, `--input` was also given, the saved input is over an hour old, or the build changed | Save a new handoff and use its receipt |

## Node.js

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `Cannot find package 'contextplay'` or `Cannot find module` | You are in another folder, a file has another name, or the packages are missing | Go to the folder with `package.json`, check the file names and run the `npm install` line again |
| `Command failed` with `ask.mjs` in it | The script that calls Claude stopped. Its own error is printed first | Read the first error in the output. Often the key is missing |
| `infer must be a synchronous callback`, or `infer must return a synchronous result` | The function is `async` or returns a promise | Move the part that needs `await` into a small script, as [level 1](example-node-simple-prompt.md) does with `ask.mjs` |
| `Cannot read properties of undefined (reading 'text')` | The reply holds no text. The model declined, or it asked for a tool again in a prompt replay | Print the reply before you read its text |

## CLI workspace

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `Run contextplay init in an empty directory` | The directory has files, for example `.venv` | Make a new directory and run `init` first |
| `Create .venv and install contextplay[worker]==0.1.0 in it before running this workspace` | The worker is not installed. Every command that uses the workspace needs it. In later versions, these work without it: `workspace`, `calls`, `draft`, `version`, `case`, `replay` in `inspect`, `call`, `prompt` or `rebuild` mode, and `api` without a file, outside `platform/` | Run the last two lines of [step 2](cli-workspace.md#2-create-a-workspace) inside the workspace |
| `CONFIG_ERROR: No such file or directory` | You are not in the workspace directory | Change into it |
| `CONFIG_ERROR` with `unknown field` or `missing field` | A key in `config.yaml` is misspelled | The message names the misspelled key, or the key that it did not find. Correct it |
| A change in `config.yaml` has no effect | `baseline`, `seed_demo_invocation` and the cases of `titles-dev` are read once, when the first command creates the database | Change production with [`promote`](cli-release.md), add a case with [`case`](cli-evaluate.md#5-add-a-case), or start a new workspace |
| `calls --run` prints `[]` for a run that exists | Version 0.1.0 searches only the 50 newest calls. Later versions read the whole run | Run `contextplay api runs/<run>/calls` |
| `error sending request for url` | `CONTEXTPLAY_URL` is set, so the CLI calls a server | Unset it |
| `Expected a JSON project response`, or in later versions `HTTP_ERROR` with `"status":413` | The entry or input file is over 1 MiB | Use a smaller file |
| `Set the remote URL to an origin without a path, query or fragment` | Later versions only. `--remote` or `CONTEXTPLAY_URL` holds more than scheme, host and port | Write `http://127.0.0.1:8417` |
| `error decoding response body` | Another program answers at the address in `CONTEXTPLAY_URL` or `--remote` | Use the address that `contextplay serve` printed |
| `HOST_DENIED` | Later versions only. The browser or a client reached the local server under another name than `localhost` | Open `http://127.0.0.1:8417`, or the port that `serve` printed |
| `Address already in use` from `contextplay serve` | Another program uses the port | Stop it, or pass `--listen 127.0.0.1:<port>` |
| `UNSUPPORTED_PROMPT`, or the Studio alert "Select an approved local instruction" | The instruction is not one of the three the starter allows | Use one exactly as listed, with its final full stop |
| `STALE_PLAN` | The options differ from the dry run that gave the digest | Dry-run again with the same options |
| `NOT_FOUND` after a step that used a shell variable | The variable is empty in a new terminal | Run the step that sets it again |
| `POLICY_DENIED` from `case` or `search` | The dataset is the holdout | Use the development dataset |
| `STALE_GENERATION` | The channel has moved since you read it | Read the channel again and pass its current generation |
| `HOLDOUT_FAILED` with passing evidence | The evidence is from the development dataset or an earlier generation | Evaluate on the holdout again now, and use the new id |
| An evaluation reads one short, such as **4/5 passed**, with every row passing | A saved case's label is not equal to the generated title | Save the case with the exact expected title, or with no label |
| Every **Publish** button is disabled | The evidence is from development, stale, or already in production | Run a new holdout evaluation |
| `ROLLBACK_UNAVAILABLE`, or **Roll back** disabled | The channel is at generation 1 | There is nothing to undo yet |

## Your own workflow on the platform commands

The workflow reference explains what `contextplay platform` answers:

- [Messages and fixes](platform-workflows-reference.md#messages-and-fixes): `CONFLICT`, `INVALID_INPUT`, `BOUNDARY_REQUIRED`, `BUDGET_EXCEEDED` and others.
- [Run a test in CI](platform-workflows-reference.md#run-a-test-in-ci): why `--check` exits with 1.
- [What needs the team service](platform-workflows-reference.md#what-needs-the-team-service): `NOT_FOUND` with `--queue`, and `A governed team is required`.

When a step of the guide looks different, read [If it does not match](platform-workflows.md#if-it-does-not-match) there.

## Team service and sending observations

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `Unset CONTEXTPLAY_URL to serve locally` | The variable is set in the terminal that starts a listener | Unset it, start the listener, then set it again for clients |
| `The collect command requires collector.split` | The team file lacks the collector block | Add it and restart both listeners |
| `UNAUTHORIZED` | No token, or a token the service does not know | Load the team's tokens and pass one |
| `FORBIDDEN` "No access to this operation" | The member's roles do not cover the operation | Use a member with the role |
| A job stays `queued` | No worker has run | Run the worker once |
| The app prints `delivered 0 lost 1`, or `delivery.metrics()` shows `export_failed` above zero | The collector is stopped, the address is wrong, or the token is wrong. The SDK does not retry, and all three look the same | Check the collector, the address and the token, then send again |
| `Unknown route on this listener` | A command went to the collector port, or observations went to the API port | Use the API port for commands and the collector port for observations |

## Next

- [Glossary](glossary.md)
- [All pages](README.md)

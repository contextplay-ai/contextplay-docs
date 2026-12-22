# Run a shared team service on one machine

**Advanced** · 45 minutes · Rust, Python 3, PostgreSQL 16 tools, openssl · offline

Until now ContextPlay has lived in one folder on your laptop, and anyone who could open that folder could do anything. A team wants one shared copy: an author who runs replays, a colleague who may only look, and a partner group that sees none of it. How do you start that shared service, give each person their own access, and hand slow work to a background process?

This page is a single-machine trial with synthetic data. It is not production guidance. It makes no claim about security, capacity or availability. The database accepts local connections without a password, and every key lives in a plain file in the demo directory. Use it to learn the moving parts, then delete it.

## What you will do

- Create a throwaway PostgreSQL database inside the demo directory and see **contextplay|8444**.
- Write a team file with three synthetic members and start the service: **ContextPlay at http://127.0.0.1:8442**.
- Watch the service refuse a caller with no token: **A valid project credential is required**.
- Watch it refuse a member without the right role: **No access to this operation**.
- Run a replay from a client with the author's token and get **Keyboard shortcuts for beginners**.
- Queue an experiment, see **queued 0**, run the worker, and see **complete 1**.

## Before you begin

You need the ContextPlay CLI from [setup](setup.md), plus three PostgreSQL 16 command line tools (`initdb`, `pg_ctl`, `psql`) and `openssl` and `curl` on your `PATH`. This page was run with PostgreSQL 16.11 installed through Homebrew. It does not install PostgreSQL for you.

Check the two versions.

```sh
contextplay --version
initdb --version
```

```text
contextplay 0.1.0
initdb (PostgreSQL) 16.11 (Homebrew)
```

![Terminal showing this command and its output](screenshots/term-286761c1fd45.png)

Create the demo workspace. If you already have a `contextplay-demo` directory from another page, use a new empty directory for this one.

```sh
unset CONTEXTPLAY_URL CONTEXTPLAY_CONFIG CONTEXTPLAY_TOKEN
mkdir contextplay-demo
cd contextplay-demo
contextplay init
python3 -m venv .venv
.venv/bin/python -m pip install --quiet 'contextplay[worker]==0.1.0'
```

```text
{"config":"config.yaml","status":"initialized","worker":"contextplay[worker]==0.1.0"}
```

![Terminal showing this command and its output](screenshots/term-0499e5f6e71b.png)

`pip` may also print a notice about a newer pip version. `contextplay init` writes `config.yaml` and a starter workflow with synthetic data. The project in that file is named `studio`. The virtual environment holds the Python worker that runs the offline model. Stay in `contextplay-demo` for the whole page, in one terminal.

This page uses two loopback ports: 8442 for the service and 8444 for PostgreSQL. Port 8443 is used by [Send observations to a service](send-observations.md). They are arbitrary free ports, chosen so that nothing here touches a PostgreSQL you already run on its usual port.

## 1. Create a throwaway database

A local ContextPlay project keeps its data in one SQLite file. A team service keeps shared state in PostgreSQL instead, so that several processes can read and write it at once. You create a private PostgreSQL cluster (a data directory plus one server process) that belongs only to this trial.

```sh
initdb -D pgdata -U contextplay -A trust -E UTF8 > initdb.log
pg_ctl -D pgdata -o "-p 8444 -c listen_addresses=127.0.0.1 -c unix_socket_directories=''" -l pg.log -w start
psql -XAt "host=127.0.0.1 port=8444 user=contextplay dbname=postgres" -c "select current_user, current_setting('port')"
```

```text
waiting for server to start.... done
server started
contextplay|8444
```

![Terminal showing this command and its output](screenshots/term-fdafa88636cf.png)

What this shows:

- `initdb -D pgdata` creates a new, empty cluster in the `pgdata` folder. `-U contextplay` names its only user. `-E UTF8` sets the text encoding.
- `-A trust` lets any local connection in without a password. That is acceptable only because this is a throwaway on loopback.
- `pg_ctl ... start` starts a server for that folder. `-p 8444` sets the port. `listen_addresses=127.0.0.1` keeps it on this machine. The empty `unix_socket_directories` stops it from creating a socket file outside the demo directory. `-l pg.log` sends the server log to a file.
- `psql` connects and prints the user and port. **contextplay|8444** proves you reached your own cluster and not another one.

**If it does not match:** if `pg_ctl` reports that the server could not start, read `pg.log`. Another process may already use port 8444.

## 2. Generate keys and tokens

The service reads every secret from an environment variable, never from the team file. You generate seven values and keep them in one file, `team.env`.

```sh
{
  echo "export CONTEXTPLAY_DB_URL='host=127.0.0.1 port=8444 user=contextplay dbname=postgres'"
  for name in SIGNING_KEY SANDBOX_KEY PARTNER_KEY AUTHOR_TOKEN WATCHER_TOKEN PEER_TOKEN; do
    echo "export CONTEXTPLAY_${name}='$(openssl rand -base64 32)'"
  done
} > team.env
chmod 600 team.env
. ./team.env
cut -d= -f1 team.env
```

```text
export CONTEXTPLAY_DB_URL
export CONTEXTPLAY_SIGNING_KEY
export CONTEXTPLAY_SANDBOX_KEY
export CONTEXTPLAY_PARTNER_KEY
export CONTEXTPLAY_AUTHOR_TOKEN
export CONTEXTPLAY_WATCHER_TOKEN
export CONTEXTPLAY_PEER_TOKEN
```

![Terminal showing this command and its output](screenshots/term-e6ef98df2745.png)

What this shows:

- `openssl rand -base64 32` prints 32 random bytes as Base64 text. The service requires exactly that shape for each key and token.
- `chmod 600` makes the file readable only by you. `. ./team.env` loads the values into this terminal. `cut` prints the names without the values.

| Variable | What it is |
| --- | --- |
| `CONTEXTPLAY_DB_URL` | How the service reaches PostgreSQL. |
| `CONTEXTPLAY_SIGNING_KEY` | The service's own key. It signs the release information that the service hands out. This page does not use the signatures. |
| `CONTEXTPLAY_SANDBOX_KEY`, `CONTEXTPLAY_PARTNER_KEY` | One key per tenant. The service uses it to encrypt that tenant's stored project data. |
| `CONTEXTPLAY_AUTHOR_TOKEN`, `CONTEXTPLAY_WATCHER_TOKEN`, `CONTEXTPLAY_PEER_TOKEN` | One token per member. A token is the secret a client sends to say who it is. |

**If it does not match:** if you open a second terminal later, run `. ./team.env` there too. Keep the file as it is: the service and the worker read these values each time they start.

## 3. Write the team file

The team file is a YAML file that tells the service who may use it. It introduces four terms.

| Term | Meaning | In this trial |
| --- | --- | --- |
| Project | The ContextPlay workspace being shared. Its name comes from `config.yaml`. | `studio` |
| Tenant | A group that has its own separate copy of the project. Step 11 shows what a member of one tenant sees of the other tenant's work. | `sandbox`, `partner` |
| Actor | A named member of a tenant. | `author`, `watcher`, `peer` |
| Role | A permission word. An actor holds a list of roles, and each operation needs certain roles. | `viewer`, `payload`, `editor`, `replay` |

Save the file.

```sh
cat > team.yaml <<'EOF'
database_env: CONTEXTPLAY_DB_URL
signing_key_env: CONTEXTPLAY_SIGNING_KEY
objects: .contextplay/objects
manifest_seconds: 300
review_seconds: 3600
lease_seconds: 60
poll_ms: 500
tenants:
  - name: sandbox
    key_env: CONTEXTPLAY_SANDBOX_KEY
    members:
      - actor: author
        token_env: CONTEXTPLAY_AUTHOR_TOKEN
        roles: [viewer, payload, editor, replay]
      - actor: watcher
        token_env: CONTEXTPLAY_WATCHER_TOKEN
        roles: [viewer, payload]
  - name: partner
    key_env: CONTEXTPLAY_PARTNER_KEY
    members:
      - actor: peer
        token_env: CONTEXTPLAY_PEER_TOKEN
        roles: [viewer, payload]
EOF
```

This block prints nothing. Here is what each line is for.

| Field | Meaning |
| --- | --- |
| `database_env` | The name of the variable that holds the PostgreSQL address. Every `*_env` field holds a variable name, not a value. |
| `signing_key_env` | The name of the variable that holds the service's signing key. |
| `objects` | A folder, relative to the team file, where the service stores each tenant's encrypted project data. |
| `manifest_seconds`, `review_seconds` | Time limits for release information and for reviews. All four time fields are required and must be positive. This page does not exercise these two. |
| `lease_seconds` | How long a worker may hold a queued job before its claim expires. |
| `poll_ms` | How often a long-running worker looks for new jobs, in milliseconds. |
| `tenants[].name` | The tenant's name. |
| `tenants[].key_env` | The variable that holds this tenant's key. |
| `members[].actor` | The member's name. It appears in the service's records. |
| `members[].token_env` | The variable that holds this member's token. |
| `members[].roles` | What this member may do. |

The three members are set up to differ on purpose. `author` can read, save drafts and run replays. `watcher` is in the same tenant and can only read. `peer` can read too, but in a different tenant.

## 4. Start the service

`contextplay serve` normally starts a local Studio with no sign-in. The `--team` flag turns on team mode: every request must carry a token, and the data lives in PostgreSQL.

```sh
contextplay serve --team team.yaml --listen 127.0.0.1:8442 > serve.log 2>&1 &
echo $! > serve.pid
sleep 3
cat serve.log
```

```text
ContextPlay Ed25519 verification key <verification key>
ContextPlay at http://127.0.0.1:8442
```

![Terminal showing this command and its output](screenshots/term-f02b2de3281c.png)

What this shows:

- The `&` runs the service in the background so you can keep using the terminal. Your shell may print a job number. `serve.pid` holds the process id so you can stop this exact process later.
- `--listen 127.0.0.1:8442` sets the address. Without it, the service uses the `listen` value in `config.yaml`.
- The first log line is the public half of the signing key. It is different for every `team.env`. This page does not use it.
- **ContextPlay at http://127.0.0.1:8442** means the service created its tables in PostgreSQL and is accepting requests.

**If it does not match:** `cat serve.log` shows a one-line JSON error. The table in "If something went wrong" lists the ones this page hit.

## 5. Knock without a token

Before using a token, confirm that the service refuses a caller without one. `curl` sends a plain request with no credentials.

```sh
curl -s http://127.0.0.1:8442/v1/projects/studio/workspace
echo
```

```text
{"code":"UNAUTHORIZED","message":"A valid project credential is required","trace_id":"<trace id>"}
```

![Terminal showing this command and its output](screenshots/term-37392f579187.png)

What this shows:

- The address has the project name `studio` in it. `workspace` is the endpoint that returns the whole project state.
- **UNAUTHORIZED** means the service does not know who is calling. The `trace_id` is a random id for this one refusal and changes every time.

## 6. Read the project as the watcher

A client is any `contextplay` command that talks to a running service instead of opening local files. Two settings turn a command into a client:

- `--remote <address>`, or the `CONTEXTPLAY_URL` variable, says which service to call.
- The `CONTEXTPLAY_TOKEN` variable holds the token to send.

Set the address once for this terminal. Then pass a token on each command, so you can switch members line by line.

```sh
export CONTEXTPLAY_URL=http://127.0.0.1:8442
CONTEXTPLAY_TOKEN="$CONTEXTPLAY_WATCHER_TOKEN" contextplay workspace > workspace.json
.venv/bin/python -c 'import json; w = json.load(open("workspace.json")); print(w["project"], w["team"]); print(len(w["drafts"]), "drafts,", len(w["experiments"]), "experiments")'
```

```text
studio {'actor': 'watcher', 'roles': ['viewer', 'payload'], 'tenant': 'sandbox'}
0 drafts, 0 experiments
```

![Terminal showing this command and its output](screenshots/term-6cec619d0966.png)

What this shows:

- `contextplay workspace` is the same command you would use locally. Here it went over HTTP to the service.
- The `team` field is the service telling you who it thinks you are: actor `watcher`, in tenant `sandbox`, with two roles. It worked this out from the token alone.
- The project is new, so it has no drafts and no experiments yet.

## 7. Watch a role refuse an operation

The watcher holds `viewer` and `payload`, but not `replay`. A replay runs a model call again with an edit applied. Ask for one as the watcher.

```sh
CONTEXTPLAY_TOKEN="$CONTEXTPLAY_WATCHER_TOKEN" contextplay replay
echo "exit code $?"
```

```text
{"code":"FORBIDDEN","message":"No access to this operation","trace_id":"<trace id>"}
exit code 1
```

![Terminal showing this command and its output](screenshots/term-75fb2647cedb.png)

What this shows:

- **FORBIDDEN** is different from the refusal in step 5. The service knows who is calling. It refuses because that member's roles do not cover this operation.
- The command exits with code 1, so a script can detect the refusal.

The watcher may still preview what a replay would do. `--dry-run` returns the plan and runs no model call.

```sh
CONTEXTPLAY_TOKEN="$CONTEXTPLAY_WATCHER_TOKEN" contextplay replay --dry-run > plan.json
.venv/bin/python -c 'import json; p = json.load(open("plan.json")); print(p["scope"], p["inferences"], p["target"]); [print(c["before"], "->", c["after"]) for c in p["changes"]]'
```

```text
prompt 1 slides/title#title.instruction
Write a descriptive title. -> Write a short title.
```

![Terminal showing this command and its output](screenshots/term-a0f15ff7a8be.png)

What this shows:

- The plan has prompt scope: it would run one model call (`inferences` is 1) on the title step.
- The edit replaces the instruction **Write a descriptive title.** with **Write a short title.** This is the starter project's default draft.
- Planning needs only the roles the watcher has. Running needs `replay`.

## 8. Run a replay as the author

The author holds `replay`. Run the same command with the author's token.

```sh
CONTEXTPLAY_TOKEN="$CONTEXTPLAY_AUTHOR_TOKEN" contextplay replay > prompt.json
.venv/bin/python -c 'import json; c = json.load(open("prompt.json"))["candidate"]; print(c["result"], c["trace"])'
```

```text
Keyboard shortcuts for beginners ['title']
```

![Terminal showing this command and its output](screenshots/term-c3e4c5cd7241.png)

What this shows:

- The candidate is the arm that ran with the edit applied. Its result is **Keyboard shortcuts for beginners**, the short title.
- The trace `['title']` lists the steps that ran: only the title step, because this was prompt scope.
- The model is the offline model from the starter project. No provider was called.
- The service ran this replay itself and answered in the same request. Nothing was queued. The next step shows the queued path.

## 9. Queue an experiment

Some work is too slow to finish inside one request. For that, the service has a queue: a list of jobs stored in PostgreSQL, waiting to be run. Queueing returns at once with a job id. A separate process does the work later.

The CLI has no dedicated queue command. You post a small JSON body to the `jobs` endpoint with `contextplay api`. The `-` means "read the body from standard input".

```sh
echo '{"scope":"workflow","compare":true}' | CONTEXTPLAY_TOKEN="$CONTEXTPLAY_AUTHOR_TOKEN" contextplay api jobs - > queued.json
job=$(.venv/bin/python -c 'import json; print(json.load(open("queued.json"))["id"])')
.venv/bin/python -c 'import json; q = json.load(open("queued.json")); print(q["state"], q["plan"]["scope"], q["plan"]["inferences"])'
CONTEXTPLAY_TOKEN="$CONTEXTPLAY_AUTHOR_TOKEN" contextplay api "jobs/$job" > job.json
.venv/bin/python -c 'import json; j = json.load(open("job.json")); print(j["state"], j["attempt"], j["result"])'
```

```text
queued workflow 4
queued 0 None
```

![Terminal showing this command and its output](screenshots/term-f18b58210c7f.png)

What this shows:

- `"scope":"workflow"` asks for a replay inside the whole workflow. `"compare":true` asks for both arms: the baseline (no edit) and the candidate (with the edit).
- The first line is the answer to the post. The job is **queued**. Its plan has workflow scope and 4 model calls: two in each of the two arms.
- The second line reads the job back by its id. It is still **queued**, on attempt 0, with no result. No worker is running, so nothing has picked it up.
- The shell variable `job` holds the job id for the next steps.

## 10. Process the job with the worker

A worker is a process that takes one queued job at a time, marks it as claimed, runs it, and stores the result. It reads the same team file and talks to PostgreSQL directly. It does not go through the HTTP service and needs no token.

`--once` tells the worker to handle at most one job and then exit.

```sh
contextplay worker --team team.yaml --once
echo "exit code $?"
CONTEXTPLAY_TOKEN="$CONTEXTPLAY_AUTHOR_TOKEN" contextplay api "jobs/$job" > job.json
.venv/bin/python -c 'import json; j = json.load(open("job.json")); r = j["result"]; print(j["state"], j["attempt"]); print(r["status"], r["first_divergence"]); [print(k, "|", r[k]["result"]["title"], "|", r[k]["trace"]) for k in ("baseline", "candidate")]'
```

```text
exit code 0
complete 1
completed title
baseline | A practical introduction to keyboard shortcuts for beginners | ['outline', 'title', 'layout']
candidate | Keyboard shortcuts for beginners | ['outline', 'title', 'layout']
```

![Terminal showing this command and its output](screenshots/term-26d750b477bb.png)

What this shows:

- The worker prints nothing when it succeeds. Exit code 0 is its only signal.
- The job is now **complete** on attempt 1. The attempt number counts how many times a worker has claimed the job.
- `first_divergence` is `title`: the first step where the two arms gave different output.
- Both arms ran all three steps of the workflow. The baseline kept the long title. The candidate produced the short one.

The worker in this step ran on the same machine as the service and used the worker environment from `config.yaml`. Running workers on other machines is not covered here.

## 11. See that tenants are separate

The author and the watcher share the tenant `sandbox`. The peer is in `partner`. Save a draft as the author, then look at the project as each of the other two.

```sh
CONTEXTPLAY_TOKEN="$CONTEXTPLAY_AUTHOR_TOKEN" contextplay draft --instruction 'Write a question.' > draft.json
CONTEXTPLAY_TOKEN="$CONTEXTPLAY_WATCHER_TOKEN" contextplay workspace > watcher.json
CONTEXTPLAY_TOKEN="$CONTEXTPLAY_PEER_TOKEN" contextplay workspace > peer.json
.venv/bin/python -c 'import json
for name in ("watcher", "peer"):
    w = json.load(open(name + ".json"))
    print(w["team"]["actor"], w["team"]["tenant"], len(w["drafts"]), "drafts", len(w["experiments"]), "experiments")'
CONTEXTPLAY_TOKEN="$CONTEXTPLAY_PEER_TOKEN" contextplay api "jobs/$job"
```

```text
watcher sandbox 1 drafts 2 experiments
peer partner 0 drafts 0 experiments
{"code":"NOT_FOUND","message":"Unknown job","trace_id":"<trace id>"}
```

![Terminal showing this command and its output](screenshots/term-4a639d97b5dd.png)

What this shows:

- A draft is a saved edit. The author needed the `editor` role to save it.
- The watcher sees the author's draft and both experiments (the replay from step 8 and the job from step 10). They share one tenant, so they share one copy of the project.
- The peer sees an untouched project. The `partner` tenant has its own copy.
- The peer cannot read the author's job, even with the exact id. The service answers **Unknown job**, as if the job did not exist.

## 12. Look at what PostgreSQL holds

The service created its tables on first start. Two of them are readable enough to check what happened on this page.

```sh
psql -XAt "$CONTEXTPLAY_DB_URL" -c "select scope, actor, state, fence from cp_jobs"
psql -XAt "$CONTEXTPLAY_DB_URL" -c "select scope, actor, action, code from cp_denials order by id"
```

```text
["sandbox","studio"]|author|complete|1
["sandbox","studio"]|watcher|write|FORBIDDEN
["partner","studio"]|peer|read|JOB_ACCESS_DENIED
```

![Terminal showing this command and its output](screenshots/term-037f4e17e065.png)

What this shows:

- `cp_jobs` is the queue. It has one row: the author's job, in tenant `sandbox` and project `studio`, now `complete`. The `fence` column is the attempt number you saw in step 10.
- `cp_denials` is a record of refusals. The first row is the watcher's replay from step 7. The second is the peer's attempt to read the job in step 11.
- The request with no token in step 5 is not listed. The service records a refusal only when it knows which member made the request.

**Limit:** these two queries show that the rows exist. They are not a description of the full database layout, which this page does not cover.

## 13. Open the browser view as the watcher

The team service also serves the browser Studio. In team mode the browser needs a token too. There is no user name or password screen for static tokens: you paste the member's token into a connection dialog.

Open `http://127.0.0.1:8442/slides.html` in a browser. The page cannot load the project yet, and the **Workspace connection** dialog opens by itself.

![Slides Studio before connecting. A red banner reads A valid project credential is required, the page says Workspace unavailable, and the Workspace connection dialog shows an empty Bearer token field with Cancel and Connect buttons.](screenshots/team-01-connection.png)

The banner behind the dialog is the same refusal as in step 5: **A valid project credential is required**.

In the terminal, run `printenv CONTEXTPLAY_WATCHER_TOKEN` and copy the line it prints. That prints a secret on your screen, which is acceptable only for this throwaway. Paste it into **Bearer token** and click **Connect**. The field hides what you paste. The page does not keep the token: after a reload, the dialog opens again.

![Slides Studio connected as the watcher. The sidebar footer shows watcher and Team workspace. The Context workbench shows the workflow map with Slide brief, Outline, Title and Layout, and the title instruction Write a short title.](screenshots/team-02-watcher-workbench.png)

The bottom of the sidebar now reads **watcher** and **Team workspace**. This is the same project you read in step 6, shown as a page.

Click **Open draft**, at the top right. The **Draft** list holds the draft the author saved in step 11, **Write a question.** followed by a short draft id.

![The Open saved draft dialog in Slides Studio. The Draft list shows one entry, Write a question, followed by a short id, with Cancel and Open draft buttons.](screenshots/team-03-open-draft.png)

The watcher did not create this draft. It is visible because the watcher and the author share the `sandbox` tenant. Click **Cancel**.

Now try to run something. Click **Run this prompt**. A **Review execution plan** dialog shows the plan, which the watcher may see. Click **Execute**.

![Slides Studio after the watcher clicked Execute. A red banner at the top of the Context workbench reads No access to this operation.](screenshots/team-04-forbidden.png)

The banner reads **No access to this operation**. The browser hit the same role check as the CLI did in step 7. The Studio still offered the watcher the **Run this prompt** button. The refusal came from the service.

The link **ContextPlay Platform** in the sidebar leads to a second workbench at `http://127.0.0.1:8442/`. It has a **Connection** button with the same **Bearer token** field. This page does not use it.

## Roles at a glance

This table comes from reading the service's source code. The last column says which rows this page ran.

| To do this | A member needs | Ran on this page |
| --- | --- | --- |
| Read the project, a job or the call list | `viewer` and `payload` | Yes, steps 6 and 11 |
| Plan a replay with `--dry-run` | `viewer` and `payload` | Yes, step 7 |
| Run a replay, queue a job, run `search` or `evaluate` | `replay` and `payload` | Replay and job only, steps 8 and 9 |
| Save a draft or lock a version | `editor` | Draft only, step 11 |
| Save a labeled case | `labeler` and `payload` | No |
| Approve a reviewed release | `reviewer` | No |
| Promote or roll back the production release | `publisher` | No |
| Send observation batches | `collector`, or `editor` while `collector.split` is off | In [Send observations to a service](send-observations.md) |

`payload` is the permission to see project content such as prompts and results. Most operations need it next to another role.

## Try it yourself

Both variations use the service from step 4, which is still running.

### Keep a worker running

Without `--once`, the worker stays up and checks the queue every `poll_ms` milliseconds. Start one in the background, queue a job, wait, and read the job back.

```sh
contextplay worker --team team.yaml > worker.log 2>&1 &
echo $! > worker.pid
echo '{"scope":"workflow","compare":true}' | CONTEXTPLAY_TOKEN="$CONTEXTPLAY_AUTHOR_TOKEN" contextplay api jobs - > queued2.json
job2=$(.venv/bin/python -c 'import json; print(json.load(open("queued2.json"))["id"])')
sleep 4
CONTEXTPLAY_TOKEN="$CONTEXTPLAY_WATCHER_TOKEN" contextplay api "jobs/$job2" > job2.json
.venv/bin/python -c 'import json; j = json.load(open("job2.json")); print(j["state"], j["attempt"])'
kill "$(cat worker.pid)"
```

```text
complete 1
```

![Terminal showing this command and its output](screenshots/term-d14cf0bc2826.png)

The job completed without you running anything by hand. The watcher could read the result because reading a job needs only `viewer` and `payload`.

### Send the same request twice

The global `--key` option attaches a key to a request that changes something. If you repeat the request with the same key, the service returns the first answer instead of doing the work again.

```sh
echo '{"scope":"workflow"}' | CONTEXTPLAY_TOKEN="$CONTEXTPLAY_AUTHOR_TOKEN" contextplay --key demo-job-1 api jobs - > first.json
echo '{"scope":"workflow"}' | CONTEXTPLAY_TOKEN="$CONTEXTPLAY_AUTHOR_TOKEN" contextplay --key demo-job-1 api jobs - > second.json
.venv/bin/python -c 'import json; a = json.load(open("first.json")); b = json.load(open("second.json")); print(a["id"] == b["id"], a["state"], b["state"])'
psql -XAt "$CONTEXTPLAY_DB_URL" -c "select count(*) from cp_jobs where state = 'queued'"
```

```text
True queued queued
1
```

![Terminal showing this command and its output](screenshots/term-95a2e5b1ad36.png)

Two requests, one job id, one queued row. This matters when a network error leaves you unsure whether the first request arrived.

## Stop and clean up

If you plan to continue with [Send observations to a service](send-observations.md), keep everything running. That page uses this service and this database, and ends with the same clean-up. If you continue, skip this section.

Otherwise stop the two processes you started and delete the database folder.

```sh
kill "$(cat serve.pid)"
pg_ctl -D pgdata -m fast stop
rm -rf pgdata
unset CONTEXTPLAY_URL
```

```text
waiting for server to shut down.... done
server stopped
```

![Terminal showing this command and its output](screenshots/term-b5a519590ee8.png)

`kill` stops the service by the process id you saved. `pg_ctl stop` stops only the server that belongs to the `pgdata` folder. Deleting `pgdata` removes the database. `team.env` still holds the generated keys: delete the whole `contextplay-demo` directory when you are done.

## If something went wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `{"code":"CLI_ERROR","message":"Unset CONTEXTPLAY_URL to serve locally"}` in `serve.log` | `CONTEXTPLAY_URL` is set in the terminal that starts the service. The variable turns every command into a client. | Run `unset CONTEXTPLAY_URL`, start the service, then export the variable again. |
| `{"code":"UNAUTHORIZED","message":"A valid project credential is required",...}` from a CLI command | `CONTEXTPLAY_TOKEN` is empty, or it holds a token the running service does not know. | Run `. ./team.env` and pass a token on the command, as in step 6. Restart the service if you regenerated `team.env`. |
| `{"code":"FORBIDDEN","message":"No access to this operation",...}` | The member's roles do not cover the operation. | Use a member with the right role, or add the role in `team.yaml` and restart the service. |
| ``{"code":"INVALID_INPUT","message":"missing field `scope`",...}`` when posting to `jobs` | The JSON body has no `scope`. | Send `{"scope":"workflow"}` or another scope. |
| `{"code":"UNSUPPORTED_SCOPE","message":"Choose inspect, call, prompt, rebuild, node, branch, or workflow",...}` | The `scope` value is not one of the listed words. | Use one of the words in the message. This page ran `workflow` only. |
| A job stays `queued` | No worker has run since it was queued. | Run `contextplay worker --team team.yaml --once`. |

## What you learned

- A team service is `contextplay serve --team <file>`. It needs PostgreSQL and a team file, and every request needs a token.
- A tenant is a group with its own copy of the project. An actor is a member of a tenant. A role is a permission word. A token tells the service which actor is calling.
- A client is a normal `contextplay` command with `CONTEXTPLAY_URL` (or `--remote`) and `CONTEXTPLAY_TOKEN` set.
- No token gives **UNAUTHORIZED**. A known member without the role gives **FORBIDDEN**. Another tenant's job gives **Unknown job**.
- A replay sent with `contextplay replay` runs inside the request. A job posted to `jobs` waits in the queue until a worker claims it.
- `contextplay worker --team <file> --once` processes one queued job and exits. Without `--once` it keeps polling.

**Limit:** everything ran on one machine, on loopback, with a password-free throwaway database, static tokens in a file and the offline model. The page did not exercise HTTPS, sign-in through an identity provider, the reviewer and publisher roles, queue limits, several workers at once, backups or key rotation. It proves that the pieces connect. It does not prove that this setup is safe or large enough for real use.

## Next

- [Send observations to a service](send-observations.md)
- [All pages](README.md)

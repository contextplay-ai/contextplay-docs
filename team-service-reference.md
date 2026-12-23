# Team service reference

**Look up** · Reference · team file, roles, queue, database tables and messages

You run a team service and want to know what a field, a role or a message means. To start your first one, follow [Run a shared team service on one machine](team-service.md). The commands on this page run in the second terminal of that guide.

## Words

| Word | Meaning | In the guide |
| --- | --- | --- |
| Project | The workspace that the team shares. `config.yaml` holds its name | `studio` |
| Tenant | One team, with its own copy of the project | `museum` |
| Actor | A named member of a tenant | `author`, `watcher`, `museum-app` |
| Role | A permission word. Each operation needs certain roles | `viewer`, `replay` |
| Token | The secret that tells the service which member is calling | `AUTHOR_TOKEN` |

## Team file

| Field | Meaning |
| --- | --- |
| `database_env` | The variable with the PostgreSQL address. Every field that ends in `_env` holds the name of a variable, not a value |
| `signing_key_env` | The variable with the service's signing key |
| `objects` | The folder for the encrypted project data, relative to the team file |
| `manifest_seconds` | An app that loads a release gets a signed copy. This is how long the copy is valid |
| `review_seconds` | How long an evaluation counts. A reviewer must approve it, and a publisher must promote it, within this time |
| `lease_seconds` | How long a job stays reserved after its worker stops answering. A running worker renews this, so a job may take longer |
| `poll_ms` | How often a running worker looks for new jobs, in milliseconds |
| A tenant's `name` | The name of the team |
| A tenant's `key_env` | The variable with the key that encrypts this tenant's project data |
| A member's `actor` | The member's name. It appears in the service's records |
| A member's `token_env` | The variable with the member's token |
| A member's `roles` | What the member may do |
| `collector` | Optional. Takes observations on a port of their own: see [A separate collector](send-observations-reference.md#a-separate-collector) |

- All four time fields are required and must be positive.
- A key is 32 random bytes in Base64, and no two keys may be the same. A token has at least 32 characters, and no two tokens may be the same.
- The service reads the file only when it starts. Restart it after a change.

## Roles

| To do this | A member needs |
| --- | --- |
| Read the project, a job or the list of calls | `viewer` and `payload` |
| Plan a replay with `--dry-run` | `viewer` and `payload` |
| Run a replay, `search` or `evaluate`, or queue a job | `replay` and `payload` |
| Save a draft or lock a version | `editor` |
| Save a labeled case | `labeler` and `payload` |
| Approve a reviewed release | `reviewer` |
| Promote a release or roll it back | `publisher` |
| Send observations | `collector` or `editor`. Stream events need `collector` |

`payload` is the permission to see content, such as prompts and results. Most operations need it next to another role.

The service knows eight more roles. [ContextPlay team pilot](team.md#identity-and-permissions) explains `runtime` and `operator`, and [Preview and erase a workflow](platform-api.md#preview-and-erase-a-workflow) explains `eraser`. The other five are duties for governed releases: see [Team release authorities](governance-team.md).

## Client settings

| Setting | What it does |
| --- | --- |
| `CONTEXTPLAY_URL`, or `--remote <address>` | Says which service to call. The address is an origin: scheme, host and port, with no path. Version 0.1.0 ignores a path, later versions refuse it |
| `CONTEXTPLAY_TOKEN` | The token to send |
| `--dry-run` | Returns the plan of a replay and runs no model call |
| `--key <name>` | Repeats a request safely. If the service already answered a request with this key, it returns the first answer and does not do the work again |

Use `--key` when a network error leaves you unsure whether a request arrived. For example, `contextplay --key demo-1 replay` run twice gives one replay with one id.

## Queue a slow replay

`contextplay replay` waits for its result. For slow work, post a job instead. The service puts it in a queue and answers at once. A worker runs it later.

```sh
export CONTEXTPLAY_TOKEN="$AUTHOR_TOKEN"
echo '{"scope":"workflow","compare":true}' > job.json
contextplay api jobs job.json | grep -E '"(id|inferences|state)"'
```

```text
  "id": "<job id>",
    "inferences": 4,
  "state": "queued"
```

The job has workflow scope and asks for both arms, so it needs four model calls: two in each arm. Run a worker, then read the job by its id:

```sh
contextplay worker --team team.yaml --once
contextplay api "jobs/<job id>" | grep -E '^  "(attempt|state)"|"title":'
```

```text
  "attempt": 1,
        "title": "A practical introduction to keyboard shortcuts for beginners"
        "title": "Keyboard shortcuts for beginners"
  "state": "complete"
```

- The first title is the baseline's, the second is the candidate's.
- `attempt` counts how often a worker has claimed the job. It is `0` while the job waits.
- With `--once` a worker runs at most one job and exits. It prints nothing when all is well. Without `--once` it keeps running and looks for a new job every `poll_ms` milliseconds.
- A worker reads the same team file and talks to the database directly, so it needs no token. This one ran on the same machine as the service.

## Add a second team

Each tenant has its own copy of the project. Make a key and a token for a new one:

```sh
cat >> team.env <<EOF
export PARTNER_KEY='$(openssl rand -base64 32)'
export PEER_TOKEN='$(openssl rand -base64 32)'
EOF
```

Add the tenant to the end of `team.yaml`:

```yaml
  - name: partner
    key_env: PARTNER_KEY
    members:
      - actor: peer
        token_env: PEER_TOKEN
        roles: [viewer, payload]
```

Stop the service, run `. ./team.env` in both terminals and start the service again. Then save a draft as the author:

```sh
CONTEXTPLAY_TOKEN="$AUTHOR_TOKEN" contextplay draft --instruction "Write a question."
```

Look for the draft as the watcher and as the peer. Then ask for the author's job as the peer:

```sh
CONTEXTPLAY_TOKEN="$WATCHER_TOKEN" contextplay workspace | grep '"after": "Write a question."'
CONTEXTPLAY_TOKEN="$PEER_TOKEN" contextplay workspace | grep '"after": "Write a question."'
CONTEXTPLAY_TOKEN="$PEER_TOKEN" contextplay api "jobs/<job id>"
```

The first command prints one line, and the second prints nothing. The third is refused. So each member sees this:

| Member | Tenant | The author's draft | The author's job, by its id |
| --- | --- | --- | --- |
| `watcher` | `museum` | Listed | The job and its result |
| `peer` | `partner` | Not listed | `NOT_FOUND`: `Unknown job` |

The service answers the peer as if the job did not exist. In Studio, the watcher finds the draft under **Open draft**:

![The dialog Open saved draft in Studio, connected as the watcher. The Draft list shows one entry, Write a question, followed by a short id.](screenshots/team-03-open-draft.png)

## What the database holds

Two tables show what happened on the service: `cp_jobs` is the queue, and `cp_denials` lists refusals.

```sh
docker exec contextplay-db psql -U contextplay -XAt -c \
  "select scope, actor, state, fence from cp_jobs"
docker exec contextplay-db psql -U contextplay -XAt -c \
  "select scope, actor, action, code from cp_denials order by id"
```

```text
["museum","studio"]|author|complete|1
["museum","studio"]|watcher|write|FORBIDDEN
["museum","studio"]|watcher|write|FORBIDDEN
["partner","studio"]|peer|read|JOB_ACCESS_DENIED
```

- `scope` holds the tenant and the project. `fence` is the attempt number of the job.
- The first two refusals are the watcher's replay from the guide: once from the command line, once from Studio. The third is the peer asking for the author's job.
- A request without a token is not listed. The service records a refusal only when it knows which member made the request.
- Version 0.1.0 adds a row for every refusal. Later versions record identical ones at most 60 times per minute for each member, action and code, in each service process. Rows are never pruned automatically.

## Messages

| Message | What to do |
| --- | --- |
| `connection closed` or `error connecting to server` | The database is not running yet. Wait a few seconds and start the service again |
| `Set the team database URL`, or `Set` with the name of a token or of the signing key | The variable is missing in this terminal. Run `. ./team.env` |
| `Invalid team data key secret` | A tenant's key is missing in this terminal, or it is not 32 bytes in Base64. Run `. ./team.env`. If the message stays, check the key's line in that file |
| `Could not authenticate existing tenant data`, or `Team data key does not match its binding` | The tenant's key changed after the first start. Put the old key back, or use an empty database |
| `Use unique tokens with at least 32 characters` | A token is too short, or two members have the same one |
| `Team key material must be distinct` | Two keys are the same |
| `Unset CONTEXTPLAY_URL to serve locally` | Run `unset CONTEXTPLAY_URL` in the terminal that starts the service |
| `Address already in use (os error 48)` | Another program has the port. Stop it, or choose another port with `--listen`. The number differs between systems |
| `error sending request for url (...)` | The service is not running, or `CONTEXTPLAY_URL` names another port |
| `UNAUTHORIZED`: `A valid project credential is required` | `CONTEXTPLAY_TOKEN` is empty, or the running service does not know the token. Restart the service if you changed `team.env` |
| `FORBIDDEN`: `No access to this operation` | The member lacks a role. Use another member, or add the role in `team.yaml` and restart the service |
| `KEY_REUSED`: `Use a different idempotency key for changed input` | You sent a different request with an old `--key`. Choose a new one |
| `INVALID_INPUT`: ``missing field `scope` `` | The job has no `scope`. Send `{"scope":"workflow"}` |
| `UNSUPPORTED_SCOPE`: `Choose inspect, call, prompt, rebuild, node, branch, or workflow` | Use one of the words in the message. This page ran `workflow` only |
| A job stays `queued` | No worker has run since. Run `contextplay worker --team team.yaml --once` |

## Next

- [Run a shared team service on one machine](team-service.md)
- [Send observations to a service](send-observations.md)
- [ContextPlay team pilot](team.md) and [Private offline pilot deployment](deployment.md) go further.
- [Troubleshooting](troubleshooting.md)

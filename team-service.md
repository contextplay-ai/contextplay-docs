# Run a shared team service on one machine

**Do** · Intermediate · 20 minutes · the `contextplay` command, Python 3.11 or later, Docker · offline after the install

Two people at a museum work on the same slide app. The author tries new instructions. A colleague wants to follow along, and must not run or change anything. A workspace on a laptop cannot tell them apart: whoever can open the folder can do everything.

A team service can. You start one shared service, give each person a token, and send the same request as both of them.

The app is the demo that comes with the command. A scripted stand-in plays the model, so nothing here calls Claude or OpenAI and you need no key. This is a trial on your own machine: the database has no password, so do not put it on a network.

## 1. Create a workspace

You need the `contextplay` command. [Create a workspace and replay from the command line](cli-workspace.md#1-install-the-command) shows how to install it. Then put the demo app into a new folder:

```sh
unset CONTEXTPLAY_URL CONTEXTPLAY_CONFIG CONTEXTPLAY_TOKEN
mkdir team-demo
cd team-demo
contextplay init
python3 -m venv .venv
.venv/bin/python -m pip install --quiet 'contextplay[worker]==0.1.0'
```

```text
{"config":"config.yaml","status":"initialized","worker":"contextplay[worker]==0.1.0"}
```

Stay in this folder for the whole page.

## 2. Start a database

A workspace on a laptop keeps its history in a file. A team service keeps it in PostgreSQL. Start a throwaway one:

```sh
docker run --rm -d --name contextplay-db -p 127.0.0.1:8444:5432 \
  -e POSTGRES_USER=contextplay -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17
```

Docker prints the id of the container. The database answers on port 8444, on this machine only. `trust` means that it asks for no password.

You already have PostgreSQL 16 or 17? Skip the command, and put the address of an empty database into `DB_URL` in the next step.

## 3. Create the keys and tokens

The service reads every secret from an environment variable. Put them all in one file and load it:

```sh
cat > team.env <<EOF
export DB_URL='host=127.0.0.1 port=8444 user=contextplay dbname=contextplay'
export SIGNING_KEY='$(openssl rand -base64 32)'
export TENANT_KEY='$(openssl rand -base64 32)'
export AUTHOR_TOKEN='$(openssl rand -base64 32)'
export WATCHER_TOKEN='$(openssl rand -base64 32)'
export APP_TOKEN='$(openssl rand -base64 32)'
EOF
chmod 600 team.env
. ./team.env
```

- The two keys belong to the service. It signs release information with the first and encrypts the team's stored data with the second.
- Each token belongs to one member and tells the service who is calling. `APP_TOKEN` is for an app that reports its calls. You use it in [Send observations to a service](send-observations.md).
- `openssl` makes a new random value for each line. `chmod 600` keeps the file readable by you only.

Run this block only once. A second run makes new keys, and the service cannot read its old database with them.

## 4. Say who may do what

The team file names the members and what each of them may do:

```sh
cat > team.yaml <<'EOF'
database_env: DB_URL
signing_key_env: SIGNING_KEY
objects: .contextplay/objects
manifest_seconds: 300
review_seconds: 3600
lease_seconds: 60
poll_ms: 500
tenants:
  - name: museum
    key_env: TENANT_KEY
    members:
      - actor: author
        token_env: AUTHOR_TOKEN
        roles: [viewer, payload, editor, replay]
      - actor: watcher
        token_env: WATCHER_TOKEN
        roles: [viewer, payload]
      - actor: museum-app
        token_env: APP_TOKEN
        roles: [collector]
EOF
```

A tenant is one team with its own copy of the project. Each member has a name, a token and a list of roles. A field that ends in `_env` holds the name of a variable, never the secret itself.

| Roles | What the member may do |
| --- | --- |
| `viewer` and `payload` | Read the project, with its prompts and results |
| `editor` | Save an edit as a draft |
| `replay` | Run a replay |
| `collector` | Report an app's calls, and nothing else |

[Team service reference](team-service-reference.md) explains the other lines and more roles.

## 5. Start the service

In the same terminal, run:

```sh
contextplay serve --team team.yaml --listen 127.0.0.1:8442
```

```text
ContextPlay Ed25519 verification key <verification key>
ContextPlay at http://127.0.0.1:8442
```

`--team` makes the service ask every caller for a token. Leave it running. Open a second terminal in `team-demo`, load the tokens and name the service:

```sh
. ./team.env
export CONTEXTPLAY_URL=http://127.0.0.1:8442
```

From now on, every `contextplay` command in this terminal talks to the service instead of the folder.

## 6. Send the same request three times

Ask for a replay without a token, then as the watcher, then as the author:

```sh
contextplay replay
CONTEXTPLAY_TOKEN="$WATCHER_TOKEN" contextplay replay
CONTEXTPLAY_TOKEN="$AUTHOR_TOKEN" contextplay replay | grep '"result"'
```

```text
{"code":"UNAUTHORIZED","message":"A valid project credential is required","trace_id":"<trace id>"}
{"code":"FORBIDDEN","message":"No access to this operation","trace_id":"<trace id>"}
    "result": "Keyboard shortcuts for beginners",
```

| Caller | Answer | Why |
| --- | --- | --- |
| No token | `UNAUTHORIZED` | The service does not know who is calling |
| Watcher | `FORBIDDEN` | It knows the watcher, who does not have the role `replay` |
| Author | A new title | The author has the role, so the replay ran |

The author's replay has prompt scope. The service ran one model call, the title step, on the saved input that comes with the demo. You named no edit, so the service took `draft_prompt` from `config.yaml`: `Write a short title.` instead of `Write a descriptive title.`

This shows who may run a replay. It does not show that the new title is better, because the model is scripted.

## 7. Look at it in the browser

Open `http://127.0.0.1:8442/slides.html`. Studio asks for a token too:

![Studio before connecting. The dialog Workspace connection has an empty field named Bearer token and the buttons Cancel and Connect.](screenshots/team-01-connection.png)

Print the watcher's token, paste it into **Bearer token** and click **Connect**:

```sh
printenv WATCHER_TOKEN
```

The bottom of the sidebar now shows **watcher**. Click **Run this prompt**, then **Execute**:

![Studio connected as the watcher. A red banner at the top says No access to this operation. The bottom of the sidebar shows watcher and Team workspace.](screenshots/team-04-forbidden.png)

The banner says **No access to this operation**. The watcher can see the button, but the service checks the same roles as on the command line.

## 8. Stop the service

[Send observations to a service](send-observations.md) uses this service. If you go on with that page, leave everything running and skip this step.

Otherwise press Ctrl+C in the first terminal and stop the database:

```sh
docker stop contextplay-db
```

Docker deletes the container and its data. Delete the `team-demo` folder too, because `team.env` holds the keys.

**Limit.** Everything ran on one machine, for one team, with tokens in a file. The page did not test HTTPS, a sign-in through your organization, backups or load.

## If it does not match

- **`connection closed`** or **`error connecting to server`**: the database is still starting, or it is not running. Check with `docker ps`, then start the service again.
- **`Set the team database URL`**: this terminal does not have the variables. Run `. ./team.env` and try again.
- **`Unset CONTEXTPLAY_URL to serve locally`**: you started the service in a terminal that points at a service. Run `unset CONTEXTPLAY_URL` first.
- **The author gets `UNAUTHORIZED`**: `team.env` changed after the service started. Stop the service, run `. ./team.env` in both terminals and start it again.
- **`Could not authenticate existing tenant data`** or **`Team data key does not match its binding`**: step 3 ran a second time and made new keys. Run `docker stop contextplay-db`, do step 2 again for an empty database, and start the service. Earlier drafts and jobs are gone.

## Next

- [Send observations to a service](send-observations.md) reports the calls of your own app to this service.
- [Team service reference](team-service-reference.md) covers the queue for slow replays, a second team and more roles.

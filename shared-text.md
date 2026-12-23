# Share one sentence between calls

**Do** · Intermediate · 10 minutes · Rust 1.89 or later, Python 3.11 or later, a browser · offline after the install

Several calls in your app follow the same rule, such as `Reply in one sentence.` Write the rule once, and every call reads it from there. When you change it, Studio, ContextPlay's local web page, first shows each call that the edit reaches.

The example is a museum app with two steps, a times desk and a prices desk. A script plays the model, so you need no key.

## 1. Write the sentence once

Go to the folder `museum-studio`. If you do not have it, [Register your own workflow](platform-workflows.md#1-make-a-workspace) shows how to make it. Save this as `two-desks.yaml`:

```yaml
format: 1
id: two-desks
output_agent: prices
entry_schema:
  type: object
  required: [question]
  properties:
    question: {enum: ["When does Orbit open, and what does it cost?"]}
models:
  scripted: {provider: offline, name: scripted-model}

# The shared sentence, and its name in this workspace.
fragments:
  voice: Reply in one sentence.
component_ids:
  voice: house-voice

agents:
  - id: times
    calls:
      - id: write
        context:
          system_prompt: {$include: voice}
          user_prompt: "{{ entry.question }}"
          model: {id: scripted}
        offline_output: "Times desk: {{ context.system_prompt }}"
  - id: prices
    depends_on: [times]
    calls:
      - id: write
        context:
          system_prompt: {$include: voice}
          user_prompt: "{{ upstream.times }}"
          model: {id: scripted}
        offline_output: "{{ context.user_prompt }} Prices desk: {{ context.system_prompt }}"
```

- `fragments` holds the sentence under the name `voice`.
- `{$include: voice}` puts it into a call. It must be the whole value of a field. It cannot stand inside a longer text.
- `component_ids` gives the sentence a name for the whole workspace, `house-voice`. Studio lists it under this name. Other workflows can use the same name.

## 2. Open the app in Studio

```sh
contextplay platform import two-desks.yaml --name 'Two desks'
contextplay serve
```

`serve` prints an address and keeps running. Open the address, and choose **Two desks** in the menu at the top right. If Studio is running already, `serve` stops with `Address already in use`. Reload the open page instead.

## 3. See which calls read the sentence

Open **Versions** in the menu on the left. The card **Shared components** lists `house-voice` and the calls that read it.

![The Shared components card: house-voice is the system prompt of prices/write and times/write, with the Inspect button next to it](screenshots/studio-shared-card.png)

## 4. Change the sentence

1. Press **Inspect**.
2. Under **Component text**, replace the sentence with `Reply in one short sentence.`
3. Press **Preview changes**. **Check** that the dialog says **Changes to 2 fields**: one edit reaches both calls.
4. Press **Save revision**.

![The preview: Changes to 2 fields, with the old and the new sentence for prices/write and times/write](screenshots/studio-shared-preview.png)

Studio saves the edit as a new version on the branch **main**. Other branches, other workflows and all releases keep the old sentence.

## 5. Run the old and the new sentence

Studio opens the **Playground** again. In the **Execution** card:

1. Under **Comparison**, choose the entry that starts with **Default**. That is the version with the old sentence.
2. Press **Run workflow**. Studio shows a plan first. Click **Execution path, model policy and fidelity** to fold the JSON away, and press **Execute run**.

**Candidate output** holds the new answer. For the old one, open **Baseline output and exact calls** at the end of the card.

| Arm | Answer |
| --- | --- |
| Candidate | `Times desk: Reply in one short sentence. Prices desk: Reply in one short sentence.` |
| Baseline | `Times desk: Reply in one sentence. Prices desk: Reply in one sentence.` |

**Limit.** The scripted model repeats its instruction. That shows that the edit reached both calls. It does not show how a real model would answer.

## If it does not match

- **Switch to a branch to save a revision.** on the card: you opened a version, not a branch. Press **Switch** next to **main** in the **Branches** card.
- **`The branch has an explicit override for an affected dimension`**: on this branch, a call has its own text. That also happens when you press **Save version** after you changed the sentence: the saved version keeps a copy of it for each call. Press **Create branch**, choose the entry that starts with **Default** under **Base version**, and press **Switch** next to the new branch. Change the sentence there.
- **`Change the source before previewing.`**: the text is the same as before.

## Next

- [Register your own workflow](platform-workflows.md) tests an edit on your questions and releases it.
- [Workflow reference](platform-workflows-reference.md#shared-text) changes a shared sentence with commands.
- [Tour Studio](studio.md)

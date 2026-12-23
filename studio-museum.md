# Open the museum workflows in Studio

**Do** · Beginner · 15 minutes · Rust 1.89 or later, Python 3.11 or later · offline after the install

The [examples](examples-index.md) change one sentence in a museum instruction and print two answers in a terminal. Would you rather see it on screen? In Studio, ContextPlay's local web page, the workflow is a graph, the instruction is a text box, and one button gives you both answers.

You need no key. Studio cannot call Claude or OpenAI. It runs its own copy of each workflow with a scripted model, so every answer on this page is already written in the file you save.

## 1. Install ContextPlay and make a workspace

You need Linux or macOS, a C toolchain, [Rust](https://www.rust-lang.org/tools/install) 1.89 or later with Cargo, and Python 3.11 or later. [Install the command](cli-workspace.md#1-install-the-command) helps if one of them is missing.

```sh
cargo install --locked contextplay --version 0.1.0
mkdir museum-studio
cd museum-studio
contextplay init
python3 -m venv .venv
.venv/bin/python -m pip install 'contextplay[worker]==0.1.0'
```

The first line builds the `contextplay` command and can take a few minutes. `init` fills the empty folder with settings, Studio's web files and a sample workflow. The last two lines add the Python worker that runs workflows.

## 2. Save the first workflow

This is the help desk from level 1: one step named `reply`. Save it as `simple-prompt.yaml` in the same folder.

```yaml
format: 1
id: museum-simple-prompt
output_agent: reply
entry_schema:
  type: object
  required: [question]
  properties:
    question: {enum: ["When does Orbit open?"]}
models:
  scripted: {provider: offline, name: scripted-model}

agents:
  - id: reply
    calls:
      # The call you edit. It looks its answer up in the script at the end of this file.
      - id: write
        context:
          system_prompt: &instruction >-
            You run a museum help desk. Orbit opens at 10:30 in Hall B. Reply in one sentence.
          user_prompt: "{{ entry.question }}"
          model: {id: scripted, max_output_tokens: 512}
          tools:
            - name: scripted_answer
              description: Return the answer written for this instruction.
              parameters: {type: object, properties: {instruction: {type: string}}}
        offline_output: Press Run workflow to see the answer.
        offline_tools:
          - name: scripted_answer
            arguments: {instruction: "{{ context.system_prompt }}"}
      # Passes that answer on as the final output.
      - id: send
        context:
          user_prompt: "{{ internal.write.tools.scripted_answer.result }}"
          model: {id: scripted, max_output_tokens: 512}
        offline_output: "{{ context.user_prompt }}"

# The script: one answer for the instruction above, one for the edited instruction.
tool_bindings: {scripted_answer: fixture}
fixtures:
  - agent: reply
    call: write
    name: scripted_answer
    schema_digest: &script 75a5e4a28847ac8454e5095a6432fb3ee2525292ce6dcd6654b014f9d23ed4fa
    version: v1
    arguments: {instruction: *instruction}
    result: Orbit opens at 10:30 in Hall B.
  - agent: reply
    call: write
    name: scripted_answer
    schema_digest: *script
    version: v1
    arguments:
      instruction: >-
        You run a museum help desk. Orbit opens at 10:30 in Hall B. Reply in one sentence.
        Start with 'Today:'.
    result: "Today: Orbit opens at 10:30 in Hall B."
```

- `entry_schema` says what goes in: one question. Only one is allowed, so Studio fills it in for you.
- `agents` holds the step `reply`. It makes two calls. `write` receives the instruction and the question. `send` passes the answer on.
- `fixtures` is the script. It holds one answer for the instruction in the file and one for the edited instruction. Any other wording has no answer.

## 3. Import it and start Studio

```sh
contextplay platform import simple-prompt.yaml --name 'Museum 1: one prompt'
contextplay serve
```

The import prints the stored workflow as JSON, about 250 lines. **Check** that it ends with the name you gave:

```text
  "name": "Museum 1: one prompt",
  "origin": null,
  "trusted_catalog": false
}
```

`serve` prints an address and keeps running. Open that address in your browser. When you are done, `Ctrl+C` in this terminal stops Studio.

```text
ContextPlay at http://127.0.0.1:8417
```

## 4. Pick the workflow

Studio opens on a sample named **Research assistant**. In the menu at the top right, choose **Museum 1: one prompt**.

![Studio with Museum 1: one prompt selected in the menu at the top right. The workflow graph runs from Entry input through Reply to Final output](screenshots/studio-museum-pick.png)

Read the graph from left to right: the question goes in, `reply` makes two calls, the answer comes out.

## 5. Edit the instruction

Look at the **Context editor** card. Its menu says **Write** and the **System prompt** tab is open. The box holds the instruction from your file. Select all of it and paste this over it:

`You run a museum help desk. Orbit opens at 10:30 in Hall B. Reply in one sentence. Start with 'Today:'.`

**Check** that the cursor stands right after the last period. If it is below the text, you copied a line break too. Press `Backspace` until it is gone, because the script knows only the exact text.

The badge changes from **Synced** to **Unsaved draft**. Your file and the imported workflow stay as they are.

## 6. Run the old and the new version

In the **Execution** card:

1. Under **Comparison**, choose the entry that starts with **Default**. That is the version you imported. It becomes the baseline.
2. Press **Run workflow**.

![The Context editor card with the edited instruction, next to the Execution card with Default chosen under Comparison and the Run workflow button](screenshots/studio-museum-edit.png)

Studio shows a plan before it runs anything. **Check** that **Estimated calls** says 4: two calls for each version. The JSON below says 2, because it covers the candidate alone. Click its title, **Execution path, model policy and fidelity**, to fold it away. Then press **Execute run**.

![The top of the Review execution plan dialog: 4 estimated calls, a limit of 32 calls and a fresh baseline](screenshots/studio-museum-plan.png)

## 7. Read both answers

Studio jumps to the result. **Candidate output** holds the answer to your edited instruction. Scroll down past **Model calls** to the last line of the card, **Baseline output and exact calls**. Open it for the answer to the old one.

![The one-step museum workflow in Studio: the graph, the edited instruction, and the candidate and baseline answers](screenshots/studio-museum-simple-prompt.png)

The picture leaves out parts of the page, so that the instruction and both answers fit together. Dashed lines mark the cuts.

| Arm | Scope | Model calls | Answer |
| --- | --- | ---: | --- |
| Candidate | Workflow | 2 | `Today: Orbit opens at 10:30 in Hall B.` |
| Baseline | Workflow | 2 | `Orbit opens at 10:30 in Hall B.` |

You changed the instruction and nothing else, so the instruction is why the answers differ.

**Limit.** The answers come from the script. This run shows that your edit reached the call and that Studio ran both versions. It does not show what Claude or an OpenAI model would answer. For that, run the same example in [plain Python](example-python-simple-prompt.md) with Claude, or in [LangChain](example-langchain-simple-prompt.md) with Claude or OpenAI.

## 8. Open the other four

Each workflow works alone, so one is enough. Leave Studio running and open a second terminal in `museum-studio`. Then, for each workflow you want:

1. Save the file and import it with the command shown.
2. Reload Studio. Your browser can warn about unsaved changes. That is the draft from the last workflow, and you no longer need it.
3. Pick the workflow in the menu and repeat steps 5 to 7 with the instruction given here. Choose the call **Write** in the menu of the **Context editor** card first. **Estimated calls** now says 4, 6, 10 and 12.

### Level 2: your documents

The search picks two pages from a small guide, and both versions read the same two. **Check** that only the candidate names the page it used.

<details><summary>The file <code>rag.yaml</code></summary>

```yaml
format: 1
id: museum-rag
output_agent: answer
entry_schema:
  type: object
  required: [question]
  properties:
    question: {enum: ["Can I take my backpack into Orbit?"]}
models:
  scripted: {provider: offline, name: scripted-model}

agents:
  - id: answer
    calls:
      - id: write
        context:
          system_prompt: &instruction >-
            You run a museum help desk. Answer from the guide pages only. Reply in one sentence.
          user_prompt: "{{ entry.question }}"
          model: {id: scripted, max_output_tokens: 512}
          rag:
            # The search matches whole words only, so the query adds "backpacks".
            query: "{{ entry.question }} backpacks"
            top_k: 2
            min_score: 1
            chunks:
              - id: hours
                document: guide
                version: v1
                text: >-
                  The museum opens at 10:00 and closes at 17:00. Orbit opens at 10:30 in Hall B.
              - id: bags
                document: guide
                version: v1
                text: >-
                  Backpacks go in the free lockers by the main entrance.
                  Handbags may stay with you.
              - id: tickets
                document: guide
                version: v1
                text: An adult ticket costs 12 euros. A child ticket costs 5 euros.
              - id: food
                document: guide
                version: v1
                text: The cafe in Hall A serves lunch from 12:00. No food in the exhibit halls.
              - id: access
                document: guide
                version: v1
                text: >-
                  Every hall has a step-free entrance. The help desk lends wheelchairs for free.
          tools:
            - name: scripted_answer
              description: Return the answer written for this instruction.
              parameters: {type: object, properties: {instruction: {type: string}}}
        offline_output: Press Run workflow to see the answer.
        offline_tools:
          - name: scripted_answer
            arguments: {instruction: "{{ context.system_prompt }}"}
      - id: send
        context:
          user_prompt: "{{ internal.write.tools.scripted_answer.result }}"
          model: {id: scripted, max_output_tokens: 512}
        offline_output: "{{ context.user_prompt }}"

tool_bindings: {scripted_answer: fixture}
fixtures:
  - agent: answer
    call: write
    name: scripted_answer
    schema_digest: &script 75a5e4a28847ac8454e5095a6432fb3ee2525292ce6dcd6654b014f9d23ed4fa
    version: v1
    arguments: {instruction: *instruction}
    result: No. Backpacks go in the free lockers by the main entrance.
  - agent: answer
    call: write
    name: scripted_answer
    schema_digest: *script
    version: v1
    arguments:
      instruction: >-
        You run a museum help desk. Answer from the guide pages only. Reply in one sentence.
        End with the name of the page you used.
    result: "No. Backpacks go in the free lockers by the main entrance (guide page: bags)."
```

</details>

```sh
contextplay platform import rag.yaml --name 'Museum 2: your documents'
```

The edited instruction for **Write**:

`You run a museum help desk. Answer from the guide pages only. Reply in one sentence. End with the name of the page you used.`

![The guide workflow in Studio: the edited instruction, the two retrieved pages, and both answers](screenshots/studio-museum-rag.png)

### Level 3: one tool

No tool runs here. Its result is saved in the file, and both versions read it. **Check** that only the candidate names the hall first.

<details><summary>The file <code>one-tool.yaml</code></summary>

```yaml
format: 1
id: museum-one-tool
output_agent: desk
entry_schema:
  type: object
  required: [question]
  properties:
    question: {enum: ["When does Orbit open today?"]}
models:
  scripted: {provider: offline, name: scripted-model}

agents:
  - id: desk
    calls:
      - id: look_up
        context:
          system_prompt: &instruction >-
            You run a museum help desk. Look up times with your tool. Reply in one sentence.
          user_prompt: "{{ entry.question }}"
          model: {id: scripted, max_output_tokens: 512}
          tools:
            - name: get_opening_time
              description: Return today's opening time and hall for one exhibit.
              parameters: {type: object, properties: {exhibit: {type: string}}}
        offline_output: ""
        offline_tools:
          - name: get_opening_time
            arguments: {exhibit: Orbit}
      # The call you edit. It reads the saved tool result.
      - id: write
        context:
          system_prompt: *instruction
          user_prompt: |-
            {{ entry.question }}
            Tool result: {{ internal.look_up.tools.get_opening_time.result }}
          model: {id: scripted, max_output_tokens: 512}
          tools:
            - name: scripted_answer
              description: Return the answer written for this instruction.
              parameters: {type: object, properties: {instruction: {type: string}}}
        offline_output: Press Run workflow to see the answer.
        offline_tools:
          - name: scripted_answer
            arguments: {instruction: "{{ context.system_prompt }}"}
      - id: send
        context:
          user_prompt: "{{ internal.write.tools.scripted_answer.result }}"
          model: {id: scripted, max_output_tokens: 512}
        offline_output: "{{ context.user_prompt }}"

tool_bindings: {get_opening_time: fixture, scripted_answer: fixture}
fixtures:
  # The saved tool result. No tool runs in Studio.
  - agent: desk
    call: look_up
    name: get_opening_time
    schema_digest: 94b6bfa9de836b32b73b953b16aa50df8b71f39a2daa58756509c302d33ceaea
    version: v1
    arguments: {exhibit: Orbit}
    result: Orbit opens at 10:30 in Hall B.
  - agent: desk
    call: write
    name: scripted_answer
    schema_digest: &script 75a5e4a28847ac8454e5095a6432fb3ee2525292ce6dcd6654b014f9d23ed4fa
    version: v1
    arguments: {instruction: *instruction}
    result: Orbit opens at 10:30 in Hall B.
  - agent: desk
    call: write
    name: scripted_answer
    schema_digest: *script
    version: v1
    arguments:
      instruction: >-
        You run a museum help desk. Look up times with your tool. Reply in one sentence.
        Name the hall before the time.
    result: "Go to Hall B: Orbit opens at 10:30."
```

</details>

```sh
contextplay platform import one-tool.yaml --name 'Museum 3: one tool'
```

The edited instruction for **Write**:

`You run a museum help desk. Look up times with your tool. Reply in one sentence. Name the hall before the time.`

![The one-tool workflow in Studio: the edited instruction, the saved tool result, and both answers](screenshots/studio-museum-one-tool.png)

### Level 4: several tools

Both versions ask for the same three tools. **Check** that only the candidate mentions the backpack.

<details><summary>The file <code>many-tools.yaml</code></summary>

```yaml
format: 1
id: museum-many-tools
output_agent: planner
entry_schema:
  type: object
  required: [question]
  properties:
    question:
      enum:
        - >-
          Two adults, one child, one backpack: when can we see Orbit, and what do we pay?
models:
  scripted: {provider: offline, name: scripted-model}

agents:
  - id: planner
    calls:
      # Three calls, each named after the tool it asks for.
      - id: get_exhibit
        context:
          system_prompt: &instruction >-
            You plan museum visits. Look up every fact with a tool. Use at most three sentences.
          user_prompt: &question "{{ entry.question }}"
          model: &model {id: scripted, max_output_tokens: 512}
          tools:
            - name: get_exhibit
              description: Return the opening time and hall of one exhibit.
              parameters: {type: object, properties: {name: {type: string}}}
        offline_output: ""
        offline_tools:
          - {name: get_exhibit, arguments: {name: Orbit}}
      - id: get_ticket_price
        context:
          system_prompt: *instruction
          user_prompt: *question
          model: *model
          tools:
            - name: get_ticket_price
              description: "Return the ticket price for one visitor type: adult or child."
              parameters: {type: object, properties: {visitor: {type: string}}}
        offline_output: ""
        offline_tools:
          - {name: get_ticket_price, arguments: {visitor: adult}}
          - {name: get_ticket_price, arguments: {visitor: child}}
      - id: get_bag_rule
        context:
          system_prompt: *instruction
          user_prompt: *question
          model: *model
          tools:
            - name: get_bag_rule
              description: Return the museum rule for one kind of bag, such as backpack.
              parameters: {type: object, properties: {bag: {type: string}}}
        offline_output: ""
        offline_tools:
          - {name: get_bag_rule, arguments: {bag: backpack}}
      # The call you edit. It reads the four saved results.
      - id: write
        context:
          system_prompt: *instruction
          user_prompt: |-
            {{ entry.question }}
            Exhibit: {{ internal.get_exhibit.tools.get_exhibit.result }}
            Prices: {{ internal.get_ticket_price.tool_results }}
            Bag rule: {{ internal.get_bag_rule.tools.get_bag_rule.result }}
          model: *model
          tools:
            - name: scripted_answer
              description: Return the answer written for this instruction.
              parameters: {type: object, properties: {instruction: {type: string}}}
        offline_output: Press Run workflow to see the answer.
        offline_tools:
          - name: scripted_answer
            arguments: {instruction: "{{ context.system_prompt }}"}
      - id: send
        context:
          user_prompt: "{{ internal.write.tools.scripted_answer.result }}"
          model: *model
        offline_output: "{{ context.user_prompt }}"

tool_bindings:
  get_exhibit: fixture
  get_ticket_price: fixture
  get_bag_rule: fixture
  scripted_answer: fixture
fixtures:
  - agent: planner
    call: get_exhibit
    name: get_exhibit
    schema_digest: 2b7196d853bac7cea83330be9c2073848dedc10746eaf403bb5f73687531baf2
    version: v1
    arguments: {name: Orbit}
    result: Orbit opens at 10:30 in Hall B.
  - agent: planner
    call: get_ticket_price
    name: get_ticket_price
    schema_digest: &price 969c96fbc5d9a60747e3b7f0424b147511ee8935bb573b89a2b333010f2cdce2
    version: v1
    arguments: {visitor: adult}
    result: An adult ticket costs 12 euros.
  - agent: planner
    call: get_ticket_price
    name: get_ticket_price
    schema_digest: *price
    version: v1
    arguments: {visitor: child}
    result: A child ticket costs 5 euros.
  - agent: planner
    call: get_bag_rule
    name: get_bag_rule
    schema_digest: 372e7375a0394bf18b4d8efa0303a6f2f043d9b85289fee756ddeb218b928535
    version: v1
    arguments: {bag: backpack}
    result: Backpacks go in the free lockers by the main entrance.
  - agent: planner
    call: write
    name: scripted_answer
    schema_digest: &script 75a5e4a28847ac8454e5095a6432fb3ee2525292ce6dcd6654b014f9d23ed4fa
    version: v1
    arguments: {instruction: *instruction}
    result: Orbit opens at 10:30 in Hall B. You pay 29 euros.
  - agent: planner
    call: write
    name: scripted_answer
    schema_digest: *script
    version: v1
    arguments:
      instruction: >-
        You plan museum visits. Look up every fact with a tool. Use at most three sentences.
        Check the rule for any bag first.
    result: Orbit opens at 10:30 in Hall B. You pay 29 euros. Backpacks go in a locker.
```

</details>

```sh
contextplay platform import many-tools.yaml --name 'Museum 4: several tools'
```

The edited instruction for **Write**:

`You plan museum visits. Look up every fact with a tool. Use at most three sentences. Check the rule for any bag first.`

![The planner workflow in Studio: the edited instruction, the list of calls in each version, and both answers](screenshots/studio-museum-many-tools.png)

**Limit.** A scripted model cannot choose its tools, so `get_bag_rule` appears in both lists. With a real model, the same edit can add that tool to the candidate. [Level 4 in plain Python](example-python-many-tools.md) lets you try it.

### Level 5: a team

You edit the cashier, and the visitor reads the host. In the graph, click **Cashier** first. **Check** that the sum `12 + 12 + 5 = 29` reaches the candidate's final answer.

<details><summary>The file <code>multi-agent.yaml</code></summary>

```yaml
format: 1
id: museum-multi-agent
output_agent: host
entry_schema:
  type: object
  required: [question]
  properties:
    question:
      enum:
        - >-
          Two adults, one child, one backpack: when can we see Orbit, and what do we pay?
models:
  scripted: {provider: offline, name: scripted-model}

agents:
  - id: scout
    calls:
      - id: look_up
        context:
          system_prompt: &scout >-
            Look up the time, the hall and the bag rule. Use two sentences.
          user_prompt: "{{ entry.question }}"
          model: {id: scripted, max_output_tokens: 512}
          tools:
            - name: get_exhibit
              description: Return the opening time and hall of one exhibit.
              parameters: {type: object, properties: {name: {type: string}}}
            - name: get_bag_rule
              description: Return the museum rule for one kind of bag, such as backpack.
              parameters: {type: object, properties: {bag: {type: string}}}
        offline_output: ""
        offline_tools:
          - {name: get_exhibit, arguments: {name: Orbit}}
          - {name: get_bag_rule, arguments: {bag: backpack}}
      - id: write
        context:
          system_prompt: *scout
          user_prompt: |-
            {{ entry.question }}
            Tool results: {{ internal.look_up.tool_results }}
          model: {id: scripted, max_output_tokens: 512}
        offline_output: Orbit opens at 10:30 in Hall B. Backpacks go in a locker.

  - id: cashier
    depends_on: [scout]
    calls:
      - id: look_up
        context:
          system_prompt: &cashier >-
            Look up each ticket price and add them up. Use one sentence.
          user_prompt: "{{ entry.question }}"
          model: {id: scripted, max_output_tokens: 512}
          tools:
            - name: get_ticket_price
              description: "Return the ticket price for one visitor type: adult or child."
              parameters: {type: object, properties: {visitor: {type: string}}}
            - name: add_up
              description: Add a list of ticket prices in euros.
              parameters:
                type: object
                properties: {prices: {type: array, items: {type: integer}}}
        offline_output: ""
        offline_tools:
          - {name: get_ticket_price, arguments: {visitor: adult}}
          - {name: get_ticket_price, arguments: {visitor: child}}
          - {name: add_up, arguments: {prices: [12, 12, 5]}}
      # The call you edit.
      - id: write
        context:
          system_prompt: *cashier
          user_prompt: |-
            {{ entry.question }}
            Tool results: {{ internal.look_up.tool_results }}
          model: {id: scripted, max_output_tokens: 512}
          tools:
            - name: scripted_answer
              description: Return the answer written for this instruction.
              parameters: {type: object, properties: {instruction: {type: string}}}
        offline_output: Press Run workflow to see the answer.
        offline_tools:
          - name: scripted_answer
            arguments: {instruction: "{{ context.system_prompt }}"}
      - id: send
        context:
          user_prompt: "{{ internal.write.tools.scripted_answer.result }}"
          model: {id: scripted, max_output_tokens: 512}
        offline_output: "{{ context.user_prompt }}"

  - id: host
    depends_on: [scout, cashier]
    calls:
      - id: write
        context:
          system_prompt: Write one friendly reply from the notes. Leave no fact out.
          user_prompt: |-
            Question: {{ entry.question }}
            Scout: {{ upstream.scout }}
            Cashier: {{ upstream.cashier }}
          model: {id: scripted, max_output_tokens: 512}
        # The cashier's sentence arrives here, between the two facts from the scout.
        offline_output: >-
          Orbit opens at 10:30 in Hall B. {{ upstream.cashier }} Backpacks go in a locker.

tool_bindings:
  get_exhibit: fixture
  get_bag_rule: fixture
  get_ticket_price: fixture
  add_up: fixture
  scripted_answer: fixture
fixtures:
  - agent: scout
    call: look_up
    name: get_exhibit
    schema_digest: 2b7196d853bac7cea83330be9c2073848dedc10746eaf403bb5f73687531baf2
    version: v1
    arguments: {name: Orbit}
    result: Orbit opens at 10:30 in Hall B.
  - agent: scout
    call: look_up
    name: get_bag_rule
    schema_digest: 372e7375a0394bf18b4d8efa0303a6f2f043d9b85289fee756ddeb218b928535
    version: v1
    arguments: {bag: backpack}
    result: Backpacks go in the free lockers by the main entrance.
  - agent: cashier
    call: look_up
    name: get_ticket_price
    schema_digest: &price 969c96fbc5d9a60747e3b7f0424b147511ee8935bb573b89a2b333010f2cdce2
    version: v1
    arguments: {visitor: adult}
    result: An adult ticket costs 12 euros.
  - agent: cashier
    call: look_up
    name: get_ticket_price
    schema_digest: *price
    version: v1
    arguments: {visitor: child}
    result: A child ticket costs 5 euros.
  - agent: cashier
    call: look_up
    name: add_up
    schema_digest: e241fd22500b6cb606e65c30e236ad4cc9388a3aeee469747ce503417602187a
    version: v1
    arguments: {prices: [12, 12, 5]}
    result: 29
  - agent: cashier
    call: write
    name: scripted_answer
    schema_digest: &script 75a5e4a28847ac8454e5095a6432fb3ee2525292ce6dcd6654b014f9d23ed4fa
    version: v1
    arguments: {instruction: *cashier}
    result: You pay 29 euros.
  - agent: cashier
    call: write
    name: scripted_answer
    schema_digest: *script
    version: v1
    arguments:
      instruction: >-
        Look up each ticket price and add them up. Use one sentence. Show the sum.
    result: You pay 12 + 12 + 5 = 29 euros.
```

</details>

```sh
contextplay platform import multi-agent.yaml --name 'Museum 5: a team'
```

The edited instruction for **Write** of the **Cashier**:

`Look up each ticket price and add them up. Use one sentence. Show the sum.`

![The team workflow in Studio: the scout, cashier and host in the graph, the cashier's edited instruction, and both final answers](screenshots/studio-museum-multi-agent.png)

## If it does not match

- **`FIXTURE_MISS`** and no answer: the instruction in the box is not one of the two in the script. One missing space or a line break at the end is enough. Paste the edited instruction again, then press `Backspace` until the cursor stands right after the last period.
- **Baseline output and exact calls** is missing: **Comparison** was on **Candidate only**. It goes back there when you reload Studio or pick a workflow. Choose the entry that starts with **Default** and run again.
- **Both answers are the same**: you edited the wrong call, or **Comparison** shows one of your earlier edits. Paste the instruction into the call that this page names, choose the entry that starts with **Default** and run again.
- **The answer is `Press Run workflow to see the answer.`**: you pressed **Run prompt**. That runs one call and stops before the script is read. Press **Run workflow**.
- **`Create .venv and install contextplay[worker]==0.1.0 in it before running this workspace`**: the last two lines of step 1 did not finish. Run them again in `museum-studio`.
- **`CONFIG_ERROR: No such file or directory`**: the terminal is in another folder. Go to `museum-studio` and run the command again.
- **`command not found: contextplay`**, or **`No matching distribution found`**: [Create a workspace](cli-workspace.md#if-it-does-not-match) has the fix.
- **`Workflow ID has already been registered`**: you imported this workflow before. Pick it in the menu. If you changed the file since, import it again with a new `id` and another name.
- **`Address already in use`**: another program uses port 8417. Start with `contextplay serve --listen 127.0.0.1:8418`.

## Next

- [Register your own workflow](platform-workflows.md) shows what to change for an app of your own, then tests and releases an edit.
- [Workflow reference](platform-workflows-reference.md#plans-and-runs) says what the other **Run** buttons do.
- [Tour Studio](studio.md) walks through Slides Studio, a second page with its own sample app.
- [Examples](examples-index.md) run these five workflows on Claude and OpenAI models.

# Replay a whole workflow

**Do** · Beginner · 15 minutes · Python 3.11 or later, an Anthropic key · needs network

Your help desk app sorts each question, answers it and mails the reply to the visitor. You want to change one instruction in it. Does the change reach the final reply? And how do you find out without mailing the visitor twice?

Run the whole app two times, once with the current instruction and once with the edited one. This is called workflow scope. This page does it with a test outbox in place of the real mail service.

A run of the file makes four short model calls, billed to your own key.

## 1. Set up

If you did another guide or a plain Python example, keep its folder and terminal and go to step 2. After a framework example, open a new terminal first.

```sh
mkdir museum
cd museum
python3 -m venv .venv
.venv/bin/python -m pip install contextplay==0.1.0 anthropic==2.25.0
export ANTHROPIC_API_KEY="paste-your-key-here"
```

[Choose a model and set up your key](example-real-models.md) covers other models, cost and data retention.

## 2. Name the instructions

Create a file named `replay_workflow.py`. The Python blocks in steps 2 to 5 go into it, in order.

```python
import os

import anthropic

from contextplay import Edit, Experiment

client = anthropic.Anthropic()
MODEL = os.environ.get("MODEL", "claude-opus-5-6")

RELEASE = {
    "route": {"instruction": "Which desk should answer? Reply with one word: hours or tickets."},
    "hours": {"instruction": "Orbit opens at 10:30 in Hall B. Reply in one sentence."},
    "tickets": {"instruction": "An adult ticket costs 12 euros. Reply in one sentence."},
}
```

`route` picks a desk. `hours` and `tickets` are the two desks, and each question reaches only one of them.

```python
def render(step, recipe, inputs):
    return {
        "system": recipe["instruction"],
        "messages": [{"role": "user", "content": inputs}],
    }


def infer(step, request):
    reply = client.messages.create(model=MODEL, max_tokens=16000, **request)
    return "".join(block.text for block in reply.content if block.type == "text")
```

`render` builds a request from an instruction and a question. `infer` sends it to the model. [Use ContextPlay in your own app](your-own-app.md) explains both.

## 3. Write the workflow

```python
def send_mail(text):
    raise NotImplementedError("connect your mail service here")


def workflow(question, invoke, send=send_mail):
    choice = invoke("route", question).lower()
    desk = "tickets" if "tickets" in choice else "hours"
    reply = invoke(desk, question)
    send(reply)
    return reply
```

The first call picks the desk, and the second call answers. Then `send` mails the reply. `send` is an argument, so you can hand the workflow a different tool.

In a real app, `send_mail` would send. Here it stops the run instead, so you notice if it is ever called.

## 4. Swap in a test version of the tool

```python
outbox = []


def rehearsal(question, invoke):
    return workflow(question, invoke, send=outbox.append)
```

`rehearsal` is the same workflow with a list in place of the mail service. The model calls are still real.

Do this for every tool with a side effect: one that sends, writes or charges something. A workflow comparison runs your whole function twice, and ContextPlay holds nothing back. One of the two runs uses wording that nobody has approved yet.

## 5. Compare two whole runs

```python
experiment = Experiment(RELEASE, render, infer, rehearsal)
question = "What does an adult ticket cost?"
edit = Edit("tickets", "instruction", RELEASE["tickets"]["instruction"] + " Start with 'Today:'.")
for arm, run in experiment.run("workflow", edit, entry=question, compare=True).items():
    print(arm)
    print("  steps   ", " > ".join(call["step"] for call in run["calls"]))
    print("  visited ", run["visited"])
    print("  result  ", run["result"])
print("mails kept in the outbox:", len(outbox))
```

`Edit` names the step, the field and its new text. `entry` is the question your app starts from. ContextPlay hands it to `rehearsal` once for each of the two runs, called arms: `baseline` uses your current instructions, and `candidate` uses the edited `tickets` instruction.

Run the file:

```sh
.venv/bin/python replay_workflow.py
```

```text
baseline
  steps    route > tickets
  visited  True
  result   An adult ticket costs 12 euros.
candidate
  steps    route > tickets
  visited  True
  result   Today: An adult ticket costs 12 euros.
mails kept in the outbox: 2
```

This output comes from a scripted test model, so your wording will differ. **Check** that `visited` is `True` and that the outbox holds two mails.

## 6. Read the result

- **`visited` comes first.** `True` means the run used the step you edited. Only then do the answers tell you something about your edit.
- **`steps` shows the path.** Each arm made two model calls, so the comparison made four.
- **`result` is what your workflow returned.** The edit reached the final reply.
- **The outbox holds one mail per arm.** With the real tool, the visitor would have received both.

If the two results differ in a way you did not expect, go through `run["calls"]` of both arms in order. The first call with a different `request` should be the step you edited. If an earlier answer already differs, the model worded it differently by itself.

## Ask a question the edit cannot reach

Change one line in the file and run it again:

~~~python
question = "When does Orbit open?"
~~~

```text
baseline
  steps    route > hours
  visited  False
  result   Orbit opens at 10:30 in Hall B.
candidate
  steps    route > hours
  visited  False
  result   Orbit opens at 10:30 in Hall B.
mails kept in the outbox: 2
```

Now `visited` is `False`. The question went to the `hours` desk, so your edited `tickets` instruction was never used. These two answers say nothing about the edit. Ask a question that reaches the edited step.

## Which scope to use

| Question | Prompt scope | Workflow scope |
| --- | --- | --- |
| What runs? | The one call you edited | The whole app |
| Where does its input come from? | A saved call | The app works it out from `entry` |
| How many model calls per arm here? | 1 | 2 |
| Do tools run? | No | Yes, once per arm |
| What do you learn? | What this call says now | Whether the edit reaches the result |

Try wordings in prompt scope until you like one. Then confirm it in workflow scope.

**Limit.** This page compares one question. A live model can also word the same answer differently each time. Repeat the run, and try the questions your users really ask.

## If it does not match

- **`Could not resolve authentication method`**: the key is not set in this terminal. Run the `export` line again.
- **`connect your mail service here`**: `Experiment` was given `workflow` instead of `rehearsal`. With a real mail service, a mail would have gone out.
- **`workflow entry required`**: `entry=question` is missing.
- **`visited` is `False` for the ticket question**: `route` picked the other desk. Print `run["calls"][0]["response"]` to see what it said.

## Next

- [Replay one call](replay-one-call.md) reads every field of a result.
- [Save a call and replay it later](saved-inputs.md) keeps an input in a file.
- [LangGraph examples](example-langgraph.md) run the same comparison on graphs and agents.

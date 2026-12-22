# What ContextPlay is

**Beginner** · 5 minutes · nothing to install · offline

A tide board says low tide at North Pier is at 06:40. A small AI app reads it and writes **Open the survey gate at 06:40.** The survey team now wants the gate closed at low tide. Can you try the new wording and see the new answer, without editing the app?

That is the job ContextPlay does. **Change the context. Keep the code.**

## The idea in one minute

An AI app makes model calls. Each call receives some **context**: the text the model is given. An instruction, a system prompt and a tool result are all context.

When an answer is wrong, the fix is often in the context, not in the code around it. ContextPlay lets you:

1. **Observe** the app as it runs, so you can see which calls it makes.
2. Write an **edit**: one change to the context of one call.
3. **Replay** that call with the edit applied.
4. Read the original answer beside the new one.

Your application code stays as it is.

## What a comparison looks like

In the tide board app, one step extracts the time and a second step, the writer, writes the sentence. You edit the writer's instruction from "Open the survey gate" to "Close the survey gate". ContextPlay runs the writer twice and reports both answers.

| Arm | What it uses | Answer |
| --- | --- | --- |
| Baseline | The instruction the app has today | `Open the survey gate at 06:40.` |
| Candidate | Your edit | `Close the survey gate at 06:40.` |

You will run this exact comparison in [Replay one call with an edit](replay-one-call.md). [Your first replay](first-replay.md) starts with an even smaller app, a museum help desk.

## The words you need

Every page uses these words in the same way. The [glossary](glossary.md) has the full list.

| Word | Meaning |
| --- | --- |
| Context | The text a model call receives |
| Observation | A record of which calls ran. It holds metadata, never the text |
| Edit | One change to one field of one step |
| Replay | Run a call again with the edit applied |
| Baseline, candidate | The arm that uses today's value, and the arm that uses your edit |
| Arm | One side of a comparison |
| Scope | How much of the app runs in a replay. Prompt scope runs one call. Workflow scope runs the whole app |
| Digest | A fingerprint (SHA-256) of a request. Two equal digests mean the two requests were identical |
| Planner | A small program that checks a replay before any model call runs |

## Two ways to use it

| You want to | Use | Start at |
| --- | --- | --- |
| Compare an edit inside your own Python or Node.js app | The SDK | [Your first replay](first-replay.md) |
| Keep edits, test them on many cases and release one | The CLI and the browser Studio | [Your first CLI workspace](cli-workspace.md) |

Both work on your machine. The examples use a stand-in model that returns fixed answers, so nothing needs a model key or the network.

## What ContextPlay does not do

- It does not judge whether an answer is good. You read the two answers, or you write checks for them.
- Observation does not make a call replayable by itself. Replay needs inputs that you approve.
- The stand-in model in the examples says nothing about how a real model will answer. [Use a real model](example-real-models.md) covers that step.

## Next

- [Set up once](setup.md)
- [All pages](README.md)

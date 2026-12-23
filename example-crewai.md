# CrewAI examples

**Do** · Beginner to advanced · 10 to 20 minutes per level · Python 3.11 to 3.13 (CrewAI does not support 3.14 or later), an Anthropic or OpenAI key · needs network

You have a CrewAI app and an idea for a better instruction. These five small apps show how to try it: change the instruction, run the old and the new version, and compare. Each one runs on a real Claude or OpenAI model.

| Level | You build | You learn to |
| --- | --- | --- |
| [1. One prompt](example-crewai-simple-prompt.md) | A help desk that answers one question | Compare an old and a new instruction |
| [2. Answer from your documents (RAG)](example-crewai-rag.md) | A search over a small museum guide | Change the instruction and keep the pages it found |
| [3. One agent, one tool](example-crewai-one-tool.md) | An agent that looks up a time | Replay the last call without running the tool again |
| [4. One agent, several tools, reasoning](example-crewai-many-tools.md) | An agent that plans a visit | See whether an edit changes the tools the agent picks |
| [5. A team of agents, several tools, reasoning](example-crewai-multi-agent.md) | A scout, a cashier and a host | Edit one agent and follow the effect to the last one |

Every page stands alone: you set up, build one file step by step, run it and read the result. Start with level 1 if ContextPlay is new to you. Otherwise open the level that looks like your app.

## Where ContextPlay fits

Your crew stays a normal CrewAI crew. In each agent, one line changes. Before:

```python
llm=llm,
```

After:

```python
llm=ThroughContextPlay(model=llm.model, step="desk", invoke=invoke),
```

`"desk"` is the name you give this model step. `ThroughContextPlay` is a small class that every level page shows in full. CrewAI takes it for a model, and the class hands each call to `invoke`. `invoke` saves what the step received, calls the model through your own function and saves the answer. Around the crew you write five small things:

| You write | What it is for |
| --- | --- |
| `RELEASE` | The instructions ContextPlay may change, one entry per step |
| `render` | Adds an instruction to the messages CrewAI prepared |
| `infer` | Sends the request. The only place that calls the model |
| `workflow` | Builds and runs your crew. ContextPlay calls it and passes in `invoke` |
| `ThroughContextPlay` | Hands CrewAI's model calls to ContextPlay. The same class on every page |

`model=llm.model` gives CrewAI the name it requires. The `llm` in `infer` decides which model answers.

Write all three functions with `def`, not `async def`. Saved calls stay in your program's memory. ContextPlay writes no file and sends nothing over the network.

CrewAI still writes its own message from an agent's `role`, `goal` and `backstory`, and `render` adds your instruction to the end of it. Move the rules you want to test out of the agent and into `RELEASE`. If a rule stays in the agent too, the model reads the old and the new one together.

## Seven words these pages use

| Word | Meaning |
| --- | --- |
| Context | Everything the model receives in one call. On these pages you edit one part of it, the instruction |
| Step | A named place in your app that calls the model. An agent with tools calls it several times, and an edit applies to every one of those calls |
| Arm | One of the two runs in a comparison |
| Baseline | The arm with your current instruction |
| Candidate | The arm with your edited instruction. A single run has this name too |
| Prompt scope | Repeat one saved call. No other step and no tool runs |
| Workflow scope | Run the whole app again, tools included |

## If your app looks different

You can skip this until you connect an app of your own.

| Your crew has | What to do |
| --- | --- |
| Agents in `crew.jsonc` or `agents.yaml` | Your Python code has no `llm=llm` line. Set the model in `workflow`, as shown [below](#a-crew-defined-in-files) |
| More than one agent | Give each one its own `ThroughContextPlay` with its own step name, as level 5 shows. Without it an agent still answers, but ContextPlay does not save its calls and no edit reaches them |
| A manager, with `Process.hierarchical` | Write `manager_llm=ThroughContextPlay(model=llm.model, step="manager", invoke=invoke)` and add a `manager` entry to `RELEASE` |
| `memory=True` | Set it to `False` while you compare. Otherwise `candidate` reads what the `baseline` run stored |
| A task with `output_pydantic` | It still works, because CrewAI also writes the schema into the task, but the API no longer enforces it. If an answer does not fit, CrewAI asks the model again. Those calls are saved under the same step, after the answer |
| An async start, such as `akickoff` | Inside `workflow`, write `asyncio.run(crew.akickoff())` |

### A crew defined in files

`crewai create crew` makes a project like this. Load the crew in `workflow` and set the model of every agent there, each with its own step name:

```python
from crewai.project import load_crew


def workflow(question, invoke):
    crew, inputs = load_crew("crew.jsonc")
    crew.agents[0].llm = ThroughContextPlay(model=llm.model, step="desk", invoke=invoke)
    return crew.kickoff(inputs={**inputs, "question": question}).raw
```

`"question"` is the placeholder in your task text, written there as `{question}`. For a `@CrewBase` class, write `crew, inputs = YourCrew().crew(), {}` in place of the `load_crew` line. New `crew.jsonc` projects set `"memory"` to `true`. Set it to `false` while you compare.

## More with CrewAI

- [Replay a reviewed app with the launcher](replay-launcher.md): one command, for a small offline script that a colleague approved.
- [Record which calls ran](observe.md) without saving their text. The CrewAI hook is in [the integration notes](integrations.md#crewai).

## Next

- [CrewAI: one prompt](example-crewai-simple-prompt.md)
- [Use ContextPlay in your own app](your-own-app.md)
- [The same five levels in other frameworks](examples-index.md)

# Choose a model and set up your key

**Do** · Beginner · 5 minutes · an Anthropic or OpenAI account · needs network

The step-by-step examples and the guides ask a real model. Where does your key go? Which model should you use, and what does a run cost? The answers are the same for all of them, so they are here once.

The short version: set `ANTHROPIC_API_KEY` in your terminal, and they use Claude Opus 5.6.

## 1. Set your key

Create a key on the [API keys page](https://platform.claude.com/keys/api-keys) of the Claude Console. Under **Scope**, choose a workspace, not **Organization**. Then set the key in the terminal where you run the examples:

```sh
export ANTHROPIC_API_KEY="paste-your-key-here"
```

To use OpenAI instead, create a key on [OpenAI's key page](https://platform.openai.com/api-keys) and set two variables. Step 2 shows the right `MODEL` for your framework:

```sh
export OPENAI_API_KEY="paste-your-key-here"
export MODEL="openai:gpt-6.3-astra"
```

Both last until you close the terminal. Never put a key in a Python file or in Git.

Many shells also keep every `export` line in a history file. To leave the key out of it, run this line instead, paste the key and press Enter. Nothing shows while you paste:

```sh
read -rs ANTHROPIC_API_KEY && export ANTHROPIC_API_KEY
```

**Check** that the key is set, without printing it:

```sh
test -n "$ANTHROPIC_API_KEY" && echo "key is set"
```

```text
key is set
```

## 2. Choose a model

The examples read the model's name from `MODEL`. Without it, they use Claude Opus 5.6. Each framework writes the name in its own form:

| You run | Claude | OpenAI |
| --- | --- | --- |
| LangGraph, LangChain, Deep Agents | `anthropic:claude-opus-5-6` | `openai:gpt-6.3-astra` |
| Google ADK, CrewAI | `anthropic/claude-opus-5-6` | `openai/gpt-6.3-astra` |
| Plain Python, Node.js, the guides | `claude-opus-5-6` | These files use Claude only |

Put another name from this table in the same form to change the model:

| Claude model | Input | Output | Good to know |
| --- | ---: | ---: | --- |
| `claude-opus-5-6` | $4 | $20 | The default |
| `claude-sonnet-5-6` | $2 | $10 | Half the price |
| `claude-haiku-5-5` | $0.10 | $0.50 | The lowest price, for prompts up to 100K tokens |

Prices are in US dollars per million tokens, as of December 2026. [Anthropic's pricing page](https://platform.claude.com/docs/en/about-claude/pricing) has today's. For OpenAI, the examples use `gpt-6.3-astra`. [OpenAI's model list](https://developers.openai.com/api/docs/models) shows the others.

`MODEL` stays set when you move to another framework. Set it again in the new form, or go back to the default:

```sh
unset MODEL
```

## 3. Know what a run costs

| Example | Model calls in one run |
| --- | ---: |
| One prompt, or answers from documents | 3 |
| One tool | 4 |
| Several tools | 7 |
| LangGraph: edit one side of a branch | 8 |
| A team of agents | 14 to 16 |

Each guide says at its top how many calls it makes. The counts in the table come from a scripted test model. In the examples with tools, a live model can make more or fewer calls.

The calls are short. Suppose a run makes four calls, each with 500 input and 500 output tokens. With Claude Opus 5.6 that is 2,000 tokens at $4 per million and 2,000 at $20 per million, about five cents. With Deep Agents, every call also carries the definitions of its built-in tools, which roughly doubles that. The model's reasoning counts as output, even when you do not see it.

## 4. Check what happens to your data

Your instructions, questions and tool results go to the provider you chose, under your account's terms. Nothing is sent to ContextPlay. If you use a tracing service such as LangSmith, it can receive them too.

Claude Opus 5.6 needs 30-day data retention. That is the standard setting of an Anthropic organization. If yours has zero data retention, use Claude Opus 5.5 instead. It costs the same. Write it in your framework's form, for LangGraph like this:

```sh
export MODEL="anthropic:claude-opus-5-5"
```

[Anthropic's retention page](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention) has the details.

## 5. Expect different wording

The pages show answers from a scripted test model, which repeats itself. A live model does not. Compare the facts, not the exact words. Run a comparison a few times, with more than one question, before you decide that an edit is better.

## Next

- [All examples](examples-index.md) lists five levels for each framework.
- [Keys and models](troubleshooting.md#keys-and-models) has the fix when an example stops with a message about a key, a model or a limit.
- [Use ContextPlay in your own app](your-own-app.md) starts from code you already have.

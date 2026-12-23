# Install only the Python integration you use

**Look up** · Reference · Python 3.11 or later

The [examples](examples-index.md) and [your own app](your-own-app.md) need nothing from this page. Their own install lines are complete.

The package `contextplay` installs no framework. An extra, a name in square brackets, adds one:

```sh
.venv/bin/python -m pip install 'contextplay[langgraph]==0.1.0'
```

| Extra | What it adds | Tested with |
| --- | --- | --- |
| `langgraph` | LangGraph | 1.3.3 |
| `langchain` | LangChain | 1.7.0 |
| `deepagents` | Deep Agents | 0.7.53 |
| `adk` | Google ADK | 2.16.1 |
| `crewai` | CrewAI. On Python 3.14 or later it adds nothing, so use 3.13 | 1.15.52 |
| `worker` | LangGraph, for the worker that runs a [workspace](cli-workspace.md) | 1.3.3 |

- If you already have the framework, install plain `contextplay==0.1.0` and keep your own versions.
- Give Google ADK and CrewAI separate environments. They bring different telemetry packages, and ContextPlay tests them apart.
- The LangGraph and LangChain extras can install a newer version than the tested one. The launcher that records calls checks [exact versions](observe-reference.md#versions-the-launcher-expects).

## Next

- [Integration notes](integrations.md) lists the hooks that record calls in each framework.
- [Continuous integration and release packages](ci.md#install-from-a-checkout-or-wheel) covers an install from a checkout or a wheel.

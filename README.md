<img src="site/mark.svg" width="54" alt="ContextPlay">

# ContextPlay handbook

**Change the context. Keep the code.** Edit prompts and instructions at one call or across several workflow nodes. Compare outputs with a baseline, refine the context and release the version you approve without editing application code.

[Interactive walkthrough](https://contextplay-ai.github.io/contextplay/docs/) · [Local preview and contributions](CONTRIBUTING.md) · [Start the studio](https://github.com/contextplay-ai/contextplay/blob/6a8aa809229f64531c3f832197d6ed4e62192f41/README.md#run-locally) · [Example library](https://github.com/contextplay-ai/contextplay/blob/6a8aa809229f64531c3f832197d6ed4e62192f41/examples/standalone.md) · [Operations](https://github.com/contextplay-ai/contextplay/blob/6a8aa809229f64531c3f832197d6ed4e62192f41/ops/RUNBOOK.md)

## Start here

New to ContextPlay? Follow the guided path in order. Each step has a command to run and the output to expect. Steps 1 to 4 run on your machine with synthetic data and include screenshots. Step 5 is optional and calls OpenAI or Claude with your own key.

| Step | Page | You finish with | Time |
| ---: | --- | --- | ---: |
| 0 | [Start here](start-here.md) | The idea, the five words you need and the route | 3 min |
| 1 | [Set up once](guide-setup.md) | The examples, the Python SDK and the planner installed and checked | 10 min |
| 2 | [LangGraph from first run to your own graph](guide-langgraph.md) | An edit compared in a graph you wrote | 45 min |
| 3 | [Deep Agents from first run to your own agents](guide-deepagents.md) | The same for agents, middleware and subagents | 45 min |
| 4 | [CLI and Studio from first replay to a release](guide-studio.md) | An edit planned, replayed, evaluated, promoted and rolled back, then repeated in the browser | 40 min |
| 5 | [Use a real model with OpenAI or Claude](guide-real-models.md) | LangGraph, LangChain and Deep Agents examples wired to a provider with your own key | 30 min |

The framework pages climb the same nine levels: run, observe, edit one call, run the full workflow, change the wording and input, reuse a saved handoff, observe tools and teams, add hooks, and compare an edit in your own app.

Everything below this section is reference. You do not need it to finish the guided path.

## Go further

After the guided path, these chapters cover the Studio, candidate search, review and operations. They are reference walkthroughs and some need a source checkout or a running service.

| Chapter | What you will do | How to check your work |
| --- | --- | --- |
| 1. [Compare a prompt edit](platform-workbench.md) | Compare the Research assistant’s original and edited Analysis prompts | Inspect the output and check which calls ran |
| 2. [Compare candidates](campaign.md) | Search development cases and evaluate a frozen winner | Inspect failures and the held-out results |
| 3. [Review a change](governance.md) | Trace an approval through a release | Verify scope, generation and rollback history |
| 4. [Operate a pilot](deployment.md) | Exercise the team service with disposable state | Rehearse restore before handling sensitive data |

## Understand the system

A request contains the context for one call. A workflow decides which calls run and how outputs connect them. [Rendering](render-core.md) prepares a request, [planning](planner.md) chooses the allowed operation and [tracing](traces.md) records what happened. A trace can be useful even when its contents are insufficient for replay.

[![From one draft through prompt or workflow scope to a comparison](diagrams/readme.svg)](diagrams/readme.svg)

Read the [platform architecture](platform-architecture.md) for the design, the [acceptance review](acceptance-review.md) for open limits and the [test guide](verification.md) for reproduction steps.

## Install and upgrade

[Install ContextPlay from the package registries](install.md) to use the Python or Node.js SDK, embed the Rust planner or launch a local studio without a repository checkout.

Start with [Python extras](python-install.md) or the [native packages](native-packages.md). Check the [SDK callback contract](experiment-isolation.md) before connecting your workflow. Read the [changelog](changelog.md) for worker migration and previously issued plan previews.

## Maintain the project

Use [repository operations](https://github.com/contextplay-ai/contextplay/blob/6a8aa809229f64531c3f832197d6ed4e62192f41/ops/RUNBOOK.md) for branch policy and release checks, [CI](ci.md) for the individual test suites, [public contracts](kit-public.md) for the clients and [source provenance](sources.md) for historical material.

## Reference

Every guide, grouped by what you are trying to do. On the published site, **All guides** at the end of this page lists them by title.

### Use the Studio, CLI and API

| Guide | Contents |
| --- | --- |
| [General playground](platform-workbench.md) | Edit a call, inspect assembly, branch, evaluate and release from the browser |
| [Platform API](platform-api.md) and [CLI](platform-cli.md) | Registration, immutable versions, Git import, comparisons, optimization and releases |
| [CLI and API](api.md) | Reproducible experiments, cases and version operations |
| [Review a shared prompt](components.md) | Use Versions → Shared components to inspect consumers, review the diff and save one branch. An offline example is available. |
| [Campaigns](campaign.md) | Evaluation and optimization evidence |
| [Slides workbench](workbench.md) | Inputs, source links, previews, results and release controls |
| [Queue a reviewed preview](kit-api.md) | Same-edit prompt and workflow jobs, resumable status, signed index and conditional transitions |

### Connect your application

| Guide | Contents |
| --- | --- |
| [Framework integrations](integrations.md) | Native observation hooks, discovery, correlation and compatibility |
| [Runtime adapters](adapters.md) | SDKs, signed run pins, capture policy and local inference |
| [Python and TypeScript delivery](platform-sdk.md) | Signature verification, local rendering, cohort scope and revocable run leases |
| [Go and JVM clients](remote-clients.md) | Local observation, packaged SDKs, scoped credentials, job cancellation and shared conformance checks |
| [Stream traces](traces.md) | Collect metadata, find missing fragments and inspect earlier revisions across Python and Node |
| [Capture pipeline](capture.md) | Metadata policy, overload behavior, mandatory delivery and reproducible SDK benchmarks |
| [Run a customer worker](customer.md) | Signed outbound jobs, private inputs and three-profile offline verification |

### Review and release

| Guide | Contents |
| --- | --- |
| [Release governance](governance.md) | Assign review duties, approve bounded edits, monitor promotion, handle incidents and verify signed checkpoints |
| [Signing keys](signing.md) | Named signers, trust changes and emergency retirement |
| [Incident response](incident-response.md) | Contain a failed rollout, provider interruption, access incident or service outage and verify recovery |
| [Offline worker admission](worker-supply.md) | Sign and review a staged Python installation, bind queued work and revoke a build |

### Run a team service

| Guide | Contents |
| --- | --- |
| [Team pilot](team.md) | PostgreSQL, encrypted snapshots, approvals, jobs and rollback |
| [Private installation](deployment.md) | Compose profile, build verification and operating limits |
| [Team data keys](team-keys.md) | Provision a scoped envelope, rotate wrapping keys and recover encrypted state |
| [Organization sign-in](federation.md) | Configure an optional team issuer, provision people and workloads, rotate trust and require fresh authentication |
| [Operations](operations.md) | Retention, backup and recovery checks |
| [Worker autoscaling](autoscaling.md) | Run bounded local pools, inspect scoped leases and drain safely before changing project limits. |
| [Team service objectives](objectives.md) | Inspect registry latency and error budgets, capture intake, queue delays and signed release acknowledgements in Operations. |
| [Team capture limits](collector.md) | Split the collector from the API, enforce shared quotas, inspect storage and rehearse recovery. |
| [Queued study recovery](study-storage.md) | Encrypted evaluation pages, progress counters, crash recovery and cancellation |

### How it works inside

| Guide | Contents |
| --- | --- |
| [Registered request rendering](render-core.md) | Render approved inputs, verify tool turns and inspect retained and dropped content |
| [Rust planning and bindings](planner.md) | Scope, expected slot hashes, rejection codes and host conformance |
| [Restricted hosts](restricted-host.md) | Verify signed packages and serve pure planning and rendering over a private Unix socket. |
| [Native forks](native-forks.md) and [replay capture](replay-capture.md) | Trusted application runs and recoverable inputs |
| [Metered local experiments](dispatch.md) | Per-call limits, stable retries, uncertain outcomes and signed reconciliation |
| [Shared dispatch quotas](dispatch-quotas.md) | Scope limits for requests, tokens, bytes and unresolved provider calls across campaigns |
| [PostgreSQL accounting](dispatch-postgres.md) | Independent campaign storage, policy pins and recovery after a stale restore |
| [Slides design](architecture.md) and [independent slides review](review.md) | Scope, trade-offs, verification and open limits of the original example |
| [Slides execution](engine.md) | Local engine, workflow boundaries and release gate |

### Limits and measurements

Use synthetic data during development. The default setup runs locally with deterministic fixtures. The authenticated team service is a small-project pilot. Its operational limits are documented in the team guide. A passing fixture test cannot establish production model quality or production capacity.

### Team registry reads under capture load

The [storage guide](registry-storage.md) describes the encrypted workflow copies, their independent budget and the limits of a successful read during an outage. Reproduce the [two-replica checks](registry-tests.md) and [single-host load measurements](collector-load.md) with disposable data.

### Regional placement pilot

Use the [operator guide](placement.md) for signed workspace routes, the CLI and single-writer transfer within one region. The [test guide](placement-tests.md) covers lease expiry, frozen recovery and cross-tenant checks. Keep the [cell loss drill](placement-load.md) separate from the main suite.

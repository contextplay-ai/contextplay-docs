# Respond to a ContextPlay incident

**Internals** · for maintainers and operators · [All shelves](README.md)

Use this guide during a synthetic rehearsal before accepting traffic. The deployment owner records the on-call lead, backup responder, security contact, data owner and incident channel outside the service. Test that a page reaches a human who can stop admissions. An unstaffed escalation path blocks launch.

## First response

1. Record UTC time, affected region, tenant and workflow identifiers, current generation, release digest and first failed operation. Keep prompts, customer identifiers, credentials and model responses out of incident logs.
2. Assign one incident lead. Stop rollout and pause the affected ingress or dispatch path at the deployment boundary. Keep unaffected scopes serving only if isolation is verified. Preserve audit checkpoints and receipts.
3. Use [operations metrics](objectives.md) and independent client probes. Compare admitted requests with successful reads, dropped capture events, oldest queued job, observed release generation and unresolved provider reservations. A quiet service can have zero successful requests.
4. Select the matching procedure below. Record who authorized every change. If a safe recovery step needs a missing key, permission or trusted checkpoint, keep that scope closed.

## Containment and recovery

| Symptom | Contain and investigate | Evidence required to reopen |
| --- | --- | --- |
| Release regression | Stop expansion. Record the incident and observed health in [rollback or revocation](governance.md). Check old leases as well as fresh resolutions. | A fresh resolution selects the approved generation, old pins obey policy, an independent reviewer records follow-up and health recovers. |
| Queue or capture backlog | Throttle the affected source, inspect tenant admission and [collector backlog](operations.md#collector-backlog), then check worker leases. Never delete jobs to clear an alert. | Backlog falls for each affected scope. A fresh request receives one durable receipt and readback. A sibling tenant still meets its queue budget. |
| Provider timeout | Stop new metered work. Keep ambiguous attempts charged and retain concurrency reservations. Match the operation key and request digest against the [dispatch ledger](dispatch.md). | The trusted authority reconciles usage, repeated submission cannot create another charge and the remaining budget agrees with the ledger. |
| Signing or key exposure | Suspend signing and promotion. Isolate the signer, preserve the last independently trusted digest and follow [key rotation](signing.md). Treat artifact signing and tenant encryption as separate incidents. | An independent client rejects a stale or unknown signer, verifies the new checkpoint and reads only permitted releases. |
| Unexpected payload access | Restrict the affected principal and source grant. Scope the exposure through access metadata and notify the designated security and data owners. Inventory exports, copies and backups. Use [erasure](platform-api.md) only with verified scope and authorization. | Prior credentials and stale grants fail. Restore from a pre-withdrawal backup cannot reveal erased content. The data owner accounts for every external copy. |
| SDK or adapter regression | Halt client rollout. Pin the last approved compatible SDK and worker combination. Check [package compatibility](ci.md#check-compatibility) and [stream semantics](provider-streams.md). | Both execution orders, cancellation, tool boundaries and cross-tenant isolation pass against the supported servers. Existing signed releases remain verifiable. |
| Cell or storage loss | Fence the old writer, stop admissions and use [placement recovery](placement-tests.md) and the [independent recovery checkpoint](governance-recovery.md). Never activate two writable primaries. | Readback, duplicate receipts, deletion fences and release history agree with the trusted checkpoint. Record recovery time and data loss by state class before failback. |

## Close the incident

The incident lead records the last known good state, UTC timeline, affected operations, failed and successful probes, actions, residual risk and who accepted it. A second responder independently rechecks the affected and sibling scopes. Require an owner and due date for each follow-up. Retain sanitized evidence in an access-controlled location. Repeat the failure in a disposable environment and add a regression before removing temporary mitigations.

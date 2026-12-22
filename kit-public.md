# Public kit contract

**Internals** · for maintainers and operators · [All shelves](README.md)

A source checkout contains the inputs needed to generate and package the Go and
JVM transports and test the live `kit-v1` team API. Start with the
[repository prerequisites](https://github.com/contextplay-ai/contextplay/blob/6a8aa809229f64531c3f832197d6ed4e62192f41/README.md#verify).

- [Operation catalog](https://github.com/contextplay-ai/contextplay/blob/6a8aa809229f64531c3f832197d6ed4e62192f41/contracts/kit-v1.yaml) lists the kit methods and the
  pilot's `plan-inputs` extension. Both clients retain distinct methods for the
  [default transport](https://github.com/contextplay-ai/contextplay/blob/6a8aa809229f64531c3f832197d6ed4e62192f41/contracts/remote.yaml).
- [JSON Schema definitions](https://github.com/contextplay-ai/contextplay/blob/6a8aa809229f64531c3f832197d6ed4e62192f41/contracts/kit-v1.schemas.json) cover both plan
  scopes, submission, experiment state, channel transitions and errors. The
  [team API test](https://github.com/contextplay-ai/contextplay/blob/6a8aa809229f64531c3f832197d6ed4e62192f41/tests/kit-api.py) validates responses from a disposable
  PostgreSQL-backed service. It supplies current identifiers using
  `plan-inputs` and the [synthetic prompt fixture](https://github.com/contextplay-ai/contextplay/blob/6a8aa809229f64531c3f832197d6ed4e62192f41/contracts/kit-v1.prompt.json).

```sh
.venv/bin/python scripts/generate-clients.py --check
cargo build --locked --workspace
.venv/bin/python tests/kit-api.py
scripts/test-remote.sh
package_dir=$(mktemp -d)
.venv/bin/python scripts/package-clients.py --output "$package_dir"
```

The unsigned local package record retains `kit_sha256` as the pinned source
archive identifier. `kit_catalog_sha256` identifies the public operation catalog
used for transport generation. The archive identifier records provenance of
the reviewed contract. Verification of the archive itself happens separately.

With the original handoff materials available, run `scripts/test-handoff.sh`.
It verifies the pinned archive and appendix, checks the ordered operation list
and every schema against the archive, and runs the independent handoff tests.
The public catalog, schemas and test fixture contain only transport fields and
validation constraints needed by the clients and tests. See the
[team kit API](kit-api.md) for runtime behavior.

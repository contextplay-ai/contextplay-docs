# ContextPlay changelog

**Look up** · Reference · [All shelves](README.md)

The core repository maintains new release notes in `CHANGELOG.md`.

## Before the repository split

- The npm package ships compiled JavaScript, declarations and license files.
- Slides Studio wraps the release indicator on narrow screens.

- ContextPlay and its community repositories use Apache 2.0. The packaged application and SDKs carry license and notice files. See the [repository guide](https://github.com/contextplay-ai/contextplay/blob/6a8aa809229f64531c3f832197d6ed4e62192f41/REPOSITORIES.md) for ownership and update instructions.

- Local SDK experiments now pin the chosen request and input before invoking application callbacks. Retained calls cannot start after an arm closes. An unhandled or suppressed provider failure prevents comparison from continuing. See [experiment isolation](experiment-isolation.md).
- The ordinary Python SDK no longer installs LangGraph. Existing studio checkouts using `uv sync --locked` keep it. Applications that import the built-in worker should install the [worker extra](python-install.md) before upgrading.
- [Optional native packages](native-packages.md) provide a CPython stable ABI wheel and a Node-API module. Each target gets a compatibility catalog with SHA-256 digests.
- The Rust minimum toolchain is declared in the manifests. The planner build identity includes its manifest. Regenerate pending plan previews after updating the worker and refresh operator attestations for the new lockfile. Existing releases stay pinned.
- [Standalone replay](https://github.com/contextplay-ai/contextplay/blob/6a8aa809229f64531c3f832197d6ed4e62192f41/examples/replay.md) supports one registered two-step chain in each example family. The SDK-free files remain runnable directly.

# Continuous integration and release packages

**Internals** · for maintainers and operators · [All shelves](README.md)

[CI](https://github.com/contextplay-ai/contextplay/blob/6a8aa809229f64531c3f832197d6ed4e62192f41/.github/workflows/ci.yml) runs on pushes to `main`, pull requests, merge queue updates and manual dispatches. It checks out the pinned public submodules and requires no repository secrets. The test environment builds from the Cargo, uv and npm locks. Runtime tests use synthetic inputs, localhost services and disposable state. Dependency installation downloads build tools, libraries and browser binaries.

| Job | Coverage |
| --- | --- |
| Workflow and shell lint | Pinned actionlint and ShellCheck check the workflow definitions and CI scripts. |
| Test (core) | Rust formatting, Clippy with warnings denied, [dependency and unsafe boundaries](rust-graph.md), release policy tests, workspace tests, Python and TypeScript SDKs, local examples, CLI, component and trace APIs, replay and observation integration, and public repository checks. |
| Test (browser) | Chromium and WebKit exercise the workbench, team APIs, federated sign-in, governed releases and rendered diagrams in the published handbook. |
| Test (clients) | Packaged Go and JVM clients, Go race tests, Java assertions and transport conformance against local services. |
| Test (native) | Minimum Rust 1.89 compilation, native Python and Node bindings, planner and renderer parity, wheel and npm package installation on clean paths. |
| Test (frameworks) | Six standalone tracks, copied single-file lessons, local HTTP checks and native SDK integration tests with separate CrewAI dependencies. |
| Required checks | Reports success only after lint and the entire test matrix succeed. |

The merge rule should require the exact **Required checks** status from GitHub Actions. Add it after the first CI run registers the check. Keep the job name stable and avoid path filters on the required workflow so docs-only changes and merge queue updates receive the same check. When it fails, inspect the failed shard in the same run. Cancelled and skipped dependencies fail the gate.

Pull requests that change shipped code must include an added release note in the core changelog at `CHANGELOG.md`. The lint job compares the synthetic merge to the base commit. Docs, tests and lockfile-only changes are exempt.

The Linux runner is Ubuntu 24.04 with Rust 1.100.1, Python 3.12.13, uv 0.10.8 and Node 24.24.0. The clients additionally use Go 1.26.12 and Temurin 25.0.5.1+2. PostgreSQL 16 test tools run as the unprivileged runner. Playwright 1.66.0 runs in a separate environment with hash-checked dependencies. Each executable test shard can run locally once its tools are installed.

```sh
uv sync --locked
npm ci --prefix sdk/typescript --ignore-scripts
bash scripts/ci/test.sh core
bash scripts/ci/test.sh clients
bash scripts/ci/test.sh native
bash scripts/ci/test.sh frameworks
PLAYWRIGHT_PYTHON=/path/to/playwright-venv/bin/python bash scripts/ci/test.sh browser
```

See the [local verification prerequisites](https://github.com/contextplay-ai/contextplay/blob/6a8aa809229f64531c3f832197d6ed4e62192f41/README.md) for PostgreSQL and browser setup. To update the browser and wheel build pins, edit the corresponding requirements inputs in [scripts/ci](https://github.com/contextplay-ai/contextplay/tree/6a8aa809229f64531c3f832197d6ed4e62192f41/scripts/ci) and regenerate each hashed file using the command in its header.

[Extended verification](https://github.com/contextplay-ai/contextplay/blob/6a8aa809229f64531c3f832197d6ed4e62192f41/.github/workflows/extended.yml) runs weekly and on demand. It adds the longer PostgreSQL recovery, governance, dispatch, worker, team and optional browser scenarios and the static Compose checks. The live container recovery drill is described in the [deployment guide](deployment.md).

## Downloadable release packages

[Release packages](https://github.com/contextplay-ai/contextplay/blob/main/.github/workflows/package.yml) runs on `v*` tags and on demand. These gates apply once the corresponding workflow update reaches core main. Older runs without both attestations are ineligible. The workflow requires a protected main or version tag and verifies that the commit is on main. Required CI, extended verification and two live disposable Compose recovery profiles must pass on that revision before packaging. Check the separate recovery report in the same run. The packaging job uploads an Actions artifact named by commit. It contains a Linux x86-64 archive of the Rust binaries, sample configuration and browser files, plus the ordinary Python and npm packages, worker requirements, both [native bindings](native-packages.md), Go source ZIP, JVM JAR and two compatibility records. Use the Actions run associated with the intended commit. The artifact is retained for 30 days and can be checked after extraction.

```sh
shasum -a 256 -c SHA256SUMS
```

The checksums detect corrupt or mismatched downloads. Signed offline distribution uses a separately authenticated manifest and public key. An isolated signing job downloads the immutable artifacts, rejects digest mismatches and creates [build provenance and SBOM attestations](https://github.com/actions/attest) for each file. The software inventory is a separate SPDX artifact. The signing job has no checkout or application code execution. Use only candidates with a successful signing job and verify every package against the reviewed source SHA and workflow. The verification and package jobs retain read-only repository access.

```sh
(
  set -eu
  : "${APPROVED_SHA:?Set the independently approved commit SHA}"
  test "${#APPROVED_SHA}" -eq 40
  case "$APPROVED_SHA" in *[!a-f0-9]*) exit 1 ;; esac
  test -s SHA256SUMS
  for file in ./*; do
    test -f "$file" && test ! -L "$file" || exit 1
    for predicate in https://slsa.dev/provenance/v1 https://spdx.dev/Document; do
      gh attestation verify "$file" --repo contextplay-ai/contextplay \
        --signer-workflow contextplay-ai/contextplay/.github/workflows/package.yml \
        --source-digest "$APPROVED_SHA" --predicate-type "$predicate" || exit 1
    done
  done
  shasum -a 256 -c SHA256SUMS
)
```

Run this in the extracted package directory with the approved commit supplied independently. Keep the SBOM outside that directory. For offline installations see the [Signed bundle procedure](restricted-host.md).

## Optional framework coverage

Each PR and the weekly workflow run [the framework suite](https://github.com/contextplay-ai/contextplay/blob/6a8aa809229f64531c3f832197d6ed4e62192f41/scripts/ci/frameworks.sh) in parallel. It installs the local wheel into two CPython 3.13.12 environments, checks dependency consistency and imports, and runs native SDK tests, 24 direct and observed comparisons, six replay chains and collector restart checks. CrewAI has a separate environment. To reproduce the job on Ubuntu x86-64, run `bash scripts/ci/frameworks.sh` after the repository setup above.

Use the generator commands at the top of `frameworks.txt` and `crew.txt` in [scripts/ci](https://github.com/contextplay-ai/contextplay/tree/6a8aa809229f64531c3f832197d6ed4e62192f41/scripts/ci) when updating package pins. Review the matching observation and replay profiles before changing a framework version. The [Dependabot configuration](https://github.com/contextplay-ai/contextplay/blob/6a8aa809229f64531c3f832197d6ed4e62192f41/.github/dependabot.yml) schedules weekly GitHub Actions, Cargo, uv and npm update proposals. Maintainers review updates through the same checks and [branch policy](https://github.com/contextplay-ai/contextplay/blob/6a8aa809229f64531c3f832197d6ed4e62192f41/ops/RUNBOOK.md).

## Test an extracted application

Packaging extracts the application into an empty directory. First it installs the ordinary wheel and npm tarball without any agent framework. The [installed SDK check](https://github.com/contextplay-ai/contextplay/blob/6a8aa809229f64531c3f832197d6ed4e62192f41/tests/arm-parity.py) compares canonical evidence for both scope orders, fresh and saved inputs, and comparison on or off. It also exercises shared recipes, skipped steps, timeouts and callbacks retained beyond a run. Then the job installs the locked worker dependencies, opens the research catalog and compares the title requests across both slide scopes before uploading any artifacts.

For a manual smoke test on the target platform, start in the directory of the downloaded Linux packages with Python 3.12 and uv installed. The first install needs a registry or local package cache. The commands create a new local project.

```sh
shasum -a 256 -c SHA256SUMS
mkdir smoke
tar -xzf contextplay-linux-x86_64.tar.gz -C smoke
cd smoke/contextplay
uv venv --python 3.12 .venv
uv pip sync --python .venv/bin/python --require-hashes ../../python-requirements.txt
uv pip install --python .venv/bin/python --no-deps ../../contextplay-*-py3-none-any.whl
uv pip check --python .venv/bin/python
bin/contextplay replay
bin/contextplay replay --mode workflow --compare
```

The first trace should contain only `title`. The second should include `outline`, `title` and `layout`. Start the studio with `bin/contextplay serve` from this same directory.

## Install from a checkout or wheel

The ordinary SDK works with Python 3.11+ for capture, rendering, release verification and synchronous experiments. A source install uses the current checkout. A wheel install works outside the project. Choose one.

```sh
uv venv --python 3.13 .venv-app
uv pip install --python .venv-app/bin/python .
# Or install the base wheel from the unpacked release
uv pip install --python .venv-app/bin/python /path/to/contextplay-0.1.0-py3-none-any.whl
```

To add an extra from the checkout, run `uv pip install --python .venv-app/bin/python '.[langgraph]'`. [The integration table](python-install.md) lists the extras. Observation profiles check exact installed versions, so a package can install successfully yet fall outside a profile's tested range. See the [standalone instructions](https://github.com/contextplay-ai/contextplay/blob/6a8aa809229f64531c3f832197d6ed4e62192f41/examples/standalone.md) for tested pins.

Run `scripts/test-packages.sh` after the checkout setup to test an installed, framework-free wheel and npm package. Run `bash scripts/ci/frameworks.sh` to test the adapters with their native dependencies.

## Upgrade a worker

If you previously installed only the base wheel and import `contextplay.worker` or `contextplay.runtime.graph`, add the worker extra. In a source checkout, `uv sync --locked` includes the development graph dependency. In a worker-only environment use `uv sync --locked --no-dev --extra worker`. For a packaged application, install the [release requirements](#test-an-extracted-application) together with its wheel. The private Compose build selects the same worker extra. A new worker build or lockfile requires a fresh review where [admission](worker-supply.md) is enabled.

## Check compatibility

`release-compatibility.json` identifies all nine payloads by role, target, runtime, supported wire formats and SHA-256. It also pins the build locks and shared fixture files. `client-compatibility.json` describes the Go and JVM client methods separately. Verify the package directory from the matching source on its build platform with `.venv/bin/python scripts/ci/compatibility.py /path/to/packages --check`. Keep this directory free of extracted files.

The package job uses an isolated, hash-locked maturin installation. The resulting stable ABI wheel and Node-API tarball are platform specific. Use the ordinary SDK when the optional native target is unavailable. Native packages on Linux require a compatible glibc environment. Local packaging generates unsigned files. Hosted attestations are separate from the package set. For offline authorization use the separate [signed host procedure](restricted-host.md). Native bindings are outside that host bundle.

# ContextPlay Docs

Learn to observe an existing workflow, compare a change in one call or a full
replay, and release approved context without changing application code. The
interactive guide uses offline fixtures and runs entirely in the browser.

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory site
```

Open [the interactive guide](http://127.0.0.1:8000/) or browse the
[handbook](README.md) on GitHub. The handbook includes the platform API,
SDK contracts, deployment and recovery guides.

## Verify locally

With Python 3.12+ installed, run the web tests from this repository's root.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install playwright==1.66.0
.venv/bin/python -m playwright install chromium webkit
.venv/bin/python tests/docs-site.py
```

## Source and updates

This repository owns the handbook and interactive walkthrough. Core pins this repository at `docs/` and assembles the public website from that pin.
Runtime behavior and versioned contracts live in
[ContextPlay core](https://github.com/contextplay-ai/contextplay/tree/6a8aa809229f64531c3f832197d6ed4e62192f41).
The [examples repository](https://github.com/contextplay-ai/contextplay-examples)
contains the runnable workflow examples. When publishing a handbook update,
check the affected instructions against the referenced core version, update its
commit in cross-repository links, and run the site checks. The site can be
served from the `site/` directory under a project subpath with no build step.

## License

[Apache License 2.0](LICENSE) · [Notices](NOTICE)

## Architecture diagrams

The handbook and framework guides use static SVGs. Select any diagram to open the full-size vector drawing. Each diagram has a text description, and its surrounding section explains the flow. The browser can display it offline with scripting disabled.

Edit the corresponding entry in `diagrams/sources.json`. From the recursive core checkout, run the following with the documented Playwright and Chromium installation.

```sh
npm install --prefix tmp/renderer --ignore-scripts --no-audit --no-fund mermaid@11.12.2
python3 scripts/compile_diagrams.py tmp/renderer/node_modules/mermaid/dist/mermaid.min.js
python3 tests/diagrams.py
```

The compiler verifies the renderer digest and disables network access. Commit the updated source and drawing in the same repository. Only compiled images are included on Pages.

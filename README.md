# ContextPlay Docs

Learn to observe an existing workflow, replay a selected model call or run the
whole workflow from approved inputs. The interactive guide uses offline
fixtures and runs entirely in the browser.

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory site
```

Open [the interactive guide](http://127.0.0.1:8000/) or browse the
[handbook](docs/README.md) on GitHub. The handbook includes the platform API,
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

This repository packages the handbook and interactive walkthrough from core.
Runtime behavior and versioned contracts live in
[ContextPlay core](https://github.com/contextplay-ai/contextplay/tree/6a8aa809229f64531c3f832197d6ed4e62192f41).
The [examples repository](https://github.com/contextplay-ai/contextplay-examples)
contains the runnable workflow examples. When publishing a handbook update,
sync the affected instructions to the referenced core version, update its
commit in cross-repository links, and run the site checks. The site can be
served from the `site/` directory under a project subpath with no build step.

## License

[Apache License 2.0](LICENSE) · [Notices](NOTICE)

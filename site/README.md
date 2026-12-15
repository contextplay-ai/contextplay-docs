# ContextPlay Docs

This directory is the complete static site. Serve the directory or open `index.html` locally. There is no build step.

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory site
```

Open [the local site](http://127.0.0.1:8000/). Assets use relative paths, so the same files also work under a project subpath. Search, copyable package commands and the two-scope walkthrough run entirely in the browser. The wordmark uses the same SVG as the Studio and the published handbook. The walkthrough highlights only the steps executed in the selected scope. With reduced motion enabled, the results update without motion. The walkthrough displays a fixed synthetic example and makes no model or service requests.

From the repository root, run `python3 tests/docs-site.py` with Playwright and its Chromium and WebKit browsers installed.

# ContextPlay Docs

This directory is the complete static site. Serve the directory or open `index.html` locally. There is no build step.

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory site
```

Open [the local site](http://127.0.0.1:8000/). Assets use relative paths, so the same files also work under a project subpath.

The page is lesson 1 of the Learn path. The reader edits the instruction of the `answer` step in a museum help desk app, runs it and reads the baseline answer beside the candidate answer. Then the reader switches between prompt scope and workflow scope and sees which steps ran. The lesson teaches three terms: edit, baseline and candidate, and scope. It runs entirely in the browser from a fixed synthetic example and makes no model or service requests. The page loads with the edit `Today: ` already run in prompt scope, so both answers are readable with JavaScript off. The lesson highlights only the steps executed in the selected scope. With reduced motion enabled, the results update without motion. On small screens the **Menu** button opens the sidebar. Escape closes it and returns focus to the button.

The lesson ends with one next step, the Learn section, and a row of links to the four shelves: Learn, Do, Look up and Internals. The sidebar lists the handbook pages that hold the sections this page used to carry. Links to the handbook and to Learn are written as absolute URLs. The core Pages build rewrites the handbook prefix to `./handbook/` and the brand link `<a href="#overview" class="brand"` to the site root, so keep both strings in that form.

The wordmark uses the same SVG as the Studio and the published handbook. The folded replay mark and Manrope, Fraunces Italic and IBM Plex Mono fonts are copied from the [ContextPlay brand kit](https://contextplay-ai.github.io/contextplay/brand.html). The font files and their OFL notices live in `site/fonts/` so the standalone docs and the published handbook use the same local assets.

From the repository root, run `python3 tests/docs-site.py` with Playwright and its Chromium and WebKit browsers installed. The test runs the lesson at desktop, tablet and phone widths, and once with JavaScript off. It also checks that the steps animate by default and stay still with reduced motion.

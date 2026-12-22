# Slides Studio workbench

**Internals** · for maintainers and operators · [All shelves](README.md)

Start the [current workbench from source](install.md#run-the-current-workbench-from-source) and open [Slides Studio](http://127.0.0.1:8417/slides.html). The default capture shows a synthetic slide titled `A practical introduction to keyboard shortcuts for beginners`. The edit targets the **Title** binding. A full workflow measures the layout against the configured character budget.

## Compare your first titles

1. In **Edit slide title**, read the recorded topic and audience. Choose **Try a shorter title**, then **Compare titles**. Review the plan and choose **Execute**.
2. **Title comparison** replaces **Recorded preview**. Each arm runs the title model once with the existing context. The shorter title is `Keyboard shortcuts for beginners`.
3. Choose **Test full workflow** to rerun the same edit from the brief. Each arm generates an outline and a title, then checks layout. With the default brief, the 32-character edit fits the 36-character layout budget. Choose **Save draft** to keep the change.

## Change inputs or inspect the run

- **Edit inputs** sets the topic and audience for an isolated title. Use **Edit workflow brief** to change the full workflow input. To start without a recorded example, set `seed_demo_invocation: false` before opening a fresh database. Either scope can run first with its direct inputs.
- **Workflow map** shows which steps ran. **Exact context** shows the inputs and messages used by the selected call. An isolated title can use direct test inputs or a recorded invocation. A workflow title can also use outline output.
- Change the system instruction or choose an offline preset. Use **Include audience** to change whether the recipe uses that input.
- In **Scenarios**, save a captured call to a development dataset or open a case to populate inputs. **Evaluations** runs the development grid or checks an exact candidate on the holdout. Evaluating the current draft first saves an immutable version.
- Use **Versions** to publish a candidate with passing holdout evidence. In team mode, an independent reviewer must approve the evidence before a publisher can promote it. Rollback advances the generation and references the previous audited revision. Captured calls and in-flight runs keep their original pins.

The connection dialog accepts a memory-only team bearer token. Local mode accepts an empty token. The browser uses the versioned service API and sends idempotency keys for POST requests, the replay plan digest with experiment submissions, and the expected generation with release transitions. Changing the draft or inputs marks earlier results stale. Changing the captured invocation or leaving the page while an experiment is running discards the late result from the current view.

The workbench displays progress during replay, recipe search and evaluation. Search and evaluation can take several seconds because each case executes a fresh local workflow.

With Python Playwright and Chromium installed, run `scripts/test-web.sh` after building the server and syncing Python dependencies. It uses disposable databases with and without the demo capture. For an existing disposable server, set `CONTEXTPLAY_WEB_URL` and run `python3 web/tests/browser.py` directly. The checks create drafts, versions and evaluation evidence, publish a candidate and roll it back. The empty-history checks also run both experiment scopes in each order and verify that the production release remains pinned.

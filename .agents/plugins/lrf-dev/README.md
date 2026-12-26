# Little River Planner testing kit (`lrf-dev`)

A workspace plugin that Antigravity loads from `.agents/plugins/lrf-dev/`. Antigravity tests the planner and does not build it (`.agents/rules/testing.md`).

- **`/lrf-zoom-out`**: walks a whole grower job, following `tests/REVIEW.md`.
- **Guards (`hooks.json`)**, in case a session writes anyway:
  - `scripts/pre-tool-guard.mjs` blocks a push that would write `main`, edits to files the build writes, and committing farm backups or photos outside `tests/farm/`. Its checks are `tests/agents_plugin_test.cjs`.
  - `scripts/stop-quick-check.mjs` runs the quick style and hook checks when the working copy has changed.

Check the plugin with `agy plugin validate ./.agents/plugins/lrf-dev`.

# Little River Planner Dev Kit (`lrf-dev`)

Workspace Antigravity plugin for `loftyendeavors/little-river-planner`. Antigravity automatically discovers and loads this plugin from `.agents/plugins/lrf-dev/`.

## What is bundled

- **Lifecycle hooks (`hooks.json`)**:
  - `PreToolUse` (`scripts/pre-tool-guard.mjs`): Blocks hand edits to generated/guarded files (`js/built.js`, `sw.js`, `CHANGELOG.md`, `tests/counts.json`, earlier `tests/builds/*.json`), blocks writing/committing private farm backups or photos outside `tests/farm/`, and blocks direct `git push` to `main`.
  - `Stop` (`scripts/stop-quick-check.mjs`): Runs `tools/scale.mjs check` when `css/app.css` has uncommitted changes and `tests/hooks_test.cjs` when scripts/HTML/tests/tools have uncommitted changes.
- **Skills (`skills/`)**:
  - `/lrf-spec-review`: Elephant-Goldfish style design & spec review using parallel fresh-context read-only subagents before coding starts.
  - `/lrf-build`: Build ceremony (`tests/setup.sh`, `tools/shared.cjs`, `tests/builds/<name>.json`, `tests/run.sh node`, `tests/verdict.py`, `tests/counts.py`).
  - `/lrf-t3-gate`: T3 verification checklist (`tests/plan_shape.cjs`, `js/merge.js`, `tests/faults.sh`, anonymized before/after table, exact head `@claude review`).
  - `/lrf-zoom-out`: Read-only end-to-end Zoom Out protocol from `tests/REVIEW.md`.
- **Subagent (`agents/lrf-reviewer.md`)**:
  - Fresh-context read-only reviewer enforcing `tests/REVIEW.md` and `AGENTS.md`.

## Local validation

```bash
agy plugin validate ./.agents/plugins/lrf-dev
```

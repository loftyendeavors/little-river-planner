# Little River Planner Dev Kit (`lrf-dev`)

Workspace Antigravity plugin for `loftyendeavors/little-river-planner`. Antigravity automatically discovers and loads this plugin from `.agents/plugins/lrf-dev/`.

## What is bundled

- **Lifecycle hooks (`hooks.json`)**:
  - `PreToolUse` (`scripts/pre-tool-guard.mjs`): Blocks hand edits to `js/built.js`, `sw.js` (written by the build, never committed) and `CHANGELOG.md`; blocks writing `tests/counts.json` or `tests/builds/*` (both gone); blocks writing or committing private farm backups or photos outside `tests/farm/`, and committing `js/built.js`, `sw.js` or (off main) `CHANGELOG.md`; and blocks a `git push` that would write `main` (a named `main`, `+main`, `HEAD` while on main, `--all`, or no branch named while on main). It reads the command as a shell would, so quoted text is not a command, and it counts what the same command's `git add` stages. Its checks are `tests/agents_plugin_test.cjs`.
  - `Stop` (`scripts/stop-quick-check.mjs`): Runs `tools/scale.mjs check` when `css/app.css` has uncommitted changes and `tests/hooks_test.cjs` when scripts/HTML/tests/tools have uncommitted changes. Both hook commands are relative (`./scripts/...`): Antigravity runs plugin hooks with the plugin root as their working directory, and `Stop` takes a flat list of handlers, as in `hooks.json`.
- **Skills (`skills/`)**:
  - `/lrf-spec-review`: Elephant-Goldfish style design & spec review using parallel fresh-context read-only subagents before coding starts.
  - `/lrf-build`: Build steps (`tests/setup.sh`, `tools/shared.cjs`, `tests/run.sh node`, `tests/verdict.py`), the PR title as the grower's line in "What changed", and the one-at-a-time line to `main`.
  - `/lrf-t3-gate`: T3 verification checklist (`tests/plan_shape.cjs`, `js/merge.js`, `tests/faults.sh`, anonymized before/after table, `@claude review` on the exact head, at most two readings).
  - `/lrf-zoom-out`: Read-only end-to-end Zoom Out protocol from `tests/REVIEW.md`.
  - `/lrf-design-round`: Step-by-step visual design-round procedure (files sent in chat, not artifacts, per `AGENTS.md` §3).
- **Subagent (`agents/lrf-reviewer.md`)**:
  - Fresh-context read-only reviewer enforcing `tests/REVIEW.md` and `AGENTS.md`.

## Local validation

```bash
agy plugin validate ./.agents/plugins/lrf-dev
```

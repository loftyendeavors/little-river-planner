---
name: lrf-build
description: >-
  Use this skill when building, updating generated site files, verifying fast checks,
  or preparing a Little River Farm Planner branch for a pull request.
---

# Little River Farm Planner Build & Verification

Follow `tests/README.md` ("Making a build") and `AGENTS.md` §1–§3.

## Steps

1. **Check lane and open PRs first** so you do not collide with active work:
   ```bash
   gh pr list -R loftyendeavors/little-river-planner --state open --limit 20 --json number,title,headRefName,files
   ```
   Work on a clean feature branch off up-to-date `origin/main` (never `main`).

2. **No per-build file and no line counts.** Do not add `tests/builds/*.json` or touch `tests/counts.json` (both are gone). **The pull request title is the grower's line in "What changed"**: one plain line on what is different on the page ("nothing looks different" for work with no screen), nothing of any grower's plan. Never hand-edit `CHANGELOG.md`, and never commit `js/built.js` or `sw.js`: they are written by the build and are `.gitignore`d.

3. **Run setup and write the site** (whenever served files changed; this writes `js/built.js` and `sw.js` locally, uncommitted):
   ```bash
   export LRF_WORK=/tmp/lrf-work
   sh tests/setup.sh
   node tools/shared.cjs . "$LRF_WORK/scratch/node_modules/@fontsource-variable"
   ```

4. **Run the fast checks and verdict**:
   ```bash
   sh tests/run.sh node | tee /tmp/lrf-node.log
   python3 -I tests/verdict.py /tmp/lrf-node.log node
   ```
   - Run ESLint when `eslint` is installed (or check CI lint rules in `tools/eslint.config.mjs`):
     ```bash
     npx eslint -c tools/eslint.config.mjs js worker
     ```
   - A part fails only when a check fails a line, stops, prints no result or runs nothing; there is no line count to keep.
   - Clean up temporary logs outside the repository (`/tmp/lrf-node.log`) when done.

5. **Privacy check before pushing**:
   - Inspect `git diff` to verify zero real farm backups, photos, passphrases, or real garden/variety names appear.
   - Open the PR as a draft while iterating and mark it ready only when the build is done; every push to a ready PR runs the checks again.
   - Take `main` in with plain `git fetch origin && git merge origin/main`. `main` does not require the branch to be up to date, only a green **All checks** on the PR head, and it takes pull requests one at a time.
   - The API reviewer is asked for by commenting `@claude review` after the last push. It reads once for T1/T2 and at most twice for T3 per model, then says "Round cap reached". Squash-merge when the tier's gates are met and **All checks** is green.

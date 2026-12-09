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

2. **Add a build record only when browser-served files change** (`js/`, `css/app.css`, `index.html`, `manifest.webmanifest`, `fonts/`, `icons/`):
   - Create ONE new file `tests/builds/<short-name>.json` (never edit earlier files in `tests/builds/`):
     ```json
     {
       "words": [],
       "code": ["example.js"],
       "added": [],
       "removed": [],
       "page": [],
       "screens": [],
       "changes": {
         "did": "One grower-readable line on what changed on the page",
         "steps": ["One to three steps to verify in the app"]
       }
     }
     ```
   - Omit `tests/builds/*.json` completely for docs-only, test-only, or `.agents/`-only changes.
   - Never hand-edit `js/built.js`, `sw.js`, `CHANGELOG.md`, or `tests/counts.json`.

3. **Run setup and generate site artifacts** (whenever served files changed):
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
   - If a check intentionally added or removed assertion lines, update `tests/counts.json` using `tests/counts.py` (never by hand):
     ```bash
     python3 -I tests/verdict.py /tmp/lrf-node.log node /tmp/ran/ran-node.json
     python3 -I tests/counts.py /tmp/ran write
     ```
   - Clean up temporary logs outside the repository (`/tmp/lrf-node.log`) when done.

5. **Privacy check before pushing**:
   - Inspect `git diff` to verify zero real farm backups, photos, passphrases, or real garden/variety names appear.
   - Open the PR as a draft while iterating, mark it ready when pushed, and wait for **All checks** + the tier's review gate before squash merging.

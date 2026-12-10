---
name: lrf-spec-review
description: >-
  Elephant-Goldfish style design and spec review for Little River Farm Planner.
  Drafts or frames a feature/T3 design note with full context, then spawns
  independent fresh-context read-only subagents to challenge assumptions,
  codebase fit, T3 risks, and DESIGN.md rules before coding starts.
---

# Little River Farm Planner Spec Review (Elephant–Goldfish)

Follow `AGENTS.md` §1 (T3 design notes), §6 (privacy), and §8 (clean context).

## Stage 1 — Elephant (Frame with full context)

1. Read the target GitHub issue, design note, or proposal and make sure it states:
   - **Goal in the grower's words**
   - **Tier** (`T1` / `T2` / `T3`) and exact files to touch
   - **Baseline vs. proposed behavior**
   - **One concrete example in farming units** (beds, feet, plants, trays, lb, dollars, days)
   - **Plan-shape, merge & sync impact** (`tests/plan_shape.cjs`, `js/merge.js` `WHOLE` / `TOGETHER`, `js/planshape.js`)
   - **Verification & deliberate-fault plan** (`tests/README.md`)
   - **Non-goals / out of scope**
2. If no written spec exists yet, draft a concise spec in chat (or a temporary file under your artifact `scratch/` directory) before proceeding. Never put real farm names, backup files, passphrases, or garden/variety names into specs or public comments.

## Stage 2 — Goldfish (Parallel fresh-context subagents)

Never simulate Goldfish reviews inside the parent context. Spawn **three independent read-only subagents in parallel** via `invoke_subagent` (`TypeName: "research"` or `lrf-reviewer`, `Model: "inherit"`). Pass **only** the written spec and referenced repository file paths — never parent conversation history or builder rationale:

1. **Cold Reader (Assumptions & Edge Cases)**
   - Reads the spec alone without touching unrelated code.
   - Flags ambiguous wording, unstated assumptions, missing boundaries (last spring / first fall frost, year-edge Dec–Jan sowings, recorded work vs. planned, empty/partial inputs, Undo reversibility, multi-device conflicts).
2. **Codebase & T3 Risk Auditor**
   - Checks the spec against the actual `js/`, `worker/`, `tests/plan_shape.cjs`, and `js/merge.js` files plus open PRs (`gh pr list --state open`).
   - Flags code/spec mismatches, unintended shifts to existing plan figures, swallowed save/send errors, missing `plan_shape.cjs` / `WHOLE` / `TOGETHER` rules, and lane collisions.
3. **Grower Workflow & `DESIGN.md` Reviewer**
   - Checks the spec against `DESIGN.md` (five rules, scale steps, "Words" glossary terms, Loose ends, Undo) and field usability at `390` px phone and `1280`–`3440` px desktop.
   - Verifies planned, estimated, measured, and recorded quantities stay distinct and handoffs between screens do not drop steps.

Wait for all three subagents to return (do not poll in a loop).

## Stage 3 — Synthesize & Pause for Owner Decision

1. Deduplicate and organize findings into three buckets:
   - **Blockers (fix in spec before coding)**
   - **Owner trade-offs** (each presented as one clear decision with a recommendation)
   - **Minor clarifications**
2. Stop and ask the owner to settle any trade-offs and approve the spec before writing implementation code.

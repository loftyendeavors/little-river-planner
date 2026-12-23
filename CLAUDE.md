@AGENTS.md

## For Claude sessions only

- Claude leads the concept, logic and flow, and visual design, and writes the specs; Antigravity builds most of the code (AGENTS.md §4). Take an issue when it carries `lane:claude` or the owner names it; never one labelled `blocked:owner`.
- **Which model for a chat** (AGENTS.md §1): Opus 5.6 for planning, design rounds, T3 and unknown faults; Sonnet 5.6 for T1, T2 and sweeps. A session on the wrong one for its task says so in its first reply. A helper agent is given its model and effort by its own task's tier, not the session's.
- The owner's decisions live in `docs/PRODUCT.md`, the single source of truth; a decision made in a chat or in the claude.ai project "TLRF Crop Planner" is written there before the session ends. `docs/ROADMAP.md` holds the order of work, `docs/IDEAS.md` what is not yet scheduled. His farm may be named here (AGENTS.md §7); secrets never.
- Name each chat by the work done in it (owner's word, Dec 18, 2026).
- A session that cannot edit `AGENTS.md`, `CLAUDE.md` or `.github/` hands the change to Antigravity as a T1 notes-only issue rather than looking for a way round.

# Roadmap

The one public page of what the planner is building next and in what order. It names no grower, farm, garden, variety or figure
(AGENTS.md §6). The queue itself is the issue labels; this page says why the order is what it is. **Rewritten Dec 14, 2026.**

## Where things stand

- `main` is green. The core jobs are built: map and layout, Timeline and successions, nursery (bench room, sowing tab, tray map,
  crew sheets), Tasks, seeds and the swap, forecast, sync with record-by-record joining, snapshots, invite links (trial), Features.
- The first sowing of the season is **January 18, 2027**. Everything this page puts first is about that day working.
- The two-computer test (#245) passed six of eight scenarios on Dec 11. Two need the owner's own hands: both computers offline at
  once, and a phone.

## Paused

| Area | Why | What it means |
|---|---|---|
| **Water and feed** (irrigation, fertility, soil probes, Hydrawise, Ecowitt) | Owner's word, Dec 14 | No new work. Issues carry `paused`. What is merged stays as it is; a fault there is fixed only if it crashes another screen or loses a record outside water and feed. |
| **Climate** (house targets, crop clock, disease risk, controllers) | Built separately as the climate module, folded in later | Issues carry `climate-module` and `paused`. `js/climate.js` is not extended in this repository until the fold-in. |

## The week of Dec 14 (label `week:dec14`), in order

Builders take the lowest step whose dependencies are met. One T3 at a time per file.

0. **Notes** (#432): AGENTS.md and CLAUDE.md as this page assumes them.
1. **Season safety, owner's hands** (#245): the two scenarios left, and the last check of #342. Not an agent's.
2. **The verification walk** (#339): the season's jobs on a running build, findings to #189. Run where the live site can be
   reached (Antigravity on the owner's computer).
3. **Correctness of planning figures and records** (T3, each alone, one at a time per file), from the Dec 13 deep dive; seed
   and sowing first because seed is being ordered and trays are sown next month:
   seeds #417 → engine #418 → trays and nursery #419 → Tasks #420 → saving #421 → backups and photos #422 → joining two
   devices #423 → forecast and successions #424 → workers #425 → Assumptions figures #435 (after #424 if it needs
   `forecast.js`).
4. **The checks' run time** (#427): a full run takes about an hour against a target of ten minutes. Every build pays it, so it
   runs beside step 3, not after it.
5. **Code health** (#428): lint warnings to none, the dead accounts workflow and old branches gone, review rules that know every
   T3 file. Then the `app.js` split (#267), once step 3 has left `app.js`.
6. **Contained fixes by area** (T2): map and Features-off #429; screens and pictures #430; keyboard #431; Assumptions place
   figures #436 (T2) and its look and wording #437 (T1).
7. **A new grower's first hour**: the walk (#343), then a first planting's date (#367, after #418). Before any tester is invited.

## After January 18

- The shell and map trials that need the owner's preview first (#253, #254, #255).
- QuickBooks: the read made safe (#426), items remade (#348) in January, sales read as harvest data (#347) when invoicing starts.
- Trials that do not gate: accessibility and WebKit (#265), a faster offline copy (#266).
- Assumptions as one page built around the crop, structure and look in one design note (no issue yet).
- The set-up film (#345), last.
- Water and feed, and the climate module's fold-in, when the owner lifts the pause.

## Rules of this page

- One page, current state only. History lives in the issues and pull requests.
- An item enters only as an issue with a tier and a context pack (AGENTS.md §1).
- Changed by the agent that plans a week, in the same pull request as nothing else.

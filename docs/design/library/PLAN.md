# Making the planner look and move like something made now

December 23, 2026. A proposal. **Step 1 is done:** his ratings are in `rating-board-1/ratings.md`. He asked next for a board of widgets and how information is shown (`board-2-brief.md`), so step 8 comes before step 3.

## What is wrong, measured

He is right, and the cause is mostly our own rules, not a shortage of inspiration.

| Finding | Evidence |
|---|---|
| **Page changes were designed to move and never have.** The styles went in with the December 11 look. Nothing in the planner's scripts starts them | `css/app.css`, "8. motion"; no call to `startViewTransition` anywhere in `js/` |
| **No check could notice.** The picture check turns all movement off before it looks | `STILL` in `tests/screens_check.py` |
| **Round 5 on the phone is still, too.** Pressing any of the five places in the bar starts no movement at all | Counted in the browser: 0 animations on each of 5 |
| **The rules forbid what makes an app feel smooth.** One easing, two fixed speeds, held by a check. A spring, or a sheet that follows a finger, fails it | `DESIGN.md`, Motion; `tools/scale.mjs` |
| **Everything weighs the same.** One card, one corner, one shadow, for every part of every page. On round 5's Today nothing is larger than 24, and only the title is | `DESIGN.md`, "Parts, made once" |
| **Some pages are slow to open** | Below |

Time from asking for a page to it showing, on the made-up farm, middle of three tries, in a cloud computer. "Slowed" is the same computer at a quarter of its speed, a rough stand-in for an older machine. His own laptop was not timed.

| Page | Full speed | Slowed |
|---|---|---|
| Forecast | 138 ms | 710 ms |
| Seeds | 162 ms | 691 ms |
| Crop data | 105 ms | 594 ms |
| Map | 99 ms | 541 ms |
| Timeline | 80 ms | 477 ms |
| Nursery | 61 ms | 336 ms |
| Tasks | 38 ms | 215 ms |
| Successions | 31 ms | 157 ms |
| Water (empty) | 16 ms | 44 ms |

## What stays

His settled choices are not reopened by this plan: the five places in the bar, urgent work in a card of its own, the walk in a card of its own, picks typed on the crop's row, the kept designs for the walk, Water and Feed, Climate and the crop card. They take new surfaces and movement. Their steps and rules don't change. Glass stays out unless his ratings say otherwise.

## The order of work

| Step | What | Who | Needs | Aim |
|---|---|---|---|---|
| 1 | **Ratings.** 56 designs, and his notes on round 5 | him | nothing | when it suits |
| 2 | **Speed first.** Forecast, Seeds, Crop data, Map and Timeline open in under 200 ms slowed. Animating a slow page only makes the wait prettier | Antigravity | nothing | Jan 8 |
| 3 | **Round 6 of the phone, in motion,** made from what he rated 4 and 5: Today, a job finished, a house opened, a set point sent | Claude | 1 | two days after 1 |
| 4 | **Change the rules,** once he keeps round 6 (below) | Claude writes, he approves | 3 | with 3 |
| 5 | **The parts, once:** one small file for springs and drags, then the sheet, the tick, the bar, the send key, the page change. A check that a page change really moves | Antigravity, Claude reads | 4 | a week |
| 6 | **The phone pages,** Today first | Antigravity | 5 | one page at a time |
| 7 | **The laptop:** the frame and Today drawn, then page by page. Tables stay dense | Claude draws, Antigravity builds | 5, his keep | after 6 |
| 8 | **A second board** for whatever scored in the middle, with one trial of Stitch and, if he tops it up, Juice | Claude | 1 | with 7 |

| 9 | **Unification** (his word, Dec 23, 2:26 pm): every kept design drawn side by side in the same parts, what clashes settled one question at a time, then built page by page | Claude draws, Antigravity builds | the home page, the phone's round 6, board 3, the crop card, Successions and Pests and diseases kept | after the last of them |

Nothing here goes ahead of the work due before the first sowing on January 18.

## The rules that would change

| Now | Proposed |
|---|---|
| One easing, 120 and 240 ms | A press answers within one frame. What a finger moves follows it, can be caught, and settles on a spring. Everything else is under 300 ms. None of it with reduced motion on |
| Every part is a white card | A card only for what can be picked up or opened. Lists lie on the page |
| No size over 32 | Each page has one lead, at least twice the size of what comes next |
| 11 and 13 on a phone | Nothing under 13 on a phone, and rows at 16 or 17. He reads it outdoors |
| Rounds judged from pictures | Rounds judged from a page that works |

## How we'll know

- He rates the same screen before and after. Today's version is the first design in every set on the board.
- Page to page under 200 ms, slowed.
- No job takes more presses than in round 5's table.

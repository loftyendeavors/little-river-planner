# For the build of the Map (December 25, 2026)

He said "Keep it" on December 25, 2:26 pm. The Map's issues point here; nothing in this folder is new design.

| File | What it is |
|---|---|
| `his-map.json` | Where his nineteen gardens stand on the kept Map (`LAY` and `NAMES` in `../src/data2.js`) and the sixteen short names it uses (`BRIEF` in `../src/look.js`), as plan records. **A trap:** the garden whose id is `g-front-field-south` is named Front Field North, and the other way round. Go by id. |
| `bed-year.cjs` | What the Map asks of the plan (what stands, what follows, open ground, this week, the fullest day), worked out with the planner's own engine. `node bed-year.cjs <repository>` prints the table below. |

## Open ground: the planner's own rule, not the drawing's
The drawing worked it out by itself (`../src/year.js`, `plan.cjs`): at least four of his crops still go in. The planner already has openings (`LRFSuccession.openings`) and what fits them (`LRFSuccession.fits`), and the bed's card, the Openings list and Successions stand on those. Two rules would disagree on his screen, so the Map takes the planner's: **a whole bed the planner calls open, where at least three of his crops still go in and are picked; in a field until the first fall frost.** Three, not four, because the two count crops a little differently: with three they agree.

On his plan of December 24 (`../src/core.json`), the planner's rule:

| Day | Planted | Open | This week | Then a crop | Then open | Neither |
|---|---|---|---|---|---|---|
| January 21 | 0 | 7 | 0 | 80 | 20 | 0 |
| April 20 | 29 | 20 | 2 | 73 | 7 | 20 |
| May 15 | 68 | 20 | 17 | 38 | 17 | 45 |
| July 8 | 80 | 19 | 13 | 23 | 22 | 55 |
| **July 23, the fullest day** | 84 | 14 | 13 | 16 | 20 | 64 |
| August 20 | 80 | 18 | 12 | 4 | 15 | 81 |
| September 15 | 71 | 23 | 6 | 1 | 9 | 90 |
| October 10 | 51 | 32 | 7 | 0 | 0 | 100 |
| November 22 | 19 | 1 | 0 | 0 | 0 | 100 |

100 beds: 96 in soil and four groups of raspberry pots. Beds open on each of the 365 days were compared with the drawing. Where the two differ:

- **January 1 to late March:** seven beds in Houses A and B are open (radishes, lettuce, kohlrabi and bush beans still fit before the tomatoes). The drawing shows them at rest.
- **Two lettuce beds open six days sooner** (Front Field South 9 on August 3, Front Field North 1 on August 10): the planner turns a lettuce bed over in one day, the drawing gave every bed a week.
- **Cuke Tunnel 1 from November 2:** the planner finds fewer than three crops. The drawing calls it open.
- **Crops that stand for years** (yarrow, blackberries, raspberries) go on standing after their last pick. The drawing let their beds go to rest: 2 beds in September, 9 in late November.

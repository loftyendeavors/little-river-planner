# Rating board 3: the working pages

December 23, 2026. Still drawings of Tasks, Nursery and Seeds, for him to rate 1 to 5. **Questions 1 to 5 are drawn (25 drawings); 6 to 10 are drawn from what he rates.** The link: https://claude.ai/artifact/4xM8q9kmbdsMU1FPPL8w3k (private to him). Ratings save in that artifact's database, collection `ratings`: `db_list`, slug `2005bb62-29bc-4f03-b2ab-169eca1b2bbf`. **Rated the same day: `ratings.md`.** Brief: project note `claude/board-3-brief-2026-12-23.md`.

## What he said first (2:12 to 2:20 pm)

| Asked | His words or choice |
|---|---|
| Which pages | All six (Tasks, Nursery, Seeds, Crop data, Forecast, Timeline), sowing pages first. "all six but we need to be consistent and not dumb anything down" |
| Where the sowing list is read | "likely for sowing a phone is used for the actual sowing or print outs" |
| What is still kept outside the planner | Seed on hand and what to order. Much is entered, but he will "have to manually enter everything at some point before the 18th to account for old, partial and already open seed lots" |
| How he will judge an open packet | By eye (full, half, nearly out), or counting or estimating the seeds |
| What gets in his way | "the calendar bar needs work on tasks" |
| Unprompted | "love the way partial trays and trays are displayed. like the variety photos everywhere" |

**What that changed.** The calendar bar became a question of its own. Counting seed moved into the first half, because it has a date. Tray pictures and variety photos are in every version. Nothing a page shows today may disappear.

## The questions

1 how full a working list is · 2 the calendar bar · 3 a table with many columns · 4 counting the seed you have · 5 entering one figure. Still to draw: the calendar bar again; finding, grouping and sorting; changing the plan and seeing what it does; a whole season on one page; empty, saved, undone, gone wrong; then whole pages of Nursery, Seeds and the seed count.

## Found on the way

- **The tray pictures are not shown on a phone** (`js/sowview.js`, `pictured`), which is where he sows.
- **His first sowing, January 18, is seven varieties, and all seven show no seed on hand:** four snapdragons and three stocks.
- 127 seed lots for 120 varieties. 124 are entered at the full size bought, 3 have no size, 65 have no year. Each lot keeps its packet's size, so "half" can be worked out.
- Seeds is not on the phone.

## What is real and what is made up

Read from his live plan on December 23, 2026, 2:12 to 2:40 pm, on the laptop, looking only (content key `r9clix-14qiixp-tejh` before and after). Real: every job, tray, seed figure, place and date; the weeks' counts; the lots. Made up: what is ticked, counted or typed in a drawing. Every "As it is now" is a picture of the running page.

## Where the ideas came from

Opened in his Chrome on December 23.

| Source | Taken | Used in |
|---|---|---|
| [Things](https://apps.apple.com/us/app/things-3/id904237743) | Short groups with a heading; the day's other matters in one quiet block | 1C |
| [Linear, display options](https://linear.app/docs/display-options) | One list, grouped and ordered by what the reader chooses, and which fields show | 1E, 3D |
| [Fantastical](https://apps.apple.com/us/app/fantastical-calendar/id718043190) | A mark in the week strip for each thing on a day | 2C |
| [Structured](https://apps.apple.com/us/app/structured-daily-planner-todo/id1499198946) | The week as a small strip above the day's list | 2B |
| [Mercury's demo, transactions](https://demo.mercury.com/transactions) | Picture and name lead, quiet columns after; the row opens beside the list | 3B, 3E |
| [Backbar](https://www.getbackbar.com/support/how-to-use-bottle-slider-inventory) | An open bottle is counted by its level, or on a keypad, then Next | 4B |
| [Partender](https://apps.apple.com/us/app/partender-bar-inventory/id726829071) | Press the level on the picture, go to the next | 4B, 4C |
| [TallyGrid](https://apps.shopify.com/tallygrid) | Type down a column without the mouse | 4E |
| [Strong](https://apps.apple.com/us/app/strong-workout-tracker-gym-log/id464254577) | The expected figure waits in the box; a tick accepts it | 5B |

Attio's page was opened and showed no table. Refero, 60fps and Mobbin were not needed for this half, and no account was made.

## Files

`kit.js` figures and parts; `w1.js` the five questions; `link.js` the board and its saving; `pictures/` variety photos from his plan and today's pages. `python3 build.py [folder]` puts it together, `python3 shot.py [width] [folder]` pictures each question and lists what spills or is under 13 px (nothing at 390 and 1280).

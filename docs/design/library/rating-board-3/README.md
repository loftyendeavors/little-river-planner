# Rating board 3: the working pages

December 23, 2026. Still drawings of Tasks, Nursery and Seeds, for him to rate 1 to 5. **Questions 1 to 5 are drawn and rated (25 drawings). Questions 6 to 10 are drawn and rated (30 drawings): `ratings.md`. Next: 6, 7, 8, Forecast and Timeline drawn again from his notes, then Nursery and Seeds as whole pages.** The first half's link: https://claude.ai/artifact/4xM8q9kmbdsMU1FPPL8w3k (private to him). Ratings save in that artifact's database, collection `ratings`: `db_list`, slug `2005bb62-29bc-4f03-b2ab-169eca1b2bbf`. **Rated the same day: `ratings.md`.** Brief: project note `claude/board-3-brief-2026-12-23.md`.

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

## The second half (December 23, 3:01 to 3:20 pm)

**The link:** https://claude.ai/artifact/L1SWadLuayaU5EZWBHYwsg (private to him). Ratings: `db_list`, slug `99ed5b0a-cabf-42c2-9ad1-d9237917d36b`, collection `ratings`, ids `6A` to `10H`. `python3 build.py [folder] 2`, `python3 shot.py [width] [folder]`; the drawings are `w2.js`.

6 the calendar bar again (A to E) · 7 finding, grouping and sorting, on Crop data (A to E) · 8 changing the plan (A to E) · 9 a whole season: Forecast A to D, Timeline E to G · 10 saved and undone A to D, not saved E and F, empty G and H.

**What is real.** Read from his live plan 3:03 to 3:09 pm, looking only (content key `r9clix-14qiixp-tejh` before and after). The delay in question 8 was worked out on a copy of his plan: the Donato radish in Front Field North 7 fits up to May 8; a week later moves 5 lb out of the week of May 3 and puts 8 lb more in the week of May 17. Weeks in question 9 are added up from rounded crop figures, and a month shares each week out over its days, so both can be a few dollars off the page. Made up: what is ticked or saved in question 10. 10A is the made-up farm, so that nothing was ticked in his.

**Found on the way.** On his plan a week's delay almost never changes a season's amount. It moves dates, and it often doesn't fit: of the ground crops due April 5 to May 25, Deltastar cucumber, Hakurei turnip, the four potatoes, Quirk cucumber, Dragon's Tongue bean and one fennel all have the next crop close behind. So a good answer names dates, the bed and the weeks, not the season's total. The change being built (#1239) saves a day that changes no amount on one press; the drawings have a key instead. Settle that with him if 8B to 8E win.

| Opened in his Chrome | Taken | Used in |
|---|---|---|
| [Tweek](https://apps.apple.com/us/app/tweek-minimal-weekly-planner/id1535438855) | A week of columns in which the work itself is written, no hours | 6B, 6E |
| [Airtable, grouping](https://support.airtable.com/docs/guide-to-grouped-records) | A group's heading carries its own count and total | 7B, 7C |
| [Google Flights, dates](https://blog.google/products-and-platforms/products/travel/new-ways-make-trip-planning-easier-and-cheaper/) | Each day carries its answer before it is pressed (read about, not used) | 8B, 8C |
| [GitHub, a year of work](https://github.com/torvalds) | A year as shades, one row, with no figures | 9C |
| [Monarch, cash flow](https://help.monarch.com/hc/en-us/articles/20504904768020-Cash-Flow) | Bars by period over a list of what makes them up | 9B |
| [Shopify, empty state](https://shopify.dev/docs/api/app-home/patterns/compositions/empty-state) | Why it is empty, then one first step (read in search, not pictured) | 10G |

Fewer than two products a question for 6, 8 and 10. Sunsama's page was gone.

## The seed count, as a whole page (`count/`)

`seed-count-phone.png` (eight steps) and `seed-count-laptop.png`, sent for his word. **Kept 3:30 pm: "the seed count looks good"**, to be built as #1261. `python3 pic.py phone.html out.png [scale]`.

**By voice,** his ask in the same message: "it should be able to be done vocally through scout". `seed-count-by-voice.png` (`voice.html`), eight steps on Scout's bar as kept in `../../scout-guide-2/`. Not kept yet; #1262. The first idea of it is `docs/field-voice.md` on #871.

What the drawing had to add to 4B, 4C and 4E, from his real lots:

- **121 seed lots, not 127:** six of the lots are berry plants. 63 of the 121 are of varieties in the 2027 plan.
- **38 varieties he sows have no lot at all,** the seven for January 18 among them. They are rows in the same list, so 159 rows. Without them the count would miss what he needs first.
- **14 lots are two to five packets.** Half of "5 packets of 100" means nothing, so unopened packets are asked first.
- **65 lots have no year:** asked in the same place, after the level.
- **12 lots know both their seeds and their weight,** so a scale can count them.
- The number under each picture is what that press saves, rounded down to a whole seed.
- 47 varieties are short of seed as entered now: 38 with none, 9 with too little.

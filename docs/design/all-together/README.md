# The whole planner, brought together

> **Night of December 23, 2026.** Everything drawn that night is merged here. Read `night-dec-23/STATE.md` (what he kept and turned down, what waits for his word, the questions with advice) and `night-dec-23/BRIEF.md` (the rules every drawing followed; its last sections outrank the first). The proposal he is asked to judge is **the mix**: `../fresh/round-1/planner-press-it.html`. Nothing of it is kept until he says so.

**Start here** (December 23, 2026, 10:45 pm). Branch `design/all-together` holds every drawing of the day: this folder's `pictures/`, the shared parts (`kit/`), the rules every drawing follows (`BRIEF.md`), and each part's own folder with its sources and README under `docs/design/`. Not for merging as it is. The state of every part is `docs/design/README.md`; his decisions are in `docs/PRODUCT.md`.

**His aim** (9:42 pm): every bit of the app touched, rethought and unified, shown to him at once, then a walk-through together, then improve. He loves seeing boards as they are made. **The test for every page** (10:11 pm): "clear useful data that generates actionable insight is our goal, no wordy explanations either".

## Order of work
Every accepted part also gets a round of polish (his word, 10:01 pm).

| | Job | Where | What he said |
|---|---|---|---|
| 1 | **The Map's look.** Keep the movement and mechanics, smoother still. Redraw everything you see in the look of the garden set-up film: its clean pale beds, its quiet white panel, its type. No candy dots for plants. **Not the film's grass:** show a few grounds | mechanics `docs/design/motion/round-2/src/field.js`; look `docs/design/farm-drawing/round-1/film/` | 10:41 pm: "its very smooth, can be smoother ... the mechanics are good ... its very ugly! ... what I love is whats shown in the map set-up video"; "i dont like that grass" |
| 2 | **Successions, round 11.** Way 1's picture, no words over the weeks, few keys. Two ways in: pick the crop by photo and the kind of succession by picture; or press the open gaps on the map. Room before and after each sowing | `docs/design/successions/round-11/README.md` (brief and `crops.json` ready, nothing drawn) | "attractive but the interface and buttons and everything is quite confusing"; "I often pick and make successions spatially using visible gaps in map" |
| 3 | **Field sheet, round 4.** Page one is the drawing and one line a bed. A bed with several varieties, and the towers, get their own page | `docs/design/print-outs/round-3/` | "chart at bottom still needs lots of clean up"; "putting too much on one page maybe?" |
| 4 | **The walk, round 14.** One wheel of stems at true size, one number, one key. A new lean-and-lower illustration; the walk asks if it was done, never nudges, and learns his rhythm. The page for finding a bed becomes the Map | `docs/design/proposals/walk-slide/round-14/README.md` | "the walk is nice"; stem size "looks like unfinish work, simplify" |
| 5 | **His word waits on:** widgets for Today; the tour and its 214 lines (then recorded in "Mary"); putting off a job in two presses; drawing the farm | `pictures/widgets-*`, `tour-*`, `putoff-r3`, `setup-*` | |
| 6 | **The corners not drawn yet** (below) | | |
| 7 | **Unify** (clashes below), then **one planner to press through**, laptop and phone, with the movement, on his plan's figures. Then the walk-through with him, "keep it", build issues, and `DESIGN.md` as the rule | | |

## Kept
Calendar bar, Forecast with suggestions, Crop data, seed count by voice, the new bed card, Scout's values in fields with the round ×, saving and sign-in and settings, Today with Home joined, Seed whole, Nursery whole, six pages in the bar, Timeline bars, houses with water and fields, pests and diseases, where Scout and Autopilot stand, orders and chefs, the farm walk, phone round 6, print-outs other than the field sheet.

## Open with him
- The fourth word in the bar: "Houses & fields" is Claude's pick (he refused "Care"; "Growing" is the fallback).
- Beans in his real plan (read December 21): none August 2 to 29, then about 21 lb a week September 5 to 27. Pool Garden 5 sown June 7, Pool Garden 4 June 28, Pool Garden 6 July 19 (all July 12 now) gives 6 to 8 lb every week. Nothing changed.
- Widgets: beside the day's list with "Whole farm" one press away? The set changes with the season until he arranges his own? (yes to both)
- Putting off a job: when the next crop is close behind, may "Tomorrow" move it a day too after his yes? (yes)
- Farm drawing: a Save key for ground changes, frosts from the nearest station, a square garden placed from the phone (yes to each).
- The walk: which way each row leans; cucumbers leaned or coiled.
- Chefs: delivery days and order cut-off. Print-outs: which stakes to buy.
- The walk and the phone pages tried on his own phone.

## Not drawn yet
- Assisted set-up with Scout, the whole walk through it
- Forecast: recorded harvest, buyer demand, "A list to send", how a figure was made
- Crop data: "All figures", every crop's defaults, sources
- Orders: Inventory and harvest sheet pages, cancelling a sent order, each kitchen's invoices (#1052)
- Seed order sheet on paper; Nursery with late work; seed by camera, count and add (`docs/field-voice.md`)
- Houses & fields: Autopilot's mode and log, vent steps, season totals, VPD; Tanks, Clocks and Feed
- Pests: every state its README lists as not drawn
- Saving: Photos and "Take a copy" opened, a wrong code, an uninvited email
- Map: More, Year, Whole season, In use, dragging a crop, scale bar, the color groups
- What's new, "?", print window, empty and first-day pages, errors and offline, page not allowed
- The 3440-wide desktop and the 1280 laptop

## Clashes to settle
| Clash | Claude's lean |
|---|---|
| Bar: old groups on the earlier boards | Today, Plan, Nursery, Houses & fields, Harvest, Crops |
| Phone's bar against the laptop's | Same words; the phone keeps "Houses" |
| Orders inside Harvest | Its three tabs in Harvest's own row; opens on Orders on a delivery day |
| Crops: Seeds joined to Crop data | Two views, Figures and Seed, one drawer |
| The row of houses under the bar, though "never a second row" | Keep it: each house shows its reading |
| Green for "chosen" and for "yes" on one page | Settle once |
| Scout's silence key: "Silence", "Quiet", or a press on the head | One key, one word, everywhere |
| Short messages dark in some places, white in others | One |
| Black keys left in Forecast; dashes left in Forecast | Green; pale and solid |
| Date strip on the phone: 3 to 4 px between dates | His thumb decides |
| Close and refuse × | The one from Scout's fields |
| Movement lengths | `docs/design/motion/round-2/README.md` |

## Rules
All in `BRIEF.md`: thick fingers (48 px, main keys 56) · features lift out with no hole · settings saved with a key that says what it saves, plan work saves itself with Undo · a suggestion is as easy to refuse as to take · Scout silenced in one press · smooth movement · no wordy explanations.

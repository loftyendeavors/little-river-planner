# From the owner's screen review, round 1 (Dec 28, 2026)

The points of the review that change how a page looks, drawn before they are built. Nothing here is built. Only "keep it", or Approve in the review book, approves a drawing.

The `.css` and `.js` files are laid over the running planner on the made-up farm, so everything round a drawing is the planner's own page. They show the look; they are not the code to build. `shots-*.cjs` take the stills with `lib.cjs`.

| Drawing | Still | Laid over | State |
|---|---|---|---|
| Forecast: one smooth bar for each crop | `forecast.webp`, `forecast-phone.webp` | `d31.css`, `d31.js` | **Approved** Dec 28, 11:44 am |
| Today and Nursery: the days along the top | `today-days.webp` | `d20.css`, `d20.js` | Second drawing; the first was a "good idea, still needs visual polish" |
| Map: what each bed says, and In use | `map-bed-says.webp`, `map-in-use.webp` | `d13.css`, `d13.js`, `in-use-fill.diff` | **Approved** Dec 28, 11:48 am: "a little more polish on this concept and run with it"; the still is the polished one |
| Map: the foot of This week | `map-week-foot.webp` | `d15.css`, `d15.js` | Waits for a word |

## What each says

**Forecast.** A crop's weeks are one bar. Its color runs from the middle of one week to the middle of the next, from pale to the crop's own fullest week. A figure stands once, in the middle of the weeks it holds for. A pointed week shows its own figure, the crop and the week. The "A week, $" row is not there. On a phone the year's strip is one bar too. Weeks without a crop stay empty, so two plantings with a gap are two bars.

**The days.** A key a day, 84 high: the date at 30, the day's name in full, up to three of that day's crops, and its jobs in one line. Late work is one round badge. A day without jobs is paler, says so, and can still be pressed. The chosen day is the one green key. The phone's strip stays.

**What each bed says.** Each choice shows the same three beds of the grower's own, drawn by `LRFMapDraw.garden` as that view draws them. In use fills a bed to its share of the season instead of shading it, because the shades are the ones Projected revenue uses. The view the grower is in is the one green row, a pointed one lifts on white, and the last two rows also say the farm's own figure. For In use, crates are filled the same way and towers keep their shade.

**The foot of This week.** Arrows on either side of the dates. Three figures, each in the color its beds have: starting to pick, in their last week, to plant. Close stands alone.

## Not checked

Pictures only. Not tried with the owner's longer list of crops, on a real phone, or with the keyboard. The menu of what each bed says is not drawn for a phone.

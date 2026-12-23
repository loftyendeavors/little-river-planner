# Board 3, the redraw round

December 23, 2026, 4 pm. Drawn from his ratings and words in `../ratings.md`. Sent to him as picture files. **Waiting for his word on each.**

| Picture | Versions | Recommended |
|---|---|---|
| `cal.webp`: the calendar bar, round 4, laptop and phone | A the date is a tab that runs into its work; B dates as keys, the work in blocks; C the whole week under its dates | A |
| `crops.webp`: the crop list, closed, opening, open | A the drawer opens in the row; B today's sheet slides out beside the list | B |
| `delay.webp`: putting off a job, laptop, phone, and a day that doesn't fit | one | |
| `forecast.webp`: Forecast, one laptop screen each, then A's whole table | A every figure, the weeks' bars over their columns; B a figure said once for as long as it holds | A |
| `timeline.webp`: Timeline, one laptop screen each | A quieter; B quieter, and each garden says where its room is | B |

**What each has to keep.** The calendar bar: Today, the arrows, the month behind the title, the week as well as the day, how much of a day is done (today's ring; a tick when all of it is). Crop data: all the sheet's figures. Forecast: the five buttons, every switch, the week in hand, all 47 crops by 38 weeks. Timeline: photo, crop and variety, nursery line, growing, picking, turnover, open days, frost, Play season, Season, the library.

**Asks for a change to a rule.** #1239 saves a day that changes no amount on one press. `delay` shows the bed and the weeks first and saves with the green key, so one press more. Its other rules stand.

**What is real.** Read from his live plan on December 23, 3:52 to 3:56 pm, on the laptop, looking only (content key `r9clix-14qiixp-tejh` before and after): `data.js`. Weekly amounts are rounded, so a column added up can be some dollars off; the revenue figures over the weeks are the page's own. The curve behind Timeline's months is traced from the page. The delay's figures are board 3's (question 8), worked out on a copy of his plan. Made up: what is ticked on the calendar bar.

**Counted.** On a laptop screen 800 high: Forecast 15 crops (13 now), Timeline 21 beds (15 now). The pictures of today's pages were taken with a notice across the top, which hides about one row. The calendar bar with its work: A 186 px on the laptop and 294 on the phone, B 230 and 315, C 186 and 421.

**To make one:** `python3 pic.py cal [scale]` puts `cal.js`, `cal.css`, `base.css`, `kit.js` and `data.js` together and writes `cal.png` (not kept here; the `.webp` is the same picture). It lists what spills or is under 13 px; the Forecast table and the Timeline may go under, as DESIGN.md allows. `ph/` is a photo of each variety, `now/` today's pages.

# Crops: what a crop gives each week, round 1 (Dec 28, 2026)

The row of round-topped bars under a crop's year is to go: it reads as a picket fence. Three ways are drawn over the planner's own page on the made-up farm, June 25, 2027. **A tile a month was approved** in the review book on December 28, 7:51 pm, and is built.

| Way | Still | What it says |
|---|---|---|
| **A tile a month** (kept) | `1-months.webp`, `2-page.webp` | What one week gives that month, on average, in line with the month names. A month that gives in only some of its weeks says how many. Pointing at a month says each of its weeks. The ring is this month |
| One bar | `3-bar.webp` | The bar kept for Forecast (`screen-review/round-1`, point 31): the color runs from week to week, a figure stands where it holds for three weeks or more, and at each stretch's fullest. Weeks without a crop stay empty |
| The next eight weeks | `4-next-weeks.webp` | This week and seven more in large figures, over a thin line of the season. Outside the season, the first eight weeks that give |

`5-phones.webp` has the three on a phone. Weeks and amounts are read off the row the planner draws today, in whole numbers, so an average can differ by one from the build's. Not tried: a microgreen, a crop that is picked into the next year, a real phone.

`draw.js` and `draw.css` lay a way over the row; `shots.cjs` takes the stills with `lib.cjs`, and `sheet.py` puts them together. They show the look and are not the code to build, which is `weekly` in `js/cropview.js`.

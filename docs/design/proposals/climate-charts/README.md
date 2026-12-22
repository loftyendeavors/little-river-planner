# Climate: charts, round 3 (December 22, 2026)

Not to be built until the owner says keep it. His word on round 2 (`round-2/`), 5:48 pm: "looking much better, prepare for another polish run. the 8 damp nights in a row metric is improving but looks bad mostly because its the wrong measure of the problem". For round 3, 5:51 pm: "I want an indicaiton of humidity and disease risk in a more logically presented metric. but more widgets as well".

`drawing.html` is direction B (the chart in the ground under the houses), three moments, the page of all houses and of House A and B. Icons, hourly weather boxes and Season are untouched.

## The measure
**Damp hours a day, averaged over the last 14 days** (85% or more at 50 to 90 °F, over the 336 hours up to now). Leaf mold risk is a word on it: **High** from 10, **Medium** from 7, **Low** under that. Shown only for a house with tomatoes; House B (peppers and cucumbers in the 2027 plan) gets the hours and no risk word.
- House A, evenings of 2026: 10 or more from July 29 to August 15 and August 21 to October 7; highest 14.4 on September 25. Leaf mold seen about the last week of August. (`damp-measure.py` counts noon to noon, so its dates differ by a day.)
- On the drawn night, August 21: 10.2, not the 13 round 2's note gave as an example. 9.1 of the 10.2 hours fall between 9 pm and 9 am.
- The week ahead: "damp nights" repeats the last seven days (10.7 in a week); "dry nights" takes out 9 pm to 9 am (6.4). It is arithmetic, not a forecast.
- **Weak points.** 10 is fitted to one outbreak. 7 is this drawing's own. A humidity sensor 4 points high moves the first crossing to May. House B passed 10 in May and June with no leaf mold reported; its 2026 crop is not in the record.

Three ways to show it: **1 Trend** (recommended: level, limit, direction and what dry nights do), **2 Days** (a column a day), **3 Hours** (how many of the 14 nights each hour was damp: shows when to act, not how bad). 3 stands as its own widget beside 1 or 2. The nights from dusk to 9 am are behind "Each night".

## The widgets
One form: a title, a figure, one line, one chart, one limit; lines or columns only. Three in a row under the picture, by the day.

| Widget | From | Limit |
|---|---|---|
| Leaf mold risk; damp hours a day | the record | 10 h, above |
| When the house is damp | the record | |
| Dew point gap | air temperature and humidity | 3.6 °F, the clear-night leaf cooling in `js/diseaseweather.js` |
| What venting can do | outside dew point brought to the house's temperature: the best case, without the crop's own moisture | 85% |
| Vapor pressure deficit | the readings | 1.5 kPa: MSU calls more than that high; a 2023 review (Vegetable Research) puts stress there |
| Warmer than outside | the readings | open doors cannot cool below outside |
| Hours over 85 °F a day | the record | |
| House A beside House B; backup heat | as round 2 | |

In winter no risk word is shown: no tomatoes stand until March 29, and nights under 50 °F do not count.

## Polish
House A's line widens under House B's where they meet (no number moves). The remark stands on its point. Every day letter is there. The houses' words are on their labels in the picture, and the strip below no longer repeats them. The headline says what to do, the card says why. The phone's chart is taller and its season is one line. "You'd be told here" is gone.

Still under the fold at 1707 × 860: the widgets' charts (their figures are above it), the strip and Autopilot.

**Stand-ins:** in the July and August moments the forecast is what the house did next, outside by the hour is drawn between the day's low and high (so venting, and warmer than outside, are approximate), and the glass house's hours are made up. Weekdays are 2027's. **Checked:** 195 screens at five widths, 360 to 2560, clean. Not on a real phone.

`damp-data.py` writes the figures into `data.json`; `build.py` (set `LRF`), `check.py`, `shot.py` as before.

## After round 3 (December 22, 2026, 6:04 pm)
His word: "you are making some progress but need inspiration. go look around in the world for beautiful examples please". `inspiration/ideas.html` (made by `inspiration/build.py`) draws three found ideas with House A's 2026 readings: the season as one picture (Weather Spark), tonight as a tide (Tide Guide), risk first and the nights ahead (avalanche forecasts, Oura). No picture from any of them is copied here. Corrected at the same time: House A turned damp about midnight on August 21 and House B about 2 am, not 11 pm; the log keeps standard time.

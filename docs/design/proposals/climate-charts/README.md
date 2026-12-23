# Climate page: charts, round 6 (figures done, drawing not started)

December 22, 2026. Design only: no app code, nothing sent to a controller. Round 5, the last drawing he saw, is whole in `round-5/`.

**Where it stands.** `round6.cjs` works out every figure and writes `data.json`'s `r6`. `r6.js` and `r6.css` are still round 5's code, copied to start from. `build.py`, `check.py`, `shot.py` and `shell.html` still name round 5's files. No round 6 page exists, and nothing has been checked in a browser.

## What he asked
"Leaf mold risk" becomes "Disease risk": the diseases of the crops standing in that house, worst first, switchable. House A with tomatoes, House B with peppers and cucumbers, on the computer and the phone. One model a disease, with one plain line on how far to trust it. No rule yet is never Low. Powdery mildew is a weekly look. Gray mold is said once, not on the dew tile too. Keep from round 5: the house and one short list, three large graphs, steps that move the numbers and graphs, tiles that open to something new, backup heater gas as an estimate. No 3D, no statistical charts, never one bed.

## His own list, added at 8:32 pm, changes the tile
Biggest on tomatoes: powdery mildew, botrytis, leaf mold, bacterial speck and spot, with some Septoria. On cucumbers: downy and powdery mildew. So:
- **Powdery mildew can't be the small last chip.** It has no level, but he named it first. Show it beside the worst weather disease, with the day of the next look.
- **House A needs five names, not three:** leaf mold, gray mold, powdery mildew, Septoria, speck and spot ("No rule yet").
- **No step may claim to lower powdery mildew.** Drying the house helps leaf mold and gray mold; four sources disagree on what powdery mildew likes. When a step is ticked its chip stays put and says so.
- **Gray mold:** he gets it. Don't write "none reported".
- **Septoria** has points from wet nights (`speed_and_spots_2026.cjs` on `docs/pests-and-diseases-data`): 15 by June 23, 50 by August 2 in House A. Nights only.

## Figures, on the real Hyannis hours
| | House A, Aug 21, 9:10 pm | House B, May 24, 9:10 pm |
|---|---|---|
| Now | 68 °F, 95% | 62 °F, 96% |
| Damp | 22 of the last 24 hours, since midnight, until 11 am | 22 of the last 24 hours, since 2 pm, until 1 pm |
| Outside | Light rain, wind NE 8 mph, dew point 65 to 67 | 55 °F, rain and mist all night, gusts to 29 mph |
| Wet-leaf hours, as it is | 12 | 12 |
| With the vents or louvers | 10 | 4.5 |
| With heat | 1.5 (to 72 °F) | 4 (to 65 °F) |
| With both | 1.5 | 2 |
| Humidity at 4 am, the same four | 97, 94.9, 84.6, 81.4% | 98, 91, 89, 75% |
| Gas, vents shut, then open | $2 to 2.20, $2.40 to 4.70 | about $1.50 to 1.60, $2.30 to 6.90 |

Leaf mold in House A, two-week average: 10.21 now. One dry night 9.58, back over 10 on day 5. Seven dry nights 6.43.

**Two things round 5 said are wrong on the real air.**
- August 21: venting barely helps, because the air outside was nearly as wet. Heat does the work.
- The hot day, July 3: 101.8 °F inside, 91 outside at 2 pm, so 11° over, not 9. Opening the doors early gains one hour under 85 °F, not three; the gain is at 1 to 2 pm (9 to 11°).

Assumed, and to be said on the page: vents without heat cool the house half way to outside.

## The drawing, as planned
- Four moments in the top bar: Tonight, Hot July day, House A damp August night, House B damp May night (`S.day='may'`, from the `damp-*` pages, scene from `damp-d-b`). The House A and House B tabs switch between the two damp nights.
- Computed labels in place of round 5's typed ones. Humidity axis from about 60 for House B, 70 for House A.
- The weather strip from `r6.strip`, with the app's own icons. Label: "Hyannis airport, hourly".
- Dew tile: blue bars only, no gray mold words, no 5-hour line. Opens to the last 14 nights, hour by hour (`grid`).
- Disease risk tile, wider than the dew tile: the names with their words, one sentence, one graph, one trust line, a link "Why, and where to look".
- House A: Leaf mold High, Gray mold High (High from 8 wet hours, Medium from 5), Powdery mildew Weekly look, Septoria by its points, Speck and spot No rule yet. House B: Downy mildew "Weather suits it, none reported near" (first Massachusetts case September 16, 2026), Gray mold No rule yet on both crops, Powdery mildew Weekly look.
- Graphs: leaf mold, the two-week average on its bands; gray mold, 13 nights and tonight against 5 and 8 hours; downy mildew, a season line with the cucumbers (April 1 to July 6), the nights that suited it and its usual arrival from mid August; no rule, where to look and what would settle it; powdery mildew, the week with Monday's look.
- Opened: the five answers for that disease and a graph not on the tile. "I found it" and "Photo for Scout" are drawn, not built (#1092).
- Phone: one worst-disease line in place of the two pills.
- House A keeps three steps. House B has two: crack the louvers (the roof vent stays shut in the rain), and heat to 65 °F until 9 am.
- Check hour by hour that 72 °F is the first setting that stays clear all night (`dpOut`). House B's slider about 62 to 72, starting at 65.
- Equipment positions stay marked "Stand-in".

## Which leaf mold measure, and why
The two-week average. A round of the disease takes 10 to 12 days, one dry night doesn't wipe it out, and the steps move it. His five-night line stays the only alert: the replay didn't beat it in a way to trust (July peaked at 9.93 against 10).

`docs/data/pests-and-diseases/replay/replay_2026.csv` is a copy so `round6.cjs` can run here. Drop it once #1146 is on `main`.

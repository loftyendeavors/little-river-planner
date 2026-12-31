# Last watering, round 1

The first drawing (`docs/design/proposals/897/`) was kept as an idea and its look was not: it was to be polished to match the Cold ground chart. This is that polish, drawn with the planner's own chart and card (`js/landchart.js`, `css/page-waterweek.css`). The readings are samples.

| Roughest before | Now |
|---|---|
| A small flat area chart in a white card | The planner's hills: what the meter read in front, the forecast pale behind it, the dry line across |
| The answer in a pale box under three rows of figures | The answer in large letters at the top, three figures at the foot |
| White value boxes that touched each other and the edge | One dark pill on the reading after the run, figures under their hours |

Left out: yesterday's reading at 7 pm, and "What did we learn?" as a part of its own. Where the figures come from stands behind Why.

`node build.cjs` writes `index.html`, which opens by itself.

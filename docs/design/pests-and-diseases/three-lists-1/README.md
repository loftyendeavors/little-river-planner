# The Pests page as three lists, round 1

Issue #1307. Three rough forms of one page with the same content: **Do Today**, **Look On Your Walk**, **Leave Alone**. Drawn over the running planner with its own parts, on the owner's plan, for Monday, May 3, 2027. Nothing here is saved, and none of it is part of the planner.

| Form | What it is | Gain | Cost |
|---|---|---|---|
| 1 | Three plain lists | Shortest page, one laptop screen | The signs are too small to learn from |
| 2 | The spring's heat as a hill, over the lists | Shows the weeks ahead | Pushes today's jobs down; says nothing about house pests |
| 3 | Large photos of the signs (recommended) | The sign itself is seen before the walk | Longer on a phone |

## Made up or not checked

- The spring of 2026 at Hyannis airport stands in for the spring of 2027. The insect dates are what `js/insectheat.js` makes of it. They say when to look, not that a pest is there.
- The sachet order is an example: no release is on record yet.
- Allium leafminer is not known to be on Cape Cod. Its date is only a reason to look.
- Cucumber beetle has no published heat sum, so "late May" is the usual season, not a forecast.
- Field insects have no photo of their damage yet. Their rows and tiles show the crop.
- Which house and field checks a day gets is chosen by hand here. The build needs a rule for it.

## To run it

`NODE_PATH=$(npm root -g) node shots.cjs <copy of the app> <folder for the stills>`, with `SCALE=2` for stills that are shown. The copy needs a plan and its crop photos in `data/`. The stills are not kept here, because they hold the farm's own crop photos.

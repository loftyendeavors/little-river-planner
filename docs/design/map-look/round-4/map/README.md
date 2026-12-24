# The Map, whole: laptop and phone, to press

December 24, 2026. His words: "I need you to finish this project" and "put an incredible effort to make me a beautiful polished and streamlined map page" (12:45 pm). **Sent to him, waiting for "keep it". Nothing is built into the planner.**

| File | What it is |
|---|---|
| `The Map - press it.html` | The page to press, laptop and phone. One file, nothing fetched, nothing saved |
| `the-map-board.webp` | Ten screens on one board |
| the film (51 s) | Sent to him, not kept here. `python3 app/film.py` makes it again |
| `src/`, `app/` | The drawing and the page. From round 3; the camera, movement and planting are the ones he liked, the look and layout are new |

## What it is made of
- **The bed he kept** (12:02 pm), everywhere, from the whole farm down to one bed. **The deep green he likes** (12:28 and 12:39 pm), with the trees of `../step-2-round-3`.
- **Whole farm:** the gardens stand closer together, so they are about half again as large as in round 3 (1.65 against 1.1 pixels to a ground unit at 1707 wide). Order and side of the road are kept; the lawn between is shortened. `PLACE` in `src/data2.js`, by hand.
- **One strip of controls** along the bottom of the land: the day, the season as a line (how many beds are planted), Open ground, Plant a crop. What is being done takes the strip's place, with its keys at the right.
- **One way back:** "Whole farm", always at the top left.
- **A garden open:** crop above, next date, variety and what follows below; level beds have their words left and right; a house with several varieties in a bed names each where it stands. The other gardens go, the land stays.
- **Planting and moving:** beds that can take the crop get a green edge, all others step back. What is chosen says so under the bed.

## Real, and not
- **Real:** beds, crops, varieties, dates, photos, openings, what comes next, projected revenue (his plan as read December 22 and 23); rows and spacing by the planner's own rules (plan as read December 21, `src/rows.cjs`).
- **No rows drawn** where the record has none: raspberries, two blackberries, dahlias, one lettuce without a variety.
- **Not true to the ground:** distances between gardens; house, garage, pool, road and drive are moved with them and simplified; the trees are made up. Crates stand west of the houses, not under them. Beds are drawn slimmer than they are. An opened garden is not to scale, and Pool Garden and Glass GH Front show their blocks side by side.
- **How wide a row is drawn** still rests on `SPREAD`, an estimate.
- **Made up:** which crate holds which flower (the counts are his). Crates look the same all year. Only Carrots can be planted.
- **Not wired:** Find, Scout, the other pages, map colors (projected revenue, in use), editing the layout, print, dragging a crop by hand.

## Tested
`python3 app/test.py`: 252 of 252 (1707 and 1440 wide, movement off, no worker, phone at 390). `python3 app/perf.py new 1 4`, no graphics card: median 16.7 ms a frame; pulling and zooming no late frame; opening a garden 22 of 60 late, longest 33 ms; next garden up to 67 ms. **Not measured:** his laptop, an iPhone, Safari, sunlight.

## For the build
- A garden needs a second saved place for the drawing (or a rule that shortens lawn), beside its true one. The true distances stay in the record.
- A new farm has no `PLACE`: until there is a rule, its Map shows true positions.

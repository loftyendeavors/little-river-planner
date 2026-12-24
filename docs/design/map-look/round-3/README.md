# The Map's look, round 3

December 23 and 24, 2026. **A drawing to press. Build nothing from it until he says keep it.**

**His words, in order.** On round 2: "its very smooth, can be smoother. I like the concept, but its very ugly! the mechanics are good. the odd candy dot illustration ... are all awful as well as the side window. what I love is whats shown in the map set-up video"; "i dont like that grass". On this round: "More vibrancy on the map" (11:22 pm), "A little too vibrant" (11:36 pm), "The image floating on beds is clumsy, the little round crop images at end of more pill type beds was nice" (11:36 pm), "See how beds look on first day card? Make them look like that in map" (11:50 pm).

| File | What it is |
|---|---|
| `map-r3-1-grounds.png` | Six grounds, his real beds. Fresh green recommended |
| `map-r3-2-laptop.png` | Whole farm, a garden open, a bed's drawer, moving a crop |
| `map-r3-3-phone.png` | Six whole phones |
| `map-r3-4-press-it.html` | The page to press, laptop and phone, with a switch for the grounds. One file, nothing fetched |
| `features-off.webp` | Towers, crates, houses and pots switched off (`#off=towers,crates,houses,pots`) |
| `src/` | The drawing: `land.js` (ground from shapes, no picture), `look.js` (beds, colors, towers, crates), `gardens.js`, `data2.js`. Copied to `/home/claude/shared/kit/farmlook/`, where three other parts take it |
| `app/` | The page: `view.js` (camera), `paint.js` (worker), `desk.js`, `ui.js`, `style.css`, `core.js` (springs of round 2) |

## What was settled
- **A bed** is the one of the "first morning" card: separate, softly squared, soil between, a thin shadow right and below, a soft shade on its lowest third. A crop fills it. Pale: growing. Full: picking. Open: near white.
- **Five colors with a meaning:** leaves, roots and onions, tomatoes, peppers with eggplant and berries, flowers. The Timeline and season bars should take them too.
- **A garden opens in one straight move** out of its own place (spring of 0.38 s, photos last). Beds keep the way they lie; on the phone they lie level. Number, round photo, variety, next date; the last piece says what comes next. Neighbors share one name.
- **No white column.** A drawer slides in for a bed or the crop list; one bar at the bottom for what is being done.
- Three ways to draw a planted bed were tried: a tint in each bed, joined blocks, a bar that fills. Joined blocks was used first, then his card replaced it.

## How it stays smooth
Gardens and ground are painted by a worker into finished pictures; a frame only moves them. A new scale or day fades in over the old. Without a worker the page paints between frames.

Milliseconds between frames, Chrome on a machine with **no graphics card**, two shared processors, 1707 wide, the page's processor slowed four times (the worker is not slowed). `app/perf.py`.

| | Median | Worst 1 in 100 |
|---|---|---|
| Round 2 | 33 to 67 | 100 to 217 |
| Now | 16.7 | 33 |
| Round 2, screen twice as sharp | about 250 | about 600 |
| Now, screen twice as sharp | 16.7 | 50 to 67 |

Late frames (over 16.7), now and round 2, normal sharpness: opening 12 of 68 and 13 of 14, pulling 0 of 100 and 81 of 91, wheel 0 of 367 and 70 of 141. On the sharp screen now: 23 of 51, 4 of 95, 0 of 183. Ranges are two or three runs; other work shared the processors.

What really reached the display there (`app/shown.py`): a new picture every 17 to 24 ms, worst 1 in 100 38 to 79 ms, because that processor needs 14 to 19 ms to put one picture together. A graphics card does that part. **Not reached:** under 33 ms at the worst 1 in 100 on the sharp screen; opening a garden still has late frames, up to 83 ms, and one change of garden took 250 ms in one run. **Not measured:** his laptop, an iPhone, Safari.

## Tested
`app/test.py`: 80 checks at 1707 wide, at 1440 with movement off, and at 1440 without a worker; 15 on the phone at 390, 14 at 360 before the last check was added. All pass.

## Real, and not
- **Real:** beds, lengths, crops, varieties, days, photos, openings, what comes next, projected revenue, where carrots fit on July 8 (his plan as read December 22 and 23), the counts of crates and towers.
- **Changed for the drawing:** gardens that touch stand up to 10 ground units (3.5 ft) apart so a name fits between; beds are drawn wider than true; an opened garden is not to scale. Small planters, side paths and single trees were left off the ground.
- **Made up:** which crate holds which flower (only the counts are his). Only Carrots can be planted. The bar's other pages, Find and Scout are not wired.
- **Not drawn:** Projected revenue and In use as map colors, Year, Labels, Photo, Edit layout, Print, search and To place in the crop list, dragging a crop with the hand, splitting or copying a planting.

## Feature off
| Off | Goes | Closes up |
|---|---|---|
| Towers, crates, pots | Its garden, its name, its place in the arrows | The ground is simply ground |
| Houses | House A, House B, Cuke Tunnel | The same |

## Looked at, outside farming
Not done as the brief asks. The cloud browser's tab tool was switched off, so no outside pictures were opened. The look comes from his own film and his card.

## To make one again
`python3 src/trees.py <ground.webp>`, `python3 src/woods.py` (only if the woods change), `python3 app/build.py`, `python3 app/test.py`, `python3 app/boards.py laptop` (or `phone`); the grounds: `src/try.py` with `src/board1.js`. `build.py` needs `/home/claude/shared/kit/ph` and `/home/claude/a-map` at `081aeb4`.

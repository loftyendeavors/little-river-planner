# The Map, round 7: the pill, the hover, the motion

December 24, 2026. **His word, 8:16 pm:** "looks very cool, the glow can be made slightly more subtle but love"; 8:17 pm: "i love it overall, beacause of the color it look a little summer camp / national foresty can we modernize it a bit color wise?" So the pill, the hover and the motion stand, the glow a little softer; color and ground are round 8. Nothing here is built into the planner. A copy of round 6 (kept 6:29 pm), which is untouched in `../round-6`; its README holds for everything not named here: the green ground, the centered farm, picture south and number north, crates as beds, arranging, the questions, What follows, the opening day.

## His words
6:29 pm: "Keep it, but motion polish hover effects pill formatting all needs more polish. Looks good but make it look great." Then: three things only, the pill first; "Polish Sunlight for pointing at a bed; take the other two ways out."

| File | What it is |
|---|---|
| `The Map - press it.html` | The page to press, laptop and phone. One file, nothing fetched |
| `the-map-before-and-now.webp` | The board, a number on each change |
| the film | Sent to him, not kept here. `python3 app/film.py` makes it again |

## 1. The pill (`src/look.js`, "the material"; the phone's rows wear the same from `css()`)
- One edge made by light and shadow: body, light upper edge, soft shade below, a shadow on the soil. No outline, no white ring round the picture. On whole screen pixels.
- The picture has one even margin (7.8 percent of the bed's thickness) at every size, photo and shade cut once with one clean edge.
- Open is ivory, resting is bare soil, both of the same stuff as a planted bed. Rows with nothing in them are a shade lighter, not white.
- Several varieties in a bed: each part ends round and lies over the next. In a crate bed no part ends under its word: on the farm its end moves to right after the picture or right after the word, so **shares are near, not exact, there; opened they are true.**
- One size of letter on the whole farm, crates too: 13 on his laptop. Round 6 changed from garden to garden, 12.25 to 14.5, so most names are a little smaller now.

## 2. The hover (`app/glow.js`)
- One light for the whole farm. It leaves one bed and goes over to the next; the edge is lit on the bed itself. The name is solid from the first frame.
- The words stand on the line of the garden names, above the bed. They cover no bed; a garden name in the way steps aside.
- Dusk is blue-green and even. Beds of the same crop are up, a little less.
- Picking: the bed gives under the finger; let go, the light goes out from its edge once and the dusk deepens.
- Lift, Vine and their switch are gone.

## 3. The motion (`app/cast.js`, new; every length in one place, `LEN` in `app/core.js`)
- A garden travels as itself: soil, each bed with its picture, rows and number, then the words of each bed as it lands. A bed is in three pieces when its shape changes, so its ends stay round and its photo stays a photo. On springs: it can be turned round at any moment.
- Towers travel one by one and stay round; a row turns like a string of beads.
- From one garden to the next (the arrows): one goes home while the next opens out of its own place.
- The season: a planted bed runs out of its picture, the first picking runs over it one green deeper, a cleared bed draws back into its picture. A leap that changes more than 40 beds is one soft change.
- The phone: press, the light on the bed, the card grows out of the bed and the photo goes along; closing takes both back.
- Only place, size and opacity move. No new control anywhere.

## Tested
- `python3 app/test.py`, on the page as sent: all good, none bad (laptop with and without movement, without the worker, two phones). New in it: solid from the first frame, its words cover no bed, no crate part ends under a word on any day, one size of letter, the season leaves nothing behind, a garden opens and closes without a trace, also turned round halfway.
- **On his laptop** (1707 wide, 1.5, about 165 pictures a second), by script: the hand across eleven beds, none late of 259 (commit 8758178); opening and closing, none to two late, longest 23 to 29 ms, always the first picture after the press (8758178); dragging a garden, none late of 280; nine seconds of the season, 16 late of 1531, longest 36 ms (a5a4e2e). After that the towers' way, the ripple's edge, the print, the phone's card and the mends below changed.
- **Not measured:** an iPhone.

## Mended after he pressed it (8:29 to 8:37 pm)
The film and the board were made before this; the page has it.
- **"plant icons become fat and distorted in animation when click and expand".** A bed took its thickness from the soil, which was still growing: in House A beds were up to half again too fat on the way and the photos in their middle flattened by up to 2 to 1. Now a bed's thickness goes by its own length (`box()`, `app/cast.js`): never too fat, photos within 14 percent of round in House A, the only garden with photos along a bed. Its names wait until the beds have landed.
- **"fonts also appear slightly blurred in the pills".** Two causes. The map began on part of a screen pixel at many scales (his laptop at 110 or 125 percent), not at 1, 1.25, 1.5 and 2, which smeared every letter and photo: it now begins on a whole one, and follows when the scale changes (`size()`, `app/view.js`). And a bed under the hand was enlarged by up to 4.5 percent and lifted by half a pixel: it is now only lifted, by whole ones (`liftBy`, `app/glow.js`).
- **"raspberry rows arent aligned visually kind of staggered".** They stood as on the ground. Now all end where their pictures stand, on the farm and opened, and in any garden with beds of different lengths. Two rows had no name when opened ("Joan J", "Joan J 2026"): they say it now.
- Not timed again on his laptop.

## Why it looks like a summer camp: the colors, measured
Read from the page at 1707 wide, July 23. 67 percent of the Map is one forest green, 19 percent tan or cream: a park sign's two colors.

| | Color | Hue | Strength |
|---|---|---|---|
| Ground | `#318455` | 155 | .109 |
| Beds growing, being picked | `#c6e5cc`, `#97c9a4` | 151, 153 | .047, .074 |
| Soil | `#c6af8b` | 79 | .056 |
| Open, round 6 then 7 | `#f1f3ee`, `#f4f0e5` | 124, 90 | .007, .015 |
| Resting, round 6 then 7 | `#e5d9c2`, `#ddcca9` | 84, 85 | .033, .050 |
| The page round the Map | `#e4ebe7` | 161 | .009 |

- The ground has the hue of the crops, so green means both "lawn" and "growing".
- Round 7 made it warmer: open went from white to cream, resting nearer to tan. `DESIGN.md` says of the page "daylight grey, never cream", and gives soil as `#e4ddd1`, far less orange than this one.

## Still his to give
His arrangement: "Copy my arrangement" gives one line to paste into the chat; it becomes `LAY` and `TURNED` in `src/data2.js`. Not needed to go on.

## To make it again
`python3 app/build.py`, `python3 app/test.py`, `python3 app/board.py shoot`, `python3 app/film.py test`, then without `test`.

# The Map, finer: the season rethought, opening on a full farm

December 24, 2026. His words, 3:09 pm, on round 4: "Love the map, the whole season view is and and need to be re-though (the filter that shows successions within the bed). Map should open to show all beds full, maybe peak moment on farm? Not a winter month where it looks empty. Keep, now issue a very deep improvement and polish chat". And 3:12 pm: "Make them finer; don't change the idea or add things I didn't ask for."

**Sent to him, waiting for his word on three things: the season view, the opening day, the short names. Nothing here is built into the planner.** The kept Map is `../round-4/map`, untouched.

| File | What it is |
|---|---|
| `The Map - press it.html` | The page to press, laptop and phone. One file, nothing fetched, nothing saved |
| `the-season-three-ways.webp` | The season board: now, Way 1, 2, 3, and a garden open |
| `the-map-finer.webp` | Everything else that changed, the opening question, the short names |
| the film | Sent to him, not kept here. `python3 app/film.py` makes it again (about 10 minutes) |

## What waits for him
1. **The season view.** Recommended: **Way 1 on the farm, Way 3's rows when a garden is open.** In the page the bar at the top switches between the ways once the question "What follows" is on.
2. **The opening day.** In winter the fullest day. While crops grow (April 12 to November 1): the fullest day, or today? Advice: **today**. The page does this now (`GROWING`, `app/ask.js`).
3. **The short names** (`BRIEF`, `src/look.js`), 17, Claude's guesses, listed once on the board.

## The season, rethought
- **Why the old one said little:** of 100 beds, 78 grow one crop all year, 15 two or more in turn, 7 none. A calendar in each drew the same thing 78 times.
- **Way 1:** the bed keeps its place and its photo; after today's crop stands the next one, its photo, name and day. White: it comes open that day. Nothing follows: the bed says what it holds. On July 23, 16 beds have a next crop, 20 come open, 64 do neither.
- **Way 2:** nine small farms, April to December. No garden view of its own. Not recommended: too small to read a crop.
- **Way 3:** every bed a level row on one scale, April to December. On the whole farm it is the Timeline page again, so not there. In one garden it is the clearest: every crop with its name and dates, and open ground that is pressed to plant it.
- It says a bed's year as `../../round-3/successions-beds` and `successions-weeks` do: a level bar, pale growing, deep picking, white open with a plus.
- **"Open" here means room:** a gap of 21 days or more, after 8 days to turn the bed, in which at least four of his crops could still be picked; a field ends at first frost (`src/year.js`). The count "Open ground" on the strip is the kept one and is looser: in late November it still counts empty field beds.

## What else changed
- **Opens on the fullest day:** most feet planted, ties by most beds being picked. His: July 23, 2,241 ft, 84 of 100 beds, 43 being picked. One key goes between it and today.
- **Names:** one size a garden, the largest at which the most beds say their word; 14.5 at 1707 wide, never under 11 (10 for a date in a short bed). A word with no room stands beside the bed.
- **The questions** take the strip's place, so nothing covers the houses. Their examples are one real bed on the day shown.
- **A new question moves along the beds,** garden after garden. In an open garden the beds draw in to their photos and open out as rows.
- **Revenue and in use:** one green from pale to deep, by the square root for revenue. Towers and crates count: $80,203 for the season.
- **This week** is seven days, not eight.
- **Plant any crop on any day,** asked of the planner's own engine inside the page. In winter it goes to the crop's first day. A row's open ground asks which crop.
- **Carry a crop to another garden,** on the farm or out of an open garden. Beds that can take it say their first pick.
- **Crates and towers** answer every question and open.
- **Phone:** the questions, Find, what follows, names when a garden is near.
- **Print** (Ctrl+P): what is open, dark on white.
- **A rule that places gardens** for a farm nobody has laid out (`src/place.js`): order, side and lie are kept, gaps close.
- **Mended on the way:** gardens turned gray while the season ran; two flower beds (East 1 and 3) read 57% and 62% in use and are 93%; "Cukes $6,286" ran into House A.

## The same for a new grower (his question, December 24, 5:12 pm)
His words: "I love the work you are doing and dont mind the spatial relation of the gardens etc being different than in reality, it condenses and tightens up the interface but theres enough remnants of articats etc that it still feels like my farm. the question is how do that for other new grows as well".

What keeps it his farm: gardens keep their order and side, beds lie as they lie, and the house, pool, road and trees still stand between the same neighbors. `src/place.js` does the first two for any farm. Nothing yet does the landmarks. **Proposed to him, not decided:**
1. In Scout's setup, on the public picture where the grower already puts the gardens (kept, `docs/PRODUCT.md`, "Starting a farm" and "Google's pictures"): "What do you walk past?" House, barn, road, drive, pond or pool, woods, gate; a few, picked and tapped where they stand. No tracing, no measuring.
2. The rule places landmarks as it places gardens: what lies between two gardens stays between them, a road keeps each garden on its side. Drawn small, in one style.
3. The grower drags anything that feels wrong; the rule never moves what a hand has placed. True places and lengths are saved apart, for water and distances.

The rule on farms unlike his, at 1707 wide (letters at 11 or more are readable): 24 beds in two gardens, 14.5; four blocks of 24 and two tunnels, about 3 acres, 13.4; one field of 60 beds, 11.9; **one field of 120 beds, 6.5: it fails there**, and needs such a field folded into two or more rows.

## Real, and not
- **Real:** the whole plan as it stood December 24, 3:20 pm, read by looking only (content key the same before and after). One copy, `src/core.json`, behind beds, dates and answers. Revenue and use as the planner gives them.
- **Not in his plan:** where in the yard a crate stands. A crop's crates stand in one row by planting day.
- **Not true to the ground:** as round 4.

## Tested
- `python3 app/test.py` (a laptop 1707, b 1440 with movement off, c 1440 without the worker, d and e phone 390 and 360): 438 good, 0 bad, on the page as sent.
- `python3 app/drag.py`: a real mouse, across the farm and out of a garden, undone.
- Looked at 1280, 1440, 1707 and 1920 wide, phone 390.
- Every word against its ground: 4.2 to 1 or better.
- **On his laptop** (1707 wide, 165 pictures a second), commit 0b0e7e7: opening a garden, a new question on the farm, beds to rows and back: **no late picture, the longest 6.7 ms**. The first time beds turn to rows: three late, the longest 23 ms. Going home: two, 11 ms. The days run by a script with no hand on the mouse: smooth, then one stop of about 280 ms as it came to rest, four times of four; with `stir()` awake, one of four. So playing the season now calls `stir()` too; that last change was not timed.
- **Not measured:** an iPhone. Safari may handle `transferFromImageBitmap` and OffscreenCanvas differently.

## For the build
- **His laptop's graphics doze after half a second of stillness,** even on an empty page; the next movement then waits up to half a second. `stir()` in `app/ui.js` wakes them when the hand moves. Timings taken without it measure the nap.
- Pictures are painted in a worker and only moved by the page. Two standing canvases a garden (`Pair`, `app/view.js`), never new ones.
- `PLAN` (`app/ask.js`) asks `js/engine.js` live, 5 to 9 ms a crop: no list of answers made ahead. `fitIn` (`src/fit.js`) is one bed, one crop, one day, for page and tests alike.
- To be saved with the plan: a garden's place on the Map apart from its true place, and a variety's short name.
- The placing rule can put a garden under the plus and minus keys (his Glass GH North); keep that corner free.

## To make it again
`node src/plan.cjs <repository>` (the plan), `python3 app/build.py`, `sh app/shots.sh`, `python3 app/drag.py`, `python3 app/paper.py`, `python3 app/board.py`, `python3 app/film.py test`, then without `test`.

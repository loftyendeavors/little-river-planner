# Movement, round 2

December 23, 2026, night. **A drawing to press. Build nothing from it until he says keep it.**

**His words.** 9:16 pm, on round 1: "something smoother for motion please". 9:50 pm: "extremely smooth motion of map page, something really stunning but very functional is my goal". 10:41 pm, after pressing it: "its very smooth, can be smoother. I like the concept, but its very ugly! the mechanics are good. the odd candy dot illustration to show plants on beds, color choice, font choices, aesthetic choices are all awful as well as the side window. what I love is whats shown in the map set-up video you showed me". And: "i dont like that grass". That video is `design/farm-drawing-round-1`, `film/`. Keep the mechanics, throw out the look. (The 10:35 pm praise was for that video, not this page.)

| File | What it is |
|---|---|
| `motion-r2-press-it.html` | The page to press, laptop and phone (on a phone it opens as the phone). The Map is the first moment |
| `src/film.py` | Makes a film of it. No film is kept: he judged the page first, and the look changes before another is made |

## State and next

**Done**
- The Map on one canvas (`src/field.js`), laptop and phone: wheel, pull and pinch about the pointer, glide, soft edges; press a garden and its beds come over into its page; a bed's card grows out of the bed; quick arrows; Play season and pulling the season by hand; Open ground; planting carrots; moving and trading.
- The other moments on springs: ticking and folding, putting off, pages and dates, Timeline, Forecast into Successions, sending to a house, Scout.

**Half done**
- **Looks: start again.** Plants as dots, colors, fonts, the grass and the page beside the farm all go. The look to follow is the map set-up video's. The mechanics are apart from the look: in `src/field.js` keep the camera, the hands, the day, the lifted crop and the caching; replace what `soil`, `stamp`, `bed`, `crop`, `row` and `strip` draw.
- **Speed on a slow machine.** See the figures. With the processor slowed four times the Map is not smooth on the laptop.
- **The phone part of the press test** stopped in two of four runs at Scout, because the test had left the list scrolled. Mended in `test.py`, not run again.
- Not drawn in the Map: More, Year, Whole season, Projected revenue, In use, dragging a crop with the hand, Crops other than Carrots.

**Next, in this order:** 1. the new look, on these mechanics, and smoother still; 2. measure on his own desktop and laptop, and with nothing else running; 3. then a build spec: `js/motion.js` (the spring, T2) and the Map's drawing (its own issue; it replaces the SVG map, so all of `js/map.js`'s jobs must be listed first).

**To run** (from `src/`): `python3 build.py` makes the page; `python3 test.py` (or `lap`, `pho`, `turn`) presses through it; `python3 film.py stills` pictures every half second, `python3 film.py` makes the film (about ten minutes). `build.py` needs three things outside this folder: `/home/claude/shared/kit/`, `/home/claude/a-map` at commit `081aeb4` (branch `design/map-board-4`) and `/home/claude/a-succ` (Successions round 9). Without them, work on the built page.

## Why round 1 felt abrupt
Stepped frame by frame: its curves covered 22 to 27% of the way in the first frame, things left at speed, and names appeared after their bars. Now everything moves on one critically damped spring: 0.3% of the way in the first frame, never more than 7.6% in one frame, no overshoot, no speed left at the end. A new press goes on from the place and the speed of that moment.

| Movement | Length |
|---|---|
| Press | 0.16 s |
| Small things | 0.38 s |
| Sheet, page, row | 0.5 s |
| Map | 0.6 to 1 s, longer for farther. Between far views it rises a little and comes down again (van Wijk and Nuij) |

Three characters were tried. The softest felt late by 0.09 to 0.13 s, the liveliest had a harder start; the middle one is used.

## How the Map stays quick
Each garden is drawn once for a scale and a day, then only moved. The page beside is redrawn only when it changes. Words are drawn each frame at one size. If frames come late, the picture is drawn coarser while it moves and sharp when it stops.

Measured in Chrome with no graphics card, while other work was using the same two processors, so they are worse than the page alone. Milliseconds for a frame; 16.7 is 60 a second.

| | Median | Worst 1 in 100 |
|---|---|---|
| Laptop page 1707 wide, normal speed | 16.7 | 50 |
| Phone page, normal speed | 16.7 | 33 |
| Laptop page, slowed four times | 83 | 350 |
| Phone page, slowed four times | 33 | 100 |

## Rules kept
- Every press counts at once, also in the middle of a movement. With movement off, each press shows the end.
- Transform and opacity only, but for three things: the Map and the Timeline are canvases, and the bed's card opens by a clip.
- Nothing on the phone needs a pinch or a pull: arrows, Whole farm and Play season do the same.
- No movement depends on a feature being on.

## Real, and not
Beds, crops, days, openings, where carrots fit and projected revenue are from his plan as read December 22. Plants show size and stage, not their number. The count "of 100 beds" leaves out towers and crates. House A's figures and Scout's questions are made up.

**Not tested:** an iPhone or Safari, his own computers, a real pinch.

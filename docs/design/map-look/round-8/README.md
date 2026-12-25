# The Map, round 8: line and tray, the app's own frame, deep gardens or dark soil

December 24 and 25, 2026. A copy of round 7, which is untouched in `../round-7`; its README holds for everything not named here. Nothing here is built into the planner, and **he has not yet said "keep it"**.

## Where it stands (December 25, noon)
- **Decided:** pointing at a bed is line and tray. The glow, the step back and "both" are gone from the code.
- **Decided in review book 4** (11:43 to 11:46 am, `docs/design/review-book-4/answers.md`, judged on commit 41385e1): the ground round the gardens is light, the app's own sage; it stands still ("No, keep it still"); kept are the squared beds, line and tray with the same variety shaded in other gardens, a garden opened, the questions, how it moves. **The Map on the phone is to be drawn again** ("Could be improved").
- **Waiting for his pick:** 3, deep green gardens, or 5, dark soil. The switch in the blue pill shows both. Claude's pick is 3.
- **Then:** the other looks and the switch come out, and the steps under "What is left".

## His words
- Dec 24, 8:17 pm: "beacause of the color it look a little summer camp / national foresty can we modernize it a bit color wise?" 9:02 pm, on dark grounds: "just darker, not more modern". 9:21 pm, on a pale ground with the shade of leaves: "that background is real ugly". 9:23 pm: "how about you go back to an attractive dark green radiant for now and keep progressing on map polish". 9:39 pm: "Consider if the glow is the right effect".
- Dec 25, 10:48 am: "My answer to 1,2,34 is to go with your suggestions. I also want a deep polish and overall look at how this relates to the aesthetic look and feel of the rest of the app". 10:58 am: "a lighter them in general would likely match app a little better". 11:22 am: "It's a quandary pale vs dark, maybe you can find a compromise. Would a very subtle background that was dynamic and reflected time of day / season be good or too distracting". 11:27 am: "Don't mind them being on tan or soil color, just need to enhance the look of the "garden" surround the beds, but it would clash w rest of app". 11:28 am: "It want subtle effortless classy dynamic and incredibly smooth user experience". 11:32 am: "Light page it's deep gardens looks nice". 11:41 am: "I'm attracted to light view but the deeper contrast is attractive on dark view maybe you can darken the soil color a little bit? If you think it works".

| File | What it is |
|---|---|
| `The Map - press it.html` | The page to press, laptop and phone. One file, nothing fetched. Opens on 5; `#g=duo` opens on 3 |
| `6 Deep gardens or soil.webp` | The two looks side by side. `python3 app/grounds.py` |
| `5 Light beside deep.webp` | The first pair of December 25 |
| `2`, `3`, `4` | History: the deep green, before and now with the glow, the four ways of pointing |

## 1. The frame and the letters
The page has the kept pages' own frame (`docs/design/parts`): the top bar, then a row with Plan, Map and Timeline and the page's keys at the right, one solid green key. Letters 13, 15, 16, 20, 30 in two weights, corners 8, 12, 18. Crops are named in the plural, bed 8 is Shallots, as in `docs/design/round-4/FAMILY.md`.

## 2. The colors (`src/wear.js`, `src/land.js`)
- **The page** is the app's sage grey. **The beds** wear the app's greens: pale is growing, middle is being picked, white is open.
- **The garden's edge** (his 11:27 am): a white card, as everything else in the app, with the ground let into it, so its upper rim throws a little shade and the beds stand in it (`C.mat`, `sheet()` in `src/look.js`).
- **3, `duo`:** the ground in it is the app's deep green. Open beds stand out most. Costs: it is the same green as "Plant a crop", so that key is no longer the only one of its kind, and in January the farm is a block of green though nothing grows.
- **4, `earth`, out:** the app's own pale soil, less orange than the old tan (strength .023 against .056). He missed the contrast. Still in the code (`#g=earth`), goes with his pick.
- **5, `loam`:** a dark grey earth, .53 light. A little darker than 4 was tried first, at .76 and .65, and was worse than either: the soil is then as light as a bed being picked (.76), and those beds sink into it. So it lies under them all, and the words on it are white. Beds that step back fade to plain earth (`C.far`), because green fading over brown turned olive. January is bare earth. Costs: brown is new to the app, and a garden opened is a large brown field.
- `light` (white gardens) and `green` (the whole page deep) are still in the code (`#g=light`, `#g=green`) and go with his pick.

## 3. The ground stands still
A layer of four plain grounds that followed the day on the slider was drawn on December 25 and taken out the same hour: "No, keep it still". Don't bring it back. The slider still changes the beds.

## 4. The bed, and pointing at it (`src/look.js`, `app/glow.js`)
- The corner is a fifth of the bed's width at every size; the photo has the same corner. Several varieties in a bed are parted by one plain line.
- A fine line on the bed a press would pick, a little off it; a tray of another tone under its group; the same tray under the same variety elsewhere once the hand rests. Nothing else changes. A picked bed lays a shade over the others while its card is open.

## Tested, December 25
- `python3 app/test.py`, on the page as sent: a 170 good, b 170, c 170, d 24, e 24, none bad (laptop with and without movement, without the worker, two phones).
- **Mended after the tests found it:** the season's layer had taken a class name the words over a pointed-at bed already used, so they were stretched across the farm, and it lay over the Undo message.
- `python3 app/contrast.py`: 41 pairs of word and ground in each look, none under 4.5 to one in 3, 4 and 5.
- **On his laptop** (1707 by 898, 1.5, about 167 pictures a second), the light look at commit 41385e1: the hand across fifteen beds, none late of 1,676; the hand in an open garden, none late of 484; opening and closing a garden, 0 to 2 late each; nine seconds of the season, 7 late of 1,546, the longest 18 ms (the evening before: 25 of 1,503). **After about five seconds of rest the first touch sometimes stalled 0.4 to 0.5 s, once 1.5 s.** No slow script was found. A useless ground picture has been taken out of the light looks since; it has not been measured again.
- **Not measured:** looks 3, 4 and 5 on his laptop, an iPhone.

- **Seen, not mended:** at 1440 wide "Pool Garden 2 open" touches "Hill Garden". At his 1707 it doesn't.

## What is left
1. His pick; take the others and their switch out of `src/wear.js`, `src/land.js`, `app/ui.js`.
2. Time it on his laptop, the first touch after a rest first. "Incredibly smooth" is his word for it, so a stall there holds the round.
3. `app/board.py` still compares round 7 with the glow. Before is the page at 06d829e, now is the page he picked: `3 Before and now.webp`.
4. The Map on the phone, drawn again. Claude's reading: the farm there is a thumbnail without garden names, a garden pressed becomes a plain list, and the names in House A stand sideways and small.
5. The film, `python3 app/film.py`, its parts one after the other. Its steps were rewritten for the new frame and run through once in test; its stills were not looked at.
6. With his "keep it": his word in `docs/PRODUCT.md` the same day, then the spec and issues for Antigravity for rounds 5 to 8 together. The film's season part shows the beds change on a still ground. The older bed is still drawn on Harvest (`round-4/harvest-laptop`), Which bed, Successions, `leaned-and-lowered` and in `beds()` of `docs/design/parts/parts.js`; they follow the kept one.

## To make it again
`python3 app/build.py`, `python3 app/test.py a` to `e`, `python3 app/contrast.py`, `python3 app/grounds.py`, `python3 app/film.py test`, then without `test`.

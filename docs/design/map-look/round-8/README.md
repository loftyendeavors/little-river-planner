# The Map, round 8: color, squared beds, pointing at a group

December 24, 2026, evening. A copy of round 7, which is untouched in `../round-7`. Its README holds for everything not named here. Nothing here is built into the planner, and he has not yet said "keep it".

## His words
- 8:17 pm: "beacause of the color it look a little summer camp / national foresty can we modernize it a bit color wise?"
- On the glow: "more smooth seamless, seems a little clumsy"; "glow should expand to encompass both rather than highlight both so they appear more as a group".
- 9:02 pm, on dark grounds: "just darker, not more modern". 9:21 pm, on a pale ground with the shade of leaves: "that background is real ugly". 9:23 pm: "how about you go back to an attractive dark green radiant for now and keep progressing on map polish".

| File | What it is |
|---|---|
| `The Map - press it.html` | The page to press, laptop and phone. One file, nothing fetched |
| `2 Back to deep green.webp` | The green, and the light round four dahlias |
| `3 Before and now.webp` | The board, a number on each change. Made with the glow, before his question |
| `4 Pointing at a bed - four ways.webp` | Glow, line and tray, step back, both |
| the film | Sent to him, not kept here. `python3 app/film.py` makes it again |

## 1. The color (`src/wear.js`, `src/land.js`, `app/air.js`)
- **The ground** is one deep green, darker at its edges, with one wide soft light in the middle. The light is a layer of its own: open a garden and it draws together behind it. It moves by place, size and opacity alone, and never while the hand only points.
- **The garden** is smoked glass on that ground, no longer tan. A house is bluer, with its ribs. Light glass was tried first: words lying on it fell to 2.3 to one.
- **The beds:** pale is growing, deep is being picked, white is open, as before. Resting is the earth itself and steps back.
- **How much** (projected revenue, in use) goes from white to a rich green, never to a dark one: on a dark ground the best bed would sink.
- Every word is at least 4.5 to one against the brightest ground it can lie on (`python3 app/contrast.py`).

## 2. The bed, softly squared (`src/look.js`, `LK`)
- The corner is a fifth of the bed's width on every bed, at every size; .5 is the pill. The photo has the same corner. To lay the pill beside it: open the page with `#r=.5,ph=rd`.
- Several varieties in a bed are parted by one plain line.

## 3. Pointing at a bed (`app/glow.js`, rewritten)
**His question, 9:39 pm: "Consider if the glow is the right effect".** Claude's answer: no. The whole farm went dark for one small movement of the hand, and the light spilled onto beds that are not in the group. Four ways are on the page to press and on `4 Pointing at a bed - four ways.webp`; **he has not chosen yet.** When he has, the other three go, with their switch.
1. Glow, as it was.
2. **Line and tray, Claude's pick, and what the page opens with.** A fine line on the bed a press would pick, at once and set a little off it, so it shows on a white bed too. The ground under the group a clear step lighter, and under the same variety elsewhere once the hand rests; the beds themselves are not touched. The farm keeps its color. A picked bed still makes the rest step back, because its card is then open.
3. Step back: the farm goes darker, no light.
4. Both: line and tray at once, the farm steps back when the hand rests a quarter of a second.

In all four the beds of a variety that lie side by side are one group, which stands still while the hand moves in it; and the words stand on the garden's own line: "2 beds, 1 more in House A". `#w=glow`, `frame`, `back` or `rest` in the address opens the page with one of them.

## 4. The Map comes (`arriveAll`, `app/view.js`)
When the page opens the light rises and the gardens settle from the middle outward, in about three quarters of a second. Once. Not when the system asks for less motion.

## Mended on the way
- A garden closed in the instant before it began to open left a copy of itself lying over the farm. Round 7 has it too. How much the pieces show is now settled before anything moves (`go()`, `app/cast.js`).
- On the phone a bed of several varieties lost its crop's name ("Tomat..."): the number of varieties now stands under it. The clock stays readable when a garden lies under it.
- The last line of words under an open garden stood in the shade of the season's bar.

## What is worse
- The page is darker than the tan one. A dark screen is harder to read outside on a bright day. Not seen on an iPhone in the sun.
- The soil has lost its earth color: gardens and ground are one family of green.
- The ground does not change with the sun or the season. He said the green "for now", so that waits. The heights of his land for such a ground are in `make/land-osterville.webp` (USGS 3DEP, public domain).

## Tested
- `python3 app/test.py`: all good, none bad, in all five parts (laptop with and without movement, without the worker, two phones). Part a was run again on the page as sent; parts b to e ran just before the last change, which made the same variety elsewhere a little brighter.
- After the four ways went in: part a again, all good, four new checks for the line and the tray. The timing below was taken with the glow; the line and tray are lighter to draw but have not been timed.
- `python3 app/contrast.py`: 40 pairs of word and ground, none under 4.5 to one.
- **On his laptop** (1707 wide, 1.5, about 170 pictures a second), by script, commit 3e4c6c4: the hand across fifteen beds three times, 1 late of 837; the hand in an open garden, none late of 382; opening three gardens, one late each, always the first picture after the press, the longest 26 ms; closing, none late; nine seconds of the season, 25 late of 1503, the longest 42 ms (round 7: 16 of 1531, 36 ms).
- **Not measured:** an iPhone.

## To make it again
`python3 app/build.py`, `python3 app/test.py`, `python3 app/contrast.py`, `python3 app/passing.py out.png`, `python3 app/board.py shoot`, `python3 app/film.py test`, then without `test`.

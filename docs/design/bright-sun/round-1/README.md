# The planner in bright sun, round 1 (December 29, 2026)

How the phone planner looks and works outdoors, in bright sun with wet or gloved hands. Drawn only: nothing in the planner changes, and nothing is kept until the owner says "keep it". It waits in the review book, page 244.

`sun.html` is the working drawing. It opens anywhere by itself: on a phone it is one page to press through, on a computer every state stands side by side.

## Which jobs

The three done standing in the field: the day's list, recording a harvest, marking a job done. Not a second look for every page. Sowing trays, the week, the Map and the houses stay as they are.

## The form: one job at a time

1. **What, where, how much, and one key.** The crop at 48, garden and bed at 30, the garden's beds as bars with the one to go to taller and dark, the amount at 64, and a solid green key across the foot, a third of the screen.
2. **White is to read, solid green is to press.** Deep bay is the frame and the digits. No tint carries a meaning, because tints are the first thing sunlight takes. No letter is under 20 and no key under 56, but for the count on the way in, at 15.
3. **The key says so where it was pressed:** Save 32, then Saved, then the next crop. For 0.9 seconds after a press, and half a second after a new page, a second press does nothing.
4. **Undo stays** until the next job is recorded, and names what it takes back. **Not now** puts a job last in the day; it moves nothing in the plan.
5. **The amount is pressed to change it,** on digits of our own, 56 to 110 high by the size of the phone. Less than was asked for asks once: pick the rest, or leave it at that.
6. **A crop nobody ordered has no one-press Save.** Its forecast is said as "About 12 bunches", and the key asks for the amount, as `docs/PRODUCT.md` has it.
7. **No signal** is said at the top, with how many are kept on the phone.

Rough beside it: B, a list where the whole row is the key (quick, but no place for the amount, and a drop of water on a row marks it), and C, the garden where the bed is the key (good in one garden, clumsy across a dozen).

## How it turns on

A wide key, Outdoors, under the days on Today and over the list on Harvest, 56 high, so that it can be found in the sun too. It is for that phone only. Close ends it, and so does the end of the day. It doesn't turn on by itself: Safari gives a web page no reading of the light ([caniuse](https://caniuse.com/ambient-light), December 28, 2026).

## What sun does, worked out

`noon.py` adds the daylight the glass throws back to every point of the screen. An iPhone 17 throws back 3.2 % ([DXOMARK](https://www.dxomark.com/apple-iphone-17-display-test/)); 100,000 lux of sun and a white of 2,000 nits are assumed.

| | Indoors | Noon |
|---|---|---|
| Names on Today now | 15.3 to 1 | 2.8 to 1 |
| Small gray words on Today now | 6.4 | 2.4 |
| The pale row in hand on Harvest now | 1.2 | 1.1 |
| Words, Outdoors | 17.6 | 2.9 |
| Main key and its words, Outdoors | 11.5 | 2.7 |

So darker colors alone gain little. What helps is size, solid shapes, and nothing said by a tint.

## Rules it bends

An outline here also marks a second key (`DESIGN.md`: a second choice is tinted, no outline), because a tint is gone at noon. The key is taller than 56, and it asks for one more key on Today and Harvest.

## Taken from

The planner's own practice week for gardens, beds and amounts; the harvest sheet; the key that says Saved, from the owner's ratings. No outside picture.

## Made up, and not checked

- Which crops were ordered, and the five jobs, are made up.
- **Not tried in sun, with wet hands, with gloves, or on a real phone.** No setting for gloves on an iPhone was found, so thick work gloves may not register at all, however large the key.
- Not in the drawing: tapping while water runs over the glass, photos, a crop from two plantings with different days, the crew's phone.
- Left for the build: the screen staying on. Safari allows it from iOS 16.4, on the Home Screen from 18.4 ([WebKit](https://bugs.webkit.org/show_bug.cgi?id=254545)). Suggested: two minutes after the last press, so that a phone in a pocket goes dark and locks.

Checked in Chrome at 320, 360, 390, 402 and 440 wide: nothing cut, nothing over anything else. A whole morning pressed through at 320, 390 and 402, with double presses, Undo, Not now, a short crop and Close (`try.cjs`). The library's count of signs of an undesigned page found none.

## The files

`sun.src.html` is the source and `build.py` puts the typeface in. `shots.cjs` takes the stills and looks for faults, `entry.cjs` lays the way in over the planner's own pages.

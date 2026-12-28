# Backgrounds, quieter, and crop drawings, round 2

Issue #1574. Answered on December 28, 2026. Approved at 12:04 pm: all three backgrounds, and the pale one behind the other pages following the one picked for the Map. **The crop drawings are not approved** (12:06 pm, style, empty pages and letters each "Change it"): "this do needs lots of improvement and polish before they are used". They are drawn again before anything uses them. On round 1 the answer was to keep the lily pads, the valley and the swell as looks, make them "even quieter and more universal", leave the woods out, and draw more useful art in this style.

## The three backgrounds

Each has two strengths, in `QUIET` in `art.js`: `dark` for behind the Map, `pale` for behind every other page and the phone.

| Picture | Strength over its ground | Least contrast of a garden's name: 1707 wide | 2560 wide | Where the owner's names stand |
|---|---|---|---|---|
| Lily pads | 0.60 | 6.98 | 8.14 | 6.75 |
| River valley | 0.55 | 5.91 | 6.13 | 5.68 |
| Carved swell | 0.55 | 6.08 | 6.14 | 5.90 |

- The ground's light is 0.86 for all three. Names need 4 to 1.
- The last column paints each picture at 1707 by 898 and reads it at the places the names stood on the live Map on December 28, 2026, taking the small "open" words as a pale green. The beds were not drawn over it.
- **Behind the other pages** the page's own color lies over the pale picture: 15% at the top to 45% at the foot, and from 22% for the lily pads. Small words there keep 6.3 to 1 at the least, words that need you 4.5.
- **Not tried:** the painter's thread, and a phone in the hand.

## The drawings

`veg.js`: tomato, cucumber, beet, carrot, onion, lettuce, pepper, radish, peas, kale, beans, dahlia and a row of seedlings. `VEG(name, size, dpr, tile)` gives a canvas; `tile` is the pale ground of a small picture. Two uses are shown: a page with nothing on it, and a crop with no photo, which shows a letter today.

## To see them

`sh tests/setup.sh`, then from here:

- `node behind-the-map.cjs '[["pads","quiet",{"k":"pads"},0.60,0.86]]' 2` writes `/tmp/map-pads.png`; width and height may follow.
- `node behind-a-page.cjs "$(cat pages.json)" 1707 960 2` writes `/tmp/page-*.png`; at 402 by 874 it is a phone.

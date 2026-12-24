# The farm walk, round 17: which bed (December 24, 2026)
Drawn, not kept. Look at `bed.webp` (or `.png`). Again: `flock /tmp/chrome.lock python3 docs/design/parts/draw.py docs/design/proposals/walk-slide/round-17-bed-finder/bed.js 1.12`.

## His words
"good in concept, but should eventually look just like the Map and be more attractive"; "farmers have fat fingers". Decided December 24: the ends of a field bed are **north end** and **south end**.

## Which round was better at what
| Round | Better at | Taken |
|---|---|---|
| 12 | The whole house at once, a variety's name in its place, the doors named on the picture | All three |
| 16 | The bed in the middle, large; one press takes bed and place; the next garden by name; voice | The base. It lost the names on the picture and showed 7 of 15 beds |

## What changed
- The place is written on the bed: north end, middle, south end, each about 106 x 80. The second row of three keys is gone.
- The whole field stands above, small, with a frame around what is seen below.
- The crop is named over its beds, and the guess says what stands beside it ("Onion, beside the shallot"), so he can check it by looking down.
- Neighbor beds are 60 wide with a 52 px photo; before 36.
- Finds are orange with their name, where they were.
- All gardens is a list with each garden's own picture, nearest first. It is not a map.
- Beds and tones are Harvest's.

## The other way, and why it lost
Seven narrow beds around the large one, no small field above. Drawn at full size: photos shrink to 26 px, the finds' names lie over the next bed, and eight beds are still out of sight.

## Question for him
Berry Patch's beds lie east and west. Drawn as west end and east end.

## Real and made up
Real: beds, crops, varieties, what is picked on July 5, 2027 (`../round-16-bed-finder/farm-data.js`). Made up: every find, the guess, what was said.

## Weak
- The guess of the bed is untried; a phone's location can be several beds out. Nothing is saved without the key.
- Neighbors do not show their three places until pressed.
- Beds are not to scale: the one in hand is twice as wide.
- All gardens shows 8; Hill Garden, towers, crates and others are further down and not drawn. The laptop is not drawn.
- For the build: the walk saves door, middle or back today (`js/walklog.js`, T3).

## Parts missed
`near` (beds beside you), `house` and `lying`, a find's mark; `plot` from Harvest.

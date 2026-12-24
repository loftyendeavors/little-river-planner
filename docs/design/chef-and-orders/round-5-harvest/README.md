# Harvest on the laptop, round 5 (December 24, 2026)

State: drawn, waits for his word. Nothing built. Board: `harvest.png`, `harvest.webp`. Draw again: `flock /tmp/chrome.lock python3 docs/design/parts/draw.py docs/design/chef-and-orders/round-5-harvest/harvest.js 1.06`.

## His words
- Round 3, 1:09 pm: **Change**, "not exactly happy with how the beds are graphically represented. the page look a bit awkward. polish formatting please".
- Earlier: "this is a concept is cool, but it needs refinemen". The phone: "mobile fine". The pick list as the real thing 4, a bar a crop 4, crates 1, best hours to pick 1.

## Started from
**Round 2's picture** (the stop in hand large, with its garden, photo and one big figure) and **round 3's order** (all 12 crops down the side in columns). Round 2 lost its place because every amount stood at another height and only 8 crops fit; round 3 because its gardens were 40 px high and every row weighed the same.

## Two ways drawn at full size
| Way | Verdict |
|---|---|
| **The walk as a list, the stop in hand open beside it** | **Kept.** Beds 50 px wide with numbers at 20, a large photo, a figure at 64, the order by kitchen, the key |
| Nine garden cards, each with its crops | Lost. Lively, and all nine gardens at once, but the small gardens (Pool Garden, House B, Cuke Tunnel) had beds too narrow to read, the crops stood at nine places instead of one column, and there was no room for who gets what or for a typed amount |

## What changed
- One garden, drawn 930 px wide: photo at the head of each bed to pick, its last day under it, the one to start at darkest, a tick on the picked one.
- The crop in hand: photo, amount, varieties by bed, what is free to sell, one green key. The ring in the list records the same amount.
- Short: orange end on the bar, before the walk too, and the fair share ready to press.
- Towers use the drawing he kept, grouped by the day they are ready.
- One switch, 12 ordered or All 22 ready.

## Real and made up
- **Real,** from the plan as earlier rounds hold it (`../round-3-harvest`, `../round-2/farmlook/farm.js`): beds, varieties, last days, towers ready July 15, 22 and 29, the 22 crops, carrots 47 lb, beans 7 lb and the stems (amounts for the week of July 12), 44 heads a tower.
- **Example:** orders, picks, times, 2 getting old, the 23 lb. Guest is made up. The order of the walk is a guess.
- Bed 8 of Front Field North is moved by less than a unit on the drawing, so that the row stands even.

## Weak
- Most photos are 124 px and soft at 132; only Gold Star, fennel and kale have a larger cut-out, so the large pictures are of two kinds.
- Beds are drawn wider than to scale (up to 1.75 times, the Dahlia Garden 4 times) so that numbers fit. Places and order are true.
- The opened House A, House B, Cuke Tunnel, Glass GH East, Pool Garden and Front Field South are shown only small, in the strip. The narrow ones will leave room beside them.
- The flower crates have no picture: the plan does not say which crate holds what.
- Lettuce asks 164, four whole towers give 176: the key says the asked amount.
- "Ready" is a week's amount; what was already picked that week must come off it.
- Sharing after an order is approved is still a new rule (round 2, point 5). Moving a stop is not drawn.

## Parts missed (all in `harvest.js`)
- `plot`: any garden from his map, every bed where it lies. `beds` draws only one row, so Pool Garden, Dahlia Garden, Glass GH East and the houses could not be drawn with it. Same tones, soil, round ends and shadow, taken from `TONE`.
- `towers`: a row of his towers. `order`: `split` with a free end and "4 of 5". `pin`: a numbered stop. A ring with "!" for short.
- `share` can't be seen on the sage ground: its track has nearly the same color. Here it is white.
- The kale photo carries the seed company's "new" sticker; `pic` crops it.

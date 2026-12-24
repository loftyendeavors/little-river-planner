# Leaving a part out

December 24, 2026. **Drawn, waiting for his word.** `feature-out.webp` (and `.png`).

**His words:** "hate the way the map looks in this but love concept of leaving a feature out"; "the app has to be easy to scale down, with entire features stripped off seamlessly and easily". The picture he judged is `../../towers-crates/round-1/farm-with.webp` and `farm-without.webp`.

## What changed
- **The Map** has the bed he kept (`map-look/round-4/step-1-round-9`) on one quiet ground. No color for each crop.
- **Three farms, three pages each:** Today and the Map on the laptop, Today on the phone. Today's frame, bar and widgets are those of `../../today-widgets/round-4`.
- **One page at full size:** Little River without towers, crates, pots and greenhouses.

## The rule
Nothing is grayed, nothing says "off". A bar key goes and the rest move left; a widget goes and the next takes its place, in the same grid; a garden goes and the ground is simply ground; the Map then fits what is left to the page.

| Off | Bar | Today | Map |
|---|---|---|---|
| Towers | Nothing | Their jobs, sheets, heads to pick | Both rows |
| Greenhouses | "Houses & Fields" becomes "Fields"; on the phone Houses becomes Water | The dial, the doors, jobs in the houses | House A, House B, Cuke Tunnel |
| Restaurants | Orders, inside Harvest | Orders to pick for, a kitchen's name on a job | Nothing |
| Nursery | Nursery | Benches, trays, seed; a sowing day stays as one line | Nothing |
| Greenhouses, irrigation and pests | "Houses & Fields" goes; on the phone four keys | Water as well | The houses |

The switches, the green key and Undo are drawn in `../round-2/`. This agrees with its table, written for the page then called Growing. **New here:** "Fields" as the page's name when only the greenhouses are off.

## Question for him
Does a part left out in mid-season still count in projected revenue? Today it does (`js/harvestview.js` never asks; `../round-2/README.md`). Recommended: no, and the switch says how many dollars go.

## Real, made up
- **Real:** Little River's beds, places, crops and photos on July 8, 2027; its jobs and figures as `today-widgets/round-4` lists them (temperatures, water, what is picked and Harbor Café are examples there).
- **Made up:** "Stony Lane" and "Hill & Bloom", their land, beds, jobs and every figure. Their pictures are his own varieties.
- **Not exact:** crates' greens are not from his plan. Gardens that touch stand up to 15 ground units (about 5 ft) off their place so names fit. "19 open" leaves out House B's bed 1.
- **The ground** is the pale one of `map-look/round-4/step-2`; it follows his choice.

## Weak
- A gap stays between House A and House B when only the towers go, because the Map is true to the ground.
- On a light day the ground under the job list is empty, as on the Today board.
- Today of Little River with parts off is not drawn, only told in the table.

## Again
`flock /tmp/chrome.lock python3 pic.py`. `farms.js` holds the grounds and gardens, `feature-out.js` the pages. It reads `../../proposals/walk-slide/round-16-bed-finder/` (`pic.py`, `map.js`, `farm-data.js`), `../../map-look/round-3/src/` and `../../today-widgets/`.

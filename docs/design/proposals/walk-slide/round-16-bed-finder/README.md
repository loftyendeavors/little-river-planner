# The farm walk, round 16: finding the bed

December 24, 2026. **Drawn, waiting for his word.** `bed-finder.webp` (and `.png`). It replaces the page "Where is it?" of rounds 9 to 12. The rest of the walk stands.

**His words:** "good in concept, but should eventually look just like the Map and be more attractive"; "the walk is nice"; "farmers have fat fingers".

## What changed
- **The bed is the one he kept** (`../../../map-look/round-4/step-1-round-9`, read straight from there). The colors for each crop are gone.
- **Fields too.** The page knew only the houses.
- **A bed wheel on the phone:** the chosen bed 72 px wide in the middle, three whole beds on each side. One press takes the bed and the place on it. Slide for the rest. The same gesture as the stem wheel.
- **The next garden** by name, with an arrow to where it lies, and **Whole farm**, one press each.
- **By voice:** the garden, the bed, the place. It says back what it heard and waits for a yes.
- **Earlier finds:** a dot at the place and the word under the bed.

## Ways tried, Front Field North's 15 beds on 390 px
| Way | Room for a press, across | |
|---|---|---|
| All 15 straight on | 24 px | Half a thumb |
| Two rows, 8 and 7 | 46 px | Nearly, but his garden is not two rows |
| Turned on its side | 46 px | Takes 690 px of height: no room for the words and the key |
| Press roughly, then one of three | Large | One press more every time |
| **Bed wheel** | **52 px, the chosen one 86** | Used. Seven beds in sight |
On the laptop all 15 stand at 79 px.

## Presses
On the board. The place is not asked for: Add works without it. A bed further along costs a slide, not counted as a press.

## The guess
Not built and not tested. Meant: the garden from the phone's location; the bed from the last find or answer in this garden, moved on by the way he walks. His front beds stand 5 ft apart, and a phone's location is often several beds out, so the bed is only a first guess and never saved without Add. It has to be tried in the field.

## For the build
- A place is saved today as door, middle or back of a bed (`js/walklog.js`, T3). Rounds 9 and later need feet along the bed; the three words are then read from the feet.
- Field beds that lie east and west have a west end and an east end.
- Listening with wind and gloves is untried.

## Real, example, assumed
- **Real:** every bed, crop, variety, row and photo, July 5, 2027, by `data.cjs` from his plan as read December 21 (places on the ground: `map-look/round-3`).
- **Example:** all finds, the guess, what was said.
- **Assumed:** House A's bed 3 is drawn as two halves, as he approved in round 12. The planner's own answer now gives each of its two varieties 40 ft in one row.
- **The ground** is the pale one of `map-look/round-4/step-2`. He has not chosen, so it follows his choice.
- **Whole farm on the phone** is gathered, not true to the map: gardens in roughly their own order, one scale, bed photos left out. Crates' greens are not from his plan.

## Weak
- The guess. If it is often wrong, the page costs one more press than the board says.
- On Whole farm the small gardens (FF Ext North, Raspberries, Cuke Tunnel) are thin: the name has to take the press too.

## Again
`node data.cjs <repository> farm-data.js` (only if the plan is read again), then `flock /tmp/chrome.lock python3 pic.py bed-finder`. `map.js` draws the beds, `draw.js` says which, `bed-finder.js` is the board. `../../../shell/feature-out/` reads `pic.py`, `map.js` and `farm-data.js` from here.

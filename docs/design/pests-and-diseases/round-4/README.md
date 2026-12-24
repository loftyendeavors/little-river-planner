# Pests and diseases, round 4: a page of places

December 24, 2026, afternoon. Drawn, **not kept**. No app code, nothing sent to a controller. Board: `pests.webp` (`.png`).

**His words on round 3, 1:15 pm, no key pressed:** "more widgets, actionable info, more visual". On round 2, December 23: "fantastic".

## Started from round 2
Round 2 beats round 3: the orange block that says the job, filled High and Medium tags, amber between green and orange. Round 3 had only two better things: Pests as a place in Houses & Fields, and wet nights named by day. Both are kept. Round 2's untried way, a picture for each threat, is now the page.

**Two laptop pages were drawn first.** The one that lost had a map of the whole farm in one card, seven photos in another and the looks in a third. The map came out as crumbs and the same threats stood in three cards. The one kept puts beds, threats and the job for a place in one card.

## What changed
- **Six place cards** hold his 13: the beds, what threatens them, what to do. High is orange, a look is amber.
- **The orange block carries the three ways** to dry House A, with cost and whether it works.
- **When it would show** (new): 3 to 5 days after each High night, worked out. Tonight's would show August 24 to 26, so Monday 23 is too early and a look on Thursday 26 is offered.
- **Radiant warns before it is saved** and offers BotaniGard, which spares the mites.
- **A calm day, June 12:** the season leads, with the beds to count.
- "The season" is a tab. Its chart is the one on the calm day.

## Real
Beds and crops on both days, from the plan (`../../map-look/round-3/src/farm.js`). Wet hours, leaf mold averages and Septoria points, House A 2026 (`../page/data.json`). Weeks and lines to act (`docs/data/pests-and-diseases/`). Sprays, hours out, days to pick, what suits what (`../page/README.md`).

## Made up, or to know
- When sachets and sprays went out, so days left and order days. All temperatures and the row of places.
- **Tonight's 12 hours is hindsight,** as in rounds 2 and 3. Gray mold's High and the Thursday look rest on it. On last night's 5 hours alone it is Medium. The planner does not forecast damp in a house.
- The 3 to 5 days is a starting figure (`threats.csv`).
- Vent and warm is suggested but not measured in House A. The bar is empty for that reason.
- Pool Garden and Front Field North have no net in the plan's notes; not asked of him.
- All 16 towers in Tower Row 2 are amber: the plan read here shows no basil standing in them on August 21, though the list of crops has basil there into September.
- Pick "Sun 6 pm" after Radiant takes 1 day as 24 hours. The label wins.
- Leaf pictures are the walk's, made with Figma AI. Downy mildew of basil and all beetles show the crop.

## Left out on purpose
What the last action did: nothing is on record to show. Alerts and learning, and the 4-week interval's minus and plus: round 2 stands. "What did you find": kept, not redrawn.

## Weak
- **The place cards other than House A are all amber,** though they mean four things: look, no reading, past the peak, in season. The words tell them apart, the color does not.
- **Round 2's list still says more in words:** why there is no rule or reading, and every other place a threat can live. That is now one press away.
- The calm day has no phone drawing.

## Parts missing
`beds` has no orange or amber (added to `TONE` in `data.js`). No towers. A strong block with one job. A card head that holds a key. `lap` can't be given its own row of places. `draw.py` did not notice a card row running past the bottom of the page.

`flock /tmp/chrome.lock python3 docs/design/parts/draw.py docs/design/pests-and-diseases/round-4/pests.js`

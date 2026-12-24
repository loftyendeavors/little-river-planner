# Fresh directions, round 1 (December 23 and 24, 2026)

His words: "Find inspiration again designs getting stale". Beds must look like the garden on the first-day card. Drawers and motion are good.
**Nothing here is agreed.** It is for him to press.

| File | What it is |
|---|---|
| `planner-press-it.html` | **The whole planner, to press through.** All pages, laptop and phone in one file (`planner/`) |
| `fresh-2-press-it.html` | The mix alone: Today, Map, Harvest |
| `fresh-2-mix.webp` | The mix on one board |
| `fresh-1-three.webp` | The same Thursday as three planners: A the farm, B the almanac, C the instrument |
| `almanac-press-it.html` | B alone, to press (kept as a source) |
| `references.md` | What was looked at outside |

Direction A's pictures on the first board are the Today part's own work, not drawn here.

## The mix
- The farm fills Today and Map. His season runs along the top by crop color; press a month to go there.
- What is pressed opens in a drawer: the crop itself, one large figure, one fact, two keys. The day's list is a drawer too.
- Left: the one thing for now. Phone: the list first, the farm one press away.

## Type: one pair
- **Bricolage Grotesque, condensed and heavy,** for figures, headings and keys from about 20 px.
- **Instrument Sans** for every other word and everything small. So the condensed face does not replace it everywhere.
- Bricolage is free to use (SIL OFL) and already in `fonts/`. At 13 px it can be read, but it is busier.
- He gave Bricolage a 3 and Instrument Sans "louder" a 4. If he dislikes it here, Instrument Sans at 75% width, bold, is the fallback.

## Real, example, assumed
- **Real:** jobs, amounts, beds, dates, forecast by crop and week, projected revenue.
- **Examples:** what is late, picked, behind, short or dry; Harbor Café; house temperatures.
- **Assumed:** the nursery is in the glass house; cucumbers come from the Cuke Tunnel; tomatoes to pick are Front Field South bed 12.
- October shows the towers open because the plan data here holds no later tower plantings, though the forecast has lettuce then.
- The large vegetables are small pictures enlarged. If this is kept, his own produce needs photographing once.

## When a feature is off
| Off | What closes up (proposed; not drawn) |
|---|---|
| Climate | The left column goes to water, then late jobs |
| Water | The next late job takes its place |
| Forecast | The season band shows planted beds by crop |
| Houses | The page leaves the top row |

## Not drawn
Nursery, Houses & fields, Crops, "Change it" and "Plant it".

## What would break
- Jobs crowd one corner of the farm: labels need a placing rule.
- A day of 14 to 25 jobs will not fit as labels; the list has to carry it.
- Pages with no place and no crop (settings, sales, records) need their own idea.

## Checks
`python3 mix/build.py` makes the page, `python3 mix/test.py [folder]` presses through it, `python3 mix/board.py` makes the board.
Last run: 0 failed. Drawers took 365 ms (laptop) and 349 ms (phone) at the slowest. Page changes: 16.7 ms a frame at the median, 33.4 at worst.
Chrome only: not tried on an iPhone, in Safari or on his own computers. The phone's months are 26 px high, under the 48 px wanted.

## The planner to press through
One day, Thursday July 8, walks through it: open the doors, pick 20 lb of cucumbers, see them on the walk, pack the order, send its invoice; press October; trade two beds; plant beans in an open bed; sow kale; confirm a price. Undo takes back every step.
- **From other parts, as they stand:** the farm, its camera, opening, trading beds and season play (`planner/map`, the Map part's round 3); drawings of Nursery, Houses, Crops, the walk, slips and shelf (`planner/family`).
- **Real:** beds, plantings, dates, open ground, forecast, prices, projected revenue. Planted beans and changed prices move the forecast and the season's total. Days and pounds for a new sowing come from his own plantings.
- **Made up:** every order, kitchen's amount, invoice and what is in the cooler; what is late, picked or behind; temperatures except the July 8 record; water in the soil; Autopilot's asks.
- **Assumed:** 72 cells a tray for kale, zinnia and cabbage; live trays sown 21 or 35 days before they leave; lettuce sheets already sown are left off the bench. Two sowings of beans follow each other by three weeks.
- **Nothing is sent** and no equipment is touched.
- **Says "not here yet":** Autopilot, Feed, Clocks, Equipment, History, the climate of House A and the glass house; Whole week, Supplies, Change benches, Print; figures to check, Seed, many crops at once, add a crop. Talking to Scout, Find, Loose ends, Kitchens and settings are not in it. Pulling a crop to repeat is on the laptop only.
- `python3 planner/build.py` builds it; `planner/walk.py [folder] laptop|phone` walks the day; `planner/keys.py laptop|phone` presses every key.

## Open choice
Keep the mix as the look for every page? **Recommended: yes,** starting with Today, Map and Harvest.

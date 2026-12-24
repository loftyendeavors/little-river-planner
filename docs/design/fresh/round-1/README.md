# Fresh directions, round 1 (December 23 and 24, 2026)

His words: "Find inspiration again designs getting stale". Beds must look like the garden on the first-day card. Drawers and motion are good.
**Nothing here is agreed.** It is for him to press.

| File | What it is |
|---|---|
| `fresh-2-press-it.html` | **The mix, to press.** Laptop and phone in one file |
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
Last run: 0 failed. In an earlier run of the same movement, drawers took 394 ms (laptop) and 377 ms (phone). Page changes: 16.7 ms a frame at the median, 33.4 at worst.
Chrome only: not tried on an iPhone, in Safari or on his own computers. The phone's months are 26 px high, under the 48 px wanted.

## Open choice
Keep the mix as the look for every page? **Recommended: yes,** starting with Today, Map and Harvest.

# Successions, from a crop (December 29, 2026)

**Waiting for an answer** in the review book, page 265. Nothing is built. The issue is #1305.

The Map plans what follows in an open bed (#1740). The older Successions page (`js/successions.js`) still starts from a crop, and it is the only page that plans towers and crates. This is that page in the look the Map now has.

**The goal:** see which crops stop before the season does, and sow so that they don't.

## The three forms

| Form | What it is | Still |
|---|---|---|
| **1, finished and advised** | The crops that run out at the left, one crop's hills at the right | `a-beans`, `a-towers`, `a-crates`, `a-added`, `a-phone` |
| 2, rough | Every crop's hills on one screen, each with its own key | `b-every-crop` |
| 3, rough | A photo card for each sowing, month by month | `c-every-sowing` |

Form 1 is advised because the page for next year's beds (`hours-and-money/round-3/`) is kept in the same form, and because one large hill has room for its weekly amounts and its beds. Form 2 has no room for either. Form 3 says when to sow but not whether it is enough.

## References

`docs/design/library/README.md` first, then the hills on the Map (`js/landchart.js`, used here unchanged), the page for next year's beds, and the tower and crate drawings of `js/towerpic.js` and `js/cratepic.js`.

## What was said of earlier rounds, and what answers it

| Said | Here |
|---|---|
| "not sure about the bar graphs, all seems unclear and half baked" | One hill chart: pale is picked already, dark is new. One sentence over it is the answer |
| "the enough more enough is quite confusing", and a crop should be easy to pick | A list with photos, those that run out first. One stepper, Sowings, which says how many days apart that makes them |
| "I often pick and make successions spatially using visible gaps in map" | Plan From A Bed at the top, and See On The Map beside the main key |
| "putting too much on one page maybe?" | One crop at a time. A sowing's date and bed open only when it is pressed |
| "more prominent data on what it would yield and when" | The amount and its dollars are the largest figure, with the days it is picked; each week's amount is under the hill |
| "I like the use of the actual tower images" and "whats contained within? how man plug trays?" | The tower stays, beside rows that say how many. An opened sowing says its rockwool sheets or trays |

## Where each part of the older page went

| Older page | Here |
|---|---|
| Tiles to choose a crop | The list; All Crops opens the rest |
| Every so many days, back to back | Sowings, which sets the days apart |
| First and last picking, last sowing | Weeks To Fill; for a crop with no gap, Start Earlier and Go On Later |
| Gardens and beds as squares | Where, by garden; one sowing's bed in its own row |
| Chart of the weeks, beds under it | The hills, their figures and the beds, towers or crates |
| Table of beds | What To Sow |
| Dates no bed takes | Said in the sentence at the top |
| Add plantings, Undo | Add Sowings, then Undo and the next crop that runs out |
| Changing a succession already kept, comparing a shorter planting, bench trays | **Not drawn** |
| An amount each week, overplanting, the variety | **Not drawn** |
| A crop that isn't in the plan yet | A key at the end of the list; its page is **not drawn** |

## Choices made while drawing

- A gap is what the planner already calls one (`emptyWeeks` in `js/succession.js`). Weeks too hot for the crop are said in words, not offered.
- It proposes the fewest sowings that fill the gap, in beds that are open. For towers it takes as many as the crop had each time.
- The keys that change a crop are never on the list, so a press there only opens it.
- On a phone the list comes first, and the figures under the hill are by month.
- Form 3 places one crop after another, so no bed is taken twice. In forms 1 and 2 each crop is worked out on its own, and again after each one is added.

## Real, made up, and not checked

- Beds, dates, amounts and prices come from the farm's plan of December 21, 2026 (`plan.js`), and the page runs the planner's own code on it.
- The farm's plan has no crates. That part runs on the made-up farm (`plan-crates.js`).
- The turnips' yield is unchecked and has no price.
- Not tried on a real phone, nor in Safari.
- The stills show a letter where the page shows the crop's photo. The photos are not kept in this repository.

Serve the repository's root and open `docs/design/successions/from-a-crop/index.html`. `?crop=radish` opens a crop, `#crates` the made-up farm, `#list` and `#weeks` the two rough forms.

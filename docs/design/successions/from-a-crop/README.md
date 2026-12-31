# Successions, from a crop (December 29, 2026)

**Kept: the drawing to build** (review book, page 265, December 29, 2026, 11:21 pm: "One more polish", with form 1 picked). The polish was done on December 30 and is what this folder now holds. Nothing is built. The issue is #1305.

The Map plans what follows in an open bed (#1740). The older Successions page (`js/successions.js`) still starts from a crop, and it is the only page that plans towers and crates. This is that page in the look the Map now has.

**The goal:** see which crops stop before the season does, and sow so that they don't.

## The three forms

| Form | What it is | Still |
|---|---|---|
| **1, kept and polished** | The crops that run out at the left, one crop's hills at the right | `a-beans`, `a-sowing-open`, `a-amount`, `a-towers`, `a-crates`, `a-added`, `a-phone` |
| 2, rough | Every crop's hills on one screen, each with its own key | `b-every-crop` |
| 3, rough | A photo card for each sowing, month by month | `c-every-sowing` |

Form 1 was advised because the page for next year's beds (`hours-and-money/round-3/`) is kept in the same form, and because one large hill has room for its weekly amounts and its beds. Form 2 has no room for either. Form 3 says when to sow but not whether it is enough.

## What the polish changed

| Rough before | Now |
|---|---|
| Small hills with empty room under them on a computer | They grow into the room there is, and are taller on a phone |
| An opened sowing used the browser's own bare menu | Its day, bed and variety in the page's own fields, listing only beds free that day |
| Lines cut or wrapped on a phone | Each sowing is a place, an amount, its picking dates and its sowing day |
| A crop with no break showed nothing to change | Next Sowings: each opens to be moved or taken out, with one Undo |
| No amount each week | Weeks To Fill holds Amount A Week; it adds sowings until the weeks reach it on average, nine at most |

A sowing that frost would take before anything is picked is no longer offered.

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
| Changing a succession already kept | Next Sowings, one sowing at a time. Moving the rest along with it is **not drawn** |
| An amount each week, the variety | Weeks To Fill, and the opened sowing |
| Bench trays | Drawn and kept: `../bench-trays/round-2/` |
| Overplanting | Amount A Week is raised; no control of its own (December 31, 2026) |
| Comparing a shorter planting | Drawn and kept: Length Of Each, `../new-crop/round-2/` |
| A crop that isn't in the plan yet | Drawn and kept: `../new-crop/round-2/` |

**Whatever is not drawn stays on the older page,** which can't be taken away until each of those has a place.

## For the build

- `model.js` holds what the page works out, on the planner's own functions. `fits` asks `conflicts` in `js/engine.js` which beds are free: a trial of every bed through `planRun` takes over a second.
- `next` puts the towers set out on one day in one sowing, whichever row they stand in. Moving a sowing moves them all, and does not yet check that its new day is free: the build must.
- `emptyWeeks` leaves out weeks too hot for the crop and breaks under three weeks, so "with no break" is said only after looking at those too (`rests`).
- Go On Later follows the engine to the last day a house can hold a crop, January 9 for a pepper in Production House B. Whether that house is worth heating then is not asked.

## Choices made while drawing

- A gap is what the planner already calls one (`emptyWeeks` in `js/succession.js`). Weeks too hot for the crop are said in words, not offered.
- It proposes the fewest sowings that fill the gap, in beds that are open. For towers it takes as many as the crop had each time.
- The keys that change a crop are never on the list, so a press there only opens it.
- On a phone the list comes first, and the figures under the hill are by month.
- Form 3 places one crop after another, so no bed is taken twice. In forms 1 and 2 each crop is worked out on its own, and again after each one is added.

## Real, made up, and not checked

- Beds, dates, amounts and prices come from the farm's plan of December 21, 2026 (`plan.js`), and the page runs the planner's own code on it.
- The farm's plan has no crates. That part runs on the made-up farm (`plan-crates.js`).
- The plan writes the carrots' unit as "bu", at $5. By its price that is a bunch and not a bushel; the page shows it as written.
- The turnips' yield is unchecked and has no price.
- Not tried on a real phone, nor in Safari.
- The stills show a letter where the page shows the crop's photo. The photos are not kept in this repository.

Serve the repository's root and open `docs/design/successions/from-a-crop/index.html`. `?crop=radish` opens a crop, `#crates` the made-up farm, `#list` and `#weeks` the two rough forms.

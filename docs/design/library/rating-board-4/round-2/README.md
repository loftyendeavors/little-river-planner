# The Map, second round

December 23, 2026, late evening. **A drawing. He has not rated it, so build nothing from here.**

**His words, 8:53 pm, on round 1:** "keep refining map concept please, needs lot of work". Of the other drawings that night: "everything else is looks awesome so far". Later also: "remember to incorporate scout and autopilot everywhere appropriate" and "remember for mobile, farmers have fat fingers". So this round changes the idea, not the finish.

| Picture | What is on it |
|---|---|
| `map-r2-1-concepts.webp` | Three concepts on his whole laptop screen (1707 x 842), whole season, with presses and costs |
| `map-r2-2-working.webp` | The recommended one at work: a day in July with the bed card, close in, open ground, planting carrots, moving Mocha, a dry bed, a season playing, revenue, in use |
| `map-r2-3-phone.webp` | The same idea on the phone, true size |

## The three concepts

| | A. The farm alone | B. Gardens as large as their names need | C. The farm, and one garden beside it (recommended) |
|---|---|---|---|
| Kind | One true map | A diagram: places kept, sizes not | True map, and one garden open like a page |
| Names read with no press | 24 of the 93 planted beds | Every bed; towers and crates by crop | All beds of one garden |
| Weak in | Reading. The rest is pointing | Showing the farm. Near two drawings he turned down (gardens as blocks, 1; bars for beds, "a bad view"). The V&A drew its museum as a diagram in 2004 and went back to a floor plan two years later | Only one garden's names at a time. In Whole season its page is close to a slice of the Timeline |

**Why C.** It is built from two things he rated 5: a small map tied to a list, and the farm beside the work. "Whole farm" folds the garden away and leaves A, so choosing C keeps A too. **What speaks against it:** if reading every bed at once matters most, B is better at that, and A and C are not close.

## What makes it calmer
- **The land** is his own ground, every shape where it was, led to one green (`land.py`). Nothing on it is lighter than an open bed.
- **Beds** wear the Timeline's colors (`fam` in `m.js` is `tl4.js`'s, unchanged): pale growing, full picking. Open ground is the palest thing on the map.
- **Garden names**: one size, level, starting at their garden's left edge, straight on the land. No halo, no box. The glass house's gardens say "Glass GH" once.
- **Gardens** are sheets of soil with one soft shadow; the houses and the tunnel are white with ribs.
- **Room round the farm:** the library, the tools and the color key left the page's sides. Two small plates and one strip remain, and the garden's page takes the right.

## What the map does today, and where it is

| Today | Here |
|---|---|
| Crop library: search, Mine / All / To place, varieties, counts | "Crops" opens it over the map (drawn in Planting carrots) |
| Color groups with counts, press one to see it alone, key | The color stands beside each crop in Crops; a pressed crop lights its beds. The ten groups themselves are to be headings in that list: not drawn |
| +, −, Fit farm | Top right |
| Labels (Off, Names, Names and call-outs), Photo, Dim photo, Edit layout, Print for the crew, Season settings, scale bar, "?" | "More". Its menu is not drawn. Photo switches between this quiet ground and today's |
| Date, arrows, calendar, week; Whole season / On this date / Projected revenue / In use; Year; Play season; curve and frosts | The strip. "Peak 88%" would show when the curve is pointed at: not drawn |
| Openings one bed at a time | "Open ground": every opening on the day, numbered on map and list |
| Press a bed, point at a bed, press a garden's name | The card; the small plate (drawn in A); the garden's page turns to it |
| Drag to plant, move, copy, trade, split; pull a planting's ends | Unchanged. A press does the same: Plant here, Move it, Copy it |
| "Planting…, 10 beds fit", list, Done | Counts on the gardens, the garden's page, its foot |
| Loose ends, Find, Undo, Saved, Scout | The bar (way B of the shell drawing, `bar.js` and `bar.css` copied from it) |

Phone: Edit layout, Labels, Photo and Season settings are not drawn. Drawing beds stays on the computer.

## Looked at, outside farming
Links only. Ideas taken, no artwork. The first five were looked at as pictures; the V&A article was read, with one of its pictures.

| Example | Taken | Where |
|---|---|---|
| [Golf hole graphics, Darren Robinson](https://www.behance.net/gallery/4404897/Golf-Course-Hole-Graphics/modules/34651293) | The ground in play is light and plain; the woods round it are dark and lower in contrast | The land against the gardens |
| [The Met's map, Applied Wayfinding](https://www.100archive.com/projects/metropolitan-museum-of-art-map-design) | Crowded rooms are drawn a second time, larger, beside the plan. Room numbers, level, at every scale | C's garden page; B |
| [Islanders](https://www.pcgamer.com/islanders-is-the-most-relaxing-strategy-game-ever/) | Land built on stands up as a plateau with one soft shadow | Garden sheets |
| [Apple's indoor maps, a photo of one](https://geoawesome.com/apple-indoor-navigation/) | Everything outside the building goes to one quiet tone | The land |
| [Intermaps ski maps](https://skimaps.intermaps.com/index_en.html) | A warning: marks all over the picture, none readable on a phone | No crop names on the phone's farm |
| [V&A, mapping the museum](https://www.vam.ac.uk/blog/projects/best-laid-plans-mapping-the-va-by-andrew-mcilwraith) | A warning about diagrams | B's cost |

Not seen: Oudolf's planting plans (the site checked for robots, so it was left), Mapbox Standard's pictures (only its text), Townscaper.

## Real, and not
- **Real:** ground, places, lengths, crops, varieties, days, photos, openings, where carrots fit on July 8 (`../farm.js`); projected revenue a bed (`money.js`, from the plan as read December 22). The live plan was not opened.
- **Worked out here:** In use (days a bed holds a crop, April 12 to November 1), beds planted on each day, counts of open beds on July 12.
- **Estimated:** where towers stand, how crates lie and which are which. Towers and crates are blank in the small maps.
- **Made up:** the dry bed, its minutes and its hour; Loose ends 3.
- **Drawn, not counted:** plants in a bed show size and stage, not the number of rows.
- Beds are drawn a fifth to a half wider than true, so a path still shows between two; lengths are true but Dahlia Garden's, a little longer. In B nothing is to scale.
- The bed card is a picture of round 11's. The phone's card is redrawn from it with the same figures.
- Dates differ on purpose: July 12 matches the bed card, July 8 has the planner's answers for carrots and openings, April 12 is before Mocha is planted.

## If it is built
Proposed, not measured on his laptop. The land is one picture (`land.webp`, 137 KB), as today. Sheets, beds, plants and shadows are drawn once into a canvas for each zoom step and then only moved and scaled, so no shadow is worked out while the map moves. Words lie over it as text, are hidden while it zooms and set again when it stops. The garden's page is ordinary HTML. The SVG filters here are for the drawing only. The map must hold its place when a garden or a card opens.

## To make one again
`python3 land.py`, then `python3 pic.py map-r2-1-concepts 1.35` (also `map-r2-2-working 1.25`, `map-r2-3-phone 1.35`). It lists words that touch, spill or are under 13 px, and phone presses under 48. `m.js` draws the farm, `parts.js` the page, `../farm.js` holds the data.

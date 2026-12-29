# Which crops and beds earn their place, round 3 (Dec 29, 2026)

**Approved** in the review book on December 29, 2026, 5:00 pm. Not built: #1762, after the 2027 season. Round 2 was sent back in the review book on December 29, 2026, 4:33 pm: "Cool concept but make chart style and colors a better visual match". So the idea, the words and the keys are round 2's, and only the picture is new.

## What did not match, and what it is now

| Round 2 | Round 3 |
|---|---|
| A dark green box, used nowhere else in the planner | The planner's own land chart (`LRFParts.land`, `js/landchart.js`), as on Successions, the Forecast and Today, with nothing changed in it |
| Bars with no scale, in the order picked | Hills by the week, with a scale, the months and each month's figures under them |
| Slate for what didn't sell | One green, as DESIGN.md asks: dark in front is what stays, pale behind it is what didn't sell. What was asked for is an open outline, as an added sowing is on Successions |
| Beds of different heights | Beds as bars under the days they are picked, as in the row "From beds" on Successions |

Two things came with it. The picture now says **when** there was too much, and pressing a bed moves the hill and Next Year's figures at once.

| Still | |
|---|---|
| `b-crop` | Beets, as the page opens |
| `b-short` | Basil, which ran out |
| `b-settled` | All seven crops settled, with kale open |
| `b-phone` | On a phone: the list, one crop, a crop settled, the end |

The stills here show a letter where the page shows the crop's photo. The photos are not kept in this repository.

## Choices made while drawing

- On a computer a bar says its bed's name, or its amount where the bars are too short for names. The bed's name, amount and first day are in its label.
- A phone lists the beds in question instead of the bars, which would be too narrow for a finger. All Beds opens the rest.
- Bars are 32 high on a computer, less than a key's 48, so that six lines of beds fit.
- A flower's hills keep slate blue, the color of flowers everywhere else.

## Made up, and not checked

- What sold, what was asked for and when it was asked for are invented. Beds, dates, amounts and prices are the made-up farm's.
- A bed's amount is spread evenly over the days it is picked.
- What a build has to settle is in `round-2/README.md`, and still stands.
- Not tried on a real phone.

`next-year.html` works when opened from a server at the repository's root; `?crop=basil` opens one crop.

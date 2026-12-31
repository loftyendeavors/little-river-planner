# Fertility on the Map shows the season and the week

**A bed fills with the share of its season's nitrogen that is on, and its color says whether it kept up week by week.** Asked for on December 31, 2026, at 10:34 am Eastern ("Maybe a combo, seeing weekly progress more important than daily"), after being offered two measures: what was due by today, or the whole season's target. The look on the Map is the one kept on December 29 (`docs/design/map-water-health/round-9/`). The combination was approved the same morning at 10:39 ("great, do a polish on that please, could look better"), and polished once (`round-10/`).

**It replaces** the drawing's percent, which was made up and measured the soil against all the crop still needs. A farm that feeds at every watering puts nitrogen on as the crop takes it up, so by that measure a bed fed exactly on schedule would stand near empty and orange for most of the season.

**It ends the wait** for soil tests in `docs/product/map.md` and `docs/ROADMAP.md`: the targets by crop (`2026-12-30-nitrogen-targets-by-crop.md`) already leave out what the soil gives.

## When each crop's nitrogen is due

The share given at planting lasts evenly until the next feeding is due. The rest is due evenly to the last pick, as drip gives it.

| Crop | At planting | It lasts until |
|---|---|---|
| Tomatoes under cover | 70 lb of 300 | week 4, then 11 lb an acre a week |
| Tomatoes outside | 100 of 160 | week 4 |
| Peppers | 50 of 140 | week 3 |
| Eggplant | 50 of 90 | week 4 |
| Cabbage, kale | 100 of 160 | week 4 |
| Lettuce | 60 of 100 | week 4 |
| Onions | 90 of 140 | week 5 |
| Carrots | 50 of 90 | week 6 |
| Dahlias | 45 of 90 | week 8 |
| Basil | 100 of 120 | the first cutting |
| Parsley | 65 of 160 | the first cutting |
| Potatoes, cucumbers, radishes, turnips, beans, other cut flowers, raspberries | all of it, evenly over the crop's life | |

The last row holds the crops whose source names a stage of growth without a week, or puts everything on at planting. What the grower raises by hand is due over the picking; for tomatoes under cover it follows at the same 11 lb a week.

**Claude's choices, not answered one by one:**

- The week runs from Monday to Sunday. What was due by last Sunday holds all week, and what is fed since then counts at once.
- The opened card shows the last four weeks, this one and the next two.
- Orange under half of what is due, "Low" under four fifths, and neither for less than 10 lb an acre.
- No orange in a crop's last two weeks.
- The color goes by nitrogen alone. Only tomatoes under cover have a potassium target, and that one is provisional until a soil test.
- The key on the opened card says "Open Feed" and opens Feed. The drawing's "Plan a Feed" has no page to open yet.
- A bed with two crops shows the one further behind.
- A crop that stays in the ground is measured in the year it is planted only, since its target is for that year.

The sources are in `js/croptargets.js`; the rule is in `docs/product/map.md`.

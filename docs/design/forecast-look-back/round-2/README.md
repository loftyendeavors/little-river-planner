# How good was the forecast?, round 2: bars (Dec 30, 2026)

Kept on December 30, 2026 ("Keep it in bars"), and built without its two keys (`docs/decisions/2026-12-30-look-back-at-the-forecast.md`). Round 1 was sent back on December 29, 2026, 11:20 pm, "Rethink this": "Shouldn't this be with a bar graph? It can be stylized and attractive". Of its three forms the one picked was "The season as hills, one crop at a time". So the goal and the form stay, one crop's season at a time, and the drawing starts over as bars.

**Why bars are right here.** A picking belongs to one week, and nothing lies between two of them. A hill draws a slope where there is none. A bar also shows both amounts as one thing: how full it is.

| Still | What it shows |
|---|---|
| `a-seven`, `a-two` | Cucumbers against the forecast of seven and of two weeks before |
| `a-yield`, `a-over` | A crop that gave less than forecast at every distance, and one that gave more |
| `a-phone` | The list, a crop at two distances, and a yield that is off |

## What changed since round 1

1. **The chart.** A bar for each week. The white bar is what was forecast, it fills with what was picked, and the dark part is what sold. Where more came than was forecast, a white line in the bar marks the forecast. Months stand a little apart.
2. **The seven distances** are bars too, each filled to its share of good weeks. Dark ones can be relied on. Pressing one makes the white bars grow or shrink; nothing else moves.
3. **The table of three rows is gone.** The amount picked stands in the foot of its bar, the season's three sums are the key, and the week that is pressed says the rest.

The deep green, the fine lines under a bar's top and the pale ground are those of the planner's hills, so the two kinds of chart belong together.

## Made up, and not checked

- Data and rules are round 1's (`../round-1/data.js`, `rules.js`): everything forecast, picked and sold is invented, and so is the count of 48 crops.
- Not tried on a real phone, in Safari, or with a screen reader.

## What a build has to settle

What round 1's README lists still stands. New with the bars:

- `DESIGN.md` ("Charts") says that a season is drawn as hills. If this is kept, it needs a line: amounts that belong to one week each, set against another amount, are bars. The bars then become a part of their own beside `LRFParts.land`.
- On a phone a season of 27 weeks makes bars about 11 wide, without figures; the pressed week carries them. They are stepped by a slider that covers the whole chart, so no bar has to be hit exactly.

## Files

`bars.html` works when opened from a server at the repository's root: `?crop=beets` opens a crop, `?lead=2` a distance. The rest of the page's styles are round 1's `look.css`. `shots.cjs` takes the stills, `try.cjs` presses what can be pressed. The crop photos are not in the repository, so a letter stands in their place here. It shows the look and is not the code to build.

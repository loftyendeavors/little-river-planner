# How good was the forecast?, round 1 (Dec 29, 2026)

**Sent back** on December 29, 2026, 11:20 pm: "Shouldn't this be with a bar graph? It can be stylized and attractive". See `round-2`. **The goal, in a grower's words:** "How many weeks ahead can I promise a kitchen this crop and be right?" The planner has kept what the Forecast said each week since December 29, 2026 (#1701); this is the page that reads it.

**One example.** Seven weeks before, the Forecast promised 1,582 lb of cucumbers over the season and 1,316 lb were picked: 13 of 25 weeks were good. Two weeks before, 24 of 25 were. So: promise cucumbers two weeks ahead.

| Form | Still | What it is |
|---|---|---|
| **A. The season as hills** (recommended, finished) | `a-seven`, `a-two`, `a-yield`, `a-over`, `a-early`, `a-phone` | One crop at a time. The open line is what was forecast, the pale hill what was picked, the dark hill what sold. A strip of seven cells moves the line from seven weeks before to one |
| B. Every crop's reach (rough) | `b-bars` | A bar for each crop, as long as the weeks ahead it can be promised |
| C. One week (rough) | `c-week` | Every crop picked in a week, against its forecast four weeks before |

A says what to do and shows why. B is quicker to read but shows no season, and nothing of what was picked. C tells a grower what the harvest sheet already told them that week.

From the library: the Cold ground chart (`LRFParts.land`, the planner's own hills), and the page "How many beds of each crop next year" (`hours-and-money/round-3`), whose list, card and keys it shares.

## The rules it uses

- A week is **good** when what was picked came to at least 85% of its forecast, the same 15% that Picked already uses.
- A crop **can be promised** as far ahead as at least 80% of its weeks were good, at that distance and at every nearer one.
- A crop off by 15% or more, to the same side, at every distance has a **wrong yield**, not a hard season. Its key leads to the planner's question about using your own yields (#1605).
- A week under 2 of its unit, forecast and picked, is left out. So is a week the plan wasn't opened in, which has no record.

## Made up, and not checked

- Everything forecast, picked and sold is invented, from the made-up farm's plan (`make-data.cjs`). The count, 43 of 48 crops, is written in by hand. It says nothing about a real farm.
- The record holds a week and the **seven** after it, so the farthest distance is seven weeks before, not the eight that #1701 speaks of.
- Not tried on a real phone, in Safari, or with a screen reader.

## What a build has to settle

- **"Promise 2 Weeks Ahead" is a new saved choice** (T3): before that distance a kitchen would see "likely" and no amount. "Leave It" is saved too, or the page asks again.
- A short week can also mean that nobody bought. The page can't tell yet; the record of what kitchens asked for (#1761) could.
- How many weeks a crop needs before the page advises anything. `a-early` says three.
- Two varieties of one crop: whether they are read together, as here, or apart.

## Files

`look-back.html` works when opened from a server at the repository's root: `?crop=beets` opens a crop, `?lead=2` a distance, `?early` the first season. `rough.html?form=bars` and `?form=week` are the rough forms. `rules.js` holds the rules above, `shots.cjs` takes the stills, `try.cjs` presses what can be pressed. The crop photos are not in the repository, so a letter stands in their place here. It shows the look and is not the code to build.

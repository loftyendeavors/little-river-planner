# Start next year's plan, round 2 (Dec 31, 2026)

One question at a time, the form picked from [round 1](../round-1/README.md) on December 31, 2026, drawn in full (#1763). **Not kept yet.** It uses the page kept for a failed planting: the same window, choices, keys and last page (`css/page-fail.css`).

**The pictures and `data.js` are not here.** They show the whole farm from above and what stands in each bed, and drawings of the farm's land stay out of this public repository. They are kept with the farm's own files.

| Still, on a computer and a phone | Shows |
|---|---|
| `years` | Year on Your farm is a door, no longer a field to type in. It opens the years, with Start 2028 |
| `1` | What comes along: every planting, or only the farm |
| `2`, `2-keep` | The Front Fields trade places, or not. Each answer shows its beds |
| `3` | Pool Garden moves up a row, or not |
| `done` | What was started, with Undo |
| `years-after`, `look-back` | Both years, and a finished one opened to look at |

## What changed from round 1
| Roughest there | Now |
|---|---|
| One question settled 68 beds without showing one | Each question is about one piece of ground, and each answer shows its beds, with repeats in gold |
| Words and bare numbers, and half a phone left empty | The farm and its crops in photos, every number with its word |
| A last page with six rows to read before starting | Gone. The last question starts the year, and the page after says what was done, with Undo |

"The Crops Only" is left out. It leaves 593 plantings to be placed by hand, and how many beds of each crop has its own page (#1762).

## How it asks
- A garden is asked about only where one move ends five or more repeats: here the Front Fields, 18, and Pool Garden, 12. Another farm may have more questions or none. The number is a choice made for this drawing.
- A move is a trade of two gardens with the same number of beds of the same size, or every crop a row on inside one garden. The beds hold what they held, on the same days, so no bed is booked twice.
- 68 beds repeat if nothing moves, 50 after the trade, 38 after both. The 38 are left as they are: they include House A, the dahlias and other flowers.
- Undo takes the whole start back. 2027 is never written to.
- In the fall both years take changes, because 2027 is still being picked. From January 1, 2027 only opens to look at: the strip stands over every page, and the keys that plant or move are gone.
- Plantings left out on the page of #1762 don't come along, and an added bed looks for open ground. Nothing is answered there yet, so neither is drawn.

## Not checked
- The two moves were compared by plant family and bed size, not run through the planner's engine. Drip lines, irrigation zones, trellis, sun and soil were not compared. Moved up a row, the cucumbers go from the top row to the bottom one.
- "Repeats" looks one year back only. Six of the 68 are crops with no family in Crop Figures.
- 29 plantings wait a week more whatever is answered in the drawing; leaving a garden open may lower it.
- The plan was read on the owner's laptop, whose copy may be older than the cloud's.
- The page behind belongs to the made-up farm. Its money is hidden.
- Not tried on a real phone or in Safari.

`APP=<app folder of tests/setup.sh> DATA=<round 1's data.js> node shots.cjs <folder>` makes the stills; `page.js` answers to presses. The crop photos are not in the repository, so a letter stands in their place.

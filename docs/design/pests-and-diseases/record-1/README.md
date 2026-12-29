# Writing down a look, a spray or a release, round 1

Drawn December 29, 2026, for #1551, the first step of the Pests page (#1307). **Kept:** approved in the review book on December 29, 2026, 7:36 am.

The page kept on December 25 has a key, "Log a spray or release", and a tab, "Releases and sprays". What opens behind them was not drawn in the new look. This round draws it, on a phone and a computer.

## The goal
Standing in the row, a grower writes down in a few presses what was seen, sprayed or released, and on which beds. The planner then says at once what follows: how long to keep out, when to pick, when the next sachets are due and when to order them.

**One example.** House A is sprayed with OSO from 8:55 to 9:25 am. Its label says 4 hours, so the house says "Keep Out Until 1:25 pm" on Pests and on Today. Its label has no wait before picking, so the harvest list doesn't change.

## The pictures
| Still | Shows |
|---|---|
| 1 | Pests on a phone: keep out, what to do today, what was done by day. Beside it, Write Down: Looked, Sprayed, Released |
| 2 | A spray: the place, what was used with its hours and days, then the beds, the times, what for, how much and who |
| 3 | A release with the next hang day and order day. A look: press what you see, or Nothing There |
| 4 | What it says at once: Harvest, the bed's card, Today |
| 5 to 7 | The computer: a season for every place, the record as a list, and a spray in its window |

`draw.js` and `draw.css` are laid over the running planner; `shots.cjs` takes the stills at 390, 1280 and 1707 wide.

## How it works
- **A look that finds nothing is written down too.** It is one press, and it is what later tells a quiet week from a week nobody looked.
- **Keep out runs from the end of the spray,** to pick from the day after the wait on the label.
- **Orange only for a rule that holds now:** keep out, or do not pick yet.
- **A product its label rules out for the crop and place is not offered,** and the list says so.
- **Hung and Ordered** are one press each on Pests and tick the same job on Today.
- **Print The Record** is the list on paper.

## Where the record goes
Three new kinds of record in the saved plan: a look, a spray and a release. Each holds its beds by id, the day, who, and its own figures. A spray keeps the hours and days it was given on the day, so a label corrected later never changes an old record. That makes the build Tier 3, in a pull request of its own before any page.

## Made up, and not checked
- The farm, its beds and every entry are made up.
- The hours and days are from the sources in `../page/README.md`. They are read off the grower's own jugs before the build. Radiant shows 1 day on field lettuce and no figure for a greenhouse, where no current label was found.
- Four weeks for a sachet and 7 days to order are starting figures, the grower's to change.
- Not tried on a real phone, without a signal, or with a long list of products.
- Not drawn: entering a new product's label, changing or removing an entry, the printed page, choosing several places at once.
- The switches in the forms are the planner's own part, 40 high inside a bar 48 high.

## Recommendation
Keep it, with the record itself built first and the page after.

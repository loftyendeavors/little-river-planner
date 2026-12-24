# A new farm, the whole walk, on the shared parts (round 3, December 24, 2026)
A drawing, not a build. Copies `../round-2/walk.webp`, which he kept. Look at `walk.webp`.

- **The bar, "What do you grow?" and "Are these right?"** are the crop library's own, read live from `../round-3/library.js`. **That step is not kept yet.** If it changes, draw this again.
- **The land and the empty garden** are round 2's own drawing (`../round-2/src/parts.js`), **the planted beds** the Map's `bed.js` of step 1, round 9, both loaded, not redrawn, with their own colors. Only the letters on the beds changed: 20 for the crop (was 18), 15 for the variety (was 14).
- The photos are the library's, so a crop has one photo through the whole walk.

## Not on the new page
| Gone | Why |
|---|---|
| "Saved" on Today | The parts' rule |
| "Before: 8 screens, 8 presses" | Round 1, which this replaced |
| Blue numbers | Nothing moved. Their words stand under each page |
| Steps 4 and 5: Scout's line, "Paste a list", "Seed packets", "Add a variety", "Open" for price | As the crop library's round 3 has them: Scout in the bar, "Say them", "Say a change". Back is missing on step 4 there |
| Today's four words in the bar | Now the planner's six, as on every page |

## Changed a little
- Scout stands in the bar on every step, as in the library, and her line keeps Silence. Silenced, the line goes and the bar says so.
- The picture is 1102 wide, was 1127 (the grid of 12). The garden is drawn at the same scale.
- "How much there is to pick" is the library's chart: the week with nothing is an orange box.

## Real and made up
As in `../round-2/README.md`. Figures checked again: 12 beds of 30 in and 11 paths of 18 in are 46 ft 6 in; 1,500 sq ft; May 12 to Oct 4 is 145 days; the dates' weekdays.

## Weak
- Steps 4 and 5 have a head above the cards; the others ask inside the card. Making them alike is a choice, so it was left.
- **Beds change place between steps:** the crop library puts radishes in bed 11 and carrots in 3 and 4; the first plan has radishes in 3 (open by June 22) and carrots in 4 and 5. Which order the planner uses is a choice, so both were left.
- "Six questions" on the first screen, and five words in the bar: left as kept.
- The nine screens are small (0.41); only the garden and the first plan are at true size.

## Parts missed
The land (`land`, `plot`), a planted bed with its rows (the part `beds` has none), a wide pair of keys (`kr2`), a wide `seg`, an address field (`inp`), the phone's Back, Silence and Later with the progress line.

## Again
`flock /tmp/chrome.lock python3 docs/design/parts/draw.py docs/design/scout-setup/round-3-walk/walk.js 1`

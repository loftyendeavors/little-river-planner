# Moving a kept page onto the parts (December 24, 2026)

**Out of use since December 24, 2:30 pm** (`HOW-WE-DRAW.md`, 8). The 12 copies made from it are trials; the pages he kept stand.

Joshua Schiff, grower at Little River Farm, **kept** these pages. They are only to look like the rest of the planner now. **No new idea.** Read `README.md` here, "How" and "What good is" in `BRIEF-round-2.md`, your page's own README and source, and his words on it in `../review-book-2/answers.md`. Look at `example/crops.webp`, `example/parts-sheet.webp` and your kept board at full size first.

## What stays, what changes
| Stays, exactly | Changes |
|---|---|
| What the page shows, in which order, and where it stands | The frame: `lap`, `bar`, `places`, `head`, `phone`, `phead` |
| Every figure, name, photo, key and word on a key | Letter sizes, corners, gaps, colors: the parts' own |
| The main picture (tower, crate, tray, insect, Dosatron, tour marker, planting drawing), at least as large and as sharp | Keys, tags, lists, cards, steppers: `k`, `tag`, `list`, `card`, `step` |
| Every state the board had | "Saved" leaves the bar (while all is well it says nothing). The bar's words are Today, Plan, Nursery, Houses & Fields, Harvest, Crops |

- Reuse the page's own picture code or image files. Never draw a picture again if the old one can be used. A picture may keep its own colors (a photo, a tray's crop colors, a Dosatron's blue): `draw.py` refuses color codes it doesn't know, so load such a picture as a file or through `//use`, and say so in the README. Don't use that to slip a letter size, corner or color of the page past the check.
- Color works as in the README's table. A page that had color keeps it.
- If the parts would make something worse than on the kept board, keep it as it was, and name it. He said of the last round: "there was some degardation in quality from some of the last draws". That must not happen here.
- A fault you find (a word cut, figures that don't add up, a wrong count): mend a plain slip and name it. Anything that is a choice: leave it as it was and report it.
- Facts he has given since, only where your page shows them: tomatoes never go in the cooler; the ends of a field bed are the north end and the south end.

## The board
`board(title, lead, ...)`: the laptop page at true size with the phone beside it, then the states, then "The page you kept", the old one at half size, last. No blue numbers except on something that visibly moved. No question to him. At most 5000 tall. One gray line at the foot says what is made up, as before.

## Before you report
1. `flock /tmp/chrome.lock python3 docs/design/parts/draw.py <page>.js 1.12` says `clean`.
2. Each finished page looked at at true size (`--page`), in pieces of about 1200 x 850, twice at least.
3. New above old at one width: nothing lost, nothing smaller that he reads, nothing duller. **Write the list of everything on the old board that is not on the new one, with the reason.** Best it is empty but for "Saved".
4. A test that could not be run is said as not run.

## Files and limits
- Only in the new folder you are given: `<page>.js`, `<page>.css` for placing only, `<page>.png` (under 3 MB) and `.webp`, a short `README.md` (which board it copies, what is not on it and why, parts missed, how to draw it again).
- Write temporary files under `/tmp/<your page>/`. Do not commit, push, switch branches, edit `parts/` or another folder, open his live plan or a live page, write to him, or start other agents.
- One browser at a time, always through `flock /tmp/chrome.lock`.
- Report in under 200 words for all your pages: paths, `clean` or not, what is not on the new page and why, faults found, the weakest thing on each, parts missed.

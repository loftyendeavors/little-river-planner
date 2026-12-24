# The field sheet, on the shared parts (round 6, December 24, 2026)
A drawing, not a build. Copies `../round-5/field-sheet.webp`, which he kept. `field-sheet.webp` is the board, `field-sheets.pdf` the ten pages to print (June 15, May 11, March 29, November 1).

It is round 5's own code, loaded and changed only in the places listed at the top of `field-sheet.js`. Same pages, words, figures, places and planting drawings. No notes section, no x's. Still black and gray.

## What follows the parts
- **Letters:** the parts' steps in points (9.75, 11.25, 12, 15, 22.5), regular and 600. None is smaller than it printed before; most are a little larger (garden names 14 to 15, how many 14 to 15, measures 14 to 15, the foot 9 to 9.75).
- **Lines** 0.75, 1.125, 1.5, 2.25 pt. **Corners** 9 pt on the soil, round ends on the beds, as on the Map.
- **Color version:** the soil and quiet sand of `beds`, his green for today's beds, the two greens for rows. Beds that are not today's were white, which now means open.

## Left as it was, because the parts would make it worse to read
- 38 pt for the day, 16 for rows and plants apart, 12.5 for the job: the next step down is smaller, the next one up does not fit.
- Bold 700 on the figures to plant by, the measures and white numbers on black. 600 is thinner.
- In a row of 15 beds the numbers stay 10 and 11.5. At 11.25 they touched the bed's edge (tried).

## Not on the new board
| Gone | Why |
|---|---|
| "Before" pages of round 4 | Replaced by the page he kept |
| Blue numbers; "No notes section", "No x's" as notes | Nothing moved; they told what had changed then |
| The question on rows of bok choy, turnips and kale, with its suggestion | Not answered, and not to be asked again. The line to write on stays |

## Checked
`print.py` runs round 5's own check on 17 pages: nothing cut, touching or outside the paper. `draw.py` says clean, but it can't see into the sheets; they stand apart so the board's letters don't mix with theirs. Old and new pages compared side by side. **Not run:** a real printer, reading at arm's length in a bed.

## Weak
As in round 5: May 11 is tight (22.7 pt a line), and in a bed lying east to west the sheet doesn't say which end is 0 ft. In color the quiet beds stand out less from the soil than white did; their numbers are as dark.

## Parts missed
Everything for paper: the sheet's head, list, garden drawing, bed's end with measures.

## Again
```
flock /tmp/chrome.lock python3 docs/design/print-outs/round-6/print.py
flock /tmp/chrome.lock python3 docs/design/parts/draw.py docs/design/print-outs/round-6/field-sheet.js 1
```

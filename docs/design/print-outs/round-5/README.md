# Print-outs, round 5: the Field sheet

December 24, 2026. Design only, waiting for his word. `field-sheet.png` (and `.webp`) is the board, `field-sheets.pdf` the pages to print: June 15 (2), May 11 (3), March 29 (4), November 1 (1).

His words on round 4: "Big improvement, just watch padding and spacing, remove notes section and enhance the way you show crop spacing and planting map. I like the way the beds are represented generally, but watch alignment. its the x's i dont love. watch padding".

## What changed
- **The list:** Bed, Rows, Plants apart, Crop and job, How many, Done. One line a bed, every line of a page one height, the garden's name once above its beds. No notes section.
- **Only to clear:** beds of one garden and one crop share a line and a box, because nothing is measured.
- **Gardens:** two across, level, each row of cells one height. Towers are a strip below. On the fullest day the strip goes, so the lines keep their height; the list still says the tower.
- **Page two, the spacings:** each spacing of the day once, with the beds it is for. The bed's end from above, to scale: rows as plain bands, three plant marks a row, measures outside the bed.
- **A bed with several varieties:** the whole bed to scale, each variety a stretch with its feet at both ends, its name level with its middle; the bed's end close up beside it.
- **Folded in half:** on page one the fold falls on a line of the table where there is room for it; on the spacing page between the upper and lower drawings.

## Ways tried for the drawing (`ways.js`, looked at on a page at true size)
1. Every plant with its room around it: circles by the dozen, the x's again.
2. A tape across the bed: quick to read off, but says nothing along the row and looks fussy.
3. The whole bed to scale, spacing in words: calm, but a row is 3 mm from the next; nothing to measure from. Kept for beds with several varieties, beside 4.
4. **Kept:** the bed's end, measures outside.

## Real, worked out, made up
- **Real:** his plan of December 21, read from `../round-4/data`. Tomatoes at 20 in where 48 does not fit: his word of December 24, set in `gapOf`, not yet in the live plan. 44 ports a tower.
- **Worked out, not in the plan:** rows centered in the bed (so the distance from the edge); the first plant half a space from the end, or from where a variety starts. It agrees with the plan's counts (20 ft at 16 in is 15 a row). His to correct.
- **Made up:** which varieties share towers 3 to 5 on May 6 and what stands in the crates on March 1 (examples of `../../towers-crates/round-2`). Crates are drawn 2 in apart, which he has not answered yet. The September 13 page holds the bok choy only, not the whole day; its 150 plants are worked out (5 rows, 20 ft, 8 in).

## A line to write on
Bok choy Front Field North 6, turnips Cuke Tunnel 2, kale Berry Patch 2 and 3. The board asks him how many rows he plants and suggests one row less. The drawing there spreads the rows evenly only as a picture.

## Checked
Black dots only at 150 an inch: all letters and figures read, light and dark rows part, in the black and in the color version. Smallest letter: 11 pt on the list, 10 in the garden drawing (9.5 there at the smallest), 9 in the foot. No words cut or touching (`build.py` reports it). Not tried on a real printer.

## Weak
1. May 11 has 14 beds and five gardens: lines are 22.7 pt there against 30 on a light day.
2. Onions stand 1 in from the bed's edge by the plan's figures (5 rows, 10 in, 42 in bed). It fits, but only just.
3. "Left row" and "Right row" are as seen from the 0 ft end. In a bed lying east to west (Glass GH Garden South 1) the sheet does not say which end that is; the plan does not either.
4. On March 29 the lower half of page one is empty.

## Again
```
flock /tmp/chrome.lock python3 build.py
flock /tmp/chrome.lock python3 build.py 'odd(H);shared(H)' /tmp/odd.pdf --js board-pages.js
flock /tmp/chrome.lock python3 build.py 'field(H,D["2027-06-15"])' /tmp/col.pdf color
flock /tmp/chrome.lock python3 board.py /tmp
```

## Seen while checking (main chat)
House A bed 1: each of the six varieties has 6 ft 8 in of bed. At 16 in. in two rows that holds 10 plants; the plan has 8 of each, so 12 more would fit in the bed. His to decide; nothing changed.

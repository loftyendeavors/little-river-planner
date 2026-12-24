# Print-outs, round 3: the Field sheet

December 23, 2026. Design only. He approved the print-outs at 10:03 pm. His polish, 10:20 pm: "in the print outs the garden dont have to appear at the same angles they do on the map they be arranged more tidely in a grid or bento and next to the table on the bottom a header of some sort indicating that the number bubble indicates the bed and increasing alignment along with a quick polish would be good".

`print-sheets-sample.pdf` (black) and `print-sheets-color.pdf`: all eight pages. `print-r3-field.png`: Field before and after at true size. Rounds 1 and 2 hold the rest; where this round differs, it stands.

## Field

- **Where:** every garden a level tile, one bed 11 points wide, beds upright with their numbers. Long beds (40 ft and more) at one height, short ones at another. Lengths are not to scale, so the scale bar and the north arrow are gone.
- **Order:** fields with long beds, fields with short beds and crates, then houses and towers; west to east in each row. Gardens with work have bold names. If a row is too full, a garden without work is left out and the heading says how many.
- **The list:** a header row (Where; Garden and bed; Job; Amount; From, sown; Done), repeated on a second page. Two towers with the same variety and sheet share a line.
- **A bed with several varieties** is drawn from the Job column to the tick boxes; its spacing is written in the drawing.

## The other sheets

Sow: what to bring in one row, the seed list on the trays' two columns. Nursery: the second column starts at the page's middle everywhere. Pick and pack: amounts right-aligned, units left. Slips the same.

## Building

`python3 build.py`, then `python3 build.py "" print-sheets-color.pdf color`, then `python3 board.py`. The black file is saved as 600 dpi pictures (its fine patterns make a 48 MB vector file) and the script stops if it passes 5 MB.

Figures are the made-up farm's; the kitchens' orders are made up. Tested besides: August 1 (runs to two pages) and towers and crates off. Not tested: a real printer; a farm with more gardens than fit.

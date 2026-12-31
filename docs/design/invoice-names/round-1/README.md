# Invoice names, round 1: three rough forms (#348)

Drawn December 31, 2026. **The owner picked A, The Invoice First, the same day; it is drawn in full in `../round-2`.** Nothing here is built, and nothing was made or changed in QuickBooks.

**The goal, in the grower's words.** A kitchen opens an invoice and reads what it bought, one crop to a line, without the farm's own notes in it. Before the planner makes those names in QuickBooks, the grower sees them and can change one.

**One example.** Twelve heads of the lettuce Sable Sprite at 2.75. Today the line reads "Vegetables", with "Lettuce · Sable Sprite · head" under it. From now on it reads **Lettuce (head)**, with "Sable Sprite" under it, then 12, 2.75, $33.00.

## The line, the same in all three forms

- The crop, then its unit in brackets: `Lettuce (head)`, `Cucumbers (lb)`.
- The variety goes under it, only where the order names one.
- **A crop's name in the plan can't always be used as it is.** Some carry a note to the grower in brackets, and would print as "Cucumber (trellised) (lb)" or "Blackberry (perennial stand) (lb)". On the made-up farm that is 7 of 51 names. The drawing leaves the note off, or turns it into a word where two crops need telling apart ("Snack cucumbers", "Bush tomatoes"). These 7 are the ones the grower is asked to look at.

## The forms

| On the boards | What it is | Good | Bad |
|---|---|---|---|
| **A. The Invoice First** (`INV.show(2)`), recommended | The same order as it reads today and from now on, then the 7 names to look at | Shows what a kitchen will read; the shortest check | The other 44 names are one press away |
| **B. One List** (`INV.show(1)`) | Every name in one list, a short invoice beside it | Nothing is hidden | 51 rows, most with nothing to decide |
| **C. Photos** (`INV.show(3)`) | A photo for each crop, the 7 first | Quickest to know a crop by | One line of the invoice only; the longest page on a phone |

In every form a name is pressed and typed over where it stands, and one key makes the items. Only the name can be typed: the unit stays the plan's.

## Files

`data.js` holds the names and the order, `draw.js` and `draw.css` lay the page over the planner's own Invoices page, `shots.py` takes the stills and `boards.py` sets them side by side. `stills/` holds the two boards and form A's other states. The crop photos are cut from earlier rounds in this folder.

## Made up, or not checked

- The farm is the made-up test farm. The kitchen, the order and its prices are made up.
- The photos are small and a little soft. Celeriac's shows the leaves, not the root, and most flowers have none and show a letter.
- Looked at in Chrome at 390, 1280 and 1440 wide. Not tried on a real phone, in Safari or with a screen reader.
- The back key does nothing in the drawing.

## What the build has to settle

- **The second time it runs:** a crop added since, a name changed in QuickBooks by hand, and an item already there under the same name. The drawing shows the first time only.
- **The account and the tax setting** are copied from the general item each new one replaces, as decided on #348. They are not on the page.
- **No price is kept on an item.** Each kitchen's price is already on its line.
- **The planner's key** (`crop|unit`) goes in the item's SKU. If the farm's invoice form shows that column, it has to be turned off in QuickBooks, or a kitchen would see it.
- **The unit is in the name** because a units setting could be confirmed only for other editions of QuickBooks. Look again before building; the name works either way.
- **Whoever else works in the books** is told before the key is pressed.

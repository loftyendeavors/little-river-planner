# What sold last year, beside this year's plan, round 2 (December 31, 2026)

**Kept** December 31, 2026, 12:22 pm. The form picked in `../round-1/`, a row for each crop, drawn in full (#347). `sold.html` opens by itself and works: `?crop=Beets` opens a crop.

| Still | What it shows |
|---|---|
| `laptop` | The list, and Basil open beside it |
| `phone-list`, `phone-crop` | On a phone the crop is a page of its own, with Back |
| `new-crop` | A crop with no last year |
| `not-compared` | A crop left out of the comparison |

## What changed since round 1

1. **One crop is open beside the list.** The rows were wide and half empty.
2. **A row carries its bars and the difference, nothing else.** The other figures stand on the open crop: its months, and who bought it.
3. **Crop photos,** small in a row and large on the open crop. They are not in the repository, so a letter stands in their place here.

## Made up, and not checked

- The plan is the made-up farm's, through the planner's engine (`make-data.cjs`). Every sale and every kitchen is invented.
- "Send Kitchens These Five" does nothing in the drawing.
- `try.cjs` presses through it at 1440 and 393 wide in Chromium. Not tried on a real phone, in Safari or with a screen reader.

## What a build has to settle

- **Sales have to be in the plan first.** `js/sales.js` keeps the records; nothing reads the invoices yet, and 2026's product names have no table to the planner's crops. Until both are there the page has nothing to show, and it needs words for that.
- **"Don't Compare With Last Year"** is a choice kept in the plan (T3).
- **A sale has a customer's number, not a name.** Who bought it needs the kitchens' names beside those numbers.
- **"Send Kitchens"** should open the list to send that the Forecast already has, with these crops chosen, and send nothing by itself.
- **Some crop photos have white sides,** which show once a photo is wider than square.
- **On a laptop the list is taller than the screen** (about 1,190 at 1440 wide).

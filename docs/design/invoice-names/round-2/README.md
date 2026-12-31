# Invoice names, round 2: the invoice first, drawn in full (#348)

Drawn December 31, 2026, from the form the owner picked that day (`../round-1`, A). **Not kept yet: it waits for "keep it".** Nothing here is built, and nothing was made or changed in QuickBooks.

**The goal, in the grower's words.** A kitchen opens an invoice and reads what it bought, one crop to a line. Before the planner makes those names in QuickBooks, the grower sees them on an invoice and changes any that read wrong.

## What it does

| Still | What it shows |
|---|---|
| `invoice-names-phone.webp` | The way in, the invoice, changing a name, and the page later in the season |
| `invoice-names-laptop.webp` | The page, changing a name, what is asked before anything is made, and later in the season |

- **The way in** stands above the invoices while there is something to check. After that it is a quiet key under them.
- **The same order twice,** as it reads today and as it will. A phone turns between the two.
- **7 Names To Look At** are the ones whose name in the plan has a note in brackets. See All 51 opens every name by group.
- **A name is typed over where it stands,** in the list or on the invoice itself, and the invoice follows letter by letter. The unit stays the plan's. A name another crop has, with the same unit, can't be saved. A colon is not taken, because QuickBooks would make a sub-item of it.
- **One key makes the items, and asks once:** how many follow each general item's account and tax, that past invoices stay as they are, and that anyone else in the books is told first.
- **If QuickBooks stops answering,** the page says how many are made, and the key makes the others.
- **Later,** a new crop and a name somebody changed in QuickBooks stand first. A new crop is billed as Vegetables until its item is made, so no invoice waits. For a changed name the grower keeps theirs or puts the planner's back.

## The three roughest things in round 1, and now

1. The invoice and the names had nothing to do with each other. Now the line lights and changes as its name is typed, and it can be pressed itself.
2. On a phone the names and the key were far down the page. Both now stand at the foot of the screen.
3. All 51 names showed eight at a time in a small box. They now have the page, by group, in two columns on a laptop.

## Files

`data.js` holds the names and the order; `draw.js` and `draw.css` lay the page over the planner's own Invoices page; `shots.py` takes the stills, `boards.py` sets them on two boards, and `alone.py` writes one page of its own that can be pressed. `photos/` is cut from earlier rounds in this folder.

## Made up, or not checked

- The farm is the made-up test farm. The kitchens, orders and prices are made up, and so is every answer of QuickBooks.
- Looked at in Chrome at 390, 1280 and 1440 wide, and pressed through at 390 and 1440 from the way in to "Keep Cukes". Not tried on a real phone, in Safari or with a screen reader.
- Celeriac's photo shows celery. Four flowers have no photo and show a letter.

## What the build has to settle

- **Does a new name change invoices already made?** Answers on Intuit's own site disagree. Rename an item in the practice company and open an old invoice before "Put Back" is built. If it does change them, the page has to say so, because past invoices are not to be rewritten.
- **An item can't be taken back,** only made inactive ([Intuit's help page](https://quickbooks.intuit.com/learn-support/en-us/help-article/small-business-processes/remove-merge-product-service/L3iSvRjH4_US_en_US) gives no way to delete one). That is why the page asks before it makes them.
- **A name already in QuickBooks when the items are first made.** Not drawn. It would take the shape of "1 Name Changed In QuickBooks": use that item, or give this crop another name.
- **A crop sold by a unit the plan doesn't use** (lettuce by the pound, say) is billed under the general item, or gets an item of its own, `Lettuce (lb)`, that comes up like a new crop. The second is proposed.
- **What is sold and is no crop of the plan** (a mixed bouquet, a mixed tray) gets no item here and stays under the general one.
- **Two crops of the plan that would print the same name with the same unit** belong among the names to look at, and hold the key until one is changed. The drawing stops it only as a name is typed.
- **The planner's key** (`crop|unit`) goes in the item's SKU. If the farm's invoice form shows that column, it has to be turned off in QuickBooks, or a kitchen would see it.
- **No price is kept on an item.** Each kitchen's price is already on its line.
- **The unit is in the name** because a units setting could be confirmed only for other editions of QuickBooks. Look again before building; the name works either way.

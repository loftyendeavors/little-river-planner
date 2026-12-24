# Inventory, Orders and Invoices, round 6 (December 24, 2026)

**Drawn, not kept yet. Build nothing from here.** Three tabs of Harvest, beside `../round-5-harvest` and `../../forecast-crops/round-3`: same head, tab order and rows, three cards of what to do on the right (Orders has its kitchens on the left). All from `../../parts/`; the three boards say `clean`. Shared figures: `o6.js`. Draw again: `flock /tmp/chrome.lock python3 docs/design/parts/draw.py docs/design/chef-and-orders/round-6-orders/cooler.js 1.06` (or `change.js`, `invoices.js`). Nothing on the chef's own page.

## His words
- **Cooler, Keep:** "tomatoes never go in the cooler". Cucumbers, basil and tomatoes: "No, they stand apart". The lettuce cooler: 38 to 40°. Before: "I like this, needs to be fleshed out and refined".
- **A changed order, no key:** before, "This look good, simple and clean. Needs refinemenet and expansion but good direction here".
- **Invoices, no key:** **"One press each"**. Before: "Looks good, again needs polish but simple and clean".

## The last two rounds at one size
| Page | What the older did better, and is back | What changed |
|---|---|---|
| Inventory | Round 2: what is getting old stood apart, with its key at once, and thick bars with words in them. Round 4: Saturday and Tuesday, days left | Two places. The bar is now time itself: it ends on the crop's last day, over the delivery days. Tomatoes stop before Saturday, and that is seen without reading |
| Orders | Round 2: what comes off stood crossed beside the new amount. Round 4: the line of delivery days, the time that moves | What follows stands on the crop's own line, not in a second list. The bar keeps what it was. Changing, following and telling go from top to bottom in one card |
| Invoices | Round 2: every kitchen with all its invoices. Round 4: the bar from sent to due | Dollars as width, late in orange. One calendar for all kitchens: paid, open, late, not sent. Each invoice has its own Send key |

## The other way, drawn at full size
| Page | Lost because |
|---|---|
| Inventory: two shelves of photo tiles | Lively, but days can't be compared across tiles, Saturday had no place, and half the page was empty |
| Orders: the order left, three cards of what follows right | He has to find each crop twice, and the text to the kitchen fell under the edge |
| Invoices: a column of dollars for each kitchen | How much is plain, how late is only a word, and what is not sent yet dwarfs what is late |

## How the figures work
- Free now $273.75, to sell first $145.50 (24 lb tomatoes, 18 heads of lettuce), at his prices.
- Tomatoes: 30 in, 40 out, so 10 short on Saturday, because Monday's 24 lb are past by then. Pheasant's change brings it to 2 short. Orders now uses the same 4 days as Inventory; round 4 used 7 there.
- Today's orders are now the harvest sheet's twelve crops, so invoices went up: Wicked Oyster $743.00 (was $642.50), Pheasant Group $332.50 (was $255.00), Guest Kitchen $91.00 (was $76.00). Kale and beans are billed as picked.

## Real and made up
- **Real:** crops, photos, prices, 38 to 40°, which three crops stand apart.
- **Published:** days each crop keeps, low end, sources in `../round-4-orders/README.md`. **They are for 32 to 36°, his cooler is warmer,** so lettuce, kale, carrots and fennel may keep for less. The list says "yours is warmer"; no shorter figure was invented.
- **Example:** orders, amounts, picks, times, messages, spoilage, invoice numbers, dates, addresses. Guest Kitchen and Harbor Café are made up.
- **A guess:** peppers and cherry and grape tomatoes outside, beans and parsley inside. One press moves a crop (How long crops keep).

## Weak
- Who each packed pound is for is a total in Inventory now; round 4 showed it by kitchen. The harvest sheet has it.
- With one crop almost out and the rest at 7 days, three bars are the same length. Truthful, but plain.
- Six lots fit. More would scroll inside each place.
- Two invoices from one kitchen in the same days need two lines in its row; a third has no place yet.
- "Harvest sheet" in Orders is mostly "picked" on this day. Not drawn: a change that adds to the pick on the laptop (the phone has it).
- Not drawn again: write-offs, canceling, a swap, QuickBooks off, a first address (rounds 2 and 4 hold).

## Needs a rule before it is built
As in round 4: the day of each pick kept, changing an approved order (T3), Paid and due dates read from QuickBooks. New: a place for each crop, and "Pick 40, not 30" changing the harvest sheet.

## His question
How warm is it where the tomatoes, cucumbers and basil stand? The days they keep hang on it.

## Parts missed (in `o6.js` and the pages)
`goods` (photos with amounts under them), `lane` (time left over the delivery days), `diff` (was and now on one bar), `zero` (short or free around zero), `inv` (an invoice on the calendar), `bub` (words to send), `pop`. `ring` as "sent" and the kale crop are shared with the harvest sheet. The parts have no icon for an invoice.

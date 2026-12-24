# Harvest and orders, the farm's side, round 2 (December 23, 2026)

State: drawn, waits for his word. Nothing built, nothing sent. The chef's own page is not touched, not even in a drawing, before the meeting of December 26. The Orders page and the chef's phone of round 1 are kept and only completed here.

| Board | What is on it |
|---|---|
| `orders-1-harvest.png` | The harvest sheet as a walk with its map; recording by the tower, by weight in two crates, less than asked, what is left; the page with restaurants off |
| `orders-2-inventory.png` | What is in the cooler, whose it is, what is free and getting old; offer it, add it to an order, write it off |
| `orders-3-changes.png` | A kitchen changes or cancels, the farm is short, a swap is asked and answered, an order already packed |
| `orders-4-invoices.png` | Invoices by kitchen, one invoice, sent, QuickBooks not answering, a first address check, and Paid as a question |

`python3 pic.py 1-harvest` (or `2-inventory`, `3-changes`, `4-invoices`) draws a board. Shared styles come from the houses' round 2; the map comes from `farmlook/`, a copy of the Map part's drawing.

## Kept rules it follows
A typed weight, no minus and plus. An order never bills more than was packed. One invoice an order, made by packing; one press sends it, to an address shown first; a made invoice is never rewritten here; QuickBooks mails it. A chef cannot change a sent order from the link: a kitchen calls or texts. Write-off reasons are the four in `worker/orders/book.mjs`. Prices, customers, orders and invoices never go to Scout's AI; Scout may write down what was picked.

## New, and needs his yes
1. **Invoices is a fifth view in Harvest's row,** beside Forecast, Orders, Harvest sheet and Inventory.
2. **Paid.** The planner reads no payment today and no decision says it may. The last phone of board 4 shows it as a question. Advice: yes, read only.
3. **Days in the cooler.** The order service counts by week and carries nothing over a Monday. "Getting old" and lettuce left from last week need the day of each pick and a number of days for each crop in Crop data. Neither exists. The days that count as old here are examples.
4. **Changing an approved order.** Today only Undo exists: the order goes back to review. Changing amounts, adding a crop, more than was asked, and a swapped crop are new rules in the order service (T3).
5. **Sharing a short pick between approved orders.** Sharing in proportion exists for orders still waiting; here it is used after approval (16 asked, 13 picked: 10 and 3).
6. **The number pad** takes the place of the phone's own keyboard (keys 78 high, 8 apart), because of wet fingers.
7. **Text** opens Messages with the words filled in. He presses send there. The planner sends nothing to a kitchen itself.
8. **The order of the walk:** leaves first, then across the farm, fruit last. The planner has no walking order today; he should be able to move a stop.

## Real and made up
- **Real:** the beds and what is ready on Thursday, July 15, 2027 (22 crops, so 14 besides these 8); 7 towers of 36 lettuces that day; the week's amounts on the phone without restaurants; prices (tomatoes $3.60 is his plan's average); photos; projected revenue of the week, $4,578. From the plan as read December 23.
- **Real names, example orders:** Wicked Oyster and Pheasant Group. Every amount, date, message, invoice number and address beside them is an example. The addresses end in `.example`.
- **Made up:** Guest Kitchen and Harbor Café. Whatever is unpaid, cancelled or failed stands under a made-up kitchen. Wequassett is left out because its share is 0 and the meeting is ahead.

## A part switched off
| Off | What goes | What closes up |
|---|---|---|
| Restaurants | Orders, Inventory's promised bars and Offer, Invoices, the kitchens' columns, Pick and Orders keys | The walk shows the week's amounts (drawn, last phone of board 1) |
| QuickBooks | Invoices, the invoice in Already packed | Four views in the row; packing ends in Start delivery |
| Towers | Its stop, and counting by the tower | The stops number again from 1 |
| Scout | Her key | The heading stands alone |

## Not drawn
The kept phone's Houses, Fields and Flowers switch and its week bar: "14 more crops ready" stands for them here. Culls (#745). Two people picking the same crop. The message after a cancelled order (same page as You ask first). Correcting an invoice, which is done in QuickBooks. The print sheet.

## Looked at outside farming
| Example | Taken | Where |
|---|---|---|
| [Instacart, replacements for shoppers](https://company.instacart.com/shopper-community/providing-a-more-straightforward-replacements-experience) | Few replacements, one recommended, and the customer answers | You are short, They answer |
| [Pickware WMS](https://apps.apple.com/app/id1618451227) | The list in the order of the route, the place on every row | The walk |
| [Mind the Fridge](https://apps.apple.com/app/id6761660232) | Grouped by what goes first, and an ending for each thing | Inventory |
| [ShipStation, mobile picking](https://help.shipstation.com/hc/en-us/articles/49132708040347) (read; no picture of the app there) | Pick each item for all orders at once, pack by order after | Harvest sheet, then Orders |
| [OrderPiqr](https://apps.shopify.com/orderpiqr) | Seen, nothing taken: four figures at the top that lead nowhere | |
| [Square, sending an invoice](https://squareup.com/help/article/6775) (read; no picture of the app there) | Look at it, then send | One invoice |

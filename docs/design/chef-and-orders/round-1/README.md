# The restaurant side, round 1 of the new look (December 23, 2026)

State: drawn, waits for his word. Nothing built, nothing sent, no kitchen's link opened. Built on what is kept, not from the halted Orders redesign of December 20.

**His words.** Dec 23, 9:12 pm: "the chefs walk and chefs page and ordering etc probably still need attention you could deploy an agent, however lots is being built on that right now". 9:14 pm: "remember this app has to be easy to scale down and strip entires features off seamlessly and easily". 9:13 pm: "proper print outs will be very much important". Dec 22: "most visual, intuitive, simple as possible", "no one is reading a long paragraph".

| Board | What is on it |
|---|---|
| `state.webp` | Each step, chef's side and farm's side: live or missing, what is awkward; Saturday; where Orders belongs in the bar; a farm without restaurants |
| `phone.webp` | The chef's phone: season planning, Order for delivery, changing the day (#1284), review, status |
| `farm.webp` | Orders on the laptop at true size; short harvest, pack, invoice; one page for each kitchen; packing on the phone; a crate slip |

`python3 pic.py state` (or `phone`, `farm`) draws a board. `base.css`, `sys.css`, `shell.css`, `kit0.js`, `kit.js` and `shell.js` are the shared kit and the six pages' bar (branch of the six pages), unchanged.

## Settled, and kept as it is
Pick, Amounts, Send. The picture list, the calendar, the finger, no paragraphs on a chef's page. Orders, Harvest sheet, Inventory. One row a crop; an order starts as asked and one press approves it; a typed weight and a round tick, no minus and plus; declining an approved order goes through Undo. A named variety stops at what there is, with Ask for more (#1053). The billing check: email and address, one press. No money, customer or order goes to the AI.

## What would change a kept thing (needs his yes)
1. **The billing check** stands beside the order it belongs to while orders wait. With no order waiting, every kitchen shows at the top, as kept.
2. **Kitchens** replaces the two dialogs Chef links and Chef inbox.
3. **The three tabs** move into the bar, in Harvest's row. This depends on the six pages, which are not kept yet. If they are not, the tabs stay where they are.

## Where Orders belongs
As a view of Harvest it holds on a pack day only if its three tabs stand in the same row and Harvest opens on Orders on a day with a delivery. As first drawn it takes 8 presses for the same round that takes 6 this way, and it hides a second row of tabs. A seventh word also takes 6, but stands empty from January to April. The round counted: open Orders from Today, harvest sheet, back to Orders, Forecast, Nursery, back to Orders.

## Safe now, after Saturday, waiting
- **Safe now** (sizes and words; no step, record or rule): group keys 48 high, amount and months on two lines, "3 kinds" as a full-width press, the green Sent bar. My advice is still to change nothing on the chef's page before the meeting on December 26.
- **Waits for #1284:** changing the day. The reason over the greyed days is one line more than #1284 allows; put it there if he keeps this.
- **Waits for #979:** the invoice on the real books.
- **After Saturday:** everything else. Comparing a season list with the plan, counting unopened lists, and the crate slip are new work. Finish packing refuses until a QuickBooks company is connected (`worker/orders/service.mjs`); the practice company counts.

## A part switched off
| Off | What goes | What closes up |
|---|---|---|
| Restaurants | Orders, Harvest sheet, Inventory, Kitchens, the number on Harvest, the short restaurant in Today, Pick and Orders on the phone, the slip, "A list to send"'s chef link, order words in Scout and Find | Harvest is one word with no switch |
| QuickBooks | The billing check, the invoice block, the line at the foot | "To pick" moves up; packing ends in Start delivery |
| Scout | The line in the packing card, her button on the phone | The card ends at its keys |
| Microgreens or flowers | Their group on the chef's page and in What they see | The group keys close up; with one group left there are no group keys |

`js/features.js` has no key for restaurants today (only water, climate, towers, crates). Orders hides only where no chef service is connected. It needs one, and so does running without QuickBooks.

## Real and made up
- **Real:** crops, photos, prices and "You have" (his plan, read December 23): no carrots from August 2 to September 12, basil 6.6 lb a week at its most, 347 fennel from July 5, 3,740 lb of cucumbers, 193 lb the week of August 9. These are the whole farm's, before shares. Lettuce shared 10 and 6 is the planner's own rule, from its test.
- **Made up:** Guest Kitchen, Harbor Café, Marsh Table, Dune House, Ferry Landing, Corner Bistro, Main Street Grocer; their orders, lists, notes, shares, emails and addresses; every date of an order.
- **The Before pictures** are the live code run here: the chef's page from `chef-link/stage-1` `28dc98e` with the real order service in memory, and the farm's page from `main` `36ff63d` on the made-up farm. `orders_check` passed 96 of 96 at 1707 and at 390. Photos on the chef's page are the small ones of the design kit, because the photo store could not be reached; they look softer than live.

## Found on the way (not mended)
1. **A week that is over still takes an amount.** On July 26, the Month view took 20 heads of lettuce for the week of July 5 and counted it in Your plan. Seen on a made-up kitchen; whether the service refuses it was not tried. For the sweep list (#189).
2. A chef may ask for delivery on any of the next 14 days, the same day included (`worker/orders/book.mjs`). His delivery days and a latest hour are not written anywhere.
3. Chef links and Chef inbox cannot be reached in the phone's field view, only in the full planner. For Saturday: copy Wequassett's invitation before leaving the laptop.
4. Nothing outside Forecast's Chef inbox says that a chef sent a list.

## Not drawn
The kitchen's own card for where its invoices go (#1052); a chef changing or cancelling a sent order; Inventory and the harvest sheet in the new look, on screen or on paper (the print-outs are another round); the calendar's Season, Month and Week; the QuickBooks page; the chef's page on a laptop; What they see (the crop picker), which opens as it is today; the interview's "What kitchens would use", which would stand in a live kitchen's page where the list stands here. The short-link press on the kitchen's name stays. Refresh status goes: the page would look by itself.

## Looked at outside farming
| Example | Taken | Where |
|---|---|---|
| [Square KDS](https://squareup.com/us/en/point-of-sale/restaurants/kitchen-display-system) | Totals of every dish down the side, beside the tickets | "To pick for Tuesday" beside the order |
| [Toast, all day view](https://doc.toasttab.com/doc/platformguide/adminReportingTotalsKDS.html) | A total for each item across all open tickets; a green tick on a finished line | The same, and the round tick |
| [Baymard on repeat grocery orders](https://baymard.com/research-articles/grocery-food-delivery-orders) | Past purchases come first, with pictures, and go in the basket from there | "Same as last time" |
| Chipotle's app (pictured there) | The last order as one card, one key, all orders under it | The same card |
| [Choco for restaurants](https://choco.com/restaurants) | What a kitchen always buys is a list of its own. Its app pictures did not load; only its words were read | "What you picked", then everything else |
| [iPacky, pick and pack](https://apps.shopify.com/ipacky) | Picking for several orders at once, then one order checked at a time | Harvest sheet and pack stay two views |
| [Copla's menu, Art of the Menu](https://www.underconsideration.com/artofthemenu/archives/copla.php) | Black on white, hairlines, nothing else | The crate slip |

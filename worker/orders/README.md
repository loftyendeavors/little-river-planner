# Chef orders · #814

The chef calendar's Order for delivery button and Forecast's Orders button work on the same requests. The independent planner and chef branches must be reviewed together. Neither requires a new login for a chef. This is a first pass for review. No production connection is provisioned by this change.

## What belongs where

| Surface | Source and action |
| --- | --- |
| Chef calendar | Keep interviews, favourites, season estimates, suggestions and planning batches as they are. Only Send order request posts to the new route. A chef gets the current sheet for their link, their own remaining offer and their own order history for that season. |
| Planner | Orders has three tabs: Orders, Harvest sheet and Inventory. A grower approves or denies each line, packs, or declines. The same restaurant share, allowed varieties, unit and published price apply. A changed price, expired link or stale plan blocks a new approval. |
| Harvest and packing | Existing commercial marketable picks for the delivery week set the maximum available. Remove reservations, final quantities, packing losses and recorded other use once. An unfilled amount is released by default. The harvest sheet combines approved orders by delivery day and crop, in total and by kitchen. |
| QuickBooks Online | A final approval or completed pack stores the invoice job with the order. The private Worker attempts it and the minute schedule recovers interrupted work. The sales reader in js/sales.js stays the source of sold quantities when invoices are imported. Reading a sale never consumes more produce. |
| Demand and Successions | No order writes buyer demand, recalculates a succession or changes the plan. For a future shortfall prompt, compare final plus reserved amounts against the existing buyer and week in the inbox. Show the difference without adding the full order to an existing plan. |
| Home and Tasks | The next read-only additions can use the same farm view. Show pending count, earliest packing date and invoices needing attention on Home. Open the harvest sheet from Tasks. Neither surface should send a second approval or store another copy. |

The trial uses a rolling 14-day request window in New York time. Any listed date is a request. It does not promise a delivery route. Availability has a Monday boundary and no carryover. Product review can confirm a request before picking. Fixed reservations and final sales keep their stock. Reviewed orders draw on the balance by delivery date, with any shortfall on the harvest sheet. Packing and immediate invoicing still require recorded marketable harvest. A denied line keeps its original quantity and reason for the chef but has no pick, pack or invoice quantity. Whole units are counted exactly. Weight requests use half-unit steps, packing supports thousandths, and line totals round once to cents. Prices must resolve to cents. One confirmation finishes one order. There is no partial backorder, automatic customer email, inventory recount, or automated credit or void.

## Delivery days and times

The grower saves `{action:'delivery-save', revision, delivery:{days:[1..7], times:[{from,to}], by:'HH:MM', before:0..7}}` on the farm side (Monday is 1; no day on means no deliveries; `delivery:null` clears it). The Delivery days window sends it (`js/orderdays.js`). A chef's link cannot. The farm view returns it as `delivery`.

While it is set, the chef menu's `dates` holds only delivery days still open, with `times` and `cutoffs` (date to instant, milliseconds). A request may carry `time:{from,to}` from that list; one without a time is still taken. The cut-off is New York clock time on the calendar day `before` days ahead; with 0, a time that has started is refused, and the day closes when its last time starts. An order keeps its time, and changing the setting never touches orders already sent. With no setting everything works as before and a `time` is refused.

## Changing an approved order

Until it is packed, the grower may change an approved order: `{action:'change', key, buyer, year, revision, amounts:[…], day?, time?, add?:[{row,variant,unit,amount,cents}]}`. `amounts` has one entry a line, in thousandths, and may be more or less than was asked; 0 takes the crop off and is told to the chef as "Taken off". `requested` never changes, so the page can show both. The kitchen's weekly share binds the kitchen, not the grower. So what an order takes of that share is never more than it asked for, in the week it asked for. Lowering an amount gives its share back to the kitchen; raising it again takes only what is left by then, and the rest is the grower's to give. So raising an amount, up to what was asked, needs the live link; lowering or moving does not. For a crop or variety no longer offered it takes back all that was asked, and is refused when another of the kitchen's orders counts on that crop. A line that holds less than it gives keeps that as `share`. An order that was moved keeps the first day and time as `asked`, and goes back to review on them. Less goes back to free stock or off the harvest sheet at once. A share held from a short harvest (`fixed`) grows only by what is picked and free, never by what another approved order counts on. The day is any of the next 14, the time one the farm offers or the order's own. `{action:'offers', key, buyer, year, day}` lists what that kitchen can be given on a day at its own prices; an added crop needs its live link and goes again when the order goes back to review. The same action with the earlier amounts, day and time undoes a change. The farm view says `change:true` where the service can do this.

## One QuickBooks item for each crop and unit

`items.mjs`. The item is named as a kitchen reads it, `Lettuce (head)`, and its SKU is the planner's key (`crop|unit`), so a sale is known by its crop whatever the name becomes. Nothing is made, renamed or matched on a look.

| Action | What it does |
| --- | --- |
| `names` | Reads the company's active items beside the farm's own names. Returns `state` (`off`, `confirm`, `signin`, `quiet` or `ready`), `saved`, `right`, `made`, `general` (what each kind bills under) and `taken` (every other item there). |
| `names-save` `{sku,name}` | Keeps a name the grower typed, with QuickBooks connected or not. A colon is taken out, because it would make a sub-item. |
| `names-right` `{sku,name}` | The planner's own name for a crop reads right to the grower. It is not kept as a typed name: the name still follows the plan, and one that changes there is asked about again. |
| `names-make` `{company,items:[{sku,kind,name}]}` | Makes at most six. Account and tax are copied from the kind's general item; a kind whose general item has no income account makes none. Returns `refused` by SKU, and `stopped` when QuickBooks no longer answers. |
| `names-use` `{company,sku,id,kind}` | Bills a crop under an item the company has already. Nothing is written to QuickBooks. |
| `names-keep`, `names-back` `{company,sku,now}` | For a name changed in QuickBooks: takes it as the farm's, or writes the farm's name back over it. Writing back is refused outside the practice company until the trial below is done. `now` is the name the grower was looking at. |

The invoice form's SKU column has to be off in QuickBooks, or a kitchen reads the planner's key on its invoice.

The names typed are in `names/v1` in BOOK. The items are in `quickbooks/v1` beside the company they belong to: `made` by SKU, and `trying` for one that was sent and not answered, with the request ID it is sent again under. A look takes back any item that carries a planner's key as its SKU and lets go of one that is no longer active, whose crop then bills under the general item. The same is done before an order's lines are frozen for its invoice. An invoice already frozen with an item put away after that is refused: make the item active again in QuickBooks, then press Retry. A crop renamed within two minutes of an unanswered send waits, so that the first item can't arrive beside a second. The farm view gives `itemsMade`, the keys that have an item; a planner page that finds none there knows that this service is older than the page. With QBO_MAP set on the service, all of it is refused.

An invoice line bills under the crop's own item when there is one, with only the variety as its description. A line of an order packed earlier keeps what it was frozen with.

**To try in the practice company before the real books:** whether changing an item's name changes the name on invoices already made, whether a second item with the same name is refused with code 6240 as this service expects, and whether the item keeps its account and tax after its name is put back.

## Taking back a write-off, and what is paid

`{action:'other-undo', revision, use}` takes one entry of other use back out, so its amount is free again. `use` is the `id` the farm view gives beside each of the latest 60 entries in `uses`. A second press finds nothing and is refused.

`{action:'invoice-paid'}` asks QuickBooks what is still owed on the newest 300 finished invoices in the connected company and returns `paid`: for each order's key that is paid in full or in part, `{left}` in cents. It only reads, and nothing is kept in the book. A voided invoice (0 owed of 0) is left out. A credit that clears an invoice counts as paid, as it does in QuickBooks.

## The kitchen's own invoice card

A kitchen confirms where its invoices go from its own page (#1052; `billing.mjs`, the same `billing/v1` record). The sync service passes `POST /chef/s/<link>/bills` here as `/kitchen`, and `POST /chef/i/<key>/bills` as `/payer`. Neither needs a harvest or QuickBooks. Every answer is that one kitchen's card: `{name, farm, now, said, want, asked, no, waiting}`.

- `now` is what is on file, given **only once the grower has checked it**: unchecked details may have been matched by name in QuickBooks and be another business's. Otherwise it is null and the kitchen fills in its own.
- `{action:'bills'}` reads. `{action:'bills-yes', business, emails, address}` says yes to exactly those details, and is refused when they are no longer the ones on file. `{action:'bills-change', …}` keeps them as `want` until the grower answers; invoices go on using what is on file. Both carry `at`, the `asked` of the card they were pressed on: the kitchen and whoever pays share one card, and neither may wipe out a waiting ask it was not shown. `{action:'bills-seen'}` clears a No that was read.
- `{action:'bills-link'}` (a kitchen only) returns the key for whoever pays. It lasts 30 days, opens this card and nothing else, and stays the same when it is asked for again. It belongs to the page that made it (`pay.link`, a digest of that link), so it stops when that page is turned off, and a new page makes a new key.
- On `/farm`, each kitchen in `billing` carries `said` (the day it said yes to what is on file) and `want`. `{action:'bill-answer', kitchen, at, take, revision}` answers the ask with that `at`: `take:true` saves it as checked, just as `bill-contact` does, and `take:false` keeps the old details and tells the kitchen. `summary.bills` counts the kitchens waiting for an answer.
- A kitchen's press never moves `billingRevision`, so it can't undo what the grower is typing. A grower's own save leaves the ask waiting unless it is the very thing asked for.

## Farm notices

The grower sets one private ORDER_NOTIFY_TO on the service. No restaurant, form or billing record can select a recipient. Request, reservation, decline, final approval, packing, dispatch and invoice notices enter the same conditional save as the order. Scheduler retries never create new notices. Check sender acceptance separately from inbox delivery. For uncertain replies, review the sender history before any manual resend.

**In use: the greenhouse service's relay** (`FARM_MAIL`, its `FarmMail` entrypoint), which writes only to the farm's own Gmail and takes no address. Orders use at most 40 of that mailbox's sends a day, because freeze warnings go the same way; the rest wait. The two ways below are for a farm without it.

For the private farm mailer, set MAIL_SENDER_SHA256 to the deployment-specific credential digest. The scheduled sender keeps its credential outside the repository, uses HTTPS, claims one snapshot at a time and acknowledges the receipt. A missed acknowledgment goes to review after three minutes. A stopped sender is flagged after fifteen minutes. Alternatively use a verified ORDER_FROM and EMAIL binding. Missing configuration holds new messages in the private book. Customers are never mailed by these notices. The one mail a kitchen gets is its invoice: QuickBooks sends it when the grower presses Send, once, to the address shown to him. It is written down before it is tried, and a lost answer is never repeated by itself.

## Private service

The chef Worker passes same-origin JSON to the existing SYNC binding. The planner's own farm uses the signed-in sync endpoint with the current plan stamp. The sync Worker forwards only to the private ORDERS binding. It supplies a validated, active restaurant sheet for the kitchen or a new approval. An order cannot come from a planning batch, the sample page, a friend's farm or the static preview. A withdrawal cuts off further access, while the farm keeps existing order records.

The owner client recomputes the commercial harvest projection from the synced plan using the forecast rules. As with recording a harvest, the signed-in grower is trusted for those figures. No plan bytes or link tokens go to the order service. The dedicated BOOK binding holds a single conditional order book and separate OAuth state. This suits one small farm. Test R2 contention and add archival before scaling to a larger history. A conflict requires a refresh. Check coverage again after changes to the harvest log. Do not use the weekly view as a perpetual cooler count.

## Configuration and verification before rollout

1. Review both commits and the screen flow. Keep the service private with no public route. Create a dedicated **sandbox** bucket and Worker first, with different bindings and names from production. The sync deployment requires the service named in its configuration to exist. Test the private binding before deploying either screen.
2. **The grower signs in himself** (`connection.mjs`). He makes an Intuit app with the QuickBooks Online accounting scope and adds the redirect address `https://<the sync service>/quickbooks/callback` to it. He puts the app's keys in the order Worker's secret store: QBO_SANDBOX_ID and QBO_SANDBOX_SECRET for a trial, QBO_CLIENT_ID and QBO_CLIENT_SECRET for the real books. When the real pair is there it is the one used. No refresh token is copied by hand: Connect QuickBooks in the planner opens Intuit's own page, and Intuit sends the browser back with a one-time state that lasts ten minutes. Tokens stay in the private bucket and are renewed there. Never expose the bucket publicly or include it in plan restores.
3. **Nothing is billed or written to QuickBooks until he confirms the company by name (`qb-company`).** Confirming matches the general items for vegetables, flowers and microgreens by name (in the practice company a missing one uses any active service item so a test invoice can be made; in the real books a missing one is asked for, never guessed). **Where a kitchen's invoices go is this service's own record** (`billing.mjs`, `billing/v1` in BOOK): business name, emails, one mailing address and the day the grower checked them, kept with QuickBooks off, on practice or on the real books. One action, `bill-contact`, saves it; only `ok:true`, with an email and a whole address, puts a day, and any other save takes it off. **On Intuit's practice company nothing real leaves:** no contact is written, invoices go to one of its made-up customers with no email or address, and Send refuses. **On the real books** a kitchen is matched to a customer only on the whole name (its own or the business's); a likely one is asked once (`customer`). A checked contact fills an empty email or `BillAddr` there and is the invoice's `BillEmail` and `BillAddr`; where QuickBooks holds something else both are returned (`books.state` `differs`) and it is changed only with `replace`. An unchecked kitchen can be packed, and Send says so. A made invoice is never rewritten. Emails, addresses and business names leave `/farm` in one way only, the kitchen's own card (below). Signing in to another company clears the matches. A map set on the Worker itself (QBO_MAP with LIVE_COMPANY) still takes the place of all this, and its items may be keyed by crop|unit for one item a crop.
4. Run the checks below, then test both paths against the actual sandbox, including a short pack, a changed offer, a missing mapping, duplicate taps, a dropped acknowledgement and a failed authorization. Verify one invoice and no customer email, validate customer, currency, line units, tax, rounding and transaction date, then compare a sales read. Confirm the farm's timezone and delivery windows with the grower. A finished practice order is taken out of the book with `practice-remove` (its key and the current revision, signed in to the farm; no button calls it), so its produce stops counting; an order billed to a real company never is. Use a fresh, separately provisioned book for production. Only the real keys **and** a confirmed company allow a live destination. A sandbox job cannot switch companies. In the sandbox a test invoice can be made without an order; the real books refuse it.
5. Each job keeps the same request ID and frozen body across retries. A timeout retries with backoff. After repeated failures inspect the books before retrying. An existing invoice with an unexpected customer or total requires manual reconciliation. Never generate a replacement request identifier to clear an error. If a mapping was wrong on a submitted job, reconcile it in QuickBooks before any further action. The grower's numbers are pre-tax amounts.

Run from the planner repository root.

```sh
node --test tools/orders_test.mjs
python3 tools/orders_faults.py
node tools/sync_worker_test.mjs
node tools/hydrawise_worker_test.mjs
node tools/houses_worker_test.mjs
node tools/scale.mjs check
```

On the chef branch run `node --test tests/chef_orders_test.mjs` and the normal chef build and device checks. Keep browser testing separate from the private example, which uses in-memory receipts. [Invoice workflow](https://static.developer.intuit.com/output_html/qbo/docs/workflows/create-an-invoice.html) · [Request IDs](https://static.developer.intuit.com/output_html/qbo/docs/learn/learn-basic-field-definitions.html) · [OAuth lifecycle](https://static.developer.intuit.com/output_html/qbo/docs/develop/authentication-and-authorization/faq.html).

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

The grower saves `{action:'delivery-save', revision, delivery:{days:[1..7], times:[{from,to}], by:'HH:MM', before:0..7}}` on the farm side (Monday is 1; `delivery:null` clears it). No screen sends it yet (#1318). A chef's link cannot. The farm view returns it as `delivery`.

While it is set, the chef menu's `dates` holds only delivery days still open, with `times` and `cutoffs` (date to instant, milliseconds). A request may carry `time:{from,to}` from that list; one without a time is still taken. The cut-off is New York clock time on the calendar day `before` days ahead; with 0, a time that has started is refused, and the day closes when its last time starts. An order keeps its time, and changing the setting never touches orders already sent. With no setting everything works as before and a `time` is refused.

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
3. **Nothing is billed or written to QuickBooks until he confirms the company by name (`qb-company`).** Confirming matches the general items for vegetables, flowers and microgreens by name (in the practice company a missing one uses any active service item so a test invoice can be made; in the real books a missing one is asked for, never guessed). **Where a kitchen's invoices go is this service's own record** (`billing.mjs`, `billing/v1` in BOOK): business name, emails, one mailing address and the day the grower checked them, kept with QuickBooks off, on practice or on the real books. One action, `bill-contact`, saves it; only `ok:true`, with an email and a whole address, puts a day, and any other save takes it off. **On Intuit's practice company nothing real leaves:** no contact is written, invoices go to one of its made-up customers with no email or address, and Send refuses. **On the real books** a kitchen is matched to a customer only on the whole name (its own or the business's); a likely one is asked once (`customer`). A checked contact fills an empty email or `BillAddr` there and is the invoice's `BillEmail` and `BillAddr`; where QuickBooks holds something else both are returned (`books.state` `differs`) and it is changed only with `replace`. An unchecked kitchen can be packed, and Send says so. A made invoice is never rewritten. Emails, addresses and business names never leave `/farm`. Signing in to another company clears the matches. A map set on the Worker itself (QBO_MAP with LIVE_COMPANY) still takes the place of all this, and its items may be keyed by crop|unit for one item a crop.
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

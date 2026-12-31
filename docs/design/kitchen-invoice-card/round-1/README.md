# A kitchen says where its invoices go, round 1

Three rough forms on the kitchen's own page (#1052), drawn December 31, 2026. **The owner picked form 1** the same day; it is polished in `../round-2/`. Every kitchen, email and address is made up, and nothing is sent.

| Form | What it is | Its catch |
|---|---|---|
| 1. A card on the page | Email, address and one key. After Yes it folds to one line | Until then it pushes the crops down |
| 2. A blank invoice | One line on the page opens it. The email and the address stand where they are read | The line can be passed over |
| 3. Two questions at the end | Asked one at a time once the kitchen has sent its plan | A kitchen that never sends is never asked |

Form 1 is recommended: every kitchen sees it, and it has the two lines and the key of the grower's own check in Orders (`../../billing-check`).

**The same in all three**
- A change comes to the grower, old above new. Until the grower says yes, invoices use the old one, and the kitchen's page says so.
- The chef can pass the question to whoever pays, on a page of its own with no harvest, orders or prices.
- In Orders each kitchen reads as said yes and when, changed, or not answered.

**Left out of the issue's list:** the delivery address, since the service's invoice record (`billing/v1`) holds none, and the names of people, which the grower's own check dropped.

**To settle before building**
- `worker/orders/README.md` says emails, addresses and business names never leave `/farm`. This card changes that: whoever holds a kitchen's link could read them.
- The page for whoever pays needs a key of its own that opens nothing else.
- Not drawn: a kitchen with no email or address yet, more than one email, the grower's No as the kitchen sees it, and the card on a page set to Season Planning.

**Files.** `drawing.patch` goes on `chef-link/stage-1` at c8d38b4 and is for drawing only. Build `chef/`, then `node draw.cjs <that checkout> <a folder for the stills>`. `farm.html` is the grower's side; serve it with the planner's `css/`.

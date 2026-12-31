# A kitchen says where its invoices go

**A card on the kitchen's own page shows the email and the address its invoices use, with two keys: Change and Yes. A change waits for the grower's yes.** Picked on December 31, 2026, at 12:22 pm Eastern from three rough forms (a card, a blank invoice, two questions after sending), and kept at 12:46 pm once polished. It is the kitchen's half of the grower's own check in Orders (`docs/design/billing-check/`), put off on December 22 until that was built (#1052).

**It replaces** the rule that a kitchen's emails, business name and address never leave the farm's side of the order service: whoever holds a kitchen's link can now read them. The card the owner kept says so.

**It leaves out,** from the list in the issue: the delivery address and people's names. The invoice record holds neither.

**Claude's choices, not answered one by one:**

- A kitchen is shown only what the grower has checked. Details nobody has checked may have been matched by name in QuickBooks, so they could be another business's. Such a kitchen is asked for its own instead.
- Yes counts for the exact details that were shown. When they change later, the kitchen is asked again.
- The link for whoever pays opens this card and nothing else. It ends after 30 days, and when the kitchen's page is turned off. "Send it again" starts the 30 days over.
- An invoice already made keeps the address printed on it. Send mails it to the emails in use on that day, as it did before, and names them above the press.
- The kitchen and whoever pays share one card. Neither can wipe out an ask that is waiting without having been shown it.
- The link for whoever pays belongs to the kitchen's page that made it: a new page needs a new one.

The drawing is `docs/design/kitchen-invoice-card/round-2/`. It changes `docs/product/restaurants.md`.

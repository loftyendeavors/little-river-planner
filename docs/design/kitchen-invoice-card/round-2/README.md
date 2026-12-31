# A kitchen says where its invoices go, round 2

The card on the kitchen's own page (#1052), polished December 31, 2026, after the owner picked form 1 of round 1. **Kept** the same day, 12:46 pm Eastern (`docs/decisions/2026-12-31-a-kitchens-invoice-card.md`). Every kitchen, email and address is made up, and nothing is sent.

| Roughest in round 1 | Now |
|---|---|
| It took about 340 px, half a phone's first screen | 191 px, and one slim band on a laptop |
| It read like a form, every line the same weight | The email is the one large thing, the address is quiet below it, and there are two keys: Change and Yes |
| Several moments were not drawn | All of them are: below |

**What it does**
- **Yes** turns into "Saved" where it was pressed, then the card folds to one line that opens it again.
- **Change** opens the emails (up to five, as in Orders) and the address on one card. "Someone else pays" stands there, not on the card itself.
- **Someone else pays** sends a link. Its page holds this card only: no harvest, orders or prices. The chef can still answer.
- **A change** shows the new email large and says which one is used until the grower answers. In Orders the new one stands above the old, with one key for each.
- **The grower's No** is told to the kitchen, with a key that opens Notes.
- **No email on file:** the email first, then the address. With only one of the two on file, the missing one is asked.
- **Season Planning:** the same card above the page's question.

**To settle in the build**
- `worker/orders/README.md` says emails, addresses and business names never leave `/farm`. This card changes that: whoever holds a kitchen's link could read them. They could also ask for a change, which is why every change waits for the grower.
- The page for whoever pays needs a key of its own that opens nothing else.
- The drawing's keys keep nothing: a reload starts over.

**Files.** `drawing.patch` (round 1's forms too) goes on `chef-link/stage-1` at c8d38b4 and is for drawing only. Build `chef/`, then `node draw.cjs <that checkout> <a folder for the stills> p-`, which also presses the card through each path. `farm.html` is the grower's side, in Orders' own styles; serve it with the planner's `css/`.

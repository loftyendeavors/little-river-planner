# Crop names on invoices

**Before the planner makes its items in QuickBooks, the grower sees the names on an invoice, as it reads today and as it will, and changes any that read wrong.** Asked for on December 22, 2026 ("we need a very clean way for these to appear on invoices"). Form A, the invoice first, picked from three on December 31, 2026, at 12:22 pm Eastern, and the full drawing kept the same day at 12:46 pm ("Keep it").

**It replaces** billing each line under a general item (Vegetables, Flowers, Microgreens) with the crop in its description, for new invoices. The decisions of December 11 stand: one item for each crop and unit, the planner's key as its SKU, account and tax copied from the general item, past invoices not rewritten, and whoever else works in the books told first.

**How a line reads:** the crop, then its unit, `Lettuce (head)`; the variety under it only where the order names one.

**Claude's choices, not answered one by one:**

- A name in the plan with a note in brackets, "Cucumber (trellised)", is printed without the note, or with it as a word where two crops need telling apart, and is one of the names the grower is asked to look at.
- The unit can't be typed over, a colon is not taken, and two crops can't have one name with one unit.
- A crop with no item yet is billed under its general item, so no invoice waits.
- A name changed in QuickBooks is never changed back without a press.
- A crop sold by a unit the plan doesn't use gets an item of its own, which comes up like a new crop. What is no crop of the plan, a mixed bouquet, stays under the general item.

**Not known when it was kept:** whether renaming an item in QuickBooks changes invoices already made. It is tried in a practice company before anything is renamed.

The drawing is in `docs/design/invoice-names/round-2/`. It changes `docs/product/field.md`.

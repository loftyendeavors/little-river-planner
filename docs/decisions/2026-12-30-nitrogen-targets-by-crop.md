# Nitrogen targets by crop, starting low

**Each crop has a target in pounds of nitrogen an acre. It starts at the yield the published rate was made for, and the grower raises it by hand once picking is on plan.** Decided on December 30, 2026, 7:04 pm ("Start low, raise by hand").

| Crop | Starts at | Moves by |
|---|---|---|
| Tomatoes under cover | 300 at 120,000 lb an acre | 2.5 lb for 1,000 lb of fruit, 100 to 400 |
| Tomatoes outside | 160 at 64,000 lb | 2.5 lb, 140 to 245 |
| Potatoes | 145 at 28,000 lb | 3 lb, 120 to 180 |
| Field peppers | 140 up to 24,000 lb | 2 lb when raised, to 185 |
| Carrots | 90 | 125 when raised, over 40,000 lb |
| Cabbage, kale, parsley | 160 | |
| Onions | 140 | |
| Basil in beds | 120 | |
| Field lettuce | 100 | |
| Eggplant, field cucumbers, dahlias | 90 | |
| Other cut flowers | 65 | |
| Radishes, field turnips, bush beans | 50 | |
| Raspberries, the year they are planted | 40 | |

- **Potassium** has a target for tomatoes under cover only: 400 lb of K₂O an acre, marked "Provisional" until a soil test.
- **Organic fertilizer** counts at 65% of its nitrogen in the first year. Soluble products count in full, and K₂O at the label.
- **Crops in bags** get no pounds an acre and no target (December 30, 7:06 pm, "Grow bags cukes", of the Cuke Tunnel). They go by the farm's own recipes (7:33 pm, "we use specific recipes for hydro grow bag crops"), so the card names the recipe and its strength and judges neither.

- **The look** of the key that raises a target, and of the line for a crop in bags, are kept as drawn in `docs/design/water-nitrogen-potassium/raise-and-bags.jpg` (December 30, 7:22 pm, "Keep it"). The line now reads "In bags, on your own recipe", after the later answer on recipes, and the picture shows it so. Pots and towers say the same with their own word.

**It replaces** "No target yet" for these crops in `2026-12-30-nitrogen-and-potassium-on-cards.md`.

**Claude's choices, not answered one by one:**

- The planned yield is counted before culls, since fruit that is thrown away took its nitrogen too.
- The rule for House A holds for any tomato in the soil under cover.
- A yield that isn't in pounds leaves the target at its start. A bed shared by rows gives each planting its share of the ground.
- Compost's nitrogen is left out and the card says so: it gives 5 to 50% by what it was made of.
- "On plan" is the pounds sold or packed to yesterday, at or above the plan's. The target goes up in one step, to what the whole planned yield calls for.

The figures and their sources are in `js/croptargets.js`; the rule is in `docs/product/water.md`.

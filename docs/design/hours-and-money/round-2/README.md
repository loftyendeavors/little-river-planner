# Which crops and beds earn their place, round 2 (Dec 29, 2026)

**Sent back** on December 29, 2026, 4:33 pm: "Cool concept but make chart style and colors a better visual match". See `round-3`. Round 1, dollars an hour as steps, was turned down in the review book on December 29, 2026, 3:58 pm: "This needs some rethinking". No form was picked.

## What changed: it starts from the decision

Round 1 asked how well each crop paid. A grower asks something else each winter: **how many beds of each crop do I plant next year?** What sold answers most of that. So:

- **No hours, and nothing to enter.** Whether a crop is worth the work is the grower's own judgement, given with Leave Out or Keep.
- **Two short lists.** Crops where more was grown than sold, and crops kitchens wanted more of. The rest are one line.
- **The picture is the crop's own beds,** in the order they were picked, in dark ground as on the Map. Green sold, slate didn't, pale is what was asked for. It shows what a total hides: the three beet beds left over all came at the end of October.
- **The answer is given on the picture.** Leave Out 3, and those beds go down into the ground. Any bed can be pressed instead.
- **The plan changes only at the end,** with Put These In The 2028 Plan, and one Undo.

**One example.** Beets: eleven beds, 608 bunches picked, 405 sold. The three beds left over held 203 bunches. Leaving them out makes it eight beds next year.

| Still | |
|---|---|
| `b-crop` | Beets, as the page opens |
| `b-short` | Basil, which ran out |
| `b-settled` | All seven crops settled, ready for the plan |
| `b-phone` | On a phone: the list, one crop, that crop settled, the end |

The stills here show a letter where the page shows the crop's photo. The photos are not kept in this repository.

## Where the figures would come from

- **Picked:** the harvests recorded on Harvest, by planting. **Sold:** invoice lines read from QuickBooks (`js/sales.js`), by crop and day, and orders packed. **Asked for:** what kitchens asked for on Kitchens that the farm couldn't fill.
- **Which beds didn't sell** is worked out, not recorded: books say which crop was sold and when, never from which bed. The build sets each week's sales against what was picked by then. Where two beds were picked in the same week, either could be the one, so any bed can be pressed.

## Made up, and not checked

- What sold and what was asked for is invented. Beds, dates, amounts and prices are the made-up farm's.
- "Didn't sell" includes what was eaten at home, given away or lost, unless that is recorded.
- The new beds take less ground in all than the ones left out (about 2,790 feet of bed by weeks, against 3,050). Whether each finds a free place in its own weeks is not worked out here.
- "$ more to sell" is the asked-for beds at this year's yield and price.
- To settle before a build: a season with few harvests recorded, a farm without its books connected, a crop stored and sold later (onions, potatoes), and towers and crates. It changes the saved plan, so it is T3.
- Not tried on a real phone.

`next-year.html` works when opened from a server at the repository's root; `?crop=basil` opens one crop. It shows the look and is not the code to build.

# The farm walk, round 13 (Dec 23, 2026). Stem and lean-and-lower are redone in `../round-14/`; the rest stands

His word, 10:01 pm: the walk is approved; "need graphic for leaning and lowering. interactive element for picking mm of stem size with a visual representation of each size if you dont have calipers. farm walk needs some iterative improvement and expansion, but approved".

## Facts found, before drawing
| Fact | Source |
|---|---|
| Stem: about 10 mm, read 15 cm (6 in.) below the tip | [Ontario 836C, p. 13](https://ongreenhousevegetables.ca/wp-content/uploads/2026/05/OMAFA_PUB-836C_EN_AODA.pdf) |
| Under 8 mm to fruit, over 12 mm to leaf; no point named | [Vermont](https://www.uvm.edu/vtvegandberry/factsheets/VegetativeReproductiveGHTomato.pdf) |
| Let out about 1 ft of string, move over one plant, always the same way; rows 2 ft apart can turn into each other at the end | [Johnny's, tomatoes](https://www.johnnyseeds.com/on/demandware.static/-/Library-Sites-JSSSharedLibrary/default/dw063ce7d1/assets/information/tomatoes-greenhouse-pruning-string-trellis-instructions.pdf) |
| The two rows of a bed lean opposite ways; once a week as needed; 5 to 6 ft of leaves stay | [Alabama](https://www.aces.edu/blog/topics/crop-production/greenhouse-tomato-production/) |
| Lower when the plant reaches the wire; take the low leaves first; 18 to 20 leaves, about 1.2 m of leafy stem | Ontario 836C, p. 6 and 7 |
| Keep the leaf just below the lowest cluster and all above | [New Hampshire](https://extension.unh.edu/sites/default/files/migrated_unmanaged_files/Resource000598_Rep620.pdf) |
| Cucumbers: lower at the wire, by leaning or by coiling at the base | [Johnny's, cucumbers](https://www.johnnyseeds.com/on/demandware.static/-/Library-Sites-JSSSharedLibrary/default/dwc1905498/assets/information/8987-cucumbers-greenhouse-production.pdf) |
| Peppers: no source lowers them; twist or clip every 2 weeks | [Johnny's, peppers](https://www.johnnyseeds.com/on/demandware.static/-/Library-Sites-JSSSharedLibrary/default/dw5de39162/assets/information/8853-peppers-bell-greenhouse-production.pdf) |
| Card 53.98 mm across; quarter 24.26, dime 17.91; AAA 9.5 to 10.5, AA 13.5 to 14.5; wrench openings 8.03, 10.04, 12.04 at the least | [ID-1](https://en.wikipedia.org/wiki/ID-1_format), [US Mint](https://usmint.gov/learn/coin-specifications), [Energizer AAA](https://data.energizer.com/pdfs/EN92EU0126.pdf), [AA](https://courses.egr.uh.edu/ECE/ECE2100/Archive/Spring%202024%20Honors/E91.pdf), [ISO 691](https://cdn.standards.iteh.ai/samples/37555/9a5edb30557b4a18b913c31686624e1e/ISO-691-2005.pdf) |

Not in the planner and not sourced for him: his wire height, how he lowers cucumbers in bags, stem ranges for cucumbers and peppers.


The dollar bill's 6.14 in. is common knowledge; the source page was not opened.

## What was drawn
| Board | |
|---|---|
| `walk-r13-1-lean-and-lower.webp` | The work in four steps, the Monday question, the one-press record, cucumbers |
| `walk-r13-2-stem-without-calipers.webp` | **Turned down, 10:31 pm; see `../round-14/`.** Card, check, lane, every size, where to measure, three wrenches |
| `walk-r13-3-better-and-wider.webp` | Carry on, refusing a move, Outside, a farm with one house, what to add |

`mk13.py` makes `src.html` from round 12's; `build.py out.html` makes the page to press; `test.py`, `shots.py`, `boards.py`. Round 12's look, order and pages stand.

## For the build
- **Lowering (T3, `js/walklog.js`):** a new record: date, house, rows, inches; and a weekly repeat for the job. The engine has no use for it today. It could give the heads' pace and the week they reach the wire again. No setting changes by it.
- **`matureLeaves` 18** in `js/cropguide.js` is marked "no source"; Ontario 836C p. 7 gives 18 to 20.
- **A stem by eye** should be saved as such, so it can weigh less than calipers. A wrench gives a band, not a size: `headMm` cannot hold it.
- The size of a millimeter is kept in the phone's own storage by screen size and pixel ratio, never in the plan.
- Refusing the move: not offered again until the fact behind it changes.

## Switched off
| Off | Goes | Closes up |
|---|---|---|
| House B | Its half of the start | House A fills it |
| Towers, flowers, fields, meters | Its row on Outside | The rows left |
| All of those | The Outside strip | The houses |
| Lowering | The wire page, its job | The next question follows |

## Real, made up, not drawn
Real: beds and varieties, 2 rows a bed. Made up: date, readings, jobs, "West" and "East" for the rows, the Pool Garden meter. The bed drawing is not to scale and gives no wire height. Which way his rows lean is not known. "Between two leaves" is ours. How exact the lane is (1 mm) and all seconds are estimates.
In the page Outside's rows are only marked: they do not open the photo and spot yet. Scout's key does nothing, so silencing Scout is not drawn. Not drawn: the plant series, pH and EC of the feed.

## Checked
`test.py` on the final page at 390x844, reduced motion, 390x664 and 360x640: no script error, nothing moves after a press, no cut words, and a 12 mm lane measures 12.00 mm once set. Under 48 px: only the row keys of "What was lowered" on 360x640, 43 high. Not checked: a real phone, so the card, the coin and the lane have never been held against anything.

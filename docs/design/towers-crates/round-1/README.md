# Towers and crates, round 1

December 23 and 24, 2026. **Drawn, waiting for his word. Build nothing yet.**

## His words
| When | Words |
|---|---|
| Dec 23, evening | "should we build any UI elements related to the tower farms or crate and pot grown crops?" |
| then | "yes no measurements in towers although that can eventually be arrange but leave off for now. visuals in terms of planting schemes (skipping tower ports) or distributing varieties amongst split varieties towers could be useful" |
| then | "also diagrams of crate for planting jobs with multiple varieties in a single crate" |
| 11:21 pm | "Tower illustration are bad go to the website look at a real one" (of a flat drawing of dark, then white, boxes; gone) |
| after | "They are the agrotonmy ones", with seven photos of his own |
| 11:33 pm | "It's 44 I was wrong again change that in planner" (after "42 tower ports") |

## The pictures
| File | Shows |
|---|---|
| `towers-try-1.png` | One tower alone, upper six sections planted |
| `towers-1-schemes.png` | Four ways to use the ports, pressed on the tower itself; the phone; one section from above to open or fill a port; the tower's card; all 32 towers on September 9 |
| `towers-2-split.png` | Seven towers, four varieties: whole towers first, then shared by whole sections; "Save a sheet"; the only warning |
| `towers-3-crates.png` | One crate to scale, three arrangements, planting on the phone, how many fit, halves, pots |
| `towers-4-planting.png` | Today, the tower that fills as it is planted, done; two printed sheets; the farm with both features off |

## The tower
- **11 sections of 4 ports, 44.** His word, and the maker's own size. An earlier note from here drew 13 of 4 (52); that rested on a seller's page and is withdrawn. Section 19 cm high, 22 cm across; tub 36 cm high, lid 73 cm. Two numbers in `tower3d.py` (`SECT`, `PORTS`) and `t.js` (`LV`, `PT`) change it; the renders are then made again.
- **Seen in his photos:** a glossy white column with a fine seam at each section; pockets pressed out of the wall, open on top, leaning out about 45 degrees, with a small clip at the rim; each section turned an eighth, so ports stand in the gaps of the next; a flat round white lid on a round sage-green tub narrowing downward; leaves lean out and hide the column when grown; he does mix varieties by section and within one.
- **Front and back.** The column is turned 22.5 degrees, so each side shows two of a section's four ports.
- **Schemes** (Agrotonomy): every port; two a section in opposite ports, turned from section to section; the same with the lowest section empty for big slow crops; his own. How the pair turns is my reading: one port round at each step, so no plant stands over another for four sections.
- **"Won't be ready together"** shows only when varieties on one tower finish more than a few days apart.

## Rockwool, counted
His plan adds 10% spare. 308 plants are 339 cubes; by variety, in whole rows of 7, that is 49 rows: three sheets of 14 rows and 7 rows over. The basil sown that week needs 49 cubes, 7 rows, so its sheet has exactly 7 rows open. "Save a sheet" puts them there. It needs both sown the same day: his plan sows them two days apart (Tuesday and Thursday).
Without spares the overhang is 14 cubes, and leaving 14 ports to another variety would do; with his spares it would not.

## Real, example, assumed
- **Real, from `successions/round-11/core.json`:** the 32 towers, every date, Expertise and Renee Prospera, 28-day cycles, the 16 by 24 inch crate, the raspberry pots. March 1, May 8 and May 28 for stock and snapdragons come from the Timeline's reading of December 23.
- **Example:** the four varieties sharing towers, cabbage, all mixes, what is planted or ticked, 24 plants a crate, 6 shared crates.
- **Assumed:** the tub's exact taper, the clip's shape, the crate's look (no photo seen). Cook is drawn with a green oakleaf from his photos and Cecelia with a butterhead: matched to the variety photos by eye. Flowers are drawn in bloom so they can be told apart; at planting they are not. Stock and lily stand on borrowed leaves; the snapdragon is drawn by hand: narrow lance leaves, its spike seen end on.
- **Edge plants** stand half a spacing in at 4 inches: 2 inches from the crate's outside edge. At 5 inches it is 2 by 3, at 6 inches 3 by 2. Whether 16 by 24 is measured inside or outside isn't recorded.
- **Paper** follows `print-outs` round 4: page two of the day's field sheet, black and white.
- $121 a tower is 44 heads at the plan's $2.75.

## What the plan does not record today
| Needed | Today |
|---|---|
| 44 ports | Each tower is "42 Site" |
| Which ports are used | Only a count (`towerUsedSites`), empty on all his plantings: every port |
| Several varieties on one tower, and which sections | One planting holds a whole tower; two on one tower are marked "Overlaps another planting in this tower" |
| Each plant's place in a crate, the inches between them | Only plants a container (4 on the crate type) |
| Several varieties sharing one crate | Plantings count whole crates |
| A crop's height | Nothing |
| Sections planted so far | A planting is planted or not |

`core.json` holds no flower crates. Their count is unsettled: 110 was given for this task, the readings of December 23 say 154.

## Switched off
| Off | Goes | Closes up |
|---|---|---|
| Towers | Tower rows on the Map, tower jobs and sheets on Today, the Nursery and paper, these pages | The Map's ground shows; lists have no empty heading |
| Crates | Crates and pots on the Map, their jobs, page and drawing | The same |

## Looked at, outside farming
| Example | Taken |
|---|---|
| [Tricodex, a knitting row counter](https://apps.apple.com/app/id6808173292) | The row you are on is marked, the rest steps back: the ringed section |
| [well-plate, plate layouts](https://well-plate.pages.dev/) | Pick a pattern and the whole plate fills; the list counts itself |
| [Purl Soho, reading a chart](https://www.purlsoho.com/create/reading-a-chart/) | Rows numbered at the edge, one direction |

Seen as pages only, with no picture of the thing itself: Duffel's seat map. Fewer than the six asked for.

## Gone from the first drawing
Colored squares for plants, "By side" and "In turns" for one tower, the 52 or 42 panel, the crate's own card (it stays as kept on December 22).

## Making them again
1. `cut-plants.py` cuts the heads out of his photos (`/home/claude/shared/look/towers/`, not in the repository).
2. `tower3d.py` with a Python that has `bpy` renders the empty tower (`t1`, `one`, `flat`, `top`) into `/tmp/tw/r`.
3. `assets.py` packs both into `assets.js`; `flowers.py` makes `crate-assets.js`.
4. `python3 pic.py towers-1-schemes` pictures a board. `pngs.py` saves the pictures other parts use.

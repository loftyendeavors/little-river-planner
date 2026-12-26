# Round 7: what he asked for and nobody had drawn (December 25, 2026, night)
Chat: "Planner: The one chat that runs builds and design". Drawings only; nothing is built. The brief the agents had is `WORK.md`. **Answered December 26, 2026: `../review-book-5/answers.md`.**

| Page | Folder | Started from | His word |
|---|---|---|---|
| Planting on the Map, from a plus or from a typed crop and date | `planting` | the kept Map, `../map-look/round-8` | **kept** |
| A bed's card with its drip lines; a garden's own settings | `bed-card` | the kept Map's card and `../crop-card/round-11` | card: **change**; a garden's settings: **kept** |
| Making a garden, and changing one | `making-a-garden` | `../farm-drawing/round-1`, kept December 23 | **kept** |
| The Map for a new grower's farm: three made-up farms, a field of 120 beds folded into rows | `new-grower-map` | the kept Map and its placing rule | **kept** |
| Water's small windows, listed: 50, down to 10 cards, six of them to draw | `water-windows` | `js/waterview.js` and three more files | **kept**, with season goals |

## For the builder, found while drawing
- **Planting:** the order of the beds is the drawing's rule, not the planner's: a bed as long as he usually plants that crop, then longer, then shorter, the same plant family last; a bed that just finished a crop before one open all season (asked in the book). Not drawn: typing live, Feet and Rows, the field menus.
- **A garden's settings:** `dtmFactor` ("how much faster or slower") is saved but never read by `js/engine.js`, so it is left out. No screen today sets days open, frost held off or a garden's notes. There is no limit on frost days in the code.
- **Bed card:** on the phone it is about 170 px taller than the kept one and covers the picked bed.
- **Making a garden:** the ground is drawn, a real picture from above has to take its place. New beds are pale green, which on the Map means growing. Crops already sown in a bed that is taken out can't be moved (asked in the book).
- **Water:** no screen lets him type a zone's longest run, though the drawings lean on it; soil readings reach the plan only by loading a file; "Controller runs" exists twice and the Clocks version leaves out the flow worked out from the tape.
- **New grower's Map:** the fold and the new step of the placing rule are in `new-grower-map/build.txt`. The fold works only for a farm that is one single field; Arrange would still move each ten beds by itself, and it has to move as one. Not tried on his own farm.

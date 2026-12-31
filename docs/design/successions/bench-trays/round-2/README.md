# Bench trays on Successions, round 2: every crop in rows, polished (Dec 31, 2026)

**Kept: the drawing to build** (December 31, 2026, 12:32 pm: "Keep it, without the beds line"; `docs/decisions/2026-12-31-extra-bench-trays.md`). Of round 1's three forms the owner had picked "All crops in rows" the same day. Issue #1305.

**The goal:** sow a spare tray or two each week in case one fails, and see before March whether the heated benches have room for them.

## What was rough, and what answers it

| Rough in round 1 | Now |
|---|---|
| "11, 23, 9" stood beside a crop with no unit, and with nothing to do with the hill over them | Each crop's sowings are bars on the hill's own months, under "Sown Every Monday". A bar holds what is sown, its first day under it |
| The spare was seen on the hill only | The dark part of every bar is the extra, as on the hill. It shows that one extra is half again as many basil trays in spring, and about 5% of the Spicy Greens in summer |
| Only the case that fits was drawn, and nothing could be pressed | No extra, too many, added with Undo, a change to what was added, and a crop opened. On a phone the room left and the main key stay in sight while the steppers are pressed |

| Still | What it shows |
|---|---|
| `open` | One extra of each, offered |
| `over` | Three of each: orange over the line, and the key is shut |
| `kept` | After they are added |
| `none` | No extra at all |
| `crop` | One crop opened |

## How it works

- It opens on one extra of each, offered and not added. Nothing changes until Add is pressed.
- Drag across the hill for the room left in any week.
- The key says what it does: Add 150 Trays, Take 30 Trays Off, or Save The Change where the number stays and the mix does not.
- Trays that do not fit can't be added.

## The line for crops in beds

Round 1 drew an "Extra 20%" line under "Amount A Week". **Not kept:** raising Amount A Week does the same thing, and beds are sown whole, so a percentage promises more than it can give.

## Real, and not checked

- The figures come from the planner's own code (`benchRoom` in `js/succession.js`, `batches` in `js/trays.js`) on a copy of the owner's plan of December 31, 2026. The drawing adds up the weeks itself; six mixes of extra trays were worked out by the planner as well, and all six agree.
- Pressed through at 1440, 1280, 1000, 390 and 320 wide in Chromium. At 320 wide a crop's name breaks over two lines.
- Not tried on a real phone, in Safari, or with a screen reader. The hill can only be dragged; a keyboard way is owed in the build.
- How many trays usually fail is not known; one extra is an example.

## For the build (T3)

- Extra trays count for seed and bench room, never for projected sales or a kitchen's amount.
- An extra stays when a kitchen's amount changes: it is kept beside the amount, not inside it. This is Claude's choice.
- `bench.js` and `bench.css` draw the page on the planner's own parts and hill. They show the look and the words, and are not the code to build: the figures are handed to them. The working page with the farm's figures and photos is not kept here.

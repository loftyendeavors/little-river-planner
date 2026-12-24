# The planner on a phone, round 4: polish (Dec 22, 2026)

A drawing for #1128, not a build. Nothing in the app changes until the owner says "keep it". Nothing here is sent to a greenhouse or a clock, and nothing is saved.

- `Phone-layout-round-4.html`: open it on a phone or a computer. On a phone the dark strip at the top belongs to the drawing: **Screens** lists every screen, **1 2 3** switches the three ways on Today.
- `Phone-layout-round-3-and-4.webp`: both rounds side by side.
- `page.html` is the source. `build.py` puts in round 3's data, `test.py` presses every job through by touch, `webkit.py` does the main ones in Safari's engine, `measure.py` measures any round against `DESIGN.md`'s scale, `shot.py` and `board.py` make the picture.

**His answer, 9:04 pm:** "a card of its own. this should obivously integrate work on walk". Way 1 stands; 2 and 3 are dropped. Not a "keep it".

## The question: how urgent work stands out on Today

| | 1, recommended | 2 | 3 |
|---|---|---|---|
| | **A card of its own.** "Urgent", first on the page, the reason in orange under each job | **By the day it is needed.** The day (Mon, Today, Wed) stands where the photograph was | **The first one large,** with its own Done key, the others small under it |
| For | Says why in words. Gone when nothing is urgent | Shortest: about 80 px less than 1 | Nothing to choose at 7 am |
| Against | About 80 px taller than 2 | "Mon" alone does not say late or due | Tallest, and what is first can be a job he can't do yet |

## What counts as urgent
Three things, in one order: **the day each was or is needed by, earliest first.** So late work leads by itself.
1. **Late:** its day has passed and it is not ticked. "Late since Monday".
2. **Holding up another job:** something due today or tomorrow can't start until it is done. "Holds up 2 jobs today". A thing he gets rather than does (tubers, seed) has no tick: it goes when it is counted in.
3. **Due soon:** a deadline within two days that the plan did not set, such as the weather, a house or an order. "By Wednesday night".

A job due today is today's work, not urgent. More than three late fold to one line that opens (his word for Tasks on the laptop, Nov 30: late work folded to one line). A house going cold is not in the list: it stands over every page, as in round 3. The figure on the bar is the urgent jobs left. A job that waits says so in amber and stands last in its group.

## Measured, both rounds by the same script, 390 x 664

| | Round 3 | Round 4 |
|---|---|---|
| Size-and-weight pairs | 15, three weights | 9, two weights |
| Corners | 12 kinds, 7 off the scale | 4, 8, 12, 20 and the pill |
| Spaces | 8 kinds off the scale | none off it |
| Heights of what is pressed | 15 | 44 a key, 56 a row, 72 a tall row, 112 a house (and one of 80 in way 3) |
| Counts on the switch | 4.2 to 1 | over 4.5 to 1 |
| Harvest, 26 crops | 3.5 screens | 2.7 |
| Today, May 11 | 2.2 screens | 2.1, with two more jobs on it |
| More | 1.4 screens | 1 |
| Garden sheet | 3 beds showing | 8 |

One mark is still under 4.5 to 1: the Y on Yarrow's tile, 4.3. The name stands beside it.

## The jobs, in presses from the app's icon
Raise House A 4° and send it 3 (7 pressed one by one). Tick a job 1. A named bed 3, or 1 from its job. Next bed 1. A pick 2 and the figure. Run a zone 4. Walk a house 1. The same as round 3, none more.

## Changed, and why
- **Run is water blue** (his word, 8:40 pm: "the irrigation run buttons should probably be colored"), the blue his kept water drawings use for a run. Stop is the same blue in outline.
- **One key.** Flat everywhere; only the − and + that move a house stand on a lip, as `DESIGN.md` has it from his word of Dec 16.
- **A job carries its variety in its name** ("Plant out Contessa tomatoes"), so how many and where fit one line.
- **The three houses** on Today stand under Urgent.
- **The bed's card** follows the crop card he approved the same day (#1123): same plates, figures and order.
- **A garden's sheet starts where the garden ends.**
- **More is one kind of door.** A new page is one more.
- **Day and night apart can be put back together** (round 3 had no way back).
- **A list goes under the phone's clock,** not through it.
- **Letters for flowers with no photograph,** the app's own rule (`js/thumbs.js`).
- **Anything typed into is 18 px,** because an iPhone zooms the page on a smaller box. Round 3's minutes were 15.

## Taken out
- Today: "1 to do", "1 of 9 done", "Done today", the weekday beside the date, the lines between jobs, what Weekly walk and Loose ends are.
- Harvest: the three headings the switch already says, "until Jul 31" (on the crop's page now), the lines between crops, the second line of Undo, and the crop page's own box and Record key (the box on the row is the one place).
- Houses: the wind card (the job is on Today, the wind is in the weather line), "inside 45" on each scale, "humidity not read", "Hold a key to run, or press the figure to type it", the heading Running, the glass house's boiler explanation.
- Map and bed: the list of crops cut off with "…", the count of beds, the heading Gardens.
- More: every line of description, "Drawing beds and moving plantings by hand stay on a computer".
- The notes about the drawing itself are out of the phone's screens, in the strip.

**To weigh:** without the hint, holding + is not told anywhere. Pressing four times still works. The build could say it once, the first time.

## Real, and example
Real: his plan as read Dec 22, its jobs of May 10 and 11 and its picks of July 20, 2027, the tubers short, the houses at 5:04 pm and that day's wind warning. **Example:** that the peppers of May 10 were left, the wind and the house readings on May 11, nine late jobs, House B at 34°, the orders, every weight. Zones and minutes are the kept clock page's July samples.

## Checked, and not
Pressed through by touch in Chrome at 320, 390 and 430 wide: no script error, nothing off the side, no key under 40 px, Send never over a key. **For the first time in WebKit, Safari's engine** (WebKitGTK 2.52): every screen drawn, the set point, a tick, a pick, a zone and a bed pressed, no error. **Not tried:** Safari on an iPhone, its keyboard over Harvest, sun, gloves.

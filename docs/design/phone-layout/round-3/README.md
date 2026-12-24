# The planner on a phone, round 3: the jobs and Harvest (Dec 22, 2026)

A drawing for #1128, not a build. Nothing in the app changes until the owner says "keep it". Nothing here is sent to a greenhouse or a clock, and nothing is saved.

- `Phone-layout-round-3.html`: open it on a phone or a computer. On a phone the dark strip at the top belongs to the drawing: **Screens** lists every screen, **1 2 3** switches between the three ways on Today and Harvest.
- `Phone-layout-round-3.webp`: every screen side by side.
- `page.html` is the source. `data.py` takes round 2's data and the chef link's crop photos (branch `chef-link/round-9`, `chef/fixture/photos`), `build.py` puts them in, `test.py` presses every job through by touch, `shot.py` and `board.py` make the picture.

**The owner's notes on round 2 had not arrived when this was drawn:** his message ended at the heading. They come first in the next pass.

**His answer, 8:30 pm:** "this all looks excellent and just needs a good polish round"; Today is "work first", "tasks that are most urgent". How a pick is recorded he did not say. Not a "keep it".

## The two questions

| | 1, recommended | 2 | 3 |
|---|---|---|---|
| **What Today leads with** | Work. A warning with a deadline is a job with a day on it. Only what can't wait (a house going cold) stands over every page | What is wrong, then the houses, then work: round 2's order | One job at a time, large |
| **How a pick is recorded** | A box on every crop's row; leaving the box records it, with Undo | Press the crop, type, Record | Speak the picks, check them, Record |

- Today 1 over 2: on May 11, 2 pushes the first field job down 100 px, more than a row, and says the dahlia shortage twice. 3 hides the day's list and the grower can't choose his own order.
- Harvest 1 over 2: one press a crop against two. 3 is quickest for many crops but needs a signal and a quiet place; it can be added to 1 later as one key.

## The jobs, counted by touch from the app's icon

| Job | Round 2 | Round 3 |
|---|---|---|
| Raise House A 4° and send it | 7 | **3** (the house on Today, hold +, Send); 7 if each degree is pressed |
| Tick a job | 1 | 1 |
| See what is in a named bed | 3 | 3; **1** from a job on Today |
| Next bed | 1 | 1 |
| Record a pick | not drawn | **2** and the figure; each crop after it 1 |
| Run a zone | not drawn (5 by the kept clock page) | **4** |
| Walk a house | 1, a key with nothing behind it | 1, same; the walk has its own rounds |

## Changed from round 2, and why
- **Houses on Today** are one line of three, there every day, each opening its house.
- **A house's reading and set point share a card.** Keys are 72 by 64 with 16 between them (his word on the walk, 4:57 pm: too tight, jumpy), and keys that size on two cards would have met the send bar on an iPhone. Hold to run, or type over the figure.
- **A job opens its bed**, and back goes to the same place on Today.
- **Record a pick** left Today, since the bar's Harvest is the same press. Walk the houses moved into the last card.
- **Orders** had no door in round 2. It is under More, and Harvest shows what is ordered when something is.
- **Run a zone**: every valve in one list with its minutes and its own Run.

## Rules to carry into the builds
- A box adds a weighing; the figure beside it is the day so far. Nothing changes place after a press.
- One line for a crop in a place. Grape tomatoes count with cherry, and there is no bed on a tomato pick (his word, Dec 17). The app's record wants one planting (`recordHarvest`), so the build needs a record for a house or garden: **T3**.
- Marketable only, no culls box (Dec 16). No forecast is offered in the box: a figure accepted is not a figure weighed. No count of crops not recorded.
- The phone's own keyboard, never one of ours (Dec 22).
- One thing stands over the bar at a time: an alarm, a pick's Undo, a change not sent, the microphone.

## What is real and what is an example
Real: his plan as read Dec 22 (124 plantings; tower rows, crates and trays are not in it), what it picks on July 20, 2027, the jobs of May 11, the houses at 5:04 pm and that day's wind warning. **Example:** the wind warning and the house readings shown on May 11, House B at 34°, the orders, every weight, the spoken words. The zones and minutes are the kept clock page's July samples.

## Checked, and not
Pressed through by touch in Chrome at 320, 390 and 430 wide: no script error, nothing off the side, no key under 40 px, Send never over a key. **Not tried:** Safari (its engine could not be downloaded here), a real phone, the iPhone keyboard over Harvest, sun or gloves, a real voice.

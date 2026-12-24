# Successions, round 11: the brief, the state, the plan

December 23, 2026, about 10:40 pm. **Handed to a new chat before anything was drawn.** Round 10 (`../round-10/`) is the last drawing he saw. Nothing is kept; build nothing.

## His words tonight, verbatim, in order
| When | On | Words |
|---|---|---|
| 7:50 pm | What to start from: beds, amount, short weeks, or choose each time | "all of the above if possible" |
| 9:54 pm | All eleven cards then waiting, Successions among them | "keep all except map" (taken back for Successions at 10:01) |
| 10:01 pm | Round 9 | "successions need an iteration, not sure about the bar graphs, all seems unclear and half baked" |
| 10:11 pm | Every page | "clear useful data that generates actionable insight is our goal, no wordy explanations either" |
| 10:31 pm | Round 10, after its first board | "the look on succesions is attractive but the interface and buttons and everything is quite confusing." |
| 10:32 pm | Round 10, after all boards | "the later succession cards look better sorry I need to finish looking" |
| 10:33 pm | Round 10, way 1 of board 1 | "the enough more enough is quite confusing. but i like the rest of id build this one, its just there needs be a corresponding interface that allows crop to be easily picked and the type of succesion imagined. also I often pick and make successions spatially using visible gaps in map etc." |
| 10:34 pm | The same view | "should there be 'room before' 'room after' in that view as well?" (answered: yes) |

Also said around then, **not clear about what**: "putting too much on one page maybe?" and "just spitballing with you here. it needs another look but you are making progress." Hold this page to them anyway.
Earlier and standing: "I almost start spatially but assigning beds because I anticipate demand and have to think about rotation and ideal location"; "I like the modeling aspect and I like the ability to experiment and be suggested openings"; "farmers have fat fingers"; "something smoother for motion please"; Scout "needs to be super easy to silence".

## What stays from round 10
- **Way 1's picture is the center:** the row of weeks against what he asked, the sowings under it as Timeline bars on the same dates.
- **The calm of the later cards** (board 2: "Enough every week", "A sowing pressed", "Started in the nursery"; board 3's phone): a headline, the weeks, the sowings, one key. That is the page, at full width. Board 1's crowded page is what confused him.
- Nursery time in solid pale green with its words. No dashes, stripes or end lines.

## The brief as it stands
1. **No words over the weeks** (enough, more, none, short, too much all go). Numbers and color; an empty week is an open box, not pressable, with no +. The headline alone names a gap or a glut, only when there is one.
2. **It works the answer out by itself.** No "Do it", "Even it out" or "Find beds". One green key puts it in the plan. He must always see whether this is a trial or in the plan. A changed sowing carries "was Jul 12".
3. **A sowing pressed** shows Earlier, Later, Another bed, Take it out, in place. The laptop may also pull the bar. The rest settles round the change. One thing open at a time.
4. ~~The farm map hidden until Another bed.~~ **Withdrawn at 10:33 pm: the map is how he really works.** Picture and map stand together, way 1 with way 3 under it, and the map is large enough to press beds easily. The four little maps were too small.
5. **Settings in one pressed line** ("Bush beans, 7 lb a week, Jul 12 to Oct 3"), opening one small sheet. Versions A and B, variety choice and Whole farm leave the page: say where they went.
6. **Way in A, the crop then the kind.**
   - Crop: photos, his own first; leading are those sown again and again and those with a gap this season. Type or say a letter to narrow. One press.
   - Kind: small live pictures with his own numbers, not names in a menu: a steady amount every week; a few larger sowings with a pause; the same bed again as soon as it is free (the crop after itself, or crop after crop: radish, beans, spinach); for a date (a wedding, a farm stand weekend). Judge which three or four are real on his plan and which the solver makes today. Say which are new. Each opens on the finished picture.
7. **Way in B, the map of the season's gaps.** Beds with open weeks light up, each gap with how long and when ("Jul 18 to Sep 30"). A time slider or the calendar bar shows the farm in a week, and gaps open and close. He presses gaps in the order he wants (laptop: also sweeps across several); the sowing's number lands on each; the weeks fill live. With no crop picked, a gap shows the crops that fit, best first: time to finish before the next crop or frost, seed on hand, family not just grown there where known. Both ways reach the same page, and he can go back and forth. The kept Map can start it too: select open beds, "Successions".
8. **Room before and after.** On each bed's row the open time before the sowing and after the last picking is open space on the same bar with its length ("6 weeks open"), up to the next crop or frost. Pressed: what fits there, best first; it becomes the next sowing. Label only room long enough for something he grows to finish, worked out from his crops' own days; say the limit here; shorter scraps stay blank. A crop next door within a few days gets its name. Same words and color in the map's gaps. Use the planner's own figures.
9. **Few controls:** one question and one green key at each moment. Presses at rest counted and written on the board (at most three was the rule before the map came back).
10. **Scout:** nothing here by default; he can say "beans every week from July, seven pounds".
11. **Cold read with presses counted** (put it in this file): beans every week from July; "I have these three gaps on the map, what goes there and when"; radish again as soon as this bed is free; move one; undo.

**Hand over:** `succ-r11-1-page.png` (picture and map together), `succ-r11-2-ways-in.png` (crop, kind, map gaps), `succ-r11-3-phone.png`, `succ-r11-4-press-it.html` where both ways in really work. Copies in `/home/claude/shared/out/`. The shared rules are in `/home/claude/shared/BRIEF.md`; the part from 8:35 pm on matters most here. The Map's look and movement: `docs/design/motion/round-2/` on the motion worktree (`/home/claude/a-motion`), whose farm he now calls brilliant. Use its beds and movement.
**Look outside:** sequencers laying out loops, garden apps, "find a time" in calendars, airline seat maps.

## State of the files here
| File | State |
|---|---|
| `solve.cjs`, `crops.json` | **New, done.** 18 of his field crops, every variety he grows, every day it can go in: days and yield, plus every field bed's plantings |
| `core.json` | His field plan of December 21, 2026, in the planner's shape. The live plan may differ by some days |
| `core.js`, `view.js`, `data.json`, `farm.js`, `land.webp`, `kit*.js`, `*.css`, `ph/`, `pic.py` | **Copied from round 10, unchanged.** They still draw round 10 |
| `tools/` | Round 10's two press-through tests, to adapt |
| page, app, boards | **Not written.** A first version for the brief before 10:33 was never saved |

**`crops.json`:** `crops[id] = {n name, k color, f family, pr price, u unit, vs varieties, t: {variety: {day: [sown, first pick, last pick, bed clear, units per foot, 1 if frost cuts it, trays]}}}`; `beds = [{g, n, l feet, p: [{c crop id, v, s sown, a in the bed, h, e, z clear}]}]`. Days count from January 1 = 0. A sowing fits a bed's gap if its day is on or after the gap's first and its clear day on or before the gap's last; units are per foot times the bed's length. Made on one open 20 ft bed (Front Field North 10). **Not yet checked** against `data.json`, which has beans and fennel solved bed by bed: do that first. Trays are for 20 ft. Fennel: Forecast counts three heads in four (round 10 applied that; `crops.json` does not).

## Running it
- `node solve.cjs <repository> core.json crops.json`: 22 seconds.
- `core.js`: `mkCrop(raw, own)`, `rec` (one sowing's days), `give` (units by week), `propose(C, S, sowings, {off, v})` (the planner's answer; a sowing with `hand: 1` stays), `oneMore(C, S, L, {only: bed, week})` (best sowing for one bed), `verdict` (runs of weeks). `S = {want, first, last}` in days. Under 0.2 seconds. Its limits, 80% short and 160% too much, are mine and he has not confirmed them. Moving plantings already in the plan is new: today's solver does not.
- `python3 pic.py b1` pictures `b1.js` into `/tmp/succ-out/b1.png` and lists what spills; `python3 pic.py press` makes one file from `app.js`.

## My plan for the page
1. **Generalize `core.js` to `crops.json`:** weeks from April 12 (day 101) to early November, 30 columns; `asked(S)` becomes a function by kind.
2. **Kinds.** Every week: `propose`. A few big ones: `propose` with only certain weeks asked. Same bed again: chain the crop in one bed, each sown the day the last is clear. For a date: one week asked. Today's solver already does the first two (by amount, by days apart) and the third for one crop (`reach: 'refill'`). New: crop after crop, and a date as a way in. His plan already does crop after crop: radish then room in the Extension, cucumber then radish, onion then bok choy.
3. **Laptop at 842 high,** four sowings: bar 74, back key and the ask line with the green key 76, headline with "Not in the plan yet" or "In the plan" 60, weeks 60, months 44, rows 44 each, then the map about 330 with its week slider. On the way in from the map the map takes the whole page, in two rows of gardens, so a gap's dates can be read on the bed.
4. **Two modes under one page:** from a kind, the planner fills and settles after every change; from the map, only what he presses is sown, each on the day that best fills the weeks still empty.
5. **What fits a gap, ranked:** finishes before the next crop and frost; then dollars; lower when the crop beside it is the same family. Seed on hand is not in this data: say so, don't rank by it.
6. **The green key turns into Undo** once pressed, so a finished plan can't be taken for a trial. Undo also stands there after any change.
7. **Phone:** the line, the headline, the weeks, the sowings as rows; the map with a week stepper and its gaps as wide rows under it.

**Outside, looked at tonight:** [Citymapper](https://citymapper.com/) (one question, one Go), a [Polestar configurator](https://www.polestar.com/us/configure/polestar-3) (always a finished car; you change one part; read, not seen), [Flighty](https://flighty.com/) ("was 11:30pm" on a change), Things (its front page only). Sequencers and seat maps: round 9's README.

## Still open for him
**His beans, whatever the drawing:** the plan of December 21 has none August 2 to 29, then about 21 lb a week September 5 to 27. The same four beds even out with **Pool Garden 5 sown June 7, Pool Garden 4 June 28, Pool Garden 6 July 19** (all July 12 now): 6 to 8 lb every week, July 12 to October 3. Not yet answered; nothing was changed.

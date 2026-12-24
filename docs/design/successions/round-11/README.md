# Successions, round 11

December 23, 2026, about 10:40 pm. **Turned down by him at 11:37 pm. See State.**

## State
**Turned down, parked.** His words, December 23, 11:37 pm, after the three boards: **"Hard no on the succession page, back to drawing board."** He gave no reason yet: ask before drawing again. Everything below describes the turned-down drawing. The working out stays useful.

**To run the solver** (from this folder, Node only):
1. `node solve.cjs <repository> core.json crops.json` works out every crop, variety and day from the plan in `core.json` (22 seconds).
2. `node beds.cjs <repository>` adds what wider beds give (3 seconds). Always after step 1, which writes the file afresh.
3. `node check.cjs <repository>` compares the file with the planner (5 minutes).
4. In code: `E=require('./engine11.js')`, `F=E.mkFarm(require('./crops.json'))`, `C=E.cropOf(F,'bean_bush')`, `U=E.usual(C)`.
5. `E.KIND.week(C,U)` (or `big`, `bed`, `day`) gives `{S,L}`: what is asked and the sowings. `E.give(C,L)` gives the weeks, `E.fits(F,gap,bed)` what fits a gap.

**`crops.json` checked against the planner:** 15,660 sowings asked in all 87 field beds; 1,877 the same in dates and yield, none different, none offered that the planner refuses. All 49 plantings of these crops in his plan and 394 bean sowings in his own beds match. One fault was found and mended first: 4 ft beds give a third more of five crops. Details further down.

**Not finished:** the page to press was never handed over; its last changes (the kinds' cards, Undo in the phone's sheet, the round crop photo on each bar, the settled farm colors) are partly made or not made, and not tested. Its movement was never looked at.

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

## What was drawn
| File | What |
|---|---|
| `succ-r11-1-page.png` | The page: at rest, a sowing pressed, room pressed, in the plan |
| `succ-r11-2-ways-in.png` | The crops, the four kinds, three gaps pressed, the page they give |
| `succ-r11-3-phone.png` | Both ways in on whole phones |
| `succ-r11-4-press-it.html` | Not handed over; `build11.py` makes it as it stands |

**One page, two halves, always in the same place.** Left: what is asked, the weeks, the sowings. Right: the farm. Whatever is pressed on one side lands on the other. The README's plan had the map under the picture; side by side both are large enough to press and neither moves when the other fills. The left half is as wide as the round 10 cards he said "look better".

**The farm.** Each bed is as long as the season, April at the head, as his Map's "Whole season" already stands its crops along the bed. So a gap is a real hole in the bed, at its real length, and no week slider is needed. White is open and can be pressed; planted ground steps back; room too short for anything he grows is bare soil. Colors, joined neighbors and level names are the shared look's (`shared/kit/farmlook`, way B).

**The four kinds**

| Kind | What it does | In today's solver |
|---|---|---|
| Every week | An even amount; his own plantings may move, open beds are added | Partly: by amount or by days apart. Moving what is already planned is new |
| A few big pickings | Twice as much, then weeks off | New (days apart comes near it) |
| Same bed again | Sown again the day the bed is clear | Yes, for one crop (`reach: 'refill'`). Crop after crop is new: press the room |
| For one week | A large picking in one week | New |

**In the plan or not.** "Trial" in amber, white numbers. "In the plan" in green, green numbers. One green key, which gives its place to Undo.

**Which gap is worth naming.** Something he grows in the field has to be sown, picked and cleared before the next crop, and picked by November 7. The shortest is 49 days (lettuce, kohlrabi).

**What fits, best first:** dollars at his prices; less than half counted when the crop before or after is of the same family, and the row says "same family there". Seed on hand is not in this data, so it is not ranked.

## Presses
Three keys at rest: back, the line that says what is wanted, the green key. The sowings, the room beside them and the open ground are pressed too.

Pressed through by a script in Chrome.

| Job | Laptop | Phone |
|---|---|---|
| Beans every week from July, into the plan | 3 | 3 |
| Three gaps: what goes there and when, into the plan | 5 | 9 |
| Radish again as soon as this bed is free, into the plan | 3 | 6 |
| Move one | 2 | 2 |
| Undo | 1 | Failed: hidden under the open sheet. Mended, not tested again |

## Is `crops.json` right? Checked against the planner's solver, December 23
`node check.cjs <repository>`, five minutes.

| Compared | Result |
|---|---|
| His beans in their four beds, every day (`data.json`) | 394 sowings, all four dates and pounds the same |
| Every planting in his plan of these crops | 49, all dates the same |
| All 18 crops, first variety, in all 87 beds as they stand in his plan, one day in 21 | 15,660 asked. 1,877 the same in dates and yield, none different. None offered that the solver refuses. 172 the solver allows are left out: they clear the bed after December 31 |
| Beans in open beds, and fennel (`data.json`) | Two days and five days apart: round 10 solved those with no variety named. Not a fault |

**One fault found and mended:** beds 4 ft wide (Pool Garden, Hill Garden, Glass Front) hold a third more snap peas, sunflowers, zinnia, cosmos and strawflowers a foot than the 20 ft bed the file was made on. `beds.cjs` measures it and writes `beds[].x`. `core.js`'s answer for beans (Pool Garden 5 June 7, 4 June 28, 6 July 19) comes out the same from the new file.

## Real, and not
- **Real:** beds, plantings, days, yields, prices: his plan of December 21, 2026. The live plan may differ.
- **Mine, not confirmed by him:** a week is full from 80% of what is asked, too much from 160%; the amounts each kind starts from (his own usual week, doubled, or three times); two weeks off; fennel at three heads in four, as Forecast counts.
- **Tidied:** the gardens stand closer together than on his land, Pool Garden's three rows of four stand in one row, and Extension's beds stand up. Berry Patch Small (berries, full all year) is left out.
- **Left the page:** versions A and B, the variety choice, Whole farm. Variety belongs in the bed card; versions in Undo until he asks.
- **Not drawn:** pulling a bar, sweeping across gaps, typing to narrow the crops, a crop he has not grown in the field, the start from the kept Map, Scout's sentence, houses and towers.
- **Slips to know:** when a crop from another family of weeks is put in the room, the weeks go on counting the first crop only. Only the figures at the foot add both.

## Switched off
| Feature off | What goes | What closes up |
|---|---|---|
| Nursery | "trays" dates | The bar says "Plant" alone |
| Prices | Dollars at the foot and in "What goes here" | Ranked by pounds |
| Map | The right half, "Another bed" | The left half takes the width |
| Scout | His key in the bar | |

## Outside, looked at tonight
| Example | What was taken | Where |
|---|---|---|
| [Ableton, Learning Music](https://learningmusic.ableton.com/make-beats/make-beats.html) | An empty box is the button | White gaps |
| [Cal.com](https://cal.com/) | Only the times that work can be pressed | Beds that can't take the crop go quiet |
| [Citymapper](https://citymapper.com/), Flighty ("was"), a car configurator | From earlier tonight: one question, one Go; what changed; always a finished answer | The kinds, "was Jul 12", each kind opens finished |

Only four were opened in this round, not six to ten.

## Files and running
`crops.json` (from `solve.cjs`, then `beds.cjs`), `core.json` (his plan). `engine11.js` works it out, `app11.js` draws the laptop, `phone11.js` the phone, `act11.js` is every press and the movement (one spring, 0.56 s), `s11.css`, `beds11.js` (bed places), `parts11.js`.
`python3 build11.py` makes the page in `/tmp/succ-out/`; `tools/shots.py tools/states.json` pictures its states; `python3 boards11.py 1` (2, 3) makes a board; `tools/press-r11.py` presses the jobs.

## Still open for him
**His beans:** the plan has none August 2 to 29, then about 21 lb a week in September. The same four beds give 6 to 8 lb every week, July 12 to October 3. Not yet answered; nothing was changed in his plan.

# Climate: Season, coming week and doors (#826, #824)

**Kept by the owner, December 21, 2026. Not built.** Season is `season.html`. Coming week and Doors are in `index.html`, as approved at 1:21 pm; its Season tab is the first round and is replaced. **No building before Tuesday, December 22, 9 am** (his word, 2:18 pm). Build issues: #1021 (the figures), then #1022 (the screen); Doors is #824.

- **Season** is a new tab on a house's page: eight readings of the season, one sentence, one figure, one chart and one action each.
- **Coming week** and **Doors** join the Readings tab. One line a house goes on the Climate main page.
- Season and coming week use House A's 2026 record from `docs/data/houses-climate-2026/`. The two weeks are replays by the rule in #1008, with "Show what came". The weather used is what came, not a forecast issued beforehand.
- Door states, times and the routine are made up. The gust figure is the forecast for December 24, 2026.
- The style is `docs/design/water-and-steering/STYLE.md`.

## The owner's answers, December 21, 2026, 1:21 pm

- **Coming week** and **Doors**: approved as drawn in `index.html`.
- **Season**: approved, except the leaf mold chart: "I hate the look of the damp enough leaf mold chart, it needs serious improvement".
- **Round 2** (the damp chart as one line in a zone): 1:31 pm, "getting closer on this info display, please sharpen it up more. think, what info does the user most want to see? I like the increased visual simplicity but it needs more thought".
- **Round 3** (the house against what was possible): 1:38 pm, "one more iteration, more distinction between current conditions vs predict with changes. couldnt you also represent all the houses on one chart if needed? just want this simple intuitive and streamlined".
- **Round 4** (bars for every house, one house's season line below): 1:47 pm, "better, a little busy but going in the right direction!".
- **Round 5** (bars alone at first, a house's season behind a press): 1:51 pm, "more directional arrows indicating nudge, more clarity on suggestions impact, more actionable items. no waste chart or display of data. one more deep iterative improvements".
- **Round 6** (2:06 pm: "this is MUCH better! do one more iterative polish of this please"). The page became a list of six changes, not charts. Each has three arrows: the kept chevron badge (up or down, one chevron a little, two a lot), the setting now to the setting to go to, and what it takes off. Three totals on top move as a change is ticked off or on, and each change's arrow is what it adds after the ones above it, so they add up exactly. One press puts the ticked ones on To do. No season line, no bars by house: a house's tab shows its own.

- **Round 7**, the polish, (2:18 pm: "one more polish round and then mark and save for building"). Settings, arrows and effects line up down the page; ink is what the grower chooses, green is 2027, grey is 2026, amber is a cost. The three totals stay in view while scrolling and move in place when a change is ticked; pointing at a change lights its own share of them. A change that is off stays readable. On the phone a change takes two lines. One change was added, **off until ticked**, under "Your call": warm House A on late-summer nights. Its figures: `season-figures.py`, with House A's heater hours by day from the climate archive in `season-house-a-heat.txt`.

- **As kept** (`season.html`): the last polish. The three checks give their hour at the test and say they count only if a fault is found and fixed; the gas total says which houses it covers; settings sit closer to their names.

## The kept drawing: settings that move (chosen December 21, 2026, 3:55 pm: "Build the one you just improved")

`season.html` is now the second look, drawn at 3:41 pm. It replaces the list kept at 2:18 pm, which is in this file's history. Each setting is a control he moves: gray is 2026, green is 2027, the arrow between them is the nudge, and the crop guide's range is marked on the scale. The three checks are questions with two answers and count only when a fault is found. **No building before Tuesday, December 22, 9 am** still stands.

### As built, December 22, 2026 (#1022, `js/climateseason.js`): where the page departs from `season.html`
Kept by the owner as built, December 22, 1:41 pm.

The page's figures are the planner's own rules (#1021, `seasonTotals` and `seasonChanges` in `js/farmcore.js`), which replace every figure below.

- **Each setting says what it costs the crop, and each figure its likely range.**
- **"Vents 7% at dusk" is "Let the houses dry themselves at night".** In 5-STEP the vents open only over the set point, so 7% from dusk cannot be set. The controller's own Dehumidify mode vents, warms and vents again over a humidity set point; it is set at the panel. The effect is an air-exchange estimate, not measured on that mode.
- **Shade is gone.** The cloth is white, 20%, on the east side of Houses A and B below the ridge vent, hung about late July 2026 (the owner, Dec 22). It cannot be pulled over on a hot day, and a ridge vent leaves no place for a full cover. In the 31 days after July 25 the day's high stood as far over outside in House A as in the 30 before (12.3 and 12.2 °F) and 1.5 °F less in House B (13.9 and 15.4).
- **House B's unlogged heat is asked about, never priced.** From Sept 23 to Nov 15 the house jumped 5 °F or more in 4 minutes about 750 times at night with both controller heat outputs off, mostly from about 67 °F; it stopped on Nov 18 at about 4 pm. In December the same jumps start near 42 °F, as a 40 °F thermostat should. The vents stood open against it, so the air's warmth does not say what it burned.

| 2026 record, middle case | Damp nights, A and B | Days over 90 °F, three houses | Gas the controller burned, A and B |
|---|---|---|---|
| As it was | 234 | 172 | $6,590 |
| Day heat 68 °F and drying at night | 140 (126 to 155) | 172 | $4,540 ($4,400 to $4,620) |
| And the faults found and fixed | 138 (125 to 153) | 148 | $4,570 ($4,440 to $4,660) |

**Three corrections to the 2:18 pm list** (`season-figures.py`):

| | 2:18 pm list | Corrected | Why |
|---|---|---|---|
| Vents at dusk | 137 fewer damp nights | 94 | Vents or louvers were already open for over half the night on 87 of House A's 150 damp nights and 45 of House B's 84. Only the shut part of a night can gain |
| House A's day heat at 68 F | $2,530 | $2,050 | June to September claimed more heat than Heat 1 burned while the house was already at 68 F. Each month is now capped at that |
| House B's vents | 4 F hotter than House A | 3 F | Same hours, both houses' vents at 90% or more: hotter in 203 of 225 h, by 3 F |

### The estimates in the 2:18 pm list (superseded where the table above differs) (April 2 to November 12, with 2026's weather)
| Change | From | To | Effect |
|---|---|---|---|
| Test House A's Heat 1 | Sept 10 to 25, 3 F over outside on 14.5 h a day | 12 F, as the two weeks after on 5 h | 16 fewer damp nights |
| Check House B's vents open all the way | 16 F over outside with vents sent to 90% or more | 12 F, as House A | 30 fewer days over 90 F |
| Find what else heated House B | nights at 71 F on a 65 F set point, Sept 21 to Nov 18, Heat 1 nearly off | 65 F | $160 of gas at the least; 11 more damp nights |
| Turn House A's day heat down | day set point 74 to 80 F | 68 F, cooling steps raised so vents still open at 75 F | $2,530 of gas |
| Open the vents a little at dusk | shut | 7%, the vents' own first step | 137 fewer damp nights; $200 more gas |
| Pull shade by 9 am on hot days | no cloth (taken, not known) | 50% | 86 fewer days over 90 F |
| *Off until ticked:* warm House A on late-summer nights | night set point 65 F, July 20 to September 9 | 72 F, with the vents open a little | 22 fewer damp nights; $90 more gas; nights about 3 F warmer |

- **Day heat:** a day's heater hours by day go with how far the set point is over what the house holds unheated (5 F over outside, House A's own in December). 68 F is the middle of the crop guide's 66 to 70 F (`js/cropguide.js`, Ontario 836C). September 10 to 25 is left out, when Heat 1 may not have been burning. At 66 or 70 F instead it is $2,680 or $2,360. It replaces "Heat later at dawn" ($240), which it covers.
- **Vents:** one more air change an hour in a 26 x 48 ft house taken as 10 ft high. That 7% gives that much is not measured.
- **Late-summer nights:** the owner saw leaf mold in House A in the last week of August. After the vents, 36 of those 52 nights are still damp; a 72 F set point leaves 14, and 73 or 74 F gains little more. Those nights already averaged 69 F against the crop guide's 62 to 65 F, so it is his choice, not a recommendation.
- **Gas** is Houses A and B at 2 therms an hour and $1.977 a therm, not checked against a bill.

### The estimates in rounds 4 and 5
- **Vent on damp nights:** a vent open a little clears half the extra damp (one air change an hour becomes two). A newer closed greenhouse leaks 0.5 to 1.5 air changes an hour (University of Wisconsin Extension); two to three an hour is the usual winter rate for humidity (UF/IFAS AE030). Not measured in these houses.
- **Shade:** the energy a cloth keeps out is about half its shade rating (UMass Extension, shade for cooling greenhouses), so 50% shade takes a quarter off the rise over outside. Only on days over 90 F.
- **Morning heat: a correction.** The controllers keep standard time all summer. By farm time House A's morning rise was at 4 am from June to October, not 3. The hour grids in `docs/data/houses-climate-2026` are in the controller's time, so "347 h before sunrise, about $1,371" in `index.html` is too high. Starting an hour before sunrise saves about 60 h, $240.

# Climate: charts, round 5 (December 22, 2026)

Not to be built until the owner says keep it. Round 4 is in `round-4/`; rounds 1 to 3 beside it. `pages.json.gz` and `data.json` here are shared by all of them.

His words, 7:24 pm on round 4: "i like s2 and s3. this is a conceptual improvement but still falls short, keep iterating and improving" (`liked/`). For round 5: fewer, larger graphs, each making one point; a graph that suits its measure; ticking a step moves what it affects; one short list, not repeated under tiles; opening a tile shows something new.

`drawing.html`: House A, three moments, computer and phone. The house and one list, then three graphs. One look, made from round 4's light tiles; the wall's clock face and arc are kept where they fit.

| | Graphs | Opening shows |
|---|---|---|
| Damp night | Humidity against 85%; wet-leaf hours adding up to gray mold's 5; leaf mold's average on its bands, a week ahead | How much heat is enough (slider); 14 nights as drops; which clock hours are damp |
| Hot day | Inside against outside, today and tomorrow; hours over 85 °F as spans; pull on the crop (VPD) as an arc | When doors help most; House B beside House A; VPD through the day |
| Tonight | Gusts as a hill with the hours left; House A against House B; what the backup heater's gas buys | Thursday every three hours; yesterday against today; gas each night |

## The sums (`node round5.cjs`)
- **Damp night.** Vents take the inside dew point to the outside one; heat takes the air to 72 °F; each is given an hour, an assumption. Dew hours are `js/diseaseweather.js` run on the changed readings: 12 as it is, 10 with vents alone, 1.5 with heat. Humidity at 4 am: 97, 94, 85, 82%. All at best: the crop's moisture is not counted.
- **Leaf mold.** 10.2 now. One dry night: 9.7, back over 10 on the fourth day. Seven: 6.6. Heat alone sits on 85% and is counted as damp.
- **Hot day.** Open doors bring the house to the outside air and no lower. Tomorrow over 85 °F from 11 am instead of 8, 8 hours instead of 11. VPD 4.0 to 2.6 kPa.
- **Gas tonight, $2 to $4:** heat lost through the skin until 7 am, low if it holds the 40 °F forecast, high if it holds 44 °F as it did last night. The same sum gives $4.3 for last night; the service's burner estimate gives $3.6.

## Corrected from round 4
- Vents alone: 94%, not 91% (that had assumed the house a degree warmer than it was).
- "11 h over 85 °F today" was the last 24 hours. July 3 ran 12 h by the calendar, 7 of them by 2 pm.
- Weekday names are gone from the record: the page stands in 2027 on 2026's readings.

**Stand-ins:** outside air by the hour on the two 2026 days (drawn from the daily figures), and so every "with the step" figure that uses it; heat, vents, louvers and doors on those days. What the page shows after "now" on those days is what House A did next in 2026, standing for a forecast. "Level with B" is what House B did, if the peak fan was the cause, which is not confirmed.

**Dropped:** the beds (all stand-ins), shade cloth in 2026 (a season finding), "no pruning" and "last watering" as steps (nothing on the page moves with them; pruning is in the gray mold detail).

**Not drawn:** All houses, House B, the glass house.

`build.py` (set `LRF` for another checkout), `check.py` (every mix of steps and every detail at six windows, 360 to 2560), `shot.py damp-d-110`. Not on a real phone.

## Raised while this was drawn (7:43 pm): "should leaf mold risk be broadened to disease risk, being able to switch between diasese profiles and models"
Not drawn yet. `js/diseaseweather.js` already holds eight crop-and-disease rules (tomato, cucumber, lettuce, basil). Run on House A's August 2026 as if each crop stood there, nights at the top level of 31: leaf mold 25; tomato gray mold, cucumber downy and basil downy mildew 18 each; lettuce downy mildew 16. All read the same wet hours, so they mostly rise together. Cucumber powdery mildew never fires: it has no weather trigger. Claude's recommendation: "Disease risk", the diseases of the crops standing in that house, worst first, switch between them; one model each, never a choice of models. The leaf mold tile's two-week average is a different measure from that file's leaf mold rule; one has to be picked before a build (#1018).

# Climate: charts, round 4 (December 22, 2026)

Not to be built until the owner says keep it. Round 3 is in `round-3/` (its `build.py` reads `pages.json.gz` and `data.json` from this folder).

His words, 6:33 to 6:42 pm: "i want the information display widgets charts graphs", "dont go on a wild goose chase with 3d renderings. im happy enough w current house renderings", "rich in clear data that points to actionable insights and is understandable at a glance and its beautiful to look at", "make the data count. useful insights, clear actions", "botrytis risk would also be great, and time with dew on leaves". So the view inside the house (6:14 pm) is set aside; the house is drawn as it is today.

`drawing.html`: House A, three moments (tonight as read, July 3 and August 21 of 2026), two versions.
1. **Light tiles** (recommended): white tiles in the planner's look.
2. **The wall**: one dark board after the picture he liked (the Gothic Arch one), the day as a face, risk as an arc with an arrow to where acting takes it. Fewer tiles; no beds, no dew hours by night.

Every tile is one figure, one picture and one line saying what to do. The first tile holds the house, what acting changes, and a list to tick. A press opens a larger graph and how it was worked out; "What dries it tonight" opens a heat slider. Humidity and both molds speak for the whole house; a bed takes color only from its meter or the walk.

## Findings (`node insights.cjs`; js/diseaseweather.js as it stands)
- **Dew hours**, worked out from air temperature and humidity (a leaf counts wet about 2 °F from the dew point; close calls count half). August 17 to 20: 9.5, 8, 8, 4 hours; August 21: 12. He saw leaf mold about the last week of August.
- **Gray mold**: the planner's own line, 5 effective wet hours at 55 to 77 °F. 5 of the 14 nights before August 21 passed it, and **24 of 30 in September**. No gray mold is on record for House A, so the line is unproven and must not become a nightly alert.
- **Leaf mold**: one dry night takes the two-week average under 10, six take it under 7 (arithmetic, `damp-data.py`).
- **Heat to 72 °F with vents cracked**: 82% at best, no dew hours, $2 to $5 of gas from 9 pm to 9 am. Gas: 2,700 sq ft of skin at 0.6 Btu an hour a sq ft a °F, 2 to 10 air changes an hour, 4 °F, 82% efficiency, $1.977 a therm. The crop's moisture is not counted.
- **Shade cloth**: on the 11 days in each stretch that reached 80 °F outside, House A's high ran 10.7 °F over outside on July 1 to 20 and 11.8 °F on August 1 to 20. The cloth (20 ft, east side) went up in late July. Air temperature only.
- **Heat**: first over 85 °F at 8 am on July 2 and 3; 10 am or later in the two weeks before.
- **Tonight**: House A 12 °F cooler than House B at 12:30 pm; gusts of 35 mph (the planner's line) from about 6 am Thursday, 58 from about 1 pm.

**Stand-ins:** the beds; heat, vents and louvers on the two 2026 days; outside air by the hour on those days (drawn from the daily figures), and so 91%, 82% and 93°; August 21's 12 hours are what the house did next. **Checked:** 155 screens at five widths, 360 to 2560: no errors, nothing cut off. Not on a real phone.

`build.py` (set `LRF` for another checkout), `check.py`, `shot.py`.

## After round 4 (December 22, 2026, 7:24 pm)
His word: "i like s2 and s3. this is a conceptual improvement but still falls short, keep iterating and improving". `liked/` holds the two sheets by those names: s2 is Tonight on the computer, both versions; s3 is the phone (damp, hot and tonight in version 1, damp in version 2).

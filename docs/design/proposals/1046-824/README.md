# Climate: Setup, doors and shade cloth in one drawing (#1046, #824)

**Round 6 of #824 and round 3 of #1046, December 22, 2026.** Not to be built until the owner says keep it. His word that day: "Yes, merge the two drawings: Setup holds what is set once, each house's Controls holds what changes." It replaces `design/doors-and-shade-cloth` (round 5) and `design/climate-setup-1046` (round 2).

`drawing.html` is the real Climate page (main with #1043 and #1071), captured for Dec 22 as read and for July 2 and August 28 of the 2026 record put on 2027's calendar, at 390, 1280 and 1707 wide, with the new parts put in. Open it in a browser; nothing else is needed. The dark bar at the top is the drawing's.

| Where | What it holds |
|---|---|
| Climate, **Setup** (a third page beside Now and Season) | What each house has: heat, air, doors, net, shade cloth, size. One row a thing, opened in place; the house drawn end on beside it. The Equipment tab in each house goes |
| A house's **Controls**, "Worked by hand" | Each door Shut, Half or Open (press or slide the leaves); the cloth on or off, on one line of the season; Scout's word on each |
| **All houses** | One line a house, and what is late |

One record of each thing: Setup writes it, Controls and the pictures read it.

**Mended from the two drawings:** fuel is natural gas; the cloth is white, 20%, 20 × 48 ft; "Whole roof" only where there is no roof vent; a door is 8 ft wide, two leaves; House B's cloth does more on the west; no dashed outlines; one surface with hairlines in place of boxes in boxes; one season line in place of three charts; the planner's calendar in place of the browser's date boxes; the cloth is one screen on a phone.

**His answers, Dec 22, 3:00 pm:** the heaters of A and B are 150,000 Btu/h (Rimol's list, two UDXC-150), on natural gas. The running planner still counts 200,000, 2 therms an hour: `js/housesdata.js`, `js/farmcore.js` (three places) and the Season page's note. "some farmers may cover whole roof, so that should be an option though not in my case because of the roof vent": Side offers Whole roof on a house with no roof vent, and Both (two pieces) on a house with one.

**Open:** the cloth's weave is not said.

**Made up or estimated in it:** who opened which door and when; the outside temperature by the hour and the wind on the two example days; the usual door day (a suggestion, not his routine); the cuke house's height; the places of the fans and heaters on the end wall, which are moved apart so each can be pressed. "4 to 6×" is 88 × 0.25 to 0.35 × 64 sq ft × 8 mph, over the shutter fan's 2,697 cfm. The light the cloth takes is worked out as in round 5.

`python3 capture.py` (after `sh tests/setup.sh` on a clone holding #1043 and #1071), `python3 build.py`, `python3 check.py`, `python3 shot.py d p w`.

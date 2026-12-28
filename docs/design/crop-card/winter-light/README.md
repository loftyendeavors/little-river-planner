# A first pick counted by winter light, round 1 (December 28, 2026)

**Answered:** "Yes to this but still needs more visual polish" (review book, Dec 28, 2026, 3:37 pm). The estimate and its rules stand; its look is drawn again in `round-2/`, which waits for an answer. Nothing is built. #351.

**The ask** (review book, Dec 28, 2026): the crop clock's estimate beside the planned date (12:03 pm), and, once the clock was found to repeat the planned date for any new sowing, "A new estimate that counts winter light" (12:13 pm). It moves no planned date, no forecast and no chef's offer.

**The page's question:** sown in deep winter, when will this really ripen?

- **The bed's card on the Map:** one line under "Pick May 24 to Jun 6": "Likely from May 7 to 27, by winter light".
- **All details:** the same days under First picking. A press says where they come from, how far the plan is from them, and that the plan stays as it is.
- **On the Map's one card** (`docs/design/screen-review/round-1`, kept the same day, not built when this was drawn) there is one place for it, not two: under First pick, with the same press. The line under "Pick May 24 to Jun 6" goes with the short card.
- **Nothing** on any other crop, on a tomato sown from April to September, or outside a heated house.
- Tried and left out: a mark on the year's strip. It fell on the grip that pulls the last picking.

## How the days are worked out

Days from sowing to the first ripe fruit = 81.7 + 1003.5 / L. L is the mean energy of the sun above the clouds over the first 84 days from sowing, at 41.63° N, in MJ a square metre a day. The range is 10 days either side. Fitted to seven sowings in heated New England houses:

| Sown | First ripe, days | The line is off by |
|---|---|---|
| Oct 25 to Nov 25 (UConn) | 154 to 161 | 3 |
| Dec 15 to Jan 15 (UConn) | 133 to 140 | 3 |
| Jun 15 to Jul 15 (UConn) | 112 | 3 |
| Dec 30, 1999 (Connecticut station) | 123 | 11 |
| Jan 8, 2001 (Connecticut station) | 132 | 2 |
| Jan 30, 2002 (Connecticut station) | 122 | 2 |
| Mar 18, 1999 (Connecticut station) | 108 | 2 |

Sources: M. Gent, Connecticut Agricultural Experiment Station Bulletin 990 (2003), page 5; R. McAvoy, University of Connecticut, "Scheduling a greenhouse tomato crop".

| Sown | Planted | The plan's first picking | By winter light |
|---|---|---|---|
| Feb 1 | Mar 29 | Jun 7 | May 22 to Jun 11 |
| Jan 6 | Mar 15 | May 24 | May 7 to 27 |
| Jan 6 | Feb 17 | Apr 28 | May 7 to 27 |

The last row is why it is worth having: the planner counts 70 days from planting whatever the season, so a crop planted out small in February is promised too soon.

**Weak:**
- Seven sowings are few, and one is 11 days off: a warm, sunny spring that ripened early. A year like it falls just outside the range.
- It counts the season's usual sun, not this year's weather, lamps over the seedlings, or how warm the house is kept.
- Not checked against the farm's 2026 crop: its sowing and planting days are needed.
- **Full-size tomatoes only.** Nothing was found for cherries, cucumbers or lettuce that could be used, so they show nothing.

**Pictures:** `phone-short.webp`, `phone.webp`, `computer.webp` (sown Jan 6, planted Mar 15) and `phone-too-early.webp` (planted Feb 17), made by the planner itself on the made-up farm with one House A bed put on those days. To make them again: `sh tests/setup.sh`, copy its app folder, `python3 -I patch.py <copy>`, `node look.cjs <copy> <pictures>`. The planner's own dates came out the same with the estimate on. It has no checks and was not tried on a real phone.

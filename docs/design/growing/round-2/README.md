# Houses & fields, round 2: the pages that were not drawn

December 23, 2026, night. The section is kept (9:54 pm, #1306); these four pages complete it. **Not kept yet.** Nothing in `js/`, `css/` or `worker/` changed, no greenhouse tool was used and nothing was sent.

| Board | Holds |
|---|---|
| `houses-r2-1-autopilot.png` | What Autopilot asks, what it may do, what it did; handing over a house; Climate switched off |
| `houses-r2-2-air.png` | What comes on when, as one scale; weather and alarms; damp air; closed up for wind; the glass house |
| `houses-r2-3-feed.png` | Today's fill, the other eight Dosatrons by the day they run out, the steps of a fill |
| `houses-r2-4-clocks.png` | The clock that is off, the week of all four, a run by hand, suspending |

Where they open: Autopilot from Overview; What comes on when from a house's "Vents and heat"; Feed and Clocks from Equipment and from the word Water or Feed. The bar has his order of 10:02 pm.

## What Autopilot may do, as decided
| Thing | On the board | From |
|---|---|---|
| Day, night and pre-dawn heat | He chooses for each house: Suggest, Autopilot, Hold | `HC.mayPilot`, the Climate page's own rule text |
| The week's one move, vents, fans, switches, alarms | Always asks | Same |
| Water: the week, and any extra run | Always asks; "never automatic" | PRODUCT.md, Dec 16 to 18 |
| A recipe | Always asks, and he mixes | "A Dosatron is always a hand job" |
| Glass house | Suggest and Hold only: there is no crop to steer by. Never under 50° | `lever()`, Dec 16 and 18 |

**The Autopilot key can't be built yet.** PRODUCT.md: "Autopilot-on ... not offered until the Houses service can send them", and on Dec 22 "Autopilot still only suggests". So the board shows both: "once it can send to the houses", and "Today, it only suggests" with two keys. The log lines "By itself" belong to the first.
- **Hold** is today's "Lock settings": nothing goes to that house, his own changes included; alarms still sound.
- **"By hand"** (today's third mode: suggest nothing) is **dropped**. Refusing a suggestion once keeps it away until its reason changes.
- A phone message at each change Autopilot makes by itself is my proposal, not decided.
- The steering levers (Balance, Speed) and the limits open behind "Change the limits". **Not drawn.**

## Real
- House A's air by the hour, July 6 to 8, 2026: 76° at 8 am, the line after it, and **39 hours under 0.4 kPa**, July 6, 4 pm to July 8, 7 am (`houses_ab_hourly_2026.csv`; the 0.4 line is that data set's own `vlo`).
- **Warmer late-summer nights, 65 to 68°:** 5 to 10 fewer damp nights in House A and $20 more gas, `seasonTotals` on the 2026 record with day heat 68 and drying already accepted (low 101 to 91, middle 91 to 83, high 81 to 76). The same run gives the page's known 234, 140, $4,950 and $3,430.
- Drying stays off until September 1, because outside air is as damp in summer (`climateseason.js`). It is set at the controller.
- What each output works, the 40° backup, the boiler's 50° and the cold message at 45°.
- Limits: tomato nights 63 to 67°, pepper nights 61 to 65°, 3° a day, from the crop recipes.
- Nine Dosatrons, their products, 20 gallons, 1:200. Weights are the planner's rule times the water to add: 1 lb a gallon of calcium nitrate and of 4-18-38, 0.625 of Epsom salt; 19.6 lb of 17-5-17 a tank for 100 ppm N. Potassium 189 to 203 ppm and 110 to 138 ppm are worked out.
- Four clocks and the gardens on them.

## Examples
Set points and alarm figures, vent steps, the 5° second alarm; every suggestion and log line; tank levels and fill dates (the kept Feed drawing's, moved on six days); the sap test; tank 2 drawing slowly; 56 lb for July 15 (three tanks, less what is left in them); minutes a day, the extra run, when a clock runs; clock 205 being off. Stations are shown by garden: clock 175 has nine, two of them the Orchard, which is not in the plan.

## Left out, because nothing would be done differently
Timers and misting in House A (nothing is joined to them; the row returns where something is). Vent travel time (behind "Change"). Days over 90° (no setting here changes it; Doors does). Gas so far. VPD as a figure of its own. "What's in the water", the recipe record and fertilizer on hand are kept as they are, behind their keys; not redrawn.

## Switched off
| Off | What goes | What closes up |
|---|---|---|
| Climate | House rows and "May do" on Autopilot, the whole air page | Autopilot keeps Asks and Did (drawn). The bar's place becomes Water |
| Water and feed | Water and recipe rows, Feed, Clocks | Autopilot leads with the house's move; Equipment closes up as in round 1 |
| Both | Autopilot itself | Nothing points to it |
| One tank, one clock | The grid, the week's headings | The one stands alone |

## Watch out
- **"After 8 am" is hindsight,** as in round 1. The planner must forecast it, and only where it beats "same as yesterday".
- **Vents at 80° with heat staying at 68° moves three numbers at the controller:** set point 74 to 76, heat 6 to 8 under it. Vents stay 4 over it. At night vents would then open at 77°, not 75°. The page has to send them as one change.
- **One step size sets both where vents start and where they are fully open** (set point plus five steps). At 4° the roof is full at 96°; at 5° it would be 101°, after the 98° hot alarm. The app warns of this today; the warning must stay beside the scale. **Not drawn.**
- **"Tank 2 went down half as fast" is a new check.** `outOfStep` only knows one empty tank beside one that isn't. It needs both filled the same day.
- **The extra Saturday run is long:** clock 175 waters one zone at a time, so 4 h 10 min is added to its morning. Nobody checked that it ends before the heat.
- A clock that is offline still waters by its own schedule. "?" means not known, never missed.
- **An extra run is never over the zone's longest run** (#800). 60 min is the example here, so Front Field South's +60 is at its limit.
- **Every suggestion is refused with one press** (his word, 9:27 pm), so the phone's list shows Leave it on each. That is eight keys on one screen; he also refused "many keys at once". The other way is rows that open.
- "I will go and look" stops the reminders about that clock; it sends nothing. My proposal.
- Suspending is offered for 1 day, 2 days, or until he turns it on; the Monday question is my proposal.

## Looked at outside farming (links only)
| Example | Took | Where |
|---|---|---|
| [Linear, auto-apply suggestions](https://linear.app/changelog/2025-09-19-auto-apply-triage-suggestions) | One choice for each kind of thing: show it, do it, or hide it | Suggest, Autopilot, Hold by house |
| [tado°](https://apps.apple.com/gb/app/tado/id574418486) | The day as one colored strip, where color is the heat | The day across the scale |
| [Home Assistant, Activity](https://www.home-assistant.io/integrations/logbook/) (its text; no picture of the page) | Every change says who caused it | "By itself", "You approved" |
| [Brewfather](https://apps.apple.com/us/app/brewfather/id1488585822) | Weights in one column at the right, large | The fill |
| [Tesla, savings mode](https://www.tesla.com/support/energy/powerwall/mobile-app/savings-mode-user-guide) | The same day told by the hour | The house's line over what comes on. Not its dark screens |

Rachio's calendar page was gone. So five, not the six to ten asked for.

## To make one
`python3 pic.py 1-autopilot` (or `2-air`, `3-feed`, `4-clocks`) writes `houses-r2-<name>.png` and lists what spills, is cut, is under 13 px, or is a press under 48 on a phone. Shared parts and pictures come from `../round-1`; the Dosatron from `../../water-and-steering/source/dosa`.

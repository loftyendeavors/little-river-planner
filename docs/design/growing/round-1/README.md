# Growing: the houses, the fields and their equipment, round 1

December 23, 2026, evening. **Not kept.** Nothing in `js/`, `css/` or `worker/` changed; nothing was sent to any equipment and no greenhouse tool was used. Look: `DESIGN.md`, "The next look", with the shared kit.

| Board | Holds |
|---|---|
| `growing-overview.webp` | All houses and the fields side by side, before and after; readings that can't be trusted; Growing against Climate, Water and Pests; the page with parts switched off |
| `growing-house.webp` | House A on one page; the season accepted once; doors through a day; Fields; Equipment |
| `growing-phone.webp` | Twelve phone screens, five of today's beside them |

## His words this answers
- #1274: "in its current state id prefer now, season and set up to be contained with each house's page. this combined with second tier of navigation for reading and controls makes no sense"; doors "should easily available on front page of each house"; "the animated icon can also be much smaller".
- #1273: "you should have the option of recording certain schedules with door closing behaivoir. either autopilot or scout should also suggest when to open this house".
- #1275: "instead of offering to add the three tasks to do, there should be a clear to accept autopilot setting, confirm and have them automatically apply."
- Tonight: "farmers have fat fingers"; the phone Map "looks nice good work so far on that!"; "easy to scale down and strip entires features off seamlessly".

## Does one page break something he kept?
**It would, if Water were cut up by house.** "This week" is one list of all 11 zones, houses and fields together, one map and one yes on Monday (Dec 18, 19). By house that is five visits. Feed (nine Dosatrons, some shared), Clocks and the whole-farm pest list have the same trouble. So they are not cut up:

| Kept | Where it stands |
|---|---|
| Water, This week | Opens whole from the word **Water** on Overview or a house's Water card. Each house and Fields show their own zones from the same record. "Approve the week" on any of them still sends the whole farm's (Dec 19) |
| Feed (tanks, fill, recipe record) | Opens whole from **Feed**, and from Equipment's "All of Feed" |
| Clocks and each clock's page | Equipment. On Dec 18 it was a tab of Water, so this is a move he has to agree to |
| Pests and diseases (round 2, not kept) | Opens whole from **Health** |
| Climate, "its own page with all the houses" (Dec 16) | Overview. The bar's word changes, the page does not |
| Autopilot and steering levers on Climate's main page (Dec 18) | "Needs a yes" on Overview, and the dial on the house. The levers behind "Why?" are **not drawn** |
| Water's map | Fields, whole, houses included; pressing a house opens it |

**The other way** (Climate, Water, Pests stay in the bar; the house's page joins them) is drawn beside it. The house's page is the same in both, so it can be built first whichever he picks. The real cost of Growing: Water's week and Feed are one press further away.

**One difference from `nav-consolidated.png`:** there the views are words inside the bar. Here they are one row under it, and each key says how the place is (76°, "to 94° today", "7 zones dry", "1 offline"). Seven views don't fit in the bar beside the other words on a narrow laptop, and words alone can't say that House B needs him. It is still one row. Overview has no row at all: its columns are the names.

**The Cuke Tunnel was missing from the proposed views.** It is added.

## Which houses are controlled
From `js/housesdata.js`, `js/climatesetup.js` and `docs/PRODUCT.md`.

| House | Controller | Doors | Humidity | Drawn as |
|---|---|---|---|---|
| House A, House B | yes; planner control on since Dec 22 | two, by hand, 8 ft | yes | the full page |
| Glass house | yes; never under 50 °F | one, south, by hand | not read | the full page less humidity |
| Cuke Tunnel | **no**; being built. Sides and louver on motors of their own | one, kept shut: netted | no | Water, Feed, Health only |
| Plug house | not in the houses' record | | | not drawn |

## Everything today's pages show or do, and where it is now
| Today | Here |
|---|---|
| **All houses:** headline and what to do | The green block on Overview; the first card on the phone |
| × to put the headline away | "Not today" |
| Outside, low tonight, gusts, gas today | Outside and tonight: the Fields column. Gusts: only when they shut the doors, and in the full forecast. Gas: a house's history |
| The picture of the three houses, the sky | Each house beside its name, no sky. The large scene goes (his ratings: sky 1) |
| Tap a house to see inside | Dropped; the house drawing with its parts and doors stands on its page |
| Needs you, with ticks | "Needs a yes" and "Yours to do" |
| Lowest tonight, by house | "Tonight" on Overview and on each house |
| Autopilot: Suggest, Why, Use it | The star on the dial, Accept, Leave it, Why? |
| Autopilot's own mode (Suggest or Autopilot), its log, "Ask me first", Hold | **Not drawn.** Belongs behind "Why?" or Set up |
| Each house's card: temperature, high and low, humidity, dew point, 24-hour average, last 24 hours | Dial and humidity in the column; the rest in the house's history |
| The hours at the foot, play the next 24 hours | "Full forecast". Moving the whole page to another hour is **dropped**; the history chart shows what is ahead |
| Updated 5 min ago, read again | Beside the title; "Read again" when a reading is old |
| **Readings:** three dials | One dial; humidity in words under it, outside in Tonight |
| VPD | **Not drawn**: a line on the Humidity chart |
| Heat, vents, fans, alarm now | "Vents and heat". The alarm is the orange tile |
| Temperature, yesterday to tomorrow; Humidity; Highs and lows; Gas; root zone each evening | One history chart with a key for each; 3 days, 2 weeks, season; beside the other house |
| **Controls:** set points for Day, Night, Pre-dawn with − and + | Under the dial |
| Lock settings; Close up the house; What comes on when; Auto and Off for each output | "Vents and heat" |
| Vent steps, rain and wind, drying cycle, timers, shade, second alarm, a run by hand, choose switches, put it back | Inside "What comes on when". That sheet is **not drawn** |
| Doors: Shut, Half, Open; the shade cloth and its days | The Doors card. The cloth's season line opens from its row, **not drawn** |
| **Season:** settings that move, three totals, what each costs the crop | "The season, accepted once". The totals for the farm and "Your call" (warmer late-summer nights) are **not drawn** |
| Season's "Check at the houses" | Gone since #1272 |
| **Setup:** heat, air, doors, cover, size | "Set up" on the house; the four listed in Equipment |
| **Water:** Feed, Fertility, Irrigation, Clocks, Dosatrons, Set-up, supplies | See the table of what is kept; Equipment |
| Disease risk by house, round 7 (kept Dec 23) | Crop health on the house: level, graph, one action, the rest worst first. Its tick that shows what an action changes is **not drawn** |
| The walk | "Start the walk", "All on the walk"; its pages are untouched |

## Parts switched off
| Off | What goes | What closes up |
|---|---|---|
| Climate | Air, Doors, Tonight, the season, the dial, door jobs, House rows about air | Water leads. Water's map moves up. On the phone the bar's place becomes Water |
| Water and feed | Water, Feed, tanks, clocks, meters, zones on Fields | Health moves up, yesterday's temperatures under it. Equipment keeps only the houses, so its key goes and "Set up" on each house does the job |
| Both (every farm but his today: both are kept for the owner in `js/features.js`) | Growing itself. One row side by side is a list, not a page | Pests stands in the bar by its own name; with Pests off too, nothing does. On the phone the bar's third place goes to the next page in use (Nursery) |
| A house without a controller | Its Air and Doors | Its page starts at Water, as the Cuke Tunnel's does |

Pests has no switch yet. Each block stands alone: none needs another to fill its row.

## Real
- **Houses A and B, July 6 to 8, 2026, hour by hour** (`docs/data/houses-climate-2026/data/houses_ab_hourly_2026.csv`): 76° and 77° at 8 am, 57% and 58%, 99% at 4 am; the day's highs of 84° and 94°; the outside high of 72° and a night of 63° (`results/houses_daily_inside_outside.csv`).
- **The leaves' wet hours,** 3.5, 0, 0, 2, 1, 9 and 11, and leaf mold's 9.6 damp hours a day: the replay in `docs/design/pests-and-diseases/page/data.json`. House B's last night was 10.5 hours.
- **The season's figures** ($1,640, 94 nights, $120): today's Season page run on the 2026 record.
- His nine Dosatrons, the 2027 meters, the canopy sensors, backup heat, what grows where, the greenhouse drawings (the planner's own).
- "Before" is the app on the made-up farm, set to that morning's readings. Its outside temperature is the check's stand-in, so it differs.

## Examples
Set points and vents (68, 65, 78, 80); the glass house's 75°; the suggestion and "too leafy"; every water, tank and recipe figure (from the kept water rounds, moved from July 2); the clock being offline; thrips in bed 2; the routines; wind; the four tiles of trouble; the Cuke Tunnel's water (its zone is not on a clock yet).

## Watch out
- **"Heads for 94°" is hindsight,** as is the pale line. The planner must forecast it, and #826 allows that only where it beats "same as yesterday".
- **Nobody recorded the doors in 2026,** so 94° may have been with a door open. No figure is given for what opening them would do.
- **The doors and the week's move pull on each other.** With vents at 78° House A should open from 10; at 80°, from noon. The page says both. The engine has to settle it once.
- **How often would it say "open"?** House A passed 78° on most summer days. #1273 asks for that count before building; it was not done here.
- **Gray mold's 8 hours is a greenhouse line for tomatoes,** used here for House B's peppers too.
- **Accepting the season:** the service must hold a dated change, which was not checked. Dehumidify can't be sent, so it stays a job by hand and says so.
- "Watered and fed by hand" in the glass house is a guess from "plugs and nursery plants by hand".

## Not reached
The claude.ai project's notes (climate rounds 1 to 7, doors, water hand-off, walk 7, soil meters) could not be opened from this session. Their decisions were read in `docs/PRODUCT.md` and the drawings in this repository.

## Looked at outside farming (December 23, 2026; links only)
| Example | Took | Where |
|---|---|---|
| [Airbus A320, bleed page](https://docs.flybywiresim.com/pilots-corner/a32nx/a32nx-briefing/ecam/sd/bleed/) | One drawing of the system where the part itself shows its state: a valve's bar turns. Normal is one quiet color, amber only when something disagrees | The house drawing whose doors slide open; a well house has no color |
| [SSL XL-Desk](https://www.solidstatelogic.com/products/xl-desk) | Channel strips: every channel the same column, the same knob at the same height | Overview: a house a column, a subject a line |
| [ecobee](https://apps.apple.com/ca/app/ecobee-by-generac/id916985674) | One figure, with its heat and cool limits small under it; an outage told before it comes | The dial's two labels; the power-cut tile |
| [Nest, 4th generation](https://9to5google.com/2024/08/06/nest-learning-thermostat-outdoor-weather/) | It explains a change before it makes it, and counts on the outside air | "Heads for 94°, outside stays under 73°" |
| [Tesla, energy data](https://www.tesla.com/support/energy/powerwall/mobile-app/energy-data) | One chart; keys choose what it shows and how long | History. Not its dark screens |
| [Brewfather, fermenting](https://docs.brewfather.app/batches/fermenting) | The time of the last reading stands beside the reading | "Read at 8:00"; the old-reading tile |

Also opened: B&G H5000 (only a picture of the kit) and two Philips central-station pages, where the pictures did not load. Not looked at: Rivian, Ecobee's thermostat itself, weather apps.

## To make one
`python3 pic.py overview` (or `house`, `phone`) writes `growing-<name>.png` and lists what spills, is cut, is under 13 px, or is a press under 48 on a phone. `real.js` holds the hourly record and the house drawings; `parts.js` the shared parts.

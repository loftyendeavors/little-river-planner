# Ideas backlog

Future features for the planner that are not scheduled. Nothing here is work yet: an idea becomes work only as an issue with a tier and a context pack (AGENTS.md §1), placed by `docs/ROADMAP.md`. This page exists so that no idea is lost between sessions.

Any agent or the owner may add a row. Keep each row to one line of notes; an idea that needs research gets its own brief, linked from the row. The same list is kept as a doc in the claude.ai project "TLRF Crop Planner".

| Idea | Area | Status | Added | Notes |
|---|---|---|---|---|
| Scouting log with observation capture | Field data | Researching | Dec 2026 | Observations tied to a bed and a planting: date, place, category (pest, disease, nutrition, irrigation, stand, harvest readiness), severity, note, photos, source. Phone capture first (voice memo and photos), then camera glasses (Ray-Ban Meta Gen 3 chosen Dec 18, 2026: Meta's toolkit reaches iPhone apps; Google's glasses SDK needs an Android phone), then camera-watched sticky traps in the houses. Brief: https://claude.ai/artifact/TX4ZH4awwqFap9V5kxzAq5 |
| Observation intake endpoint | Integrations | Idea | Dec 2026 | One entry point any source can post an observation to (an iPhone Shortcut, the glasses, Claude, Gemini). Through an API, never a script driving a browser tab. |
| Dock drone for outdoor sweeps | Field data | Parked | Dec 2026 | Self-launching, self-charging drone. About $24,000 with the dock (DJI Dock 3, Sept 2026 US listings), needs an FAA waiver to fly unwatched, and carries no multispectral camera. Revisit only if acreage grows past a daily walk and the FAA's Part 108 rule is final. Flights would feed the scouting log as draft observations to confirm on the next walk. |
| Farm dashboard | Shell | Idea | Dec 2026 | One page of widgets for the whole farm: money, crop health, trends, what needs dealing with. Its own page; each widget opens where the thing is acted on. Claude draws it first. See `docs/PRODUCT.md`. |
| Chef links with requests | Forecast | Planned | Dec 2026 | Scheduled Dec 18 for before the chef sessions: #711 (merged), #712, #713, #731. See `docs/PRODUCT.md`. |
| Accounts and a guided start | Saving | Planned | Dec 2026 | Trusted test growers with a username and password through a ready-made sign-in service, a test-user agreement at sign-up, a guided first farm, saving that the grower never manages. After January 18. See `docs/PRODUCT.md`. |
| Planning sandbox | Planning | Parked | Dec 2026 | Deferred indefinitely by the owner (Dec 18, relayed by ChatGPT on #189): kept out of the queue and the roadmap unless he reopens it. |
| Irrigation tracking with Hydrawise | Water | Parked | Nov 2026 | Water applied as inches per week, seasonal adjustment; drip tape type and number of lines entered by the grower. |
| Fertility per week and per season | Feed | Parked | Nov 2026 | Dosatron injection tied to applied water, in lbs/acre equivalents. |
| In-ground moisture sensor logging | Water | Parked | Nov 2026 | Long-term goal. |
| Soil temperature sets first planting dates | Planning | Idea | Dec 2026 | Owner's word, Dec 19: soil temperature is a very important indicator, and the Ecowitt WH52s read it. Each crop gets a minimum soil temperature to sow or set out; the earliest field date becomes the later of the frost rule and the date a garden's soil holds that minimum at planting depth for several mornings. Before the season, from past seasons' readings (regional figures the first year); in season, from the meter live, as a To do ("Front Field: soil 50 °F for five mornings, peas and beets can go in"). Needs a WH52 in each field garden (all 12 owned go to House A). Brief: `claude/soil-temperature-planting-dates-2026-12-19.md` in the project. |
| The clock as its own control page | Water | Next design round | Dec 2026 | Owner's word, Dec 19, 5:20 pm: a basic screen for each Hunter clock, close to the HPC's own touchscreen (Zones, Run, Stop, Suspend, Status), showing its state now (what runs, minutes left, next run, offline since) and controlled the way the Climate page's manual controls are. In the module's style (`docs/design/water-and-steering/STYLE.md`). Round 22. |
| Leak inference | Water | Next design round | Dec 2026 | Owner's word, Dec 19, 5:21 pm: flag when water use runs over what was predicted, or is aberrant past a set degree. No clock has a flow meter today, so gallons are not measured; proxies are Dosatron stock drawn against minutes run, meters rising with no run or rain, and Hydrawise's zone current. A Hunter HC flow meter per clock would give Hydrawise's own high-flow and leak alerts: a decision for him. Round 22. |
| Leaks on the walk | Walk | Next design round | Dec 2026 | Owner's word, Dec 19, 5:21 pm: a walk check for leaks in the drip, reported as a problem, then marked fixed. Round 22. |
| Turgor on the walk | Walk | Next design round | Dec 2026 | Owner's word, Dec 19, 5:11 pm: the plants' turgor or wilt is an important walk check. Claude's proposal: one midday question a crop (firm / flags at midday, recovers by evening / still limp by evening), counted on the water side. Round 22. |

## Ruled out

- **Orders inside the planner.** Sales live in QuickBooks. The planner models demand and successions for each customer and marks harvests for yield; it does not generate or track orders (owner's decision, Nov 14, 2026).

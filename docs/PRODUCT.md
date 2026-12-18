# The product

The one written picture of what the Little River Farm Planner is and where it is going. **Every design chat, every build and every reading starts here,** whichever agent or tool runs it. A decision made anywhere else (a chat, the claude.ai project, Perplexity, a comment) counts only once it is written on this page. A change of direction ends with a change to this page, in the same pull request as nothing else.

`docs/ROADMAP.md` holds the order of work, `docs/IDEAS.md` the ideas not yet scheduled, `DESIGN.md` the screens' rules, `docs/glossary.md` the words, and `AGENTS.md` who does what.

Written Dec 18, 2026, from the owner's spoken walkthrough of that day.

## What it is for

One app that runs a market farm's season: what to grow where and when, what to sow and pot up this week, what to pick and record, what the restaurants can expect, and how each greenhouse and each irrigation zone is steered. Its first user is the owner, at Little River Farm; next come a few trusted test growers.

What it does not do: take or track orders. Sales and invoices live in QuickBooks; the planner models demand and plans successions to meet it (Nov 14, 2026).

## The jobs that must be exactly right

All four, before the first sowing on January 18, 2027:

1. **Bed map and successions:** what goes where, and when.
2. **Nursery, sowing and trays.**
3. **Field tasks and harvest recording,** on a phone in the field.
4. **Forecast and demand for the restaurant accounts,** over the whole season.

## The farm walk

The weekly farm walk is the centre of the farm model (AGENTS.md §5). Observations are recorded on the phone during the walk. A scouting log (observations tied to a bed and a planting, with photos) is in `docs/IDEAS.md`.

## Restaurants and chefs

- **The chef planning sheet:** each restaurant gets its own sheet, made from the Forecast page, which chefs use to plan menus and, early in the season, to settle what the farm grows for them. Each crop's line: the weeks it is available, a typical weekly amount, the price; variety notes open on a click and stay off the printed sheet. (#693; chef sessions begin the week of Dec 21, 2026.)
- **Requests come back as demand, not orders.** The owner enters a chef's wishes in Weekly buyer demand; its "Save and plan the shortfall" suggests successions to meet them, and the owner approves any change to the plan.
- **Later: a link for each chef,** showing that restaurant's forecast only, where the chef can request crops and adjust quantities. The requests return to the planner as demand, and the planner suggests succession changes, small changes to the current plan included, for the owner to approve. The link can be withdrawn.

## The farm at a glance: a dashboard

The owner's want (Dec 18, 2026): one page, a well-made set of widgets, that shows how the whole farm is running: money, crop health, trends, and what needs dealing with. The planner already collects the data (forecast, harvest records, sales read from QuickBooks, the houses' climate, water, the farm walk, Loose ends) but there is no one place to see it.

- **Its own page, and the planner's home page,** not part of Forecast or Tasks: Forecast is the detail of supply, Tasks the work of the week. The dashboard sits above both and every widget opens the page where the thing is acted on.
- **A small map of the farm on it** (Dec 18): each house and bed coloured by whether something needs the grower (a problem, something to watch, or nothing); a tap opens the full Map. The full map stays on its own page.
- **Each widget answers a question the grower acts on** (is this week's picking on forecast, which house is off its steering goal, which restaurant is short, what is overdue); no chart is there only to be looked at.
- **It reads, never writes:** figures come from the rules files that already compute them (`forecast.js`, `sales.js`, `farmcore.js`, `walklog.js`), never worked out again on the page.
- Claude draws it on the owner's farm first (§ "The look"); its widgets are settled with him before any is built.

## Houses: climate in the same app

- Houses becomes **a page of the planner, one app.** The HeadGrower connection stays its own service behind it (the private repository `loftyendeavors/houses-headgrower`).
- **A full replica of the HeadGrower controls.** Once the in-person equipment test shows every vent, fan and heater moving as predicted, the owner's own commands go straight to HeadGrower, with no approval step. Only the autopilot's suggestions wait for his approval.
- **Manual controls live on each house's own page,** not on the main Climate screen.
- **Backup heat:** Houses A and B each have a backup heater on a hardwired thermostat at 36 °F. The glass house has no second heater; its minimum is a fixed 50 °F that the control system cannot change, held by a backup thermostat on its heater. The backup thermostats and heaters run on the generator; HeadGrower does not. So in a power cut the page says plainly that a controller is offline and since when, never shows a command as sent, and never offers the glass house a minimum below 50 °F.
- The unmerged branches `climate-page` and `climate-polish` hold an earlier Climate page; the owner sees them before they are used or retired.

## Putting the farm on the map: the hardest first step

**Timing (owner's word, Dec 18, 2026): at the end of the pipeline.** The farm is in the middle of a large capital project (new beds and garden areas, a new greenhouse, in-ground beds becoming raised beds), and today's map, on the owner's existing image, works well enough. Until then the map keeps that image; what follows is the direction for when this work comes up.

Beds have to sit on the map where they really are. Today that took the owner a hand-made, vectorised high-resolution aerial photo, scaled by hand; for a new grower it is too much (owner's word, Dec 18, 2026). The setup is to become robust and largely automatic:

- **The map starts from the farm's address on real aerial imagery at true scale,** so no photo has to be made or scaled by the grower.
- **Tracing:** the grower draws beds, houses and fields over the imagery with the map's editing tools (snap, rows, copy a block). Later, outlines suggested from the imagery, which the grower accepts or corrects; nothing is placed without the grower's word.
- **Which imagery.** Google's terms forbid exactly this: "Customer will not create content based on Google Maps Content", naming tracing from the satellite base map, and forbid using Google Maps services with or near a non-Google map ([Google Maps Platform Terms](https://cloud.google.com/maps-platform/terms) §3.2.3(c) and (e)). So Google satellite cannot be the layer beds are traced on. For Massachusetts, MassGIS's spring 2025 leaf-off aerial imagery is 7.5 cm on Cape Cod, served as tiles, with "no restrictions" on use and acknowledgement asked ([MassGIS 2025 aerial imagery](https://www.mass.gov/info-details/massgis-data-2025-aerial-imagery)): sharper than the satellite view and free to trace. Test growers elsewhere need another source whose terms allow tracing (to be checked: USDA NAIP, Esri).
- **But public imagery is out of date** (owner, Dec 18): the 2025 flight does not show the farm as it stands, and no public source will keep up with a farm that changes every season. **So the grower's own drone photos are the primary base:** a mapping flight over the farm (a fixed grid with heavy overlap; the owner has a DJI Air 2S) stitched into one true-to-scale, georeferenced aerial (an orthomosaic, e.g. by the open-source OpenDroneMap), which the planner takes as its base layer, placed and scaled from its own coordinates with no hand fitting. Re-flown when the farm changes. Public imagery is the fallback for a first look and for growers with no drone.
- **Google Maps for what its terms allow,** if anything is wanted from it (an address search, directions to the farm) on a screen with no planner map; checked against the terms before it is built.

## The map carries information, not only crops

The map is where the farm's information is laid over the ground (owner's word, Dec 18, 2026). Two kinds, kept apart:

- **Lenses colour the beds by one measure, one at a time.** Today: Whole season, On this date, Projected revenue, In use (`js/maplens.js`). Next: "Needs you" (the dashboard's small map), and later crop health from the farm walk.
- **Layers place things on top, several at once:** irrigation zones, valves, Dosatrons, sensors with their latest readings, the houses with their climate state, and walk observations. The same layers serve the first setup (draw a zone, place a Dosatron or a sensor) and daily reading (which zone is running, what a probe says). Nothing of this is on the map yet.

## Water and feed

- **Irrigation on the map:** the grower draws irrigation zones and places Dosatrons and sensors on the farm map, as an easy first setup of the irrigation system (the map's layers, above).
- **Hydrawise control from the planner** (owner's word, Dec 18, 2026, replacing the Dec 15 rule that the planner sends nothing to a valve): manual runs from the planner, and the farm model's autopilot suggestions applied only with the owner's approval.
- **What Hydrawise allows:** start and stop a zone with a one-off run length, run all zones, suspend and resume zones until a date, and set a standard program's run days. No published way to create a program or change a zone's stored run time, so the autopilot works through one-off runs and suspensions. Which of Hunter's schedule or the planner is in charge is settled zone by zone, so no zone is watered twice.
- **Every run the planner starts carries its own run length,** so a lost connection cannot leave water on, and a hard maximum per zone that the autopilot cannot exceed even after approval.
- A Dosatron is always a hand job.

## Accounts and a guided start

- **Trusted test growers only,** each with an account: a username and a real password, through a ready-made sign-in service, never passwords kept by the planner. This replaces the sync passphrase.
- **At sign-up a tester ticks a test-user agreement** that limits the farm's liability and says no sensitive data goes into the app; the agreement's version and the time of acceptance are kept with the account. A lawyer checks its wording before the first tester is invited.
- **A guided start:** a new account is walked step by step through making its own farm, and can experiment freely.
- **Saving becomes invisible to the grower:** the save, restore, backup and local-storage machinery stays underneath (the phone still works with no signal in the field) but the grower no longer manages it.
- **Test accounts never send anything to real equipment.**
- Timing: designed now; switched over after January 18, with the owner's own plan on today's saving until then.

## Modules on and off

Every module and feature can be turned on or off very easily, from the Features page (`js/features.js`), which grows to cover every module.

## The look

Claude proposes one direction, drawn on the owner's own farm, before anything is built (AGENTS.md §3). `DESIGN.md` stands, except where the owner's word has overridden it: rule 2 is not followed where it makes no sense, and simple and elegant is kept (Dec 15, 2026). Earlier looks (a calmer look not merged in December, and a whole-app comparison on the branch `perplexity/ui-comparison-2026-12-12`) are mined for ideas, not merged.

## How the work runs

- **Claude** leads the concept, the logic and flow, and the visual design, and writes each spec. **Antigravity** (Gemini 4 Neon) builds the code and is asked for its view on design, which Claude weighs seriously.
- **Parallel lines of work, each on its own area** (AGENTS.md §3 "Batch by area"), all starting from this page. Two lines never change the same screen at once.
- **Readings:** saved data and planning figures by Opus inside Antigravity in a fresh session that did not build the change (or the API reviewer on Opus); smaller changes by the API reviewer; polish by none.

## Decisions in force

Newest first. Each was given by the owner; older ones stand unless a newer line replaces them.

| Date | Decision |
|---|---|
| Dec 18, 2026 | Everything above under "Houses", "Water and feed", "Accounts and a guided start", "Modules on and off" and "How the work runs". No freeze: all lines keep building. Antigravity runs on the owner's Windows PC. This page lives in the repository and is the single source of truth. |
| Dec 15, 2026 | UI design and the farm-model core go to Claude (6 pm). Houses sends the three climate set points without an approval after commissioning; modes, alarms and out-of-bounds figures were asked (now: the owner's own commands go straight through). DESIGN.md rule 2 is not followed where it makes no sense. |
| Dec 14, 2026 | Antigravity builds as much as possible. Water, feed and climate are one farm model (no area paused). The farm may be named in the repository; privacy is not a concern, secrets never. |
| Dec 8, 2026 | Previews, drawings and figure checks use the owner's live plan. |
| Nov 14, 2026 | Orders stay in QuickBooks; the planner models demand and successions and marks harvests for yield. |

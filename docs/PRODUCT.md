# The product

The one written picture of what the Little River Farm Planner is and where it is going. **Every design chat, every build and every reading starts here,** whichever agent or tool runs it. A decision made anywhere else (a chat, the claude.ai project, Perplexity, a comment) counts only once it is written on this page. A change of direction ends with a change to this page, in the same pull request as nothing else.

`docs/ROADMAP.md` holds the order of work, `docs/IDEAS.md` the ideas not yet scheduled, `DESIGN.md` the screens' rules, `docs/glossary.md` the words, and `AGENTS.md` who does what.

**The design rounds stay where they are.** The rounds of drawings and the owner's answers on each screen live in the claude.ai project "TLRF Crop Planner" (docs under `claude/`: the Houses and Water rounds, the irrigation module rounds, the crop health rounds, `claude/crop-steering-knowledge.md`, the Water page look of Dec 18, the Climate looks). This page does not repeat them. **A design session reads the latest round on its subject, and the owner's answers there, before it proposes anything;** what a round settles about the product's direction is copied here.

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

- **The Climate page is already in the planner** (#505, merged Dec 16, 2026), on the Houses service behind it (the private repository `loftyendeavors/houses-headgrower`). The claude.ai Houses page is not retired.
- **Each house has one page, "ground under the plant"** (Dec 16): the house's beds and water sit under the plant on one page; Climate is its own page with all the houses.
- **A full replica of the HeadGrower controls.** Once the in-person test in all three houses shows every vent, fan and heater moving as predicted, all three go live together (Dec 17), and the owner's own commands go straight to HeadGrower with no approval step (Dec 18). The autopilot's suggestions wait for his approval; the approval feature is kept (Dec 15).
- **Manual controls move onto each house's own page** (Dec 18, replacing Dec 16's separate controls widget on the Climate main screen). Autopilot and the crop's steering levers stay on the Climate main page (Dec 18). The owner's own change is one press once the test has passed; the week on watch after going live applies only to changes the autopilot sends.
- **No temporary set points** (Dec 18: "steer clear of the temporary set points"). A change is made to the regular set point and stays until it is changed again; the house's page shows what it was and when it changed, with one press to put it back. Autopilot-on and timed runs are not offered until the Houses service can send them; nothing the service would refuse is shown.
- **Backup heat:** Production Houses A and B each have a backup heater on its own thermostat, always set at 40 °F (Dec 16). The glass house's fail-safe thermostat holds a low of 50 °F that the control system cannot change. The backup thermostats and heaters run on the generator; HeadGrower does not. So in a power cut the page says plainly that a controller is offline and since when, never shows a command as sent, and never offers the glass house a minimum below 50 °F. The Houses service refuses one too (its glass-house floor rises from 38 to 50 °F, Dec 18).
- The unmerged branches `climate-page` and `climate-polish` hold earlier Climate work; the owner sees them before they are used or retired.

## Putting the farm on the map

**At the end of the pipeline (owner's word, Dec 18, 2026).** The farm is in the middle of a large capital project (new beds and garden areas, a new greenhouse, in-ground beds becoming raised beds), and today's map works well enough. The map keeps the owner's drawn base map (made from a Google Earth capture and corrected by him in Claude Design, Dec 5, 2026).

- On Dec 17 he dismissed the state aerial photos, a drone flight, Figma and the base-map pilot as base-map ideas; on Dec 18 a drone flight came up again as something for "eventually". Neither is to be proposed again before this work comes up.
- What stands for then: a new grower's setup is the hardest step and must become far easier; a dots outline tool for tracing irregular gardens, the dots never snapping (Dec 5); a tutorial for designing one's own farm, universal, coming last (Dec 5).
- Any imagery a grower traces on has to allow it: Google's terms forbid creating content from Google Maps content, naming tracing from the satellite base map, and using Google Maps services with or near a non-Google map ([Google Maps Platform Terms](https://cloud.google.com/maps-platform/terms) §3.2.3(c), (e)).

## The map carries information, not only crops

The map is where the farm's information is laid over the ground (owner's word, Dec 18, 2026). Two kinds, kept apart:

- **Lenses colour the beds by one measure, one at a time.** Today: Whole season, On this date, Projected revenue, In use (`js/maplens.js`). Next: "Needs you" (the dashboard's small map), and later crop health from the farm walk. **Water's map is this same map** (Dec 18, 6:18 pm, round 10's concept A, chosen over a zone-shaped map, a list-first map and houses-at-bed-level): Water's lenses (Needs you · This week · Short or over, the last one from the two-line chart) colour the beds, at bed level, one at a time; Water's layers sit on top, several at once (project doc `claude/water-and-steering-round-10-2026-12-18.md`). Round 11 polishes it, not rethinks it: the pointing card leads with the zone's badge, its bold spark and the ground; layer chips carry their counts; the dashboard's small map is the same bed-level map with the Needs you lens.
- **Layers place things on top, several at once:** irrigation zones, valves, Dosatrons, sensors with their latest readings, the houses with their climate state, and walk observations. The same layers serve the first setup (draw a zone, place a Dosatron or a sensor) and daily reading (which zone is running, what a probe says). Nothing of this is on the map yet.

## Water and feed

- **The Water page** (Dec 18, replacing Dec 16's three tabs): tabs **This week · Tanks · Clocks · Feed**. Round 10 draws Tanks and Feed as one tab, **This week · Feed · Clocks** (his question, Dec 18, 5:15 pm: "could the tanks and feed page be combined?"): one card per Dosatron (the D14 over its tanks, days left, one line), and pressed, the fill, what's in the water and the recipe record as three parts of one panel; it stands once he keeps that board. This week is the front page: the farm map, every zone's week and its one approval; there is no separate page for the week's water. Greenhouse crops and bags are worked out the same way and their crop and move live on each house's page. Its look: project docs `claude/water-and-steering-round-5-2026-12-18.md` and the rounds before it.
- **Irrigation on the map:** zones, valves, Dosatrons and sensors drawn and placed on the farm map, for setup and for daily reading (the map's layers, above). Dosatrons are assigned to gardens by the grower; several per house, one shared by two gardens, a third for pH (Dec 16, 17).
- **Hydrawise control from the planner:** manual control of watering, and the autopilot: one click applies the farm model's recommendation, then the owner's approval, then it is sent straight to the clock (Dec 16).
- **How approved minutes reach Hydrawise: the schedule itself is changed** (Dec 16, chosen over Claude's recommended light base schedule with the planner adding or holding runs, knowing it uses Hydrawise's unpublished connection). **A week with no new approval keeps the last schedule running** (Dec 18: watering on outdated settings is better than nothing).
- **A hard maximum run length per zone** that approval cannot raise (proposed Dec 18).
- **An offline clock keeps the changes made for it** (Dec 18, 2:27 pm): they wait until the clock is reached again, then its settings are changed and read back; nothing is shown as sent before that. A run started by hand waits too (Dec 18, 2:48 pm). **When the clock is back it updates** (Dec 18, 5:05 pm, round 9's second choice): everything that waited is sent then, a run by hand included however late, and each change shows when it was meant for and when it went; waiting changes can be cancelled until then. Monday's approval goes to the clocks that are online; an offline clock's part waits the same way, and it keeps last week's schedule meanwhile.
- **One water picture for every zone** (Dec 18, its form changed at 5:23 pm): two lines in inches a week, **what it got** (valve water at its rate plus the rain that counted; for houses and bags, what went in, with the drain beside it) against **what it needs** (FAO-56 crop water use, ET0 × Kc), over the last two weeks, each point the last 7 days added up; the daily run minutes as bars under them; the autopilot's week marked as forecast with its one approval. The ground's lowest point against its dry line stays as one line of text, and the meters show on press. The ground-fullness meter is not dropped but **rethought** (Dec 18, 6:17 pm, answering round 10), and the charts are to be better looking, clearer and bolder. A **bold, attractive graphic says whether water, and fertility, need to go up or down** (same message). **Round 11 draws the answers** (project doc `claude/water-and-steering-round-11-2026-12-18.md`; they stand once he keeps them): the chart as **two bold lines with the gap between them in colour**, amber when short and blue when over once it passes a quarter inch, grey inside it (the same quarter inch as the Short or over lens, so map and chart agree), both figures on the chart at today, the axis starting near the lowest figure, run minutes as bars with the week's minutes written on them; the ground as **a tank** beside the lines (the level now, the dashed dry line, a hollow marker where this week's lowest point lands, amber if it crosses; meters on press); and **one chevron badge** for up or down, for a zone's water and for a Dosatron's element (a drop or the element's letter; one chevron a little, two a lot, two bars hold; amber more, blue less, grey hold; solid when readings agree, a dashed edge on one reading). The badge says what to do; Feed's arrows in What's in the water still say which way an element is heading. **Every figure on Water comes from one daily balance**: the lines, the tank, the lowest point, the lens and the badge (round 11 found round 10's drawings running two). Round 12 refines them (project doc `claude/water-and-steering-round-12-2026-12-18.md`; his ask at 7:30 pm: the graphs smoother and more attractive): the lines are smooth curves that never overshoot the daily figures, the gap a continuous ribbon; one amber family for the badge, the This week lens and the chart's short gap. What backs a badge is worked out from the inputs on Why this week, not written by hand: Readings agree when two sources (the balance, meters, drain or feel of the soil, the walk; the rain gauge for a one-off) point the move's way and none against. **The forecast counts once, inside the balance**, never as a reading of its own (Dec 18, 7:38 pm, round 12's first choice, as Claude recommended; chosen over counting it again beside the balance). **A hold that an input argues with is dashed grey, with that input named** (same message, round 12's second choice, as Claude recommended; chosen over always solid grey). His word on round 12 (same message): the charts and graphs are a serious improvement but need more work; round 13 takes them on everywhere they appear. Before: how full the ground was each evening over two weeks against its dry line (bags: the bag meter), with the inches given as figures beside it. It replaces the inches ring and target bars; the weekly inches target stays as a number. Every recommendation draws on every engine input (forecast, house air, crop stage, drip and flow, past watering, meters, EC, the walk, past moves, fruit load, tank, soil and leaf tests) and shows which it rests on.
- **Needs you, between Mondays** (Dec 18): a mid-week nudge proposes a one-off change for one press, only when a zone would cross its dry line before the next approval; rain that was counted and didn't come waits for his press too. An approval never grows by itself, and a one-off never passes a zone's maximum or counts as a move. A one-off for a zone that would cross its dry line also reaches his phone as a push (Dec 18, 11:50 am): one press there sends it, leaving it does nothing; routine items stay on the page.
- **Glance first, press for more** (Dec 18, round 6): each widget leads with one figure and one line; the detail opens on press or hover. Round 7 simplifies every board further: fewer words and numbers at first sight, one idea per widget, and what wouldn't change a decision comes off.
- **The map at rest carries no lines** (Dec 18, round 6): pointing at or pressing one thing (a Dosatron, a meter, a zone) lights what belongs to it and the rest steps back, with short straight spokes from a Dosatron only then; one card in a corner, away from what is lit, says what it is. On the phone a press does what hover does.
- **Tanks show a small realistic D14** (bypass on top) over each stock tank with its level, pairs side by side (Dec 18, round 6).
- **Last week's move is judged by the walk** (Dec 18, round 6): the walk proposes Worked, Partly or Didn't, and the owner confirms or changes it with one press.
- **Feed** (Dec 18): ppm at a glance against the crop's aim, pounds on press (round 6). Per Dosatron it shows what is in each tank (product, weight a gallon, ratio), N, P, K, Ca, Mg (and S where it matters) at the dripper as elements, and which way each is heading. **The arrows come from the farm engine, reading all the collected data together** (Dec 18, 1:22 pm: recipe and ratio changes, pounds delivered with the water, feed and drain EC, leaf and sap tests, soil tests, the walk), the same way it builds the crop's guidance; chosen over Claude's recommendation of tests alone. Each arrow says which inputs it rests on. **Feed works like the Climate autopilot** (Dec 18, 2:27 pm): it suggests changes from the data; for a Dosatron the suggestion comes when its tank is due for refilling, showing the new recipe then, and the owner accepts or denies it. An arrow resting on one reading may suggest too, saying what it rests on (Dec 18, 2:48 pm). **Such a suggestion is half the usual step** (Dec 18, 5:05 pm, round 9's first choice, as Claude recommended), and names the test that would back it or take it back. The word "thin" is dropped: the label says plainly that only one reading backs it and nothing else agrees yet (his ask, same message). Round 10 draws it by what backs it: **One reading** (dashed, half a step, the chip names the reading, e.g. "One sap test, June 21") beside **Readings agree** (solid line, the usual step); on Feed's arrows a third, **Readings disagree**, where inputs point opposite ways. Accepted and denied recipes are kept in the record; a denied suggestion comes back only on new evidence: a test taken after the denial, or the drain EC or the walk changing.
- **Needs you keeps last week's unfinished asks** in a section of their own (Dec 18), apart from this week's one-press items, on Water, each house page and the phone; an item gets there when something the farm model asked last week with a clear finish (a tank, a meter to reseat, a walk check, a test) isn't ticked by Monday; one-press water changes never carry over (they end with their days), nor does anything answered or the farm's ordinary tasks. It leaves when done (or seen done), with Not doing it (never asked again for that reason) or To do. **It stays one week, then moves to To do by itself and says so once** (Dec 18, 1:22 pm); new facts make it a fresh item for this week.
- **Bucket tests** (Dec 18): one per zone in March, House A first, asked as a To do; until a zone has one, its inches say "worked out".
- **Cherry gets its own valve in House A** before planting (third week of March, Dec 18); until then a water move on full size reaches cherry too and says so.
- **Dosatrons and soil meters are placed by the owner** on the map in Equipment once installed (Dec 18); nothing guesses their place.
- Hunter clock "205": zones 1 and 2 are Berry Patch Large and Small, zone 3 the Hill Garden, zone 4 empty (Dec 16).
- A Dosatron is always a hand job.

## Accounts and a guided start

- **Trusted test growers only,** each with an account: a username and a real password. Accounts are on Cloudflare only (Supabase dropped, Dec 5), through a sign-in service built for it rather than passwords kept by the planner's own code. This replaces the sync passphrase. The first tester is a grower friend with field and greenhouse crops (Dec 5).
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
| Dec 18, 2026 | Crop data's list can be narrowed to Vegetables, Microgreens or Flowers with the same chips and kind rule as Forecast; built and merged without a preview (owner's word, 3:11 pm). |
| Dec 18, 2026 | Water: This week is the Water page's front tab (This week · Tanks · Clocks · Feed); one water picture per zone; Needs you between Mondays for one-off changes, never automatic; a bucket test per zone in March; cherry's own valve before planting; Dosatrons and meters placed by the owner. The chef planning sheet and chef links; the dashboard as home page; the map carrying layers; accounts with a guided start; modules on and off; the owner's commands straight to HeadGrower and manual controls on each house's page, with no temporary set points and the glass house floor of 50 °F held by the Houses service too; an unapproved week keeps the last Hydrawise schedule; map setup last. Feed suggests a new recipe at each refill, to accept or deny, like the Climate autopilot; one resting on a single reading is half a step; an offline clock's changes wait and are sent when it is reached again, a late run by hand included. The map needs much more work and rethinking (round 9 feedback). Claude leads concept and design, Antigravity builds. No freeze. Antigravity runs in the cloud (remote agents), not on a computer of his. This page is the repository's single picture of the product. Design-round drawings and previews come as files in the chat, not Claude artifacts, with at most one artifact publish a round (AGENTS.md §3, #699): the artifact tool asks him to approve every change. |
| Dec 16–17, 2026 | Houses and Water are one design (one page per house, "ground under the plant"; Climate its own page). Irrigation autopilot sends straight to the clock after approval, by changing the Hydrawise schedule itself. The Water page's three tabs. Climate live in all three houses together after the in-person test. See the project's design rounds for the screens. |
| Dec 15, 2026 | UI design and the farm-model core go to Claude (6 pm). Houses sends the three climate set points without an approval after commissioning; modes, alarms and out-of-bounds figures were asked (now: the owner's own commands go straight through). DESIGN.md rule 2 is not followed where it makes no sense. |
| Dec 14, 2026 | Antigravity builds as much as possible. Water, feed and climate are one farm model (no area paused). The farm may be named in the repository; privacy is not a concern, secrets never. |
| Dec 8, 2026 | Previews, drawings and figure checks use the owner's live plan. |
| Nov 14, 2026 | Orders stay in QuickBooks; the planner models demand and successions and marks harvests for yield. |

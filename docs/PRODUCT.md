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

- **The chef planning sheet:** each restaurant gets its own sheet, made from the Forecast page, which chefs use to plan menus and, early in the season, to settle what the farm grows for them. Each crop's line: the weeks it is available, a typical weekly amount, the price; variety notes open on a click and stay off the printed sheet. (#693, merged Dec 18; chef sessions begin the week of Dec 21, 2026.)
- **Each restaurant sees its share, not the farm's whole supply** (Dec 18, 2026). Each account keeps a usual share of the harvest (on the owner's plan: Wicked Oyster 40%, Pheasant Group 30%, Retail 30%) with per-crop exceptions; a restaurant's entered requests replace its share where they exist, and what is left is split among the others by their shares. Shares over 100% are scaled down; under 100% leaves the rest unpromised. Prices are the crop's list price or the account's own price for the same unit, never a blend. Pheasant Group is one sheet for the group. (#711)
- **Requests come back as demand, not orders.** The owner enters a chef's wishes in Weekly buyer demand, or accepts them from the chef link; "Save and plan the shortfall" suggests successions to meet them, and the owner approves any change to the plan.
- **A link for each chef, before the chef sessions** (owner's word Dec 18, 2026, over the advice to wait for January 18): the restaurant's own page, on a phone with no sign-in, showing only its sheet; the chef asks for crops (an amount a week, from and to, a note), **suggests crops or items the farm does not grow or feature** (owner's word Dec 18, 10:36 am), and sees each answer. Requests are decided in a demand review in Successions (below; owner's word Dec 18, 1:03 pm, replacing Loose ends as the place they are decided). The link can be withdrawn. Kept by the sync service under its own `chef/` keys, apart from the plan (#712); the screens wait on the owner's drawing, `docs/design/chef-link-round-3-2026-12-18.html` (#713).
- **A two-way demand forecast, not an availability sheet** (owner's word Dec 18, 2026, 1:03 pm, on the prototype refined with ChatGPT "Astra" and Perplexity Computer, whose design, simplicity and interactions are kept, not redesigned; `chef/` on the branch `chef-link/stage-1`):
  - **A guided first visit:** every crop on its own photo card, harvest dates prominent, price, weekly availability; Interested, Not interested, Decide later; skip, resume, go back and review; at the end, a request for crops or varieties the farm does not list. These choices personalize the calendar and are never demand.
  - **Returning chefs see their own season,** with Season, Month, Week, Day and each crop's page; no charts and no unexplained grids of numbers.
  - **Demand changes are explicit:** more, less (a new weekly total), not interested for named weeks, a variety, a note. All are summarized for the chef to edit, remove and approve before anything is sent; one approved batch makes **one short email and one entry in the planner**, nothing per tap.
  - **The demand review in Successions** gathers every restaurant's approved changes, compares competing demand with the supply forecast, shows shortages and what planting would close them; the owner approves, changes, defers or declines each. It reuses Weekly buyer demand (`lrfNext.buyerDemand`) and "Plan the shortfall": no second demand ledger, no second planning engine, and **nothing changes a planting or a succession by itself.**
  - **A chef never sees** the farm's whole production, another customer, a cost or a private note (`js/chefsnap.js` keeps only what a chef may see).
  - **Its own hosted app, so the owner can simply send each chef a link** (owner's word Dec 18, 1:19 pm): the Cloudflare Worker `lrf-chef-link` (lrf-chef-link.thelittleriverfarmcapecod.workers.dev), apart from the planner and the plan sync service, built from `chef/`. Its look follows the planner's (tokens only: ground, ink, plates, amber for short); no drastic change to Astra's design until discussed with him. Iterative improvements follow.
  - **Rounds of polish (owner's word Dec 18, 1:36 pm, round 7):** very chef-oriented: as little complexity as possible, visual richness, the week's availability and prices at a glance, no bar graphs, charts or unexplained grids of numbers. Small fixes (spacing, wording, colour tokens, bugs) go live on the chef link without waiting; a change to a layout or a flow is shown as a before/after file and waits for his "keep it". Round 7 (`docs/design/chef-link-round-7-before-after-2026-12-18.html`), **kept and built** (owner's word Dec 18, 2:25 pm, "looks good, build"): from the first harvest on, the link opens on this week (the season before it); a first or last pick under a tenth of the crop's peak reads "First picks" or "Last picks" in place of a figure like 0.1 lb, and an estimate counts from the first full week; the Month view keeps its Monday columns but leaves an empty week blank and says the unit once a row. The farm's own photos of each crop and variety (about 640 px, served by id from stage 2) wait until his photos exist.
  - **Amounts and varieties in the guided first visit** (owner's word Dec 18, 2:33 pm, replacing "these choices are never demand" for amounts only): when a chef says Interested, the card asks for the weekly amount they want; then the chef is walked through that crop's varieties one card at a time, in the same questionnaire style. To be drawn in round 8. Claude's recommendation: the amount box starts at the farm's estimate for that restaurant, and leaving it untouched asks for nothing; changed amounts join the one summary the chef approves at the end (one batch, one email, one planner entry), never sent card by card; the variety cards come only for crops with two or more varieties and say preferences, not separate amounts. **When the walk ends the chef lands on the calendar by itself** (owner's word, 2:34 pm), no summary screen to press through; Claude's recommendation: amounts changed during the walk wait on the calendar as "Review N requests" to approve, and the "anything missing?" box moves to the calendar's "Suggest another crop".
  - **Where weekly amounts and varieties are decided must be obvious and frictionless** (owner's word Dec 18, 2:39 pm): once a chef approves a crop it is plain where and when to set the weekly amount, and chefs keep a way to approve or favour certain varieties. Claude's design for round 8 to draw: one card a crop, Interested opening "Your usual week" (at the farm's estimate), favourite varieties as one row of photos (♥, with an optional "Only these"), and "When" (all season or some months); the same three answers head each crop's page in the calendar and read on its row ("Your usual: 30 lb/wk ♥ Mocha"), with Request more / less / Not interested kept for exceptions on named weeks.
  - **Vegetables, flowers and microgreens stay distinct sections** (owner's word Dec 18, 2:36 pm), in the first visit as well as the calendar. Today the first visit runs the 18 vegetables, then one microgreens card (19 of 21, "grown to order", no heading), then the 2 flowers, and he did not see a microgreens prompt. Round 8 draws each section with its own heading and start, microgreens with a card for each mix the farm offers and trays a week; the snapshot carries only one tray price and photo today, so the mixes are a stage 2 field in `js/chefsnap.js`.
  - **The logo and the look a bit more consistent with the planner** (owner's word Dec 18, 2:34 pm). Today the chef link has its own mark (a green rounded square with a white arch) where the planner has its orange pin (`.brand-mark`), and it uses green for dates, chosen weeks and figures where the planner keeps green for "done, room to spare" and ink for the one main button. To be drawn in round 8.
  - **Photos from Johnny's catalog** (owner's word Dec 18, 2:32 pm: Johnny's photos, missing varieties found in the highest quality possible). **He holds Johnny's permission** (his word, 2:55 pm, round 8), so the terms' bar on use "in connection with the sale of products and services" is answered. Each variety's largest Johnny's image, cut to 640 px; varieties Johnny's does not sell from the best source found. The sample keeps its present photos until they are fetched (the session's network does not reach johnnyseeds.com; round 8).
  - **An inbox for the chefs' suggested changes in the planner** (owner's word Dec 18, 1:40 pm): in Successions or Forecast, his question which is more logical, to be drawn in the next round in a new chat. Claude's recommendation: decided in Successions (where the demand review already is), counted in Loose ends, with a mark on the crop's Forecast row that opens it.
  - **One link for each restaurant, made in the planner from its account** (owner's word Dec 18, 2:58–2:59 pm, confirming the link for each chef): chefs never pick their restaurant from a list (that would show other customers, give no lock, and make one restaurant impossible to withdraw). Forecast → **Accounts**: Make link, Copy, Text, Email, Withdraw; Pheasant Group one link; Retail none. Drawn in round 8 (`docs/design/chef-link-round-8-planner-inbox-2026-12-18.html`), waiting for his keep.
  - **Amounts set with tactile keys and a typed figure** (owner's word Dec 18, 3:12 pm): two big − / + keys that press down (the Climate keys of the planner) with a field between them to type the exact amount, on the first visit's usual week and on Request more / less. Request more and less now move in half pounds on crops under 10 lb, not 0.1 lb (live, round 8 polish).
  - **Round 8 drawings, waiting for his keep** (files in `docs/design/`, code on the branch `design/chef-link-round-8`): the first visit (`chef-link-round-8-first-visit-2026-12-18.html`: one card a crop in three sections, Interested opening the usual week at the farm's estimate, favourite varieties as one row of photos with an unticked "Only these", When; landing on the calendar; "N crops chosen · Your usual weeks are ready · Review & send"; the one-card-per-variety version beside it); the look (`chef-link-round-8-look-2026-12-18.html`: the planner's orange pin, ink for dates and figures, orange for what is picked); the chefs' requests in the planner (`chef-link-round-8-planner-inbox-2026-12-18.html`: decided in Successions under "From chefs", counted in Needs you, a mark on the crop's Forecast row, links on Forecast's Accounts card).
  - **The interview opens on arrival until the chef has finished it** (owner's word Dec 18, 3:28 pm): a chef who skipped or paused it ("Skip setup", "Finish later") lands on it again, where they left off, with Skip still there; only a finished first visit opens on the calendar. Built in round 8 (0e5bd11).
  - **Formatting and padding across every screen** (owner's word Dec 18, 3:28 pm: "off in many places", "awkward padding"): round 9 is a measured polish run on the planner's scale (DESIGN.md), at 320, 390, a tablet and desktop.
  - **The smallest weekly amount worth promising** (owner's word Dec 18, 3:28 pm, "suggested min amounts are good"): by unit, 1 lb, 0.5 lb for herbs, 2 heads, bunches or each, 10 stems, 1 tray; each crop may have its own in Crop data. A restaurant's week below its crop's minimum is not promised as a figure (#711's rounding; on the chef link it reads "First picks" or "Last picks" at the edges of a harvest, and is left off elsewhere).
  - **Round 8 carried forward on Claude's recommendations** (owner's word Dec 18, 3:31 pm: "go with what you think is best to carry forward"; he looks that evening): the first visit as drawn (one row of variety photos, not one card a variety; microgreens start at 1 tray a week) and the look are **live on the chef link** (`chef-link/stage-1` 0e5bd11), with the interview opening on arrival until finished. **"Some months" uses the season's graphic month tiles** (his word, 3:31 pm, on the drawings: he liked the graphic tiles coordinating to the months). The planner side is filed, held for his look: #713 (Forecast's Accounts card with Make link, the Forecast mark, Needs you rows) and #731 (From chefs in Successions, with "Accept, the others share less" kept and Mark all seen).
  - **His concrete feedback after looking, Dec 18, 5:12–5:18 pm (replaces round 8's opened card, usual weeks and month choice):** the interview is the **simple card again**, one card a crop type covering all its varieties (Interested, Not interested, Decide later), in Vegetables, Flowers and Microgreens (microgreens one card, its kinds named); the crop's varieties may show as **small tiles under the large photo, to heart** (optional, a preference, never an amount), and as an **opening list on the crop's page**. When it ends the chef lands on the calendar, which must make it **very easy to request certain amounts over certain periods**. **A chef may never ask for more than its own figure on the plan** (5:13 pm): it can ask less or skip weeks; the farm **pre-portions each restaurant's allowance in the planner** (5:14 pm), and **chooses which of vegetables, flowers and microgreens a restaurant is offered** (5:14 pm; `kinds` in the snapshot, set on the Accounts card, #713). It must be **beautiful, simple and intuitive, with high-res photos**; **"the original Perplexity app had a lot of it right"**: reference it again (`chef-link/stage-1` 062250b4, `chef/handoff/`). Live: a0d2259 (simple card with variety hearts, sections, arrival rule, landing on the calendar, "Request an amount" capped at the plan, varieties listed on the crop page).
  - Built in stages on fixture data first. Live email, the owner's production data, publishing a link and any change to planning figures each wait for his word; saved-data and planning changes get an independent reading (AGENTS.md §1).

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

- **Lenses colour the beds by one measure, one at a time.** Today: Whole season, On this date, Projected revenue, In use (`js/maplens.js`). Next: "Needs you" (the dashboard's small map), and later crop health from the farm walk.
- **Layers place things on top, several at once:** irrigation zones, valves, Dosatrons, sensors with their latest readings, the houses with their climate state, and walk observations. The same layers serve the first setup (draw a zone, place a Dosatron or a sensor) and daily reading (which zone is running, what a probe says). Nothing of this is on the map yet.

## Water and feed

- **The Water page** (Dec 16): three tabs, the outside beds on a simplified field map (each bed's weekly target, soil moisture and EC, fertility against target, run times, a nudge); greenhouse crops; crates and grow bags. Manual controls on it too, parallel to Climate's. Its look is being drawn (`claude/water-page-look-round-1-2026-12-18.md` in the project).
- **Irrigation on the map:** zones, valves, Dosatrons and sensors drawn and placed on the farm map, for setup and for daily reading (the map's layers, above). Dosatrons are assigned to gardens by the grower; several per house, one shared by two gardens, a third for pH (Dec 16, 17).
- **Hydrawise control from the planner:** manual control of watering, and the autopilot: one click applies the farm model's recommendation, then the owner's approval, then it is sent straight to the clock (Dec 16).
- **How approved minutes reach Hydrawise: the schedule itself is changed** (Dec 16, chosen over Claude's recommended light base schedule with the planner adding or holding runs, knowing it uses Hydrawise's unpublished connection). **A week with no new approval keeps the last schedule running** (Dec 18: watering on outdated settings is better than nothing).
- **A hard maximum run length per zone** that approval cannot raise (proposed Dec 18).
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
| Dec 18, 2026 | The chef planning sheet and chef links (each restaurant's sheet shows its share; the link before the chef sessions; Pheasant Group one sheet; heated houses' last picking Nov 25 on the owner's plan); the dashboard as home page; the map carrying layers; accounts with a guided start; modules on and off; the owner's commands straight to HeadGrower and manual controls on each house's page, with no temporary set points and the glass house floor of 50 °F held by the Houses service too; an unapproved week keeps the last Hydrawise schedule; map setup last. Claude leads concept and design, Antigravity builds. No freeze. Antigravity runs in the cloud (remote agents), not on a computer of his. This page is the repository's single picture of the product. Design-round drawings and previews come as files in the chat, not Claude artifacts, with at most one artifact publish a round (AGENTS.md §3, #699): the artifact tool asks him to approve every change. |
| Dec 16–17, 2026 | Houses and Water are one design (one page per house, "ground under the plant"; Climate its own page). Irrigation autopilot sends straight to the clock after approval, by changing the Hydrawise schedule itself. The Water page's three tabs. Climate live in all three houses together after the in-person test. See the project's design rounds for the screens. |
| Dec 15, 2026 | UI design and the farm-model core go to Claude (6 pm). Houses sends the three climate set points without an approval after commissioning; modes, alarms and out-of-bounds figures were asked (now: the owner's own commands go straight through). DESIGN.md rule 2 is not followed where it makes no sense. |
| Dec 14, 2026 | Antigravity builds as much as possible. Water, feed and climate are one farm model (no area paused). The farm may be named in the repository; privacy is not a concern, secrets never. |
| Dec 8, 2026 | Previews, drawings and figure checks use the owner's live plan. |
| Nov 14, 2026 | Orders stay in QuickBooks; the planner models demand and successions and marks harvests for yield. |

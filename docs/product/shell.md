# Around the pages

*Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. Not open source: see [LICENSE](../../LICENSE).*

*Part of [what the planner is](../PRODUCT.md), whose first two sections come first.*

## The farm at a glance: a dashboard

The owner's want (Dec 18, 2026): one page, a well-made set of widgets, that shows how the whole farm is running: money, crop health, trends, and what needs dealing with. The planner already collects the data (forecast, harvest records, sales read from QuickBooks, the houses' climate, water, the farm walk, Loose ends) but there is no one place to see it.

- **Its own page, and the planner's home page,** not part of Forecast or Tasks: Forecast is the detail of supply, Tasks the work of the week. The dashboard sits above both and every widget opens the page where the thing is acted on.
- **A small map of the farm on it** (Dec 18): each house and bed coloured by whether something needs the grower (a problem, something to watch, or nothing); a tap opens the full Map. The full map stays on its own page.
- **Each widget answers a question the grower acts on** (is this week's picking on forecast, which house is off its steering goal, which restaurant is short, what is overdue); no chart is there only to be looked at.
- **A restaurant that is short is the first job in Today** (Dec 23): the crop, how much, for whom, and a bar as long as what was asked for. It is not shown under Money or in Picking.
- **A card shows only when it has something to tell** (Dec 28): an empty card is left out, the open beds are a short list of which bed, from when and what fits, and the benches wait for the first trays. The chart of what runs out names each peak by its sowing, and its figures by month add up to what the Forecast says.
- **Trouble at the greenhouses leads Today** (Dec 28, 2026): while Climate's headline calls for the grower now, a storm or a house in trouble, the same sentence stands over the day's work, with a key to Climate. "Not today" puts it away on both pages.
- **What runs out waits its turn** (Dec 28, 2026): before the year's first picking the crops that run out lead Today only from two weeks before the last day to sow them. Until then they stand on Rest of the farm.
- **A sowing with no seed is said weeks ahead** (Dec 28, 2026), on the coming weeks of Today: seed is counted in the order of the sowings, so a packet the earlier ones use up is not there for the later ones.
- **A farm with gardens and no planting has one next step** (Dec 28, 2026): Today shows one card, "Plant your first crop", and its key opens the Map ready to plant.
- **One count of what needs the grower** (Dec 28, 2026): Loose ends in the bar adds what Climate and Water list as needing them, empty tanks and changes that wait for a yes included, to what the plan has wrong. Those two come first, because they are today's. Climate counts as it was last read, on Today, Climate or Water.
- **It reads, never writes:** figures come from the rules files that already compute them (`forecast.js`, `sales.js`, `farmcore.js`, `walklog.js`), never worked out again on the page.
- Claude draws it on the owner's farm first (§ "The look"); its widgets are settled with him before any is built.

## Messages on the phone

Kept as drawn December 29, 2026 (`docs/design/phone-messages/round-2/`). The service that sends them is in (`worker/messages/`); the page and the messages themselves are not built yet (#1720).

- **It starts with emergencies only,** the ones that are emailed, at any hour. They have no switch of their own.
- **The rest is the grower's choice and comes by day:** the day's jobs, orders, water and damp nights, changes of heat. The grower sets when the day starts and ends.
- **A message is never the only alarm.** The emergency email and the controller's own alarm stay on.
- **A message changes nothing** at a controller, a clock or in the plan. A press opens the page it is about.

## The next job on an iPhone

Kept as drawn December 29, 2026: the day in order, with real photos (`docs/design/iphone-widget/round-6/`); not built yet (#1744, then #1745).

- **A widget on the grower's own iPhone, Home Screen and Lock Screen,** made in the Claude app. It is not for the crew or a kitchen.
- **One answer:** the next job, how much and where, with a bar for the day. Larger sizes add the jobs after it, then the week. A late job comes first, in orange, the only orange.
- **It is never an alarm,** because it can't ring, and it has no Done key.
- **Figures that are old say their time.**
- **It reads one small record and never the plan:** for today and the next six days, each job's name, amount, place, and whether it is done, to do or late, and when the record was made. Everything else is left out, as it is from a helper's phone.
- **It also says when, and whether under a roof,** where the planner knows: the hour a pick has to be ready, whether a job is inside, the crop a variety belongs to, and for each day the hour its first delivery starts, which stands in for when the van leaves. It never says whose delivery, or how many there are. A greenhouse season job, or a change of watering from a walk, goes only as "Greenhouse job", because its words say how a house or a clock is set. A job the grower typed keeps its own words, and its note stays out.
- **The large size is the day in order:** each job stands where the rain, the light and the van leave room for it.
- **The job in hand stands over its crop's real photo,** from the planner's photo store. A widget that asks the planner itself may show no photo, so a scheduled Claude task reads the record every hour from 6 am to 6 pm and fills the widget in. A finished job can take that hour to show as done.
- **Only the grower can read it,** through their own Claude account, with a key that opens this record and nothing else. It can't write.
- **It is off until the grower turns it on,** on Your farm, "Jobs on your iPhone". Turned off, the record is deleted and the key ends.
- **The record goes after each save,** and once an hour while the planner is open, always of the plan the cloud holds. Trouble with sending holds up no saving, and is said on Your farm.
- **The key is shown once** and kept nowhere in the planner. A new key ends the old one. Changing the passphrase does not end it, and its window says so.

## Accounts and a guided start

- **Trusted test growers only,** each with an account: a username and a real password. Accounts are on Cloudflare only (Supabase dropped, Dec 5), through a sign-in service built for it rather than passwords kept by the planner's own code. This replaces the sync passphrase. The first tester is a grower friend with field and greenhouse crops (Dec 5).
- **At sign-up a tester ticks a test-user agreement** that limits the farm's liability and says no sensitive data goes into the app; the agreement's version and the time of acceptance are kept with the account. A lawyer checks its wording before the first tester is invited.
- **A guided start:** a new account is walked step by step through making its own farm, and can experiment freely. Scout is the guide (owner, Dec 22, 2026, 8:51 pm: "it should guide to help start their own farm when they are onboarding as new users"). **Scout sets the farm up with the grower** (Dec 22, 9:05 pm: "set it up with them", as Claude recommended, chosen over showing where to press): it asks a few plain questions (what kind of place, how many beds, how long and wide, which crops), draws each garden and each planting for review, and saves nothing until the grower confirms it, with Undo. It works without the AI: the questions and the drawing are the planner's own rules. Where a garden lies and how it is turned stays the grower's to set, by dragging, and an irregular one is still traced by hand. **Its look is kept as drawn** (Dec 22, 9:59 pm: "Build it"): the farm and its frosts; the ground, drawn on the map as they answer; the crops, picked from a list of pictures; a first plan with each crop's first safe day, warm crops under cover first, to change before planting; then the first job. **A plan can be started on a phone** by answering the same questions (drawn that way and asked beside the drawings, Claude's recommendation; his "Build it" is taken as yes). Where the garden lies is left for a computer, so his rule that beds are drawn at a computer stands. The pictures in the drawing are a seed supplier's: they are not used for other growers.
- **Saving becomes invisible to the grower:** the save, restore, backup and local-storage machinery stays underneath (the phone still works with no signal in the field) but the grower no longer manages it.
- **The newest plan loads by itself** (Dec 27, 2026; #1529) on every device that is signed in, when the planner starts and on a page left open, at the first pause. It never takes the place of a change that has not reached the cloud: when both sides have changed, the two are joined, or asked about on a farm that does not save itself yet (below). A new device signs in once, since the planner's address is public.
- **The farm's page has three windows for keeping the plan** (review book 6, Dec 27, 2026, 7:49 am). Devices and sync shows the plan here beside the one in the cloud, with a green check while they match; when they differ, the same picture asks which to open. Earlier versions has the grower's own first, then the planner's. Take a copy is for files. One word for each thing, everywhere: a **version** is kept in the planner, a **copy** is a file. Nothing says "snapshot" or "backup" to the grower.
- **Test accounts never send anything to real equipment.**
- **On a farm that saves itself, no device asks which plan to keep** (#1298, step 1). Two devices that both changed the plan are joined at the first pause, record by record, with nothing to turn on; the plan a device had before its first join is kept as a version by itself.
  - **What both changed** stands as it reached the cloud first, and waits in Loose ends on the other device with both values and **Use mine**, until it is settled, changed again or taken off the list.
  - **Two plans that can't be joined** (a whole plan was loaded on one, the plan the two started from is not kept here, or the joined plan fails a test): the account's stands, this device's is kept whole as a version named for the device, and Loose ends says so. Where it can't be kept, nothing is replaced and the planner asks.
  - **A farm photo changed on both** stays as each has it, and Devices and sync says so. One added again, the same or another, is the one chosen, and goes to the others. The same photo on both is no difference.
  - **Still asked:** a device that signs in while it holds another plan of its own.
  - **Which farms:** the sync service says so farm by farm. Every farm at an address of its own does. The owner's waits for the timing below; it is turned on by the one setting `OWN_FARM_SAVES_ITSELF` in `worker/lrf-plan-sync.wrangler.jsonc`, and turned back the same way.
- Timing: designed now; switched over after January 18, with the owner's own plan on today's saving until then.

## Modules on and off

Every module and feature can be turned on or off very easily, on the farm's page (`js/features.js`, `js/farmparts.js`). The parts with a switch are Greenhouses, Irrigation and feed, Towers, Crates and pots, Nursery, Restaurants, and Pests and diseases.

**A part left out in mid-season:** what is already picked stays counted, and only what is to come leaves projected revenue (Dec 24, 2026; #1382). The rules are in `js/features.js` and `js/forecast.js`.

- **A switch says its dollars before it is pressed.** Pressed, it only waits: the page shows projected revenue before and after, month by month, and each crop that goes. Nothing changes until the green key that names it ("Leave out greenhouses"), with Cancel beside it. Several switches are one save and one Undo; where one part goes while another comes back, each is said by its own dollars. Leaving the page while any wait asks first and lists them. Nothing is deleted, and the switch says what comes back.
- **A part left out is named nowhere:** no page, row, job, filter, printed sheet or word of Scout's, and the bar closes up over its word. A job or a find of the farm walk in it waits off Today and is there again with the part. Its own switch is the way back.
- **Greenhouses is one switch** for the houses and tunnels, what grows in them, and their climate. The nursery's own heated benches belong to Nursery and stay. So the climate pages can’t be left out on their own while the houses stay. A farm that already has its houses without them finds Greenhouse climate as a switch of its own until it is on.
- **Forecast, Crops and Today say the revenue the switch said.** What looks ahead for open ground, Weeks to fill and Successions, sees only the parts that are on.
- **Seed is bought for what will be sown.** What to sow, what is short and the order sheet leave out a part that is off. A sowing it shares with a part that is on is still sown whole, so its seed is counted whole. Seed on the shelf or on its way stays as it is.
- **Picked means picked, not sold.** Onions pulled before the day stay in the revenue though they are sold from store after it.
- **The day is kept in the plan** beside the switch, so the figure is the same when it is read weeks later. A part that is off with no day counts for nothing.
- **A crop belongs to one part, so no dollar is on two switches:** a tower to Towers, a crate or pot to Crates and pots, a bed in a heated greenhouse or a tunnel to Greenhouses. Everything else, microgreens on the benches included, is on no switch that carries dollars.
- **Water and feed list what the parts that are on use.** A Dosatron that feeds only beds of a part left out, a clock's zone in it, and a clock left with no other zone are not listed, asked about, counted or bought for. One shared with a part that is on stays, and so does one that feeds nothing yet or a station no zone names. Nothing is sent or stopped: a clock keeps the watering it holds, a valve keeps its station, and a key for the whole clock says that it reaches the zones not listed too.
- **Nursery takes its page and its benches, not the sowing.** Left out, the Nursery page and its printed sheets, the benches, live trays' own page and every word of them go. What is sown, potted up, hardened off and planted out, and on which day, stays on Today and in the week, where a planting's nursery days read as days in trays. No date, seed or dollar moves.
- **Restaurants takes Orders and Kitchens, not the harvest.** Left out, both pages go, and with them the invoices, buyer demand, Asked on the Forecast, and the kitchens' columns of the pick sheet. What there is to pick, to sell and to send as a list stays, for no one by name. It closes no kitchen's own page: before the switch is saved, the farm's page says that they stay open and that what they send waits unseen. Live trays stay with the Nursery and keep the names of those who take them.
- **Pests and diseases takes its page and the disease risk, not what a spray still forbids.** Left out, the Pests page goes, with the disease risk of the houses and the reminders to look again, to order and to hang the next. A keep out or a wait to pick that still runs goes on being said until it ends, and the farm's page says so before the switch is saved; it asks for a label never entered first, since without it the spray holds for good. The farm walk still asks what is found, and its finds stay among the jobs, since a problem seen has to be mended. Its switch is on the page only while Greenhouse climate or Irrigation and feed is on, because its page stands among theirs.
- **Nursery, Irrigation and feed, Restaurants, and Pests and diseases carry no dollars:** leaving one out takes its pages away and no crop.
- **Orders already taken stay.** One the farm can no longer cover shows short; nothing is canceled for the grower.

## The look

A new page starts as three rough forms. For the one the owner picks, and for a change to a kept page, Claude proposes one direction. All of it is drawn on the owner's own farm before anything is built (AGENTS.md §3). `DESIGN.md` stands, except where the owner's word has overridden it: rule 2 is not followed where it makes no sense, and simple and elegant is kept (Dec 15, 2026). Earlier looks (a calmer look not merged in December, and a whole-app comparison on the branch `perplexity/ui-comparison-2026-12-12`) are mined for ideas, not merged.

**Keep the planner cohesive as it improves** (owner’s direction, Dec 20, 2026). Start each preview and build from the shared parts in `DESIGN.md` and `css/app.css`. Check the result beside a related page on desktop and phone. The same action should look and behave the same wherever it appears. When a clearer way to show a figure or edit a setting would help across pages, improve the shared part so other screens can use it too.

**The Cold ground colors, on every page** (kept Dec 29, 2026; #1686). Deep green, leaf, teal, sea blue and slate on a pale ground, the family of the Cold ground charts. No pink, peach, lavender, butter or pale orange on a page, a chart or a note. Strong orange is a small mark or a word for what is late or wrong, or the one shape that needs the grower. What is a picture of a real thing keeps its real color: soil, clay, wood, cardboard, a flame, a photo. The ten crop families are told apart by lightness as well as hue, so they hold for a color-blind reader (`tests/look_a_test.cjs`). A new page takes its colors from `css/parts.css`.

**A capital on every word of a heading, a tab, a key, a column's title and a short label: "No Jobs"** (Dec 28, 2026). Sentences, units (ft, lb, min) and names as the grower typed them keep their own letters, and so do printed sheets. It is done once, in the style sheet (`DESIGN.md`, "The scale").

**The days along the top of Today and the Nursery** (kept Dec 28, 2026, 12:02 pm). On a computer they are seven keys over one landscape, whose ridge is as high as each day is busy. A key says its date, the day's name, photos of its crops and its jobs in one line; late work is one round badge, and the chosen day is the one green key. A phone keeps its week strip. Both are one shared part.

**Back stays in the planner** (Dec 28, 2026). The browser's Back, and a phone's, goes to the page before, as on any site: from a bed's card to its garden, from the garden to the farm, from there to the page the grower came from. A tab of a page and a house in Climate are steps too. A window is closed first, and figures that wait for Save are asked about before the page goes. What the grower shut by hand is not opened again.

**A sowing more than two weeks late leaves the jobs** (kept Dec 28, 2026, 3:36 pm; #1626). Up to 14 days late it is a late job like any other. From the fifteenth day it stands with the others on one line under the days, which says how many were never done and since when. Its later work (harden off, plant out) waits with it and is not counted as late, on the days, in Scout's line or on the printed sheet. The line opens a window: crops with no later sowing first, then crops sown again later, which one key drops together. A row is ticked if it was sown after all, dropped, or moved to a day that is offered with its first harvest. Drop frees the bed and takes the harvest out of the forecast, with Undo. A planting that has been picked was sown, whatever was ticked. A weekly live tray stays a late job, because one week of it can't be dropped, only skipped. The Nursery goes on showing all of its own work.

**The Timeline's ground** (Dec 26, 2026). Every bed is a strip across the year: green while nothing freezes, blue in the frost months, and green all year in a house. The day the page is on is one thin green line that never breaks, lighter where it crosses a crop and always under the names. What has gone by is paler, fading over about two weeks around that day, with every name still dark. A crop's color deepens as its picking comes near. The shading of every other month stays.

**The Timeline's Crates tab** (Dec 28, 2026; its colors kept Dec 29). Each crop has its own green or blue, on the bars and in a slim band beside its name. A bar shows up to three photos of its varieties, how many crates and the varieties' names; a crop's row says its crates and its sowings. The strip on top of each group of crates is one hill of how many stand planted through the year, with the fullest week in words. Drawn in `docs/design/screen-review/round-1`.

**The Nursery's Benches** (Dec 28, 2026). The benches come first, each with its trays. A tray pressed shows its crop, its sowing day, and when it moves out and where to. The season stands below as hills by kind, in the style of Today and Forecast, and sliding the day along it fills and empties the benches (`docs/design/nursery-benches/round-1/`).

**Stopping part-way on a tray** (Dec 30, 2026). On the Nursery's week the last row sowed is pressed, also inside one variety. What went in comes off the stock, and the rest stays on the list with what is left to sow. A sowing that is begun keeps its rows in the tray of the day it was begun, whatever day it is finished. The planting's dates follow the day the last of it goes in. Undo takes back the last part first. What is begun is finished, put off or taken back, never skipped. Together its parts take the seed one whole sowing does.

**One count of carrying trays for pots** (Dec 28, 2026). Benches and Supplies count them at the same pots a tray: the crop's own size, else the farm's, else 10, and Supplies says "until you say" while nobody has. A farm that counted its trays while Supplies read them as holding 15 keeps that reading, with the benches' count beside it, until it chooses.

**A photo stands for a variety, never a drawing** (Dec 28, 2026). A variety without a photo of its own shows a good photo of its crop, from the planner's one photo store; its own photo takes the place as soon as there is one. A crop the store has no photo of keeps its letter until one is added. **The crop photos are Johnny's** (Dec 29, 2026): one of a typical variety for each crop, never one from Wikimedia. A crop Johnny's doesn't sell shows its letter until the grower adds a photo. Johnny's is credited once in the planner, at the foot of Photos, and once at the foot of a kitchen's page, not on each photo; a photo whose license asks for a name is named in the same line. Where a photo is shown large, the store's full-size file is drawn, never the small copy kept for lists, and the grower's own photo is never exchanged.

**A bed shows its row spacing with dots, not drawn plants** (Dec 28, 2026, approved 9:43 pm). Every picture of a bed from above has one dot a plant at its true spacing, with pale room round it. One planting in the bed has the inches written on it, from plant to plant and from row to row; plantings that share a bed have their names there. Seed closer than about an inch and a half is drawn a little wider than it stands, and its inches are right.

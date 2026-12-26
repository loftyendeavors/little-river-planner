# Little River Farm Planner

> **All rights reserved. This is not open source.**
> The Little River Farm Planner and Scout were created by Joshua Schiff. You may read this repository on GitHub. You may not copy, reuse, adapt, host or sell any part of it, or build a product from its code, designs, drawings or written specifications, without written permission. It may not be used to train AI models. See [LICENSE](LICENSE).

A crop planner that works on a map of the farm. Drag crops onto beds, move plantings, share beds, and keep one list of the assumptions the plan rests on.

This repository holds the app and its checks. It contains no plan, no farm photo and no farm records: the checks run on a made-up farm (`tests/farm`), and `tests/README.md` says how they are run and how a build is made. The page says which preview is running, beside the year and in its Backup menu.

## Using it

1. Open the site (the address is shown under Settings, Pages in this repository).
2. The first time, it opens on a small sample, and a strip across the top says that no plan is in that browser. A plan is kept in the browser it was made in: it does not follow you to another browser or another computer. Bring one in with **Get it from the cloud** (if cloud sync is set up, below), **Load a backup** (a .zip or .json backup file) or, in Chrome or Edge, **Open my plan folder** (the folder the plan is kept in, if you chose one under Backup). Your plan and map photo are then kept in that browser on that computer.
3. In Chrome or Edge, use the install button in the address bar to add it as an app. After the first visit it opens with no connection.
4. If the plan stored in a browser ever cannot be opened, the strip says so. What is stored is kept exactly as it is, and nothing is saved over it until you bring a plan in or choose to carry on; **Download what is stored** gives it to you as a file.
5. When the site has been updated, the planner says so and offers **Reload**. Until it is reloaded it goes on running the version it opened with.

## Ask Scout

Select the white-crested chicken at the right end of the navigation bar or press Alt+K. Type a request such as “Show me the nursery” or “I picked 8 lb tomatoes in House A bed 2.” Suggestions appear as you type. Press the microphone to speak: your words land in the box to check and send. Speech stays on the device where it can be written down there. Elsewhere, such as an iPhone, Scout asks once, then sends the recording to your farm’s own Cloudflare account to be written down, and does not keep it. Review a proposed change and confirm it before it is saved.

Ask for “Morning briefing” to hear today’s open jobs grouped by nursery and field. “Read my field tasks” gives up to three at a time, with quantities and destinations where available. “Tomorrow’s briefing” looks ahead. Scout uses an installed English voice and keeps the text available if the device lacks one.

“Picked on Friday” means the last Friday; “move it to Friday” means the next one. A late job moves on from today. Routine commands run locally. A question the planner can’t settle goes straight to Scout’s AI when you send it. The AI is Claude Sonnet 5.6, made by Anthropic and reached through your farm’s own Cloudflare account. If it can’t answer, such as when the account’s credits run out, an open model run by Cloudflare answers instead, and the line under the answer says so. Scout sends your words and only the farm records that question needs: a bed, a crop, a day’s or a week’s jobs, the growing guide, or a variety’s seed. It never sends prices, customers, orders or invoices: words that name a customer, a chef’s request or a price stay in the planner. The line under the answer says what was sent and to whom. There is a daily limit. The model cannot edit your plan.

## Where things are

The bar over every page has six words. The word you are on shows its pages beside it, and the page on screen is green.

| Word | Page | What it is for |
|---|---|---|
| **Today** | Tasks | The week's work, nursery and field, ticked as it is done |
| **Plan** | **Map** | Where each crop goes: plant a crop, move it, trade two beds; what stands on any day, what follows it and what it earns |
| | **Timeline** | When each crop goes in and comes out, with the openings between |
| | **Successions** | Repeated sowings and the growing space they occupy |
| **Nursery** | Nursery | The week's nursery jobs with their trays and benches, live trays, supplies, and the benches themselves |
| **Houses & Fields** | **Climate** | The greenhouses as their controllers last read them |
| | **Water** | Fertility and irrigation by garden, tank refills, and irrigation run history |
| **Harvest** | **Orders** | Restaurant requests: review, pick, pack and send. Harvest opens here on a day something is packed or sent |
| | **Forecast** | What the plan gives and earns week by week and over the season, a list to send, and planning a crop to a weekly amount |
| **Crops** | **Figures** (Crop data) | Days, yield, price, spacing and nursery figures, crop by crop |
| | **Seed** | Varieties, seed stock and orders |

A part of the farm that is switched off (**Features…** in the Save menu) takes its page, or its word, out of the bar.

On a phone the bar stands at the foot of the screen: **Today**, **Houses** (Climate and Water), **Harvest** (Orders) and **More**, which holds Find, Loose ends, saving and backup, Scout, and the full planner with every page above. There, **Phone** at the left of the bar comes back.

- **The farm's name**, at the left, opens the **Save menu**: saving, the plan folder, Cloud sync, Snapshots, photos and backups. The bar says nothing of saving while all is well; any trouble stands there in words, and a press on it does the one thing to do.
- **The build that is running** is said at the foot of the Save menu (“Preview” and its number). A press opens **What changed**: every build, latest first, with one line on what it did (and, for the builds up to Dec 10, 2026, things to try), and a mark on the builds this browser has not opened the list for. A dot beside the farm's name means a newer build is ready: reload. Each build's line is its pull request's title; the number and the list are written into `js/built.js` by `tools/shared.cjs` when the site is built (never committed).
- The crop library stands beside the Timeline. It folds away to a strip to give the chart room, and the choice is kept in that browser.
- **Loose ends** is the one list for what needs you. Its orange count is only that: plantings that have no bed yet (a press on their row goes to **To place**), places where ground is booked twice or a planting is longer than its bed, and seed that no row of the Seeds list can count. Under those it lists what can wait, uncounted: plantings with figures of their own, crop figures that want a look, published guidance not yet used, yields nobody has checked and crops with no price, and supplier days that do not say where they are counted from. Each row opens where the thing is mended. It is in the bar only while something needs you: with nothing counted the key is not there, and what can wait is listed again the next time something does.
- There is no settings page. A fact is changed where its effect shows: a bed on the map, a bench under Nursery, Set-up, a crop's figures on Crop data, the frost dates and the field-season dates under **Season…** on the season bar.

## Fertility and irrigation

Water and feed is a part of the farm, switched under **Features…** in the Save menu. Off, the Water tab, the refills on Tasks and the fertilizer on Supplies go, and everything recorded stays in the plan.

Enter label analyses and stock recipes under **Products and recipes** on Water, or start with **Add tank** on Water. Select the garden, tank name and batch size. On **Tasks**, a confirmed empty tank or an approved formula change can have a refill reminder. Use **Refilled as shown** after the tank returns to service. Use **Actual amounts** for a partial or different mix. Record an unscheduled refill with the quiet **Refill** action. Unknown amounts stay unknown.

**Water → Fertility → Garden details** shows the garden’s equipment, refill and field-application history, manual seasonal targets and lab results. Enter rates in lb/acre, then check the pounds for the measured floor or individual bed tops. **Nursery → Supplies** shows fresh product used, product received and the bags needed for open refill reminders. **The tank is the meter**: a refill counts as fed when it is recorded, so the garden's applied total is its field applications and its tank mixes, with no watering to log. Logged waterings estimate the same fertilizer; they stand in the mixes' place only where they account for more, and the two are never added. A garden's floor is typed under **Garden details → Setup → Set floor size**; without one, lb/acre is worked out over the bed tops.

**Water → Irrigation** shows the last seven days or the plan year. Enter actual elapsed minutes, the status and any metered gallons. Rated flow gives an estimate. Additional evidence for the same zone and start time stays with the original run. Review conflicting observations in garden history. Refills and runs survive plan backup, restore and offline sync.

Map each Hunter zone to its controller and station in Irrigation. Use **Open Hydrawise** to operate the clock. After the run, attach a measured volume from Hunter to the matching entry. **Read soil probes** imports Ecowitt snapshots and compact daily summaries. A local reader can collect WH52 data while the computer is awake. [Equipment setup and commissioning](tools/equipment/START-HERE.txt)

## Reading a variety from a supplier's page

In **Seeds**, choose **Add from a link** and paste the address of the supplier's product page. On a device that is on Cloud sync the link is read through the sync service, with nothing more to set up (the service must be version 2 or later: paste `worker/lrf-plan-sync.js` into the Worker again if the planner says it is older). The window opens on the link box alone. When a link cannot be read, it says which step failed and what to do (the device is not on Cloud sync, no connection, the supplier refused, the site is not on the list), and only then offers the other way in: copy the page's text (Ctrl+A, Ctrl+C on the product page), paste it, and give the variety's name. That works for any supplier, with no connection. The fetch service in `worker/` can be set up from the same place, under **Use a fetch service of your own instead…**; its address and key are kept in that browser only, never in the plan or a backup.

## How it looks

The planner is light, whatever the computer's own setting says. On a wide screen the Forecast table sits in the middle of the page. While the layout is edited, the farm photo is settled so that no empty strip shows beside it while its other side runs off the screen (on a screen wider than the photo it sits in the middle), and the scale, top left, is a label over a ruler exactly as long as the distance it names.

## The season's dates

**Season…**, on the season bar under the Timeline, opens the five days of the year the plan is worked out from.

- **Last spring frost** and **First fall frost.** A frost-tender crop is not offered ground open to frost before the first of them, and its harvest ends at the second. A tunnel that still freezes counts both with its own days of protection added. Crates and towers kept under cover move out on the last spring frost unless they have a day of their own.
- **In open ground the first fall frost ends a frost-tender crop's harvest, and what it would pick after it is lost.** A planting whose days would run past it (picked for a set number of days, or to a date of its line's own past the frost) is picked to the frost day, and its yield follows the days that are left: 40 of 90 harvest days lost is 40/90 of the yield. A crop cleared in one day loses nothing when it is ready before the frost, and all of it when it is ready after. A planting with a last day of its own stands over the frost and is picked to it, marked quietly. Hardy crops are untouched, and so is anything under cover: tunnels, houses, and a crate or tower while it stands under shelter. Towers in a garden open to frost are open ground.
- **Cool-season crops, from**, **Warm-season crops, from** and **Outdoor planting ends.** The first and the last day the planner offers a crop a place in open ground. A crop with a field day of its own keeps it.

Change a date and the window says what that would do to the plan as it stands, before anything is changed: the harvests that would end on another day, crop by crop; the yields that would change, and the season's worth before and after; ground that would be booked twice, told apart from what is booked twice already; and the plantings that would stand outside the new dates. Those stay where they are. The planner moves nothing and flags nothing; it only stops offering such places.

**Apply** writes the dates and nothing else, as one step with one Undo. No planting is touched, so setting a date back puts everything back. Dates that make no season (a first fall frost before the last spring frost, outdoor planting that ends before it starts) are refused in words.

## Reading the timeline

A bar names its crop first, then its variety ("Carrot · Early Orange"), with a small photo where there is one. Where the bar is too short for both, the variety gives way first, and the crop's name is the last thing to go. Nothing is cut off; hovering a bar gives all of it.

- **What is shown.** The buttons above the chart choose All, Field, Greenhouses and tunnels, Towers or Crates, each with its count of plantings. With All, the kinds of space sit under headings of their own. The choice is remembered in that browser.
- **Summaries that open.** A bank of towers is one row: towers planted alike are one bar ("Lettuce × 7"). Click the bank's heading, or one of its bars, for a row per tower. A crate space with many plantings has a row per crop, and plantings that go in on the same day are one bar; the arrow by the crop's name opens it to every planting. Live trays are one strip, each cell the most trays standing on the benches that week; its heading opens a row per tray crop, and a click on the strip goes to the Trays view.
- **Scrolling and zoom.** The mouse wheel scrolls the rows, and with Shift it scrolls sideways. **Months**, **Weeks** and **Days** set the scale, from the whole year down to single days, and **−** and **+** step it; Ctrl and the wheel zoom about the day under the pointer. Hold and drag empty chart to move it both ways. The scale is remembered in that browser. The plan is one year, so the widest view is that year, edge to edge.
- A summary bar is not dragged: open it and drag the planting's own bar. A bank shown as one row takes no drop.

## The Map

Every garden stands as a card, closer together than the ground has them, each bed in the green of its crop's age with the crop's photo at its foot. A press on a garden opens it; a press on a bed there opens its card, and **All details** holds everything about what stands in it.

- **The day** is at the foot, with the season beside it: drag along it, step a day, press the date for a calendar, or play the year. Out of season the Map opens on the fullest day of the year, in season on today.
- **Five questions**, at the top: what each bed holds (Variety), its next date, what follows it, its projected revenue and the share of the season it is in use. The day stays as you go from one to the next. **This week** and **Open ground** light the beds they count; **Find** finds a crop, a variety or a garden.
- **Plant a crop** lists what goes in on the day on the Map, sown in the bed or set out, and types to any crop in the library. Pick one, and the beds that suit it are lit, the best first, each with its reason. A press on a bed lays the crop in and says when it would be picked; **Plant it** plants it. A press on a bed that is taken asks whether to share it or to replace what stands there. **Details** sets the feet, the rows and the days first.
- **Move a planting**: press **Move to another bed** on its card, or drag it by hand. A free bed takes it; a taken one trades places with it. With Alt, a copy is left. Let go over nothing, and it goes home.
- **Arrange** sets out the farm: drag a garden to where you want it on the page, or turn it. This moves no ground and no figure; **Start over** goes back to the planner's own order. **Edit layout**, for the real ground, is opened from there.
- Each of these is one Undo.

## A bed's size

Press a bed and its card shows width, length and area (a tower its sites, a bench its tray spaces). They are for reading: nothing on that card changes them. A size is changed in one place, **Edit layout** on the Map, and **Edit the layout…** in a bed's All details goes there with that bed picked.

**Changes in the right-hand panel apply as you make them.** There is no Save to press: a field is taken the moment it is left, and each change is one Undo. The line under the panel's heading says so, and for a few seconds after a change it says **Saved**, what changed and when, with its Undo. A change the guard rails refuse says **Not changed**, and why, in the same place. If the click that leaves a field also closes the panel, the same is said once at the foot of the page. Edit layout's panel has the same line.

**Mixed beds.** A bed in the ground can hold several plantings at once, each on its own feet of the bed or its own rows.

- **Plant a crop on a bed of the Map that is held** and a question opens at the bed: **Split the length** (everything there closes up and the newcomer takes an equal share at the end), **Split the rows** (where the bed's rows divide), or **Replace** (what was there leaves the bed and waits under To place, with its date; nothing is deleted). Each line says what it will do, with the plant counts that follow, before it is pressed. ×, Escape or a click elsewhere leaves without planting anything. No date is moved by any of them.
- **Add planting…**, in the menu of a card on the Map, puts another crop into the same bed.
- **Several varieties in this bed…**, under Variety in a planting's panel, lists the crop's varieties to tick. It says what the division will come to, and **Divide the bed** makes each ticked variety a planting of its own beside this one, on its date, in equal shares along the bed or by rows.
- **Sizes.** Shares start equal and are kept exact, so each comes to the same number of plants. A planting's feet are set in All details, which lists who it shares the bed with, with **Make them equal**. Once shares are no longer equal, a new planting takes half of the share it is put on.
- **Send to To place**, in a planting's panel, takes it out of its bed and keeps it with its date; what it shared the bed with takes up its ground.
- A planting with recorded work, a crop that stands for years and a tray batch give up no ground and are not replaced; the drop says why. Towers are held whole; benches, pots and crates share by count as before. **Only a new planting, on the Map, is asked.** A planting that is moved or copied, on the Map or on the Timeline, is never asked: it trades places with what holds the ground where it can and is otherwise refused, with the reason said. A crop from the library dropped on a held row of the timeline is refused the same way. A planting waiting under To place asks too, when it is put on a bed that one crop holds.

**Personal use or commercial.** A planting is grown to sell unless it is marked for personal use: **Grown for** in a planting's panel, or, for a whole bed or a whole garden, in Edit layout (a bed's panel shows it and links there). A planting follows its bed and a bed its garden, until one says otherwise; a bed that is part personal is a bed where one planting says otherwise. A personal planting is sown, grown, picked and counted like any other: seed, tasks, bench room and supplies do not change. It is left out of revenue (the season's worth, and every dollar figure on Forecast) and out of **A list to send**. Once anything is marked, Forecast offers Everything, Commercial and Personal use, and says in its figures which it is counting. It is a flag, not a share: **Sold %** under Yield and price stays the one percentage. Marking says at the time how many plantings it takes out of revenue and what the season's worth goes from and to.

## Editing the layout

**Edit layout**, under **Arrange** on the Map, is a drawing of the ground as it lies, over the farm's photo: a list of the gardens at the left, the size and place of what is picked at the right, and the beds with their numbers. Plantings are not shown: they stay with their beds, and nothing here plans a crop. **Done**, or Escape with nothing picked, goes back to the Map. Going to another view goes back too, and so does a press on either count in the header (to place, to settle), so that the list it opens can be seen.

- **Pick.** Click a bed; Shift-click picks more; Shift-drag picks a box; a garden's name on the map, or its line in the list, picks all of it; a double click on a bed picks its garden.
- **Move.** Drag what is picked. It lines up with spaces lying the same way and takes the path the row beside it already keeps, with guide lines and the path in feet; Ctrl moves freely. Alt-drag leaves it where it is and sets down a copy (a whole garden copied is a new garden). The arrow keys nudge half a foot (Shift 5 ft, Alt a tenth), and a run of presses is one Undo; they do not move the planning date while the layout is being edited.
- **Size.** With one bed picked, drag an end to change its real length or a side to change its real width, in half feet; near a neighbour's length it takes that length and says whose. The other end stays where it is. Width and length can also be typed, for every bed picked.
- **Turn.** Drag the round handle. A turn settles on a neighbour's line or a square one when it comes close, otherwise on a whole degree.
- **New garden.** Drag a block on the map: it takes the lines of the ground beside it (Ctrl draws it square to the photo) and beds fill it as it is drawn, at the bed width and path the farm mostly uses. Name it, choose the kind of place, the bed width, the path and which way the beds run, or pots and crates instead of beds, then make it. It is made in one step and is picked, ready to move or turn.
- **Tidy.** With several picked: line up sides, ends or middles; space them a typed path apart, or even out the paths between the two outer ones; set them out in rows; number them as they read on the map.
- **A whole garden** can be renamed, given another kind of place (which says first what it does to harvest dates), and drawn larger or smaller than true size to match the photo, its beds' real sizes unchanged.
- **Pots and crates.** A group is set out by how many, of what kind, how many side by side and how far apart.
- **Measure.** Drag between two points for the distance in feet. Typing what that line really measures sets the photo's scale.

Guard rails, not flags. A change that would lay one space on top of another does not happen: it is shown in red while it is held and goes back when let go (an overlap that came with the plan may stay). A space that holds plantings cannot be removed, and a bed cannot be made shorter than what is planted in it. Every change is one Undo.

On the Map, a crop keeps the same pots or crates for as long as it stands, with its name on them, in place of crates filled afresh in order on every date. A crop that went in earlier keeps its place, and later ones make room. While the layout is edited, Fit farm, the zoom buttons, a garden's name and a double click move the view in one eased motion. The wheel is not eased: it zooms at once, about the pointer. A window that changes size is fitted again unless the view has been moved by hand.

## Photos

- A plan file (`.json`) holds the plan only. A complete backup (`.zip`) also brings the farm photo and the variety photos.
- **Backup**, **Add photos…** adds pictures to the plan that is open and never replaces it: a picture file is the farm photo; the plan folder's `thumbnails.json` or a complete backup `.zip` gives variety photos, and the farm photo when none is shown. They can also be dropped anywhere on the page. A variety photo already kept is never written over.
- Loading a plan-only file over a plan that has its pictures keeps them: variety photos stay with the varieties they belong to, and the farm photo stays while the new plan was drawn on the same one.
- A variety whose record says where its picture came from, but whose small photo is not kept in the browser, gets it back without a step: through the fetch service when that is set up, otherwise straight from the supplier where the supplier allows it. Until then the picture is shown from the supplier's site while the computer is online. The plan overview says what is still missing.
- The importer keeps the first product picture of a supplier's page with the variety.

## Seed stock, vendor sizes and sowing

- **Add a seed lot**, the line at the top of Seeds, takes a vendor, a variety, a year and an amount, and saves on Enter. The variety is found as you type. A name that is not in the library asks for its crop and is added with the lot, in one step to undo.
- In the Seeds list a variety sits indented under its crop. Hover a variety (or select it) and **+ lot** opens a line directly under its row, with its vendor filled in and the cursor on the amount: Enter or **Add** records the lot; **×** or Escape closes the line and adds nothing.
- **On hand** is typed in the Seeds list; an order is marked arrived with one click.
- **Vendor size** shows what covers a shortfall at least cost, in the sizes that variety's own vendor sells. The size list comes from the variety's supplier page, so a packet is whatever that vendor says it is.
- Recording a sowing (in All details on the Map, or beside a variety's plantings in Seeds) dates the planting and takes the seed it used off the lots on hand. A planned sowing never touches stock. A recorded one can be taken back, which returns the seed.

- **Order sheet…**, beside the filters in Seeds, opens what is short today: what the plan still has to sow, less seed on hand and on order, set out by supplier in each supplier's own sizes at the least cost, with a subtotal for each and a total. It is right on whatever day it is opened, so it serves the main order and a top-up later. Type an amount on a line to buy more or less than the shortfall; add a variety that is not short; copy, print or download the sheet. **Mark as ordered** puts a supplier's lines into seed stock as on order, in the amounts shown, in one step: they stop counting as short, and "order arrived" in the list later turns each into seed on hand. Where ground is booked twice, seed for both plantings is counted, and the sheet says so.

## Tasks

- **Tasks** opens on today: what is to do today, and above it whatever is late, in two lists. **Nursery** is the raising of the plant: a batch of plug trays filled for several beds, rockwool for the towers, the week's live trays, potting up, hardening off. **Field** is planting, wherever the plant goes (beds, tunnels, greenhouses, towers, crates; bulbs, canes and bought-in plants with the transplants), seed sown in the ground, and crates moved out. Each row carries the variety's photograph.
- The week runs across the top, a cell for each day with the number of tasks still to do on it. A press on a day shows that day; **Week** shows the whole week, day by day; the arrows move a week; the date at the top left opens a calendar to go to any day. The left and right arrow keys move a day.
- Transplants are worked out like this: the plants wanted, plus the buffer, divided by germination, rounded up to whole rows of the plug tray. Plantings of one variety with one schedule are rounded once, as one batch.
- Varieties of one crop sown the same day share trays, each in whole rows: a line says how many trays the lot takes, and each variety's row says its tray and its rows. (Nursery, Set-up can count every variety in trays of its own instead.)
- A tick records the task, at once. The planting is dated, and what a sowing or a planting used comes off stock. A late task is asked the day it was done, in a small calendar that says what each day would move before anything is recorded: a transplant sown or hardened off late goes out as many days later. Work done early moves nothing. Undo takes the step back, and a tick on a done task takes it back.
- A task still to do can be put off to a later day on purpose (**Delay**). A sowing, hardening off or planting out put off takes its planting and everything after it as many days later; potting up and moving out only change the day they are listed on. A task can also be skipped, which takes it off the list and changes nothing else, and it can carry a note.
- Work cannot be recorded on a day after today.
- **Print the week** makes a sheet of the week on screen to carry: a box for each task and a place for the day it was done.
- One line under the lists says what stands on the benches that week, and leads to the same day or week in the Nursery.
- On a phone it shows one list at a time, Nursery or Field.

## Openings, series and plantings to place

There is no page for these: they open where you are.

- **An opening** is ground that stands free before, after or between the crops planned in a bed (three weeks or longer). Openings are drawn on the Timeline as dashed boxes and listed in a bed's panel. Click one and the details panel shows it: how long it is open, what comes before and after, and the crops whose whole cycle goes into it: growing, the full harvest and turnover, in season. Radishes before the eggplant; cabbage after the potatoes. Pick a crop to check its dates, change the day, the variety or the length, and add it.
- Field and tunnel ground is not offered before the first day the plan itself puts anything into unheated ground. Heated houses are offered from January.
- **A series** is one crop every so many days, counted between the days the plantings go in the ground: so many of them or until a date, whole beds or feet of bed each time. The series tool opens in the details panel, from a crop in the library (the small **series** button on its row), a planting's panel (**Plan a longer series**, which copies that planting: this is how tower cycles keep their days), a bed's panel, or an opening. What it would add is drawn on the Timeline as dashed **ghost bars**, and its beds are lit on the Map, before anything is added. One button adds the whole series, and one Undo takes it out.
- The plantings go to the **gardens** ticked (each into the first free space, in that order), to the **beds** named (click beds on the map or rows on the timeline while the tool asks for them), or nowhere yet: **To place**.
- **To place** holds plantings that have no bed. A series asked to wait puts all of its plantings there; one sent to gardens or beds leaves there whatever found no ground. **A date is never moved to make a planting fit.** A planting with no bed counts toward nothing: not seeds required, the sowing lists, bench load or the forecast. So the number waiting is shown in the header on every view, above the crop library, and on a row of its own at the top of the Timeline.
- Drag a waiting planting onto a row of the Timeline, or pick it on the Map under **Plant a crop** and press a bed: it keeps its own date. A free bed takes it whole. A bed that one other crop holds then asks how to share: split the length (the crop there gives up its last feet) or split the rows. Or click one to see the spaces free for all of its days, and place it with a click.
- **Where could this crop go this season?**, at the foot of the series tool, lists every opening the crop's whole cycle fits, soonest first, and the beds with nothing planned all year.
- The quick **N more, every N days** in a planting's panel is unchanged.

## Crop data

Every figure the plan works from, crop by crop. The list at the left has each crop's price and revenue; the sheet beside it has everything else about the one picked. On a phone one shows at a time.

**The sheet.** A figure is plain type until you point at it, then it is a box: type, and press Enter. Grey is a default, bold is yours; empty the box to go back to the default. What the change did is said on the page with **Undo** beside it: how many plantings move, by how many days, and what it does to projected revenue. Ground that would be booked twice is asked about first.

- **The days** are drawn to length, one strip for each place the crop grows in: nursery, growing, harvest, turnover. **Growing** is always days in the bed. **Days counted from** (transplanting, seeding in trays, or direct seeding) says what a figure typed is kept as, and changes only when you change it.
- **Harvest** is a number of days, or the last picking for a crop picked all season. Click it for the first frost, Thanksgiving, or any day. A last picking for the whole heated greenhouse is set once, under **Every crop**; a crop's own day wins, and a crop first picked after it is left alone.
- **Price** has a round tick beside it. **Confirm price** marks it as looked at for the year and goes on to the next; typing a price confirms it. The Forecast says how much of its revenue stands on prices not yet confirmed.
- **Yield** is from one plant, one bed-foot or one tower site. **Picked** says how it comes in. *Gradually*: the yield is a week's picking, so a longer harvest gives more. *Clear*: a total, all of it the day the crop is ready. *On demand*: a total, spread evenly over the harvest. Changing between a total and a week turns the figure into the other and says the sum. A **unit** is never turned into another: the price and the yield stay as typed, and the price asks to be confirmed again.
- **Nursery**, **Bed**, **Harvest and sale** and **Varieties** hold the rest. A variety's days are typed beside its name; open it for its own unit, price, yield and nursery figures. An empty one follows the crop.
- A planting's card has a **Crop data** link at its foot, and the sheet has the way back to the planting.

**All figures** opens the list wide, with every figure in its column. A crop grown in more than one place shows the place most of its plantings are in, and says which. On a very wide screen the list is always wide.

**Every crop**, at the head of the list, holds the farm's defaults: germination, spare plants, hardening off, pots a carrier, turnover, weekly overplanting, personal use, the heated greenhouse's last picking, and what each garden grows as (**Where things grow**).

**Check** gathers what wants a look: a heated crop with no last picking, a price or a yield nobody has set, days that look early, and where a grower's guide counts a crop's days from. Each has its answers as buttons, and one press can answer for all of them. An amber dot is a question for you; an empty ring can be left.

**Plantings with figures of their own** stand at the foot of Check. **Let them follow where nothing changes…** works out which can follow Crop data with no date, yield, ground or dollar changing, says what it found, and asks once. **See what differs…** lists the rest in groups and says for each what letting it go would change. Nothing changes until Apply; the plan as it stood is kept as a snapshot first, and one Undo takes the step back.

**More than one product from a crop.** **Add another product** asks which of three kinds it is.

- **Everything from one place** (tower lettuce by the head, field lettuce by the pound): every planting there is sold as the product, and no longer as the crop's own line.
- **A share of each bed** (full-size carrots and babies): the product gives its share of the bed × its own yield; the crop gives what is left.
- **A share of the harvest** (stems and bouquets): one figure says what one of the product holds or weighs.

A product counts for nothing until every figure it needs is in, and the sheet says what it waits on. Where two come out of one bed, a planting's panel asks **This planting is for**: both, the crop alone, or the product alone. The Forecast, **A list to send…** and the spreadsheet have a line for each.

**A young stand.** A cane crop has the percent of a full yield it gives in its planting year and its second year; from the third it gives all of it. They count for a stand whose year is typed: **Stand planted in**, in the planting's panel.

In the plan these are kept under `assumptions`, the page's name before December 2026; the name is never shown.

## The Forecast page

- **Forecast** (the tab once called Harvest) shows what the plan is expected to give by day, week or month: vegetables, microgreen trays and flower stems, a row to a crop, each counted in the unit it is sold in, coming in as Crop data says (evenly over its harvest days, a week at a time, or all at once). A planting's yield is what it is counted by (plants, bed-feet, trays) × the crop's yield each × its marketable share, spread evenly over the days it is picked. A live tray is counted whole on the Monday it is due.
- It stands in the frame: the title with **?** beside it (how the forecast is worked out, in the glossary's words), one line of figures (the season's worth first, then the week in hand's, crops ready, trays, stems, the picking season, and in amber any plantings with no yield set), the page's controls, then the table.
- **Amounts | Dollars** shows the same table in quantities or in what each crop is worth at its own price; in dollars each kind has a line of its own totals. The foot gives each week's worth, and its corner the season's.
- **Whole season** puts every week of the season on the screen at one press, with nothing to scroll sideways: a column too narrow for its figure writes "1.2k", and where even that will not go keeps its shade and gives the figure under the pointer.
- Click a figure to see which plantings it comes from: "5.6 lb to sell · 1 planting", then a row a planting with its photograph, variety, bed and amount, and how it is picked as a tag (Gradually, Clear, On demand; "Own window" where it, or its variety, has a harvest window or a last day of its own, by the card's own rule). A crop sorted under the wrong heading can be moved between vegetables and flowers.
- **Plan to a weekly amount…**, at the head of the page, opens the series tool asked from the harvest end: so much of a crop wanted each week between two days, and the planner says how many plantings, when and how large, less what the plan already gives. **plan…** on a crop's row (it shows when the row is pointed at) opens it on that crop; so does the window a figure opens.
- **A list to send** makes a plain-text availability list for a week, four weeks or the season, to copy into an email, print, or download as a spreadsheet. Quantities are rounded down, never up; things counted are whole numbers, and a thing sold singly says "each"; the spreadsheet gives things counted whole too. Prices appear only if asked for.
- Days to harvest are the same in every month, and no "summer gap" is taken out of a crop's yield: what is planted to be picked in July counts in July.
- In a script: the forecast is kept for the plan's engine and its options (`LRFForecast.kept(engine, options)`): worked out once, and made afresh with the engine at every change to the plan. `LRFForecast.byMonth(engine, cropId)` gives a crop's forecast sold amount and worth, month by month, in one call.

## The Nursery

**Nursery** holds everything raised on a bench, on three pages and Set-up. A visit opens on Week.

- **Week** is one week of the nursery. At the top, the benches through the season: the tray spaces wanted each week against what the benches hold, a chart for each kind of bench that has room; a press on a week goes to it. Then the week, as it stands on Tasks: seven days with their number of jobs, **Day** or **Week**, and the arrows. Under it the jobs, which are Tasks' Nursery list itself (sowing, potting up, hardening off, and what is late): a tick, a delay, a skip or a note in either place is the same record. A sowing pressed shows its tray at the right, drawn to its grid with every variety's rows, and under it what to get ready: trays by size, bags of mix, seed by variety. **Print sowing report** prints that tray's day. Last, the benches on any day of the week, drawn to scale with the trays on them; **List** says what stands there, sowing by sowing. Going between the Nursery and Tasks keeps the day or the week.
- Where things stand: Live trays, seedling trays, tower seedlings and potted seedlings stand under heat. From the day hardening off starts (so many days before planting out, or the day recorded in Tasks), seedlings stand on the unheated benches as far as those have room, then outside, and what fits on neither stays under heat. A crop listed under **Grown on without heat** stands on the unheated benches between its two days of the year, once its trays have had their days under heat to come up; tower seedlings stay under heat. It is shown, never enforced.
- **Live trays** holds the weekly demand for whole trays sold live: trays a week for spring, summer and fall, days to grow and price for each crop. Every batch is sown that many days before the Monday it is due; the same batches are listed week by week under the demand. A batch that has been sown stays as it was recorded; changes to the demand reach the batches not yet sown.
- **How a tray is sown** is said per crop in the demand table: in cells (cells a tray × seeds a cell, and its seed is then counted in seeds) or in an open tray (grams a tray, counted by weight). A tray crop with no weight on record is taken as sown in cells until you say otherwise. No figure is assumed: a crop sown in cells counts no seed until both figures are there.
- **Supplies** counts what is used once over the season: every plug tray filled (bought by the case of 50), the trays that leave as live trays, rockwool sheets (by the case of 30) and pots. What comes back is counted at the most in use on one day: carrying trays for pots (15 pots a tray, or 10), the open trays under rockwool, and crates. Each is less what you say is on hand. Potting mix is in cubic feet and in bags of 2.8 cu ft: every tray, pot and crate starts from a round figure, shown in grey, and your own figure typed over it is used instead (0 says it takes no mix). The mix row says how many crates were counted, since they carry most of the total.
- **Set-up** is always open, in three parts under a line of the room the benches give. **Benches**: name, house, kind, width and length, whether the bench is in use, and its place in the list; a bench holds its area × the share that takes trays ÷ one 10 × 20 tray, unless you type what it holds. **Hardening off and growing on**: the days of hardening off, and the crops grown on without heat. **How trays and crates are counted**: whether varieties of one crop share trays, and whether sheltered crates stand on the floor or the benches. Every change is one step, says what it does to the room, and can be undone; none moves a sowing, planting or harvest day.
- Tower crops sown the same day share rockwool sheets, whatever the crop. A sheet is 98 cells, 14 rows of 7, and rides in one open 10 × 20 tray with drainage holes.

## Saving to a file

- In Chrome or Edge on a computer, choose **Backup**, **Keep the plan in a folder…** and pick a folder. From then on the whole plan is written there a moment after every change: `little-river-plan.json`, the farm photo, the small variety photos, and a `history` folder with the plan as it stood at the end of each earlier day (the newest 30).
- **Save now** (in the Backup menu, by clicking the save indicator, or with Ctrl+S) writes the file at once. With no folder it downloads a backup file instead.
- A folder inside a synced drive keeps a copy off the computer. If the plan file was changed somewhere else, the planner stops writing and asks which plan to keep; it never writes over a plan it did not put there.
- Firefox and Safari cannot write to a folder. There the plan stays in the browser and **Save now** downloads a file.

## Cloud sync

Optional. It keeps one copy of the plan off your computers, in storage of your own, so a second computer or a phone can open it and a lost laptop does not take the plan with it.

- **The plan in the browser stays the one you work on**, with or without a connection. A change is sent a few seconds after it is made.
- **A write never lands on a plan the sender has not seen.** If another device has saved since this one last looked, nothing is sent and nothing is replaced: a strip across the page says so, describes both plans, and asks which to keep. That is the whole of it on a device set to **Ask me which plan to keep**, as every device starts.
- **A newer plan is opened by itself only when the planner starts, and only over a plan that has not been changed since its last sync.** While the page is in use it is offered (**Open it**, **Not now**), never swapped in.
- Whatever replaces a whole plan, the plan that was open is kept as a snapshot first (below). The cloud also keeps the plan as it stood at the end of each of the last 30 days, and keeps any plan that was replaced on purpose.
- The save line answers for the cloud copy: first in the Save menu ("Saved · cloud 9:14"), and in the bar when there is no connection ("cloud waiting") or it needs something from you.
- The farm photo and the small variety photos travel with the plan.
- **Two devices that both record: "Keep both, record by record".** One line in **Backup, Cloud sync**, set on each device ("When two devices have both changed the plan"). Turning it on takes a named snapshot and downloads a backup first; it needs version 3 of the sync service. With it on, a plan another device has sent is joined with the plan here, record by record (`js/merge.js`), from the plan the two last shared, which each browser keeps for this: a sowing ticked on a phone and a bed moved on a computer are both kept, and seed is drawn once. It is taken in when the page is idle (nothing dragged, no window open, a moment since the last change), **Undo** and what is selected are kept, and a line says what was taken in and from which device.
- **Where both devices changed the same thing, the one that reached the cloud first stands**, and a strip says so until it is dismissed: **See what differed** lists each thing, what it is now and what this device had, with **Use mine** to put this device's value back as a change of its own. Things whose parts are read together are never joined half from each device: a planting's place, a job put off, a crop's selling line, a yield and its basis, a live-tray demand plan and its weekly batches. Work recorded on a planting stands over a move made on the other device, which is said and not applied.
- **When the two cannot be joined safely the planner asks which plan to keep, as before**: a whole plan was loaded on one device (a backup, a snapshot), this browser has no copy of the plan the two shared, or the joined plan fails one of the merge's own tests. The plan as it stood here is kept as a snapshot before anything is taken in (the newest 5, and the first of each hour for a day, apart from the 20 automatic snapshots), and the cloud keeps the plan a joined one replaces. Once a device set to join has sent a plan, a page of an older planner is refused by the service in a sentence that says to reload.
- **After another device's changes are in, Undo takes out only what its step changed**, leaving what the other device did to the same record. A step that recorded work or seed is not undone over a record another device has changed since: take the work back where it was recorded.

Setting it up, once (a free Cloudflare account is enough):

1. Create an R2 bucket. Create a Worker and paste `worker/lrf-plan-sync.js` into it with **Edit code**, then **Deploy**.
2. In the Worker's **Settings**, under **Bindings**, add the R2 bucket under the variable name `PLAN`. Under **Variables and secrets**, add a secret named `SYNC_KEY`: the passphrase.
3. Open the Worker's address in a browser. It should say the bucket is bound and the passphrase is set.
4. In the planner: **Backup**, **Cloud sync…**. Type the Worker's address, the passphrase, and a name for the device. On the next device, do the same, or use **Get it from the cloud…** on the strip.

The passphrase is typed once per device and is not kept: the browser keeps a sign-in token instead, which is renewed as long as the device is in use and ends when the passphrase is changed. Wrong passphrases are counted by the service: five tries in a quarter of an hour, then it takes no passphrase for a quarter of an hour, then half an hour, doubling to a day. A device already signed in is not affected. The service answers the planner's own address only. Neither the Worker's address nor the passphrase is in this repository or in a plan file.

Sync works from the planner's web address, in any current browser. The single offline file keeps its plan in that browser only.

**Optional friend slots on the same Worker:** to give another grower a private sync space without setting up a second Cloudflare account, add a secret named `SYNC_FARMS` holding a JSON object mapping short names (lowercase letters, digits and `-`, 2–32 characters) to passphrases, such as `{"friend-farm":"a-separate-passphrase"}`. Give them the address `https://<your-worker>/f/friend-farm` and their passphrase. Their plan, photos, snapshots, daily backups, login lockouts and sign-in tokens stay completely isolated under `farms/friend-farm/` in the bucket, leaving the root farm untouched.

## Snapshots

**Backup**, **Snapshots…** lists the whole plan as it stood at earlier moments, and goes back to any of them.

- **Take a snapshot** before a large change, with a name of your own. A named snapshot is kept until you delete it, and is copied to the cloud when sync is set up, so it is listed on every device.
- The planner takes one by itself at the first change of each day, and before anything that replaces the whole plan: opening the cloud's plan, going back to a snapshot, loading a backup file. Its newest 20 are kept.
- **Go back to it** asks first, keeps the plan as it is now as a snapshot, and then opens the earlier plan with its photos. **Take it back** undoes that. **Download** gives a snapshot as an ordinary plan file.
- Snapshots live in the browser's database, beside the plan. They are not in a plan file or a backup.

## Where the plan lives

- In the browser you loaded it into, on that computer. Unless cloud sync is set up, nothing is sent anywhere.
- A different browser, computer or phone starts empty until you bring the plan in there: from the cloud, from a backup, or from the plan folder. Without cloud sync, copies do not sync.
- Clearing that browser's site data removes the plan and its snapshots. Keep a copy somewhere else: cloud sync, a plan folder, or **Backup**, **Download a backup**.
- Loading a newer backup replaces plantings, tray demand and seed stock with the backup's. What you settled here and the backup does not hold is put back afterwards: the assumptions list, edits to crops, varieties, gardens and beds made here (while the backup still holds the value you changed), where sheltered crates stand, and tray plans opening on a Monday.

## What is here

| Path | What |
|---|---|
| `index.html`, `css/`, `js/` | The app. Plain scripts, no build step needed to run. |
| `css/parts.css`, `js/parts.js` | The bar over every page, and the shared parts every page of the new look is made from (`DESIGN.md`). `css/app.css` holds the pages not built again yet. |
| `js/phonebar.js` | A phone's bar at the foot, the page More, and the line where trouble with saving stands. |
| `js/awake.js` | The dot nobody sees that keeps the screen from dozing, so that the first touch within a minute of the last answers at once. |
| `js/engine.js` | Planning calculations. |
| `js/rails.js` | The rules that keep two plantings out of the same ground. |
| `js/mappage.js`, `js/mapacts.js` and the files beside them | The Map: `mapsay.js` what a bed says on a day, `maplay.js` and `mapplace.js` where each garden stands, `mapdraw.js` and `mappaint.js` the picture, `mapview.js` the view, `mapopen.js` a garden opened, `mapplant.js` planting, `mapmove.js` moving, `maparrange.js` arranging. |
| `js/map.js` | The ground: every space where it really lies, for Edit layout to draw on and for the pages that measure by it. |
| `js/mapgeo.js` | The geometry of the map, with no page: frames turned to the beds, lining up and spacing, snapping to a neighbour's line and path, filling a block with beds, the rule that keeps one space off another, and which containers a crop stands in. Tested by `tools/mapgeo_test.cjs` on made-up shapes. |
| `js/mapplace.js` | Where each garden stands on the Map: what the grower set himself (`gardens[].onMap`), and for the rest their true order with the space between them closed. |
| `js/mapedit.js` | Editing the layout: picking, moving, sizing, turning, copying, adding and removing spaces, a new garden drawn as a block, tidying, pots and crates, measuring and the photo's scale. |
| `js/guide.js` | Crop defaults checked against Johnny's Selected Seeds and the New England Vegetable Management Guide. |
| `js/seeds.js`, `js/seedlib.js` | The seed library: one list of varieties with what the plan needs of each, seed stock, vendor sizes, sowing records, a photo gallery, the crops, a detail panel, and the importer. |
| `js/seedcount.js` | Count seed (#1261): every packet as a row with pictures of how full it is, on a phone as cards with a number pad, on a computer as a table to type in. Its rules and what it saves are in `js/seedlib.js` |
| `js/sowing.js`, `js/week.js`, `js/sowview.js` | Practical sowing (plug trays, whole rows, batches shared by plantings); the tasks of a planting and what recording one moves; and the Tasks view, nursery and field. |
| `js/succession.js` | Planning ahead, as pure functions: a series of plantings, openings and what fits them, and plantings that have no bed yet (where one would land, how a bed could be shared). All obey the guard rails and the season. |
| `js/bedyear.js` | A bed's year, as pure functions: what stands in it on a day, what comes after, whether its ground is open, its week, and the farm's fullest day. Every page that counts open beds asks here |
| `js/ahead.js`, `js/series.js` | The same, opened in place: an opening in the details panel; the series tool with its ghost bars; the "To place" list, its row in Loose ends, and the question a held bed asks. |
| `js/timeline.js` | The season timeline: filters, summaries that open, one continuous scale. |
| `js/forecast.js`, `js/harvestview.js` | The harvest forecast: yield by crop and day, the three kinds it is sold as, and the lists that go to a chef. |
| `js/trays.js`, `js/traysview.js` | Weekly live-tray demand and the batches it produces; and the Nursery view with its four tabs. |
| `js/nursery.js` | The nursery, with no page: bench records and their edits, the room on each kind of bench through a season, and what the season uses (trays, rockwool, pots, carrying trays, crates, mix in cubic feet and bags). |
| `js/bench.js` | What the Nursery draws of the benches: Week (a chart for each kind of bench, and the benches on a day), Set-up (the benches, hardening off and growing on, how trays are counted), Supplies, and the one line Tasks shows. |
| `js/folder.js` | The plan kept as a file in a folder the user chose: written as it changes, daily history, and the rule that it never writes over a plan it did not put there. |
| `js/sync.js` | Cloud sync: what to send, what to open, and when to stop and ask. It talks to the Worker in `worker/lrf-plan-sync.js`. |
| `js/snapshots.js` | Snapshots of the whole plan, kept in the browser's database. |
| `js/kept.js` | The plan as the cloud held it when this browser was last in step, kept in the browser's database with the stamp it belongs to: the plan to compare with when two devices have both changed theirs. |
| `js/merge.js` | Two copies of one plan joined record by record, with no page: what each side changed since the plan they started from is kept, a job recorded on both sides draws seed once, and a joined plan must pass five tests or is not used. Nothing on the page calls it yet. |
| `js/backupui.js` | The Cloud sync and Snapshots windows, and the strip that asks which plan to keep. |
| `js/thumbs.js` | Small variety photos, shown wherever a crop or variety is named. They are made in the browser from the photos in a backup, from a file you choose, or from the address a variety's record names, and kept in that browser. |
| `js/reader.js` | Reads a supplier's product page into variety details. Generated by `tools/build_reader.cjs` from `tools/reader/`; do not edit it here. |
| `worker/lrf-variety-fetch.js` | The small fetch service (a Cloudflare Worker) that fetches supplier pages for the importer. Its key is set on the Worker and typed into the planner's settings; it is never stored in this repository. |
| `worker/lrf-plan-sync.js` | The plan sync service (a Cloudflare Worker with an R2 bucket): conditional writes, daily copies, snapshots, and a count of wrong passphrases. Its passphrase is set on the Worker; it is never stored in this repository. |
| `fonts/` | Typefaces, under the SIL Open Font License (see `fonts/LICENSES.txt`). |
| `sw.js`, `manifest.webmanifest`, `icons/` | What makes it installable and usable offline. |

The files here are generated from the working copy of the app. Changes made directly in this repository will be overwritten by the next update.

## Ownership and license

The Little River Farm Planner and its assistant, Scout, were created and are directed by Joshua Schiff, with the help of AI coding tools. Copyright (c) 2026. All rights reserved. The source can be read here, but it is not open source: see `LICENSE`. Each hand-written script, the style sheet and `index.html` carry the notice as their first comment; put it at the top of a new one. Typefaces and test tools keep their own licenses. The planner is independent: it is not made, endorsed or sponsored by the makers of the controllers, injectors, sensors, bookkeeping or greenhouse software, or seed it names.

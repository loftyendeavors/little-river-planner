# In the field

*Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. Not open source: see [LICENSE](../../LICENSE).*

*Part of [what the planner is](../PRODUCT.md), whose first two sections come first.*

## The farm walk

The weekly farm walk is the centre of the farm model (AGENTS.md §5). Water, feed and climate run as one farm model: one steering move a house a week; following the light, in temperature and in water, is the baseline and is not a move. Observations are recorded on the phone during the walk. A scouting log (observations tied to a bed and a planting, with photos) is in `docs/IDEAS.md`.

**A tissue or lab result is entered on one page of the walk** (owner, Dec 22, 2026, 4:41 pm: "Keep it"). It works like the plant page: a picture, a slider (Low, In range, High), the word, Save. Only when the element is not low does it ask whether one of its look-alikes is. The lab's figures are optional and typed on the phone's own keyboard. The result closes the sample; the find takes its new name ("Low potassium in the leaf") and the walk keeps asking gone, better, same or worse until it is gone. Nothing changes the feed. Tissue samples are his usual test and a disease lab is rare, so a disease lab stays a small option. **Scout is one small button at the top of every walk page,** as in the rest of the app. On a Monday the houses come first; on any other day, what is at the lab. A round that unifies this with the rest of the walk comes before any screen is built from it.

**The walk, round 7, is kept** (owner, Dec 23, 2026, 7:20 am: "Go with 7", after seeing it beside the two before it). One question a page, five words in place of the slider, nothing moves after a press, and the walk now takes in soil, what got done, whether last week's move worked, fruit set, this week's move and the week's list. **Bag drainage is no longer asked;** it stays under Drip and water. "Some of it" on jobs and where on the plant are dropped. It replaces rounds 4 to 6 for pages, order and controls; their pictures, names and checks stay. The questions, when each shows and what it changes: `docs/design/water-and-steering/walk-round-7/`. **Its look is `look/` there,** from round 5 of the phone layout, for the walk's pages only (owner, Dec 23, 7:23 am); the phone's bottom bar and new Today are not kept yet, so the walk still opens from Today, Walk. **Decided for the build the same morning:** the move always comes from `js/farmcore.js`, never the drawing's rules; nothing is sent until he approves the week; photos stay on the farm. Where the two rules differ is on #1178: the engine's stands on House B's bags (never drier or wetter with end rot, split fruit, or soil felt dry or wet), and a problem still open from last Monday comes to count against a move, as drawn. The build: records #1173, #1089 to #1091, #1174 to #1178; pages #1179 to #1186 and #1102 to #1104.

**Leaned and lowered is asked once a walk, with a picture of a lowered row** (kept Dec 26, 2026; decisions of Dec 23 and 26). Three keys: Yes, all rows; Only some rows; Not today. In Only some rows each row of a bed is a strip of the picture that comes into color when it is touched, and only those rows are written down, with the day. The rows left stay on Today as Lean and lower until they are done or the next walk asks again. The job has no day and is never late: the planner doesn't know how high the vines are, so when to lower is the grower's call. It is asked for tomatoes in covered houses, full size and cherry, from six weeks after planting out (a starting value). Learning the grower's rhythm from the days written down comes later.

**A problem marked on a bed keeps the stretch that was marked** (#1444). It is drawn again on the same plants, on any device. Words still say north, middle or south: a third is named once the stretch goes about two rows into it. A walk saved before this shows its thirds. The next week's "Is it better?" page draws the house's beds small, with those plants marked, so whoever walks goes straight to them; on the smallest phones the words alone say where.

**The way into the phone checks for now** (Dec 20, 2026, relayed by ChatGPT on #876, in his words: "Keep the house list and recovery controls for now"): Today → Walk keeps its house list, Back, Undo and the bed inspections still open until the full walk is drawn.

**A keep out is said on the walk** (#1729). While a spray's hours run, the house or field says until when where the walk lists it, stands after the houses that can be gone into, and says it again before its first question, with another house offered first. It reminds and stops nothing. A helper's phone reads it from the newest copy it has, also while a walk is open. On the grower's own device a spray written on another device comes in once the walk is closed, as every change does.

**Grape tomatoes are grouped with cherry tomatoes for steering** (owner, Dec 22, 2026, 2:17 pm: "it its own crop, but can be grouped with cherries generally for purposes of crop steering, intelligence, etc."). The walk, the engine's advice and Scout's explanations read and move them with the cherries, never with full size. Grape stays its own crop everywhere else: Map, Seeds, Forecast and orders.

## The crew's own phones

A helper works from their own phone, on the planner's own pages with less on them (#482; drawn in `docs/design/crew/round-1/`, kept December 28, 2026).

- **The owner lets each person in,** on Your farm, by a link they text. There is one choice for each: **Jobs**, or **Jobs and the walk**. The link works until the owner takes that person off, which shuts that phone out at once. What the person recorded stays.
- **Three places: Today, Map, Harvest,** and the farm walk for whoever has it. The Map is to look at.
- **A helper's phone is never sent** prices, revenue, orders, customers' names, a note that was not shared, or lab results. Leaving them off the page is not enough: the service that keeps the plan holds them back. A spray that still holds is sent, with its place, its times, the product's name, what it was for and its label's hours and days, so that nobody walks into the bed or picks it; who sprayed, how much, and the note stay on the farm. Houses, Field, Scout, Loose ends and the seed shelf are not there, because they work real equipment, or the plan.
- **Only the owner approves** a house's week, moves a job, sets a limit or confirms a lab value. A helper who can't do a job says what is in the way, and it stands at the top of the owner's Today until it is answered. So does a house a helper walked, until the owner has gone through its move. A sowing over two weeks late is the owner's to drop, move or call sown, and is not on a helper's phone.
- **On the walk a helper answers what stands in the house:** how the plants look, soil, leaks, problems with photos, leaning, last week's jobs. The move, whether last week's worked, fruit set, naming a photo, samples and lab values are the owner's. Of two answers to one question the later stands, but what a find is called is the owner's to change. Leaks, soil and wilting are asked once the owner's planner has been open that day, since the meters are read there.
- **Anyone can add a job,** and records what they pick.
- **Every record says who and when.** Only that person or the owner takes it back.

**The sheets a crew works from on paper say what the plan says, and nothing private** (#755).

- **What can't be done yet stands apart, under On hold:** the place, the amount and the day the bed is free, with no box to tick. It is on the sheet whether or not a note is shared. Printed again once the bed is free, it is a job like the others.
- **A bed is cleared before it is planted.** A tower out and in again on one day is two lines, first the variety that comes out, then what goes in, each with a box of its own, in the order the towers stand.
- **A note is the grower's own until it is shared,** with **Include on crew sheets** beside it, which is off for every note. Shared, it is on the printed sheets and on helpers' phones. A note that is written over is private again.
- **A sowing says its rows and their length, "5 rows × 50 ft",** on the job and on the sheet.

## Recording a harvest

**The pages under Harvest stand in the order Harvest sheet, Inventory, Orders, Kitchens, Invoices** (Dec 31, 2026): what to pick, what is in store, who gets it, what they ask for, what they owe. The Forecast stands under Plan, where it is read. On the Forecast a week's dollars are said at a touch of the chart, and no row of figures repeats the chart.

**The pounds are what counts.** Yield, Forecast, the restaurants' weeks and Inventory read the amounts recorded, and nothing else on a harvest moves them. A harvest can also say which rows it was picked from and how many feet along them; that only tells the next picker where the last one stopped.

**A picking that comes to less than was asked for can be left at that.** "Leave at 17 lb" is kept on the harvest, so every device shows the crop as done and 3 lb short, and no longer as one to go on with. The amounts stay what was picked.

**A harvest taken back on one device is taken back,** also where the other device had only left it at that. It stays where the other device had changed what was picked.

**A harvest recorded wrong is corrected where it stands** (#770). In the window "Record a harvest", each harvest of the day is its crop's photo with its amount on it. Pressed, it has the window to itself: the photo, the amount, the culls, Save and Take back. It is the same harvest after: one step to undo, and never a second picking. Scout does the same from one sentence ("The basil was 5 lb, not 3"), shown before and after, and saved on a press or a spoken yes. A wrong day or bed is taken back and recorded again.

- **What wasn't changed isn't judged again,** so an amount can be put right after its planting was taken out.
- **The rest stays as it was recorded:** the day, the bed, the rows, whose it is, and that it was left short.
- **Nothing is written over what another device changed** while the window stood open. The window says so.
- **Corrected on one device, taken back on the other:** the correction stays, and that is said. Where the other device recorded it again with the right amount, it counts once. Corrected on both to other amounts, the one saved first stands, and the Cloud sync window says what each device had.
- **A helper's picking the grower has corrected is the grower's.** It keeps the helper's name, and the helper can no longer take it back.

**One press can fill an amount from several beds.** Each planting gets a harvest of its own, all of them or none, and one Undo takes them back together.

**Two devices that recorded the same picking count it once.** It is the same picking when the planting, the day, the product and the amounts are the same and the rows don't say otherwise. The same pounds from other rows are two pickings. Because two real pickings can be alike too, the second record is kept, and Loose Ends asks once, under Needs you: "Keep one: 5 heads" or "Keep both: 10 heads". Until that is answered one counts, and nothing else waits for it. The same holds when a helper records on their own phone what the grower, or another helper, has recorded too. Where the helper's phone already showed that picking, theirs is a second one: both count, and nothing is asked. Where the rows only partly match, both are kept and the planner says so, for the grower to settle.

**Once a season the Forecast asks to use the farm's own yields next year** (#1605, `js/ownyields.js`). From December 1, on the Forecast and in one line on Today, until it is answered or put away with "Not this year". No yield changes without the grower's yes.

- **What is asked.** Each yield that was 15% or more off what was recorded, with at least three weeks written down, by the limits Picked goes by. A week nobody wrote down is left out. Yields typed on one planting, live trays, a crop packed two ways, and plantings forecast by different figures are not asked about, nor is a part of the farm that is switched off. A crop cut once is held bed by bed, from three beds.
- **A thin record starts switched off:** a yield with fewer than two thirds of its weeks written down says so.
- **A crop sold by the head is never raised over one a plant.** More than that was more plants, not a better yield.
- **The yes counts for next year's plan only.** The figures come into use when the plan is turned to that year, so this year's Forecast and Picked keep the ones they were made with. Turned back, they go again, for the latest season answered. A yield changed by hand in between stays as the grower set it. The same holds where one device said yes and another turned the plan.

**What the Forecast says is kept once a week** (#1701, `js/forecastlog.js`), so that a season's end can tell how good it was and how early. **Look Back**, a side of the Forecast, shows it (below).

- **When.** The first time the plan is open in a week, Monday to Sunday, and always before that week's first change. With a cloud, once the planner has looked there since the week began, or can't. A week it wasn't opened in has none, and none is filled in later.
- **What.** For each row of the commercial forecast, what there is to pick that week and in each of the seven after it.
- **It stays as it was written.** No change to the plan, Undo or later planner touches it. Of two devices that both wrote a week the earlier record stands, whole. An earlier version or a backup opened over the plan of the same farm keeps the weeks said since.
- **It is no change of the grower's:** no step to undo. It is not sent to the cloud or written to the plan folder by itself, where another device would ask which plan to keep: it goes there with the next change. The sample, a practice copy, a helper's phone and a window that only shows the plan write none.

**Look Back says how far ahead each crop can be promised** (#1701, `js/lookback.js`, `js/lookbackpage.js`): "Promise cucumbers two weeks ahead." One crop's season at a time, a bar a week: what was forecast one to seven weeks before, and what was picked of it. What sold joins them once sales are kept in the plan (#347).

- **A good week** is one picked at 85% of its forecast or more, the limit Picked goes by. A crop can be promised as far ahead as at least 80% of its weeks were good, at that distance and at every nearer one. A week something was picked in that the Forecast had said next to nothing of is not a good one: nothing could have been promised. A good week's bar is dark and one that was not is pale, so the count can be checked by eye. A week with no forecast kept at the distance pressed is only an outline, and is in neither count. (With sales in the bars, dark is what sold; how they then also say good or short is still to be drawn, #347.) A crop opens on the first distance that did not hold, the one its answer speaks of.
- **Off to the same side at all seven distances, by 15% or more, in most of its weeks too,** it is the yield and not the season. The page says so, and leads to the question about yields once the planner asks it (from December 1). Weeks with nothing picked are left out of that, and a crop packed two ways or with a planting that failed is never called that.
- **A week nobody wrote down is not one with nothing picked.** Its bar stands empty and is not counted. Where that week's own record says there was nothing left to pick, nothing written down means nothing picked: so a planting that failed still counts as weeks that fell short.
- **A part of the farm switched off** was a choice. What was forecast before that day of the weeks after it is not held against the Forecast. Once the part is on again, the weeks it was off are left out: their own record says nothing to pick, today's plan says something, and nothing was written down. This holds for a crop grown only in that part. One that also stands elsewhere has something to pick by its own record, so those weeks can still count as short: the plan keeps no day of a part that is on again. It errs toward promising less.
- **Too little to say.** A crop is judged from three weeks at every distance, with at least two thirds of its due weeks written down. Until any crop is, the page gives the day the first one can be.
- **Looking changes and saves nothing.** The one key that does is "Promise 2 Weeks Ahead", under a crop that held only so far (#1876, `js/promise.js`). It is the grower's to press or to leave, can be undone, and is asked again only when a promise reaches further than the crop has held. Beyond the promise a kitchen sees "Likely" and no amount ([Restaurants](restaurants.md), "A likely week").

**What sold last year stands beside this year's plan** (#347, `js/soldlast.js`, `js/soldpage.js`). **Sold**, a side of the Forecast, has a row for each crop: last year's sales over this year's plan, which fills with what has sold so far. A crop pressed opens its months and the kitchens that bought it.

- **Dollars, not amounts,** while a year in it has invoices without units, as 2026 has. A higher price then also reads as more to sell.
- **What sold is the least that kitchens wanted.** The page never calls a plan too much. A crop counts as more or less from $500 on.
- **Tomatoes of 2026 are left out,** and any crop can be, for one year's sales at a time. A crop left out counts in no sum.
- **A sale that is no crop of the plan is never spread over crops.** Its sum is said under the list.
- **Nothing is said to have sold so far until a sale of this year is read.** None known is not none sold.
- **Last year comes in as one file, once,** by the key "Bring In Last Year's Sales" (`js/salesfile.js`). Before that the page shows what the plan has to sell, month by month, beside the key. It asks first, with the year's sum and its months, keeps the plan as it was under Earlier versions, and is one step to undo. The same file again changes nothing. It holds customers and prices, so it is kept with the farm's private notes, never in this repository.
- **It saves four records and moves nothing planned:** the sales, the names on the invoices and their crops, who bought, and the crops left out.
- **"Send Kitchens These"** opens the list to send with those crops chosen, and sends nothing by itself.

**What kitchens asked for is kept each week** (#1761, `js/asklog.js`), beside what the plan had to sell, so that a season's end can tell what ran out, when and by how much. "How many beds of each crop next year", below, reads it.

- **When.** Each time the planner has read the kitchens' plans, which it does by itself while it is open and in step with the cloud. This week is written, and every coming week something is asked for in. It follows the asks until Sunday night and is never changed after, by a kitchen's next plan, an answer, a yield or an order.
- **What.** For each crop and unit, the amount asked for, each kitchen's own ask and order, and what the week's commercial forecast had to sell before anything was promised. An ask and the order saved from it under Buyer demand count once, by the larger. A crop the farm doesn't grow is kept by the name the kitchen wrote. A crop now counted in another unit than it was asked for says no amount to sell, instead of 0.
- **An ask the planner can't see stands as it was last read:** while a kitchen's page is paused, or turned to Season Planning after it sent a plan. A list sent since then counts in the weeks it names, and goes before the plan for a crop on both. An ask that names no week isn't carried into the weeks that come while the page is paused; those say whose asks were not read. An ask the kitchen's next plan had to leave out stands too, because its page had none of the crop to offer it that week, until it sends a plan that could name it. Turning a kitchen's page off, or taking the kitchen off the buyers, takes its asks out of that week and the coming ones; the weeks that are over keep them.
- **A week whose asks could not be read has no record,** which is not the same as a week in which nothing was asked for. A farm without the kitchens' cloud service has none.
- **It is no change of the grower's,** as with the forecast above: no step to undo, and it goes to the cloud with the next change. Of two devices that both wrote a week the later reading stands, whole; the asks of a kitchen it could not see come from whichever read them last.

**How many beds of each crop next year** is settled on one page after the season, Next year under Crops (`js/nextyear.js`, `js/nextyearpage.js`, #1762). It starts from what was picked, what sold and what kitchens asked for.

- **It asks about two kinds of crop only:** those with more grown than sold, and those kitchens wanted more of. The rest are one line.
- **The answer is Leave Out, Add or Keep,** given on the picture of the crop's own beds. Whether a crop is worth its work is the grower's own judgment: no hours are recorded or asked for.
- **Which beds didn't sell is worked out by date,** and the page says so, because no invoice says which bed a crop came from. Each week's sales are taken from the oldest that was picked and still keeps. A bed is one too many when the others could have filled all but 15% of what it gave. Any bed can be pressed instead.
- **What a part of the farm that is switched off gave** still counts as there to sell, because an invoice doesn't say where a crop came from. Its beds are not asked about.
- **At the turn of the year** January's sales go first to what was picked in January, and only the rest to December's beds.
- **Another bed is wanted** when kitchens asked for at least half an average bed more than there was. It goes in the weeks where most was missing. A bed that failed is no reason for another: it is counted as if it had stood.
- **Each crop is settled in its own time,** once its last picking is past and what was stored of it no longer keeps. Until then it is under May still sell, where the grower can settle it sooner.
- **A crop with too little written down is named and not judged.** That is under two thirds of its beds, or of its weeks where it is picked again and again. So is one whose beds are sold as more than one product, one invoiced in another unit than it is picked in, one with no bed to leave out (towers and crates), and one that was mostly picked before the first sale the planner knows of.
- **Without sales in the planner no bed is called too many.** Only what kitchens asked for is read, and the page says so. Sales come with #347.
- **The last key saves the answers and moves no planting.** A crop saved once stays saved, also on a day it can't be asked about. They wait in the plan (`settings.nextBeds`) for the plan that is started from this year's beds (#1763), as one step with one Undo. A new season's plan starts without them.
- **What a season has to have recorded for it:** every picking for sale, against its bed; invoices that name the crop and the unit (#348); and what kitchens asked for beside what there was to sell, kept week by week (#1761), because that can't be worked out later.

**The harvest sheet is one page for every farm** (`js/harvestday.js`, #1379): what to pick today, garden after garden, with the garden's beds beside it. Harvest opens it while something is left to pick.

- **Where restaurants order,** it lists what the approved orders of the next delivery ask for, and "All ready" beside it lists everything that can be picked. What is asked is shared over the gardens that have the crop, as they are walked, in whole heads or quarter pounds, and nobody is sent to another garden for the last tenth of an order. A garden left short passes the rest on to the next. An order is never filled from what is grown for personal use; that is a line of its own. A crop left short for one delivery is still to be picked for the next one of the week.
- **A harvest counts for the orders of the week it is picked in.** The + beside a crop in Orders and Inventory opens the full window on that week and on what is grown for sale, and asks which planting it came from where several could give it.
- **Each crop has days it stays fresh after picking.** Crop data shows a suggestion, the short end of a published range where one was found, and the grower types over it. A crop the forecast sells from storage keeps for its weeks of storage. The oldest picking of a week leaves first; what is left is getting old from half its days, and past them it can only be written off. It moves no date and no figure of the plan.
- **Inventory shows what is picked and still free, the oldest first** (`js/orderstock.js`, #1308): what is getting old, what is free with the kitchens it is promised to, and what is all promised. A picking past its days stays a week, to be written off. A write-off or other use can be undone, from the line that confirms it or on the crop. Pressing a crop opens a text for a kitchen, the last one that bought it first, with its own price, the farm's, or what it last paid. The grower's phone sends it. What is free can go on a kitchen's approved order of that week as a change, which is saved like any other.
- **Invoices is one register** (`js/orderbills.js`, #1308): what waits for the grower first, then the newest delivery. The open invoice reads as it was packed, beside the email it goes to, and one press sends it. Send in the list opens the invoice and mails nothing. An invoice reads Paid, or what is left of it, only by QuickBooks' own balance.
- **An invoice names each crop, and the grower sees the names first** (Dec 31, 2026, #348). One item in QuickBooks for each crop and unit, `Lettuce (head)`, with the variety under it only where the order names one. Invoice Names shows an order as it reads today and as it will, puts the names that carried a note in brackets first, each ticked as right or typed over, and makes the items on one press, asked once. A new crop is billed under its general item until its own is made. A name changed in QuickBooks is changed back only on a press. On the real books it can only be kept, until a trial in the practice company shows what a changed name does to invoices already made.
- **Without an order there is only the forecast,** shown in gray. It is never recorded as it stands: the grower writes what was weighed or counted. The same holds on a farm without restaurants, which sees no word of kitchens or orders.
- **Each bed shows which part to cut** (#1754): its plants in their rows, in color from the near end as far as the amount goes, and the share of the bed that is. The planner knows how much is ready and not which plants. The amount is shared over the beds by what each has ready. A crop with one head, root or stem a plant is gone where it is cut; one picked again and again, like tomatoes or kale, is picked over along the whole bed.
- **A picking can be undone until the next crop is picked,** where it was recorded. After that it is taken back from the crop's own line.
- **"Only part" opens the bed that ends first.** The amount in the box follows the rows and the feet marked there, and can be typed over.
- **Record harvest on Today opens the sheet** (Dec 28, 2026), and on a day gone by the window "Record a harvest", because the sheet records only today.
- **A picking is recorded on the day it is made.** The sheet for a later delivery can be read and printed, and it can be picked for on any day of that week. Another day, or culls, goes through the one window "Record a harvest".
- **Several harvests from one garden are recorded one after another** (#745). A garden named in the search of "Record a harvest" lists its own plantings first, those ready that day at the top. After a harvest is saved, its message offers Undo and, when something else in that garden is ready that day, "Another in House B": the window opens again on that day and garden, and which planting it is is asked, never taken for granted.
- **A crop's card has a Record harvest key** (#1213), under the bed's figures, from the first planned picking until the planting's removal is recorded. It opens that window on that planting, for today, with the amount left to write. A crop marked failed has none.

**The gardens are listed in the order the grower walks them,** an order of the farm's own that is set by the grower. A garden it doesn't name comes after it, in the farm's own order. When two devices have changed it, one order stands whole; the two are never mixed.

## The plants that went in

- **The bed is the control** (approved Dec 29, 2026; `docs/design/plants-went-in/round-2/`, #784). A planting-out job on Today shows its plants in their rows. The grower slides to where they end, types the figure, or goes one up or down. A job of several beds has one for each.
- **A full bed is one press.** A count is kept only where it differs from the plan; none is a count too.
- **What follows a count is the forecast, and nothing else.** Bed, seed, days and the planned number stay. A crop counted by the foot of bed keeps its forecast unless none went in.
- **It is put right on the planting's card,** after a miscount or when plugs fill the gaps, and the day it went in stays.
- **Work recorded at two times is two lines, each with its own Undo** (#787). Work recorded in one press goes back in one press.

## Outdoors, in bright sun

Kept as drawn December 29, 2026 (`docs/design/bright-sun/round-3/`); the page is `js/outdoors.js` (#1759). Not tried yet in real sun, with wet or gloved hands.

- **One job fills the phone:** the crop, garden and bed, the amount as the one large figure, and a green key across the foot that saves it and says so where it was pressed. Then the next job comes. Beds are said in words, never as a row of bars.
- **It opens from a wide key on Today and on Harvest,** on a phone only and for that phone only, and ends with Close or with the day.
- **Nothing is said by a tint,** because sun takes tints first. Letters are 20 or larger and keys 56 or larger, but for the count on the way in.
- **It is picking, and the jobs that one press finishes.** A job that asks something first stays on Today, and so does a late planting job, which asks for the day it was done. The last page says how many are left there.
- **The order is the gardens as they are walked.** "Not now" puts a job last for that visit only. A crop that can't be picked is left out of the turn and the count, and the list says why.
- **Less than was ordered is recorded, then asked about once:** pick the rest, or leave it at that.
- **It opens again after a reload,** until Close or the end of the day, and says without a signal how many presses are kept on the phone. The screen stays on for two minutes after the last press.
- **It records as the harvest sheet does:** an amount without an order is always typed, a bed that a spray still holds can't be picked, and Undo takes back what one press wrote.
- **A second press just after the first doesn't count,** since a wet glove presses twice.

## When a planting fails

Kept as drawn December 29, 2026 (`docs/design/rescue-plan/round-2/`). What can still finish is worked out in `js/bedchoices.js`, who to tell in `js/tellkitchens.js`; the page is `js/failpage.js` (#1721).

- **Two questions, one at a time:** what goes in the bed, then who needs to know. Then what was done, with one Undo for all of it.
- **Every choice can still finish** in that bed when it is sown on the day of the failure or later. The same crop comes first, then the others by first pick, never by money. Leaving the bed open is always a choice.
- **Left out of the choices:** a crop with nothing to pick before the frost, one the bed's next planting comes too soon for, one out of season, and one that would be picked only in its own summer gap. A crop with fewer days to pick than usual stays, with the smaller amount.
- **The planner writes to a kitchen and the grower sends.** On a phone Text opens its messages with the words in place, and the grower picks who they go to; on a computer the words are copied. A kitchen that is skipped becomes a job for today.
- **A kitchen was counting on it** when it has a saved order, or was sent a yes, for a week in which the failure leaves less than was promised. With none, only the bed is asked about. One no longer sold to is never told. The words say every stretch with none of the crop, and where there is only less. The same crop put in its bed again counts for what the Forecast says it will give, so a kitchen it serves in time is not told.
- **Words the grower typed stay with what they were typed for.** Another choice that says something else starts with words of its own, and the first choice picked again has the grower's back. A kitchen told already is asked about again where the words now say something else.
- **Each choice stands on the months as the Timeline draws a planting** (kept December 31, 2026, `docs/design/rescue-plan/house-2/`): its photo at the head of one bar in the crop's own color, pale while it grows and deeper while it is picked. The lost crop's picking stands once above them, in gray. The same in a field and in a house.
- **The failure is saved when its day is chosen.** Leaving halfway keeps it and nothing else. Seed that is short is said beside a choice and never bars it.
- **A bed in a greenhouse or a tunnel is asked the same two questions** (kept December 30, 2026, `docs/design/rescue-plan/house-1/`, #1824), with these differences:
  - The strip of picking weeks on a choice is to be drawn again with something the planner already uses (`docs/decisions/2026-12-30-house-fails-without-the-strip.md`).
  - Only crops the plan already grows in that kind of house are offered, and a choice needs two weeks of picking, or all it ever has.
  - "Plants Bought In" stands beside the same crop sown again. The grower sets the day the plants arrive, a week at a time; a week from today stands at first.
  - Where a crop's yield is a season's total, every choice is measured in weeks of picking, and a line says why. Pounds would show no loss, since the total is the same however short the season.
  - A first pick in October or later says "Fall light may make it later", because the plan's days to the first pick are the same in every month.
  - The one choice of another family is pointed out when there is only one. The planner doesn't ask which disease or pest it was.
  - The kitchens hear only the weeks they come up short, because the other beds often go on picking. They are told the rest will be full only where every later promise is covered, and never by a new planting whose crop has only a season's total. Where one of those weeks has nothing left, they hear every stretch with none, as for a field.
- **A planting that has only some of its bed's rows** is offered its own crop in those rows, in a house. In a field it is marked failed and nothing more is asked.

// The route: every chapter, every stop, with the exact words. The boards, the page to press and the check read this one file.
// A stop: [id, words (said and written, under 12), what it points at, what you do, what it proves, options]
// options: phone (the words on a phone, where its page differs), needs (a feature that must be on), only ('laptop' or 'phone'), quiet (the words where there is no microphone), look (nothing to press: Next goes on)
const ROUTE=[
{id:'first',page:'Start',name:'The first five things',asks:'What will I use every day?',stops:[
 ['tick','Here’s today’s work. Tick a job when it’s done.','The ring of the day’s first job','Press the ring','The job leaves the list and the day’s count falls'],
 ['undo','Ticked the wrong one? Hit Undo.','Undo, in the short message','Press Undo','A wrong press costs nothing'],
 ['farm','Press Plan. That’s your whole farm.','The word Plan; on the phone, the bar’s second key','Press Plan','The bar is how you get about',{phone:'Press Map. That’s your whole farm.'}],
 ['bed','Press a bed and see what’s growing in it.','One planted bed, in a garden already open','Press the bed','Its crop, dates, pounds and dollars stand on one card'],
 ['weeks','Press Harvest to see what’s coming, week by week.','The word Harvest','Press Harvest','The season adds up to weeks and dollars',{phone:'Press Harvest for what to pick this week.'}],
 ['gap','No radishes all summer. Press the gap, I’ve got ideas.','The longest empty stretch of a crop you grow','Press the empty weeks','The planner has already found what fits, and where',{only:'laptop'}],
 ['pick','Type in what you picked, then save it.','The first crop’s box','Types pounds, presses Save','The week’s bar fills',{only:'phone'}],
 ['ask','Got a question? Just ask me. Try this one.','A question about your own crop, ready in Scout’s box','Press it, or says it','Answers come from your own plan',{needs:'scout'}]],
 things:['Do today’s work','Take it back','Find a bed','See what you’ll pick','Ask Scout'],thing:{tick:0,undo:1,farm:2,bed:2,weeks:3,gap:3,pick:3,ask:4}},
{id:'today',page:'Today',name:'Today',asks:'What do I do now?',stops:[
 ['day','Planning ahead? Press any day.','The next day with jobs, in the calendar bar','Press the day','The week is one press away'],
 ['putoff','Too wet out there? Press the job, put it off.','The first job’s row, then “A week”','Opens it and picks a day','You see the first pick move, and what still fits, before you agree'],
 ['through','Hands dirty? Press Start. I’ll ask, you answer.','Start, on Scout’s line','Press Start, answers one job','A yes ticks the job',{needs:'scout'}],
 ['picked','Weighed it up? Put the pounds in here.','Record harvest','Types a number, presses Save','The week’s bar fills',{only:'laptop'}],
 ['print','Want it on paper? Print it here.','Print','Press Print','The sheet is shown before any paper is used']]},
{id:'farm',page:'Plan',name:'Plan: the farm',asks:'What grows where?',stops:[
 ['oneday','Press this, pick a day, see what’s in the ground.','Whole season','Picks This day','Beds show what stands in them that day'],
 ['open','Looking for room? Press Open. White beds are empty.','Open ground','Press it','Every free bed, with its feet and how long'],
 ['plant','Pick a crop, then press the bed it goes in.','A crop you grow, then a bed it fits','Press both','Sowing, planting and first pick are worked out'],
 ['move','Wrong spot? Press Move, then the bed you want.','Move, on the bed’s card','Press both','You see the trade before you agree'],
 ['draw','Building a new bed? Draw it in Edit layout.','Edit layout','Press it','Beds can be moved and sized',{only:'laptop'}]]},
{id:'season',page:'Plan',name:'Plan: the season',asks:'And when?',stops:[
 ['bars','Pale, it’s growing. Dark, you’re picking.','One bar in a bed you know','Reads it','Every bar on every page reads the same way',{look:1}],
 ['dates','Press a planting and you’ve got its dates.','The next planting','Press it','Sow, plant, first and last pick'],
 ['openings','Extra starts to plant? Press Openings to find them room.','Openings','Press it','What could still go in, and where']]},
{id:'forecast',page:'Harvest',name:'Harvest: the forecast',asks:'What will I pick and sell?',stops:[
 ['crop','Press a crop to see which beds it’s in.','The crop that earns most','Press the row','Each week’s amount has a bed behind it'],
 ['box','Want more? Add a bed and watch the rest change.','The plus beside Beds, in Successions','Press plus','Pounds, weeks and sowing days follow'],
 ['add','Happy with it? Press Add. Nothing’s planted till you do.','Add sowings','Press it','They stand on the map, the season and the nursery at once'],
 ['against','Press Picked to see how we’re doing against the plan.','Picked','Press it','What you record comes back as a better forecast']]},
{id:'orders',page:'Harvest',name:'Harvest: orders',asks:'What did the kitchens ask for?',needs:'orders',stops:[
 ['order','Press an order. It says what’s still to pick.','The next order','Press it','Asked, on hand and still to pick, side by side'],
 ['approve','Good with it? Approve it. Short? Type what you’ve got.','Approve','Press it','You can type less first'],
 ['sheet','Going out to pick? Take the harvest sheet.','Harvest sheet','Press it','One list to pick from, not one a kitchen'],
 ['pack','Weigh it, tick it, next one.','The first line of a picked order','Types a weight, ticks','The invoice follows what was packed'],
 ['kitchens','New restaurant? Set them up under Kitchens.','Kitchens','Press it','Where a chef’s page is made and shared']]},
{id:'nursery',page:'Nursery',name:'Nursery',asks:'What’s on the benches?',needs:'nursery',stops:[
 ['tray','Press a tray to see what goes where.','The first tray job','Press the row','The tray is drawn, cell by cell'],
 ['row','Ran out halfway? Press the last row you filled.','A row partway down the drawn tray','Press the row','Half a tray is recorded as half, with its seed'],
 ['benches','Check Benches before you sow. You’ll see if there’s room.','Benches','Press it','Trouble shows weeks ahead'],
 ['live','Press Live trays for who gets what, and when.','Live trays','Press it','Each kitchen’s weekly trays are kept here',{needs:'livetrays'}],
 ['supplies','Low on mix or trays? Supplies tells you what to buy.','Supplies','Press it','Trays and mix are counted from the plan']]},
{id:'houses',page:'Houses & fields',name:'Houses & fields: the houses',asks:'Are they well?',needs:'climate',stops:[
 ['house','Press a house to see how it’s doing.','The house that needs you, or the first','Press it','Air, doors, water and crop stand on one page'],
 ['degree','Too cold in there? Bump it up, then press Send.','The plus beside the day’s set point','Press plus','The old degree and the new stand side by side'],
 ['autopilot','That star’s an idea from Autopilot. Take it or leave it.','Accept and Leave it, side by side','Press either one','Autopilot never acts without your yes'],
 ['door','Opened the doors? Mark it here.','Open, beside a door','Press Open','The planner explains the air by what you did']]},
{id:'water',page:'Houses & fields',name:'Houses & fields: water and feed',asks:'Are they drinking?',needs:'water',stops:[
 ['dry','Bar’s under the line? That bed’s dry.','The water chart of the driest zone','Reads it','You see which day falls short',{look:1}],
 ['week','Look it over, then approve. Nothing’s sent till you do.','Approve','Press it','One yes a week, for every zone'],
 ['tank','Filled a tank? Press it so I know.','The tank that runs out first','Press it','The next fill lands on Today'],
 ['equipment','Something not working? Check Equipment. The trouble’s on top.','Equipment','Press it','Clocks, tanks and meters in one list']]},
{id:'health',page:'Houses & fields',name:'Houses & fields: the walk and pests',asks:'What did I see?',needs:'health',stops:[
 ['walk','Walk the houses with your phone. I’ll ask, you look.','Walk; on a laptop, Start the walk','Press it, answers one question','A walk takes no typing'],
 ['find','See something odd? Press the picture that matches.','The pictures under “Anything new?”','Press one','Look-alikes are told apart'],
 ['worst','The worst one’s on top. Press it for what to do.','The first line of crop health','Press it','Why it is high, and the one thing to do'],
 ['log','Sprayed, or let bugs go? Write it down here.','Log a spray or release','Press it','The days to stay out and to picking are kept']]},
{id:'figures',page:'Crops',name:'Crops: the figures',asks:'What do I know about it?',stops:[
 ['days','Crop always runs late? Change its days here.','Days by stage, on one crop','Changes a number','Every planting of it moves, after one Save'],
 ['pale','Pale number? That’s my guess. Press it if it’s right.','The first field Scout has filled','Press it','It isn’t used until you take it',{needs:'scout'}],
 ['price','Is that what you charge? Then confirm it.','Confirm price','Press it','The forecast stands on prices you have seen']]},
{id:'seed',page:'Crops',name:'Crops: seed',asks:'Do I have enough?',needs:'seed',stops:[
 ['short','Orange means you’re short. Press it to see how much.','The first variety that is short','Press it','The packets to buy, and the day you need them'],
 ['count','Grab a packet, press Count seed, tell me what’s left.','Count seed','Press it, says or presses one packet','A shelf is counted in minutes',{quiet:'Grab a packet, press Count seed, press how full it is.'}],
 ['order','Need more? Add it to the order.','Add to the order','Press it','One list a supplier']]},
{id:'scout',page:'Scout',name:'Scout',asks:'Can’t you just do it?',needs:'scout',stops:[
 ['talk','Press this and talk. I’ll answer when you stop.','The microphone','Says anything','No second press',{quiet:'No mic here, so type it. I’ll answer.'}],
 ['change','Try this one. I’ll show you before anything moves.','“Move the carrots a week later”, ready in the box','Press it','Before and after, then your press'],
 ['no','Don’t like my idea? Press Leave it.','Leave it, beside Accept','Press it','No is as easy as yes'],
 ['quiet','Had enough of me? Press Quiet.','Quiet, beside Scout’s head','Press it','One press and Scout is silent till you press again']]},
{id:'yours',page:'Your farm',name:'Your farm',asks:'Where is everything else?',stops:[
 ['find','Can’t find something? Type it here.','Find; on the phone, the top of More','Types one word','The shortest way to anything'],
 ['loose','That number’s what’s waiting on you. Press it.','Loose ends','Press it','One list, and it can reach zero'],
 ['earlier','Messed something up? Go back to any day.','Earlier versions, under the farm’s name','Press a day','You can go back a day, with Undo'],
 ['parts','Not using something? Switch it off. Nothing’s lost.','What your farm does','Switches one off','Its page, rows and marks leave, and come back']]}];
// Demonstrations: whole jobs, done by Scout on the practice copy. A step: [page, control, 'press' or 'look', words, what must be true after it]
const DEMOS=[
{id:'beans',name:'Plan beans every week',ask:'Show me how to plan beans',steps:[
 ['Today','nav.harvest','press','Let’s keep beans coming, July to October. Start at Harvest.','Harvest is open'],
 ['Harvest','forecast.row','look','July’s covered. Then there’s nothing for four weeks.','the row has a gap'],
 ['Harvest','forecast.gap','press','So I press the gap.','the gap’s card is open'],
 ['Harvest','gap.plan','press','Two beds would fill it. Let’s plan them.','Successions is open with those weeks'],
 ['Successions','succession.beds','look','Both beds are empty then. Sow June eighth, then June twenty-ninth.','two beds are offered'],
 ['Successions','succession.week','look','That gets us twelve and a half pounds a week.','an amount stands there'],
 ['Successions','succession.add','press','Looks good, so I press Add.','two more sowings in the copy'],
 ['Successions','succession.back','press','Back to Harvest to check it.','Harvest is open'],
 ['Harvest','forecast.row','look','There you go. Beans every week, July to October.','the row has no gap'],
 ['Harvest','undo','look','Changed your mind? Undo takes both sowings out.','Undo is ready']]},
{id:'trays',name:'Sow the day’s trays',ask:'Show me how to do the trays',needs:'nursery',steps:[
 ['Today','nav.nursery','press','Six trays to sow. They’re in the Nursery.','Nursery is open'],
 ['Nursery','tray.first','press','Take the first tray.','the tray is drawn'],
 ['Nursery','tray.rows','look','It shows every row, and what goes in it.','rows are named'],
 ['Nursery','tray.done','press','All sown? Press Sown, and that’s one down.','the job is done, its seed drawn'],
 ['Nursery','tray.next','press','Now say the next one runs out of seed.','the next tray is drawn'],
 ['Nursery','tray.row4','press','I press the last row I filled.','half the tray is recorded'],
 ['Nursery','tray.left','look','The other half stays on your list.','an open job is left'],
 ['Nursery','undo','look','Wrong row? Undo, and press again.','Undo is ready']]},
{id:'move',name:'Move a crop to another bed',ask:'Show me how to move a crop',steps:[
 ['Today','nav.plan','press','These tomatoes are in the wrong bed. Open Plan.','Plan is open'],
 ['Plan','bed','press','Here they are. Press the bed.','the card is open'],
 ['Plan','card.move','press','Press Move.','beds that fit are lit'],
 ['Plan','bed.other','press','Now the bed you want. It’s taken, so they’ll trade.','both crops are shown in place'],
 ['Plan','move.dates','look','Check the dates. Nothing’s late.','both dates stand there'],
 ['Plan','move.yes','press','That works. Trade them.','the two have traded'],
 ['Plan','undo','look','Don’t like it? Undo puts them both back.','Undo is ready']]},
{id:'wet',name:'Put off a wet day’s work',ask:'Show me how to put work off',steps:[
 ['Today','today.field','look','It’s pouring, and there’s six field jobs today.','field jobs stand there'],
 ['Today','field.all','press','Take them all at once.','six are picked'],
 ['Today','delay','press','Press Put it off.','the days are open'],
 ['Today','delay.day','press','Thursday looks dry. Press Thursday.','the new first picks are shown'],
 ['Today','delay.effect','look','That costs you three days on the first pick.','days late stand there'],
 ['Today','delay.yes','press','We can live with that. Move them.','Thursday has six more jobs'],
 ['Today','undo','look','Rain didn’t come? Undo brings them back.','Undo is ready']]},
{id:'count',name:'Count a packet of seed',ask:'Show me how to count seed',needs:'seed',steps:[
 ['Today','nav.crops','press','Packets are under Crops.','Crops is open'],
 ['Crops','seed.view','press','Press Seed.','Seed is open'],
 ['Crops','seed.count','press','Grab the packets and press Count seed.','the count is open'],
 ['Crops','count.pick','press','First packet’s Sunpeach. Press it.','the packet is drawn'],
 ['Crops','count.level','press','It’s about half full, so press half.','an amount stands there'],
 ['Crops','count.answer','look','That’s enough for spring. Next packet.','short or enough is said'],
 ['Crops','undo','look','Pressed the wrong level? Just press it again.','the level can be pressed']]},
{id:'order',name:'Take an order to a packed crate',ask:'Show me how to do an order',needs:'orders',steps:[
 ['Today','nav.harvest','press','A kitchen’s ordered. Orders are under Harvest.','Harvest is open'],
 ['Harvest','orders.view','press','Press Orders.','Orders is open'],
 ['Harvest','order.open','press','Open the one marked Review.','the order is open'],
 ['Harvest','order.line','press','We’re short on basil, so I type what we’ve got.','the line says less'],
 ['Harvest','order.approve','press','The rest is fine. Approve it.','it waits to be picked'],
 ['Harvest','order.sheet','press','Print the sheet and go pick.','the sheet is shown'],
 ['Harvest','order.weight','press','Back at the table, weigh it and tick it.','the line is packed'],
 ['Harvest','order.ready','press','All ticked? Press Ready, and the crate can go.','the order is ready'],
 ['Harvest','undo','look','Left something out? Undo opens it up again.','Undo is ready']]},
{id:'hot',name:'Cool a house that’s too hot',ask:'Show me what to do when a house is hot',needs:'climate',steps:[
 ['Today','nav.houses','press','House B’s getting hot. Go take a look.','the houses are open'],
 ['Houses & fields','house.open','press','Press House B.','the house is open'],
 ['Houses & fields','house.why','look','It’ll hit ninety-four with the doors shut.','the day’s high stands there'],
 ['Houses & fields','house.doors','press','So open both doors first. Then mark them open.','both doors read open'],
 ['Houses & fields','house.vent','press','Still warm? Bring the vents down two degrees.','old and new stand together'],
 ['Houses & fields','house.send','press','Press Send. This is practice, so nothing goes out.','nothing was sent'],
 ['Houses & fields','house.undo','look','To go back, set the old number and send it.','the old degree is named']]},
{id:'garden',name:'Make a new garden',ask:'Show me how to make a garden',only:'laptop',steps:[
 ['Today','nav.plan','press','New ground? Open Plan.','Plan is open'],
 ['Plan','layout.edit','press','Press Edit layout.','the layout is open'],
 ['Plan','layout.new','press','Press New garden and give it a name.','a garden stands on the map'],
 ['Plan','layout.beds','press','Six beds, fifty feet long, thirty inches wide.','six beds are drawn'],
 ['Plan','layout.place','press','Press where it goes. Turn it if you need to.','it lies there'],
 ['Plan','layout.save','press','Looks right. Save the layout.','the garden is in the copy'],
 ['Plan','undo','look','Not what you wanted? Undo takes it off.','Undo is ready']]}];
// What the tour leaves out, because the page says it by itself or it is met on the way
const CUT=[['Zoom, Fit farm, Labels, the photo','Pressing them shows what they do'],['Days, Weeks, Months; the filters; sorting','Words that explain themselves'],['The three count blocks, Coming weeks, Tonight','They are read, not learned'],['Projected revenue','It has its name beside it'],['Saving','It saves by itself; there is nothing to do'],['A house’s history, the hours ahead','A chart opens where it is pressed'],['Undo, again','Shown once, in the first chapter'],['Set-up of clocks, tanks, benches, kitchens','Scout helps when they are set up, not on a tour'],['Keyboard shortcuts','They stand beside each word in Find']];
// The switches a farm has. Four exist today (js/features.js); the rest are drawn in tonight's settings
const PARTS={climate:'Greenhouses',water:'Irrigation and feed',nursery:'Nursery',livetrays:'Live trays',orders:'Restaurants',health:'Pests and diseases',seed:'Seed',scout:'Scout'};
const wordsOf=s=>s.replace(/[“”]/g,'').split(/\s+/).filter(Boolean).length;
// about how long: 2.6 words a second as Mary speaks, and 5 seconds to look and press (3 to look)
const secs=c=>Math.round(c.stops.filter(s=>(s[5]||{}).only!="phone").reduce((n,s)=>n+wordsOf(s[1])/2.6+(s[5]&&s[5].look?3:5),0));
const routeFor=(off=[],dev='laptop')=>ROUTE.filter(c=>!off.includes(c.needs)).map(c=>({...c,stops:c.stops.filter(s=>{const o=s[5]||{};return!off.includes(o.needs)&&(!o.only||o.only==dev)})})).filter(c=>c.stops.length);
if(typeof module!='undefined')module.exports={ROUTE,DEMOS,CUT,PARTS,wordsOf,secs,routeFor};

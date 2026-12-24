// The route: every chapter, every stop, with the exact words. The boards, the page to press and the check read this one file.
// A stop: [id, words (said and written, under 12), what it points at, what you do, what it proves, options]
// options: phone (the words on a phone, where its page differs), needs (a feature that must be on), only ('laptop' or 'phone'), quiet (the words where there is no microphone), look (nothing to press: Next goes on)
const ROUTE=[
{id:'first',page:'Start',name:'The first five things',asks:'What will I use every day?',stops:[
 ['tick','Today’s work is here. Press a ring when it’s done.','The ring of the day’s first job','Press the ring','The job leaves the list and the day’s count falls'],
 ['undo','It’s off the list. Press Undo and it comes back.','Undo, in the short message','Press Undo','A wrong press costs nothing'],
 ['farm','Press Plan. Every bed you have is on it.','The word Plan; on the phone, the bar’s second key','Press Plan','The bar is how you get about',{phone:'Press Map. Every bed you have is on it.'}],
 ['bed','Now press a bed to see what’s in it.','One planted bed, in a garden already open','Press the bed','Its crop, dates, pounds and dollars stand on one card'],
 ['weeks','Press Harvest. It’s every crop you’ll pick, week by week.','The word Harvest','Press Harvest','The season adds up to weeks and dollars',{phone:'Press Harvest. It’s what to pick this week.'}],
 ['gap','Nothing to pick here for 16 weeks. Press the gap.','The longest empty stretch of a crop you grow','Press the empty weeks','The planner has already found what fits, and where',{only:'laptop'}],
 ['pick','Type what you picked, then press Save.','The first crop’s box','Types pounds, presses Save','The week’s bar fills',{only:'phone'}],
 ['ask','Ask me anything. Try this one.','A question about your own crop, ready in Scout’s box','Press it, or says it','Answers come from your own plan',{needs:'scout'}]],
 things:['Do today’s work','Take it back','Find a bed','See what you’ll pick','Ask Scout'],thing:{tick:0,undo:1,farm:2,bed:2,weeks:3,gap:3,pick:3,ask:4}},
{id:'today',page:'Today',name:'Today',asks:'What do I do now?',stops:[
 ['day','Press any day to see its work.','The next day with jobs, in the calendar bar','Press the day','The week is one press away'],
 ['putoff','Can’t get to it? Press the job and put it off.','The first job’s row, then “A week”','Opens it and picks a day','You see the first pick move, and what still fits, before you agree'],
 ['through','Hands full? Press Start and I’ll ask you each job.','Start, on Scout’s line','Press Start, answers one job','A yes ticks the job',{needs:'scout'}],
 ['picked','Picked something? Type the pounds here.','Record harvest','Types a number, presses Save','The week’s bar fills',{only:'laptop'}],
 ['print','This key prints the page you’re on.','Print','Press Print','The sheet is shown before any paper is used']]},
{id:'farm',page:'Plan',name:'Plan: the farm',asks:'What grows where?',stops:[
 ['oneday','Press this to see the farm on one day.','Whole season','Picks This day','Beds show what stands in them that day'],
 ['open','Press Open. The white beds are free.','Open ground','Press it','Every free bed, with its feet and how long'],
 ['plant','Press a crop, then a white bed.','A crop you grow, then a bed it fits','Press both','Sowing, planting and first pick are worked out'],
 ['move','Press Move, then another bed. The two trade places.','Move, on the bed’s card','Press both','You see the trade before you agree'],
 ['draw','Beds are drawn here. Press Edit layout.','Edit layout','Press it','Beds can be moved and sized',{only:'laptop'}]]},
{id:'season',page:'Plan',name:'Plan: the season',asks:'And when?',stops:[
 ['bars','Pale means growing. Full color means picking.','One bar in a bed you know','Reads it','Every bar on every page reads the same way',{look:1}],
 ['dates','Press a planting. Its dates open under it.','The next planting','Press it','Sow, plant, first and last pick'],
 ['openings','Press Openings for every bed with time to spare.','Openings','Press it','What could still go in, and where']]},
{id:'forecast',page:'Harvest',name:'Harvest: the forecast',asks:'What will I pick and sell?',stops:[
 ['crop','Press a crop to see which beds it comes from.','The crop that earns most','Press the row','Each week’s amount has a bed behind it'],
 ['box','Change one box. The planner works out the rest.','The plus beside Beds, in Successions','Press plus','Pounds, weeks and sowing days follow'],
 ['add','Press Add and the sowings go into your plan.','Add sowings','Press it','They stand on the map, the season and the nursery at once'],
 ['against','Press Picked to compare the plan with what you picked.','Picked','Press it','What you record comes back as a better forecast']]},
{id:'orders',page:'Harvest',name:'Harvest: orders',asks:'What did the kitchens ask for?',needs:'orders',stops:[
 ['order','Press an order. Each line says what’s left to pick.','The next order','Press it','Asked, on hand and still to pick, side by side'],
 ['approve','It stands as the kitchen asked. Press Approve to take it.','Approve','Press it','You can type less first'],
 ['sheet','Press Harvest sheet. It adds up all the orders.','Harvest sheet','Press it','One list to pick from, not one a kitchen'],
 ['pack','Weigh it, tick it, and the order is ready.','The first line of a picked order','Types a weight, ticks','The invoice follows what was packed'],
 ['kitchens','Each kitchen has a page of its own. Press Kitchens.','Kitchens','Press it','Where a chef’s page is made and shared']]},
{id:'nursery',page:'Nursery',name:'Nursery',asks:'What’s on the benches?',needs:'nursery',stops:[
 ['tray','Jobs stand by the tray you fill. Press one.','The first tray job','Press the row','The tray is drawn, cell by cell'],
 ['row','Press the last row you sowed.','A row partway down the drawn tray','Press the row','Half a tray is recorded as half, with its seed'],
 ['benches','Press Benches to see which weeks are full.','Benches','Press it','Trouble shows weeks ahead'],
 ['live','Press Live trays for what’s ready, and for whom.','Live trays','Press it','Each kitchen’s weekly trays are kept here',{needs:'livetrays'}],
 ['supplies','Press Supplies. It says what to buy, and when.','Supplies','Press it','Trays and mix are counted from the plan']]},
{id:'houses',page:'Growing',name:'Growing: the houses',asks:'Are they well?',needs:'climate',stops:[
 ['house','Press a house to open it.','The house that needs you, or the first','Press it','Air, doors, water and crop stand on one page'],
 ['degree','Press plus. Nothing changes until you press Send.','The plus beside the day’s set point','Press plus','The old degree and the new stand side by side'],
 ['autopilot','The star is Autopilot’s idea. Accept it, or leave it.','Accept and Leave it, side by side','Press either one','Autopilot never acts without your yes'],
 ['door','Opened a door by hand? Mark it here.','Open, beside a door','Press Open','The planner explains the air by what you did']]},
{id:'water',page:'Growing',name:'Growing: water and feed',asks:'Are they drinking?',needs:'water',stops:[
 ['dry','A bar under the line is a dry day.','The water chart of the driest zone','Reads it','You see which day falls short',{look:1}],
 ['week','Read the week, then press Approve. Nothing runs before that.','Approve','Press it','One yes a week, for every zone'],
 ['tank','Filled a tank? Press it. Its days start again.','The tank that runs out first','Press it','The next fill lands on Today'],
 ['equipment','Press Equipment. What’s broken comes first.','Equipment','Press it','Clocks, tanks and meters in one list']]},
{id:'health',page:'Growing',name:'Growing: the walk and pests',asks:'What did I see?',needs:'health',stops:[
 ['walk','Press Walk. It asks one thing at a time.','Walk; on a laptop, Start the walk','Press it, answers one question','A walk takes no typing'],
 ['find','Found something? Press the picture that looks like it.','The pictures under “Anything new?”','Press one','Two that look alike are told apart'],
 ['worst','Worst comes first. Press one to see what helps.','The first line of crop health','Press it','Why it is high, and the one thing to do'],
 ['log','Sprayed, or let insects go? Log it here.','Log a spray or release','Press it','The days to stay out and to picking are kept']]},
{id:'figures',page:'Crops',name:'Crops: the figures',asks:'What do I know about it?',stops:[
 ['days','Press a crop, then change one of its days.','Days by stage, on one crop','Changes a number','Every planting of it moves, after one Save'],
 ['pale','A pale green number is my suggestion. Press to keep it.','The first field Scout has filled','Press it','It isn’t used until you take it',{needs:'scout'}],
 ['price','Is this price right? Press Confirm price.','Confirm price','Press it','The forecast stands on prices you have seen']]},
{id:'seed',page:'Crops',name:'Crops: seed',asks:'Do I have enough?',needs:'seed',stops:[
 ['short','Orange means short. Press one to see what to buy.','The first variety that is short','Press it','The packets to buy, and the day you need them'],
 ['count','Press Count seed, then say what’s in your hand.','Count seed','Press it, says or presses one packet','A shelf is counted in minutes',{quiet:'Press Count seed, then press how full it is.'}],
 ['order','Press Add to the order. Orders keeps the list.','Add to the order','Press it','One list a supplier']]},
{id:'scout',page:'Scout',name:'Scout',asks:'Can’t you just do it?',needs:'scout',stops:[
 ['talk','Press this and talk. I answer when you stop.','The microphone','Says anything','No second press',{quiet:'Press here and type. I answer from your plan.'}],
 ['change','Tell me a change. You’ll see it before it happens.','“Move the carrots a week later”, ready in the box','Press it','Before and after, then your press'],
 ['no','Don’t like it? Press Leave it. I’ll drop it.','Leave it, beside Accept','Press it','No is as easy as yes']]},
{id:'yours',page:'Your farm',name:'Your farm',asks:'Where is everything else?',stops:[
 ['find','Press Find. Type a crop, a bed or a page.','Find; on the phone, the top of More','Types one word','The shortest way to anything'],
 ['loose','This number is what needs you. Press it.','Loose ends','Press it','One list, and it can reach zero'],
 ['earlier','Every day is kept. Press one to see it.','Earlier versions, under the farm’s name','Press a day','You can go back a day, with Undo'],
 ['parts','Don’t use something? Switch it off here. Nothing is lost.','What your farm does','Switches one off','Its page, rows and marks leave, and come back']]}];
// What the tour leaves out, because the page says it by itself or it is met on the way
const CUT=[['Zoom, Fit farm, Labels, the photo','Pressing them shows what they do'],['Days, Weeks, Months; the filters; sorting','Words that explain themselves'],['The three count blocks, Coming weeks, Tonight','They are read, not learned'],['Projected revenue','It has its name beside it'],['Saving','It saves by itself; there is nothing to do'],['A house’s history, the hours ahead','A chart opens where it is pressed'],['Undo, again','Shown once, in the first chapter'],['Set-up of clocks, tanks, benches, kitchens','Scout helps when they are set up, not on a tour'],['Keyboard shortcuts','They stand beside each word in Find']];
// The switches a farm has. Four exist today (js/features.js); the rest are drawn in tonight's settings
const PARTS={climate:'Greenhouses',water:'Irrigation and feed',nursery:'Nursery',livetrays:'Live trays',orders:'Restaurants',health:'Pests and diseases',seed:'Seed',scout:'Scout'};
const wordsOf=s=>s.replace(/[“”]/g,'').split(/\s+/).filter(Boolean).length;
// about how long: 2.6 words a second as Mary speaks, and 5 seconds to look and press (3 to look)
const secs=c=>Math.round(c.stops.filter(s=>(s[5]||{}).only!="phone").reduce((n,s)=>n+wordsOf(s[1])/2.6+(s[5]&&s[5].look?3:5),0));
const routeFor=(off=[],dev='laptop')=>ROUTE.filter(c=>!off.includes(c.needs)).map(c=>({...c,stops:c.stops.filter(s=>{const o=s[5]||{};return!off.includes(o.needs)&&(!o.only||o.only==dev)})})).filter(c=>c.stops.length);
if(typeof module!='undefined')module.exports={ROUTE,CUT,PARTS,wordsOf,secs,routeFor};

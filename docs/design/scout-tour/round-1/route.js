// The route: every chapter, every stop, with the exact words. The boards, the page to press and the check read this one file.
// A stop: [id, words (said and written, under 12), what it points at, what he does, what it proves, options]
// options: needs (a feature that must be on), only ('laptop' or 'phone'), quiet (the words where there is no microphone), look (nothing to press: Next goes on)
const ROUTE=[
{id:'first',page:'Start',name:'The first five things',asks:'What will I use every day?',stops:[
 ['tick','Today’s work is here. Press a ring when it’s done.','The ring of the day’s first job','Presses the ring','The job leaves the list and the day’s count falls'],
 ['undo','It’s off the list. Press Undo and it comes back.','Undo, in the short message','Presses Undo','A wrong press costs nothing'],
 ['farm','Press Plan. Every bed you have is on it.','The word Plan; on the phone, the bar’s second key','Presses Plan','The bar is how he gets about'],
 ['bed','Now press a bed to see what’s in it.','One planted bed, in a garden already open','Presses the bed','Its crop, dates, pounds and dollars stand on one card'],
 ['weeks','Press Harvest. It’s every crop you’ll pick, week by week.','The word Harvest','Presses Harvest','The season adds up to weeks and dollars'],
 ['gap','No beans in these weeks. Press the gap to fill it.','The longest empty stretch of a crop he grows','Presses the empty weeks','The planner has already found the beds that fit'],
 ['ask','Ask me anything. Try this one.','A question about his own crop, ready in Scout’s box','Presses it, or says it','Answers come from his own plan',{needs:'scout'}]],
 things:['Do today’s work','Take it back','Find a bed','See what you’ll pick','Ask Scout'],thing:[0,1,2,2,3,3,4]},
{id:'today',page:'Today',name:'Today',asks:'What do I do now?',stops:[
 ['day','Press any day to see its work.','The next day with jobs, in the calendar bar','Presses the day','The week is one press away'],
 ['putoff','Can’t get to it? Press the job and put it off.','The first job’s row, then “A week”','Opens it and picks a day','He sees the first pick move, and what still fits, before he agrees'],
 ['through','Hands full? Press Start and I’ll ask you each job.','Start, on Scout’s line','Presses Start, answers one job','A yes ticks the job',{needs:'scout'}],
 ['picked','Picked something? Type the pounds here.','Record harvest; on the phone, a crop’s box on Harvest','Types a number, presses Save','The week’s bar fills'],
 ['print','This key prints the page you’re on.','Print','Presses Print','The sheet is shown before any paper is used']]},
{id:'farm',page:'Plan',name:'Plan: the farm',asks:'What grows where?',stops:[
 ['oneday','Press this to see the farm on one day.','Whole season','Picks This day','Beds show what stands in them that day'],
 ['open','Press Open. The white beds are free.','Open ground','Presses it','Every free bed, with its feet and how long'],
 ['plant','Press a crop, then a white bed.','A crop he grows, then a bed it fits','Presses both','Sowing, planting and first pick are worked out'],
 ['move','Press Move, then another bed. The two trade places.','Move, on the bed’s card','Presses both','He sees the trade before he agrees'],
 ['draw','Beds are drawn here. Press Edit layout.','Edit layout','Presses it','Beds can be moved and sized',{only:'laptop'}]]},
{id:'season',page:'Plan',name:'Plan: the season',asks:'And when?',stops:[
 ['bars','Pale means growing. Full color means picking.','One bar in a bed he knows','Reads it','Every bar on every page reads the same way',{look:1}],
 ['dates','Press a planting. Its dates open under it.','The next planting','Presses it','Sow, plant, first and last pick'],
 ['openings','Press Openings for every bed with time to spare.','Openings','Presses it','What could still go in, and where']]},
{id:'forecast',page:'Harvest',name:'Harvest: the forecast',asks:'What will I pick and sell?',stops:[
 ['crop','Press a crop to see which beds it comes from.','The crop that earns most','Presses the row','Each week’s amount has a bed behind it'],
 ['box','Change one box. The planner works out the rest.','The plus beside Beds, in Successions','Presses plus','Pounds, weeks and sowing days follow'],
 ['add','Press Add and the sowings go into your plan.','Add sowings','Presses it','They stand on the map, the season and the nursery at once'],
 ['against','Press Picked to compare the plan with what you picked.','Picked','Presses it','What he records comes back as a better forecast']]},
{id:'orders',page:'Harvest',name:'Harvest: orders',asks:'What did the kitchens ask for?',needs:'orders',stops:[
 ['order','Press an order. Each line says what’s left to pick.','The next order','Presses it','Asked, on hand and still to pick, side by side'],
 ['approve','It stands as the kitchen asked. Press Approve to take it.','Approve','Presses it','He can type less first'],
 ['sheet','Press Harvest sheet. It adds up all the orders.','Harvest sheet','Presses it','One list to pick from, not one a kitchen'],
 ['pack','Weigh it, tick it, and the order is ready.','The first line of a picked order','Types a weight, ticks','The invoice follows what was packed'],
 ['kitchens','Each kitchen has a page of its own. Press Kitchens.','Kitchens','Presses it','Where a chef’s page is made and shared']]},
{id:'nursery',page:'Nursery',name:'Nursery',asks:'What’s on the benches?',needs:'nursery',stops:[
 ['tray','Jobs stand by the tray you fill. Press one.','The first tray job','Presses the row','The tray is drawn, cell by cell'],
 ['row','Press the last row you sowed.','A row partway down the drawn tray','Presses the row','Half a tray is recorded as half, with its seed'],
 ['benches','Press Benches to see which weeks are full.','Benches','Presses it','Trouble shows weeks ahead'],
 ['live','Press Live trays for what’s ready, and for whom.','Live trays','Presses it','Each kitchen’s weekly trays are kept here',{needs:'livetrays'}],
 ['supplies','Press Supplies. It says what to buy, and when.','Supplies','Presses it','Trays and mix are counted from the plan']]},
{id:'houses',page:'Growing',name:'Growing: the houses',asks:'Are they well?',needs:'climate',stops:[
 ['house','Press a house to open it.','The house that needs him, or the first','Presses it','Air, doors, water and crop stand on one page'],
 ['degree','Press plus. Nothing changes until you press Send.','The plus beside the day’s set point','Presses plus','The old degree and the new stand side by side'],
 ['autopilot','The star is Autopilot’s idea. Accept it, or leave it.','Accept and Leave it, side by side','Presses either one','Autopilot never acts without his yes'],
 ['door','Opened a door by hand? Mark it here.','Open, beside a door','Presses Open','The planner explains the air by what he did']]},
{id:'water',page:'Growing',name:'Growing: water and feed',asks:'Are they drinking?',needs:'water',stops:[
 ['dry','A bar under the line is a dry day.','The water chart of the driest zone','Reads it','He sees which day falls short',{look:1}],
 ['week','Read the week, then press Approve. Nothing runs before that.','Approve','Presses it','One yes a week, for every zone'],
 ['tank','Filled a tank? Press it. Its days start again.','The tank that runs out first','Presses it','The next fill lands on Today'],
 ['equipment','Press Equipment. What’s broken comes first.','Equipment','Presses it','Clocks, tanks and meters in one list']]},
{id:'health',page:'Growing',name:'Growing: the walk and pests',asks:'What did I see?',needs:'health',stops:[
 ['walk','Press Walk. It asks one thing at a time.','Walk; on a laptop, Start the walk','Presses it, answers one question','A walk takes no typing'],
 ['find','Found something? Press the picture that looks like it.','The pictures under “Anything new?”','Presses one','Two that look alike are told apart'],
 ['worst','Worst comes first. Press one to see what helps.','The first line of crop health','Presses it','Why it is high, and the one thing to do'],
 ['log','Sprayed, or let insects go? Log it here.','Log a spray or release','Presses it','The days to stay out and to picking are kept']]},
{id:'figures',page:'Crops',name:'Crops: the figures',asks:'What do I know about it?',stops:[
 ['days','Press a crop, then change one of its days.','Days by stage, on one crop','Changes a number','Every planting of it moves, after one Save'],
 ['pale','A pale green number is my suggestion. Press to keep it.','The first field Scout has filled','Presses it','It isn’t used until he takes it',{needs:'scout'}],
 ['price','Is this price right? Press Confirm price.','Confirm price','Presses it','The forecast stands on prices he has seen']]},
{id:'seed',page:'Crops',name:'Crops: seed',asks:'Do I have enough?',needs:'seed',stops:[
 ['short','Orange means short. Press one to see what to buy.','The first variety that is short','Presses it','The packets to buy, and the day he needs them'],
 ['count','Press Count seed, then say what’s in your hand.','Count seed','Presses it, says or presses one packet','A shelf is counted in minutes',{quiet:'Press Count seed, then press how full it is.'}],
 ['order','Press Add to the order. Orders keeps the list.','Add to the order','Presses it','One list a supplier']]},
{id:'scout',page:'Scout',name:'Scout',asks:'Can’t you just do it?',needs:'scout',stops:[
 ['talk','Press this and talk. I answer when you stop.','The microphone','Says anything','No second press',{quiet:'Press here and type. I answer from your plan.'}],
 ['change','Tell me a change. You’ll see it before it happens.','“Move the carrots a week later”, ready in the box','Presses it','Before and after, then his press'],
 ['no','Don’t like it? Press Leave it. I’ll drop it.','Leave it, beside Accept','Presses it','No is as easy as yes']]},
{id:'yours',page:'Your farm',name:'Your farm',asks:'Where is everything else?',stops:[
 ['find','Press Find. Type a crop, a bed or a page.','Find; on the phone, the top of More','Types one word','The shortest way to anything'],
 ['loose','This number is what needs you. Press it.','Loose ends','Presses it','One list, and it can reach zero'],
 ['earlier','Every day is kept. Press one to see it.','Earlier versions, under the farm’s name','Presses a day','He can go back a day, with Undo'],
 ['parts','Don’t use something? Switch it off here. Nothing is lost.','What your farm does','Switches one off','Its page, rows and marks leave, and come back']]}];
// What the tour leaves out, because the page says it by itself or it is met on the way
const CUT=[['Zoom, Fit farm, Labels, the photo','Pressing them shows what they do'],['Days, Weeks, Months; the filters; sorting','Words that explain themselves'],['The three count blocks, Coming weeks, Tonight','They are read, not learned'],['Projected revenue','It has its name beside it'],['Saving','It saves by itself; there is nothing to do'],['A house’s history, the hours ahead','A chart opens where it is pressed'],['Undo, again','Shown once, in the first chapter'],['Set-up of clocks, tanks, benches, kitchens','Scout helps when they are set up, not on a tour'],['Keyboard shortcuts','They stand beside each word in Find']];
// The switches a farm has. Four exist today (js/features.js); the rest are drawn in tonight's settings
const PARTS={climate:'Greenhouses',water:'Irrigation and feed',nursery:'Nursery',livetrays:'Live trays',orders:'Restaurants',health:'Pests and diseases',seed:'Seed',scout:'Scout'};
const wordsOf=s=>s.replace(/[“”]/g,'').split(/\s+/).filter(Boolean).length;
// about how long: 2.6 words a second as Mary speaks, and 5 seconds to look and press (3 to look)
const secs=c=>Math.round(c.stops.reduce((n,s)=>n+wordsOf(s[1])/2.6+(s[5]&&s[5].look?3:5),0));
const routeFor=(off=[],dev='laptop')=>ROUTE.filter(c=>!off.includes(c.needs)).map(c=>({...c,stops:c.stops.filter(s=>{const o=s[5]||{};return!off.includes(o.needs)&&(!o.only||o.only==dev)})})).filter(c=>c.stops.length);
if(typeof module!='undefined')module.exports={ROUTE,CUT,PARTS,wordsOf,secs,routeFor};

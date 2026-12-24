// The one source of every line, round 3. A line: [id, who, words, the word the light arrives on, answer to "What's that?", options]
// who: 'you' you press, 'she' Scout presses while you watch, 'see' nothing to press
// options: phone and nomic (other words there), after (said once the page has answered), wait 1 (its page is not kept yet), figures 1 (a name or number from the farm: spoken live, never recorded), needs (a feature that must be on)
const WEEK=[
{id:'start',day:'',name:'Before you start',lines:[
 ['go','see','Let’s run through a week. It’s a copy, so press anything.',''],
 ['quiet','see','If I’m talking too much, press Quiet.','Quiet','I stay quiet till you press it again. Alarms still sound.']]},
{id:'work',day:'Monday',name:'The day’s jobs',lines:[
 ['tick','you','Tick a job when it’s done.','Tick','It comes off the list on your phone and your laptop.'],
 ['undo','you','Wrong one? Undo puts it back.','Undo','It takes back the last thing you did, on any page.'],
 ['putoff','you','Can’t get to one today? Press it, then Tomorrow.','Press','The job moves. If your first pick slips, it says so.'],
 ['ahead','you','Press Thursday to see what you’ll need.','Thursday','The little pictures are the kinds of work that day.']]},
{id:'houses',day:'Monday',name:'The houses',needs:'climate',lines:[
 ['open','you','Now the houses. Press Houses and fields.','Houses','','phone:Now press Houses.'],
 ['doors','you','Open both doors by nine, then press Both are open.','Both','House B hits ninety-four with them shut.',{figures:1}],
 ['water','you','Autopilot wants more water Saturday. Approve it, or leave it.','Approve','No rain came. Nothing’s sent till you approve it.',{figures:1,needs:'water'}]]},
{id:'walk',day:'Monday',name:'The walk',needs:'health',lines:[
 ['go','you','Mondays, walk the houses with your phone. Press Walk.','Walk','I ask one thing at a time. Talk or press.'],
 ['leaf','you','When a leaf looks wrong, press the picture that matches.','picture','Some leaf spots look alike. I’ll help you check.'],
 ['jobs','see','What needs fixing shows up on Today.','Today','']]},
{id:'trays',day:'Tuesday',name:'Sow the day’s trays',job:1,needs:'nursery',why:'Mark it while you’re at the bench, before you forget.',lines:[
 ['go','she','Three trays of cucumbers to sow. I’ll start in Nursery.','Nursery','',{figures:1}],
 ['open','she','I press cucumbers and keep the tray open while I sow.','cucumbers','',{figures:1}],
 ['row','she','Say I run out halfway. I press the last row I sowed.','row',''],
 ['sown','she','Now it says ninety seeds, so I press Sown.','Sown','',{figures:1}],
 ['rest','see','The rest stays on Today till it’s sown.','rest',''],
 ['seed','you','You’re out of five kinds of seed. Press Order these.','Order','It goes on one order sheet for each supplier.',{figures:1,needs:'seed'}]]},
{id:'chef',day:'Wednesday',name:'Answer a chef',job:1,needs:'orders',why:'So the chef knows before the truck shows up short.',lines:[
 ['go','she','An order’s in. I press Harvest, then Orders.','Orders',''],
 ['open','she','This one says Review, so I open it.','Review',''],
 ['short','see','They want six pounds of cucumbers. I’ve only got five.','cucumbers','',{figures:1}],
 ['yes','she','I type five and press Approve. The chef hears back.','Approve','',{figures:1}],
 ['sheet','she','I pick from the harvest sheet. It adds up every kitchen.','sheet',''],
 ['weigh','she','Back inside, I weigh each one, type it and tick it.','type',''],
 ['bill','see','The invoice goes by what I packed, not what they asked.','packed',''],
 ['send','she','I press Send invoice, then Start delivery.','Send','']]},
{id:'move',day:'Thursday',name:'Move a crop',job:1,why:'It keeps its dates. Only the bed changes.',lines:[
 ['plan','you','Press Plan. Every bed’s on here.','Plan','',{wait:1,phone:'Press Map. Every bed’s on here.'}],
 ['bed','you','Pick a bed and press it for its dates.','bed','Change a date here and Today changes too.',{wait:1}],
 ['move','she','These carrots are planned for the wrong bed. I press Move.','carrots','',{wait:1,figures:1}],
 ['trade','she','I want this bed. It’s taken, so the two trade.','this','',{wait:1}],
 ['yes','she','Neither one runs late, so I press Move it.','Move','',{wait:1}]]},
{id:'pick',day:'Friday',name:'Write down the pick',lines:[
 ['go','you','After you pick, press Record harvest.','Record','Next year’s forecast is built on what you write down.',{phone:'After you pick, press Harvest.'}],
 ['type','you','Type what you weighed, then Save.','Type','',{after:'That’s eighty-four of the hundred and ten you planned.',figures:1}],
 ['behind','you','On Harvest, press Picked to see what’s behind.','Picked','Behind means under what the plan expected by now.'],
 ['loose','you','Before you quit Friday, check Loose ends. Those need an answer.','Loose','Things like a bed that’s booked twice.']]},
{id:'beans',day:'Weekend',name:'Plan beans every week',job:1,why:'A sowing of beans picks for about three weeks, then quits.',lines:[
 ['go','she','I want beans every week, so I start at Harvest.','Harvest',''],
 ['none','see','There are no beans for four weeks in August.','beans','',{figures:1}],
 ['gap','she','I press the gap.','gap',''],
 ['plan','she','Two open beds would fill it. I’ll plan them in Successions.','beds','',{figures:1}],
 ['sow','see','One gets sown June eighth, the other June twenty-ninth.','One','',{wait:1,figures:1}],
 ['add','she','That’s about thirteen pounds a week. I press Add.','thirteen','',{wait:1,figures:1}],
 ['full','see','Back on Harvest, the gap’s gone.','gap’s',''],
 ['due','see','Both sowings come up on Today when they’re due.','Today','']]},
{id:'end',day:'',name:'On your own',lines:[
 ['ask','you','Stuck on something? Press here and ask me.','here','The answers come out of your own plan.',{after:'You’ll start picking tomatoes the week of June seventh.',figures:1,needs:'scout'}],
 ['done','see','That’s your week. The rest can wait till you need it.','']]}];
// Said once, the first time you meet the key. The same line answers "What's that?" there.
const KEYS=[
['Today',[['start','Press Start and I’ll read the jobs out. You answer.'],['late','All to tomorrow moves every late job at once.'],['chain','The next sowings move too. Move them all, or keep today.'],['paper','Print this for the crew. There’s one line for each bed.',{wait:1}],['column','Everything in this column needs something from you.',{wait:1}],['arrange','Press Arrange to choose what shows here.',{wait:1}]]],
['Nursery and seed',[['benches','Look at Benches before you sow more. It shows what’s free.'],['live','Live trays is who gets what each week.'],['supplies','Supplies tells you how many trays and bags to buy.'],['short','Orange is seed you’re short on. Press it for how much.'],['count','Press Count seed and tell me how full each packet is.',{nomic:'Press Count seed, then press how full each packet is.'}]]],
['Plan',[['open','Open ground is every bed you could plant today.',{wait:1}],['plant','Press a crop, then the bed it’s going in.',{wait:1}],['date','Set the date to see what’s in the ground then.',{wait:1}],['room','Press an open bed to sow another round there.',{wait:1}],['bars','Pale means it’s growing. Full color means you’re picking.']]],
['Houses and fields',[['house','Press a house for its air, water and crop.'],['star','That star is Autopilot’s idea. Press Accept or Leave it.'],['dry','Below the line, that ground’s short of water.'],['tank','Press Filled, and I’ll tell you when it’s due again.'],['gear','Equipment shows what’s offline or running out.'],['worst','The worst is on top. Press it for what to do.'],['spray','Log every spray. It tells you when you can pick again.']]],
['Harvest',[['crop','Press a crop to see which beds it comes from.'],['share','When there’s not enough, split it here before you approve.'],['kitchen','New chef? Press New kitchen and send them their page.']]],
['Crops and your farm',[['days','If a crop always runs late, change its days here.'],['pale','Pale numbers are my guess. Keep them or cross them out.'],['price','If that’s what you charge, press Confirm price.'],['find','Type a crop or a bed in Find to go there.'],['versions','Earlier versions takes the plan back to any day you worked.'],['parts','Switch off what you don’t use. Nothing gets deleted.'],['save','Settings don’t count till you press the green key.'],['change','Tell me what to change. I’ll show you before it’s done.']]]];
// Two more whole jobs, when you ask or when the day calls for them
const MORE=[
{id:'hot',name:'A house runs hot',lines:[['a','you','House B will hit ninety-four with the doors shut.',{figures:1}],['b','you','Open both doors, then mark them Open.'],['c','you','Still too warm? Take the vents down two degrees.'],['d','you','Nothing changes in there till you press Send.'],['e','see','Changed your mind? Press Put back.']]},
{id:'garden',name:'Make a garden',lines:[['a','you','Press Make a garden and tell me the beds.'],['b','you','Say how many, how long, how wide, and the path.'],['c','you','Put it where it goes and turn it to line up.'],['d','you','Check the path with a tape, then press Keep.']]}];
// When you do something else. Empty words: she says nothing.
const BACK=[
['You do something else',[['wander','You press another page','Go ahead. I’ll wait.'],['return','You come back','We were here.'],['ahead','You do it before she says it','','The light moves on.']]],
['You press the wrong thing',[['wrong','Once','Not that one. The one that’s lit.'],['twice','Twice','I’ll do this one. Watch the light.'],['changed','It changed something','That changed the plan. Press Undo.']]],
['“What’s that?”',[['what','On anything in the tour','','She gives that thing’s answer.'],['dunno','She has no answer','I don’t have that one. Try the question mark.'],['again','“Say that again”','','The same line again, nothing added.']]],
['You say nothing',[['ten','Ten seconds','','The light pulses once.'],['thirty','Thirty seconds','Take your time.'],['minute','Two minutes','I’ll stop here. Press Go on when you’re back.']]],
['You silence her',[['quiet','You press Quiet','','She stops mid-word. The light and the written line go on.'],['loud','You press it again','I’m back on.'],['stop','“Stop”','Okay. Your place is saved.']]],
['You talk to her',[['next','“Next”','','She goes on.'],['back','“Back”','Back one.'],['skip','“Skip”','Skipping it.'],['doit','“You do it”','Okay, watch.'],['mine','“Let me”','Your turn. I’ll stay quiet.'],['huh','She missed it','Say that again?'],['huh2','She missed it twice','I’m not hearing you right. Use the keys.'],['nomic','No microphone','I can’t hear you on this one. Use the keys.']]]];
// options written as 'phone:...' become {phone}
for(const p of WEEK)for(const l of p.lines)if(typeof l[5]=='string')l[5]={phone:l[5].slice(6)};
const words=s=>s.replace(/[“”]/g,'').split(/\s+/).filter(Boolean).length,stopsIn=s=>(s.match(/[.?!]/g)||[]).length;
// 150 words a minute, a third of a second at each full stop; then 4 s for your press, 2.5 for hers, 2.5 to look
const PACE=150,say=s=>words(s)/PACE*60+stopsIn(s)*.33,HAND={you:4,she:2.5,see:2.5};
const secs=p=>p.lines.reduce((n,l)=>n+say(l[2])+((l[5]||{}).after?say(l[5].after):0)+HAND[l[1]],0);
if(typeof module!='undefined')module.exports={WEEK,KEYS,MORE,BACK,words,say,secs,PACE,HAND};

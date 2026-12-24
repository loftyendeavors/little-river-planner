import json
X=json.load(open('boxes.json'))
A=['Tonight you said','']
KCN='kcn'
def S(b,*items): # (index | [indexes] | (x,y,w,h), caption)
    return [(b,i,c) for i,c in items]
P=[]
def page(sec,id,t,line,shots=(),**k): P.append(dict(sec=sec,id=id,t=t,line=line,shots=list(shots),**k))
GK='Your own drawing of July 8 stays the test.'
# ---------- 1 the new look
s='look'
page(s,'look-mix','The new look, "the mix"','The farm fills the page. What you press opens in a drawer with the crop, one large figure and two keys. Your season runs along the top.',
 S('mix',((66,284,1880,948),'Today, on the laptop'),((1998,278,452,956),'Today, on the phone'),((66,1314,1176,580),'Press a job'),((1268,1314,1176,580),'See the list'),((66,2078,1882,942),'The Map, a bed opened'),((1998,2072,452,956),'A garden on the phone'),((66,3104,1176,582),'Press October in the season'),((1268,3104,1176,582),'Harvest: the season opens'))
 +S('three',((66,360,1892,948),'A. The farm'),((66,2304,1892,948),'B. The almanac'),((66,4258,1892,948),'C. The instrument'),(0,'A, all of it'),(1,'B, all of it'),(2,'C, all of it')),
 said=('Find inspiration again designs getting stale','Dec 23, 11:44 pm'),since='Three fresh directions came first (A, B, C), then this mix of A and B. Nothing of it is kept.',
 fault='The heavy letters are Bricolage, which you once rated 3.',made='What is late, picked, dry or ordered, and the temperatures.',press=('planner','The whole planner in this look'),
 asks=[('dir','Which direction?',['The mix','A','B','C','None'],0),('type','The heavy letters?',['Keep them','Plainer letters'],1)])
R='A Keep means this replaces the page you approved.'
page(s,'look-nursery','Nursery, in the new look','Every tray stands under the day it leaves the bench. The tray to fill lies beside it.',S('f1',(0,'On the laptop'),(1,'April 20, pressed'),(2,'On the phone')),
 said=('nursery approved','Dec 23, 9:52 pm, of the plainer page'),since=R,made='Some tray sizes, that Monday\'s live trays are sown, the hardening-off days, and the 135 missing lettuce seeds (a July figure).')
page(s,'look-houses','Houses & fields, in the new look','The farm cut through: heat above the ground, water below it. You press the door, the tank or the zone itself.',S('f2',(0,'On the laptop'),(1,'"Water all 7", opened'),(2,'On the phone')),
 note='You approved the plainer page on Dec 23, 10:01 pm.',since=R,fault='Pests have no place on this page yet.',made='The glass house\'s 75°, soil water, minutes, tank levels, the clock being off, and what Autopilot asks. The other temperatures are July 8, 2026.')
page(s,'look-crops','Crops, in the new look','Each crop is as thick as the money it brings that week. A white tag is a price that waits for your yes.',S('f3',(0,'On the laptop'),(1,'Tomatoes, pressed'),(2,'On the phone')),
 note='You kept the crop list with its drawer on Dec 23, 8:01 pm.',since=R+' The list stays, one press away.',fault='Lettuce is a little too thin: it was read before the towers went to 44 ports. Thin crops show no name until you point at them.',made='Nothing. It is all from your plan.')
page(s,'look-harvest','Harvest, in the new look','Your walk pulled into one line. The stop you are at is the large one.',S('f4',(0,'On the laptop'),(1,'Forecast, an empty stretch pressed'),(2,'On the phone')),
 said=('Still need serious improvements on map, leaning lowering and harvest','Dec 24, 6:58 am'),since='This uses the same walk as the harvest page you want improved, with new letters and figures.',made='Every order, what was picked, and Guest Kitchen.')
page(s,'look-timeline','Timeline, in the new look','Each bed runs to the right through the year. Pale while it grows, full color while you pick.',S('f5',(0,'On the laptop'),(1,'Pull a crop down and it repeats'),(2,'On the phone')),
 note='You approved the Timeline\'s bars on Dec 23, 10:01 pm.',since='One garden at a time, in place of the whole farm. The bars you approved are still there.',made='The two repeat sowings of beans. They are worked out, not planned.')
page(s,'look-orders','Orders, in the new look','An order is one paper slip on a rail. What nobody asked for stands on the shelf below.',S('f6',(0,'On the laptop'),(1,'Cucumbers on the shelf, pressed'),(3,'Invoices'),(2,'Phone, packing'),(4,'Phone, the cooler')),
 note='You approved the plainer orders page on Dec 23, 10:01 pm.',since=R,made='Every order, amount, invoice, date and address, and how many days make a crop old.')
page(s,'succ','Successions, begun again: three ways','No page to study. You do it on the Map or the Timeline and see it at once. Which one?',
 S('succ',(0,'1. Like making a garden'),(3,'2. Pull it on the Timeline'),(6,'3. Bed by bed on the Map'),(1,'1: press + and the next bed fills'),(2,'1: pull a sowing to another bed'),(4,'2: press the beans, a grip appears'),(5,'2: pull it down, or press for one more'),(7,'3: before, one bed'),(8,'3: press again to take it back, and the hole shows')),
 said=('Hard no on the succession page, back to drawing board','Dec 23, 11:37 pm, of round 11'),since='Started over. Three rough ways, on your Front Fields.',
 made='Three of the four bean sowings. Your three Pool Garden beds of beans are not counted.',adv='3, with the number keys of 1 in its bar. It is how you say you work: from the open beds.',
 ai=2,opts=[('1','1. Like making a garden'),('2','2. Pull it on the Timeline'),('3','3. Bed by bed on the Map'),('none','None of them')])
# ---------- 2 may have missed
s='missed'
page(s,'scout-setup','Scout sets up a farm','Eight presses and one address, from the first screen to the first job.',
 S('set2',(0,'Start'),(1,'Place'),(2,'Name'),(3,'Frosts'),(4,'Ground'),(5,'Garden'),(6,'Crops'),(7,'A first plan'),(8,'First job'),(9,'Next'),(10,'Any time: your own sketch'),(11,'Without Scout'),(12,'Your own crops'),(13,'Stopped, waiting on Today'),(14,'Not today'))
 +S('set1',(5,'On the laptop: the garden'),(6,'Crops'),(7,'A first plan'),(8,'First job')),
 note='You kept the first drawing of this on Dec 23, 10:59 pm.',since='Every screen is drawn now, the grass is gone, and Quiet stands on each screen.',made='Hollow Oak Farm, its address, frosts and ground. The crop days and seed counts are the planner\'s own.',press=('scout-setup','The whole walk'),
 asks=[('six','Six crops ticked for a new grower, to take or clear?',['Yes','No'],0),('seed','Ordering seed as the first job, when it is too early to sow?',['Yes','No'],0)])
page(s,'fc-picked','Forecast: what you picked','Crops that are off come first, each with one thing to do.',S('c1',(0,'On the laptop'),(2,'Press any figure: how it was made'),(1,'On the phone'),(3,'A crop, pressed'),(4,'A figure, pressed')),
 since='Forecast itself is kept. This page is new.',made='The picked amounts. Nothing is recorded for 2027 yet.')
page(s,'fc-asked','Forecast: what kitchens asked for','Short weeks come first. What is still open goes on a list you send.',S('c2',(0,'On the laptop'),(2,'A list to send'),(1,'On the phone'),(3,'A short crop, pressed'),(4,'The list, on the phone'),(5,'On a farm without restaurants')),
 since='New. Text and Email open your own app with the words filled in. You send it.',made='The kitchens and what they ask.')
page(s,'fc-figures','Crops: every figure, with its source','One crop\'s figures, or one figure for every crop. Nothing changes until you press Save.',S('c3',(0,'One crop'),(2,'Many crops at once'),(1,'On the phone'),(3,'Prices, one after another')),
 since='New.',fault='The phone\'s price screen has a number pad of our own. You called such keys useless, so it goes: the phone\'s own keyboard opens instead.',made='The two changes in each picture, what is ticked, and Scout\'s date.')
page(s,'h-autopilot','Houses: Autopilot','What it asks, what it may do alone, and what it did.',S('h1',(0,'On the laptop, once it can send'),(1,'On the phone'),(2,'What it may do'),(3,'Handing over a house'),(4,'What it did'),(5,'Climate switched off'),(6,'Today, it only suggests')),
 since='New. Until the planner can send heat to a house, it shows Suggest and Hold only.',fault='The phone\'s first screen has eight keys. You have said many keys at once is confusing.',made='The suggestions and the log.')
page(s,'h-air','Houses: what comes on when','One scale for vents, heat and alarms, with the day it makes.',S('h2',(0,'On the laptop'),(1,'On the phone'),(2,'Vents, pressed'),(3,'Weather'),(4,'Damp air'),(5,'Closed up for wind'),(6,'The glass house')),
 since='New. The air is House A\'s own, July 6 to 8, 2026.',made='The settings. The line after 8 am is what came that day; the planner would have to forecast it.')
page(s,'h-feed','Houses: feed and tanks','What to mix today, then what runs out next.',S('h3',(0,'On the laptop'),(1,'On the phone'),(2,'Weigh it: the recipe'),(3,'Then the weights'),(4,'Filled'),(5,'Not sure it was filled'),(6,'House A, pressed')),
 since='New. Your nine Dosatrons and their products; the weights follow from them.',made='How full each tank is, the dates and the sap tests.')
page(s,'h-clocks','Houses: the clocks','The one that is off comes first. The week is one picture.',S('h4',(0,'On the laptop'),(1,'On the phone'),(2,'205, opened'),(3,'175, opened'),(4,'A zone, pressed'),(5,'When 205 is back'),(6,'Suspend')),
 since='New. Your four clocks and their zones.',made='The minutes, the times and clock 205 being off.')
page(s,'k-offline','No signal, and a save that failed','You go on working. One quiet strip says so, in the same place on every page.',
 S('k1',(0,'On the laptop'),(1,'It drops'),(2,'Then one strip'),(3,'Pressed'),(4,'The Map works'),(5,'Old readings go gray'),(6,'Back'),(7,'A save that failed'),(8,'On the phone'),(9,'Two people, one bed'),(10,'On the phone'),([11,12,13],'One short message, white'),([14,15,16],'The same, dark: turned down')),
 since='New. It also settles the short message for every page: white with Undo, not dark.',made='Maria, what waits, the times and the temperatures.')
page(s,'k-empty','The first day, and nothing to show','Every empty page says one thing and has one green key.',
 S('k2',(0,'Today, the first morning'),(1,'On the phone'),(2,'Plan'),(3,'Nursery'),(4,'Houses & fields'),(5,'Harvest'),(6,'Crops'),(7,'A search that finds nothing'),(8,'Phone: Map'),(9,'Houses'),(10,'Harvest'),(11,'Crops'),(12,'A word typed wrong'),(13,'A day with no jobs'),(14,'On the phone')),
 said=('See how beds look on first day card? Make them look like that in map','Dec 23, 11:51 pm'),since='You liked the beds here. You have not answered the pages themselves.',made='Hollow Oak Farm. April 14 is your plan.')
page(s,'k-signin','Signing in, help, printing, copies','What is wrong, and the one thing to press.',
 S('k3',(0,'Wrong code'),(1,'Too old'),(2,'Not invited'),(3,'No signal yet'),(4,'Not your page'),(7,'What\'s new'),(8,'After an update'),(9,'"?" on the Map'),(10,'On the phone'),(11,'Print'),(12,'On the phone'),(13,'Photos'),(14,'Take a copy'),(17,'Bringing a copy back'),(18,'Scout talks'),(19,'Quiet'),([20,21,22],'Three rules for every page')),
 since='New. The rules: only the yes key is full green, one word (Quiet) silences Scout, one round × closes.',made='Sam, the code, the photo count and December 21\'s counts.')
page(s,'k-screens','One page on three screens','A list never grows wider. New room shows the next thing you would have opened.',
 S('k4',(1,'Today, your laptop'),(2,'Today, your wide desktop'),(0,'Today, a small laptop'),(4,'The Map, your laptop'),(5,'The Map, your wide desktop'),(3,'The Map, a small laptop'),(7,'Crops, your laptop'),(8,'Crops, your wide desktop'),(6,'Crops, a small laptop')),
 since='New. Judge what stands beside what. The Map\'s look is being drawn again.',made='The temperatures.')
page(s,'o-inventory','Orders: what is in the cooler','Whose it is, what is free, and what to move today.',S('o2',(0,'On the laptop'),(1,'On the phone'),(2,'Cucumbers, pressed'),(3,'Offer it'),(4,'Add to an order'),(5,'Write off'),(6,'After')),
 since='New. It needs a number of days for each crop. That is one of the questions further on.',made='The amounts, days, orders and Guest Kitchen.')
page(s,'o-changes','When an order changes','A kitchen calls or texts. You change it, and you tell them.',S('o3',(0,'On the laptop'),(1,'On the phone'),(2,'They cancel'),(3,'You are short'),(4,'You ask first'),(5,'They answer'),(6,'Already packed')),
 since='New. A Keep also means an approved order can be changed, swapped or shared out. Today it can only be undone.',made='Every order, change and message.')
page(s,'o-invoices','Invoices','Packing makes the invoice. You look at it and send it.',S('o4',(0,'On the laptop'),(1,'On the phone'),(2,'One invoice'),(3,'Sent'),(4,'QuickBooks is silent'),(5,'First time for a kitchen'),(6,'Paid, if you say yes')),
 since='New. Invoices gets its own place in Harvest\'s row. "Paid" is one of the questions further on.',made='The orders, invoice numbers, amounts and addresses.')
page(s,'delivery','You set the delivery days, times and cut-off','A chef sees only what is open.',S('dw',(1,'For you, on Orders'),(2,'For the chef: one key at the top'),(3,'For the chef: which day and time'),(0,'The chef\'s page now')),
 said=('available delivery times should prob be provided as options and set by farmer','Dec 23, 11:23 pm'),since='Drawn after that. Nothing on the chef\'s own page changes before Saturday\'s meeting.',made='The days, times and hours marked. They are not your schedule.')
page(s,'tour','Scout shows you around: what she says','Your week in 5 minutes 26 seconds, 130 lines. The last round took 14 minutes.',
 S('tour',((72,1880,2196,1090),'A whole job: answer a chef'),((72,500,2196,1340),'Ten lines, before and after'),(0,'The week, with its times')),
 said=('good start, needs iterative improvement','Dec 23, 10:59 pm, of the last round\'s lines'),since='Shorter, in the order of your week, and no praise after each press.',fault='In the chef\'s job she says five pounds and the picture shows 5.75.',made='The kitchens, the order and the house readings.',press=('tour','Every line. What you write there is saved too'))
page(s,'print','The field sheet','Less on a page, and rows you can read.',
 S('p1',((868,176,826,1116),'Now, page 1'),((36,176,826,1116),'The round before'),((36,1420,826,1116),'June 15, your plan'),((868,1420,826,1116),'May 11, your fullest planting day'),((1702,1420,826,1116),'On a color printer'),((36,2664,826,1116),'A bed with several varieties'),((868,2664,826,1116),'House A, bed 3'),((1702,2664,826,1116),'Rows left blank where they don\'t fit'))
 +S('p2',((36,176,826,1116),'A light day'),((1702,1420,826,1116),'Most beds: 19 on one page'),((36,2664,826,1116),'Seven towers')),
 said=('Row spacing more prominent for field print outs','Dec 23, 11:38 pm'),since='Rows have their own column, larger than the variety. Beds with the same job share a line. Page 1 has only the gardens with work.',made='May 19 is the made-up farm. The other days are your plan of December 21.')
page(s,'features','Leaving a whole feature out','Switch something off and it goes from the Map, the lists and the paper, and leaves no hole.',S('fw',('w','Towers, crates and raspberries on'))+S('fo',('w','The same, switched off'))+S('ff',('w','The whole farm without them')),
 said=('easy to scale down and strip entire features off seamlessly and easily','Dec 23, 9:14 pm'),since='First time you see it drawn. Judge what goes, not the Map\'s look.',made='Which crate holds which flower.')
page(s,'stem','Stem size, one wheel','Hold your stem beside the phone. Slide until they match.',S('w1',((78,268,584,1252),'Slide, or press a stem'),((698,268,584,1252),'It settles on a size'),((1319,268,584,1252),'The middle of three plants'),((1940,268,584,1252),'Once, to set the true size')),
 said=('looks like unfinish work, simplify','Dec 23, 10:31 pm, of the drawing before'),since='One wheel, one number, one key. You can still type a caliper reading.',made='The readings. It has not been held against a real stem yet.',press=('walk','The walk on a phone (a large page, give it a moment)'),
 asks=[('ten','Will you measure ten stems, by phone and by calipers, before it is built?',['Yes','No'],0)])
page(s,'crates','Crates: several varieties in one','To scale. Press a flower and its places light up.',S('t3',(0,'On the laptop'),(1,'Planting them, on the phone'),(2,'24, four inches apart'),(3,'15, five inches apart'),(4,'12, six inches apart'),(5,'Two varieties, in halves'),(6,'Pots stay simple'))+S('t4',(4,'On paper')),
 said=('also diagrams of crate for planting jobs with multiple varieties in a single crate','Dec 23, 10:51 pm'),since='You answered the towers this morning, not the crates.',made='Sharing a crate, the mixes, and 24 plants to a crate. Your plan counts whole crates.')
# ---------- 3 questions
s='ask'
def q(id,t,line,opts,shots=(),**k): page(s,'q-'+id,t,line,shots,opts=[(chr(97+i),o) for i,o in enumerate(opts)],q=1,**k)
q('tomato','Tomatoes at 20 inches between rows, on the beds where 48 does not fit?','Two rows 48 inches apart are planned on 42 inch beds: Front Field South 2, 3, 5, 7, 8, 11 and 12, and Glass GH Garden South 1.',['Yes, 20 inches','No, leave them'],S('p1',((1702,2664,826,1116),'The sheet leaves a blank until you say')),
 adv='Front Field South 1 and 4 already stand at 20.',more='Three more don\'t fit. Write the rows you really use: bok choy, 5 rows at 12 in on 42 in (Front Field North 6). Turnips, 5 at 12 in on 48 in (Cuke Tunnel 2). Kale, 3 at 18 in on 36 in (Berry Patch 2 and 3).')
q('tomorrow','May "Tomorrow" move the next crop a day too, after you say yes?','Today the planner refuses the day when the next crop is close behind. On the example farm that stops "tomorrow" for 202 of 564 jobs, 93 of them tower sowings.',['Yes, move it too','No, refuse the day'],S('po',(8,'It asks first'),(4,'On the laptop')),adv='It asks every time, and Undo takes it back.')
q('heat','Should your phone tell you each time Autopilot changes heat by itself?','This is for later, once a house can be handed over to it.',['Yes, each time','Only when something is wrong','No'],S('h1',(3,'Handing over a house')),adv='You see what it does while you learn to trust it.')
q('oldsetting','A house setting pressed without signal: ask you again when it is over an hour old?','Water is already decided: it goes when the clock is back. A vent or heat setting from the morning can be wrong by evening.',['Yes, ask again','No, send it anyway'],S('k1',(6,'Signal is back')),adv='Within the hour it goes by itself.')
q('paid','May the planner read "Paid" from QuickBooks?','Read only. It would show who has paid and who hasn\'t. It changes nothing in QuickBooks.',['Yes, read only','No'],S('o4',(6,'What it would look like')),adv='You see what is owed without opening QuickBooks.')
q('days','How many days does each crop keep in the cooler?','"Getting old" on the Inventory page needs a number for each crop. There are none today.',['Fill in figures for me to correct','I will write them myself','Leave "getting old" out'],S('o2',(0,'Inventory')),adv='Each one marked as a suggestion, with its source, until you keep it. If you know some now, write them below.')
q('off','When does a crop count as off its forecast?','Off crops go to the top of the Picked page.',['15% or more','10% or more','20% or more'],S('c1',(0,'Drawn at 12%')),adv='Tighter than that and small pickings set it off.')
q('save','In Crop data, do changes wait for Save?','Today each figure saves as you type it, and the forecast moves with it.',['Yes, wait for Save','No, save as I type'],S('c3',(0,'One Save key names what changes')),adv='It fits your word on settings: a key that commits.')
q('split','Several varieties over several towers: how should it split them?','The same count either way.',['Whole towers first','The same mix in every tower'],S('t2',(0,'Whole towers first'),((1268,1888,960,512),'The same mix in all seven')),adv='Easier to plant, pick and clear.')
q('crate','How many plants go in one of your flower crates?','The drawing shows 24, four inches apart. That is an example. Your plan says 4 on the crate type.',['24, four inches apart','15, five inches apart','12, six inches apart','It depends on the flower'],S('t3',(2,'24'),(3,'15'),(4,'12')),adv='',more='No advice here: only you know. Write it for each flower if it differs.')
q('cropsopen','What should the Crops page open on?','',['Money: what each crop earns','What is ready this week'],S('f3',(0,'Money')),adv='Harvest already shows what is ready.')
q('garden','May the Timeline show one garden at a time?','The next garden is one press away. Today it shows them all in one long page.',['Yes, one at a time','No, all of them'],S('f5',(0,'One garden')),adv='The bars get tall enough to read.')
q('word','The fourth word in the bar: "Houses & fields"?','It holds houses, water, feed and fields. This is my pick, not yours.',['Houses & fields','Growing','Fields & houses'],S('h1',((84,244,1880,66),'The bar')),adv='The phone keeps "Houses", because the space is short.',said=('doesnt have to be a single word','Dec 23, 10:03 pm. "Care" is out, "Growing" is the fallback'))
# ---------- 4 answered this morning
s='answered'
SA='Dec 24, 6:58 am'
page(s,'map','The Map','Next to be drawn, one picture at a time. What should be different?',S('m4',('w','What you liked, and what you turned down'))+S('m2',(0,'Last night: the whole farm'),(1,'A garden open'),(2,'A bed'),(3,'Moving a crop'))+S('m3',(0,'Phone: the whole farm'),(1,'Another garden'),(2,'A bed'),(3,'Open ground'),(4,'Moving Mocha'),(5,'The season'))+S('m1',('w','Six grounds')),
 said=('Still need serious improvements on map, leaning lowering and harvest',SA),since='My reading of why it keeps missing: you liked one to four large gardens with almost no words. I kept drawing fifteen small ones with names everywhere. Tell me if that is wrong.',made='Which crate holds which flower.',stands=1)
page(s,'lower','Lean and lower','Asked on the walk and entered when it is done. No reminder.',S('w2',((78,268,1204,1094),'Heads at the wire'),((1319,268,1204,1094),'Let down, moved along'),((78,1496,584,1254),'One question'),((698,1496,584,1254),'Yes, and the row comes down'),((1319,1496,584,1254),'How far'),((1940,1496,584,1254),'Only if not every row'),(2,'Later, it knows your rhythm')),
 said=('Still need serious improvements on map, leaning lowering and harvest',SA),since='It will be drawn again. Two facts help.',made='The dates and readings. The row is not to scale.',stands=1,press=('walk','The walk on a phone (a large page, give it a moment)'),
 asks=[('cukes','Your cucumbers:',['Leaned','Coiled at the bag','Neither'],None)],ph='What is wrong with it? Which way does each row lean, and how high is the wire?')
page(s,'harvest','Harvest','Your walk as one line. The stop in hand is the largest.',S('o1l',(0,'On the laptop'),(2,'Before you start'),(1,'The one before it'))+S('o1',(1,'On the phone'),(2,'By the tower'),(3,'By the crate'),(4,'Less than asked'),(5,'What is left'),(6,'No restaurants')),
 said=('Still need serious improvements on map, leaning lowering and harvest',SA),since='The phone you called fine on Dec 23, 11:40 pm. The laptop will be drawn again.',made='The orders, what was picked, and Guest Kitchen.',stands=1)
page(s,'towers','Towers','Drawn from your own photos, 44 ports.',S('t1',(0,'Which ports to plant'),(1,'On the phone'),(2,'Your own ports'),(3,'The tower\'s card'),(4,'All 32 towers'))+S('t2',(0,'Sharing them among varieties'),(1,'"Save a sheet", pressed'),(2,'One tower on the phone'),(3,'When it matters'))+S('t4',(0,'On Today'),(1,'It fills as you plant'),(2,'Done'),(3,'On paper')),
 said=('Tower is much improved but needs a polish run',SA),since='It gets a polish, not a new drawing.',fault='"Save a sheet" needs both crops sown the same day. Your plan sows them two days apart.',made='The four varieties sharing towers and what is planted already.',stands=1)
page(s,'widgets','Today, and its widgets','One big thing for now. The rest waits where it is done on the farm.',S('wd',(0,'On the laptop'),(1,'Six big pictures, each its own shape'),(2,'Doors open: the order is next'),(3,'The list, in its drawer'),(4,'On the phone'),(5,'Further down'),(6,'January 11: nothing to do yet')),
 said=('Widgets not back to the drawing board but serious improvement',SA),since='The idea stays. It will be drawn again.',made='House temperatures, weather, soil, orders, and what is picked or late.',stands=1,press=('today','Today, to press'))
# ---------- 5 kept
s='kept'
page(s,'putoff','Putting off a job, in two presses','Press the job, press Tomorrow.',S('po',(1,'Now, on the laptop'),(0,'Before'),(2,'The job, pressed'),(5,'Pick a day'),(6,'Phone: the job, pressed'),(7,'Done'),(8,'The next crop is in the way'),(9,'Pick a day'),(10,'Two late jobs at once'),(11,'By voice')),
 note='You kept it on Dec 23, 10:59 pm.',since='Its dark message would become the white one, if you keep "No signal".',made='What is late or done.')
page(s,'ground','Where the ground comes from','An address, your own picture, a sketch, or none.',S('s1',(2,'Choosing the ground'),([3,4,5],'Three ways to put a garden on it'),([6,7],'One length you know sets the size'),([8,9],'A picture at an angle, or no tape'),(10,'Phone: standing on it'),(11,'Another picture'),(12,'A sketch'),(13,'Is it right?'),(14,'Satellite pictures: what we may use')),
 said=('need improvement but great','Dec 23, 10:59 pm'),since='The grass goes. You said so at 10:41 pm.',made='Hollow Oak Farm and every picture of it.',
 asks=[('pics','Public pictures for new growers, and your own drawn map left as it is?',['Yes','No'],0)])
page(s,'makegarden','Making a garden, and changing yours','Say it, set it, or pull the drawing.',S('s2',(0,'Making one'),([1,2,3],'More beds, paths, turning'),([4,5,6],'Copy, odd shapes, a tunnel'),(9,'Changing your own farm'),(10,'A crop is never lost'),(11,'Another picture under the same beds'),(12,'Phone: how big'),(13,'Where it lies'),(14,'Copy beside'),(15,'On a small farm')),
 said=('excellent work','Dec 23, 10:59 pm'),since='The grass goes and the Map\'s new look comes, once you keep one.',made='Hollow Oak Farm, and the three changes on yours.',press=('farm','Making a garden, to press'),film=1,
 asks=[('savekey','Should changes to your ground wait for one Save key?',['Yes','No'],0)])
page(s,'startfarm','Starting a farm with Scout','Six steps. A grower can stop anywhere and go on another day.',S('s3',([0,1,2,3],'Where the key stands'),([4,5,6,7],'Place, frosts, ground, garden'),([8,9,10,11],'Crops, first plan, first job'),([12,13],'On the laptop'),([14,15],'A first plan, and in color')),
 note='You kept it on Dec 23, 10:59 pm.',since='The newer drawing is "Scout sets up a farm", earlier in this book. If you keep that one, it replaces this.',made='Hollow Oak Farm.',
 asks=[('frost','May Scout fill in the frost dates from the nearest station, for the grower to check?',['Yes','No'],0),('square','May a new grower put a square garden on the picture from the phone?',['Yes','No'],0)])
page(s,'motion','Drawers and motion','What you press slides in from the edge. A garden opens out of its own place.',S('m2',(2,'A bed\'s drawer, laptop'))+S('m3',(2,'A bed\'s drawer, phone')),
 said=('Drawers are good, motion is good','Dec 23, 11:44 pm'),since='Kept whatever the look. Press it to feel it; the colors are not the point here.',made='Only carrots can be planted.',press=('map','The Map, moving'))
G=[('1-Calendar-bar-on-the-phone','Calendar bar, phone'),('4a-Calendar-bar-on-the-laptop','Calendar bar, laptop'),('2b-Timeline-the-full-screen','Timeline\'s bars'),('3-Forecast-press-an-empty-stretch','Forecast, an empty stretch'),('4b-Crop-list-and-drawer','Crop list and drawer'),('4d-Seed-count-by-voice','Seed count by voice'),('5-Scout-and-Autopilot-in-the-new-pages','Where Scout and Autopilot stand'),('bed-card-1','The bed card'),('fields-1-the-idea','Scout fills the gaps'),('fields-2-in-the-app','Scout\'s answers in the app'),('shell-r2-saving-signin','Your work saves itself'),('nav-consolidated','Six pages in the bar'),('nursery-3-tasks','Today, with Tasks and Home'),('nursery-1-nursery','Nursery'),('nursery-2-seeds','Seed'),('growing-1-overview','Houses, water and fields'),('pests-1-page','Pests and diseases'),('chef-3-farm-orders','Orders on the farm'),('chef-2-chefs-phone','The chef\'s phone'),('walk-r13-3-better-and-wider','The farm walk'),('phone-1-today','Phone, round 6'),('print-r2-1-nursery','Nursery print-outs')]
page(s,'earlier','What you kept earlier that day','Nothing to answer. Press one to open it. Write below if you have changed your mind.',gallery=1,noans=1)
# ---------- 6 decisions
D=[('The Map',[('d-beds','11:51 pm','Beds look like the garden on the first-day card: long, slim, separate, soil between, the number at the head.'),
('d-color','11:36 pm','The color sits between the pale board and the vibrant one. No picture floats on a bed.'),
('d-film','10:41 pm','The Map takes the look of the garden set-up film, without its grass.'),
('d-smooth','9:50 pm','It moves extremely smoothly, measured on your own computers.'),
('d-walkmap','10:37 pm','The walk\'s page for finding a bed becomes the Map itself, in time.')]),
('Towers and crates',[('d-44','11:35 pm','44 ports a tower. Changed in your live plan on all 32: 370 more plants over the season, 24 more rockwool sheets, no date moved.'),
('d-maker','11:33 pm','What the maker publishes stands beside your figures, never over them.'),
('d-diagrams','10:51 pm','Towers and crates get planting diagrams. No tower measurements for now.')]),
('Scout',[('d-quiet','10:02 pm','One press silences Scout everywhere, until you press again. Alarms still sound.'),
('d-tour','10:15 pm','The tour happens in the app. Scout talks and listens, in the full color light.'),
('d-practice','10:21 pm','A practice day: your plan as it stands on May 3, 2027. Nothing is stored or sent.'),
('d-suggest','9:27 pm','Scout suggests missing figures. Nothing counts until you take it, and a refusal is one press and not asked again until the facts change.'),
('d-photo','9:28 pm','Scout can count seed, and add seed, by camera. Later.'),
('d-setup','9:11 pm','A button starts a farm with Scout. Not scheduled yet.')]),
('The walk',[('d-lower','10:37 pm','Lean and lower is your call. The walk asks if it was done and never nudges. In time it learns your rhythm.'),
('d-stem','10:31 pm','Stem size is one wheel at true size, one number, one key.')]),
('Orders',[('d-delivery','11:23 pm','You set the delivery days, times and cut-off. None is fixed.'),
('d-retail','9:03 pm','Retail\'s share is 0. You have no plans for it yet.')]),
('Print-outs',[('d-print','10:03 pm','Approved, in black, with color as a choice. The field sheet was still being changed.'),
('d-grid','10:20 pm','On the field sheet the gardens stand straight in a tidy grid.'),
('d-rows','11:38 pm','Row spacing is more prominent.')]),
('Every page',[('d-goal','10:11 pm','Clear useful data that leads to action. No wordy explanations.'),
('d-drawers','11:44 pm','Drawers and motion stay, whatever the look.'),
('d-widgets','10:10 pm','More widgets for the front page. In time you add, remove and move them yourself.'),
('d-save','9:51 pm','Your work saves itself. Sign-in is a code by email. If two plans can\'t be joined, the account\'s stands and the device\'s is kept as a version. Your own plan changes over after January 18.'),
('d-key','9:31 pm','Settings wait for one key. Leaving with changes waiting asks once.'),
('d-off','9:14 pm','A feature switched off leaves no hole, and nothing is deleted.'),
('d-thumb','8:36 pm','On the phone everything you press is made for thick fingers.'),
('d-putoff','7:50 pm','Putting off a job takes one press when no amount changes, with Undo.'),
('d-months','6:57 pm','On charts every other month is lightly shaded. No month lines.'),
('d-bedcard','8:32 pm','Nothing you could change on the old crop card is lost on the new one.')]),
('What comes next',[('d-order','6:58 am','The Map first, alone. Then harvest, lean and lower, widgets, and a polish of the towers.'),
('d-look','6:58 am','Nothing of the new look is kept yet.')])]
page('check','decisions','Did I write you down right?','These are recorded as your decisions, from the evening of December 23 to this morning. Press only what is wrong.',dec=D)
SEC=[('look','The new look'),('missed','You may have missed'),('ask','Questions'),('answered','Answered this morning'),('kept','Kept last night'),('check','Decisions')]

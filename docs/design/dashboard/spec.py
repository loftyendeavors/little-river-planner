"""Every page of review book 5. A shot: ('b', folder of round 6, box as counted by seg.py, words) or ('f', file, (x, y, w, h) in thousandths or None, words)."""
import os,json
H=os.path.dirname(os.path.abspath(__file__));R7=H+'/../round-7/'
SEC=[['walk','The farm walk'],['water','Water'],['map','The Map'],['fall','Fall ground']]
N='Now, on your laptop';PH='On the phone';OLD='Before';W="I'll write it";MY='My advice'
def ask(k,t,o,adv=None,lab=MY):return[k,t,o,adv,lab]
B=lambda f,i,c:('b',f,i,c)
F=lambda p,c,b=None:('f',R7+p,b,c)
wl=json.load(open(R7+'water-windows/list.json'));wc=wl['counts']
P=[
dict(id='walk',sec='walk',t='The farm walk',line='The same pages and words you liked, now in the look of the rest of the planner.',said=['the walk is nice','Dec 23, 10:31 pm'],
 shots=[B('walk',3,'How the plants look'),B('walk',1,'On the laptop'),B('walk',5,'The start'),B('walk',7,'Anything new'),B('walk',9,'What got done'),B('walk',11,'This week’s move'),B('walk',13,'The end of a house'),B('walk',15,'This week in the house'),B('walk',2,OLD)],
 note='Approve this and I draw its 14 small pages that were never in this look, and correct the seven building instructions that still name the older one.'),
dict(id='stem',sec='walk',t='The stem wheel',line='Slide until the stem matches yours. One number, one word.',said=['getting much better, keep iterating','Dec 24'],
 shots=[B('stem-wheel',5,'Sliding, plant 1'),B('stem-wheel',7,'All three done'),B('stem-wheel',1,'On the laptop'),B('stem-wheel',4,OLD)],press=[['stem','Slide the stems']],
 fault='Not tried on a real phone, or held beside a real stem.'),
dict(id='lean',sec='walk',t='Leaned and lowered',line='Each row, left and right, with one key when it is done.',said=['Red fruit only, still a bit cheesy','Dec 25, 11:50 am'],
 shots=[B('leaned-and-lowered',3,PH),B('leaned-and-lowered',5,'Phone: just pressed'),B('leaned-and-lowered',1,N),B('leaned-and-lowered',2,OLD)],
 note='The plant picture is gone for good, unless you send your own.',
 asks=[ask('photo','A picture on this page?',['No picture','I’ll send my photograph'],0)]),
dict(id='week',sec='water',t='Water, This week',line='What waits for your yes, the farm, and the zone you press.',said=['you did a fantastic job with this','Dec 19'],
 shots=[B('water-this-week',1,N),B('water-this-week',3,PH),B('water-this-week',5,'Phone: a zone pressed'),B('water-this-week',0,OLD)],
 made='the readings and minutes.',
 asks=[ask('every','The small cards at the foot, Every zone?',['Take them out','Keep them'],0)],
 fault='Those cards show the same 11 zones as the rows just above them.'),
dict(id='windows',sec='water',t=f'Water’s {wc["now"]} small windows, down to {wc["cards_after"]}',line='Nobody has redrawn these yet. Before I do, this is what I would drop and join.',shots=[],
 list=[[f'What is left, {wc["cards_after"]} cards',[[c['name']+'.',c['asks']] for c in wl['cards']]],['What goes',[[c['name'].rstrip('?')+'.',c['why']] for c in wl['goes']]],['The rest',[['The other windows','join a page or a card you already kept. What only one window can save today is not lost.']]]],
 asks=[ask('runs','Should the clocks’ runs go into your records by themselves? You’d be asked only when a station has no zone.',['Yes','No, I check them first'],0),ask('goal','A season goal for each garden, in pounds an acre?',['No, show what went on','Yes, I want goals'],0)]),
dict(id='plant',sec='map',t='Planting on the Map',line='Start from a bed’s plus, or type a crop and a date and let the beds answer.',said=['I need to be enter more details into the planting','Dec 24, 8:24 pm'],
 shots=[F('planting/laptop.png','A crop and a date typed'),F('planting/laptop-2.png','From a bed’s plus, details open'),F('planting/phone.png',PH),F('planting/phone-2.png','Phone: the details'),F('planting/phone-3.png','Phone: no bed is free')],
 note='The dates come from your plan. The crops and days are my examples.',
 fault='On the laptop, with the whole farm showing, the details card covers the glass houses, House B and the towers.',
 asks=[ask('best','Which bed comes first?',['One that just finished a crop','One open all season'],0)]),
dict(id='card',sec='map',t='A bed’s card, with its drip lines',line='The lines show only in the bed you pressed.',said=['easily show drip line locations and have options for arranging that easily','Dec 24, 8:29 pm'],
 shots=[F('bed-card/laptop.png',N),F('bed-card/phone.png',PH),F('bed-card/phone-3.png','Phone: moving a line, an inch a press')],
 fault='On the phone the card is taller than the one you kept and covers the bed you pressed.'),
dict(id='garden',sec='map',t='A garden’s own settings',line='Press the garden’s name. It says what a change moves before you save it.',said=['being able to set parameter of garden itself easily in the garden view','Dec 24, 8:31 pm'],
 shots=[F('bed-card/laptop-2.png',N),F('bed-card/phone-2.png',PH)],
 note='The 12 plantings and the dates come from your plan. Holding frost off 7 days is my example. How much faster or slower crops grow is left out: today’s planner saves it but no date ever moves.'),
dict(id='make',sec='map',t='Making a garden, and changing one',line='The drawing you kept, in the Map’s new look, without the grass.',said=['excellent work','Dec 23, 10:59 pm'],
 shots=[F('making-a-garden/laptop.png','Making a garden'),F('making-a-garden/laptop-2.png','Changing one of yours'),F('making-a-garden/phone.png',PH),F('making-a-garden/phone-2.png','Phone: where it lies')],
 note='The ground under it is an example. A real picture from above takes its place, the state’s or your own.',
 asks=[ask('sown','You take out a bed whose crop is already sown. Offer only Keep the beds, until its last pick?',['Yes','No, '+W],0)]),
dict(id='grower',sec='map',t='The Map for a new grower’s farm',line='Your Map’s look on three farms that aren’t yours. A field of 120 beds folds into rows and keeps its numbers.',said=['the question is how do that for other new grows as well','Dec 24, 5:12 pm'],
 shots=[F('new-grower-map/laptop.png','One field of 120 beds'),F('new-grower-map/before-laptop.png','The same field with today’s rule'),F('new-grower-map/laptop-2.png','Four blocks and two tunnels'),F('new-grower-map/laptop-3.png','A small farm'),F('new-grower-map/phone.png','Phone: 120 beds'),F('new-grower-map/phone-3.png','Phone: ten beds opened'),F('new-grower-map/phone-2.png','Phone: a small farm')],
 note='The three farms are made up. The varieties and photos are yours.',fault='On the phone the big field shows photos only. You press ten beds to read their names.',
 asks=[ask('close','May a new grower’s gardens stand closer together than they really are, as yours do?',['Yes, order and side kept','No, keep them true'],0)]),
dict(id='october',sec='fall',only=1,t='When does open ground close in fall?',line='The new Map on October 10, both ways.',
 shots=[('f','/tmp/bk5/october.png',(0,535,1000,465),'Closed after October 1: 1 bed open'),('f','/tmp/bk5/october.png',(0,34,1000,466),'Open until the first frost, November 1: 32 beds open')],
 note='October 1 is your last outdoor planting day in the planner. After it, 31 of those 32 beds can’t take a crop.',
 asks=[ask('close','Field beds stop showing open',['After October 1','At the first frost, November 1'],0)]),
]

for _p in P:_p['id']='b5-'+_p['id']

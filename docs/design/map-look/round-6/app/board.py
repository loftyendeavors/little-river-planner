"""python3 board.py: the two boards of round 5, from the pictures app/shot.py took into /tmp/b (app/shots.sh)."""
import asyncio,os,sys
from playwright.async_api import async_playwright
from PIL import Image
H=os.path.dirname(os.path.abspath(__file__));R=H+'/../../../../../'
css='''@font-face{font-family:IS;src:url(file://%sfonts/instrument-sans-latin-standard-normal.woff2);font-weight:400 700}*{margin:0;box-sizing:border-box}body{width:3200px;padding:90px 80px 100px;background:#fcfdfb;font:450 34px/46px IS;color:#3f5247;-webkit-font-smoothing:antialiased}h1{font:680 92px/100px IS;letter-spacing:-.035em;color:#13241b}.lead{font:500 44px/60px IS;color:#24382d;max-width:2500px;margin:22px 0 0}h2{font:660 50px/58px IS;letter-spacing:-.022em;color:#13241b;margin:0 0 6px}h3{font:680 68px/76px IS;letter-spacing:-.03em;color:#13241b;margin:120px 0 0}p{max-width:1480px}.g{display:grid;grid-template-columns:1fr 1fr;gap:72px 60px;margin-top:64px}.g>div{display:flex;flex-direction:column}.g p{flex:1;margin-bottom:22px}.w{border-radius:20px;overflow:hidden;box-shadow:0 0 0 1px #cfdbd2,0 14px 40px #1b3a2a1f}.w img{display:block;width:100%%}.pick h2:after{content:"Recommended";margin-left:20px;font:640 28px/44px IS;letter-spacing:0;background:#1f6b41;color:#fff;border-radius:99px;padding:6px 20px;vertical-align:7px}.pick .w{box-shadow:0 0 0 7px #1f6b41,0 14px 40px #1b3a2a33}.p{display:grid;grid-template-columns:repeat(5,1fr);gap:44px;margin-top:56px}.p img{width:100%%;display:block;border-radius:44px;box-shadow:0 0 0 1px #cfdbd2,0 10px 30px #1b3a2a26}.p h2{font-size:40px;line-height:48px;margin-bottom:20px}.t{columns:3;column-gap:70px;margin-top:40px;font-size:36px}.t div{display:flex;justify-content:space-between;gap:30px;padding:14px 0;border-bottom:1px solid #dbe4dd;break-inside:avoid}.t b{color:#13241b;font-weight:640}.q{background:#e6f3e9;border-radius:28px;padding:56px 60px 64px;margin-top:120px}.q h3{margin:0}.q .g{margin-top:44px}'''%R
im=lambda n:f'<div class=w><img src="file:///tmp/b/c-{n}.png"></div>'
box=lambda n,t,s,c='':f'<div class="{c}"><h2>{t}</h2><p>{s}</p>{im(n)}</div>'
G=lambda *x:'<div class=g>'+''.join(box(*a) for a in x)+'</div>'
SEASON=f'''<h1>The season, three ways</h1><div class=lead>Your beds on July 23, all at one size. I recommend Way 1 on the farm, and Way 3 when you open a garden.</div>
{G(('old','Now',"Every bed is a small calendar. The photos wander, most names are gone, and white can mean not yet, or finished."),('w1','Way 1: the bed says what comes next',"Every bed keeps its place. After today's crop comes the next one and its day. White means it comes open.",'pick'),('w2','Way 2: the farm, month by month',"Nine small farms. Good for seeing the farm fill and empty. Too small to read a crop."),('w3','Way 3: every bed a row',"All dates line up. Everything can be read, but you no longer see where a bed is. This is the Timeline page again."))}
<h3>When you open a garden</h3>
{G(('oldg','Now','The same small calendars, larger.'),('w3g','Way 3: every bed a row',"Every crop with its name and dates. Press open ground to plant it.",'pick'))}
<h3>Why the old drawing said so little</h3><div class=lead>Of your 100 beds, 78 grow one crop all year, 15 grow two or more, and 7 stand empty. A calendar in every bed drew the same thing 78 times. On July 23, 16 beds have a next crop and 20 come open. Way 1 shows you those 36.</div>'''
B=[('Cornito Rosso','Cornito'),('Red Long of Tropea','Tropea'),('Cuisse de Poulet','Cuisse'),('Super Sugar Snap','Sugar Snap'),('Glow Stix Sunrise','Sunrise'),('Glow Stix Moonrise','Moonrise'),('Adirondack Blue','Adirondack'),('Sweet-Ark Ponca','Ponca'),('Prime-Ark Freedom','Freedom'),('Sweet Success','Sweet Succ.'),('Cucumber Snack','Snack'),('French Breakfast','French Br.'),('Flowerburst Red Shades','Flowerburst'),('Always Sunny Gold','Sunny Gold'),('Tall Dark Sahara','Sahara'),('Doron Prospera','Prospera'),('Bucanero','Bucan.')]
P=[('p1','The farm'),('p3','The questions'),('p2','What follows'),('p6','Find'),('p7','Plant a crop')]
MAIN=f'''<h1>The Map, finer</h1><div class=lead>The look, the ground, the beds and the names are the ones you kept. These are the parts that changed.</div>
<div class=q><h3>One question for you</h3><div class=lead>In winter the Map opens on your fullest day, July 23. While crops are growing, should it open on that day too, or on today? I recommend today, from April to November. In June, a July map would show crops that are not in the ground yet. One key takes you to the other day.</div>
{G(('open','Your fullest day','84 of 100 beds planted, 43 being picked.'),('june','Today, if today were June 10','What really stands in the beds.'))}</div>
<h3>What changed</h3><div class=lead>Names are larger, This week is seven days, and a new question now moves along the beds.</div>
{G(('menu','The questions sit in the strip','The menu no longer covers the houses. The examples are one of your own beds.'),('rev','Revenue reads at a glance','One green from pale to deep. Towers and crates now count too: $80,203 for the season.'),('plant','Plant on any day','Pick a crop and move the day. Only beds with room light up, each with its first pick.'),('move','Carry a crop to another garden','Drag it anywhere on the farm. Beds that can take it light up.'),('crates','Crates','How many are planted, what is being picked, and when more go in.'),('towers','Towers','Every planting round, and how many towers share it.'))}
<h3>On the phone</h3><div class=p>{''.join(f'<div><h2>{t}</h2><img src="file:///tmp/b/{n}.png"></div>' for n,t in P)}</div>
<h3>On paper, and on a new farm</h3>
{G(('farmp-1','It prints','Dark letters on white, with bed numbers.'),('gardenp-1','A garden prints too','Whatever you have open is what prints.'),('rule','A farm that is new here','Your farm placed by a rule instead of by hand. A new grower gets a readable map from the first day.'))}
<h3>The short names</h3><div class=lead>On the whole farm, long names are cut to these. I chose them, so correct any that sound wrong. An open garden always says the full name.</div>
<div class=t>{''.join(f'<div><span>{a}</span><b>{b}</b></div>' for a,b in B)}</div>'''
def crop():
    for n in ['old','w1','w2','w3','oldg','w3g','open','june','menu','rev','plant','move','crates','towers','rule']:Image.open(f'/tmp/b/{n}.png').convert('RGB').crop((0,66,2561,1347)).save(f'/tmp/b/c-{n}.png')
    for n in ['farmp-1','gardenp-1']:
        i=Image.open(f'/tmp/b/{n}.png').convert('RGB');w,h=i.size;i.crop((0,60,w,60+int(w*.585))).save(f'/tmp/b/c-{n}.png')
async def m():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files'])
        for f,h in(('the-season-three-ways',SEASON),('the-map-finer',MAIN)):
            open('/tmp/bd.html','w').write(f'<meta charset=utf-8><style>{css}</style>{h}');g=await b.new_page(viewport={'width':3200,'height':1200});await g.goto('file:///tmp/bd.html');await g.wait_for_timeout(2500);await g.screenshot(path='/tmp/bd.png',full_page=True);await g.close()
            i=Image.open('/tmp/bd.png').convert('RGB');print(f,i.size);i.save(H+f'/../{f}.webp',quality=86);i.save(f'/tmp/{f}.jpg',quality=88)
        await b.close()
crop();asyncio.run(m())

"""python3 walk.py: round 1 with numbers on it, for walking the owner through one page at a time. Run pictures.py first. Lands in /tmp/walk."""
import base64
from pathlib import Path
from playwright.sync_api import sync_playwright
R=Path(__file__).resolve().parents[4];b64=lambda p:base64.b64encode(Path(p).read_bytes()).decode()
FONT=b64(R/'fonts/instrument-sans-latin-standard-normal.woff2')
CSS='@font-face{font-family:I;font-weight:400 700;src:url(data:font/woff2;base64,'+FONT+')}*{box-sizing:border-box;margin:0}body{font-family:I;background:#eef3ec;color:#14291f;width:1600px;padding:56px}h1{font-size:54px;letter-spacing:-.02em}.s{font-size:27px;color:#41554a;margin:8px 0 34px}.p{position:relative}.p img{display:block;width:100%;border-radius:26px;border:2px solid #c5d1c9}.d{width:46px;height:46px;border-radius:50%;background:#d4491a;color:#fff;font-weight:650;font-size:26px;display:grid;place-items:center;flex:none}.p .d{position:absolute;transform:translate(-50%,-50%);box-shadow:0 0 0 4px #fff}.n{display:grid;grid-template-columns:1fr 1fr;gap:34px 48px;margin-top:44px}.i{display:flex;gap:18px}.i b{font-size:29px;font-weight:650;display:block;margin-bottom:5px}.i p{font-size:25px;line-height:1.34;color:#34483d}.i p+p{margin-top:8px;color:#14291f;padding-left:14px;border-left:5px solid #2a8a54}.ph{display:grid;grid-template-columns:640px 1fr;gap:56px}.ph .n{grid-template-columns:1fr;margin:0;align-content:start;gap:40px}'
note=lambda k,t,a,c:f'<div class=i><span class=d>{k}</span><div><b>{t}</b><p>{a}</p><p>{c}</p></div></div>'
def board(out,title,sub,img,N,phone=False):
    dots=''.join(f'<span class=d style="left:{x}%;top:{y}%">{k}</span>' for k,(x,y,*_) in enumerate(N,1))
    notes='<div class=n>'+''.join(note(k,*q[2:]) for k,q in enumerate(N,1))+'</div>'
    pic=f'<div class=p style="align-self:start"><img src="data:image/png;base64,{b64(img)}">{dots}</div>'
    h=f'<style>{CSS}</style><h1>{title}</h1><div class=s>{sub}</div>'+(f'<div class=ph>{pic}{notes}</div>' if phone else pic+notes)
    with sync_playwright() as p:
        b=p.chromium.launch(args=['--no-sandbox']);g=b.new_page(viewport={'width':1600,'height':900},device_scale_factor=1.5);g.set_content(h);g.wait_for_timeout(500);g.screenshot(path=f'/tmp/walk/{out}.png',full_page=True);b.close()
SUB='Round 1, as drawn. Gray: what the part is for and what is wrong. Green bar: what I would change.'
at=lambda x,y:(round(x/24.2,2),round(y/15.12,2))
W=[
 (*at(772,262),'The headline','Says what is worst. It names a problem, not a job.','Lead with the one job for today, at least twice the size of anything else.'),
 (*at(604,755),'The word for each threat','Says how worried to be. On this day the full list uses ten different words, and black “Weekly look” shouts as loud as red High.','Color only for High and Medium. “Weekly look”, “No rule yet” and “No reading” become plain gray words, never Low.'),
 (*at(822,711),'The six weeks','Meant to show what is coming. Nearly every dot sits on the same Monday and the bars run the full width, so it shows nothing.','Take it off the rows. Draw one season picture instead, holding only what has a real date.'),
 (*at(1290,612),'What to do, and the circle','One action for each threat. Ten of your 13 say “Monday’s walk”, and the circle never says it adds the look to that walk.','Monday’s walk becomes one card: its looks sorted by house, one button to add them.'),
 (*at(1578,395),'The graph','Wet-leaf hours each night, and the lines where they matter. This is the strongest part of the page.','Keep it. Make it larger, and use it as the picture for today’s job.'),
 (*at(2010,652),'Tonight’s action','Asks you to warm the house to 72°F, and says itself that this costs the crop. On this day in 2026 the heat was called for 15 hours and the house never passed 72.','Name the job, “Dry the leaves in House A”, with heat and vents together. 72°F is one way to do it, not the headline.'),
 (*at(2338,826),'The five answers','Why it says High: crop, weather, is it about, defences, what next. Right to keep apart, but it is a table of print.','Five small pictures in a row, each with a few words. Press one for the full line.'),
 (*at(2062,1162),'From what you use','Your own materials, with REI and PHI. Three products with equal weight, and nothing says which fits best.','Show the one that covers most of what is High, here OSO, with REI and PHI large. The others one press away.'),
]
board('1 Coming weeks - computer','Coming weeks, on a computer',SUB,'/tmp/pic/1 Coming weeks.png',W)
q=lambda x,y:(round(x/7.8,2),round(y/15.76,2))
P=[
 (*q(110,60),'The top bar','The farm’s name is missing, so nothing says where you are.','Follow the new phone layout: the farm’s name on top, the five places along the bottom.'),
 (*q(560,430),'The first screen','A headline, a button, place names and a count come before anything to do.','Today’s job fills the first screen: one picture, one sentence, one button for your thumb.'),
 (*q(690,650),'The places','Nine names in a row that runs off the edge.','Drop the row. Group Monday’s looks by house instead, so the place is already there.'),
 (*q(560,778),'Each threat','Four or five lines each. Under four fit on the first screen, and you scroll past two screens to see all 13.','One line each: the name, the place and its color. All 13 then fit on about one screen.'),
 (*q(690,1302),'The bars','The same full-width bar on every row. It takes a line and tells you nothing.','Gone from the rows. The season picture has its own place below.'),
]
board('1 Coming weeks - phone','Coming weeks, on a phone',SUB,'/tmp/pic/p1.png',P,True)

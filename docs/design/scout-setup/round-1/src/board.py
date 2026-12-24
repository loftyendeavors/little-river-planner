"""python3 board.py walk|phone <folder of pictures>: puts the screens (shot.py, shot2.py) on a board."""
import sys,os,re,base64
from playwright.sync_api import sync_playwright
D=os.path.dirname(os.path.abspath(__file__));which,F=sys.argv[1:3]
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',open(D+'/../../../library/rating-board-1/UI-rating-board-1.html',encoding='utf8').read()).group(0)
d='l' if which=='walk' else 'p';A=lambda n:f'{F}/{d}/{n}.png';Q=lambda n:f'{F}/q/{d}-{n}.png'
main=[('Start','With Scout, or alone.',A('0-hi')),('Place','The one thing to type or say.',A('1-place')),('Name','Worked out from the road.',A('2-found')),('Frosts','From the nearest station. Change either day.',A('3-frosts')),('Ground','The farm from the air, already to scale.',A('4-ground')),('Garden','Set it, say it or move it.',A('5-garden')),('Crops','Six that suit a first year, or your own.',A('6-crops')),('A first plan','Pale until you plant.',A('7-plan')),('First job','Today, with the seed to order.',A('8-today')),('Next','When the seed is ordered.',A('9-next'))]
more=[('Your own sketch','One length sets its size.',A('4c-size')),('Without Scout','Quiet: no offers, the same walk.',Q('q3-garden')),('Your own crops','It shows when there is nothing to pick.',Q('q5-three')),('Stopped','Waiting on Today, another day.',Q('q6-later'))]
if d=='p':more=more+[('Not today','One quiet row.',Q('q7-nottoday'))]
W,cols,gap=(1244,2,48) if d=='l' else (470,5,44)
rad=20/1707*W if d=='l' else 46/390*W
fig=lambda x,i:f'<figure><p><b>{x[0]}</b>{" " if x[0] else ""}<span>{x[1]}</span></p><img src="file://{x[2]}"></figure>'
n=0;h=''
for x in main:h+=fig(x,0)
m=''.join(fig(x,0) for x in more)
html=f'''<meta charset="utf-8"><style>{face}*{{margin:0;box-sizing:border-box}}body{{width:2600px;background:#fbfbfa;padding:56px 32px 64px;font:400 24px/32px IS;color:#13241c;-webkit-font-smoothing:antialiased}}h1{{font:680 64px/70px IS;letter-spacing:-.035em}}h2{{font:680 40px/46px IS;letter-spacing:-.03em;margin:64px 0 4px}}.l{{font-size:28px;line-height:36px;color:#52645a;margin-top:8px}}.g{{display:grid;grid-template-columns:repeat({cols},{W}px);gap:44px {gap}px;margin-top:32px;justify-content:space-between}}figure p{{min-height:{36 if d=='l' else 68}px;margin-bottom:12px;color:#52645a;font-size:{24 if d=='l' else 23}px}}figure b{{font-weight:680;color:#13241c;{'display:block' if d=='p' else 'margin-right:6px;font-size:28px'}}}img{{width:{W}px;display:block;border-radius:{rad}px}}</style>
<h1>{'Start a farm with Scout' if d=='l' else 'The same walk on the phone'}</h1><p class="l">8 presses and one address, from the first screen to the first job.</p><div class="g">{h}</div><h2>Any time</h2><div class="g">{m}</div><p class="l" style="margin-top:48px">Hollow Oak Farm, its address, frosts and ground are made up. The crop days and seed are the planner’s own. A real picture from the air is a photo, lightened under the beds.</p>'''
open(f'/tmp/su/{which}.html','w').write(html);out=D+('/../scout-setup-1-walk.png' if d=='l' else '/../scout-setup-2-phone.png')
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=b.new_page(viewport={'width':2600,'height':1200});g.goto(f'file:///tmp/su/{which}.html');g.wait_for_timeout(1500);g.screenshot(path=out,full_page=True);b.close()
from PIL import Image
im=Image.open(out).convert('RGB').quantize(256,method=Image.Quantize.MEDIANCUT,dither=Image.Dither.FLOYDSTEINBERG) if 0 else Image.open(out).convert('RGB');im.save(out,optimize=True);print(im.size,os.path.getsize(out)//1024,'KB')

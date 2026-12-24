"""python3 boards11.py 1|2|3 : puts the pictures of the page (made with tools/shots.py into /tmp/succ-out) on one board"""
import sys,re,os
from playwright.sync_api import sync_playwright
from PIL import Image
os.chdir(os.path.dirname(os.path.abspath(__file__)));O='/tmp/succ-out/';n=sys.argv[1]
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',open('../../library/rating-board-1/UI-rating-board-1.html').read()).group(0)
L=lambda f,dots=[]:f'<div class="s L"><img src="s-{f}.png">'+''.join(f'<i style="left:{x}px;top:{y}px">{k}</i>' for k,x,y in dots)+'</div>'
Ph=lambda f,t,p='':f'<div class="c"><h3>{t}</h3><p>{p}</p><div class="s P"><img src="s-{f}.png"></div></div>'
sec=lambda t,p,b:f'<section><h2>{t}</h2><p>{p}</p>{b}</section>'
nt=lambda a:'<div class="n">'+''.join(f'<p><i>{i+1}</i><span>{x}</span></p>' for i,x in enumerate(a))+'</div>'
W=2500
if n=='1':
    out,h='succ-r11-1-page','<h1>Successions: the weeks, the sowings, the ground</h1><p class="ld">Your bush beans, on your plan of December 21. Three keys at rest: back, the line that says what you want, and the green one.</p>'
    h+=sec('A trial','7 lb every week from the four beds you already gave beans. Nothing is in the plan yet.',L('rest',[(1,425,218),(2,500,700),(3,1768,284),(4,742,1085)]))
    h+=nt(['Press the line to change the amount or the weeks.','Room before and after a sowing. Press it, and it offers what fits.','White is open ground, with its weeks and its date. Press it, and a sowing lands there.','One green key. Once it is pressed, only Undo stands there.'])
    h+=sec('One sowing pressed','It lights up in both places. The other sowings move only if that fills a week.',L('sow'))
    h+=sec('Room pressed','What finishes there before the frost, best first.',L('room'))
    h+=sec('In the plan','The numbers turn green.',L('saved'))
if n=='2':
    out,h='succ-r11-2-ways-in','<h1>Two ways in, one page</h1><p class="ld">Pick a crop, or press open ground. Both end on the same page.</p>'
    h+=sec('Where it starts','The strip under a crop is its weeks of picking. Orange is a stretch with none.',L('start'))
    h+=sec('A crop first: how do you want it?','Four real answers, worked out on your beds. Press one and it opens.',L('kinds'))
    h+=sec('Open ground first: what goes there?','Three gaps pressed. Each crop shows when you would pick and what it brings.',L('gaps'))
    h+=sec('Then the same page','Beans in those three gaps, each sown on the day that fills the emptiest weeks.',L('gapcrop'))
if n=='3':
    out,W='succ-r11-3-phone',2500
    h='<h1>Successions on the phone</h1><p class="ld">The same two ways in. Everything pressed is at least 48 high, the keys 56.</p>'
    row=lambda *a:'<div class="r">'+''.join(a)+'</div>'
    h+='<section><h2>A crop first</h2>'+row(Ph('p-crops','1. The crop'),Ph('p-kinds','2. How you want it'),Ph('p-page','3. The weeks and the sowings'),Ph('p-sow','A sowing pressed'),Ph('p-saved','In the plan'))+'</section>'
    h+='<section><h2>Open ground first</h2>'+row(Ph('p-farm0','1. The farm, a garden under it'),Ph('p-farm1','2. Gaps pressed'),Ph('p-gaps','3. What goes there'),Ph('p-gapcrop','4. The same page'),Ph('p-room','Room before a sowing'))+'</section>'
css=face+'''*{margin:0;padding:0;box-sizing:border-box}body{width:%dpx;padding:70px 55px 80px;background:#fbfbfa;color:#13241c;font:400 30px/42px IS;font-variant-numeric:tabular-nums}
h1{font:680 76px/86px IS;letter-spacing:-.035em}.ld{font-size:34px;line-height:46px;color:#3c4c44;margin-top:14px}section{margin-top:72px}h2{font:680 46px/54px IS;letter-spacing:-.025em}section>p{color:#3c4c44;margin:6px 0 24px}
.s{position:relative}.L img{display:block;width:2390px;border-radius:26px;box-shadow:0 0 0 2px #d5ded9}.s i,.n i{font:680 28px/50px IS;width:50px;height:50px;border-radius:99px;background:#1d5fd0;color:#fff;text-align:center;flex:none;display:block}.s i{position:absolute;box-shadow:0 0 0 5px #fff}
.n{display:grid;grid-template-columns:repeat(4,1fr);gap:40px;margin-top:30px}.n p{display:flex;gap:18px;font-size:27px;line-height:37px}.r{display:flex;justify-content:space-between;margin-top:28px}.c{width:456px}.c h3{font:660 29px/36px IS;letter-spacing:-.015em}.c p:empty{display:none}.P{margin-top:18px;width:456px;border-radius:52px;overflow:hidden;box-shadow:0 0 0 4px #13241c}.P img{display:block;width:456px}'''%W
open(O+'b.html','w').write(f'<!DOCTYPE html><meta charset=utf-8><style>{css}</style><body>{h}')
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files','--disable-background-networking']);g=b.new_page(viewport={'width':W,'height':1000});g.goto('file://'+O+'b.html');g.wait_for_timeout(600);g.locator('body').screenshot(path=O+out+'.png');b.close()
i=Image.open(O+out+'.png').convert('RGB');i.save(O+out+'.png',optimize=True);print(out,i.size)

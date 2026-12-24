"""The three boards: whole phones, two across, nothing drawn on them, what changed in words underneath. python3 boards.py shotsdir outdir"""
import os,sys
from playwright.sync_api import sync_playwright
i,o=map(os.path.abspath,sys.argv[1:3]); H=os.path.dirname(os.path.abspath(__file__)); R=os.path.abspath(H+'/../../../../..')
css=f"""@font-face{{font-family:IS;src:url(file://{R}/fonts/instrument-sans-latin-standard-normal.woff2);font-weight:400 700;font-stretch:75% 100%}}*{{box-sizing:border-box;margin:0}}body{{width:1500px;background:#dde6da;color:#14291f;font:400 32px/42px IS;padding:40px 50px 30px}}h1{{font-size:58px;line-height:68px;font-weight:600;letter-spacing:-.02em}}.sub{{color:#3b4f44;margin:6px 0 30px}}.two{{display:grid;grid-template-columns:680px 680px;column-gap:40px}}.two h2{{text-align:center;font-size:36px;line-height:44px;font-weight:600;color:#3b4f44;margin-bottom:12px}}.two h2+h2{{color:#14291f}}
.ph{{overflow:hidden;border-radius:52px;position:relative}}.ph img{{display:block;width:100%}}.cap{{text-align:center;margin:16px 0 26px;padding:0 30px;text-wrap:balance;color:#3b4f44}}.cap b{{display:block;font-weight:600;font-size:36px;line-height:46px;color:#14291f}}.row{{grid-column:1/-1}}.four{{display:grid;grid-template-columns:repeat(4,335px);column-gap:20px}}.four .ph{{border-radius:28px}}.four p{{text-align:center;font-size:26px;line-height:32px;margin-top:10px;color:#3b4f44}}h3{{font-size:40px;line-height:50px;font-weight:600;margin:24px 0 4px}}.lead{{color:#3b4f44;margin-bottom:16px;font-size:30px;line-height:40px}}.foot{{font-size:28px;line-height:38px;color:#3b4f44}}"""
im=lambda f:f'<div class="ph"><img src="file://{i}/{f}.png"></div>'
def pairs(L): return '<div class="two"><h2>Before</h2><h2>Now</h2>'+''.join(im('was_'+k)+im('now_'+k)+f'<div class="cap row"><b>{t}</b>{x}</div>' for k,t,x in L)+'</div>'
four=lambda k,c:'<div class="four">'+''.join(f'<div><div class="ph st"><img src="file://{i}/{k}{j}.png" style="margin-top:-9.5%"></div><p>{t}</p></div>' for j,t in enumerate(c))+'</div>'
def news(L): return '<div class="two">'+''.join(im('now_'+a[0])+im('now_'+b[0])+f'<div class="cap"><b>{a[1]}</b>{a[2]}</div><div class="cap"><b>{b[1]}</b>{b[2]}</div>' for a,b in zip(L[::2],L[1::2]))+'</div>'
P={'walk-1-before-and-now':'<h1>Walk, 1 of 3: before and now</h1><p class="sub">Five faults put right. The keys at the top are now solid white on every page.</p>'+pairs([
 ('where','The mark no longer covers the name','A round mark sits on the spot, and the name moves out of its way.'),
 ('soil','The arm comes in from the edge of the screen','The photo no longer ends in a straight line.'),
 ('done','The jobs fill the page','Each has its picture. A ticked job folds to one line and the others take its room.'),
 ('pest','It asks once, with four photos','Press the one you see and it opens large. The pale key is gone.'),
 ('leak','No red rim at the end of the bar','The color stops before the pill. Limp, Most, Worse and Didn’t are the same.')]),
'walk-2-before-now-and-movement':'<h1>Walk, 2 of 3: before and now, and how it moves</h1><p class="sub">Three more faults, then the movement in stills.</p>'+pairs([
 ('stem','Chosen is shown one way','The three plants stand in a bar like the one below, and the reading has the same white pill.'),
 ('fresh','No picture is under a key','All six photos start below the top row and are the same size.'),
 ('much','It says what the dots are','One line under them: each dot is a plant.')])
 +'<h3>The pill follows your thumb</h3><p class="lead">The photo, the large word and the line change with it. A press on a word does the same.</p>'+four('p',['Balanced','Thumb sliding','Just past halfway','Let go: Lush'])
 +'<h3>Next: the page slides in from the right</h3><p class="lead">Photo and words move together in 0.3 seconds. The top row, the bar and the key stay put.</p>'+four('n',['Press Next','Soon after','Nearly there','The next page'])
 +'<h3>Back: it slides in from the left</h3>'.replace('<h3>','<h3 style="margin-bottom:14px">')+four('b',['Press Back','Soon after','Nearly there','The page before']),
'walk-3-pages-not-seen-before':'<h1>Walk, 3 of 3: pages you had not seen</h1><p class="sub">The same photo, bar, pill and key. Beds and varieties are from your plan. The date, readings, finds and jobs are made up.</p>'+news([
 ('home','Houses','What waits in each house. The next one to walk has the dark key.'),
 ('endA','The end of a house','How the plants stood, the move, and what to look at again, by number on your beds.'),
 ('ways','Other ways','The same bar, stood on end. Those that won’t do this week say why.'),
 ('add','Add one','Say it or type it, on the line where it will stand in the list.'),
 ('photo','Photo','For something you can’t name: up to three, and it says which is next.'),
 ('lab','Lab result','One word from the report. The figures are optional.'),
 ('one','A pest, after you press its photo','Its photo fills the page. The bar changes it if you were wrong.'),
 ('figs','Figures','Type the three from the report, and the word is read for you.')])}
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome'); pg=b.new_page(viewport={'width':1500,'height':1000})
    for n,h in P.items():
        f=f'{i}/{n}.html'; open(f,'w').write(f'<meta charset="utf-8"><style>{css}</style>{h}'); pg.goto('file://'+f); pg.wait_for_timeout(900); print(n,pg.evaluate("document.documentElement.scrollHeight")); pg.screenshot(path=f'{o}/{n}.png',full_page=True)
    b.close()

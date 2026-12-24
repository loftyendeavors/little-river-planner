"""python3 build.py first (see README), then: flock /tmp/chrome.lock python3 board.py <folder with the page PDFs: ways, odd, col>. Writes field-sheet.png and .webp"""
import os,re,subprocess,sys
from PIL import Image
from playwright.sync_api import sync_playwright
os.chdir(os.path.dirname(os.path.abspath(__file__)));T=os.path.abspath(sys.argv[1]);P=T+'/b5';os.makedirs(P,exist_ok=True)
def pg(pdf,n,name,dpi=96,crop=None):   # crop in points
    subprocess.run(['pdftoppm','-r',str(dpi),'-f',str(n),'-l',str(n),'-singlefile','-png',pdf,f'{P}/{name}'],check=True)
    if crop:i=Image.open(f'{P}/{name}.png');i.crop([round(v*dpi/72) for v in crop]).save(f'{P}/{name}.png')
S='field-sheets.pdf';O=T+'/odd.pdf';C=T+'/col.pdf';R4='../round-4/print-r4-sheets.pdf'
pg(R4,1,'old1');pg(R4,3,'old2');pg(S,1,'j1');pg(S,2,'j2');pg(S,3,'m1');pg(S,7,'h1');pg(S,10,'n1');CUT=(0,0,612,690);pg(C,1,'c1',96,CUT);pg(C,2,'c2',96,CUT)
pg(S,2,'big',216,(44,113,302,400));pg(O,4,'tw',96,CUT);pg(O,5,'cr',96,CUT);pg(O,1,'bl1',144,(44,373,586,447));
for k,(x,y) in enumerate(((44,106),(313,106),(44,397.5))):pg(O,3,f'bk{k}',96,(x,y,x+262,y+298))
subprocess.run(['pdftoppm','-r','150','-f','2','-l','2','-singlefile','-mono',S,P+'/mono'],check=True);Image.open(P+'/mono.pbm').convert('L').crop((92,238,1275,815)).save(P+'/mono.png')
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',open('../../library/rating-board-1/UI-rating-board-1.html').read()).group(0)
css=face+'''*{box-sizing:border-box;margin:0}body{width:2560px;padding:56px 40px 56px;background:#fbfbfa;color:#13241c;font:440 27px/37px IS}h1{font:680 54px/62px IS;letter-spacing:-.035em}h2{font:680 36px/44px IS;letter-spacing:-.03em;margin:64px 0 0}h1+p,.gray{color:#52645a}
.g{display:grid;grid-template-columns:repeat(3,816px);gap:16px;margin-top:24px}.g4{display:grid;grid-template-columns:repeat(4,608px);gap:16px;margin-top:24px}.t{display:inline-block;font:660 24px/42px IS;padding:0 20px;border-radius:99px;background:#e4e8e6;margin-bottom:14px}.t.a,i{background:#1d5fd0;color:#fff}
figure{position:relative;box-shadow:0 0 0 1px #cfd8d3;background:#fff}figure img{display:block;width:100%}i{font:680 24px/44px IS;font-style:normal;width:44px;height:44px;border-radius:99px;text-align:center;display:block;flex:none}figure i{position:absolute}
.n{padding:56px 24px 0 28px;display:grid;gap:18px;align-content:start}.n p{display:flex;gap:20px}b{font-weight:680}.row{display:flex}.row img{width:33.33%!important}.pad{padding:22px 16px}
.q{background:#e3edfb;border-radius:16px;padding:28px 32px;margin-top:56px;align-self:start}.q p+p{margin-top:16px}'''
fig=lambda f,t,a='',m=():f'<div><span class="t {a}">{t}</span><figure><img src="{P}/{f}.png">'+''.join(f'<i style="left:{x}%;top:{y}%">{k}</i>' for k,x,y in m)+'</figure></div>'
N=[('Bed and figures on one line.','Every bed line has one height, the garden named once above.'),('Rows and plants apart',' have a column each, in the largest letters.'),('Gardens stand in a grid,',' level, today’s beds black.'),('No notes section.','')]
M=[('No x’s.','A row is a plain band; three marks show where plants go.'),('Measures stand outside the bed,','edge to row, row to row, first plant to the next. All to scale.'),('Each variety is a stretch of the bed,','its feet at both ends, its name level with its middle.')]
nt=lambda N,k:'<div class=n>'+''.join(f'<p><i>{i}</i><span><b>{a}</b> {b}</span></p>' for i,(a,b) in enumerate(N,k))+'</div>'
body=f'''<h1>Field sheet: a line a bed, and a drawing to plant from</h1><p>The large pages are at true size.</p>
<div class=g>{fig('old1','Before, June 15')}{fig('j1','Now, June 15','a',[(1,1.2,52.5),(2,25,74.6),(3,1.2,19),(4,1.2,87)])}<div style="display:flex;flex-direction:column;justify-content:space-between">{nt(N+M,1)}{fig('mono','On a poor printer: black dots only','a')}</div></div>
<h2>The planting drawing</h2><div class=g>{fig('old2','Before, House A 1')}{fig('h1','Now, House A 1','a',[(7,1.2,31)])}{fig('big','Now, a bed’s end, large','a',[(5,17,30),(6,71,91.5)])}</div>
<h2>Light, full and clearing days</h2><div class=g>{fig('j2','June 15, page 2: each spacing once','a')}{fig('m1','May 11, the fullest: 14 lines','a')}{fig('n1','November 1, only pulling out: a line a crop','a')}</div>
<h2>Color, towers and crates</h2><div class=g4>{fig('c1','On a color printer','a')}{fig('c2','Page 2 in color','a')}{fig('tw','Towers shared by varieties','a')}{fig('cr','Flower crates under the net','a')}</div>
<div class=g style="grid-template-columns:1224px 1224px;margin-top:48px"><div><span class="t a">Where the rows do not fit: a line to write on</span><figure class=pad><img src="{P}/bl1.png"><div class=row style="margin-top:16px"><img src="{P}/bk0.png"><img src="{P}/bk1.png"><img src="{P}/bk2.png"></div></figure></div><div class=q><p><b>How many rows do you really plant here?</b> The plan’s rows are as wide as the bed, or wider.</p><p>I would take one row less:</p><p><b>Bok choy, 4 rows, 12 in</b><br>Front Field North 6</p><p><b>Turnips, 4 rows, 12 in</b><br>Cuke Tunnel 2</p><p><b>Kale, 2 rows, 18 in</b><br>Berry Patch 2 and 3</p></div></div>'''+'''
<p class=gray style="margin-top:28px;font-size:24px;line-height:34px">Worked out, not in your plan: rows are centered in the bed, and the first plant is half a space from the end. Made up: which varieties share a tower or a crate. Tomatoes at 20 in are your word of December 24, not yet in the plan.</p>'''
open('/tmp/b5.html','w').write(f'<meta charset=utf-8><style>{css}</style>{body}')
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=b.new_page(viewport={'width':2560,'height':1400});g.goto('file:///tmp/b5.html');g.wait_for_timeout(900);g.screenshot(path='field-sheet.png',full_page=True);b.close()
i=Image.open('field-sheet.png').convert('RGB');i.save('field-sheet.webp',quality=90,method=6);i.quantize(128,dither=0).save('field-sheet.png',optimize=True);print(i.size,os.path.getsize('field-sheet.png')//1000,'kB')

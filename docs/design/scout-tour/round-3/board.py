"""python3 board.py: tour-r3-1-lines.png, the board he reads in two minutes"""
import os,re,json,subprocess,asyncio,base64,csv,html
from playwright.async_api import async_playwright
os.chdir(os.path.dirname(os.path.abspath(__file__)));r=lambda f:open(f,encoding='utf8').read();e=html.escape
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r('../../library/rating-board-1/UI-rating-board-1.html')).group(0)
crest=re.search(r"G_CREST='(.*?)';",r('../round-2/guide.js')).group(1)
D=json.loads(subprocess.check_output(['node','-e','const L=require("./lines.js");console.log(JSON.stringify({week:L.WEEK.map(p=>({id:p.id,day:p.day,name:p.name,s:Math.round(L.secs(p)),lines:p.lines,why:p.why||""})),total:Math.round(L.WEEK.reduce((n,p)=>n+L.secs(p),0))}))']))
old={x[0]:x[2] for x in csv.reader(open('../round-2/lines.csv',encoding='utf-8-sig'))}
new={p['id']+'.'+l[0]:l[2] for p in D['week'] for l in p['lines']}
ms=lambda s:f'{s} s' if s<60 else f'{s//60} min {s%60} s'
TEN=[('first.gap','beans.none'),('orders.approve','chef.yes'),('today.putoff','work.putoff'),('water.week','houses.water'),('nursery.row','trays.row'),('orders.pack','chef.weigh'),('health.find','walk.leaf'),('yours.loose','pick.loose'),('scout.quiet','start.quiet'),('ack',None)]
def pair(a,b):
    if b is None: return f'<div class="pr"><span class="im sil"><span>{crest}</span></span><div><p class="o">Nice. There it goes. That’s it. Good.</p><p class="n">She says nothing. The light moves on.</p></div></div>'
    return f'<div class="pr"><span class="im"><img src="pic/{b}.webp"></span><div><p class="o">{e(old[a])}</p><p class="n">{e(new[b])}</p></div></div>'
job=next(p for p in D['week'] if p['id']=='chef')
H=f'''<!DOCTYPE html><meta charset="utf-8"><base href="file://{os.getcwd()}/"><style>{face}
*{{box-sizing:border-box;margin:0;padding:0}}body{{background:#fff}}.sheet{{width:1800px;padding:56px;background:#fbfbfa;font:400 20px/28px IS;color:#13241c;-webkit-font-smoothing:antialiased}}
h1{{font:680 50px/56px IS;letter-spacing:-.03em}}.lead{{font-size:24px;line-height:32px;color:#3c4c44;margin-top:10px}}h2{{font:680 32px/38px IS;letter-spacing:-.025em;margin:60px 0 4px}}.sub{{color:#52645a;margin-bottom:18px}}
.rt{{display:grid;grid-template-columns:repeat(10,1fr);gap:8px;margin-top:32px}}.rt div{{background:#e4ebe7;border-radius:16px;padding:16px 14px 14px;min-height:148px;display:flex;flex-direction:column}}.rt .j{{background:#dcebe2}}.rt small{{font-size:16px;line-height:20px;color:#52645a}}.rt b{{font:640 20px/24px IS;letter-spacing:-.01em;margin-top:2px;flex:1}}.rt em{{font-style:normal;font-weight:560;font-size:18px;line-height:22px;margin-top:10px}}
.ten{{display:grid;grid-template-columns:1fr 1fr;gap:16px 24px}}.pr{{background:#fff;border-radius:20px;box-shadow:0 0 0 1px #dfe6e2;padding:16px;display:flex;gap:20px;align-items:center}}.im{{flex:none;width:200px;height:140px;border-radius:14px;overflow:hidden;box-shadow:0 0 0 1px #dfe6e2;display:block}}.im img{{width:200px;height:140px;display:block}}.sil{{background:#e4ebe7;display:grid;place-items:center}}.sil svg{{width:84px;height:84px;display:block}}
.o{{color:#52645a;font-size:20px;line-height:26px;margin-bottom:8px}}.n{{font:640 25px/31px IS;letter-spacing:-.015em;text-wrap:pretty}}
.job{{display:grid;grid-template-columns:repeat(4,1fr);gap:28px 24px}}.job .im,.job img{{width:100%;height:auto}}.job p{{font:620 23px/29px IS;letter-spacing:-.012em;margin-top:12px;text-wrap:pretty}}
.ask{{margin-top:56px;background:#e6eef9;border-radius:20px;padding:24px 28px;font-size:24px;line-height:32px}}.ask b{{font-weight:660}}</style><div class="sheet">
<h1>What Scout says, round 3</h1><p class="lead">Your week in {D["total"]//60} minutes {D["total"]%60} seconds, at 150 words a minute. Round 2 took 14.</p>
<div class="rt">{"".join(f'<div class="{"j" if p["why"] else ""}"><small>{p["day"] or ("First" if p["id"]=="start" else "Last")}</small><b>{e(p["name"])}</b><em>{ms(p["s"])}</em></div>' for p in D["week"])}</div>
<h2>Ten lines, before and after</h2><p class="sub">Before in grey, after in bold.</p><div class="ten">{"".join(pair(*t) for t in TEN)}</div>
<h2>A whole job: answer a chef</h2><p class="sub">Wednesday, {ms(job["s"])}. She does it, you watch.</p><div class="job">{"".join(f'<div><span class="im"><img src="pic/chef.{l[0]}.webp"></span><p>{e(l[2])}</p></div>' for l in job["lines"])}</div>
<p class="ask"><b>Your word:</b> open the page of lines and press “Say it differently” on any that sound wrong.</p></div>'''
os.makedirs('/tmp/tour',exist_ok=True);open('/tmp/tour/r3.html','w',encoding='utf8').write(H)
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files','--disable-background-networking']);g=await b.new_page(viewport=dict(width=1800,height=1200),device_scale_factor=1.3);await g.goto('file:///tmp/tour/r3.html');await g.wait_for_timeout(700)
    print(await g.evaluate("[...document.querySelectorAll('img')].filter(i=>!i.naturalWidth).length+' missing, '+[...document.querySelectorAll('.sheet *')].filter(e=>e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline').length+' spill'"));await g.locator('.sheet').screenshot(path='tour-r3-1-lines.png');await b.close()
asyncio.run(m())
from PIL import Image;print(Image.open('tour-r3-1-lines.png').size)

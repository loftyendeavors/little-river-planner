"""python3 shots.py: every picture on the board, from the real pages, into shots/."""
import sys,os,asyncio,json
H=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,H+'/../../scout-tour/round-4')
import frame
from playwright.async_api import async_playwright
from PIL import Image
r=lambda f:open(H+'/'+f,encoding='utf8').read();S=H+'/shots/';W='/tmp/w/';os.makedirs(W,exist_ok=True);os.makedirs(S,exist_ok=True)
i=Image.open(H+'/../corners-1/corners-1-offline.png').convert('RGB');i.crop((54,260,1967,1203)).save(S+'before-lap.png');i.crop((52,1300,498,2254)).save(S+'before-ph.png')
CH="()=>[...document.querySelectorAll('.sl *,.pst *,.nsb,.pp *,.lk *,.wt *,.bx *')].filter(e=>e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline'&&!e.closest('svg')).map(e=>'CUT '+e.textContent.slice(0,50))"
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':1707,'height':860});g.on('pageerror',lambda e:print('ERR',e))
    open(W+'n.html','w').write(frame.today(r('page.css'),r('page.js')));await g.goto('file://'+W+'n.html');await g.wait_for_timeout(500)
    async def L(n,code,clip=(0,0,1707,842)):
      await g.evaluate(f"()=>{{document.body.innerHTML={code}}}");await g.wait_for_timeout(150)
      for l in await g.evaluate(CH):print(n,l)
      await g.screenshot(path=S+n+'.png',clip=dict(zip(('x','y','width','height'),clip)))
    async def P(n,code,h=844,end=0):
      await g.evaluate(f"()=>{{document.body.innerHTML='<div style=\"padding:3px;background:#fbfcfa\">'+{code}+'</div>';fix({end})}}");await g.wait_for_timeout(150)
      for l in await g.evaluate(CH):print(n,l)
      f=h>=844;await g.screenshot(path=S+n+'.png',clip=dict(x=0 if f else 3,y=0 if f else 3,width=396 if f else 390,height=850 if f else h))
    await L('lap',"L9(1)");await L('lap-list',"L9(1,{pop:1})")
    await P('ph1',"P9(1,{slot:strip(1)})",844,1);await P('ph0',"P9(0,{slot:strip(0)})",844,1)
    A=(14,239,844);B=(863,0,844);HT=392;HL=560
    for s in (1,0):
      await (L(f'drop{s}',"L9(1,{st:'drop',line:E.drop(1,'laptop')})",(*A,HT)) if s else L('drop0',"L9(0,{st:'drop'})",(*B,HT)))
      await P(f'pdrop{s}',f"P9({s},{{t:'7:52',slot:{'E.drop(1,`phone`)' if s else 'strip(0,0)'}}})",HT)
      await L(f'list{s}',f"L9({s},{{pop:1}})",(*B,HL));await P(f'plist{s}',f"P9({s},{{slot:list({s},1)}})",HL)
      await (L('back1',"L9(1,{st:'back',on:1,line:E.back(1)})",(*A,HT)) if s else L('back0',"L9(0,{st:'back',on:1})",(*B,HT)))
      await P(f'pback{s}',f"P9({s},{{t:'9:25',slot:E.back({s})}})",HT)
      for k in ('ask','bad','mid'):
        await L(f'{k}{s}',f"L9({s},{{st:'{'ask' if k=='ask' else 'bad'}',on:1,line:E.{k}({s})}})",(*A,HT));await P(f'p{k}{s}',f"P9({s},{{t:'{'9:25' if k=='ask' else '10:10'}',slot:E.{k}({s},1)}})",HT)
    await b.close()
asyncio.run(m())

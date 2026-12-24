"""python3 shots.py [name...]: the pictures on the boards into shots/, drawn from Today's own page (scout-tour/round-4/frame.py). Run through flock /tmp/chrome.lock."""
import sys,os,asyncio
H=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,H+'/../../scout-tour/round-4')
import frame
from playwright.async_api import async_playwright
from PIL import Image,ImageDraw
r=lambda f:open(H+'/'+f,encoding='utf8').read();S=H+'/shots/';W='/tmp/st/';os.makedirs(W,exist_ok=True);only=sys.argv[1:]
i=Image.open(H+'/../round-2/shell-r2-saving-signin.webp').convert('RGB');j=i.crop((48,2747,1348,3353));ImageDraw.Draw(j).ellipse((1270,-24,1322,20),fill=j.getpixel((1290,300)));j.save(S+'b-set.png');i.crop((1798,2745,2198,3599)).save(S+'b-pset.png');
i=Image.open(H+'/../round-1/shell-3-everything-else.webp').convert('RGB');j=i.crop((932,403,1773,1105));d=ImageDraw.Draw(j);d.ellipse((800,-40,860,24),fill=j.getpixel((60,20)));d.ellipse((800,300,860,352),fill='white');j.save(S+'b-loose.png')
j=i.crop((1504,2721,2371,3260));d=ImageDraw.Draw(j);d.ellipse((840,-26,892,24),fill=j.getpixel((60,30)));j.save(S+'b-new.png')
CH="()=>[...document.querySelectorAll('.cx *,.sh9 *,.t9 *,.r6 *,.ev *,.bd *,.phb *,.si *,.hs9 *,.bx *,.h3 *,.ftk *')].filter(e=>!e.closest('svg')&&getComputedStyle(e).display!='inline'&&e.scrollWidth>e.clientWidth+1).map(e=>'CUT '+e.className+' '+e.textContent.slice(0,44)).concat([...document.querySelectorAll('.cx,.ev>div,.lap>div')].filter(e=>e.getBoundingClientRect().bottom>840).map(e=>'LOW '+e.className+' '+Math.round(e.getBoundingClientRect().bottom)),[...document.querySelectorAll('img')].filter(e=>!e.naturalWidth).map(e=>'NOPIC '+e.src),[...document.querySelectorAll('.cx .ky,.sh9 .ky,.ftk .ky')].filter(e=>e.offsetHeight<48).map(e=>'KEY '+e.textContent))"
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':1707,'height':1000});g.on('pageerror',lambda e:print('ERR',e))
    open(W+'n.html','w').write(frame.today(r('page.css'),r('page.js')));await g.goto('file://'+W+'n.html');await g.wait_for_timeout(500)
    async def go(n,code,clip,ph=0):
      if only and n not in only:return
      await g.evaluate(f"()=>{{document.body.innerHTML={'`<div style=padding:3px;background:#fbfcfa>`+' if ph else ''}{code}}}");await g.wait_for_timeout(250)
      for l in await g.evaluate(CH):print(n,l)
      await g.screenshot(path=S+n+'.png',clip=dict(zip(('x','y','width','height'),clip)))
    L=(0,0,1707,842);R=(891,0,816,790)
    async def P(n,c):await go(n,c,(0,0,396,850),1)
    await go('set',"set5()",L);await go('off',"set5({off:'Nursery',go:'Nursery',keys:KEYS('Turn off Nursery')})",L)
    await go('leave',"set5({off:'Nursery',go:'Nursery',fr:1,keys:KEYS('Save 2 changes')},leave9())",(0,0,1707,400))
    await go('bar-after',"set5({w:['Today','Plan','Houses &amp; Fields','Harvest','Crops']})",(0,0,830,132));await go('bar-said',"set5({off:'Nursery',w:['Today','Plan','Houses &amp; Fields','Harvest','Crops'],keys:SAID})",(877,0,830,132));await go('bar-small',"set5({w:['Today','Plan','Harvest','Crops']})",(0,0,830,72));await go('p-small',"`<div style='position:relative;width:390px;height:82px;background:#fff'>`+nb5({less:1})+'</div>'",(0,0,390,82))
    await P('p-set',"pset()");await P('p-set2',"pset({up:566})");await P('p-off',"pset({off:'Greenhouses',up:192,water:1,keys:'Turn off Greenhouses'})");await P('p-leave',"pset({off:'Greenhouses',fr:1,water:1,keys:'Save 2 changes'},pleave())")
    await go('vers',"vers()",L);await P('p-days',"pdays()");await P('p-ver',"pver()")
    for k,kb in(('mail',0),('code',1),('bad',1),('neu',0)):await P('s-'+k,f"si('{k}',{kb})")
    await go('l-mail',"lsi('mail')",(445,0,816,842));await go('l-bad',"lsi('bad')",(445,0,816,842))
    await go('loose',"T5({a:'loose'},loose())",L);await go('loose1',"T5({a:'loose',n:2},loose(1))",R);await go('loose3',"T5({a:'loose',n:0},loose(3))",R)
    await P('p-loose',"P5(ploose(0))");await P('p-loose1',"P5(ploose(1))");await P('p-find',"P5(pfind())");await P('p-print',"P5(pprint())")
    await go('find',"T5({a:'find'},find9())",R);await go('help',"T5({a:'?'},help9())",(891,0,816,600));await go('new',"set5({},new9())",(891,0,816,600))
    await go('dev',"set5({},dev9())",(891,0,816,600));await go('pho',"set5({},pho9())",(891,0,816,600));await go('cop',"set5({},cop9())",(891,0,816,600))
    await go('print',"T5({},print9())",L);await b.close()
asyncio.run(m())

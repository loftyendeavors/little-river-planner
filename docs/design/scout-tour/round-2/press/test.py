"""python3 test.py [pictures folder]: walks the first chapter by mouse, touch, keyboard and Next alone, on a laptop and a phone, and checks what must hold."""
import sys,os,asyncio
from playwright.async_api import async_playwright
F='file://'+os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../tour-3-press-it.html'));OUT=sys.argv[1] if len(sys.argv)>1 else ''
bad=[];ok=0
def hold(c,t):
  global ok
  if c:ok+=1
  else:bad.append(t);print('NO ',t)
IN="()=>{const a=TOUR.at.getBoundingClientRect(),b=document.querySelector('#bar .g-bar').getBoundingClientRect(),s=document.querySelector('#stage').getBoundingClientRect();return{x:a.x+a.width/2,y:a.y+a.height/2,over:!(a.bottom<=b.top+1||a.top>=b.bottom-1||a.right<=b.left||a.left>=b.right),out:a.top<s.top-1||a.bottom>s.bottom+1||a.left<s.left-1||a.right>s.right+1,w:a.width,h:a.height}}"
async def walk(b,name,ctx,how):
  c=await b.new_context(**ctx);g=await c.new_page();err=[];net=[]
  g.on('pageerror',lambda e:err.append(str(e)));g.on('request',lambda r:net.append(r.url) if not r.url.startswith(('file:','data:','blob:')) else None)
  await g.goto(F);await g.wait_for_function('window.ready==1');await g.wait_for_timeout(300)
  shot=lambda n:g.screenshot(path=f'{OUT}/{name}-{n}.png') if OUT else asyncio.sleep(0)
  await shot('0');tap=(lambda x,y:g.touchscreen.tap(x,y)) if ctx.get('has_touch') else (lambda x,y:g.mouse.click(x,y))
  if how=='key':
    for _ in range(60):
      await g.keyboard.press('Tab')
      if await g.evaluate("()=>{let a=document.activeElement;while(a.shadowRoot&&a.shadowRoot.activeElement)a=a.shadowRoot.activeElement;return a.dataset&&a.dataset.p=='start'}"):break
    await g.keyboard.press('Enter')
  else:
    r=await g.evaluate("()=>{const e=document.querySelector('#pg').shadowRoot.querySelector('[data-p=start]').getBoundingClientRect();return[e.x+e.width/2,e.y+e.height/2]}");await tap(*r)
  await g.wait_for_timeout(900);n=await g.evaluate('TOUR.stops().length')
  for i in range(n):
    s=await g.evaluate('({i:TOUR.T.i,id:TOUR.stops()[TOUR.T.i]&&TOUR.stops()[TOUR.T.i][0],at:!!TOUR.at})');hold(s['i']==i,f'{name} at stop {s} not {i}')
    if s['i']!=i or not s['at']:break
    q=await g.evaluate(IN);hold(not q['over'],f"{name} {s['id']}: Scout covers it");hold(not q['out'],f"{name} {s['id']}: off the screen {q}")
    if how=='mouse':await g.wait_for_function("getComputedStyle(document.querySelector('#lite')).opacity=='1'",timeout=9000);await g.wait_for_timeout(700)
    await shot(f"{i+1}-{s['id']}")
    if how=='next':await g.evaluate("document.querySelector('#bar [data-g=next]').click()")
    elif how=='key':
      f=await g.evaluate("()=>{let a=document.activeElement;while(a.shadowRoot&&a.shadowRoot.activeElement)a=a.shadowRoot.activeElement;return a==TOUR.at}");hold(f,f"{name} {s['id']}: the keyboard is not on it")
      if s['id']=='pick':await g.keyboard.type('84')
      await g.keyboard.press('Enter')
    elif s['id']=='pick':
      await tap(q['x'],q['y']);await g.keyboard.type('84');await g.wait_for_timeout(600);await shot('typed');q=await g.evaluate(IN);hold(not q['over'],name+' Save is covered');await tap(q['x'],q['y'])
    else:await tap(q['x'],q['y'])
    await g.wait_for_timeout(1500)
    if await g.evaluate("TOUR.T.got&&!TOUR.T.end&&TOUR.DEF[TOUR.stops()[TOUR.T.i][0]].read"):
      q=await g.evaluate(IN);hold(not q['over'],f"{name} {s['id']} answer is covered {q}");await shot(f"{i+1}-{s['id']}-answer")
      if how=='key':await g.keyboard.press('Enter')
      else:await g.evaluate("document.querySelector('#bar [data-g=next]').click()")
      await g.wait_for_timeout(1100)
  hold(await g.evaluate('!!TOUR.T.end'),name+' did not reach the end');await shot('end')
  await g.evaluate("document.querySelector('#bar [data-g=done]').click()");await g.wait_for_timeout(600);await shot('after')
  hold(await g.evaluate("TOUR.W.done.length==0&&!TOUR.W.saved&&!TOUR.T.on&&!document.body.classList.contains('touring')"),name+' left something behind')
  hold(not err,name+' errors '+str(err[:3]));hold(not net,name+' asked for '+str(net[:3]));await c.close()
async def job(b,name,ctx,how):
  c=await b.new_context(**ctx);g=await c.new_page();err=[];g.on('pageerror',lambda e:err.append(str(e)));await g.goto(F);await g.wait_for_function('window.ready==1');await g.wait_for_timeout(200)
  H="(document.body.classList.contains('l')?document.querySelector('#navT').shadowRoot:document.querySelector('#hd'))";k=lambda s:g.evaluate(f"document.querySelector('#bar [data-g={s}]').click()")
  await g.evaluate(H+".querySelector('[data-p=scout]').click()");await g.wait_for_timeout(200);await g.evaluate("document.querySelector('#ask [data-p=demo]').click()");await g.wait_for_timeout(800);n=await g.evaluate('TOUR.DM.steps.length')
  if how=='mine':await k('mine')
  for i in range(n):
    if how=='watch':await g.wait_for_function(f'TOUR.DM.i=={i}',timeout=30000);await g.wait_for_function("getComputedStyle(document.querySelector('#lite')).opacity=='1'",timeout=9000);await g.wait_for_timeout(620)
    else:hold(await g.evaluate('TOUR.DM.i')==i,f"{name} step {i} is {await g.evaluate('TOUR.DM.i')}")
    q=await g.evaluate(IN);hold(not q['over'] and not q['out'],f'{name} step {i+1} hidden {q}')
    if OUT:await g.screenshot(path=f'{OUT}/{name}-{i+1}.png')
    if how=='mine' and i<n-1:
      if await g.evaluate('!!TOUR.DM.steps[TOUR.DM.i].act'):await (g.touchscreen.tap if ctx.get('has_touch') else g.mouse.click)(q['x'],q['y'])
      else:await k('dnext')
      await g.wait_for_timeout(1500)
  hold(await g.evaluate("TOUR.DM.end&&TOUR.W.beans=='in'"),name+' beans not in at the end')
  if how=='watch':
    await k('again');await g.wait_for_timeout(900);await k('hold');i=await g.evaluate('TOUR.DM.i');await g.wait_for_timeout(5000);hold(await g.evaluate('TOUR.DM.i')==i,name+' pause goes on');await k('hold');await g.wait_for_function('TOUR.DM.i==2',timeout=30000);await k('dback');await g.wait_for_timeout(300);hold(await g.evaluate('TOUR.DM.i')==1,name+' back a step');await k('slow');await k('mine');await g.wait_for_timeout(300)
    if OUT:await g.screenshot(path=f'{OUT}/{name}-mine.png')
    await k('stop')
  else:await k('done')
  await g.wait_for_timeout(500);hold(await g.evaluate("TOUR.W.beans=='gap'&&!TOUR.DM.on"),name+' left beans behind');hold(not err,name+str(err[:2]));await c.close()
async def keys(b,name,ctx):
  c=await b.new_context(**ctx);g=await c.new_page();await g.goto(F);await g.wait_for_function('window.ready==1');k=lambda s:g.evaluate(f"document.querySelector('#bar [data-g={s}]').click()")
  await g.evaluate("(()=>{const r=document.querySelector('#pg').shadowRoot;r.querySelector('[data-p=\"tick:2\"]').click()})()");await g.wait_for_timeout(1200);real=await g.evaluate('JSON.stringify(TOUR.W)');hold(await g.evaluate('TOUR.W.done.length')==1,'a tick before the tour')
  await g.evaluate("document.querySelector('#pg').shadowRoot.querySelector('[data-p=start]').click()");await g.wait_for_timeout(700)
  sz=await g.evaluate("[...document.querySelectorAll('#bar button')].map(e=>[e.textContent,e.offsetWidth,e.offsetHeight])");print(name,sz)
  if ctx['viewport']['width']<700:hold(all(w>=48 and h>=56 for _,w,h in sz),name+' small keys')
  await k('next');await g.wait_for_timeout(1500);hold(await g.evaluate('TOUR.T.i')==1,name+' next');await k('back');await g.wait_for_timeout(500);hold(await g.evaluate('TOUR.T.i')==0,name+' back')
  await k('skip');await g.wait_for_timeout(600);hold(await g.evaluate('TOUR.T.i')==2,name+' skip');
  if OUT:await g.screenshot(path=f'{OUT}/{name}-skipped.png')
  await g.keyboard.press('Escape');await g.wait_for_timeout(600);hold(await g.evaluate('JSON.stringify(TOUR.W)')==real,name+' the farm is not as he left it')
  if OUT:await g.screenshot(path=f'{OUT}/{name}-stopped.png')
  await g.evaluate("document.querySelector('#pg').shadowRoot.querySelector('[data-p=start]').click()");await g.wait_for_timeout(700);hold(await g.evaluate('TOUR.T.i')==2,name+' go on');
  
  for say,want in(("What’s that for?","find a bed without"),("Show me again","one more time")):
    await g.evaluate("document.querySelector('#bar [data-g=talk]').click()");await g.evaluate(f"[...document.querySelectorAll('#say button')].find(b=>b.textContent=='{say}').click()");await g.wait_for_timeout(150);hold(want in await g.evaluate("document.querySelector('#live').textContent"),name+' heard '+say)
  await k('quiet');await g.wait_for_timeout(200);q="document.querySelector('#bar .g-q').getAttribute('aria-pressed')";hold(await g.evaluate(q)=='true'and not await g.evaluate("!!document.querySelector('#bar .say')"),name+' not silent')
  if OUT:await g.screenshot(path=f'{OUT}/{name}-quiet-tour.png')
  await k('next');await g.wait_for_timeout(900);hold(await g.evaluate(q)=='true'and not await g.evaluate("!!document.querySelector('#bar .say')"),name+' speaks again by herself')
  await k('stop');await g.wait_for_timeout(300);hold(not await g.evaluate("/Want a look|You stopped/.test(document.querySelector('#pg').shadowRoot.textContent)"),name+' offers while silent')
  if OUT:await g.screenshot(path=f'{OUT}/{name}-quiet.png')
  H="(document.body.classList.contains('l')?document.querySelector('#navT').shadowRoot:document.querySelector('#hd'))"
  await g.evaluate(H+".querySelector('[data-p=scout]').click()");await g.wait_for_timeout(300);await g.evaluate("document.querySelector('#ask [data-p=ask]').click()");hold(await g.evaluate("/May 31/.test(document.querySelector('#ask').textContent)"),name+' silent, she must answer')
  if OUT:await g.screenshot(path=f'{OUT}/{name}-quiet-answer.png')
  await g.evaluate(H+".querySelector('[data-p=quiet]').click()");await g.wait_for_timeout(300);hold(await g.evaluate("/You stopped/.test(document.querySelector('#pg').shadowRoot.textContent)"),name+' does not come back')
  await g.evaluate("(()=>{const n=document.querySelector(document.body.classList.contains('l')?'#navT':'#navB').shadowRoot;n.querySelector('[data-p=hub]').click()})()");await g.wait_for_timeout(300);await g.evaluate("document.querySelector('[data-p=\"ch:1\"]').click()");await g.wait_for_timeout(200)
  if OUT:await g.screenshot(path=f'{OUT}/{name}-hub.png')
  await c.close()
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    L={'viewport':{'width':1707,'height':886}};H={'viewport':{'width':390,'height':844},'has_touch':True,'is_mobile':True,'device_scale_factor':2}
    await walk(b,'lap',L,'mouse');await walk(b,'phone',H,'touch')
    if '-q' not in sys.argv:
      await walk(b,'lap-key',L,'key');await walk(b,'lap-next',{**L,'reduced_motion':'reduce'},'next');await walk(b,'phone-next',H,'next');await walk(b,'phone-small',{**H,'viewport':{'width':360,'height':640}},'touch');await walk(b,'phone-large',{**H,'viewport':{'width':430,'height':932}},'touch');await walk(b,'lap-small',{'viewport':{'width':1280,'height':680}},'mouse')
    await job(b,'job-lap',L,'watch');await job(b,'job-phone',H,'watch');await job(b,'mine-lap',L,'mine');await job(b,'mine-phone',H,'mine');await job(b,'job-lap-still',{**L,'reduced_motion':'reduce'},'watch')
    await keys(b,'k-lap',L);await keys(b,'k-phone',H);await b.close()
  print(ok,'held,',len(bad),'did not')
asyncio.run(m())

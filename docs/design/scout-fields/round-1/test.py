"""python3 test.py: presses fields-3-press-it.html in Chrome with a mouse, a finger and the keyboard, and says what failed. Pictures go to the folder given, if any."""
import asyncio,os,sys
from playwright.async_api import async_playwright
U='file://'+os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'fields-3-press-it.html'));O=sys.argv[1] if len(sys.argv)>1 else None
bad=[];n=0
def ok(t,c,x=''):
  global n;n+=1
  if not c:bad.append(t);print('FAILED',t,x)
async def m():
 async with async_playwright() as p:
  b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);net=[]
  async def new(**k):
    c=await b.new_context(**k);g=await c.new_page();g.on('pageerror',lambda e:bad.append('error '+str(e)));g.on('request',lambda r:net.append(r.url) if not r.url.startswith(('file:','data:')) else None);await g.goto(U);await g.wait_for_timeout(1200);return g
  S=lambda g,q,k:g.evaluate(f"pages.{q}.S['{k}']");F=lambda k,r='.dw':f'{r} .sf[data-k={k}]';bar=lambda g,r='.dw .foot':g.inner_text(r);val=lambda g,k,r='.dw':g.input_value(F(k,r)+' input')
  shot=lambda g,x:g.screenshot(path=f'{O}/{x}.png') if O else asyncio.sleep(0)
  # the mouse
  g=await new(viewport={'width':1707,'height':842});ok('four arrive',(await S(g,'lap','drip'))['s']=='pencil' and 'fill 4' in await bar(g));ok('a pale figure is no value',await val(g,'drip')=='')
  box=await g.locator(F('drip')).bounding_box();await g.click(F('drip'));ok('one press takes it',await val(g,'drip')=='4' and (await S(g,'lap','drip'))['s']=='ink');await g.wait_for_timeout(400)
  b2=await g.locator(F('drip')).bounding_box();ok('nothing moves',box==b2,(box,b2));await g.keyboard.type('3');await g.keyboard.press('Enter');ok('typing right after replaces it',await val(g,'drip')=='3','now '+await val(g,'drip'));ok('his figure',(await S(g,'lap','drip')).get('by')=='you')
  await g.click('.dw [data-a=undo]');ok('Undo',(await S(g,'lap','drip'))['v'] in('4',''),await S(g,'lap','drip'))
  await g.click('[data-t=again]');await g.wait_for_timeout(1100);await g.click('.dw [data-a=keep]');await g.wait_for_timeout(60)
  for k in('drip','tray','from'):ok('keep '+k,(await S(g,'lap',k))['s']=='ink')
  ok('what changes sales is left out',(await S(g,'lap','end'))['s']=='pencil');await g.wait_for_timeout(500);await shot(g,'kept')
  h=await g.locator('.dw .foot .sb1').bounding_box();await g.click('.dw [data-a=look]');ok('it says what it does','36 days' in await bar(g));await g.wait_for_timeout(250);h2=await g.locator('.dw .foot .sb1').bounding_box();ok('the line keeps its height',abs(h['height']-h2['height'])<1,(h,h2));await shot(g,'ask');await g.click('.dw [data-a=keep1]');ok('and then is kept',await val(g,'end')=='to Nov 25');await g.click('.dw [data-a=undo]');ok('undone alone',(await S(g,'lap','end'))['s']=='pencil' and await val(g,'drip')=='4')
  await g.click('[data-t=again]');await g.wait_for_timeout(1100);await g.click('.dw [data-a=keep]');await g.click('.dw [data-a=undo]');await g.wait_for_timeout(400);ok('one Undo for the lot',all([(await S(g,'lap',k))['s']=='pencil' for k in('drip','tray','from')]))
  await g.fill(F('inrow')+' input','180');await g.keyboard.press('Enter');ok('180 is noticed',(await S(g,'lap','inrow'))['s']=='wrong');ok('and not changed',await val(g,'inrow')=='180');await g.wait_for_timeout(400);await shot(g,'wrong');await g.click('.dw [data-a^=fix]');ok('Use 16',await val(g,'inrow')=='16')
  await g.fill(F('inrow')+' input','180');await g.keyboard.press('Enter');await g.click('.dw [data-a^=leave]');ok('Leave 180',await val(g,'inrow')=='180' and (await S(g,'lap','inrow'))['s']=='ink')
  await g.click('[data-t=again]');await g.wait_for_timeout(1100);await g.click('.dw [data-a=talk]');await g.wait_for_timeout(1500);await shot(g,'voice');await g.wait_for_timeout(1100);ok('by voice',await val(g,'drip')=='4' and (await S(g,'lap','drip')).get('by')=='said')
  await g.click('[data-t=type]');await g.wait_for_timeout(1200);ok('strip: type over',await val(g,'drip')=='3',await val(g,'drip'));await g.click('[data-t=bad]');await g.wait_for_timeout(1500);ok('strip: 180',(await S(g,'lap','inrow'))['s']=='wrong')
  # press and type in the middle of a movement
  await g.click('[data-t=again]');await g.wait_for_timeout(480);await g.click(F('drip'),timeout=2000);ok('a press while it arrives',await val(g,'drip')=='4');await g.keyboard.type('5');ok('a key while it settles',await val(g,'drip')=='5')
  # refusing
  for k,how in(('drip','×'),('tray','Escape'),('from','Delete')):
    await g.click('[data-t=again]');await g.wait_for_timeout(1300);b0=await g.locator(F(k)).bounding_box()
    if how=='×':
      z=await g.locator(F(k)+' .xx').evaluate("e=>[e.offsetWidth,e.offsetHeight]");ok('× is 32 or more',z[0]>=32 and z[1]>=32,z);await g.click(F(k)+' .xx')
    else:await g.focus(F(k)+' input');await g.keyboard.press(how)
    ok(how+' refuses',(await S(g,'lap',k))['s']=='none' and await val(g,k)=='');ok('ready to type after '+how,await g.evaluate("document.activeElement.closest('.sf').dataset.k")==k);await g.wait_for_timeout(500);ok('nothing moves after '+how,b0==await g.locator(F(k)).bounding_box());ok('nothing of it is left',await g.evaluate("k=>pages.lap.f(k).querySelector('.fg').textContent",k)=='')
    if how=='×':await shot(g,'refused')
    ok('no question why','Undo' in await bar(g) and '?' not in await bar(g),await bar(g));await g.evaluate("pages.lap.arrive()");ok('not offered again',(await S(g,'lap',k))['s']=='none')
    await g.click('.dw [data-a=undo]');ok('Undo brings it back',(await S(g,'lap',k))['s']=='pencil')
  await g.click(F('drip')+' .xx');await g.keyboard.type('3');await g.keyboard.press('Enter');ok('refuse, then type',await val(g,'drip')=='3')
  await g.click('[data-t=again]');await g.wait_for_timeout(1300);z=await g.evaluate("[...document.querySelectorAll('.dw .pr .kb')].map(e=>[e.offsetWidth,e.offsetHeight])");ok('None of these is as large as Keep',z[0]==z[1],z);await g.click('.dw [data-a=none]');ok('None clears all',(await g.evaluate("pages.lap.offers().length"))==0 and await val(g,'end')=='to Dec 31');await g.click('.dw [data-a=undo]');ok('one Undo for all',(await g.evaluate("pages.lap.offers().length"))==4)
  await g.click(F('end')+' .xx');ok('the last picking is refused in one press',await val(g,'end')=='to Dec 31');await g.click('.dw [data-a=undo]')
  await g.click('.dw [data-a=none]');await g.mouse.move(700,80);await g.evaluate("document.activeElement.blur()");await g.wait_for_timeout(8600);ok('Undo goes after a few seconds','Undo' not in await bar(g),await bar(g))
  await g.click('[data-t=again]');await g.wait_for_timeout(1100);await g.click('[data-t=no]');await g.wait_for_timeout(1500);await shot(g,'voice-no');await g.wait_for_timeout(700);ok('“No” by voice',(await S(g,'lap','drip')).get('no')==1,await S(g,'lap','drip'))
  # how long, and does anything loop
  await g.click('[data-t=again]');await g.wait_for_timeout(1300);d=await g.evaluate("()=>{pages.lap.take(['drip','tray','from']);return Math.max(...document.getAnimations().map(a=>a.effect.getComputedTiming().endTime))}");ok('three taken within 520 ms',d<=520,d);print('Keep 3 takes',d,'ms');await g.wait_for_timeout(700);ok('nothing loops',await g.evaluate('document.getAnimations().length')==0)
  await g.click('[data-t=undo]');await g.wait_for_timeout(500);d=await g.evaluate("()=>{pages.lap.reset(0);pages.lap.arrive();return Math.max(...document.getAnimations().map(a=>a.effect.getComputedTiming().endTime))}");ok('four arrive within 600 ms',d<=600,d);print('four arrive in',d,'ms')
  # the figure keeps its place and its width from thin to bold
  await g.click('[data-t=again]');await g.wait_for_timeout(1300)
  for k in('drip','from'):
    w=await g.evaluate("k=>{const f=pages.lap.f(k).querySelector('.fg'),R=()=>{const r=document.createRange();r.selectNodeContents(f);const b=r.getBoundingClientRect();return[b.left,b.width]},a=[R()];pages.lap.take([k]);const A=pages.lap.f(k).getAnimations({subtree:true});A.forEach(x=>x.pause());for(const t of[0,90,180,300,440]){A.forEach(x=>x.currentTime=t);a.push(R())}A.forEach(x=>x.finish());return a}",k);ok('no jump in '+k,max(x[0] for x in w)-min(x[0] for x in w)<.3 and max(x[1] for x in w)-min(x[1] for x in w)<.6,w)
  b0=await g.locator(F('tray')).bounding_box();await g.mouse.move(b0['x']+30,b0['y']+9);await g.mouse.down();c=await g.evaluate("getComputedStyle(document.querySelector('.dw .sf[data-k=tray] .fl')).backgroundColor");ok('the press shows at once',c=='rgb(198, 224, 209)',c);await g.mouse.up();ok('and is taken',await val(g,'tray')=='50')
  ok('no dash anywhere',await g.evaluate("![...document.querySelectorAll('.dw *,.ph1 *')].some(e=>{const s=getComputedStyle(e);return s.strokeDasharray!='none'||/dash|dott/.test(s.borderStyle)})"))
  # the keyboard
  await g.click('[data-t=again]');await g.wait_for_timeout(1100);await g.focus(F('inrow')+' input');await g.keyboard.press('Tab');ok('Tab goes to the next field',await g.evaluate("document.activeElement.getAttribute('aria-label')")=='Drip lines');await g.keyboard.press('Tab');ok('Tab takes nothing',(await S(g,'lap','drip'))['s']=='pencil');await g.keyboard.press('Shift+Tab');await shot(g,'focus');await g.keyboard.press('Enter');ok('Enter takes it',await val(g,'drip')=='4');await g.keyboard.press('Escape');ok('Esc gives it back',(await S(g,'lap','drip'))['s']=='pencil');await g.keyboard.type('2');ok('typing replaces it',await val(g,'drip')=='2');await g.keyboard.press('Escape');ok('Esc takes back typing',(await S(g,'lap','drip'))['s']=='pencil')
  await g.keyboard.type('2');await g.keyboard.press('Backspace');await g.keyboard.press('Tab');await g.wait_for_timeout(60);ok('emptied by hand, it stays empty',(await S(g,'lap','drip'))['s']=='none')
  await g.focus(F('end')+' input');await g.keyboard.press('Enter');await g.wait_for_timeout(80);ok('Enter on the last picking asks first','36 days' in await bar(g));ok('its key has the focus',await g.evaluate("document.activeElement.dataset.a")=='keep1');await g.keyboard.press('Enter');ok('second Enter keeps it',await val(g,'end')=='to Nov 25')
  # a finger, on a real phone's width
  g=await new(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,device_scale_factor=2);R='.ph1';await shot(g,'phone');ok('only the phone',await g.evaluate("getComputedStyle(document.querySelector('.lapw')).display")=='none')
  x=await g.locator(F('y',R)+' .xx').bounding_box();ok('× is 48 or more for a thumb',x['width']>=48 and x['height']>=48,x);await g.touchscreen.tap(x['x']-6,x['y']+30);ok('between the two nothing happens',(await S(g,'pho','y'))['s']=='pencil')
  y=await g.locator(F('k',R)+' .xx').bounding_box();ok('8 px to the next ×',y['y']-x['y']-x['height']>=8,(x,y));await g.tap(F('k',R)+' .xx');ok('× by thumb',(await S(g,'pho','k'))['s']=='none');ok('no keyboard after ×',await g.evaluate("document.activeElement.tagName")!='INPUT');await g.wait_for_timeout(500);await shot(g,'phone-refused');t=await bar(g,R+' .dk');ok('the pair names what is left','1 more: Year' in t and 'Leave 2026' in t and 'Keep 2026' in t,t);await g.tap(R+' [data-a=undo]')
  await g.tap(R+' .fr[data-r=y] .lb');ok('the row takes it',await val(g,'y',R)=='2026');ok('no keyboard jumps up',await g.evaluate("document.activeElement.tagName")!='INPUT');await g.wait_for_timeout(400);await g.tap(F('y',R));ok('a second press opens it to type',await g.evaluate("document.activeElement.tagName")=='INPUT')
  await g.tap(R+' [data-a=undo]');ok('Undo by thumb',(await S(g,'pho','y'))['s']=='pencil');await g.tap(R+' [data-a=keep]');ok('Keep 2',await val(g,'k',R)=='Fridge B');await g.wait_for_timeout(400);await g.tap(F('n',R));await g.keyboard.type('14000');await g.keyboard.press('Enter');ok('14,000 of 5,600',(await S(g,'pho','n'))['s']=='wrong');await g.wait_for_timeout(300);await shot(g,'phone-wrong')
  z=await g.evaluate("""()=>{const o=[],a=[...document.querySelectorAll('.ph1 .kb,.ph1 .fr,.bk1,.nb1 span')].map(e=>[e,e.getBoundingClientRect()]);a.forEach(([e,r])=>{if(r.width<48||r.height<48)o.push(e.textContent+' '+r.width+'x'+r.height)});const k=[...document.querySelectorAll('.ph1 .kb')].map(e=>e.getBoundingClientRect());for(let i=1;i<k.length;i++)if(k[i].left-k[i-1].right<11.5)o.push('keys close');return o}""");ok('48 px and 12 between keys',not z,z);await g.tap(R+' [data-a^=fix]');ok('Use 1,400',await val(g,'n',R)=='1,400')
  for w in(320,412):
    g=await new(viewport={'width':w,'height':700},has_touch=True,is_mobile=True);ok(f'{w} wide: nothing spills',await g.evaluate("[...document.querySelectorAll('.ph1 .fr,.ph1 .kb,.ph1 .sf,.strip .r')].every(e=>e.getBoundingClientRect().right<=innerWidth+.5)"));await shot(g,f'phone-{w}')
  g=await new(viewport={'width':1366,'height':700});ok('1366 fits',await g.evaluate("(()=>{const r=document.querySelector('.ph1').getBoundingClientRect(),q=document.querySelector('.lapw').getBoundingClientRect();return r.right<=innerWidth&&r.bottom<=innerHeight+1&&q.left>=0})()"))
  # reduced motion
  g=await new(viewport={'width':1707,'height':842},reduced_motion='reduce');await g.click('.dw [data-a=keep]');ok('reduced motion: nothing moves',await g.evaluate('document.getAnimations().length')==0 and await val(g,'drip')=='4')
  # the settling, frame by frame
  if O:
    g=await new(viewport={'width':1707,'height':842},device_scale_factor=2);
    for t,js in(('refuse',"pages.lap.refuse(['drip','tray','from'])"),('take',"pages.lap.reset(0);pages.lap.arrive();document.getAnimations().forEach(a=>a.finish());pages.lap.take(['drip','tray','from'])"),('back',"pages.lap.undo()"),('arrive',"pages.lap.reset(0);pages.lap.arrive()")):
      await g.wait_for_timeout(600);await g.evaluate(js+";document.getAnimations().forEach(a=>a.pause())")
      for q in(0,60,120,200,300,420):
        await g.evaluate(f"document.getAnimations().forEach(a=>a.currentTime={q})");await g.screenshot(path=f'{O}/{t}-{q}.png',clip={'x':220,'y':355,'width':520,'height':300})
      await g.evaluate("document.getAnimations().forEach(a=>a.finish())")
  ok('asks the network for nothing',not net,net);await b.close();print(f'{n-len([x for x in bad if not x.startswith("error")])} of {n} passed',bad)
asyncio.run(m())

"""python3 mix/test.py [folder]: presses through the mix on laptop and phone, times the drawer, keeps pictures."""
import asyncio,sys,os
from playwright.async_api import async_playwright
O=sys.argv[1] if len(sys.argv)>1 else '/tmp/fresh/m';os.makedirs(O,exist_ok=True);P='file://'+os.path.abspath(os.path.dirname(os.path.abspath(__file__))+'/../fresh-2-press-it.html');bad=0
def ok(n,c):
  global bad;bad+=not c;print('ok  ' if c else 'FAIL',n)
DR="q=>new Promise(r=>{const s=document.querySelector('.sh'),t0=performance.now();document.querySelector(q).click();const f=[];let l=t0;const k=t=>{f.push(t-l);l=t;const m=new DOMMatrix(getComputedStyle(s).transform);Math.abs(m.e)+Math.abs(m.f)<1&&f.length>2?r([Math.round(t-t0),Math.round(Math.max(...f)*10)/10]):t-t0>1500?r([9999,0]):requestAnimationFrame(k)};requestAnimationFrame(k)})"
FR="q=>new Promise(r=>{const f=[];let l=performance.now(),t0=l;document.querySelector(q).click();const k=t=>{f.push(t-l);l=t;t-t0<900?requestAnimationFrame(k):r(f.sort((a,b)=>a-b))};requestAnimationFrame(k)})"
SM="()=>{const o=[];document.querySelectorAll('button').forEach(b=>{const r=b.getBoundingClientRect(),v=b.checkVisibility({visibilityProperty:true,opacityProperty:true});if(!v||!r.width||r.bottom<0||r.top>innerHeight||b.closest('.sh')&&!document.querySelector('.open')||b.closest('.page.off')||b.closest('.say:not(.up)'))return;if(r.height<48&&!b.closest('.mon')&&!b.matches('.gd'))o.push(b.textContent.trim().slice(0,20)+' '+Math.round(r.height))});const w=document.createTreeWalker(document.querySelector('.P'),4);while(w.nextNode()){const t=w.currentNode;if(!t.data.trim())continue;const e=t.parentElement,z=parseFloat(getComputedStyle(e).fontSize);if(z<13&&!e.closest('svg'))o.push('small '+z+' '+t.data.slice(0,20));const q=document.createRange();q.selectNodeContents(t);const r=q.getBoundingClientRect();if(e.checkVisibility({visibilityProperty:true,opacityProperty:true})&&!e.closest('.off')&&r.right>innerWidth+1)o.push('off the side: '+t.data.slice(0,24))}return[...new Set(o)]}"
async def go():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    async def page(w,h,m,sc):
      c=await b.new_context(viewport={'width':w,'height':h},device_scale_factor=sc,is_mobile=m,has_touch=m,screen={'width':w,'height':h});g=await c.new_page();g.er=[];g.on('pageerror',lambda e:g.er.append(str(e)));await g.goto(P);await g.wait_for_function('window.ready',timeout=40000);await g.wait_for_timeout(500);return g
    W=lambda g,t=900:g.wait_for_timeout(t);C=lambda g,q:g.locator(q).first.click()
    g=await page(1707,842,False,1.3);s=lambda n:g.screenshot(path=f'{O}/l-{n}.png');T=lambda q:g.locator(q).first.inner_text()
    await s('today');r=await g.evaluate(DR,'.tg[data-job=cuke]');ok(f'drawer in {r[0]} ms, longest frame {r[1]}',r[0]<=430);await W(g);await s('cuke')
    await C(g,'[data-by="1"]');await W(g,400);ok('25 lb','25' in await T('[data-act=yes]'));await C(g,'[data-act=yes]');await W(g);await s('picked');ok('7 jobs','7 jobs' in await T('#colT'));ok('label gone',await g.evaluate("document.querySelector('.tg[data-job=cuke]').classList.contains('gone')"))
    await C(g,'.say button');await W(g);ok('undo','8 jobs' in await T('#colT'))
    await C(g,'[data-act=list]');await W(g);await s('list');await C(g,'.sh [data-job=let]');await W(g);await s('let');await C(g,'[data-act=off]');await W(g);ok('put off','7 jobs' in await T('#colT'));await C(g,'.say button');await W(g)
    await C(g,'[data-act=doors]');await W(g);ok('next is water',await g.locator('[data-now=water]').count()==1);await s('water');await C(g,'[data-act=wet]');await W(g);await s('late');ok('then the late one',await g.locator('[data-now=pull]').count()==1)
    await C(g,'[data-nav=Map]');await W(g,1200);await s('map');await C(g,'[data-gar="2"]');await W(g);await s('garden');await C(g,'[data-bed=b18]');await W(g);await s('bed');ok('17 days','17' in await T('#num'));await g.keyboard.press('Escape');await W(g,500);await g.keyboard.press('Escape');await W(g,700);ok('back to the farm',await g.locator('.laid.on').count()==0)
    await C(g,'[data-act=lit]');await W(g);await s('open');await C(g,'[data-act=lit]');await C(g,'[data-mon="6"]');await W(g);ok('October','October 1' in await T('#colM'));await s('oct');await C(g,'[data-gar="17"]');await W(g);await s('towers');await C(g,'[data-act=whole]');await W(g)
    await C(g,'[data-nav=Harvest]');await W(g);await s('harvest');await C(g,'[data-wk="1"]');await W(g,500);ok('week moves','July 12' in await T('#harv h1'));await C(g,'[data-nav=Today]');await W(g)
    for q in('[data-nav=Map]','[data-nav=Harvest]','[data-nav=Today]'):
      f=await g.evaluate(FR,q);print('    ',q,'frames',len(f),'median',round(f[len(f)//2],1),'worst',round(f[-1],1));await W(g,500)
    for k in('pull','kale','let','cuke','tom','set','sow','thr'):
      await C(g,f'.tg[data-job={k}]');await W(g,480);await C(g,'[data-act=yes]');await W(g,750)
    await W(g,300);ok('all done','All done' in await T('#colT'));await s('done');ok('no errors '+str(g.er),not g.er);await g.context.close()
    g=await page(390,844,True,2);s=lambda n:g.screenshot(path=f'{O}/p-{n}.png');T=lambda q:g.locator(q).first.inner_text()
    async def chk(n):
      l=await g.evaluate(SM);ok(n+' sizes '+'; '.join(l),not l)
    await s('today');await chk('today');r=await g.evaluate(DR,'.r[data-job=cuke]');ok(f'phone drawer in {r[0]} ms, longest frame {r[1]}',r[0]<=430);await W(g);await s('cuke');await chk('drawer');await C(g,'[data-act=yes]');await W(g,1400);await s('picked');ok('47 behind',(await T('#beh'))=='47');await C(g,'.say button');await W(g);ok('undo',(await T('#beh'))=='67')
    await C(g,'[data-act=dsheet]');await W(g);await s('doors');await C(g,'.sh [data-act=doors]');await W(g,1300);await C(g,'[data-act=wet]');await W(g);await s('after')
    await C(g,'[data-nav=Map]');await W(g);await s('map');await chk('map');await C(g,'.gr[data-gar="2"]');await W(g);await s('garden');await chk('garden');await C(g,'[data-bed=b18]');await W(g);await s('bed');await chk('bed');await C(g,'.sh .K[data-act=close]');await W(g,600);await C(g,'[data-act=whole]');await W(g,600);await C(g,'#pgM [data-mon="6"]');await W(g);await s('oct');await C(g,'[data-nav=Harvest]');await W(g);await s('harvest');await chk('harvest');ok('no errors '+str(g.er),not g.er)
    await b.close();print('failed',bad)
asyncio.run(go())

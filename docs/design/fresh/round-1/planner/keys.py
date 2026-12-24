"""python3 planner/keys.py laptop|phone: presses every key that shows, on every page and in every drawer it opens, and lists the ones that change nothing."""
import asyncio,sys,os
from playwright.async_api import async_playwright
P='file://'+os.path.abspath(os.path.dirname(os.path.abspath(__file__))+'/../planner-press-it.html');ph='phone' in sys.argv
JS=r"""async()=>{const wait=t=>new Promise(r=>setTimeout(r,t)),out=[],seen=new Set();let n=0;
const sig=()=>[R.className,S.pg,S.D,S.gar,S.open,S.hv,S.kin,S.near,S.lit,S.play,S.quiet,S.who,!!S.hold,S.mv,DK&&DK.mode,S.pr,S.n,ZM.join(),SAY.classList.contains('up')?SAY.textContent:'',$$('.band.up').length,SH.textContent.length,JSON.stringify(S.got),S.un.length,VV().tgt.s.toFixed(3)].join('|');
const vis=e=>{const r=e.getBoundingClientRect();return e.checkVisibility({visibilityProperty:true,opacityProperty:true})&&!e.closest('[inert]')&&!e.closest('.off')&&r.width>0&&r.left<innerWidth&&r.right>0&&!(e.closest('.say')&&!SAY.classList.contains('up'))&&!(e.closest('.sh')&&S.open==null)&&!(e.closest('.hold')&&!S.hold)&&!e.closest('[hidden]')&&getComputedStyle(e).pointerEvents!='none'};
const hit=e=>{if(e.dataset.a){const r=e.getBoundingClientRect(),o={bubbles:true,clientX:r.left+r.width/2,clientY:r.top+r.height/2,pointerId:1};e.dispatchEvent(new PointerEvent('pointerdown',o));e.dispatchEvent(new PointerEvent('pointerup',o))}e.click()};
const id=e=>Object.entries(e.dataset).map(x=>x.join('=')).join(' ')||e.textContent.trim();
const base=async pg=>{for(let i=0;i<40&&S.un.length;i++)ACT.undo();if(VV().playing)VV().stop();S.hold=null;S.mv=null;if(DK&&DK.mode)DK.back();holdDraw();shut();S.quiet=0;scout();S.kin='all';S.got={};S.lit=0;VP&&(VP.lit=null);S.near=0;S.gar=PHN?2:null;S.D=188;S.hv='sheet';S.pg='t';show();pg();SAY.classList.remove('up');$$('.band').forEach(b=>b.classList.remove('up'));await wait(25)};
const go=(p,x)=>()=>{S.pg=p;x&&x();show()};
const PGS={Today:go('t'),Map:go('m'),'Map, a garden':go('m',()=>{S.gar=2;S.near=1}),Timeline:go('l',()=>S.gar=1),Nursery:go('n'),'Nursery, October':go('n',()=>S.D=273),Houses:go('f'),Harvest:go('h'),Orders:go('h',()=>S.hv='orders'),Inventory:go('h',()=>S.hv='stock'),Invoices:go('h',()=>S.hv='bills'),Forecast:go('h',()=>S.hv='fore'),Crops:go('c'),...(PHN?{More:go('o')}:{})};
for(const[nm,pg]of Object.entries(PGS)){await base(pg);const K=[...new Set($$('button').filter(e=>vis(e)&&!e.disabled&&!e.closest('.sh')).map(id))];
 for(const k of K){const f=()=>$$('button').find(e=>id(e)==k&&vis(e)&&!e.closest('.sh'));await base(pg);let e=f();if(!e)continue;const a=sig();hit(e);n++;await wait(30);if(DK&&/data|^a=/.test(k)&&0)await wait(1);let b=sig();if(a==b){await wait(260);b=sig()}if(a==b)out.push(nm+': '+(e.textContent.trim().slice(0,30)||e.getAttribute('aria-label'))+' ['+k+']'+(e.classList.contains('on')?' (the one that is on)':''));
  if(S.open!=null){const key=String(S.open).replace(/\d+$/,'').replace(/^c:.*/,'c:').replace(/^bed.*/,'bed'+(plantsAt(String(S.open).slice(3),S.D).length?1:0));if(seen.has(key))continue;seen.add(key);const D=[...new Set($$('button',SH).filter(e=>!e.disabled).map(id))];for(const d of D){await base(pg);const e0=f();if(!e0)break;hit(e0);await wait(30);const g=$$('button',SH).find(e=>id(e)==d);if(!g)continue;SAY.classList.remove('up');const x=sig();hit(g);n++;await wait(40);let y=sig();if(x==y){await wait(300);y=sig()}if(x==y)out.push(nm+' > drawer '+key+': '+(g.textContent.trim().slice(0,30)||g.getAttribute('aria-label'))+' ['+d+']')}}}}
return[n,out]}"""
async def go():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);w,h=(390,844) if ph else (1707,842)
    c=await b.new_context(viewport={'width':w,'height':h},is_mobile=ph,has_touch=ph,screen={'width':w,'height':h},reduced_motion='reduce');g=await c.new_page();er=[];g.on('pageerror',lambda e:er.append(str(e)));await g.goto(P);await g.wait_for_function('window.ready',timeout=60000)
    n,o=await g.evaluate(JS);print('phone' if ph else 'laptop',n,'presses;',len(o),'changed nothing');print('\n'.join(o));print('errors',er[:5]);await b.close()
asyncio.run(go())

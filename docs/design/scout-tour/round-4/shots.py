"""python3 shots.py: every picture on the board, from the real pages, into shots/."""
import sys,os,asyncio,json
H=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,H)
import frame
from playwright.async_api import async_playwright
from PIL import Image
import numpy as np
r=lambda f:open(H+'/'+f,encoding='utf8').read()
W='/tmp/w/';os.makedirs(W,exist_ok=True);os.makedirs(H+'/shots',exist_ok=True)
S=H+'/shots/'
CASES=[('ring',"document.querySelectorAll('.lists4 .ring')[1]",9,99,(0,262,424,300)),('panel',"document.querySelector('[data-id=pick]')",0,None,(1268,236,424,300)),('key',"document.querySelectorAll('.hd1 .k')[0]",0,None,(980,20,424,300)),('photo','{x:158,y:823,w:104,h:80,r:4}',0,8,(24,790,424,300)),('row',"document.querySelector('[data-k=tom]')",0,14,(344,466,424,300))]
def blind(p,q): # deuteranopia, Vienot 1999, linear light
    a=np.asarray(Image.open(p).convert('RGB'))/255.;l=np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4)
    M=np.array([[.29275,.70725,0],[.29275,.70725,0],[-.02234,.02234,1]]);l=np.clip(l@M.T,0,1);o=np.where(l<=.0031308,l*12.92,1.055*l**(1/2.4)-.055);Image.fromarray((o*255).round().astype('uint8')).save(q)
OLDK='''<span class="q"><svg viewBox="0 0 24 24"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500Z" fill="currentColor"/><path d="M15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a7.800 7.800 0 0 1 0 11"/></svg>Quiet</span>'''
PG='''
const T=(sel)=>document.querySelector(sel);
const clear=()=>document.querySelectorAll('.mkl,.tb,.ob,.ftb').forEach(e=>e.remove());
const add=(h,x)=>{const d=document.createElement('div');d.innerHTML=x;[...d.children].forEach(c=>h.append(c))};
const oldBar=(t,p)=>{const k=['Stop','Slower','Back a step','Pause','Your turn'].map((x,i)=>`<span class="k2 ${i==4?'go':''}">${x}</span>`).join(''),hd=`<span class="rg"><span class="hdx" style="width:36px;height:36px">${CR}</span></span>`+`OLDK`;return p?`<div class="ob p"><div class="to">${hd}<p>${t}</p></div><div class="ks">${k}</div></div>`:`<div class="ob l">${hd}<p>${t}</p><div class="ks">${k}</div></div>`};
Object.assign(window,{boxOf,lay,KINDS,clear,add,oldBar,tbar,copyBar,lap4,p1,p2,SOFT,LINE,flight,spring,crest});
'''.replace('OLDK',OLDK)
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':1707,'height':1386});g.on('pageerror',lambda e:print('ERR',e))
    ev=g.evaluate
    async def shot(n,x,y,w,h):await g.screenshot(path=S+n+'.png',clip=dict(x=x,y=y,width=w,height=h))
    async def load(h):
      open(W+'c.html','w').write(h);await g.goto('file://'+W+'c.html');await g.wait_for_timeout(700)
    css=r('mark.css')+'body{margin:0;background:#fbfcfa}.lap{border-radius:0}.lists4{margin-top:0!important}'
    T=frame.today(css,r('mark.js')+r('scene.js')+PG)
    await load(T)
    lap="document.body.innerHTML=copyBar(lap4(1386,{sl:()=>''}))"
    await ev(lap);await g.wait_for_timeout(300)
    # before and now: the same row
    row="[...document.querySelectorAll('.lists4 .jl')][1]"
    frm="{const h=document.querySelector('.lap');h.style.height='842px';h.style.overflow='hidden';}"
    await ev("()=>"+frm)
    await ev(f"()=>{{const h=document.querySelector('.lap'),b=boxOf(h,{row},0,14);b.x+=4;b.w-=8;lay(h,KINDS.old(b));add(h,'<div class=ftb></div>'+oldBar('Can’t get to one today? Press it, then Tomorrow.'))}}");await shot('before-lap',0,0,1707,842)
    L="Can’t get to one today? Press it, <s>then Tomorrow.</s>"
    await ev(f"()=>{{clear();const h=document.querySelector('.lap'),b=boxOf(h,{row},0,14);b.x+=4;b.w-=8;lay(h,SOFT(b));add(h,'<div class=ftb></div>'+tbar('{L}'))}}");await shot('now-lap',0,0,1707,842)
    # one flight, in one picture
    await ev("""()=>{clear();const h=document.querySelector('.lap'),a=boxOf(h,document.querySelectorAll('.lists4 .ring')[1],9,99),u=boxOf(h,[...document.querySelectorAll('.bx .ac')].find(e=>/Undo/.test(e.textContent)),2,13),D=flight(a,u);let s=SOFT(a,.6)+SOFT(u);const o=[];for(const q of[.22,.34,.44,.56]){const p=spring(q,6.5),x=a.x+a.w/2+(u.x+u.w/2-a.x-a.w/2)*p,y=a.y+a.h/2+(u.y+u.h/2-a.y-a.h/2)*p;s+=SOFT({x:x-30,y:y-30,w:60,h:60,r:30},1,0,.8);o.push([q*D,x,y])}lay(h,s);window._o=[D,...o];add(h,'<div class=ftb></div>'+tbar('Wrong one? Undo <s>puts it back.</s>'))}""");print('flight',await ev('_o'));await shot('flight',0,0,1707,470)
    # her bar
    for n,x in [('bar-old',"oldBar('Tick a job when it’s done.')"),('bar-now',"tbar('Tick a job when it’s done.')"),('bar-q',"tbar('Tick a job when it’s done.',{q:1})")]:
      await ev(f"()=>{{clear();add(document.querySelector('.lap'),'<div class=ftb></div>'+{x})}}");await shot(n,213,736,1280,106) if 'old' in n else await shot(n,393,742,920,100)
    for k in ['soft','dusk','line']:
      for i,(n,sel,pad,rad,cr) in enumerate(CASES):
        if n=='row':continue
        await ev(lap);await ev(f"()=>{{const h=document.querySelector('.lap');lay(h,KINDS.{k}({sel if n=='photo' else f'boxOf(h,{sel},{pad},{rad or chr(117)+chr(110)+chr(100)+chr(101)+chr(102)+chr(105)+chr(110)+chr(101)+chr(100)})'},{'.62' if k=='line' else 1}))}}");await g.wait_for_timeout(60);await shot(f'{k}-{n}',*cr)
    # the panel, the page moved up so that all of it stands clear of her line (as in the film)
    await ev(lap);await ev("()=>{const h=document.querySelector('.lap'),b=h.querySelector('.bx');[...h.children].forEach(c=>{if(c!=b){c.style.position='relative';c.style.top='-68px'}});h.style.height='842px';document.body.style.background='#e4ebe7';b.style.zIndex=5;add(h,'<div style=\"position:absolute;left:0;right:0;top:0;height:64px;background:var(--sage);z-index:4\"></div>');lay(h,SOFT(boxOf(h,document.querySelector('[data-id=house]'),0,18)));add(h,'<div class=ftb></div>'+tbar('Press a house for its air, water and crop.'))}");await g.wait_for_timeout(100);await shot('panel-lap',0,0,1707,842)
    # phones
    async def phone(n,which,sel,pad,rad,line,o='',old=0,dy=0):
      await ev(f"""()=>{{document.body.innerHTML=`<div style="padding:4px;background:#fbfcfa">${{{which}}}</div>`;const h=document.querySelector('.fr3');h.querySelector('.sl')&&h.querySelector('.sl').remove();const sm=h.querySelector('.tt small');if(sm)sm.textContent='Practice copy';const L=h.querySelector('.ls3');L.style.transform='translateY({-dy}px)';if(L.firstElementChild&&L.firstElementChild.style.height=='8px')L.firstElementChild.remove()}}""");await g.wait_for_timeout(200)
      await ev(f"""()=>{{const h=document.querySelector('.fr3'),b=boxOf(h,{sel},{pad},{rad});lay(h,{'KINDS.old(b)' if old else 'SOFT(b)'});add(h,'<div class=ftb></div>'+{'oldBar' if old else 'tbar'}('{line}',{1 if old else '{p:1'+o+'}'}))}}""");await g.wait_for_timeout(100);await shot(n,1,1,396,850)
    R="h.querySelectorAll('.jo .ring')[1]";J="h.querySelectorAll('.jo')[3]"
    TK='Tick a job when it’s done.'
    await phone('ph-old','p1()',R,9,99,TK,old=1)
    await phone('ph-ring','p1()',R,9,99,TK)
    await phone('ph-row','p1()',J,0,14,'Can’t get to one today? Press it, <s>then Tomorrow.</s>')
    await phone('ph-panel','p2()',"h.querySelector('.hc')",0,18,'Press a house for its air, water and crop.',o=',q:1')
    # Harvest, one row of many
    await load(frame.harvest(css,r('mark.js')+'document.body.innerHTML=pg(PM,"car");Object.assign(window,{boxOf,lay,KINDS})'))
    n,sel,pad,rad,cr=CASES[4]
    for k in ['soft','dusk','line']:
      await ev(f"()=>{{document.querySelectorAll('.mkl').forEach(e=>e.remove());const h=document.querySelector('.fr');const b=boxOf(h,{sel},0,14);b.x+=4;b.w-=10;lay(h,KINDS.{k}(b,{'.62' if k=='line' else 1}))}}");await shot(f'{k}-{n}',*cr)
    await b.close()
asyncio.run(m())
for c in CASES:blind(S+f'soft-{c[0]}.png',S+f'blind-{c[0]}.png')

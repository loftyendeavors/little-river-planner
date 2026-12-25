"""python3 app/contrast.py: every word on the Map against the brightest ground it can lie on, in the page as built. 4.5 to one is the least."""
import asyncio,os,sys
from playwright.async_api import async_playwright
P='file://'+os.path.abspath(os.path.dirname(os.path.abspath(__file__))+'/../The Map - press it.html')
JS="""()=>{const hx=c=>{if(c[0]=='#')return[...px3(c),c.length>7?parseInt(c.slice(7),16)/255:1];const m=c.match(/[\\d.]+/g).map(Number);return[m[0],m[1],m[2],m[3]??1]},ov=(a,b)=>{a=hx(a);const t=a[3];return'#'+[0,1,2].map(i=>Math.round(a[i]*t+hx(b)[i]*(1-t)).toString(16).padStart(2,'0')).join('')},far=LOOK.far2||((a,b)=>{const L=c=>{const[r,g,b]=hx(c).map(v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b};a=L(a);b=L(b);return(Math.max(a,b)+.05)/(Math.min(a,b)+.05)});
 const G=GROUNDS[WEAR.g],al=Math.round(.94*255).toString(16),hi=G.light?ov(G.light+al,G.base):G.base,c=cssOf(WEAR.g),C=LOOK.C,soil=ov(C.soil[0],hi),house=ov(C.house[0],hi),R=[];const q=(n,a,b)=>R.push([+far(a,b).toFixed(2),n,a,b]);
 q('towers: when',C.mut,soil);q('a garden name on the ground',c.gw,hi);q('how many are open',c.gw2,hi);q('months, small words',c.gw3,hi);q('open garden: when',C.lt,hi);q('open garden: lighter words',C.lm,hi);q('open garden: then',C.q1,hi);q('open garden: dates',C.q2,hi);q('open garden: until',C.lg,hi);
 for(const[n,s]of[['garden',soil],['house',house]]){q('a word on the soil, '+n,C.ink,s);q('a small word on the soil, '+n,C.mut,s);q('until, on the soil, '+n,C.gw,s)}
 q('resting: its number',C.nr,LOOK.REST.b);q('resting: its word',C.dn,LOOK.REST.b);for(let t=0;t<=1;t+=.25){const s=LOOK.tone(t,0);q('growing '+t+': name',C.on,s.b);q('growing '+t+': number',C.num,s.b)}const p=LOOK.PICK;q('picking: name',C.onp,p.b);q('picking: number',C.num2,p.b);q('open: number',C.num,LOOK.OPEN.b);
 for(let t=0;t<=1;t+=.1){const s=ramp(t);q('how much '+t.toFixed(1),s.ink,s.a)}return R.sort((a,b)=>a[0]-b[0])}"""
async def m():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);n=0
        for k in ('#g=light','#g=green','#g=duo','#g=earth','#g=loam'):
            g=await b.new_page(viewport={'width':1707,'height':842});await g.goto(P+k);await g.wait_for_function('window.warm',timeout=60000);R=await g.evaluate(JS);await g.close();bad=[r for r in R if r[0]<4.5];n+=len(bad);print(k[3:])
            for r in R[:8]:print(' BAD' if r[0]<4.5 else ' ok ',*r)
            print('',len(R),'pairs,',len(bad),'under 4.5')
        await b.close();sys.exit(1 if n else 0)
asyncio.run(m())

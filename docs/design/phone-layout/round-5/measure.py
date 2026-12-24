"""Measures every screen of a round at 390 x 664 against DESIGN.md's scale. python3 measure.py <page.html>"""
import asyncio,sys,os,json,collections as C
from playwright.async_api import async_playwright
U='file://'+os.path.abspath(sys.argv[1])
JS='''()=>{const R={type:{},corner:{},space:{},press:{},low:[]},add=(o,k,n)=>{(o[k]??=new Set).add(n)};
const lum=c=>{const v=c.map(x=>{x/=255;return x<=.03928?x/12.92:((x+.055)/1.055)**2.4});return .2126*v[0]+.7152*v[1]+.0722*v[2]},rgb=s=>(s.match(/[\\d.]+/g)||[]).map(Number);
const ph=document.querySelector('.phone');
for(const e of ph.querySelectorAll('*')){if(e.closest('svg,.stat,.kb')||e.tagName=='IMG'&&e.classList.contains('kept')||document.querySelector('.walking')&&!document.querySelector('.withbar')&&!e.closest('#walk'))continue;const r=e.getBoundingClientRect();if(!r.width||!r.height)continue;const c=getComputedStyle(e),nm=(e.ariaLabel||e.textContent||e.className).trim().slice(0,24);
 const own=[...e.childNodes].some(n=>n.nodeType==3&&n.textContent.trim())||e.tagName=='INPUT';
 if(own){add(R.type,parseFloat(c.fontSize)+'/'+c.fontWeight,nm);let b=e,bg=null;while(b&&!bg){const k=rgb(getComputedStyle(b).backgroundColor);if(k.length==3||k[3]>.9)bg=k;b=b.parentElement}
  if(bg&&!e.closest(':disabled')&&!e.closest('.map')){const a=lum(rgb(c.color).slice(0,3)),z=lum(bg.slice(0,3)),q=(Math.max(a,z)+.05)/(Math.min(a,z)+.05);if(q<4.5)R.low.push(q.toFixed(1)+' '+nm)}}
 for(const k of ['borderTopLeftRadius','borderBottomRightRadius']){const v=c[k];if(parseFloat(v)>0&&r.width>4)add(R.corner,v.includes('%')?'pill':parseFloat(v)>=Math.min(r.width,r.height)/2-.5&&parseFloat(v)>12?'pill':parseFloat(v),nm)}
 for(const k of ['paddingTop','paddingBottom','paddingLeft','paddingRight','marginTop','marginBottom','marginLeft','marginRight','rowGap','columnGap']){const v=Math.abs(parseFloat(c[k]));if(v>2&&v<=32&&!(k.startsWith('margin')&&c[k]!=e.style[k]&&/auto/.test(c[k])))add(R.space,v,k)
  if(v>2&&v<=32)(R.n??={})[v]=(R.n[v]||0)+1}
 if((e.tagName=='BUTTON'||e.tagName=='INPUT'&&e.type!='range')&&!e.closest('.map')&&!e.matches('.w-r,.w-t,.w-grid button'))add(R.press,Math.round(r.height),nm)}
const s=!document.querySelector('.walking')&&document.querySelector('.scr')||document.querySelector('.under .in');R.len=s?s.scrollHeight/ph.clientHeight:1;
for(const k of ['type','corner','space','press'])for(const q in R[k])R[k][q]=[...R[k][q]];return R}'''
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome');c=await b.new_context(viewport={'width':390,'height':664+52},device_scale_factor=1,has_touch=True,is_mobile=True);pg=await c.new_page();await pg.goto(U);await pg.wait_for_timeout(300);await pg.evaluate('window.STILL=true')
        T={k:C.defaultdict(set) for k in ('type','corner','space','press')};N=C.Counter();low=C.Counter();ln={}
        L=await pg.evaluate('Object.keys(J)')
        for s in L:
            await pg.evaluate(f"jump('{s}')");await pg.wait_for_timeout(60);r=await pg.evaluate(JS);ln[s]=round(r['len'],2);low.update(set(r['low']));N.update({float(k):v for k,v in (r.get('n') or {}).items()})
            for k in T:
                for q,v in r[k].items(): T[k][q]|={x+' ('+s+')' for x in v}
        print(len(L),'screens')
        print('type and weight:',len(T['type']),sorted(T['type'],key=lambda x:[float(y) for y in x.split('/')]))
        ok={'corner':{'4','8','12','20','pill'},'space':{'4','8','12','16','24','32'}}
        for k in ('corner','space'):
            print(k+':',sorted(T[k],key=lambda x:(x=='pill',float(x) if x!='pill' else 0)));off=[q for q in T[k] if q not in ok[k]]
            for q in off: print('   off the scale',q,'x',N.get(float(q)) if k=='space' and q!='pill' else '',sorted(T[k][q])[:4])
        print('pressed heights:',len(T['press']))
        for q in sorted(T['press'],key=int): print('  ',q,len(T['press'][q]),sorted(T['press'][q])[:3] if len(sys.argv)>2 else '')
        print('under 4.5 to 1:',dict(low));print('length in screens:',{k:v for k,v in ln.items() if v>1.02});await b.close()
asyncio.run(main())

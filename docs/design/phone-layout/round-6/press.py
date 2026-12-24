"""Measures everything that can be pressed, on every screen, at 390 and 360 wide, as a finger meets it: its size, and the gap to its neighbors. python3 press.py [all]
The rule: 48 at least; 56 high for main keys and list rows; 8 between two things; 12 between opposite keys (- and +, Undo and Send, Later and Done). Cells that share one frame (a switch, the bar's five places, rows of a list, the seven dates) may touch when they are 48 or more themselves."""
import asyncio,sys,os
from playwright.async_api import async_playwright
H=os.path.dirname(os.path.abspath(__file__))
JS='''()=>{const V=innerHeight,W=innerWidth,out=[],walk=!document.querySelector('#walk').hidden,sheet=document.querySelector('.sheet');const E=[...document.querySelectorAll('.phone button,.phone input,.phone label.w-shot')].filter(e=>{const r=e.getBoundingClientRect(),c=getComputedStyle(e);if(!r.width||e.disabled&&0||e.closest('.kb')||c.pointerEvents=='none')return 0;if(walk&&!e.closest('#walk'))return 0;if(sheet&&!e.closest('.sheet'))return 0;return 1});
const name=e=>(e.ariaLabel||e.textContent||e.placeholder||e.id||e.className).trim().slice(0,26),box=e=>{const r=e.getBoundingClientRect(),a=getComputedStyle(e,'::after');let x=r.left,y=r.top,R=r.right,B=r.bottom;if(e.matches('.hit')){x-=parseFloat(a.left)*-1||0;R+=-parseFloat(a.right)||0;y+=parseFloat(a.top)||0;B+=-parseFloat(a.bottom)||0}return {x,y,R,B,w:R-x,h:B-y}};
const fixed=e=>e.closest('#bar,#send,#typ,#mini,.top,.sheet,.jump')?1:0,group=e=>e.closest('.seg,#bar,.dt,.ar')||0;
for(const e of E){const b=box(e);out.push(['~',Math.round(Math.min(b.w,b.h)*10)/10,`${Math.round(b.w)}x${Math.round(b.h)}`,name(e)]);if(Math.min(b.w,b.h)<47.5)out.push(['small',Math.round(Math.min(b.w,b.h)*10)/10,`${Math.round(b.w)}x${Math.round(b.h)}`,name(e)]);if(e.matches('.key,.lip,.w-k')&&b.h<47.5)out.push(['low key',Math.round(b.h),'',name(e)])}
for(let i=0;i<E.length;i++)for(let j=i+1;j<E.length;j++){const p=E[i],q=E[j];if(fixed(p)!=fixed(q)||p.contains(q)||q.contains(p)||group(p)&&group(p)==group(q))continue;const a=box(p),b=box(q),ox=Math.min(a.R,b.R)-Math.max(a.x,b.x),oy=Math.min(a.B,b.B)-Math.max(a.y,b.y);if(ox>1&&oy>1){if(!fixed(p))out.push(['overlap',Math.round(Math.min(ox,oy)),'',name(p)+' | '+name(q)]);continue}
 if(oy>4){const g=-ox,opp=/^(Lower|Raise|Undo|Later|−|\\+|Keep|Put it back)/.test(name(p))&&/^(Lower|Raise|Send|Yes|Accept|Done|Close|Try)/.test(name(q));if(g<(opp?11.5:7.5)){const own=p.closest('.jo,.pick,.need,.row')&&p.closest('.jo,.pick,.need,.row')==q.closest('.jo,.pick,.need,.row')&&(p.matches('.go,.tk')&&q.matches('.go,.tk')||p.matches('.go'));if(!own)out.push(['gap',Math.round(g*10)/10,opp?'opposite':'',name(p)+' | '+name(q)])}}
 else if(ox>4){const g=-oy;if(g>=0&&g<7.5&&(p.matches('.key,.lip,.box,.x')||q.matches('.key,.lip,.box,.x'))&&!(p.matches('.key,.box')&&q.matches('.key,.box')&&p.closest('.card')==q.closest('.card')&&g>7))out.push(['gap down',Math.round(g*10)/10,'',name(p)+' | '+name(q)])}}
return out}'''
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        for w,h in ((390,664),(360,640)):
            c=await b.new_context(viewport={'width':w,'height':h},device_scale_factor=2,has_touch=True,is_mobile=True);g=await c.new_page();await g.goto('file://'+H+'/Phone-layout-round-6.html');await g.wait_for_timeout(300);await g.evaluate('window.STILL=true');seen={}
            S=[(k,'') for k in await g.evaluate('Object.keys(J)')]+[('today1','document.querySelector(".scr").scrollTop=400;slim()')]+[('today1',f"over('{x}')") for x in ('days','why','lens','find','hdays','else','tower','seed','count','askher','guided')]+[('today1',"st.log=[{ids:['late'],t:'Mellow Star'}];st.done.add('late');st.openDone=true;draw(1)"),('jun','st.open=true;draw(1)'),('mayhouse',"setTo('a','vent',v=>v-1)"),('now',"see(131)"),('mayhouse',"st.apart=true;st.q='heat';draw(1)")]
            for k,a in S:
                await g.evaluate(f"jump('{k}')")
                if a:await g.evaluate(f"()=>{{{a}}}")
                await g.wait_for_timeout(40)
                for t,n,x,m in await g.evaluate(JS):seen.setdefault((t,n,x,m),[]).append(k+('+' if a else ''))
            Z=sorted((k for k in seen if k[0]=='~'),key=lambda k:k[1]);seen={k:v for k,v in seen.items() if k[0]!='~'}
            print('---',w,'wide,',len(S),'screens,',len(seen),'things short of the rule')
            for (t,n,x,m),L in sorted(seen.items(),key=lambda q:(q[0][0],q[0][1])):print(f'  {t:9}{n:>6} {x:10}{m}   [{len(L)}: {", ".join(L[:3])}]')
            print('  smallest:',*[f'{n} {x} {m} ({"/".join(sorted(set([]))) or ""})'.replace(' ()','') for _,n,x,m in Z[:12]],sep='\n    ');await c.close()
        await b.close()
asyncio.run(main())

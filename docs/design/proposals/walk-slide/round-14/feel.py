"""How the wheel moves, measured: python3 feel.py page.html. Follows the finger? Coasts without a jump? Lands on a size?"""
import os,sys
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for W,H in((390,844),(360,640)):
        pg=b.new_context(viewport={'width':W,'height':H},device_scale_factor=3,has_touch=True,is_mobile=True).new_page(); pg.on('pageerror',lambda e:print('ERR',e)); pg.goto('file://'+os.path.abspath(sys.argv[1])); pg.wait_for_timeout(900)
        print(W,H,pg.evaluate("""async()=>{S=NEW();S.look.full=3;S.nocard=1;way='';at=idx('wheel');draw();const ph=document.querySelector('.ph'),R=[],fr=n=>new Promise(r=>{let k=0;(function f(){R.push([performance.now(),WH.x]);if(++k<n)requestAnimationFrame(f);else r()})()});
          const ev=(t,x)=>ph.dispatchEvent(new PointerEvent(t,{pointerId:9,clientX:x,clientY:300,bubbles:true,button:0,isPrimary:true}));HTMLElement.prototype.setPointerCapture=()=>{};await fr(3);const out={gap:WH.gap,px:WH.px};
          /* slow slide: x moves by exactly what the finger moves (after the first 6 px) */
          let x0=WH.x;ev('pointerdown',200);let worst=0;for(let k=1;k<=60;k++){ev('pointermove',200-k*2);await fr(1);const want=x0+(k*2-6)/WH.gap;if(k*2>6)worst=Math.max(worst,Math.abs(WH.x-want)*WH.gap)}out.followErrorPx=+worst.toFixed(3);await new Promise(r=>setTimeout(r,120));ev('pointerup',80);await fr(60);out.slowLands=[+WH.x.toFixed(4),document.querySelector('.tx p').textContent,document.querySelector('[data-n]').textContent];
          const fling=async(from,to,ms)=>{R.length=0;const s=performance.now();ev('pointerdown',from);let k=0;while(true){const q=(performance.now()-s)/ms;if(q>=1)break;ev('pointermove',from+(to-from)*q);await fr(1)}ev('pointermove',to);const v0=(to-from)/ms*-1000/WH.gap;ev('pointerup',to);const n=R.length;await fr(110);const c=R.slice(n-1),sp=c.slice(1).map((r,i)=>(r[1]-c[i][1])/(r[0]-c[i][0])*1000);let jump=0;for(let i=1;i<sp.length;i++)jump=Math.max(jump,Math.abs(sp[i]-sp[i-1]));const end=WH.x,dir=Math.sign(v0),over=Math.max(0,...c.map(r=>dir*(r[1]-end)));const still=c.findIndex(r=>Math.abs(r[1]-end)<.004);return{finger:+v0.toFixed(1),first:+sp[0].toFixed(1),biggestStep:+jump.toFixed(1),over:+(over*WH.gap).toFixed(2),lands:end,ms:Math.round(c[still][0]-c[0][0])}};
          out.flick=await fling(300,200,90);out.back=await fling(120,300,110);out.hard=await fling(340,60,90);out.end=await fling(340,60,90);
          ev('pointerdown',ph.clientWidth/2-WH.gap);ev('pointerup',ph.clientWidth/2-WH.gap);await fr(70);out.tap=WH.x;WH.got(11.4);await fr(60);out.typed=document.querySelector('.rl').textContent+' '+WH.v;return out}"""))
    b.close()

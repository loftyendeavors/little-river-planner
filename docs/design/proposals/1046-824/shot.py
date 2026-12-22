import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
F=(Path(__file__).resolve().parent/'drawing.html').as_uri();O=Path('/tmp/m');O.mkdir(exist_ok=True)
want=sys.argv[1:] or ['d','p']
SZ={'d':(1280,940),'w':(1707,960),'p':(390,844)}
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox'])
    for n in want:
        w,h=SZ[n];c=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1);err=[];c.on('pageerror',lambda e:err.append(str(e)));c.goto(F);c.wait_for_timeout(1500);f=c.frames[1]
        s=lambda name:(c.wait_for_timeout(350),c.screenshot(path=str(O/f'{n}-{name}.png')))
        J=lambda e:f.evaluate(e)
        s('setup-a');J("()=>go('a','setup','cloth')");s('setup-a-cloth');J("()=>go('b','setup','cloth')");s('setup-b-cloth');J("()=>go('glass','setup','')");s('setup-glass');J("()=>go('cuke','setup','net')");s('setup-cuke')
        J("()=>{go('cuke','setup','');act('add:cloth')}");s('cuke-whole');J("()=>act('drop:cloth')");J("()=>go('a','setup','heater')");s('heater')
        hb="()=>{const e=document.querySelector('.hb'),b=box();b.scrollTop+=e.getBoundingClientRect().top-b.getBoundingClientRect().top-12}"
        for d in('winter','hot','damp'):
            c.click(f'nav [data-d={d}]');J("()=>go('a','controls')");J(hb);s('ctl-a-'+d)
        J("()=>go('','all')");s('all-damp');J("()=>document.querySelector('.hand').scrollIntoView({block:'center'})");s('all-damp2')
        c.click('nav [data-d=winter]');J("()=>go('b','controls')");J("()=>act('why:cloth')");J(hb);s('ctl-b-why')
        J("()=>act('why:cloth')")
        for d in('winter','hot'):
            c.click(f'nav [data-d={d}]');J("()=>{go('a','controls');const e=document.querySelectorAll('.hb-r')[1],b=box();b.scrollTop+=e.getBoundingClientRect().top-b.getBoundingClientRect().top-8}");s('cloth-'+d)
        c.click('nav [data-d=winter]');J("()=>go('b','controls')");J("()=>{const e=document.querySelectorAll('.hb-r')[1],b=box();b.scrollTop+=e.getBoundingClientRect().top-b.getBoundingClientRect().top-8;openCal('on',document.querySelector('[data-cal=on]'))}");s('cal')
        print(n,err)
        c.close()
    b.close()

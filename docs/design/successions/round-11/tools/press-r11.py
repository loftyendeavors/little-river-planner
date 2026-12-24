"""python3 press-r11.py : the five jobs, pressed with a real pointer on the laptop and the phone, and the presses counted"""
from playwright.sync_api import sync_playwright
URL='file:///tmp/succ-out/succ-r11-4-press-it.html'
JOBS={'L':[('Beans every week from July',['crop:bean_bush','kind:week','save']),('Three gaps: what goes there, and when',['gap:Front Field North 1|221','gap:Front Field South 9|214','gap:Front Field North 12|215','gcrop:bean_bush','save']),('Radish again as soon as this bed is free',['gap:Front Field Extension 1|142','gcrop:radish','save']),('Move one',['=crop:bean_bush','=kind:week','row:o1','day:7']),('Undo',['=crop:bean_bush','=kind:week','=row:o1','=day:7','undo']),('Room before a sowing, another crop in it',['=crop:bean_bush','=kind:week','room:Pool Garden 4|101','fit:0']),('Another bed',['=crop:bean_bush','=kind:week','row:o1','other','gap:Front Field North 10|101']),('Undo after the plan',['=crop:bean_bush','=kind:week','=save','undo'])]}
JOBS['P']=[(t,(['view:farm']+[x for x in a if x[:3]=='gap']+['view:gaps']+[x for x in a if x[:3]!='gap']) if a[0].startswith('gap') else a) for t,a in JOBS['L']]
PG=['Front Field North','Front Field South','Front Field Extension']
JOBS['P']=[(t,[y for x in a for y in (['row:o1',x] if x.startswith('room:') else [x])]) for t,a in JOBS['P']]
import sys
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--disable-background-networking'])
    for m,(w,h) in {k:v for k,v in {'L':(1707,842),'P':(390,844)}.items() if len(sys.argv)<2 or k in sys.argv[1]}.items():
        g=b.new_context(viewport={'width':w,'height':h},has_touch=m=='P',is_mobile=m=='P').new_page();g.on('pageerror',lambda e:print('ERR',str(e)[:300]))
        for t,acts in JOBS[m]:
            g.goto(URL);g.wait_for_selector('[data-a]');n=0
            for a in acts:
                free=a[0]=='=';a=a.lstrip('=');q=g.locator(f'[data-a="{a}"]')
                if m=='P' and a.startswith('gap:') :
                    k=a[4:].split('|')[0].rsplit(' ',1)[0]
                    if not q.count():g.locator(f'[data-a="garden:g{PG.index(k)}"]').first.dispatch_event('click');n+=1;g.wait_for_timeout(150)
                try:
                    q.first.scroll_into_view_if_needed(timeout=2000);(q.first.tap if m=='P' else q.first.click)(timeout=2500)
                except Exception as e:print(m,t,'could not press',a,str(e)[:160].replace('\n',' '));break
                n+=0 if free else 1;g.wait_for_timeout(650)
            r=g.evaluate("()=>({w:T.c?give(C_(),T.L).map(x=>Math.round(x)).join(' '):'',l:sortL(T.L).map(s=>nm(s.c)+' '+bn(s.bed)+' '+dS(s.day)).join('; '),plan:T.m=='page'&&same()})")
            print(f"{m} | {t} | {n} presses | {'in the plan' if r['plan'] else 'trial'} | {r['l']}\n      {r['w']}")
        rest=g.evaluate("()=>0")
    b.close()

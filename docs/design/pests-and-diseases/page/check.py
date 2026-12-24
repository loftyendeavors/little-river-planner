"""Presses through the drawing at five sizes: every threat, both days, the log, the switches."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright
F=(Path(__file__).resolve().parent/'drawing.html').as_uri();bad=[];n=0
WIDE="()=>{const o=[];const W=innerWidth;for(const e of document.querySelectorAll('.pd *')){if(e.closest('.chips')||e.closest('svg'))continue;const r=e.getBoundingClientRect();if(r.width&&(r.right>W+1||r.left<-1))o.push(e.className||e.tagName)}for(const e of document.querySelectorAll('.pd :is(button,.rp i,.wd,h3,h4,.tx b)')){if(e.scrollWidth>e.clientWidth+2&&getComputedStyle(e).overflow!=='hidden')o.push('cut:'+(e.className||e.tagName)+':'+e.textContent.slice(0,30))}return [...new Set(o)]}"
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox'])
    for w,h in [(360,780),(390,844),(1280,800),(1440,948),(1920,1000)]:
        g=b.new_page(viewport={'width':w,'height':h});g.on('pageerror',lambda e:bad.append((w,str(e))));g.goto(F);g.wait_for_timeout(900);f=g.frames[1]
        for day in ['may','aug']:
            f.evaluate("d=>go({day:d,tab:'weeks'})",day);ids=f.evaluate("Object.keys(X)")
            L=f.evaluate("Object.keys(X).map(id=>{const s=stand(id),a=act(id);return[id,s.t,a.who,a.t,a.by,X[id].m]})")
            if len(L)!=52:bad.append((day,'not 52'))
            for q in L:
                if not(q[2] and q[3] and q[4]):bad.append((day,'no action',q))
                if q[5] in('none','noread','unk') and q[1]in('Low','Medium','High'):bad.append((day,'level without a rule',q))
            if w==1440:print(day);[print('  ',' | '.join(q[:5])) for q in L]
            if f.evaluate("document.querySelectorAll('.rw').length")!=52:bad.append((w,day,'rows'))
            for i in ids:
                f.evaluate("i=>{S.id=i;draw()}",i);n+=1;o=f.evaluate(WIDE);o and bad.append((w,day,i,o[:4]))
            for i in ['thrips','aphids','cucumber-downy']:
                f.evaluate("i=>{S.id=i;S.found.clear();draw()}",i);f.click('[data-k=found]');n+=1
                if 'Found here' not in f.inner_text('.de'):bad.append((w,i,'find not shown'))
                o=f.evaluate(WIDE);o and bad.append((w,day,i,'found',o[:4]))
            f.evaluate("S.found.clear();S.tab='log';S.f={};S.kind='s';draw()")
            if f.evaluate("orders().some(o=>o.by>o.first||o.by<TOD())||plan().some(q=>q.dates.some((d,i)=>i&&Math.round((d-q.dates[i-1])/864e5)!==every(q.m,q.p)*7))"):bad.append((w,day,'an order after its release, or a wrong interval'))
            q0=f.evaluate("plan()[0].dates[1].getTime()");f.select_option('[data-e]',value='2')
            if f.evaluate("plan()[0].dates[1].getTime()")>=q0:bad.append((w,'the interval moves nothing'))
            f.evaluate("S.every={};draw()");o=f.evaluate(WIDE);o and bad.append((w,day,'log',o[:4]))
            for m in f.evaluate("Object.keys(MAT).filter(k=>MAT[k].k==='s')"):
                f.click(f'.fm [data-k={m}]');n+=1;t=f.inner_text('.fm .big')
                if 'REI' not in t or 'PHI' not in t:bad.append((w,m,'REI or PHI missing'))
                o=f.evaluate(WIDE);o and bad.append((w,day,m,o[:4]))
            c0=f.evaluate("LOG().length");f.click('[data-save]');f.click('[data-u=swirskii]')
            if f.evaluate("LOG().length")!=c0+1:bad.append((w,'not saved'))
            if 'Swirskii' in f.inner_text('.sg') or 'swirskii sachets' in f.inner_text('.sg'):bad.append((w,'suggests what is off'))
            f.click('[data-u=swirskii]');f.evaluate("S.tab='alerts';draw()");n+=1;o=f.evaluate(WIDE);o and bad.append((w,day,'alerts',o[:4]))
        g.close()
    b.close()
print(n,'screens',len(bad),'faults');[print(x) for x in bad[:25]];raise SystemExit(bool(bad))

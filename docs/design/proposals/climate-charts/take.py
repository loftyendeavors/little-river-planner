exec(open('/home/claude/work/cap.py').read())
SIZES.update({'d':(1440,900),'w':(1707,860),'p':(390,844)})
DAYS['hot']={'now':'2027-07-03T14:10:00-04:00','rec':'2026-07-03','sp':(74,65),'open':True,'low':75,'high':93,'dew':71,'wind':(8,'SW',14),'sky':15}
DAYS['damp']={'now':'2027-08-21T21:10:00-04:00','rec':'2026-08-21','sp':(74,65),'open':True,'low':67,'high':70,'dew':66,'wind':(3,'S',6),'sky':100}
_r=reading
def reading(d,h,t):
    v=_r(d,h,t)
    return (v[0]-4,v[1]) if h=='glass' and d.get('rec')=='2026-08-21' else v
KEEP="""() => { const c = document.body.cloneNode(true); c.querySelectorAll('style, script, template, noscript, dialog:not([open])').forEach(e => e.remove());
 c.querySelectorAll('.view').forEach(v => { if (v.id !== 'climateView') v.remove(); }); return { html: c.innerHTML, cls: document.body.className, data: { ...document.body.dataset }, root: document.documentElement.getAttribute('style')||'', rc: document.documentElement.className }; }"""
got={};tl={}
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox'])
    for dn in ('live','hot','damp'):
        for s in 'dwp':
            g=open_page(b,dn,s); got[f'{dn}-{s}-old']=g.evaluate(KEEP); g.add_style_tag(content='#clSlot{height:%dpx!important;min-height:0!important;align-self:start}'%(190 if s=='p' else 270)); g.wait_for_timeout(200); run(g,30); g.screenshot(path=f'/tmp/s-{dn}-{s}.png'); g.evaluate("()=>[...document.querySelectorAll('style')].pop().remove()") if False else None; got[f'{dn}-{s}-all']=g.evaluate(KEEP)
            if s=='d': tl[dn]=g.evaluate("()=>Object.fromEntries(Object.entries(LRFClimateKit.TL).map(([k,v])=>[k,v.pts.filter(p=>p.src==='f').slice(0,30).map(p=>[p.ms,+p.tempF.toFixed(1)])]))")
            for h,w in (('a','House A'),('b','House B')):
                g.evaluate("n=>[...document.querySelectorAll('#clCards .cl-name')].find(b=>b.textContent.includes(n)).click()",w); run(g); got[f'{dn}-{s}-{h}']=g.evaluate(KEEP)
                g.evaluate("()=>document.querySelector('[data-hook=climate-close]').click()"); run(g,12)
            g.context.close(); print(dn,s)
json.dump(got,open('/home/claude/work/r2/pages.json','w')); json.dump(tl,open('/tmp/tl2.json','w'))

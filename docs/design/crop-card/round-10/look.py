# look.py <drawing.html> <out folder> : the card's states on the made-up farm, for whoever builds it. No plan of the owner's is needed.
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
src, out = Path(sys.argv[1]).resolve(), Path(sys.argv[2])
FIND = "f=>{const e=LRFApp.state.engine;const x=LRFApp.state.plan.plantings.find(p=>{const r=e.calc(p);try{return r&&eval(f)}catch(_){return false}});return x&&x.id}"
STATES = [("Tomato, four drip lines", "r.c.id==='tomato'&&e.isSoilBed(r.b)", 4, None), ("Lettuce, three drip lines", "r.c.id==='lettuce_head'&&e.isSoilBed(r.b)", 3, None),
  ("Radish, sown direct, no drip set", "r.c.id==='radish'&&e.isSoilBed(r.b)", 0, None), ("A bed shared by rows", "p.bedLayout", 0, None), ("A tower", "r.tw", 0, None), ("Containers", "r.ct", 0, None),
  ("“Sowing 1 of n” pressed", "r.c.id==='lettuce_head'&&e.isSoilBed(r.b)", 0, "[data-hook=gc-all]"), ("Revenue pressed: every figure and step", "r.c.id==='tomato'&&e.isSoilBed(r.b)", 0, ".gc-worth")]
def shots(p, phone):
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    c = b.new_context(viewport={'width': 390, 'height': 844} if phone else {'width': 1707, 'height': 1100}, device_scale_factor=2, **({'has_touch': True, 'is_mobile': True} if phone else {}))
    pg = c.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.goto(src.as_uri())
    pg.wait_for_function("window.LRFApp&&LRFApp.state.engine", timeout=60000); pg.wait_for_timeout(1500); got = []
    if phone: pg.evaluate("()=>{const f=document.getElementById('wkFull');if(f)f.click()}"); pg.wait_for_timeout(700)
    pg.evaluate("()=>LRFApp.setView('map')"); pg.wait_for_timeout(500)
    for k, (name, f, lines, press) in enumerate(STATES if not phone else STATES[:1]):
        i = pg.evaluate(FIND, f)
        if not i: print('none', name); continue
        if lines: pg.evaluate("([i,n])=>LRFApp.setLines(i,n)", [i, lines])
        pg.evaluate("i=>{LRFApp.select(null);LRFApp.select({type:'planting',id:i})}", i); pg.wait_for_timeout(500)
        if press: pg.click(press); pg.wait_for_timeout(700)
        pg.mouse.move(5, 5); pg.wait_for_timeout(9000 if lines else 100)   # the answer to setting the count goes from the card
        f_ = out / f'.look-{k}.png'
        if phone: pg.screenshot(path=str(out / 'look-phone.png'))
        else: pg.query_selector('.lrf-card:has(> .gc)').screenshot(path=str(f_)); got.append((name, f_))
    print(errs)
    if not phone:
        html = "<body style='margin:0;background:#c9d8c8;font:600 17px Helvetica,Arial;color:#13241c'><div style='display:grid;grid-template-columns:repeat(4,384px);gap:32px;padding:32px;align-items:start'>" + "".join(f"<div><p style='margin:0 0 12px'>{n}</p><img src='{q.resolve().as_uri()}' style='width:100%;border-radius:20px;display:block'></div>" for n, q in got) + "</div>"
        page = out / '.look.html'; page.write_text(html); q = b.new_context(viewport={'width': 1696, 'height': 900}, device_scale_factor=1.5).new_page(); q.goto(page.resolve().as_uri()); q.wait_for_timeout(500); q.screenshot(path=str(out / 'look.png'), full_page=True)
        page.unlink(); [f.unlink() for _, f in got]
    b.close()
with sync_playwright() as p: shots(p, False); shots(p, True)

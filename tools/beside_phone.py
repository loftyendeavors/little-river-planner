"""The phone's bar, head and More beside their drawing, with the laptop's bar over them: python3 -I beside_phone.py <app> <out.png>"""
import functools, http.server, io, sys, threading, base64
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image
app, out = sys.argv[1:3]
D = Path('/home/claude/scratch/drawing/docs/design'); R = Path('/home/claude/little-river-planner')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=app)); threading.Thread(target=srv.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{srv.server_address[1]}/index.html'
fonts = (R / 'css/fonts.css').read_text().replace('../fonts/', url.replace('index.html', 'fonts/'))
b64 = lambda png: 'data:image/png;base64,' + base64.b64encode(png).decode()
face = "@font-face{font-family:IS;src:url(%s);font-weight:400 700}" % ('data:font/woff2;base64,' + base64.b64encode((R / 'fonts/instrument-sans-latin-standard-normal.woff2').read_bytes()).decode())
def buf(im):
    b = io.BytesIO(); im.save(b, 'PNG'); return b.getvalue()
S = {}
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--allow-file-access-from-files'])
    # the drawing: the parts' own phone (December 24), and More from the kept round 6 (December 23)
    g = b.new_page(viewport={'width': 460, 'height': 900})
    lib = f"<!DOCTYPE html><style>{face}{(D/'parts/parts.css').read_text()} body{{margin:0;padding:12px;background:#fbfcf9}}</style><div id=x style='width:390px'></div><script>const PARTS='file://{D}/parts/';{(D/'parts/icons.js').read_text()}\n{(D/'parts/parts.js').read_text()}</script>"
    g.set_content(lib)
    g.evaluate("()=>{document.getElementById('x').innerHTML=phone('Harvest',phead('Harvest','Thursday, July 15',k('','sq w','more')),'<div class=\"fill\"></div>')}")
    g.evaluate('document.fonts.ready'); g.wait_for_timeout(300); S['dphone'] = g.locator('.ph').screenshot()
    g.set_viewport_size({'width': 1760, 'height': 300}); g.set_content(lib.replace('width:390px', 'width:1707px;padding:12px;background:#e4ebe7'))
    g.evaluate("()=>{document.getElementById('x').innerHTML=bar('Nursery',{n:30})}"); g.evaluate('document.fonts.ready'); g.wait_for_timeout(300); S['dlap'] = g.locator('#x').screenshot()
    r6 = Image.open('/home/claude/scratch/pl6/2-houses-harvest-more.png').convert('RGB'); s = 2392/1300
    y0 = 4200 + 446*s; S['dmore'] = buf(r6.crop((int(352*s), int(y0), int(633*s), int(4200 + 1048*s))))
    def planner(w, h, **o):
        c = b.new_context(viewport={'width': w, 'height': h}, **o)
        c.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/css', body=fonts))
        p = c.new_page(); p.goto(url); p.wait_for_function('window.LRFApp&&LRFApp.state.ready'); p.wait_for_timeout(1200)
        p.evaluate("()=>{LRFApp.state.plan.settings.farm='Little River';LRFApp.emit('plan');document.getElementById('undoBtn').disabled=false}"); p.wait_for_timeout(600); return p
    p = planner(1707, 842); p.evaluate("LRFApp.setView('trays')"); p.mouse.move(800, 800); p.wait_for_timeout(500); S['lap'] = p.screenshot(clip={'x': 0, 'y': 0, 'width': 1707, 'height': 80})
    p = planner(390, 844, has_touch=True, device_scale_factor=2)
    p.evaluate("()=>{const o={chefOrigin:()=>location.origin+'/',ordersEnabled:()=>true,chefBase:()=>null,run:async()=>{}};LRFApp.linkService=()=>({base:location.origin+'/',key:'x'});LRFApp.sync=()=>o;LRFApp.emit('sync')}")
    def snap(n, place, js=None):
        p.evaluate(f"document.querySelector('#phoneBar [data-place={place}]').click()")
        if js: p.evaluate(js)
        p.wait_for_timeout(500); S[n] = p.screenshot()
    snap('today', 'today'); snap('houses', 'houses', "document.querySelector('.np-bar [data-view-btn=water]').click()"); snap('more', 'more', "()=>{document.querySelector('#moreSave small').textContent='Saved · cloud 5:12 PM'}")
    snap('trouble', 'today', "()=>{const s=document.getElementById('saveState');s.textContent='Browser full · not saved · click to retry';s.dataset.state='error'}")
    im = lambda k, w, m=(): f"<div class=im style='width:{w}px'><img src='{b64(S[k])}' style='width:{w}px'>" + ''.join(f"<i style='left:{x}px;top:{y}px'>{n}</i>" for n, x, y in m) + "</div>"
    fig = lambda tag, cap, *a: f"<figure><b class={tag.lower()}>{tag}</b><span>{cap}</span>{im(*a)}</figure>"
    foot = lambda k, half: Image.open(io.BytesIO(S[k])).convert('RGB')
    notes = [("The Map has no place yet.", "It comes in when the Map is built for a phone, so no word opens a squeezed page."),
             ("The farm’s name stands over a page not built again yet.", "Such a page has its own title. Undo and Scout stay beside it."),
             ("More has five lines, not eleven pages.", "Those pages don’t fit a phone yet: they are in the full planner, where Phone brings you back."),
             ("Climate and Water stand beside each other", "over both, in place of the farm’s name."),
             ("Trouble with saving stands over the bar", "on every page, in whole words, and is pressed there. All day it says nothing."),
             ("The bar is 64 high, drawn 80.", "The other 16 were for the line an iPhone draws at its own foot. Not seen on an iPhone yet.")]
    html = f"""<!DOCTYPE html><style>{face} *{{box-sizing:border-box;margin:0}} body{{width:1803px;padding:40px 48px;background:#fbfcf9;font:400 18px/26px IS;color:#13241c}} h1{{font:600 36px/42px IS;letter-spacing:-.03em}} h2{{font:600 24px/30px IS;margin:36px 0 12px;letter-spacing:-.02em}}
.row{{display:flex;gap:28px;align-items:flex-start}} figure b{{display:inline-block;padding:2px 12px;border-radius:99px;background:#dfe5e1;font-size:16px;margin-right:10px}} figure b.built{{background:#1f6b41;color:#fff}} figure span{{color:#52645a;font-size:17px}} .im{{position:relative;margin-top:10px}} .im img{{display:block;border-radius:22px;box-shadow:0 0 0 1px #b9c7bf}} .lap .im img{{border-radius:12px;box-shadow:none}}
.im i{{position:absolute;width:32px;height:32px;margin:-16px 0 0 -16px;border-radius:99px;background:#1f5ad1;color:#fff;font:600 17px/32px IS;text-align:center;box-shadow:0 0 0 3px #fff}} ol{{list-style:none;padding:0;display:grid;grid-template-columns:1fr 1fr 1fr;gap:16px 36px;margin-top:28px}} li{{display:flex;gap:12px}} li i{{flex:none;width:32px;height:32px;border-radius:99px;background:#1f5ad1;color:#fff;font:600 17px/32px IS;text-align:center}}</style>
<h1>The bar, drawn and built</h1><h2>On the phone</h2>
<div class=row>{fig('Drawing', 'the bar and a page’s head', 'dphone', 318)}{fig('Built', 'Today', 'today', 318, [(1, 80, 634), (2, 160, 25), (6, 320, 640)])}{fig('Drawing', 'More', 'dmore', 318)}{fig('Built', 'More', 'more', 318, [(3, 318, 104)])}{'' }</div>
<div class=row style="margin-top:32px">{fig('Built', 'Houses', 'houses', 318, [(4, 172, 25)])}{fig('Built', 'when a save fails', 'trouble', 318, [(5, 320, 584)])}<ol style="grid-template-columns:1fr;margin-top:44px;flex:1">{''.join(f'<li><i>{n+1}</i><p><b>{a}</b> {c}</p></li>' for n, (a, c) in enumerate(notes))}</ol></div>
<h2>On the laptop, live since 5:20 pm</h2><div class=lap>{fig('Drawing', '', 'dlap', 1707)}<div style="height:14px"></div>{fig('Built', '1707 wide', 'lap', 1707)}</div></body>"""
    g = b.new_page(viewport={'width': 1803, 'height': 900}); g.set_content(html); g.evaluate('document.fonts.ready'); g.wait_for_timeout(300); g.locator('body').screenshot(path=out)
    b.close()
srv.shutdown()

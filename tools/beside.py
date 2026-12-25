"""The built bar beside its drawing, in one picture: python3 -I beside.py <app> <out.png>"""
import functools, http.server, io, sys, threading, base64
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image
app, out = sys.argv[1:3]
D = Path('/home/claude/drawing/docs/design'); R = Path('/home/claude/little-river-planner')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=app)); threading.Thread(target=srv.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{srv.server_address[1]}/index.html'
fonts = (R / 'css/fonts.css').read_text().replace('../fonts/', url.replace('index.html', 'fonts/'))
b64 = lambda png: 'data:image/png;base64,' + base64.b64encode(png).decode()
face = "@font-face{font-family:IS;src:url(%s);font-weight:400 700}" % ('data:font/woff2;base64,' + base64.b64encode((R / 'fonts/instrument-sans-latin-standard-normal.woff2').read_bytes()).decode())
shots = {}
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--allow-file-access-from-files'])
    g = b.new_page(viewport={'width': 1760, 'height': 300})
    g.set_content(f"<!DOCTYPE html><style>{face}{(D/'parts/parts.css').read_text()} body{{background:#e4ebe7}} #x{{width:1707px;padding:12px}} #x .bar{{width:1683px;margin:0}}</style><div id=x></div><script>const PARTS='';{(D/'parts/icons.js').read_text()}\n{(D/'parts/parts.js').read_text()}\ndocument.getElementById('x').innerHTML=bar('Nursery',{{n:30}});</script>")
    g.evaluate('document.fonts.ready'); g.wait_for_timeout(300)
    shots['drawn'] = g.locator('#x').screenshot()
    nav = Image.open(D / 'all-together/pictures/nav-consolidated.webp').convert('RGB')
    s = nav.width / 734
    buf = io.BytesIO(); nav.crop((int(19*s), int(166*s), int(715*s), int(197*s))).save(buf, 'PNG'); shots['word'] = buf.getvalue()
    for w, h in ((1707, 842), (1280, 720), (3440, 1440), (390, 844)):
        c = b.new_context(viewport={'width': w, 'height': h}, has_touch=w < 700)
        c.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/css', body=fonts))
        p = c.new_page(); p.goto(url); p.wait_for_function('window.LRFApp&&LRFApp.state.ready'); p.wait_for_timeout(1200)
        p.evaluate("S=>{LRFApp.state.plan.settings.farm='Little River';LRFApp.emit('plan')}", 0); p.evaluate("document.getElementById('undoBtn').disabled=false")
        def snap(name, view, js=None, hi=80):
            p.evaluate(f"LRFApp.setView('{view}')"); 
            if js: p.evaluate(js)
            p.mouse.move(w/2, h-5); p.wait_for_timeout(500); shots[name] = p.screenshot(clip={'x': 0, 'y': 0, 'width': w, 'height': hi})
        if w == 390: p.wait_for_timeout(300); shots['phone'] = p.screenshot(clip={'x': 0, 'y': 0, 'width': w, 'height': 60}); c.close(); continue
        snap(f'n{w}', 'trays'); snap(f't{w}', 'timeline')
        TROUBLE = "(()=>{const s=document.getElementById('saveState');s.textContent='Browser full · not saved · click to retry';s.dataset.state='error'})()"
        snap(f'e{w}', 'timeline', TROUBLE)
        c.close()
    im = lambda k, w: f"<img src='{b64(shots[k])}' style='width:{w}px'>"
    row = lambda t, k, w: f"<h3>{t}</h3>{im(k, w)}"
    html = f"""<!DOCTYPE html><style>{face} *{{box-sizing:border-box;margin:0}} body{{width:1803px;padding:32px 48px 40px;background:#fbfcf9;font:400 16px/24px IS;color:#13241c}} h1{{font:600 30px/36px IS;letter-spacing:-.03em}} h2{{font:600 20px/24px IS;margin:28px 0 0}} h3{{font:400 15px/20px IS;color:#52645a;margin:12px 0 4px}} img{{display:block;border-radius:12px}}</style>
<h1>The bar, drawn and built</h1>
<h2>One page under a word</h2>{row('The drawing', 'drawn', 1707)}{row('Built, 1707 wide', 'n1707', 1707)}
<h2>A word opened</h2>{row('The drawing of December 23 (the words and their order changed on the 24th)', 'word', 1707)}{row('Built, 1707 wide', 't1707', 1707)}
<h2>Your small laptop and your wide screen</h2>{row('1280 wide', 't1280', 1280)}{row('3440 wide, at half size', 't3440', 1707)}
<h2>When something goes wrong with saving</h2>{row('1707 wide. All day it says nothing, until this', 'e1707', 1707)}{row('1280 wide', 'e1280', 1280)}</body>"""
    g = b.new_page(viewport={'width': 1803, 'height': 900}); g.set_content(html); g.evaluate('document.fonts.ready'); g.wait_for_timeout(300); g.locator('body').screenshot(path=out)
    Path('/tmp/phone-interim.png').write_bytes(shots['phone'])
    b.close()
srv.shutdown()

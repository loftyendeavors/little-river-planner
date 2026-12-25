"""Pictures of the planner on the made-up farm: python3 -I shoot.py <app folder> <out folder> <width x height,...> <view,...> [phone]"""
import functools, http.server, sys, threading, json
from pathlib import Path
from playwright.sync_api import sync_playwright
app, out = Path(sys.argv[1]), Path(sys.argv[2])
sizes = [tuple(map(int, s.split('x'))) for s in sys.argv[3].split(',')]
views = sys.argv[4].split(',')
pre = sys.argv[5] if len(sys.argv) > 5 else ''
out.mkdir(parents=True, exist_ok=True)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(app)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{srv.server_address[1]}/index.html'
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for w, h in sizes:
        c = b.new_context(viewport={'width': w, 'height': h}, has_touch=w < 700, is_mobile=False)
        fonts = Path('/home/claude/little-river-planner/css/fonts.css').read_text().replace('../fonts/', url.replace('index.html', 'fonts/'))
        c.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/css', body=fonts))
        p = c.new_page()
        p.on('pageerror', lambda e: print('PAGEERROR', e))
        p.on('console', lambda m: print('console', m.text[:200]) if m.type == 'error' and 'ERR_' not in m.text and 'fonts.g' not in m.text else None)
        p.goto(url)
        p.wait_for_function('window.LRFApp && LRFApp.state.ready', timeout=30000)
        p.wait_for_timeout(1200)
        if pre:
            p.evaluate(pre)
            p.wait_for_timeout(400)
        for v in views:
            p.evaluate(f"LRFApp.setView('{v}')")
            p.wait_for_timeout(700)
            p.screenshot(path=str(out / f'{w}-{v}.png'))
        c.close()
    b.close()
srv.shutdown()

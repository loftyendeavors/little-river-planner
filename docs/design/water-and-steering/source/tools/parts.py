import sys, re, threading, http.server, functools, socketserver
from playwright.sync_api import sync_playwright
D, name, W, OUT, dsf = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4], float(sys.argv[5])
specs = sys.argv[6:]
FONT = '/home/claude/r21/font/node_modules/@fontsource/instrument-sans/files/'
CSS = ''.join(f"@font-face{{font-family:'Instrument Sans';font-weight:{w};font-style:normal;src:url(https://fonts.gstatic.com/is-{w}.woff2) format('woff2')}}" for w in (400, 500, 600, 700))
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def guess_type(self, p): return 'image/webp' if '/_blob/' in p else super().guess_type(p)
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(H, directory=D)); port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = br.new_page(viewport={'width': W, 'height': 900}, device_scale_factor=dsf)
    pg.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(body=CSS, content_type='text/css'))
    pg.route('https://fonts.gstatic.com/is-*', lambda r: r.fulfill(path=FONT + 'instrument-sans-latin-' + re.search(r'is-(\d+)', r.request.url).group(1) + '-normal.woff2', content_type='font/woff2'))
    pg.goto(f'http://127.0.0.1:{port}/{name}.dc.html'); pg.wait_for_timeout(2000)
    ys = pg.evaluate("() => [...document.querySelectorAll('h2')].map(h => h.getBoundingClientRect().top + window.scrollY)")
    total = pg.evaluate("() => document.documentElement.scrollHeight")
    cuts = [0] + [y - 14 for y in ys] + [total]
    for sp in specs:
        fn, rng = sp.split(':'); a, b = (int(x) for x in rng.split('-'))
        y0, y1 = cuts[a], cuts[b + 1]
        pg.screenshot(path=f'{OUT}/{fn}.png', full_page=True, clip={'x': 0, 'y': y0, 'width': W, 'height': y1 - y0}); print(fn, int(y1 - y0))
    br.close()

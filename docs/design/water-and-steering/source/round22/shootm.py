#!/usr/bin/env python3
"""Shoot every moment of a board: click each 'Drawing, show' button. Usage: shootm.py DIR names widths"""
import sys, os, re, threading, http.server, functools, socketserver
from playwright.sync_api import sync_playwright
D = sys.argv[1]; names = sys.argv[2].split(','); widths = [int(w) for w in sys.argv[3].split(',')]
FONT = '/home/claude/r21/font/node_modules/@fontsource/instrument-sans/files/'
CSS = ''.join(f"@font-face{{font-family:'Instrument Sans';font-weight:{w};font-style:normal;src:url(https://fonts.gstatic.com/is-{w}.woff2) format('woff2')}}" for w in (400, 500, 600, 700))
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(H, directory=D)); port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
os.makedirs(f'{D}/mshots', exist_ok=True)
with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for n in names:
        for w in widths:
            pg = br.new_page(viewport={'width': w, 'height': 900})
            pg.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(body=CSS, content_type='text/css'))
            pg.route('https://fonts.gstatic.com/is-*', lambda r: r.fulfill(path=FONT + 'instrument-sans-latin-' + re.search(r'is-(\d+)', r.request.url).group(1) + '-normal.woff2', content_type='font/woff2'))
            pg.route('https://accounts.google.com/**', lambda r: r.abort())
            pg.goto(f'http://127.0.0.1:{port}/{n}.dc.html'); pg.wait_for_timeout(1500)
            btns = pg.locator('button[aria-pressed]')
            labels = []
            cnt = btns.count()
            for i in range(cnt):
                labels.append(btns.nth(i).inner_text())
            # moment buttons are the first run of aria-pressed buttons
            for i, lab in enumerate(labels):
                pg.locator('button[aria-pressed]').nth(i).click(); pg.wait_for_timeout(350)
                fn = re.sub(r'[^A-Za-z0-9]+', '_', lab)[:24]
                pg.screenshot(path=f'{D}/mshots/{n}-{w}-{i}-{fn}.png', full_page=True)
            print(n, w, labels)
            pg.close()
    br.close()

"""Pictures of the drawing on a computer and a phone, into a folder.   python3 shot.py [folder]"""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
F = (Path(__file__).resolve().parent / 'drawing.html').as_uri(); OUT = Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp/doors'); OUT.mkdir(exist_ok=True)
SIZES = {'d': (1280, 940), 'w': (1707, 900), 'p': (390, 890)}
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox'])
    for n, (w, h) in SIZES.items():
        c = b.new_page(viewport={'width': w, 'height': h}); err = []; c.on('pageerror', lambda e: err.append(str(e)))
        c.goto(F); c.wait_for_timeout(1500); f = c.frames[1]
        def day(d): c.click(f'nav [data-d={d}]'); c.wait_for_timeout(250)
        def act(a): f.evaluate("a => act(a)", a); c.wait_for_timeout(80)
        def shot(name, top=None):
            if top is not None: f.evaluate("t => { const b = document.querySelector('.cl-scroll:not([hidden])') || document.querySelector('.cl'); b.scrollTop = t }", top)
            c.wait_for_timeout(120); c.screenshot(path=str(OUT / f'{n}-{name}.png'))
            wide = f.evaluate("() => { const w = innerWidth, bad = []; for (const e of document.querySelectorAll('.mine *, .hand *, .byhand *')) { const r = e.getBoundingClientRect(); if (r.width && !e.closest('.hpic') && (r.right > w + 1 || e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline' && !e.closest('svg') && e.clientWidth)) bad.push(e.className + ':' + (e.textContent || '').slice(0, 30)); } return [document.documentElement.scrollWidth - w, bad.slice(0, 5)]; }")
            if wide[0] > 0 or wide[1]: print(n, name, 'overflow', wide)
        go = lambda *a: (f.evaluate("a => go(...a)", list(a)), c.wait_for_timeout(100))
        go('a', 'gear', 'cloth'); shot('cloth-winter-a'); shot('cloth-winter-a2', 760 if n != 'p' else 900); shot('cloth-winter-a3', 1500 if n == 'p' else 1100)
        go('b', 'gear', 'cloth'); shot('cloth-winter-b'); shot('cloth-winter-b2', 960 if n == 'p' else 760)
        go('a', 'gear', 'doors'); shot('doors-winter-a')
        day('hot'); go('a', 'gear', 'doors'); shot('doors-hot-a'); go('a', 'controls'); shot('controls-hot-a', 520); go('b', 'gear', 'cloth'); shot('cloth-hot-b'); go('', 'all'); shot('all-hot', 0); f.evaluate("() => document.querySelector('.hand').scrollIntoView({ block: 'center' })"); shot('all-hot2')
        day('damp'); go('a', 'gear', 'doors'); act('fold:usual'); act('fold:opening'); act('fold:other'); shot('doors-damp-a')
        print(n, 'errors', err); c.close()
    b.close()

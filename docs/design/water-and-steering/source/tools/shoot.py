#!/usr/bin/env python3
"""Render boards headless at 1440 and 390: errors, failed requests, sideways scroll, SVG text overlaps, text outside its drawing,
old words, dashed or dotted marks, and (round 21) SVG text under 10.5 px at 390. PNGs in OUT/shots."""
import sys, os, json, re, threading, http.server, functools, socketserver
from playwright.sync_api import sync_playwright
D = sys.argv[1]; names = sys.argv[2].split(',') if len(sys.argv) > 2 and sys.argv[2] else [f[:-8] for f in sorted(os.listdir(D)) if f.endswith('.dc.html')]
widths = [int(w) for w in (sys.argv[3].split(',') if len(sys.argv) > 3 else ['1440', '390'])]
OLD = [r'\bfullness\b', r'dry line', r'how full the ground', r'\bHold\b', r'Hold back', r'7-day', r'last 7 days', r'Water soon', r'\bgot\b', r'\bmoves?\b', r'\bMoves?\b', r'\b[Dd]ashed\b', r'\b[Dd]otted\b',
       r'\bahead\b', r'\bkeeps\b(?! running)', r'That’s full', r'\b[Ii]nputs?\b', r'(?<![\w-])4×10\b', r'\b\d+ × \d+\b(?! runs| ft)', r'Keep it here', r'scale ›', r'Set its strength', r'days left']
FONT = '/home/claude/r21/font/node_modules/@fontsource/instrument-sans/files/'
CSS = ''.join(f"@font-face{{font-family:'Instrument Sans';font-weight:{w};font-style:normal;src:url(https://fonts.gstatic.com/is-{w}.woff2) format('woff2')}}" for w in (400, 500, 600, 700))
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def guess_type(self, p):
        return 'image/webp' if '/_blob/' in p else super().guess_type(p)
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(H, directory=D)); port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
os.makedirs(f'{D}/shots', exist_ok=True)
JS = r"""([W, PHONEB]) => { const out = { ov: [], words: '', dash: [], small: [] };
 const ts = [...document.querySelectorAll('svg text')].filter(t => t.getBBox && t.textContent.trim()).map(t => ({ e: t, t: t.textContent.trim(), r: t.getBoundingClientRect() })).filter(o => o.r.width > 0);
 for (let i = 0; i < ts.length; i++) for (let j = i + 1; j < ts.length; j++) { const a = ts[i].r, b = ts[j].r;
  const ix = Math.min(a.right, b.right) - Math.max(a.left, b.left), iy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  if (ix > 2 && iy > 3) out.ov.push(ts[i].t + ' | ' + ts[j].t); }
 out.clip = []; document.querySelectorAll('svg text').forEach(t => { const sv = t.closest('svg'), r = t.getBoundingClientRect(), q = sv && sv.getBoundingClientRect(); if (!q || r.width === 0 || q.width < 60) return; if (r.right > q.right + 3 || r.left < q.left - 3) out.clip.push(t.textContent.trim().slice(0, 40) + ' @ ' + ((sv.getAttribute('aria-label') || '').slice(0, 30))); });
 ts.forEach(o => { const sv = o.e.closest('svg'), vb = sv.viewBox && sv.viewBox.baseVal, k = vb && vb.width ? sv.getBoundingClientRect().width / vb.width : 1, fs = parseFloat(o.e.getAttribute('font-size') || '0') * k, phone = PHONEB === 'phone' ? true : PHONEB === 'board' && W >= 1000 && vb && vb.width >= 300 && vb.width <= 420; if (phone && fs && fs < 10.45) out.small.push(o.t.slice(0, 30) + ' ' + fs.toFixed(1)); });
 const gn = [...document.querySelectorAll('.gone')]; gn.forEach(e => { e.dataset.d = e.style.display; e.style.display = 'none'; }); out.words = document.body.innerText + ' ' + ts.filter(o => !o.e.closest('.gone')).map(o => o.t).join(' '); gn.forEach(e => { e.style.display = e.dataset.d; });
 document.querySelectorAll('svg *').forEach(e => { const d = e.getAttribute('stroke-dasharray'), st = e.getAttribute('stroke'), sw = +e.getAttribute('stroke-width');
  if (d && d !== 'none' && d.trim() && st && st !== 'none' && sw > 0 && e.getBoundingClientRect().width > 0) { const sv = e.closest('svg'); out.dash.push(e.tagName + ' ' + st + ' ' + d + ' @ ' + ((sv && sv.getAttribute('aria-label')) || '').slice(0, 50)); } });
 document.querySelectorAll('body *').forEach(e => { const c = getComputedStyle(e); if (e.getBoundingClientRect().width === 0) return;
  ['Top', 'Right', 'Bottom', 'Left'].forEach(k => { if (/dash|dot/.test(c['border' + k + 'Style']) && parseFloat(c['border' + k + 'Width']) > 0) out.dash.push('border ' + e.tagName + ' ' + (e.textContent || '').trim().slice(0, 40)); });
  if (/dash|dot/.test(c.outlineStyle) && parseFloat(c.outlineWidth) > 0) out.dash.push('outline ' + e.tagName + ' ' + (e.textContent || '').trim().slice(0, 40)); });
 out.sw = document.documentElement.scrollWidth; return out; }"""
rep = {}
LAPTOP = {'Clocks', 'Equipment'}
with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for n in names:
        for w in widths:
            pg = br.new_page(viewport={'width': w, 'height': 900}, device_scale_factor=1)
            errs, fails = [], []
            pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
            pg.on('console', lambda m: errs.append(m.text[:200]) if m.type == 'error' and '{{' not in m.text else None)
            pg.on('requestfailed', lambda r: fails.append(r.url[:100]))
            pg.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(body=CSS, content_type='text/css'))
            pg.route('https://fonts.gstatic.com/is-*', lambda r: r.fulfill(path=FONT + 'instrument-sans-latin-' + re.search(r'is-(\d+)', r.request.url).group(1) + '-normal.woff2', content_type='font/woff2'))
            pg.goto(f'http://127.0.0.1:{port}/{n}.dc.html'); pg.wait_for_timeout(1800)
            r = pg.evaluate(JS, [w, 'phone' if n.startswith('Phone') else 'board' if n.startswith('R2') else ''])
            words = [o for o in OLD if re.search(o, r['words'])]
            pg.screenshot(path=f'{D}/shots/{n}-{w}.png', full_page=True)
            dd = sorted(set(r['dash']))
            rep[f'{n}@{w}'] = {'err': errs[:4], 'fail': fails[:4], 'over': r['ov'][:8], 'nover': len(r['ov']), 'old': words, 'sideways': r['sw'] > w + 1 and n not in LAPTOP, 'ndash': len(r['dash']), 'dash': dd[:12], 'clip': r['clip'][:8], 'small': sorted(set(r['small']))[:12], 'nsmall': len(r['small'])}
            pg.close()
    br.close()
bad = {k: v for k, v in rep.items() if v['err'] or v['fail'] or v['nover'] or v['old'] or v['sideways'] or v['ndash'] or v['clip'] or v['nsmall']}
json.dump(rep, open(f'{D}/shots/report.json', 'w'), indent=1, ensure_ascii=False)
print(json.dumps(bad, indent=1, ensure_ascii=False) if bad else 'all clean')
print(len(rep), 'renders')

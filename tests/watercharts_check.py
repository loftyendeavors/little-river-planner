"""Verify shared water & steering pieces (js/watercharts.js) at 1440 and 390 px against STYLE.md section 6 (#857)."""
import functools
import http.server
import json
import os
import re
import sys
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright

REPO = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent
SHOT_DIR = Path(sys.argv[2]).resolve() if len(sys.argv) > 2 else None

OLD_WORDS = [
    r'\bfullness\b',
    r'dry line',
    r'how full the ground',
    r'\bHold\b',
    r'Hold back',
    r'7-day',
    r'last 7 days',
    r'Water soon',
    r'\bgot\b',
    r'\bmoves?\b',
    r'\bMoves?\b',
    r'\b[Dd]ashed\b',
    r'\b[Dd]otted\b',
    r'\bahead\b',
    r'\bkeeps\b(?! running)',
    r'That’s full',
    r"That's full",
    r'\b[Ii]nputs?\b',
    r'(?<![\w-])4×10\b',
    r'\b\d+ × \d+\b(?! runs| ft)',
    r'Keep it here',
    r'scale ›',
    r'Set its strength',
    r'days left',
]

AUDIT_JS = r"""(width) => {
  const out = {
    overlaps: [],
    clips: [],
    dashes: [],
    smallSvgText: [],
    smallTargets: [],
    aimBandsTooThin: [],
    leakRedUsed: [],
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    text: '',
    hooks: {},
    unicodeKeyDots: false,
  };

  const hookNames = [
    'wc-strip', 'wc-strip-key', 'wc-pill', 'wc-pill-pair',
    'wc-badge', 'wc-zone-chart', 'wc-forecast-arrow',
    'wc-ppm-chart', 'wc-needs-num', 'wc-offline', 'wc-key'
  ];
  for (const name of hookNames) {
    out.hooks[name] = document.querySelectorAll('[data-hook="' + name + '"]').length;
  }

  const keyEls = [...document.querySelectorAll('[data-hook="wc-strip-key"], [data-hook="wc-strip"]')];
  for (const el of keyEls) {
    if (/[○●]/.test(el.textContent || '')) {
      out.unicodeKeyDots = true;
    }
  }

  const svgs = [...document.querySelectorAll('svg')];
  for (const sv of svgs) {
    const q = sv.getBoundingClientRect();
    if (q.width === 0 || q.height === 0) continue;
    const vb = sv.viewBox && sv.viewBox.baseVal;
    const scale = vb && vb.width ? q.width / vb.width : 1;
    const texts = [...sv.querySelectorAll('text')]
      .filter(t => t.textContent.trim())
      .map(t => ({
        el: t,
        text: t.textContent.trim(),
        rect: t.getBoundingClientRect(),
        fs: parseFloat(t.getAttribute('font-size') || getComputedStyle(t).fontSize || '0') * scale,
      }))
      .filter(o => o.rect.width > 0 && o.rect.height > 0);

    for (let i = 0; i < texts.length; i++) {
      for (let j = i + 1; j < texts.length; j++) {
        const a = texts[i].rect;
        const b = texts[j].rect;
        const ix = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const iy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (ix > 2 && iy > 3) {
          out.overlaps.push(texts[i].text + ' | ' + texts[j].text);
        }
      }
    }

    for (const item of texts) {
      const r = item.rect;
      if (q.width >= 60 && (r.left < q.left - 3 || r.right > q.right + 3 || r.top < q.top - 3 || r.bottom > q.bottom + 3)) {
        out.clips.push(item.text.slice(0, 40) + ' @ ' + (sv.getAttribute('aria-label') || '').slice(0, 36));
      }
      const minFs = width <= 420 ? 10.45 : 9.95;
      if (item.fs > 0 && item.fs < minFs) {
        out.smallSvgText.push(item.text.slice(0, 30) + ' ' + item.fs.toFixed(1) + 'px');
      }
    }

    for (const el of sv.querySelectorAll('*')) {
      const d = el.getAttribute('stroke-dasharray');
      const st = el.getAttribute('stroke');
      const sw = parseFloat(el.getAttribute('stroke-width') || '0');
      if (d && d !== 'none' && d.trim() && st && st !== 'none' && sw > 0) {
        out.dashes.push('svg ' + el.tagName + ' ' + d);
      }
      const fill = (el.getAttribute('fill') || '').toLowerCase();
      const stroke = (st || '').toLowerCase();
      if (fill === '#d92d20' || stroke === '#d92d20') {
        out.leakRedUsed.push('svg ' + el.tagName);
      }
    }

    if (sv.dataset.hook === 'wc-ppm-chart') {
      const bands = [...sv.querySelectorAll('rect')].filter(r => (r.getAttribute('fill') || '').toLowerCase() === '#d7ecdd');
      for (const band of bands) {
        const rect = band.getBoundingClientRect();
        if (rect.width > 20 && rect.height < 8.8) {
          out.aimBandsTooThin.push(rect.height.toFixed(1) + 'px');
        }
      }
    }
  }

  for (const el of document.querySelectorAll('body *')) {
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) continue;
    const cs = getComputedStyle(el);
    for (const side of ['Top', 'Right', 'Bottom', 'Left']) {
      if (/dash|dot/i.test(cs['border' + side + 'Style']) && parseFloat(cs['border' + side + 'Width']) > 0) {
        out.dashes.push('border ' + el.tagName + ' ' + (el.className || ''));
      }
    }
    if (/dash|dot/i.test(cs.outlineStyle) && parseFloat(cs.outlineWidth) > 0) {
      out.dashes.push('outline ' + el.tagName + ' ' + (el.className || ''));
    }
    if (cs.color === 'rgb(217, 45, 32)' || cs.backgroundColor === 'rgb(217, 45, 32)') {
      out.leakRedUsed.push('css ' + el.tagName + ' ' + (el.className || ''));
    }
  }

  if (width <= 420) {
    const interactive = document.querySelectorAll('[data-hook="wc-key"], button[data-hook="wc-offline"], a[data-hook="wc-offline"]');
    for (const el of interactive) {
      const rect = el.getBoundingClientRect();
      if (rect.height < 43.5) {
        out.smallTargets.push((el.textContent || '').trim().slice(0, 30) + ' ' + rect.height.toFixed(1) + 'px');
      }
    }
  }

  const svgTexts = [...document.querySelectorAll('svg text')].map(t => t.textContent.trim()).join(' ');
  out.text = (document.body.innerText || '') + ' ' + svgTexts;
  return out;
}"""


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(REPO)))
threading.Thread(target=server.serve_forever, daemon=True).start()
passed, failed, details = [], [], []


def check(label, ok, detail=None):
    (passed if ok else failed).append(label)
    if not ok and detail is not None:
        details.append({'check': label, 'detail': detail})


try:
    if SHOT_DIR:
        SHOT_DIR.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for width in (1440, 390):
            height = 900 if width >= 1000 else 844
            page = browser.new_page(viewport={'width': width, 'height': height}, device_scale_factor=1)
            page_errors, req_fails = [], []
            page.on('pageerror', lambda e: page_errors.append(str(e)[:200]))
            page.on('console', lambda m: page_errors.append(m.text[:200]) if m.type == 'error' else None)
            page.on('requestfailed', lambda r: req_fails.append(r.url[:120]))

            page.goto(f'http://127.0.0.1:{server.server_port}/tests/watercharts_check.html', wait_until='networkidle')
            page.evaluate('() => document.fonts ? document.fonts.ready : Promise.resolve()')
            page.wait_for_timeout(150)

            res = page.evaluate(AUDIT_JS, width)
            if SHOT_DIR:
                page.screenshot(path=str(SHOT_DIR / f'watercharts-{width}.png'), full_page=True)

            tag = f'@{width}px'
            check(f'{tag}: zero script or console errors and zero failed requests',
                  not page_errors and not req_fails,
                  {'errors': page_errors, 'reqFails': req_fails})
            check(f'{tag}: zero dashed or dotted strokes or borders anywhere',
                  len(res['dashes']) == 0,
                  res['dashes'][:8])
            check(f'{tag}: zero overlapping SVG labels',
                  len(res['overlaps']) == 0,
                  res['overlaps'][:8])
            check(f'{tag}: zero clipped or overflowing SVG labels',
                  len(res['clips']) == 0,
                  res['clips'][:8])
            min_label = '10.5 px' if width <= 420 else '10 px'
            check(f'{tag}: all SVG chart text is at least {min_label}',
                  len(res['smallSvgText']) == 0,
                  res['smallSvgText'][:8])
            check(f'{tag}: no sideways scroll',
                  res['scrollWidth'] <= width + 1,
                  {'scrollWidth': res['scrollWidth'], 'width': width})
            if width <= 420:
                check(f'{tag}: interactive keys and chips are at least 44 px tall',
                      len(res['smallTargets']) == 0,
                      res['smallTargets'][:8])

            old_found = [pat for pat in OLD_WORDS if re.search(pat, res['text'])]
            check(f'{tag}: zero retired STYLE.md section 3 words',
                  len(old_found) == 0,
                  old_found)

            check(f'{tag}: all 7 pieces render with expected hooks',
                  all(count > 0 for count in res['hooks'].values()),
                  res['hooks'])
            check(f'{tag}: strip key draws SVG marks instead of typed Unicode circles',
                  not res['unicodeKeyDots'],
                  res['unicodeKeyDots'])
            check(f'{tag}: ppm chart aim bands are at least 9 px tall',
                  len(res['aimBandsTooThin']) == 0,
                  res['aimBandsTooThin'])
            check(f'{tag}: leak red #d92d20 is never used on non-leak pieces',
                  len(res['leakRedUsed']) == 0,
                  res['leakRedUsed'][:8])

            required_phrases = [
                'Root zone:', 'now', 'Sunday', 'Too dry', 'Ideal', 'Too wet',
                '42 min, Thu off', 'at its max', '3 min × 9 runs',
                'More, a little · one reading', 'No change',
                'estimated', 'max 90 min a day', 'off', 'forecast',
                'ppm', 'rising', 'steady', 'falling', 'no test',
                'offline since 5:12 am', 'Mark full', 'Mark refill point',
            ]
            if width >= 1000:
                required_phrases.extend(['0.18 in a day', '1.10 in a week', 'readings disagree'])
            else:
                required_phrases.extend(['1.10 in', 'readings', 'disagree'])
            missing_words = [w for w in required_phrases if w not in res['text']]
            check(f'{tag}: expected plain words and units are present on all 7 pieces',
                  len(missing_words) == 0,
                  missing_words)
            page.close()

        # Also verify js/watercharts.js loads cleanly inside index.html
        app_page = browser.new_page(viewport={'width': 1280, 'height': 900})
        app_errs = []
        app_page.on('pageerror', lambda e: app_errs.append(str(e)[:200]))
        app_page.goto(f'http://127.0.0.1:{server.server_port}/index.html', wait_until='domcontentloaded')
        app_page.wait_for_function('Boolean(window.LRFWaterCharts)')
        exports = app_page.evaluate("""() => {
          const W = window.LRFWaterCharts || {};
          return ['strip', 'stripKey', 'pill', 'pillPair', 'directionBadge',
                  'drawForecastArrow', 'forecastArrow', 'zoneChart', 'ppmChart',
                  'needsBadge', 'offlineChip', 'actionKey']
            .filter(k => typeof W[k] !== 'function');
        }""")
        check('index.html loads LRFWaterCharts with every drawing function and zero page errors',
              not app_errs and len(exports) == 0,
              {'errors': app_errs, 'missing': exports})
        app_page.close()
        browser.close()
finally:
    server.shutdown()

print(json.dumps({'passed': len(passed), 'of': len(passed) + len(failed), 'failed': failed, 'details': details}, ensure_ascii=False))
sys.exit(0 if not failed else 1)

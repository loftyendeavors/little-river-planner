"""What lies behind the Map (js/mapback.js, js/mapland.js, js/mapterrace.js, js/mapscene.js), on the made-up farm in a real browser.

A farm without heights stands on fields and is offered the drawn pictures and no greens; with a place it stands on its own land; every choice changes the
Map at once and is there after a reload, the grower's photo too; the strength moves the lines alone and paints nothing again; the
smallest words on both greens, on the terraces and on the drawn pictures at their fullest keep a contrast of 4 to 1, those round an opened garden and on a
garden's own ground too; the card beside the zoom sets the strength and swaps the picture; and the land is seen behind the Map only, while a drawn picture lies pale
behind the other pages. A phone's Map has the faint land of its other pages behind it, and its farm page offers the drawn pictures.
usage: python3 -I mapback_check.py <app-dir> <shots-dir>
"""
import functools
import http.server
import io
import json
import sys
import threading
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=sys.argv[1]))
threading.Thread(target=server.serve_forever, daemon=True).start()
shots = Path(sys.argv[2])
shots.mkdir(parents=True, exist_ok=True)
passed, failed = [], []
# a ridge, two hills and a pond (level ground) under an invented place: 90 feet from the lowest to the highest
START = """place => { let state; Object.defineProperty(window, 'LRFLand', { configurable: true, get: () => state, set: v => { state = v; v.of = async at => { if (!at) return null;
    const cols = 260, rows = 170, hill = (c, r, x, y, w, h) => h * Math.exp(-(((c - x) / w) ** 2 + ((r - y) / w) ** 2)), m = new Float32Array(cols * rows);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) m[r * cols + c] = Math.hypot(c - 118, (r - 104) * 1.6) < 13 ? 3 : 4 + hill(c, r, 150, 70, 30, 24) + hill(c, r, 96, 60, 22, 14) + 3 * Math.sin(c / 17) + 2 * Math.cos(r / 11);
    return { lat: at.lat, lon: at.lon, cols, rows, step: 10, m }; }; } }); }"""
SETTLED = "window.LRFMapPage && LRFMapPage.lay() && document.querySelector('#mapPage').hasAttribute('data-ready') && LRFMapPage.studio().idle()"
KEPT = "JSON.parse(localStorage.getItem('lrf-next:behind-map') || 'null')"
# the words on the land with their own ink, and where they stand
WORDS = """() => [...document.querySelectorAll('.np-map .np-head > h1, .np-map-name, .np-map-name span, .np-map-day small')].filter(x => x.checkVisibility() && x.textContent.trim()).map(x => { const r = x.getBoundingClientRect(); return { said: x.textContent, ink: getComputedStyle(x).color.match(/[\\d.]+/g).slice(0, 3).map(Number), at: [r.left, r.top, r.right, r.bottom] }; }).filter(w => w.at[0] >= 0 && w.at[1] >= 0 && w.at[2] <= innerWidth && w.at[3] <= innerHeight && w.at[2] - w.at[0] > 2)"""


def check(label, result, detail=None):
    (passed if result else failed).append(label)
    if not result and detail is not None:
        print('   ', label, '::', str(detail)[:900], file=sys.stderr)


def light(rgb):
    parts = [v / 255 for v in rgb[:3]]
    return sum(k * (v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4) for k, v in zip((0.2126, 0.7152, 0.0722), parts))


def against(a, b):
    a, b = sorted((light(a), light(b)), reverse=True)
    return (a + 0.05) / (b + 0.05)


def reads(ink, ground):
    """The contrast at the worst spot under a word, leaving out the outermost 2 in 100: a layer's thin edge that runs through it."""
    spots = sorted(against(ink, c) for c in zip(*[iter(ground.tobytes())] * 3))
    return spots[len(spots) // 50]


try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path='/usr/bin/google-chrome')
        for width, height in ((1480, 900),):
            size = f'at {width}'
            context = browser.new_context(viewport={'width': width, 'height': height}, service_workers='block', reduced_motion='reduce')
            page = context.new_page()
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.add_init_script(f'({START})()')

            def opened(page=page):
                page.goto(f'http://127.0.0.1:{server.server_port}/')
                page.wait_for_function('window.LRFApp && LRFApp.state.ready')
                page.evaluate("LRFApp.setView('map')")
                page.wait_for_function(SETTLED)
                page.wait_for_function("(JSON.parse(localStorage.getItem('lrf-next:behind-map')) || {}).look === 'plain' || document.querySelector('.np-map').dataset.land")

            def look():
                return page.evaluate("document.querySelector('.np-map').dataset.land || ''")

            def pictures(n):
                page.wait_for_function(f"document.querySelectorAll('.np-behind canvas').length === {n}")

            opened()
            page.evaluate('LRFMapPage.behind()')
            page.wait_for_selector('[data-hook="behind-map"][open]')
            offered = page.evaluate("[...document.querySelectorAll('.np-behind-looks [data-look]')].filter(b => b.checkVisibility()).map(b => b.dataset.look)")
            check(f'without heights: fields, and no greens to choose, {size}', look() == 'fields' and offered == ['pads', 'valley', 'swell', 'photo', 'fields', 'plain'], [look(), offered])
            page.evaluate("LRFApp.setPlace({ lat: 40, lon: -100, name: 'Example' })")
            opened()
            check(f'with a place: the land in Rich green, two pictures, {size}', look() == 'rich' and page.locator('.np-behind canvas').count() == 2, look())
            page.evaluate('LRFMapPage.behind()')
            page.wait_for_selector('[data-look="deep"]')
            page.wait_for_function("/every \\d/.test(document.querySelector('.np-behind-shows small').textContent)")

            def drawn(change):
                before = page.evaluate("() => { window.wasLand = document.querySelector('.np-behind > div'); }")
                change()
                page.wait_for_function("document.querySelector('.np-behind > div') !== wasLand && document.querySelectorAll('.np-behind > div').length === 1", timeout=8000)
                return before

            page.locator('[data-ground="soil"]').click()
            page.wait_for_function("LRFMapPage.studio().ground === 'soil-light' && LRFMapPage.studio().idle()")
            for name in ('Height lines', 'Water'):
                drawn(lambda: page.get_by_role('switch', name=name).click())
            drawn(lambda: page.get_by_role('button', name='Wider').click())
            kept = page.evaluate(KEPT)
            check(f'each switch and Wider draw the land again and are kept, {size}', [kept[k] for k in ('lines', 'water', 'wide')] == [False, False, True], kept)
            same = page.evaluate("""() => { const now = document.querySelector('.np-behind > div'), s = document.querySelector('[data-hook="behind-strength"]'); s.value = 30; s.dispatchEvent(new Event('input')); return [document.querySelector('.np-behind > div') === now, now.firstElementChild.style.opacity, now.lastElementChild.style.opacity]; }""")
            check(f'the strength moves the lines alone, and paints nothing again, {size}', same == [True, '', '0.3'], same)
            opened()
            check(f'the choices are there after a reload, {size}', page.evaluate(KEPT) == {**kept, 'strength': 0.3} and kept['gardens'] == 'soil' and page.evaluate("LRFMapPage.studio().ground") == 'soil-light' and page.evaluate("document.querySelector('.np-behind canvas:last-child').style.opacity") == '0.3', page.evaluate(KEPT))

            # both greens and the terraces as they start, and the drawn pictures at their fullest, under the smallest words on them
            for green in ('rich', 'deep', 'terraces', 'pads', 'valley', 'swell'):
                page.evaluate("([look, strength]) => localStorage.setItem('lrf-next:behind-map', JSON.stringify({ look, strength }))", [green, 1 if green in ('pads', 'valley', 'swell') else 0.6])
                opened()
                page.wait_for_timeout(100)
                words = page.evaluate(WORDS)
                # an opened garden: the words under its card are part of its picture, so they are told from the land by what they change on it
                foot = page.evaluate('''async () => {
                  const { acts, lay, studio } = LRFMapPage, garden = acts().garden;
                  garden.open(lay().gardens.find(g => g.kind === 'beds' && !garden.laid(g).level && !garden.laid(g).beside), { plain: true });
                  return true;
                }''') and page.wait_for_function('''() => {
                  const el = document.querySelector('.np-open'), behind = document.querySelector('.np-behind');
                  if (!el || el.style.opacity !== '1' || !LRFMapPage.studio().idle() || getComputedStyle(behind, '::after').opacity !== '1') return null;
                  const r = el.getBoundingClientRect();
                  return [r.left, r.bottom + 12, r.right, r.bottom + 60];
                }''').json_value()
                said = Image.open(io.BytesIO(page.screenshot())).convert('RGB').crop([round(v) for v in foot])
                page.evaluate("document.querySelector('.np-open').style.visibility = 'hidden'")
                bare = Image.open(io.BytesIO(page.screenshot())).convert('RGB').crop([round(v) for v in foot])
                page.evaluate("LRFMapPage.acts().garden.close(true)")
                spots = sorted((against(a, b) for a, b in zip(*(zip(*[iter(x.tobytes())] * 3) for x in (said, bare))) if a != b), reverse=True)
                ink = spots[len(spots) // 20] if len(spots) > 200 else 0
                check(f'words under an opened garden stand 4 to 1 on {green}, {size}', ink >= 4, [round(ink, 2), len(spots)])
                # white words beside short beds stand on the garden's own ground, green glass or soil: read off between two beds
                page.evaluate('LRFMapPage.behind()')
                for ground in ('soil', 'glass'):
                    page.locator(f'[data-ground="{ground}"]').click()
                    page.wait_for_function(f"LRFMapPage.studio().ground.startsWith('{ground}') && LRFMapPage.studio().idle()")
                    page.evaluate("document.querySelector('.np-behind-choices').style.visibility = 'hidden'")
                    page.wait_for_timeout(100)
                    ink, spots = page.evaluate('''() => { const view = LRFMapPage.view(), at = view.host.getBoundingClientRect();
                      const between = g => g.beds.slice(1).map((b, i) => { const [p, q] = [g.beds[i].q, b.q], across = q[0] >= p[0] + p[2];   // the strip of ground between two beds, near its start
                        return across ? [(p[0] + p[2] + q[0]) / 2, Math.max(p[1], q[1]) + p[3] * 0.06, 0, 0] : [Math.max(p[0], q[0]) + p[2] * 0.06, (p[1] + p[3] + q[1]) / 2, 0, 0]; });
                      return [getComputedStyle(document.querySelector('.np-map')).getPropertyValue('--np-ground-ink'), LRFMapPage.lay().gardens.filter(g => g.kind === 'beds' && !g.house).flatMap(g => between(g).filter(([x, y]) => !g.beds.some(b => x > b.q[0] - 0.5 && x < b.q[0] + b.q[2] + 0.5 && y > b.q[1] - 0.5 && y < b.q[1] + b.q[3] + 0.5))).map(q => view.screen(q)).map(([x, y]) => [at.left + x, at.top + y])]; }''')
                    shot, white = Image.open(io.BytesIO(page.screenshot())).convert('RGB'), [int(ink.strip()[i:i + 2], 16) for i in (1, 3, 5)]
                    stand = sorted(against(white, shot.getpixel((round(x), round(y)))) for x, y in spots)
                    check(f'words on {ground} keep 4 to 1 on {green}, {size}', len(stand) > 5 and stand[0] >= 4, [round(v, 2) for v in stand[:4]])
                    print(f'    worst contrast on {ground}, {green} {size}: {stand[0]:.2f}', file=sys.stderr)
                    # a house's roof is lit, so its floor is shaded under a word: read where the words lie, on each kind of house, with the words themselves left out
                    under = page.evaluate('''() => ['glass', 'tunnel', 'shade'].map(house => { const c = document.createElement('canvas'), g = c.getContext('2d'), seen = []; c.width = 900; c.height = 700;
                      g.fillText = (t, x, y) => { const m = g.getTransform(), w = g.measureText(t).width; for (const f of [0.1, 0.3, 0.5, 0.7, 0.9]) { const p = m.transformPoint(new DOMPoint(x + w * f, y - 4)); seen.push([p.x, p.y]); } };
                      const word = ['Red tomatoes'], one = (id, q, level) => ({ id, q, level, state: 'open', word, crops: [], parts: [], number: '' });
                      const spec = { kind: 'beds', house, sheet: [10, 10, 150, 90], thick: 15, beds: [one('a', [20, 20, 15, 40], false), one('b', [70, 20, 15, 40], false), one('c', [100, 80, 8, 12], true)] };
                      LRFMapDraw.garden(g, spec, { S: 3, dpr: 1 });
                      return seen.map(([x, y]) => [...g.getImageData(Math.round(x), Math.round(y), 1, 1).data].slice(0, 3)); })''')
                    dim = [min(against(white, tuple(px)) for px in house) if house else 0 for house in under]
                    check(f'words on the floor of a house keep 4 to 1 on {ground}, {green}, {size}', min(dim) >= 4, [round(v, 2) for v in dim] + [[len(h) for h in under]])
                    page.evaluate("document.querySelector('.np-behind-choices').style.visibility = ''")
                page.add_style_tag(content='body > :not(.np-behind) { visibility: hidden !important; } body > :not(.np-behind) * { visibility: hidden !important; }')
                land = Image.open(io.BytesIO(page.screenshot())).convert('RGB')
                land.save(shots / f'land-{green}-{width}.png')
                worst = min(((reads(w['ink'], land.crop([round(v) for v in w['at']])), w['said']) for w in words), default=(0, 'no words'))
                check(f'words on {green} keep 4 to 1, {size}', len(words) > 5 and worst[0] >= 4, worst)
                print(f'    worst contrast on {green} {size}: {worst[0]:.2f} ({worst[1]})', file=sys.stderr)

            # an older browser, with no painter's thread and no canvas off the page: the page paints the land itself
            alone = context.new_page()
            alone.on('pageerror', lambda e: errors.append(str(e)))
            alone.add_init_script(f'({START})(); window.Worker = class {{ constructor() {{ throw new Error("no thread"); }} }}; delete window.OffscreenCanvas;')
            for name in ('terraces', 'swell'):
                page.evaluate("look => localStorage.setItem('lrf-next:behind-map', JSON.stringify({ look }))", name)
                opened(alone)
                check(f'{name} painted by the page itself where there is no thread, {size}', alone.evaluate("!LRFMapPage.studio().apart && document.querySelectorAll('.np-behind canvas').length") == 2)
            alone.close()

            # the card beside the zoom
            opened()
            near = page.locator('.np-map-strip [aria-label="Background"]')
            near.click()
            slid = page.evaluate("""() => { const now = document.querySelector('.np-behind > div'), s = document.querySelector('[data-hook="near-strength"]'); s.value = 20; s.dispatchEvent(new Event('input')); return [document.querySelector('.np-behind > div') === now, now.lastElementChild.style.opacity]; }""")
            drawn(lambda: page.locator('.np-near [data-look="valley"]').click())
            kept = page.evaluate(KEPT)
            page.keyboard.press('Escape')
            check(f'the card beside the zoom sets the strength and swaps the picture, and Escape goes back to its key, {size}', slid == [True, '0.2'] and [kept['look'], kept['strength']] == ['valley', 0.2] and not page.locator('.np-near').is_visible() and near.evaluate('b => b === document.activeElement'), [slid, kept])
            page.evaluate("LRFApp.setView('sow')")
            page.wait_for_selector('.np-quiet[data-scene="valley"]')

            page.evaluate("localStorage.removeItem('lrf-next:behind-map')")
            opened()
            picture, sheet = io.BytesIO(), io.BytesIO()
            Image.linear_gradient('L').resize((3000, 1500)).convert('RGB').save(picture, 'PNG')
            Image.new('RGB', (1000, 600), (200, 30, 30)).save(sheet, 'PNG')
            near = page.locator('.np-map-strip [aria-label="Background"]')
            near.click()
            own = page.locator('.np-near [data-look="photo"]')
            offered = own.is_visible() and own.get_attribute('aria-label')
            page.set_input_files('#photosFile', {'name': 'layout.png', 'mimeType': 'image/png', 'buffer': sheet.getvalue()})
            page.wait_for_function("LRFApp.state.mapImageUrl.startsWith('blob:')")
            opened()
            near.click()
            page.wait_for_function("document.querySelector('.np-near [data-look=\"photo\"]').title === 'Your photo'")
            own.click()
            page.wait_for_function("document.querySelector('.np-map').dataset.land === 'photo'")
            pictures(1)
            red = page.evaluate("(() => { const c = document.querySelector('.np-behind canvas'), d = c.getContext('2d').getImageData(c.width / 2, c.height / 2, 1, 1).data; return d[0] > d[1] + 20; })()")
            check(f'the card beside the zoom offers the grower’s photo before there is one, and the photo the layout is drawn over needs no second adding, {size}', offered == 'Add your photo' and red and page.evaluate('LRFApp.backPhoto()') is None, [offered, red])
            page.evaluate('LRFMapPage.behind()')
            with page.expect_file_chooser() as asks:
                page.locator('.np-behind-choices').get_by_role('button', name='Change photo').click()
            asks.value.set_files({'name': 'farm.png', 'mimeType': 'image/png', 'buffer': picture.getvalue()})
            page.wait_for_function("(() => { const c = document.querySelector('.np-behind > div:last-child canvas'), d = c && c.getContext('2d').getImageData(c.width / 2, c.height / 2, 1, 1).data; return d && d[0] <= d[1]; })()")
            pictures(1)
            page.wait_for_function("LRFApp.backPhoto().then(t => !!t)")
            opened()
            check(f'the grower’s photo is there after a reload, {size}', look() == 'photo', look())
            page.evaluate("LRFSowView.openPage('farm')")
            page.wait_for_selector('.np-quiet')
            check(f'the other pages have the land in their own faint picture, not the Map’s, {size}', not page.locator('.np-behind').is_visible() and page.locator('#farmBehind').text_content().strip() == 'Your photo', page.locator('#farmBehind').text_content())
            page.locator('#farmBehind').click()
            page.wait_for_selector('[data-hook="behind-map"][open]')
            page.locator('[data-look="plain"]').click()
            page.wait_for_function("!document.querySelector('.np-behind canvas')")
            check(f'Plain takes it all away, {size}', look() == '', look())
            page.screenshot(path=str(shots / f'mapback-{width}.png'))
            check(f'no error on the page, {size}', not errors, errors)
            context.close()
        context = browser.new_context(viewport={'width': 390, 'height': 780}, service_workers='block', reduced_motion='reduce', has_touch=True, is_mobile=True)
        page = context.new_page()
        page.add_init_script(f"({START})(); if (!localStorage.getItem('lrf-next:behind-map')) localStorage.setItem('lrf-next:behind-map', JSON.stringify({{ look: 'deep' }}))")
        page.goto(f'http://127.0.0.1:{server.server_port}/')
        page.wait_for_function('window.LRFApp && LRFApp.state.ready')
        page.evaluate("LRFApp.setPlace({ lat: 40, lon: -100, name: 'Example' }); LRFApp.setView('map')")
        page.wait_for_selector('#mapPage[data-ready]')
        page.wait_for_selector('.np-quiet canvas', state='attached')
        faint = page.evaluate("[document.querySelector('.np-quiet').checkVisibility(), document.querySelector('.np-map').dataset.land || '']")
        page.evaluate("LRFSowView.openPage('farm')")
        page.wait_for_selector('#farmName')
        page.locator('#farmBehind').click()
        page.locator('[data-hook="background"] [data-look="swell"]').click()
        page.wait_for_selector('.np-quiet[data-scene="swell"]', state='attached')
        page.reload()
        page.wait_for_selector('.np-quiet[data-scene="swell"]', state='attached')
        check('a phone’s Map has the faint land behind it, and its farm page changes it for a drawn picture that stays', faint == [True, ''] and page.evaluate(KEPT)['look'] == 'swell', faint)
        context.close()
        browser.close()
except Exception as e:  # a step that never came is a failed check, said with its reason
    failed.append(f'the walk ended early: {str(e)[:400]}')
print(json.dumps({'passed': len(passed), 'of': len(passed) + len(failed), 'failed': failed}))
sys.exit(1 if failed else 0)

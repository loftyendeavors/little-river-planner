"""The chef's page of a chef link, walked and measured (chef link, round 10; sample data, nothing is sent).
usage: python3 tests/chef_link_check.py <the sample page, e.g. http://127.0.0.1:8787/sample/> [shots-dir]
Run against `npx wrangler@4.173.1 dev -c chef/wrangler.jsonc` with stand-in photos in its local bucket
(tests/chef_local_photos.py), or against the live Worker.

What a chef relies on: the interview (one card a crop type, varieties all reachable, answers on the first screen, Redo),
the Harvest Calendar (Season and Month only, varieties opening under a crop, the kinds offered), asking for an amount
(never above the plan's figure, never below the crop's minimum), one Review & send (edit, remove, send, withdraw, restore),
Text Joshua, and the states (withdrawn, offline, one kind, no photo, a long name, an empty week).
Measured, not by eye, at 320, 390, 768 and 1440 px: every size, gap, padding and corner on DESIGN.md's scale, 44 px targets,
nothing off the side, no figure split from its unit, no button label broken over two lines, every photo at least as many
pixels as it is shown (x2 on phones), text at 4.5:1, lazy loading below the first screen.
"""
import json, sys, urllib.request
from playwright.sync_api import sync_playwright

BASE = sys.argv[1].rstrip('/') + '/'
ORIGIN = BASE.split('/sample')[0]
SHOTS = sys.argv[2] if len(sys.argv) > 2 else None
results, failed = [], []
def check(name, ok, detail=''):
    results.append(('ok   ' if ok else 'FAIL ') + name + ('' if ok else '  ' + str(detail)[:400]))
    if not ok: failed.append(name)

snap = json.load(urllib.request.urlopen(BASE + 'snapshot.json'))
index = json.load(urllib.request.urlopen(ORIGIN + '/photos/index.json'))['photos']
KEY = 'lrf-chef:sample:' + snap['restaurant']['id'] + ':' + snap['mondays'][0]
first = lambda w: next((i for i, x in enumerate(w) if x), 10**9)
veg = sorted([c for c in snap['crops'] if c['kind'] == 'veg'], key=lambda c: first(c['weekly']))
flowers = sorted([c for c in snap['crops'] if c['kind'] == 'flower'], key=lambda c: first(c['weekly']))
mixes = snap.get('trays', {}).get('mixes', [])
CARDS = len(veg) + len(flowers) + (1 if mixes else 0)
MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
def md(i):
    y, m, d = snap['mondays'][i].split('-'); return MON[int(m)-1] + ' ' + str(int(d))
def floor_to(c, n):
    s = 0.5 if c['unit'] == 'lb' and n < 10 else 1
    return int(n / s + 1e-9) * s

MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December']
def goto_month(pg, week):
    """Month view on the month holding week index `week`."""
    target = MONTHS[int(snap['mondays'][week][5:7]) - 1] + ' ' + snap['mondays'][week][:4]
    if pg.locator('.switch button[aria-pressed=true]').inner_text() != 'Month': pg.click('.switch >> text=Month')
    while pg.locator('[aria-label="Previous month"]').is_enabled(): pg.click('[aria-label="Previous month"]')
    for _ in range(14):
        if pg.inner_text('h1') == target: return
        pg.click('[aria-label="Next month"]')

def finished(pg, picks=None):
    pg.evaluate("([k, p]) => localStorage.setItem(k, JSON.stringify({step:0,status:'done',picks:p||{},hearts:{},requests:[],batches:[]}))", [KEY, picks or {}])

def shot(pg, name):
    if SHOTS: pg.screenshot(path=f'{SHOTS}/{name}.png')

# ---------- the measures ----------
MEASURE = r"""
(phone) => {
  const TYPE = [11, 13, 15, 18, 24, 32], SPACE = [0, 4, 8, 12, 16, 24, 32], CORNER = [0, 4, 8, 12, 20];
  const out = { type: [], weight: [], space: [], corner: [], target: [], off: [], split: [], wrap: [], pixels: [], contrast: [], lazy: [] };
  const seen = el => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && !el.closest('[aria-hidden=true]') };
  const name = el => (el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : el.tagName.toLowerCase()) + ' "' + (el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 24) + '"';
  const lum = c => { const v = c.match(/[\d.]+/g).slice(0, 3).map(x => { x = x / 255; return x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4 }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2] };
  const alpha = c => { const m = c.match(/[\d.]+/g); return m && m.length > 3 ? +m[3] : 1 };
  const bgOf = el => { for (let e = el; e; e = e.parentElement) { const b = getComputedStyle(e).backgroundColor; if (alpha(b) > .5) return b; } return 'rgb(239,241,238)' };
  const clipBox = el => { for (let e = el.parentElement; e; e = e.parentElement) { const s = getComputedStyle(e); if (/(auto|scroll|hidden)/.test(s.overflowX) && e.scrollWidth > e.clientWidth + 1) return e.getBoundingClientRect(); } return null };
  for (const el of document.querySelectorAll('body *')) {
    if (!seen(el) || el.closest('svg')) continue;
    const s = getComputedStyle(el), r = el.getBoundingClientRect();
    const text = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
    if (text && !TYPE.includes(parseFloat(s.fontSize))) out.type.push(name(el) + ' ' + s.fontSize);
    if (text && !['400', '600'].includes(s.fontWeight)) out.weight.push(name(el) + ' ' + s.fontWeight);
    for (const p of ['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft']) if (!SPACE.includes(parseFloat(s[p]))) out.space.push(name(el) + ' ' + p + ' ' + s[p]);
    for (const g of ['rowGap', 'columnGap']) if (s[g] !== 'normal' && !SPACE.includes(parseFloat(s[g]))) out.space.push(name(el) + ' ' + g + ' ' + s[g]);
    for (const c of ['borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomLeftRadius', 'borderBottomRightRadius']) {
      const v = s[c].endsWith('%') ? parseFloat(s[c]) / 100 * Math.min(r.width, r.height) : parseFloat(s[c]);
      if (!CORNER.includes(v) && !(v >= Math.min(r.width, r.height) / 2 - .5)) out.corner.push(name(el) + ' ' + c + ' ' + s[c]);
    }
    if (el.matches('button, a[href], input, textarea, [role=button]') && !el.disabled && (r.width < 43.5 || r.height < 43.5)) out.target.push(name(el) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
    const box = clipBox(el) || { left: 0, right: innerWidth };
    if (s.position !== 'fixed' && (r.right > Math.min(box.right, innerWidth) + .5 || r.left < Math.max(box.left, 0) - .5) && !clipBox(el)) out.off.push(name(el) + ' ' + Math.round(r.left) + '–' + Math.round(r.right));
    const lines = e => { const tops = []; const walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); let n;
      while ((n = walk.nextNode())) { if (!n.textContent.trim() || n.parentElement.closest('svg, .badge')) continue; const rg = document.createRange(); rg.selectNodeContents(n);
        for (const q of rg.getClientRects()) if (q.width > 0 && !tops.some(t => Math.abs(t - q.top) < 4)) tops.push(q.top); }
      return tops.length };
    if (el.matches('.nowrap, .cell b, .cell small, .figs b, .price, .cols span') && lines(el) > 1) out.split.push(name(el));
    if (el.matches('.btn, .quiet, .chip, .switch button, .key, .cell b') && el.innerText.trim() && lines(el) > 1) out.wrap.push(name(el));
    if (el.tagName === 'IMG' && el.complete && el.naturalWidth) {
      // the file's own pixels (a srcset image reports a density-corrected naturalWidth), and the drawn size, zoom included
      const realW = +(el.currentSrc.match(/-(\d+)\.jpg$/) || [0, el.naturalWidth])[1], realH = realW * el.naturalHeight / el.naturalWidth;
      const need = Math.max(r.width / realW, r.height / realH) * (phone ? 2 : 1);
      if (need > 1.001) out.pixels.push(name(el) + ' ' + el.currentSrc.split('/').pop() + ' shown ' + Math.round(r.width) + 'x' + Math.round(r.height) + ' from ' + realW + 'x' + Math.round(realH));
    }
    if (el.tagName === 'IMG' && r.top > innerHeight && el.loading !== 'lazy') out.lazy.push(el.currentSrc.split('/').pop());
    if (text && !el.closest(':disabled') && parseFloat(s.opacity) === 1) {
      const fg = lum(s.color), bg = lum(bgOf(el)); const ratio = (Math.max(fg, bg) + .05) / (Math.min(fg, bg) + .05);
      if (ratio < 4.5) out.contrast.push(name(el) + ' ' + ratio.toFixed(2));
    }
  }
  out.scroll = document.documentElement.scrollWidth > innerWidth + .5 ? document.documentElement.scrollWidth : 0;
  return out;
}
"""
def measured(pg, width, where):
    m = pg.evaluate(MEASURE, width < 720)
    tag = f'[{width}] {where}: '
    check(tag + 'nothing runs off the side', not m['scroll'] and not m['off'], (m['scroll'], m['off'][:6]))
    check(tag + 'every type size is on the scale (11/13/15/18/24/32), two weights', not m['type'] and not m['weight'], m['type'][:6] + m['weight'][:6])
    check(tag + 'every padding and gap is on the scale (4/8/12/16/24/32)', not m['space'], m['space'][:8])
    check(tag + 'every corner is on the scale (4/8/12/20/pill)', not m['corner'], m['corner'][:8])
    check(tag + 'every target is at least 44 px', not m['target'], m['target'][:8])
    check(tag + 'no figure is split from its unit, no button label breaks', not m['split'] and not m['wrap'], m['split'][:6] + m['wrap'][:6])
    check(tag + 'every photo has the pixels it is shown at' + (' (x2 on a phone)' if width < 720 else ''), not m['pixels'], m['pixels'][:6])
    check(tag + 'text is at 4.5:1 or better', not m['contrast'], m['contrast'][:8])
    check(tag + 'photos below the first screen load lazily', not m['lazy'], m['lazy'][:6])

def page(b, w, h, phone=None):
    ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2 if (w < 720 if phone is None else phone) else 1)
    pg = ctx.new_page()
    errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'favicon' not in m.text else None)
    pg.errors = errors
    return ctx, pg

def wait_images(pg):
    pg.wait_for_function("[...document.images].filter(i => i.loading !== 'lazy' || i.getBoundingClientRect().top < innerHeight).every(i => i.complete)", timeout=15000)

def answers_fit(pg):
    return pg.evaluate("() => [...document.querySelectorAll('.answers .btn, .later')].every(e => { const r = e.getBoundingClientRect(); return r.bottom <= innerHeight && r.top >= 0 })")

# ---------- the interview ----------
def interview(b, w, h):
    ctx, pg = page(b, w, h)
    pg.goto(BASE); pg.wait_for_selector('#cardName')
    check(f'[{w}x{h}] a first visit opens on the interview, Vegetables 1 of {len(veg)}', pg.inner_text('.count').replace('\n', ' ').strip() == f'Vegetables 1 of {len(veg)}', pg.inner_text('.count'))
    check(f'[{w}x{h}] no question line and no line under the card', 'Would you use this' not in pg.inner_text('body') and 'personalizes' not in pg.inner_text('body'))
    fits, reach, keyboard = [], [], []
    for n in range(CARDS):
        name = pg.inner_text('#cardName').strip()
        wait_images(pg)
        if not answers_fit(pg): fits.append(name)
        if n == 0: measured(pg, w, 'the interview card'); shot(pg, f'{w}-interview-first')
        tiles = pg.locator('.tile')
        count = tiles.count()
        if count:
            want = int(pg.inner_text('.varHead b').split()[0])
            if want != count: reach.append(f'{name}: says {want}, shows {count}')
            seen = set()
            row = pg.locator('.tiles')
            for _ in range(8):
                seen |= set(pg.evaluate("() => { const box = document.querySelector('.tiles').getBoundingClientRect(); return [...document.querySelectorAll('.tile')].map((t, i) => [t.getBoundingClientRect(), i]).filter(([r]) => r.left >= box.left - 5 && r.right <= box.right + 5).map(([, i]) => i) }"))
                nxt = pg.locator('[aria-label="Next varieties"]')
                if not nxt.count() or nxt.is_disabled(): break
                nxt.click(); pg.wait_for_timeout(450)
            if len(seen) != count: reach.append(f'{name}: {len(seen)} of {count} reached')
            if pg.locator('[aria-label="Next varieties"]').count() and not keyboard:
                pg.evaluate("document.querySelector('.tiles').scrollLeft = 0"); pg.wait_for_timeout(200)
                tiles.first.focus(); pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(450)
                keyboard.append(pg.evaluate("document.querySelector('.tiles').scrollLeft") > 0)
                focus_style = pg.evaluate("getComputedStyle(document.activeElement).outlineStyle")
                keyboard.append(focus_style != 'none')
            if name == 'Microgreens':
                check(f'[{w}x{h}] Microgreens is one card, its {len(mixes)} mixes as tiles each with a price', count == len(mixes) and all('$' in t for t in tiles.all_inner_texts()), tiles.all_inner_texts())
            if name == 'Tomatoes':
                covered = pg.evaluate("""() => { const img = document.querySelector('.hero img'), box = img.parentElement.getBoundingClientRect(), r = img.getBoundingClientRect();
                  const [l, rt] = (img.dataset.bands || '0 0').split(' ').map(Number); const s = Math.max(r.width / img.naturalWidth, r.height / img.naturalHeight), dw = img.naturalWidth * s;
                  const left = r.left + r.width / 2 - dw / 2; return [left + l * dw <= box.left + 1, left + dw - rt * dw >= box.right - 1, l + rt > 0] }""")
                check(f'[{w}x{h}] a photo with white side bands is zoomed past them to fill the card', all(covered), covered)
            if n == 10 or name == 'Tomatoes':
                tiles.first.click(); pg.wait_for_timeout(80)
                check(f'[{w}x{h}] a heart on a tile is kept and the card does not move on', tiles.first.get_attribute('aria-pressed') == 'true' and pg.inner_text('#cardName').strip() == name)
                if w < 720: shot(pg, f'{w}-interview-tomatoes')
        if n < CARDS - 1:
            pg.click('.later'); pg.wait_for_timeout(40)
    check(f'[{w}x{h}] the three answers sit on the first screen on every card', not fits, fits)
    check(f'[{w}x{h}] every variety on every card can be reached', not reach, reach)
    if keyboard: check(f'[{w}x{h}] the arrow keys page the variety row, and focus is visible', all(keyboard), keyboard)
    if w == 390:
        pg.reload(); pg.wait_for_selector('#cardName')
        check('[390] a chef who leaves part-way comes back to the interview where they left it', pg.inner_text('#cardName').strip() == 'Microgreens' if mixes else True, pg.inner_text('#cardName'))
        pg.click('text=Interested'); pg.wait_for_selector('.calendar')
        check('[390] the last answer lands on the calendar', pg.locator('h1').inner_text().endswith('Harvest Calendar'))
        pg.reload(); pg.wait_for_selector('.calendar')
        check('[390] a finished interview opens on the calendar next time', pg.locator('#cardName').count() == 0)
        pg.click('text=Redo my crop choices'); pg.wait_for_selector('#cardName')
        check('[390] "Redo my crop choices" starts again at card 1, earlier answers shown', pg.inner_text('#cardName').strip() == veg[0]['name'] and pg.locator('.later[aria-pressed=true]').count() == 1)
    check(f'[{w}x{h}] no script errors in the interview', not pg.errors, pg.errors[:3])
    ctx.close()

# ---------- the calendar ----------
def calendar(b, w, h):
    ctx, pg = page(b, w, h)
    pg.goto(BASE); finished(pg, {veg[0]['id']: 'no'}); pg.reload(); pg.wait_for_selector('.calendar')
    year = snap['mondays'][0][:4]
    check(f'[{w}] the calendar is titled "{year} Harvest Calendar"', pg.inner_text('h1') == year + ' Harvest Calendar')
    check(f'[{w}] Season and Month only', pg.locator('.switch button').all_inner_texts() == ['Season', 'Month'])
    kinds = ['Vegetables', 'Flowers', 'Microgreens']
    check(f'[{w}] a filter for each kind offered', pg.locator('.filter .chip').all_inner_texts() == kinds, pg.locator('.filter .chip').all_inner_texts())
    names = [n.strip() for n in pg.locator('.season .name b').all_inner_texts()]
    check(f'[{w}] Season lists every vegetable in first-harvest order, less the one passed on', names == [c['name'] for c in veg[1:]], names[:5])
    check(f'[{w}] the crop passed on can be shown again', 'Show 1 crop you passed on' in pg.inner_text('.list'))
    check(f'[{w}] "Suggest a crop or variety" sits at the top, "Redo my crop choices" by the title', pg.locator('.suggest:visible').count() == 1 and pg.locator('.titleRow .redo').count() == 1)
    cut = ['Next change', 'Weeks starting Monday', 'Choose one Monday', 'Would you use this', 'By first harvest', 'Compare Mondays', 'Estimates for', 'Suggest another crop', 'Week', 'Day']
    body = pg.inner_text('body')
    check(f'[{w}] none of round 9\'s cuts are on the page', not [c for c in cut if (c in body.split() if c in ('Week', 'Day') else c in body)], [c for c in cut if c in body])
    wait_images(pg); measured(pg, w, 'Season'); shot(pg, f'{w}-season')
    many = next(c for c in veg[1:] if len(c.get('varieties', [])) > 1)
    one = next(c for c in veg[1:] if len(c.get('varieties', [])) == 1)
    pg.click(f'.season .head:has-text("{many["name"]}")')
    listed = pg.locator('.varList .vName').all_inner_texts()
    check(f'[{w}] tapping {many["name"]} opens its varieties under it', listed == [v['name'] for v in many['varieties']], listed)
    pg.locator('.heartKey').first.click()
    check(f'[{w}] a variety can be hearted in the list', pg.locator('.heartKey').first.get_attribute('aria-pressed') == 'true')
    measured(pg, w, 'Season with a crop open')
    pg.click(f'.season .head:has-text("{many["name"]}")')
    check(f'[{w}] tapping it again closes it', pg.locator('.varList').count() == 0)
    head = pg.locator(f'.season:has(.name b:text-is("{one["name"]}")) .head')
    check(f'[{w}] a crop with one variety names it and opens nothing', head.evaluate('e => e.tagName') == 'DIV' and one['varieties'][0]['name'] in head.inner_text())
    pg.click('.filter .chip:text-is("Microgreens")')
    check(f'[{w}] Microgreens rows are the {len(mixes)} mixes', pg.locator('.season .name b').all_inner_texts() == [m['name'] for m in mixes])
    pg.click('.filter .chip:text-is("Vegetables")')
    # Ask for an amount from Season
    pg.click(f'.season .head:has-text("{many["name"]}")'); pg.click('text=Ask for an amount')
    fm = next(i for i, x in enumerate(many['weekly']) if x)
    want_month = MONTHS[int(snap['mondays'][fm][5:7]) - 1]
    check(f'[{w}] "Ask for an amount" leads to the crop\'s first month', pg.inner_text('h1').startswith(want_month), pg.inner_text('h1'))
    # Month: the busiest crop in its busiest month
    tom = max(veg, key=lambda c: sum(1 for x in c['weekly'] if x))
    weeks = [i for i, x in enumerate(tom['weekly']) if x]
    mid = weeks[len(weeks) // 2]
    goto_month(pg, mid)
    in_month = [i for i, d in enumerate(snap['mondays']) if d[:7] == snap['mondays'][mid][:7]]
    cols = pg.locator('.weekHead .cols span').all_inner_texts()
    check(f'[{w}] Month has the month\'s weeks as columns', cols == [md(i) for i in in_month], cols)
    row = pg.locator(f'.month:has(.name b:text-is("{tom["name"]}"))')
    figs = [t.split('\n')[0] for t in row.locator('.cell').all_inner_texts()]
    planned = [('%g' % (tom['weekly'][i])) if tom['weekly'][i] else '' for i in in_month]
    check(f'[{w}] each week\'s figure is on the row ({tom["name"]})', figs == planned, (figs, planned))
    wait_images(pg); measured(pg, w, 'Month')
    a, z = [i for i in in_month if tom['weekly'][i]][1:3]
    row.locator('.cell').nth(in_month.index(a)).click(); row.locator('.cell').nth(in_month.index(z)).click()
    most = floor_to(tom, max(tom['weekly'][a], tom['weekly'][z]))
    check(f'[{w}] tapping two weeks raises one bar for {tom["name"]}', pg.locator('.bar').count() == 1 and tom['name'] in pg.inner_text('.barWhat') and '2 weeks chosen' in pg.inner_text('.barWhat'))
    check(f'[{w}] it offers up to the most chosen ({most:g} {tom["unit"]})', f'up to {most:g}' in pg.inner_text('.bar'), pg.inner_text('.bar'))
    plus = pg.locator('[aria-label="More"]')
    check(f'[{w}] + stops at the plan\'s figure', plus.is_disabled())
    pg.fill('.amount input', '99999'); pg.keyboard.press('Enter')
    check(f'[{w}] a typed amount above the plan is brought down to it', pg.input_value('.amount input') == ('%g' % most), pg.input_value('.amount input'))
    pg.fill('.amount input', '0.1'); pg.keyboard.press('Enter')
    check(f'[{w}] an amount below the crop\'s minimum is not offered', float(pg.input_value('.amount input')) >= tom.get('min', 0), pg.input_value('.amount input'))
    check(f'[{w}] − stops at the minimum', pg.locator('[aria-label="Less"]').is_disabled())
    measured(pg, w, 'Month with the bar'); shot(pg, f'{w}-month-bar')
    ask = tom.get('min', 1) * 3
    pg.fill('.amount input', '%g' % ask); pg.keyboard.press('Enter'); pg.click('text=Add to my requests')
    asked = [c.inner_text().split('\n')[0] for c in row.locator('.cell.draft').all()]
    check(f'[{w}] the request shows on its row in orange', asked == ['%g' % min(ask, tom['weekly'][a]), '%g' % min(ask, tom['weekly'][z])], asked)
    check(f'[{w}] the Requests key counts one to send', '1' in pg.inner_text('.reqKey'))
    # a week with less than the request gets all of it, and skipping
    low = [i for i in in_month if tom['weekly'][i] and i not in (a, z)]
    if low:
        row.locator('.cell').nth(in_month.index(low[0])).click(); pg.click('text=Skip these weeks')
        check(f'[{w}] "Skip these weeks" marks the week', 'Skip' in row.locator('.cell').nth(in_month.index(low[0])).inner_text())
    # below the minimum
    edge = next(((c, i) for c in veg for i, x in enumerate(c['weekly']) if 0 < x < c.get('min', 0)), None)
    if edge and w == 390:
        c, i = edge
        goto_month(pg, i)
        cell = pg.locator(f'[aria-label^="{c["name"]}, week of {md(i)}:"]')
        if cell.count():
            cell.click()
            check('[390] a week below the crop\'s minimum offers only Skip', pg.locator('.amount').count() == 0 and pg.locator('text=Skip these weeks').count() == 1, pg.inner_text('.bar'))
            pg.click('text=Skip these weeks')
    # Review & send
    pg.click('.reqKey')
    check(f'[{w}] Review & send lists what is waiting', pg.locator('.reqItem.draft').count() >= 1)
    check(f'[{w}] "not a reservation" is said there, once', pg.inner_text('.sheet').count('not a reservation') == 1)
    measured(pg, w, 'Review & send'); shot(pg, f'{w}-review')
    pg.locator('.reqItem.draft:has-text("' + tom['name'] + '"):not(:has-text("Skip")) >> text=Edit').click()
    check(f'[{w}] Edit opens the bar on those weeks', pg.locator('.bar').count() == 1 and '2 weeks chosen' in pg.inner_text('.barWhat'))
    pg.click('text=Add to my requests'); pg.click('.reqKey')
    n = pg.locator('.reqItem.draft').count()
    pg.click(f'text=Send {n} request' + ('s' if n > 1 else ''))
    check(f'[{w}] sending makes one batch, said once', pg.locator('.done').count() == 1 and pg.locator('.reqItem.sent').count() == n)
    pg.locator('.reqItem.sent >> text=Withdraw').first.click()
    check(f'[{w}] a sent request can be withdrawn', pg.locator('.reqItem.withdrawn').count() == 1)
    pg.locator('.reqItem.withdrawn >> text=Restore').click()
    check(f'[{w}] and restored', pg.locator('.reqItem.withdrawn').count() == 0)
    pg.click('text=What the farm receives')
    check(f'[{w}] the sample-only farm preview shows the batch', snap['restaurant']['name'] in pg.inner_text('.sheet') and 'Successions' in pg.inner_text('.sheet'))
    pg.keyboard.press('Escape'); pg.keyboard.press('Escape')
    sent = row.locator('.cell.sent').count()
    check(f'[{w}] a sent request shows grey on its row', sent >= 2, sent)
    pg.reload(); pg.wait_for_selector('.calendar')
    check(f'[{w}] requests are kept on the phone', 'Sent:' in pg.inner_text('.list') or pg.locator('.season .name small.sent').count() >= 1)
    # Suggest
    pg.click('.suggest:visible'); pg.fill('textarea', 'Shiso, red and green'); pg.click('.sheet >> text=Add to my requests')
    pg.click('.reqKey')
    check(f'[{w}] a suggestion joins the requests to send', 'Shiso, red and green' in pg.inner_text('.sheet'))
    pg.keyboard.press('Escape')
    # Text Joshua with no phone: Copy only
    check(f'[{w}] with no phone set, Text {snap["farm"]["grower"]} is Copy only', pg.locator('a.textKey').count() == 0 and pg.locator('button.textKey').count() == 1)
    check(f'[{w}] no script errors in the calendar', not pg.errors, pg.errors[:3])
    ctx.close()

# ---------- the states ----------
def changed(b, w, edit, *, offline=False):
    ctx, pg = page(b, w, 844)
    def fulfil(route):
        s = json.loads(json.dumps(snap)); out = edit(s)
        if isinstance(out, int): route.fulfill(status=out, body='{}')
        else: route.fulfill(status=200, content_type='application/json', body=json.dumps(s))
    pg.route('**/sample/snapshot.json', fulfil)
    pg.goto(BASE); finished(pg)
    return ctx, pg

def states(b):
    ctx, pg = changed(b, 390, lambda s: 410); pg.reload(); pg.wait_for_selector('.plain')
    check('[390] a withdrawn link says so and shows nothing of the farm', 'withdrawn' in pg.inner_text('body') and pg.locator('.calendar, #cardName').count() == 0)
    ctx.close()
    html = urllib.request.urlopen(BASE).read().decode()
    check('the page says it is loading before its script runs', 'Loading your Harvest Calendar' in html)
    ctx, pg = changed(b, 390, lambda s: s['farm'].update(phone='5085550142')); pg.reload(); pg.wait_for_selector('.calendar')
    href = pg.get_attribute('a.textKey', 'href') or ''
    check('[390] with the farm\'s phone, Text Joshua opens Messages with the text filled in', href.startswith('sms:+15085550142?&body=Hi%20'), href)
    ctx.close()
    def one_kind(s): s['kinds'] = ['flower']; s['crops'] = [c for c in s['crops'] if c['kind'] == 'flower']; s.pop('trays', None)
    ctx, pg = changed(b, 390, one_kind); pg.reload(); pg.wait_for_selector('.calendar')
    check('[390] a restaurant offered flowers only sees flowers and no filter', pg.locator('.filter').count() == 0 and pg.locator('.season').count() == len(flowers))
    ctx.close()
    def long_name(s):
        c = next(c for c in s['crops'] if len(c.get('varieties', [])) > 1)
        c['varieties'][0]['name'] = 'Extraordinarily Long Heirloom Selection X'
        c['name'] = 'Long-keeping storage beets'
    for w in (320, 1440):
        ctx, pg = changed(b, w, long_name); pg.evaluate("k => localStorage.removeItem(k)", KEY); pg.reload(); pg.wait_for_selector('#cardName')
        target = next(c for c in snap['crops'] if len(c.get('varieties', [])) > 1)
        for _ in range(CARDS):
            if pg.inner_text('#cardName').strip() == 'Long-keeping storage beets': break
            pg.click('.later')
        m = pg.evaluate(MEASURE, w < 720)
        check(f'[{w}] a long crop and variety name break nothing on the card', not m['scroll'] and not m['off'] and answers_fit(pg), (m['off'][:3], answers_fit(pg)))
        finished(pg); pg.reload(); pg.wait_for_selector('.calendar')
        pg.click('.season .head:has-text("Long-keeping")')
        m = pg.evaluate(MEASURE, w < 720)
        check(f'[{w}] and nothing in the calendar', not m['scroll'] and not m['off'], m['off'][:3])
        ctx.close()
    ctx, pg = page(b, 390, 844); pg.goto(BASE); finished(pg); pg.reload(); pg.wait_for_selector('.calendar')
    without = [c['name'] for c in veg if c['photo'] not in index]
    plain = pg.evaluate("() => [...document.querySelectorAll('.season')].filter(s => s.querySelector('.thumb .pic.none') && !s.querySelector('.thumb img')).map(s => s.querySelector('.name b').innerText.trim())")
    check(f'[390] a crop with no photo shows a plain tile, never a stand-in ({len(without)} vegetables)', sorted(plain) == sorted(without), (plain, without))
    pg.context.set_offline(True); pg.wait_for_timeout(200)
    check('[390] offline, the page says once that choices are kept on the phone', pg.locator('.notice').count() == 1 and 'kept on this phone' in pg.inner_text('.notice'))
    pg.context.set_offline(False); pg.wait_for_timeout(200)
    check('[390] and stops saying it when the signal is back', pg.locator('.notice').count() == 0)
    pg.click('text=Month')
    check('[390] an empty week is left blank', pg.locator('.cell.empty').count() >= 1)
    ctx.close()
    ctx, pg = page(b, 390, 844); pg.emulate_media(reduced_motion='reduce'); pg.goto(BASE); finished(pg); pg.reload(); pg.wait_for_selector('.calendar')
    pg.click('text=Month'); pg.locator('.cell:not(.empty)').first.click()
    check('[390] with reduced motion, nothing moves', pg.evaluate("getComputedStyle(document.querySelector('.press')).transitionDuration") in ('0s', '0s, 0s'))
    ctx.close()

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    try:
        for w, h in ((320, 568), (390, 844), (1440, 900)): interview(b, w, h)
        for w, h in ((320, 568), (390, 844), (768, 1024), (1440, 900)): calendar(b, w, h)
        states(b)
    except Exception as e:
        check('the walk ran to its end', False, str(e).split('\n')[0])
    b.close()

print('\n'.join(results))
print(f'{len(results) - len(failed)} of {len(results)} passed')
if failed: sys.exit(1)

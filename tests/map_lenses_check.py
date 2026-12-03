"""The map's lenses and the year in twelve maps, as a grower uses them, in a real browser on the made-up farm.

usage: python3 -I map_lenses_check.py <app-dir-or-built-site-dir> <shots-dir> [backup.zip]
Everything is found by its hook (data-hook) or by the space it is drawn for (data-bed); every subject is found on the plan.
The rules under test:
  - Crop is the default, and the map in Crop is the map as it always was (no lens class, no figure drawn on a space);
  - Revenue: the spaces' season figures add up, to the cent, to the Forecast page's projected revenue less what grows on the
    shared benches the map does not draw; a space's card says its own revenue and revenue per bed-foot; empty ground reads $0;
    ground marked for personal use earns nothing and reads so, and the map's total follows the Forecast's;
  - In use: a space's share of the season is the days a crop stands in it; empty ground reads 0%, ground planted all season 100%;
  - the lens is kept for the browser across a reload, and the plan holds no trace of it;
  - picking, dragging and Edit layout work in a lens as on any day;
  - the year: twelve months, quick to open, each space drawn empty in the months it is empty; a press on a month takes the map
    there; it fits at 1280 with no sideways scrolling and stands centred at 3440.
"""
import functools, http.server, json, os, socketserver, sys, threading, time
from playwright.sync_api import sync_playwright

target, shots = sys.argv[1], sys.argv[2]
BACKUP = sys.argv[3] if len(sys.argv) > 3 else None
os.makedirs(shots, exist_ok=True)
results, failed = [], []
AT = {'w': 0}


def check(name, ok, detail=None):
    name = '%d: %s' % (AT['w'], name)
    results.append(('ok   ' if ok else 'FAIL ') + name + ('' if ok or detail is None else ' ' + json.dumps(detail, default=str)[:900]))
    if not ok:
        failed.append(name)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=target))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = 'http://127.0.0.1:%d/index.html' % server.server_address[1]

# Worked out here from the planner's own forecast and engine, not from the lens's script.
HELPERS = """(() => {
  const A = LRFApp, F = LRFForecast, E = LRFEngine;
  const eng = () => A.state.engine;
  window.T = {
    drawn() { return [...document.querySelectorAll('#mapBeds [data-bed]')].map(el => el.dataset.bed); },
    /** each drawn space's projected revenue for the season, by the forecast's own entries */
    revenue() { const m = F.kept(eng(), { year: A.planYear() }), by = {}; let all = 0;
      for (const row of m.rows) for (const x of row.plantings) { by[x.p.bedId] = (by[x.p.bedId] || 0) + x.inYear * x.price; all += x.inYear * x.price; }
      const drawn = new Set(T.drawn()); let onMap = 0; for (const [id, v] of Object.entries(by)) if (drawn.has(id)) onMap += v;
      return { by, all, onMap }; },
    /** the days a crop stands in a space between two days, both counted */
    held(id, from, to) { let n = 0, days = 0; for (let d = new Date(from); d <= to; d = E.addDays(d, 1)) { days++; if (eng().cropsAt(id, d).length) n++; } return { n, days }; },
    money(n) { return '$' + Math.round(n).toLocaleString('en-US'); },
    cents(n) { return '$' + (Math.round(n * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); },
    line() { const el = [...document.querySelectorAll('[data-hook=lens-line]')].find(e => !e.hidden && e.getClientRects().length); return el ? el.textContent : null; },
    fill(id) { const el = document.querySelector('#mapBeds [data-bed="' + id + '"] .bed-base'); return el ? getComputedStyle(el).fill : null; },
    planJson() { return JSON.stringify(A.state.plan); }
  };
  return true;
})()"""


def run(page, width):
    page.goto(url)
    page.wait_for_function('window.LRFApp && LRFApp.state.ready', timeout=30000)
    if BACKUP:
        page.set_input_files('#importFile', BACKUP)
        page.wait_for_timeout(2500)
    page.evaluate(HELPERS)
    page.evaluate('localStorage.removeItem("lrf.map.lens")')
    page.reload()
    page.wait_for_function('window.LRFApp && LRFApp.state.ready', timeout=30000)
    page.wait_for_timeout(1200)
    page.evaluate(HELPERS)
    page.evaluate('LRFApp.setDate(new Date(LRFApp.planYear(), 6, 10)); LRFMap.fit()')
    page.wait_for_timeout(400)
    js = page.evaluate
    choose = lambda key: (page.locator(f'[data-hook=lens-switch] [data-hook=lens-choice][data-lens="{key}"]').click(), page.wait_for_timeout(250))

    def pick(bed):   # a click on a space opens its card
        page.keyboard.press('Escape')
        page.wait_for_timeout(350)   # a card closed: the map glides back where a pick had moved it (240 ms, #146), then the next is aimed at
        box = page.locator(f'#mapBeds [data-bed="{bed}"] .bed-base').bounding_box()
        page.mouse.click(box['x'] + box['width'] / 2, box['y'] + box['height'] / 2)
        page.wait_for_timeout(300)
        return js('T.line()')

    # ── Crop, the default ──
    crop0 = js("""({ pressed: document.querySelector('[data-hook=lens-choice][aria-pressed=true]')?.dataset.lens,
        lensed: document.querySelectorAll('#mapBeds .lensed, #mapBeds .lens-fig').length, plan: T.planJson(),
        fills: T.drawn().map(id => T.fill(id)).join('|'), byBed: Object.fromEntries(T.drawn().map(id => [id, T.fill(id)])) })""")
    check('opens in Crop, with no space coloured or written on by a lens', crop0['pressed'] == 'crop' and crop0['lensed'] == 0, crop0['pressed'])

    # ── Revenue ──
    choose('revenue')
    rev = js('T.revenue()')
    total = js("(() => { const el = document.querySelector('[data-hook=lens-total]'); return el ? +el.dataset.total : null; })()")
    off = rev['all'] - rev['onMap']
    page.locator('[data-hook=view-tab][data-view-btn=harvest]').click()
    page.wait_for_timeout(600)
    lead = js("(() => { const el = document.querySelector('[data-hook=fc-fig][data-fig=season] b'); return el ? el.textContent : null; })()")
    page.locator('[data-hook=view-tab][data-view-btn=map]').click()
    page.wait_for_timeout(400)
    check('Revenue: the spaces add up, to the cent, to the Forecast\'s projected revenue less what the shared benches grow',
          total is not None and abs(total - rev['onMap']) < 0.005 and lead == js(f'T.money({rev["all"]})') and abs(total + off - rev['all']) < 0.005,
          {'total': total, 'onMap': rev['onMap'], 'lead': lead, 'all': rev['all']})
    planted = js("""(() => { const e = LRFApp.state.engine, r = T.revenue();
        const b = T.drawn().map(id => e.bedOf(id)).find(b => e.isSoilBed(b) && (r.by[b.id] || 0) > 50); return { id: b.id, rev: r.by[b.id], cap: e.capOf(b) }; })()""")
    said = pick(planted['id'])
    want = js(f'`Revenue ${{T.money({planted["rev"]})}} · ${{T.cents({planted["rev"] / planted["cap"]})}} per bed-foot`')
    check('Revenue: a bed\'s card says its revenue and its revenue per bed-foot', said == want, {'said': said, 'want': want})
    page.keyboard.press('Escape')
    box = page.locator(f'#mapBeds [data-bed="{planted["id"]}"] .bed-base').bounding_box()
    page.mouse.move(box['x'] + box['width'] / 2, box['y'] + box['height'] / 3)
    page.wait_for_timeout(500)
    hint = js("(() => { const t = document.querySelector('[data-hook=lens-tip]'); return t && t.getClientRects().length ? t.textContent : null; })()")
    panel = pick(planted['id'])
    check('Revenue: the hover hint and the side panel say what the card says', hint == want and panel == want, {'hint': hint, 'panel': panel, 'want': want})
    page.keyboard.press('Escape')
    js(f"LRFMap.fitGarden(LRFApp.state.engine.bedOf({json.dumps(planted['id'])}).gardenId)")
    page.wait_for_timeout(700)
    fig = js(f"""(() => {{ const t = document.querySelector('#mapBeds [data-bed="{planted['id']}"] .lens-fig'); return t ? {{ text: t.textContent, w: t.getBoundingClientRect().width }} : null; }})()""")
    want = js(f'`${{T.cents({planted["rev"] / planted["cap"]})}}/ft`')
    check('Revenue: close up, a bed has its revenue per bed-foot written on it', bool(fig) and fig['w'] > 0 and fig['text'] == want, {'fig': fig, 'want': want})
    js('LRFMap.fit()')
    page.wait_for_timeout(400)
    empty = js("""(() => { const e = LRFApp.state.engine; const b = T.drawn().map(id => e.bedOf(id)).find(b => e.isSoilBed(b) && !e.plantingsIn(b.id).length); return b ? b.id : null; })()""")
    said = pick(empty) if empty else None
    fills = js(f"""(() => {{ const e = LRFApp.state.engine, b = e.bedOf({json.dumps(empty)}), mine = T.fill(b.id);
        const lum = c => {{ const m = c.match(/[\\d.]+/g).map(Number); return m[0] * 0.3 + m[1] * 0.59 + m[2] * 0.11; }};
        return {{ mine: lum(mine), others: T.drawn().filter(id => e.bedOf(id).gardenId === b.gardenId && id !== b.id).map(id => lum(T.fill(id))) }}; }})()""") if empty else None
    check('Revenue: an empty bed reads $0 and is the lightest thing on its plate',
          bool(said) and said.startswith('Revenue $0 · $0.00') and all(fills['mine'] >= o for o in fills['others']), {'said': said, 'fills': fills})

    # ── personal use: the forecast's rule, through the card's own tick ──
    pick(planted['id'])
    sale = page.locator('[data-hook=card-sale]:visible').first
    sale.uncheck()
    page.wait_for_timeout(400)
    said = js('T.line()')
    rev2 = js('T.revenue()')
    total2 = js("+document.querySelector('[data-hook=lens-total]').dataset.total")
    check('Revenue: a bed marked for personal use earns nothing, reads so, and the map\'s total follows the Forecast\'s',
          bool(said) and said.startswith('Grown for personal use · no revenue') and abs(total2 - rev2['onMap']) < 0.005 and abs(total - total2 - planted['rev']) < 0.01,
          {'said': said, 'total2': total2, 'onMap': rev2['onMap']})
    # a planting marked for sale in that ground earns, by the forecast's rule, and the card says the forecast's figure
    pid = js(f"LRFApp.state.engine.plantingsIn({json.dumps(planted['id'])}).filter(p => LRFApp.state.engine.calc(p))[0].id")
    js(f"LRFApp.setUse('planting', [{json.dumps(pid)}], 'commercial')")
    page.wait_for_timeout(300)
    rev3 = js('T.revenue()')
    said = pick(planted['id'])
    want = js(f'`Revenue ${{T.money({rev3["by"].get(planted["id"], 0)})}}`')
    choose('for')
    said_for = js('T.line()')
    choose('revenue')
    check('Revenue: a planting for sale in ground for the house earns, and its bed says the Forecast\'s figure and that it holds both',
          rev3['by'].get(planted['id'], 0) > 0 and bool(said) and said.startswith(want + ' · ') and 'for sale' in said and bool(said_for) and said_for.startswith('Sale and personal use'),
          {'said': said, 'want': want, 'for': said_for})
    page.keyboard.press('Escape')
    page.keyboard.press('Control+z')
    page.wait_for_timeout(300)
    page.keyboard.press('Control+z')
    page.wait_for_timeout(400)

    # ── In use ──
    choose('use')
    window = js("""(() => { const t = document.querySelector('[data-hook=lens-scale] .lens-unit').textContent.split(' – '), y = LRFApp.planYear();
        const at = s => new Date(s + ' ' + y); return { from: +at(t[0]), to: +at(t[1]) }; })()""")
    mid = js(f"""(() => {{ const e = LRFApp.state.engine; for (const id of T.drawn()) {{ const h = T.held(id, new Date({window['from']}), new Date({window['to']})); if (h.n > 10 && h.n < h.days - 10) return {{ id, ...h }}; }} return null; }})()""")
    said = pick(mid['id'])
    want = js(f"`In use ${{Math.round({mid['n']} / {mid['days']} * 100)}}% of the season · ${{{mid['days'] - mid['n']}}} days free`")
    check('In use: a bed\'s share of the season is the days a crop stands in it', said == want, {'said': said, 'want': want})
    said = pick(empty)
    check('In use: an empty bed reads 0%', bool(said) and said.startswith('In use 0% of the season'), said)
    full = js(f"""(() => {{ for (const id of T.drawn()) {{ const h = T.held(id, new Date({window['from']}), new Date({window['to']})); if (h.n === h.days) return id; }} return null; }})()""")
    said = pick(full) if full else None
    check('In use: a bed planted all season reads 100%', bool(said) and said.startswith('In use 100% of the season · 0 days free'), said)
    page.keyboard.press('Escape')

    # ── kept for the browser, and nowhere in the plan ──
    plan1 = js('T.planJson()')
    page.reload()
    page.wait_for_function('window.LRFApp && LRFApp.state.ready', timeout=30000)
    page.wait_for_timeout(1000)
    page.evaluate(HELPERS)
    kept = js("document.querySelector('[data-hook=lens-choice][aria-pressed=true]')?.dataset.lens")
    check('the lens is kept across a reload in this browser, and the plan holds no trace of it',
          kept == 'use' and plan1 == crop0['plan'] and 'lrf.map.lens' not in plan1 and '"lens"' not in plan1, {'kept': kept, 'same plan': plan1 == crop0['plan']})
    page.evaluate('LRFApp.setDate(new Date(LRFApp.planYear(), 6, 10)); LRFMap.fit()')
    page.wait_for_timeout(300)

    # ── dragging and Edit layout, in a lens ──
    choose('revenue')
    mover = js("""(() => { const S = LRFApp.state, eng = S.engine, R = LRFRails, E = LRFEngine;
        for (const p of S.plan.plantings) { const r = eng.calc(p); if (!r || !eng.isSoilBed(r.b) || p.bedLayout || eng.standKey(p) || !(r.field <= S.date && S.date <= r.last)) continue;
          if (!document.querySelector('#mapBeds [data-planting="' + p.id + '"]')) continue;
          const to = S.plan.beds.find(b => eng.isSoilBed(b) && b.id !== p.bedId && document.querySelector('#mapBeds [data-bed="' + b.id + '"]') && R.propose(eng, { plantingId: p.id }, { bedId: b.id, date: E.s2d(p.date) }).state === 'ok');
          if (to) return { id: p.id, from: p.bedId, to: to.id, date: p.date }; } return null; })()""")
    a = page.locator(f'#mapBeds [data-planting="{mover["id"]}"]').first.bounding_box()
    b = page.locator(f'#mapBeds [data-bed="{mover["to"]}"] .bed-base').bounding_box()
    page.mouse.move(a['x'] + a['width'] / 2, a['y'] + a['height'] / 2)
    page.mouse.down()
    page.mouse.move(a['x'] + a['width'] / 2 + 8, a['y'] + a['height'] / 2 + 8, steps=3)
    page.mouse.move(b['x'] + b['width'] / 2, b['y'] + b['height'] / 2, steps=12)
    page.wait_for_timeout(100)
    shown = js("(() => { const f = document.querySelector('#mapBeds .bed-fill'); return document.getElementById('map').classList.contains('dropping') ? getComputedStyle(f).fillOpacity : 'not dropping'; })()")
    page.mouse.up()
    page.wait_for_timeout(300)
    moved = js(f"(() => {{ const p = LRFApp.state.engine.planting({json.dumps(mover['id'])}); return {{ bed: p.bedId, date: p.date }}; }})()")
    check('in a lens a planting is dragged to another bed as on any day, and the crops show while it is carried',
          moved['bed'] == mover['to'] and moved['date'] == mover['date'] and shown == '1', {'moved': moved, 'shown': shown})
    page.keyboard.press('Control+z')
    page.wait_for_timeout(300)
    page.locator('#mapEditToggle').click()
    page.wait_for_timeout(400)
    layout = js(f"""(() => {{ const g = document.querySelector('#mapBeds [data-bed="{planted['id']}"]'), base = g.querySelector('.bed-base');
        return {{ lensFill: getComputedStyle(g).getPropertyValue('--lens').trim(), fill: getComputedStyle(base).fill, row: !!document.querySelector('[data-hook=lens-switch]').getClientRects().length }}; }})()""")
    check('Edit layout draws the ground as always and puts the lens away until it closes', not layout['row'] and layout['fill'] == crop0['byBed'][planted['id']], {**layout, 'crop': crop0['byBed'][planted['id']]})
    page.locator('#mapEditToggle').click()
    page.wait_for_timeout(300)

    # the key names the unit of every space off the bed-foot scale, as its own card says it
    units = js("""(() => { const e = LRFApp.state.engine, key = [...document.querySelectorAll('#mapLegend [data-hook=lens-scale] .lens-unit')].map(u => u.textContent)[1] || '';
        const said = [...new Set(T.drawn().map(id => e.bedOf(id)).filter(b => !e.isSoilBed(b)).map(b => (LRFMapLens.said(b).match(/ per ([a-z ]+)$/) || [])[1]))];
        return { key, said, ok: said.length > 0 && said.every(w => w && key.includes(w)) }; })()""")
    check('Revenue: the key\'s second scale names the unit each tower, container or bench is counted in', units['ok'], units)

    # ── the year ──
    ms = js("(() => { const t = performance.now(); document.querySelector('[data-hook=year-open]').click(); return performance.now() - t; })()")
    page.wait_for_timeout(400)
    months = page.locator('[data-hook=year-month]').count()
    check('the year opens at once: twelve small maps, one a month', months == 12 and ms < 700, {'months': months, 'ms': round(ms)})
    # each month's revenue by the forecast's own share of each planting in the month, on the ground the map draws
    mo = js("""(() => { const A = LRFApp, F = LRFForecast, m = F.kept(A.state.engine, { year: A.planYear() }), y = A.planYear(), drawn = new Set(T.drawn()), want = [];
        for (let k = 0; k < 12; k++) { const i0 = m.index(new Date(y, k, 1)), i1 = m.index(new Date(y, k + 1, 0)); let n = 0;
          for (const row of m.rows) for (const x of row.plantings) if (drawn.has(x.p.bedId)) n += F.share(x, i0, i1) * x.price; want.push(n); }
        const said = [...document.querySelectorAll('[data-hook=year-month]')].map(el => el.querySelector('[data-hook=year-said]'));
        const best = want.indexOf(Math.max(...want));
        return { want, shown: said.map(e => +e.dataset.revenue), text: said.map(e => e.textContent), total: +document.querySelector('[data-hook=lens-total]').dataset.total,
          head: document.querySelector('[data-hook=year-figs]').textContent, best: `${LRFUI.MONTHS[best]}, ${T.money(want[best])}`, money: want.map(T.money) }; })()""")
    check('the year in Revenue: each month says the forecast\'s revenue for it, and the twelve add up to the map\'s',
          all(abs(a - b) < 0.005 for a, b in zip(mo['shown'], mo['want'])) and abs(sum(mo['shown']) - mo['total']) < 0.01 and all(t.startswith(m_) for t, m_ in zip(mo['text'], mo['money'])),
          {'shown': mo['shown'][4:8], 'want': mo['want'][4:8], 'sum': sum(mo['shown']), 'total': mo['total']})
    check('the year in Revenue: its head says the projected revenue on the map and the best month',
          js(f"T.money({mo['total']})") in mo['head'] and (mo['best'] + ' best month') in mo['head'], {'head': mo['head'], 'best': mo['best']})
    if width == 1707:
        page.screenshot(path=os.path.join(shots, 'year-revenue-1707.png'))
    keys = js("(() => { const e = LRFApp.state.engine, places = T.drawn().some(id => !e.isSoilBed(e.bedOf(id))); return { scales: document.querySelectorAll('#mapYear [data-hook=year-key] [data-hook=lens-scale]').length, places }; })()")
    check('the year in Revenue: its key gives each scale the small maps are coloured on', keys['places'] and keys['scales'] == 2, keys)
    drawn = js("""(() => { const e = LRFApp.state.engine, y = LRFApp.planYear(), wrong = []; let empties = 0;
        for (const el of document.querySelectorAll('[data-hook=year-month]')) { const k = +el.dataset.month, d = new Date(y, k, 15);
          for (const g of el.querySelectorAll('[data-hook=year-bed]')) { const here = e.bedStatus(e.bedOf(g.dataset.bed), d).crops.length > 0;
            if (!here) empties++; if (String(!here) !== g.dataset.empty) wrong.push([k, g.dataset.bed]);
            if (!here && getComputedStyle(g.firstChild).fill !== 'rgb(251, 252, 251)') wrong.push(['fill', k, g.dataset.bed]); } }
        return { wrong: wrong.slice(0, 5), empties }; })()""")
    check('the year: a space empty on a month\'s 15th is drawn empty in that month\'s map', drawn['empties'] > 0 and not drawn['wrong'], drawn)
    choose_year = lambda key: (page.locator(f'#mapYear [data-hook=lens-choice][data-lens="{key}"]').click(), page.wait_for_timeout(250))
    choose_year('crop')
    counts = js("""(() => { const e = LRFApp.state.engine, y = LRFApp.planYear(), ids = T.drawn(), out = [];
        for (const el of document.querySelectorAll('[data-hook=year-month]')) { const d = new Date(y, +el.dataset.month, 15);
          const n = ids.filter(id => e.bedStatus(e.bedOf(id), d).crops.length > 0).length;
          out.push([el.querySelector('[data-hook=year-said]').textContent, `${n} of ${ids.length} planted`]); } return out; })()""")
    check('the year in Crop: each month says how many spaces are planted of all of them', all(a == b for a, b in counts), counts[:3])
    geo = js("""(() => { const y = document.getElementById('mapYear'), g = document.getElementById('yearGrid'), r = g.getBoundingClientRect(),
        cells = [...g.children].map(c => c.getBoundingClientRect()), left = Math.min(...cells.map(c => c.left)), right = Math.max(...cells.map(c => c.right));
        return { scroll: y.scrollWidth - y.clientWidth, left, right: innerWidth - right, cut: [...document.querySelectorAll('[data-hook=year-said]')].filter(e => e.scrollWidth > e.clientWidth + 1).length }; })()""")
    check('the year fits the window with no sideways scrolling, centred, every month\'s figure whole',
          geo['scroll'] <= 0 and abs(geo['left'] - geo['right']) < 4 and geo['cut'] == 0, geo)
    k = js('(LRFApp.state.date.getMonth() + 3) % 12')
    page.locator(f'[data-hook=year-month][data-month="{k}"]').click()
    page.wait_for_timeout(400)
    after = js('({ month: LRFApp.state.date.getMonth(), open: !!document.querySelector("[data-hook=year]") })')
    check('a press on a month closes the year and takes the map into that month', after['month'] == k and not after['open'], after)
    # anything asked for outside the year closes it first, so what opens is there to see: Loose ends, and one of its lines
    page.locator('[data-hook=year-open]').click()
    page.wait_for_timeout(300)
    page.locator('#settleBadge').click()
    page.wait_for_timeout(300)
    loose = js("({ open: !!document.querySelector('[data-hook=year]'), rows: [...document.querySelectorAll('[data-loose]')].filter(e => e.getClientRects().length).length })")
    if loose['rows']:
        page.locator('[data-loose]').first.click()
        page.wait_for_timeout(300)
    check('Loose ends, pressed while the year is open, closes the year and opens its list where it can be seen', not loose['open'] and loose['rows'] > 0, loose)
    page.keyboard.press('Escape')
    # Escape closes the year and keeps what is picked
    pick(planted['id'])
    page.locator('[data-hook=year-open]').click()
    page.wait_for_timeout(300)
    page.keyboard.press('Escape')
    page.wait_for_timeout(300)
    esc = js("({ open: !!document.querySelector('[data-hook=year]'), sel: (LRFApp.state.sel || {}).id || null })")
    check('Escape closes the year and keeps the bed that was picked', not esc['open'] and esc['sel'] == planted['id'], esc)
    page.keyboard.press('Escape')
    # a month's Grown for is the crops standing on its 15th: a spring crop for the house, a later one for sale
    pair = js("""(() => { const e = LRFApp.state.engine, y = LRFApp.planYear(), on = (id, k) => e.bedStatus(e.bedOf(id), new Date(y, k, 15)).crops.map(r => r.planting.id);
        for (const id of T.drawn()) { for (let a = 0; a < 12; a++) for (let b = a + 1; b < 12; b++) { const A = on(id, a), B = on(id, b);
          if (A.length === 1 && B.length === 1 && A[0] !== B[0] && on(id, a).every(p => !B.includes(p))) return { id, a, b, first: A[0] }; } } return null; })()""")
    js(f"LRFApp.setUse('planting', [{json.dumps(pair['first'])}], 'personal')")
    page.wait_for_timeout(300)
    page.locator('[data-hook=year-open]').click()
    page.wait_for_timeout(300)
    page.locator('#mapYear [data-hook=lens-choice][data-lens="for"]').click()
    page.wait_for_timeout(300)
    tones = js(f"""(() => {{ const at = k => getComputedStyle(document.querySelector('[data-hook=year-month][data-month="' + k + '"] [data-hook=year-bed][data-bed="{pair['id']}"]').firstChild).fill;
        return {{ first: at({pair['a']}), later: at({pair['b']}) }}; }})()""")
    check('the year in Grown for: each month shows whom the crop standing then is grown for',
          tones['first'] == 'rgb(216, 203, 174)' and tones['later'] == 'rgb(52, 66, 75)', {**tones, **pair})
    page.locator('[data-hook=year-done]').click()
    page.wait_for_timeout(200)
    page.keyboard.press('Control+z')
    page.wait_for_timeout(300)
    choose('revenue')

    # ── the controls fit, and Crop is the map as it was ──
    fit = js("""(() => { const map = document.getElementById('mapView').getBoundingClientRect(), row = document.querySelector('[data-hook=lens-switch]').closest('div:not([data-hook])').getBoundingClientRect(),
        tools = document.querySelector('.map-tools').getBoundingClientRect(), legend = document.getElementById('mapBar').getBoundingClientRect();
        return { inside: row.left >= map.left && row.right <= map.right + 1, under: row.top >= tools.bottom - 1, legend: legend.right <= map.right + 1,
          wraps: [...document.querySelectorAll('[data-hook=lens-choice], [data-hook=year-open]')].some(b => b.getClientRects().length !== 1 || b.scrollWidth > b.clientWidth + 1) }; })()""")
    check('Colour by and Year stand whole inside the map, under its tools, and the key does not spill', fit['inside'] and fit['under'] and fit['legend'] and not fit['wraps'], fit)
    choose('crop')
    page.evaluate('LRFApp.setDate(new Date(LRFApp.planYear(), 6, 10)); LRFMap.fit()')
    page.wait_for_timeout(400)
    back = js("""({ lensed: document.querySelectorAll('#mapBeds .lensed, #mapBeds .lens-fig').length, fills: T.drawn().map(id => T.fill(id)).join('|'), plan: T.planJson() })""")
    check('back on Crop, every space is drawn as before and the plan is as it was', back['lensed'] == 0 and back['fills'] == crop0['fills'] and back['plan'] == crop0['plan'],
          {'lensed': back['lensed'], 'fills same': back['fills'] == crop0['fills'], 'plan same': back['plan'] == crop0['plan']})


WIDTHS = [int(w) for w in os.environ.get('WIDTHS', '1707').split(',')]
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for width in WIDTHS:
        ctx = browser.new_context(viewport={'width': width, 'height': 1440 if width >= 3000 else 900}, service_workers='block')
        page = ctx.new_page()
        if BACKUP:
            page.route('**/*', lambda r: r.continue_() if r.request.url.startswith('http://127.0.0.1') else r.abort())
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        AT['w'] = width
        try:
            run(page, width)
        except Exception as e:   # a check that cannot go on fails by name, with where it stopped
            check('the check ran to its end', False, repr(e)[:600])
        check('no error on the page', not errors, errors[:3])
        ctx.close()
    browser.close()

print('\n'.join(results))
print(json.dumps({'passed': len(results) - len(failed), 'of': len(results), 'failed': failed}))
sys.stdout.flush()
os._exit(0)

"""The map's lenses and the year in twelve maps, as a grower uses them, in a real browser on the made-up farm.

usage: python3 -I map_lenses_check.py <app-dir-or-built-site-dir> <shots-dir> [backup.zip]
Everything is found by its hook (data-hook) or by the space it is drawn for (data-bed); every subject is found on the plan.
The rules under test:
  - one control among the map's tools, after Labels, says what the map shows ("Whole season ▾", #139 build 1; placed there by
    the owner's word of Dec 5): a menu of four, Whole season, On this date, Projected revenue and In use, one at a time; it
    works from the keyboard; the key's heading names the one in hand; a kept value it does not know (once "for", Grown for) is
    Whole season; the season's bands and a lens can never both be on;
  - the map's top right is one row of eight tools; Year stands beside the map's date; the date opens the planner's calendar;
  - Whole season is the default (the owner's word, Dec 12, 2026); moving the map's date shows that day, On this date, for the
    visit only; On this date is the map as it always was (no lens class, no figure drawn on a space);
  - Revenue: the spaces' season figures add up, to the cent, to the Forecast page's projected revenue less what grows on the
    shared benches the map does not draw; a space's card says its own revenue and revenue per bed-foot; empty ground reads $0;
    ground marked for personal use earns nothing and reads so, and the map's total follows the Forecast's;
  - In use: a space's share of the season is the days a crop stands in it; empty ground reads 0%, ground planted all season 100%;
  - the choice is kept for the browser across a reload, Whole season too, and the plan holds no trace of it;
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


def settle(page, frames=2):
    page.evaluate(
        "(n) => new Promise(res => { const step = k => k <= 0 ? res() : requestAnimationFrame(() => step(k - 1)); step(n); })",
        frames,
    )


def wait_until(page, expr, arg=None, timeout=5000):
    try:
        page.wait_for_function("(arg) => Boolean(%s)" % expr, arg=arg, timeout=timeout)
        return True
    except Exception:
        return False


def wait_view_settled(page):
    page.evaluate("""() => new Promise(res => {
      let last = null, steady = 0, limit = 120;
      const step = () => {
        const v = LRFMap.view();
        const same = last && Math.abs(v.x - last.x) < 0.05 && Math.abs(v.y - last.y) < 0.05 && Math.abs(v.z - last.z) < 0.0005;
        steady = same ? steady + 1 : 0;
        last = v;
        if (steady >= 3 || --limit <= 0) res();
        else requestAnimationFrame(step);
      };
      requestAnimationFrame(() => requestAnimationFrame(step));
    })""")


def run(page, width):
    page.goto(url)
    page.wait_for_function('window.LRFApp && LRFApp.state.ready', timeout=30000)
    if BACKUP:
        page.set_input_files('#importFile', BACKUP)
        page.wait_for_function("LRFApp.state.plan.plantings.length > 600 && !LRFApp.isSample() && (LRFApp.storage() === 'memory' || (document.getElementById('saveState') || { dataset: {} }).dataset.state === 'saved')", timeout=60000)
    page.evaluate(HELPERS)
    page.evaluate('localStorage.removeItem("lrf.map.lens"); localStorage.removeItem("lrf.map.show")')
    page.reload()
    page.wait_for_function('window.LRFApp && LRFApp.state.ready', timeout=30000)
    settle(page)
    page.evaluate(HELPERS)
    js = page.evaluate
    opened = js("""({ title: document.querySelector('[data-hook=lens-menu]').textContent, heading: document.querySelector('[data-hook=lens-heading]').textContent,
        bands: document.querySelectorAll('#mapBeds .bed-fill.season').length, dated: document.querySelectorAll('#mapBeds .bed-fill[data-planting]').length })""")
    page.evaluate('LRFApp.setDate(new Date(LRFApp.planYear(), 6, 10)); LRFMap.fit()')
    settle(page)
    moved = js("""({ title: document.querySelector('[data-hook=lens-menu]').textContent, bands: document.querySelectorAll('#mapBeds .bed-fill.season').length,
        dated: document.querySelectorAll('#mapBeds .bed-fill[data-planting]').length, kept: localStorage.getItem('lrf.map.show') })""")
    check('a browser that has chosen nothing opens on the Whole season, every planted space in bands',
          opened['title'] == 'Whole season' and opened['heading'] == 'Whole season' and opened['bands'] > 0 and opened['dated'] == 0, opened)
    check('moving the map\'s date shows that day, On this date, and the choice kept in the browser is not changed',
          moved['title'] == 'On this date' and moved['bands'] == 0 and moved['dated'] > 0 and moved['kept'] is None, moved)
    def choose(key):   # through the key's heading: its menu, and the line for the one wanted
        page.locator('[data-hook=lens-menu]').click()
        settle(page, 1)
        page.locator(f'[data-hook=lens-menu-list] [data-hook=lens-choice][data-lens="{key}"]').click()
        settle(page)

    def chosen():   # what the key's menu has ticked, read with the menu open, then closed again
        page.locator('[data-hook=lens-menu]').click()
        settle(page, 1)
        out = js("""(() => { const on = [...document.querySelectorAll('[data-hook=lens-menu-list] [data-hook=lens-choice][aria-checked=true]')];
            return on.length === 1 ? on[0].dataset.lens : on.map(e => e.dataset.lens).join(','); })()""")
        page.keyboard.press('Escape')
        settle(page, 1)
        return out
    # what the map is drawn in: the heading, the season's bands, the lens's colours
    STATE = """(() => { const b = document.querySelector('[data-hook=lens-menu]'), k = document.querySelector('[data-hook=lens-heading]');
        return { title: b && k && b.textContent === k.textContent ? b.textContent : [b && b.textContent, k && k.textContent].join(' / '), bands: document.querySelectorAll('#mapBeds .bed-fill.season').length, dated: document.querySelectorAll('#mapBeds .bed-fill[data-planting]').length,
          lensed: document.querySelectorAll('#mapBeds .lensed').length, figs: document.querySelectorAll('#mapBeds .lens-fig').length }; })()"""

    def pick(bed):   # a click on a space opens its card
        page.keyboard.press('Escape')
        wait_view_settled(page)   # a card closed: the map glides back where a pick had moved it (240 ms, #146), then the next is aimed at
        box = page.locator(f'#mapBeds [data-bed="{bed}"] .bed-base').bounding_box()
        page.mouse.click(box['x'] + box['width'] / 2, box['y'] + box['height'] / 2)
        wait_view_settled(page)
        return js('T.line()')

    # ── On this date, after the date moved ──
    crop0 = js("""({ lensed: document.querySelectorAll('#mapBeds .lensed, #mapBeds .lens-fig').length, plan: T.planJson(),
        fills: T.drawn().map(id => T.fill(id)).join('|'), byBed: Object.fromEntries(T.drawn().map(id => [id, T.fill(id)])) })""")
    crop0['pressed'] = chosen()
    check('On this date, with no space coloured or written on by a lens', crop0['pressed'] == 'crop' and crop0['lensed'] == 0, crop0['pressed'])

    # ── the menu among the map's tools, after Labels and before "?", as Photo and Labels are; the key's heading names its choice ──
    head = js("""(() => { const b = document.querySelector('[data-hook=lens-menu]'), lab = document.getElementById('mapLabelToggle'); if (!b || !lab) return null;
        const after = getComputedStyle(b, '::after'), cs = getComputedStyle(b), ls = getComputedStyle(lab), k = document.querySelector('[data-hook=lens-heading]');
        const same = ['height', 'borderTopWidth', 'borderTopStyle', 'borderTopLeftRadius', 'fontSize', 'fontWeight', 'fontFamily', 'paddingLeft'].filter(p => cs[p] !== ls[p]);
        return { tag: b.tagName, text: b.textContent, popup: b.getAttribute('aria-haspopup'), expanded: b.getAttribute('aria-expanded'), afterLabels: lab.nextElementSibling === b,
          beforeHelp: !!b.nextElementSibling && b.nextElementSibling.textContent.trim() === '?' && !b.nextElementSibling.nextElementSibling, inTools: b.parentElement === lab.parentElement,
          differs: same, chevron: after.content !== 'none' && parseFloat(after.width) > 0, heading: k ? { tag: k.tagName, text: k.textContent, controls: k.querySelectorAll('button').length } : null }; })()""")
    page.locator('[data-hook=lens-menu]').hover()
    settle(page)
    hovered = js("getComputedStyle(document.querySelector('[data-hook=lens-menu]')).borderTopColor")
    page.mouse.move(5, 300)
    settle(page)
    rest = js("getComputedStyle(document.querySelector('[data-hook=lens-menu]')).borderTopColor")
    check('the colours\' menu is one of the map\'s tools, right after Labels and before ?, styled as Labels with a chevron that changes under the pointer, and says it opens a menu; the key\'s heading is a plain label naming it',
          bool(head) and head['tag'] == 'BUTTON' and head['text'] == 'On this date' and head['popup'] == 'menu' and head['expanded'] == 'false' and head['afterLabels'] and head['beforeHelp'] and head['inTools']
          and not head['differs'] and head['chevron'] and hovered != rest and head['heading'] == {'tag': 'SPAN', 'text': 'On this date', 'controls': 0},
          {'head': head, 'hover': hovered, 'rest': rest})
    page.locator('[data-hook=lens-menu]').click()
    settle(page)
    menu = js("""(() => { const m = document.querySelector('[data-hook=lens-menu-list]'), b = document.querySelector('[data-hook=lens-menu]'); if (!m) return null; const r = m.getBoundingClientRect(), br = b.getBoundingClientRect();
        const items = [...m.querySelectorAll('[data-hook=lens-choice]')];
        return { role: m.getAttribute('role'), keys: items.map(e => e.dataset.lens), names: items.map(e => e.firstChild.textContent), roles: items.map(e => e.getAttribute('role')), checked: items.filter(e => e.getAttribute('aria-checked') === 'true').map(e => e.dataset.lens),
          expanded: b.getAttribute('aria-expanded'), under: r.top >= br.bottom - 1 && Math.abs(r.right - br.right) < 2, inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0, focus: document.activeElement && document.activeElement.dataset.lens }; })()""")
    page.keyboard.press('Escape')
    settle(page)
    check('the menu holds the four, one line each, On this date ticked and holding the keyboard, under its button with their right edges in line, inside the window',
          bool(menu) and menu['role'] == 'menu' and menu['keys'] == ['season', 'crop', 'revenue', 'use'] and menu['names'] == ['Whole season', 'On this date', 'Projected revenue', 'In use']
          and menu['roles'] == ['menuitemradio'] * 4 and menu['checked'] == ['crop'] and menu['expanded'] == 'true' and menu['under'] and menu['inside'] and menu['focus'] == 'crop', menu)
    # each of the four, one at a time: the heading says it, the menu ticks it alone, and the map is drawn in it and in nothing else
    WANT = {'season': ('Whole season', True, False), 'revenue': ('Projected revenue', False, True), 'use': ('In use', False, True), 'crop': ('On this date', False, False)}
    seen = {}
    for key in ['season', 'revenue', 'use', 'crop']:
        choose(key)
        st = js(STATE)
        st['ticked'] = chosen()
        title, bands, lensed = WANT[key]
        st['ok'] = st['title'] == title and st['ticked'] == key and (st['bands'] > 0) == bands and (st['dated'] == 0) == bands and (st['lensed'] > 0) == lensed
        seen[key] = st
    check('each of the four, chosen one at a time: the heading says it, the menu ticks it alone, and the map is drawn in it',
          all(x['ok'] for x in seen.values()), seen)
    # the season's bands and a lens: one value, so asking for one puts the other away, whichever way it is asked
    choose('revenue')
    js('LRFMap.wholeSeason(true)')
    settle(page)
    a = js(STATE)
    a['ticked'] = chosen()
    choose('use')
    b = js(STATE)
    b['ticked'] = chosen()
    b['season'] = js('LRFMap.wholeSeason()')
    choose('crop')
    check('Whole season and a lens cannot both be on: the season asked for over Projected revenue puts the lens away, and In use chosen puts the bands away',
          a['title'] == 'Whole season' and a['bands'] > 0 and a['lensed'] == 0 and a['ticked'] == 'season' and b['title'] == 'In use' and b['bands'] == 0 and b['lensed'] > 0 and b['ticked'] == 'use' and b['season'] is False,
          {'season over revenue': a, 'use over season': b})
    # from the keyboard: down opens it on the line ticked, the arrows go round, Escape closes it, gives the heading the keyboard back
    # and lets go of nothing else (a bed picked stays picked), Enter picks
    some = js("T.drawn()[0]")
    js(f"LRFApp.select({{ type: 'bed', id: {json.dumps(some)} }})")
    settle(page)
    js("document.querySelector('[data-hook=lens-menu]').focus()")
    page.keyboard.press('ArrowDown')
    settle(page, 1)
    k1 = js("({ open: !!document.querySelector('[data-hook=lens-menu-list]'), focus: document.activeElement.dataset.lens || null })")
    page.keyboard.press('ArrowDown')
    page.keyboard.press('ArrowDown')
    k2 = js("document.activeElement.dataset.lens || null")
    page.keyboard.press('ArrowUp')
    page.keyboard.press('ArrowUp')
    page.keyboard.press('ArrowUp')
    k3 = js("document.activeElement.dataset.lens || null")
    page.keyboard.press('Escape')
    settle(page, 1)
    k4 = js("({ open: !!document.querySelector('[data-hook=lens-menu-list]'), focus: document.activeElement.dataset.hook || null, sel: (LRFApp.state.sel || {}).id || null })")
    page.keyboard.press('Enter')
    settle(page, 1)
    page.keyboard.press('ArrowDown')
    page.keyboard.press('Enter')
    settle(page)
    k5 = js(STATE)
    choose('crop')
    js('LRFApp.select(null)')
    wait_view_settled(page)
    check('the menu works from the keyboard: down opens it on the line ticked, the arrows go round it, Escape closes it, keeps what is picked and gives the heading the keyboard back, Enter picks',
          k1 == {'open': True, 'focus': 'crop'} and k2 == 'use' and k3 == 'season' and k4 == {'open': False, 'focus': 'lens-menu', 'sel': some} and k5['title'] == 'Projected revenue' and k5['lensed'] > 0,
          {'down': k1, 'down twice': k2, 'up thrice': k3, 'escape': k4, 'enter': k5})

    # ── Revenue ──
    choose('revenue')
    rev = js('T.revenue()')
    total = js("(() => { const el = document.querySelector('[data-hook=lens-total]'); return el ? +el.dataset.total : null; })()")
    off = rev['all'] - rev['onMap']
    page.locator('[data-hook=view-tab][data-view-btn=harvest]').click()
    wait_until(page, "LRFApp.state.view === 'harvest' && !!document.querySelector('[data-hook=fc-fig][data-fig=season] b')", timeout=5000)
    settle(page)
    lead = js("(() => { const el = document.querySelector('[data-hook=fc-fig][data-fig=season] b'); return el ? el.textContent : null; })()")
    page.locator('[data-hook=view-tab][data-view-btn=map]').click()
    wait_until(page, "LRFApp.state.view === 'map'", timeout=5000)
    settle(page)
    check('Revenue: the spaces add up, to the cent, to the Forecast\'s projected revenue less what the shared benches grow',
          total is not None and abs(total - rev['onMap']) < 0.005 and lead == js(f'T.money({rev["all"]})') and abs(total + off - rev['all']) < 0.005,
          {'total': total, 'onMap': rev['onMap'], 'lead': lead, 'all': rev['all']})
    planted = js("""(() => { const e = LRFApp.state.engine, r = T.revenue();
        const b = T.drawn().map(id => e.bedOf(id)).find(b => e.isSoilBed(b) && (r.by[b.id] || 0) > 50); return { id: b.id, rev: r.by[b.id], cap: e.capOf(b) }; })()""")
    said = pick(planted['id'])
    want = js(f'`Revenue ${{T.money({planted["rev"]})}} · ${{T.cents({planted["rev"] / planted["cap"]})}} per bed-foot`')
    check('Revenue: a bed\'s card says its revenue and its revenue per bed-foot', said == want, {'said': said, 'want': want})
    page.keyboard.press('Escape')
    wait_view_settled(page)
    box = page.locator(f'#mapBeds [data-bed="{planted["id"]}"] .bed-base').bounding_box()
    page.mouse.move(box['x'] + box['width'] / 2, box['y'] + box['height'] / 3)
    settle(page)
    hint = js("(() => { const t = document.querySelector('[data-hook=lens-tip]'); return t && t.getClientRects().length ? t.textContent : null; })()")
    panel = pick(planted['id'])
    check('Revenue: the hover hint and the side panel say what the card says', hint == want and panel == want, {'hint': hint, 'panel': panel, 'want': want})
    page.keyboard.press('Escape')
    wait_view_settled(page)
    js(f"LRFMap.fitGarden(LRFApp.state.engine.bedOf({json.dumps(planted['id'])}).gardenId)")
    settle(page)
    fig = js(f"""(() => {{ const t = document.querySelector('#mapBeds [data-bed="{planted['id']}"] .lens-fig'); return t ? {{ text: t.textContent, w: t.getBoundingClientRect().width }} : null; }})()""")
    want = js(f'`${{T.cents({planted["rev"] / planted["cap"]})}}/ft`')
    check('Revenue: close up, a bed has its revenue per bed-foot written on it', bool(fig) and fig['w'] > 0 and fig['text'] == want, {'fig': fig, 'want': want})
    js('LRFMap.fit()')
    settle(page)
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
    settle(page)
    said = js('T.line()')
    rev2 = js('T.revenue()')
    total2 = js("+document.querySelector('[data-hook=lens-total]').dataset.total")
    check('Revenue: a bed marked for personal use earns nothing, reads so, and the map\'s total follows the Forecast\'s',
          bool(said) and said.startswith('Grown for personal use · no revenue') and abs(total2 - rev2['onMap']) < 0.005 and abs(total - total2 - planted['rev']) < 0.01,
          {'said': said, 'total2': total2, 'onMap': rev2['onMap']})
    # a planting marked for sale in that ground earns, by the forecast's rule, and the card says the forecast's figure
    pid = js(f"LRFApp.state.engine.plantingsIn({json.dumps(planted['id'])}).filter(p => LRFApp.state.engine.calc(p))[0].id")
    js(f"LRFApp.setUse('planting', [{json.dumps(pid)}], 'commercial')")
    settle(page)
    rev3 = js('T.revenue()')
    said = pick(planted['id'])
    want = js(f'`Revenue ${{T.money({rev3["by"].get(planted["id"], 0)})}}`')
    check('Revenue: a planting for sale in ground for the house earns, and its bed says the Forecast\'s figure and that it holds both',
          rev3['by'].get(planted['id'], 0) > 0 and bool(said) and said.startswith(want + ' · ') and 'for sale' in said and 'for personal use' in said,
          {'said': said, 'want': want})
    page.keyboard.press('Escape')
    wait_view_settled(page)
    before_undo = js('LRFApp.state.undo.length')
    page.keyboard.press('Control+z')
    wait_until(page, 'LRFApp.state.undo.length < arg', arg=before_undo, timeout=3000)
    settle(page)
    before_undo = js('LRFApp.state.undo.length')
    page.keyboard.press('Control+z')
    wait_until(page, 'LRFApp.state.undo.length < arg', arg=before_undo, timeout=3000)
    settle(page)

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
    wait_view_settled(page)

    # ── kept for the browser, and nowhere in the plan ──
    plan1 = js('T.planJson()')
    page.reload()
    page.wait_for_function('window.LRFApp && LRFApp.state.ready', timeout=30000)
    settle(page)
    page.evaluate(HELPERS)
    kept = chosen()
    check('the lens is kept across a reload in this browser, and the plan holds no trace of it',
          kept == 'use' and plan1 == crop0['plan'] and 'lrf.map.lens' not in plan1 and '"lens"' not in plan1, {'kept': kept, 'same plan': plan1 == crop0['plan']})

    def reload():
        page.reload()
        page.wait_for_function('window.LRFApp && LRFApp.state.ready', timeout=30000)
        settle(page)
        page.evaluate(HELPERS)
    choose('season')
    reload()
    season_kept = js(STATE)
    season_kept['ticked'] = chosen()
    check('Whole season is kept across a reload too: the heading says it and the bands are drawn',
          season_kept['title'] == 'Whole season' and season_kept['ticked'] == 'season' and season_kept['bands'] > 0 and season_kept['lensed'] == 0, season_kept)
    # Edit layout takes the bands away while it is open, and they come back with the heading when it closes (the choice is the one value)
    js('LRFMapEdit.open({})')
    settle(page)
    in_layout = js(STATE)
    js('LRFMapEdit.close()')
    settle(page)
    out_layout = js(STATE)
    out_layout['ticked'] = chosen()
    check('Whole season comes back after Edit layout: the bands go while it is open, and when it closes the bands, the heading and the tick are Whole season again',
          in_layout['bands'] == 0 and out_layout['title'] == 'Whole season' and out_layout['ticked'] == 'season' and out_layout['bands'] > 0 and out_layout['lensed'] == 0, {'in layout': in_layout, 'after': out_layout})
    # a value this build does not know, as an older build kept it (Grown for, "for"), or one no build wrote: Whole season
    falls = {}
    for value in ['for', 'grown', '']:
        js(f'localStorage.setItem("lrf.map.show", {json.dumps(value)})')
        reload()
        st = js(STATE)
        st['ticked'] = chosen()
        falls[value or 'empty'] = st
    check('a kept value this build does not know ("for", once Grown for) opens on the Whole season',
          all(st['title'] == 'Whole season' and st['ticked'] == 'season' and st['bands'] > 0 and st['lensed'] == 0 and st['figs'] == 0 for st in falls.values()), falls)
    # a browser that chose before Dec 12, 2026, under the old key: its In the ground gives way to the Whole season, a lens is kept
    olds = {}
    for value in ['crop', 'revenue']:
        js(f'localStorage.removeItem("lrf.map.show"); localStorage.setItem("lrf.map.lens", {json.dumps(value)})')
        reload()
        olds[value] = chosen()
    check('a choice kept by an earlier build: In the ground opens on the Whole season, Projected revenue stays',
          olds == {'crop': 'season', 'revenue': 'revenue'}, olds)
    choose('use')
    page.evaluate('LRFApp.setDate(new Date(LRFApp.planYear(), 6, 10)); LRFMap.fit()')
    settle(page)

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
    settle(page)
    shown = js("(() => { const f = document.querySelector('#mapBeds .bed-fill'); return document.getElementById('map').classList.contains('dropping') ? getComputedStyle(f).fillOpacity : 'not dropping'; })()")
    page.mouse.up()
    settle(page)
    moved = js(f"(() => {{ const p = LRFApp.state.engine.planting({json.dumps(mover['id'])}); return {{ bed: p.bedId, date: p.date }}; }})()")
    check('in a lens a planting is dragged to another bed as on any day, and the crops show while it is carried',
          moved['bed'] == mover['to'] and moved['date'] == mover['date'] and shown == '1', {'moved': moved, 'shown': shown})
    before_undo = js('LRFApp.state.undo.length')
    page.keyboard.press('Control+z')
    wait_until(page, 'LRFApp.state.undo.length < arg', arg=before_undo, timeout=3000)
    settle(page)
    page.locator('#mapEditToggle').click()
    settle(page)
    layout = js(f"""(() => {{ const g = document.querySelector('#mapBeds [data-bed="{planted['id']}"]'), base = g.querySelector('.bed-base');
        return {{ lensFill: getComputedStyle(g).getPropertyValue('--lens').trim(), fill: getComputedStyle(base).fill,
          row: !!document.querySelector('[data-hook=lens-menu]').getClientRects().length || !!document.querySelector('[data-hook=year-open]').getClientRects().length }}; }})()""")
    check('Edit layout draws the ground as always and puts the lens away until it closes', not layout['row'] and layout['fill'] == crop0['byBed'][planted['id']], {**layout, 'crop': crop0['byBed'][planted['id']]})
    page.locator('#mapEditToggle').click()
    settle(page)

    # the key names the unit of every space off the bed-foot scale, as its own card says it
    units = js("""(() => { const e = LRFApp.state.engine, key = [...document.querySelectorAll('#mapLegend [data-hook=lens-scale] .lens-unit')].map(u => u.textContent)[1] || '';
        const said = [...new Set(T.drawn().map(id => e.bedOf(id)).filter(b => !e.isSoilBed(b)).map(b => (LRFMapLens.said(b).match(/ per ([a-z ]+)$/) || [])[1]))];
        return { key, said, ok: said.length > 0 && said.every(w => w && key.includes(w)) }; })()""")
    check('Revenue: the key\'s second scale names the unit each tower, container or bench is counted in', units['ok'], units)

    # ── the year ──
    # a runner's slowness only ever adds time: the year is opened three times (each opening builds it afresh), the best is held
    # to the figure, and all three are said (#263); the third opening stays open for what follows
    tries = []
    for k in range(3):
        if k:   # closed, and gone from the page, before it is opened again
            js("document.querySelector('[data-hook=year-done]').click()"); page.wait_for_selector('[data-hook=year]', state='detached', timeout=5000)
        tries.append(js("(() => { const t = performance.now(); document.querySelector('[data-hook=year-open]').click(); return performance.now() - t; })()"))
        page.wait_for_function("document.querySelectorAll('[data-hook=year] [data-hook=year-month]').length === 12", timeout=5000)
    settle(page)
    ms = min(tries)
    months = page.locator('[data-hook=year-month]').count()
    check('the year opens at once: twelve small maps, one a month', months == 12 and ms < 700, {'months': months, 'ms': round(ms), 'tries': [round(t) for t in tries]})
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
    def choose_year(key):
        page.locator(f'#mapYear [data-hook=lens-choice][data-lens="{key}"]').click()
        settle(page)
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
    settle(page)
    after = js('({ month: LRFApp.state.date.getMonth(), open: !!document.querySelector("[data-hook=year]") })')
    check('a press on a month closes the year and takes the map into that month', after['month'] == k and not after['open'], after)
    # anything asked for outside the year closes it first, so what opens is there to see: Loose ends, and one of its lines
    page.locator('[data-hook=year-open]').click()
    settle(page)
    page.locator('#settleBadge').click()
    settle(page)
    loose = js("({ open: !!document.querySelector('[data-hook=year]'), rows: [...document.querySelectorAll('[data-loose]')].filter(e => e.getClientRects().length).length })")
    if loose['rows']:
        page.locator('[data-loose]').first.click()
        settle(page)
    check('Loose ends, pressed while the year is open, closes the year and opens its list where it can be seen', not loose['open'] and loose['rows'] > 0, loose)
    page.keyboard.press('Escape')
    # Escape closes the year and keeps what is picked
    pick(planted['id'])
    page.locator('[data-hook=year-open]').click()
    settle(page)
    page.keyboard.press('Escape')
    settle(page)
    esc = js("({ open: !!document.querySelector('[data-hook=year]'), sel: (LRFApp.state.sel || {}).id || null })")
    check('Escape closes the year and keeps the bed that was picked', not esc['open'] and esc['sel'] == planted['id'], esc)
    page.keyboard.press('Escape')
    wait_view_settled(page)
    choose('revenue')

    # ── the frame: one row of eight at the top right, Year beside the date, the date's own calendar ──
    top = js("""(() => { const tools = document.querySelector('.map-tools'), shown = [...tools.children].filter(e => e.getClientRects().length), map = document.getElementById('mapView').getBoundingClientRect();
        const r = shown.map(e => e.getBoundingClientRect()), view = document.getElementById('mapView');
        return { names: shown.map(e => e.getAttribute('aria-label') || e.textContent.trim()), row: r.every(x => Math.abs(x.top - r[0].top) < 2), inside: r.every(x => x.left >= map.left && x.right <= map.right + 1),
          whole: shown.every(b => b.scrollWidth <= b.clientWidth + 1),
          more: [...view.querySelectorAll('button')].filter(b => b.getClientRects().length && !tools.contains(b) && !b.closest('#mapBar, #mapBeds, .lrf-card')).map(b => b.textContent.trim()).slice(0, 6),
          words: ['Colour by', 'Whole season', 'Grown for'].filter(w => view.innerText.includes(w)) }; })()""")
    check('the map\'s top right is one row of eight: Edit layout, +, −, Fit farm, Photo, Labels, the colours\' menu and ?, whole and inside the map; no Colour by, Whole season or Grown for over the map',
          len(top['names']) == 8 and top['names'][0] == 'Edit layout' and top['names'][3:6] == ['Fit farm', 'Photo', 'Labels'] and top['names'][6] == 'Projected revenue' and top['row'] and top['inside'] and top['whole'] and not top['more'] and not top['words'], top)
    yr = js("""(() => { const y = document.querySelector('[data-hook=year-open]'), d = document.querySelector('[data-hook=map-date]'); if (!y || !d) return null;
        const a = y.getBoundingClientRect(), b = d.getBoundingClientRect(), m = document.getElementById('mapView').getBoundingClientRect();
        return { beside: a.left > b.right && a.left - b.right < 80 && a.top < b.bottom && a.bottom > b.top, offMap: a.top >= m.bottom - 1, whole: y.scrollWidth <= y.clientWidth + 1 }; })()""")
    js("LRFApp.setView('timeline')")
    settle(page)
    yr_tl = js("({ year: document.querySelector('[data-hook=year-open]').getClientRects().length, date: document.querySelector('[data-hook=map-date]').getClientRects().length })")
    js("LRFApp.setView('map')")
    settle(page)
    check('Year stands beside the map\'s date, under the map, and only with the Map: on the Timeline the date stays and Year goes',
          bool(yr) and yr['beside'] and yr['offMap'] and yr['whole'] and yr_tl == {'year': 0, 'date': 1}, {'map': yr, 'timeline': yr_tl})
    # the date: the planner's calendar, over the date, each day saying what the map would show on it; a day picked is the map's date
    js("LRFApp.setDate(new Date(LRFApp.planYear(), 6, 10))")
    settle(page)
    cal_in = js("""(() => { const d = document.querySelector('[data-hook=map-date]'); d.click(); const c = document.querySelector('[data-hook=card-cal][data-use=map-date]'); if (!c) return null;
        const r = c.getBoundingClientRect(), b = d.getBoundingClientRect();
        return { above: r.bottom <= b.top + 1, inside: r.top >= 0 && r.left >= 0 && r.right <= innerWidth, focus: document.activeElement.dataset.day || null, today: LRFEngine.d2s(LRFApp.state.date),
          says: c.querySelector('[data-hook=card-cal-says]').textContent, native: document.querySelectorAll('.season input[type=date]').length, popup: d.getAttribute('aria-haspopup') }; })()""")
    want_n = js("""(() => { const e = LRFApp.state.engine, d = LRFApp.state.date, all = LRFApp.state.plan.beds.filter(b => b.active !== false && !e.isPool(b));
        return `${all.filter(b => e.cropsAt(b.id, d).length).length} of ${all.length} spaces planted`; })()""")
    check('the map\'s date opens the planner\'s own calendar over it, on the map\'s date, saying what the map shows on the day the keyboard is on; no browser date box',
          bool(cal_in) and cal_in['above'] and cal_in['inside'] and cal_in['focus'] == cal_in['today'] and want_n in cal_in['says'] and cal_in['native'] == 0 and cal_in['popup'] == 'dialog', {'cal': cal_in, 'want': want_n})
    to = js("LRFEngine.d2s(new Date(LRFApp.planYear(), 7, 20))")
    js("document.querySelector('[data-hook=card-cal] .card-cal-month .icon-btn:last-child').click()")
    settle(page, 1)
    page.locator(f'[data-hook=card-cal] [data-hook=card-cal-day][data-day="{to}"]').click()
    settle(page)
    picked = js("({ date: LRFEngine.d2s(LRFApp.state.date), open: !!document.querySelector('[data-hook=card-cal]'), focus: document.activeElement.dataset.hook || null })")
    check('a day picked in the calendar is the map\'s date, and the calendar closes with the keyboard back on the date',
          picked['date'] == to and not picked['open'] and picked['focus'] == 'map-date', {'picked': picked, 'want': to})
    # a change of the plan, and taking it back, leave the map's own calendar open; any other calendar closes with it
    # (the card is drawn again on every change of the plan)
    bed0 = js("(() => { const id = T.drawn()[0]; return { id, l: LRFApp.state.engine.bedOf(id).l }; })()")
    js("document.querySelector('[data-hook=map-date]').click()")
    settle(page)
    cal_a = js("!!document.querySelector('[data-hook=card-cal][data-use=map-date]')")
    changed_ = js(f"!!LRFApp.updateBeds([{json.dumps(bed0['id'])}], {{ l: {bed0['l'] + 1} }}, 'Change length')")
    settle(page)
    cal_b = js("!!document.querySelector('[data-hook=card-cal][data-use=map-date]')")
    js('LRFApp.undo()')
    settle(page)
    cal_c = js("!!document.querySelector('[data-hook=card-cal][data-use=map-date]')")
    page.keyboard.press('Escape')
    settle(page)
    check('the map\'s date calendar stays open when the plan changes and when the change is taken back',
          cal_a and changed_ and cal_b and cal_c and js('T.planJson()') == crop0['plan'], {'open': cal_a, 'changed': changed_, 'after the change': cal_b, 'after undo': cal_c})
    # the side panel's planting date (the card off) is drawn again with the panel: its calendar goes with the change, and is not left on a button that is gone
    side = js("LRFApp.state.plan.plantings[0].bedId")
    js("LRFCard.turn(false)")
    js(f"LRFApp.select({{ type: 'bed', id: {json.dumps(side)} }})")
    settle(page)
    js("document.querySelector('.bed-planting-trigger')?.click()")
    settle(page)
    js("document.querySelector('[data-hook=bed-planting-date]')?.click()")
    settle(page)
    side_a = js("({ open: !!document.querySelector('[data-hook=card-cal]'), map: !!document.querySelector('[data-hook=card-cal][data-use=map-date]'), inPanel: !!document.querySelector('.inspector [data-hook=bed-planting-date]') })")
    sl = js(f"LRFApp.state.engine.bedOf({json.dumps(side)}).l")
    js(f"LRFApp.updateBeds([{json.dumps(side)}], {{ l: {sl + 1} }}, 'Change length')")
    settle(page)
    side_b = js("!!document.querySelector('[data-hook=card-cal]')")
    js('LRFApp.undo()')
    settle(page)
    js('LRFCard.turn(true); LRFApp.select(null)')
    settle(page)
    check('a calendar opened from the side panel\'s planting date (the card off) closes when the plan changes: none is left on a button that is gone',
          side_a['open'] and not side_a['map'] and side_a['inPanel'] and not side_b and js('T.planJson()') == crop0['plan'], {'before': side_a, 'calendar after the change': side_b})
    choose('crop')
    page.evaluate('LRFApp.setDate(new Date(LRFApp.planYear(), 6, 10)); LRFMap.fit()')
    settle(page)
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

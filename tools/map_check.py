"""The map build in a real browser: the everyday map (eased view, crates that keep their place) and editing the layout
(pick, move, snap, guard rails, stretch, turn, nudge, copy, add, take out, make a garden, tidy, containers, measure, scale).

usage: python3 -I map_check.py <app-dir-or-built-site-dir> <shots-dir> [backup.zip]
Every subject is found on the page (a row of like beds, a group of containers, open ground): no name from any plan is in here.
The rules under test:
  - opening and leaving the layout mode changes nothing; moving, turning and copying ground changes no planting's dates or yield;
  - a crop keeps the same containers on every day it stands, and no container holds two crops;
  - what is dragged lines up with its neighbours and keeps their path; a change that would lay one space on another does not happen;
  - a bed with plantings does not go without a question, nor is it made shorter than what is planted in it;
  - every change waits, and is one Undo while it waits: the plan itself is written by Save alone, all of it as one step;
  - arrow keys move ground and leave the planning date alone;
  - the wheel starts at once and glides, about the pointer; a bed's panel shows its size and never changes it;
  - nothing is clipped or wrapped in the panel at 1280, 1480 or 3440 wide.
"""
import functools, http.server, json, os, socketserver, sys, threading
from playwright.sync_api import sync_playwright
SIDE_PANEL = "try { if (localStorage.getItem('lrf.tryCard') === null) localStorage.setItem('lrf.tryCard', '0'); } catch (_) {}"   # the side panel, as this check was written for; the card is the default since #175

target, shots = sys.argv[1], sys.argv[2]
BACKUP = sys.argv[3] if len(sys.argv) > 3 else None
ONLY = os.environ.get('ONLY', '')
os.makedirs(shots, exist_ok=True)
results, failed = [], []


def check(name, ok, detail=None):
    results.append(('ok   ' if ok else 'FAIL ') + name + ('' if ok or detail is None else ' ' + json.dumps(detail, default=str)[:900]))
    if not ok:
        failed.append(name)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=target))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = 'http://127.0.0.1:%d/index.html' % server.server_address[1]

HELPERS = """(() => {
  const G = LRFMapGeo, M = LRFMap, A = LRFApp;
  // the ground as it is drawn: while Edit layout is open, the plan with what waits to be saved in it
  const open = () => LRFMapEdit.on(), eng = () => (open() ? LRFMapEdit.now().engine : A.state.engine), plan = () => (open() ? LRFMapEdit.now().plan : A.state.plan), steps = () => (open() ? LRFMapEdit.steps().undo : A.state.undo);
  const drawn = () => M.spaces().map(id => M.shapeOf(id));
  window.T = {
    eng, plan, steps: () => steps().length,
    /** the ground as one string: every garden, bed and planting, the photo's scale and the farm's bed top */
    key() { const p = plan(), all = k => [...p[k]].sort((a, b) => (a.id < b.id ? -1 : 1)); return JSON.stringify([all('gardens'), all('beds'), all('plantings'), (p.map || {}).ftPerPx, (p.settings || {}).bedTopIn ?? null]); },
    client(x, y) { const r = document.getElementById('map').getBoundingClientRect(), p = M.toScreen(x, y); return { x: r.left + p[0], y: r.top + p[1] }; },
    at(id, lu = 0, lv = 0) { const s = M.shapeOf(id), [dx, dy] = G.outOf(s.rot, lu * s.W / 2, lv * s.L / 2); return T.client(s.x + dx, s.y + dy); },
    px(id) { const b = eng().bedOf(id); return b && b.px ? { x: b.px.x, y: b.px.y, rot: b.px.rot } : null; },
    /** every planting's dates and yield, as one string: the plan as the engine reads it */
    digest() { const e = eng(); return plan().plantings.map(p => { const r = e.calc(p); return r ? [p.id, p.bedId, +r.field, +r.first, +r.last, Math.round(e.yieldOf(p, r) * 1000), Math.round((r.len || 0) * 100)].join(':') : p.id + ':none'; }).join('|'); },
    /** a row of like beds: at least `least` soil beds of one garden, one size, one turn, in a line */
    row(least = 4, skip = []) {
      for (const g of plan().gardens) {
        if (skip.includes(g.id)) continue;
        const own = plan().beds.filter(b => b.gardenId === g.id && b.active !== false && eng().isSoilBed(b) && M.shapeOf(b.id));
        if (own.length < least || !own.every(b => +b.w === +own[0].w && +b.l === +own[0].l && b.px && b.px.rot === own[0].px.rot)) continue;
        if (!own.every(b => /^\\d+$/.test(String(b.bed)))) continue;
        const frame = G.upright(own[0].px.rot), boxes = own.map(b => G.box(M.shapeOf(b.id), frame)), level = boxes.every(x => Math.abs(x.v - boxes[0].v) < 1);
        if (!level) continue;
        const sorted = own.map((b, i) => ({ b, u: boxes[i].u })).sort((p, q) => p.u - q.u).map(o => o.b.id);
        return { gardenId: g.id, ids: sorted, w: +own[0].w, l: +own[0].l, frame, k: M.shapeOf(own[0].id).W / own[0].w };
      }
      return null;
    },
    /** how far (in the frame of `ids`) the group can be shifted to stand on open ground: the first offset that clears everything */
    openShift(ids, frame, grow = 1.0) {
      const set = new Set(ids), still = drawn().filter(s => !set.has(s.id)), own = ids.map(id => M.shapeOf(id)), box = G.boxAll(own, frame);
      const step = Math.max(box.u1 - box.u0, box.v1 - box.v0) * 0.25 + 20;
      for (let ring = 1; ring < 40; ring++) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        const [dx, dy] = G.outOf(frame, a * ring * step, b * ring * step);
        const moved = own.map(s => ({ ...s, x: s.x + dx, y: s.y + dy, W: s.W * grow, L: s.L * grow }));
        if (!moved.some(m => still.some(s => G.overlaps({ ...m, W: m.W + 30, L: m.L + 30 }, s)))) return { dx, dy };
      }
      return null;
    },
    undoLabel() { const u = steps(); return u.length ? u[u.length - 1].label : ''; },
    toast() { const t = document.getElementById('toast'); return t.classList.contains('show') ? t.textContent : ''; },
    fits(sel) { return [...document.querySelectorAll(sel)].filter(e => e.getClientRects().length).every(e => e.scrollWidth <= e.clientWidth + 1 && e.getClientRects().length === 1); }
  };
  return true;
})()"""


def apart(now, was):
    """The first place two plans written out differ: a whole plan is too long to read in a failure."""
    i = next((i for i, (a, b) in enumerate(zip(now, was)) if a != b), min(len(now), len(was)))
    return [now[max(0, i - 120):i + 60], was[max(0, i - 120):i + 60]]


def own_farm(page):
    """The built site opens on the example farm: the farm's own backup is loaded there."""
    if BACKUP and page.evaluate('LRFApp.isSample()'):
        page.set_input_files('#importFile', BACKUP)
        page.wait_for_function("!LRFApp.isSample() && LRFThumbs.count() > 100", timeout=240000)


def run(page, width):
    js = page.evaluate
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(url); page.wait_for_function('window.LRFApp && LRFApp.state.ready', timeout=90000)
    own_farm(page)
    js("LRFApp.setView('map'); LRFApp.setDate(new Date(LRFApp.planYear(), 5, 15)); LRFMapEdit.open({}); LRFMap.fit()"); page.wait_for_timeout(500)
    js(HELPERS)
    tag = '%d wide: ' % width

    def drag(a, b, steps=8, keys=(), hold=None, settle=120):
        for k in keys: page.keyboard.down(k)
        page.mouse.move(a['x'], a['y']); page.mouse.down()
        for i in range(1, steps + 1):
            page.mouse.move(a['x'] + (b['x'] - a['x']) * i / steps, a['y'] + (b['y'] - a['y']) * i / steps)
        page.wait_for_timeout(60)
        seen = hold() if hold else None
        page.mouse.up()
        for k in keys: page.keyboard.up(k)
        page.wait_for_timeout(settle)
        return seen

    saved0 = js('LRFApp.contentKey()')
    key0, digest0, n_beds0, n_gardens0 = js('T.key()'), js('T.digest()'), js('T.plan().beds.length'), js('T.plan().gardens.length')

    group = js("""(() => { const e = T.eng(); let best = null; for (const id of LRFMap.spaces()) { const b = e.bedOf(id); if (!e.isCt(b)) continue; const n = e.plantingsIn(id).length; if (!best || n > best.n) best = { id, n, count: +b.count }; } return best; })()""")

    # ───────────── the view ─────────────
    # A glide counts at most 50 ms of each frame, so on a busy machine it takes as long as its frames do: what is waited for is the zoom at rest.
    def rested():
        js('window.__rest = { z: 0, n: 0 }')
        page.wait_for_function('() => { const r = window.__rest, z = LRFMap.zoom(); r.n = z === r.z ? r.n + 1 : 0; r.z = z; return r.n > 4; }')

    # asked for by hand it is eased, asked for by the planner it lands at once
    home = js('LRFMap.zoom()')
    page.click('#mapZoomIn'); mid = js('LRFMap.zoom()'); rested(); zoomed = js('LRFMap.zoom()')
    check(tag + 'the zoom button is eased: the map is on its way a moment after the click and there after it', home <= mid < zoomed and abs(zoomed / home - 1.5) < 0.01, [home, mid, zoomed])
    js('LRFMap.fit(true)'); part = js('LRFMap.zoom()'); rested(); back = js('LRFMap.zoom()')
    check(tag + 'the whole farm glides back into view', part > back and abs(back - home) < 1e-6, [part, back, home])
    js('document.getElementById("mapZoomIn").click()'); js('LRFMap.fit()'); now = js('LRFMap.zoom()'); page.wait_for_timeout(350)
    check(tag + 'a fit asked for by the planner lands at once, and a glide in progress gives way to it', abs(now - home) < 1e-6 and abs(js('LRFMap.zoom()') - home) < 1e-6, [now, home])
    # The wheel is not eased. What the view is, is read inside the wheel event itself, after the map's own handler has run
    # (a listener on the window hears the event last), so "at once" is not a race with the browser. The pointer is held off
    # the middle of the map, so a zoom about the middle shows as ground sliding under the pointer.
    box = page.locator('#map').bounding_box()
    wx, wy = round(box['x'] + box['width'] * 0.3), round(box['y'] + box['height'] * 0.38)   # whole pixels: the event carries no fractions
    js("""(() => { window.__wheelSeen = []; window.__wheelSpy = e => window.__wheelSeen.push({ z: LRFMap.zoom(), at: LRFMap.toWorld(e.clientX, e.clientY) }); window.addEventListener('wheel', window.__wheelSpy, { passive: true }); })()""")
    page.mouse.move(wx, wy); under = js('LRFMap.toWorld(%d, %d)' % (wx, wy))
    page.mouse.wheel(0, -100); page.wait_for_function('() => window.__wheelSeen.length'); rested()
    seen = js('window.__wheelSeen'); w2 = js('LRFMap.zoom()'); at2 = js('LRFMap.toWorld(%d, %d)' % (wx, wy)); js("window.removeEventListener('wheel', window.__wheelSpy)")
    page.wait_for_timeout(200); w3 = js('LRFMap.zoom()')
    first = seen[0] if seen else {'z': 0, 'at': [1e9, 1e9]}
    # the wheel glides: the view has begun to move before the event is over, comes to rest a quarter larger, and stays
    check(tag + 'one notch of the mouse wheel starts the zoom at once and glides to a quarter larger: the view has moved before the event is over, lands a notch on, and rests there', len(seen) == 1 and home * 1.005 < first['z'] < home * 1.2 and abs(w2 / home - 1.25) < 0.004 and abs(w3 - w2) < 1e-9, [home, seen, w2, w3])
    # on an axis where the photo is smaller than the map it is kept in the middle of it, and where it has only just grown past the map its
    # edge is still held at the map's: on such an axis the ground cannot follow the pointer
    mid = js("""(() => { const p = document.getElementById('mapPhoto'), m = document.getElementById('map').getBoundingClientRect(); if (p.style.display === 'none' || !p.getAttribute('href')) return [false, false];
      const r = p.getBoundingClientRect(), held = (lo, hi, a, b) => (hi - lo < b - a - 1 ? Math.abs((lo - a) - (b - hi)) < 1.5 : Math.abs(lo - a) < 1.5 || Math.abs(b - hi) < 1.5);
      return [held(r.left, r.right, m.left, m.right), held(r.top, r.bottom, m.top, m.bottom)]; })()""")
    check(tag + 'the wheel zooms about the pointer: the ground under it stays under it, on each axis where the photo\'s bounds do not hold the view', len(seen) == 1 and (mid[0] or abs(at2[0] - under[0]) < 1e-6) and (mid[1] or abs(at2[1] - under[1]) < 1e-6), [under, at2, mid, seen])
    js('LRFMap.fit()')
    # a window that changes size is fitted again, unless the view was moved by hand
    page.set_viewport_size({'width': width - 180, 'height': 760}); page.wait_for_timeout(350)
    inview = js("""(() => { const r = document.getElementById('map').getBoundingClientRect(); return [...document.querySelectorAll('#mapBeds > g')].every(g => { const b = g.getBoundingClientRect(); return b.left >= r.left - 1 && b.right <= r.right + 1 && b.top >= r.top - 1 && b.bottom <= r.bottom + 1; }); })()""")
    check(tag + 'a window made smaller is fitted again: every space is still in view', inview and js('LRFMap.zoom()') < home, [inview, js('LRFMap.zoom()'), home])
    page.set_viewport_size({'width': width, 'height': 900}); page.wait_for_timeout(350)
    check(tag + 'and back at its first size it is fitted as it was', abs(js('LRFMap.zoom()') - home) < 1e-6, [js('LRFMap.zoom()'), home])
    box = page.locator('#map').bounding_box()
    blank = js("""(() => { const r = document.getElementById('map').getBoundingClientRect(); for (let x = r.left + 30; x < r.right - 30; x += 41) for (let y = r.top + 80; y < r.bottom - 120; y += 37) { if (!LRFMap.nearest(x, y, 40) && !document.elementFromPoint(x, y).closest('.plate, .garden-label, [data-bed]')) return { x, y }; } return null; })()""")
    page.mouse.move(blank['x'], blank['y']); page.mouse.wheel(0, -100)
    page.wait_for_function('was => LRFMap.zoom() > was', arg=home); rested()
    moved = js('LRFMap.zoom()')
    page.set_viewport_size({'width': width - 180, 'height': 760}); page.wait_for_timeout(350)
    check(tag + 'a view the grower has zoomed is left alone when the window changes size', abs(js('LRFMap.zoom()') - moved) < 1e-6 and moved > home, [moved, js('LRFMap.zoom()')])
    page.set_viewport_size({'width': width, 'height': 900}); page.wait_for_timeout(250)
    js('LRFMap.fit()'); page.wait_for_timeout(120)
    spot0 = js('LRFMap.toScreen(0, 0)')
    drag(blank, {'x': blank['x'] + 60, 'y': blank['y'] + 25})
    spot1 = js('LRFMap.toScreen(0, 0)')
    page.set_viewport_size({'width': width - 180, 'height': 760}); page.wait_for_timeout(350)
    spot2 = js('LRFMap.toScreen(0, 0)')
    # where the photo is shown the view is held to it: a resize may move a moved view only as far as that needs,
    # so the photo still covers the map on an axis where it is the larger, and lies wholly on it where it is the smaller
    held = js("""(() => { const p = document.getElementById('mapPhoto'), m = document.getElementById('map').getBoundingClientRect(); if (p.style.display === 'none' || !p.getAttribute('href')) return null;
      const r = p.getBoundingClientRect(), ax = (lo, hi, a, b) => (hi - lo >= b - a - 1.5 ? lo <= a + 1.5 && hi >= b - 1.5 : lo >= a - 1.5 && hi <= b + 1.5);
      return ax(r.left, r.right, m.left, m.right) && ax(r.top, r.bottom, m.top, m.bottom); })()""")
    # a photo smaller than the map is kept in the middle of it: there a drag gives and comes back, and moves the view only on an axis the photo fills
    went = abs(spot1[0] - spot0[0] - 60) < 1 and abs(spot1[1] - spot0[1] - 25) < 1
    check(tag + 'a drag on open ground moves the view as far as the photo\'s bounds let it, and a view moved that way is not fitted again when the window changes size: its zoom is kept and it moves only as far as the bounds need', (went or held is True) and (spot2 == spot1 or held is True) and abs(js('LRFMap.zoom()') - home) < 1e-6, [spot0, spot1, spot2, held])
    page.set_viewport_size({'width': width, 'height': 900}); page.wait_for_timeout(250)
    js('LRFMap.fit()')

    # ───────────── the layout mode ─────────────
    js("LRFMapEdit.close()"); page.wait_for_timeout(700)
    page.get_by_role('button', name='Arrange', exact=True).click(); page.wait_for_timeout(500)
    page.get_by_role('button', name='Edit layout', exact=True).click(); page.wait_for_timeout(400)
    mode = js("""({ on: LRFMapEdit.on(), body: document.body.dataset.layout, map: !!document.getElementById('mapPage').offsetParent, keys: ['leNew', 'leTape', 'lePicture'].every(id => document.getElementById(id).getClientRects().length),
      gardens: document.querySelectorAll('#layoutPanel .le-garden').length, waits: !!document.getElementById('leSave'), done: !!document.getElementById('leDone'),
      plan: [...document.querySelectorAll(':is(.library, .inspector, .season):not(.np)')].filter(el => el.getClientRects().length).length })""")
    check(tag + 'the Map’s Edit layout key opens the drawing of the ground: its keys, the gardens to press, nothing waiting to be saved, the Map itself put away and no panel of the plan beside it',
          mode['on'] and mode['body'] == 'on' and not mode['map'] and mode['keys'] and mode['gardens'] >= 1 and mode['done'] and not mode['waits'] and not mode['plan'], mode)
    js("LRFMap.fit()")
    stats = js("({ fits: T.fits('.np-lay-garden b, .np-layout > .np-head .np-key, #leFigures span'), spaces: (document.querySelector('[data-hook=layout-figures]').textContent.match(/([\\d,]+)(?= beds| other spaces)/g) || []).reduce((n, x) => n + +x.replace(/,/g, ''), 0), drawn: LRFMap.spaces().length })")
    check(tag + 'the line under the ground counts the spaces on it, and no label is clipped or wrapped', stats['fits'] and stats['spaces'] == stats['drawn'], stats)
    page.screenshot(path=os.path.join(shots, 'layout-%d.png' % width))

    hov = js("(() => { const id = LRFMap.spaces().find(id => { const r = LRFMap.element(id).getBoundingClientRect(), m = document.getElementById('map').getBoundingClientRect(); return r.width > 3 && r.height > 3 && r.left > m.left + 20 && r.right < m.right - 20 && r.top > m.top + 60 && r.bottom < m.bottom - 80; }); const r = LRFMap.element(id).querySelector('.bed-base').getBoundingClientRect(); return { id, x: r.left + r.width / 2, y: r.top + r.height / 2, name: T.eng().bedOf(id).bed }; })()")
    page.mouse.move(hov['x'] - 1, hov['y'] - 1); page.mouse.move(hov['x'], hov['y']); page.wait_for_timeout(80)
    card = js("({ hidden: document.querySelector('.le-read').hidden, text: document.querySelector('.le-read').textContent })")
    check(tag + 'the pointer over a space reads its garden, its name and what it measures', not card['hidden'] and str(hov['name']) in card['text'], card)

    row = js('T.row(4)')
    if not row:
        check(tag + 'a row of like beds was found to test', False)
        return errors
    ids, k = row['ids'], row['k']
    js("LRFMap.fitSpaces(%s, false, 0.9)" % json.dumps(ids)); page.wait_for_timeout(250)
    z = js('LRFMap.zoom()')

    js("LRFMapEdit.pick([LRFMap.spaces()[0]])"); page.keyboard.press('Escape'); page.wait_for_timeout(60)
    stays = js("({ on: LRFMapEdit.on(), picked: LRFMapEdit.picked().length })")
    check(tag + 'Escape lets go of what is picked and stays in the mode', stays['on'] and stays['picked'] == 0, stays)
    if not stays['on']:
        js('LRFMapEdit.open()')

    # pick: click, Shift-click, a garden's name, the list
    last, first = ids[-1], ids[0]
    c = js("T.at('%s')" % last); page.mouse.click(c['x'], c['y']); page.wait_for_timeout(80)
    one = js("""({ picked: LRFMapEdit.picked(), outlines: document.querySelectorAll('#mapEdit .le-pick').length, grips: document.querySelectorAll('#mapEdit .le-grip').length, turn: document.querySelectorAll('#mapEdit [data-le=turn]').length,
      fw: document.getElementById('fLayW').value, fl: document.getElementById('fLayL').value, word: [...document.querySelectorAll('#mapEdit .le-word')].map(e => e.textContent) })""")
    check(tag + 'a click picks a bed: it is outlined, its size is read on the map and in the panel, and it has ends, sides and a round handle to drag',
          one['picked'] == [last] and one['outlines'] == 1 and one['grips'] >= 2 and one['turn'] == 1 and float(one['fw']) == row['w'] * 12 and float(one['fl']) == row['l'] and any(' by ' in w for w in one['word']), one)
    c2 = js("T.at('%s')" % ids[-2]); page.keyboard.down('Shift'); page.mouse.click(c2['x'], c2['y']); page.keyboard.up('Shift'); page.wait_for_timeout(80)
    two = js("({ picked: LRFMapEdit.picked(), grips: document.querySelectorAll('#mapEdit .le-grip').length, box: document.querySelectorAll('#mapEdit .le-box').length, tidy: !!document.getElementById('leTidy') })")
    check(tag + 'Shift-click picks another: the two are boxed, and the panel offers lining up and spacing', two['picked'] == [last, ids[-2]] and two['grips'] == 0 and two['box'] == 1 and two['tidy'], two)
    lab = js("""(g => { const el = document.querySelector('#mapGardens .garden-label[data-garden="' + g + '"]'); if (!el || el.style.visibility === 'hidden') return null; const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })('%s')""" % row['gardenId'])
    if lab:
        page.mouse.click(lab['x'], lab['y']); page.wait_for_timeout(80)
        check(tag + 'a click on a garden’s name picks all of it', sorted(js('LRFMapEdit.picked()')) == sorted(ids) and js("+document.getElementById('leCount').value") == len(ids), js('LRFMapEdit.picked()'))
    page.keyboard.press('Escape'); page.wait_for_timeout(60)
    check(tag + 'with a whole garden picked, Escape lets go of it too', js('LRFMapEdit.picked()') == [] and js('LRFMapEdit.on()'))
    if not js('LRFMapEdit.on()'):
        js('LRFMapEdit.open()')
    page.click('.le-garden[data-garden="%s"]' % row['gardenId']); page.wait_for_timeout(450)
    listed = js("({ picked: LRFMapEdit.picked().length, inview: LRFMapEdit.picked().every(id => { const r = LRFMap.element(id).getBoundingClientRect(), m = document.getElementById('map').getBoundingClientRect(); return r.left >= m.left && r.right <= m.right && r.top >= m.top && r.bottom <= m.bottom; }) })")
    check(tag + 'the list of gardens picks a whole garden and brings it into view', listed['picked'] == len(ids) and listed['inview'], listed)
    js("LRFMap.fitSpaces(%s, false, 0.9)" % json.dumps(ids)); page.wait_for_timeout(200)

    # a whole garden picked: a click on one of its beds picks that bed alone; a drag past the threshold still moves the garden, picked whole
    mid = ids[len(ids) // 2]
    c = js("T.at('%s')" % mid); page.mouse.click(c['x'], c['y']); page.wait_for_timeout(120)
    check(tag + 'with a whole garden picked, a click on one of its beds, with no movement, picks that bed alone', js('LRFMapEdit.picked()') == [mid], js('LRFMapEdit.picked()'))
    js("LRFMapEdit.pickGarden('%s')" % row['gardenId'])
    js("LRFMap.fitSpaces(%s, false, 0.9)" % json.dumps(ids)); page.wait_for_timeout(200)
    whole0 = {i: js("T.px('%s')" % i) for i in ids}; undo0 = js('T.steps()')
    shiftG = js("T.openShift(%s, %s)" % (json.dumps(ids), row['frame']))
    a = js("T.at('%s')" % mid)
    b = js("(() => { const s = LRFMap.shapeOf('%s'); return T.client(s.x + %f, s.y + %f); })()" % (mid, shiftG['dx'], shiftG['dy']))
    mbox = page.locator('#map').bounding_box()
    b = {'x': min(max(b['x'], mbox['x'] + 30), mbox['x'] + mbox['width'] - 30), 'y': min(max(b['y'], mbox['y'] + 70), mbox['y'] + mbox['height'] - 90)}
    drag(a, b, keys=('Control',))
    whole1 = {i: js("T.px('%s')" % i) for i in ids}
    check(tag + 'with a whole garden picked, a drag from one of its beds moves the garden, and all of it stays picked',
          sorted(js('LRFMapEdit.picked()')) == sorted(ids) and any(whole1[i] != whole0[i] for i in ids) and js('T.steps()') == undo0 + 1, {'picked': js('LRFMapEdit.picked()'), 'undo': [undo0, js('T.steps()')]})
    page.keyboard.press('Control+z'); page.wait_for_timeout(150)
    check(tag + 'one Undo puts the garden back', js('T.key()') == key0 and all(js("T.px('%s')" % i) == whole0[i] for i in ids))
    js("LRFMapEdit.pick([])")
    js("LRFMap.fitSpaces(%s, false, 0.9)" % json.dumps(ids)); page.wait_for_timeout(200)

    # move: a bed dragged off to open ground, freely
    js("LRFMapEdit.pick([])")
    was = js("T.px('%s')" % last); a = js("T.at('%s')" % last)
    shift = js("T.openShift(['%s'], %s)" % (last, row['frame']))
    b = js("(() => { const s = LRFMap.shapeOf('%s'); return T.client(s.x + %f, s.y + %f); })()" % (last, shift['dx'], shift['dy']))
    box = page.locator('#map').bounding_box()
    b = {'x': min(max(b['x'], box['x'] + 30), box['x'] + box['width'] - 30), 'y': min(max(b['y'], box['y'] + 70), box['y'] + box['height'] - 90)}
    a, b = ({k: round(v) for k, v in p.items()} for p in (a, b))   # whole pixels: WebKit gives a mouse event no parts of one, and the drop is compared to 0.6
    still0 = js('LRFMap.toScreen(0, 0)')
    seen = drag(a, b, keys=('Control',), hold=lambda: js("({ read: document.querySelector('.le-read').textContent, hidden: document.querySelector('.le-read').hidden, pick: document.querySelectorAll('#mapEdit .le-pick').length })"))
    check(tag + 'the map itself stays still while a bed is dragged over it', js('LRFMap.toScreen(0, 0)') == still0 and js('LRFMapEdit.picked()') == [last], [still0, js('LRFMap.toScreen(0, 0)'), js('LRFMapEdit.picked()')])
    now = js("T.px('%s')" % last); z = js('LRFMap.zoom()')
    want = ((b['x'] - a['x']) / z, (b['y'] - a['y']) / z)
    free_ok = abs(now['x'] - was['x'] - want[0]) < 0.6 and abs(now['y'] - was['y'] - want[1]) < 0.6 and now['rot'] == was['rot']
    if abs(want[0]) + abs(want[1]) < 3:
        check(tag + 'open ground was found beside the row to drag a bed to', False, [shift, a, b])
    check(tag + 'a bed dragged with Ctrl goes exactly where it is dropped, and the card beside the pointer says how far', free_ok and 'ft' in seen['read'] and not seen['hidden'] and seen['pick'] == 1, {'was': was, 'now': now, 'want': want, 'seen': seen})
    check(tag + 'the move is one step, named', js('T.undoLabel()').startswith('Move '), js('T.undoLabel()'))
    check(tag + 'moving ground changes no planting’s dates or yield', js('T.digest()') == digest0)
    # dragged back roughly where it was: it finds the row's path and its line again by itself
    a = js("T.at('%s')" % last); home_at = js("(() => T.client(%f, %f))()" % (was['x'], was['y']))
    seen = drag(a, {'x': home_at['x'] + 3, 'y': home_at['y'] - 4}, hold=lambda: js("({ guides: document.querySelectorAll('#mapEdit .le-guide').length, gap: document.querySelectorAll('#mapEdit .le-gap').length, read: document.querySelector('.le-read').textContent })"))
    back = js("T.px('%s')" % last)
    check(tag + 'dropped a few pixels off its old place, a bed settles on the row’s own path and line: guide lines show what it matched',
          abs(back['x'] - was['x']) < 0.02 and abs(back['y'] - was['y']) < 0.02 and seen['guides'] >= 2 and seen['gap'] >= 1 and 'path' in seen['read'], {'was': was, 'back': back, 'seen': seen})
    page.keyboard.press('Control+z'); page.wait_for_timeout(120); page.keyboard.press('Control+z'); page.wait_for_timeout(120)
    check(tag + 'two Undos put the plan back exactly as it was', js('T.key()') == key0, apart(js('T.key()'), key0))

    # the guard rail: one space may not lie on another
    a = js("T.at('%s')" % last); onto = js("T.at('%s')" % ids[-2])
    seen = drag(a, onto, keys=('Control',), hold=lambda: js("({ bad: document.querySelectorAll('#mapEdit .le-pick.bad').length, read: document.querySelector('.le-read').textContent })"))
    check(tag + 'a bed dropped on its neighbour goes back where it was: red while it is held there, and the plan untouched',
          js('T.key()') == key0 and seen['bad'] == 1 and 'would lie on' in seen['read'] and 'would lie on' in js('T.toast()'), {'seen': seen, 'toast': js('T.toast()')})

    # stretch: the real length, the far end staying put
    js("LRFMapEdit.pick(['%s'])" % last); page.wait_for_timeout(60)
    grip = js("""(() => { const g = document.querySelector('#mapEdit .le-grip[data-le="v1"]'); if (!g) return null; const r = g.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()""")
    far0 = js("(() => { const s = LRFMap.shapeOf('%s'), p = LRFMapGeo.outOf(s.rot, 0, -s.L / 2); return [s.x + p[0], s.y + p[1]]; })()" % last)
    out = js("(() => { const s = LRFMap.shapeOf('%s'), p = LRFMapGeo.outOf(s.rot, 0, s.L / 2 + 3.2 * %f); return T.client(s.x + p[0], s.y + p[1]); })()" % (last, k))
    seen = drag(grip, out, hold=lambda: js("document.querySelector('.le-read').textContent"))
    grown = js("(() => { const b = T.eng().bedOf('%s'), s = LRFMap.shapeOf('%s'), p = LRFMapGeo.outOf(s.rot, 0, -s.L / 2); return { l: b.l, w: b.w, far: [s.x + p[0], s.y + p[1]] }; })()" % (last, last))
    check(tag + 'an end dragged out 3.2 ft lengthens the bed by 3 ft (half feet), the other end stays where it was, and the width is untouched',
          grown['l'] == row['l'] + 3 and grown['w'] == row['w'] and abs(grown['far'][0] - far0[0]) < 0.05 and abs(grown['far'][1] - far0[1]) < 0.05 and ' by ' in seen, {'grown': grown, 'far0': far0, 'seen': seen})
    check(tag + 'the new length is one step, named', 'length' in js('T.undoLabel()'), js('T.undoLabel()'))
    # dragged back to within reach of its neighbours' length, it takes their length exactly
    grip = js("""(() => { const r = document.querySelector('#mapEdit .le-grip[data-le="v1"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()""")
    out = js("(() => { const s = LRFMap.shapeOf('%s'), p = LRFMapGeo.outOf(s.rot, 0, s.L / 2 - 2.6 * %f); return T.client(s.x + p[0], s.y + p[1]); })()" % (last, k))
    seen = drag(grip, out, hold=lambda: js("document.querySelector('.le-read').textContent"))
    check(tag + 'dragged back near its neighbours’ length it takes theirs, and says whose', js("T.eng().bedOf('%s').l" % last) == row['l'] and 'same as' in seen, [js("T.eng().bedOf('%s').l" % last), seen])
    page.keyboard.press('Control+z'); page.wait_for_timeout(100); page.keyboard.press('Control+z'); page.wait_for_timeout(100)
    check(tag + 'and two Undos put it back', js('T.key()') == key0)
    # shorter than what is planted in it: the planner's own rule refuses. The subject is a bed with a planting of a stated length that
    # reaches the bed's end and fits it today. (A planting with no length of its own takes whatever its bed measures, so no bed is too
    # short for it; and one that already runs past the end is trouble the plan came with, which the rule lets stay.)
    full = js("""(() => { const e = T.eng(); for (const id of LRFMap.spaces()) { const b = e.bedOf(id); if (!e.isSoilBed(b) || b.l < 12) continue; if (e.plantingsIn(id).some(p => { const r = e.calc(p); return r && +p.ft > 0 && r.len >= b.l - 0.01 && !e.overflow(p, r); })) return id; } return null; })()""")
    check(tag + 'a bed with a planting of a stated length that reaches its end was found to shorten', bool(full), full)
    if full:
        js("LRFMapEdit.pick(['%s']); LRFMapEdit.resize('l', T.eng().bedOf('%s').l - 5)" % (full, full)); page.wait_for_timeout(120)
        check(tag + 'a bed cannot be made shorter than what is planted in it', js('T.key()') == key0 and 'run past the end' in js('T.toast()'), js('T.toast()'))

    # turn
    js("LRFMapEdit.pick(%s)" % json.dumps(ids)); page.wait_for_timeout(80)
    knob = js("(() => { const r = document.querySelector('#mapEdit [data-le=turn]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()")
    mid_at = js("(() => { const b = LRFMapGeo.boxAll(%s.map(id => LRFMap.shapeOf(id)), %s), p = LRFMapGeo.outOf(%s, b.u, b.v); return T.client(p[0], p[1]); })()" % (json.dumps(ids), row['frame'], row['frame']))
    import math
    ang = math.atan2(knob['y'] - mid_at['y'], knob['x'] - mid_at['x']) + math.radians(17.3); rad = math.hypot(knob['x'] - mid_at['x'], knob['y'] - mid_at['y'])
    seen = drag(knob, {'x': mid_at['x'] + rad * math.cos(ang), 'y': mid_at['y'] + rad * math.sin(ang)}, steps=10, hold=lambda: js("document.querySelector('.le-read').textContent"))
    rots = js("%s.map(id => T.px(id).rot)" % json.dumps(ids)); rot0 = was['rot']
    turned = [((r - rot0 + 540) % 360) - 180 for r in rots]
    if js('T.key()') == key0:
        check(tag + 'a garden turned by its round handle turns (or is refused where it would lie on another: here it was refused)', 'would lie on' in js('T.toast()'), [seen, js('T.toast()')])
    else:
        same = all(abs(t - turned[0]) < 1e-6 for t in turned)
        check(tag + 'a garden turned by its round handle turns as one, to a whole degree or a neighbour’s line, and the card says the angle', same and abs(turned[0] - 17.3) < 2.6 and abs(turned[0] * 10 - round(turned[0] * 10)) < 1e-6 and '°' in seen, {'turned': turned[:3], 'seen': seen})
        check(tag + 'turning ground changes no planting’s dates or yield', js('T.digest()') == digest0)
        page.keyboard.press('Control+z'); page.wait_for_timeout(120)
    check(tag + 'Undo puts the turn back', js('T.key()') == key0)

    # arrow keys: ground moves, the planning date does not; a run of presses is one step
    js("LRFMapEdit.pick(%s)" % json.dumps(ids)); date0 = js('+LRFApp.state.date'); undo0 = js('T.steps()')
    shift = js("T.openShift(%s, %s)" % (json.dumps(ids), row['frame']))
    for _ in range(3): page.keyboard.press('ArrowUp' if shift and shift['dy'] < 0 and abs(shift['dy']) >= abs(shift['dx']) else 'ArrowDown' if shift and abs(shift['dy']) >= abs(shift['dx']) else 'ArrowLeft' if shift and shift['dx'] < 0 else 'ArrowRight')
    during = js('T.steps()'); page.wait_for_timeout(900)
    after = js("({ undo: T.steps(), date: +LRFApp.state.date, px: T.px('%s'), label: T.undoLabel(), toast: T.toast() })" % last)
    dist = math.hypot(after['px']['x'] - was['x'], after['px']['y'] - was['y']) * js('LRFMap.feetPerPx()')
    if after['undo'] == undo0:
        check(tag + 'three presses of an arrow key nudge the garden (here there was no room: it was refused, and said so)', 'would lie on' in after['toast'], after)
    else:
        check(tag + 'three presses of an arrow key move the garden a foot and a half, as one step once the keys rest, and leave the planning date alone',
              during == undo0 and after['undo'] == undo0 + 1 and after['date'] == date0 and abs(dist - 1.5) < 0.01 and after['label'].startswith('Nudge '), {'after': after, 'dist': dist})
        page.keyboard.press('Control+z'); page.wait_for_timeout(120)
    check(tag + 'Undo puts the nudge back', js('T.key()') == key0)

    # copy: Alt-drag leaves the bed and sets down a copy
    js("LRFMapEdit.pick([]); LRFMap.fitSpaces(%s, false, 0.9)" % json.dumps(ids)); page.wait_for_timeout(200)
    highest = js("Math.max(...T.plan().beds.filter(b => b.gardenId === '%s').map(b => +b.bed))" % row['gardenId'])
    a = js("T.at('%s')" % last); shift = js("T.openShift(['%s'], %s)" % (last, row['frame']))
    b = js("(() => { const s = LRFMap.shapeOf('%s'); return T.client(s.x + %f, s.y + %f); })()" % (last, shift['dx'], shift['dy']))
    box = page.locator('#map').bounding_box()
    b = {'x': min(max(b['x'], box['x'] + 30), box['x'] + box['width'] - 30), 'y': min(max(b['y'], box['y'] + 70), box['y'] + box['height'] - 90)}
    drag(a, b, keys=('Alt',))
    copied = js("""(() => { const P = T.plan(), picked = LRFMapEdit.picked(), nb = P.beds.find(b => b.id === picked[0]), src = P.beds.find(b => b.id === '%s');
      return { n: P.beds.length, name: nb && nb.bed, garden: nb && nb.gardenId === src.gardenId, w: nb && nb.w, l: nb && nb.l, srcAt: T.px('%s'), names: P.beds.filter(b => b.gardenId === src.gardenId).map(b => +b.bed), plantings: nb ? T.eng().plantingsIn(nb.id).length : -1, label: T.undoLabel() }; })()""" % (last, last))
    check(tag + 'Alt-drag leaves the bed where it is and sets down a copy: the same size, the next number, in the same garden, with nothing planted in it',
          copied['n'] == n_beds0 + 1 and copied['garden'] and copied['w'] == row['w'] and copied['l'] == row['l'] and copied['srcAt'] == was and copied['name'] == str(highest + 1) and len(set(copied['names'])) == len(copied['names']) and copied['plantings'] == 0 and copied['label'].startswith('Copy '), copied)
    # the copy is empty, so it can go; a bed with plantings cannot
    page.keyboard.press('Delete'); page.wait_for_timeout(150)
    check(tag + 'an empty bed is taken out with Delete, as one step', js('T.plan().beds.length') == n_beds0 and js('T.undoLabel()').startswith('Take out '), js('T.undoLabel()'))
    page.keyboard.press('Control+z'); page.wait_for_timeout(100); page.keyboard.press('Control+z'); page.wait_for_timeout(100)
    planted = js("(() => { const e = T.eng(); return LRFMap.spaces().find(id => e.plantingsIn(id).length > 0); })()")
    js("LRFMapEdit.pick(['%s'])" % planted); page.keyboard.press('Delete'); page.wait_for_timeout(150)
    asks = js("({ said: [...document.querySelectorAll('[data-hook=layout-ask], [data-hook=layout-held]')].map(e => e.textContent), edge: document.querySelectorAll('#mapEdit .le-held').length, shut: document.getElementById('leSave').disabled })")
    check(tag + 'a space that holds plantings stays when it is taken out: it has an orange edge, the page says what it holds, and there is nothing to save', js('T.key()') == key0 and len(asks['said']) == 1 and 'hold' in asks['said'][0] and asks['edge'] == 1 and asks['shut'], asks)
    page.click('[data-hook=keep-beds]'); page.wait_for_timeout(120)
    check(tag + '“Keep the bed” ends the question, and nothing waits', js('LRFMapEdit.now().lines.length') == 0 and js("!!document.getElementById('leDone')"))

    # add the next bed of a row
    js("LRFMapEdit.pick(['%s'])" % last); page.wait_for_timeout(60)
    page.click('#leAdd'); page.wait_for_timeout(150)
    added = js("""(() => { const P = T.plan(), id = LRFMapEdit.picked()[0], nb = P.beds.find(b => b.id === id), G = LRFMapGeo, s = id && LRFMap.shapeOf(id), prev = LRFMap.shapeOf('%s'), before = LRFMap.shapeOf('%s');
      const want = { ...prev, x: prev.x + prev.x - before.x, y: prev.y + prev.y - before.y }, free = !LRFMap.spaces().some(i => i !== id && i !== '%s' && G.overlaps(want, LRFMap.shapeOf(i)));   // is the place one step on open ground?
      return { n: P.beds.length, toast: T.toast(), step: s ? [s.x - prev.x, s.y - prev.y] : null, pitch: [prev.x - before.x, prev.y - before.y], l: nb && nb.l, name: nb && nb.bed, free }; })()""" % (last, ids[-2], last))
    if added['n'] == n_beds0:
        check(tag + '“Add the next one” adds a bed past the end of the row (here there was no room, and it said so)', 'No room' in added['toast'] and not added['free'], added)   # "no room" is right only where the place one step on is taken
    else:
        check(tag + '“Add the next one” sets a bed one step past the end of the row: the step the row keeps, the same size, the next number',
              abs(added['step'][0] - added['pitch'][0]) < 0.02 and abs(added['step'][1] - added['pitch'][1]) < 0.02 and added['l'] == row['l'] and int(added['name']) == len(ids) + 1 or int(added['name']) > 0 and abs(added['step'][0] - added['pitch'][0]) < 0.02, added)
        page.keyboard.press('Control+z'); page.wait_for_timeout(120)
    check(tag + 'and Undo takes it away again', js('T.key()') == key0)

    # ───────────── a garden made on the ground ─────────────
    js("LRFMapEdit.pick([]); LRFMap.fit()"); page.wait_for_timeout(200)
    page.click('#leNew'); page.wait_for_timeout(500)
    block = lambda: js("(() => { const n = LRFGardenMaker.now(); return n && { ...n, ghosts: document.querySelectorAll('#mapOver .le-new').length, red: document.querySelectorAll('#mapOver .le-new.bad').length, sum: document.getElementById('gmSum').textContent, shut: document.getElementById('gmKeep').disabled }; })()")
    grip = lambda le: js("""(le => { const r = document.querySelector('#mapEdit [data-le="' + le + '"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })('%s')""" % le)
    px = lambda: js('LRFMap.zoom() / LRFMap.feetPerPx()')   # pixels of the screen in a foot
    new, usual = block(), js('LRFMapEdit.typical()')
    check(tag + 'a garden to be made lies on open ground, with beds of the farm’s usual width and path', not new['on'] and not new['shut'] and new['ghosts'] == new['spec']['beds'] and new['spec']['w'] == usual['bedFt'] and new['spec']['path'] == usual['pathFt'], new)
    for field, value in (('gmBeds', '8'), ('gmWidth', '60'), ('gmLength', '40'), ('gmPath', '18')):
        page.fill('#' + field, value); page.press('#' + field, 'Tab')
    page.wait_for_timeout(450); at = block()
    check(tag + 'its numbers typed are the block on the ground', at['spec'] == {'beds': 8, 'w': 5, 'l': 40, 'path': 1.5} and at['ghosts'] == 8, at)
    # open ground of about 100 x 110 ft, with room beside the block for what is done to it below
    js('LRFMap.fit()'); page.wait_for_timeout(120)
    spot = js("""(() => { const G = LRFMapGeo, M = LRFMap, k = 1 / M.feetPerPx(), r = document.getElementById('map').getBoundingClientRect(), still = M.spaces().map(id => M.shapeOf(id));
      for (let x = r.left + 60; x < r.right - 60; x += 23) for (let y = r.top + 90; y < r.bottom - 90; y += 19) {
        const [wx, wy] = M.toWorld(x, y); if (!still.some(s => G.overlaps({ x: wx, y: wy, rot: 0, W: 100 * k, L: 110 * k }, s))) return { x, y }; }
      return null; })()""")
    if not spot:
        check(tag + 'open ground for a new garden was found on the map', False)
        return errors
    here = js("(() => { const { at } = LRFGardenMaker.now(); return T.client(at.x, at.y); })()"); drag(here, spot, keys=('Control',)); at = block()
    to = js("(() => { const { at } = LRFGardenMaker.now(); return T.client(at.x, at.y); })()")
    check(tag + 'taken by its middle it goes where it is dropped, the same size', abs(to['x'] - spot['x']) < 1.5 and abs(to['y'] - spot['y']) < 1.5 and at['spec']['beds'] == 8 and at['at']['rot'] == new['at']['rot'], [spot, to])
    js("(() => { const { at, wide, long } = LRFGardenMaker.now(), k = 1 / LRFMap.feetPerPx(); LRFMap.fitShapes([{ ...at, W: wide * k, L: long * k }], false, 0.5); })()"); page.wait_for_timeout(200)
    way = js("(() => { const { at } = LRFGardenMaker.now(), [x, y] = LRFMapGeo.outOf(at.rot, 1, 0), [u, v] = LRFMapGeo.outOf(at.rot, 0, 1); return { across: [x, y], along: [u, v] }; })()")
    pull = lambda le, axis, ft: (lambda g, d: drag(g, {'x': g['x'] + way[axis][0] * d, 'y': g['y'] + way[axis][1] * d}, hold=lambda: js("[...document.querySelectorAll('#mapEdit .le-word')].map(e => e.textContent)")))(grip(le), ft * px())
    words = pull('row-beds', 'across', 13); a = block()['spec']; pull('row-length', 'along', 10); b = block()['spec']; pull('row-path', 'across', 1); c = block()['spec']; page.screenshot(path=os.path.join(shots, 'new-garden-%d.png' % width))
    check(tag + 'its grips add beds, lengthen them and widen the paths, each with its figure beside it', a['beds'] == 10 and '10 beds' in words and b['l'] == 50 and b['beds'] == 10 and c['path'] == 3.5 and c['w'] == 5, [words, a, b, c])
    for _ in range(3): page.keyboard.press('Control+z'); page.wait_for_timeout(80)
    check(tag + 'Undo takes the three back one at a time, and nothing is in the plan yet', block()['spec'] == at['spec'] and js('LRFApp.contentKey()') == saved0, block()['spec'])
    page.fill('#gmName', 'Test ground'); page.press('#gmName', 'Tab'); page.click('#gmKeep'); page.wait_for_timeout(500); fit5 = 8
    made = js("""(() => { const P = LRFApp.state.plan, g = P.gardens.find(g => g.name === 'Test ground'), own = g ? P.beds.filter(b => b.gardenId === g.id) : [], G = LRFMapGeo, shapes = own.map(b => LRFMap.shapeOf(b.id)), others = LRFMap.spaces().filter(id => !own.some(b => b.id === id)).map(id => LRFMap.shapeOf(id));
      return { garden: !!g, type: g && g.type, n: own.length, names: own.map(b => b.bed), w: own.map(b => b.w), placed: own.every(b => b.px && Number.isFinite(b.px.x)), picked: LRFMapEdit.picked().length, tool: LRFMapEdit.tool(), gid: g && g.id,
        clear: shapes.every((s, i) => shapes.every((t, j) => i >= j || !G.overlaps(s, t)) && !others.some(o => G.overlaps(s, o))), undo: LRFApp.state.undo.map(u => u.label), waits: LRFMapEdit.now().lines.length,
        free: own.every(b => LRFApp.state.engine.bedStatus(b, LRFApp.state.date).free > 0), env: own.length ? LRFApp.state.engine.envOf(own[0]) : '' }; })()""")
    check(tag + 'kept, the garden and its beds are in the plan in one step: numbered from 1, clear of each other and of everything else, a field the engine can plant in, and picked',
          made['garden'] and made['type'] == 'field' and made['n'] == fit5 and made['names'] == [str(i + 1) for i in range(fit5)] and all(w == 5 for w in made['w']) and made['placed'] and made['picked'] == fit5 and made['tool'] is None and made['clear'] and len(made['undo']) == 1 and not made['waits'] and made['free'] and made['env'] == 'field', made)
    check(tag + 'a new garden changes no planting already in the plan', js('T.digest()') == digest0)
    plantable = js("""(gid => { const P = LRFApp.state.plan, bed = P.beds.find(b => b.gardenId === gid), date = LRFApp.state.date; let ok = 0;
      for (const c of P.crops.slice(0, 60)) if (LRFApp.preview({ cropId: c.id }, { bedId: bed.id, date, survey: true }).state === 'ok') ok++;
      return ok; })('%s')""" % made['gid'])
    check(tag + 'its beds take crops like any other field bed', plantable >= 1, plantable)
    new_ids = js('LRFMapEdit.picked()'); saved1 = js('LRFApp.contentKey()')
    js("LRFMap.fitSpaces(%s, false, 0.8)" % json.dumps(new_ids)); page.wait_for_timeout(200)
    if page.locator('#leMore').is_visible(): page.click('#leMore'); page.wait_for_timeout(120)   # on a wide screen all of it stands open

    # tidy: space, even out, line up, rows, number
    k1 = js("LRFMap.shapeOf('%s').W / 5" % new_ids[0])
    gaps = "(() => { const G = LRFMapGeo, s = LRFMapEdit.picked().map(id => LRFMap.shapeOf(id)), f = G.upright(s[0].rot), b = s.map(x => G.box(x, f)).sort((p, q) => p.u - q.u); return b.slice(1).map((x, i) => (x.u0 - b[i].u1) / %f); })()" % k1
    page.fill('#lePath', '36'); page.click('#leSpread'); page.wait_for_timeout(150)
    g3 = js(gaps)
    check(tag + '“This path” sets every path to the figure typed, in inches', len(g3) == fit5 - 1 and all(abs(g - 3) < 0.01 for g in g3) and js('T.undoLabel()').startswith('Space '), g3)
    js("(() => { const id = LRFMapEdit.picked()[1], s = LRFMap.shapeOf(id), [dx, dy] = LRFMapGeo.outOf(s.rot, 1.1 * %f, 4 * %f); LRFMapEdit.pick([id]); })()" % (k1, k1))
    page.keyboard.press('ArrowRight'); page.keyboard.press('ArrowRight'); page.keyboard.press('ArrowDown'); page.wait_for_timeout(900)
    js("LRFMapEdit.pick(%s)" % json.dumps(new_ids)); page.wait_for_timeout(80)
    page.click('#leEven'); page.wait_for_timeout(150)
    ge = js(gaps)
    check(tag + '“Even paths” keeps the two outer beds and makes the paths between them equal', all(abs(g - ge[0]) < 0.01 for g in ge) and abs(sum(ge) - 3 * (fit5 - 1)) < 0.02, ge)
    page.click('#leTidy [data-align="v0"]'); page.wait_for_timeout(150)
    tops = js("(() => { const G = LRFMapGeo, s = LRFMapEdit.picked().map(id => LRFMap.shapeOf(id)), f = G.upright(s[0].rot); return s.map(x => G.box(x, f).v0); })()")
    check(tag + '“Top ends” lines every bed’s top end up on one line', max(tops) - min(tops) < 0.02, tops)
    if fit5 >= 4:
        page.fill('#leCols', str(fit5 // 2)); page.fill('#lePath', '24'); page.fill('#leEnd', '6'); page.click('#leRows'); page.wait_for_timeout(180)
        rows = js("(() => { const G = LRFMapGeo, s = %s.map(id => LRFMap.shapeOf(id)), f = G.upright(s[0].rot), b = s.map(x => G.box(x, f)); return { v: b.map(x => x.v0).sort((p, q) => p - q).filter((v, i, all) => !i || v - all[i - 1] > 1), gap: (b[1].u0 - b[0].u1) / %f, end: (b[%d].v0 - b[0].v1) / %f, toast: T.toast(), label: T.undoLabel() }; })()" % (json.dumps(new_ids), k1, fit5 // 2, k1))
        if rows['label'].startswith('Set '):
            check(tag + '“In rows” puts so many side by side with the path typed, and the next row past the end gap typed', len(rows['v']) == math.ceil(fit5 / (fit5 // 2)) and abs(rows['gap'] - 2) < 0.01 and abs(rows['end'] - 6) < 0.01, rows)
        else:
            check(tag + '“In rows” (here the rows would lie on other ground, and it said so)', 'would lie on' in rows['toast'], rows)
    # numbering follows how they read
    js("LRFMapEdit.pick(['%s'])" % new_ids[0]); page.fill('#leBed', '99'); page.press('#leBed', 'Enter'); page.wait_for_timeout(120); js("LRFMapEdit.pick(%s)" % json.dumps(new_ids[::-1])); page.wait_for_timeout(120)
    page.click('#leNumber'); page.wait_for_timeout(150)
    order = js("(() => { const G = LRFMapGeo, ids = LRFMapEdit.picked(), s = G.reading(ids.map(id => LRFMap.shapeOf(id))); return s.map(x => T.eng().bedOf(x.id).bed); })()")
    check(tag + '“Number” numbers the beds as they read on the ground', order == [str(i + 1) for i in range(fit5)], order)
    js("LRFMapEdit.pick(%s)" % json.dumps(new_ids)); page.wait_for_timeout(80)
    # sizes typed for many at once
    page.fill('#fLayW', '48'); page.press('#fLayW', 'Tab'); page.wait_for_timeout(150)
    ws = js("%s.map(id => T.eng().bedOf(id).w)" % json.dumps(new_ids))
    check(tag + 'a width typed with several beds picked sets them all, as one step', all(w == 4 for w in ws) and 'wide' in js('T.undoLabel()'), [ws, js('T.undoLabel()')])
    ls = js("%s.map(id => T.eng().bedOf(id).l)" % json.dumps(new_ids))
    page.fill('#fLayL', '1500'); page.press('#fLayL', 'Tab'); page.wait_for_timeout(150)
    long = js("(ids => ({ l: ids.map(id => T.eng().bedOf(id).l), on: ids.some(id => LRFMap.spaces().some(o => !ids.includes(o) && LRFMapGeo.overlaps(LRFMap.shapeOf(id), LRFMap.shapeOf(o)))), toast: T.toast() }))(%s)" % json.dumps(new_ids))
    check(tag + 'a length that would lay the garden on another is refused (where the ground is open that far it is taken, and lies on nothing)', not long['on'] and (long['l'] != ls or 'would lie on' in long['toast']), long)
    if long['l'] != ls: page.keyboard.press('Control+z'); page.wait_for_timeout(120)
    js("LRFMapEdit.pick(%s)" % json.dumps(new_ids[:1])); page.wait_for_timeout(80)
    broad = js("T.eng().bedOf(%s).w" % json.dumps(new_ids[0]))
    page.fill('#fLayW', '240'); page.press('#fLayW', 'Tab'); page.wait_for_timeout(150)
    one = js("(id => ({ w: T.eng().bedOf(id).w, toast: T.toast() }))(%s)" % json.dumps(new_ids[0]))
    check(tag + 'a width that would lay one bed on its neighbour is refused, and says on what', one['w'] == broad and 'would lie on' in one['toast'], one)
    js("LRFMapEdit.pick(%s)" % json.dumps(new_ids)); page.wait_for_timeout(80)
    page.fill('#fLayW', '480'); page.press('#fLayW', 'Tab'); page.wait_for_timeout(150)
    check(tag + 'and so is one no bed could be', all(w == 4 for w in js("%s.map(id => T.eng().bedOf(id).w)" % json.dumps(new_ids))) and 'between' in js('T.toast()'), js('T.toast()'))
    # the whole garden: how large it is drawn against the photo
    mid0 = js("(() => { const s = %s.map(id => LRFMap.shapeOf(id)), b = LRFMapGeo.boxAll(s, 0); return { u: b.u, v: b.v, w: b.u1 - b.u0, W: s[0].W }; })()" % json.dumps(new_ids))
    page.fill('#leDrawn', '90'); page.press('#leDrawn', 'Tab'); page.wait_for_timeout(150)
    mid1 = js("(() => { const s = %s.map(id => LRFMap.shapeOf(id)), b = LRFMapGeo.boxAll(s, 0), g = T.plan().gardens.find(g => g.name === 'Test ground'); return { u: b.u, v: b.v, w: b.u1 - b.u0, W: s[0].W, scale: g.mapScale, wft: T.eng().bedOf('%s').w }; })()" % (json.dumps(new_ids), new_ids[0]))
    check(tag + 'a garden drawn at 90% shrinks on the map about its middle, and its beds’ real sizes do not change',
          abs(mid1['scale'] - 0.9) < 1e-9 and abs(mid1['W'] / mid0['W'] - 0.9) < 1e-6 and abs(mid1['w'] / mid0['w'] - 0.9) < 1e-3 and abs(mid1['u'] - mid0['u']) < 0.05 and abs(mid1['v'] - mid0['v']) < 0.05 and mid1['wft'] == 4, {'before': mid0, 'after': mid1})
    page.screenshot(path=os.path.join(shots, 'garden-picked-%d.png' % width))
    wrap = js("T.fits('#layoutPanel .np-lay-row > span, #layoutPanel .np-key, #layoutPanel .np-seg button')")
    check(tag + 'with a garden picked, no label or figure in the panel is clipped or wrapped', wrap)

    # all of it is one step of the plan
    lines = js("LRFMapEdit.now().lines.length"); wait = js('T.key()'); steps = js('T.steps()'); same = js('LRFApp.contentKey()') == saved1
    page.click('#leSave'); page.wait_for_timeout(200)
    one = js("({ undo: LRFApp.state.undo.length, waits: LRFMapEdit.now().lines.length, left: T.steps() })")
    check(tag + 'the plan has nothing of it until Save, and then all of it as one step, as it stood on the ground', same and steps > 4 and lines >= 1 and one == {'undo': 2, 'waits': 0, 'left': 0} and js('T.key()') == wait, [same, steps, lines, one])

    # over ground that is taken it can't be kept
    js("LRFMapEdit.pick([]); LRFMap.fitSpaces(%s, false, 1.6)" % json.dumps(new_ids)); page.wait_for_timeout(200)
    page.click('#leNew'); page.wait_for_timeout(500)
    js("LRFMap.fit()"); page.wait_for_timeout(150)
    here = js("(() => { const { at } = LRFGardenMaker.now(); return T.client(at.x, at.y); })()"); drag(here, js("T.at('%s')" % new_ids[0]), keys=('Control',)); over = block()
    check(tag + 'laid over ground that is taken it is red, says whose ground it is, and can’t be kept', over['on'] == 'Test ground' and over['shut'] and over['red'] >= 1 and 'Test ground' in over['sum'], over)
    page.keyboard.press('Escape'); page.wait_for_timeout(80)
    check(tag + 'Escape leaves it without making it', js('LRFGardenMaker.now()') is None and js('LRFMapEdit.tool()') is None and js("!document.querySelector('#mapOver .le-new')"))

    # a whole garden taken out goes with its last bed
    js("LRFMapEdit.pick(%s)" % json.dumps(new_ids)); page.keyboard.press('Delete'); page.wait_for_timeout(150); there = js('LRFApp.state.plan.beds.length'); page.click('#leSave'); page.wait_for_timeout(200)
    check(tag + 'a garden with nothing planted in it is taken out whole, once it is saved', there == n_beds0 + fit5 and js('LRFApp.state.plan.beds.length') == n_beds0 and js('LRFApp.state.plan.gardens.length') == n_gardens0)
    check(tag + 'with it gone the plan reads to the engine exactly as at the start', js('T.digest()') == digest0)
    n_undo = js('LRFApp.state.undo.length')
    for _ in range(n_undo): page.keyboard.press('Control+z')
    page.wait_for_timeout(250)
    check(tag + 'every step taken back, the plan is the one it was at the start', js('T.key()') == key0 and js('LRFApp.contentKey()') == saved0 and n_undo == 3, [n_undo, js('LRFApp.state.undo.length')])

    # ───────────── pots and crates ─────────────
    if group:
        js("LRFMapEdit.pick(['%s']); LRFMap.fitSpaces(['%s'], false, 1.2)" % (group['id'], group['id'])); page.wait_for_timeout(200)
        g0 = js("(() => { const s = LRFMap.shapeOf('%s'), c = LRFMap.cellsOf('%s'); return { W: s.W, L: s.L, columns: c.columns, count: c.count, shown: +document.getElementById('leColumns').value, many: +document.getElementById('leCount').value }; })()" % (group['id'], group['id']))
        rows_now = math.ceil(g0['count'] / g0['columns'])
        page.fill('#leColumns', str(rows_now)); page.press('#leColumns', 'Tab'); page.wait_for_timeout(180)
        g1 = js("(() => { const s = LRFMap.shapeOf('%s'), c = LRFMap.cellsOf('%s'), b = T.eng().bedOf('%s'); return { W: s.W, L: s.L, columns: c.columns, layout: b.potLayout, toast: T.toast(), label: T.undoLabel() }; })()" % (group['id'], group['id'], group['id']))
        if g1['label'].startswith('Set out'):
            check(tag + 'a group of containers is set out with so many side by side: the block on the map takes the new shape and the number of containers is unchanged',
                  g0['shown'] == g0['columns'] and g0['many'] == g0['count'] and g1['columns'] == rows_now and g1['layout']['columns'] == rows_now and (g1['W'] != g0['W'] or rows_now == g0['columns']) and js('T.digest()') == digest0, {'before': g0, 'after': g1})
            page.keyboard.press('Control+z'); page.wait_for_timeout(120)
        else:
            check(tag + 'a group of containers set out another way (here it would lie on other ground, and it said so)', 'would lie on' in g1['toast'], g1)
        check(tag + 'Undo puts the containers back', js('T.key()') == key0)
        js("LRFMapEdit.pick([])")

    # ───────────── measure, and the photo's scale ─────────────
    js('LRFMap.fit()'); page.wait_for_timeout(150)
    page.click('#leTape'); page.wait_for_timeout(60)
    box = page.locator('#map').bounding_box(); z = js('LRFMap.zoom()'); fpp = js('LRFMap.feetPerPx()')
    p1 = {'x': box['x'] + 120, 'y': box['y'] + 160}; p2 = {'x': p1['x'] + 300, 'y': p1['y'] + 125}
    seen = drag(p1, p2, hold=lambda: js("document.querySelector('.le-read').textContent"))
    true_ft = math.hypot(300, 125) / z * fpp
    tape = js("({ shown: document.getElementById('leMeasured').textContent, lines: document.querySelectorAll('#mapEdit .le-tape').length, focus: document.activeElement.id })")
    check(tag + 'a line dragged with the measure reads its length in feet from the photo’s scale, on the map and in the panel', abs(float(tape['shown'].replace(',', '').replace(' ft', '')) - true_ft) < 0.11 and tape['lines'] >= 2 and tape['focus'] == 'leReal' and 'ft' in seen, {'tape': tape, 'true': true_ft})
    page.fill('#leReal', str(round(true_ft * 1.1, 2))); page.click('#leSetScale'); page.wait_for_timeout(200)
    scaled = js("({ fpp: T.plan().map.ftPerPx, drawn: LRFMap.feetPerPx(), label: T.undoLabel(), toast: T.toast(), W: LRFMap.shapeOf('%s').W, px: T.px('%s') })" % (last, last))
    check(tag + 'typing what the line really measures sets the photo’s scale: every space is drawn to it, about its own middle, and the message says by how much',
          abs(scaled['fpp'] / fpp - 1.1) < 0.002 and abs(scaled['drawn'] - scaled['fpp']) < 1e-12 and scaled['px'] == was and 'scale' in scaled['label'] and 'smaller' in scaled['toast'], scaled)
    check(tag + 'a new scale changes no planting’s dates or yield', js('T.digest()') == digest0)
    page.keyboard.press('Control+z'); page.wait_for_timeout(150)
    check(tag + 'one Undo puts the scale back', js('T.key()') == key0 and abs(js('LRFMap.feetPerPx()') - fpp) < 1e-12)

    # ───────────── leaving ─────────────
    page.keyboard.press('Escape'); page.wait_for_timeout(60); page.keyboard.press('Escape'); page.wait_for_timeout(120)
    if js('LRFMapEdit.on()'):
        page.keyboard.press('Escape'); page.wait_for_timeout(120)
    left = js("""({ on: LRFMapEdit.on(), body: document.body.dataset.layout || '', map: !!document.getElementById('mapPage').offsetParent, ground: !!document.getElementById('map').getClientRects().length, overlay: document.getElementById('mapEdit').childElementCount, panel: !!document.getElementById('layoutPanel').getClientRects().length,
      space: [document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true, cancelable: true })), document.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', key: ' ', bubbles: true }))][0] })""")
    check(tag + 'Escape, with nothing picked, leaves the mode: the Map is back, nothing of the editor is left, and the space bar no longer takes hold of the ground',
          left['space'] and not left['on'] and left['body'] == '' and left['map'] and not left['ground'] and left['overlay'] == 0 and not left['panel'], left)
    check(tag + 'after all of it, the plan is exactly the one that was opened', js('T.key()') == key0 and js('LRFApp.contentKey()') == saved0 and js('T.digest()') == digest0)
    # the bed's panel, beside the Timeline, leads into the mode
    js("LRFApp.setView('timeline')"); page.wait_for_timeout(300)
    js("LRFApp.select({ type: 'bed', id: '%s' })" % ids[1]); page.wait_for_timeout(100)
    links = js("""(() => {
      const host = document.getElementById('inspectorBody'), b = document.getElementById('bedLayoutEdit');
      const fields = host.querySelectorAll('input:not([type=checkbox]), select:not([data-hook=bed-planting-variety]), textarea').length;
      return { figures: ['bedWidth', 'bedLength', 'bedArea'].filter(id => document.getElementById(id)).length, fields,
        size: !!document.getElementById('bedSizeEdit') || !!document.getElementById('bedSizeForm'), layout: !!b,
        oneLine: !!b && b.getClientRects().length === 1 && b.scrollWidth <= b.clientWidth + 1 };
    })()""")
    check(tag + 'the bed’s panel shows the size and holds nothing that changes it: three figures, no size field, no size form', links['figures'] == 3 and links['fields'] == 0 and not links['size'], links)
    if links['layout']:
        page.click('#bedLayoutEdit'); page.wait_for_timeout(500)
    via = js("({ on: LRFMapEdit.on(), picked: LRFMapEdit.picked(), sel: LRFApp.state.sel, w: (document.getElementById('fLayW') || {}).value, l: (document.getElementById('fLayL') || {}).value })")
    check(tag + 'its Edit layout action, on one line, opens the mode with that bed picked and its width and length there to type', links['layout'] and links['oneLine'] and via['on'] and via['picked'] == [ids[1]] and via['sel'] is None and via['w'] not in (None, '') and via['l'] not in (None, ''), {'links': links, 'via': via})
    js("LRFApp.setView('timeline')"); page.wait_for_timeout(120)
    check(tag + 'going to another view ends the editing', not js('LRFMapEdit.on()') and js("!document.body.dataset.layout"))
    js("LRFApp.setView('map')"); page.wait_for_timeout(120)
    # Loose ends in the header opens two lists in a side panel, and in the mode those panels are the layout's own. A press on either leaves the
    # layout first, so the list is there to see. Pressed from the page's own script, so it is tried whether or not this plan has anything to count.
    js("(() => { const p = T.plan().plantings.find(x => x.bedId); if (p) LRFApp.sendToWait(p.id); })()"); page.wait_for_timeout(400)   # one planting waits for a bed, put back below; where its row's key plants it, the row's words open the place
    for row, what in (('ground', 'to settle'), ('wait', 'to place')):
        js("LRFMapEdit.open({})"); page.wait_for_timeout(150)
        during = js("LRFMapEdit.on()")
        js("(() => { const e = document.getElementById('settleBadge'); if (e) e.click(); })()"); page.wait_for_timeout(250); gone = js("!LRFMapEdit.on()")
        js("(() => { const r = document.querySelector('#looseList [data-show=\"%s\"]') || document.querySelector('#looseList [data-loose=\"%s\"]'); if (r) r.click(); })()" % (row, row)); page.wait_for_timeout(900)
        after = js("({ on: LRFMapEdit.on(), layout: !!document.body.dataset.layout, view: LRFApp.state.view, waits: document.querySelectorAll('.np-map-list [data-waiting]').length, walk: LRFCard.walking(), n: LRFPanels.settleCount() })")
        ok = during and gone and not after['on'] and not after['layout'] and after['view'] == 'map' and (after['waits'] == 1 if row == 'wait' else after['walk'] or not after['n'])
        check(tag + 'while the layout is edited, a press on Loose ends leaves the layout, and what its row %s opens is there to see' % what, ok, {'during': during, 'gone': gone, 'after': after})
    js("LRFApp.undo(); LRFApp.select(null)"); page.wait_for_timeout(100)
    check(tag + 'no error on the page', not errors, errors[:3])
    return errors


def run_no_photo(browser, width):
    """A farm with no photo: the first view of Edit layout shows every garden (the page is served the plan with no photo shipped)."""
    tag = '%d wide, no photo: ' % width
    ctx = browser.new_context(viewport={'width': width, 'height': 900}, service_workers='block')
    ctx.add_init_script(SIDE_PANEL)
    # the offline file carries the plan's info inside the page (window.LRF_BUNDLED), with nothing fetched for the route below to strip: drop the photo there too
    ctx.add_init_script("(() => { let b; Object.defineProperty(window, 'LRF_BUNDLED', { configurable: true, get: () => b, set: v => { if (v && v.info) { v = { ...v, info: { ...v.info } }; delete v.info.mapImage; } b = v; } }); })()")
    page = ctx.new_page()

    def no_image(route):
        r = route.fetch(); body = json.loads(r.text()); body.pop('mapImage', None)
        route.fulfill(status=200, content_type='application/json', body=json.dumps(body))
    page.route('**/data/plan-info.json', no_image)
    try:
        page.goto(url); page.wait_for_function('window.LRFApp && LRFApp.state.ready', timeout=90000)
        page.evaluate("LRFApp.setView('map'); LRFMapEdit.open({})"); page.wait_for_timeout(900)
        seen = page.evaluate("""(() => { const m = document.getElementById('map').getBoundingClientRect(); let out = 0, n = 0;
          for (const id of LRFMap.spaces()) { const r = LRFMap.element(id).getBoundingClientRect(); n++; if (r.left < m.left - 1 || r.right > m.right + 1 || r.top < m.top - 1 || r.bottom > m.bottom + 1) out++; }
          return { photo: !!LRFApp.state.mapImageUrl, spaces: n, outside: out, gardens: document.querySelectorAll('#mapGardens .garden-label').length }; })()""")
        check(tag + 'the first view of Edit layout shows every garden and bed, with nothing outside the window', not seen['photo'] and seen['spaces'] > 0 and seen['outside'] == 0, seen)
    except Exception as e:
        check(tag + 'the check ran to its end', False, repr(e)[:600])
    ctx.close()


def run_refusal(browser, width):
    """What a drag comes to is said beside the pointer, on the ground: at its right edge too it stays inside, clear of the panel, whole."""
    tag = '%d wide, at the edge: ' % width
    ctx = browser.new_context(viewport={'width': width, 'height': 900}, service_workers='block')
    page = ctx.new_page()
    try:
        page.goto(url); page.wait_for_function('window.LRFApp && LRFApp.state.ready', timeout=90000)
        own_farm(page)
        page.evaluate("LRFApp.setView('map')"); page.wait_for_timeout(400); page.evaluate("LRFMapEdit.open({})"); page.evaluate(HELPERS)
        pair = page.evaluate("T.row(2).ids.slice(0, 2)")
        page.evaluate("pair => { LRFMapEdit.pick([pair[1]]); LRFMap.fitSpaces(pair, false, 0.5); }", pair); page.wait_for_timeout(300)
        # the ground is slid with Space held until the second bed is at its right edge
        pos = page.evaluate("pair => { const m = document.getElementById('map').getBoundingClientRect(), b = T.at(pair[1]); return { x: m.left + 40, y: m.top + 90, by: m.right - 40 - b.x }; }", pair)
        page.keyboard.down('Space'); page.mouse.move(pos['x'], pos['y']); page.mouse.down(); page.mouse.move(pos['x'] + pos['by'], pos['y'], steps=6); page.wait_for_timeout(160); page.mouse.up(); page.keyboard.up('Space'); page.wait_for_timeout(500)
        a, b = page.evaluate("pair => pair.map(id => T.at(id))", pair)
        page.keyboard.down('Control'); page.mouse.move(a['x'], a['y']); page.mouse.down(); page.mouse.move(b['x'], b['y'], steps=6); page.wait_for_timeout(100)
        ref = page.evaluate("""() => { const r = document.querySelector('.le-read'), m = document.getElementById('map').getBoundingClientRect(), q = r.getBoundingClientRect(); return { shown: !r.hidden, text: r.textContent, inside: q.left >= m.left && q.right <= m.right && q.top >= m.top && q.bottom <= m.bottom, whole: r.scrollWidth <= r.clientWidth + 1, tight: %f + 16 + q.width > m.right }; }""" % b['x'])
        page.mouse.up(); page.keyboard.up('Control')
        check(tag + 'a refusal beside the pointer stays on the ground, clear of the panel, and is whole', ref['shown'] and 'would lie on' in ref['text'] and ref['tight'] and ref['inside'] and ref['whole'], ref)
    except Exception as e:
        check(tag + 'the check ran to its end', False, repr(e)[:600])
    ctx.close()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for width in [int(w) for w in (os.environ.get('WIDTHS') or '1480').split(',')]:
        ctx = browser.new_context(viewport={'width': width, 'height': 900}, service_workers='block')
        ctx.add_init_script(SIDE_PANEL)
        page = ctx.new_page()
        if BACKUP:
            page.route('**/*', lambda r: r.continue_() if r.request.url.startswith('http://127.0.0.1') else r.abort())
        try:
            run(page, width)
        except Exception as e:   # a check that cannot go on fails by name, with where it stopped
            check('%d wide: the check ran to its end' % width, False, repr(e)[:600])
        ctx.close()
        run_no_photo(browser, width)
        run_refusal(browser, width)
    browser.close()

print('\n'.join(results))
print(json.dumps({'passed': len(results) - len(failed), 'of': len(results), 'failed': failed}))
sys.stdout.flush()
os._exit(0)

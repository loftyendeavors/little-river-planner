"""A garden's own ground (#180, stage 1) in a real browser: the eight grips on a whole garden picked in Edit layout, its size typed
and dragged in real feet, the guard rails, the plate drawn to it, the pots it holds, and that it moves, turns and copies with its garden.

usage: python3 -I ground_check.py <app-dir-or-built-site-dir> <shots-dir> [backup.zip]
The subjects are made by the check on open ground east of the farm, as one step each that Undo takes back: a garden of one group of
containers, and a neighbour of one bed a little way past it. No name from any plan is in here.
The rules under test:
  - a whole garden picked shows eight grips on its box (its ground, or the box round its spaces) and the turn handle;
  - a side dragged sets the ground's real size in half feet, the far side kept; the card by the pointer says W × L ft and the area;
  - the plate is drawn to the ground; beds, paths and plant counts never change with it; one change is one Undo;
  - the ground may not be smaller than its spaces, nor cover another garden's space: refused, and nothing changed;
  - the pots the ground holds are offered, set only when asked, centred in the ground;
  - Shift on a corner fits the drawing to the photo and keeps the real size; moving and copying a garden carry its ground.
"""
import functools, http.server, json, math, os, socketserver, sys, threading
from playwright.sync_api import sync_playwright
SIDE_PANEL = "try { if (localStorage.getItem('lrf.tryCard') === null) localStorage.setItem('lrf.tryCard', '0'); } catch (_) {}"   # the side panel, as map_check.py has it

target, shots = sys.argv[1], sys.argv[2]
BACKUP = sys.argv[3] if len(sys.argv) > 3 else None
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

# the two made-up gardens, set down on open ground east of everything on the map, as two steps of the plan
MAKE = """(() => {
  const A = LRFApp, M = LRFMap, G = LRFMapGeo, plan = A.state.plan, fpp = M.feetPerPx();
  const ct = (plan.containers || []).find(c => c.shape !== 'round') || (plan.containers || [])[0];
  if (!ct) return null;
  let east = -Infinity, mid = 0, n = 0;
  for (const id of M.spaces()) { const s = M.shapeOf(id); for (const [x, y] of G.corners(s)) { east = Math.max(east, x); mid += y; n++; } }
  const x0 = east + 80 / fpp, y0 = mid / n, kind = LRFLibrary.gardenTypes.field;
  const pots = { id: 'chk-ground-pots', name: 'Check pots', type: 'field', active: true, order: 900, ...kind, notes: '' };
  const near = { id: 'chk-ground-near', name: 'Check neighbour', type: 'field', active: true, order: 901, ...kind, notes: '' };
  const group = { id: 'chk-ground-group', bed: '1', gardenId: pots.id, type: 'CT', orient: 'NS', note: '', active: true, ct: ct.id, count: 6, w: 0, l: 0, potLayout: { columns: 3, gapFt: 0.5 }, px: { x: x0, y: y0, rot: 0 } };
  const bed = { id: 'chk-ground-bed', bed: '1', gardenId: near.id, type: 'IG', orient: 'NS', w: 4, l: 10, note: '', active: true, px: { x: x0 + 25 / fpp, y: y0, rot: 0 } };
  const bed2 = { ...bed, id: 'chk-ground-bed2', bed: '2', px: { x: x0 + 31 / fpp, y: y0, rot: 0 } };
  A.commit('Check: a garden of pots', [{ kind: 'garden', before: null, after: pots }, { kind: 'bed', before: null, after: group }]);
  A.commit('Check: a neighbour of two beds', [{ kind: 'garden', before: null, after: near }, { kind: 'bed', before: null, after: bed }, { kind: 'bed', before: null, after: bed2 }]);
  return { pots: pots.id, near: near.id, group: group.id, bed: bed.id, dims: A.state.engine.ctDims(ct) };
})()"""

HELPERS = """(() => {
  const G = LRFMapGeo, M = LRFMap, A = LRFApp;
  const eng = () => A.state.engine, plan = () => A.state.plan;
  window.T = {
    garden(id) { return plan().gardens.find(g => g.id === id) || null; },
    ground(id) { const g = T.garden(id); return g && g.ground ? { ...g.ground } : null; },
    bed(id) { const b = eng().bedOf(id); return b ? { count: b.count, columns: (b.potLayout || {}).columns, gap: (b.potLayout || {}).gapFt, px: b.px ? { ...b.px } : null, w: b.w, l: b.l } : null; },
    /** a point on the screen: lu, lv from -1 to 1 across and along a shape in map pixels, pushed out by du, dv feet at k map pixels a foot */
    on(s, lu, lv, du = 0, dv = 0, k = 1) { const r = document.getElementById('map').getBoundingClientRect(), [x, y] = G.outOf(s.rot, lu * s.W / 2 + du * k, lv * s.L / 2 + dv * k), p = M.toScreen(s.x + x, s.y + y); return { x: Math.round(r.left + p[0]), y: Math.round(r.top + p[1]) }; },
    grip(side) { const e = document.querySelector('[data-hook="ground-grip"][data-le="g-' + side + '"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; },
    plate(id) { const e = document.querySelector('#mapPlates [data-garden="' + id + '"]'); return e ? { w: +e.getAttribute('width'), h: +e.getAttribute('height'), t: e.getAttribute('transform') } : null; },
    digest() { const e = eng(); return plan().plantings.map(p => { const r = e.calc(p); return r ? [p.id, p.bedId, +r.field, +r.last, Math.round(e.yieldOf(p, r) * 1000)].join(':') : p.id; }).join('|'); },
    beds() { return JSON.stringify(plan().beds.filter(b => !String(b.id).startsWith('chk-')).map(b => [b.id, b.px, b.w, b.l, b.count, b.potLayout])); },
    undoLabel() { const u = A.state.undo; return u.length ? u[u.length - 1].label : ''; },
    toast() { const t = document.getElementById('toast'); return t.classList.contains('show') ? t.textContent : ''; },
    text(hook) { const e = document.querySelector('[data-hook="' + hook + '"]'); return e ? e.textContent : null; },
    k(id) { const g = T.garden(id), s = typeof g.mapScale === 'number' ? g.mapScale : 1; return s / M.feetPerPx(); }
  };
  return true;
})()"""


def run(page, width):
    js = page.evaluate
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(url); page.wait_for_function('window.LRFApp && LRFApp.state.ready', timeout=90000)
    if BACKUP and js('LRFApp.isSample()'):
        page.set_input_files('#importFile', BACKUP)
        page.wait_for_function("!LRFApp.isSample() && LRFThumbs.count() > 100", timeout=240000)
    js("LRFApp.setView('map'); LRFApp.setDate(new Date(LRFApp.planYear(), 5, 15)); LRFMap.fit()"); page.wait_for_timeout(400)
    js(HELPERS)
    tag = '%d wide: ' % width
    key0, digest0, beds0 = js('LRFApp.contentKey()'), js('T.digest()'), js('T.beds()')

    def drag(a, b, steps=8, keys=(), hold=None, settle=150):
        for k in keys: page.keyboard.down(k)
        page.mouse.move(a['x'], a['y']); page.mouse.down()
        for i in range(1, steps + 1):
            page.mouse.move(round(a['x'] + (b['x'] - a['x']) * i / steps), round(a['y'] + (b['y'] - a['y']) * i / steps))
        page.wait_for_timeout(60)
        seen = hold() if hold else None
        page.mouse.up()
        for k in keys: page.keyboard.up(k)
        page.wait_for_timeout(settle)
        return seen

    made = js(MAKE)
    check(tag + 'the two made-up gardens were set down on open ground to test', bool(made) and js("!!LRFApp.state.engine.bedOf('chk-ground-group') && !!LRFApp.state.engine.bedOf('chk-ground-bed')"), made)
    if not made:
        return errors
    P, NEAR, GROUP = made['pots'], made['near'], made['group']
    cw, cl = made['dims']
    js("LRFMapEdit.open({}); LRFMapEdit.pickGarden('%s'); LRFMap.fitSpaces(['%s'], false, 1.2)" % (P, GROUP)); page.wait_for_timeout(350)
    js("LRFMapEdit.pickGarden('%s')" % P); page.wait_for_timeout(150)
    key1 = js('LRFApp.contentKey()')

    # ── the grips, and the size read round its spaces ──
    grips = js("[...document.querySelectorAll('[data-hook=\"ground-grip\"]')].map(e => e.dataset.le).sort()")
    turn = js("!!document.querySelector('#mapEdit [data-le=\"turn\"]')")
    check(tag + 'a whole garden picked shows eight grips on its box, four sides and four corners, and the turn handle',
          grips == sorted(['g-u0', 'g-u1', 'g-v0', 'g-v1', 'g-u0v0', 'g-u1v0', 'g-u1v1', 'g-u0v1']) and turn, {'grips': grips, 'turn': turn})
    w0 = 3 * cw + 2 * 0.5; l0 = 2 * cl + 0.5   # three across and two down, half a foot apart
    read0 = js("({ w: +document.getElementById('leGroundW').querySelector('b').textContent, l: +document.getElementById('leGroundL').querySelector('b').textContent, said: T.text('ground-said'), field: +document.querySelector('[data-hook=\"ground-width\"]').value })")
    check(tag + 'with no ground of its own the panel reads the garden’s size round its spaces, and says so',
          abs(read0['w'] - w0) < 0.01 and abs(read0['l'] - l0) < 0.01 and 'no ground' in (read0['said'] or '') and abs(read0['field'] - w0) < 0.01 and js("T.ground('%s')" % P) is None, read0)
    check(tag + 'no count of pots is offered before the garden has a ground', js("T.text('ground-pots')") is None and js("T.text('ground-fill')") is None)
    page.screenshot(path=os.path.join(shots, 'ground-picked-%d.png' % width))

    # ── a side dragged ──
    k = js("T.k('%s')" % P)
    group0 = js("JSON.stringify(LRFApp.state.engine.bedOf('%s'))" % GROUP)
    box = js("(() => { const s = LRFMap.shapeOf('%s'); return { x: s.x, y: s.y, rot: s.rot, W: s.W, L: s.L }; })()" % GROUP)
    a = js("T.grip('u1')"); b = js("T.on(%s, 1, 0, 4.2, 0, %r)" % (json.dumps(box), k))
    seen = drag(a, b, hold=lambda: js("document.querySelector('.le-read').textContent")) if a else None
    g1 = js("T.ground('%s')" % P)
    want_w = round((w0 + 4.2) * 2) / 2
    left0 = js("T.on(%s, -1, 0)" % json.dumps(box))
    left1 = js("(() => { const g = LRFMap.groundOf(T.garden('%s')); return T.on(g, -1, 0); })()" % P) if g1 else None
    check(tag + 'a side dragged out sets the garden’s ground in real feet, in half feet, its far side and its length kept',
          bool(g1) and abs(g1['w'] - want_w) < 1e-9 and abs(g1['l'] - l0) < 0.011 and left1 is not None and abs(left1['x'] - left0['x']) <= 1 and abs(left1['y'] - left0['y']) <= 1 and js('T.undoLabel()').startswith('Set '),
          {'ground': g1, 'want': want_w, 'left': [left0, left1], 'label': js('T.undoLabel()')})
    check(tag + 'while it is dragged the card by the pointer says W × L ft and the area', bool(seen) and ('%s × ' % ('%g' % want_w)) in seen and 'sq ft' in seen, seen)
    plate = js("T.plate('%s')" % P)
    check(tag + 'the garden’s plate is drawn to its ground', bool(g1) and bool(plate) and abs(plate['w'] - g1['w'] * k) < 0.05 and abs(plate['h'] - g1['l'] * k) < 0.05 and 'translate(' in plate['t'], {'plate': plate, 'ground': g1, 'k': k})
    check(tag + 'setting the ground changes no bed, no path and no plant count: not its own group of containers, nor any other space',
          js("JSON.stringify(LRFApp.state.engine.bedOf('%s'))" % GROUP) == group0 and js('T.beds()') == beds0 and js('T.digest()') == digest0)
    js('LRFApp.undo()'); page.wait_for_timeout(200)
    check(tag + 'one Undo takes the ground back off: the garden is as it was', js("T.ground('%s')" % P) is None and js('LRFApp.contentKey()') == key1)

    # ── sizes typed, and the guard rails ──
    js("LRFMapEdit.pickGarden('%s')" % P); page.wait_for_timeout(120)
    page.fill('[data-hook="ground-width"]', '12'); page.press('[data-hook="ground-width"]', 'Tab'); page.wait_for_timeout(150)
    page.fill('[data-hook="ground-length"]', '30'); page.press('[data-hook="ground-length"]', 'Tab'); page.wait_for_timeout(150)
    g2 = js("T.ground('%s')" % P)
    check(tag + 'a width and a length typed set the ground about its middle, one step each',
          bool(g2) and g2['w'] == 12 and g2['l'] == 30 and abs(g2['x'] - box['x']) < 0.02 and abs(g2['y'] - box['y']) < 0.02 and 'length' in js('T.undoLabel()'), g2)
    said = js("T.text('ground-said')") or ''
    check(tag + 'the panel then reads its own ground: 12 × 30 ft, 360 sq ft', 'own ground' in said and js("document.getElementById('leGroundA').querySelector('b').textContent") == '360', said)
    page.fill('[data-hook="ground-width"]', '2'); page.press('[data-hook="ground-width"]', 'Tab'); page.wait_for_timeout(150)
    small = js('T.toast()')
    check(tag + 'a ground too small to hold the garden’s own spaces is refused, and nothing is changed', js("T.ground('%s')" % P) == g2 and 'has to hold' in small, small)
    page.fill('[data-hook="ground-width"]', '80'); page.press('[data-hook="ground-width"]', 'Tab'); page.wait_for_timeout(150)
    cover = js('T.toast()')
    check(tag + 'a ground that would cover another garden’s space is refused, and nothing is changed', js("T.ground('%s')" % P) == g2 and 'would cover' in cover and 'Check neighbour' in cover, cover)

    # ── the pots the ground holds: the ground first stretched 2 ft to one side, so that it is not centred on the group ──
    a = js("T.grip('u1')"); gnow = js("LRFMap.groundOf(T.garden('%s'))" % P)
    if a and gnow: drag(a, js("T.on(%s, 1, 0, 2.2, 0, %r)" % (json.dumps(gnow), k)))
    g2 = js("T.ground('%s')" % P)
    check(tag + 'a side of a ground already set is dragged from where it stands: 12 ft becomes 14, and its middle moves a foot', bool(a) and g2['w'] == 14 and g2['l'] == 30 and abs(g2['x'] - box['x'] - 1 * k) < 0.03, g2)
    cols = math.floor((14 + 0.5) / (cw + 0.5) + 1e-9); rows = math.floor((30 + 0.5) / (cl + 0.5) + 1e-9); n = cols * rows
    line = js("T.text('ground-pots')") or ''
    check(tag + 'the panel says how many pots the ground holds, across and down, and offers to set the group to it, without setting it',
          ('holds %d pots (%d across × %d down)' % (n, cols, rows)) in line and ('Set the group to %d' % n) in (js("T.text('ground-fill')") or '') and js("T.bed('%s')" % GROUP)['count'] == 6, {'line': line, 'want': [n, cols, rows]})
    line2 = js("T.text('ground-fill')")
    page.click('[data-hook="ground-fill"]'); page.wait_for_timeout(200)
    grp = js("T.bed('%s')" % GROUP)
    check(tag + 'pressed, it sets the count and the containers side by side, and centres the group in the ground at its turn, as one step',
          grp['count'] == n and grp['columns'] == cols and abs(grp['px']['x'] - box['x']) > 0.5 * k and abs(grp['px']['x'] - g2['x']) < 0.02 and abs(grp['px']['y'] - g2['y']) < 0.02 and abs(grp['px']['rot'] - g2['rot']) < 0.02 and 'fill' in js('T.undoLabel()'), {'group': grp, 'ground': g2})
    inside = js("(() => { const g = LRFMap.groundOf(T.garden('%s')); return LRFMapGeo.holds(g, [LRFMap.shapeOf('%s')], 0.01); })()" % (P, GROUP))
    check(tag + 'the group so set stands inside its ground', inside)
    js('LRFApp.undo()'); page.wait_for_timeout(200)
    check(tag + 'one Undo puts the group back as it was', js("T.bed('%s')" % GROUP)['count'] == 6 and js("T.bed('%s')" % GROUP)['columns'] == 3)
    check(tag + 'before it is pressed, the offer says the count now and the count after', ('6 now, %d after' % n) in (line2 or ''), line2)
    # ── the ground holds its spaces: what would put one outside it, or another garden's on it, is refused (review of #186) ──
    js("LRFMapEdit.pick(['%s'])" % GROUP); page.wait_for_timeout(150)
    page.fill('[data-hook="group-count"]', '400'); page.press('[data-hook="group-count"]', 'Tab'); page.wait_for_timeout(200)
    out = js('T.toast()') or ''
    check(tag + 'a group set out past its garden’s ground is refused, and nothing is changed', js("T.bed('%s')" % GROUP)['count'] == 6 and 'outside' in out and js("T.ground('%s')" % P) == g2, out)
    onto = js("(() => { const g = LRFMap.groundOf(T.garden('%s')), b = LRFMap.shapeOf('chk-ground-bed'); const [x, y] = LRFMapGeo.outOf(g.rot, 0, g.L / 2 - b.L / 2 - 0.5 * %r); const c = LRFMapEdit.clash(new Map([['chk-ground-bed', { ...b, x: g.x + x, y: g.y + y, rot: g.rot }]])); return c && c.ground; })()" % (P, k))
    check(tag + 'another garden’s space moved onto a ground is refused', onto == P, onto)

    # ── Shift on a corner: the drawing fitted to the photo, the real size kept ──
    js("LRFMapEdit.pickGarden('%s'); LRFMap.fitSpaces(['%s', 'chk-ground-bed', 'chk-ground-bed2'], false, 0.6)" % (P, GROUP)); page.wait_for_timeout(300)
    js("LRFMapEdit.pickGarden('%s')" % P); page.wait_for_timeout(120)
    c0 = js("T.grip('u1v1')")
    gnow = js("LRFMap.groundOf(T.garden('%s'))" % P)
    c1 = js("T.on(%s, 1, 1, -1.2, -3, %r)" % (json.dumps(gnow), k)) if gnow else None
    if c0 and c1:
        drag(c0, c1, keys=('Shift',))
    g3, scale = js("T.ground('%s')" % P), js("T.garden('%s').mapScale" % P)
    check(tag + 'Shift on a corner fits the drawing to the photo instead: the garden is drawn smaller, its ground keeps its real size',
          bool(c0) and isinstance(scale, (int, float)) and 0.5 <= scale < 1 and g3 and g3['w'] == 14 and g3['l'] == 30 and js("T.bed('%s')" % GROUP)['count'] == 6, {'scale': scale, 'ground': g3})
    js('LRFApp.undo()'); page.wait_for_timeout(200)

    # ── moving and copying the garden carry its ground ──
    js("LRFMapEdit.pickGarden('%s')" % P); page.wait_for_timeout(100)
    px0, gr0 = js("T.bed('%s')['px']" % GROUP), js("T.ground('%s')" % P)
    js('document.activeElement && document.activeElement.blur()'); page.keyboard.press('ArrowUp'); page.wait_for_timeout(900)
    px1, gr1 = js("T.bed('%s')['px']" % GROUP), js("T.ground('%s')" % P)
    check(tag + 'a whole garden nudged carries its ground the same way, in the same step',
          abs((px1['y'] - px0['y']) - (gr1['y'] - gr0['y'])) < 0.02 and px1['y'] < px0['y'] and gr1['w'] == 14 and js('T.undoLabel()').startswith('Nudge'), {'bed': [px0, px1], 'ground': [gr0, gr1]})
    js('LRFApp.undo()'); page.wait_for_timeout(200)
    gardens0 = js("LRFApp.state.plan.gardens.length")
    # a garden of several spaces is copied as a garden (one space alone is copied as a space): the neighbour, given a ground first
    js("LRFMapEdit.pickGarden('%s')" % NEAR); page.wait_for_timeout(120)
    page.fill('[data-hook="ground-width"]', '14'); page.press('[data-hook="ground-width"]', 'Tab'); page.wait_for_timeout(150)
    gn, pn = js("T.ground('%s')" % NEAR), js("T.bed('chk-ground-bed')['px']")
    js("LRFMapEdit.pickGarden('%s')" % NEAR); page.wait_for_timeout(100)
    js('document.activeElement && document.activeElement.blur()'); page.keyboard.press('Control+d'); page.wait_for_timeout(250)
    copy = js("""(() => { const p = LRFApp.state.plan, g = p.gardens[p.gardens.length - 1], b = p.beds.find(x => x.gardenId === g.id && x.bed === '1'); return g && b ? { name: g.name, ground: g.ground || null, px: b.px } : null; })()""")
    ok = bool(gn) and bool(copy) and js("LRFApp.state.plan.gardens.length") == gardens0 + 1 and copy['name'] != 'Check neighbour' and copy['ground'] and copy['ground']['w'] == 14 and copy['ground']['l'] == gn['l'] \
        and abs((copy['px']['x'] - pn['x']) - (copy['ground']['x'] - gn['x'])) < 0.02 and abs((copy['px']['y'] - pn['y']) - (copy['ground']['y'] - gn['y'])) < 0.02 and abs(copy['px']['x'] - pn['x']) + abs(copy['px']['y'] - pn['y']) > 1
    check(tag + 'a copy of a whole garden has its ground, set down with the copy', ok, {'copy': copy, 'ground': gn, 'bed': pn})
    js('LRFApp.undo()'); js('LRFApp.undo()'); page.wait_for_timeout(200)

    # ── turning and removing the garden carry its ground ──
    js("LRFMapEdit.pickGarden('%s')" % P); page.wait_for_timeout(100)
    gr0, sh0 = js("T.ground('%s')" % P), js("LRFMap.shapeOf('%s')" % GROUP)
    js("LRFMapEdit.turnTo(%r)" % ((sh0['rot'] + 10) % 360)); page.wait_for_timeout(200)
    gr1 = js("T.ground('%s')" % P)
    check(tag + 'a whole garden turned carries its ground, turned the same, in the same step',
          bool(gr1) and abs(((gr1['rot'] - gr0['rot']) % 360) - 10) < 0.05 and gr1['w'] == gr0['w'] and js('T.undoLabel()').startswith('Turn'), [gr0, gr1])
    js('LRFApp.undo()'); page.wait_for_timeout(200)
    js("LRFMapEdit.pickGarden('%s')" % P); page.wait_for_timeout(100); js('LRFMapEdit.remove()'); page.wait_for_timeout(200)
    gone = js("T.garden('%s')" % P) is None
    js('LRFApp.undo()'); page.wait_for_timeout(200)
    check(tag + 'a garden removed takes its ground with it, and Undo brings both back', gone and js("T.ground('%s')" % P) == gr0, js("T.ground('%s')" % P))

    # ── back round its spaces ──
    js("LRFMapEdit.pickGarden('%s')" % P); page.wait_for_timeout(120)
    page.click('[data-hook="ground-clear"]'); page.wait_for_timeout(200)
    plate = js("T.plate('%s')" % P)
    check(tag + '“Draw round its spaces” clears the ground: the plate is drawn round its spaces again', js("T.ground('%s')" % P) is None and plate is not None and js("([w, id]) => Math.abs(w - LRFMap.shapeOf(id).W - 3.2 / LRFMap.feetPerPx()) < .05", [plate['w'], GROUP]), plate)

    # ── all of it taken back ──
    js("LRFMapEdit.close()"); page.wait_for_timeout(100)
    for _ in range(js('LRFApp.state.undo.length')): js('LRFApp.undo()')
    page.wait_for_timeout(250)
    check(tag + 'every step taken back, the plan is the one it was at the start', js('LRFApp.contentKey()') == key0 and js('T.digest()') == digest0)
    layout_edits_part(page, js, tag, drag, key0)
    outline_part(page, js, tag, drag)
    check(tag + 'no error on the page', not errors, errors[:3])
    return errors


def layout_edits_part(page, js, tag, drag, key0):
    """#641: blank Crates across clears to a plain grid, partial Number in order continues after unpicked beds,
    add/copy/Alt-drag stay inside a garden's ground, and netFit agrees with Lay out under nets on turned gardens."""
    def clear_undos():
        js("LRFMapEdit.close()"); page.wait_for_timeout(80)
        for _ in range(js('LRFApp.state.undo.length')):
            js('LRFApp.undo()')
        page.wait_for_timeout(150)

    # ── 1. blank Crates across: stays blank while typing, clears to one plain grid on leave, one Undo restores ──
    blank_ok, blank_info = True, {}
    for rot in (0, 30):
        gid = js("""(rot => {
          const A = LRFApp, M = LRFMap, G = LRFMapGeo, fpp = M.feetPerPx(), plan = A.state.plan;
          const ct = (plan.containers || []).find(c => c.shape !== 'round') || (plan.containers || [])[0];
          if (!ct) return null;
          let east = -Infinity, mid = 0, n = 0;
          for (const id of M.spaces()) { const s = M.shapeOf(id); for (const [x, y] of G.corners(s)) { east = Math.max(east, x); mid += y; n++; } }
          const x0 = east + 140 / fpp, y0 = mid / n, kind = LRFLibrary.gardenTypes.field;
          const g = { id: 'chk-le-ct-' + rot, name: 'Check crates ' + rot, type: 'field', active: true, order: 910, ...kind, notes: '',
            ground: { x: x0, y: y0, rot, w: 24, l: 24 } };
          const b = { id: 'chk-le-g-' + rot, bed: '1', gardenId: g.id, type: 'CT', orient: 'NS', note: '', active: true, ct: ct.id, count: 6, w: 0, l: 0, potLayout: { columns: 3, gapFt: 0.5 }, px: { x: x0, y: y0, rot } };
          A.commit('Check: crates garden', [{ kind: 'garden', before: null, after: g }, { kind: 'bed', before: null, after: b }]);
          return b.id;
        })(%d)""" % rot)
        js("LRFMapEdit.open({}); LRFMapEdit.pick(['%s'])" % gid); page.wait_for_timeout(150)
        page.fill('#leAcross', '2'); page.press('#leAcross', 'Tab'); page.wait_for_timeout(150)
        page.click('#leAcross'); page.keyboard.press('Control+a'); page.keyboard.press('Backspace'); page.wait_for_timeout(120)
        typing = js("({ val: document.getElementById('leAcross')?.value, active: document.activeElement?.id })")
        page.press('#leAcross', 'Tab'); page.wait_for_timeout(150)
        cleared = js("({ across: (LRFApp.state.engine.bedOf('%s').potLayout || {}).across ?? null, val: document.getElementById('leAcross')?.value, cols: !!document.getElementById('leColumns') })" % gid)
        js('LRFApp.undo()'); page.wait_for_timeout(150)
        undone = js("(LRFApp.state.engine.bedOf('%s').potLayout || {}).across ?? null" % gid)
        blank_info[rot] = {'typing': typing, 'cleared': cleared, 'undone': undone}
        if not (typing['val'] == '' and typing['active'] == 'leAcross' and cleared['across'] is None and cleared['val'] == '' and cleared['cols'] and undone == 2):
            blank_ok = False
        clear_undos()
    check(tag + 'blank Crates across stays blank while typing, clears to one plain grid on leave, and one Undo puts it back (straight and 30° turned)', blank_ok, blank_info)

    # ── 2. Number in order on a subset of a garden's beds carries on after the highest unpicked number ──
    num_ok, num_info = True, {}
    for rot in (0, 30):
        ids = js("""(rot => {
          const A = LRFApp, M = LRFMap, G = LRFMapGeo, fpp = M.feetPerPx();
          let east = -Infinity, mid = 0, n = 0;
          for (const id of M.spaces()) { const s = M.shapeOf(id); for (const [x, y] of G.corners(s)) { east = Math.max(east, x); mid += y; n++; } }
          const x0 = east + 140 / fpp, y0 = mid / n, kind = LRFLibrary.gardenTypes.field;
          const g = { id: 'chk-le-num-' + rot, name: 'Check num ' + rot, type: 'field', active: true, order: 911, ...kind, notes: '' };
          const names = ['1', '2', '3', '4', '5', '12', '10', '11'];
          const beds = names.map((nm, i) => {
            const [dx, dy] = G.outOf(rot, i * 6 / fpp, 0);
            return { id: 'chk-le-nb-' + rot + '-' + i, bed: nm, gardenId: g.id, type: 'IG', orient: 'NS', w: 4, l: 10, note: '', active: true, px: { x: x0 + dx, y: y0 + dy, rot } };
          });
          A.commit('Check: number garden', [{ kind: 'garden', before: null, after: g }, ...beds.map(b => ({ kind: 'bed', before: null, after: b }))]);
          return beds.map(b => b.id);
        })(%d)""" % rot)
        js("LRFMapEdit.open({}); LRFMapEdit.pick(%s)" % json.dumps([ids[7], ids[5], ids[6]])); page.wait_for_timeout(120)
        page.click('#leNumber'); page.wait_for_timeout(150)
        after = js("({ names: %s.map(id => LRFApp.state.engine.bedOf(id).bed), toast: T.toast() })" % json.dumps(ids))
        js('LRFApp.undo()'); page.wait_for_timeout(150)
        back = js("%s.map(id => LRFApp.state.engine.bedOf(id).bed)" % json.dumps(ids[5:]))
        num_info[rot] = {'after': after, 'back': back}
        if not (after['names'] == ['1', '2', '3', '4', '5', '6', '7', '8'] and '6 to 8' in after['toast'] and back == ['12', '10', '11']):
            num_ok = False
        clear_undos()
    check(tag + 'Number in order on some of a garden’s beds continues after the highest unpicked number (6, 7, 8) and one Undo puts them back (straight and 30° turned)', num_ok, num_info)

    # ── 3. Add, Copy (Ctrl+D) and Alt-drag copy stay inside the garden's ground (straight and 30° turned) ──
    add_ok, dup_ok, alt_ok = True, True, True
    add_info, dup_info, alt_info = {}, {}, {}
    for rot in (0, 30):
        setup = js("""(rot => {
          const A = LRFApp, M = LRFMap, G = LRFMapGeo, fpp = M.feetPerPx(), path = LRFMapEdit.typical().pathFt;
          let east = -Infinity, mid = 0, n = 0;
          for (const id of M.spaces()) { const s = M.shapeOf(id); for (const [x, y] of G.corners(s)) { east = Math.max(east, x); mid += y; n++; } }
          const x0 = east + 140 / fpp, y0 = mid / n, kind = LRFLibrary.gardenTypes.field;
          const [dx2, dy2] = G.outOf(rot, (4 + path) / fpp, 0);
          const g = { id: 'chk-le-gnd-' + rot, name: 'Check bounds ' + rot, type: 'field', active: true, order: 912, ...kind, notes: '',
            ground: { x: x0, y: y0, rot, w: 14 + 2 * path, l: 12 } };
          const b1 = { id: 'chk-le-b1-' + rot, bed: '1', gardenId: g.id, type: 'IG', orient: 'NS', w: 4, l: 10, note: '', active: true, px: { x: x0, y: y0, rot } };
          const b2 = { id: 'chk-le-b2-' + rot, bed: '2', gardenId: g.id, type: 'IG', orient: 'NS', w: 4, l: 10, note: '', active: true, px: { x: x0 + dx2, y: y0 + dy2, rot } };
          const g1 = { id: 'chk-le-one-' + rot, name: 'Check lone ' + rot, type: 'field', active: true, order: 913, ...kind, notes: '',
            ground: { x: x0, y: y0 + 40 / fpp, rot, w: 6, l: 12 } };
          const lone = { id: 'chk-le-l1-' + rot, bed: '1', gardenId: g1.id, type: 'IG', orient: 'NS', w: 4, l: 10, note: '', active: true, px: { x: x0, y: y0 + 40 / fpp, rot } };
          A.commit('Check: bounded gardens', [
            { kind: 'garden', before: null, after: g }, { kind: 'bed', before: null, after: b1 }, { kind: 'bed', before: null, after: b2 },
            { kind: 'garden', before: null, after: g1 }, { kind: 'bed', before: null, after: lone },
          ]);
          return { g: g.id, b1: b1.id, b2: b2.id, g1: g1.id, lone: lone.id, path };
        })(%d)""" % rot)
        # 3a: Add past Bed 2 lands outside ground -> refused; widen ground -> Add succeeds and one Undo takes it back
        js("LRFMapEdit.open({}); LRFMapEdit.pick(['%s'])" % setup['b2']); page.wait_for_timeout(100)
        n0 = js("LRFApp.state.plan.beds.filter(b => b.gardenId === '%s').length" % setup['g'])
        page.click('#leAdd'); page.wait_for_timeout(150)
        add_ref = js("({ n: LRFApp.state.plan.beds.filter(b => b.gardenId === '%s').length, toast: T.toast() })" % setup['g'])
        if add_ref['n'] > n0:
            js('LRFApp.undo()'); page.wait_for_timeout(120)
        js("(() => { const A = LRFApp, g = A.state.plan.gardens.find(x => x.id === '%s'); A.commit('Check: widen', [{ kind: 'garden', before: g, after: { ...g, ground: { ...g.ground, w: g.ground.w + 20 } } }]); })()" % setup['g'])
        js("LRFMapEdit.pick(['%s'])" % setup['b2']); page.wait_for_timeout(80)
        page.click('#leAdd'); page.wait_for_timeout(150)
        add_good = js("({ n: LRFApp.state.plan.beds.filter(b => b.gardenId === '%s').length, holds: LRFMapGeo.holds(LRFMap.groundOf(T.garden('%s')), [LRFMap.shapeOf(LRFMapEdit.picked()[0])], 0.15 / LRFMap.feetPerPx()) })" % (setup['g'], setup['g']))
        if add_good['n'] > n0:
            js('LRFApp.undo()'); page.wait_for_timeout(120)
        add_back = js("LRFApp.state.plan.beds.filter(b => b.gardenId === '%s').length" % setup['g'])
        js('LRFApp.undo()'); page.wait_for_timeout(120)   # undo widen
        add_info[rot] = {'ref': add_ref, 'good': add_good, 'back': add_back}
        if not (add_ref['n'] == n0 and 'would go outside' in add_ref['toast'] and add_good['n'] == n0 + 1 and add_good['holds'] and add_back == n0):
            add_ok = False

        # 3b: Copy (duplicate) on Bed 2 has no room inside ground -> refused with same words; Copy on Bed 1 finds the room on -u inside ground and one Undo takes it back
        js("LRFMapEdit.pick(['%s'])" % setup['b2']); page.wait_for_timeout(100)
        page.click('#leCopy'); page.wait_for_timeout(150)
        dup_ref = js("({ n: LRFApp.state.plan.beds.filter(b => b.gardenId === '%s').length, toast: T.toast() })" % setup['g'])
        if dup_ref['n'] > n0:
            js('LRFApp.undo()'); page.wait_for_timeout(120)
        js("LRFMapEdit.pick(['%s'])" % setup['b1']); page.wait_for_timeout(100)
        page.click('#leCopy'); page.wait_for_timeout(150)
        dup_good = js("({ n: LRFApp.state.plan.beds.filter(b => b.gardenId === '%s').length, holds: LRFMapGeo.holds(LRFMap.groundOf(T.garden('%s')), [LRFMap.shapeOf(LRFMapEdit.picked()[0])], 0.15 / LRFMap.feetPerPx()) })" % (setup['g'], setup['g']))
        if dup_good['n'] > n0:
            js('LRFApp.undo()'); page.wait_for_timeout(120)
        dup_back = js("LRFApp.state.plan.beds.filter(b => b.gardenId === '%s').length" % setup['g'])
        dup_info[rot] = {'ref': dup_ref, 'good': dup_good, 'back': dup_back}
        if not (dup_ref['n'] == n0 and 'would go outside' in dup_ref['toast'] and dup_good['n'] == n0 + 1 and dup_good['holds'] and dup_back == n0):
            dup_ok = False

        # 3c: Alt-drag copy on a lone-bed garden outside its ground shows red refusal while dragging and refuses on drop
        js("LRFMapEdit.pick(['%s']); LRFMap.fitSpaces(['%s'], false, 2.5)" % (setup['lone'], setup['lone'])); page.wait_for_timeout(200)
        a = js("(() => { const s = LRFMap.shapeOf('%s'); return T.on(s, 0, 0); })()" % setup['lone'])
        b = js("(() => { const s = LRFMap.shapeOf('%s'); return T.on(s, 0, 0, 12, 0, T.k('%s')); })()" % (setup['lone'], setup['g1']))
        seen = drag(a, b, keys=('Alt', 'Control'), hold=lambda: js("({ bad: document.querySelectorAll('#mapEdit .le-pick.bad').length, read: document.querySelector('.le-read').textContent })"))
        alt_after = js("({ n: LRFApp.state.plan.beds.filter(b => b.gardenId === '%s').length, toast: T.toast() })" % setup['g1'])
        alt_info[rot] = {'seen': seen, 'after': alt_after}
        if not (seen['bad'] == 1 and 'would go outside' in seen['read'] and alt_after['n'] == 1 and 'would go outside' in alt_after['toast']):
            alt_ok = False
        clear_undos()
    check(tag + 'Add a bed past its garden’s ground is refused with the same words, succeeds inside it, and one Undo takes it back (straight and 30° turned)', add_ok, add_info)
    check(tag + 'Copy beside a bed cannot land outside its garden’s ground, uses an open side inside it when one exists, and one Undo takes it back (straight and 30° turned)', dup_ok, dup_info)
    check(tag + 'Alt-drag copy cannot land outside its garden’s ground, even on a one-bed garden (straight and 30° turned)', alt_ok, alt_info)

    # ── 4. netFit takes the garden's turn into account so Lay out under nets matches its preview on straight and turned gardens ──
    net_ok, net_info = True, {}
    for rot in (0, 30, 60, 90):
        res = js("""(rot => {
          const A = LRFApp, M = LRFMap, G = LRFMapGeo, fpp = M.feetPerPx(), plan = A.state.plan;
          const ct = (plan.containers || []).find(c => c.shape !== 'round') || (plan.containers || [])[0];
          if (!ct) return null;
          let east = -Infinity, mid = 0, n = 0;
          for (const id of M.spaces()) { const s = M.shapeOf(id); for (const [x, y] of G.corners(s)) { east = Math.max(east, x); mid += y; n++; } }
          const x0 = east + 140 / fpp, y0 = mid / n, kind = LRFLibrary.gardenTypes.field;
          const g = { id: 'chk-le-net-' + rot, name: 'Check net ' + rot, type: 'field', active: true, order: 914, ...kind, notes: '',
            ground: { x: x0, y: y0, rot, w: 12, l: 30 } };
          const b = { id: 'chk-le-nb-' + rot, bed: '1', gardenId: g.id, type: 'CT', orient: 'NS', note: '', active: true, ct: ct.id, count: 6, w: 0, l: 0, potLayout: { columns: 3, gapFt: 0.5 }, px: { x: x0, y: y0, rot } };
          A.commit('Check: net garden', [{ kind: 'garden', before: null, after: g }, { kind: 'bed', before: null, after: b }]);
          LRFMapEdit.open({});
          LRFMapEdit.pick([b.id]);
          const title = document.getElementById('leNetLay')?.title || '';
          document.getElementById('leNetLay')?.click();
          const after = A.state.engine.bedOf(b.id).count;
          A.undo();
          const undone = A.state.engine.bedOf(b.id).count;
          return { title, after, undone };
        })(%d)""" % rot)
        net_info[rot] = res
        if not (res and ('→ %d ' % res['after']) in res['title'] and res['after'] != 6 and res['undone'] == 6):
            net_ok = False
        clear_undos()
    check(tag + 'Lay out under nets agrees with its preview count on straight and turned gardens (0°, 30°, 60°, 90°) and one Undo puts it back', net_ok, net_info)
    check(tag + 'after #641 checks and their Undos the plan is the one it was at the start', js('LRFApp.contentKey()') == key0)


def outline_part(page, js, tag, drag):
    """A ground traced dot by dot (#213): six dots and a close, the plate, the area, the pots clipped to it, a dot dragged and one
    Undo, and the outline the same to a hundredth of a foot after a reload and after a backup is saved and opened again."""
    made = js(MAKE)
    P, NEAR, GROUP = made['pots'], made['near'], made['group']
    cw, cl = made['dims']
    js("LRFMapEdit.open({}); LRFMapEdit.pickGarden('%s'); LRFMap.fitSpaces(['%s'], false, 1.6)" % (P, GROUP)); page.wait_for_timeout(350)
    # the neighbour gets a rectangle ground of its own (stage 1): it is to save and draw as it did
    js("LRFMapEdit.pickGarden('%s')" % NEAR); page.wait_for_timeout(120)
    page.fill('[data-hook="ground-width"]', '14'); page.press('[data-hook="ground-width"]', 'Tab'); page.wait_for_timeout(150)
    near0 = js("JSON.stringify(T.garden('%s'))" % NEAR)
    plates0 = js("[...document.querySelectorAll('#mapPlates [data-garden]')].filter(e => e.dataset.garden !== '%s').map(e => e.outerHTML).join('|')" % P)
    js("LRFMapEdit.pickGarden('%s')" % P); page.wait_for_timeout(120)
    k = js("T.k('%s')" % P)
    box = js("(() => { const s = LRFMap.shapeOf('%s'); return { x: s.x, y: s.y, rot: s.rot, W: s.W, L: s.L }; })()" % GROUP)
    js("LRFMap.fitSpaces(['%s', 'chk-ground-bed'], false, 2)" % GROUP); page.wait_for_timeout(350)
    page.click('[data-hook="outline-start"]'); page.wait_for_timeout(150)
    # the design note's L: 12 × 30 ft with the 6 × 10 ft corner cut out, about the group of pots
    L = [(-6, -15), (0, -15), (0, -5), (6, -5), (6, 15), (-6, 15)]
    for (u, v) in L:
        pt = js("T.on(%s, 0, 0, %r, %r, %r)" % (json.dumps(box), u, v, k)); page.mouse.click(pt['x'], pt['y']); page.wait_for_timeout(60)
    said = js("T.text('trace-said')") or ''
    shown = js("[...document.querySelectorAll('#mapEdit [data-hook=\"outline-side\"]')].map(e => e.textContent)")
    check(tag + 'tracing: six dots dropped where clicked, each side’s length shown in feet as it is drawn', said.startswith('6 dots') and js("document.querySelectorAll('[data-hook=\"trace-dot\"]').length") == 6 and any(w.endswith(' ft') and 9.5 <= float(w[:-3]) <= 10.5 for w in shown), {'said': said, 'shown': shown})
    first = js("T.on(%s, 0, 0, %r, %r, %r)" % (json.dumps(box), L[0][0], L[0][1], k)); page.mouse.click(first['x'], first['y']); page.wait_for_timeout(250)
    g = js("T.ground('%s')" % P)
    ok = bool(g) and isinstance(g.get('outline'), list) and len(g['outline']) == 6 and abs(g['w'] - 12) < 0.3 and abs(g['l'] - 30) < 0.3 and js('T.undoLabel()').startswith('Trace ')
    check(tag + 'a click on the first dot closes it: the ground is the outline in feet, six dots, its box 12 × 30 ft, one step', ok, g)
    if not ok: return
    area = js("LRFMapGeo.outlineArea(T.ground('%s').outline)" % P)
    plate = js("(() => { const e = document.querySelector('#mapPlates [data-garden=\"%s\"]'); return e ? { tag: e.tagName, n: +e.dataset.outline } : null; })()" % P)
    check(tag + 'the plate follows the outline', plate == {'tag': 'polygon', 'n': 6}, plate)
    shownA = js("document.getElementById('leGroundA').querySelector('b').textContent")
    check(tag + 'the panel shows the outline’s area in sq ft, about 300, and its sides', abs(area - 300) < 4 and shownA == ('%d' % round(area) if area < 1000 else shownA) and 'Sides:' in (js("T.text('outline-sides')") or ''), {'area': area, 'shown': shownA})
    want = js("LRFMapGeo.potsFitIn(T.ground('%s').outline, %r, %r, 0.5).count" % (P, cw, cl))
    whole = math.floor(12.5 / (cw + 0.5) + 1e-9) * math.floor(30.5 / (cl + 0.5) + 1e-9)
    line = js("T.text('ground-pots')") or ''
    check(tag + 'the pots offered are the grid clipped to the outline, fewer than its box holds, and not set until asked',
          0 < want < whole and ('This outline holds %d pots' % want) in line and js("T.bed('%s')" % GROUP)['count'] == 6, {'line': line, 'want': want, 'box': whole})
    # the L's one centred grid would reach into the cut corner: the count is said with why it cannot be set, and no button is offered
    no = js("T.text('ground-fill-no')") or ''
    check(tag + 'on the L the count is a line saying why it cannot be set (laid as a rectangle, it would cross the outline), with no button to press',
          ('%d would fit, but the group is laid as a rectangle: it would cross the outline' % want) in no and not js("!!document.querySelector('[data-hook=\"ground-fill\"]')"), no)
    # a dot dragged: the far corner (6, 15) out 2 ft across
    before = js("JSON.stringify(T.ground('%s'))" % P)
    dot = js("(() => { const e = document.querySelectorAll('#mapEdit [data-hook=\"outline-dot\"]')[4]; if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()")
    to = js("T.on(%s, 0, 0, 8, 15, %r)" % (json.dumps(box), k))
    if dot: drag(dot, to)
    g2 = js("T.ground('%s')" % P)
    check(tag + 'a dot dragged moves that corner: the box and the area follow, in one step', bool(dot) and g2 and abs(g2['w'] - 14) < 0.3 and js("LRFMapGeo.outlineArea(T.ground('%s').outline)" % P) > area + 10 and js('T.undoLabel()').startswith('Move a dot'), g2)
    js('LRFApp.undo()'); page.wait_for_timeout(200)
    check(tag + 'one Undo puts the dot back where it was, to the hundredth', js("JSON.stringify(T.ground('%s'))" % P) == before)
    # a side made to cross another is refused, and nothing changes
    js("LRFMapEdit.pickGarden('%s')" % P); page.wait_for_timeout(150)
    dot = js("(() => { const e = document.querySelectorAll('#mapEdit [data-hook=\"outline-dot\"]')[1]; const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()")
    drag(dot, js("T.on(%s, 0, 0, 9, -1, %r)" % (json.dumps(box), k)))
    check(tag + 'a dot dragged so that its sides cross another is refused in words, and nothing is changed', js("JSON.stringify(T.ground('%s'))" % P) == before and 'crosses' in (js('T.toast()') or ''), js('T.toast()'))
    # the outline's own steps, each taken back: a size typed, a dot added, a dot removed, back to a rectangle (#213, review of 1b48dcc)
    def dot_at(hook, i):   # the i-th side middle ('outline-mid') or dot ('outline-dot'), by its hook, in order
        return js("(() => { const e = document.querySelectorAll('#mapEdit [data-hook=\"%s\"]')[%d]; if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()" % (hook, i))
    said = lambda: (js('T.toast()') or '') + ' ' + (js("(LRFApp.state.last || {}).text || ''") or '')
    L0 = json.loads(before)
    js("LRFMapEdit.pickGarden('%s')" % P); page.wait_for_timeout(150)
    page.fill('[data-hook="ground-width"]', '18'); page.press('[data-hook="ground-width"]', 'Tab'); page.wait_for_timeout(200)
    g3 = js("T.ground('%s')" % P)
    us = [p[0] for p in g3['outline']]
    check(tag + 'a width typed for a traced ground stretches its outline with it: 18 ft across, its length kept, one step',
          abs(g3['w'] - 18) < 0.01 and abs(max(us) - min(us) - 18) < 0.03 and [p[1] for p in g3['outline']] == [p[1] for p in L0['outline']] and js('T.undoLabel()').startswith('Set '), g3)
    js('LRFApp.undo()'); page.wait_for_timeout(200)
    hl = js("LRFMap.shapeOf('%s').L" % GROUP) / k / 2
    js("LRFMapEdit.pickGarden('%s')" % P); page.wait_for_timeout(150)
    page.fill('[data-hook="ground-length"]', '%.2f' % (3 * hl)); page.press('[data-hook="ground-length"]', 'Tab'); page.wait_for_timeout(200)
    check(tag + 'a length typed that would bring the cut corner over a space is refused in words, and nothing is changed',
          js("JSON.stringify(T.ground('%s'))" % P) == before and 'outside it' in said(), {'said': said(), 'g': js("T.ground('%s')" % P)})
    js("LRFMapEdit.pickGarden('%s')" % P); page.wait_for_timeout(150)
    m = dot_at('outline-mid', 0)
    if m: page.mouse.click(m['x'], m['y']); page.wait_for_timeout(200)
    g4 = js("T.ground('%s')" % P)
    mid = [(L0['outline'][0][0] + L0['outline'][1][0]) / 2, (L0['outline'][0][1] + L0['outline'][1][1]) / 2]
    check(tag + 'a click on a side’s middle adds a dot there: seven dots, the new one second, one step',
          bool(m) and len(g4['outline']) == 7 and abs(g4['outline'][1][0] - mid[0]) < 0.03 and abs(g4['outline'][1][1] - mid[1]) < 0.03 and js('T.undoLabel()').startswith('Add a dot'), g4)
    js('LRFApp.undo()'); page.wait_for_timeout(200)
    six = js("JSON.stringify(T.ground('%s'))" % P)
    page.keyboard.press('Delete'); page.wait_for_timeout(200)
    check(tag + 'a dot picked, then its outline undone under it: Delete removes nothing and says to pick the dot again',
          js("JSON.stringify(T.ground('%s'))" % P) == six and 'changed since' in said(), {'said': said(), 'g': js("T.ground('%s')" % P)})
    js("LRFMapEdit.pickGarden('%s')" % P); page.wait_for_timeout(150)
    o = dot_at('outline-dot', 1)
    if o: page.mouse.click(o['x'], o['y']); page.wait_for_timeout(150)
    beds0 = js("LRFApp.state.plan.beds.filter(b => b.gardenId === '%s').length" % P)
    js("document.querySelector('[data-hook=\"outline-clear\"]') && document.querySelector('[data-hook=\"outline-clear\"]').click()"); page.wait_for_timeout(200)
    page.keyboard.press('Delete'); page.wait_for_timeout(200)
    check(tag + 'a dot picked, then Back to a rectangle, then Delete: no space of the garden is removed',
          bool(o) and js("LRFApp.state.plan.beds.filter(b => b.gardenId === '%s').length" % P) == beds0 and js("!(T.ground('%s') || {}).outline" % P), {'said': said(), 'beds': beds0})
    while js("T.undoLabel()").endswith('back to a rectangle') or js("T.undoLabel()").startswith('Remove'): js('LRFApp.undo()'); page.wait_for_timeout(150)
    js("LRFMapEdit.pickGarden('%s')" % P); page.wait_for_timeout(150)
    o = dot_at('outline-dot', 2)
    if o: page.mouse.click(o['x'], o['y']); page.wait_for_timeout(150)
    page.keyboard.press('Delete'); page.wait_for_timeout(200)
    g5 = js("T.ground('%s')" % P)
    check(tag + 'a dot clicked and Delete pressed removes that dot alone, one step, the spaces kept',
          bool(o) and len(g5['outline']) == 5 and L0['outline'][2] not in g5['outline'] and js('T.undoLabel()').startswith('Remove a dot') and js("T.bed('%s')" % GROUP)['count'] == 6, g5)
    js('LRFApp.undo()'); page.wait_for_timeout(200)
    js("(() => { const g = LRFApp.state.plan.gardens.find(x => x.id === '%s'); LRFApp.commit('Check: a triangle', [{ kind: 'garden', before: g, after: { ...g, ground: { ...g.ground, w: 40, l: 40, outline: [[-20, -20], [20, -20], [0, 20]] } } }]); })()" % P)
    js("LRFMapEdit.pickGarden('%s')" % P); page.wait_for_timeout(200)
    tri = js("JSON.stringify(T.ground('%s'))" % P)
    o = dot_at('outline-dot', 0)
    if o: page.mouse.click(o['x'], o['y']); page.wait_for_timeout(150)
    page.keyboard.press('Delete'); page.wait_for_timeout(200)
    check(tag + 'a dot removed from an outline of three is refused in words: it keeps at least three, nothing is changed',
          bool(o) and js("JSON.stringify(T.ground('%s'))" % P) == tri and 'keeps at least three' in said() and js("T.bed('%s')" % GROUP) is not None, said())
    js('LRFApp.undo()'); page.wait_for_timeout(200)
    js("LRFMapEdit.pickGarden('%s')" % P); page.wait_for_timeout(150)
    page.click('[data-hook="outline-clear"]'); page.wait_for_timeout(200)
    g6 = js("T.ground('%s')" % P)
    check(tag + '“Back to a rectangle” drops the outline and keeps its box, to the hundredth, in one step',
          g6 is not None and 'outline' not in g6 and all(g6[x] == L0[x] for x in ('x', 'y', 'rot', 'w', 'l')) and js('T.undoLabel()').endswith('back to a rectangle'), g6)
    js('LRFApp.undo()'); page.wait_for_timeout(200)
    # a U, 10 × 10 ft with the notch at u 3–7, v 3–10, in 1 ft of the group's pots: the centred grid's corners lie in the arms but it
    # spans the gap, so no button; a rectangle outline the grid fits offers the button (review of d50fe37)
    def ground_as(label, pts):
        js("(() => { const g = LRFApp.state.plan.gardens.find(x => x.id === '%s'); LRFApp.commit('Check: %s', [{ kind: 'garden', before: g, after: { ...g, ground: { ...g.ground, w: 10 * %r, l: 10 * %r, outline: %s } } }]); })()" % (P, label, cw, cl, json.dumps(pts)))
        js("LRFMapEdit.pickGarden('%s')" % P); page.wait_for_timeout(200)
    U = [[0, 0], [10, 0], [10, 10], [7, 10], [7, 3], [3, 3], [3, 10], [0, 10]]
    ground_as('a U', [[(u - 5) * cw, (v - 5) * cl] for u, v in U])
    wantU = js("LRFMapGeo.potsFitIn(T.ground('%s').outline, %r, %r, 0.5).count" % (P, cw, cl))
    noU = js("T.text('ground-fill-no')") or ''
    check(tag + 'on a U whose centred grid spans the gap, the count is said with why it cannot be set and no button is offered',
          wantU > 0 and ('%d would fit, but' % wantU) in noU and not js("!!document.querySelector('[data-hook=\"ground-fill\"]')"), {'line': noU, 'want': wantU})
    js('LRFApp.undo()'); page.wait_for_timeout(200)
    ground_as('a rectangle', [[-5 * cw, -5 * cl], [5 * cw, -5 * cl], [5 * cw, 5 * cl], [-5 * cw, 5 * cl]])
    fill = js("T.text('ground-fill')") or ''
    check(tag + 'on a traced rectangle the grid fits: the button is offered and no line says it cannot be set',
          'Set the group to ' in fill and not js("!!document.querySelector('[data-hook=\"ground-fill-no\"]')"), fill)
    js('LRFApp.undo()'); page.wait_for_timeout(200)
    check(tag + 'after the U and the rectangle are undone the group and the outline are as they were', js("T.bed('%s')" % GROUP)['count'] == 6 and js("JSON.stringify(T.ground('%s'))" % P) == before)
    # a traced garden moved and turned keeps its outline, and one Undo of each puts the ground back exactly (second reading of 1b48dcc)
    js("LRFMapEdit.pickGarden('%s')" % P); page.wait_for_timeout(120)
    js('document.activeElement && document.activeElement.blur()'); page.keyboard.press('ArrowUp'); page.wait_for_timeout(900)
    gm = js("T.ground('%s')" % P)
    moved = bool(gm) and gm.get('outline') == L0['outline'] and gm['y'] != L0['y'] and js('T.undoLabel()').startswith('Nudge')
    js('LRFApp.undo()'); page.wait_for_timeout(200)
    back1 = js("JSON.stringify(T.ground('%s'))" % P) == before
    js("LRFMapEdit.pickGarden('%s')" % P); page.wait_for_timeout(120)
    js("LRFMapEdit.turnTo(%r)" % ((L0['rot'] + 10) % 360)); page.wait_for_timeout(250)
    gt = js("T.ground('%s')" % P)
    turned = bool(gt) and gt.get('outline') == L0['outline'] and abs(((gt['rot'] - L0['rot']) % 360) - 10) < 0.05 and js('T.undoLabel()').startswith('Turn')
    js('LRFApp.undo()'); page.wait_for_timeout(200)
    check(tag + 'a traced garden moved, and turned, keeps its outline, and one Undo of each puts its ground back exactly',
          moved and turned and back1 and js("JSON.stringify(T.ground('%s'))" % P) == before, {'moved': gm, 'turned': gt})
    # one dot dragged out and back ten times: every other dot keeps its place to the last digit (measured from the first dot)
    rel = lambda g: [[round(p[0] - g['outline'][0][0], 2), round(p[1] - g['outline'][0][1], 2)] for p in g['outline']]
    r0, n_ok = rel(L0), 0
    for t in range(10):
        js("LRFMapEdit.pickGarden('%s')" % P); page.wait_for_timeout(100)
        o = dot_at('outline-dot', 4)
        bx = js("(() => { const g = LRFMap.groundOf(T.garden('%s')); return { x: g.x, y: g.y, rot: g.rot, W: g.W, L: g.L }; })()" % P)
        if o: drag(o, js("T.on(%s, 1, 1, %r, 0, %r)" % (json.dumps(bx), 1.3 if t % 2 == 0 else -1.3, k)))
        gd = js("T.ground('%s')" % P)
        if gd and len(gd['outline']) == 6 and [x for i, x in enumerate(rel(gd)) if i != 4] == [x for i, x in enumerate(r0) if i != 4]: n_ok += 1
    check(tag + 'one dot dragged out and back ten times: the others unchanged to the last digit, each time, and w and l read from its dots',
          n_ok == 10 and abs(gd['w'] - (max(p[0] for p in gd['outline']) - min(p[0] for p in gd['outline']))) < 1e-9 and abs(gd['l'] - (max(p[1] for p in gd['outline']) - min(p[1] for p in gd['outline']))) < 1e-9, {'ok': n_ok, 'g': gd})
    for _ in range(10): js('LRFApp.undo()')
    page.wait_for_timeout(250)
    check(tag + 'after those steps and their Undos the outline is the L it was', js("JSON.stringify(T.ground('%s'))" % P) == before)
    # saved, opened again, and a backup saved and opened: the outline the same to 0.01 ft; the rectangle and the plain gardens as they were
    js("LRFMapEdit.close()"); page.wait_for_timeout(100)
    page.wait_for_function("document.getElementById('saveState').dataset.state === 'saved'", timeout=20000)
    page.reload(); page.wait_for_function('window.LRFApp && LRFApp.state.ready', timeout=90000)
    js("LRFMapEdit.open({}); LRFMap.fit()"); page.wait_for_timeout(300); js(HELPERS)
    same = lambda a, b: a and b and len(a['outline']) == len(b['outline']) and all(abs(p[0] - q[0]) < 0.0051 and abs(p[1] - q[1]) < 0.0051 for p, q in zip(a['outline'], b['outline']))
    gr = js("T.ground('%s')" % P)
    platesR = js("[...document.querySelectorAll('#mapPlates [data-garden]')].filter(e => e.dataset.garden !== '%s').map(e => e.outerHTML).join('|')" % P)
    check(tag + 'saved and opened again, the outline is the same to 0.01 ft', same(gr, json.loads(before)), gr)
    check(tag + 'a garden with a rectangle ground, and the gardens with none, save and draw byte for byte as before', js("JSON.stringify(T.garden('%s'))" % NEAR) == near0 and 'outline' not in near0 and platesR == plates0)
    with page.expect_download() as dl:
        js("LRFApp.exportBackup()")
    path = os.path.join(shots, 'outline-backup.json'); dl.value.save_as(path)
    js("(() => { const p = LRFApp.state.plan, g = p.gardens.find(x => x.id === '%s'); LRFApp.commit('Check: outline off', [{ kind: 'garden', before: g, after: { ...g, ground: null } }]); })()" % P)
    page.set_input_files('#importFile', path); page.wait_for_timeout(800)
    ask = page.locator('dialog[open] button', has_text='Replace plan')
    if ask.count(): ask.click(); page.wait_for_timeout(800)
    page.wait_for_function("(() => { const g = LRFApp.state.plan.gardens.find(x => x.id === '%s'); return g && g.ground && g.ground.outline; })()" % P, timeout=30000)
    js(HELPERS)
    gb = js("T.ground('%s')" % P)
    check(tag + 'a backup saved and opened again holds the outline, the same to 0.01 ft, and the rectangle ground as it was', same(gb, json.loads(before)) and js("JSON.stringify(T.garden('%s'))" % NEAR) == near0, gb)
    os.remove(path)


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
    browser.close()

print('\n'.join(results))
print(json.dumps({'passed': len(results) - len(failed), 'of': len(results), 'failed': failed}))
sys.stdout.flush()
os._exit(0)

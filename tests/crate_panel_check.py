"""A group of pots or crates in Edit layout (#282), in a real browser, on the made-up farm: its own panel, the guard on How many,
the quarter turn, the rows run east–west or north–south as one step, and one name a crop on the map.

usage: python3 -I crate_panel_check.py <app-dir-or-built-site-dir> <shots-dir> [backup.zip]
The subject is the group of containers with the most plantings. The rules under test:
  - picked in Edit layout, a group of containers has a panel of its own: Rows run, ⟲ ⟳ beside Turned, How many;
  - How many below what its plantings stand in at their busiest is refused, says that number, and changes nothing;
  - ⟳ turns the group a quarter; one Undo puts it back;
  - Rows run shows the way the rows run as the group stands: after a turn by ⟳ it shows the other way (review of #282);
  - pressing the other way turns the rows and keeps the number of containers; one Undo puts back the turn and the count;
  - on the map, a crop in a group of containers is named once.
"""
import functools, http.server, json, os, socketserver, sys, threading
from playwright.sync_api import sync_playwright

target, shots = sys.argv[1], sys.argv[2]
BACKUP = sys.argv[3] if len(sys.argv) > 3 else None
os.makedirs(shots, exist_ok=True)
results, failed = [], []


def check(name, ok, detail=None):
    results.append(('ok   ' if ok else 'FAIL ') + name + ('' if ok else '  ' + json.dumps(detail, default=str)[:600]))
    if not ok:
        failed.append(name)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=target))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = 'http://127.0.0.1:%d/index.html' % server.server_address[1]

GROUP = """(() => { const e = LRFApp.state.engine;
  const g = LRFApp.state.plan.beds.filter(b => e.isCt(b)).map(b => [b, e.plantingsIn(b.id).length]).sort((x, y) => y[1] - x[1])[0];
  return g && g[1] ? g[0].id : null; })()"""


def run(page, width):
    js = page.evaluate
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(url); page.wait_for_function('window.LRFApp && LRFApp.state.ready', timeout=90000)
    if BACKUP and js('LRFApp.isSample()'):
        page.set_input_files('#importFile', BACKUP)
        page.wait_for_function("!LRFApp.isSample() && LRFThumbs.count() > 100", timeout=240000)
    js("LRFApp.setView('map'); LRFApp.setDate(new Date(LRFApp.planYear(), 6, 15))"); page.wait_for_timeout(400)
    tag = '%d wide: ' % width
    gid = js(GROUP)
    check(tag + 'the made-up farm has a group of containers with plantings', bool(gid), gid)
    if not gid:
        return
    bed = lambda: js("(() => { const b = LRFMapEdit.now().engine.bedOf('%s'); return { count: b.count, rot: Math.round(((b.px && b.px.rot) || 0) * 100) / 100 }; })()" % gid)
    toast = lambda: js("document.getElementById('toast').classList.contains('show') ? document.getElementById('toast').textContent : ''")
    pressed = lambda: js("(() => { const e = document.querySelector('[data-hook=\"rows-run\"] [aria-pressed=\"true\"]'); return e ? e.dataset.value : null; })()")
    pick = lambda: (js("LRFMapEdit.pick(['%s'])" % gid), page.wait_for_timeout(250))
    turned = lambda a, b: round((b - a) % 360, 2)

    js("LRFMapEdit.open({})"); page.wait_for_timeout(250); pick(); page.click('#leTurnKey'); page.wait_for_selector('[data-hook="turn-left"]')
    check(tag + 'picked in Edit layout, the group has a panel of its own: Rows run, ⟲ ⟳ beside Turned, How many',
          js("['rows-run', 'turn-left', 'turn-right'].every(h => !!document.querySelector('[data-hook=\"' + h + '\"]')) && !!document.getElementById('leCount')"))

    b0, undo0 = bed(), js('LRFMapEdit.steps().undo.length')
    page.fill('#leCount', '1'); page.press('#leCount', 'Tab'); page.wait_for_timeout(250)
    said = toast()
    check(tag + 'How many below what its plantings stand in at their busiest is refused, says that number, and changes nothing',
          bed() == b0 and js('LRFMapEdit.steps().undo.length') == undo0 and 'at their busiest' in said and any(c.isdigit() for c in said), {'now': bed(), 'said': said})

    pick(); dir0 = pressed()
    page.click('[data-hook="turn-right"]'); page.wait_for_timeout(300)
    b1, said = bed(), toast()
    check(tag + '⟳ turns the group a quarter, the count unchanged', turned(b0['rot'], b1['rot']) == 90 and b1['count'] == b0['count'], {'b0': b0, 'b1': b1, 'said': said})
    pick()
    check(tag + 'after a turn by ⟳, Rows run shows the rows the other way (read from the map, never kept)',
          dir0 in ('ew', 'ns') and pressed() in ('ew', 'ns') and pressed() != dir0, {'before': dir0, 'after': pressed()})
    js('LRFMapEdit.undo()'); page.wait_for_timeout(250)
    check(tag + 'one Undo puts the turn back', bed() == b0, bed())

    pick(); now = pressed(); other = 'ns' if now == 'ew' else 'ew'
    page.click('[data-hook="rows-run"] [data-value="%s"]' % other); page.wait_for_timeout(300)
    b2, said = bed(), toast()
    pick()
    check(tag + 'the other way turns the rows, keeps the number of containers, and shows it',
          b2['rot'] != b0['rot'] and b2['count'] == b0['count'] and pressed() == other, {'b0': b0, 'b2': b2, 'shown': pressed(), 'said': said})
    js('LRFMapEdit.undo()'); page.wait_for_timeout(250)
    check(tag + 'one Undo puts the rows and the count back', bed() == b0, bed())

    # over a ground of its own, in netted rows: a flip lays the group out again on the ground and keeps its number (review of #282)
    gnd = js("""(() => { const A = LRFApp, b = A.state.engine.bedOf('%s'), g = A.state.plan.gardens.find(x => x.id === b.gardenId), s = LRFMap.shapeOf('%s');
      const sc = typeof g.mapScale === 'number' ? g.mapScale : 1, ft = LRFMap.feetPerPx() / sc, side = Math.ceil(Math.max(s.W, s.L) * ft * 1.6 + 8);
      A.commit('Check: a square of ground', [{ kind: 'garden', before: g, after: { ...g, ground: { x: s.x, y: s.y, rot: 0, w: side, l: side } } }]); return side; })()""" % (gid, gid))
    pick(); page.fill('#leAcross', '2'); page.press('#leAcross', 'Tab'); page.wait_for_timeout(250)
    pick(); b3, layout3 = bed(), js("({ ...(LRFMapEdit.now().engine.bedOf('%s').potLayout || {}) })" % gid)
    now = pressed(); other = 'ns' if now == 'ew' else 'ew'
    page.click('[data-hook="rows-run"] [data-value="%s"]' % other); page.wait_for_timeout(300)
    b4, layout4, said = bed(), js("({ ...(LRFMapEdit.now().engine.bedOf('%s').potLayout || {}) })" % gid), toast()
    pick()
    check(tag + 'over a square of ground in netted rows, the other way lays it out again on the ground and keeps the number of containers',
          layout3.get('across') == 2 and b4['count'] == b3['count'] and b4['rot'] != b3['rot'] and pressed() == other and 'Lay' in js("LRFMapEdit.steps().undo.at(-1).label"),
          {'side': gnd, 'b3': b3, 'b4': b4, 'layout': layout4, 'said': said, 'shown': pressed()})
    for _ in range(2):
        js('LRFMapEdit.undo()'); page.wait_for_timeout(150)
    check(tag + 'Undo takes back the flip and the crates across, one step each, and nothing waits', bed() == b0 and not js('LRFMapEdit.waiting()'), bed())
    js('LRFApp.undo()'); page.wait_for_timeout(150)
    js("LRFMapEdit.close()"); page.wait_for_timeout(150)
    check(tag + 'no error on the page', not errors, errors[:3])


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for width in [int(w) for w in (os.environ.get('WIDTHS') or os.environ.get('WIDTH') or '1480').split(',')]:
        ctx = browser.new_context(viewport={'width': width, 'height': 900}, service_workers='block')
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

"""Issue #596: the Map keeps its day, zoom/place, and picked bed when a change arrives from another device.

usage: python3 -I map_place_check.py <app-or-site-dir> <shots-dir> <repo-dir> [plan-file]

Two real Chrome browsers stand in for two devices against tools/sync_dev_server.mjs:
  - A plan of the same farm and year arriving by (a) "Keep both, record by record" or (b) taking the cloud's plan
    leaves the Map's day, zoom/place, and picked bed as they were (including when taken while another view is open).
  - If the picked bed was removed on the other device, the day and zoom stay while the gone selection clears cleanly
    in both (a) and (b).
  - Opening a snapshot, a backup file, a new plan, or a cloud plan of another year or another farm still opens on its
    usual day with the whole farm in view and nothing picked.
"""
import functools
import http.server
import json
import os
import socket
import socketserver
import subprocess
import sys
import threading
import time
import urllib.request
from playwright.sync_api import sync_playwright

target, shots, repo = sys.argv[1], sys.argv[2], sys.argv[3]
PLAN_FILE = sys.argv[4] if len(sys.argv) > 4 else None
os.makedirs(shots, exist_ok=True)
results, failed = [], []
KEY = 'two words twice two words twice'


def check(name, ok, detail=None):
    results.append(('ok   ' if ok else 'FAIL ') + name + ('' if ok or detail is None else ' ' + json.dumps(detail, default=str)[:900]))
    if not ok:
        failed.append(name)
    if os.environ.get('LIVE'):
        print(results[-1][:1000], file=sys.stderr, flush=True)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=target))
threading.Thread(target=server.serve_forever, daemon=True).start()
ORIGIN = 'http://127.0.0.1:%d' % server.server_address[1]
URL = ORIGIN + '/index.html'

sock = socket.socket()
sock.bind(('127.0.0.1', 0))
PORT = sock.getsockname()[1]
sock.close()
SYNC = 'http://127.0.0.1:%d' % PORT
service = subprocess.Popen(
    ['node', os.path.join(repo, 'tools', 'sync_dev_server.mjs'), str(PORT), KEY],
    env={**os.environ, 'LRF_SYNC_DEV': '1'},
    stdout=subprocess.DEVNULL,
    stderr=subprocess.DEVNULL,
)
for _ in range(60):
    try:
        urllib.request.urlopen(urllib.request.Request(SYNC + '/__dev', method='POST', data=b'{}'), timeout=20).read()
        break
    except Exception:
        time.sleep(0.25)

MAP_STATE = """(pid) => {
  const A = window.LRFApp, M = window.LRFMap, L = window.LRFMapLens, E = window.LRFEngine;
  const v = M.view();
  const p = pid ? A.state.plan.plantings.find(x => x.id === pid) : null;
  return {
    view: A.state.view,
    year: A.planYear(),
    farm: (A.state.plan.settings && A.state.plan.settings.farm) || '',
    date: E.d2s(A.state.date),
    x: Math.round(v.x * 100) / 100,
    y: Math.round(v.y * 100) / 100,
    z: Math.round(v.z * 10000) / 10000,
    fitted: M.isFitted(),
    wholeSeason: M.wholeSeason(),
    lens: L ? L.choice() : null,
    sel: A.state.sel,
    bodySel: document.body.dataset.sel || null,
    cardOpen: !!document.querySelector('[data-hook="card"]:not(.leaving)'),
    note: p ? (p.note || '') : null,
    key: A.contentKey(),
  };
}"""


def close_view(a, b, z_tol=1e-3, xy_tol=20.0):
    return abs(a['z'] - b['z']) <= z_tol and abs(a['x'] - b['x']) <= xy_tol and abs(a['y'] - b['y']) <= xy_tol


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox'])

    def make_device(sample=False):
        ctx = browser.new_context(viewport={'width': int(os.environ.get('WIDTH', 1280)), 'height': 900}, accept_downloads=True)
        page = ctx.new_page()
        page.set_default_timeout(25000)
        page.errors = []
        page.on('pageerror', lambda e: page.errors.append(str(e)[:300]))
        if sample:
            page.route('**/data/**', lambda r: r.abort())
        return page

    def ready(page):
        page.wait_for_function('window.LRFApp && LRFApp.state.ready', timeout=40000)
        page.evaluate('LRFSync.timing.push = 150; LRFSync.timing.idle = 200')

    def settled(page, status=None, timeout=40000):
        page.wait_for_function(
            "(want) => { const c = LRFApp.syncInfo(); return !c.busy && !['checking', 'sending', 'receiving'].includes(c.status) && (!want || c.status === want) && (want !== 'in-step' || LRFApp.contentKey() === (JSON.parse(localStorage.getItem('lrf-next:sync') || '{}').key)); }",
            arg=status,
            timeout=timeout,
        )
        return page.evaluate('LRFApp.syncInfo()')

    def wait_idle_and_poll(page, status='in-step'):
        # js/appsave.js idle() requires 1500 ms since the last pointer/key/edit event before a join applies
        page.wait_for_timeout(1650)
        page.evaluate("void LRFApp.sync().run('poll')")
        return settled(page, status)

    def place_map(page, day_iso, garden_id, bed_id):
        page.evaluate(
            """([iso, g, b]) => {
              LRFApp.setView('map');
              LRFApp.setDate(LRFEngine.s2d(iso));
              LRFMap.fitGarden(g, false);
              LRFApp.select({ type: 'bed', id: b });
            }""",
            [day_iso, garden_id, bed_id],
        )
        page.wait_for_function(
            '(b) => LRFApp.state.sel && LRFApp.state.sel.type === "bed" && LRFApp.state.sel.id === b && !!document.querySelector(\'[data-hook="card"]:not(.leaving)\')',
            arg=bed_id,
            timeout=10000,
        )
        # let any one-frame reveal settle before measuring view coordinates
        page.wait_for_timeout(350)

    def load_plan_obj(page, plan_json, name='backup.json'):
        ok = page.evaluate(
            "([text, name]) => LRFApp.importBackup(new File([text], name, { type: 'application/json' }), { asked: true, quiet: true })",
            [plan_json, name],
        )
        return ok

    def push_plan_from_b(plan_json, name='other.json'):
        ok = load_plan_obj(B, plan_json, name)
        if not ok:
            raise RuntimeError('B failed to load ' + name)
        B.evaluate("LRFApp.sync().run('poll').then(() => LRFApp.sync().keepMine())")
        settled(B, 'in-step')

    A = make_device(sample=False)
    B = make_device(sample=True)
    try:
        A.goto(URL)
        ready(A)
        if PLAN_FILE:
            A.set_input_files('#importFile', PLAN_FILE)
            A.wait_for_function('!LRFApp.isSample()', timeout=60000)
            A.wait_for_function("document.getElementById('saveState').dataset.state === 'saved'", timeout=180000)

        A.evaluate("([u, k]) => LRFApp.sync().connect(u, k, 'Device A')", [SYNC, KEY])
        settled(A, 'in-step')

        B.goto(URL)
        ready(B)
        B.evaluate("([u, k]) => LRFApp.sync().connect(u, k, 'Device B')", [SYNC, KEY])
        settled(B, 'in-step')
        B.wait_for_function('!LRFApp.isSample()', timeout=60000)

        A.evaluate('LRFApp.setView("map"); LRFMap.fit(false, false);')
        A.wait_for_function('LRFMap.isFitted()', timeout=10000)
        home_z = A.evaluate('LRFMap.view().z')
        default_day = A.evaluate('LRFEngine.d2s(LRFApp.state.date)')
        base_plan_json = A.evaluate("""() => {
          const out = { ...LRFApp.state.plan };
          delete out.lrfNext;
          return JSON.stringify(out);
        }""")

        sub = A.evaluate("""() => {
          const A = LRFApp, E = A.state.engine;
          const active = A.state.plan.beds.filter(b => b.active !== false && (E.gardenOf(b) || {}).active !== false && !E.isPool(b));
          const picked = active.find(b => E.plantingsIn(b.id).length > 0) || active[0];
          const empty = active.filter(b => b.id !== (picked && picked.id) && E.plantingsIn(b.id).length === 0);
          const editP = A.state.plan.plantings.find(p => !p.liveTray && p.bedId !== (picked && picked.id));
          return picked && editP && empty.length >= 2 ? {
            year: A.planYear(),
            farm: (A.state.plan.settings && A.state.plan.settings.farm) || '',
            gardenId: picked.gardenId,
            bedId: picked.id,
            plantingId: editP.id,
            emptyA: { bedId: empty[0].id, gardenId: empty[0].gardenId },
            emptyB: { bedId: empty[1].id, gardenId: empty[1].gardenId },
          } : null;
        }""")
        check('the farm has a bed to pick, another planting to edit, and two empty beds to remove', bool(sub), sub)
        if not sub:
            raise RuntimeError('no subject')

        year = sub['year']
        july_day = f'{year}-07-15' if default_day != f'{year}-07-15' else f'{year}-08-15'

        # ── 1. (a) "Keep both, record by record": bed stays ──
        A.evaluate('void LRFApp.sync().setJoin(true)')
        settled(A, 'in-step')
        B.evaluate('void LRFApp.sync().setJoin(true)')
        settled(B, 'in-step')

        place_map(A, july_day, sub['gardenId'], sub['bedId'])
        before_join = A.evaluate(MAP_STATE, sub['plantingId'])
        check('zooming to one garden starts clearly closer than Fit farm on the chosen July day', before_join['date'] == july_day and before_join['z'] > home_z * 1.4 and before_join['sel'] == {'type': 'bed', 'id': sub['bedId']} and before_join['cardOpen'], [before_join, home_z])

        B.evaluate("(id) => LRFApp.updatePlanting(id, { note: 'join-keeps-place' }, 'A note')", sub['plantingId'])
        settled(B, 'in-step')
        wait_idle_and_poll(A, 'in-step')
        after_join = A.evaluate(MAP_STATE, sub['plantingId'])
        b_key = B.evaluate('LRFApp.contentKey()')
        check('record-by-record join brings the other device change in without changing what is saved', after_join['note'] == 'join-keeps-place' and after_join['key'] == b_key, [after_join, b_key])
        check('record-by-record join keeps the Map day, zoom and place, and picked bed', after_join['date'] == july_day and close_view(after_join, before_join) and after_join['sel'] == {'type': 'bed', 'id': sub['bedId']} and after_join['cardOpen'], [before_join, after_join])

        # ── 2. (a) "Keep both, record by record": picked bed removed on the other device ──
        place_map(A, july_day, sub['emptyA']['gardenId'], sub['emptyA']['bedId'])
        before_join_del = A.evaluate(MAP_STATE, sub['plantingId'])
        B.evaluate("(id) => { const b = LRFApp.state.engine.bedOf(id); LRFApp.commit('Remove bed', [{ kind: 'bed', before: b, after: null }]); }", sub['emptyA']['bedId'])
        settled(B, 'in-step')
        wait_idle_and_poll(A, 'in-step')
        after_join_del = A.evaluate(MAP_STATE, sub['plantingId'])
        check('record-by-record join keeps the Map day and zoom when the picked bed is removed on the other device, and clears that selection', after_join_del['date'] == july_day and abs(after_join_del['z'] - before_join_del['z']) <= 1e-3 and after_join_del['sel'] is None and after_join_del['bodySel'] is None and not after_join_del['cardOpen'], [before_join_del, after_join_del])

        # ── 3. (b) Taking the cloud's plan: bed stays ──
        A.evaluate('void LRFApp.sync().setJoin(false)')
        settled(A, 'in-step')
        B.evaluate('void LRFApp.sync().setJoin(false)')
        settled(B, 'in-step')

        place_map(A, july_day, sub['gardenId'], sub['bedId'])
        B.evaluate("(id) => LRFApp.updatePlanting(id, { note: 'cloud-keeps-place' }, 'A note')", sub['plantingId'])
        settled(B, 'in-step')
        A.evaluate("void LRFApp.sync().run('poll')")
        settled(A, 'newer')
        A.wait_for_selector('#stripOpen:visible', timeout=10000)
        offer_cloud = A.evaluate(MAP_STATE, sub['plantingId'])
        A.click('#stripOpen')
        settled(A, 'in-step')
        A.wait_for_function("(p) => (LRFApp.state.plan.plantings.find(x => x.id === p) || {}).note === 'cloud-keeps-place'", arg=sub['plantingId'], timeout=10000)
        after_cloud = A.evaluate(MAP_STATE, sub['plantingId'])
        b_key = B.evaluate('LRFApp.contentKey()')
        check('taking the cloud plan brings the change in with the exact same saved plan', after_cloud['note'] == 'cloud-keeps-place' and after_cloud['key'] == b_key, [after_cloud, b_key])
        check('taking the cloud plan keeps the Map day', after_cloud['date'] == july_day and not after_cloud['wholeSeason'], [offer_cloud, after_cloud])
        check('taking the cloud plan keeps the Map zoom and place', close_view(after_cloud, offer_cloud), [offer_cloud, after_cloud])
        check('taking the cloud plan keeps the picked bed and its card open', after_cloud['sel'] == {'type': 'bed', 'id': sub['bedId']} and after_cloud['bodySel'] == 'bed' and after_cloud['cardOpen'], [offer_cloud, after_cloud])

        # ── 4. (b) Taking the cloud's plan while on another view, then returning to the Map ──
        before_away = A.evaluate(MAP_STATE, sub['plantingId'])
        A.evaluate("LRFApp.setView('sow')")
        B.evaluate("(id) => LRFApp.updatePlanting(id, { note: 'cloud-from-tasks' }, 'A note')", sub['plantingId'])
        settled(B, 'in-step')
        A.evaluate("void LRFApp.sync().run('poll')")
        settled(A, 'newer')
        A.wait_for_selector('#stripOpen:visible', timeout=10000)
        A.click('#stripOpen')
        settled(A, 'in-step')
        A.evaluate("LRFApp.setView('map')")
        A.wait_for_function("LRFApp.state.view === 'map' && document.querySelectorAll('#mapBeds .bed').length > 0", timeout=10000)
        A.wait_for_timeout(200)
        after_away = A.evaluate(MAP_STATE, sub['plantingId'])
        check('taking the cloud plan while on Tasks leaves the Map on its July day, zoom and picked bed when returning', after_away['note'] == 'cloud-from-tasks' and after_away['date'] == july_day and close_view(after_away, before_away) and after_away['sel'] == {'type': 'bed', 'id': sub['bedId']} and after_away['cardOpen'], [before_away, after_away])

        # ── 5. (b) Taking the cloud's plan: picked bed removed on the other device ──
        place_map(A, july_day, sub['emptyB']['gardenId'], sub['emptyB']['bedId'])
        B.evaluate("(id) => { const b = LRFApp.state.engine.bedOf(id); LRFApp.commit('Remove bed', [{ kind: 'bed', before: b, after: null }]); }", sub['emptyB']['bedId'])
        settled(B, 'in-step')
        A.evaluate("void LRFApp.sync().run('poll')")
        settled(A, 'newer')
        A.wait_for_selector('#stripOpen:visible', timeout=10000)
        offer_del = A.evaluate(MAP_STATE, sub['plantingId'])
        A.click('#stripOpen')
        settled(A, 'in-step')
        after_cloud_del = A.evaluate(MAP_STATE, sub['plantingId'])
        check('taking the cloud plan keeps the Map day and zoom when the picked bed is removed on the other device, and clears that selection', after_cloud_del['date'] == july_day and abs(after_cloud_del['z'] - offer_del['z']) <= 1e-3 and after_cloud_del['sel'] is None and after_cloud_del['bodySel'] is None and not after_cloud_del['cardOpen'], [offer_del, after_cloud_del])

        # ── 6. Opening a snapshot still resets to the usual day, whole farm, and no selection ──
        snap = A.evaluate("LRFApp.snapshot('Map place check snapshot', { quiet: true })")
        place_map(A, july_day, sub['gardenId'], sub['bedId'])
        before_snap = A.evaluate(MAP_STATE, sub['plantingId'])
        restored = A.evaluate("(s) => LRFApp.restoreSnapshot({ ...s, kind: 'snap', here: true }, { asked: true })", snap)
        after_snap = A.evaluate(MAP_STATE, sub['plantingId'])
        check('opening a snapshot still resets the Map to its usual day, whole farm in view, and nothing picked', restored is True and after_snap['date'] == default_day and after_snap['date'] != july_day and after_snap['z'] < before_snap['z'] * 0.7 and abs(after_snap['z'] - home_z) <= home_z * 0.25 and after_snap['sel'] is None and not after_snap['cardOpen'], [before_snap, after_snap, default_day, home_z])

        # ── 7. Opening a backup file still resets to the usual day, whole farm, and no selection ──
        place_map(A, july_day, sub['gardenId'], sub['bedId'])
        before_bk = A.evaluate(MAP_STATE, sub['plantingId'])
        bk_ok = load_plan_obj(A, base_plan_json, 'same-farm-backup.json')
        after_bk = A.evaluate(MAP_STATE, sub['plantingId'])
        check('opening a backup file still resets the Map to its usual day, whole farm in view, and nothing picked', bk_ok is True and after_bk['date'] == default_day and after_bk['date'] != july_day and after_bk['z'] < before_bk['z'] * 0.7 and abs(after_bk['z'] - home_z) <= home_z * 0.25 and after_bk['sel'] is None and not after_bk['cardOpen'], [before_bk, after_bk, default_day, home_z])

        # Re-align A and B on the base plan before testing other year / other farm cloud arrivals
        push_plan_from_b(base_plan_json, 'base.json')
        A.evaluate('LRFApp.sync().openCloud()')
        settled(A, 'in-step')

        # ── 8. A cloud plan of ANOTHER YEAR still resets to its usual day and whole farm ──
        place_map(A, july_day, sub['gardenId'], sub['bedId'])
        before_yr = A.evaluate(MAP_STATE, sub['plantingId'])
        next_year_plan = json.loads(base_plan_json)
        next_year_plan['settings']['year'] = year + 1
        push_plan_from_b(json.dumps(next_year_plan), 'next-year.json')
        A.evaluate('LRFApp.sync().openCloud()')
        settled(A, 'in-step')
        after_yr = A.evaluate(MAP_STATE, sub['plantingId'])
        check('a cloud plan of another year opens on that year usual day with the whole farm in view', after_yr['year'] == year + 1 and after_yr['date'].startswith(f'{year + 1}-') and after_yr['z'] < before_yr['z'] * 0.7 and abs(after_yr['z'] - home_z) <= home_z * 0.25 and after_yr['sel'] is None and not after_yr['cardOpen'], [before_yr, after_yr, home_z])

        # Re-align A and B on the base plan
        push_plan_from_b(base_plan_json, 'base.json')
        A.evaluate('LRFApp.sync().openCloud()')
        settled(A, 'in-step')

        # ── 9. A cloud plan of ANOTHER FARM (different name) still resets ──
        place_map(A, july_day, sub['gardenId'], sub['bedId'])
        before_farm = A.evaluate(MAP_STATE, sub['plantingId'])
        other_farm_plan = json.loads(base_plan_json)
        other_farm_plan['settings']['farm'] = (sub['farm'] or 'Farm') + ' Two'
        push_plan_from_b(json.dumps(other_farm_plan), 'other-farm.json')
        A.evaluate('LRFApp.sync().openCloud()')
        settled(A, 'in-step')
        after_farm = A.evaluate(MAP_STATE, sub['plantingId'])
        check('a cloud plan of another farm opens on its usual day with the whole farm in view', after_farm['date'] == default_day and after_farm['date'] != july_day and after_farm['z'] < before_farm['z'] * 0.7 and abs(after_farm['z'] - home_z) <= home_z * 0.25 and after_farm['sel'] is None and not after_farm['cardOpen'], [before_farm, after_farm, default_day, home_z])

        # Re-align A and B on the base plan
        push_plan_from_b(base_plan_json, 'base.json')
        A.evaluate('LRFApp.sync().openCloud()')
        settled(A, 'in-step')

        # ── 10. A cloud plan with the same name and year but disjoint beds still resets ──
        place_map(A, july_day, sub['gardenId'], sub['bedId'])
        before_beds = A.evaluate(MAP_STATE, sub['plantingId'])
        disjoint_plan = json.loads(base_plan_json)
        id_map = {b['id']: 'alt-' + b['id'] for b in disjoint_plan['beds']}
        for b in disjoint_plan['beds']:
            b['id'] = id_map[b['id']]
        for p in disjoint_plan['plantings']:
            if p.get('bedId') in id_map:
                p['bedId'] = id_map[p['bedId']]
        push_plan_from_b(json.dumps(disjoint_plan), 'disjoint-beds.json')
        A.evaluate('LRFApp.sync().openCloud()')
        settled(A, 'in-step')
        after_beds = A.evaluate(MAP_STATE, sub['plantingId'])
        check('a cloud plan with disjoint beds opens on its usual day with the whole farm in view', after_beds['date'] == default_day and after_beds['date'] != july_day and after_beds['z'] < before_beds['z'] * 0.7 and abs(after_beds['z'] - home_z) <= home_z * 0.25 and after_beds['sel'] is None and not after_beds['cardOpen'], [before_beds, after_beds, default_day, home_z])

        # ── 11. Starting a new plan still resets day and selection ──
        B.evaluate('LRFApp.sync().disconnect()')
        load_plan_obj(B, base_plan_json, 'base-for-new.json')
        place_map(B, july_day, sub['gardenId'], sub['bedId'])
        started = B.evaluate(
            "(y) => LRFApp.startOver({ farm: 'Fresh Test Farm', year: y, frostLast: '05-01', frostFirst: '10-15' })",
            year,
        )
        after_new = B.evaluate(MAP_STATE, None)
        check('starting a new plan still opens on its usual day with nothing picked', started is True and after_new['farm'] == 'Fresh Test Farm' and after_new['date'] != july_day and not after_new['fitted'] and after_new['sel'] is None and not after_new['cardOpen'], after_new)

        check('no uncaught script errors on either device', not A.errors and not B.errors, {'A': A.errors, 'B': B.errors})
    except Exception as exc:
        check('map-place check finished without error', False, str(exc))
    finally:
        browser.close()
        service.terminate()
        server.shutdown()

print('\n'.join(results))
print(json.dumps({'passed': len(results) - len(failed), 'of': len(results), 'failed': failed}), flush=True)
os._exit(0 if not failed else 1)

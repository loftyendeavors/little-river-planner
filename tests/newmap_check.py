"""The Map built again (#1389), at its own address: python3 -I newmap_check.py <app-dir> <plan.json>
What guards a grower's job, on the made-up farm. The page's answers are held to the engine's, counted here a second way:
  1. it opens on the fullest day of the year outside the growing season, and on today inside it; one press goes to today and one back
  2. every garden with a bed in use stands on it, none over another, and every bed has its place in its garden
  3. on days through the year each bed is told as growing, picked, open or at rest as the engine has it, and the counts on the keys are theirs
  4. each question changes what the beds say, the day stays; the Timeline has the same day
  5. no garden's name lies over another's or is cut under a card, at three widths
  6. Towers and Crates off take their card with them; a farm with no bed says so and leads to Edit layout
No picture is compared and no wording is checked.
"""
import asyncio, functools, http.server, json, sys, threading
from playwright.async_api import async_playwright
APP, PLAN = sys.argv[1:3]
results = []
def check(name, ok, detail=None): results.append({'name': name, 'ok': bool(ok), 'detail': None if ok else detail})
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
def clock(day): return "{const D=Date,at=+new D('%sT12:00:00'),t0=performance.now();globalThis.Date=class extends D{constructor(...a){a.length?super(...a):super(at+performance.now()-t0)}static now(){return at+performance.now()-t0}}}" % day
NAMES = """() => { const v = LRFMapPage.view(), out = [], boxes = [...v.names.values()].filter(n => n.text).map(n => { const q = v.screen(n.g.sheet); return { t: n.text, x: q[0] + 1, y: q[1] - 23, w: n.w, h: 16, q }; });
  boxes.forEach((a, i) => boxes.forEach((b, j) => { if (i === j) return; if (i < j && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) out.push(a.t + ' over ' + b.t);
    if (a.x < b.q[0] + b.q[2] && b.q[0] < a.x + a.w && a.y + 3 < b.q[1] + b.q[3] && b.q[1] < a.y + a.h - 3) out.push(a.t + ' under the card of ' + b.t); })); return out; }"""
# a bed's state on a day the long way round: from the engine's own list of what stands there, and the planner's openings
STATES = """days => { const v = LRFMapPage.view(), say = LRFMapPage.say(), eng = LRFApp.state.engine, E = LRFEngine, Y = LRFBedYear.of(eng), bad = [];
  for (const d of days) { const date = say.dateOf[d]; let open = 0, week = 0;
    for (const g of LRFMapPage.lay().gardens.filter(g => g.kind === 'beds')) for (const b of say.garden(g, d, 'name').spec.beds) {
      const here = eng.cropsAt(b.id, date), picked = here.some(x => eng.pickWindows(x.planting).some(([a, z]) => a <= date && date <= z)), want = here.length ? 'crop' : Y.on(b.id, date).open ? 'open' : 'rest';
      if (b.state !== want || b.parts.length !== here.length || b.parts.some(p => p.pick) !== picked) bad.push([b.id, d, b.state, want]);
      open += want === 'open'; week += !!Y.week(b.id, date); }
    v.setDay(d); const n = [...document.querySelectorAll('.np-map .np-head .np-key small')].map(e => +e.textContent);
    if (n[0] !== week || n[1] !== open) bad.push(['keys', d, n, week, open]); }
  return bad.slice(0, 5); }"""
FULLEST = """() => { const eng = LRFApp.state.engine, E = LRFEngine, say = LRFMapPage.say(); let best = [-1, -1, 0];
  for (let d = 0; d < say.days; d++) { const date = say.dateOf[d]; let ft = 0, picking = 0;
    for (const b of say.beds) { const here = eng.cropsAt(b.id, date); if (!here.length) continue; if (eng.isSoilBed(b.bed)) ft += Math.min(eng.capOf(b.bed), here.reduce((n, x) => n + eng.calc(x.planting).len, 0));
      if (here.some(x => eng.pickWindows(x.planting).some(([a, z]) => a <= date && date <= z))) picking++; }
    if (ft > best[0] + 1e-6 || (Math.abs(ft - best[0]) <= 1e-6 && picking > best[1])) best = [ft, picking, d]; }
  return best[2]; }"""
PLACES = """() => { const lay = LRFMapPage.lay(), eng = LRFApp.state.engine, plan = LRFApp.state.plan, shows = LRFApp.shows(eng), bad = [], on = new Set(lay.gardens.flatMap(g => g.ids));
  for (const g of plan.gardens) if (g.active !== false && shows.garden(g) && plan.beds.some(b => b.gardenId === g.id && b.active !== false && !eng.isRack(b) && shows.bed(b)) !== on.has(g.id)) bad.push(g.name);
  lay.gardens.forEach((a, i) => { const s = a.sheet; for (const b of a.beds) { const q = b.q; if (q[0] < s[0] || q[1] < s[1] || q[0] + q[2] > s[0] + s[2] + .01 || q[1] + q[3] > s[1] + s[3] + .01) bad.push(b.id + ' outside'); if (a.beds.some(c => c !== b && c.q[0] < q[0] + q[2] - .01 && q[0] < c.q[0] + c.q[2] - .01 && c.q[1] < q[1] + q[3] - .01 && q[1] < c.q[1] + c.q[3] - .01)) bad.push(b.id + ' over another'); }
    lay.gardens.slice(i + 1).forEach(b => { const t = b.sheet; if (s[0] < t[0] + t[2] && t[0] < s[0] + s[2] && s[1] < t[1] + t[3] && t[1] < s[1] + s[3]) bad.push(a.name + ' over ' + b.name); }); });
  return bad.slice(0, 5); }"""
async def main():
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=APP)); threading.Thread(target=server.serve_forever, daemon=True).start()
    base, plan = f'http://127.0.0.1:{server.server_port}/', json.load(open(PLAN))
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        async def page(day, data, w=1707, h=842):
            c = await b.new_context(viewport={'width': w, 'height': h}, service_workers='block'); g = await c.new_page(); g.errors = []
            await g.add_init_script(clock(day)); g.on('pageerror', lambda e: g.errors.append(str(e))); await g.goto(base + '#new-map'); await g.wait_for_function('window.LRFApp && LRFApp.state.ready')
            await g.evaluate("t => LRFApp.importBackup(new File([t], 'plan.json'), { exact: true, asked: true })", json.dumps(data))
            await g.wait_for_function("n => { const l = LRFMapPage.lay(), q = document.querySelector('#mapPage'); return LRFApp.state.plan.beds.length === n && l && LRFMapPage.say() && (l.gardens.length ? q.hasAttribute('data-ready') && LRFMapPage.studio().idle() : q.hasAttribute('data-none')); }", arg=len(data['beds'])); await g.wait_for_timeout(400)
            return g
        year = plan['settings']['year']; g = await page(f'{year - 1}-12-25', plan); day = 'LRFMapPage.view().day'
        full = await g.evaluate(FULLEST); check('out of season it opens on the fullest day', await g.evaluate(day) == full, [await g.evaluate(day), full])
        check('the farm is fitted to the page it stands on', await g.evaluate('LRFMapPage.view().h === LRFMapPage.view().host.clientHeight'))
        jump = g.locator('.np-day ~ .np-key').nth(1); await jump.click(); a = await g.evaluate(day); await jump.click(); check('one press goes to the first day of the plan, before its year, and one back', a == 0 and await g.evaluate(day) == full, [a, await g.evaluate(day)])
        bad = await g.evaluate(PLACES); check('every garden stands on the Map, none over another, every bed in its garden', not bad, bad)
        bad = await g.evaluate(STATES, [15, 110, 140, 175, 204, 240, 275, 310, 350]); check('every bed is told as the engine has it, and the keys count them', not bad, bad)
        await g.evaluate('LRFMapPage.view().setDay(200)'); keys = {}
        for n in '12345':
            await g.keyboard.press(n); await g.wait_for_timeout(120); keys[n] = await g.evaluate("(() => { const v = LRFMapPage.view(); return JSON.stringify([...v.gardens.values()].map(G => G.stands)) + v.day; })()")
        check('five questions, five answers, on the same day', len(set(keys.values())) == 5 and all(v.endswith('200') for v in keys.values()), {k: v[-3:] for k, v in keys.items()})
        late = []
        for gap in (30, 100, 200):
            late.append(await g.evaluate("async gap => { const w = ms => new Promise(r => setTimeout(r, ms)), v = LRFMapPage.view(), old = () => [...v.gardens.values()].filter(G => G.shown !== G.stands).length; LRFMapPage.setAsk('date'); await w(gap); LRFMapPage.setAsk('money'); await w(1800); const a = old(); LRFMapPage.setAsk('name'); await w(gap); v.setDay(150); await w(1800); const b = old(); v.setDay(200); await w(400); return a + b; }", gap))
        check('a second question or day pressed in a hurry: no garden keeps an answer to the first', not any(late), late)
        await g.keyboard.press('ArrowRight'); await g.wait_for_timeout(100); check('a day on is the planner’s day too', await g.evaluate("LRFEngine.d2s(LRFApp.state.date) === LRFEngine.d2s(LRFMapPage.say().dateOf[201])"))
        await g.keyboard.press('1')
        for w, h in ((1280, 720), (1707, 842), (3440, 1440)):
            await g.set_viewport_size({'width': w, 'height': h}); await g.wait_for_timeout(500); bad = await g.evaluate(NAMES); check(f'no name over another or under a card, {w} wide', not bad, bad[:4])
        check('no error', not g.errors, g.errors[:3]); await g.context.close()
        g = await page(f'{year}-06-20', plan); check('in season it opens on today', await g.evaluate("LRFEngine.d2s(LRFMapPage.say().dateOf[LRFMapPage.view().day])") == f'{year}-06-20'); await g.context.close()
        off = json.loads(json.dumps(plan)); off['settings']['features'] = {**(off['settings'].get('features') or {}), 'towers': False, 'crates': False}
        g = await page(f'{year}-06-20', off); kinds = await g.evaluate('[...new Set(LRFMapPage.lay().gardens.map(g => g.kind))]'); bad = await g.evaluate(PLACES); check('Towers and Crates off: their cards are gone and the rest stands', kinds == ['beds'] and not bad and not g.errors, [kinds, bad, g.errors[:2]]); await g.context.close()
        bare = json.loads(json.dumps(plan)); bare['beds'] = [x for x in bare['beds'] if x.get('liveTrayPool')]; bare['plantings'] = []
        g = await page(f'{year}-06-20', bare); await g.locator('.np-none .np-key').click(); await g.wait_for_timeout(500); check('a farm with no bed leads to Edit layout', await g.evaluate("LRFApp.state.view === 'map' && 'layout' in document.body.dataset") and not g.errors, g.errors[:2])
        await b.close()
    failed = [r for r in results if not r['ok']]
    print(json.dumps({'passed': len(results) - len(failed), 'of': len(results), 'failed': [r['name'] for r in failed], 'details': failed}, ensure_ascii=False))
asyncio.run(main())

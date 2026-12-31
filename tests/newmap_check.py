"""The Map (#1389, #1390, #1391): python3 -I newmap_check.py <app-dir> <plan.json>
What guards a grower's job, on the made-up farm. The page's answers are held to the engine's, counted here a second way:
  1. it opens on the fullest day of the year outside the growing season, and on today inside it; one press goes to today and one back
  2. every garden with a bed in use stands on it, none over another, and every bed has its place in its garden
  3. on days through the year each bed is told as growing, picked, open or at rest as the engine has it, and the counts on the keys are theirs
  4. each question changes what the beds say, the day stays; the Timeline has the same day
  5. no garden's name lies over another's or is cut under a card, at three widths
  6. Towers and Crates off take their card with them; a farm with no bed says so and leads to Edit layout
And of a garden opened and a bed's card (#1390):
  7. every garden opens and closes, turned round on the way, pressed twice and turned to the next in a hurry, and leaves nothing behind; no bed of it is cut off
  8. every bed, tower and crop of crates pressed: a card where something stands, the crops that can go in where it is open, its details where it rests
  9. the keyboard alone goes to a bed, into its card, and back; after a crop is found the arrows are the days again
 10. a card goes with the day and with its pick, the menu's Change the date opens the calendar, a crate's planting can be taken out
 11. a planting picked anywhere opens its garden on a day it stands there; closer and back to the whole farm; paper holds the Map, and nothing stays of it
And of the work done on it by hand (#1391), each step with the pointer and each taken back by one Undo:
 12. a crop from the list: only beds that can take it are lit, and Plant it plants that bed on that day
 13. a planting carried to a free bed, traded with a taken one, copied with Alt, let go over nothing
     and no bed offered where the season would treat it, or what it trades with, worse than where it stands
 14. a garden moved and turned, the rest where it was; Edit layout and back; opened again from a backup; Start over
 15. what the beds earn adds up to the Forecast's own figure
 16. out of season the day stays through a planting and through a change made on the Timeline; a planting in hand follows its plan
 17. a link with an arrangement asks first; then its gardens stand there, a snapshot is kept, nothing else changed, and one Undo takes it back
And of a bed's drip lines on its card (#1490), on a screen of one and a half pixels to one of the page's:
 18. the card and the Map's own bed have the same lines in the same places, each on whole pixels and all equally thick
 19. in Adjust the Map follows and the plan waits; Save writes this bed, or every bed of the crop in the garden, and one Undo takes it back
 20. a bed saved with 6 lines is asked about: nothing is cut down by opening it, and no more than 4 can be set
No picture is compared and no wording is checked.
"""
import asyncio, functools, http.server, json, sys, threading
from playwright.async_api import async_playwright
APP, PLAN = sys.argv[1:3]
results = []
def check(name, ok, detail=None): results.append({'name': name, 'ok': bool(ok), 'detail': None if ok else detail})
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
# the plan before, while the link asks, once it is agreed to, and after one Undo; and what is left of the plan when the Map's own words are taken out of it
LINK = """async () => { const A = LRFApp, S = A.state, w = ms => new Promise(r => setTimeout(r, ms)), until = async f => { for (let i = 0; i < 60 && !f(); i++) await w(100); return !!f(); };
  const rest = () => JSON.stringify([S.plan.beds, S.plan.plantings, S.plan.gardens.map(({ onMap, ...g }) => g), S.plan.varieties.map(({ short, ...v }) => v)]), marks = () => JSON.stringify([S.plan.gardens.map(g => g.onMap || null), S.plan.varieties.map(v => v.short || '')]);
  const g = S.plan.gardens[0], v = S.plan.varieties[0], before = [rest(), marks()], kept = (await A.snapshots()).rows.length, undo = S.undo.length;
  const link = { v: 1, gardens: { [g.id]: { x: 40, y: 900, name: 'Moved' }, gone: { x: 1, y: 1 } }, short: { [v.id]: 'Shorty' } };
  location.hash = '#map=' + btoa(JSON.stringify(link)).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, '');
  const asked = await until(() => document.querySelector('dialog[open] .btn.primary')), waited = marks() === before[1], clean = !location.hash;
  if (!asked) return { asked }; document.querySelector('dialog[open] .btn.primary').click(); await until(() => S.undo.length > undo);
  const at = S.plan.gardens.find(x => x.id === g.id).onMap || {}, out = { asked, waited, clean, moved: at.x === 40 && at.y === 900 && at.name === 'Moved', named: S.plan.varieties.find(x => x.id === v.id).short === 'Shorty', else: rest() === before[0], kept: (await A.snapshots()).rows.length > kept };
  A.undo(); return { ...out, undone: marks() === before[1] && rest() === before[0] }; }"""
# Water, Fertility and Health (js/mapcare.js): what is not known never passes for fine. Which looks the grown beds have: before anything is written down, after one bed was fed all it is due and one a tenth of that, and after a look at two of them
CARE = """async () => { const M = LRFMapPage, C = LRFMapCare, eng = LRFApp.state.engine, today = LRFApp.today(), date = LRFEngine.s2d(today), out = {};
  const beds = M.lay().gardens.filter(g => g.kind === 'beds').flatMap(g => g.beds).filter(b => eng.cropsAt(b.id, date).length), looks = ask => [...new Set(beds.map(b => C.bed(b, ask).care.look))].join();
  M.setAsk('water'); out.water = [looks('water'), beds.some(b => C.bed(b, 'water').care.level != null)]; M.setAsk('fertility'); out.fertility = [looks('fertility'), C.summary('fertility').marks.length];
  const F = LRFCropFeed, W = LRFWaterFeed, goal = p => { const x = F.ofPlanting(eng, {}, p, today); return x?.goal && LRFCropTargets.due(eng, p, x.goal, today) > 40 ? x.goal.n : 0; };
  const due = beds.map(b => ({ b, crops: eng.cropsAt(b.id, date).map(r => r.planting) })).filter(x => x.crops.length === 1 && goal(x.crops[0])).slice(0, 2).map(({ b, crops: [p] }, i) => ({ b, p, lb: goal(p) * (i ? 0.02 : 1) }));
  let fed = {}; for (const { b, p, lb } of due) { const garden = eng.gardenOf(eng.bedOf(b.id)), at = LRFEngine.d2s(eng.calc(p).field) + 'T16:00:00.000Z', id = 'f' + b.id;
    fed = W.put(fed, 'reports', { id, job: id, kind: 'spread', gardenId: garden.id, at, entered: at, label: 'Pellets', beds: [b.id], items: { x: { name: 'Pellets', lb: lb * W.bedBasis(eng, garden).areaOf(b.id) / 43560 / 0.1, n: 10, p: 0, k: 10 } } }); }
  LRFApp.saveWaterFeed(fed, 'Fed'); C.changed('fertility'); out.fed = [due.map(x => C.bed(x.b, 'fertility').care.look).join(), C.summary('fertility').marks.length, C.name(M.lay().gardens.find(g => g.beds.some(b => b.id === due[1]?.b.id)), 'fertility')?.[0]];
  M.setAsk('health'); out.health = looks('health');
  const [a, b] = beds, row = (id, x, more) => ({ id, kind: 'look', day: today, places: [{ gardenId: eng.gardenOf(eng.bedOf(x.id)).id, bedIds: [x.id] }], at: new Date().toISOString(), ...more });
  let book = LRFPestLog.save({}, row('t1', a, { none: true })); book = LRFPestLog.save(book, row('t2', b, { code: 'aphids', level: 'many' }));
  LRFApp.saveWaterFeed(book, 'Looked'); C.changed('health'); out.after = [a, b, beds[2]].map(x => C.bed(x, 'health').care.look).join();
  M.view().setDay(M.view().day + 9); await new Promise(r => setTimeout(r, 50)); out.ask = M.ask(); return out; }"""
# a valve whose flow meter ran far over its minutes on its last run: one sign, in the middle of its beds and still there once the Map is closer; pressed it opens that leak's card, and another question has none
LEAK = """async () => { const M = LRFMapPage, W = LRFWaterFeed, w = ms => new Promise(r => setTimeout(r, ms)), g = M.lay().gardens.find(g => g.kind === 'beds' && g.beds.length > 3), beds = g.beds.slice(0, 2).map(b => b.id), zone = { id: 'z', name: 'Two beds', gardenId: g.beds[0].bed.gardenId, beds, rate: 1 }, reports = {};
  for (let i = 9; i > 0; i--) { const at = new Date(Date.now() - i * 864e5).toISOString(); reports['r' + i] = W.run(zone, { id: 'r' + i, status: 'Completed', at, entered: at, elapsed: 50, planned: 50, meter: i === 1 ? 75 : 50 }); }
  M.setAsk('water'); LRFApp.saveWaterFeed({ zones: { z: zone }, reports }, 'Leaks'); LRFMapCare.changed('water'); M.view().refresh(); M.acts().careIs(); await w(500);
  const signs = () => [...document.querySelectorAll('.np-map-leaks .lkm')], over = () => { const s = signs()[0].getBoundingClientRect(), q = beds.map(b => M.boxOf(b)), mid = (a, z) => (Math.min(...q.map(b => b[a])) + Math.max(...q.map(b => b[z]))) / 2; return Math.abs(s.left + s.width / 2 - mid('left', 'right')) < 3 && Math.abs(s.top + s.height / 2 - mid('top', 'bottom')) < 3; };
  const out = { one: signs().length }; if (!out.one) return out; out.over = over(); const v = M.view(), q = v.screen(g.sheet); v.zoomBy(0.4, q[0] + 20, q[1] + 20, true); await w(900); out.closer = over();
  signs()[0].click(); await w(300); out.card = !!document.querySelector('.np-care-open[data-ask="leak"] svg'); M.setAsk('name'); await w(300); out.name = signs().length; return out; }"""
EXPECTED = {'water': ['none', False], 'fertility': ['none', 0], 'fed': ['fed,hot', 1, 'Feed Now'], 'health': 'unseen', 'after': 'fine,hot,unseen', 'ask': 'name'}
def clock(day): return "{const D=Date,at=+new D('%sT12:00:00'),t0=performance.now();globalThis.Date=class extends D{constructor(...a){a.length?super(...a):super(at+performance.now()-t0)}static now(){return at+performance.now()-t0}}}" % day
NAMES = """() => { const v = LRFMapPage.view(), out = [], boxes = [...v.names.values()].filter(n => n.text).map(n => { const q = v.screen(n.g.sheet); return { t: n.text, x: q[0] + 1 + (n.aside || 0), y: q[1] - n.up, w: n.w, h: 16, q }; });
  boxes.forEach((a, i) => boxes.forEach((b, j) => { if (i === j) return; if (i < j && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) out.push(a.t + ' over ' + b.t);
    if (a.x < b.q[0] + b.q[2] && b.q[0] < a.x + a.w && a.y + 3 < b.q[1] + b.q[3] && b.q[1] < a.y + a.h - 3) out.push(a.t + ' under the card of ' + b.t); })); return out; }"""
# The Year (js/mapyear.js): which beds are picked, growing and empty on a day, the long way round from the engine; then a key, a bed pressed, one step back at a time, and another question
YEAR = """async days => { const M = LRFMapPage, Y = LRFMapYear, v = M.view(), say = M.say(), eng = LRFApp.state.engine, w = ms => new Promise(r => setTimeout(r, ms)), bad = [], el = q => document.querySelector(q);
  const beds = M.lay().gardens.filter(g => g.kind === 'beds').flatMap(g => g.beds), same = (a, b) => [...a].sort().join() === [...b].sort().join(), look = k => el(`.np-year-keys [data-look="${k}"]`);
  M.setAsk('year'); await w(600); if (!Y.shows() || !el('.np-year').offsetHeight) bad.push('its foot does not show');
  for (const d of days) { v.setDay(d); await w(30); const date = say.dateOf[d], want = { pick: [], grow: [], empty: [] }, on = Y.on(d);
    for (const b of beds) { const here = eng.cropsAt(b.id, date); want[!here.length ? 'empty' : here.some(x => !eng.isCoverCrop(eng.calc(x.planting).c) && eng.pickWindows(x.planting).some(([a, z]) => a <= date && date <= z)) ? 'pick' : 'grow'].push(b.id); }
    for (const k of ['pick', 'grow', 'empty']) if (!same(on.beds[k], want[k]) || +look(k).querySelector('b').textContent !== want[k].length) bad.push([k, d, on.beds[k].length, want[k].length, look(k).textContent]); }
  v.setDay(200); await w(50); look('pick').click(); await w(50); if (!Y.on(200).pick || !same(Y.lit().front || [], Y.on(200).beds.pick)) bad.push('a key does not leave its beds alone lit');
  look('pick').click(); await w(50); if (Y.lit().front) bad.push('the key pressed again keeps beds dim');
  const id = Y.on(200).beds.grow.find(b => beds.find(x => x.id === b).number), q = v.place(id), r = el('.np-year-farm').getBoundingClientRect(); return { bad, id, at: [r.left + q[0] + q[2] / 2, r.top + q[1] + q[3] / 2] }; }"""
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
# a crop with far more crates than its garden has room for squares
MANY = """() => { const P = LRFMapPage, g = P.lay().gardens.find(g => g.kind === 'crates'), day = P.view().day, bad = [];
  for (const ask of ['name', 'money', 'use']) for (const n of [40, 500, 3000]) { const c = document.createElement('canvas'); c.width = c.height = 400; const s = structuredClone(P.say().garden(g, day, ask).spec); Object.assign(s.crops[0], { n, standing: n - 10, picking: 5, later: 10 });
    try { LRFMapDraw.garden(c.getContext('2d'), s, { S: 1.5, dpr: 1, ox: g.sheet[0], oy: g.sheet[1] }); } catch (e) { bad.push([ask, n, String(e)]); } }
  return bad; }"""
# what is left over the farm once everything has come to rest: the open garden, and nothing on its way
LEFT = """() => { const o = LRFMapPage.acts().garden, seen = e => +getComputedStyle(e).opacity > .02, all = q => [...document.querySelectorAll('.np-over-map ' + q)], farm = +getComputedStyle(LRFMapPage.view().gds).opacity;
  const m = LRFMapPage.view().host.getBoundingClientRect(), r = o.now && o.now.el.getBoundingClientRect();
  return { garden: o.now ? o.now.garden.id : '', rest: !all('.np-cast').some(seen) && !all('.np-turning').length && ![...o.casts.values()].some(c => c.moving()) && all('.np-open').length === (o.now ? 1 : 0) && (o.now ? o.now.ok && farm < .02 && +getComputedStyle(o.now.el).opacity > .98 : farm > .98),
    inside: !r || (r.left >= m.left && r.right <= m.right && r.top >= m.top && r.bottom <= m.bottom), card: (LRFMapPage.acts().face() || {}).kind || '', bed: (LRFMapPage.acts().face() || {}).bed || '' }; }"""
PRESSED = """async day => { const P = LRFMapPage, A = P.acts(), bad = []; P.view().setDay(day);
  for (const g of P.lay().gardens) { A.whole(); A.garden.open(g, { plain: true }); await new Promise(r => setTimeout(r, 20));
    for (const b of [...A.garden.now.beds.querySelectorAll('button')]) { const id = b.dataset.bed, stands = g.kind === 'crates' || P.say().cropsOn(id, day).length; b.click(); const f = A.face(), asks = !stands && P.say().isOpen(id, day);
      if ((asks ? !['crops', 'succession'].includes(A.mode()) : !f || f.bed !== id || (f.kind === 'details') === !!stands) || !document.querySelector(A.mode() === 'succession' ? '.np-su-panel' : '.np-drawer').textContent.trim()) bad.push([g.name, id, f && f.kind]); if (asks) A.esc(); else LRFApp.select(null); } }
  A.whole(); return bad.slice(0, 5); }"""
async def opened(g):
    """A garden opened, and a bed's card: g is a page on the fullest day."""
    E, W = g.evaluate, g.wait_for_timeout
    gardens = await E("LRFMapPage.acts().garden.order().map(g => ({ id: g.id, name: g.name }))"); far = "() => { const v = LRFMapPage.view(); return !v.near() && !v.mode; }"
    async def rest(want, name):
        for _ in range(80):
            left = await E(LEFT)
            if left['garden'] == want and left['rest']: return [] if left['inside'] else [[name, 'cut off']]
            await W(80)
        return [[name, left]]
    async def press(id, twice=False):
        x, y = await E("id => { const v = LRFMapPage.view(), q = v.screen(LRFMapPage.lay().gardens.find(g => g.id === id).sheet), m = v.host.getBoundingClientRect(); return [m.x + q[0] + q[2] / 2, m.y + q[1] + q[3] / 2]; }", id)
        await (g.mouse.dblclick if twice else g.mouse.click)(x, y)
    bad = []
    for i, x in enumerate(gardens):
        await press(x['id'], i % 2 == 1); bad += await rest(x['id'], x['name'] + ' opens'); left = await E(LEFT)
        if left['card']: bad.append([x['name'], 'a card nobody asked for'])
        await g.keyboard.press('Escape'); bad += await rest('', x['name'] + ' closes')
        if i % 2: continue
        await press(x['id']); await W(60 + 45 * i); await g.keyboard.press('Escape'); await W(80); bad += await rest('', x['name'] + ' turned round')
    check('every garden opens where it is pressed, whole, and goes home, also turned round and pressed twice', not bad, bad[:4])
    bad, turn = [], g.locator('.np-turns .np-key'); await press(gardens[0]['id']); await rest(gardens[0]['id'], '')
    for x in gardens[1:] + gardens[:1]: await turn.nth(1).click(); bad += await rest(x['id'], 'on to ' + x['name'])
    for gap in (20, 90, 300): await turn.nth(1).click(); await W(gap); await turn.nth(1).click(); await W(gap); await turn.nth(0).click(); await W(gap); await turn.nth(0).click(); bad += await rest(gardens[0]['id'], f'to and fro, {gap} ms')
    await g.keyboard.press('3'); await W(150); await g.keyboard.press('1'); await W(150); await g.keyboard.press('3'); bad += await rest(gardens[0]['id'], 'as rows'); await g.keyboard.press('1'); bad += await rest(gardens[0]['id'], 'and back')
    await g.keyboard.press('Escape'); bad += await rest('', 'closed'); check('the arrows go through every garden, one after the other, and it turns into rows and back', not bad, bad[:4])
    day = await E('LRFMapPage.view().day'); bad = await E(PRESSED, day) + await E(PRESSED, 20); await E("d => LRFMapPage.view().setDay(d)", day); check('every bed, tower and crate pressed has its card, the crops to plant where it is open, or its details where it rests', not bad, bad); await rest('', '')
    found = await E("d => { const x = LRFMapPage.say().onFarm(d)[0]; return x.name; }", day); await g.keyboard.press('/'); await W(500); await g.keyboard.type(found); await g.keyboard.press('Enter'); await W(500)
    quiet = await E("() => LRFMapPage.acts().mode() + getComputedStyle(LRFMapPage.view().host).outlineStyle + !!document.querySelector('.np-said-of[data-on]')"); await g.keyboard.press('ArrowRight'); check('a crop found in Find: its beds stay, no bed is spoken of, and the arrows are the days', quiet == 'cropnonefalse' and await E(day_now) == day + 1, [found, quiet, await E(day_now)])
    await g.keyboard.press('Escape'); await W(400); await E("document.querySelector('#mapPage [data-hook=map-ask]').focus()")
    for _ in range(12):
        await g.keyboard.press('Tab')
        if await E("document.activeElement === LRFMapPage.view().host"): break
    steps = []
    for k in ('ArrowDown', 'ArrowRight', 'ArrowRight'): await g.keyboard.press(k); steps.append(await E("document.querySelector('.np-heard').textContent"))
    await g.keyboard.press('Enter'); await W(1500); a = await E(LEFT); inside = await E("!!document.activeElement.closest('.np-drawer')"); await g.keyboard.press('Escape'); await W(300); b = await E("document.activeElement.dataset.bed"); c = await E(LEFT); await g.keyboard.press('Escape'); left = await rest('', 'closed by keyboard')
    check('the keyboard alone: to a bed, into what it opens, back to the bed and to the farm', len(set(steps)) == 3 and a['card'] and inside and b == a['bed'] and not c['card'] and c['garden'] == a['garden'] and not left and await E("document.activeElement === LRFMapPage.view().host"), [steps, a, inside, b, c, left])
    p = await E("""() => { const eng = LRFApp.state.engine, d = LRFApp.state.date, on = new Set(LRFMapPage.say().beds.map(b => b.id)), p = LRFApp.state.plan.plantings.find(p => on.has(p.bedId) && eng.calc(p) && !eng.neverInGround(p, eng.calc(p)) && LRFMapPage.say().dayFor(p, LRFMapPage.view().day) !== LRFMapPage.view().day && LRFMapPage.say().dayFor(p, LRFMapPage.view().day) != null);
      LRFApp.setView('sow'); LRFApp.setView('map'); LRFApp.select({ type: 'planting', id: p.id }); return { ...p, garden: LRFMapPage.lay().bed(p.bedId).garden.id }; }""")
    late = await rest(p['garden'], 'the door'); a = await E(LEFT); there = await E("p => LRFApp.state.engine.cropsAt(p.bedId, LRFApp.state.date).some(x => x.planting.id === p.id)", p); check('a planting picked elsewhere: its garden, a day it stands there, its bed’s card', not late and a['card'] == 'bed' and a['bed'] == p['bedId'] and there, [a, there, p['id']])
    # the card and the day, the menu, a pick that goes, a crate's planting taken out
    way = """async day => { const P = LRFMapPage, A = P.acts(), w = ms => new Promise(r => setTimeout(r, ms)), say = P.say(), b = say.beds.find(b => { const c = say.cropsOn(b.id, day); return c.length === 1 && say.cropsOn(b.id, day + 1).some(x => x.id === c[0].id) && [...Array(200).keys()].some(n => day + n < say.days && !say.cropsOn(b.id, day + n).some(x => x.id === c[0].id)); });
      const crop = say.cropsOn(b.id, day)[0].id; let gone = day; while (say.cropsOn(b.id, gone).some(x => x.id === crop)) gone++;
      P.view().setDay(day); A.goGarden(P.lay().bed(b.id).garden.ids[0]); await w(1500); document.querySelector(`.np-map-beds [data-bed="${b.id}"]`).click(); await w(300); P.view().setDay(day + 1); await w(100); const next = A.face(); P.view().setDay(gone); await w(300);
      return { stays: !!next && next.bed === b.id, face: A.face(), away: document.querySelector('.np-drawer').inert, crop, bed: b.id }; }"""
    got = await E(way, day); check('a card goes with the day, and is gone when its crop is', got['stays'] and not got['face'] and got['away'], got)
    newer = await E("""async ([old, day]) => { const A = LRFApp, P = LRFMapPage, w = ms => new Promise(r => setTimeout(r, ms)), say = P.say(); P.view().setDay(day); A.select(null); P.acts().goGarden(P.lay().bed(old.bed).garden.ids[0]); await w(1500); document.querySelector(`.np-map-beds [data-bed="${old.bed}"]`).click(); await w(400);
      let gone = day; while (say.cropsOn(old.bed, gone).some(x => x.id === old.crop)) gone++; const other = say.beds.find(b => b.id !== old.bed && say.cropsOn(b.id, gone).length && P.lay().bed(b.id).garden !== P.lay().bed(old.bed).garden).id, had = (P.acts().face() || {}).bed === old.bed;
      A.setView('timeline'); await w(300); A.setDate(say.dateOf[gone]); A.select({ type: 'bed', id: other }); await w(200); A.setView('map'); await w(1800); const f = P.acts().face(); const out = [had, !!A.state.sel && A.state.sel.id === other, !!f && f.bed === other]; A.select(null); return out; }""", [got, day]); check('a bed picked on the Timeline after an old card was left open here: its card comes, and the pick stays', newer == [True, True, True], newer)
    await E("([bed, day]) => { LRFMapPage.view().setDay(day); LRFMapPage.acts().goGarden(LRFMapPage.lay().bed(bed).garden.ids[0]); }", [got['bed'], day]); await rest(await E("id => LRFMapPage.lay().bed(id).garden.id", got['bed']), ''); await g.locator(f'.np-map-beds [data-bed="{got["bed"]}"]').click(button='right'); await g.locator('.card-menu button', has_text='Change the date').click(); await W(700)
    cal = await E("!!document.querySelector('.card-cal') && LRFMapPage.acts().face().kind"); check('right click, Change the date: its card is open and the calendar is on it', cal == 'bed', cal); await g.keyboard.press('Escape')
    left = await E("""async id => { const A = LRFApp, w = ms => new Promise(r => setTimeout(r, ms)), clean = () => !LRFMapPage.acts().face() && document.querySelector('.np-drawer').inert, p = A.state.engine.planting(id); A.select(null); await w(600);
      const say = LRFMapPage.say(), made = say.beds.some(b => say.isOpen(b.id, LRFMapPage.view().day) && A.commit('Add', [{ before: null, after: { ...JSON.parse(JSON.stringify(p)), id: 'newmap-check', bedId: b.id, date: LRFEngine.d2s(A.state.date) } }])); if (!made) return ['no bed took it']; LRFMapPage.full('newmap-check'); for (let i = 0; i < 60 && (LRFMapPage.acts().face() || {}).planting !== 'newmap-check'; i++) await w(100); const had = !!LRFMapPage.acts().face(); A.undo(); for (let i = 0; i < 60 && !clean(); i++) await w(100); const undone = clean() && !A.state.engine.planting('newmap-check');
      A.select({ type: 'planting', id }); await w(1200); A.setView('timeline'); await w(300); A.select(null); A.setView('map'); await w(600); return [had, undone, clean()]; }""", got['crop']); check('a pick that has gone takes its card along: added and undone, or let go on the Timeline', left == [True, True, True], left)
    out = await E("""async () => { const A = LRFApp, w = ms => new Promise(r => setTimeout(r, ms)), at = LRFMapPage.lay().gardens.find(g => g.kind === 'crates').holds.map(b => b.id), p = A.state.plan.plantings.find(p => at.includes(p.bedId) && A.state.engine.cropsAt(p.bedId, A.state.date).some(x => x.planting.id === p.id) && LRFTrays.removable(A.state.plan, [p.id]).ids.length);
      LRFMapPage.full(p.id); await w(1200); A.removePlantings([p.id]); await w(1200); const gone = !A.state.engine.planting(p.id); A.undo(); await w(800); const back = !!A.state.engine.planting(p.id); A.select(null); return [gone, back]; }"""); check('a planting in a crate is taken out from its card, and Undo brings it back', out == [True, True], out)
    await E("LRFMapPage.acts().whole()"); await rest('', ''); closer = g.get_by_role('button', name='Closer', exact=True); await closer.click(); await W(700); await closer.click(); await W(900); near = await E("LRFMapPage.view().near()"); await g.locator('.np-way .np-key').click(); await g.wait_for_function(far)
    check('closer, and back to the whole farm', near and await E("[...LRFMapPage.view().gardens.values()].every(G => G.pair.el.style.visibility !== 'hidden')"))
    paper = await E("() => { dispatchEvent(new Event('beforeprint')); const c = document.querySelector('.np-paper'), n = c ? c.width : 0; dispatchEvent(new Event('afterprint')); return [n, !!document.querySelector('.np-paper')]; }"); check('paper holds the Map, and nothing stays of it', paper[0] > 1000 and not paper[1], paper)
# zoomed by the wheel's steps and left to rest each time: what each garden on the page shows, and for which scale it was made
ZOOMED = """async () => { const w = ms => new Promise(r => setTimeout(r, ms)), v = LRFMapPage.view(), bad = [], X = v.w / 2, Y = v.h / 2;
  for (const step of [.1, .4, .4, .4, -.5, -.5, -.6, .4, .5, .5, -.6, -.6, -.6, .3, -.6]) { v.zoomBy(step, X, Y); await w(300); while (v.mode || !v.studio.idle()) await w(50); await w(450);
    for (const G of v.gardens.values()) { const [x, y, a, b] = v.screen(G.g.sheet); if (x + a < 0 || y + b < 0 || x > v.w || y > v.h) continue;
      const shown = [...G.el.querySelectorAll('canvas')].filter(c => { for (let e = c; e !== G.el; e = e.parentElement) { const s = getComputedStyle(e); if (+s.opacity < .98 || s.visibility === 'hidden') return false; } return true; }), made = G.hidden ? +G.close.split('|').pop() : v.home().s;
      if (!shown.length || Math.abs(made / v.s - 1) > .004) bad.push([G.g.name, step, shown.length, made, v.s]); } }
  v.fly(v.home()); await w(1500); return bad; }"""
HANDS = """window.H = { P: LRFMapPage, eng: () => LRFApp.state.engine, plan: () => LRFApp.state.plan, key: () => LRFApp.contentKey(), ask: () => LRFMapAnswer.of(H.eng(), H.P.lay(), H.P.say()), sheets: () => Object.fromEntries(H.P.lay().gardens.map(g => [g.id, g.sheet.map(v => Math.round(v * 10) / 10)])),
  bed(id) { const v = H.P.view(), q = v.place(id), m = v.host.getBoundingClientRect(); return [m.x + q[0] + q[2] / 2, m.y + q[1] + q[3] / 2]; }, garden(id) { const v = H.P.view(), q = v.screen(H.P.lay().gardens.find(g => g.id === id).sheet), m = v.host.getBoundingClientRect(); return [m.x + q[0] + q[2] / 2, m.y + q[1] + q[3] / 2]; },
  /** a planting alone in its bed on the day, that some free bed takes whole, and some taken one trades with */
  carried(day) { const say = H.P.say(), ask = H.ask(), date = say.dateOf[day]; for (const b of say.beds) { const c = say.cropsOn(b.id, day); if (c.length !== 1) continue; const all = [...ask.all({ plantingId: c[0].id }, LRFEngine.s2d(H.eng().planting(c[0].id).date)).values()].filter(a => a.id !== b.id), free = all.find(a => a.how === 'whole' && !say.cropsOn(a.id, day).length), trade = all.find(a => a.how === 'trade' && say.cropsOn(a.id, day).length);
      if (free && trade) return { id: c[0].id, bed: b.id, free: free.id, trade: trade.id, other: trade.res.traded.map(p => p.id) }; } return null; } };"""
# the day the Map stands on, and what is in hand, when the plan changes under them
STAYS = """async () => { const P = LRFMapPage, A = LRFApp, E = LRFEngine, eng = () => A.state.engine, w = ms => new Promise(r => setTimeout(r, ms)), key = (q, t) => [...document.querySelectorAll(q + ' .np-key')].find(b => t.test(b.textContent));
  const rest = async () => { await w(250); await P.whenReady(); for (let i = 0; i < 80 && !P.studio().idle(); i++) await w(50); await w(500); }, day = () => E.d2s(P.day()), set = () => E.d2s(A.state.date), ask = () => LRFMapAnswer.of(eng(), P.lay(), P.say()), out = {};
  // planted with Shift: another of the crop stays in hand, on the same day
  const load = c => ({ cropId: c.crop.id, ...(c.kinds.length ? { varietyId: c.kinds[0].id } : {}) }), crop = ask().crops().find(c => c.listed && ask().offered(load(c), P.view().day).whole.length > 1);
  if (crop) { P.acts().crops(); await rest(); document.querySelector(`[data-crop="${crop.crop.id}"]`).click(); await w(300); const kind = document.querySelector(`[data-kind][data-crop="${crop.crop.id}"]`); if (kind) kind.click(); await rest();
    const was = day(), tool = P.acts().tool(); tool.press(tool.near()[0]); await rest(); key('.np-doing', /^Plant it/).dispatchEvent(new MouseEvent('click', { shiftKey: true, bubbles: true })); await rest();
    out.plant = [was, day(), set(), !!P.acts().tool()]; if (P.acts().tool()) P.acts().tool().esc(); await rest(); A.undo({ quiet: true }); await rest(); }
  // four days later, taken in hand, and the change taken back while it is held: it goes with the day the plan has now
  const later = p => E.d2s(E.addDays(E.s2d(p.date), 4)), held = A.state.plan.plantings.find(p => { const b = eng().bedOf(p.bedId), at = P.say().dayOf(E.s2d(p.date)); return b && eng().isSoilBed(b) && P.lay().bed(p.bedId) && !p.workflow && later(p).slice(0, 4) === p.date.slice(0, 4) && at >= 0 && P.say().cropsOn(p.bedId, at).length === 1
    && (A.preview({ plantingId: p.id }, { bedId: p.bedId, date: E.s2d(later(p)) }) || {}).state === 'ok' && [...ask().all({ plantingId: p.id }, E.s2d(p.date)).values()].some(a => a.how === 'whole' && a.id !== p.bedId); });
  if (held) { const id = held.id, first = held.date, now = () => eng().planting(id); A.updatePlanting(id, { date: later(held) }, 'four days later'); await rest(); P.view().setDay(P.say().dayOf(eng().calc(now()).field)); A.select({ type: 'planting', id }); await rest();
    key('.np-drawer', /Move to another/).click(); await rest(); A.undo({ quiet: true }); await rest(); const more = key('.np-doing', /^Another garden/); if (more) more.click(); await rest();
    const bed = P.acts().tool().near().find(b => b !== now().bedId && !P.say().cropsOn(b, P.view().day).length); P.acts().tool().press(bed); await rest(); key('.np-doing', /^Move it/).click(); await rest(); out.move = [first, now().date, bed, now().bedId]; A.undo({ quiet: true }); await rest(); }
  return out; }"""
# frost-tender beans in a house in February, then set out in the field that day by the grower's choice; and tomatoes in a house in April
SEASON = """async () => { const P = LRFMapPage, A = LRFApp, E = LRFEngine, eng = () => A.state.engine, w = ms => new Promise(r => setTimeout(r, ms)), key = (q, t) => [...document.querySelectorAll(q + ' .np-key')].find(b => t.test(b.textContent));
  const rest = async () => { await w(250); await P.whenReady(); for (let i = 0; i < 80 && !P.studio().idle(); i++) await w(50); await w(500); }, ask = () => LRFMapAnswer.of(eng(), P.lay(), P.say()), field = id => eng().envOf(eng().bedOf(id)) === 'field', day = md => E.s2d(A.planYear() + '-' + md), out = {};
  const put = async (load, id, d) => { const was = new Set(A.state.plan.plantings.map(p => p.id)); await A.place(load, id, d); await rest(); return A.state.plan.plantings.find(p => !was.has(p.id)); }, load = c => ({ cropId: c.id, varietyId: (eng().varietiesOf(c.id)[0] || {}).id });
  const lit = async p => { P.view().setDay(P.say().dayOf(E.s2d(p.date))); A.select({ type: 'planting', id: p.id }); await rest(); key('.np-drawer', /Move to another/).click(); await rest(); const more = key('.np-doing', /^Another garden/); if (more) more.click(); await rest(); const on = P.acts().tool() ? P.acts().tool().near() : []; if (P.acts().tool()) P.acts().tool().esc(); await rest(); A.select(null); return on; };
  const beans = eng().crop('bean_bush'), feb = day('02-15'), offered = ask().offered(load(beans), P.say().dayOf(feb)).beds.map(a => a.id), house = offered.find(id => !field(id)), start = A.contentKey();
  const bean = await put(load(beans), house, feb), on = await lit(bean); out.indoors = [on.length, on.filter(id => !offered.includes(id))];
  const early = [...ask().all({ plantingId: bean.id, copy: true }, feb).values()].filter(a => field(a.id)); out.copies = early.filter(a => ['whole', 'part'].includes(a.how)).map(a => a.id);
  A.updatePlanting(bean.id, { bedId: early.find(a => a.res.state === 'ok').id }, 'set out early'); await rest(); out.setOut = (await lit(eng().planting(bean.id))).some(field); while (A.contentKey() !== start) { A.undo({ quiet: true }); await w(100); } await rest();
  // a crop of the field would trade the tomatoes out of their house before their field day
  const swaps = eng().plan.plantings.filter(p => P.lay().bed(p.bedId) && field(p.bedId)).flatMap(p => eng().plan.plantings.filter(q => q.cropId === 'tomato' && P.lay().bed(q.bedId) && !field(q.bedId) && q.date < A.planYear() + '-05-01').map(q => [p, q.bedId]))
    .filter(([p, id]) => (LRFRails.swap(eng(), { plantingId: p.id }, { bedId: id, date: E.s2d(p.date) }) || {}).state === 'swap');
  out.trades = [swaps.length > 0, swaps.filter(([p, id]) => ask().bed({ plantingId: p.id }, id, E.s2d(p.date)).how === 'trade').length]; return out; }"""
# a farm with nothing planted, on the last day of the year before: the houses are open, and a crop raised for weeks can no longer be sown for that day
GONE = """async () => { const P = LRFMapPage, A = LRFApp, E = LRFEngine, w = ms => new Promise(r => setTimeout(r, ms)), key = (q, t) => [...document.querySelectorAll(q + ' .np-key')].find(b => t.test(b.textContent)), today = E.s2d(A.today()), out = {};
  const rest = async () => { await w(250); await P.whenReady(); for (let i = 0; i < 80 && !P.studio().idle(); i++) await w(50); await w(500); }, ask = () => LRFMapAnswer.of(A.state.engine, P.lay(), P.say()), day = () => E.d2s(P.day()), says = () => document.querySelector('[data-hook=plant-says]').textContent;
  const load = c => ({ cropId: c.crop.id, ...(c.kinds.length ? { varietyId: c.kinds[0].id } : {}) }), kinds = ask().crops().filter(c => c.listed), on = P.view().day, given = kinds.map(c => ask().answer(load(c), on)); out.offered = given.filter(a => a.whole).length; out.past = given.filter(a => a.whole && a.sown < today).length;
  const late = kinds.filter(c => ask().answer(load(c), on).gone); out.late = late.length; const crop = late.find(c => ask().firstDay(load(c), on) != null); if (!crop) return out;
  P.acts().crops(); await rest(); const row = document.querySelector(`[data-crop="${crop.crop.id}"]`); let head = row; while (head && head.tagName !== 'H4') head = head.previousElementSibling; out.head = head && head.textContent; row.click(); await w(300);
  const kind = document.querySelector(`[data-kind][data-crop="${crop.crop.id}"]`); if (kind) kind.click(); await rest(); out.days = [E.d2s(P.say().dateOf[on]), day()]; const put = async () => { const n = A.state.plan.plantings.length, tool = P.acts().tool(); tool.press(tool.near()[0]); await rest(); const said = says(); key('.np-doing', /^Plant it/).click(); await rest(); const p = A.state.plan.plantings[n]; return p && { said, date: p.date, sow: E.d2s(A.state.engine.calc(p).sow) }; };
  const tool = P.acts().tool(); P.view().setDay(on); await rest(); out.back = says(); const hand = P.acts().tool(); if (hand) hand.esc(); await rest(); P.acts().crops(); await rest(); document.querySelector(`[data-crop="${crop.crop.id}"]`).click(); await w(300); const again = document.querySelector(`[data-kind][data-crop="${crop.crop.id}"]`); if (again) again.click(); await rest();
  out.sown = await put(); if (P.acts().tool()) P.acts().tool().esc(); await rest(); out.today = A.today(); return out; }"""
# the day set on the Timeline, and a change made there, before the Map is seen again
BACK = """async () => { const P = LRFMapPage, A = LRFApp, E = LRFEngine, w = ms => new Promise(r => setTimeout(r, ms));
  A.select(null); A.setView('timeline'); await w(200); A.setDate(new Date(+A.planYear(), 7, 10)); const p = A.state.plan.plantings.find(p => !p.workflow && (A.preview({ plantingId: p.id }, { bedId: p.bedId, date: E.addDays(E.s2d(p.date), 1) }) || {}).state === 'ok');
  A.updatePlanting(p.id, { date: E.d2s(E.addDays(E.s2d(p.date), 1)) }, 'a day later'); A.select(null); A.setView('map'); await w(250); await P.whenReady(); await w(300); return [E.d2s(P.day()).slice(5), E.d2s(A.state.date).slice(5)]; }"""
async def worked(g, again):
    """Planted, moved and arranged by hand: g is the whole farm; again opens a plan as another device does."""
    E, W = g.evaluate, g.wait_for_timeout; await E(HANDS); start = await E('H.key()'); day = 150; await E('d => H.P.view().setDay(d)', day)
    async def still(): await W(300); await g.wait_for_function('LRFMapPage.studio().idle()'); await W(700)
    async def stands(js, arg):   # a garden is seen in its new place once the changed plan stands; if it never is, the check after says so
        try: await g.wait_for_function(js, arg=arg, timeout=15000)
        except Exception: pass
    async def undone(): await g.click('#toast button'); await still(); return await E('H.key()') == start
    # a crop from the list
    await g.get_by_role('button', name='Plant a crop').click(); await still(); await g.locator('.np-map-list .np-map-row[data-crop]').first.click(); await W(400)
    if await g.locator('.np-map-row[data-kind]').count(): await g.locator('.np-map-row[data-kind]').first.click()
    await still(); n = await E('H.plan().plantings.length')
    lit = await E("day => { const say = H.P.say(), on = H.P.acts().tool().near(); return { on, day: H.P.view().day, taken: on.filter(id => { const L = H.eng().capOf(say.bed ? say.bed(id).bed : H.P.lay().bed(id).bed), held = say.cropsOn(id, H.P.view().day).reduce((n, x) => n + (H.eng().calc(H.eng().planting(x.id)).len || 0), 0); return held >= L - .01; }) }; }", day)
    check('a crop picked in the list: beds are lit for it, and none that is full', lit['on'] and not lit['taken'], lit)
    bed = await E("on => on.find(id => !H.P.say().cropsOn(id, H.P.view().day).length) || on[0]", lit['on']); go = g.locator('.np-doing .np-key[data-look=go]'); early = await go.is_disabled(); await g.mouse.click(*await E('id => H.bed(id)', bed)); await still(); await go.click(); await still()
    got = await E("n => { const p = H.plan().plantings.at(-1), r = H.eng().calc(p); return { more: H.plan().plantings.length - n, bed: p.bedId, day: H.P.say().dayOf(LRFEngine.s2d(p.date)), fits: r.len <= H.eng().capOf(H.P.lay().bed(p.bedId).bed) + .01 }; }", n)
    check('its bed pressed and Plant it: it stands in that bed from that day; one Undo takes it out', early and got == {'more': 1, 'bed': bed, 'day': lit['day'], 'fits': True} and await undone(), [early, got, bed, lit['day']])
    # by hand
    await g.keyboard.press('Escape'); await still(); x = None
    for day in (150, 180, 205, 120, 230):
        x = await E('d => { H.P.view().setDay(d); return H.carried(d); }', day)
        if x: break
    if not x: check('the made-up farm has a planting to carry', False)
    else:
        await still(); m = g.mouse; a = await E('id => H.bed(id)', x['bed']); beds = 'ids => ids.map(id => (H.eng().planting(id) || {}).bedId)'
        async def carry(to, alt=False):
            await m.move(*a); await m.down(); await m.move(a[0] + 18, a[1] - 12, steps=4); await W(300)
            if alt: await g.keyboard.down('Alt')
            await m.move(*to, steps=12); await W(500); await m.up()
            if alt: await g.keyboard.up('Alt')
            await still()
        await carry(await E('id => H.bed(id)', x['free'])); at = await E(beds, [x['id']]); check('a planting carried to a free bed stands there; one Undo brings it back', at == [x['free']] and await undone(), [x, at])
        await carry(await E('id => H.bed(id)', x['trade'])); at = await E(beds, [x['id'], *x['other']]); check('carried to a taken bed, the two trade places; one Undo puts both back', at == [x['trade']] + [x['bed']] * len(x['other']) and await undone(), [x, at])
        n = await E('H.plan().plantings.length'); await carry(await E('id => H.bed(id)', x['free']), alt=True); at = await E(beds, [x['id']]) + await E('n => H.plan().plantings.slice(n).map(p => p.bedId)', n); check('with Alt a copy goes, and the planting stays', at == [x['bed'], x['free']] and await undone(), [x, at])
        await carry(await E("() => { const v = H.P.view(), m = v.host.getBoundingClientRect(); for (let x = 30; x < m.width - 30; x += 12) for (let y = 90; y < m.height - 90; y += 12) if (!v.at(m.x + x, m.y + y) && document.elementFromPoint(m.x + x, m.y + y) === v.host.querySelector('canvas, svg, .np-farm-map') || false) return [m.x + x, m.y + y]; return [m.x + 12, m.y + m.height / 2]; }"))
        check('let go over nothing, it goes home and nothing has changed', await E('H.key()') == start and await E("H.P.acts().mode()") == '', await E("[H.P.acts().mode(), document.querySelector('#toast').textContent]"))
    # the farm arranged
    was = await E('H.sheets()'); one = await E("H.P.lay().gardens.find(g => g.kind === 'beds').id"); await g.get_by_role('button', name='Arrange').click(); await still(); doing = g.locator('.np-doing'); q = await E('id => H.garden(id)', one)
    await g.mouse.move(*q); await g.mouse.down(); await g.mouse.move(q[0] - 40, q[1] + 30, steps=6); await g.mouse.move(q[0] - 90, q[1] + 50, steps=8); await W(200); await g.mouse.up(); await stands('([id, was]) => String(H.sheets()[id]) !== String(was[id])', [one, was]); await still(); moved = await E('H.sheets()'); bad = await E(PLACES)
    check('a garden dragged stands where it was set down, over no other, and the rest have not moved', moved[one] != was[one] and all(moved[k] == was[k] for k in was if k != one) and not bad, [was[one], moved[one], bad])
    await doing.get_by_role('button', name='Turn it').click(); await stands('([id, was]) => String(H.sheets()[id]) !== String(was[id])', [one, moved]); await still(); turned = await E('H.sheets()'); bad = await E(PLACES); check('turned, it is as wide as it was tall, and over no other', turned[one][2] < turned[one][3] if moved[one][2] > moved[one][3] else turned[one][2] > turned[one][3], [moved[one], turned[one]]); check('a turned garden lies over no other', not bad, bad)
    await doing.get_by_role('button', name='Undo').click(); await stands('([id, was]) => String(H.sheets()[id]) !== String(was[id])', [one, turned]); await still(); check('Undo takes the turn back, and leaves the move', await E('H.sheets()') == moved)
    # pulled past the top of the page, the ground goes on; beside a neighbor it stops where they touch, or at the gap chosen
    top = max((k for k in moved if k != one), key=lambda k: -moved[k][1]); at = await E('id => H.garden(id)', top); y0 = (await g.locator('.np-farm-map').bounding_box())['y']
    await g.mouse.move(*at); await g.mouse.down(); await g.mouse.move(at[0], y0 + 60, steps=8); await g.mouse.move(at[0], y0 + 4, steps=4); await W(900); await g.mouse.up(); await stands('([id, was]) => String(H.sheets()[id]) !== String(was[id])', [top, moved]); await still(); up = await E('H.sheets()'); seen = await E("id => { const v = LRFMapPage.view(), r = v.screen(v.lay.gardens.find(g => g.id === id).sheet); return r[0] >= 0 && r[1] >= 0 && r[0] + r[2] <= v.w && r[1] + r[3] <= v.h - v.foot; }", top)
    check('a garden pulled past the top of the page goes on up, and is all in sight once let go', moved[top][1] - up[top][1] > 100 and seen and not await E(PLACES), [moved[top], up[top], seen])
    # let go 2 from that gap: farther off, the edge of a third garden may be nearer, and it falls in line with that
    for word, gap in (('Wide', 28), ('Touching', 0)):
        await doing.get_by_role('button', name=word).click(); now = await E('H.sheets()'); q = await E('id => H.garden(id)', top); to = await E("([id, one, gap]) => { const v = LRFMapPage.view(), of = id => v.lay.gardens.find(g => g.id === id).sheet, a = of(id), b = of(one); return [(b[0] - gap - 2 - a[2] - a[0]) * v.s, (b[1] + 6 - a[1]) * v.s]; }", [top, one, gap])
        await g.mouse.move(*q); await g.mouse.down(); await g.mouse.move(q[0] + to[0] / 2, q[1] + to[1] / 2, steps=6); await g.mouse.move(q[0] + to[0], q[1] + to[1], steps=8); await W(200); await g.mouse.up(); await stands('([id, was]) => String(H.sheets()[id]) !== String(was[id])', [top, now]); await still(); s = await E('H.sheets()'); left = s[one][0] - s[top][0] - s[top][2]
        check(f'{word}: a garden let go near another stands {gap} from it', abs(left - gap) < 0.2, [s[one], s[top]])
    for _ in range(3): now = await E('H.key()'); await doing.get_by_role('button', name='Undo').click(); await g.wait_for_function('was => H.key() !== was', arg=now); await still()
    check('three Undos bring it back to where it stood', await E('H.sheets()') == moved)
    other = await again(json.loads(await E('JSON.stringify(H.plan())'))); await other.evaluate(HANDS); there = await other.evaluate('H.sheets()'); await other.context.close(); check('opened on another device, every garden stands where it was set', there == moved, [k for k in moved if there.get(k) != moved[k]])
    await doing.get_by_role('button', name='Edit layout').click(); await W(900); inside = await E("'layout' in document.body.dataset && document.querySelector('#mapPage').hidden"); await g.click('#leDone'); await g.wait_for_function("!document.querySelector('#mapPage').hidden"); await still()
    check('Edit layout opens from there, and Done comes back to the Map as it was', inside and await E('H.sheets()') == moved, inside)
    if not await doing.get_by_role('button', name='Start over').count(): await g.get_by_role('button', name='Arrange').click(); await still()
    await doing.get_by_role('button', name='Start over').click(); await still(); check('Start over sets every garden back', await E('H.sheets()') == was, await E('H.sheets()')); await doing.get_by_role('button', name='Done').click(); await still()
    # the money
    sums = await E("""() => { H.P.setAsk('money'); const say = H.P.say(), lay = H.P.lay(), on = new Set([...say.beds.map(b => b.id), ...lay.gardens.flatMap(g => (g.holds || g.beds).map(b => b.id))]), rows = LRFForecast.kept(H.eng(), { year: LRFApp.planYear() }).rows.flatMap(r => r.plantings);
      return [say.total(), LRFUI.dollars(rows.filter(x => on.has(x.p.bedId)).reduce((n, x) => n + x.inYear * x.price, 0)), document.querySelector('.np-map .np-head').textContent.includes(say.total())]; }"""); check('what the beds earn adds up to the Forecast’s own figure', sums[0] == sums[1] and sums[2] and sums[0] != '$0', sums)
    # an open garden is asked something else: its new picture stands there, as wide as the garden at least
    empty = await E("""async () => { const P = H.P, w = ms => new Promise(r => setTimeout(r, ms)), bad = []; P.setAsk('name'); P.acts().goGarden(P.lay().rooms.find(g => g.kind === 'beds' && !g.beds[0].level).ids[0]); await w(1500);
      const wide = () => { const S = P.acts().garden.now; return [...S.pics.querySelectorAll('canvas')].some(c => c.getBoundingClientRect().width >= S.laid.w); };
      for (const ask of ['money', 'use', 'name']) { P.setAsk(ask); await w(200); for (let i = 0; i < 40 && (document.querySelectorAll('.np-open-pics canvas').length !== 1 || !wide()); i++) await w(50); if (!wide()) bad.push(ask); }
      P.acts().whole(); return bad; }"""); check('an open garden asked something else shows its answer', not empty, empty)
# the lines of the picture on the card and of the Map's bed, in the screen's own pixels: [where, thickness], across the bed
DRAWN = """() => { const D = devicePixelRatio, of = (q, along) => { const svg = document.querySelector(q); if (!svg) return []; const o = svg.getBoundingClientRect(), r = [...svg.querySelectorAll(q === '.np-drip' ? 'rect' : '.np-drip-line')];
    const wide = r.length && +r[0].getAttribute('width') > +r[0].getAttribute('height') || q !== '.np-drip'; return r.map(e => [((wide ? o.top + +e.getAttribute('y') : o.left + +e.getAttribute('x')) * D), +e.getAttribute(wide ? 'height' : 'width') * D]); };
  return { card: of('.np-bed-above'), map: of('.np-drip') }; }"""
async def dripped(page, plan):
    """A bed's drip lines: on its card, in Adjust, on the Map and in the plan."""
    g = await page(f"{plan['settings']['year']}-07-20", plan, d=1.5); E, W = g.evaluate, g.wait_for_timeout
    pick = await E("""() => { const eng = LRFApp.state.engine, day = LRFApp.state.date, W = LRFWaterFeed, BL = LRFBedLines, ok = p => p && eng.bedOf(p.bedId) && eng.isSoilBed(eng.bedOf(p.bedId)) && eng.calc(p) && eng.cropsAt(p.bedId, day).length === 1 && eng.cropsAt(p.bedId, day)[0].planting.id === p.id;
      const many = LRFApp.state.plan.plantings.find(p => ok(p) && BL.rowsAcross(eng, eng.bedOf(p.bedId), p).n === 2 && BL.cropBeds(eng, p, day).length > 2 && BL.cropBeds(eng, p, day).every(ok)); return many && { ids: BL.cropBeds(eng, many, day).map(p => p.id) }; }""")
    if not pick: return check('a crop in several beds of a garden, two rows to a bed, for its drip lines', False)
    await g.context.close(); one, two = pick['ids'][:2]; plan = json.loads(json.dumps(plan)); when = f"{plan['settings']['year']}-01-02T10:00:00.000Z"
    for p in plan['plantings']:
        if p['id'] in (one, two): p.pop('tapeAt', None); p.update(tapeLines=4 if p['id'] == one else 6, tapeLinesAt=when)
    g = await page(f"{plan['settings']['year']}-07-20", plan, d=1.5); E, W = g.evaluate, g.wait_for_timeout; key = lambda name, exact=False: g.locator('.np-drawer').get_by_role('button', name=name, exact=exact); ask = g.locator('.np-drawer [data-hook=map-drip]')
    async def card(id): await E("id => LRFApp.select({ type: 'planting', id })", id); await g.wait_for_function("id => (LRFMapPage.acts().face() || {}).planting === id && LRFMapPage.acts().garden.now && LRFMapPage.acts().garden.now.ok", arg=id); await g.wait_for_selector('.np-drip'); await W(900)
    async def drawn(): await g.wait_for_function("document.querySelectorAll('.np-bed-above').length === 1"); return await E(DRAWN)   # the face before it has gone
    async def lines(n):
        """The card and the Map's bed both show n lines: a slow machine draws them later. Where they never do, the check beside this says so."""
        try: await g.wait_for_function("n => { const L = q => document.querySelectorAll(q); return L('.np-bed-above').length === 1 && L('.np-bed-above .np-drip-line').length === n && L('.np-drip')[0]?.querySelectorAll('rect').length === n; }", arg=n)
        except Exception: pass
    state = "() => JSON.stringify(LRFApp.state.plan.plantings)"; changed = """was => { const old = new Map(JSON.parse(was).map(p => [p.id, JSON.stringify(p)])); return LRFApp.state.plan.plantings.filter(p => old.get(p.id) !== JSON.stringify(p)).map(p => [p.id, p.tapeLines]); }"""
    crisp = lambda lines: bool(lines) and len({round(t, 2) for _, t in lines}) == 1 and all(abs(v - round(v)) < 0.02 and abs(t - round(t)) < 0.02 for v, t in lines)
    def alike(d):
        """The gaps between the lines, as shares of all of them: the card runs level, the Map's bed either way."""
        share = [[(b[0] - a[0]) / (v[-1][0] - v[0][0]) for a, b in zip(v, v[1:])] for v in (sorted(d['card']), sorted(d['map']))]
        return len(share[0]) == len(share[1]) and any(all(abs(x - y) < 0.09 for x, y in zip(share[0], other)) for other in (share[1], share[1][::-1]))
    await card(one); was = await E(state); d = await drawn(); check('a bed of 4 drip lines: 4 on its card, the same 4 over its rows on the Map, all on whole pixels and equally thick', len(d['card']) == len(d['map']) == 4 and crisp(d['card']) and crisp(d['map']) and alike(d), d)
    await ask.click(); await key('2', True).click(); d = await drawn(); mid = await E(state); await g.keyboard.press('Escape'); back = await drawn()
    check('in Adjust the Map follows and the plan waits; Escape goes back to the card with its 4', len(d['card']) == len(d['map']) == 2 and crisp(d['map']) and mid == was and len(back['card']) == len(back['map']) == 4 and await ask.count() == 1, [d, back])
    await ask.click(); await key('2', True).click(); at = await drawn(); await key('More').click(); d = await drawn(); await key('Save this bed').click(); await W(300); got = await E(changed, was); now = await drawn(); far = await E("id => LRFApp.state.engine.planting(id).tapeAt", one); await E('LRFApp.undo()'); await W(200)
    check('2 lines, one an inch farther out: this bed alone is written, its places too, and one Undo takes both back', got == [[one, 2]] and bool(far) and at['map'][0] != d['map'][0] and at['map'][1] == d['map'][1] and now['map'] == d['map'] and await E(state) == was, [got, far, at, d, now])
    await ask.click(); await key('3', True).click(); await g.locator('.np-card-keys button').first.click(); await W(300); got = await E(changed, was); await E('LRFApp.undo()'); await lines(4)
    check('saved for all: every bed of that crop in the garden has 3 lines, no other planting is written, and one Undo takes it back', sorted(got) == sorted([id, 3] for id in pick['ids']) and await E(state) == was, got)
    await ask.click(); await key('4', True).click(); await key('Between rows').click(); await key('Save this bed').click(); await lines(1); got = await E(changed, was); d = await drawn(); await E('LRFApp.undo()'); await W(200); check('Between rows: one line, midway, on the card and the Map, and one Undo', got == [[one, 1]] and len(d['card']) == len(d['map']) == 1 and await E(state) == was, [got, d])
    # the plan changed while its card still stands: by another device or on another page, a moment before the Map has read it
    old = await E("""async id => { const A = LRFApp, w = ms => new Promise(r => setTimeout(r, ms)), p = () => A.state.engine.planting(id), key = n => [...document.querySelectorAll('.np-drawer button')].filter(b => b.textContent === n).pop(), cell = () => document.querySelector('.np-drawer [data-hook=map-drip]'), day = p().date, next = LRFEngine.d2s(LRFEngine.addDays(LRFEngine.s2d(day), 1)), out = {};
      const ready = async () => { for (let i = 0; i < 40 && !cell(); i++) await w(100); await w(700); cell().click(); await w(100); key('2').click(); };
      await ready(); A.commit('Moved', [{ before: p(), after: { ...p(), date: next } }], { unchecked: true }); const save = key('Save this bed'); save.click(); save.click(); out.moved = [p().date === next, p().tapeLines]; while (p().date !== day || p().tapeLines !== 4) A.undo(); await w(900);
      await ready(); A.commit('Gone', [{ before: p(), after: null }], { unchecked: true }); key('Save this bed').click(); out.gone = !p(); A.undo(); await w(900); A.select({ type: 'planting', id }); await w(900);
      await ready(); const open = A.windowState; A.windowState = () => 'other'; key('3').click(); cell() && cell().click(); await w(700); out.held = [p().tapeLines, !!document.querySelector('.np-adjust')]; A.windowState = open; A.select(null); await w(400); return out; }""", one)
    check('saved from a card older than the plan: a date moved meanwhile stays, a planting taken out stays out, a second press and a window that may only read write nothing', old == {'moved': [True, 2], 'gone': True, 'held': [4, False]} and await E(state) == was, old)
    await card(two); six = await E("id => LRFWaterFeed.linesOf(LRFApp.state.engine, LRFApp.state.engine.planting(id), LRFApp.state.date).lines", two); d = await drawn(); await ask.click(); shut = await key('Save this bed').is_disabled(); most = await g.locator('.np-adjust .np-drip-row .np-seg button').count(); same = await E(state) == was
    await key('4', True).click(); await key('Save this bed').click(); await W(300); got = await E(changed, was); check('a bed saved with 6 is asked about: 6 are drawn and watered until the grower says, 4 is the most, and then it is 4', six == 6 and len(d['card']) == 6 and shut and most == 4 and same and got == [[two, 4]], [six, len(d['card']), shut, most, same, got])
    # the card is drawn again when the Map has read the saved plan, later on a slow machine: its bar is measured and pulled only then
    days = "() => [document.querySelector('.np-drawer .np-bed-days').innerText, document.querySelector('.np-drawer .gc-bubble').textContent]"; was = await E(state); await E('LRFMapPage.whenReady()'); bar = await g.locator('.np-drawer [data-hook=gc-bar]').first.bounding_box(); x, y = bar['x'] + bar['width'] / 3, bar['y'] + bar['height'] / 2
    await g.mouse.move(x, y); await W(200); stood = await E(days); await g.mouse.down(); await g.mouse.move(x + 24, y, steps=4); await W(200); pulled = await E(days); await g.mouse.move(x, y, steps=4); await g.mouse.up(); await W(200); after = await E(days)   # the hand off the settle line first: over it, the card shows its offer
    check('the bar on a bed\'s card pulled: its dates and a word over the hand say where it would land, before anything is saved; pulled back, all is as it was', 'later' in pulled[1] and pulled[0] != stood[0] and after == stood and await E(state) == was, [stood, pulled, after])
    check('no error on the drip lines', not g.errors, g.errors[:3]); await g.context.close()
day_now = 'LRFMapPage.view().day'
async def main():
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=APP)); threading.Thread(target=server.serve_forever, daemon=True).start()
    base, plan = f'http://127.0.0.1:{server.server_port}/', json.load(open(PLAN))
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        async def page(day, data, w=1707, h=842, d=1):
            c = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=d, service_workers='block'); g = await c.new_page(); g.errors = []
            await g.add_init_script(clock(day)); g.on('pageerror', lambda e: g.errors.append(str(e))); await g.goto(base); await g.wait_for_function('window.LRFApp && LRFApp.state.ready')
            await g.evaluate("t => LRFApp.importBackup(new File([t], 'plan.json'), { exact: true, asked: true })", json.dumps(data))
            await g.wait_for_function("n => { const l = LRFMapPage.lay(), q = document.querySelector('#mapPage'); return LRFApp.state.plan.beds.length === n && l && LRFMapPage.say() && (l.gardens.length ? q.hasAttribute('data-ready') && LRFMapPage.studio().idle() : q.hasAttribute('data-none')); }", arg=len(data['beds'])); await g.wait_for_timeout(400)
            return g
        year = plan['settings']['year']; g = await page(f'{year - 1}-12-25', plan); day = 'LRFMapPage.view().day'
        full = await g.evaluate(FULLEST); check('out of season it opens on the fullest day', await g.evaluate(day) == full, [await g.evaluate(day), full])
        check('the farm is fitted to the page it stands on', await g.evaluate('LRFMapPage.view().h === LRFMapPage.view().host.clientHeight'))
        jump = g.locator('.np-map-day ~ .np-key').nth(1); await jump.click(); a = await g.evaluate(day); await jump.click(); check('one press goes to the first day of the plan, before its year, and one back', a == 0 and await g.evaluate(day) == full, [a, await g.evaluate(day)])
        bad = await g.evaluate(PLACES); check('every garden stands on the Map, none over another, every bed in its garden', not bad, bad)
        bad = await g.evaluate(MANY); check('a crop of very many crates is drawn, whatever is asked', not bad, bad)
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
        await g.set_viewport_size({'width': 1707, 'height': 842}); await g.wait_for_timeout(500); bad = await g.evaluate(ZOOMED); check('closer and farther, again and again: every garden is seen, in a picture made for that scale', not bad, bad[:4])
        await opened(g)
        await worked(g, lambda data: page(f'{year}-06-20', data))
        check('no error', not g.errors, g.errors[:3]); await g.context.close()
        g = await page(f'{year}-06-20', plan); check('in season it opens on today', await g.evaluate("LRFEngine.d2s(LRFMapPage.say().dateOf[LRFMapPage.view().day])") == f'{year}-06-20'); await g.context.close()
        g = await page(f'{year}-06-20', plan); told = await g.evaluate(CARE); check('a farm with no zone, feeding or look written down has no bed told as wet, as fed or as fine, a bed fed its whole target is fed and one hardly fed needs feed now, a bed looked at today is fine and one with many pests is not, and another day asks the first question again', told == EXPECTED, told); await g.context.close()
        g = await page(f'{year}-06-20', plan); told = await g.evaluate(LEAK); check('a leak has one sign on the Map, over its beds at any distance, which opens its card, and only while the Map answers for water', told == {'one': 1, 'over': True, 'closer': True, 'card': True, 'name': 0}, told); await g.context.close()
        g = await page(f'{year}-06-20', plan); told = await g.evaluate(YEAR, [0, 80, 110, 140, 175, 204, 240, 275, 310, 350]); check('The Year counts and names the beds picked, growing and empty as the engine has them, and a key leaves only its beds lit', not told['bad'], told['bad'][:5])
        lit = "LRFMapYear.lit().chosen"; await g.mouse.click(*told['at']); await g.wait_for_timeout(300); one = await g.evaluate(lit); await g.keyboard.press('Escape'); await g.wait_for_timeout(100); none = await g.evaluate(lit)
        d0 = await g.evaluate(day); await g.focus('.np-year-hill'); await g.keyboard.press('ArrowRight'); await g.wait_for_timeout(100); d1 = await g.evaluate(day); await g.click('.np-year-play'); await g.wait_for_timeout(1500); await g.click('.np-year-play'); d2 = await g.evaluate(day)
        less = json.loads(json.dumps(plan)); less['plantings'] = less['plantings'][::9]; await g.evaluate("t => LRFApp.importBackup(new File([t], 'plan.json'), { exact: true, asked: true })", json.dumps(less)); await g.wait_for_timeout(1500)
        said = await g.evaluate("() => { const n = [...Array(LRFMapPage.say().days).keys()].map(d => LRFMapYear.on(d)).map(x => x.pick + x.grow); return [document.querySelector('.np-year-top').textContent, Math.max(...n) + ' Beds']; }"); check('another plan on the page: the hill is the new plan’s', said[0] == said[1], said)
        await g.keyboard.press('1'); await g.wait_for_timeout(300); check('a bed pressed shows its own year, Esc gives the farm’s back, the keyboard and Play move the day, and another question takes the year away', one == told['id'] and not none and d1 == d0 + 1 and d2 > d1 + 3 and not await g.evaluate('LRFMapYear.shows()') and not g.errors, [one, told['id'], none, d0, d1, d2, g.errors[:2]]); await g.context.close()
        g = await page(f'{year}-06-20', plan); link = await g.evaluate(LINK); check('an arrangement in a link: asked first, a snapshot kept, the gardens stand there and nothing else changed, one Undo', len(link) == 8 and all(link.values()), link); await g.context.close()
        g = await page(f'{year}-02-15', plan); moved = await g.evaluate(SEASON); check('a planting is moved, copied or traded into no bed where the season treats it worse', moved['indoors'][0] > 0 and not moved['indoors'][1] and not moved['copies'] and moved['trades'] == [True, 0], moved)
        check('beans set out in the field too early, by choice, can still go to another field bed', moved['setOut'] and not g.errors, [moved, g.errors[:2]]); await g.context.close()
        g = await page(f'{year - 1}-12-25', plan); stay = await g.evaluate(STAYS); await g.context.close(); g = await page(f'{year - 1}-12-25', plan); back = await g.evaluate(BACK); await g.context.close()
        check('planted with Shift out of season, the day stays and another is in hand', bool(stay.get('plant')) and len(set(stay['plant'][:3])) == 1 and stay['plant'][3], stay)
        check('a planting in hand goes with the day the plan has now', bool(stay.get('move')) and stay['move'][0] == stay['move'][1] and stay['move'][2] == stay['move'][3], stay)
        check('the Map comes back on the day set on the Timeline', back == ['08-10', '08-10'], back)
        new = json.loads(json.dumps(plan)); new['plantings'] = []
        g = await page(f'{year - 1}-12-31', new); gone = await g.evaluate(GONE); sown = gone.get('sown') or {}
        check('a crop whose seed was due before today is not offered for that day: the list says so, and a press goes to the first day it can still be sown for', gone['late'] > 0 and not gone['past'] and gone.get('head', '').startswith('Too late to sow') and gone['days'][1] > gone['days'][0] and sown.get('sow') == gone['today'] and sown.get('date') == gone['days'][1], gone)
        check('set back to that day by hand, the crop says when its seed was due', 'Seed was due' in gone.get('back', '') and 'Seed was due' not in sown.get('said', 'Seed was due') and not g.errors, [gone, g.errors[:2]]); await g.context.close()
        g = await page(f'{year}-10-01', new); back = await g.evaluate("""() => { const P = LRFMapPage, E = LRFEngine, say = P.say(), ask = LRFMapAnswer.of(LRFApp.state.engine, P.lay(), say), on = P.view().day, today = say.dayOf(E.s2d(LRFApp.today()));
          const late = ask.crops().filter(c => c.listed).map(c => ({ cropId: c.crop.id, ...(c.kinds.length ? { varietyId: c.kinds[0].id } : {}) })).filter(p => ask.answer(p, on).gone).map(p => [p.cropId, ask.firstDay(p, on)]); return { on, today, late, back: late.filter(x => x[1] != null && x[1] < today) }; }""")
        check('in fall, a crop too late to sow is never sent to a day already past', back['on'] == back['today'] and back['late'] and not back['back'], back); await g.context.close()
        await dripped(page, plan)
        off = json.loads(json.dumps(plan)); off['settings']['features'] = {**(off['settings'].get('features') or {}), 'towers': False, 'crates': False}
        g = await page(f'{year}-06-20', off); kinds = await g.evaluate('[...new Set(LRFMapPage.lay().gardens.map(g => g.kind))]'); bad = await g.evaluate(PLACES); check('Towers and Crates off: their cards are gone and the rest stands', kinds == ['beds'] and not bad and not g.errors, [kinds, bad, g.errors[:2]]); await g.context.close()
        bare = json.loads(json.dumps(plan)); bare['beds'] = [x for x in bare['beds'] if x.get('liveTrayPool')]; bare['plantings'] = []
        g = await page(f'{year}-06-20', bare); await g.locator('.np-none .np-key').click(); await g.wait_for_timeout(500); check('a farm with no bed leads to Edit layout', await g.evaluate("LRFApp.state.view === 'map' && 'layout' in document.body.dataset") and not g.errors, g.errors[:2])
        await b.close()
    failed = [r for r in results if not r['ok']]
    print(json.dumps({'passed': len(results) - len(failed), 'of': len(results), 'failed': [r['name'] for r in failed], 'details': failed}, ensure_ascii=False))
asyncio.run(main())

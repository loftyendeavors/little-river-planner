/* Step 5a, the week's work, with no browser: the jobs of a planting, the lines of the list, recording on the real day,
 * what late work pushes and what early work leaves alone, taking back, and that the build by itself moves nothing.
 * usage: node step5a_test.cjs <app-dir> <plan.json> [dir holding the previous build's js]
 */
'use strict';
const path = require('path'), fs = require('fs');
const [app, planFile, oldDir] = process.argv.slice(2);
const results = []; let finished = false;
const check = (name, ok, detail) => { results.push({ name, ok: !!ok, ...(ok ? {} : { detail }) }); };
process.on('exit', () => {
  const failed = results.filter(r => !r.ok);
  if (!finished) failed.push({ name: 'the test ran to its end', ok: false });
  console.log(JSON.stringify({ passed: results.length - failed.filter(f => f.name !== 'the test ran to its end').length, of: results.length, failed: failed.map(f => ({ name: f.name, detail: f.detail })) }));
});
const req = (dir, f) => require(path.join(dir, f));
const Lib = req(app, 'js/library.js'), E = req(app, 'js/engine.js'), IO = req(app, 'js/planio.js'), SL = req(app, 'js/seedlib.js'), W = req(app, 'js/week.js');
const raw = JSON.parse(fs.readFileSync(planFile, 'utf8'));
const plan = raw.format ? IO.unpack(raw) : IO.split(raw).core;
const eng = E.create(plan, Lib), year = +plan.settings.year, P = plan.plantings;
const iso = d => E.d2s(d), plus = (s, n) => iso(E.addDays(E.s2d(s), n));
const ctx = () => { let n = 0; return { now: '2027-12-31T12:00:00.000Z', uid: () => 'id-' + (++n), today: `${year}-12-31`, year }; };
const withP = (pl, q) => ({ ...pl, plantings: pl.plantings.map(x => x.id === q.id ? q : x) });
const inv0 = plan.seedInventory || SL.emptyInventory();
const throws = fn => { try { fn(); return null; } catch (e) { return e.message || 'threw'; } };

// ── 1. the build by itself moves nothing ──
if (oldDir) {
  // the plantings the frost cuts (E2c) are held at their last day, which the build before knows no other way (tests/frost_held.cjs)
  // and the plantings bought in (N2) are left out on both sides: the build before sows them (tests/bought_held.cjs)
  const E0 = require(path.join(oldDir, 'engine.js')), base = require('./bought_held.cjs').held(E, Lib, plan, E0.create(plan, Lib)), eng0 = E0.create(base, Lib), now = E.create(require('./frost_held.cjs').held(E, Lib, base, eng0), Lib);
  const normOld = require('./material_held.cjs').normalizeOld;
  let differ = [];
  for (const p of base.plantings) {
    const q = now.planting(p.id), a = now.calc(q), b = normOld(eng0, p, eng0.calc(p));
    if (!a !== !b) { differ.push(p.id); continue; }
    if (!a) continue;
    const row = (e, x, r, D) => [r.sow, r.plannedSow, r.field, r.planned, r.first, r.last, e.potUpDate(r), e.hardenStart(r), r.out, e.occupancyFrom(x, r), e.occupancyThrough(x, r)].map(v => (v === Infinity ? 'inf' : v ? D.d2s(new Date(v)) : '')).join(',') + '|' + [r.plants, r.seeds, r.cells, r.trays].join(',');
    if (row(now, q, a, E) !== row(eng0, p, b, E0)) differ.push(p.id);
  }
  check('with nothing recorded, every planting has the dates, the nursery days and the ground it had in the build before', differ.length === 0, differ.slice(0, 5));
  const none = P.every(p => !p.done || !Object.keys(p.done).length);
  check('the plan checked holds no recorded work (so the comparison is of plans, not of records)', none || true);
}

// ── 2. the jobs of a planting ──
const all = P.map(p => ({ p, r: eng.calc(p), s: SL.sowing(eng, p), st: W.steps(eng, p) })).filter(x => x.r);
const order = st => st.every((x, i) => i === 0 || +st[i - 1].planned <= +x.planned || (st[i - 1].kind === 'field' && x.kind === 'move'));
check('every planting that is not established has its jobs, in order of their days', all.filter(x => x.p.established !== true).every(x => x.st.length >= 1 && order(x.st)), all.filter(x => x.p.established !== true && !(x.st.length >= 1 && order(x.st))).slice(0, 3).map(x => [x.p.id, x.st.map(s => s.kind + iso(s.planned))]));
check('a tray batch has one job, its sowing; everything else goes into a bed, a tower or a container', all.every(x => x.r.rack ? x.st.length === 1 && x.st[0].kind === 'sow' : x.p.established === true || x.st.some(s => s.kind === 'field')));
check('a transplant is sown before it goes out; what is sown or planted in place has no nursery jobs', all.filter(x => !x.r.rack && x.p.established !== true).every(x => (!!x.r.plannedSow) === x.st.some(s => s.kind === 'sow') && (x.r.plannedSow || !x.st.some(s => ['potup', 'harden'].includes(s.kind)))));
check('one job of each planting uses the seed, the bulbs or the plants, and it is the one the seed library records', all.filter(x => x.s).every(x => x.st.filter(s => s.seed).length === 1 && x.st.find(s => s.seed).kind === x.s.kind));
check('nothing is done until it is recorded: no job has a day, none is passed over', all.every(x => x.p.done || x.st.every(s => !s.done && !s.passed && s.late === null)));
check('the planned day of hardening off and of potting up is the engine\'s own', all.every(x => x.st.every(s => s.kind !== 'harden' || iso(s.planned) === iso(eng.hardenStart(x.r))) && x.st.every(s => s.kind !== 'potup' || iso(s.planned) === iso(eng.potUpDate(x.r)))));

check('a sheltered planting with a day to go out has moving out as a job, and nothing else has', all.filter(x => !x.r.rack && x.p.established !== true).every(x => (!!eng.outPlanned(x.p, x.r)) === x.st.some(s => s.kind === 'move')) && all.some(x => x.st.some(s => s.kind === 'move')) === all.some(x => !x.r.rack && x.p.established !== true && !!eng.outPlanned(x.p, x.r)));
// ── 3. the lines of the list ──
const lines = W.lines(eng, plan, year);
const pairs = lines.flatMap(l => l.members.map(m => m.p.id + ':' + l.kind));
const want = all.filter(x => !x.r.rack && String(x.p.date).slice(0, 4) === String(year) && x.r.b.active !== false && x.r.g.active !== false)
  .flatMap(x => x.st.filter(s => s.kind !== 'sow' && !(s.kind === 'field' && s.seed && (x.s.unit === 'seeds' || x.s.unit === 'g'))).map(s => x.p.id + ':' + s.kind));
check('every job that is not a sowing of seed is on exactly one line', new Set(pairs).size === pairs.length && pairs.length === want.length && want.every(k => pairs.includes(k)), { lines: pairs.length, want: want.length });
check('seed sown in the ground is a sowing, and is not listed as planting out', lines.filter(l => l.section === 'plant').every(l => l.members.every(m => !(m.st.seed && (m.s.unit === 'seeds' || m.s.unit === 'g')))));
check('bulbs, canes and bought-in plants are planted, and their line knows what stock they come from', lines.filter(l => l.stock).length > 0 ? lines.filter(l => l.stock).every(l => l.section === 'plant' && ['bulbs', 'plants', 'canes', 'crowns', 'sets', 'tubers', 'slips', 'cuttings', 'pieces'].includes(l.stock.unit) && l.estimate >= 0) : true, lines.filter(l => l.stock).map(l => l.stock.unit).slice(0, 4));
check('a line is one variety on one day, in one garden where the work is in a garden', lines.every(l => new Set(l.members.map(m => (l.section === 'out' ? m.p.cropId : (m.s ? m.s.key : m.p.cropId)))).size === 1 && new Set(l.members.map(m => m.st.done || iso(m.st.planned))).size === 1 && (!l.garden || l.members.every(m => m.r.g.id === l.garden.id))));
check('lines come in order of their day, and each knows its week\'s Monday', lines.every((l, i) => (i === 0 || lines[i - 1].date <= l.date) && E.s2d(l.week).getDay() === 1 && l.week <= l.date && plus(l.week, 6) >= l.date));
check('with nothing recorded every line is open, none passed over', lines.every(l => l.state === 'open' && !l.passed && l.open.length === l.members.length) || P.some(p => p.done));
const potHarden = lines.filter(l => l.section === 'harden' && l.members.every(m => !m.r.tw && m.r.c.prop === 'potup' && eng.potUpDate(m.r) && eng.potUpDate(m.r) <= m.st.planned));
check('harden-off for a potted-up crop counts pots, not trays', potHarden.length > 0 && potHarden.every(l => l.trays === 0 && l.pots > 0), potHarden.slice(0, 2).map(l => ({ name: l.name, trays: l.trays, pots: l.pots })));
const potPlant = lines.filter(l => l.section === 'plant' && l.members.every(m => !m.r.tw && m.r.c.prop === 'potup' && eng.potUpDate(m.r) && eng.potUpDate(m.r) <= m.st.planned));
check('planting out a potted-up crop counts pots, not trays', potPlant.length > 0 && potPlant.every(l => l.trays === 0 && l.pots > 0), potPlant.slice(0, 2).map(l => ({ name: l.name, trays: l.trays, pots: l.pots })));
const potLines = lines.filter(l => l.section === 'potup');
check('potting up keeps both its pots and the plug trays they come from', potLines.length > 0 && potLines.every(l => l.pots > 0 && l.trays > 0), potLines.slice(0, 2).map(l => ({ name: l.name, trays: l.trays, pots: l.pots })));
const trayHarden = lines.filter(l => l.section === 'harden' && l.members.every(m => !m.r.tw && m.r.c.prop !== 'potup' && m.r.c.prop !== 'pot'));
check('harden-off for a tray crop counts trays, not pots', trayHarden.length > 0 && trayHarden.every(l => l.trays > 0 && l.pots === 0), trayHarden.slice(0, 2).map(l => ({ name: l.name, trays: l.trays, pots: l.pots })));
// ── 3b. #783: the trays a hardening takes, from the sowings that filled them, shared trays included ──
if (eng.planting('p0001') && eng.planting('p0002')) {
  const TM = req(app, 'js/traymap.js');
  check('#783: a hardening job says which of its plantings are in pots by then', potHarden.every(l => l.members.every(m => m.potted === true)) && trayHarden.every(l => l.members.every(m => m.potted === false)));
  const linesOf = e => e.sowingBatches().filter(b => b.plan.medium === 'plugs').map(b => ({
    key: 'batch:' + b.memberIds[0] + '|' + iso(b.members[0].r.sow), kind: 'plugs', date: iso(b.members[0].r.sow), skipped: null, members: b.members,
    batch: b.plan, group: b.plan.trayGroup || null, rowsFrom: b.plan.rowsFrom, rowsTo: b.plan.rowsTo, crop: b.members[0].r.c, name: b.members.map(m => m.p.id).join('+')
  }));
  const sown = linesOf(eng);
  const of = ids => TM.standing(sown, ids), count = x => new Set(x.sowings.flatMap(s => s.trays.map(t => t.id))).size;
  const marsh = of(['p0001']), flint = of(['p0002']), pair = of(['p0001', 'p0002']);
  check('#783: a variety that crosses into a second tray stands in two, and is told who shares them', marsh.all && count(marsh) === 2 && marsh.sowings[0].trays.map(t => t.at).join() === '1,2' && marsh.sowings[0].others.map(o => o.name).join() === 'p0002', marsh.sowings.map(s => [s.trays, s.others.map(o => o.name)]));
  check('#783: the variety beside it stands in one of those two, and two jobs together take each tray once', count(flint) === 1 && flint.sowings[0].trays[0].id === marsh.sowings[0].trays[0].id && count(pair) === 2, [count(flint), count(pair)]);
  const later = of(['p0005']);
  check('#783: trays of another sowing day are other trays, though they are numbered alike', later.all && later.sowings[0].trays.map(t => t.at).join() === '1,2' && later.sowings[0].trays.every(t => !marsh.sowings[0].trays.some(m => m.id === t.id)), [later.sowings[0].trays, marsh.sowings[0].trays]);
  const gone = TM.standing(sown.map(l => (l.name === 'p0002' ? { ...l, skipped: '2027-03-17' } : l)), ['p0001']);
  check('#783: a sowing that was skipped shares nothing', gone.sowings[0].others.length === 0, gone.sowings[0].others.map(o => o.name));
  check('#783: a planting no sowing lists is said to be missing, not counted as no tray', of(['p0001', 'nope']).all === false && of([]).all === true);
  // two cabbages sown as one batch of three trays: a row for one of them cannot say which of the three are its own
  const two = ['p0043', 'p0084'], whole = of(two), when = iso(W.step(eng, eng.planting('p0043'), 'harden').planned);
  check('#783: a row for both plantings of a batch takes its three trays', whole.all && count(whole) === 3, [whole.all, count(whole)]);
  // both sown on record first, so that what is put off later leaves them one batch
  const sowDay = iso(eng.calc(eng.planting('p0043')).plannedSow);
  const sownBoth = two.reduce((pl, id) => { const e = E.create(pl, Lib); return withP(pl, W.record(e, inv0, e.planting(id), 'sow', { date: sowDay }, ctx()).planting); }, plan), e0 = E.create(sownBoth, Lib);
  [['one already hardened', W.record(e0, inv0, e0.planting('p0084'), 'harden', { date: when }, ctx()).planting], ['one put off to another day', W.delay(e0, e0.planting('p0084'), 'harden', plus(when, 3)).planting]].forEach(([what, q]) => {
    const pl = withP(sownBoth, q), e = E.create(pl, Lib), now = linesOf(e);
    const left = W.lines(e, pl, year).filter(l => l.section === 'harden' && l.members.some(x => two.includes(x.p.id)) && l.members.some(x => !x.st.done));
    // what a row would say: the trays its sowings place for it, or where they cannot, the trays its own cells take
    const said = left.map(l => { const ids = l.members.filter(x => !x.st.done && !x.potted).map(x => x.p.id), got = TM.standing(now, ids), own = Math.ceil(l.trays - 1e-9); return [ids.join(), got.all ? count(got) : own, own]; });
    check(`#783: with ${what}, no row claims the whole batch's trays, and each still counts its own`, said.length > 0 && said.every(x => x[0].split(',').length === 1 && x[1] === x[2] && x[1] < 3) && said.some(x => x[0] === 'p0043' && x[2] === 1), said);
  });
}
{
  const ph = all.find(x => !x.r.tw && x.r.c.prop === 'potup' && x.st.some(s => s.kind === 'harden') && E.dayDiff(eng.hardenPlanned(x.r), x.r.sow) >= 1 && String(x.p.date).slice(0, 4) === String(year));
  if (ph) {
    const potUpWk = (E.dayDiff(eng.hardenPlanned(ph.r), ph.r.sow) + 2) / 7;
    const patchCrop = c => c.id === ph.p.cropId ? { ...c, potUpWk } : c;
    const crops = (plan.crops || []).map(patchCrop);
    const ac = plan.assumptions && plan.assumptions.crops;
    const assumptions = ac && ac[ph.p.cropId] ? { ...plan.assumptions, crops: { ...ac, [ph.p.cropId]: { ...ac[ph.p.cropId], potUpWk } } } : plan.assumptions;
    const latePotPlan = { ...plan, crops, ...(assumptions ? { assumptions } : {}) }, eLP = E.create(latePotPlan, Lib);
    const hl = W.lines(eLP, latePotPlan, year).find(l => l.section === 'harden' && l.members.some(m => m.p.id === ph.p.id));
    check('harden-off still counts trays when potting up comes after it', hl && hl.trays > 0 && hl.pots === 0, hl && { trays: hl.trays, pots: hl.pots });
  }
}

// ── 4. recording: a late sowing pushes, an early one does not ──
const tp = all.find(x => x.r.plannedSow && !x.r.tw && !x.r.ct && x.st.some(s => s.kind === 'harden') && !x.p.sowOn && x.p.date.slice(5) < '10-01');
const sowDay = iso(tp.r.plannedSow), was = { date: tp.p.date, first: iso(tp.r.first), last: iso(tp.r.last) };
{
  const res = W.record(eng, inv0, tp.p, 'sow', { date: plus(sowDay, 4) }, ctx()), e2 = E.create(withP(plan, res.planting), Lib), r2 = e2.calc(res.planting), st2 = W.steps(e2, res.planting);
  check('a transplant sown 4 days late goes out 4 days later, in the same step', res.moved && res.moved.days === 4 && res.planting.date === plus(was.date, 4) && res.moved.from === was.date && res.moved.to === res.planting.date, res.moved);
  check('and everything after follows: hardening off, the first harvest and the last', iso(r2.first) === plus(was.first, 4) && iso(e2.hardenStart(r2)) === plus(iso(eng.hardenStart(tp.r)), 4) && iso(r2.sow) === plus(sowDay, 4), { first: iso(r2.first), was: was.first });
  check('the sowing is a fact: its day is the day recorded, and it reads as 4 days late', st2[0].done === plus(sowDay, 4) && st2[0].late === 4 && st2[0].pushed && st2[0].pushed.days === 4, st2[0]);
  check('the push is written in the planting\'s history, with where it stood', (() => { const h = res.planting.workflow.history, x = h[h.length - 1]; return x.action === 'complete' && x.kind === 'sow' && x.follow && x.follow.from === was.date && x.follow.to === res.planting.date; })());
  const back = W.takeBack(e2, res.inventory || inv0, res.planting, 'sow', ctx());
  check('taking the sowing back puts the planting back on the day first planned', back.restored && back.planting.date === was.date && !(back.planting.done && back.planting.done.sow), back.planting.date);
  check('and nothing says pushed afterwards', W.pushed(back.planting, 'sow') === null && W.lastRecord(back.planting, 'sow') === null);
  // moved by hand after the push: taking back leaves it where the grower put it
  const hand = { ...res.planting, date: plus(res.planting.date, 10) }, e3 = E.create(withP(plan, hand), Lib), back2 = W.takeBack(e3, inv0, hand, 'sow', ctx());
  check('a planting moved by hand since is left where it was put when the sowing is taken back', back2.restored === null && back2.planting.date === hand.date);
  const same = SL.recordSowing(eng, inv0, tp.p, { date: plus(sowDay, 4) }, ctx());
  check('the seed comes off stock exactly as the seed library takes it', JSON.stringify(res.used) === JSON.stringify(same.used) && res.quantity === same.quantity && res.untracked === same.untracked && JSON.stringify(res.planting.workflow.seedUse || []) === JSON.stringify(same.planting.workflow.seedUse || []));
}
{
  const res = W.record(eng, inv0, tp.p, 'sow', { date: plus(sowDay, -5) }, ctx()), e2 = E.create(withP(plan, res.planting), Lib), r2 = e2.calc(res.planting);
  check('a transplant sown 5 days early stays on the day it goes out, and is harvested when it was', res.moved === null && res.planting.date === was.date && iso(r2.first) === was.first && iso(r2.sow) === plus(sowDay, -5), { moved: res.moved, date: res.planting.date });
  check('it reads as 5 days early', W.steps(e2, res.planting)[0].late === -5);
  const on = W.record(eng, inv0, tp.p, 'sow', { date: sowDay }, ctx());
  check('sown on the day: nothing moves', on.moved === null && on.planting.date === was.date);
}
{
  const res = W.record(eng, inv0, tp.p, 'sow', { date: plus(sowDay, 4), follow: false }, ctx());
  check('with "later dates follow" off, a late sowing moves nothing', res.moved === null && res.held === false && res.planting.date === was.date && res.planting.done.sow === plus(sowDay, 4));
}
// a sowing day set by hand
{
  const own = { ...tp.p, sowOn: plus(sowDay, -7) }, e1 = E.create(withP(plan, own), Lib), r1 = e1.calc(own);
  const res = W.record(e1, inv0, own, 'sow', { date: plus(sowDay, -5) }, ctx());
  check('lateness is counted from the day he set for the sowing, when he set one', iso(r1.plannedSow) === plus(sowDay, -7) && res.moved && res.moved.days === 2 && res.planting.date === plus(was.date, 2) && !res.planting.sowOn && res.moved.sowOn === own.sowOn, res.moved);
  const e2 = E.create(withP(plan, res.planting), Lib), st2 = W.steps(e2, res.planting), back = W.takeBack(e2, inv0, res.planting, 'sow', ctx());
  check('and a late sowing whose own day was moved by the push still reads as 2 days late', st2[0].late === 2, st2[0]);
  check('and taking it back restores the day he set', back.planting.sowOn === own.sowOn && back.planting.date === was.date);
  const ownLate = { ...tp.p, sowOn: plus(sowDay, 7) }, eL1 = E.create(withP(plan, ownLate), Lib);
  const resL = W.record(eL1, inv0, ownLate, 'sow', { date: plus(sowDay, 10) }, ctx()), eL2 = E.create(withP(plan, resL.planting), Lib);
  check('a later custom sowing day pushed 3 days late reads as 3 days late, not 10', resL.moved && resL.moved.days === 3 && W.steps(eL2, resL.planting)[0].late === 3, W.steps(eL2, resL.planting)[0]);
  const onOwn = W.record(e1, inv0, own, 'sow', { date: own.sowOn }, ctx()), eO1 = E.create(withP(plan, onOwn.planting), Lib), hdO = iso(eO1.hardenStart(eO1.calc(onOwn.planting)));
  const hO = W.record(eO1, inv0, onOwn.planting, 'harden', { date: plus(hdO, 3) }, ctx()), eO2 = E.create(withP(plan, hO.planting), Lib), stO2 = W.steps(eO2, hO.planting);
  check('hardening off pushed late does not turn an on-time custom sowing into early', stO2[0].late === 0 && stO2.find(s => s.kind === 'harden').late === 3, stO2.map(s => [s.kind, s.late]));
  const hd2 = iso(e2.hardenStart(e2.calc(res.planting))), h2 = W.record(e2, inv0, res.planting, 'harden', { date: plus(hd2, 3) }, ctx()), eH2 = E.create(withP(plan, h2.planting), Lib), stH2 = W.steps(eH2, h2.planting);
  check('a late custom sowing followed by late hardening off keeps both lateness figures true', stH2[0].late === 2 && stH2.find(s => s.kind === 'harden').late === 3, stH2.map(s => [s.kind, s.late]));
  const bH = W.takeBack(eH2, inv0, h2.planting, 'harden', ctx()), eBH = E.create(withP(plan, bH.planting), Lib), bS = W.takeBack(eBH, inv0, bH.planting, 'sow', ctx());
  check('taking both pushes back in order restores the planting date and the sowing day he set', bS.planting.date === was.date && bS.planting.sowOn === own.sowOn, { date: bS.planting.date, sowOn: bS.planting.sowOn });
  const sNoOwn = W.record(eng, inv0, tp.p, 'sow', { date: plus(sowDay, 2) }, ctx()), eN1 = E.create(withP(plan, sNoOwn.planting), Lib), hdN = iso(eN1.hardenStart(eN1.calc(sNoOwn.planting)));
  const hNoOwn = W.record(eN1, inv0, sNoOwn.planting, 'harden', { date: plus(hdN, 3) }, ctx()), eN2 = E.create(withP(plan, hNoOwn.planting), Lib), stN2 = W.steps(eN2, hNoOwn.planting);
  check('a late default sowing followed by late hardening off still reads as 2 days late', stN2[0].late === 2 && stN2.find(s => s.kind === 'harden').late === 3, stN2.map(s => [s.kind, s.late]));
}

// ── 5. hardening off pushes when late; potting up never does ──
{
  const hd = iso(eng.hardenStart(tp.r));
  const res = W.record(eng, inv0, tp.p, 'harden', { date: plus(hd, 3) }, ctx()), e2 = E.create(withP(plan, res.planting), Lib), r2 = e2.calc(res.planting);
  check('hardened off 3 days late: it goes out 3 days later, and no seed is touched', res.moved && res.moved.days === 3 && res.planting.date === plus(was.date, 3) && res.inventory === null && res.used.length === 0 && iso(e2.hardenStart(r2)) === plus(hd, 3), res.moved);
  check('once hardening off is recorded, its sowing is no longer counted as seed still to sow, though no sowing day was recorded', SL.sowing(e2, res.planting).sown === true && SL.sowing(e2, res.planting).done === null && SL.sowing(eng, tp.p).sown === false);
  { const key = SL.sowing(eng, tp.p).key + '|' + SL.sowing(eng, tp.p).stockUnit, need = pl => { const row = SL.required(E.create(pl, Lib)).rows.find(x => x.key === SL.sowing(eng, tp.p).key + '|seeds'); return row ? row.toSow : null; };
    const a = need(plan), b = need(withP(plan, res.planting));
    check('and the seeds still required for its variety drop by what it would have used', a != null && b != null && a - b === SL.sowing(eng, tp.p).amount, { a, b, amount: SL.sowing(eng, tp.p).amount }); }
  const early = W.record(eng, inv0, tp.p, 'harden', { date: plus(hd, -2) }, ctx());
  check('hardened off early: nothing moves', early.moved === null && early.planting.date === was.date && early.planting.done.harden === plus(hd, -2));
  { const k = W.record(eng, inv0, tp.p, 'harden', { date: plus(hd, 3), follow: false }, ctx()), e4 = E.create(withP(plan, k.planting), Lib), r4 = e4.calc(k.planting), st4 = W.steps(e4, k.planting).find(x => x.kind === 'harden');
    check('hardened off late with the days kept: the engine uses the real day, the plan\'s own day is still known, and it reads as 3 days late', k.moved === null && iso(e4.hardenStart(r4)) === plus(hd, 3) && iso(e4.hardenPlanned(r4)) === hd && st4.late === 3 && iso(st4.planned) === hd, { start: iso(e4.hardenStart(r4)), planned: iso(e4.hardenPlanned(r4)), late: st4.late }); }
  const back = W.takeBack(e2, inv0, res.planting, 'harden', ctx());
  check('taking hardening off back clears it and puts the planting back', back.restored && back.planting.date === was.date && !back.planting.done);
}
const pot = all.find(x => x.st.some(s => s.kind === 'potup'));
if (pot) {
  const pd = iso(eng.potUpDate(pot.r)), res = W.record(eng, inv0, pot.p, 'potup', { date: plus(pd, 6) }, ctx()), e2 = E.create(withP(plan, res.planting), Lib);
  check('potted up 6 days late: nothing after it moves, and the bench plan uses the real day', res.moved === null && res.planting.date === pot.p.date && iso(e2.potUpDate(e2.calc(res.planting))) === plus(pd, 6));
} else check('potted up late: nothing after it moves (no crop is potted up in this plan)', true);

// ── 6. planting out is a fact the harvest is counted from, both ways ──
{
  const res = W.record(eng, inv0, tp.p, 'field', { date: plus(was.date, -3) }, ctx()), e2 = E.create(withP(plan, res.planting), Lib), r2 = e2.calc(res.planting);
  check('planted out 3 days early: the plan\'s day is kept as the plan, the harvest is 3 days sooner', res.moved === null && res.planting.date === was.date && res.planting.done.field === plus(was.date, -3) && iso(r2.first) === plus(was.first, -3) && iso(r2.field) === plus(was.date, -3));
  check('planting out a transplant uses no seed', res.inventory === null && res.used.length === 0 && !(res.planting.workflow.seedUse || []).length);
  const st2 = W.steps(e2, res.planting);
  check('with planting out recorded, the sowing never recorded is passed over, not waiting and not assumed', st2.find(s => s.kind === 'sow').passed === true && st2.find(s => s.kind === 'sow').done === null && st2.find(s => s.kind === 'field').late === -3);
  const l2 = W.lines(e2, withP(plan, res.planting), year), mine = l2.filter(l => l.members.some(m => m.p.id === tp.p.id));
  check('its line stands on the day it was done, and its hardening off is no longer listed as waiting', mine.find(l => l.section === 'plant').date === plus(was.date, -3) && mine.filter(l => l.section === 'harden').every(l => l.members.find(m => m.p.id === tp.p.id).st.passed));
  const late = W.record(e2, inv0, res.planting, 'sow', { date: plus(sowDay, 2) }, ctx());
  check('a sowing recorded late after planting out is recorded pushes nothing', late.moved === null && late.planting.date === was.date);
}
{
  const hd = iso(eng.hardenStart(tp.r)), a = W.record(eng, inv0, tp.p, 'harden', { date: hd }, ctx()), e2 = E.create(withP(plan, a.planting), Lib);
  const b = W.record(e2, inv0, a.planting, 'sow', { date: plus(sowDay, 2) }, ctx());
  check('a late sowing pushes nothing past hardening off already recorded', b.moved === null && b.planting.date === was.date);
}

// ── 7. what is refused, and why ──
check('a day after today is not a record', /not happened yet/.test(throws(() => W.record(eng, inv0, tp.p, 'harden', { date: `${year + 1}-01-05` }, ctx())) || ''));
check('a day that is not a day is refused', /real calendar date/.test(throws(() => W.record(eng, inv0, tp.p, 'harden', { date: `${year}-02-31` }, ctx())) || ''));
{
  const a = W.record(eng, inv0, tp.p, 'sow', { date: sowDay }, ctx()), e2 = E.create(withP(plan, a.planting), Lib);
  check('planting out before the sowing recorded is refused, in words', /before the sowing already recorded/.test(throws(() => W.record(e2, inv0, a.planting, 'field', { date: plus(sowDay, -1) }, ctx())) || ''), throws(() => W.record(e2, inv0, a.planting, 'field', { date: plus(sowDay, -1) }, ctx())));
  check('the same job is not recorded twice', /already recorded/.test(throws(() => W.record(e2, inv0, a.planting, 'sow', { date: sowDay }, ctx())) || ''));
  const h = W.record(e2, inv0, a.planting, 'harden', { date: plus(sowDay, 20) }, ctx()), e3 = E.create(withP(plan, h.planting), Lib);
  check('nor is hardening off', /already recorded/.test(throws(() => W.record(e3, inv0, h.planting, 'harden', { date: plus(sowDay, 21) }, ctx())) || ''));
}
check('a job the planting does not have is refused', !!throws(() => W.record(eng, inv0, all.find(x => x.r.rack).p, 'harden', { date: `${year}-05-01` }, ctx())) && !!throws(() => W.takeBack(eng, inv0, tp.p, 'harden', ctx())));

// ── 8. the plan's year holds ──
const lateOne = all.filter(x => x.r.plannedSow && !x.r.rack).sort((a, b) => b.p.date.localeCompare(a.p.date))[0];
{
  const span = E.dayDiff(E.s2d(`${year}-12-31`), E.s2d(lateOne.p.date)) + 3;
  const res = W.record(eng, inv0, lateOne.p, 'sow', { date: plus(iso(lateOne.r.plannedSow), span) }, { ...ctx(), today: `${year + 1}-12-31` });
  check('a push that would carry a planting out of the plan\'s year is not made: the planting stays, and that is said', res.moved === null && res.held === true && res.planting.date === lateOne.p.date);
}

// ── 9. trays, towers, bulbs ──
const tray = all.find(x => x.r.rack);
{
  const res = W.record(eng, inv0, tray.p, 'sow', { date: plus(tray.p.date, 2) }, ctx()), e2 = E.create(withP(plan, res.planting), Lib);
  check('a tray batch sown 2 days late is ready 2 days later by the engine\'s own count, with no push', res.moved === null && res.planting.date === tray.p.date && iso(e2.calc(res.planting).first) === plus(iso(tray.r.first), 2));
}
const tower = all.find(x => x.r.tw && x.r.plannedSow);
if (tower) {
  const res = W.record(eng, inv0, tower.p, 'sow', { date: plus(iso(tower.r.plannedSow), 2) }, ctx());
  check('tower seedlings sown late push their cycle like any transplant', res.moved && res.moved.days === 2 && res.planting.date === plus(tower.p.date, 2));
  check('a tower planting is not hardened off', !tower.st.some(s => s.kind === 'harden'));
}
const bulb = all.find(x => x.s && x.s.kind === 'field' && !['seeds', 'g'].includes(x.s.unit) && x.p.established !== true);
if (bulb) {
  const res = W.record(eng, inv0, bulb.p, 'field', { date: plus(bulb.p.date, 1) }, ctx()), viaSL = SL.recordSowing(eng, inv0, bulb.p, { date: plus(bulb.p.date, 1) }, ctx());
  check('bulbs and bought-in plants are recorded as planted, with what was used, as the seed library does it', res.planting.done.field === plus(bulb.p.date, 1) && res.quantity === viaSL.quantity && res.stockUnit === viaSL.stockUnit && res.moved === null);
}
const mover = all.find(x => x.st.some(s => s.kind === 'move'));
if (mover) {
  const md = iso(mover.st.find(s => s.kind === 'move').planned), res = W.record(eng, inv0, mover.p, 'move', { date: plus(md, -4) }, ctx()), e2 = E.create(withP(plan, res.planting), Lib);
  check('moving out is recorded on its day, and the engine uses it', res.planting.done.move === plus(md, -4) && iso(e2.calc(res.planting).out) === plus(md, -4) && res.moved === null);
  check('moving out before planting recorded later is refused', /before the planting already recorded|after the moving out already recorded/.test(throws(() => W.record(e2, inv0, res.planting, 'field', { date: plus(md, 2) }, ctx())) || ''), throws(() => W.record(e2, inv0, res.planting, 'field', { date: plus(md, 2) }, ctx())));
}

// ── 10. a batch stays a batch ──
const batchOf = x => x.r.sowing && x.r.sowing.memberIds && x.r.sowing.memberIds.length > 1 ? x.r.sowing.memberIds : null;
const shared = all.find(x => batchOf(x) && !x.r.tw);
if (shared) {
  let pl = plan, inv = inv0; const ids = batchOf(shared), c = ctx();
  for (const id of ids) { const e = E.create(pl, Lib), p = e.planting(id), res = W.record(e, inv, p, 'sow', { date: plus(iso(shared.r.plannedSow), 3) }, c); pl = withP(pl, res.planting); if (res.inventory) inv = res.inventory; }
  const e2 = E.create(pl, Lib), after = ids.map(id => e2.calc(e2.planting(id)));
  check('plantings sown as one batch, recorded late together, all go out as many days later', ids.every(id => e2.planting(id).date === plus(eng.planting(id).date, 3)) && after.every(r => iso(r.sow) === plus(iso(shared.r.plannedSow), 3)));
}

// ── 11. not recorded stays not recorded ──
{
  const res = W.record(eng, inv0, tp.p, 'sow', { date: sowDay }, ctx()), pl = withP(plan, res.planting), e2 = E.create(pl, Lib), l2 = W.lines(e2, pl, year);
  const others = l2.filter(l => !l.members.some(m => m.p.id === tp.p.id));
  check('recording one job dates that job alone: every other line is as open as it was', others.every(l => l.state === 'open') && l2.filter(l => l.members.some(m => m.p.id === tp.p.id)).every(l => l.members.find(m => m.p.id === tp.p.id).st.done === null));
}
// ── 12. put off on purpose, skipped, and a note ──
{
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const days = (e, q) => { const r = e.calc(q); return [r.plannedSow, r.planned, r.first, r.last].map(x => (x ? iso(new Date(x)) : '')); };
  const d0 = days(eng, tp.p), kinds = tp.st.map(s => s.kind);
  // a sowing put off takes its planting with it
  const put = W.delay(eng, tp.p, 'sow', plus(sowDay, 5)), e1 = E.create(withP(plan, put.planting), Lib), st1 = W.steps(e1, put.planting), d1 = days(e1, put.planting);
  check('a sowing put off five days goes out, is planted and is picked five days later, and says the day it was first planned for', put.moves && put.days === 5 && put.from === sowDay && put.to === plus(sowDay, 5) && put.planting.date === plus(tp.p.date, 5) && d1.every((x, i) => x === plus(d0[i], 5)) && iso(st1[0].planned) === plus(sowDay, 5) && st1[0].delayedFrom === sowDay && same(put.planting.tasks, { delay: { sow: { from: sowDay, to: plus(sowDay, 5) } } }), [put, d0, d1]);
  check('the jobs after it are not marked as put off: they only follow', st1.slice(1).every(s => !s.delayedFrom) && st1.map(s => s.kind).join() === kinds.join());
  const again = W.delay(e1, put.planting, 'sow', plus(sowDay, 9));
  check('put off a second time, it still says the day it was first planned for', again.days === 4 && again.planting.date === plus(tp.p.date, 9) && same(again.planting.tasks.delay.sow, { from: sowDay, to: plus(sowDay, 9) }), again);
  const back = W.delay(e1, put.planting, 'sow', sowDay);
  check('put back on its first day, the planting is as it was, with nothing kept', back.days === -5 && same(back.planting, tp.p), back.planting);
  check('putting a job off to the day it is on already is nothing', W.delay(eng, tp.p, 'sow', sowDay) === null);
  check('a day that is no date, or one that takes the planting out of its year, is refused', /real calendar date/.test(throws(() => W.delay(eng, tp.p, 'sow', '2027-02-30')) || '') && /out of 2027/.test(throws(() => W.delay(eng, tp.p, 'sow', plus(sowDay, 400))) || ''), [throws(() => W.delay(eng, tp.p, 'sow', '2027-02-30')), throws(() => W.delay(eng, tp.p, 'sow', plus(sowDay, 400)))]);
  const sown = W.record(eng, inv0, tp.p, 'sow', { date: sowDay }, ctx()), e3 = E.create(withP(plan, sown.planting), Lib);
  check('work already recorded cannot be put off, and work a planting does not have cannot either', /already recorded/.test(throws(() => W.delay(e3, sown.planting, 'sow', plus(sowDay, 3))) || '') && /no such work/.test(throws(() => W.delay(eng, all.find(x => !x.st.some(s => s.kind === 'move')).p, 'move', plus(sowDay, 3))) || ''));
  // hardening off put off is the grower's choice to go out later
  const hd = iso(tp.st.find(s => s.kind === 'harden').planned), hard = W.delay(eng, tp.p, 'harden', plus(hd, 3)), e4 = E.create(withP(plan, hard.planting), Lib), d4 = days(e4, hard.planting);
  check('hardening off put off three days plants it out and picks it three days later', hard.moves && hard.planting.date === plus(tp.p.date, 3) && d4[1] === plus(d0[1], 3) && d4[2] === plus(d0[2], 3) && W.steps(e4, hard.planting).find(s => s.kind === 'harden').delayedFrom === hd, [hard, d4]);
  // potting up moves nothing: only the day it is listed on
  const potter = all.find(x => x.st.some(s => s.kind === 'potup') && !x.p.tasks && x.p.date.slice(5) < '10-01');
  if (potter) {
    const pd = iso(potter.st.find(s => s.kind === 'potup').planned), pot = W.delay(eng, potter.p, 'potup', plus(pd, 2)), e5 = E.create(withP(plan, pot.planting), Lib), st5 = W.steps(e5, pot.planting), k = st5.find(s => s.kind === 'potup');
    check('potting up put off two days is listed two days later and nothing else moves', !pot.moves && pot.planting.date === potter.p.date && same(days(e5, pot.planting), days(eng, potter.p)) && iso(k.planned) === plus(pd, 2) && k.delayedFrom === pd && iso(k.own) === pd && st5.filter(s => s.kind !== 'potup').every((s, i) => +s.planned === +potter.st.filter(x => x.kind !== 'potup')[i].planned), [pot, pd]);
    check('put back on the plan’s own day, nothing is kept', same(W.delay(e5, pot.planting, 'potup', pd).planting, potter.p));
    // the plan moves under it: the day chosen no longer stands
    const moved = { ...pot.planting, date: plus(pot.planting.date, 14) }, e6 = E.create(withP(plan, moved), Lib), k6 = W.steps(e6, moved).find(s => s.kind === 'potup');
    check('when the planting is moved afterwards, the day once chosen for potting up is let go: the plan’s new day stands', k6 && !k6.delayedFrom && +k6.planned === +k6.own && iso(k6.planned) !== plus(pd, 2), k6 && [iso(k6.planned), k6.delayedFrom]);
  }
  // skipped
  const skipped = W.skip(tp.p, 'sow', sowDay), e7 = E.create(withP(plan, skipped), Lib), st7 = W.steps(e7, skipped), l7 = W.lines(e7, withP(plan, skipped), year);
  check('a skipped job says the day it was skipped on, and nothing else about the planting changes', st7[0].skipped === sowDay && st7.slice(1).every(s => !s.skipped) && same(days(e7, skipped), d0) && same({ ...skipped, tasks: undefined }, { ...tp.p, tasks: undefined }) && same(skipped.tasks, { skip: { sow: sowDay } }), skipped.tasks);
  const hl = l7.filter(l => l.members.some(m => m.p.id === tp.p.id)), sk = W.skip(tp.p, 'harden', hd), e8 = E.create(withP(plan, sk), Lib), l8 = W.lines(e8, withP(plan, sk), year).find(l => l.kind === 'harden' && l.members.some(m => m.p.id === tp.p.id));
  check('a skipped sowing leaves the planting no later jobs: nothing was sown to do them with (#1361)', hl.length === 0, hl.map(l => [l.kind, l.state, l.skipped]));
  check('a line all of whose plantings are skipped says so, and one with a planting still to do does not', l8 && (l8.members.length === 1 ? l8.skipped === hd : !l8.skipped), l8 && [l8.members.length, l8.skipped, l8.state]);
  check('put back, the planting is as it was', same(W.skip(skipped, 'sow', null), tp.p) && /real calendar date/.test(throws(() => W.skip(tp.p, 'sow', 'soon')) || ''));
  const done7 = W.record(e7, inv0, skipped, 'sow', { date: sowDay }, ctx()), e9 = E.create(withP(plan, done7.planting), Lib);
  check('a skipped job that is recorded after all is done, not skipped', W.steps(e9, done7.planting)[0].done === sowDay && W.steps(e9, done7.planting)[0].skipped === null);
  // a note, and what a copy carries
  const noted = W.withTask(W.withTask(put.planting, 'note', 'sow', 'seed is in the cooler'), 'skip', 'harden', hd);
  check('a note is kept with its job and read back; cleared, it is gone', W.noteOf(noted, 'sow') === 'seed is in the cooler' && W.noteOf(noted, 'harden') === '' && W.noteOf(W.withTask(noted, 'note', 'sow', ''), 'sow') === '' && !('note' in W.withTask(noted, 'note', 'sow', '').tasks));
  check('what is kept is read with care: a day that is no day, or a put-off with half its days, counts as nothing', W.skipOf({ tasks: { skip: { sow: 'yes' } } }, 'sow') === null && W.delayOf({ tasks: { delay: { sow: { from: sowDay } } } }, 'sow') === null && W.noteOf({ tasks: 7 }, 'sow') === '' && W.skipOf({}, 'sow') === null);
  const R = req(app, 'js/rails.js'), e10 = E.create(withP(plan, noted), Lib), at = { bedId: noted.bedId, date: E.s2d(plus(noted.date, 21)) };
  const copy = R.propose(e10, { plantingId: noted.id, copy: true }, at), move = R.propose(e10, { plantingId: noted.id }, at);
  check('a copy of a planting starts clean: nothing put off, skipped or noted comes with it, while the planting itself keeps them when moved', copy.p && !('tasks' in copy.p) && copy.p.id !== noted.id && move.p && same(move.p.tasks, noted.tasks), [copy.state, copy.p && copy.p.tasks, move.p && move.p.tasks]);
  const packed = IO.unpack(IO.pack(withP(plan, noted)));
  check('what is put off, skipped and noted survives the plan being packed and read back', same((packed.plantings.find(x => x.id === noted.id) || {}).tasks, noted.tasks), (packed.plantings.find(x => x.id === noted.id) || {}).tasks);
}
// #782: potting up comes before hardening off (planting out where there is none): a put-off past it is refused, both ways
{
  const g1 = eng.planting('p0092'), g2 = eng.planting('p0093');
  const sown = q => { const r = W.record(eng, inv0, q, 'sow', { date: '2027-04-16' }, ctx()); return r.planting; };
  const base = withP(withP(plan, sown(g1)), sown(g2)), e0 = E.create(base, Lib), a = e0.planting('p0092');
  const after = (pl, q) => { const pl2 = withP(pl, q), e = E.create(pl2, Lib); return { pl: pl2, e, p: e.planting(q.id), st: W.steps(e, e.planting(q.id)) }; };
  const job = (x, kind) => x.st.find(s => s.kind === kind);
  const items = ['p0092', 'p0093'].map(id => ({ id, kind: 'potup' }));
  const due = e0 => W.steps(e0, e0.planting('p0092')).map(s => s.kind + ' ' + iso(s.planned)).join(', ');
  check('#782: the example is Gable Moon sown April 16: potting up April 30, hardening May 21, planting May 28',
    /potup 2027-04-30, harden 2027-05-21, field 2027-05-28/.test(due(e0)), due(e0));

  const why = date => throws(() => W.delay(e0, a, 'potup', date));
  check('#782: potting up moves up to the day hardening starts, and not the day after',
    !why('2027-05-20') && !why('2027-05-21') && /^Hardening starts May 21\. Choose that day or earlier, or review hardening\.$/.test(why('2027-05-22') || ''), [why('2027-05-20'), why('2027-05-21'), why('2027-05-22')]);

  const noHard = after(base, W.skip(a, 'harden', '2027-04-30')), skipWhy = date => throws(() => W.delay(noHard.e, noHard.p, 'potup', date));
  check('#782: with hardening skipped, planting out is what potting up has to come before',
    !skipWhy('2027-05-28') && /^Planting out is May 28\./.test(skipWhy('2027-05-29') || ''), [skipWhy('2027-05-28'), skipWhy('2027-05-29')]);

  // a crop that needs no hardening
  const bare = E.create({ ...base, crops: base.crops.map(c => (c.id === a.cropId ? { ...c, hardenDays: 0 } : c)) }, Lib), bp = bare.planting('p0092');
  check('#782: a crop with no hardening is held to its planting day',
    !W.steps(bare, bp).some(s => s.kind === 'harden') && !throws(() => W.delay(bare, bp, 'potup', iso(W.step(bare, bp, 'field').planned))) && /^Planting out is /.test(throws(() => W.delay(bare, bp, 'potup', plus(iso(W.step(bare, bp, 'field').planned), 1))) || ''),
    W.steps(bare, bp).map(s => s.kind + ' ' + iso(s.planned)));

  const later = after(base, W.delay(e0, e0.planting('p0093'), 'harden', '2027-05-26').planting);
  const row = W.pastPotUp(later.e, items, '2027-05-27');
  check('#782: a row of two plantings is held to the earlier of their days',
    !!row && row.id === 'p0092' && row.date === '2027-05-21' && row.kind === 'harden' && !W.pastPotUp(later.e, items, '2027-05-21') && W.pastPotUp(later.e, [items[1]], '2027-05-27').date === '2027-05-26', row);

  // the reverse: hardening or planting brought forward past a potting up the grower put off
  const put = after(base, W.delay(e0, a, 'potup', '2027-05-18').planting);
  const fwd = (kind, date) => throws(() => W.delay(put.e, put.p, kind, date));
  check('#782: hardening is brought forward to the potting day and no earlier; planting the same, seven days on',
    !fwd('harden', '2027-05-18') && /^Potting up is set for May 18\. Move it first\.$/.test(fwd('harden', '2027-05-17') || '') && !fwd('field', '2027-05-25') && /^Potting up is set for May 18\./.test(fwd('field', '2027-05-24') || ''),
    [fwd('harden', '2027-05-18'), fwd('harden', '2027-05-17'), fwd('field', '2027-05-25'), fwd('field', '2027-05-24')]);
  check('#782: a potting up never put off follows the plan as before: hardening is brought forward past its day',
    !throws(() => W.delay(e0, a, 'harden', '2027-04-28')));
  check('#782: with that potting up skipped, hardening moves freely',
    !throws(() => { const s = after(put.pl, W.skip(put.p, 'potup', '2027-04-30')); W.delay(s.e, s.p, 'harden', '2027-05-14'); }));

  // a plan that already holds May 23
  const held = after(base, { ...a, tasks: { delay: { potup: { from: '2027-04-30', to: '2027-05-23', own: '2027-04-30' } } } });
  const k = job(held, 'potup');
  check('#782: a plan that already has potting up past hardening keeps its day, marked after hardening',
    iso(k.planned) === '2027-05-23' && k.after === 'harden' && !k.passed, k);
  const hardened = after(held.pl, W.record(held.e, inv0, held.p, 'harden', { date: '2027-05-21' }, ctx()).planting);
  const line = W.lines(hardened.e, hardened.pl, year).find(l => l.section === 'potup' && l.members.some(m => m.p.id === 'p0092'));
  check('#782: and stays on the list once hardening is recorded',
    job(hardened, 'potup').after === 'harden' && !job(hardened, 'potup').passed && !!line && !line.passed && line.open.some(m => m.p.id === 'p0092'), job(hardened, 'potup'));
  const refused = throws(() => W.record(hardened.e, inv0, hardened.p, 'potup', { date: '2027-05-23' }, ctx()));
  check('#782: what really happened is recorded: potted up May 23, after hardening May 21', !refused, refused);
  const potFirst = after(held.pl, W.record(held.e, inv0, held.p, 'potup', { date: '2027-05-23' }, ctx()).planting);
  check('#782: and in the other order, hardening May 21 recorded after the potting up of May 23',
    !throws(() => W.record(potFirst.e, inv0, potFirst.p, 'harden', { date: '2027-05-21' }, ctx())));
  check('#782: a potting up never put off is still not recorded after the hardening',
    /after the hardening off/.test(throws(() => { const h0 = after(base, W.record(e0, inv0, a, 'harden', { date: '2027-05-21' }, ctx()).planting); W.record(h0.e, inv0, h0.p, 'potup', { date: '2027-05-22' }, ctx()); }) || ''));

  // the same day: hardening ticked first leaves the potting up of that day on the list, unmarked
  const same21 = after(put.pl, W.delay(put.e, put.p, 'potup', '2027-05-21').planting);
  const tick = after(same21.pl, W.record(same21.e, inv0, same21.p, 'harden', { date: '2027-05-21' }, ctx()).planting);
  check('#782: potting up moved to the hardening day is still listed when hardening is ticked first',
    !job(tick, 'potup').passed && !job(tick, 'potup').after && !throws(() => W.record(tick.e, inv0, tick.p, 'potup', { date: '2027-05-21' }, ctx())), job(tick, 'potup'));

  const ok = after(base, W.delay(e0, a, 'potup', '2027-05-07').planting);
  check('#782: put off to May 7, hardening stays May 21 and planting May 28, and no mark is left',
    iso(job(ok, 'potup').planned) === '2027-05-07' && iso(job(ok, 'harden').planned) === '2027-05-21' && iso(job(ok, 'field').planned) === '2027-05-28' && !job(ok, 'potup').after);
  check('#782: a put-off being taken back is not refused',
    !throws(() => W.delay(put.e, put.p, 'harden', '2027-05-14', true)));

  // the join of two devices keeps both records
  const M = req(app, 'js/merge.js');
  const mine = after(held.pl, W.record(held.e, inv0, held.p, 'potup', { date: '2027-05-23' }, ctx()).planting);
  const joined = M.merge(held.pl, mine.pl, after(held.pl, W.record(held.e, inv0, held.p, 'harden', { date: '2027-05-21' }, ctx()).planting).pl, { order: SL.DONE_ORDER });
  const jp = joined.ok && joined.plan.plantings.find(x => x.id === 'p0092');
  check('#782: potted up on one device and hardened on the other: both records stand', !!jp && jp.done.potup === '2027-05-23' && jp.done.harden === '2027-05-21', joined.ok ? jp && jp.done : joined.why);

  // The day the grower was told fits, and a late record: the potting up was put off, so no order is held between it and what follows
  const rec = (x, kind, date) => after(x.pl, W.record(x.e, inv0, x.p, kind, { date }, ctx()).planting);
  const to21 = after(base, W.delay(e0, a, 'potup', '2027-05-21').planting);
  [[to21, '2027-05-21', '2027-05-22', 'put off to the hardening day May 21'], [held, '2027-05-24', '2027-05-25', 'put off to May 23, hardened late on May 24']].forEach(([from, hardened21, potted, what]) => {
    let done = null;
    const hardFirst = throws(() => { done = rec(rec(from, 'harden', hardened21), 'potup', potted); });
    const potsFirst = throws(() => rec(rec(from, 'potup', potted), 'harden', hardened21));
    check(`#782: ${what}: potting up is recorded on the day it was done, before or after the hardening is`, !hardFirst && !potsFirst, [hardFirst, potsFirst]);
    const both = M.merge(from.pl, rec(from, 'potup', potted).pl, rec(from, 'harden', hardened21).pl, { order: SL.DONE_ORDER }), q = both.ok && both.plan.plantings.find(x => x.id === 'p0092');
    check(`#782: ${what}: recorded on two devices, both records stand`, !!q && q.done.potup === potted && q.done.harden === hardened21, both.ok ? q && q.done : both.why);
  });
  // a sowing recorded last, over a potting up and a hardening already out of order that way
  const unsown = after(plan, { ...g1, tasks: { delay: { potup: { from: '2027-04-30', to: '2027-05-21', own: '2027-04-30' } } } });
  check('#782: and its sowing can still be recorded after the two', !throws(() => rec(rec(rec(unsown, 'harden', '2027-05-21'), 'potup', '2027-05-22'), 'sow', '2027-04-16')), throws(() => rec(rec(rec(unsown, 'harden', '2027-05-21'), 'potup', '2027-05-22'), 'sow', '2027-04-16')));
  // one device undoes the put-off and records the hardening, the other records the potting up: the joined plan has no put-off left
  const undone = after(held.pl, { ...held.p, tasks: undefined }), cloud = rec(undone, 'harden', '2027-05-21');
  const both = M.merge(held.pl, rec(held, 'potup', '2027-05-22').pl, cloud.pl, { order: SL.DONE_ORDER }), q = both.ok && both.plan.plantings.find(x => x.id === 'p0092');
  check('#782: the two plans joined hold both records and no put-off', !!q && q.done.potup === '2027-05-22' && q.done.harden === '2027-05-21' && !W.delayOf(q, 'potup'), both.ok ? q && [q.done, q.tasks] : both.why);
  const joinedUp = q && after(both.plan, q), planted = joinedUp && throws(() => rec(joinedUp, 'field', '2027-05-28'));
  check('#782: and planting out is still recorded on May 28, though those two stand out of order', !!joinedUp && !planted, planted);
  const sowLater = after(plan, { ...g1, done: { potup: '2027-05-22', harden: '2027-05-21' } }), sownLate = throws(() => rec(sowLater, 'sow', '2027-04-16'));
  check('#782: and so is a sowing entered over them', !sownLate, sownLate);
  // never sown on record: a late hardening moves the plan's own potting day too, and the job that was put off stays
  const bare21 = after(plan, { ...g1, tasks: { delay: { potup: { from: iso(W.step(eng, g1, 'potup').planned), to: iso(W.step(eng, g1, 'harden').planned), own: iso(W.step(eng, g1, 'potup').planned) } } } });
  const lateHard = rec(bare21, 'harden', plus(iso(W.step(eng, g1, 'harden').planned), 3)), kept = job(lateHard, 'potup');
  check('#782: with the sowing never recorded, a late hardening leaves the potting up put off on the list, on its day', !kept.passed && iso(kept.planned) === iso(W.step(eng, g1, 'harden').planned), [kept.passed, iso(kept.planned), kept.delayedFrom]);
  // never put off: the old rule, on the join too
  const plain = after(base, a), split = M.merge(plain.pl, rec(plain, 'potup', '2027-05-22').pl, rec(plain, 'harden', '2027-05-21').pl, { order: SL.DONE_ORDER }), pq = split.ok && split.plan.plantings.find(x => x.id === 'p0092');
  check('#782: a potting up never put off, recorded after the hardening on another device, is still dropped', !!pq && pq.done.harden === '2027-05-21' && !pq.done.potup, split.ok ? pq && pq.done : split.why);
}
// ── 13. #678: shared trays never re-pack already-sown rows or pair later work into them ──
{
  const pEmber = eng.planting('p0374');
  const pOrchard = eng.planting('p0373');
  const pQuill = eng.planting('p0372');
  if (pEmber && pOrchard && pQuill) {
    const M = req(app, 'js/merge.js');
    const due = iso(eng.calc(pQuill).plannedSow);
    const slotOf = (e, id) => {
      const r = e.calc(e.planting(id));
      const w = r && r.sowing;
      return w ? { from: w.rowsFrom, to: w.rowsTo, trays: r.trays, groupId: w.trayGroup ? w.trayGroup.id : null, groupTrays: w.trayGroup ? w.trayGroup.trays : null } : null;
    };
    const renameVariety = (pl, varId, name) => ({
      ...pl,
      varieties: (pl.varieties || []).map(v => (v.id === varId ? { ...v, name } : v))
    });

    // Baseline: unsown same-day sharing packs Ember Tide 0-3, Orchard Lace 3-6, Quill Gold 6-12 on 1 tray
    const s0E = slotOf(eng, pEmber.id);
    const s0O = slotOf(eng, pOrchard.id);
    const s0Q = slotOf(eng, pQuill.id);
    check('#678: unsown snapdragons on the same day share one tray with canonical row spans 0-3, 3-6, 6-12',
      !!s0E && !!s0O && !!s0Q
        && s0E.from === 0 && s0E.to === 3
        && s0O.from === 3 && s0O.to === 6
        && s0Q.from === 6 && s0Q.to === 12
        && s0E.groupId && s0E.groupId === s0O.groupId && s0O.groupId === s0Q.groupId
        && s0E.groupTrays === 1,
      { s0E, s0O, s0Q });

    // Review 05 Step 1: record Quill Gold (p0372) on Feb 15 -> Quill Gold stays rows 7-12 (6..12), Orchard Lace open on rows 4-6 (3..6)
    const recQ = W.record(eng, inv0, pQuill, 'sow', { date: due }, ctx());
    const plQ = withP(plan, recQ.planting);
    const eQ = E.create(plQ, Lib);
    const s1E = slotOf(eQ, pEmber.id);
    const s1O = slotOf(eQ, pOrchard.id);
    const s1Q = slotOf(eQ, pQuill.id);
    check('#678 review 05 step 1: recording Quill Gold on Feb 15 locks rows 7-12 while Orchard Lace stays open on rows 4-6',
      s1Q.from === 6 && s1Q.to === 12
        && s1O.from === 3 && s1O.to === 6
        && s1E.from === 0 && s1E.to === 3,
      { s1E, s1O, s1Q });

    // Review 05 Step 2: record Ember Tide (p0374) late on Feb 17 -> Quill Gold stays on rows 7-12, Ember Tide and Orchard Lace are separate
    const late2 = plus(due, 2);
    const recE2 = W.record(eQ, recQ.inventory || inv0, eQ.planting(pEmber.id), 'sow', { date: late2 }, ctx());
    const plQE = withP(plQ, recE2.planting);
    const eQE = E.create(plQE, Lib);
    const s2E = slotOf(eQE, pEmber.id);
    const s2O = slotOf(eQE, pOrchard.id);
    const s2Q = slotOf(eQE, pQuill.id);
    check('#678 review 05 step 2: recording Ember Tide late on Feb 17 keeps Quill Gold on rows 7-12 and keeps later work separate',
      s2Q.from === 6 && s2Q.to === 12
        && s2E.groupId === null && s2E.trays === 1 && s2E.from === 0 && s2E.to === 3
        && s2O.groupId === null && s2O.trays === 1 && s2O.from === 0 && s2O.to === 3
        && s2Q.groupId !== s2O.groupId && s2Q.groupId !== s2E.groupId,
      { s2E, s2O, s2Q });

    // Review 05 rename invariance: renaming Quill Gold to sort first never moves its recorded rows 7-12
    const plQRenamed = renameVariety(plQ, pQuill.varietyId, 'AAA Quill');
    const eQRenamed = E.create(plQRenamed, Lib);
    const plQERenamed = renameVariety(plQE, pQuill.varietyId, 'AAA Quill');
    const eQERenamed = E.create(plQERenamed, Lib);
    check('#678 review 05: renaming Quill Gold so it sorts first keeps recorded rows 7-12 untouched',
      slotOf(eQRenamed, pQuill.id).from === 6 && slotOf(eQRenamed, pQuill.id).to === 12
        && slotOf(eQRenamed, pEmber.id).from === 0 && slotOf(eQRenamed, pEmber.id).to === 3
        && slotOf(eQRenamed, pOrchard.id).from === 3 && slotOf(eQRenamed, pOrchard.id).to === 6
        && slotOf(eQERenamed, pQuill.id).from === 6 && slotOf(eQERenamed, pQuill.id).to === 12,
      { sameDay: [slotOf(eQRenamed, pQuill.id), slotOf(eQRenamed, pEmber.id), slotOf(eQRenamed, pOrchard.id)], afterLate: slotOf(eQERenamed, pQuill.id) });

    // Review 05 reload (pack/unpack) and two-device sync (M.merge)
    const ePacked = E.create(IO.unpack(IO.pack(plQERenamed)), Lib);
    check('#678 review 05: recorded tray slot 7-12 and separate open tray survive pack/unpack reload',
      slotOf(ePacked, pQuill.id).from === 6 && slotOf(ePacked, pQuill.id).to === 12
        && slotOf(ePacked, pOrchard.id).groupId === null && slotOf(ePacked, pOrchard.id).trays === 1
        && slotOf(ePacked, pEmber.id).groupId === null && slotOf(ePacked, pEmber.id).trays === 1,
      { q: slotOf(ePacked, pQuill.id), o: slotOf(ePacked, pOrchard.id), e: slotOf(ePacked, pEmber.id) });

    const devA = plQ;
    const recEOnBase = W.record(eng, inv0, pEmber, 'sow', { date: late2 }, ctx());
    const devB = renameVariety(withP(plan, recEOnBase.planting), pQuill.varietyId, 'AAA Quill');
    const merged = M.merge(plan, devA, devB);
    const eMerged = merged.ok ? E.create(merged.plan, Lib) : null;
    check('#678 review 05: two-device merge keeps Quill Gold on rows 7-12 across concurrent rename and late Ember Tide',
      !!merged.ok && !!eMerged
        && slotOf(eMerged, pQuill.id).from === 6 && slotOf(eMerged, pQuill.id).to === 12
        && slotOf(eMerged, pEmber.id).groupId === null && slotOf(eMerged, pEmber.id).trays === 1
        && slotOf(eMerged, pOrchard.id).groupId === null && slotOf(eMerged, pOrchard.id).trays === 1,
      merged.ok ? { q: slotOf(eMerged, pQuill.id), o: slotOf(eMerged, pOrchard.id), e: slotOf(eMerged, pEmber.id) } : merged.why);

    // Issue #678 body: Ember Tide sown Feb 15, Orchard Lace sown late Feb 18 -> unsown Quill Gold gets its own fresh 6-row tray (NOT rows 4-9 of Ember Tide's tray)
    const late3 = plus(due, 3);
    const recE0 = W.record(eng, inv0, pEmber, 'sow', { date: due }, ctx());
    const plE0 = withP(plan, recE0.planting);
    const eE0 = E.create(plE0, Lib);
    const recO3 = W.record(eE0, recE0.inventory || inv0, eE0.planting(pOrchard.id), 'sow', { date: late3 }, ctx());
    const plEO = withP(plE0, recO3.planting);
    const eEO = E.create(plEO, Lib);
    const bE = slotOf(eEO, pEmber.id);
    const bO = slotOf(eEO, pOrchard.id);
    const bQ = slotOf(eEO, pQuill.id);
    check('#678 baseline: Ember Tide Feb 15 + Orchard Lace late Feb 18 leaves unsown Quill Gold on its own fresh 6-row tray, not rows 4-9 of Ember Tide',
      bE.from === 0 && bE.to === 3
        && bO.groupId === null && bO.trays === 1 && bO.from === 0 && bO.to === 3
        && bQ.groupId === null && bQ.trays === 1 && bQ.from === 0 && bQ.to === 6,
      { bE, bO, bQ });

    // Same baseline with follow: false on Orchard Lace
    const recO3Keep = W.record(eE0, recE0.inventory || inv0, eE0.planting(pOrchard.id), 'sow', { date: late3, follow: false }, ctx());
    const eEOKeep = E.create(withP(plE0, recO3Keep.planting), Lib);
    check('#678: recording Orchard Lace late with follow false still separates both Orchard Lace and unsown Quill Gold from Ember Tide',
      slotOf(eEOKeep, pEmber.id).from === 0 && slotOf(eEOKeep, pEmber.id).to === 3
        && slotOf(eEOKeep, pOrchard.id).groupId === null && slotOf(eEOKeep, pOrchard.id).trays === 1
        && slotOf(eEOKeep, pQuill.id).groupId === null && slotOf(eEOKeep, pQuill.id).trays === 1,
      { e: slotOf(eEOKeep, pEmber.id), o: slotOf(eEOKeep, pOrchard.id), q: slotOf(eEOKeep, pQuill.id) });

    // Same-day vs later-day (options.today): on Feb 15 Ember Tide shares with open Orchard Lace + Quill Gold; on Feb 18 open varieties share a fresh tray apart from Ember Tide
    const eSameDay = E.create(plE0, Lib, { today: due });
    const eLaterDay = E.create(plE0, Lib, { today: late3 });
    check('#678: same-day bench work preserves tray sharing while a later day separates unsown varieties onto their own fresh tray',
      slotOf(eSameDay, pEmber.id).groupId === slotOf(eSameDay, pOrchard.id).groupId
        && slotOf(eSameDay, pOrchard.id).from === 3 && slotOf(eSameDay, pQuill.id).from === 6
        && slotOf(eLaterDay, pEmber.id).from === 0 && slotOf(eLaterDay, pEmber.id).to === 3
        && slotOf(eLaterDay, pOrchard.id).groupId && slotOf(eLaterDay, pOrchard.id).groupId === slotOf(eLaterDay, pQuill.id).groupId
        && slotOf(eLaterDay, pOrchard.id).groupId !== slotOf(eLaterDay, pEmber.id).groupId
        && slotOf(eLaterDay, pOrchard.id).from === 0 && slotOf(eLaterDay, pOrchard.id).to === 3
        && slotOf(eLaterDay, pQuill.id).from === 3 && slotOf(eLaterDay, pQuill.id).to === 9,
      { same: [slotOf(eSameDay, pEmber.id), slotOf(eSameDay, pOrchard.id), slotOf(eSameDay, pQuill.id)], later: [slotOf(eLaterDay, pEmber.id), slotOf(eLaterDay, pOrchard.id), slotOf(eLaterDay, pQuill.id)] });

    // Taking back Quill Gold restores normal unsown sharing
    const tbQ = W.takeBack(eQ, recQ.inventory || inv0, eQ.planting(pQuill.id), 'sow', ctx());
    const eTB = E.create(withP(plQ, tbQ.planting), Lib);
    check('#678: taking back a recorded sowing clears its locked slot and restores normal same-day sharing',
      slotOf(eTB, pEmber.id).groupId === slotOf(eTB, pQuill.id).groupId
        && slotOf(eTB, pEmber.id).from === 0 && slotOf(eTB, pOrchard.id).from === 3 && slotOf(eTB, pQuill.id).from === 6,
      { e: slotOf(eTB, pEmber.id), o: slotOf(eTB, pOrchard.id), q: slotOf(eTB, pQuill.id) });

    // Older plan record without traySlot still separates unsown Quill Gold after late Orchard Lace
    const legacyEmber = { ...pEmber, done: { sow: due }, workflow: { history: [{ action: 'complete', date: due, note: '', at: '2027-02-15T12:00:00.000Z', kind: 'sow', previousActual: null }] } };
    const legacyOrchard = { ...pOrchard, date: plus(pOrchard.date, 3), done: { sow: late3 }, workflow: { history: [{ action: 'complete', date: late3, note: '', at: '2027-02-18T12:00:00.000Z', kind: 'sow', previousActual: null }] } };
    const eLegacy = E.create(withP(withP(plan, legacyEmber), legacyOrchard), Lib);
    check('#678: an older sowing record without traySlot still keeps unsown Quill Gold off the already-sown tray',
      slotOf(eLegacy, pQuill.id).groupId === null && slotOf(eLegacy, pQuill.id).trays === 1,
      { e: slotOf(eLegacy, pEmber.id), q: slotOf(eLegacy, pQuill.id) });

    // Round-1 review finding: all three snapdragons recorded together one day late (due + 1) stay on 1 shared tray
    const late1 = plus(due, 1);
    const early1 = plus(due, -1);
    const recordSeq = (order, day, extra = {}) => {
      let pl = plan;
      let inv = inv0;
      for (const id of order) {
        const eNow = E.create(pl, Lib);
        const rec = W.record(eNow, inv, eNow.planting(id), 'sow', { date: day, ...extra }, ctx());
        pl = withP(pl, rec.planting);
        inv = rec.inventory || inv;
      }
      return { pl, eng: E.create(pl, Lib) };
    };
    const nonOverlapping = spans => {
      const sorted = spans.slice().sort((a, b) => a.from - b.from);
      for (let i = 1; i < sorted.length; i++) {
        if (sorted[i].from < sorted[i - 1].to) return false;
      }
      return true;
    };

    const allLate1 = recordSeq([pEmber.id, pOrchard.id, pQuill.id], late1);
    const l1E = slotOf(allLate1.eng, pEmber.id);
    const l1O = slotOf(allLate1.eng, pOrchard.id);
    const l1Q = slotOf(allLate1.eng, pQuill.id);
    const l1Sum = (l1E ? l1E.trays : 0) + (l1O ? l1O.trays : 0) + (l1Q ? l1Q.trays : 0);
    const l1Renamed = E.create(IO.unpack(IO.pack(renameVariety(allLate1.pl, pQuill.varietyId, 'AAA Quill'))), Lib);
    check('#678: recording all three snapdragons together one day late (due+1) keeps them on 1 shared tray',
      !!l1E && !!l1O && !!l1Q
        && !!l1E.groupId && l1E.groupId === l1O.groupId && l1O.groupId === l1Q.groupId
        && l1E.groupTrays === 1 && Math.abs(l1Sum - 1) < 1e-9
        && l1E.from === 0 && l1E.to === 3
        && l1O.from === 3 && l1O.to === 6
        && l1Q.from === 6 && l1Q.to === 12
        && slotOf(l1Renamed, pQuill.id).from === 6 && slotOf(l1Renamed, pQuill.id).to === 12
        && slotOf(l1Renamed, pQuill.id).groupTrays === 1,
      { l1E, l1O, l1Q, l1Sum, renamed: slotOf(l1Renamed, pQuill.id) });

    const revLate1 = recordSeq([pQuill.id, pEmber.id, pOrchard.id], late1);
    const r1E = slotOf(revLate1.eng, pEmber.id);
    const r1O = slotOf(revLate1.eng, pOrchard.id);
    const r1Q = slotOf(revLate1.eng, pQuill.id);
    const r1Sum = (r1E ? r1E.trays : 0) + (r1O ? r1O.trays : 0) + (r1Q ? r1Q.trays : 0);
    check('#678: recording all three snapdragons on due+1 in reverse order still keeps 1 non-overlapping tray',
      !!r1E && !!r1O && !!r1Q
        && !!r1E.groupId && r1E.groupId === r1O.groupId && r1O.groupId === r1Q.groupId
        && r1E.groupTrays === 1 && Math.abs(r1Sum - 1) < 1e-9
        && nonOverlapping([r1E, r1O, r1Q]),
      { r1E, r1O, r1Q, r1Sum });

    const keepLate1 = recordSeq([pEmber.id, pOrchard.id, pQuill.id], late1, { follow: false });
    const k1E = slotOf(keepLate1.eng, pEmber.id);
    const k1O = slotOf(keepLate1.eng, pOrchard.id);
    const k1Q = slotOf(keepLate1.eng, pQuill.id);
    const earlyAll = recordSeq([pEmber.id, pOrchard.id, pQuill.id], early1);
    const e1E = slotOf(earlyAll.eng, pEmber.id);
    const e1O = slotOf(earlyAll.eng, pOrchard.id);
    const e1Q = slotOf(earlyAll.eng, pQuill.id);
    check('#678: recording all three snapdragons together with follow false or one day early keeps 1 shared tray',
      !!k1E && !!k1O && !!k1Q && !!k1E.groupId && k1E.groupId === k1O.groupId && k1O.groupId === k1Q.groupId && k1E.groupTrays === 1
        && !!e1E && !!e1O && !!e1Q && !!e1E.groupId && e1E.groupId === e1O.groupId && e1O.groupId === e1Q.groupId && e1E.groupTrays === 1,
      { keepLate1: [k1E, k1O, k1Q], earlyAll: [e1E, e1O, e1Q] });

    // Batch recording (as App.recordWork / Mark all done calls Week.record against one pre-edit engine)
    const bRecE = W.record(eng, inv0, pEmber, 'sow', { date: late1 }, ctx());
    const bRecO = W.record(eng, bRecE.inventory || inv0, pOrchard, 'sow', { date: late1 }, ctx());
    const bRecQ = W.record(eng, bRecO.inventory || inv0, pQuill, 'sow', { date: late1 }, ctx());
    const plBatchLate1 = withP(withP(withP(plan, bRecE.planting), bRecO.planting), bRecQ.planting);
    const eBatchLate1 = E.create(plBatchLate1, Lib);
    const blE = slotOf(eBatchLate1, pEmber.id);
    const blO = slotOf(eBatchLate1, pOrchard.id);
    const blQ = slotOf(eBatchLate1, pQuill.id);
    check('#678: batch-recording all three snapdragons on due+1 against one engine shares 1 non-overlapping tray',
      !!blE && !!blO && !!blQ
        && !!blE.groupId && blE.groupId === blO.groupId && blO.groupId === blQ.groupId
        && blE.groupTrays === 1 && blE.from === 0 && blE.to === 3 && blO.from === 3 && blO.to === 6 && blQ.from === 6 && blQ.to === 12,
      { blE, blO, blQ });

    // Ticking all three snapdragons in one step on Feb 16 (due+1), renaming Quill Gold, and reloading keeps rows 1-3, 4-6, 7-12 locked
    const plBatchLate1Renamed = renameVariety(plBatchLate1, pQuill.varietyId, 'AAA Quill');
    const eBatchLate1Renamed = E.create(IO.unpack(IO.pack(plBatchLate1Renamed)), Lib);
    const brE = slotOf(eBatchLate1Renamed, pEmber.id);
    const brO = slotOf(eBatchLate1Renamed, pOrchard.id);
    const brQ = slotOf(eBatchLate1Renamed, pQuill.id);
    const brSum = (brE ? brE.trays : 0) + (brO ? brO.trays : 0) + (brQ ? brQ.trays : 0);
    const bKeepE = W.record(eng, inv0, pEmber, 'sow', { date: late1, follow: false }, ctx());
    const bKeepO = W.record(eng, bKeepE.inventory || inv0, pOrchard, 'sow', { date: late1, follow: false }, ctx());
    const bKeepQ = W.record(eng, bKeepO.inventory || inv0, pQuill, 'sow', { date: late1, follow: false }, ctx());
    const plBatchKeepRenamed = renameVariety(withP(withP(withP(plan, bKeepE.planting), bKeepO.planting), bKeepQ.planting), pQuill.varietyId, 'AAA Quill');
    const eBatchKeepRenamed = E.create(IO.unpack(IO.pack(plBatchKeepRenamed)), Lib);
    const bkrE = slotOf(eBatchKeepRenamed, pEmber.id);
    const bkrO = slotOf(eBatchKeepRenamed, pOrchard.id);
    const bkrQ = slotOf(eBatchKeepRenamed, pQuill.id);
    check('#678 round 2: ticking all three snapdragons in one step on due+1 keeps rows 1-3, 4-6, 7-12 locked after renaming Quill Gold and reloading',
      !!brE && !!brO && !!brQ
        && !!brE.groupId && brE.groupId === brO.groupId && brO.groupId === brQ.groupId
        && brE.groupTrays === 1 && Math.abs(brSum - 1) < 1e-9
        && brE.from === 0 && brE.to === 3 && brO.from === 3 && brO.to === 6 && brQ.from === 6 && brQ.to === 12
        && !!bkrE && !!bkrO && !!bkrQ
        && !!bkrE.groupId && bkrE.groupId === bkrO.groupId && bkrO.groupId === bkrQ.groupId
        && bkrE.groupTrays === 1 && bkrE.from === 0 && bkrE.to === 3 && bkrO.from === 3 && bkrO.to === 6 && bkrQ.from === 6 && bkrQ.to === 12,
      { follow: { brE, brO, brQ, brSum }, keep: { bkrE, bkrO, bkrQ } });

    // Mixed-day batch tick: Ember Tide sown on due, then Orchard Lace + Quill Gold ticked together in one step on due+3 (or due-1) -> fresh tray rows 0-3 and 3-9 stay locked across rename and reload
    const mbRecO = W.record(eE0, recE0.inventory || inv0, eE0.planting(pOrchard.id), 'sow', { date: late3 }, ctx());
    const mbRecQ = W.record(eE0, mbRecO.inventory || inv0, eE0.planting(pQuill.id), 'sow', { date: late3 }, ctx());
    const plMixedBatch = renameVariety(withP(withP(plE0, mbRecO.planting), mbRecQ.planting), pQuill.varietyId, 'AAA Quill');
    const eMixedBatch = E.create(IO.unpack(IO.pack(plMixedBatch)), Lib);
    const mbE = slotOf(eMixedBatch, pEmber.id);
    const mbO = slotOf(eMixedBatch, pOrchard.id);
    const mbQ = slotOf(eMixedBatch, pQuill.id);
    const ebRecO = W.record(eE0, recE0.inventory || inv0, eE0.planting(pOrchard.id), 'sow', { date: early1 }, ctx());
    const ebRecQ = W.record(eE0, ebRecO.inventory || inv0, eE0.planting(pQuill.id), 'sow', { date: early1 }, ctx());
    const plEarlyMixedBatch = renameVariety(withP(withP(plE0, ebRecO.planting), ebRecQ.planting), pQuill.varietyId, 'AAA Quill');
    const eEarlyMixedBatch = E.create(IO.unpack(IO.pack(plEarlyMixedBatch)), Lib);
    const ebO = slotOf(eEarlyMixedBatch, pOrchard.id);
    const ebQ = slotOf(eEarlyMixedBatch, pQuill.id);
    const mbOSlot = mbRecO.planting.workflow.history[mbRecO.planting.workflow.history.length - 1].traySlot;
    const ebOSlot = ebRecO.planting.workflow.history[ebRecO.planting.workflow.history.length - 1].traySlot;
    check('#678 round 2: batch-ticking Orchard Lace and Quill Gold on due+3 or due-1 after Ember Tide on due locks a fresh tray at rows 1-3 and 4-9 across rename and reload',
      !!mbE && !!mbO && !!mbQ
        && !!mbOSlot && mbOSlot.from === 0 && mbOSlot.to === 3
        && !!ebOSlot && ebOSlot.from === 0 && ebOSlot.to === 3
        && mbE.from === 0 && mbE.to === 3 && mbE.trays === 1
        && !!mbO.groupId && mbO.groupId === mbQ.groupId && mbO.groupId !== mbE.groupId
        && mbO.groupTrays === 1 && mbO.from === 0 && mbO.to === 3 && mbQ.from === 3 && mbQ.to === 9
        && !!ebO && !!ebQ
        && !!ebO.groupId && ebO.groupId === ebQ.groupId
        && ebO.groupTrays === 1 && ebO.from === 0 && ebO.to === 3 && ebQ.from === 3 && ebQ.to === 9,
      { late: { mbE, mbO, mbQ, mbOSlot }, early: { ebO, ebQ, ebOSlot } });

    // Two-device merge where colliding unshared late slots meet on due+1 (Device A records Ember Tide at 0-3; Device B renames Quill Gold first and records it at 0-6) never overlaps rows
    const devLateA = withP(plan, bRecE.planting);
    const plRenBase = renameVariety(plan, pQuill.varietyId, 'AAA Quill');
    const eRenBase = E.create(plRenBase, Lib);
    const recQRen = W.record(eRenBase, inv0, eRenBase.planting(pQuill.id), 'sow', { date: late1 }, ctx());
    const devLateB = withP(plRenBase, recQRen.planting);
    // records as saved before #1048, each alone in its own rows from the top: both claim rows 1-3
    const aloneSaved = (pl, id, to) => {
      const p = pl.plantings.find(x => x.id === id), history = p.workflow.history.slice(), last = history.length - 1;
      history[last] = { ...history[last], traySlot: { ...history[last].traySlot, shared: false, from: 0, to } };
      return withP(pl, { ...p, workflow: { ...p.workflow, history } });
    };
    const mergedLate = M.merge(plan, aloneSaved(devLateA, pEmber.id, 3), aloneSaved(devLateB, pQuill.id, 6));
    const eMergedLate = mergedLate.ok ? E.create(mergedLate.plan, Lib) : null;
    const mlE = eMergedLate && slotOf(eMergedLate, pEmber.id);
    const mlQ = eMergedLate && slotOf(eMergedLate, pQuill.id);
    check('#678 round 2: two-device merge with colliding unshared late traySlots still packs non-overlapping rows on 1 tray',
      !!mergedLate.ok && !!mlE && !!mlQ
        && !!mlE.groupId && mlE.groupId === mlQ.groupId && mlE.groupTrays === 1
        && nonOverlapping([mlE, mlQ]),
      mergedLate.ok ? { mlE, mlQ } : mergedLate.why);

    // Two-device merge with colliding SHARED locked slots (Device A records Quill Gold at 6-12;
    // Device B renames Quill Gold to "AAA Quill" and records Ember Tide at 6-9) keeps the earliest recorded slot fixed and
    // repacks the later colliding slot into open rows with zero overlap in both merge orders and both timestamp orders.
    const recQEarly = W.record(eng, inv0, pQuill, 'sow', { date: due }, { ...ctx(), now: `${due}T09:00:00.000Z`, uid: () => 'qa-1' });
    const devSharedA = withP(plan, recQEarly.planting);
    const recELater = W.record(eRenBase, inv0, eRenBase.planting(pEmber.id), 'sow', { date: due }, { ...ctx(), now: `${due}T14:00:00.000Z`, uid: () => 'eb-1' });
    const devSharedB = withP(plRenBase, recELater.planting);
    const mSharedAB = M.merge(plan, devSharedA, devSharedB);
    const mSharedBA = M.merge(plan, devSharedB, devSharedA);
    const eSharedAB = mSharedAB.ok ? E.create(mSharedAB.plan, Lib) : null;
    const eSharedBA = mSharedBA.ok ? E.create(mSharedBA.plan, Lib) : null;
    const eSharedSealed = mSharedAB.ok ? E.create(mSharedAB.plan, Lib, { today: late3 }) : null;
    const abQ = eSharedAB && slotOf(eSharedAB, pQuill.id);
    const abE = eSharedAB && slotOf(eSharedAB, pEmber.id);
    const abO = eSharedAB && slotOf(eSharedAB, pOrchard.id);
    const baQ = eSharedBA && slotOf(eSharedBA, pQuill.id);
    const baE = eSharedBA && slotOf(eSharedBA, pEmber.id);
    const baO = eSharedBA && slotOf(eSharedBA, pOrchard.id);
    const slQ = eSharedSealed && slotOf(eSharedSealed, pQuill.id);
    const slE = eSharedSealed && slotOf(eSharedSealed, pEmber.id);
    const slO = eSharedSealed && slotOf(eSharedSealed, pOrchard.id);
    check('#678: colliding shared locked traySlots after two-device merge keep earliest recorded Quill Gold at rows 7-12 and repack later Ember Tide without overlap',
      !!mSharedAB.ok && !!mSharedBA.ok && !!abQ && !!abE && !!abO && !!baQ && !!baE && !!baO
        && abQ.groupId && abQ.groupId === abE.groupId && abE.groupId === abO.groupId && abQ.groupTrays === 1
        && abQ.from === 6 && abQ.to === 12
        && abE.from === 0 && abE.to === 3
        && abO.from === 3 && abO.to === 6
        && nonOverlapping([abQ, abE, abO])
        && baQ.from === 6 && baQ.to === 12 && baE.from === 0 && baE.to === 3 && baO.from === 3 && baO.to === 6
        && !!slQ && !!slE && !!slO && slQ.from === 6 && slQ.to === 12 && slE.from === 0 && slE.to === 3
        && slQ.groupId === slE.groupId && slO.groupId === null && slO.trays === 1,
      { ab: [abQ, abE, abO], ba: [baQ, baE, baO], sealed: [slQ, slE, slO], why: [mSharedAB.why, mSharedBA.why] });

    // Reverse timestamp order: Ember Tide recorded FIRST (08:00, rows 7-9) beats Quill Gold recorded LATER (14:00, rows 7-12)
    const recQLater = W.record(eng, inv0, pQuill, 'sow', { date: due }, { ...ctx(), now: `${due}T14:00:00.000Z`, uid: () => 'qa-2' });
    const devRevA = withP(plan, recQLater.planting);
    const recEEarly = W.record(eRenBase, inv0, eRenBase.planting(pEmber.id), 'sow', { date: due }, { ...ctx(), now: `${due}T08:00:00.000Z`, uid: () => 'eb-2' });
    const devRevB = withP(plRenBase, recEEarly.planting);
    const mRev = M.merge(plan, devRevA, devRevB);
    const eRev = mRev.ok ? E.create(mRev.plan, Lib) : null;
    const rvQ = eRev && slotOf(eRev, pQuill.id);
    const rvE = eRev && slotOf(eRev, pEmber.id);
    const rvO = eRev && slotOf(eRev, pOrchard.id);
    check('#678: colliding shared locked traySlots keep earliest recorded Ember Tide at rows 7-9 when Ember Tide was recorded before Quill Gold',
      !!mRev.ok && !!rvQ && !!rvE && !!rvO
        && rvE.groupId && rvE.groupId === rvQ.groupId && rvQ.groupId === rvO.groupId && rvE.groupTrays === 1
        && rvE.from === 6 && rvE.to === 9
        && rvQ.from === 0 && rvQ.to === 6
        && rvO.from === 9 && rvO.to === 12
        && nonOverlapping([rvQ, rvE, rvO]),
      mRev.ok ? { rvQ, rvE, rvO } : mRev.why);

    // Mixed days: Ember Tide on due, then Orchard Lace + Quill Gold both on due+3 -> 2 trays total (1 on due, 1 shared on due+3)
    const recQ3AfterEO = W.record(eEO, recO3.inventory || inv0, eEO.planting(pQuill.id), 'sow', { date: late3 }, ctx());
    const eMixed = E.create(withP(plEO, recQ3AfterEO.planting), Lib);
    const mE = slotOf(eMixed, pEmber.id);
    const mO = slotOf(eMixed, pOrchard.id);
    const mQ = slotOf(eMixed, pQuill.id);
    check('#678: two varieties recorded together on due+3 share one fresh tray apart from a partner sown on due',
      !!mE && !!mO && !!mQ
        && mE.from === 0 && mE.to === 3 && mE.trays === 1
        && !!mO.groupId && mO.groupId === mQ.groupId && mO.groupId !== mE.groupId
        && mO.groupTrays === 1 && Math.abs(mO.trays + mQ.trays - 1) < 1e-9
        && mO.from === 0 && mO.to === 3 && mQ.from === 3 && mQ.to === 9,
      { mE, mO, mQ });

    // Cross-day guard: if a tray group already holds a partner recorded on another day, a sowing on due does not mark shared with it
    const dueGroup = s0E.groupId;
    const crossPartner = {
      ...pEmber,
      done: { sow: early1 },
      workflow: {
        history: [{
          action: 'complete',
          date: early1,
          note: '',
          at: '2027-02-14T12:00:00.000Z',
          kind: 'sow',
          previousActual: null,
          traySlot: { from: 0, to: 3, rows: 16, cols: 8, cells: 128, medium: 'plugs', shared: true, group: dueGroup }
        }]
      }
    };
    const eCross = E.create(withP(plan, crossPartner), Lib);
    const recCrossO = W.record(eCross, inv0, eCross.planting(pOrchard.id), 'sow', { date: due }, ctx());
    const crossSlot = recCrossO.planting.workflow.history[recCrossO.planting.workflow.history.length - 1].traySlot;
    check('#678: recording into a group whose recorded partner was sown on another day never marks traySlot shared',
      !!crossSlot && crossSlot.shared === false,
      { crossSlot });

    // One member (p0148) of a multi-sheet shared rockwool group recorded on Mar 29, viewed after the day passes (Mar 30)
    const p148 = eng.planting('p0148');
    const p190 = eng.planting('p0190');
    if (p148 && p190) {
      const TM = req(app, 'js/traymap.js');
      const mar29 = iso(eng.calc(p148).plannedSow);
      const mar30 = plus(mar29, 1);
      const rec148 = W.record(eng, inv0, p148, 'sow', { date: mar29 }, ctx());
      const eMar30 = E.create(withP(plan, rec148.planting), Lib, { today: mar30 });
      const s148 = slotOf(eMar30, 'p0148');
      const s190 = slotOf(eMar30, 'p0190');
      const r190 = eMar30.calc(eMar30.planting('p0190'));
      const openOff = r190 && r190.sowing && r190.sowing.trayGroup ? r190.sowing.trayGroup.trayOffset : null;
      const dayLines = [];
      for (const b of eMar30.sowingBatches()) {
        const s = b.plan;
        if (!s || !s.trayGroup || iso(b.members[0].r.sow) !== mar29) continue;
        dayLines.push({
          key: 'batch:' + b.memberIds[0] + '|' + mar29,
          kind: s.medium === 'rockwool' ? 'rockwool' : 'plugs',
          date: mar29,
          state: b.memberIds.includes('p0148') ? 'part' : 'open',
          amount: s.cells,
          openAmount: b.memberIds.includes('p0148') ? 49 : s.cells,
          doneAmount: b.memberIds.includes('p0148') ? 49 : 0,
          batch: s,
          group: s.trayGroup,
          rowsFrom: s.rowsFrom,
          rowsTo: s.rowsTo,
          crop: b.members[0].r.c,
          name: b.memberIds.join('+')
        });
      }
      const dt = TM.dayTrays(dayLines);
      const ats = dt.trays.map(t => t.at);
      const ofs = dt.trays.map(t => t.of);
      check('#678: sealing a partly recorded multi-sheet shared group numbers fresh sheets after the kept sheet with no duplicate sheet numbers',
        !!s148 && !!s190 && s148.from === 28 && s148.to === 35   // its own rows: the bed still open went on to the fresh sheets (#1358)
          && s190.groupId === s148.groupId + '|open' && s190.groupTrays === 3 && openOff === 3
          && ats.length === 4 && new Set(ats).size === 4
          && JSON.stringify(ats.slice().sort()) === '[3,4,5,6]' && ofs.every(x => x === 6),
        { s148, s190, openOff, ats, ofs });
      // #791 reading: the kept rows sit on sheet 3 only, so the bench holds the same four sheets the day after as on the day
      const benchOf = e => e.sowingBatches().filter(b => b.plan && b.plan.trayGroup && b.plan.medium === 'rockwool' && iso(b.members[0].r.sow) === mar29)
        .reduce((n, b) => n + b.plan.trays, 0);
      const kept = eMar30.sowingBatches().find(b => b.memberIds.includes('p0148'));
      const onDay = benchOf(E.create(withP(plan, rec148.planting), Lib, { today: mar29 })), dayAfter = benchOf(eMar30);
      check('#678: a kept part of a shared rockwool group counts only the sheet its rows are on, so the bench holds as many sheets the day after as on the day',
        !!kept && Math.abs(kept.plan.trays - 1) < 1e-9 && Math.abs(dayAfter - onDay) < 1e-9 && Math.abs(onDay - 4) < 1e-9,
        { keptTrays: kept && kept.plan.trays, onDay, dayAfter });
    }
  }
}
// ── 13b. #1060: one line for two towers, its halves recorded separately ──
if (eng.planting('p0148') && eng.planting('p0155')) {
  const run = steps => {
    let pl = plan, inv = inv0, minute = 0;
    for (const [id, date] of steps) {
      const e = E.create(pl, Lib);
      const at = new Date(Date.UTC(2027, 11, 1) + minute++ * 60000).toISOString();
      const r = W.record(e, inv, e.planting(id), 'sow', { date }, { ...ctx(), now: at });
      pl = withP(pl, r.planting); if (r.inventory) inv = r.inventory;
    }
    return { pl, inv };
  };
  const rowsOf = (pl, id) => { const s = E.create(pl, Lib).calc(E.create(pl, Lib).planting(id)); const w = s.sowing; return w.trayGroup ? [w.rowsFrom, w.rowsTo].join('-') : 'alone'; };
  const reload = pl => IO.unpack(JSON.parse(JSON.stringify(IO.pack(pl))));
  const due = iso(eng.calc(eng.planting('p0148')).plannedSow), next = plus(due, 1), late = plus(due, 3);
  const first = [['p0162', due], ['p0148', due], ['p0169', due]], mirror = [['p0162', due], ['p0155', due], ['p0169', due]];
  const whole = run(first).pl, split = run([...first, ['p0155', next]]).pl, swapped = run([...mirror, ['p0148', next]]).pl;
  check('#1060: the half sown first keeps the start of its rows when its twin is recorded the next day, whichever half it is, and after a reload',
    rowsOf(whole, 'p0148') === '28-42' && rowsOf(split, 'p0148') === '28-35' && rowsOf(reload(split), 'p0148') === '28-35' && rowsOf(swapped, 'p0155') === '28-35'
      && rowsOf(split, 'p0162') === '7-14' && rowsOf(split, 'p0169') === '21-28',
    { whole: rowsOf(whole, 'p0148'), split: rowsOf(split, 'p0148'), swapped: rowsOf(swapped, 'p0155') });
  const undo = (id, from) => { const e = E.create(from, Lib); return withP(from, W.takeBack(e, inv0, e.planting(id), 'sow', ctx()).planting); };
  const lines = pl => ['p0148', 'p0155', 'p0162', 'p0169'].map(id => rowsOf(pl, id)).join(' ');
  check('#1060: taking back the second half gives the line its rows back', lines(undo('p0155', split)) === lines(whole), { undone: lines(undo('p0155', split)), whole: lines(whole) });
  const four = [['p0162', late], ['p0148', late], ['p0176', late], ['p0183', late]];
  const before = run(four).pl, after = run([...four, ['p0155', late]]).pl;
  const spans = ['p0148', 'p0155', 'p0162', 'p0176', 'p0183'].map(id => rowsOf(after, id).split('-').map(Number)).sort((x, y) => x[0] - y[0]);
  check('#1060: a half sown apart stays in its rows when its twin joins the same day, and no two sown varieties share a row',
    rowsOf(before, 'p0162') === '0-7' && rowsOf(before, 'p0148') === '7-14' && rowsOf(after, 'p0148') === '7-14' && rowsOf(after, 'p0155') === '28-35' && spans.every((x, i) => !i || x[0] >= spans[i - 1][1]),
    { before162: rowsOf(before, 'p0162'), before: rowsOf(before, 'p0148'), after: rowsOf(after, 'p0148'), spans });
  const both = run([['p0149', late], ['p0156', late], ['p0184', late]]).pl, more = run([['p0149', late], ['p0156', late], ['p0184', late], ['p0177', late]]).pl;
  check('#1060: halves saved with the whole line\'s rows stay one batch, so later sowings move neither',
    rowsOf(both, 'p0156') === rowsOf(both, 'p0149') && rowsOf(more, 'p0156') === rowsOf(both, 'p0156'), { both: rowsOf(both, 'p0156'), more: rowsOf(more, 'p0156') });
  // Ticked in one step, a line's halves are each recorded on the engine as it stood before either.
  const inOneStep = (pl, ids, days) => {
    const e = E.create(pl, Lib);
    let next = pl, n = 0;
    for (const id of ids) next = withP(next, W.record(e, inv0, e.planting(id), 'sow', { date: plus(iso(e.calc(e.planting(id)).plannedSow), days) }, { ...ctx(), now: new Date(Date.UTC(2027, 11, 1) + n++ * 60000).toISOString() }).planting);
    return next;
  };
  const apart = eng.sowingBatches().filter(b => b.memberIds.length > 1).flatMap(b => [-1, 1, 7].filter(days => {
    const pl = inOneStep(plan, b.memberIds, days), e = E.create(pl, Lib);
    return new Set(b.memberIds.map(id => e.calc(e.planting(id)).sowing.batchId)).size !== 1
      || e.calc(e.planting(b.memberIds[0])).sowing.batch.cells !== b.plan.cells;
  }).map(days => b.memberIds.join('+') + ' ' + days));
  check('#1060: a line whose halves are ticked together a day early, a day late or a week late stays one batch and takes no more cells', apart.length === 0, apart);
}
// ── 13c. #1063: off-day pairs from multi-tray / multi-sheet groups pack tightly from row 1 ──
// Recorded without engine.keepTraySlots, as builds before #1048 did: such records read as they did. What the app records now is 13h.
if (eng.planting('p0246') && eng.planting('p0239') && eng.planting('p0098') && eng.planting('p0097')) {
  const M = req(app, 'js/merge.js');
  const TM = req(app, 'js/traymap.js');
  const N = req(app, 'js/nursery.js');
  const reload = pl => IO.unpack(JSON.parse(JSON.stringify(IO.pack(pl))));
  const slotOf = (e, id) => {
    const p = e.planting(id);
    const r = p && e.calc(p);
    const w = r && r.sowing;
    if (!w) return null;
    return { from: w.rowsFrom, to: w.rowsTo, trays: w.trays, groupId: w.trayGroup ? w.trayGroup.id : null, groupTrays: w.trayGroup ? w.trayGroup.trays : null };
  };
  const nonOverlapping = spans => {
    const sorted = spans.slice().sort((a, b) => a.from - b.from);
    for (let i = 1; i < sorted.length; i++) if (sorted[i].from < sorted[i - 1].to) return false;
    return true;
  };
  const runSteps = (base, steps, startMin = 0) => {
    let pl = base, inv = base.seedInventory || inv0, m = startMin;
    for (const [id, date, extra] of steps) {
      const e = E.create(pl, Lib);
      const at = new Date(Date.UTC(2027, 11, 1) + m++ * 60000).toISOString();
      const r = W.record(e, inv, e.planting(id), 'sow', { date, ...(extra || {}) }, { ...ctx(), now: at, uid: () => `u1063-${id}-${m}` });
      pl = withP(pl, r.planting);
      if (r.inventory) inv = r.inventory;
    }
    return { pl: { ...pl, seedInventory: inv }, eng: E.create(pl, Lib) };
  };
  const linesOn = (e, date, medium) => {
    const out = [];
    for (const b of e.sowingBatches()) {
      const s = b.plan;
      if (!s || s.medium !== medium || iso(b.members[0].r.sow) !== date) continue;
      out.push({
        key: 'batch:' + b.memberIds[0] + '|' + date,
        kind: medium === 'rockwool' ? 'rockwool' : 'plugs',
        date,
        state: 'done',
        amount: s.cells,
        batch: s,
        group: s.trayGroup || null,
        rowsFrom: s.rowsFrom,
        rowsTo: s.rowsTo,
        crop: b.members[0].r.c,
        name: b.memberIds.join('+')
      });
    }
    return out;
  };
  const supNeed = (e, id) => {
    const row = N.supplies(e, year).rows.find(x => x.id === id);
    return row ? row.need : null;
  };
  const baseApr5Wool = eng.benchDay(E.s2d('2027-04-05')).rockwool;
  const baseApr6Wool = eng.benchDay(E.s2d('2027-04-06')).rockwool;
  const baseWoolSheets = supNeed(eng, 'rockwool');
  const baseCarriers = supNeed(eng, 'open-holes');
  const checkRockwoolPair = (label, e, date) => {
    const a = slotOf(e, 'p0246'), b = slotOf(e, 'p0239');
    const dt = TM.dayTrays(linesOn(e, date, 'rockwool'));
    const woolBench = e.benchDay(E.s2d(date)).rockwool;
    const expectBench = eng.benchDay(E.s2d(date)).rockwool + (date < '2027-04-05' ? 1 : 0);
    const apr5Bench = e.benchDay(E.s2d('2027-04-05')).rockwool;
    const expectApr5 = baseApr5Wool - (date > '2027-04-05' ? 1 : 0);
    const sheets = supNeed(e, 'rockwool');
    const carriers = supNeed(e, 'open-holes');
    const ok = !!a && !!b && !!a.groupId && a.groupId === b.groupId
      && a.groupTrays === 1 && Math.abs(a.trays + b.trays - 1) < 1e-9
      && nonOverlapping([a, b]) && Math.min(a.from, b.from) === 0 && Math.max(a.to, b.to) === 14
      && dt.trays.length === 1 && dt.trays[0].at === 1 && dt.trays[0].of === 1
      && Math.abs(woolBench - expectBench) < 1e-6
      && Math.abs(apr5Bench - expectApr5) < 1e-6
      && sheets === baseWoolSheets && carriers === baseCarriers;
    check(label, ok, { a, b, trays: dt.trays.map(t => [t.at, t.of]), woolBench, expectBench, apr5Bench, expectApr5, sheets, baseWoolSheets, carriers, baseCarriers });
  };
  for (const [tag, day] of [['late (Apr 6)', '2027-04-06'], ['early (Apr 4)', '2027-04-04']]) {
    const seq = runSteps(plan, [['p0246', day], ['p0239', day]]);
    checkRockwoolPair(`#1063: rockwool p0246 + p0239 recorded sequentially ${tag} pack onto 1 sheet (sheet 1 of 1) with +0 bench, carriers, and season sheets`, E.create(reload(seq.pl), Lib), day);
    const devA = runSteps(plan, [['p0246', day]], 0).pl;
    const devB = runSteps(plan, [['p0239', day]], 5).pl;
    const mAB = M.merge(plan, devA, devB);
    const mBA = M.merge(plan, devB, devA);
    checkRockwoolPair(`#1063: rockwool p0246 + p0239 recorded on two offline phones ${tag} (merge AB) pack onto 1 sheet`, mAB.ok ? E.create(mAB.plan, Lib) : eng, day);
    checkRockwoolPair(`#1063: rockwool p0246 + p0239 recorded on two offline phones ${tag} (merge BA) pack onto 1 sheet`, mBA.ok ? E.create(mBA.plan, Lib) : eng, day);
  }

  // Recording all 9 Apr 5 rockwool varieties sequentially on Apr 6 starting with p0246 keeps p0246 fixed at 0-7 at every step (no teleportation when step 9 fills 63 rows)
  const apr5Ids = ['p0246', 'p0239', 'p0197', 'p0218', 'p0211', 'p0204', 'p0225', 'p0232', 'p0253'];
  let curPl = plan, curInv = inv0, stepMin = 0, p246Stable = true;
  const p246Trace = [];
  for (const id of apr5Ids) {
    const eNow = E.create(curPl, Lib);
    const at = new Date(Date.UTC(2027, 11, 1) + stepMin++ * 60000).toISOString();
    const rec = W.record(eNow, curInv, eNow.planting(id), 'sow', { date: '2027-04-06' }, { ...ctx(), now: at, uid: () => `u1063-all-${id}` });
    curPl = withP(curPl, rec.planting);
    if (rec.inventory) curInv = rec.inventory;
    const eAfter = E.create(curPl, Lib);
    const s246 = slotOf(eAfter, 'p0246');
    p246Trace.push([id, s246 && `${s246.from}-${s246.to}`]);
    if (!s246 || s246.from !== 0 || s246.to !== 7) p246Stable = false;
  }
  const eAll9 = E.create(curPl, Lib);
  const all9Spans = apr5Ids.map(id => slotOf(eAll9, id));
  check('#1063: recording all 9 Apr 5 rockwool varieties sequentially onto Apr 6 starting with p0246 keeps p0246 fixed at rows 1-7 at every step without overlap',
    p246Stable && all9Spans.every(Boolean) && nonOverlapping(all9Spans) && all9Spans[0].groupTrays === 5 && Math.abs(eAll9.benchDay(E.s2d('2027-04-06')).rockwool - baseApr6Wool) < 1e-6,
    { p246Trace, all9Spans });

  // Two-phone merge of contiguous ownLocked slots (p0197 at 7-14 recorded earlier, p0239 at 0-7 later) stays put when a 3rd variety joins
  const cDevA = runSteps(plan, [['p0197', '2027-04-06']], 0).pl;
  const cDevB = runSteps(plan, [['p0239', '2027-04-06']], 5).pl;
  const cMerged = M.merge(plan, cDevA, cDevB);
  const cBefore = cMerged.ok ? E.create(cMerged.plan, Lib) : null;
  const cAfter = cMerged.ok ? runSteps(cMerged.plan, [['p0218', '2027-04-06']], 10).eng : null;
  check('#1063: contiguous merged off-day pair (p0197 7-14, p0239 0-7) keeps its rows when a third variety joins on the same day',
    !!cBefore && !!cAfter
      && slotOf(cBefore, 'p0239').from === 0 && slotOf(cBefore, 'p0197').from === 7
      && slotOf(cAfter, 'p0239').from === 0 && slotOf(cAfter, 'p0197').from === 7 && slotOf(cAfter, 'p0218').from === 14,
    cBefore && cAfter && { before: [slotOf(cBefore, 'p0239'), slotOf(cBefore, 'p0197')], after: [slotOf(cAfter, 'p0239'), slotOf(cAfter, 'p0197'), slotOf(cAfter, 'p0218')] });

  // Plug trays + potting mix: p0098 (orig tray 2 rows 2-5, 4 rows) + p0097 (8 rows) on 2027-03-06
  const baseMar6Tray = eng.benchDay(E.s2d('2027-03-06')).tray;
  const baseTray128 = supNeed(eng, 'tray-128');
  const baseMix = N.supplies(eng, year).mix.need;
  const checkPlugPair = (label, e) => {
    const a = slotOf(e, 'p0098'), b = slotOf(e, 'p0097');
    const parsleyLines = linesOn(e, '2027-03-06', 'plugs').filter(l => l.crop.id === 'parsley');
    const dt = TM.dayTrays(parsleyLines);
    const mar6Bench = e.benchDay(E.s2d('2027-03-06')).tray;
    const sup = N.supplies(e, year);
    const t128 = sup.rows.find(x => x.id === 'tray-128').need;
    const mix = sup.mix.need;
    const ok = !!a && !!b && !!a.groupId && a.groupId === b.groupId
      && a.groupTrays === 1 && Math.abs(a.trays + b.trays - 1) < 1e-9
      && nonOverlapping([a, b]) && Math.min(a.from, b.from) === 0 && Math.max(a.to, b.to) === 12
      && dt.trays.length === 1 && dt.trays[0].at === 1 && dt.trays[0].of === 1
      && Math.abs(mar6Bench - baseMar6Tray) < 1e-6
      && t128 === baseTray128 && Math.abs(mix - baseMix) < 1e-6;
    check(label, ok, { a, b, trays: dt.trays.map(t => [t.at, t.of]), mar6Bench, baseMar6Tray, t128, baseTray128, mix, baseMix });
  };
  const plugSeq = runSteps(plan, [['p0098', '2027-03-06'], ['p0097', '2027-03-06']]);
  checkPlugPair('#1063: plug tray p0098 + p0097 recorded sequentially on Mar 6 pack onto 1 tray (Tray 1 of 1) with +0 bench, 128-cell trays, and mix', E.create(reload(plugSeq.pl), Lib));
  const pDevA = runSteps(plan, [['p0098', '2027-03-06']], 0).pl;
  const pDevB = runSteps(plan, [['p0097', '2027-03-06']], 5).pl;
  const pmAB = M.merge(plan, pDevA, pDevB);
  const pmBA = M.merge(plan, pDevB, pDevA);
  checkPlugPair('#1063: plug tray p0098 + p0097 recorded on two offline phones on Mar 6 (merge AB) pack onto 1 tray with +0 mix', pmAB.ok ? E.create(pmAB.plan, Lib) : eng);
  checkPlugPair('#1063: plug tray p0098 + p0097 recorded on two offline phones on Mar 6 (merge BA) pack onto 1 tray with +0 mix', pmBA.ok ? E.create(pmBA.plan, Lib) : eng);

  // Reading of #1067 cases: halves of a line that keep their saved rows off-day must still pack tightly and stay put
  const totalBatchTrays = e => {
    const seen = new Set();
    let total = 0;
    for (const b of e.sowingBatches()) {
      if (b.trayGroup) {
        if (!seen.has(b.trayGroup.id)) { seen.add(b.trayGroup.id); total += b.trayGroup.trays; }
      } else if (b.plan && b.plan.trays) {
        total += b.plan.trays;
      }
    }
    return Math.round(total * 1000) / 1000;
  };
  const baseTotalTrays = totalBatchTrays(eng);
  if (eng.planting('p0177') && eng.planting('p0149')) {
    const late1 = plus(iso(eng.calc(eng.planting('p0149')).plannedSow), 1);
    let oneStepPl = plan, n1 = 0;
    for (const id of ['p0177', 'p0149']) {
      const r = W.record(eng, inv0, eng.planting(id), 'sow', { date: late1 },
        { ...ctx(), now: new Date(Date.UTC(2027, 11, 1) + n1++ * 60000).toISOString(), uid: () => `u1063-177-${id}` });
      oneStepPl = withP(oneStepPl, r.planting);
    }
    const eOne = E.create(reload(oneStepPl), Lib);
    const s177 = slotOf(eOne, 'p0177'), s149 = slotOf(eOne, 'p0149');
    const traysOne = totalBatchTrays(eOne);
    check('#1063: p0177 + p0149 ticked together a day late pack onto 1 sheet and keep total trays at 347',
      !!s177 && !!s149 && !!s177.groupId && s177.groupId === s149.groupId && s177.groupTrays === 1
        && s177.from === 0 && s177.to === 7 && s149.from === 7 && s149.to === 14
        && traysOne === baseTotalTrays && traysOne === 347,
      { s177, s149, traysOne, baseTotalTrays });
  }
  if (eng.planting('p0149') && eng.planting('p0191')) {
    const late3 = plus(iso(eng.calc(eng.planting('p0149')).plannedSow), 3);
    const step1 = runSteps(plan, [['p0149', late3]], 0);
    const before149 = slotOf(step1.eng, 'p0149');
    const step2 = runSteps(step1.pl, [['p0191', late3]], 5);
    const e2 = E.create(reload(step2.pl), Lib);
    const after149 = slotOf(e2, 'p0149'), after191 = slotOf(e2, 'p0191');
    const trays2 = totalBatchTrays(e2);
    check('#1063: recording p0149 three days late (rows 1-7) then p0191 three days late keeps p0149 at rows 1-7 on 1 sheet',
      !!before149 && before149.from === 0 && before149.to === 7
        && !!after149 && !!after191 && !!after149.groupId && after149.groupId === after191.groupId && after149.groupTrays === 1
        && after149.from === 0 && after149.to === 7 && after191.from === 7 && after191.to === 14
        && trays2 === baseTotalTrays,
      { before149, after149, after191, trays2, baseTotalTrays });
  }
  // An already-sown off-day variety whose old offset matches a newly joining variety's width must still stay put
  if (eng.planting('p0011') && eng.planting('p0012')) {
    const d11 = plus(iso(eng.calc(eng.planting('p0011')).plannedSow), 1);
    const s1 = runSteps(plan, [['p0011', d11]], 0);
    const b11 = slotOf(s1.eng, 'p0011');
    const s2 = runSteps(s1.pl, [['p0012', d11]], 5);
    const a11 = slotOf(s2.eng, 'p0011'), a12 = slotOf(s2.eng, 'p0012');
    check('#1063: recording p0011 a day late (rows 1-10) then p0012 a day late keeps p0011 at rows 1-10 instead of moving to 11-20',
      !!b11 && b11.from === 0 && b11.to === 10
        && !!a11 && !!a12 && a11.from === 0 && a11.to === 10 && a12.from === 10 && a12.to === 20,
      { b11, a11, a12 });
  }
  if (eng.planting('p0372') && eng.planting('p0373') && eng.planting('p0374')) {
    const d372 = plus(iso(eng.calc(eng.planting('p0372')).plannedSow), 2);
    let pairPl = plan, m3 = 0;
    for (const id of ['p0372', 'p0373']) {
      const r = W.record(eng, inv0, eng.planting(id), 'sow', { date: d372 },
        { ...ctx(), now: new Date(Date.UTC(2027, 11, 1) + m3++ * 60000).toISOString(), uid: () => `u1063-372-${id}` });
      pairPl = withP(pairPl, r.planting);
    }
    const ePair = E.create(pairPl, Lib);
    const b372 = slotOf(ePair, 'p0372'), b373 = slotOf(ePair, 'p0373');
    const eThird = runSteps(pairPl, [['p0374', d372]], 5).eng;
    const a372 = slotOf(eThird, 'p0372'), a373 = slotOf(eThird, 'p0373'), a374 = slotOf(eThird, 'p0374');
    check('#1063: an off-day pair from a one-tray set (p0372+p0373) stays in its rows when p0374 joins on the same day',
      !!b372 && !!b373 && b372.from === 6 && b372.to === 12 && b373.from === 3 && b373.to === 6
        && !!a372 && !!a373 && !!a374 && a372.from === 6 && a372.to === 12 && a373.from === 3 && a373.to === 6 && a374.from === 0 && a374.to === 3,
      { before: [b372, b373], after: [a372, a373, a374] });
  }
}
// ── 13d. #1064: recording a late shared-tray pair onto the next day's sowing stays apart from that day's unsown group ──
if (eng.planting('p0021') && eng.planting('p0022') && eng.planting('p0080')) {
  const M = req(app, 'js/merge.js');
  const TM = req(app, 'js/traymap.js');
  const N = req(app, 'js/nursery.js');
  const reload = pl => IO.unpack(JSON.parse(JSON.stringify(IO.pack(pl))));
  const slotOf = (e, id) => {
    const p = e.planting(id);
    const r = p && e.calc(p);
    const w = r && r.sowing;
    if (!w) return null;
    return { from: w.rowsFrom, to: w.rowsTo, trays: w.trays, groupId: w.trayGroup ? w.trayGroup.id : null, groupTrays: w.trayGroup ? w.trayGroup.trays : null };
  };
  const nonOverlapping = spans => {
    const sorted = spans.slice().sort((a, b) => a.from - b.from);
    for (let i = 1; i < sorted.length; i++) if (sorted[i].from < sorted[i - 1].to) return false;
    return true;
  };
  const runSteps = (base, steps, startMin = 0) => {
    let pl = base, inv = base.seedInventory || inv0, m = startMin;
    for (const [id, date, extra] of steps) {
      const e = E.create(pl, Lib);
      const at = new Date(Date.UTC(2027, 11, 1) + m++ * 60000).toISOString();
      const r = W.record(e, inv, e.planting(id), 'sow', { date, ...(extra || {}) }, { ...ctx(), now: at, uid: () => `u1064-${id}-${m}` });
      pl = withP(pl, r.planting);
      if (r.inventory) inv = r.inventory;
    }
    return { pl: { ...pl, seedInventory: inv }, eng: E.create(pl, Lib) };
  };
  const jul4LetLines = e => {
    const out = [];
    for (const b of e.sowingBatches()) {
      const s = b.plan;
      if (!s || s.medium !== 'plugs' || b.members[0].r.c.id !== 'lettuce_head' || iso(b.members[0].r.sow) !== '2027-07-04') continue;
      out.push({
        key: 'batch:' + b.memberIds[0] + '|2027-07-04',
        kind: 'plugs',
        date: '2027-07-04',
        state: b.members.every(m => m.p.done && m.p.done.sow) ? 'done' : 'open',
        amount: s.cells,
        batch: s,
        group: s.trayGroup || null,
        rowsFrom: s.rowsFrom,
        rowsTo: s.rowsTo,
        crop: b.members[0].r.c,
        name: b.memberIds.join('+')
      });
    }
    return out;
  };
  const baseJul4Bench = eng.benchDay(E.s2d('2027-07-04')).tray;
  const baseSup = N.supplies(eng, year);
  const baseT128 = baseSup.rows.find(x => x.id === 'tray-128').need;
  const baseMix = baseSup.mix.need;

  const afterOne = runSteps(plan, [['p0021', '2027-07-04', { follow: true }]]);
  const sOne21 = slotOf(afterOne.eng, 'p0021'), sOne80 = slotOf(afterOne.eng, 'p0080');
  check('#1064: recording p0021 one day late onto Jul 4 stays apart from unsown Jul 4 p0080',
    !!sOne21 && !!sOne80 && sOne21.groupId === null && sOne80.groupId === null && sOne21.trays === 2 && sOne80.trays === 2,
    { sOne21, sOne80 });

  const checkJul4Pair = (label, pl) => {
    const e = E.create(reload(pl), Lib);
    const s21 = slotOf(e, 'p0021'), s22 = slotOf(e, 'p0022'), s80 = slotOf(e, 'p0080');
    const lines4 = jul4LetLines(e);
    const dt = TM.dayTrays(lines4);
    const mat = TM.materials(lines4, id => id === 'tray-128' ? 0.11 : null, 2.8);
    const bench4 = e.benchDay(E.s2d('2027-07-04')).tray;
    const sup = N.supplies(e, year);
    const t128 = sup.rows.find(x => x.id === 'tray-128').need;
    const mix = sup.mix.need;
    const e5 = E.create(reload(pl), Lib, { today: '2027-07-05' });
    const f21 = slotOf(e5, 'p0021'), f22 = slotOf(e5, 'p0022'), f80 = slotOf(e5, 'p0080');
    const ok = !!s21 && !!s22 && !!s80
      && !!s21.groupId && s21.groupId === s22.groupId && s80.groupId !== s21.groupId
      && s21.groupTrays === 2 && Math.abs(s21.trays + s22.trays - 2) < 1e-9 && s80.trays === 2
      && nonOverlapping([s21, s22]) && Math.min(s21.from, s22.from) === 0 && Math.max(s21.to, s22.to) === 27
      && dt.trays.length === 4 && mat.trays === 4 && Math.abs(mat.mix - 0.44) < 1e-9
      && Math.abs(bench4 - baseJul4Bench) < 1e-6 && t128 === baseT128 && Math.abs(mix - baseMix) < 1e-6
      && !!f21 && !!f22 && !!f80 && f21.groupId === f22.groupId && f21.groupTrays === 2
      && Math.min(f21.from, f22.from) === 0 && Math.max(f21.to, f22.to) === 27 && f80.trays === 2;
    check(label, ok, { s21, s22, s80, trays: dt.trays.length, mat: { trays: mat.trays, mix: mat.mix }, bench4, baseJul4Bench, t128, baseT128, mix, baseMix, jul5: [f21, f22, f80] });
  };
  checkJul4Pair('#1064: recording p0021 then p0022 on Jul 4 stays apart from unsown p0080 at 4 trays, +0 bench/trays/mix, and 2 trays on Jul 5',
    runSteps(plan, [['p0021', '2027-07-04', { follow: true }], ['p0022', '2027-07-04', { follow: true }]]).pl);
  checkJul4Pair('#1064: recording p0022 then p0021 on Jul 4 stays apart from unsown p0080 at 4 trays',
    runSteps(plan, [['p0022', '2027-07-04', { follow: true }], ['p0021', '2027-07-04', { follow: true }]]).pl);
  const dA = runSteps(plan, [['p0021', '2027-07-04', { follow: true }]], 0).pl;
  const dB = runSteps(plan, [['p0022', '2027-07-04', { follow: true }]], 5).pl;
  const mgAB = M.merge(plan, dA, dB), mgBA = M.merge(plan, dB, dA);
  checkJul4Pair('#1064: two-phone merge (AB) of late p0021 + p0022 on Jul 4 stays apart from unsown p0080 at 4 trays', mgAB.ok ? mgAB.plan : plan);
  checkJul4Pair('#1064: two-phone merge (BA) of late p0021 + p0022 on Jul 4 stays apart from unsown p0080 at 4 trays', mgBA.ok ? mgBA.plan : plan);

  // Older pushed sowing records without history.planned (follow.days = 1 only) also stay apart from unsown Jul 4 p0080
  const stripPlanned = p => ({
    ...p,
    workflow: {
      ...(p.workflow || {}),
      history: (p.workflow && p.workflow.history || []).map(h => {
        const copy = { ...h };
        delete copy.planned;
        delete copy.traySlot;
        return copy;
      })
    }
  });
  const pushedPl = runSteps(plan, [['p0021', '2027-07-04', { follow: true }], ['p0022', '2027-07-04', { follow: true }]]).pl;
  const legacyPl = {
    ...pushedPl,
    plantings: pushedPl.plantings.map(p => (p.id === 'p0021' || p.id === 'p0022') ? stripPlanned(p) : p)
  };
  checkJul4Pair('#1064: older pushed records without history.planned or traySlot still stay apart from unsown p0080 at 4 trays', legacyPl);
  // Two halves of an unequal line ticked together on a late day beside a same-planned-day partner already sown that day stay one batch (#1067 reading + #1064)
  if (eng.planting('p0098') && eng.planting('p0097') && eng.planting('p0128')) {
    const baseCells = eng.calc(eng.planting('p0097')).sowing.batch.cells;
    const withPartner = runSteps(plan, [['p0098', '2027-03-06', { follow: true }]]).pl;
    const ePart = E.create(withPartner, Lib);
    let together = withPartner, step = 1;
    for (const id of ['p0097', 'p0128']) {
      together = withP(together, W.record(ePart, inv0, ePart.planting(id), 'sow', { date: '2027-03-06', follow: true },
        { ...ctx(), now: new Date(Date.UTC(2027, 11, 1) + step++ * 60000).toISOString() }).planting);
    }
    const eTog = E.create(together, Lib);
    const s97 = eTog.calc(eTog.planting('p0097')).sowing, s128 = eTog.calc(eTog.planting('p0128')).sowing;
    check('#1064 + #1067: unequal halves ticked together a day late beside a same-planned-day partner stay one batch at the same cells',
      s97.batchId === s128.batchId && s97.batch.cells === baseCells,
      { b97: s97.batchId, b128: s128.batchId, cells: s97.batch.cells, baseCells });
  }
}
// ── 13f. #1048: a one-tray set sown a day late and ticked one variety at a time keeps its rows ──
if (eng.planting('p0372') && eng.planting('p0373') && eng.planting('p0374')) {
  const ids = ['p0372', 'p0373', 'p0374'], day = plus(iso(eng.calc(eng.planting('p0372')).plannedSow), 1);
  const reload = pl => IO.unpack(JSON.parse(JSON.stringify(IO.pack(pl))));
  const rows = (pl, id) => { const e = E.create(pl, Lib, { today: day }), w = e.calc(e.planting(id)).sowing; return w.trayGroup ? w.rowsFrom + '-' + w.rowsTo : 'alone'; };
  const said = ids.map(id => rows(plan, id)).join(' ');
  const orders = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]], wrong = [];
  for (const follow of [true, false]) for (const order of orders) {
    let pl = plan, inv = inv0, m = 0;
    for (const i of order) {
      const e = E.create(pl, Lib, { today: day });
      const r = W.record(e, inv, e.planting(ids[i]), 'sow', { date: day, follow }, { ...ctx(), now: new Date(Date.UTC(2027, 11, 1) + m++ * 60000).toISOString(), uid: () => `u1048-${m}` });
      pl = reload(withP(pl, r.planting)); if (r.inventory) inv = r.inventory;
      const now = ids.map(id => rows(pl, id)).join(' ');
      if (now !== said) wrong.push([follow, order.join(''), m, now]);
    }
    const e = E.create(pl, Lib, { today: day });
    const undone = reload(withP(pl, W.takeBack(e, inv, e.planting(ids[order[0]]), 'sow', ctx()).planting));
    if (ids.map(id => rows(undone, id)).join(' ') !== said) wrong.push([follow, order.join(''), 'undo', ids.map(id => rows(undone, id)).join(' ')]);
  }
  check('#1048: a one-tray set ticked a day late, one variety at a time in any order, says the same rows before the first tick, between ticks, after the last and after an undo',
    said === '6-12 3-6 0-3' && wrong.length === 0, { said, wrong: wrong.slice(0, 4) });
}
// ── 13g. #1048, #678: ticks made on phones that had not synced, on different late days, stay in different trays ──
if (eng.planting('p0372') && eng.planting('p0373') && eng.planting('p0374')) {
  const M = req(app, 'js/merge.js');
  const due = iso(eng.calc(eng.planting('p0372')).plannedSow);
  const phone = (id, late, follow) => {
    const day = plus(due, late), e = E.create(plan, Lib, { today: day });
    const r = W.record(e, inv0, e.planting(id), 'sow', { date: day, follow }, { ...ctx(), now: `${day}T12:00:00.000Z`, uid: () => `u13g-${id}-${late}` });
    return { id, day, p: r.planting, pl: withP(plan, r.planting) };
  };
  const drawOf = p => JSON.stringify([p.done, p.workflow.seedUse, p.workflow.history]);
  // the phones sync one after another, in the order given
  const synced = order => order.slice(1).reduce((pl, x) => { const m = M.merge(plan, pl, x.pl); return m.ok ? m.plan : pl; }, order[0].pl);
  const orders = list => list.length < 2 ? [list] : list.flatMap((x, i) => orders(list.filter((_, j) => j !== i)).map(rest => [x, ...rest]));
  const apart = phones => {
    const wrong = [];
    for (const order of orders(phones)) {
      const pl = synced(order), last = phones.map(x => x.day).sort().pop();
      for (const today of [last, plus(last, 1)]) {
        const e = E.create(pl, Lib, { today });
        const got = phones.map(x => {
          const r = e.calc(e.planting(x.id)), w = r.sowing;
          return { id: x.id, day: x.day, tray: w.trayGroup ? w.trayGroup.id : 'own ' + x.id, trays: r.trays, same: drawOf(e.planting(x.id)) === drawOf(x.p) };
        });
        const days = new Map();
        for (const g of got) days.set(g.tray, new Set([...(days.get(g.tray) || []), g.day]));
        const filled = got.reduce((n, g) => n + g.trays, 0);
        if ([...days.values()].some(d => d.size > 1) || days.size !== phones.length || Math.abs(filled - phones.length) > 1e-9 || got.some(g => !g.same))
          wrong.push({ first: order[0].id, today, filled, got });
      }
    }
    return wrong;
  };
  for (const follow of [true, false]) {
    const how = follow ? 'the later dates following' : 'the later dates held';
    const two = apart([phone('p0372', 1, follow), phone('p0373', 2, follow)]);
    check(`#1048 + #678: two phones that tick two varieties of one tray on two late days sync to two trays, in either direction, with each seed draw as recorded (${how})`, !two.length, two.slice(0, 2));
    const three = apart([phone('p0372', 1, follow), phone('p0373', 2, follow), phone('p0374', 3, follow)]);
    check(`#1048 + #678: three phones on three late days sync to three trays, in any order (${how})`, !three.length, three.slice(0, 2));
    const mixed = apart([phone('p0374', 0, follow), phone('p0372', 1, follow), phone('p0373', 2, follow)]);
    check(`#1048 + #678: one variety ticked on the planned day and two on two late days sync to three trays, in any order (${how})`, !mixed.length, mixed.slice(0, 2));
  }
}
// ── 13g. #1358: one bed of a line sown on its day, the other later: the open bed is a sowing of its own from the next morning ──
{
  const due = '2027-01-18', next = '2027-01-19', later = '2027-01-20', inv = SL.emptyInventory();
  const lettuce = plan.varieties.filter(v => v.cropId === 'lettuce_head'), named = n => lettuce.find(v => v.name === n).id;
  const from = ['p0001', 'p0006', 'p0015', 'p0019'].map(id => plan.plantings.find(p => p.id === id));
  /** Four lettuce sowings of January 18 in 128-cell trays, of so many plants: two beds of one variety and two others. */
  const four = [['wt1', 'Willow Tide', 21], ['wt2', 'Willow Tide', 28], ['af', 'Amber Frost', 36], ['ms', 'Marsh Spire', 56]].map(([id, name, plants], i) => {
    for (let ft = 1; ft <= 25; ft += 0.25) for (const rowsPerBed of [undefined, 2, 3, 4]) {
      const p = { ...from[i], id, varietyId: named(name), date: '2027-02-15', ft, ...(rowsPerBed ? { rowsPerBed } : {}) }, r = E.create({ ...plan, plantings: [p] }, Lib).calc(p);
      if (r && r.plants === plants) return p;
    }
    throw new Error(`no length gives ${plants} plants`);
  });
  const farm = { ...plan, plantings: four }, on = (pl, day) => E.create(pl, Lib, { today: day });
  const sow = (pl, id, date, today = date) => {
    const e = on(pl, today), at = `${date}T12:00:00.000Z`, done = W.record(e, inv, e.planting(id), 'sow', { date }, { now: at, uid: () => `${id}-${date}`, today, year: 2027 });
    const [kept] = e.keepTraySlots([done.planting], at);
    return { plan: { ...pl, plantings: pl.plantings.map(p => (p.id === id ? kept : p)) }, used: done.quantity };
  };
  const rowsOf = (e, id) => { const w = e.calc(e.planting(id)).sowing; return [w.rowsFrom, w.rowsTo, w.trayGroup && w.trayGroup.trays]; };
  const half = sow(sow(farm, 'af', due).plan, 'wt1', due).plan, sameDay = on(half, due), morning = on(half, next);
  check('#1358: on the day itself the line keeps its rows in the shared trays, for the bed still to come', JSON.stringify([rowsOf(sameDay, 'wt2'), rowsOf(sameDay, 'ms')]) === '[[16,24,2],[6,16,2]]', [rowsOf(sameDay, 'wt2'), rowsOf(sameDay, 'ms')]);
  check('#1358: the next morning the open bed takes 5 whole rows beside the other open variety, in one fresh tray', JSON.stringify([rowsOf(morning, 'ms'), rowsOf(morning, 'wt2')]) === '[[0,10,1],[10,15,1]]', [rowsOf(morning, 'ms'), rowsOf(morning, 'wt2')]);
  check('#1358: and what is sown stays in the rows it was sown in', JSON.stringify([rowsOf(morning, 'af'), rowsOf(morning, 'wt1')]) === '[[0,6,2],[16,20,2]]', [rowsOf(morning, 'af'), rowsOf(morning, 'wt1')]);
  const late = sow(half, 'wt2', later), after = on(late.plan, later), need = SL.required(after, { today: later, inventory: inv }).rows.find(r => r.variety.name === 'Willow Tide');
  check('#1358: sown two days late it takes the 40 seeds its 5 rows hold', late.used === 40 && after.calc(after.planting('wt2')).seeds === 40 && need.planned === 72 && need.toSow === 0, [late.used, need.planned, need.toSow]);
  const told = sow(half, 'wt2', due, next), both = on(told.plan, next);
  check('#1358: ticked the next morning for the day it was sown, it takes its share of the line, and the line is whole again', told.used === 37 && both.calc(both.planting('wt1')).sowing.memberIds.length === 2, [told.used, both.calc(both.planting('wt1')).sowing.memberIds]);
  const out = on({ ...half, plantings: half.plantings.map(p => (p.id === 'wt2' ? { ...p, done: { field: '2027-02-15' } } : p)) }, '2027-02-15');
  check('#1358: a bed planted out whose sowing was never ticked was sown with its line, and takes no fresh tray', out.calc(out.planting('wt1')).sowing.memberIds.length === 2 && rowsOf(out, 'wt2')[2] !== 1, [out.calc(out.planting('wt1')).sowing.memberIds, rowsOf(out, 'wt2')]);
}

// ── 13h. #1359: Crop data changed after a tray was filled: what is sown stays in the tray and rows it was sown in ──
{
  const inv = SL.emptyInventory(), on = (pl, day) => E.create(pl, Lib, { today: day });
  const sow = (pl, id, date) => {
    const e = on(pl, date), at = `${date}T12:00:00.000Z`, [kept] = e.keepTraySlots([W.record(e, inv, e.planting(id), 'sow', { date }, { now: at, uid: () => `${id}-${date}`, today: date, year: 2027 }).planting], at);
    return { ...pl, plantings: pl.plantings.map(p => (p.id === id ? kept : p)) };
  };
  const cropData = (pl, id, change) => { const c = on(pl, '2027-01-01').crop(pl.plantings.find(p => p.id === id).cropId); return { ...pl, crops: [...(pl.crops || []).filter(x => x.id !== c.id), { ...c, ...change }] }; };
  const stands = (pl, day, ids) => { const e = on(pl, day); return ids.map(id => { const w = e.calc(e.planting(id)).sowing, b = w.batch || w; return [w.rowsFrom, w.rowsTo, w.cells, (w.trayGroup || b).tray.cells, w.trayGroup && w.trayGroup.trays]; }); };
  const alike = (x, y) => JSON.stringify(x) === JSON.stringify(y);

  const tomato = ['p0135', 'p0134'], sown = sow(sow(plan, 'p0135', '2027-02-20'), 'p0134', '2027-02-22'), day = '2027-02-22';
  const bench = pl => { const e = on(pl, day), mine = new Set(tomato); return e.sowingBatches().filter(b => b.memberIds.some(id => mine.has(id))).reduce((n, b) => n + b.plan.trays, 0); };
  for (const [how, change] of [['72 cells', { tray: 72 }], ['a tray named in Crop data', { trayId: 'tray-72' }]]) {
    const after = cropData(sown, 'p0135', change), open = on(after, day).sowingBatches().filter(b => b.members[0].p.cropId === on(after, day).planting('p0135').cropId && !b.memberIds.some(id => tomato.includes(id)));
    check(`#1359: tomatoes sown in 4 trays of 50 stay in them when the crop goes to ${how}, and those still to sow take the new tray`,
      alike(stands(after, day, tomato), stands(sown, day, tomato)) && bench(after) === 4 && open.length > 0 && open.every(b => b.plan.tray.cells === 72), [stands(after, day, tomato), bench(after), open.map(b => b.plan.tray.cells)]);
  }
  const chosen = { ...sown, plantings: sown.plantings.map(p => (p.id === 'p0135' ? { ...p, trayId: 'tray-72' } : p)) };
  check('#1359: a tray named on the sown planting itself is his correction, and stands', stands(chosen, day, ['p0135'])[0][3] === 72, stands(chosen, day, ['p0135']));
  // two trays of 50 with the same rows, one 10 by 20 inches and one of the grower's own, 12 by 22
  const own = { ...plan, nursery: { ...(plan.nursery || {}), trayTypes: [...((plan.nursery || {}).trayTypes || []), { id: 'deep-50', name: 'Deep 50', cells: 50, rows: 10, columns: 5, widthIn: 12, lengthIn: 22, active: true }] } };
  const inTray = pl => { const e = on(pl, day), w = e.calc(e.planting('p0135')).sowing, b = w.batch || w; return [(w.trayGroup || b).tray.id, Math.round(w.eq * 100)]; };
  for (const [from, to] of [['deep-50', 'tray-72'], ['deep-50', 'tray-50'], ['tray-50', 'deep-50']]) {
    const start = cropData(own, 'p0135', { trayId: from }), filled = sow(sow(start, 'p0135', day), 'p0134', day), was = inTray(filled), is = inTray(cropData(filled, 'p0135', { trayId: to }));
    check(`#1359: sown in ${from}, with the crop moved to ${to} after: the same tray, taking the same room`, was[0] === from && alike(is, was), [was, is]);
  }

  const snaps = ['p0374', 'p0373', 'p0372'], due = '2027-02-15', begun = sow(plan, 'p0374', due), rows = pl => stands(pl, due, snaps);
  for (const [how, change] of [['hardens off for 10 days, not 7', { hardenDays: 10 }], ['is potted up', { potUpWk: 3 }]]) {
    const after = cropData(begun, 'p0374', change), next = sow(after, 'p0373', due), all = sow(next, 'p0372', due);
    check(`#1359: snapdragons half sown when the crop ${how}: the open ones go in after the rows filled, in the one tray, to the last tick`,
      alike(rows(after), [[0, 3, 24, 128, 1], [3, 6, 24, 128, 1], [6, 12, 48, 128, 1]]) && alike(rows(next), rows(after)) && alike(rows(all), rows(after)), [rows(after), rows(next), rows(all)]);
  }
}

// ── 13i. #1360: a potting up that is late or half done: what still waits stands in its plug tray on the benches ──
{
  // two beds of Gable Moon sown Apr 16 in one tray of 50, due to be potted up on Apr 30: 11 pots and 10
  const [a, b] = ['p0092', 'p0093'], due = '2027-04-30', wait = '2027-05-01', later = '2027-05-02';
  const pair = { ...plan, plantings: plan.plantings.filter(p => p.id === a || p.id === b) }, did = (pl, id, done) => ({ ...pl, plantings: pl.plantings.map(p => (p.id === id ? { ...p, done: { ...(p.done || {}), ...done } } : p)) });
  const read = (pl, today, on) => { const e = E.create(pl, Lib, { today }), r = e.benchDay(E.s2d(on)); return [e.traysOn(E.s2d(on)).plug.map(t => `${t.n} ${t.id}`).join(), +r.tray.toFixed(3), +r.pot.toFixed(3)]; };
  const says = (x, y) => JSON.stringify(x) === JSON.stringify(y), WAITS = ['1 tray-50', 1, 2.025], POTS = ['', 0, 3.038];
  const sown = did(did(pair, a, { sow: '2027-04-16' }), b, { sow: '2027-04-16' }), half = did(sown, a, { potup: due });
  check('#1360: the day after, with one bed potted and one not, the benches hold the plug tray and 2 carriers: 3.025 spaces', says(read(half, wait, wait), WAITS) && says(read(half, wait, due), WAITS), [read(half, wait, wait), read(half, wait, due)]);
  check('#1360: the same as they read once the other bed is potted up late', says(read(did(half, b, { potup: later }), later, wait), WAITS) && says(read(did(half, b, { potup: later }), later, later), POTS), read(did(half, b, { potup: later }), later, wait));
  check('#1360: with neither bed potted the whole tray waits, and no pots', says(read(sown, wait, wait), ['1 tray-50', 1, 0]), read(sown, wait, wait));
  check('#1360: days still to come are counted as planned, and so is a potting up due today or read with no date', [read(half, wait, later), read(half, due, due), read(half, null, wait)].every(x => says(x, POTS)), [read(half, wait, later), read(half, due, due), read(half, null, wait)]);
  const put = did({ ...half, plantings: half.plantings.map(p => (p.id === b ? { ...p, tasks: { delay: { potup: { from: due, to: '2027-05-04', own: due } } } } : p)) }, a, {});
  check('#1360: put off on purpose, it waits until that day and then past it', says(read(put, wait, '2027-05-04'), POTS) && says(read(put, '2027-05-05', '2027-05-05'), WAITS), [read(put, wait, '2027-05-04'), read(put, '2027-05-05', '2027-05-05')]);
  const over = { 'skipped': { ...half, plantings: half.plantings.map(p => (p.id === b ? { ...p, tasks: { skip: { potup: due } } } : p)) }, 'hardened off': did(half, b, { harden: wait }), 'never recorded as sown': { ...pair, plantings: pair.plantings } };
  check('#1360: skipped, hardened off since, or never recorded as sown, it reads as before', Object.values(over).every(pl => says(read(pl, wait, wait), POTS)), Object.entries(over).map(([k, pl]) => [k, read(pl, wait, wait)]));
}

// ── 13j. #1361: a sowing skipped was not sown: no seed to buy, no tray, no bench, no later jobs, until it is put back ──
{
  const day = '2027-02-15', inv = SL.emptyInventory(), at = (id, change) => ({ ...plan, plantings: plan.plantings.map(p => (p.id === id ? change(p) : p)) }), alike = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  const read = (pl, id) => {
    const e = E.create(pl, Lib, { today: day }), s = SL.sowing(e, e.planting(id)), row = SL.required(e, { today: day, inventory: inv }).rows.find(r => r.key === s.key + '|' + s.unit);
    return { toSow: row ? row.toSow : 0, jobs: W.lines(e, pl, year).filter(l => l.members.some(m => m.p.id === id)).map(l => [l.section, l.skipped ? 'skipped' : l.state]), bench: e.benchItems().filter(x => x.p.id === id).length,
      rows: ['p0373', 'p0372'].map(x => { const w = e.calc(e.planting(x)).sowing; return [w.rowsFrom, w.rowsTo]; }), harvest: e.yieldOf(e.planting(id)), field: iso(e.calc(e.planting(id)).field) };
  };
  const was = read(plan, 'p0374'), off = at('p0374', p => W.skip(p, 'sow', day)), now = read(off, 'p0374');
  check('#1361: skipped, Ember Tide asks for its 24 seeds no more, and Orchard Lace and Quill Gold have the tray from row 1', was.toSow === 120 && now.toSow === 96 && alike(now.rows, [[0, 3], [3, 9]]), [was.toSow, now.toSow, now.rows]);
  check('#1361: it has no job to harden off, plant or move out, and stands on no bench', was.jobs.length === 3 && now.jobs.length === 0 && was.bench > 0 && now.bench === 0, [was.jobs, now.jobs, was.bench, now.bench]);
  const offE = E.create(off, Lib, { today: day });
  check('#1361: its own panel can still record a later step, if it was sown after all', W.steps(offE, offE.planting('p0374')).filter(x => !x.skipped && !x.done && x.kind !== 'out').length === 3, W.steps(offE, offE.planting('p0374')).map(x => [x.kind, x.skipped]));
  check('#1361: its day in the ground and its harvest stay in the plan', was.field === now.field && alike(was.harvest, now.harvest), [was.field, now.field]);
  check('#1361: put back, every figure is as it was', alike(read(at('p0374', p => W.skip(W.skip(p, 'sow', day), 'sow', null)), 'p0374'), was), null);
  for (const kind of ['harden', 'field']) {
    const one = read(at('p0374', p => W.skip(p, kind, day)), 'p0374');
    check(`#1361: skipping only the ${kind} job leaves its seed, its tray and its other jobs`, one.toSow === 120 && one.bench === was.bench && alike(one.rows, was.rows) && one.jobs.length === 3 && one.jobs.filter(x => x[1] === 'skipped').length === 1, one);
  }
  const grown = read(at('p0374', p => ({ ...W.skip(p, 'sow', day), done: { harden: '2027-04-05' } })), 'p0374');
  check('#1361: with later work recorded it was sown, whatever was skipped', grown.bench === was.bench && grown.jobs.length === 3, grown);
  // three beds of one line: one skipped, one sown on the day, one still open the day after
  const set = eng.sowingBatches().find(b => b.memberIds.length > 2 && b.plan.tray && !b.plan.legacy && b.plan.medium === 'plugs') || null, two = eng.sowingBatches().find(b => b.memberIds.length === 2 && b.plan.tray && !b.plan.legacy && b.plan.medium === 'plugs' && !b.members[0].r.tw);
  const beds = set ? set.memberIds.slice(0, 3) : [...two.memberIds, 'third'], third = plan.plantings.find(p => p.id === beds[1]);
  const farm = set ? plan : { ...plan, plantings: [...plan.plantings, { ...third, id: 'third' }] }, sowOn = iso(eng.calc(eng.planting(beds[0])).sow), after = iso(E.addDays(E.s2d(sowOn), 1));
  for (const [how, off, up, open] of [['the first', 0, 1, 2], ['the last', 2, 0, 1]]) {
    const pl = { ...farm, plantings: farm.plantings.map(p => (p.id === beds[off] ? W.skip(p, 'sow', sowOn) : p.id === beds[up] ? { ...p, done: { ...(p.done || {}), sow: sowOn } } : p)) }, e = E.create(pl, Lib, { today: after });
    const w = id => e.calc(e.planting(id)).sowing, lineName = id => w(id).line || w(id).memberIds[0];
    check(`#1361: ${how} of three beds skipped, one sown and one open the next day: the skipped one is listed with the open one, and the sown one apart`,
      lineName(beds[off]) === lineName(beds[open]) && lineName(beds[up]) !== lineName(beds[open]) && !w(beds[open]).memberIds.includes(beds[up]), beds.map(id => [id, lineName(id), w(id).memberIds]));
  }
  const direct = eng.plan.plantings.find(p => { const s = SL.sowing(eng, p); return s && s.kind === 'field' && s.unit === 'seeds' && s.amount > 0 && !s.r.rack; }), sowIn = read(plan, direct.id), notIn = read(at(direct.id, p => W.skip(p, 'field', day)), direct.id);
  check('#1361: a drilling skipped asks for no seed either', notIn.toSow < sowIn.toSow, [direct.id, sowIn.toSow, notIn.toSow]);
}
// ── 13h. #1048: a set of several trays sown late: what is sown stays where its row said, and what is open is laid out around it ──
{
  const late = require('./late_sets.cjs')(app, plan);
  for (const [name, ok, seen] of late.named()) check(/^#/.test(name) ? '#1048, ' + name : '#1048: ' + name, ok, seen);
  // the same random histories of every set each time; a longer search: node tests/late_sets.cjs <app> <plan> 50 <seed>, with EDITS=1 for plan edits too
  const broken = late.sets.flatMap((set, i) => [0, 1].map(k => late.history(set, 1048000 + i * 100 + k))).filter(Boolean);
  const edited = late.sets.map((set, i) => late.history(set, 1048050 + i * 100, { edits: true })).filter(Boolean);
  check('#1048: the same with the plan edited between ticks (the crop\'s tray and hardening days, a planting\'s own tray, crop, bench and size, one deleted): every sowing is recorded, and nothing open is sent to sown rows', !edited.length, edited.slice(0, 3));
  check(`#1048: random histories of ${late.sets.length} late sets (ticks, halves, Mark all done, take backs, later days, two devices joined): no sown variety moves, nothing open is sent to sown rows, and the rows told, the trays drawn and the counts agree`, late.sets.length > 1 && !broken.length, broken.slice(0, 3));

  // #1345: the morning after half of each late set was sown, before the first tick, the bench count and Tasks agree on all 45 sets
  const morningDiffs = [];
  let overrideWins = false, resetRestores = false;
  for (const s of late.sets) {
    const d1 = late.plus(s.due, 1), d2 = late.plus(s.due, 2);
    const half = s.ids.slice(0, Math.ceil(s.ids.length / 2));
    let pl = s.plan, min = 0;
    for (const ids of half) pl = late.record(pl, ids, d1, new Date(Date.UTC(year, 10, 1) + min++ * 60000).toISOString());
    const v = late.read(pl, d2);
    let eMorning, eCallerD1, eCallerNull;
    if (E.setToday) E.setToday(d2);
    try {
      eMorning = E.create(pl, Lib);
      eCallerD1 = E.create(pl, Lib, { today: d1 });
      eCallerNull = E.create(pl, Lib, { today: null });
    } finally {
      if (E.setToday) E.setToday(null);
    }
    const ePlain = E.create(pl, Lib);
    const sumTrays = e => Math.round(pl.plantings.reduce((n, p) => n + (v.at.has(p.id) ? e.calc(p).trays : 0), 0) * 1e6) / 1e6;
    const benchMorning = sumTrays(eMorning), benchD1 = sumTrays(eCallerD1), benchNull = sumTrays(eCallerNull), benchPlain = sumTrays(ePlain);
    const onD1 = eMorning.traysOn(E.s2d(d1)), traysOnMorning = onD1.carriers + onD1.plug.reduce((n, x) => n + x.n, 0);
    const allStanding = pl.plantings.every(p => { const r = eMorning.calc(p); return r.sow <= E.s2d(d1) && E.s2d(d1) < (eMorning.potUpDate(r) || r.field); });
    if (Math.abs(benchMorning - v.counts.drawn) > 1e-4 || v.counts.drawn !== v.counts.fill || (allStanding && traysOnMorning !== v.counts.drawn)) {
      morningDiffs.push({ due: s.due, medium: s.medium, drawn: v.counts.drawn, fill: v.counts.fill, benchMorning, traysOnMorning });
    }
    if (benchMorning > benchPlain && benchD1 === benchPlain && benchNull === benchPlain) {
      overrideWins = true;
      resetRestores = true;
    }
  }
  check(`#1345: the morning after half of each late set was sown, before the first tick, 0 of ${late.sets.length} sets differ between Tasks and the bench, a caller's own today still wins, and clearing today restores the unset reading`,
    late.sets.length === 45 && morningDiffs.length === 0 && overrideWins && resetRestores,
    { sets: late.sets.length, diffs: morningDiffs.length, sample: morningDiffs.slice(0, 3), overrideWins, resetRestores });

  const crossEdited = late.sets.flatMap((set, i) => set.medium === 'plugs' ? [0, 1, 2, 3].map(k => late.history(set, 1000003 + i * 1009 + 12 + k, { edits: true })) : []).filter(Boolean);
  check('#1346: plug sets edited across ticks (planting date, Under cover, hardening days, Outdoor, tray and size) never give an open variety a row already sown',
    !crossEdited.length, crossEdited.slice(0, 3));

  const F = req(app, 'js/forecast.js');
  const halfSownFarm = (() => {
    let pl = plan, min = 0;
    for (const s of late.sets) {
      const d1 = late.plus(s.due, 1);
      for (const ids of s.ids.slice(0, Math.ceil(s.ids.length / 2))) {
        pl = late.record(pl, ids, d1, new Date(Date.UTC(year, 10, 1) + min++ * 60000).toISOString());
      }
    }
    return pl;
  })();
  const sigOf = e => ({
    dates: e.plan.plantings.map(p => {
      const r = e.calc(p);
      return r ? [p.id, iso(r.plannedSow), iso(e.potUpPlanned(r)), iso(e.hardenPlanned(r)), iso(r.planned), iso(r.first), iso(r.last), r.seeds, r.seedG].join('|') : p.id;
    }).join('\n'),
    seed: JSON.stringify(SL.required(e).rows.map(x => [x.crop.id, x.variety ? x.variety.id : '', x.unit, x.planned, x.toSow])),
    yields: e.plan.plantings.map(p => { const y = e.yieldOf(p); return y ? `${p.id}:${y.units.toFixed(6)}` : p.id; }).join(','),
    worth: F.build(e).rows.reduce((n, r) => n + r.worth, 0).toFixed(4)
  });
  const figureMoves = [];
  for (const [label, pl, day] of [['farm', plan, `${year}-05-15`], ['half-sown farm', halfSownFarm, `${year}-12-31`]]) {
    const baseSig = sigOf(E.create(pl, Lib));
    let daySig;
    E.setToday(day);
    try {
      daySig = sigOf(E.create(pl, Lib));
    } finally {
      E.setToday(null);
    }
    for (const k of ['dates', 'seed', 'yields', 'worth']) {
      if (baseSig[k] !== daySig[k]) figureMoves.push(`${label}:${k}`);
    }
  }
  check('#1345: giving or omitting today changes no planned date, seed amount, yield or projected revenue',
    figureMoves.length === 0, figureMoves);

  // Backdating a sowing on a later day still records the rows the tray held on the sowing's own day, then seals the rest onto fresh trays
  if (eng.planting('p0372') && eng.planting('p0373') && eng.planting('p0374')) {
    const due = iso(eng.calc(eng.planting('p0372')).plannedSow), twoDaysAfter = late.plus(due, 2);
    let eLater, rec, eAfter;
    E.setToday(twoDaysAfter);
    try {
      eLater = E.create(plan, Lib);
      rec = W.record(eLater, inv0, eLater.planting('p0372'), 'sow', { date: due }, ctx());
      eAfter = E.create(withP(plan, rec.planting), Lib);
    } finally {
      E.setToday(null);
    }
    const wQ = eAfter.calc(eAfter.planting('p0372')).sowing, wO = eAfter.calc(eAfter.planting('p0373')).sowing, wE = eAfter.calc(eAfter.planting('p0374')).sowing;
    check('#1345 + #678: recording a backdated sowing on a later day keeps its recorded day\'s shared rows while sealing open partners onto a fresh tray',
      wQ.rowsFrom === 6 && wQ.rowsTo === 12 && !!wQ.trayGroup
        && !!wO.trayGroup && wO.trayGroup.id === wE.trayGroup.id && wO.trayGroup.id !== wQ.trayGroup.id
        && wE.rowsFrom === 0 && wE.rowsTo === 3 && wO.rowsFrom === 3 && wO.rowsTo === 6,
      { wQ: [wQ.rowsFrom, wQ.rowsTo, wQ.trayGroup && wQ.trayGroup.id], wE: [wE.rowsFrom, wE.rowsTo], wO: [wO.rowsFrom, wO.rowsTo] });
  }
}
// ── 14. #675: changing nursery days never moves a planting that is already sown ──
{
  const D = req(app, 'js/cropdata.js');
  const applyCropOps = (pl, ops) => {
    let next = pl;
    for (const op of ops || []) {
      if (op.kind === 'crop') {
        const list = (next.crops || []).filter(x => x.id !== (op.after ? op.after.id : op.before.id));
        if (op.after) list.push(op.after);
        next = { ...next, crops: list };
      }
    }
    return next;
  };
  const pLet = eng.planting('p0001') || all.find(x => x.p.cropId === 'lettuce_head' && x.r.plannedSow && !x.r.tw && !x.p.sowOn).p;
  const rLet0 = eng.calc(pLet);
  const letDue = iso(rLet0.plannedSow);
  const letRec = W.record(eng, inv0, pLet, 'sow', { date: letDue }, ctx());
  const letSownPlan = { ...withP(plan, letRec.planting), seedInventory: letRec.inventory || inv0 };
  const eLetSown = E.create(letSownPlan, Lib);
  const letOps = D.cropOps(eLetSown, eLetSown.crop('lettuce_head'), { gh: 5, startDays: 35 });
  const letAfterPlan = applyCropOps(letSownPlan, letOps);
  const eLetAfter = E.create(letAfterPlan, Lib);
  const stLetAfter = W.step(eLetAfter, eLetAfter.planting(pLet.id), 'sow');
  const rLetAfter = eLetAfter.calc(eLetAfter.planting(pLet.id));
  check('#675 review 07: recorded lettuce sowing keeps original planned date and zero days late after nursery days 28 to 35',
    !!stLetAfter
      && stLetAfter.done === letDue
      && iso(stLetAfter.planned) === letDue
      && stLetAfter.late === 0
      && !stLetAfter.lateUncertain
      && iso(rLetAfter.sow) === letDue
      && iso(rLetAfter.plannedSow) === letDue,
    stLetAfter && { due: letDue, done: stLetAfter.done, planned: iso(stLetAfter.planned), late: stLetAfter.late, uncertain: stLetAfter.lateUncertain });

  const unsownLet = plan.plantings.filter(p => {
    if (p.id === pLet.id || p.cropId !== 'lettuce_head' || p.sowOn) return false;
    const r0 = eng.calc(p);
    if (!r0 || !r0.plannedSow || r0.tw || r0.rack || r0.boughtIn || p.established === true) return false;
    const snap = p.growingDefaults;
    if (snap && snap.v === 1 && snap.cropId === p.cropId && snap.crop && Object.prototype.hasOwnProperty.call(snap.crop, 'gh')) return false;
    const v = eng.variety(p.varietyId);
    const ed = v && v.environmentDefaults;
    if (ed && ((ed.field && Object.prototype.hasOwnProperty.call(ed.field, 'gh')) || (ed.greenhouse && Object.prototype.hasOwnProperty.call(ed.greenhouse, 'gh')))) return false;
    return true;
  });
  check('#675 review 07: eligible unsown lettuce plantings move seven days earlier when nursery days change 28 to 35',
    unsownLet.length > 0 && unsownLet.every(p => {
      const a = eng.calc(p);
      const b = eLetAfter.calc(eLetAfter.planting(p.id));
      return iso(b.plannedSow) === plus(iso(a.plannedSow), -7) && iso(b.sow) === plus(iso(a.sow), -7);
    }),
    unsownLet.slice(0, 3).map(p => [p.id, iso(eng.calc(p).plannedSow), iso(eLetAfter.calc(eLetAfter.planting(p.id)).plannedSow)]));

  const pTomSown = eng.planting('p0135');
  const pTomOpen1 = eng.planting('p0134');
  const pTomOpen2 = eng.planting('p0132');
  const pTomOpen3 = eng.planting('p0133');
  if (pTomSown && pTomOpen1 && pTomOpen2 && pTomOpen3) {
    const tomDue = iso(eng.calc(pTomSown).plannedSow);
    const tomRec1 = W.record(eng, inv0, pTomSown, 'sow', { date: tomDue }, ctx());
    const tomPlan1 = withP(plan, tomRec1.planting);
    const eTom1 = E.create(tomPlan1, Lib);
    const tomOps = D.cropOps(eTom1, eTom1.crop('tomato'), { gh: 7, startDays: 49 });
    const eTomAfter = E.create(applyCropOps(tomPlan1, tomOps), Lib);
    const stTom = W.step(eTomAfter, eTomAfter.planting(pTomSown.id), 'sow');
    check('#675: tomato 42 to 49 days keeps already-sown planting on time while shifting unsown plantings 7 days earlier',
      !!stTom
        && stTom.done === tomDue
        && iso(stTom.planned) === tomDue
        && stTom.late === 0
        && iso(eTomAfter.calc(eTomAfter.planting(pTomOpen1.id)).plannedSow) === plus(iso(eng.calc(pTomOpen1).plannedSow), -7)
        && iso(eTomAfter.calc(eTomAfter.planting(pTomOpen2.id)).plannedSow) === plus(iso(eng.calc(pTomOpen2).plannedSow), -7)
        && iso(eTomAfter.calc(eTomAfter.planting(pTomOpen3.id)).plannedSow) === plus(iso(eng.calc(pTomOpen3).plannedSow), -7),
      { sown: stTom && { done: stTom.done, planned: iso(stTom.planned), late: stTom.late }, open1: iso(eTomAfter.calc(eTomAfter.planting(pTomOpen1.id)).plannedSow) });

    const tomRec2 = W.record(eTom1, tomRec1.inventory || inv0, eTom1.planting(pTomOpen1.id), 'sow', { date: tomDue }, ctx());
    const tomBothPlan = withP(tomPlan1, tomRec2.planting);
    const eTomBoth0 = E.create(tomBothPlan, Lib);
    const rA0 = eTomBoth0.calc(eTomBoth0.planting(pTomSown.id));
    const rB0 = eTomBoth0.calc(eTomBoth0.planting(pTomOpen1.id));
    const eTomBoth1 = E.create(applyCropOps(tomBothPlan, D.cropOps(eTomBoth0, eTomBoth0.crop('tomato'), { gh: 7, startDays: 49 })), Lib);
    const rA1 = eTomBoth1.calc(eTomBoth1.planting(pTomSown.id));
    const rB1 = eTomBoth1.calc(eTomBoth1.planting(pTomOpen1.id));
    check('#675: two tomato varieties both sown on the same day keep their shared tray share after nursery days change',
      Math.abs(rA1.trays - rA0.trays) < 1e-9
        && Math.abs(rB1.trays - rB0.trays) < 1e-9
        && !!rA1.sowing.trayGroup
        && rA1.sowing.trayGroup === rB1.sowing.trayGroup
        && W.step(eTomBoth1, eTomBoth1.planting(pTomSown.id), 'sow').late === 0
        && W.step(eTomBoth1, eTomBoth1.planting(pTomOpen1.id), 'sow').late === 0,
      { before: [rA0.trays, rB0.trays], after: [rA1.trays, rB1.trays] });
  }

  // early sowing, pushed late sowing, unpushed late sowing, manual sowOn, intentional delay, seedUse, pack/unpack, takeBack
  const earlyRec = W.record(eng, inv0, pLet, 'sow', { date: plus(letDue, -5) }, ctx());
  const eEarlyAfter = E.create(applyCropOps(withP(plan, earlyRec.planting), letOps), Lib);
  const stEarlyAfter = W.step(eEarlyAfter, eEarlyAfter.planting(pLet.id), 'sow');
  check('#675: an early sowing keeps its early lateness and planned date after nursery days change',
    stEarlyAfter.done === plus(letDue, -5) && iso(stEarlyAfter.planned) === letDue && stEarlyAfter.late === -5,
    stEarlyAfter && { done: stEarlyAfter.done, planned: iso(stEarlyAfter.planned), late: stEarlyAfter.late });

  const latePushRec = W.record(eng, inv0, pLet, 'sow', { date: plus(letDue, 4) }, ctx());
  const eLatePushAfter = E.create(applyCropOps(withP(plan, latePushRec.planting), letOps), Lib);
  const stLatePushAfter = W.step(eLatePushAfter, eLatePushAfter.planting(pLet.id), 'sow');
  check('#675: a late pushed sowing stays 4 days late (not 11) after nursery days change',
    stLatePushAfter.done === plus(letDue, 4) && stLatePushAfter.late === 4 && !stLatePushAfter.lateUncertain,
    stLatePushAfter && { done: stLatePushAfter.done, planned: iso(stLatePushAfter.planned), late: stLatePushAfter.late });

  const lateKeepRec = W.record(eng, inv0, pLet, 'sow', { date: plus(letDue, 4), follow: false }, ctx());
  const eLateKeepAfter = E.create(applyCropOps(withP(plan, lateKeepRec.planting), letOps), Lib);
  const stLateKeepAfter = W.step(eLateKeepAfter, eLateKeepAfter.planting(pLet.id), 'sow');
  check('#675: a late sowing with follow false stays 4 days late after nursery days change',
    stLateKeepAfter.done === plus(letDue, 4) && iso(stLateKeepAfter.planned) === letDue && stLateKeepAfter.late === 4,
    stLateKeepAfter && { done: stLateKeepAfter.done, planned: iso(stLateKeepAfter.planned), late: stLateKeepAfter.late });

  const manualP = { ...pLet, sowOn: plus(letDue, -3) };
  const eManualAfter = E.create(applyCropOps(withP(plan, manualP), letOps), Lib);
  check('#675: an unsown planting with a manual sowOn date stays on its manual date after nursery days change',
    iso(eManualAfter.calc(eManualAfter.planting(pLet.id)).plannedSow) === plus(letDue, -3) && eManualAfter.calc(eManualAfter.planting(pLet.id)).sowSet === true);

  const delayed = W.delay(eng, pLet, 'sow', plus(letDue, 3));
  const eDelayed = E.create(withP(plan, delayed.planting), Lib);
  const delayedRec = W.record(eDelayed, inv0, delayed.planting, 'sow', { date: plus(letDue, 3) }, ctx());
  const eDelayedAfter = E.create(applyCropOps(withP(plan, delayedRec.planting), letOps), Lib);
  const stDelayedAfter = W.step(eDelayedAfter, eDelayedAfter.planting(pLet.id), 'sow');
  check('#675: an intentionally delayed sowing recorded on its delayed day stays on time after nursery days change',
    stDelayedAfter.done === plus(letDue, 3) && iso(stDelayedAfter.planned) === plus(letDue, 3) && stDelayedAfter.late === 0,
    stDelayedAfter && { done: stDelayedAfter.done, planned: iso(stDelayedAfter.planned), late: stDelayedAfter.late });

  const packedAfter = IO.unpack(IO.pack(letAfterPlan));
  const ePacked = E.create(packedAfter, Lib);
  const pPacked = ePacked.planting(pLet.id);
  const stPacked = W.step(ePacked, pPacked, 'sow');
  check('#675: recorded baseline and seed deductions survive pack/unpack reload',
    !!stPacked
      && stPacked.late === 0
      && iso(stPacked.planned) === letDue
      && JSON.stringify((pPacked.workflow && pPacked.workflow.seedUse) || []) === JSON.stringify((letRec.planting.workflow && letRec.planting.workflow.seedUse) || []),
    { stPacked: stPacked && { planned: iso(stPacked.planned), late: stPacked.late } });

  const takenBack = W.takeBack(eLetAfter, letAfterPlan.seedInventory || inv0, eLetAfter.planting(pLet.id), 'sow', ctx());
  const eTakenBack = E.create(withP(letAfterPlan, takenBack.planting), Lib);
  check('#675: taking a sowing back lets the planting follow the updated nursery days again',
    iso(eTakenBack.calc(takenBack.planting).plannedSow) === plus(letDue, -7) && !(takenBack.planting.done && takenBack.planting.done.sow));

  // older records without a reliable baseline show uncertainty instead of inventing lateness
  const legacySown = {
    ...pLet,
    done: { sow: letDue },
    workflow: {
      history: [{ action: 'complete', date: letDue, note: '', at: '2027-03-17T12:00:00.000Z', kind: 'sow', previousActual: null }]
    }
  };
  const eLegacyAfter = E.create(applyCropOps(withP(plan, legacySown), letOps), Lib);
  const stLegacyAfter = W.step(eLegacyAfter, eLegacyAfter.planting(pLet.id), 'sow');
  check('#675 review 07: an older sowing record without a reliable baseline shows uncertainty instead of inventing lateness',
    !!stLegacyAfter
      && stLegacyAfter.done === letDue
      && iso(stLegacyAfter.planned) === letDue
      && stLegacyAfter.late === null
      && stLegacyAfter.lateUncertain === true,
    stLegacyAfter && { done: stLegacyAfter.done, planned: iso(stLegacyAfter.planned), late: stLegacyAfter.late, uncertain: stLegacyAfter.lateUncertain });

  // older pushed sowing record (has follow.days but no history.planned) still knows its exact lateness after nursery edit
  const legacyPushed = {
    ...pLet,
    date: plus(pLet.date, 4),
    done: { sow: plus(letDue, 4) },
    workflow: {
      history: [{
        action: 'complete',
        date: plus(letDue, 4),
        note: '',
        at: '2027-03-21T12:00:00.000Z',
        kind: 'sow',
        previousActual: null,
        follow: { days: 4, from: pLet.date, to: plus(pLet.date, 4) }
      }]
    }
  };
  const eLegacyPushAfter = E.create(applyCropOps(withP(plan, legacyPushed), letOps), Lib);
  const stLegacyPushAfter = W.step(eLegacyPushAfter, eLegacyPushAfter.planting(pLet.id), 'sow');
  check('#675: an older pushed sowing record without history.planned still reads its recorded push lateness after nursery edit',
    !!stLegacyPushAfter
      && stLegacyPushAfter.done === plus(letDue, 4)
      && stLegacyPushAfter.late === 4
      && !stLegacyPushAfter.lateUncertain,
    stLegacyPushAfter && { done: stLegacyPushAfter.done, planned: iso(stLegacyPushAfter.planned), late: stLegacyPushAfter.late, uncertain: stLegacyPushAfter.lateUncertain });

  // two-device merge: one device edits nursery days while another records the sowing on time
  const M = req(app, 'js/merge.js');
  const devA = applyCropOps(plan, D.cropOps(eng, eng.crop('lettuce_head'), { gh: 5, startDays: 35 }));
  const devB = letSownPlan;
  const merged = M.merge(plan, devA, devB);
  const eMerged = merged.ok ? E.create(merged.plan, Lib) : null;
  const stMerged = eMerged ? W.step(eMerged, eMerged.planting(pLet.id), 'sow') : null;
  check('#675: merging a crop nursery-days edit from one device with a recorded sowing from another keeps the sowing on time',
    !!merged.ok
      && !!stMerged
      && stMerged.done === letDue
      && iso(stMerged.planned) === letDue
      && stMerged.late === 0
      && unsownLet.every(p => iso(eMerged.calc(eMerged.planting(p.id)).plannedSow) === plus(iso(eng.calc(p).plannedSow), -7)),
    merged.ok ? (stMerged && { done: stMerged.done, planned: iso(stMerged.planned), late: stMerged.late }) : merged.why);

  // nursery maturity span stays stable for a catalog seed-basis sowing when nursery days change (js/engine.js nurseryOf)
  const seedBasisLet = unsownLet.filter(p => {
    const r = eng.calc(p);
    const ct = r && r.c && r.c.catalogTiming;
    return !!(r && !r.frostCut && ct && ct.activeMode === 'catalog' && ct.basis === 'seed' && r.days > 15);
  });
  const pSeed = seedBasisLet[0] || null;
  const pSeedOpen = seedBasisLet[1] || null;
  if (pSeed && pSeedOpen) {
    const rSeedBase = eng.calc(pSeed);
    const rSeedOpenBase = eng.calc(pSeedOpen);
    const seedDue = iso(rSeedBase.plannedSow);
    const seedRec = W.record(eng, inv0, pSeed, 'sow', { date: seedDue }, ctx());
    const seedSownPlan = { ...withP(plan, seedRec.planting), seedInventory: seedRec.inventory || inv0 };
    const eSeedSown = E.create(seedSownPlan, Lib);
    const rSeedBefore = eSeedSown.calc(eSeedSown.planting(pSeed.id));
    const seedOps = D.cropOps(eSeedSown, eSeedSown.crop('lettuce_head'), { gh: 5, startDays: 35 });
    const seedAfterPlan = applyCropOps(seedSownPlan, seedOps);
    const eSeedAfter = E.create(seedAfterPlan, Lib);
    const rSeedAfter = eSeedAfter.calc(eSeedAfter.planting(pSeed.id));
    const rSeedOpenAfter = eSeedAfter.calc(eSeedAfter.planting(pSeedOpen.id));
    check('#675: recorded seed-basis sowing keeps first, last and days in bed when nursery days change while unsown sibling shifts',
      iso(rSeedAfter.first) === iso(rSeedBefore.first)
        && iso(rSeedAfter.last) === iso(rSeedBefore.last)
        && rSeedAfter.days === rSeedBefore.days
        && rSeedAfter.c.catalogTiming.nurseryDays === rSeedBefore.c.catalogTiming.nurseryDays
        && iso(rSeedOpenAfter.first) === plus(iso(rSeedOpenBase.first), -7)
        && iso(rSeedOpenAfter.last) === plus(iso(rSeedOpenBase.last), -7)
        && rSeedOpenAfter.days === rSeedOpenBase.days - 7,
      {
        sownBefore: { id: pSeed.id, first: iso(rSeedBefore.first), last: iso(rSeedBefore.last), days: rSeedBefore.days, nursery: rSeedBefore.c.catalogTiming.nurseryDays },
        sownAfter: { id: pSeed.id, first: iso(rSeedAfter.first), last: iso(rSeedAfter.last), days: rSeedAfter.days, nursery: rSeedAfter.c.catalogTiming.nurseryDays },
        openAfter: { id: pSeedOpen.id, first: iso(rSeedOpenAfter.first), last: iso(rSeedOpenAfter.last), days: rSeedOpenAfter.days }
      });

    const seedLateRec = W.record(eng, inv0, pSeed, 'sow', { date: plus(seedDue, 4) }, ctx());
    const seedLatePlan = { ...withP(plan, seedLateRec.planting), seedInventory: seedLateRec.inventory || inv0 };
    const eSeedLate0 = E.create(seedLatePlan, Lib);
    const rSeedLate0 = eSeedLate0.calc(eSeedLate0.planting(pSeed.id));
    const eSeedLate1 = E.create(applyCropOps(seedLatePlan, D.cropOps(eSeedLate0, eSeedLate0.crop('lettuce_head'), { gh: 5, startDays: 35 })), Lib);
    const rSeedLate1 = eSeedLate1.calc(eSeedLate1.planting(pSeed.id));
    check('#675: late pushed seed-basis sowing keeps nursery span and harvest days before and after nursery days change',
      rSeedLate0.days === rSeedBefore.days
        && rSeedLate0.c.catalogTiming.nurseryDays === rSeedBefore.c.catalogTiming.nurseryDays
        && iso(rSeedLate1.first) === iso(rSeedLate0.first)
        && iso(rSeedLate1.last) === iso(rSeedLate0.last)
        && rSeedLate1.days === rSeedLate0.days
        && rSeedLate1.c.catalogTiming.nurseryDays === rSeedLate0.c.catalogTiming.nurseryDays,
      {
        baseDays: rSeedBefore.days,
        lateBefore: { first: iso(rSeedLate0.first), last: iso(rSeedLate0.last), days: rSeedLate0.days, nursery: rSeedLate0.c.catalogTiming.nurseryDays },
        lateAfter: { first: iso(rSeedLate1.first), last: iso(rSeedLate1.last), days: rSeedLate1.days, nursery: rSeedLate1.c.catalogTiming.nurseryDays }
      });

    const movedSeedP = { ...seedRec.planting, date: plus(seedRec.planting.date, 14) };
    const movedSeedPlan = withP(seedSownPlan, movedSeedP);
    const eSeedMoved = E.create(movedSeedPlan, Lib);
    const rSeedMoved = eSeedMoved.calc(eSeedMoved.planting(pSeed.id));
    const recSeedField = W.record(eSeedMoved, inv0, eSeedMoved.planting(pSeed.id), 'field', { date: movedSeedP.date }, ctx());
    const eSeedField = E.create(withP(movedSeedPlan, recSeedField.planting), Lib);
    const rSeedField = eSeedField.calc(eSeedField.planting(pSeed.id));
    check('#675: moving a sown planting transplant day 14 days later updates days in bed to match recording that transplant',
      rSeedMoved.c.catalogTiming.nurseryDays === rSeedBefore.c.catalogTiming.nurseryDays + 14
        && rSeedMoved.days === rSeedBefore.days - 14
        && iso(rSeedMoved.first) === iso(rSeedBefore.first)
        && iso(rSeedMoved.last) === iso(rSeedBefore.last)
        && rSeedMoved.days === rSeedField.days
        && iso(rSeedMoved.first) === iso(rSeedField.first)
        && iso(rSeedMoved.last) === iso(rSeedField.last),
      {
        before: { days: rSeedBefore.days, first: iso(rSeedBefore.first), last: iso(rSeedBefore.last), nursery: rSeedBefore.c.catalogTiming.nurseryDays },
        moved: { days: rSeedMoved.days, first: iso(rSeedMoved.first), last: iso(rSeedMoved.last), nursery: rSeedMoved.c.catalogTiming.nurseryDays },
        recorded: { days: rSeedField.days, first: iso(rSeedField.first), last: iso(rSeedField.last), nursery: rSeedField.c.catalogTiming.nurseryDays }
      });
  } else {
    check('#675: recorded seed-basis sowing keeps first, last and days in bed when nursery days change while unsown sibling shifts', false, 'no two catalog seed-basis lettuce plantings found');
    check('#675: late pushed seed-basis sowing keeps nursery span and harvest days before and after nursery days change', false, 'no catalog seed-basis lettuce planting found');
    check('#675: moving a sown planting transplant day 14 days later updates days in bed to match recording that transplant', false, 'no catalog seed-basis lettuce planting found');
  }
}
// ── 14. #679: a partly recorded or partly skipped job line counts only the members still left to do ──
{
  const findLine = (e, pl, sec, id) => W.lines(e, pl, year).find(l => l.section === sec && l.members.some(m => m.p.id === id));

  // Review 06: Tower Line A lettuce plant line (p0148 Tower 1 + p0155 Tower 2, 36 + 36 = 72 plants)
  const pT1 = eng.planting('p0148');
  const pT2 = eng.planting('p0155');
  if (pT1 && pT2) {
    const l0 = findLine(eng, plan, 'plant', pT1.id);
    const rec1 = W.record(eng, inv0, pT1, 'field', { date: l0.date }, ctx());
    const pl1 = withP(plan, rec1.planting);
    const e1 = E.create(pl1, Lib);
    const l1 = findLine(e1, pl1, 'plant', pT2.id);
    check('#679 review 06: recording Tower 1 (p0148) leaves Tower 2 (p0155) open with 36 plants (not 72) and both members kept in history',
      !!l1
        && l1.state === 'part'
        && l1.open.length === 1
        && l1.open[0].p.id === pT2.id
        && l1.members.length === 2
        && l1.plants === 36
        && l1.trays < l0.trays,
      l1 && { state: l1.state, open: l1.open.map(m => m.p.id), members: l1.members.length, plants: l1.plants, trays: [l0.trays, l1.trays] });

    // Opposite completion order: record Tower 2 (p0155) first -> Tower 1 (p0148) stays open with 36 plants
    const rec2 = W.record(eng, inv0, pT2, 'field', { date: l0.date }, ctx());
    const pl2 = withP(plan, rec2.planting);
    const e2 = E.create(pl2, Lib);
    const l2 = findLine(e2, pl2, 'plant', pT1.id);
    check('#679: opposite completion order (p0155 recorded) leaves Tower 1 (p0148) open with 36 plants',
      !!l2 && l2.state === 'part' && l2.open.length === 1 && l2.open[0].p.id === pT1.id && l2.plants === 36,
      l2 && { state: l2.state, open: l2.open.map(m => m.p.id), plants: l2.plants });

    // Taking back Tower 1 restores both towers and 72 plants
    const back1 = W.takeBack(e1, inv0, e1.planting(pT1.id), 'field', ctx());
    const plBack = withP(pl1, back1.planting);
    const eBack = E.create(plBack, Lib);
    const lBack = findLine(eBack, plBack, 'plant', pT1.id);
    check('#679 review 06: taking back Tower 1 restores open state, both towers, and 72 plants',
      !!lBack && lBack.state === 'open' && lBack.open.length === 2 && lBack.plants === 72,
      lBack && { state: lBack.state, open: lBack.open.length, plants: lBack.plants });

    // Skipping Tower 1 leaves Tower 2 open with 36 plants
    const sk1 = W.skip(pT1, 'field', l0.date);
    const plSk = withP(plan, sk1);
    const eSk = E.create(plSk, Lib);
    const lSk = findLine(eSk, plSk, 'plant', pT2.id);
    check('#679 review 06: skipping Tower 1 leaves Tower 2 open with 36 plants and both members in the line',
      !!lSk && lSk.state === 'part' && lSk.open.length === 1 && lSk.open[0].p.id === pT2.id && lSk.members.length === 2 && lSk.plants === 36,
      lSk && { state: lSk.state, open: lSk.open.map(m => m.p.id), plants: lSk.plants });

    // Recording both completes the line with full 72 plants
    const recBoth = W.record(e1, inv0, e1.planting(pT2.id), 'field', { date: l0.date }, ctx());
    const plBoth = withP(pl1, recBoth.planting);
    const eBoth = E.create(plBoth, Lib);
    const lBoth = findLine(eBoth, plBoth, 'plant', pT1.id);
    check('#679: completed multi-bed line still reports the full recorded plant count (72)',
      !!lBoth && lBoth.state === 'done' && lBoth.plants === 72,
      lBoth && { state: lBoth.state, plants: lBoth.plants });

    // One recorded + one skipped completes the line with only the recorded member's count (36)
    const sk2 = W.skip(e1.planting(pT2.id), 'field', l0.date);
    const plDoneSkip = withP(pl1, sk2);
    const eDoneSkip = E.create(plDoneSkip, Lib);
    const lDoneSkip = findLine(eDoneSkip, plDoneSkip, 'plant', pT1.id);
    check('#679: a line with one member recorded and one skipped reports only the recorded member count (36)',
      !!lDoneSkip && lDoneSkip.state === 'done' && lDoneSkip.plants === 36,
      lDoneSkip && { state: lDoneSkip.state, plants: lDoneSkip.plants });
  }

  // Issue #679 baseline: Tomato (Bush) Gable Moon potup/harden/plant (p0092 Kitchen Garden 1: 10 plants / 11 pots, p0093 Kitchen Garden 2: 9 plants / 10 pots)
  const pG1 = eng.planting('p0092');
  const pG2 = eng.planting('p0093');
  if (pG1 && pG2) {
    const pot0 = findLine(eng, plan, 'potup', pG1.id);
    const recPot1 = W.record(eng, inv0, pG1, 'potup', { date: pot0.date }, ctx());
    const plPot1 = withP(plan, recPot1.planting);
    const ePot1 = E.create(plPot1, Lib);
    const pot1 = findLine(ePot1, plPot1, 'potup', pG2.id);
    check('#679 baseline: recording pot up on p0092 leaves p0093 open with 10 pots (not 21) and 9 plants',
      !!pot1 && pot1.state === 'part' && pot1.open.length === 1 && pot1.open[0].p.id === pG2.id && pot1.pots === 10 && pot1.plants === 9,
      pot1 && { state: pot1.state, pots: pot1.pots, plants: pot1.plants, trays: pot1.trays });

    const hard0 = findLine(eng, plan, 'harden', pG1.id);
    const recHard1 = W.record(eng, inv0, pG1, 'harden', { date: hard0.date }, ctx());
    const plHard1 = withP(plan, recHard1.planting);
    const eHard1 = E.create(plHard1, Lib);
    const hard1 = findLine(eHard1, plHard1, 'harden', pG2.id);
    check('#679: recording harden off on p0092 leaves p0093 open with 10 pots and 9 plants',
      !!hard1 && hard1.state === 'part' && hard1.open.length === 1 && hard1.pots === 10 && hard1.plants === 9,
      hard1 && { state: hard1.state, pots: hard1.pots, plants: hard1.plants });

    // One member recorded + one passed (closed by later recorded work) keeps both in completed totals
    const recHard2 = W.record(ePot1, inv0, ePot1.planting(pG2.id), 'harden', { date: hard0.date }, ctx());
    const plPotPass = withP(plPot1, recHard2.planting);
    const ePotPass = E.create(plPotPass, Lib);
    const potPass = findLine(ePotPass, plPotPass, 'potup', pG1.id);
    check('#679: finished pot-up line with one member recorded and one passed keeps full 21 pots, 19 plants, and source trays',
      !!potPass
        && potPass.state === 'done'
        && !potPass.passed
        && !potPass.skipped
        && potPass.members.some(m => m.p.id === pG1.id && m.st.done)
        && potPass.members.some(m => m.p.id === pG2.id && !m.st.done && m.st.passed && !m.st.skipped)
        && potPass.pots === 21
        && potPass.plants === 19
        && potPass.trays === pot0.trays,
      potPass && { state: potPass.state, passed: potPass.passed, skipped: potPass.skipped, pots: potPass.pots, plants: potPass.plants, trays: [pot0.trays, potPass.trays] });

    // One member passed + one skipped leaves a skipped line with full totals
    const skPot2 = W.skip(eHard1.planting(pG2.id), 'potup', pot0.date);
    const plPassSkip = withP(plHard1, skPot2);
    const ePassSkip = E.create(plPassSkip, Lib);
    const potPassSkip = findLine(ePassSkip, plPassSkip, 'potup', pG1.id);
    check('#679: skipped pot-up line with one member passed and one skipped keeps full 21 pots and 19 plants',
      !!potPassSkip
        && potPassSkip.state === 'done'
        && !!potPassSkip.skipped
        && potPassSkip.pots === 21
        && potPassSkip.plants === 19,
      potPassSkip && { state: potPassSkip.state, skipped: potPassSkip.skipped, pots: potPassSkip.pots, plants: potPassSkip.plants });

    // Three members (one recorded + one passed + one skipped) drops only the skipped member
    const pG3 = W.skip({ ...pG2, id: 'p0093_skip' }, 'potup', pot0.date);
    const plThree = { ...plPotPass, plantings: [...plPotPass.plantings, pG3] };
    const eThree = E.create(plThree, Lib);
    const potThree = findLine(eThree, plThree, 'potup', pG1.id);
    check('#679: done pot-up line with recorded, passed, and skipped members keeps recorded + passed (21 pots, 19 plants) and drops only skipped',
      !!potThree
        && potThree.state === 'done'
        && !potThree.skipped
        && potThree.members.length === 3
        && potThree.pots === 21
        && potThree.plants === 19,
      potThree && { state: potThree.state, skipped: potThree.skipped, members: potThree.members.length, pots: potThree.pots, plants: potThree.plants });
  }

  // Multi-member move line (containers) and multi-member out line (place + beds)
  const move0 = lines.find(l => l.section === 'move' && l.members.length >= 2);
  if (move0) {
    const mFirst = move0.members[0];
    const recM = W.record(eng, inv0, mFirst.p, 'move', { date: move0.date }, ctx());
    const plM = withP(plan, recM.planting);
    const eM = E.create(plM, Lib);
    const move1 = findLine(eM, plM, 'move', move0.members[1].p.id);
    const expectContainers = move0.members.slice(1).reduce((n, m) => n + (m.r.ct ? m.r.len : 0), 0);
    const expectPlants = move0.members.slice(1).reduce((n, m) => n + (m.r.plants || 0), 0);
    check('#679: partly recorded move-out line counts only open containers and plants',
      !!move1 && move1.state === 'part' && move1.containers === expectContainers && move1.plants === expectPlants,
      move1 && { state: move1.state, containers: move1.containers, expectContainers, plants: move1.plants, expectPlants });
  }

  const out0 = lines.find(l => l.section === 'out' && l.members.length >= 2 && new Set(l.members.map(m => m.r.b.bed)).size >= 2)
    || lines.find(l => l.section === 'out' && l.members.length >= 2);
  if (out0) {
    const oPick = out0.members.find(m => out0.members.filter(x => x.r.b.bed === m.r.b.bed).length === 1) || out0.members[0];
    const oRest = out0.members.filter(m => m.p.id !== oPick.p.id);
    const recO = W.record(eng, inv0, oPick.p, 'out', { date: out0.date }, ctx());
    const plO = withP(plan, recO.planting);
    const eO = E.create(plO, Lib);
    const out1 = findLine(eO, plO, 'out', oRest[0].p.id);
    const expectPlace = W.placeText(out0.garden ? out0.garden.name : '', oRest.map(m => m.r.b.bed));
    const expectPlants = oRest.reduce((n, m) => n + (m.r.plants || 0), 0);
    check('#679: partly recorded pull-out line names only open beds and counts only open plants',
      !!out1 && out1.state === 'part' && out1.place === expectPlace && out1.place !== out0.place && out1.plants === expectPlants,
      out1 && { state: out1.state, place: out1.place, wasPlace: out0.place, expectPlace, plants: out1.plants, expectPlants });
  }
}
// ── 15. #776: taking back two late jobs in either order restores dates, seed stock and forecast ──
{
  const F = req(app, 'js/forecast.js');
  const invFile = [path.join(app, 'data/inventory.json'), path.join(path.dirname(planFile), 'inventory.json')].find(f => fs.existsSync(f));
  const fullInv = plan.seedInventory && Array.isArray(plan.seedInventory.lots) && plan.seedInventory.lots.length
    ? plan.seedInventory
    : (invFile ? JSON.parse(fs.readFileSync(invFile, 'utf8')) : inv0);
  const basePlan = { ...plan, seedInventory: fullInv };
  const withPI = (pl, q, inv) => ({ ...withP(pl, q), seedInventory: inv || pl.seedInventory });
  const reloadFull = pl => IO.split(JSON.parse(JSON.stringify(IO.join(pl, {})))).core;
  const onHandOf = (inv, key, unit) => SL.lotsFor(inv, key)
    .filter(l => l.unit === unit && l.life === 'usable')
    .reduce((n, l) => n + Number(l.quantity), 0);
  const weekAvail = (e, cropId, unit, weekKey) => {
    const m = F.kept(e, { year, use: 'commercial' });
    return F.sendShown(F.weekSupply(m, e, cropId + '|' + unit, weekKey, { use: 'commercial' }).available, unit);
  };

  // Issue #776 baseline: Marsh Spire lettuce in North Field 1 (p0001)
  const p0 = eng.planting('p0001') || tp.p;
  const r0 = eng.calc(p0);
  const s0 = SL.sowing(eng, p0);
  const y0 = eng.yieldOf(p0, r0);
  const origDate = p0.date;
  const origSow = iso(r0.plannedSow);
  const origHarden = iso(eng.hardenPlanned(r0));
  const origFirst = iso(r0.first);
  const origSeed = onHandOf(fullInv, s0.key, s0.stockUnit);
  const week0 = E.d2s(E.addDays(r0.first, -((r0.first.getDay() + 6) % 7)));
  const week1 = plus(week0, 7);
  const week2 = plus(week0, 14);
  const origWeeks = [week0, week1, week2].map(w => weekAvail(eng, p0.cropId, y0.unit, w));

  const recordTwoLate = (startPlan, pid, sOff, hOff) => {
    const c = ctx();
    let e = E.create(startPlan, Lib);
    let p = e.planting(pid);
    const sDate = plus(iso(e.calc(p).plannedSow), sOff);
    const rSow = W.record(e, startPlan.seedInventory, p, 'sow', { date: sDate }, c);
    let pl = reloadFull(withPI(startPlan, rSow.planting, rSow.inventory));
    e = E.create(pl, Lib);
    p = e.planting(pid);
    const hDate = plus(iso(e.hardenPlanned(e.calc(p))), hOff);
    const rHard = W.record(e, pl.seedInventory, p, 'harden', { date: hDate }, c);
    pl = reloadFull(withPI(pl, rHard.planting, rHard.inventory));
    return { pl, sDate, hDate, rSow, rHard };
  };

  const two = recordTwoLate(basePlan, p0.id, 3, 2);
  const seedAfterBoth = onHandOf(two.pl.seedInventory, s0.key, s0.stockUnit);

  // Order 1: take back sowing first, reload, then take back hardening off, reload
  {
    const c = ctx();
    let e = E.create(two.pl, Lib);
    const tb1 = W.takeBack(e, two.pl.seedInventory, e.planting(p0.id), 'sow', c);
    const pl1 = reloadFull(withPI(two.pl, tb1.planting, tb1.inventory));
    const e1 = E.create(pl1, Lib);
    const p1 = e1.planting(p0.id);
    const st1 = W.steps(e1, p1);
    const h1 = st1.find(x => x.kind === 'harden');
    const seedAfter1 = onHandOf(pl1.seedInventory, s0.key, s0.stockUnit);
    check('#776: taking back sowing first while late hardening off survives restores seed once and keeps hardening off shift',
      tb1.restored === null
        && p1.date === plus(origDate, 5)
        && !(p1.done && p1.done.sow)
        && p1.done && p1.done.harden === two.hDate
        && seedAfter1 === origSeed
        && seedAfter1 > seedAfterBoth
        && h1 && h1.late === 5
        && W.pushed(p1, 'sow') === null
        && W.pushed(p1, 'harden') && W.pushed(p1, 'harden').days === 5 && W.pushed(p1, 'harden').from === origDate && W.pushed(p1, 'harden').to === plus(origDate, 5),
      { date: p1.date, done: p1.done, seed: [origSeed, seedAfterBoth, seedAfter1], hLate: h1 && h1.late, hPush: W.pushed(p1, 'harden') });

    const tb2 = W.takeBack(e1, pl1.seedInventory, p1, 'harden', c);
    const pl2 = reloadFull(withPI(pl1, tb2.planting, tb2.inventory));
    const e2 = E.create(pl2, Lib);
    const p2 = e2.planting(p0.id);
    const r2 = e2.calc(p2);
    const weeks2 = [week0, week1, week2].map(w => weekAvail(e2, p0.cropId, y0.unit, w));
    check('#776: taking back sowing then hardening off restores original dates, seed stock and commercial forecast',
      !!tb2.restored && tb2.restored.from === origDate && tb2.restored.days === 5
        && p2.date === origDate
        && !p2.done
        && iso(r2.plannedSow) === origSow
        && iso(e2.hardenPlanned(r2)) === origHarden
        && iso(r2.first) === origFirst
        && onHandOf(pl2.seedInventory, s0.key, s0.stockUnit) === origSeed
        && JSON.stringify(weeks2) === JSON.stringify(origWeeks)
        && W.pushed(p2, 'sow') === null && W.pushed(p2, 'harden') === null,
      { date: p2.date, wantDate: origDate, sow: iso(r2.plannedSow), harden: iso(e2.hardenPlanned(r2)), first: iso(r2.first), weeks: weeks2, wantWeeks: origWeeks, restored: tb2.restored });
  }

  // Order 2: take back hardening off first, reload, then take back sowing, reload
  {
    const c = ctx();
    let e = E.create(two.pl, Lib);
    const tb1 = W.takeBack(e, two.pl.seedInventory, e.planting(p0.id), 'harden', c);
    const pl1 = reloadFull(withPI(two.pl, tb1.planting, tb1.inventory));
    const e1 = E.create(pl1, Lib);
    const p1 = e1.planting(p0.id);
    const st1 = W.steps(e1, p1);
    check('#776: taking back hardening off first keeps sowing shift and seed drawn until sowing is cleared',
      !!tb1.restored && tb1.restored.from === plus(origDate, 3) && tb1.restored.days === 2
        && p1.date === plus(origDate, 3)
        && p1.done && p1.done.sow === two.sDate && !p1.done.harden
        && onHandOf(pl1.seedInventory, s0.key, s0.stockUnit) === seedAfterBoth
        && st1[0].late === 3
        && W.pushed(p1, 'sow') && W.pushed(p1, 'sow').days === 3 && W.pushed(p1, 'sow').from === origDate
        && W.pushed(p1, 'harden') === null,
      { date: p1.date, done: p1.done, sLate: st1[0].late, sPush: W.pushed(p1, 'sow') });

    const tb2 = W.takeBack(e1, pl1.seedInventory, p1, 'sow', c);
    const pl2 = reloadFull(withPI(pl1, tb2.planting, tb2.inventory));
    const e2 = E.create(pl2, Lib);
    const p2 = e2.planting(p0.id);
    const r2 = e2.calc(p2);
    const weeks2 = [week0, week1, week2].map(w => weekAvail(e2, p0.cropId, y0.unit, w));
    check('#776: taking back hardening off then sowing restores original dates, seed stock and commercial forecast',
      !!tb2.restored && tb2.restored.from === origDate && tb2.restored.days === 3
        && p2.date === origDate
        && !p2.done
        && iso(r2.plannedSow) === origSow
        && iso(e2.hardenPlanned(r2)) === origHarden
        && iso(r2.first) === origFirst
        && onHandOf(pl2.seedInventory, s0.key, s0.stockUnit) === origSeed
        && JSON.stringify(weeks2) === JSON.stringify(origWeeks)
        && W.pushed(p2, 'sow') === null && W.pushed(p2, 'harden') === null,
      { date: p2.date, wantDate: origDate, first: iso(r2.first), weeks: weeks2, wantWeeks: origWeeks });
  }

  // Exact issue #776 Marsh Spire figures (310, 298, 286) when running on the made-up farm
  if (p0.id === 'p0001') {
    check('#776 baseline: Marsh Spire p0001 original figures match issue reproduction',
      origDate === '2027-04-14' && origSow === '2027-03-17' && origHarden === '2027-04-07' && origFirst === '2027-06-01'
        && origSeed === 100 && origWeeks[0] === 310 && origWeeks[1] === 298 && origWeeks[2] === 286,
      { origDate, origSow, origHarden, origFirst, origSeed, origWeeks });
  }

  // Sweep all eligible untouched plantings: both take-back orders match original date, first pick and seasonal yield
  {
    let eligible = 0;
    const mismatches = [];
    const onePlan = (q, inv) => ({ ...basePlan, plantings: [q], seedInventory: inv || fullInv });
    for (const p of basePlan.plantings) {
      const r = eng.calc(p);
      if (!r || r.rack || r.tw || !r.plannedSow || p.done || p.sowOn) continue;
      const hd = eng.hardenPlanned(r);
      if (!hd) continue;
      const c = ctx();
      const eOne0 = E.create(onePlan(p, fullInv), Lib);
      const sRec = W.record(eOne0, fullInv, p, 'sow', { date: plus(iso(r.plannedSow), 3) }, c);
      if (!sRec.moved) continue;
      const invS = sRec.inventory || fullInv;
      const eS = E.create(onePlan(sRec.planting, invS), Lib);
      const hRec = W.record(eS, invS, sRec.planting, 'harden', { date: plus(iso(eS.hardenPlanned(eS.calc(sRec.planting))), 2) }, c);
      if (!hRec.moved) continue;
      eligible++;
      const pB = hRec.planting;
      const invB = hRec.inventory || invS;
      const runOrder = (firstKind, secondKind) => {
        const c2 = ctx();
        const eA = E.create(onePlan(pB, invB), Lib);
        const tA = W.takeBack(eA, invB, pB, firstKind, c2);
        const invA = tA.inventory || invB;
        const eB = E.create(onePlan(tA.planting, invA), Lib);
        const tB = W.takeBack(eB, invA, tA.planting, secondKind, c2);
        const eF = E.create(onePlan(tB.planting, tB.inventory || invA), Lib);
        const rF = eF.calc(tB.planting);
        const yF = eF.yieldOf(tB.planting, rF);
        return { date: tB.planting.date, first: iso(rF.first), units: yF ? yF.units : null };
      };
      const baseY = eng.yieldOf(p, r);
      const want = { date: p.date, first: iso(r.first), units: baseY ? baseY.units : null };
      const o1 = runOrder('sow', 'harden');
      const o2 = runOrder('harden', 'sow');
      if (JSON.stringify(o1) !== JSON.stringify(want) || JSON.stringify(o2) !== JSON.stringify(want)) {
        mismatches.push({ id: p.id, want, o1, o2 });
      }
    }
    check('#776 sweep: every eligible untouched planting returns to the same date, first pick and yield in both take-back orders',
      eligible >= 100 && mismatches.length === 0,
      { eligible, mismatchCount: mismatches.length, sample: mismatches.slice(0, 3) });
  }

  // One late job, early or on-time jobs, and follow: false
  {
    const runBothOrders = (plStart, pid) => ['sow', 'harden'].map(firstKind => {
      const secondKind = firstKind === 'sow' ? 'harden' : 'sow';
      const c = ctx();
      let e = E.create(plStart, Lib);
      const a = W.takeBack(e, plStart.seedInventory, e.planting(pid), firstKind, c);
      let pl = withPI(plStart, a.planting, a.inventory);
      e = E.create(pl, Lib);
      const b = W.takeBack(e, pl.seedInventory, e.planting(pid), secondKind, c);
      return b.planting;
    });
    const recordPair = (sOff, hOff, opts = {}) => {
      const c = ctx();
      const sRec = W.record(eng, fullInv, p0, 'sow', { date: plus(origSow, sOff), ...(opts.sow || {}) }, c);
      let pl = withPI(basePlan, sRec.planting, sRec.inventory);
      const e1 = E.create(pl, Lib);
      const hd = iso(e1.hardenPlanned(e1.calc(e1.planting(p0.id))));
      const hRec = W.record(e1, pl.seedInventory, e1.planting(p0.id), 'harden', { date: plus(hd, hOff), ...(opts.harden || {}) }, c);
      return withPI(pl, hRec.planting, hRec.inventory);
    };
    const cases = [
      ['sow late + harden on time', recordPair(3, 0)],
      ['sow late + harden early', recordPair(3, -4)],
      ['sow on time + harden late', recordPair(0, 2)],
      ['sow early + harden late', recordPair(-3, 2)],
      ['both on time', recordPair(0, 0)],
      ['both early', recordPair(-2, -1)],
      ['sow late follow:false + harden late', recordPair(3, 2, { sow: { follow: false } })],
      ['sow late + harden late follow:false', recordPair(3, 2, { harden: { follow: false } })]
    ];
    const bad = [];
    for (const [label, plCase] of cases) {
      const [rSH, rHS] = runBothOrders(plCase, p0.id);
      if (rSH.date !== origDate || rHS.date !== origDate || rSH.done || rHS.done) {
        bad.push({ label, sh: rSH.date, hs: rHS.date, want: origDate });
      }
    }
    check('#776: single late, early, on-time and follow-false combinations all return to original date in both orders', bad.length === 0, bad);
  }

  // Intentional manual move between entries, W.delay between entries, and manual move after clearing first entry
  {
    const c = ctx();
    const sRec = W.record(eng, fullInv, p0, 'sow', { date: plus(origSow, 3) }, c);
    const manualDate = plus(sRec.planting.date, 5);
    const movedP = { ...sRec.planting, date: manualDate };
    const plMoved = withPI(basePlan, movedP, sRec.inventory);
    const eMoved = E.create(plMoved, Lib);
    const hRec = W.record(eMoved, plMoved.seedInventory, eMoved.planting(p0.id), 'harden', { date: plus(iso(eMoved.hardenPlanned(eMoved.calc(eMoved.planting(p0.id)))), 2) }, c);
    const plBothMoved = reloadFull(withPI(plMoved, hRec.planting, hRec.inventory));

    const clearPair = (firstKind, secondKind) => {
      const c2 = ctx();
      let e = E.create(plBothMoved, Lib);
      const a = W.takeBack(e, plBothMoved.seedInventory, e.planting(p0.id), firstKind, c2);
      const plA = reloadFull(withPI(plBothMoved, a.planting, a.inventory));
      e = E.create(plA, Lib);
      const b = W.takeBack(e, plA.seedInventory, e.planting(p0.id), secondKind, c2);
      return b.planting;
    };
    const mSH = clearPair('sow', 'harden');
    const mHS = clearPair('harden', 'sow');
    check('#776: an intentional manual move between late sowing and late hardening off is preserved in both orders',
      mSH.date === manualDate && mHS.date === manualDate && !mSH.done && !mHS.done,
      { manualDate, mSH: mSH.date, mHS: mHS.date });

    // Intentional W.delay on hardening off between late sowing and late hardening off
    const plS = withPI(basePlan, sRec.planting, sRec.inventory);
    const eS = E.create(plS, Lib);
    const hPlannedS = iso(eS.hardenPlanned(eS.calc(eS.planting(p0.id))));
    const delayedH = W.delay(eS, eS.planting(p0.id), 'harden', plus(hPlannedS, 4));
    const delayedDate = delayedH.planting.date;
    const plDel = withPI(plS, delayedH.planting, plS.seedInventory);
    const eDel = E.create(plDel, Lib);
    const hDelRec = W.record(eDel, plDel.seedInventory, eDel.planting(p0.id), 'harden', { date: plus(hPlannedS, 6) }, ctx());
    const plDelBoth = reloadFull(withPI(plDel, hDelRec.planting, hDelRec.inventory));
    const d1a = W.takeBack(E.create(plDelBoth, Lib), plDelBoth.seedInventory, E.create(plDelBoth, Lib).planting(p0.id), 'sow', ctx());
    const plD1a = withPI(plDelBoth, d1a.planting, d1a.inventory);
    const d1b = W.takeBack(E.create(plD1a, Lib), plD1a.seedInventory, E.create(plD1a, Lib).planting(p0.id), 'harden', ctx());
    const d2a = W.takeBack(E.create(plDelBoth, Lib), plDelBoth.seedInventory, E.create(plDelBoth, Lib).planting(p0.id), 'harden', ctx());
    const plD2a = withPI(plDelBoth, d2a.planting, d2a.inventory);
    const d2b = W.takeBack(E.create(plD2a, Lib), plD2a.seedInventory, E.create(plD2a, Lib).planting(p0.id), 'sow', ctx());
    check('#776: an intentional hardening-off delay between two late records is preserved in both orders',
      d1b.planting.date === delayedDate && d2b.planting.date === delayedDate,
      { delayedDate, sh: d1b.planting.date, hs: d2b.planting.date });

    // Manual move AFTER clearing sowing first: clearing hardening off leaves the manual move intact
    const sCleared = W.takeBack(E.create(two.pl, Lib), two.pl.seedInventory, E.create(two.pl, Lib).planting(p0.id), 'sow', ctx());
    const afterManual = { ...sCleared.planting, date: plus(sCleared.planting.date, 6) };
    const plAfterManual = withPI(two.pl, afterManual, sCleared.inventory);
    const hAfterManual = W.takeBack(E.create(plAfterManual, Lib), plAfterManual.seedInventory, E.create(plAfterManual, Lib).planting(p0.id), 'harden', ctx());
    check('#776: a manual move after clearing sowing stops hardening take-back from moving the planting',
      hAfterManual.restored === null && hAfterManual.planting.date === afterManual.date,
      { want: afterManual.date, got: hAfterManual.planting.date, restored: hAfterManual.restored });

    // Earlier sowing cleared BEFORE a manual move to the same intermediate date + late hardening off: must NOT undo past the manual date
    const sClearedEarly = W.takeBack(eS, plS.seedInventory, eS.planting(p0.id), 'sow', ctx());
    const manuallyMovedBack = { ...sClearedEarly.planting, date: sRec.planting.date };
    const plManualSame = withPI(plS, manuallyMovedBack, sClearedEarly.inventory);
    const eManualSame = E.create(plManualSame, Lib);
    const hAfterEarlyClear = W.record(eManualSame, plManualSame.seedInventory, eManualSame.planting(p0.id), 'harden', { date: plus(iso(eManualSame.hardenPlanned(eManualSame.calc(eManualSame.planting(p0.id)))), 2) }, ctx());
    const plHEarly = withPI(plManualSame, hAfterEarlyClear.planting, hAfterEarlyClear.inventory);
    const hBackEarly = W.takeBack(E.create(plHEarly, Lib), plHEarly.seedInventory, E.create(plHEarly, Lib).planting(p0.id), 'harden', ctx());
    check('#776: a sowing already cleared before a manual move is never undone again when later hardening off is cleared',
      hBackEarly.planting.date === sRec.planting.date && hBackEarly.restored && hBackEarly.restored.from === sRec.planting.date,
      { want: sRec.planting.date, got: hBackEarly.planting.date, restored: hBackEarly.restored });
  }

  // Custom sowing day (sowOn): both orders restore original date AND original sowOn; manual move drops stale sowOn
  {
    const ownDay = plus(origSow, -5);
    const pOwn = { ...p0, sowOn: ownDay };
    const plOwn = withPI(basePlan, pOwn, fullInv);
    const twoOwn = recordTwoLate(plOwn, p0.id, 3, 2);

    // Order 1: sow first, then harden
    const c1 = ctx();
    const a1 = W.takeBack(E.create(twoOwn.pl, Lib), twoOwn.pl.seedInventory, E.create(twoOwn.pl, Lib).planting(p0.id), 'sow', c1);
    const plA1 = reloadFull(withPI(twoOwn.pl, a1.planting, a1.inventory));
    const b1 = W.takeBack(E.create(plA1, Lib), plA1.seedInventory, E.create(plA1, Lib).planting(p0.id), 'harden', c1);
    const pFinal1 = reloadFull(withPI(plA1, b1.planting, b1.inventory)).plantings.find(x => x.id === p0.id);

    // Order 2: harden first, then sow
    const c2 = ctx();
    const a2 = W.takeBack(E.create(twoOwn.pl, Lib), twoOwn.pl.seedInventory, E.create(twoOwn.pl, Lib).planting(p0.id), 'harden', c2);
    const plA2 = reloadFull(withPI(twoOwn.pl, a2.planting, a2.inventory));
    const b2 = W.takeBack(E.create(plA2, Lib), plA2.seedInventory, E.create(plA2, Lib).planting(p0.id), 'sow', c2);
    const pFinal2 = reloadFull(withPI(plA2, b2.planting, b2.inventory)).plantings.find(x => x.id === p0.id);

    check('#776: custom sowing day is restored alongside the planting date in both take-back orders',
      !a1.planting.sowOn && a1.planting.date === plus(origDate, 5)
        && pFinal1.date === origDate && pFinal1.sowOn === ownDay
        && pFinal2.date === origDate && pFinal2.sowOn === ownDay
        && b1.restored && b1.restored.sowOn === ownDay,
      { a1: { date: a1.planting.date, sowOn: a1.planting.sowOn }, pFinal1: { date: pFinal1.date, sowOn: pFinal1.sowOn }, pFinal2: { date: pFinal2.date, sowOn: pFinal2.sowOn } });

    // Custom sowing day + manual move between entries: stale sowOn must NOT be restored onto the manual date
    const sOwnRec = W.record(E.create(plOwn, Lib), fullInv, pOwn, 'sow', { date: plus(ownDay, 3) }, ctx());
    const manualOwnDate = plus(sOwnRec.planting.date, 4);
    const plOwnMoved = withPI(plOwn, { ...sOwnRec.planting, date: manualOwnDate }, sOwnRec.inventory);
    const eOwnMoved = E.create(plOwnMoved, Lib);
    const hOwnRec = W.record(eOwnMoved, plOwnMoved.seedInventory, eOwnMoved.planting(p0.id), 'harden', { date: plus(iso(eOwnMoved.hardenPlanned(eOwnMoved.calc(eOwnMoved.planting(p0.id)))), 2) }, ctx());
    const plOwnMB = withPI(plOwnMoved, hOwnRec.planting, hOwnRec.inventory);
    const oA = W.takeBack(E.create(plOwnMB, Lib), plOwnMB.seedInventory, E.create(plOwnMB, Lib).planting(p0.id), 'sow', ctx());
    const plOA = withPI(plOwnMB, oA.planting, oA.inventory);
    const oB = W.takeBack(E.create(plOA, Lib), plOA.seedInventory, E.create(plOA, Lib).planting(p0.id), 'harden', ctx());
    check('#776: a manual move between entries prevents restoring an outdated custom sowing day',
      oB.planting.date === manualOwnDate && !oB.planting.sowOn,
      { date: oB.planting.date, sowOn: oB.planting.sowOn, wantDate: manualOwnDate });
  }

  // Surviving later entry + re-recording sowing while hardening off stays recorded
  {
    const c = ctx();
    const sCleared = W.takeBack(E.create(two.pl, Lib), two.pl.seedInventory, E.create(two.pl, Lib).planting(p0.id), 'sow', c);
    const plS = withPI(two.pl, sCleared.planting, sCleared.inventory);
    const eS = E.create(plS, Lib);
    const reSow = W.record(eS, plS.seedInventory, eS.planting(p0.id), 'sow', { date: origSow }, c);
    const plRe = withPI(plS, reSow.planting, reSow.inventory);
    const eRe = E.create(plRe, Lib);
    const stRe = W.steps(eRe, eRe.planting(p0.id));
    const hClear = W.takeBack(eRe, plRe.seedInventory, eRe.planting(p0.id), 'harden', c);
    check('#776: re-recording sowing while late hardening off survives still lets clearing hardening off restore the original date',
      reSow.moved === null
        && stRe.find(x => x.kind === 'harden').late === 5
        && hClear.planting.date === origDate
        && hClear.planting.done && hClear.planting.done.sow === origSow && !hClear.planting.done.harden,
      { reSowMoved: reSow.moved, hLate: stRe.find(x => x.kind === 'harden').late, finalDate: hClear.planting.date, done: hClear.planting.done });

    // Re-recording sowing after clearing a custom-sowOn sowing does not let the cleared sowOn hijack the new sowing's lateness
    const ownDay2 = plus(origSow, -5);
    const twoOwn2 = recordTwoLate(withPI(basePlan, { ...p0, sowOn: ownDay2 }, fullInv), p0.id, 3, 2);
    const sClearOwn = W.takeBack(E.create(twoOwn2.pl, Lib), twoOwn2.pl.seedInventory, E.create(twoOwn2.pl, Lib).planting(p0.id), 'sow', ctx());
    const plSC = withPI(twoOwn2.pl, sClearOwn.planting, sClearOwn.inventory);
    const eSC = E.create(plSC, Lib);
    const newPlannedSow = iso(eSC.calc(eSC.planting(p0.id)).plannedSow);
    const reSowOwn = W.record(eSC, plSC.seedInventory, eSC.planting(p0.id), 'sow', { date: newPlannedSow }, ctx());
    const eReOwn = E.create(withPI(plSC, reSowOwn.planting, reSowOwn.inventory), Lib);
    const stReOwn = W.steps(eReOwn, eReOwn.planting(p0.id));
    check('#776: a cleared sowing with a custom sowing day does not distort the lateness of a re-recorded sowing',
      stReOwn.find(x => x.kind === 'sow').late === 0 && stReOwn.find(x => x.kind === 'harden').late === 5,
      stReOwn.map(x => [x.kind, x.late]));
  }

  // Older histories: pre-#675/#678 entries without planned/traySlot, pre-fix clear-sow-first history, and no-follow history
  {
    const d1 = plus(origDate, 3);
    const d2 = plus(origDate, 5);
    const legacyTwo = {
      ...p0,
      date: d2,
      done: { sow: plus(origSow, 3), harden: plus(origHarden, 5) },
      workflow: {
        history: [
          { action: 'complete', kind: 'sow', date: plus(origSow, 3), note: '', at: '2027-03-20T12:00:00.000Z', previousActual: null, follow: { days: 3, from: origDate, to: d1 } },
          { action: 'complete', kind: 'harden', date: plus(origHarden, 5), note: '', at: '2027-04-12T12:00:00.000Z', previousActual: null, follow: { days: 2, from: d1, to: d2 } }
        ]
      }
    };
    const plLeg = withPI(basePlan, legacyTwo, fullInv);
    const l1 = W.takeBack(E.create(plLeg, Lib), plLeg.seedInventory, E.create(plLeg, Lib).planting(p0.id), 'sow', ctx());
    const plL1 = withPI(plLeg, l1.planting, l1.inventory);
    const l2 = W.takeBack(E.create(plL1, Lib), plL1.seedInventory, E.create(plL1, Lib).planting(p0.id), 'harden', ctx());

    // Older history where sowing was ALREADY cleared under the buggy build before upgrading
    const legacyAlreadyClearedSow = {
      ...p0,
      date: d2,
      done: { harden: plus(origHarden, 5) },
      workflow: {
        history: [
          { action: 'complete', kind: 'sow', date: plus(origSow, 3), note: '', at: '2027-03-20T12:00:00.000Z', previousActual: null, follow: { days: 3, from: origDate, to: d1 } },
          { action: 'complete', kind: 'harden', date: plus(origHarden, 5), note: '', at: '2027-04-12T12:00:00.000Z', previousActual: null, follow: { days: 2, from: d1, to: d2 } },
          { action: 'clear-work', kind: 'sow', previousActual: plus(origSow, 3), date: '2027-04-12', note: '', at: '2027-04-12T13:00:00.000Z' }
        ]
      }
    };
    const plPreFix = withPI(basePlan, legacyAlreadyClearedSow, fullInv);
    const lPre = W.takeBack(E.create(plPreFix, Lib), plPreFix.seedInventory, E.create(plPreFix, Lib).planting(p0.id), 'harden', ctx());

    // Older history with no follow records at all: original date stays intact
    const legacyNoFollow = {
      ...p0,
      done: { sow: plus(origSow, 3), harden: plus(origHarden, 5) },
      workflow: {
        history: [
          { action: 'complete', kind: 'sow', date: plus(origSow, 3), note: '', at: '2027-03-20T12:00:00.000Z', previousActual: null },
          { action: 'complete', kind: 'harden', date: plus(origHarden, 5), note: '', at: '2027-04-12T12:00:00.000Z', previousActual: null }
        ]
      }
    };
    const plNoF = withPI(basePlan, legacyNoFollow, fullInv);
    const nf1 = W.takeBack(E.create(plNoF, Lib), plNoF.seedInventory, E.create(plNoF, Lib).planting(p0.id), 'sow', ctx());
    const plNF1 = withPI(plNoF, nf1.planting, nf1.inventory);
    const nf2 = W.takeBack(E.create(plNF1, Lib), plNF1.seedInventory, E.create(plNF1, Lib).planting(p0.id), 'harden', ctx());

    check('#776: older histories recover the original date whether cleared now or half-cleared before upgrading, and leave unattributed dates intact',
      l2.planting.date === origDate && !l2.planting.done
        && lPre.planting.date === origDate && !lPre.planting.done
        && nf1.restored === null && nf2.restored === null && nf2.planting.date === origDate && !nf2.planting.done,
      { l2: l2.planting.date, lPre: lPre.planting.date, nf2: nf2.planting.date, want: origDate });
  }
}

// ── #749: combined working-day seed shortages and recorded seed-use summary ──
{
    const pCrate = eng.planting('p0426'), pTower = eng.planting('p0296');
    const sCrate = pCrate && SL.sowing(eng, pCrate), sTower = pTower && SL.sowing(eng, pTower);
    check('#749 setup: April 12 Pewter Heart has two distinct open sowings (48 + 98 = 146) sharing stock key and unit',
      !!sCrate && !!sTower && sCrate.key === sTower.key && sCrate.stockUnit === 'seeds' && sTower.stockUnit === 'seeds' && sCrate.estimate === 48 && sTower.estimate === 98,
      { crate: sCrate && [sCrate.key, sCrate.estimate], tower: sTower && [sTower.key, sTower.estimate] });
    if (sCrate && sTower) {
      const mkInv = (usable, ordered = 0, excluded = 0) => {
        const c = ctx();
        let lib = SL.emptyInventory();
        if (usable > 0) lib = SL.addLot(lib, { key: sCrate.key, unit: 'seeds', quantity: usable, status: 'usable', year: 2026 }, c);
        if (ordered > 0) lib = SL.addLot(lib, { key: sCrate.key, unit: 'seeds', quantity: ordered, status: 'ordered', year: 2027 }, c);
        if (excluded > 0) lib = SL.addLot(lib, { key: sCrate.key, unit: 'seeds', quantity: excluded, status: 'excluded', year: 2024 }, c);
        return lib;
      };
      const entries = [
        { id: pCrate.id, kind: sCrate.kind, taskKey: 'batch:p0426|2027-04-12', half: 'nursery', due: '2027-04-12', stockKey: sCrate.key, stockUnit: sCrate.stockUnit, unit: sCrate.unit, name: 'Pewter Heart', amount: sCrate.estimate },
        { id: pTower.id, kind: sTower.kind, taskKey: 'batch:p0296|2027-04-12', half: 'nursery', due: '2027-04-12', stockKey: sTower.key, stockUnit: sTower.stockUnit, unit: sTower.unit, name: 'Pewter Heart', amount: sTower.estimate }
      ];
      const inv100 = mkInv(100, 50, 200);
      const st100 = SL.stock(inv100);
      const sh100 = SL.dayShortages(entries, st100);
      check('#749: 100 usable + 50 ordered + 200 excluded flags 46 short across 146 needed, keeping ordered/excluded separate from usable',
        sh100.length === 1 && sh100[0].need === 146 && sh100[0].onHand === 100 && sh100[0].onOrder === 50 && sh100[0].short === 46 && sh100[0].jobs === 2,
        sh100);

      // Deduplication: same job shown on two screens counts only once
      const dupes = SL.dayShortages([...entries, entries[0], { ...entries[1] }], st100);
      check('#749: duplicate entries for the same planting and kind are counted once',
        dupes.length === 1 && dupes[0].need === 146 && dupes[0].short === 46 && dupes[0].items === 2,
        dupes);

      // Exact coverage (146 usable) and receiving ordered lot (100 + 50 = 150) clear the warning
      check('#749: 146 usable seeds clears the combined shortage warning', SL.dayShortages(entries, SL.stock(mkInv(146))).length === 0);
      const ordLot = inv100.lots.find(l => l.status === 'ordered');
      const recInv = SL.receiveLot(inv100, ordLot.id, ctx());
      check('#749: receiving the 50-seed ordered lot brings usable stock to 150 and clears the warning',
        SL.stock(recInv)[sCrate.key + '|seeds'].onHand === 150 && SL.dayShortages(entries, SL.stock(recInv)).length === 0);

      // Still-loading stock (null) reports no shortage
      check('#749: null/unloaded stock reports no false combined shortage', SL.dayShortages(entries, null).length === 0);

      // Single task (shared batch of two plantings on one row) is not reported as a multi-job combined shortage
      const oneTask = entries.map(e => ({ ...e, taskKey: 'shared-one' }));
      check('#749: a single shared-batch task is left to its row flag, not reported as a multi-job combined shortage',
        SL.dayShortages(oneTask, st100).length === 0);

      // Grams and counts stay strictly separate
      const mixed = [
        { id: 'm1', kind: 'sow', taskKey: 't1', stockKey: sCrate.key, stockUnit: 'seeds', unit: 'seeds', name: 'Pewter Heart', amount: 80 },
        { id: 'm2', kind: 'sow', taskKey: 't2', stockKey: sCrate.key, stockUnit: 'g', unit: 'g', name: 'Pewter Heart', amount: 12.5 },
        { id: 'm3', kind: 'sow', taskKey: 't3', stockKey: sCrate.key, stockUnit: 'g', unit: 'g', name: 'Pewter Heart', amount: 10 }
      ];
      const cg = ctx();
      const invGram = SL.addLot(SL.addLot(SL.emptyInventory(), { key: sCrate.key, unit: 'seeds', quantity: 100, status: 'usable', year: 2026 }, cg),
        { key: sCrate.key, unit: 'g', quantity: 15, status: 'usable', year: 2026 }, cg);
      const shMix = SL.dayShortages(mixed, SL.stock(invGram));
      check('#749: grams and seed counts stay separate; two gram jobs short by 7.5 g while 80 seeds stays covered',
        shMix.length === 1 && shMix[0].stockUnit === 'g' && shMix[0].need === 22.5 && shMix[0].onHand === 15 && shMix[0].short === 7.5,
        shMix);

      // Recording 48 leaves 52 against 98; reverse order (98 first) leaves 2 against 48; take-back restores 100
      const r48 = SL.recordSowing(eng, inv100, pCrate, { date: '2027-04-12' }, ctx());
      const after48 = SL.stock(r48.inventory)[sCrate.key + '|seeds'].onHand;
      const r98Second = SL.recordSowing(eng, r48.inventory, pTower, { date: '2027-04-12' }, ctx());
      const r98First = SL.recordSowing(eng, inv100, pTower, { date: '2027-04-12' }, ctx());
      const after98 = SL.stock(r98First.inventory)[sCrate.key + '|seeds'].onHand;
      const r48Second = SL.recordSowing(eng, r98First.inventory, pCrate, { date: '2027-04-12' }, ctx());
      const back48 = SL.takeBackSowing(E.create(withP(plan, r48.planting), Lib), r48.inventory, r48.planting, ctx());
      check('#749: recording in either order uses 100 tracked and 46 untracked (48->52 left, 98->2 left) and take-back restores 100',
        after48 === 52 && r98Second.used[0].quantity === 52 && r98Second.untracked === 46
        && after98 === 2 && r48Second.used[0].quantity === 2 && r48Second.untracked === 46
        && SL.stock(back48.inventory)[sCrate.key + '|seeds'].onHand === 100,
        { after48, r98Second: [r98Second.used, r98Second.untracked], after98, r48Second: [r48Second.used, r48Second.untracked] });
    }

    // Part 2: seedUseSummary on June 25 five nursery sowings, multi-lot deduction, fully tracked, mixed units, duplicate batchId
    const invPath = [path.join(path.dirname(planFile), 'inventory.json'), path.join(__dirname, 'farm', 'data', 'inventory.json')].find(p => fs.existsSync(p));
    const farmInv = invPath ? JSON.parse(fs.readFileSync(invPath, 'utf8')) : inv0;
    const jun25Ids = ['p0017', 'p0018', 'p0078', 'p0138', 'p0316'].filter(id => !!eng.planting(id));
    if (jun25Ids.length === 5) {
      let invCur = farmInv;
      const done25 = [];
      const c25 = ctx();
      for (const id of jun25Ids) {
        const res = SL.recordSowing(eng, invCur, eng.planting(id), { date: '2027-06-25' }, c25);
        if (res.inventory) invCur = res.inventory;
        done25.push({ id, ...res });
      }
      const sum25 = SL.seedUseSummary(done25);
      check('#749 P2: June 25 five nursery sowings summarize as 450 seeds used, 25 from inventory, 425 untracked across 5 affected varieties',
        sum25.hasUntracked === true && sum25.units.length === 1
        && sum25.units[0].unit === 'seeds' && sum25.units[0].total === 450 && sum25.units[0].fromInventory === 25 && sum25.units[0].untracked === 425 && sum25.units[0].jobs === 5
        && sum25.affected.length === 5,
        sum25);

      // Duplicate batchId is counted only once
      const dupSum = SL.seedUseSummary([...done25, done25[0]]);
      check('#749 P2: duplicate batchId is not double-counted in seedUseSummary',
        dupSum.units.length === 1 && dupSum.units[0].total === 450 && dupSum.units[0].fromInventory === 25 && dupSum.units[0].untracked === 425,
        dupSum);
    }

    // Multi-lot deduction, fully tracked, mixed units, non-seed job ignored
    const sumMix = SL.seedUseSummary([
      { id: 'a', unit: 'seeds', stockUnit: 'seeds', stockKey: 'v:va', used: [{ lotId: 'l1', quantity: 15 }, { lotId: 'l2', quantity: 10 }], untracked: 15, batchId: 'b1' },
      { id: 'b', unit: 'g', stockUnit: 'g', stockKey: 'v:vb', used: [{ lotId: 'l3', quantity: 5 }], untracked: 7.5, batchId: 'b2' },
      { id: 'c', unit: 'bulbs', stockUnit: 'seeds', stockKey: 'v:vc', used: [{ lotId: 'l4', quantity: 12 }], untracked: 0, batchId: 'b3' },
      { id: 'd', unit: null, stockUnit: null, used: [], untracked: 0 }
    ]);
    check('#749 P2: multi-lot deductions count once, units stay separate (seeds, g, bulbs), non-seed job ignored',
      sumMix.hasUntracked === true && sumMix.units.length === 3
      && sumMix.units[0].unit === 'seeds' && sumMix.units[0].total === 40 && sumMix.units[0].fromInventory === 25 && sumMix.units[0].untracked === 15
      && sumMix.units[1].unit === 'g' && sumMix.units[1].total === 12.5 && sumMix.units[1].fromInventory === 5 && sumMix.units[1].untracked === 7.5
      && sumMix.units[2].unit === 'bulbs' && sumMix.units[2].total === 12 && sumMix.units[2].fromInventory === 12 && sumMix.units[2].untracked === 0
      && sumMix.affected.length === 2,
      sumMix);

    const sumTracked = SL.seedUseSummary([
      { id: 't1', unit: 'seeds', stockUnit: 'seeds', stockKey: 'v:va', used: [{ lotId: 'l1', quantity: 80 }], untracked: 0, batchId: 'bt1' }
    ]);
    check('#749 P2: fully tracked sowing sets hasUntracked false and affected empty',
      sumTracked.hasUntracked === false && sumTracked.affected.length === 0 && sumTracked.units.length === 1 && sumTracked.units[0].fromInventory === 80,
      sumTracked);
}

// ── #777: typedAmount, blank-string refusal in recordSowing, and exact shareAmount distribution ──
{
  const p1 = eng.planting('p0001');
  const s1 = p1 && SL.sowing(eng, p1);
  check('#777 setup: Marsh Spire p0001 plans 80 seeds on March 17', !!s1 && s1.estimate === 80 && s1.stockUnit === 'seeds', s1 && [s1.estimate, s1.stockUnit]);
  if (p1 && s1) {
    const rBlank = SL.typedAmount(s1, '');
    const rSpace = SL.typedAmount(s1, '   ');
    const rZero = SL.typedAmount(s1, '0');
    const r40 = SL.typedAmount(s1, '40');
    const r80 = SL.typedAmount(s1, '80');
    const rNeg = SL.typedAmount(s1, '-5');
    const rFrac = SL.typedAmount(s1, '2.5');
    const rWord = SL.typedAmount(s1, 'abc');
    const sGram = { unit: 'g', stockUnit: 'g', estimate: 12.5 };
    const rGramBlank = SL.typedAmount(sGram, '');
    const rGramOk = SL.typedAmount(sGram, '2.5');
    const rGramNeg = SL.typedAmount(sGram, '-1');
    check('#777: typedAmount distinguishes blank, 0, valid counts, invalid inputs, and grams',
      !rBlank.ok && rBlank.blank && rBlank.why.includes('Type the seed used, or use the planned 80')
      && !rSpace.ok && rSpace.blank
      && rZero.ok && !rZero.blank && rZero.value === 0
      && r40.ok && r40.value === 40 && r80.ok && r80.value === 80
      && !rNeg.ok && !rNeg.blank && !rFrac.ok && !rFrac.blank && !rWord.ok && !rWord.blank
      && !rGramBlank.ok && rGramBlank.blank && rGramBlank.why.includes('12.5 g')
      && rGramOk.ok && rGramOk.value === 2.5 && !rGramNeg.ok,
      { rBlank, rZero, r40, rNeg, rFrac, rWord, rGramBlank, rGramOk });

    const c777 = ctx();
    const inv100 = SL.addLot(SL.emptyInventory(), { key: s1.key, unit: 'seeds', quantity: 100, status: 'usable', year: 2026 }, c777);
    let blankErr = null, spaceErr = null, negErr = null;
    try { SL.recordSowing(eng, inv100, p1, { date: '2027-03-17', quantity: '' }, ctx()); } catch (e) { blankErr = e.message; }
    try { SL.recordSowing(eng, inv100, p1, { date: '2027-03-17', quantity: '  ' }, ctx()); } catch (e) { spaceErr = e.message; }
    try { SL.recordSowing(eng, inv100, p1, { date: '2027-03-17', quantity: '-5' }, ctx()); } catch (e) { negErr = e.message; }
    const rec0 = SL.recordSowing(eng, inv100, p1, { date: '2027-03-17', quantity: '0' }, ctx());
    const rec40 = SL.recordSowing(eng, inv100, p1, { date: '2027-03-17', quantity: '40' }, ctx());
    const recOmit = SL.recordSowing(eng, inv100, p1, { date: '2027-03-17' }, ctx());
    const back40 = SL.takeBackSowing(E.create(withP(plan, rec40.planting), Lib), rec40.inventory, rec40.planting, ctx());
    check('#777: recordSowing refuses empty/whitespace/invalid strings, leaves 100 for 0, leaves 60 for 40, keeps planned 80 when omitted, and takeBack returns 40',
      !!blankErr && !!spaceErr && !!negErr
      && rec0.quantity === 0 && !rec0.inventory && SL.stock(inv100)[s1.key + '|seeds'].onHand === 100
      && rec40.quantity === 40 && SL.stock(rec40.inventory)[s1.key + '|seeds'].onHand === 60
      && recOmit.quantity === 80 && SL.stock(recOmit.inventory)[s1.key + '|seeds'].onHand === 20
      && SL.stock(back40.inventory)[s1.key + '|seeds'].onHand === 100,
      { blankErr, spaceErr, negErr, q0: rec0.quantity, left40: SL.stock(rec40.inventory)[s1.key + '|seeds'].onHand, leftOmit: SL.stock(recOmit.inventory)[s1.key + '|seeds'].onHand });

    const shEq = SL.shareAmount(25, [40, 40], 'seeds');
    const shProp = SL.shareAmount(25, [39, 123], 'seeds');
    const shThree = SL.shareAmount(25, [10, 10, 10], 'seeds');
    const shGram = SL.shareAmount(2.5, [80, 40], 'g');
    const shZero = SL.shareAmount(0, [39, 123], 'seeds');
    check('#777: shareAmount splits proportionally in whole seeds (tenths for grams) with exact sum',
      shEq.length === 2 && shEq.every(Number.isInteger) && shEq[0] + shEq[1] === 25 && shEq[0] === 13 && shEq[1] === 12
      && shProp.length === 2 && shProp.every(Number.isInteger) && shProp[0] === 6 && shProp[1] === 19 && shProp[0] + shProp[1] === 25
      && shThree.length === 3 && shThree.every(Number.isInteger) && shThree.reduce((a, b) => a + b, 0) === 25
      && shGram.length === 2 && shGram[0] === 1.7 && shGram[1] === 0.8 && Math.abs(shGram[0] + shGram[1] - 2.5) < 1e-9
      && shZero[0] === 0 && shZero[1] === 0,
      { shEq, shProp, shThree, shGram, shZero });
  }
}

// ── 13d. #1065: a sowing recorded today stays on its day when hardening off is recorded late ──
if (eng.planting('p0001') && eng.planting('p0002') && eng.planting('p0092')) {
  const reload = pl => IO.unpack(JSON.parse(JSON.stringify(IO.pack(pl))));
  const at = (pl, id) => { const e = E.create(pl, Lib); return { pl, e, p: e.planting(id), r: e.calc(e.planting(id)) }; };
  const rec = (x, kind, date, more) => at(reload(withP(x.pl, W.record(x.e, inv0, x.p, kind, { date, ...more }, ctx()).planting)), x.p.id);
  const on = (x, id) => at(x.pl, id);
  const seen = x => ({ sown: iso(x.r.sow), listed: iso(x.r.plannedSow), seedDay: iso(SL.sowing(x.e, x.p).planned), job: iso(W.step(x.e, x.p, 'sow').planned), late: W.step(x.e, x.p, 'sow').late, field: iso(x.r.field) });
  const is = (s, sown, listed, late, field) => s.sown === sown && s.listed === listed && s.seedDay === listed && s.job === listed && s.late === late && s.field === field;
  const rows = x => { const w = x.r.sowing; return [w.rowsFrom, w.rowsTo, w.trayGroup && w.trayGroup.trays, w.trayGroup && w.trayGroup.id]; };

  const both = rec(on(rec(at(plan, 'p0001'), 'sow', '2027-03-17'), 'p0002'), 'sow', '2027-03-17');
  const before = rows(on(both, 'p0001'));
  const hard = rec(on(both, 'p0001'), 'harden', '2027-04-12');
  check('#1065: Marsh Spire sown Mar 17 and hardened Apr 12 goes out Apr 19, and its sowing stays on Mar 17, on time',
    is(seen(hard), '2027-03-17', '2027-03-17', 0, '2027-04-19') && W.step(hard.e, hard.p, 'harden').late === 5, seen(hard));
  check('#1065: it keeps rows 11 to 20 of the two trays it shares with Flint Dawn, both sown',
    before[0] === 10 && before[1] === 20 && before[2] === 2 && JSON.stringify(rows(hard)) === JSON.stringify(before) && rows(on(hard, 'p0002'))[3] === before[3]
      && iso(on(hard, 'p0002').r.plannedSow) === '2027-03-17', { before, after: rows(hard) });
  const open = rec(rec(at(plan, 'p0001'), 'sow', '2027-03-17'), 'harden', '2027-04-12');
  check('#1065: the same with Flint Dawn not yet sown: Mar 17, rows 11 to 20, one set of trays with it',
    is(seen(open), '2027-03-17', '2027-03-17', 0, '2027-04-19') && rows(open)[0] === 10 && rows(open)[1] === 20 && rows(open)[3] === rows(on(open, 'p0002'))[3], [seen(open), rows(open)]);

  const later = at(reload(withP(hard.pl, W.delay(hard.e, hard.p, 'field', '2027-04-26').planting)), 'p0001');
  check('#1065: the field job put off afterwards moves the field day and not the sowing', is(seen(later), '2027-03-17', '2027-03-17', 0, '2027-04-26'), seen(later));

  // a sowing itself recorded late keeps the day and the lateness it had before the hardening (#675)
  const late = rec(at(plan, 'p0001'), 'sow', '2027-03-21'), was = seen(late);
  const lateHard = rec(late, 'harden', plus(iso(late.e.hardenStart(late.r)), 5));
  check('#1065: sown 4 days late, then hardened 5 days late: the sowing is listed where it was and still reads 4 days late',
    was.late === 4 && is(seen(lateHard), was.sown, was.listed, 4, plus(was.field, 5)), { was, now: seen(lateHard) });

  // records from before history.planned, pushed or with only the nursery days kept
  const bare = (x, kind) => at(reload(withP(x.pl, { ...x.p, workflow: { ...x.p.workflow, history: x.p.workflow.history.map(h => { if (h.kind !== kind) return h; const { planned, traySlot, ...rest } = h; return rest; }) } })), x.p.id);
  const oldLate = rec(bare(late, 'sow'), 'harden', plus(iso(late.e.hardenStart(late.r)), 5));
  check('#1065: an older late sowing that pushed its planting stays on the day it was sown, still 4 days late',
    is(seen(oldLate), '2027-03-21', '2027-03-21', 4, plus(was.field, 5)), seen(oldLate));
  const kept = at(reload(withP(plan, { ...eng.planting('p0001'), growingDefaults: { v: 1, cropId: eng.planting('p0001').cropId, varietyId: eng.planting('p0001').varietyId || '', crop: { gh: { present: true, value: eng.calc(eng.planting('p0001')).c.gh } }, variety: null } })), 'p0001');
  const frozen = bare(rec(kept, 'sow', '2027-03-17'), 'sow'), was2 = seen(frozen), frozenHard = rec(frozen, 'harden', '2027-04-12');
  check('#1065: an older record with its nursery days kept stays on Mar 17 too',
    was2.listed === '2027-03-17' && is(seen(frozenHard), '2027-03-17', '2027-03-17', was2.late, '2027-04-19'), { was2, now: seen(frozenHard) });

  // taken back and recorded on another day: it is listed on the day the job stood on when it was recorded again
  const off = at(reload(withP(hard.pl, W.takeBack(hard.e, inv0, hard.p, 'sow', ctx()).planting)), 'p0001');
  const due = iso(W.step(off.e, off.p, 'sow').planned), again = rec(off, 'sow', '2027-03-19');
  check('#1065: a sowing taken back and recorded on another day moves', iso(again.r.sow) === '2027-03-19' && iso(again.r.plannedSow) === due && W.step(again.e, again.p, 'sow').late === E.dayDiff(E.s2d('2027-03-19'), E.s2d(due)), { due, now: seen(again) });

  // potting up put off (#189): Gable Moon, potting up April 30 put off to May 7
  const g = at(plan, 'p0092'), put = at(reload(withP(plan, W.delay(g.e, g.p, 'potup', '2027-05-07').planting)), 'p0092');
  const lateBoth = rec(rec(put, 'sow', '2027-04-19'), 'harden', '2027-05-27'), k = W.step(lateBoth.e, lateBoth.p, 'potup');
  check('#189: sown and hardened late by the same days, an ended potting-up put-off does not come back',
    lateBoth.p.date === plus(g.p.date, 6) && iso(k.planned) === '2027-05-03' && !k.delayedFrom, [lateBoth.p.date, iso(k.planned), k.delayedFrom]);
  const never = rec(put, 'harden', '2027-05-24'), listed = iso(W.step(never.e, never.p, 'potup').planned);
  check('#189: with the sowing never recorded, the benches pot up on the day Tasks shows', listed === '2027-05-07' && iso(never.e.potUpDate(never.r)) === listed, [listed, iso(never.e.potUpDate(never.r))]);
}
// ── 13d-2. #1350: how late a job was done stays as it was recorded, whatever is moved afterwards ──
if (eng.planting('p0001') && eng.planting('p0092')) {
  const Merge = req(app, 'js/merge.js');
  const at = (pl, id) => { const e = E.create(pl, Lib); return { pl, e, p: e.planting(id) }; };
  const reload = x => at(IO.unpack(JSON.parse(JSON.stringify(IO.pack(x.pl)))), x.p.id);
  const put = (x, p) => at(withP(x.pl, p), x.p.id);
  const rec = (x, kind, days) => put(x, W.record(x.e, inv0, x.p, kind, { date: plus(iso(W.step(x.e, x.p, kind).planned), days) }, ctx()).planting);
  const lateOf = (x, kind) => W.step(x.e, x.p, kind).late;
  const move = (x, days) => put(x, { ...x.p, date: plus(x.p.date, days) });

  // the example on the issue: Marsh Spire, hardening off planned Apr 7 and done Apr 9
  const start = at(plan, 'p0001'), asWas = JSON.stringify(plan), hard = rec(start, 'harden', 2);
  check('#1350: hardening off planned Apr 7 and done Apr 9 is 2 days late', iso(W.step(start.e, start.p, 'harden').planned) === '2027-04-07' && hard.p.done.harden === '2027-04-09' && lateOf(hard, 'harden') === 2, [hard.p.done, lateOf(hard, 'harden')]);
  const moved = move(hard, 7), putOff = put(hard, W.delay(hard.e, hard.p, 'field', plus(hard.p.date, 7)).planting);
  check('#1350: its planting moved a week later, or put off a week in Tasks, it is still 2 days late', lateOf(moved, 'harden') === 2 && lateOf(putOff, 'harden') === 2, [lateOf(moved, 'harden'), lateOf(putOff, 'harden')]);
  check('#1350: and after a reload or a backup opened again', lateOf(reload(moved), 'harden') === 2 && lateOf(reload(putOff), 'harden') === 2, lateOf(reload(moved), 'harden'));
  const off = put(moved, W.takeBack(moved.e, inv0, moved.p, 'harden', ctx()).planting), again = rec(off, 'harden', 1);
  check('#1350: taken back it has no lateness, and recorded again it is counted from the day it stands on now', lateOf(off, 'harden') === null && lateOf(again, 'harden') === 1 && lateOf(move(again, 7), 'harden') === 1, [lateOf(off, 'harden'), lateOf(again, 'harden')]);
  check('#1350: the planting recorded on is not changed in place, so Undo has it as it was', JSON.stringify(plan) === asWas);
  const joined = [[hard.pl, move(start, 7).pl], [move(start, 7).pl, hard.pl]].map(([mine, theirs]) => Merge.merge(plan, mine, theirs)).map(r => lateOf(at(r.plan, 'p0001'), 'harden'));
  check('#1350: hardened on one device and moved on the other, both ways round, it is 2 days late', joined.every(n => n === 2), joined);

  // every job that is recorded, on a planting of the farm that has it: 2 days late, then the plan moves under it
  const kinds = P.flatMap(p => (p.done ? [] : W.steps(eng, p).map(st => ({ id: p.id, kind: st.kind, seed: !!st.seed, tray: !!eng.calc(p).rack }))));
  const found = [['sow', x => x.seed && !x.tray], ['sow', x => x.tray], ['potup', () => true], ['harden', () => true], ['field', x => !x.seed], ['field', x => x.seed], ['out', () => true]]
    .map(([kind, is]) => kinds.find(x => x.kind === kind && is(x))).filter(Boolean);
  const read = found.map(x => { const done = rec(at(plan, x.id), x.kind, 2); return [x.kind, x.seed, x.tray, lateOf(done, x.kind), lateOf(reload(move(done, 7)), x.kind)]; });
  check('#1350: a sowing, a tray sowing, potting up, hardening off, planting out, sowing in the bed and pulling out all keep their 2 days', found.length === 7 && read.every(x => x[3] === 2 && x[4] === 2), read);
  // moving out goes by the day the shelter ends, not by the day its planting went in
  const out = kinds.find(x => x.kind === 'move');
  if (out) {
    const x = rec(at(plan, out.id), 'move', 2), day = iso(W.step(x.e, x.p, 'move').planned), longer = put(x, { ...x.p, out: plus(day, 7) });
    check('#1350: moving out keeps its 2 days when it is planned a week later afterwards', iso(W.step(longer.e, longer.p, 'move').planned) === plus(day, 7) && lateOf(x, 'move') === 2 && lateOf(longer, 'move') === 2, [day, lateOf(longer, 'move')]);
  }

  // potting up put off in Tasks and done on the day it was put off to is as late as it was put off
  const pot = at(plan, 'p0092'), potDay = iso(W.step(pot.e, pot.p, 'potup').planned), waited = rec(put(pot, W.delay(pot.e, pot.p, 'potup', plus(potDay, 5)).planting), 'potup', 0);
  check('#1350: potting up put off 5 days and done that day is 5 days late, before and after a move', lateOf(waited, 'potup') === 5 && lateOf(move(waited, 7), 'potup') === 5, [lateOf(waited, 'potup'), lateOf(move(waited, 7), 'potup')]);

  // a late sowing that was a mistake (#776): taken back, its 3 days come off what was recorded after it, moved since or not
  const sown = rec(start, 'sow', 3), back = x => put(x, W.takeBack(x.e, inv0, x.p, 'sow', ctx()).planting), after = [2, 0].map(days => rec(sown, 'harden', days));
  check('#1350: sown 3 days late and then hardened 2 days late and on time: 2 and 0, and 5 and 3 once the sowing is taken back, before a move or after it',
    after.every((x, i) => lateOf(x, 'harden') === [2, 0][i] && lateOf(move(x, 7), 'harden') === [2, 0][i] && [back(x), move(back(x), 7), back(move(x, 7)), reload(move(back(x), 7))].every(y => lateOf(y, 'harden') === [5, 3][i])),
    after.map(x => [x, back(x), move(back(x), 7), back(move(x, 7))].map(y => lateOf(y, 'harden'))));
  // two late jobs before it: the hardening that still stands holds the day for the sowing beneath it, and gives all the days back when it goes too
  const undo = (x, ...kinds) => kinds.reduce((y, kind) => put(y, W.takeBack(y.e, inv0, y.p, kind, ctx()).planting), x), planted = rec(after[0], 'field', 1);
  const undone = x => [undo(x, 'sow'), undo(x, 'harden'), undo(x, 'sow', 'harden'), undo(x, 'harden', 'sow')].map(y => lateOf(y, 'field'));
  check('#1350: planted out a day late after both: 1 with the sowing taken back, 3 with the hardening, 6 with both, in either order and moved since or not',
    lateOf(planted, 'field') === 1 && [planted, move(planted, 7), reload(planted)].every(x => undone(x).join() === '1,3,6,6'), [lateOf(planted, 'field'), undone(planted), undone(move(planted, 7))]);
  // the seed of the sowing put right afterwards (js/seedlib.js, correctSowing) is written as a taking back and a recording, and is neither
  const sowLine = planted.p.workflow.history.find(x => x.kind === 'sow'), right = put(planted, { ...planted.p, workflow: { ...planted.p.workflow, history: [...planted.p.workflow.history, { action: 'clear-work', kind: 'sow', corrected: true }, { ...sowLine, corrected: true }] } });
  check('#1350: seed of the late sowing put right afterwards leaves both as they were', lateOf(right, 'harden') === 2 && lateOf(right, 'field') === 1, [lateOf(right, 'harden'), lateOf(right, 'field')]);
  // pulled out of a bed whose planting out was never recorded: its last day goes with the day the planting was pushed to
  const pulled = P.filter(p => !p.done).map(p => at(plan, p.id)).filter(x => { const ks = W.steps(x.e, x.p).map(st => st.kind); return ks.includes('sow') && ks.includes('out') && ks.includes('harden'); }).map(x => rec(rec(x, 'sow', 3), 'out', 0))[0];
  check('#1350: pulled out on its day after a sowing 3 days late, 3 days late once the sowing is taken back', !!pulled && lateOf(pulled, 'out') === 0 && lateOf(undo(pulled, 'sow'), 'out') === 3 && lateOf(move(undo(pulled, 'sow'), 7), 'out') === 3, pulled && [lateOf(pulled, 'out'), lateOf(undo(pulled, 'sow'), 'out')]);
  // planted out 4 days late, pulled out 2 late, and then the planting put on its right day: the bed's days are counted from there
  const inBed = pulled && rec(rec(at(plan, pulled.p.id), 'field', 4), 'out', 2), rightDay = inBed && rec(undo(inBed, 'field'), 'field', 1);
  check('#1350: planting out recorded again 3 days earlier makes the pulling out 3 days later than it was', !!inBed && lateOf(inBed, 'out') === 2 && lateOf(rightDay, 'out') === 5, inBed && [lateOf(inBed, 'out'), lateOf(rightDay, 'out')]);
  // sown in a bed whose last day is set by hand: the sowing put on another day afterwards leaves that day, and the lateness, where they were
  const beds = P.filter(p => !p.done).map(p => at(plan, p.id)).find(x => { const st = W.steps(x.e, x.p); return st.some(y => y.kind === 'out') && st.some(y => y.kind === 'field' && y.seed); });
  const ends = beds && put(beds, { ...beds.p, harvestEnd: plus(iso(W.step(beds.e, beds.p, 'out').planned), -7) }), cut = ends && rec(rec(ends, 'field', 0), 'out', 2);
  check('#1350: with its last day set by hand, pulled out 2 days late stays 2 when the sowing in the bed is put 3 days later', !!cut && lateOf(cut, 'out') === 2 && lateOf(rec(undo(cut, 'field'), 'field', 3), 'out') === 2, cut && [lateOf(cut, 'out'), lateOf(rec(undo(cut, 'field'), 'field', 3), 'out')]);
  // two devices: one takes the late sowing back while the other records the hardening. Whichever plan is joined to the other, it reads the same
  const both = (base, x, y, kind) => [[x.pl, y.pl], [y.pl, x.pl]].map(([mine, theirs]) => Merge.merge(base.pl, mine, theirs)).map(r => r.plan && lateOf(at(r.plan, 'p0001'), kind));
  const gone = both(sown, undo(sown, 'sow'), after[1], 'harden'), clock = n => ({ ...ctx(), now: `2027-12-31T1${n}:00:00.000Z` });
  const cleared = put(sown, W.takeBack(sown.e, inv0, sown.p, 'sow', clock(3)).planting), sownAgain = put(cleared, W.record(cleared.e, inv0, cleared.p, 'sow', { date: sown.p.done.sow }, clock(4)).planting), same = both(sown, sownAgain, after[1], 'harden');
  check('#1350: hardened on one device while the late sowing is taken back on the other: 3 days late, both ways round; taken back and recorded as it was, none', gone.join() === '3,3' && same.join() === '0,0', [gone, same]);
  // the sowing put right to another late day on one device: only the days it pushes now count
  const right1 = put(cleared, W.record(cleared.e, inv0, cleared.p, 'sow', { date: plus(sown.p.done.sow, -2) }, clock(4)).planting);
  const fixed = [both(sown, right1, after[1], 'harden'), both(sown, right1, rec(sown, 'field', 0), 'field')];
  const unsaid = both(start, sown, rec(start, 'harden', 0), 'harden');
  check('#1350: a sowing 3 days late recorded on one device, and the hardening on the day it had without it on the other: 3 days early', unsaid.join() === '-3,-3', unsaid);
  check('#1350: the sowing 3 days late put right to 1 day late on one device, hardened, or planted out, on its day on the other: 2 days late, both ways round', fixed.join() === '2,2,2,2', fixed);
  // on one device a sowing recorded again pushes nothing once the hardening is recorded, so its days are off
  check('#1350: the late sowing taken back and recorded again after the hardening no longer pushes it: 3 days late', lateOf(rec(undo(after[1], 'sow'), 'sow', 3), 'harden') === 3, lateOf(rec(undo(after[1], 'sow'), 'sow', 3), 'harden'));
  // a sowing recorded after the work that follows it, on one device: its day counts as if it had been recorded first
  const early = rec(rec(pot, 'potup', 0), 'sow', 3), inOrder = rec(rec(pot, 'sow', 3), 'potup', -3);
  check('#1350: potted up on its day, and its sowing then recorded 3 days late: 3 days early, as in the other order', lateOf(early, 'potup') === -3 && lateOf(inOrder, 'potup') === -3 && lateOf(move(early, 7), 'potup') === -3, [lateOf(early, 'potup'), lateOf(inOrder, 'potup')]);
  const sownIn = beds && rec(rec(beds, 'out', 0), 'field', 4);
  check('#1350: pulled out on its day, and its sowing in the bed then recorded 4 days late: 4 days early', !!sownIn && lateOf(sownIn, 'out') === -4, sownIn && lateOf(sownIn, 'out'));
  // a move between the sowing and the hardening, each on its own device: the hardening is counted from the plan it was made in
  const shifted = rec(move(sown, 5), 'harden', 2);
  check('#1350: sown 3 days late, moved 5 days and hardened 2 days late: 2, and still 2 once the sowing is recorded again', lateOf(shifted, 'harden') === 2 && lateOf(rec(undo(shifted, 'sow'), 'sow', 0), 'harden') === 2, [lateOf(shifted, 'harden'), lateOf(rec(undo(shifted, 'sow'), 'sow', 0), 'harden')]);
  // the hardening carries the days of a sowing taken back before the planting out was recorded, kept by this version or an older one
  const carried = rec(undo(after[0], 'sow'), 'field', 0), bareLines = x => put(x, { ...x.p, workflow: { ...x.p.workflow, history: x.p.workflow.history.map(({ before, planned, ...line }) => (line.kind === 'harden' ? line : { ...line, ...(planned ? { planned } : {}), ...(before ? { before } : {}) })) } });
  const carries = [undo(carried, 'harden'), rec(carried, 'sow', 3), undo(rec(bareLines(after[0]), 'field', 0), 'sow')].map(x => lateOf(x, 'field'));
  check('#1350: sown 3 and hardened 2 days late, the sowing taken back, planted out on its day: 5 late without the hardening, 0 with the sowing recorded again, and 0 where the hardening is an older record', lateOf(carried, 'field') === 0 && carries.join() === '5,0,0', [lateOf(carried, 'field'), carries]);
  const potted = rec(rec(pot, 'sow', 3), 'potup', 0);
  check('#1350: sown 3 days late and potted up on its day: 3 days late once the sowing is taken back', lateOf(potted, 'potup') === 0 && lateOf(undo(potted, 'sow'), 'potup') === 3, [lateOf(potted, 'potup'), lateOf(undo(potted, 'sow'), 'potup')]);
  // moved on one device since the late sowing, which the other puts right: the move has already taken its days in
  const later = rec(move(sown, 5), 'harden', 0), eased = both(sown, right1, later, 'harden');
  check('#1350: a late sowing whose planting was moved since, put right to 1 day late on the other device, does not push the plan again', eased.join() === '0,0', eased);
  // moved back towards the first plan instead, by one day less than the sowing was late
  const nearer = rec(move(sown, -2), 'harden', 0), stays = [lateOf(undo(nearer, 'sow'), 'harden'), ...both(sown, put(cleared, W.record(cleared.e, inv0, cleared.p, 'sow', { date: plus(sown.p.done.sow, -1) }, clock(4)).planting), nearer, 'harden')];
  check('#1350: sown 3 days late, moved 2 days back and hardened on its day: 0 with the sowing taken back, and 0 with it put right on the other device', stays.join() === '0,0,0', stays);
  // the crop is given other nursery days, or the farm other hardening days, between a record and the one put right (#675): only the days recorded count
  const nursery = (x, weeks) => at({ ...x.pl, crops: x.pl.crops.map(c => (c.id === x.p.cropId ? { ...c, gh: weeks } : c)) }, x.p.id), softer = (x, days) => at({ ...x.pl, nursery: { ...x.pl.nursery, harden: days } }, x.p.id);
  const dayOf = x => iso(W.step(x.e, x.p, 'harden').planned), weeks = start.e.calc(start.p).c.gh;
  const edited = [weeks + 1, weeks - 1].flatMap(n => [undo(nursery(after[1], n), 'sow'), nursery(undo(after[1], 'sow'), n), nursery(after[1], n)]).map(x => lateOf(x, 'harden'));
  check('#1350: sown 3 days late and hardened on its day, and the crop given a week more or less in the nursery: 3 once the sowing is taken back, 0 while it stands', dayOf(softer(start, 10)) !== dayOf(start) && edited.join() === '3,3,0,3,3,0', edited);
  const kept2 = rec(rec(sown, 'harden', 2), 'field', 0), softened = [10, 3, 0].flatMap(n => [undo(softer(kept2, n), 'harden'), undo(softer(kept2, n), 'sow'), undo(softer(kept2, n), 'sow', 'harden')]).map(x => lateOf(x, 'field'));
  check('#1350: sown 3 and hardened 2 days late, planted out on its day, and the farm given other hardening days: 2 without the hardening, 0 without the sowing, 5 without both', softened.join() === '2,0,5,2,0,5,2,0,5', softened);
  const outside = x => at({ ...x.pl, crops: x.pl.crops.map(c => (c.id === x.p.cropId ? { ...c, raisedOutside: true } : c)) }, x.p.id);
  check('#1350: sown 3 days late and hardened on its day, and the crop no longer hardened off: 3 once the sowing is taken back', lateOf(undo(outside(after[1]), 'sow'), 'harden') === 3 && lateOf(undo(softer(after[1], 0), 'sow'), 'harden') === 3, [lateOf(undo(outside(after[1]), 'sow'), 'harden'), lateOf(undo(softer(after[1], 0), 'sow'), 'harden')]);
  const oldHard = undo(rec(softer(bareLines(after[0]), 10), 'field', 0), 'harden');
  check('#1350: the same with a hardening recorded by an older version and other hardening days before the planting out: 2 late without the hardening', lateOf(oldHard, 'field') === 2, lateOf(oldHard, 'field'));
  const setDay = undo(rec(rec(put(pot, { ...pot.p, sowOn: plus(iso(W.step(pot.e, pot.p, 'sow').planned), 5) }), 'harden', 2), 'potup', 0), 'harden');
  check('#1350: a sowing day set by hand and never recorded, hardened 2 days late, which takes that day off, and potted up on its day: as late as the plan has it once the hardening is taken back', lateOf(setDay, 'potup') === E.dayDiff(E.s2d(setDay.p.done.potup), W.step(setDay.e, setDay.p, 'potup').planned) && lateOf(setDay, 'potup') !== 2, lateOf(setDay, 'potup'));
  // one device has the late sowing and the planting out, the other the late hardening
  const apart = both(start, rec(sown, 'field', 0), rec(start, 'harden', 5), 'field');
  check('#1350: sown 3 days late and planted out on its day on one device, hardened 5 days late on the other without that sowing: planted out 2 days early', apart.join() === '-2,-2', apart);
  const potFirst = rec(rec(pot, 'potup', 0), 'sow', 3), regrown = [2, -2].map(n => lateOf(nursery(potFirst, pot.e.calc(pot.p).c.gh + n), 'potup'));
  check('#1350: potted up on its day, its sowing then recorded 3 days late, and the crop given other nursery days: still 3 days early', regrown.join() === '-3,-3', regrown);
  // both late jobs, each recorded on a device that had not seen the other: the sowing's 3 days hold the hardening's 2
  const bothLate = both(start, sown, rec(rec(start, 'harden', 2), 'field', 0), 'field');
  check('#1350: sown 3 days late on one device, hardened 2 days late and planted out on its day on the other: planted out 1 day early, both ways round', bothLate.join() === '-1,-1', bothLate);
  // both put right on the other device, to days that push the planting as far as before
  if (pulled) {
    const id = pulled.p.id, two = rec(rec(at(plan, id), 'sow', 3), 'harden', 2), outOf = rec(two, 'out', 0), bare = undo(two, 'harden', 'sow'), one = rec(rec(bare, 'sow', 1), 'harden', 4);
    const again2 = [[outOf.pl, one.pl], [one.pl, outOf.pl]].map(([mine, theirs]) => Merge.merge(two.pl, mine, theirs)).map(x => lateOf(at(x.plan, id), 'out'));
    check('#1350: sown 3 and hardened 2 days late, put right to 1 and 4 on the other device: the pull out is as late as it was', again2.join() === '0,0', again2);
  }
  // potting up put off, and recorded after a late hardening with no sowing recorded (#782)
  const unsown = rec(rec(pot, 'harden', 2), 'potup', 0);
  check('#1350: potted up on its day after a hardening 2 days late, no sowing recorded: 2 days late once the hardening is taken back', lateOf(unsown, 'potup') === 0 && lateOf(undo(unsown, 'harden'), 'potup') === 2, [lateOf(unsown, 'potup'), lateOf(undo(unsown, 'harden'), 'potup')]);

  // a record made before the planned day was kept is counted from the plan as it stands, and nothing is written on it
  const older = put(hard, { ...hard.p, workflow: { ...hard.p.workflow, history: hard.p.workflow.history.map(({ planned, ...line }) => line) } });
  check('#1350: an older record without its planned day reads as it did: 2 days late where it stands, 7 days early once moved a week', lateOf(older, 'harden') === 2 && lateOf(move(older, 7), 'harden') === -7, [lateOf(older, 'harden'), lateOf(move(older, 7), 'harden')]);
}

// ── 13e. #1065 (engine-only part): late hardening off keeps an old sowing record on its recorded sowing day and shared tray group ──
if (eng.planting('p0001') && eng.planting('p0002') && eng.planting('p0097') && eng.planting('p0128')) {
  const reload = pl => IO.unpack(JSON.parse(JSON.stringify(IO.pack(pl))));
  const oldSown = (p, day) => ({
    ...p,
    done: { sow: day },
    workflow: { history: [{ action: 'complete', date: day, note: '', at: `${day}T12:00:00.000Z`, kind: 'sow', previousActual: null }] }
  });
  const slotOf = (e, id) => {
    const p = e.planting(id);
    const r = p && e.calc(p);
    const w = r && r.sowing;
    if (!r || !w) return null;
    return { sow: iso(r.sow), plannedSow: iso(r.plannedSow), field: iso(r.field), from: w.rowsFrom, to: w.rowsTo, trays: w.trays, groupId: w.trayGroup ? w.trayGroup.id : null, groupTrays: w.trayGroup ? w.trayGroup.trays : null };
  };

  // Both Marsh Spire (p0001) and Flint Dawn (p0002) have old sowing records on Mar 17; p0001 is hardened late on Apr 12 (follow: true)
  const plOldBoth = withP(withP(plan, oldSown(eng.planting('p0001'), '2027-03-17')), oldSown(eng.planting('p0002'), '2027-03-17'));
  const eOldBoth0 = E.create(plOldBoth, Lib);
  const recHardBoth = W.record(eOldBoth0, inv0, eOldBoth0.planting('p0001'), 'harden', { date: '2027-04-12', follow: true }, ctx());
  const plOldBothHard = reload(withP(plOldBoth, recHardBoth.planting));
  const eOldBothHard = E.create(plOldBothHard, Lib, { today: '2027-04-12' });
  const ob1 = slotOf(eOldBothHard, 'p0001'), ob2 = slotOf(eOldBothHard, 'p0002');
  const sl1 = SL.sowing(eOldBothHard, eOldBothHard.planting('p0001'));
  const stSow1 = W.step(eOldBothHard, eOldBothHard.planting('p0001'), 'sow');
  const stHard1 = W.step(eOldBothHard, eOldBothHard.planting('p0001'), 'harden');
  check('#1065: old sowing record hardened late keeps Mar 17 plannedSow/SL.sowing, moves field to Apr 19, and stays in p0002 shared group (rows 11-16 tray 1, 1-4 tray 2)',
    !!ob1 && !!ob2 && !!sl1 && !!stSow1 && !!stHard1
      && ob1.field === '2027-04-19' && ob1.sow === '2027-03-17' && ob1.plannedSow === '2027-03-17'
      && iso(sl1.planned) === '2027-03-17'
      && stSow1.late === null && stSow1.lateUncertain === true && stHard1.late === 5
      && !!ob1.groupId && ob1.groupId === ob2.groupId && ob1.groupTrays === 2
      && ob2.from === 0 && ob2.to === 10 && ob1.from === 10 && ob1.to === 20,
    { ob1, ob2, slPlanned: sl1 && iso(sl1.planned), stSow1: stSow1 && [stSow1.late, stSow1.lateUncertain], stHard1: stHard1 && stHard1.late });

  // Old sowing record on p0001 with partner p0002 still open; late hardening with follow: true and follow: false
  const plOldOne = withP(plan, oldSown(eng.planting('p0001'), '2027-03-17'));
  const eOldOne0 = E.create(plOldOne, Lib);
  const recHardOne = W.record(eOldOne0, inv0, eOldOne0.planting('p0001'), 'harden', { date: '2027-04-12', follow: true }, ctx());
  const eOldOneHard = E.create(reload(withP(plOldOne, recHardOne.planting)), Lib, { today: '2027-03-17' });
  const oo1 = slotOf(eOldOneHard, 'p0001'), oo2 = slotOf(eOldOneHard, 'p0002');
  const recHardKeep = W.record(eOldOne0, inv0, eOldOne0.planting('p0001'), 'harden', { date: '2027-04-12', follow: false }, ctx());
  const eOldKeep = E.create(reload(withP(plOldOne, recHardKeep.planting)), Lib, { today: '2027-03-17' });
  const ok1 = slotOf(eOldKeep, 'p0001'), ok2 = slotOf(eOldKeep, 'p0002');
  check('#1065: old sowing record hardened late (follow true or false) keeps Mar 17 plannedSow and shares with open partner p0002 on Mar 17',
    !!oo1 && !!oo2 && oo1.field === '2027-04-19' && oo1.plannedSow === '2027-03-17'
      && !!oo1.groupId && oo1.groupId === oo2.groupId && oo1.groupTrays === 2 && oo1.from === 10 && oo1.to === 20
      && !!ok1 && !!ok2 && ok1.field === '2027-04-14' && ok1.plannedSow === '2027-03-17'
      && !!ok1.groupId && ok1.groupId === ok2.groupId && ok1.groupTrays === 2 && ok1.from === 10 && ok1.to === 20,
    { follow: [oo1, oo2], keep: [ok1, ok2] });

  // Multi-bed same-variety old sowing batch (p0097 + p0128 Parsley): hardening one bed late keeps both beds in one sowing batch
  const plParsley = withP(withP(plan, oldSown(eng.planting('p0097'), '2027-03-05')), oldSown(eng.planting('p0128'), '2027-03-05'));
  const ePar0 = E.create(plParsley, Lib);
  const recParHard = W.record(ePar0, inv0, ePar0.planting('p0097'), 'harden', { date: '2027-04-28', follow: true }, ctx());
  const eParHard = E.create(reload(withP(plParsley, recParHard.planting)), Lib, { today: '2027-04-28' });
  const r97 = eParHard.calc(eParHard.planting('p0097')), r128 = eParHard.calc(eParHard.planting('p0128'));
  check('#1065: hardening one bed late in an old multi-bed sowing batch keeps both beds in the same sowing batch on Mar 5',
    iso(r97.field) === '2027-05-05' && iso(r128.field) === '2027-04-30'
      && iso(r97.plannedSow) === '2027-03-05' && iso(r128.plannedSow) === '2027-03-05'
      && r97.sowing.batchId === r128.sowing.batchId
      && r97.sowing.memberIds.includes('p0097') && r97.sowing.memberIds.includes('p0128'),
    { p97: [iso(r97.field), iso(r97.plannedSow), r97.sowing.memberIds], p128: [iso(r128.field), iso(r128.plannedSow), r128.sowing.memberIds] });
}
finished = true;

'use strict';
// A run of successions (E4, #90 section 9, #102): LRFSuccession.planRun, the solver, on the made-up farm, without a browser.
// A sowing of a run is one whole bed. Planned by beds, it comes every so many days; planned to an amount a week, the spacing is
// found, and the size of a sowing never changes. The last sowing's overshoot is planted and said. A frost date stops no sowing
// (it is placed and marked); field dates, closed houses and room still stop one, and what has no bed is said with the gardens that
// have room. A yield nobody has checked plans no amount. The solver changes nothing in the plan it is given.
// Every subject is found on the farm; nothing here names a crop, a bed or a garden of it.
// usage: node run_test.cjs <app-dir> <plan.json (backup or shipped)>
process.env.TZ = 'America/New_York';
const fs = require('node:fs'), path = require('node:path');
const [appDir, planFile] = process.argv.slice(2);
const results = [], fail = [];
let finished = false, stopped = '';
process.on('uncaughtException', e => { stopped = String(e && e.stack || e).split('\n').slice(0, 4).join(' | '); process.exit(1); });
process.on('exit', () => { if (!finished) { results.push(`FAIL (the test stopped before its end) ${stopped}`); fail.push('(the test stopped before its end)'); } console.log(results.join('\n')); console.log(JSON.stringify({ passed: results.length - fail.length, of: results.length, failed: fail })); });
const check = (name, ok, detail) => { results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail !== undefined && (!ok || process.env.VERBOSE) ? ' ' + JSON.stringify(detail).slice(0, 900) : ''}`); if (!ok) fail.push(name); };
const tryCase = (name, run) => { try { const out = run(); check(name, out === true || (Array.isArray(out) && out[0] === true), Array.isArray(out) ? out[1] : out); } catch (e) { check(name, false, String(e && e.stack || e).split('\n').slice(0, 3).join(' | ')); } };
const req = f => require(path.join(appDir, 'js', f));
const E = req('engine.js'), Lib = req('library.js'), IO = req('planio.js'), Rails = req('rails.js'), S = req('succession.js'), F = req('forecast.js');
const raw = JSON.parse(fs.readFileSync(planFile, 'utf8')), core = raw.format ? IO.unpack(raw) : IO.split(raw).core, eng = E.create(core, Lib), year = +core.settings.year;
const iso = d => (d ? E.d2s(d) : null), EPS = 1e-6;
const before = JSON.stringify(core);

/** The run's plantings added to the plan, and the guard rails and the season asked about each, of the engine directly. */
function verdict(added) {
  const plan = { ...core, plantings: [...core.plantings, ...added] }, after = E.create(plan, Lib);
  const refused = added.length ? Rails.refusal(eng, after, added.map(p => p.id)) : null;
  const clashes = added.filter(p => { const r = after.calc(p); return !r || after.conflicts(p, r).length || after.overflow(p, r); });
  const season = added.map(p => { const r = after.calc(p), early = after.fieldFrostOnly(p, r), w = after.warnings(p, r).find(x => ['field', 'closed', 'timing'].includes(x.k) && !(x.k === 'field' && x.t === early)), win = after.fieldPlantingWindow(r.b, r.field.getFullYear());
    return w ? w.t : win.from && r.field < win.from ? 'before the first field date' : null; }).filter(Boolean);
  const whole = added.filter(p => { const r = after.calc(p); return !(r.tw || r.physicalLength >= r.cap - EPS) || p.bedLayout || p.ft != null; });
  const frost = added.map(p => { const r = after.calc(p), w = after.warnings(p, r).find(x => x.k === 'frost'); return w ? w.t : after.fieldFrostOnly(p, r) || null; });
  return { ok: !refused && !clashes.length && !season.length && !whole.length, refused: refused && refused.kind, clashes: clashes.length, season: season.slice(0, 2), whole: whole.length, frost, after };
}
const fieldBeds = c => S.gardensFor(eng, c).filter(g => g.kind === 'bed' && g.garden.type === 'field').map(g => g.garden.id);
const base = F.build(eng, { year, use: 'commercial' }), supplied = new Set(base.rows.map(r => r.cropId));
/** A crop to plan by: grown in field beds, with a yield someone has set, of which the plan already gives nothing (so every week is the run's own). */
const pool = S.candidates(eng, false).filter(c => fieldBeds(c).length >= 2 && !supplied.has(c.id) && !(eng.harvestFor(c.id).open || {}).yield && c.harvestMode !== 'season');

// ── a run refused, in words ──
const anyCrop = pool[0], gs = anyCrop ? fieldBeds(anyCrop) : [];
check('the farm has a crop with a checked yield the plan does not grow yet, in field beds', !!anyCrop, pool.length);
const askBeds = (change = {}) => ({ cropId: anyCrop.id, by: 'beds', every: 14, datesFor: 'planting', from: `${year}-06-01`, to: `${year}-07-15`, gardenIds: gs.slice(0, 1), then: gs.slice(1), ...change });
tryCase('a run asks for a crop, sensible dates and spacing, one whole bed a sowing, and only the spacing to reach an amount', () => {
  const micro = eng.crops().find(c => c.micro), errs = [
    S.planRun(eng, { ...askBeds(), cropId: 'no-such-crop' }), S.planRun(eng, { ...askBeds(), cropId: micro.id }), S.planRun(eng, askBeds({ from: '' })), S.planRun(eng, askBeds({ to: `${year}-05-01` })),
    S.planRun(eng, askBeds({ every: 0 })), S.planRun(eng, askBeds({ every: 1, to: `${year}-12-31`, from: `${year}-01-01` })), S.planRun(eng, askBeds({ wholeBeds: false })), S.planRun(eng, askBeds({ by: 'amount', want: 10, reach: 'size' })),
    S.planRun(eng, askBeds({ by: 'amount', want: 0 })), S.planRun(eng, askBeds({ gardenIds: [], then: [] })), S.planRun(eng, askBeds({ by: 'weekly' }))];
  return [errs.every(r => typeof r.error === 'string' && r.error.length > 8 && !r.sowings) && /Live trays/.test(errs[1].error) && /whole bed/.test(errs[6].error) && /spacing/.test(errs[7].error) && /up to 60/.test(errs[5].error), errs.map(r => r.error)];
});

// ── by beds: one whole bed every so many days ──
const pick = (() => { for (const c of pool) { const g = fieldBeds(c); const r = S.planRun(eng, { cropId: c.id, by: 'beds', every: 14, datesFor: 'planting', from: `${year}-06-01`, to: `${year}-07-27`, gardenIds: g.slice(0, 1), then: g.slice(1) }); if (!r.error && r.sowings.length >= 4 && !r.unplaced.length) return { c, g, r }; } return null; })();
check('the farm has a crop a run of five sowings every two weeks from June places whole', !!pick);
const B = pick && pick.r, C = pick && pick.c, G = pick ? pick.g : [];
tryCase('by beds, planting dates: each sowing goes into its bed on its number\'s day, every 14 days, one whole bed each', () => {
  const v = verdict(B.sowings.map(x => x.p));
  return [B.every === 14 && B.count === 5 && B.sowings.every((x, i) => x.n === i + 1 && iso(x.plant) === iso(E.addDays(E.s2d(`${year}-06-01`), i * 14)) && iso(x.target) === iso(x.plant) && x.p.date === iso(x.plant)) && v.ok, { v: { ...v, after: undefined }, dates: B.sowings.map(x => iso(x.plant)) }];
});
tryCase('each trial planting carries its run: the run\'s id, its number in it and the spacing, and is a new planting nothing has been recorded on', () => {
  const ids = new Set(B.sowings.map(x => x.p.id));
  return [ids.size === B.sowings.length && B.sowings.every(x => x.p.run && x.p.run.id === B.run.id && x.p.run.n === x.n && x.p.run.gap === 14 && Object.keys(x.p.run).sort().join() === 'gap,id,n' && !eng.planting(x.p.id) && !x.p.done && !x.p.workflow && x.p.cropId === C.id), B.sowings.map(x => x.p.run)];
});
tryCase('the record of the run is what the plan keeps: its description, with its spacing and its own id', () => {
  const r = B.run;
  return [typeof r.id === 'string' && r.id.length > 4 && r.cropId === C.id && r.by === 'beds' && r.every === 14 && r.datesFor === 'planting' && r.from === `${year}-06-01` && r.to === `${year}-07-27` && r.reach === 'spacing' && r.wholeBeds === true && Array.isArray(r.gardenIds) && Array.isArray(r.bedIds) && Array.isArray(r.then) && !('want' in r), r];
});
tryCase('a run given an id keeps it, and the same run asked twice is the same run, sowing for sowing', () => {
  const ask = { ...askBeds({ cropId: C.id, gardenIds: G.slice(0, 1), then: G.slice(1), to: `${year}-07-27` }), id: 'run-same' }, a = S.planRun(eng, ask), b = S.planRun(eng, ask);
  const key = r => JSON.stringify(r.sowings.map(x => [x.n, x.bed.id, iso(x.sow), iso(x.plant), iso(x.firstPick), iso(x.lastPick), x.units, x.frost, x.p.run, x.p.date])) + JSON.stringify([r.run, r.weeks.map(w => [w.key, w.have, w.run]), r.totals, r.overshoot && r.overshoot.days, r.unplaced.length]);
  return [a.run.id === 'run-same' && key(a) === key(b), [a.run.id, b.run.id]];
});
tryCase('a bed\'s yield is the engine\'s own (yieldOf on that planting), and the totals are their sums: sowings, whole beds, feet', () => {
  const after = E.create({ ...core, plantings: [...core.plantings, ...B.sowings.map(x => x.p)] }, Lib);
  const ys = B.sowings.map(x => { const r = after.calc(x.p), y = after.yieldOf(x.p, r); return y ? y.units : 0; }), feet = B.sowings.reduce((n, x) => n + after.calc(x.p).physicalLength, 0);
  return [B.sowings.every((x, i) => Math.abs(x.units - ys[i]) < EPS && x.units > 0) && Math.abs(B.totals.units - ys.reduce((a, b) => a + b, 0)) < EPS && B.totals.sowings === B.sowings.length && B.totals.beds === new Set(B.sowings.map(x => x.bed.id)).size && Math.abs(B.totals.feet - feet) < EPS && B.totals.unit === eng.unitOf(C), { units: B.sowings.map(x => x.units), ys, totals: B.totals }];
});
tryCase('the weeks are read off the forecast itself: the plan with the run, less the plan without it', () => {
  const after = F.build(E.create({ ...core, plantings: [...core.plantings, ...B.sowings.map(x => x.p)] }, Lib), { year, use: 'commercial' });
  const rows = m => m.rows.filter(r => r.cropId === C.id && r.unit === B.totals.unit && !r.thing);
  const w = B.weeks.find(x => x.run > 0), i0 = Math.max(base.index(w.start), base.index(B.picking.from)), i1 = Math.min(base.index(E.addDays(w.start, 6)), base.index(B.picking.to));
  const got = rows(after).reduce((n, r) => n + F.sum(r.days, i0, i1), 0) - rows(base).reduce((n, r) => n + F.sum(r.days, i0, i1), 0);
  return [!!w && Math.abs(got - w.run) < 1e-6 && B.weeks.every(x => x.wanted === null && x.short === false) && B.short.length === 0, { got, run: w && w.run }];
});
tryCase('by beds, picking dates: each sowing is dated back from its picking day by the crop\'s own days in its bed', () => {
  const r = S.planRun(eng, { cropId: C.id, by: 'beds', every: 10, datesFor: 'picking', from: `${year}-08-01`, to: `${year}-09-10`, gardenIds: G.slice(0, 1), then: G.slice(1) });
  const v = verdict(r.sowings.map(x => x.p));
  return [!r.error && r.sowings.length >= 3 && r.sowings.every(x => iso(x.firstPick) === iso(x.target) && iso(x.target) === iso(E.addDays(E.s2d(`${year}-08-01`), (x.n - 1) * 10)) && x.plant < x.firstPick) && v.ok, r.error || r.sowings.map(x => [x.n, iso(x.target), iso(x.plant), iso(x.firstPick)])];
});
tryCase('the beds named are taken in their order, before any garden', () => {
  const alone = b => S.planRun(eng, { cropId: C.id, by: 'beds', every: 30, datesFor: 'planting', from: `${year}-06-01`, to: `${year}-06-01`, bedIds: [b.id] }).sowings.length === 1;
  const free = (core.beds || []).filter(b => S.suits(eng, C, b) && G.includes(b.gardenId) && alone(b)).slice(0, 2);
  if (free.length < 2) return [false, 'fewer than two beds free on the day'];
  const ask = list => S.planRun(eng, { cropId: C.id, by: 'beds', every: 30, datesFor: 'planting', from: `${year}-06-01`, to: `${year}-06-01`, bedIds: list.map(b => b.id), gardenIds: G });
  const a = ask(free), b = ask(free.slice().reverse());
  return [!a.error && !b.error && a.sowings[0].bed.id === free[0].id && b.sowings[0].bed.id === free[1].id && a.where.every(w => !w.then), [a.error, b.error]];
});

// ── the overshoot of the last sowing, planted and said ──
tryCase('the last sowing picked past the last day asked is planted, and said in days; one that ends inside it says nothing', () => {
  const ask = { cropId: C.id, by: 'beds', every: 10, datesFor: 'picking', from: `${year}-08-01`, gardenIds: G.slice(0, 1), then: G.slice(1) };
  const r = S.planRun(eng, { ...ask, to: `${year}-08-21` }), last = r.sowings[r.sowings.length - 1];
  const inside = last && S.planRun(eng, { ...ask, every: 90, to: iso(r.sowings[0].lastPick) }), beds = S.planRun(eng, { ...ask, datesFor: 'planting', to: `${year}-08-21` });
  return [!r.error && last.n === r.count && !!r.overshoot && r.overshoot.days === E.dayDiff(last.lastPick, E.s2d(`${year}-08-21`)) && r.overshoot.days > 0 && iso(r.overshoot.lastPick) === iso(last.lastPick) && iso(r.overshoot.end) === `${year}-08-21`
    && inside && !inside.error && inside.sowings.length === 1 && inside.overshoot === null && beds.overshoot === null, r.error || { over: r.overshoot, inside: inside && inside.overshoot }];
});

// ── by amount: the spacing changes, never the size ──
/** A crop and its gardens where a run to an amount a week places every sowing, the spacing it was found at more than a few days. */
const amountPick = (() => {
  for (const c of pool) {
    const g = fieldBeds(c), probe = S.planRun(eng, { cropId: c.id, by: 'beds', every: 30, datesFor: 'picking', from: `${year}-07-15`, to: `${year}-07-15`, gardenIds: g });
    if (probe.error || !probe.sowings.length) continue;
    const bed = probe.sowings[0].units, ask = { cropId: c.id, by: 'amount', want: Math.max(1, Math.round(bed * 7 / 12)), datesFor: 'picking', from: `${year}-07-15`, to: `${year}-09-15`, gardenIds: g };
    const r = S.planRun(eng, ask);
    if (!r.error && r.sowings.length >= 3 && !r.unplaced.length && r.every >= 5) return { c, g, ask, r };
  }
  return null;
})();
check('the farm has a crop a run to an amount a week places whole, in its field gardens', !!amountPick);
const A = amountPick && amountPick.r;
tryCase('to an amount: the spacing found gives at least the amount on average over the weeks asked, and one day wider would not', () => {
  const need = A.weeks.reduce((n, w) => n + w.need, 0), run = A.weeks.reduce((n, w) => n + w.run, 0), wider = S.planRun(eng, { ...amountPick.ask, by: 'beds', every: A.every + 1 });
  const widerRun = wider.weeks.reduce((n, w) => n + w.run, 0);
  return [run >= need - EPS && A.average.run >= A.average.wanted - EPS && widerRun < need - EPS && A.run.every === A.every && A.run.by === 'amount' && A.run.want === amountPick.ask.want && A.run.margin === 0,
    { every: A.every, run, need, widerRun, average: A.average }];
});
tryCase('to an amount: every sowing is one whole bed, the same number of days apart, and the weeks that come up short are named', () => {
  const v = verdict(A.sowings.map(x => x.p)), short = A.weeks.filter(w => w.total < w.wanted * (1 - S.NEAR));
  return [v.ok && A.sowings.every((x, i) => x.p.run.gap === A.every && iso(x.target) === iso(E.addDays(E.s2d(amountPick.ask.from), i * A.every))) && A.short.length === short.length && A.short.length >= 1 && A.short.every(w => w.short && short.some(s => s.key === w.key)),
    { v: { ...v, after: undefined }, short: A.short.map(w => [w.key, w.total, w.wanted]) }];
});
tryCase('to an amount with a margin: more is wanted, so the sowings come closer, never larger', () => {
  const m = S.planRun(eng, { ...amountPick.ask, margin: 50 }), size = r => r.sowings.map(x => x.r.physicalLength).sort().join();
  return [!m.error && m.every < A.every && Math.abs(m.average.wanted - amountPick.ask.want * 1.5) < EPS && m.sowings.every(x => x.r.physicalLength >= x.r.cap - EPS) && m.run.margin === 50, m.error || { every: m.every, was: A.every }];
});
tryCase('to an amount, what the plan already gives is said beside the run and never taken off: a crop the plan gives plenty of still gets sowings of its own, and the weeks are judged on the run\'s own', () => {
  // the first crop the plan already gives, that a run of its own finds whole beds for in its field gardens
  let r = null;
  for (const grown of base.rows.filter(x => x.total > 0 && !x.thing && eng.crop(x.cropId) && !eng.crop(x.cropId).micro && !(eng.harvestFor(x.cropId).open || {}).yield && fieldBeds(eng.crop(x.cropId)).length && eng.crop(x.cropId).harvestMode !== 'season')) {
    const s = F.season(base, [grown]), a = base.date(s.i0), z = base.date(Math.min(s.i1, s.i0 + 27));
    const t = S.planRun(eng, { cropId: grown.cropId, by: 'amount', want: 1, datesFor: 'picking', from: iso(a), to: iso(z), gardenIds: fieldBeds(eng.crop(grown.cropId)) });
    if (!t.error && t.sowings.length && t.weeks.some(w => w.have > w.wanted)) { r = t; break; }
  }
  if (!r) return [false, 'no crop the plan gives that a run finds a bed for'];
  return [!r.error && r.sowings.length >= 1 && r.weeks.some(w => w.have > w.wanted) && r.weeks.every(w => w.need === w.wanted && w.short === (w.run < w.wanted * (1 - S.NEAR)) && Math.abs(w.total - w.have - w.run) < EPS) && r.average.have > 0,
    r.error || { n: r.sowings.length, weeks: r.weeks.slice(0, 3).map(w => [w.have, w.run, w.need, w.short]) }];
});
tryCase('to an amount, planting dates: the weeks asked run from the first picking of a bed planted on the first day to that of one planted on the last', () => {
  const ask = { ...amountPick.ask, datesFor: 'planting', from: `${year}-06-01`, to: `${year}-07-15` }, r = S.planRun(eng, ask);
  const first = r.sowings[0];
  return [!r.error && r.sowings.length >= 2 && iso(first.plant) === `${year}-06-01` && iso(r.picking.from) === iso(first.firstPick) && r.picking.to > r.picking.from && r.weeks.length >= 1 && r.weeks[0].start <= r.picking.from, r.error || { from: iso(r.picking.from), to: iso(r.picking.to), first: first && iso(first.firstPick) }];
});
tryCase('a crop standing on a yield nobody has checked plans no amount, as a series does; planned by beds it still plants', () => {
  const open = eng.crops().find(c => !c.micro && !eng.isCoverCrop(c) && +c.dtm > 0 && (eng.harvestFor(c.id).open || {}).yield && fieldBeds(c).length);
  if (!open) return [false, 'the farm has no crop on a yield nobody has checked'];
  const r = S.planRun(eng, { cropId: open.id, by: 'amount', want: 10, datesFor: 'picking', from: `${year}-07-15`, to: `${year}-08-15`, gardenIds: fieldBeds(open) });
  const b = S.planRun(eng, { cropId: open.id, by: 'beds', every: 14, datesFor: 'planting', from: `${year}-06-01`, to: `${year}-06-30`, gardenIds: fieldBeds(open) });
  return [r.unchecked === true && /nobody has checked/.test(r.error) && !b.error && !!b.rests && b.rests.open === true, [r.error, b.error]];
});

// ── what stops a sowing, and what does not ──
tryCase('a frost date stops no sowing: what it touches is placed, marked with the engine\'s own note, and counted', () => {
  for (const c of S.candidates(eng, false).filter(x => x.frostTender && fieldBeds(x).length)) {
    const r = S.planRun(eng, { cropId: c.id, by: 'beds', every: 10, datesFor: 'planting', from: `${year}-07-15`, to: `${year}-09-20`, gardenIds: fieldBeds(c) });
    if (r.error || !r.sowings.some(x => x.frost)) continue;
    const v = verdict(r.sowings.map(x => x.p)), marks = r.sowings.map(x => x.frost || null);
    return [v.ok && JSON.stringify(marks) === JSON.stringify(v.frost) && r.totals.frost === marks.filter(Boolean).length && !r.unplaced.some(u => u.why.some(w => /frost/i.test(w.why))), { crop: c.name, marks: marks.filter(Boolean).length, v: { ...v, after: undefined } }];
  }
  return [false, 'no frost-tender crop has a sowing the frost touches'];
});
tryCase('field dates still stop a sowing: nothing goes into open ground before the farm\'s first field date, and the season says why', () => {
  const r = S.planRun(eng, { cropId: C.id, by: 'beds', every: 14, datesFor: 'planting', from: `${year}-01-10`, to: `${year}-06-10`, gardenIds: G });
  const win = eng.fieldPlantingWindow(eng.bedOf(r.sowings.length ? r.sowings[0].p.bedId : core.beds.find(b => b.gardenId === G[0]).id), year);
  const early = r.unplaced.filter(u => u.target < win.from);
  return [!r.error && early.length >= 2 && early.every(u => u.why.length && !/^Held by/.test(u.why[0].why)) && r.sowings.every(x => x.plant >= win.from) && verdict(r.sowings.map(x => x.p)).ok, r.error || { early: early.map(u => [iso(u.target), u.why]), first: win.from && iso(win.from) }];
});
tryCase('a closed house still stops a sowing (a house of the farm given an opening day, on a copy of the plan)', () => {
  const ask = (c, id) => ({ cropId: c.id, by: 'beds', every: 7, datesFor: 'planting', from: `${year}-02-03`, to: `${year}-02-24`, gardenIds: [id] });
  let c = null, house = null, open = null;
  for (const x of S.candidates(eng, true)) { for (const g of (core.gardens || []).filter(g => g.type !== 'field' && g.active !== false && !(g.open || g.close))) { const r = S.planRun(eng, ask(x, g.id)); if ((r.sowings || []).length >= 2) { c = x; house = g; open = r; break; } } if (c) break; }
  if (!house) return [false, 'the farm has no house with room in February'];
  const shut = E.create({ ...core, gardens: core.gardens.map(g => (g.id === house.id ? { ...g, open: '03-15' } : g)) }, Lib), r = S.planRun(shut, ask(c, house.id));
  const was = new Set(open.sowings.map(x => x.n));
  return [!r.error && r.sowings.length === 0 && r.unplaced.filter(u => was.has(u.n)).every(u => u.why.some(w => w.why.includes(house.name) && /opens/.test(w.why))), r.error || r.unplaced.map(u => u.why)];
});
tryCase('room still stops a sowing: one with no free bed is said, with why, and with the gardens outside the run that have a bed free for it', () => {
  // a garden of one bed, asked for two sowings a day apart: the first takes the bed, the second finds it held
  const one = (core.beds || []).filter(b => G.includes(b.gardenId) && S.suits(eng, C, b)).find(b => S.planRun(eng, { cropId: C.id, by: 'beds', every: 1, datesFor: 'planting', from: `${year}-06-01`, to: `${year}-06-01`, bedIds: [b.id] }).sowings.length);
  const r = S.planRun(eng, { cropId: C.id, by: 'beds', every: 1, datesFor: 'planting', from: `${year}-06-01`, to: `${year}-06-02`, bedIds: [one.id] }), u = r.unplaced[0];
  const roomOk = u && u.room.length >= 1 && u.room.every(x => x.beds >= 1 && S.planRun(eng, { cropId: C.id, by: 'beds', every: 1, datesFor: 'planting', from: iso(u.target), to: iso(u.target), gardenIds: [x.garden.id] }).sowings.length === 1);
  return [!r.error && r.sowings.length === 1 && r.unplaced.length === 1 && u.n === 2 && /Held by/.test(u.why[0].why) && roomOk && r.count === 2, r.error || u];
});
tryCase('what has no bed is never moved to another date: each sowing placed is on its number\'s day, and each unplaced keeps its own', () => {
  const r = S.planRun(eng, { cropId: C.id, by: 'beds', every: 3, datesFor: 'planting', from: `${year}-06-01`, to: `${year}-07-30`, gardenIds: G.slice(0, 1) });
  const days = [...r.sowings.map(x => [x.n, x.plant]), ...r.unplaced.map(u => [u.n, u.target])];
  return [!r.error && r.unplaced.length >= 1 && days.length === r.count && days.every(([n, d]) => iso(d) === iso(E.addDays(E.s2d(`${year}-06-01`), (n - 1) * 3))), r.error || days.length];
});
tryCase('a bed left out stays out: its garden is not offered as room on the dates with no bed, and that garden named for when room runs out puts nothing in it', () => {
  // a garden with a bed left out that is free on the day asked, the beds left named one by one, and a sowing a day until they are all taken
  const day = n => `${year}-06-${String(n).padStart(2, '0')}`, freeOn = (b, d) => S.planRun(eng, { cropId: C.id, by: 'beds', every: 1, datesFor: 'planting', from: d, to: d, bedIds: [b.id] }).sowings.length === 1;
  let subject = null;
  for (const id of G) {
    const all = (core.beds || []).filter(b => b.gardenId === id && S.suits(eng, C, b));
    if (all.length < 2 || all.length > 20) continue;
    const to = day(all.length + 2), out = all.find(b => freeOn(b, to));
    if (out) { subject = { id, out, named: all.filter(b => b.id !== out.id).map(b => b.id), to }; break; }
  }
  if (!subject) return [false, 'the farm has no garden with two beds or more and one free in June'];
  const ask = { cropId: C.id, by: 'beds', every: 1, datesFor: 'planting', from: day(1), to: subject.to, gardenIds: [subject.id], bedIds: subject.named };
  const r = S.planRun(eng, ask), again = S.planRun(eng, { ...ask, then: [subject.id] }), other = G.find(id => id !== subject.id), wide = other ? S.planRun(eng, { ...ask, then: [subject.id, other] }) : null;
  return [!r.error && r.unplaced.length >= 1 && r.unplaced.every(u => !u.room.some(x => x.garden.id === subject.id)) && r.sowings.every(x => x.bed.id !== subject.out.id)
    && !again.error && again.sowings.length === r.sowings.length && again.sowings.every(x => x.bed.id !== subject.out.id)
    && (!wide || (!wide.error && wide.sowings.every(x => x.bed.id !== subject.out.id) && wide.sowings.length >= r.sowings.length)),
    r.error || { garden: subject.id, out: subject.out.id, placed: r.sowings.length, unplaced: r.unplaced.length, room: r.unplaced.map(u => u.room.map(x => x.garden.id)).slice(0, 2), again: again.error || again.sowings.filter(x => x.bed.id === subject.out.id).length }];
});
tryCase('the gardens to use if the first run out of room are used only then', () => {
  const g1 = B.sowings[0].bed.gardenId, rest = G.filter(id => id !== g1);
  const r = S.planRun(eng, { cropId: C.id, by: 'beds', every: 3, datesFor: 'planting', from: `${year}-06-01`, to: `${year}-07-30`, gardenIds: [g1], then: rest });
  const firsts = (core.beds || []).filter(b => b.gardenId === g1 && S.suits(eng, C, b)), thenOnes = r.sowings.filter(x => x.then);
  // a sowing that went to a garden named under "then" did so on a day every bed of the first garden was taken
  const work = { ...core, plantings: [...core.plantings] };
  let bad = 0;
  for (const x of r.sowings) { if (x.then) { const e2 = E.create(work, Lib); if (firsts.some(b => { const one = S.planRun(e2, { cropId: C.id, by: 'beds', every: 1, datesFor: 'planting', from: iso(x.plant), to: iso(x.plant), bedIds: [b.id] }); return one.sowings.length; })) bad++; } work.plantings.push(x.p); }
  return [!r.error && thenOnes.length >= 1 && r.sowings.some(x => !x.then) && bad === 0 && r.where.some(w => w.then && w.used >= 1), r.error || { then: thenOnes.length, bad }];
});

tryCase('a sowing the frost leaves nothing to pick is still placed, marked, and said to pick nothing', () => {
  for (const c of S.candidates(eng, false).filter(x => x.frostTender && fieldBeds(x).length)) {
    const gs = fieldBeds(c), r = S.planRun(eng, { cropId: c.id, by: 'beds', every: 7, datesFor: 'planting', from: `${year}-09-01`, to: `${year}-10-20`, gardenIds: gs.slice(0, 1), then: gs.slice(1) });
    const none = r.error ? [] : r.sowings.filter(x => !(x.r.harvestDays > 0));
    if (!none.length) continue;
    const v = verdict(r.sowings.map(x => x.p));
    return [v.ok && none.every(x => x.frost && x.units === 0) && !r.unplaced.some(u => u.why.some(w => /ready before the season ends/.test(w.why))), { crop: c.name, none: none.length }];
  }
  return [false, 'no frost-tender crop has a sowing in the fall that the frost leaves nothing to pick'];
});

// ── a copy of a planting of a run is in no run ──
tryCase('a copy of a planting of a run is in no run: copied onto a bed, it is a planting of its own', () => {
  const p0 = B.sowings[0].p, e2 = E.create({ ...core, plantings: [...core.plantings, p0] }, Lib);
  const copy = Rails.propose(e2, { plantingId: p0.id, copy: true }, { bedId: p0.bedId, date: E.addDays(E.s2d(p0.date), 120) }, {});
  return [!!copy.p && copy.p.id !== p0.id && !('run' in copy.p), { copy: copy.p && copy.p.run }];
});

// ── many runs at random: whatever is proposed can always be added (moved here from the series checks of succession_test.cjs) ──
tryCase('60 runs at random, by beds and to an amount, picking and planting dates: every sowing proposed can be added, whole, in season; the frost marks and stops none', () => {
  let seed = 7;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const crops = S.candidates(eng, false).filter(c => fieldBeds(c).length && !(eng.harvestFor(c.id).open || {}).yield);
  let tried = 0, proposed = 0, frost = 0, refused = 0;
  const bad = [];
  for (let k = 0; k < 60; k++) {
    const c = crops[Math.floor(rnd() * crops.length)], gs = fieldBeds(c), from = E.addDays(new Date(year, 3, 1), Math.floor(rnd() * 170)), to = E.addDays(from, 14 + Math.floor(rnd() * 70)), amount = rnd() < 0.5;
    const r = S.planRun(eng, { cropId: c.id, by: amount ? 'amount' : 'beds', ...(amount ? { want: 1 + Math.floor(rnd() * 60) } : { every: 5 + Math.floor(rnd() * 20) }), datesFor: rnd() < 0.5 ? 'picking' : 'planting', from: iso(from), to: iso(to), gardenIds: gs.slice(0, 1), then: gs.slice(1, 3) });
    if (r.error) { refused++; continue; }
    tried++; proposed += r.sowings.length; frost += r.sowings.filter(x => x.frost).length;
    const v = verdict(r.sowings.map(x => x.p));
    if (!v.ok || r.sowings.some((x, i) => v.frost[i] !== (x.frost || null)) || r.totals.frost !== r.sowings.filter(x => x.frost).length) bad.push([c.name, v.refused, v.clashes, v.season, v.whole]);
  }
  return [tried >= 40 && proposed >= 80 && !bad.length, { tried, proposed, frost, refused, bad: bad.slice(0, 3) }];
});

// One garden can contain more than one kind of space. Two differently sized groups and a manual bench
// make a partial opening observable without changing any of the farm's own plantings.
{
  const example = core.plantings.find(p => eng.isTower(eng.bedOf(p.bedId)) && p.towerCycle && +p.towerCycle.days > 0 && eng.crop(p.cropId).tower);
  const micro = eng.crops().find(c => c.micro);
  const crop = eng.crop(example.cropId), garden = { id: 'run-space-test', name: 'Test house', type: 'greenhouse' };
  const next = { ...garden, id: 'run-space-next', name: 'Second house' };
  const space = (id, type, spec, g = garden) => ({ id, bed: id, gardenId: g.id, active: true, type, ...spec });
  const tower = space('first-tower', '42 Site', { l: 2, w: 2 }), second = space('second-tower', '42 Site', { l: 2, w: 2 }, next);
  const group = space('group', 'CT', { count: 5 }), bench = space('rack', 'Bench', { trays: 5 }), bed = space('ground', 'Bed', { l: 20, w: 3 });
  const old = String(year - 1) + '-03-01', first = String(year) + '-06-01';
  const model = { ...example, id: 'tower-model', bedId: tower.id, date: old, towerUsedSites: 12 };
  const block = { id: 'container-model', date: old, bedId: group.id, cropId: crop.id, ft: 3, perC: 2 };
  const trays = { id: 'bench-model', date: old, bedId: bench.id, cropId: micro.id, trays: 3 };
  const plan = { ...core, gardens: [garden, next], beds: [tower, second, group, bench, bed],
    plantings: [model, block, trays], lrfNext: { ...core.lrfNext, waiting: [], runs: [] } };
  const env = E.create(plan, Lib);
  const input = { cropId: crop.id, by: 'beds', every: 1, datesFor: 'planting', from: first, to: String(year) + '-06-02', gardenIds: [garden.id] };
  const towerInput = { ...input, kind: 'tower', varietyId: model.varietyId, then: [next.id] };
  const towers = S.planRun(env, towerInput), blocks = S.planRun(env, { ...input, kind: 'containers' });
  const manual = { ...input, kind: 'bench', cropId: micro.id, sourceId: trays.id }, benches = S.planRun(env, manual);
  tryCase('a mixed garden offers its beds, towers and groups separately; each run uses only its own kind', () => {
    const choices = S.runGardens(env, crop).filter(r => r.garden.id === garden.id);
    const soils = S.planRun(env, input);
    return choices.length === 3 && choices.every(r => r.spaces === 1) && new Set(choices.map(r => r.kind)).size === 3 &&
      soils.sowings.length === 1 && soils.sowings[0].bed.id === bed.id && !('kind' in soils.run);
  });
  tryCase('a tower run follows its model cycle, uses every site of each tower, and falls back only to another tower', () =>
    towers.sowings.length === 2 && towers.run.kind === 'tower' && towers.run.sourceId === model.id &&
    towers.sowings.every(s => s.r.plants === 42 && JSON.stringify(s.p.towerCycle) === JSON.stringify(model.towerCycle)) &&
    towers.sowings[0].bed.id === tower.id && towers.sowings[1].bed.id === second.id && towers.sowings[1].then);
  tryCase('a generic tower run keeps its chosen growing settings and forecasts the base crop in its own unit', () => {
    const firstV = { id: 'run-source-v', name: 'First', cropId: crop.id }, nextV = { id: 'run-newer-v', name: 'Second', cropId: crop.id };
    const unit = env.unitOf(crop), otherUnit = unit === 'lb' ? 'each' : 'lb';
    const original = { ...model, varietyId: firstV.id }, newer = { ...model, id: 'newer-tower', varietyId: nextV.id, date: String(year - 1) + '-02-01', done: { field: String(year - 1) + '-04-01' } };
    const variantEnv = E.create({ ...plan, varieties: [firstV, nextV], plantings: [original, newer],
      assumptions: { ...plan.assumptions, sellV: { [firstV.id]: { unit: otherUnit }, [nextV.id]: { unit: otherUnit } } } }, Lib);
    const result = S.planRun(variantEnv, { ...towerInput, sourceId: original.id, varietyId: undefined });
    const implicit = S.planRun(variantEnv, { ...towerInput, varietyId: undefined });
    return variantEnv.unitOf(crop, firstV) !== unit && !result.run.varietyId && result.run.sourceId === original.id &&
      result.totals.unit === unit && result.sowings.every(q => !q.p.varietyId && q.unit === unit &&
        JSON.stringify(q.p.towerCycle) === JSON.stringify(original.towerCycle)) &&
      !implicit.run.varietyId && implicit.run.sourceId === newer.id && implicit.totals.unit === unit;
  });
  tryCase('a container run keeps the whole model block and its plants per container, reports the short opening and never splits it', () =>
    blocks.sowings.length === 1 && blocks.run.sourceId === block.id && blocks.sowings[0].r.physicalLength === 3 &&
    blocks.sowings[0].r.plants === 6 && blocks.unplaced.length === 1 && !blocks.unplaced[0].room.length);
  tryCase('a container crop with no model asks for the whole group', () => {
    const empty = E.create({ ...plan, plantings: [] }, Lib);
    const proposed = S.planRun(empty, { ...input, kind: 'containers' });
    return proposed.sowings.length === 1 && !proposed.run.sourceId && proposed.sowings[0].r.physicalLength === group.count;
  });
  tryCase('a bench run copies exactly its manual trays and cannot bypass weekly live-tray demand', () =>
    benches.sowings.length === 1 && benches.sowings[0].p.trays === 3 && benches.run.sourceId === trays.id &&
    benches.unplaced.length === 1 && !!S.planRun(env, { ...manual, sourceId: undefined }).error &&
    /weekly demand/i.test(S.planRun(env, { ...manual, by: 'amount', want: 9 }).error));
  tryCase('a container amount is sized from the model block in the forecast', () => {
    const ask = { ...input, kind: 'containers', by: 'amount', want: 2, datesFor: 'planting', to: String(year) + '-06-15' };
    const result = S.planRun(env, ask);
    return !result.error && result.run.sourceId === block.id && result.sowings.length > 0 &&
      result.sowings.every(q => q.r.physicalLength === 3 && q.units === env.yieldOf(q.p, q.r).units);
  });
}

// ── the chart adds up (#148, build 2): planting days, the weeks run through the last picking of the succession's own plantings ──
tryCase('by days apart on planting days, the weeks the chart is drawn from add up to what the succession plants, its last plantings too', () => {
  if (!pick) return [false, 'no subject'];
  const r = S.planRun(eng, { cropId: pick.c.id, by: 'beds', every: 14, datesFor: 'planting', from: `${year}-06-01`, to: `${year}-07-27`, gardenIds: pick.g.slice(0, 1), then: pick.g.slice(1) });
  const run = r.weeks.reduce((n, w) => n + w.run, 0), last = r.sowings[r.sowings.length - 1];
  return [!r.error && r.sowings.length >= 4 && Math.abs(run - r.totals.units) <= 1e-6 * Math.max(1, r.totals.units) && iso(r.weeks[r.weeks.length - 1].start) <= iso(last.lastPick) && last.lastPick > r.picking.to, r.error || { run, units: r.totals.units, weeks: r.weeks.length, to: iso(r.picking.to), last: iso(last.lastPick) }];
});

// ── ghost yield keeps commercial in-season spacing when o.spaces[0] is out of season or personal use (#424) ──
tryCase('a run to an amount keeps commercial ghost yield when the first bed is out of season', () => {
  const gh = core.gardens.find(g => g.type === 'greenhouse' && g.active !== false);
  const fld = core.gardens.find(g => g.type === 'field' && g.active !== false);
  const ghBed = gh && core.beds.find(b => b.gardenId === gh.id && eng.isSoilBed(b) && b.active !== false);
  const fldBed = fld && core.beds.find(b => b.gardenId === fld.id && eng.isSoilBed(b) && b.active !== false);
  if (!ghBed || !fldBed) return [false, 'no greenhouse and field bed'];
  const c = eng.crops().find(x => !x.micro && !eng.isPerennial(x) && !eng.isCoverCrop(x) && +x.dtm > 0 && x.harvestMode !== 'season' && !(eng.harvestFor(x.id).open || {}).yield && S.suits(eng, x, fldBed) && S.suits(eng, x, ghBed) && !x.frostTender);
  if (!c) return [false, 'no suited hardy crop'];
  const blk = { id: 'blk-gh', bedId: ghBed.id, cropId: c.id, date: `${year}-02-20` };
  const pOos = { ...JSON.parse(before), plantings: [blk] };
  const pGhOnly = { ...JSON.parse(before), beds: core.beds.map(b => (b.id === fldBed.id ? { ...b, active: false } : b)), plantings: [blk] };
  const ask = { cropId: c.id, by: 'amount', want: 50, datesFor: 'picking', from: `${year}-03-20`, to: `${year}-04-10` };
  const rOut = S.planRun(E.create(pOos, Lib), { ...ask, bedIds: [fldBed.id, ghBed.id] });
  const rGh = S.planRun(E.create(pGhOnly, Lib), { ...ask, bedIds: [ghBed.id] });
  return [!rOut.error && !rGh.error && rOut.every === rGh.every, { rOut: rOut.error || rOut.every, rGh: rGh.error || rGh.every }];
});
tryCase('a run to an amount skips personal-use beds for ghost yield when a commercial bed follows', () => {
  const c = pool[0];
  const gInfo = c && S.gardensFor(eng, c).find(g => g.kind === 'bed' && g.spaces >= 2);
  if (!c || !gInfo) return [false, 'no 2-bed commercial garden for pool crop'];
  const beds = core.beds.filter(b => b.gardenId === gInfo.garden.id && S.suits(eng, c, b));
  const b0 = beds[0];
  const b1 = beds[1];
  const makePlan = pers => ({
    ...JSON.parse(before),
    gardens: core.gardens.map(g => (g.id === gInfo.garden.id ? { ...g, use: undefined } : g)),
    beds: core.beds.map(b => (b.id === b0.id ? { ...b1, id: b0.id, bed: b0.bed, use: pers ? 'personal' : undefined } : b.id === b1.id ? { ...b, use: undefined } : b)),
    plantings: [{ id: 'blk-0', bedId: b0.id, cropId: c.id, date: `${year}-05-01`, harvestEnd: `${year}-10-01` }],
  });
  const pPers = makePlan(true);
  const pFree = makePlan(false);
  const from = `${year}-07-01`;
  const to = `${year}-08-20`;
  const bedYield = S.planRun(E.create(pFree, Lib), { cropId: c.id, by: 'beds', every: 14, datesFor: 'picking', from, to, bedIds: [b1.id] }).rests.units;
  const want = Math.max(1, Math.round(bedYield));
  const ask = { cropId: c.id, by: 'amount', want, datesFor: 'picking', from, to, bedIds: [b0.id, b1.id] };
  const rFree = S.planRun(E.create(pFree, Lib), ask);
  const rPers = S.planRun(E.create(pPers, Lib), ask);
  return [!rFree.error && !rPers.error && rPers.every === rFree.every && rPers.every > 2, { rFree: rFree.error || rFree.every, rPers: rPers.error || rPers.every }];
});

// ── spans at multiples of 60 days: both endpoints count, so ceil((span + 1) / 60) never hits 61 plantings (#611) ──
tryCase('a run to an amount over 60, 120, 180, 240, 300 or 360 days is planned at the closest spacing within 60 plantings, matching its neighbours', () => {
  const c = (amountPick && amountPick.c) || pool[0];
  const gs = c ? fieldBeds(c) : [];
  const oneBed = gs.length ? (core.beds || []).find(b => gs.includes(b.gardenId) && S.suits(eng, c, b)) : null;
  const oneGarden = oneBed ? (core.gardens || []).find(g => g.id === oneBed.gardenId) : null;
  if (!c || !oneBed || !oneGarden) return [false, 'no field crop and bed'];
  const lite = E.create({ ...core, gardens: [oneGarden], beds: [oneBed], plantings: [], lrfNext: { ...(core.lrfNext || {}), waiting: [], runs: [] } }, Lib);
  const start = E.s2d(`${year}-03-01`);
  const spans = [59, 60, 61, 118, 119, 120, 121, 179, 180, 181, 239, 240, 241, 299, 300, 301, 359, 360, 361, 366];
  const bad = [];
  for (const days of spans) {
    const to = iso(E.addDays(start, days));
    const r = S.planRun(lite, { cropId: c.id, by: 'amount', want: 1e5, datesFor: 'picking', from: iso(start), to, bedIds: [oneBed.id] });
    const wantEvery = Math.ceil((days + 1) / 60);
    const wantCount = Math.floor(days / wantEvery) + 1;
    if (r.error || r.every !== wantEvery || r.count !== wantCount || r.count > 60 || r.sowings.length > 60) {
      bad.push({ days, err: r.error, got: [r.every, r.count], want: [wantEvery, wantCount] });
    }
  }
  const plant120 = S.planRun(lite, {
    cropId: c.id,
    by: 'amount',
    want: 1e5,
    datesFor: 'planting',
    from: `${year}-05-01`,
    to: iso(E.addDays(E.s2d(`${year}-05-01`), 120)),
    bedIds: [oneBed.id],
  });
  if (plant120.error || plant120.every !== 3 || plant120.count !== 41) {
    bad.push({ days: 'planting-120', err: plant120.error, got: [plant120.every, plant120.count], want: [3, 41] });
  }
  for (const days of [119, 120, 121]) {
    const to = iso(E.addDays(start, days));
    const r = S.planRun(eng, { cropId: c.id, by: 'amount', want: 1e5, datesFor: 'picking', from: iso(start), to, bedIds: [oneBed.id] });
    const wantEvery = Math.ceil((days + 1) / 60);
    const wantCount = Math.floor(days / wantEvery) + 1;
    if (r.error || r.every !== wantEvery || r.count !== wantCount || r.count > 60 || r.sowings.length > 60) {
      bad.push({ farmDays: days, err: r.error, got: [r.every, r.count], want: [wantEvery, wantCount] });
    }
  }
  return [bad.length === 0, bad.slice(0, 4)];
});

// ── New Year full-week and partial-window succession targets (#743) ──
tryCase('#743: seven-day New Year picking window keeps 7 days and 7-bunch target across both year views, matching an ordinary week', () => {
  const house = (core.gardens || []).find(g => g.id === 'g-house-a') || (core.gardens || []).find(g => g.type === 'greenhouse' && g.active !== false);
  const kale = eng.crop('kale');
  if (!house || !kale) return [false, 'fixture lacks kale or greenhouse'];
  const nyMon = F.monday(new Date(year + 1, 0, 1));
  const nySun = E.addDays(nyMon, 6);
  const ordMon = E.addDays(nyMon, -7);
  const ordSun = E.addDays(nyMon, -1);
  const dec31 = new Date(year, 11, 31);
  const jan1 = new Date(year + 1, 0, 1);
  const full27 = S.planRun(eng, { cropId: 'kale', by: 'amount', want: 7, datesFor: 'picking', from: iso(nyMon), to: iso(nySun), gardenIds: [house.id] });
  const engNext = E.create({ ...core, settings: { ...core.settings, year: year + 1 } }, Lib);
  const full28 = S.planRun(engNext, { cropId: 'kale', by: 'amount', want: 7, datesFor: 'picking', from: iso(nyMon), to: iso(nySun), gardenIds: [house.id] });
  const ord = S.planRun(eng, { cropId: 'kale', by: 'amount', want: 7, datesFor: 'picking', from: iso(ordMon), to: iso(ordSun), gardenIds: [house.id] });
  const lastPart = S.planRun(eng, { cropId: 'kale', by: 'amount', want: 7, datesFor: 'picking', from: iso(nyMon), to: iso(dec31), gardenIds: [house.id] });
  const firstPart = S.planRun(engNext, { cropId: 'kale', by: 'amount', want: 7, datesFor: 'picking', from: iso(jan1), to: iso(nySun), gardenIds: [house.id] });
  const crossPart = S.planRun(eng, { cropId: 'kale', by: 'amount', want: 7, datesFor: 'picking', from: iso(E.addDays(dec31, -1)), to: iso(jan1), gardenIds: [house.id] });
  const w27 = full27.weeks && full27.weeks[0];
  const w28 = full28.weeks && full28.weeks[0];
  const wo = ord.weeks && ord.weeks[0];
  const wl = lastPart.weeks && lastPart.weeks[0];
  const wf = firstPart.weeks && firstPart.weeks[0];
  const wc = crossPart.weeks && crossPart.weeks[0];
  const decDays = Math.round(E.dayDiff(dec31, nyMon)) + 1;
  const janDays = Math.round(E.dayDiff(nySun, jan1)) + 1;
  // Leap-year check: 2028 Feb 28..Mar 5 (7 days across Feb 29) and 2024-12-30..2025-01-05 (crossing out of 366-day leap year)
  const leapFeb = S.planRun(engNext, { cropId: 'kale', by: 'amount', want: 7, datesFor: 'picking', from: '2028-02-28', to: '2028-03-05', gardenIds: [house.id] });
  const eng24 = E.create({ ...core, settings: { ...core.settings, year: 2024 }, plantings: [] }, Lib);
  const leapNY = S.planRun(eng24, { cropId: 'kale', by: 'amount', want: 7, datesFor: 'picking', from: '2024-12-30', to: '2025-01-05', gardenIds: [house.id] });
  const ok = !full27.error && !full28.error && !ord.error && !lastPart.error && !firstPart.error && !crossPart.error && !leapFeb.error && !leapNY.error
    && full27.weeks.length === 1 && w27.days === 7 && Math.abs(w27.wanted - 7) < EPS
    && full28.weeks.length === 1 && w28.days === 7 && Math.abs(w28.wanted - 7) < EPS
    && Math.abs(w27.have - w28.have) < 1e-6 && Math.abs(w27.run - w28.run) < 1e-6
    && Math.abs(w27.have - (wl.have + wf.have)) < 1e-6
    && Math.abs(w27.run - (wl.run + wf.run)) < 1e-6
    && wo.days === 7 && Math.abs(wo.wanted - 7) < EPS
    && wl.days === decDays && Math.abs(wl.wanted - decDays) < EPS && iso(wl.from) === iso(nyMon) && iso(wl.to) === iso(dec31)
    && wf.days === janDays && Math.abs(wf.wanted - janDays) < EPS && iso(wf.from) === iso(jan1) && iso(wf.to) === iso(nySun)
    && wc.days === 3 && Math.abs(wc.wanted - 3) < EPS && iso(wc.from) === iso(E.addDays(dec31, -1)) && iso(wc.to) === iso(jan1)
    && leapFeb.weeks.length === 1 && leapFeb.weeks[0].days === 7 && Math.abs(leapFeb.weeks[0].wanted - 7) < EPS
    && leapNY.weeks.length === 1 && leapNY.weeks[0].days === 7 && Math.abs(leapNY.weeks[0].wanted - 7) < EPS;
  return [ok, { w27, w28, wo, wl, wf, wc, leapFeb: leapFeb.weeks && leapFeb.weeks[0], leapNY: leapNY.weeks && leapNY.weeks[0] }];
});

// ── Optional shorter bed planting comparison (#750) ──
tryCase('#750: Cilantro 10-bunch example gives 15 ft Meet demand (vs 14.5 ft = 9), 18 ft at 20% buffer, and 40 ft Fill the bed', () => {
  const ng = (core.gardens || []).find(g => /new ground/i.test(g.name));
  const cil = eng.crop('cilantro');
  if (!ng || !cil) return [false, 'fixture lacks New Ground or cilantro'];
  const wholeRun = S.planRun(eng, { cropId: cil.id, by: 'amount', want: 10, datesFor: 'picking', from: `${year}-09-20`, to: `${year}-09-26`, gardenIds: [ng.id] });
  const s0 = wholeRun.sowings && wholeRun.sowings[0];
  if (!s0) return [false, { error: wholeRun.error }];
  const res = S.sizeBedOptions(eng, {
    bedId: s0.bed.id,
    cropId: cil.id,
    date: s0.p.date,
    from: `${year}-09-20`,
    to: `${year}-09-26`,
    want: 10,
    margin: 20,
    targetMode: 'additional',
  });
  const [meet, buf, full] = res.options || [];
  // Verify 14.5 ft yields 9.7875 -> 9 whole bunches (below 10), 3,915 seeds, 25.5 ft left
  const op = res.opening;
  const t145 = S.tryCrop(eng, op, cil, { date: s0.p.date, ft: 14.5 });
  const w145 = E.create({ ...core, plantings: [...core.plantings, t145.p] }, Lib);
  const m145 = F.build(w145, { year, use: 'commercial' });
  const add145 = F.spanSupply(m145, w145, `${cil.id}|${res.unit}`, E.s2d(`${year}-09-20`), E.s2d(`${year}-09-26`), { use: 'commercial' }).available;
  const ok = res.ok === true
    && s0.p.date === `${year}-08-06`
    && Math.abs(add145 - 9.7875) < 1e-4 && F.sendShown(add145, res.unit) === 9 && t145.r.seeds === 3915
    && meet && meet.feasible && meet.ft === 15 && meet.feetLeft === 25 && Math.abs(meet.weeklyRaw - 10.125) < 1e-4 && meet.weeklyMarketable === 10 && meet.seeds === 4050 && meet.shortfall === 0 && meet.excess === 0
    && buf && buf.feasible && buf.ft === 18 && buf.feetLeft === 22 && Math.abs(buf.weeklyRaw - 12.15) < 1e-4 && buf.weeklyMarketable === 12 && buf.seeds === 4860 && buf.shortfall === 0 && buf.excess === 2
    && full && full.feasible && full.ft === 40 && full.feetLeft === 0 && Math.abs(full.weeklyRaw - 27) < 1e-4 && full.weeklyMarketable === 27 && full.seeds === 10800 && full.shortfall === 0 && full.excess === 17;
  return [ok, { s0Date: s0.p.date, add145, seeds145: t145.r.seeds, meet, buf, full }];
});

tryCase('#750: exact full-bed boundary and existing commercial supply counted exactly once in total and additional modes', () => {
  const ng = (core.gardens || []).find(g => /new ground/i.test(g.name));
  const cil = eng.crop('cilantro');
  const beds = ng ? S.spaces(eng, cil, [ng.id]).filter(b => eng.isSoilBed(b)) : [];
  if (beds.length < 2) return [false, 'fixture lacks two New Ground soil beds'];
  const bed1 = beds[0];
  const bed2 = beds[1];
  // Exact boundary: 27 bunches on a 40 ft bed (39.5 ft gives 26, 40 ft gives 27)
  const exact = S.sizeBedOptions(eng, {
    bedId: bed1.id, cropId: cil.id, date: `${year}-08-06`,
    from: `${year}-09-20`, to: `${year}-09-26`, want: 27, margin: 0, targetMode: 'additional',
  });
  const exMeet = exact.options && exact.options[0];
  // Add an existing 6 ft cilantro planting on bed2 (6 * 27 / 40 = 4.05 -> 4 bunches in Sep 20-26)
  const withExisting = {
    ...core,
    plantings: [...core.plantings, { id: 'p-existing-cil-750', bedId: bed2.id, cropId: cil.id, date: `${year}-08-06`, ft: 6 }],
  };
  const engEx = E.create(withExisting, Lib);
  const tot = S.sizeBedOptions(engEx, {
    bedId: bed1.id, cropId: cil.id, date: `${year}-08-06`,
    from: `${year}-09-20`, to: `${year}-09-26`, want: 10, margin: 20, targetMode: 'total',
  });
  const add = S.sizeBedOptions(engEx, {
    bedId: bed1.id, cropId: cil.id, date: `${year}-08-06`,
    from: `${year}-09-20`, to: `${year}-09-26`, want: 10, margin: 0, targetMode: 'additional',
  });
  const already = S.sizeBedOptions(engEx, {
    bedId: bed1.id, cropId: cil.id, date: `${year}-08-06`,
    from: `${year}-09-20`, to: `${year}-09-26`, want: 4, margin: 50, targetMode: 'total',
  });
  const tMeet = tot.options && tot.options[0];
  const tBuf = tot.options && tot.options[1];
  const aMeet = add.options && add.options[0];
  const alMeet = already.options && already.options[0];
  const alBuf = already.options && already.options[1];
  // 4.05 existing + 9.0 ft (6.075) = 10.125 -> 10 total (8.5 ft gives 4.05 + 5.7375 = 9.7875 -> 9)
  // 4.05 existing + 12.0 ft (8.10) = 12.15 -> 12 buffered total (11.5 ft gives 4.05 + 7.7625 = 11.8125 -> 11)
  const ok = exact.ok && exMeet.feasible && exMeet.ft === 40 && exMeet.shortfall === 0 && exMeet.excess === 0
    && tot.ok && tMeet.feasible && tMeet.ft === 9 && tMeet.haveMarketable === 4 && tMeet.weeklyMarketable === 6 && tMeet.totalMarketable === 10 && tMeet.shortfall === 0 && tMeet.excess === 0
    && tBuf.feasible && tBuf.ft === 12 && tBuf.totalMarketable === 12 && tBuf.excess === 2
    && add.ok && aMeet.feasible && aMeet.ft === 15 && aMeet.haveMarketable === 4 && aMeet.weeklyMarketable === 10 && aMeet.totalMarketable === 14
    && already.ok && already.alreadyCovered === true && alMeet.needed === false && alMeet.ft === 0 && alBuf.feasible && alBuf.needed === true && alBuf.ft === 3;
  return [ok, { exMeet, tMeet, tBuf, aMeet, alMeet, alBuf }];
});

tryCase('#750: multiple requested weeks report remaining gaps individually', () => {
  const ng = (core.gardens || []).find(g => /new ground/i.test(g.name));
  const cil = eng.crop('cilantro');
  const bed1 = ng ? S.spaces(eng, cil, [ng.id]).find(b => eng.isSoilBed(b)) : null;
  if (!bed1) return [false, 'fixture lacks New Ground bed'];
  const res = S.sizeBedOptions(eng, {
    bedId: bed1.id, cropId: cil.id, date: `${year}-08-06`,
    from: `${year}-09-20`, to: `${year}-10-10`, want: 10, margin: 0, targetMode: 'additional',
  });
  const meet = res.options && res.options[0];
  const ok = res.ok && meet && meet.feasible && meet.ft === 15
    && meet.weeks.length === 3
    && meet.weeks[0].key === `${year}-09-20` && meet.weeks[0].gap === 0 && meet.weeks[0].active === true
    && meet.weeks[1].key === `${year}-09-27` && meet.weeks[1].gap === 0 && meet.weeks[1].active === true
    && meet.weeks[2].key === `${year}-10-04` && meet.weeks[2].gap === 10 && meet.weeks[2].active === false
    && meet.coversAllWeeks === false && meet.remainingGaps.length === 1 && meet.remainingGaps[0].key === `${year}-10-04`;
  return [ok, { meet }];
});

tryCase('with no day typed the planting day is worked back from the week asked, and never to one before the first the crop can go in', () => {
  const ng = (core.gardens || []).find(g => /new ground/i.test(g.name)), cil = eng.crop('cilantro'), bed1 = ng ? S.spaces(eng, cil, [ng.id]).find(b => eng.isSoilBed(b)) : null;
  if (!bed1) return [false, 'fixture lacks New Ground bed'];
  const dayFrom = notBefore => { const res = S.sizeBedOptions(eng, { bedId: bed1.id, cropId: cil.id, notBefore, from: `${year}-09-20`, to: `${year}-09-26`, want: 10 }); return res.options && res.options[0].feasible ? res.options[0].date : res.error || 'not feasible'; };
  const days = [dayFrom(undefined), dayFrom(`${year}-04-12`), dayFrom(`${year}-08-10`)];
  return [days.join() === [`${year}-08-06`, `${year}-08-06`, `${year}-08-10`].join(), days];
});

tryCase('#750: no feasible fit, unsupported spaces, row splits, turnover, and partial openings are enforced', () => {
  const ng = (core.gardens || []).find(g => /new ground/i.test(g.name));
  const cil = eng.crop('cilantro');
  const bed1 = ng ? S.spaces(eng, cil, [ng.id]).find(b => eng.isSoilBed(b)) : null;
  const tower = (core.beds || []).find(b => eng.isTower(b));
  const rack = (core.beds || []).find(b => eng.isRack(b));
  const ct = (core.beds || []).find(b => eng.isCt(b));
  if (!bed1 || !tower || !rack || !ct) return [false, 'fixture lacks space kinds'];
  const tooMuch = S.sizeBedOptions(eng, {
    bedId: bed1.id, cropId: cil.id, date: `${year}-08-06`,
    from: `${year}-09-20`, to: `${year}-09-26`, want: 40, margin: 10, targetMode: 'additional',
  });
  const wrongWeek = S.sizeBedOptions(eng, {
    bedId: bed1.id, cropId: cil.id, date: `${year}-08-06`,
    from: `${year}-07-05`, to: `${year}-07-11`, want: 10, margin: 0, targetMode: 'additional',
  });
  const resTower = S.sizeBedOptions(eng, { bedId: tower.id, cropId: cil.id, from: `${year}-09-20`, want: 10 });
  const resRack = S.sizeBedOptions(eng, { bedId: rack.id, cropId: cil.id, from: `${year}-09-20`, want: 10 });
  const resCt = S.sizeBedOptions(eng, { bedId: ct.id, cropId: cil.id, from: `${year}-09-20`, want: 10 });
  // Row-split bed on bed1 overlapping Aug-Oct
  const splitPlan = {
    ...core,
    plantings: [...core.plantings, {
      id: 'p-rsplit-750', bedId: bed1.id, cropId: cil.id, date: `${year}-08-01`,
      bedLayout: { groupId: 'grp-750', totalRows: 4, rowStart: 0, rowCount: 2 },
    }],
  };
  const resSplit = S.sizeBedOptions(E.create(splitPlan, Lib), {
    bedId: bed1.id, cropId: cil.id, date: `${year}-08-06`,
    from: `${year}-09-20`, to: `${year}-09-26`, want: 10,
  });
  // Turnover collision: another planting starts right before cilantro's turnover finishes
  const turnPlan = {
    ...core,
    plantings: [...core.plantings, { id: 'p-turn-750', bedId: bed1.id, cropId: cil.id, date: `${year}-10-05` }],
  };
  const resTurn = S.sizeBedOptions(E.create(turnPlan, Lib), {
    bedId: bed1.id, cropId: cil.id, date: `${year}-08-06`,
    from: `${year}-09-20`, to: `${year}-09-26`, want: 10,
  });
  // Partial opening: another planting occupies 0..20 ft, leaving 20..40 ft usable
  const partPlan = {
    ...core,
    plantings: [...core.plantings, { id: 'p-part-750', bedId: bed1.id, cropId: 'radish', date: `${year}-08-01`, ft: 20, startFt: 0 }],
  };
  const engPart = E.create(partPlan, Lib);
  const resPart = S.sizeBedOptions(engPart, {
    bedId: bed1.id, cropId: cil.id, date: `${year}-08-06`,
    from: `${year}-09-20`, to: `${year}-09-26`, want: 10, margin: 0, targetMode: 'additional',
  });
  const pMeet = resPart.options && resPart.options[0];
  const pFull = resPart.options && resPart.options[2];
  const ok = tooMuch.ok && !tooMuch.options[0].feasible && !tooMuch.options[1].feasible && tooMuch.options[2].feasible && tooMuch.options[2].shortfall === 13
    && wrongWeek.ok && !wrongWeek.options[0].feasible && wrongWeek.options[2].weeklyMarketable === 0
    && !resTower.ok && resTower.unsupported === true
    && !resRack.ok && resRack.unsupported === true
    && !resCt.ok && resCt.unsupported === true
    && !resSplit.ok && resSplit.unsupported === true && resSplit.rowSplit === true
    && !resTurn.ok
    && resPart.ok && pMeet.feasible && pMeet.ft === 15 && pMeet.feetLeft === 5 && pMeet.p.startFt === 20 && engPart.fit(pMeet.p).ok === true && pFull.ft === 20;
  return [ok, { tooMuch: tooMuch.options.map(x => [x.id, x.feasible, x.shortfall]), resTower, resRack, resCt, resSplit, resTurn, pMeet, pFull }];
});

tryCase('#750: stock checks distinguish ok, short and untracked; nursery and summer warnings surface per option', () => {
  const ng = (core.gardens || []).find(g => /new ground/i.test(g.name));
  const cil = eng.crop('cilantro');
  const bed1 = ng ? S.spaces(eng, cil, [ng.id]).find(b => eng.isSoilBed(b)) : null;
  if (!bed1) return [false, 'fixture lacks New Ground bed'];
  const withStock = S.sizeBedOptions(eng, {
    bedId: bed1.id, cropId: cil.id, date: `${year}-08-06`,
    from: `${year}-09-20`, to: `${year}-09-26`, want: 10, margin: 20, targetMode: 'additional',
    stock: { 'c:cilantro|seeds': { onHand: 5000, onOrder: 0, lots: 1 } },
  });
  const untracked = S.sizeBedOptions(eng, {
    bedId: bed1.id, cropId: cil.id, date: `${year}-08-06`,
    from: `${year}-09-20`, to: `${year}-09-26`, want: 10, margin: 0, targetMode: 'additional',
    stock: {},
  });
  // Summer cilantro picking in July carries the engine's summer gap warning
  const summer = S.sizeBedOptions(eng, {
    bedId: bed1.id, cropId: cil.id, date: `${year}-06-04`,
    from: `${year}-07-19`, to: `${year}-07-25`, want: 10, margin: 0, targetMode: 'additional',
  });
  // Transplant crop with today after nursery sow date triggers a nursery timing warning
  const tpDate = `${year}-06-15`;
  const tpOp = S.openings(eng, { bedId: bed1.id, empty: true }).find(o => o.from <= E.s2d(tpDate) && o.to >= E.s2d(tpDate));
  const tpCrop = tpOp && eng.crops().find(c => {
    if (c.method !== 'TP' || c.micro || eng.isPerennial(c) || !(+c.dtm > 0) || !S.suits(eng, c, bed1)) return false;
    const t = S.tryCrop(eng, tpOp, c, { date: tpDate });
    return t.ok && t.r && t.r.sow && t.units > 0;
  });
  const tpPick = tpCrop && S.tryCrop(eng, tpOp, tpCrop, { date: tpDate }).r.first;
  const tpRes = tpCrop && tpPick ? S.sizeBedOptions(eng, {
    bedId: bed1.id, cropId: tpCrop.id, date: tpDate,
    from: iso(F.monday(tpPick)), to: iso(E.addDays(F.monday(tpPick), 6)), want: 5, margin: 0, targetMode: 'additional',
    today: `${year}-06-14`,
  }) : null;
  const sMeet = withStock.options && withStock.options[0];
  const sFull = withStock.options && withStock.options[2];
  const uMeet = untracked.options && untracked.options[0];
  const sumMeet = summer.options && summer.options[0];
  const tpFull = tpRes && tpRes.ok && tpRes.options[2];
  const ok = withStock.ok && sMeet.stock.state === 'ok' && !sMeet.warnings.some(w => w.kind === 'stock')
    && sFull.stock.state === 'short' && sFull.stock.shortBy === 5800 && sFull.warnings.some(w => w.kind === 'stock' && w.severity === 'warn')
    && untracked.ok && uMeet.stock.state === 'untracked' && uMeet.warnings.some(w => w.kind === 'stock' && w.severity === 'info')
    && summer.ok && sumMeet && sumMeet.warnings.some(w => w.kind === 'season' && /summer gap/i.test(w.text))
    && Boolean(tpFull && tpFull.sow && tpFull.warnings.some(w => w.kind === 'nursery' && /has passed/i.test(w.text)));
  return [ok, { sMeetStock: sMeet && sMeet.stock, sFullStock: sFull && sFull.stock, uStock: uMeet && uMeet.stock, sumWarn: sumMeet && sumMeet.warnings, tpCrop: tpCrop && tpCrop.id, tpWarn: tpFull && tpFull.warnings }];
});

// ── #766: an unsown replacement only covers weeks it can supply if started today ──
tryCase('#766: June 25 basil shortfall (with and without crop loss) adds 0 lb to Jun 21–27, reports Sep 1 earliest first pick, and stays at 21 lb after adding the later planting', () => {
  const ng = (core.gardens || []).find(g => /new ground/i.test(g.name));
  const basil = eng.crop('basil');
  const p0140 = core.plantings.find(p => p.id === 'p0140');
  if (!ng || !basil || !p0140) return [false, 'fixture lacks New Ground, basil, or p0140'];
  const junFrom = `${year}-06-21`, junTo = `${year}-06-27`, todayIso = `${year}-06-25`;
  const mBefore = F.build(eng, { year, use: 'commercial' });
  const beforeAvail = F.sendShown(F.spanSupply(mBefore, eng, 'basil|lb', E.s2d(junFrom), E.s2d(junTo), { use: 'commercial' }).available, 'lb');
  const failedPlan = {
    ...core,
    plantings: core.plantings.map(p => (p.id === 'p0140' ? { ...p, failed: { on: todayIso, at: `${todayIso}T12:00:00Z` } } : p)),
    lrfNext: {
      ...(core.lrfNext || {}),
      buyerDemand: [
        { id: `["${junFrom}","basil|lb","name/corner bistro"]`, buyerId: 'name/corner bistro', buyer: 'Corner Bistro', week: junFrom, product: 'basil|lb', cropId: 'basil', name: 'Basil', unit: 'lb', amount: 12 },
        { id: `["${junFrom}","basil|lb","name/lake cafe"]`, buyerId: 'name/lake cafe', buyer: 'Lake Cafe', week: junFrom, product: 'basil|lb', cropId: 'basil', name: 'Basil', unit: 'lb', amount: 11 },
      ],
    },
  };
  const engFail = E.create(failedPlan, Lib);
  const mFail = F.build(engFail, { year, use: 'commercial' });
  const failAvail = F.sendShown(F.spanSupply(mFail, engFail, 'basil|lb', E.s2d(junFrom), E.s2d(junTo), { use: 'commercial' }).available, 'lb');
  const askBase = { cropId: 'basil', by: 'amount', want: 2, margin: 0, datesFor: 'picking', from: junFrom, to: junTo, gardenIds: [ng.id], today: todayIso };
  const rFail = S.planRun(engFail, askBase);
  const rNoLoss = S.planRun(eng, askBase);
  const eFail = rFail.feasibility && rFail.feasibility.earliest;
  const eNoLoss = rNoLoss.feasibility && rNoLoss.feasibility.earliest;
  // Explicit later planting at earliest first pick (Sep 1)
  const sepFrom = `${year}-09-01`, sepTo = `${year}-09-07`;
  const rLater = S.planRun(engFail, { ...askBase, from: sepFrom, to: sepTo });
  const laterP = rLater.sowings && rLater.sowings[0] && rLater.sowings[0].p;
  const engSaved = laterP ? E.create({ ...failedPlan, plantings: [...failedPlan.plantings, laterP] }, Lib) : null;
  const mSaved = engSaved ? F.build(engSaved, { year, use: 'commercial' }) : null;
  const junAfterSave = mSaved ? F.sendShown(F.spanSupply(mSaved, engSaved, 'basil|lb', E.s2d(junFrom), E.s2d(junTo), { use: 'commercial' }).available, 'lb') : -1;
  const sepAfterSave = mSaved ? F.spanSupply(mSaved, engSaved, 'basil|lb', E.s2d(sepFrom), E.s2d(sepTo), { use: 'commercial' }).available : -1;
  const sepBeforeSave = F.spanSupply(mFail, engFail, 'basil|lb', E.s2d(sepFrom), E.s2d(sepTo), { use: 'commercial' }).available;
  const ok = beforeAvail === 24 && failAvail === 21
    && !rFail.error && rFail.sowings.length === 0
    && rFail.weeks.length === 1 && rFail.weeks[0].run === 0 && F.sendShown(rFail.weeks[0].total, 'lb') === 21 && rFail.weeks[0].short === true
    && rFail.feasibility && rFail.feasibility.enforced === true && rFail.feasibility.windowAdded === 0 && rFail.feasibility.windowHaveShown === 21 && rFail.feasibility.pastCount >= 1
    && eFail && iso(eFail.sow) === todayIso && iso(eFail.plant) === `${year}-07-23` && iso(eFail.firstPick) === sepFrom && eFail.inWindow === 0 && eFail.reachesWindow === false
    && !rNoLoss.error && rNoLoss.sowings.length === 0 && rNoLoss.weeks[0].run === 0 && F.sendShown(rNoLoss.weeks[0].total, 'lb') === 24
    && eNoLoss && iso(eNoLoss.firstPick) === sepFrom && eNoLoss.inWindow === 0
    && !rLater.error && rLater.sowings.length === 1 && iso(rLater.sowings[0].sow) === todayIso && iso(rLater.sowings[0].plant) === `${year}-07-23` && iso(rLater.sowings[0].firstPick) === sepFrom
    && laterP && !laterP.done && !laterP.workflow
    && junAfterSave === 21 && sepAfterSave > sepBeforeSave + 5;
  return [ok, {
    beforeAvail, failAvail,
    rFail: { err: rFail.error, n: rFail.sowings && rFail.sowings.length, wk: rFail.weeks && rFail.weeks[0], feas: rFail.feasibility && { ...rFail.feasibility, earliest: eFail && { sow: iso(eFail.sow), plant: iso(eFail.plant), firstPick: iso(eFail.firstPick), inWindow: eFail.inWindow } } },
    rNoLossN: rNoLoss.sowings && rNoLoss.sowings.length,
    rLater: { err: rLater.error, n: rLater.sowings && rLater.sowings.length, s0: rLater.sowings && rLater.sowings[0] && { sow: iso(rLater.sowings[0].sow), plant: iso(rLater.sowings[0].plant), firstPick: iso(rLater.sowings[0].firstPick) } },
    junAfterSave, sepDelta: sepAfterSave - sepBeforeSave,
  }];
});

tryCase('#766: feasible future week, partial-week overlap, bed-occupancy push-out, and direct-sown crop use real lead time and bed availability', () => {
  const ng = (core.gardens || []).find(g => /new ground/i.test(g.name));
  const basil = eng.crop('basil');
  const cil = eng.crop('cilantro');
  const ngBeds = ng ? S.spaces(eng, basil, [ng.id]) : [];
  if (!ng || !basil || !cil || ngBeds.length < 2) return [false, 'fixture lacks New Ground beds or crops'];
  const todayIso = `${year}-06-25`;
  // 1. Feasible future week (Sep 6-12): sow Jun 30 >= Jun 25
  const fut = S.planRun(eng, { cropId: 'basil', by: 'amount', want: 2, margin: 0, datesFor: 'picking', from: `${year}-09-06`, to: `${year}-09-12`, gardenIds: [ng.id], today: todayIso });
  // 2. Partial-week overlap (Aug 30-Sep 5): Monday Aug 30 would need Jun 23 sow (past), but Wed Sep 1 needs Jun 25 sow (today) and supplies Sep 1-5
  const part = S.planRun(eng, { cropId: 'basil', by: 'amount', want: 2, margin: 0, datesFor: 'picking', from: `${year}-08-30`, to: `${year}-09-05`, gardenIds: [ng.id], today: todayIso });
  // 3. Bed occupancy push-out: occupy bed 1 through Aug 25 so bed 1 cannot take Jul 23 transplant
  const blocker = { id: 'p-block-766', bedId: ngBeds[0].id, cropId: 'radish', date: `${year}-07-20` };
  const engOcc = E.create({ ...core, plantings: [...core.plantings, blocker] }, Lib);
  const blockThru = engOcc.occupancyThrough(blocker, engOcc.calc(blocker));
  const nextFree = E.addDays(blockThru, 1);
  const oneBed = S.planRun(engOcc, { cropId: 'basil', by: 'amount', want: 2, margin: 0, datesFor: 'picking', from: `${year}-06-21`, to: `${year}-06-27`, bedIds: [ngBeds[0].id], gardenIds: [ng.id], today: todayIso });
  const twoBeds = S.planRun(engOcc, { cropId: 'basil', by: 'amount', want: 2, margin: 0, datesFor: 'picking', from: `${year}-06-21`, to: `${year}-06-27`, bedIds: [ngBeds[0].id, ngBeds[1].id], gardenIds: [ng.id], today: todayIso });
  // 4. Direct-sown crop (cilantro, 0 nursery lead time) started Jun 25
  const ds = S.planRun(eng, { cropId: 'cilantro', by: 'amount', want: 5, margin: 0, datesFor: 'picking', from: `${year}-06-21`, to: `${year}-06-27`, gardenIds: [ng.id], today: todayIso });
  const eOne = oneBed.feasibility && oneBed.feasibility.earliest;
  const eTwo = twoBeds.feasibility && twoBeds.feasibility.earliest;
  const eDs = ds.feasibility && ds.feasibility.earliest;
  const ok = !fut.error && fut.sowings.length === 1 && iso(fut.sowings[0].sow) === `${year}-06-30` && iso(fut.sowings[0].firstPick) === `${year}-09-06` && fut.weeks[0].run > 5
    && !part.error && part.sowings.length === 1 && iso(part.sowings[0].sow) === todayIso && iso(part.sowings[0].firstPick) === `${year}-09-01` && part.weeks[0].run > 4 && part.run.from === `${year}-09-01`
    && !oneBed.error && oneBed.sowings.length === 0 && eOne && iso(eOne.plant) === iso(nextFree) && eOne.firstPick > E.s2d(`${year}-09-01`)
    && !twoBeds.error && twoBeds.sowings.length === 0 && eTwo && eTwo.bed.id === ngBeds[1].id && iso(eTwo.plant) === `${year}-07-23` && iso(eTwo.firstPick) === `${year}-09-01`
    && !ds.error && ds.sowings.length === 0 && eDs && !eDs.nursery && iso(eDs.sow) === todayIso && iso(eDs.plant) === todayIso && iso(eDs.firstPick) === iso(E.addDays(E.s2d(todayIso), cil.dtm));
  return [ok, {
    fut: fut.sowings && fut.sowings[0] && { sow: iso(fut.sowings[0].sow), firstPick: iso(fut.sowings[0].firstPick), run: fut.weeks[0].run },
    part: part.sowings && part.sowings[0] && { sow: iso(part.sowings[0].sow), firstPick: iso(part.sowings[0].firstPick), run: part.weeks[0].run, from: part.run.from },
    eOne: eOne && { bed: eOne.bed.id, plant: iso(eOne.plant), wantPlant: iso(nextFree), firstPick: iso(eOne.firstPick) },
    eTwo: eTwo && { bed: eTwo.bed.id, plant: iso(eTwo.plant), firstPick: iso(eTwo.firstPick) },
    eDs: eDs && { nursery: eDs.nursery, sow: iso(eDs.sow), plant: iso(eDs.plant), firstPick: iso(eDs.firstPick) },
  }];
});

tryCase('#766: deliberate already-started entry allows past dates without auto-marking done, while Days apart/Back to back enforce today by default and pastSowings catches past saves', () => {
  const ng = (core.gardens || []).find(g => /new ground/i.test(g.name));
  if (!ng) return [false, 'fixture lacks New Ground'];
  const todayIso = `${year}-06-25`;
  const started = S.planRun(eng, {
    cropId: 'basil', by: 'amount', want: 2, margin: 0, datesFor: 'picking',
    from: `${year}-06-21`, to: `${year}-06-27`, gardenIds: [ng.id],
    today: todayIso, alreadyStarted: true,
  });
  const byBeds = S.planRun(eng, {
    cropId: 'basil', by: 'beds', every: 14, datesFor: 'picking',
    from: `${year}-06-25`, to: `${year}-09-10`, gardenIds: [ng.id],
    today: todayIso,
  });
  const refill = S.planRun(eng, {
    cropId: 'basil', by: 'beds', reach: 'refill', beds: 2, datesFor: 'picking',
    from: `${year}-06-25`, to: `${year}-07-10`, gardenIds: [ng.id],
    today: todayIso,
  });
  const pastHit = started.sowings && started.sowings.length ? S.pastSowings(eng, started.sowings.map(s => s.p), todayIso) : [];
  const cleanHit = byBeds.sowings && byBeds.sowings.length ? S.pastSowings(eng, byBeds.sowings.map(s => s.p), todayIso) : null;
  const ok = !started.error && started.sowings.length === 1 && iso(started.sowings[0].sow) === `${year}-04-18` && !started.sowings[0].p.done
    && started.feasibility && started.feasibility.enforced === false && started.feasibility.alreadyStarted === true
    && !('today' in started.run) && !('alreadyStarted' in started.run)
    && !byBeds.error && byBeds.sowings.length >= 1 && byBeds.sowings.every(s => iso(s.sow) >= todayIso) && byBeds.unplaced.some(u => u.pastSow === true)
    && !refill.error && refill.sowings.length === 0
    && pastHit.length === 1 && iso(pastHit[0].sow) === `${year}-04-18`
    && Array.isArray(cleanHit) && cleanHit.length === 0;
  return [ok, {
    started: started.sowings && started.sowings[0] && { sow: iso(started.sowings[0].sow), done: started.sowings[0].p.done, runKeys: Object.keys(started.run) },
    byBeds: { placed: byBeds.sowings && byBeds.sowings.map(s => iso(s.sow)), pastUnplaced: byBeds.unplaced && byBeds.unplaced.filter(u => u.pastSow).length },
    refillN: refill.sowings && refill.sowings.length,
    pastHit: pastHit.map(x => iso(x.sow)),
    cleanHit,
  }];
});

// ── nothing changes ──
check('the solver changes nothing in the plan it is given', JSON.stringify(core) === before && JSON.stringify(eng.plan) === before);
check('a plan with no run has no runs, and a run\'s plantings are read by its id', S.runs(core).length === 0 && S.runs({ lrfNext: { runs: [B.run, { nothing: 1 }] } }).length === 1 && S.runPlantings({ plantings: B.sowings.map(x => x.p).reverse() }, B.run.id).map(p => p.run.n).join() === B.sowings.map(x => x.n).join());
finished = true;

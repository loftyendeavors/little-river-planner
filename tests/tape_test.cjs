'use strict';
// H0: water and feed set-up (issue #136). The arithmetic of drip tape, a planting's lines and the ledger by bed, without a browser,
// on a made-up tunnel added to the made-up farm. usage: node tape_test.cjs <app-dir> <plan.json>
process.env.TZ = 'America/New_York';
const fs = require('node:fs'), path = require('node:path');
const [appDir, planFile] = process.argv.slice(2);
const E = require(path.join(appDir, 'js/engine.js')), Lib = require(path.join(appDir, 'js/library.js')), IO = require(path.join(appDir, 'js/planio.js'));
const W = require(path.join(appDir, 'js/waterfeed.js')), M = require(path.join(appDir, 'js/merge.js'));
const SH = require('./plan_shape.cjs');
const results = [], failed = [];
let finished = false;
process.on('exit', () => { if (!finished) failed.push('the check ran to its end'); console.log(JSON.stringify({ passed: results.filter(x => x).length, of: results.length + (finished ? 0 : 1), failed })); });
const check = (name, fn) => { let ok = false, why = ''; try { ok = fn() !== false; } catch (error) { why = error.message; } results.push(ok); console.log((ok ? 'ok ' : 'FAIL ') + name + (why ? ' · ' + why : '')); if (!ok) failed.push(name); };
const near = (a, b, tol = 5e-4) => typeof a === 'number' && Math.abs(a - b) <= tol;
const tape = W.BUILT_IN.tapes.find(t => t.id === W.STANDARD.tapes);

// ── the arithmetic, on the expected example of the issue ──
check('the farm standard is the 12 in 0.34 gpm tape rated at 10 psi, exponent 0.3, 4 to 16 psi', () => tape.gpm === 0.34 && tape.spacing === 12 && tape.psi === 10 && tape.exponent === 0.3 && tape.minPsi === 4 && tape.maxPsi === 16 && W.standard({}, 'tapes') === tape);
check('the makers\' rows: 12 in 0.45 and 0.22, 6 in 0.67, 8 in 0.50, a 15 psi regulator 0.5–15 gpm, a 14 gpm injector 1:500–1:50', () => {
  const t = W.BUILT_IN.tapes.map(x => x.spacing + '/' + x.gpm).sort().join(' '), r = W.standard({}, 'regulators'), i = W.standard({}, 'injectors');
  return t === '12/0.22 12/0.34 12/0.45 6/0.67 8/0.5' && r.psi === 15 && r.minGpm === 0.5 && r.maxGpm === 15 && i.maxGpm === 14 && i.minRatio === 50 && i.maxRatio === 500;
});
const tunnelGpm = 4 * W.bedGpm(W.tapeAt(tape, null), 40, 4);
check('four 40 ft beds of four lines: 640 ft of tape, 2.176 gpm', () => near(tunnelGpm, 2.176, 1e-9));
check('a 60 minute run is 130.6 gal and 0.168 in over a 26 × 48 ft floor', () => near(tunnelGpm * 60, 130.56, 1e-9) && near(W.inchesOver(tunnelGpm * 60, 26 * 48), 0.168));
check('at 150 ppm N: 0.163 lb N, 5.70 lb N/acre of floor, and 0.2266 × ppm × inches agrees', () => {
  const lb = W.poundsAt(150, tunnelGpm * 60), acre = W.perAcre(lb, 26 * 48);
  return near(lb, 0.163) && near(acre, 5.70, 0.005) && near(0.2266 * 150 * W.inchesOver(tunnelGpm * 60, 26 * 48), acre, 0.01);
});
check('one 40 ft bed: 0.272 gpm on two lines, 0.408 on three, 0.544 on four', () => [2, 3, 4].map(n => W.bedGpm(tape.gpm, 40, n)).every((x, i) => near(x, [0.272, 0.408, 0.544][i], 1e-9)));
check('at the tape 15 psi gives 0.384 gpm per 100 ft and 8 psi 0.318; no pressure is the rating', () => near(W.tapeAt(tape, 15), 0.384) && near(W.tapeAt(tape, 8), 0.318) && W.tapeAt(tape, null) === 0.34 && W.tapeAt(tape, 10) === 0.34);
check('a catch test replaces the rating: 64.4 mL in 5 minutes is the rating (63.4 on the 6 in tape), half of it half the flow', () => {
  const rated = W.ratedCatch(tape), whole = W.zoneFactor(tape, { catchMl: rated }), half = W.zoneFactor(tape, { catchMl: rated / 2 });
  const six = W.BUILT_IN.tapes.find(t => t.spacing === 6);   // half the spacing: an emitter gives half of a foot's flow
  return near(rated, 64.352, 0.01) && near(W.ratedCatch(six), 63.405, 0.01) && near(whole.gpm, 0.34, 1e-9) && whole.basis === 'Catch test' && near(half.gpm, 0.17, 1e-9);
});
check('a typed pressure replaces the rating; neither leaves it, marked Estimated', () => near(W.zoneFactor(tape, { psi: 15 }).gpm, 0.384) && W.zoneFactor(tape, { psi: 15 }).basis === 'Pressure at the tape'
  && W.zoneFactor(tape, null).basis === 'Estimated' && W.zoneFactor(tape, {}).gpm === 0.34);
check('said, never refused: a regulator above the tape\'s limit, a zone under the regulator\'s floor, a zone over the injector', () => {
  const kit = { tape, regulator: { psi: 18, minGpm: 0.5, maxGpm: 15 }, injector: { maxGpm: 14 } };
  const said = W.kitWarnings(kit, [{ name: 'Low', gpm: 0.272 }, { name: 'High', gpm: 20 }, { name: 'Fine', gpm: 2 }, { name: 'Dry', gpm: 0 }]);
  return said.length === 3 && /above this tape/.test(said[0]) && /Low.*under the regulator/.test(said[1]) && /High.*over the injector/.test(said[2]) && W.kitWarnings({ ...kit, regulator: W.standard({}, 'regulators') }, [{ name: 'Fine', gpm: 2 }]).length === 0;
});
check('"Other…" types one in, checked; it joins the makers\' rows and can be the farm standard', () => {
  const t = W.equipmentItem('tapes', 'own', { name: 'Own tape', spacing: 8, gpm: 0.5, psi: 8, exponent: 0.5, minPsi: 4, maxPsi: 12 });
  const book = { tapes: { own: t }, standard: { tapes: 'own' } };
  let refused = 0;
  for (const bad of [{ ...t, exponent: 2 }, { ...t, minPsi: 14 }, { ...t, name: '' }]) try { W.equipmentItem('tapes', 'x', bad); } catch { refused++; }
  return W.equipment(book, 'tapes').length === 6 && W.standard(book, 'tapes').id === 'own' && refused === 3 && W.equipmentItem('injectors', 'i', { name: 'I', maxGpm: 10, minRatio: 100, maxRatio: 200 }).maxRatio === 200;
});
check('a garden has no tape until one is chosen for it; the farm standard does not choose it', () => {
  const book = { standard: { tapes: 'fc-12-045' } };
  return W.gardenKit(book, 'g').tape === null && W.gardenKit({ ...book, setups: { g: { tape: 'fc-12-022' } } }, 'g').tape.gpm === 0.22 && W.gardenKit(book, 'g').regulator.psi === 15;
});
check('a run\'s rate is worked again only where the garden has a tape; a run saved with no rate stays without', () => {
  const run = { kind: 'run', rate: 1, elapsed: 60, status: 'Completed' }, g = { chosen: run, reports: [run], pending: [run], rateConflict: true };
  const re = W.retape(g, () => 2), none = W.retape({ ...g, chosen: { ...run, rate: null }, reports: [{ ...run, rate: null }], pending: [{ ...run, rate: null }] }, () => 2);
  return W.water(re).gallons === 120 && re.rateConflict === false && W.retape(g, () => undefined) === g && none.chosen.rate === null && W.water(W.retape(g, () => 0)).gallons === 0;
});
check('the ledger: each bed\'s share of the run by its flow; the garden\'s figures are its beds\' sums over its floor', () => {
  const beds = ['b1', 'b2', 'b3', 'b4'].map(id => ({ id, gpm: tape.gpm * 40 * 4 / 100 })), gallons = tunnelGpm * 60, n = W.poundsAt(150, gallons);
  const L = W.ledger([{ week: '2027-04-12', gallons, totals: { n, p: null, k: 0 }, beds }], () => 26 * 48 / 4);
  return L.season.length === 4 && L.season.every(x => near(x.inches, 0.168) && near(x.n, 5.70, 0.005) && x.p === null && x.k === 0) && near(L.garden.inches, 0.168) && near(L.garden.n, 5.70, 0.005)
    && near(L.garden.area, 1248, 1e-9) && L.weeks.length === 4 && L.garden.p === null;
});
check('the garden\'s figures are over its whole floor, though only one bed was watered', () => {
  const L = W.ledger([{ week: 'w', gallons: 32.64, totals: null, beds: [{ id: 'b1', gpm: 0.544 }] }], () => 312, 1248);
  return near(L.season[0].inches, 0.168) && near(L.garden.inches, 0.042) && L.garden.area === 1248;
});
check('the ledger splits a run unequally where the beds\' flows differ (three lines against four)', () => {
  const L = W.ledger([{ week: 'w', gallons: 70, totals: null, beds: [{ id: 'a', gpm: 3 }, { id: 'b', gpm: 4 }] }], () => 100);
  const a = L.season.find(x => x.bed === 'a'), b = L.season.find(x => x.bed === 'b');
  return near(a.gallons, 30, 1e-9) && near(b.gallons, 40, 1e-9) && a.n === 0;
});

// ── on the engine: a made-up tunnel added to the made-up farm ──
const { core } = IO.split(JSON.parse(fs.readFileSync(planFile, 'utf8')));
const year = core.settings.year;
const garden = { id: 'g-h0-tunnel', name: 'Test Tunnel', type: 'tunnel', active: true, order: 99, dtmFactor: 1, frost: true, frostOffset: 21, measuredSize: { v: 1, widthFt: 26, lengthFt: 48 } };
const beds = [1, 2, 3, 4].map(n => ({ id: 'h0-bed-' + n, bed: 'T' + n, gardenId: garden.id, type: 'IG', orient: 'NS', w: 4, l: 40, active: true }));
const P = (id, bedId, cropId, date, extra = {}) => ({ id, bedId, cropId, date: `${year}-${date}`, ...extra });
const radish = P('h0-radish', 'h0-bed-1', 'radish', '04-01', { tapeLines: 3 }), pepper = P('h0-pepper', 'h0-bed-1', 'pepper', '06-01', { tapeLines: 4 });
const mateA = P('h0-a', 'h0-bed-2', 'lettuce_head', '05-01', { ft: 20, tapeLines: 2 }), mateB = P('h0-b', 'h0-bed-2', 'lettuce_head', '05-01', { ft: 20, startFt: 20 });
const alone = P('h0-alone', 'h0-bed-3', 'radish', '04-01');
const plan = { ...core, gardens: [...core.gardens, garden], beds: [...core.beds, ...beds], plantings: [...core.plantings, radish, pepper, mateA, mateB, alone],
  crops: [...(core.crops || []).filter(c => c.id !== 'radish'), { ...(core.crops || []).find(c => c.id === 'radish'), id: 'radish', tapeLines: 5 }] };
const eng = E.create(plan, Lib), D = s => E.s2d(`${year}-${s}`);
const zone = { id: 'z', gardenId: garden.id, name: 'Beds T1 and T4', beds: ['h0-bed-1', 'h0-bed-4'], rate: null, tapeRate: 0.4, lines: 2 };
check('the made-up tunnel\'s plantings are worked out', () => [radish, pepper, mateA, mateB, alone].every(p => eng.calc(eng.planting(p.id))));
check('a zone\'s flow on a day is its planted beds only: three-line radishes in April, four-line peppers in July, nothing between', () => {
  const april = W.zoneFlowOn(eng, zone, tape.gpm, D('04-20')), july = W.zoneFlowOn(eng, zone, tape.gpm, D('07-15'));
  const empty = W.zoneFlowOn(eng, { ...zone, beds: ['h0-bed-4'] }, tape.gpm, D('07-15'));
  return near(april.gpm, 0.408, 1e-9) && near(july.gpm, 0.544, 1e-9) && empty.gpm === 0 && april.beds.find(x => x.bed.id === 'h0-bed-4').lines === 0;
});
check('runs of equal minutes in April and July give that bed gallons in the ratio 3 : 4', () => {
  const flow = d => W.zoneFlowOn(eng, zone, tape.gpm, D(d)).gpm, run = at => ({ kind: 'run', rate: 1, elapsed: 30, status: 'Completed', at });
  const a = W.water(W.retape({ chosen: run('04-20'), reports: [run('04-20')] }, r => flow(r.at))).gallons, j = W.water(W.retape({ chosen: run('07-15'), reports: [run('07-15')] }, r => flow(r.at))).gallons;
  return near(a / j, 3 / 4, 1e-12);
});
check('in an occupied bed a new planting takes the count of the plantings already there; in an empty bed its crop\'s usual', () => {
  const b = W.linesOf(eng, eng.planting('h0-b')), lone = W.linesOf(eng, eng.planting('h0-alone')), own = W.linesOf(eng, eng.planting('h0-a'));
  return b.lines === 2 && b.from === 'bed' && lone.lines === 5 && lone.from === 'crop' && own.from === 'planting';
});
check('changing lines on one of two plantings sharing a bed changes both in one step, and undoing it restores both', () => {
  const ops = W.linesOps(eng, eng.planting('h0-b'), 3), ids = ops.map(op => op.after.id).sort().join(' ');
  const apply = (list, dir) => ({ ...plan, plantings: plan.plantings.map(p => { const op = ops.find(o => o.before.id === p.id); return op ? (dir ? op.after : op.before) : p; }) });
  const after = E.create(apply(plan, true), Lib), back = E.create(apply(plan, false), Lib);
  return ids === 'h0-a h0-b' && W.linesOf(after, after.planting('h0-a')).lines === 3 && W.linesOf(after, after.planting('h0-b')).lines === 3
    && back.planting('h0-a').tapeLines === 2 && back.planting('h0-b').tapeLines === undefined;
});
check('plantings at different times in one bed keep their own counts: radishes do not change the peppers', () => {
  const ops = W.linesOps(eng, eng.planting('h0-radish'), 2);
  return ops.length === 1 && ops[0].after.id === 'h0-radish' && W.lineMates(eng, eng.planting('h0-pepper')).length === 1;
});
check('lines are refused outside 1 to 6 and whole numbers', () => { let n = 0; for (const x of [0, 7, 2.5]) try { W.linesOps(eng, eng.planting('h0-a'), x); } catch { n++; } return n === 3; });
check('a bed\'s lines on a day where something is in the ground but no count is known are unknown, and its zone\'s flow with them', () => {
  const bare = E.create({ ...plan, crops: core.crops, plantings: [...core.plantings, P('h0-bare', 'h0-bed-4', 'radish', '04-01')] }, Lib);
  const z = W.zoneFlowOn(bare, { ...zone, beds: ['h0-bed-4'] }, tape.gpm, D('04-20'));
  return z.gpm === null && z.why === 'Lines not set';
});
check('nothing moves by itself: with no tape chosen the zone keeps its typed flow', () => W.gardenKit({}, garden.id).tape === null && near(W.zoneRate(zone, plan.beds), 0.4 * 80 * 2 / 100, 1e-12));

// ── saved data ──
const setupBook = { setups: { [garden.id]: { gardenId: garden.id, tape: 'own', regulator: 'reg-15', injector: 'inj-14', psi: 12, catchMl: null } },
  tapes: { own: W.equipmentItem('tapes', 'own', { name: 'Own tape', spacing: 8, gpm: 0.5, psi: 8, exponent: 0.5, minPsi: 4, maxPsi: 12 }) },
  regulators: { r: W.equipmentItem('regulators', 'r', { name: 'R', psi: 10, minGpm: 1, maxGpm: 9 }) }, injectors: { i: W.equipmentItem('injectors', 'i', { name: 'I', maxGpm: 8, minRatio: 50, maxRatio: 400 }) },
  standard: { tapes: 'own', regulators: 'r', injectors: 'i' } };
check('every new field is named in the plan\'s shape: a planting\'s and a crop\'s lines, the three lists, the standard, a garden\'s setup', () => {
  const shaped = { ...plan, lrfNext: { waterFeed: setupBook } }, out = SH.check(shaped);
  return out.unknown.length === 0 && out.wrong.length === 0 || (console.log(JSON.stringify(out)), false);
});
check('two devices that change one garden\'s setup each take one side\'s setup whole, never a tape from one and a pressure from the other', () => {
  const pa = { gardens: [], beds: [], plantings: [] }, file = b => JSON.stringify({ ...pa, lrfNextKeep: { v: 1, keep: { waterFeed: b } } });
  const s0 = setupBook.setups[garden.id], left = { ...setupBook, setups: { [garden.id]: { ...s0, tape: 'fc-12-045' } } }, right = { ...setupBook, setups: { [garden.id]: { ...s0, psi: 15 } } };
  const out = M.joinTexts(file(setupBook), file(left), file(right));
  if (!out.ok) return false;
  const got = out.plan.lrfNextKeep.keep.waterFeed.setups[garden.id];
  return [left, right].some(b => JSON.stringify(b.setups[garden.id]) === JSON.stringify(got)) && M.WHOLE.has('lrfNext.waterFeed.setups.*') && M.WHOLE.has('lrfNext.waterFeed.tapes.*');
});
finished = true;

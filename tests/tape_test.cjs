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
check('a bed with no length, or lines that are not a count, has no flow: never NaN', () => W.bedGpm(0.34, undefined, 4) === null && W.bedGpm(0.34, 0, 4) === null && W.bedGpm(0.34, 40, 2.5) === null && W.bedGpm(NaN, 40, 4) === null
  && W.kitWarnings({ regulator: { minGpm: 0.5 } }, [{ name: 'z', gpm: NaN }, { name: 'y', gpm: null }]).length === 0);
// ── design A: a logged watering is a stored fact ──
const runOf = (extra = {}) => ({ kind: 'run', rate: 0.64, elapsed: 60, status: 'Completed', at: '2027-04-20T12:00:00.000Z', ...extra });
const one = r => ({ chosen: r, reports: [r], pending: [r] });
check('a run carrying a stored flow gives its gallons from it, not from its typed rate', () => W.water(one(runOf({ flow: { gpm: 0.408, beds: { b: 0.408 } } }))).gallons === 0.408 * 60 && W.water(one(runOf())).gallons === 0.64 * 60);
check('a run whose stored flow is unknown has unknown gallons and says why; its typed rate is kept on it, unused', () => {
  const r = runOf({ flow: { gpm: null, beds: { b: 0 }, why: W.NOTHING } }), out = W.water(one(r));
  return out.gallons === null && out.basis === W.NOTHING && r.rate === 0.64;
});
check('a metered run stands on its meter, whatever flow it carries', () => W.water(one(runOf({ meter: 50, flow: { gpm: 1, beds: {} } }))).gallons === 50);
check('the ledger never hands a run\'s water to the beds that are known while one of its beds is not', () => {
  const L = W.ledger([{ week: 'w', gallons: 100, totals: { n: 1, p: 1, k: 1 }, beds: [{ id: 'a', gpm: 0.5 }, { id: 'b', gpm: null }] }], () => 312, 624);
  return L.season.length === 2 && L.season.every(x => x.gallons === null && x.inches === null && x.n === null) && near(L.garden.inches, W.inchesOver(100, 624), 1e-12) && L.garden.notCounted === 0;
});
check('the garden\'s row adds the runs whose gallons are known and counts the rest; a bed\'s row stays unknown where its share is', () => {
  const L = W.ledger([{ week: 'w', gallons: 100, totals: null, beds: [{ id: 'a', gpm: 0.5 }, { id: 'b', gpm: null }] }, { week: 'w', gallons: 50, totals: null, beds: [{ id: 'a', gpm: 0.5 }] },
    { week: 'v', gallons: null, totals: null, beds: [{ id: 'a', gpm: 0.5 }] }], () => 312, 624);
  return L.garden.gallons === 150 && near(L.garden.inches, W.inchesOver(150, 624), 1e-12) && L.garden.notCounted === 1 && L.season.find(x => x.bed === 'b').inches === null && L.garden.n === 0;
});
check('the garden\'s row gives no nutrient figure where a counted run\'s amount of it is unknown, and says how many runs\' feed is not known', () => {
  const L = W.ledger([{ week: 'w', gallons: 100, totals: { n: null, p: 0.2, k: null }, beds: [{ id: 'a', gpm: 0.5 }] }, { week: 'w', gallons: 50, totals: { n: 1, p: 0.1, k: 0 }, beds: [{ id: 'a', gpm: 0.5 }] }], () => 312, 624);
  return L.garden.n === null && L.garden.k === null && near(L.garden.p, W.perAcre(0.3, 624), 1e-12) && L.garden.feedUnknown === 1 && near(L.garden.inches, W.inchesOver(150, 624), 1e-12) && L.season[0].n === null;
});
check('the ledger: a watering with no fertilizer gives none, though its water is unknown', () => {
  const L = W.ledger([{ week: 'w', gallons: null, totals: null, beds: [{ id: 'a', gpm: 0.5 }] }], () => 312, 312);
  return L.season[0].inches === null && L.season[0].n === 0;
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
const R = require(path.join(appDir, 'js/rails.js'));
const { core } = IO.split(JSON.parse(fs.readFileSync(planFile, 'utf8')));
const year = core.settings.year;
const garden = { id: 'g-h0-tunnel', name: 'Test Tunnel', type: 'tunnel', active: true, order: 99, dtmFactor: 1, frost: true, frostOffset: 21, measuredSize: { v: 1, widthFt: 26, lengthFt: 48 } };
const beds = [1, 2, 3, 4, 5, 6].map(n => ({ id: 'h0-bed-' + n, bed: 'T' + n, gardenId: garden.id, type: 'IG', orient: 'NS', w: 4, l: 40, active: true }));
beds[5] = { ...beds[5], l: undefined };   // a bed with no length
const T1 = `${year}-03-01T10:00:00.000Z`, T2 = `${year}-03-02T10:00:00.000Z`;
const P = (id, bedId, cropId, date, extra = {}) => ({ id, bedId, cropId, date: `${year}-${date}`, ...extra });
const radish = P('h0-radish', 'h0-bed-1', 'radish', '04-01', { tapeLines: 3, tapeLinesAt: T1 }), pepper = P('h0-pepper', 'h0-bed-1', 'pepper', '06-01', { tapeLines: 4, tapeLinesAt: T1 });
const mateA = P('h0-a', 'h0-bed-2', 'lettuce_head', '05-01', { ft: 20, tapeLines: 2, tapeLinesAt: T1 }), mateB = P('h0-b', 'h0-bed-2', 'lettuce_head', '05-01', { ft: 20, startFt: 20 });
const alone = P('h0-alone', 'h0-bed-3', 'radish', '04-01'), odd = P('h0-odd', 'h0-bed-5', 'lettuce_head', '05-01', { tapeLines: 0 }), short = P('h0-short', 'h0-bed-6', 'lettuce_head', '05-01', { tapeLines: 4, tapeLinesAt: T1 });
const usual = (crops, id, n) => [...(crops || []).filter(c => c.id !== id), { ...(crops || []).find(c => c.id === id), id, tapeLines: n }];
const plan = { ...core, gardens: [...core.gardens, garden], beds: [...core.beds, ...beds], plantings: [...core.plantings, radish, pepper, mateA, mateB, alone, odd, short], crops: usual(core.crops, 'radish', 5) };
const eng = E.create(plan, Lib), D = s => E.s2d(`${year}-${s}`);
const withP = (base, ps, extra = {}) => E.create({ ...base, plantings: base.plantings.map(p => ps.find(q => q.id === p.id) || p).filter(p => !(extra.drop || []).includes(p.id)), ...(extra.crops ? { crops: extra.crops } : {}) }, Lib);
const zone = { id: 'z', gardenId: garden.id, name: 'Beds T1 and T4', beds: ['h0-bed-1', 'h0-bed-4'], rate: null, tapeRate: 0.4, lines: 2 };
check('the made-up tunnel\'s plantings are worked out', () => [radish, pepper, mateA, mateB, alone, short].every(p => eng.calc(eng.planting(p.id))));
check('a zone\'s flow on a day is its planted beds only: three-line radishes in April, four-line peppers in July', () => {
  const april = W.zoneFlowOn(eng, zone, tape.gpm, D('04-20')), july = W.zoneFlowOn(eng, zone, tape.gpm, D('07-15'));
  return near(april.gpm, 0.408, 1e-9) && near(july.gpm, 0.544, 1e-9) && april.beds.find(x => x.bed.id === 'h0-bed-4').gpm === 0;
});
check('a run on a day with nothing in the ground in its zone has unknown flow, the reason said, never 0', () => {
  const none = W.zoneFlowOn(eng, { beds: ['h0-bed-4'] }, tape.gpm, D('07-15')), winter = W.zoneFlowOn(eng, zone, tape.gpm, D('01-10'));
  return none.gpm === null && none.why === W.NOTHING && winter.gpm === null && winter.why === W.NOTHING;
});
check('a bed with no length makes its zone\'s flow unknown with the reason, and nothing NaN is stored', () => {
  const on = W.zoneFlowOn(eng, { beds: ['h0-bed-6', 'h0-bed-2'] }, tape.gpm, D('05-20')), kept = W.storedFlow(on);
  return on.gpm === null && /no length/.test(on.why) && !JSON.stringify(kept).includes('NaN') && kept.beds['h0-bed-6'] === null && Object.values(kept.beds).every(v => v === null || Number.isFinite(v));
});
check('runs of equal minutes in April and July, each stored on its own day, give that bed gallons in the ratio 3 : 4', () => {
  const stored = d => W.water(one(runOf({ flow: W.storedFlow(W.zoneFlowOn(eng, zone, tape.gpm, D(d))) }))).gallons;
  return near(stored('04-20') / stored('07-15'), 3 / 4, 1e-12);
});
// a stored run, and the plan changed under it
const book0 = { reports: { r1: { ...runOf({ id: 'r1', job: 'j1', gardenId: garden.id, zoneId: 'z', beds: ['h0-bed-2'], entered: T1, source: 'Grower observation', at: `${year}-05-20T12:00:00.000Z` }), flow: W.storedFlow(W.zoneFlowOn(eng, { beds: ['h0-bed-2'] }, tape.gpm, D('05-20'))) },
  r2: { ...runOf({ id: 'r2', job: 'j2', gardenId: garden.id, zoneId: 'z', beds: ['h0-bed-2'], entered: T1, source: 'Grower observation', at: `${year}-05-21T12:00:00.000Z`, meter: 30 }) },
  r3: { ...runOf({ id: 'r3', job: 'j3', gardenId: garden.id, zoneId: 'z', beds: ['h0-bed-2'], entered: T1, source: 'Grower observation', at: `${year}-05-22T12:00:00.000Z`, rate: null }) } } };
const gal = (b, id) => W.water(W.groups(b, 'run').find(g => g.chosen.id === id)).gallons;
check('a stored run keeps its gallons when a crop\'s usual count, a planting\'s count or date changes, or a planting is deleted', () => {
  const before = gal(book0, 'r1');
  const changed = [withP(plan, [{ ...mateA, tapeLines: 6, tapeLinesAt: T2, date: `${year}-05-03` }]), withP(plan, [], { drop: ['h0-a'] }), withP(plan, [], { crops: usual(core.crops, 'lettuce_head', 6) })];
  return near(before, 0.272 * 60, 1e-9) && changed.every(() => gal(book0, 'r1') === before);
});
check('working past waterings again is one change, said before and after; a metered run gets its shares by bed and keeps its meter\'s gallons; a run saved with no rate stays', () => {
  const e2 = withP(plan, [{ ...mateA, tapeLines: 4, tapeLinesAt: T2 }]);
  const re = W.reflowRuns(book0, garden.id, r => W.storedFlow(W.zoneFlowOn(e2, { beds: r.beds }, tape.gpm, E.s2d(r.at.slice(0, 10)))));
  const z = re.zones[0];
  return re.zones.length === 1 && z.runs === 2 && near(z.before, 0.272 * 60 + 30, 1e-9) && near(z.after, 0.544 * 60 + 30, 1e-9) && near(gal(re.book, 'r1'), 0.544 * 60, 1e-9)
    && gal(re.book, 'r2') === 30 && re.book.reports.r2.flow.beds['h0-bed-2'] === 0.544 && re.book.reports.r3 === book0.reports.r3 && book0.reports.r1.flow.gpm === 0.272;
});
check('a flow says what it was worked with; a run worked with a tape or pressure not the garden\'s now is counted, and reading changes nothing', () => {
  const k34 = W.gardenKit({ setups: { g: { tape: 'fc-12-034' } } }, 'g'), k22 = W.gardenKit({ setups: { g: { tape: 'fc-12-022', psi: 15 } } }, 'g');
  const b34 = W.flowBasis(k34), b22 = W.flowBasis(k22), f = W.storedFlow(W.zoneFlowOn(eng, { beds: ['h0-bed-2'] }, 0.34, D('05-20')), b34);
  const book = { reports: { r1: { ...book0.reports.r1, flow: f } } };
  const k34p = W.gardenKit({ setups: { g: { tape: 'fc-12-034', psi: 15 } } }, 'g'), k34c = W.gardenKit({ setups: { g: { tape: 'fc-12-034', catchMl: 50 } } }, 'g');
  if (W.flowStatus(book, garden.id, W.flowBasis(k34p)).other !== 1 || W.flowStatus(book, garden.id, W.flowBasis(k34c)).other !== 1) return false;   // the same tape at another pressure, or after a catch test
  return f.tape === 'fc-12-034' && f.rated === 0.34 && f.factor === 1 && f.basis === 'Estimated' && near(b22.factor, Math.pow(1.5, 0.3), 1e-12)
    && W.flowStatus(book, garden.id, b34).other === 0 && W.flowStatus(book, garden.id, b22).other === 1 && W.flowStatus(book, garden.id, null).other === 1 && near(gal(book, 'r1'), 0.272 * 60, 1e-9);
});
check('joined: a run recorded on the old tape while the other device changed the tape is counted as worked with another tape', () => {
  const pa = { gardens: [], beds: [], plantings: [] }, file = b => JSON.stringify({ ...pa, lrfNextKeep: { v: 1, keep: { waterFeed: b } } });
  const b34 = W.flowBasis(W.gardenKit({ setups: { g: { tape: 'fc-12-034' } } }, 'g')), b22 = W.flowBasis(W.gardenKit({ setups: { g: { tape: 'fc-12-022' } } }, 'g'));
  const flow = b => W.storedFlow(W.zoneFlowOn(eng, { beds: ['h0-bed-2'] }, b.rated, D('05-20')), b);
  const s0 = { setups: { [garden.id]: { gardenId: garden.id, tape: 'fc-12-034' } }, reports: { r1: { ...book0.reports.r1, flow: flow(b34) } } };
  const a = { ...s0, reports: { ...s0.reports, r5: { ...book0.reports.r1, id: 'r5', job: 'j5', at: `${year}-05-21T12:00:00.000Z`, flow: flow(b34) } } };
  const b = { ...s0, setups: { [garden.id]: { gardenId: garden.id, tape: 'fc-12-022' } }, reports: { r1: { ...s0.reports.r1, flow: flow(b22) } } };
  const out = M.joinTexts(file(s0), file(a), file(b)).plan.lrfNextKeep.keep.waterFeed;
  return out.setups[garden.id].tape === 'fc-12-022' && W.flowStatus(out, garden.id, b22).other === 1 && out.reports.r5.flow.tape === 'fc-12-034';
});
check('a run with no flow that a tape could share is counted; one saved with no rate and no meter is not', () => {
  const st = W.flowStatus(book0, garden.id, W.flowBasis(W.gardenKit({ setups: { g: { tape: 'fc-12-034' } } }, 'g')));
  return st.none === 1 && st.other === 1;   // r2, metered with no flow; r1's flow says nothing of what it was worked with; r3 has no rate and no meter
});
check('clearing a tape and choosing one again keeps a run\'s estimate: an estimated run with no typed rate is worked again', () => {
  const est = { ...book0.reports.r1, id: 'r6', job: 'j6', rate: null };   // estimated from a flow, with no typed rate
  const cleared = W.reflowRuns({ reports: { r6: est } }, garden.id, () => null).book;
  const again = W.reflowRuns(cleared, garden.id, r => W.storedFlow(W.zoneFlowOn(eng, { beds: r.beds }, 0.34, E.s2d(r.at.slice(0, 10)))));
  return !cleared.reports.r6.flow && cleared.reports.r6.estimated === true && gal(cleared, 'r6') === null && again.zones.length === 1 && again.zones[0].unknownBefore === 1 && near(again.zones[0].after, 0.272 * 60, 1e-9);
});
check('clearing a garden\'s tape takes the stored flow off its runs: back to their typed rate', () => {
  const re = W.reflowRuns(book0, garden.id, () => null);
  return !re.book.reports.r1.flow && gal(re.book, 'r1') === 0.64 * 60 && re.zones[0].after === 0.64 * 60;
});
// ── #142: two reports of one watering that store different flows ──
const flowAt = (lines, beds = ['h0-bed-2']) => ({ gpm: 0.136 * lines * beds.length, beds: Object.fromEntries(beds.map(b => [b, 0.136 * lines])), tape: 'fc-12-034', rated: 0.34, factor: 1, basis: 'Estimated' });
const report = (id, entered, extra = {}) => ({ ...book0.reports.r1, id, job: 'jx', entered, ...extra });
const pair = (a, b) => ({ reports: { [a.id]: a, [b.id]: b } });
const theRun = b => W.groups(b, 'run').find(g => g.id === 'jx');
const two = report('x2', T1, { flow: flowAt(2) }), four = report('x4', T2, { flow: flowAt(4) });
check('two reports of one unmetered watering that store different flows are held for review, whichever was entered first: gallons not counted, the reason said, its minutes kept', () => {
  return [pair(two, four), pair({ ...two, entered: T2 }, { ...four, entered: T1 })].every(b => {
    const g = theRun(b), w = W.water(g), s = W.runSummary([g]);
    return g.flowConflict === true && g.unsettled.length === 1 && w.gallons === null && w.basis === 'Conflicting tape flow' && s.unknown === 1 && s.reviews.length === 1 && s.minutes === 60;
  });
});
check('a report with no stored flow beside one with a flow, neither metered, is held too', () => {
  const none = report('x0', T2, { flow: undefined });
  return [pair(two, none), pair({ ...none, entered: T1 }, { ...two, entered: T2 })].every(b => theRun(b).unsettled.length === 1 && W.water(theRun(b)).gallons === null);
});
check('two flows that give the same gallons but share them differently among the beds are held: the shares are figures too', () => {
  const even = report('xe', T1, { flow: { ...flowAt(2, ['h0-bed-2', 'h0-bed-3']) } }), lopsided = report('xl', T2, { flow: { ...even.flow, beds: { 'h0-bed-2': 0.408, 'h0-bed-3': 0.136 } } });
  return theRun(pair(even, lopsided)).unsettled.length === 1 && theRun(pair(even, lopsided)).flowConflict === true;
});
check('reports of one watering that store the same flow, to the last few digits, are one watering counted once, with nothing to review', () => {
  const same = report('xs', T2, { flow: { ...flowAt(2), gpm: flowAt(2).gpm + 1e-13 } }), g = theRun(pair(two, same));
  return g.unsettled.length === 0 && !g.flowConflict && near(W.water(g).gallons, 0.272 * 60, 1e-9);
});
const fed = { mode: 'whole', tankId: 't', tankName: 'Tank', recipe: 'Mix', ratio: 100, treated: null, stock: { p: { name: 'P', lb: 0.5, n: 20, p: 10, k: 10 } } };
check('the feed of a watering held for its flow is held at the same place as for its rate', () => W.feedDelivery(theRun(pair({ ...two, feed: fed }, { ...four, feed: fed }))).held === true
  && near(W.feedDelivery(theRun(pair({ ...two, feed: fed }, { ...four, feed: fed, flow: flowAt(2) }))).gallons, 0.272 * 60, 1e-9));
check('a metered watering whose reports carry different flows keeps its meter\'s gallons and its feed, is listed for review, and its shares by bed are unknown until picked', () => {
  const g = theRun(pair({ ...two, meter: 50, feed: fed }, { ...four, meter: 50, feed: fed })), dose = W.feedDelivery(g);
  return g.shareConflict === true && g.unsettled.length === 1 && W.water(g).gallons === 50 && W.water(g).basis === 'Metered' && !dose.held && dose.gallons === 50
    && JSON.stringify(W.runBeds(g)) === JSON.stringify([{ id: 'h0-bed-2', gpm: null }]);
});
check('a metered report with no flow beside one with a flow is no conflict: it says nothing of the shares, and the flow shares the meter\'s gallons', () => {
  const g = theRun(pair({ ...two, meter: 50 }, report('xm', T2, { meter: 50, flow: undefined })));
  return g.unsettled.length === 0 && !g.shareConflict && JSON.stringify(W.runBeds(g)) === JSON.stringify([{ id: 'h0-bed-2', gpm: 0.272 }]);
});
check('the ledger never hands out a held run\'s water by either report\'s flow: each of its beds is unknown', () => {
  const g = theRun(pair(two, four)), L = W.ledger([{ week: 'w', gallons: W.water(g).gallons, totals: null, beds: W.runBeds(g) }], () => 160, 160);
  return W.runBeds(g).every(b => b.gpm === null) && L.season[0].gallons === null && L.garden.notCounted === 1;
});
check('picked in review, the watering counts on the report picked, whichever it is', () => {
  const b = pair(two, four), settle = id => ({ ...b, accepted: { jx: id }, review: { x2: 'same', x4: 'same' } });
  return near(W.water(theRun(settle('x2'))).gallons, 0.272 * 60, 1e-9) && near(W.water(theRun(settle('x4'))).gallons, 0.544 * 60, 1e-9) && theRun(settle('x4')).unsettled.length === 0;
});
check('picked in review, a report with no flow counts by its typed rate and leaves the run out of the ledger by bed: its water is never shared by the flow turned down', () => {
  const beds = ['b1', 'b2'], a = report('ya', T1, { beds, rate: 0.4, flow: { gpm: 0.272, beds: { b1: 0.204, b2: 0.068 } } }), b = report('yb', T2, { beds, rate: 0.4, flow: undefined });
  const settle = id => theRun({ ...pair(a, b), accepted: { jx: id }, review: { ya: 'same', yb: 'same' } });
  const byB = settle('yb'), byA = settle('ya');
  return theRun(pair(a, b)).flowConflict === true && near(W.water(byB).gallons, 24, 1e-9) && W.runBeds(byB) === null
    && JSON.stringify(W.runBeds(byA)) === JSON.stringify([{ id: 'b1', gpm: 0.204 }, { id: 'b2', gpm: 0.068 }]);
});
check('two flows that differ in the fourth decimal (0.2720 against 0.2724 gal/min) are held: only the noise of the arithmetic is one flow', () => {
  const g = theRun(pair(two, report('xn', T2, { flow: { ...flowAt(2), gpm: 0.2724, beds: { 'h0-bed-2': 0.2724 } } })));
  return g.flowConflict === true && g.unsettled.length === 1;
});
check('working past waterings again gives every report of the watering the same flow, and it counts again with nothing to review', () => {
  const re = W.reflowRuns(pair(two, four), garden.id, r => W.storedFlow(W.zoneFlowOn(eng, { beds: r.beds }, 0.34, E.s2d(r.at.slice(0, 10)))));
  const g = theRun(re.book);
  return g.unsettled.length === 0 && near(W.water(g).gallons, 0.272 * 60, 1e-9) && re.zones[0].unknownBefore === 1 && re.zones[0].unknownAfter === 0;
});
// ── #142: a rework never puts Unknown in place of what a run was recorded with ──
const prev = year - 1, b34 = W.flowBasis(W.gardenKit({ setups: { g: { tape: 'fc-12-034' } } }, 'g'));
const flowOf = (e = eng) => r => (r.beds?.length ? W.storedFlow(W.zoneFlowOn(e, { beds: r.beds }, 0.34, E.s2d(r.at.slice(0, 10))), b34) : undefined);
const codex = { reports: Object.fromEntries([
  runOf({ id: 'c1', job: 'c1', at: `${year}-04-20T12:00:00.000Z` }), runOf({ id: 'c2', job: 'c2', at: `${prev}-04-20T12:00:00.000Z` }), runOf({ id: 'c3', job: 'c3', at: `${prev}-04-21T12:00:00.000Z`, meter: 50 }),
].map(r => [r.id, { ...r, gardenId: garden.id, zoneId: 'z', label: 'T1 and T4', beds: ['h0-bed-1', 'h0-bed-4'], entered: T1, source: 'Grower observation' }])) };
check('choosing a tape leaves a run on a day the plan holds nothing in the ground for as it was recorded, names it, and never turns its estimate into Unknown (Codex\'s three runs)', () => {
  const re = W.reflowRuns(codex, garden.id, flowOf()), z = re.zones[0];
  return re.zones.length === 1 && z.runs === 1 && near(z.before, 38.4, 1e-9) && near(z.after, 24.48, 1e-9) && z.unknownAfter === 0 && z.left === 2
    && re.book.reports.c2 === codex.reports.c2 && re.book.reports.c3 === codex.reports.c3 && near(gal(re.book, 'c2'), 38.4, 1e-9) && gal(re.book, 'c3') === 50 && near(gal(re.book, 'c1'), 24.48, 1e-9);
});
check('within the year: a run whose planting was since deleted keeps the flow it carries when worked again, and is named as left', () => {
  const re = W.reflowRuns(book0, garden.id, flowOf(withP(plan, [], { drop: ['h0-a', 'h0-b'] })));
  return re.book.reports.r1 === book0.reports.r1 && near(gal(re.book, 'r1'), 0.272 * 60, 1e-9) && re.book.reports.r2 === book0.reports.r2 && gal(re.book, 'r2') === 30 && re.zones[0].left === 2 && re.zones[0].runs === 0;
});
check('a run already stored as nothing in the ground, with this tape, changes nothing and is not named again', () => {
  const stored = { reports: { c2: { ...codex.reports.c2, flow: flowOf()(codex.reports.c2) } } }, re = W.reflowRuns(stored, garden.id, flowOf());
  return stored.reports.c2.flow.gpm === null && re.zones.length === 0;
});
check('only nothing in the ground is left alone: a bed whose lines are not set still reads Unknown, said before it is kept', () => {
  const bare = E.create({ ...plan, crops: core.crops, plantings: [...core.plantings, P('h0-bare', 'h0-bed-4', 'radish', '04-01')] }, Lib);
  const re = W.reflowRuns({ reports: { c1: { ...codex.reports.c1, beds: ['h0-bed-4'] } } }, garden.id, flowOf(bare));
  return re.zones[0].runs === 1 && re.zones[0].unknownAfter === 1 && !re.zones[0].left && /Lines not set/.test(re.book.reports.c1.flow.why);
});
check('the garden\'s note does not count runs on days with nothing in the ground as not worked with its tape; it still counts the rest', () => {
  const st = W.flowStatus(codex, garden.id, b34, flowOf()), all = W.flowStatus(codex, garden.id, b34);
  return st.none === 1 && st.other === 0 && all.none === 3;
});
// ── design B: one count per bed, resolved, never copied ──
check('a planting with no count of its own shows its bed-mate\'s, in the ground at the same time', () => { const b = W.linesOf(eng, eng.planting('h0-b')); return b.lines === 2 && b.from === 'bed' && b.by.id === 'h0-a'; });
check('a press writes only the planting pressed, its count and when it was set; undoing it restores that planting\'s two fields', () => {
  const ops = W.linesOps(eng, eng.planting('h0-b'), 3, T2), after = withP(plan, [ops[0].after]), back = withP(plan, [ops[0].before]);
  return ops.length === 1 && ops[0].after.id === 'h0-b' && ops[0].after.tapeLines === 3 && ops[0].after.tapeLinesAt === T2
    && W.linesOf(after, after.planting('h0-a')).lines === 3 && W.linesOf(after, after.planting('h0-b')).lines === 3
    && back.planting('h0-b').tapeLines === undefined && back.planting('h0-b').tapeLinesAt === undefined && back.planting('h0-a').tapeLines === 2;
});
check('of two counts set in one bed, the later set stands; set at the same time, the planting whose id sorts first, whatever the list\'s order', () => {
  const late = withP(plan, [{ ...mateB, tapeLines: 5, tapeLinesAt: T2 }]), tie = [{ ...mateA, tapeLines: 2, tapeLinesAt: T2 }, { ...mateB, tapeLines: 5, tapeLinesAt: T2 }];
  const fwd = withP(plan, tie), rev = E.create({ ...plan, plantings: [...plan.plantings.filter(p => !['h0-a', 'h0-b'].includes(p.id)), tie[1], tie[0]] }, Lib);
  return W.linesOf(late, late.planting('h0-a')).lines === 5 && W.bedLinesOn(late, late.bedOf('h0-bed-2'), D('05-20')).lines === 5
    && W.linesOf(fwd, fwd.planting('h0-b')).lines === 2 && W.linesOf(rev, rev.planting('h0-b')).lines === 2 && W.bedLinesOn(rev, rev.bedOf('h0-bed-2'), D('05-20')).lines === 2;
});
check('plantings at different times in one bed keep their own counts: radishes do not change the peppers', () => W.linesOf(eng, eng.planting('h0-radish')).lines === 3 && W.linesOf(eng, eng.planting('h0-pepper')).lines === 4);
check('a chain of plantings in one bed holds one count only on the days they are in together: in April the radishes\' own, not a later count down the chain', () => {
  const T3 = `${year}-03-03T10:00:00.000Z`, bed7 = { ...beds[0], id: 'h0-bed-7', bed: 'T7' };
  const e2 = E.create({ ...plan, beds: [...plan.beds, bed7], plantings: [...plan.plantings, P('h0-c1', 'h0-bed-7', 'radish', '04-01', { ft: 20, tapeLines: 3, tapeLinesAt: T1 }),
    P('h0-c2', 'h0-bed-7', 'lettuce_head', '04-20', { ft: 20, startFt: 20 }), P('h0-c3', 'h0-bed-7', 'pepper', '06-01', { ft: 20, tapeLines: 4, tapeLinesAt: T3 })] }, Lib);
  const c1 = e2.planting('h0-c1');
  return W.lineMates(e2, c1).length === 3 && W.linesOf(e2, c1, D('04-10')).lines === 3 && W.bedLinesOn(e2, e2.bedOf('h0-bed-7'), D('04-10')).lines === 3 && W.bedLinesOn(e2, e2.bedOf('h0-bed-7'), D('07-15')).lines === 4;
});
check('in an empty bed a planting with no count takes its crop\'s usual; a count of 0 in a plan is no count', () => {
  const lone = W.linesOf(eng, eng.planting('h0-alone')), o = W.linesOf(eng, eng.planting('h0-odd'));
  return lone.lines === 5 && lone.from === 'crop' && o.lines === null && W.bedLinesOn(eng, eng.bedOf('h0-bed-5'), D('05-20')).lines === null;
});
check('with no count of its own in the bed, the crop of the planting that went in first gives it', () => {
  const e2 = E.create({ ...plan, crops: usual(usual(core.crops, 'radish', 5), 'lettuce_head', 2), plantings: [...plan.plantings, P('h0-late', 'h0-bed-3', 'lettuce_head', '04-10')] }, Lib);
  return W.linesOf(e2, e2.planting('h0-late')).lines === 5 && W.linesOf(e2, e2.planting('h0-late')).by.id === 'h0-alone';
});
check('a failed planting\'s count stands for the days it was in, and sets nothing from the day it failed', () => {
  const failedOn = `${year}-05-25`;
  const e2 = withP(plan, [{ ...mateB, tapeLines: 6, tapeLinesAt: T2, failed: { on: failedOn, at: T2 } }]);
  return W.bedLinesOn(e2, e2.bedOf('h0-bed-2'), D('05-20')).lines === 6 && W.bedLinesOn(e2, e2.bedOf('h0-bed-2'), D('06-01')).lines === 2
    && W.linesOf(e2, e2.planting('h0-a'), D('06-01')).lines === 2;
});
check('a count set at no valid time loses to one set at a time; two with none go by the id rule', () => {
  const late = `${year}-03-09T10:00:00.000Z`;
  const bad = withP(plan, [{ ...mateA, tapeLines: 2, tapeLinesAt: 'not a time' }, { ...mateB, tapeLines: 5, tapeLinesAt: T1 }]);
  const none = withP(plan, [{ ...mateA, tapeLines: 2, tapeLinesAt: undefined }, { ...mateB, tapeLines: 5, tapeLinesAt: T1 }]);
  const both = withP(plan, [{ ...mateA, tapeLines: 2, tapeLinesAt: 'x' }, { ...mateB, tapeLines: 5, tapeLinesAt: undefined }]);
  const okLate = withP(plan, [{ ...mateA, tapeLines: 2, tapeLinesAt: late }, { ...mateB, tapeLines: 5, tapeLinesAt: T1 }]);
  const early = withP(plan, [{ ...mateA, tapeLines: 2, tapeLinesAt: undefined }, { ...mateB, tapeLines: 5, tapeLinesAt: 'not a time' }]);   // a bad time is no time, not an early one
  return [bad, none].every(e => W.bedLinesOn(e, e.bedOf('h0-bed-2'), D('05-20')).lines === 5) && W.bedLinesOn(both, both.bedOf('h0-bed-2'), D('05-20')).lines === 2
    && W.bedLinesOn(early, early.bedOf('h0-bed-2'), D('05-20')).lines === 2
    && W.bedLinesOn(okLate, okLate.bedOf('h0-bed-2'), D('05-20')).lines === 2;
});
check('lines are refused outside 1 to 4 and whole numbers', () => { let n = 0; for (const x of [0, 5, 7, 2.5]) try { W.linesOps(eng, eng.planting('h0-a'), x, T2); } catch { n++; } return n === 4; });
check('a bed\'s lines on a day where something is in the ground but no count is known are unknown, and its zone\'s flow with them', () => {
  const bare = E.create({ ...plan, crops: core.crops, plantings: [...core.plantings, P('h0-bare', 'h0-bed-4', 'radish', '04-01')] }, Lib);
  const z = W.zoneFlowOn(bare, { ...zone, beds: ['h0-bed-4'] }, tape.gpm, D('04-20'));
  return z.gpm === null && /Lines not set/.test(z.why);
});
check('a copy for a later succession does not carry its lines', () => {
  const res = R.propose(eng, { plantingId: 'h0-a', copy: true }, { bedId: 'h0-bed-4', date: D('08-01') }, {});
  return res && res.p && res.p.id !== 'h0-a' && res.p.tapeLines === undefined && res.p.tapeLinesAt === undefined;
});
check('nothing moves by itself: with no tape chosen the zone keeps its typed flow', () => W.gardenKit({}, garden.id).tape === null && near(W.zoneRate(zone, plan.beds), 0.4 * 80 * 2 / 100, 1e-12));

// ── saved data ──
const setupBook = { setups: { [garden.id]: { gardenId: garden.id, tape: 'own', regulator: 'reg-15', injector: 'inj-14', psi: 12, catchMl: null } },
  tapes: { own: W.equipmentItem('tapes', 'own', { name: 'Own tape', spacing: 8, gpm: 0.5, psi: 8, exponent: 0.5, minPsi: 4, maxPsi: 12 }) },
  regulators: { r: W.equipmentItem('regulators', 'r', { name: 'R', psi: 10, minGpm: 1, maxGpm: 9 }) }, injectors: { i: W.equipmentItem('injectors', 'i', { name: 'I', maxGpm: 8, minRatio: 50, maxRatio: 400 }) },
  standard: { tapes: 'own', regulators: 'r', injectors: 'i' }, reports: { ...book0.reports, r4: { ...book0.reports.r1, id: 'r4', job: 'j4', flow: W.storedFlow(W.zoneFlowOn(eng, { beds: ['h0-bed-4'] }, 0.34, D('05-20'))) } } };
check('every new field is named in the plan\'s shape: a planting\'s and a crop\'s lines and when set, the three lists, the standard, a garden\'s setup, a run\'s stored flow', () => {
  const shaped = { ...plan, beds: plan.beds.filter(b => b.l > 0), lrfNext: { waterFeed: setupBook } }, out = SH.check(shaped);
  return out.unknown.length === 0 && out.wrong.length === 0 || (console.log(JSON.stringify(out)), false);
});
check('two devices that change one garden\'s setup each take one side\'s setup whole, never a tape from one and a pressure from the other', () => {
  const pa = { gardens: [], beds: [], plantings: [] }, file = b => JSON.stringify({ ...pa, lrfNextKeep: { v: 1, keep: { waterFeed: b } } });
  const s0 = setupBook.setups[garden.id], left = { ...setupBook, setups: { [garden.id]: { ...s0, tape: 'fc-12-045' } } }, right = { ...setupBook, setups: { [garden.id]: { ...s0, psi: 15 } } };
  const out = M.joinTexts(file(setupBook), file(left), file(right));
  if (!out.ok) return false;
  const got = out.plan.lrfNextKeep.keep.waterFeed.setups[garden.id];
  return [left, right].some(b => JSON.stringify(b.setups[garden.id]) === JSON.stringify(got)) && M.WHOLE.has('lrfNext.waterFeed.setups.*') && M.WHOLE.has('lrfNext.waterFeed.tapes.*') && M.WHOLE.has('lrfNext.waterFeed.reports.*.flow');
});
// two devices' plans joined (js/merge.js), the reviewer's three cases and the pair of lines fields
const join = (s, a, b) => { const r = M.joinTexts(JSON.stringify(s), JSON.stringify(a), JSON.stringify(b)); if (!r.ok) throw Error(r.why); return r.plan; };
const put = (base, ps, drop = []) => ({ ...base, plantings: base.plantings.map(p => ps.find(q => q.id === p.id) || p).filter(p => !drop.includes(p.id)) });
const resolved = (pl, ids, day) => { const e = E.create(pl, Lib); return ids.map(id => e.planting(id) ? W.linesOf(e, e.planting(id), D(day)).lines : 'gone'); };
check('joined: two devices press different plantings of one bed, and on both devices the bed resolves to one count', () => {
  const a = put(plan, [{ ...mateA, tapeLines: 4, tapeLinesAt: T2 }]), b = put(plan, [{ ...mateB, tapeLines: 6, tapeLinesAt: `${year}-03-03T10:00:00.000Z` }]);
  const one1 = resolved(join(plan, a, b), ['h0-a', 'h0-b'], '05-20'), one2 = resolved(join(plan, b, a), ['h0-a', 'h0-b'], '05-20');
  return one1[0] === one1[1] && one2[0] === one2[1] && one1[0] === one2[0] && one1[0] === 6;
});
check('joined: one device presses lines on a planting while the other deletes its bed-mate: the bed-mate stays deleted', () => {
  const a = put(plan, [{ ...mateA, tapeLines: 4, tapeLinesAt: T2 }]), b = put(plan, [], ['h0-b']);
  return [join(plan, a, b), join(plan, b, a)].every(j => !j.plantings.some(p => p.id === 'h0-b') && j.plantings.find(p => p.id === 'h0-a').tapeLines === 4);
});
check('joined: one device presses on a planting while the other moves its bed-mate into another occupied bed: that bed resolves to one count', () => {
  const s = put(plan, [{ ...mateB, tapeLines: 3, tapeLinesAt: T1 }]), zed = P('h0-z', 'h0-bed-4', 'lettuce_head', '05-01', { ft: 20, tapeLines: 2, tapeLinesAt: T2 });
  const s2 = { ...s, plantings: [...s.plantings, zed] }, a = put(s2, [{ ...mateA, tapeLines: 4, tapeLinesAt: T2 }]), b = put(s2, [{ ...mateB, bedId: 'h0-bed-4', startFt: 20 }]);
  return [join(s2, a, b), join(s2, b, a)].every(j => { const r = resolved(j, ['h0-b', 'h0-z'], '05-20'); return r[0] === r[1]; });
});
check('joined: a planting\'s count and when it was set are one value, never the count of one device with the time of the other', () => {
  const a = put(plan, [{ ...mateA, tapeLines: 4, tapeLinesAt: T2 }]), b = put(plan, [{ ...mateA, tapeLines: 5, tapeLinesAt: `${year}-03-03T10:00:00.000Z` }]);
  const pairs = [join(plan, a, b), join(plan, b, a)].map(j => j.plantings.find(p => p.id === 'h0-a')).map(p => p.tapeLines + '@' + p.tapeLinesAt);
  return pairs.every(x => [`4@${T2}`, `5@${year}-03-03T10:00:00.000Z`].includes(x)) && M.TOGETHER['plantings[]'].some(g => g.includes('tapeLines') && g.includes('tapeLinesAt'));
});
check('a planting that failed before reaching the field never sets bed lines or joins lineMates', () => {
  const lost = P('h0-nursery-loss', 'h0-bed-4', 'tomato', '05-15', { tapeLines: 5, tapeLinesAt: T2, failed: { on: `${year}-04-15`, at: T2 } });
  const live = P('h0-live', 'h0-bed-4', 'lettuce_head', '04-01', { tapeLines: 2, tapeLinesAt: T1 });
  const e2 = E.create({ ...plan, plantings: [...plan.plantings, lost, live] }, Lib);
  const rLost = e2.calc(e2.planting('h0-nursery-loss'));
  const sp = W.spanOf(e2, e2.planting('h0-nursery-loss'), rLost);
  return !W.inGround(e2, e2.planting('h0-nursery-loss'), rLost, D('05-20'))
    && Number.isNaN(sp[0]) && Number.isNaN(sp[1])
    && W.bedLinesOn(e2, e2.bedOf('h0-bed-4'), D('05-20')).lines === 2
    && !W.lineMates(e2, e2.planting('h0-live')).some(q => q.id === 'h0-nursery-loss');
});

// ── #142 items 1 to 4: what H0 left for later ──
check('joined: device A clears a garden\'s tape while device B records a run on it — no-tape status counts it, and clearing only touches runs with a stored flow (#142 item 1)', () => {
  const pa = { gardens: [], beds: [], plantings: [] };
  const file = b => JSON.stringify({ ...pa, lrfNextKeep: { v: 1, keep: { waterFeed: b } } });
  const flow = W.storedFlow(W.zoneFlowOn(eng, { beds: ['h0-bed-2'] }, 0.34, D('05-20')), b34);
  const rTyped = runOf({ id: 'rt', job: 'jt', gardenId: garden.id, zoneId: 'z', label: 'Z', beds: ['h0-bed-2'], at: `${year}-05-19T12:00:00.000Z`, entered: T1, source: 'Grower observation' });
  const rOld = { ...book0.reports.r1, id: 'r1', flow };
  const s0 = { setups: { [garden.id]: { gardenId: garden.id, tape: 'fc-12-034' } }, reports: { rt: rTyped, r1: rOld } };
  const clearA = W.reflowRuns(s0, garden.id, () => null);
  const devA = { ...clearA.book, setups: {} };
  const rNewB = { ...rOld, id: 'rB', job: 'jB', at: `${year}-05-21T12:00:00.000Z`, flow };
  const devB = { ...s0, reports: { ...s0.reports, rB: rNewB } };
  const merged = M.joinTexts(file(s0), file(devA), file(devB)).plan.lrfNextKeep.keep.waterFeed;
  const statusBefore = W.flowStatus(merged, garden.id, null);
  const back = W.reflowRuns(merged, garden.id, () => null);
  const statusAfter = W.flowStatus(back.book, garden.id, null);
  return clearA.zones.length === 1
    && clearA.zones[0].runs === 1
    && clearA.book.reports.rt === s0.reports.rt
    && !merged.setups?.[garden.id]
    && statusBefore.other === 1
    && statusBefore.none === 0
    && back.zones.length === 1
    && back.zones[0].runs === 1
    && back.book.reports.rt === merged.reports.rt
    && !back.book.reports.rB.flow
    && near(gal(back.book, 'rB'), 0.64 * 60, 1e-9)
    && statusAfter.other === 0;
});

check('ledger counts metered gallons on a day with nothing planted in the garden row and reports them as unplanted; unmetered unknown runs are not counted there (#142 item 2)', () => {
  const L = W.ledger([
    { week: '2027-01-04', gallons: 50, totals: null, beds: [{ id: 'h0-bed-1', gpm: 0 }, { id: 'h0-bed-4', gpm: 0 }] },
    { week: '2027-01-11', gallons: null, totals: null, beds: [{ id: 'h0-bed-1', gpm: 0 }] },
    { week: '2027-04-19', gallons: 24.48, totals: null, beds: [{ id: 'h0-bed-1', gpm: 0.408 }, { id: 'h0-bed-4', gpm: 0 }] },
  ], () => 208, 1248);
  return L.season.length === 1
    && near(L.season[0].gallons, 24.48, 1e-9)
    && near(L.garden.gallons, 74.48, 1e-9)
    && L.garden.unplantedRuns === 1
    && near(L.garden.unplantedGallons, 50, 1e-9)
    && L.garden.notCounted === 1;
});

check('deleting a bed keeps its stored share as its own removed row so remaining beds stand, and reflow preserves or scales it across tape changes (#142 item 3)', () => {
  const bothZone = { beds: ['h0-bed-1', 'h0-bed-2'] };
  const flow0 = W.storedFlow(W.zoneFlowOn(eng, bothZone, 0.34, D('06-15')), b34);
  const rBoth = { ...runOf({ id: 'rb', job: 'jb', gardenId: garden.id, zoneId: 'z', label: 'Z', beds: bothZone.beds, at: `${year}-06-15T12:00:00.000Z`, entered: T1, source: 'Grower observation' }), flow: flow0 };
  const rNoPrior = runOf({ id: 'rn', job: 'jn', gardenId: garden.id, zoneId: 'z', label: 'Z', beds: bothZone.beds, at: `${year}-06-16T12:00:00.000Z`, entered: T1, source: 'Grower observation' });
  const afterDelPlan = { ...plan, beds: plan.beds.filter(b => b.id !== 'h0-bed-2'), plantings: plan.plantings.filter(p => p.bedId !== 'h0-bed-2') };
  const engDel = E.create(afterDelPlan, Lib);
  const b22 = W.flowBasis(W.gardenKit({ setups: { g: { tape: 'fc-12-022' } } }, 'g'));
  const reSame = W.reflowRuns({ reports: { rb: rBoth, rn: rNoPrior } }, garden.id, r => W.runFlowOn(engDel, r, 0.34, E.s2d(r.at.slice(0, 10)), b34));
  const reTape = W.reflowRuns({ reports: { rb: rBoth, rn: rNoPrior } }, garden.id, r => W.runFlowOn(engDel, r, 0.22, E.s2d(r.at.slice(0, 10)), b22));
  const gTape = W.groups(reTape.book, 'run').find(g => g.chosen.id === 'rb');
  const shares = W.runBeds(gTape);
  const basis = W.bedBasis(engDel, garden);
  const L = W.ledger([{ week: `${year}-06-14`, gallons: W.water(gTape).gallons, totals: { n: 0.3, p: 0.15, k: 0.3 }, beds: shares }], basis.areaOf, basis.area, id => !engDel.bedOf(id));
  const liveRow = L.season.find(x => x.bed === 'h0-bed-1');
  const goneRow = L.season.find(x => x.removed);
  const statusDel = W.flowStatus({ reports: { rn: rNoPrior } }, garden.id, b34, r => W.runFlowOn(engDel, r, 0.34, E.s2d(r.at.slice(0, 10)), b34));
  return reSame.zones.length === 1
    && reSame.zones[0].runs === 0
    && reSame.zones[0].leftRemoved === 1
    && reTape.zones[0].runs === 1
    && reTape.zones[0].leftRemoved === 1
    && reTape.book.reports.rn === rNoPrior
    && near(reTape.book.reports.rb.flow.beds['h0-bed-2'], 0.272 * 0.22 / 0.34, 1e-9)
    && near(liveRow.gallons, 0.352 * 60, 1e-9)
    && liveRow.inches > 0
    && Boolean(goneRow)
    && goneRow.removedCount === 1
    && near(goneRow.gallons, 0.176 * 60, 1e-9)
    && near(goneRow.pounds.n, 0.1, 1e-9)
    && statusDel.none === 0
    && statusDel.other === 0;
});

check('joined: device B selects a custom tape while device A undoes adding it — gardenKit flags missingTape (#142 item 4)', () => {
  const pa = { gardens: [], beds: [], plantings: [] };
  const file = b => JSON.stringify({ ...pa, lrfNextKeep: { v: 1, keep: { waterFeed: b } } });
  const ownTape = W.equipmentItem('tapes', 'own-m', { name: 'Own tape', spacing: 8, gpm: 0.5, psi: 8, exponent: 0.5, minPsi: 4, maxPsi: 12 });
  const s0 = { tapes: { 'own-m': ownTape }, reports: {} };
  const devA = { tapes: {}, reports: {} };
  const devB = { tapes: { 'own-m': ownTape }, setups: { [garden.id]: { gardenId: garden.id, tape: 'own-m' } }, reports: {} };
  const merged = M.joinTexts(file(s0), file(devA), file(devB)).plan.lrfNextKeep.keep.waterFeed;
  const kitMissing = W.gardenKit(merged, garden.id);
  const kitNone = W.gardenKit({}, garden.id);
  const kitOk = W.gardenKit(devB, garden.id);
  return kitMissing.tape === null
    && kitMissing.missingTape === true
    && kitNone.missingTape === false
    && kitOk.missingTape === false;
});
check('working past waterings again gives every report of a metered run a flow, even a second report carrying no meter or rate (#142 item 7)', () => {
  const rMeter = runOf({ id: 'rm1', job: 'jm', gardenId: garden.id, zoneId: 'z', label: 'Z', beds: ['h0-bed-2'], at: `${year}-05-21T12:00:00.000Z`, entered: T1, source: 'Grower observation', meter: 50, rate: null });
  const rPlain = runOf({ id: 'rm2', job: 'jm', gardenId: garden.id, zoneId: 'z', label: 'Z', beds: ['h0-bed-2'], at: `${year}-05-21T12:00:00.000Z`, entered: T2, source: 'Grower observation', meter: null, rate: null });
  const re = W.reflowRuns({ reports: { rm1: rMeter, rm2: rPlain } }, garden.id, flowOf());
  return re.zones.length === 1
    && re.zones[0].runs === 1
    && near(re.book.reports.rm1.flow?.beds?.['h0-bed-2'], 0.272, 1e-9)
    && near(re.book.reports.rm2.flow?.beds?.['h0-bed-2'], 0.272, 1e-9);
});

// ── #799: assumed bed lines and per-bed valve rates beside zoneFlowOn ──
check('assumedBedLinesOn follows own count, then same crop in same garden, then Crop data default, then garden most common (#799)', () => {
  const g = { id: 'g-ff-799', name: 'Front Field', type: 'field', active: true, order: 100, dtmFactor: 1, frost: true, frostOffset: 0 };
  const bs = [1, 2, 3, 4, 5, 6].map(n => ({ id: 'ff-bed-' + n, bed: String(n), gardenId: g.id, type: 'IG', orient: 'NS', w: 3.5, l: 20, active: true }));
  const ps = [
    P('ff-p1', 'ff-bed-1', 'tomato', '05-01', { tapeLines: 4, tapeLinesAt: T1 }),
    P('ff-p2', 'ff-bed-2', 'tomato', '05-01'),
    P('ff-p3', 'ff-bed-3', 'lettuce_head', '06-15'),
    P('ff-p4', 'ff-bed-4', 'cucumber', '05-15'),
    P('ff-p5', 'ff-bed-5', 'bean_bush', '05-15', { tapeLines: 5, tapeLinesAt: T1 }),
    P('ff-p6', 'ff-bed-6', 'bean_bush', '05-15', { tapeLines: 5, tapeLinesAt: T1 })
  ];
  let crops = usual(core.crops, 'tomato', 2);
  crops = usual(crops, 'lettuce_head', 3);
  const e799 = E.create({
    ...core,
    gardens: [...core.gardens, g],
    beds: [...core.beds, ...bs],
    plantings: [...core.plantings, ...ps],
    crops
  }, Lib);
  const day = D('07-02');
  const own = W.assumedBedLinesOn(e799, e799.bedOf('ff-bed-1'), day);
  const sameCrop = W.assumedBedLinesOn(e799, e799.bedOf('ff-bed-2'), day);
  const cropDef = W.assumedBedLinesOn(e799, e799.bedOf('ff-bed-3'), day);
  const gardenMode = W.assumedBedLinesOn(e799, e799.bedOf('ff-bed-4'), day);
  const emptyPlan = E.create({
    ...core,
    gardens: [...core.gardens, g],
    beds: [...core.beds, bs[3]],
    plantings: [...core.plantings, P('ff-only', 'ff-bed-4', 'cucumber', '05-15')]
  }, Lib);
  const unknown = W.assumedBedLinesOn(emptyPlan, emptyPlan.bedOf('ff-bed-4'), day);
  const emptyBed = W.assumedBedLinesOn(e799, e799.bedOf('ff-bed-1'), D('01-10'));
  return own.lines === 4 && own.assumed === false && own.from === 'planting'
    && sameCrop.lines === 4 && sameCrop.assumed === true && sameCrop.from === 'garden-crop'
    && cropDef.lines === 3 && cropDef.assumed === true && cropDef.from === 'crop'
    && gardenMode.lines === 5 && gardenMode.assumed === true && gardenMode.from === 'garden'
    && unknown.lines === null && unknown.assumed === false
    && emptyBed.lines === 0 && emptyBed.assumed === false;
});
check('zoneBedRatesOn sizes a valve with an unset bed (0.0935 in/hr per Toro line) while zoneFlowOn stays null and bad beds fail closed (#799)', () => {
  const g = { id: 'g-ff-rate', name: 'Front Field Rate', type: 'field', active: true, order: 101, dtmFactor: 1, frost: true, frostOffset: 0 };
  const bs = [1, 2, 3].map(n => ({ id: 'ffr-bed-' + n, bed: String(n), gardenId: g.id, type: 'IG', orient: 'NS', w: 3.5, l: 20, active: true }));
  const ps = [
    P('ffr-p1', 'ffr-bed-1', 'tomato', '05-01', { tapeLines: 4, tapeLinesAt: T1 }),
    P('ffr-p2', 'ffr-bed-2', 'tomato', '05-01')
  ];
  const eRate = E.create({
    ...core,
    gardens: [...core.gardens, g],
    beds: [...core.beds, ...bs],
    plantings: [...core.plantings, ...ps]
  }, Lib);
  const book = { setups: { [g.id]: { tape: tape.id } } };
  const z = { id: 'z-ffr', gardenId: g.id, beds: ['ffr-bed-1', 'ffr-bed-2', 'ffr-bed-3'] };
  const strictFlow = W.zoneFlowOn(eRate, z, tape.gpm, D('07-02'));
  const rates = W.zoneBedRatesOn(book, eRate, z, '2027-07-02');
  const b1 = rates.beds.find(x => x.bedId === 'ffr-bed-1');
  const b2 = rates.beds.find(x => x.bedId === 'ffr-bed-2');
  const b3 = rates.beds.find(x => x.bedId === 'ffr-bed-3');
  const inactiveEng = E.create({
    ...core,
    gardens: [...core.gardens, g],
    beds: [...core.beds, bs[0], { ...bs[1], active: false }],
    plantings: [...core.plantings, ...ps]
  }, Lib);
  const badInactive = W.zoneBedRatesOn(book, inactiveEng, { id: 'z-bad', gardenId: g.id, beds: ['ffr-bed-1', 'ffr-bed-2'] }, '2027-07-02');
  const noLenEng = E.create({
    ...core,
    gardens: [...core.gardens, g],
    beds: [...core.beds, bs[0], { ...bs[1], l: 0 }],
    plantings: [...core.plantings, ...ps]
  }, Lib);
  const badLen = W.zoneBedRatesOn(book, noLenEng, { id: 'z-bad2', gardenId: g.id, beds: ['ffr-bed-1', 'ffr-bed-2'] }, '2027-07-02');
  return strictFlow.gpm === null
    && rates.gpm > 0
    && b1.lines === 4 && b1.assumed === false && near(b1.inPerHour, 4 * 0.0935, 1e-6)
    && b2.lines === 4 && b2.assumed === true && near(b2.inPerHour, 4 * 0.0935, 1e-6)
    && b3.planted === false && b3.gpm === 0
    && badInactive.gpm === null
    && badLen.gpm === null;
});

// ── #1122: bed top widths and where each drip line lies ──
const BL = require(path.join(appDir, 'js/bedlines.js'));
const sameNums = (a, b, tol = 1e-6) => Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= tol);

check('#1122 expected example: 48 in bed, 42 in farm top, 2 tomato rows 24 in apart, 4 lines moved, 40 in bed top, count set to 3, and nothing else moves', () => {
  const gEx = { id: 'g-1122-ex', name: 'Top Test', type: 'field', active: true, order: 102, dtmFactor: 1, frost: true, frostOffset: 0 };
  const bedEx = { id: 'b-1122-1', bed: '1', gardenId: gEx.id, type: 'IG', orient: 'NS', w: 4, l: 40, active: true };
  const pEx = P('p-1122-tom', bedEx.id, 'tomato', '05-15', { rowsPerBed: 2, rowSp: 24, tapeLines: 4, tapeLinesAt: T1 });
  const basePlan = { ...core, gardens: [...core.gardens, gEx], beds: [...core.beds, bedEx], plantings: [...core.plantings, pEx] };
  const engBase = E.create(basePlan, Lib);
  const rBase = engBase.calc(engBase.planting(pEx.id));
  const yBase = engBase.yieldOf(engBase.planting(pEx.id), rBase);
  const flowBase = W.zoneFlowOn(engBase, { beds: [bedEx.id] }, tape.gpm, D('07-15'));

  // Set farm-wide bed top to 42 in
  const plan42 = { ...basePlan, settings: { ...basePlan.settings, bedTopIn: 42 } };
  const eng42 = E.create(plan42, Lib);
  const r42 = eng42.calc(eng42.planting(pEx.id));
  const R42 = BL.rowsAcross(eng42, eng42.bedOf(bedEx.id), eng42.planting(pEx.id));
  const T42 = BL.tapeOf(eng42, eng42.planting(pEx.id));
  const mid42 = T42.at.map(v => BL.tidy(v - T42.W / 2));

  // Move line 0 to 6 in from its row (-18 from middle)
  const moved = BL.at_(T42, R42, 0, 3);
  const typedHalf = BL.atTyped(T42, R42, 0, 5.5);
  const clampedEdge = BL.at_(T42, R42, 0, -5);
  const clampedNext = BL.at_(T42, R42, 0, 20);
  const opsMove = BL.placeOps(T42, moved.at);
  const pMoved = opsMove[0] && opsMove[0].after;
  const planMoved = { ...plan42, plantings: plan42.plantings.map(q => q.id === pEx.id ? pMoved : q) };

  // Set this bed's own top to 40 in: rows at 8 and 32, line 0 still 6 in from its row and 2 in from the edge
  const plan40 = { ...planMoved, beds: planMoved.beds.map(b => b.id === bedEx.id ? { ...b, topIn: 40 } : b) };
  const eng40 = E.create(plan40, Lib);
  const R40 = BL.rowsAcross(eng40, eng40.bedOf(bedEx.id), eng40.planting(pEx.id));
  const T40 = BL.tapeOf(eng40, eng40.planting(pEx.id));

  // Shrink top to 34 in so -18 falls off the top: shows usual places without rewriting p.tapeAt (Rule 10)
  const plan34 = { ...planMoved, beds: planMoved.beds.map(b => b.id === bedEx.id ? { ...b, topIn: 34 } : b) };
  const eng34 = E.create(plan34, Lib);
  const T34 = BL.tapeOf(eng34, eng34.planting(pEx.id));

  // Set count to 3: places are let go; one lies outside each row and one midway
  const opsCountRaw = W.linesOps(eng40, eng40.planting(pEx.id), 3, T2);
  const plan3Raw = { ...plan40, plantings: plan40.plantings.map(q => q.id === pEx.id ? opsCountRaw[0].after : q) };
  const eng3Raw = E.create(plan3Raw, Lib);
  const opsCount = BL.settlePlaces(eng40, eng3Raw, opsCountRaw);
  const plan3 = { ...plan40, plantings: plan40.plantings.map(q => q.id === pEx.id ? opsCount[0].after : q) };
  const eng3 = E.create(plan3, Lib);
  const T3 = BL.tapeOf(eng3, eng3.planting(pEx.id));

  // Back to usual removes tapeAt alone
  const opsReset = BL.placeOps(T40, null);
  const opsSameAsUsual = BL.placeOps(T40, T40.usual);

  // Plan shape and compact pack/unpack keep all three new fields (Row 6)
  const shapeOut = SH.check(plan40);
  const unpacked = IO.unpack(JSON.parse(JSON.stringify(IO.pack(plan40))));
  const unpackedBed = unpacked.beds.find(b => b.id === bedEx.id);
  const unpackedP = unpacked.plantings.find(q => q.bedId === bedEx.id && q.cropId === 'tomato');

  // Nothing else moves (rows, plants, yield, area, water flow)
  const r40 = eng40.calc(eng40.planting(pEx.id));
  const y40 = eng40.yieldOf(eng40.planting(pEx.id), r40);
  const flow40 = W.zoneFlowOn(eng40, { beds: [bedEx.id] }, tape.gpm, D('07-15'));

  return BL.topOf(eng42.bedOf(bedEx.id), eng42) === 42
    && R42.fits === true && sameNums(R42.at, [9, 33])
    && T42.n === 4 && T42.moved === false && sameNums(T42.at, [5, 13, 29, 37]) && sameNums(mid42, [-16, -8, 8, 16])
    && moved.said === '6 in from the row' && sameNums(moved.at, [3, 13, 29, 37])
    && typedHalf && sameNums(typedHalf.at, [3.5, 13, 29, 37])
    && clampedEdge.at[0] === 0.5 && clampedNext.at[0] === 12
    && opsMove.length === 1 && sameNums(pMoved.tapeAt, [-18, -8, 8, 16])
    && R40.W === 40 && sameNums(R40.at, [8, 32])
    && T40.moved === true && sameNums(T40.at, [2, 12, 28, 36]) && near(R40.at[0] - T40.at[0], 6, 1e-6) && near(T40.at[0], 2, 1e-6)
    && T34.moved === false && sameNums(T34.at, T34.usual) && sameNums(eng34.planting(pEx.id).tapeAt, [-18, -8, 8, 16])
    && opsCount[0].after.tapeLines === 3 && opsCount[0].after.tapeAt === undefined
    && T3.n === 3 && T3.moved === false && sameNums(T3.at, [4, 20, 36])
    && opsReset.length === 1 && opsReset[0].after.tapeAt === undefined && opsReset[0].after.tapeLines === 4
    && opsSameAsUsual.length === 1 && opsSameAsUsual[0].after.tapeAt === undefined
    && shapeOut.unknown.length === 0 && shapeOut.wrong.length === 0
    && unpacked.settings.bedTopIn === 42 && unpackedBed.topIn === 40 && sameNums(unpackedP.tapeAt, [-18, -8, 8, 16])
    && r42.rows === rBase.rows && r40.rows === rBase.rows && r40.plants === rBase.plants && r40.area === rBase.area
    && near(y40.units, yBase.units, 1e-9) && near(flow40.gpm, flowBase.gpm, 1e-9);
});

check('two crops side by side in one bed show the same lines from the header planting and write moves to it (Rule 8)', () => {
  const g8 = { id: 'g-1122-r8', name: 'Shared Bed', type: 'field', active: true, order: 103, dtmFactor: 1, frost: true, frostOffset: 0 };
  const b8 = { id: 'b-1122-r8', bed: '1', gardenId: g8.id, type: 'IG', orient: 'NS', w: 4, l: 40, active: true };
  const pA = P('p-1122-r8a', b8.id, 'tomato', '05-15', { ft: 20, rowsPerBed: 2, rowSp: 24, tapeLines: 4, tapeLinesAt: T1 });
  const pB = P('p-1122-r8b', b8.id, 'radish', '05-15', { ft: 20, startFt: 20, rowsPerBed: 4, rowSp: 9 });
  const e8 = E.create({ ...core, settings: { ...core.settings, bedTopIn: 42 }, gardens: [...core.gardens, g8], beds: [...core.beds, b8], plantings: [...core.plantings, pA, pB] }, Lib);
  const tA = BL.tapeOf(e8, e8.planting(pA.id));
  const tB = BL.tapeOf(e8, e8.planting(pB.id));
  const movedFromB = BL.at_(tB, tB.R, 0, 3);
  const ops = BL.placeOps(tB, movedFromB.at);
  return tA.by.id === pA.id && tB.by.id === pA.id
    && sameNums(tA.usual, tB.usual) && sameNums(tA.at, tB.at)
    && ops.length === 1 && ops[0].after.id === pA.id && sameNums(ops[0].after.tapeAt, [-18, -8, 8, 16]);
});

check('joined: moving a line on one device and changing the count on another keeps count and places from one side together (Row 1)', () => {
  const start = put(plan, [{ ...mateA, tapeLines: 4, tapeLinesAt: T1 }]);
  const devA = put(start, [{ ...mateA, tapeLines: 4, tapeLinesAt: T1, tapeAt: [-18, -8, 8, 16] }]);
  const devB = put(start, [{ ...mateA, tapeLines: 3, tapeLinesAt: T2 }]);
  const jAB = join(start, devA, devB).plantings.find(p => p.id === 'h0-a');
  const jBA = join(start, devB, devA).plantings.find(p => p.id === 'h0-a');
  const validPair = p => (p.tapeLines === 3 && p.tapeAt === undefined) || (p.tapeLines === 4 && sameNums(p.tapeAt, [-18, -8, 8, 16]));
  // Row 5: bed topIn and settings.bedTopIn changed on two devices are both kept
  const topA = { ...start, beds: start.beds.map(b => b.id === 'h0-bed-1' ? { ...b, topIn: 40 } : b) };
  const topB = { ...start, settings: { ...start.settings, bedTopIn: 42 } };
  const jTop = join(start, topA, topB);
  return validPair(jAB) && validPair(jBA)
    && M.TOGETHER['plantings[]'].some(g => g.includes('tapeLines') && g.includes('tapeLinesAt') && g.includes('tapeAt'))
    && jTop.beds.find(b => b.id === 'h0-bed-1').topIn === 40
    && jTop.settings.bedTopIn === 42;
});

check('a copy for a later succession drops drip line places alongside the count (Row 2)', () => {
  const eAt = withP(plan, [{ ...mateA, tapeLines: 4, tapeLinesAt: T1, tapeAt: [-18, -8, 8, 16] }]);
  const res = R.propose(eAt, { plantingId: 'h0-a', copy: true }, { bedId: 'h0-bed-4', date: D('08-01') }, {});
  // Also check replace -> waiting drops tapeAt (js/rails.js L547)
  const rep = R.share(eAt, { cropId: 'radish' }, { bedId: 'h0-bed-2', date: D('05-01') }, { by: 'replace' });
  const waited = rep && rep.replace && rep.replace.waiting.find(w => w.id === 'h0-a');
  return Boolean(res && res.p)
    && res.p.id !== 'h0-a'
    && res.p.tapeLines === undefined && res.p.tapeLinesAt === undefined && res.p.tapeAt === undefined
    && Boolean(waited) && waited.tapeLines === undefined && waited.tapeLinesAt === undefined && waited.tapeAt === undefined;
});

check('moving a line on a bed with only its crop usual count writes tapeAt alone and does not change Water (Row 3)', () => {
  const g3 = { id: 'g-1122-r3', name: 'Row3 Field', type: 'field', active: true, order: 104, dtmFactor: 1, frost: true, frostOffset: 0 };
  const bs3 = [1, 2, 3].map(n => ({ id: 'r3-bed-' + n, bed: String(n), gardenId: g3.id, type: 'IG', orient: 'NS', w: 4, l: 40, active: true }));
  const p1 = P('r3-p1', 'r3-bed-1', 'tomato', '05-01', { rowsPerBed: 2, rowSp: 24, tapeLines: 4, tapeLinesAt: T1 });
  const p2 = P('r3-p2', 'r3-bed-2', 'tomato', '05-01', { rowsPerBed: 2, rowSp: 24 });
  const p3 = P('r3-p3', 'r3-bed-3', 'tomato', '05-01', { rowsPerBed: 2, rowSp: 24 });
  const crops3 = usual(core.crops, 'tomato', 2);
  const plan3 = { ...core, gardens: [...core.gardens, g3], beds: [...core.beds, ...bs3], plantings: [...core.plantings, p1, p2, p3], crops: crops3 };
  const eBefore = E.create(plan3, Lib);
  const book3 = { setups: { [g3.id]: { tape: tape.id } } };
  const z3 = { id: 'z-r3', gardenId: g3.id, beds: bs3.map(b => b.id) };
  const day = D('07-02');
  const ratesBefore = W.zoneBedRatesOn(book3, eBefore, z3, `${year}-07-02`);
  const T2crop = BL.tapeOf(eBefore, eBefore.planting(p2.id), { date: day });
  const moved2 = BL.at_(T2crop, T2crop.R, 0, T2crop.at[0] - 2);
  const ops2 = BL.placeOps(T2crop, moved2.at);
  const afterP2 = ops2[0] && ops2[0].after;
  const eAfter = E.create({ ...plan3, plantings: plan3.plantings.map(q => q.id === p2.id ? afterP2 : q) }, Lib);
  const ratesAfter = W.zoneBedRatesOn(book3, eAfter, z3, `${year}-07-02`);
  return T2crop.n === 2 && T2crop.from === 'crop'
    && ops2.length === 1
    && Array.isArray(afterP2.tapeAt) && afterP2.tapeAt.length === 2
    && afterP2.tapeLines === undefined && afterP2.tapeLinesAt === undefined
    && W.assumedBedLinesOn(eBefore, eBefore.bedOf('r3-bed-2'), day).lines === 4
    && W.assumedBedLinesOn(eAfter, eAfter.bedOf('r3-bed-2'), day).lines === 4
    && W.assumedBedLinesOn(eAfter, eAfter.bedOf('r3-bed-3'), day).lines === 4
    && near(ratesAfter.gpm, ratesBefore.gpm, 1e-12);
});

check('loading an older backup without settings.bedTopIn keeps this device\'s farm top and bed tops (Row 4)', () => {
  const b0 = core.beds.find(b => b.type === 'IG');
  const facts = IO.note(null, 'beds', b0, { ...b0, topIn: 40 });
  const prevPlan = {
    ...core,
    settings: { ...core.settings, bedTopIn: 42 },
    beds: core.beds.map(b => b.id === b0.id ? { ...b, topIn: 40 } : b),
    lrfNext: { facts },
  };
  const olderBackup = { ...core, settings: { ...core.settings } };
  delete olderBackup.settings.bedTopIn;
  const carried = IO.carry(prevPlan, olderBackup);
  const newerBackup = { ...core, settings: { ...core.settings, bedTopIn: 38 } };
  const keptNewer = IO.carry(prevPlan, newerBackup);
  return carried.plan.settings.bedTopIn === 42
    && carried.notes.some(n => /bed top/i.test(n) && n.includes('42'))
    && carried.plan.beds.find(b => b.id === b0.id).topIn === 40
    && keptNewer.plan.settings.bedTopIn === 38;
});

check('moving bed keeps drip line places into an empty bed and drops them into an occupied bed (even with no own count)', () => {
  const withCount = { ...mateA, id: 'h0-mv-1', bedId: 'h0-bed-1', date: `${year}-05-01`, ft: 20, tapeLines: 4, tapeLinesAt: T1, tapeAt: [-18, -8, 8, 16] };
  const noCount = { ...alone, id: 'h0-mv-2', bedId: 'h0-bed-3', date: `${year}-05-01`, ft: 20, tapeAt: [-16, -8, 0, 8, 16] };
  const baseMv = { ...plan, plantings: [...plan.plantings, withCount, noCount] };
  const eBefore = E.create(baseMv, Lib);
  // Move withCount into empty h0-bed-4: kept
  const opEmpty = [{ before: withCount, after: { ...withCount, bedId: 'h0-bed-4' } }];
  const eEmpty = E.create({ ...baseMv, plantings: baseMv.plantings.map(q => q.id === withCount.id ? opEmpty[0].after : q) }, Lib);
  const settledEmpty = BL.settlePlaces(eBefore, eEmpty, BL.settleMoved(eEmpty, opEmpty));
  // Move withCount into occupied h0-bed-2 (held in May by mateA/mateB): dropped
  const opOcc = [{ before: withCount, after: { ...withCount, bedId: 'h0-bed-2' } }];
  const eOcc = E.create({ ...baseMv, plantings: baseMv.plantings.map(q => q.id === withCount.id ? opOcc[0].after : q) }, Lib);
  const settledOcc = BL.settleMoved(eOcc, opOcc);
  // Move noCount (has tapeAt, no tapeLines of its own) into occupied h0-bed-2: dropped
  const opNoCountOcc = [{ before: noCount, after: { ...noCount, bedId: 'h0-bed-2' } }];
  const eNoCountOcc = E.create({ ...baseMv, plantings: baseMv.plantings.map(q => q.id === noCount.id ? opNoCountOcc[0].after : q) }, Lib);
  const settledNoCountOcc = BL.settleMoved(eNoCountOcc, opNoCountOcc);
  return sameNums(settledEmpty[0].after.tapeAt, [-18, -8, 8, 16]) && settledEmpty[0].after.tapeLines === 4
    && settledOcc[0].after.tapeAt === undefined && settledOcc[0].after.tapeLines === undefined && settledOcc[0].after.tapeLinesAt === undefined
    && settledNoCountOcc[0].after.tapeAt === undefined;
});

check('releasing a row keeps drip line places, while changing row spacing drops them (Rules 11 and 12)', () => {
  const g11 = { id: 'g-1122-r11', name: 'Row11 Field', type: 'field', active: true, order: 105, dtmFactor: 1, frost: true, frostOffset: 0 };
  const b11 = { id: 'b-1122-r11', bed: '1', gardenId: g11.id, type: 'IG', orient: 'NS', w: 4, l: 40, active: true };
  const places = [-15, -3, 9, 21];
  const p0 = P('p-1122-r11', b11.id, 'lettuce_head', '05-01', { tapeLines: 4, tapeLinesAt: T1, tapeAt: places });
  const base11 = { ...core, gardens: [...core.gardens, g11], beds: [...core.beds, b11], plantings: [...core.plantings, p0] };
  const e0 = E.create(base11, Lib);
  const r0 = e0.calc(e0.planting(p0.id));
  const runOp = (after) => {
    const ops = [{ before: p0, after }];
    const e1 = E.create({ ...base11, plantings: base11.plantings.map(q => q.id === p0.id ? after : q) }, Lib);
    return BL.settlePlaces(e0, e1, ops)[0].after;
  };
  // Releasing one row writes raw rowSp and rowsPerBed without changing engine totalRows or rowSp -> kept
  const releasePatch = R.rowsChange(e0, e0.planting(p0.id), 0, r0.totalRows - 1, r0.totalRows);
  const afterRelease = runOp({ ...p0, ...releasePatch });
  // Changing row spacing -> dropped
  const afterRowSp = runOp({ ...p0, rowsPerBed: r0.totalRows, rowSp: r0.rowSp + 4 });
  // Changing dates, length, or plant spacing -> kept
  const afterDate = runOp({ ...p0, date: `${year}-05-10`, ft: 20, inRow: r0.inRow + 2 });
  // Changing crop -> dropped
  const afterCrop = runOp({ ...p0, cropId: 'radish' });
  // Step that itself sets new places alongside a rowSp change -> kept
  const newPlaces = [-16, -4, 8, 20];
  const afterExplicit = runOp({ ...p0, rowSp: r0.rowSp + 4, tapeAt: newPlaces });
  return releasePatch && releasePatch.rowSp === r0.rowSp
    && sameNums(afterRelease.tapeAt, places)
    && afterRowSp.tapeAt === undefined && afterRowSp.tapeLines === 4
    && sameNums(afterDate.tapeAt, places)
    && afterCrop.tapeAt === undefined
    && sameNums(afterExplicit.tapeAt, newPlaces);
});
check('a count or a row change that comes from elsewhere in the step lets the places go: another planting\'s press, a wider bed, Crop data\'s lines; Crop data\'s spacing keeps them (Rules 11 and 12)', () => {
  const g = { id: 'g-1122-else', name: 'Else Field', type: 'field', active: true, order: 106, dtmFactor: 1, frost: true, frostOffset: 0 };
  const bed = { id: 'b-1122-else', bed: '1', gardenId: g.id, type: 'IG', orient: 'NS', w: 4, l: 40, active: true };
  const places = [-15, -3, 9, 21];
  const world = (plantings, more = {}) => E.create({ ...core, gardens: [...core.gardens, g], beds: [...core.beds, more.bed || bed], plantings: [...core.plantings, ...plantings], crops: more.crops || core.crops }, Lib);
  // another planting in the bed is pressed: the bed's count changes from 4 to 3, the same count keeps them
  const head = P('p-1122-else-a', bed.id, 'tomato', '05-15', { ft: 20, rowsPerBed: 2, rowSp: 24, tapeLines: 4, tapeLinesAt: T1, tapeAt: places });
  const mate = P('p-1122-else-b', bed.id, 'radish', '05-15', { ft: 20, startFt: 20 });
  const two = world([head, mate]);
  const press = n => {
    const ops = W.linesOps(two, two.planting(mate.id), n, T2);
    return BL.settlePlaces(two, world([head, ops[0].after]), ops);
  };
  const three = press(3), four = press(4);
  const headAfter = three.find(o => o.after.id === head.id);
  // a bed widened in Edit layout gives a planting more rows: its places go in the same step
  const loose = P('p-1122-else-c', bed.id, 'lettuce_head', '05-01', { tapeLines: 4, tapeLinesAt: T1, tapeAt: places });
  const narrow = world([loose]), wideBed = { ...bed, w: 8 }, wide = world([loose], { bed: wideBed });
  const widened = BL.settlePlaces(narrow, wide, [{ kind: 'bed', before: bed, after: wideBed }]);
  const topped = BL.settlePlaces(narrow, world([loose], { bed: { ...bed, topIn: 40 } }), [{ kind: 'bed', before: bed, after: { ...bed, topIn: 40 } }]);
  // Crop data: the crop's usual lines are the planting's count, its spacing moves no line
  const borrowed = P('p-1122-else-d', bed.id, 'tomato', '05-01', { tapeAt: [-12, 12] });
  const crop = lines => usual(core.crops, 'tomato', lines);
  const e2 = world([borrowed], { crops: crop(2) });
  const cropOp = [{ kind: 'crop', before: crop(2).find(c => c.id === 'tomato'), after: crop(4).find(c => c.id === 'tomato') }];
  const relined = BL.settlePlaces(e2, world([borrowed], { crops: crop(4) }), cropOp);
  const spaced = world([borrowed], { crops: crop(2).map(c => (c.id === 'tomato' ? { ...c, rowSp: 16, rowsPerBed: 3 } : c)) });
  const kept = BL.settlePlaces(e2, spaced, cropOp);
  return two.calc(two.planting(head.id)) && three.length === 2 && headAfter && headAfter.after.tapeAt === undefined && headAfter.after.tapeLines === 4
    && four.length === 1
    && narrow.calc(narrow.planting(loose.id)).totalRows !== wide.calc(wide.planting(loose.id)).totalRows
    && widened.length === 2 && widened[1].before.id === loose.id && widened[1].after.tapeAt === undefined && widened[1].after.tapeLines === 4
    && topped.length === 1
    && relined.length === 2 && relined[1].after.tapeAt === undefined
    && kept.length === 1;
});

// ── setting up a zone: the beds pressed, the clock, the station and the longest run (js/zonesetup.js) ──
const Z = require(path.join(appDir, 'js/zonesetup.js'));
const zoneGarden = { id: 'g-zone', name: 'Row Garden', type: 'field', active: true, order: 98 }, zoneBeds = Array.from({ length: 12 }, (_, i) => ({ id: 'zb' + i, bed: 'R' + (i + 1), gardenId: 'g-zone', type: 'IG', orient: 'NS', w: 4, l: 20, active: true }));
// ten of the twelve beds are planted, on four lines each; the last two are open
const zoneEng = E.create({ ...core, gardens: [...core.gardens, zoneGarden], beds: [...core.beds, ...zoneBeds], plantings: [...core.plantings, ...zoneBeds.slice(0, 10).map(b => ({ id: 'zp-' + b.id, bedId: b.id, cropId: 'lettuce_head', date: `${year}-06-20`, tapeLines: 4, tapeLinesAt: `${year}-03-01T10:00:00.000Z` }))] }, Lib);
const zoneDay = `${year}-07-15`, ids = (from, to) => zoneBeds.slice(from, to).map(b => b.id), draftFor = (book, change = {}, id = '') => ({ ...Z.draftOf(zoneEng, book, 'g-zone', id), ...change, ...(change.beds ? { beds: new Set(change.beds) } : {}) });
const said = fn => { try { fn(); return ''; } catch (error) { return error.message; } };
const first = Z.saved(zoneEng, {}, draftFor({}, { beds: ids(0, 8), clock: '205', station: 3, longest: 60 }), 'z1');
check('eight beds of 20 ft with four lines each give 2.2 gal a minute on the farm\'s usual tape, and an hour of it 131 gal', () => {
  const now = Z.gives(zoneEng, {}, draftFor({}, { beds: ids(0, 8) }), zoneDay);
  return near(now.gpm, 2.176, 1e-9) && now.minutes === 60 && near(now.gallons, 130.56, 1e-9) && now.usual === 0 && Z.gives(zoneEng, {}, draftFor({}, { beds: ids(0, 8), longest: 30 }), zoneDay).gallons === now.gallons / 2;
});
check('an open bed counts with the lines most of the others have, and how many do is told', () => { const now = Z.gives(zoneEng, {}, draftFor({}, { beds: ids(8, 12) }), zoneDay); return near(now.gpm, 1.088, 1e-9) && now.usual === 2; });
check('of two counts as common, the smaller is taken for an open bed', () => Z.usualLines([4, 2, 4, 2, null]) === 2 && Z.usualLines([3, 4, 4]) === 4 && Z.usualLines([null, 0]) === null);
check('saved, a zone keeps its beds, clock, station and longest run, its garden takes the usual tape, and it is named by its station', () => first.zone.beds.join() === ids(0, 8).join() && first.zone.controller === '205' && first.zone.station === 3
  && W.readZoneLimits(first.zone).maxMinutes === 60 && first.zone.name === 'Station 3' && first.book.setups['g-zone'].tape === W.STANDARD.tapes && !first.book.standard);
const second = Z.saved(zoneEng, first.book, draftFor(first.book, { beds: ids(8, 12), clock: '205', station: 4 }), 'z2');
check('a station another zone has is refused, with that zone\'s name', () => /Station 3 already waters Station 3/.test(said(() => Z.saved(zoneEng, first.book, draftFor(first.book, { beds: ids(8, 12), clock: '205', station: 3 }), 'z2')))
  && Z.freeStation(first.book, { controllers: [{ name: '205', zones: [{ relay: 3 }, { relay: 5 }] }] }, '205') === 5 && Z.freeStation(second.book, null, '205') === 1);
check('a name the station gave it is given again as the station changes; a typed one stays', () => {
  const moved = Z.saved(zoneEng, second.book, { ...draftFor(second.book, {}, 'z2'), station: 6 }), named = Z.saved(zoneEng, second.book, { ...draftFor(second.book, {}, 'z2'), name: 'North end' });
  return moved.zone.name === 'Station 6' && Z.saved(zoneEng, named.book, { ...draftFor(named.book, {}, 'z2'), station: 7 }).zone.name === 'North end';
});
check('a bed pressed that another valve waters comes over to this one, and one valve waters it', () => {
  const next = Z.saved(zoneEng, second.book, draftFor(second.book, { beds: ids(7, 12) }, 'z2')).book;
  return next.zones.z1.beds.join() === ids(0, 7).join() && next.zones.z2.beds.join() === ids(7, 12).join() && next.zones.z1.station === 3;
});
check('a valve is never left with no bed, and a zone is not saved without one: naming none, it would water the whole garden', () => /no bed left/.test(said(() => Z.saved(zoneEng, second.book, draftFor(second.book, { beds: ids(0, 12) }, 'z2'))))
  && /Press the beds/.test(said(() => Z.saved(zoneEng, first.book, draftFor(first.book, { beds: [] }), 'z2'))));
check('a zone saved with no beds named waters every bed no other zone names, and gives up the ones that are pressed for another', () => {
  const whole = { ...first.book, zones: { z1: { ...first.book.zones.z1, beds: [] } } }, next = Z.saved(zoneEng, whole, draftFor(whole, { beds: ids(8, 12), clock: '205', station: 4 }), 'z2').book;
  return Z.draftOf(zoneEng, whole, 'g-zone', 'z1').beds.size === 12 && next.zones.z1.beds.join() === ids(0, 8).join() && Z.watersOf(zoneEng, { zones: { ...second.book.zones, z1: { ...first.book.zones.z1, beds: [] } } }, { ...first.book.zones.z1, beds: [] }).join() === ids(0, 8).join();
});
check('a zone changed on another device since the page opened is not written over', () => {
  const draft = draftFor(second.book, { beds: ids(8, 11) }, 'z2'), since = W.put(second.book, 'zones', { ...second.book.zones.z2, station: 9 });
  return /another device/.test(said(() => Z.saved(zoneEng, since, draft))) && said(() => Z.saved(zoneEng, second.book, draft)) === '';
});
check('taken off its clock, a zone names no station and keeps its beds', () => { const { zone } = Z.saved(zoneEng, second.book, { ...draftFor(second.book, {}, 'z2'), clock: '', station: '' }); return !('controller' in zone) && !('station' in zone) && zone.beds.length === 4; });
check('a typed flow takes the place of the tape, for this zone alone; a tape taken again takes the place of the typed flow', () => {
  const typed = Z.saved(zoneEng, second.book, { ...draftFor(second.book, {}, 'z2'), flow: 'typed', rate: 3, chosen: true }), open = Z.draftOf(zoneEng, typed.book, 'g-zone', 'z2');
  const back = Z.withKit(typed.book, open.kit, false);
  return !typed.book.setups['g-zone'] && typed.zone.rate === 3 && typed.book.zones.z1.rate === null && open.flow === 'typed' && Z.gives(zoneEng, typed.book, open, zoneDay).gpm === 3 && Z.draftOf(zoneEng, back, 'g-zone', 'z2').flow === 'tape';
});
check('a tape chosen on another device while the page was open is left as it is, and a pressure or a flow typed here is not kept over it', () => {
  const draft = draftFor(second.book, {}, 'z2'), since = Z.withKit(second.book, { ...draft.kit, tape: 'fc-12-022' }, false), typed = { ...draft, chosen: true, kit: { ...draft.kit, psi: 8 } };
  const bare = { ...second.book, setups: {} }, flow = { ...draftFor(bare, {}, 'z2'), flow: 'typed', rate: 3, chosen: true };
  return Z.saved(zoneEng, since, draft).book.setups['g-zone'].tape === 'fc-12-022' && Z.saved(zoneEng, second.book, typed).book.setups['g-zone'].psi === 8 && /drip tape was changed on another device/.test(said(() => Z.saved(zoneEng, since, typed)))
    && said(() => Z.saved(zoneEng, bare, flow)) === '' && /drip tape was changed on another device/.test(said(() => Z.saved(zoneEng, second.book, flow)));
});
check('a station still held by a zone of a garden that is gone from the farm, or no longer active, goes to the zone it is set for, and the old one lets go of it', () => {
  const old = { id: 'old', name: 'Old valve', gardenId: 'gone', beds: ['x'], maxMinutes: 40, controller: '205', station: 4 }, book = { ...first.book, zones: { ...first.book.zones, old } }, draft = draftFor(book, { beds: ids(8, 12), clock: '205', station: 4 });
  const next = Z.saved(zoneEng, book, draft, 'z2').book, off = { ...book, zones: { ...book.zones, old: { ...old, gardenId: core.gardens[0].id } } }, shown = zoneEng.plan.gardens.filter(g => g.id === 'g-zone');
  const resting = { ...zoneEng, plan: { ...zoneEng.plan, gardens: zoneEng.plan.gardens.map(g => (g.id === core.gardens[0].id ? { ...g, active: false } : g)) } };
  return next.zones.z2.station === 4 && JSON.stringify(next.zones.old) === JSON.stringify({ id: 'old', name: 'Old valve', gardenId: 'gone', beds: ['x'], maxMinutes: 40 })
    && /already waters Old valve/.test(said(() => Z.saved(zoneEng, off, draft, 'z2'))) && !('station' in Z.saved(resting, off, draft, 'z2', shown).book.zones.old);
});
check('a zone in a part of the farm left out keeps its station, and is not named to the one that asks for it', () => {
  const old = { id: 'old', name: 'Old valve', gardenId: core.gardens[0].id, beds: ['x'], controller: '205', station: 4 }, book = { ...first.book, zones: { ...first.book.zones, old } }, draft = draftFor(book, { beds: ids(8, 12), clock: '205', station: 4 });
  const why = said(() => Z.saved(zoneEng, book, draft, 'z2', zoneEng.plan.gardens.filter(g => g.id === 'g-zone')));
  return /a part you left out/.test(why) && !/Old valve/.test(why);
});
check('once its garden has a tape, a zone gives what the tape gives, whatever was typed for it before', () => {
  const book = W.put(first.book, 'zones', { ...first.book.zones.z1, rate: 9 });
  return near(W.zoneRateOn(book, zoneEng, book.zones.z1, E.s2d(zoneDay)).gpm, 2.176, 1e-9) && W.zoneRateOn({ ...book, setups: {} }, zoneEng, book.zones.z1, E.s2d(zoneDay)).gpm === 9;
});
check('used for the whole farm, a tape is the usual one from now on, and the other gardens\' own tapes stand', () => {
  const next = Z.withKit({ ...first.book, setups: { ...first.book.setups, other: { gardenId: 'other', tape: 'fc-12-045' } } }, { ...Z.kitOf(first.book, 'g-zone'), tape: 'fc-12-022' }, true);
  return next.standard.tapes === 'fc-12-022' && next.setups['g-zone'].tape === 'fc-12-022' && next.setups.other.tape === 'fc-12-045';
});
check('a zone under the regulator\'s lowest flow is told, and still saved', () => Z.warnings(first.book, draftFor(first.book, { beds: ids(8, 9) }), 0.272).some(x => /under the regulator/.test(x)) && Z.warnings(first.book, draftFor(first.book, {}, 'z1'), 2.176).length === 0
  && said(() => Z.saved(zoneEng, first.book, draftFor(first.book, { beds: ids(8, 9) }), 'z2')) === '');
check('past waterings are counted with their gallons before and after, those no planted bed can explain are left, and with none to change there is nothing to ask', () => {
  const run = (id, at, extra) => ({ id, job: JSON.stringify(['z1', at]), kind: 'run', gardenId: 'g-zone', zoneId: 'z1', beds: ids(0, 8), label: 'Station 3', at, entered: `${year}-07-15T13:00:00.000Z`, status: 'Completed', elapsed: 60, planned: null, meter: null, rate: 1, source: 'Grower observation', ...extra });
  const old = run('zr0', `${year - 1}-07-01T12:00:00.000Z`), book = { ...first.book, reports: { zr1: run('zr1', `${year}-07-14T12:00:00.000Z`), zr0: old } }, asked = Z.past(zoneEng, book, 'g-zone');
  return asked.runs === 1 && asked.left === 1 && asked.before === 60 && near(asked.after, 130.56, 1e-6) && Z.past(zoneEng, asked.book, 'g-zone') === null && !book.reports.zr1.flow && asked.book.reports.zr0 === old;
});

// ── a bed's card: its lines set by hand (#1490) ──
const rowsOf = (at, W = 42) => ({ W, n: at.length, gap: at.length > 1 ? at[1] - at[0] : 0, at });
const TWO = rowsOf([9, 33]), FIVE = rowsOf([5, 13, 21, 29, 37]);
check('a bed taken from 4 lines to 2 has half the gallons a minute, and the same inches take twice as long; no other bed changes', () => {
  const field = { id: 'g-1490', name: 'Line Field', type: 'field', active: true, order: 107, dtmFactor: 1, frost: true, frostOffset: 0 };
  const two = ['1', '2'].map(n => ({ id: `b-1490-${n}`, bed: n, gardenId: field.id, type: 'IG', orient: 'NS', w: 4, l: 50, active: true }));
  const held = two.map((b, i) => P(`p-1490-${i}`, b.id, 'tomato', '05-15', { rowsPerBed: 2, rowSp: 24, tapeLines: 4, tapeLinesAt: T1 }));
  const world = plantings => E.create({ ...core, gardens: [...core.gardens, field], beds: [...core.beds, ...two], plantings: [...core.plantings, ...plantings] }, Lib);
  const before = world(held), day = D('07-15'), R = BL.rowsAcross(before, two[0], before.planting('p-1490-0'));
  const raw = BL.layOps(before, before.planting('p-1490-0'), BL.laid(BL.usual(2, R), R), R, day, T2);
  const put = list => world(held.map(q => { const op = list.find(o => o.after.id === q.id); return op ? op.after : q; }));
  const after = put(BL.settlePlaces(before, put(raw), raw)), gpm = (e, b) => W.zoneFlowOn(e, { beds: [b.id] }, tape.gpm, day).gpm;
  const minutes = e => 1 / W.inchesOver(gpm(e, two[0]), 200);   // for one inch over 200 sq ft
  const same = e => { const r = e.calc(e.planting('p-1490-0')); return JSON.stringify([r.first, r.last, r.plants, r.len, r.rows, r.rowSp]); };
  return raw.length === 1 && near(gpm(after, two[0]), gpm(before, two[0]) / 2, 1e-9) && near(minutes(after), minutes(before) * 2, 1e-9) && gpm(after, two[1]) === gpm(before, two[1])
    && same(after) === same(before);
});
check('a bed saved with 6 lines is watered at 6 and still says 6, in a plan opened, packed and drawn', () => {
  const six = withP(plan, [{ ...alone, tapeLines: 6, tapeLinesAt: T2 }]), p = six.planting(alone.id), on = +six.occupancyFrom(p, six.calc(p));
  const again = IO.unpack(JSON.parse(JSON.stringify(IO.pack(six.plan)))).plantings.find(q => q.bedId === alone.bedId && q.cropId === alone.cropId && q.tapeLines);
  return W.bedLinesOn(six, six.bedOf(p.bedId), on).lines === 6 && BL.tapeOf(six, p, { date: on }).n === 6 && again.tapeLines === 6;
});
check('where 1, 2, 3 and 4 lines usually lie over two rows: midway or beside a row, inside, outside with one midway, both sides', () => {
  const at = n => BL.laid(BL.usual(n, TWO), TWO);
  return sameNums(at(1), [21]) && sameNums(at(2), [13, 29]) && sameNums(at(3), [5, 21, 37]) && sameNums(at(4), [5, 13, 29, 37]);
});
check('on the rows or between them: each side lays lines that are told as that side, 4 at most, inside the bed and apart', () => {
  for (const R of [TWO, rowsOf([9, 21, 33]), rowsOf([6, 16, 26, 36]), FIVE, rowsOf([3, 9, 15, 21, 27, 33, 39])]) for (const side of ['rows', 'between']) for (const usualCount of [null, 2, 4, 6]) {
    const { n, at } = BL.onSide(side, R, usualCount, W.MOST_LINES);
    if (n !== at.length || n < 1 || n > 4 || BL.sideOf(at, R) !== side || at.some((v, i) => v < 1 || v > R.W - 1 || (i && v - at[i - 1] < 1))) return false;
  }
  return BL.onSide('between', TWO, 4, 4).n === 1 && BL.onSide('rows', TWO, null, 4).n === 4 && BL.onSide('rows', TWO, 2, 4).n === 2;
});
check('a line goes a whole inch at a time on its own side of the row, from the row itself to midway, and stops at the next line and the edge of the bed', () => {
  const walk = (at, i, by, side) => { const out = []; for (let k = 0, now = at; k < 40; k++) { now = BL.nudge(now, TWO, i, by, side); if (!now) break; out.push(now[i]); } return out; };
  return sameNums(walk([13, 29], 0, -1), [12, 11, 10, 9]) && sameNums(walk([9, 29], 0, 1, -1), [8, 7, 6, 5, 4, 3, 2, 1, 0.5]) && sameNums(walk([13, 37], 0, 1), [14, 15, 16, 17, 18, 19, 20, 21])
    && sameNums(walk([12.5, 37], 0, 1), [13, 14, 15, 16, 17, 18, 19, 20, 21]) && walk([5, 13, 16, 37], 1, 1).every(v => v <= 15) && walk([5, 13], 0, -1).pop() === 9
    && sameNums(walk([5, 21], 1, -1, -1), [22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33]) && sameNums(walk([5, 21], 1, -1, 1), [20, 19, 18, 17, 16, 15, 14, 13, 12, 11, 10, 9]);
});
check('the same lines over a crop\'s other bed keep their inches from the row, or midway; where they would fall off it they lie where they usually do', () => {
  const wide = rowsOf([12, 36], 48), tight = rowsOf([6, 24], 30);
  return sameNums(BL.carried([6, 21, 36], TWO, wide), [9, 24, 39]) && sameNums(BL.carried([6, 21, 36], TWO, tight), [3, 15, 27]) && sameNums(BL.carried([1, 21], TWO, tight), BL.laid(BL.usual(2, tight), tight))
    && sameNums(BL.carried([6, 36], TWO, FIVE), BL.laid(BL.usual(2, FIVE), FIVE));
});
check('lines moved in a bed that borrows its count write places alone; one crop\'s beds are one planting for each soil bed of that garden', () => {
  const e = withP(plan, []), day = D('05-20'), T = BL.tapeOf(e, e.planting('h0-a'), { date: day }), places = T.at.map(v => v + 0.5), ops = BL.layOps(e, e.planting('h0-a'), places, T.R, day, T2);
  const of = BL.cropBeds(e, e.planting('h0-a'), day), home = e.bedOf('h0-bed-2').gardenId;
  return ops.length === 1 && ops[0].after.tapeLines === ops[0].before.tapeLines && ops[0].after.tapeLinesAt === ops[0].before.tapeLinesAt && Array.isArray(ops[0].after.tapeAt)
    && of.some(p => p.id === 'h0-a') && new Set(of.map(p => p.bedId)).size === of.length && of.every(p => p.cropId === e.planting('h0-a').cropId && e.bedOf(p.bedId).gardenId === home);
});
finished = true;

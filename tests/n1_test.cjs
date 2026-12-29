'use strict';
/* N1, Starting and nursery: nothing moves with nothing typed, and each new figure moves only what it is typed for.
 *   1. The farm with nothing typed, worked out with this build's scripts and with the build before's, planting by planting: the
 *      sowing, potting-up, hardening-off and planting days; cells, trays, seed (counted and by weight), plants to buy, bulbs; the
 *      bench room each planting takes on every day it is on a bench; Seeds' order rows; Nursery's supplies and mix. No difference.
 *   2. The three figures N1 adds, each only where typed: a crop's own spare (crops[].spare), a variety's own seeds a cell
 *      (varieties[].spc), a cell of several seeds kept as one station (crops[].station). Each moves its own crop's (or variety's)
 *      cells or seed and nothing else, and no date.
 *   3. A plan holding them reads in the build before (it ignores them: its figures are its own without them), and comes back
 *      the same from a backup and from the compact plan.
 * Every subject is found on the plan given: a transplanted crop sown several seeds a cell, with varieties.
 * usage: node n1_test.cjs <app-dir> <plan.json> <dir of the build before's js>
 */
const path = require('path'), fs = require('fs');
const [app, planFile, OLD, preNursery = OLD] = process.argv.slice(2);
const results = []; let finished = false;
const check = (name, ok, detail) => { results.push({ name, ok: !!ok, ...(ok ? {} : { detail }) }); };
process.on('exit', () => {
  const failed = results.filter(r => !r.ok);
  if (!finished) failed.push({ name: 'the test ran to its end', ok: false });
  console.log(JSON.stringify({ passed: results.length - failed.filter(f => f.name !== 'the test ran to its end').length, of: results.length, failed: failed.map(f => ({ name: f.name, detail: f.detail })) }));
});
global.window = global;
const req = f => require(path.resolve(app, 'js', f));
const Lib = req('library.js'), Sow = req('sowing.js'); global.LRFSowing = Sow;
const E = req('engine.js'), IO = req('planio.js'), SL = req('seedlib.js'), N = req('nursery.js');
// the build before's scripts, each with the sowing rules it shipped with
const oldReq = f => { const file = path.resolve(OLD, f); delete require.cache[file]; return require(file); };
const Sow0 = oldReq('sowing.js'); global.LRFSowing = Sow0;
const E0 = oldReq('engine.js'), SL0 = oldReq('seedlib.js'), N0 = oldReq('nursery.js');
global.LRFSowing = Sow;
const raw = JSON.parse(fs.readFileSync(planFile, 'utf8'));
const plan = raw.format ? IO.unpack(raw) : IO.split(raw).core, year = +plan.settings.year;
const clone = x => JSON.parse(JSON.stringify(x));
const D = d => (d && !Number.isNaN(+d) ? E.d2s(d) : '');

const normOld = require('./material_held.cjs').normalizeOld;
/** What one planting needs in the nursery and on Seeds, as an engine reads it. */
function sig(e, p, adjustOld = false) {
  const r = adjustOld ? normOld(e, p, e.calc(p)) : e.calc(p);
  if (!r) return 'none';
  return [D(r.plannedSow), D(r.sow), D(e.potUpDate(r)), D(e.hardenStart(r)), D(r.field), r.cells, +(r.trays || 0).toFixed(9), r.seeds, +(r.seedG || 0).toFixed(6), r.buy || 0, r.bulbs || 0].join('|');
}
/** The bench room each planting takes, day by day, from the engine's own bench items. */
function bench(e) {
  const out = [];
  for (const it of e.benchItems()) {
    const days = [];
    for (let d = new Date(it.from); d < it.to; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) { const u = it.kind === 'prop' ? e.propOf(it.r, d) : { kind: it.kind, eq: it.eq }; days.push(u ? `${u.kind}:${(+u.eq).toFixed(6)}` : '-'); }
    out.push(`${it.p.id}|${it.kind}|${D(it.from)}|${D(it.to)}|${days.join(',')}`);
  }
  return out.sort();
}
const orders = (e, sl) => sl.required(e, { year }).rows.map(r => [r.key, r.unit, +(+r.total).toFixed(6), +(+r.toSow).toFixed(6)].join('|')).sort();
const supplies = (e, n) => { const s = n.supplies(e, year, (e.plan.lrfNext || {}).supplies || null); return [...s.rows.filter(r => !r.pockets).map(r => [r.id, r.need, r.buy, r.mixCuFt == null ? '' : (+r.mixCuFt).toFixed(6)].join('|')), `mix|${(+s.mix.need).toFixed(6)}|${s.mix.bags}`].sort(); };
const differ = (a, b) => { const out = []; for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) out.push([a[i], b[i]]); return out; };

// ── 1. nothing typed: every figure is the build before's ──
const now = E.create(plan, Lib), was = E0.create(plan, Lib);
const plantings = plan.plantings.filter(p => now.calc(p));
check('the plan has plantings sown in trays, potted up, in towers, live trays and bought in', plantings.some(p => now.calc(p).sowing) && plantings.some(p => now.calc(p).c.prop === 'potup') && plantings.some(p => now.calc(p).tw) && plantings.some(p => now.calc(p).rack) && plantings.some(p => now.calc(p).boughtIn), null);
const moved = plantings.filter(p => sig(now, p) !== sig(was, p, true));
check(`nothing typed: every planting's sowing, potting-up, hardening and planting days, cells, trays, seed, plants and bulbs are the build before's (${plantings.length} plantings)`, plantings.length > 600 && !moved.length, moved.slice(0, 3).map(p => [p.id, sig(was, p, true), sig(now, p)]));
const b1 = bench(now), b0 = bench(was);
check(`nothing typed: the bench room of every planting, day by day, is the build before's (${b1.length} spans)`, b1.length > 100 && !differ(b0, b1).length, differ(b0, b1).slice(0, 2));
const o1 = orders(now, SL), o0 = orders(was, SL0);
check(`nothing typed: Seeds' order rows are the build before's (${o1.length} rows)`, o1.length > 50 && !differ(o0, o1).length, differ(o0, o1).slice(0, 3));
const s1 = supplies(now, N), s0 = supplies(was, N0);
check(`nothing typed: Nursery's supplies and mix, carrying trays aside, are the build before's (${s1.length} rows)`, s1.length > 4 && !differ(s0, s1).length, differ(s0, s1).slice(0, 3));

// ── 1b. the same on plans with figures typed in their old homes, and with the farm's own figures absent or zero ──
// The made-up farm has nothing typed on its crops' nursery figures, so a build that stopped reading one would pass part 1. These
// plans type them: crops (germination, tray, seeds a cell, nursery weeks, potting up, pot size, pots a carrier, days in rockwool),
// varieties (germination, nursery days that differ in the field and under cover), the farm's germination and spare, Supplies'
// pots a carrier; then the farm with no germination or spare set at all; then a spare of 0.
const D2 = d => (d && !Number.isNaN(+d) ? E.d2s(d) : '');
function full(e, sl, n, adjustOld = false) {
  const rows = [];
  for (const p of e.plan.plantings) { const r = adjustOld ? normOld(e, p, e.calc(p)) : e.calc(p); rows.push(p.id + '|' + (!r ? 'none' : JSON.stringify([D2(r.plannedSow), D2(r.sow), D2(e.potUpDate(r)), D2(e.hardenStart(r)), D2(r.field), r.cells, r.trays, r.seeds, r.seedG, r.buy, r.bulbs, r.plants, r.sowing ? [r.sowing.cells, r.sowing.seeds, r.sowing.trays, r.sowing.potUpCells, r.sowing.expectedPlants, r.sowing.buffer, r.sowing.germination] : null]))); }
  const req = sl.required(e, { year }), date = (k, v) => (v instanceof Date ? D2(v) : v);
  // carrying trays are left out: how they are counted changed, and part 6 holds them to the benches' count
  const supText = (k, v) => {
    if (k === 'pockets') return undefined;
    if (k === 'rows' && Array.isArray(v)) return v.filter(r => !r.pockets).map(({ assumed: _a, benches: _b, ...r }) => r);
    if (v instanceof Date) return D2(v);
    if (k === 'how' && Array.isArray(v) && v.length === 1 && v[0] && (v[0].text === 'one under each rockwool sheet, at the most at once' || v[0].text === 'in use, one under each rockwool sheet, at the most at once')) {
      return [{ n: v[0].n, text: 'in use at once, at the most', on: v[0].on }, { n: 1, text: 'under each rockwool sheet', aside: true }];
    }
    return v;
  };
  return { rows, bench: bench(e), orders: req.rows.map(r => JSON.stringify(r, date)).sort(), supplies: JSON.stringify(n.supplies(e, year, (e.plan.lrfNext || {}).supplies || null), supText) };
}
{
  const used = new Set(plan.plantings.map(p => p.cropId)), libTP = Lib.crops.filter(c => c.method === 'TP' && !c.micro && used.has(c.id) && c.gh > 0).map(c => c.id);
  const typed = clone(plan), own = (id, o) => { const r = (typed.crops = typed.crops || []).find(c => c.id === id); if (r) Object.assign(r, o); else typed.crops.push({ id, ...o }); };
  const figs = [{ germ: 70, tray: 128, spc: 4, gh: 5 }, { prop: 'potup', potUpWk: 3, potSize: 4, perCarrier: 15 }, { germ: 92, gh: 3.5, rockwoolDays: 18 }, { gh: 8, spc: 3 }, { tray: 50, spc: 2 }];
  libTP.slice(0, figs.length).forEach((id, i) => own(id, figs[i]));
  typed.settings = { ...typed.settings, germ: 80, buffer: 15 };
  typed.varieties.forEach((v, i) => { if (i % 3) return; v.germ = 75 + (i % 20); v.gh = 4.5; v.environmentDefaults = { v: 1, field: { gh: 4.5 }, greenhouse: { gh: 6 } }; });
  typed.lrfNext = { ...(typed.lrfNext || {}), supplies: { pockets: 15 } };
  const bare = clone(plan); delete bare.settings.germ; delete bare.settings.buffer;
  const zero = clone(plan); zero.settings.buffer = 0;
  // the fifth: varieties with a bare gh only (which the engine does not read) or field days only, crops with plantingMaterial said
  // outright, some plantings bought in for themselves, and the farm's figures stored as strings
  const odd = clone(plan); let j = 0, q = 0;
  for (const v of odd.varieties) { j++; if (j % 4 === 0) { v.gh = 7; delete v.environmentDefaults; } else if (j % 4 === 1) v.environmentDefaults = { v: 1, field: { gh: 3 } }; }
  const ownO = (id, o) => { const r = (odd.crops = odd.crops || []).find(c => c.id === id); if (r) Object.assign(r, o); else odd.crops.push({ id, ...o }); };
  if (libTP[0]) ownO(libTP[0], { plantingMaterial: 'seed', method: 'TP', prop: 'pot' });
  if (libTP[1]) ownO(libTP[1], { plantingMaterial: 'plant' });
  for (const p of odd.plantings) if (q++ % 7 === 0) p.startedFrom = 'plant';
  odd.settings = { ...odd.settings, buffer: '12', germ: '90' };
  const splitBed = plan.beds.find(b => now.isSoilBed(b) && b.active !== false);
  const splitCrop = Lib.crops.find(c => c.method === 'TP' && !c.micro && c.plantingMaterial !== 'plant' && (c.plantingMaterial || c.material) !== 'bulb');
  const probePlan = splitBed && splitCrop ? (() => {
    const c = { ...splitCrop, tray: 128, gh: 4, startDays: 28 };
    const va = { id: 'p-va', cropId: c.id, name: 'A', germ: 90 }, vb = { id: 'p-vb', cropId: c.id, name: 'B', germ: 70 };
    const pa = { id: 'p-a', cropId: c.id, varietyId: va.id, bedId: splitBed.id, date: `${year}-05-15`, ft: 2, startFt: 0, rowsPerBed: 2, inRow: 12, rowSp: 12, sowRounding: 'row' };
    const pb = { id: 'p-b', cropId: c.id, varietyId: vb.id, bedId: splitBed.id, date: `${year}-05-15`, ft: 2, startFt: 2, rowsPerBed: 2, inRow: 12, rowSp: 12, sowRounding: 'row' };
    const next = { ...(plan.lrfNext || {}) };
    delete next.trays;
    return { ...plan, lrfNext: next, crops: [...(plan.crops || []).filter(x => x.id !== c.id), c], varieties: [...plan.varieties, va, vb], plantings: [pa, pb] };
  })() : null;
  const oldSharesDiffGerm = !probePlan || (() => {
    global.LRFSowing = Sow0;
    try {
      const ep = E0.create(probePlan, Lib), ra = ep.calc(probePlan.plantings[0]), rb = ep.calc(probePlan.plantings[1]);
      return !!(ra && rb && ra.sowing && rb.sowing && ra.sowing.trayGroup && ra.sowing.trayGroup === rb.sowing.trayGroup);
    } finally {
      global.LRFSowing = Sow;
    }
  })();
  const typedForOld = oldSharesDiffGerm ? typed : { ...typed, lrfNext: { ...(typed.lrfNext || {}), trays: 'variety' } };
  for (const [name, pl, plOld] of [['figures typed in their old homes', typedForOld, typedForOld], ['no farm germination or spare set', bare, bare], ['a farm spare of 0', zero, zero], ['bare and field-only nursery days, materials said outright, plantings bought in, the farm\'s figures as text', odd, odd]]) {
    const a = full(E0.create(plOld, Lib), SL0, N0, true), b = full(E.create(pl, Lib), SL, N);
    const bad = ['rows', 'bench', 'orders'].map(k => [k, differ(a[k], b[k])]).filter(x => x[1].length);
    if (a.supplies !== b.supplies) bad.push(['supplies', 1]);
    check(`${name}: every planting's days, cells, trays, seed, plants to buy, its sowing, its bench room day by day, Seeds' orders and Nursery's supplies are the build before's (${a.rows.length} plantings, ${a.bench.length} bench spans)`,
      libTP.length >= figs.length && a.rows.length > 600 && !bad.length, bad.map(x => [x[0], Array.isArray(x[1]) ? x[1].slice(0, 2) : x[1]]));
  }
}

// ── 2. each new figure moves only where it is typed ──
// (one with no tower plantings: rockwool sheets are shared between crops sown the same day, so a tower crop's cells move others' share of a sheet)
const scallion = now.crops().find(c => c.method === 'TP' && +c.spc > 1 && !c.micro && now.varietiesOf(c.id).length > 1 && plantings.filter(p => p.cropId === c.id && now.calc(p).sowing).length > 1 && !plantings.some(p => p.cropId === c.id && now.calc(p).tw));
check('the plan has a transplanted crop sown several seeds a cell, with varieties and sowings', !!scallion, null);
if (!scallion) { finished = true; process.exit(0); }
const withCrop = change => { const p2 = clone(plan), own = (p2.crops || []).find(c => c.id === scallion.id); if (own) Object.assign(own, change); else (p2.crops = p2.crops || []).push({ id: scallion.id, ...change }); return p2; };
const only = (e2, mine, fields) => {
  const wrong = [], mineMoved = [];
  for (const p of plantings) {
    const a = now.calc(p), b = e2.calc(e2.planting(p.id)), A = sig(now, p).split('|'), B = sig(e2, e2.planting(p.id)).split('|');
    if (!mine(p, a)) { if (A.join('|') !== B.join('|')) wrong.push([p.id, A.join('|'), B.join('|')]); continue; }
    if (A.slice(0, 5).join('|') !== B.slice(0, 5).join('|')) wrong.push([p.id, 'a date moved']);
    if (fields.some(i => A[i] !== B[i])) mineMoved.push(p.id);
    void b;
  }
  return { wrong, mineMoved };
};
// spare: more cells for its own sowings, nothing else
{
  const e2 = E.create(withCrop({ spare: 40 }), Lib), r = only(e2, (p, a) => p.cropId === scallion.id && !!a.sowing, [5, 7]);
  check(`a crop's own spare (${scallion.name}, 40%) moves its cells and seed, no date, and nothing of any other crop`, r.mineMoved.length > 0 && !r.wrong.length, r.wrong.slice(0, 3));
}
// spare on plants bought in: more plants to buy, for that crop only
{
  const bought = plantings.find(p => now.calc(p).boughtIn && now.calc(p).buy > 0), id = bought && bought.cropId;
  const p2 = clone(plan), own = id && (p2.crops || []).find(c => c.id === id);
  if (own) own.spare = 40; else if (id) (p2.crops = p2.crops || []).push({ id, spare: 40 });
  const e2 = E.create(p2, Lib), more = id ? plantings.filter(p => p.cropId === id && now.calc(p).boughtIn).every(p => e2.calc(e2.planting(p.id)).buy > now.calc(p).buy) : false;
  const rest = plantings.filter(p => p.cropId !== id).every(p => sig(e2, e2.planting(p.id)) === sig(now, p));
  check('a crop bought in with its own spare (40%) buys more plants, and nothing of any other crop moves', !!bought && more && rest, id);
}
// station: no cells over for germination; seed is the cells times the seeds a cell
{
  const e2 = E.create(withCrop({ station: true }), Lib), r = only(e2, (p, a) => p.cropId === scallion.id && !!a.sowing, [5, 7]);
  const p = plantings.find(q => q.cropId === scallion.id && now.calc(q).sowing && now.calc(q).sowing.cells > 50), s = e2.calc(e2.planting(p.id)).sowing;
  check(`one station a cell (${scallion.name}) sows the buffered plants in whole rows, no cells over for germination, and moves nothing else`, r.mineMoved.length > 0 && !r.wrong.length && s.station === true && s.minimumCells === s.bufferedPlants && s.cells < now.calc(p).sowing.cells,
    { wrong: r.wrong.slice(0, 3), s: s && [s.minimumCells, s.bufferedPlants, s.cells, now.calc(p).sowing.cells] });
  const e3 = E.create(withCrop({ station: true, spc: 1 }), Lib), r3 = only(e3, (q, a) => q.cropId === scallion.id && !!a.sowing, [5, 6, 7]);
  check('one station a cell does nothing where a cell holds one seed', !(e3.calc(e3.planting(p.id)).sowing || {}).station && r3.wrong.every(w => w[1] !== 'a date moved'), null);
}
// a variety's seeds a cell: that variety's seed only
{
  const v = now.varietiesOf(scallion.id).find(x => plantings.some(p => p.varietyId === x.id && now.calc(p).sowing));
  const p2 = clone(plan), rec = p2.varieties.find(x => x.id === v.id); rec.spc = 6;
  // (its sowings now stand in trays of their own: the crop's other varieties sown the same day keep their cells and seed, and their
  // share of the trays they shared is worked out again, which is said on the card before the figure is taken)
  const e2 = E.create(p2, Lib), r0 = only(e2, p => p.varietyId === v.id, [7]);
  const r = { mineMoved: r0.mineMoved, wrong: r0.wrong.filter(w => { const q = plan.plantings.find(x => x.id === w[0]); if (!q || q.cropId !== scallion.id || w[1] === 'a date moved') return true; const A = w[1].split('|'), B = w[2].split('|'); return A.some((x, i) => i !== 6 && x !== B[i]); }) };
  const cellsSame = plantings.filter(p => p.varietyId === v.id).every(p => now.calc(p).cells === e2.calc(e2.planting(p.id)).cells);
  check(`a variety's own seeds a cell (${v.name}, 6) moves its own seed only: no cell, no date, nothing of another variety`, r.mineMoved.length > 0 && !r.wrong.length && cellsSame, r.wrong.slice(0, 3));
}
// Whole nursery days have their own exact date. Older week-only records retain the earlier calculation.
{
  const sample = plantings.find(p => { const r = now.calc(p); return r && r.kind === 'bed' && r.sow && r.c.method === 'TP'; });
  const raw = clone(plan), id = sample.cropId, v = { id: 'interval-check', cropId: id, name: 'Interval check' };
  const planting = { ...sample, date: year + '-05-30', varietyId: v.id };
  delete planting.growingDefaults; delete planting.done; delete planting.sowOn;
  raw.varieties = [...raw.varieties, v]; raw.plantings = [planting];
  const crop = { ...(raw.crops.find(c => c.id === id) || { id }), gh: 29 / 7 };
  raw.crops = [...raw.crops.filter(c => c.id !== id), crop];
  const sow = (engine, p = planting) => D(engine.create(raw, Lib).calc(p).sowDefault);
  const old = sow(E0);
  crop.startDays = 29;
  check('29 days typed for a crop gives May 1 for a May 30 planting', sow(E) === year + '-05-01' && old !== sow(E), { old, sow: sow(E) });
  const frozen = { ...planting, growingDefaults: { v: 1, cropId: id, crop: { gh: { present: true, value: 29 / 7 } } } };
  check('a planting that kept its earlier weeks keeps its historical sowing date', sow(E, frozen) === old, sow(E, frozen));
  v.environmentDefaults = { v: 1, field: { gh: 61 / 7, startDays: 61 }, greenhouse: { gh: 61 / 7, startDays: 61 } };
  planting.date = year + '-05-01';
  check("the variety's 61 days takes precedence and puts sowing on March 1", sow(E) === year + '-03-01', sow(E));
  for (const k of ['field','greenhouse']) v.environmentDefaults[k] = { gh: 4.25 };
  check('legacy fractional weeks on a variety retain its original date over an exact crop interval', sow(E) === sow(E0), { before: sow(E0), after: sow(E) });
}
// Physical stocks of 10- and 15-pot carriers are counted separately at the peak of each size's use.
{
  const lots = N.carrierLots(now, now.benchItems());
  const p = clone(plan), chosen = lots[0].cropId, sample = now.plan.plantings.find(x => x.cropId === chosen && now.calc(x).sowing);
  const second = { ...now.crop(chosen), id: 'second-potted-crop', name: 'Second potted crop' };
  const extra = { ...sample, id: 'another-potted-planting', cropId: second.id }; delete extra.varietyId; delete extra.growingDefaults;
  p.crops.push(second); p.plantings.push(extra);
  p.crops = [...p.crops.filter(c => c.id !== chosen), { ...(p.crops.find(c => c.id === chosen) || { id: chosen }), carrierSize: 10 }];
  const own = { carrierSize: 15, have: { carrier: 100 }, pockets: 15 };
  p.lrfNext = { ...p.lrfNext, supplies: own };
  const eng = E.create(p, Lib), s = N.supplies(eng, year, own), ten = s.rows.find(r => r.pockets === 10), fifteen = s.rows.find(r => r.pockets === 15);
  check('a crop gets 10-pot carriers on the bench and in Supplies; another crop keeps the farm’s 15-pot carriers', eng.potsPerCarrier(eng.crop(chosen)) === 10 && eng.potsPerCarrier(eng.crop(second.id)) === 15 && ten && fifteen && ten.need > 0 && fifteen.need > 0, [chosen, second.id, ten && ten.need, fifteen && fifteen.need]);
  check('100 existing 15-pot carriers never cover stock needed in 10-pot carriers', ten && fifteen && ten.have === 0 && ten.buy === ten.need && fifteen.have === 100 && fifteen.buy === Math.max(0, fifteen.need - 100), s.rows.filter(r => r.pockets));
  const base = clone(p), mine = clone(p), remote = clone(p);
  base.lrfNext.supplies = { have: { carrier: 12 } };
  mine.lrfNext.supplies = N.setSupply(N.setSupply(base.lrfNext.supplies, 'pockets', null, 10), 'have', 'carrier-10', 7);
  const legacyNursery = require(path.resolve(preNursery, 'nursery.js'));
  remote.lrfNext.supplies = legacyNursery.setSupply(base.lrfNext.supplies, 'pockets', null, 10);
  const merged = req('merge.js').merge(base, mine, remote);
  const joined = merged.ok && N.supplies(E.create(merged.plan, Lib), year, merged.plan.lrfNext.supplies);
  const have = size => joined && joined.rows.find(r => r.pockets === size)?.have;
  check('an older client changing pockets cannot relabel twelve 15-pot carriers or hide seven 10-pot carriers', have(15) === 12 && have(10) === 7, [have(15), have(10)]);
  // the supplies options (from the preview's 88acae3): one device says its trays are reused, the other names its bag; both stand
  const optMine = clone(base), optRemote = clone(base);
  optMine.lrfNext.supplies = N.setSupply(base.lrfNext.supplies, 'reuseTrays', null, true);
  optRemote.lrfNext.supplies = N.setSupply(N.setSupply(base.lrfNext.supplies, 'bagCuFt', null, '3.8'), 'bagName', null, 'A blend');
  const optJoined = req('merge.js').merge(base, optMine, optRemote), optSup = optJoined.ok && optJoined.plan.lrfNext.supplies;
  check('the supplies options set on two devices are joined key by key: reuse from one, the bag from the other, the shelf from both', !!optSup && optSup.reuseTrays === true && optSup.bagCuFt === 3.8 && optSup.bagName === 'A blend' && optSup.have && optSup.have.carrier === 12, optSup);

}
// ── 6. pots a carrying tray holds: one figure on the benches and in Supplies (#788) ──
{
  const { potted, most } = (() => {   // the most trays of pots the benches hold on one day, a size at a time, read from the benches' own day
    const lots = (e, own) => N.carrierLots(e, e.benchItems(), c => e.carrierSize(c, own) || e.potsPerCarrier(c));
    return { potted: lots, most: (e, own, per) => N.mostAtOnce(lots(e, own).filter(l => l.per === per), l => Math.ceil(l.n / per - 1e-9)).most };
  })();
  const farm = own => { const p = clone(plan); p.lrfNext = { ...p.lrfNext, supplies: own }; if (!own) delete p.lrfNext.supplies; const e = E.create(p, Lib), s = N.supplies(e, year, own || null); return { e, own, rows: s.rows.filter(r => r.pockets), row: per => s.rows.find(r => r.pockets === per) || {} }; };
  const same = f => f.rows.every(r => r.need === most(f.e, f.own, r.pockets)) && f.rows.some(r => r.need > 0);
  const said = f => f.rows.map(r => [r.id, r.pockets, r.need, r.have, r.buy, r.assumed, r.benches]);
  const none = farm(null);
  check('nobody has said how many pots: Supplies counts trays of 10 as the benches do, and says it is assumed', potted(none.e).length > 0 && none.rows.length === 1 && none.rows[0].pockets === 10 && none.rows[0].assumed && !none.rows[0].benches && same(none), said(none));
  for (const per of [10, 15]) {
    const chosen = farm(N.setSupply(null, 'pockets', null, per)), cleared = farm(N.setSupply(chosen.own, 'pockets', null, ''));
    check(`${per} chosen for the farm: both count trays of ${per}, and nothing is said to be assumed`, chosen.rows.length === 1 && chosen.rows[0].pockets === per && !chosen.rows[0].assumed && !chosen.rows[0].benches && same(chosen), said(chosen));
    check(`and once it is taken back both count trays of 10 again (from ${per})`, cleared.rows[0].pockets === 10 && same(cleared), said(cleared));
  }
  // a farm that counted its trays while Supplies read them as holding 15: its count and what it needs stay, and the benches' count is said beside them
  const older = farm({ have: { carrier: 5 } }), at10 = none.rows[0].need;
  check('five trays counted in an earlier build stay five trays of 15, with the count of the benches beside them until one is chosen', older.rows.length === 1 && older.rows[0].pockets === 15 && older.rows[0].have === 5 && older.rows[0].benches && older.rows[0].benches.per === 10 && older.rows[0].benches.n === at10 && older.rows[0].need < at10, [said(older), at10]);
  const picked = farm(N.setSupply(older.own, 'pockets', null, 10));
  check('10 chosen there: both count trays of 10, and the five of 15 cover none of them', picked.row(10).need === at10 && picked.row(10).have === 0 && picked.row(15).have === 5 && picked.row(15).need === 0 && picked.rows.every(r => !r.benches), said(picked));
  const fifteen = farm(N.setSupply(older.own, 'pockets', null, 15));
  check('15 chosen there: the benches count trays of 15 too, and the five are on hand', fifteen.rows.length === 1 && fifteen.row(15).have === 5 && fifteen.row(15).need === most(fifteen.e, fifteen.own, 15) && fifteen.e.potsPerCarrier({}) === 15, said(fifteen));
  const typed15 = farm({ pockets: 15 }), typed10 = farm({ pockets: 10 });
  check('15 typed in an earlier build stands with the count of the benches beside it; 10 is what the benches count', typed15.row(15).benches && typed15.row(15).benches.n === at10 && !typed10.row(10).benches && same(typed10), [said(typed15), said(typed10)]);
  // the same farm after one crop was given 10 of its own: its count then stands under its size, whichever build it was typed in
  const crop10 = own => { const p = clone(plan), id = 'crop-with-its-own-10'; p.crops = [...p.crops, { id, name: 'Its own 10', carrierSize: 10 }]; p.lrfNext = { ...p.lrfNext, supplies: own }; return N.supplies(E.create(p, Lib), year, own).rows; };
  const fixed = N.setSupply(N.identifyCarriers(older.own), 'have', 'carrier-15', 7);
  for (const [how, own] of [['saved so by an earlier build', { legacyCarrierSize: 15, have: { 'carrier-15': 7 } }], ['put right from five to seven here', fixed]]) {
    const row = crop10(own).find(r => r.pockets === 15) || {};
    check(`seven trays of 15 ${how} are still what the starts are counted by, with the count of the benches beside them`, row.have === 7 && row.need === older.rows[0].need && !!row.benches && row.benches.n === at10, [own, row]);
  }
  // an earlier build kept a size as soon as a crop was given one, also where no tray was counted
  const first = crop10(N.setSupply({ legacyCarrierSize: 15 }, 'have', 'carrier-15', 7)), of = per => first.find(r => r.pockets === per) || {};
  check('the first trays counted on a farm that chose no size do not change the size its starts are counted by', of(10).need === at10 && of(10).assumed && of(15).have === 7 && of(15).need === 0, first.filter(r => r.pockets));
  // 15 chosen here where nothing was counted, joined with five trays counted on a device still on the earlier build
  const joined = farm({ ...N.setSupply(null, 'pockets', null, 15), have: { carrier: 5 } });
  check('five trays counted on a device on the earlier build are trays of 15 when they arrive', joined.row(15).have === 5 && !joined.row(10).have, [joined.own, said(joined)]);
  const lone = farm({ have: { 'carrier-10': 3 } });
  check('trays counted under a size keep their row when no crop has a size any more', lone.row(10).have === 3, said(lone));
  // trays counted now, with no size chosen, are the 10s the page counts by: a later choice of 15 does not turn them into 15s
  const counted = N.setSupply(null, 'have', 'carrier', 4), now10 = farm(counted), later = farm(N.setSupply(counted, 'pockets', null, 15));
  check('four trays counted with no size chosen are trays of 10, and stay so when 15 is chosen', now10.rows.length === 1 && now10.row(10).have === 4 && !now10.row(10).benches && later.row(10).have === 4 && later.row(15).have === 0, [counted, said(now10), said(later)]);
  // a crop with a figure of its own from an older plan, that no tray in the choice has
  const p = clone(plan), id = potted(none.e)[0].cropId;
  p.crops = [...p.crops.filter(c => c.id !== id), { ...(p.crops.find(c => c.id === id) || { id }), perCarrier: 12 }];
  const e12 = E.create(p, Lib), s12 = N.supplies(e12, year, null).rows.filter(r => r.pockets);
  check('a crop kept at 12 pots a tray in an older plan is counted at 12 in Supplies, as on the benches', e12.potsPerCarrier(e12.crop(id)) === 12 && s12.some(r => r.pockets === 12 && r.need > 0) && new Set(s12.map(r => r.id)).size === s12.length && s12.every(r => r.need === most(e12, null, r.pockets)), s12.map(r => [r.id, r.need]));
}

// ── 3. the build before reads such a plan, and it comes back the same from a file ──
{
  const typed = withCrop({ spare: 40, station: true }), v = now.varietiesOf(scallion.id)[0];
  typed.varieties.find(x => x.id === v.id).spc = 6;
  typed.assumptions = { ...(typed.assumptions || { v: 1, crops: {}, varieties: {} }), nursery: { [scallion.id]: { looked: year } } };
  let e0;
  const legacy = require(path.resolve(preNursery, 'engine.js'));
  const legacyPlain = legacy.create(plan, Lib);
  try { e0 = legacy.create(typed, Lib); } catch (error) { e0 = null; }
  const same = !!e0 && plantings.every(p => sig(e0, e0.planting(p.id)) === sig(legacyPlain, p));
  check('the pre-nursery build reads a plan holding the new figures, and works it out as it would without them', same, null);
  const back = IO.split(JSON.parse(JSON.stringify(IO.join ? IO.join(typed, {}) : typed))).core, packed = IO.unpack(JSON.parse(JSON.stringify(IO.pack(typed))));
  for (const [form, pl] of [['a backup', back], ['the compact plan', packed]]) {
    const c = (pl.crops || []).find(x => x.id === scallion.id) || {}, vv = (pl.varieties || []).find(x => x.id === v.id) || {};
    check(`the new figures come back from ${form}: a crop's spare and station, a variety's seeds a cell, the tick`, c.spare === 40 && c.station === true && vv.spc === 6 && ((pl.assumptions || {}).nursery || {})[scallion.id] && pl.assumptions.nursery[scallion.id].looked === year, { c: [c.spare, c.station], v: vv.spc });
  }
}
// ── 3b. a replacement backup with no list keeps the ticks and the figures typed here (planio.js carry) ──
{
  const id = scallion.id, v = now.varietiesOf(id)[0], prev = clone(plan), bare = clone(plan);
  delete bare.assumptions; delete prev.assumptions;
  prev.assumptions = { v: 1, crops: {}, varieties: {}, nursery: { [id]: { looked: year } } };
  // a crop's spare and a variety's seeds a cell typed here: noted beside the plan as the app notes every such change (IO.note)
  const cBefore = (prev.crops || []).find(c => c.id === id) || null, cAfter = { ...(cBefore || { id }), spare: 25 }, vAfter = { ...v, spc: 5 };
  let facts = IO.note(null, 'crops', cBefore, cAfter, !cBefore && Lib.crops.some(c => c.id === id));
  facts = IO.note(facts, 'varieties', v, vAfter, false);
  prev.crops = [...(prev.crops || []).filter(c => c.id !== id), cAfter]; prev.varieties = prev.varieties.map(x => x.id === v.id ? vAfter : x);
  prev.lrfNext = { ...(prev.lrfNext || {}), facts };
  const out = IO.carry(prev, bare), pl = out.plan, c2 = (pl.crops || []).find(c => c.id === id) || {}, v2 = (pl.varieties || []).find(x => x.id === v.id) || {};
  check('a backup with no list, loaded over a plan whose list holds only Starting and nursery ticks, keeps the ticks', ((pl.assumptions || {}).nursery || {})[id] && pl.assumptions.nursery[id].looked === year, (pl.assumptions || null));
  check('it keeps the crop\'s spare and the variety\'s seeds a cell typed here, as every change to a crop or variety is kept', c2.spare === 25 && v2.spc === 5, { spare: c2.spare, spc: v2.spc });
}
// ── 5. Started as is one choice: two devices that choose differently are joined to one of the two, never half of each ──
{
  const M = req('merge.js'), id = scallion.id, start = clone(plan), mine = clone(plan), theirs = clone(plan);
  const set = (pl, o) => { const r = (pl.crops = pl.crops || []).find(c => c.id === id); if (r) Object.assign(r, o); else pl.crops.push({ id, ...o }); };
  set(start, { method: 'TP', plantingMaterial: 'seed' }); set(mine, { method: 'TP', plantingMaterial: 'seed', prop: 'pot' }); set(theirs, { method: 'DS', plantingMaterial: 'seed' });
  const out = M.merge(start, mine, theirs), c = out.ok ? (out.plan.crops || []).find(x => x.id === id) : null;
  const way = c && [c.method, c.prop || null, c.plantingMaterial].join('|'), ok = ['TP|pot|seed', 'DS||seed'].includes(way);
  check('two devices choosing Started as differently (Pot here, Direct there) are joined to one of the two choices whole', ok, way);
  set(start, { gh: 4 }); set(mine, { gh: 29 / 7, startDays: 29 }); set(theirs, { gh: 4.25 });
  const joined = M.merge(start, mine, theirs), interval = joined.ok && joined.plan.crops.find(x => x.id === id);
  check('two devices choosing 29 days and legacy fractional weeks keep one complete interval', interval &&
    ((interval.gh === 29 / 7 && interval.startDays === 29) || (interval.gh === 4.25 && interval.startDays == null)), interval && [interval.gh, interval.startDays]);
  const baseRecord = { id, gh: 4 }, localRecord = { ...baseRecord, gh: 29 / 7, startDays: 29 };
  const prev = { crops: [localRecord], lrfNext: { facts: IO.note(null, 'crops', baseRecord, localRecord, false) } };
  const backupRecord = { id, gh: 61 / 7 }, replacement = IO.carry(prev, { crops: [backupRecord] }).plan.crops[0];
  const matching = IO.carry(prev, { crops: [baseRecord] }).plan.crops[0];
  check('a replacement backup keeps its own nursery interval whole; an unchanged backup takes the full local edit', replacement.gh === backupRecord.gh && replacement.startDays == null && matching.gh === localRecord.gh && matching.startDays === 29, [replacement, matching]);

}
finished = true;

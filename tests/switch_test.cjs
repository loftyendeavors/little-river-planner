'use strict';
// #587: turning a crop between Gradually (a week's picking) and On demand (a total) leaves what it gives in the season, place by place.
// node switch_test.cjs <app-dir> <plan.json>
process.env.TZ = 'America/New_York';
const fs = require('node:fs');
const path = require('node:path');
const [APP, PLAN] = process.argv.slice(2);
const at = file => path.join(APP, 'js', file);
global.window = global;
const E = require(at('engine.js'));
const Lib = require(at('library.js'));
const IO = require(at('planio.js'));
const F = global.LRFForecast = require(at('forecast.js'));
global.LRFEngine = E;
global.LRFCropData = require(at('cropdata.js'));
require(at('appassume.js'));

const results = [];
const failed = [];
const check = (name, ok, detail) => {
  results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || detail === undefined ? '' : ' ' + JSON.stringify(detail).slice(0, 900)}`);
  if (!ok) failed.push(name);
};
const clone = x => JSON.parse(JSON.stringify(x));
const raw = JSON.parse(fs.readFileSync(PLAN, 'utf8'));
const core = raw.format ? IO.unpack(raw) : IO.split(raw).core;

/** The app's own calls over a plan of the test's: the steps are the ones a press makes. */
function farm(plan) {
  const state = { plan, engine: E.create(plan, Lib), undo: [] };
  const withOps = (p, ops) => {
    const next = { ...p };
    for (const op of ops) {
      if (op.kind === 'assume') next.assumptions = op.after;
      else if (op.kind === 'settings') next.settings = op.after;
      else throw new Error(`a step of kind ${op.kind} was not looked for here`);
    }
    if (next.assumptions == null) delete next.assumptions;
    return next;
  };
  const take = ops => {
    state.undo.push({ ops });
    state.plan = withOps(state.plan, ops);
    state.engine = E.create(state.plan, Lib);
    return true;
  };
  const money = n => `$${n}`;
  const ctx = { E, Lib, IO, state, clone, withOps, planYear: () => +state.plan.settings.year, commit: (label, ops) => take(ops), toast: () => {}, undo: () => {}, refuse: text => { throw new Error(text); },
    worthOf: eng => F.build(eng).rows.reduce((n, r) => n + r.worth, 0), worthSaid: () => '', dollars: money, names: x => x.join(', '), cropLabel: () => '', bedLabel: () => '', UI: {}, save: {}, uid: () => 'x', isSample: () => true, elsewhere: () => null, FD: {} };
  const app = global.LRFAppAssume.create(ctx);
  return { state, take, app, press: (id, pattern) => take(app.sellOps(id, { pattern: pattern === 'spread' ? null : pattern }) || []) };
}
/** What the season holds: by crop, product and place, in the crop's own units. `id`: one crop alone. */
function season(all, id) {
  const eng = id ? E.create({ ...all.plan, plantings: all.plan.plantings.filter(p => p.cropId === id) }, Lib) : all;
  const out = {};
  for (const row of F.build(eng).rows) {
    for (const q of row.plantings) {
      const key = `${row.cropId}|${row.thing || ''}|${eng.envOf(q.r.b) || 'bench'}`;
      out[key] = (out[key] || 0) + q.inYear;
    }
  }
  return out;
}
const apart = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(k => Math.abs((a[k] || 0) - (b[k] || 0)) > 1e-5 * Math.max(1, a[k] || 0)).map(k => [k, a[k], b[k]]);
const list = plan => JSON.stringify(sorted(plan.assumptions || null));
function sorted(x) {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return x;
  return Object.fromEntries(Object.keys(x).sort().map(k => [k, sorted(x[k])]).filter(([k, v]) => !(v && typeof v === 'object' && !Object.keys(v).length)));
}
const eng0 = E.create(core, Lib);
const planted = [...new Set(core.plantings.map(p => p.cropId))].filter(id => eng0.crop(id) && !eng0.crop(id).micro && !eng0.isCoverCrop(eng0.crop(id)));
const toSeasonEnd = planted.filter(id => eng0.harvestFor(id).season);
check('the farm has crops picked to the season’s end, and crops picked for set days', toSeasonEnd.length >= 4 && planted.length > toSeasonEnd.length + 10, [toSeasonEnd.length, planted.length]);

/** Every planted crop of a plan turned to a way of picking and back, each from the plan as it stood. `later`: back on another day, with nothing left to undo. */
function sweep(plan, first, back, later) {
  const moved = [];
  const left = [];
  for (const id of planted) {
    const f = farm(plan);
    f.press(id, back);
    const was = season(f.state.engine, id);
    const stood = list(f.state.plan);
    f.press(id, first);
    moved.push(...apart(was, season(f.state.engine, id)));
    if (later) f.state.undo.length = 0;
    f.press(id, back);
    moved.push(...apart(was, season(f.state.engine, id)));
    if (list(f.state.plan) !== stood) left.push([id, stood.length, list(f.state.plan).length]);
  }
  return { moved, left };
}
const bare = { ...core, assumptions: undefined };
const there = sweep(bare, 'weekly', 'spread');
check('On demand to Gradually: every crop gives in each place what it gave, where no yield was typed', !there.moved.length, there.moved);
check('and turned back, the list is as it was: the defaults stand again', !there.left.length, there.left);
const another = [sweep(bare, 'weekly', 'spread', true), sweep(bare, 'spread', 'weekly', true)];
check('turned back on another day, the same', another.every(x => !x.moved.length && !x.left.length), another);
const other = sweep(bare, 'spread', 'weekly');
check('Gradually to On demand: the same', !other.moved.length, other.moved);
check('and turned back, the list is as it was', !other.left.length, other.left);

// the grower's own yields, for each crop in each place and for every variety grown
const typed = clone(core);
typed.assumptions = { v: 1, crops: {}, varieties: {} };
planted.forEach((id, i) => {
  typed.assumptions.crops[id] = { field: { yield: 1.25 + i / 7 }, heated: { yield: 2.333, rows: 2 }, tunnel: { yield: 3 }, tower: { yield: 0.7 } };
});
for (const p of core.plantings) {
  if (planted.includes(p.cropId) && p.varietyId && p.varietyId.length % 2) typed.assumptions.varieties[p.varietyId] = { field: { yield: 1.9 }, heated: { yield: 4.125 } };
}
const his = sweep(typed, 'weekly', 'spread');
check('with yields typed for crops and varieties, the season holds in each place', !his.moved.length, his.moved);
check('and turned back they read as he typed them', !his.left.length, his.left);
// a yield typed that is the same as the default: the grower's own before the switch and after it
{
  const id = planted.find(x => eng0.harvestFor(x).cells.field.value > 0 && !eng0.harvestFor(x).season && core.plantings.some(p => p.cropId === x && p.yield == null && eng0.envOf(eng0.bedOf(p.bedId)) === 'field'));
  const other = toSeasonEnd[0];
  const figure = E.create(bare, Lib).harvestFor(id).cells.field.value;
  const f = farm({ ...clone(bare), assumptions: { v: 1, crops: { [id]: { field: { yield: figure } } }, varieties: {} } });
  const stood = list(f.state.plan);
  f.press(id, 'weekly');
  f.press(other, 'weekly');
  f.press(other, 'spread');
  f.press(id, 'spread');
  check('a yield he typed that equals the default is still his after there and back', list(f.state.plan) === stood, [id, figure, f.state.plan.assumptions]);
  f.press(id, 'weekly');
  f.take([{ kind: 'assume', after: { ...clone(f.state.plan.assumptions), crops: { [id]: { field: { yield: 2 } } } } }]);
  f.press(id, 'spread');
  check('and a week’s yield typed in between is kept, not put back', f.state.engine.harvestFor(id).cells.field.value > figure * 1.01, f.state.plan.assumptions);
}

// what an older device left: rows or a spacing in a cell with no yield
{
  const old = clone(bare);
  old.assumptions = { v: 1, crops: Object.fromEntries(planted.map(id => [id, { field: { rows: 2, inRow: 11 }, heated: { rows: 2, inRow: 11 } }])), varieties: {} };
  const left = sweep(old, 'weekly', 'spread');
  check('rows or a spacing left in a cell with no yield do not count for the yield the switch writes', !left.moved.length, left.moved);
}
// a variety taken out of the library while it is planted, with a yield of its own
{
  const gone = new Map(core.plantings.filter(p => planted.includes(p.cropId) && p.varietyId && (p.yield == null || p.yield === '')).map(p => [p.cropId, p.varietyId]));
  const out = new Set(gone.values());
  const lost = { ...clone(bare), varieties: core.varieties.map(v => (out.has(v.id) ? { ...v, active: false, deleted: true } : v)) };
  lost.assumptions = { v: 1, crops: {}, varieties: Object.fromEntries([...out].map(id => [id, { field: { yield: 6 }, heated: { yield: 6 } }])) };
  const still = sweep(lost, 'weekly', 'spread');
  check('a variety taken out of the library and still planted is turned, and turned back, with its crop', out.size > 10 && !still.moved.length && !still.left.length, [out.size, still.moved, still.left]);
}

// the example on the issue: 5 lb a plant, picked for as long as each place is
{
  const id = toSeasonEnd.find(x => eng0.harvestFor(x).cells.heated.used && core.plantings.some(p => p.cropId === x && p.yield == null && eng0.envOf(eng0.bedOf(p.bedId)) === 'heated') && core.plantings.some(p => p.cropId === x && p.yield == null && eng0.envOf(eng0.bedOf(p.bedId)) === 'field'));
  const f = farm(clone(bare));
  const before = f.state.engine.harvestFor(id);
  const whole = season(f.state.engine);
  f.press(id, 'weekly');
  check('and no other crop moves', !apart(whole, season(f.state.engine)).length, apart(whole, season(f.state.engine)));
  const after = f.state.engine.harvestFor(id);
  const longest = Math.max(...core.plantings.filter(p => p.cropId === id).map(p => eng0.calc(p).harvestDays));
  check('a crop picked longer in the heated house than in the field gets a smaller weekly yield there', !!id && after.cells.heated.value < after.cells.field.value && after.cells.field.value < before.cells.field.value * 7 / before.nominal && after.cells.heated.value >= before.cells.heated.value * 7 / longest - 1e-6, [id, before.cells, after.cells]);
}
// a place, and a crop, with nothing planted: the stated harvest days are all there is
{
  const f = farm(clone(bare));
  const id = toSeasonEnd[0];
  f.take([{ kind: 'assume', after: { v: 1, crops: { [id]: { field: { yield: 6 } } }, varieties: {} } }]);
  f.state.plan = { ...f.state.plan, plantings: f.state.plan.plantings.filter(p => p.cropId !== id) };
  f.state.engine = E.create(f.state.plan, Lib);
  const days = f.state.engine.harvestFor(id).nominal;
  f.press(id, 'weekly');
  check('a crop in no planting is turned by its stated harvest days', Math.abs(f.state.plan.assumptions.crops[id].field.yield - 6 * 7 / days) < 1e-6, f.state.plan.assumptions);
  f.press(id, 'spread');
  check('and back to the figure typed', f.state.plan.assumptions.crops[id].field.yield === 6, f.state.plan.assumptions);
}
// a planting that carries a yield of its own follows neither
{
  const id = toSeasonEnd.find(x => core.plantings.filter(p => p.cropId === x).every(p => p.yield != null && p.yield !== ''));
  const f = farm(clone(bare));
  const was = JSON.stringify(season(f.state.engine));
  if (id) f.press(id, 'weekly');
  check('a crop whose plantings all carry their own yields is left alone', !!id && JSON.stringify(season(f.state.engine)) === was && !Object.keys(f.state.plan.assumptions.crops).length, id);
}
// another product of the crop, with a yield and a picking of its own
(async () => {
  const id = toSeasonEnd.find(x => core.plantings.some(p => p.cropId === x && (p.yield == null || p.yield === '') && eng0.calc(p).harvestDays > eng0.harvestFor(x).nominal));
  const unit = eng0.harvestFor(id).unit.value;
  const f = farm({ ...clone(bare), assumptions: { v: 1, crops: {}, varieties: {}, sell: { [id]: { things: { 't-1': { id: 't-1', n: 1, name: 'Seconds', from: 'bed', unit, price: 2, share: 25, yield: 4 } } } } } });
  const was = season(f.state.engine);
  await f.app.setThing(id, 't-1', { pattern: 'weekly' }, 'turned');
  const week = f.state.engine.thingsOf(id)[0].yield;
  check('another product of the crop gives in all what it gave', was && week < 4 && Math.abs(Object.entries(season(f.state.engine)).filter(([k]) => k.includes('|t-1|')).reduce((n, [, v]) => n + v, 0) / Object.entries(was).filter(([k]) => k.includes('|t-1|')).reduce((n, [, v]) => n + v, 0) - 1) < 1e-6, [was, week]);
  await f.app.setThing(id, 't-1', { pattern: 'spread' }, 'turned back');
  check('and back to the yield typed', f.state.engine.thingsOf(id)[0].yield === 4, f.state.engine.thingsOf(id)[0]);

  // #647 speed regression checks: turnYields, impact and overlapsBetween stay fast and exact
  {
    const f = farm(clone(bare));
    const eng = f.state.engine;
    const countOf = cid => core.plantings.filter(p => p.cropId === cid).length;
    const busy = planted.slice().sort((a, b) => countOf(b) - countOf(a))[0];
    const warm = F.kept(eng);
    const origBuild = F.build;
    let directBuilds = 0;
    F.build = (...args) => { directBuilds++; return origBuild(...args); };
    const t0 = Date.now();
    const ops = f.app.sellOps(busy, { pattern: 'weekly' });
    const dt = Date.now() - t0;
    F.build = origBuild;
    check('turnYields for the busiest crop uses cached forecast without uncached F.build calls', Boolean(warm && ops) && directBuilds === 0, { busy, directBuilds, dt });
    check('turnYields for the busiest crop stays fast (under 150 ms)', dt < 150, { busy, dt });
  }
  {
    const f = farm(clone(bare));
    const before = f.state.engine;
    const countOf = cid => core.plantings.filter(p => p.cropId === cid).length;
    const busy = planted.slice().sort((a, b) => countOf(b) - countOf(a))[0];
    F.kept(before);
    const priceOps = f.app.sellOps(busy, { price: 3.75 });
    const afterPrice = E.create({ ...f.state.plan, assumptions: priceOps[0].after }, Lib);
    let conflictCalls = 0;
    const wrapConflicts = eng => {
      const orig = eng.conflicts;
      eng.conflicts = (...args) => { conflictCalls++; return orig(...args); };
    };
    wrapConflicts(before);
    wrapConflicts(afterPrice);
    const hit = f.app.impact(before, afterPrice);
    check('impact on a price-only change skips bed conflict scans and caches forecast on after', conflictCalls === 0 && hit.overlaps === 0 && hit.settled === 0 && F.isKept(afterPrice), { conflictCalls, overlaps: hit.overlaps, settled: hit.settled, kept: F.isKept(afterPrice) });

    // overlapsBetween and impact match brute-force conflict pairs when dates move and create overlaps
    const brutePairs = eng => {
      const set = new Set();
      for (const p of eng.plan.plantings) {
        const r = eng.calc(p);
        if (!r) continue;
        for (const o of eng.conflicts(p, r)) if (!o.rest) set.add([p.id, o.p.id].sort().join('|'));
      }
      return set;
    };
    const engBefore = E.create(bare, Lib);
    const shifted = clone(bare);
    // Find a bed with two non-overlapping plantings and move the second onto the first's date to create a real overlap
    const byBed = new Map();
    for (const p of shifted.plantings) {
      if (!p.bedId || p.liveTray || p.bedLayout) continue;
      if (!byBed.has(p.bedId)) byBed.set(p.bedId, []);
      byBed.get(p.bedId).push(p);
    }
    const pairBed = [...byBed.values()].find(list => list.length >= 2 && list[0].date !== list[1].date && !engBefore.conflicts(list[1], engBefore.calc(list[1])).some(o => !o.rest && o.p.id === list[0].id));
    if (pairBed) pairBed[1].date = pairBed[0].date;
    const engShifted = E.create(shifted, Lib);
    const wasP = brutePairs(engBefore);
    const nowP = brutePairs(engShifted);
    const expOver = [...nowP].filter(k => !wasP.has(k)).length;
    const expSettled = [...wasP].filter(k => !nowP.has(k)).length;
    const gotImpact = f.app.impact(engBefore, engShifted);
    const gotOver = f.app.overlapsBetween(engBefore, engShifted);
    const gotBack = f.app.impact(engShifted, engBefore);
    check('bed-scoped impact and overlapsBetween match full conflict scan when plantings shift', expOver > 0 && gotImpact.overlaps === expOver && gotImpact.settled === expSettled && gotOver === expOver && gotBack.settled === expOver && gotBack.overlaps === expSettled, { expOver, expSettled, gotImpact: [gotImpact.overlaps, gotImpact.settled], gotOver, gotBack: [gotBack.overlaps, gotBack.settled] });
  }

  console.log(results.join('\n'));
  console.log(JSON.stringify({ passed: results.length - failed.length, of: results.length, failed }));
})();

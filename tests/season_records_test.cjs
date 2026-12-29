'use strict';
const assert = require('node:assert/strict');
const Merge = require('../js/merge.js');
let passed = 0;
for (const full of [false, true]) {
  const base = {gardens:[], beds:[], plantings:[{id:'p',cropId:'leaf',bedId:'tower',date:'2027-05-01'}]};
  const own = p => full ? p.lrfNextKeep.keep : p.lrfNext;
  if (full) base.lrfNextKeep = {keep:{}}; else base.lrfNext = {};
  const phone = structuredClone(base);
  own(phone).harvestEntries = [{id:'first-pick',plantingId:'p',date:'2027-05-28',unit:'each',marketable:6,culls:1}];
  for (const skip of [false, true]) {
    const desktop = structuredClone(base);
    if (skip) desktop.plantings = []; else desktop.plantings[0].date = '2027-06-01';
    for (const [a,b] of [[phone,desktop],[desktop,phone]]) {
      const joined = Merge.merge(base,a,b);
      assert.equal(joined.ok,true,joined.why);
      assert.equal(joined.plan.plantings[0].date,'2027-05-01');
      assert.deepEqual(own(joined.plan).harvestEntries,own(phone).harvestEntries);
      assert.ok(joined.report.items.length);
      passed++;
    }
  }
  const trays = structuredClone(base);
  trays.liveTrayPlans = [{id:'tray-plan'}];
  Object.assign(trays.plantings[0],{trays:5,liveTray:{planId:'tray-plan',key:'week-1'}});
  const picked = structuredClone(trays), reduced = structuredClone(trays);
  own(picked).harvestEntries = own(phone).harvestEntries;
  reduced.plantings[0].trays = 1;
  for (const [a,b] of [[picked,reduced],[reduced,picked]]) {
    const merged = Merge.merge(trays,a,b);
    assert.equal(merged.ok,true,merged.why);
    assert.equal(merged.plan.plantings[0].trays,5);
    assert.ok(merged.report.items.some(x=>x.what==='tray-demand'));
    passed++;
  }
  const a=structuredClone(base), b=structuredClone(base);
  own(a).buyerDemand = [{id:'buyer-1-week-1',amount:60},{id:'buyer-2-week-1',amount:40}];
  own(b).buyerDemand = [{id:'buyer-1-week-1',amount:65}];
  const joined = Merge.merge(base,a,b);
  assert.equal(joined.ok,true,joined.why);
  assert.equal(own(joined.plan).buyerDemand.reduce((sum,r)=>sum+r.amount,0),105);
  assert.ok(joined.report.items.length);
  passed++;
}

// ── a pick's day, held at the write (#742, js/week.js pickDays), on the made-up farm ──
global.window = global;
global.addEventListener = () => {};
const Lib = require('../js/library.js'), E = require('../js/engine.js'), IO = require('../js/planio.js');
for (const [name, file] of [['LRFSeedLib','seedlib'], ['LRFWeek','week'], ['LRFForecast','forecast'], ['LRFTrays','trays'], ['LRFRecording','recording']]) global[name] = require(`../js/${file}.js`) || global[name];
require('../js/appplace.js');
const raw = require('./farm/data/backup-plan.json'), farm = raw.format ? IO.unpack(raw) : IO.split(raw).core, id = 'p0001';
/** The write itself over a plan: what it saves and what it refuses. */
function writer(plan) {
  const engine = E.create(plan, Lib), saved = [], refused = [];
  const A = global.LRFAppPlace.create({ E, state: { plan, engine }, on: () => {}, todayText: () => '2027-06-05', day: E.d2s, bedLabel: () => 'North Field 1', cropLabel: () => 'Head lettuce',
    commit: (label, ops) => { saved.push(ops[0].after); return true; }, refuse: text => { refused.push(text); return false; }, mods: {} });
  const pick = (date, plantingId = id) => A.recordHarvest({ id: 'h-' + date + plantingId, plantingId, date, thing: '', unit: 'head', marketable: 3, culls: 0 });
  return { A, engine, saved, refused, pick };
}
const one = (name, run) => { run(); passed++; };
const withPlanting = change => ({ ...farm, plantings: farm.plantings.map(p => (p.id === id ? { ...p, ...change } : p)) });
const base = writer(farm), r = base.engine.calc(base.engine.planting(id)), start = E.d2s(r.start), before = E.d2s(E.addDays(r.start, -1));
one('a pick months before the crop was started is refused and nothing is written', () => {
  assert.equal(base.pick('2026-12-18'), false);
  assert.equal(base.saved.length, 0);
  assert.match(base.refused[0], /was not started until/);
});
one('the day it was started is the first day taken', () => {
  assert.equal(base.pick(before), false);
  assert.equal(base.pick(start), true);
});
one('the forecast\'s first pick bounds nothing', () => {
  const early = E.d2s(E.addDays(r.field, 1));
  assert.ok(early < E.d2s(r.first));
  assert.equal(base.pick(early), true);
});
one('a planting recorded before its planned start moves the first day with it', () => {
  const w = writer(withPlanting({ done: { field: before } }));
  assert.equal(w.pick(before), true);
});
one('a pick is written with what its planting was grown for that day', () => {
  const sold = writer(farm), kept = writer(withPlanting({ use: 'personal' }));
  sold.pick(start);
  kept.pick(start);
  assert.equal(sold.saved[0].at(-1).use, 'commercial');
  assert.equal(kept.saved[0].at(-1).use, 'personal');
});
one('the restaurant sheet counts a pick marked for sale after nothing of its crop is, and no bare one', () => {
  const Orders = require('../js/orders.js');
  const plan = { ...farm, plantings: farm.plantings.map(p => ({ ...p, use: 'personal' })) }, engine = E.create(plan, Lib);
  const rows = [{ id: 'a', plantingId: id, cropId: 'lettuce_head', date: '2027-06-02', unit: 'head', thing: '', marketable: 3, culls: 0, use: 'commercial' },
    { id: 'b', plantingId: id, cropId: 'lettuce_head', date: '2027-06-02', unit: 'head', thing: '', marketable: 5, culls: 0 }];
  const sheet = Orders.harvestOf({ state: { engine }, harvestEntries: () => rows }, global.LRFForecast);
  assert.deepEqual(sheet.map(x => x.picked), [3000]);
});
one('an established stand has no first day', () => {
  const w = writer(withPlanting({ established: true }));
  assert.equal(w.pick('2026-12-18'), true);
});
one('a record already in a plan that breaks the rule is kept, takes a new pick beside it and can be taken back', () => {
  const old = { id: 'old', plantingId: id, date: '2026-12-18', unit: 'head', marketable: 3, culls: 0 };
  const w = writer({ ...farm, lrfNext: { ...farm.lrfNext, harvestEntries: [old] } });
  assert.equal(w.pick('2027-06-02'), true);
  assert.deepEqual(w.saved[0][0], old);
  assert.equal(w.A.takeBackHarvest('old'), true);
  assert.equal(w.saved[1], null);
});
// ── no pick after a failure, and none lost to one (#768) ──
const failed = writer(withPlanting({ failed: { on: '2027-06-03', at: '' } }));
one('a pick after the day it failed is refused and nothing is written', () => {
  assert.equal(failed.pick('2027-06-04'), false);
  assert.equal(failed.saved.length, 0);
  assert.match(failed.refused[0], /was marked failed on/);
});
one('a final pick on the day it failed, and an earlier one entered later, are taken', () => {
  assert.equal(failed.pick('2027-06-03'), true);
  assert.equal(failed.pick('2027-06-02'), true);
});
one('another planting of the same crop is not bound by it', () => {
  const other = farm.plantings.find(p => p.id !== id && p.cropId === farm.plantings.find(q => q.id === id).cropId && E.d2s(failed.engine.calc(p).start) <= '2027-06-04');
  assert.equal(failed.pick('2027-06-04', other.id), true);
});
one('an older failure record binds a pick as the mark does', () => {
  const w = writer(withPlanting({ workflow: { outcome: 'failed', failureDate: '2027-06-03' } }));
  assert.equal(w.pick('2027-06-04'), false);
});
one('the latest pick of a planting is its own, culls only included', () => {
  const plan = { lrfNext: { harvestEntries: [{ plantingId: id, date: '2027-06-04', marketable: 0, culls: 1 }, { plantingId: id, date: '2027-06-01' }, { plantingId: 'x', date: '2027-06-30' }] } };
  assert.equal(global.LRFWeek.lastPick(plan, id).date, '2027-06-04');
  assert.equal(global.LRFWeek.lastPick({}, id), null);
});
// ── the rows a pick came from: kept on the record, and never counted ──
{
  const p = farm.plantings.find(x => { const c = base.engine.calc(x); return base.engine.isSoilBed(c.b) && c.rows >= 4 && c.physicalLength >= 20; });
  const day = E.d2s(E.addDays(base.engine.calc(p).first, 2)), ground = base.A.harvestRows(p.id), three = [1, 2, 3].map(row => ({ row, from: 0, to: 8 }));
  const { thing, unit } = base.A.harvestProducts(p)[0], pick = (w, n, part, more) => w.A.recordHarvest({ id: 'g' + n, plantingId: p.id, date: day, thing, unit, marketable: n, culls: 0, ...(part === undefined ? {} : { part }), ...more });
  const with_ = list => ({ ...farm, lrfNext: { ...farm.lrfNext, harvestEntries: list } });
  one('17 picked from three rows to 8 feet, then 3 with no rows said: 20 are picked, as they are with no rows said at all', () => {
    const w = writer(farm);
    assert.equal(pick(w, 17, three), true);
    const first = w.saved[0].at(-1), second = writer(with_([first]));
    assert.deepEqual(first.part, three);
    assert.equal(pick(second, 3), true);
    const both = second.saved[0], bare = both.map(({ part, ...x }) => x);
    assert.equal('part' in both[1], false);
    const Orders = require('../js/orders.js'), read = list => { const plan = with_(list), engine = E.create(plan, Lib); return [Orders.harvestOf({ state: { engine }, harvestEntries: () => list }, global.LRFForecast), global.LRFForecast.build(engine).rows]; };
    assert.deepEqual(read(both)[0].map(x => x.picked), [20000]);
    assert.deepEqual(read(both), read(bare));
  });
  one('a pick from rows the planting does not have, from feet past its end, or from no row at all is refused and nothing is written', () => {
    const w = writer(farm);
    for (const part of [[{ row: ground.rows + 1, from: 0, to: 8 }], [{ row: 1, from: 0, to: ground.feet + 1 }], [{ row: 1, from: 8, to: 8 }], [three[0], three[0]], [], 'all'])
      assert.equal(pick(w, 17, part), false, JSON.stringify(part));
    assert.equal(w.saved.length, 0);
    assert.match(w.refused[0], /rows of this planting/);
  });
  const other = farm.plantings.find(x => x.id !== p.id && x.cropId === p.cropId && !base.A.pickRefusal(x.id, day));
  const input = (n, plantingId) => ({ id: 'g' + n, plantingId, date: day, thing, unit, marketable: n, culls: 0 });
  one('one press over two beds writes both picks in one step, and neither where one of them is refused', () => {
    const w = writer(farm);
    assert.equal(w.A.recordHarvests([input(12, p.id), input(8, other.id)]), true);
    assert.deepEqual(w.saved.map(list => list.map(x => [x.plantingId, x.marketable])), [[[p.id, 12], [other.id, 8]]]);
    for (const list of [[input(12, p.id), { ...input(8, other.id), date: '2026-01-02' }], [input(12, p.id), input(12, other.id)], []]) assert.equal(w.A.recordHarvests(list), false);
    assert.equal(w.saved.length, 1);
  });
  one('a pick left short is marked so and its amounts stay; going on with it takes the mark off', () => {
    const w = writer(farm);
    pick(w, 17, three);
    const [entry] = w.saved[0], left = writer(with_([entry]));
    assert.equal(left.A.leaveHarvest(entry.id), true);
    assert.deepEqual(left.saved[0], [{ ...entry, left: true }]);
    const again = writer(with_(left.saved[0]));
    assert.equal(again.A.leaveHarvest(entry.id), false);
    assert.equal(again.A.leaveHarvest(entry.id, false), true);
    assert.deepEqual(again.saved[0], [entry]);
    assert.equal(again.A.leaveHarvest('gone'), false);
  });
  one('a planting that stands in no rows (a tower) has none to choose', () => {
    const none = farm.plantings.find(x => { const c = base.engine.calc(x); return x.cropId === 'lettuce_head' && c.b && !base.engine.isSoilBed(c.b); });
    assert.equal(base.A.harvestRows(none.id), null);
  });
}
// ── a harvest put right where it stands (#770) ──
{
  const now = '2027-06-05T18:00:00.000Z', RealDate = Date;
  global.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [now])); } };
  const stamp = () => now;
  const p = farm.plantings.find(x => x.id === id), other = farm.plantings.find(x => x.id !== id && x.cropId === p.cropId && !base.A.pickRefusal(x.id, '2027-06-02') && !base.A.pickRefusal(x.id, '2027-06-04'));
  const first = { id: 'a', plantingId: id, cropId: p.cropId, date: '2027-06-04', name: 'Head lettuce', unit: 'head', thing: '', space: 'North Field 1', marketable: 3, culls: 1, use: 'personal', who: 'Maya', rec: 'maya-1', seq: 4, at: '2027-06-04T12:00:00.000Z',
    part: [{ row: 1, from: 0, to: 8 }] }, second = { id: 'b', plantingId: id, cropId: p.cropId, date: '2027-06-04', name: 'Head lettuce', unit: 'head', thing: '', space: 'North Field 1', marketable: 8, culls: 2 };
  const holding = (list, plan = farm) => writer({ ...plan, lrfNext: { ...plan.lrfNext, harvestEntries: list } });
  one('an amount put right is one write: the harvest keeps its id, its place in the list and all else on it, and the one beside it is untouched', () => {
    const w = holding([first, second]);
    assert.equal(w.A.correctHarvest(first, { ...first, marketable: 5 }), '');
    assert.deepEqual(w.saved, [[{ ...first, marketable: 5, updatedAt: stamp(w) }, second]]);
  });
  one('an amount that is none, below nothing or part of a head writes nothing, and says why', () => {
    const w = holding([first, second]), put = change => w.A.correctHarvest(first, { ...first, ...change });
    for (const wrong of [[0, 0], [-1, 2], [5, -1], [2.5, 0], [NaN, 1]]) assert.ok(put({ marketable: wrong[0], culls: wrong[1] }), JSON.stringify(wrong));
    assert.equal(w.saved.length, 0);
  });
  one('another day is held to the days a harvest can have, and one not changed is not judged again', () => {
    const w = holding([first, second]), put = change => w.A.correctHarvest(first, { ...first, ...change });
    assert.match(put({ date: before }), /was not started until/);
    for (const date of ['2027-06-06', '2027-02-30', '']) assert.ok(put({ date }), date);
    const marked = holding([first], withPlanting({ failed: { on: '2027-06-03', at: '' } }));
    assert.match(marked.A.correctHarvest(first, { ...first, date: '2027-06-05' }), /was marked failed on/);
    assert.equal(w.saved.length + marked.saved.length, 0);
    assert.equal(marked.A.correctHarvest(first, { ...first, marketable: 5 }), '');
  });
  one('an amount can be put right after its planting was taken out', () => {
    const gone = holding([first], { ...farm, plantings: farm.plantings.filter(x => x.id !== id) });
    assert.equal(gone.A.correctHarvest(first, { ...first, marketable: 5 }), '');
  });
  one('that it was left short was said of its day: it goes when the day is another, and stays with the amount', () => {
    const short = { ...first, left: true }, { left, ...bare } = short, day = holding([short]), amount = holding([short]);
    assert.equal(day.A.correctHarvest(short, { ...short, date: '2027-06-02' }), '');
    assert.deepEqual(day.saved[0][0], { ...bare, date: '2027-06-02', updatedAt: stamp(day) });
    amount.A.correctHarvest(short, { ...short, marketable: 5 });
    assert.equal(amount.saved[0][0].left, true);
  });
  one('put on another planting it is that planting\'s: its crop and what it is grown for, without the rows of the first, and whose record it was stays', () => {
    const w = holding([{ ...first, left: true }]);
    assert.equal(w.A.correctHarvest({ ...first, left: true }, { ...first, plantingId: other.id }), '');
    const [to] = w.saved[0];
    assert.deepEqual([to.id, to.plantingId, to.marketable, to.culls, to.use, to.who, to.rec, to.seq, to.at], ['a', other.id, 3, 1, 'commercial', 'Maya', 'maya-1', 4, first.at]);
    assert.deepEqual(['part', 'left'].filter(k => k in to), []);
    assert.ok(w.A.correctHarvest({ ...first, left: true }, { ...first, plantingId: 'nothing-here' }));
  });
  one('nothing is written over a harvest that another device changed or took back since it was opened', () => {
    const changed = holding([{ ...first, marketable: 4 }, second]), taken = holding([second]);
    assert.match(changed.A.correctHarvest(first, { ...first, marketable: 5 }), /changed on another device/);
    assert.match(taken.A.correctHarvest(first, { ...first, marketable: 5 }), /taken back on another device/);
    assert.equal(changed.saved.length + taken.saved.length, 0);
  });
  global.Date = RealDate;
}
// ── the order the gardens are walked in at harvest ──
{
  require('../js/planshape.js');
  const ids = farm.gardens.map(g => g.id), order = global.LRFPlanShape.harvestOrder, walk = list => order({ ...farm, settings: { ...farm.settings, harvestOrder: list } });
  one('the order walked is the grower\u2019s own, and gardens it does not name come after it in the farm\u2019s order', () => {
    const farms = order(farm);
    assert.deepEqual([...farms].sort(), [...ids].sort());
    assert.deepEqual(walk([ids[5], ids[2]]), [ids[5], ids[2], ...farms.filter(id => id !== ids[5] && id !== ids[2])]);
  });
  one('a garden gone from the farm, or named twice, is passed over, and an order that is no list is none', () => {
    assert.deepEqual(walk([ids[5], 'gone', ids[5], ids[2]]), walk([ids[5], ids[2]]));
    assert.deepEqual(walk('north'), order(farm));
  });
  one('setting the order is one step of the settings; the same again writes nothing, one that names a garden twice or none of the farm is refused, and null goes back to the farm\u2019s order', () => {
    global.LRFEngine = E;
    global.LRFCropData = require('../js/cropdata.js');
    require('../js/appassume.js');
    const state = { plan: farm }, steps = [], refused = [];
    const app = global.LRFAppAssume.create({ E, Lib, IO, state, planYear: () => 2027, UI: {}, save: {}, refuse: text => { refused.push(text); return false; },
      commit: (label, ops) => { steps.push(ops); state.plan = { ...state.plan, settings: ops[0].after }; return true; } });
    assert.equal(app.setHarvestOrder([ids[5], ids[2]]), true);
    assert.deepEqual([steps[0].length, steps[0][0].kind, steps[0][0].before, steps[0][0].after], [1, 'settings', farm.settings, { ...farm.settings, harvestOrder: [ids[5], ids[2]] }]);
    assert.equal(app.setHarvestOrder([ids[5], ids[2]]), false);
    for (const wrong of [[ids[5], ids[5]], ['gone'], [], 'north']) assert.equal(app.setHarvestOrder(wrong), false);
    assert.equal(refused.length, 4);
    assert.equal(app.setHarvestOrder(null), true);
    assert.deepEqual(state.plan.settings, farm.settings);
    assert.equal(steps.length, 2);
  });
}
console.log(JSON.stringify({passed,of:42,failed:[]}));

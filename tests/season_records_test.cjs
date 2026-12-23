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
for (const [name, file] of [['LRFSeedLib','seedlib'], ['LRFWeek','week'], ['LRFForecast','forecast'], ['LRFTrays','trays']]) global[name] = require(`../js/${file}.js`) || global[name];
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
console.log(JSON.stringify({passed,of:27,failed:[]}));

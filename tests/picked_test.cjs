'use strict';
// What was picked against what was forecast (LRFPicked.read), in figures a grower can work by hand: two beds of 35 ft of bush beans at 1.2 lb a
// foot, nine tenths sold at $5, picked July 12 to August 1: 75.6 lb, 25.2 a week. The same again is picked from August 30.
// A change to the rule that would lower a good yield, or read a week nobody wrote down as nothing picked, fails here.
// usage: node picked_test.cjs <app-dir> <plan.json (backup or shipped)>
process.env.TZ = 'America/New_York';
const fs = require('node:fs'), path = require('node:path');
const [appDir, planFile] = process.argv.slice(2), at = n => require(path.join(appDir, 'js', n));
const E = at('engine.js'), Lib = at('library.js'), IO = at('planio.js'), F = at('forecast.js'), P = at('picked.js'), S = at('succession.js');
const failed = [], state = { finished: false };
let of = 0;
const check = (name, ok, detail) => {
  of++;
  if (!ok) failed.push(name);
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(detail === undefined ? null : detail).slice(0, 900)));
};
process.on('exit', () => console.log(JSON.stringify({ passed: of - failed.length, of, finished: state.finished, failed })));
const raw = JSON.parse(fs.readFileSync(planFile, 'utf8')), core = raw.format ? IO.unpack(raw) : IO.split(raw).core;
const near = (a, b) => Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(a), Math.abs(b)), soil = core.beds.find(b => E.create(JSON.parse(JSON.stringify(core)), Lib).isSoilBed(b));
const BEAN = { id: 'bean_bush', name: 'Bush beans', family: 'Other', method: 'DS', baseUnit: 'lb', price: 5, dtm: 55, hw: 21, mk: 0.9, yBasis: 'ft', yield: 1, inRow: 6, rowSp: 12, seedsFt: 2, gh: 0, tray: 72, spc: 1, n: 1, p: 1, k: 1, seed1000: 1, tower: false, blackout: null };
const garden = { id: 'g', name: 'Front Field', type: 'field', active: true, order: 0, dtmFactor: 1, frost: true };
const bean = (id, bedId, date, more) => ({ id, bedId, cropId: 'bean_bush', date, ...more });
const both = (id, date, more) => [bean(id + '1', 'b1', date, more), bean(id + '2', 'b2', date, more)];
const farm = (plantings, { hw = 21, feet = 1.2, beds = 2 } = {}) => E.create({ ...core, settings: { ...core.settings, year: 2027, turnover: 7, frostLast: '05-03', frostFirst: '11-01', firstCoolField: '04-01', firstWarmField: '05-03', lastOutdoorField: '10-01' },
  gardens: [garden], beds: ['1', '2', '3'].slice(0, beds).map(n => ({ ...soil, id: 'b' + n, gardenId: 'g', bed: n, l: 35, active: true })), plantings, crops: [{ ...BEAN, hw }], varieties: [], customers: [], lrfNext: {}, assumptions: { v: 1, crops: { bean_bush: { field: { yield: feet } } }, varieties: {}, sell: {} } }, Lib);
const record = (date, marketable, plantingId = 'a1') => ({ id: date + plantingId, plantingId, cropId: 'bean_bush', date, unit: 'lb', marketable, culls: 3 });
const read = (eng, records, today) => P.read(F.build(eng, { year: 2027, use: 'commercial' }), eng, records, today);
const plan = [...both('a', '2027-05-18'), ...both('b', '2027-07-06')], eng = farm(plan);

const low = read(eng, [record('2027-07-13', 20.16), record('2027-07-20', 20.16), record('2027-07-27', 20.16)], '2027-08-03'), x = low.rows[0], a = x.advice;
check('three weeks at 20.16 lb of 25.2 are 20% under: $302.40 picked of $378 forecast, and 75.6 lb still to come', near(x.off, -0.2) && near(low.picked, 302.4) && near(low.forecast, 378) && near(x.left, 75.6), [x.off, low.picked, low.forecast, x.left]);
check('under every week: the yield it rests on is 1.2 lb a foot, the records say 0.96, and the rest of the season comes down from $378 to $302.40',
  !!a && a.what === 'lower' && !!a.yield && a.yield.kind === 'crops' && a.yield.id === 'bean_bush' && a.yield.env === 'field' && a.yield.value === 1.2 && a.to === 0.96 && near(a.rest.now, 378) && near(a.rest.then, 302.4), a);
const lowered = F.build(farm(plan, { feet: a.to }), { year: 2027, use: 'commercial' }), i0 = lowered.index(new Date(2027, 7, 2));
check('what it says the rest comes down to is what the forecast says once the yield is lowered', near(F.sum(lowered.rows[0].value, i0, 364), a.rest.then), [F.sum(lowered.rows[0].value, i0, 364), a.rest]);
check('nothing in the plan is changed by asking', near(read(eng, [], '2027-08-03').rows[0].left, 75.6) && eng.harvestFor('bean_bush').cells.field.value === 1.2);

const gap = read(eng, [record('2027-07-13', 25.2), record('2027-07-27', 25.2)], '2027-08-03').rows[0];
check('a week with no record is not one with nothing picked: two good weeks of three are on forecast', near(gap.off, 0) && !gap.advice && gap.weeks.filter(w => w.compared).length === 2, [gap.off, gap.advice]);
const longer = farm(both('a', '2027-05-18'), { hw: 42 }), weeksOf = (list, on, id) => list.map((n, i) => record(E.d2s(E.addDays(E.s2d(on), 7 * i)), n, id)), adviceOn = (e, list, today) => (read(e, list, today).rows[0] || {}).advice || null;
const bad = adviceOn(longer, weeksOf([25.2, 25.2, 12.6].map(n => n / 2), '2027-07-13'), '2027-08-03');
check('one bad week after two good ones is a planting failing, not a wrong yield: 6.3 lb a week to sow for', !!bad && bad.what === 'plan' && near(bad.off, -0.5) && near(bad.missing, 6.3), bad);
check('a planting that is all picked is not failing: its last week under asks for nothing', adviceOn(eng, weeksOf([25.2, 25.2, 12.6], '2027-07-13'), '2027-08-03') === null);
check('a light first week, or two, may be a slow start: nothing to do yet', adviceOn(eng, weeksOf([20.16], '2027-07-13'), '2027-07-20') === null && adviceOn(eng, weeksOf([20.16, 20.16], '2027-07-13'), '2027-07-27') === null);
const part = read(eng, [...weeksOf([20.16, 20.16, 20.16], '2027-07-13'), ...weeksOf([10], '2027-08-31')], '2027-08-31').rows[0];
check('what is picked so far this week is no longer left to pick: $50 less, with the yield as it stands and lowered', part.advice.what === 'lower' && near(part.advice.rest.now, 378 - 50) && near(part.advice.rest.then, 302.4 - 50), [part.now, part.advice.rest]);
// two beds that overlap by a week: the first, picked July 12 to August 1, gave out a week early; the second, from July 26, is all there
const lapped = farm([bean('a1', 'b1', '2027-05-18'), bean('a2', 'b2', '2027-06-01')]), done = [...weeksOf([12.6, 12.6], '2027-07-13', 'a1'), record('2027-07-27', 12.6, 'a2')];
check('a bed that is all picked was short in its last week, the next one is on its forecast: nothing is failing', adviceOn(lapped, done, '2027-08-03') === null, adviceOn(lapped, done, '2027-08-03'));
const full = [...weeksOf([12.6, 12.6, 12.6], '2027-07-13', 'a1'), record('2027-07-27', 12.6, 'a2')], weak = adviceOn(lapped, [...full, record('2027-08-03', 6.3, 'a2')], '2027-08-10');
check('the next one gives half of its own in its second week: 6.3 lb a week to sow for', !!weak && weak.what === 'plan' && near(weak.missing, 6.3), weak);
// the next bed is due from Friday July 30 and first picked on Monday: 12.6 lb of 18 that week
const lateBy = adviceOn(farm([bean('a1', 'b1', '2027-05-18'), bean('a2', 'b2', '2027-06-05')]), full.slice(0, 3), '2027-08-03');
check('a bed that starts three days late is a slow start, not failing', lateBy === null, lateBy);
const toMonday = farm(both('a', '2027-05-18', { hw: 22 })), short = weeksOf([25.2, 25.2, 12.6].map(n => n * 21 / 22), '2027-07-13');
check('picked until Monday August 2: on Friday it is over, and nothing is failing', adviceOn(toMonday, short, '2027-08-06') === null, adviceOn(toMonday, short, '2027-08-06'));
const early = adviceOn(eng, [record('2027-07-08', 25), ...weeksOf([20, 20, 20], '2027-07-13')], '2027-08-03'), ahead = adviceOn(longer, [record('2027-07-08', 10), ...weeksOf([13.6, 13.6, 13.6], '2027-07-13')], '2027-08-03');
check('what was picked the week before its forecast came early: the weeks after it, short by as much, are no wrong yield, and 8% over is no surplus', early === null && ahead === null, [early, ahead]);
const now = read(eng, [record('2027-07-13', 25.2), record('2027-07-19', 5)], '2027-07-20').rows[0];
check('this week is not compared until it is over: 5 lb so far, and 121 lb of the season still to come', near(now.off, 0) && now.now === 5 && near(now.left, 25.2 * 5 - 5), [now.off, now.now, now.left]);

const over = read(longer, ['13', '20', '27'].map(n => record('2027-07-' + n, 15.12)), '2027-08-03').rows[0].advice;
check('20% over every week, 12.6 lb forecast: 2.5 lb more a week to offer, to the last day of this picking', !!over && over.what === 'offer' && near(over.off, 0.2) && Math.abs(over.more - 2.5) < 0.1 && near(over.worth, over.more * 5) && E.d2s(over.until) === '2027-08-22', over);
const own = read(farm(both('a', '2027-05-18', { yield: 42 }).concat(both('b', '2027-07-06'))), ['13', '20', '27'].map(n => record('2027-07-' + n, 10)), '2027-08-03').rows[0].advice;
check('a yield typed for one planting is that planting’s own: no figure on the list is offered to lower', !!own && own.what === 'lower' && own.yield === null, own);
const home = read(farm([bean('a1', 'b1', '2027-05-18'), bean('a2', 'b2', '2027-05-18', { use: 'personal' })]), [record('2027-07-13', 12.6), record('2027-07-13', 9, 'a2')], '2027-07-20').rows[0];
check('what is picked for the farm’s own table is in neither figure', near(home.off, 0) && near(home.picked, 12.6), [home.picked, home.forecast]);
// a bed under cover with a yield of its own, and one in the field
const house = core.gardens.find(g => g.type !== 'field' && g.active !== false && core.beds.some(b => b.gardenId === g.id && E.create(JSON.parse(JSON.stringify(core)), Lib).isSoilBed(b))), inside = { ...core.beds.find(b => b.gardenId === house.id && E.create(JSON.parse(JSON.stringify(core)), Lib).isSoilBed(b)), bed: '9', l: 35, active: true };
const under = E.create({ ...core, beds: [inside], plantings: [], gardens: [house] }, Lib).envOf(inside);
const made = (plantings, more, crop) => { const e = farm(plantings, { beds: 3 }), plan = JSON.parse(JSON.stringify(e.plan)); Object.assign(plan.crops[0], crop); more(plan); return E.create(plan, Lib); };
const twoPlaces = made([bean('a1', 'b1', '2027-05-18'), bean('a2', inside.id, '2027-05-18')], q => { q.gardens.push(house); q.beds.push(inside); q.assumptions.crops.bean_bush[under] = { yield: 1.2 }; });
const places = adviceOn(twoPlaces, weeksOf([12.6, 12.6, 12.6], '2027-07-13', 'a1'), '2027-08-03');
check('half of the forecast stands in another place nobody recorded: the yield of the place that gave all of its own is not offered to lower', !!places && places.yield === null, places);
// 30% of the beans packed as bags, a pound to a bag
const bags = made(plan, q => { q.assumptions.sell = { bean_bush: { things: { bag: { id: 'bag', n: 1, name: 'Bag of beans', from: 'harvest', unit: 'bag', price: 5, share: 30, holds: 1, of: 'lb' } } } }; });
const split = read(bags, ['', 'bag'].flatMap(thing => weeksOf([12.6, 12.6, 12.6], '2027-07-13').map(q => (thing ? { ...q, thing, unit: 'bag' } : q))), '2027-08-03');
check('packed two ways, more in bags than planned says nothing about the bed: no yield to lower and nothing to offer', split.rows.length === 2 && split.rows.every(q => q.off !== null && q.advice === null), split.rows.map(q => [q.row.key, q.off, q.advice]));
// cleared in one cut, each lot over two weeks
const lots = made([bean('a1', 'b1', '2027-05-18'), bean('a2', 'b2', '2027-06-01'), bean('a3', 'b3', '2027-06-15')], q => { q.assumptions.sell = { bean_bush: { pattern: 'once' } }; });
const lot = 37.8, cuts = ['13', '20', '27', '34', '41', '48'].map((d, i) => record(E.d2s(new Date(2027, 6, +d)), lot / 2, 'a' + (1 + (i >> 1))));
check('a crop cleared in one cut, half this week and half the next, is on its forecast', adviceOn(lots, cuts.slice(0, 5), '2027-08-17') === null && adviceOn(lots, cuts, '2027-08-24') === null, [adviceOn(lots, cuts.slice(0, 5), '2027-08-17'), read(lots, cuts.slice(0, 5), '2027-08-17').rows[0].weeks.filter(w => w.recorded).map(w => [w.key, w.picked, w.forecast])]);
// a year's edges: under cover from November to the end of February, 88.2 lb a week
const winter = made([bean('a1', inside.id, '2027-09-07')], q => { q.gardens.push({ ...house, frost: false }); q.beds.push(inside); q.assumptions.crops.bean_bush[under] = { yield: 48 }; }, { hw: 120, dtm: 55 });
const inYear = read(winter, weeksOf([66, 66, 66], '2027-11-09', 'a1'), '2027-11-30').rows[0];
check('what is left to pick is this year’s, though the bed is picked into the next', !!inYear && !!inYear.advice && inYear.advice.what === 'lower' && near(inYear.advice.rest.now, inYear.left * inYear.price), inYear && [inYear.advice, inYear.left * inYear.price]);
const last = made([bean('a1', inside.id, '2026-09-20')], q => { q.gardens.push({ ...house, frost: false }); q.beds.push(inside); q.assumptions.crops.bean_bush[under] = { yield: 48 }; }, { hw: 120, dtm: 55 });
const cut = read(last, [record('2026-12-29', 50.4, 'a1'), record('2027-01-02', 37.8, 'a1')], '2027-01-05').rows[0];
check('the week that crosses New Year is compared on this year’s days alone', !!cut && near(cut.weeks[0].picked, 37.8) && near(cut.weeks[0].forecast, 37.8), cut && cut.weeks[0]);
// more to sow: a third bed is open, and half of what a whole one gives in a week is missing
const third = farm(plan, { beds: 3 }), row = F.build(third, { year: 2027, use: 'commercial' }).rows[0], more = S.sowMore(third, row, { today: '2027-07-13', want: 6.3 });
check('6.3 lb a week short on July 13: about 18 ft sown that day in the open bed, picked from September 6 for three weeks', !!more && more.bed.id === 'b3' && E.d2s(more.sow) === '2027-07-13' && E.d2s(more.firstPick) === '2027-09-06' && more.ft >= 17.5 && more.ft <= 20 && more.week >= 6.3 - 1e-6, more && [more.bed.id, E.d2s(more.sow), E.d2s(more.firstPick), more.ft, more.week, more.units]);
// the same, of a crop that keeps for four weeks: what is on hand builds up, and the first week would never look like enough
const keeps = made(plan, q => { q.assumptions.sell = { bean_bush: { keep: 4 } }; }), kept = S.sowMore(keeps, F.build(keeps, { year: 2027, use: 'commercial' }).rows[0], { today: '2027-07-13', want: 2 });
check('2 lb a week short of a crop that keeps: about 6 ft are sown, not the whole bed', !!kept && kept.ft >= 5.5 && kept.ft <= 6.5 && kept.week >= 2 - 1e-6, kept && [kept.ft, kept.week]);
const none = S.sowMore(eng, x.row, { today: '2027-09-20', want: 6.3 });
check('too late in the season for one to be picked: nothing is offered', none === null, none);
state.finished = true;
process.exitCode = failed.length ? 1 : 0;

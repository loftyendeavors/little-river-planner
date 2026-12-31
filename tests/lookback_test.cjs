'use strict';
// How good the Forecast was, and how early (LRFLookBack.read), in figures a grower can work by hand: two beds of 35 ft of bush beans at 1.6 lb a
// foot, nine tenths sold, picked July 12 to August 8, 2027: 100.8 lb, 25.2 a week.
// Seven to three weeks before, the Forecast said 25.2 lb of each week; two weeks before, 16. Picked: 16, 16, 15 and 25.2.
// A change that would promise a crop too early, or read a week nobody wrote down as nothing picked, fails here.
// usage: node lookback_test.cjs <app-dir> <plan.json (backup or shipped)>
process.env.TZ = 'America/New_York';
const fs = require('node:fs'), path = require('node:path');
const [appDir, planFile] = process.argv.slice(2), at = n => require(path.join(appDir, 'js', n));
const E = at('engine.js'), Lib = at('library.js'), IO = at('planio.js'), F = at('forecast.js'), Log = at('forecastlog.js'), L = at('lookback.js');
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
const BEAN = { id: 'bean_bush', name: 'Bush beans', family: 'Other', method: 'DS', baseUnit: 'lb', price: 5, dtm: 55, hw: 28, mk: 0.9, yBasis: 'ft', yield: 1, inRow: 6, rowSp: 12, seedsFt: 2, gh: 0, tray: 72, spc: 1, n: 1, p: 1, k: 1, seed1000: 1, tower: false, blackout: null };
const bean = (id, bedId, date, more) => ({ id, bedId, cropId: 'bean_bush', date, ...more });
const farm = (plantings, sell = {}) => E.create({ ...core, settings: { ...core.settings, year: 2027, turnover: 7, frostLast: '05-03', frostFirst: '11-01', firstCoolField: '04-01', firstWarmField: '05-03', lastOutdoorField: '10-01' },
  gardens: [{ id: 'g', name: 'Front Field', type: 'field', active: true, order: 0, dtmFactor: 1, frost: true }], beds: ['1', '2'].map(n => ({ ...soil, id: 'b' + n, gardenId: 'g', bed: n, l: 35, active: true })), plantings, crops: [BEAN], varieties: [], customers: [], lrfNext: {}, assumptions: { v: 1, crops: { bean_bush: { field: { yield: 1.6 } } }, varieties: {}, sell } }, Lib);
const both = (date, more) => [bean('a1', 'b1', date, more), bean('a2', 'b2', date, more)], eng = farm(both('2027-05-18')), model = F.build(eng, { year: 2027, use: 'commercial' });
const KEY = 'bean_bush|lb', plus = (day, n) => E.d2s(E.addDays(E.s2d(day), n)), WEEKS = [0, 7, 14, 21].map(n => plus('2027-07-12', n)), OVER = '2027-08-09';
const record = (week, marketable, more) => ({ id: week + marketable, plantingId: 'a1', cropId: 'bean_bush', date: plus(week, 1), unit: 'lb', marketable, culls: 3, ...more });
const picks = list => list.map((n, i) => (n === null ? null : record(WEEKS[i], n))).filter(Boolean);
/** The records of April 5 on, one a Monday: what each said of a week is what `says(weeks ahead, the week's place)` gives. */
function book(says, { weeks = WEEKS, until = OVER, not = [], key = KEY } = {}) {
  const forecasts = {};
  for (let on = '2027-04-05'; on <= until; on = plus(on, 7)) {
    if (not.includes(on)) continue;
    const row = {};
    weeks.forEach((week, i) => { const ahead = Math.round((E.s2d(week) - E.s2d(on)) / 604800000), n = ahead >= 0 && ahead < 8 ? says(ahead, i, on) : 0; if (n) row[ahead] = n; });
    forecasts[on] = { at: on + 'T12:00:00.000Z', day: on, rows: Object.keys(row).length ? { [key]: row } : {} };
  }
  return { forecasts };
}
const read = (kept, entries, more = {}) => L.read(more.model || model, more.eng || eng, kept, { entries, today: OVER, ...more });
const issue = book(ahead => (ahead >= 3 ? 25.2 : 16)), got = read(issue, picks([16, 16, 15, 25.2])), x = got.rows[0];
check('the forecast is 25.2 lb a week from July 12 to August 8, before any of this', WEEKS.every(w => { const i = model.index(E.s2d(w)); return near(F.sum(model.rows[0].picked, i, i + 6), 25.2); }));
check('seven to three weeks before, 1 of 4 weeks was good; two and one before, all 4: promise two weeks ahead', got.rows.length === 1 && x.kind === 'later' && x.good === 2 && x.held.join() === '4,4,1,1,1,1,1' && x.n.join() === '4,4,4,4,4,4,4', x || got);
check('each week has what was said of it at each distance, and what was picked', x.weeks.map(w => w.key).join() === WEEKS.join() && x.weeks[2].said.join() === '16,16,25.2,25.2,25.2,25.2,25.2' && x.weeks[2].picked === 15 && x.weeks.every(w => w.state === 'told'), x.weeks);
check('72.2 lb picked of 100.8 forecast seven weeks before is 28% under', near(x.off[6], 72.2 / 100.8 - 1) && near(x.off[1], 72.2 / 64 - 1), x.off);
const edge = read(book(() => 20), picks([17, 17, 17, 17])).rows[0], under = read(book(() => 20), picks([16.9, 16.9, 17, 17])).rows[0];
check('17 lb of 20 is a good week, 16.9 is not', edge.held[6] === 4 && under.held[6] === 2, [edge.held, under.held]);
const steady = read(book(() => 25.2), picks([25, 26, 24, 25])).rows[0];
check('good at every distance: it can be promised seven weeks ahead', steady.kind === 'good' && steady.good === 7, steady);
const dip = read(book(ahead => (ahead === 2 ? 60 : 25.2)), picks([25, 25, 25, 25])).rows[0];
check('a crop is not promised past a distance that did not hold, whatever a farther one says', dip.kind === 'later' && dip.good === 1, dip);
const never = read(book((ahead, i) => (ahead >= 1 && i < 2 ? 60 : 25.2)), picks([40, 40, 38, 40])).rows[0];
check('short even one week before, without the same being off all along: not to be promised at all', never.kind === 'later' && never.good === 0, never);
const low = read(book(() => 25.2), picks([17, 17, 17, 17])).rows[0], high = read(book(() => 25.2), picks([32, 32, 32, 32])).rows[0];
check('a third under at every distance is the yield, and so is a quarter over', low.kind === 'yield' && near(low.off[0], 17 / 25.2 - 1) && high.kind === 'yield' && near(high.off[6], 32 / 25.2 - 1), [low, high]);

const three = read(book(ahead => (ahead >= 3 ? 25.2 : 16)), picks([16, null, 15, 25.2])).rows[0];
check('a week nobody wrote down is not one with nothing picked: it stands apart, and three weeks are judged', three.told === 3 && three.missing === 1 && three.weeks[1].state === 'unwritten' && three.n[0] === 3 && three.held[0] === 3, three);
const thin = read(issue, picks([16, null, null, 25.2]));
check('two weeks written down are too few to go by', !thin.rows.length && thin.few.length === 1 && thin.few[0].told === 2 && thin.few[0].missing === 2, thin);
const fresh = read(issue, picks([16, 16]), { today: '2027-07-26' });
check('two weeks over, both written down, are too few to go by as well', !fresh.rows.length && fresh.few[0].told === 2 && fresh.few[0].missing === 0, fresh);
const long = farm(both('2027-05-18', { hw: 42 })), many = [...WEEKS, plus(WEEKS[3], 7), plus(WEEKS[3], 14)], sixth = L.read(F.build(long, { year: 2027, use: 'commercial' }), long, book(() => 16.8, { weeks: many, until: '2027-08-23' }), { entries: picks([16, 16, 16]), today: '2027-08-23' });
check('three weeks written down of six due are less than two thirds: nothing is advised', !sixth.rows.length && sixth.few[0].told === 3 && sixth.few[0].missing === 3, sixth);
// each Monday's record was made before what happened later that week
const fails = (on, entries) => { const e = farm(both('2027-05-18', { failed: { on } })), m = F.build(e, { year: 2027, use: 'commercial' }); return L.read(m, e, book((ahead, i, made) => (made > on ? 0 : 25.2)), { entries, today: OVER }); };
const lost = fails('2027-07-24', picks([25, 25])), z = lost.rows[0], whole = fails('2027-07-08', []);
check('beds that failed on July 24 still leave two weeks short: that is no wrong yield', !!z && z.weeks[3].state === 'told' && z.weeks[3].picked === 0 && z.held.join() === '3,2,2,2,2,2,2' && z.kind === 'later', lost);
check('beds that failed before their first picking are gone from the Forecast, and are looked back on all the same: none of 4 good two weeks before, and no wrong yield', !F.build(farm(both('2027-05-18', { failed: { on: '2027-07-08' } })), { year: 2027, use: 'commercial' }).rows.length && whole.rows.length === 1 && whole.rows[0].name === 'Bush beans' && whole.rows[0].held.join() === '3,2,1,0,0,0,0' && whole.rows[0].kind === 'later', whole);
const taken = L.read(F.build(farm([]), { year: 2027, use: 'commercial' }), farm([]), book(() => 25.2), { entries: [], today: OVER });
check('a crop taken out of the plan altogether is not looked back on', !taken.rows.length && !taken.few.length, taken);
// the plan as it stands after its beds were cleared: nothing to pick from the week on
const clearedFrom = week => ({ ...model, rows: model.rows.map(r => ({ ...r, picked: r.picked.map((n, i) => (i < F.periods(model, 'week').find(c => c.key === week).i0 ? n : 0)) })) });
const none = read(book(ahead => (ahead >= 3 ? 25.2 : 0)), [], { model: clearedFrom(WEEKS[0]) }).rows[0];
check('nothing left to pick by the week itself, and nothing written down: nothing was picked', !!none && none.told === 4 && none.held[6] === 0 && none.held[0] === 4, none);

const blind = read(book(() => 0), picks([20, 20, 20, 20])).rows[0], quick = read(book(ahead => (ahead >= 5 ? 0 : 25.2)), picks([25, 25, 25, 25])).rows[0];
check('20 lb a week the Forecast never said anything of is no crop to promise', !!blind && blind.kind === 'later' && blind.good === 0 && blind.unseen[0] === 4, blind);
check('a crop first planned four weeks before its picking can be promised four weeks ahead, not seven', quick.kind === 'later' && quick.good === 4 && quick.unseen[4] === 4, quick);
const worn = read(book(() => 25.2), picks([25, 25, 12, 10])).rows[0];
const cleared = read(book(ahead => (ahead ? 25.2 : 0)), picks([21]), { model: clearedFrom(WEEKS[1]) }).rows[0];
check('two good weeks, then half: beds that gave out, no wrong yield, though the season is 28% under', worn.off.every(n => n < -0.15) && worn.kind === 'later', worn);
check('beds cleared after one light week, by hand and not marked failed: no wrong yield either', cleared.told === 4 && cleared.kind === 'later', cleared);
const again = read(book((ahead, i, made) => (made > '2027-07-28' && made < '2027-08-08' ? 0 : 25.2)), picks([25, 25, 25])).rows[0];
check('a part that was off in the week of August 2 and is on again: that week is left out, and three good weeks stand', again.told === 3 && again.missing === 0 && again.kind === 'good', again);
const little = read(book(() => 1.8), picks([2, 2, 2, 2])).rows[0];
check('1.8 lb forecast and 2 picked was forecast', little.unseen[0] === 0 && little.held[0] === 4, little);
const closed = (() => { const e = farm(both('2027-05-18')), plan = JSON.parse(JSON.stringify(e.plan)); plan.gardens[0].type = 'tunnel'; plan.settings.features = { greenhouses: false, greenhousesOff: '2027-08-04' }; return E.create(plan, Lib); })();
const Off = at('features.js'), shut = L.read(model, closed, book((ahead, i, made) => (made > '2027-08-04' ? 0 : 25.2)), { entries: picks([25, 25, 25]), today: OVER });
check('a part switched off on August 4: that week and those after it are not held against the Forecast, and three good weeks stand', Off.offFrom(closed.plan, Off.partOf(closed, closed.bedOf('b1'))) === '2027-08-04' && shut.rows.length === 1 && shut.rows[0].told === 3 && shut.rows[0].missing === 0 && shut.rows[0].kind === 'good', shut);

const missed = read(book(() => 25.2, { not: ['2027-06-21'] }), picks([25, 25, 25, 25])).rows[0];
check('a Monday week the planner was not opened in says nothing of the weeks after it: those distances have a week less', missed.n.join() === '4,4,3,3,3,3,4' && missed.weeks[0].said[2] === null && missed.kind === 'good', missed);
const late = read({ forecasts: Object.fromEntries(Object.entries(issue.forecasts).filter(([on]) => on >= '2027-06-14')) }, picks([16, 16, 15, 25.2]));
check('records that began on June 14 reach one week from seven before and two from six: not enough to say', !late.rows.length && late.few[0].n.join() === '4,4,4,4,3,2,1', late.few[0]);
const early = read(issue, picks([16, 16, 15, 25.2]), { today: '2027-08-08' });
check('a week is not judged until it is over', early.rows[0].told === 3 && early.rows[0].weeks.length === 3, early);
const home = farm([bean('a1', 'b1', '2027-05-18'), bean('a2', 'b2', '2027-05-18', { use: 'personal' })]), own = L.read(F.build(home, { year: 2027, use: 'commercial' }), home, issue, { entries: [...picks([16, 16, 15, 25.2]), record(WEEKS[0], 9, { id: 'own', plantingId: 'a2' })], today: OVER });
check('what is picked for the farm’s own table is not counted', own.rows[0].weeks[0].picked === 16, own.rows[0].weeks[0]);
const things = { bean_bush: { things: { bag: { id: 'bag', n: 1, name: 'Bag of beans', from: 'harvest', unit: 'bag', price: 5, share: 30, holds: 1, of: 'lb' } } } }, bags = farm(both('2027-05-18'), things);
const packed = L.read(F.build(bags, { year: 2027, use: 'commercial' }), bags, book(() => 25.2), { entries: picks([17, 17, 17, 17]), today: OVER }).rows.find(r => r.key === KEY);
check('of a crop packed two ways one line a third under does not say that the yield is wrong', !!packed && packed.kind === 'later' && packed.good === 0, packed);

const sale = (week, amount, more) => ({ id: week, date: plus(week, 2), product: KEY, amount, ...more });
const sold = read(issue, picks([16, 16, 15, 25.2]), { sales: [sale(WEEKS[0], 14), sale(WEEKS[1], 12, { gone: true }), sale(WEEKS[2], 11, { held: true })] });
check('14 lb sold in the first week; a sale taken back and one still held are not', sold.sales === true && sold.rows[0].weeks.map(w => w.sold).join() === '14,0,0,0' && got.sales === false, sold.rows[0].weeks);

const from = days => read({ forecasts: { [days]: { at: days + 'T12:00:00.000Z', day: days, rows: {} } } }, [], { today: days }).from;
check('records from April 5 reach the week of July 12 in time: three weeks picked by August 2', from('2027-04-05').row.key === KEY && from('2027-04-05').week === '2027-07-12' && from('2027-04-05').day === '2027-08-02', from('2027-04-05'));
check('records from May 31 reach seven weeks on to July 19, and the third week ends August 9', from('2027-05-31').week === '2027-07-19' && from('2027-05-31').day === '2027-08-09');
check('records from June 14 come too late for this crop, and with no record there is no day', from('2027-06-14') === null && read({}, []).from === null);
const before = JSON.stringify(eng.plan) + JSON.stringify(issue);
read(issue, picks([16, 16, 15, 25.2]));
check('nothing in the plan or its records is changed by looking', JSON.stringify(eng.plan) + JSON.stringify(issue) === before);
state.finished = true;

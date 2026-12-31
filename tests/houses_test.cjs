'use strict';
/* What the Climate page says of a greenhouse (#505, js/houses.js), from made-up readings: a reading's age, what needs the grower, a
 * day's figures, a day with no reading, the heater's hours, the night in words. A screen's own behaviour is climate_page_check.py's.
 * usage: node houses_test.cjs <app-dir>
 */
const path = require('path'), assert = require('assert');
const app = process.argv[2];
const results = [];
let finished = false;
const t = (name, fn) => {
  try {
    fn();
    results.push({ name, ok: true });
  } catch (e) {
    results.push({ name, ok: false, detail: String((e && e.message) || e).slice(0, 400) });
  }
};
process.on('exit', () => {
  const failed = results.filter(r => !r.ok).map(r => ({ name: r.name, detail: r.detail }));
  const passed = results.length - failed.length;
  if (!finished) failed.push({ name: 'the test ran to its end' });
  console.log(JSON.stringify({ passed, of: results.length, failed }));
});
global.window = global;
require(path.resolve(app, 'js/houses.js'));
const H = global.LRFHouses;

const NOW = new Date(2027, 0, 12, 9, 30).getTime(), MIN = 60000, TODAY = '2027-01-12';
const record = { id: 'a', name: 'Production House A', gas: { thermsPerHour: 2, dollarsPerTherm: 1.5 }, plan: { shape: 'gothic' } };
const read = (more = {}) => ({ name: 'House A', at: new Date(NOW - 5 * MIN).toISOString(), t: 48, rh: 80, setF: 45, heat1: false, heat2: false, vent: 0, cool: [false], alarm: 'NONE', hold: false, ...more });
const row = (hour, more = {}) => ({ date: TODAY, hour, n: 30, t: 48, tmin: 47, tmax: 49, rh: 80, setF: 45, heatPct: 0, heat2Pct: 0, vent: 0, coolPct: 0, outF: 30, ...more });
const shape = (now, more = {}) => H.shape([record], { now: now ? { a: now } : {}, hours: {}, night: {}, ...more }, NOW);
const house = (now, more) => shape(now, more).houses.a;
const needs = (now, more, notices) => H.needs(shape(now, more).houses, notices, NOW).map(n => n.title);
const old = minutes => ({ at: new Date(NOW - minutes * MIN).toISOString() });

t('a house in order needs nothing', () => {
  assert.deepEqual(needs(read()), []);
  assert.deepEqual(H.state(house(read()), NOW), { level: 'ok', word: 'Set point 45°F' });
});
t('a reading 44 minutes old is new, one of 46 is said to be old', () => {
  assert.deepEqual(needs(read(old(44))), []);
  assert.deepEqual(needs(read(old(46))), ['The reading is old']);
  assert.equal(H.state(house(read(old(46))), NOW).word, 'Old reading');
});
t('a reading past 30 minutes is offline before any send, and temporary set points are not carried', () => {
  assert.equal(H.isOffline(house(read(old(30))), NOW), false);
  assert.equal(H.isOffline(house(read(old(31))), NOW), true);
  assert.equal(H.isOffline(house(read(old(40))), NOW), true);
  assert.equal(H.isOffline(house(null), NOW), true);
  const tempHouse = house(read({ temp: true, tempUntil: '18:00' }));
  assert.equal('temporary' in tempHouse, false);
  assert.equal(H.state(tempHouse, NOW).word, 'Set point 45°F');
});
t('a controller silent for three hours is said, and a house the service left out stays on the page with no reading', () => {
  assert.deepEqual(needs(read(old(181))), ['No reading from the controller']);
  assert.equal(house(null).now, null);
  assert.equal(H.state(house(null), NOW).word, 'No reading');
  assert.deepEqual(needs(null), ['No reading from the controller']);
});
t('every house gone old at once is one line, not one for each', () => {
  const b = { ...record, id: 'b', name: 'Production House B' };
  const titles = (x, y) => H.needs(H.shape([record, b], { now: { a: read(old(x)), b: read(old(y)) } }, NOW).houses, [], NOW).map(n => n.title);
  assert.deepEqual(titles(50, 60), ['The readings are old']);
  assert.deepEqual(titles(5, 60), ['The reading is old']);
});
t('an old reading is never read as a cold house', () => assert.deepEqual(needs(read({ ...old(60), t: 30 })), ['The reading is old']));
t('three degrees under the set point is let be, four is said', () => {
  assert.deepEqual(needs(read({ t: 42 })), []);
  assert.deepEqual(needs(read({ t: 41 })), ['4°F below set point']);
});
t('an alarm comes before everything else, and NONE is no alarm', () => {
  assert.equal(needs(read({ alarm: 'LOW TEMP', t: 40, heat1: true, vent: 20 }))[0], 'Alarm at the controller: LOW TEMP');
  assert.equal(house(read()).now.alarm, null);
});
t('the heat on with the vents open is said', () => {
  assert.deepEqual(needs(read({ heat1: true, vent: 20 })), ['Heat on while vents or fans run']);
  assert.deepEqual(needs(read({ heat1: true })), []);
});
t('a change the service stopped is said once, by the house', () => {
  const block = { why: 'The controller kept 45.', at: new Date(NOW - 60 * MIN).toISOString() };
  const notice = { k: 'block:a', at: block.at, text: 'House A is stopped.' };
  assert.deepEqual(needs(read({ block }), {}, [notice]), ['A change did not go through']);
});
t('a service notice is shown for a day and then let go', () => {
  const at = hours => [{ k: 'drift:a', at: new Date(NOW - hours * 60 * MIN).toISOString(), text: 'House A was changed to 50.' }];
  assert.deepEqual(needs(read(), {}, at(23)), ['Changed outside Houses']);
  assert.deepEqual(needs(read(), {}, at(25)), []);
});
t('heat the controller does not run is told with the night, and is no fault', () => {
  const night = { date: TODAY, complete: true, lowF: 43.6, outLowF: 25, heaterHours: 0, otherHeat: { hours: 10, estBurnerHours: 0.9, peakF: 52 } };
  const answers = { night: { a: night } };
  assert.deepEqual(needs(read(), answers), []);
  assert.equal(H.nightWords(house(read(), answers), NOW), "Low last night 44°F, with 25°F outside. The main heat did not run. Other heat ran about 54 minutes, estimated.");
  assert.equal(H.nightWords(house(read(), { night: { a: { ...night, date: '2027-01-11' } } }), NOW), '');
  // where the backup is counted from its firings (#1133), the older one-swing-an-hour guess is not said beside it
  assert.equal(H.nightWords({ ...house(read(), answers), backupCounted: true }, NOW), 'Low last night 44°F, with 25°F outside. The main heat did not run.');
});
t('a day with no reading has no figures, not zeros', () => {
  const days = shape(read(), { hours: { a: { '2027-01-10': [], [TODAY]: [row(1)] } } }).days.a;
  assert.deepEqual(Object.keys(days), [TODAY]);
  assert.equal(H.day([{ ...row(1), t: null }], TODAY, record.gas, NOW), null);
});
t('heat for a quarter of two whole hours is half an hour: a therm, and its cost in whole dollars', () => {
  const d = H.day([row(1, { heatPct: 25 }), row(2, { heatPct: 25 }), row(3)], TODAY, record.gas, NOW);
  assert.deepEqual([d.heaterHours, d.therms, d.usd], [0.5, 1, 2]);
});
t('an hour read 8 times is a whole hour once it is past, and only the hour under way counts in part', () => {
  const d = (hour, n) => H.day([row(hour, { heatPct: 100, n })], TODAY, record.gas, NOW).heaterHours;
  assert.equal(d(3, 8), 1);
  assert.equal(d(9, 15), 0.5);
});
t('what a house burns is not known: hours, and no dollars', () => {
  const d = H.day([row(1, { heatPct: 50 })], TODAY, null, NOW);
  assert.deepEqual([d.heaterHours, d.therms, d.usd], [0.5, null, null]);
});
t('shipped house records (#1116): Houses A and B count 150,000 Btu/h (1.5 therms/h at $1.977) and Glass GH stays unpriced', () => {
  require(path.resolve(app, 'js/housesdata.js'));
  const byId = Object.fromEntries(global.LRFHousesData.map(r => [r.id, r]));
  assert.deepEqual([byId.a.gear.heater.btu, byId.a.gas.thermsPerHour, byId.a.gas.dollarsPerTherm], [150000, 1.5, 1.977]);
  assert.deepEqual([byId.b.gear.heater.btu, byId.b.gas.thermsPerHour, byId.b.gas.dollarsPerTherm], [150000, 1.5, 1.977]);
  assert.equal(byId.glass.gas, null);
  const ten = Array.from({ length: 10 }, (_, i) => row(i, { date: '2027-01-11', heatPct: 100 }));
  const a = H.day(ten, '2027-01-11', byId.a.gas, NOW);
  const b = H.day(ten, '2027-01-11', byId.b.gas, NOW);
  const g = H.day(ten, '2027-01-11', byId.glass.gas, NOW);
  assert.deepEqual([a.heaterHours, a.therms, a.usd], [10, 15, 30]);
  assert.deepEqual([b.heaterHours, b.therms, b.usd], [10, 15, 30]);
  assert.deepEqual([g.heaterHours, g.therms, g.usd], [10, null, null]);
});
// ── what stands in a house, the start and the plan together (#1046) ──
const HC = require(path.resolve(app, 'js/housecontrols.js'));
const STAMP = '2026-12-22T20:17:00.000Z';
const shipped = () => require(path.resolve(app, 'js/housesdata.js'));
const tenHours = Array.from({ length: 10 }, (_, i) => row(i, { date: '2027-01-11', heatPct: 100 }));
const gasDay = r => { const d = H.day(tenHours, '2027-01-11', r.gas, NOW); return [d.heaterHours, d.therms, d.usd]; };
t('nothing saved: every house is its record, as it was', () => {
  const list = shipped();
  assert.ok(HC.records(list, undefined).every((r, i) => r === list[i]));
  assert.ok(HC.records(list, {}).every((r, i) => r === list[i]));
});
t('a heater size he wrote moves the gas; another fuel keeps the hours and has no cost, never $0 and never the natural gas price', () => {
  const [a] = shipped(), put = fields => HC.record(a, HC.putThing(a, undefined, 'heater', fields, STAMP));
  assert.deepEqual(gasDay(put({ btu: 100000 })), [10, 10, 20]);
  assert.deepEqual(gasDay(put({ fuel: 'propane' })), [10, 15, null]);
  const emptied = HC.putThing(a, HC.putThing(a, undefined, 'heater', { btu: 100000 }, STAMP), 'heater', { btu: 0 }, STAMP);
  assert.equal(emptied.gear.heater.btu, 150000, 'a box emptied brings the record’s size back');
  assert.equal(HC.putThing(a, undefined, 'heater', { btu: 150000 }, STAMP), null, 'the record’s own figure is no change');
});
t('a thing taken out is saved as gone, and Nothing on an output takes its thing out and frees it in one', () => {
  const [a] = shipped(), house = HC.freeOutput(a, undefined, 'c1', 'louvers', STAMP);
  assert.deepEqual([house.gear.louvers.gone, house.free], [true, { c1: true }]);
  assert.deepEqual([HC.record(a, house).gear.louvers.by, HC.record(a, house).drives.c1], ['none', { as: 'none' }]);
  const back = HC.putThing(a, house, 'louvers', { by: 'c1', next: '' }, STAMP);
  assert.deepEqual([HC.record(a, back).gear.louvers.n, HC.record(a, back).drives.c1.as, back.free], [4, 'louvers', {}]);
});
t('an output a thing stands on is never read as joined to nothing: said again it clears the old word, and a second kind of heater takes no other off', () => {
  const [a] = shipped(), both = { gear: { louvers: { by: 'c1', n: 3, src: 'You', at: STAMP } }, free: { c1: true } };
  assert.equal(HC.record(a, both).drives.c1.as, 'louvers');
  const again = HC.putThing(a, both, 'louvers', { by: 'c1', next: '' }, STAMP);
  assert.deepEqual(again, { gear: both.gear, free: {} });
  assert.equal(HC.putThing(a, again, 'louvers', { by: 'c1', next: '' }, STAMP), null);
  for (const by of ['ask', 'own']) assert.deepEqual(HC.record(a, HC.putThing(a, undefined, 'boiler', { by }, STAMP)).drives.h1, a.drives.h1);
});
t('what one browser remembered is taken into the plan once: the plan’s own word stands, and 200,000 is not taken for A or B', () => {
  const list = shipped();
  const owned = { a: { heater: { btu: 200000 }, haf: { cfm: 1500 }, backup: { atF: 45 } }, b: { heater: { btu: 200000 } }, glass: { louvers: { n: 3 } } };
  const freed = { glass: { c2: true, c3: true } };
  const planned = { a: { gear: { backup: { by: 'own', atF: 38, src: 'You', at: STAMP } } } };
  const took = HC.takeIn(list, planned, owned, freed, STAMP);
  assert.deepEqual([took.a.gear.haf.cfm, took.a.gear.backup.atF, 'heater' in took.a.gear, 'b' in took], [1500, 38, false, false]);
  assert.equal(took.glass.gear.louvers.n, 3);
  assert.deepEqual(took.glass.free, { c2: true }, 'c3 was joined to nothing already');
  assert.equal(HC.takeIn(list, took, owned, freed, STAMP), null, 'a second opening takes nothing in');
  assert.equal(HC.takeIn(list, undefined, {}, {}, STAMP), null);
});

t('the low and the high of a day are the hours’ own, not their averages', () => {
  const d = H.day([row(1, { tmin: 41 }), row(2, { tmax: 66 })], TODAY, null, NOW);
  assert.deepEqual([d.minF, d.maxF, d.meanF], [41, 66, 48]);
});
t('a humidity of nought is no sensor', () => {
  assert.equal(house(read({ rh: 0 })).sensors.humidity, false);
  assert.equal(house(read({ rh: 0 })).now.vpdKpa, null);
});
t('VPD is FAO-56’s: 68 °F at 50% is 1.17 kPa', () => assert.equal(Math.round(H.vpd(68, 50) * 100) / 100, 1.17));
t('the dew point of air that is full is its own temperature, and at 68 °F and 50% it is 48.7 °F', () => {
  assert.equal(H.dewPoint(56, 100), 56);
  assert.equal(H.dewPoint(68, 50), 48.7);
});

// ── the figures at an hour (js/climatekit.js): the programme ahead, and what tonight asks of the heat ──
require(path.resolve(app, 'js/climatekit.js'));
const K = global.LRFClimateKit;
const real = Date.now;
/** The kit at NOW, with a steady cold forecast outside and the house as given; run inside the pinned clock. */
function kitAt(now, outF, run, more = {}) {
  Date.now = () => NOW;
  try {
    const hours = Array.from({ length: 49 }, (_, i) => [new Date(NOW - 30 * MIN + i * 60 * MIN).toISOString(), outF, 100]);
    K.set(H.shape([{ ...record, ...more.record }], { now: { a: now }, hours: more.hours || {}, night: {} }, NOW), { cols: ['t', 'tempF', 'skyPct'], hours });
    return run(K.S.houses.a);
  } finally {
    Date.now = real;
  }
}
const prog = { dayst: '06:00', daysp: 68, nitst: '18:00', nitsp: 60, difst: '04:00', difsp: 64 };
const hourOf = (day, hour) => new Date(2027, 0, day, hour).getTime();
t('ahead, the set point is the stage the controller will be in, through midnight', () => kitAt(read({ prog }), 20, h => {
  assert.deepEqual([hourOf(12, 12), hourOf(12, 20), hourOf(13, 2), hourOf(13, 5), hourOf(13, 7)].map(ms => K.setAt(h, ms)), [68, 60, 60, 64, 68]);
}));
t('a cold night is held near the night set point, not the day one', () => kitAt(read({ prog, t: 68, setF: 68 }), 20, h => {
  const heat = K.heatTonight(h);
  assert.equal(heat.by, 'controller');
  assert.ok(heat.lowF >= 58 && heat.lowF <= 62, 'low ' + heat.lowF);
}));
t('a backup heater set over the controller is what holds the house', () => kitAt(read({ prog: { ...prog, daysp: 38, nitsp: 38, difsp: 38 }, setF: 38 }), 20, h => {
  const heat = K.heatTonight(h);
  assert.deepEqual([heat.by, Math.round(heat.lowF)], ['other', 40]);
}, { record: { plan: { heaters: [{ role: 'backup', startsAtF: 40 }] } } }));
t('a backup heater set under the controller is not what holds the house', () => kitAt(read({ prog, t: 68, setF: 68 }), 20, h => {
  assert.equal(K.heatTonight(h).by, 'controller');
}, { record: { plan: { heaters: [{ role: 'backup', startsAtF: 40 }] } } }));
require(path.resolve(app, 'js/housesdata.js'));
const glass = global.LRFHousesData.find(r => r.id === 'glass');
t('the glass house on a 35 °F night is expected near 49 °F, as its boiler has held it (#1054)', () => kitAt(read({ prog: { ...prog, daysp: 45, nitsp: 45, difsp: 45 } }), 35, h => {
  const heat = K.heatTonight(h);
  assert.deepEqual([heat.by, Math.round(heat.lowF)], ['other', 49]);
}, { record: { plan: glass.plan, gear: glass.gear, ownThermostatF: glass.ownThermostatF } }));
t('the last day: its average, and how many of its hours were damp', () => {
  const hours = { a: { [TODAY]: Array.from({ length: 9 }, (_, i) => row(i, { t: 50, rh: i < 3 ? 90 : 70 })), '2027-01-11': Array.from({ length: 6 }, (_, i) => row(18 + i, { date: '2027-01-11', t: 60, rh: 95 })) } };
  kitAt(read(), 20, h => assert.deepEqual(K.lastDay(h, 85), { meanF: 54, hours: 15, damp: 9 }), { hours });
  kitAt(read(), 20, h => assert.equal(K.lastDay(h, 85), null));
});
t('seven days are asked for, today last, over a change of the clocks', () => {
  assert.deepEqual(H.dates(new Date(2027, 2, 16, 0, 30).getTime()), ['2027-03-10', '2027-03-11', '2027-03-12', '2027-03-13', '2027-03-14', '2027-03-15', '2027-03-16']);
});
t('#1016 the hours nothing was read in are given as stretches, across midnight and the clocks changing, without the hour still under way', () => {
  const now = new Date('2027-03-16T10:10:00').getTime(), gone = h => new Date(h).getTime();
  const days = Object.fromEntries(H.dates(now).map(date => [date, { points: Array.from({ length: 24 }, (_, i) => `${String(i).padStart(2, '0')}:00`)
    .filter(h => !(date === '2027-03-14' && h === '02:00') && new Date(`${date}T${h}`).getTime() < now - 3600000).map(h => ({ t: h })) }]));
  assert.deepStrictEqual(H.unread(days, now), { gaps: [], unasked: [] }, 'a whole week has no gap');
  const out = (date, from, to) => { days[date].points = days[date].points.filter(p => !(p.t >= from && p.t < to)); };
  out('2027-03-12', '18:00', '24:00'); out('2027-03-13', '00:00', '05:00');
  assert.deepStrictEqual(H.unread(days, now).gaps, [{ from: gone('2027-03-12T18:00'), to: gone('2027-03-13T05:00') }]);
  delete days['2027-03-15'];
  assert.strictEqual(H.unread(days, now).gaps.length, 2, 'a day that was not read at all is a gap');
  assert.deepStrictEqual([H.unread(days, now, d => (d === '2027-03-15' ? 0 : now))].map(x => [x.gaps.length, x.unasked]), [[1, ['2027-03-15']]], 'a day never fetched is no gap');
  // fetched at 5:10 and asked about at 10:10, with no signal between
  out('2027-03-16', '05:00', '24:00');
  const morning = H.unread(days, now, d => (d === '2027-03-16' ? gone('2027-03-16T05:10') : now));
  assert.deepStrictEqual([morning.gaps.some(g => g.to > gone('2027-03-16T00:00')), morning.unasked], [false, ['2027-03-16']], 'nor are the hours since today was last fetched');
});
t('a house’s vents are open by the widest of those it has, and not known while one of them is not read', () => {
  const open = (id, vents) => H.shape(global.LRFHousesData, { now: { [id]: read(vents) } }, NOW).houses[id].now.ventPct;
  assert.deepEqual([open('glass', { vent: 0, ventC: 0, ventD: 70 }), open('glass', { vent: 0, ventC: 0, ventD: 0 }), open('glass', { vent: 0, ventC: 0, ventD: null }), open('glass', { vent: 20, ventC: 20, ventD: null })], [70, 0, null, 20]);
  assert.deepEqual([open('a', { vent: 0, ventC: 0, ventD: 70 }), open('a', { vent: 0, ventC: null, ventD: 0 })], [0, null], 'Vent D works nothing in House A');
});
require(path.resolve(app, 'js/housecontrols.js'));
global.LRFUI = { s: () => null };
require(path.resolve(app, 'js/housepicture.js'));
const PIC = global.LRFHousePicture, OFF = { mode: 'OFF' }, AUTO = { mode: 'AUTO' };
const seen = (id, outputs, minutes = 5) => ({ ...global.LRFHousesData.find(r => r.id === id), outputs, now: { at: new Date(Date.now() - minutes * MIN).toISOString(), tempF: 50 } });
const QUIET = { h1: false, h2: false, c1: false, c2: false, c3: false, c4: false, vent3: 0, vent4: 0 };
t('a house is drawn with what its own outputs work, and only that', () => {
  assert.deepEqual(PIC.equipment(seen('a', { ...QUIET, h1: true, c2: true, vent4: 60 })), { heat: true, roof: 0, sides: null, louvers: false, exhaust: null });   // Cool 2 and Vent D move nothing there
  assert.deepEqual(PIC.equipment(seen('glass', { ...QUIET, c2: true, vent4: 60 })), { heat: false, roof: 0, sides: 60, louvers: false, exhaust: true });
});
t('an old reading shows nothing as running, and what a reading leaves out is not called shut or off', () => {
  assert.equal(PIC.equipment(seen('a', { ...QUIET, h1: true }, 50)), null);
  assert.equal(PIC.words(seen('a', { ...QUIET, h1: true }, 50), null).main, 'Not read');
  assert.deepEqual(PIC.equipment(seen('glass', { h1: false, c1: false, vent3: 0 })), { heat: false, roof: 0, sides: null, louvers: false, exhaust: null });
});
t('a fresh temperature with a vent or heater that was not read says so, and never shut, off or switched off', () => {
  const set = { h1: OFF, h2: OFF, c1: OFF, c2: OFF, vent3: OFF, vent4: OFF }, between = { ...QUIET, vent3: null, vent4: null };
  for (const id of ['a', 'glass']) {
    const { more } = PIC.words(seen(id, between), set);
    assert.match(more, /vents? not read/i);
    assert.doesNotMatch(more, /vents?( and [a-z]+)? (shut|switched off)/i);
  }
  const dark = PIC.words(seen('a', { ...between, h1: null, h2: null }), set);
  assert.deepEqual([/not read/.test(dark.main), dark.look], [true, null]);
});
t('heat comes first in the words, then what lets air in; switched off is said only where all of it is', () => {
  const both = PIC.words(seen('a', { ...QUIET, h1: true, vent3: 20 }), null), warm = PIC.words(seen('a', { ...QUIET, vent3: 20 }), null);
  assert.deepEqual([both.look, warm.look, /20%/.test(both.more), /20%/.test(warm.main)], ['heat', 'air', true, true]);
  const said = set => /switched off/.test(PIC.words(seen('a', QUIET), { h1: AUTO, c1: OFF, ...set }).more);
  assert.deepEqual([said({ vent3: OFF }), said({ vent3: AUTO })], [true, false]);
});
finished = true;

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
  assert.deepEqual(H.state(house(read()), NOW), { level: 'ok', word: 'Set to 45°F' });
});
t('a reading 44 minutes old is new, one of 46 is said to be old', () => {
  assert.deepEqual(needs(read(old(44))), []);
  assert.deepEqual(needs(read(old(46))), ['The reading is old']);
  assert.equal(H.state(house(read(old(46))), NOW).word, 'Old reading');
});
t('a controller silent for three hours is said, and a house the service left out stays on the page with no reading', () => {
  assert.deepEqual(needs(read(old(181))), ['No reading from the controller']);
  assert.equal(house(null).now, null);
  assert.equal(H.state(house(null), NOW).word, 'No reading');
  assert.deepEqual(needs(null), ['No reading from the controller']);
});
t('an old reading is never read as a cold house', () => assert.deepEqual(needs(read({ ...old(60), t: 30 })), ['The reading is old']));
t('three degrees under the set point is let be, four is said', () => {
  assert.deepEqual(needs(read({ t: 42 })), []);
  assert.deepEqual(needs(read({ t: 41 })), ['4°F under its set point']);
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
  assert.equal(H.nightWords(house(read(), answers), NOW), "Low last night 44°F, with 25°F outside. The controller's heat did not run. Heat it does not run was on for about 54 minutes, estimate.");
  assert.equal(H.nightWords(house(read(), { night: { a: { ...night, date: '2027-01-11' } } }), NOW), '');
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
t('the low and the high of a day are the hours’ own, not their averages', () => {
  const d = H.day([row(1, { tmin: 41 }), row(2, { tmax: 66 })], TODAY, null, NOW);
  assert.deepEqual([d.minF, d.maxF, d.meanF], [41, 66, 48]);
});
t('a humidity of nought is no sensor', () => {
  assert.equal(house(read({ rh: 0 })).sensors.humidity, false);
  assert.equal(house(read({ rh: 0 })).now.vpdKpa, null);
});
t('VPD is FAO-56’s: 68 °F at 50% is 1.17 kPa', () => assert.equal(Math.round(H.vpd(68, 50) * 100) / 100, 1.17));
t('seven days are asked for, today last, over a change of the clocks', () => {
  assert.deepEqual(H.dates(new Date(2027, 2, 16, 0, 30).getTime()), ['2027-03-10', '2027-03-11', '2027-03-12', '2027-03-13', '2027-03-14', '2027-03-15', '2027-03-16']);
});
finished = true;

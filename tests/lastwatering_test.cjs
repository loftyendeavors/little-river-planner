'use strict';
/* What a zone's last watering did at its meter (js/lastwatering.js): when a rise may be claimed, when it may not, and what the forecast beside it is.
 * usage: node lastwatering_test.cjs <app-dir> <plan.json> */
process.env.TZ = 'America/New_York';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const [appDir, planFile] = process.argv.slice(2), req = f => require(path.join(appDir, 'js', f));
const E = req('engine.js'), IO = req('planio.js'), Q = req('equipment.js'), W = req('waterfeed.js'), A = req('advicelog.js'), L = req('lastwatering.js');
const results = [], failed = [], details = [];
process.on('exit', () => console.log(JSON.stringify({ passed: results.length - failed.length, of: results.length, failed, details })));
function check(name, fn) {
  results.push(name);
  try {
    fn();
  } catch (error) {
    failed.push(name);
    details.push([name, String(error.message).slice(0, 400)]);
  }
}
const HOUR = 3600000, DAY = '2027-07-01', RAN = Date.parse('2027-07-01T17:00:00.000Z'), NOW = Date.parse('2027-07-02T18:00:00.000Z'), G = 'g-south-field', iso = ms => new Date(ms).toISOString();
const { core } = IO.split(JSON.parse(fs.readFileSync(planFile, 'utf8'))), plan = { ...core, lrfNext: { ...core.lrfNext, waterFeed: {} } }, eng = E.create(plan, req('library.js')), beds = plan.beds.filter(b => b.gardenId === G && b.active !== false);
/** A zone, a meter in one of its beds, marked full at 70 and refill at 20: over a dry line of 50% a point on the sensor is one point of usable water. */
const zone = { id: 'south', name: 'South', gardenId: G, bedIds: beds.map(b => b.id), active: true };
function meter(book, bedId, channel, marks = [['full', 70, '2027-06-02'], ['refill', 20, '2027-06-10']], fromTopFt = 10) {
  const ctx = { plan, book, uid: () => `pl-${channel}`, now: '2027-06-01T12:00:00.000Z', allowReuse: true };
  const placed = Q.placeProbe(book, { gateway: 'Barn', gatewayId: null, channel, gardenId: G, bedId, zoneId: 'south', fromTopFt, startAt: '2027-06-01T12:00:00.000Z' }, ctx).book;
  return marks.reduce((b, [kind, reading, day]) => Q.markMeter(b, `pl-${channel}`, kind, { reading, at: `${day}T12:00:00.000Z` }, { plan, book: b, now: NOW }).book, placed);
}
const FOUR = 'soil_moisture_ec_ch4', FIVE = 'soil_moisture_ec_ch5';
const read = (book, list, channel = FOUR) => ({ ...book, soil: { ...book.soil, ...Object.fromEntries(list.map(([h, value]) => [`${channel}:${h}`, { id: `${channel}:${h}`, gardenId: G, gateway: 'Barn', channel, kind: 'soilmoisture', value, unit: '%', at: iso(RAN + h * HOUR) }])) } });
const ran = (book, more = {}, id = 'r1') => {
  const at = more.at || iso(RAN), r = W.run(book.zones.south, { id, at, entered: at, elapsed: 20, planned: '', meter: '', status: 'Completed', source: 'Grower observation', ...more });
  return { ...book, reports: { ...book.reports, [r.id]: r } };
};
const bare = { zones: { south: zone }, reports: {}, soil: {} }, base = meter(bare, beds[0].id, FOUR);
const BEFORE = [[-3, 35], [-2, 34], [-1, 32], [-0.1, 31]], AFTER = [[0.5, 38], [1, 40], [2, 39], [6, 34]], soil = { tawIn: 2, kc: 1, perMinute: 1, refill: 50 };
/** The week of that day approved, 20 minutes a run, on a forecast for one day of it. */
const approve = (book, forecast) => A.approveWeek(book, DAY, { zones: { south: { minutesADay: 20, minutesARun: 20, runsADay: 1, state: 'ok' } }, days: [forecast], at: '2027-06-28T12:00:00.000Z' });
const look = (book, more = {}, now = NOW) => L.look(eng, book, 'south', now, { soil, rainOn: () => 0, ...more });

check('61% before and 70% after is up 9 points', () => {
  const it = look(ran(read(base, [...BEFORE, ...AFTER])));
  assert.deepEqual([it.state, it.before.pct, it.after.pct, it.gain, it.line, it.day, it.run.minutes], ['read', 61, 70, 9, 50, DAY, 20]);
});
check('a meter not heard after the run claims nothing', () => {
  const it = look(ran(read(base, BEFORE)));
  assert.deepEqual([it.state, it.after, it.gain, it.last.pct], ['silent', null, null, 61]);
});
check('a run that ended an hour ago is too early to tell, and three hours ago is not', () => {
  const book = ran(read(base, BEFORE));
  assert.deepEqual([1.3, 3].map(h => look(book, {}, RAN + h * HOUR).state), ['early', 'silent']);
});
check('a reading that comes more than two hours after the run is not taken as what it did', () => assert.equal(look(ran(read(base, [...BEFORE, [4, 40]]))).state, 'silent'));
check('a reading more than two hours before the run is not taken as what it started from', () => {
  const it = look(ran(read(base, [[-2.5, 31], ...AFTER])));
  assert.deepEqual([it.state, it.gain], ['unread', null]);
});
check('a day with rain claims no rise, and a trace of rain does not hide one', () => {
  const book = ran(read(base, [...BEFORE, ...AFTER]));
  assert.deepEqual([0.3, 0.02].map(inches => (it => [it.state, it.gain])(look(book, { rainOn: () => inches }))), [['rain', null], ['read', 9]]);
});
check('rain that is not known is not a dry day: no rise is claimed and no forecast stands beside it', () => {
  const book = approve(ran(read(base, [...BEFORE, ...AFTER])), { date: DAY, etcIn: 0.2 });
  assert.deepEqual([null, undefined].map(inches => (it => [it.state, it.gain, it.after.pct, it.expected])(look(book, { rainOn: () => inches }))), [['unsure', null, 70, null], ['unsure', null, 70, null]]);
  assert.equal(look(ran(read(base, BEFORE)), { rainOn: () => null }).state, 'silent');
});
check('a run late at night is not credited with the rain that falls after midnight', () => {
  const late = 9.5, NEXT = '2027-07-02', shift = list => list.map(([h, v]) => [h + late, v]);
  const book = approve(ran(read(base, shift([...BEFORE, [2.5, 45]])), { at: iso(RAN + late * HOUR), elapsed: 60 }), { date: DAY, etcIn: 0.2 });
  const on = inches => look(book, { rainOn: day => (day === NEXT ? inches : 0) });
  assert.deepEqual([0, 0.4, null].map(inches => (it => [it.state, it.gain, it.rain])(on(inches))), [['read', 14, null], ['rain', null, { day: NEXT, inches: 0.4 }], ['unsure', null, null]]);
});
check('a rise before midnight stands when it rains after, but the forecast beside it does not', () => {
  const late = 8, book = approve(ran(read(base, [...BEFORE, ...AFTER].map(([h, v]) => [h + late, v])), { at: iso(RAN + late * HOUR) }), { date: DAY, etcIn: 0.2 });
  const it = look(book, { rainOn: day => (day === DAY ? 0 : 0.4) });
  assert.deepEqual([it.state, it.gain, it.expected], ['read', 9, null]);
  assert.ok(look(book).expected);
});
check('a meter without both marks shows nothing, and nor does a zone that is not there', () => {
  assert.equal(look(ran(read(meter(bare, beds[0].id, FOUR, []), [...BEFORE, ...AFTER]))), null);
  assert.equal(L.look(eng, ran(read(base, BEFORE)), 'north', NOW, { soil }), null);
});
check('no run in the last seven days, or one that was skipped, shows nothing', () => {
  assert.equal(look(read(base, BEFORE)), null);
  assert.equal(look(ran(read(base, BEFORE)), {}, RAN + 8 * 24 * HOUR), null);
  assert.equal(look(ran(read(base, BEFORE), { status: 'Skipped', elapsed: '' })), null);
});
check('a zone watered in pulses shows nothing, for no one pulse can be told from the next', () => {
  const hours = [0, 1, 2, 3], book = hours.reduce((b, h) => ran(b, { at: iso(RAN + h * HOUR), elapsed: 5 }, `p${h}`), read(base, [...BEFORE, ...AFTER]));
  assert.equal(look(book), null);
  assert.ok(look(hours.slice(0, 3).reduce((b, h) => ran(b, { at: iso(RAN + h * HOUR), elapsed: 5 }, `p${h}`), read(base, [...BEFORE, ...AFTER]))));
});
check('of two meters it is the one read on both sides, and of two that were it is the driest', () => {
  const two = meter(base, beds[1].id, FIVE);
  assert.equal(look(ran(read(read(two, BEFORE), [...BEFORE, ...AFTER], FIVE))).bedId, beds[1].id);
  assert.equal(look(ran(read(read(two, [...BEFORE, ...AFTER]), [[-0.1, 25], [1, 33]], FIVE))).bedId, beds[1].id);
});
check('the forecast is the run’s water on the reading before it, less what the approved week had the crop drink', () => {
  const book = ran(read(base, [...BEFORE, ...AFTER])), week = { date: DAY, etcIn: 0.2, et0In: 0.3 };
  const it = look(approve(book, week)), at = ms => it.expected.find(p => p[0] === ms)[1];
  assert.ok(it.expected, 'no forecast');
  const drank = ms => (L.drunk(13 + (ms - RAN) / HOUR) - L.drunk(13 - 0.1)) * 0.2 / 2 * 100;
  assert.ok(Math.abs(at(it.run.end) - (61 + 20 - drank(it.run.end))) < 0.01, at(it.run.end));
  assert.equal(it.run.approved, 20);
  assert.ok(it.last.expected > it.last.pct);
});
check('with no approved week, or none that kept a forecast for that day, there is no forecast', () => {
  const book = ran(read(base, [...BEFORE, ...AFTER]));
  assert.equal(look(book).expected, null);
  assert.equal(look(approve(book, { date: '2027-06-30', etcIn: 0.2 })).expected, null);
});
check('a run with metered gallons and no minutes keeps its gallons and has no forecast', () => {
  const it = look(approve(ran(read(base, [...BEFORE, ...AFTER]), { elapsed: '', meter: 20 }), { date: DAY, etcIn: 0.2 }));
  assert.deepEqual([it.run.minutes, it.run.gallons, it.run.metered, it.expected], [null, 20, true, null]);
});
check('a crop drinks nothing before dawn, half by one in the afternoon and all of it by dusk', () => assert.deepEqual([3, 13, 21].map(h => Math.round(L.drunk(h) * 100)), [0, 50, 100]));

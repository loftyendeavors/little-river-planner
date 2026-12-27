'use strict';
/* The soil meters of a garden (js/soilmeter.js): when a bed is watered next, what a stretch of drying is, and what stays of a meter's history
 * when it is placed, moved, replaced, taken out or only told where it stands. usage: node soilmeter_test.cjs <app-dir> <plan.json> */
process.env.TZ = 'America/New_York';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const [appDir, planFile] = process.argv.slice(2), req = f => require(path.join(appDir, 'js', f));
const E = req('engine.js'), IO = req('planio.js'), Q = req('equipment.js'), M = req('soilmeter.js'), Merge = req('merge.js'), SH = require('./plan_shape.cjs');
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
const DAY = 86400000, NOW = Date.parse('2027-07-02T18:00:00.000Z'), ago = days => new Date(NOW - days * DAY).toISOString(), G = 'g-north-field';
const { core } = IO.split(JSON.parse(fs.readFileSync(planFile, 'utf8'))), plan = { ...core, lrfNext: { ...core.lrfNext, waterFeed: {} } }, eng = E.create(plan, req('library.js'));
const beds = plan.beds.filter(b => b.gardenId === G && b.active !== false), lineOf = b => req('farmcore.js').meterReading({ bedId: b.id, gardenId: G, startAt: '2027-05-01T12:00:00.000Z', endAt: null }, { eng, book: {}, date: '2027-07-02', sensor: 30 }).bands.refill,
  [A, B] = beds.filter(b => lineOf(b) === 50),   // the example is a bed watered at 50%
  SRC = { gateway: 'Barn', gatewayId: null, channel: 'soil_moisture_ec_ch4' };
let made = 0;
const uid = () => `pl${++made}`, put = (book, more, now = NOW) => M.put(eng, book, { mode: 'place', id: '', source: SRC, bedId: A.id, zoneId: '', ft: 18, away: 3, depth: '', hardware: '', note: '', when: '', ...more }, { uid, now });
const rows = (list, source = SRC, kind = 'soilmoisture') => Object.fromEntries(list.map(([days, value]) => [`${kind}${source.channel}${days}`, { id: `${kind}${source.channel}${days}`, gardenId: G, gateway: source.gateway, channel: source.channel, kind, value, unit: '%', at: ago(days) }]));
const read = (book, list, source, kind) => ({ ...book, soil: { ...book.soil, ...rows(list, source, kind) } });
const refused = fn => {
  try {
    fn();
  } catch (error) {
    return error.message;
  }
  return '';
};
/** Refill point marked at 20 and full at 70, so that over a line of 50% a point on the sensor is one point of usable water. */
const marked = (book, id) => [['full', 70, 30], ['refill', 20, 25]].reduce((b, [kind, reading, days]) => Q.markMeter(b, id, kind, { reading, at: ago(days) }, { plan, book: b, now: NOW }).book, book);
const first = put({}, { when: ago(40) }), id = first.placed.id, base = marked(first.book, id), own = book => M.look(eng, book, book.probePlacements[id], NOW);

check('a bed at 62% that loses 10% a day and is watered at 50% is watered next tomorrow', () => {
  const seen = own(read(base, [[2, 52], [1.5, 47], [1, 42], [0.5, 37], [0, 32]]));
  assert.deepEqual([seen.line, seen.level, Math.round(seen.loss), seen.next], [50, 62, 10, { days: 1 }]);
});
check('the line is the one the bed is judged by elsewhere on Water', () => assert.equal(own(read(base, [[0, 32]])).line, req('farmcore.js').meterReading(base.probePlacements[id], { eng, book: base, date: '2027-07-02', sensor: 32 }).bands.refill));
check('a watering between two readings does not hide how fast the bed dries', () => {
  const seen = own(read(base, [[4, 45], [3, 35], [2.9, 60], [2, 51], [1, 41], [0, 31]]));
  assert.ok(Math.abs(seen.loss - 10) < 0.6, seen.loss);
});
check('one point up on the sensor is not a watering', () => assert.equal(M.stretches([[0, 50], [1, 48], [1.2, 49], [2, 45]].map(([d, sensor]) => ({ ms: NOW + d * DAY, sensor, pct: sensor }))).length, 1));
check('days in which the meter was not heard are not counted as drying', () => {
  const seen = own(read(base, [[6, 60], [5, 50], [1, 42], [0, 32]]));
  assert.equal(Math.round(seen.loss), 10);
});
check('a meter seen drying for less than a day says it is too early to tell', () => assert.deepEqual(own(read(base, [[0.5, 45], [0, 40]])).next, { why: 'early' }));
check('at the line or under it the answer is today, and beyond a week it is not said to the day', () => assert.deepEqual([M.daysTo(50, 50, 1), M.daysTo(40, 50, 0), M.daysTo(62, 50, 10), M.daysTo(90, 50, 5)], [0, 0, 1, null]));
check('a meter not heard for more than a day tells no day', () => assert.deepEqual(own(read(base, [[3, 60], [2, 50], [1.2, 42]])).next, { why: 'silent' }));
check('a meter with no marks is estimated and gives no share of usable water', () => {
  const seen = M.look(eng, read(first.book, [[2, 52], [1, 42], [0, 32]]), first.placed, NOW);
  assert.deepEqual([seen.estimated, seen.level, seen.sensor, seen.next, seen.points.every(p => p.pct === null)], [true, null, 32, { why: 'marks' }, true]);
});

check('a placed meter keeps its spot, its valve and its distance from the drip line', () => {
  const zones = { z: { id: 'z', gardenId: G, name: 'North', beds: [A.id] } }, { placed } = put({ zones }, {});
  assert.deepEqual([placed.fromTopFt, placed.distanceTapeIn, placed.zoneId, placed.bedId, placed.endAt], [18, 3, 'z', A.id, null]);
});
check('a spot past the end of the bed is refused', () => assert.match(refused(() => put({}, { ft: A.l + 1 })), new RegExp(`${A.l} feet`)));
check('a meter that stands is not placed twice on one spot', () => assert.match(refused(() => put(first.book, {})), /stands there already/));
check('moved, its readings so far stay with the old bed and the new place begins empty', () => {
  const book = read(first.book, [[2, 52], [1, 42]]), done = put(book, { mode: 'move', id, bedId: B.id, ft: 5 });
  assert.equal(done.placed.bedId, B.id);
  assert.deepEqual([M.ofPlacement(done.book, done.book.probePlacements[id]).length, M.ofPlacement(done.book, done.placed).length], [2, 0]);
  assert.equal(done.book.probePlacements[id].endAt, done.placed.startAt);
  assert.deepEqual(M.standing(done.undoBook, G).map(p => p.id), [id]);
});
check('moved or replaced, a deep meter stays a deep one; a moved one keeps its hardware ID, and a new one has its own', () => {
  const deep = put({}, { when: ago(40), depth: 18, hardware: 'deep-1' }), stands = deep.placed, of = mode => put(deep.book, { ...M.drawn(stands, mode), ft: 5 }).placed;
  assert.deepEqual([of('move').depthIn, of('move').probeId, Q.isDeepMeter(of('move'))], [18, 'deep-1', true]);
  assert.deepEqual([of('replace').depthIn, of('replace').probeId], [18, null]);
});
check('a standing meter chosen for another bed by its number keeps its depth and its hardware ID, and one chosen after it does not take them over', () => {
  const { book, placed } = put({}, { when: ago(40), depth: 18, hardware: 'deep-1' }), draft = { mode: 'place', id: '', source: { ...SRC, channel: 'soil_ch7' }, depth: '', hardware: '' };
  const one = { ...draft, ...M.taken(book, draft, SRC) }, two = { ...one, ...M.taken(book, one, draft.source) }, typed = { ...draft, depth: 6, hardware: 'new' };
  const back = put(book, { ...one, bedId: B.id }).placed, fresh = { ...M.drawn(placed, 'replace'), hardware: 'x' };
  assert.deepEqual([back.depthIn, back.probeId, two.depth, two.hardware], [18, 'deep-1', '', '']);
  assert.deepEqual([M.taken(book, typed, { ...draft.source, gateway: 'Shed' }), M.taken(book, fresh, SRC)].map(x => [x.depth, x.hardware]), [[6, 'new'], [18, '']]);
});
check('marked again in the middle of a dry week, the bed still loses what it lost', () => {
  const book = read(base, [[4, 60], [3, 50], [2, 40], [1, 30], [0, 20]]), again = Q.markMeter(book, id, 'full', { reading: 95, at: ago(2) }, { plan, book, now: NOW }).book;
  assert.equal(Math.round(own(again).loss), 7);
});
check('choosing a meter that stands in another bed moves it, so it never stands in two', () => assert.deepEqual(M.standing(put(first.book, { bedId: B.id, ft: 5 }).book, G).map(p => p.bedId), [B.id]));
check('a new meter on the same number starts a new history without the old one’s marks', () => {
  const book = read(base, [[2, 52]]), done = put(book, { mode: 'replace', id, source: first.placed });
  assert.deepEqual([M.ofPlacement(done.book, done.placed).length, done.placed.marks, done.placed.fromTopFt, M.standing(done.book, G).length], [0, null, 18, 1]);
});
check('a new meter on another number takes the place, and the old one is out of the ground', () => {
  const other = { ...SRC, channel: 'soil_moisture_ec_ch5' }, done = put(first.book, { mode: 'replace', id, source: other });
  assert.deepEqual([M.standing(done.book, G).map(p => p.channel), done.book.probePlacements[id].endAt === done.placed.startAt, M.standing(done.undoBook, G).map(p => p.id)], [[other.channel], true, [id]]);
});
check('saying where a meter stands goes on with its history and its marks', () => {
  const old = { ...base, probePlacements: { ...base.probePlacements, [id]: { ...base.probePlacements[id], fromTopFt: null, fromTopAt: null } } }, done = M.put(eng, read(old, [[2, 52]]), { mode: 'spot', id, ft: 22 }, { uid, now: NOW }), now = done.book.probePlacements[id];
  assert.deepEqual([now.fromTopFt, now.startAt, now.marks, M.ofPlacement(done.book, now).length, Object.keys(done.book.probePlacements).length], [22, old.probePlacements[id].startAt, old.probePlacements[id].marks, 1, 1]);
});
check('taken out, a later reading on its number belongs to no bed', () => {
  const done = M.takeOut(first.book, id, { at: ago(1), now: NOW }), book = read(done.book, [[2, 52], [0.5, 40]]);
  assert.deepEqual([M.standing(book, G).length, M.ofPlacement(book, book.probePlacements[id]).length], [0, 1]);
});
check('a spot said on one device joins a mark made on another', () => {
  const farm = book => ({ ...plan, lrfNext: { ...plan.lrfNext, waterFeed: book } }), old = { ...first.book, probePlacements: { [id]: { ...first.placed, fromTopFt: null, fromTopAt: null } } };
  const said = Q.placeAlong(old, id, 22, { plan, now: ago(0) }).book, mark = Q.markMeter(old, id, 'full', { reading: 70, at: ago(3) }, { plan, book: old, now: NOW }).book;
  const out = Merge.merge(farm(old), farm(said), farm(mark)), p = out.plan?.lrfNext.waterFeed.probePlacements[id];
  assert.ok(out.ok, JSON.stringify(out).slice(0, 200));
  assert.deepEqual([p.fromTopFt, p.marks.full.reading], [22, 70]);
  assert.deepEqual(SH.check(out.plan).unknown, []);
});

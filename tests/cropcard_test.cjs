'use strict';
/* The crop card's rules that need no browser (#1123).
 *   1. The sentence typed to Scout (js/cardsay.js): each kind of change it reads, and nothing it would have to guess.
 *   2. Seed short (js/seedlib.js shortFor) on the farm given: usable seed on hand, less what earlier open sowings of the same
 *      seed take, against this sowing's need; said only for a sowing due within 28 days or late; never for one already sown.
 *   3. "Move the rest too" (js/cardkit.js pushed): named beds, then 400 random ones from a fixed seed. What is offered books no
 *      ground twice that was not, moves nothing recorded, nothing that was not in the way, and nothing a day further than it must.
 *   4. A planting already booked twice (js/cardkit.js refused): only a change that adds or worsens a clash is turned down.
 * usage: node cropcard_test.cjs <app-dir> <plan.json>
 */
const path = require('path'), fs = require('fs');
const [app, planFile] = process.argv.slice(2);
const results = []; let finished = false;
const check = (name, ok, detail) => { results.push({ name, ok: !!ok, ...(ok ? {} : { detail }) }); };
process.on('exit', () => {
  const failed = results.filter(r => !r.ok);
  if (!finished) failed.push({ name: 'the test ran to its end', ok: false });
  console.log(JSON.stringify({ passed: results.length - failed.filter(f => f.name !== 'the test ran to its end').length, of: results.length, failed: failed.map(f => ({ name: f.name, detail: f.detail })) }));
  if (failed.length) process.exitCode = 1;
});
global.window = global;
const req = f => require(path.resolve(app, 'js', f));

// ── the sentence ──
const Say = req('cardsay.js');
const varieties = [{ id: 'a', name: 'Pewter Pearl F1' }, { id: 'b', name: 'Kestrel Lace' }, { id: 'c', name: 'Kestrel Gold' }];
const reads = (text, want) => {
  const got = Say.read(text, { varieties });
  check(`“${text}”`, JSON.stringify(got) === JSON.stringify(want), got);
};
reads('a week later', { type: 'shift', days: 7 });
reads('push it back 3 days', { type: 'shift', days: 3 });
reads('bring it forward two weeks', { type: 'shift', days: -14 });
reads('plant May 20', { type: 'date', month: 4, day: 20 });
reads('pick for 3 weeks', { type: 'harvestDays', days: 21 });
reads('drip 3 in from the rows', { type: 'dripOff', inches: 3 });
reads('3 drip lines', { type: 'dripCount', count: 3 });
reads('rows 24 inches apart', { type: 'rowSpacing', inches: 24 });
reads('12 in in the row', { type: 'inRow', inches: 12 });
reads('half the bed', { type: 'length', half: true });
reads('20 feet', { type: 'length', feet: 20 });
reads('2 rows', { type: 'rows', rows: 2 });
reads('switch to Pewter Pearl', { type: 'variety', id: 'a', name: 'Pewter Pearl F1' });
reads('why so late?', { type: 'why' });
for (const text of ['Kestrel', 'a week later and 3 drip lines', 'do not move it a week later', 'move it somewhere sunny', '9 drip lines', '']) reads(text, null);

// ── seed short ──
global.LRFSowing = req('sowing.js');
const E = req('engine.js'), IO = req('planio.js'), SL = req('seedlib.js'), Lib = req('library.js');
const raw = JSON.parse(fs.readFileSync(planFile, 'utf8'));
const plan = raw.format ? IO.unpack(raw) : IO.split(raw).core;
const engine = E.create(plan, Lib);
const day = d => E.d2s(d);
const seeded = plan.plantings.map(p => ({ p, s: SL.sowing(engine, p) }))
  .filter(x => x.s && x.s.unit === 'seeds' && x.s.variety && !x.s.sown && !x.s.failed && x.s.planned && x.s.estimate > 1)
  .sort((a, b) => a.s.planned - b.s.planned);
// the first sowing of its own seed, so nothing earlier takes from a lot; and one that has an earlier sowing of the same seed
const first = seeded[0];
const second = seeded.find(x => seeded.some(y => y.s.key === x.s.key && y.s.planned < x.s.planned));
const lot = (key, quantity, extra = {}) => ({ id: 'l' + Math.random(), key, unit: 'seeds', quantity, usable: true, status: 'usable', ...extra });
const short = (x, lots, today = day(E.addDays(x.s.planned, -10))) => SL.shortFor(engine, { lots }, x.p, { today });
check('the farm has a seeded sowing to try', !!first && !!second, { first: !!first, second: !!second });
if (first && second) {
  const other = lot('v:none-of-these', 5);
  check('a farm that keeps no seed stock is not told it is short', short(first, []) === null);
  const none = short(first, [other]);
  check('no seed on hand: short the whole need', !!none && none.short === first.s.estimate, none);
  const onOrder = short(first, [lot(first.s.key, 9, { status: 'ordered', usable: false })]);
  check('seed on order is said, and is not on hand', !!onOrder && onOrder.short === first.s.estimate && onOrder.onOrder === 9, onOrder);
  check('exactly enough on hand: not short', short(first, [lot(first.s.key, first.s.estimate)]) === null);
  const one = short(first, [lot(first.s.key, first.s.estimate - 1)]);
  check('one seed too few: short 1', !!one && one.short === 1, one);
  const earlier = seeded.filter(y => y.s.key === second.s.key && y.s.planned < second.s.planned).reduce((n, y) => n + y.s.estimate, 0);
  const held = short(second, [lot(second.s.key, second.s.estimate)]);
  check('what earlier open sowings of the same seed take is taken off first', !!held && held.short === Math.min(second.s.estimate, earlier), { held, earlier });
  check('due more than 28 days ahead: not said', short(first, [other], day(E.addDays(first.s.planned, -29))) === null);
  check('due in 28 days: said', !!short(first, [other], day(E.addDays(first.s.planned, -28))));
  check('late: said', !!short(first, [other], day(E.addDays(first.s.planned, 3))));
  const sown = { ...first.p, done: { sow: day(first.s.planned) } };
  check('already sown: nothing said', SL.shortFor(engine, { lots: [other] }, sown, { today: day(first.s.planned) }) === null);
}

// ── what follows moved on, and a planting that already clashes: made-up beds in a heated house, so no season has a say ──
global.LRFEngine = E;
global.LRFRails = req('rails.js'); global.LRFForecast = req('forecast.js'); global.LRFSuccession = req('succession.js'); global.LRFTrays = req('trays.js');
const App = global.LRFApp = { state: { engine: null, sel: null }, on() {}, windowState: () => null, planYear: () => 2027 };
const said = d => (d ? `${d.getMonth() + 1}/${d.getDate()}` : '');
global.LRFUI = { h: () => ({}), clear() {}, day: said, num: String, span: (a, b) => `${said(a)} to ${said(b)}`, dollars: String, plainDays: String };
for (const file of ['bedlines.js', 'cardkit.js', 'cardscout.js']) req(file);
const K = global.LRFCardKit, Scout = global.LRFCardScout;
/** A bed of 50 ft. Each planting: [id, goes in, days it holds the ground, from ft, to ft, more of its record]. The ground is held days, turnover in them. */
function bedOf(list, bed = {}) {
  const plantings = list.map(([id, date, days, a0 = 0, a1 = 50, more = {}]) => ({ id, bedId: 'b', cropId: 'lettuce_head', date, dtm: days - 11, timingMode: 'manual', hw: 11 - (more.turnover || 0), harvestMode: 'window', turnover: 0,
    ...(a1 - a0 < 50 ? { ft: a1 - a0, ...(a0 ? { startFt: a0 } : {}) } : {}), ...more }));
  App.state.engine = E.create({ settings: { year: 2027 }, gardens: [{ id: 'g', name: 'House', type: 'greenhouse', active: true }],
    beds: [{ id: 'b', gardenId: 'g', bed: '1', type: 'bed', l: 50, w: 2.5, active: true, ...bed }], crops: [], varieties: [], plantings }, Lib);
  return id => plantings.find(p => p.id === id);
}
const later = (p, days) => ({ date: day(E.addDays(E.s2d(p.date), days)) });
/** What is offered when one planting is moved: "B 7/8, C 7/8", or null. */
const offers = (list, id, days, bed) => {
  const got = K.pushed(bedOf(list, bed)(id), later(bedOf(list, bed)(id), days));
  return got && got.ops.slice(1).map(o => `${o.after.id} ${said(E.s2d(o.after.date))}`).join(', ');
};
const moves = (name, want, ...args) => {
  const got = offers(...args);
  check('what follows: ' + name, got === want, { got, want });
};
const A = ['A', '2027-05-01', 61];   // holds the ground to Jun 30
{
  const p = bedOf([A])('A'), x = K.read(p);
  check('a made-up bed holds its ground the days it is given', !!x && said(x.free) === '7/1' && x.r.cap === 50, x && said(x.free));
}
moves('crops side by side each move to the day their own ground is free', 'B 7/8, C 7/8', [A, ['B', '2027-07-01', 40, 0, 25], ['C', '2027-07-01', 40, 25, 50]], 'A', 7);
moves('a crop that meets only a moved one moves too', 'B 7/8, C 8/17', [['A', '2027-05-01', 61, 0, 25], ['B', '2027-07-01', 40], ['C', '2027-08-10', 30, 25, 50]], 'A', 7);
moves('a crop beside them, on ground nobody moves into, stays', 'B 7/8', [['A', '2027-05-01', 61, 0, 25], ['B', '2027-07-01', 40, 0, 25], ['C', '2027-07-05', 40, 25, 50]], 'A', 7);
moves('a gap takes up the move', 'B 7/8', [A, ['B', '2027-07-01', 40], ['C', '2027-08-20', 30]], 'A', 7);
moves('a crop the move goes right past stays', 'C 9/5', [['A', '2027-05-01', 30], ['B', '2027-06-05', 30], ['C', '2027-08-10', 30]], 'A', 97);
moves('turnover days are kept', 'B 7/8, C 8/17', [['A', '2027-05-01', 61], ['B', '2027-07-01', 40, 0, 50, { turnover: 5 }], ['C', '2027-08-10', 30]], 'A', 7);
const halfRows = (start, a0 = 0, a1 = 50) => ({ rowsPerBed: 4, inRow: 10, rowSp: 7, ft: a1 - a0, startFt: undefined, bedLayout: { v: 1, groupId: 's', rowStart: start, rowCount: 2, startFt: a0 } });
moves('rows beside each other each move for their own rows', 'C 7/8', [['A', '2027-05-01', 61, 0, 50, halfRows(0)], ['B', '2027-07-02', 40, 0, 50, halfRows(2)], ['C', '2027-07-01', 40, 0, 50, halfRows(0)]], 'A', 7);
for (const [what, more] of [['sown', { done: { sow: '2027-06-01' } }], ['harvested', { done: { harvest: '2027-08-01' } }], ['marked failed', { failed: { on: '2027-07-20' } }], ['standing for years', { established: true }], ['of a weekly demand plan', { liveTray: { planId: 'd', key: 'k' } }]]) {
  moves(`nothing is offered where one in the way is ${what}`, null, [A, ['B', '2027-07-01', 40, 0, 50, more]], 'A', 7);
}
moves('a recorded one beside them does not stop it', 'B 7/8', [A.concat([0, 25]), ['B', '2027-07-01', 40, 0, 25], ['C', '2027-07-01', 40, 25, 50, { done: { sow: '2027-06-01' } }]], 'A', 7);
moves('nothing is moved into the next year', null, [['A', '2027-08-01', 61], ['B', '2027-10-01', 90], ['C', '2027-12-30', 40]], 'A', 7);
moves('nothing is offered where the change also runs into an earlier crop', null, [['Z', '2027-03-01', 60], ['A', '2027-05-01', 61], ['B', '2027-07-01', 40]], 'A', -5);
{
  // it goes in five days earlier, into Z, and is picked ten days longer, into B
  const p = bedOf([['Z', '2027-03-01', 60], ['A', '2027-05-01', 61], ['B', '2027-07-01', 40]])('A');
  check('what follows: nor where only what follows could make way', K.pushed(p, { ...later(p, -5), hw: 21 }) === null);
}
moves('one in the way of a bed’s rest goes in after it', 'B 7/20', [A, ['B', '2027-07-01', 14]], 'A', 7, { restPeriods: [{ from: '2027-07-16', to: '2027-07-19' }] });

// a planting already booked twice
const tried = (list, id, change) => {
  const x = K.read(bedOf(list)(id));
  return Scout.told(x, K.read(K.after(x.p, change)), 'said');
};
const twice = [A, ['B', '2027-06-20', 40]];   // ten days booked twice
check('booked twice already: a spacing can be kept', tried(twice, 'A', { inRow: 9 }).bad === false, tried(twice, 'A', { inRow: 9 }));
check('booked twice already: a change that lessens it can be kept', tried(twice, 'A', { date: '2027-04-26' }).bad === false);
check('booked twice already: it can be shortened, and picked for fewer days', !tried(twice, 'A', { ft: 25 }).bad && !tried(twice, 'A', { hw: 6 }).bad);
check('booked twice already: a change that worsens it is turned down', tried(twice, 'A', { date: '2027-05-04' }).bad === true);
check('booked twice already: running into another crop as well is turned down', tried([['Z', '2027-03-01', 60], ...twice], 'A', { date: '2027-04-26' }).bad === true);
check('booked twice by neither: a change that runs into the next is turned down', tried([A, ['B', '2027-07-01', 40]], 'A', { date: '2027-05-04' }).bad === true);

// random beds, one crop moved; the days and ground booked twice are counted here, pair by pair, not by the card or the engine's rule
{
  let seed = 1123;
  const roll = n => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return Math.floor(seed / 0x80000000 * n); };
  const spots = [[0, 50], [0, 25], [25, 50], [0, 20], [20, 35], [35, 50], [10, 40]];
  const held = p => {
    const e = App.state.engine, r = e.calc(p), f = e.footprint(p, r);
    return { id: p.id, from: +r.field, to: +e.occupancyThrough(p, r), a0: f.a0, a1: f.a1, x0: f.x0, x1: f.x1 };
  };
  const ground = (a, b) => a.a0 < b.a1 && b.a0 < a.a1 && a.x0 < b.x1 && b.x0 < a.x1;
  const shared = (a, b) => (ground(a, b) ? Math.max(0, Math.round((Math.min(a.to, b.to) - Math.max(a.from, b.from)) / 864e5) + 1) : 0);
  const bad = { clash: [], recorded: [], apart: [], far: [], lost: [] };
  let offered = 0, several = 0, side = 0, clashing = 0, split = 0;
  for (let n = 0; n < 400; n++) {
    const list = [], laid = [], clean = n % 2 === 0;   // every other bed starts with no ground booked twice
    let at = E.s2d('2027-02-01');
    for (let i = 0, many = 3 + roll(5); i < many; i++) {
      const [a0, a1] = spots[roll(spots.length)], days = 15 + roll(40), turnover = roll(4), rows = roll(3) === 0 ? halfRows(2 * roll(2), a0, a1) : {};
      const lane = { a0, a1, x0: rows.bedLayout ? rows.bedLayout.rowStart / 4 : 0, x1: rows.bedLayout ? rows.bedLayout.rowStart / 4 + 0.5 : 1 };
      if (clean) at = new Date(Math.max(E.s2d('2027-02-01'), ...laid.filter(x => ground(x, lane)).map(x => E.addDays(x.free, roll(6)))));
      laid.push({ ...lane, free: E.addDays(at, days) });
      list.push(['p' + i, day(at), days, a0, a1, { turnover, ...rows, ...(roll(9) === 0 ? { done: { sow: day(E.addDays(at, -20)) } } : {}) }]);
      if (!clean) at = E.addDays(at, roll(35));
    }
    const plan = bedOf(list), all = list.map(x => plan(x[0])), mover = plan('p' + roll(Math.min(3, list.length))), got = K.pushed(mover, later(mover, 1 + roll(25)));
    if (!got) continue;
    const now = new Map(got.ops.map(o => [o.before.id, o.after])), was = all.map(held), is = all.map(p => held(now.get(p.id) || p)), moved = is.filter((x, i) => x.from !== was[i].from);
    offered++;
    if (moved.length > 2) several++;
    if (moved.some(x => x.x1 - x.x0 < 1)) split++;
    if (moved.some(x => moved.some(y => x !== y && !ground(x, y)))) side++;
    if (was.some((x, i) => was.some((y, j) => j > i && shared(x, y)))) clashing++;
    for (let i = 0; i < is.length; i++) for (let j = i + 1; j < is.length; j++) if (shared(is[i], is[j]) > shared(was[i], was[j])) bad.clash.push([n, is[i].id, is[j].id]);
    for (const x of moved) {
      if (x.id === mover.id) continue;
      const others = moved.filter(y => y !== x), dayBefore = { ...x, from: x.from - 864e5, to: x.to - 864e5 };
      if (plan(x.id).done) bad.recorded.push([n, x.id]);
      if (!others.some(y => ground(x, y))) bad.apart.push([n, x.id]);
      if (!others.some(y => shared(dayBefore, y))) bad.far.push([n, x.id]);
      const before = was.find(y => y.id === x.id);
      if (Math.round((x.to - x.from) / 864e5) !== Math.round((before.to - before.from) / 864e5)) bad.lost.push([n, x.id]);
    }
  }
  if (process.env.COUNTS) console.error({ offered, several, side, clashing, split });
  check('random beds: enough of them are offered a move, with several moved, side by side, split by rows, and on beds booked twice already and not', offered > 100 && several > 30 && side > 20 && clashing > 20 && offered - clashing > 50 && split > 20, { offered, several, side, clashing, split });
  check('random beds: no offer books ground twice, or for longer than it was', !bad.clash.length, bad.clash.slice(0, 5));
  check('random beds: no offer moves a recorded planting', !bad.recorded.length, bad.recorded.slice(0, 5));
  check('random beds: no offer moves one that shares no ground with a moved one', !bad.apart.length, bad.apart.slice(0, 5));
  check('random beds: no offer moves one further than it must', !bad.far.length, bad.far.slice(0, 5));
  check('random beds: what is moved holds its ground as long as before', !bad.lost.length, bad.lost.slice(0, 5));
}
finished = true;

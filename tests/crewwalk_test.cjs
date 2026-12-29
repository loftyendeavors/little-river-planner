'use strict';
/* A helper's farm walk (js/crewwalk.js, #482) with no browser: each save of the walk as a record, that record taken into the grower's plan by the
 * walk's own rules with who and when, the grower's readings beside it, what a record may not touch, and the house that then waits for its move.
 * usage: node crewwalk_test.cjs <app-dir> <plan.json> */
const path = require('path'), fs = require('fs');
const [APP, PLAN] = process.argv.slice(2);
global.window = global;
const req = f => require(path.join(path.resolve(APP), 'js', f));
const Lib = global.LRFLibrary || req('library.js'), E = req('engine.js'), IO = req('planio.js'), F = req('farmcore.js'), Q = req('equipment.js');
const K = req('walklog.js'), CW = req('crewwalk.js'), T = req('crewtake.js'), Copy = req('crewcopy.js'), M = req('merge.js'), Guard = req('planshape.js'), SH = require('./plan_shape.cjs');
global.LRFLibrary = Lib;
const results = [], failed = [];
let finished = false;
process.on('exit', () => {
  if (!finished) failed.push('(the test stopped before its end)');
  console.log(results.join('\n'));
  console.log(JSON.stringify({ passed: results.length - failed.length, of: results.length, failed }));
});
function check(name, run) {
  let ok = false, detail;
  try { [ok, detail] = [].concat(run()); } catch (e) { detail = String(e && e.stack).split('\n').slice(0, 4).join(' | '); }
  results.push(`${ok === true ? 'ok  ' : 'FAIL'} ${name}${ok === true ? '' : ' ' + JSON.stringify(detail)?.slice(0, 900)}`);
  if (ok !== true) failed.push(name);
}

const raw = JSON.parse(fs.readFileSync(PLAN, 'utf8')), core = raw.format ? IO.unpack(raw) : IO.split(raw).core;
const HOUSE = 'g-house-a', DAY = '2027-06-21', NEXT = '2027-06-28', KEY = `${HOUSE}|${DAY}`;
const make = plan => E.create(plan, Lib), say = { crop: p => p.id, bed: b => String(b && b.bed), day: d => E.d2s(d) };
const [BED, BED2] = core.beds.filter(b => b.gardenId === HOUSE && b.active !== false).map(b => b.id);
const [TOM, TOM2] = F.units(make(core), HOUSE, DAY).climate.occupants.filter(o => o.crop === 'tomato').map(o => o.plantingId);
const at = (h, m = 0, day = DAY) => `${day}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00.000Z`;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const ZONE = { id: 'z-a', name: 'Row 1', gardenId: HOUSE, beds: [BED, BED2] };
const book0 = K.problem({ zones: { 'z-a': ZONE } }, HOUSE, '2027-06-14', { id: 'old-find', code: 'aphids', places: [{ bedId: BED, spot: 'door' }], note: 'By the door', severity: 'few', at: at(9, 0, '2027-06-14') });
const withBook = (book, plan = core) => ({ ...plan, lrfNext: { ...(plan.lrfNext || {}), waterFeed: book } });
const FARM = withBook(book0), bookOf = plan => plan.lrfNext.waterFeed, walkOf = (plan, key = KEY) => bookOf(plan).walks[key] || {};

let n = 0;
/** One press of a helper's walk: what it makes of the farm as their phone holds it, sent as records. */
function press(plan, edit, { by = 'aaaaaaaa', name = 'Maya', time = at(9, n % 60), day = DAY } = {}) {
  const got = CW.changes(bookOf(plan), edit(bookOf(plan), time));
  return got.walks.map(({ gardenId, parts, jobs }) => ({ seq: ++n, id: `${by}-walk${String(n).padStart(10, '0')}`, kind: 'walk', day, at: time, by, name, data: { name: 'House A', gardenId, parts, jobs } }));
}
const take = (plan, records, o = {}) => T.take(plan, JSON.parse(JSON.stringify(records)), { engine: null, make, today: DAY, year: 2027, stock: null, say, ...o });
const signless = value => JSON.parse(JSON.stringify(value, (key, x) => (['who', 'rec', 'seq'].includes(key) ? undefined : x)));
const signed = row => row.who === 'Maya' && row.rec.startsWith('aaaaaaaa-') && Number.isInteger(row.seq);

const EDITS = {
  plants: (b, t) => K.plant(b, HOUSE, DAY, { plantingId: TOM, headScale: -1, signs: [], at: t }),
  soil: (b, t) => K.squeeze(b, HOUSE, DAY, { bedId: BED, spot: 'middle', feel: 'dry', meter: { pctFull: 80, dryLine: 40, others: 50 }, at: t }),
  problems: (b, t) => K.problem(b, HOUSE, DAY, { id: 'new-find', code: 'aphids', severity: 'patches', places: [{ bedId: BED, from: 0.1, to: 0.3 }], photo: 'walk-new-find', at: t }),
  answers: (b, t) => K.answer(b, HOUSE, DAY, { walk: `${HOUSE}|2027-06-14`, find: 'old-find', answer: 'worse', at: t }),
  turgor: (b, t) => K.turgor(b, HOUSE, DAY, { crop: 'tomato', answer: 'flagged', hot: true, meters: [{ zoneId: 'z-a', bedId: BED, band: 'Too dry', wetEvenings: 0 }], at: t }),
  leaks: (b, t) => K.leak(b, HOUSE, DAY, { id: 'leak-1', zoneId: 'z-a', result: 'found', bedId: BED, spot: 'door', kind: Object.keys(F.LEAK_KINDS)[0], at: t }),
  lowered: (b, t) => K.lower(b, HOUSE, DAY, { rows: [{ bedId: BED, row: 1 }], at: t }),
  steps: (b, t) => K.step(b, HOUSE, DAY, 'look', { n: 1, at: t }),
  pages: (b, t) => K.page(b, HOUSE, DAY, 'new', t)
};
const all = (b, t) => Object.values(EDITS).reduce((book, edit) => edit(book, t), b);
const finish = (b, t) => K.page(b, HOUSE, DAY, 'finish', t);
const newer = (plan, id) => T.open(plan, make(plan)).filter(x => x.kind === id);

// ── what goes in ──
for (const [part, edit] of Object.entries(EDITS)) {
  check(`a helper's reading (${part}) is kept as the grower's own is, and says who`, () => {
    const [r] = press(FARM, edit), got = take(FARM, [r]).plan, own = withBook(edit(book0, r.at)), rows = Object.values(walkOf(got)[part]);
    return [same(signless(walkOf(got)), signless(walkOf(own))) && rows.length === 1 && rows.every(signed) && !newer(got, 'stuck').length, [walkOf(got), walkOf(own), newer(got, 'stuck')]];
  });
}
check('a whole walk in one record goes in whole, whatever the order of its parts, and only once', () => {
  const [r] = press(FARM, all), turned = { ...r, data: { ...r.data, parts: Object.fromEntries(Object.entries(r.data.parts).reverse()) } };
  const one = take(FARM, [turned]).plan, two = take(one, [r]).plan, old = take({ ...one, lrfNext: { ...one.lrfNext, crew: undefined } }, [r]).plan;
  return [Object.keys(EDITS).every(part => Object.keys(walkOf(one)[part] || {}).length === 1) && two === one && same(bookOf(old), bookOf(one)) && !newer(one, 'stuck').length, [walkOf(one), newer(one, 'stuck')]];
});
check('a leak stands on the grower’s To do with who found it, and is mended by its tick', () => {
  const got = take(FARM, press(FARM, EDITS.leaks)).plan, todo = bookOf(got).tasks['leak-1'];
  const mended = K.fixLeak(bookOf(got), 'leak-1', DAY, at(15)), said = CW.changes(bookOf(got), mended);
  return [signed(todo) && K.tasks(bookOf(got)).some(t => t.id === 'leak-1' && !t.done) && !said.walks.length && said.done.map(t => t.id).join() === 'leak-1' && !!said.done[0].text, [todo, said]];
});
check('the job for limp plants comes with the reading', () => {
  const edit = (b, t) => K.walkTask(EDITS.turgor(b, t), { id: 'limp-1', text: 'Water the tomatoes today', note: 'Bed 1', gardenId: HOUSE, bedId: BED, date: DAY, from: { walk: KEY, key: 'limp:tomato' }, at: t });
  const got = take(FARM, press(FARM, edit)).plan, todo = bookOf(got).tasks['limp-1'];
  return [todo.auto.text === 'Water the tomatoes today' && todo.auto.note === 'Bed 1' && todo.from.walk === KEY && signed(todo), todo];
});
check('a meter their squeeze proves wrong is set aside, and stands again when they press the other word', () => {
  const probe = { id: 'p-1', gardenId: HOUSE, bedId: BED, spot: 'middle', startAt: at(0, 0, '2027-05-01'), endAt: null, sourceId: 's', channel: '1' };
  const farm = withBook({ ...book0, probePlacements: { 'p-1': probe } }), phone = FARM;   // the phone holds no meters
  const first = press(phone, EDITS.soil), aside = take(farm, first).plan, wet = (b, t) => K.squeeze(b, HOUSE, DAY, { bedId: BED, spot: 'middle', feel: 'moist', at: t });
  const back = take(aside, press(take(phone, first).plan, wet)).plan, own = K.squeeze({ ...book0, probePlacements: { 'p-1': probe } }, HOUSE, DAY, { bedId: BED, spot: 'middle', feel: 'dry', meter: { pctFull: 80, dryLine: 40, others: 50 }, at: first[0].at });
  const setBy = book => Q.isSteppedOut ? Q.isSteppedOut(book.probePlacements['p-1']) : !!book.probePlacements['p-1'].steppedOut;
  return [setBy(own) && setBy(bookOf(aside)) && !setBy(bookOf(back)), [own.probePlacements, bookOf(aside).probePlacements, bookOf(back).probePlacements]];
});

// ── the grower's own beside it ──
check('of two readings of one thing the later stands, whoever made it', () => {
  const early = press(FARM, EDITS.plants, { time: at(9) }), later = press(FARM, EDITS.plants, { time: at(11) });
  const mine = withBook(K.plant(book0, HOUSE, DAY, { plantingId: TOM, headScale: 2, at: at(10) })), row = plan => Object.values(walkOf(plan).plants)[0];
  const [kept, taken] = [take(mine, early).plan, take(mine, later).plan];
  return [row(kept).headScale === 2 && !row(kept).who && row(taken).headScale === -1 && row(taken).who === 'Maya', [row(kept), row(taken)]];
});
check('their own changes go in by their order, also from a phone whose clock was set back', () => {
  const change = scale => (b, t) => K.plant(b, HOUSE, DAY, { plantingId: TOM, headScale: scale, at: t }), time = at(9), records = [];
  let phone = FARM;
  for (const scale of [-2, 0, 1, 2]) {
    const sent = press(phone, change(scale), { time });
    records.push(...sent);
    phone = take(phone, sent).plan;
  }
  const row = Object.values(walkOf(take(FARM, records).plan).plants)[0];
  return [records.length === 4 && row.headScale === 2, row];
});
check('only what they marked themselves is taken out', () => {
  const mine = withBook(EDITS.problems(book0, at(8))), hers = take(FARM, press(FARM, EDITS.problems)).plan, out = b => K.remove(b, HOUSE, DAY, 'problems', 'new-find');
  const [stays, goes, others] = [take(mine, press(mine, out)).plan, take(hers, press(hers, out)).plan, take(hers, press(hers, out, { by: 'bbbbbbbb', name: 'Sam' })).plan];
  return [!!walkOf(stays).problems['new-find'] && !walkOf(goes).problems['new-find'] && !!walkOf(others).problems['new-find'], [walkOf(stays), walkOf(goes)]];
});
check('a find of the grower’s keeps the note under it, which no helper is sent', () => {
  const mine = withBook(K.problem(book0, HOUSE, DAY, { id: 'mine', code: 'aphids', severity: 'few', note: 'Ask Priya', places: [{ bedId: BED, spot: 'door' }], at: at(8) }));
  const phone = Copy.make(mine, 'walk', null).plan, more = (b, t) => K.problem(b, HOUSE, DAY, { id: 'mine', code: 'aphids', severity: 'patches', places: [{ bedId: BED2, spot: 'door' }], at: t });
  const row = walkOf(take(mine, press(phone, more)).plan).problems.mine;
  return [!JSON.stringify(phone).includes('Ask Priya') && row.note === 'Ask Priya' && row.severity === 'patches' && row.beds.join() === BED2, [row]];
});

// ── what can't go in ──
check('a reading of what is gone is told to the grower, and the rest goes in', () => {
  const [r] = press(FARM, (b, t) => K.plant(all(b, t), HOUSE, DAY, { plantingId: TOM2, headScale: 0, at: t })), farm = { ...FARM, plantings: FARM.plantings.filter(p => p.id !== TOM2) };
  const got = take(farm, [r]).plan, [stuck] = newer(got, 'stuck');
  return [Object.keys(walkOf(got).plants).join() === `${TOM}|1` && !!walkOf(got).soil && stuck.what === 'walk' && stuck.name === 'House A' && stuck.who === 'Maya' && stuck.why === 'The planting is no longer in the plan.', [stuck, walkOf(got).plants]];
});
check('a house that is gone, a bed of another, and what can’t be read are told, and nothing of them goes in', () => {
  const [r] = press(FARM, EDITS.problems), other = core.beds.find(b => b.gardenId !== HOUSE).id, bad = [
    { gardenId: 'gone', parts: r.data.parts }, { gardenId: HOUSE, parts: { problems: { x: { id: 'x', code: 'aphids', places: [{ bedId: other, spot: 'door' }] } } } }, { gardenId: HOUSE, parts: { plants: { x: 7 } } },
    { gardenId: HOUSE, parts: { plants: { 'another|1': { plantingId: TOM, plant: 1, headScale: 0 } } } }, {}].map((data, i) => ({ ...r, seq: 900 + i, id: `aaaaaaaa-bad${i}000000000`, data }));
  const got = take(FARM, bad).plan;
  return [same(bookOf(got), book0) && newer(got, 'stuck').length === 5, [newer(got, 'stuck'), walkOf(got)]];
});
check('the move, its answer, a name, a sample and a setting are never taken from a helper', () => {
  const edit = (b, t) => K.sample(K.pickWay(K.setting(EDITS.problems(b, t), HOUSE, DAY, { crop: 'tomato', answer: 'setting', at: t }), HOUSE, DAY, { id: 'hold', crop: 'tomato', at: t }), HOUSE, DAY, { find: 'new-find', kind: Object.values(K.SAMPLE_KINDS)[0], at: t });
  const [r] = press(FARM, edit), forced = { ...r, data: { ...r.data, parts: { ...r.data.parts, picks: { way: { id: 'hold', crop: 'tomato' } }, set: { tomato: { crop: 'tomato', answer: 'setting' } }, samples: { x: {} }, suggestions: { x: {} }, pages: { move: {}, worked: {} },
    problems: { 'new-find': { ...r.data.parts.problems['new-find'], namedBy: 'lab', namedAt: at(9), keptUnknown: true } } } } };
  const walk = walkOf(take(FARM, [forced]).plan);
  return [Object.keys(r.data.parts).join() === 'problems' && ['picks', 'set', 'samples', 'suggestions', 'pages'].every(part => !walk[part]) && !walk.problems['new-find'].namedBy && !walk.problems['new-find'].keptUnknown, [r.data.parts, walk]];
});
check('the grower’s name for a find stands, whatever a helper sends of it later, and none is given in the grower’s name', () => {
  const unknown = photos => (b, t) => K.problem(b, HOUSE, DAY, { id: 'x', code: 'unknown', photos, places: [{ bedId: BED, spot: 'door' }], at: t });
  const hers = take(FARM, press(FARM, unknown(['walk-1111']))).plan, named = withBook(K.name(bookOf(hers), HOUSE, DAY, 'x', { code: 'aphids', by: 'grower', at: at(9, 40) }), hers);
  const more = walkOf(take(named, press(hers, unknown(['walk-1111', 'walk-2222']), { time: at(10) })).plan).problems.x;
  const mine = withBook(unknown(['walk-1111'])(book0, at(8))), forged = walkOf(take(mine, press(mine, b => K.name(b, HOUSE, DAY, 'x', { code: 'aphids', by: 'grower', at: at(11) }), { time: at(11) })).plan).problems.x;
  return [more.code === 'aphids' && more.namedBy === 'grower' && more.photos.length === 2 && forged.code === 'unknown' && !forged.namedBy, [more, forged]];
});
check('a helper can’t say that fruit has set, and what the grower said of it stays', () => {
  const says = (b, t) => K.plant(b, HOUSE, DAY, { plantingId: TOM, headScale: 1, newClusters: 2, fruitSet: true, at: t }), mine = withBook(K.plant(book0, HOUSE, DAY, { plantingId: TOM, headScale: 0, newClusters: 1, at: at(8) }));
  const [fresh, over] = [FARM, mine].map(farm => Object.values(walkOf(take(farm, press(FARM, says, { time: at(9) })).plan).plants)[0]);
  return [fresh.headScale === 1 && fresh.fruitSet === undefined && fresh.newClusters === undefined && over.headScale === 1 && over.newClusters === 1 && over.fruitSet === undefined, [fresh, over]];
});
check('a record that goes by another helper’s number is not taken', () => {
  const hers = take(FARM, press(FARM, EDITS.problems)).plan, [r] = press(hers, b => K.remove(b, HOUSE, DAY, 'problems', 'new-find')), got = take(hers, [{ ...r, by: 'bbbbbbbb', name: 'Sam' }]).plan;
  return [!!walkOf(got).problems['new-find'] && newer(got, 'stuck')[0].who === 'Sam', [walkOf(got), newer(got, 'stuck')]];
});
check('that a lab named a find is not on a helper’s phone', () => {
  const farm = withBook({ ...book0, walks: { ...book0.walks, [KEY]: { gardenId: HOUSE, date: DAY, problems: { x: { id: 'x', code: 'bacterialCanker', beds: [BED], namedBy: 'lab', namedAt: at(9), at: at(8) } } } } }), sent = JSON.stringify(Copy.make(farm, 'walk', null).plan);
  return [sent.includes('bacterialCanker') && !/namedBy|namedAt/.test(sent)];
});
check('a photo is handed on to be kept, and only a photo', () => {
  const uri = 'data:image/jpeg;base64,/9j/4AAQ', photo = x => ({ seq: ++n, id: `aaaaaaaa-photo${n}0000000`, kind: 'walk', day: DAY, at: at(9), by: 'aaaaaaaa', name: 'Maya', data: { photo: x } });
  const got = take(FARM, [photo({ id: 'walk-new-find', uri }), photo({ id: 'v-someones-variety', uri }), photo({ id: 'walk-other', uri: 'https://elsewhere.example/x.jpg' }), photo({ id: 'walk-big0', uri: `data:image/jpeg;base64,${'A'.repeat(131072)}` })]);
  return [same(CW.photo({ photo: { id: 'walk-new-find', uri } }), { id: 'walk-new-find', uri }) && same(bookOf(got.plan), book0) && newer(got.plan, 'stuck').length === 3 && !JSON.stringify(got.plan).includes(uri), newer(got.plan, 'stuck')];
});
check('a photo there was no room for is asked for again, and one whose find has not come, for a day', () => {
  const uri = 'data:image/jpeg;base64,/9j/4AAQ', r = (seq, id, time) => ({ seq, id: `aaaaaaaa-photo-${seq}00000`, kind: 'walk', at: time, data: { photo: { id, uri } } });
  const list = [r(7, 'walk-1111', at(9)), r(5, 'walk-new-find', at(9)), { seq: 1, kind: 'done', data: {} }], book = EDITS.problems(book0, at(9)), ask = (has, now) => CW.unkept(list, { book, has: id => has.includes(id), now: Date.parse(now) });
  const got = [ask([], at(10)), ask(['walk-new-find'], at(10)), ask(['walk-new-find', 'walk-1111'], at(10)), ask(['walk-new-find', 'walk-1111'], at(10, 0, NEXT)), ask([], at(10, 0, NEXT)), CW.unkept(list.map(x => ({ ...x, got: at(20) })), { book: book0, has: () => true, now: Date.parse(at(10, 0, '2027-06-22')) })];
  return [got.join() === '5,7,7,,5,5', got];
});

// ── the move waits ──
const WALKED = take(FARM, press(FARM, (b, t) => finish(all(b, t), t), { time: at(10) })).plan;
const waiting = plan => newer(plan, 'walk');
check('a house a helper finished waits for the grower, once', () => {
  const [x] = waiting(WALKED), again = take(WALKED, press(WALKED, (b, t) => finish(K.reopen(b, HOUSE, DAY), t), { time: at(12), by: 'bbbbbbbb', name: 'Sam' })).plan;
  const [y] = waiting(take(WALKED, press(WALKED, EDITS.pages, { time: at(12), by: 'bbbbbbbb', name: 'Sam' })).plan);   // looked in once more, and did not finish it
  return [y.who === 'Maya' && waiting(WALKED).length === 1 && x.who === 'Maya' && x.gardenId === HOUSE && x.day === DAY && x.name === 'House A' && !waiting(take(FARM, press(FARM, all)).plan).length && waiting(again).length === 1, [x, waiting(again)]];
});
check('it no longer waits once the grower picks the move, or finishes that house after them, on that day or another', () => {
  const book = bookOf(WALKED), ways = {
    move: K.pickWay(book, HOUSE, DAY, { id: 'hold', crop: 'tomato', at: at(13) }), finish: finish(K.reopen(book, HOUSE, DAY), at(13)), next: K.page(book, HOUSE, NEXT, 'finish', at(9, 0, NEXT)), opened: K.reopen(book, HOUSE, DAY)
  };
  const still = { before: K.page(book, HOUSE, '2027-06-14', 'finish', at(12)), other: K.page(book, 'g-house-b', DAY, 'finish', at(12)), look: K.page(book, HOUSE, NEXT, 'new', at(9, 0, NEXT)) };
  const n1 = Object.entries(ways).filter(([, b]) => waiting(withBook(b, WALKED)).length), n2 = Object.entries(still).filter(([, b]) => !waiting(withBook(b, WALKED)).length);
  return [!n1.length && !n2.length, [n1.map(x => x[0]), n2.map(x => x[0])]];
});

check('what the readings leave to do is on the list from the end of their walk, and only from there', () => {
  const jobs = plan => K.tasks(bookOf(plan)).filter(t => t.from && t.from.walk === KEY), before = jobs(take(FARM, press(FARM, all)).plan), [first] = jobs(WALKED);
  const picked = withBook(K.pickWay(bookOf(take(FARM, press(FARM, all)).plan), HOUSE, DAY, { id: 'hold', crop: 'tomato', at: at(11) })), after = jobs(take(picked, press(picked, finish, { time: at(12) })).plan);
  return [!before.length && !!first && signed(bookOf(WALKED).tasks[first.id]) && after.some(t => t.id === first.id), [before, first, after]];
});
check('the week’s jobs and the move the grower put on the list stay there when a helper’s end of the house comes in, before or after his own', () => {
  const job = (b, key, text) => K.walkTask(b, { id: `walk|${KEY}|${key}|x`, text, gardenId: HOUSE, bedId: null, date: DAY, from: { walk: KEY, key }, at: at(10) });
  const mine = withBook(finish(job(job(book0, 'work:suckers:tomato', 'Take off side shoots'), 'move:hold:tomato', 'Hold the nights'), at(10)));
  const left = [at(9), at(12)].map(time => K.tasks(bookOf(take(mine, press(FARM, (b, t) => finish(all(b, t), t), { time })).plan)).filter(t => t.from && /^(work|move):/.test(t.from.key)).length);
  return [left.join() === '2,2', left];
});
check('a problem a helper answers Gone takes its open job off the list, as on the grower’s own walk', () => {
  const start = withBook(K.walkTask(book0, { id: 'old-job', text: 'Treat the aphids', gardenId: HOUSE, bedId: BED, date: '2027-06-14', from: { walk: `${HOUSE}|2027-06-14`, key: 'find:old-find' }, at: at(9, 0, '2027-06-14') }));
  const gone = (b, t) => finish(K.answer(b, HOUSE, DAY, { walk: `${HOUSE}|2027-06-14`, find: 'old-find', answer: 'gone', at: t }), t), has = plan => K.tasks(bookOf(plan)).some(t => t.id === 'old-job' && !t.done);
  return [has(start) && !has(take(start, press(start, gone)).plan) && has(take(start, press(start, finish)).plan), bookOf(take(start, press(start, gone)).plan).tasks];
});

// ── two of the grower's devices ──
const joined = (start, a, b) => [M.merge(start, a, b), M.merge(start, b, a)];
check('two devices that took the same walk in write the same, and joining them finds nothing to settle', () => {
  const r = press(FARM, (b, t) => finish(all(b, t), t)), [a, b] = [take(FARM, r).plan, take(FARM, r).plan], runs = joined(FARM, a, b);
  return [same(a, b) && runs.every(x => x.ok && same(bookOf(x.plan), bookOf(a)) && waiting(x.plan).length === 1), runs.map(x => x.why || x.report)];
});
check('what a helper took out stays out when a device that had not heard is joined', () => {
  const first = press(FARM, EDITS.problems), had = take(FARM, first).plan, out = take(had, press(had, b => K.remove(b, HOUSE, DAY, 'problems', 'new-find'))).plan;
  const behind = withBook(EDITS.steps(bookOf(had), at(14)), had), runs = joined(FARM, behind, out);
  const ahead = take(had, press(had, EDITS.lowered)).plan, kept = joined(FARM, ahead, had);
  return [runs.every(x => x.ok && !(walkOf(x.plan).problems || {})['new-find'] && !!walkOf(x.plan).steps.look) && kept.every(x => x.ok && !!walkOf(x.plan).lowered && !!walkOf(x.plan).problems['new-find']), [runs.map(x => x.ok && walkOf(x.plan)), kept.map(x => x.ok && walkOf(x.plan))]];
});
check('the plan with a helper’s walk in it is one the planner knows every part of', () => {
  const shape = SH.check(WALKED), guard = Guard.check(WALKED);
  return [!shape.unknown.length && !shape.wrong.length && !(guard && guard.length), [shape, guard]];
});
finished = true;

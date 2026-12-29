'use strict';
// The farm walk's records (#451), without a browser: each reading, the week it feeds and the grower's own tasks (js/walklog.js,
// js/advicelog.js), the run-off check (js/waterfeed.js), held to the plan's shape (plan_shape.cjs) and the plan guard
// (js/planshape.js), and joined from two phones that were both offline (js/merge.js).
// That a backup and a restore keep a walk and its photo is checked in a browser (advice_record_check.py).
// usage: node walk_record_test.cjs <app-dir> <plan.json: a backup's>
const path = require('path'), fs = require('fs');
const [APP, PLAN] = process.argv.slice(2);
const results = [], failed = [];
let finished = false, stopped = '';
process.on('uncaughtException', e => { stopped = String((e && e.stack) || e).split('\n').slice(0, 4).join(' | '); process.exit(1); });
process.on('exit', () => {
  if (!finished) {
    results.push(`FAIL (the test stopped before its end) ${stopped}`);
    failed.push('(the test stopped before its end)');
  }
  console.log(results.join('\n'));
  console.log(JSON.stringify({ passed: results.length - failed.length, of: results.length, failed }));
});
function check(name, run) {
  let ok = false, detail;
  try { [ok, detail] = [].concat(run()); } catch (e) { detail = String(e && e.stack).split('\n').slice(0, 3).join(' | '); }
  results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || detail === undefined ? '' : ' ' + JSON.stringify(detail).slice(0, 900)}`);
  if (!ok) failed.push(name);
}
const refused = run => { try { run(); return false; } catch (e) { return /^(Enter|Choose|A task needs)/.test(e.message); } };
global.window = global;
const req = f => require(path.join(path.resolve(APP), 'js', f));
const Lib = req('library.js'), E = req('engine.js'), IO = req('planio.js');
global.LRFLibrary = global.LRFLibrary || Lib;
const F = req('farmcore.js'), A = req('advicelog.js'), L = req('labtests.js'), K = req('walklog.js'), W = req('waterfeed.js'), Shape = req('planshape.js'), M = req('merge.js');
const SH = require('./plan_shape.cjs');

const farm = IO.split(JSON.parse(fs.readFileSync(PLAN, 'utf8'))).core, eng = E.create(farm, Lib);
const A1 = 'g-house-a', DAY = '2027-05-20', WEEK = `${A1}|2027-W20`, WALK = `${A1}|${DAY}`;
const tomatoes = F.units(eng, A1, DAY).climate.occupants.filter(o => o.crop === 'tomato');
const [P1, P2] = tomatoes.map(o => o.plantingId);
const at = (h, m = 0) => `${DAY}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00.000Z`;
const EMPTY = { ...farm, lrfNext: { ...(farm.lrfNext || {}) } };
delete EMPTY.lrfNext.waterFeed;
const withBook = book => (book === undefined ? EMPTY : { ...EMPTY, lrfNext: { ...EMPTY.lrfNext, waterFeed: book } });
const asFile = book => ({ ...farm, lrfNextKeep: { v: 1, keep: book === undefined ? {} : { waterFeed: book } } });
const bookOf = r => (r.ok ? (r.plan.lrfNextKeep ? r.plan.lrfNextKeep.keep : r.plan.lrfNext).waterFeed : { refused: r.why });
const join = (start, mine, theirs, form = withBook) => {
  const r = M.merge(form(start), form(mine), form(theirs));
  return { book: bookOf(r), said: r.report.items.map(x => x.kind), ok: r.ok, why: r.why };
};
/** The same two phones, whichever syncs first. */
const bothWays = (start, one, two, test, form) => {
  const runs = [join(start, one, two, form), join(start, two, one, form)];
  return [runs.every(r => r.ok && test(r.book, r.said)), runs];
};
const plant = (book, plantingId, fields) => K.plant(book, A1, DAY, { plantingId, ...fields });
const plants = book => book.walks[WALK].plants;
const BARE = { zones: {} };

check('the made-up farm has two plantings of tomatoes in House A to read', () => [!!P1 && !!P2 && P1 !== P2, tomatoes]);

// ── 1. the expected example ──
const first = plant(BARE, P1, { headMm: 11, at: at(9, 10) });
const second = plant(plant(BARE, P1, { headScale: -1, at: at(9, 20) }), P2, { headMm: 10, at: at(9, 25) });
check('two phones offline on one walk: one walk, two plants, the later reading of the same plant whole, whichever synced first', () => bothWays(BARE, first, second, (b, said) =>
  Object.keys(b.walks).length === 1 && Object.keys(plants(b)).length === 2 && plants(b)[`${P1}|1`].headScale === -1 && plants(b)[`${P1}|1`].headMm === undefined && plants(b)[`${P2}|1`].headMm === 10 && !said.length));
check('the same in the file a phone saves', () => bothWays(BARE, first, second, b => plants(b)[`${P1}|1`].headScale === -1 && plants(b)[`${P1}|1`].headMm === undefined && !!plants(b)[`${P2}|1`], asFile));
check('the same where neither phone had kept anything on the farm before', () => bothWays(undefined, plant(undefined, P1, { headMm: 11, at: at(9, 10) }), plant(undefined, P1, { headMm: 9, at: at(9, 20) }), b => plants(b)[`${P1}|1`].headMm === 9));
check('a second marked plant of a planting is a reading of its own', () => {
  const b = plant(first, P1, { plant: 2, headMm: 8, at: at(9, 12) });
  return [plants(b)[`${P1}|1`].headMm === 11 && plants(b)[`${P1}|2`].headMm === 8, plants(b)];
});

// ── 2. when the times cannot say ──
const timed = (when, headMm) => ({ ...BARE, walks: { [WALK]: { gardenId: A1, date: DAY, plants: { [`${P1}|1`]: { plantingId: P1, plant: 1, headMm, ...(when === undefined ? {} : { at: when }) } } } } });
const mm = b => plants(b)[`${P1}|1`].headMm;
check('times are compared as times, not as text', () => bothWays(BARE, timed('2027-05-20T09:30:00-04:00', 9), timed('2027-05-20T13:10:00.000Z', 11), b => mm(b) === 9));
check('a time that does not read, or is missing, gives way to one that does', () => {
  const runs = ['yesterday', undefined, ''].map(bad => bothWays(BARE, timed(bad, 11), timed(at(9), 9), b => mm(b) === 9));
  return [runs.every(([ok]) => ok), runs];
});
check('one time for two readings, or none that reads: the cloud\'s stands and it is reported', () => {
  const runs = [[at(9), at(9)], [undefined, undefined], ['x', 'y']].map(([a, b]) => join(BARE, timed(a, 11), timed(b, 9)));
  return [runs.every(r => r.ok && mm(r.book) === 9 && r.said.join() === 'same-box'), runs];
});
check('a correction is stamped after the reading it replaces, even where this phone\'s clock runs behind', () => {
  const b = plant(first, P1, { headMm: 10, at: at(8) });
  return [mm(b) === 10 && Date.parse(plants(b)[`${P1}|1`].at) > Date.parse(at(9, 10)), plants(b)];
});

// ── 3. taken out ──
const seen = K.problem(first, A1, DAY, { code: 'edema', bedId: 'x', photo: 'ph-1', at: at(9) });
const gone = K.remove(seen, A1, DAY, 'problems', 'edema|x');
const worse = K.problem(seen, A1, DAY, { code: 'edema', bedId: 'x', severity: 'widespread', at: at(10) });
check('a problem taken out on one phone and left alone on the other is gone', () => bothWays(seen, gone, plant(seen, P2, { headMm: 9, at: at(10) }), b => !b.walks[WALK].problems['edema|x'] && !!plants(b)[`${P2}|1`]));
check('taken out on one and changed on the other: it stays, as changed, and it is reported', () => bothWays(seen, gone, worse, (b, said) => b.walks[WALK].problems['edema|x'].severity === 'widespread' && said.join() === 'kept'));
check('the first reading undone on one phone does not take the other phone\'s readings with it', () => {
  const more = plant(first, P2, { headMm: 9, at: at(10) });
  const runs = [bothWays(first, BARE, more, b => !plants(b)[`${P1}|1`] && plants(b)[`${P2}|1`].headMm === 9 && b.walks[WALK].gardenId === A1),
    bothWays(undefined, undefined, more, b => !!plants(b)[`${P2}|1`])];
  const whole = join(plant(undefined, P1, { headMm: 11, at: at(9) }), plant(plant(undefined, P1, { headMm: 11, at: at(9) }), P2, { headMm: 9, at: at(10) }), undefined);
  return [runs.every(([ok]) => ok) && whole.ok && plants(whole.book)[`${P2}|1`].headMm === 9, { runs, whole }];
});
check('the first advice undone on one phone does not take the day the other phone added with it', () => {
  const one = A.ran(BARE, A1, '2027-05-18', { minutes: 40, at: '2027-05-18T10:00:00.000Z' }), two = A.ran(one, A1, DAY, { minutes: 30, at: at(10) });
  return bothWays(one, BARE, two, b => b.weeks[WEEK].days[DAY].ran.minutes === 30 && !b.weeks[WEEK].days['2027-05-18'] && b.weeks[WEEK].gardenId === A1 && b.weeks[WEEK].week === '2027-W20');
});

check('a joined plan that lacks a reading one phone added is refused, on the plan and in a file', () => {
  const said = [withBook, asFile].map(form => M.verify(form(BARE), form(first), form(second), form(K.remove(second, A1, DAY, 'plants', `${P2}|1`)), { items: [] }));
  return [said.every(x => /farm walk/.test(x)) && M.verify(withBook(BARE), withBook(first), withBook(second), withBook(second), { items: [] }) === '', said];
});

// ── 4. the grower's tasks ──
const made = K.task(BARE, { id: 't1', text: 'Mend the south door', gardenId: A1, due: '2027-05-22', date: DAY, at: at(9) });
check('a task ticked on one phone and reworded on the other: both stand', () => bothWays(made, K.tick(made, 't1', DAY, at(11)), K.task(made, { id: 't1', text: 'Mend both doors', at: at(10) }), (b, said) => {
  const [t] = K.tasks(b);
  return t.text === 'Mend both doors' && t.done === DAY && t.due === '2027-05-22' && !said.length;
}));
check('ticked on one and then unticked on the other: the later tap stands', () => {
  const ticked = K.tick(made, 't1', DAY, at(11));
  return bothWays(ticked, K.tick(ticked, 't1', '2027-05-21', at(12)), K.tick(ticked, 't1', null, at(13)), b => K.tasks(b)[0].done === null && b.tasks.t1.tick.on === null);
});
check('a task taken out on one phone and ticked on the other stays, with its words', () => bothWays(made, K.removeTask(made, 't1'), K.tick(made, 't1', DAY, at(11)), (b, said) => K.tasks(b)[0].text === 'Mend the south door' && K.tasks(b)[0].done === DAY && said.join() === 'kept'));
check('a task reads back as the farm model makes one', () => {
  const plain = F.farmerTask({ id: 't1', text: 'Mend the south door', gardenId: A1, due: '2027-05-22', date: DAY });
  return [M.same(K.tasks(made)[0], plain) && refused(() => K.task(BARE, { id: 't2', text: ' ', date: DAY })) && refused(() => K.task(BARE, { text: 'x', date: DAY })), K.tasks(made)];
});

// ── 5. the week the walk feeds ──
const night = { module: 'climate', what: 'night' };
const proposed = A.propose(BARE, A1, DAY, { ...night, from: 64, to: 62, at: at(9) });
const change = b => b.weeks[WEEK].changes['climate|night'];
check('a figure proposed again on one phone does not wipe the approval given on the other', () => bothWays(proposed, A.answerChange(proposed, A1, DAY, { ...night, fate: 'approved', to: 62, at: at(10) }), A.propose(proposed, A1, DAY, { ...night, from: 64, to: 62, at: at(11) }),
  b => change(b).answer.fate === 'approved' && A.fateOf(change(b)) === 'approved'));
check('an approval is for the figure it was given for: another figure is only proposed', () => {
  const b = A.propose(A.answerChange(proposed, A1, DAY, { ...night, fate: 'approved', to: 62, at: at(10) }), A1, DAY, { ...night, from: 64, to: 60, at: at(11) });
  return [A.fateOf(change(b)) === 'proposed' && change(b).answer.to === 62, change(b)];
});
check('his own call: of two, the earlier stands, since the later may follow the advice', () => bothWays(BARE, A.callWeek(BARE, A1, DAY, { lean: 'leaf', at: at(9) }), A.callWeek(BARE, A1, DAY, { lean: 'fruit', at: at(10) }), b => b.weeks[WEEK].call.lean === 'leaf'));
check('how the house read, the week\'s plan and a set point read back are each taken whole from the later', () => {
  const side = (n, when) => {
    let b = A.readWeek(BARE, A1, DAY, { walk: WALK, plants: n, score: -n / 10, balance: 'fruity', at: when });
    b = A.intendWeek(b, A1, DAY, { mode: 'lean', move: { kind: 'move', lead: { crop: 'tomato', dir: -1 }, first: { id: ['close', 'fewer'][n - 1], lever: ['climate', 'hand'][n - 1] } }, state: {}, at: when });
    return A.readBack(b, A1, DAY, 'night', { value: 60 + n, at: when });
  };
  return bothWays(BARE, side(1, at(9)), side(2, at(10)), b => b.weeks[WEEK].read.plants === 2 && JSON.stringify(b.weeks[WEEK].intent.move) === '{"id":"fewer","lever":"hand","crop":"tomato","dir":-1}' && b.weeks[WEEK].houses.night.value === 62);
});
check('a week keeps its move only where one acts, a hand move too; a move that does not read as one is refused, and noted in a plan that holds it', () => {
  const move = (more, lead) => ({ kind: 'move', lead: { crop: 'tomato', dir: -1, ...lead }, first: { id: 'fewer', lever: 'hand', ...more } });
  const kept = m => A.intendWeek(BARE, A1, DAY, { mode: 'follow', move: m, at: at(9) }).weeks[WEEK].intent.move;
  const noted = m => Shape.notes(withBook({ ...BARE, weeks: { [WEEK]: { gardenId: A1, week: '2027-W20', intent: { mode: 'lean', move: m, at: at(9) } } } })).some(n => /move that does not read/.test(JSON.stringify(n)));
  return [kept(move()).lever === 'hand' && [{ kind: 'watch' }, { ...move(), kind: 'stuck' }, undefined].every(m => kept(m) === null)
    && refused(() => kept(move({ lever: 'guess' }))) && refused(() => kept(move({}, { dir: 0 }))) && refused(() => kept(move({ id: '' })))
    && !noted(kept(move())) && !noted(null) && noted({ id: 'fewer', lever: 'guess', crop: 'tomato', dir: -1 }) && noted({ lever: 'hand', crop: 'tomato', dir: 1 }), kept(move())];
});
check('a week with only what the walk led to draws no empty line of watering advice', () => [A.weeks(proposed).length === 0 && A.weeks(A.ran(proposed, A1, DAY, { minutes: 5, at: at(7) })).length === 1]);

// ── 6. the walk read back by the farm model ──
const thin = day => tomatoes.reduce((b, o) => K.plant(b, A1, day, { plantingId: o.plantingId, varietyId: o.varietyId, headMm: 7.5, at: `${day}T13:00:00.000Z` }), BARE);
check('a walk kept gives the same week as the readings built by hand', () => {
  const book = K.soil(thin(DAY), A1, DAY, { bedId: tomatoes[0].bedId, feel: 'moist', at: at(13) });
  const byHand = { id: WALK, date: DAY, gardenId: A1, entries: tomatoes.map(o => ({ plantingId: o.plantingId, plant: 1, ...(o.varietyId ? { varietyId: o.varietyId } : {}), headMm: 7.5 })), soil: [{ bedId: tomatoes[0].bedId, feel: 'moist' }], problems: [] };
  const plan = checkin => F.weekPlan({ engine: eng, gardenId: A1, date: DAY, checkin, forecast: { sun: 0.5 } });
  const kept = plan(K.checkinOf(K.walks(book, A1)[0])), hand = plan(byHand);
  return [kept.move.first.id === 'close' && JSON.stringify(kept) === JSON.stringify(hand), kept.move];
});
check('a week starts from the weeks before, never its own, so one walk worked out twice gives one move', () => {
  let book = thin(DAY);
  const work = day => {
    const before = A.weekBefore(book, A1, day);
    const w = F.weekPlan({ engine: eng, gardenId: A1, date: day, checkin: K.checkinOf(K.walks(thin(day), A1)[0]), state: before ? before.intent.state : {}, checkins: day === DAY ? [] : [K.checkinOf(K.walks(thin(DAY), A1)[0])], pastMoves: A.movesOf(Object.values(book.weeks || {})).filter(m => m.week < A.weekOf(day)), forecast: { sun: 0.5 } });
    book = A.intendWeek(book, A1, day, w);
    return w.move.first.id;
  };
  const moves = [work(DAY), work(DAY), work('2027-05-27'), work('2027-05-27')];
  return [moves.join() === 'close,close,fewer,fewer', moves];
});
check('a step\'s seconds are a count, read as the seconds one took', () => {
  const b = K.step(K.step(BARE, A1, DAY, 'plants', { seconds: 300, n: 5, at: at(9) }), A1, DAY, 'look', { at: at(9, 5) });
  const history = K.stepHistory(b), steps = b.walks[WALK].steps;
  return [history.length === 1 && history[0].seconds === 60 && steps.look.seconds === null && !JSON.stringify(steps).includes('start'), b.walks];
});
check('a reading that is out of its range, names no plant, or a word the farm model does not know is refused', () => [
  refused(() => plant(BARE, P1, { headMm: 41 })) && refused(() => plant(BARE, P1, { headScale: -3 })) && refused(() => plant(BARE, P1, {})) && refused(() => plant(BARE, '', { headMm: 9 }))
  && refused(() => plant(BARE, P1, { plant: 4, headMm: 9 })) && refused(() => K.soil(BARE, A1, DAY, { zoneId: 'z', feel: 'damp' })) && refused(() => K.soil(BARE, A1, DAY, { zoneId: `proposed:${A1}:tomato`, feel: 'dry' }))
  && refused(() => K.problem(BARE, A1, DAY, { code: 'rust' })) && refused(() => K.job(BARE, A1, DAY, { id: 'suckers', crop: 'tomato', reply: 'maybe' })) && refused(() => K.step(BARE, A1, DAY, 'sing')) && refused(() => K.plant(BARE, A1, '2027-02-30', { plantingId: P1, headMm: 9 }))]);

// ── #1013: the second signs and the stem check's third plant ──
check('the second signs seen on a plant are kept with its look, each once; a sign the farm model does not know is refused', () => {
  const b = plant(BARE, P1, { headScale: 1, signs: ['curl', 'pale', 'curl'], at: at(9) });
  const alone = plant(BARE, P1, { signs: ['small'], at: at(9) });
  const row = plants(b)[`${P1}|1`];
  return [JSON.stringify(row.signs) === '["curl","pale"]' && row.headScale === 1 && JSON.stringify(plants(alone)[`${P1}|1`].signs) === '["small"]'
    && !('signs' in plants(plant(BARE, P1, { headScale: 0, signs: [], at: at(9) }))[`${P1}|1`])
    && refused(() => plant(BARE, P1, { headScale: 1, signs: ['rust'] })) && refused(() => plant(BARE, P1, { headScale: 1, signs: 'curl' }))
    && refused(() => plant(BARE, P1, { signs: [] })) && K.SIGN_IDS.slice().sort().join() === 'curl,pale,pale2,shoot,small', b.walks];
});
check('three marked plants of one planting are three readings: the stem check\'s three plants', () => {
  const b = [11, 13, 12].reduce((x, mm, i) => plant(x, P1, { plant: i + 1, headMm: mm, at: at(9, i) }), BARE);
  const rows = plants(b);
  return [Object.keys(rows).sort().join() === [1, 2, 3].map(n => `${P1}|${n}`).join() && rows[`${P1}|3`].headMm === 12, rows];
});
check('two phones on one walk: the signs from one and a third stem from the other are both kept, in the plan and in its saved file', () => {
  const one = plant(first, P1, { headScale: 1, signs: ['curl', 'pale'], at: at(10) }), two = plant(first, P1, { plant: 3, headMm: 12, at: at(10, 5) });
  const kept = b => JSON.stringify(plants(b)[`${P1}|1`].signs) === '["curl","pale"]' && plants(b)[`${P1}|3`].headMm === 12;
  const runs = [bothWays(first, one, two, kept), bothWays(first, one, two, kept, asFile)];
  return [runs.every(r => r[0]), runs.map(r => r[1])];
});
check('kept with the look, two signs the same Monday give the week a move; one sign, or suckers, still waits', () => {
  const FW = req('farmweek.js');
  const engOf = book => E.create({ ...farm, lrfNext: { ...(farm.lrfNext || {}), waterFeed: book } }, Lib);
  const full = F.units(eng, A1, DAY).climate.occupants.filter(o => F.moveCropOf(eng, o) === 'tomato');
  const kind = signs => FW.farmWeek(engOf(full.reduce((b, o) => K.plant(b, A1, DAY, { plantingId: o.plantingId, varietyId: o.varietyId, headScale: 1, signs, at: at(13) }), BARE)), DAY).weeks[A1].move.kind;
  const kinds = [undefined, ['curl', 'pale'], ['curl'], ['shoot', 'curl']].map(kind);
  return [kinds.join() === 'watch,move,watch,watch', kinds];
});

// ── 7. the run-off check of one marked bag ──
const bag = (id, more) => W.saveFertilityCheck(BARE, { id, plantingId: P1, date: DAY, method: 'drain', ec: 2.8, feedEc: 2.2, ph: 6.1, sky: 'bright', walk: WALK, ...more }, farm);
check('two run-off checks of one bag that differ only in the share run out are two readings', () => bothWays(BARE, bag('a', { share: 20 }), bag('b', { share: 35 }), b => b.fertilityChecks.length === 2));
check('and that differ only in the time', () => bothWays(BARE, bag('a', { share: 20, at: at(9) }), bag('b', { share: 20, at: at(15) }), b => b.fertilityChecks.length === 2));
check('one run-off check entered on both phones is still one', () => bothWays(BARE, bag('a', { share: 20, at: at(9) }), bag('b', { share: 20, at: at(9) }), b => b.fertilityChecks.length === 1));
check('one check read again on both phones: the later reading stands', () => bothWays(bag('a', { share: 20, at: at(9) }), bag('a', { share: 25, at: at(10) }), bag('a', { share: 30, at: at(11) }), b => b.fertilityChecks[0].share === 30));
check('an edit in today\'s check sheet, which does not know the share, keeps it; moved to another day, its time goes', () => {
  const was = bag('a', { share: 20, at: at(9) });
  const sheet = { id: 'a', plantingId: P1, date: DAY, method: 'drain', ec: 2.9, baseline: false, note: '' };
  const [row] = W.saveFertilityCheck(was, sheet, farm).fertilityChecks, [moved] = W.saveFertilityCheck(was, { ...sheet, date: '2027-05-21' }, farm).fertilityChecks;
  return [row.ec === 2.9 && row.share === 20 && row.ph === 6.1 && row.at === at(9) && moved.share === 20 && moved.at === undefined, { row, moved }];
});
const sheetEdit = (book, more) => W.saveFertilityCheck(book, { id: 'a', plantingId: P1, date: DAY, method: 'drain', ec: 2.8, baseline: false, note: '', ...more }, farm);
check('a check moved to another day on one phone and given a note on the other: the cloud\'s stands and it is reported, and undoing the move keeps the note', () => {
  const was = bag('a', { share: 20, at: at(13) }), moved = sheetEdit(was, { date: '2027-05-19', ec: 3.4 }), noted = sheetEdit(was, { note: 'half the bag was dry' });
  const toNote = join(was, moved, noted), toMove = join(was, noted, moved);
  const [a, b] = [toNote, toMove].map(r => r.book.fertilityChecks[0]);
  const both = sheetEdit(moved, { date: '2027-05-19', ec: 3.4, note: 'half the bag was dry' });
  const undone = M.joinOne('lrfNext.waterFeed', moved, was, both), c = undone.value.fertilityChecks[0];
  return [a.note === 'half the bag was dry' && a.ec === 2.8 && b.date === '2027-05-19' && b.ec === 3.4 && [toNote, toMove].every(r => r.ok && r.said.join() === 'same-box')
    && c.note === 'half the bag was dry' && undone.items.length === 1, { toNote, toMove, undone }];
});
check('a share, pH or feed EC already kept out of its range does not block an edit in today\'s sheet, which does not show it', () => {
  const was = bag('a', { share: 20 });
  Object.assign(was.fertilityChecks[0], { share: 120, ph: 15, feedEc: 40 });
  const [row] = sheetEdit(was, { ec: 3 }).fertilityChecks;
  return [row.ec === 3 && row.share === 120 && row.ph === 15 && row.feedEc === 40, row];
});
check('a check without a run-off is the record it always was', () => {
  const [row] = W.saveFertilityCheck(BARE, { id: 'a', plantingId: P1, date: DAY, method: 'drain', ec: 2.8 }, farm).fertilityChecks;
  return [Object.keys(row).join() === 'id,plantingId,cropId,bedId,gardenId,date,method,ec,baseline,note' && refused(() => bag('a', { share: 101 })) && refused(() => bag('a', { ph: 15 })) && refused(() => bag('a', { sky: 'sunny' })), row];
});

// ── 8. the shape and the plan guard ──
let full = K.problem(bag('a', { share: 20, at: at(9) }), A1, DAY, { code: 'edema', plantingId: P1, varietyId: 'v', severity: 'few', note: 'n', photo: 'ph-1', at: at(9) });
full = K.plant(full, A1, DAY, { plantingId: P1, varietyId: 'v', headScale: 1, headMm: 9, newClusters: 1, fruitSet: true, signs: ['curl', 'pale'], at: at(9) });
full = K.soil(K.soil(full, A1, DAY, { zoneId: 'z1', feel: 'dry', at: at(9) }), A1, DAY, { bedId: 'b', feel: 'wet', at: at(9) });
full = K.job(K.step(full, A1, DAY, 'plants', { seconds: 90, n: 2, at: at(9) }), A1, DAY, { id: 'suckers', crop: 'tomato', reply: 'other', note: 'n', repeated: true, at: at(9) });
full = K.tick(K.task(full, { id: 't1', text: 'x', gardenId: A1, bedId: 'b', due: DAY, photo: 'ph-2', date: DAY, at: at(9) }), 't1', DAY, at(10));
full = A.readWeek(A.callWeek(full, A1, DAY, { lean: 'hold', note: 'n', at: at(9) }), A1, DAY, { walk: WALK, plants: 1, score: 1, balance: 'leafy', paceScore: 0, pace: 'on', at: at(9) });
full = A.intendWeek(full, A1, DAY, F.weekPlan({ engine: eng, gardenId: A1, date: DAY, checkin: K.checkinOf(K.walks(thin(DAY), A1)[0]), forecast: { sun: 0.5 } }));
full = A.answerChange(A.propose(full, A1, DAY, { module: 'water', what: 'last run', unitId: 'z1', from: null, to: 3, at: at(9) }), A1, DAY, { module: 'water', what: 'last run', unitId: 'z1', fate: 'held', to: 3, at: at(10) });
full = A.readBack(full, A1, DAY, 'night', { value: 62, at: at(9) });
check('every field the walk writes is in the plan\'s shape, on the plan and in a saved file', () => {
  const found = [withBook(full), asFile(full)].map(p => SH.check(p));
  return [found.every(r => !r.unknown.length && !r.wrong.length), found];
});
const guard = p => Shape.check(p).filter(x => /\.(walks|tasks|weeks|fertilityChecks)\./.test(x.where));
check('a walk kept well is neither held nor noted', () => [guard(withBook(plant(made, P1, { headMm: 9, at: at(13) }))).length === 0 && guard(asFile(first)).length === 0, guard(withBook(first))]);
check('what is wrong on a walk is noted and never held', () => {
  const bad = timed('2027-05-28T09:00:00.000Z', 55);
  Object.assign(bad.walks[WALK], { steps: { look: { seconds: -1, n: 1, at: 'noon' } } });
  bad.walks['nowhere|soon'] = { gardenId: 'nowhere', date: 'soon', plants: { x: { plantingId: 'nobody', plant: 1, headScale: 3, at: at(9) } } };
  bad.fertilityChecks = [{ ...bag('a').fertilityChecks[0], share: 120, ph: 15 }];
  const notes = guard(asFile(bad)), ends = ['headMm', 'plants.' + P1 + '|1.at', 'steps.look.seconds', 'steps.look.at', 'soon.date', 'soon.gardenId', 'x.plantingId', 'x.headScale', 'share', 'ph'];
  return [notes.every(x => x.level === 'note') && notes.length === ends.length && ends.every(end => notes.some(x => x.where.endsWith(end))), notes];
});
check('the photos a walk and a task name are known by id', () => [[...K.photoIds(full)].sort().join() === 'ph-1,ph-2' && K.photoIds(undefined).size === 0]);
check('a walk on a day that is no day is not read as a walk, but its photos are still known: a plan opened over this one does not take them out', () => {
  const said = ['', '0000', '2027-02-30', '2026-13-01', null].map(date => {
    const book = { walks: { odd: { gardenId: A1, date, problems: { x: { code: 'edema', photo: 'ph-9' } } } } };
    return [K.walks(book).length, [...K.photoIds(book)].join()].join();
  });
  return [said.every(x => x === '0,ph-9'), said];
});

// ── 9. leachate check (drain), soil spot and stepping a meter out (#703) ──
const HB = 'g-house-b';
const JUNE28 = '2027-06-28';
const WALK_B = `${HB}|${JUNE28}`;
const atB = (h, m = 0) => `${JUNE28}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00.000Z`;
const EQ = req('equipment.js');

check('leachate check keeps ounces in/out and optional EC and reads back whole percent (House B June 28 example)', () => {
  let b = K.drain(BARE, WALK_B, 'cucumber', { inOz: 16, outOz: 1, ec: 2.3, at: atB(9) });
  b = K.drain(b, WALK_B, 'pepper', { inOz: 16, outOz: 2, ec: 3.8, at: atB(9, 5) });
  const got = K.drainOf(b.walks[WALK_B]);
  const byBook = K.drainOf(b, WALK_B);
  const chk = K.checkinOf(b.walks[WALK_B]);
  const zeroAndNoEc = K.drain(BARE, WALK_B, 'cucumber', { inOz: 16, outOz: 0, at: atB(9) });
  const zRead = K.drainOf(zeroAndNoEc, WALK_B);
  const fiveArg = K.drain(BARE, HB, JUNE28, 'pepper', { inOz: 16, outOz: 16, at: atB(9) });
  const fullRead = K.drainOf(fiveArg, WALK_B);
  return [
    got.cucumber.pct === 6 && got.cucumber.inOz === 16 && got.cucumber.outOz === 1 && got.cucumber.ec === 2.3
    && got.pepper.pct === 13 && got.pepper.inOz === 16 && got.pepper.outOz === 2 && got.pepper.ec === 3.8
    && M.same(got, byBook) && M.same(got, chk.drain)
    && zRead.cucumber.pct === 0 && zRead.cucumber.ec === null && zeroAndNoEc.walks[WALK_B].drain.cucumber.ec === undefined
    && fullRead.pepper.pct === 100 && fullRead.pepper.ec === null,
    { got, zRead, fullRead }
  ];
});

check('leachate check refuses out over in, negative or zero in, negative out, bad EC, or missing walk/crop with plain messages', () => [
  refused(() => K.drain(BARE, WALK_B, 'cucumber', { inOz: 16, outOz: 17 }))
  && refused(() => K.drain(BARE, WALK_B, 'cucumber', { inOz: 16, outOz: -1 }))
  && refused(() => K.drain(BARE, WALK_B, 'cucumber', { inOz: -16, outOz: 1 }))
  && refused(() => K.drain(BARE, WALK_B, 'cucumber', { inOz: 0, outOz: 0 }))
  && refused(() => K.drain(BARE, WALK_B, 'cucumber', { inOz: 16, outOz: 1, ec: -0.1 }))
  && refused(() => K.drain(BARE, WALK_B, 'cucumber', { inOz: 16, outOz: 1, ec: 21 }))
  && refused(() => K.drain(BARE, WALK_B, 'cucumber', { inOz: true, outOz: 0 }))
  && refused(() => K.drain(BARE, 'bad-walk-key', 'cucumber', { inOz: 16, outOz: 1 }))
  && refused(() => K.drain(BARE, WALK_B, ' ', { inOz: 16, outOz: 1 }))
  && refused(() => K.drain(BARE, WALK_B, 'cucumber', null))
]);

check('two phones offline on leachate check: later reading wins whole, different crops kept, and lost drain reading is refused', () => {
  const p1 = K.drain(BARE, WALK_B, 'cucumber', { inOz: 16, outOz: 1, ec: 2.3, at: atB(9, 10) });
  const p2 = K.drain(K.drain(BARE, WALK_B, 'cucumber', { inOz: 16, outOz: 2, at: atB(9, 20) }), WALK_B, 'pepper', { inOz: 16, outOz: 2, ec: 3.8, at: atB(9, 25) });
  const p1More = K.drain(p1, WALK_B, 'pepper', { inOz: 16, outOz: 2, ec: 3.8, at: atB(9, 25) });
  const corrected = K.drain(p1, WALK_B, 'cucumber', { inOz: 16, outOz: 2, at: atB(8) });
  const planJoin = bothWays(BARE, p1, p2, (b, said) => {
    const d = K.drainOf(b, WALK_B);
    return d.cucumber.outOz === 2 && d.cucumber.pct === 13 && d.cucumber.ec === null && b.walks[WALK_B].drain.cucumber.ec === undefined && d.pepper.pct === 13 && d.pepper.ec === 3.8 && !said.length;
  });
  const fileJoin = bothWays(BARE, p1, p2, b => K.drainOf(b, WALK_B).cucumber.ec === null && K.drainOf(b, WALK_B).pepper.ec === 3.8, asFile);
  const undoJoin = bothWays(p1, BARE, p1More, b => !b.walks[WALK_B].drain.cucumber && b.walks[WALK_B].drain.pepper.outOz === 2);
  const keptJoin = bothWays(p1, BARE, p2, (b, said) => b.walks[WALK_B].drain.cucumber.outOz === 2 && b.walks[WALK_B].drain.pepper.outOz === 2 && said.includes('kept'));
  const lost = M.verify(withBook(BARE), withBook(p1), withBook(p2), withBook(K.remove(p2, HB, JUNE28, 'drain', 'pepper')), { items: [] });
  return [
    planJoin[0] && fileJoin[0] && undoJoin[0] && keptJoin[0] && /farm walk/.test(lost)
    && Date.parse(corrected.walks[WALK_B].drain.cucumber.at) > Date.parse(atB(9, 10))
    && corrected.walks[WALK_B].drain.cucumber.ec === undefined,
    { planJoin, fileJoin, undoJoin, keptJoin, lost }
  ];
});

check('soil feel accepts optional spot in the bed and keeps spots distinct, while old walks without drain or spot read back unchanged', () => {
  const bed3 = farm.beds.find(b => b.gardenId === A1 && b.active !== false);
  let b = K.soil(BARE, A1, DAY, { bedId: bed3.id, spot: 'door', feel: 'wet', at: at(9) });
  b = K.soil(b, A1, DAY, { bedId: bed3.id, spot: 'middle', feel: 'dry', at: at(9, 5) });
  const entries = K.checkinOf(b.walks[WALK]).soil;
  const oldWalk = K.soil(BARE, A1, DAY, { bedId: bed3.id, feel: 'moist', at: at(9) });
  return [
    entries.length === 2
    && entries.some(e => e.bedId === bed3.id && e.spot === 'door' && e.feel === 'wet')
    && entries.some(e => e.bedId === bed3.id && e.spot === 'middle' && e.feel === 'dry')
    && M.same(K.drainOf(oldWalk.walks[WALK]), {})
    && K.checkinOf(oldWalk.walks[WALK]).soil[0].spot === undefined
    && refused(() => K.soil(BARE, A1, DAY, { bedId: bed3.id, spot: 'corner', feel: 'wet' }))
    && refused(() => K.soil(BARE, A1, DAY, { zoneId: 'z1', spot: 'middle', feel: 'wet' })),
    { entries }
  ];
});

check('walk soil feel in a bed and spot steps out a disagreeing meter and leaves agreeing or other-spot meters alone', () => {
  const bed3 = farm.beds.find(b => b.gardenId === A1 && b.active !== false);
  const ctx = { plan: farm, uid: () => 'pl-walk-1' };
  const placed = EQ.placeProbe(BARE, {
    gateway: 'House A GW',
    channel: 'soil_moisture_ec_ch1',
    gardenId: A1,
    bedId: bed3.id,
    spot: 'middle',
    startAt: '2027-05-01T08:00:00Z'
  }, ctx);
  const agreed = K.soil(placed.book, A1, JUNE28, { bedId: bed3.id, spot: 'middle', feel: 'dry', at: atB(9), meter: { value: 71, dryLine: 76, fullLine: 84 } });
  const otherSpot = K.soil(placed.book, A1, JUNE28, { bedId: bed3.id, spot: 'door', feel: 'moist', at: atB(9), meter: { value: 71, dryLine: 76, fullLine: 84 } });
  const stepped = K.soil(placed.book, A1, JUNE28, { bedId: bed3.id, spot: 'middle', feel: 'moist', at: atB(9), meter: { value: 71, dryLine: 76, fullLine: 84 } });
  const reseated = EQ.reseatProbe(stepped, placed.placed.id);
  return [
    agreed.probePlacements[placed.placed.id].steppedOut === null
    && otherSpot.probePlacements[placed.placed.id].steppedOut === null
    && stepped.probePlacements[placed.placed.id].steppedOut !== null
    && stepped.probePlacements[placed.placed.id].steppedOut.since === JUNE28
    && /dry line/.test(stepped.probePlacements[placed.placed.id].steppedOut.why)
    && reseated.placement.steppedOut === null,
    { stepped: stepped.probePlacements[placed.placed.id].steppedOut }
  ];
});

check('a job to reseat the meter ticked anywhere brings the meter back, and the tick taken off sets it aside as it was', () => {
  const bedId = farm.beds.find(b => b.gardenId === A1 && b.active !== false).id, meter = { pctFull: 64, dryLine: 35, others: 31 };
  const place = (book, id, startAt) => EQ.placeProbe(book, { gateway: 'House A GW', channel: id === 'pl-new' ? 'soil_moisture_ec_ch2' : 'soil_moisture_ec_ch1', gardenId: A1, bedId, spot: 'middle', startAt }, { plan: farm, uid: () => id }).book;
  const aside = (book, id = 'pl-high') => book.probePlacements[id].steppedOut;
  const squeezed = K.soil(place(BARE, 'pl-high', '2027-05-01T08:00:00Z'), A1, JUNE28, { bedId, spot: 'middle', feel: 'dry', at: atB(9), meter });
  const job = { id: 'job-1', source: 'auto', created: JUNE28, from: { walk: `${A1}|${JUNE28}`, key: `soil:${bedId}|middle` }, auto: { text: 'Reseat the soil meter', gardenId: A1, bedId, at: atB(9, 1) } };
  const asked = { ...squeezed, tasks: { 'job-1': job } };
  const ticked = K.tick(asked, 'job-1', '2027-06-30', atB(10)), off = K.tick(ticked, 'job-1', null, atB(11));
  // a meter moved to that spot after the job was done was never set aside
  const moved = K.tick(place({ ...ticked, probePlacements: { 'pl-high': { ...ticked.probePlacements['pl-high'], endAt: '2027-07-01T08:00:00Z' } } }, 'pl-new', '2027-07-01T09:00:00Z'), 'job-1', null, atB(12));
  // a squeeze kept before the side was: only a meter that read below the others was asked about then
  const low = K.soil(place(BARE, 'pl-low', '2027-05-01T08:00:00Z'), A1, JUNE28, { bedId, spot: 'middle', feel: 'moist', at: atB(9), meter: { pctFull: 31, dryLine: 35, others: 64 } }), wasLow = !!aside(low, 'pl-low');
  delete low.walks[`${A1}|${JUNE28}`].soil[`bed:${bedId}|middle`].meter;
  const older = K.tick({ ...low, tasks: { 'job-1': job } }, 'job-1', '2027-06-30', atB(10)), olderOff = K.tick(older, 'job-1', null, atB(11));
  // the answer changed on a walk opened again, where the two figures are gone
  const again = feel => K.soil(squeezed, A1, JUNE28, { bedId, spot: 'middle', feel, at: atB(12) }).walks[`${A1}|${JUNE28}`].soil[`bed:${bedId}|middle`].meter;
  return [aside(squeezed)?.since === JUNE28 && /above the others/.test(aside(squeezed).why) && aside(ticked) === null
    && JSON.stringify(aside(off)) === JSON.stringify(aside(squeezed)) && aside(moved, 'pl-new') === null
    && aside(K.soil(place(BARE, 'pl-high', '2027-05-01T08:00:00Z'), A1, JUNE28, { bedId, spot: 'middle', feel: 'moist', at: atB(9), meter })) === null
    && wasLow && aside(older, 'pl-low') === null && !!aside(olderOff, 'pl-low') && again('moist') === 'above', [aside(squeezed), aside(ticked), aside(off), aside(moved, 'pl-new'), again('moist')]];
});

check('the job to check the drip leaves the meter as it is, and an older job to reseat it does not undo what a later squeeze found', () => {
  const bedId = farm.beds.find(b => b.gardenId === A1 && b.active !== false).id, JULY5 = '2027-07-05', id = `bed:${bedId}|middle`;
  const { book } = EQ.placeProbe(BARE, { gateway: 'House A GW', channel: 'soil_moisture_ec_ch1', gardenId: A1, bedId, spot: 'middle', startAt: '2027-05-01T08:00:00Z' }, { plan: farm, uid: () => 'pl' });
  const squeeze = (from, day, feel, pctFull, others) => K.soil(from, A1, day, { bedId, spot: 'middle', feel, at: `${day}T09:00:00.000Z`, meter: { pctFull, dryLine: 35, others } });
  const job = (day, text) => ({ id: day, source: 'auto', created: day, from: { walk: `${A1}|${day}`, key: `soil:${bedId}|middle` }, auto: { text, gardenId: A1, bedId, at: `${day}T10:00:00.000Z` } });
  const tick = (from, day, on, hour) => K.tick(from, day, on ? JULY5 : null, `${JULY5}T${hour}:00:00.000Z`), counts = from => !from.probePlacements.pl.steppedOut;
  // dry by the low meter: the drip. A week on, damp there: the meter is set aside, and the drip job of the week before is ticked on that walk
  const damp = { ...squeeze(squeeze(book, JUNE28, 'dry', 31, 64), JULY5, 'moist', 31, 64), tasks: { [JUNE28]: job(JUNE28, 'Check the drip line'), [JULY5]: job(JULY5, 'Reseat the soil meter') } };
  const drip = tick(damp, JUNE28, true, 11), both = tick(drip, JULY5, true, 12);
  // reseated in June, set aside again in July and reseated again: June's tick taken off says nothing of July
  const first = squeeze(tick({ ...squeeze(book, JUNE28, 'moist', 31, 64), tasks: { [JUNE28]: job(JUNE28, 'Reseat the soil meter') } }, JUNE28, true, '08'), JULY5, 'moist', 31, 64);
  const twice = tick({ ...first, tasks: { ...first.tasks, [JULY5]: job(JULY5, 'Reseat the soil meter') } }, JULY5, true, 12);
  // two devices on one walk: the meter was set aside on one, and the later squeeze from the other finds no fault with it
  const joined = { ...squeeze(book, JUNE28, 'dry', 64, 31), tasks: { [JUNE28]: job(JUNE28, 'Reseat the soil meter') } }, wasAside = !counts(joined);
  joined.walks[`${A1}|${JUNE28}`].soil[id].feel = 'moist';
  const said = [counts(damp), counts(drip), counts(both), counts(tick(both, JUNE28, false, 13)), counts(first), counts(tick(twice, JUNE28, false, 13)), counts(tick(twice, JULY5, false, 13)), wasAside, counts(tick(joined, JUNE28, true, 13))];
  return [JSON.stringify(said) === JSON.stringify([false, false, true, true, false, true, false, true, true]), said];
});
check('drain and soil spot fit the plan shape on the plan and in a saved file', () => {
  const bed3 = farm.beds.find(b => b.gardenId === A1 && b.active !== false);
  let b = K.drain(full, WALK_B, 'cucumber', { inOz: 16, outOz: 1, ec: 2.3, at: atB(9) });
  b = K.soil(b, A1, DAY, { bedId: bed3.id, spot: 'middle', feel: 'moist', meter: { pctFull: 64, dryLine: 35, others: 31 }, at: at(9) });
  const found = [withBook(b), asFile(b)].map(p => SH.check(p));
  return [found.every(r => !r.unknown.length && !r.wrong.length), found];
});
// #867. Find, repair, a clear check and a crop answer must survive as separate readings.
const dripBed = tomatoes[2].bedId;
const drip = { zones: { east: { id: 'east', gardenId: A1, name: 'East', beds: [dripBed] } } };
const leakFields = { id: 'split', result: 'found', zoneId: 'east', bedId: dripBed, spot: 'middle', kind: 'tape', photo: 'ph-drip', at: at(13) };
const findLeak = () => K.leak(drip, A1, DAY, leakFields);
const meter = { zoneId: 'east', bedId: dripBed, band: 'Too wet', wetEvenings: 3 };
const wilt = (book, answer, hour, meters) => K.turgor(book, A1, DAY, { crop: 'tomato', answer, at: at(hour), hot: true, meters });
check('one repair closes both the leak and its To do, keeps the photo and never changes the book used for Undo', () => {
  const open = findLeak();
  const repaired = K.fixLeak(open, 'split', DAY, at(14));
  const withoutTask = K.fixLeak(K.removeTask(open, 'split'), 'split', DAY, at(14));
  const row = repaired.walks[WALK].leaks.split;
  const clear = K.leak(repaired, A1, DAY, { zoneId: 'east', result: 'none', at: at(15) });
  return [K.tasks(open)[0].done === null && !open.walks[WALK].leaks.split.fixedAt && K.tasks(repaired)[0].done === DAY
    && K.photoIds(withoutTask).has('ph-drip') && row.photo === 'ph-drip'
    && withoutTask.walks[WALK].leaks.split.fixedAt === at(14) && !K.tasks(withoutTask).length
    && row.spot === 'middle' && row.kind === 'tape' && row.bedId === dripBed && row.zoneId === 'east'
    && row.foundAt === at(13) && row.fixedAt === at(14) && K.checkinOf(clear.walks[WALK]).leaks.length === 2
    && K.fixLeak(clear, 'split', DAY, at(16)) === clear && !drip.walks, row];
});
check('two finds on one valve keep their own repairs, even after syncing a tick with new task words', () => {
  const open = K.leak(findLeak(), A1, DAY, { ...leakFields, id: 'two', kind: 'header', spot: 'door', at: at(15) });
  const next = '2027-05-25';
  const ticked = K.tick(open, 'split', next, next + 'T15:00:00.000Z');
  const renamed = K.task(open, { id: 'split', text: 'Bring a splice', at: at(16) });
  return bothWays(open, ticked, renamed, b => b.tasks.split.body.text === 'Bring a splice' && b.tasks.split.tick.on === next
    && !!b.walks[WALK].leaks.split.fixedAt && !b.walks[WALK].leaks.two.fixedAt && F.lostWater(b, 'east', next + 'T17:00:00Z'));
});
check('the two drip observations, dry spot and puddle, survive without declaring a leak', () => {
  const kept = ['drySpot', 'puddle'].reduce((b, code) => K.problem(b, A1, DAY, { code, bedId: dripBed, at: at(12) }), drip);
  return K.checkinOf(kept.walks[WALK]).problems.length === 2 && !F.lostWater(kept, 'east', at(13));
});
check('the walk refuses a leak on the wrong bed, an unknown location or kind, and a bad midday answer', () =>
  [{ zoneId: 'west' }, { bedId: tomatoes[0].bedId }, { spot: 'somewhere' }, { kind: 'wire' }].every(bad =>
    refused(() => K.leak(drip, A1, DAY, { ...leakFields, ...bad }))) && refused(() => wilt(drip, 'maybe', 13, [meter])));
check('a later crop answer stands whole with its own meters when two phones join, in either order', () => {
  const early = wilt(drip, 'limp', 13, [meter]);
  const late = wilt(findLeak(), 'firm', 14, []);
  return bothWays(drip, late, early, b => {
    const [reading] = K.checkinOf(b.walks[WALK]).turgor;
    return reading.answer === 'firm' && !reading.meters.length && !!b.walks[WALK].leaks.split;
  }, asFile);
});
check('a lost midday answer or a lost find stops the joined plan', () => {
  const kept = wilt(findLeak(), 'limp', 13, [meter]);
  return ['leaks', 'turgor'].every(part => {
    const lost = { ...kept, walks: { [WALK]: { ...kept.walks[WALK], [part]: {} } } };
    return M.verify(withBook(drip), withBook(kept), withBook(drip), withBook(lost), { items: [] }).includes(part);
  });
});
check('a repaired leak and a midday check fit saved and in-memory plans and only an impossible repair is noted', () => {
  const next = '2027-05-25';
  const book = K.fixLeak(wilt(findLeak(), 'limp', 13, [meter]), 'split', next, next + 'T15:00:00.000Z');
  const found = [withBook(book), asFile(book)].map(p => SH.check(p));
  const clean = !guard(withBook(book)).length;
  book.walks[WALK].leaks.split.fixedAt = at(11);
  const badDay = K.fixLeak(findLeak(), 'split', next, next + 'T15:00:00.000Z');
  badDay.walks[WALK].leaks.split.fixedOn = '2027-05-17';
  return [clean && found.every(r => !r.unknown.length && !r.wrong.length)
    && guard(asFile(book)).some(x => x.where.endsWith('.fixedAt'))
    && guard(asFile(badDay)).some(x => x.where.endsWith('.fixedOn')), found];
});
check('a backdated leak repair records fixedOn matching the repair day, clears it on untick and joins cleanly', () => {
  const friday = '2027-05-07', saturday = '2027-05-08', mondayAt = '2027-05-10T14:00:00.000Z';
  const wk = `${A1}|${friday}`;
  const open = K.leak(drip, A1, friday, { ...leakFields, id: 'lk-2', at: `${friday}T14:00:00.000Z` });
  const fixed = K.fixLeak(open, 'lk-2', saturday, mondayAt);
  const row = fixed.walks[wk].leaks['lk-2'];
  const unticked = K.tick(fixed, 'lk-2', null, '2027-05-10T15:00:00.000Z');
  const untickedRow = unticked.walks[wk].leaks['lk-2'];
  const renamed = K.task(open, { id: 'lk-2', text: 'Splice drip tape', at: '2027-05-10T13:00:00.000Z' });
  const shapes = [withBook(fixed), asFile(fixed)].map(p => SH.check(p));
  const mergedOk = bothWays(open, fixed, renamed, b => b.tasks['lk-2'].tick.on === saturday
    && b.walks[wk].leaks['lk-2'].fixedOn === saturday && b.walks[wk].leaks['lk-2'].fixedAt === mondayAt);
  return [fixed.tasks['lk-2'].tick.on === saturday && row.fixedOn === saturday && row.fixedAt === mondayAt
    && !untickedRow.fixedOn && !untickedRow.fixedAt && !guard(withBook(fixed)).length
    && shapes.every(r => !r.unknown.length && !r.wrong.length) && mergedOk, { row, untickedRow }];
});
// ── #1086: problem finds with id, beds, spots, height on the plant, up to three photos, and crop/variety from beds ──
const FW1086 = req('farmweek.js');
const engWithBook = book => E.create({ ...farm, lrfNext: { ...(farm.lrfNext || {}), waterFeed: book } }, Lib);
const WALK_A_JUN28 = `${A1}|${JUNE28}`;
const occA28 = F.units(eng, A1, JUNE28).climate.occupants;
const occB28 = F.units(eng, HB, JUNE28).climate.occupants;
const byBedA = new Map();
for (const o of occA28) {
  if (!byBedA.has(o.bedId)) byBedA.set(o.bedId, []);
  byBedA.get(o.bedId).push(o);
}
const singleVarBedsA = [...byBedA.entries()].filter(([, list]) => list.length === 1 && list[0].varietyId);
const multiVarBedA = [...byBedA.entries()].find(([, list]) => new Set(list.map(o => o.varietyId).filter(Boolean)).size > 1);
const [bedA2, bedA3, bedA4] = singleVarBedsA.map(([id]) => id);
const bedA4Var = singleVarBedsA[2] && singleVarBedsA[2][1][0].varietyId;
const bedBCuc = occB28.find(o => o.crop === 'cucumber');
const bedBPep = occB28.find(o => o.crop === 'pepper');

check('#1086 setup: made-up farm has single-variety and shared beds in House A and two crops in House B on June 28', () => [
  Boolean(bedA2 && bedA3 && bedA4 && bedA4Var && multiVarBedA && bedBCuc && bedBPep && bedA3 !== bedA4),
  { singleVarBedsA: singleVarBedsA.map(([id]) => id), multiVarBedA: multiVarBedA && multiVarBedA[0], bedBCuc, bedBPep }
]);

check('#1086 example: two gray mold finds on June 28 keep id, beds, spots, level, up to three photos, photoIds and one task a find', () => {
  let b = K.problem(BARE, A1, JUNE28, {
    id: 'gm-1', code: 'grayMold', beds: [bedA3, bedA4], spots: ['door'], level: 'low', severity: 'few',
    photos: ['w1', 'w2', 'w3'], at: atB(9)
  });
  b = K.problem(b, A1, JUNE28, {
    id: 'gm-2', code: 'grayMold', beds: [bedA4], spots: ['back'], severity: 'patches', at: atB(9, 5)
  });
  const rowsP = b.walks[WALK_A_JUN28].problems;
  const r1 = rowsP['gm-1'], r2 = rowsP['gm-2'];
  const pids = K.photoIds(b);
  const onlyPhotosBook = { walks: { [WALK_A_JUN28]: { gardenId: A1, date: JUNE28, problems: { p: { id: 'p', code: 'grayMold', photos: ['w4', 'w5'], at: atB(9) } } } } };
  const fw = FW1086.farmWeek(engWithBook(b), JUNE28);
  const gmTasks = fw.weeks[A1].problems.tasks.filter(t => t.code === 'grayMold');
  const walkProbs = fw.walks.find(w => w.id === WALK_A_JUN28).problems;
  const w1 = walkProbs.find(p => p.id === 'gm-1'), w2 = walkProbs.find(p => p.id === 'gm-2');
  const sig = F.sectionSignals(engWithBook(b), JUNE28, fw);
  const threeBeds = K.problem(BARE, A1, JUNE28, { id: 'gm-3', code: 'grayMold', beds: [bedA2, bedA3, bedA4], spots: ['door', 'middle'], severity: 'few', at: atB(9) });
  const threeTasks = FW1086.farmWeek(engWithBook(threeBeds), JUNE28).weeks[A1].problems.tasks.filter(t => t.code === 'grayMold');
  return [
    Object.keys(rowsP).length === 2
    && r1 && r1.id === 'gm-1' && JSON.stringify(r1.beds) === JSON.stringify([bedA3, bedA4])
    && JSON.stringify(r1.spots) === '["door"]' && r1.level === 'low' && r1.severity === 'few'
    && JSON.stringify(r1.photos) === '["w1","w2","w3"]' && r1.photo === 'w1'
    && r2 && r2.id === 'gm-2' && JSON.stringify(r2.beds) === JSON.stringify([bedA4])
    && JSON.stringify(r2.spots) === '["back"]' && r2.level === undefined && r2.severity === 'patches'
    && r2.photo === undefined && r2.photos === undefined
    && [...pids].sort().join() === 'w1,w2,w3'
    && [...K.photoIds(onlyPhotosBook)].sort().join() === 'w4,w5'
    && gmTasks.length === 2 && threeTasks.length === 1
    && w1 && w1.crop === 'tomato' && w1.varietyId === undefined
    && w2 && w2.crop === 'tomato' && w2.varietyId === bedA4Var
    && sig.seeds.length === 1 && sig.seeds[0].varietyId === bedA4Var && sig.seeds[0].code === 'grayMold',
    { rowsP, gmTasks, threeTasks, w1, w2, seeds: sig.seeds }
  ];
});

check('#1086 checkin crop and variety: shared-variety bed and multi-crop beds never credit a guess', () => {
  let b = K.problem(BARE, A1, JUNE28, { id: 'shared-bed', code: 'bullish', beds: [multiVarBedA[0]], spots: ['middle'], at: atB(9) });
  b = K.problem(b, HB, JUNE28, { id: 'two-crops', code: 'pests', beds: [bedBCuc.bedId, bedBPep.bedId], spots: ['door'], at: atB(9, 10) });
  const fw = FW1086.farmWeek(engWithBook(b), JUNE28);
  const pShared = fw.walks.find(w => w.id === WALK_A_JUN28).problems.find(p => p.id === 'shared-bed');
  const pTwo = fw.walks.find(w => w.id === WALK_B).problems.find(p => p.id === 'two-crops');
  return [
    pShared && pShared.crop === 'tomato' && pShared.varietyId === undefined
    && pTwo && pTwo.crop === undefined && pTwo.varietyId === undefined,
    { pShared, pTwo }
  ];
});

check('#1086 correction keeps id and first photos unless removed, and remove works by id', () => {
  const firstFind = K.problem(BARE, A1, JUNE28, {
    id: 'f-edit', code: 'grayMold', beds: [bedA3], spots: ['door'], level: 'low', severity: 'few',
    photos: ['w1', 'w2'], at: atB(9)
  });
  const edited = K.problem(firstFind, A1, JUNE28, {
    id: 'f-edit', code: 'grayMold', beds: [bedA3, bedA4], spots: ['door', 'back'], level: 'mid', severity: 'patches', at: atB(9, 5)
  });
  const oneRemoved = K.problem(edited, A1, JUNE28, {
    id: 'f-edit', code: 'grayMold', beds: [bedA3], spots: ['door'], photos: ['w2'], at: atB(9, 10)
  });
  const allCleared = K.problem(oneRemoved, A1, JUNE28, {
    id: 'f-edit', code: 'grayMold', beds: [bedA3], spots: ['door'], photos: [], at: atB(9, 15)
  });
  const withTwo = K.problem(firstFind, A1, JUNE28, { id: 'f-other', code: 'leafMold', beds: [bedA4], spots: ['middle'], at: atB(9, 20) });
  const removed = K.remove(withTwo, A1, JUNE28, 'problems', 'f-edit');
  const rEd = edited.walks[WALK_A_JUN28].problems['f-edit'];
  const rOne = oneRemoved.walks[WALK_A_JUN28].problems['f-edit'];
  const rClr = allCleared.walks[WALK_A_JUN28].problems['f-edit'];
  return [
    rEd.id === 'f-edit' && JSON.stringify(rEd.photos) === '["w1","w2"]' && rEd.photo === 'w1'
    && JSON.stringify(rEd.spots) === '["door","back"]' && rEd.level === 'mid'
    && Date.parse(rEd.at) > Date.parse(firstFind.walks[WALK_A_JUN28].problems['f-edit'].at)
    && JSON.stringify(rOne.photos) === '["w2"]' && rOne.photo === 'w2'
    && rClr.photos === undefined && rClr.photo === undefined
    && !removed.walks[WALK_A_JUN28].problems['f-edit'] && !!removed.walks[WALK_A_JUN28].problems['f-other'],
    { rEd, rOne, rClr }
  ];
});

check('#1086 two phones offline adding a find each keep both, and same id keeps the later whole', () => {
  const p1 = K.problem(BARE, A1, JUNE28, {
    id: 'gm-1', code: 'grayMold', beds: [bedA3, bedA4], spots: ['door'], level: 'low', severity: 'few',
    photos: ['w1', 'w2', 'w3'], at: atB(9)
  });
  const p2 = K.problem(BARE, A1, JUNE28, {
    id: 'gm-2', code: 'grayMold', beds: [bedA4], spots: ['back'], severity: 'patches', at: atB(9, 5)
  });
  const p1Later = K.problem(p1, A1, JUNE28, {
    id: 'gm-1', code: 'grayMold', beds: [bedA3], spots: ['middle'], level: 'top', severity: 'widespread',
    photos: ['w1', 'w2'], at: atB(9, 20)
  });
  const p1Earlier = K.problem(p1, A1, JUNE28, {
    id: 'gm-1', code: 'grayMold', beds: [bedA3, bedA4], spots: ['door'], level: 'low', severity: 'patches',
    photos: ['w1'], at: atB(9, 10)
  });
  const bothKept = b => Object.keys(b.walks[WALK_A_JUN28].problems).length === 2
    && JSON.stringify(b.walks[WALK_A_JUN28].problems['gm-1'].photos) === '["w1","w2","w3"]'
    && JSON.stringify(b.walks[WALK_A_JUN28].problems['gm-2'].spots) === '["back"]';
  const laterWhole = b => b.walks[WALK_A_JUN28].problems['gm-1'].level === 'top'
    && JSON.stringify(b.walks[WALK_A_JUN28].problems['gm-1'].photos) === '["w1","w2"]';
  const runs = [bothWays(BARE, p1, p2, bothKept), bothWays(BARE, p1, p2, bothKept, asFile), bothWays(p1, p1Earlier, p1Later, laterWhole)];
  return [runs.every(r => r[0]), runs];
});

check('#1086 old walks without id or new fields open unchanged and refusals use plain sentences', () => {
  const oldWalk = {
    walks: {
      [WALK_A_JUN28]: {
        gardenId: A1, date: JUNE28,
        problems: { [`edema|${bedA3}`]: { code: 'edema', bedId: bedA3, photo: 'old-ph', at: atB(9) } }
      }
    }
  };
  const snap = JSON.stringify(oldWalk);
  const oldShape = [withBook(oldWalk), asFile(oldWalk)].map(p => SH.check(p));
  const oldGuard = guard(withBook(oldWalk));
  const oldFw = FW1086.farmWeek(engWithBook(oldWalk), JUNE28);
  const oldProb = oldFw.walks.find(w => w.id === WALK_A_JUN28).problems[0];
  const oldSeeds = F.sectionSignals(engWithBook(oldWalk), JUNE28, oldFw).seeds;
  const legacyCall = K.problem(BARE, A1, JUNE28, { code: 'drySpot', bedId: bedA3, photo: 'd1', at: atB(9) });
  const legacyRow = legacyCall.walks[WALK_A_JUN28].problems[`drySpot|${bedA3}`];
  return [
    oldShape.every(r => !r.unknown.length && !r.wrong.length) && !oldGuard.length
    && [...K.photoIds(oldWalk)].join() === 'old-ph'
    && K.checkinOf(oldWalk.walks[WALK_A_JUN28]).problems[0].photo === 'old-ph'
    && oldProb && oldProb.varietyId === undefined && oldProb.crop === undefined && oldSeeds.length === 0
    && JSON.stringify(oldWalk) === snap
    && !!legacyRow && legacyRow.id === undefined && legacyRow.photos === undefined
    && refused(() => K.problem(BARE, A1, JUNE28, { id: 'bad', code: 'grayMold', spots: ['corner'] }))
    && refused(() => K.problem(BARE, A1, JUNE28, { id: 'bad', code: 'grayMold', spots: 'door' }))
    && refused(() => K.problem(BARE, A1, JUNE28, { id: 'bad', code: 'grayMold', level: 'bottom' }))
    && refused(() => K.problem(BARE, A1, JUNE28, { id: 'bad', code: 'grayMold', photos: ['p1', 'p2', 'p3', 'p4'] }))
    && refused(() => K.problem(BARE, A1, JUNE28, { id: 'bad', code: 'grayMold', photos: 'p1' }))
    && refused(() => K.problem(BARE, A1, JUNE28, { id: 'bad', code: 'grayMold', photos: ['p1', ''] }))
    && refused(() => K.problem(BARE, A1, JUNE28, { id: 'bad', code: 'grayMold', beds: bedA3 }))
    && refused(() => K.problem(BARE, A1, JUNE28, { id: 'bad', code: 'grayMold', beds: [''] }))
    && refused(() => K.problem(BARE, A1, JUNE28, { id: '   ', code: 'grayMold' })),
    { oldShape, oldGuard, legacyRow }
  ];
});

check('#1086 new find fields fit the plan shape and bad find fields are noted, never held', () => {
  const good = K.problem(BARE, A1, JUNE28, {
    id: 'gm-shape', code: 'grayMold', beds: [bedA3, bedA4], spots: ['door', 'back'], level: 'low', severity: 'few',
    photos: ['w1', 'w2', 'w3'], at: atB(9)
  });
  const shapeRes = [withBook(good), asFile(good)].map(p => SH.check(p));
  const bad = {
    walks: {
      [WALK_A_JUN28]: {
        gardenId: A1, date: JUNE28,
        problems: {
          'gm-bad': { id: 'gm-bad', code: 'grayMold', beds: ['no-such-bed'], spots: ['corner'], level: 'roof', photos: ['p1', 'p2', 'p3', 'p4'], at: atB(9) }
        }
      }
    }
  };
  const notes = guard(asFile(bad));
  const ends = ['gm-bad.beds', 'gm-bad.spots', 'gm-bad.level', 'gm-bad.photos'];
  return [
    shapeRes.every(r => !r.unknown.length && !r.wrong.length) && !guard(withBook(good)).length
    && notes.every(x => x.level === 'note') && ends.every(end => notes.some(x => x.where.endsWith(end))),
    { shapeRes, notes }
  ];
});

// ── #1173: a problem keeps each place as a bed and a spot pair ──
check('#1173 example: thrips on bed 2 back and bed 4 door keeps two places, derives beds without spots, and matches checkinOf crop and variety', () => {
  const b = K.problem(BARE, A1, JUNE28, {
    id: 'th-1', code: 'thrips', severity: 'patches',
    places: [{ bedId: bedA2, spot: 'back' }, { bedId: bedA4, spot: 'door' }, { bedId: bedA2, spot: 'back' }],
    at: atB(9)
  });
  const row = b.walks[WALK_A_JUN28].problems['th-1'];
  const read = K.placesOf(row);
  const fw = FW1086.farmWeek(engWithBook(b), JUNE28);
  const wp = fw.walks.find(w => w.id === WALK_A_JUN28).problems.find(p => p.id === 'th-1');
  const legacySameBeds = K.problem(BARE, A1, JUNE28, { id: 'th-old', code: 'thrips', severity: 'patches', beds: [bedA2, bedA4], spots: ['back', 'door'], at: atB(9) });
  const wpOld = FW1086.farmWeek(engWithBook(legacySameBeds), JUNE28).walks.find(w => w.id === WALK_A_JUN28).problems.find(p => p.id === 'th-old');
  const oneBed = K.problem(BARE, A1, JUNE28, { id: 'th-one', code: 'thrips', places: [{ bedId: bedA4, spot: 'door' }], at: atB(9, 5) });
  const wpOne = FW1086.farmWeek(engWithBook(oneBed), JUNE28).walks.find(w => w.id === WALK_A_JUN28).problems.find(p => p.id === 'th-one');
  const ordered = K.problem(BARE, A1, JUNE28, {
    id: 'th-ord', code: 'thrips',
    places: [{ bedId: bedA4, spot: 'back' }, { bedId: bedA2, spot: 'middle' }, { bedId: bedA4, spot: 'door' }, { bedId: bedA4, spot: 'back' }],
    at: atB(9, 10)
  });
  const ordRow = ordered.walks[WALK_A_JUN28].problems['th-ord'];
  return [
    read.length === 2
    && JSON.stringify(read) === JSON.stringify([{ bedId: bedA2, spot: 'back' }, { bedId: bedA4, spot: 'door' }])
    && JSON.stringify(row.beds) === JSON.stringify([bedA2, bedA4])
    && row.spots === undefined
    && wp && wpOld && wp.crop === wpOld.crop && wp.varietyId === wpOld.varietyId && wp.crop === 'tomato'
    && wpOne && wpOne.crop === 'tomato' && wpOne.varietyId === bedA4Var
    && JSON.stringify(K.placesOf(ordRow)) === JSON.stringify([{ bedId: bedA4, spot: 'door' }, { bedId: bedA4, spot: 'back' }, { bedId: bedA2, spot: 'middle' }])
    && JSON.stringify(ordRow.beds) === JSON.stringify([bedA4, bedA2]),
    { row, read, wp, wpOld, wpOne, ordRow }
  ];
});

check('#1173 placesOf reads older beds-by-spots, beds-only, bedId-only, and empty rows unchanged', () => {
  const crossed = { code: 'thrips', beds: [bedA2, bedA4], spots: ['back', 'door'] };
  const bedsOnly = { code: 'thrips', beds: [bedA2, bedA4] };
  const singleBed = { code: 'edema', bedId: bedA3 };
  const houseWide = { code: 'grayMold' };
  const spotsOnly = { code: 'grayMold', spots: ['door'] };
  return [
    JSON.stringify(K.placesOf(crossed)) === JSON.stringify([
      { bedId: bedA2, spot: 'door' }, { bedId: bedA2, spot: 'back' },
      { bedId: bedA4, spot: 'door' }, { bedId: bedA4, spot: 'back' }
    ])
    && JSON.stringify(K.placesOf(bedsOnly)) === JSON.stringify([{ bedId: bedA2, spot: null }, { bedId: bedA4, spot: null }])
    && JSON.stringify(K.placesOf(singleBed)) === JSON.stringify([{ bedId: bedA3, spot: null }])
    && JSON.stringify(K.placesOf(houseWide)) === '[]'
    && JSON.stringify(K.placesOf(spotsOnly)) === '[]'
    && JSON.stringify(K.placesOf(null)) === '[]',
    { crossed: K.placesOf(crossed), bedsOnly: K.placesOf(bedsOnly), singleBed: K.placesOf(singleBed) }
  ];
});

check('#1173 changing a find keeps its id, photos, day and places, and dry spots and puddles take places while leaks stay one bed and spot', () => {
  const firstFind = K.problem(BARE, A1, JUNE28, {
    id: 'th-edit', code: 'thrips', severity: 'patches',
    places: [{ bedId: bedA2, spot: 'back' }, { bedId: bedA4, spot: 'door' }],
    photos: ['p1', 'p2'], at: atB(9)
  });
  const severityOnly = K.problem(firstFind, A1, JUNE28, {
    id: 'th-edit', code: 'thrips', severity: 'widespread', at: atB(9, 5)
  });
  const addedPlace = K.problem(severityOnly, A1, JUNE28, {
    id: 'th-edit', code: 'thrips', severity: 'widespread',
    places: [{ bedId: bedA2, spot: 'back' }, { bedId: bedA4, spot: 'door' }, { bedId: bedA4, spot: 'back' }],
    at: atB(9, 10)
  });
  const rSev = severityOnly.walks[WALK_A_JUN28].problems['th-edit'];
  const rAdd = addedPlace.walks[WALK_A_JUN28].problems['th-edit'];
  const dry = K.problem(BARE, A1, JUNE28, { id: 'ds-1', code: 'drySpot', places: [{ bedId: bedA2, spot: 'door' }, { bedId: bedA3, spot: 'back' }], at: atB(9) });
  const pud = K.problem(dry, A1, JUNE28, { id: 'pd-1', code: 'puddle', places: [{ bedId: bedA4, spot: 'middle' }], at: atB(9, 2) });
  const legacyBedOnly = K.problem(BARE, A1, JUNE28, { id: 'ed-1', code: 'edema', bedId: bedA3, severity: 'patches', at: atB(9) });
  const legacyBedOnlyEdited = K.problem(legacyBedOnly, A1, JUNE28, { id: 'ed-1', code: 'edema', severity: 'widespread', at: atB(9, 5) });
  const legacyBedSpot = K.problem(BARE, A1, JUNE28, { id: 'ed-2', code: 'edema', bedId: bedA3, spots: ['door'], severity: 'patches', at: atB(9) });
  const legacyBedSpotEdited = K.problem(legacyBedSpot, A1, JUNE28, { id: 'ed-2', code: 'edema', severity: 'widespread', at: atB(9, 5) });
  return [
    rSev.id === 'th-edit' && severityOnly.walks[WALK_A_JUN28].date === JUNE28
    && JSON.stringify(rSev.photos) === '["p1","p2"]' && rSev.photo === 'p1'
    && JSON.stringify(K.placesOf(rSev)) === JSON.stringify([{ bedId: bedA2, spot: 'back' }, { bedId: bedA4, spot: 'door' }])
    && JSON.stringify(rSev.beds) === JSON.stringify([bedA2, bedA4]) && rSev.spots === undefined
    && rAdd.id === 'th-edit' && addedPlace.walks[WALK_A_JUN28].date === JUNE28
    && JSON.stringify(rAdd.photos) === '["p1","p2"]' && K.placesOf(rAdd).length === 3 && rAdd.spots === undefined
    && K.placesOf(pud.walks[WALK_A_JUN28].problems['ds-1']).length === 2
    && K.placesOf(pud.walks[WALK_A_JUN28].problems['pd-1']).length === 1
    && JSON.stringify(K.placesOf(legacyBedOnlyEdited.walks[WALK_A_JUN28].problems['ed-1'])) === JSON.stringify(K.placesOf(legacyBedOnly.walks[WALK_A_JUN28].problems['ed-1']))
    && legacyBedOnlyEdited.walks[WALK_A_JUN28].problems['ed-1'].bedId === bedA3
    && JSON.stringify(K.placesOf(legacyBedSpotEdited.walks[WALK_A_JUN28].problems['ed-2'])) === JSON.stringify(K.placesOf(legacyBedSpot.walks[WALK_A_JUN28].problems['ed-2']))
    && legacyBedSpotEdited.walks[WALK_A_JUN28].problems['ed-2'].bedId === bedA3
    && refused(() => K.leak(drip, A1, DAY, { id: 'lk-pl', result: 'found', zoneId: 'east', places: [{ bedId: dripBed, spot: 'middle' }], kind: 'tape', at: at(13) })),
    { rSev, rAdd, ed1: legacyBedOnlyEdited.walks[WALK_A_JUN28].problems['ed-1'], ed2: legacyBedSpotEdited.walks[WALK_A_JUN28].problems['ed-2'] }
  ];
});

check('#1173 refuses places mixed with beds or spots, empty places, or invalid place entries, and two phones adding finds keep both', () => {
  const p1 = K.problem(BARE, A1, JUNE28, { id: 'ph-1', code: 'thrips', places: [{ bedId: bedA2, spot: 'back' }], at: atB(9) });
  const p2 = K.problem(BARE, A1, JUNE28, { id: 'ph-2', code: 'aphids', places: [{ bedId: bedA4, spot: 'door' }], at: atB(9, 5) });
  const merged = [bothWays(BARE, p1, p2, b => K.placesOf(b.walks[WALK_A_JUN28].problems['ph-1']).length === 1 && K.placesOf(b.walks[WALK_A_JUN28].problems['ph-2']).length === 1),
    bothWays(BARE, p1, p2, b => Object.keys(b.walks[WALK_A_JUN28].problems).length === 2, asFile)];
  return [
    merged.every(r => r[0])
    && refused(() => K.problem(BARE, A1, JUNE28, { id: 'bad', code: 'thrips', places: [{ bedId: bedA2, spot: 'back' }], beds: [bedA2] }))
    && refused(() => K.problem(BARE, A1, JUNE28, { id: 'bad', code: 'thrips', places: [{ bedId: bedA2, spot: 'back' }], spots: ['back'] }))
    && refused(() => K.problem(BARE, A1, JUNE28, { id: 'bad', code: 'thrips', places: [] }))
    && refused(() => K.problem(BARE, A1, JUNE28, { id: 'bad', code: 'thrips', places: 'bed2' }))
    && refused(() => K.problem(BARE, A1, JUNE28, { id: 'bad', code: 'thrips', places: [null] }))
    && refused(() => K.problem(BARE, A1, JUNE28, { id: 'bad', code: 'thrips', places: [{ bedId: '', spot: 'door' }] }))
    && refused(() => K.problem(BARE, A1, JUNE28, { id: 'bad', code: 'thrips', places: [{ bedId: bedA2, spot: 'corner' }] })),
    { merged }
  ];
});

check('#1173 places fit the plan shape and bad places are noted by the plan guard, never held', () => {
  const good = K.problem(BARE, A1, JUNE28, {
    id: 'pl-ok', code: 'thrips', severity: 'patches',
    places: [{ bedId: bedA2, spot: 'back' }, { bedId: bedA4, spot: 'door' }], at: atB(9)
  });
  const shapeRes = [withBook(good), asFile(good)].map(p => SH.check(p));
  const badBed = { walks: { [WALK_A_JUN28]: { gardenId: A1, date: JUNE28, problems: { 'pl-bed': { id: 'pl-bed', code: 'thrips', places: [{ bedId: 'no-such-bed', spot: 'door' }], at: atB(9) } } } } };
  const badSpot = { walks: { [WALK_A_JUN28]: { gardenId: A1, date: JUNE28, problems: { 'pl-spot': { id: 'pl-spot', code: 'thrips', places: [{ bedId: bedA2, spot: 'roof' }], at: atB(9) } } } } };
  const nBed = guard(asFile(badBed));
  const nSpot = guard(asFile(badSpot));
  return [
    shapeRes.every(r => !r.unknown.length && !r.wrong.length) && !guard(withBook(good)).length
    && nBed.length === 1 && nBed[0].level === 'note' && nBed[0].where.endsWith('pl-bed.places')
    && nSpot.length === 1 && nSpot[0].level === 'note' && nSpot[0].where.endsWith('pl-spot.places'),
    { shapeRes, nBed, nSpot }
  ];
});

// ── #1444: a find keeps the stretch of bed that was marked ──
const findOf = (b, id) => b.walks[WALK_A_JUN28].problems[id];
const markOf = (places, id = 'st') => findOf(K.problem(BARE, A1, JUNE28, { id, code: 'thrips', severity: 'few', places, at: atB(9) }), id);
const like = (a, b) => JSON.stringify(a) === JSON.stringify(b);
check('#1444 example: 10 to 35 feet of a 100 foot bed comes back as 10 to 35 feet and still reads as north', () => {
  const row = markOf([{ bedId: bedA2, from: 0.35, to: 0.1 }]);   // slid from the south end up
  return [
    like(K.marksOf(row), [{ bedId: bedA2, from: 0.1, to: 0.35 }]) && like(K.placesOf(row), [{ bedId: bedA2, spot: 'back' }]) && like(row.beds, [bedA2]),
    { row, marks: K.marksOf(row) }
  ];
});

check('#1444 a stretch counts in a third once it is two rows into it, and always in the one that holds most of it', () => {
  const cases = [[0, 1, 'back middle door'], [0.1, 0.5, 'back middle'], [0.3, 0.7, 'middle'], [0.3, 0.36, 'back'], [0.32, 0.36, 'middle'], [0.45, 0.45, 'middle'], [0, 0, 'back'], [1, 1, 'door']];
  const read = cases.map(([from, to]) => K.spotsAlong(from, to).join(' '));
  return [cases.every(([, , words], i) => words === read[i]), read];
});

check('#1444 several stretches, a third with no pair and an older walk each come back as they were marked', () => {
  const mixed = markOf([{ bedId: bedA4, spot: 'door' }, { bedId: bedA2, from: 0.7, to: 0.8 }, { bedId: bedA2, from: 0.1, to: 0.5 }, { bedId: bedA2, from: 0.12, to: 0.2 }, { bedId: bedA2, spot: 'back' }]);
  const halfRead = { places: [{ bedId: bedA2, spot: 'door', from: 'x', to: 0.9 }, { bedId: bedA3, spot: 'back', from: 0.2 }, { bedId: bedA4, spot: 'middle', from: 0.4, to: 1.4 }] };
  return [
    like(K.marksOf(mixed).filter(x => x.bedId === bedA2).toSorted((a, b) => (a.from ?? -1) - (b.from ?? -1)), [{ bedId: bedA2, spot: 'back' }, { bedId: bedA2, from: 0.1, to: 0.5 }, { bedId: bedA2, from: 0.12, to: 0.2 }, { bedId: bedA2, from: 0.7, to: 0.8 }])
    && like(K.marksOf(mixed).filter(x => x.bedId === bedA4), [{ bedId: bedA4, spot: 'door' }])
    && like(K.placesOf(mixed).filter(x => x.bedId === bedA2).map(x => x.spot), ['door', 'middle', 'back'])
    && [{ places: [{ bedId: bedA2, spot: 'back' }, { bedId: bedA4, spot: 'door' }] }, { beds: [bedA2], spots: ['door'] }, { bedId: bedA3 }, {}].every(old => like(K.marksOf(old), K.placesOf(old)))
    && like(K.marksOf(halfRead), [{ bedId: bedA2, spot: 'door' }, { bedId: bedA3, spot: 'back' }, { bedId: bedA4, spot: 'middle' }]),
    { mixed, marks: K.marksOf(mixed), half: K.marksOf(halfRead) }
  ];
});

check('#1444 the stretch stays when the find is changed or named, and through a save and two phones, whichever synced first', () => {
  const start = K.problem(BARE, A1, JUNE28, { id: 'st', code: 'unknown', severity: 'few', places: [{ bedId: bedA2, from: 0.1, to: 0.5 }], photos: ['p1'], at: atB(9) });
  const worse = K.problem(start, A1, JUNE28, { id: 'st', code: 'unknown', severity: 'widespread', at: atB(9, 5) });
  const named = K.name(start, A1, JUNE28, 'st', { code: 'thrips', at: atB(9, 10) });
  const moved = K.problem(start, A1, JUNE28, { id: 'st', code: 'unknown', severity: 'few', places: [{ bedId: bedA3, from: 0.6, to: 0.72 }], at: atB(9, 7) });
  const kept = (b, bedId, from, to) => like(K.marksOf(findOf(b, 'st')), [{ bedId, from, to }]);
  const shape = [withBook(start), asFile(start)].map(p => SH.check(p));
  return [
    kept(worse, bedA2, 0.1, 0.5) && kept(named, bedA2, 0.1, 0.5) && kept(JSON.parse(JSON.stringify(start)), bedA2, 0.1, 0.5)
    && [withBook, asFile].every(form => bothWays(start, moved, named, b => kept(b, bedA3, 0.6, 0.72) && findOf(b, 'st').code === 'thrips', form)[0])
    && shape.every(r => !r.unknown.length && !r.wrong.length) && !guard(withBook(start)).length,
    { worse: findOf(worse, 'st'), named: findOf(named, 'st'), shape }
  ];
});

check('#1444 refuses a stretch off the end of the bed, or with one end', () => {
  const bad = [{ from: -0.1, to: 0.2 }, { from: 0.2, to: 1.1 }, { from: 0.2 }, { to: 0.2 }, { from: 'north', to: 0.2 }, { from: NaN, to: 0.2 }];
  return [bad.every(pair => refused(() => markOf([{ bedId: bedA2, ...pair }]))), bad];
});

// ── #1089: last Monday's problems come back and keep gone, better, same or worse ──
check('#1089 example: June 21 leaf mold answered Better June 28 and Gone July 5 closes by July 12, while Same keeps it open', () => {
  const jun21 = '2027-06-21';
  const jul05 = '2027-07-05';
  const jul12 = '2027-07-12';
  const wk21 = `${A1}|${jun21}`;
  let b = K.problem(BARE, A1, jun21, { id: 'lm-1', code: 'leafMold', places: [{ bedId: bedA3, spot: 'middle' }], severity: 'few', at: `${jun21}T09:00:00.000Z` });
  const snap21 = JSON.stringify(b.walks[wk21]);
  const open21 = K.openFinds(b, A1, jun21);
  const open28 = K.openFinds(b, A1, JUNE28);
  b = K.answer(b, A1, JUNE28, { walk: wk21, find: 'lm-1', answer: 'better', at: atB(9) });
  const open05 = K.openFinds(b, A1, jul05);
  const withGone = K.answer(b, A1, jul05, { walk: wk21, find: 'lm-1', answer: 'gone', at: `${jul05}T09:00:00.000Z` });
  const open12Gone = K.openFinds(withGone, A1, jul12);
  const jul05Walk = K.plant(b, A1, jul05, { plantingId: P1, headScale: 0, at: `${jul05}T08:55:00.000Z` });
  const withSame = K.answer(jul05Walk, A1, jul05, { walk: wk21, find: 'lm-1', answer: 'same', at: `${jul05}T09:00:00.000Z` });
  const open12Same = K.openFinds(withSame, A1, jul12);
  const fwBefore = JSON.stringify(FW1086.farmWeek(engWithBook(jul05Walk), jul05).weeks[A1]);
  const fwAfter = JSON.stringify(FW1086.farmWeek(engWithBook(withSame), jul05).weeks[A1]);
  return [
    K.GONE_TO_CLOSE === 1
    && open21.length === 0
    && open28.length === 1 && open28[0].walk === wk21 && open28[0].find === 'lm-1' && open28[0].code === 'leafMold'
    && JSON.stringify(open28[0].places) === JSON.stringify([{ bedId: bedA3, spot: 'middle' }])
    && open28[0].lastAnswer === null && open28[0].lastDay === null
    && JSON.stringify(b.walks[wk21]) === snap21
    && open05.length === 1 && open05[0].lastAnswer === 'better' && open05[0].lastDay === JUNE28
    && open12Gone.length === 0
    && open12Same.length === 1 && open12Same[0].lastAnswer === 'same' && open12Same[0].lastDay === jul05
    && fwBefore === fwAfter && K.checkinOf(withSame.walks[`${A1}|${jul05}`]).answers === undefined,
    { open28, open05, open12Gone, open12Same }
  ];
});

check('#1089 asks pests, diseases, wilt, unknown and feeding signs again, skips fruit scars/splits and drip observations, handles older keyless rows and removed finds', () => {
  const jun14 = '2027-06-14';
  const jun21 = '2027-06-21';
  const wk21 = `${A1}|${jun21}`;
  let b = K.problem(BARE, A1, jun14, { id: 'f-thrips', code: 'thrips', places: [{ bedId: bedA2, spot: 'door' }], at: `${jun14}T09:00:00.000Z` });
  b = K.problem(b, A1, jun21, { id: 'f-wilt', code: 'wilt', places: [{ bedId: bedA2, spot: 'middle' }], at: `${jun21}T09:00:00.000Z` });
  b = K.problem(b, A1, jun21, { id: 'f-unk', code: 'unknown', places: [{ bedId: bedA3, spot: 'door' }], at: `${jun21}T09:01:00.000Z` });
  b = K.problem(b, A1, jun21, { id: 'f-k', code: 'kDef', places: [{ bedId: bedA3, spot: 'back' }], at: `${jun21}T09:02:00.000Z` });
  b = K.problem(b, A1, jun21, { id: 'f-pale', code: 'paleTop', places: [{ bedId: bedA4, spot: 'door' }], at: `${jun21}T09:03:00.000Z` });
  b = K.problem(b, A1, jun21, { code: 'leafMold', bedId: bedA4, at: `${jun21}T09:04:00.000Z` });
  for (const skip of ['cracking', 'catface', 'zipper', 'edema', 'blossomEndRot', 'drySpot', 'puddle']) {
    b = K.problem(b, A1, jun21, { id: 'skip-' + skip, code: skip, places: [{ bedId: bedA2, spot: 'back' }], at: `${jun21}T09:10:00.000Z` });
  }
  const open = K.openFinds(b, A1, JUNE28);
  const oldKey = `leafMold|${bedA4}`;
  const answeredOld = K.answer(b, A1, JUNE28, { walk: wk21, find: oldKey, answer: 'gone', at: atB(9) });
  const afterRemove = K.remove(b, A1, jun14, 'problems', 'f-thrips');
  return [
    open.map(x => x.find).join() === ['f-thrips', 'f-wilt', 'f-unk', 'f-k', 'f-pale', oldKey].join()
    && open[0].date === jun14 && open[1].date === jun21
    && JSON.stringify(open.find(x => x.find === oldKey).places) === JSON.stringify([{ bedId: bedA4, spot: null }])
    && !K.openFinds(answeredOld, A1, '2027-07-05').some(x => x.find === oldKey)
    && !K.openFinds(afterRemove, A1, JUNE28).some(x => x.find === 'f-thrips')
    && refused(() => K.answer(b, A1, JUNE28, { walk: wk21, find: 'no-such', answer: 'same' }))
    && refused(() => K.answer(b, A1, '2027-06-20', { walk: wk21, find: 'f-wilt', answer: 'same' }))
    && refused(() => K.answer(b, HB, JUNE28, { walk: wk21, find: 'f-wilt', answer: 'same' }))
    && refused(() => K.answer(b, A1, JUNE28, { walk: wk21, find: 'f-wilt', answer: 'maybe' })),
    { open: open.map(x => [x.date, x.find, x.code]) }
  ];
});

check('#1089 two phones answering two finds keep both, same find keeps the later, lost answer fails verify, and shape/guard hold', () => {
  const jun21 = '2027-06-21';
  const wk21 = `${A1}|${jun21}`;
  let start = K.problem(BARE, A1, jun21, { id: 'f1', code: 'leafMold', places: [{ bedId: bedA2, spot: 'door' }], at: `${jun21}T09:00:00.000Z` });
  start = K.problem(start, A1, jun21, { id: 'f2', code: 'thrips', places: [{ bedId: bedA3, spot: 'back' }], at: `${jun21}T09:05:00.000Z` });
  const p1 = K.answer(start, A1, JUNE28, { walk: wk21, find: 'f1', answer: 'better', at: atB(9) });
  const p2 = K.answer(start, A1, JUNE28, { walk: wk21, find: 'f2', answer: 'worse', at: atB(9, 5) });
  const p1Late = K.answer(start, A1, JUNE28, { walk: wk21, find: 'f1', answer: 'gone', at: atB(9, 20) });
  const twoFinds = [
    bothWays(start, p1, p2, b => Object.keys(b.walks[WALK_A_JUN28].answers).length === 2),
    bothWays(start, p1, p2, b => Object.keys(b.walks[WALK_A_JUN28].answers).length === 2, asFile)
  ];
  const sameFind = bothWays(start, p1, p1Late, b => b.walks[WALK_A_JUN28].answers[`${wk21}|f1`].answer === 'gone');
  const jul05 = '2027-07-05';
  const jul12 = '2027-07-12';
  const jul19 = '2027-07-19';
  const pGone = K.answer(start, A1, jul05, { walk: wk21, find: 'f1', answer: 'gone', at: `${jul05}T09:00:00.000Z` });
  const pWorse = K.answer(start, A1, jul12, { walk: wk21, find: 'f1', answer: 'worse', at: `${jul12}T09:00:00.000Z` });
  const laterWorseStaysOpen = bothWays(start, pGone, pWorse, b => {
    const open = K.openFinds(b, A1, jul19);
    const hit = open.find(x => x.find === 'f1');
    return Boolean(hit && hit.lastAnswer === 'worse' && hit.lastDay === jul12);
  });
  const lost = M.verify(withBook(start), withBook(p1), withBook(start), withBook(start), { items: [] });
  const shapeRes = [withBook(p1), asFile(p1)].map(p => SH.check(p));
  const badAns = {
    walks: {
      [WALK_A_JUN28]: {
        gardenId: A1, date: JUNE28,
        answers: {
          bad: { walk: `${A1}|2027-07-05`, find: '', answer: 'ok', at: atB(9) }
        }
      }
    }
  };
  const notes = guard(asFile(badAns));
  const ends = ['bad.walk', 'bad.find', 'bad.answer'];
  return [
    twoFinds.every(r => r[0]) && sameFind[0] && laterWorseStaysOpen[0] && /answers/.test(lost)
    && shapeRes.every(r => !r.unknown.length && !r.wrong.length) && !guard(withBook(p1)).length
    && notes.every(x => x.level === 'note') && ends.every(end => notes.some(x => x.where.endsWith(end))),
    { twoFinds, sameFind, laterWorseStaysOpen, lost, shapeRes, notes }
  ];
});

// ── #1090: Scout suggestions beside grower naming, and naming an unknown later ──
check('#1090 example: unknown on bed 2 with three photos gets Scout guesses without changing the week, then June 29 confirms Bacterial speck or keeps unknown', () => {
  const jun29 = '2027-06-29';
  const jul05 = '2027-07-05';
  const jul12 = '2027-07-12';
  let b = K.plant(BARE, A1, JUNE28, { plantingId: P1, headScale: 0, at: atB(8, 55) });
  b = K.problem(b, A1, JUNE28, {
    id: 'unk-1', code: 'unknown', places: [{ bedId: bedA2, spot: 'door' }],
    severity: 'few', photos: ['u1', 'u2', 'u3'], at: atB(9)
  });
  const weekBefore = JSON.stringify(FW1086.farmWeek(engWithBook(b), JUNE28));
  const waiting = K.suggest(b, A1, JUNE28, { find: 'unk-1', state: 'waiting', askedAt: atB(9, 1), at: atB(9, 1) });
  const answered = K.suggest(waiting, A1, JUNE28, {
    find: 'unk-1', state: 'answered',
    names: [
      { code: 'bacterial', likely: 'most likely', why: 'Small dark spots with yellow halos.' },
      { code: 'septoria', likely: 'less likely', why: 'No gray centres seen.' },
      { code: 'earlyBlight', likely: 'unlikely', why: 'No target rings.' }
    ],
    check: 'Look at a green fruit nearby to tell speck from spot.',
    answeredAt: atB(9, 5), at: atB(9, 5)
  });
  const weekWithGuess = JSON.stringify(FW1086.farmWeek(engWithBook(answered), JUNE28));
  const chkWithGuess = K.checkinOf(answered.walks[WALK_A_JUN28]);
  const refined = K.suggest(answered, A1, JUNE28, {
    find: 'unk-1', state: 'answered',
    names: [
      { code: 'bactSpeck', likely: 'most likely', why: 'Flat specks on green fruit.' },
      { code: 'septoria', likely: 'less likely', why: 'No gray centres seen.' },
      { code: 'earlyBlight', likely: 'unlikely', why: 'No target rings.' }
    ],
    answeredAt: `${jun29}T08:00:00.000Z`, at: `${jun29}T08:00:00.000Z`
  });
  const named = K.name(refined, A1, jun29, 'unk-1', { code: 'bactSpeck', by: 'scout', at: `${jun29}T10:00:00.000Z` });
  const namedRow = named.walks[WALK_A_JUN28].problems['unk-1'];
  const editedAfterName = K.problem(named, A1, JUNE28, { id: 'unk-1', code: 'bactSpeck', severity: 'patches', at: `${jun29}T11:00:00.000Z` });
  const kept = K.name(answered, A1, jun29, 'unk-1', { keptUnknown: true, at: `${jun29}T10:00:00.000Z` });
  const keptRow = kept.walks[WALK_A_JUN28].problems['unk-1'];
  let withWeeks = A.intendWeek(answered, A1, JUNE28, { mode: 'follow', lean: 0, state: { lean: 0 }, at: atB(12) });
  withWeeks = A.intendWeek(withWeeks, A1, jul05, { mode: 'follow', lean: 0, state: { lean: 0 }, at: `${jul05}T12:00:00.000Z` });
  const weeksSnap = JSON.stringify(withWeeks.weeks);
  const jul05Before = JSON.stringify(FW1086.farmWeek(engWithBook(withWeeks), jul05).weeks[A1]);
  const namedLater = K.name(withWeeks, A1, jul12, 'unk-1', { code: 'bactSpeck', by: 'grower', at: `${jul12}T09:00:00.000Z` });
  const jul05After = JSON.stringify(FW1086.farmWeek(engWithBook(namedLater), jul05).weeks[A1]);
  return [
    weekBefore === weekWithGuess
    && !('suggestions' in chkWithGuess)
    && FW1086.farmWeek(engWithBook(answered), JUNE28).weeks[A1].problems.tasks.length === 0
    && Object.keys(named.walks).length === 1
    && Object.keys(named.walks[WALK_A_JUN28].problems).length === 1
    && namedRow.code === 'bactSpeck' && namedRow.namedBy === 'scout' && namedRow.namedAt === `${jun29}T10:00:00.000Z`
    && JSON.stringify(namedRow.photos) === '["u1","u2","u3"]' && JSON.stringify(K.placesOf(namedRow)) === JSON.stringify([{ bedId: bedA2, spot: 'door' }])
    && editedAfterName.walks[WALK_A_JUN28].problems['unk-1'].namedBy === 'scout'
    && keptRow.code === 'unknown' && keptRow.keptUnknown === true && keptRow.namedBy === 'grower'
    && JSON.stringify(keptRow.photos) === '["u1","u2","u3"]'
    && refused(() => K.suggest(kept, A1, JUNE28, { find: 'unk-1', state: 'waiting', at: `${jun29}T12:00:00.000Z` }))
    && JSON.stringify(namedLater.weeks) === weeksSnap && jul05Before === jul05After,
    { namedRow, keptRow, sug: answered.walks[WALK_A_JUN28].suggestions['unk-1'] }
  ];
});

check('#1090 refusals: bad codes, over three names, non-unknown finds, unconfirmed scout names, and naming before find day', () => {
  let b = K.problem(BARE, A1, JUNE28, { id: 'unk-r', code: 'unknown', places: [{ bedId: bedA2, spot: 'door' }], at: atB(9) });
  b = K.problem(b, A1, JUNE28, { id: 'kn-r', code: 'leafMold', places: [{ bedId: bedA3, spot: 'middle' }], at: atB(9, 1) });
  const waiting = K.suggest(b, A1, JUNE28, { find: 'unk-r', state: 'waiting', at: atB(9, 2) });
  const answered = K.suggest(waiting, A1, JUNE28, {
    find: 'unk-r', state: 'answered',
    names: [{ code: 'septoria', likely: 'most likely', why: 'Spots.' }], at: atB(9, 5)
  });
  return [
    refused(() => K.suggest(b, A1, JUNE28, { find: 'kn-r', state: 'waiting' }))
    && refused(() => K.suggest(b, A1, JUNE28, { find: 'no-such', state: 'waiting' }))
    && refused(() => K.suggest(b, A1, JUNE28, { find: 'unk-r', state: 'answered', names: [{ code: 'rust', likely: 'most likely', why: '' }] }))
    && refused(() => K.suggest(b, A1, JUNE28, { find: 'unk-r', state: 'answered', names: [{ code: 'unknown', likely: 'most likely', why: '' }] }))
    && refused(() => K.suggest(b, A1, JUNE28, {
      find: 'unk-r', state: 'answered',
      names: [{ code: 'septoria' }, { code: 'earlyBlight' }, { code: 'leafMold' }, { code: 'grayMold' }]
    }))
    && refused(() => K.name(waiting, A1, JUNE28, 'unk-r', { code: 'septoria', by: 'scout' }))
    && refused(() => K.name(answered, A1, JUNE28, 'unk-r', { code: 'leafMold', by: 'scout' }))
    && refused(() => K.name(answered, A1, '2027-06-27', 'unk-r', { code: 'septoria', by: 'grower' }))
    && refused(() => K.name(answered, A1, JUNE28, 'unk-r', { code: 'rust', by: 'grower' })),
    { answered: answered.walks[WALK_A_JUN28].suggestions }
  ];
});

check('#1090 two devices: grower naming on one while Scout answers on the other keeps both, lost suggestion fails verify, and shape/guard hold', () => {
  const start = K.problem(BARE, A1, JUNE28, {
    id: 'unk-m', code: 'unknown', places: [{ bedId: bedA2, spot: 'door' }], photos: ['p1'], at: atB(9)
  });
  const laptop = K.name(start, A1, '2027-06-29', 'unk-m', { code: 'septoria', by: 'grower', at: '2027-06-29T10:00:00.000Z' });
  const phone = K.suggest(start, A1, '2027-06-29', {
    find: 'unk-m', state: 'answered',
    names: [{ code: 'earlyBlight', likely: 'most likely', why: 'Rings.' }],
    check: 'Check with a lens.', answeredAt: '2027-06-29T11:00:00.000Z', at: '2027-06-29T11:00:00.000Z'
  });
  const keepBoth = b => b.walks[WALK_A_JUN28].problems['unk-m'].code === 'septoria'
    && b.walks[WALK_A_JUN28].problems['unk-m'].namedBy === 'grower'
    && b.walks[WALK_A_JUN28].suggestions['unk-m'].state === 'answered'
    && b.walks[WALK_A_JUN28].suggestions['unk-m'].names[0].code === 'earlyBlight';
  const merged = [bothWays(start, laptop, phone, keepBoth), bothWays(start, laptop, phone, keepBoth, asFile)];
  const lost = M.verify(withBook(start), withBook(phone), withBook(start), withBook(start), { items: [] });
  const laterNamed = K.name(phone, A1, '2027-07-12', 'unk-m', { code: 'earlyBlight', by: 'scout', at: '2027-07-12T09:00:00.000Z' });
  const shapeRes = [withBook(laterNamed), asFile(laterNamed)].map(p => SH.check(p));
  const bad = {
    walks: {
      [WALK_A_JUN28]: {
        gardenId: A1, date: JUNE28,
        problems: {
          'p-bad': { id: 'p-bad', code: 'septoria', namedBy: 'ai', namedAt: 'noon', keptUnknown: 'yes', at: atB(9) }
        },
        suggestions: {
          's-bad': { find: '', state: 'done', askedAt: 'bad', answeredAt: 'bad', names: [{ code: 'septoria' }, { code: 'leafMold' }, { code: 'grayMold' }, { code: 'earlyBlight' }], at: atB(9) }
        }
      }
    }
  };
  const notes = guard(asFile(bad));
  const ends = ['p-bad.namedBy', 'p-bad.namedAt', 'p-bad.keptUnknown', 's-bad.find', 's-bad.state', 's-bad.askedAt', 's-bad.answeredAt', 's-bad.names'];
  return [
    merged.every(r => r[0]) && /suggestions/.test(lost)
    && shapeRes.every(r => !r.unknown.length && !r.wrong.length) && !guard(withBook(laterNamed)).length
    && notes.every(x => x.level === 'note') && ends.every(end => notes.some(x => x.where.endsWith(end))),
    { merged, lost, shapeRes, guardOk: guard(withBook(laterNamed)), notes }
  ];
});

check('#1090 two devices: offline edit never erases grower name or keep-unknown in either time order, and answered Scout guesses stand over later failed or waiting', () => {
  const start = K.problem(BARE, A1, JUNE28, {
    id: 'unk-sync', code: 'unknown', places: [{ bedId: bedA2, spot: 'door' }], severity: 'few', photos: ['p1'], at: atB(9)
  });
  // Finding 1 order A: laptop names at 10:00, phone edits severity & adds photo later at 11:00.
  const laptopName = K.name(start, A1, '2027-06-29', 'unk-sync', { code: 'septoria', by: 'grower', at: '2027-06-29T10:00:00.000Z' });
  const phoneLater = K.problem(start, A1, JUNE28, {
    id: 'unk-sync', code: 'unknown', places: [{ bedId: bedA2, spot: 'door' }], severity: 'patches', photos: ['p1', 'p2'], at: '2027-06-29T11:00:00.000Z'
  });
  // Finding 1 order B: phone edits severity & adds photo earlier at 09:30, laptop names later at 10:00.
  const phoneEarlier = K.problem(start, A1, JUNE28, {
    id: 'unk-sync', code: 'unknown', places: [{ bedId: bedA2, spot: 'door' }], severity: 'patches', photos: ['p1', 'p2'], at: '2027-06-29T09:30:00.000Z'
  });
  const keepNameAndEdit = b => {
    const r = b.walks[WALK_A_JUN28].problems['unk-sync'];
    return r.code === 'septoria' && r.namedBy === 'grower' && r.namedAt === '2027-06-29T10:00:00.000Z'
      && r.severity === 'patches' && Array.isArray(r.photos) && r.photos.length === 2 && r.photos[1] === 'p2';
  };
  const orderA = [bothWays(start, laptopName, phoneLater, keepNameAndEdit), bothWays(start, laptopName, phoneLater, keepNameAndEdit, asFile)];
  const orderB = [bothWays(start, laptopName, phoneEarlier, keepNameAndEdit), bothWays(start, laptopName, phoneEarlier, keepNameAndEdit, asFile)];
  // Keep it unknown also stands alongside a later offline edit.
  const laptopKeep = K.name(start, A1, '2027-06-29', 'unk-sync', { keptUnknown: true, at: '2027-06-29T10:00:00.000Z' });
  const keepUnknownAndEdit = b => {
    const r = b.walks[WALK_A_JUN28].problems['unk-sync'];
    return r.code === 'unknown' && r.keptUnknown === true && r.namedBy === 'grower' && r.severity === 'patches';
  };
  const orderKeep = bothWays(start, laptopKeep, phoneLater, keepUnknownAndEdit);

  // Finding 2: answered Scout guesses stand over a later failed or waiting on another device, and on the same device.
  const sugStart = K.suggest(start, A1, JUNE28, { find: 'unk-sync', state: 'waiting', at: atB(9, 1) });
  const answeredA = K.suggest(sugStart, A1, JUNE28, {
    find: 'unk-sync', state: 'answered',
    names: [{ code: 'bactSpeck', likely: 'most likely', why: 'Dark specks.' }, { code: 'septoria', likely: 'less likely', why: 'Spots.' }],
    check: 'Check green fruit.', at: atB(9, 5)
  });
  const failedB = K.suggest(sugStart, A1, JUNE28, { find: 'unk-sync', state: 'failed', at: atB(9, 6) });
  const waitingB = K.suggest(sugStart, A1, JUNE28, { find: 'unk-sync', state: 'waiting', at: atB(9, 7) });
  const keepAnswer = b => {
    const s = b.walks[WALK_A_JUN28].suggestions['unk-sync'];
    if (!s || s.state !== 'answered' || !Array.isArray(s.names) || s.names[0].code !== 'bactSpeck' || s.check !== 'Check green fruit.') {
      return false;
    }
    const confirmed = K.name(b, A1, '2027-06-29', 'unk-sync', { code: 'bactSpeck', by: 'scout', at: '2027-06-29T10:00:00.000Z' });
    return confirmed.walks[WALK_A_JUN28].problems['unk-sync'].code === 'bactSpeck';
  };
  const ansVsFailed = [bothWays(sugStart, answeredA, failedB, keepAnswer), bothWays(sugStart, answeredA, failedB, keepAnswer, asFile)];
  const ansVsWaiting = bothWays(sugStart, answeredA, waitingB, keepAnswer);
  // Two answered rows still take the later one.
  const answeredLater = K.suggest(sugStart, A1, JUNE28, {
    find: 'unk-sync', state: 'answered',
    names: [{ code: 'septoria', likely: 'most likely', why: 'Gray centres.' }], at: atB(9, 8)
  });
  const laterAnswerWins = bothWays(sugStart, answeredA, answeredLater, b => b.walks[WALK_A_JUN28].suggestions['unk-sync'].names[0].code === 'septoria');
  // Single-device failed or waiting retry after an answer keeps the answer intact.
  const retryFailed = K.suggest(answeredA, A1, JUNE28, { find: 'unk-sync', state: 'failed', at: atB(9, 9) });
  const retryWaiting = K.suggest(answeredA, A1, JUNE28, { find: 'unk-sync', state: 'waiting', at: atB(9, 10) });

  // name() / keepUnknown against problem() code change in both time orders + no-base conflict.
  const phoneLaterCode = K.problem(start, A1, JUNE28, {
    id: 'unk-sync', code: 'leafMold', places: [{ bedId: bedA2, spot: 'door' }], severity: 'patches', at: '2027-06-29T11:00:00.000Z'
  });
  const phoneEarlierCode = K.problem(start, A1, JUNE28, {
    id: 'unk-sync', code: 'leafMold', places: [{ bedId: bedA2, spot: 'door' }], severity: 'patches', at: '2027-06-29T09:30:00.000Z'
  });
  const laterCodeWins = b => {
    const r = b.walks[WALK_A_JUN28].problems['unk-sync'];
    return r.code === 'leafMold' && r.severity === 'patches' && r.namedBy === 'grower' && r.namedAt === '2027-06-29T11:00:00.000Z' && !r.keptUnknown;
  };
  const laterNameWinsOverCode = b => {
    const r = b.walks[WALK_A_JUN28].problems['unk-sync'];
    return r.code === 'septoria' && r.namedBy === 'grower' && r.namedAt === '2027-06-29T10:00:00.000Z' && r.severity === 'patches';
  };
  const laterKeepWinsOverCode = b => {
    const r = b.walks[WALK_A_JUN28].problems['unk-sync'];
    return r.code === 'unknown' && r.keptUnknown === true && r.namedBy === 'grower' && r.severity === 'patches';
  };
  const codeLaterVsName = [bothWays(start, laptopName, phoneLaterCode, laterCodeWins), bothWays(start, laptopName, phoneLaterCode, laterCodeWins, asFile)];
  const codeLaterVsKeep = [bothWays(start, laptopKeep, phoneLaterCode, laterCodeWins), bothWays(start, laptopKeep, phoneLaterCode, laterCodeWins, asFile)];
  const codeEarlierVsName = [bothWays(start, laptopName, phoneEarlierCode, laterNameWinsOverCode), bothWays(start, laptopName, phoneEarlierCode, laterNameWinsOverCode, asFile)];
  const codeEarlierVsKeep = [bothWays(start, laptopKeep, phoneEarlierCode, laterKeepWinsOverCode), bothWays(start, laptopKeep, phoneEarlierCode, laterKeepWinsOverCode, asFile)];
  // Older-build phone changing code without namedAt still beats an earlier name via row.at fallback, and conflicts without base.
  const legacyLaterCode = JSON.parse(JSON.stringify(phoneLaterCode));
  delete legacyLaterCode.walks[WALK_A_JUN28].problems['unk-sync'].namedBy;
  delete legacyLaterCode.walks[WALK_A_JUN28].problems['unk-sync'].namedAt;
  const legacyCodeWins = b => {
    const r = b.walks[WALK_A_JUN28].problems['unk-sync'];
    return r.code === 'leafMold' && r.severity === 'patches' && !r.namedAt && !r.namedBy && !r.keptUnknown;
  };
  const legacyVsName = bothWays(start, laptopName, legacyLaterCode, legacyCodeWins);
  const noBaseJoin = M.merge(withBook(BARE), withBook(laptopName), withBook(legacyLaterCode));
  const noBaseConflict = noBaseJoin.report.items.some(i => i.kind === 'same-box' && i.path.includes('unk-sync'));

  // Case 1: phone problem() leafMold at 10:00 then patches at 12:00 vs laptop name() septoria / keepUnknown at 11:00.
  const phoneDiagThenPatches = K.problem(
    K.problem(start, A1, JUNE28, {
      id: 'unk-sync', code: 'leafMold', places: [{ bedId: bedA2, spot: 'door' }], severity: 'few', photos: ['p1'], at: '2027-06-29T10:00:00.000Z'
    }),
    A1, JUNE28, {
      id: 'unk-sync', code: 'leafMold', places: [{ bedId: bedA2, spot: 'door' }], severity: 'patches', photos: ['p1'], at: '2027-06-29T12:00:00.000Z'
    }
  );
  const laptopName11 = K.name(start, A1, '2027-06-29', 'unk-sync', { code: 'septoria', by: 'grower', at: '2027-06-29T11:00:00.000Z' });
  const laptopKeep11 = K.name(start, A1, '2027-06-29', 'unk-sync', { keptUnknown: true, at: '2027-06-29T11:00:00.000Z' });
  const keepSep11AndPatches = b => {
    const r = b.walks[WALK_A_JUN28].problems['unk-sync'];
    return r.code === 'septoria' && r.namedBy === 'grower' && r.namedAt === '2027-06-29T11:00:00.000Z' && r.severity === 'patches' && !r.keptUnknown;
  };
  const keepUnk11AndPatches = b => {
    const r = b.walks[WALK_A_JUN28].problems['unk-sync'];
    return r.code === 'unknown' && r.keptUnknown === true && r.namedBy === 'grower' && r.namedAt === '2027-06-29T11:00:00.000Z' && r.severity === 'patches';
  };
  const case1Name = [bothWays(start, phoneDiagThenPatches, laptopName11, keepSep11AndPatches), bothWays(start, phoneDiagThenPatches, laptopName11, keepSep11AndPatches, asFile)];
  const case1Keep = [bothWays(start, phoneDiagThenPatches, laptopKeep11, keepUnk11AndPatches), bothWays(start, phoneDiagThenPatches, laptopKeep11, keepUnk11AndPatches, asFile)];

  // Case 2: laptop name() septoria at 10:00 then problem() leafMold at 11:00 vs phone patches at 12:00 still unknown.
  const laptopNameThenDiag = K.problem(laptopName, A1, JUNE28, {
    id: 'unk-sync', code: 'leafMold', places: [{ bedId: bedA2, spot: 'door' }], severity: 'few', photos: ['p1'], at: '2027-06-29T11:00:00.000Z'
  });
  const phonePatches12 = K.problem(start, A1, JUNE28, {
    id: 'unk-sync', code: 'unknown', places: [{ bedId: bedA2, spot: 'door' }], severity: 'patches', photos: ['p1'], at: '2027-06-29T12:00:00.000Z'
  });
  const keepLeaf11AndPatches = b => {
    const r = b.walks[WALK_A_JUN28].problems['unk-sync'];
    return r.code === 'leafMold' && r.namedBy === 'grower' && r.namedAt === '2027-06-29T11:00:00.000Z' && r.severity === 'patches' && !r.keptUnknown;
  };
  const case2 = [bothWays(start, laptopNameThenDiag, phonePatches12, keepLeaf11AndPatches), bothWays(start, laptopNameThenDiag, phonePatches12, keepLeaf11AndPatches, asFile)];
  return [
    orderA.every(r => r[0]) && orderB.every(r => r[0]) && orderKeep[0]
    && ansVsFailed.every(r => r[0]) && ansVsWaiting[0] && laterAnswerWins[0]
    && keepAnswer(retryFailed) && keepAnswer(retryWaiting)
    && codeLaterVsName.every(r => r[0]) && codeLaterVsKeep.every(r => r[0])
    && codeEarlierVsName.every(r => r[0]) && codeEarlierVsKeep.every(r => r[0])
    && legacyVsName[0] && noBaseConflict
    && case1Name.every(r => r[0]) && case1Keep.every(r => r[0]) && case2.every(r => r[0]),
    { orderA, orderB, orderKeep, ansVsFailed, ansVsWaiting, laterAnswerWins, codeLaterVsName, codeLaterVsKeep, codeEarlierVsName, codeEarlierVsKeep, legacyVsName, noBaseConflict, case1Name, case1Keep, case2 }
  ];
});

// ── #1091: tissue and disease lab samples tied to walk finds ──
check('#1091 tissue example: June 28 looks like low K waits 7 days with unchanged feed, July 8 linked UMass test closes sample without closing find, removed test reopens, and word-only + look-alike naming work', () => {
  const jul05 = '2027-07-05';
  const jul08 = '2027-07-08';
  const jul12 = '2027-07-12';
  const noFindWalk = K.plant(BARE, A1, jul05, { plantingId: P1, headScale: 0, at: `${jul05}T08:50:00.000Z` });
  const feedBase = JSON.stringify(FW1086.farmWeek(engWithBook(noFindWalk), jul05).weeks[A1].rows.feed);
  let b = K.problem(noFindWalk, A1, JUNE28, {
    id: 'k-1', code: 'kDef', places: [{ bedId: bedA2, spot: 'door' }], severity: 'few', at: atB(9)
  });
  b = K.sample(b, A1, JUNE28, { find: 'k-1', kind: 'tissue', lab: 'UMass', sampleName: 'House A K', at: atB(9, 2) });
  const wait05 = K.openSamples(b, jul05);
  const feedWait = JSON.stringify(FW1086.farmWeek(engWithBook(b), jul05).weeks[A1].rows.feed);
  const ciBefore = K.checkinOf(b.walks[WALK_A_JUN28]);
  b = L.save(b, 't-umass-k', {
    kind: 'tissue', date: JUNE28, lab: 'UMass', sampleName: 'House A K', gardenId: A1, bedIds: [bedA2],
    readings: [{ analyte: 'Potassium', value: '2.8', unit: '%', range: [3.5, 5.0] }]
  }, farm);
  b = K.linkSample(b, A1, jul08, 'k-1', 't-umass-k', { at: `${jul08}T16:40:00.000Z` });
  const sampleRow = b.walks[WALK_A_JUN28].samples['k-1|tissue'];
  const wait08 = K.openSamples(b, jul08);
  const stillOpenFind = K.openFinds(b, A1, jul12).some(f => f.find === 'k-1');
  const namedLowK = K.name(b, A1, jul08, 'k-1', { code: 'kDef', by: 'lab', at: `${jul08}T16:41:00.000Z` });
  const afterRemove = L.remove(b, 't-umass-k');
  const reopened = K.openSamples(afterRemove, jul08);
  const nameAfterRemoveRefused = refused(() => K.name(afterRemove, A1, jul08, 'k-1', { code: 'kDef', by: 'lab' }));
  // Word-only tissue test (3 taps, no figures) + in-range look-alike (Mg -> yellowLower)
  let bWord = L.save(afterRemove, 't-word-low', {
    kind: 'tissue', date: JUNE28, lab: 'UMass', gardenId: A1,
    readings: [{ analyte: 'Potassium', word: 'low' }]
  }, farm);
  bWord = K.linkSample(bWord, A1, jul08, 'k-1', 't-word-low', { at: `${jul08}T16:45:00.000Z` });
  const namedWordLow = K.name(bWord, A1, jul08, 'k-1', { code: 'kDef', by: 'lab', at: `${jul08}T16:46:00.000Z` });
  let bInRange = L.save(afterRemove, 't-k-ok', {
    kind: 'tissue', date: JUNE28, lab: 'UMass', gardenId: A1,
    readings: [{ analyte: 'Potassium', value: '4.2', unit: '%', range: [3.5, 5.0] }]
  }, farm);
  bInRange = K.linkSample(bInRange, A1, jul08, 'k-1', 't-k-ok', { at: `${jul08}T16:50:00.000Z` });
  const kInRangeRefused = refused(() => K.name(bInRange, A1, jul08, 'k-1', { code: 'kDef', by: 'lab' }));
  const diseaseViaTissueRefused = refused(() => K.name(bInRange, A1, jul08, 'k-1', { code: 'bacterialCanker', by: 'lab' }));
  const lookAlikeMg = K.name(bInRange, A1, jul08, 'k-1', { code: 'yellowLower', by: 'lab', at: `${jul08}T16:51:00.000Z` });
  // Printed lab forms like "Potassium (K)", "K (%)", "Total Nitrogen (N) (%)" are normalized; unrecognized analytes are refused.
  let bPrintedOk = L.save(afterRemove, 't-printed-ok', {
    kind: 'tissue', date: JUNE28, lab: 'UMass', gardenId: A1,
    readings: [{ analyte: 'Potassium (K)', value: '4.2', unit: '%', range: [3.5, 5.0] }]
  }, farm);
  bPrintedOk = K.linkSample(bPrintedOk, A1, jul08, 'k-1', 't-printed-ok', { at: `${jul08}T16:52:00.000Z` });
  let bUnitPctOk = L.save(afterRemove, 't-unit-ok', {
    kind: 'tissue', date: JUNE28, lab: 'UMass', gardenId: A1,
    readings: [{ analyte: 'K (%)', value: '4.2', range: [3.5, 5.0] }]
  }, farm);
  bUnitPctOk = K.linkSample(bUnitPctOk, A1, jul08, 'k-1', 't-unit-ok', { at: `${jul08}T16:53:00.000Z` });
  let bPrintedLow = L.save(afterRemove, 't-printed-low', {
    kind: 'tissue', date: JUNE28, lab: 'UMass', gardenId: A1,
    readings: [{ analyte: 'Potassium (K)', value: '2.6', unit: '%', range: [3.5, 5.0] }]
  }, farm);
  bPrintedLow = K.linkSample(bPrintedLow, A1, jul08, 'k-1', 't-printed-low', { at: `${jul08}T16:54:00.000Z` });
  let bUnrecognized = L.save(afterRemove, 't-unrec', {
    kind: 'tissue', date: JUNE28, lab: 'UMass', gardenId: A1,
    readings: [{ analyte: 'Potash', value: '4.2', unit: '%', range: [3.5, 5.0] }]
  }, farm);
  bUnrecognized = K.linkSample(bUnrecognized, A1, jul08, 'k-1', 't-unrec', { at: `${jul08}T16:55:00.000Z` });
  const printedInRangeRefused = refused(() => K.name(bPrintedOk, A1, jul08, 'k-1', { code: 'kDef', by: 'lab' }));
  const unitPctInRangeRefused = refused(() => K.name(bUnitPctOk, A1, jul08, 'k-1', { code: 'kDef', by: 'lab' }));
  const printedLookAlikeOk = K.name(bPrintedOk, A1, jul08, 'k-1', { code: 'yellowLower', by: 'lab', at: `${jul08}T16:56:00.000Z` });
  const printedLowOk = K.name(bPrintedLow, A1, jul08, 'k-1', { code: 'kDef', by: 'lab', at: `${jul08}T16:57:00.000Z` });
  const unrecognizedKRefused = refused(() => K.name(bUnrecognized, A1, jul08, 'k-1', { code: 'kDef', by: 'lab' }));
  const unrecognizedAltRefused = refused(() => K.name(bUnrecognized, A1, jul08, 'k-1', { code: 'yellowLower', by: 'lab' }));
  return [
    wait05.length === 1 && wait05[0].find === 'k-1' && wait05[0].kind === 'tissue' && wait05[0].days === 7
    && feedBase === feedWait && ciBefore.samples === undefined
    && sampleRow.testId === 't-umass-k' && sampleRow.readings === undefined && sampleRow.value === undefined
    && wait08.length === 0 && stillOpenFind
    && namedLowK.walks[WALK_A_JUN28].problems['k-1'].code === 'kDef'
    && namedLowK.walks[WALK_A_JUN28].problems['k-1'].namedBy === 'lab'
    && reopened.length === 1 && reopened[0].find === 'k-1' && reopened[0].days === 10
    && nameAfterRemoveRefused
    && K.openSamples(bWord, jul08).length === 0
    && namedWordLow.walks[WALK_A_JUN28].problems['k-1'].namedBy === 'lab'
    && kInRangeRefused && diseaseViaTissueRefused
    && bInRange.walks[WALK_A_JUN28].problems['k-1'].code === 'kDef'
    && lookAlikeMg.walks[WALK_A_JUN28].problems['k-1'].code === 'yellowLower'
    && lookAlikeMg.walks[WALK_A_JUN28].problems['k-1'].namedBy === 'lab'
    && printedInRangeRefused && unitPctInRangeRefused
    && printedLookAlikeOk.walks[WALK_A_JUN28].problems['k-1'].code === 'yellowLower'
    && printedLowOk.walks[WALK_A_JUN28].problems['k-1'].code === 'kDef'
    && unrecognizedKRefused && unrecognizedAltRefused,
    { wait05, wait08, reopened, sampleRow, kInRangeRefused, printedInRangeRefused, unitPctInRangeRefused, unrecognizedKRefused, unrecognizedAltRefused }
  ];
});

check('#1091 disease example: bacterial canker? sent June 28, lab confirms July 2 without auto-renaming, grower confirms by lab, none closes sample without renaming, and refusals hold', () => {
  const jun30 = '2027-06-30';
  const jul02 = '2027-07-02';
  let b = K.problem(BARE, A1, JUNE28, {
    id: 'cank-1', code: 'bacterialCanker', places: [{ bedId: bedA4, spot: 'middle' }], severity: 'few', at: atB(9)
  });
  b = K.sample(b, A1, JUNE28, { find: 'cank-1', kind: 'disease', lab: 'UMass', sampleName: 'House A stem', at: atB(9, 5) });
  b = K.problem(b, A1, JUNE28, {
    id: 'cank-none', code: 'bacterialCanker', places: [{ bedId: bedA3, spot: 'back' }], severity: 'few', at: atB(9, 6)
  });
  b = K.sample(b, A1, JUNE28, { find: 'cank-none', kind: 'disease', lab: 'UMass', at: atB(9, 7) });
  const answered = K.sampleAnswer(b, A1, jul02, 'cank-1', { code: 'bacterialCanker', on: jul02, note: 'Confirmed by lab', at: `${jul02}T15:20:00.000Z` });
  const beforeConfirm = answered.walks[WALK_A_JUN28].problems['cank-1'];
  const confirmed = K.name(answered, A1, jul02, 'cank-1', { code: 'bacterialCanker', by: 'lab', at: `${jul02}T15:25:00.000Z` });
  const afterConfirm = confirmed.walks[WALK_A_JUN28].problems['cank-1'];
  const answeredNone = K.sampleAnswer(answered, A1, jul02, 'cank-none', { code: 'none', on: jul02, note: 'Nothing clear', at: `${jul02}T15:30:00.000Z` });
  // Linking refusals: soil test, other house tissue test, missing testId
  let bTests = K.problem(BARE, A1, JUNE28, { id: 'k-ref', code: 'kDef', places: [{ bedId: bedA2, spot: 'door' }], at: atB(9) });
  bTests = K.sample(bTests, A1, JUNE28, { find: 'k-ref', kind: 'tissue', at: atB(9, 1) });
  bTests = L.save(bTests, 'soil-a', { kind: 'soil', date: JUNE28, gardenId: A1, readings: [{ analyte: 'pH', value: '6.4' }] }, farm);
  bTests = L.save(bTests, 'tissue-b', { kind: 'tissue', date: JUNE28, gardenId: HB, readings: [{ analyte: 'Potassium', word: 'low' }] }, farm);
  return [
    !beforeConfirm.namedBy
    && K.openSamples(answered, jun30, A1).some(s => s.find === 'cank-1' && s.days === 2)
    && !K.openSamples(answered, jul02, A1).some(s => s.find === 'cank-1')
    && afterConfirm.code === 'bacterialCanker' && afterConfirm.namedBy === 'lab'
    && JSON.stringify(K.placesOf(afterConfirm)) === JSON.stringify([{ bedId: bedA4, spot: 'middle' }])
    && K.openFinds(confirmed, A1, '2027-07-05').some(f => f.find === 'cank-1')
    && !K.openSamples(answeredNone, jul02, A1).some(s => s.find === 'cank-none')
    && !answeredNone.walks[WALK_A_JUN28].problems['cank-none'].namedBy
    && refused(() => K.name(answeredNone, A1, jul02, 'cank-none', { code: 'bacterialCanker', by: 'lab' }))
    && refused(() => K.name(answered, A1, jul02, 'cank-1', { code: 'septoria', by: 'lab' }))
    && refused(() => K.name(answered, A1, jun30, 'cank-1', { code: 'bacterialCanker', by: 'lab' }))
    && refused(() => K.linkSample(bTests, A1, jul02, 'k-ref', 'soil-a'))
    && refused(() => K.linkSample(bTests, A1, jul02, 'k-ref', 'tissue-b'))
    && refused(() => K.linkSample(bTests, A1, jul02, 'k-ref', 'missing-id'))
    && refused(() => K.sampleAnswer(bTests, A1, jul02, 'k-ref', { code: 'septoria', on: jul02 }))
    && refused(() => K.linkSample(b, A1, jul02, 'cank-1', 'tissue-b'))
    && refused(() => K.sampleAnswer(b, A1, jul02, 'cank-1', { code: 'unknown', on: jul02 }))
    && refused(() => K.sampleAnswer(b, A1, jul02, 'cank-1', { code: 'bacterialCanker', on: '2027-06-27' })),
    { beforeConfirm, afterConfirm }
  ];
});

check('#1091 two devices: linking a lab test on one while adding a find on the other keeps both, tissue and disease samples on one find both stand, duplicate lab tests remap linked samples, lost sample fails verify, and shape/guard hold', () => {
  const jul02 = '2027-07-02';
  const jul08 = '2027-07-08';
  const withFind = K.problem(BARE, A1, JUNE28, { id: 'k-m', code: 'kDef', places: [{ bedId: bedA2, spot: 'door' }], at: atB(9) });
  const start = K.sample(withFind, A1, JUNE28, { find: 'k-m', kind: 'tissue', lab: 'UMass', at: atB(9, 2) });
  let phoneA = L.save(start, 't-m-1', {
    kind: 'tissue', date: JUNE28, lab: 'UMass', gardenId: A1,
    readings: [{ analyte: 'Potassium', value: '2.9', unit: '%', range: [3.5, 5.0] }]
  }, farm);
  phoneA = K.linkSample(phoneA, A1, jul08, 'k-m', 't-m-1', { at: `${jul08}T10:00:00.000Z` });
  const phoneB = K.problem(start, A1, JUNE28, { id: 'f-extra', code: 'thrips', places: [{ bedId: bedA3, spot: 'middle' }], at: atB(9, 10) });
  const keepBoth = b => b.walks[WALK_A_JUN28].samples['k-m|tissue'].testId === 't-m-1'
    && Boolean(L.one(b, 't-m-1'))
    && b.walks[WALK_A_JUN28].problems['f-extra'].code === 'thrips'
    && K.openSamples(b, jul08).length === 0;
  const merged = [bothWays(start, phoneA, phoneB, keepBoth), bothWays(start, phoneA, phoneB, keepBoth, asFile)];
  const lost = M.verify(withBook(withFind), withBook(start), withBook(withFind), withBook(withFind), { items: [] });
  let good = K.name(phoneA, A1, jul08, 'k-m', { code: 'kDef', by: 'lab', at: `${jul08}T10:05:00.000Z` });
  good = K.problem(good, A1, JUNE28, { id: 'd-m', code: 'bacterialCanker', places: [{ bedId: bedA4, spot: 'back' }], at: atB(9, 15) });
  good = K.sample(good, A1, JUNE28, { find: 'd-m', kind: 'disease', lab: 'UMass', answer: { code: 'none', on: jul08, note: 'Nothing clear' }, at: `${jul08}T10:10:00.000Z` });
  const shapeRes = [withBook(good), asFile(good)].map(p => SH.check(p));
  const bad = {
    walks: {
      [WALK_A_JUN28]: {
        gardenId: A1, date: JUNE28,
        samples: {
          's-bad': { find: '', kind: 'water', takenOn: '2027-06-27', testId: 't1', answer: { code: 'unknown', on: '2027-06-20' }, at: atB(9) },
          'd-bad': { find: 'd-m', kind: 'disease', takenOn: JUNE28, testId: 't1', answer: { code: 'unknown', on: '2027-06-20' }, at: atB(9) }
        }
      }
    }
  };
  const notes = guard(asFile(bad));
  const ends = ['s-bad.find', 's-bad.kind', 's-bad.takenOn', 'd-bad.testId', 'd-bad.answer.code', 'd-bad.answer.on'];
  // Offline sample metadata edit never erases linked testId or disease answer in either time order.
  const metaLater = K.sample(start, A1, jul08, { find: 'k-m', kind: 'tissue', sampleName: 'House A bed 2', at: `${jul08}T11:00:00.000Z` });
  const metaEarlier = K.sample(start, A1, jul08, { find: 'k-m', kind: 'tissue', sampleName: 'House A bed 2', at: `${jul08}T09:30:00.000Z` });
  const keepTissueBoth = b => b.walks[WALK_A_JUN28].samples['k-m|tissue'].testId === 't-m-1'
    && b.walks[WALK_A_JUN28].samples['k-m|tissue'].sampleName === 'House A bed 2';
  const tissueOrders = [
    bothWays(start, phoneA, metaLater, keepTissueBoth),
    bothWays(start, phoneA, metaEarlier, keepTissueBoth),
    bothWays(start, phoneA, metaLater, keepTissueBoth, asFile)
  ];
  const dStart = K.sample(K.problem(BARE, A1, JUNE28, { id: 'd-sync', code: 'bacterialCanker', places: [{ bedId: bedA4, spot: 'back' }], at: atB(9) }), A1, JUNE28, { find: 'd-sync', kind: 'disease', lab: 'UMass', at: atB(9, 2) });
  const dAns = K.sampleAnswer(dStart, A1, jul02, 'd-sync', { code: 'bacterialCanker', on: jul02, note: 'Confirmed', at: `${jul02}T10:00:00.000Z` });
  const dMetaLater = K.sample(dStart, A1, jul02, { find: 'd-sync', kind: 'disease', lab: 'UMass Diagnostic', at: `${jul02}T11:00:00.000Z` });
  const dMetaEarlier = K.sample(dStart, A1, jul02, { find: 'd-sync', kind: 'disease', lab: 'UMass Diagnostic', at: `${jul02}T09:30:00.000Z` });
  const keepDiseaseBoth = b => b.walks[WALK_A_JUN28].samples['d-sync|disease'].answer?.code === 'bacterialCanker'
    && b.walks[WALK_A_JUN28].samples['d-sync|disease'].lab === 'UMass Diagnostic';
  const diseaseOrders = [
    bothWays(dStart, dAns, dMetaLater, keepDiseaseBoth),
    bothWays(dStart, dAns, dMetaEarlier, keepDiseaseBoth)
  ];
  // Finding 1: tissue and disease samples on the same find coexist on one device and across two devices.
  const bothKindsOneDevice = K.sample(start, A1, JUNE28, { find: 'k-m', kind: 'disease', lab: 'UMass', at: atB(9, 8) });
  const openBothKinds = K.openSamples(bothKindsOneDevice, jul02, A1);
  let devTissue = L.save(withFind, 't-both-1', {
    kind: 'tissue', date: JUNE28, lab: 'UMass', gardenId: A1,
    readings: [{ analyte: 'Potassium', value: '2.8', unit: '%', range: [3.5, 5.0] }]
  }, farm);
  devTissue = K.sample(devTissue, A1, JUNE28, { find: 'k-m', kind: 'tissue', lab: 'UMass', at: atB(9, 2) });
  devTissue = K.linkSample(devTissue, A1, jul02, 'k-m', 't-both-1', { at: `${jul02}T09:00:00.000Z` });
  let devDisease = K.sample(withFind, A1, JUNE28, { find: 'k-m', kind: 'disease', lab: 'UMass', at: atB(9, 5) });
  devDisease = K.sampleAnswer(devDisease, A1, jul02, 'k-m', { code: 'septoria', on: jul02, note: 'Found septoria', at: `${jul02}T11:00:00.000Z` });
  const keepBothKinds = b => b.walks[WALK_A_JUN28].samples['k-m|tissue']?.testId === 't-both-1'
    && b.walks[WALK_A_JUN28].samples['k-m|disease']?.answer?.code === 'septoria'
    && K.openSamples(b, jul02, A1).length === 0
    && K.name(b, A1, jul02, 'k-m', { code: 'septoria', by: 'lab', at: `${jul02}T12:00:00.000Z` }).walks[WALK_A_JUN28].problems['k-m'].code === 'septoria'
    && K.name(b, A1, jul02, 'k-m', { code: 'kDef', by: 'lab', at: `${jul02}T12:00:00.000Z` }).walks[WALK_A_JUN28].problems['k-m'].code === 'kDef';
  const bothKindsMerged = [bothWays(withFind, devTissue, devDisease, keepBothKinds), bothWays(withFind, devTissue, devDisease, keepBothKinds, asFile)];
  // Finding 2: merging identical lab tests entered on two phones remaps samples pointing at the dropped id in both orders.
  let dupStart = K.problem(BARE, A1, JUNE28, { id: 'k-1', code: 'kDef', places: [{ bedId: bedA2, spot: 'door' }], at: atB(9) });
  dupStart = K.problem(dupStart, A1, JUNE28, { id: 'k-2', code: 'kDef', places: [{ bedId: bedA3, spot: 'middle' }], at: atB(9, 1) });
  dupStart = K.sample(dupStart, A1, JUNE28, { find: 'k-1', kind: 'tissue', lab: 'UMass', at: atB(9, 2) });
  dupStart = K.sample(dupStart, A1, JUNE28, { find: 'k-2', kind: 'tissue', lab: 'UMass', at: atB(9, 3) });
  const dupSheet = {
    kind: 'tissue', date: JUNE28, lab: 'UMass', sampleName: 'House A leaf', gardenId: A1, bedIds: [bedA2],
    readings: [{ analyte: 'Potassium (K)', value: '2.6', unit: '%', range: [3.5, 5.0] }]
  };
  let dupA = L.save(dupStart, 't-dup-a', dupSheet, farm);
  dupA = K.linkSample(dupA, A1, jul08, 'k-1', 't-dup-a', { at: `${jul08}T10:00:00.000Z` });
  let dupB = L.save(dupStart, 't-dup-b', dupSheet, farm);
  dupB = K.linkSample(dupB, A1, jul08, 'k-2', 't-dup-b', { at: `${jul08}T10:05:00.000Z` });
  const keepDupRemapped = b => {
    if (!Array.isArray(b.labTests) || b.labTests.length !== 1) return false;
    const survId = b.labTests[0].id;
    const s1 = b.walks[WALK_A_JUN28].samples['k-1|tissue'];
    const s2 = b.walks[WALK_A_JUN28].samples['k-2|tissue'];
    return s1?.testId === survId && s2?.testId === survId
      && K.openSamples(b, jul08, A1).length === 0
      && K.name(b, A1, jul08, 'k-1', { code: 'kDef', by: 'lab', at: `${jul08}T11:00:00.000Z` }).walks[WALK_A_JUN28].problems['k-1'].namedBy === 'lab'
      && K.name(b, A1, jul08, 'k-2', { code: 'kDef', by: 'lab', at: `${jul08}T11:00:00.000Z` }).walks[WALK_A_JUN28].problems['k-2'].namedBy === 'lab';
  };
  const dupMerged = [bothWays(dupStart, dupA, dupB, keepDupRemapped), bothWays(dupStart, dupA, dupB, keepDupRemapped, asFile)];
  return [
    merged.every(r => r[0]) && /samples/.test(lost)
    && tissueOrders.every(r => r[0]) && diseaseOrders.every(r => r[0])
    && openBothKinds.length === 2 && openBothKinds.some(s => s.kind === 'tissue') && openBothKinds.some(s => s.kind === 'disease')
    && bothKindsMerged.every(r => r[0])
    && dupMerged.every(r => r[0])
    && shapeRes.every(r => !r.unknown.length && !r.wrong.length) && !guard(withBook(good)).length
    && notes.every(x => x.level === 'note') && ends.every(end => notes.some(x => x.where.endsWith(end))),
    { merged, lost, tissueOrders, diseaseOrders, openBothKinds, bothKindsMerged, dupMerged, shapeRes, guardOk: guard(withBook(good)), notes }
  ];
});

// ── #1175: weekly fruit set answer (setting or dropping) ──
check('#1175 example: July 5 dropping sets blossomDrop in checkinOf without moving first-set day, next walk starts blank, and setting changes nothing in checkinOf', () => {
  const jul05 = '2027-07-05';
  const jul12 = '2027-07-12';
  const wk05 = `${A1}|${jul05}`;
  const wk12 = `${A1}|${jul12}`;
  const baseWalk = K.plant(BARE, A1, jul05, { plantingId: P1, headScale: 0, fruitSet: false, at: `${jul05}T08:50:00.000Z` });
  const baseNext = K.plant(baseWalk, A1, jul12, { plantingId: P1, headScale: 0, at: `${jul12}T08:50:00.000Z` });
  const withDrop = K.setting(baseNext, A1, jul05, { crop: 'tomato', answer: 'dropping', at: `${jul05}T09:00:00.000Z` });
  const withSetting = K.setting(baseNext, A1, jul05, { crop: 'tomato', answer: 'setting', at: `${jul05}T09:00:00.000Z` });
  const ciBase = K.checkinOf(baseNext.walks[wk05]);
  const ciDrop = K.checkinOf(withDrop.walks[wk05]);
  const ciSet = K.checkinOf(withSetting.walks[wk05]);
  const ciNext = K.checkinOf(withDrop.walks[wk12]);
  const plantRow = Object.values(withDrop.walks[wk05].plants)[0];
  return [
    ciDrop.blossomDrop === true
    && ciDrop.set === undefined
    && plantRow.fruitSet === false
    && ciNext.blossomDrop === undefined && ciNext.set === undefined
    && !withDrop.walks[wk12].set
    && JSON.stringify(ciSet) === JSON.stringify(ciBase)
    && ciSet.blossomDrop === undefined && ciSet.set === undefined
    && refused(() => K.setting(baseNext, A1, jul05, { crop: 'tomato', answer: 'maybe' }))
    && refused(() => K.setting(baseNext, A1, jul05, { crop: '', answer: 'dropping' })),
    { ciDrop, ciSet, ciNext, plantRow }
  ];
});

check('#1175 two phones answering fruit set keep both crops or later answer, lost set fails verify, and shape/guard hold', () => {
  const jul05 = '2027-07-05';
  const wk05 = `${A1}|${jul05}`;
  const p1 = K.setting(BARE, A1, jul05, { crop: 'tomato', answer: 'setting', at: `${jul05}T09:00:00.000Z` });
  const p2 = K.setting(BARE, A1, jul05, { crop: 'cherry', answer: 'dropping', at: `${jul05}T09:05:00.000Z` });
  const p1Late = K.setting(BARE, A1, jul05, { crop: 'tomato', answer: 'dropping', at: `${jul05}T09:10:00.000Z` });
  const twoCrops = [
    bothWays(BARE, p1, p2, b => Object.keys(b.walks[wk05].set).length === 2),
    bothWays(BARE, p1, p2, b => Object.keys(b.walks[wk05].set).length === 2, asFile)
  ];
  const sameCrop = bothWays(BARE, p1, p1Late, b => b.walks[wk05].set.tomato.answer === 'dropping');
  const lost = M.verify(withBook(BARE), withBook(p1), withBook(BARE), withBook(BARE), { items: [] });
  const shapeRes = [withBook(p1Late), asFile(p1Late)].map(p => SH.check(p));
  const bad = {
    walks: {
      [wk05]: {
        gardenId: A1, date: jul05,
        set: { bad: { crop: '', answer: 'low', at: `${jul05}T09:00:00.000Z` } }
      }
    }
  };
  const notes = guard(asFile(bad));
  return [
    twoCrops.every(r => r[0]) && sameCrop[0] && /\.set\./.test(lost)
    && shapeRes.every(r => !r.unknown.length && !r.wrong.length) && !guard(withBook(p1Late)).length
    && notes.every(x => x.level === 'note')
    && notes.some(x => x.where.endsWith('bad.crop'))
    && notes.some(x => x.where.endsWith('bad.answer')),
    { twoCrops, sameCrop, lost, shapeRes, notes }
  ];
});

// ── #1176: bag drainage by eye (band) alongside ounces ──
check('#1176 example: cucumbers under a tenth reads little with no percent, in F.leach too, while peppers 20 in 3 out reads 15% right', () => {
  let b = K.drain(BARE, HB, JUNE28, 'cucumber', { band: 'little', at: atB(9) });
  b = K.drain(b, HB, JUNE28, 'pepper', { inOz: 20, outOz: 3, at: atB(9, 5) });
  const got = K.drainOf(b, WALK_B);
  const leachCuke = F.leach('cucumber', got.cucumber);
  const leachPepper = F.leach('pepper', got.pepper);
  // Boundary checks against F.LEACH_SHARE [10, 20]
  let bounds = K.drain(BARE, WALK_B, 'c9', { inOz: 100, outOz: 9, at: atB(9) });
  bounds = K.drain(bounds, WALK_B, 'c10', { inOz: 20, outOz: 2, at: atB(9, 1) });
  bounds = K.drain(bounds, WALK_B, 'c20', { inOz: 20, outOz: 4, at: atB(9, 2) });
  bounds = K.drain(bounds, WALK_B, 'c21', { inOz: 100, outOz: 21, at: atB(9, 3) });
  const bd = K.drainOf(bounds, WALK_B);
  // Later answer replaces earlier whichever kind it was
  const replacedByOz = K.drain(b, HB, JUNE28, 'cucumber', { inOz: 20, outOz: 5, ec: 2.5, at: atB(9, 10) });
  const replacedByBand = K.drain(replacedByOz, HB, JUNE28, 'cucumber', { band: 'much', at: atB(9, 15) });
  const rawAfterBand = replacedByBand.walks[WALK_B].drain.cucumber;
  const readAfterBand = K.drainOf(replacedByBand, WALK_B).cucumber;
  return [
    got.cucumber.band === 'little' && got.cucumber.pct === null && got.cucumber.inOz === null && got.cucumber.outOz === null && got.cucumber.ec === null
    && leachCuke && leachCuke.at === -1 && leachCuke.pct === null && leachCuke.ec === null
    && got.pepper.pct === 15 && got.pepper.band === 'right' && got.pepper.inOz === 20 && got.pepper.outOz === 3 && got.pepper.ec === null
    && leachPepper && leachPepper.pct === 15 && leachPepper.at === 0
    && bd.c9.band === 'little' && bd.c10.band === 'right' && bd.c20.band === 'right' && bd.c21.band === 'much'
    && K.drainOf(replacedByOz, WALK_B).cucumber.pct === 25 && K.drainOf(replacedByOz, WALK_B).cucumber.band === 'much'
    && replacedByOz.walks[WALK_B].drain.cucumber.band === undefined
    && rawAfterBand.band === 'much' && rawAfterBand.inOz === undefined && rawAfterBand.outOz === undefined && rawAfterBand.ec === undefined
    && readAfterBand.band === 'much' && readAfterBand.pct === null
    // The week reads a walk that was already read once: the same answers the second time, by eye and in ounces.
    && JSON.stringify(K.drainOf({ drain: got })) === JSON.stringify(got) && JSON.stringify(K.drainOf({ drain: { cucumber: readAfterBand } }).cucumber) === JSON.stringify(readAfterBand)
    && refused(() => K.drain(BARE, WALK_B, 'cucumber', { band: 'little', inOz: 20, outOz: 1 }))
    && refused(() => K.drain(BARE, WALK_B, 'cucumber', { band: 'little', ec: 2.2 }))
    && refused(() => K.drain(BARE, WALK_B, 'cucumber', { band: 'dry' })),
    { got, leachCuke, leachPepper, bd, rawAfterBand, readAfterBand }
  ];
});

check('#1176 two phones replacing band with ounces keep later whole, and drain shape/guard hold', () => {
  const p1 = K.drain(BARE, HB, JUNE28, 'cucumber', { band: 'little', at: atB(9) });
  const p2 = K.drain(BARE, HB, JUNE28, 'cucumber', { inOz: 20, outOz: 3, at: atB(9, 10) });
  const merged = [
    bothWays(BARE, p1, p2, b => K.drainOf(b, WALK_B).cucumber.pct === 15 && K.drainOf(b, WALK_B).cucumber.band === 'right'),
    bothWays(BARE, p1, p2, b => K.drainOf(b, WALK_B).cucumber.pct === 15 && K.drainOf(b, WALK_B).cucumber.band === 'right', asFile)
  ];
  const shapeRes = [withBook(p1), asFile(p1)].map(p => SH.check(p));
  const bad = {
    walks: {
      [WALK_B]: {
        gardenId: HB, date: JUNE28,
        drain: {
          both: { band: 'little', inOz: 20, outOz: 2, at: atB(9) },
          badBand: { band: 'wet', ec: 2.5, at: atB(9) },
          badOz: { inOz: 0, outOz: 5, ec: 25, at: atB(9) }
        }
      }
    }
  };
  const notes = guard(asFile(bad));
  const ends = ['drain.both', 'badBand.band', 'badBand.ec', 'badOz.inOz', 'badOz.outOz', 'badOz.ec'];
  return [
    merged.every(r => r[0])
    && shapeRes.every(r => !r.unknown.length && !r.wrong.length) && !guard(withBook(p1)).length && !guard(withBook(p2)).length
    && notes.every(x => x.level === 'note') && ends.every(end => notes.some(x => x.where.endsWith(end))),
    { merged, shapeRes, notes }
  ];
});

// ── #1177: walk resume (pages, passed, resumeAt, reopen) and move picks (way, worked) ──
check('#1177 example: House A July 5 resumes at first open find, asks newly added earlier page, finishes, reopens intact, ignores prior walk, and keeps picks apart from checkinOf', () => {
  const jul05 = '2027-07-05';
  const wk05 = `${A1}|${jul05}`;
  const order = ['look:tomato', 'look:cuke', 'signs:tomato', 'stem', 'open:f1', 'new', 'worked', 'set', 'move', 'also'];
  // Half-done walk from last Monday (June 28) stays on its own day and never carries onto July 5.
  let b = K.page(BARE, A1, JUNE28, 'look:tomato', `${JUNE28}T09:00:00.000Z`);
  b = K.plant(b, A1, jul05, { plantingId: P1, headScale: 0, at: `${jul05}T08:55:00.000Z` });
  const beforeToday = K.passed(b, A1, jul05);
  // Phone passes both plant pages, signs and stems, then closes.
  b = K.page(b, A1, jul05, 'look:tomato', `${jul05}T09:00:00.000Z`);
  b = K.page(b, A1, jul05, 'look:cuke', `${jul05}T09:01:00.000Z`);
  b = K.page(b, A1, jul05, 'signs:tomato', `${jul05}T09:02:00.000Z`);
  b = K.page(b, A1, jul05, 'stem', `${jul05}T09:03:00.000Z`);
  const onLaptop = K.resumeAt(K.passed(b, A1, jul05), order);
  // An answer that adds a page earlier in the order is asked because it has not been passed.
  const orderWithMid = ['look:tomato', 'look:cuke', 'signs:tomato', 'stem', 'mid', 'open:f1', 'new', 'worked', 'set', 'move', 'also'];
  const asksEarlier = K.resumeAt(K.passed(b, A1, jul05), orderWithMid);
  // Record picks (way + worked) — records only, never alters checkinOf.
  const ciBefore = JSON.stringify(K.checkinOf(b.walks[wk05]));
  b = K.pickWorked(b, A1, jul05, { week: '2027-W26', id: 'split', crop: 'tomato', answer: 'partly', at: `${jul05}T09:08:00.000Z` });
  b = K.pickWay(b, A1, jul05, { id: 'hold', crop: 'tomato', at: `${jul05}T09:09:00.000Z` });
  const ciAfter = JSON.stringify(K.checkinOf(b.walks[wk05]));
  const picks = K.picksOf(b, A1, jul05);
  // Finish the walk -> resumeAt is null.
  let done = K.page(b, A1, jul05, 'open:f1', `${jul05}T09:05:00.000Z`);
  done = K.page(done, A1, jul05, 'finish', `${jul05}T09:10:00.000Z`);
  const whenDone = K.resumeAt(K.passed(done, A1, jul05), order);
  // "Change an answer" -> reopen takes finish off while leaving every other passed page and answer intact.
  const reopened = K.reopen(done, A1, jul05);
  const afterReopen = K.passed(reopened, A1, jul05);
  const resumeAfterReopen = K.resumeAt(afterReopen, order);
  return [
    beforeToday.length === 0
    && K.passed(b, A1, JUNE28).includes('look:tomato')
    && onLaptop === 'open:f1'
    && asksEarlier === 'mid'
    && ciBefore === ciAfter
    && picks.way && picks.way.id === 'hold' && picks.way.crop === 'tomato'
    && picks.worked && picks.worked.week === '2027-W26' && picks.worked.id === 'split' && picks.worked.crop === 'tomato' && picks.worked.answer === 'partly'
    && whenDone === null && K.passed(done, A1, jul05).includes('finish')
    && !afterReopen.includes('finish') && afterReopen.includes('look:tomato') && afterReopen.includes('open:f1')
    && resumeAfterReopen === 'new'
    && Object.keys(reopened.walks[wk05].plants).length === 1
    && K.picksOf(reopened, A1, jul05).way.id === 'hold'
    && refused(() => K.page(b, A1, jul05, 'unknownPage'))
    && refused(() => K.page(b, A1, jul05, 'look:'))
    && refused(() => K.page(b, A1, jul05, 'open: '))
    && refused(() => K.page(b, A1, jul05, 'drain'))
    && refused(() => K.pickWay(b, A1, jul05, { id: '', crop: 'tomato' }))
    && refused(() => K.pickWorked(b, A1, jul05, { week: '2027-W27', id: 'split', crop: 'tomato', answer: 'worked' }))
    && refused(() => K.pickWorked(b, A1, jul05, { week: 'bad', id: 'split', crop: 'tomato', answer: 'worked' }))
    && refused(() => K.pickWorked(b, A1, jul05, { week: '2027-W26', id: 'split', crop: 'tomato', answer: 'great' })),
    { beforeToday, onLaptop, asksEarlier, picks, whenDone, afterReopen, resumeAfterReopen }
  ];
});

check('#1177 two devices: two phones passing different pages and picks keep both, reopen merges cleanly, lost page/pick fails verify, and shape/guard hold', () => {
  const jul05 = '2027-07-05';
  const wk05 = `${A1}|${jul05}`;
  let phoneA = K.page(BARE, A1, jul05, 'look:tomato', `${jul05}T09:00:00.000Z`);
  phoneA = K.page(phoneA, A1, jul05, 'stem', `${jul05}T09:02:00.000Z`);
  phoneA = K.pickWay(phoneA, A1, jul05, { id: 'hold', crop: 'tomato', at: `${jul05}T09:04:00.000Z` });
  let phoneB = K.page(BARE, A1, jul05, 'signs:tomato', `${jul05}T09:01:00.000Z`);
  phoneB = K.page(phoneB, A1, jul05, 'open:f1', `${jul05}T09:03:00.000Z`);
  phoneB = K.pickWorked(phoneB, A1, jul05, { week: '2027-W26', id: 'split', crop: 'tomato', answer: 'worked', at: `${jul05}T09:05:00.000Z` });
  const keepBoth = b => {
    const names = K.passed(b, A1, jul05);
    const p = K.picksOf(b, A1, jul05);
    return ['look:tomato', 'stem', 'signs:tomato', 'open:f1'].every(n => names.includes(n))
      && p.way && p.way.id === 'hold'
      && p.worked && p.worked.answer === 'worked';
  };
  const merged = [bothWays(BARE, phoneA, phoneB, keepBoth), bothWays(BARE, phoneA, phoneB, keepBoth, asFile)];
  // Reopen on one phone after both devices saw finish deletes finish cleanly on merge.
  const finished = K.page(phoneA, A1, jul05, 'finish', `${jul05}T09:10:00.000Z`);
  const reopenedA = K.reopen(finished, A1, jul05);
  const unchangedB = K.page(finished, A1, jul05, 'also', `${jul05}T09:11:00.000Z`);
  const reopenMerged = bothWays(finished, reopenedA, unchangedB, b => {
    const names = K.passed(b, A1, jul05);
    return !names.includes('finish') && names.includes('look:tomato') && names.includes('also');
  });
  const lostPage = M.verify(withBook(BARE), withBook(phoneA), withBook(BARE), withBook(BARE), { items: [] });
  const pickOnly = K.pickWay(BARE, A1, jul05, { id: 'hold', crop: 'tomato', at: `${jul05}T09:04:00.000Z` });
  const lostPick = M.verify(withBook(BARE), withBook(pickOnly), withBook(BARE), withBook(BARE), { items: [] });
  const all = K.page(K.pickWorked(phoneA, A1, jul05, { week: '2027-W26', id: 'split', crop: 'tomato', answer: 'didnt', at: `${jul05}T09:06:00.000Z` }), A1, jul05, 'finish', `${jul05}T09:12:00.000Z`);
  const shapeRes = [withBook(all), asFile(all)].map(p => SH.check(p));
  const bad = {
    walks: {
      [wk05]: {
        gardenId: A1, date: jul05,
        pages: { bogus: { at: `${jul05}T09:00:00.000Z` } },
        picks: {
          way: { id: '', crop: '', at: `${jul05}T09:01:00.000Z` },
          worked: { week: 'nope', id: '', crop: '', answer: 'fine', at: `${jul05}T09:02:00.000Z` },
          other: { id: 'x', at: `${jul05}T09:03:00.000Z` }
        }
      }
    }
  };
  const notes = guard(asFile(bad));
  const ends = ['pages.bogus', 'picks.way.id', 'picks.way.crop', 'picks.worked.week', 'picks.worked.id', 'picks.worked.crop', 'picks.worked.answer', 'picks.other'];
  return [
    merged.every(r => r[0]) && reopenMerged[0]
    && /pages/.test(lostPage) && /picks/.test(lostPick)
    && shapeRes.every(r => !r.unknown.length && !r.wrong.length) && !guard(withBook(all)).length
    && notes.every(x => x.level === 'note') && ends.every(end => notes.some(x => x.where.endsWith(end))),
    { merged, reopenMerged, lostPage, lostPick, shapeRes, notes }
  ];
});

finished = true;

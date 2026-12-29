'use strict';
// The season's record of advice (#317), without a browser: one record per house per week of what was advised, what was run and
// what the probe showed after, with the four links (js/advicelog.js); held to the plan's shape (plan_shape.cjs), noted by the
// plan guard (js/planshape.js) where it is wrong, and joined from two devices that each kept a part of one week (js/merge.js).
// The record kept through a backup and a restore is checked in a browser (advice_record_check.py).
// usage: node advice_record_test.cjs <app-dir> <plan.json: a backup's>
const path = require('path'), fs = require('fs');
const [APP, PLAN] = process.argv.slice(2);
const results = [], fail = [];
let finished = false, stopped = '';
process.on('uncaughtException', e => { stopped = String(e && e.stack || e).split('\n').slice(0, 4).join(' | '); process.exit(1); });
process.on('exit', () => { if (!finished) { results.push(`FAIL (the test stopped before its end) ${stopped}`); fail.push('(the test stopped before its end)'); } console.log(results.join('\n')); console.log(JSON.stringify({ passed: results.length - fail.length, of: results.length, failed: fail })); });
const check = (name, ok, detail) => { results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || detail === undefined ? '' : ' ' + JSON.stringify(detail).slice(0, 900)}`); if (!ok) fail.push(name); };
const refused = run => { try { run(); return false; } catch (e) { return /Enter|Choose/.test(e.message); } };
global.window = global;
require(path.join(APP, 'js/engine.js'));
const IO = require(path.join(APP, 'js/planio.js')), Lib = require(path.join(APP, 'js/library.js'));
global.LRFLibrary = global.LRFLibrary || Lib;
const A = require(path.join(APP, 'js/advicelog.js')), Shape = require(path.join(APP, 'js/planshape.js')), M = require(path.join(APP, 'js/merge.js'));
const SH = require('./plan_shape.cjs');
const farm = IO.split(JSON.parse(fs.readFileSync(PLAN, 'utf8'))).core;
// a house of the made-up farm, found on the plan: the first greenhouse that has beds
const house = farm.gardens.find(g => g.type === 'greenhouse' && farm.beds.some(b => b.gardenId === g.id));
check('the farm has a house with beds to keep a record for', !!house);
const G = house ? house.id : 'none';
const MON = '2027-05-31', WED = '2027-06-02', at = h => `2027-06-02T${h}:00:00.000Z`;
const withBook = (plan, book) => ({ ...plan, lrfNext: { ...(plan.lrfNext || {}), waterFeed: book } });

// 1. the issue's example: Week 22, advised 40 minutes on a mixed day, 40 run, moisture back to its full line by noon; one link tripped
let book = {};
book = A.advise(book, G, WED, { minutes: 40, light: 'mixed', at: at('06') });
book = A.ran(book, G, WED, { minutes: 40, at: at('07') });
book = A.after(book, G, WED, { verdict: 'right', note: 'back to its full line by noon', at: at('12') });
book = A.link(book, G, WED, 'disease', { status: 'look', note: 'three humid hours', at: at('18') });
const [week] = A.weeks(book, { gardenId: G, year: 2027 });
check('a week with one watering suggestion and one tripped link is kept with its outcome',
  !!week && week.week === '2027-W22' && week.advised === 1 && week.advisedMinutes === 40 && week.ranMinutes === 40 && week.verdicts.right === 1 && week.tripped.join() === 'disease', week);
check('one record per house per week: the days of a week share it, and the next week has its own',
  Object.keys(A.advise(book, G, MON, { minutes: 20, light: 'dull', at: at('05') }).weeks).length === 1
  && Object.keys(A.advise(book, G, '2027-06-07', { minutes: 20, light: 'dull', at: at('05') }).weeks).length === 2);
check('a week is ISO: Monday to Sunday, and the first days of January can belong to the year before',
  A.weekOf(MON) === '2027-W22' && A.weekOf('2027-06-06') === '2027-W22' && A.weekOf('2027-06-07') === '2027-W23' && A.weekOf('2027-01-01') === '2026-W53' && A.weekOf('2027-01-04') === '2027-W01');
check('a link that only says fine is kept but does not count as tripped',
  A.weeks(A.link(book, G, WED, 'salt', { status: 'fine', at: at('19') }), { gardenId: G })[0].tripped.join() === 'disease');
const season = A.tally(withBook(farm, book).lrfNext.waterFeed, { year: 2027 });
check('the season in counts: weeks kept, advice given and how it came out', season.weeks === 1 && season.advised === 1 && season.right === 1 && season.tripped === 1, season);
check('no yield, price or other figure is carried on the advice',
  !JSON.stringify(book).match(/yield|price|revenue|lb"/));
check('minutes outside 0 to a day, a kind of day, a verdict, a link or a status it does not know are refused',
  refused(() => A.advise({}, G, WED, { minutes: 1441, light: 'mixed' })) && refused(() => A.advise({}, G, WED, { minutes: -1, light: 'mixed' }))
  && refused(() => A.advise({}, G, WED, { minutes: 40, light: 'sunny' })) && refused(() => A.after({}, G, WED, { verdict: 'good' }))
  && refused(() => A.link({}, G, WED, 'wind', { status: 'look' })) && refused(() => A.link({}, G, WED, 'roots', { status: 'bad' }))
  && refused(() => A.ran({}, G, '2027-02-30', { minutes: 10 })) && refused(() => A.ran({}, '', WED, { minutes: 10 })));
check('keeping one part of a day leaves the rest of the book as it was', (() => {
  const other = { zones: { z: { id: 'z' } } }, next = A.ran(other, G, WED, { minutes: 5, at: at('07') });
  return next.zones === other.zones && Object.keys(next).sort().join() === 'weeks,zones';
})());

// 2. the plan's shape and the plan guard
const file = b => ({ ...farm, lrfNextKeep: { v: 1, keep: { waterFeed: b } } });
check('the record on the plan and in a saved file is in the plan\'s shape',
  [withBook(farm, book), file(book)].every(p => { const r = SH.check(p); return !r.unknown.length && !r.wrong.length; }), SH.check(withBook(farm, book)));
const notesOf = p => Shape.check(p).filter(x => /\.weeks\./.test(x.where));
check('a good record opens with nothing held and nothing noted', !Shape.check(withBook(farm, book)).some(x => x.level === 'hold') && notesOf(withBook(farm, book)).length === 0, notesOf(withBook(farm, book)));
const bad = JSON.parse(JSON.stringify(book));
bad.weeks[`${G}|2027-W22`].days[WED].ran.minutes = 2000;
bad.weeks[`${G}|2027-W22`].days['2027-06-31'] = {};
const noted = notesOf(file(bad));
check('minutes past a day and a day that is not on the calendar are noted, and held nowhere',
  noted.length === 2 && noted.every(x => x.level === 'note') && noted.some(x => /ran\.minutes$/.test(x.where)) && noted.some(x => /2027-06-31$/.test(x.where)), noted);

// 3. two devices editing the same week
const start = withBook(farm, {});
const mine = withBook(farm, A.ran(A.advise({}, G, WED, { minutes: 40, light: 'mixed', at: at('06') }), G, WED, { minutes: 40, at: at('07') }));
const theirs = withBook(farm, A.after(A.link({}, G, WED, 'disease', { status: 'look', at: at('18') }), G, MON, { verdict: 'short', at: at('09') }));
const joined = M.merge(start, mine, theirs);
const both = joined.ok ? A.weeks(joined.plan.lrfNext.waterFeed, { gardenId: G })[0] : null;
check('two devices editing the same week and day merge without losing either',
  !!both && both.advisedMinutes === 40 && both.ranMinutes === 40 && both.tripped.join() === 'disease' && both.verdicts.short === 1 && both.days.length === 2, joined.ok ? both : joined);
check('nothing is said of a join where the two kept different parts', joined.ok && !joined.report.items.some(x => (x.path || []).includes('weeks')), joined.ok && joined.report.items);
// the same day's advice changed on both from one start: one device the minutes, the other the kind of day. Half of each would be
// advice nobody gave (60 minutes on a bright day); taken whole, the cloud's stands and the change here is reported
const given = A.advise({}, G, WED, { minutes: 40, light: 'mixed', at: at('06') });
const ranToo = A.ran(given, G, WED, { minutes: 40, at: at('07') });
const clash = M.merge(withBook(farm, given), withBook(farm, A.advise(ranToo, G, WED, { minutes: 60, light: 'mixed', at: at('06') })), withBook(farm, A.advise(given, G, WED, { minutes: 40, light: 'bright', at: at('06') })));
const kept = clash.ok ? clash.plan.lrfNext.waterFeed.weeks[`${G}|2027-W22`].days[WED] : null;
check('the same advice changed on both: one whole advice stands, never half of each, the run stays, and it is reported',
  !!kept && kept.advised.minutes === 40 && kept.advised.light === 'bright' && kept.ran.minutes === 40 && clash.report.items.some(x => (x.path || []).includes('advised')), clash.ok ? { kept, items: clash.report.items } : clash);
const fileJoin = M.joinTexts(JSON.stringify(file({})), JSON.stringify(file(mine.lrfNext.waterFeed)), JSON.stringify(file(theirs.lrfNext.waterFeed)));
check('the same two joined as saved files keep both', fileJoin.ok && A.weeks(fileJoin.plan.lrfNextKeep.keep.waterFeed, { gardenId: G })[0].tripped.join() === 'disease' && A.weeks(fileJoin.plan.lrfNextKeep.keep.waterFeed, { gardenId: G })[0].ranMinutes === 40, fileJoin.ok ? null : fileJoin.why);
const fullDay = A.link(A.after(A.ran(given, G, WED, { minutes: 40, at: at('07') }), G, WED, { verdict: 'right', at: at('12') }), G, WED, 'disease', { status: 'look', at: at('18') });
const correctedDay = A.advise(fullDay, G, WED, { minutes: 55, light: 'bright', at: at('06') });
const removedDay = JSON.parse(JSON.stringify(fullDay));
delete removedDay.weeks[`${G}|2027-W22`].days[WED].advised;
const keepA = M.merge(withBook(farm, fullDay), withBook(farm, removedDay), withBook(farm, correctedDay));
const keepB = M.merge(withBook(farm, fullDay), withBook(farm, correctedDay), withBook(farm, removedDay));
const dayA = keepA.ok ? keepA.plan.lrfNext.waterFeed.weeks[`${G}|2027-W22`].days[WED] : null;
const dayB = keepB.ok ? keepB.plan.lrfNext.waterFeed.weeks[`${G}|2027-W22`].days[WED] : null;
check('a day corrected on one device and removed on the other stays as corrected in both join orders',
  keepA.ok && keepB.ok && dayA && dayB && dayA.advised && dayA.advised.minutes === 55 && dayB.advised && dayB.advised.minutes === 55
  && keepA.report.items.some(x => x.kind === 'kept' && x.removedBy === 'mine')
  && keepB.report.items.some(x => x.kind === 'kept' && x.removedBy === 'theirs'),
  { dayA, dayB, a: keepA.report && keepA.report.items, b: keepB.report && keepB.report.items, why: [keepA.why, keepB.why] });
const draw = { gardenId: G, source: 'shared', verdict: 'Possible', draw: { high: true, percent: 145, at: MON + 'T09:00:00Z' } };
const rise = { gardenId: G, source: 'shared', verdict: 'Possible', signs: [{ kind: 'rise', at: at('09') }] };
const firstDismissal = A.notALeak({}, draw, MON, MON + 'T10:00:00Z');
const secondDismissal = A.notALeak({}, rise, WED, at('10'));
const dismissals = (a, b) => M.merge(start, withBook(farm, a), withBook(farm, b)).plan.lrfNext.waterFeed;
check('both leak dismissals survive in one week on one device or two and keep the wider limit',
  [A.notALeak(firstDismissal, rise, WED, at('10')), dismissals(firstDismissal, secondDismissal), dismissals(secondDismissal, firstDismissal)]
    .every(b => A.leakAnswers(b).filter(x => x.source === 'shared').map(x => x.percent).sort().join() === '0,145'));
const parsedAnswers = A.leakAnswers(A.notALeak(firstDismissal, rise, WED, at('10'))).filter(x => x.source === 'shared');
const drawAns = parsedAnswers.find(x => x.kind === 'draw');
const riseAns = parsedAnswers.find(x => x.kind === 'rise');
check('leak answers keep the dismissed observation time and sign kind',
  !!drawAns && drawAns.observed === Date.parse(MON + 'T09:00:00Z') && drawAns.percent === 145
  && !!riseAns && riseAns.observed === Date.parse(at('09')) && riseAns.percent === 0, parsedAnswers);

// 4. the answer to a new feed recipe (#856)
const RECIPE = { b: { 'hydroponic-5-11-26': 1.625, 'potassium-nitrate': 0.0625 } };
const recipeSaid = (on, fate, hour, more = {}) => A.answerFeed(on, G, WED, { dosatronId: 'd1', fate, from: 'as it is', to: 'as suggested', recipe: RECIPE, basis: 'one', seen: ['lab:s1:K'], at: at(hour), ...more });
const said = recipeSaid({}, 'approved', '08'), denied = recipeSaid(said, 'declined', '09');
check('the answer to a new feed recipe keeps the recipe and what it rested on; the last one stands, and none does once it is taken back',
  A.feedAnswer(said, 'd1').recipe.b['potassium-nitrate'] === 0.0625 && A.feedAnswer(said, 'd1').seen.join() === 'lab:s1:K' && A.feedAnswer(denied, 'd1').fate === 'declined'
  && A.feedAnswer(recipeSaid(denied, 'open', '10'), 'd1') === null && A.feedAnswer(said, 'd2') === null && !SH.check(withBook(farm, denied)).wrong.length, A.feedAnswers(denied, 'd1'));
check('a recipe with no pounds, a tank a pair does not have or nothing it rests on is refused',
  [{ recipe: {} }, { recipe: { b: { x: -1 } } }, { recipe: { c: { x: 1 } } }, { basis: 'a guess' }, { dosatronId: '' }].every(more => refused(() => recipeSaid({}, 'approved', '08', more))));
const twoSaid = (a, b) => A.feedAnswer(M.merge(start, withBook(farm, a), withBook(farm, b)).plan.lrfNext.waterFeed, 'd1')?.fate;
check('a yes on one device and a later no on another: the later answer stands whichever is taken in',
  twoSaid(said, recipeSaid({}, 'declined', '09')) === 'declined' && twoSaid(recipeSaid({}, 'declined', '09'), said) === 'declined', [twoSaid(said, recipeSaid({}, 'declined', '09')), twoSaid(recipeSaid({}, 'declined', '09'), said)]);
finished = true;

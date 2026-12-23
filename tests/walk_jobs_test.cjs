'use strict';
// Walk jobs (#1174): every job from a walk is one row in waterFeed.tasks, never a second store.
// usage: node walk_jobs_test.cjs <app-dir> <plan.json>
const path = require('path');
const fs = require('fs');
const [APP, PLAN] = process.argv.slice(2);
const results = [];
const fail = [];
let finished = false;
let stopped = '';
process.on('uncaughtException', e => {
  stopped = String((e && e.stack) || e).split('\n').slice(0, 4).join(' | ');
  process.exit(1);
});
process.on('exit', () => {
  if (!finished) {
    results.push(`FAIL (the test stopped before its end) ${stopped}`);
    fail.push('(the test stopped before its end)');
  }
  console.log(results.join('\n'));
  console.log(JSON.stringify({ passed: results.length - fail.length, of: results.length, failed: fail }));
  if (fail.length) {
    process.exitCode = 1;
  }
});
function check(name, run) {
  let ok = false;
  let detail;
  try {
    const out = run();
    [ok, detail] = Array.isArray(out) ? out : [out];
  } catch (e) {
    ok = false;
    detail = String(e.stack || e).split('\n').slice(0, 3).join(' | ');
  }
  results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || detail === undefined ? '' : ' ' + JSON.stringify(detail).slice(0, 500)}`);
  if (!ok) {
    fail.push(name);
  }
}

global.window = global;
const req = f => require(path.join(path.resolve(APP), 'js', f));
const Lib = req('library.js');
const E = req('engine.js');
const IO = req('planio.js');
global.LRFLibrary = global.LRFLibrary || Lib;
const F = req('farmcore.js');
const K = req('walklog.js');
const J = req('walkjobs.js');
const Shape = req('planshape.js');
const M = req('merge.js');
const SH = require('./plan_shape.cjs');

const farm = IO.split(JSON.parse(fs.readFileSync(PLAN, 'utf8'))).core;
const eng = E.create(farm, Lib);
const A1 = 'g-house-a';
const HB = 'g-house-b';
const bedsA = farm.beds.filter(b => b.gardenId === A1).map(b => b.id);
const [bedA1, bedA2, bedA3, bedA4] = bedsA;
const bedsB = farm.beds.filter(b => b.gardenId === HB).map(b => b.id);
const [bedB1] = bedsB;
const tomatoes = F.units(eng, A1, '2027-06-28').climate.occupants.filter(o => o.crop === 'tomato');
const [P1] = tomatoes.map(o => o.plantingId);
const BARE = { zones: { zA: { id: 'zA', gardenId: A1, beds: [bedA2, bedA3, bedA4] }, zB: { id: 'zB', gardenId: HB, beds: [bedB1] } } };
const EMPTY = { ...farm, lrfNext: { ...(farm.lrfNext || {}) } };
delete EMPTY.lrfNext.waterFeed;
const withBook = book => ({ ...EMPTY, lrfNext: { ...EMPTY.lrfNext, waterFeed: book } });
const asFile = book => ({ ...farm, lrfNextKeep: { v: 1, keep: { waterFeed: book } } });
const bookOf = plan => (plan.lrfNextKeep ? plan.lrfNextKeep.keep.waterFeed : plan.lrfNext.waterFeed);
const guard = plan => Shape.check(plan, { crops: Lib.crops });
const bothWays = (start, a, b, ok, wrap = withBook) => {
  const r1 = M.merge(wrap(start), wrap(a), wrap(b));
  const r2 = M.merge(wrap(start), wrap(b), wrap(a));
  return [r1.ok && r2.ok && ok(bookOf(r1.plan)) && ok(bookOf(r2.plan)), { r1: r1.ok ? 'ok' : r1.why, r2: r2.ok ? 'ok' : r2.why }];
};

// 1. Expected example from #1174
check('#1174 example: June 28 gives four jobs, two ticked Wednesday, July 5 What got done lists the other two, ticking one leaves the last once still dated June 28', () => {
  const jun28 = '2027-06-28';
  const jun30 = '2027-06-30';
  const jul05 = '2027-07-05';
  let b = K.plant(BARE, A1, jun28, { plantingId: P1, headScale: 1, signs: ['shoot'], at: `${jun28}T09:00:00.000Z` });
  b = K.problem(b, A1, jun28, { id: 'lm-1', code: 'leafMold', places: [{ bedId: bedA3, spot: 'middle' }], severity: 'patches', at: `${jun28}T09:05:00.000Z` });
  b = K.problem(b, A1, jun28, { id: 'k-1', code: 'kDef', places: [{ bedId: bedA2, spot: 'door' }], severity: 'few', at: `${jun28}T09:06:00.000Z` });
  const rows28 = J.jobsOf(b, A1, jun28, {
    move: { id: 'leaf', crop: 'full', cropLabel: 'full size' },
    beds: farm.beds
  });
  b = J.keepJobs(b, A1, jun28, rows28, `${jun28}T09:30:00.000Z`);
  // Tick two on Wednesday (from Today)
  b = K.tick(b, J.jobId(A1, jun28, 'move:leaf'), jun30, `${jun30}T12:00:00.000Z`);
  b = K.tick(b, J.jobId(A1, jun28, 'sign:shoot'), jun30, `${jun30}T12:05:00.000Z`);
  // July 5: "What got done?" lists the other two
  const due05 = J.dueJobs(b, A1, jul05);
  // Tick one of them on July 5 (leaf mold)
  b = K.tick(b, J.jobId(A1, jun28, 'find:lm-1'), jul05, `${jul05}T08:30:00.000Z`);
  // July 5 finishes and asks for k-1 again (still open from June 28) plus a fresh move
  const rows05 = [
    { key: 'sample:k-1', text: 'Take a tissue sample', note: 'Looks like low potassium', bedId: bedA2 },
    { key: 'move:more', text: 'Leave 5 fruit on each new cluster', note: 'This week’s move, full size', bedId: null }
  ];
  b = J.keepJobs(b, A1, jul05, rows05, `${jul05}T09:30:00.000Z`);
  const sampleTasks = K.tasks(b).filter(t => t.from && t.from.key === 'sample:k-1');
  const openTasks = K.tasks(b).filter(t => !t.done && t.gardenId === A1);
  return [
    rows28.length === 4
    && rows28.map(r => r.key).join() === ['move:leaf', 'sign:shoot', 'find:lm-1', 'sample:k-1'].join()
    && due05.length === 2
    && due05.map(t => t.from.key).sort().join() === ['find:lm-1', 'sample:k-1'].join()
    && sampleTasks.length === 1
    && sampleTasks[0].id === J.jobId(A1, jun28, 'sample:k-1')
    && sampleTasks[0].created === jun28
    && sampleTasks[0].from.walk === `${A1}|${jun28}`
    && openTasks.length === 2
    && openTasks.some(t => t.id === J.jobId(A1, jul05, 'move:more')),
    { rows28, due05: due05.map(t => t.id), sampleTasks, openTasks: openTasks.map(t => t.id) }
  ];
});

// 2. All key types, turgorReading.roots correction, week.jobs work: rows, leaks excluded from jobsOf & dueJobs
check('#1174 jobsOf covers all keys, follows turgorReading.roots not every limp, includes week.jobs as work:, and leaves leaks on their own card', () => {
  const jun21 = '2027-06-21';
  const jun28 = '2027-06-28';
  let b = K.problem(BARE, A1, jun21, { id: 'th-old', code: 'thrips', places: [{ bedId: bedA2, spot: 'door' }], severity: 'few', at: `${jun21}T09:00:00.000Z` });
  b = K.answer(b, A1, jun28, { walk: `${A1}|${jun21}`, find: 'th-old', answer: 'worse', at: `${jun28}T09:00:00.000Z` });
  // Dry-ground limp should NOT give roots job; wet-ground limp SHOULD give roots job
  b = K.turgor(b, A1, jun28, { crop: 'cherry', answer: 'limp', hot: true, meters: [{ zoneId: 'zA', bedId: bedA2, band: 'Too dry', wetEvenings: 0 }], at: `${jun28}T09:02:00.000Z` });
  b = K.turgor(b, A1, jun28, { crop: 'tomato', answer: 'limp', hot: false, meters: [{ zoneId: 'zA', bedId: bedA3, band: 'Too wet', wetEvenings: 3 }], at: `${jun28}T09:03:00.000Z` });
  b = K.soil(b, A1, jun28, { zoneId: 'zA', bedId: bedA3, spot: 'middle', feel: 'dry', at: `${jun28}T09:04:00.000Z` });
  b = K.soil(b, A1, jun28, { zoneId: 'zA', bedId: bedA4, spot: 'back', feel: 'wet', at: `${jun28}T09:05:00.000Z` });
  b = K.problem(b, A1, jun28, { id: 'unk-1', code: 'unknown', places: [{ bedId: bedA2, spot: 'middle' }], photos: ['p1'], at: `${jun28}T09:06:00.000Z` });
  b = K.problem(b, A1, jun28, { id: 'dry-1', code: 'drySpot', places: [{ bedId: bedA2, spot: 'back' }], at: `${jun28}T09:07:00.000Z` });
  b = K.problem(b, A1, jun28, { id: 'pud-1', code: 'puddle', places: [{ bedId: bedA4, spot: 'door' }], at: `${jun28}T09:08:00.000Z` });
  b = K.problem(b, A1, jun28, { id: 'cank-1', code: 'bacterialCanker', places: [{ bedId: bedA4, spot: 'middle' }], severity: 'few', at: `${jun28}T09:09:00.000Z` });
  b = K.problem(b, A1, jun28, { id: 'drop-1', code: 'blossomDrop', places: [{ bedId: bedA3, spot: 'door' }], at: `${jun28}T09:10:00.000Z` });
  b = K.drain(b, A1, jun28, 'cuke', { inOz: 20, outOz: 1, at: `${jun28}T09:11:00.000Z` });
  b = K.drain(b, A1, jun28, 'pepper', { inOz: 20, outOz: 6, at: `${jun28}T09:12:00.000Z` });
  // Leak keeps its own To do, not a walk job
  b = K.leak(b, A1, jun28, { id: 'lk-1', zoneId: 'zA', result: 'found', bedId: bedA2, spot: 'door', kind: 'tape', at: `${jun28}T09:13:00.000Z` });
  const rows = J.jobsOf(b, A1, jun28, {
    week: { jobs: [{ id: 'suckers', crop: 'tomato', label: 'Remove suckers', because: 'every week' }] },
    move: { id: 'drier', crop: 'full', by: 'Water' },
    beds: farm.beds
  });
  const byKey = Object.fromEntries(rows.map(r => [r.key, r]));
  // Sample taken suppresses sample:<id> job
  const withSample = K.sample(b, A1, jun28, { find: 'cank-1', kind: 'disease', lab: 'UMass', at: `${jun28}T09:20:00.000Z` });
  const rowsWithSample = J.jobsOf(withSample, A1, jun28, {});
  return [
    !byKey['move:drier']
    && byKey['work:suckers:tomato'] && byKey['work:suckers:tomato'].text === 'Remove suckers'
    && !byKey['roots:cherry']
    && byKey['roots:tomato'] && byKey['roots:tomato'].bedId === bedA3
    && byKey[`soil:${bedA3}|middle`] && byKey[`soil:${bedA3}|middle`].text === 'Check the drip line'
    && byKey[`soil:${bedA4}|back`] && byKey[`soil:${bedA4}|back`].text === 'Reseat the soil meter'
    && byKey['find:th-old'] && byKey['find:th-old'].text === 'Treat the thrips'
    && byKey['find:dry-1'] && byKey['find:dry-1'].text === 'Check the drip at the dry spot'
    && byKey['find:pud-1'] && byKey['find:pud-1'].text === 'Find where the puddle comes from'
    && byKey['name:unk-1'] && byKey['name:unk-1'].text === 'Name what’s in the photos'
    && byKey['sample:cank-1'] && byKey['sample:cank-1'].text === 'Send a canker sample to a lab'
    && !rowsWithSample.some(r => r.key === 'sample:cank-1')
    && byKey['set:house'] && byKey['set:house'].text === 'Keep every fruit that sets'
    && byKey['drain:cuke'] && byKey['drain:cuke'].text === 'Water 1 minute longer'
    && byKey['drain:pepper'] && byKey['drain:pepper'].text === 'Water 1 minute less'
    && !rows.some(r => r.key.includes('lk-1')),
    { keys: rows.map(r => r.key) }
  ];
});

// 3. keepJobs prune, never touch ticked, keep grower's rewording, dueJobs order & own To dos & open leak exclusion, jobReplies
check('#1174 keepJobs prunes unticked dropped jobs, protects ticked jobs and edited words, dueJobs orders walk jobs before own To dos excluding open leaks, and jobReplies reads ticked work jobs', () => {
  const jun21 = '2027-06-21';
  const jun28 = '2027-06-28';
  const jul05 = '2027-07-05';
  let b = J.keepJobs(BARE, A1, jun21, [
    { key: 'work:suckers:tomato', text: 'Remove suckers', note: 'every week', bedId: null },
    { key: 'sign:shoot', text: 'Snap the suckers off the clusters', note: '', bedId: null }
  ], `${jun21}T09:00:00.000Z`);
  // Own To do for House A and open leak on June 21
  b = K.task(b, { id: 'own-a', text: 'Fix the door latch', gardenId: A1, date: jun21, at: `${jun21}T09:10:00.000Z` });
  b = K.task(b, { id: 'own-b', text: 'House B todo', gardenId: HB, date: jun21, at: `${jun21}T09:11:00.000Z` });
  b = K.leak(b, A1, jun21, { id: 'lk-open', zoneId: 'zA', result: 'found', bedId: bedA2, spot: 'door', kind: 'fitting', at: `${jun21}T09:12:00.000Z` });
  // June 28 walk adds two jobs, grower rewords one and ticks the other, then finishes again without either job
  b = J.keepJobs(b, A1, jun28, [
    { key: 'work:lowerLeaves:tomato', text: 'Take lower leaves', note: 'damp air', bedId: null },
    { key: 'move:leaf', text: 'Take 2 extra leaves a plant', note: 'This week’s move', bedId: null }
  ], `${jun28}T09:00:00.000Z`);
  const lowerId = J.jobId(A1, jun28, 'work:lowerLeaves:tomato');
  const moveId = J.jobId(A1, jun28, 'move:leaf');
  // Reword lowerId and tick it; leave moveId unticked
  b = K.task(b, { id: lowerId, text: 'Take lower leaves on beds 2 to 4', at: `${jun28}T10:00:00.000Z` });
  b = K.tick(b, lowerId, '2027-06-29', `${jun28}T11:00:00.000Z`);
  // Finish again with empty rows: moveId (unticked) is removed, lowerId (ticked) stays untouched with edited words and from
  b = J.keepJobs(b, A1, jun28, [], `${jun28}T12:00:00.000Z`);
  // Reword sign:shoot and make sure finish with sign:shoot keeps edited words and original from
  const shootId = J.jobId(A1, jun21, 'sign:shoot');
  b = K.task(b, { id: shootId, text: 'Pull cluster shoots before Friday', from: { walk: `${A1}|${jul05}`, key: 'tampered' }, at: `${jun21}T13:00:00.000Z` });
  // dueJobs on July 5: open walk jobs before July 5 oldest first, then own To dos for House A, no open leak, no House B
  const due = J.dueJobs(b, A1, jul05);
  const replies = J.jobReplies(b, A1);
  return [
    !b.tasks[moveId]
    && Boolean(b.tasks[lowerId]) && b.tasks[lowerId].body.text === 'Take lower leaves on beds 2 to 4'
    && b.tasks[lowerId].tick.on === '2027-06-29'
    && b.tasks[shootId].body.text === 'Pull cluster shoots before Friday'
    && b.tasks[shootId].from.walk === `${A1}|${jun21}` && b.tasks[shootId].from.key === 'sign:shoot'
    && due.map(t => t.id).join() === [shootId, J.jobId(A1, jun21, 'work:suckers:tomato'), 'own-a'].join()
    && !due.some(t => t.id === 'lk-open' || t.id === 'own-b')
    && replies.length === 1 && replies[0].id === 'lowerLeaves' && replies[0].crop === 'tomato' && replies[0].reply === 'done' && replies[0].date === '2027-06-29',
    { due: due.map(t => t.id), replies, shootFrom: b.tasks[shootId].from }
  ];
});

// 4. Two phones finishing the same walk -> one of each job; tick on one + reword on other both stand; shape & guard hold
check('#1174 two phones finishing the same walk keep one of each job, a tick and a rewording both stand, and shape/guard hold', () => {
  const jun28 = '2027-06-28';
  const rows = [
    { key: 'sign:shoot', text: 'Snap the suckers off the clusters', note: '', bedId: null },
    { key: 'work:suckers:tomato', text: 'Remove suckers', note: 'every week', bedId: null }
  ];
  const p1Finish = J.keepJobs(BARE, A1, jun28, rows, `${jun28}T09:00:00.000Z`);
  const p2Finish = J.keepJobs(BARE, A1, jun28, rows, `${jun28}T09:01:00.000Z`);
  const sameWalkMerge = [
    bothWays(BARE, p1Finish, p2Finish, b => Object.keys(b.tasks).length === 2),
    bothWays(BARE, p1Finish, p2Finish, b => Object.keys(b.tasks).length === 2, asFile)
  ];
  const shootId = J.jobId(A1, jun28, 'sign:shoot');
  const ticked = K.tick(p1Finish, shootId, '2027-06-29', `${jun28}T12:00:00.000Z`);
  const reworded = K.task(p1Finish, { id: shootId, text: 'Snap cluster suckers by noon', at: `${jun28}T12:05:00.000Z` });
  const tickAndWord = bothWays(p1Finish, ticked, reworded, b =>
    b.tasks[shootId].tick.on === '2027-06-29'
    && b.tasks[shootId].body.text === 'Snap cluster suckers by noon'
    && b.tasks[shootId].from.walk === `${A1}|${jun28}`
    && b.tasks[shootId].from.key === 'sign:shoot'
  );
  const shapeRes = [withBook(ticked), asFile(ticked)].map(p => SH.check(p));
  const badFrom = {
    tasks: {
      bad: {
        id: 'bad',
        source: 'farmer',
        created: jun28,
        from: { walk: 'no-day', key: '' },
        body: { text: 'Do thing', at: `${jun28}T09:00:00.000Z` }
      }
    }
  };
  const notes = guard(asFile(badFrom));
  return [
    sameWalkMerge.every(r => r[0])
    && tickAndWord[0]
    && shapeRes.every(r => !r.unknown.length && !r.wrong.length)
    && !guard(withBook(ticked)).length
    && notes.length === 1 && notes[0].level === 'note' && notes[0].where.endsWith('bad.from'),
    { sameWalkMerge, tickAndWord, shapeRes, guardOk: guard(withBook(ticked)), notes }
  ];
});

finished = true;

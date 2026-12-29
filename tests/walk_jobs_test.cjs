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
const FW = req('farmweek.js');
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
  b = K.tick(b, J.jobId(A1, jun28, 'move:leaf:full', 'Take 2 extra leaves a plant'), jun30, `${jun30}T12:00:00.000Z`);
  b = K.tick(b, J.jobId(A1, jun28, 'sign:shoot', 'Snap the suckers off the clusters'), jun30, `${jun30}T12:05:00.000Z`);
  // July 5: "What got done?" lists the other two
  const due05 = J.dueJobs(b, A1, jul05);
  // Tick one of them on July 5 (leaf mold)
  b = K.tick(b, J.jobId(A1, jun28, 'find:lm-1', 'Take off the moldy leaves'), jul05, `${jul05}T08:30:00.000Z`);
  // July 5 finishes and asks for k-1 again (still open from June 28) plus a fresh move
  const rows05 = [
    { key: 'sample:k-1', text: 'Take a tissue sample', note: 'Looks like low potassium', bedId: bedA2 },
    { key: 'move:more:full', text: 'Leave 5 fruit on each new cluster', note: 'This week’s move, full size', bedId: null }
  ];
  b = J.keepJobs(b, A1, jul05, rows05, `${jul05}T09:30:00.000Z`);
  const storedSampleIds = Object.keys(b.tasks).filter(id => b.tasks[id].from && b.tasks[id].from.key === 'sample:k-1');
  const sampleTasks = K.tasks(b).filter(t => t.from && t.from.key === 'sample:k-1');
  const openTasks = K.tasks(b).filter(t => !t.done && t.gardenId === A1);
  return [
    rows28.length === 4
    && rows28.map(r => r.key).join() === ['move:leaf:full', 'sign:shoot', 'find:lm-1', 'sample:k-1'].join()
    && due05.length === 2
    && due05.map(t => t.from.key).sort().join() === ['find:lm-1', 'sample:k-1'].join()
    && storedSampleIds.length === 1
    && sampleTasks.length === 1
    && sampleTasks[0].id === J.jobId(A1, jun28, 'sample:k-1', 'Take a tissue sample')
    && sampleTasks[0].created === jun28
    && sampleTasks[0].from.walk === `${A1}|${jun28}`
    && openTasks.length === 2
    && openTasks.some(t => t.id === J.jobId(A1, jul05, 'move:more:full', 'Leave 5 fruit on each new cluster')),
    { rows28, due05: due05.map(t => t.id), storedSampleIds, sampleTasks, openTasks: openTasks.map(t => t.id) }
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
    !byKey['move:drier'] && !byKey['move:drier:full']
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
  // June 28 walk adds three jobs: one reworded & ticked, one ticked unedited, and one unticked unedited, then finishes again without them
  b = J.keepJobs(b, A1, jun28, [
    { key: 'work:lowerLeaves:tomato', text: 'Take lower leaves', note: 'damp air', bedId: null },
    { key: 'set:tomato', text: 'Keep every fruit that sets', note: 'Flowers are dropping', bedId: null },
    { key: 'move:leaf:full', text: 'Take 2 extra leaves a plant', note: 'This week’s move', bedId: null }
  ], `${jun28}T09:00:00.000Z`);
  const lowerId = J.jobId(A1, jun28, 'work:lowerLeaves:tomato', 'Take lower leaves');
  const setId = J.jobId(A1, jun28, 'set:tomato', 'Keep every fruit that sets');
  const moveId = J.jobId(A1, jun28, 'move:leaf:full', 'Take 2 extra leaves a plant');
  // Reword lowerId and tick it; tick setId without editing; leave moveId unticked
  b = K.task(b, { id: lowerId, text: 'Take lower leaves on beds 2 to 4', at: `${jun28}T10:00:00.000Z` });
  b = K.tick(b, lowerId, '2027-06-29', `${jun28}T11:00:00.000Z`);
  b = K.tick(b, setId, '2027-06-29', `${jun28}T11:05:00.000Z`);
  // Finish again with empty rows: moveId (unticked, unedited) is removed, lowerId and setId (ticked) stay untouched
  b = J.keepJobs(b, A1, jun28, [], `${jun28}T12:00:00.000Z`);
  // Reword sign:shoot and make sure finish with sign:shoot keeps edited words and original from
  const shootId = J.jobId(A1, jun21, 'sign:shoot', 'Snap the suckers off the clusters');
  b = K.task(b, { id: shootId, text: 'Pull cluster shoots before Friday', from: { walk: `${A1}|${jul05}`, key: 'tampered' }, at: `${jun21}T13:00:00.000Z` });
  // dueJobs on July 5: open walk jobs before July 5 oldest first, then own To dos for House A, no open leak, no House B
  const due = J.dueJobs(b, A1, jul05);
  const replies = J.jobReplies(b, A1);
  return [
    !b.tasks[moveId]
    && Boolean(b.tasks[lowerId]) && b.tasks[lowerId].body.text === 'Take lower leaves on beds 2 to 4'
    && b.tasks[lowerId].tick.on === '2027-06-29'
    && Boolean(b.tasks[setId]) && b.tasks[setId].tick.on === '2027-06-29' && !b.tasks[setId].body
    && b.tasks[shootId].body.text === 'Pull cluster shoots before Friday'
    && b.tasks[shootId].from.walk === `${A1}|${jun21}` && b.tasks[shootId].from.key === 'sign:shoot'
    && due.map(t => t.id).join() === [shootId, J.jobId(A1, jun21, 'work:suckers:tomato', 'Remove suckers'), 'own-a'].join()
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
  const shootId = J.jobId(A1, jun28, 'sign:shoot', 'Snap the suckers off the clusters');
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

// 5. Write-once walk jobs: same words stand with bed; reversed words replace unedited or bed-only rows, keep reworded rows beside new ones, survive offline tick vs Finish in both orders/forms, handle renamed finds across walks, and key move: by crop
check('#1448 by a meter that read above the others dry soil asks for a reseat, and damp soil for nothing; by a low one it stays the other way round', () => {
  const day = '2027-06-28', jobs = (others, feel) => J.jobsOf(K.soil(BARE, A1, day, { bedId: bedA3, spot: 'middle', feel, meter: { pctFull: 64, dryLine: 35, others }, at: `${day}T09:00:00.000Z` }), A1, day, { beds: farm.beds }).map(j => j.text);
  const said = [31, 97].map(others => ['dry', 'moist', 'wet'].map(feel => jobs(others, feel)[0] || null));
  return [JSON.stringify(said) === JSON.stringify([['Reseat the soil meter', null, null], ['Check the drip line', 'Reseat the soil meter', 'Reseat the soil meter']]), said];
});
check('#1174 write-once walk jobs never rewrite existing rows, replace unedited or bed-only outdated instructions, keep reworded jobs and offline ticks beside new instructions, handle renamed finds, and key move: by crop', () => {
  const jun28 = '2027-06-28';
  const jul03 = '2027-07-03';
  const jul05 = '2027-07-05';
  const jul12 = '2027-07-12';
  const drainLong28 = J.jobId(A1, jun28, 'drain:cuke', 'Water 1 minute longer');
  const drainLess28 = J.jobId(A1, jun28, 'drain:cuke', 'Water 1 minute less');
  const drainLess05 = J.jobId(A1, jul05, 'drain:cuke', 'Water 1 minute less');

  // Start: June 28 drains 1/20 oz ("Water 1 minute longer")
  let startDrain = K.drain(BARE, A1, jun28, 'cuke', { inOz: 20, outOz: 1, at: `${jun28}T09:00:00.000Z` });
  startDrain = J.keepJobs(startDrain, A1, jun28, J.jobsOf(startDrain, A1, jun28), `${jun28}T09:10:00.000Z`);

  // Write-once invariant: K.walkTask called on an existing row leaves it unchanged
  const afterRewriteTry = K.walkTask(startDrain, {
    id: drainLong28,
    text: 'Water 1 minute less',
    gardenId: A1,
    date: jul05,
    from: { walk: `${A1}|${jul05}`, key: 'drain:cuke' },
    at: `${jul05}T09:10:00.000Z`
  });

  // Same-day drain reversal (1/20 -> 6/20 on June 28): old row pruned, new row written under new id
  let bSameDay = K.drain(startDrain, A1, jun28, 'cuke', { inOz: 20, outOz: 6, at: `${jun28}T09:20:00.000Z` });
  bSameDay = J.keepJobs(bSameDay, A1, jun28, J.jobsOf(bSameDay, A1, jun28), `${jun28}T09:25:00.000Z`);

  // Bed-only edit on June 28:
  const withBed = K.task(startDrain, { id: drainLong28, bedId: bedA3, at: `${jun28}T10:00:00.000Z` });
  // (a) Same words on July 5 (still 1/20 oz): June 28 row stands with original day AND bed, nothing new written
  let bBedSame = K.drain(withBed, A1, jul05, 'cuke', { inOz: 20, outOz: 1, at: `${jul05}T09:00:00.000Z` });
  bBedSame = J.keepJobs(bBedSame, A1, jul05, J.jobsOf(bBedSame, A1, jul05), `${jul05}T09:10:00.000Z`);
  // (b) Reversed words on July 5 (6/20 oz -> "Water 1 minute less"): June 28 bed-only row is taken out, July 5 less row is written
  let bBedFlip = K.drain(withBed, A1, jul05, 'cuke', { inOz: 20, outOz: 6, at: `${jul05}T09:00:00.000Z` });
  bBedFlip = J.keepJobs(bBedFlip, A1, jul05, J.jobsOf(bBedFlip, A1, jul05), `${jul05}T09:10:00.000Z`);
  const dueBedFlip = J.dueJobs(bBedFlip, A1, jul12);

  // Grower reworded June 28 text ("Check cuke drippers by hand"); July 5 reverses to 6/20 oz -> BOTH rows stay open and visible (not hidden by folding)
  const rewordPhone = K.task(startDrain, { id: drainLong28, text: 'Check cuke drippers by hand', at: `${jul03}T10:00:00.000Z` });
  let bRewordFlip = K.drain(rewordPhone, A1, jul05, 'cuke', { inOz: 20, outOz: 6, at: `${jul05}T09:00:00.000Z` });
  bRewordFlip = J.keepJobs(bRewordFlip, A1, jul05, J.jobsOf(bRewordFlip, A1, jul05), `${jul05}T09:10:00.000Z`);
  const tasksRewordFlip = K.tasks(bRewordFlip);
  const dueRewordFlip = J.dueJobs(bRewordFlip, A1, jul12);

  // Finding 3: Phone A offline ticks June 28 "Water 1 minute longer" on July 3; Phone B finishes July 5 with 6/20 oz ("Water 1 minute less")
  // Joined in both orders and in both forms (withBook, asFile): June 28 stays ticked July 3 with "Water 1 minute longer", beside open July 5 "Water 1 minute less"
  const phoneATick = K.tick(startDrain, drainLong28, jul03, `${jul03}T10:00:00.000Z`);
  let phoneBFinish = K.drain(startDrain, A1, jul05, 'cuke', { inOz: 20, outOz: 6, at: `${jul05}T09:00:00.000Z` });
  phoneBFinish = J.keepJobs(phoneBFinish, A1, jul05, J.jobsOf(phoneBFinish, A1, jul05), `${jul05}T09:10:00.000Z`);
  const checkTickVsFinish = b => {
    const all = K.tasks(b);
    const oldRow = all.find(t => t.id === drainLong28);
    const newRow = all.find(t => t.id === drainLess05);
    const due = J.dueJobs(b, A1, jul12);
    const sh = SH.check(withBook(b));
    return all.length === 2
      && oldRow && oldRow.text === 'Water 1 minute longer' && oldRow.done === jul03
      && newRow && newRow.text === 'Water 1 minute less' && newRow.done === null
      && due.length === 1 && due[0].id === drainLess05 && due[0].text === 'Water 1 minute less'
      && !sh.unknown.length && !sh.wrong.length && !guard(withBook(b)).length;
  };
  const syncTickVsFinish = [
    bothWays(startDrain, phoneATick, phoneBFinish, checkTickVsFinish),
    bothWays(startDrain, phoneATick, phoneBFinish, checkTickVsFinish, asFile)
  ];

  // Two-phone sync of reword on Phone A vs reversed Finish on Phone B -> both stay open, neither folded away
  const checkRewordVsFinish = b => {
    const all = K.tasks(b);
    const due = J.dueJobs(b, A1, jul12);
    return all.length === 2 && due.length === 2
      && due.some(t => t.id === drainLong28 && t.text === 'Check cuke drippers by hand')
      && due.some(t => t.id === drainLess05 && t.text === 'Water 1 minute less');
  };
  const syncRewordVsFinish = [
    bothWays(startDrain, rewordPhone, phoneBFinish, checkRewordVsFinish),
    bothWays(startDrain, rewordPhone, phoneBFinish, checkRewordVsFinish, asFile)
  ];

  // Find renamed between two walks (thrips -> aphids under one key find:p1): old unedited job removed, new job written
  let bRename = K.problem(BARE, A1, jun28, { id: 'p1', code: 'thrips', places: [{ bedId: bedA2, spot: 'door' }], severity: 'patches', at: `${jun28}T09:00:00.000Z` });
  bRename = J.keepJobs(bRename, A1, jun28, J.jobsOf(bRename, A1, jun28, { beds: farm.beds }), `${jun28}T09:10:00.000Z`);
  bRename = K.name(bRename, A1, jun28, 'p1', { code: 'aphids', by: 'grower', at: `${jul05}T08:50:00.000Z` });
  bRename = K.answer(bRename, A1, jul05, { walk: `${A1}|${jun28}`, find: 'p1', answer: 'same', at: `${jul05}T09:00:00.000Z` });
  bRename = J.keepJobs(bRename, A1, jul05, J.jobsOf(bRename, A1, jul05, { beds: farm.beds }), `${jul05}T09:10:00.000Z`);
  const thripsId = J.jobId(A1, jun28, 'find:p1', 'Treat the thrips');
  const aphidsId = J.jobId(A1, jul05, 'find:p1', 'Treat the aphids');
  const dueRename = J.dueJobs(bRename, A1, jul12);

  // Soil flip across walks: dry (Check the drip line) -> wet (Reseat the soil meter)
  const soilKey = `soil:${bedA3}|middle`;
  const soilDry28 = J.jobId(A1, jun28, soilKey, 'Check the drip line');
  const soilWet05 = J.jobId(A1, jul05, soilKey, 'Reseat the soil meter');
  let bSoil = K.soil(BARE, A1, jun28, { zoneId: 'zA', bedId: bedA3, spot: 'middle', feel: 'dry', at: `${jun28}T09:00:00.000Z` });
  bSoil = J.keepJobs(bSoil, A1, jun28, J.jobsOf(bSoil, A1, jun28, { beds: farm.beds }), `${jun28}T09:10:00.000Z`);
  bSoil = K.soil(bSoil, A1, jul05, { zoneId: 'zA', bedId: bedA3, spot: 'middle', feel: 'wet', at: `${jul05}T09:00:00.000Z` });
  bSoil = J.keepJobs(bSoil, A1, jul05, J.jobsOf(bSoil, A1, jul05, { beds: farm.beds }), `${jul05}T09:10:00.000Z`);

  // move:more for full size and move:more for cherry have distinct keys and both stay open
  let bMoves = J.keepJobs(BARE, A1, jun28, J.jobsOf(BARE, A1, jun28, { move: { id: 'more', crop: 'full', cropLabel: 'full size', keep: 4 } }), `${jun28}T09:10:00.000Z`);
  bMoves = J.keepJobs(bMoves, A1, jul05, J.jobsOf(BARE, A1, jul05, { move: { id: 'more', crop: 'cherry', cropLabel: 'cherry', keep: 8 } }), `${jul05}T09:10:00.000Z`);
  const openMoves = K.tasks(bMoves).filter(t => !t.done);

  // Finding 1 (72043918): second Finish on the same day keeps grower's reworded job beside today's reversed instruction
  let bSameDayReword = K.task(startDrain, { id: drainLong28, text: 'Check cuke drippers by hand', at: `${jun28}T09:15:00.000Z` });
  bSameDayReword = K.drain(bSameDayReword, A1, jun28, 'cuke', { inOz: 20, outOz: 6, at: `${jun28}T09:20:00.000Z` });
  bSameDayReword = J.keepJobs(bSameDayReword, A1, jun28, J.jobsOf(bSameDayReword, A1, jun28), `${jun28}T09:25:00.000Z`);
  const sameDayRewordTasks = K.tasks(bSameDayReword);

  // Finding 2 (72043918): two phones finishing opposite instructions (same day AND June 28 vs July 5), both orders & both forms
  let oppSameA = K.drain(BARE, A1, jun28, 'cuke', { inOz: 20, outOz: 1, at: `${jun28}T09:00:00.000Z` });
  oppSameA = J.keepJobs(oppSameA, A1, jun28, J.jobsOf(oppSameA, A1, jun28), `${jun28}T09:00:00.000Z`);
  let oppSameB = K.drain(BARE, A1, jun28, 'cuke', { inOz: 20, outOz: 6, at: `${jun28}T09:20:00.000Z` });
  oppSameB = J.keepJobs(oppSameB, A1, jun28, J.jobsOf(oppSameB, A1, jun28), `${jun28}T09:20:00.000Z`);
  const checkOppSame = b => {
    const t = K.tasks(b);
    const d = J.dueJobs(b, A1, jul05);
    return t.length === 1 && t[0].id === drainLess28 && t[0].text === 'Water 1 minute less'
      && d.length === 1 && d[0].id === drainLess28 && d[0].text === 'Water 1 minute less';
  };
  const syncOppSame = [
    bothWays(BARE, oppSameA, oppSameB, checkOppSame),
    bothWays(BARE, oppSameA, oppSameB, checkOppSame, asFile)
  ];
  let oppDiffB = K.drain(BARE, A1, jul05, 'cuke', { inOz: 20, outOz: 6, at: `${jul05}T09:00:00.000Z` });
  oppDiffB = J.keepJobs(oppDiffB, A1, jul05, J.jobsOf(oppDiffB, A1, jul05), `${jul05}T09:00:00.000Z`);
  const checkOppDiff = b => {
    const t = K.tasks(b);
    const d = J.dueJobs(b, A1, jul12);
    return t.length === 1 && t[0].id === drainLess05 && t[0].text === 'Water 1 minute less'
      && d.length === 1 && d[0].id === drainLess05 && d[0].text === 'Water 1 minute less';
  };
  const syncOppDiff = [
    bothWays(BARE, oppSameA, oppDiffB, checkOppDiff),
    bothWays(BARE, oppSameA, oppDiffB, checkOppDiff, asFile)
  ];
  // Finding 2 special case: June 28 "longer" open & outdated, July 5 "less" ticked, July 12 gives "longer" again -> one open job dated July 12
  const oppDiffBTicked = K.tick(oppDiffB, drainLess05, '2027-07-06', '2027-07-06T10:00:00.000Z');
  let bOutdatedReturn = bookOf(M.merge(withBook(BARE), withBook(oppSameA), withBook(oppDiffBTicked)).plan);
  bOutdatedReturn = K.drain(bOutdatedReturn, A1, jul12, 'cuke', { inOz: 20, outOz: 1, at: `${jul12}T09:00:00.000Z` });
  bOutdatedReturn = J.keepJobs(bOutdatedReturn, A1, jul12, J.jobsOf(bOutdatedReturn, A1, jul12), `${jul12}T09:10:00.000Z`);
  const drainLong12 = J.jobId(A1, jul12, 'drain:cuke', 'Water 1 minute longer');
  const openAfterReturn = K.tasks(bOutdatedReturn).filter(t => !t.done);
  const dueAfterReturn = J.dueJobs(bOutdatedReturn, A1, '2027-07-19');

  // Finding 3 (72043918): corrected bed on today's find refreshes auto.note and auto.bedId on today's unedited row without touching auto.text or earlier walks
  let bFixBed = K.problem(BARE, A1, jun28, { id: 'lm-fix', code: 'leafMold', places: [{ bedId: bedA3, spot: 'middle' }], severity: 'patches', at: `${jun28}T09:00:00.000Z` });
  bFixBed = J.keepJobs(bFixBed, A1, jun28, J.jobsOf(bFixBed, A1, jun28, { beds: farm.beds }), `${jun28}T09:10:00.000Z`);
  bFixBed = K.problem(bFixBed, A1, jun28, { id: 'lm-fix', code: 'leafMold', places: [{ bedId: bedA2, spot: 'middle' }], severity: 'patches', at: `${jun28}T09:15:00.000Z` });
  bFixBed = J.keepJobs(bFixBed, A1, jun28, J.jobsOf(bFixBed, A1, jun28, { beds: farm.beds }), `${jun28}T09:20:00.000Z`);
  const fixBedId = J.jobId(A1, jun28, 'find:lm-fix', 'Take off the moldy leaves');
  const fixBedTask = K.tasks(bFixBed).find(t => t.id === fixBedId);

  return [
    afterRewriteTry === startDrain && afterRewriteTry.tasks[drainLong28].auto.text === 'Water 1 minute longer'
    && Object.keys(bSameDay.tasks).length === 1 && !bSameDay.tasks[drainLong28] && Boolean(bSameDay.tasks[drainLess28])
    && Object.keys(bBedSame.tasks).length === 1 && Boolean(bBedSame.tasks[drainLong28])
    && K.tasks(bBedSame)[0].created === jun28 && K.tasks(bBedSame)[0].bedId === bedA3
    && Object.keys(bBedFlip.tasks).length === 1 && !bBedFlip.tasks[drainLong28] && Boolean(bBedFlip.tasks[drainLess05])
    && dueBedFlip.length === 1 && dueBedFlip[0].text === 'Water 1 minute less'
    && tasksRewordFlip.length === 2 && dueRewordFlip.length === 2
    && dueRewordFlip.some(t => t.id === drainLong28 && t.text === 'Check cuke drippers by hand')
    && dueRewordFlip.some(t => t.id === drainLess05 && t.text === 'Water 1 minute less')
    && syncTickVsFinish.every(r => r[0])
    && syncRewordVsFinish.every(r => r[0])
    && !bRename.tasks[thripsId] && Boolean(bRename.tasks[aphidsId])
    && dueRename.length === 1 && dueRename[0].text === 'Treat the aphids'
    && !bSoil.tasks[soilDry28] && Boolean(bSoil.tasks[soilWet05])
    && openMoves.length === 2
    && openMoves.some(t => t.from.key === 'move:more:full')
    && openMoves.some(t => t.from.key === 'move:more:cherry')
    && sameDayRewordTasks.length === 2
    && sameDayRewordTasks.some(t => t.id === drainLong28 && t.text === 'Check cuke drippers by hand')
    && sameDayRewordTasks.some(t => t.id === drainLess28 && t.text === 'Water 1 minute less')
    && syncOppSame.every(r => r[0])
    && syncOppDiff.every(r => r[0])
    && !bOutdatedReturn.tasks[drainLong28] && Boolean(bOutdatedReturn.tasks[drainLong12])
    && openAfterReturn.length === 1 && openAfterReturn[0].id === drainLong12 && openAfterReturn[0].created === jul12
    && dueAfterReturn.length === 1 && dueAfterReturn[0].id === drainLong12 && dueAfterReturn[0].created === jul12
    && fixBedTask && fixBedTask.bedId === bedA2 && fixBedTask.note.includes('Bed 2') && fixBedTask.text === 'Take off the moldy leaves' && !bFixBed.tasks[fixBedId].body,
    {
      sameDayKeys: Object.keys(bSameDay.tasks),
      bedSame: K.tasks(bBedSame),
      dueBedFlip: dueBedFlip.map(t => t.text),
      dueRewordFlip: dueRewordFlip.map(t => ({ id: t.id, text: t.text })),
      syncTickVsFinish,
      syncRewordVsFinish,
      dueRename: dueRename.map(t => t.text),
      soilKeys: Object.keys(bSoil.tasks),
      openMoves: openMoves.map(t => t.from),
      sameDayRewordTasks: sameDayRewordTasks.map(t => ({ id: t.id, text: t.text })),
      syncOppSame,
      syncOppDiff,
      openAfterReturn: openAfterReturn.map(t => ({ id: t.id, created: t.created })),
      fixBedTask
    }
  ];
});

// 6. Two offline phones, tick.with sibling tracking, untick isolation on Monday, and jobReplies boundaries
check('#1174 two offline phones creating open copies on June 28 and July 5 show oldest once, tick closes siblings with tick.with, unticking this week keeps last week ticked, and jobReplies keeps Monday ticks', () => {
  const jun28 = '2027-06-28';
  const jul01 = '2027-07-01';
  const jul02 = '2027-07-02';
  const jul05 = '2027-07-05';
  const jul06 = '2027-07-06';
  const jul08 = '2027-07-08';
  const jul12 = '2027-07-12';
  const wk = { jobs: [{ id: 'suckers', crop: 'tomato', label: 'Remove suckers', because: 'every week' }] };
  const phoneA = J.keepJobs(BARE, A1, jun28, J.jobsOf(BARE, A1, jun28, { week: wk }), `${jun28}T09:10:00.000Z`);
  const phoneB = J.keepJobs(BARE, A1, jul05, J.jobsOf(BARE, A1, jul05, { week: wk }), `${jul05}T09:10:00.000Z`);
  const id28 = J.jobId(A1, jun28, 'work:suckers:tomato', 'Remove suckers');
  const id05 = J.jobId(A1, jul05, 'work:suckers:tomato', 'Remove suckers');
  const checkMerged = b => {
    const due12 = J.dueJobs(b, A1, jul12);
    const openAll = K.tasks(b).filter(t => !t.done);
    const ticked = K.tick(b, id28, jul08, `${jul08}T10:00:00.000Z`);
    const shTick = SH.check(withBook(ticked));
    const dueAfterTick = J.dueJobs(ticked, A1, jul12);
    const tasksAfterTick = K.tasks(ticked);
    const repliesAfterTick = J.jobReplies(ticked, A1);
    // Finding 4 (72043918): correcting June 28's tick date to July 1 leaves sibling closed with id28 omitted from jobReplies
    const correctedToJul01 = K.tick(ticked, id28, jul01, `${jul08}T10:02:00.000Z`);
    const repliesAfterCorrect = J.jobReplies(correctedToJul01, A1);
    const unticked = K.tick(ticked, id28, null, `${jul08}T10:05:00.000Z`);
    const dueAfterUntick = J.dueJobs(unticked, A1, jul12);
    const tasksAfterUntick = K.tasks(unticked);
    return due12.length === 1 && due12[0].id === id28 && due12[0].created === jun28
      && openAll.length === 1 && openAll[0].id === id28
      && dueAfterTick.length === 0
      && ticked.tasks[id28].tick.on === jul08 && !ticked.tasks[id28].tick.with
      && ticked.tasks[id05].tick.on === jul08 && ticked.tasks[id05].tick.with === id28
      && !shTick.unknown.length && !shTick.wrong.length && !guard(withBook(ticked)).length
      && tasksAfterTick.length === 1 && tasksAfterTick[0].id === id28 && tasksAfterTick[0].done === jul08
      && repliesAfterTick.length === 1 && repliesAfterTick[0].id === 'suckers' && repliesAfterTick[0].date === jul08
      && repliesAfterCorrect.length === 1 && repliesAfterCorrect[0].date === jul01
      && dueAfterUntick.length === 1 && dueAfterUntick[0].id === id28
      && tasksAfterUntick.length === 1 && tasksAfterUntick[0].done === null;
  };
  const mergedBoth = [bothWays(BARE, phoneA, phoneB, checkMerged), bothWays(BARE, phoneA, phoneB, checkMerged, asFile)];
  // Offline double-tick on overlapping copies (June 28 ticked July 6, July 5 ticked July 7) still counts once in jobReplies
  const phoneATicked = K.tick(phoneA, id28, jul06, `${jul06}T10:00:00.000Z`);
  const phoneBTicked = K.tick(phoneB, id05, '2027-07-07', '2027-07-07T10:00:00.000Z');
  const overlapOnce = bothWays(BARE, phoneATicked, phoneBTicked, b => J.jobReplies(b, A1).length === 1);
  // Finding 1 (ba25427c): June 28 ticked July 5 -> July 5 Finish writes July 5 job -> July 5 ticked July 5 by mistake, then unticked -> June 28 stays ticked July 5 and jobReplies stays 1
  let bMonMistake = K.tick(phoneA, id28, jul05, `${jul05}T08:30:00.000Z`);
  bMonMistake = J.keepJobs(bMonMistake, A1, jul05, J.jobsOf(bMonMistake, A1, jul05, { week: wk }), `${jul05}T09:10:00.000Z`);
  bMonMistake = K.tick(bMonMistake, id05, jul05, `${jul05}T09:15:00.000Z`);
  bMonMistake = K.tick(bMonMistake, id05, null, `${jul05}T09:16:00.000Z`);
  const monMistakeReplies = J.jobReplies(bMonMistake, A1);
  // Normal Monday "What got done?" flow: June 28 ticked July 5, July 5 Finish writes new week's job, ticked July 8 -> two replies
  let mon = K.tick(phoneA, id28, jul05, `${jul05}T08:30:00.000Z`);
  mon = J.keepJobs(mon, A1, jul05, J.jobsOf(mon, A1, jul05, { week: wk }), `${jul05}T09:10:00.000Z`);
  mon = K.tick(mon, id05, jul08, `${jul08}T10:00:00.000Z`);
  const monReplies = J.jobReplies(mon, A1);
  // Correcting or backdating an earlier walk job never closes a newer week's open job
  let twoWeeks = K.tick(phoneA, id28, jul01, `${jul01}T10:00:00.000Z`);
  twoWeeks = J.keepJobs(twoWeeks, A1, jul05, J.jobsOf(twoWeeks, A1, jul05, { week: wk }), `${jul05}T09:10:00.000Z`);
  const correctedEarly = K.tick(twoWeeks, id28, jul02, `${jul06}T10:00:00.000Z`);
  const correctedLate = K.tick(twoWeeks, id28, jul06, `${jul06}T10:00:00.000Z`);
  const retickedBack = K.tick(K.tick(twoWeeks, id28, null, `${jul06}T10:00:00.000Z`), id28, jul01, `${jul06}T10:05:00.000Z`);
  return [
    mergedBoth.every(r => r[0])
    && overlapOnce[0]
    && bMonMistake.tasks[id28].tick.on === jul05 && bMonMistake.tasks[id05].tick.on === null
    && monMistakeReplies.length === 1 && monMistakeReplies[0].date === jul05
    && monReplies.length === 2 && monReplies[0].date === jul05 && monReplies[1].date === jul08
    && !correctedEarly.tasks[id05].tick && J.dueJobs(correctedEarly, A1, jul12).some(t => t.id === id05)
    && !correctedLate.tasks[id05].tick && J.dueJobs(correctedLate, A1, jul12).some(t => t.id === id05)
    && !retickedBack.tasks[id05].tick && J.dueJobs(retickedBack, A1, jul12).some(t => t.id === id05),
    {
      mergedBoth,
      overlapOnce,
      monMistake: { id28: bMonMistake.tasks[id28].tick, id05: bMonMistake.tasks[id05].tick, replies: monMistakeReplies },
      monReplies,
      correctedEarlyTick: correctedEarly.tasks[id05].tick,
      correctedLateTick: correctedLate.tasks[id05].tick,
      retickedBackTick: retickedBack.tasks[id05].tick
    }
  ];
});

// Leaning and lowering: the walk's question, the rows written down, and what is left on Today. On July 5 House A has three beds of tomatoes, two rows a bed.
const jul5 = '2027-07-05';
const jul6 = '2027-07-06';
const jul12 = '2027-07-12';
const asked = (b, day) => K.page(b, A1, day, 'lowered', `${day}T09:00:00.000Z`);
const rowsOn = (b, day, question) => J.lowering(eng, b, A1, day, question);
const lowerRows = (b, day, rows, time = '09:00') => K.lower(b, A1, day, { rows, at: `${day}T${time}:00.000Z` });
const keysOf = list => list.map(row => row.key).join();

check('#1491 example: of six rows two are pressed, two are done today, four still wait tomorrow, and the next walk asks about all six', () => {
  const { rows } = rowsOn(BARE, jul5, true);
  const some = lowerRows(asked(BARE, jul5), jul5, rows.slice(0, 2));
  const today = rowsOn(some, jul5), tomorrow = rowsOn(some, jul6);
  const rest = lowerRows(some, jul6, tomorrow.waiting);
  const next = rowsOn(rest, jul12, true);
  return [rows.length === 6 && rows.filter(row => row.cherry).length === 2
    && today.rows.filter(row => row.last === jul5).length === 2 && keysOf(today.waiting) === keysOf(rows.slice(2))
    && keysOf(tomorrow.waiting) === keysOf(rows.slice(2)) && tomorrow.rows[0].days === 1
    && rowsOn(rest, jul6).waiting.length === 0 && rowsOn(rest, jul12).waiting.length === 0
    && next.waiting.length === 6 && next.rows.map(row => row.days).join() === '7,7,6,6,6,6', { rows, today, tomorrow, next }];
});

check('#1491 Not today leaves every row open until it is lowered; before the walk has asked, nothing is', () => {
  const not = asked(BARE, jul5);
  const before = lowerRows(BARE, jul5, rowsOn(BARE, jul5, true).rows.slice(0, 1));
  return [rowsOn(BARE, jul6).waiting.length === 0 && rowsOn(before, jul6).waiting.length === 0
    && rowsOn(not, jul5).waiting.length === 6 && rowsOn(not, jul12).waiting.length === 6, [rowsOn(BARE, jul6), rowsOn(not, jul6).waiting.length]];
});

check('#1491 a row taken off again on the same day is as it was before it, and the day it was last lowered comes back', () => {
  const [row] = rowsOn(BARE, jul5, true).rows;
  const twice = lowerRows(lowerRows(asked(BARE, jul5), jul5, [row]), jul12, [row]);
  const off = K.lower(twice, A1, jul12, { off: [row], at: `${jul12}T10:00:00.000Z` });
  const was = rowsOn(twice, jul12, true).rows[0], is = rowsOn(off, jul12, true).rows[0];
  return [was.days === 0 && was.before === 7 && is.days === 7 && is.waiting && !was.waiting, { was, is }];
});

check('#1491 only tomatoes under cover six weeks or more from planting out are asked about, by the rows the plan gives them', () => {
  const garden = J.lowering(eng, BARE, 'g-kitchen-garden', '2027-08-20', true).rows.length;
  const young = rowsOn(BARE, '2027-06-22', true).rows, grown = rowsOn(BARE, '2027-06-23', true).rows;   // bed 1 is planted out on May 12
  const other = J.lowering(eng, BARE, HB, jul5, true).rows.length, stands = F.units(eng, HB, jul5).climate.occupants.filter(o => o.crop && o.crop !== 'tomato' && o.ageDays >= 42).length;
  const half = Object.assign(Object.create(eng), { footprint: () => ({ a0: 0, a1: 48, x0: 0.5, x1: 1, rows: { start: 1, count: 1, total: 2 } }) });
  const right = J.lowering(half, BARE, A1, jul5, true).rows;
  return [garden === 0 && other === 0 && stands > 0 && young.length === 6 && !young.some(row => row.bedId === bedA1) && grown.length === 8
    && right.length === 3 && right.every(row => row.row === 2 && row.of === 2), { garden, other, stands, young, right }];
});

check('#1491 a bed that comes of age after the walk asked waits for the next walk, and an earlier crop’s walk asks nothing of this one', () => {
  const asks = '2027-06-22', next = '2027-06-23';   // bed 1 is six weeks from planting out on June 23
  const done = lowerRows(asked(BARE, asks), asks, rowsOn(BARE, asks, true).rows);
  const between = rowsOn(done, next), none = rowsOn(asked(BARE, asks), next), again = rowsOn(done, next, true), old = rowsOn(asked(BARE, '2026-08-03'), jul5);
  return [between.rows.length === 6 && between.waiting.length === 0 && none.rows.length === 6 && none.waiting.length === 6 && again.waiting.length === 8 && old.waiting.length === 0, { between, none, again, old }];
});

check('#1491 the rows of an earlier crop in the same bed say nothing about this one', () => {
  const old = K.lower(BARE, A1, '2026-08-03', { rows: [{ bedId: bedA1, row: 1 }], at: '2026-08-03T09:00:00.000Z' });
  const [row] = rowsOn(old, jul5, true).rows;
  return [row.bedId === bedA1 && row.last === null && row.days === null, row];
});

check('#1491 rows written down on two phones are all kept, the same row once, and one taken off on one stays off', () => {
  const { rows } = rowsOn(BARE, jul5, true);
  const start = asked(BARE, jul5);
  const a = lowerRows(start, jul5, rows.slice(0, 2), '09:10');
  const b = lowerRows(start, jul5, rows.slice(1, 4), '09:20');
  const all = book => keysOf(rowsOn(book, jul6).waiting) === keysOf(rows.slice(4)) && book.walks[`${A1}|${jul5}`].lowered[rows[1].key].at === `${jul5}T09:20:00.000Z`;
  const off = K.lower(a, A1, jul5, { off: [rows[0]], at: `${jul5}T09:30:00.000Z` });
  const gone = bothWays(a, off, a, book => !book.walks[`${A1}|${jul5}`].lowered[rows[0].key]);
  const results = [bothWays(start, a, b, all), bothWays(start, a, b, all, asFile), gone];
  return [results.every(r => r[0]), results];
});

check('#1491 lowered rows are a known part of the plan, a row that cannot be one is said, a lost one stops the join, and the house’s week is the same with them', () => {
  const { rows } = rowsOn(BARE, jul5, true);
  const walked = K.plant(asked(BARE, jul5), A1, jul5, { plantingId: F.units(eng, A1, jul5).climate.occupants[0].plantingId, headScale: 1, at: `${jul5}T09:00:00.000Z` });
  const book = lowerRows(walked, jul5, rows);
  const later = lowerRows(walked, jul6, rows);   // written down from Today, on a day with no walk
  const notes = p => guard(p).filter(n => /lowered/.test(JSON.stringify(n)));
  const bad = change => {
    const copy = structuredClone(book);
    change(copy.walks[`${A1}|${jul5}`].lowered);
    return notes(withBook(copy)).length;
  };
  const week = b => JSON.stringify(FW.farmWeek(E.create(withBook(b), Lib), jul12).weeks[A1]);
  const shapes = [withBook(book), asFile(book)].map(p => SH.check(p));
  const known = shapes.every(r => !r.unknown.length && !r.wrong.length);
  const lost = structuredClone(book);
  lost.walks[`${A1}|${jul5}`].lowered = {};
  const stopped = M.verify(withBook(BARE), withBook(book), withBook(BARE), withBook(lost), { items: [] }).includes('lowered');
  const wrong = [bad(l => { l[rows[0].key].row = 0; }), bad(l => { l[rows[0].key].bedId = ''; }), bad(l => { l['other|1'] = l[rows[0].key]; })];
  let refused = 0;
  for (const row of [{ bedId: bedA1, row: 0 }, { bedId: '', row: 1 }]) {
    try {
      K.lower(BARE, A1, jul5, { rows: [row], at: `${jul5}T09:00:00.000Z` });
    } catch (e) {
      refused++;
    }
  }
  return [notes(withBook(book)).length === 0 && wrong.every(n => n > 0) && refused === 2 && known && stopped && week(book).length > 100 && week(book) === week(walked) && week(later) === week(walked), { notes: notes(withBook(book)), wrong, refused, shapes, stopped }];
});

finished = true;

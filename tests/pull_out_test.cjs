'use strict';
/* Issue #443: Pull out reminder rows on Tasks and Loose ends (js/week.js), with no browser.
 *   1. Invariance vs $OLD: zero change to dates, yield, forecast, seed drawn, conflicts or existing lines until ticked or delayed.
 *   2. Scope: heated houses and tunnels (soil beds) only — never field crops, towers, benches or crates (even inside a house).
 *   3. Exact approved copy: pullOutTitle, placeText, leftInPrompt, and the one shared nextHere() helper (for #443 and #444).
 *   4. Grouping: one crop per house/tunnel per day per what-is-next; mixed varieties merge cleanly.
 *   5. Recording uses done.flip (and syncs via js/merge.js), drops forecast when early, takeBack puts everything back.
 *   6. Delay ("Keep picking longer...") moves harvestEnd (or standEnd) and passes through Rails.refusal overlap checks.
 *   7. No Skip: Week.skip throws for 'out' and stale skip data is ignored.
 *   8. Loose ends: Week.leftIn groups overdue open Pull out items once per crop/garden/day and drops done, delayed or failed items.
 * usage: node pull_out_test.cjs <app-dir> <plan.json> [old-js-dir]
 */
const path = require('path');
const fs = require('fs');
const [app, planFile, oldDir] = process.argv.slice(2);
const results = [];
let finished = false;
const check = (name, ok, detail) => {
  results.push({ name, ok: !!ok, ...(ok ? {} : { detail }) });
};
process.on('exit', () => {
  const failed = results.filter(r => !r.ok);
  if (!finished) {
    failed.push({ name: 'the test ran to its end', ok: false });
  }
  const passed = results.length - failed.filter(f => f.name !== 'the test ran to its end').length;
  console.log(JSON.stringify({ passed, of: results.length, failed: failed.map(f => ({ name: f.name, detail: f.detail })) }));
});
global.window = global;
const req = f => require(path.resolve(app, 'js', f));
const Lib = req('library.js');
const E = req('engine.js');
const SL = req('seedlib.js');
const F = req('forecast.js');
const R = req('rails.js');
const W = req('week.js');
const M = req('merge.js');
const IO = req('planio.js');
const SH = require('./plan_shape.cjs');

const raw = JSON.parse(fs.readFileSync(planFile, 'utf8'));
const plan = raw.format ? IO.unpack(raw) : IO.split(raw).core;
const eng = E.create(plan, Lib);
const year = +plan.settings.year;
const iso = d => (d && !Number.isNaN(+d) ? E.d2s(d) : null);
const plus = (day, n) => E.d2s(E.addDays(E.s2d(day), n));
const put = (pl, q) => ({ ...pl, plantings: pl.plantings.map(x => (x.id === q.id ? q : x)) });
const addP = (pl, q) => ({ ...pl, plantings: [...pl.plantings, q] });
const clone = x => JSON.parse(JSON.stringify(x));
let uidN = 0;
const ctx = (today = `${year}-06-15`) => ({
  now: `${today}T12:00:00.000Z`,
  uid: () => `po-${++uidN}`,
  today
});
const inv0 = SL.emptyInventory();

// ── 1. Nothing moves until a row is ticked or put off (compare with $OLD) ──
if (oldDir) {
  const oldE = require(path.resolve(oldDir, 'engine.js'));
  const oldSL = require(path.resolve(oldDir, 'seedlib.js'));
  const oldF = require(path.resolve(oldDir, 'forecast.js'));
  const oldW = require(path.resolve(oldDir, 'week.js'));
  const e0 = oldE.create(plan, Lib);
  const f0 = oldF.build(e0);
  const f1 = F.build(eng);
  const rowsKey = f => f.rows.map(r => [r.key, Math.round(r.total * 1e6), Math.round(r.worth * 1e6), [...r.days].map(x => Math.round(x * 1e6)).join(',')]);
  check('with nothing ticked or delayed, every forecast row and dollar figure matches the build before',
    JSON.stringify(rowsKey(f0)) === JSON.stringify(rowsKey(f1)));
  const seedKey = (lib, e) => lib.required(e).rows.map(r => [r.key, Math.round((r.toSow || 0) * 1e6), Math.round((r.plants || 0) * 1e6)]);
  check('with nothing ticked or delayed, seed drawn and plant counts match the build before',
    JSON.stringify(seedKey(oldSL, e0)) === JSON.stringify(seedKey(SL, eng)));
  const dateDiffs = plan.plantings.filter(p => {
    const a = e0.calc(p);
    const b = eng.calc(p);
    if (!a || !b) return !!a !== !!b;
    return [a.sow, a.field, a.first, a.last, a.harvestDays, a.occupiedDays].map(String).join('|') !==
      [b.sow, b.field, b.first, b.last, b.harvestDays, b.occupiedDays].map(String).join('|');
  });
  check('with nothing ticked or delayed, no planting date or harvest length moves', dateDiffs.length === 0, dateDiffs.slice(0, 3).map(p => p.id));
  const conflictCount = e => {
    const set = new Set();
    for (const p of e.plan.plantings) {
      const r = e.calc(p);
      if (!r) continue;
      for (const o of e.conflicts(p, r)) {
        if (!o.rest) set.add([p.id, o.p.id].sort().join('|'));
      }
    }
    return set.size;
  };
  check('with nothing ticked or delayed, beds booked twice match the build before', conflictCount(e0) === conflictCount(eng), [conflictCount(e0), conflictCount(eng)]);
  const nonOut = list => list.filter(l => l.section !== 'out').map(l => [l.key, l.date, l.members.map(m => m.p.id).sort().join(','), l.plants, l.trays, l.pots]);
  check('all existing non-Pull-out task lines are unchanged from the build before',
    JSON.stringify(nonOut(oldW.lines(e0, plan, year))) === JSON.stringify(nonOut(W.lines(eng, plan, year))));
}

// ── 2. Scope: heated houses and tunnels (soil beds) only ──
const all = plan.plantings.map(p => ({ p, r: eng.calc(p) })).filter(x => x.r);
const wantOut = x => {
  if (x.p.failed || !eng.isSoilBed(x.r.b)) return false;
  const env = eng.envOf(x.r.b);
  if (env !== 'heated' && env !== 'tunnel') return false;
  const rem = eng.removalOf(x.p, x.r);
  return !!(rem && rem.kind !== 'never-in-ground' && E.validDate(rem.planned));
};
const heatedTunnel = all.filter(wantOut);
const outsideScope = all.filter(x => !wantOut(x));
check('the plan has Pull out candidates in both heated houses and tunnels, plus field, tower, bench and container plantings',
  heatedTunnel.some(x => eng.envOf(x.r.b) === 'heated') &&
  heatedTunnel.some(x => eng.envOf(x.r.b) === 'tunnel') &&
  outsideScope.some(x => eng.isSoilBed(x.r.b) && eng.envOf(x.r.b) === 'field') &&
  outsideScope.some(x => x.r.tw) &&
  outsideScope.some(x => x.r.rack) &&
  outsideScope.some(x => x.r.ct),
  { heated: heatedTunnel.filter(x => eng.envOf(x.r.b) === 'heated').length, tunnel: heatedTunnel.filter(x => eng.envOf(x.r.b) === 'tunnel').length });

const missingOut = heatedTunnel.filter(x => {
  const st = W.step(eng, x.p, 'out');
  const rem = eng.removalOf(x.p, x.r);
  return !st || iso(st.planned) !== iso(rem.planned);
});
check('every planting in a heated house or tunnel soil bed gets an out step matching removalOf().planned',
  missingOut.length === 0, missingOut.slice(0, 4).map(x => x.p.id));

const strayOut = outsideScope.filter(x => !!W.step(eng, x.p, 'out'));
check('no field crop, tower, bench or container gets a Pull out step', strayOut.length === 0, strayOut.slice(0, 4).map(x => [x.p.id, eng.envOf(x.r.b), x.r.tw, x.r.rack, x.r.ct]));

// A crate/container group placed inside a heated house still gets NO Pull out step
const heatedGarden = plan.gardens.find(g => g.active !== false && eng.envOf(plan.beds.find(b => b.gardenId === g.id)) === 'heated');
const sampleCt = all.find(x => x.r.ct);
if (heatedGarden && sampleCt) {
  const ctBed = { ...sampleCt.r.b, id: 'ct-in-heated', gardenId: heatedGarden.id };
  const ctPlanting = { ...sampleCt.p, id: 'p-ct-in-heated', bedId: 'ct-in-heated' };
  const plCt = { ...plan, beds: [...plan.beds, ctBed], plantings: [...plan.plantings, ctPlanting] };
  const eCt = E.create(plCt, Lib);
  check('a container/crate group placed inside a heated house gets no Pull out step',
    W.pullOutPlanned(eCt, ctPlanting, eCt.calc(ctPlanting)) === null && W.step(eCt, ctPlanting, 'out') === null);
}

// Established stand in heated house: open-ended gets no Pull out; with standEnd gets Pull out on standEnd
const heatedBed = heatedTunnel[0].r.b;
const heatedCrop = heatedTunnel[0].p.cropId;
const openStand = { id: 'p-stand-open', cropId: heatedCrop, bedId: heatedBed.id, date: `${year}-04-01`, ft: 20, established: true, standId: 'st-test-open' };
const endingStand = { id: 'p-stand-end', cropId: heatedCrop, bedId: heatedBed.id, date: `${year}-04-01`, ft: 20, established: true, standId: 'st-test-end', standEnd: `${year}-10-15` };
const eStand = E.create({ ...plan, plantings: [...plan.plantings, openStand, endingStand] }, Lib);
check('an open-ended established stand in a heated house gets no Pull out step',
  W.step(eStand, openStand, 'out') === null);
const stEnd = W.step(eStand, endingStand, 'out');
check('an established stand in a heated house with standEnd gets a Pull out step on standEnd',
  !!stEnd && iso(stEnd.planned) === `${year}-10-15`, stEnd);

// ── 3. Exact approved wording helpers ──
check('pullOutTitle writes "Pull out Tomato plants" and drops "plants" when redundant or awkward',
  W.pullOutTitle('Tomato') === 'Pull out Tomato plants' &&
  W.pullOutTitle('Basil') === 'Pull out Basil plants' &&
  W.pullOutTitle('Eggplant') === 'Pull out Eggplant' &&
  W.pullOutTitle('Tomato plants') === 'Pull out Tomato plants' &&
  W.pullOutTitle('Cover crop') === 'Pull out Cover crop',
  [W.pullOutTitle('Tomato'), W.pullOutTitle('Eggplant'), W.pullOutTitle('Tomato plants'), W.pullOutTitle('Cover crop')]);

check('placeText formats one bed, contiguous ranges and pairs in grower words',
  W.placeText('House A', ['2']) === 'House A, bed 2' &&
  W.placeText('House A', ['2', '3', '4']) === 'House A, beds 2 to 4' &&
  W.placeText('House A', ['1', '3']) === 'House A, beds 1 and 3' &&
  W.placeText('House A', ['1', '2', '3', '5']) === 'House A, beds 1 to 3, 5',
  [W.placeText('House A', ['2']), W.placeText('House A', ['2', '3', '4']), W.placeText('House A', ['1', '3']), W.placeText('House A', ['1', '2', '3', '5'])]);

check('leftInPrompt uses exact Loose ends phrasing for plural, countable and mass crops',
  W.leftInPrompt('Tomato', 'House A, beds 2 to 4', E.s2d(`${year}-11-24`)) === 'Are the tomatoes still in House A, beds 2 to 4? They were due out Nov 24.' &&
  W.leftInPrompt('Basil', 'House B, bed 3', E.s2d(`${year}-08-12`)) === 'Is the basil still in House B, bed 3? It was due out Aug 12.' &&
  W.leftInPrompt('Green beans', 'House A, bed 1', E.s2d(`${year}-07-04`)) === 'Are the green beans still in House A, bed 1? They were due out Jul 4.' &&
  W.leftInPrompt('Pak Choi', 'House A, bed 2', E.s2d(`${year}-09-01`)) === 'Is the pak choi still in House A, bed 2? It was due out Sep 1.' &&
  W.leftInPrompt('Italian basil', 'House A, bed 2', E.s2d(`${year}-09-01`)) === 'Is the Italian basil still in House A, bed 2? It was due out Sep 1.',
  [W.leftInPrompt('Tomato', 'House A, beds 2 to 4', E.s2d(`${year}-11-24`)), W.leftInPrompt('Basil', 'House B, bed 3', E.s2d(`${year}-08-12`))]);

// ── 4. Shared Week.nextHere() helper (for #443 and #444) ──
const crops = eng.crops();
const tomCrop = crops.find(c => /tomato/i.test(c.name)) || eng.crop(heatedCrop);
const letCrop = crops.find(c => /lettuce/i.test(c.name) && c.id !== tomCrop.id) || crops.find(c => c.id !== tomCrop.id && !c.micro);
const basCrop = crops.find(c => /basil/i.test(c.name) && c.id !== tomCrop.id && c.id !== letCrop.id) || crops.find(c => c.id !== tomCrop.id && c.id !== letCrop.id && !c.micro);
const testBed = { id: 'bed-next-test', gardenId: heatedGarden.id, bed: '99', type: 'RB', l: 50, w: 3, active: true };
const basePlan = { ...plan, beds: [...plan.beds, testBed] };
const makeP = (id, cropId, date, extra = {}) => ({ id, cropId, bedId: testBed.id, date, ft: 50, ...extra });

// Case 4a: nothing planned after
{
  const p1 = makeP('nh-1', tomCrop.id, `${year}-05-01`, { harvestEnd: `${year}-11-24`, turnover: 7 });
  const e = E.create(addP(basePlan, p1), Lib);
  const s = W.nextHere(e, p1);
  check('nextHere: nothing planned after prints exact sentence with no end date',
    s === 'Nothing planned here after this', s);
}
// Case 4b: normal next planting after turnover
{
  const p1 = makeP('nh-1', tomCrop.id, `${year}-05-01`, { harvestEnd: `${year}-11-24`, turnover: 7 });
  const p2 = makeP('nh-2', letCrop.id, `${year}-12-02`, { harvestEnd: `${year}-12-30` });
  const e = E.create(addP(addP(basePlan, p1), p2), Lib);
  const s = W.nextHere(e, p1);
  check('nextHere: normal following crop prints "Next here: <Crop>, <Mon D>"',
    s === `Next here: ${W.cropName(letCrop.name)}, Dec 2`, s);
}
// Case 4c: next crop goes in before turnover days are over (plural and singular)
{
  const p1 = makeP('nh-1', tomCrop.id, `${year}-05-01`, { harvestEnd: `${year}-11-24`, turnover: 7 });
  const p2 = makeP('nh-2', letCrop.id, `${year}-11-26`, { harvestEnd: `${year}-12-30` });
  const e = E.create(addP(addP(basePlan, p1), p2), Lib);
  const s = W.nextHere(e, p1);
  check('nextHere: next crop during 7-day turnover names the day and turnover days',
    s === `${W.cropName(letCrop.name)} goes in Nov 26, before the 7 turnover days are over`, s);
  const p1One = { ...p1, turnover: 1 };
  const p2One = { ...p2, date: `${year}-11-25` };
  const eOne = E.create(addP(addP(basePlan, p1One), p2One), Lib);
  const sOne = W.nextHere(eOne, p1One);
  check('nextHere: singular 1 turnover day reads grammatically',
    sOne === `${W.cropName(letCrop.name)} goes in Nov 25, before the 1 turnover day is over`, sOne);
}
// Case 4d: next crop already in (fFrom <= rem.out, or done.field recorded while p1 is still open)
{
  const p1 = makeP('nh-1', tomCrop.id, `${year}-05-01`, { harvestEnd: `${year}-11-24`, turnover: 7 });
  const p2Same = makeP('nh-2', letCrop.id, `${year}-11-24`, { harvestEnd: `${year}-12-30` });
  const eSame = E.create(addP(addP(basePlan, p1), p2Same), Lib);
  check('nextHere: next crop on or before day out reads "<Crop> is already in this bed"',
    W.nextHere(eSame, p1) === `${W.cropName(letCrop.name)} is already in this bed`, W.nextHere(eSame, p1));

  const p2Done = makeP('nh-2', letCrop.id, `${year}-12-02`, { harvestEnd: `${year}-12-30`, done: { field: `${year}-12-02` } });
  const eDone = E.create(addP(addP(basePlan, p1), p2Done), Lib);
  check('nextHere: following crop already planted while current is open reads "<Crop> is already in this bed"',
    W.nextHere(eDone, p1) === `${W.cropName(letCrop.name)} is already in this bed`, W.nextHere(eDone, p1));

  const p1Done = { ...p1, done: { flip: `${year}-11-24` } };
  const eBothDone = E.create(addP(addP(basePlan, p1Done), p2Done), Lib);
  check('nextHere: once current crop is recorded out before a following crop, reads "Next here: <Crop>, Dec 2"',
    W.nextHere(eBothDone, p1Done) === `Next here: ${W.cropName(letCrop.name)}, Dec 2`, W.nextHere(eBothDone, p1Done));
}
// Case 4e: crowded by an earlier crop that outlasts turnover — with follows later, and with follows null
{
  const earlier = makeP('nh-early', basCrop.id, `${year}-04-01`, { harvestEnd: `${year}-12-05`, turnover: 7 });
  const p1 = makeP('nh-1', tomCrop.id, `${year}-05-01`, { harvestEnd: `${year}-11-24`, turnover: 7 });
  const later = makeP('nh-late', letCrop.id, `${year}-12-10`, { harvestEnd: `${year}-12-30` });
  const eBoth = E.create(addP(addP(addP(basePlan, earlier), p1), later), Lib);
  const remBoth = eBoth.removalOf(p1);
  const sBoth = W.nextHere(eBoth, p1);
  check('nextHere: crowded by an earlier crop with a later follower compares the follower\'s own date, not rem.crowded',
    remBoth.crowded === true && sBoth === `Next here: ${W.cropName(letCrop.name)}, Dec 10`, { rem: remBoth, sBoth });

  const eNoFollow = E.create(addP(addP(basePlan, earlier), p1), Lib);
  const remNoFollow = eNoFollow.removalOf(p1);
  const sNoFollow = W.nextHere(eNoFollow, p1);
  check('nextHere: crowded by an earlier crop with no follower names that crop, never "Nothing planned here after this"',
    remNoFollow.follows === null && remNoFollow.crowded === true && sNoFollow === `${W.cropName(basCrop.name)} is already in this bed`, { rem: remNoFollow, sNoFollow });
}
// Case 4f: split bed neighbor does not crowd or appear in nextHere (both uncrowded and crowded in same half)
{
  const leftHalf = makeP('nh-left', tomCrop.id, `${year}-05-01`, {
    harvestEnd: `${year}-11-24`, turnover: 7, ft: 50, rowsPerBed: 2, inRow: 12, rowSp: 18,
    bedLayout: { v: 1, groupId: 'g-split', rowStart: 0, rowCount: 1, startFt: 0 }
  });
  const rightHalf = makeP('nh-right', basCrop.id, `${year}-04-01`, {
    harvestEnd: `${year}-12-10`, turnover: 7, ft: 50, rowsPerBed: 2, inRow: 12, rowSp: 18,
    bedLayout: { v: 1, groupId: 'g-split', rowStart: 1, rowCount: 1, startFt: 0 }
  });
  const eSplit = E.create(addP(addP(basePlan, leftHalf), rightHalf), Lib);
  check('nextHere: split-bed neighbor in other row does not crowd or show as next',
    W.nextHere(eSplit, leftHalf) === 'Nothing planned here after this', W.nextHere(eSplit, leftHalf));

  const sameHalfCrowder = makeP('nh-crowd0', letCrop.id, `${year}-04-15`, {
    harvestEnd: `${year}-12-05`, turnover: 7, ft: 50, rowsPerBed: 2, inRow: 12, rowSp: 18,
    bedLayout: { v: 1, groupId: 'g-split', rowStart: 0, rowCount: 1, startFt: 0 }
  });
  const eSplitCrowd = E.create(addP(addP(addP(basePlan, rightHalf), sameHalfCrowder), leftHalf), Lib);
  const sSplitCrowd = W.nextHere(eSplitCrowd, leftHalf);
  check('nextHere: crowded split-bed names the crop in the same half, not an earlier crop in the other half',
    sSplitCrowd === `${W.cropName(letCrop.name)} is already in this bed`, sSplitCrowd);
}
// Case 4g: bench, containers, open-ended stand, never-in-ground return ''
{
  const benchP = all.find(x => x.r.rack);
  const ctP = all.find(x => x.r.ct);
  const failedNursery = { ...heatedTunnel[0].p, id: 'nh-fail-nursery', date: `${year}-06-15`, failed: { on: `${year}-05-20`, at: `${year}-05-20T12:00:00.000Z` } };
  const eFail = E.create(addP(basePlan, failedNursery), Lib);
  check('nextHere: returns empty string for bench, container, open-ended stand and never-in-ground',
    W.nextHere(eng, benchP.p) === '' &&
    W.nextHere(eng, ctP.p) === '' &&
    W.nextHere(eStand, openStand) === '' &&
    W.nextHere(eFail, failedNursery) === '',
    [W.nextHere(eng, benchP.p), W.nextHere(eng, ctP.p), W.nextHere(eStand, openStand), W.nextHere(eFail, failedNursery)]);
}
// Case 4h: tower uses "this tower" when already in
{
  const tw = all.find(x => x.r.tw);
  if (tw) {
    const p1 = { ...tw.p, id: 'tw-1', date: `${year}-05-01`, harvestEnd: `${year}-07-10` };
    const p2 = { ...tw.p, id: 'tw-2', cropId: letCrop.id, date: `${year}-07-05`, harvestEnd: `${year}-08-20` };
    const eTw = E.create({ ...plan, plantings: [...plan.plantings.filter(q => q.bedId !== tw.p.bedId), p1, p2] }, Lib);
    const sTw = W.nextHere(eTw, p1);
    check('nextHere: uses "this tower" for a crowded tower cycle',
      sTw === `${W.cropName(letCrop.name)} is already in this tower`, sTw);
  }
}

// ── 5. Lines grouping and forbidden words ──
const outLines = W.lines(eng, plan, year).filter(l => l.section === 'out');
check('Pull out lines are generated for the plan with place, title, next and empty sub',
  outLines.length > 0 && outLines.every(l => l.kind === 'out' && l.place && l.title.startsWith('Pull out ') && l.next && l.sub === ''));
const badWords = /\b(remove|nothing follows|day out|flip)\b/i;
check('no Pull out line title, place or next sentence contains retired words (Remove, Nothing follows, day out, flip)',
  outLines.every(l => !badWords.test(`${l.title} ${l.place} ${l.next}`)),
  outLines.filter(l => badWords.test(`${l.title} ${l.place} ${l.next}`)).slice(0, 3).map(l => ({ title: l.title, place: l.place, next: l.next })));

// Mixed varieties of the same crop in the same house on the same day with the same next merge into one line;
// different nextHere sentences stay separate lines!
const tomVars = eng.varietiesOf(tomCrop.id);
if (tomVars.length >= 2) {
  const b1 = { id: 'grp-b1', gardenId: heatedGarden.id, bed: '91', type: 'RB', l: 50, w: 3, active: true };
  const b2 = { id: 'grp-b2', gardenId: heatedGarden.id, bed: '92', type: 'RB', l: 50, w: 3, active: true };
  const b3 = { id: 'grp-b3', gardenId: heatedGarden.id, bed: '93', type: 'RB', l: 50, w: 3, active: true };
  const g1 = { id: 'grp-p1', cropId: tomCrop.id, varietyId: tomVars[0].id, bedId: 'grp-b1', date: `${year}-05-01`, harvestEnd: `${year}-11-24`, turnover: 7, ft: 50 };
  const g2 = { id: 'grp-p2', cropId: tomCrop.id, varietyId: tomVars[1].id, bedId: 'grp-b2', date: `${year}-05-01`, harvestEnd: `${year}-11-24`, turnover: 7, ft: 50 };
  const g3 = { id: 'grp-p3', cropId: tomCrop.id, varietyId: tomVars[0].id, bedId: 'grp-b3', date: `${year}-05-01`, harvestEnd: `${year}-11-24`, turnover: 7, ft: 50 };
  const fol = { id: 'grp-fol', cropId: letCrop.id, bedId: 'grp-b3', date: `${year}-12-02`, harvestEnd: `${year}-12-30`, ft: 50 };
  const plGrp = { ...plan, beds: [...plan.beds, b1, b2, b3], plantings: [...plan.plantings, g1, g2, g3, fol] };
  const eGrp = E.create(plGrp, Lib);
  const nov24 = W.lines(eGrp, plGrp, year).filter(l => l.section === 'out' && l.date === `${year}-11-24` && l.members.some(m => m.p.id.startsWith('grp-')));
  const merged = nov24.find(l => l.members.some(m => m.p.id === 'grp-p1'));
  const split = nov24.find(l => l.members.some(m => m.p.id === 'grp-p3'));
  check('mixed varieties of one crop in one house with the same what-is-next group into one Pull out line, while a different what-is-next stays separate',
    nov24.length === 2 &&
    merged && merged.members.length === 2 && merged.variety === null && merged.place.includes('beds 91 and 92') &&
    split && split.members.length === 1 && split.next === `Next here: ${W.cropName(letCrop.name)}, Dec 2`,
    nov24.map(l => ({ place: l.place, next: l.next, n: l.members.length, v: l.variety && l.variety.id })));
}

// ── 6. Recording uses done.flip, drops forecast when early, takeBack restores, and merge.js joins done.flip ──
const pickSubject = heatedTunnel.find(x => {
  const y = eng.yieldOf(x.p, x.r);
  return y && y.set && y.units > 0 && x.r.harvestDays >= 30 && !x.p.done;
});
check('the plan has a heated/tunnel planting with yield and >= 30 harvest days to test early Pull out', !!pickSubject);
if (pickSubject) {
  const p = pickSubject.p;
  const due = iso(W.step(eng, p, 'out').planned);
  const early = plus(due, -14);
  const yBefore = eng.yieldOf(p, pickSubject.r).units;
  const fBefore = F.build(eng).rows.reduce((t, r) => t + r.worth, 0);

  const rec = W.record(eng, inv0, p, 'out', { date: early, follow: true }, ctx(early));
  const pRec = rec.planting;
  const eRec = E.create(put(plan, pRec), Lib);
  const stRec = W.step(eRec, pRec, 'out');
  const yAfter = eRec.yieldOf(pRec, eRec.calc(pRec)).units;
  const fAfter = F.build(eRec).rows.reduce((t, r) => t + r.worth, 0);
  const lastHist = pRec.workflow.history[pRec.workflow.history.length - 1];
  check('recording Pull out writes done.flip (never done.out) and history kind "flip"',
    pRec.done.flip === early && !pRec.done.out && lastHist.kind === 'flip' && lastHist.action === 'complete' && pRec.date === p.date,
    { done: pRec.done, lastHist });
  check('recording Pull out 14 days early reports late === -14, keeps planned date, and drops yield and forecast',
    stRec && stRec.done === early && stRec.late === -14 && iso(stRec.planned) === due && yAfter < yBefore && fAfter < fBefore,
    { stRec, yBefore, yAfter, fBefore, fAfter });

  // Refuses date before field
  let preFieldErr = '';
  try {
    W.record(eng, inv0, p, 'out', { date: plus(iso(pickSubject.r.field), -1) }, ctx(early));
  } catch (err) {
    preFieldErr = err.message;
  }
  check('recording Pull out before the planting goes into the bed is refused', /goes into the bed/i.test(preFieldErr), preFieldErr);

  // Refuses duplicate record
  let dupErr = '';
  try {
    W.record(eRec, inv0, pRec, 'out', { date: early }, ctx(early));
  } catch (err) {
    dupErr = err.message;
  }
  check('recording Pull out a second time is refused', /already recorded/i.test(dupErr), dupErr);

  // takeBack restores completely
  const back = W.takeBack(eRec, inv0, pRec, 'out', ctx(early));
  const eBack = E.create(put(plan, back.planting), Lib);
  const yBack = eBack.yieldOf(back.planting, eBack.calc(back.planting)).units;
  const fBack = F.build(eBack).rows.reduce((t, r) => t + r.worth, 0);
  check('takeBack clears done.flip and restores yield and forecast exactly',
    !(back.planting.done && back.planting.done.flip) &&
    Math.abs(yBack - yBefore) < 1e-9 &&
    Math.abs(fBack - fBefore) < 1e-9 &&
    back.planting.workflow.history.slice(-1)[0].kind === 'flip',
    { done: back.planting.done, yBack, yBefore, fBack, fBefore });

  // Merge.js joins done.flip across two devices
  const baseM = clone(plan);
  const devA = put(clone(plan), pRec);
  const devB = put(clone(plan), { ...p, note: 'checked from phone' });
  const joined = M.merge(baseM, devA, devB);
  const mergedP = joined.plan.plantings.find(q => q.id === p.id);
  check('js/merge.js preserves done.flip alongside a concurrent edit from another device',
    mergedP && mergedP.done && mergedP.done.flip === early && mergedP.note === 'checked from phone',
    mergedP && { done: mergedP.done, note: mergedP.note });
}

// ── 7. Delay ("Keep picking longer...") moves harvestEnd / standEnd and respects Rails.refusal ──
{
  const p1 = makeP('dl-1', tomCrop.id, `${year}-05-01`, { harvestEnd: `${year}-09-10`, turnover: 7 });
  const p2 = makeP('dl-2', letCrop.id, `${year}-09-25`, { harvestEnd: `${year}-11-15` });
  const plDl = addP(addP(basePlan, p1), p2);
  const eDl = E.create(plDl, Lib);

  // Valid extension inside gap: Sep 10 -> Sep 15 (turnover ends Sep 22 < Sep 25)
  const ext = W.delay(eDl, p1, 'out', `${year}-09-15`);
  const eExt = E.create(put(plDl, ext.planting), Lib);
  const stExt = W.step(eExt, ext.planting, 'out');
  check('delaying Pull out moves harvestEnd and updates the Pull out step with delayedFrom',
    ext && ext.days === 5 && ext.moves === false && ext.planting.harvestEnd === `${year}-09-15` &&
    stExt && iso(stExt.planned) === `${year}-09-15` && stExt.delayedFrom === `${year}-09-10`,
    { ext, stExt });
  check('a valid Pull out extension inside the gap passes Rails.refusal',
    R.refusal(eDl, eExt, [ext.planting.id]) === null, R.refusal(eDl, eExt, [ext.planting.id]));

  // Overlapping extension: Sep 10 -> Sep 22 (turnover ends Sep 29 >= Sep 25 -> collides with p2!)
  const over = W.delay(eDl, p1, 'out', `${year}-09-22`);
  const eOver = E.create(put(plDl, over.planting), Lib);
  const ref = R.refusal(eDl, eOver, [over.planting.id]);
  check('extending Pull out into a following crop or its turnover days is refused by Rails.refusal',
    ref !== null && ref.kind === 'overlap', ref);

  // Returning to first removes tasks.delay.out AND restores implicit harvestEnd when planting had none
  const pImplicit = heatedTunnel.find(x => !x.p.harvestEnd && iso(W.step(eng, x.p, 'out').planned) < `${year}-12-20`);
  if (pImplicit) {
    const wasDay = iso(W.step(eng, pImplicit.p, 'out').planned);
    const d1 = W.delay(eng, pImplicit.p, 'out', plus(wasDay, 4));
    const e1 = E.create(put(plan, d1.planting), Lib);
    const dBack = W.delay(e1, d1.planting, 'out', wasDay);
    check('moving Pull out back to its first planned day clears tasks.delay.out and removes synthetic harvestEnd',
      dBack && !dBack.planting.harvestEnd && !W.delayOf(dBack.planting, 'out'),
      dBack && { harvestEnd: dBack.planting.harvestEnd, delay: W.delayOf(dBack.planting, 'out') });
  }

  // Established stand: delaying Pull out is refused (never writes unshaped standEnd)
  let standErr = '';
  try {
    W.delay(eStand, endingStand, 'out', `${year}-10-25`);
  } catch (err) {
    standErr = err.message;
  }
  check('delaying an established stand Pull out is refused instead of writing unshaped standEnd',
    /perennial stand/i.test(standErr), standErr);

  // Every field written by Week.delay, Week.record, and Week.takeBack matches tests/plan_shape.cjs
  const shDelay = SH.check(ext.planting, 'plantings[]');
  const recShape = W.record(eDl, inv0, p1, 'out', { date: `${year}-09-01`, follow: true }, ctx(`${year}-09-01`)).planting;
  const shRec = SH.check(recShape, 'plantings[]');
  const backShape = W.takeBack(E.create(put(plDl, recShape), Lib), inv0, recShape, 'out', ctx(`${year}-09-01`)).planting;
  const shBack = SH.check(backShape, 'plantings[]');
  check('every planting written by Pull out delay, record, and takeBack has zero unknown or wrong fields in plan_shape',
    !shDelay.unknown.length && !shDelay.wrong.length && !shRec.unknown.length && !shRec.wrong.length && !shBack.unknown.length && !shBack.wrong.length,
    { shDelay, shRec, shBack });

  // Two devices: Device A delays harvestEnd (Sep 10 -> Sep 15) while Device B edits harvestEnd directly (Sep 10 -> Sep 18)
  const devA = put(clone(plDl), ext.planting);
  const devB = put(clone(plDl), { ...p1, harvestEnd: `${year}-09-18` });
  const mergedDl = M.merge(clone(plDl), devA, devB);
  const joinedP = mergedDl.plan.plantings.find(q => q.id === p1.id);
  const stJoined = W.step(E.create(mergedDl.plan, Lib), joinedP, 'out');
  check('merging concurrent harvestEnd delay and direct harvestEnd edit never shows a mismatched delayedFrom',
    joinedP && stJoined && iso(stJoined.planned) === joinedP.harvestEnd && (!stJoined.delayedFrom || iso(stJoined.planned) === W.delayOf(joinedP, 'out').to),
    { joinedP: joinedP && { harvestEnd: joinedP.harvestEnd, tasks: joinedP.tasks }, stJoined });

  // Refuses before field or past plan year
  let beforeErr = '';
  let pastYearErr = '';
  try {
    W.delay(eDl, p1, 'out', `${year}-04-20`);
  } catch (err) {
    beforeErr = err.message;
  }
  try {
    W.delay(eDl, p1, 'out', `${year + 1}-01-10`);
  } catch (err) {
    pastYearErr = err.message;
  }
  check('delaying Pull out before field date or past the plan year is refused',
    /goes into the bed/i.test(beforeErr) && /plan’s year/i.test(pastYearErr),
    [beforeErr, pastYearErr]);
}

// ── 8. No Skip on Pull out ──
{
  const p = heatedTunnel[0].p;
  let skipErr = '';
  try {
    W.skip(p, 'out', `${year}-06-01`);
  } catch (err) {
    skipErr = err.message;
  }
  check('Week.skip refuses skipping Pull out', /cannot be skipped/i.test(skipErr), skipErr);
  const stale = { ...p, tasks: { skip: { out: `${year}-06-01` } } };
  const eStale = E.create(put(plan, stale), Lib);
  const stStale = W.step(eStale, stale, 'out');
  check('a stale saved skip on out is ignored by Week.steps', !!stStale && stStale.skipped === null, stStale);
}

// ── 9. Loose ends: Week.leftIn() ──
{
  check('leftIn returns empty before any Pull out day has passed',
    W.leftIn(eng, plan, year, `${year}-01-15`).length === 0);

  const b1 = { id: 'li-b1', gardenId: heatedGarden.id, bed: '81', type: 'RB', l: 50, w: 3, active: true };
  const b2 = { id: 'li-b2', gardenId: heatedGarden.id, bed: '82', type: 'RB', l: 50, w: 3, active: true };
  const a1 = { id: 'li-p1', cropId: tomCrop.id, bedId: 'li-b1', date: `${year}-05-01`, harvestEnd: `${year}-11-24`, turnover: 7, ft: 50 };
  const a2 = { id: 'li-p2', cropId: tomCrop.id, bedId: 'li-b2', date: `${year}-05-01`, harvestEnd: `${year}-11-24`, turnover: 7, ft: 50 };
  const fol = { id: 'li-fol', cropId: letCrop.id, bedId: 'li-b2', date: `${year}-12-02`, harvestEnd: `${year}-12-30`, ft: 50 };
  const plLi = { ...plan, beds: [...plan.beds, b1, b2], plantings: [...plan.plantings, a1, a2, fol] };
  const eLi = E.create(plLi, Lib);

  // On Nov 24 (due day itself), NOT overdue yet
  const onDue = W.leftIn(eLi, plLi, year, `${year}-11-24`).filter(x => x.members.some(m => m.p.id.startsWith('li-')));
  check('leftIn does not list a crop on its pull-out day itself', onDue.length === 0, onDue);

  // On Nov 28 (past due), BOTH beds merge into ONE Loose ends item even though bed 81 and bed 82 have different nextHere
  const overdue = W.leftIn(eLi, plLi, year, `${year}-11-28`).filter(x => x.members.some(m => m.p.id.startsWith('li-')));
  const item = overdue[0];
  check('leftIn lists overdue Pull out once per crop, house and due day, even when beds have different next crops',
    overdue.length === 1 &&
    item.members.length === 2 &&
    item.items.length === 2 &&
    item.items.every(i => i.kind === 'out') &&
    item.prompt.includes('beds 81 and 82') &&
    item.prompt.includes('due out Nov 24'),
    overdue);

  // Recording done.flip clears it from leftIn
  const r1 = W.record(eLi, inv0, a1, 'out', { date: `${year}-11-25` }, ctx(`${year}-11-28`)).planting;
  const r2 = W.record(eLi, inv0, a2, 'out', { date: `${year}-11-25` }, ctx(`${year}-11-28`)).planting;
  const plDone = put(put(plLi, r1), r2);
  const afterDone = W.leftIn(E.create(plDone, Lib), plDone, year, `${year}-11-28`).filter(x => x.members.some(m => m.p.id.startsWith('li-')));
  check('leftIn drops a crop once Pull out is recorded (done.flip)', afterDone.length === 0, afterDone);

  // Delaying past today clears it from leftIn
  const d1 = W.delay(eLi, a1, 'out', `${year}-12-05`).planting;
  const d2 = W.delay(eLi, a2, 'out', `${year}-12-05`).planting;
  const plDel = put(put(plLi, d1), d2);
  const afterDel = W.leftIn(E.create(plDel, Lib), plDel, year, `${year}-11-28`).filter(x => x.members.some(m => m.p.id.startsWith('li-')));
  check('leftIn drops a crop once Still picking extends it to or past today', afterDel.length === 0, afterDel);

  // Marking failed clears it from leftIn
  const f1 = W.fail(a1, `${year}-11-20`, `${year}-11-28T12:00:00.000Z`);
  const f2 = W.fail(a2, `${year}-11-20`, `${year}-11-28T12:00:00.000Z`);
  const plFail = put(put(plLi, f1), f2);
  const afterFail = W.leftIn(E.create(plFail, Lib), plFail, year, `${year}-11-28`).filter(x => x.members.some(m => m.p.id.startsWith('li-')));
  check('leftIn drops a crop marked failed', afterFail.length === 0, afterFail);
}

// ── 10. Issue #664: early Pull out on established stands and shared standId mates ──
{
  const b1 = { id: 'st664-b1', gardenId: heatedGarden.id, bed: '71', type: 'RB', l: 50, w: 3, active: true };
  const b2 = { id: 'st664-b2', gardenId: heatedGarden.id, bed: '72', type: 'RB', l: 50, w: 3, active: true };
  const b3 = { id: 'st664-b3', gardenId: heatedGarden.id, bed: '73', type: 'RB', l: 50, w: 3, active: true };
  const standP = {
    id: 'st664-early',
    cropId: tomCrop.id,
    bedId: b1.id,
    date: `${year}-05-01`,
    ft: 50,
    established: true,
    standId: 'st664-one',
    standEnd: `${year}-10-15`,
    turnover: 7
  };
  const plEarly = { ...plan, beds: [...plan.beds, b1], plantings: [...plan.plantings, standP] };
  const eEarly = E.create(plEarly, Lib);
  const earlyDay = `${year}-04-15`;
  let recEarly = null;
  let earlyErr = '';
  try {
    recEarly = W.record(eEarly, inv0, standP, 'out', { date: earlyDay }, ctx(earlyDay));
  } catch (err) {
    earlyErr = err.message;
  }
  const pEarlyAfter = recEarly && recEarly.planting;
  const eEarlyAfter = pEarlyAfter ? E.create(put(plEarly, pEarlyAfter), Lib) : null;
  const remEarly = eEarlyAfter ? eEarlyAfter.removalOf(pEarlyAfter) : null;
  check('an established stand accepts a Pull out recorded before p.date while standing in the bed and frees its bed from that day plus turnover',
    !earlyErr && pEarlyAfter && pEarlyAfter.done && pEarlyAfter.done.flip === earlyDay &&
    remEarly && iso(remEarly.out) === earlyDay &&
    iso(remEarly.freeFrom) === plus(earlyDay, 8),
    { earlyErr, done: pEarlyAfter && pEarlyAfter.done, remEarly });

  let preOccErr = '';
  try {
    W.record(eEarly, inv0, standP, 'out', { date: `${year - 1}-12-31` }, ctx(earlyDay));
  } catch (err) {
    preOccErr = err.message;
  }
  check('an established stand still refuses a Pull out date before engine.occupancyFrom',
    /goes into the bed/i.test(preOccErr) && preOccErr.includes(`${year}-01-01`), preOccErr);

  // Shared standId: clearing mate 1 satisfies mate 2 in steps, lines, leftIn, and record; takeBack restores both
  const mate1 = {
    id: 'st664-m1',
    cropId: tomCrop.id,
    bedId: b1.id,
    date: `${year}-04-01`,
    ft: 50,
    established: true,
    standId: 'st664-shared',
    standEnd: `${year}-10-15`,
    turnover: 7
  };
  const mate2 = {
    id: 'st664-m2',
    cropId: tomCrop.id,
    bedId: b1.id,
    date: `${year}-05-01`,
    ft: 50,
    established: true,
    standId: 'st664-shared',
    standEnd: `${year}-10-15`,
    turnover: 7
  };
  const otherBedP = {
    id: 'st664-other',
    cropId: tomCrop.id,
    bedId: b2.id,
    date: `${year}-05-01`,
    ft: 50,
    harvestEnd: `${year}-10-15`,
    turnover: 7
  };
  const diffBedSameId = {
    id: 'st664-diffbed',
    cropId: tomCrop.id,
    bedId: b3.id,
    date: `${year}-05-01`,
    ft: 50,
    established: true,
    standId: 'st664-shared',
    standEnd: `${year}-10-15`,
    turnover: 7
  };
  const plShared = {
    ...plan,
    beds: [...plan.beds, b1, b2, b3],
    plantings: [...plan.plantings, mate1, mate2, otherBedP, diffBedSameId]
  };
  const eShared = E.create(plShared, Lib);
  const clearDay = `${year}-09-10`;
  const recMate1 = W.record(eShared, inv0, mate1, 'out', { date: clearDay }, ctx(clearDay));
  const plAfterMate1 = put(plShared, recMate1.planting);
  const eAfterMate1 = E.create(plAfterMate1, Lib);

  const st1 = W.step(eAfterMate1, recMate1.planting, 'out');
  const st2 = W.step(eAfterMate1, mate2, 'out');
  const stDiff = W.step(eAfterMate1, diffBedSameId, 'out');
  check('clearing mate 1 of a shared stand leaves 0 open Pull out steps on mate 2 while keeping a different bed open',
    st1 && st1.done === clearDay && !st1.passed &&
    st2 && st2.done === null && st2.passed === true &&
    stDiff && stDiff.done === null && stDiff.passed === false,
    { st1, st2, stDiff });

  const linesAfter = W.lines(eAfterMate1, plAfterMate1, year).filter(l => l.section === 'out');
  const clearedLine = linesAfter.find(l => l.date === clearDay && l.members.some(m => m.p.id === mate1.id));
  const octLine = linesAfter.find(l => l.date === `${year}-10-15` && l.members.some(m => m.p.id === otherBedP.id));
  check('a cleared stand mate joins the cleared stand line instead of polluting another bed on the old due day',
    !!clearedLine && clearedLine.state === 'done' && clearedLine.doneOn === clearDay &&
    clearedLine.open.length === 0 && clearedLine.members.some(m => m.p.id === mate2.id) &&
    !!octLine && octLine.state === 'open' && !octLine.members.some(m => m.p.id === mate2.id) &&
    !octLine.place.includes('71'),
    { clearedLine: clearedLine && { date: clearedLine.date, state: clearedLine.state, place: clearedLine.place, ids: clearedLine.members.map(m => m.p.id) },
      octLine: octLine && { date: octLine.date, state: octLine.state, place: octLine.place, ids: octLine.members.map(m => m.p.id) } });

  const looseAfter = W.leftIn(eAfterMate1, plAfterMate1, year, `${year}-10-20`);
  const looseMate = looseAfter.filter(x => x.members.some(m => m.p.id === mate1.id || m.p.id === mate2.id));
  const looseOther = looseAfter.filter(x => x.members.some(m => m.p.id === otherBedP.id));
  check('clearing mate 1 leaves 0 Loose ends for mate 1 and mate 2 while keeping other beds overdue',
    looseMate.length === 0 && looseOther.length === 1,
    { looseMate, looseOther: looseOther.map(x => x.place) });

  let dupMateErr = '';
  try {
    W.record(eAfterMate1, inv0, mate2, 'out', { date: `${year}-09-12` }, ctx(`${year}-09-12`));
  } catch (err) {
    dupMateErr = err.message;
  }
  check('recording Pull out on mate 2 after mate 1 already cleared the stand is refused',
    /already recorded/i.test(dupMateErr) && dupMateErr.includes(clearDay), dupMateErr);

  const backMate1 = W.takeBack(eAfterMate1, inv0, recMate1.planting, 'out', ctx(`${year}-09-12`));
  const plBackMate1 = put(plAfterMate1, backMate1.planting);
  const eBackMate1 = E.create(plBackMate1, Lib);
  const st1Back = W.step(eBackMate1, backMate1.planting, 'out');
  const st2Back = W.step(eBackMate1, mate2, 'out');
  const looseBack = W.leftIn(eBackMate1, plBackMate1, year, `${year}-10-20`).filter(x => x.members.some(m => m.p.id === mate2.id));
  check('taking back mate 1 restores open Pull out steps and Loose ends for both mates',
    st1Back && !st1Back.done && !st1Back.passed &&
    st2Back && !st2Back.done && !st2Back.passed &&
    looseBack.length === 1,
    { st1Back, st2Back, looseBackCount: looseBack.length });
}

finished = true;

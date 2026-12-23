'use strict';
/* Scout "what needs me" (#1158):
 * - engine.warnings() structured day/side fields on frost and field warnings, with zero movement on the plan
 * - river.js read() resolving varieties unambiguously by varietyId (even when two varieties share a name)
 * - scoutneeds.js order (late -> settle -> seed/early by day -> summer open beds), crop-group grouping,
 *   missing counts, 28-day orange ring rule, expected example, and speed (< 200 ms).
 * usage: node scoutneeds_test.cjs <app-dir> <plan.json> [old-js-dir]
 */
const fs = require('node:fs');
const path = require('node:path');
const [appDir, planFile, oldDir] = process.argv.slice(2);
const results = [];
const fail = [];
let finished = false;
let stopped = '';
process.on('uncaughtException', e => {
  stopped = String((e && e.stack) || e).split('\n').slice(0, 3).join(' | ');
  process.exit(1);
});
process.on('exit', () => {
  if (!finished) {
    results.push(`FAIL (the test stopped before its end) ${stopped}`);
    fail.push('(the test stopped before its end)');
  }
  console.log(results.join('\n'));
  console.log(JSON.stringify({ passed: results.length - fail.length, of: results.length, failed: fail }));
});
const check = (name, ok, detail) => {
  results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || detail === undefined ? '' : ' ' + JSON.stringify(detail).slice(0, 600)}`);
  if (!ok) fail.push(name);
};

global.window = global;
const req = f => require(path.resolve(appDir, 'js', f));
const Lib = req('library.js');
const E = req('engine.js');
const IO = req('planio.js');
const SL = req('seedlib.js');
const River = req('river.js');
const Needs = req('scoutneeds.js');
req('sowing.js');
const F = req('forecast.js');

const D = E.s2d;
const S = E.d2s;
const clone = x => JSON.parse(JSON.stringify(x));
const rawPlan = JSON.parse(fs.readFileSync(planFile, 'utf8'));
const farmPlan = rawPlan.format ? IO.unpack(rawPlan) : IO.split(rawPlan).core;
const farmEng = E.create(farmPlan, Lib);

// ── 1. Engine warnings() structured day & side fields (Rule 3) ──
{
  const plan = IO.blank(Lib, {
    farm: 'Warning Fields Farm',
    year: 2027,
    dates: { frostLast: '05-03', frostFirst: '10-15', firstCoolField: '04-15', firstWarmField: '05-01', lastOutdoorField: '09-15' },
  });
  plan.gardens.push(
    { id: 'gf', name: 'Front Field', type: 'field', frost: true, frostOffset: 0, active: true },
    { id: 'gt', name: 'High Tunnel', type: 'tunnel', frost: true, frostOffset: 14, active: true }
  );
  plan.beds.push(
    { id: 'bf1', gardenId: 'gf', bed: '1', w: 3, l: 40, active: true },
    { id: 'bt1', gardenId: 'gt', bed: '1', w: 3, l: 40, active: true }
  );
  const pEarly = { id: 'p-early', bedId: 'bf1', cropId: 'tomato', date: '2027-05-01', ft: 40 };
  const pLateOut = { id: 'p-late', bedId: 'bf1', cropId: 'radish', date: '2027-09-20', ft: 40 };
  const pCut = { id: 'p-cut', bedId: 'bf1', cropId: 'bean_bush', date: '2027-08-25', ft: 40 };
  const pRunPast = { id: 'p-past', bedId: 'bt1', cropId: 'tomato', date: '2027-08-01', ft: 40, harvestEnd: '2027-11-10' };
  plan.plantings.push(pEarly, pLateOut, pCut, pRunPast);
  const eng = E.create(plan, Lib);

  const wEarly = eng.warnings(pEarly);
  const fEarly = wEarly.find(w => w.k === 'field' && w.side === 'early');
  const sFrost = wEarly.find(w => w.k === 'frost' && w.side === 'spring');
  check(
    'early field and spring frost warnings carry structured ISO day matching text',
    !!fEarly && fEarly.day === '2027-05-03' && fEarly.t.includes('2027-05-03') &&
      !!sFrost && sFrost.day === '2027-05-03' && sFrost.t.includes('2027-05-03'),
    wEarly
  );

  const wLate = eng.warnings(pLateOut);
  const fLate = wLate.find(w => w.k === 'field' && w.side === 'late');
  check(
    'late outdoor field warning carries structured ISO day and side late',
    !!fLate && fLate.day === '2027-09-15' && fLate.t.includes('2027-09-15'),
    wLate
  );

  const rCut = eng.calc(pCut);
  const wCut = eng.warnings(pCut, rCut);
  const fallCut = wCut.find(w => w.k === 'frost' && w.side === 'fall');
  check(
    'fall frost-cut warning carries structured ISO day and side fall',
    !!rCut.frostCut && !!fallCut && fallCut.day === S(rCut.frostCut.day) && fallCut.t.includes(fallCut.day),
    { frostCut: rCut && rCut.frostCut, wCut }
  );

  const wPast = eng.warnings(pRunPast);
  const fallPast = wPast.find(w => w.k === 'frost' && w.side === 'fall');
  check(
    'tunnel harvest-past-frost warning carries structured ISO day and side fall',
    !!fallPast && fallPast.day === '2027-10-29' && fallPast.t.includes('2027-10-29'),
    wPast
  );
}

// ── 2. Zero movement on the made-up farm against the build before ──
if (oldDir) {
  const oldE = require(path.resolve(oldDir, 'engine.js'));
  const oldLib = require(path.resolve(oldDir, 'library.js'));
  const oldEng = oldE.create(farmPlan, oldLib);
  let movedDates = 0;
  let movedSeed = 0;
  let movedYield = 0;
  let movedWarnText = 0;
  let revNew = 0;
  let revOld = 0;
  for (const p of farmPlan.plantings) {
    const a = farmEng.calc(p);
    const b = oldEng.calc(p);
    if (!a || !b) {
      if (!!a !== !!b) movedDates++;
      continue;
    }
    if (+a.field !== +b.field || +a.first !== +b.first || +a.last !== +b.last || +(a.sow || 0) !== +(b.sow || 0)) movedDates++;
    if ((a.seeds || 0) !== (b.seeds || 0) || (a.seedG || 0) !== (b.seedG || 0)) movedSeed++;
    const ya = farmEng.givenOf(p, a);
    const yb = oldEng.givenOf(p, b);
    if (Math.round((ya?.units || 0) * 1000) !== Math.round((yb?.units || 0) * 1000)) movedYield++;
    revNew += (ya?.units || 0) * (ya?.price || 0);
    revOld += (yb?.units || 0) * (yb?.price || 0);
    const wa = farmEng.warnings(p, a).map(w => w.k + ':' + w.t);
    const wb = oldEng.warnings(p, b).map(w => w.k + ':' + w.t);
    if (JSON.stringify(wa) !== JSON.stringify(wb)) movedWarnText++;
  }
  check(
    'adding day/side to warnings moves zero dates, seed, yield, revenue, or warning text on the farm',
    movedDates === 0 && movedSeed === 0 && movedYield === 0 && movedWarnText === 0 && Math.abs(revNew - revOld) < 1e-6,
    { movedDates, movedSeed, movedYield, movedWarnText, revNew, revOld }
  );
}

// ── 3. #1158 Expected example + Rule 4 duplicate variety names ("Deco Jaune") ──
{
  const plan = clone(farmPlan);
  plan.settings.year = 2027;
  plan.settings.frostLast = '05-03';
  plan.settings.frostFirst = '10-20';
  plan.settings.firstWarmField = '05-01';
  plan.settings.firstCoolField = '04-15';
  const fieldGarden = plan.gardens
    .filter(g => g.active !== false && g.type === 'field')
    .sort(
      (a, b) =>
        plan.beds.filter(x => x.gardenId === b.id && x.active !== false && farmEng.isSoilBed(x)).length -
        plan.beds.filter(x => x.gardenId === a.id && x.active !== false && farmEng.isSoilBed(x)).length
    )[0];
  fieldGarden.frost = true;
  fieldGarden.frostOffset = 0;
  const fieldBeds = plan.beds.filter(b => b.gardenId === fieldGarden.id && b.active !== false && farmEng.isSoilBed(b)).slice(0, 8);
  check('made-up farm has at least 8 active soil beds in a field garden', fieldBeds.length === 8, {
    garden: fieldGarden.name,
    beds: fieldBeds.length,
  });

  // Two varieties sharing the exact same name "Deco Jaune" (Rule 4)
  const vShort = { id: 'v-deco-1', cropId: 'tomato', name: 'Deco Jaune', supplier: 'Johnny’s', active: true };
  const vPlenty = { id: 'v-deco-2', cropId: 'tomato_cherry', name: 'Deco Jaune', supplier: 'High Mowing', active: true };
  const vNoLot = { id: 'v-uncounted', cropId: 'tomato', name: 'Uncounted Plum', active: true };
  plan.varieties = plan.varieties.concat([vShort, vPlenty, vNoLot]);

  // Clear existing plantings so the expected example is exact and isolated
  plan.plantings = [];
  // 8 tomato beds in the same field garden planned for May 1 (5 trellised + 3 cherry -> one "tomato" crop group!)
  // Give the first bed an exact Feb 1 sowing needing 16 seeds (16 plants, germ 100%, buffer 0% -> 16 seeds; or exact calibration).
  plan.settings.germ = 100;
  plan.settings.buffer = 0;
  const tomCrop = Lib.crops.find(c => c.id === 'tomato');
  const cherryCrop = Lib.crops.find(c => c.id === 'tomato_cherry');
  plan.crops = (plan.crops || []).filter(c => c.id !== 'tomato' && c.id !== 'tomato_cherry').concat([
    { ...tomCrop, id: 'tomato', germ: 100, spare: 0, spc: 1, inRow: 24, rowSp: 36, rowsPerBed: 1, tray: 16 },
    { ...cherryCrop, id: 'tomato_cherry', germ: 100, spare: 0, spc: 1, inRow: 24, rowSp: 36, rowsPerBed: 1, tray: 16 },
  ]);
  for (let i = 0; i < 8; i++) {
    const b = fieldBeds[i];
    // 32 ft / 24 in = 16 plants -> 16 seeds on the first bed with explicit sowOn Feb 1
    plan.plantings.push({
      id: 'p-ex-' + i,
      bedId: b.id,
      cropId: i < 5 ? 'tomato' : 'tomato_cherry',
      varietyId: i === 0 ? vShort.id : i === 5 ? vPlenty.id : i < 5 ? vNoLot.id : undefined,
      date: '2027-05-01',
      ...(i === 0 ? { sowOn: '2027-02-01' } : {}),
      ft: 32,
      rowsPerBed: 1,
    });
  }
  const eng = E.create(plan, Lib, { sowing: false });
  const r0 = eng.calc(plan.plantings[0]);
  check('expected example first tomato bed needs exactly 16 seeds on Feb 1', r0 && r0.seeds === 16 && S(r0.sow) === '2027-02-01', {
    seeds: r0 && r0.seeds,
    sow: r0 && S(r0.sow),
  });

  const inv = {
    v: 1,
    lots: [
      { id: 'lot-1', key: 'v:' + vShort.id, unit: 'seeds', quantity: 15, usable: true, status: 'usable', lotNumber: 'A1' },
      { id: 'lot-2', key: 'v:' + vPlenty.id, unit: 'seeds', quantity: 200, usable: true, status: 'usable', lotNumber: 'B1' },
    ],
    adjustments: [],
  };
  const today = '2027-01-15';
  const river = River.create(() => ({ engine: eng, inventory: inv, today }));

  // Rule 4 checks on js/river.js directly
  const byName = river.call('seed_stock', { variety: 'Deco Jaune' });
  const byId1 = river.call('seed_stock', { varietyId: vShort.id });
  const byId2 = river.call('seed_stock', { varietyId: vPlenty.id });
  const byBothBad = river.call('seed_stock', { variety: 'Wrong Name', varietyId: vShort.id });
  const byEmpty = river.call('seed_stock', {});
  const byMissing = river.call('seed_stock', { varietyId: 'no-such-id' });
  const previewById = river.call('preview_seed_count', { varietyId: vShort.id, quantity: 30, unit: 'seeds' });
  check(
    'river.read resolves duplicate variety names cleanly by varietyId while keeping name lookup ambiguous',
    byName.status === 'variety' && byName.choices?.length === 2 &&
      byId1.status === 'stock' && byId1.varietyId === vShort.id && byId1.summary?.[0]?.onHand === 15 && byId1.summary?.[0]?.next?.short === 1 &&
      byId2.status === 'stock' && byId2.varietyId === vPlenty.id && byId2.summary?.[0]?.onHand === 200 && byId2.summary?.[0]?.next?.short === 0 &&
      byBothBad.status === 'variety' && byEmpty.status === 'invalid' && byMissing.status === 'variety' &&
      previewById.status === 'preview' && previewById.before === 15 && previewById.quantity === 30 && previewById.next?.short === 0,
    { byName, byId1, byId2, byBothBad, byEmpty, previewById }
  );

  // Expected example check through LRFScoutNeeds.read()
  const tasks = [
    { state: 'open', due: '2027-02-01', title: 'Sow tomato', before: false, items: () => [{ id: 'p-ex-0' }] },
  ];
  const res = Needs.read({
    engine: eng,
    today,
    tasks,
    settleCount: 0,
    inventory: inv,
    seedStock: args => river.call('seed_stock', args),
  });
  check(
    'expected example: Nothing is late, then 1 seed short (Feb 1), then 8 tomato beds 2 days early (May 1), in order',
    res.lead === 'Nothing is late. Next is sow tomato, Feb 1.' &&
      res.list.length >= 2 &&
      res.list[0].kind === 'seed' && res.list[0].varietyId === vShort.id && res.list[0].short === 1 &&
      res.list[0].need === 16 && res.list[0].have === 15 && res.list[0].day === '2027-02-01' && res.list[0].hot === true &&
      res.list[1].kind === 'early' && res.list[1].beds === 8 && res.list[1].days === 2 && res.list[1].day === '2027-05-01' &&
      res.list[1].to === '2027-05-03' && res.list[1].frost === true && res.list[1].hot === false &&
      res.list[1].name === '8 tomato beds go in 2 days early' &&
      res.hot === true,
    { lead: res.lead, hot: res.hot, first2: res.list.slice(0, 2) }
  );
  // Rule 2: Uncounted Plum (no lot on Seeds) must NOT be claimed short
  check(
    'missing seed lot claims no shortage (Uncounted Plum omitted)',
    !res.list.some(x => x.kind === 'seed' && x.varietyId === vNoLot.id),
    res.list.filter(x => x.kind === 'seed')
  );
}

// ── 4. All 4 kinds, settle order, day interleaving, grouping, 28-day ring boundary, missing inventory ──
{
  const plan = IO.blank(Lib, {
    farm: 'Order & Ring Farm',
    year: 2027,
    dates: { frostLast: '05-03', frostFirst: '10-15', firstCoolField: '04-15', firstWarmField: '05-01', lastOutdoorField: '09-15' },
  });
  plan.settings.germ = 100;
  plan.settings.buffer = 0;
  plan.gardens.push(
    { id: 'g1', name: 'South Field', type: 'field', frost: true, frostOffset: 0, active: true },
    { id: 'g2', name: 'North Field', type: 'field', frost: true, frostOffset: 0, active: true }
  );
  plan.beds.push(
    { id: 'b1', gardenId: 'g1', bed: '1', w: 3, l: 40, active: true },
    { id: 'b2', gardenId: 'g1', bed: '2', w: 3, l: 40, active: true },
    { id: 'b3', gardenId: 'g1', bed: '3', w: 3, l: 40, active: true },
    { id: 'b4', gardenId: 'g2', bed: '1', w: 3, l: 40, active: true },
    { id: 'b5', gardenId: 'g2', bed: '2', w: 3, l: 40, active: true },
    { id: 'b6', gardenId: 'g2', bed: '3', w: 3, l: 40, active: true }
  );
  const vPep = { id: 'v-pep', cropId: 'pepper', name: 'King of the North', active: true };
  plan.varieties.push(vPep);
  plan.plantings.push(
    // b1: tomato in South Field on May 1 (early by 2 days)
    { id: 'p-t1', bedId: 'b1', cropId: 'tomato', date: '2027-05-01', ft: 40 },
    // b2: pepper in South Field on May 1 (different crop group -> separate line from tomato!)
    { id: 'p-p1', bedId: 'b2', cropId: 'pepper', date: '2027-05-01', ft: 40 },
    // b3: tomato in South Field already planted (must NOT show as early!)
    { id: 'p-done', bedId: 'b3', cropId: 'tomato', date: '2027-05-01', ft: 40, done: { plant: '2027-05-01' } },
    // b4: tomato in North Field on May 1 (different garden -> separate line!) + later pepper sowing May 5 for Jul 1
    { id: 'p-t2', bedId: 'b4', cropId: 'tomato', date: '2027-05-01', ft: 40 },
    // b5: empty May 15..Jun 9 (26 days), planted Jun 10 through Sep 20 -> NOT a 30-day gap!
    { id: 'p-g26', bedId: 'b5', cropId: 'kale', date: '2027-06-10', ft: 40, hw: 80 },
    // b6: empty May 15..Jun 13 (30 days), planted Jun 14 through Sep 20 -> IS a 30-day gap!
    // Also carries a pepper planting sown May 5 for Jul 1? Keep b6 empty until Jun 14; put May 5 pepper sowing on b5 Jul 10!
    { id: 'p-g30', bedId: 'b6', cropId: 'kale', date: '2027-06-14', ft: 40, hw: 80 },
    { id: 'p-pep-may5', bedId: 'b5', cropId: 'pepper', varietyId: vPep.id, date: '2027-07-01', sowOn: '2027-05-05', ft: 40 }
  );
  const eng = E.create(plan, Lib, { sowing: false });
  const inv = {
    v: 1,
    lots: [{ id: 'lot-pep', key: 'v:' + vPep.id, unit: 'seeds', quantity: 1, usable: true, status: 'usable' }],
    adjustments: [],
  };

  // Case A: Full ordering — late -> settle -> early (May 1) BEFORE seed (May 5) -> summer open bed (b6 only, not b5)
  const todayA = '2027-04-01';
  const riverA = River.create(() => ({ engine: eng, inventory: inv, today: todayA }));
  const tasksA = [
    { state: 'open', due: '2026-12-15', title: 'Sow garlic', before: true, items: () => [{ id: 'old' }] },
    { state: 'open', due: '2027-03-28', title: 'Sow lettuce', before: false, items: () => [{ id: 'late1' }] },
    { state: 'open', due: '2027-04-05', title: 'Sow basil', before: false, items: () => [{ id: 'next1' }] },
  ];
  const resA = Needs.read({
    engine: eng,
    today: todayA,
    tasks: tasksA,
    settleCount: 2,
    inventory: inv,
    seedStock: args => riverA.call('seed_stock', args),
  });
  const kindsA = resA.list.map(x => x.kind);
  check(
    'exact order: late (excluding prior-year before jobs), settle, dated (May 1 early before May 5 seed), summer gaps last',
    resA.lateCount === 1 &&
      resA.lead === '1 job late. Start there.' &&
      kindsA[0] === 'late' &&
      kindsA[1] === 'settle' && resA.list[1].count === 2 &&
      resA.list[2].kind === 'early' && resA.list[2].day === '2027-05-01' &&
      resA.list.findIndex(x => x.kind === 'early') < resA.list.findIndex(x => x.kind === 'seed') &&
      kindsA.at(-1) === 'gaps',
    { lateCount: resA.lateCount, lead: resA.lead, items: resA.list.map(x => [x.kind, x.day || '', x.name]) }
  );

  // Rule 5: tomato & pepper in South Field stay separate; tomato in North Field stays separate; already-planted b3 excluded
  const earliesA = resA.list.filter(x => x.kind === 'early');
  check(
    'early plantings separate by crop group and garden and exclude already-planted beds',
    earliesA.length === 3 &&
      earliesA.some(x => x.group === 'tomato' && x.gardenId === 'g1' && x.beds === 1) &&
      earliesA.some(x => x.group === 'pepper' && x.gardenId === 'g1' && x.beds === 1) &&
      earliesA.some(x => x.group === 'tomato' && x.gardenId === 'g2' && x.beds === 1) &&
      !earliesA.some(x => x.plantingIds.includes('p-done')),
    earliesA
  );

  // Kind 4 exact daily count: b5 (26 days) excluded, b6 (30 days) included
  const gapItem = resA.list.find(x => x.kind === 'gaps');
  check(
    'summer open beds use exact 1-day count: 26-day gap excluded, 30-day gap included, hot false',
    !!gapItem && gapItem.count === 1 && gapItem.bedId === 'b6' && gapItem.longestDays === 30 && gapItem.hot === false,
    gapItem
  );

  // Rule 6 exact 28-day orange ring boundary: May 1 is 29 days after Apr 2 (not hot), 28 days after Apr 3 (hot!)
  const riverApr2 = River.create(() => ({ engine: eng, inventory: inv, today: '2027-04-02' }));
  const res29 = Needs.read({
    engine: eng,
    today: '2027-04-02',
    tasks: [],
    settleCount: 0,
    inventory: inv,
    seedStock: args => riverApr2.call('seed_stock', args),
  });
  const riverApr3 = River.create(() => ({ engine: eng, inventory: inv, today: '2027-04-03' }));
  const res28 = Needs.read({
    engine: eng,
    today: '2027-04-03',
    tasks: [],
    settleCount: 0,
    inventory: inv,
    seedStock: args => riverApr3.call('seed_stock', args),
  });
  check(
    'orange ring is off when earliest due is 29 days out (with summer open beds) and on at exactly 28 days',
    res29.hot === false && res29.list.some(x => x.kind === 'gaps') && res28.hot === true,
    { hot29: res29.hot, hot28: res28.hot }
  );

  // Rule 2: unavailable/null inventory claims zero seed shortages and flags missing.seeds
  const resNoInv = Needs.read({
    engine: eng,
    today: '2027-04-01',
    tasks: [],
    settleCount: 0,
    inventory: null,
    seedStock: () => ({ status: 'unavailable' }),
  });
  check(
    'unloaded seed inventory claims no shortages and marks missing.seeds',
    resNoInv.missing.seeds === true && !resNoInv.list.some(x => x.kind === 'seed'),
    { missing: resNoInv.missing, seeds: resNoInv.list.filter(x => x.kind === 'seed') }
  );

  // Row-cover advance on spring frost warning says "Safe from", not "Last frost there",
  // while an uncovered planting in the same garden keeps "Last frost there".
  const covPlan = IO.blank(Lib, {
    farm: 'Cover & Sweet Potato Farm',
    year: 2027,
    dates: { frostLast: '05-03', frostFirst: '10-15', firstCoolField: '04-01', firstWarmField: '05-01', lastOutdoorField: '09-15' },
  });
  covPlan.gardens.push({ id: 'gc', name: 'Front Field', type: 'field', frost: true, frostOffset: 0, active: true });
  covPlan.beds.push(
    { id: 'bc1', gardenId: 'gc', bed: '1', w: 3, l: 40, active: true },
    { id: 'bc2', gardenId: 'gc', bed: '2', w: 3, l: 40, active: true },
    { id: 'bc3', gardenId: 'gc', bed: '3', w: 3, l: 40, active: true },
    { id: 'bc4', gardenId: 'gc', bed: '4', w: 3, l: 40, active: true }
  );
  const tomBase = Lib.crops.find(c => c.id === 'tomato');
  covPlan.crops.push(
    { ...tomBase, id: 'sweet_potato', name: 'Sweet potato', frostTender: true },
    { ...tomBase, id: 'potato_test', name: 'Potato', frostTender: true }
  );
  covPlan.plantings.push(
    { id: 'p-cov', bedId: 'bc1', cropId: 'tomato', date: '2027-04-17', ft: 40, rowCover: true, rowCoverAdvance: 14 },
    { id: 'p-uncov', bedId: 'bc2', cropId: 'tomato', date: '2027-05-01', ft: 40 },
    { id: 'p-sp', bedId: 'bc3', cropId: 'sweet_potato', date: '2027-05-01', ft: 40 },
    { id: 'p-pot', bedId: 'bc4', cropId: 'potato_test', date: '2027-05-01', ft: 40 }
  );
  const covEng = E.create(covPlan, Lib, { sowing: false });
  const covRes = Needs.read({ engine: covEng, today: '2027-04-01', tasks: [], settleCount: 0, inventory: { v: 1, lots: [] } });
  const covEarly = covRes.list.find(x => x.kind === 'early' && x.day === '2027-04-17');
  const uncovEarly = covRes.list.find(x => x.kind === 'early' && x.group === 'tomato' && x.day === '2027-05-01');
  const spEarly = covRes.list.find(x => x.kind === 'early' && x.group === 'sweet potato');
  const potEarly = covRes.list.find(x => x.kind === 'early' && x.group === 'potato');
  check(
    'covered spring-frost planting says Safe from instead of misreporting covered date as Last frost',
    !!covEarly && covEarly.days === 2 && covEarly.to === '2027-04-19' && covEarly.frost === false &&
      covEarly.why.includes('Safe from Apr 19') && !covEarly.why.includes('Last frost') &&
      !!uncovEarly && uncovEarly.frost === true && uncovEarly.why.includes('Last frost there May 3'),
    { covEarly, uncovEarly }
  );
  check(
    'sweet potato stays separate from potato in cropGroup and early lines',
    Needs.cropGroup({ name: 'Sweet potato' }) === 'sweet potato' &&
      Needs.cropGroup({ name: 'Sweet potatoes' }) === 'sweet potato' &&
      Needs.cropGroup({ name: 'Potato' }) === 'potato' &&
      !!spEarly && spEarly.beds === 1 && spEarly.name.startsWith('1 sweet potato bed') &&
      !!potEarly && potEarly.beds === 1 && potEarly.name.startsWith('1 potato bed'),
    { spEarly, potEarly }
  );
}

// ── 5. Rule 8 performance on the full made-up farm (< 200 ms) ──
{
  const invPath = path.resolve(appDir, 'data', 'inventory.json');
  const farmInv = fs.existsSync(invPath) ? JSON.parse(fs.readFileSync(invPath, 'utf8')) : { v: 1, lots: [] };
  const today = '2027-06-27';
  const river = River.create(() => ({ engine: farmEng, inventory: farmInv, today }));
  const t0 = performance.now();
  const out = Needs.read({
    engine: farmEng,
    today,
    tasks: [],
    settleCount: 0,
    inventory: farmInv,
    seedStock: args => river.call('seed_stock', args),
  });
  const ms = performance.now() - t0;
  check('working out what needs me on the full made-up farm stays well under 200 ms', ms < 200 && Array.isArray(out.list), {
    ms: Math.round(ms * 10) / 10,
    items: out.list.length,
  });
}

finished = true;

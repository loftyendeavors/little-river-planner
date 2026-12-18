'use strict';
// #555: farm-wide last picking day per place (settings.lastPicking), off until set.
// node last_picking_test.cjs <app-dir> <plan.json> [old-js-dir]
const path = require('path');
const fs = require('fs');
const [APP, PLAN, OLD] = process.argv.slice(2);
const results = [];
const fail = [];
let finished = false;
let stopped = '';
process.on('uncaughtException', e => {
  stopped = String(e && e.stack || e).split('\n').slice(0, 3).join(' | ');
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
  results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || detail === undefined ? '' : ' ' + JSON.stringify(detail).slice(0, 700)}`);
  if (!ok) {
    fail.push(name);
  }
};

global.window = global;
const E = require(path.join(APP, 'js/engine.js'));
const IO = require(path.join(APP, 'js/planio.js'));
const L = require(path.join(APP, 'js/library.js'));
const Lib = global.LRFLibrary || L;
require(path.join(APP, 'js/guide.js'));
const F = require(path.join(APP, 'js/forecast.js'));
const M = require(path.join(APP, 'js/merge.js'));
const PS = require(path.join(APP, 'js/planshape.js'));
require(path.join(APP, 'js/climate.js'));
require(path.join(APP, 'js/waterfeed.js'));
const FC = require(path.join(APP, 'js/farmcore.js'));
const SH = require('./plan_shape.cjs');

const raw = JSON.parse(fs.readFileSync(PLAN, 'utf8'));
const core = raw.format ? IO.unpack(raw) : IO.split(raw).core;
const eng = E.create(core, Lib);
const year = +core.settings.year;
const iso = d => (d instanceof Date ? E.d2s(d) : d === Infinity ? 'Inf' : String(d || ''));
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps * Math.max(1, Math.abs(a), Math.abs(b));
const clone = x => JSON.parse(JSON.stringify(x));
const worth = e => F.build(e, { year }).rows.reduce((n, r) => n + r.worth, 0);
const withLP = lp => {
  const settings = { ...core.settings };
  if (lp === undefined) {
    delete settings.lastPicking;
  } else {
    settings.lastPicking = lp;
  }
  return E.create({ ...core, settings }, Lib);
};
const withSell = (basePlan, cropId, rule) => {
  const list = basePlan.assumptions || { v: 1, crops: {}, varieties: {} };
  return E.create({
    ...basePlan,
    assumptions: {
      v: 1,
      crops: {},
      varieties: {},
      ...list,
      sell: { ...(list.sell || {}), [cropId]: { ...((list.sell || {})[cropId] || {}), ...rule } }
    }
  }, Lib);
};
const withPlanting = (basePlan, id, change) => E.create({
  ...basePlan,
  plantings: basePlan.plantings.map(p => (p.id === id ? { ...p, ...change } : p))
}, Lib);
const withVariety = (basePlan, id, change) => E.create({
  ...basePlan,
  varieties: basePlan.varieties.map(v => (v.id === id ? { ...v, ...change } : v))
}, Lib);
const normOld = require('./material_held.cjs').normalizeOld;
const snapshotEngine = (e, eMod, fMod, adjustOld = false) => {
  const rows = [];
  for (const p of e.plan.plantings) {
    const rawR = e.calc(p);
    const r = adjustOld ? normOld(e, p, rawR) : rawR;
    if (!r) {
      rows.push([p.id, null]);
      continue;
    }
    const y = e.yieldOf(p, r);
    const rem = e.removalOf(p, r);
    rows.push([
      p.id,
      eMod.d2s(r.sow),
      eMod.d2s(r.field),
      eMod.d2s(r.first),
      eMod.d2s(r.last),
      r.harvestDays,
      eMod.d2s(e.occupancyFrom(p, r)),
      e.occupancyThrough(p, r) === Infinity ? 'Inf' : eMod.d2s(e.occupancyThrough(p, r)),
      rem ? iso(rem.freeFrom) : '',
      r.seeds,
      r.cells,
      Number((r.trays || 0).toFixed(6)),
      y ? Number(y.units.toFixed(6)) : null,
      y ? Number(y.price.toFixed(6)) : null
    ]);
  }
  const fc = fMod.build(e, { year });
  const totalWorth = Number(fc.rows.reduce((n, r) => n + r.worth, 0).toFixed(6));
  const rowSig = fc.rows.map(r => `${r.key}:${r.total.toFixed(6)}:${r.worth.toFixed(6)}`).join('|');
  return { rows, totalWorth, rowSig };
};

// ── 1. unset: zero change against the build before, and never a default ──
check('the made-up farm has no settings.lastPicking', core.settings.lastPicking === undefined, core.settings.lastPicking);
if (OLD) {
  const prevE = require(path.join(OLD, 'engine.js'));
  const prevF = require(path.join(OLD, 'forecast.js'));
  const oldEng = prevE.create(core, Lib);
  const before = snapshotEngine(oldEng, prevE, prevF, true);
  const after = snapshotEngine(eng, E, F);
  const diffRow = after.rows.findIndex((row, i) => JSON.stringify(row) !== JSON.stringify(before.rows[i]));
  check('with settings.lastPicking unset, every date, yield, dollar, seed count and bed matches the build before',
    diffRow === -1 && after.totalWorth === before.totalWorth && after.rowSig === before.rowSig,
    diffRow >= 0 ? { before: before.rows[diffRow], after: after.rows[diffRow] } : { before: before.totalWorth, after: after.totalWorth });
  let seDiff = null;
  for (const c of eng.crops()) {
    for (const env of eng.ENVS) {
      const a = oldEng.seasonEndOf(c.id, env, year);
      const b = eng.seasonEndOf(c.id, env, year);
      const sig = x => (x ? [iso(x.date), x.by, iso(x.frost), iso(x.close)] : null);
      if (JSON.stringify(sig(a)) !== JSON.stringify(sig(b))) {
        seDiff = { crop: c.id, env, a: sig(a), b: sig(b) };
        break;
      }
    }
    if (seDiff) {
      break;
    }
  }
  check('with settings.lastPicking unset, seasonEndOf matches the build before for every crop and place', seDiff === null, seDiff);
}

const baseSnap = snapshotEngine(eng, E, F);
const ignoredCases = [
  ['null', null],
  ['empty object', {}],
  ['array', ['11-25']],
  ['plain string', '11-25'],
  ['v: 1 with no place', { v: 1 }],
  ['v: 1 with null heated', { v: 1, heated: null }],
  ['missing v', { heated: '11-25' }],
  ['unknown v: 2', { v: 2, heated: '11-25' }],
  ['invalid month-day 13-40', { v: 1, heated: '13-40' }],
  ['invalid calendar day 02-30', { v: 1, heated: '02-30' }],
  ['full ISO date instead of MM-DD', { v: 1, heated: `${year}-11-25` }],
  ['non-string date', { v: 1, heated: 1125 }],
  ['unknown place', { v: 1, nowhere: '11-25' }]
];
for (const [label, lp] of ignoredCases) {
  const eTest = withLP(lp);
  const snap = snapshotEngine(eTest, E, F);
  const se = eTest.seasonEndOf('tomato', 'heated', year);
  check(`never a default or bad read (${label}): no figure moves and seasonEndOf stays year`,
    JSON.stringify(snap) === JSON.stringify(baseSnap) && se && se.by === 'year' && iso(se.date) === `${year}-12-31`,
    { label, se: se && { date: iso(se.date), by: se.by } });
}

// ── 2. heated greenhouse last picking: expected example and exact scope ──
const all = core.plantings.map(p => ({ p, r: eng.calc(p) })).filter(x => x.r && x.r.b.active !== false && x.r.g.active !== false);
const ownH = o => !!o && (o.harvestMode === 'season' || o.harvestMode === 'window' || (o.hw != null && o.hw !== '' && Number.isFinite(+o.hw) && +o.hw >= 0));
const heatedSeasonal = all.filter(x => {
  const env = eng.isRack(x.r.b) ? '' : eng.envOf(x.r.b);
  const rule = eng.sellRule(x.p.cropId);
  const v = eng.variety(x.p.varietyId);
  const ownV = !!(v && v.cropId === x.p.cropId && ownH(v));
  return env === 'heated' && x.r.harvestMode === 'season' && !x.p.harvestEnd && !ownH(x.p) && !ownV && rule.pattern !== 'once' && !(rule.until && rule.until.heated);
});
const heatedTomato = heatedSeasonal.find(x => x.p.cropId === 'tomato');
const heatedWindow = all.find(x => eng.envOf(x.r.b) === 'heated' && !eng.isRack(x.r.b) && x.r.harvestMode === 'window' && iso(x.r.last) > `${year}-11-25`);
check('the made-up farm has heated seasonal crops (including tomato) and a heated window crop running past Nov 25',
  heatedSeasonal.length >= 3 && !!heatedTomato && !!heatedWindow,
  { seasonal: heatedSeasonal.map(x => x.p.id), window: heatedWindow && heatedWindow.p.id });

const eNov25 = withLP({ v: 1, heated: '11-25' });
if (heatedTomato) {
  const q0 = eng.planting(heatedTomato.p.id);
  const r0 = eng.calc(q0);
  const rem0 = eng.removalOf(q0, r0);
  const q1 = eNov25.planting(heatedTomato.p.id);
  const r1 = eNov25.calc(q1);
  const rem1 = eNov25.removalOf(q1, r1);
  check('expected example: heated tomato runs to Dec 31 unset, then Nov 25 with bed free from Dec 3 (7 turnover days)',
    iso(r0.last) === `${year}-12-31` && iso(rem0.freeFrom) === `${year + 1}-01-08`
    && iso(r1.last) === `${year}-11-25` && iso(r1.automaticEnd) === `${year}-11-25`
    && iso(rem1.out) === `${year}-11-25` && iso(rem1.cleanUpThrough) === `${year}-12-02` && iso(rem1.freeFrom) === `${year}-12-03`,
    { before: { last: iso(r0.last), freeFrom: iso(rem0.freeFrom) }, after: { last: iso(r1.last), out: iso(rem1.out), clean: iso(rem1.cleanUpThrough), freeFrom: iso(rem1.freeFrom) } });
}

const movedIds = all.filter(x => {
  const q = eNov25.planting(x.p.id);
  const r = eNov25.calc(q);
  return +r.last !== +x.r.last;
}).map(x => x.p.id).sort();
const wantMovedIds = heatedSeasonal.filter(x => iso(x.r.last) > `${year}-11-25`).map(x => x.p.id).sort();
check('with heated set to Nov 25, only the qualifying heated season-long plantings move, and every single one ends on Nov 25',
  JSON.stringify(movedIds) === JSON.stringify(wantMovedIds)
  && movedIds.every(id => iso(eNov25.calc(eNov25.planting(id)).last) === `${year}-11-25`),
  { movedIds, wantMovedIds });

const nonHeatedMoved = all.filter(x => eng.envOf(x.r.b) !== 'heated' && +eNov25.calc(eNov25.planting(x.p.id)).last !== +x.r.last);
check('a heated setting moves no field, tunnel, tower or bench planting', nonHeatedMoved.length === 0, nonHeatedMoved.map(x => x.p.id));
if (heatedWindow) {
  const rw = eNov25.calc(eNov25.planting(heatedWindow.p.id));
  check('a heated window-mode crop running past Nov 25 does not move', +rw.last === +heatedWindow.r.last, [iso(rw.last), iso(heatedWindow.r.last)]);
}

// ── 3. what lineEnd does NOT reach, and precedence rules ──
if (heatedTomato) {
  const id = heatedTomato.p.id;
  const cid = heatedTomato.p.cropId;
  // Crop's own until.heated wins (even when LATER than farm's Nov 25!)
  const eLater = withSell(eNov25.plan, cid, { until: { heated: '12-10' } });
  const rLater = eLater.calc(eLater.planting(id));
  const eEarlier = withSell(eNov25.plan, cid, { until: { heated: '10-20' } });
  const rEarlier = eEarlier.calc(eEarlier.planting(id));
  check('a crop’s own last picking for heated stands over the farm’s day whether earlier or later',
    iso(rLater.last) === `${year}-12-10` && iso(rEarlier.last) === `${year}-10-20`,
    { later: iso(rLater.last), earlier: iso(rEarlier.last) });

  // Crop's own until for ANOTHER place (field) still lets farm's heated day apply in heated
  const eOtherPlace = withSell(eNov25.plan, cid, { until: { field: '10-15' } });
  const rOtherPlace = eOtherPlace.calc(eOtherPlace.planting(id));
  check('a crop’s own last picking for another place still lets the farm’s heated day stand in for heated',
    iso(rOtherPlace.last) === `${year}-11-25`, iso(rOtherPlace.last));

  // Crop cleared in one cut (pattern: 'once') is not reached
  const eOnce = withSell(eNov25.plan, cid, { pattern: 'once' });
  const rOnce = eOnce.calc(eOnce.planting(id));
  check('a crop cleared in one cut does not read the farm’s last picking',
    iso(rOnce.last) === `${year}-12-31`, iso(rOnce.last));

  // Crop with listed harvest days (window) is not reached
  const eDays = withSell(eNov25.plan, cid, { days: 200 });
  const rDays = eDays.calc(eDays.planting(id));
  check('a crop picked for a set number of days does not read the farm’s last picking',
    rDays.harvestMode === 'window' && +rDays.last === +E.addDays(rDays.first, 199), iso(rDays.last));

  // Planting with own harvest window / harvestMode / harvestEnd is not reached
  const eOwnHw = withPlanting(eNov25.plan, id, { hw: 200 });
  const rOwnHw = eOwnHw.calc(eOwnHw.planting(id));
  const eOwnMode = withPlanting(eNov25.plan, id, { harvestMode: 'season' });
  const rOwnMode = eOwnMode.calc(eOwnMode.planting(id));
  const eOwnEnd = withPlanting(eNov25.plan, id, { harvestEnd: `${year}-12-15` });
  const rOwnEnd = eOwnEnd.calc(eOwnEnd.planting(id));
  check('a planting with harvest days, mode or last day of its own does not follow the farm’s last picking',
    rOwnHw.harvestMode === 'window' && +rOwnHw.last === +E.addDays(rOwnHw.first, 199)
    && iso(rOwnMode.last) === `${year}-12-31`
    && iso(rOwnEnd.last) === `${year}-12-15`,
    { hw: iso(rOwnHw.last), mode: iso(rOwnMode.last), end: iso(rOwnEnd.last) });

  // Variety with own harvest window / harvestMode is not reached
  const vid = heatedTomato.p.varietyId;
  const eVarHw = vid ? withVariety(eNov25.plan, vid, { hw: 200 }) : null;
  const rVarHw = eVarHw ? eVarHw.calc(eVarHw.planting(id)) : null;
  const eVarSeason = vid ? withVariety(eNov25.plan, vid, { harvestMode: 'season' }) : null;
  const rVarSeason = eVarSeason ? eVarSeason.calc(eVarSeason.planting(id)) : null;
  check('a variety with harvest days or mode of its own does not follow the farm’s last picking',
    !!vid && rVarHw.harvestMode === 'window' && +rVarHw.last === +E.addDays(rVarHw.first, 199)
    && iso(rVarSeason.last) === `${year}-12-31`,
    { vid, hw: rVarHw && iso(rVarHw.last), season: rVarSeason && iso(rVarSeason.last) });

  // Garden closing day sooner than farm's day still ends it sooner
  const gid = heatedTomato.r.g.id;
  const eClosed = E.create({
    ...eNov25.plan,
    gardens: eNov25.plan.gardens.map(g => ((eNov25.plan.beds || []).some(b => b.gardenId === g.id && eNov25.envOf(b) === 'heated') || g.id === gid ? { ...g, close: '11-15' } : g))
  }, Lib);
  const rClosed = eClosed.calc(eClosed.planting(id));
  const seClosed = eClosed.seasonEndOf(cid, 'heated', year);
  check('a garden closing day sooner than the farm’s last picking still ends picking sooner',
    iso(rClosed.last) === `${year}-11-15` && seClosed && iso(seClosed.date) === `${year}-11-15` && seClosed.by === 'close' && iso(seClosed.close) === `${year}-11-15`,
    { last: iso(rClosed.last), se: seClosed && { date: iso(seClosed.date), by: seClosed.by, close: iso(seClosed.close) } });

  // Cross-year heated seasonal planting anchors on first harvest year
  const crossP = { ...heatedTomato.p, date: `${year - 1}-12-15`, timingMode: 'manual', dtm: 40, harvestEnd: undefined, harvestMode: undefined, hw: undefined, done: undefined, workflow: undefined, failed: undefined };
  const eCross = withPlanting(eNov25.plan, id, crossP);
  const rCross = eCross.calc(eCross.planting(id));
  check('a cross-year heated seasonal planting applies the farm’s last picking in its first harvest year',
    rCross.first.getFullYear() === year && iso(rCross.last) === `${year}-11-25`,
    { first: iso(rCross.first), last: iso(rCross.last) });

  // Late winter crop first picked after the farm's day is not emptied; picked on the day itself is still reached; crop's own until still applies
  const lateAfter = { ...heatedTomato.p, date: `${year}-09-20`, timingMode: 'manual', dtm: 71, harvestEnd: undefined, harvestMode: undefined, hw: undefined, done: undefined, workflow: undefined, failed: undefined };
  const eLateUnset = withPlanting(core, id, lateAfter);
  const eLateFarm = withPlanting(eNov25.plan, id, lateAfter);
  const rLateUnset = eLateUnset.calc(eLateUnset.planting(id));
  const rLateFarm = eLateFarm.calc(eLateFarm.planting(id));
  const yLateUnset = eLateUnset.yieldOf(eLateUnset.planting(id), rLateUnset);
  const yLateFarm = eLateFarm.yieldOf(eLateFarm.planting(id), rLateFarm);
  check('a heated crop first picked after the farm’s last picking is not emptied and ends as when unset',
    iso(rLateFarm.first) === `${year}-11-30` && +rLateFarm.last === +rLateUnset.last && iso(rLateFarm.last) === `${year}-12-31`
    && rLateFarm.harvestDays === rLateUnset.harvestDays && rLateFarm.harvestDays > 0 && near(yLateFarm.units, yLateUnset.units),
    { first: iso(rLateFarm.first), unset: iso(rLateUnset.last), set: iso(rLateFarm.last), days: rLateFarm.harvestDays });

  const onTheDay = { ...lateAfter, dtm: 66 };
  const eOnDay = withPlanting(eNov25.plan, id, onTheDay);
  const rOnDay = eOnDay.calc(eOnDay.planting(id));
  check('a heated crop first picked on the farm’s last picking day itself is still reached (1 harvest day)',
    iso(rOnDay.first) === `${year}-11-25` && iso(rOnDay.last) === `${year}-11-25` && rOnDay.harvestDays === 1,
    { first: iso(rOnDay.first), last: iso(rOnDay.last), days: rOnDay.harvestDays });

  const eLateOwn = withSell(eLateUnset.plan, cid, { until: { heated: '11-25' } });
  const rLateOwn = eLateOwn.calc(eLateOwn.planting(id));
  check('a crop’s own last picking before first harvest still applies as before',
    iso(rLateOwn.first) === `${year}-11-30` && iso(rLateOwn.last) === `${year}-11-25` && rLateOwn.harvestDays === 0,
    { first: iso(rLateOwn.first), last: iso(rLateOwn.last), days: rLateOwn.harvestDays });
}

// ── 4. seasonEndOf reason ('farm') and multi-place support ──
{
  const cid = heatedTomato ? heatedTomato.p.cropId : 'tomato';
  const seH = eNov25.seasonEndOf(cid, 'heated', year);
  const seF = eNov25.seasonEndOf(cid, 'field', year);
  const seT = eNov25.seasonEndOf(cid, 'tunnel', year);
  check('seasonEndOf reports by: "farm" and Nov 25 in heated, leaving field and tunnel as before',
    seH && seH.by === 'farm' && iso(seH.date) === `${year}-11-25` && seH.frost === null
    && seF && seF.by === 'frost'
    && (!seT || seT.by === 'cover'),
    { heated: seH && { date: iso(seH.date), by: seH.by }, field: seF && seF.by, tunnel: seT && seT.by });

  const eDec31 = withLP({ v: 1, heated: '12-31' });
  const seDec31 = eDec31.seasonEndOf(cid, 'heated', year);
  check('seasonEndOf reports by: "farm" even when the farm’s day is Dec 31',
    seDec31 && seDec31.by === 'farm' && iso(seDec31.date) === `${year}-12-31`,
    seDec31 && { date: iso(seDec31.date), by: seDec31.by });

  const eOnce = withSell(eNov25.plan, cid, { pattern: 'once' });
  const seOnce = eOnce.seasonEndOf(cid, 'heated', year);
  check('seasonEndOf does not report by: "farm" for a crop cleared in one cut',
    seOnce && seOnce.by === 'year' && iso(seOnce.date) === `${year}-12-31`,
    seOnce && { date: iso(seOnce.date), by: seOnce.by });

  // Built for any place: tunnel and field
  const tunnelSeasonal = all.find(x => eng.envOf(x.r.b) === 'tunnel' && x.r.harvestMode === 'season' && !x.p.harvestEnd && !ownH(x.p));
  const eTunnel = withLP({ v: 1, tunnel: '11-10' });
  const seTun = eTunnel.seasonEndOf(cid, 'tunnel', year);
  check('built for any place: tunnel last picking sets seasonEndOf to by: "farm" and moves a tunnel seasonal crop',
    seTun && seTun.by === 'farm' && iso(seTun.date) === `${year}-11-10`
    && (!tunnelSeasonal || iso(eTunnel.calc(eTunnel.planting(tunnelSeasonal.p.id)).last) === `${year}-11-10`),
    { seTun: seTun && { date: iso(seTun.date), by: seTun.by }, tunnel: tunnelSeasonal && iso(eTunnel.calc(eTunnel.planting(tunnelSeasonal.p.id)).last) });

  const fieldSeasonal = all.find(x => eng.envOf(x.r.b) === 'field' && x.r.harvestMode === 'season' && x.r.c.frostTender && !x.p.harvestEnd && !ownH(x.p));
  if (fieldSeasonal) {
    const fd = E.addDays(eng.frostDates(year).first, Number(fieldSeasonal.r.g.frostOffset) || 0);
    const beforeMd = iso(E.addDays(fd, -10)).slice(5);
    const pastMd = iso(E.addDays(fd, 14)).slice(5);
    const eFieldBefore = withLP({ v: 1, field: beforeMd });
    const rFB = eFieldBefore.calc(eFieldBefore.planting(fieldSeasonal.p.id));
    const seFB = eFieldBefore.seasonEndOf(fieldSeasonal.p.cropId, 'field', year);
    const eFieldPast = withLP({ v: 1, field: pastMd });
    const rFP = eFieldPast.calc(eFieldPast.planting(fieldSeasonal.p.id));
    const seFP = eFieldPast.seasonEndOf(fieldSeasonal.p.cropId, 'field', year);
    check('built for any place: field last picking before frost ends on it, and past frost is still cut by first frost',
      iso(rFB.last) === `${year}-${beforeMd}` && !rFB.frostCut && seFB && seFB.by === 'farm'
      && !!rFP.frostCut && +rFP.last === +fd && seFP && seFP.by === 'farm' && +seFP.frost === +fd,
      { before: iso(rFB.last), past: iso(rFP.last), frostCut: !!rFP.frostCut });
  } else {
    check('built for any place: field last picking before frost ends on it, and past frost is still cut by first frost', false, 'no field seasonal crop');
  }

  // Feb 29 leap-year handling
  const eLeap = withLP({ v: 1, heated: '02-29' });
  const se2027 = eLeap.seasonEndOf(cid, 'heated', 2027);
  const se2028 = eLeap.seasonEndOf(cid, 'heated', 2028);
  check('Feb 29 clamps to Feb 28 in a common year and stays Feb 29 in a leap year',
    se2027 && iso(se2027.date) === '2027-02-28' && se2027.by === 'farm'
    && se2028 && iso(se2028.date) === '2028-02-29' && se2028.by === 'farm',
    { y2027: se2027 && iso(se2027.date), y2028: se2028 && iso(se2028.date) });
}

// ── 5. Forecast, weekly yield and FarmCore follow the moved last picking ──
if (heatedTomato) {
  const weeklySub = heatedSeasonal.find(x => !eng.yieldOf(x.p, x.r).own) || heatedTomato;
  const wPlanBase = eng.yieldOf(weeklySub.p, weeklySub.r).own ? withPlanting(core, weeklySub.p.id, { yield: undefined }).plan : core;
  const wPlanNov25 = eng.yieldOf(weeklySub.p, weeklySub.r).own ? withPlanting(eNov25.plan, weeklySub.p.id, { yield: undefined }).plan : eNov25.plan;
  const wCid = weeklySub.p.cropId;
  const eWeeklyBase = withSell(wPlanBase, wCid, { pattern: 'weekly' });
  const eWeeklyNov25 = withSell(wPlanNov25, wCid, { pattern: 'weekly' });
  const r0 = eWeeklyBase.calc(eWeeklyBase.planting(weeklySub.p.id));
  const r1 = eWeeklyNov25.calc(eWeeklyNov25.planting(weeklySub.p.id));
  const y0 = eWeeklyBase.yieldOf(eWeeklyBase.planting(weeklySub.p.id), r0);
  const y1 = eWeeklyNov25.yieldOf(eWeeklyNov25.planting(weeklySub.p.id), r1);
  const w0 = worth(eWeeklyBase);
  const w1 = worth(eWeeklyNov25);
  check('for a weekly-picked heated crop, yield and projected revenue fall in proportion to the days removed',
    r1.harvestDays < r0.harvestDays && near(y1.units, y0.units * r1.harvestDays / r0.harvestDays) && w1 < w0,
    { id: weeklySub.p.id, d0: r0.harvestDays, d1: r1.harvestDays, y0: y0.units, y1: y1.units, w0, w1 });

  const cid = heatedTomato.p.cropId;
  const baseKept = F.kept(eng, { year });
  const novKept = F.kept(eNov25, { year });
  const row0 = baseKept.rows.find(r => r.cropId === cid);
  const row1 = novKept.rows.find(r => r.cropId === cid);
  const p0 = row0 && row0.plantings.find(q => q.p.id === heatedTomato.p.id);
  const p1 = row1 && row1.plantings.find(q => q.p.id === heatedTomato.p.id);
  check('the forecast kept for the engine reflects the moved picking end day',
    baseKept !== novKept && !!p0 && !!p1 && p1.p1 < p0.p1,
    { p0: p0 && [p0.p0, p0.p1], p1: p1 && [p1.p0, p1.p1] });

  const gid = heatedTomato.r.g.id;
  const he0 = FC.houseEnd(eng, gid, `${year}-11-01`, 90);
  const he1 = FC.houseEnd(eNov25, gid, `${year}-11-01`, 90);
  check('FarmCore houseEnd sees the earlier day out in the heated house',
    he0.lastOut === `${year}-12-31` && he1.lastOut === `${year}-11-25` && he1.empties === `${year}-11-26`,
    { before: he0, after: he1 });
}

// ── 6. shape, guard, backup/compact round-trip, and 3-way merge ──
{
  const withHeated = { ...core, settings: { ...core.settings, lastPicking: { v: 1, heated: '11-25' } } };
  const withTwo = { ...core, settings: { ...core.settings, lastPicking: { v: 1, heated: '11-25', tunnel: '11-10' } } };
  const badShape = { ...core, settings: { ...core.settings, lastPicking: { v: 1, heated: 1125 } } };
  const s1 = SH.check(withHeated);
  const s2 = SH.check(withTwo);
  const sBad = SH.check(badShape);
  check('plan_shape accepts settings.lastPicking with one or more places and rejects wrong value types',
    !s1.unknown.length && !s1.wrong.length && !s2.unknown.length && !s2.wrong.length && sBad.wrong.length > 0,
    { s1, s2, sBad });

  const gOld = PS.gate(core, 'test-old', { crops: Lib.crops });
  const gNew = PS.gate(withHeated, 'test-new', { crops: Lib.crops });
  check('plan guard opens both an older plan without lastPicking and a plan with lastPicking cleanly',
    gOld.ok && gOld.problems.length === 0 && gNew.ok && gNew.problems.length === 0,
    { old: gOld.problems.slice(0, 3), now: gNew.problems.slice(0, 3) });

  const backup = IO.join(withHeated, { v: 1, rest: {}, varieties: {} });
  const restoredBackup = IO.split(backup).core;
  const compact = IO.pack(withHeated);
  const restoredCompact = IO.unpack(compact);
  check('settings.lastPicking survives backup join/split and compact pack/unpack round-trips',
    JSON.stringify(restoredBackup.settings.lastPicking) === JSON.stringify({ v: 1, heated: '11-25' })
    && JSON.stringify(restoredCompact.settings.lastPicking) === JSON.stringify({ v: 1, heated: '11-25' }),
    { backup: restoredBackup.settings.lastPicking, compact: restoredCompact.settings.lastPicking });

  // Two devices: one sets lastPicking, the other edits farm name and does not set lastPicking
  const start = clone(core);
  const devA = clone(core);
  devA.settings.lastPicking = { v: 1, heated: '11-25' };
  const devB = clone(core);
  devB.settings.farm = 'Other Device Name';
  const j1 = M.merge(start, devA, devB);
  const j2 = M.merge(start, devB, devA);
  check('two devices: one sets lastPicking and the other does not -> both edits stand with no conflict in either order',
    j1.ok && j1.report.items.length === 0
    && JSON.stringify(j1.plan.settings.lastPicking) === JSON.stringify({ v: 1, heated: '11-25' })
    && j1.plan.settings.farm === 'Other Device Name'
    && j2.ok && j2.report.items.length === 0
    && JSON.stringify(j2.plan.settings.lastPicking) === JSON.stringify({ v: 1, heated: '11-25' })
    && j2.plan.settings.farm === 'Other Device Name',
    { j1: j1.ok && j1.report.items, j2: j2.ok && j2.report.items });

  // Two devices: start has lastPicking, one clears it, the other edits farm name
  const startSet = clone(withHeated);
  const cleared = clone(withHeated);
  delete cleared.settings.lastPicking;
  const renamed = clone(withHeated);
  renamed.settings.farm = 'Renamed';
  const jClear = M.merge(startSet, cleared, renamed);
  check('two devices: clearing lastPicking on one device while the other edits another setting clears it cleanly',
    jClear.ok && jClear.report.items.length === 0 && !('lastPicking' in jClear.plan.settings) && jClear.plan.settings.farm === 'Renamed',
    { ok: jClear.ok, lp: jClear.plan && jClear.plan.settings.lastPicking, items: jClear.report && jClear.report.items });

  // Conflict: settings.lastPicking is joined WHOLE, never half from each side
  const conflictPlaces = M.joinOne('settings.lastPicking', undefined, { v: 1, heated: '11-25' }, { v: 1, tunnel: '11-10' });
  const conflictVersion = M.joinOne('settings.lastPicking', { v: 1, heated: '11-25' }, { v: 1, heated: '11-20' }, { v: 2, heated: '11-25' });
  check('conflicting lastPicking edits are joined whole, never half from each side or split from their version',
    JSON.stringify(conflictPlaces.value) === JSON.stringify({ v: 1, tunnel: '11-10' })
    && conflictPlaces.items.length === 1
    && JSON.stringify(conflictVersion.value) === JSON.stringify({ v: 2, heated: '11-25' })
    && conflictVersion.items.length === 1,
    { places: conflictPlaces, version: conflictVersion });
}

// ── 7. PlanIO.carry: older backups without Crop data or settings.lastPicking (#666) ──
{
  const olderBackup = clone(core);
  delete olderBackup.assumptions;
  delete olderBackup.settings.houseKeeps;
  delete olderBackup.settings.lastPicking;

  const localWithCropData = {
    ...clone(olderBackup),
    assumptions: { v: 1, crops: { carrot: { field: { dtm: 71 } } }, varieties: {} },
    settings: { ...clone(olderBackup.settings), houseKeeps: false, lastPicking: { v: 1, heated: '11-25' } }
  };
  const carried1 = IO.carry(localWithCropData, olderBackup);
  const eCarried1 = E.create(carried1.plan, Lib);
  const rBase = heatedTomato ? eng.calc(heatedTomato.p) : null;
  const rCarried = heatedTomato ? eCarried1.calc(eCarried1.planting(heatedTomato.p.id)) : null;
  check('PlanIO.carry keeps settings.lastPicking beside carried Crop data and houseKeeps while preserving incoming settings and reducing tomato harvest by 36 days',
    !!carried1.plan.assumptions
    && carried1.plan.assumptions.crops.carrot.field.dtm === 71
    && carried1.plan.settings.houseKeeps === false
    && JSON.stringify(carried1.plan.settings.lastPicking) === JSON.stringify({ v: 1, heated: '11-25' })
    && carried1.plan.settings.lastPicking !== localWithCropData.settings.lastPicking
    && carried1.plan.settings.year === olderBackup.settings.year
    && carried1.plan.settings.farm === olderBackup.settings.farm
    && !('lastPicking' in olderBackup.settings)
    && carried1.notes.some(n => /last picking/i.test(n) && /Nov 25/.test(n))
    && !!rBase && !!rCarried && iso(rCarried.last) === `${year}-11-25` && rBase.harvestDays - rCarried.harvestDays === 36,
    { lp: carried1.plan.settings.lastPicking, notes: carried1.notes, daysBefore: rBase && rBase.harvestDays, daysAfter: rCarried && rCarried.harvestDays });

  const localOnlyLP = {
    ...clone(olderBackup),
    settings: { ...clone(olderBackup.settings), lastPicking: { v: 1, heated: '11-25', tunnel: '11-10' } }
  };
  const carried2 = IO.carry(localOnlyLP, olderBackup);
  const lp2 = carried2.plan.settings.lastPicking;
  check('PlanIO.carry carries multi-place settings.lastPicking even when local plan has no Crop data figures',
    carried2.plan.assumptions === undefined
    && !!lp2 && lp2.v === 1 && lp2.heated === '11-25' && lp2.tunnel === '11-10' && !lp2.field && !lp2.tower
    && carried2.plan.settings.year === olderBackup.settings.year
    && carried2.plan.settings.farm === olderBackup.settings.farm
    && carried2.notes.some(n => /last picking/i.test(n) && /Nov 25/.test(n) && /Nov 10/.test(n)),
    { lp: lp2, notes: carried2.notes });

  const nextOtherLP = {
    ...clone(olderBackup),
    settings: { ...clone(olderBackup.settings), lastPicking: { v: 1, heated: '11-10' } }
  };
  const carriedOther = IO.carry(localWithCropData, nextOtherLP);
  const eOther = E.create(carriedOther.plan, Lib);
  const rOther = heatedTomato ? eOther.calc(eOther.planting(heatedTomato.p.id)) : null;
  check('PlanIO.carry respects an incoming backup with its own settings.lastPicking date',
    JSON.stringify(carriedOther.plan.settings.lastPicking) === JSON.stringify({ v: 1, heated: '11-10' })
    && !carriedOther.notes.some(n => /last picking/i.test(n))
    && !!rOther && iso(rOther.last) === `${year}-11-10`,
    { lp: carriedOther.plan.settings.lastPicking, notes: carriedOther.notes, last: rOther && iso(rOther.last) });

  const nextClearedLP = {
    ...clone(olderBackup),
    settings: { ...clone(olderBackup.settings), lastPicking: { v: 1 } }
  };
  const carriedCleared = IO.carry(localWithCropData, nextClearedLP);
  check('PlanIO.carry respects an explicit cleared { v: 1 } settings.lastPicking in the incoming backup',
    JSON.stringify(carriedCleared.plan.settings.lastPicking) === JSON.stringify({ v: 1 })
    && !carriedCleared.notes.some(n => /last picking/i.test(n)),
    { lp: carriedCleared.plan.settings.lastPicking, notes: carriedCleared.notes });

  const nextWithCropData = {
    ...clone(olderBackup),
    assumptions: { v: 1, crops: { beet: { field: { dtm: 55 } } }, varieties: {} }
  };
  const carriedWithCropData = IO.carry(localWithCropData, nextWithCropData);
  check('PlanIO.carry does not carry settings.lastPicking onto a backup that already has Crop data',
    !('lastPicking' in carriedWithCropData.plan.settings)
    && !carriedWithCropData.notes.some(n => /last picking/i.test(n)),
    { lp: carriedWithCropData.plan.settings.lastPicking, notes: carriedWithCropData.notes });

  const carriedSample = IO.carry({ ...clone(localWithCropData), lrfNext: { sample: true } }, olderBackup);
  const carriedEmptyStub = IO.carry({ ...clone(olderBackup), settings: { ...clone(olderBackup.settings), lastPicking: { v: 1 } } }, olderBackup);
  const carriedFutureVer = IO.carry({ ...clone(olderBackup), settings: { ...clone(olderBackup.settings), lastPicking: { v: 2, heated: '11-25' } } }, olderBackup);
  const carriedBadDate = IO.carry({ ...clone(olderBackup), settings: { ...clone(olderBackup.settings), lastPicking: { v: 1, heated: '13-40' } } }, olderBackup);
  check('PlanIO.carry does not carry from sample plans, empty stubs, unknown schema versions, or invalid dates',
    !('lastPicking' in carriedSample.plan.settings)
    && !('lastPicking' in carriedEmptyStub.plan.settings)
    && !('lastPicking' in carriedFutureVer.plan.settings)
    && !('lastPicking' in carriedBadDate.plan.settings)
    && !carriedEmptyStub.notes.some(n => /last picking/i.test(n))
    && !carriedFutureVer.notes.some(n => /last picking/i.test(n))
    && !carriedBadDate.notes.some(n => /last picking/i.test(n)),
    {
      sample: carriedSample.plan.settings.lastPicking,
      stub: carriedEmptyStub.plan.settings.lastPicking,
      future: carriedFutureVer.plan.settings.lastPicking,
      badDate: carriedBadDate.plan.settings.lastPicking
    });
}

finished = true;

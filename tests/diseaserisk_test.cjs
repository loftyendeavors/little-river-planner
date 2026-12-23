'use strict';
/* House disease risk rules (#1206 PR 1, js/diseaserisk.js). usage: node diseaserisk_test.cjs <app> <plan> [repo] */
const path = require('path'), fs = require('fs'), assert = require('assert');
const [app, planFile, repoArg] = process.argv.slice(2);
const repoDir = repoArg ? path.resolve(repoArg) : path.resolve(__dirname, '..');
const results = [], eq = assert.strictEqual, deep = assert.deepStrictEqual, ok = assert.ok;
let finished = false;
process.on('exit', () => {
  const failed = results.filter(r => !r.ok);
  if (!finished) failed.push({ name: 'the test ran to its end' });
  console.log(JSON.stringify({ passed: results.length - failed.filter(f => f.name !== 'the test ran to its end').length, of: results.length, failed: failed.map(f => ({ name: f.name, detail: f.detail })) }));
});
global.window = global;
const req = f => require(path.resolve(app, 'js', f));
const Lib = req('library.js'), E = req('engine.js'), IO = req('planio.js');
req('climate.js'); req('farmcore.js');
const DW = req('diseaseweather.js'), DR = req('diseaserisk.js');
const rawPlan = JSON.parse(fs.readFileSync(planFile, 'utf8'));
const farmEng = E.create(rawPlan.format ? IO.unpack(rawPlan) : IO.split(rawPlan).core, Lib);

function loadCsv() {
  const byH = { A: new Map(), B: new Map() };
  for (const l of fs.readFileSync(path.resolve(repoDir, 'docs/data/houses-climate-2026/data/houses_ab_hourly_2026.csv'), 'utf8').trim().split('\n').slice(1)) {
    const [h, utc, , , t, rh] = l.split(',');
    if (!byH[h] || t === '' || rh === '') continue;
    const ms = Date.parse(utc.replace('Z', ':00Z')), d = DW._util.localParts(ms, 'America/New_York').date;
    if (!byH[h].has(d)) byH[h].set(d, []);
    byH[h].get(d).push({ ms, tempF: +t, rh: +rh });
  }
  return byH;
}
const mkNight = (d, rows) => { const nx = DW._util.addIsoDays(d, 1); return rows.map(([hour, tempF, rh]) => ({ date: hour >= 18 ? d : nx, hour, tempF, rh })); };
const mkStore = () => { const m = new Map(); return { get length() { return m.size; }, key: i => [...m.keys()][i] ?? null, getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
const byId = r => Object.fromEntries(r.threats.map(x => [x.id, x]));
async function runTest(name, fn) {
  try { await fn(); results.push({ name, ok: true }); }
  catch (e) { results.push({ name, ok: false, detail: String((e && e.message) || e).slice(0, 400) }); }
}

(async () => {
  const csv = loadCsv();
  const histA = DR.summarizeHistory({ id: 'House A', name: 'House A' }, '2026-04-01', '2026-11-30', csv.A);
  const histB = DR.summarizeHistory({ id: 'House B', name: 'House B' }, '2026-04-01', '2026-07-05', csv.B);
  const aO = (x = {}) => ({ crops: ['tomato'], planted: '2026-04-01', history: histA, ...x });
  const hA = (d, x) => DR.threatsFor('House A', d, aO(x));

  await runTest('House A 2026 expected example table (#1206) and five-night leaf mold alert', () => {
    const s22 = byId(hA('2026-07-22'))['tomato-septoria'];
    eq(s22.figure.value, 34); eq(s22.figure.label, '34 points for the season'); eq(s22.level, 'Low, too early to count');
    const s23 = byId(hA('2026-07-23'))['tomato-septoria'];
    eq(s23.figure.seasonPoints, 35); eq(s23.figure.sevenDayPoints, 7); eq(s23.level, 'Medium');
    const s02 = byId(hA('2026-08-02'))['tomato-septoria'];
    eq(s02.figure.value, 14); eq(s02.figure.label, '14 in seven nights'); eq(s02.figure.highLine, null); eq(s02.level, 'Medium');

    const aRd = [...(csv.A.get('2026-08-21') || []), ...(csv.A.get('2026-08-22') || [])];
    const r21 = hA('2026-08-21', { readings: aRd, step: { kind: 'warm', targetTempF: 72, startHour: 21, endHour: 9 } });
    deep(r21.threats.map(x => x.id), ['tomato-powdery', 'tomato-gray-mold', 'tomato-leaf-mold', 'bacterial-speck-spot', 'tomato-septoria']);
    const t21 = byId(r21), sp = t21['tomato-septoria'], lm = t21['tomato-leaf-mold'], gm = t21['tomato-gray-mold'], pm = t21['tomato-powdery'], bs = t21['bacterial-speck-spot'];
    eq(sp.figure.value, 9); eq(sp.figure.label, '9 in seven nights'); eq(sp.level, 'Medium');
    eq(sp.stepEffect.moved, true); eq(sp.stepEffect.afterFigure, 7); eq(sp.stepEffect.afterLevel, 'Medium'); eq(sp.series.afterTonight, 7);
    eq(lm.figure.value, 10.2); eq(lm.figure.label, '10.2 damp hours a day over two weeks'); eq(lm.level, 'High');
    eq(lm.leafMoldAlert.alertDue, true); eq(lm.stepEffect.moved, true); eq(lm.stepEffect.afterLevel, 'Medium'); ok(lm.stepEffect.afterFigure < 10);
    for (const th of hA('2026-08-21', { readings: aRd, step: { kind: 'warm', targetTempF: 50, startHour: 21, endHour: 9 } }).threats) eq(th.stepEffect.moved, false, th.id);
    eq(gm.figure.value, 12.5); eq(gm.figure.nominalWetHours, 12); eq(gm.level, 'High'); eq(gm.action.kind, 'call'); eq(gm.stepEffect.afterFigure, 1.5); eq(gm.stepEffect.afterLevel, 'Low');
    eq(pm.level, 'Weekly look'); eq(pm.action.kind, 'walk'); eq(pm.stepEffect.moved, false);
    eq(bs.level, 'No rule yet'); eq(bs.tone, 'none'); eq(bs.stepEffect.moved, false);
    deep(histA.filter(d => hA(d.date).leafMoldAlert.streakNights === 5).map(d => d.date), ['2026-05-22', '2026-06-29', '2026-07-10', '2026-07-25', '2026-08-21', '2026-11-06']);
  });

  await runTest('House B 2026 May 24 and Apr 1-Jul 5 cucumber downy replay', () => {
    const bRd = [...(csv.B.get('2026-05-24') || []), ...(csv.B.get('2026-05-25') || [])];
    const outDp = Object.fromEntries(Array.from({ length: 24 }, (_, h) => [h, 52]));
    const b = byId(DR.threatsFor('House B', '2026-05-24', { crops: ['cucumber', 'pepper'], out: { cucumber: '2026-07-06' }, history: histB, readings: bRd, step: { kind: 'dehumidify', targetTempF: 65, startHour: 21, endHour: 9, outsideDewPointByHour: outDp } }));
    const cd = b['cucumber-downy'], gm = b['gray-mold'];
    eq(cd.level, 'Weather suits it, none near'); eq(cd.figure.value, 12); eq(cd.figure.neededHours, 6); eq(cd.action.kind, 'wait'); eq(cd.stepEffect.moved, true); ok(cd.stepEffect.afterFigure < 6);
    eq(b['powdery-mildew'].level, 'Weekly look'); eq(b['powdery-mildew'].stepEffect.moved, false);
    eq(gm.level, 'No rule yet'); eq(gm.figure.value, 12); eq(gm.action.kind, 'panel'); eq(gm.stepEffect.afterLevel, 'No rule yet'); ok(gm.stepEffect.afterFigure < 12);
    eq(b['bacterial-spot'].level, 'No rule yet'); deep(b['bacterial-spot'].series.warmthRangeF, [75, 86]);
    const nr = byId(DR.threatsFor('House B', '2026-05-24', { crops: ['cucumber', 'pepper'], history: histB, reports: { 'cucumber-downy': { region: 'MA', date: '2026-05-20' } } }))['cucumber-downy'];
    eq(nr.level, 'High'); eq(nr.action.kind, 'panel');
    let suits = 0, hi = 0;
    for (const d of histB) {
      const lv = byId(DR.threatsFor('House B', d.date, { crops: ['cucumber'], history: histB }))['cucumber-downy'].level;
      if (lv === 'Weather suits it, none near') suits += 1;
      if (lv === 'High') hi += 1;
    }
    eq(suits, 18); eq(hi, 0);
  });

  await runTest('edge cases: no crop, no sensor, half-missing night, Septoria gates, severity sort', () => {
    const emp = DR.threatsFor('House A', '2026-02-15', { crops: [] });
    eq(emp.status, 'no-crop'); deep(emp.threats, []);
    const noRh = mkNight('2026-06-10', [18, 19, 20, 21, 22, 23, 0, 1, 2, 3, 4, 5, 6, 7].map(h => [h, 64, 0]));
    const nsRes = DR.threatsFor('Cuke Tunnel', '2026-06-10', { crops: ['tomato', 'cucumber'], planted: '2026-04-01', readings: noRh });
    eq(nsRes.status, 'no-humidity-sensor');
    const ns = byId(nsRes);
    for (const id of ['tomato-gray-mold', 'tomato-leaf-mold', 'tomato-septoria', 'cucumber-downy']) eq(ns[id].level, 'No reading');
    eq(ns['tomato-powdery'].level, 'Weekly look'); eq(ns['bacterial-speck-spot'].level, 'No rule yet');
    const hqRes = DR.threatsFor('House A', '2026-06-10', { crops: ['tomato'], planted: '2026-04-01', readings: mkNight('2026-06-10', [18, 19, 20, 21, 22, 23, 0].map(h => [h, 68, 70])) });
    eq(hqRes.status, 'half-missing'); eq(byId(hqRes)['tomato-gray-mold'].level, 'No reading'); ok(byId(hqRes)['tomato-gray-mold'].missing.some(m => /missing/i.test(m)));
    const hwRes = DR.threatsFor('House A', '2026-06-10', { crops: ['tomato'], planted: '2026-04-01', readings: mkNight('2026-06-10', [20, 21, 22, 23, 0, 1, 2, 3].map(h => [h, 64, 98])), sunriseHour: 8, sunsetHour: 18 });
    eq(hwRes.status, 'half-missing'); eq(byId(hwRes)['tomato-gray-mold'].level, 'High'); ok(byId(hwRes)['tomato-gray-mold'].missing.some(m => /missing/i.test(m)));
    const syn = Array.from({ length: 21 }, (_, i) => ({ date: DW._util.addIsoDays('2026-04-01', i), nightStatus: 'ok', noHumiditySensor: false, halfMissing: false, nightMissingHours: 0, septoriaPoints: 2, grayMoldEffectiveWetHours: 0, grayMoldWetHours: 0, dayDampHours: 4, rh85Hours: 2, leafMoldNightQualifies: false }));
    const e5 = byId(DR.threatsFor('House A', '2026-04-21', { crops: ['tomato'], planted: '2026-04-01', history: syn }))['tomato-septoria'];
    eq(e5.figure.seasonPoints, 42); eq(e5.level, 'Low, too early to count');
    eq(byId(DR.threatsFor('House A', '2026-04-21', { crops: ['tomato'], history: syn }))['tomato-septoria'].level, 'No reading');
    deep(DR.sortThreatsBySeverity([{ id: 'a', level: 'Low', order: 1 }, { id: 'b', level: 'No rule yet', order: 4 }, { id: 'c', level: 'No reading', order: 5 }, { id: 'd', level: 'High', order: 2 }, { id: 'e', level: 'Weather suits it, none near', order: 6 }]).map(x => x.id), ['d', 'e', 'b', 'c', 'a']);
    eq(DR.combineLevel('suits', 'found-here').level, 'High'); eq(DR.combineLevel('no', 'found-here').level, 'Medium');
    eq(DR.combineLevel('suits', 'not-near').level, 'Weather suits it, none near'); eq(DR.combineLevel('partly', 'not-near').level, 'Low, none near');
    eq(DR.combineLevel('suits', 'not-known').level, 'Not known here');
  });

  await runTest('finished-day device cache fetches finished days once and skips caching unfinished day', async () => {
    const cache = DR.createDayCache(mkStore(), 'test.dr'), calls = [];
    const fetchDay = async d => { calls.push(d); return Array.from({ length: 24 }, (_, h) => ({ date: d, hour: h, tempF: 64, rh: h >= 21 || h <= 6 ? 95 : 70 })); };
    const nowMs = DW._util.localToUtcMs('2026-08-03', 15, 'America/New_York');
    const r1 = await DR.loadHistory('House A', '2026-08-01', '2026-08-03', fetchDay, { cache, nowMs });
    eq(r1.days.length, 3); deep(r1.cachedDates, []);
    eq(cache.has('House A', '2026-08-01'), true); eq(cache.has('House A', '2026-08-02'), true); eq(cache.has('House A', '2026-08-03'), false);
    calls.length = 0;
    const r2 = await DR.loadHistory('House A', '2026-08-01', '2026-08-03', fetchDay, { cache, nowMs });
    deep(r2.cachedDates, ['2026-08-01', '2026-08-02']); deep(calls, ['2026-08-03', '2026-08-04']);
    eq(r2.days[0].effectiveWetHours, r1.days[0].effectiveWetHours);
  });

  await runTest('made-up farm integration via farmcore and Houses.day() shape', () => {
    const febA = DR.threatsFor('g-house-a', '2027-02-15', { engine: farmEng });
    eq(febA.status, 'no-crop'); eq(febA.threats.length, 0);
    const daySh = [
      { date: '2027-06-15', points: [18, 19, 20, 21, 22, 23].map(h => ({ t: `${String(h).padStart(2, '0')}:00`, temp: 64, rh: 96 })) },
      { date: '2027-06-16', points: [0, 1, 2, 3, 4, 5, 6, 7].map(h => ({ t: `${String(h).padStart(2, '0')}:00`, temp: 63, rh: 96 })) }
    ];
    const junA = DR.threatsFor('g-house-a', '2027-06-15', { engine: farmEng, readings: daySh, step: { kind: 'warm', targetTempF: 72, startHour: 21, endHour: 9 } });
    deep(junA.crops, ['tomato']); ok(junA.threats[0].beds.length > 0);
    eq(byId(junA)['tomato-gray-mold'].level, 'High'); eq(byId(junA)['tomato-gray-mold'].stepEffect.afterLevel, 'Low');
    const junB = DR.threatsFor('g-house-b', '2027-06-15', { engine: farmEng, readings: daySh });
    ok(junB.crops.includes('cucumber') && junB.crops.includes('pepper') && junB.crops.includes('basil'));
    eq(byId(junB)['basil-downy'].level, 'Weather suits it, none near');
    const lf = byId(DR.threatsFor('Tower', '2027-06-15', { crops: ['lettuce', 'flower'], readings: daySh }));
    eq(lf['lettuce-downy'].level, 'Not known here'); eq(lf['flower-gray-mold'].level, 'High'); eq(lf['flower-powdery'].level, 'Weekly look'); eq(lf['flower-rust-downy'].level, 'No rule yet');
  });

  await runTest('invariants: non-final sourced settings, climate.js reuse, no products, nothing sent', () => {
    let n = 0;
    const walk = (o, p) => {
      for (const [k, v] of Object.entries(o)) {
        const pk = `${p}.${k}`;
        if (v && typeof v === 'object' && 'final' in v && 'source' in v) {
          eq(v.final, false, pk); ok(typeof v.unit === 'string' && v.unit.length > 0, pk);
          ok(['sourced', 'starting', 'fitted'].includes(v.kind), pk); ok(Array.isArray(v.source) && v.source.length > 0, pk);
          for (const sk of v.source) { const m = DR.SOURCES[sk]; ok(m && typeof m.name === 'string' && /^https?:\/\//.test(m.url), `${pk}:${sk}`); }
          ok(typeof v.note === 'string' && v.note.length > 0, pk); n += 1;
        } else if (v && typeof v === 'object' && !Array.isArray(v)) walk(v, pk);
      }
    };
    walk(DR.SETTINGS, 'SETTINGS'); ok(n >= 20);
    const src = fs.readFileSync(path.resolve(app, 'js', 'diseaserisk.js'), 'utf8');
    ok(src.includes('C.dewPoint(')); eq(/\b(0\.6108|17\.27|237\.3|17\.625|243\.04|17\.62|243\.12)\b/.test(src), false);
    const ban = /\b(fungicide|pesticide|chemical|spray|sprays|spraying|copper|sulfur|chlorothalonil|mancozeb|botran|serenade)\b/i;
    const wet = mkNight('2026-08-21', [18, 19, 20, 21, 22, 23, 0, 1, 2, 3, 4, 5, 6, 7].map(h => [h, 64, 96]));
    for (const th of DR.threatsFor('House A', '2026-08-21', { crops: ['tomato', 'cucumber', 'pepper', 'basil', 'lettuce', 'flower'], planted: '2026-04-01', readings: wet }).threats) {
      eq(th.action.sendsToController, false); eq(th.action.autopilotAllowed, false);
      ok(['walk', 'call', 'panel', 'wait'].includes(th.action.kind));
      for (const sk of th.sources) ok(DR.SOURCES[sk], sk);
      eq(ban.test(JSON.stringify([th.sentence, th.answers, th.action, th.missing, th.trust, th.lookFor])), false, th.id);
    }
  });
  finished = true;
})();

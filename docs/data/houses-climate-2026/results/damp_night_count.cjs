/* Counts, for issue #349, the 2026 nights each candidate damp-night line would have fired.
 * Run from the repository root: node docs/data/houses-climate-2026/results/damp_night_count.cjs
 * Every rule is js/diseaseweather.js as it stands. Nothing here is loaded by the app. */
'use strict';
const fs = require('fs');
const path = require('path');
const DW = require('../../../../js/diseaseweather.js');
const dir = path.join(__dirname, '..', 'data', 'houses_ab_hourly_2026.csv');
const LAT = 41.63, LON = -70.39, FIRST = '2026-04-01', LAST = '2026-11-30';

/* Clock hour of sunrise and sunset (NOAA approximation), rounded, because the rule's own latitude setting works in sun time. */
function sun(date) {
  const noon = new Date(`${date}T17:00:00Z`);
  const day = Math.round((noon - Date.UTC(noon.getUTCFullYear(), 0, 1)) / 864e5);
  const g = 2 * Math.PI / 365 * day;
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g);
  const r = Math.PI / 180;
  const ha = Math.acos(Math.cos(90.833 * r) / (Math.cos(LAT * r) * Math.cos(dec)) - Math.tan(LAT * r) * Math.tan(dec)) / r;
  const off = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' }).format(noon)) - 17;
  return { sunriseHour: Math.round((720 - 4 * (LON + ha) - eq) / 60 + off), sunsetHour: Math.round((720 - 4 * (LON - ha) - eq) / 60 + off) };
}
const next = d => new Date(Date.parse(`${d}T12:00Z`) + 864e5).toISOString().slice(0, 10);

function run(opts = {}) {
  const by = { A: new Map(), B: new Map() };
  for (const line of fs.readFileSync(dir, 'utf8').trim().split('\n').slice(1)) {
    const [h, utc, date, , t, rh] = line.split(',');
    if (!by[h].has(date)) by[h].set(date, []);
    by[h].get(date).push({ ms: Date.parse(utc.replace('Z', ':00Z')), tempF: t === '' ? null : +t, rh: rh === '' ? null : +rh });
  }
  const nights = [];
  for (const house of ['A', 'B']) {
    let prior;
    for (let d = FIRST; d <= LAST; d = next(d)) {
      const readings = [...(by[house].get(d) || []), ...(by[house].get(next(d)) || [])];
      const base = { date: d, readings, crops: ['tomato'], house: { id: house, name: `House ${house}` }, ...sun(d), ...opts };
      const r85 = DW.judgeNight({ ...base, method: 'rh85_4h' });
      const r90 = DW.judgeNight({ ...base, method: 'rh90_4h' });
      const wet = DW.judgeNight({ ...base, method: 'wet_hours', prior });
      prior = wet.nextPrior;
      const q = wet.dataQuality;
      const gm = (wet.risks || []).find(x => x.id === 'tomato-gray-mold');
      const lm = (wet.risks || []).find(x => x.id === 'tomato-leaf-mold');
      nights.push({ house, date: d, month: d.slice(0, 7), status: wet.status, expected: q.expectedHours, observed: q.observedHours,
        h85: wet.counts.rh85Hours, h90: wet.counts.rh90Hours, wetEff: wet.counts.effectiveWetHours, wet: wet.counts.wetHours,
        f85: +r85.wouldSpeak, f90: +r90.wouldSpeak, fWet: +(!!gm && gm.level === 'bad'),
        streak: lm ? lm.metrics.streakNights : 0, fLeaf: +(!!lm && lm.metrics.streakNights >= 2), lmBad: +(!!lm && lm.level === 'bad') });
    }
  }
  return nights;
}
module.exports = { run };
if (require.main === module) {
  const n = run();
  const cols = Object.keys(n[0]);
  fs.writeFileSync(path.join(__dirname, 'damp_nights_2026.csv'), [cols.join(','), ...n.map(r => cols.map(c => r[c]).join(','))].join('\n') + '\n');
  const usable = r => r.observed / r.expected >= 0.5;
  for (const h of ['A', 'B']) {
    console.log(`House ${h}: month, nights read, 85%x4h, 90%x4h, wet leaf, leaf mold 8h x2, module set aside as stuck`);
    const ms = [...new Set(n.map(r => r.month))];
    for (const m of [...ms, 'all']) {
      const s = n.filter(r => r.house === h && (m === 'all' || r.month === m));
      const c = k => s.reduce((a, r) => a + r[k], 0);
      console.log([m, s.filter(usable).length, c('f85'), c('f90'), c('fWet'), c('fLeaf'), s.filter(r => r.status === 'sensor-stuck').length, 'lmBad ' + c('lmBad')].join('\t'));
    }
  }
}

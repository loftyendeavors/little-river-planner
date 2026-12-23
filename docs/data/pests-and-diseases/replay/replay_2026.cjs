/* Replays April 1 to November 30, 2026 one day at a time. A day sees only the readings and the reports there were by that day.
 * Run from the repository root: node docs/data/pests-and-diseases/replay/replay_2026.cjs
 * The wet-leaf hours are js/diseaseweather.js as it stands. A steady 99% is counted as wet here, not as a stuck sensor (#1018).
 * Nothing here is loaded by the app. */
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '../../../..');
const DW = require(path.join(root, 'js/diseaseweather.js'));
const src = fs.readFileSync(path.join(root, 'docs/data/houses-climate-2026/results/damp_night_count.cjs'), 'utf8');
const sun = eval('(()=>{const LAT=41.63,LON=-70.39;' + src.slice(src.indexOf('function sun'), src.indexOf('const next')) + 'return sun})()');
const DAY = 864e5, HOUR = 36e5, FIRST = '2026-04-01', LAST = '2026-11-30';
const add = (d, n) => new Date(Date.parse(d + 'T12:00Z') + n * DAY).toISOString().slice(0, 10);
const gap = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
const all = [];
for (let d = FIRST; d <= LAST; d = add(d, 1)) all.push(d);

const LOG = { A: new Map(), B: new Map() };
for (const l of fs.readFileSync(path.join(root, 'docs/data/houses-climate-2026/data/houses_ab_hourly_2026.csv'), 'utf8').trim().split('\n').slice(1)) {
  const [h, utc, , , t, rh] = l.split(',');
  if (t !== '' && rh !== '') LOG[h].set(Date.parse(utc.replace('Z', ':00Z')), [+t, +rh]);
}

/* What was known, and when. The report dates are the UMass Vegetable Notes issue dates (reports_ma_2026.csv). */
const KNOWN = {
  leafMoldInTunnels: '2026-06-11', // confirmed in a Massachusetts tunnel
  downyMildewInState: '2026-09-17', // first confirmed in Massachusetts, South Deerfield
  downyMildewNear: '2026-09-03', // Long Island, New Jersey, western New York
  seenLeafMold: '2026-08-25' // the owner: "around last week of august", House A
};
const LEAD = 36; // three rounds of leaf mold at 12 days each: an alert further ahead than this is counted as false

/* cucumber downy mildew: the wet hours it needs at the temperature of the wet hours (ont-cdm). Partly: half of them, a choice. */
const NEED = f => f >= 68 ? 2 : f >= 59 ? 6 : f >= 50 ? 12 : Infinity;
function downy(n) {
  const wet = n.hours.filter(h => h.state === 'WET');
  if (!n.counts) return '';
  const need = wet.length ? NEED(wet.reduce((a, h) => a + h.tempF, 0) / wet.length) : Infinity, h = n.counts.effectiveWetHours;
  return h >= need ? 'suits' : h >= need / 2 ? 'partly' : 'no';
}
function nights(house, shift) {
  const out = [];
  let prior;
  for (const d of all) {
    const readings = [];
    for (const [ms, [t, rh]] of LOG[house]) if (ms >= Date.parse(d + 'T04:00Z') && ms < Date.parse(add(d, 1) + 'T18:00Z')) readings.push({ ms, tempF: t, rh: Math.min(98.9, Math.max(1, rh + shift)) });
    const n = DW.judgeNight({ date: d, readings, crops: ['tomato', 'cucumber'], house: { id: house, name: 'House ' + house }, ...sun(d), method: 'wet_hours', prior });
    prior = n.nextPrior;
    const lv = id => (n.risks || []).find(r => r.id === id);
    out.push({ d, h85: n.counts ? n.counts.rh85Hours : null, wet: n.counts ? n.counts.effectiveWetHours : null, run: n.counts ? n.counts.maxContinuousWetHours : null, f: (w => w.length ? w.reduce((a, h) => a + h.tempF, 0) / w.length : null)((n.hours || []).filter(h => h.state === 'WET' || h.state === 'MAYBE')),
      gray: (lv('tomato-gray-mold') || {}).level, downy: downy(n), ok: n.dataQuality.observedHours / n.dataQuality.expectedHours >= 0.5 });
  }
  return out;
}
/* damp hours in the 24 hours to 9 pm: 85% or more at 50 to 90 °F */
function damp(house, shift, line = 85) {
  const m = new Map();
  for (const d of all) {
    let n = 0, k = 0;
    const end = Date.parse(d + 'T21:00-05:00');
    for (let i = 0; i < 24; i++) {
      const v = LOG[house].get(end - i * HOUR);
      if (!v) continue;
      k++;
      if (v[1] + shift >= line && v[0] >= 50 && v[0] <= 90) n++;
    }
    m.set(d, k >= 12 ? n * 24 / k : null);
  }
  return m;
}
const average = (m, win) => new Map(all.map(d => {
  const v = [];
  for (let i = 0; i < win; i++) { const q = m.get(add(d, -i)); if (q != null) v.push(q); }
  return [d, v.length >= win * 0.7 ? v.reduce((a, b) => a + b, 0) / v.length : null];
}));
/* the days an alert begins: a spell ends after three days below the line, so one dry day is not a new alert */
function starts(flags, rest) {
  const out = [];
  let off = 99;
  for (const [d, f] of flags) { if (f) { if (off >= rest) out.push(d); off = 0; } else off++; }
  return out;
}
const fiveNights = (N, k = 5) => { let run = 0; const o = []; for (const n of N) { run = n.h85 >= 8 ? run + 1 : 0; if (run === k) o.push(n.d); } return o; };
function judge(list) {
  const r = { hit: [], falseAlarm: [], after: [] };
  for (const d of list) { const g = gap(d, KNOWN.seenLeafMold); (g < 0 ? r.after : g <= LEAD ? r.hit : r.falseAlarm).push(d.slice(5)); }
  return r;
}
const nightTemps = h => nights(h, 0);
module.exports = { nightTemps, downy, NEED, nights, damp, average, starts, fiveNights, judge, KNOWN, all };
if (require.main !== module) return;

const show = r => `hit ${r.hit.join(' ') || '-'} | false ${r.falseAlarm.join(' ') || '-'} | after it was seen ${r.after.join(' ') || '-'}`;
const early = days => days.filter(d => d < '2026-07-20').length; // on before Jul 20, five weeks ahead of the sighting: nothing followed
for (const [shift, line] of [[-4, 85], [0, 85], [0, 84.5], [4, 85]]) {
  const N = nights('A', shift + 85 - line), D = damp('A', shift, line), M = average(D, 14);
  const hot = all.map(d => [d, M.get(d) != null && M.get(d) >= 10]);
  console.log(`\nHouse A, humidity ${shift >= 0 ? '+' : ''}${shift}, damp from ${line}%`);
  { let run = 0; const on = []; for (const n of N) { run = n.h85 >= 8 ? run + 1 : 0; if (run >= 5) on.push(n.d); } console.log('  days on before Jul 20: five nights', early(on), '| two-week average', early(all.filter(d => M.get(d) != null && M.get(d) >= 10))); }
  console.log('  five nights running   ', show(judge(fiveNights(N))));
  console.log('  two-week average >= 10', show(judge(starts(hot, 3))), '| days over', hot.filter(q => q[1]).length);
  const withReport = hot.map(([d, f]) => [d, f && d >= KNOWN.leafMoldInTunnels]);
  console.log('  and reported in MA    ', show(judge(starts(withReport, 3))), '| days', withReport.filter(q => q[1]).length);
  const five2 = fiveNights(N).filter(d => d >= KNOWN.leafMoldInTunnels);
  console.log('  five nights + report  ', show(judge(five2)));
  const g = N.filter(n => n.ok);
  console.log('  gray mold: nights read', g.length, '| 5 h', g.filter(n => n.wet >= 5).length, '| 8 h', g.filter(n => n.wet >= 8).length, '| 12 h', g.filter(n => n.wet >= 12).length, '| longest unbroken >= 8', g.filter(n => n.run >= 8).length);
}
console.log('\nHow much the two-week line depends on the two figures picked (House A, humidity as read)');
{ const D = damp('A', 0);
  for (const win of [7, 10, 14, 21, 28]) console.log('  ' + String(win).padStart(2), 'days:', [8, 9, 10, 11, 12].map(t => { const M = average(D, win); const r = judge(starts(all.map(d => [d, M.get(d) != null && M.get(d) >= t]), 3)); return `${t} h ${r.hit.length}/${r.falseAlarm.length} first ${[...r.falseAlarm, ...r.hit].sort()[0] || '-'}`; }).join(' | ')); }
for (const shift of [-4, 0, 4]) {
  const N = nights('B', shift), S = N.filter(n => n.d >= '2026-04-01' && n.d <= '2026-07-05' && n.ok);
  const W = S.filter(n => n.downy === 'suits'), late = N.filter(n => n.d > '2026-07-05' && n.ok && n.downy === 'suits');
  console.log(`\nHouse B, humidity ${shift >= 0 ? '+' : ''}${shift}: cucumber downy mildew weather, Apr 1 to Jul 5: ${W.length} of ${S.length} nights, first ${W[0] && W[0].d}, last ${W.length && W[W.length - 1].d}; with a report within reach: ${W.filter(n => n.d >= KNOWN.downyMildewNear).length}. After Jul 5: ${late.length}`);
  if (!shift) console.log('  ', W.map(n => n.d.slice(5) + ' ' + n.wet).join(', '), '\n   May 24:', JSON.stringify(N.find(n => n.d === '2026-05-24')));
}
const A = nights('A', 0), DA = damp('A', 0), MA = average(DA, 14), B = nights('B', 0), DB = damp('B', 0), MB = average(DB, 14);
fs.writeFileSync(path.join(__dirname, 'replay_2026.csv'), 'house,date,humid_hours_85,wet_leaf_hours,damp_hours_day,damp_hours_two_week_average,gray_mold_level,cucumber_downy_weather,enough_readings\n' +
  [['A', A, DA, MA], ['B', B, DB, MB]].flatMap(([h, n, d, m]) => n.map(r => [h, r.d, r.h85, r.wet, d.get(r.d) == null ? '' : d.get(r.d).toFixed(1), m.get(r.d) == null ? '' : m.get(r.d).toFixed(2), r.gray || '', r.downy || '', +r.ok].join(','))).join('\n') + '\n');

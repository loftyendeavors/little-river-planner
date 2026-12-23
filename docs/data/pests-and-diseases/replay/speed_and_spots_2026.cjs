/* Two more readings of the 2026 house hours. Run from the repository root: node docs/data/pests-and-diseases/replay/speed_and_spots_2026.cjs
 * 1. How many days one round of thrips or spider mites takes at each house's own temperature. Drawn between published points
 *    (thrips: 26 days at 69 °F, 10 at 81 °F, none at 50 °F; mites: 20 at 64 °F, 7 at 81 °F), held level above 81 °F. Between the points is an assumption.
 * 2. TOM-CAST points for Septoria and early blight (ucipm-tomcast), from estimated wet leaves at night. Nights only, so a wet day is missed.
 * Nothing here is loaded by the app. */
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '../../../..');
const R = require('./replay_2026.cjs');
const L = { A: new Map(), B: new Map() };
for (const l of fs.readFileSync(path.join(root, 'docs/data/houses-climate-2026/data/houses_ab_hourly_2026.csv'), 'utf8').trim().split('\n').slice(1)) {
  const [h, , d, , t] = l.split(',');
  if (t !== '') L[h].set(d, [...(L[h].get(d) || []), +t]);
}
const POINTS = { thrips: [[50, 0], [69, 1 / 26], [81, 1 / 10]], 'spider mites': [[50, 0], [64, 1 / 20], [81, 1 / 7]] };
function rate(p, f) {
  if (f <= p[0][0]) return 0;
  for (let i = 1; i < p.length; i++) if (f <= p[i][0]) { const [a, b] = [p[i - 1], p[i]]; return a[1] + (b[1] - a[1]) * (f - a[0]) / (b[0] - a[0]); }
  return p[p.length - 1][1];
}
function points(hours, f) {
  const c = (f - 32) / 1.8;
  const s = c >= 12.5 && c < 17.5 ? [7, 16, 21] : c >= 17.5 && c < 20.5 ? [4, 9, 16, 23] : c >= 20.5 && c < 25.5 ? [3, 6, 13, 21] : c >= 25.5 && c < 29.5 ? [4, 9, 16, 23] : [];
  return s.filter(q => hours >= q).length;
}
module.exports = { rate, points, POINTS };
if (require.main === module) {
  for (const k of Object.keys(POINTS)) for (const h of ['A', 'B']) {
    const m = {};
    for (const [d, t] of L[h]) { const q = t.reduce((a, f) => a + rate(POINTS[k], f), 0) / t.length; const o = m[d.slice(5, 7)] = m[d.slice(5, 7)] || [0, 0]; o[0] += q; o[1]++; }
    let all = 0;
    console.log(`${k}, House ${h}: days for one round`, Object.entries(m).filter(([x]) => +x >= 4 && +x <= 10).map(([x, [s, n]]) => { all += s; return `${x} ${(n / s).toFixed(0)}`; }).join(', '), `| rounds Apr to Oct ${all.toFixed(1)}`);
  }
  for (const h of ['A', 'B']) {
    const T = R.nightTemps(h);
    let sum = 0; const at = {}, m = {};
    for (const n of T) { const p = n.wet == null ? 0 : points(n.wet, n.f); sum += p; m[n.d.slice(5, 7)] = (m[n.d.slice(5, 7)] || 0) + p; for (const q of [15, 20, 35, 50]) if (sum >= q && !at[q]) at[q] = n.d.slice(5); }
    console.log(`TOM-CAST, House ${h}: 15 points ${at[15]}, 20 ${at[20]}, 35 ${at[35]}, 50 ${at[50]}, season ${sum}, by month`, JSON.stringify(m));
  }
}

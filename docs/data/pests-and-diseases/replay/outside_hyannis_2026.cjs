/* Outside, Hyannis airport: how often 2026's weather suited two diseases that blow in, and the heat sums.
 * The hourly record is not saved here. Download it (station HYA, tmpf dwpf relh sknt p01i, New York time, comma separated) from
 *   https://mesonet.agron.iastate.edu/request/download.phtml?network=MA_ASOS
 * and run: node docs/data/pests-and-diseases/replay/outside_hyannis_2026.cjs hya_2026.csv
 * Run on Dec 22, 2026 in a browser with this same arithmetic; the results are in ../README.md. */
'use strict';
const fs = require('fs');
/* Wallin's severity points as Maine prints them (umaine-lb): hours in a row at 90% or more, by their average temperature */
function points(hours, meanF) {
  const steps = meanF >= 45 && meanF < 53.5 ? [16, 19, 22, 25] : meanF >= 53.5 && meanF < 59.5 ? [13, 16, 19, 22] : meanF >= 59.5 && meanF <= 80 ? [10, 13, 16, 19] : [];
  return steps.filter(s => hours >= s).length;
}
function severity(rows, line, start) {
  let total = 0, run = [];
  const out = [];
  const close = () => {
    if (run.length) {
      const v = points(run.length, run.reduce((a, r) => a + r.t, 0) / run.length);
      if (v && run[0].d >= start) out.push([run[run.length - 1].d, total += v]);
    }
    run = [];
  };
  for (const r of rows) {
    if (r.rh < line) { close(); continue; }
    if (run.length && r.ms - run[run.length - 1].ms > 2.2 * 36e5) close();
    run.push(r);
    if (run.length >= 24) close();
  }
  close();
  return out;
}
/* degree days: the day's high and low, averaged, less the base */
function heat(rows, base) {
  const by = new Map();
  for (const r of rows) { const q = by.get(r.d) || [r.t, r.t]; by.set(r.d, [Math.min(q[0], r.t), Math.max(q[1], r.t)]); }
  let s = 0;
  return [...by].sort().map(([d, [lo, hi]]) => [d, s += Math.max(0, (lo + hi) / 2 - base)]);
}
module.exports = { points, severity, heat };
if (require.main === module) {
  const rows = fs.readFileSync(process.argv[2], 'utf8').trim().split('\n').slice(1).map(l => l.split(',')).filter(c => c[2] !== '' && c[4] !== '')
    .map(c => ({ d: c[1].slice(0, 10), h: +c[1].slice(11, 13), ms: Date.parse(c[1].replace(' ', 'T') + ':00-05:00'), t: +c[2], rh: +c[4] }));
  for (const line of [90, 86, 94]) {
    const o = severity(rows, line, '2026-05-01'), at = o.find(q => q[1] >= 18);
    console.log(`late blight, humidity line ${line}%: 18 points on ${at ? at[0] : 'no day'}, ${(o.filter(q => q[0] <= '2026-09-30').pop() || [0, 0])[1]} by Sep 30`);
  }
  for (const [name, base, list] of [['maggots', 40, [360, 452, 735, 1080, 1261, 1752, 2176, 2975]], ['corn borer', 50, [374, 631, 1400, 1550]], ['allium leafminer', 33.8, [630]]]) {
    const c = heat(rows, base);
    console.log(name, list.map(v => `${v} ${(c.find(q => q[1] >= v) || ['-'])[0]}`).join(', '));
  }
}

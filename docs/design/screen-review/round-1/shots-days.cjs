const { run } = require('./lib.cjs');
const J = [['2027-06-21', [['8', 'late', 'hot']]], ['2027-06-22', [['2', 'late', 'hot']]], ['2027-06-23', [['', 'No jobs', 'q']]], ['2027-06-24', [['1', 'late', 'hot']]], ['2027-06-25', [['5', 'to sow'], ['9', 'to plant out']], 1], ['2027-06-26', [['1', 'to harden off'], ['1', 'to sow']]], ['2027-06-27', [['7', 'to sow'], ['3', 'more jobs']]]].map(([d, lines, now]) => ({ d, lines, now, n: lines.reduce((a, l) => a + (+l[0] || 0), 0) }));
const D = [28, 29, 30, 31, 1, 2, 3].map((n, i) => ({ d: (n > 20 ? '2026-12-' : '2027-01-0') + n, now: !i, quiet: 1, lines: [['', 'No jobs', 'q']] }));
const lay = ['d20.css', 'd20.js', 'common.js'];
(async () => {
  await Promise.all([
    run('a', { scale: 2 }, async ({ p, shot }) => { await p.evaluate(() => LRFApp.setView('sow')); await p.waitForTimeout(900); await shot('20-now'); }),
    run('b', { scale: 2, lay }, async ({ p, shot }) => { await p.evaluate(() => LRFApp.setView('sow')); await p.waitForTimeout(900); const R = await p.evaluate(() => read20()); console.log(JSON.stringify(R.map(r => [r.d, r.words, r.pics.length]))); await p.evaluate(([J, pics]) => { draw20(J, '2027-06-26', '2027-06-25', pics); mark([[1, 14, 130], [2, 970, 130], [3, 1434, 130], [4, 492, 130]]); }, [J, Object.fromEntries(R.map(r => [r.d, r.pics]))]); await shot('20-new'); }),
    run('c', { scale: 2, lay, day: '2026-12-28' }, async ({ p, shot }) => { await p.evaluate(() => LRFApp.setView('sow')); await p.waitForTimeout(900); await shot('20-dec-now', { x: 0, y: 72, width: 1707, height: 250 }); await p.evaluate(J => draw20(J, '', '2026-12-28'), D); await p.waitForTimeout(500); console.log(await p.evaluate(() => { const b = document.querySelector('#tkDays button'); return b.className + b.outerHTML.slice(0,200) + getComputedStyle(b).color; })); await shot('20-dec-new', { x: 0, y: 72, width: 1707, height: 250 }); }),
  ]);
})();

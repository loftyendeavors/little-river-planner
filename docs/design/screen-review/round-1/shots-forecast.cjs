const { run } = require('./lib.cjs');
(async () => {
  await Promise.all([
    run('fcnow', { scale: 2 }, async ({ p, shot }) => { await p.evaluate(() => LRFApp.setView('harvest')); await p.waitForTimeout(1500); await shot('31-now'); }),
    run('fc', { scale: 2, lay: ['d31.css', 'common.js', 'd31.js'] }, async ({ p, shot }) => { await p.evaluate(() => LRFApp.setView('harvest')); await p.waitForTimeout(1500); await p.evaluate(() => { draw31({ crop: 'tomato', week: '2027-09-13', say: 'week of Sep 13' }); mark([[1, 553, 577], [2, 1022, 762], [3, 1236, 683], [4, 292, 296]]); }); await shot('31-new'); }),
    run('fcp', { w: 390, h: 844, scale: 2, lay: ['d31.js'] }, async ({ p, shot }) => { p.on('console', m => console.log(m.text())); await p.evaluate(() => document.querySelector('#phoneBar [data-place="harvest"]').click()); await p.waitForTimeout(600); await p.evaluate(() => [...document.querySelectorAll('button,a')].find(b => b.offsetParent && b.textContent.trim() === 'Forecast').click()); await p.waitForTimeout(900); await shot('31p-now'); const every = () => p.evaluate(() => document.querySelector('.np-fc-every').scrollIntoView()); await every(); await shot('31p-now'); await p.evaluate(() => draw31p()); await shot('31p-new'); }),
  ]);
})();

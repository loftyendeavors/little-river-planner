const { run } = require('./lib.cjs'); const U = 'http://localhost:8102', s = +process.argv[2] || 1;
const L = ['common.js', 'd13.css', 'd13.js', 'd15.css', 'd15.js'];
(async () => { await Promise.all([
  run('15', { scale: s, url: U, lay: L }, async ({ p, shot }) => { await p.waitForTimeout(3500); await p.click('text=This week'); await p.waitForTimeout(2500); await p.evaluate(() => { draw15(); mark([[1, 180, 738], [2, 358, 738], [3, 1647, 738]]); }); await shot('15-new'); }),
  run('15b', { scale: s, url: U, lay: L }, async ({ p, shot }) => { await p.waitForTimeout(3000); await p.evaluate(() => { window.ONLY = 'last'; }); await p.click('text=This week'); await p.waitForTimeout(2500); await p.evaluate(() => { draw15('last'); mark([[4, 790, 738]]); }); await shot('15-last'); }),
]); })();

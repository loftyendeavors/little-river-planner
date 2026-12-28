const { run } = require('./lib.cjs'); const U = 'http://localhost:8102', s = +process.argv[2] || 1;
const L = ['common.js', 'd13.css', 'd13.js', 'd15.css', 'd15.js'];
(async () => { await Promise.all([
  run('13', { scale: s, url: U, lay: L }, async ({ p, shot }) => { await p.waitForTimeout(3500); await p.click('.np-key[aria-haspopup]:has-text("Variety")'); await p.waitForTimeout(500); await p.evaluate(() => { return draw13([1, 2, 7]).then(() => mark([[1, 1190, 184], [2, 1190, 612]])); }); await shot('13-new'); }),
  run('13u', { scale: s, url: U, lay: L }, async ({ p, shot }) => { await p.waitForTimeout(3500); await p.click('.np-key[aria-haspopup]:has-text("Variety")'); await p.waitForTimeout(300); await p.click('[data-ask="use"]'); await p.waitForTimeout(2500); await p.evaluate(() => mark([[1, 1036, 208]])); await shot('13-use'); }),
  run('15', { scale: s, url: U, lay: L }, async ({ p, shot }) => { await p.waitForTimeout(3500); await p.click('text=This week'); await p.waitForTimeout(2500); await p.evaluate(() => { draw15(); mark([[1, 156, 746], [2, 350, 744], [3, 1647, 746]]); }); await shot('15-new'); }),
]); })();

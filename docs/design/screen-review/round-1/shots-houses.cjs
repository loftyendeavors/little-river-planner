const { run } = require('./lib.cjs'); const U = 'http://localhost:8102', s = +process.argv[2] || 1, C = { x: 30, y: 446, width: 880, height: 290 };
(async () => { await Promise.all([
  run('16', { scale: s, url: U, lay: ['common.js'] }, async ({ p, shot }) => { await p.waitForTimeout(3500); await shot('16-c', C); await p.evaluate(() => mark([[1, 172, 492], [2, 886, 522], [3, 1348, 527]])); await shot('16-new'); }),
  run('16o', { scale: s, url: U, lay: ['common.js'] }, async ({ p, shot }) => { await p.waitForTimeout(3000); await p.mouse.click(111, 480); await p.waitForTimeout(2500); await p.evaluate(() => mark([[4, 1449, 190]])); await shot('16-open'); }),
  run('16n', { scale: s }, async ({ p, shot }) => { await p.waitForTimeout(3500); await shot('16-n', C); }),
]); })();

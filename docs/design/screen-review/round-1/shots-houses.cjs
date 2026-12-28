const fs = require('fs'), { run } = require('./lib.cjs'); const U = 'http://localhost:8102', s = +process.argv[2] || 1, C = { x: 30, y: 446, width: 880, height: 295 };
const START = fs.readFileSync('/home/user/little-river-planner/tests/mapback_check.py', 'utf8').match(/START = """([\s\S]*?)"""/)[1];
const init = `(${START})(); if(!localStorage.getItem('lrf-next:behind-map'))localStorage.setItem('lrf-next:behind-map',JSON.stringify({look:'terraces'}));`;
const up = () => { for (const e of document.querySelectorAll('.np-map-name')) if (/^(House|Cater|Shade)/.test(e.textContent)) e.style.marginTop = '-6px'; };   // a house's name stands a little higher, clear of its roof
(async () => { await Promise.all([
  run('16', { scale: s, url: U, lay: ['common.js'] }, async ({ p, shot }) => { await p.waitForTimeout(3500); await p.evaluate(up); await shot('16-c', C); await shot('16-shade', { x: 1190, y: 490, width: 480, height: 250 }); await p.evaluate(() => mark([[1, 203, 672], [2, 903, 706], [3, 1355, 676]])); await shot('16-new'); }),
  run('16o', { scale: s, url: U, lay: ['common.js'] }, async ({ p, shot }) => { await p.waitForTimeout(3000); await p.mouse.click(82, 480); await p.waitForTimeout(2500); await p.evaluate(() => mark([[4, 1451, 204]])); await shot('16-open'); }),
  run('16d', { scale: s, url: U, init, lay: ['common.js'] }, async ({ p, shot }) => { await p.evaluate("LRFApp.setPlace({lat:40,lon:-100,name:'Example'})"); await p.waitForTimeout(500); await p.reload(); await p.waitForFunction("document.querySelector('.np-map')?.dataset.land", null, { timeout: 30000 }); await p.waitForTimeout(4500); await p.evaluate(up); await shot('16-dark'); }),
  run('16n', { scale: s }, async ({ p, shot }) => { await p.waitForTimeout(3500); await shot('16-n', C); }),
]); })();

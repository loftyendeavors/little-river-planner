const fs = require('fs'), { run } = require('./lib.cjs'), s = +process.argv[2] || 1;
const START = fs.readFileSync('/home/user/little-river-planner/tests/mapback_check.py', 'utf8').match(/START = """([\s\S]*?)"""/)[1];
const J = [['18-open', 'pads', 'Lily pads', .6, 1], ['18-quiet', 'pads', 'Lily pads', .2, 1], ['18-full', 'pads', 'Lily pads', 1, 1], ['18-valley', 'valley', 'River valley', .55, 1]].filter(j => !process.argv[3] || process.argv[3].split(',').includes(j[0]));
const init = `(${START})(); if(!localStorage.getItem('lrf-next:behind-map'))localStorage.setItem('lrf-next:behind-map',JSON.stringify({look:'terraces'}));`;
(async () => { await Promise.all(J.map(([n, k, name, st, open]) => run(n, { scale: s, init, lay: ['common.js'] }, async ({ p, shot, load }) => {
  await p.evaluate("LRFApp.setPlace({lat:40,lon:-100,name:'Example'})"); await p.waitForTimeout(500); await p.reload(); await p.waitForFunction("window.LRFApp&&LRFApp.state.ready"); await p.waitForFunction("document.querySelector('.np-map')?.dataset.land", null, { timeout: 20000 }); await p.waitForTimeout(1500);
  for (const f of ['common.js', 'd18.css', 'art.js', 'd18.js']) await load(f);
  await p.evaluate(() => LRFMapPage.behind()); await p.waitForTimeout(3500);
  console.log(await p.evaluate(() => { window.THUMBS = {}; for (const x of document.querySelectorAll('.np-behind-looks button')) { const c = x.querySelector('.np-behind-picture canvas'); if (c) { const k = document.createElement('canvas'); k.width = c.width; k.height = c.height; k.getContext('2d').drawImage(c, 0, 0); THUMBS[x.dataset.look] = k; } } document.querySelector('.np-behind-choices').close(); return Object.keys(THUMBS).join(); }));
  await p.evaluate(async ([k, name, st]) => { lay18(k, st); const b = key18(true); await card18(k, name, st); if (st === .6) { const r = b.getBoundingClientRect(); mark([[1, r.x - 14, r.bottom - 8], [2, innerWidth - 24 - 452 - 12, 512]]); } }, [k, name, st]);
  await p.waitForTimeout(500); await shot(n); }))); })();

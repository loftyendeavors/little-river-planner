// mkdir out; node shots.cjs 2; python3 sheet.py. First serve on 8101 the built app with the photos of planner-work/scout-guide-5/photos.py
const { run } = require('./lib.cjs');
const scale = +(process.argv[2] || 1), crops = ['tomato_cherry', 'lettuce_head', 'cilantro', 'carrot', 'zinnia'];
const point = { lettuce_head: ['Aug', 23] }, open2 = { lettuce_head: ['Aug'], cilantro: ['Jul'] };
const open = async (p, id) => { await p.evaluate(id => { LRFApp.setView('assume'); LRFCropView.open(id); }, id); await p.waitForTimeout(1200); };
const year = p => p.evaluate(() => { const a = document.querySelector('.np-cr-year').getBoundingClientRect(); const z = document.querySelector('div.ew3:not(.ew)'), h = z ? z.getBoundingClientRect().bottom - a.y : a.height; return { x: a.x - 16, y: a.y - 70, width: a.width + 32, height: h + 84 }; });
const jobs = [];
for (const id of crops) jobs.push(run(id, { scale, lay: ['draw.css', 'draw.js'] }, async ({ p, shot }) => {
  await open(p, id); await shot(`0-${id}`, await year(p));
  for (const way of [1, 2, 3]) { await p.evaluate(() => { LRFCropView.open('kale'); }); await p.waitForTimeout(500); await open(p, id); await p.evaluate(([w, pt]) => draw(w, { point: pt }), [way, [null, point, open2, {}][way][id]]); await shot(`${way}-${id}`, await year(p)); if (id === 'lettuce_head') await shot('page-' + way); }
}));
jobs.push(run('ph', { w: 390, h: 844, scale, lay: ['draw.css', 'draw.js'] }, async ({ p, shot }) => { for (const way of [1, 2, 3]) { await open(p, 'kale'); await open(p, 'lettuce_head'); await p.evaluate(w => { draw(w, { next: 4 }); document.querySelector('.ew').scrollIntoView({ block: 'center' }); }, way); await shot(`phone-${way}`); } }));
jobs.push(run('win', { day: '2026-12-28', scale, lay: ['draw.css', 'draw.js'] }, async ({ p, shot }) => { for (const way of [1, 2, 3]) { await open(p, 'kale'); await open(p, 'lettuce_head'); await p.evaluate(w => draw(w), way); await shot(`winter-${way}`, await year(p)); } }));
Promise.all(jobs);

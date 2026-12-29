// Presses through a whole morning, as a grower would.   node try.cjs [width] [height]
const { chromium } = require('playwright'), path = require('path'), { pathToFileURL } = require('url');
const [W = 390, H = 844] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: +W, height: +H }, isMobile: true, hasTouch: true }), p = await c.newPage(), bad = [], errors = [];
  p.on('pageerror', e => errors.push(e.message));
  await p.goto(pathToFileURL(path.join(__dirname, 'sun.html')).href); await p.evaluate(() => document.fonts.ready);
  const says = sel => p.locator(sel).first().innerText(), count = async () => (await says('.band button')).trim(), ok = (t, v) => v || bad.push(t);
  const over = async () => { const t = await p.evaluate(() => { const e = [...document.querySelectorAll('.job > *, .second button, .slab')].filter(x => x.checkVisibility({ visibilityProperty: true })), r = e.map(x => x.getBoundingClientRect()), out = [];
    e.forEach((x, i) => { if (x.scrollWidth > x.clientWidth + 1) out.push(`cut ${x.textContent}`); for (let k = i + 1; k < e.length; k++) if (r[i].bottom > r[k].top + 1 && r[k].bottom > r[i].top + 1 && r[i].right > r[k].left + 1 && r[k].right > r[i].left + 1) out.push(`${x.textContent} over ${e[k].textContent}`); }); return out; }); t.forEach(x => bad.push(x)); };
  const settle = () => p.waitForTimeout(560), slab = () => p.locator('.slab').tap();
  await over(); await slab(); await slab().catch(() => 0); ok('two quick presses count once', /1 of 33/.test(await count())); await p.waitForTimeout(950); ok('the page that came up kept still', /1 of 33/.test(await count())); await settle();
  await p.getByText('Undo cherry tomato').tap(); await settle(); ok('undo', /0 of 33/.test(await count()));
  await slab(); await p.waitForTimeout(1500); await p.getByText('Not now').tap(); await settle(); ok('not now moves on', await says('h1') === 'Scallion');
  await p.locator('.amount').tap(); await settle(); await p.locator('.pad button', { hasText: '9' }).tap(); await slab(); await slab(); await p.waitForTimeout(100); ok('short is asked, not taken by a second press', /short/.test(await says('h1'))); await settle();
  await p.getByText('Pick 4 more').tap(); await settle(); ok('the rest is asked for', await says('.amount b') === '4');
  for (let i = 0; i < 45 && await p.locator('h1').count() && !/All picked/.test(await says('h1')); i++) {
    await over(); const t = await says('.slab'); await slab();
    if (t === 'Type amount') { await settle(); for (const d of ['1', '2']) await p.locator('.pad button', { hasText: d }).first().tap(); await slab(); }
    await p.waitForTimeout(1480);
  }
  ok('all picked', /33 of 33/.test(await count())); await slab(); await settle();
  for (let i = 0; i < 5; i++) { await over(); await slab(); await p.waitForTimeout(1480); }
  ok('all done', /5 of 5/.test(await count())); await p.locator('.close').tap(); await settle(); ok('it closes', await p.locator('.way-in').count() === 1); await p.locator('.way-in').tap(); await settle(); ok('and opens again', /5 of 5/.test(await count()));
  await b.close(); console.log(`${W}x${H}:`, [...new Set(bad), ...errors].join('\n') || 'every press did what it said');
})();

/* node shots.cjs <app folder> <pictures folder>: the drawing on the made-up farm, one House A bed put on the days below. */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const [dir, out] = process.argv.slice(2), HERE = __dirname, ONE = path.join(HERE, '../../../screen-review/round-1/d6.css');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => { const f = path.join(dir, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); }).listen(0);
const DAYS = { jan6: ['2027-01-06', '2027-03-15'], early: ['2027-01-06', '2027-02-17'], plan: ['2027-02-01', '2027-03-29'] };
(async () => {
  const b = await chromium.launch(); fs.mkdirSync(out, { recursive: true });
  await Promise.all([['phone', 390, 844], ['small', 320, 640], ['laptop', 1366, 768]].flatMap(([name, width, height]) => Object.entries(DAYS).map(async ([f, [sow, plant]]) => {
    const page = await (await b.newContext({ viewport: { width, height }, deviceScaleFactor: 2, timezoneId: 'America/New_York', reducedMotion: 'reduce', bypassCSP: true })).newPage();
    page.on('pageerror', e => console.log(name, f, String(e)));
    await page.clock.setFixedTime(new Date('2026-12-28T15:00:00Z'));
    await page.goto(`http://127.0.0.1:${srv.address().port}/`); await page.waitForFunction('window.LRFApp?.state.ready');
    for (const c of [ONE, path.join(HERE, 'card.css')]) await page.addStyleTag({ path: c });
    for (const s of [path.join(HERE, '../winterlight.js'), path.join(HERE, 'card.js')]) await page.addScriptTag({ path: s });
    await page.evaluate(([sow, plant]) => { LRFApp.updatePlanting('p0134', { date: plant, dtm: 70, timingMode: 'manual', rowSp: 18 }, 'x'); LRFApp.planSowings(['p0134'], sow); LRFApp.setView('map'); LRFApp.select({ type: 'planting', id: 'p0134' }); }, [sow, plant]);
    await page.waitForTimeout(1500);
    for (const why of [false, true]) {
      const said = await page.evaluate(w => { const t = document.getElementById('toast'); if (t) t.style.display = 'none'; return light7('p0134', w); }, why);
      await page.waitForTimeout(300); await page.screenshot({ path: `${out}/${name}-${f}${why ? '-why' : ''}.png` });
      if (name !== 'laptop') console.log(name, f, why, JSON.stringify(said));
    }
    await page.close();
  })));
  await b.close(); srv.close();
})();

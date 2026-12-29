/* Pictures of the drawing: node look.cjs <app folder> <pictures folder>. The made-up farm, with a House A bed on the days given below. */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const [dir, out] = process.argv.slice(2);
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => { const f = path.join(dir, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(d); }); }).listen(0);
const DAYS = { plan: ['2027-02-01', '2027-03-29'], jan6: ['2027-01-06', '2027-03-15'], early: ['2027-01-06', '2027-02-17'], june: ['2027-06-01', '2027-07-13'] };
(async () => {
  const b = await chromium.launch(); fs.mkdirSync(out, { recursive: true });
  await Promise.all([['phone', 390, 844], ['small', 320, 568], ['laptop', 1366, 768]].map(async ([name, width, height]) => {
    await Promise.all(Object.entries(DAYS).map(async ([f, [sow, plant]]) => {
      const page = await (await b.newContext({ viewport: { width, height }, deviceScaleFactor: 2, timezoneId: 'America/New_York' })).newPage();
      page.on('pageerror', e => console.log(name, String(e)));
      await page.clock.setFixedTime(new Date('2026-12-28T15:00:00Z'));
      await page.goto(`http://127.0.0.1:${srv.address().port}/`); await page.waitForFunction('window.LRFApp?.state.ready');
      const said = await page.evaluate(([sow, plant]) => {
        const dates = () => JSON.stringify(LRFApp.state.plan.plantings);
        LRFApp.updatePlanting('p0134', { date: plant, dtm: 70, timingMode: 'manual' }, 'x'); LRFApp.planSowings(['p0134'], sow);
        const before = dates(); LRFApp.setView('map'); LRFApp.select({ type: 'planting', id: 'p0134' });
        const x = LRFCardKit.read(LRFApp.state.plan.plantings.find(p => p.id === 'p0134'));
        return { sow: String(x.sow).slice(4, 15), first: String(x.r.first).slice(4, 15), light: LRFWinterLight.of(x), same: before === dates() };
      }, [sow, plant]);
      if (name === 'laptop') console.log(f, JSON.stringify(said));
      await page.waitForTimeout(1100); await page.screenshot({ path: `${out}/${name}-${f}-short.png` });
      await page.getByRole('button', { name: 'All details', exact: true }).click(); await page.waitForTimeout(700); await page.screenshot({ path: `${out}/${name}-${f}.png` });
      const cell = page.locator('.gc-light');
      if (await cell.count()) { await cell.click(); await page.waitForTimeout(300); await page.screenshot({ path: `${out}/${name}-${f}-why.png` }); }
      await page.close();
    }));
  }));
  await b.close(); srv.close();
})();

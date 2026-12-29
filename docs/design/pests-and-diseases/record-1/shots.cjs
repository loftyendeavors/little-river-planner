/* The stills. usage: node shots.cjs <the built app> <out> [name …]   SCALE=2 for the ones that are shown */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const [app, out, ...only] = process.argv.slice(2);
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.woff2': 'font/woff2', '.jpg': 'image/jpeg' };
const serve = http.createServer((q, r) => fs.readFile(path.join(path.resolve(app), decodeURIComponent(q.url.split('?')[0])), (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(q.url.split('?')[0])] || 'application/octet-stream' }); r.end(b); }));
const AT_ONCE = { harvest: 'pick', today: 'sow', bed: 'map' };
const PHONE = ['page', 'what', 'where', 'product', 'spray', 'release', 'look', 'found'], WIDE = ['wide', 'win'];
serve.listen(0, async () => {
  const b = await chromium.launch(); fs.mkdirSync(out, { recursive: true });
  await Promise.all([[390, 844, PHONE], [1707, 842, WIDE], [1280, 800, ['wide']], [390, 844, Object.keys(AT_ONCE)]].map(async ([w, tall, names]) => {
    const c = await b.newContext({ viewport: { width: w, height: tall }, deviceScaleFactor: +process.env.SCALE || 1, isMobile: w < 600, hasTouch: w < 600, timezoneId: 'America/New_York' }), p = await c.newPage();
    p.on('pageerror', e => console.log('ERROR', e.message)); await p.clock.install({ time: new Date('2027-06-28T13:40:00Z') });
    await p.route(u => u.hostname !== '127.0.0.1', r => r.abort());
    await p.goto(`http://127.0.0.1:${serve.address().port}/index.html`); await p.waitForFunction('window.LRFApp && LRFApp.state.engine && window.LRFParts'); await p.clock.runFor(1200);
    await p.evaluate(() => LRFSowView.openPage('climate')); await p.clock.runFor(800);
    await p.addStyleTag({ path: path.join(__dirname, 'draw.css') }); await p.addScriptTag({ path: path.join(__dirname, 'draw.js') });
    for (const n of names) {
      const name = w === 1280 ? 'laptop-1280' : n; if (only.length && !only.includes(name)) continue;
      if (AT_ONCE[n]) { await p.evaluate(v => v === 'sow' ? document.querySelector('#phoneBar [data-place="today"]').click() : LRFSowView.openPage(v), AT_ONCE[n]); await p.clock.runFor(900); }
      if (n === 'bed') { await p.getByText('North Field', { exact: true }).first().click(); await p.clock.runFor(900); await p.locator('.np-fm-row:visible').nth(5).click({ timeout: 5000 }); await p.clock.runFor(1200); }
      await p.evaluate(n => PEST[n](), n); await p.clock.runFor(400); await new Promise(r => setTimeout(r, 350));
      const bad = await p.evaluate(() => { const o = [], el = document.querySelector('.np-pest') || document.documentElement; if (el.scrollWidth > el.clientWidth) o.push('wide ' + el.scrollWidth);
        for (const x of document.querySelectorAll('.np-pest *, .np-pest-up *, .np-pest-win *')) { const cs = getComputedStyle(x), r = x.getBoundingClientRect(); if (!r.width || x.closest('svg')) continue; if (x.scrollWidth > x.clientWidth + 1 && cs.display !== 'inline' && !x.matches('input')) o.push('cut ' + x.className + ' ' + x.textContent.slice(0, 30)); if (innerWidth < 600 && x.matches('button') && (r.height < 47.5 || r.width < 47.5)) o.push('small ' + x.textContent.slice(0, 20) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)); } return [el.scrollHeight - el.clientHeight, ...new Set(o)]; });
      console.log(name, bad.join(' | ')); await p.screenshot({ path: path.join(out, name + '.png') });
    }
  }));
  await b.close(); serve.close();
});

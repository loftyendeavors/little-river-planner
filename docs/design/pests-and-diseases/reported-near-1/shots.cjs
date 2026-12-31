/* The stills. usage: node shots.cjs <a built app> <out>   SCALE=2 for the ones that are shown */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const [app, out] = process.argv.slice(2);
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.woff2': 'font/woff2', '.jpg': 'image/jpeg' };
const serve = http.createServer((q, r) => { const f = path.join(path.resolve(app), decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(b); }); });
const STATES = [['0-before', () => {}], ['1-write', () => NEAR.open()], ['2-which', () => NEAR.start()], ['3-form', () => { NEAR.pick(0); document.activeElement.blur(); }], ['4-page', () => NEAR.save()], ['5-sign', () => { document.querySelectorAll('.np-toast, .toast').forEach(x => x.remove()); NEAR.sign(); document.activeElement.blur(); }]];
serve.listen(0, async () => {
  const b = await chromium.launch(); fs.mkdirSync(out, { recursive: true });
  for (const [w, tall] of [[390, 844], [1440, 900]]) {
    const small = w < 600, c = await b.newContext({ viewport: { width: w, height: tall }, deviceScaleFactor: +process.env.SCALE || 1, isMobile: small, hasTouch: small, timezoneId: 'America/New_York' }), p = await c.newPage();
    p.on('pageerror', e => console.log('ERROR', e.message)); await p.clock.install({ time: new Date(`${process.env.DAY || '2027-08-23'}T12:05:00Z`) });
    await p.route(u => u.hostname !== '127.0.0.1', r => r.abort());
    await p.goto(`http://127.0.0.1:${serve.address().port}/index.html`); await p.waitForFunction('window.LRFApp && LRFApp.state.engine && window.LRFParts'); await p.clock.runFor(1500);
    await p.evaluate(() => { LRFApp.state.plan.settings.place = { lat: 41.65, lon: -70.28, name: 'Hyannis, MA' }; LRFSowView.openPage('pests'); }); await p.clock.runFor(800);
    await p.addScriptTag({ path: path.join(__dirname, 'draw.js') });
    for (const [name, run] of STATES) {
      await p.evaluate(run); await p.clock.runFor(400); await new Promise(r => setTimeout(r, 300));
      const bad = await p.evaluate(() => { const o = [], host = document.querySelector('dialog.np-pest-win[open]') || document.getElementById('pestsWrap'); if (host.scrollWidth > host.clientWidth) o.push('wide'); for (const x of host.querySelectorAll('*')) if (x.getBoundingClientRect().width && !x.closest('svg') && x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== 'inline') o.push('cut ' + x.textContent.slice(0, 40)); return [...new Set(o)]; });
      console.log(w, name, bad.join(' | ')); await p.screenshot({ path: path.join(out, `${w}-${name}.png`) });
    }
    await c.close();
  }
  await b.close(); serve.close();
});

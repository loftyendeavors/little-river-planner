/* The stills. usage: node shots.cjs <a built app, its data the plan to draw with> <out>   SCALE=2 for the ones that are shown */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const [app, out] = process.argv.slice(2);
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.woff2': 'font/woff2', '.jpg': 'image/jpeg' };
const serve = http.createServer((q, r) => fs.readFile(path.join(path.resolve(app), decodeURIComponent(q.url.split('?')[0])), (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(q.url.split('?')[0])] || 'application/octet-stream' }); r.end(b); }));
serve.listen(0, async () => {
  const b = await chromium.launch(); fs.mkdirSync(out, { recursive: true });
  for (const [w, tall] of [[390, 844], [1440, 900]]) {
    const c = await b.newContext({ viewport: { width: w, height: tall }, deviceScaleFactor: +process.env.SCALE || 1, isMobile: w < 600, hasTouch: w < 600, timezoneId: 'America/New_York' }), p = await c.newPage();
    p.on('pageerror', e => console.log('ERROR', e.message)); await p.clock.install({ time: new Date('2027-05-03T11:05:00Z') });
    await p.route(u => u.hostname !== '127.0.0.1', r => r.abort());
    await p.goto(`http://127.0.0.1:${serve.address().port}/index.html`); await p.waitForFunction('window.LRFApp && LRFApp.state.engine && window.LRFParts'); await p.clock.runFor(1500);
    await p.evaluate(() => LRFSowView.openPage('pests')); await p.clock.runFor(800);
    await p.addStyleTag({ path: path.join(__dirname, 'draw.css') }); await p.addScriptTag({ path: path.join(__dirname, '../../../../js/insectheat.js') }); await p.addScriptTag({ path: path.join(__dirname, 'draw.js') });
    if (w < 600) console.log((await p.evaluate(() => THREE.said())).join('\n'));
    for (const n of [1, 2, 3]) {
      await p.evaluate(n => THREE.draw(n), n); await p.clock.runFor(500); await new Promise(r => setTimeout(r, 300));
      const bad = await p.evaluate(() => { const o = [], host = document.getElementById('pestsWrap'); o.push(`under the fold ${host.scrollHeight - host.clientHeight}`); if (host.scrollWidth > host.clientWidth) o.push('wide'); for (const x of host.querySelectorAll('*')) { const r = x.getBoundingClientRect(); if (!r.width || x.closest('svg')) continue; if (x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== 'inline') o.push('cut ' + x.textContent.slice(0, 30)); if (innerWidth < 600 && x.matches('button') && Math.min(r.width, r.height) < 47.5) o.push('small ' + x.textContent.slice(0, 20)); if (x.matches('img') && !x.src) o.push('no photo'); } return o; });
      console.log(w, n, bad.join(' | '));
      await p.screenshot({ path: path.join(out, `${w}-${n}.png`) });
      if (w < 600) { await p.setViewportSize({ width: w, height: 1900 }); await p.clock.runFor(500); await p.screenshot({ path: path.join(out, `${w}-${n}-whole.png`) }); await p.setViewportSize({ width: w, height: tall }); await p.clock.runFor(500); }
    }
  }
  await b.close(); serve.close();
});

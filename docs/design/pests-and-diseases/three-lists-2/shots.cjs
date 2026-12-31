/* The stills. usage: node shots.cjs <a built app, its data the plan to draw with> <out>   SCALE=2 for the ones that are shown */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const [app, out] = process.argv.slice(2), heat = process.env.HEAT || path.join(__dirname, '../../../../js/insectheat.js');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.woff2': 'font/woff2', '.jpg': 'image/jpeg' };
const serve = http.createServer((q, r) => fs.readFile(path.join(path.resolve(app), decodeURIComponent(q.url.split('?')[0])), (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(q.url.split('?')[0])] || 'application/octet-stream' }); r.end(b); }));
const pic = 'data:image/webp;base64,' + fs.readFileSync(path.join(__dirname, '../../../../pictures/find-o-leafminer.webp')).toString('base64');
const STATES = [['page', '2027-05-03', () => THREE.draw()], ['photo', '2027-05-03', () => { THREE.open('miner'); document.activeElement.blur(); }], ['after', '2027-05-03', () => { document.querySelector('dialog.np-pest-win')?.remove(); THREE.press('cover', 'done'); THREE.press('miner', 'none'); THREE.press('mold', 'none'); }], ['quiet', '2027-03-01', () => { THREE.quiet(true); THREE.draw(); }]];
serve.listen(0, async () => {
  const b = await chromium.launch(); fs.mkdirSync(out, { recursive: true });
  for (const [w, tall] of (process.env.W ? process.env.W.split(',').map(w => [+w, { 360: 780, 390: 844, 1280: 800, 1440: 900 }[w]]) : [[360, 780], [390, 844], [1280, 800], [1440, 900]])) for (const date of ['2027-05-03', '2027-03-01']) {
    const small = w < 600, c = await b.newContext({ viewport: { width: w, height: tall }, deviceScaleFactor: +process.env.SCALE || 1, isMobile: small, hasTouch: small, timezoneId: 'America/New_York' }), p = await c.newPage();
    p.on('pageerror', e => console.log('ERROR', e.message)); await p.clock.install({ time: new Date(`${date}T12:05:00Z`) });
    await p.route(u => u.hostname !== '127.0.0.1', r => r.abort());
    await p.goto(`http://127.0.0.1:${serve.address().port}/index.html`); await p.waitForFunction('window.LRFApp && LRFApp.state.engine && window.LRFParts'); await p.clock.runFor(1500);
    await p.evaluate(() => LRFSowView.openPage('pests')); await p.clock.runFor(800);
    await p.evaluate(x => { window.THREE_PIC = x; }, pic);
    await p.addStyleTag({ path: path.join(__dirname, 'draw.css') }); await p.addScriptTag({ path: heat }); await p.addScriptTag({ path: path.join(__dirname, 'draw.js') });
    if (date === '2027-05-03') await p.evaluate(() => THREE.example());
    for (const [name, on, run] of STATES.filter(x => x[1] === date)) {
      await p.evaluate(run); await p.clock.runFor(500); await new Promise(r => setTimeout(r, 300));
      const bad = await p.evaluate(() => {
        const o = [], host = document.querySelector('dialog.np-pest-win[open]') || document.getElementById('pestsWrap');
        o.push(`below ${host.scrollHeight - host.clientHeight}`); if (host.scrollWidth > host.clientWidth) o.push('wide');
        for (const x of host.querySelectorAll('*')) { const r = x.getBoundingClientRect(); if (!r.width || x.closest('svg')) continue; if (x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== 'inline') o.push('cut ' + x.textContent.slice(0, 30)); if (innerWidth < 600 && x.matches('button') && Math.min(r.width, r.height) < 47.5) o.push('small ' + x.textContent.slice(0, 20)); if (x.matches('img') && (!x.getAttribute('src') || !x.naturalWidth)) o.push('no photo'); if (parseFloat(getComputedStyle(x).fontSize) < 13) o.push('tiny ' + x.textContent.slice(0, 20)); }
        return [...new Set(o)];
      });
      console.log(w, name, bad.join(' | '));
      await p.screenshot({ path: path.join(out, `${w}-${name}.png`) });
      if (name !== 'photo') { await p.setViewportSize({ width: w, height: 2600 }); await p.clock.runFor(500); await p.screenshot({ path: path.join(out, `${w}-${name}-whole.png`) }); await p.setViewportSize({ width: w, height: tall }); await p.clock.runFor(500); await p.evaluate(run); }
    }
    await c.close();
  }
  await b.close(); serve.close();
});

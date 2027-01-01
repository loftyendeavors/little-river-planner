/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The stills: the pages laid over the running planner. APP=<app folder made by tests/setup.sh> DATA=<data.js, kept outside the repository> node shots.cjs <out> [folder of crop photos] */
const http = require('http'), fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const APP = process.env.APP, [out, photos] = process.argv.slice(2), scale = +(process.env.SCALE || 2), only = process.env.ONLY;
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const SHOTS = [['years', { page: 'years' }], ['1', {}], ['2', { at: 1 }], ['2-keep', { at: 1, front: 'stay' }], ['3', { at: 2 }], ['done', { page: 'done' }], ['years-after', { page: 'years-after' }], ['look-back', { page: 'strip' }]];
const server = http.createServer((q, a) => {
  const u = decodeURIComponent(q.url.split('?')[0]), f = u.endsWith('/data.js') && u.startsWith('/ny/') ? process.env.DATA : u.startsWith('/ny/') ? path.join(__dirname, '..', u.slice(4)) : u.startsWith('/ph/') ? path.join(photos || '.', u.slice(4)) : path.join(APP, u === '/' ? 'index.html' : u);
  fs.readFile(f, (e, b) => { a.writeHead(e ? 404 : 200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); a.end(e ? '' : b); });
}).listen(0, '127.0.0.1', async () => {
  const url = `http://127.0.0.1:${server.address().port}/`, b = await chromium.launch();
  await Promise.all([[1440, 900, 'computer'], [390, 844, 'phone']].map(async ([width, height, on]) => {
    const p = await b.newPage({ viewport: { width, height }, deviceScaleFactor: scale, isMobile: on === 'phone', hasTouch: on === 'phone' });
    p.on('pageerror', e => console.log('page error', e.message));
    await p.goto(url); await p.waitForFunction('window.LRFApp && LRFApp.state.ready');
    await p.evaluate(ph => { LRFApp.setView('farm'); window.NYPhotos = ph; }, photos ? '/ph/' : '');
    await p.addStyleTag({ url: '/ny/round-2/page.css' }); await p.addScriptTag({ url: '/ny/round-1/data.js' }); await p.addScriptTag({ url: '/ny/round-2/page.js' });
    for (const [name, opts] of SHOTS.filter(s => !only || s[0] === only)) {
      if (opts.page === 'strip') {   // the page is taken 64 shorter, and stands under the strip
        await p.setViewportSize({ width, height: height - 64 });
        await p.evaluate(() => { document.querySelectorAll('.ny2').forEach(e => e.remove()); LRFApp.setView('map'); NYPage.show({ page: 'strip' }); document.querySelector('.ny2-strip').remove(); });
        await p.waitForTimeout(900);
        const under = (await p.screenshot()).toString('base64');
        await p.setViewportSize({ width, height });
        await p.evaluate(src => { const i = new Image(); i.src = src; i.className = 'ny2-under'; document.body.append(i); }, `data:image/png;base64,${under}`);
      }
      console.log(on, name, JSON.stringify(await p.evaluate(o => { LRFApp.setView(o.page === 'strip' ? 'map' : 'farm'); return NYPage.show(o); }, opts)));
      await p.waitForTimeout(500);
      // what is cut off or runs over its neighbor
      const cut = await p.evaluate(() => [...document.querySelectorAll('.ny2 b, .ny2 small, .ny2 .np-fp-n, .ny2 h1, .ny2 h2, .ny2-strip *')].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => e.textContent.slice(0, 40)));
      if (cut.length) console.log('  cut:', cut.join(' | '));
      await p.screenshot({ path: path.join(out, `${name}-${on}.png`) });
    }
  }));
  await b.close(); server.close();
});

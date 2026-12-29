// The stills and the checks of this round.   node shots.cjs <out folder> [width] [height] [scale]
const { chromium } = require('playwright'), path = require('path'), { pathToFileURL } = require('url');
const [out, W = 390, H = 844, SCALE = 1] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch(), faults = [];
  await Promise.all(['pick', 'said', 'pad', 'short', 'beds', 'guess', 'job', 'list', 'nosignal', 'end'].map(async name => {
    const c = await b.newContext({ viewport: { width: +W, height: +H }, deviceScaleFactor: +SCALE, isMobile: true, hasTouch: true, reducedMotion: 'reduce' }), p = await c.newPage();
    p.on('pageerror', e => faults.push(`${name}: ${e.message}`));
    await p.goto(pathToFileURL(path.join(__dirname, 'sun.html')).href + '#' + name); await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: path.join(out, `${name}-${W}.png`) });
    for (const f of await p.evaluate(() => {
      const said = [], app = document.querySelector('.app'); if (app.scrollHeight > innerHeight + 1) said.push(`page is ${app.scrollHeight} high`); if (document.documentElement.scrollWidth > innerWidth) said.push('too wide');
      for (const e of document.querySelectorAll('.app *')) { if (e.closest('svg') || !e.checkVisibility({ visibilityProperty: true })) continue; const r = e.getBoundingClientRect(), t = e.textContent.slice(0, 24);
        if (!e.matches('.beds i') && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline') said.push(`cut: ${e.className} ${t}`);
        if (r.right > innerWidth + 1) said.push(`out at the side: ${t}`);
        if (e.matches('button') && e.textContent + e.innerHTML && (r.width < 55.5 || r.height < 55.5)) said.push(`small key ${Math.round(r.width)}x${Math.round(r.height)} ${t}`);
        if (parseFloat(getComputedStyle(e).fontSize) < 20) said.push(`small letters ${t}`); }
      const parts = [...document.querySelectorAll('.band, .amount, .plain, .beds, h1, h2, .second button, .slab, .typed, .pad button')].filter(e => e.checkVisibility({ visibilityProperty: true })), box = parts.map(e => e.getBoundingClientRect());
      parts.forEach((e, i) => parts.forEach((f, k) => { const a = box[i], c = box[k]; if (k > i && !e.contains(f) && a.bottom > c.top + 1 && c.bottom > a.top + 1 && a.right > c.left + 1 && c.right > a.left + 1) said.push(`over each other: ${e.textContent.slice(0, 16)} / ${f.textContent.slice(0, 16)}`); }));
      return said; })) faults.push(`${name}: ${f}`);
    await c.close();
  }));
  await b.close(); console.log(`${W}x${H}:`, faults.length ? [...new Set(faults)].join('\n') : 'no faults');
})();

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
        if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline') said.push(`cut: ${e.className} ${t}`);
        if (r.right > innerWidth + 1) said.push(`out at the side: ${t}`);
        if (e.matches('button') && e.textContent + e.innerHTML && (r.width < 55.5 || r.height < 55.5)) said.push(`small key ${Math.round(r.width)}x${Math.round(r.height)} ${t}`);
        if (parseFloat(getComputedStyle(e).fontSize) < 20) said.push(`small letters ${t}`); }
      const parts = [...document.querySelectorAll('.band, .amount, .plain, h1, h2, .second button, .slab, .typed, .pad button')].filter(e => e.checkVisibility({ visibilityProperty: true })), box = parts.map(e => e.getBoundingClientRect());
      parts.forEach((e, i) => parts.forEach((f, k) => { const a = box[i], c = box[k]; if (k > i && !e.contains(f) && a.bottom > c.top + 1 && c.bottom > a.top + 1 && a.right > c.left + 1 && c.right > a.left + 1) said.push(`over each other: ${e.textContent.slice(0, 16)} / ${f.textContent.slice(0, 16)}`); }));
      return said; })) faults.push(`${name}: ${f}`);
    await c.close();
  }));
  // every crop and job of the day, for a long name or a large amount that no still shows
  const c = await b.newContext({ viewport: { width: +W, height: +H }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' }), p = await c.newPage(); await p.goto(pathToFileURL(path.join(__dirname, 'sun.html')).href); await p.evaluate(() => document.fonts.ready);
  for (const f of await p.evaluate(() => {
    const said = [], $ = q => document.querySelector(q), list = () => $('.band button').click(), hit = (a, b) => a && b && a.right > b.left - 7 && b.right > a.left - 7 && a.bottom > b.top && b.bottom > a.top, box = q => $(q)?.getBoundingClientRect();
    list(); for (const tab of [0, 1]) { document.querySelectorAll('.tabs button')[tab].click(); const n = document.querySelectorAll('.list button').length;
      for (let i = 0; i < n; i++) { document.querySelectorAll('.list button')[i].click(); const t = $('h1').textContent + ' ' + ($('.amount, .plain')?.textContent || '');
        if (hit(box('.amount span'), box('.amount em')) || box('.amount, .plain').top < box('h2').bottom + 4 || [...document.querySelectorAll('.job *')].some(e => !e.closest('svg') && e.getBoundingClientRect().right > innerWidth - 15)) said.push(`doesn't fit: ${t}`); list(); } }
    return said; })) faults.push(f);
  await b.close(); console.log(`${W}x${H}:`, faults.length ? [...new Set(faults)].join('\n') : 'no faults');
})();

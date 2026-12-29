// The way in, laid over the planner's own Today and Harvest on the practice week.   node entry.cjs <out folder> <address of the app folder> [scale]
const { chromium } = require('playwright'), path = require('path');
const [out, url, SCALE = 1] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: +SCALE, isMobile: true, hasTouch: true, serviceWorkers: 'block', reducedMotion: 'reduce' }), p = await c.newPage();
  const ready = () => p.waitForFunction('window.LRFApp && LRFApp.state.ready', null, { timeout: 15000 });
  await p.goto(url + '/index.html', { waitUntil: 'commit' }); await ready(); await p.waitForTimeout(500);
  await p.goto(url + '/index.html?practice=july', { waitUntil: 'commit' }); await p.waitForTimeout(2500); await ready(); await p.waitForTimeout(700);
  await p.addStyleTag({ content: `.sun-in { display: flex; align-items: center; gap: 12px; width: 100%; height: 56px; padding: 0 16px; border: 0; border-radius: 12px; background: #0a2b36; color: #fcfdfa; font: 600 20px/24px var(--np-face); text-align: left; } .sun-in svg { width: 28px; height: 28px; fill: none; stroke: currentColor; stroke-width: 2.4; stroke-linecap: round; } .sun-in span { margin-left: auto; font-size: 15px; line-height: 20px; } .copy-band { display: none !important; }` });
  const lay = (before, words) => p.evaluate(([before, words]) => {
    const at = document.querySelector(before); if (!at) return `no ${before}`;
    const k = document.createElement('button'); k.className = 'sun-in';
    k.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4"/></svg>Outdoors<span></span>'; k.lastChild.textContent = words; at.before(k); return 'laid';
  }, [before, words]);
  await p.evaluate(() => { for (const e of document.querySelectorAll('body *')) if (e.children.length < 4 && /^Practice, Monday/.test(e.textContent.trim())) { (e.closest('[class*="bar"], header, aside') || e.parentElement).style.display = 'none'; break; } });
  await p.screenshot({ path: path.join(out, 'today-now.png') });
  console.log(await lay('.np-today[data-phone] > .np-week + *', '33 to pick, 5 jobs')); await p.waitForTimeout(200); await p.screenshot({ path: path.join(out, 'today.png') });
  await p.evaluate(() => LRFSowView.openPage('pick')); await p.waitForTimeout(1000); await p.screenshot({ path: path.join(out, 'harvest-now.png') });
  console.log(await lay('.np-harvest > .np-hv-list', '33 to pick')); await p.addStyleTag({ content: '.np-harvest > .sun-in { flex: none; margin-bottom: 12px; }' }); await p.waitForTimeout(200); await p.screenshot({ path: path.join(out, 'harvest.png') });
  await b.close();
})();

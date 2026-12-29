const { chromium } = require('playwright');
const path = require('path');
exports.run = async (name, opts, fn) => {
  const { w = 1707, h = 842, scale = 1, day = '2027-06-25', at = '09:40', lay = [] } = opts;
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale, hasTouch: w < 700, isMobile: w < 700, timezoneId: 'America/New_York', reducedMotion: 'reduce', bypassCSP: true });
  const p = await c.newPage();
  p.on('pageerror', e => console.log('PAGEERROR', e.message));
  if (opts.init) await p.addInitScript(opts.init);
  if (opts.plan) await c.route(/data\/plan\.json/, r => r.fulfill({ path: path.join(__dirname, opts.plan), contentType: 'application/json' }));
  await p.clock.setFixedTime(`${day}T${at}:00-04:00`);
  await p.goto(`${opts.url || 'http://localhost:8101'}/index.html`);
  await p.waitForFunction('window.LRFApp && LRFApp.state.ready', null, { timeout: 30000 });
  await p.waitForTimeout(700);
  const load = async f => f.endsWith('.css') ? p.addStyleTag({ path: path.join(__dirname, f) }) : p.addScriptTag({ path: path.join(__dirname, f) });
  for (const f of lay) await load(f);
  const shot = async (n, clip) => { await p.waitForTimeout(400); await p.evaluate(() => { const t = document.getElementById('toast'); if (t) t.style.display = 'none'; }); await p.screenshot({ path: path.join(__dirname, 'out', n + '.png'), ...(clip ? { clip } : {}) }); };
  try { await fn({ p, shot, load, c }); } catch (e) { console.log('ERR', e.message); await shot(name + '-err'); }
  await b.close();
};

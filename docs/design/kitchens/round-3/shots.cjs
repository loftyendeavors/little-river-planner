/* The stills. usage: node shots.cjs <the built app, its photos put in by photos.py> <out> [name …] */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const [app, out, ...only] = process.argv.slice(2), T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const serve = http.createServer((q, r) => fs.readFile(path.join(path.resolve(app), decodeURIComponent(q.url.split('?')[0])), (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(q.url.split('?')[0])] || 'application/octet-stream' }); r.end(b); }));
async function open(b, w, tall, scale = 1, where = false) {
  const c = await b.newContext({ viewport: { width: w, height: tall }, deviceScaleFactor: scale, isMobile: w < 600, hasTouch: w < 600, timezoneId: 'America/New_York' }), p = await c.newPage();
  p.on('pageerror', e => console.log('ERROR', e.message)); await p.clock.install({ time: new Date('2027-01-12T15:00:00Z') });
  await p.route(u => u.hostname !== '127.0.0.1', r => r.abort());
  await p.goto(`http://127.0.0.1:${serve.address().port}/index.html`); await p.waitForFunction('window.LRFApp && LRFApp.state.engine && window.LRFParts');
  await p.evaluate(w => w < 600 ? LRFSowView.openPage('harvest') : LRFApp.setView('harvest'), w); await p.clock.runFor(1500);
  await p.addStyleTag({ path: path.join(__dirname, 'draw.css') }); await p.addScriptTag({ path: path.join(__dirname, where ? '../round-1/where.js' : 'draw.js') }); await p.clock.runFor(800);
  p.go = async f => { await p.evaluate(f); await p.clock.runFor(600); };
  return p;
}
const press = hook => `document.querySelector('.np-kit [data-hook="${hook}"]').click()`;
const SEES = `const d = KIT; d.at='guest'; d.view='sees'; d.step=document.body.classList.contains('phone')?'kitchen':''; kitDraw(); d.draft.share=30; d.draft.hidden.add('radish'); d.draft.of='tomato_cherry'; d.draft.hidden.add(LRFApp.state.engine.varietiesOf('tomato_cherry')[1].id); kitDraw()`;
const ANSWERS = [press('yes'), press('hold'), press('yes'), press('yes')];
const ALL = press('all');
const SHOTS = {
  'computer-all': [1707, 842, [ALL]], 'phone-all': [390, 844, [`KIT.step='kitchen';kitDraw()`, ALL]],
  'computer-asked': [1707, 842, []], 'computer-answer': [1707, 842, ANSWERS], 'computer-sees': [1707, 842, [SEES]], 'computer-guest': [1707, 842, [`KIT.at='guest';KIT.open=0;kitDraw()`]],
  'week-pressed': [1707, 842, [`document.querySelectorAll('.kit-big button')[3].click()`]], 'phone-tomato': [390, 844, [`KIT.step='kitchen';KIT.open=1;kitDraw()`]], 'laptop-1280': [1280, 800, []], 'phone-list': [390, 844, []], 'phone-asked': [390, 844, [`KIT.step='kitchen';kitDraw()`]], 'phone-tell': [390, 844, [`KIT.step='kitchen';kitDraw()`, ...ANSWERS, `KIT.step='tell';kitDraw()`]], 'phone-sees': [390, 844, [SEES]], 'phone-save': [390, 844, [SEES, `KIT.step='save';kitDraw()`]], 'phone-link': [390, 844, [`KIT.at='harbor';KIT.view='sees';KIT.step='kitchen';kitDraw()`]], 'computer-link': [1707, 842, [`KIT.at='harbor';KIT.view='sees';kitDraw()`]], 'computer-new': [1707, 842, [`KIT.at='ferry';KIT.view='sees';kitDraw()`]] };
Object.assign(SHOTS, {
  'where-forecast': [1707, 842, ['kitMark()']], 'where-ends': [1707, 842, ['LRFLooseEnds.open(LRFPanels.looseEnds(), document.getElementById("settleBadge"))']],
  'where-farm': [1707, 842, ["LRFApp.setView('farm')", 'kitPhone()']] });
module.exports = { open, serve, chromium };
if (require.main === module) serve.listen(0, async () => {
  const b = await chromium.launch(); fs.mkdirSync(out, { recursive: true });
  await Promise.all(Object.entries(SHOTS).filter(([n]) => !only.length || only.includes(n)).map(async ([n, [w, tall, steps]]) => {
    const p = await open(b, w, tall, +process.env.SCALE || 1, n.startsWith('where')); for (const s of steps) await p.go(s);
    await new Promise(r => setTimeout(r, 500)); await p.clock.runFor(500);
    const wide = await p.evaluate(() => { const v = document.querySelector('.kit-host') || document.documentElement; return [v.scrollWidth, v.clientWidth, v.scrollHeight]; });
    await p.screenshot({ path: path.join(out, n + '.png') }); console.log(n, wide.join(' '));
  }));
  await b.close(); serve.close();
});

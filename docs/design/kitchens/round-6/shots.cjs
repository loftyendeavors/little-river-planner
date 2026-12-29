/* The stills. usage: node shots.cjs <the built app, its photos put in by photos.py> <out> [name …] */
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
const [app, out, ...only] = process.argv.slice(2), T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const serve = http.createServer((q, r) => fs.readFile(path.join(path.resolve(app), decodeURIComponent(q.url.split('?')[0])), (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(q.url.split('?')[0])] || 'application/octet-stream' }); r.end(b); }));
async function open(b, w, tall, scale = 1) {
  const c = await b.newContext({ viewport: { width: w, height: tall }, deviceScaleFactor: scale, isMobile: w < 600, hasTouch: w < 600, timezoneId: 'America/New_York' }), p = await c.newPage();
  p.on('pageerror', e => console.log('ERROR', e.message)); await p.clock.install({ time: new Date('2027-01-12T15:00:00Z') });
  await p.route(u => u.hostname !== '127.0.0.1', r => r.abort());
  await p.goto(`http://127.0.0.1:${serve.address().port}/index.html`); await p.waitForFunction('window.LRFApp && LRFApp.state.engine && window.LRFParts');
  await p.evaluate(w => w < 600 ? LRFSowView.openPage('harvest') : LRFApp.setView('harvest'), w); await p.clock.runFor(1500);
  await p.addStyleTag({ path: path.join(__dirname, 'draw.css') }); await p.addScriptTag({ path: path.join(__dirname, 'draw.js') }); await p.clock.runFor(800);
  p.go = async f => { await p.evaluate(f); await p.clock.runFor(600); };
  return p;
}
const answer = "const m=KIT.kitchens[0].asks;for(const a of m)a.answer=a.crop?a.crop==='beet'?'hold':'yes':'no';", H = (n, w, tall, js) => [n, [w, tall, [js + 'kitDraw()']]];
const SHOTS = Object.fromEntries([H("phone-foot", 390, 844, "document.querySelector(\".kit-host\").scrollTop=700;"), H('board', 1707, 842, ''), H('open', 1707, 842, "KIT.at='marsh';KIT.open=3;"), H('answered', 1707, 842, answer + "KIT.telling='marsh';"), H('open-low', 1707, 842, "KIT.at='dune';KIT.open=1;"), H('laptop-1280', 1280, 800, ''), H('phone', 390, 844, ''), H('phone-open', 390, 844, "KIT.at='marsh';KIT.open=3;"), H('phone-tell', 390, 844, answer + "KIT.telling='marsh';")]);
module.exports = { open, serve, chromium };
if (require.main === module) serve.listen(0, async () => {
  const b = await chromium.launch(); fs.mkdirSync(out, { recursive: true });
  await Promise.all(Object.entries(SHOTS).filter(([n]) => !only.length || only.includes(n)).map(async ([n, [w, tall, steps]]) => {
    const p = await open(b, w, tall, +process.env.SCALE || 1); for (const s of steps) await p.go(s);
    await new Promise(r => setTimeout(r, 500)); await p.clock.runFor(500);
    const wide = await p.evaluate(() => { const v = document.querySelector('.kit-host') || document.documentElement; return [v.scrollWidth, v.clientWidth, v.scrollHeight]; });
    await p.screenshot({ path: path.join(out, n + '.png') }); console.log(n, wide.join(' '));
  }));
  await b.close(); serve.close();
});

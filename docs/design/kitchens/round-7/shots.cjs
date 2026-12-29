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
  for (const at of ['../round-6', '.']) { await p.addStyleTag({ path: path.join(__dirname, at, 'draw.css') }); await p.addScriptTag({ path: path.join(__dirname, at, 'draw.js') }); } await p.clock.runFor(800);
  p.go = async f => { await p.evaluate(f); await p.clock.runFor(600); };
  return p;
}
const G = "KIT.go('guest');const I=KIT.inside;", TURN = G + "Object.assign(I.draft,{share:40,kinds:['veg','micro','flower'],hidden:['radish',LRFApp.state.engine.varietiesOf('tomato_cherry')[0].id]});";
const H = (n, w, tall, js) => [n, [w, tall, [js + 'kitDraw()']]];
const SHOTS = Object.fromEntries([H('page', 1707, 842, G), H('crop', 1707, 842, G + "I.open='tomato_cherry';"), H('changes', 1707, 842, TURN + "I.pop='told';"), H('link', 1707, 842, G + "I.pop='share';"), H('planning', 1707, 842, "KIT.go('marsh');"), H('new', 1707, 842, "KIT.fresh=true;KIT.inside.name='Tide Room';"), H('laptop-1280', 1280, 800, G),
  H('phone', 390, 844, G), H('phone-link', 390, 844, G + "I.pop='share';"), H('phone-crops', 390, 844, G + "document.querySelector('.kit-host').scrollTop=520;"), H('phone-notes', 390, 844, G + "I.tab='notes';")]);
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

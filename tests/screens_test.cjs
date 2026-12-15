'use strict';
// Screens (#430), without a browser: offline escaping and map MIME type (tools/build_offline.cjs),
// SW updateViaCache and throttled install (tools/build_site.cjs), and thumbnail validation + no-referrer (js/thumbs.js).
// usage: node screens_test.cjs <repo-dir> <fontsource-dir>
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const [REPO, FONTS] = process.argv.slice(2);
const results = [], fail = [];
let finished = false, stopped = '';
process.on('uncaughtException', e => { stopped = String(e && e.stack || e).split('\n').slice(0, 3).join(' | '); process.exit(1); });
process.on('exit', () => {
  if (!finished) { results.push(`FAIL (stopped early) ${stopped}`); fail.push('(stopped early)'); }
  console.log(results.join('\n'));
  console.log(JSON.stringify({ passed: results.length - fail.length, of: results.length, failed: fail }));
});
const check = (name, ok, detail) => {
  results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || detail === undefined ? '' : ' ' + JSON.stringify(detail).slice(0, 600)}`);
  if (!ok) { fail.push(name); process.exitCode = 1; }
};

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lrf-screens-'));
try {
  // ── 1. tools/build_offline.cjs: escapes <!-- inside script blocks and detects PNG map MIME ──
  const app = path.join(tmp, 'app');
  execFileSync('node', [path.join(REPO, 'tools/app_folder.cjs'), REPO, app], { encoding: 'utf8' });
  if (!fs.existsSync(path.join(app, 'js/built.js'))) fs.writeFileSync(path.join(app, 'js/built.js'), '/* built.js */\n');
  fs.mkdirSync(path.join(app, 'data'), { recursive: true });
  const trap = 'Bed <!-- comment --> and </script> tag';
  const png1x1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  fs.writeFileSync(path.join(app, 'data/farm-map.png'), png1x1);
  fs.writeFileSync(path.join(app, 'data/plan-info.json'), JSON.stringify({ mapImage: { src: 'data/farm-map.png' } }));
  fs.writeFileSync(path.join(app, 'data/plan.json'), JSON.stringify({ settings: { year: 2027, note: trap }, plantings: [] }));
  const offlineOut = path.join(tmp, 'offline.html');
  execFileSync('node', [path.join(REPO, 'tools/build_offline.cjs'), app, FONTS, offlineOut, 'test-label'], { encoding: 'utf8' });
  const offHtml = fs.readFileSync(offlineOut, 'utf8');
  const scriptBodies = [...offHtml.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  const rawComment = scriptBodies.some(s => /[^\\]<!--/.test(' ' + s));
  const bundledScript = scriptBodies.find(s => s.includes('window.LRF_BUNDLED ='));
  const sb = { window: {} };
  if (bundledScript) vm.runInNewContext(bundledScript, sb);
  const restored = sb.window && sb.window.LRF_BUNDLED;
  check('build_offline escapes <!-- inside scripts and preserves data on parse',
    !rawComment && !!restored && restored.plan.settings.note === trap,
    { rawComment, note: restored && restored.plan && restored.plan.settings && restored.plan.settings.note });
  check('build_offline uses PNG data URI when mapImage ends in .png',
    !!restored && String(restored.info.mapImage.src).startsWith('data:image/png;base64,'),
    restored && restored.info && restored.info.mapImage && String(restored.info.mapImage.src).slice(0, 40));

  // ── 2. tools/build_site.cjs: updateViaCache: none and bounded sw.js install fetches ──
  const site = path.join(tmp, 'site');
  fs.mkdirSync(path.join(site, 'icons'), { recursive: true });
  for (const icon of ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png']) fs.writeFileSync(path.join(site, 'icons', icon), png1x1);
  execFileSync('node', [path.join(REPO, 'tools/build_site.cjs'), app, FONTS, site, 'test-site'], { encoding: 'utf8' });
  const pwaCode = fs.readFileSync(path.join(site, 'js/pwa.js'), 'utf8');
  const swCode = fs.readFileSync(path.join(site, 'sw.js'), 'utf8');
  check('build_site writes pwa.js registering sw.js with updateViaCache none',
    pwaCode.includes("navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' })"),
    pwaCode.slice(-220));
  const runSw = async () => {
    const handlers = {};
    let inFlight = 0, peak = 0;
    const put = [];
    class Req { constructor(u, opts) { this.url = u; this.opts = opts; } }
    const ctx = {
      location: { origin: 'https://example.com' },
      Request: Req,
      Response: { error: () => ({ ok: false, status: 500 }) },
      caches: {
        open: async name => ({ cacheName: name, put: async (req) => { put.push(req.url); } }),
        keys: async () => [],
        delete: async () => true,
        match: async () => null
      },
      fetch: () => new Promise(resolve => {
        inFlight++;
        if (inFlight > peak) peak = inFlight;
        setTimeout(() => { inFlight--; resolve({ ok: true, status: 200 }); }, 5);
      }),
      self: {
        addEventListener: (ev, fn) => { handlers[ev] = fn; },
        skipWaiting: async () => {},
        clients: { claim: async () => {} }
      }
    };
    vm.runInNewContext(swCode, ctx);
    let p = null;
    handlers.install({ waitUntil: x => { p = x; } });
    await p;
    const filesLen = vm.runInNewContext('FILES.length', ctx);
    return { peak, cached: put.length, filesLen };
  };
  // Use synchronous top-level wait via atomics-free async completion before exit: run test in sub-function? Wait —
  // process.on('exit') runs after async event loop drains! We can run async verification and set finished = true there.
  // Wrap remaining tests in an async IIFE below!
  const goodJpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
  const goodPng = 'data:image/png;base64,iVBORw0KGgo=';
  const goodWebp = 'data:image/webp;base64,UklGRh4AAABXRUJQ';
  const makeNode = (tag, props, kids) => {
    const children = [];
    const node = {
      tag,
      props: props || {},
      children,
      classList: { add: () => {} },
      setAttribute: (k, v) => { node.props[k] = v; },
      append: (...xs) => { for (const x of xs) if (x) children.push(x); },
      replaceChildren: (...xs) => { children.length = 0; node.append(...xs); },
      querySelectorAll: sel => children.filter(c => c && c.tag === sel)
    };
    for (const k of kids) if (k) node.append(k);
    return node;
  };
  const uiH = (sel, ...rest) => {
    const props = rest[0] && typeof rest[0] === 'object' && !rest[0].tag ? rest.shift() : {};
    return makeNode(sel.split('.')[0], props, rest.flat());
  };
  const win = { LRFUI: { h: uiH } };
  win.window = win;
  vm.runInNewContext(fs.readFileSync(path.join(REPO, 'js/thumbs.js'), 'utf8'), win);
  const T = win.LRFThumbs;
  const dirty = Object.assign(Object.create(null), {
    ok1: goodJpeg,
    ok2: goodPng,
    ok3: goodWebp,
    badJs: 'javascript:alert(1)',
    badHttp: 'https://example.com/a.jpg',
    badSvg: 'data:image/svg+xml;base64,PHN2Zz4=',
    badHtml: 'data:text/html;base64,PGI+hi',
    ['__proto__']: goodJpeg
  });
  T.set(dirty);
  T.put('badPut', 'javascript:alert(2)');
  T.putAll({ badPutAll: 'https://evil.example/x.png' });
  const elStored = T.el({ varietyId: 'ok1', label: 'A' });
  const imgStored = elStored.children[0];
  check('LRFThumbs validates data URLs and drops unsafe keys on set/put/putAll',
    T.count() === 3 && T.get('ok1') === goodJpeg && !T.get('badJs') && !T.get('badSvg') && !T.get('badHtml') && !T.get('badPut') && !T.get('badPutAll'),
    { count: T.count(), keys: Object.keys(T.all()) });
  check('LRFThumbs sets referrerPolicy no-referrer on stored thumbnails',
    !!imgStored && imgStored.tag === 'img' && imgStored.props.src === goodJpeg && imgStored.props.referrerPolicy === 'no-referrer',
    imgStored && imgStored.props);

  runSw().then(swRes => {
    check('sw.js throttles install fetches (peak <= 6) and caches every file',
      swRes.peak >= 1 && swRes.peak <= 6 && swRes.cached === swRes.filesLen && swRes.filesLen > 10,
      swRes);
    finished = true;
  }).catch(err => {
    stopped = String(err && err.stack || err);
    process.exitCode = 1;
  }).finally(() => {
    fs.rmSync(tmp, { recursive: true, force: true });
  });
} catch (err) {
  fs.rmSync(tmp, { recursive: true, force: true });
  throw err;
}

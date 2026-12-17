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
  const crypto = require('node:crypto');
  const app2 = path.join(tmp, 'app2');
  fs.cpSync(app, app2, { recursive: true });
  fs.writeFileSync(path.join(app2, 'js/ui.js'), fs.readFileSync(path.join(app2, 'js/ui.js'), 'utf8') + '\n/* build 2 */\n');
  fs.writeFileSync(path.join(app2, 'js/built.js'), fs.readFileSync(path.join(app2, 'js/built.js'), 'utf8') + '\n/* build 2 */\n');
  const site2 = path.join(tmp, 'site2');
  fs.mkdirSync(path.join(site2, 'icons'), { recursive: true });
  for (const icon of ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png']) fs.writeFileSync(path.join(site2, 'icons', icon), png1x1);
  execFileSync('node', [path.join(REPO, 'tools/build_site.cjs'), app2, FONTS, site2, 'test-site-2'], { encoding: 'utf8' });
  const swCode2 = fs.readFileSync(path.join(site2, 'sw.js'), 'utf8');

  const makeResp = (buf, opts = {}) => {
    const bytes = Buffer.isBuffer(buf) ? buf : Buffer.from(buf);
    const status = opts.status ?? 200;
    const ok = opts.ok ?? (status >= 200 && status < 300);
    const type = opts.type ?? 'basic';
    const redirected = !!opts.redirected;
    const mk = () => ({
      ok,
      status,
      type,
      redirected,
      body: { cancel: async () => {} },
      clone: () => mk(),
      arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      _bytes: bytes
    });
    return mk();
  };

  const makeStore = () => {
    const buckets = new Map();
    const wrap = map => ({
      put: async (req, res) => { map.set(req.url, res); },
      match: async req => map.get(req.url) || undefined,
      _map: map
    });
    return {
      buckets,
      caches: {
        open: async name => {
          if (!buckets.has(name)) buckets.set(name, new Map());
          return wrap(buckets.get(name));
        },
        keys: async () => [...buckets.keys()],
        delete: async name => buckets.delete(name),
        match: async (req, opts = {}) => {
          const url = typeof req === 'string' ? req : req.url;
          const clean = (opts.ignoreSearch ? url.split('?')[0] : url).replace(/^https:\/\/example\.com\//, '');
          if (opts.cacheName) {
            const m = buckets.get(opts.cacheName);
            return m ? m.get(clean) : undefined;
          }
          for (const m of buckets.values()) {
            if (m.has(clean)) return m.get(clean);
          }
          return undefined;
        }
      }
    };
  };

  const loadSw = (code, siteDir, store, opts = {}) => {
    const handlers = {};
    let inFlight = 0;
    let peak = 0;
    let skipped = false;
    let claimed = false;
    const fetched = [];
    class Req {
      constructor(u, init) {
        this.url = u;
        this.init = init;
      }
    }
    const ctx = {
      location: { origin: 'https://example.com' },
      URL,
      Uint8Array,
      Request: Req,
      Response: { error: () => makeResp('', { status: 500, ok: false, type: 'error' }) },
      caches: store.caches,
      fetch: req => new Promise((resolve, reject) => {
        const rawUrl = typeof req === 'string' ? req : req.url;
        const clean = rawUrl.split('?')[0];
        fetched.push({ url: rawUrl, file: clean, cache: req.init && req.init.cache });
        inFlight++;
        if (inFlight > peak) peak = inFlight;
        setTimeout(() => {
          inFlight--;
          if (opts.failFile && clean === opts.failFile) {
            resolve(makeResp('server error', { status: 500, ok: false }));
            return;
          }
          const rel = clean === './' ? 'index.html' : clean;
          try {
            const data = fs.readFileSync(path.join(siteDir, rel));
            resolve(makeResp(data));
          } catch (err) {
            reject(err);
          }
        }, opts.delayMs ?? 1);
      }),
      self: {
        crypto: globalThis.crypto,
        addEventListener: (ev, fn) => { handlers[ev] = fn; },
        skipWaiting: async () => { skipped = true; },
        clients: { claim: async () => { claimed = true; } }
      }
    };
    vm.runInNewContext(code, ctx);
    const cacheName = vm.runInNewContext('CACHE', ctx);
    const files = vm.runInNewContext('FILES', ctx);
    const runEvent = async (name, extra = {}) => {
      let pending = null;
      handlers[name]({ ...extra, waitUntil: p => { pending = p; } });
      return pending;
    };
    return {
      cacheName,
      files,
      handlers,
      fetched,
      getPeak: () => peak,
      wasSkipped: () => skipped,
      wasClaimed: () => claimed,
      runInstall: () => runEvent('install'),
      runActivate: () => runEvent('activate')
    };
  };

  const runSwChecks = async () => {
    // 2a. First visit: throttled fetches (<= 6), every file fetched with ?v= and no-store
    const store = makeStore();
    const sw1 = loadSw(swCode, site, store, { delayMs: 4 });
    await sw1.runInstall();
    const allFresh1 = sw1.fetched.every(f => f.url.includes('?v=') && f.cache === 'no-store');
    const c1 = store.buckets.get(sw1.cacheName);
    check('sw.js throttles install fetches (peak <= 6) and caches every file',
      sw1.getPeak() >= 1 && sw1.getPeak() <= 6 && c1 && c1.size === sw1.files.length && sw1.files.length > 10 && sw1.fetched.length === sw1.files.length && allFresh1 && sw1.wasSkipped(),
      { peak: sw1.getPeak(), cached: c1 && c1.size, filesLen: sw1.files.length, fetched: sw1.fetched.length, allFresh1 });
    await sw1.runActivate();

    // 2b. Incremental update (js/ui.js + js/built.js changed): fetches only those 2 files, preserves old cache until activate
    const sw2 = loadSw(swCode2, site2, store);
    await sw2.runInstall();
    const fetched2 = sw2.fetched.map(f => f.file).sort();
    const allFresh2 = sw2.fetched.every(f => f.url.includes('?v=') && f.cache === 'no-store');
    const c2 = store.buckets.get(sw2.cacheName);
    const oldStillComplete = store.buckets.has(sw1.cacheName) && store.buckets.get(sw1.cacheName).size === sw1.files.length;
    await sw2.runActivate();
    const onlyNewAfterActivate = [...store.buckets.keys()].length === 1 && store.buckets.has(sw2.cacheName);
    check('sw.js incremental install fetches only changed files and keeps old cache until activate',
      JSON.stringify(fetched2) === JSON.stringify(['js/built.js', 'js/ui.js']) && allFresh2 && c2 && c2.size === sw2.files.length && oldStillComplete && onlyNewAfterActivate && sw2.wasClaimed(),
      { fetched2, allFresh2, cached2: c2 && c2.size, oldStillComplete, keysAfter: [...store.buckets.keys()] });

    // 2c. Missing, damaged, non-200, or redirected cached files are re-fetched fresh
    const storeDmg = makeStore();
    const swA = loadSw(swCode, site, storeDmg);
    await swA.runInstall();
    await swA.runActivate();
    const oldMap = storeDmg.buckets.get(swA.cacheName);
    oldMap.delete('js/find.js');
    oldMap.set('js/guide.js', makeResp('/* corrupted */'));
    oldMap.set('js/rails.js', makeResp(fs.readFileSync(path.join(site, 'js/rails.js')), { status: 500, ok: false }));
    oldMap.set('js/kept.js', makeResp(fs.readFileSync(path.join(site, 'js/kept.js')), { status: 200, ok: true, redirected: true }));
    const swB = loadSw(swCode2, site2, storeDmg);
    await swB.runInstall();
    const dmgFetched = swB.fetched.map(f => f.file).sort();
    const repairedMap = storeDmg.buckets.get(swB.cacheName);
    const guideHash = crypto.createHash('sha256').update(repairedMap.get('js/guide.js')._bytes).digest('hex');
    const wantGuideHash = crypto.createHash('sha256').update(fs.readFileSync(path.join(site2, 'js/guide.js'))).digest('hex');
    check('sw.js re-fetches missing, damaged, non-200 and redirected cached files',
      JSON.stringify(dmgFetched) === JSON.stringify(['js/built.js', 'js/find.js', 'js/guide.js', 'js/kept.js', 'js/rails.js', 'js/ui.js'])
        && repairedMap.size === swB.files.length && guideHash === wantGuideHash,
      { dmgFetched, size: repairedMap.size, guideOk: guideHash === wantGuideHash });

    // 2d. Failed download half way aborts install, deletes half-built cache, leaves old cache intact
    const storeFail = makeStore();
    const swOk = loadSw(swCode, site, storeFail);
    await swOk.runInstall();
    await swOk.runActivate();
    const swBad = loadSw(swCode2, site2, storeFail, { failFile: 'js/built.js' });
    let failedErr = null;
    try {
      await swBad.runInstall();
    } catch (err) {
      failedErr = err;
    }
    const keysAfterFail = [...storeFail.buckets.keys()];
    const oldIntact = storeFail.buckets.get(swOk.cacheName).size === swOk.files.length;
    check('sw.js failed download half way cleans partial cache and preserves old cache',
      !!failedErr && !swBad.wasSkipped() && JSON.stringify(keysAfterFail) === JSON.stringify([swOk.cacheName]) && oldIntact,
      { err: failedErr && failedErr.message, skipped: swBad.wasSkipped(), keysAfterFail, oldIntact });

    // 2e. fetch handler scopes cache reads to this worker's own CACHE (even when another cache stands ahead of it)
    const storeScope = makeStore();
    storeScope.buckets.set('lrf-other-build', new Map([['js/ui.js', makeResp('/* wrong build */')]]));
    const swScope = loadSw(swCode, site, storeScope);
    await swScope.runInstall();
    let served = null;
    swScope.handlers.fetch({
      request: { method: 'GET', url: 'https://example.com/js/ui.js', mode: 'no-cors' },
      respondWith: p => { served = p; }
    });
    const hit = await served;
    const expectedUi = fs.readFileSync(path.join(site, 'js/ui.js'));
    check('sw.js fetch reads only from its own build cache',
      !!hit && Buffer.compare(hit._bytes, expectedUi) === 0,
      { matched: !!hit, sameBytes: !!hit && Buffer.compare(hit._bytes, expectedUi) === 0 });

    // 2f. Changing index.html re-fetches both ./ and index.html (and nothing unchanged)
    const app3 = path.join(tmp, 'app3');
    fs.cpSync(app, app3, { recursive: true });
    fs.writeFileSync(path.join(app3, 'index.html'), fs.readFileSync(path.join(app3, 'index.html'), 'utf8') + '\n<!-- build 3 -->\n');
    const site3 = path.join(tmp, 'site3');
    fs.mkdirSync(path.join(site3, 'icons'), { recursive: true });
    for (const icon of ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png']) fs.writeFileSync(path.join(site3, 'icons', icon), png1x1);
    execFileSync('node', [path.join(REPO, 'tools/build_site.cjs'), app3, FONTS, site3, 'test-site-3'], { encoding: 'utf8' });
    const swCode3 = fs.readFileSync(path.join(site3, 'sw.js'), 'utf8');
    const storeHtml = makeStore();
    const swH1 = loadSw(swCode, site, storeHtml);
    await swH1.runInstall();
    await swH1.runActivate();
    const swH2 = loadSw(swCode3, site3, storeHtml);
    await swH2.runInstall();
    const htmlFetched = swH2.fetched.map(f => f.file).sort();
    check('sw.js re-fetches both ./ and index.html when index.html changes',
      JSON.stringify(htmlFetched) === JSON.stringify(['./', 'index.html']),
      { htmlFetched });
  };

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

  runSwChecks().then(() => {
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

'use strict';
// Builds the installable site for a static host (GitHub Pages): the app's code and typefaces only.
// No plan and no farm photo are included: the site is public, and each browser loads its own backup.
// usage: node build_site.cjs <app-dir> <fontsource-dir> <out-dir> <label>
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const [appDir, fontDir, outDir, label = 'site'] = process.argv.slice(2);
const read = f => fs.readFileSync(path.join(appDir, f), 'utf8');
const put = (f, data) => { const to = path.join(outDir, f); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, data); return f; };
const files = [];

// The app folder must hold every script this site already serves. One that is missing means the app folder was put together before
// another piece of work added that script to the repo: building from it would take that work off the site without a word. Stop instead.
const serving = fs.existsSync(path.join(outDir, 'js')) ? fs.readdirSync(path.join(outDir, 'js')).filter(f => f.endsWith('.js') && f !== 'pwa.js') : [];
const lacking = serving.filter(f => !fs.existsSync(path.join(appDir, 'js', f)));
if (lacking.length && !process.argv.includes('--drop')) {
  throw new Error(`The app folder has no ${lacking.join(', ')}, which this site serves. It was probably put together before ${lacking.length === 1 ? 'that script was' : 'those scripts were'} added: `
    + 'copy js/ and css/ from this repo into the app folder, put your own changes back on top of them, and build again. (To take a script off the site on purpose, add --drop.)');
}
// The same from the other side: the app's own index.html is kept apart from this repo, so it can be the stale part. Every script in the
// app folder must be one the page loads; a script nothing loads is work that would be served and never run (and what leans on it would break).
const UNWIRED = new Set(['pwa.js', 'cropclock.js']); // rules that wait for a page to use them (#351)
const loaded = new Set([...read('index.html').matchAll(/<script src="js\/([\w.-]+)"><\/script>/g)].map(m => m[1]));
const unloaded = fs.readdirSync(path.join(appDir, 'js')).filter(f => f.endsWith('.js') && !UNWIRED.has(f) && !loaded.has(f));
if (unloaded.length) {
  throw new Error(`The app folder's index.html does not load ${unloaded.join(', ')}. Its index.html is older than its scripts: `
    + 'add the missing <script src="js/…"> lines in the order this repo\'s index.html has them, and build again.');
}
for (const dir of ['css', 'js', 'fonts']) fs.rmSync(path.join(outDir, dir), { recursive: true, force: true });
for (const f of fs.readdirSync(path.join(appDir, 'js')).filter(f => f.endsWith('.js')).sort()) {
  put(`js/${f}`, read(`js/${f}`));
  if (loaded.has(f)) files.push(`js/${f}`);
}
for (const sheet of require('./sheets.cjs')(appDir)) files.push(put(sheet, read(sheet)));

for (const file of require('./walk_pictures.cjs')) {
  files.push(put(file, fs.readFileSync(path.join(appDir, file))));
}

// The reader of packet labels: kept with the app like its scripts, so that a bin is read where there is no signal. Its page loads it when it is first used.
for (const file of ['readers/zxing.js', 'readers/zxing.wasm']) files.push(put(file, fs.readFileSync(path.join(appDir, file))));
// The frosts of a new farm's weather station: served, and not kept for use offline, where no farm can be looked up either.
put('readers/frosts.txt', read('readers/frosts.txt'));
// The farm behind the sign-in page: nobody signs in without a connection.
for (const file of require('./signin_pictures.cjs')) put(file, fs.readFileSync(path.join(appDir, file)));

const FONTS = [
  ['Bricolage Grotesque', 'bricolage-grotesque', 'bricolage-grotesque-latin-standard-normal.woff2', '200 800', '75% 100%'],
  ['Instrument Sans', 'instrument-sans', 'instrument-sans-latin-standard-normal.woff2', '400 700', '75% 100%'],
  ['JetBrains Mono', 'jetbrains-mono', 'jetbrains-mono-latin-wght-normal.woff2', '100 800', '']
];
let fontCss = '/* Typefaces served from this site so the planner looks the same with no connection. SIL Open Font License 1.1; see fonts/LICENSES.txt. */\n';
let licences = '';
for (const [family, pkg, file, weight, stretch] of FONTS) {
  files.push(put(`fonts/${file}`, fs.readFileSync(path.join(fontDir, pkg, 'files', file))));
  fontCss += `@font-face{font-family:"${family}";font-style:normal;font-display:swap;font-weight:${weight};${stretch ? `font-stretch:${stretch};` : ''}src:url(../fonts/${file}) format("woff2");}\n`;
  licences += `===== ${family} (from the npm package @fontsource-variable/${pkg}) =====\n${fs.readFileSync(path.join(fontDir, pkg, 'LICENSE'), 'utf8')}\n\n`;
}
put('fonts/LICENSES.txt', licences);
files.push(put('css/fonts.css', fontCss));

files.push(put('js/pwa.js', `/* Little River Farm Planner — keeps a copy of the app in the browser so it opens with no connection. */
(function () {
  'use strict';
  const local = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if (!('serviceWorker' in navigator) || (location.protocol !== 'https:' && !local)) return;
  const WAIT_MS = 5000;
  // A copy already in charge of this page means a later change of copy is an update: say so, and let the grower choose when to reload.
  let hadCopy = !!navigator.serviceWorker.controller;
  let registration = null;
  let reloading = false;
  let didReload = false;
  let reloadTimer = null;
  let cleanup = null;

  function finishReload() {
    if (didReload) return;
    didReload = true;
    if (reloadTimer !== null) {
      clearTimeout(reloadTimer);
      reloadTimer = null;
    }
    if (cleanup) {
      cleanup();
      cleanup = null;
    }
    location.reload();
  }

  function pendingWorker(reg, prev) {
    if (reg.installing) return reg.installing;
    if (reg.waiting) return reg.waiting;
    const ctrl = navigator.serviceWorker.controller;
    if (ctrl && ctrl !== prev && ctrl.state === 'activating') return ctrl;
    if (reg.active && reg.active !== prev && reg.active.state === 'activating') return reg.active;
    return null;
  }

  function hasNewerActive(reg, prev) {
    const ctrl = navigator.serviceWorker.controller;
    if (ctrl && ctrl !== prev && ctrl.state === 'activated') return true;
    return !!reg.active && reg.active !== prev && reg.active.state === 'activated';
  }

  async function reloadNewest() {
    if (reloading) return;
    reloading = true;
    if (navigator.onLine === false) {
      finishReload();
      return;
    }
    const prevCtrl = navigator.serviceWorker.controller;
    reloadTimer = setTimeout(finishReload, WAIT_MS);
    try {
      const reg = registration || await navigator.serviceWorker.getRegistration();
      if (didReload) return;
      if (!reg) {
        finishReload();
        return;
      }
      const prev = prevCtrl || reg.active || null;
      const watched = new WeakSet();
      const watchWorker = worker => {
        if (!worker || watched.has(worker)) return;
        watched.add(worker);
        const checkState = () => {
          if (didReload) return;
          if (hasNewerActive(reg, prev)) {
            finishReload();
            return;
          }
          if (worker.state === 'redundant') {
            const next = pendingWorker(reg, prev);
            if (next) {
              watchWorker(next);
            } else {
              finishReload();
            }
          }
        };
        worker.addEventListener('statechange', checkState);
        checkState();
      };
      const onUpdateFound = () => watchWorker(reg.installing);
      reg.addEventListener('updatefound', onUpdateFound);
      cleanup = () => reg.removeEventListener('updatefound', onUpdateFound);
      watchWorker(pendingWorker(reg, prev));
      try {
        await reg.update();
      } catch (_) {
        finishReload();
        return;
      }
      if (didReload) return;
      if (hasNewerActive(reg, prev)) {
        finishReload();
        return;
      }
      const pending = pendingWorker(reg, prev);
      if (!pending) {
        finishReload();
        return;
      }
      watchWorker(pending);
    } catch (_) {
      finishReload();
    }
  }

  window.LRFPwa = { reload: reloadNewest, reloading: () => reloading };

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) {
      const ctrl = navigator.serviceWorker.controller;
      if (ctrl && ctrl.state === 'activating') {
        ctrl.addEventListener('statechange', () => {
          if (ctrl.state === 'activated' || ctrl.state === 'redundant') finishReload();
        });
        return;
      }
      finishReload();
      return;
    }
    if (!hadCopy) {
      hadCopy = true;
      return;
    }
    if (window.LRFUI) {
      window.LRFUI.toast('A newer version of the planner is ready.', { label: 'Reload', run: reloadNewest });
    }
    if (window.LRFChanges) {
      window.LRFChanges.ready(reloadNewest);
    }
  });

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
      registration = reg;
      setInterval(() => reg.update().catch(() => {}), 30 * 60 * 1000);
    }).catch(() => { /* the app still works online */ });
  });
})();
`));

let html = read('index.html');
const before = html;
html = html.replace(/^<link rel="preconnect"[^\n]*\n/gm, '').replace(/^<link href="https:\/\/fonts\.googleapis\.com[^\n]*\n/m, '');
html = html.replace('<link rel="stylesheet" href="css/app.css">', `<meta name="theme-color" content="#13241c">\n<link rel="manifest" href="manifest.webmanifest">\n<link rel="apple-touch-icon" href="icons/icon-192.png">\n<link rel="stylesheet" href="css/fonts.css">\n<link rel="stylesheet" href="css/app.css">`);
html = html.replace('<script src="js/main.js"></script>', '<script src="js/main.js"></script>\n<script src="js/pwa.js"></script>');
if (html === before || /fonts\.g(oogleapis|static)/.test(html) || !html.includes('js/pwa.js')) throw new Error('index.html was not prepared');
files.push(put('index.html', html));

files.push(put('manifest.webmanifest', JSON.stringify({
  name: 'Planner', short_name: 'Planner', description: 'Crop planning on a map of the farm. The plan stays in this browser.',
  start_url: './', scope: './', display: 'standalone', background_color: '#d9e6dd', theme_color: '#13241c',
  icons: [{ src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' }, { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }]
}, null, 2) + '\n'));
for (const icon of ['icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png']) { if (!fs.existsSync(path.join(outDir, icon))) throw new Error(`missing ${icon}: make the icons first`); files.push(icon); }
put('.nojekyll', '');

const sha256 = data => crypto.createHash('sha256').update(data).digest('hex');
const hashes = new Map(files.map(f => [f, sha256(fs.readFileSync(path.join(outDir, f)))]));
const indexHash = hashes.get('index.html');
if (!indexHash) throw new Error('missing index.html hash');
const entries = [['./', indexHash], ...files.map(f => [f, hashes.get(f)])];
// 'fresh-4' is the revision of the worker below: changing how it fetches must also give every browser a new copy.
const version = sha256('fresh-4\n' + label + '\n' + entries.map(([f, h]) => f + ':' + h).join('\n')).slice(0, 12);
put('sw.js', `/* Little River Farm Planner — offline copy of the app. Build ${version} (${label}). */
const CACHE = 'lrf-${version}';
const FILES = ${JSON.stringify(entries)};
// Each file is asked for under this build's own address (?v=…) and past every cache. The host's network keeps a file for ten minutes
// after a deploy: asked for by its plain address in that time, a new worker could store the old page beside new scripts and keep that
// mixture until the next build. An unchanged file is copied from an older lrf-* cache only after its stored bytes match this build's
// SHA-256 hash; anything missing, damaged or changed is fetched fresh and stored under its plain address, so the page finds it as before.
const hex = buf => Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('');
const digest = async buf => {
  if (!self.crypto || !self.crypto.subtle) return '';
  return hex(await self.crypto.subtle.digest('SHA-256', buf));
};
const fresh = file => fetch(new Request(file + '?v=${version}', { cache: 'no-store' })).then(response => {
  if (!response.ok || response.status !== 200 || response.redirected || response.type === 'opaque' || response.type === 'error' || response.type === 'opaqueredirect') {
    throw new Error(file + ': ' + response.status);
  }
  return response;
});
const reuse = async (oldCaches, file, hash) => {
  if (!oldCaches.length || !hash || !self.crypto || !self.crypto.subtle) return null;
  for (const old of oldCaches) {
    let copy = null;
    try {
      const hit = await old.match(new Request(file), { ignoreVary: true });
      if (!hit || !hit.ok || hit.status !== 200) continue;
      if (hit.type === 'opaque' || hit.type === 'error' || hit.type === 'opaqueredirect') continue;
      if (hit.redirected) continue;
      copy = hit.clone();
      const buf = await hit.arrayBuffer();
      if (await digest(buf) === hash) return copy;
      if (copy.body) copy.body.cancel().catch(() => {});
      copy = null;
    } catch (_) {
      if (copy && copy.body) copy.body.cancel().catch(() => {});
    }
  }
  return null;
};
const cacheAll = async (cache, oldCaches, list, limit = 6) => {
  let at = 0;
  let firstErr = null;
  const worker = async () => {
    while (at < list.length && !firstErr) {
      const [file, hash] = list[at++];
      try {
        const reused = await reuse(oldCaches, file, hash);
        if (firstErr) {
          if (reused && reused.body) reused.body.cancel().catch(() => {});
          return;
        }
        if (reused) {
          try {
            await cache.put(new Request(file), reused);
            continue;
          } catch (_) {
            if (reused.body) reused.body.cancel().catch(() => {});
          }
        }
        if (firstErr) return;
        const response = await fresh(file);
        if (firstErr) {
          if (response.body) response.body.cancel().catch(() => {});
          return;
        }
        await cache.put(new Request(file), response);
      } catch (err) {
        if (!firstErr) firstErr = err;
        return;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, list.length) }, worker));
  if (firstErr) throw firstErr;
};
const install = async () => {
  const oldKeys = (await caches.keys()).filter(k => k.startsWith('lrf-') && k !== CACHE).reverse();
  const oldCaches = (await Promise.all(oldKeys.map(k => caches.open(k).catch(() => null)))).filter(Boolean);
  await caches.delete(CACHE);
  const cache = await caches.open(CACHE);
  try {
    await cacheAll(cache, oldCaches, FILES);
  } catch (err) {
    await caches.delete(CACHE).catch(() => {});
    throw err;
  }
  await self.skipWaiting();
};
self.addEventListener('install', event => {
  event.waitUntil(install());
});
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('lrf-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin) return;
  event.respondWith(
    caches.match(request, { cacheName: CACHE, ignoreSearch: true, ignoreVary: true }).then(
      hit => hit || fetch(request).catch(() => (
        request.mode === 'navigate'
          ? caches.match('./', { cacheName: CACHE, ignoreVary: true }).then(page => page || Response.error())
          : Response.error()
      ))
    )
  );
});
`);
console.log(JSON.stringify({ out: outDir, files: files.length, version }));

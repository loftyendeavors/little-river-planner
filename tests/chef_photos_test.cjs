// node tests/chef_photos_test.cjs after npm ci in chef/. Uses no network or real bucket.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildSync } = require('../chef/node_modules/esbuild');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const source = path.join(__dirname, '../chef');
const list = readFileSync(path.join(source, 'fixture/photos.txt'), 'utf8');
const lines = list.split('\n').filter(l => l.trim() && !l.startsWith('#'));
const originals = lines.filter(line => line.split(/\s+/)[1].startsWith('https://'));
const fixture = [
  'v_test https://example.invalid/image https://example.invalid/page 1 1 image/png 3 ' +
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  'v_redir https://example.invalid/redir https://example.invalid/page 1 1 image/png 3 ' +
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
].join('\n');
const bundled = buildSync({
  entryPoints: [path.join(source, 'worker.js')], bundle: true, write: false,
  loader: { '.txt': 'text' }, format: 'cjs', platform: 'node',
}).outputFiles[0].text;
const moduleUnderTest = { exports: {} };
const code = bundled.replace(JSON.stringify(list), JSON.stringify(list + '\n' + fixture));
const load = new Function('module', 'fetch', code);
let payload = 'abd';
let responseFor = () => new Response(payload);
let fetches = 0;
const seen = [];
// Match workerd under compatibility_date 2026-11-12 (without fetch_redirect_error):
// redirect: 'error' rejects before any request is sent, while 'follow' (or omitted) follows 3xx Location.
const workerFetch = async (input, init = {}) => {
  const redirect = init?.redirect ?? (input instanceof Request ? input.redirect : undefined);
  if (redirect !== undefined && !['follow', 'manual'].includes(redirect)) {
    throw new TypeError('Invalid redirect value. Use "follow" or "manual".');
  }
  const href = input instanceof Request ? input.url : String(input);
  fetches++;
  seen.push({ url: href, redirect });
  const res = await responseFor(href, init);
  if ((redirect === undefined || redirect === 'follow') &&
      [301, 302, 303, 307, 308].includes(res.status) && res.headers.has('location')) {
    const next = new URL(res.headers.get('location'), href).href;
    return workerFetch(next, init);
  }
  return res;
};
load(moduleUnderTest, workerFetch);
const worker = moduleUnderTest.exports.default;
const objects = new Map();
const env = { PHOTOS: {
  get: async key => objects.get(key),
  put: async (key, body, options) => {
    assert.equal(options.onlyIf.etagDoesNotMatch, '*');
    assert.equal(objects.has(key), false);
    objects.set(key, { key, body, ...options, httpEtag: '"test"' });
  },
  list: async () => ({ objects: Array.from(objects.values()), truncated: false }),
} };
const get = url => worker.fetch(new Request('https://chef.invalid' + url), env);

test('every supplier file has a measured size and a unique name', () => {
  assert.equal(new Set(lines.map(l => l.split(/\s+/)[0])).size, lines.length);
  assert.ok(originals.length);
  for (const line of originals) {
    const [id, src, page, ...info] = line.split(/\s+/);
    assert.match(id, /^[a-z0-9_]{1,60}$/);
    assert.equal(new URL(page).protocol, 'https:');
    assert.ok(info.length === 5 || info.length === 11);
    for (const [i, spec] of [[src, ...info.slice(0, 5)], info.slice(5)].entries()) {
      if (!spec.length) continue;
      const [url, w, h, type, bytes, hash] = spec;
      assert.equal(new URL(url).protocol, 'https:');
      assert.ok(Number(w) > 0 && Number(h) > 0 && Number(bytes) > 0);
      assert.match(type, /^image\/(png|jpeg|webp)$/);
      assert.match(hash, /^[a-f0-9]{64}$/);
      if (i) assert.deepEqual([w, type], ['640', 'image/jpeg']);
    }
  }
});

test('an unapproved size, an unknown name and a changed image cannot fill the store', async () => {
  assert.equal((await get('/photos/v_test-1280.jpg')).status, 404);
  assert.equal((await get('/photos/v_unknown-original')).status, 404);
  assert.equal(fetches, 0);
  assert.equal((await get('/photos/v_test-original')).status, 404);
  assert.equal(fetches, 1);
  assert.equal(objects.size, 0);
});

test('one approved file serves both readers, including when its source goes away', async () => {
  payload = 'abc';
  const first = await get('/photos/v_test-original');
  assert.equal(first.status, 200);
  assert.equal(await first.text(), 'abc');
  const after = fetches;
  payload = '';
  const cached = await get('/photos/v_test-original');
  assert.equal(cached.headers.get('Content-Type'), 'image/png');
  assert.equal(await cached.text(), 'abc');
  assert.equal(fetches, after);
  const res = await get('/photos/index.json');
  const origin = 'https://loftyendeavors.github.io';
  assert.equal(cached.headers.get('Access-Control-Allow-Origin'), origin);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), origin);
  assert.deepEqual((await res.json()).photos.v_test, { original: [1, 1] });
  const retired = await worker.fetch(new Request('https://chef.invalid/sample'), {
    ASSETS: { fetch: async () => new Response('page') },
  });
  assert.equal(retired.status, 410);
  assert.equal(retired.headers.has('Access-Control-Allow-Origin'), false);
  const page = await worker.fetch(new Request('https://chef.invalid/'), {
    ASSETS: { fetch: async () => new Response('page') },
  });
  assert.equal(page.status, 200);
  assert.equal(page.headers.has('Access-Control-Allow-Origin'), false);
  const fetchesBeforeOverride = fetches;
  assert.equal((await get('/photos/v_nabai-1280.jpg')).status, 404);
  assert.equal(fetches, fetchesBeforeOverride);
  objects.set('v_nabai-1280.jpg', {
    key: 'v_nabai-1280.jpg',
    body: 'img',
    etag: 'rev1',
    httpEtag: '"rev1"',
    httpMetadata: { contentType: 'image/jpeg' },
    customMetadata: { width: '1280', height: '850' },
  });
  const override = await get('/photos/v_nabai-1280.jpg');
  assert.equal(override.status, 200);
  assert.equal(override.headers.get('Access-Control-Allow-Origin'), origin);
  assert.equal(await override.text(), 'img');
  const idx = await (await get('/photos/index.json')).json();
  assert.deepEqual(idx.photos.v_nabai, { 1280: [1280, 850] });
  assert.deepEqual(idx.versions.v_nabai, { 1280: 'rev1' });
});

test('a photo whose license asks for a name comes with it, once the store has the photo', async () => {
  const credits = JSON.parse(readFileSync(path.join(source, 'fixture/photo-credits.json'), 'utf8'));
  const names = new Set(lines.map(l => l.split(/\s+/)[0]));
  for (const [id, credit] of Object.entries(credits)) {
    assert.ok(names.has(id), id);
    assert.ok(credit.by && /^CC BY/.test(credit.license));
    for (const url of [credit.terms, credit.page]) assert.equal(new URL(url).protocol, 'https:');
  }
  assert.deepEqual((await (await get('/photos/index.json')).json()).credits, {});
  objects.set('oxalis-original', { key: 'oxalis-original', body: 'img', customMetadata: { width: '1023', height: '674' } });
  assert.deepEqual((await (await get('/photos/index.json')).json()).credits, { oxalis: credits.oxalis });
});

test('supplier fetches use redirect: manual and refuse any 3xx or redirected answer', async () => {
  const saved = responseFor;
  try {
    for (const status of [300, 301, 302, 303, 304, 307, 308]) {
      seen.length = 0;
      let cancelled = false;
      const body = status === 304 ? null : new ReadableStream({
        start(controller) { controller.enqueue(new TextEncoder().encode('moved')); },
        cancel() { cancelled = true; },
      });
      responseFor = href => {
        if (href === 'https://example.invalid/swapped') {
          return new Response('abc', { status: 200, headers: { 'Content-Length': '3' } });
        }
        return new Response(body, { status, headers: { Location: 'https://example.invalid/swapped' } });
      };
      const res = await get('/photos/v_redir-original');
      assert.equal(res.status, 404);
      assert.equal(res.headers.get('Cache-Control'), 'no-store');
      assert.equal(res.headers.get('X-Photo-Problem'), 'source redirected ' + status);
      assert.deepEqual(seen, [{ url: 'https://example.invalid/redir', redirect: 'manual' }]);
      assert.equal(objects.has('v_redir-original'), false);
      if (status !== 304) assert.equal(cancelled, true);
    }

    seen.length = 0;
    responseFor = () => {
      const res = new Response('abc', { status: 200, headers: { 'Content-Length': '3' } });
      Object.defineProperty(res, 'redirected', { value: true });
      return res;
    };
    const redirected = await get('/photos/v_redir-original');
    assert.equal(redirected.status, 404);
    assert.equal(redirected.headers.get('Cache-Control'), 'no-store');
    assert.equal(redirected.headers.get('X-Photo-Problem'), 'source redirected');
    assert.equal(objects.has('v_redir-original'), false);

    seen.length = 0;
    responseFor = () => new Response('abc', { status: 200, headers: { 'Content-Length': '3' } });
    const direct = await get('/photos/v_redir-original');
    assert.equal(direct.status, 200);
    assert.equal(await direct.text(), 'abc');
    assert.deepEqual(seen, [{ url: 'https://example.invalid/redir', redirect: 'manual' }]);
    assert.equal(objects.has('v_redir-original'), true);
  } finally {
    responseFor = saved;
  }
});

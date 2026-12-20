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
const fixture = 'v_test https://example.invalid/image https://example.invalid/page 1 1 image/png 3 ' +
  'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
const bundled = buildSync({
  entryPoints: [path.join(source, 'worker.js')], bundle: true, write: false,
  loader: { '.txt': 'text' }, format: 'cjs', platform: 'node',
}).outputFiles[0].text;
const moduleUnderTest = { exports: {} };
const code = bundled.replace(JSON.stringify(list), JSON.stringify(list + '\n' + fixture));
const load = new Function('module', 'fetch', code);
let payload = 'abd';
let fetches = 0;
load(moduleUnderTest, async () => {
  fetches++;
  return new Response(payload);
});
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

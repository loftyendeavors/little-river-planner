// The chef link's photos, kept in the Worker's own R2 bucket (lrf-chef-photos; owner's word, Dec 18, 6:49 pm: "put into a database with the worker").
//   /photos/<id>-1280.jpg   the interview card's large photo
//   /photos/<id>-640.jpg    tiles, rows and month photos
//   /photos/index.json      what the bucket holds: each photo's width and height, for srcset and for the checks
// A photo not yet in the bucket is fetched once from Johnny's own image resizer (the owner holds Johnny's permission, Dec 18, 2:55 pm),
// checked to be at least as wide as its size, stored, and served from the bucket from then on. Only ids listed in fixture/photos.txt
// are fetched; a photo that comes back narrower than its size is refused and never stored, so nothing pixelated is served.
import LIST from './fixture/photos.txt';
import originals from './src/originals.json';

// Both sources belong to one approved directory. No supplier URLs,
// restaurant data or farm uploads are returned in the directory.
const bundled = originals.map(({ id, crop, variety, file, width, height, sha256 }) =>
  ({ id, crop, variety, file, width, height, revision: sha256 }));
const approved = new Set(bundled.map(p => p.id));

const SOURCE = 'https://www.johnnyseeds.com/dw/image/v2/BJGJ_PRD/on/demandware.static/-/Sites-jss-master/default/';
const SIZES = [1280, 640];
export const PHOTO = /^\/photos\/([a-z0-9_]{1,60})-(1280|640)\.jpg$/;

const MANIFEST = new Map(LIST.split('\n').map(line => line.trim()).filter(line => line && !line.startsWith('#'))
  .map(line => line.split(/\s+/)).map(([id, src, page]) => [id, { src, page }]));

/** Width and height of a JPEG, from its frame header; null when it is not one. */
export function jpegSize(bytes) {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < bytes.length) {
    if (bytes[i] !== 0xff) { i++; continue; }
    const marker = bytes[i + 1];
    const length = (bytes[i + 2] << 8) | bytes[i + 3];
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: (bytes[i + 5] << 8) | bytes[i + 6], width: (bytes[i + 7] << 8) | bytes[i + 8] };
    }
    i += 2 + length;
  }
  return null;
}

const LONG = { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=31536000, immutable' };

async function fetchFromSource(id, size) {
  const entry = MANIFEST.get(id);
  if (!entry) return { problem: 'not on the list' };
  let res;
  try { res = await fetch(SOURCE + entry.src + '?sw=' + size + '&q=82', { headers: { 'User-Agent': 'lrf-chef-link (Little River Farm)' } }); }
  catch (e) { return { problem: 'source not reached' }; }
  if (!res.ok) return { problem: 'source answered ' + res.status };
  const bytes = new Uint8Array(await res.arrayBuffer());
  const dim = jpegSize(bytes);
  if (!dim) return { problem: 'not a JPEG' };
  if (dim.width < size) return { problem: 'only ' + dim.width + ' px wide' };
  return { bytes, dim, page: entry.page };
}

/** Serves one photo from the bucket, filling the bucket from the source the first time. */
export async function photo(env, id, size) {
  const key = id + '-' + size + '.jpg';
  const kept = await env.PHOTOS.get(key);
  if (kept) return new Response(kept.body, { headers: { ...LONG, ETag: kept.httpEtag } });
  const got = await fetchFromSource(id, size);
  if (got.problem) return new Response('No photo: ' + got.problem, { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Photo-Problem': got.problem } });
  await env.PHOTOS.put(key, got.bytes, {
    httpMetadata: { contentType: 'image/jpeg' },
    customMetadata: { width: String(got.dim.width), height: String(got.dim.height), page: 'https://www.johnnyseeds.com/' + got.page, fetched: new Date().toISOString().slice(0, 10) },
  });
  return new Response(got.bytes, { headers: LONG });
}

/** What the bucket holds, and what on the list it does not hold yet. */
export async function index(env) {
  const held = {};
  const versions = {};
  let cursor;
  do {
    const page = await env.PHOTOS.list({ cursor, include: ['customMetadata'], limit: 1000 });
    for (const o of page.objects) {
      const m = o.key.match(/^([a-z0-9_]+)-(\d+)\.jpg$/);
      if (!m || (!MANIFEST.has(m[1]) && !approved.has(m[1])) || !SIZES.includes(Number(m[2]))) continue;
      const [, id, size] = m;
      (held[id] ||= {})[size] = [Number(o.customMetadata?.width), Number(o.customMetadata?.height)];
      // A replaced image can have the same dimensions. Version both URLs
      // so the browser can keep using immutable caching for unchanged files.
      if (o.etag) (versions[id] ||= {})[size] = o.etag;
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  const missing = [...MANIFEST.keys()].flatMap(id => SIZES.filter(s => !held[id]?.[s]).map(s => id + '-' + s));
  return Response.json({ photos: held, versions, bundled, missing }, { headers: { 'Cache-Control': 'no-cache' } });
}

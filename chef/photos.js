// The chef link's photos, kept in the Worker's own R2 bucket (lrf-chef-photos; owner's word, Dec 18, 6:49 pm: "put into a database with the worker").
//   /photos/<id>-1280.jpg   the interview card's large photo
//   /photos/<id>-640.jpg    tiles, rows and month photos
//   /photos/index.json      what the bucket holds: each photo's width and height, for srcset and for the checks
// Approved files from other suppliers are kept at their actual size under /photos/<id>-original.
// Use /photos/<id>-640.jpg for a thumbnail where available, otherwise use the original.
// Images are read from the fixed manifest only. No supplier URL comes from a request.
import LIST from './fixture/photos.txt';
import originals from './src/originals.json';
import CREDITS from './fixture/photo-credits.json';

// Both sources belong to one approved directory. No supplier URLs,
// restaurant data or farm uploads are returned in the directory.
const bundled = originals.map(({ id, crop, variety, file, width, height, sha256 }) =>
  ({ id, crop, variety, file, width, height, revision: sha256 }));
const approved = new Set(bundled.map(p => p.id));

const SOURCE = 'https://www.johnnyseeds.com/dw/image/v2/BJGJ_PRD/on/demandware.static/-/Sites-jss-master/default/';

export const PHOTO = /^\/photos\/([a-z0-9_]{1,60})-(1280\.jpg|640\.jpg|original)$/;

function asset([url, width, height, type, bytes, digest]) {
  return { url, width: Number(width), height: Number(height), type, bytes: Number(bytes), digest };
}

const MANIFEST = new Map();
for (const line of LIST.split('\n')) {
  const clean = line.trim();
  if (!clean || clean.startsWith('#')) continue;
  const [id, src, page, ...spec] = clean.split(/\s+/);
  if (!src.startsWith('https://')) {
    MANIFEST.set(id, { src, page: 'https://www.johnnyseeds.com/' + page, sizes: ['1280', '640'] });
    continue;
  }
  const files = { original: asset([src, ...spec.slice(0, 5)]) };
  if (spec.length > 5) files['640'] = asset(spec.slice(5));
  MANIFEST.set(id, { files, page, sizes: Object.keys(files) });
}

// Only keep bytes matching the measured and visually checked file. A changed listing needs another check.
// Use redirect: 'manual' (workerd rejects 'error' before compatibility_date 2026-12-22 without
// fetch_redirect_error) and refuse any 3xx or redirected response so a redirect can never swap a photo.
// Every source is told who asks, because some refuse a request that does not say.
async function verified(file) {
  let res;
  try {
    res = await fetch(file.url, { redirect: 'manual', headers: { 'User-Agent': 'lrf-chef-link' } });
    if (res.redirected || res.type === 'opaqueredirect' || (res.status >= 300 && res.status < 400)) {
      await res.body?.cancel?.()?.catch(() => {});
      return { problem: res.status >= 300 && res.status < 400 ? 'source redirected ' + res.status : 'source redirected' };
    }
    if (!res.ok) {
      await res.body?.cancel?.()?.catch(() => {});
      return { problem: 'source answered ' + res.status };
    }
    const length = res.headers.get('Content-Length');
    if (length && Number(length) !== file.bytes) {
      await res.body?.cancel?.()?.catch(() => {});
      return { problem: 'source size changed' };
    }
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.length !== file.bytes) return { problem: 'source size changed' };
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    const digest = Array.from(hash, b => b.toString(16).padStart(2, '0')).join('');
    if (digest !== file.digest) return { problem: 'photo changed' };
    return { bytes, dim: file, type: file.type };
  } catch {
    return { problem: 'source not reached' };
  }
}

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

async function fetchFromSource(entry, size) {
  if (entry.files) return verified(entry.files[size]);
  let res;
  try { res = await fetch(SOURCE + entry.src + '?sw=' + size + '&q=82', { headers: { 'User-Agent': 'lrf-chef-link (Little River Farm)' } }); }
  catch (e) { return { problem: 'source not reached' }; }
  if (!res.ok) return { problem: 'source answered ' + res.status };
  const bytes = new Uint8Array(await res.arrayBuffer());
  const dim = jpegSize(bytes);
  if (!dim) return { problem: 'not a JPEG' };
  if (dim.width < size) return { problem: 'only ' + dim.width + ' px wide' };
  return { bytes, dim, type: 'image/jpeg' };
}

/** Serves one photo from the bucket, filling the bucket from the source the first time. */
export async function photo(env, id, size) {
  const sizeKey = String(size);
  const entry = MANIFEST.get(id);
  const listed = entry?.sizes.includes(sizeKey);
  const bundledOverride = approved.has(id) && (sizeKey === '1280' || sizeKey === '640');
  if (!listed && !bundledOverride) return new Response('No photo', { status: 404 });
  const key = id + '-' + sizeKey + (sizeKey === 'original' ? '' : '.jpg');
  const kept = await env.PHOTOS.get(key);
  if (kept) {
    const type = kept.httpMetadata?.contentType || 'image/jpeg';
    return new Response(kept.body, { headers: { ...LONG, 'Content-Type': type, ETag: kept.httpEtag } });
  }
  if (!listed) return new Response('No photo', { status: 404 });
  const got = await fetchFromSource(entry, sizeKey);
  if (got.problem) return new Response('No photo: ' + got.problem, { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Photo-Problem': got.problem } });
  await env.PHOTOS.put(key, got.bytes, {
    onlyIf: { etagDoesNotMatch: '*' },
    httpMetadata: { contentType: got.type },
    customMetadata: {
      width: String(got.dim.width), height: String(got.dim.height),
      page: entry.page, fetched: new Date().toISOString().slice(0, 10),
    },
  });
  return new Response(got.bytes, { headers: { ...LONG, 'Content-Type': got.type } });
}

/** What the bucket holds, and what on the list it does not hold yet. */
export async function index(env) {
  const held = {};
  const versions = {};
  let cursor;
  do {
    const page = await env.PHOTOS.list({ cursor, include: ['customMetadata'], limit: 1000 });
    for (const o of page.objects) {
      const m = o.key.match(/^([a-z0-9_]+)-(original|640\.jpg|1280\.jpg)$/);
      if (!m) continue;
      const id = m[1];
      const size = m[2].split('.')[0];
      const listed = MANIFEST.get(id)?.sizes.includes(size);
      const bundledOverride = approved.has(id) && (size === '1280' || size === '640');
      if (!listed && !bundledOverride) continue;
      (held[id] ||= {})[size] = [Number(o.customMetadata?.width), Number(o.customMetadata?.height)];
      // A replaced image can have the same dimensions. Version both URLs
      // so the browser can keep using immutable caching for unchanged files.
      if (o.etag) (versions[id] ||= {})[size] = o.etag;
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  const missing = [...MANIFEST].flatMap(([id, entry]) => entry.sizes.filter(s => !held[id]?.[s]).map(s => id + '-' + s));
  // Whom a license asks to be named with the photo, wherever it is shown.
  const credits = Object.fromEntries(Object.entries(CREDITS).filter(([id]) => held[id]));
  return Response.json({ photos: held, versions, bundled, credits, missing }, { headers: { 'Cache-Control': 'no-cache' } });
}


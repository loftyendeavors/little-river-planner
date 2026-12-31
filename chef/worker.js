// The chef link's own Worker: serves the chef's page and, from stage 2, each restaurant's snapshot by its link token.
//   /                 a page that names no restaurant
//   /sample           retired, including the old static snapshot
//   /r/<token>        a restaurant's page; it reads /api/s/<token>
//   /api/s/<token>    stage 2: passed to the plan sync service's chef routes (#712) through a service binding.
//                     Until that binding exists it answers 503 and the page says it could not load.
//   /photos/<id>-original, /photos/<id>-1280.jpg, /photos/<id>-640.jpg, /photos/index.json   the photos, kept in R2 (photos.js)
//   /i/<key>          where one kitchen's invoices go, for whoever pays; it asks /api/i/<key>/bills and opens nothing else
// No restaurant snapshots ship with this Worker or its assets.
import { SHORT } from './shortcut.js';
import { returnRoute } from './return.js';
import { PHOTO, photo, index } from './photos.js';
const HEADERS = {
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
  'X-Content-Type-Options': 'nosniff',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};
// The planner reads only the public photo collection across origins.
const PHOTO_HEADERS = { 'Access-Control-Allow-Origin': 'https://loftyendeavors.github.io' };
const TOKEN = /^(\/f\/[a-z0-9][a-z0-9-]{1,31})?\/(r|api\/s)\/([A-Za-z0-9_-]{43})(\/(?:batches|orders|bills))?\/?$/;
// Whoever pays a kitchen's invoices: one page and one question, by a key that opens nothing else.
const PAYS = /^\/(?:i\/[A-Za-z0-9_-]{43}|api\/i\/([A-Za-z0-9_-]{43})\/bills)\/?$/;
function withHeaders(res, extra = {}) {
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries({ ...HEADERS, ...extra })) out.headers.set(k, v);
  return out;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const match = path.match(TOKEN);
    const returning = /^(?:\/f\/[^/]+)?\/api\/return\//.test(path);
    const pays = path.match(PAYS);
    const api = match?.[2] === 'api/s' || !!pays?.[1];
    if (request.method !== 'GET' && request.method !== 'HEAD' && !returning && !api) return new Response('Method not allowed', { status: 405 });
    const pic = path.match(PHOTO);
    if (pic) return withHeaders(await photo(env, pic[1], pic[2].split('.')[0]), PHOTO_HEADERS);
    if (path === '/photos/index.json') return withHeaders(await index(env), PHOTO_HEADERS);
    const noStore = { 'Cache-Control': 'no-store' };
    async function proxy(farm, key, submission, kind = 's') {
      if (request.method !== (submission ? 'POST' : 'GET')) return withHeaders(new Response(null, { status: 405 }), noStore);
      if (!env.SYNC) return withHeaders(new Response(null, { status: 503 }), noStore);
      try {
        // Never forward a browser's cookies, query string, referrer or authentication.
        const endpoint = 'https://sync' + farm + '/chef/' + kind + '/' + key;
        let options;
        if (submission) {
          if (request.headers.get('origin') !== url.origin ||
              request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') {
            return withHeaders(new Response(null, { status: 403 }), noStore);
          }
          const length = Number(request.headers.get('content-length') ?? 1);
          if (!Number.isSafeInteger(length) || length < 1 || length > 65536) {
            return withHeaders(new Response(null, { status: 413 }), noStore);
          }
          const reader = request.body?.getReader();
          const bytes = new Uint8Array(65536);
          let count = 0;
          while (reader) {
            const chunk = await reader.read();
            if (chunk.done) break;
            if (count + chunk.value.length > bytes.length) {
              reader.cancel().catch(() => {});
              return withHeaders(new Response(null, { status: 413 }), noStore);
            }
            bytes.set(chunk.value, count);
            count += chunk.value.length;
          }
          if (!count) return withHeaders(new Response(null, { status: 413 }), noStore);
          options = { method: 'POST', headers: { 'content-type': 'application/json' }, body: bytes.slice(0, count) };
        }
        const upstream = await env.SYNC.fetch(new Request(endpoint + (submission || ''), options));
        return withHeaders(upstream, noStore);
      } catch (_) {
        return withHeaders(new Response(null, { status: 503 }), noStore);
      }
    }
    if (pays?.[1]) return proxy('', pays[1], '/bills', 'i');
    if (api) return proxy(match[1] || '', match[3], match[4]);
    if (returning) {
      try {
        return withHeaders(await returnRoute(request, env, url, proxy), noStore);
      } catch (_) {
        return withHeaders(new Response(null, { status: 503 }), noStore);
      }
    }
    if (path === '/sample' || path.startsWith('/sample/')) {
      return withHeaders(new Response('This preview is retired. Open the private link from the farm.', { status: 410 }),
        { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain; charset=utf-8' });
    }
    if (path === '/' || pays || SHORT.test(path) || (match?.[2] === 'r' && !match[4])) {
      const page = await env.ASSETS.fetch(new Request(new URL('/', url), request));
      return withHeaders(page, { 'Cache-Control': 'no-store' });
    }
    return withHeaders(await env.ASSETS.fetch(request));
  },
};

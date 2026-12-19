// The chef link's own Worker: serves the chef's page and, from stage 2, each restaurant's snapshot by its link token.
//   /                 a page that names no restaurant
//   /sample           the page on the fixture (sample figures, marked as such)
//   /r/<token>        a restaurant's page; it reads /api/s/<token>
//   /api/s/<token>    stage 2: passed to the plan sync service's chef routes (#712) through a service binding.
//                     Until that binding exists it answers 503 and the page says it could not load.
//   /photos/<id>-1280.jpg, /photos/<id>-640.jpg, /photos/index.json   the photos, kept in R2 (photos.js)
// No farm data lives in this Worker or its files except the sample fixture.
import { PHOTO, photo, index } from './photos.js';
const HEADERS = {
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
  'X-Content-Type-Options': 'nosniff',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};
const TOKEN = /^(\/f\/[a-z0-9][a-z0-9-]{1,31})?\/(r|api\/s)\/([A-Za-z0-9_-]{43})(\/(?:batches|orders))?\/?$/;
function withHeaders(res, extra = {}) {
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries({ ...HEADERS, ...extra })) out.headers.set(k, v);
  return out;
}

// Nabai is supplied at 1222 pixels, below the 1280-pixel catalog threshold.
// Serve the approved original at its actual size, with no R2 or farm writes.
// Source page: https://trueleafmarket.com/products/cabbage-seeds-pak-choi-nabai-spring-hybrid
async function nabai() {
  try {
    const response = await fetch('https://cdn.shopify.com/s/files/1/2016/2681/files/cabbage-seeds-pak-choi-nabai-spring-hybrid-Comp.jpg?v=1762447132', {
      redirect: 'error', signal: AbortSignal.timeout(8000)
    });
    if (response.ok) {
      const bytes = await response.arrayBuffer();
      if (bytes.byteLength === 135628) {
        const sum = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
        const digest = Array.from(sum, v => v.toString(16).padStart(2, '0')).join('');
        if (digest === '299a30faee7ec8953dbce1e1a31e5f134be187f9ec06e5a78031327a5c0a5131') {
          return new Response(bytes, { headers: {
            'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=86400'
          } });
        }
      }
    }
  } catch (_) { /* Let the card show its fallback if the supplier is offline. */ }
  return new Response(null, { status: 503, headers: { 'Cache-Control': 'no-store' } });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const match = path.match(TOKEN);
    const submission = match?.[2] === 'api/s' && match[4];
    if (request.method !== 'GET' && request.method !== 'HEAD' && !submission) return new Response('Method not allowed', { status: 405 });
    if (path === '/nabai.jpg') return withHeaders(await nabai());
    const pic = path.match(PHOTO);
    if (pic) return withHeaders(await photo(env, pic[1], Number(pic[2])));
    if (path === '/photos/index.json') return withHeaders(await index(env));
    if (match?.[2] === 'api/s') {
      const noStore = { 'Cache-Control': 'no-store' };
      if (request.method !== (submission ? 'POST' : 'GET')) return withHeaders(new Response(null, { status: 405 }), noStore);
      if (!env.SYNC) return withHeaders(new Response(null, { status: 503 }), noStore);
      try {
        // Never forward a browser's cookies, query string, referrer or authentication.
        const endpoint = 'https://sync' + (match[1] || '') + '/chef/s/' + match[3];
        let options;
        if (submission) {
          if (request.headers.get('origin') !== url.origin ||
              request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') {
            return withHeaders(new Response(null, { status: 403 }), noStore);
          }
          const length = Number(request.headers.get('content-length'));
          if (!Number.isSafeInteger(length) || length < 1 || length > 65536) {
            return withHeaders(new Response(null, { status: 413 }), noStore);
          }
          options = { method: 'POST', headers: { 'content-type': 'application/json' }, body: await request.arrayBuffer() };
        }
        const upstream = await env.SYNC.fetch(new Request(endpoint + (submission || ''), options));
        return withHeaders(upstream, noStore);
      } catch (_) {
        return withHeaders(new Response(null, { status: 503 }), noStore);
      }
    }
    if (path === '/' || path === '/sample' || path === '/sample/' || (match?.[2] === 'r' && !match[4])) {
      const page = await env.ASSETS.fetch(new Request(new URL('/', url), request));
      return withHeaders(page, { 'Cache-Control': 'no-store' });
    }
    return withHeaders(await env.ASSETS.fetch(request));
  },
};

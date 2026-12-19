// The chef link's own Worker: serves the chef's page and, from stage 2, each restaurant's snapshot by its link token.
//   /                 a page that names no restaurant
//   /sample           the page on the fixture (sample figures, marked as such)
//   /r/<token>        a restaurant's page; it reads /api/s/<token>
//   /api/s/<token>    stage 2: passed to the plan sync service's chef routes (#712) through a service binding.
//                     Until that binding exists it answers 503 and the page says it could not load.
//   /photos/<id>-original, /photos/<id>-1280.jpg, /photos/<id>-640.jpg, /photos/index.json   the photos, kept in R2 (photos.js)
// No farm data lives in this Worker or its files except the sample fixture.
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
const TOKEN = /^\/(?:r|api\/s)\/([A-Za-z0-9_-]{16,64})\/?$/;

function withHeaders(res, extra = {}) {
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries({ ...HEADERS, ...extra })) out.headers.set(k, v);
  return out;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (request.method !== 'GET' && request.method !== 'HEAD' && !path.startsWith('/api/')) return new Response('Method not allowed', { status: 405 });
    const pic = path.match(PHOTO);
    if (pic) return withHeaders(await photo(env, pic[1], pic[2].split('.')[0]), PHOTO_HEADERS);
    if (path === '/photos/index.json') return withHeaders(await index(env), PHOTO_HEADERS);
    if (path.startsWith('/api/s/')) {
      const token = path.match(TOKEN)?.[1];
      if (!token) return withHeaders(Response.json({ error: 'not found' }, { status: 404 }));
      if (!env.SYNC) return withHeaders(Response.json({ error: 'not connected yet' }, { status: 503 }), { 'Cache-Control': 'no-store' });
      const upstream = await env.SYNC.fetch(new Request('https://sync/chef/s/' + token + url.search, request));
      return withHeaders(upstream, { 'Cache-Control': 'no-store' });
    }
    if (path === '/' || path === '/sample' || path === '/sample/' || TOKEN.test(path)) {
      const page = await env.ASSETS.fetch(new Request(new URL('/', url), request));
      return withHeaders(page, { 'Cache-Control': 'no-cache' });
    }
    return withHeaders(await env.ASSETS.fetch(request));
  },
};


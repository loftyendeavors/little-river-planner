import { kitchenPath, linkId } from './shortcut.js';

const route = /^(\/f\/[a-z0-9][a-z0-9-]{1,31})?\/api\/return\/([a-z0-9][a-z0-9-]{0,39})(?:\/([0-9a-f]{64})(\/(?:batches|orders|bills))?)?$/;
const cookie = '__Secure-lrf-return';
const age = 30 * 24 * 60 * 60;
const reply = (status, headers = {}) => new Response(null, { status, headers });

// The browser only sends this cookie to the named kitchen's return API.
// Pin reads and submissions to the original link even across open tabs.
export async function returnRoute(request, env, url, proxy) {
  const parts = url.pathname.match(route);
  if (!parts || url.protocol !== 'https:') return reply(404);
  const [, farm = '', name, id, batch] = parts;
  const method = request.method;
  const base = farm + '/api/return/' + name;
  const saved = (request.headers.get('cookie') || '').split(';')
    .map(v => v.trim()).filter(v => v.startsWith(cookie + '='));
  const key = saved.length === 1 ? saved[0].slice(cookie.length + 1) : '';
  const current = /^[A-Za-z0-9_-]{43}$/.test(key) ? await linkId(key) : '';
  const remember = value => ({
    'Set-Cookie': cookie + '=' + value + '; Path=' + base + '; Secure; HttpOnly; SameSite=Strict; Max-Age=' + (value ? age : 0)
  });
  if (method !== 'GET' && request.headers.get('origin') !== url.origin) return reply(403);
  if (method === 'PUT' && !id) {
    const invite = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(request.headers.get('authorization') || '')?.[1];
    if (!invite) return reply(400);
    if (saved.length && key !== invite) return reply(409);
    if (!env.SYNC) return reply(503);
    const check = await env.SYNC.fetch(new Request('https://sync' + farm + '/chef/s/' + invite));
    if (!check.ok) return reply(check.status === 410 ? 410 : 403);
    const { sheet } = await check.json();
    if (!sheet?.restaurant?.name || kitchenPath(sheet.restaurant.name) !== '/' + name) return reply(403);
    return reply(204, remember(invite));
  }
  if (!current) return reply(404);
  if (!id) {
    if (method !== 'GET' || request.headers.get('x-chef-return') !== '1') return reply(405);
    return Response.json({ id: current });
  }
  if (id !== current) return reply(404);
  if (method === 'DELETE' && !batch) return reply(204, remember(''));
  const result = await proxy(farm, key, batch);
  // Only a sheet read can distinguish a withdrawal from a temporary pause.
  if (method === 'GET' && !batch && result.status === 410) {
    const state = await result.clone().json().catch(() => null);
    if (state?.withdrawn) result.headers.set('Set-Cookie', remember('')['Set-Cookie']);
  }
  return result;
}

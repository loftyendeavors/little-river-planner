/* Little River Farm Planner — H1 controller run collector.
 *
 * This Worker has its own R2 bucket (RUNS). It never reads or writes the plan-sync bucket. A daily
 * read writes an immutable snapshot, then advances a small pointer only after every provider read
 * and snapshot write succeeds. Replays are deduplicated by provider event ID and controller.
 */
import { createHydrawiseProvider, ProviderError } from './lrf-h1-provider.js';

const PLANNERS = ['https://loftyendeavors.github.io'];
const DAY = 86400000, FIRST_DAYS = 30, OVERLAP_DAYS = 2, STATE = 'collector/state.json';
const isLocal = origin => /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
const allowedOrigin = origin => PLANNERS.includes(origin) || isLocal(origin);
const cors = origin => ({
  'access-control-allow-origin': origin && allowedOrigin(origin) ? origin : PLANNERS[0],
  'access-control-allow-headers': 'x-lrf-key', 'access-control-allow-methods': 'GET, OPTIONS',
  'access-control-max-age': '86400', 'cache-control': 'no-store', vary: 'origin',
});
const answer = (status, body, origin) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...cors(origin) } });
const eventKey = run => JSON.stringify([String(run.controller), String(run.providerId)]);
const minute = stamp => new Date(Math.floor(new Date(stamp).getTime() / 60000) * 60000).toISOString();
const linkKey = run => JSON.stringify([String(run.controller).trim().toLowerCase(), Number(run.station), minute(run.startedAt)]);
const validDate = value => typeof value === 'string' && Number.isFinite(Date.parse(value));
const stateBlank = () => ({ version: 1, snapshot: null, lastRead: null, retryAt: null });
async function readJson(bucket, key) {
  const object = await bucket.get(key);
  if (!object) return null;
  try { return await object.json(); } catch (_) { return null; }
}
async function readCurrent(bucket) {
  const state = { ...stateBlank(), ...(await readJson(bucket, STATE) || {}) };
  const snapshot = state.snapshot ? await readJson(bucket, state.snapshot) : null;
  return { state, snapshot: snapshot && snapshot.version === 1 ? snapshot : { version: 1, from: null, through: null, zones: [], runs: [] } };
}
const queryFrom = (state, now) => new Date(Math.max(now.getTime() - FIRST_DAYS * DAY, state.lastRead ? Date.parse(state.lastRead) - OVERLAP_DAYS * DAY : -Infinity)).toISOString();
const normalizedRun = run => {
  if (!run || !run.providerId || !run.controller || !Number.isInteger(Number(run.station)) || !validDate(run.startedAt) || !(Number(run.durationMinutes) >= 0)) return null;
  const copy = { ...run, providerId: String(run.providerId), controller: String(run.controller), station: Number(run.station), startedAt: new Date(run.startedAt).toISOString(), durationMinutes: Number(run.durationMinutes) };
  copy.startMinute = minute(copy.startedAt); copy.linkKey = linkKey(copy);
  return copy;
};
async function keepRetry(bucket, state, now, seconds) {
  const retryAt = new Date(now.getTime() + Math.max(1, seconds) * 1000).toISOString();
  await bucket.put(STATE, JSON.stringify({ ...state, retryAt }), { httpMetadata: { contentType: 'application/json' } });
  return retryAt;
}
export async function collect(env, provider, at = new Date()) {
  if (!env?.RUNS) throw new Error('RUNS binding is missing.');
  const current = await readCurrent(env.RUNS), now = new Date(at);
  if (!Number.isFinite(+now)) throw new Error('The collector clock is invalid.');
  if (current.state.retryAt && +new Date(current.state.retryAt) > +now) return { skipped: true, retryAt: current.state.retryAt };
  const from = queryFrom(current.state, now), through = now.toISOString();
  try {
    const zones = await provider.listZones();
    const incoming = (await provider.runsBetween(from, through)).map(normalizedRun).filter(Boolean);
    const byEvent = new Map((current.snapshot.runs || []).map(run => [eventKey(run), run]));
    for (const run of incoming) byEvent.set(eventKey(run), run);
    const runs = [...byEvent.values()].sort((a, b) => a.startedAt.localeCompare(b.startedAt) || eventKey(a).localeCompare(eventKey(b)));
    const snapshot = { version: 1, from: current.snapshot.from || from, through, zones, runs };
    const key = 'collector/read-' + through.replace(/[:.]/g, '-') + '-' + crypto.randomUUID() + '.json';
    await env.RUNS.put(key, JSON.stringify(snapshot), { httpMetadata: { contentType: 'application/json' } });
    await env.RUNS.put(STATE, JSON.stringify({ version: 1, snapshot: key, lastRead: through, retryAt: null }), { httpMetadata: { contentType: 'application/json' } });
    console.log(JSON.stringify({ message: 'controller read stored', at: through, from, received: incoming.length, kept: runs.length, zones: zones.length }));
    return { stored: true, lastRead: through, from, received: incoming.length, kept: runs.length };
  } catch (error) {
    if (error instanceof ProviderError && error.code === 'rate_limited') {
      const retryAt = await keepRetry(env.RUNS, current.state, now, error.retryAfter || 1800);
      console.error(JSON.stringify({ message: 'controller read rate limited', retryAt }));
      return { stored: false, rateLimited: true, retryAt };
    }
    console.error(JSON.stringify({ message: 'controller read failed', error: error instanceof Error ? error.message : String(error) }));
    throw error;
  }
}
async function sameSecret(provided, expected) {
  const bytes = value => crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(value || '')));
  const [a, b] = await Promise.all([bytes(provided), bytes(expected)]);
  const x = new Uint8Array(a), y = new Uint8Array(b); let different = 0;
  for (let i = 0; i < x.length; i++) different |= x[i] ^ y[i];
  return different === 0;
}
export function createCollector(providerFactory = env => createHydrawiseProvider(env)) {
  return {
    async fetch(request, env) {
      const url = new URL(request.url), origin = request.headers.get('origin') || '';
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
      if (request.method !== 'GET') return answer(405, { error: 'Only GET is supported.' }, origin);
      if (url.pathname === '/') return answer(200, { service: 'Little River controller collector', active: !!(env?.HYDRAWISE_USERNAME && env?.HYDRAWISE_PASSWORD), lastRead: (await readCurrent(env.RUNS)).state.lastRead }, origin);
      if (url.pathname !== '/v1/read') return answer(404, { error: 'Nothing here.' }, origin);
      if (!allowedOrigin(origin)) return answer(403, { error: 'This service only answers the planner.' }, origin);
      if (!env?.COLLECTOR_KEY || !(await sameSecret(request.headers.get('x-lrf-key'), env.COLLECTOR_KEY))) return answer(401, { error: 'The key is missing or wrong.' }, origin);
      const current = await readCurrent(env.RUNS);
      return answer(200, { version: 1, lastRead: current.state.lastRead, retryAt: current.state.retryAt, ...current.snapshot }, origin);
    },
    async scheduled(_event, env) { await collect(env, providerFactory(env), new Date()); },
  };
}

export { eventKey, linkKey, queryFrom, readCurrent };
export default createCollector();


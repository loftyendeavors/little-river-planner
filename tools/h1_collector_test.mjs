import assert from 'node:assert/strict';
import { createHydrawiseProvider, HYDRAWISE_QUERIES, ProviderError } from '../worker/lrf-h1-provider.js';
import { collect, createCollector, eventKey, linkKey, queryFrom, readCurrent } from '../worker/lrf-h1-collector.js';

const results = [], check = async (name, run) => {
  try { await run(); results.push('ok   ' + name); }
  catch (error) { results.push('FAIL ' + name + ' ' + (error?.stack || error)); process.exitCode = 1; }
};
class Bucket {
  constructor() { this.files = new Map(); this.uploaded = new Map(); this.fail = null; this.now = new Date(); }
  async get(key) { const text = this.files.get(key); return text == null ? null : { json: async () => JSON.parse(text) }; }
  async put(key, value) { if (this.fail === key || this.fail === '*') throw Error('write failed'); this.files.set(key, String(value)); this.uploaded.set(key, this.now); return { key }; }
  async list({ prefix }) {
    return { objects: [...this.uploaded].filter(([key]) => key.startsWith(prefix)).map(([key, uploaded]) => ({ key, uploaded })), truncated: false };
  }
  async delete(keys) { for (const key of keys) { this.files.delete(key); this.uploaded.delete(key); } }
}
const event = (id = 'event-1', start = '2026-07-14T10:00:00.000Z', extra = {}) => ({ providerId: id, controller: 'controller-1', station: 3, providerZoneId: 'zone-3', zoneName: 'Zone 3', startedAt: start, endedAt: new Date(Date.parse(start) + 30 * 60000).toISOString(), durationMinutes: 30, status: 'Completed', meteredGallons: null, ...extra });
const zone = { controller: 'controller-1', controllerName: 'Controller', providerZoneId: 'zone-3', station: 3, name: 'Zone 3' };
const standIn = (runs = [event()]) => ({ calls: [], async listZones() { this.calls.push(['zones']); return [zone]; }, async runsBetween(from, through) { this.calls.push(['runs', from, through]); return runs; } });

await check('provider source contains only named query documents and no GraphQL mutation', async () => {
  assert.deepEqual(Object.keys(HYDRAWISE_QUERIES).sort(), ['runs', 'zones']);
  for (const document of Object.values(HYDRAWISE_QUERIES)) { assert.match(document, /^query\s/); assert.doesNotMatch(document, /\bmutation\b/i); }
});
await check('Hydrawise provider sends only query documents and normalizes zones and completed runs', async () => {
  const sent = [];
  const fetcher = async (url, init) => {
    sent.push({ url, ...init, body: String(init.body || '') });
    if (String(url).includes('access-token')) return Response.json({ token_type: 'Bearer', access_token: 'test-token' });
    const body = JSON.parse(init.body); assert.match(body.query, /^query\s/); assert.doesNotMatch(body.query, /\bmutation\b/i);
    if (body.query.includes('CollectorZones')) return Response.json({ data: { me: { controllers: [{ id: 8, name: 'Controller', zones: [{ id: 12, name: 'Zone 3', number: { value: 3, label: 'Three' } }] }] } } });
    return Response.json({ data: { controller: { reports: { watering: [{ runEvent: { id: 'p-1', zone: { id: 12, name: 'Zone 3', number: { value: 3, label: 'Three' } }, reportedStartTime: { timestamp: 1784023200, value: 'Jul 14', timeZone: { name: 'America/New_York', offset: -240 } }, reportedEndTime: { timestamp: 1784025000, value: 'Jul 14' }, reportedDuration: 1800, reportedStatus: { value: 1, label: 'Normal' }, reportedWaterUsage: { value: 163.2, unit: 'gal' }, reportedStopReason: { finishedNormally: true, description: [] } } }] } } } });
  };
  const provider = createHydrawiseProvider({ HYDRAWISE_CLIENT_ID: 'client', HYDRAWISE_CLIENT_SECRET: 'client-secret', HYDRAWISE_USERNAME: 'user', HYDRAWISE_PASSWORD: 'password' }, fetcher);
  assert.equal((await provider.listZones())[0].station, 3);
  const [run] = await provider.runsBetween('2026-07-14T00:00:00.000Z', '2026-07-15T00:00:00.000Z');
  assert.equal(run.providerId, 'p-1'); assert.equal(run.durationMinutes, 30); assert.equal(run.meteredGallons, 163.2); assert.equal(run.offsetMinutes, -240);
  assert.equal(sent.filter(x => x.url.includes('/graph')).length, 2); assert.ok(sent.every(x => x.method === 'POST'));
});
await check('Hydrawise provider preserves Retry-After and never turns a throttled read into a partial result', async () => {
  let calls = 0;
  const provider = createHydrawiseProvider({ HYDRAWISE_CLIENT_ID: 'c', HYDRAWISE_CLIENT_SECRET: 's', HYDRAWISE_USERNAME: 'u', HYDRAWISE_PASSWORD: 'p' }, async url => {
    if (!calls++) return Response.json({ token_type: 'Bearer', access_token: 't' });
    return new Response('{}', { status: 429, headers: { 'retry-after': '120' } });
  });
  await assert.rejects(provider.listZones(), error => error instanceof ProviderError && error.code === 'rate_limited' && error.retryAfter === 120);
});
await check('the first controller read is capped at 30 days and later reads use a bounded overlap', async () => {
  const now = new Date('2026-08-01T12:00:00.000Z');
  assert.equal(queryFrom({ lastRead: null }, now), '2026-07-02T12:00:00.000Z');
  assert.equal(queryFrom({ lastRead: '2026-07-31T12:00:00.000Z' }, now), '2026-07-29T12:00:00.000Z');
  assert.equal(queryFrom({ lastRead: '2026-01-01T00:00:00.000Z' }, now), '2026-07-02T12:00:00.000Z');
});
await check('a replayed provider event is stored once and keeps the controller, station and start minute link', async () => {
  const env = { RUNS: new Bucket() }, provider = standIn();
  await collect(env, provider, new Date('2026-07-15T12:00:00.000Z'));
  await collect(env, provider, new Date('2026-07-16T12:00:00.000Z'));
  const current = await readCurrent(env.RUNS);
  assert.equal(current.snapshot.runs.length, 1); assert.equal(current.snapshot.runs[0].startMinute, '2026-07-14T10:00:00.000Z');
  assert.equal(current.snapshot.runs[0].linkKey, linkKey(event())); assert.equal(eventKey(current.snapshot.runs[0]), '["controller-1","event-1"]');
});
await check('a run seen at 12 minutes is held until it ends and is then stored at 30 minutes', async () => {
  const env = { RUNS: new Bucket() }, start = '2026-07-14T10:00:00.000Z';
  const running = [event('missing end', start, { endedAt: null, durationMinutes: 12 }), event('future end', start, { durationMinutes: 12 })];
  await collect(env, standIn(running), new Date('2026-07-14T10:12:00.000Z'));
  assert.deepEqual((await readCurrent(env.RUNS)).snapshot.runs, []);
  await collect(env, standIn(running.map(run => event(run.providerId, start))), new Date('2026-07-15T10:12:00.000Z'));
  assert.deepEqual((await readCurrent(env.RUNS)).snapshot.runs.map(run => run.durationMinutes), [30,30]);
});
await check('the collector retains 30 days of runs and prunes unreferenced snapshots older than seven days', async () => {
  const bucket = new Bucket(), env = { RUNS: bucket };
  bucket.now = new Date('2026-07-15T12:00:00.000Z');
  await collect(env, standIn(), bucket.now);
  const first = (await readCurrent(bucket)).state.snapshot;
  bucket.now = new Date('2026-08-15T12:00:00.000Z');
  await collect(env, standIn([event('recent', '2026-08-14T10:00:00.000Z')]), bucket.now);
  const { state, snapshot } = await readCurrent(bucket);
  assert.deepEqual(snapshot.runs.map(run => run.providerId), ['recent']);
  assert.equal(snapshot.from, '2026-07-16T12:00:00.000Z');
  // A reader that saw the old pointer just before it changed can still fetch its snapshot.
  assert.ok(await bucket.get(first));
  assert.ok(await bucket.get(state.snapshot));
  bucket.now = new Date('2026-08-16T12:00:00.000Z');
  await collect(env, standIn([]), bucket.now);
  assert.equal(await bucket.get(first), null);
});
await check('the read route serves a two-day overlap before a caller cursor and a capped backfill without one', async () => {
  const env = { RUNS: new Bucket(), COLLECTOR_KEY: 'k'.repeat(24) }, worker = createCollector();
  const events = [event(), event('overlap', '2026-07-28T10:00:00.000Z'), event('latest', '2026-07-29T10:00:00.000Z')];
  await collect(env, standIn(events), new Date('2026-07-30T12:00:00.000Z'));
  const get = suffix => worker.fetch(new Request('https://collector.example/v1/read' + suffix, { headers: { origin: 'https://loftyendeavors.github.io', 'x-lrf-key': env.COLLECTOR_KEY } }), env);
  const recent = await (await get('?since=2026-07-29T12:00:00.000Z')).json();
  assert.equal(recent.from, '2026-07-27T12:00:00.000Z');
  assert.deepEqual(recent.runs.map(run => run.providerId), ['overlap', 'latest']);
  assert.equal((await (await get('')).json()).runs.length,3);
  assert.equal((await get('?since=invalid')).status,400);
});
await check('two events in one minute remain distinct by provider event ID', async () => {
  const env = { RUNS: new Bucket() }, provider = standIn([event('a'), event('b', '2026-07-14T10:00:40.000Z')]);
  await collect(env, provider, new Date('2026-07-15T12:00:00.000Z'));
  const runs = (await readCurrent(env.RUNS)).snapshot.runs;
  assert.equal(runs.length, 2); assert.equal(runs[0].linkKey, runs[1].linkKey); assert.notEqual(eventKey(runs[0]), eventKey(runs[1]));
});
await check('a failed provider refresh leaves the last successful read and its runs in place', async () => {
  const env = { RUNS: new Bucket() };
  await collect(env, standIn(), new Date('2026-07-15T12:00:00.000Z'));
  const before = await readCurrent(env.RUNS), failed = { async listZones() { throw Error('offline'); }, async runsBetween() { return []; } };
  await assert.rejects(collect(env, failed, new Date('2026-07-16T12:00:00.000Z')), /offline/);
  const after = await readCurrent(env.RUNS);
  assert.equal(after.state.lastRead, before.state.lastRead); assert.deepEqual(after.snapshot.runs, before.snapshot.runs);
});
await check('a failed pointer write cannot expose a snapshot as the completed read', async () => {
  const env = { RUNS: new Bucket() };
  await collect(env, standIn(), new Date('2026-07-15T12:00:00.000Z'));
  const before = await readCurrent(env.RUNS); env.RUNS.fail = 'collector/state.json';
  await assert.rejects(collect(env, standIn([event('next')]), new Date('2026-07-16T12:00:00.000Z')), /write failed/);
  env.RUNS.fail = null; const after = await readCurrent(env.RUNS);
  assert.equal(after.state.lastRead, before.state.lastRead); assert.deepEqual(after.snapshot.runs, before.snapshot.runs);
});
await check('a rate limit is retained without advancing lastRead and suppresses reads until Retry-After', async () => {
  const env = { RUNS: new Bucket() }, limited = { async listZones() { throw new ProviderError('rate_limited', 'slow', 120); }, async runsBetween() { throw Error('not reached'); } };
  const first = await collect(env, limited, new Date('2026-07-15T12:00:00.000Z'));
  assert.equal(first.retryAt, '2026-07-15T12:02:00.000Z'); assert.equal((await readCurrent(env.RUNS)).state.lastRead, null);
  const skipped = await collect(env, standIn(), new Date('2026-07-15T12:01:00.000Z')); assert.equal(skipped.skipped, true);
});
await check('the read route is authenticated, read-only and says when no controller read exists', async () => {
  const env = { RUNS: new Bucket(), COLLECTOR_KEY: 'k'.repeat(24) }, worker = createCollector(() => standIn());
  let response = await worker.fetch(new Request('https://collector.example/v1/read', { headers: { origin: 'https://loftyendeavors.github.io' } }), env); assert.equal(response.status, 401);
  response = await worker.fetch(new Request('https://collector.example/v1/read', { headers: { origin: 'https://loftyendeavors.github.io', 'x-lrf-key': env.COLLECTOR_KEY } }), env);
  const body = await response.json(); assert.equal(response.status, 200); assert.equal(body.lastRead, null); assert.deepEqual(body.runs, []);
  response = await worker.fetch(new Request('https://collector.example/v1/read', { method: 'POST', headers: { origin: 'https://loftyendeavors.github.io', 'x-lrf-key': env.COLLECTOR_KEY } }), env); assert.equal(response.status, 405);
});

console.log(results.join('\n')); console.log(results.filter(x => x.startsWith('ok')).length + ' of ' + results.length + ' passed');

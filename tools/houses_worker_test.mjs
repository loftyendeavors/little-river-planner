// The greenhouse routes of the plan sync service (/houses), exercised in Node against a stand-in bucket and a stand-in Houses Worker.
// No controller, account or key of any grower is used or named here.
import worker from '../worker/lrf-plan-sync.js';
import { fakeBucket } from './fake_r2.mjs';
import { readFileSync } from 'node:fs';

const KEY = 'correct horse battery', FRIEND = 'meadow green radish four', SITE = 'https://loftyendeavors.github.io', base = 'https://sync.example/';
const results = [];
let finished = false;
const check = (name, ok, detail) => {
  results.push((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(detail)));
  if (!ok) process.exitCode = 1;
};
process.on('exit', () => {
  // a promise that never settles ends Node early and quietly: the checks after it were not run, and that is a failure
  if (!finished) results.push('FAIL every check was run');
  console.log(results.join('\n'));
  console.log(results.filter(x => x.startsWith('ok')).length + ' of ' + results.length + ' passed');
});
process.on('uncaughtException', error => {
  results.push('FAIL the test ran to its end ' + JSON.stringify(String(error && error.stack || error).slice(0, 300)));
  process.exitCode = 1;
  process.exit();
});

const STORED = {
  status: { version: '0.7.1', writesEnabled: false, lastRead: '2026-12-15T22:30:11.511Z' },
  houses: { a: { house: 'a', name: 'North house', t: 58, setF: 38 }, b: null },
  hours: [{ date: '2026-12-14', hour: 5, t: 41 }],
  night: { date: '2026-12-14', complete: true, lowF: 37 },
  weather: { readAt: '2026-12-15T22:00:00Z', hours: [] }
};
/** A signed-in planner, the service, and a stand-in Houses Worker that notes what it is asked. */
async function make(bound = true) {
  const { bucket, log } = fakeBucket(), asked = [];
  const houses = { answer: what => ({ ok: true, data: STORED[what] }), read: async (what, ask, ...more) => { asked.push({ what, ask, more }); return houses.answer(what, ask); } };
  const env = { PLAN: bucket, SYNC_KEY: KEY, SYNC_FARMS: JSON.stringify({ meadow: FRIEND }), ...(bound ? { HOUSES: houses } : {}) };
  const ask = async (path, { method = 'GET', token, origin = SITE, body } = {}) => {
    const headers = { ...(origin ? { origin } : {}), ...(token ? { authorization: 'Bearer ' + token } : {}) };
    const response = await worker.fetch(new Request(base + path, { method, headers, body }), env), text = await response.text();
    let data = null;
    try { data = JSON.parse(text); } catch (_) { data = null; }
    return { status: response.status, text, data };
  };
  const signIn = async (farm, key) => (await ask(farm + 'login', { method: 'POST', body: JSON.stringify({ key }) })).data.token;
  return { ask, asked, houses, log, token: await signIn('', KEY), friend: await signIn('f/meadow/', FRIEND) };
}
const READS = ['status', 'now', 'weather', 'hours?house=a&date=2026-12-14&key=other', 'night?house=a&date=2026-12-14'].map(x => 'houses/' + x);

// ── who is answered ──
let w = await make();
let got = [];
for (const path of READS) {
  got.push((await w.ask(path)).status);
  got.push((await w.ask(path, { token: w.friend })).status);
}
check('the greenhouses are not shown without the owner\'s own sign-in', got.every(s => s === 401) && w.asked.length === 0, got);
got = [];
for (const path of READS) got.push((await w.ask(path, { token: w.token, origin: 'https://someone-else.example' })).status);
check('nor to another website', got.every(s => s === 403) && w.asked.length === 0, got);
got = [];
for (const path of READS) got.push((await w.ask('f/meadow/' + path, { token: w.friend })).status);
check('a friend signed in to their own farm gets nothing at its /houses/ addresses', got.every(s => s === 404) && w.asked.length === 0, got);

// ── what is read ──
const before = w.log.length;
const all = {};
for (const path of READS) all[path.slice(7).split('?')[0]] = await w.ask(path, { token: w.token });
check('each address gives its own reading, as the Houses Worker gives it', Object.values(all).every(x => x.status === 200) && all.status.data.configured === true && all.status.data.writesEnabled === false && all.now.data.a.t === 58
  && all.weather.data.readAt === STORED.weather.readAt && all.hours.data[0].t === 41 && all.night.data.lowF === 37, all);
const told = w.asked.map(x => [x.what, x.ask, x.more]);
check('the house and the day are passed on, and nothing else: no token, no other word of the address', JSON.stringify(told) === JSON.stringify([['status', {}, []], ['houses', {}, []], ['weather', {}, []], ['hours', { house: 'a', date: '2026-12-14' }, []], ['night', { house: 'a', date: '2026-12-14' }, []]]), told);
check('reading asks nothing of the bucket and keeps nothing in it', w.log.length === before, w.log.slice(before));

// ── nothing here can change a house ──
w = await make();
got = [];
for (const method of ['POST', 'PUT', 'DELETE']) for (const path of READS) got.push((await w.ask(path, { method, token: w.token, ...(method === 'DELETE' ? {} : { body: '{}' }) })).status);
for (const name of ['approve', 'propose', 'approve_change', 'hold', 'refresh', 'houses', 'changes', 'constructor', '__proto__', 'toString', 'now/x']) got.push((await w.ask('houses/' + name, { token: w.token })).status);
check('no other method and no other address reaches the Houses Worker', got.every(s => s === 404) && w.asked.length === 0, got);

// ── when it cannot answer ──
w.houses.answer = () => ({ ok: false, status: 400, error: 'Name the house: a, b or glass.' });
let r = await w.ask('houses/hours?house=zz', { token: w.token });
check('a house that is not one is said so', r.status === 400 && /Name the house/.test(r.data.error), r);
got = [];
for (const answer of [() => { throw new Error('sign-in failed for grower@example.com'); }, () => null, () => ({ ok: false, status: 500, error: 'grower@example.com' }), () => ({ status: 200, data: 'grower@example.com' }), () => ({ ok: true, data: 'grower@example.com' }), () => ({ ok: true }), () => ({ ok: true, data: { error: { at: 'x', error: 'lookup failed for api.example.com' } } })]) {
  w.houses.answer = answer;
  got.push(await w.ask('houses/now', { token: w.token }));
}
check('a failure there is a failure here, in words of this service\'s own', got.every(x => x.status === 502 && x.data.error && !/example\.com/.test(x.text)), got);
const realTimeout = globalThis.setTimeout, waits = [];
globalThis.setTimeout = (run, ms) => { waits.push(ms); return realTimeout(run, 5); };
w.houses.answer = () => new Promise(() => {});
r = await w.ask('houses/now', { token: w.token });
globalThis.setTimeout = realTimeout;
check('one that never answers is given up on', r.status === 502 && waits.length === 1 && waits[0] <= 15000, { r, waits });

// ── not joined ──
w = await make(false);
r = await w.ask('houses/status', { token: w.token });
check('with no Houses Worker joined the service says so, and the rest of it works as before', r.status === 200 && r.data.configured === false && (await w.ask('houses/now', { token: w.token })).status === 503 && (await w.ask('state', { token: w.token })).status === 200, r);
check('its front page says which it is', /HOUSES: no/.test((await w.ask('', { origin: '' })).text) && /HOUSES: yes/.test((await (await make()).ask('', { origin: '' })).text));

// ── the file it is put up with ──
// A deploy replaces the live service's settings with this file: a binding missing here is taken off the service that holds the plan.
const file = readFileSync(new URL('../worker/lrf-plan-sync.wrangler.jsonc', import.meta.url), 'utf8');
const set = JSON.parse(file.replace(/^\s*\/\/.*$/gm, ''));
check('the deploy file keeps the plan\'s bucket, the greenhouse link that only reads, and the minute\'s read',
  set.name === 'lrf-plan-sync' && set.main === 'lrf-plan-sync.js' && JSON.stringify(set.r2_buckets) === '[{"binding":"PLAN","bucket_name":"lrf-plan"}]'
  && JSON.stringify(set.services) === '[{"binding":"HOUSES","service":"houses-headgrower","entrypoint":"PlannerReads"}]' && JSON.stringify(set.triggers) === '{"crons":["* * * * *"]}', set);
check('and declares no variable, so a deploy changes none set in the dashboard', set.keep_vars === true && !('vars' in set), set);
check('and keeps traces off: a trace would record the Hydrawise key, which goes in an address', set.observability.traces.enabled === false, set.observability);
finished = true;

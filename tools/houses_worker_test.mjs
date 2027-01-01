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
  history: { house: 'a', date: '2026-12-14', samples: Array.from({ length: 12 }, (_, i) => ({ createdAt: Date.UTC(2026, 11, 14, 8, i * 2), ct1: 62 })), reference: [] },
  season: { house: 'a', from: '2026-04-01', to: '2026-11-30', days: [{ date: '2026-04-02', reference: [{ source: 'house-day-v2', metrics: { night: 61 } }] }] },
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
    return { status: response.status, text, data, cache: response.headers.get('cache-control') };
  };
  const signIn = async (farm, key) => (await ask(farm + 'login', { method: 'POST', body: JSON.stringify({ key }) })).data.token;
  return { ask, asked, houses, log, bucket, token: await signIn('', KEY), friend: await signIn('f/meadow/', FRIEND) };
}
const READS = ['status', 'now', 'weather', 'hours?house=a&date=2026-12-14&key=other', 'night?house=a&date=2026-12-14', 'history?house=a&date=2026-12-14&read=other', 'season?house=a&from=2026-04-01&to=2026-11-30&date=2026-12-14&key=other'].map(x => 'houses/' + x);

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
check('the house and the day are passed on, and nothing else: no token, no other word of the address', JSON.stringify(told) === JSON.stringify([['status', {}, []], ['houses', {}, []], ['weather', {}, []], ['hours', { house: 'a', date: '2026-12-14' }, []], ['night', { house: 'a', date: '2026-12-14' }, []], ['history', { house: 'a', date: '2026-12-14' }, []], ['season', { house: 'a', from: '2026-04-01', to: '2026-11-30' }, []]]), told);
check('reading asks nothing of the bucket and keeps nothing in it', w.log.length === before, w.log.slice(before));

check('only the requested private day, never cached', all.history.cache === 'no-store' && all.history.data?.samples?.length === 12 && all.history.data.date === '2026-12-14');
const historyPath = 'houses/history?house=a&date=2026-12-14';
const owner = { token: w.token };
const calls = w.asked.length;
const invalid = await Promise.all(['houses/history', 'houses/history?house=b&date=2026-02-30', historyPath + '&house=b', historyPath + '&date=2026-12-15'].map(path => w.ask(path, owner)));
check('history requires one house and one real day before the service is called', invalid.every(x => x.status === 400) && w.asked.length === calls);
for (const wrong of [{ house: 'b' }, { date: '2026-12-15' }, { samples: {} }]) {
  w.houses.answer = () => ({ ok: true, data: { ...STORED.history, ...wrong } });
  const result = await w.ask(historyPath, owner);
  check('a mismatched ' + Object.keys(wrong)[0] + ' cannot return another day', result.status === 502 && !result.data?.samples);
}

w = await make();
const seasonPath = 'houses/season?house=a&from=2026-04-01&to=2026-11-30', signed = { token: w.token };
const badSeason = await Promise.all(['houses/season', 'houses/season?house=c&from=2026-04-01&to=2026-11-30', 'houses/season?house=a&from=2026-11-30&to=2026-04-01', 'houses/season?house=a&from=2026-02-30&to=2026-11-30',
  'houses/season?house=a&from=2025-01-01&to=2026-11-30', 'houses/season?house=a&from=2026-04-01', seasonPath + '&house=b', seasonPath + '&to=2026-12-01'].map(path => w.ask(path, signed)));
check('a season needs one house and two real days in order, within a year, before the service is called', badSeason.every(x => x.status === 400) && w.asked.length === 0, badSeason.map(x => x.status));
const season = await w.ask(seasonPath, signed);
check('a season comes a day at a time, never cached', season.status === 200 && season.cache === 'no-store' && season.data.days[0].reference[0].metrics.night === 61, season);
for (const [name, wrong] of Object.entries({ 'another house': { house: 'b' }, 'other dates': { from: '2026-01-01' }, 'a day outside it': { days: [{ date: '2025-12-31', reference: [] }] }, 'no list of days': { days: {} } })) {
  w.houses.answer = () => ({ ok: true, data: { ...STORED.season, ...wrong } });
  check('a season answered with ' + name + ' is refused', (await w.ask(seasonPath, signed)).status === 502);
}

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

// ── a change ──
/** The same, with a stand-in for the entrypoint that takes changes: it notes each call and gives `answers[call]`. */
async function sender(answers = {}, changes = true) {
  const w = await make(), sent = [], kept = [];
  const take = call => async (...ask) => { sent.push([call, ...ask]); const a = answers[call]; return typeof a === 'function' ? a(...ask) : a; };
  const env = { PLAN: w.bucket, SYNC_KEY: KEY, SYNC_FARMS: JSON.stringify({ meadow: FRIEND }), HOUSES: { read: async () => ({ ok: true, data: { ...STORED.status, changes } }) }, HOUSES_SEND: { settings: take('settings'), propose: take('propose'), approve: take('approve') } };
  const ask = async (path, { method = 'GET', token, origin = SITE, body } = {}) => {
    const headers = { origin, ...(token ? { authorization: 'Bearer ' + token } : {}) };
    const response = await worker.fetch(new Request(base + path, { method, headers, body }), env, { waitUntil: p => kept.push(p) }), text = await response.text();
    let data = null;
    try { data = JSON.parse(text); } catch (_) { data = null; }
    return { status: response.status, text, data, cache: response.headers.get('cache-control') };
  };
  return { ask, sent, kept, env, token: w.token, friend: w.friend };
}
const CHANGE = { house: 'a', changes: [{ key: 'prog1', value: { daysp: 40 } }], reason: 'Set from the planner’s Climate page' }, post = more => ({ method: 'POST', body: JSON.stringify(CHANGE), ...more });
let s = await sender({ settings: { ok: true, data: { house: 'a', run: false } }, propose: { ok: true, data: { ok: true, say: 'day 38 to 40', confirm: 'a prog1=daysp:40', change: { id: 'c1' } } }, approve: { ok: true, data: { ok: true, note: 'Read back.', change: { status: 'done' } } } });
got = [await s.ask('houses/propose', post()), await s.ask('houses/propose', post({ token: s.friend })), await s.ask('f/meadow/houses/propose', post({ token: s.friend })), await s.ask('f/meadow/houses/settings?house=a', { token: s.friend }), await s.ask('houses/approve', post({ token: s.token, origin: 'https://someone-else.example' })), await s.ask('houses/settings?house=a')];
check('a change is taken from the owner\'s own sign-in on the planner\'s own page, and from nobody else', got.map(x => x.status).join() === '401,401,404,404,403,401' && s.sent.length === 0, got);
got = [await s.ask('houses/settings?house=a&key=other', { token: s.token }), await s.ask('houses/propose', post({ token: s.token })), await s.ask('houses/approve', { method: 'POST', token: s.token, body: '{"id":"c1","confirm":"a prog1=daysp:40"}' })];
check('settings, a change written out and a change sent each go to the greenhouse service as they are, and its answer comes back', got.every(x => x.status === 200) && got[0].data.run === false && got[1].data.say === 'day 38 to 40' && got[2].data.change.status === 'done'
  && JSON.stringify(s.sent) === JSON.stringify([['settings', { house: 'a' }], ['propose', CHANGE], ['approve', { id: 'c1', confirm: 'a prog1=daysp:40' }]]), [got, s.sent]);
// waitUntil holds the Worker for at most 30 s after the browser goes (not the 100 s a send is allowed); check that only approve hands its own promise to waitUntil, a timed-out send returns 502 while that promise stays pending and settles cleanly, and a cut-short send with part: true comes through intact
let cutShort;
const sendWaits = [];
globalThis.setTimeout = (run, ms) => { sendWaits.push(ms); return realTimeout(run, 5); };
const slow = await sender({ approve: () => new Promise((_, reject) => { cutShort = reject; }) });
const timed = await slow.ask('houses/approve', { method: 'POST', token: slow.token, body: '{"id":"c1","confirm":"a shut"}' });
globalThis.setTimeout = realTimeout;
let settled = false;
const held = slow.kept.length === 1 && slow.kept[0].then(() => { settled = true; });
await Promise.resolve();
const pendingAfterTimeout = !settled;
cutShort(new Error('cancelled after 30 s'));
await held;
check('only a send registers with waitUntil (up to its 30 s grace), a timed-out send returns 502 and its kept promise settles cleanly',
  s.kept.length === 1 && timed.status === 502 && sendWaits.length === 1 && sendWaits[0] === 100000 && slow.kept.length === 1 && pendingAfterTimeout && settled,
  { keptOnThree: s.kept.length, timed, sendWaits, slowKept: slow.kept.length, pendingAfterTimeout, settled });
const partBody = { ok: false, part: true, note: 'Closed Vent C; Vent D and Louvers did not go.', change: { status: 'failed' } };
const partOk = await sender({ approve: { ok: true, data: partBody } });
const partErr = await sender({ approve: { ok: false, status: 502, data: partBody } });
got = [await partOk.ask('houses/approve', { method: 'POST', token: partOk.token, body: '{"id":"c1","confirm":"a shut"}' }), await partErr.ask('houses/approve', { method: 'POST', token: partErr.token, body: '{"id":"c1","confirm":"a shut"}' })];
check('a cut-short send (part: true) comes back as 200 with its note so the page shows Partly sent, never a generic 502 or Not sent',
  got.every(x => x.status === 200 && x.data.part === true && x.data.ok === false && x.data.note === partBody.note && x.data.change.status === 'failed'), got);
s.sent.length = 0;
got = [await s.ask('houses/propose', { token: s.token }), await s.ask('houses/approve', { token: s.token }), await s.ask('houses/settings?house=a', post({ token: s.token })), await s.ask('houses/approve', post({ method: 'PUT', token: s.token }))];
check('looking at an address never sends anything', got.every(x => x.status === 404) && s.sent.length === 0, got);
got = [];
for (const body of ['', 'no', '[]', 'null', '"a"', JSON.stringify({ ...CHANGE, reason: 'x'.repeat(9000) })]) got.push((await s.ask('houses/propose', { method: 'POST', token: s.token, body })).status);
check('what is not a change is refused before it is passed on', got.every(x => x === 400) && s.sent.length === 0, got);
check('the buttons are offered when the greenhouse service says so', (await s.ask('houses/status', { token: s.token })).data.changes === true && (await (async () => { const q = await sender({}, false); return q.ask('houses/status', { token: q.token }); })()).data.changes === false);
delete s.env.HOUSES_SEND;
check('and never where a change has nowhere to go', (await s.ask('houses/status', { token: s.token })).data.changes === false && (await s.ask('houses/propose', post({ token: s.token }))).status === 409);
s = await sender({ propose: { ok: false, status: 409, error: 'Freeze guard.' }, approve: () => { throw new Error('grower@example.com'); }, settings: { ok: false, status: 502, error: 'grower@example.com' } });
got = [await s.ask('houses/propose', post({ token: s.token })), await s.ask('houses/approve', post({ token: s.token })), await s.ask('houses/settings?house=a', { token: s.token })];
check('a refusal is in the greenhouse service\'s words; a failure is this service\'s own, and is not called a refusal', got[0].status === 409 && got[0].data.error === 'Freeze guard.' && got[1].status === 502 && got[2].status === 502 && !/example\.com/.test(JSON.stringify(got)), got);

// ── the file it is put up with ──
// A deploy replaces the live service's settings with this file: a binding missing here is taken off the service that holds the plan.
const file = readFileSync(new URL('../worker/lrf-plan-sync.wrangler.jsonc', import.meta.url), 'utf8');
const set = JSON.parse(file.replace(/^\s*\/\/.*$/gm, ''));
check('the deploy file keeps the plan\'s bucket, the greenhouse link that only reads and the one that takes a change, and the minute\'s read',
  set.name === 'lrf-plan-sync' && set.main === 'lrf-plan-sync.js' && JSON.stringify(set.r2_buckets) === '[{"binding":"PLAN","bucket_name":"lrf-plan"}]'
  && JSON.stringify(set.services) === '[{"binding":"ORDERS","service":"lrf-orders"},{"binding":"MESSAGES","service":"lrf-messages"},{"binding":"HOUSES","service":"houses-headgrower","entrypoint":"PlannerReads"},{"binding":"HOUSES_SEND","service":"houses-headgrower","entrypoint":"PlannerChanges"}]' && JSON.stringify(set.triggers) === '{"crons":["* * * * *"]}', set);
check('and declares only the variables that are not set in the dashboard, so a deploy changes none that is: the farm at the root asks before anything is joined, and signing in by mail and Google is open',
  set.keep_vars === true && set.vars.OWN_FARM_SAVES_ITSELF === '0' && set.vars.SIGNIN_OPEN === '1' && set.vars.SIGNIN_FROM === 'code@planner.farmerjosh.com' && /^\d+-[a-z0-9]+\.apps\.googleusercontent\.com$/.test(set.vars.GOOGLE_CLIENT) && Object.keys(set.vars).length === 4, set);
check('and keeps traces off: a trace would record the Hydrawise key, which goes in an address', set.observability.traces.enabled === false, set.observability);
finished = true;

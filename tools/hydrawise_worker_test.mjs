// The irrigation routes of the plan sync service (/hw), exercised in Node against a stand-in bucket and a stand-in Hydrawise.
// No controller, account or key of any grower is used or named here.
import worker from '../worker/lrf-plan-sync.js';
import { fakeBucket } from './fake_r2.mjs';
import { fakeD1 } from './fake_d1.mjs';
import { likeCloudflare } from './edge_fetch.mjs';
import { readFileSync } from 'node:fs';

const KEY = 'correct horse battery', HWKEY = 'hw-secret-key-000', SITE = 'https://loftyendeavors.github.io', base = 'https://sync.example/';
let finished = false;
const results = [], check = (name, ok, detail) => { results.push((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(detail))); if (!ok) process.exitCode = 1; };
process.on('exit', () => {
  if (!finished) {
    results.push('FAIL every check was run');
    process.exitCode = 1;
  }
  console.log(results.join('\n'));
  console.log(results.filter(x => x.startsWith('ok')).length + ' of ' + results.length + ' passed');
});
process.on('uncaughtException', error => { results.push('FAIL the test ran to its end ' + JSON.stringify(String(error && error.stack || error).slice(0, 300))); process.exitCode = 1; process.exit(); });
let clock = Date.UTC(2026, 6, 15, 10, 0, 0);
Date.now = () => clock;
const later = seconds => { clock += seconds * 1000; }, epoch = () => Math.floor(clock / 1000);

// ── a stand-in Hydrawise: two controllers, three stations; a station runs when told to, or when its schedule comes due ──
function hydrawise() {
  const hw = { asked: [], away: new Set(), limit: false, badKey: false, refuse: false, moved: false,
    controllers: [{ controller_id: 11, name: 'Barn clock' }, { controller_id: 22, name: 'Tunnel clock' }],
    relays: { 11: [{ relay_id: 101, relay: 1, name: 'North zone', next: null, run: 0, until: 0 }, { relay_id: 102, relay: 2, name: 'South zone', next: null, run: 0, until: 0 }], 22: [{ relay_id: 201, relay: 1, name: 'Tunnel', next: null, run: 0, until: 0 }] } };
  hw.schedule = (id, inSeconds, length) => { for (const list of Object.values(hw.relays)) for (const r of list) if (r.relay_id === id) { r.next = epoch() + inSeconds; r.run = length; } };
  const step = r => { const now = epoch(); if (r.next != null && now >= r.next && !r.until) { r.until = r.next + r.run; r.next = null; } if (r.until && now >= r.until) r.until = 0; };
  hw.fetch = async address => {
    const url = new URL(address), q = Object.fromEntries(url.searchParams), page = url.pathname.split('/').pop();
    hw.asked.push({ page, at: epoch(), ...q });
    if (hw.hold && hw.hold.page === page) { const gate = hw.hold; hw.hold = null; gate.held(); await gate.go; }   // this one call waits until it is let go
    const answer = (body, status = 200) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
    if (hw.limit) return answer('Too many requests', 429);
    if (hw.moved) return new Response(JSON.stringify({ controllers: [{ controller_id: 99, name: 'Not his clock' }] }), { status: 302, headers: { location: 'https://somewhere-else.example/' } });
    if (hw.badKey || q.api_key !== HWKEY) return answer('API key not valid', 404);
    if (page === 'customerdetails.php') return answer({ controller_id: 11, customer_id: 1, controllers: hw.controllers.map(c => ({ ...c, last_contact: 'Unknown', serial_number: 'x', status: 'Unknown' })) });
    if (page === 'statusschedule.php') {
      const list = hw.relays[q.controller_id] || []; list.forEach(step);
      const lagging = hw.lagging || []; hw.lagging = null; setTimeout(() => lagging.forEach(x => { x.until = 0; }), 0);
      return answer({ time: epoch(), nextpoll: 60, message: '', sensors: [], relays: list.map(r => r.until ? { relay_id: r.relay_id, relay: r.relay, name: r.name, time: 1, timestr: 'Now', run: r.until - epoch(), type: 106 }
        : { relay_id: r.relay_id, relay: r.relay, name: r.name, time: r.next == null ? 1576800000 : r.next - epoch(), timestr: r.next == null ? '' : '14:00', run: r.next == null ? 0 : r.run, type: r.next == null ? 110 : 1 }) });
    }
    if (page === 'setzone.php') {
      if (hw.refuse || !q.controller_id) return answer({ message: 'Invalid operation requested. Please contact Hydrawise.', message_type: 'error' });
      const list = hw.relays[q.controller_id] || [], r = list.find(x => String(x.relay_id) === q.relay_id);
      if (q.action === 'run' && r) r.until = epoch() + Number(q.custom);
      if (hw.lag) { hw.lagging = (q.action === 'stop' ? [r] : list).filter(x => x && x.until); }   // the controller has not reported yet: the station still reads as running for one read
      else { if (q.action === 'stop' && r) r.until = 0; if (q.action === 'stopall') list.forEach(x => { x.until = 0; }); }
      return answer({ message: 'Done', message_type: 'info' });
    }
    return answer('nothing', 404);
  };
  /** Hold the next call to a page: { reached: resolves when it is being made, release() lets it answer }. */
  hw.holdNext = page => { let held, release; const reached = new Promise(f => { held = f; }), go = new Promise(f => { release = f; }); hw.hold = { page, held, go }; return { reached, release }; };
  return hw;
}
/**
 * A stand-in for the connection Hydrawise's own app uses: a sign-in, and each clock's programs, read and saved whole as pydrawise's published calls do.
 * A zone saved at 0 minutes leaves the program, as Hydrawise's own page warns (Dec 21, 2026).
 * It alone knows which clocks are connected: the published list says 'Unknown' (as the live one does, Dec 21, 2026).
 */
function schedules(hw) {
  const app = { user: 'planner@farm.example', password: 'a made-up password', id: 'an-app', secret: 'its-secret', signins: 0, tokens: new Set(), calls: [], saves: [], next: 900, zones: {}, programs: {}, mode: 'STANDARD', heard: {}, limit: 0, refuse: '', lose: false, bend: null, broken: false, deaf: false, percent: {}, drop: true };
  const zone = (c, n) => ({ id: c * 100 + n, name: app.zones[c][n], number: { value: n }, wateringSettings: { fixedWateringAdjustment: n in app.percent ? app.percent[n] : 100 } });
  app.program = (c, name, days, startTimes, minutes, more = {}) => { const p = { __typename: 'StandardProgram', id: app.next++, name, schedulingMethod: { value: 0 }, monthlyWateringAdjustments: Array(12).fill(100), startTimes, daysRun: days, standardProgramDayPattern: 'dow',
    ignoreRainSensor: false, timeRange: { validFrom: null, validTo: null }, conditionalWateringAdjustments: [{ id: 5, label: 'Forecast below 68°F' }], minutes, ...more }; app.programs[c].push(p); return p; };
  app.see = c => app.programs[c].map(({ minutes, ...p }) => ({ ...p, applications: Object.entries(minutes).map(([n, m]) => ({ zone: zone(c, Number(n)), runTimeGroup: { duration: m } })) }));
  const DAYS = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
  const set = v => ({ name: v.name, schedulingMethod: { value: v.type }, monthlyWateringAdjustments: v.months, startTimes: v.starts, daysRun: DAYS.filter((_, i) => v.days[i] === '1'), standardProgramDayPattern: 'dow', ignoreRainSensor: v.rain,
    timeRange: { validFrom: v.from, validTo: v.to }, conditionalWateringAdjustments: v.rules.map(id => ({ id, label: 'Forecast below 68°F' })), minutes: Object.fromEntries(v.zones.filter(z => !app.drop || z.runDuration > 0).map(z => [z.zoneNumber, z.runDuration])) });
  app.fetch = async (address, init) => {
    const answer = (body, status = 200) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
    if (init.method !== 'POST') return answer('no', 405);
    if (address.endsWith('/oauth/access-token')) {
      const q = Object.fromEntries(new URLSearchParams(init.body)); app.signins++;
      if (app.deaf) throw new Error('offline ' + init.body);
      if (q.username !== app.user || q.password !== app.password || q.client_id !== app.id || q.client_secret !== app.secret || q.grant_type !== 'password') return answer({ error: 'invalid_grant', message: 'Wrong: ' + q.password }, 400);
      const token = 'token-' + app.signins; app.tokens.add(token); return answer({ access_token: token, refresh_token: 'r', token_type: 'Bearer', expires_in: 3600 });
    }
    if (!app.tokens.has(String(init.headers.authorization).replace('Bearer ', ''))) return answer({ errors: [{ message: 'Unauthorized' }] }, 401);
    const { query, variables: v } = JSON.parse(init.body), call = (/ (updateStandardProgram|createStandardProgram|deleteStandardProgram)\(/.exec(query) || [, / me \{/.test(query) ? 'clocks' : 'read'])[1]; app.calls.push(call);
    const link = c => { if (!hw.away.has(c)) app.heard[c] = epoch() - 20; return { status: { online: !hw.away.has(c) }, lastContactTime: { timestamp: app.heard[c] } }; };
    if (app.limit && app.calls.length > app.limit) return answer('Too many requests', 429);
    if (call === 'clocks') return answer({ data: { me: { controllers: Object.keys(app.programs).map(c => ({ id: Number(c), ...link(Number(c)) })) } } });
    if (call === 'read') {
      if (app.gate) { const g = app.gate; app.gate = null; g.held(); await g.go; }
      return answer({ data: Object.fromEntries([...query.matchAll(/(\w+): controller\(controllerId: (\d+)\)/g)].map(([, as, id]) => { const c = Number(id); return [as, { id: c, programMode: app.mode, ...link(c), zones: Object.keys(app.zones[c]).map(n => zone(c, Number(n))),
        programs: app.broken ? [{ __typename: 'StandardProgram', id: 1, name: 'x' }] : app.see(c) }]; })) });
    }
    app.saves.push({ call, ...v });
    if (app.refuse) return answer({ errors: [{ message: app.refuse }] });
    const list = app.programs[v.c], at = list.findIndex(p => p.id === v.id), sent = app.bend && call !== 'deleteStandardProgram' ? app.bend(set(v)) : call === 'deleteStandardProgram' ? null : set(v);
    if (call === 'createStandardProgram') list.push({ __typename: 'StandardProgram', id: app.next++, ...sent });
    else if (at < 0) return answer({ errors: [{ message: 'No such program' }] });
    else if (call === 'updateStandardProgram') list[at] = { ...list[at], ...sent }; else list.splice(at, 1);
    if (app.lose) { app.lose = false; throw new Error('the answer was lost'); }   // it was done, and nobody was told
    return answer({ data: { [call]: call === 'deleteStandardProgram' ? 1 : { id: 1 } } });
  };
  return app;
}
const HWLOG = start => 'hw/log/' + start.slice(0, 7);
const realFetch = globalThis.fetch;
function make(keyed = true) { const f = fakeBucket(), hw = hydrawise(); globalThis.fetch = likeCloudflare(hw.fetch); return { ...f, hw, env: { PLAN: f.bucket, SYNC_KEY: KEY, ...(keyed ? { HYDRAWISE_KEY: HWKEY } : {}) } }; }
const ask = (w, path, { method = 'GET', token, origin = SITE, body } = {}) => worker.fetch(new Request(base + path, { method, headers: { ...(origin ? { origin } : {}), ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined }), w.env);
const login = async w => (await (await ask(w, 'login', { method: 'POST', body: { key: KEY } })).json()).token;
const status = async (w, t) => (await ask(w, 'hw/status', { token: t })).json();
const command = async (w, t, body) => { const r = await ask(w, 'hw/command', { method: 'POST', token: t, body }); return { status: r.status, ...(await r.json()) }; };
const runs = async (w, t, since = '2026-01-01T00:00:00Z') => (await (await ask(w, 'hw/runs?since=' + encodeURIComponent(since), { token: t })).json()).runs;

// ── who is answered, and a service with no key ──
let w = make(false), t = await login(w);
let r = await ask(w, 'hw/status'); check('the controllers are not shown without a sign-in token', r.status === 401);
r = await ask(w, 'hw/status', { token: t, origin: 'https://someone-else.example' }); check('nor to another website', r.status === 403);
let s = await status(w, t); check('with no Hydrawise key set, the service says so and asks Hydrawise nothing', s.configured === false && w.hw.asked.length === 0, s);
r = await ask(w, 'hw/command', { method: 'POST', token: t, body: { action: 'run', controller: 11, zone: 101, seconds: 600 } }); check('and takes no command', r.status === 503 && w.hw.asked.length === 0);
r = await ask(w, '', { origin: '' }); let text = await r.text(); check('its front page says the key is not set', /HYDRAWISE_KEY: no/.test(text));

// ── a friend's farm (/f/<slug>, #279) never reaches the owner's controllers ──
{
  const fw = make(), FRIEND = 'meadow green radish four';
  fw.env.SYNC_FARMS = JSON.stringify({ meadow: FRIEND });
  const ft = (await (await ask(fw, 'f/meadow/login', { method: 'POST', body: { key: FRIEND } })).json()).token;
  const friendStatus = await ask(fw, 'f/meadow/hw/status', { token: ft });
  const friendCommand = await ask(fw, 'f/meadow/hw/command', { method: 'POST', token: ft, body: { action: 'stopall', controller: 11 } });
  const friendRuns = await ask(fw, 'f/meadow/hw/runs', { token: ft });
  check('a friend signed in to their own farm gets nothing at its /hw/ addresses, and Hydrawise is asked nothing',
    friendStatus.status === 404 && friendCommand.status === 404 && friendRuns.status === 404 && fw.hw.asked.length === 0, [friendStatus.status, friendCommand.status, friendRuns.status, fw.hw.asked.length]);
  const ownerStatus = await status(fw, await login(fw));
  check('the owner\'s own /hw/status still answers beside friends\' farms', ownerStatus.configured === true && ownerStatus.controllers.length === 2, ownerStatus);
}

// ── reading ──
w = make(); t = await login(w);
r = await ask(w, '', { origin: '' }); text = await r.text(); check('its front page says the key is set and never shows it', /HYDRAWISE_KEY: yes/.test(text) && !text.includes(HWKEY));
s = await status(w, t);
check('the controllers and their stations are given in the planner\'s terms', s.configured && s.controllers.length === 2 && s.controllers[0].name === 'Barn clock' && s.controllers[0].zones.length === 2
  && s.controllers[0].zones[0].relay === 1 && s.controllers[0].zones[0].id === 101 && s.controllers[0].zones[0].next === null && s.controllers[0].zones[0].running === false, s);
check('nothing the page is given carries the key', !JSON.stringify(s).includes(HWKEY));
check('Hydrawise was asked once for the list and once for each controller, with the controller named', w.hw.asked.length === 3 && w.hw.asked.filter(a => a.page === 'statusschedule.php').every(a => a.controller_id));
let before = w.hw.asked.length; await status(w, t); await status(w, t);
check('a second look inside a minute asks Hydrawise nothing more', w.hw.asked.length === before);
later(61); await status(w, t);
check('after a minute each controller is read again, and the list is not', w.hw.asked.length === before + 2 && w.hw.asked.slice(before).every(a => a.page === 'statusschedule.php'));

// ── commands ──
let c = await command(w, t, { action: 'run', controller: 11, zone: 101, seconds: 600 });
let sent = w.hw.asked.at(-1);
check('a run is passed on with the controller, the station, and its length in seconds', c.status === 200 && c.ok && sent.page === 'setzone.php' && sent.action === 'run' && sent.controller_id === '11' && sent.relay_id === '101' && sent.custom === '600' && sent.period_id === '999', [c, sent]);
before = w.hw.asked.length;
c = await command(w, t, { action: 'run', controller: 11, zone: 201, seconds: 600 }); check('a station of another controller is refused here, and Hydrawise is not asked', c.status === 404 && w.hw.asked.length === before, c);
c = await command(w, t, { action: 'run', controller: 99, zone: 101, seconds: 600 }); check('so is a controller this service has not read', c.status === 404 && w.hw.asked.length === before);
c = await command(w, t, { action: 'run', controller: 11, zone: 102, seconds: 30 }); check('a run under a minute is refused', c.status === 400 && w.hw.asked.length === before);
c = await command(w, t, { action: 'run', controller: 11, zone: 102, seconds: 5 * 3600 }); check('and one over four hours', c.status === 400 && w.hw.asked.length === before);
c = await command(w, t, { action: 'open-everything', controller: 11 }); check('an action that is not one of the seven is refused', c.status === 400 && w.hw.asked.length === before);
later(31);
s = await status(w, t);
check('the station shows as running, with the time left', s.controllers[0].zones[0].running && s.controllers[0].zones[0].left > 500 && s.open.some(o => o.zone === 101 && o.by === 'planner'), s.controllers[0].zones[0]);
later(120);
c = await command(w, t, { action: 'stop', controller: 11, zone: 101 }); sent = w.hw.asked.at(-1);
check('a stop is passed on with the controller named', c.status === 200 && sent.action === 'stop' && sent.controller_id === '11' && sent.relay_id === '101');
let log = await runs(w, t);
check('the run the planner started and stopped is kept: its start, the seconds it ran, who started it', log.length === 1 && log[0].by === 'planner' && log[0].seconds === 151 && log[0].planned === 600 && log[0].confirmed === true && log[0].relay === 1 && log[0].cn === 'Barn clock', log);
later(40);
c = await command(w, t, { action: 'suspend', controller: 11, zone: 102, until: epoch() + 86400 }); sent = w.hw.asked.at(-1);
check('a suspension is passed on with its end', c.status === 200 && sent.action === 'suspend' && sent.custom === String(epoch() + 86400) && sent.period_id === '999');
c = await command(w, t, { action: 'resume', controller: 11, zone: 102 }); sent = w.hw.asked.at(-1);
check('a resume is the suspension taken off', c.status === 200 && sent.action === 'suspend' && sent.period_id === '0' && sent.relay_id === '102');
c = await command(w, t, { action: 'suspend', controller: 11, zone: 102, until: epoch() - 5 }); check('a suspension that ends in the past is refused', c.status === 400);
c = await command(w, t, { action: 'stopall', controller: 11 }); sent = w.hw.asked.at(-1);
check('stop all is passed on for the one controller', c.status === 200 && sent.action === 'stopall' && sent.controller_id === '11' && !sent.relay_id);
before = w.hw.asked.length;
c = await command(w, t, { action: 'stopall', controller: 11 });
check('a fourth command inside thirty seconds waits: Hydrawise takes three', c.status === 429 && w.hw.asked.length === before, c);
later(40); w.hw.refuse = true;
c = await command(w, t, { action: 'run', controller: 11, zone: 102, seconds: 600 });
check('what Hydrawise refuses is said as refused, and no run is kept open', c.status === 409 && /refused/.test(c.error) && !(await status(w, t)).open.length, c);
w.hw.refuse = false;

// ── a run the planner started that ends by itself, and one never seen ──
w = make(); t = await login(w); await status(w, t);
await command(w, t, { action: 'run', controller: 22, zone: 201, seconds: 300 });
later(70); await status(w, t); later(300); await status(w, t);
log = await runs(w, t);
check('a planner run left to end is kept at the length it was asked for', log.length === 1 && log[0].seconds === 300 && log[0].confirmed === true, log);
await command(w, t, { action: 'run', controller: 22, zone: 201, seconds: 300 });
w.hw.relays[22][0].until = 0;   // the controller never opened it
later(70); s = await status(w, t);
check('a planner run not seen yet is still open after a minute', s.open.length === 1);
later(120); await status(w, t); log = await runs(w, t);
check('and once two minutes pass unseen it is kept, marked as not seen running', log.length === 2 && log[1].confirmed === false && log[1].by === 'planner', log);

// ── the minute's read (a Cron Trigger): runs the controller makes by its own schedule ──
w = make(); t = await login(w);
await worker.scheduled({}, w.env);
const dueAt = epoch() + 90; w.hw.schedule(102, 90, 480);
later(60); await worker.scheduled({}, w.env);
later(60); await worker.scheduled({}, w.env);    // 30 seconds into the run
s = await status(w, t);
check('a run that starts on its schedule is seen by the minute\'s read', s.open.some(o => o.zone === 102 && o.by === 'schedule'), s.open);
for (let i = 0; i < 9; i++) { later(60); await worker.scheduled({}, w.env); }
log = await runs(w, t);
check('and kept when it ends: its start as the schedule had it, its whole length, to the second', log.length === 1 && log[0].by === 'schedule' && log[0].seconds === 480 && log[0].planned === 480 && log[0].start === new Date(dueAt * 1000).toISOString(), log);
w.hw.relays[22][0].until = epoch() + 200;       // started at the controller or in Hydrawise's own app
later(60); await worker.scheduled({}, w.env); for (let i = 0; i < 4; i++) { later(60); await worker.scheduled({}, w.env); }
log = await runs(w, t);
check('a run started at the controller itself is kept from when it was first seen', log.length === 2 && log[1].by === 'controller' && log[1].seconds >= 120 && log[1].seconds <= 200, log);
check('runs are given from a day asked for', (await runs(w, t, new Date(clock + 1000).toISOString())).length === 0);
const noKey = { PLAN: w.bucket, SYNC_KEY: KEY }; later(61); before = w.hw.asked.length; await worker.scheduled({}, noKey);
check('the minute\'s read does nothing where no key is set', w.hw.asked.length === before);

// ── two things at once: the record is changed on what is there now, never written back whole ──
w = make(); t = await login(w); await status(w, t); later(61);
let gate = w.hw.holdNext('statusschedule.php'), slow = status(w, t);   // a read that is still asking Hydrawise…
await gate.reached;
c = await command(w, t, { action: 'run', controller: 11, zone: 101, seconds: 600 });   // …while a run is started
gate.release(); s = await slow;
check('a run started while a read was in hand is still the planner\'s run when the read ends', c.status === 200 && s.open.length === 1 && s.open[0].by === 'planner' && s.open[0].zone === 101, { c, open: s.open });
later(61); await status(w, t); later(600); await status(w, t); log = await runs(w, t);
check('and is kept as the planner started it, at the length asked for', log.length === 1 && log[0].by === 'planner' && log[0].planned === 600 && log[0].seconds === 600 && log[0].confirmed === true, log);
w = make(); t = await login(w); await status(w, t);
await command(w, t, { action: 'run', controller: 11, zone: 101, seconds: 120 }); await command(w, t, { action: 'run', controller: 22, zone: 201, seconds: 600 });
later(61); await status(w, t); later(100);   // station 101 has ended; 201 is running
gate = w.hw.holdNext('statusschedule.php'); slow = worker.scheduled({}, w.env);   // the minute's read will close 101…
await gate.reached;
c = await command(w, t, { action: 'stop', controller: 22, zone: 201 });   // …while Stop closes 201
gate.release(); await slow; log = await runs(w, t);
check('two runs closed at the same moment are both kept', c.status === 200 && log.length === 2 && log.some(x => x.relay === 1 && x.cn === 'Barn clock' && x.seconds === 120) && log.some(x => x.cn === 'Tunnel clock'), log);
const month = HWLOG(log[0].start), raced = w.bucket.put.bind(w.bucket); let lost = 0;
w.bucket.put = async (key, value, options) => { if (key === month && !lost) { lost = 1; await raced(key, JSON.stringify({ runs: [...JSON.parse(await (await w.bucket.get(key)).text()).runs, { id: 'other', c: 1, cn: 'x', relay: 1, zn: '', start: log[0].start, seconds: 60, planned: 0, by: 'controller', confirmed: true }] }), { httpMetadata: { contentType: 'application/json' } }); } return raced(key, value, options); };
await command(w, t, { action: 'run', controller: 11, zone: 102, seconds: 60 }); later(31); await command(w, t, { action: 'stop', controller: 11, zone: 102 });
w.bucket.put = raced; log = await runs(w, t);
check('a month written by another request in between loses neither its run nor this one', lost === 1 && log.length === 4 && log.some(x => x.id === 'other') && log.some(x => x.relay === 2), log);
w = make(); t = await login(w); await status(w, t);
await command(w, t, { action: 'run', controller: 11, zone: 101, seconds: 60 }); await command(w, t, { action: 'stop', controller: 11, zone: 101 });
before = w.hw.asked.length;
const both = await Promise.all([command(w, t, { action: 'run', controller: 11, zone: 101, seconds: 60 }), command(w, t, { action: 'run', controller: 11, zone: 102, seconds: 60 })]);
check('two commands sent at once cannot both take the third of three', both.filter(x => x.status === 200).length === 1 && both.filter(x => x.status === 429).length === 1 && w.hw.asked.length === before + 1, both);
w = make(); t = await login(w); await status(w, t); later(61);
before = w.hw.asked.length; gate = w.hw.holdNext('statusschedule.php'); slow = status(w, t); await gate.reached;
await status(w, t); await worker.scheduled({}, w.env);   // two more reads while the first is still asking
const during = w.hw.asked.length - before; gate.release(); await slow;
check('reads that come while one is in hand ask Hydrawise nothing: each controller is asked once', during === 1 && w.hw.asked.length === before + 2, { during, asked: w.hw.asked.slice(before) });
// a write of the record that lands between another request's reading it and writing it
w = make(); t = await login(w); await status(w, t); later(61);
const plain = w.bucket.put.bind(w.bucket); let between = 0;
w.bucket.put = async (key, value, options) => { if (key === 'hw/state' && !between++) { w.bucket.put = plain; c = await command(w, t, { action: 'run', controller: 11, zone: 101, seconds: 600 }); } return plain(key, value, options); };
s = await status(w, t); w.bucket.put = plain; s = await status(w, t);
check('a record written by another request in between is not written over: the run it opened is still open', between > 0 && c.status === 200 && s.open.length === 1 && s.open[0].by === 'planner', { between, c, open: s.open });
// a station stopped from the planner that still reads as running on the next read
for (const all of [false, true]) {
  w = make(); t = await login(w); await status(w, t);
  await command(w, t, { action: 'run', controller: 11, zone: 101, seconds: 600 }); later(61); await status(w, t); later(90);
  w.hw.lag = true; c = await command(w, t, all ? { action: 'stopall', controller: 11 } : { action: 'stop', controller: 11, zone: 101 }); w.hw.lag = false;
  later(4); s = await status(w, t); const still = s.controllers[0].zones[0].running, opened = s.open.length;
  later(61); await status(w, t); later(61); await status(w, t); log = await runs(w, t);
  check('a station that still reads as running just after ' + (all ? 'Stop all' : 'Stop') + ' opens no second run: one opening of the valve is one run', c.status === 200 && still === true && opened === 0 && log.length === 1 && log[0].by === 'planner' && log[0].seconds === 151, { still, opened, log });
}
w.hw.relays[11][0].until = epoch() + 300; later(130); await status(w, t); later(61); await status(w, t); later(300); await status(w, t); log = await runs(w, t);
check('and two minutes on, a run started at the controller is seen again', log.length === 2 && log[1].by === 'controller', log);
// the command has gone and the record cannot be written: the page is told it went
w = make(); t = await login(w); await status(w, t);
const honest = w.bucket.put.bind(w.bucket); let went = 0;
w.bucket.put = async (key, value, options) => (key === 'hw/state' && w.hw.asked.some(a => a.page === 'setzone.php') ? null : honest(key, value, options));   // every write of the record after the command loses its turn
c = await command(w, t, { action: 'run', controller: 11, zone: 101, seconds: 540 }); went = w.hw.asked.filter(a => a.page === 'setzone.php').length;
w.bucket.put = honest;
check('a command Hydrawise took is answered as done even where its record could not be written, with a note', c.status === 200 && c.ok === true && /catch up/.test(c.note || '') && went === 1, c);
w.bucket.put = async (key, value, options) => { if (key === 'hw/state' && w.hw.asked.filter(a => a.page === 'setzone.php').length > 1) throw new Error('the bucket failed'); return honest(key, value, options); };
later(31); c = await command(w, t, { action: 'stop', controller: 11, zone: 101 }); w.bucket.put = honest;
check('and so is one whose record the bucket itself refused: never as a failure of the service', c.status === 200 && c.ok === true && /catch up/.test(c.note || ''), c);
w.hw.relays[11][0].until = epoch() + 500;
later(61); s = await status(w, t);
check('and the next read finds the run for itself', s.open.length === 1 && s.open[0].zone === 101, s.open);
w = make(); t = await login(w); w.hw.schedule(102, 90, 480); const lateDue = epoch() + 90; await worker.scheduled({}, w.env);
later(300); await worker.scheduled({}, w.env); for (let i = 0; i < 6; i++) { later(60); await worker.scheduled({}, w.env); }
log = await runs(w, t);
check('a scheduled run first seen minutes in (reads were missed) still has its start and its whole length', log.length === 1 && log[0].by === 'schedule' && log[0].start === new Date(lateDue * 1000).toISOString() && log[0].seconds === 480, log);

// ── the schedule itself (#695): a clock's programs, changed whole, read back, put back ──
const ALL = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'], WEEK = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
/** Barn clock: zones 1 and 2 share "Summer", zone 4 is in no program. Tunnel clock: zone 1 alone in "Tomatoes", 10 min at 9 am every day. */
function farm(writes = 'all', secrets = {}) {
  const f = make(), app = schedules(f.hw), plain = f.hw.fetch;
  app.zones = { 11: { 1: 'Berry patch', 2: 'Hill garden', 4: 'Spare' }, 22: { 1: 'Tunnel' } }; app.programs = { 11: [], 22: [] };
  app.summer = app.program(11, 'Summer', WEEK, ['05:00'], { 1: 20, 2: 30 });
  app.tomatoes = app.program(22, 'Tomatoes', WEEK, ['09:00'], { 1: 10 });
  globalThis.fetch = likeCloudflare(async (address, init) => (new URL(address).host === 'app.hydrawise.com' ? app.fetch(address, init) : plain(address, init)));
  Object.assign(f.env, { HYDRAWISE_USER: app.user, HYDRAWISE_PASSWORD: app.password, HYDRAWISE_APP: app.id + ':' + app.secret, HYDRAWISE_WRITES: writes }, secrets);
  return { ...f, app };
}
const post = async (x, path, body) => { const res = await ask(x, path, { method: 'POST', token: x.t, body }); return { status: res.status, ...(await res.json()) }; };
const week = (x, controller, ...zones) => post(x, 'hw/schedule', { controller, zones: zones.map(z => ({ maxSeconds: 1200, days: ALL, starts: ['09:00'], ...z })), meantFor: 'Mon Jul 20' });
const start = async (...args) => { const x = farm(...args); x.t = await login(x); await status(x, x.t); return x; };
const held = (x, c) => JSON.stringify(x.app.see(c));
const NOTHU = ALL.filter(d => d !== 'thu');
const minutesOf = (x, c, name) => (x.app.programs[c].find(p => p.name === name) || {}).minutes;

let f = await start('all', { HYDRAWISE_PASSWORD: '' });
let a = await week(f, 22, { station: 1, seconds: 840 });
check('with no sign-in set, a schedule is not sent and Hydrawise is asked nothing', a.status === 503 && f.app.signins === 0, a);
f = await start(undefined, { HYDRAWISE_WRITES: undefined }); f.hw.controllers[0].name = '205'; later(6 * 3600 + 1); await status(f, f.t);
a = await week(f, 11, { station: 4, seconds: 600 }, { station: 1, seconds: 600 }); const b = await week(f, 22, { station: 1, seconds: 600 });
check('as it is put up, the service may change zone 4 of clock 205 and nothing else', a.zones.find(z => z.station === 4).took === true && a.zones.find(z => z.station === 1).refused && b.zones[0].refused && f.app.saves.length === 1, [a, b]);
f = await start('');
a = await week(f, 22, { station: 1, seconds: 840 });
check('with no station named in the setting, none is changed', !a.ok && /not switched on/.test(a.zones[0].why) && !f.app.saves.length && !f.app.signins, a);
f = await start('Barn clock:4');
a = await week(f, 11, { station: 4, seconds: 600 }, { station: 1, seconds: 600 });
check('only the station named is: another on the same clock keeps what it has', a.zones.find(z => z.station === 4).took === true && a.zones.find(z => z.station === 1).refused === true && f.app.saves.length === 1 && minutesOf(f, 11, 'Summer')[1] === 20, a);
f.env.SYNC_FARMS = JSON.stringify({ meadow: 'meadow green radish four' });
let ft = (await (await ask(f, 'f/meadow/login', { method: 'POST', body: { key: 'meadow green radish four' } })).json()).token;
check('a friend\'s farm has none of these addresses', (await Promise.all(['hw/schedule', 'hw/schedule/putback', 'hw/waiting/cancel'].map(p => ask(f, 'f/meadow/' + p, { method: 'POST', token: ft, body: { controller: 11 } })))).every(x => x.status === 404)
  && (await ask(f, 'f/meadow/hw/programs?controller=11', { token: ft })).status === 404);

// the issue's own example: 10 min at 9 am every day, approved to 14 min × 3 runs with Thursday off, longest run 20 min
f = await start(); const first10 = held(f, 22);
a = await week(f, 22, { station: 1, seconds: 840, days: NOTHU, starts: ['14:00', '09:00', '12:00'] });
check('an approved week changes the program to 14 min at 9, 12 and 2 with Thursday off, and reads it back', a.ok && a.zones[0].took === true && a.zones[0].now === '14 min × 3 runs (9 am, 12 pm, 2 pm), not Thu' && f.app.tomatoes.id === f.app.programs[22][0].id
  && f.app.programs[22][0].minutes[1] === 14 && f.app.programs[22][0].startTimes.join() === '09:00,12:00,14:00' && !f.app.programs[22][0].daysRun.includes('THURSDAY') && f.app.programs[22][0].daysRun.length === 6, a);
check('the rest of the program goes back as it was read: its name, its weather rules, its months', f.app.programs[22][0].name === 'Tomatoes' && f.app.programs[22][0].conditionalWateringAdjustments[0].id === 5 && f.app.programs[22][0].monthlyWateringAdjustments.length === 12 && a.zones[0].rules.length === 1);
let saves = f.app.saves.length; a = await week(f, 22, { station: 1, seconds: 840, days: NOTHU, starts: ['09:00', '12:00', '14:00'] });
check('the same week approved again sends nothing', a.ok && f.app.saves.length === saves, a);
a = await week(f, 22, { station: 1, seconds: 1500 });
check('a run over the zone\'s longest is refused, and the clock keeps its schedule', !a.ok && a.zones[0].refused && /25 min is over its longest run, 20 min/.test(a.zones[0].why) && f.app.saves.length === saves, a);
a = await week(f, 22, { station: 1, seconds: 840, maxSeconds: null });
check('so is a zone with no longest run set', !a.ok && /Set its longest run/.test(a.zones[0].why) && f.app.saves.length === saves, a);
a = await week(f, 22, { station: 1, seconds: 0 });
check('no water is never sent as 0 minutes', !a.ok && /suspend the zone/.test(a.zones[0].why) && f.app.saves.length === saves, a);
a = await week(f, 22, { station: 1, seconds: 180, starts: ['06:00', '07:00', '08:00', '09:00', '10:00', '11:00', '12:00'] });
check('nor a seventh start, which a program does not hold', !a.ok && /6 starts/.test(a.zones[0].why) && f.app.saves.length === saves, a);
a = await week(f, 22, { station: 1, seconds: 180, maxRuns: 2, starts: ['06:00', '07:00', '08:00'] });
check('nor more runs a day than the zone\'s most', !a.ok && /over its most, 2/.test(a.zones[0].why) && f.app.saves.length === saves, a);
a = await week(f, 22, { station: 1, seconds: 1200, starts: ['09:00', '09:10'] });
check('nor starts closer than the program takes to run', !a.ok && /10 min apart/.test(a.zones[0].why) && f.app.saves.length === saves, a);
a = await post(f, 'hw/schedule/putback', { controller: 22, zones: [1] });
check('Put back gives the schedule from before the planner: 10 min at 9 am every day', a.ok && held(f, 22) === first10, { a, now: held(f, 22) });
a = await post(f, 'hw/schedule/putback', { controller: 22, zones: [1] });
check('and there is nothing more to put back', !a.ok && /has not changed/.test(a.zones[0].why), a);

// zones that share a program
f = await start();
a = await week(f, 11, { station: 1, seconds: 900, starts: ['05:00'] });
check('a zone that shares a program can have its own minutes: its neighbour keeps its own', a.ok && minutesOf(f, 11, 'Summer')[1] === 15 && minutesOf(f, 11, 'Summer')[2] === 30, f.app.programs[11]);
saves = f.app.saves.length; a = await week(f, 11, { station: 1, seconds: 900, starts: ['05:00'], days: NOTHU });
check('a day off for one is refused, for it would be a day off for both', !a.ok && /Berry patch and Hill garden the same days and starts/.test(a.zones[0].why) && f.app.saves.length === saves, a);
a = await week(f, 11, { station: 1, seconds: 900, starts: ['05:00'], days: NOTHU }, { station: 2, seconds: 1200, starts: ['05:00'], days: NOTHU });
check('asked for both, it is one save of the program', a.ok && f.app.saves.length === saves + 1 && f.app.programs[11][0].daysRun.length === 6 && minutesOf(f, 11, 'Summer')[2] === 20, f.app.programs[11]);
a = await post(f, 'hw/schedule/putback', { controller: 11, zones: [1] });
check('one of them alone cannot be put back once the days changed for both', !a.ok && /change for all of them together/.test(a.zones[0].why), a);
a = await post(f, 'hw/schedule/putback', { controller: 11, zones: [1, 2] });
check('both together can', a.ok && minutesOf(f, 11, 'Summer')[1] === 20 && minutesOf(f, 11, 'Summer')[2] === 30 && f.app.programs[11][0].daysRun.length === 7, { a, p: f.app.programs[11] });

// a neighbour at 0 minutes, and what Hydrawise adds of its own
f = await start(); f.app.programs[11][0].minutes[2] = 0; let was = held(f, 11);
a = await week(f, 11, { station: 1, seconds: 900, starts: ['05:00'] });
check('a program with a neighbour at 0 min is not saved, for that could drop the neighbour', !a.ok && /Hill garden at 0 min/.test(a.zones[0].why) && !f.app.saves.length && held(f, 11) === was, a);
a = await week(f, 11, { station: 1, seconds: 900, starts: ['05:00'] }, { station: 2, seconds: 600, starts: ['05:00'] });
check('with minutes for both it is', a.ok && minutesOf(f, 11, 'Summer')[1] === 15 && minutesOf(f, 11, 'Summer')[2] === 10, a);
a = await post(f, 'hw/schedule/putback', { controller: 11, zones: [2] });
check('put back to 0 min gives no water, whether Hydrawise keeps the zone at 0 or drops it', a.ok && !minutesOf(f, 11, 'Summer')[2] && minutesOf(f, 11, 'Summer')[1] === 15, { a, p: f.app.programs[11] });
a = await week(f, 11, { station: 1, seconds: 1200, starts: ['05:00'] });
check('and is not taken for a change somebody made in Hydrawise', a.ok && minutesOf(f, 11, 'Summer')[1] === 20, a);
for (const [what, bend, why] of [['a rule that waters longer when hot', p => { p.conditionalWateringAdjustments = [{ id: 8, label: 'Water longer when hot' }]; }, /Water longer when hot/], ['a rule it has never met', p => { p.conditionalWateringAdjustments = [{ id: 77, label: 'Something new' }]; }, /Something new/],
  ['a month over 100%', p => { p.monthlyWateringAdjustments = [100, 100, 100, 100, 100, 100, 130, 100, 100, 100, 100, 100]; }, /monthly adjustment/], ['a program that sets its own minutes', p => { p.schedulingMethod = { value: 2 }; }, /program type/]]) {
  f = await start(); bend(f.app.programs[22][0]); a = await week(f, 22, { station: 1, seconds: 840 });
  check(`${what} could pass the zone's longest run: refused, and named`, !a.ok && why.test(a.zones[0].why) && !f.app.saves.length, a);
}
f = await start(); f.app.percent[4] = 130; a = await week(f, 11, { station: 4, seconds: 600 });
check('so could a zone set over 100% in Hydrawise, in a program of its own too', !a.ok && /130%/.test(a.zones[0].why) && !f.app.saves.length, a);
f = await start(); f.app.programs[22][0].conditionalWateringAdjustments = [{ id: 9, label: '80%+ chance of rain' }, { id: 11, label: '0.1in+ rainfall last day' }]; a = await week(f, 22, { station: 1, seconds: 840 });
check('rules that only hold a run back for rain stay, and are told', a.ok && a.zones[0].rules.length === 2, a);

// a send that did not go
f = await start(); f.app.refuse = 'Busy'; await week(f, 22, { station: 1, seconds: 840 }); f.app.refuse = ''; f.app.programs[22][0].minutes[1] = 12;   // the grower sets 12 by hand
await week(f, 22, { station: 1, seconds: 900 }); a = await post(f, 'hw/schedule/putback', { controller: 22, zones: [1] });
check('a send that did not go leaves no "before": Put back gives what was there at the first that did', a.ok && f.app.programs[22][0].minutes[1] === 12, { a, p: f.app.programs[22] });
f = await start(); f.app.program(11, 'Late', WEEK, ['20:00'], { 4: 5 }); f.app.calls.length = 0; f.app.limit = 1;
a = await week(f, 11, { station: 1, seconds: 900, starts: ['05:00'] }, { station: 4, seconds: 600, starts: ['20:00'] });
check('once Hydrawise asks for a pause nothing more is sent, and what did not go is said not to have gone', !a.ok && a.zones.every(z => z.took === false && /pause/.test(z.why)) && f.app.calls.length === 2 && !(await status(f, f.t)).waiting.length, { a, calls: f.app.calls });

// tomorrow's test: a zone in no program
f = await start('Barn clock:4'); const bare = held(f, 11);
a = await week(f, 11, { station: 4, seconds: 600, starts: ['05:00'], days: NOTHU });
check('a zone in no program gets one of its own, with none of Hydrawise\'s weather rules', a.ok && a.zones[0].program === 'Planner Spare' && a.zones[0].rules.length === 0 && f.app.programs[11].length === 2 && JSON.stringify(f.app.programs[11][1].minutes) === '{"4":10}', { a, p: f.app.programs[11] });
a = await week(f, 11, { station: 4, seconds: 840, starts: ['05:00', '05:30', '06:00'] });
check('the next week changes that program and makes no second one', a.ok && f.app.programs[11].length === 2 && f.app.programs[11][1].minutes[4] === 14 && f.app.programs[11][1].startTimes.length === 3, f.app.programs[11]);
a = await post(f, 'hw/schedule/putback', { controller: 11, zones: [4] });
check('put back takes the planner\'s program away and leaves the clock exactly as it was', a.ok && held(f, 11) === bare, { a, now: held(f, 11) });
f = await start(); for (let i = 0; i < 5; i++) f.app.program(11, 'P' + i, WEEK, ['05:00'], {});
a = await week(f, 11, { station: 4, seconds: 600 });
check('a clock with six programs takes no seventh', !a.ok && /already holds 6/.test(a.zones[0].why) && !f.app.saves.length, a);

// what Hydrawise does to a save
f = await start(); f.app.bend = p => ({ ...p, minutes: { 1: 12 } });
a = await week(f, 22, { station: 1, seconds: 840 });
check('a save that reads back otherwise is said not to have taken, with what the clock\'s program gives now', !a.ok && a.zones[0].took === false && /did not keep it/.test(a.zones[0].why) && /^12 min/.test(a.zones[0].now) && f.app.saves.length === 1, a);
f = await start(); f.app.lose = true;
a = await week(f, 22, { station: 1, seconds: 840 });
check('a save whose answer was lost is found by the read after it, and is not sent twice', a.ok && a.zones[0].took === true && f.app.saves.length === 1, a);
f = await start(); f.app.lose = true;
a = await week(f, 11, { station: 4, seconds: 600 });
check('and so is a new program: the zone is not given two', a.ok && f.app.programs[11].length === 2 && f.app.saves.length === 1, a);
f = await start(); f.app.refuse = 'Run time is too long';
a = await week(f, 22, { station: 1, seconds: 840 });
check('what Hydrawise refuses is said in its words, and nothing is kept as waiting', !a.ok && /Run time is too long/.test(a.zones[0].why) && !(await status(f, f.t)).waiting.length, a);
f = await start(); await week(f, 22, { station: 1, seconds: 840 }); f.app.programs[22][0].minutes[1] = 6; saves = f.app.saves.length;
a = await week(f, 22, { station: 1, seconds: 900 });
check('a schedule changed in Hydrawise since the planner set it is not written over', !a.ok && /changed in Hydrawise since/.test(a.zones[0].why) && /6 min/.test(a.zones[0].why) && f.app.saves.length === saves, a);
a = await post(f, 'hw/schedule', { controller: 22, over: true, zones: [{ station: 1, seconds: 900, maxSeconds: 1200, days: ALL, starts: ['09:00'] }] });
check('until the grower says so', a.ok && f.app.programs[22][0].minutes[1] === 15, a);
f = await start(); await week(f, 22, { station: 1, seconds: 840 }); f.app.programs[22][0].conditionalWateringAdjustments = [];
a = await week(f, 22, { station: 1, seconds: 900 });
check('a weather rule taken off in Hydrawise is no such change, and stays off', a.ok && !f.app.programs[22][0].conditionalWateringAdjustments.length, a);
f = await start(); f.app.mode = 'ADVANCED'; a = await week(f, 22, { station: 1, seconds: 840 });
check('a clock in Advanced Mode is left alone', a.status === 409 && /Standard Mode/.test(a.error) && !f.app.saves.length, a);
f = await start(); f.app.programs[22][0].standardProgramDayPattern = 'odd'; a = await week(f, 22, { station: 1, seconds: 840 });
check('so is a program that runs on odd days', !a.ok && /days of the week/.test(a.zones[0].why) && !f.app.saves.length, a);
f = await start(); f.app.broken = true; a = await week(f, 22, { station: 1, seconds: 840 });
check('an answer in another shape stops everything before a save', a.status === 502 && /not what it was/.test(a.error) && !f.app.saves.length, a);
f = await start(); { let held_, go; const reached = new Promise(y => { held_ = y; }), let_ = new Promise(y => { go = y; }); f.app.gate = { held: held_, go: let_ };
  const one = week(f, 22, { station: 1, seconds: 840 }); await reached; const two = await week(f, 22, { station: 1, seconds: 600 }); go(); const done = await one;
  check('two changes at once: the second waits its turn, and is told so', done.ok && two.status === 409 && /being sent/.test(two.error) && f.app.programs[22][0].minutes[1] === 14, { done, two }); }
a = await week(f, 22, { station: 1, seconds: 600 });
check('and can go once the first is done', a.ok && f.app.programs[22][0].minutes[1] === 10, a);

// a clock that is away: Hydrawise holds the change for it, and the planner says so
f = await start(); s = await status(f, f.t);
check('until the sign-in has asked, nothing is said of a clock\'s connection', s.controllers.every(c => c.online === undefined), s.controllers);
await worker.scheduled({}, f.env); s = await status(f, f.t);
check('a clock that is connected says so', s.controllers.every(c => c.online === true && !c.offlineSince), s.controllers);
f.hw.away.add(22); const gone = f.app.heard[22]; later(900); await worker.scheduled({}, f.env); s = await status(f, f.t);
check('one that is not is offline since it was last heard', s.controllers[1].online === false && s.controllers[1].offlineSince === gone && s.controllers[0].online === true, s.controllers);
a = await week(f, 22, { station: 1, seconds: 840 }); s = await status(f, f.t);
check('a week sent to it waits, by zone, with when it was meant for', a.ok && a.online === false && s.waiting.length === 1 && s.waiting[0].controller === 22 && s.waiting[0].relay === 1 && /^Tunnel: 14 min × 1 run/.test(s.waiting[0].summary) && s.waiting[0].meantFor === 'Mon Jul 20', s.waiting);
await week(f, 22, { station: 1, seconds: 900 }); s = await status(f, f.t);
check('a newer week takes its place: one line, not two', s.waiting.length === 1 && /15 min/.test(s.waiting[0].summary), s.waiting);
a = await post(f, 'hw/waiting/cancel', { controller: 22, id: s.waiting[0].id }); s = await status(f, f.t);
check('Cancel gives the program back what the clock still holds, not the week in between', a.ok && f.app.programs[22][0].minutes[1] === 10 && !s.waiting.length, { a, p: f.app.programs[22] });
await week(f, 22, { station: 1, seconds: 840 }); f.hw.away.delete(22); later(360); await worker.scheduled({}, f.env); s = await status(f, f.t);
check('once the clock has connected again nothing waits', !s.waiting.length && s.controllers[1].online === true, s);
f = await start(); await week(f, 22, { station: 1, seconds: 840 }); const w1 = (await status(f, f.t)).waiting[0]; later(360); await worker.scheduled({}, f.env);
a = await post(f, 'hw/waiting/cancel', { controller: 22, id: w1.id });
check('and what it already has cannot be cancelled, only put back', a.status === 409 && /Put the schedule back/.test(a.error) && f.app.programs[22][0].minutes[1] === 14, a);

f = await start(); await week(f, 22, { station: 1, seconds: 840 }); await week(f, 22, { station: 1, seconds: 900 }); s = await status(f, f.t);
a = await post(f, 'hw/waiting/cancel', { controller: 22, id: s.waiting[0].id });
check('on a clock that is connected, Cancel takes back the last change alone', s.waiting.length === 1 && a.ok && f.app.programs[22][0].minutes[1] === 14, { a, p: f.app.programs[22] });
f = await start(); { const put = f.bucket.put.bind(f.bucket); f.bucket.put = async (key, value, options) => (f.app.saves.length && key === 'hw/state' ? null : put(key, value, options));
  a = await week(f, 22, { station: 1, seconds: 840 }); f.bucket.put = put;
  check('a change that went is said to have gone, even where it could not be written down', a.status === 200 && a.ok && /could not write it down/.test(a.note || '') && f.app.programs[22][0].minutes[1] === 14, a); }

f = await start(); f.app.calls.length = 0; for (let i = 0; i < 60; i++) { await worker.scheduled({}, f.env); later(60); }
check('an hour with nothing on its way asks that connection four or five times, not every minute', f.app.calls.length >= 4 && f.app.calls.length <= 5, f.app.calls);
f = await start(); await worker.scheduled({}, f.env);   // the morning's own read is done
f.app.limit = f.app.calls.length + 2; a = await week(f, 22, { station: 1, seconds: 840 });
check('where Hydrawise asks for a pause before the read after a save, it is said as not known, never as done', !a.ok && a.zones[0].took === null && /could not be read back/.test(a.zones[0].why) && f.app.programs[22][0].minutes[1] === 14, a);
const unknown = (await status(f, f.t)).waiting.length; f.app.limit = 0; for (let i = 0; i < 2; i++) { later(360); await worker.scheduled({}, f.env); } s = await status(f, f.t);
a = await week(f, 22, { station: 1, seconds: 840 });
check('and the round after finds out: it no longer waits, and the same week again sends nothing', unknown === 1 && !s.waiting.length && a.ok && f.app.saves.length === 1, { a, w: s.waiting });

// the sign-in
f = await start(); await week(f, 22, { station: 1, seconds: 840 }); await week(f, 22, { station: 1, seconds: 900 });
check('one sign-in serves until it runs out', f.app.signins === 1, f.app.signins);
f.app.tokens.clear(); a = await week(f, 22, { station: 1, seconds: 600 });
check('one that Hydrawise has ended is taken again, and the change goes once', a.ok && f.app.signins === 2 && f.app.saves.length === 3, { a, n: f.app.signins });
const everything = async x => { let text = ''; for (const o of (await x.bucket.list({ limit: 1000 })).objects) text += await (await x.bucket.get(o.key)).text(); return text; };
const secret = (x, text) => [x.app.password, x.app.user, x.app.secret, ...x.app.tokens].some(v => text.includes(v));
check('no sign-in, password or token is kept in the bucket or given to the page', !secret(f, await everything(f)) && !secret(f, JSON.stringify(await status(f, f.t)) + JSON.stringify(a)));
f = await start('all', { HYDRAWISE_PASSWORD: 'not it' }); a = await week(f, 22, { station: 1, seconds: 840 });
check('a sign-in Hydrawise refuses is said as that, without repeating it', a.status === 502 && /did not accept the planner’s sign-in/.test(a.error) && !/not it/.test(JSON.stringify(a)), a);
f = await start(); f.app.deaf = true; a = await week(f, 22, { station: 1, seconds: 840 });
check('nor does a sign-in that never arrived', a.status === 502 && /could not be reached/.test(a.error) && !secret(f, JSON.stringify(a)), a);

// each morning
clock = Date.UTC(2026, 6, 16, 9, 0, 0);   // 5 am on the farm
f = await start(); await worker.scheduled({}, f.env); check('before six in the morning the programs are not read', !f.app.calls.includes('read'), f.app.calls);
later(3600); await worker.scheduled({}, f.env); s = await status(f, f.t);
check('from six every clock\'s programs are read, in one call', f.app.calls.filter(c => c === 'read').length === 1 && s.controllers.every(c => c.online === true) && s.schedule.set && s.schedule.ok === true && !f.app.saves.length, { s: s.schedule, calls: f.app.calls });
later(3700); await worker.scheduled({}, f.env); check('and not again that day', f.app.calls.filter(c => c === 'read').length === 1, f.app.calls);
f.app.broken = true; later(86400 - 3700); await worker.scheduled({}, f.env); s = await status(f, f.t); const since = s.schedule.since;
check('a morning it no longer works is written down, with why', s.schedule.ok === false && /not what it was/.test(s.schedule.why) && since === epoch(), s.schedule);
later(3700); await worker.scheduled({}, f.env); s = await status(f, f.t); check('it is tried again within the hour, and keeps when it began', s.schedule.ok === false && s.schedule.since === since && s.schedule.at === epoch(), s.schedule);
f.app.broken = false; later(3700); await worker.scheduled({}, f.env); s = await status(f, f.t); check('and says so when it is well', s.schedule.ok === true, s.schedule);
clock = Date.UTC(2026, 6, 20, 6, 0, 0); f = await start(); f.app.broken = true; r = await ask(f, 'hw/programs?controller=22', { token: f.t }); f.app.broken = false;   // 2 am, by hand, and it failed
later(4 * 3600 + 60); await worker.scheduled({}, f.env); s = await status(f, f.t);
check('a look by hand that failed at night does not stop that morning\'s check', r.status === 502 && s.schedule.ok === true && s.schedule.at === epoch(), s.schedule);
f = await start('all', { HYDRAWISE_PASSWORD: 'not it' }); for (let i = 0; i < 8; i++) { await worker.scheduled({}, f.env); later(3700); }
check('a password Hydrawise refuses is tried once a day, not every hour', f.app.signins === 1, f.app.signins);
a = await (await ask(f, 'hw/programs?controller=22', { token: f.t })).json(); f.env.HYDRAWISE_PASSWORD = f.app.password;
r = await ask(f, 'hw/programs?controller=22', { token: f.t }); const seen = await r.json(); s = await status(f, f.t);
check('once it is put right, reading a clock\'s programs shows it and clears the fault', /did not accept/.test(a.error) && seen.programs[0].name === 'Tomatoes' && seen.programs[0].zones[1] === 10 && s.schedule.ok === true, { a, seen, s: s.schedule });

// ── Hydrawise's limits and failures ──
w = make(); t = await login(w);
w.hw.controllers = Array.from({ length: 8 }, (_, i) => ({ controller_id: 31 + i, name: 'Clock ' + (i + 1) }));   // eight controllers read each minute would be forty calls in five
for (const c of w.hw.controllers) w.hw.relays[c.controller_id] = [{ relay_id: c.controller_id * 10, relay: 1, name: 'One', next: null, run: 0, until: 0 }];
for (let i = 0; i < 5; i++) { s = await status(w, t); later(56); }   // five looks in under five minutes
const lately = w.hw.asked.length;
check('reads stop short of Hydrawise\'s thirty in five minutes, and the page is told', lately > 16 && lately <= 24 && /as often as it allows/.test(s.note) && s.controllers.length === 8, { lately, note: s.note });
w = make(); t = await login(w); w.hw.limit = true; s = await status(w, t);
check('when Hydrawise asks for a pause the page is told, in a sentence', s.configured && /pause/.test(s.note), s);
w.hw.limit = false; before = w.hw.asked.length; s = await status(w, t);
check('and it is not asked again inside the minute', w.hw.asked.length === before && /pause/.test(s.note));
later(61); s = await status(w, t); check('then it is read again', s.note === '' && s.controllers.length === 2, s);
w = make(); t = await login(w); w.hw.badKey = true; s = await status(w, t);
check('a key Hydrawise does not accept is said as that, without the key', /did not accept the key/.test(s.note) && !JSON.stringify(s).includes(HWKEY), s);
const kept = async x => JSON.parse(await (await x.bucket.get('hw/state')).text());
const first = await kept(w);
check('why a read failed is kept, with its time and without the key', /did not accept the key/.test((first.fault || {}).why) && first.fault.since === epoch() && !JSON.stringify(first).includes(HWKEY), first.fault);
later(61); await worker.scheduled({}, w.env); const second = await kept(w);
check('a fault that lasts keeps the time it began', second.fault.since === first.fault.since && second.fault.at === epoch(), second.fault);
w.hw.badKey = false; later(61); await worker.scheduled({}, w.env); const well = await kept(w);
check('and the first good read clears it', !well.fault && well.controllers.length === 2, well.fault);
w = make(); t = await login(w); w.hw.moved = true; s = await status(w, t);
check('an answer that points to another address is neither followed nor read', /moved to another address/.test(s.note) && s.controllers.length === 0 && w.hw.asked.length === 1, s);
globalThis.fetch = async () => { throw new Error('offline https://api.hydrawise.com/?api_key=' + HWKEY); };
w.env = { PLAN: w.bucket, SYNC_KEY: KEY, HYDRAWISE_KEY: HWKEY }; later(61); s = await status(w, t);
check('a failure to reach Hydrawise never carries the address it was asked at', /could not be reached/.test(s.note) && !JSON.stringify(s).includes(HWKEY), s);

// ── watering history in Cloudflare D1 (binding HISTORY, #601 step 1) ──
function makeWithHistory(opts = {}) {
  const f = fakeBucket();
  const hw = hydrawise();
  const d1 = opts.withDb === false ? null : fakeD1({ migrate: opts.migrate !== false });
  globalThis.fetch = likeCloudflare(hw.fetch);
  const env = {
    PLAN: f.bucket,
    SYNC_KEY: KEY,
    ...(opts.keyed !== false ? { HYDRAWISE_KEY: HWKEY } : {}),
    ...(d1 ? { HISTORY: d1.db } : {}),
    ...(opts.farms ? { SYNC_FARMS: JSON.stringify(opts.farms) } : {})
  };
  return { ...f, hw, d1, env };
}
const historyGet = async (inst, token, query = '', prefix = '') => {
  const path = prefix + 'history/waterings' + (query ? '?' + query : '');
  const res = await ask(inst, path, { token });
  const textBody = await res.text();
  let data = null;
  try {
    data = JSON.parse(textBody);
  } catch (_) {
    data = null;
  }
  return { status: res.status, text: textBody, data };
};
const historyFill = async (inst, token, prefix = '') => {
  const res = await ask(inst, prefix + 'history/backfill', { method: 'POST', token });
  const textBody = await res.text();
  let data = null;
  try {
    data = JSON.parse(textBody);
  } catch (_) {
    data = null;
  }
  return { status: res.status, text: textBody, data };
};
const savePlan = async (inst, token, textBody, baseEtag) => {
  const meta = encodeURIComponent(JSON.stringify({ savedAt: new Date(clock).toISOString(), device: 'd-one', plantings: 12 }));
  return worker.fetch(new Request(base + 'plan', {
    method: 'PUT',
    headers: { origin: SITE, authorization: 'Bearer ' + token, 'x-lrf-base': baseEtag, 'x-lrf-meta': meta },
    body: textBody
  }), inst.env);
};

// 1. Expected farming example & Done-when 1: closed runs go into monthly file and once into D1, surviving next December and renames
{
  clock = Date.UTC(2026, 6, 15, 12, 50, 0);   // 2026-07-15 08:50 EDT
  const frontNoDb = await (await ask(makeWithHistory({ withDb: false }), '', { origin: '' })).text();
  const h = makeWithHistory();
  h.hw.controllers = [{ controller_id: 33, name: 'Greenhouse #2' }];
  h.hw.relays = {
    33: [{ relay_id: 301, relay: 1, name: 'GH2 Drip', next: null, run: 0, until: 0 }]
  };
  const tok = await login(h);
  const frontWithDb = await (await ask(h, '', { origin: '' })).text();
  check('front page says whether the HISTORY database is bound',
    /HISTORY: yes/.test(frontWithDb) && /HISTORY: no/.test(frontNoDb), { frontWithDb, frontNoDb });

  await worker.scheduled({}, h.env);
  for (const hourUtc of [13, 16, 18]) {
    clock = Date.UTC(2026, 6, 15, hourUtc - 1, 58, 30);
    h.hw.schedule(301, 90, 480);
    await worker.scheduled({}, h.env);
    later(120);
    await worker.scheduled({}, h.env);
    for (let step = 0; step < 9; step++) {
      later(60);
      await worker.scheduled({}, h.env);
    }
  }
  const monthFile = JSON.parse(await (await h.bucket.get('hw/log/2026-07')).text());
  const julDay = await historyGet(h, tok, 'from=2026-07-15&to=2026-07-15&zone=33:1');
  check('expected example: three 8-minute Greenhouse #2 runs are in the monthly file and in D1 as 3 rows of 480 seconds',
    monthFile.runs.length === 3 &&
    julDay.status === 200 &&
    julDay.data.waterings.length === 3 &&
    julDay.data.waterings.every(x => x.seconds === 480 && x.planned === 480 && x.zone === '33:1' && x.controller === 33 && x.station === 1 && x.controllerName === 'Greenhouse #2' && x.zoneName === 'GH2 Drip' && x.by === 'schedule' && x.confirmed === true),
    { fileCount: monthFile.runs.length, got: julDay.data });

  // Jump 17 months ahead to next December (past /hw/runs's 14-month window) and rename controller & station
  clock = Date.UTC(2027, 11, 17, 15, 0, 0);
  const decTok = await login(h);
  h.hw.controllers = [{ controller_id: 33, name: 'Greenhouse #2 Renamed' }];
  h.hw.relays[33][0].name = 'Tomatoes East';
  await worker.scheduled({}, h.env);
  const oldHwRuns = await runs(h, decTok, '2026-07-01T00:00:00Z');
  const nextDec = await historyGet(h, decTok, 'from=2026-07-15&to=2026-07-15&zone=33:1');
  check('next December (past 14 months) asking for that July day still returns all 3 rows of 480 seconds with that day\'s names',
    oldHwRuns.length === 0 &&
    nextDec.status === 200 &&
    nextDec.data.waterings.length === 3 &&
    nextDec.data.waterings.every(x => x.seconds === 480 && x.controllerName === 'Greenhouse #2' && x.zoneName === 'GH2 Drip'),
    { oldHwRuns: oldHwRuns.length, nextDec: nextDec.data });
}

// 2. Runs closed via POST /hw/command (stop) & unseen runs (confirmed=false), deduplication, and query filters/validation
{
  clock = Date.UTC(2026, 6, 15, 10, 0, 0);
  const h = makeWithHistory();
  const tok = await login(h);
  await status(h, tok);
  await command(h, tok, { action: 'run', controller: 11, zone: 101, seconds: 600 });
  later(65);
  await status(h, tok);
  later(85);
  const stopped = await command(h, tok, { action: 'stop', controller: 11, zone: 101 });
  const afterStop = await historyGet(h, tok, 'zone=11:1');
  check('a run stopped via /hw/command is written to D1 immediately beside its monthly file',
    stopped.status === 200 &&
    afterStop.status === 200 &&
    afterStop.data.waterings.length === 1 &&
    afterStop.data.waterings[0].by === 'planner' &&
    afterStop.data.waterings[0].seconds === 150 &&
    afterStop.data.waterings[0].confirmed === true,
    afterStop.data);

  // Unseen planner run closes with confirmed: false (proving integer 0 binding, not JS boolean)
  later(40);
  await command(h, tok, { action: 'run', controller: 22, zone: 201, seconds: 300 });
  h.hw.relays[22][0].until = 0;
  later(70);
  await status(h, tok);
  later(120);
  await status(h, tok);
  const unseen = await historyGet(h, tok, 'zone=22:1');
  check('an unseen planner run is stored in D1 with confirmed false without type errors',
    unseen.status === 200 &&
    unseen.data.waterings.length === 1 &&
    unseen.data.waterings[0].confirmed === false &&
    unseen.data.waterings[0].zone === '22:1',
    unseen.data);

  // Same run seen twice stays one row (re-running backfill and re-inserting duplicate run in file)
  const fileKey = 'hw/log/2026-07';
  const existing = JSON.parse(await (await h.bucket.get(fileKey)).text());
  await h.bucket.put(fileKey, JSON.stringify({ runs: [...existing.runs, existing.runs[0]] }), { httpMetadata: { contentType: 'application/json' } });
  const fillDup = await historyFill(h, tok);
  const allRows = await historyGet(h, tok);
  check('the same run seen twice is still one row in the database',
    fillDup.status === 200 &&
    fillDup.data.inserted === 0 &&
    fillDup.data.agree === true &&
    allRows.data.waterings.length === 2,
    { fillDup: fillDup.data, count: allRows.data.waterings.length });

  // Query filtering by date, ISO timestamp with offset, zone, zone_id, and voided exclusion
  h.d1.sqlite.prepare(
    'INSERT INTO waterings (farm, id, source, month, started_at, seconds, planned_seconds, by, confirmed, controller_id, controller_name, station, relay_id, zone, zone_name, zone_id, beds_json, flow_json, feed_json, voided_at, replaces_id, recorded_at) ' +
    'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run('', 'step2-typed-1', 'planner', '2026-07', '2026-07-16T15:00:00.000Z', 360, 360, 'grower', 1, null, '', null, null, 'z-north', 'North beds', 'z-north', '["b1"]', '{"gpm":2}', '{"ec":1.2}', null, null, '2026-07-16T15:06:00.000Z');
  h.d1.sqlite.prepare(
    'INSERT INTO waterings (farm, id, source, month, started_at, seconds, planned_seconds, by, confirmed, controller_id, controller_name, station, relay_id, zone, zone_name, zone_id, beds_json, flow_json, feed_json, voided_at, replaces_id, recorded_at) ' +
    'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run('', 'step2-voided', 'planner', '2026-07', '2026-07-16T16:00:00.000Z', 300, 300, 'grower', 1, null, '', null, null, 'z-north', 'North beds', 'z-north', null, null, null, '2026-07-16T16:10:00.000Z', null, '2026-07-16T16:05:00.000Z');
  const byZoneId = await historyGet(h, tok, 'zone=z-north');
  const byOffset = await historyGet(h, tok, 'from=' + encodeURIComponent('2026-07-16T10:00:00-04:00') + '&to=' + encodeURIComponent('2026-07-16T12:00:00-04:00'));
  const badFrom = await historyGet(h, tok, 'from=not-a-date');
  const badDay = await historyGet(h, tok, 'from=2026-02-30');
  const floatingTs = await historyGet(h, tok, 'from=2026-07-15T12:00:00');
  const inverted = await historyGet(h, tok, 'from=2026-07-20&to=2026-07-10');
  const wrongMethod = await ask(h, 'history/waterings', { method: 'POST', token: tok, body: {} });
  const wrongBackfillMethod = await ask(h, 'history/backfill', { method: 'GET', token: tok });
  const wrongPath = await ask(h, 'history/unknown', { token: tok });
  check('query filters by zone_id, excludes voided rows, parses timezone offsets, and rejects bad bounds or methods',
    byZoneId.status === 200 &&
    byZoneId.data.waterings.length === 1 &&
    byZoneId.data.waterings[0].beds[0] === 'b1' &&
    byZoneId.data.waterings[0].flow.gpm === 2 &&
    byZoneId.data.waterings[0].feed.ec === 1.2 &&
    byOffset.status === 200 &&
    byOffset.data.waterings.length === 1 &&
    byOffset.data.waterings[0].id === 'step2-typed-1' &&
    badFrom.status === 400 &&
    badDay.status === 400 &&
    floatingTs.status === 400 &&
    inverted.status === 400 &&
    wrongMethod.status === 404 &&
    wrongBackfillMethod.status === 404 &&
    wrongPath.status === 404,
    { byZoneId: byZoneId.data, byOffset: byOffset.data, statuses: [badFrom.status, badDay.status, floatingTs.status, inverted.status, wrongMethod.status, wrongBackfillMethod.status, wrongPath.status] });
}

// Two requests closing the same run can give it two lengths: the file keeps the first, and the database must hold that one
{
  clock = Date.UTC(2026, 6, 15, 10, 0, 0);
  const two = makeWithHistory();
  const twoTok = await login(two);
  await status(two, twoTok);
  const start = Math.floor(clock / 1000);
  await command(two, twoTok, { action: 'run', controller: 11, zone: 101, seconds: 600 });
  later(180);
  const first = {
    id: `11:101:${start}`, c: 11, cn: 'Field', relay: 1, zn: 'Garden 1', start: new Date(start * 1000).toISOString(),
    seconds: 150, planned: 600, by: 'planner', confirmed: true
  };
  await two.bucket.put('hw/log/2026-07', JSON.stringify({ runs: [first] }));
  await command(two, twoTok, { action: 'stop', controller: 11, zone: 101 });
  const inFile = JSON.parse(await (await two.bucket.get('hw/log/2026-07')).text()).runs;
  const inDb = (await historyGet(two, twoTok, 'zone=11:1')).data.waterings;
  check('a run closed twice with two lengths has the length of the monthly file in D1',
    inFile.length === 1 && inFile[0].seconds === 150 && inDb.length === 1 && inDb[0].seconds === 150,
    { inFile, inDb });
}

// 3. Done-when 2: database MISSING changes nothing for plan, clocks, or monthly file; later run puts missed rows in
{
  clock = Date.UTC(2026, 6, 15, 10, 0, 0);
  const h = makeWithHistory({ withDb: false });
  const tok = await login(h);
  const planPut = await savePlan(h, tok, 'PLAN WITH NO DB', 'none');
  const planBack = await (await ask(h, 'plan', { token: tok })).text();
  await worker.scheduled({}, h.env);
  h.hw.schedule(101, 90, 480);
  later(60);
  await worker.scheduled({}, h.env);
  later(60);
  await worker.scheduled({}, h.env);
  for (let i = 0; i < 9; i++) {
    later(60);
    await worker.scheduled({}, h.env);
  }
  const missingRead = await historyGet(h, tok);
  const missingFill = await historyFill(h, tok);
  const r2Runs = JSON.parse(await (await h.bucket.get('hw/log/2026-07')).text()).runs;
  check('database missing: plan, clocks and monthly file work unchanged, and /history answers 503',
    planPut.status === 200 &&
    planBack === 'PLAN WITH NO DB' &&
    r2Runs.length === 1 &&
    r2Runs[0].seconds === 480 &&
    missingRead.status === 503 &&
    missingFill.status === 503,
    { planStatus: planPut.status, r2Count: r2Runs.length, missingRead: missingRead.status, missingFill: missingFill.status });

  // Bind the database later and let a scheduled tick catch up the missed row
  const d1 = fakeD1();
  h.env.HISTORY = d1.db;
  later(61);
  await worker.scheduled({}, h.env);
  const caughtUp = await historyGet(h, tok);
  check('once the database is bound, a later scheduled run puts the missed row in',
    caughtUp.status === 200 &&
    caughtUp.data.waterings.length === 1 &&
    caughtUp.data.waterings[0].seconds === 480 &&
    caughtUp.data.waterings[0].zone === '11:1',
    caughtUp.data);
}

// 4. Done-when 2: database FULL changes nothing for plan, clocks, or monthly file; later run (cron or next close) puts missed rows in
{
  clock = Date.UTC(2026, 6, 15, 10, 0, 0);
  const h = makeWithHistory();
  const tok = await login(h);
  await status(h, tok);
  h.d1.setMode('full');
  const planPut = await savePlan(h, tok, 'PLAN WITH FULL DB', 'none');
  await command(h, tok, { action: 'run', controller: 11, zone: 101, seconds: 300 });
  later(65);
  await status(h, tok);
  later(60);
  const stopFull = await command(h, tok, { action: 'stop', controller: 11, zone: 101 });
  const fillFull = await historyFill(h, tok);
  const r2Runs = JSON.parse(await (await h.bucket.get('hw/log/2026-07')).text()).runs;
  check('database full: plan, clocks and monthly file work unchanged, command gives no error or late note, and D1 has 0 rows',
    planPut.status === 200 &&
    stopFull.status === 200 &&
    stopFull.ok === true &&
    !stopFull.note &&
    r2Runs.length === 1 &&
    h.d1.allRows().length === 0 &&
    fillFull.status === 502 &&
    !/SQLITE_FULL/.test(fillFull.text),
    { stopFull, r2Count: r2Runs.length, dbCount: h.d1.allRows().length, fillFull });

  // Recover DB: next scheduled run puts the missed row in
  h.d1.setMode('ok');
  later(61);
  await worker.scheduled({}, h.env);
  const afterCron = await historyGet(h, tok);
  check('after a full database recovers, a later scheduled run puts the missed row in',
    afterCron.status === 200 && afterCron.data.waterings.length === 1, afterCron.data);

  // Now fail on run #2, recover, and close run #3 (WITHOUT running scheduled): in-month etag mismatch heals run #2 too
  h.d1.setMode('full');
  later(130);
  await command(h, tok, { action: 'run', controller: 11, zone: 102, seconds: 300 });
  later(45);
  await command(h, tok, { action: 'stop', controller: 11, zone: 102 });
  const rowsAfterMiss = h.d1.allRows().length;
  h.d1.setMode('ok');
  later(45);
  await command(h, tok, { action: 'run', controller: 22, zone: 201, seconds: 300 });
  later(45);
  await command(h, tok, { action: 'stop', controller: 22, zone: 201 });
  const afterNextClose = await historyGet(h, tok);
  check('closing a later run in the same month after a D1 outage also catches up the missed run',
    rowsAfterMiss === 1 && afterNextClose.status === 200 && afterNextClose.data.waterings.length === 3,
    { rowsAfterMiss, got: afterNextClose.data });
}

// 5. Done-when 2: database SLOW (never settles) never stalls plan, clocks, commands or cron; later run catches up
{
  clock = Date.UTC(2026, 6, 15, 10, 0, 0);
  const h = makeWithHistory();
  const tok = await login(h);
  await status(h, tok);
  await command(h, tok, { action: 'run', controller: 11, zone: 101, seconds: 300 });
  later(65);
  await status(h, tok);
  later(60);

  const realTimeout = globalThis.setTimeout;
  const waits = [];
  globalThis.setTimeout = (run, ms) => {
    waits.push(ms);
    return realTimeout(run, 5);
  };
  h.d1.setMode('slow');
  let planRes, stopSlow, readSlow, fillSlow;
  try {
    planRes = await savePlan(h, tok, 'PLAN WITH SLOW DB', 'none');
    const waitsAfterPlan = waits.length;
    stopSlow = await command(h, tok, { action: 'stop', controller: 11, zone: 101 });
    readSlow = await historyGet(h, tok);
    fillSlow = await historyFill(h, tok);
    later(61);
    await worker.scheduled({}, h.env);
    check('database slow: plan has no DB wait, commands and cron finish promptly, and /history gives up with 502',
      planRes.status === 200 &&
      waitsAfterPlan === 0 &&
      stopSlow.status === 200 &&
      !stopSlow.note &&
      readSlow.status === 502 &&
      fillSlow.status === 502 &&
      waits.length >= 3 &&
      waits.every(ms => ms <= 15000),
      { planStatus: planRes.status, waitsAfterPlan, stopSlow, readSlow: readSlow.status, fillSlow: fillSlow.status, waits });
  } finally {
    globalThis.setTimeout = realTimeout;
  }
  const r2Slow = JSON.parse(await (await h.bucket.get('hw/log/2026-07')).text()).runs;
  h.d1.setMode('ok');
  later(61);
  await worker.scheduled({}, h.env);
  const caughtSlow = await historyGet(h, tok);
  check('a run missed while the database was slow stays in the monthly file and is caught up once it answers again',
    r2Slow.length === 1 && caughtSlow.status === 200 && caughtSlow.data.waterings.length === 1,
    { r2Slow: r2Slow.length, caughtSlow: caughtSlow.data });
}

// 6. Done-when 2: database FAILING (runtime error, unmigrated table, and success:false)
{
  clock = Date.UTC(2026, 6, 15, 10, 0, 0);
  const h = makeWithHistory();
  const tok = await login(h);
  await status(h, tok);
  h.d1.setMode('fail');
  await command(h, tok, { action: 'run', controller: 11, zone: 101, seconds: 240 });
  later(65);
  await status(h, tok);
  later(60);
  const stopFail = await command(h, tok, { action: 'stop', controller: 11, zone: 101 });
  const readFail = await historyGet(h, tok);
  const fillFail = await historyFill(h, tok);
  check('database failing: command and monthly file succeed, and /history answers 502 without leaking internal error text',
    stopFail.status === 200 &&
    !stopFail.note &&
    JSON.parse(await (await h.bucket.get('hw/log/2026-07')).text()).runs.length === 1 &&
    readFail.status === 502 &&
    fillFail.status === 502 &&
    !/simulated|D1_ERROR/.test(readFail.text + fillFail.text),
    { stopFail, readFail, fillFail });

  h.d1.setMode('returnFailure');
  const readRetFalse = await historyGet(h, tok);
  const fillRetFalse = await historyFill(h, tok);
  check('a D1 result with success:false is treated as a failure (502), never as an empty history',
    readRetFalse.status === 502 && fillRetFalse.status === 502,
    { readRetFalse: readRetFalse.status, fillRetFalse: fillRetFalse.status });

  h.d1.setMode('ok');
  later(61);
  await worker.scheduled({}, h.env);
  const afterRecover = await historyGet(h, tok);
  check('once a failing database recovers, a later scheduled run puts the missed row in',
    afterRecover.status === 200 && afterRecover.data.waterings.length === 1, afterRecover.data);

  // Unmigrated database (no tables yet)
  const u = makeWithHistory({ migrate: false });
  const ut = await login(u);
  await status(u, ut);
  await command(u, ut, { action: 'run', controller: 11, zone: 101, seconds: 180 });
  later(65);
  await status(u, ut);
  later(60);
  const stopUnmig = await command(u, ut, { action: 'stop', controller: 11, zone: 101 });
  const readUnmig = await historyGet(u, ut);
  const sql = readFileSync(new URL('../worker/migrations/0001_waterings.sql', import.meta.url), 'utf8');
  u.d1.sqlite.exec(sql);
  later(61);
  await worker.scheduled({}, u.env);
  const afterMigrate = await historyGet(u, ut);
  check('an unmigrated database never breaks the clocks, and catches up once the migration is applied',
    stopUnmig.status === 200 && readUnmig.status === 502 && afterMigrate.status === 200 && afterMigrate.data.waterings.length === 1,
    { stopUnmig, readUnmig: readUnmig.status, afterMigrate: afterMigrate.data });
}

// 7. Done-when 3: filling from the files twice gives the same rows as once, counts by month agree, and steady-state cron skips unchanged months
{
  clock = Date.UTC(2026, 8, 1, 12, 0, 0);
  const h = makeWithHistory();
  const tok = await login(h);
  const junRuns = Array.from({ length: 65 }, (_, i) => {
    const startSec = Math.floor(Date.UTC(2026, 5, 1 + Math.floor(i / 3), 8 + (i % 3) * 3, 0, 0) / 1000);
    return {
      id: `11:101:${startSec}`,
      c: 11,
      cn: 'Barn clock',
      relay: 1,
      zn: 'North zone',
      start: new Date(startSec * 1000).toISOString(),
      seconds: 420,
      planned: 420,
      by: 'schedule',
      confirmed: true
    };
  });
  const julRuns = [
    { id: '11:102:1783000000', c: 11, cn: 'Barn clock', relay: 2, zn: 'South zone', start: '2026-07-02T13:46:40.000Z', seconds: 300, planned: 300, by: 'schedule', confirmed: true },
    { id: '11:102:1783000000', c: 11, cn: 'Barn clock', relay: 2, zn: 'South zone', start: '2026-07-02T13:46:40.000Z', seconds: 300, planned: 300, by: 'schedule', confirmed: true },
    { id: '22:201:1783500000', c: 22, cn: 'Tunnel clock', relay: 1, zn: 'Tunnel', start: '2026-07-08T08:40:00.000Z', seconds: 600, planned: 600, by: 'planner', confirmed: true },
    { id: '22:201:1784000000', c: 22, cn: 'Tunnel clock', relay: 1, zn: 'Tunnel', start: '2026-07-14T03:33:20.000Z', seconds: 180, planned: 0, by: 'controller', confirmed: true }
  ];
  const augRuns = [
    { id: '11:101:1786000000', c: 11, cn: 'Barn clock', relay: 1, zn: 'North zone', start: '2026-08-06T07:06:40.000Z', seconds: 480, planned: 480, by: 'schedule', confirmed: true },
    { id: '11:101:1786100000', c: 11, cn: 'Barn clock', relay: 1, zn: 'North zone', start: '2026-08-07T10:53:20.000Z', seconds: 480, planned: 480, by: 'schedule', confirmed: true },
    { id: '', c: 11, cn: 'Bad', relay: 1, zn: 'Bad', start: 'not-a-date', seconds: 0, planned: 0, by: 'schedule', confirmed: true }
  ];
  await h.bucket.put('hw/log/2026-06', JSON.stringify({ runs: junRuns }), { httpMetadata: { contentType: 'application/json' } });
  await h.bucket.put('hw/log/2026-07', JSON.stringify({ runs: julRuns }), { httpMetadata: { contentType: 'application/json' } });
  await h.bucket.put('hw/log/2026-08', JSON.stringify({ runs: augRuns }), { httpMetadata: { contentType: 'application/json' } });
  await h.bucket.put('hw/log/notes.txt', 'ignore me');

  const fill1 = await historyFill(h, tok);
  const rows1 = await historyGet(h, tok);
  const fill2 = await historyFill(h, tok);
  const rows2 = await historyGet(h, tok);
  check('filling from monthly files (including >50 runs in one month) inserts every valid run once and counts by month agree',
    fill1.status === 200 &&
    fill1.data.ok === true &&
    fill1.data.files === 3 &&
    fill1.data.inserted === 70 &&
    fill1.data.total === 70 &&
    fill1.data.fileTotal === 70 &&
    fill1.data.agree === true &&
    fill1.data.months['2026-06'].files === 65 &&
    fill1.data.months['2026-06'].database === 65 &&
    fill1.data.months['2026-07'].files === 3 &&
    fill1.data.months['2026-07'].database === 3 &&
    fill1.data.months['2026-08'].files === 2 &&
    fill1.data.months['2026-08'].database === 2,
    fill1.data);
  check('filling from the files twice gives the exact same rows as once, with 0 new rows inserted',
    fill2.status === 200 &&
    fill2.data.inserted === 0 &&
    fill2.data.total === 70 &&
    fill2.data.agree === true &&
    JSON.stringify(rows1.data.waterings) === JSON.stringify(rows2.data.waterings),
    { fill2: fill2.data, len1: rows1.data.waterings.length, len2: rows2.data.waterings.length });

  // Steady-state scheduled() reads ZERO hw/log/ files when every month etag matches history_months
  const logStart = h.log.length;
  later(61);
  await worker.scheduled({}, h.env);
  const hwLogGets = h.log.slice(logStart).filter(([op, key]) => op === 'get' && key.startsWith('hw/log/'));
  check('steady-state cron catch-up reads no monthly files when every etag is already synced',
    hwLogGets.length === 0, hwLogGets);

  // If D1 counts diverge from the monthly files (e.g. a file was removed), backfill reports agree: false
  await h.bucket.delete('hw/log/2026-08');
  const mismatch = await historyFill(h, tok);
  check('backfill flags agree false when database and file counts by month disagree',
    mismatch.status === 200 &&
    mismatch.data.agree === false &&
    mismatch.data.months['2026-08'].files === 0 &&
    mismatch.data.months['2026-08'].database === 2,
    mismatch.data);
}

// 8. Done-when 4: farm isolation & no key or token in any row, response or DB log
{
  clock = Date.UTC(2026, 6, 15, 10, 0, 0);
  const FRIEND_A = 'meadow green radish four';
  const FRIEND_B = 'hollow oak clover nine';
  const h = makeWithHistory({ farms: { meadow: FRIEND_A, 'hollow-oak': FRIEND_B } });
  const ownerTok = await login(h);
  const meadowTok = (await (await ask(h, 'f/meadow/login', { method: 'POST', body: { key: FRIEND_A } })).json()).token;
  const hollowTok = (await (await ask(h, 'f/hollow-oak/login', { method: 'POST', body: { key: FRIEND_B } })).json()).token;

  // Seed owner monthly file and friend meadow's monthly file in their own R2 prefixes
  await h.bucket.put('hw/log/2026-07', JSON.stringify({
    runs: [{ id: '11:101:1784110000', c: 11, cn: 'Owner clock', relay: 1, zn: 'Owner zone', start: '2026-07-15T10:06:40.000Z', seconds: 480, planned: 480, by: 'schedule', confirmed: true }]
  }), { httpMetadata: { contentType: 'application/json' } });
  await h.bucket.put('farms/meadow/hw/log/2026-07', JSON.stringify({
    runs: [{ id: '11:101:1784110000', c: 11, cn: 'Meadow clock', relay: 1, zn: 'Meadow zone', start: '2026-07-15T10:06:40.000Z', seconds: 300, planned: 300, by: 'schedule', confirmed: true }]
  }), { httpMetadata: { contentType: 'application/json' } });

  const ownerFill = await historyFill(h, ownerTok);
  const meadowFill = await historyFill(h, meadowTok, 'f/meadow/');
  const hollowFill = await historyFill(h, hollowTok, 'f/hollow-oak/');

  // Also add rows with a shared zone_id across both farms to test OR-clause parenthesization
  h.d1.sqlite.prepare('UPDATE waterings SET zone_id = ? WHERE farm = ?').run('shared-zone', '');
  h.d1.sqlite.prepare('UPDATE waterings SET zone_id = ? WHERE farm = ?').run('shared-zone', 'farms/meadow/');

  const ownerRows = await historyGet(h, ownerTok);
  const ownerSharedZone = await historyGet(h, ownerTok, 'zone=shared-zone');
  const meadowRows = await historyGet(h, meadowTok, '', 'f/meadow/');
  const meadowSharedZone = await historyGet(h, meadowTok, 'zone=shared-zone', 'f/meadow/');
  const meadowSpoofFarm = await historyGet(h, meadowTok, 'farm=&zone=11:1', 'f/meadow/');
  const meadowSqli = await historyGet(h, meadowTok, 'zone=' + encodeURIComponent("' OR '1'='1"), 'f/meadow/');
  const hollowRows = await historyGet(h, hollowTok, '', 'f/hollow-oak/');

  const noAuth = await ask(h, 'history/waterings');
  const badOrigin = await ask(h, 'history/waterings', { token: ownerTok, origin: 'https://evil.example' });
  const friendOnOwner = await ask(h, 'history/waterings', { token: meadowTok });
  const ownerOnFriend = await ask(h, 'f/meadow/history/waterings', { token: ownerTok });
  const friendOnOtherFriend = await ask(h, 'f/hollow-oak/history/waterings', { token: meadowTok });
  const unsetNoTok = await ask(h, 'f/nobody/history/waterings');
  const knownNoTok = await ask(h, 'f/meadow/history/waterings');

  check('each farm reads and backfills only its own watering rows, even with identical run ids, shared zone_id, farm= spoof or SQL injection',
    ownerFill.data.total === 1 &&
    meadowFill.data.total === 1 &&
    hollowFill.data.total === 0 &&
    ownerRows.data.waterings.length === 1 &&
    ownerRows.data.waterings[0].controllerName === 'Owner clock' &&
    ownerSharedZone.data.waterings.length === 1 &&
    ownerSharedZone.data.waterings[0].controllerName === 'Owner clock' &&
    meadowRows.data.waterings.length === 1 &&
    meadowRows.data.waterings[0].controllerName === 'Meadow clock' &&
    meadowSharedZone.data.waterings.length === 1 &&
    meadowSharedZone.data.waterings[0].controllerName === 'Meadow clock' &&
    meadowSpoofFarm.data.waterings.length === 1 &&
    meadowSpoofFarm.data.waterings[0].controllerName === 'Meadow clock' &&
    meadowSqli.status === 200 &&
    meadowSqli.data.waterings.length === 0 &&
    hollowRows.data.waterings.length === 0,
    { ownerRows: ownerRows.data, meadowRows: meadowRows.data, hollowRows: hollowRows.data, meadowSharedZone: meadowSharedZone.data });

  check('cross-farm tokens, missing tokens, bad origins and unset farm names are all refused',
    noAuth.status === 401 &&
    badOrigin.status === 403 &&
    friendOnOwner.status === 401 &&
    ownerOnFriend.status === 401 &&
    friendOnOtherFriend.status === 401 &&
    unsetNoTok.status === 401 &&
    unsetNoTok.status === knownNoTok.status &&
    (await unsetNoTok.text()) === (await knownNoTok.text()),
    [noAuth.status, badOrigin.status, friendOnOwner.status, ownerOnFriend.status, friendOnOtherFriend.status, unsetNoTok.status]);

  // Verify no key, passphrase or token is stored in any D1 row, query param or response
  const dump = JSON.stringify({
    waterings: h.d1.allRows('waterings'),
    months: h.d1.allRows('history_months'),
    queries: h.d1.queries,
    responses: [ownerRows.text, meadowRows.text, ownerFill.text, meadowFill.text]
  });
  const secrets = [KEY, HWKEY, FRIEND_A, FRIEND_B, ownerTok, meadowTok, hollowTok];
  const leaked = secrets.filter(sec => dump.includes(sec));
  check('no passphrase, API key or sign-in token appears in any database row, query or response',
    leaked.length === 0, leaked);
}

// 9. Wrangler deploy config declares the HISTORY D1 binding cleanly
{
  const wranglerText = readFileSync(new URL('../worker/lrf-plan-sync.wrangler.jsonc', import.meta.url), 'utf8');
  const wrangler = JSON.parse(wranglerText.replace(/^\s*\/\/.*$/gm, ''));
  const d1 = Array.isArray(wrangler.d1_databases) ? wrangler.d1_databases.find(x => x.binding === 'HISTORY') : null;
  check('wrangler deploy file declares the HISTORY D1 binding for lrf-history with migrations_dir',
    !!d1 &&
    d1.database_name === 'lrf-history' &&
    typeof d1.database_id === 'string' &&
    d1.database_id.length > 0 &&
    d1.migrations_dir === 'migrations',
    d1);
}

globalThis.fetch = realFetch;
finished = true;


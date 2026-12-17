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
  const hw = { asked: [], limit: false, badKey: false, refuse: false, moved: false,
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


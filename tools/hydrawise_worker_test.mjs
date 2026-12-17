// The irrigation routes of the plan sync service (/hw), exercised in Node against a stand-in bucket and a stand-in Hydrawise.
// No controller, account or key of any grower is used or named here.
import worker from '../worker/lrf-plan-sync.js';
import { fakeBucket } from './fake_r2.mjs';
import { likeCloudflare } from './edge_fetch.mjs';

const KEY = 'correct horse battery', HWKEY = 'hw-secret-key-000', SITE = 'https://loftyendeavors.github.io', base = 'https://sync.example/';
const results = [], check = (name, ok, detail) => { results.push((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(detail))); if (!ok) process.exitCode = 1; };
process.on('exit', () => { console.log(results.join('\n')); console.log(results.filter(x => x.startsWith('ok')).length + ' of ' + results.length + ' passed'); });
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
globalThis.fetch = realFetch;

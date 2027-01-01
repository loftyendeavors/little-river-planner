// The planner's sync client (js/sync.js) and the sync Worker's own code together, in Node: two or three "browsers" with
// made-up plans, a stand-in bucket, and no network.
// usage: node tools/sync_client_test.mjs [dir holding sync.js and merge.js] [dir holding the build before's sync.js]
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import worker from '../worker/lrf-plan-sync.js';
import { fakeBucket } from './fake_r2.mjs';
import { fakeMail } from './fake_mail.mjs';
import { fakeD1 } from './fake_d1.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)), require = createRequire(import.meta.url);
const DIR = path.resolve(process.argv[2] || path.join(here, '..', 'js'));
const Sync = require(path.join(DIR, 'sync.js')), Merge = require(path.join(DIR, 'merge.js'));
// the build before's client, where it is given: it stands for a page that was not reloaded after a release
const Before = process.argv[3] ? (() => { const g = globalThis.LRFSync; try { return require(path.resolve(process.argv[3], 'sync.js')); } catch (_) { return null; } finally { globalThis.LRFSync = g; } })() : null;
const KEY = 'correct horse battery', URL_ = 'https://sync.example', SITE = 'https://loftyendeavors.github.io';
// The report is printed as the process ends, whatever happens on the way: a line that throws is one failed line, not a silent stop.
process.on('exit', () => { console.log(results.join('\n')); console.log(results.filter(x => x.startsWith('ok')).length + ' of ' + results.length + ' passed'); });
process.on('uncaughtException', error => { results.push('FAIL the test ran to its end ' + JSON.stringify(String(error && error.stack || error).slice(0, 300))); process.exitCode = 1; process.exit(); });
const results = [], check = (name, ok, detail) => { results.push((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(detail))); if (!ok) process.exitCode = 1; };

function world() {
  const f = fakeBucket(), w = { ...f, env: { PLAN: f.bucket, SYNC_KEY: KEY }, down: false, calls: [] };
  w.fetch = async (url, init = {}) => {
    w.calls.push(`${init.method || 'GET'} ${String(url).replace(URL_, '')}`);
    if (w.down) throw new TypeError('Failed to fetch');
    return worker.fetch(new Request(url, { method: init.method, body: init.body, headers: { origin: SITE, ...(init.headers || {}) } }), w.env);
  };
  w.text = async key => { const rec = w.store.get(key); if (!rec) return null; const meta = JSON.parse((rec.customMetadata && rec.customMetadata.m) || '{}'); return Sync.unpack(rec.bytes, meta.enc); };
  return w;
}
const fnv = text => { let x = 2166136261; for (let i = 0; i < text.length; i++) x = Math.imul(x ^ text.charCodeAt(i), 16777619); return (x >>> 0).toString(36); };
/** A stand-in for the app in one browser. */
function browser(w, name, plan, Impl = Sync) {
  const b = { world: w, name, plan: plan || null, loads: 0, extrasCalls: 0, said: [], opened: [], gotPhotos: [], map: null, thumbs: null, held: false, saved: null, timers: [], openOk: true };
  const host = {
    mode: () => (b.held ? 'held' : b.plan ? 'plan' : 'sample'),
    key: () => fnv(JSON.stringify(b.plan)),
    payload: async () => { const p = b.plan; return { text: JSON.stringify(p), savedAt: new Date().toISOString(), key: fnv(JSON.stringify(p)), plantings: p.plantings.length, waiting: 0, year: 2027 }; },
    extrasKey: () => fnv(JSON.stringify([b.map ? Array.from(b.map.bytes) : null, b.thumbs])),
    extras: async () => { b.extrasCalls++; return { map: b.map, thumbs: b.thumbs }; },
    photos: async ({ image, thumbs }) => { b.gotPhotos.push({ image: !!image, thumbs: !!thumbs }); if (image) b.map = { bytes: image.bytes, mime: image.mime }; if (thumbs != null) b.thumbs = thumbs; },
    open: async (text, o) => { b.opened.push(o); if (b.during) await b.during(); if (!b.openOk || (o.may && !o.may())) return false; b.plan = JSON.parse(text); b.loads++; b.map = o.image ? { bytes: o.image.bytes, mime: o.image.mime } : o.sameMap ? b.map : null; if (o.thumbs != null) b.thumbs = o.thumbs; return { key: host.key(), loads: b.loads }; },
    loads: () => b.loads, device: () => 'd-' + name, say: m => b.said.push(m)
  };
  const env = { supported: true, fetch: (...args) => w.fetch(...args), storage: { get: () => b.saved, set: v => { b.saved = v; } }, setTimeout: (fn, ms) => { const t = { fn, ms }; b.timers.push(t); return t; }, clearTimeout: t => { b.timers = b.timers.filter(x => x !== t); } };
  b.env = env;
  b.make = () => { b.sync = Impl.create(host, env); return b.sync; };
  /** Let the waiting timers fire (a send a few seconds after a change, a retry), but not a request's own time limit. */
  b.tick = async () => { for (let i = 0; i < 6; i++) { const due = b.timers.filter(t => t.ms < 400000 && t.ms !== Sync.timing.timeout); if (!due.length) break; b.timers = b.timers.filter(t => !due.includes(t)); for (const t of due) t.fn(); await b.sync.run('settle').catch(() => {}); } return b.sync.info(); };
  b.change = async edit => { b.plan = { ...b.plan, plantings: [...b.plan.plantings, { id: edit }] }; b.sync.touch(); return b.tick(); };
  b.host = host;
  b.make();
  return b;
}
/**
 * The same stand-in with the browser's own storage: the plan it holds and the count beside it. A save can be refused (`full`:
 * no room) or still be waiting when the plan is sent (`late`). `start` is the page opened again: it holds what storage holds.
 */
function stored(b, disk) {
  b.disk = disk || { plan: b.plan, n: 1 }; b.plan = b.disk.plan; b.full = false; b.late = false;
  b.host.stored = () => ({ n: b.disk.n, ok: b.disk.plan === b.plan });
  b.save = () => { if (b.full) return false; b.disk = { plan: b.plan, n: b.disk.n + 1 }; b.sync.saved(); return true; };
  b.edit = async (id, send = true) => { b.plan = { ...b.plan, plantings: [...b.plan.plantings, { id }] }; if (!b.late) b.save(); if (!send) return b.sync.info(); b.sync.touch(); return b.tick(); };
  b.start = () => { const next = browser(b.world, b.name); next.saved = b.saved; return stored(next, b.disk); };
  b.note = () => JSON.parse(b.saved || '{}');
  b.make();
  return b;
}
const planOf = (n, tag) => ({ gardens: [], beds: [], plantings: Array.from({ length: n }, (_, i) => ({ id: `${tag}-${i}`, crop: 'lettuce' })), settings: { year: 2027 } });
/** The same stand-in with a place for the plan kept to compare with (js/kept.js on a page): one record, which a full database refuses. */
function keeping(b) {
  b.keptRec = null; b.keptFull = false; b.keptPuts = 0;
  b.env.kept = {
    put: async r => {
      b.keptPuts++;
      // a database that never answers: sync's own time limit for it is what ends the wait (its timer is turned here, since no clock runs in this test)
      if (b.keptHangs) { setTimeout(() => { for (const t of b.timers.filter(x => x.ms === Sync.timing.kept)) t.fn(); }, 1); return new Promise(() => {}); }
      if (b.keptFull) throw new Error('The database is full.'); b.keptRec = { etag: r.etag, key: r.key, at: r.at, bytes: r.text.length, text: r.text }; return b.keptRec;
    },
    note: async () => (b.keptRec ? { etag: b.keptRec.etag, key: b.keptRec.key, at: b.keptRec.at, bytes: b.keptRec.bytes } : null),
    get: async () => { b.keptGets = (b.keptGets || 0) + 1; return b.keptHangs ? new Promise(() => {}) : b.keptRec ? { ...b.keptRec } : null; },
    clear: async () => { b.keptRec = null; return true; } };
  b.make();
  return b;
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ── what to do, from what each side holds ──
check('nothing in the cloud and a plan here: send it', Sync.decide({ base: null, cloud: null, dirty: true, sample: false }) === 'push-first');
check('nothing in the cloud and only the sample here: do nothing', Sync.decide({ base: null, cloud: null, dirty: false, sample: true }) === 'nothing');
check('a plan in the cloud and only the sample here: open it', Sync.decide({ base: null, cloud: 'e1', dirty: false, sample: true }) === 'pull');
check('a plan in each, never synced: ask', Sync.decide({ base: null, cloud: 'e1', dirty: true, sample: false }) === 'ask-first' && Sync.decide({ base: null, cloud: 'e1', dirty: false, sample: false }) === 'ask-first');
check('in step and unchanged: nothing to do', Sync.decide({ base: 'e1', cloud: 'e1', dirty: false, sample: false }) === 'in-step');
check('in step and changed here: send', Sync.decide({ base: 'e1', cloud: 'e1', dirty: true, sample: false }) === 'push');
check('changed there only: newer', Sync.decide({ base: 'e1', cloud: 'e2', dirty: false, sample: false }) === 'newer');
check('changed on both sides: a conflict, never a send', Sync.decide({ base: 'e1', cloud: 'e2', dirty: true, sample: false }) === 'conflict');
check('an address is https, with or without the prefix typed', Sync.address(' lrf-plan-sync.someone.workers.dev/ ') === 'https://lrf-plan-sync.someone.workers.dev' && Sync.address('http://lrf.example.dev') === '' && Sync.address('https://u:p@x.example.dev') === '' && Sync.address('nonsense') === '' && Sync.address('http://127.0.0.1:8791') === 'http://127.0.0.1:8791');
{ const big = JSON.stringify(planOf(4000, 'x')), p = await Sync.pack(big); check('a plan is packed for the trip and comes back exactly', p.enc === 'gzip' && p.bytes.length < big.length / 5 && (await Sync.unpack(p.bytes, p.enc)) === big, [p.enc, p.bytes.length, big.length]); }

// ── first computer, second computer ──
let w = world(), a = browser(w, 'laptop', planOf(5, 'a')), b = browser(w, 'second');
let info = await a.sync.connect(URL_, KEY, 'Work laptop');
check('the first computer connects and its plan is sent', info.status === 'in-step' && info.configured && same(JSON.parse(await w.text('plan')), a.plan), info);
check('the passphrase is not kept in the browser', !a.saved.includes(KEY) && /"token":"v1\./.test(a.saved) && JSON.parse(a.saved).url === URL_);
check('the cloud\'s plan says who saved it', JSON.parse(w.store.get('plan').customMetadata.m).label === 'Work laptop' && JSON.parse(w.store.get('plan').customMetadata.m).plantings === 5);
info = await b.sync.connect(URL_, KEY, 'Phone');
check('a browser with no plan connects and opens the cloud\'s', info.status === 'in-step' && same(b.plan, a.plan) && b.said.length === 1 && /opened from the cloud/.test(b.said[0]), [info.status, b.said]);
let puts = w.calls.filter(c => c === 'PUT /plan').length;
info = await b.sync.run('poll'); await a.sync.run('poll');
check('in step: a look at the cloud sends nothing', info.status === 'in-step' && w.calls.filter(c => c === 'PUT /plan').length === puts);

// An edit accepted while the received plan's photos are still being opened belongs to the next send.
{
  const worldOfPull = world(), sender = browser(worldOfPull, 'out', planOf(5, 'out'));
  await sender.sync.connect(URL_, KEY);
  const receiver = keeping(browser(worldOfPull, 'in')), open = receiver.host.open;
  receiver.host.open = async (...args) => {
    const opened = await open(...args);
    receiver.plan = { ...receiver.plan, plantings: [...receiver.plan.plantings, { id: 'added-during-open' }] };
    return opened;
  };
  await receiver.sync.connect(URL_, KEY);
  check('a cloud open keeps the received plan and key as its sync base', receiver.keptRec?.key === sender.host.key()
    && !receiver.keptRec.text.includes('added-during-open') && JSON.parse(receiver.saved).key === sender.host.key());
  await receiver.tick();
  check('an edit made during a cloud open is sent as an ordinary change', (await worldOfPull.text('plan')).includes('added-during-open')
    && ![...worldOfPull.store.keys()].some(k => k.startsWith('snap/auto-')));
}

// ── a change travels ──
info = await a.change('a-new-1');
check('a change is sent a few seconds after it is made', info.status === 'in-step' && same(JSON.parse(await w.text('plan')), a.plan) && a.plan.plantings.length === 6);
info = await b.sync.run('poll');
check('a page left open, with nothing changed on it, opens the newer plan by itself at its next look, and says so', info.status === 'in-step' && !info.offer && same(b.plan, a.plan) && /Before opening/.test(b.opened[b.opened.length - 1].why) && /newer plan was opened/.test(b.said[b.said.length - 1]) && /Work laptop/.test(b.said[b.said.length - 1]), [info.status, b.said]);
await a.change('a-new-2');
const b2 = browser(w, 'second'); b2.saved = b.saved; b2.plan = b.plan; b2.make();
info = await b2.sync.start();
check('at start-up, a browser with nothing changed opens the newer plan by itself and says so', info.status === 'in-step' && same(b2.plan, a.plan) && /newer plan was opened/.test(b2.said[0] || ''), [info.status, b2.said]);
b = b2;

// ── both changed: nothing is overwritten ──
await a.change('a-new-3');
const cloudBefore = await w.text('plan');
info = await b.change('b-new-1');
check('a change on a device that is behind is not sent: the cloud is left as it is', info.status === 'conflict' && (await w.text('plan')) === cloudBefore && b.plan.plantings.some(p => p.id === 'b-new-1') && !info.first, info.status);
info = await b.change('b-new-2');
check('further changes there are kept here and still not sent', info.status === 'conflict' && (await w.text('plan')) === cloudBefore && b.timers.filter(t => t.ms === Sync.timing.push).length === 0);
info = await b.sync.run('poll');
check('and looking again does not send them either', info.status === 'conflict' && (await w.text('plan')) === cloudBefore);
const mineB = JSON.stringify(b.plan);
check('"keep this plan" writes it over the cloud\'s', (await b.sync.keepMine()) === true && (await w.text('plan')) === mineB && b.sync.info().status === 'in-step');
const autos = [...w.store.keys()].filter(k => k.startsWith('snap/auto-'));
check('and the cloud keeps the plan it replaced', autos.length === 1 && (await w.text(autos[0])) === cloudBefore);
info = await a.change('a-new-4');
check('the first computer, changed since, is asked too', info.status === 'conflict' && (await w.text('plan')) === mineB);
check('"open the cloud\'s plan" replaces the plan here', (await a.sync.openCloud()) === true && JSON.stringify(a.plan) === mineB && a.sync.info().status === 'in-step');
a.openOk = false; await b.change('b-new-3'); info = await a.sync.run('focus');
check('a newer plan the page could not open is offered, and the plan here stays', info.status === 'newer' && info.offer && JSON.stringify(a.plan) === mineB, info.status);
{ const tried = a.opened.length, said = a.said.length; await a.sync.run('poll'); await a.sync.run('focus');
  check('and it is not tried again by itself at every look', a.opened.length === tried && a.said.length === said && a.sync.info().offer); }
a.sync.snooze(); check('"not now" puts the offer away', a.sync.info().status === 'newer' && !a.sync.info().offer);
check('a press that does not open it either leaves everything as it was', (await a.sync.openCloud()) === false && a.sync.info().status === 'newer' && JSON.stringify(a.plan) === mineB);
// a cloud plan the page refuses to open (host.open returns false: the grower said no, or the plan guard held it, #275) is never answered
// by a send: not at once, not on the next look, not when the page starts again; the offer stays, and so does the plan here. The
// guard itself is not here: that the page's open refuses a held cloud plan is maint_check.py section 5, the cloud lines
{ const cloudNow = await w.text('plan'), sends = () => w.calls.filter(c => /^(PUT|POST|DELETE) /.test(c)).length, sent = sends();
  await a.sync.run('poll'); await a.sync.run('start'); await a.tick();
  check('a cloud plan the page refused to open is never written over: nothing sent, at once or on later looks, and the offer stands', sends() === sent && (await w.text('plan')) === cloudNow && a.sync.info().status === 'newer' && JSON.stringify(a.plan) === mineB, { sent: sends() - sent, status: a.sync.info().status }); }
a.openOk = true;
check('a press opens it once it can be opened', (await a.sync.openCloud()) === true && a.sync.info().status === 'in-step' && same(a.plan, b.plan));

// ── a newer plan opens by itself, and never over a change that is only here ──
{
  const w2 = world(), out = browser(w2, 'out', planOf(4, 'p')), held = () => JSON.stringify(inn.plan), ids = plan => plan.plantings.map(p => p.id);
  let inn = browser(w2, 'in');
  await out.sync.connect(URL_, KEY, 'Laptop'); await inn.sync.connect(URL_, KEY, 'Phone');
  const edit = (b, id) => { b.plan = { ...b.plan, plantings: [...b.plan.plantings, { id }] }; b.sync.touch(); };
  const idleTimers = async () => { const due = inn.timers.filter(t => t.ms === Sync.timing.idle); inn.timers = inn.timers.filter(t => !due.includes(t)); for (const t of due) t.fn(); await inn.sync.run('settle'); };

  // in use: it waits, without fetching the plan or asking the cloud at every moment, and opens at the pause
  inn.host.idle = () => !inn.inUse; inn.inUse = true;
  await out.change('p-1'); const was = held(), asked = () => w2.calls.length, fetched = () => w2.calls.filter(c => c === 'GET /plan').length, had = fetched();
  let i = await inn.sync.run('focus'), calls = asked();
  check('a page in use is left alone: the newer plan is not even fetched, and waits for a pause', i.status === 'joining' && !i.offer && held() === was && fetched() === had, [i.status, fetched() - had]);
  for (let n = 0; n < 3; n++) { const due = inn.timers.filter(t => t.ms === Sync.timing.idle); inn.timers = inn.timers.filter(t => !due.includes(t)); for (const t of due) t.fn(); }
  check('while it stays in use the cloud is not asked again', asked() === calls && inn.timers.some(t => t.ms === Sync.timing.idle), asked() - calls);
  inn.inUse = false; await idleTimers();
  check('and at the pause it opens by itself', inn.sync.info().status === 'in-step' && ids(inn.plan).includes('p-1'), inn.sync.info().status);

  // changed here while the cloud's plan is on its way: at start-up, at a look, and as the plan here is being kept
  for (const [when, reason] of [['as the page starts', 'start'], ['at a look', 'poll']]) for (const [at, hook] of [['while it is fetched', 'fetch'], ['while the plan here is being kept', 'open']]) {
    const tag = `${reason}-${hook}`; await out.change('cloud-' + tag);
    const real = w2.fetch; let once = false; const change = () => { if (!once) { once = true; edit(inn, 'here-' + tag); } };
    if (hook === 'fetch') w2.fetch = async (url, init = {}) => { const res = await real(url, init); if (String(url).endsWith('/plan') && (init.method || 'GET') === 'GET') change(); return res; };
    else inn.during = async () => change();
    await (reason === 'start' ? inn.sync.start() : inn.sync.run(reason)); w2.fetch = real; inn.during = null;
    const mid = held(); await inn.tick(); i = inn.sync.info();
    check(`a change made here ${at}, ${when}: it is not replaced, nothing is sent, and the page asks`, mid.includes('here-' + tag) && held() === mid && i.status === 'conflict' && !(await w2.text('plan')).includes('here-' + tag), [i.status, ids(inn.plan).slice(-3)]);
    await inn.sync.openCloud();
  }

  // a press or a drag begun while it is fetched: at the next pause
  await out.change('p-2');
  { const real = w2.fetch; w2.fetch = async (url, init = {}) => { if (String(url).endsWith('/plan')) inn.inUse = true; return real(url, init); };
    const before = held(); i = await inn.sync.run('poll'); w2.fetch = real;
    check('a page taken into use while the plan is fetched keeps its own until the pause', i.status === 'joining' && held() === before, i.status);
    inn.inUse = false; await idleTimers(); check('and has the newer one after it', ids(inn.plan).includes('p-2') && inn.sync.info().status === 'in-step', inn.sync.info().status); }

  // photos stand beside the plan and are no part of its fingerprint: ones that are only here are sent before the plan is replaced
  { const pic = n => ({ bytes: new Uint8Array([9, 9, n]), mime: 'image/jpeg' }), real = w2.fetch;
    inn.map = pic(1); await inn.sync.run('poll'); await out.change('photo-1');
    inn.map = pic(2); const sent = w2.calls.filter(c => c === 'PUT /file/map').length;
    i = await inn.sync.run('poll');
    check('a photo that is only here is sent first, and stays as the newer plan opens', i.status === 'in-step' && ids(inn.plan).includes('photo-1') && inn.map.bytes[2] === 2 && w2.calls.filter(c => c === 'PUT /file/map').length === sent + 1, [i.status, inn.map.bytes[2], w2.calls.slice(-5)]);
    await out.change('photo-2'); inn.map = pic(3);
    w2.fetch = async (url, init = {}) => { if (String(url).includes('/file/') && init.method === 'PUT') throw new Error('no way through'); return real(url, init); };
    let before = held(); i = await inn.sync.run('poll');
    check('where it can’t be sent, the plan here stays and the newer one is offered', i.status === 'newer' && !!i.offer && held() === before && inn.map.bytes[2] === 3, i.status);
    w2.fetch = real; i = await inn.sync.run('poll');
    check('and it opens at the next look that gets the photo through', i.status === 'in-step' && ids(inn.plan).includes('photo-2') && inn.map.bytes[2] === 3, i.status);
    await out.change('photo-3'); before = held();
    w2.fetch = async (url, init = {}) => { const res = await real(url, init); if (String(url).endsWith('/plan')) inn.thumbs = '{"v1":"data:image/png;base64,AAAA"}'; return res; };
    i = await inn.sync.run('poll'); w2.fetch = real;
    check('a photo added while the newer plan is fetched holds it back', i.status === 'joining' && held() === before && !!inn.thumbs, i.status);
    await idleTimers(); check('and is sent and still here once it has opened', ids(inn.plan).includes('photo-3') && /AAAA/.test(inn.thumbs || '') && inn.sync.info().status === 'in-step', [inn.sync.info().status, inn.thumbs]); }

  // the farm photo changed on both devices: neither is written over with nobody asked
  { const at = n => ({ bytes: new Uint8Array([7, 7, n]), mime: 'image/jpeg' }), puts = () => w2.calls.filter(c => c === 'PUT /file/map').length;
    await out.sync.run('poll'); out.map = at(1); await out.sync.run('poll'); await out.change('both-photos');
    inn.map = at(2); const before = held(), sent = puts();
    i = await inn.sync.run('poll');
    check('a farm photo changed on both devices: nothing is sent or replaced, and the newer plan is offered', i.status === 'newer' && !!i.offer && puts() === sent && held() === before && inn.map.bytes[2] === 2, [i.status, puts() - sent, inn.map.bytes[2]]);
    await inn.sync.openCloud(); }

  // a backup with its own farm photo loaded here, and the cloud's plan then chosen: the cloud's photo comes back, and the backup's goes nowhere
  { await inn.sync.run('poll'); const farm = String(inn.map && inn.map.bytes), puts = () => w2.calls.filter(c => c === 'PUT /file/map').length;
    await out.change('turned-down'); const sent = puts();
    inn.map = { bytes: new Uint8Array([5, 5, 5]), mime: 'image/jpeg' }; edit(inn, 'from-a-backup'); i = await inn.sync.run('poll');
    const asked2 = i.status; await inn.sync.openCloud(); await inn.sync.run('poll'); await out.sync.run('poll'); i = inn.sync.info();
    check('the cloud’s plan chosen over a backup with another farm photo: the farm’s photo is back here, and the other is sent nowhere', asked2 === 'conflict' && i.status === 'in-step' && farm.length > 3 && String(inn.map && inn.map.bytes) === farm && puts() === sent && String(out.map.bytes) === farm, [asked2, i.status, farm, String(inn.map && inn.map.bytes), puts() - sent]); }

  // a form or a window left open for long: the newer plan is offered instead, and opens at the next look that finds the page idle
  { const long = Sync.timing.offer; await out.change('left-open'); inn.inUse = true; await inn.sync.run('poll'); Sync.timing.offer = -1; await idleTimers(); i = inn.sync.info();
    check('a page in use for long is offered the newer plan, which waits no more by itself', i.status === 'newer' && !!i.offer && !ids(inn.plan).includes('left-open') && !inn.timers.some(t => t.ms === Sync.timing.idle), i.status);
    inn.inUse = false; await inn.sync.run('poll'); Sync.timing.offer = long;
    check('and it opens at the next look that finds the page idle', ids(inn.plan).includes('left-open') && inn.sync.info().status === 'in-step', inn.sync.info().status); }

  // started with no connection: the look that follows opens it
  await out.change('p-3');
  { const next = browser(w2, 'in'); next.saved = inn.saved; next.plan = inn.plan; next.make(); inn = next; }
  w2.down = true; await inn.sync.start(); w2.down = false; await inn.sync.run('retry');
  check('a page started with no connection opens the newer plan once there is one', ids(inn.plan).includes('p-3') && inn.sync.info().status === 'in-step', inn.sync.info().status);
}

// ── a plan in each, never synced ──
{ const w2 = world(), x = browser(w2, 'x', planOf(3, 'x')), y = browser(w2, 'y', planOf(4, 'y'));
  await x.sync.connect(URL_, KEY, 'X'); const held = await w2.text('plan');
  const i2 = await y.sync.connect(URL_, KEY, 'Y');
  check('a browser with its own plan, connecting to a cloud that holds another, is asked and sends nothing', i2.status === 'conflict' && i2.first === true && (await w2.text('plan')) === held && y.plan.plantings.length === 4, i2.status);
  const z = browser(w2, 'z'); z.held = true; const i3 = await z.sync.connect(URL_, KEY, 'Z');
  check('a browser whose stored plan would not open neither sends nor opens by itself', i3.status === 'held' && z.plan === null && (await w2.text('plan')) === held);
  const e = world(), s = browser(e, 's'); const i4 = await s.sync.connect(URL_, KEY, 'S');
  check('the sample plan is never sent', i4.status === 'empty' && !e.store.has('plan'));
  s.plan = planOf(2, 's'); s.loads++; s.sync.touch(); const i5 = await s.tick();
  check('once a plan is loaded there, it is', i5.status === 'in-step' && e.store.has('plan'), i5.status);
}

// ── no connection ──
w.down = true;
info = await a.change('a-offline-1');
check('with no connection the change stays here and waits', info.status === 'waiting' && a.plan.plantings.some(p => p.id === 'a-offline-1') && !(await w.text('plan')).includes('a-offline-1'));
info = await a.change('a-offline-2'); check('more changes offline: still waiting, nothing lost', info.status === 'waiting' && a.plan.plantings.some(p => p.id === 'a-offline-2'));
w.down = false; info = await a.sync.run('online');
check('when the connection is back, the plan is sent', info.status === 'in-step' && (await w.text('plan')).includes('a-offline-2'));
w.down = true; info = await b.sync.run('poll'); check('a look with no connection changes nothing', info.status === 'waiting' && !JSON.stringify(b.plan).includes('a-offline'));
w.down = false; await b.sync.run('online');

// ── the passphrase ──
{ const w3 = world(), c = browser(w3, 'c', planOf(2, 'c'));
  let err = null; try { await c.sync.connect(URL_, 'not it', 'C'); } catch (e) { err = e; }
  check('a wrong passphrase is refused and says how many tries are left', err && err.kind === 'wrong' && /4 more tries/.test(err.message) && !c.sync.info().configured && c.saved === null, err && err.message);
  for (let i = 0; i < 5; i++) { try { await c.sync.connect(URL_, 'not it ' + i, 'C'); } catch (e) { err = e; } }
  check('after five the service is shut, and says until when', err.kind === 'locked' && /takes no passphrase until/.test(err.message), err.message);
  try { await c.sync.connect('ftp://x', KEY, 'C'); } catch (e) { err = e; } check('an address that is not one is refused before anything is sent', err.kind === 'address');
  try { await c.sync.connect(URL_, '', 'C'); } catch (e) { err = e; } check('an empty passphrase is not sent', err.kind === 'wrong' && !/tries/.test(err.message));
}
w.env.SYNC_KEY = 'a new passphrase';
info = await a.change('a-after-change');
check('when the passphrase is changed, the device is asked for it again and nothing is lost', info.status === 'signin' && !info.configured && info.url === URL_ && a.plan.plantings.some(p => p.id === 'a-after-change'), info);
check('and while it waits for it, changes are not thrown at the service', (await a.change('a-after-2')).status === 'signin');
info = await a.sync.connect(URL_, 'a new passphrase');
check('signing in again sends what was waiting, with no question', info.status === 'in-step' && (await w.text('plan')).includes('a-after-2') && info.label === 'Work laptop', info.status);
await b.sync.run('poll').catch(() => {}); await b.sync.connect(URL_, 'a new passphrase'); await b.sync.openCloud();

// ── photos ──
a.map = { bytes: new Uint8Array([255, 216, 255, 7, 7]), mime: 'image/jpeg' }; a.thumbs = JSON.stringify({ v1: 'data:image/jpeg;base64,AAAA' });
info = await a.sync.run('poll');
check('photos added here are sent beside the plan', info.status === 'in-step' && w.store.has('file/map') && w.store.has('file/thumbs') && w.store.get('file/map').customMetadata.type === 'image/jpeg');
puts = w.calls.filter(c => c.startsWith('PUT /file')).length;
const extrasBefore = a.extrasCalls;
await a.sync.run('poll'); await a.change('a-photo-later');
check('and not sent again while they have not changed', w.calls.filter(c => c.startsWith('PUT /file')).length === puts && a.extrasCalls === extrasBefore, [a.extrasCalls - extrasBefore]);
await b.sync.run('poll');
check('a device that opens the plan gets the photos with it', b.map && b.map.bytes[3] === 7 && b.map.mime === 'image/jpeg' && b.thumbs === a.thumbs && !!b.opened[b.opened.length - 1].image.sha256);
a.thumbs = JSON.stringify({ v1: 'data:image/jpeg;base64,AAAA', v2: 'data:image/jpeg;base64,BBBB' }); await a.sync.run('poll');
info = await b.sync.run('poll');
check('photos added on one device reach the other without the plan being touched', info.status === 'in-step' && b.thumbs === a.thumbs && b.gotPhotos.length === 1 && b.gotPhotos[0].thumbs && !b.gotPhotos[0].image && b.loads === b.opened.length);
const fileCalls = w.calls.filter(c => c.includes('/file')).length; await b.sync.run('poll'); await a.sync.run('poll');
check('and then both sides are quiet', w.calls.filter(c => c.includes('/file')).length === fileCalls);

{ // deleting one of two thumbnails, then deleting the last thumbnail, propagates to cloud and other devices (including new connects)
  const cloudThumbs = async () => {
    const rec = w.store.get('file/thumbs');
    if (!rec) return null;
    return JSON.parse(await Sync.unpack(rec.bytes, rec.customMetadata.type === 'gzip' ? 'gzip' : 'none'));
  };
  a.thumbs = JSON.stringify({ v1: 'data:image/jpeg;base64,AAAA' });
  await a.sync.run('poll');
  await b.sync.run('poll');
  const oneDeleted = same(await cloudThumbs(), { v1: 'data:image/jpeg;base64,AAAA' }) && same(JSON.parse(b.thumbs || '{}'), { v1: 'data:image/jpeg;base64,AAAA' });
  a.thumbs = null;
  await a.sync.run('poll');
  await b.sync.run('poll');
  const third = browser(w, 'third');
  await third.sync.connect(URL_, 'a new passphrase', 'Third');
  const clearedCloud = await cloudThumbs();
  const clearedB = JSON.parse(b.thumbs || '{}');
  const clearedThird = JSON.parse(third.thumbs || '{}');
  check('deleted thumbnails (including the last one) are removed from cloud and other devices and never resurrect on connect',
    oneDeleted && same(clearedCloud, {}) && same(clearedB, {}) && same(clearedThird, {}),
    { oneDeleted, clearedCloud, clearedB, clearedThird });
}
{ // #451: a walk's photo the page keeps when it opens the cloud's plan is sent at the next look; the page is told which photos both held
  const kw = world(), k1 = browser(kw, 'k1', planOf(2, 'p')), k2 = browser(kw, 'k2');
  k1.thumbs = JSON.stringify({ v1: 'data:image/jpeg;base64,ONE' });
  await k1.sync.connect(URL_, KEY, 'K1');
  await k2.sync.connect(URL_, KEY, 'K2');
  const open = k2.host.open;
  k2.host.open = async (text, o) => {
    const out = await open(text, o);
    k2.thumbs = JSON.stringify({ ...JSON.parse(k2.thumbs), walk: 'data:image/jpeg;base64,WALK' });
    return { ...out, unsentPhotos: 1 };
  };
  await k1.change('later');
  await k2.sync.run('poll');
  await k2.sync.openCloud();
  const told = k2.opened[k2.opened.length - 1].sentThumbs;
  await k2.sync.run('poll');
  await k1.sync.run('poll');
  check('a photo kept here that the cloud lacks is sent at the next look after its plan was opened, and the page is told which photos both held',
    same(told, ['v1']) && JSON.parse(k1.thumbs).walk === 'data:image/jpeg;base64,WALK' && JSON.parse(k1.thumbs).v1 === 'data:image/jpeg;base64,ONE', { told, k1: k1.thumbs });
}
{ // concurrent thumbnail additions on two devices merge without clobbering (both on poll and on push)
  const sortedObj = o => Object.fromEntries(Object.keys(o || {}).sort().map(k => [k, o[k]]));
  const pw = world(), d1 = browser(pw, 'd1', planOf(2, 'p')), d2 = browser(pw, 'd2');
  d1.map = { bytes: new Uint8Array([255, 216, 255, 1]), mime: 'image/jpeg' };
  d1.thumbs = JSON.stringify({ v1: 'data:image/jpeg;base64,ONE' });
  await d1.sync.connect(URL_, KEY, 'D1');
  await d2.sync.connect(URL_, KEY, 'D2');
  d1.thumbs = JSON.stringify({ v1: 'data:image/jpeg;base64,ONE', v2: 'data:image/jpeg;base64,TWO' });
  d2.thumbs = JSON.stringify({ v1: 'data:image/jpeg;base64,ONE', v3: 'data:image/jpeg;base64,THREE' });
  await d1.sync.run('poll');
  await d2.sync.run('poll');
  await d1.sync.run('poll');
  const expectedAdd = { v1: 'data:image/jpeg;base64,ONE', v2: 'data:image/jpeg;base64,TWO', v3: 'data:image/jpeg;base64,THREE' };
  // d2 also pushes a plan edit while holding a fourth concurrent thumbnail
  d2.thumbs = JSON.stringify({ ...expectedAdd, v4: 'data:image/jpeg;base64,FOUR' });
  const pushOk = same(sortedObj(JSON.parse(d1.thumbs || '{}')), expectedAdd) && same(sortedObj(JSON.parse(d2.thumbs || '{}')), { ...expectedAdd, v4: 'data:image/jpeg;base64,FOUR' });
  d1.thumbs = JSON.stringify({ ...expectedAdd, v5: 'data:image/jpeg;base64,FIVE' });
  await d1.sync.run('poll');
  await d2.change('edit-while-adding-thumb');
  await d1.sync.openCloud();
  const expectedPush = { ...expectedAdd, v4: 'data:image/jpeg;base64,FOUR', v5: 'data:image/jpeg;base64,FIVE' };
  check('concurrent thumbnail additions on two devices merge rather than overwriting each other',
    pushOk && same(sortedObj(JSON.parse(d1.thumbs || '{}')), expectedPush) && same(sortedObj(JSON.parse(d2.thumbs || '{}')), expectedPush),
    { pushOk, d1: JSON.parse(d1.thumbs || '{}'), d2: JSON.parse(d2.thumbs || '{}') });

  // concurrent delete (v1) on d1 + add (v6) on d2 from shared base merges cleanly without resurrecting v1
  d1.thumbs = JSON.stringify({ v2: 'data:image/jpeg;base64,TWO', v3: 'data:image/jpeg;base64,THREE', v4: 'data:image/jpeg;base64,FOUR', v5: 'data:image/jpeg;base64,FIVE' });
  d2.thumbs = JSON.stringify({ ...expectedPush, v6: 'data:image/jpeg;base64,SIX' });
  await d1.sync.run('poll');
  await d2.sync.run('poll');
  await d1.sync.run('poll');
  const expectedDelAdd = { v2: 'data:image/jpeg;base64,TWO', v3: 'data:image/jpeg;base64,THREE', v4: 'data:image/jpeg;base64,FOUR', v5: 'data:image/jpeg;base64,FIVE', v6: 'data:image/jpeg;base64,SIX' };
  check('concurrent thumbnail delete on one device and add on another keep the deletion and addition',
    same(sortedObj(JSON.parse(d1.thumbs || '{}')), expectedDelAdd) && same(sortedObj(JSON.parse(d2.thumbs || '{}')), expectedDelAdd),
    { d1: JSON.parse(d1.thumbs || '{}'), d2: JSON.parse(d2.thumbs || '{}') });

  // concurrent map replacement on d1 + thumbnail addition on d2 preserves d1's new map AND d2's new thumb
  d1.map = { bytes: new Uint8Array([255, 216, 255, 9, 9]), mime: 'image/jpeg' };
  d2.thumbs = JSON.stringify({ ...expectedDelAdd, v7: 'data:image/jpeg;base64,SEVEN' });
  await d1.sync.run('poll');
  await d2.sync.run('poll');
  await d1.sync.run('poll');
  const expectedMapEnd = { ...expectedDelAdd, v7: 'data:image/jpeg;base64,SEVEN' };
  check('concurrent map update on one device and thumbnail add on another preserve both',
    d1.map.bytes[3] === 9 && d2.map.bytes[3] === 9 && same(sortedObj(JSON.parse(d1.thumbs || '{}')), expectedMapEnd) && same(sortedObj(JSON.parse(d2.thumbs || '{}')), expectedMapEnd),
    { d1Map: Array.from(d1.map.bytes), d2Map: Array.from(d2.map.bytes), d1T: Object.keys(JSON.parse(d1.thumbs || '{}')), d2T: Object.keys(JSON.parse(d2.thumbs || '{}')) });
}
{ // #530: an unsent variety photo (or deletion) is not lost when a device opens the cloud's plan or finishes a photo sync.
  // The plan is mostly opened by hand here (openCloud), where the photos have not been sent yet; one that opens by itself has sent them first.
  const sortedObj = o => Object.fromEntries(Object.keys(o || {}).sort().map(k => [k, o[k]]));
  const thumbsOf = dev => sortedObj(JSON.parse(dev.thumbs || '{}'));

  // phone A adds a variety photo, opens the cloud's plan before sending (with prior photos), B gets it at next look, then B adds another
  const u1 = world();
  const laptop = browser(u1, 'laptop', planOf(2, 'p'));
  const phone = browser(u1, 'phone');
  laptop.thumbs = JSON.stringify({ v1: 'data:image/jpeg;base64,ONE' });
  await laptop.sync.connect(URL_, KEY, 'Laptop');
  await phone.sync.connect(URL_, KEY, 'Phone');
  phone.thumbs = JSON.stringify({ v1: 'data:image/jpeg;base64,ONE', tomato: 'data:image/jpeg;base64,TOMATO' });
  await laptop.change('laptop-edit');
  await phone.sync.openCloud();
  await phone.sync.run('poll');
  await laptop.sync.run('poll');
  const laptopGotTomato = thumbsOf(laptop).tomato === 'data:image/jpeg;base64,TOMATO';
  laptop.thumbs = JSON.stringify({ ...thumbsOf(laptop), basil: 'data:image/jpeg;base64,BASIL' });
  await laptop.sync.run('poll');
  await phone.sync.run('poll');
  const expectedBoth = { basil: 'data:image/jpeg;base64,BASIL', tomato: 'data:image/jpeg;base64,TOMATO', v1: 'data:image/jpeg;base64,ONE' };
  const quietCalls = u1.calls.filter(c => c.includes('/file')).length;
  await phone.sync.run('poll');
  await laptop.sync.run('poll');
  check('an unsent variety photo reaches the other device after opening the cloud\'s plan, and a later photo keeps both',
    laptopGotTomato && same(thumbsOf(phone), expectedBoth) && same(thumbsOf(laptop), expectedBoth) && u1.calls.filter(c => c.includes('/file')).length === quietCalls,
    { laptopGotTomato, phone: thumbsOf(phone), laptop: thumbsOf(laptop), extraCalls: u1.calls.filter(c => c.includes('/file')).length - quietCalls });

  // starting from zero prior photos (no thumbsKey in sync note yet) and opening the cloud's plan by hand
  const u2 = world();
  const l2 = browser(u2, 'l2', planOf(2, 'p'));
  const p2 = browser(u2, 'p2');
  await l2.sync.connect(URL_, KEY, 'L2');
  await p2.sync.connect(URL_, KEY, 'P2');
  p2.thumbs = JSON.stringify({ tomato: 'data:image/jpeg;base64,TOMATO' });
  await l2.change('l2-edit');
  await p2.sync.openCloud();
  await p2.sync.run('poll');
  await l2.sync.run('poll');
  const l2GotTomato = thumbsOf(l2).tomato === 'data:image/jpeg;base64,TOMATO';
  l2.thumbs = JSON.stringify({ ...thumbsOf(l2), basil: 'data:image/jpeg;base64,BASIL' });
  await l2.sync.run('poll');
  await p2.sync.run('poll');
  const expectedFromEmpty = { basil: 'data:image/jpeg;base64,BASIL', tomato: 'data:image/jpeg;base64,TOMATO' };
  check('an unsent variety photo on a farm with no prior cloud photos still syncs after opening the cloud\'s plan',
    l2GotTomato && same(thumbsOf(p2), expectedFromEmpty) && same(thumbsOf(l2), expectedFromEmpty),
    { l2GotTomato, p2: thumbsOf(p2), l2: thumbsOf(l2) });

  // phone A adds a photo unsent while laptop B edits the plan, deletes v1, and adds another photo; A opens cloud's plan, by hand and by itself
  for (const [how, open] of [['opening a cloud plan that also changed photos', d => d.sync.openCloud()], ['a cloud plan that also changed photos, opening by itself,', d => d.sync.run('poll')]]) {
    const u3 = world();
    const l3 = browser(u3, 'l3', planOf(2, 'p'));
    const p3 = browser(u3, 'p3');
    l3.thumbs = JSON.stringify({ v1: 'data:image/jpeg;base64,ONE', v2: 'data:image/jpeg;base64,TWO' });
    await l3.sync.connect(URL_, KEY, 'L3');
    await p3.sync.connect(URL_, KEY, 'P3');
    p3.thumbs = JSON.stringify({ v1: 'data:image/jpeg;base64,ONE', v2: 'data:image/jpeg;base64,TWO', tomato: 'data:image/jpeg;base64,TOMATO' });
    l3.thumbs = JSON.stringify({ v2: 'data:image/jpeg;base64,TWO', basil: 'data:image/jpeg;base64,BASIL' });
    await l3.change('l3-edit-and-photos');
    await open(p3);
    await p3.sync.run('poll');
    await l3.sync.run('poll');
    const expectedMergedPull = { basil: 'data:image/jpeg;base64,BASIL', tomato: 'data:image/jpeg;base64,TOMATO', v2: 'data:image/jpeg;base64,TWO' };
    check(how + ' keeps an unsent local photo and still applies the other device\'s deletion',
      same(thumbsOf(p3), expectedMergedPull) && same(thumbsOf(l3), expectedMergedPull),
      { p3: thumbsOf(p3), l3: thumbsOf(l3) });
  }

  // deletions on one device still propagate across opening the cloud's plan (cloud photos unchanged, cloud photos changed, or remote deletion only)
  const u4 = world();
  const l4 = browser(u4, 'l4', planOf(2, 'p'));
  const p4 = browser(u4, 'p4');
  l4.thumbs = JSON.stringify({ v1: 'data:image/jpeg;base64,ONE', v2: 'data:image/jpeg;base64,TWO' });
  await l4.sync.connect(URL_, KEY, 'L4');
  await p4.sync.connect(URL_, KEY, 'P4');
  p4.thumbs = JSON.stringify({ v1: 'data:image/jpeg;base64,ONE' });
  await l4.change('l4-edit-1');
  await p4.sync.openCloud();
  await p4.sync.run('poll');
  await l4.sync.run('poll');
  const unsentDelPropagated = same(thumbsOf(l4), { v1: 'data:image/jpeg;base64,ONE' }) && same(thumbsOf(p4), { v1: 'data:image/jpeg;base64,ONE' });
  l4.thumbs = JSON.stringify({ v1: 'data:image/jpeg;base64,ONE', v3: 'data:image/jpeg;base64,THREE' });
  await l4.sync.run('poll');
  await p4.sync.run('poll');
  const noResurrectAfterDel = same(thumbsOf(p4), { v1: 'data:image/jpeg;base64,ONE', v3: 'data:image/jpeg;base64,THREE' });
  p4.thumbs = JSON.stringify({ v3: 'data:image/jpeg;base64,THREE' });
  l4.thumbs = JSON.stringify({ v1: 'data:image/jpeg;base64,ONE', v3: 'data:image/jpeg;base64,THREE', v4: 'data:image/jpeg;base64,FOUR' });
  await l4.change('l4-edit-2');
  await p4.sync.openCloud();
  await p4.sync.run('poll');
  await l4.sync.run('poll');
  const expectedDelAndAdd = { v3: 'data:image/jpeg;base64,THREE', v4: 'data:image/jpeg;base64,FOUR' };
  const concurrentDelAndAdd = same(thumbsOf(p4), expectedDelAndAdd) && same(thumbsOf(l4), expectedDelAndAdd);
  l4.thumbs = JSON.stringify({ v4: 'data:image/jpeg;base64,FOUR' });
  await l4.change('l4-edit-3');
  await p4.sync.openCloud();
  const remoteDelApplied = same(thumbsOf(p4), { v4: 'data:image/jpeg;base64,FOUR' });
  check('a photo deleted on one device still goes on the other even when the cloud\'s plan is opened in between',
    unsentDelPropagated && noResurrectAfterDel && concurrentDelAndAdd && remoteDelApplied,
    { unsentDelPropagated, noResurrectAfterDel, concurrentDelAndAdd, remoteDelApplied, p4: thumbsOf(p4), l4: thumbsOf(l4) });

  // photos added mid-flight during photosDown (during fetch or during host.photos) are never overwritten or marked sent
  const u5 = world();
  const l5 = browser(u5, 'l5', planOf(2, 'p'));
  const p5 = browser(u5, 'p5');
  l5.map = { bytes: new Uint8Array([1, 2, 3, 4]), mime: 'image/jpeg' };
  l5.thumbs = JSON.stringify({ v1: 'data:image/jpeg;base64,ONE' });
  await l5.sync.connect(URL_, KEY, 'L5');
  await p5.sync.connect(URL_, KEY, 'P5');
  l5.thumbs = JSON.stringify({ v1: 'data:image/jpeg;base64,ONE', v3: 'data:image/jpeg;base64,THREE' });
  await l5.sync.run('poll');
  const realFetch5 = u5.fetch;
  let injectedDownFetch = false;
  u5.fetch = async (url, init) => {
    const res = await realFetch5(url, init);
    if (!injectedDownFetch && String(url).endsWith('/file/thumbs') && (init?.method || 'GET') === 'GET') {
      injectedDownFetch = true;
      p5.thumbs = JSON.stringify({ ...thumbsOf(p5), v2: 'data:image/jpeg;base64,TWO' });
    }
    return res;
  };
  await p5.sync.run('poll');
  u5.fetch = realFetch5;
  await p5.sync.run('poll');
  await l5.sync.run('poll');
  const expectedDownFetch = { v1: 'data:image/jpeg;base64,ONE', v2: 'data:image/jpeg;base64,TWO', v3: 'data:image/jpeg;base64,THREE' };
  const downFetchOk = injectedDownFetch && same(thumbsOf(p5), expectedDownFetch) && same(thumbsOf(l5), expectedDownFetch);

  l5.map = { bytes: new Uint8Array([9, 9, 9, 9]), mime: 'image/jpeg' };
  await l5.sync.run('poll');
  const origPhotos5 = p5.host.photos;
  let injectedDownApply = false;
  p5.host.photos = async args => {
    await origPhotos5(args);
    if (!injectedDownApply) {
      injectedDownApply = true;
      p5.thumbs = JSON.stringify({ ...thumbsOf(p5), v4: 'data:image/jpeg;base64,FOUR' });
    }
  };
  await p5.sync.run('poll');
  p5.host.photos = origPhotos5;
  await p5.sync.run('poll');
  await l5.sync.run('poll');
  const expectedDownApply = { ...expectedDownFetch, v4: 'data:image/jpeg;base64,FOUR' };
  const downApplyOk = injectedDownApply && same(thumbsOf(p5), expectedDownApply) && same(thumbsOf(l5), expectedDownApply);
  check('a variety photo added while another device\'s photos are downloading or applying is not lost or marked sent',
    downFetchOk && downApplyOk,
    { downFetchOk, downApplyOk, p5: thumbsOf(p5), l5: thumbsOf(l5) });

  // photos added mid-flight during photosUp (during PUT /file/thumbs, during host.photos, or during host.extras read) are never overwritten or marked sent
  const u6 = world();
  const l6 = browser(u6, 'l6', planOf(2, 'p'));
  const p6 = browser(u6, 'p6');
  l6.thumbs = JSON.stringify({ v1: 'data:image/jpeg;base64,ONE' });
  await l6.sync.connect(URL_, KEY, 'L6');
  await p6.sync.connect(URL_, KEY, 'P6');
  // 1) added while merged thumbnails are uploading (before host.photos applies applyThumbs)
  l6.thumbs = JSON.stringify({ v1: 'data:image/jpeg;base64,ONE', v3: 'data:image/jpeg;base64,THREE' });
  await l6.sync.run('poll');
  p6.thumbs = JSON.stringify({ v1: 'data:image/jpeg;base64,ONE', v2: 'data:image/jpeg;base64,TWO' });
  const realFetch6 = u6.fetch;
  let injectedUpPut = false;
  u6.fetch = async (url, init) => {
    const res = await realFetch6(url, init);
    if (!injectedUpPut && String(url).endsWith('/file/thumbs') && init?.method === 'PUT') {
      injectedUpPut = true;
      p6.thumbs = JSON.stringify({ ...thumbsOf(p6), v4: 'data:image/jpeg;base64,FOUR' });
    }
    return res;
  };
  await p6.sync.run('poll');
  u6.fetch = realFetch6;
  await p6.sync.run('poll');
  await l6.sync.run('poll');
  const expectedUpPut = { v1: 'data:image/jpeg;base64,ONE', v2: 'data:image/jpeg;base64,TWO', v3: 'data:image/jpeg;base64,THREE', v4: 'data:image/jpeg;base64,FOUR' };
  const upPutOk = injectedUpPut && same(thumbsOf(p6), expectedUpPut) && same(thumbsOf(l6), expectedUpPut);

  // 2) added while host.photos is applying merged thumbnails in photosUp
  l6.thumbs = JSON.stringify({ ...expectedUpPut, v5: 'data:image/jpeg;base64,FIVE' });
  await l6.sync.run('poll');
  p6.thumbs = JSON.stringify({ ...expectedUpPut, v6: 'data:image/jpeg;base64,SIX' });
  const origPhotos6 = p6.host.photos;
  let injectedUpApply = false;
  p6.host.photos = async args => {
    await origPhotos6(args);
    if (!injectedUpApply) {
      injectedUpApply = true;
      p6.thumbs = JSON.stringify({ ...thumbsOf(p6), v7: 'data:image/jpeg;base64,SEVEN' });
    }
  };
  await p6.sync.run('poll');
  p6.host.photos = origPhotos6;
  await p6.sync.run('poll');
  await l6.sync.run('poll');
  const expectedUpApply = { ...expectedUpPut, v5: 'data:image/jpeg;base64,FIVE', v6: 'data:image/jpeg;base64,SIX', v7: 'data:image/jpeg;base64,SEVEN' };
  const upApplyOk = injectedUpApply && same(thumbsOf(p6), expectedUpApply) && same(thumbsOf(l6), expectedUpApply);

  // 3) added while host.extras() is reading on a plain upload (no applyThumbs / pullMap)
  p6.thumbs = JSON.stringify({ ...expectedUpApply, v8: 'data:image/jpeg;base64,EIGHT' });
  const origExtras6 = p6.host.extras;
  let injectedUpRead = false;
  p6.host.extras = async () => {
    const out = await origExtras6();
    if (!injectedUpRead) {
      injectedUpRead = true;
      p6.thumbs = JSON.stringify({ ...thumbsOf(p6), v9: 'data:image/jpeg;base64,NINE' });
    }
    return out;
  };
  await p6.sync.run('poll');
  p6.host.extras = origExtras6;
  await p6.sync.run('poll');
  await l6.sync.run('poll');
  const expectedUpRead = { ...expectedUpApply, v8: 'data:image/jpeg;base64,EIGHT', v9: 'data:image/jpeg;base64,NINE' };
  const upReadOk = injectedUpRead && same(thumbsOf(p6), expectedUpRead) && same(thumbsOf(l6), expectedUpRead);
  check('a variety photo added while photosUp is reading, uploading or applying is not lost or marked sent',
    upPutOk && upApplyOk && upReadOk,
    { upPutOk, upApplyOk, upReadOk, p6: thumbsOf(p6), l6: thumbsOf(l6) });
}

// ── a whole plan loaded over the open one ──
const beforeLoad = await w.text('plan'), autosBefore = [...w.store.keys()].filter(k => k.startsWith('snap/auto-')).length;
a.plan = planOf(3, 'loaded'); a.loads++; a.sync.touch(); info = await a.tick();
const autosAfter = [...w.store.keys()].filter(k => k.startsWith('snap/auto-')).sort();
check('when a whole plan is loaded over the open one, the cloud keeps the plan it had', info.status === 'in-step' && autosAfter.length === autosBefore + 1 && (await w.text(autosAfter[autosAfter.length - 1])) === beforeLoad);
await a.change('a-after-load'); check('an ordinary change after that keeps no extra copy', [...w.store.keys()].filter(k => k.startsWith('snap/auto-')).length === autosBefore + 1);

// ── changed while it was on its way ──
{ const w4 = world(), c = browser(w4, 'c', planOf(2, 'c')); await c.sync.connect(URL_, KEY, 'C');
  const real = w4.fetch; let once = true;
  w4.fetch = async (url, init) => { if (once && init && init.method === 'PUT' && String(url).endsWith('/plan')) { once = false; c.plan = { ...c.plan, plantings: [...c.plan.plantings, { id: 'during' }] }; } return real(url, init); };
  c.plan = { ...c.plan, plantings: [...c.plan.plantings, { id: 'before' }] }; c.sync.touch(); const i6 = await c.tick();
  check('a change made while the plan was on its way is sent after it', i6.status === 'in-step' && (await w4.text('plan')).includes('during'));
}
// ── the cloud emptied (the bucket was cleared) ──
{ const w5 = world(), c = browser(w5, 'c', planOf(2, 'c')); await c.sync.connect(URL_, KEY, 'C'); w5.store.delete('plan');
  const i7 = await c.change('after-wipe'); const i8 = await c.tick();
  check('if the cloud loses its plan, the one here is sent again', (i7.status === 'in-step' || i8.status === 'in-step') && (await w5.text('plan')).includes('after-wipe'), [i7.status, i8.status]);
}
// ── an address that is something else ──
{ const c = browser({ ...world(), fetch: async () => new Response('<html>hello</html>', { status: 200, headers: { 'content-type': 'text/html' } }) }, 'c', planOf(1, 'c'));
  let err = null; try { await c.sync.connect(URL_, KEY, 'C'); } catch (e) { err = e; }
  check('an address that is not the sync service says so', err && err.kind === 'server' && /did not answer like/.test(err.message) && !c.sync.info().configured, err && err.message);
}
// ── snapshots in the cloud ──
await a.sync.putSnap('s-abc-123', { name: 'Before releasing pins', savedAt: '2026-11-12T10:00:00.000Z', plantings: 9 }, '{"plan":"as it was"}');
let listed = await b.sync.snaps();
check('a named snapshot sent from one device is listed on the other', listed.some(s => s.id === 's-abc-123' && s.kind === 'snap' && s.meta.name === 'Before releasing pins' && s.meta.label === 'Work laptop' && s.meta.plantings === 9), listed.map(s => s.id));
check('and can be fetched there', (await b.sync.getSnap('snap', 's-abc-123')) === '{"plan":"as it was"}');
check('the cloud\'s own kept plans are listed and can be fetched too', listed.some(s => s.meta.auto) && (await b.sync.getSnap('snap', listed.find(s => s.meta.auto).id)).includes('plantings'));
await b.sync.dropSnap('snap', 's-abc-123'); check('and deleted', !(await a.sync.snaps()).some(s => s.id === 's-abc-123'));

// ── the seed library's reader borrows the sign-in (since the service's version 2) ──
{
  const ls = b.sync.linkService(), fresh = browser(w, 'fresh');
  check('a signed-in device hands the reader the service\'s address, its token and the version the service said', !!ls && ls.base === b.sync.info().url && /^v1\./.test(ls.key) && ls.v === 3 && ls.key !== KEY, ls && { base: ls.base, v: ls.v });
  check('a device that is not connected hands it nothing', fresh.make().linkService() === null);
}
// ── a stored plan that is behind is never sent by itself ──
check('a plan that is behind is not “changed here”: in step with the cloud it is a question, never a send', Sync.decide({ base: 'e1', cloud: 'e1', dirty: true, sample: false, behind: true }) === 'conflict' && Sync.decide({ base: 'e1', cloud: 'e1', dirty: true, sample: false, behind: false }) === 'push');
check('behind changes nothing else: unchanged it is in step, with the cloud moved it is a question or an offer, with an empty cloud it is sent', Sync.decide({ base: 'e1', cloud: 'e1', dirty: false, sample: false, behind: true }) === 'in-step' && Sync.decide({ base: 'e1', cloud: 'e2', dirty: true, sample: false, behind: true }) === 'conflict'
  && Sync.decide({ base: 'e1', cloud: 'e2', dirty: false, sample: false, behind: true }) === 'newer' && Sync.decide({ base: 'e1', cloud: null, dirty: true, sample: false, behind: true }) === 'push-first');
check('a browser that cannot say what its storage holds keeps neither word of it', b.sync.info().status === 'in-step' && !('n' in JSON.parse(b.saved)) && !('stored' in JSON.parse(b.saved)), Object.keys(JSON.parse(b.saved)));
const sends = world_ => world_.calls.filter(c => c === 'PUT /plan').length;
{ // the save was refused (no room), the plan was sent all the same, and the page is opened again: storage holds the plan from before
  const w6 = world(), c = stored(browser(w6, 'c', planOf(3, 'c'))); await c.sync.connect(URL_, KEY, 'C');
  check('in step, the browser notes the count beside its stored plan, and that the plan sent is the one stored', c.note().n === c.disk.n && c.note().stored === true, c.note());
  c.full = true; const sent = await c.edit('never-stored');
  check('a plan whose save was refused is still sent, and the note says it is not the one stored', sent.status === 'in-step' && (await w6.text('plan')).includes('never-stored') && c.note().stored === false && !JSON.stringify(c.disk.plan).includes('never-stored'), [sent.status, c.note().stored]);
  const before = sends(w6), c2 = c.start(), i1 = await c2.sync.start(); await c2.tick();
  check('a refused save, then a new start: nothing is sent, and the page asks which plan to keep', sends(w6) === before && c2.sync.info().status === 'conflict' && i1.status === 'conflict' && !i1.first && (await w6.text('plan')).includes('never-stored'), [sends(w6) - before, i1.status]);
  const i2 = await c2.edit('made-while-asking'); await c2.sync.run('poll');
  check('a change made while it asks is kept here and not sent either', i2.status === 'conflict' && sends(w6) === before && (await w6.text('plan')).includes('never-stored') && !(await w6.text('plan')).includes('made-while-asking'), i2.status);
  check('“open the cloud’s plan” brings back what was sent', (await c2.sync.openCloud()) === true && c2.plan.plantings.some(x => x.id === 'never-stored') && c2.sync.info().status === 'in-step');
  c2.save(); const i3 = await c2.edit('after-the-choice');
  check('and after the choice a change is sent again', i3.status === 'in-step' && (await w6.text('plan')).includes('after-the-choice') && c2.note().stored === true);
}
{ // the stored plan's count is under the one noted: an older text was put back under it
  const w7 = world(), c = stored(browser(w7, 'c', planOf(3, 'c'))); await c.sync.connect(URL_, KEY, 'C');
  const older = c.disk; await c.edit('sent-and-stored'); await c.edit('sent-and-stored-too');
  check('each send notes the count as it stands', c.note().n === c.disk.n && c.disk.n === older.n + 2 && c.note().stored === true, [c.note().n, c.disk.n]);
  c.disk = { plan: { ...older.plan, plantings: [...older.plan.plantings, { id: 'written-without-looking' }] }, n: older.n + 1 };
  const before = sends(w7), c2 = c.start(), i1 = await c2.sync.start(); await c2.tick();
  check('a plan behind by its count, then a new start: nothing is sent, and the page asks which plan to keep', sends(w7) === before && i1.status === 'conflict' && c2.sync.info().status === 'conflict' && (await w7.text('plan')).includes('sent-and-stored-too'), [sends(w7) - before, i1.status]);
  check('“keep this plan” is still his to choose, and the cloud keeps the plan it replaces', (await c2.sync.keepMine()) === true && (await w7.text('plan')).includes('written-without-looking') && [...w7.store.keys()].some(k => k.startsWith('snap/auto-')) && c2.sync.info().status === 'in-step');
  // the count under the one noted, but the very plan that was noted: nothing is behind in it
  const w8 = world(), e = stored(browser(w8, 'e', planOf(3, 'e'))); await e.sync.connect(URL_, KEY, 'E'); await e.edit('one'); await e.edit('two');
  e.disk = { plan: e.disk.plan, n: 1 };
  const e2 = e.start(), i4 = await e2.sync.start(), i5 = await e2.edit('three');
  check('a lower count over the very plan that was noted is in step, and the next change is sent', i4.status === 'in-step' && i5.status === 'in-step' && (await w8.text('plan')).includes('three'), [i4.status, i5.status]);
}
{ // changed here and not behind: stored, and the page closed before it was sent
  const w9 = world(), c = stored(browser(w9, 'c', planOf(3, 'c'))); await c.sync.connect(URL_, KEY, 'C'); await c.edit('sent');
  await c.edit('stored-and-not-sent', false);
  const before = sends(w9), c2 = c.start(), i1 = await c2.sync.start();
  check('a plan changed here and not behind is sent at the next start', i1.status === 'in-step' && sends(w9) === before + 1 && (await w9.text('plan')).includes('stored-and-not-sent'), [i1.status, sends(w9) - before]);
  // sent while its save was still waiting: the note says "not stored" until the store has written, then says it is
  c2.late = true; await c2.edit('sent-before-it-was-stored');
  const early = c2.note().stored; c2.save();
  check('a plan sent before its save was written is noted as stored once it is', early === false && c2.note().stored === true && c2.note().n === c2.disk.n, [early, c2.note()]);
  c2.late = false; await c2.edit('a-later-change-stored-and-not-sent', false);
  const c3 = c2.start(), i2 = await c3.sync.start();
  check('and a later change stored there is sent at the next start: it is not behind', i2.status === 'in-step' && (await w9.text('plan')).includes('a-later-change-stored-and-not-sent'), i2.status);
  // the note of a page that kept neither word: not known is never behind
  await c3.edit('before-the-old-note'); await c3.edit('changed-under-an-old-note', false);
  const old = c3.note(); delete old.n; delete old.stored; c3.saved = JSON.stringify(old); c3.disk = { plan: c3.disk.plan, n: 0 };
  const c4 = c3.start(), i3 = await c4.sync.start();
  check('a note with neither word, and no count beside the plan: a changed plan is sent', i3.status === 'in-step' && (await w9.text('plan')).includes('changed-under-an-old-note') && c4.note().n === c4.disk.n, i3.status);
  // a window that only shows the plan
  const kept = c4.saved, calls = w9.calls.length; c4.held = true; c4.host.readOnly = () => true;
  c4.sync.rename('Another name'); const i6 = await c4.sync.run('poll'); c4.sync.touch(); await c4.tick();
  check('a window that only shows the plan sends nothing, asks the cloud nothing, and leaves the browser’s note as it was', i6.status === 'held' && c4.saved === kept && w9.calls.length === calls, [i6.status, w9.calls.length - calls]);
}

// ── the plan kept to compare with: the cloud's plan as it stood when this browser was last in step ──
{
  const wk = world(), d = keeping(browser(wk, 'desk', planOf(4, 'k'))), ph = keeping(browser(wk, 'phone'));
  const fetched = () => wk.calls.filter(c => c === 'GET /plan').length, baseOf = x => JSON.parse(x.saved).base, cloudText = () => wk.text('plan');
  let i = await d.sync.connect(URL_, KEY, 'Desk');
  check('the first send keeps the plan as the cloud now holds it, under the cloud\'s stamp', i.status === 'in-step' && i.kept === true && !!d.keptRec && d.keptRec.etag === baseOf(d) && d.keptRec.etag === wk.store.get('plan').etag && d.keptRec.text === (await cloudText()), [i.status, i.kept]);
  await ph.sync.connect(URL_, KEY, 'Phone');
  check('a browser that opens the cloud\'s plan keeps that text', !!ph.keptRec && ph.keptRec.etag === baseOf(ph) && ph.keptRec.text === (await cloudText()) && same(JSON.parse(ph.keptRec.text), ph.plan) && ph.sync.info().kept === true);
  await d.change('k-new');
  check('each send moves the kept plan with the stamp', d.keptRec.etag === baseOf(d) && d.keptRec.text === (await cloudText()) && JSON.parse(d.keptRec.text).plantings.length === 5 && d.sync.info().kept === true);
  let n = fetched(); await d.sync.run('poll'); await d.sync.run('poll');
  check('in step with a plan kept, a look at the cloud fetches no plan', fetched() === n && d.sync.info().status === 'in-step');
  await ph.sync.run('poll');
  const started = ph.keptRec.text, startStamp = ph.keptRec.etag;
  await d.change('k-desk'); i = await ph.change('k-phone');
  const k = await ph.sync.keptPlan(), cloudNow = await cloudText();
  check('when both have changed nothing is sent, and the plan kept is still the one the two started from', i.status === 'conflict' && !!k && k.text === started && k.etag === startStamp && k.etag === baseOf(ph) && !cloudNow.includes('k-phone'), [i.status, !!k]);
  const joined = Merge.merge(JSON.parse(k.text), ph.plan, JSON.parse(cloudNow)), ids = joined.ok ? joined.plan.plantings.map(x => x.id) : [];
  check('from it the two plans can be joined: each device\'s change is there, once, and nothing else has moved', joined.ok && ids.filter(x => x === 'k-desk').length === 1 && ids.filter(x => x === 'k-phone').length === 1 && ids.length === JSON.parse(started).plantings.length + 2 && !joined.report.items.length, [joined.ok, joined.why, ids.length]);
  check('nothing joins them yet: the page still asks which plan to keep, and each plan is as it was', ph.sync.info().status === 'conflict' && (await cloudText()) === cloudNow && !ph.plan.plantings.some(x => x.id === 'k-desk'));
  await ph.sync.keepMine();
  check('"keep this plan" keeps what was sent', ph.sync.info().status === 'in-step' && ph.keptRec.etag === baseOf(ph) && ph.keptRec.text === (await cloudText()) && ph.keptRec.text.includes('k-phone'));
  // a browser that was in step before plans were kept, or whose database was emptied
  await d.sync.run('poll');
  const d2 = keeping(browser(wk, 'desk')); d2.saved = d.saved; d2.plan = d.plan; d2.make();
  n = fetched(); i = await d2.sync.start();
  check('a browser in step with no plan kept fetches the cloud\'s once, and keeps it', i.status === 'in-step' && i.kept === true && fetched() === n + 1 && !!d2.keptRec && d2.keptRec.etag === baseOf(d2) && d2.keptRec.text === (await cloudText()), [i.status, i.kept, fetched() - n]);
  await d2.sync.run('poll'); await d2.sync.run('poll');
  check('and does not fetch it again', fetched() === n + 1);
  { const again = keeping(browser(wk, 'desk')); again.saved = d2.saved; again.plan = d2.plan; again.keptRec = d2.keptRec; again.make();
    const g = fetched(), i2 = await again.sync.start(); await again.sync.run('poll');
    check('a page opened again with its plan kept under the right stamp fetches nothing', i2.status === 'in-step' && i2.kept === true && fetched() === g && again.keptPuts === 0, [i2.kept, fetched() - g, again.keptPuts]); }
  { // the one fetch fails (no connection for a moment): it is tried again at the next look, not left until the page is opened again
    const lost = keeping(browser(wk, 'desk')); lost.saved = d2.saved; lost.plan = d2.plan; lost.make();
    const real = wk.fetch; let failed = 0;
    wk.fetch = async (url, init = {}) => { if (!failed && String(url).endsWith('/plan') && (init.method || 'GET') === 'GET') { failed++; throw new TypeError('Failed to fetch'); } return real(url, init); };
    const i3 = await lost.sync.start(), i4 = await lost.sync.run('poll'); wk.fetch = real;
    check('a fetch of the plan to keep that fails is tried again at the next look', failed === 1 && i3.kept === false && i3.status === 'in-step' && i4.kept === true && !!lost.keptRec && lost.keptRec.etag === baseOf(lost), [failed, i3.status, i3.kept, i4.kept]); }
  { // the cloud moves between the look and the fetch: what comes back is not the plan this browser is in step with, and is not kept as if it were
    const late = keeping(browser(wk, 'desk')); late.saved = d2.saved; late.plan = d2.plan; late.make();
    const real = wk.fetch; let moved = false;
    wk.fetch = async (url, init = {}) => { if (!moved && String(url).endsWith('/plan') && (init.method || 'GET') === 'GET') { moved = true; await ph.sync.run('poll'); await ph.change('k-moved-meanwhile'); } return real(url, init); };
    const i5 = await late.sync.start(); wk.fetch = real;
    check('a plan fetched after the cloud has moved is not kept under the older stamp', moved && i5.kept === false && late.keptRec === null && (await late.sync.keptPlan()) === null, [moved, i5.kept, late.keptRec && late.keptRec.etag]);
    await d2.sync.run('poll'); }
  // the page ended between keeping the plan and noting the stamp: what is kept is under another stamp
  d2.keptRec = { ...d2.keptRec, etag: 'a-stamp-nobody-noted' };
  check('a plan kept under another stamp than the one this browser is in step with is not the plan to compare with', (await d2.sync.keptPlan()) === null);
  const d3 = keeping(browser(wk, 'desk')); d3.saved = d2.saved; d3.plan = d2.plan; d3.keptRec = d2.keptRec; d3.make();
  i = await d3.sync.start();
  check('at the next start it is replaced by the cloud\'s plan', i.kept === true && d3.keptRec.etag === baseOf(d3) && d3.keptRec.text === (await cloudText()) && !!(await d3.sync.keptPlan()));
  // the browser's database refuses the write
  n = fetched(); d3.keptFull = true; i = await d3.change('k-no-room');
  check('a kept plan that cannot be written stops nothing: the change is sent, and the page knows it has no plan to compare with, and why', i.status === 'in-step' && (await cloudText()).includes('k-no-room') && i.kept === false && /full/.test(i.keptNote) && d3.keptRec === null && (await d3.sync.keptPlan()) === null, [i.status, i.kept, i.keptNote]);
  await d3.sync.run('poll'); await d3.sync.run('poll'); await d3.sync.run('poll');
  check('and the cloud is not asked for the plan it could not keep: not at the next look, nor at any', fetched() === n && d3.sync.info().status === 'in-step', fetched() - n);
  { const d4 = keeping(browser(wk, 'desk')); d4.saved = d3.saved; d4.plan = d3.plan; d4.keptFull = true; d4.make();
    n = fetched(); await d4.sync.start(); await d4.sync.run('poll'); await d4.sync.run('poll');
    check('a page opened on a database that refuses fetches the plan once, not at every look', fetched() === n + 1 && d4.sync.info().kept === false, fetched() - n); }
  d3.keptFull = false; i = await d3.change('k-room-again');
  check('and the next send keeps it again', i.kept === true && d3.keptRec.text === (await cloudText()) && i.keptNote === '');
  // the browser's database never answers (it has happened as a page starts): the send is not left waiting for it
  { const wh = world(), h = keeping(browser(wh, 'hangs', planOf(3, 'h'))); h.keptHangs = true;
    const waited = work => Promise.race([work, new Promise(resolve => setTimeout(() => resolve({ status: 'still waiting for the database' }), 2500))]);   // so that a send left waiting fails this line by name, and the test goes on
    const first = await waited(h.sync.connect(URL_, KEY, 'H')), puts = h.keptPuts, second = await waited(h.change('h-after'));
    check('a database that never answers is waited for once, and the plan is sent and in step all the same', first.status === 'in-step' && first.kept === false && /did not answer/.test(first.keptNote) && second.status === 'in-step' && (await wh.text('plan')).includes('h-after'), [first.status, first.kept, first.keptNote, second.status]);
    const asked = await waited(h.sync.keptPlan());
    check('and it is not asked again while that page is open, for the kept plan either', puts === 1 && h.keptPuts === 1 && !h.timers.some(t => t.ms === Sync.timing.kept) && asked === null && !h.keptGets, [puts, h.keptPuts, asked, h.keptGets]); }
  // the note of being in step is written before the plan is kept: a page that ends between the two is in step, and fetches the plan at its next look
  { const wn = world(), e = keeping(browser(wn, 'ends', planOf(3, 'e'))), noted = [], put = e.env.kept.put;
    e.env.kept.put = async r => { noted.push(JSON.parse(e.saved).base || null); return put(r); };
    await e.sync.connect(URL_, KEY, 'E');
    check('the stamp is noted before the plan is kept under it, and the plan is kept once', noted.length === 1 && noted[0] !== null && noted[0] === wn.store.get('plan').etag && e.keptRec.etag === noted[0], noted); }
  // the plan here no longer comes from the kept plan: a whole plan was loaded over it, or it is behind what was noted
  check('with the plan here made from it, the kept plan is the plan to compare with', !!(await d3.sync.keptPlan()));
  d3.loads++; const afterLoad = await d3.sync.keptPlan(); d3.loads--;
  check('after a whole plan is loaded over the open one, the kept plan is not handed out as the plan it came from', afterLoad === null && !!(await d3.sync.keptPlan()));
  { // a whole plan loaded while the kept plan is being read: it is not handed out either
    const get = d3.env.kept.get; let release; d3.env.kept.get = () => new Promise(resolve => { release = () => resolve(get()); });
    const asked = d3.sync.keptPlan(); await new Promise(resolve => setTimeout(resolve, 1)); d3.loads++; release(); const got = await asked; d3.loads--; d3.env.kept.get = get;
    check('a whole plan loaded while the kept plan is being read: it is not handed out', got === null && !!(await d3.sync.keptPlan()), got && got.etag); }
  { const wb = world(), c = stored(keeping(browser(wb, 'c', planOf(3, 'c')))); await c.sync.connect(URL_, KEY, 'C'); await c.edit('sent-and-stored');
    c.disk = { plan: { ...c.disk.plan, plantings: c.disk.plan.plantings.slice(0, 2) }, n: c.disk.n - 1 };
    const c2 = c.start(); c2.env.kept = c.env.kept; c2.make(); const ib = await c2.sync.start();
    check('nor for a stored plan that is behind what was noted', ib.status === 'conflict' && !!c.keptRec && (await c2.sync.keptPlan()) === null, [ib.status, !!c.keptRec]); }
  { // a whole plan is loaded over the open one while the plan just sent is being kept: the next send still says it replaces a different plan
    const wl = world(), L = keeping(browser(wl, 'loads', planOf(3, 'l'))), put = L.env.kept.put; let bump = false;
    L.env.kept.put = async r => { if (bump) { bump = false; L.plan = planOf(2, 'backup'); L.loads++; } return put(r); };
    await L.sync.connect(URL_, KEY, 'L'); bump = true; await L.change('l-sent');
    L.sync.touch(); const il = await L.tick();
    check('a whole plan loaded while the sent plan was being kept is still sent as a plan that replaces another: the cloud keeps the one it replaces', il.status === 'in-step' && (await wl.text('plan')).includes('backup-0') && [...wl.store.keys()].some(k => k.startsWith('snap/auto-')), [il.status, [...wl.store.keys()]]); }
  // a window that only shows the plan leaves the kept plan alone, even when it is told to leave the cloud; leaving, in the window that holds the plan, forgets it
  const was = d3.keptRec; d3.held = true; d3.host.readOnly = () => true;
  await d3.sync.run('poll'); d3.sync.disconnect(); await new Promise(resolve => setTimeout(resolve, 5));
  check('a window that only shows the plan leaves the kept plan as it is', d3.keptRec === was && was !== null);
  d3.held = false; delete d3.host.readOnly; d3.saved = d2.saved; d3.make(); await d3.sync.start();
  d3.sync.disconnect(); await new Promise(resolve => setTimeout(resolve, 5));
  check('disconnecting forgets the kept plan', d3.keptRec === null && (await d3.sync.keptPlan()) === null);
}

// ── a page that was not reloaded after a release meets a plan a newer planner has written (the service's version 3) ──
for (const [Impl, which] of [[Sync, 'this build'], [Before, 'the build before']]) {
  const SENTENCE = 'This device is running an older planner. Reload the page.';
  if (!Impl) { check(`${which}: its client was found`, false, 'give the folder of the build before\'s scripts as the second argument'); continue; }
  const wo = world(), o = browser(wo, 'old', planOf(3, 'o'), Impl);
  await o.sync.connect(URL_, KEY, 'Old page');
  // a newer planner, on another device, writes the plan with its number
  const note = JSON.parse(o.saved), newer = JSON.stringify({ ...planOf(3, 'o'), plantings: [...planOf(3, 'o').plantings, { id: 'from-the-newer-planner' }] });
  const res = await wo.fetch(URL_ + '/plan', { method: 'PUT', body: newer, headers: { authorization: 'Bearer ' + note.token, 'x-lrf-base': note.base, 'x-lrf-meta': encodeURIComponent(JSON.stringify({ savedAt: new Date().toISOString(), device: 'd-newer', plantings: 4, m: 99, enc: 'none' })) } });
  o.plan = { ...o.plan, plantings: [...o.plan.plantings, { id: 'made-on-the-old-page' }] };
  const sendsBefore = wo.calls.length, info1 = await o.sync.run('change');   // the send a few seconds after a change, and what the page shows right after it
  check(`${which}, as an older page: its send is refused, the service's sentence is what it shows, and the cloud's plan is untouched`, res.status === 200 && info1.status === 'error' && info1.error === SENTENCE && (await wo.text('plan')) === newer && wo.calls.length > sendsBefore, [res.status, info1.status, info1.error]);
  check(`${which}, as an older page: it stays signed in, and keeps its own change`, /"token":"v1\./.test(o.saved) && o.sync.info().configured && o.plan.plantings.some(x => x.id === 'made-on-the-old-page'));
  const info2 = await o.sync.run('poll');
  const kept = await o.sync.keepMine(), info3 = o.sync.info();
  check(`${which}, as an older page: at its next look it asks which plan to keep, and "keep this plan" is refused the same way`, info2.status === 'conflict' && kept === false && info3.status === 'error' && info3.error === SENTENCE && (await wo.text('plan')) === newer && ![...wo.store.keys()].some(x => x.startsWith('snap/auto-')), [info2.status, kept, info3.status]);
  check(`${which}, as an older page: it can still open the cloud's plan`, (await o.sync.openCloud()) === true && o.plan.plantings.some(x => x.id === 'from-the-newer-planner') && o.sync.info().status === 'in-step');
}

// ── two devices that both changed the plan: joined, record by record (the switch, the order of taking in, the messages) ──
/** A device that can join: the merge's own code on the plan it holds, a plan kept first, a save that can be refused, a page that can be busy. */
function joining(b) {
  Object.assign(b, { befores: [], took: [], busy: false, saveFails: false, joins: 0, firsts: 0, asides: [], told: [], asideFails: false });
  b.host.idle = () => !b.busy;
  b.host.join = async (startText, theirsText, o = {}) => {
    b.joins++;
    if (b.cantNow) return { ok: false, why: 'The records could not be read.' };
    const r = Merge.joinTexts(startText, JSON.stringify(b.plan), theirsText);
    if (!r.ok || b.refuses) return { ok: false, apart: true, why: r.why || 'The joined plan failed a test.' };
    b.befores.push(b.plan);                                              // the plan that was here is kept first
    if (o.first) b.firsts++;
    if (b.saveFails) return { ok: false, stop: true, why: 'There is no room to save the joined plan.' };
    if (b.busyLate) return { ok: false, later: true };                    // a window was opened while the plans were being joined
    b.plan = JSON.parse(r.text); if (b.disk) b.disk = { plan: b.plan, n: b.disk.n + 1 };
    return { ok: true, same: r.same, key: b.host.key(), taken: r.taken, report: r.report, kept: !!o.first };
  };
  b.host.opened = () => b.openedAt || 'first';
  b.host.taken = t => b.took.push(t);
  b.host.aside = async () => { if (b.asideFails) return null; b.asides.push(b.plan); if (b.duringAside) b.duringAside(); return `${b.name}, not joined`; };
  b.host.asided = t => b.told.push(t);
  return b;
}
const ids = plan => plan.plantings.map(p => p.id);
const plus = (b, id) => { b.plan = { ...b.plan, plantings: [...b.plan.plantings, { id }] }; };   // a change made here, not yet sent
const putsOf = wx => wx.calls.filter(c => c === 'PUT /plan').length, noteOf = b => JSON.parse(b.saved || '{}'), metaOf = wx => JSON.parse(wx.store.get('plan').customMetadata.m);
/** The page of a device closed and opened again: it holds what the device had stored. */
const reopened = b => { const next = joining(keeping(browser(b.world, b.name))); next.saved = b.saved; next.env.kept = b.env.kept; stored(next, b.disk); return next; };
/** The next send of the plan lands, and its answer never comes back. */
const loseAnswer = wx => { const real = wx.fetch; wx.fetch = async (url, init = {}) => { const res = await real(url, init); if ((init.method || 'GET') === 'PUT' && String(url).endsWith('/plan')) { wx.fetch = real; throw new TypeError('Failed to fetch'); } return res; }; };
async function pair(tag, joinA = true, joinB = true) {
  const wj = world(), ja = joining(keeping(browser(wj, tag + '-laptop', planOf(3, tag)))), jb = joining(keeping(browser(wj, tag + '-phone')));
  await ja.sync.connect(URL_, KEY, 'Laptop'); await jb.sync.connect(URL_, KEY, 'Phone');
  if (joinA) await ja.sync.setJoin(true); if (joinB) await jb.sync.setJoin(true);
  return { wj, ja, jb };
}
{
  const { wj, ja, jb } = await pair('j1');
  check('a device starts on "Ask me which plan to keep", and the switch is kept with what this browser remembers', browser(world(), 'fresh', planOf(1, 'f')).sync.info().join === false && ja.sync.info().join === true && noteOf(ja).join === true && ja.sync.info().canJoin === true, ja.sync.info());
  await ja.change('laptop-moved-a-bed');
  plus(jb, 'phone-ticked-a-sowing'); jb.sync.touch();
  let i = await jb.tick();
  const cloud = JSON.parse(await wj.text('plan')), merges = [...wj.store.keys()].filter(k => k.startsWith('snap/merge-'));
  check('both changed: the two plans are joined, the joined plan is open here and sent, and neither change is lost', i.status === 'in-step' && ['laptop-moved-a-bed', 'phone-ticked-a-sowing'].every(x => ids(jb.plan).includes(x) && ids(cloud).includes(x)) && jb.joins === 1, [i.status, ids(jb.plan), ids(cloud)]);
  check('the plan that was here is kept before anything is taken in, and what was taken in is said, with the device it came from', jb.befores.length === 1 && !ids(jb.befores[0]).includes('laptop-moved-a-bed') && jb.took.length === 1 && jb.took[0].from === 'Laptop' && jb.took[0].taken.added === 1 && jb.took[0].same === false, jb.took);
  check('the joined plan says it is one, and the cloud keeps the plan it replaced', metaOf(wj).merged === true && metaOf(wj).m === Sync.KNOWS && merges.length === 1 && ids(JSON.parse(await wj.text(merges[0]))).includes('laptop-moved-a-bed') && !ids(JSON.parse(await wj.text(merges[0]))).includes('phone-ticked-a-sowing'), [metaOf(wj), merges]);
  check('the plan to compare with is the joined plan the cloud now holds', jb.sync.info().kept === true && jb.keptRec.text === (await wj.text('plan')) && jb.keptRec.etag === noteOf(jb).base);
  const puts = putsOf(wj);
  i = await ja.sync.run('poll');
  check('the other device, unchanged, takes the joined plan in by itself: nothing is opened whole, and nothing is sent', i.status === 'in-step' && ids(ja.plan).includes('phone-ticked-a-sowing') && ja.opened.length === 0 && ja.took.length === 1 && ja.took[0].same === true && putsOf(wj) === puts, [i.status, ja.opened.length, putsOf(wj) - puts]);
  await ja.sync.run('poll'); await jb.sync.run('poll'); await ja.tick(); await jb.tick();
  check('after both hold the same joined plan, further looks send nothing and join nothing', putsOf(wj) === puts && ja.joins === 1 && jb.joins === 1, [putsOf(wj) - puts, ja.joins, jb.joins]);
  // not while the page is busy
  await ja.change('laptop-again'); jb.busy = true; plus(jb, 'phone-again'); jb.sync.touch();
  i = await jb.tick();
  check('while something is being dragged or a window is open, nothing is taken in: it waits', i.status === 'joining' && jb.joins === 1 && !ids(jb.plan).includes('laptop-again'), [i.status, jb.joins]);
  jb.busy = false; i = await jb.tick();
  check('and is taken in at the next pause', i.status === 'in-step' && ids(jb.plan).includes('laptop-again') && ids(JSON.parse(await wj.text('plan'))).includes('phone-again'), [i.status, ids(jb.plan)]);
  // the joined plan cannot be saved here
  await ja.sync.run('poll'); await ja.change('laptop-third');
  const baseWas = noteOf(jb).base, cloudWas = wj.store.get('plan').etag, tookWas = jb.took.length; jb.saveFails = true; plus(jb, 'phone-third'); jb.sync.touch();
  i = await jb.tick();
  check('a joined plan that cannot be saved here is not noted and not sent: nothing else happens', i.status === 'error' && noteOf(jb).base === baseWas && wj.store.get('plan').etag === cloudWas && !ids(jb.plan).includes('laptop-third') && jb.took.length === tookWas, [i.status, i.error]);
  jb.saveFails = false; i = await jb.sync.run('poll');
  check('and is joined at the next look, once it can be saved', i.status === 'in-step' && ids(jb.plan).includes('laptop-third') && ids(JSON.parse(await wj.text('plan'))).includes('phone-third'), i.status);
  // a page that ended after the joined plan was saved here and before it was noted: joined again, to the same plan
  await ja.sync.run('poll'); await ja.change('laptop-fourth');
  plus(jb, 'phone-fourth');
  const half = Merge.joinTexts(jb.keptRec.text, JSON.stringify(jb.plan), await wj.text('plan'));
  jb.plan = JSON.parse(half.text); jb.sync.touch();
  i = await jb.tick();
  const after = ids(JSON.parse(await wj.text('plan')));
  check('a joined plan saved here and not yet noted is joined again to the same plan: nothing twice, nothing lost', i.status === 'in-step' && after.length === new Set(after).size && ['laptop-fourth', 'phone-fourth'].every(x => after.includes(x)), after);
  // the cloud moves again while the joined plan is on its way
  await ja.sync.run('poll'); await ja.change('laptop-fifth');
  plus(jb, 'phone-fifth'); jb.sync.touch();
  const real = wj.fetch; let once = true;
  wj.fetch = async (url, init = {}) => { if (once && (init.method || 'GET') === 'PUT' && String(url).endsWith('/plan') && init.headers && /merged/.test(decodeURIComponent(init.headers['x-lrf-meta'] || ''))) { once = false; wj.fetch = real; await ja.change('laptop-sixth'); } return real(url, init); };
  i = await jb.sync.run('poll'); wj.fetch = real;
  check('the cloud moved again while the joined plan was on its way: nothing is asked, and the join is set to be made again', i.status === 'joining' && jb.timers.some(t => t.ms === 200), [i.status, jb.timers.map(t => t.ms)]);
  i = await jb.tick();
  const last = ids(JSON.parse(await wj.text('plan')));
  check('and joined once more, all three changes are kept', i.status === 'in-step' && ['laptop-fifth', 'laptop-sixth', 'phone-fifth'].every(x => last.includes(x) && ids(jb.plan).includes(x)), [i.status, last.slice(-4)]);
}
{ // the switch off: as before there was a join
  const { wj, ja, jb } = await pair('j2', true, false);
  await ja.change('laptop-1'); plus(jb, 'phone-1'); jb.sync.touch();
  const i = await jb.tick();
  check('on a device left on "Ask me", both changed is the question it always was: nothing joined, nothing sent', i.status === 'conflict' && jb.joins === 0 && !ids(JSON.parse(await wj.text('plan'))).includes('phone-1') && i.join === false);
  const j = await jb.sync.setJoin(true);
  check('turned on there, the plan that waited for the choice is joined at once', j.status === 'in-step' && jb.joins === 1 && ['laptop-1', 'phone-1'].every(x => ids(jb.plan).includes(x)), j.status);
  await jb.sync.setJoin(false); await ja.change('laptop-2'); plus(jb, 'phone-2'); jb.sync.touch();
  check('and turned off again, it asks again', (await jb.tick()).status === 'conflict' && jb.joins === 1 && noteOf(jb).join === undefined);
}
{ // no device joins: what is sent is what was sent before
  const { wj, ja, jb } = await pair('j3', false, false);
  await ja.change('laptop-1'); await jb.sync.run('poll'); await jb.change('phone-1');
  const m = metaOf(wj);
  check('where no device is set to join, a plan carries no planner\'s number and no line, and a page of the build before can still send', m.m === undefined && m.line === undefined && m.merged === undefined, m);
}
{ // nothing to join from, and a whole plan
  const wj = world(), ja = joining(keeping(browser(wj, 'j4-laptop', planOf(3, 'j4')))), jb = joining(browser(wj, 'j4-phone'));
  await ja.sync.connect(URL_, KEY, 'Laptop'); await jb.sync.connect(URL_, KEY, 'Phone'); await ja.sync.setJoin(true); await jb.sync.setJoin(true);
  await ja.change('laptop-1'); plus(jb, 'phone-1'); jb.sync.touch();
  let i = await jb.tick();
  check('a device with no plan kept to compare with does not join: it asks, and says why', i.status === 'conflict' && jb.joins === 0 && /started from|no database|compare/.test(i.joinNote), [i.status, i.joinNote]);
  // a whole plan loaded on one device is never joined with the plan on another
  const { wj: w2, ja: a2, jb: b2 } = await pair('j5');
  a2.plan = planOf(4, 'restored'); a2.loads++; a2.sync.touch(); await a2.tick();
  const line = metaOf(w2).line;
  const fetched = () => w2.calls.filter(c => c === 'GET /plan').length, fetchedWas = fetched();
  plus(b2, 'phone-1'); b2.sync.touch(); i = await b2.tick();
  check('a whole plan loaded on another device starts a new line, and is never joined: the page asks, and does not even fetch it', typeof line === 'string' && line.length > 6 && i.status === 'conflict' && b2.joins === 0 && /whole plan/i.test(i.joinNote) && !ids(b2.plan).includes('restored-0') && fetched() === fetchedWas, [line, i.status, i.joinNote, fetched() - fetchedWas]);
  check('choosing the cloud\'s plan there takes its line, and the two devices join again from it', (await b2.sync.openCloud()) === true && noteOf(b2).line === line);
  await a2.change('laptop-after'); plus(b2, 'phone-after'); b2.sync.touch(); i = await b2.tick();
  check('and an ordinary send carries the line on', i.status === 'in-step' && b2.joins === 1 && metaOf(w2).line === line && ['laptop-after', 'phone-after'].every(x => ids(b2.plan).includes(x)), [i.status, metaOf(w2).line]);
}
{ // a send whose answer was lost is settled before any join
  const { wj, ja, jb } = await pair('j6');
  const real = wj.fetch; let lose = true;
  wj.fetch = async (url, init = {}) => { const out = await real(url, init); if (lose && (init.method || 'GET') === 'PUT' && String(url).endsWith('/plan')) { lose = false; throw new TypeError('Failed to fetch'); } return out; };
  plus(ja, 'sown-and-sent'); ja.sync.touch();
  let i = await ja.sync.run('change');
  check('a send lands and its answer is lost: this browser waits, still noting the plan before it', i.status === 'waiting' && ids(JSON.parse(await wj.text('plan'))).includes('sown-and-sent') && !!noteOf(ja).sent && noteOf(ja).base !== wj.store.get('plan').etag, [i.status, noteOf(ja).sent]);
  wj.fetch = real;
  ja.plan = { ...ja.plan, plantings: ja.plan.plantings.filter(p => p.id !== 'sown-and-sent') };   // and the sowing is undone here before the next look
  i = await ja.sync.run('retry');
  check('at the next look the cloud\'s plan is known as this browser\'s own send, not another device\'s: nothing is joined, and what was undone here since is sent as undone', i.status === 'in-step' && ja.joins === 0 && !ids(JSON.parse(await wj.text('plan'))).includes('sown-and-sent') && noteOf(ja).sent === undefined && ja.keptRec.text === (await wj.text('plan')), [i.status, ja.joins, ids(JSON.parse(await wj.text('plan')))]);
  // a send that never landed is forgotten
  wj.down = true; plus(ja, 'never-sent'); ja.sync.touch(); await ja.sync.run('change'); wj.down = false;
  await jb.change('phone-1');
  i = await ja.sync.run('retry');
  const landed = ids(JSON.parse(await wj.text('plan')));
  check('a send that never landed is not taken for the cloud\'s plan: the two are joined, and that send is forgotten', i.status === 'in-step' && ja.joins === 1 && ['never-sent', 'phone-1'].every(x => landed.includes(x)) && noteOf(ja).sent === undefined, [i.status, ja.joins, noteOf(ja).sent]);
}
for (const on of [false, true]) { // the farm at the root, a send whose answer was lost, and the page opened again
  const set = on ? 'with "Join both" on' : 'with "Join both" off', farm = async wj => ids(JSON.parse(await wj.text('plan')));
  const phone = async tag => { const { wj, ja, jb } = await pair(tag + on, on, on); stored(jb); await jb.sync.start(); return { wj, ja, jb }; };
  /** The grower is asked: nothing was sent, joined or opened, and the account still has the picking. */
  const asks = async (b, wj, puts) => { const i = b.sync.info(); return i.status === 'conflict' && !i.first && putsOf(wj) === puts && b.joins === 0 && b.opened.length === 0 && (await farm(wj)).includes('picked-40-lb'); };
  const seen = async (b, wj) => [b.sync.info().status, putsOf(wj), b.joins, b.opened.length, await farm(wj)];
  {
    const { wj, jb } = await phone('r1');
    jb.full = true; loseAnswer(wj); await jb.edit('picked-40-lb', false); await jb.sync.run('change');
    const puts = putsOf(wj), landed = (await farm(wj)).includes('picked-40-lb'), again = reopened(jb);
    await again.sync.start(); await again.tick();
    check(`${set}: a picking the browser can't store reaches the account and the answer is lost: opened again without it, the page asks which plan to keep and sends nothing`, landed && !ids(again.plan).includes('picked-40-lb') && await asks(again, wj, puts), await seen(again, wj));
    await again.edit('tray-sown'); await again.sync.run('poll');
    check(`${set}: a tray sown before the answer does not take the picking out of the account`, ids(again.plan).includes('tray-sown') && await asks(again, wj, puts), await seen(again, wj));
    const third = reopened(again); await third.sync.start(); await third.tick();
    check(`${set}: closed without an answer and opened once more, it asks again`, await asks(third, wj, puts), await seen(third, wj));
    check(`${set}: the account's plan, chosen there, has the picking, and the next change is sent`, (await third.sync.openCloud()) === true && third.save() && (await third.edit('bed-hoed')).status === 'in-step' && ['picked-40-lb', 'bed-hoed'].every(x => ids(third.plan).includes(x)) && (await farm(wj)).includes('bed-hoed'), await seen(third, wj));
  }
  {
    const { wj, jb } = await phone('r2');
    jb.full = true; loseAnswer(wj); await jb.edit('picked-40-lb', false); await jb.sync.run('change');
    const heard = (await jb.sync.run('retry')).status, puts = putsOf(wj), again = reopened(jb);
    await again.sync.start(); await again.tick();
    check(`${set}: and so it asks where the page had heard of that send before it was closed`, heard === 'in-step' && await asks(again, wj, puts), [heard, await seen(again, wj)]);
  }
  {
    const { wj, jb } = await phone('r3');
    jb.full = true; loseAnswer(wj); await jb.edit('picked-40-lb', false); await jb.sync.run('change');
    const puts = putsOf(wj), away = reopened(jb);
    wj.down = true; await away.sync.start(); await away.edit('tray-sown', false); const again = reopened(away); wj.down = false;
    await again.sync.start(); await again.tick();
    check(`${set}: and so it asks where a tray was sown with no signal, on the plan without the picking, and the page closed once more`, ids(again.plan).includes('tray-sown') && await asks(again, wj, puts), await seen(again, wj));
  }
  {
    const { wj, jb } = await phone('r4');
    loseAnswer(wj); await jb.edit('picked-40-lb', false); await jb.sync.run('change');
    const puts = putsOf(wj), closed = reopened(jb), i = await closed.sync.start();
    check(`${set}: a page closed after a lost answer, with its change stored, is in step when it is opened again: nothing is asked or sent`, i.status === 'in-step' && putsOf(wj) === puts && ids(closed.plan).includes('picked-40-lb'), await seen(closed, wj));
  }
  {
    const { wj, jb } = await phone('r5');
    loseAnswer(wj); await jb.edit('picked-40-lb', false); await jb.sync.run('change');
    wj.down = true; await jb.edit('tray-sown', false); const away = reopened(jb); await away.sync.start(); await away.edit('bed-hoed', false); const again = reopened(away); wj.down = false;
    const i = await again.sync.start();
    check(`${set}: work stored with no signal after a lost answer is sent when the signal is back, with nothing asked`, i.status === 'in-step' && same((await farm(wj)).slice(-3), ['picked-40-lb', 'tray-sown', 'bed-hoed']) && again.joins === 0 && again.opened.length === 0, await seen(again, wj));
  }
  for (const when of ['while it was packed for the trip', 'after its answer was lost', 'after the account was heard to have it']) { // sent before the browser had stored it
    const { wj, jb } = await phone('r6' + when.length), heard = when.includes('heard'), packed = when.includes('packed'), payload = jb.host.payload;
    if (packed) jb.host.payload = async () => { const p = await payload(); jb.save(); return p; };
    jb.late = true; loseAnswer(wj); await jb.edit('picked-40-lb', false); await jb.sync.run('change');
    if (heard) await jb.sync.run('retry');
    jb.late = false; if (!packed) jb.save();
    wj.down = true;
    const away = reopened(jb); await away.sync.start(); await away.edit('bed-hoed', false); const again = reopened(away); wj.down = false;
    const i = await again.sync.start();
    check(`${set}: nor is anything asked where the picking was stored only ${when}`, i.status === 'in-step' && ['picked-40-lb', 'bed-hoed'].every(x => ids(again.plan).includes(x)) && (await farm(wj)).includes('bed-hoed') && again.joins === 0 && again.opened.length === 0, await seen(again, wj));
  }
}
{ // what the review of this build found
  const { wj, ja, jb } = await pair('j8', true, false);
  check('a device set to join says the planner\'s number at once, before any change is made: from then on a planner that knows nothing of lines cannot write', metaOf(wj).m === Sync.KNOWS && ja.sync.info().status === 'in-step', metaOf(wj));
  // a plan in the cloud that carries no number (sent by a page that knows nothing of lines, perhaps a whole plan loaded there) is never joined
  const whole = await Sync.pack(JSON.stringify(planOf(2, 'backup-from-an-old-page')));
  await wj.bucket.put('plan', whole.bytes, { customMetadata: { m: JSON.stringify({ savedAt: new Date().toISOString(), device: 'd-old', label: 'Old page', plantings: 2, enc: whole.enc }) } });
  plus(ja, 'made-here'); ja.sync.touch();
  let i = await ja.tick();
  check('a plan in the cloud that carries no planner\'s number is never joined, though neither it nor this browser names a line: the page asks', i.status === 'conflict' && ja.joins === 0 && /older planner/.test(i.joinNote) && !ids(ja.plan).includes('backup-from-an-old-page-0'), [i.status, ja.joins, i.joinNote]);
  // a whole plan loaded here while the cloud's plan is being fetched
  const { wj: w2, ja: a2, jb: b2 } = await pair('j9');
  await a2.change('laptop-1'); plus(b2, 'phone-1');
  let real = w2.fetch;
  w2.fetch = async (url, init = {}) => { const out = await real(url, init); if ((init.method || 'GET') === 'GET' && String(url).endsWith('/plan')) { w2.fetch = real; b2.plan = planOf(2, 'loaded-here'); b2.loads++; } return out; };
  i = await b2.sync.run('poll'); w2.fetch = real;
  check('a whole plan loaded here while the cloud\'s was being fetched is not joined with it', i.status === 'conflict' && b2.joins === 0 && /whole plan/i.test(i.joinNote), [i.status, b2.joins, i.joinNote]);
  // the page stopped being idle while the plans were joined; and a busy page does not ask the cloud again and again
  const { wj: w3, ja: a3, jb: b3 } = await pair('j10');
  await a3.change('laptop-1'); plus(b3, 'phone-1'); b3.busyLate = true;
  i = await b3.sync.run('poll');
  check('a window opened while the plans were being joined: nothing is noted or sent, and it waits for the next pause', i.status === 'joining' && !ids(JSON.parse(await w3.text('plan'))).includes('phone-1') && b3.timers.some(t => t.ms === Sync.timing.idle), [i.status, b3.timers.map(t => t.ms)]);
  b3.busy = true;
  const looks = () => w3.calls.filter(c => c === 'GET /state').length, looksWas = looks();
  for (let n = 0; n < 5; n++) { const due = b3.timers.filter(t => t.ms === Sync.timing.idle); b3.timers = b3.timers.filter(t => !due.includes(t)); for (const t of due) t.fn(); await new Promise(r => setTimeout(r, 5)); }
  check('while the page stays busy the cloud is not asked again: it waits, and looks once the page is idle', looks() === looksWas && b3.sync.info().status === 'joining' && b3.timers.some(t => t.ms === Sync.timing.idle), [looks() - looksWas, b3.sync.info().status]);
  b3.busy = false; b3.busyLate = false; i = await b3.tick();
  check('and then joins', i.status === 'in-step' && ['laptop-1', 'phone-1'].every(x => ids(b3.plan).includes(x)), i.status);
  // a joined plan whose send failed for want of a connection is still sent as a joined plan
  await a3.sync.run('poll'); await a3.change('laptop-2'); plus(b3, 'phone-2');
  const mergesWas = [...w3.store.keys()].filter(k => k.startsWith('snap/merge-')).length;
  real = w3.fetch;
  w3.fetch = async (url, init = {}) => { if ((init.method || 'GET') === 'PUT' && String(url).endsWith('/plan')) throw new TypeError('Failed to fetch'); return real(url, init); };
  i = await b3.sync.run('poll'); w3.fetch = real;
  const waited = i.status;
  i = await b3.sync.run('retry');
  const landed3 = ids(JSON.parse(await w3.text('plan')));
  check('a joined plan that could not be sent at once is sent as a joined plan when the connection is back: the cloud keeps the plan it replaces', waited === 'waiting' && i.status === 'in-step' && metaOf(w3).merged === true && [...w3.store.keys()].filter(k => k.startsWith('snap/merge-')).length === mergesWas + 1 && ['laptop-2', 'phone-2'].every(x => landed3.includes(x)), [waited, i.status, metaOf(w3).merged]);
}
if (Before) { // once a device joins, a page of the build before is told to reload; a page of this build that does not join is not
  const { wj, ja, jb } = await pair('j7', true, false);
  const old = browser(wj, 'j7-old', null, Before); await old.sync.connect(URL_, KEY, 'Old page');
  await ja.change('laptop-1');                                        // carries the planner's number
  const before = await wj.text('plan');
  let i = await old.change('old-1');
  check('once a device that joins has sent, a page of the build before is refused in the service\'s own sentence and stays signed in', i.status !== 'in-step' && (await wj.text('plan')) === before && old.sync.info().configured === true, [i.status, i.error]);
  plus(jb, 'phone-before-looking');                                    // it has not yet seen that the cloud's plan carries a number
  i = await jb.sync.run('change');
  check('a page of this build that had not yet seen the number is not told to reload: it looks again', i.status === 'checking' && !/older planner/.test(i.error || '') && jb.timers.some(t => t.ms === 50), [i.status, i.error]);
  i = await jb.tick();
  check('and asks as it would have', i.status === 'conflict', i.status);
  await jb.sync.openCloud();
  i = await jb.change('phone-1');
  check('a page of this build left on "Ask me" still sends: it says the planner\'s number once the cloud\'s plan carries one', i.status === 'in-step' && ids(JSON.parse(await wj.text('plan'))).includes('phone-1') && metaOf(wj).m === Sync.KNOWS, [i.status, i.error, metaOf(wj)]);
}

// ── what the crew recorded on their own phones: put in the plan by a device that is in step, and sent (js/crewtake.js does the putting in) ──
/** A device that takes the crew's records: each is one planting here, known by its id, and the plan keeps the number it has come to. */
function crewing(b) {
  b.taken = 0;
  b.host.idle = () => !b.busy;
  b.host.crew = {
    upTo: () => b.plan.lrfNext?.crew?.upTo || 0,
    since: () => b.plan.lrfNext?.crew?.undoFrom ?? b.host.crew.upTo(),
    take: (records, seq) => {
      b.taken++;
      const fresh = records.filter(r => !ids(b.plan).includes('crew-' + r.id)).map(r => ({ id: 'crew-' + r.id, who: r.name }));
      const upTo = b.stopsAt || seq;
      if (!fresh.length && upTo === b.host.crew.upTo() && b.host.crew.since() === upTo) return false;
      b.plan = { ...b.plan, plantings: [...b.plan.plantings, ...fresh], lrfNext: { ...b.plan.lrfNext, crew: { upTo, open: {} } } };
      return true;
    }
  };
  b.make();
  return b;
}
/** Two of the owner's devices in step, and a helper let in with a phone that can send. */
async function withCrew(tag, joins) {
  const { wj, ja, jb } = await pair(tag, joins, joins);
  for (const b of [ja, jb]) { crewing(b); await b.sync.start(); await b.tick(); }
  const asked = async (key, path, body) => (await wj.fetch(URL_ + path, { method: 'POST', headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' }, body: JSON.stringify(body) })).json();
  const { id, key } = await asked(noteOf(ja).token, '/crew', { name: 'Maya', kind: 'jobs' });
  let n = 0;
  const sends = () => asked(`c1.${id}.${key}`, '/crew/my/records', { records: [{ id: `${tag}-record-${String(++n).padStart(4, '0')}`, kind: 'pick', day: '2027-04-12', at: new Date().toISOString(), data: {} }] });
  const inCloud = async () => ids(JSON.parse(await wj.text('plan'))).filter(x => x.startsWith('crew-'));
  const letOut = () => wj.fetch(`${URL_}/crew/${id}`, { method: 'DELETE', headers: { authorization: 'Bearer ' + noteOf(ja).token } });
  return { wj, ja, jb, sends, inCloud, letOut };
}
for (const joins of [false, true]) {
  const which = joins ? 'devices that join' : 'devices that ask';
  const { wj, ja, jb, sends, inCloud } = await withCrew(joins ? 'crewj' : 'crewa', joins);
  await ja.sync.run('poll'); await jb.sync.run('poll');
  const quietPuts = putsOf(wj);
  await ja.sync.run('poll');
  check(`${which}: while the crew has sent nothing, nothing is asked for and nothing is sent`, putsOf(wj) === quietPuts && ja.taken === 0 && !wj.calls.some(c => c.includes('/crew/log')), [putsOf(wj) - quietPuts, ja.taken]);
  await sends();
  let i = await ja.sync.run('poll');
  check(`${which}: what a helper sent is in the plan here at the next look, and in the cloud`, i.status === 'in-step' && (await inCloud()).length === 1 && ids(ja.plan).filter(x => x.startsWith('crew-')).length === 1 && ja.host.crew.upTo() === 1, [i.status, await inCloud()]);
  i = await jb.sync.run('poll'); await jb.tick();
  check(`${which}: the other device has it with the plan, and puts nothing in twice`, i.status === 'in-step' && jb.taken === 0 && same(jb.plan, ja.plan) && (await inCloud()).length === 1, [i.status, jb.taken]);
  // both at the same moment: one of the two is told the cloud has moved on
  await sends(); await sends();
  await Promise.all([ja.sync.run('poll'), jb.sync.run('poll')]);
  const refused = [ja, jb].filter(b => b.sync.info().status !== 'in-step').length;
  await ja.tick(); await jb.tick();
  check(`${which}: two that take the same records at once end in step with the same plan, each record there once, and nobody is asked which plan to keep`, refused === 1 && ja.taken + jb.taken === 3 && [ja, jb].every(b => b.sync.info().status === 'in-step') && same(ja.plan, jb.plan) && (await inCloud()).length === 3, [refused, ja.taken, jb.taken, ja.sync.info().status, jb.sync.info().status, await inCloud()]);
  // the grower at work: a window open here, then a change of their own
  await sends(); ja.busy = true;
  await ja.sync.run('poll');
  await ja.tick();
  check(`${which}: while the page is in use nothing is put in the plan under the grower's hand`, ja.host.crew.upTo() === 3 && ja.timers.some(t => t.ms === Sync.timing.idle), ja.host.crew.upTo());
  ja.busy = false; plus(ja, 'the-growers-own'); ja.sync.touch();
  i = await ja.tick();
  check(`${which}: the grower's own change goes first, and the crew's after it`, i.status === 'in-step' && ids(ja.plan).includes('the-growers-own') && (await inCloud()).length === 4, [i.status, await inCloud()]);
  await jb.sync.run('poll'); await jb.tick();
  check(`${which}: and the other device has both`, same(ja.plan, jb.plan), jb.sync.info().status);
}
{ // records taken in here, and the page closed or the connection lost before they were sent
  const { wj, ja, jb, sends, inCloud } = await withCrew('crewl', false), real = wj.fetch;
  const noSend = async (url, init = {}) => { if (init.method === 'PUT' && String(url).endsWith('/plan')) throw new TypeError('Failed to fetch'); return real(url, init); };
  await sends(); wj.fetch = noSend;
  let i = await ja.sync.run('poll');
  check('a plan with the crew\'s records in it that could not be sent waits, as any change does', i.status === 'waiting' && ja.host.crew.upTo() === 1 && !(await inCloud()).length, i.status);
  wj.fetch = real; await jb.change('made-on-the-other-device');
  check('meanwhile the other device sends the same records and a change of its own', (await inCloud()).length === 1 && ids(JSON.parse(await wj.text('plan'))).includes('made-on-the-other-device'), await inCloud());
  ja.timers = []; ja.make(); await ja.sync.start(); i = await ja.tick();
  check('opened again, the first opens the cloud\'s plan and asks nothing: only the crew\'s records were changed on it', i.status === 'in-step' && same(ja.plan, jb.plan) && ja.opened.length === 1, [i.status, ja.opened.length]);
  await sends(); wj.fetch = noSend; await ja.sync.run('poll'); wj.fetch = real; plus(ja, 'and-one-of-my-own');
  await jb.change('another-there');
  i = await ja.sync.run('poll');
  check('with a change of the grower\'s on it as well, the question is asked as it always was', i.status === 'conflict' && !ids(JSON.parse(await wj.text('plan'))).includes('and-one-of-my-own'), i.status);
}
{ // the plan as the crew may see it, sent for their phones by a device that is in step
  const { wj, ja, jb, sends, letOut } = await withCrew('crewc', false), real = wj.fetch;
  const copiesOf = () => wj.calls.filter(c => c.startsWith('PUT /crew/copy/')).length, copy = async kind => JSON.parse(await wj.text('crew/copy-' + kind));
  const stampOf = kind => JSON.parse(wj.store.get('crew/copy-' + kind).customMetadata.m);
  for (const b of [ja, jb]) {
    b.picks = 'none'; b.told = '?'; b.reads = 0;   // picks: what the order book says; told: as this device last read it
    b.host.crew.ready = async () => { b.reads += 1; await b.while?.(); if (b.picks === null) throw new Error('The orders could not be read.'); b.told = b.picks; };
    b.host.crew.copies = () => ({ m: 1, key: b.told, texts: () => { const text = JSON.stringify({ ids: ids(b.plan), picks: b.told }); return { jobs: text, walk: text }; } });
  }
  let i = await ja.sync.run('poll');
  check('both copies of the plan go to the crew at the next look after someone is let in', i.status === 'in-step' && copiesOf() === 2 && same((await copy('jobs')).ids, ids(ja.plan)) && same(await copy('jobs'), await copy('walk')) && stampOf('jobs').n === 0 && stampOf('walk').m === 1, [copiesOf(), stampOf('jobs')]);
  await ja.sync.run('poll');
  check('and not again while nothing has changed, nor is the order book read again', copiesOf() === 2 && ja.reads === 1, [copiesOf(), ja.reads]);
  plus(ja, 'sown-today'); await ja.sync.run('change');
  check('a change the grower makes goes to them with the plan, without waiting for a look', copiesOf() === 4 && (await copy('jobs')).ids.includes('sown-today') && stampOf('jobs').savedAt === metaOf(wj).savedAt, copiesOf());
  ja.told = ja.picks = 'twelve bunches'; await ja.sync.run('poll');
  check('so does what is to be picked, though the plan is the same', copiesOf() === 6 && (await copy('jobs')).picks === 'twelve bunches', copiesOf());
  await sends(); i = await ja.sync.run('poll');
  check('a record taken into the plan is in the copy, which says how far it has come', copiesOf() === 8 && stampOf('jobs').n === 1 && (await copy('jobs')).ids.some(x => x.startsWith('crew-')), [copiesOf(), stampOf('jobs')]);
  // the other device read the order book before this one sent twelve bunches; it opens the newer plan and sends it too
  jb.told = 'none'; jb.picks = 'twelve bunches'; await jb.sync.run('poll');
  check('a device whose order book is older reads it again before it sends, and takes nothing back', copiesOf() === 10 && (await copy('jobs')).picks === 'twelve bunches', [copiesOf(), (await copy('jobs')).picks]);
  ja.picks = null; plus(ja, 'the-book-is-down'); i = await ja.sync.run('change');
  check('while what is to be picked can\'t be read nothing goes, the plan itself does, and it is noted', copiesOf() === 10 && i.status === 'in-step' && i.crewNote === 'The orders could not be read.' && (await copy('jobs')).picks === 'twelve bunches', [copiesOf(), i.status, i.crewNote]);
  ja.picks = 'none'; ja.busy = true; i = await ja.sync.run('poll');
  check('nor while the page is in use', copiesOf() === 10, copiesOf());
  ja.busy = false; i = await ja.sync.run('poll');
  check('and it goes with the next look that can read it', copiesOf() === 12 && i.crewNote === '' && (await copy('jobs')).ids.includes('the-book-is-down'), [copiesOf(), i.crewNote]);
  // the grower goes on working while the book is read: their plan goes at once, and the crew's copy after it
  let sentMeanwhile = null;
  ja.while = async () => { ja.while = null; plus(ja, 'meanwhile'); await ja.sync.run('change'); sentMeanwhile = [ids(JSON.parse(await wj.text('plan'))).includes('meanwhile'), copiesOf()]; };
  plus(ja, 'before-it'); await ja.sync.run('change');
  check('a plan changed while a copy is made ready does not wait for it, and the crew has that one next', same(sentMeanwhile, [true, 12]) && (await copy('walk')).ids.includes('meanwhile') && copiesOf() === 14, [sentMeanwhile, copiesOf()]);
  let once = true;
  wj.fetch = async (url, init) => {
    if (once && String(url).endsWith('/crew/copy/jobs')) { once = false; plus(ja, 'while-it-goes'); await ja.sync.run('change'); }
    return real(url, init);
  };
  plus(ja, 'before-that'); await ja.sync.run('change'); wj.fetch = real;
  check('nor does one changed while a copy is on its way, and no look is waited for', (await copy('jobs')).ids.includes('while-it-goes') && (await copy('walk')).ids.includes('while-it-goes') && ja.sync.info().crewNote === '', ja.sync.info().crewNote);
  const sentBy = copiesOf();
  ja.while = async () => { ja.while = null; plus(ja, 'not-sent'); };
  ja.told = ja.picks = 'six bunches'; await ja.sync.run('poll');
  check('no copy goes that holds a change the cloud has not', copiesOf() === sentBy && !(await copy('jobs')).ids.includes('not-sent'), copiesOf() - sentBy);
  await ja.sync.run('change'); jb.told = ''; await jb.sync.run('poll');
  jb.picks = 'none'; await jb.sync.run('poll'); plus(jb, 'from-the-other-device'); await jb.sync.run('change'); const theirs = copiesOf();
  plus(ja, 'not-sent-yet'); ja.told = ja.picks = 'three bunches'; i = await ja.sync.run('poll');
  check('a device that is not in step sends no copy', i.status === 'conflict' && copiesOf() === theirs, [i.status, copiesOf() - theirs]);
  // two devices were joined, and what was taken back since is still to be read again: the list can't be read just now
  await sends();
  wj.fetch = async (url, init) => (String(url).includes('/crew/log') ? new Response('{"error":"The record could not be read."}', { status: 500, headers: { 'content-type': 'application/json' } }) : real(url, init));
  jb.plan = { ...jb.plan, lrfNext: { crew: { upTo: 1, undoFrom: 0, open: {} } } }; await jb.sync.run('change'); const held = copiesOf();
  wj.fetch = real; await jb.sync.run('poll');
  check('what may have been taken back is not sent to the crew before it has been read again', held === theirs && copiesOf() === theirs + 2 && stampOf('jobs').n === 2, [held - theirs, copiesOf() - theirs, stampOf('jobs')]);
  // the service refuses the second of the two
  wj.fetch = async (url, init) => (String(url).endsWith('/crew/copy/walk') ? new Response('{"error":"The crew’s copy could not be kept."}', { status: 500, headers: { 'content-type': 'application/json' } }) : real(url, init));
  plus(jb, 'one-more'); i = await jb.sync.run('change');
  check('a copy that is refused stops no sync, and is noted', i.status === 'in-step' && i.crewNote === 'The crew’s copy could not be kept.', [i.status, i.crewNote]);
  wj.fetch = real; i = await jb.sync.run('poll');
  check('and both go again at the next look', i.crewNote === '' && (await copy('walk')).ids.includes('one-more') && (await copy('jobs')).ids.includes('one-more'), i.crewNote);
  await letOut(); const before = copiesOf(); await jb.sync.run('poll');
  check('with nobody let in no copy is sent, and none is left in the cloud', copiesOf() === before && !wj.store.get('crew/copy-jobs') && !noteOf(jb).crewSent, copiesOf() - before);
}
{ // the page of jobs for the grower's own iPhone
  const { wj, ja, jb } = await pair('dayp', false, false), real = wj.fetch;
  const page = b => JSON.stringify({ v: 1, made: new Date().toISOString(), days: Array.from({ length: 7 }, (_, d) => ({ day: `2027-07-${27 + d > 31 ? '0' + (d - 4) : 27 + d}`.replace('07-0', '08-0'), jobs: d ? [] : [{ name: ids(b.plan).at(-1), n: '', unit: '', place: b.told, state: 'todo' }] })) });
  const puts = () => wj.calls.filter(c => c.startsWith('PUT /farmday/record')).length, first = async () => JSON.parse(await wj.text('farmday/record')).days[0].jobs[0];
  for (const b of [ja, jb]) {
    b.told = b.book = 'Bed 1'; b.reads = 0;   // book: what the order book says; told: as this device last read it
    b.host.farmday = { ready: async () => { b.reads += 1; await b.while?.(); if (b.book === null) throw new Error('The orders could not be read.'); b.told = b.book; }, key: () => b.told, page: () => page(b) };
  }
  // a look does not wait for the page of jobs: here it is waited for
  const go = async (b, why) => { await b.sync.run(why); await b.sync.farmday.ended(); return b.sync.info(); };
  check('whether it is on is not known before the cloud has said so', ja.make().info().day === null, ja.sync.info().day);
  await ja.sync.start();
  plus(ja, 'before-it-is-on'); let i = await go(ja, 'change');
  check('until it is turned on no page of jobs is made or sent, and nothing is read for one', i.day === false && puts() === 0 && ja.reads === 0, [i.day, puts(), ja.reads]);
  ja.busy = true;
  const got = await ja.sync.farmday.turnOn(); i = ja.sync.info();
  check('turned on, the page goes at once, also from a page in use, and the address and the key are told', i.day === true && puts() === 1 && (await first()).name === 'before-it-is-on' && got.url === `${URL_}/farmday/mcp` && /^d1\./.test(got.key), [i, puts()]);
  check('the key is kept nowhere in this browser', !JSON.stringify(noteOf(ja)).includes(got.key.slice(3)));
  ja.busy = false; await go(ja, 'poll');
  check('it does not go again while nothing has changed', puts() === 1 && ja.reads === 1, [puts(), ja.reads]);
  plus(ja, 'sown-today'); await go(ja, 'change');
  check('it goes with each plan that is saved', puts() === 2 && (await first()).name === 'sown-today', puts());
  ja.told = ja.book = 'Bed 2'; await go(ja, 'poll');
  check('and when what is not in the plan has changed', puts() === 3 && (await first()).place === 'Bed 2', puts());
  await go(jb, 'poll'); await jb.tick();
  check('another device that opens that plan reads the orders before its first page', jb.reads === 1 && same(ids(jb.plan), ids(ja.plan)), jb.reads);
  let was = puts(); ja.book = null; plus(ja, 'the-book-is-down'); i = await go(ja, 'change');
  check('while the orders can\'t be read no page goes, the plan itself does, and it is said', puts() === was && i.status === 'in-step' && i.dayNote === 'The orders could not be read.' && ids(JSON.parse(await wj.text('plan'))).includes('the-book-is-down'), [puts() - was, i.status, i.dayNote]);
  ja.book = 'Bed 2'; i = await go(ja, 'poll');
  check('and it goes with the next look that can read them', puts() === was + 1 && i.dayNote === '' && (await first()).name === 'the-book-is-down', i.dayNote);
  // another device's page, of this very plan, came between while this one was on its way
  let refusals = 1;
  wj.fetch = async (url, init) => (String(url).endsWith('/farmday/record') && refusals-- > 0 ? new Response(JSON.stringify({ error: 'changed', plan: { etag: noteOf(ja).base } }), { status: 412, headers: { 'content-type': 'application/json' } }) : real(url, init));
  plus(ja, 'came-between'); i = await go(ja, 'change');
  check('a page that another one came between goes again at once, where the plan is still the one stored', (await first()).name === 'came-between' && i.status === 'in-step' && i.dayNote === '', [await first(), i.dayNote]);
  wj.fetch = async (url, init) => (String(url).endsWith('/farmday/record') ? new Response('{"error":"The page of jobs could not be kept."}', { status: 500, headers: { 'content-type': 'application/json' } }) : real(url, init));
  plus(ja, 'refused'); i = await go(ja, 'change');
  check('a page that is refused stops no saving, and is said', i.status === 'in-step' && i.dayNote === 'The page of jobs could not be kept.' && ids(JSON.parse(await wj.text('plan'))).includes('refused'), [i.status, i.dayNote]);
  wj.fetch = real; i = await go(ja, 'poll');
  check('and it goes at the next look', i.dayNote === '' && (await first()).name === 'refused', i.dayNote);
  let answer = null;
  wj.fetch = (url, init) => (String(url).endsWith('/farmday/record') ? new Promise(done => { answer = () => done(real(url, init)); }) : real(url, init));
  plus(ja, 'slow'); const sent = await Promise.race([ja.sync.run('change'), new Promise(done => setTimeout(done, 300, null))]);
  check('what waits for the plan to be saved does not wait for the page of jobs', sent !== null && sent.status === 'in-step', sent);
  wj.fetch = real;
  if (answer) answer();
  await go(ja, 'poll');
  let meanwhile = false;
  ja.while = async () => { ja.while = null; plus(ja, 'not-sent'); meanwhile = true; };
  was = puts(); ja.told = ja.book = 'Bed 3'; await go(ja, 'poll');
  check('no page goes that holds a change the cloud has not', meanwhile && puts() === was && (await first()).name === 'slow', puts() - was);
  await go(ja, 'change'); was = puts();
  const looked = wj.calls.length;
  ja.timers = []; ja.busy = true; plus(ja, 'then-a-tap'); await go(ja, 'change');
  check('nor one that nobody asked for while the page is in use', puts() === was, puts() - was);
  const pause = async () => { const due = ja.timers.filter(t => t.ms === Sync.timing.idle); ja.timers = ja.timers.filter(t => !due.includes(t)); due.forEach(t => t.fn()); await ja.sync.farmday.ended(); return due.length; };
  const once = await pause();
  ja.busy = false;
  check('it goes at the first pause, with no other look at the cloud', once === 1 && await pause() === 1 && await pause() === 0 && (await first()).name === 'then-a-tap' && !wj.calls.slice(looked).some(c => c.startsWith('GET /state')), [once, await first(), wj.calls.slice(looked)]);
  ja.while = async () => { ja.while = null; ja.busy = true; };
  ja.told = ja.book = 'Bed 4'; await go(ja, 'poll'); const tapped = puts();
  ja.busy = false; await pause();
  check('so does one whose pause ended while the orders were read', (await first()).place === 'Bed 4' && puts() === tapped + 1, puts() - tapped);
  // the pause can begin between two askings: a page never goes with orders that were not read for it, and none is left behind
  const idle = ja.host.idle; let askings = 0; const reads = ja.reads;
  ja.book = 'Bed 5'; plus(ja, 'as-the-pause-begins'); was = puts(); await ja.sync.run('change'); await ja.sync.farmday.ended(); askings = 0;
  const calm = puts() - was;
  ja.book = 'Bed 6'; plus(ja, 'and-again'); ja.timers = []; ja.host.idle = () => (askings += 1) > 1; await go(ja, 'change'); ja.host.idle = idle;
  while (await pause());
  check('a page whose pause begins as it is looked at goes once, with the orders read for it', calm === 1 && puts() === was + 2 && ja.reads === reads + 2 && (await first()).place === 'Bed 6' && (await first()).name === 'and-again', [calm, puts() - was, ja.reads - reads, await first()]);
  was = puts();
  const next = await ja.sync.farmday.turnOn();
  check('a new key takes the place of the one before, and a page goes with it', next.key !== got.key && puts() === was + 1, puts() - was);
  ja.held = true; const lost = (await go(ja, 'poll')).day; ja.held = false;
  check('a window that has lost the plan to another one no longer says whether it is on', lost === null && (await go(ja, 'poll')).day === true, lost);
  await ja.sync.farmday.turnOff(); was = puts(); plus(ja, 'after-it'); i = await go(ja, 'change');
  check('turned off, the page is gone, none is sent, and nothing of it is left noted', i.day === false && puts() === was && !wj.store.get('farmday/record') && !noteOf(ja).daySent, [i.day, puts() - was]);
  await go(jb, 'poll'); await jb.tick(); plus(jb, 'over-there'); i = await go(jb, 'change');
  check('nor by the other device', i.status === 'in-step' && i.day === false && puts() === was, [i.status, puts() - was]);
}
{ // the grower lets people in, gives a new link and takes them off, from the farm's page
  const { wj, ja, jb } = await pair('crewp', false, false), noted = b => JSON.stringify(noteOf(b));
  for (const b of [ja, jb]) {
    crewing(b);
    b.host.crew.ready = async () => {};
    b.host.crew.copies = () => ({ m: 1, key: 'none', texts: () => { const text = JSON.stringify({ ids: ids(b.plan) }); return { jobs: text, walk: text }; } });
    await b.sync.start(); await b.tick();
  }
  const opens = async ({ id, key }) => (await wj.fetch(URL_ + '/crew/my/copy', { headers: { authorization: `Bearer c1.${id}.${key}` } })).status;
  ja.busy = true;   // the sheet the name is typed on is open
  const maya = await ja.sync.crew.letIn('Maya', 'jobs');
  check('someone let in has a key, and the plan is there for their phone at once, with the page in use', !!maya.id && !!maya.key && (await opens(maya)) === 200 && ja.sync.info().crew === 1, [maya.id, ja.sync.info().crew]);
  const list = (await ja.sync.crew.list()).people;
  check('the list says who, and neither it nor this browser holds the key', list.length === 1 && list[0].name === 'Maya' && !JSON.stringify(list).includes(maya.key) && !noted(ja).includes(maya.key), list);
  const next = await ja.sync.crew.newKey(maya.id);
  check('a new link is another key, and the old one opens nothing', next.key !== maya.key && (await opens({ id: maya.id, key: next.key })) === 200 && (await opens(maya)) !== 200, next.id);
  await jb.sync.crew.takeOff(maya.id);
  check('taken off, their phone is refused and no copy stays in the cloud', (await opens({ id: maya.id, key: next.key })) !== 200 && !wj.store.get('crew/copy-jobs') && jb.sync.info().crew === 0, jb.sync.info().crew);
  const sam = await ja.sync.crew.letIn('Sam', 'jobs');   // this device has not heard that the copies went
  check('the next one let in, on a device that had sent the same plan before, has it too', (await opens(sam)) === 200, wj.calls.slice(-6));
}
{ // the grower comes back to the page while the crew's list is being read
  const { wj, ja, jb, sends, inCloud } = await withCrew('crewr', false), real = wj.fetch;
  const meanwhile = act => { wj.fetch = async (url, init) => { const got = await real(url, init); if (String(url).includes('/crew/log')) act(); return got; }; };
  await sends(); meanwhile(() => { ja.busy = true; });
  await ja.sync.run('poll');
  check('a page taken into use while the crew\'s list is read is left alone', ja.taken === 0 && !(await inCloud()).length, ja.taken);
  ja.busy = false; meanwhile(() => { if (!ids(ja.plan).includes('changed-meanwhile')) plus(ja, 'changed-meanwhile'); });
  await ja.sync.run('poll');
  check('a plan the grower changes while it is read is sent as their own change first, never as the crew\'s', ja.taken === 0 && !noteOf(ja).crewKey, [ja.taken, noteOf(ja).crewKey]);
  wj.fetch = real; ja.sync.touch(); const i = await ja.tick(); await jb.sync.run('poll');
  check('and then both are in the plan, here and there', i.status === 'in-step' && ids(ja.plan).includes('changed-meanwhile') && (await inCloud()).length === 1 && same(ja.plan, jb.plan), [i.status, await inCloud()]);
}
{ // what can't be taken yet, a service whose list was begun again, and one that can't be read
  const { wj, ja, sends } = await withCrew('crews', false), real = wj.fetch;
  await sends(); await sends(); ja.stopsAt = 1;
  await ja.sync.run('poll');
  const puts = putsOf(wj), taken = ja.taken;
  await ja.sync.run('poll'); await ja.sync.run('poll');
  check('a record that can\'t be taken yet is asked for at every look, and the plan is not sent again for it', ja.taken === taken + 2 && putsOf(wj) === puts, [ja.taken - taken, putsOf(wj) - puts]);
  delete ja.stopsAt;
  wj.fetch = async (url, init) => (String(url).includes('/crew/log') ? new Response('{"error":"The record could not be read."}', { status: 500, headers: { 'content-type': 'application/json' } }) : real(url, init));
  let i = await ja.sync.run('poll');
  check('a list that can\'t be read stops no sync: it is noted, and asked for again', i.status === 'in-step' && i.crewNote === 'The record could not be read.', [i.status, i.crewNote]);
  wj.fetch = real; i = await ja.sync.run('poll');
  check('and read at the next look', i.crewNote === '' && ja.host.crew.upTo() === 2, [i.crewNote, ja.host.crew.upTo()]);
  const joined = { ...ja.plan, lrfNext: { crew: { upTo: 2, undoFrom: 1, open: {} } } };
  ja.plan = joined; ja.sync.touch(); wj.calls.length = 0; await ja.tick(); await ja.sync.run('poll');
  const once = wj.calls.filter(c => c.includes('/crew/log')); await ja.sync.run('poll');
  check('after two devices were joined it is read again from where the one behind had come to, once', once.join() === 'GET /crew/log?since=1' && !('undoFrom' in ja.plan.lrfNext.crew) && wj.calls.filter(c => c.includes('/crew/log')).length === 1, [once, ja.plan.lrfNext.crew]);
  ja.plan = { ...ja.plan, lrfNext: { crew: { upTo: 90, open: {} } } }; ja.sync.touch(); wj.calls.length = 0; await ja.tick();
  check('a list that has not come as far as the plan has is read from its start', wj.calls.includes('GET /crew/log?since=0') && ja.host.crew.upTo() === 2, wj.calls.filter(c => c.includes('crew')));
}
{ // a device whose page takes no records (the build before this one) is not troubled by them
  const { ja, jb, sends } = await withCrew('crewo', false);
  delete jb.host.crew; jb.make(); await jb.sync.start(); await sends();
  let i = await jb.sync.run('poll');
  check('a page that takes no records looks as it did', i.status === 'in-step' && jb.taken === 0, i.status);
  await ja.sync.run('poll'); i = await jb.sync.run('poll');
  check('and opens the plan that has them', i.status === 'in-step' && same(ja.plan, jb.plan), i.status);
}

// ── a friend's farm on the same service, at an address with a path (/f/<name>) ──
{
  const wf = world();
  wf.env = { ...wf.env, SYNC_FARMS: JSON.stringify({ 'friend-farm': 'friend passphrase one' }) };
  const fr = browser(wf, 'friend', planOf(3, 'friend'));
  let joinErr = null;
  try { await fr.sync.connect(URL_ + '/f/friend-farm/', 'friend passphrase one', 'Friend'); } catch (e) { joinErr = e; }
  check('a device signs in at a friend\'s farm address with that farm\'s passphrase', !joinErr && fr.sync.info().configured, joinErr && joinErr.message);
  await fr.tick();
  fr.map = { bytes: new Uint8Array([7, 7, 7]), mime: 'image/jpeg' };
  const fi = await fr.change('friend-edit');
  await fr.sync.putSnap('s-friend-1', { name: 'Friend snap', savedAt: '2027-02-01T10:00:00.000Z', plantings: 4 }, '{"plan":"friend"}');
  const fs = await fr.sync.snaps();
  const ls = fr.sync.linkService();
  const offPath = wf.calls.filter(c => !/^[A-Z]+ \/f\/friend-farm\//.test(c));
  const asked = ['POST /f/friend-farm/login', 'GET /f/friend-farm/state', 'PUT /f/friend-farm/plan', 'PUT /f/friend-farm/file/map', 'GET /f/friend-farm/snaps'];
  check('a device set to a friend\'s farm address sends every request under that address, and its plan, photo and snapshot land in that farm only',
    fi.status === 'in-step' && offPath.length === 0 && asked.every(a => wf.calls.some(c => c.startsWith(a))) &&
    wf.store.has('farms/friend-farm/plan') && wf.store.has('farms/friend-farm/file/map') && wf.store.has('farms/friend-farm/snap/s-friend-1') &&
    !wf.store.has('plan') && !wf.store.has('guard') && fs.some(x => x.id === 's-friend-1'),
    { status: fi.status, offPath: offPath.slice(0, 4), keys: [...wf.store.keys()].filter(k => !k.startsWith('farms/friend-farm/')) });
  check('and it hands the reader that address and the farm\'s own token', !!ls && ls.base === URL_ + '/f/friend-farm' && /^v2\.friend-farm\./.test(ls.key), ls && { base: ls.base });
}

// ── a farm that saves itself: the service says so, and no device asks which plan to keep ──
{
  const FARM = '/f/friend-farm', PASS = 'friend passphrase one';
  /** Two devices of a farm at an address of its own, neither of which was set to anything. */
  async function own(tag, a = keeping, b = keeping) {
    const wj = world();
    wj.env = { ...wj.env, SYNC_FARMS: JSON.stringify({ 'friend-farm': PASS }) };
    wj.plan = async () => ids(JSON.parse(await wj.text('farms/friend-farm/plan')));
    const ja = joining(a(browser(wj, tag + '-laptop', planOf(3, tag)))), jb = joining(b(browser(wj, tag + '-phone')));
    await ja.sync.connect(URL_ + FARM, PASS, 'Laptop');
    await jb.sync.connect(URL_ + FARM, PASS, 'Phone');
    return { wj, ja, jb };
  }
  const both = ['laptop-1', 'phone-1'], has = (list, want) => want.every(x => list.includes(x));
  {
    const { wj, ja, jb } = await own('s1');
    check('a farm at an address of its own saves itself on every device that signs in, with nothing turned on', ja.sync.info().itself && jb.sync.info().itself && jb.sync.info().join === true && noteOf(jb).join === undefined, jb.sync.info());
    // the phone is out of reach while both change the plan, and the page is closed and opened again before the signal is back
    await ja.change('laptop-1');
    const real = wj.fetch;
    wj.down = true;
    let i = await jb.change('phone-1');
    const again = joining(browser(wj, 's1-phone', jb.plan));
    again.saved = jb.saved;
    again.env.kept = jb.env.kept;
    again.make();
    const cold = await again.sync.start();
    check('with no signal a change waits, and a page opened then still knows that the farm saves itself', i.status === 'waiting' && cold.status === 'waiting' && cold.itself === true, [i.status, cold.status, cold.itself]);
    wj.down = false;
    // the signal goes again halfway: the joined plan is open here, and its send does not land
    wj.fetch = async (url, init = {}) => { if ((init.method || 'GET') === 'PUT' && String(url).endsWith('/plan')) { wj.fetch = real; throw new TypeError('Failed to fetch'); } return real(url, init); };
    i = await again.sync.run('retry');
    check('the signal lost again as the joined plan is sent: it waits, with both changes here', i.status === 'waiting' && has(ids(again.plan), both), i.status);
    i = await again.sync.run('retry');
    await ja.sync.run('poll');
    check('back in signal both devices hold both changes, each once, with nobody asked', i.status === 'in-step' && [await wj.plan(), ids(ja.plan), ids(again.plan)].every(x => has(x, both) && x.length === new Set(x).size) && again.sync.info().status === 'in-step' && ja.sync.info().status === 'in-step', [i.status, await wj.plan(), ids(ja.plan)]);
    check('before its first join a device keeps its plan by name, and not before the next one', again.firsts === 1 && (await ja.change('laptop-2'), await again.change('phone-2'), again.joins === 2 && again.firsts === 1), [again.firsts, again.joins]);
  }
  { // a whole plan loaded on the other device
    const { wj, ja, jb } = await own('s2');
    await ja.sync.run('poll');
    ja.plan = planOf(4, 'restored'); ja.loads++; ja.openedAt = 'later'; ja.sync.touch(); await ja.tick();
    plus(jb, 'phone-1'); jb.sync.touch();
    const i = await jb.tick();
    check('two plans that can\'t be joined: the cloud\'s is open and this device\'s was kept whole first, with nobody asked', i.status === 'in-step' && ids(jb.plan).includes('restored-3') && !ids(jb.plan).includes('phone-1') && jb.asides.length === 1 && ids(jb.asides[0]).includes('phone-1') && jb.joins === 0, [i.status, ids(jb.plan), jb.asides.length]);
    check('and the page is told which version it is, and whose plan is open', jb.told.length === 1 && jb.told[0].name === 's2-phone, not joined' && jb.told[0].from === 'Laptop', jb.told);
    check('nothing of this device\'s is sent over the cloud\'s', !(await wj.plan()).includes('phone-1'));
    await ja.change('laptop-1'); await jb.change('phone-2');
    check('and from there on the two join again', jb.sync.info().status === 'in-step' && has(await wj.plan(), ['laptop-1', 'phone-2']) && jb.asides.length === 1, jb.sync.info().status);
  }
  { // no plan kept to join from, and a join that fails one of its tests
    const { ja, jb } = await own('s3', keeping, b => b);
    await ja.change('laptop-1');
    let i = await jb.change('phone-1');
    check('no copy of the plan the two started from: this device\'s is set aside and the cloud\'s opened', i.status === 'in-step' && ids(jb.plan).includes('laptop-1') && jb.asides.length === 1, [i.status, jb.asides.length]);
    const { ja: a2, jb: b2 } = await own('s4');
    await a2.change('laptop-1'); b2.refuses = true;
    i = await b2.change('phone-1');
    check('a joined plan that fails a test is not taken: this device\'s is set aside and the cloud\'s opened', i.status === 'in-step' && b2.asides.length === 1 && ids(b2.plan).includes('laptop-1') && !ids(b2.plan).includes('phone-1'), [i.status, b2.asides.length]);
  }
  { // what may work at the next try replaces nothing
    const { wj, ja, jb } = await own('s5');
    await ja.change('laptop-1'); jb.cantNow = true;
    let i = await jb.change('phone-1');
    check('a join that could not be made this time replaces nothing and sets nothing aside', i.status === 'conflict' && jb.asides.length === 0 && ids(jb.plan).includes('phone-1') && !ids(jb.plan).includes('laptop-1'), [i.status, jb.asides.length]);
    jb.cantNow = false; i = await jb.sync.run('poll');
    check('and is made at the next look', i.status === 'in-step' && has(await wj.plan(), both), i.status);
    // a database that did not answer may still hold the plan to join from
    const { ja: a2, jb: b2 } = await own('s6');
    await a2.change('laptop-1'); plus(b2, 'phone-1'); b2.keptHangs = true;
    const turn = setInterval(() => { for (const t of b2.timers.filter(x => x.ms === Sync.timing.kept)) t.fn(); }, 1);
    i = await b2.sync.run('poll'); clearInterval(turn);
    check('a database that does not answer is not taken for one that holds no plan to join from', i.status === 'conflict' && b2.asides.length === 0 && ids(b2.plan).includes('phone-1'), [i.status, b2.asides.length]);
  }
  { // this device's plan could not be kept, or changed as it was kept
    const { wj, ja, jb } = await own('s7');
    ja.plan = planOf(4, 'restored'); ja.loads++; ja.sync.touch(); await ja.tick();
    jb.asideFails = true;
    let i = await jb.change('phone-1');
    check('a plan that can\'t be kept as a version is never replaced: the page asks, and says so', i.status === 'conflict' && ids(jb.plan).includes('phone-1') && jb.told.length === 0 && /could not be kept/.test(i.joinNote), [i.status, i.joinNote]);
    jb.asideFails = false; jb.duringAside = () => { jb.duringAside = null; plus(jb, 'phone-2'); };
    i = await jb.sync.run('poll');
    check('a change made while the plan was being kept is not lost: the version kept last has it', i.status === 'joining' && ids(jb.plan).includes('phone-2') && (i = await jb.tick()).status === 'in-step' && ids(jb.asides[jb.asides.length - 1]).includes('phone-2') && ids(jb.plan).includes('restored-3'), [i.status, jb.asides.length]);
    ja.plan = planOf(5, 'again'); ja.loads++; ja.sync.touch(); await ja.tick();
    plus(jb, 'phone-3'); jb.busy = true;
    i = await jb.sync.run('poll');
    check('while the page is in use nothing is set aside or opened', i.status === 'joining' && ids(jb.plan).includes('phone-3') && jb.asides.length === 2, [i.status, jb.asides.length]);
    jb.busy = false; jb.openOk = false;
    i = await jb.tick();
    const tries = jb.opened.length;
    await jb.sync.run('poll');
    check('a cloud\'s plan that won\'t open leaves this device\'s open, and is not tried again by itself', i.status === 'conflict' && ids(jb.plan).includes('phone-3') && jb.opened.length === tries && !(await wj.plan()).includes('phone-3'), [i.status, jb.opened.length - tries]);
  }
  { // a whole plan loaded here with no signal, and the page closed and opened before it is back
    for (const [tag, open] of [['s9', b => b.sync.start()], ['s10', b => b.sync.connect(URL_ + FARM, PASS, 'Phone')]]) {
      const { wj, ja, jb } = await own(tag), older = jb.plan;
      await ja.change('laptop-1'); await jb.sync.run('poll');
      wj.down = true;
      jb.plan = older; jb.loads++; jb.openedAt = 'later'; jb.sync.touch(); await jb.tick();
      const again = joining(browser(wj, tag + '-phone', jb.plan));
      Object.assign(again, { saved: jb.saved, openedAt: jb.openedAt }); again.env.kept = jb.env.kept; again.make();
      if (tag === 's9') await open(again);
      await ja.sync.run('poll'); wj.down = false;
      await ja.change('laptop-2');
      const i = tag === 's9' ? await again.sync.run('retry') : await open(again);
      check(`a whole plan loaded here is still known for one when the page has been ${tag === 's9' ? 'closed and opened' : 'signed in again'}: what it lacks is not taken out of the farm`, i.status === 'in-step' && has(await wj.plan(), ['laptop-1', 'laptop-2']) && has(ids(ja.plan), ['laptop-1', 'laptop-2']) && again.asides.length === 1 && !ids(again.asides[0]).includes('laptop-1') && again.joins === 0, [i.status, await wj.plan(), again.asides.length]);
      await again.change('phone-1'); await ja.sync.run('poll');
      check('and from there on that device joins again', (await ja.change('laptop-3'), await again.change('phone-2'), has(await wj.plan(), ['phone-1', 'phone-2', 'laptop-3']) && again.asides.length === 1), await wj.plan());
    }
  }
  { // the farm photo changed on both devices
    const { wj, ja, jb } = await own('s11'), photo = n => ({ bytes: new Uint8Array([n, n, n]), mime: 'image/jpeg' }), first = b => b.map && b.map.bytes[0], there = () => wj.store.get('farms/friend-farm/file/map').bytes[0];
    ja.map = photo(1); await ja.sync.run('poll'); await jb.sync.run('poll');
    const shared = [first(ja), first(jb), there()];
    for (const edit of [false, true]) {
      ja.map = photo(edit ? 4 : 2); await ja.change('laptop-' + edit);
      jb.map = photo(edit ? 5 : 3); if (edit) plus(jb, 'phone-' + edit);
      const i = await jb.sync.run('poll');
      await ja.sync.run('poll');
      check(`a farm photo changed on both devices${edit ? ', with the plan changed on both' : ''}: the plans are joined, neither photo is written over, and it is said`, same(shared, [1, 1, 1]) && i.status === 'in-step' && ids(jb.plan).includes('laptop-' + edit) && there() === first(ja) && first(ja) === (edit ? 4 : 2) && first(jb) === (edit ? 5 : 3) && /two devices/.test(i.photoNote), [i.status, first(ja), first(jb), there(), i.photoNote]);
      const looks = wj.calls.length; await jb.sync.run('poll');
      check('and a look later nothing of it has moved', first(jb) === (edit ? 5 : 3) && there() === (edit ? 4 : 2) && !wj.calls.slice(looks).some(c => c.startsWith('PUT') || c.includes('/file/')), wj.calls.slice(looks));
      jb.map = photo(6 + edit); const j = await jb.sync.run('poll'); await ja.sync.run('poll');
      check('a photo added again on one of them is the one chosen: it goes to the other', there() === 6 + edit && first(ja) === 6 + edit && !j.photoNote, [there(), first(ja), j.photoNote]);
    }
  }
  { // the farm photo here and in the cloud are one and the same, though neither device's note says so
    const photo = (n, at) => ({ bytes: new Uint8Array([n, n, n]), mime: 'image/jpeg', ...(at ? { at } : {}) }), first = b => b.map && b.map.bytes[0];
    const { wj, ja, jb } = await own('s14'), there = () => wj.store.get('farms/friend-farm/file/map').bytes[0], puts = from => wj.calls.slice(from).filter(c => c === 'PUT ' + FARM + '/file/map' || c === 'PUT /file/map').length;
    ja.map = photo(1); await ja.sync.run('poll'); await jb.sync.run('poll');
    const before = noteOf(jb);
    jb.map = photo(2); await jb.sync.run('poll');
    const lost = joining(browser(wj, 's14-again', jb.plan));
    Object.assign(lost, { map: photo(2), saved: JSON.stringify({ ...noteOf(jb), mapEtag: before.mapEtag, mapKey: before.mapKey, extrasKey: null }) }); lost.env.kept = jb.env.kept; lost.make(); await lost.sync.start();
    const i = await lost.sync.run('poll');
    check('a farm photo sent from here whose answer was lost is not taken for one changed on two devices', there() === 2 && !i.photoNote && !noteOf(lost).mapApart && noteOf(lost).mapKey === noteOf(jb).mapKey, [there(), i.photoNote]);
    await ja.sync.run('poll'); ja.map = photo(3); await ja.sync.run('poll'); await lost.sync.run('poll');
    check('and the next photo another device adds still reaches it', first(lost) === 3 && there() === 3, [first(lost), there()]);

    ja.map = photo(4, '2027-05-01T10:00:00Z'); await ja.sync.run('poll');
    lost.map = photo(5, '2027-05-01T10:00:00Z'); const apart = await lost.sync.run('poll');
    lost.map = photo(5, '2027-05-01T11:00:00Z'); const chosen = await lost.sync.run('poll'); await ja.sync.run('poll');
    check('the same photo added again on a device is the one chosen, and goes to the other', /two devices/.test(apart.photoNote) && !chosen.photoNote && there() === 5 && first(ja) === 5, [apart.photoNote, chosen.photoNote, there(), first(ja)]);

    ja.map = photo(6); await ja.sync.run('poll'); lost.map = photo(7); const again = await lost.sync.run('poll');
    ja.map = photo(7); await ja.sync.run('poll'); const n = wj.calls.length, met = await lost.sync.run('poll');
    check('and one device given the photo the other holds settles it on both, with nothing sent', /two devices/.test(again.photoNote) && !met.photoNote && there() === 7 && puts(n) === 0, [again.photoNote, met.photoNote, there(), puts(n)]);

    ja.map = photo(9); await ja.sync.run('poll'); lost.map = photo(10); await lost.sync.run('poll');
    lost.map = photo(7, '2027-05-02T10:00:00Z'); const old = await lost.sync.run('poll'); await ja.sync.run('poll');
    check('the photo both had before, put back on one of them, is the one chosen too', !old.photoNote && there() === 7 && first(lost) === 7 && first(ja) === 7, [old.photoNote, there(), first(lost), first(ja)]);

    ja.map = photo(11); await ja.sync.run('poll'); lost.map = photo(12); const two = await lost.sync.run('poll');
    ja.map = photo(7, '2027-05-03T10:00:00Z'); await ja.sync.run('poll'); const back = await lost.sync.run('poll'); await ja.sync.run('poll');
    check('the photo both had before, put back on the other device, is not written over by the one here: the two still differ, and it is said', /two devices/.test(two.photoNote) && /two devices/.test(back.photoNote) && there() === 7 && first(ja) === 7 && first(lost) === 12, [two.photoNote, back.photoNote, there(), first(ja), first(lost)]);
    lost.map = photo(12, '2027-05-03T11:00:00Z'); const picked = await lost.sync.run('poll'); await ja.sync.run('poll');
    check('and the one here, added again, is the one chosen', !picked.photoNote && there() === 12 && first(ja) === 12, [picked.photoNote, there(), first(ja)]);

    ja.map = photo(13); await ja.sync.run('poll'); lost.map = photo(14); await lost.sync.run('poll');
    ja.map = photo(15); await ja.sync.run('poll'); lost.map = photo(12, '2027-05-04T10:00:00Z');
    const met2 = await lost.sync.run('poll'); await lost.sync.run('poll'); const n2 = wj.calls.length, still = await lost.sync.run('poll');
    check('the photo both had before, put back here just as the other device sent another, stays here, and it is said', /two devices/.test(met2.photoNote) && /two devices/.test(still.photoNote) && first(lost) === 12 && there() === 15 && !wj.calls.slice(n2).some(c => c.startsWith('PUT') || c.includes('/file/')), [met2.photoNote, still.photoNote, first(lost), there(), wj.calls.slice(n2)]);
    lost.map = photo(12, '2027-05-04T11:00:00Z'); await lost.sync.run('poll'); await ja.sync.run('poll');
    check('added again it goes to the other', there() === 12 && first(ja) === 12, [there(), first(ja)]);

    lost.map = null; ja.map = photo(8); await ja.sync.run('poll'); await lost.sync.run('poll'); await lost.sync.run('poll');
    check('a device that has lost its farm photo takes the cloud\'s', first(lost) === 8, first(lost));
  }
  { // a whole plan loaded and sent, and the page closed right after, before another look
    const { wj, ja, jb } = await own('s16');
    await ja.sync.run('poll');
    ja.plan = planOf(4, 'restored'); ja.loads++; ja.openedAt = 'later'; await ja.sync.run('change');
    const again = joining(browser(wj, 's16-again', ja.plan));
    Object.assign(again, { saved: ja.saved, openedAt: ja.openedAt }); again.env.kept = ja.env.kept; again.make();
    await jb.sync.run('poll'); await jb.change('phone-1');
    plus(again, 'laptop-1'); await again.sync.start();
    check('a loaded plan that was sent is the farm\'s own from then on, and a change made after it is joined', has(await wj.plan(), ['restored-3', 'phone-1', 'laptop-1']) && again.asides.length === 0 && again.joins === 1, [await wj.plan(), again.asides.length, again.joins]);
  }
  { // the very plan the farm holds, loaded again here
    const { wj, ja, jb } = await own('s15');
    jb.loads++; jb.openedAt = 'loaded again'; await jb.sync.run('poll');
    await ja.change('laptop-1'); await jb.change('phone-1');
    check('the same plan loaded again changes nothing: the next change here is joined, and nothing is set aside', has(await wj.plan(), ['laptop-1', 'phone-1']) && jb.asides.length === 0 && jb.joins === 1, [await wj.plan(), jb.asides.length, jb.joins]);
  }
  { // a newer plan that can't be taken in yet, and a change made here meanwhile
    const { wj, ja, jb } = await own('s12');
    ja.plan = planOf(4, 'restored'); ja.loads++; ja.sync.touch(); await ja.tick();
    jb.busy = true; await jb.sync.run('poll');
    const was = Date.now; Date.now = () => was() + Sync.timing.offer + 1000;
    await jb.sync.run('poll'); await jb.sync.run('poll');
    const offered = jb.sync.info().status;
    plus(jb, 'phone-1'); jb.sync.touch();
    const asked = jb.sync.info().status;
    Date.now = was; jb.busy = false;
    const i = await jb.tick();
    check('a change made while a newer plan waits asks nothing: the two are looked at again', offered === 'newer' && asked !== 'conflict' && i.status === 'in-step' && ids(jb.asides[0]).includes('phone-1'), [offered, asked, i.status]);
  }
  { // what differed is told before the wait for the browser's database
    const { ja, jb } = await own('s13');
    await ja.change('laptop-1'); plus(jb, 'phone-1');
    let toldFirst = null; const put = jb.env.kept.put; jb.env.kept.put = r => { if (toldFirst === null) toldFirst = jb.took.length; return put(r); };
    await jb.sync.run('poll');
    check('what was taken in is told before anything waits for the browser\'s database', toldFirst === 1, toldFirst);
  }
  { // a change this device can't keep: it reaches the farm, and the page is closed. What the device opens with then is the plan from before it
    const refusing = async tag => { const { wj, ja, jb } = await own(tag); stored(jb); await jb.sync.start(); jb.full = true; return { wj, ja, jb }; };
    {
      const { wj, jb } = await refusing('s17');
      await jb.edit('phone-1');
      const sent = await wj.plan(), again = reopened(jb), older = ids(again.plan), i = await again.sync.start();
      check('a change the device can\'t keep reaches the farm, and opened again the device opens the farm\'s plan with nothing asked, said or set aside', sent.includes('phone-1') && !older.includes('phone-1') && i.status === 'in-step' && ids(again.plan).includes('phone-1') && (await wj.plan()).includes('phone-1') && !again.said.length && !again.asides.length && again.opened[0].older === true, [i.status, ids(again.plan), again.said, again.asides.length]);
    }
    {
      const { wj, jb } = await refusing('s18');
      await jb.edit('phone-1');
      const again = reopened(jb);
      wj.down = true; await again.sync.start(); await again.edit('phone-2'); wj.down = false;
      const i = await again.sync.run('retry'), farm = await wj.plan();
      check('changed again before the farm is reached, neither change is lost', i.status === 'in-step' && farm.includes('phone-1') && (farm.includes('phone-2') || (again.asides.length === 1 && ids(again.asides[0]).includes('phone-2'))), [i.status, farm, again.asides.length]);
    }
    {
      const { wj, jb } = await refusing('s19'), real = wj.fetch;
      wj.fetch = async (url, init = {}) => { const res = await real(url, init); if ((init.method || 'GET') === 'PUT' && String(url).endsWith('/plan')) throw new TypeError('Failed to fetch'); return res; };
      await jb.edit('phone-1'); wj.fetch = real;
      const again = reopened(jb), i = await again.sync.start(), farm = await wj.plan();
      check('and so it is where the answer to that send was lost: the older plan is not sent over it', i.status === 'in-step' && farm.includes('phone-1') && ids(again.plan).includes('phone-1'), [i.status, farm, ids(again.plan)]);
    }
    for (const kept of [true, false]) { // a picking is still being stored as the next one is sent, the answer is lost, and the page closes
      const { wj, jb } = await own('s26' + kept);
      stored(jb); await jb.sync.start();
      jb.late = true; await jb.edit('picked-tomatoes', false); const first = jb.plan;
      await jb.edit('picked-peppers', false); loseAnswer(wj); await jb.sync.run('change');
      jb.disk = { plan: first, n: jb.disk.n + 1 };
      if (!kept) jb.keptRec = null;
      const again = reopened(jb), i = await again.sync.start(), farm = await wj.plan();
      check(`a picking sent while the one before it was still being stored stays in the account when the answer is lost and the page closed${kept ? '' : ', with no plan to join from: what the device had is kept as a version'}`,
        !ids(first).includes('picked-peppers') && i.status === 'in-step' && has(farm, ['picked-tomatoes', 'picked-peppers']) && has(ids(again.plan), ['picked-tomatoes', 'picked-peppers']) && (kept ? again.joins === 1 && again.asides.length === 0 : again.asides.length === 1 && same(again.asides[0], first)), [i.status, farm, again.joins, again.asides.length]);
    }
    {
      const { wj, jb } = await refusing('s27');
      loseAnswer(wj); await jb.edit('picked-tomatoes', false); await jb.sync.run('change');
      const away = reopened(jb);
      wj.down = true; await away.sync.start(); await away.edit('tray-sown', false); const again = reopened(away); wj.down = false;
      const i = await again.sync.start(), farm = await wj.plan();
      check('a tray sown with no signal on the plan from before a lost send, and the page closed once more: the account ends with the picking and the tray', i.status === 'in-step' && has(farm, ['picked-tomatoes', 'tray-sown']) && has(ids(again.plan), ['picked-tomatoes', 'tray-sown']), [i.status, farm]);
    }
    /** `during` happens on the device while its plan is on its way: after the farm has it, before the device hears so. */
    const asSent = (wj, during) => { const real = wj.fetch; wj.fetch = async (url, init = {}) => { const res = await real(url, init); if ((init.method || 'GET') === 'PUT' && String(url).endsWith('/plan')) { wj.fetch = real; await during(); } return res; }; };
    const safe = async (b, wj, id) => (await wj.plan()).includes(id) || b.asides.some(p => ids(p).includes(id));
    {
      const { wj, jb } = await own('s21');
      stored(jb); await jb.sync.start();
      jb.late = true; await jb.edit('phone-1', false);
      asSent(wj, async () => { jb.save(); await jb.edit('phone-2', false); jb.save(); await jb.edit('phone-3', false); });
      await jb.sync.run('poll');
      const again = reopened(jb), held = ids(again.plan), i = await again.sync.start();
      check('a change stored while an earlier one was on its way is not lost when the page ends before the farm has it', held.includes('phone-2') && !(held.includes('phone-3')) && i.status === 'in-step' && await safe(again, wj, 'phone-2') && ids(again.plan).includes('phone-1'), [i.status, held, await wj.plan(), again.asides.length]);
    }
    {
      const { wj } = await own('s22'), jb = stored(joining(keeping(browser(wj, 's22-new'))), { plan: null, n: 0 }), open = jb.host.open;
      jb.host.open = async (...args) => { const got = await open(...args); jb.save(); await jb.edit('phone-2', false); jb.late = true; await jb.edit('phone-3', false); return got; };
      await jb.sync.connect(URL_ + FARM, PASS, 'New');
      const again = reopened(jb), held = ids(again.plan), i = await again.sync.start();
      check('nor is one stored while the photos of a plan that has just opened were being kept', held.includes('phone-2') && !held.includes('phone-3') && i.status === 'in-step' && await safe(again, wj, 'phone-2') && ids(again.plan).includes('s22-0'), [i.status, held, await wj.plan(), again.asides.length]);
    }
    {
      const { wj, jb } = await refusing('s23');
      await jb.edit('phone-1');
      const note = JSON.parse(jb.saved); delete note.made; jb.saved = JSON.stringify(note);
      const again = reopened(jb), older = again.plan, i = await again.sync.start();
      check('a note that does not say which count the plan sent was made at: the plan here is kept as a version before the farm\'s opens', i.status === 'in-step' && (await wj.plan()).includes('phone-1') && ids(again.plan).includes('phone-1') && again.asides.length === 1 && same(again.asides[0], older), [i.status, ids(again.plan), again.asides.length]);
    }
    {
      const { wj, jb } = await own('s20'), real = wj.fetch;
      wj.fetch = async () => new Response('{}', { status: 503 });
      const first = (await jb.change('phone-1')).failedAt, again = reopened(stored(jb)), later = (await again.sync.start()).failedAt;
      wj.fetch = real;
      check('since when the service has not answered is still known when the page is opened again, and forgotten once it does', !!first && later === first && (await again.sync.run('retry')).failedAt === null, [first, later, again.sync.info().failedAt]);
    }
  }
  { // with no signal the service has not failed, and with no room here it has answered
    const { wj, jb } = await own('s24'), real = wj.fetch, on = Object.getOwnPropertyDescriptor(globalThis, 'navigator'), signal = ok => Object.defineProperty(globalThis, 'navigator', { value: { onLine: ok }, configurable: true });
    wj.fetch = async () => { throw new TypeError('Failed to fetch'); };
    signal(true); const failed = (await jb.sync.run('poll')).failedAt;
    signal(false); const away = (await jb.sync.run('poll')).failedAt;
    signal(true); const since = Date.now(), again = (await jb.sync.run('poll')).failedAt;
    if (on) Object.defineProperty(globalThis, 'navigator', on); else delete globalThis.navigator;
    wj.fetch = real;
    check('time with no signal is not counted as the service not answering: the count starts again after it', !!failed && away === null && Date.parse(again) >= since, [failed, away, again]);
  }
  {
    const { wj, ja, jb } = await own('s25');
    await ja.change('laptop-1'); plus(jb, 'phone-1'); jb.saveFails = true;
    const i = await jb.sync.run('poll'), real = wj.fetch;
    wj.fetch = async () => { throw new TypeError('Failed to fetch'); };
    const away = await jb.sync.run('poll');
    wj.fetch = real; jb.saveFails = false;
    const done = await jb.sync.run('retry');
    check('a joined plan this device has no room for is told apart from a service that does not answer, until it is taken in', i.status === 'error' && i.unfit && i.failedAt === null && away.status === 'waiting' && !away.unfit && done.status === 'in-step' && !done.unfit && has(await wj.plan(), both), [i.status, i.unfit, i.failedAt, away.status, away.unfit, done.status, done.unfit]);
  }
  { // a device that signs in with a plan of its own
    const { wj } = await own('s8'), stranger = joining(keeping(browser(wj, 's8-other', planOf(2, 'own'))));
    const i = await stranger.sync.connect(URL_ + FARM, PASS, 'Other');
    check('a device that signs in with another plan of its own is still asked', i.status === 'conflict' && i.first === true && stranger.asides.length === 0 && ids(stranger.plan).includes('own-0'), i.status);
  }
  { // the farm at the root, by its one setting
    const { wj, ja, jb } = await pair('s9', false, false);
    check('the farm at the root does not save itself until its setting says so', !ja.sync.info().itself && ja.sync.info().join === false);
    wj.env.OWN_FARM_SAVES_ITSELF = '1';
    await ja.change('laptop-1'); await jb.change('phone-1'); await ja.sync.run('poll');
    check('set to "1", its devices join by themselves from their next look', jb.sync.info().itself && [ids(ja.plan), ids(jb.plan)].every(x => has(x, both)), [ids(ja.plan), ids(jb.plan)]);
    wj.env.OWN_FARM_SAVES_ITSELF = '0';
    await ja.change('laptop-2');
    const i = await jb.change('phone-2');
    check('and set back to "0", they ask again', i.status === 'conflict' && !i.itself && jb.asides.length === 0, i.status);
  }
}

// ── invite links (#403): an existing local plan is never sent silently to an empty invited slot ──
{
  check('nothing in the cloud and an invite from a browser with a plan: do nothing', Sync.decide({ base: null, cloud: null, dirty: true, sample: false, invite: true }) === 'nothing');
  const wi = world(), local = browser(wi, 'owner', planOf(5, 'private'));
  local.map = { bytes: new Uint8Array([1, 2, 3, 4]), mime: 'image/jpeg' };
  const i1 = await local.sync.connect(URL_, KEY, '', { invite: true });
  check('connecting via invite with a local plan to an empty slot stays empty and sends nothing', i1.status === 'empty' && i1.holdFirst === true && !wi.store.has('plan') && !wi.store.has('file/map'), i1);
  const i2 = await local.change('private-edit');
  await local.sync.run('poll');
  check('subsequent local edits and polls still send nothing to that empty invited slot', i2.status === 'empty' && !wi.store.has('plan') && !wi.store.has('file/map'), i2.status);
  // survives a reload (localStorage persists holdFirst)
  const reloaded = browser(wi, 'owner', local.plan);
  reloaded.saved = local.saved;
  reloaded.make();
  const i3 = await reloaded.sync.start();
  check('after a page reload, the local plan is still held from the empty invited slot', i3.status === 'empty' && i3.holdFirst === true && !wi.store.has('plan'), i3);
  const i4 = await reloaded.sync.byCode.enter(URL_, { farm: '', token: JSON.parse(reloaded.saved).token }, '');
  check('signing in again to that same farm still sends nothing of it', i4.status === 'empty' && i4.holdFirst === true && !wi.store.has('plan'), i4);
  // explicit keepMine sends the plan and clears holdFirst
  const sent = await reloaded.sync.keepMine();
  check('explicit keepMine sends the plan to the empty invited slot and clears holdFirst', sent === true && reloaded.sync.info().status === 'in-step' && reloaded.sync.info().holdFirst === false && wi.store.has('plan'), reloaded.sync.info());
  // fresh browser (sample mode) joining an empty slot via invite still syncs once it creates a new plan
  const ws = world(), fresh = browser(ws, 'fresh');
  const f1 = await fresh.sync.connect(URL_, KEY, '', { invite: true });
  check('a fresh sample browser joining an empty slot via invite does not set holdFirst', f1.status === 'empty' && f1.holdFirst === false && !ws.store.has('plan'), f1);
  fresh.plan = planOf(2, 'started');
  fresh.loads++;
  fresh.sync.touch();
  const f2 = await fresh.tick();
  check('and a new plan started there syncs normally', f2.status === 'in-step' && ws.store.has('plan'), f2.status);
}

// ── Scout's AI is offered only by the service that said so, to its owner ──
{
  const wr = world(), r = browser(wr, 'scout', planOf(2, 'scout'));
  await r.sync.connect(URL_, KEY, '');
  check('no AI is offered when the service does not say it has one', r.sync.riverEnabled() === false);
  wr.env.RIVER_AI = {}; await r.sync.run('poll');
  check('the AI is offered once the owner\'s service says it has one', r.sync.riverEnabled() === true);
  // moving to a service that signs the device in and then cannot be read
  const other = 'https://other.example', first = wr.fetch;
  wr.fetch = async (url, init) => { if (String(url) === other + '/state') throw new TypeError('Failed to fetch'); return first(String(url).replace(other, URL_), init); };
  await r.sync.connect(other, KEY, '').catch(() => {});
  check('the old service\'s AI is not carried to a new one', r.sync.linkService()?.base === other && r.sync.riverEnabled() === false, [r.sync.linkService(), r.sync.riverEnabled()]);
  wr.fetch = first;
  // a look at the old service is still on its way when the device moves to the new one: its answer says nothing about the new one
  await r.sync.connect(URL_, KEY, '');
  let let_go; const held = new Promise(go => { let_go = go; });
  wr.fetch = async (url, init) => {
    if (String(url) === URL_ + '/state') { const got = await first(url, init); await held; return got; }
    if (String(url) === other + '/state') throw new TypeError('Failed to fetch');
    return first(String(url).replace(other, URL_), init);
  };
  const late = r.sync.run('poll'), moved = r.sync.connect(other, KEY, '').catch(() => {});
  await new Promise(go => setTimeout(go, 5)); let_go(); await Promise.all([late, moved]);
  check('an old service\'s late answer does not offer its AI under the new address', r.sync.linkService()?.base === other && r.sync.riverEnabled() === false, [r.sync.linkService()?.base, r.sync.riverEnabled()]);
  wr.fetch = first;
  await r.sync.connect(URL_, KEY, '');
  const back = r.sync.riverEnabled(); r.sync.disconnect();
  check('leaving takes the AI away with the sign-in', back === true && r.sync.riverEnabled() === false);
  const FRIEND = 'a long friend farm passphrase';
  wr.env.SYNC_FARMS = JSON.stringify({ meadow: FRIEND });
  const f = browser(wr, 'friend', planOf(2, 'friend')), at = await f.sync.connect(URL_ + '/f/meadow', FRIEND, '');
  check('a friend\'s farm on the same service is never offered the AI', at.status !== 'off' && f.sync.configured() && f.sync.riverEnabled() === false, [at.status, f.sync.riverEnabled()]);
}

// ── a new device signs in with a mailed code ──
{
  const wm = world(), mail = Object.assign([], { key: 'mail key' }), putBack = fakeMail(mail), old = browser(wm, 'laptop', planOf(3, 'laptop'));
  await old.sync.connect(URL_, KEY, 'Laptop');
  check('a service with no mail says so, and the planner keeps to the passphrase', await old.sync.byCode.open(URL_) === false);
  Object.assign(wm.env, { SIGNIN_OPEN: '1', SIGNIN_FROM: 'code@farm.example', RESEND_KEY: mail.key });
  await old.sync.people.add('grower@farm.example');
  const phone = browser(wm, 'phone'), by = phone.sync.byCode, open = await by.open(URL_), { ticket } = await by.send(URL_, 'grower@farm.example'), code = mail.at(-1).text.match(/\d{3} \d{3}/)[0].replace(' ', '');
  const wrong = await by.check(URL_, ticket, code === '111111' ? '222222' : '111111').catch(error => error);
  check('a wrong code is told as one, and signs in nothing', open && wrong.kind === 'code' && /4 more tries/.test(wrong.message) && !phone.sync.configured(), [open, wrong.kind, wrong.message]);
  const { farms } = await by.check(URL_, ticket, code), got = await by.enter(URL_, farms[0], 'Phone');
  check('the right one opens the farm\'s plan on the new device', got.status === 'in-step' && phone.plan && phone.plan.plantings.length === 3, [got.status, phone.plan]);
  await phone.change('from the phone'); await old.sync.run('poll');
  check('and it works as a device signed in with the passphrase does', JSON.stringify(old.plan) === JSON.stringify(phone.plan) && old.sync.info().status === 'in-step', old.sync.info().status);
  check('neither the code nor the address is kept on it', !phone.saved.includes(code) && !phone.saved.includes('@'), phone.saved);
  const phoneId = (await phone.sync.devices.look()).devices.find(d => d.here).id;
  await old.sync.devices.out(phoneId); await phone.change('typed after it was shut out');
  check('a phone signed out from the laptop is told so, sends nothing more and keeps what was typed on it', phone.sync.info().status === 'signin' && /signed out/.test(phone.sync.info().error) && !(await wm.text('plan')).includes('typed after') && JSON.stringify(phone.plan).includes('typed after'), [phone.sync.info().status, phone.sync.info().error]);
  const second = [];
  for (const held of [false, true]) {
    phone.held = held;
    second.push((await by.enter(URL_, { farm: 'meadow', token: 'any' }, 'Phone').catch(error => error)).kind);
  }
  phone.held = false;
  check('another farm is not opened over the one it still holds, in a second window either', second.join() === 'other,other' && phone.sync.info().url === URL_, second);
  const leaver = browser(wm, 'leaver');
  await leaver.sync.connect(URL_, KEY, 'Leaver');
  const { out } = leaver.sync.devices;
  let pressed = null;
  leaver.sync.devices.out = async id => {   // a look is under way as the sign-out ends, and "Open the cloud's plan" is pressed behind it
    const said = await out(id);
    leaver.sync.run('look');
    pressed = new Promise(done => setTimeout(done)).then(() => leaver.sync.openCloud());
    return said;
  };
  await leaver.sync.signOut();
  await pressed;
  check('a device that signed itself out is closed, whatever was pressed meanwhile', leaver.sync.info().out === true && leaver.sync.info().status === 'signin' && !leaver.sync.configured(), leaver.sync.info());
  const spent = await by.check(URL_, ticket, code).catch(error => error);
  check('a code used once says to send a new one', spent.kind === 'old' && /Send a new one/.test(spent.message), spent.message);
  const ways = await by.ways(URL_), refused = await phone.sync.byPasskey.check(URL_, { id: 'x', client: 'x', auth: 'x', signature: 'x' }, 'Phone').catch(error => error), noGoogle = await phone.sync.byGoogle.ask(URL_).catch(error => error);
  check('the page is told which ways in there are, and a passkey that opens nothing says what to do', ways.open && !ways.google && ['passkey', 'missing', 'server'].includes(refused.kind) && noGoogle instanceof Error, [ways, refused.kind, refused.message]);
  const { invite } = await old.sync.people.invite('Ana', 'farm', 'Little River Farm'), ana = browser(wm, 'ana'), whose = await ana.sync.joining.look(URL_, invite.id, invite.key);
  const joined = await ana.sync.joining.use(URL_, invite.id, invite.key, 'Ana phone'), inside = await ana.sync.byCode.enter(URL_, joined.farms[0], 'Ana phone'), herself = await ana.sync.me.look(), used = await ana.sync.joining.use(URL_, invite.id, invite.key).catch(error => error);
  check('one press on an invitation opens the farm’s plan on a new phone, and the next press is told to ask for a new one', whose.name === 'Ana' && whose.farm === 'Little River Farm' && !!inside && herself.name === 'Ana' && !herself.owner && used.kind === 'invite', [whose, inside, herself, used.kind]);
  await old.sync.growers.add('new@grower.example');
  const starter = browser(wm, 'starter'), t3 = (await starter.sync.byCode.send(URL_, 'new@grower.example')).ticket, pass = await starter.sync.byCode.check(URL_, t3, mail.at(-1).text.match(/\d{3} \d{3}/)[0].replace(' ', ''));
  const [own] = await starter.sync.startFarm(URL_, pass.start, 'Gro', '2027-01', 'Laptop');
  await starter.sync.byCode.enter(URL_, own, 'Laptop');
  check('a farm just started is empty, its grower’s own, and at an address of its own', starter.sync.info().status === 'empty' && (await starter.sync.me.look()).owner, starter.sync.info().status);
  const mine = browser(wm, 'other', planOf(5, 'other')), t2 = (await mine.sync.byCode.send(URL_, 'grower@farm.example')).ticket;
  const held = await mine.sync.byCode.enter(URL_, (await mine.sync.byCode.check(URL_, t2, mail.at(-1).text.match(/\d{3} \d{3}/)[0].replace(' ', ''))).farms[0], 'Other');
  check('a device that holds a plan of its own is asked which to keep, and nothing is replaced', held.status === 'conflict' && mine.plan.plantings.length === 5 && old.plan.plantings.length === 4, held.status);
  putBack();
}
// ── the plan's water records, kept season after season by the service (its database here is SQLite with Cloudflare's limits) ──
{
  const Water = require(path.join(DIR, 'waterfeed.js')), DAY = '2026-07-08T13:00:00.000Z';
  const ZONE = { id: 'z1', gardenId: 'g1', name: 'Lower Field', beds: ['b1', 'b2'], rate: 2 }, TANK = { id: 't1', gardenId: 'g1', name: 'Field tank', beds: ['b1'], recipeId: 'r1' };
  const typed = (id, at = DAY, elapsed = 45) => Water.run(ZONE, { id, at, entered: at, elapsed, status: 'Completed', source: 'Typed' });
  const soilDay = { id: '["day","gw","soil1","2026-07-08"]', gardenId: 'g1', gateway: 'gw', channel: 'soil1', date: '2026-07-08', timeZone: 'America/New_York', summary: { soilmoisture: [31, 44, 38, 1783540800] } };
  const bookOf = b => (b.plan.lrfNext || {}).waterFeed || {};
  const write = (b, book) => { b.plan = { ...b.plan, lrfNext: { ...b.plan.lrfNext, waterFeed: book } }; };
  const add = (b, table, row) => write(b, Water.put(bookOf(b), table, row));
  const fields = async tag => {
    const at = await pair(tag, true, true), d1 = fakeD1();
    at.wj.env.HISTORY = d1.db;
    for (const b of [at.ja, at.jb]) b.host.waterings = () => Water.historyRows(bookOf(b));
    return { ...at, d1, rows: () => d1.allRows('water_records'), row: id => d1.allRows('water_records').find(r => r.id === id) };
  };
  const go = async (b, why = 'change') => { await b.sync.run(why); await b.sync.historyEnded(); return b.sync.info(); };
  const sends = wx => wx.calls.filter(c => c.startsWith('PUT /history/records')).length;

  const { wj, ja, jb, d1, rows, row } = await fields('water');
  // July 8 in a field with no signal: 45 minutes typed, a 50 gallon fill and a soil meter's day
  wj.down = true;
  write(jb, { products: { p1: { id: 'p1', name: '15-5-15', bag: 25, n: 15, p: 5, k: 15 } }, recipes: { r1: { id: 'r1', name: 'Field', gallons: 50, items: { p1: 25 } } } });
  add(jb, 'reports', typed('w1'));
  add(jb, 'reports', Water.refill(bookOf(jb), TANK, { id: 'f1', job: 'fill', at: DAY, entered: DAY, gallons: 50 }));
  add(jb, 'reports', { ...typed('s1'), kind: 'spread' });
  add(jb, 'soilDays', soilDay);
  let i = await go(jb);
  check('with no signal nothing of the day is kept yet, and the plan has it', i.status === 'waiting' && rows().length === 0 && Object.keys(bookOf(jb).reports).length === 3, [i.status, rows().length]);
  wj.down = false; i = await go(jb, 'online');
  check('back in signal, the typed watering, the tank fill and the meter\'s day are kept once each, and a spreading is not', i.status === 'in-step' && i.historyNote === '' && same(rows().map(r => r.kind).sort(), ['refill', 'run', 'soil-day']), [i, rows().map(r => r.kind)]);
  const kept = JSON.parse(row('w1').body);
  check('the watering is kept whole, with its beds and its rate', kept.r.beds.length === 2 && kept.r.rate === 2 && same(Object.entries(kept.r).sort(), Object.entries(bookOf(jb).reports.w1).sort()), kept);
  let was = sends(wj); await go(ja, 'poll');
  check('nothing is sent twice, by this device or by another that opens the plan', sends(wj) === was && rows().length === 3, sends(wj) - was);
  was = wj.calls.length; await go(jb, 'poll'); await go(ja, 'poll');
  check('and while the plan is unchanged the service is not even asked', !wj.calls.slice(was).some(c => c.includes('/history/')), wj.calls.slice(was));

  // taken back on the other device the next morning
  write(ja, { ...bookOf(ja), voids: { w1: true }, cancelled: { [typed('w1').job]: true } }); await go(ja);
  check('a watering taken back stays in the database, marked, and is no second record', rows().length === 3 && row('w1').taken_back === 1 && same(JSON.parse(row('w1').body).m, { cancelled: [typed('w1').job], takenBack: true, voided: true }), row('w1'));
  // the phone takes that in and puts the watering back before its own copy of the news was ever sent
  await jb.sync.run('poll');
  write(jb, { ...bookOf(jb), voids: {}, cancelled: {} }); await go(jb);
  check('put back, it counts again', row('w1').taken_back === 0 && same(JSON.parse(row('w1').body).m, {}), row('w1'));
  add(jb, 'reports', typed('w1', DAY, 50)); await go(jb);
  check('a corrected watering takes the place of the one before', rows().length === 3 && JSON.parse(row('w1').body).r.elapsed === 50, row('w1'));
  add(jb, 'reports', typed('w1', '2026-06-30T13:00:00.000Z', 50)); await go(jb);
  check('so does one corrected to another month', rows().length === 3 && row('w1').month === '2026-06' && row('w1').left_at === null, row('w1'));

  // both phones record with no signal, and are joined later
  wj.down = true; add(ja, 'reports', typed('w-laptop', '2026-07-09T13:00:00.000Z')); add(jb, 'reports', typed('w-phone', '2026-07-09T21:00:00.000Z')); await go(ja); await go(jb);
  wj.down = false; await go(ja, 'online'); await go(jb, 'online'); await jb.tick(); await jb.sync.historyEnded();
  check('waterings recorded on two devices with no signal are both kept', !!row('w-laptop') && !!row('w-phone') && rows().length === 5, rows().map(r => r.id));

  // a send held up while another device corrects the plan
  const stale = jb.sync.info().cloud.etag;
  await go(ja, 'poll'); add(ja, 'reports', typed('w-laptop', '2026-07-09T13:00:00.000Z', 10)); await go(ja);
  const old = JSON.stringify({ records: [Water.historyRows({ reports: { x: typed('w-laptop', '2026-07-09T13:00:00.000Z', 45) } })[0].text] });
  const late = await wj.fetch(URL_ + '/history/records', { method: 'PUT', body: old, headers: { authorization: 'Bearer ' + noteOf(ja).token, 'x-lrf-base': stale } });
  check('a device whose plan is behind can\'t put a watering back as it was', late.status === 412 && JSON.parse(row('w-laptop').body).r.elapsed === 10, [late.status, row('w-laptop')]);

  // an earlier version is opened, which never held the last watering
  await go(jb, 'poll');
  const reports = { ...bookOf(jb).reports }; delete reports['w-phone'];
  write(jb, { ...bookOf(jb), reports }); await go(jb);
  check('a watering the plan no longer holds is marked as left, and never deleted', rows().length === 5 && !!row('w-phone').left_at && !row('w-laptop').left_at, row('w-phone'));
  add(jb, 'reports', typed('w-phone', '2026-07-09T21:00:00.000Z')); await go(jb);
  check('back in the plan, it is there again', rows().length === 5 && row('w-phone').left_at === null, row('w-phone'));

  // one clock's run added on both devices: the laptop took its own back, and on the phone it joined a typed watering of the same time
  const RUN = '2026-07-14T13:00:00.000Z', clock = id => ({ ...typed(id, RUN), job: 'clock-run' });
  write(jb, { ...bookOf(jb), reports: { ...bookOf(jb).reports, w7: typed('w7', '2026-07-14T13:02:00.000Z'), 'hw:laptop': clock('hw:laptop'), 'hw:phone': clock('hw:phone') }, voids: { 'hw:laptop': true }, cancelled: { 'clock-run': true } });
  await go(jb);
  const counts = Water.groups(bookOf(jb), 'run').flatMap(g => g.reports.map(r => r.id)).filter(id => row(id).at.startsWith('2026-07-14')).sort();
  check('a clock\'s run that joined a typed watering is marked as Water counts it', same(counts, ['hw:phone', 'w7']) && row('hw:phone').taken_back === 0 && row('w7').taken_back === 0 && row('hw:laptop').taken_back === 1, [counts, row('hw:phone').taken_back, row('hw:laptop').taken_back]);

  // the database fails, or has no table yet: the plan is saved as ever, and what was missed goes later
  let shown = ''; jb.sync.on(now => { shown = now.historyNote; });
  for (const mode of ['fail', 'full', 'returnFailure']) {
    d1.setMode(mode); add(jb, 'reports', typed('w-' + mode, '2026-07-10T13:00:00.000Z')); i = await go(jb);
    const saved = (await wj.text('plan')).includes('"w-' + mode + '"');
    d1.setMode('ok'); const missed = !row('w-' + mode), told = !!shown; const later = await go(jb, 'poll');
    check(`a database that answers "${mode}" stops no saving, and the watering goes at the next look`, i.status === 'in-step' && saved && missed && !!i.historyNote && !!row('w-' + mode) && later.historyNote === '' && told && shown === '', [i.status, saved, missed, i.historyNote, later.historyNote, told, shown]);
  }
  wj.env.HISTORY = fakeD1({ migrate: 1 }).db; add(jb, 'reports', typed('w-table', '2026-07-11T13:00:00.000Z')); i = await go(jb);
  check('nor does a database whose table is not there yet', i.status === 'in-step' && (await wj.text('plan')).includes('"w-table"') && !!i.historyNote, i);
  delete wj.env.HISTORY; await go(jb, 'poll'); was = wj.calls.length; add(jb, 'reports', typed('w-none', '2026-07-12T13:00:00.000Z')); i = await go(jb);
  check('a service with no database is not asked', i.status === 'in-step' && !wj.calls.slice(was).some(c => c.includes('/history/')) && (await wj.text('plan')).includes('"w-none"'), i);

  // a season of it, and next December
  wj.env.HISTORY = d1.db; const season = {};
  for (let n = 0; n < 1450; n++) { const at = new Date(Date.UTC(2026, 3, 1) + n * 3 * 3600000).toISOString(); season['s-' + n] = typed('s-' + n, at, 8); }
  write(jb, { ...bookOf(jb), reports: { ...bookOf(jb).reports, ...season } }); i = await go(jb); i = await go(jb, 'poll');
  const all = Water.historyRows(bookOf(jb)), have = new Map(rows().filter(r => !r.left_at).map(r => [r.id, r.body]));
  check('a season of 1,450 waterings is kept in one go, record for record what the plan holds', i.historyNote === '' && have.size === all.length && all.length > 1450 && all.every(r => have.get(r.id) === r.text), [i.historyNote, have.size, all.length]);
  const read = async q => { const r = await wj.fetch(URL_ + '/history/records?' + q, { method: 'GET', headers: { authorization: 'Bearer ' + noteOf(jb).token } }); return { status: r.status, ...(await r.json()) }; };
  const day = await read('from=2026-07-08&to=2026-07-08');
  check('asking for July 8 gives that day\'s records, the meter\'s with them', same([...new Set(day.records.map(r => r.kind))].sort(), ['refill', 'run', 'soil-day']) && day.records.every(r => (r.record.at || r.record.date).startsWith('2026-07-08')) && !day.after, day.records?.length);
  const first = await read('from=2026-01-01&to=2026-12-31'), rest = await read('from=2026-01-01&to=2026-12-31&after=' + first.after);
  check('a long stretch comes in pages with nothing left out', first.records.length === 1000 && new Set([...first.records, ...rest.records].map(r => r.record.id)).size === all.length, [first.records.length, rest.records.length]);

  // another farm on the same service
  const FRIEND = 'a long friend farm passphrase'; wj.env.SYNC_FARMS = JSON.stringify({ meadow: FRIEND });
  const f = browser(wj, 'friend', planOf(2, 'friend')); f.host.waterings = () => Water.historyRows(bookOf(f)); add(f, 'reports', typed('w1', DAY, 5));
  await f.sync.connect(URL_ + '/f/meadow', FRIEND, ''); await f.sync.historyEnded();
  const friend = d1.allRows('water_records').filter(r => r.farm === 'farms/meadow/');
  const seen = await (await wj.fetch(URL_ + '/f/meadow/history/records?from=2026-01-01&to=2026-12-31', { method: 'GET', headers: { authorization: 'Bearer ' + noteOf(f).token } })).json();
  check('a friend\'s farm keeps and reads its own records alone', friend.length === 1 && seen.records.length === 1 && seen.records[0].record.elapsed === 5 && JSON.parse(rows().find(r => r.farm === '' && r.id === 'w1').body).r.elapsed === 50, [friend.length, seen.records?.length]);
  const mine = await read('from=2026-07-08&to=2026-07-08');
  check('and the farm at the root reads none of the friend\'s', mine.records.length === day.records.length, [mine.records.length, day.records.length]);
  const bare = await wj.fetch(URL_ + '/history/book', { method: 'GET' });
  check('no record is told to anyone who is not signed in', bare.status === 401 || bare.status === 403, bare.status);
  const odd = await wj.fetch(URL_ + '/history/records', { method: 'PUT', body: JSON.stringify({ records: ['{', JSON.stringify({ kind: 'spread', r: { id: 'q', kind: 'spread' }, m: {} })] }), headers: { authorization: 'Bearer ' + noteOf(jb).token, 'x-lrf-base': jb.sync.info().cloud.etag } });
  check('what is no water record is refused and writes nothing', (await odd.json()).refused === 2 && !row('q'), odd.status);
}

// ── leaving ──
a.sync.disconnect();
check('and after disconnecting the reader gets nothing', a.sync.linkService() === null);
check('disconnecting forgets the address and the sign-in here, and leaves the cloud alone', a.saved === null && a.sync.info().status === 'off' && w.store.has('plan'));
info = await a.change('after-leaving'); check('and nothing more is sent', info.status === 'off' && !(await w.text('plan')).includes('after-leaving'));


// The plan sync service, exercised in Node against a stand-in bucket (tools/fake_r2.mjs).
import worker from '../worker/lrf-plan-sync.js';
import { fakeBucket } from './fake_r2.mjs';
import { fakeMail } from './fake_mail.mjs';
import { fakeGoogle } from './fake_google.mjs';

const KEY = 'correct horse battery', SITE = 'https://loftyendeavors.github.io', SECOND = 'https://planner.farmerjosh.com', base = 'https://sync.example/';
// The report is printed as the process ends, whatever happens on the way: a line that throws is one failed line, not a silent stop.
process.on('exit', () => { console.log(results.join('\n')); console.log(results.filter(x => x.startsWith('ok')).length + ' of ' + results.length + ' passed'); });
process.on('uncaughtException', error => { results.push('FAIL the test ran to its end ' + JSON.stringify(String(error && error.stack || error).slice(0, 300))); process.exitCode = 1; process.exit(); });
const results = [], check = (name, ok, detail) => { results.push((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(detail))); if (!ok) process.exitCode = 1; };
let clock = Date.UTC(2026, 10, 12, 14, 0, 0);
Date.now = () => clock;
const later = seconds => { clock += seconds * 1000; };

const make = options => { const f = fakeBucket(options); return { ...f, env: { PLAN: f.bucket, SYNC_KEY: KEY } }; };
const metaHeader = meta => encodeURIComponent(JSON.stringify(meta));
function ask(w, path, { method = 'GET', token, origin = SITE, body, headers = {}, e } = {}) {
  const h = { ...(origin ? { origin } : {}), ...(token ? { authorization: 'Bearer ' + token } : {}), ...headers };
  return worker.fetch(new Request(base + path, { method, headers: h, body }), e || w.env);
}
const login = async (w, key = KEY) => { const r = await ask(w, 'login', { method: 'POST', body: JSON.stringify({ key }) }); return { status: r.status, ...(await r.json()) }; };
const putPlan = (w, token, text, baseEtag, meta = {}, extra = {}) => ask(w, 'plan', { method: 'PUT', token, body: text, headers: { 'x-lrf-base': baseEtag, 'x-lrf-meta': metaHeader({ savedAt: new Date(clock).toISOString(), device: 'd-one', plantings: 625, ...meta }), ...extra } });

// ── set-up and who is answered ──
let w = make();
let r = await ask(w, '', { origin: '' }); let text = await r.text();
check('says it is running, the bucket is bound and a passphrase is set', r.status === 200 && /PLAN: yes/.test(text) && /SYNC_KEY: yes/.test(text), text);
r = await ask(w, '', { origin: '', e: {} }); text = await r.text();
check('says so when neither is set', /PLAN: NO/.test(text) && /SYNC_KEY: NO/.test(text));
check('never shows the passphrase', !text.includes(KEY) && !(await (await ask(w, '', { origin: '' })).text()).includes(KEY));
r = await ask(w, 'state', { e: { SYNC_KEY: KEY } }); check('does nothing until a bucket is bound', r.status === 503);
r = await ask(w, 'state', { e: { PLAN: w.bucket } }); check('does nothing until a passphrase is set', r.status === 503);
r = await ask(w, 'state', { origin: 'https://someone-else.example' }); check('refuses another website', r.status === 403);
r = await ask(w, 'login', { method: 'POST', origin: SECOND, body: JSON.stringify({ key: KEY }), headers: { 'content-type': 'application/json' } }); check('a device signs in from the planner\'s second address too', r.status === 200 && r.headers.get('access-control-allow-origin') === SECOND, r.status);
for (const origin of [SECOND.replace('https', 'http'), SECOND + '.example', 'https://farmerjosh.com']) { r = await ask(w, 'state', { origin }); check(`refuses ${origin}`, r.status === 403); }
r = await ask(w, 'state', { origin: '' }); check('refuses a request that names no website', r.status === 403);
r = await ask(w, 'plan', { method: 'OPTIONS' }); check('answers the browser\'s preflight', r.status === 204 && /x-lrf-base/.test(r.headers.get('access-control-allow-headers')) && /PUT/.test(r.headers.get('access-control-allow-methods')) && r.headers.get('access-control-allow-origin') === SITE);
r = await ask(w, 'state'); check('refuses a request with no token', r.status === 401 && (await r.json()).error === 'signin');
r = await ask(w, 'state', { token: KEY }); check('the passphrase itself is not a token', r.status === 401);

// ── signing in ──
let me = await login(w);
check('the right passphrase gives a token', me.status === 200 && /^v1\.\d+\./.test(me.token) && me.exp > clock / 1000 + 170 * 86400, me);
check('the token does not contain the passphrase', !me.token.includes(KEY) && !me.token.includes(btoa(KEY)));
r = await ask(w, 'state', { token: me.token }); let state = await r.json();
check('a token opens the service; nothing is stored yet', r.status === 200 && state.plan === null && state.files.map === null, state);
r = await ask(w, 'state', { token: me.token.slice(0, -3) + 'abc' }); check('a token that has been altered is refused', r.status === 401);
r = await ask(w, 'state', { token: me.token.replace(/\.(\d+)\./, (m, e) => `.${+e + 86400}.`) }); check('a token with its date moved is refused', r.status === 401);
r = await ask(w, 'state', { token: me.token, e: { PLAN: w.bucket, SYNC_KEY: KEY + '!' } }); check('changing the passphrase ends every token', r.status === 401);
r = await ask(w, 'state', { token: me.token, origin: 'http://127.0.0.1:8123' }); check('a local copy of the planner is answered, with a token', r.status === 200);
r = await ask(w, 'login', { method: 'GET' }); check('signing in is by POST only', r.status === 405);
{ const f = make(); r = await ask(f, 'login', { method: 'POST', body: 'not json' }); check('a sign-in with no passphrase is refused, and is not counted as a try', r.status === 400 && !f.store.has('guard')); }

// ── the plan: stored only over the plan the sender last saw ──
r = await ask(w, 'plan', { token: me.token }); check('no plan yet', r.status === 404);
r = await putPlan(w, me.token, 'PLAN ONE', 'none'); let one = await r.json();
check('the first plan is stored', r.status === 200 && one.plan.etag && one.plan.meta.plantings === 625 && one.plan.meta.device === 'd-one', one);
r = await ask(w, 'plan', { token: me.token }); text = await r.text();
check('and comes back as sent, with its stamp and note', r.status === 200 && text === 'PLAN ONE' && r.headers.get('x-lrf-etag') === one.plan.etag && JSON.parse(decodeURIComponent(r.headers.get('x-lrf-meta'))).plantings === 625);
r = await putPlan(w, me.token, 'PLAN FROM A STRANGER', 'none'); let no = await r.json();
check('a "first" plan does not land on a plan already there', r.status === 412 && no.error === 'changed' && no.plan.etag === one.plan.etag && (await (await ask(w, 'plan', { token: me.token })).text()) === 'PLAN ONE', no);
r = await putPlan(w, me.token, 'PLAN TWO', one.plan.etag); let two = await r.json();
check('a plan that names the one it replaces is stored', r.status === 200 && two.plan.etag !== one.plan.etag);
r = await putPlan(w, me.token, 'PLAN FROM THE OTHER COMPUTER', one.plan.etag, { device: 'd-two' }); no = await r.json();
check('a second device cannot write over a plan it has not seen', r.status === 412 && no.plan.etag === two.plan.etag && no.plan.meta.device === 'd-one' && (await (await ask(w, 'plan', { token: me.token })).text()) === 'PLAN TWO', no);
r = await ask(w, 'plan', { method: 'PUT', token: me.token, body: 'X', headers: { 'x-lrf-meta': metaHeader({ savedAt: '2026-11-12T10:00:00Z' }) } }); check('a plan that does not say what it replaces is refused', r.status === 400);
r = await ask(w, 'plan', { method: 'PUT', token: me.token, body: 'X', headers: { 'x-lrf-base': two.plan.etag, 'x-lrf-meta': '%7Bnot json' } }); check('a plan with an unreadable note is refused', r.status === 400);
r = await ask(w, 'plan', { method: 'PUT', token: me.token, body: '', headers: { 'x-lrf-base': two.plan.etag, 'x-lrf-meta': metaHeader({ savedAt: '2026-11-12T10:00:00Z' }) } }); check('an empty plan is refused', r.status === 413 && (await (await ask(w, 'plan', { token: me.token })).text()) === 'PLAN TWO');
r = await ask(w, 'plan', { method: 'PUT', token: me.token, body: new Uint8Array(8 * 1024 * 1024 + 1), headers: { 'x-lrf-base': two.plan.etag, 'x-lrf-meta': metaHeader({ savedAt: '2026-11-12T10:00:00Z' }) } }); check('a plan over 8 MB is refused', r.status === 413);
r = await putPlan(w, null, 'PLAN FROM NOBODY', two.plan.etag); check('nothing is stored without a token', r.status === 401 && (await (await ask(w, 'plan', { token: me.token })).text()) === 'PLAN TWO');
{ // two writers at the same moment, both naming the same plan, both having looked before either writes: one lands, the other is told
  const head = w.bucket.head;
  w.bucket.head = async key => { const found = await head(key); await new Promise(resolve => setTimeout(resolve, 25)); return found; };
  const [a, b] = await Promise.all([putPlan(w, me.token, 'RACE A', two.plan.etag), putPlan(w, me.token, 'RACE B', two.plan.etag)]);
  w.bucket.head = head;
  const held = await (await ask(w, 'plan', { token: me.token })).text();
  check('of two writes at once over the same plan, exactly one lands', [a.status, b.status].sort().join() === '200,412' && held === (a.status === 200 ? 'RACE A' : 'RACE B'), [a.status, b.status, held]);
}
state = await (await ask(w, 'state', { token: me.token })).json();
const bin = new Uint8Array(70000).map((_, i) => (i * 31) % 256);
r = await putPlan(w, me.token, bin, state.plan.etag, { enc: 'gzip' }); const three = await r.json();
r = await ask(w, 'plan', { token: me.token }); const back = new Uint8Array(await r.arrayBuffer());
check('bytes come back exactly (a packed plan is not text)', back.length === bin.length && back.every((v, i) => v === bin[i]) && JSON.parse(decodeURIComponent(r.headers.get('x-lrf-meta'))).enc === 'gzip');

// ── nothing is lost by a write ──
check('no daily copy while the day has not changed', ![...w.store.keys()].some(k => k.startsWith('day/')));
later(86400);
r = await putPlan(w, me.token, 'NEXT DAY', three.plan.etag); let four = await r.json();
const dayCopy = () => (w.store.get('day/2026-11-12') || { bytes: new Uint8Array(0) }).bytes;
check('the first save of a new day keeps the plan as it was left the day before', r.status === 200 && w.store.has('day/2026-11-12') && dayCopy().length === bin.length && dayCopy().every((v, i) => v === bin[i]));
r = await putPlan(w, me.token, 'NEXT DAY, LATER', four.plan.etag); four = await r.json();
check('later saves that day leave the daily copy alone', dayCopy().length === bin.length && [...w.store.keys()].filter(k => k.startsWith('day/')).length === 1);
r = await putPlan(w, me.token, 'MINE, KEPT ON PURPOSE', four.plan.etag, { device: 'd-two' }, { 'x-lrf-replace': '1' }); let five = await r.json();
const autos = [...w.store.keys()].filter(k => k.startsWith('snap/auto-'));
check('a plan replaced on purpose is kept as a snapshot first', r.status === 200 && autos.length === 1 && w.store.has(autos[0]) && new TextDecoder().decode(w.store.get(autos[0]).bytes) === 'NEXT DAY, LATER' && JSON.parse(w.store.get(autos[0]).customMetadata.m).auto === true, autos.length);
r = await putPlan(w, me.token, 'FORCED BLIND', four.plan.etag, {}, { 'x-lrf-replace': '1' });
check('"replace" still has to name the plan it replaces', r.status === 412 && (await (await ask(w, 'plan', { token: me.token })).text()) === 'MINE, KEPT ON PURPOSE');
for (let i = 0; i < 33; i++) { later(86400); r = await putPlan(w, me.token, 'DAY ' + i, five.plan.etag); five = await r.json(); }
const days = [...w.store.keys()].filter(k => k.startsWith('day/')).sort();
check('thirty daily copies are kept, the newest ones', days.length === 30 && days[29] === 'day/2026-12-15' && !days.includes('day/2026-11-12'), [days.length, days[0], days[29]]);
for (let i = 0; i < 23; i++) { later(60); r = await putPlan(w, me.token, 'REPLACED ' + i, five.plan.etag, {}, { 'x-lrf-replace': '1' }); five = await r.json(); }
check('twenty of the automatic snapshots are kept', [...w.store.keys()].filter(k => k.startsWith('snap/auto-')).length === 20);

// ── photos ──
r = await ask(w, 'file/map', { method: 'PUT', token: me.token, body: new Uint8Array([255, 216, 255, 1, 2, 3]), headers: { 'x-lrf-type': 'image/jpeg' } }); const mapPut = await r.json();
r = await ask(w, 'file/map', { token: me.token });
check('the farm photo is stored and comes back with its type', mapPut.ok && r.status === 200 && r.headers.get('x-lrf-type') === 'image/jpeg' && new Uint8Array(await r.arrayBuffer())[1] === 216 && r.headers.get('x-lrf-etag') === mapPut.etag);
r = await ask(w, 'file/thumbs', { method: 'PUT', token: me.token, body: '{"a":"data:image/jpeg;base64,xx"}' });
state = await (await ask(w, 'state', { token: me.token })).json();
check('the state names both photo files', r.status === 200 && state.files.map.etag === mapPut.etag && state.files.thumbs.size === 33, state.files);
r = await ask(w, 'file/passwords', { method: 'PUT', token: me.token, body: 'x' }); check('no other file name is accepted', r.status === 404);
r = await ask(w, 'file/..%2Fplan', { token: me.token }); check('nor a path out of the folder', r.status === 404);

// ── snapshots ──
r = await ask(w, 'snap/s-abc123', { method: 'PUT', token: me.token, body: 'SNAPSHOT ONE', headers: { 'x-lrf-meta': metaHeader({ name: 'Before releasing pins — “été”', savedAt: '2026-11-12T10:00:00Z', plantings: 625 }) } });
check('a named snapshot is stored', r.status === 200);
r = await ask(w, 'snap/s-noname', { method: 'PUT', token: me.token, body: 'X', headers: { 'x-lrf-meta': metaHeader({ savedAt: '2026-11-12T10:00:00Z' }) } }); check('a snapshot needs a name', r.status === 400);
r = await ask(w, 'snap/auto-mine', { method: 'PUT', token: me.token, body: 'X', headers: { 'x-lrf-meta': metaHeader({ name: 'x' }) } }); check('the service\'s own snapshots cannot be written from outside', r.status === 404);
r = await ask(w, 'snaps', { token: me.token }); const listed = (await r.json()).snaps;
const mine = listed.find(s => s.id === 's-abc123');
check('the list names every snapshot and daily copy, with its note', listed.filter(s => s.kind === 'day').length === 30 && listed.filter(s => s.kind === 'snap').length === 21 && mine && mine.meta.name === 'Before releasing pins — “été”' && mine.meta.plantings === 625 && mine.size === 12, [listed.length, mine]);
r = await ask(w, 'snap/s-abc123', { token: me.token }); check('a snapshot comes back as sent', (await r.text()) === 'SNAPSHOT ONE');
r = await ask(w, 'day/2026-12-15', { token: me.token }); check('a daily copy can be fetched', r.status === 200);
r = await ask(w, 'snap/s-abc123', { method: 'DELETE', token: me.token }); r = await ask(w, 'snap/s-abc123', { token: me.token }); check('a snapshot can be deleted', r.status === 404);
r = await ask(w, 'snap/a.b%2Fplan', { token: me.token }); const odd = await ask(w, 'snap/plan/x', { token: me.token }); check('a snapshot id is letters, digits and dashes only', r.status === 404 && odd.status === 404);
r = await ask(w, 'guard', { token: me.token }); check('the count of wrong passphrases cannot be read from outside', r.status === 404);
{ // the list is read in pages
  const p = make({ pageSize: 7 }), t = (await login(p)).token;
  for (let i = 0; i < 25; i++) await ask(p, 'snap/s-' + String(i).padStart(4, '0'), { method: 'PUT', token: t, body: 'S', headers: { 'x-lrf-meta': metaHeader({ name: 'n' + i }) } });
  check('a long list of snapshots is read to the end', (await (await ask(p, 'snaps', { token: t })).json()).snaps.length === 25);
}

// ── wrong passphrases are counted ──
for (const wildcard of [true, false, 'throws']) {
  const tag = wildcard === true ? '' : wildcard === 'throws' ? ' (bucket that refuses "only if absent")' : ' (bucket that ignores "only if absent")';
  clock = Date.UTC(2027, 0, 5, 9, 0, 0);
  const g = make({ wildcard });
  const tries = [];
  for (let i = 0; i < 5; i++) tries.push(await login(g, 'guess ' + i));
  check('five wrong passphrases are each told they are wrong' + tag, tries.every(t => t.status === 401 && t.error === 'wrong') && tries[0].left === 4 && tries[4].left === 0, tries);
  let t = await login(g, 'guess 6');
  check('the sixth is locked out, not told' + tag, t.status === 429 && t.error === 'locked' && t.wait === 900, t);
  t = await login(g);
  check('while locked, the right passphrase is refused too (so a guess learns nothing)' + tag, t.status === 429, t);
  later(899); t = await login(g); check('still locked a second before the quarter hour' + tag, t.status === 429);
  later(2); t = await login(g); check('after the quarter hour the right passphrase works' + tag, t.status === 200 && !!t.token, t);
  for (let i = 0; i < 5; i++) await login(g, 'again ' + i);
  t = await login(g, 'again 6'); check('a right passphrase clears the count: the next lock is a quarter hour again' + tag, t.status === 429 && t.wait === 900, t);
  later(901);
  for (let i = 0; i < 5; i++) await login(g, 'third ' + i);
  t = await login(g, 'third 6'); check('without one, the second lock is half an hour' + tag, t.status === 429 && t.wait === 1800, t);
  later(1801); for (let i = 0; i < 6; i++) t = await login(g, 'fourth ' + i);
  check('and the third an hour' + tag, t.status === 429 && t.wait === 3600, t);
  let longest = 0;
  for (let round = 0; round < 8; round++) { later(longest + 3601); for (let i = 0; i < 6; i++) t = await login(g, 'more ' + round + i); longest = Math.max(longest, t.wait); later(t.wait); }
  check('locks grow to a day and no longer' + tag, longest === 86400, longest);
  later(86400 * 2 + 5); for (let i = 0; i < 6; i++) t = await login(g, 'later ' + i);
  check('after a quiet day the count starts over' + tag, t.status === 429 && t.wait === 900, t);
  // a burst: many guesses at the same instant get no more tries than a slow guesser
  clock = Date.UTC(2027, 2, 1, 9, 0, 0);
  const b = make({ wildcard }); await login(b);   // the owner has signed in once, as on the live service
  const burst = await Promise.all(Array.from({ length: 60 }, (_, i) => login(b, i === 37 ? KEY : 'burst ' + i)));
  const told = burst.filter(x => x.status === 401).length, got = burst.filter(x => x.status === 200).length, shut = burst.filter(x => x.status === 429).length;
  check('sixty guesses at once: at most five are answered' + tag, told + got <= 5 && shut >= 55 && told + got + shut === 60, { told, got, shut });
  if (wildcard === true) { const f = make(); const first = await Promise.all(Array.from({ length: 60 }, (_, i) => login(f, 'first ' + i))); check('the same on a bucket nobody has signed in to yet', first.filter(x => x.status === 401).length <= 5, first.filter(x => x.status === 401).length); }
  const tok = (await login(make())).token;   // (a token from another service with the same passphrase is the same token: made from the passphrase and the date alone)
  r = await ask(b, 'state', { token: tok }); check('a device already signed in is not locked out with the guessers' + tag, r.status === 200);
}
{ // spaced-out wrong tries do not add up
  clock = Date.UTC(2027, 3, 1, 9, 0, 0);
  const s = make(); let t;
  for (let i = 0; i < 12; i++) { t = await login(s, 'slow ' + i); later(16 * 60); }
  check('a wrong passphrase now and then never locks (his own typing mistakes)', t.status === 401, t);
}
{ // the token is renewed in use
  clock = Date.UTC(2027, 4, 1, 9, 0, 0);
  const s = make(), t = (await login(s)).token;
  r = await ask(s, 'state', { token: t }); const fresh = r.headers.get('x-lrf-token');
  later(8 * 86400); r = await ask(s, 'state', { token: t }); const renewed = r.headers.get('x-lrf-token');
  later(170 * 86400); const stillOld = (await ask(s, 'state', { token: t })).status, withNew = (await ask(s, 'state', { token: renewed })).status;
  later(11 * 86400); const expired = (await ask(s, 'state', { token: t })).status;
  check('a token in use is renewed after a week, and the old one ends at 180 days', fresh === null && /^v1\./.test(renewed || '') && stillOld === 200 && withNew === 200 && expired === 401, { fresh, renewed: !!renewed, stillOld, withNew, expired });
}
{ // a failure inside is reported, not thrown
  const broken = { PLAN: { get: async () => { throw new Error('bucket offline'); }, head: async () => { throw new Error('bucket offline'); } }, SYNC_KEY: KEY };
  const t = (await login(make())).token;
  r = await ask(null, 'state', { token: t, e: broken }); const said = await r.json();
  check('trouble with the bucket is answered as an error the planner can show', r.status === 500 && /bucket offline/.test(said.error) && r.headers.get('access-control-allow-origin') === SITE, said);
}
{ // a bucket that refuses the "only if nothing is there" form: the first plan is still stored, and still guarded afterwards
  const s = make({ wildcard: 'throws' }), t = (await login(s)).token;
  r = await putPlan(s, t, 'FIRST', 'none'); const first = await r.json();
  const again = await putPlan(s, t, 'SECOND FIRST', 'none'), stale = await putPlan(s, t, 'STALE', 'not-the-etag'), next = await putPlan(s, t, 'NEXT', first.plan && first.plan.etag);
  check('on such a bucket the first plan is stored, and every later write is still conditional', r.status === 200 && again.status === 412 && stale.status === 412 && next.status === 200 && (await (await ask(s, 'plan', { token: t })).text()) === 'NEXT', [r.status, again.status, stale.status, next.status]);
}

// ── supplier pages for the seed library (version 2) ──
{
  const s = make(), t = (await login(s)).token, real = globalThis.fetch, asked = [];
  let streamPulled = 0, streamCancelled = false;
  globalThis.fetch = async href => {
    asked.push(href);
    if (/img-redirect/.test(href)) return new Response(null, { status: 302, headers: { location: 'https://somewhere-else.example/photo.jpg' } });
    if (/noloc/.test(href)) return new Response(null, { status: 302 });
    if (/redirect/.test(href)) return new Response(null, { status: 302, headers: { location: 'https://somewhere-else.example/x' } });
    if (/photo\.svg/.test(href)) return new Response('<svg><script>alert(1)</script></svg>', { headers: { 'content-type': 'image/svg+xml' } });
    if (/stream-big/.test(href)) {
      streamPulled = 0;
      streamCancelled = false;
      const stream = new ReadableStream({
        pull(controller) {
          if (streamPulled >= 10) { controller.close(); return; }
          streamPulled++;
          controller.enqueue(new Uint8Array(512 * 1024));
        },
        cancel() { streamCancelled = true; }
      });
      return new Response(stream, { headers: { 'content-type': 'text/html; charset=utf-8' } });
    }
    if (/photo/.test(href)) return new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'image/jpeg' } });
    return new Response('<html>Seed page</html>', { headers: { 'content-type': 'text/html; charset=utf-8' } });
  };
  try {
    const page = 'https://www.johnnyseeds.com/vegetables/x.html', q = u => 'fetch?url=' + encodeURIComponent(u);
    r = await ask(s, q(page)); check('a supplier page is not read for a device that is not signed in', r.status === 401 && asked.length === 0, r.status);
    r = await ask(s, q(page), { token: t }); text = await r.text();
    check('signed in, a supplier page is fetched and handed back with its address', r.status === 200 && text.includes('Seed page') && r.headers.get('x-lrf-final-url') === page && r.headers.get('access-control-allow-origin') === SITE && /x-lrf-final-url/.test(r.headers.get('access-control-expose-headers')), [r.status, text.slice(0, 80)]);
    r = await ask(s, q(page), { headers: { 'x-lrf-key': t } }); check('the token is taken in the reader\'s own header too', r.status === 200, r.status);
    r = await ask(s, q(page), { headers: { 'x-lrf-key': KEY } }); check('the passphrase is not taken there', r.status === 401, r.status);
    r = await ask(s, 'state', { headers: { 'x-lrf-key': t } }); check('and that header opens nothing but the reader', r.status === 401, r.status);
    const n = asked.length;
    r = await ask(s, q('https://example.com/page'), { token: t }); check('a site that is not a supplier is refused and never fetched', r.status === 403 && asked.length === n, [r.status, asked.length - n]);
    r = await ask(s, q('http://johnnyseeds.com/x'), { token: t }); check('only https is fetched', r.status === 400 && asked.length === n, r.status);
    r = await ask(s, q('https://127.0.0.1/x'), { token: t }); check('a bare address is not fetched', r.status === 400 && asked.length === n, r.status);
    for (const badHost of ['https://localhost./x', 'https://foo.local./x', 'https://johnnyseeds.com./x']) {
      const beforeDot = asked.length;
      r = await ask(s, q(badHost), { token: t });
      check('refuses trailing-dot host ' + badHost, r.status === 400 && asked.length === beforeDot, [r.status, asked.length - beforeDot]);
    }
    r = await ask(s, 'fetch', { token: t }); check('no address is an error the planner can show', r.status === 400 && /https address/.test((await r.json()).error));
    r = await ask(s, q('https://johnnyseeds.com/redirect'), { token: t }); check('a redirect to a site off the list is not followed', r.status === 403 && asked.length === n + 1, [r.status, asked.length - n]);
    const beforeNoloc = asked.length;
    r = await ask(s, q('https://www.johnnyseeds.com/noloc'), { token: t }); check('ends cleanly on 3xx without a Location header', r.status === 502 && asked.length - beforeNoloc === 1, [r.status, asked.length - beforeNoloc]);
    r = await ask(s, 'fetch?kind=image&url=' + encodeURIComponent('https://www.johnnyseeds.com/photo.jpg'), { token: t }); check('a product photo is fetched as a picture', r.status === 200 && r.headers.get('content-type') === 'image/jpeg', r.status);
    const beforeUnlistedImg = asked.length;
    r = await ask(s, 'fetch?kind=image&url=' + encodeURIComponent('https://cdn.example.net/photo.jpg'), { token: t }); check('refuses kind=image from a host outside the supplier list', r.status === 403 && asked.length === beforeUnlistedImg, [r.status, asked.length - beforeUnlistedImg]);
    r = await ask(s, 'fetch?kind=image&url=' + encodeURIComponent('https://www.johnnyseeds.com/img-redirect'), { token: t }); check('will not follow kind=image redirect to an unlisted host', r.status === 403 && !asked.includes('https://somewhere-else.example/photo.jpg'), r.status);
    r = await ask(s, 'fetch?kind=image&url=' + encodeURIComponent('https://www.johnnyseeds.com/photo.svg'), { token: t }); check('refuses SVG image responses', r.status === 415, r.status);
    r = await ask(s, q('https://johnnyseeds.com/photo.jpg'), { token: t }); check('a picture is not handed back as a page', r.status === 415, r.status);
    r = await ask(s, q('https://www.johnnyseeds.com/stream-big'), { token: t }); check('caps streamed body without buffering past 3 MB', r.status === 413 && streamCancelled && streamPulled < 10, { status: r.status, streamCancelled, streamPulled });
    r = await ask(s, q('https://extra-seeds.example/p'), { token: t, e: { ...s.env, LRF_SITES: 'extra-seeds.example' } }); check('a site added in LRF_SITES is fetched', r.status === 200, r.status);
    r = await ask(s, q(page), { token: t, method: 'POST' }); check('nothing is posted through it', r.status >= 400, r.status);
    r = await ask(s, q(page), { token: t, origin: 'https://someone-else.example' }); check('another website cannot use it', r.status === 403);
    r = await ask(s, 'state', { token: t }); check('the service says it is version 3', (await r.json()).v === 3);
    r = await ask(s, 'fetch', { method: 'OPTIONS' }); check('the preflight allows the reader\'s header', /x-lrf-key/.test(r.headers.get('access-control-allow-headers')));
    check('nothing fetched is kept in the bucket', ![...(s.store ? s.store.keys() : [])].some(k => /fetch|johnny/.test(k)));
  } finally {
    globalThis.fetch = real;
  }
}

// ── where a street address is ──
{
  const s = make(), t = (await login(s)).token, real = globalThis.fetch, asked = [];
  let answer = () => Response.json({ result: { addressMatches: [{ matchedAddress: '12 MAIN ST, NEW DOVER, DE, 19901', coordinates: { x: -75.52, y: 39.16 }, addressComponents: { city: 'NEW DOVER', state: 'DE' } }] } });
  globalThis.fetch = async href => {
    asked.push(new URL(href));
    return answer();
  };
  const place = (body, token) => ask(s, 'place', { method: 'POST', token, body: JSON.stringify(body) });
  try {
    r = await place({ address: '12 Main Street, New Dover, DE' });
    check('an address is not looked up for someone who is not signed in', r.status === 401 && !asked.length, r.status);
    r = await place({ address: ' 12 Main  Street, New Dover, DE ' }, t);
    const said = await r.json();
    check('signed in, an address gives its town and its place', JSON.stringify(said.found) === JSON.stringify([{ name: 'New Dover, DE', address: '12 MAIN ST, NEW DOVER, DE, 19901', lat: 39.16, lon: -75.52 }])
      && asked[0].hostname === 'geocoding.geo.census.gov' && asked[0].searchParams.get('address') === '12 Main Street, New Dover, DE', said);
    const n = asked.length, bad = [];
    for (const body of [{}, { address: ' ' }, { address: 'x'.repeat(121) }, null]) bad.push((await place(body, t)).status);
    check('no address, or one too long, is refused and never asked for', bad.every(b => b === 400) && asked.length === n, bad);
    answer = () => new Response('down', { status: 503 });
    r = await place({ address: '12 Main Street' }, t);
    check('a geocoder that is down is said, not taken for no such address', r.status === 502, r.status);
    check('nothing of an address is kept in the bucket', ![...s.store].some(([k, v]) => /place|main/i.test(k) || /Main Street/.test(new TextDecoder().decode(v.bytes || new Uint8Array()))));
  } finally {
    globalThis.fetch = real;
  }
}

// ── version 3: an older planner does not write over a newer one's plan; the plan before a join is kept ──
{
  const v = make(), t = (await login(v)).token, held = async () => (await ask(v, 'plan', { token: t })).text();
  const keys = prefix => [...v.store.keys()].filter(k => k.startsWith(prefix)).sort(), bodyOf = key => new TextDecoder().decode(v.store.get(key).bytes);
  r = await putPlan(v, t, 'FROM A PLANNER THAT SAYS NOTHING', 'none'); let p = await r.json();
  check('a planner that names no number is stored as before, and the plan carries none', r.status === 200 && !('m' in p.plan.meta) && !('merged' in p.plan.meta), p.plan.meta);
  r = await putPlan(v, t, 'FROM A NEWER PLANNER', p.plan.etag, { m: 1, line: 'line-one', n: 7 }); p = await r.json();
  check('a newer planner\'s number, and its plan\'s line and count, are kept with the plan', r.status === 200 && p.plan.meta.m === 1 && p.plan.meta.line === 'line-one' && p.plan.meta.n === 7, p.plan.meta);
  state = await (await ask(v, 'state', { token: t })).json();
  check('and the state says them without the plan being fetched', state.plan.meta.m === 1 && state.plan.meta.line === 'line-one' && state.plan.meta.n === 7 && state.v === 3, state.plan.meta);
  r = await putPlan(v, t, 'FROM THE OLDER PAGE', p.plan.etag); let no = await r.json();
  check('an older planner\'s send is then refused in a sentence it can show, and nothing is stored', r.status === 409 && no.error === 'This device is running an older planner. Reload the page.' && (await held()) === 'FROM A NEWER PLANNER', [r.status, no.error]);
  check('refused with a status that is not "sign in again", "a different plan" or "locked"', ![401, 412, 429].includes(r.status) && r.status >= 400);
  r = await putPlan(v, t, 'FROM THE OLDER PAGE, ON PURPOSE', p.plan.etag, {}, { 'x-lrf-replace': '1' });
  check('"keep mine" from an older planner is refused too, and no snapshot is made of it', r.status === 409 && (await held()) === 'FROM A NEWER PLANNER' && keys('snap/auto-').length === 0, r.status);
  r = await putPlan(v, t, 'FROM THE OLDER PAGE, BEHIND AS WELL', 'stale-stamp'); no = await r.json();
  check('an older planner that is also behind is told to reload, not offered a choice of plans', r.status === 409 && /Reload/.test(no.error), [r.status, no.error]);
  r = await ask(v, 'plan', { token: t }); check('an older planner may still fetch the plan', r.status === 200 && (await r.text()) === 'FROM A NEWER PLANNER');
  r = await ask(v, 'state', { token: t }); check('and its sign-in still stands', r.status === 200);
  r = await putPlan(v, t, 'A NUMBER THAT IS NOT ONE', p.plan.etag, { m: 'two' }); check('a number that is not a whole number counts as none', r.status === 409);
  r = await putPlan(v, t, 'A NUMBER OUT OF ALL REASON', p.plan.etag, { m: 1000 }); check('and so does one of a thousand or more: a planner\'s number is small', r.status === 409 && (await held()) === 'FROM A NEWER PLANNER');
  r = await putPlan(v, t, 'FROM THE NEWER PLANNER AGAIN', p.plan.etag, { m: 1 }); p = await r.json();
  check('the newer planner goes on writing', r.status === 200 && (await held()) === 'FROM THE NEWER PLANNER AGAIN');
  r = await putPlan(v, t, 'FROM A NEWER ONE STILL', p.plan.etag, { m: 2 }); p = await r.json();
  r = await putPlan(v, t, 'FROM THE ONE BEFORE IT', p.plan.etag, { m: 1 });
  check('and the number only goes up: a planner behind the newest is refused in its turn', p.plan.meta.m === 2 && r.status === 409 && (await held()) === 'FROM A NEWER ONE STILL');

  // the plan before a join
  check('no plan is kept "before a join" by an ordinary send', keys('snap/merge-').length === 0);
  r = await putPlan(v, t, 'NOT A JOINED PLAN, WHATEVER IT SAYS', p.plan.etag, { m: 2, merged: 'yes' }); p = await r.json();
  check('nor by a send whose note says "merged" in any way but the one', r.status === 200 && keys('snap/merge-').length === 0 && !('merged' in p.plan.meta), p.plan.meta);
  r = await putPlan(v, t, 'JOINED 0', p.plan.etag, { m: 2, merged: true }); p = await r.json();
  check('a joined plan replaces the plan it names, and the plan it replaced is kept whole first', r.status === 200 && keys('snap/merge-').length === 1 && bodyOf(keys('snap/merge-')[0]) === 'NOT A JOINED PLAN, WHATEVER IT SAYS' && JSON.parse(v.store.get(keys('snap/merge-')[0]).customMetadata.m).auto === true, keys('snap/'));
  r = await putPlan(v, t, 'JOINED OVER A PLAN IT HAS NOT SEEN', 'stale-stamp', { m: 2, merged: true });
  check('a joined plan still lands only on the plan its sender saw, and keeps nothing when it does not land', r.status === 412 && keys('snap/merge-').length === 1 && (await held()) === 'JOINED 0');
  { // two joined plans sent at the same moment over the same plan, both having looked before either writes: one lands, and one plan-before is kept, which is the plan both named
    later(60);   // the kept plans are named by the clock: a later minute, so that the one made here is the last of them by name
    const get = v.bucket.get, was = await held(), n = keys('snap/merge-').length;
    v.bucket.get = async key => { const found = await get(key); await new Promise(resolve => setTimeout(resolve, 25)); return found; };
    const [a, b] = await Promise.all([putPlan(v, t, 'JOINED AT ONCE, A', p.plan.etag, { m: 2, merged: true }), putPlan(v, t, 'JOINED AT ONCE, B', p.plan.etag, { m: 2, merged: true })]);
    v.bucket.get = get;
    const after = keys('snap/merge-'), landed = a.status === 200 ? a : b;
    check('of two joined plans sent at once exactly one lands, and exactly one plan-before is kept: the plan both named, not the other\'s', [a.status, b.status].sort().join() === '200,412' && after.length === n + 1 && bodyOf(after[after.length - 1]) === was && (await held()) === (a.status === 200 ? 'JOINED AT ONCE, A' : 'JOINED AT ONCE, B'), [a.status, b.status, after.length - n, after.map(bodyOf)]);
    p = await landed.json();
  }
  { // of two joined plans at once, the one that does not land cannot take its copy away (the bucket would not delete): it is still told "changed", not given an error
    const get = v.bucket.get, del = v.bucket.delete; let failed = 0; later(60);
    v.bucket.get = async key => { const found = await get(key); await new Promise(resolve => setTimeout(resolve, 25)); return found; };
    v.bucket.delete = async keys => { if ([].concat(keys).some(k => String(k).startsWith('snap/merge-')) && !failed) { failed++; throw new Error('the bucket did not delete'); } return del(keys); };
    const [a, b] = await Promise.all([putPlan(v, t, 'AT ONCE AGAIN, A', p.plan.etag, { m: 2, merged: true }), putPlan(v, t, 'AT ONCE AGAIN, B', p.plan.etag, { m: 2, merged: true })]);
    v.bucket.get = get; v.bucket.delete = del;
    check('a joined plan that did not land is told so even when its copy cannot be taken away', failed === 1 && [a.status, b.status].sort().join() === '200,412', [failed, a.status, b.status]);
    p = await (a.status === 200 ? a : b).json();
  }
  { // the thinning fails after the plan is stored (the bucket would not list for a moment): the write is still answered as the write it was
    const list = v.bucket.list; let failed = 0; later(60);
    v.bucket.list = async opts => { if (opts && opts.prefix === 'snap/merge-' && !failed) { failed++; throw new Error('the bucket did not list'); } return list(opts); };
    r = await putPlan(v, t, 'JOINED WHILE THE BUCKET WOULD NOT LIST', p.plan.etag, { m: 2, merged: true }); v.bucket.list = list;
    const said = await r.json();
    check('a joined plan that is stored is answered as stored, even when thinning the kept plans then fails', failed === 1 && r.status === 200 && said.plan && (await held()) === 'JOINED WHILE THE BUCKET WOULD NOT LIST', [failed, r.status]);
    p = said.plan ? said : p;
  }
  r = await ask(v, 'snaps', { token: t }); const listed = (await r.json()).snaps;
  check('the kept plan is listed with the snapshots, and can be fetched', listed.some(x => x.id.startsWith('merge-') && x.meta.auto === true && /before two devices/.test(x.meta.name)) && (await (await ask(v, 'snap/' + listed.filter(x => x.id.startsWith('merge-')).map(x => x.id).sort()[0], { token: t })).text()) === 'NOT A JOINED PLAN, WHATEVER IT SAYS', listed.map(x => x.id));
  r = await ask(v, 'snap/merge-made-up-by-a-page', { method: 'PUT', token: t, body: 'X', headers: { 'x-lrf-meta': metaHeader({ name: 'Mine' }) } });
  check('a page cannot write a snapshot under that kind of name', r.status === 404 && !v.store.has('snap/merge-made-up-by-a-page'), r.status);
  const first = keys('snap/merge-')[0];
  for (let i = 1; i <= 40; i++) { later(45); r = await putPlan(v, t, 'JOINED ' + i, p.plan.etag, { m: 2, merged: true }); p = await r.json(); }
  let kept = keys('snap/merge-');
  check('after 40 more joins inside one hour: the last 10 plans-before are kept, and the plan before the first join is still there', r.status === 200 && kept.includes(first) && kept.length === 11 && bodyOf(kept[kept.length - 1]) === 'JOINED 39' && bodyOf(kept[1]) === 'JOINED 30', [kept.length, kept.includes(first), kept.map(bodyOf).slice(0, 3)]);
  for (let h = 0; h < 5; h++) { later(3600); for (let i = 0; i < 12; i++) { later(60); r = await putPlan(v, t, `HOUR ${h} JOIN ${i}`, p.plan.etag, { m: 2, merged: true }); p = await r.json(); } }
  kept = keys('snap/merge-');
  const hours = new Set(kept.map(k => k.slice(0, 'snap/merge-0000-00-00T00'.length)));
  check('over a morning of joins the first of each hour is kept beside the last 10', kept.includes(first) && hours.size >= 6 && kept.length <= 10 + hours.size && kept.length >= 14, [kept.length, hours.size]);
  later(26 * 3600); r = await putPlan(v, t, 'THE NEXT DAY', p.plan.etag, { m: 2, merged: true }); p = await r.json();
  kept = keys('snap/merge-');
  check('a day later only the last 10 are left of them', r.status === 200 && kept.length === 10 && !kept.includes(first) && bodyOf(kept[9]) === 'HOUR 4 JOIN 11', kept.length);
  check('and the daily copy was made as for any other send', keys('day/').length >= 1);
  r = await putPlan(v, t, 'MINE, ON PURPOSE, AND JOINED', p.plan.etag, { m: 2, merged: true }, { 'x-lrf-replace': '1' });
  check('a plan replaced on purpose is kept once, as that, and not as the plan before a join', r.status === 200 && keys('snap/auto-').length === 1 && bodyOf(keys('snap/auto-')[0]) === 'THE NEXT DAY' && keys('snap/merge-').length === 10 && !keys('snap/merge-').some(k => bodyOf(k) === 'THE NEXT DAY'), keys('snap/merge-').map(bodyOf).slice(-2));
}

// ── multi-farm slots (/f/<slug> and SYNC_FARMS) ──
{
  clock = Date.UTC(2027, 5, 1, 10, 0, 0);
  const MEADOW_KEY = 'meadow green radish four', HOLLOW_KEY = 'hollow oak carrot nine';
  const makeFarms = (farmsObj, options) => {
    const f = fakeBucket(options);
    const farms = typeof farmsObj === 'string' ? farmsObj : JSON.stringify(farmsObj);
    return { ...f, env: { PLAN: f.bucket, SYNC_KEY: KEY, SYNC_FARMS: farms } };
  };
  const askFarm = (w, slug, path, opts = {}) => ask(w, `f/${slug}/${path}`, opts);
  const loginFarm = async (w, slug, key) => {
    const r = await askFarm(w, slug, 'login', { method: 'POST', body: JSON.stringify({ key }) });
    return { status: r.status, ...(await r.json()) };
  };
  const putFarmPlan = (w, slug, token, text, baseEtag, meta = {}, extra = {}) => askFarm(w, slug, 'plan', {
    method: 'PUT', token, body: text,
    headers: { 'x-lrf-base': baseEtag, 'x-lrf-meta': metaHeader({ savedAt: new Date(clock).toISOString(), device: 'd-' + slug, plantings: 24, ...meta }), ...extra }
  });

  // 1. GET / reports count only, never slugs or passphrases; malformed JSON warns cleanly without breaking root
  const mf = makeFarms({ meadow: MEADOW_KEY, 'hollow-oak': HOLLOW_KEY });
  r = await ask(mf, '', { origin: '' }); text = await r.text();
  check('GET / reports the count of extra farms and reveals no slug or passphrase',
    r.status === 200 && /Extra farms set in SYNC_FARMS:\s*2\b/.test(text) && !text.includes('meadow') && !text.includes('hollow-oak') && !text.includes(MEADOW_KEY) && !text.includes(HOLLOW_KEY), text);
  const badFarmsEnv = { PLAN: mf.bucket, SYNC_KEY: KEY, SYNC_FARMS: '{not valid json' };
  r = await ask(mf, '', { origin: '', e: badFarmsEnv }); text = await r.text();
  check('invalid SYNC_FARMS JSON warns on GET / without breaking root sync',
    r.status === 200 && /check SYNC_FARMS JSON/.test(text) && (await ask(mf, 'login', { method: 'POST', body: JSON.stringify({ key: KEY }), e: badFarmsEnv })).status === 200, text);

  // 2. Friend login + v2 token + guard isolation
  const gW = makeFarms({ meadow: MEADOW_KEY, 'hollow-oak': HOLLOW_KEY });
  r = await loginFarm(gW, 'meadow', 'wrong pass');
  check('wrong passphrase on a friend farm writes only that farm\'s guard',
    r.status === 401 && gW.store.has('farms/meadow/guard') && !gW.store.has('guard') && !gW.store.has('farms/hollow-oak/guard'), [r.status, [...gW.store.keys()]]);
  const mTok = await loginFarm(gW, 'meadow', MEADOW_KEY);
  gW.env.RIVER_AI = { run:async () => { throw Error('No AI on shared farms'); } };
  const gState = await (await askFarm(gW,'meadow','state',{ token:mTok.token })).json();
  check('a valid friend token never gets Scout even with the binding present',
    (await askFarm(gW,'meadow','river',{ method:'POST',token:mTok.token,body:'{"text":"Hi"}' })).status === 404 &&
    (await askFarm(gW,'meadow','listen',{ method:'POST',token:mTok.token,body:new Uint8Array(9),headers:{ 'content-type':'audio/mp4' } })).status === 404 &&
    (await askFarm(gW,'meadow','say',{ method:'POST',token:mTok.token,body:'{"text":"Hi"}' })).status === 404 &&
    (await askFarm(gW,'meadow','voice',{ method:'POST',token:mTok.token,body:'{"voice":"aoede"}' })).status === 404 &&
    (await askFarm(gW,'meadow','hear',{ method:'POST',token:mTok.token })).status === 404 &&
    !['river','voice'].some(k => k in gState));
  const mStateOk = (await askFarm(gW, 'meadow', 'state', { token: mTok.token })).status === 200;
  check('friend farm login gives a farm-scoped v2 token containing no passphrase',
    mTok.status === 200 && /^v2\.meadow\.\d+\./.test(mTok.token) && !mTok.token.includes(MEADOW_KEY) && mStateOk, [mTok, mStateOk]);

  // 3. Lockout isolation
  const lockW = makeFarms({ meadow: MEADOW_KEY, 'hollow-oak': HOLLOW_KEY });
  for (let i = 0; i < 5; i++) await loginFarm(lockW, 'meadow', 'bad ' + i);
  const lockedM = await loginFarm(lockW, 'meadow', 'bad 5');
  const rootUntouchedBefore = !lockW.store.has('guard') && !lockW.store.has('farms/hollow-oak/guard');
  const rootOk = await login(lockW, KEY);
  const hollowOk = await loginFarm(lockW, 'hollow-oak', HOLLOW_KEY);
  check('six wrong passphrases on one friend farm lock only that farm, leaving root and other friends open',
    lockedM.status === 429 && rootUntouchedBefore && rootOk.status === 200 && hollowOk.status === 200, [lockedM.status, rootUntouchedBefore, rootOk.status, hollowOk.status]);

  // 4. Cross-tenant token rejection (even when passphrases are identical)
  const sameW = makeFarms({ meadow: MEADOW_KEY, 'hollow-oak': MEADOW_KEY, shared: KEY });
  const rTok = (await login(sameW, KEY)).token;
  const mSame = (await loginFarm(sameW, 'meadow', MEADOW_KEY)).token;
  const sSame = (await loginFarm(sameW, 'shared', KEY)).token;
  const crossPaths = [
    await ask(sameW, 'state', { token: mSame }),
    await ask(sameW, 'plan', { token: mSame }),
    await ask(sameW, 'snaps', { token: mSame }),
    await ask(sameW, 'file/map', { token: mSame }),
    await ask(sameW, 'fetch?url=' + encodeURIComponent('https://www.johnnyseeds.com/x.html'), { token: mSame }),
    await askFarm(sameW, 'hollow-oak', 'state', { token: mSame }),
    await askFarm(sameW, 'hollow-oak', 'plan', { token: mSame }),
    await askFarm(sameW, 'hollow-oak', 'fetch?url=' + encodeURIComponent('https://www.johnnyseeds.com/x.html'), { token: mSame }),
    await askFarm(sameW, 'shared', 'state', { token: rTok }),
    await askFarm(sameW, 'shared', 'plan', { token: rTok }),
    await askFarm(sameW, 'shared', 'fetch?url=' + encodeURIComponent('https://www.johnnyseeds.com/x.html'), { token: rTok }),
    await ask(sameW, 'state', { token: sSame }),
    await askFarm(sameW, 'hollow-oak', 'state', { token: mSame.replace(/^v2\.meadow\./, 'v2.hollow-oak.') }),
    await askFarm(sameW, 'meadow', 'state', { token: mSame.replace(/\.(\d+)\./, (x, e) => `.${+e + 86400}.`) }),
    await askFarm(sameW, 'meadow', 'state', { token: mSame.slice(0, -3) + 'xyz' })
  ];
  check('tokens are strictly isolated across root and friend farms even with identical passphrases',
    crossPaths.every(res => res.status === 401), crossPaths.map(res => res.status));

  // 5. Cross-tenant data, snapshots, photos, pruning, prefix collisions, pagination, and R2 prototype getters
  const iso = makeFarms({ meadow: MEADOW_KEY, 'hollow-oak': HOLLOW_KEY, al: 'al pass one two', alex: 'alex pass one two' });
  const tRoot = (await login(iso, KEY)).token;
  const tM = (await loginFarm(iso, 'meadow', MEADOW_KEY)).token;
  const tH = (await loginFarm(iso, 'hollow-oak', HOLLOW_KEY)).token;
  const tAl = (await loginFarm(iso, 'al', 'al pass one two')).token;
  const tAlex = (await loginFarm(iso, 'alex', 'alex pass one two')).token;

  let pRoot = (await (await putPlan(iso, tRoot, 'ROOT PLAN', 'none')).json()).plan;
  let pM = (await (await putFarmPlan(iso, 'meadow', tM, 'MEADOW PLAN 1', 'none')).json()).plan;
  await putFarmPlan(iso, 'hollow-oak', tH, 'HOLLOW PLAN 1', 'none');
  await putFarmPlan(iso, 'al', tAl, 'AL PLAN', 'none');
  await putFarmPlan(iso, 'alex', tAlex, 'ALEX PLAN', 'none');

  await ask(iso, 'file/map', { method: 'PUT', token: tRoot, body: new Uint8Array([1, 1]), headers: { 'x-lrf-type': 'image/jpeg' } });
  await askFarm(iso, 'meadow', 'file/map', { method: 'PUT', token: tM, body: new Uint8Array([2, 2]), headers: { 'x-lrf-type': 'image/png' } });
  await askFarm(iso, 'meadow', 'file/thumbs', { method: 'PUT', token: tM, body: '{"m":1}' });
  await askFarm(iso, 'hollow-oak', 'file/thumbs', { method: 'PUT', token: tH, body: '{"h":1}' });

  await ask(iso, 'snap/s-shared1', { method: 'PUT', token: tRoot, body: 'ROOT SNAP', headers: { 'x-lrf-meta': metaHeader({ name: 'Root snap' }) } });
  await askFarm(iso, 'meadow', 'snap/s-shared1', { method: 'PUT', token: tM, body: 'MEADOW SNAP', headers: { 'x-lrf-meta': metaHeader({ name: 'Meadow snap' }) } });
  await askFarm(iso, 'hollow-oak', 'snap/s-shared1', { method: 'PUT', token: tH, body: 'HOLLOW SNAP', headers: { 'x-lrf-meta': metaHeader({ name: 'Hollow snap' }) } });
  await askFarm(iso, 'alex', 'snap/s-shared1', { method: 'PUT', token: tAlex, body: 'ALEX SNAP', headers: { 'x-lrf-meta': metaHeader({ name: 'Alex snap' }) } });
  await askFarm(iso, 'meadow', 'snap/s-shared1', { method: 'DELETE', token: tM });

  const gotRoot = await (await ask(iso, 'plan', { token: tRoot })).text();
  const gotM = await (await askFarm(iso, 'meadow', 'plan', { token: tM })).text();
  const gotH = await (await askFarm(iso, 'hollow-oak', 'plan', { token: tH })).text();
  const rootMap = new Uint8Array(await (await ask(iso, 'file/map', { token: tRoot })).arrayBuffer());
  const meadowMap = new Uint8Array(await (await askFarm(iso, 'meadow', 'file/map', { token: tM })).arrayBuffer());
  const hollowMapStatus = (await askFarm(iso, 'hollow-oak', 'file/map', { token: tH })).status;
  const rootSnapBody = await (await ask(iso, 'snap/s-shared1', { token: tRoot })).text();
  const hollowSnapBody = await (await askFarm(iso, 'hollow-oak', 'snap/s-shared1', { token: tH })).text();
  const meadowSnapDeleted = (await askFarm(iso, 'meadow', 'snap/s-shared1', { token: tM })).status;
  check('plans, photos, and snapshots are isolated per farm and live under farms/<slug>/',
    gotRoot === 'ROOT PLAN' && gotM === 'MEADOW PLAN 1' && gotH === 'HOLLOW PLAN 1' &&
    rootMap[0] === 1 && meadowMap[0] === 2 && hollowMapStatus === 404 &&
    rootSnapBody === 'ROOT SNAP' && hollowSnapBody === 'HOLLOW SNAP' && meadowSnapDeleted === 404 &&
    iso.store.has('plan') && iso.store.has('farms/meadow/plan') && iso.store.has('farms/hollow-oak/plan') &&
    iso.store.has('farms/meadow/file/map') && iso.store.has('farms/meadow/file/thumbs'),
    { gotRoot, gotM, gotH, hollowMapStatus, meadowSnapDeleted });

  // Advance days & replaces on meadow -> root and hollow-oak stay untouched; prefix collision al vs alex stays clean
  later(86400);
  pRoot = (await (await putPlan(iso, tRoot, 'ROOT PLAN DAY 2', pRoot.etag)).json()).plan;
  await putFarmPlan(iso, 'alex', tAlex, 'ALEX PLAN 2', (await (await askFarm(iso, 'alex', 'state', { token: tAlex })).json()).plan.etag);
  for (let i = 0; i < 33; i++) { later(86400); pM = (await (await putFarmPlan(iso, 'meadow', tM, 'MEADOW DAY ' + i, pM.etag)).json()).plan; }
  for (let i = 0; i < 23; i++) { later(60); pM = (await (await putFarmPlan(iso, 'meadow', tM, 'MEADOW REP ' + i, pM.etag, {}, { 'x-lrf-replace': '1' })).json()).plan; }
  later(60);
  pM = (await (await putFarmPlan(iso, 'meadow', tM, 'MEADOW MERGE', pM.etag, { m: 2, merged: true })).json()).plan;
  const alSnaps = (await (await askFarm(iso, 'al', 'snaps', { token: tAl })).json()).snaps;
  const meadowSnaps = (await (await askFarm(iso, 'meadow', 'snaps', { token: tM })).json()).snaps;
  const rootSnaps = (await (await ask(iso, 'snaps', { token: tRoot })).json()).snaps;
  check('daily, replace, and merge pruning on a friend farm leaves other farms untouched and avoids slug prefix collisions',
    meadowSnaps.filter(s => s.kind === 'day').length === 33 &&
    meadowSnaps.filter(s => s.kind === 'snap' && s.id.startsWith('auto-')).length === 20 &&
    meadowSnaps.some(s => s.id.startsWith('merge-')) &&
    rootSnaps.filter(s => s.kind === 'day').length === 1 &&
    rootSnaps.some(s => s.id === 's-shared1') &&
    alSnaps.length === 0 &&
    iso.store.has('farms/alex/day/2027-06-01') && iso.store.has('farms/alex/snap/s-shared1'),
    { meadowDays: meadowSnaps.filter(s => s.kind === 'day').length, rootDays: rootSnaps.filter(s => s.kind === 'day').length, alSnaps });

  { // a farm that saves itself: each day of the season, and each hour of the last two days
    const list = async () => (await (await askFarm(iso, 'meadow', 'snaps', { token: tM })).json());
    for (let i = 0; i < 27; i++) { later(86400); pM = (await (await putFarmPlan(iso, 'meadow', tM, 'SEASON ' + i, pM.etag, { m: 2 })).json()).plan; }
    let got = await list(); const days = got.snaps.filter(s => s.kind === 'day');
    const firstDay = await (await askFarm(iso, 'meadow', 'day/' + days.map(s => s.id).sort()[0], { token: tM })).text();
    check('a farm that saves itself has each of 60 days to go back to, as each was left', days.length === 60 && firstDay.length > 0 && new Set(days.map(s => s.id)).size === 60, [days.length, firstDay]);
    for (let i = 0; i < 72; i++) { later(3600); for (const x of ['a', 'b']) pM = (await (await putFarmPlan(iso, 'meadow', tM, `HOUR ${i}${x}`, pM.etag, { m: 2 })).json()).plan; }
    got = await list(); const hours = got.hours || [], ids = hours.map(s => s.id).sort(), texts = [];
    for (const id of [ids[0], ids[ids.length - 1]]) texts.push(await (await askFarm(iso, 'meadow', 'hour/' + id, { token: tM })).text());
    check('and each hour of the last two days as it was left, the older ones gone', ids.length >= 47 && ids.length <= 49 && texts[1] === 'HOUR 70b' && /^HOUR 2\db$/.test(texts[0]), [ids.length, texts]);
    check('the hours are listed apart from what an older page knows', !got.snaps.some(s => s.kind === 'hour') && got.snaps.filter(s => s.kind === 'day').length >= 62);
    const other = await (await ask(iso, 'snaps', { token: tRoot })).json(); let p = (await (await ask(iso, 'state', { token: tRoot })).json()).plan;
    for (let i = 0; i < 3; i++) { later(3600); p = (await (await putPlan(iso, tRoot, 'ROOT HOUR ' + i, p.etag)).json()).plan; }
    check('the farm at the root address keeps no hours, and its answer is as it was', !('hours' in other) && ![...iso.store.keys()].some(k => k.startsWith('hour/')) && !('hours' in (await (await ask(iso, 'snaps', { token: tRoot })).json())));
    // two devices send at once over the same plan, an hour after the last: the one refused leaves no wrong copy
    later(3600); const at = pM.etag, both = await Promise.all(['A', 'B'].map(x => putFarmPlan(iso, 'meadow', tM, 'AT ONCE ' + x, at, { m: 2 }))), last = (await list()).hours.map(s => s.id).sort().at(-1);
    check('of two sent at once one is refused, and the hour kept is the one before both', both.map(x => x.status).sort().join() === '200,412' && (await (await askFarm(iso, 'meadow', 'hour/' + last, { token: tM })).text()) === 'HOUR 71b', [both.map(x => x.status), last]);
  }
  { // Paginated snaps + prototype-getter R2Object / R2Objects fidelity
    const pf = makeFarms({ meadow: MEADOW_KEY }, { pageSize: 7 });
    const rawList = pf.bucket.list.bind(pf.bucket);
    pf.bucket.list = async opts => {
      const res = await rawList(opts);
      const wrapObj = o => Object.create({ get key() { return o.key; }, get size() { return o.size; }, get etag() { return o.etag; }, get uploaded() { return o.uploaded; }, get customMetadata() { return o.customMetadata; }, get httpMetadata() { return o.httpMetadata; } });
      return Object.create({ get objects() { return res.objects.map(wrapObj); }, get truncated() { return res.truncated; }, get cursor() { return res.cursor; } });
    };
    const pt = (await loginFarm(pf, 'meadow', MEADOW_KEY)).token;
    for (let i = 0; i < 25; i++) await askFarm(pf, 'meadow', 'snap/s-' + String(i).padStart(4, '0'), { method: 'PUT', token: pt, body: 'SS', headers: { 'x-lrf-meta': metaHeader({ name: 'snap ' + i }) } });
    const got = (await (await askFarm(pf, 'meadow', 'snaps', { token: pt })).json()).snaps;
    check('paginated /snaps on a friend farm strips the prefix and reads R2Objects/R2Object prototype getters',
      got.length === 25 && got.every(s => /^s-\d{4}$/.test(s.id) && s.size === 2 && s.meta && s.meta.name.startsWith('snap ')), [got.length, got[0]]);
  }

  // 6. Renewal & per-farm revocation
  later(8 * 86400);
  const renRes = await askFarm(iso, 'meadow', 'state', { token: tM }), renTok = renRes.headers.get('x-lrf-token');
  const renOnRoot = await ask(iso, 'state', { token: renTok }), renOnHollow = await askFarm(iso, 'hollow-oak', 'state', { token: renTok });
  const rotMeadowEnv = { PLAN: iso.bucket, SYNC_KEY: KEY, SYNC_FARMS: JSON.stringify({ meadow: 'new meadow pass', 'hollow-oak': HOLLOW_KEY }) };
  const oldMRevoked = (await askFarm(iso, 'meadow', 'state', { token: renTok, e: rotMeadowEnv })).status;
  const rootStaysAfterMeadowRot = (await ask(iso, 'state', { token: tRoot, e: rotMeadowEnv })).status;
  const hollowStaysAfterMeadowRot = (await askFarm(iso, 'hollow-oak', 'state', { token: tH, e: rotMeadowEnv })).status;
  const rotRootEnv = { PLAN: iso.bucket, SYNC_KEY: KEY + '2', SYNC_FARMS: JSON.stringify({ meadow: MEADOW_KEY, 'hollow-oak': HOLLOW_KEY }) };
  const rootRevoked = (await ask(iso, 'state', { token: tRoot, e: rotRootEnv })).status;
  const meadowStaysAfterRootRot = (await askFarm(iso, 'meadow', 'state', { token: renTok, e: rotRootEnv })).status;
  const removedMeadowEnv = { PLAN: iso.bucket, SYNC_KEY: KEY, SYNC_FARMS: JSON.stringify({ 'hollow-oak': HOLLOW_KEY }) };
  const removedState = (await askFarm(iso, 'meadow', 'state', { token: renTok, e: removedMeadowEnv })).status;
  const removedLogin = (await loginFarm({ ...iso, env: removedMeadowEnv }, 'meadow', MEADOW_KEY)).status;
  check('token renewal keeps farm scope, and changing or removing one farm leaves all others signed in',
    /^v2\.meadow\./.test(renTok || '') && renOnRoot.status === 401 && renOnHollow.status === 401 &&
    oldMRevoked === 401 && rootStaysAfterMeadowRot === 200 && hollowStaysAfterMeadowRot === 200 &&
    rootRevoked === 401 && meadowStaysAfterRootRot === 200 && removedState === 401 && removedLogin === 401,
    { renTok: !!renTok, oldMRevoked, rootRevoked, meadowStaysAfterRootRot, removedState, removedLogin });

  // 7. Supplier /fetch on friend farm
  {
    const real = globalThis.fetch;
    globalThis.fetch = async href => new Response('<html>Friend seed ' + href + '</html>', { headers: { 'content-type': 'text/html; charset=utf-8' } });
    try {
      const q = 'fetch?url=' + encodeURIComponent('https://www.johnnyseeds.com/vegetables/x.html');
      const rBearer = await askFarm(iso, 'meadow', q, { token: tM });
      const rKey = await askFarm(iso, 'meadow', q, { headers: { 'x-lrf-key': tM } });
      const rKeyOnState = await askFarm(iso, 'meadow', 'state', { headers: { 'x-lrf-key': tM } });
      const rRootOnFriendFetch = await askFarm(iso, 'meadow', q, { token: tRoot });
      check('friend farm /fetch works with Bearer and x-lrf-key while rejecting cross-farm tokens',
        rBearer.status === 200 && rKey.status === 200 && rKeyOnState.status === 401 && rRootOnFriendFetch.status === 401,
        [rBearer.status, rKey.status, rKeyOnState.status, rRootOnFriendFetch.status]);
    } finally { globalThis.fetch = real; }
  }

  // 8. A farm name that is not set up answers exactly like one that is (which names exist is not told)
  {
    const u = makeFarms({ meadow: MEADOW_KEY, 'hollow-oak': HOLLOW_KEY });
    const uRoot = (await login(u, KEY)).token, uHollow = (await loginFarm(u, 'hollow-oak', HOLLOW_KEY)).token;
    const forge = async (head) => {
      const k = await crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', new TextEncoder().encode('lrf-plan-sync token v1\n')), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
      const sig = Buffer.from(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(head))).toString('base64url');
      return `${head}.${sig}`;
    };
    const exp = Math.floor(clock / 1000) + 86400;
    const before = [...u.store.keys()].sort().join('|');
    const touched = [];
    const realPlan = u.env.PLAN;
    u.env = { ...u.env, PLAN: new Proxy(realPlan, { get: (t, name) => (typeof t[name] === 'function' ? (...a) => { touched.push(name); return t[name](...a); } : t[name]) }) };
    const fetchQ = 'fetch?url=' + encodeURIComponent('https://www.johnnyseeds.com/x.html');
    const asks = [['state'], ['plan'], ['snaps'], ['file/map'], ['snap/s-0001'], [fetchQ], [''], ['guard'], ['login'],
      ['plan', 'PUT'], ['file/map', 'PUT'], ['snap/s-0001', 'DELETE']];
    const differ = [];
    for (const [path, method = 'GET'] of asks) {
      for (const tok of [undefined, uRoot, uHollow, 'forged']) {
        const answer = async slug => {
          const token = tok === 'forged' ? await forge(`v2.${slug}.${exp}`) : tok;
          const res = await askFarm(u, slug, path, { method, token, body: method === 'PUT' ? 'X' : undefined, headers: method === 'PUT' ? { 'x-lrf-base': 'none', 'x-lrf-meta': metaHeader({ savedAt: new Date(clock).toISOString() }) } : {} });
          return res.status + ' ' + (await res.text());
        };
        const [known, unset] = [await answer('meadow'), await answer('nobody')];
        if (known !== unset || !/^40[15] /.test(unset)) differ.push([path, method, tok, known, unset]);
      }
    }
    check('a farm name that is not set up answers every address as a set-up one does without its passphrase, and no token opens it',
      differ.length === 0, differ.slice(0, 4));
    u.env = { ...u.env, PLAN: realPlan };
    check('and answering it reads or writes nothing in the bucket', touched.length === 0 && [...u.store.keys()].sort().join('|') === before, { touched: touched.slice(0, 6), keys: [...u.store.keys()] });

    const tries = async (w, slug, keys) => { const seen = []; for (const key of keys) { const res = await loginFarm(w, slug, key); seen.push(res.status + ':' + (res.error || '') + ':' + (res.left ?? '')); } return seen; };
    const guesses = ['guess one', '', KEY, HOLLOW_KEY, MEADOW_KEY, 'guess six', 'guess seven'];
    const kW = makeFarms({ meadow: 'not any of the guesses', 'hollow-oak': HOLLOW_KEY }), nW = makeFarms({ meadow: MEADOW_KEY, 'hollow-oak': HOLLOW_KEY });
    const knownSeen = await tries(kW, 'meadow', guesses), unsetSeen = await tries(nW, 'nobody', guesses);
    const unsetKeys = [...nW.store.keys()];
    check('signing in at a name not set up is answered "wrong" try by try and then locked, as a set-up farm is, whatever passphrase is sent',
      JSON.stringify(knownSeen) === JSON.stringify(unsetSeen) && unsetSeen[0].startsWith('401:wrong:') && unsetSeen.at(-1).startsWith('429:'), { knownSeen, unsetSeen });
    const rootOk = await login(nW, KEY), meadowOk = await loginFarm(nW, 'meadow', MEADOW_KEY);
    check('those guesses are counted apart from the owner and every set-up farm, which still sign in',
      unsetKeys.length > 0 && unsetKeys.every(k => /^nofarm\/\d+\/guard$/.test(k)) && rootOk.status === 200 && meadowOk.status === 200, { unsetKeys, root: rootOk.status, meadow: meadowOk.status });
    const many = makeFarms({ meadow: MEADOW_KEY });
    for (let i = 0; i < 120; i++) await loginFarm(many, 'guess-' + i, 'x');
    const manyKeys = [...many.store.keys()];
    check('guesses at many names keep a few records at most: the bucket does not grow with them',
      manyKeys.length <= 16 && manyKeys.every(k => /^nofarm\/\d+\/guard$/.test(k)), manyKeys.length);
  }

  // 9. Malformed farm paths, which no farm can have
  const badRoutes = await Promise.all([
    ask(iso, 'f', { token: tM }),
    ask(iso, 'f/', { token: tM }),
    askFarm(iso, 'a', 'state', { token: tM }),
    askFarm(iso, 'Meadow', 'state', { token: tM }),
    askFarm(iso, 'bad_slug', 'state', { token: tM }),
    ask(iso, 'f/meadow%2f..%2f/state', { token: tM }),
    askFarm(iso, 'meadow', 'guard', { token: tM }),
    ask(iso, 'f/meadow/state', { method: 'OPTIONS' })
  ]);
  check('a malformed farm path answers 404 without touching the bucket, and OPTIONS still answers',
    badRoutes.slice(0, 7).every(x => x.status === 404) && badRoutes[7].status === 204,
    badRoutes.map(x => x.status));
}
// ── the order import's objects in the same bucket (#262): the sync service never reads, lists, counts or deletes incoming/ ──
{
  const v = make(), seeded = { 'incoming/orders/bulbfarm--5150.json': '{"lines":[1]}', 'incoming/index.json': '{"orders":[]}', 'incoming/last-run.json': '{}', 'incoming/run-lock.json': '{"until":0}' };
  for (const [k, body] of Object.entries(seeded)) await v.bucket.put(k, body);
  const t = (await login(v)).token;
  let r = await putPlan(v, t, 'FIRST', 'none');
  let p = await r.json();
  for (let i = 0; i < 25; i++) { later(86400); r = await putPlan(v, t, 'DAY ' + i, p.plan.etag, {}, i % 2 ? { 'x-lrf-replace': '1' } : {}); p = await r.json(); }
  const state = await (await ask(v, 'state', { token: t })).json();
  const said = JSON.stringify(state);
  const same = Object.entries(seeded).every(([k, body]) => v.store.has(k) && new TextDecoder().decode(v.store.get(k).bytes) === body);
  const touched = v.log.filter(([op, k]) => k && String(k).startsWith('incoming/') && op !== 'put').concat(v.log.filter(([op, k]) => op === 'list' && !k));
  check('the order import\'s objects under incoming/ are never listed, read, counted or deleted, and stay byte for byte',
    r.status === 200 && same && !/incoming/.test(said) && !touched.length, { same, touched: touched.slice(0, 5), said: said.slice(0, 200) });
}
// ── day/ copy, replace, and merge snapshots verify the source etag before copying and never overwrite an existing day copy ──
{
  const bodyText = (store, k) => (store.has(k) ? new TextDecoder().decode(store.get(k).bytes) : null);
  { // 1. Same-day update lands between head('day/...') and copy('plan', 'day/...'): stale writer returns 412 and writes no day/ copy
    clock = Date.UTC(2026, 10, 12, 10, 0, 0);
    const d = make(), t = (await login(d)).token;
    const p0 = await (await putPlan(d, t, 'YESTERDAY PLAN', 'none', { savedAt: '2026-11-12T10:00:00.000Z', device: 'd-one' })).json();
    const origHead = d.bucket.head.bind(d.bucket);
    let injected = null;
    d.bucket.head = async key => {
      const found = await origHead(key);
      if (key === 'day/2026-11-12' && !injected) {
        d.bucket.head = origHead;
        injected = await putPlan(d, t, 'LATE YESTERDAY EDIT', p0.plan.etag, { savedAt: '2026-11-12T23:59:00.000Z', device: 'd-two' });
      }
      return found;
    };
    const rB = await putPlan(d, t, 'TODAY B', p0.plan.etag, { savedAt: '2026-11-13T10:00:00.000Z', device: 'd-three' });
    check('a plan written between head and day copy stops the stale copy with 412 and leaves no bad day/ copy',
      injected && injected.status === 200 && rB.status === 412 && !d.store.has('day/2026-11-12') && bodyText(d.store, 'plan') === 'LATE YESTERDAY EDIT',
      { injected: injected && injected.status, rB: rB.status, hasDay: d.store.has('day/2026-11-12'), plan: bodyText(d.store, 'plan') });
  }
  { // 2. Concurrent rollover between two next-day saves: Writer A creates day/ and updates plan; Writer B does not overwrite day/ with Writer A's plan
    clock = Date.UTC(2026, 10, 12, 10, 0, 0);
    const d = make(), t = (await login(d)).token;
    const p0 = await (await putPlan(d, t, 'YESTERDAY PLAN', 'none', { savedAt: '2026-11-12T10:00:00.000Z', device: 'd-one' })).json();
    const origHead = d.bucket.head.bind(d.bucket);
    let rA = null;
    d.bucket.head = async key => {
      const found = await origHead(key);
      if (key === 'day/2026-11-12' && !rA) {
        d.bucket.head = origHead;
        rA = await putPlan(d, t, 'TODAY A', p0.plan.etag, { savedAt: '2026-11-13T09:00:00.000Z', device: 'd-two' });
      }
      return found;
    };
    const rB = await putPlan(d, t, 'TODAY B', p0.plan.etag, { savedAt: '2026-11-13T10:00:00.000Z', device: 'd-three' });
    check('concurrent first save of a day never overwrites the daily copy with the winner\'s new plan',
      rA && rA.status === 200 && rB.status === 412 && bodyText(d.store, 'day/2026-11-12') === 'YESTERDAY PLAN' && bodyText(d.store, 'plan') === 'TODAY A',
      { rA: rA && rA.status, rB: rB.status, day: bodyText(d.store, 'day/2026-11-12'), plan: bodyText(d.store, 'plan') });
  }
  { // 3. Destination day/ appears right before copy's put: onlyIfAbsent preserves existing day copy and still lets valid plan write succeed
    clock = Date.UTC(2026, 10, 12, 10, 0, 0);
    const d = make(), t = (await login(d)).token;
    const p0 = await (await putPlan(d, t, 'YESTERDAY PLAN', 'none', { savedAt: '2026-11-12T10:00:00.000Z', device: 'd-one' })).json();
    const origPut = d.bucket.put.bind(d.bucket);
    d.bucket.put = async (key, value, opts) => {
      if (key === 'day/2026-11-12') {
        d.bucket.put = origPut;
        await origPut('day/2026-11-12', 'ALREADY KEPT', { httpMetadata: { contentType: 'application/octet-stream' } });
      }
      return origPut(key, value, opts);
    };
    const rB = await putPlan(d, t, 'TODAY B', p0.plan.etag, { savedAt: '2026-11-13T10:00:00.000Z', device: 'd-two' });
    check('day copy uses onlyIfAbsent so an existing daily copy is never overwritten',
      rB.status === 200 && bodyText(d.store, 'day/2026-11-12') === 'ALREADY KEPT' && bodyText(d.store, 'plan') === 'TODAY B',
      { status: rB.status, day: bodyText(d.store, 'day/2026-11-12'), plan: bodyText(d.store, 'plan') });
  }
  { // 4. ABA / divergent get('plan') inside day copy aborts putPlan with 412 instead of overwriting plan without a day copy
    clock = Date.UTC(2026, 10, 12, 10, 0, 0);
    const d = make(), t = (await login(d)).token;
    const p0 = await (await putPlan(d, t, 'YESTERDAY PLAN', 'none', { savedAt: '2026-11-12T10:00:00.000Z', device: 'd-one' })).json();
    const origGet = d.bucket.get.bind(d.bucket);
    d.bucket.get = async key => {
      const got = await origGet(key);
      if (key === 'plan' && got) {
        d.bucket.get = origGet;
        return { ...got, etag: 'divergent-etag', arrayBuffer: () => got.arrayBuffer() };
      }
      return got;
    };
    const rB = await putPlan(d, t, 'TODAY B', p0.plan.etag, { savedAt: '2026-11-13T10:00:00.000Z', device: 'd-two' });
    check('a mismatched etag in day copy aborts the write with 412 rather than advancing without a daily copy',
      rB.status === 412 && !d.store.has('day/2026-11-12') && bodyText(d.store, 'plan') === 'YESTERDAY PLAN',
      { status: rB.status, hasDay: d.store.has('day/2026-11-12'), plan: bodyText(d.store, 'plan') });
  }
  { // 5. Stale replace & merged snapshot copy + cleanup when day copy goes stale after merge snapshot
    clock = Date.UTC(2026, 10, 12, 10, 0, 0);
    const d = make(), t = (await login(d)).token;
    const p0 = await (await putPlan(d, t, 'PLAN ZERO', 'none', { savedAt: '2026-11-12T10:00:00.000Z', device: 'd-one' })).json();
    const origGet = d.bucket.get.bind(d.bucket);
    let raceA = null;
    d.bucket.get = async key => {
      if (key === 'plan' && !raceA) {
        d.bucket.get = origGet;
        raceA = await putPlan(d, t, 'PLAN ONE BY A', p0.plan.etag, { savedAt: '2026-11-12T10:05:00.000Z', device: 'd-two' });
      }
      return origGet(key);
    };
    const repB = await putPlan(d, t, 'REPLACE BY B', p0.plan.etag, { savedAt: '2026-11-12T10:06:00.000Z' }, { 'x-lrf-replace': '1' });
    const autos = [...d.store.keys()].filter(k => k.startsWith('snap/auto-'));
    check('stale replace copy sees the etag mismatch, returns 412, and leaves no snap/auto- copy',
      raceA && raceA.status === 200 && repB.status === 412 && autos.length === 0,
      { raceA: raceA && raceA.status, repB: repB.status, autos });

    const p1 = await raceA.json();
    const origPut = d.bucket.put.bind(d.bucket);
    let raceC = null;
    d.bucket.put = async (key, value, opts) => {
      const res = await origPut(key, value, opts);
      if (key.startsWith('snap/merge-') && !raceC) {
        d.bucket.put = origPut;
        raceC = await putPlan(d, t, 'PLAN TWO BY C', p1.plan.etag, { savedAt: '2026-11-12T11:00:00.000Z', device: 'd-three' });
      }
      return res;
    };
    const mrgB = await putPlan(d, t, 'MERGED NEXT DAY', p1.plan.etag, { savedAt: '2026-11-13T09:00:00.000Z', merged: true });
    const merges = [...d.store.keys()].filter(k => k.startsWith('snap/merge-'));
    check('stale day copy after a merge snapshot returns 412, writes no day/ copy, and removes the merge snapshot',
      raceC && raceC.status === 200 && mrgB.status === 412 && !d.store.has('day/2026-11-12') && merges.length === 0,
      { raceC: raceC && raceC.status, mrgB: mrgB.status, hasDay: d.store.has('day/2026-11-12'), merges });
  }
  { // 6. Same-day edit lands AFTER day/ copy and BEFORE putIf: failed next-day writer removes its premature day/ copy so the next rollover keeps the late edit
    clock = Date.UTC(2026, 10, 12, 10, 0, 0);
    const d = make(), t = (await login(d)).token;
    const p0 = await (await putPlan(d, t, 'YESTERDAY', 'none', { savedAt: '2026-11-12T10:00:00.000Z', device: 'd-one' })).json();
    const origPut = d.bucket.put.bind(d.bucket);
    let raceC = null;
    d.bucket.put = async (key, value, opts) => {
      const res = await origPut(key, value, opts);
      if (key === 'day/2026-11-12' && res && !raceC) {
        d.bucket.put = origPut;
        raceC = await putPlan(d, t, 'LATE EDIT', p0.plan.etag, { savedAt: '2026-11-12T23:59:00.000Z', device: 'd-two' });
      }
      return res;
    };
    const rB = await putPlan(d, t, 'TODAY B', p0.plan.etag, { savedAt: '2026-11-13T10:00:00.000Z', device: 'd-three' });
    const clearedBeforeRollover = !d.store.has('day/2026-11-12');
    const pC = raceC ? await raceC.json() : null;
    const rD = pC && pC.plan ? await putPlan(d, t, 'TODAY AFTER LATE EDIT', pC.plan.etag, { savedAt: '2026-11-13T11:00:00.000Z', device: 'd-two' }) : null;
    check('same-day edit after day copy removes premature day/ copy on 412 so later next-day save preserves the late edit',
      raceC && raceC.status === 200 && rB.status === 412 && clearedBeforeRollover && rD && rD.status === 200 && bodyText(d.store, 'day/2026-11-12') === 'LATE EDIT',
      { raceC: raceC && raceC.status, rB: rB.status, clearedBeforeRollover, rD: rD && rD.status, day: bodyText(d.store, 'day/2026-11-12') });
  }
  { // 7. Concurrent next-day winner relies on day/2026-11-12 already created by loser: loser must NOT delete it on 412
    clock = Date.UTC(2026, 10, 12, 10, 0, 0);
    const d = make(), t = (await login(d)).token;
    const p0 = await (await putPlan(d, t, 'YESTERDAY PLAN', 'none', { savedAt: '2026-11-12T10:00:00.000Z', device: 'd-one' })).json();
    const origPut = d.bucket.put.bind(d.bucket);
    let raceA = null;
    d.bucket.put = async (key, value, opts) => {
      const res = await origPut(key, value, opts);
      if (key === 'day/2026-11-12' && res && !raceA) {
        d.bucket.put = origPut;
        raceA = await putPlan(d, t, 'TODAY A', p0.plan.etag, { savedAt: '2026-11-13T09:00:00.000Z', device: 'd-two' });
      }
      return res;
    };
    const rB = await putPlan(d, t, 'TODAY B', p0.plan.etag, { savedAt: '2026-11-13T10:00:00.000Z', device: 'd-three' });
    check('concurrent next-day write that loses putIf preserves day/ copy when winner is already on the new day',
      raceA && raceA.status === 200 && rB.status === 412 && bodyText(d.store, 'day/2026-11-12') === 'YESTERDAY PLAN' && bodyText(d.store, 'plan') === 'TODAY A',
      { raceA: raceA && raceA.status, rB: rB.status, day: bodyText(d.store, 'day/2026-11-12'), plan: bodyText(d.store, 'plan') });
  }
}

// A chef can read one restaurant's share of a saved plan. No grower actions,
// account list, other customer's quantities, cost or private notes travel.
{
  const { default: links } = await import('../js/cheflinks.js');
  const site = make();
  const farm = await login(site);
  const freshPlan = async (tag, rev) => (await (await putPlan(site, farm.token, tag, rev)).json()).plan.etag;
  let revision = await freshPlan('a saved plan', 'none');
  const plan = {
    settings: { farm: 'Test farm', year: 2027 },
    customers: [{ id: 'a', name: 'First', share: 40 }, { id: 'b', name: 'Second', share: 30 },
      { id: 'x', name: 'Not assigned' }],
    plantings: [{ cropId: 'basil', varietyId: 'green', amount: 10, date: 2, use: 'commercial' },
      { cropId: 'basil', varietyId: 'home', amount: 70, date: 2, use: 'personal' }],
    lrfNext: { buyerDemand: [{ buyerId: 'a', product: 'basil|lb', amount: 40, week: '2027-08-02' }] }
  };
  const engine = () => ({
    plan, crop: id => ({ id, name: 'Basil' }), cropColor: () => '',
    yieldOf: p => ({ set: true, price: 5, units: p.amount, unit: 'lb', pattern: 'once' }),
    variety: id => ({ id, name: id }), pickedOn: () => true, offGround: () => false,
    harvestFor: () => ({ unit: { value: 'lb' }, price: { value: 5 } }),
    calc: p => ({ b: {}, g: {}, harvestDays: 1, first: new Date(2027, 7, p.date), last: new Date(2027, 7, p.date) })
  });
  const state = { plan, engine: engine() };
  const readOrigin = async () => (await (await ask(site, 'state', { token: farm.token })).json()).chefOrigin;
  check('the chef page is optional', !await readOrigin());
  site.env.CHEF_ORIGIN = 'https://chef.example/unsupported';
  check('an invalid chef page is ignored', !await readOrigin());
  let service = 'https://sync.example';
  let page;
  const app = { state, sync: () => ({ chefBase: () => revision, chefOrigin: () => page }),
    linkService: () => ({ base: service, key: farm.token }) };
  const sendToFarm = (url, options) => worker.fetch(new Request(url, { ...options, headers: { ...options.headers, origin: SITE } }), site.env);
  const updates = links.connect(app, sendToFarm, () => { throw new Error('Publication failed.'); });
  check('the control is hidden until a chef page is configured', !updates.eligible(plan.customers[0]));
  site.env.CHEF_ORIGIN = 'https://chef.example/';
  page = await readOrigin();
  const before = JSON.stringify(plan);
  const initial = await (await updates.manage(plan.customers[0])).create();
  const other = await (await updates.manage(plan.customers[1])).create();
  check('links use the configured chef page', updates.eligible(plan.customers[0]) && initial.url.startsWith('https://chef.example/r/'));
  const tokenOf = link => link.url.split('/').at(-1);
  const feed = (link, prefix = '') => worker.fetch(new Request('https://sync/' + prefix + 'chef/s/' + tokenOf(link)), site.env);
  const getSheet = async link => (await (await feed(link)).json()).sheet;
  const sheet = await getSheet(initial);
  const week = sheet.mondays.indexOf('2027-08-02');
  const row = sheet.crops[0];
  const { default: inbox } = await import('../js/chefinbox.js');
  const { default: forecast } = await import('../js/forecast.js');
  const versionOf = async link => (await (await feed(link)).json()).version;
  const request = (link, version, items, id = crypto.randomUUID(), prefix = '') =>
    worker.fetch(new Request('https://sync/' + prefix + 'chef/s/' + tokenOf(link) + '/batches', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ version, items, id })
    }), site.env);
  const offer = { kind: 'amount', unit: 'lb', amount: 4, row: 'basil', variant: 'green', dates: ['2027-08-02'] };
  const more = { ...offer, kind: 'more', amount: 6 };
  const oldVersion = await versionOf(initial);
  const firstId = crypto.randomUUID();
  const first = [offer, more, { kind: 'suggest', text: 'Try shiso', picks: 'local' }];
  const send = (items, id) => request(initial, oldVersion, items, id);
  const sibling = await worker.fetch(new Request('https://lrf-plan-sync.test-account.workers.dev/state', {
    headers: { origin: SITE, authorization: 'Bearer ' + farm.token }
  }), { ...site.env, CHEF_ORIGIN: undefined });
  check('the default chef service belongs to the same Worker account',
    (await sibling.json()).chefOrigin === 'https://lrf-chef-link.test-account.workers.dev');
  check('the forecast inbox needs the farm login', (await ask(site, 'chef/requests')).status === 401);
  check('the inbox refuses an old copy of the farm plan', (await ask(site, 'chef/requests', {
    token: farm.token, headers: { 'x-lrf-base': 'stale' }
  })).status === 412);
  for (const [name, patch] of Object.entries({ type: { kind: 'order' }, unit: { unit: 'tray' }, product: { row: 'other' },
    week: { dates: ['2027-08-09'] }, duplicate: { dates: [...offer.dates, ...offer.dates] },
    variety: { variant: 'wrong' }, mix: { variant: '@mix' }, step: { amount: 0.7 }, share: { amount: 6 } })) {
    check('the link rejects an invalid ' + name, (await send([{ ...offer, ...patch }])).status === 400);
  }
  check('the share is shared by all varieties', (await send([offer, { ...offer, variant: '' }])).status === 400);
  check('an oversized confirmation is rejected', (await send([{ kind: 'suggest', text: 'z'.repeat(65536) }])).status === 413);
  check('the public planner endpoint cannot submit', (await ask(site, 'chef/s/' + tokenOf(initial) + '/batches',
    { method: 'POST', body: '{}' })).status !== 200);
  const startLog = site.log.length;
  const response = await send(first, firstId);
  const receipt = await response.json();
  check('a confirmed plan touches only its own link and drops unknown fields', response.ok &&
    !JSON.stringify(receipt).includes('local') && site.log.slice(startLog).every(x => x[1] === 'chef/links/' + tokenOf(initial) + '.json'), receipt);
  check('a retry returns the same receipt', (await (await send(first, firstId)).json()).version === receipt.version);
  check('an older edit cannot erase a newer plan', (await send([])).status === 412);
  check('another kitchen sees none of the first plan', !(await (await feed(other)).json()).batch);
  const second = [{ ...offer, amount: 3 }, { ...more, amount: 7 }];
  check('the second kitchen can ask for 7 lb against a 3 lb share', (await request(other, await versionOf(other), second)).ok);
  const received = await updates.inbox();
  check('the signed-in farm sees both plans without access links', received.batches.length === 2 &&
    !JSON.stringify(received.batches).includes(tokenOf(other)));
  const model = forecast.kept(state.engine, { use: 'commercial' });
  const sampleSupply = (m, r, w) => ({ available: forecast.sum(r.days, m.index(w.start), m.index(w.end)) });
  const compare = (entries = [], batches = received.batches) => inbox.compare(batches,
    { ...plan, lrfNext: { buyerDemand: entries } }, model, sampleSupply);
  const result = compare();
  const line = result.lines[0];
  check('4 + 3 planned, 6 + 7 wanted, 10 commercial, 3 short and one suggestion',
    result.lines.length === 1 && result.notes[0].text === 'Try shiso' && line.selected === 7 &&
    line.wanted === 13 && line.available === 10 && line.gap === 3 && line.attention.length === 1);
  const engineForReview = { ...state.engine, unitOf: () => 'lb' };
  const proposal = inbox.succession(line, engineForReview, () => true);
  check('succession targets only the gap for this Monday through Sunday',
    proposal.want === 3 && proposal.from === '2027-08-02' && proposal.to === '2027-08-08' && proposal.cropId === 'basil');
  check('no proposal for trays, a disabled crop, another unit or sufficient stock',
    !inbox.succession({ ...line, row: { ...line.row, group: 'micro' } }, engineForReview, () => true) &&
    !inbox.succession(line, engineForReview, () => false) &&
    !inbox.succession(line, { ...engineForReview, unitOf: () => 'each' }, () => true) &&
    !inbox.succession({ ...line, gap: 0 }, engineForReview, () => true));
  const order = { product: line.row.key, week: line.week.key, buyer: 'First', buyerId: 'a', amount: 4 };
  check('a smaller existing order is counted once and a larger one is preserved',
    compare([order]).lines[0].gap === 3 && compare([{ ...order, amount: 8 }]).lines[0].gap === 5);
  check('orders for other buyers are included and other weeks excluded',
    compare([{ ...order, buyer: 'Else', buyerId: 'c' }, { ...order, week: '2027-08-09' }]).lines[0].gap === 7);
  const spaced = inbox.compare(received.batches, { ...plan, customers: plan.customers.map(c => (c.id === 'a' ? { ...c, name: 'First Table' } : c)),
    lrfNext: { buyerDemand: [{ ...order, buyerId: 'name/first  table', buyer: 'first  table' }] } }, model, sampleSupply);
  check('an order under the kitchen’s name with two spaces is counted once with its plan', spaced.lines[0].gap === 3, spaced.lines[0]);
  check('a previous season never contributes', !compare([], received.batches.map(b => ({ ...b, year: '2026' }))).lines.length);
  check('the same submission cannot double demand', compare([], [...received.batches, ...received.batches]).lines[0].gap === 3);
  check('a replacement replaces the old amount, it does not add a second order',
    (await request(other, await versionOf(other), [{ ...offer, amount: 2 }])).ok &&
    compare([], (await updates.inbox()).batches).lines[0].wanted === 8);
  check('withdrawal removes only the selected plan',
    (await request(other, await versionOf(other), [])).ok && (await updates.inbox()).batches.length === 1);
  check('submission and review leave the saved plan alone', JSON.stringify(plan) === before);


  check('10 lb of commercial basil at 40% offers 4 lb despite 40 lb requested and 70 lb for home',
    row.weekly[week] === 4 && row.varieties.length === 1 && row.varieties[0].weeks.join() === String(week));
  check('a second restaurant gets 3 lb and an account without a share sees no offer',
    (await getSheet(other)).crops[0].weekly[week] === 3 && !links.buildSheet(plan, state.engine, 'x').crops.length);
  check('making links changes no plan record', JSON.stringify(plan) === before);
  check('a chef sees no other account', !JSON.stringify(sheet).includes('Second'));
  const readLog = site.log.length;
  await feed(initial);
  check('a public read touches only its own sheet', site.log.length === readLog + 1 && site.log[readLog][1] === 'chef/links/' + tokenOf(initial) + '.json');
  check('no public list and no unauthenticated publication', (await ask(site, 'chef/links')).status === 401 &&
    (await ask(site, 'chef/links/' + tokenOf(initial), { method: 'PUT', body: '{}' })).status === 401);
  site.env.SYNC_FARMS = JSON.stringify({ demo: 'fictional different farm' });
  check('the same chef link cannot be read from another farm', (await feed(initial, 'f/demo/')).status === 404);
  const put = (value, rev, promises) => ask(site, 'chef/links/' + tokenOf(initial),
    { method: 'PUT', token: farm.token, body: JSON.stringify({ sheet: value, promises }), headers: { 'x-lrf-base': rev } });
  const bad = structuredClone(sheet);
  bad.farm.note = 'private';
  bad.crops[0].cost = 'private';
  bad.crops[0].varieties[0].stock = 'private';
  bad.crops[0].varieties[0].price = 9.5;
  bad.customers = ['private'];
  check('the service rebuilds the sheet through an allowlist', (await put(bad, revision)).ok &&
    !JSON.stringify(await getSheet(initial)).includes('private'));
  const rebuiltVar = (await getSheet(initial)).crops[0].varieties[0];
  check('variety weekly shares and own price survive the sync service',
    Array.isArray(rebuiltVar.weekly) && rebuiltVar.weekly[week] === 4 && rebuiltVar.price === 9.5, rebuiltVar);
  const oldStyle = structuredClone(sheet);
  delete oldStyle.crops[0].varieties[0].weekly;
  delete oldStyle.crops[0].varieties[0].price;
  check('an old sheet without variety weekly or price still publishes cleanly',
    (await put(oldStyle, revision)).ok && (await getSheet(initial)).crops[0].varieties[0].weekly === undefined &&
    (await getSheet(initial)).crops[0].varieties[0].price === undefined);
  check('republishing variety figures restores them', (await put(sheet, revision)).ok &&
    (await getSheet(initial)).crops[0].varieties[0].weekly[week] === 4);
  for (const [label, patch] of [
    ['exceeding crop offer', v => { v.weekly[week] = 5; }],
    ['wrong weekly length', v => { v.weekly = [4]; }],
    ['non-zero outside listed weeks', v => { v.weekly[week + 1] = 1; }],
    ['non-positive variety price', v => { v.price = 0; }],
    ['null variety price', v => { v.price = null; }],
  ]) {
    const broken = structuredClone(sheet);
    patch(broken.crops[0].varieties[0]);
    check('sync service rejects variety ' + label, (await put(broken, revision)).status === 400 &&
      (await getSheet(initial)).crops[0].varieties[0].weekly[week] === 4);
  }
  check('a link cannot be retargeted to another restaurant', (await put(await getSheet(other), revision)).status === 409);
  bad.crops[0].varieties[0].weeks = [200];
  check('an impossible week leaves the current sheet in place', (await put(bad, revision)).status === 400 &&
    (await getSheet(initial)).crops[0].weekly[week] === 4);
  // A crop promised only so many weeks ahead (#1876). Its later weeks are likely: the kitchen is told no figure, and may ask for any.
  {
    const link = 'chef/links/' + tokenOf(initial) + '.json', before = site.store.get(link);
    const usual = await feed(initial).then(r => r.json()), stored = () => JSON.parse(new TextDecoder().decode(site.store.get(link).bytes));
    const was = clock, at = day => { clock = Date.parse(day); };
    const w1 = sheet.mondays.indexOf('2027-08-02'), w2 = w1 + 1, w3 = w1 + 2;
    const amounts = (a, b, c) => sheet.mondays.map((_, i) => i === w1 ? a : i === w2 ? b : i === w3 ? c : 0);
    const promised = structuredClone(sheet);
    Object.assign(promised.crops[0], { weekly: amounts(40, 77, 93) });
    promised.crops[0].varieties = [{ ...sheet.crops[0].varieties[0], id: 'green', weeks: [w1, w2, w3], weekly: amounts(40, 71, 83) }, { ...sheet.crops[0].varieties[0], id: 'red', weeks: [w2], weekly: amounts(0, 58, 0) }];
    promised.crops.push({ ...promised.crops[0], id: 'thyme', name: 'Thyme', varieties: [], weekly: amounts(5, 6, 7) });
    promised.trays = { mixes: [{ id: 'm_pea', name: 'Pea', photo: '', price: 8, weekly: amounts(3, 59, 61) }] };
    promised.kinds = ['veg', 'micro'];
    const farms = { basil: 2, m_pea: 1 };
    check('a sheet with a promise is published, and the service keeps its figures', (await put(promised, revision, farms)).ok && stored().crops[0].weekly[w3] === 93);
    for (const wrong of [{ basil: 0 }, { basil: 1.5 }, { basil: 54 }, { basil: '2' }, { basil: null }, { 'a crop': 2 }, [2], true, null]) {
      check('promises of ' + JSON.stringify(wrong) + ' are refused', (await put(promised, revision, wrong)).status === 400);
    }
    // The order service gets what the kitchen may see when the kitchen orders, and the farm's own figures when the farm reviews.
    let handed;
    site.env.ORDERS = { fetch: async (_, o) => { handed = JSON.parse(o.body).sheet; return Response.json({ ok: true }); } };
    await worker.fetch(new Request('https://sync/chef/s/' + tokenOf(initial) + '/orders', { method: 'POST', body: JSON.stringify({ input: { action: 'menu' } }) }), site.env);
    const kitchens = handed;
    await ask(site, 'orders', { method: 'POST', token: farm.token, headers: { 'x-lrf-base': revision }, body: JSON.stringify({ input: { action: 'offers', buyer: 'a', year: '2027' } }) });
    delete site.env.ORDERS;
    check('a kitchen cannot order from a likely week, and the farm still reviews the real amount', kitchens.crops[0].weekly[w3] === 0 && kitchens.crops[0].likely.includes(w3) && handed.crops[0].weekly[w3] === 93);
    at('2027-07-19T14:00:00Z');
    const seen = async () => (await (await feed(initial)).json());
    let got = await seen(), text = JSON.stringify(got.sheet), [crop, thyme] = got.sheet.crops, tray = got.sheet.trays.mixes[0];
    check('two weeks ahead has its amount, and the weeks after it are likely with no figure anywhere', crop.weekly[w1] === 40 && crop.likely.join() === [w2, w3].join() &&
      crop.weekly[w2] === 0 && crop.weekly[w3] === 0 && crop.ahead === 2 && !/\b(77|93|71|83|58)\b/.test(text), crop);
    check('a likely week still says which varieties it may have', crop.varieties[0].weeks.join() === [w1, w2, w3].join() && crop.varieties[1].weeks.join() === String(w2) &&
      crop.varieties[0].weekly[w1] === 40 && crop.varieties[1].weekly.every(q => q === 0));
    check('trays are promised by their own number of weeks', tray.likely?.join() === [w1, w2, w3].join() && tray.weekly.every(q => q === 0) && !/\b(59|61)\b/.test(text), tray);
    check('a crop with no promise shows every week beside one that has', thyme.weekly[w3] === 7 && !('likely' in thyme) && !('ahead' in thyme));
    const august = (date, amount, more = {}) => ({ ...offer, variant: '', dates: [date], amount, ...more });
    const sendNow = async items => request(initial, await versionOf(initial), items);
    const refused = await Promise.all([august('2027-08-02', 41), august('2027-08-23', 5), august('2027-08-09', 0.7), august('2027-08-16', 5, { variant: 'red' })].map(x => sendNow([x])));
    check('a promised week keeps its limit, and a likely one its step and its varieties; a week with no harvest is refused', refused.map(x => x.status).join() === '412,400,400,400', refused.map(x => x.status));
    check('a likely week takes more than the farm expects', (await sendNow([august('2027-08-09', 90)])).ok);
    const old = await seen();
    at('2027-07-26T03:59:00Z');
    check('the amount waits for midnight at the farm', (await seen()).sheet.crops[0].weekly[w2] === 0);
    at('2027-07-26T04:01:00Z');
    got = await seen();
    check('the amount comes on its day with no planner open, beside what the kitchen asked', got.sheet.crops[0].weekly[w2] === 77 && got.sheet.crops[0].varieties[1].weekly[w2] === 58 &&
      got.sheet.crops[0].likely.join() === String(w3) && got.batch.items[0].amount === 90 && got.version === old.version);
    check('a plan for another week goes through while the higher ask waits for its answer', (await sendNow([august('2027-08-09', 90), august('2027-08-16', 200)])).ok);
    const late = await sendNow([august('2027-08-09', 91), august('2027-08-16', 200)]);
    check('a page still open from before is told to read the amount, and nothing is saved', late.status === 412 && (await late.json()).changed && (await seen()).batch.items[0].amount === 90);
    check('the kitchen takes the promised amount and still asks for the rest', (await sendNow([august('2027-08-09', 77), august('2027-08-09', 13, { kind: 'more' })])).ok);
    check('an amount once taken cannot go back over the promise', (await sendNow([august('2027-08-09', 90)])).status === 412);
    at('2027-07-20T14:00:00Z');
    const red = august('2027-08-09', 30, { variant: 'red' });
    check('one week holds an ask for the crop and one for a variety', (await sendNow([august('2027-08-09', 60), red, august('2027-08-09', 6, { row: 'thyme' })])).ok);
    clock = was;
    const none = structuredClone(promised);
    none.crops[0].weekly[w2] = 0;
    none.crops[1].weekly[w2] = 2;
    none.crops[0].varieties = [{ ...none.crops[0].varieties[0], weeks: [w1, w3], weekly: amounts(40, 0, 83) }];
    check('the farm then has nothing that week', (await put(none, revision, farms)).ok && !(await seen()).sheet.crops[0].likely.includes(w2));
    const higher = await sendNow([august('2027-08-09', 61), red]), other = await sendNow([august('2027-08-09', 5, { variant: 'green' })]);
    check('a crop with no promise keeps its limit even for an ask made before', (await sendNow([august('2027-08-09', 6, { row: 'thyme' })])).status === 400);
    check('an ask for a week that ends with nothing stands as it was, and cannot grow or move to another variety', higher.status === 400 && other.status === 400 &&
      (await sendNow([august('2027-08-09', 60), red])).ok && (await seen()).batch.items[1].variantName === 'green', [higher.status, other.status]);
    check('lowering one line of the week and leaving the other is accepted, and so is taking all of it off', (await sendNow([august('2027-08-09', 20), red])).ok && (await sendNow([])).ok);
    check('once taken off it cannot be asked for again', (await sendNow([red])).status === 400);
    // A crop with one week of harvest stays on the sheet at nothing, with no variety left. Both kinds of ask stand on it.
    const gone = structuredClone(promised);
    Object.assign(gone.crops[0], { weekly: amounts(0, 0, 0), varieties: [] });
    const asks = [august('2027-08-09', 60), red, august('2027-08-09', 13, { kind: 'more' })];
    check('asks and extra asks stand on a crop that ends with no harvest at all, beside a new ask for another', (await put(promised, revision, farms)).ok && (await sendNow(asks)).ok &&
      (await put(gone, revision, farms)).ok && (await sendNow([...asks, august('2027-08-09', 5, { row: 'thyme' })])).ok && (await seen()).batch.items.length === 4);
    const say = async (picks, hearts) => worker.fetch(new Request('https://sync/chef/s/' + tokenOf(initial) + '/batches', { method: 'POST', body: JSON.stringify({ version: await versionOf(initial), choices: { picks, hearts } }) }), site.env);
    const told = async () => (await seen()).choices.map(x => [x.row, x.answer, x.varieties.map(v => v.id).join()].join(' ')).sort().join('; ');
    await put(promised, revision, farms);
    await say({ basil: 'yes' }, { basil: ['green'] });
    await put(gone, revision, farms);
    const kept = (await say({ basil: 'maybe', thyme: 'yes' }, {})).ok && await told(), silent = (await say({ thyme: 'no' }, {})).ok && await told();
    check('the varieties a kitchen liked stay through a crop with no harvest left', kept === 'basil maybe green; thyme yes ' && silent === 'basil  green; thyme no ', [kept, silent]);
    const grown = await Promise.all([[asks[0], { ...red, amount: 40 }], [asks[0], red, { ...asks[2], amount: 14 }]].map(sendNow));
    check('with nothing offered, a variety and an extra ask cannot grow either', grown.every(x => x.status === 400), grown.map(x => x.status));
    const each = structuredClone(promised);
    each.crops.push({ ...structuredClone(promised.crops[0]), id: 'basil__each', unit: 'each', varieties: [] });
    check('one promise covers a crop in every unit it is sold by', (await put(each, revision, farms)).ok && (await seen()).sheet.crops.find(c => c.id === 'basil__each').likely?.length === 3);
    // A planner page from before promises, still open on another device, publishes with no word of them.
    const without = structuredClone(promised);
    without.crops.shift();
    const hidden = async (link = initial) => { const { sheet: now } = await (await feed(link)).json(); return now.crops.find(c => c.id === 'basil').likely?.length === 3 && now.trays.mixes[0].likely?.length === 3 && !/\b(77|93|71|83|58|59|61)\b/.test(JSON.stringify(now)); };
    check('an older planner page cannot show the amounts held back', (await put(promised, revision)).ok && await hidden());
    check('nor a crop that was off this sheet when it was promised', (await put(without, revision, {})).ok && (await put(without, revision, farms)).ok && (await put(promised, revision)).ok && await hidden());
    check('nor by opening a paused link again', (await ask(site, 'chef/links/' + tokenOf(initial), { method: 'PUT', token: farm.token, headers: { 'x-lrf-base': revision }, body: JSON.stringify({ pause: true, version: await versionOf(initial) }) })).ok &&
      (await put(promised, revision)).ok && await hidden());
    const fresh = { url: 'https://chef.example/r/' + 'n'.repeat(43) };
    const made = await ask(site, 'chef/links/' + tokenOf(fresh), { method: 'PUT', token: farm.token, headers: { 'x-lrf-base': revision }, body: JSON.stringify({ create: true, sheet: { ...promised, restaurant: { id: 'n', name: 'New' } } }) });
    check('nor by a new link', made.ok && await hidden(fresh));
    site.store.delete('chef/links/' + tokenOf(fresh) + '.json');
    const stale = structuredClone(promised);
    stale.crops[0].ahead = 2;
    check('a planner that knows of promises can end one, and an older page does not bring it back', (await put(stale, revision, {})).ok &&
      (await seen()).sheet.crops[0].weekly[w3] === 93 && (await put(promised, revision)).ok &&
      (await seen()).sheet.crops[0].weekly[w3] === 93);
    check('with the promise gone the link reads as it did, to the letter', (await put(sheet, revision)).ok && JSON.stringify((await seen()).sheet) === JSON.stringify(usual.sheet));
    site.store.set(link, before);
    site.store.delete('chef/promises.json');
  }
  const past = revision;
  plan.plantings[0].date = 9;
  plan.plantings.push({ ...plan.plantings[0], date: 23 });
  for (let i = 0; i < 13; i++) plan.plantings.push({ ...plan.plantings[0], varietyId: 'new-' + i, amount: 1 });
  state.engine = engine();
  revision = await freshPlan('new date and new varieties', revision);
  await updates.publish();
  check('republishing preserves the plan on its original date',
    (await updates.inbox()).batches[0].batch.items[0].dates[0] === '2027-08-02');
  const movedOffer = { ...offer, dates: ['2027-08-09'], variant: '@mix' };
  const mixVersion = await versionOf(initial);
  check('mixed and named quantities draw from one share', (await request(initial, mixVersion,
    [movedOffer, { ...movedOffer, variant: 'green', amount: 6 }])).status === 400);
  check('a mix and named variety are accepted within the same 9 lb share', (await request(initial, mixVersion,
    [movedOffer, { ...movedOffer, variant: 'green', amount: 5 }])).ok);
  const changed = (await getSheet(initial)).crops[0];
  check('one saved change moves the harvest, keeps a gap and includes the thirteenth addition',
    changed.weekly[week] === 0 && changed.weekly[week+1] === 9 && !changed.weekly[week+2] &&
    changed.varieties.length === 14 && changed.varieties.some(v => v.id === 'new-12' && v.weeks.join() === String(week+1)) && changed.varieties.find(v => v.id === 'green').weeks.join() === [week+1,week+3].join());
  check('a stale device cannot overwrite the new dates', (await put(sheet, past)).status === 412);
  check('the other link gets its own updated quantity', (await getSheet(other)).crops[0].weekly[week+1] === 6.5);
  service = 'https://sync.example/f/demo';
  let refused = false;
  try { await initial.withdraw(); } catch (_) { refused = true; }
  check('a dialog for the original farm cannot withdraw on a different farm', refused && (await feed(initial)).ok);
  service = 'https://sync.example';
  await initial.withdraw();
  check('a dialog opened before another save still withdraws its link', (await feed(initial)).status === 410);
  check('withdrawn links disappear from the inbox and reject late submissions',
    !(await updates.inbox()).batches.length && (await request(initial, mixVersion, [movedOffer])).status === 410);
  check('withdrawal survives a late update', (await feed(initial)).status === 410 && (await put(sheet, revision)).status === 410);
  plan.plantings.length = 0;
  state.engine = engine();
  revision = await freshPlan('harvest removed', revision);
  await updates.publish();
  check('removing the final harvest clears stale availability', (await getSheet(other)).crops.length === 0);
  // Go through the real sync client and its event, including an unsaved local change.
  const { default: syncClient } = await import('../js/sync.js');
  let content = 'local-1';
  let mode = 'plan';
  const host = {
    mode: () => mode, device: () => 'test-device', loads: () => 1, key: () => content,
    extrasKey: () => 'no-photos', extras: async () => ({}),
    payload: async () => ({ key: content, text: JSON.stringify(plan), savedAt: new Date().toISOString(),
      year: 2027, plantings: plan.plantings.length, waiting: 0 })
  };
  const settings = JSON.stringify({ base: revision, url: 'https://sync.example', key: content, token: farm.token, extrasKey: 'no-photos' });
  const sync = syncClient.create(host, {
    supported: true, fetch: sendToFarm, storage: { get: () => settings, set: () => {} }
  });
  await sync.start();
  check('a synced restaurant page gets the saved revision', sync.chefBase() === revision && sync.chefOrigin() === page);
  mode = 'sample';
  check('a sample cannot publish', !sync.chefBase());
  mode = 'plan';
  let resolveSaved;
  const saved = new Promise(resolve => { resolveSaved = resolve; });
  const live = links.connect({ state, sync: () => sync, linkService: sync.linkService },
    async (...args) => {
      const response = await sendToFarm(...args);
      if (args[1].method === 'PUT' && response.ok) resolveSaved(true);
      return response;
    }, () => resolveSaved(false));
  sync.on(() => live.schedule(1));
  plan.plantings.push({ cropId: 'basil', varietyId: 'purple', amount: 20, date: 16, use: 'commercial' });
  state.engine = engine();
  content = 'local-2';
  check('a local edit does not publish', !sync.chefBase() && !(await getSheet(other)).crops.length);
  await sync.run('change');
  let timer;
  const sent = await Promise.race([saved, new Promise(resolve => { timer = setTimeout(() => resolve(false), 2500); })]);
  clearTimeout(timer);
  check('cloud save alone republishes a changed harvest to a linked restaurant',
    sent && (await getSheet(other)).crops[0]?.weekly[week+2] === 6);
  const temporarilyMissing = plan.customers.splice(1, 1)[0];
  state.engine = engine();
  revision = await freshPlan('customer missing', sync.chefBase());
  await updates.publish();
  check('a removed account leaves no offer behind', (await feed(other)).status === 410);
  plan.customers.push(temporarilyMissing);
  state.engine = engine();
  revision = await freshPlan('same customer restored', revision);
  await updates.publish();
  check('a temporary pause does not destroy the original link', (await getSheet(other)).crops[0]?.weekly[week+2] === 6);
  const original = await updates.manage(temporarilyMissing);
  check('a second lookup keeps the existing link', original.url === other.url);
  // The interview's answers reach the farm as preferences, apart from amounts, and outlast a plan change.
  const otherRequests = async () => (await ask(site, 'chef/requests', { token: farm.token, headers: { 'x-lrf-base': revision } })).json();
  const choose = (data) => worker.fetch(new Request('https://sync/chef/s/' + tokenOf(other) + '/batches', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data)
  }), site.env);
  const liked = (await getSheet(other)).crops[0];
  const answersFor = answer => ({ picks: { [liked.id]: answer, 'not-on-sheet': 'yes' }, hearts: { [liked.id]: [liked.varieties[0].id, 'not-real'] } });
  const batchBefore = JSON.stringify((await (await feed(other)).json()).batch);
  const startVersion = await versionOf(other);
  const kept = await (await choose({ choices: answersFor('yes'), version: startVersion })).json();
  const shown = (await otherRequests()).choices.find(c => c.restaurant.id === 'b');
  check('interview answers reach the farm with names from its own sheet, and nothing the sheet does not hold',
    kept.saved && kept.version !== startVersion && shown?.items.length === 1 && shown.items[0].answer === 'yes' && shown.items[0].name === liked.name &&
    shown.items[0].varieties.length === 1 && !/not-on-sheet|not-real/.test(JSON.stringify(shown)), shown);
  check('interview answers are not demand and leave the sent plan as it was',
    JSON.stringify((await (await feed(other)).json()).batch) === batchBefore);
  check('the same answers again change nothing', (await (await choose({ choices: answersFor('yes'), version: startVersion })).json()).version === kept.version);
  check('answers from an old sheet wait for a fresh read', (await choose({ choices: answersFor('no'), version: startVersion })).status === 412 &&
    (await otherRequests()).choices.find(c => c.restaurant.id === 'b').items[0].answer === 'yes');
  check('answers that are not Yes, Maybe or No are refused', (await choose({ choices: answersFor('<b>'), version: kept.version })).status === 400 &&
    (await choose({ choices: 'yes', version: kept.version })).status === 400);
  const away = structuredClone(await getSheet(other)); away.crops[0].id = 'another-crop';
  const putAway = (sheet, version) => ask(site, 'chef/links/' + tokenOf(other), { method: 'PUT', token: farm.token,
    headers: { 'x-lrf-base': revision }, body: JSON.stringify({ sheet, version }) });
  const home = await getSheet(other);
  const moved = await (await putAway(away, kept.version)).json();
  const during = await (await choose({ choices: { picks: { 'another-crop': 'no' }, hearts: {} }, version: moved.version })).json();
  check('a crop off the sheet for now keeps its last answer', during.saved &&
    (await otherRequests()).choices.find(c => c.restaurant.id === 'b').items.map(x => x.row + ':' + x.answer).join() === 'another-crop:no,' + liked.id + ':yes');
  await putAway(home, during.version);
  check('another kitchen never sees them', !(await (await feed(initial)).json()).choices);
  // A planning sheet can include a crop without a harvest or share. Keep its
  // conversation independent from the live receipt, even across a switch back.
  const previousSheet = await getSheet(other);
  const planning = { ...previousSheet, crops: [], planning: { mode: 'library', catalog: [
    { name: 'Shiso', kind: 'veg', scheduled: false, varieties: ['Green'], cost: 500, ownerNotes: 'private' }
  ] } };
  const configure = (data, version) => ask(site, 'chef/links/' + tokenOf(other), {
    method: 'PUT', token: farm.token, headers: { 'x-lrf-base': revision }, body: JSON.stringify({ ...data, version })
  });
  const setup = { mode: 'library', kinds: ['veg'], hidden: ['hidden-crop'] };
  const planningChange = { sheet: planning, setup };
  const beforeSetup = await versionOf(other);
  const originalReceipt = (await (await feed(other)).json()).batch;
  check('planning cannot include live stock', (await configure({ sheet: { ...previousSheet, planning: planning.planning }, setup }, beforeSetup)).status === 400);
  check('library scope is explicit', (await configure({ ...planningChange, setup: { ...setup, mode: 'planned' } }, beforeSetup)).status === 400);
  check('the same address changes to planning', (await configure(planningChange, beforeSetup)).ok);
  const planningPage = await (await feed(other)).json();
  check('planning exposes only labels, no costs, filters or previous plan',
    planningPage.sheet.planning.catalog[0].varieties[0] === 'Green' && !planningPage.batch &&
    !/cost|hidden-crop|private/.test(JSON.stringify(planningPage)));
  check('an old app cannot undo a planning switch', (await configure({ sheet: previousSheet })).status === 412);
  check('interview answers survive a new sheet, are not shown on a planning page and are not taken there',
    (await otherRequests()).choices.some(c => c.restaurant.id === 'b' && c.items.some(x => x.row === liked.id && x.answer === 'yes')) && !planningPage.choices &&
    (await choose({ choices: answersFor('no'), version: planningPage.version })).status === 409);
  check('no live plan changes while planning', (await request(other, planningPage.version, [])).status === 409);
  const noteFromChef = { id: crypto.randomUUID(), version: planningPage.version, side: 'farm', note: 'Shiso · September · 6 lb per week' };
  const note = data => worker.fetch(new Request('https://sync/chef/s/' + tokenOf(other) + '/batches', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data)
  }), site.env);
  const savedNote = await (await note(noteFromChef)).json();
  check('a retry cannot double a note or impersonate the farm', savedNote.notes[0].side === 'chef' &&
    (await (await note(noteFromChef)).json()).notes.length === 1);
  check('stale replies require a fresh read', (await configure({ note: 'Late', id: crypto.randomUUID() }, planningPage.version)).status === 412);
  check('the farm can answer in the same thread', (await configure({ note: 'We can trial this.', id: crypto.randomUUID() }, savedNote.version)).ok);
  const threads = await (await ask(site, 'chef/requests', { token: farm.token, headers: { 'x-lrf-base': revision } })).json();
  check('planning notes reach the farm separately from demand and contain no access link',
    !threads.batches.length && threads.conversations[0].notes[1].side === 'farm' && !JSON.stringify(threads).includes(tokenOf(other)));
  check('switching back restores the receipt and retains the conversation',
    (await configure({ sheet: previousSheet, setup: { ...setup, mode: 'live' } }, await versionOf(other))).ok &&
    (await (await feed(other)).json()).batch?.id === originalReceipt.id && (await (await feed(other)).json()).notes.length === 2);
  revision = null;
  await original.withdraw();
  check('a local edit waiting for sync cannot prevent withdrawal', (await feed(other)).status === 410);

  // Two-unit crop rows stay distinct through publish, chef submission and inbox comparison (#831),
  // and non-basil lb herbs use the 0.5 lb minimum (#837).
  const multiPlan = {
    settings: { farm: 'Test farm', year: 2027 },
    customers: [{ id: 'a', name: 'First', share: 50 }],
    plantings: [
      { cropId: 'eggplant_asian', varietyId: 'long', amount: 10, date: 2, use: 'commercial', unit: 'lb' },
      { cropId: 'eggplant_asian', varietyId: 'mini', amount: 8, date: 2, use: 'commercial', unit: 'pint' },
      { cropId: 'parsley', varietyId: 'flat', amount: 1.2, date: 2, use: 'commercial', unit: 'lb' }
    ]
  };
  const multiEngine = {
    plan: multiPlan,
    crop: id => id === 'parsley' ? { id, name: 'Parsley', family: 'Umbel', baseUnit: 'lb' } : { id, name: 'Asian eggplant', family: 'Solanaceae', baseUnit: 'lb' },
    unitOf: c => c.baseUnit,
    cropColor: () => '',
    yieldOf: p => ({ set: true, price: p.unit === 'pint' ? 6 : 5, units: p.amount, unit: p.unit, pattern: 'once' }),
    variety: id => ({ id, name: id }),
    pickedOn: () => true, offGround: () => false,
    harvestFor: (id, vid) => vid === 'mini' ? { unit: { value: 'pint' }, price: { value: 6 } } : { unit: { value: 'lb' }, price: { value: 5 } },
    calc: p => ({ b: {}, g: {}, harvestDays: 1, first: new Date(2027, 7, p.date), last: new Date(2027, 7, p.date) })
  };
  revision = await freshPlan('two-unit crop and lb herb', sync.chefBase());
  const multiState = { plan: multiPlan, engine: multiEngine };
  const multiUpdates = links.connect({
    state: multiState,
    sync: () => ({ chefBase: () => revision, chefOrigin: () => page }),
    linkService: () => ({ base: 'https://sync.example', key: farm.token })
  }, sendToFarm, () => { throw new Error('Publication failed.'); });
  const multiLink = await (await multiUpdates.manage(multiPlan.customers[0])).create();
  const multiSheet = await getSheet(multiLink);
  const pintCrop = multiSheet.crops.find(c => c.id === 'eggplant_asian__pint' && c.unit === 'pint');
  const lbCrop = multiSheet.crops.find(c => c.id === 'eggplant_asian' && c.unit === 'lb');
  const parsleyCrop = multiSheet.crops.find(c => c.id === 'parsley' && c.unit === 'lb');
  const multiWeek = multiSheet.mondays.indexOf('2027-08-02');
  check('a crop sold in two units publishes distinct ids and lb herbs keep the 0.5 lb minimum',
    Boolean(lbCrop && pintCrop && parsleyCrop) && parsleyCrop.min === 0.5 && parsleyCrop.weekly[multiWeek] === 0.5);
  const pintReq = [{ kind: 'amount', row: 'eggplant_asian__pint', variant: 'mini', unit: 'pint', dates: ['2027-08-02'], amount: 3 }];
  const pintSent = await request(multiLink, await versionOf(multiLink), pintReq);
  const multiModel = forecast.kept(multiEngine, { use: 'commercial' });
  const multiInbox = inbox.compare((await multiUpdates.inbox()).batches, multiPlan, multiModel, sampleSupply);
  check('chef requests for a second-unit row validate and match the right row in Chef inbox',
    pintSent.ok && multiInbox.lines.length === 1 && multiInbox.lines[0].row.unit === 'pint' && multiInbox.lines[0].wanted === 3);
  await multiLink.withdraw();

  // #908: friend farms (/f/<slug>) never receive chefOrigin or reach /chef/links* or /chef/requests,
  // while owner root and public /chef/s/<token> stay working; client cheflinks rejects /f/ and absent chefOrigin.
  const isoSite = make();
  const MEADOW_PASS = 'meadow chef gate pass';
  isoSite.env.SYNC_FARMS = JSON.stringify({ meadow: MEADOW_PASS });
  isoSite.env.CHEF_ORIGIN = 'https://chef.example/';
  const ownerTok = (await login(isoSite)).token;
  const meadowTok = (await (await ask(isoSite, 'f/meadow/login', { method: 'POST', body: JSON.stringify({ key: MEADOW_PASS }) })).json()).token;
  const ownerRev = (await (await putPlan(isoSite, ownerTok, 'OWNER PLAN', 'none')).json()).plan.etag;
  const meadowRev = (await (await ask(isoSite, 'f/meadow/plan', {
    method: 'PUT', token: meadowTok, body: 'MEADOW PLAN',
    headers: { 'x-lrf-base': 'none', 'x-lrf-meta': metaHeader({ savedAt: new Date(clock).toISOString(), device: 'd-meadow', plantings: 1 }) }
  })).json()).plan.etag;
  const ownerState = await (await ask(isoSite, 'state', { token: ownerTok })).json();
  const meadowState = await (await ask(isoSite, 'f/meadow/state', { token: meadowTok })).json();
  const siblingMeadow = await worker.fetch(new Request('https://lrf-plan-sync.test-account.workers.dev/f/meadow/state', {
    headers: { origin: SITE, authorization: 'Bearer ' + meadowTok }
  }), { ...isoSite.env, CHEF_ORIGIN: undefined });
  const siblingMeadowBody = await siblingMeadow.json();
  const siblingOwner = await worker.fetch(new Request('https://lrf-plan-sync.test-account.workers.dev/state', {
    headers: { origin: SITE, authorization: 'Bearer ' + ownerTok }
  }), { ...isoSite.env, CHEF_ORIGIN: undefined });
  const siblingOwnerBody = await siblingOwner.json();
  check('friend farm /state omits chefOrigin under explicit CHEF_ORIGIN and sibling workers.dev fallback while owner root keeps it',
    ownerState.chefOrigin === 'https://chef.example' && !Object.hasOwn(meadowState, 'chefOrigin') &&
    siblingOwnerBody.chefOrigin === 'https://lrf-chef-link.test-account.workers.dev' && !Object.hasOwn(siblingMeadowBody, 'chefOrigin'),
    { ownerState: ownerState.chefOrigin, meadowHas: Object.hasOwn(meadowState, 'chefOrigin'), siblingOwner: siblingOwnerBody.chefOrigin, siblingMeadowHas: Object.hasOwn(siblingMeadowBody, 'chefOrigin') });

  const rootState = async OWN_FARM_SAVES_ITSELF => (await worker.fetch(new Request('https://sync.example/state', { headers: { origin: SITE, authorization: 'Bearer ' + ownerTok } }), { ...isoSite.env, OWN_FARM_SAVES_ITSELF })).json();
  const levels = [ownerState.itself, meadowState.itself, (await rootState('0')).itself, (await rootState('')).itself, (await rootState('1')).itself];
  check('a farm at its own address saves itself; the one at the root only where its setting is "1"', JSON.stringify(levels) === '[0,1,0,0,1]', levels);

  const carrotPlan = {
    settings: { farm: 'Test farm', year: 2027 },
    customers: [{ id: 'hb', name: 'Harbor Bistro', share: 40 }],
    plantings: [{ cropId: 'carrots', varietyId: 'napoli', amount: 20, date: 2, use: 'commercial' }]
  };
  const carrotEngine = {
    plan: carrotPlan,
    crop: id => ({ id, name: 'Carrots' }),
    unitOf: () => 'lb',
    cropColor: () => '',
    yieldOf: p => ({ set: true, price: 4, units: p.amount, unit: 'lb', pattern: 'once' }),
    variety: id => ({ id, name: 'Napoli' }),
    pickedOn: () => true, offGround: () => false,
    harvestFor: () => ({ unit: { value: 'lb' }, price: { value: 4 } }),
    calc: p => ({ b: {}, g: {}, harvestDays: 1, first: new Date(2027, 7, p.date), last: new Date(2027, 7, p.date) })
  };
  const carrotSend = (url, options) => worker.fetch(new Request(url, { ...options, headers: { ...options.headers, origin: SITE } }), isoSite.env);
  const ownerLinks = links.connect({
    state: { plan: carrotPlan, engine: carrotEngine },
    sync: () => ({ chefBase: () => ownerRev, chefOrigin: () => ownerState.chefOrigin }),
    linkService: () => ({ base: 'https://sync.example', key: ownerTok })
  }, carrotSend, () => { throw new Error('Owner publication failed.'); });
  const ownerLink = await (await ownerLinks.manage(carrotPlan.customers[0])).create();
  const ownerToken = ownerLink.url.split('/').at(-1);
  const ownerPublic = await worker.fetch(new Request('https://sync/chef/s/' + ownerToken), isoSite.env);
  const ownerPublicBody = await ownerPublic.json();
  const carrotWeek = ownerPublicBody.sheet.mondays.indexOf('2027-08-02');
  const chefSubmitOk = await worker.fetch(new Request('https://sync/chef/s/' + ownerToken + '/batches', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id: crypto.randomUUID(), version: ownerPublicBody.version,
      items: [{ kind: 'amount', row: 'carrots', variant: 'napoli', unit: 'lb', dates: ['2027-08-02'], amount: 8 }] })
  }), isoSite.env);
  const ownerInboxRes = await ownerLinks.inbox();
  check('owner root keeps 40% of 20 lb carrots (8 lb) on public /chef/s/<token> and in Chef inbox',
    ownerPublic.ok && ownerPublicBody.sheet.crops[0].weekly[carrotWeek] === 8 && chefSubmitOk.ok &&
    ownerInboxRes.batches.length === 1 && ownerInboxRes.batches[0].batch.items[0].amount === 8,
    { weekly: ownerPublicBody.sheet.crops[0]?.weekly[carrotWeek], submit: chefSubmitOk.status, batches: ownerInboxRes.batches.length });

  const sampleToken = 'm'.repeat(43);
  const meadowChefGets = await Promise.all([
    ask(isoSite, 'f/meadow/chef/links', { token: meadowTok }),
    ask(isoSite, 'f/meadow/chef/links/' + sampleToken, {
      method: 'PUT', token: meadowTok, headers: { 'x-lrf-base': meadowRev },
      body: JSON.stringify({ sheet: ownerPublicBody.sheet, create: true })
    }),
    ask(isoSite, 'f/meadow/chef/links/' + ownerToken, { method: 'DELETE', token: meadowTok }),
    ask(isoSite, 'f/meadow/chef/requests', { token: meadowTok, headers: { 'x-lrf-base': meadowRev } })
  ]);
  const meadowChefKeys = [...isoSite.store.keys()].filter(k => k.startsWith('farms/meadow/chef/'));
  const unauthKnown = (await ask(isoSite, 'f/meadow/chef/links')).status;
  const unauthUnset = (await ask(isoSite, 'f/nobody/chef/links')).status;
  check('friend farm /chef/links* and /chef/requests return 404 without writing bucket keys or disturbing owner links',
    meadowChefGets.every(res => res.status === 404) && meadowChefKeys.length === 0 &&
    (await worker.fetch(new Request('https://sync/chef/s/' + ownerToken), isoSite.env)).status === 200 &&
    unauthKnown === 401 && unauthUnset === 401,
    { statuses: meadowChefGets.map(x => x.status), meadowChefKeys, unauthKnown, unauthUnset });

  const legacyToken = 'L'.repeat(43);
  const legacyKey = 'farms/meadow/chef/links/' + legacyToken + '.json';
  const legacyPut = await isoSite.bucket.put(legacyKey, JSON.stringify(ownerPublicBody.sheet), {
    customMetadata: { account: 'hb', year: '2027', base: meadowRev },
    httpMetadata: { contentType: 'application/json' }
  });
  const legacyReadBinding = await worker.fetch(new Request('https://sync/f/meadow/chef/s/' + legacyToken), isoSite.env);
  const legacyReadSite = await ask(isoSite, 'f/meadow/chef/s/' + legacyToken);
  const legacySubmit = await worker.fetch(new Request('https://sync/f/meadow/chef/s/' + legacyToken + '/batches', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id: crypto.randomUUID(), version: legacyPut.etag,
      items: [{ kind: 'amount', row: 'carrots', variant: 'napoli', unit: 'lb', dates: ['2027-08-02'], amount: 8 }] })
  }), isoSite.env);
  const legacyAfter = await (await isoSite.bucket.get(legacyKey)).json();
  check('a pre-existing friend-farm chef link returns 404 on public read and batch submit without modifying it',
    legacyReadBinding.status === 404 && legacyReadSite.status === 404 && legacySubmit.status === 404 && !legacyAfter._batch,
    { readBinding: legacyReadBinding.status, readSite: legacyReadSite.status, submit: legacySubmit.status, hasBatch: !!legacyAfter._batch });
  await isoSite.bucket.delete(legacyKey);

  let friendCalls = 0;
  const countSend = async () => { friendCalls++; return Response.json({}); };
  const friendPathLinks = links.connect({
    state: { plan: carrotPlan, engine: carrotEngine },
    sync: () => ({ chefBase: () => meadowRev, chefOrigin: () => 'https://chef.example' }),
    linkService: () => ({ base: 'https://sync.example/f/meadow', key: meadowTok })
  }, countSend, () => {});
  let friendInboxFailed = false;
  let friendManageFailed = false;
  try { await friendPathLinks.inbox(); } catch (_) { friendInboxFailed = true; }
  try { await friendPathLinks.manage(carrotPlan.customers[0]); } catch (_) { friendManageFailed = true; }
  const friendPublishRes = await friendPathLinks.publish();
  check('cheflinks rejects /f/<slug> friend farm paths even when chefOrigin is present',
    !friendPathLinks.available() && !friendPathLinks.eligible(carrotPlan.customers[0]) &&
    friendInboxFailed && friendManageFailed && friendPublishRes === false && friendCalls === 0,
    { avail: friendPathLinks.available(), friendInboxFailed, friendManageFailed, friendPublishRes, friendCalls });

  const flaggedFriendLinks = links.connect({
    state: { plan: carrotPlan, engine: carrotEngine },
    friendsFarm: () => true,
    sync: () => ({ chefBase: () => ownerRev, chefOrigin: () => 'https://chef.example' }),
    linkService: () => ({ base: 'https://sync.example', key: ownerTok })
  }, countSend, () => {});
  check('cheflinks rejects when app.friendsFarm() is true',
    !flaggedFriendLinks.available() && !flaggedFriendLinks.eligible(carrotPlan.customers[0]) &&
    (await flaggedFriendLinks.publish()) === false && friendCalls === 0);

  const noOriginLinks = links.connect({
    state: { plan: carrotPlan, engine: carrotEngine },
    friendsFarm: () => false,
    sync: () => ({ chefBase: () => ownerRev, chefOrigin: () => '' }),
    linkService: () => ({ base: 'https://sync.example', key: ownerTok })
  }, countSend, () => {});
  let noOriginInboxFailed = false;
  try { await noOriginLinks.inbox(); } catch (_) { noOriginInboxFailed = true; }
  check('cheflinks stays unavailable when chefOrigin is absent',
    noOriginLinks.owner() && !noOriginLinks.available() && !noOriginLinks.eligible(carrotPlan.customers[0]) &&
    noOriginInboxFailed && (await noOriginLinks.publish()) === false && friendCalls === 0);

  const ownerSecondWindow = links.connect({
    state: { plan: carrotPlan, engine: carrotEngine },
    friendsFarm: () => false,
    windowState: () => 'window',
    sync: () => ({ chefBase: () => null, chefOrigin: () => '' }),
    linkService: () => ({ base: 'https://sync.example', key: ownerTok })
  }, countSend, () => {});
  const friendSecondWindow = links.connect({
    state: { plan: carrotPlan, engine: carrotEngine },
    friendsFarm: () => true,
    windowState: () => 'window',
    sync: () => ({ chefBase: () => null, chefOrigin: () => '' }),
    linkService: () => ({ base: 'https://sync.example/f/meadow', key: meadowTok })
  }, countSend, () => {});
  check('cheflinks reports owner second window as waiting on another window, never on a friend farm',
    ownerSecondWindow.owner() && !ownerSecondWindow.available() && /another window.*Use this window instead/.test(ownerSecondWindow.waiting()) &&
    !friendSecondWindow.owner() && !friendSecondWindow.available() && !/another window/.test(friendSecondWindow.waiting()),
    { owner: ownerSecondWindow.owner(), ownerMsg: ownerSecondWindow.waiting(), friend: friendSecondWindow.owner(), friendMsg: friendSecondWindow.waiting() });
  await ownerLink.withdraw();
}

// ── the next seven days' jobs, for the widget on the grower's own iPhone ──
{
  clock = Date.UTC(2027, 6, 27, 15, 2, 0);
  const s = make(), owner = (await login(s)).token, told = async r => { const text = await r.text(); let v = {}; try { v = JSON.parse(text); } catch (_) { /* no answer in words */ } return { status: r.status, head: r.headers, text, ...v }; };
  const boss = async (path, method = 'GET', body, headers) => told(await ask(s, path, { method, token: owner, body, headers }));
  const dayAt = i => new Date(Date.UTC(2027, 6, 27 + i)).toISOString().slice(0, 10);
  const page = (jobs, more = {}) => ({ v: 1, made: new Date(clock).toISOString(), days: Array.from({ length: 7 }, (_, i) => ({ day: dayAt(i), jobs: i ? [] : jobs })), ...more });
  const pick = { name: 'Pick salad mix', n: '18', unit: 'lb', place: 'South garden 3 and 4', state: 'todo' }, basil = { name: 'Sow basil', n: '6', unit: 'trays', place: 'Nursery', state: 'late', since: '2027-07-25' };
  const sendDay = (value, etag) => boss('farmday/record', 'PUT', typeof value === 'string' ? value : JSON.stringify(value), { 'x-lrf-base': etag });
  // as Claude's servers ask: no website is named
  const claude = async (key, body, { origin = '', method = 'POST', headers = {}, path = 'farmday/mcp' } = {}) => told(await ask(s, path, { method, origin, token: key, body: method === 'GET' ? undefined : typeof body === 'string' ? body : JSON.stringify(body), headers }));
  const old = (name, params, id = 1) => ({ jsonrpc: '2.0', id, method: name, ...(params ? { params } : {}) });
  const CALL = old('tools/call', { name: 'farm_day', arguments: {} }), META = v => ({ 'io.modelcontextprotocol/protocolVersion': v, 'io.modelcontextprotocol/clientCapabilities': {} });
  const alone = (key, name, params = {}, { v = '2026-07-28', headers = {} } = {}) => claude(key, old(name, { ...params, _meta: META(v) }), { headers: { 'mcp-protocol-version': v, 'mcp-method': name, ...(params.name ? { 'mcp-name': params.name } : {}), ...headers } });
  const plan = (await (await putPlan(s, owner, 'THE WHOLE PLAN, PRICES AND ALL', 'none', { m: 5 })).json()).plan.etag;

  check('the page of jobs is off until it is turned on, and none is kept', (await boss('farmday')).on === false && (await sendDay(page([pick]), plan)).status === 409 && !s.store.has('farmday/record') && (await claude('d1.' + 'A'.repeat(43), CALL)).status === 401);
  const { key } = await boss('farmday', 'POST');
  const stored = () => [...s.store.values()].map(x => new TextDecoder().decode(x.bytes) + JSON.stringify(x.customMetadata)).join('\n');
  check('turned on, its key is told once and not kept', /^d1\.[A-Za-z0-9_-]{43}$/.test(key) && !stored().includes(key.slice(3)) && (await boss('farmday')).on === true && !(await boss('farmday')).text.includes(key.slice(3)));
  let r = await claude(key, CALL);
  check('before a page has come it says so, and is no fault of the connector', r.status === 200 && r.result.isError === true && /not sent/.test(r.result.content[0].text), r);

  // what is kept of a page
  const PRIVATE = { price: 9.75, kitchens: ['Chef Marguerite'], note: 'The gate code is 4417', who: 'Maya' };
  r = await sendDay({ ...page([{ ...pick, ...PRIVATE }, basil]), farm: '12 Private Road', days: page([{ ...pick, ...PRIVATE }, basil]).days.map(d => ({ ...d, note: 'gate' })) }, plan);
  const kept = JSON.parse(new TextDecoder().decode(s.store.get('farmday/record').bytes));
  check('a page is written again field by field: nothing a device adds to it is kept', r.status === 200 && JSON.stringify(kept) === JSON.stringify(page([pick, basil])) && !/9\.75|Marguerite|gate|4417|Maya|Private/.test(stored()), kept);
  r = await claude(key, CALL);
  check('its key gives the page, as text and as figures', r.status === 200 && JSON.stringify(r.result.structuredContent) === JSON.stringify(kept) && r.result.content[0].text === JSON.stringify(kept) && r.result.isError === false && !r.head.get('access-control-allow-origin') && !r.head.get('x-lrf-token'), r);
  const more = page([{ ...pick, crop: 'Salad mix', by: '13:00', inside: false }, basil]);
  more.days[0] = { day: more.days[0].day, out: '13:00', jobs: more.days[0].jobs };
  r = await sendDay({ ...more, days: more.days.map(d => ({ ...d, stops: ['Dune House'] })) }, plan);
  check('a job\'s crop, its hour and its roof are kept, and of the deliveries only the hour of the first', r.status === 200 && JSON.stringify((await claude(key, CALL)).result.structuredContent) === JSON.stringify(more) && !/Dune/.test(stored()), r);
  const on = async day => (await claude(key, { ...CALL, params: { ...CALL.params, arguments: { day } } })).result;
  {
    const [first, second, third] = more.days.map(d => d.day), job = (name, state, extra = {}) => ({ ...pick, name, state, ...extra }), mixed = { ...more, days: more.days.map((d, i) => ({ day: d.day, jobs: i === 0 ? [job('Sow basil', 'todo', { due: first }), job('Lower the tomatoes', 'todo', { due: '' }), job('Fix the gutter', 'todo', { due: third }), job('Pick chard', 'todo', { by: '13:00' }), job('Weed', 'done')] : i === 1 ? [...Array.from({ length: 30 }, (_, n) => job('Hoe ' + n, 'late', { since: n === 29 ? '2027-07-01' : '2027-07-20' })), job('Plant kale', 'todo'), job('Pick beans', 'todo', { by: '13:00' }), job('Mow', 'done')] : i === 2 ? [job('Prune', 'todo', { due: third }), job('Tie', 'done')] : [] })) };
    await sendDay(mixed, plan);
    const [today, next] = (await on(second)).structuredContent.days, names = today.jobs.map(x => x.name);
    check('asked for a day it gives that day and the next, with what is done counted and not listed', [today, next].map(d => [d.day, d.done, d.late, d.left].join()).join(' ') === `${second},1,31,35 ${third},1,0,1` && !/Weed|Mow|Tie|due/.test(JSON.stringify([today, next])) && next.jobs[0].name === 'Prune', [today, next]);
    check('of a long list the jobs with an hour stay, then the longest late, and there is room for the others', names.length === 24 && names[0] === 'Pick beans' && names[1] === 'Hoe 29' && names.indexOf('Plant kale') === 11, names);
    const basil = (await on(second)).structuredContent.days[0], left = (await on(first)).structuredContent.days[0];
    const of = (d, name) => d.jobs.find(j => j.name === name)?.state;
    check('what was not done the day before is late once its last day has passed, and is still to do where that is ahead or it has none', basil.late === 31 && of(left, 'Sow basil') === 'todo' && left.late === 0 && ['Lower the tomatoes', 'Fix the gutter'].every(name => of(basil, name) === 'todo'), [basil, left]);
    const later = (await on(more.days[3].day)).structuredContent.days[0];
    check('a pick goes with its day', of(left, 'Pick chard') === 'todo' && of(basil, 'Pick chard') === undefined && later.jobs.every(j => !j.by) && later.late === 33 && later.left === 34, later);
    check('a day before the page is answered with its first', (await on('2020-01-01')).structuredContent.days[0].day === first);
    check('what is not a day is refused', (await Promise.all(['today', '2027-02-30', 2, null].map(on))).every(x => x.isError === true));
    await sendDay(more, plan);
  }
  check('a planner that asks how the plan stands hears that it is on', (await boss('state')).farmday === true);
  const bad = [page([{ ...pick, state: 'maybe' }]), page([{ ...pick, by: 'when the chef calls' }]), page([{ ...pick, inside: 'House A' }]), page([{ ...pick, due: 'when Maya is back' }]), page([{ ...pick, crop: 'x'.repeat(61) }]), { ...page([]), days: page([]).days.map(d => ({ ...d, out: '1 pm' })) }, page([{ ...pick, name: '' }]), page([{ ...pick, n: 18 }]), page([{ ...pick, place: 'x'.repeat(401) }]), page([{ ...pick, name: 'two\nlines' }]), page([{ ...basil, since: undefined }]), page([{ ...basil, since: '2027-07-27' }]), page([], { made: 'today' }), page([], { v: 0 }), page('all'),
    { ...page([]), days: page([]).days.slice(1) }, { ...page([]), days: page([]).days.map(d => ({ ...d, day: '2027-07-27' })) }, { ...page([]), days: page([]).days.map((d, i) => (i ? d : { ...d, day: '2027-02-30' })) }, [], 'no page'];
  const taken = [];
  for (const [i, x] of bad.entries()) if ((await sendDay(x, plan)).status !== 400) taken.push(i);
  check('what is not a page of seven days is refused, and the last good one stays', !taken.length && (await claude(key, CALL)).result.structuredContent.days[0].jobs.length === 2, taken);
  check('a page larger than its room is refused', (await sendDay(page(Array(900).fill({ ...pick, place: 'x'.repeat(100) })), plan)).status === 413);
  await sendDay(page([], { made: '2031-01-01T00:00:00Z' }), plan);
  check('a device whose clock runs ahead does not make a page look new for years', (await claude(key, CALL)).result.structuredContent.made === new Date(clock).toISOString());
  await sendDay(page([pick], { v: 2 }), plan);
  check('an older planner, which may leave less out, does not write over a newer one\'s page', (await sendDay(page([basil]), plan)).status === 409 && (await claude(key, CALL)).result.structuredContent.days[0].jobs[0].name === 'Pick salad mix');
  const next = (await (await putPlan(s, owner, 'THE PLAN, A PRESS LATER', plan, { m: 5 })).json()).plan.etag;
  check('a page of a plan that is no longer the one stored here is refused', (await sendDay(page([basil], { v: 2 }), plan)).status === 412 && (await sendDay(page([basil], { v: 2 }), 'none')).status === 412 && (await boss('farmday/record', 'PUT', JSON.stringify(page([]))) ).status === 400 && (await sendDay(page([pick, basil], { v: 2 }), next)).status === 200);

  // who may do what
  const strangers = [undefined, owner, 'd1.' + 'A'.repeat(43), key.slice(0, -2) + (key.endsWith('AA') ? 'BB' : 'AA'), key + 'A', key.slice(3), 'c1.aaaaaaaa.' + key.slice(3), KEY];
  const let_in = [];
  for (const [i, k] of strangers.entries()) { r = await claude(k, CALL); if (r.status !== 401 || /salad|days/.test(r.text)) let_in.push(i); }
  check('no other key opens it, the owner\'s sign-in and the passphrase included', !let_in.length, let_in);
  check('its key is never read from the address', (await claude(undefined, CALL, { path: `farmday/mcp?token=${key}&key=${key}&apiKey=${key}` })).status === 401);
  r = await claude(undefined, CALL);
  check('a refusal sends nobody to a sign-in that is not there', r.status === 401 && !/resource_metadata/.test(r.head.get('www-authenticate') || ''));
  const shut = [['plan', 'GET'], ['plan', 'PUT'], ['state', 'GET'], ['snaps', 'GET'], ['snap/s-abc123', 'GET'], ['snap/s-abc123', 'DELETE'], ['day/2027-07-26', 'GET'], ['file/map', 'GET'], ['file/map', 'PUT'], ['orders', 'POST'], ['chef/requests', 'GET'], ['chef/links', 'GET'], ['chef/links/x', 'PUT'], ['hw/status', 'GET'],
    ['hw/command', 'POST'], ['hw/schedule', 'POST'], ['houses/status', 'GET'], ['houses/approve', 'POST'], ['houses/propose', 'POST'], ['messages', 'GET'], ['messages/test', 'POST'], ['river', 'POST'], ['say', 'POST'], ['hear', 'POST'], ['voice', 'POST'], ['fetch?url=https://www.johnnyseeds.com/', 'GET'], ['place', 'POST'], ['crew', 'GET'], ['crew', 'POST'],
    ['crew/log', 'GET'], ['crew/my', 'GET'], ['crew/my/copy', 'GET'], ['crew/my/records', 'POST'], ['farmday', 'GET'], ['farmday', 'POST'], ['farmday', 'DELETE'], ['farmday/record', 'PUT'], ['farmday/record', 'GET']];
  const before = JSON.stringify([...s.store].map(([k, v]) => [k, v.etag])), opened = [];
  for (const [path, method] of shut) for (const origin of [SITE, '']) { const x = await ask(s, path, { method, origin, token: key, body: method === 'GET' || method === 'DELETE' ? undefined : '{}', headers: { 'x-lrf-base': next } }); if (x.status !== (origin ? 401 : 403)) opened.push([path, method, origin, x.status]); }
  check(`its key opens nothing else the service answers: ${shut.length} addresses tried, as the planner and as Claude ask`, !opened.length && JSON.stringify([...s.store].map(([k, v]) => [k, v.etag])) === before, opened);
  check('nor when it is sent the way the seed library sends its token', (await ask(s, 'fetch?url=https://www.johnnyseeds.com/', { headers: { 'x-lrf-key': key } })).status === 401);
  check('the page is turned on, sent and turned off with the owner\'s sign-in only', (await Promise.all([['farmday', 'GET'], ['farmday', 'POST'], ['farmday', 'DELETE'], ['farmday/record', 'PUT']].map(([p, method]) => ask(s, p, { method, body: method === 'PUT' ? '{}' : undefined })))).every(x => x.status === 401));
  check('another website is not answered, whatever key it holds, and Claude\'s own is', (await claude(key, CALL, { origin: 'https://someone-else.example' })).status === 403 && (await claude(key, CALL, { origin: SITE })).status === 403 && (await claude(key, CALL, { origin: 'https://claude.ai' })).status === 200);

  // the two ways a connector is spoken to
  r = await claude(key, old('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'x', version: '1' } }));
  check('a client that says hello first is answered in its own version, or in the last of those', r.status === 200 && r.result.protocolVersion === '2025-06-18' && r.result.capabilities.tools && r.result.serverInfo.name && (await claude(key, old('initialize', { protocolVersion: '1999-01-01' }))).result.protocolVersion === '2025-11-25', r);
  const noted = await claude(key, { jsonrpc: '2.0', method: 'notifications/initialized' });
  check('its notice is taken and its ping answered', noted.status === 202 && noted.text === '' && JSON.stringify((await claude(key, old('ping', null, 'p-1'))).result) === '{}');
  const { tools } = (await claude(key, old('tools/list'), { headers: { 'mcp-protocol-version': '2025-06-18' } })).result;
  check('there is one tool, it takes a day and nothing else, and it says that it only reads', tools.length === 1 && tools[0].name === 'farm_day' && tools[0].annotations.readOnlyHint === true && tools[0].annotations.destructiveHint === false && Object.keys(tools[0].inputSchema.properties).join() === 'day' && tools[0].inputSchema.additionalProperties === false, tools);
  r = await alone(key, 'server/discover');
  check('a client that says its version each time finds out what is spoken here', r.status === 200 && r.result.supportedVersions[0] === '2026-07-28' && r.result.resultType === 'complete' && r.result.ttlMs > 0 && r.result.cacheScope === 'private', r);
  r = await alone(key, 'tools/call', { name: 'farm_day', arguments: {} });
  check('and gets the same page', r.status === 200 && r.result.resultType === 'complete' && r.result.structuredContent.days[0].jobs.length === 2 && (await alone(key, 'tools/list')).result.tools[0].annotations.readOnlyHint === true, r);
  const codes = await Promise.all([alone(key, 'tools/call', { name: 'farm_day' }, { v: '2030-01-01' }), alone(key, 'tools/call', { name: 'farm_day' }, { headers: { 'mcp-name': 'other' } }), alone(key, 'tools/list', {}, { headers: { 'mcp-method': 'ping' } }), alone(key, 'ping'), alone(key, 'resources/list'), claude(key, old('server/discover')),
    claude(key, old('resources/list')), claude(key, old('tools/call', { name: 'set_plan', arguments: {} })), claude(key, CALL, { headers: { 'mcp-protocol-version': '1999-01-01' } }), claude(key, 'not json'), claude(key, [CALL]), claude(key, { ...CALL, id: null })]);
  check('what it does not do, and what does not add up, is refused by the protocol\'s own numbers', codes.map(x => `${x.status} ${x.error.code}`).join() === '400 -32022,400 -32020,400 -32020,404 -32601,404 -32601,400 -32602,200 -32601,200 -32602,400 -32022,400 -32700,400 -32600,400 -32600' && codes[0].error.data.supported.includes('2025-11-25'), codes.map(x => [x.status, x.error]));
  check('it is asked by POST only', (await claude(key, CALL, { method: 'GET' })).status === 405 && (await claude(key, CALL, { method: 'DELETE' })).status === 405 && (await claude(key, CALL, { method: 'PUT' })).status === 405 && s.store.has('farmday/record'));

  // a new key, and off
  const second = (await boss('farmday', 'POST')).key;
  check('a new key ends the old one at once, and the page stays', (await claude(key, CALL)).status === 401 && (await claude(second, CALL)).result.structuredContent.days[0].jobs.length === 2);
  { // turned off while a page is on its way
    const { put } = s.bucket;
    s.bucket.put = async (name, ...rest) => { if (name === 'farmday/record') { s.bucket.put = put; await boss('farmday', 'DELETE'); } return put.call(s.bucket, name, ...rest); };
    s.store.delete('farmday/record');
    const late = await sendDay(page([pick], { v: 2 }), next);
    s.bucket.put = put;
    check('a page on its way while it is turned off is not left lying there', late.status === 409 && !s.store.has('farmday/record') && !s.store.has('farmday/key'), late);
  }
  const third = (await boss('farmday', 'POST')).key;
  await sendDay(page([pick]), next);
  const off = await boss('farmday', 'DELETE');
  check('turned off, the page is gone and its key refused at once, and the plan and the sign-in are as they were', off.status === 200 && ![...s.store.keys()].some(k => k.startsWith('farmday/')) && !('farmday' in await boss('state')) && (await claude(third, CALL)).status === 401 && (await boss('farmday')).on === false && (await boss('plan')).text === 'THE PLAN, A PRESS LATER');
  await s.bucket.put('farmday/record', JSON.stringify(page([pick])));
  check('a page left from before is not opened by a new key', (await claude((await boss('farmday', 'POST')).key, CALL)).result.isError === true);

  // a friend's farm has its own, and an unknown name is not told apart
  s.env.SYNC_FARMS = JSON.stringify({ 'north-hill': 'their own words' });
  const friend = (await (await ask(s, 'f/north-hill/login', { method: 'POST', body: '{"key":"their own words"}' })).json()).token, theirs = (await (await ask(s, 'f/north-hill/farmday', { method: 'POST', token: friend })).json()).key;
  check('a friend\'s farm has a page and a key of its own', (await claude(theirs, CALL, { path: 'f/north-hill/farmday/mcp' })).status === 200 && (await claude(theirs, CALL)).status === 401 && (await claude((await boss('farmday', 'POST')).key, CALL, { path: 'f/north-hill/farmday/mcp' })).status === 401);
  const [wrong, unknown] = await Promise.all(['f/north-hill/farmday/mcp', 'f/nobody-here/farmday/mcp'].map(path => claude('d1.' + 'A'.repeat(43), CALL, { path })));
  check('a farm that is not set up is answered as a wrong key is', wrong.status === 401 && unknown.status === 401 && wrong.text === unknown.text);
  check('nothing of it is answered until a bucket is bound', (await ask(s, 'farmday/mcp', { method: 'POST', origin: '', token: theirs, body: '{}', e: { SYNC_KEY: KEY } })).status === 401);
}

// ── the crew's own phones (#482) ──
{
  clock = Date.UTC(2027, 3, 12, 11, 0, 0);
  const s = make(), owner = (await login(s)).token, told = async r => { const text = await r.text(); try { return { status: r.status, ...JSON.parse(text) }; } catch (_) { return { status: r.status, text }; } };
  const boss = async (path, method = 'GET', body, headers) => told(await ask(s, path, { method, token: owner, body: typeof body === 'string' ? body : body && JSON.stringify(body), headers }));
  const mine = async (key, path = 'crew/my', method = 'GET', body) => told(await ask(s, path, { method, token: key, body: body && JSON.stringify(body) }));
  const invite = async (name, kind) => { const r = await boss('crew', 'POST', { name, kind }); return { ...r, token: `c1.${r.id}.${r.key}` }; };
  const copyOf = (kind, etag, n, m = 1, text = 'COPY FOR ' + kind) => boss('crew/copy/' + kind, 'PUT', text, { 'x-lrf-base': etag, 'x-lrf-meta': metaHeader({ savedAt: new Date(clock).toISOString(), n, m, device: 'd-owner', label: 'Office computer' }) });
  let ids = 0;
  const rec = (kind, more = {}) => ({ id: 'record-' + String(++ids).padStart(8, '0'), kind, day: '2027-04-12', at: new Date(clock).toISOString(), ...more });
  const press = (key, ...records) => mine(key, 'crew/my/records', 'POST', { records });

  const plan = (await (await putPlan(s, owner, 'THE WHOLE PLAN, PRICES AND ALL', 'none', { m: 5 })).json()).plan.etag;
  let state = await boss('state');
  check('a farm with no crew is told nothing of one', !('crew' in state) && (await boss('crew')).people.length === 0, state);
  check('no copy is taken while nobody is let in', (await copyOf('jobs', plan, 0)).status === 409);

  // letting someone in
  const maya = await invite('  Maya\n ', 'jobs'), sam = await invite('Sam', 'walk');
  let crew = await boss('crew');
  const stored = () => [...s.store.values()].map(x => new TextDecoder().decode(x.bytes) + JSON.stringify(x.customMetadata)).join('\n');
  check('the owner lets two people in, each with a key of their own', maya.status === 200 && /^[A-Za-z0-9_-]{43}$/.test(maya.key) && maya.key !== sam.key && crew.people.map(p => p.name + ':' + p.kind).join() === 'Maya:jobs,Sam:walk', crew);
  check('a key is told once and not kept', !stored().includes(maya.key) && !JSON.stringify(crew).includes(maya.key) && !/hash/.test(JSON.stringify(crew)));
  check('nobody is let in without a name, or for more than the two kinds of work', (await boss('crew', 'POST', { name: ' \n', kind: 'jobs' })).status === 400 && (await boss('crew', 'POST', { name: 'Ana', kind: 'owner' })).status === 400);
  check('the crew is let in, listed and taken off by the owner only', (await Promise.all([['crew', 'GET'], ['crew', 'POST'], ['crew/' + maya.id, 'DELETE'], ['crew/log', 'GET']].map(([p, method]) => ask(s, p, { method, body: method === 'POST' ? '{"name":"Eve","kind":"walk"}' : undefined })))).every(r => r.status === 401));

  // what a helper's key opens, and everything it does not
  await copyOf('jobs', plan, 0); await copyOf('walk', plan, 0);
  await ask(s, 'file/map', { method: 'PUT', token: owner, body: 'MAP', headers: { 'x-lrf-type': 'image/webp' } });
  await ask(s, 'snap/s-abc123', { method: 'PUT', token: owner, body: 'SNAP', headers: { 'x-lrf-meta': metaHeader({ name: 'Before' }) } });
  let me = await mine(maya.token);
  check('a helper\'s phone is told who it is for and which copy there is', me.status === 200 && me.me.name === 'Maya' && me.me.kind === 'jobs' && me.copy.meta.n === 0 && me.seq === 0 && !/Office|d-owner/.test(JSON.stringify(me)), me);
  const textOf = async (key, path) => { const r = await ask(s, path, { token: key }); return r.status + ' ' + (await r.text()); };
  check('each kind of helper gets the copy made for it, and the farm\'s picture', await textOf(maya.token, 'crew/my/copy') === '200 COPY FOR jobs' && await textOf(sam.token, 'crew/my/copy') === '200 COPY FOR walk' && await textOf(maya.token, 'crew/my/file/map') === '200 MAP');
  const shut = [['plan', 'GET'], ['plan', 'PUT'], ['state', 'GET'], ['snaps', 'GET'], ['snap/s-abc123', 'GET'], ['snap/s-abc123', 'DELETE'], ['day/2027-04-12', 'GET'], ['file/map', 'GET'], ['file/map', 'PUT'], ['fetch?url=https://www.johnnyseeds.com/', 'GET'], ['place', 'POST'],
    ['orders', 'POST'], ['chef/requests', 'GET'], ['chef/links', 'GET'], ['chef/links/x', 'PUT'], ['hw/status', 'GET'], ['hw/command', 'POST'], ['hw/schedule', 'POST'], ['houses/status', 'GET'], ['houses/approve', 'POST'], ['houses/propose', 'POST'], ['river', 'POST'], ['listen', 'POST'], ['say', 'POST'], ['voice', 'POST'], ['hear', 'POST'],
    ['crew', 'GET'], ['crew', 'POST'], ['crew/' + maya.id, 'PUT'], ['crew/' + sam.id, 'DELETE'], ['crew/log', 'GET'], ['crew/copy/jobs', 'PUT'], ['crew/my/plan', 'GET'], ['crew/my/copy', 'PUT'], ['crew/my/file/map', 'PUT'], ['crew/my/file/constructor', 'GET'], ['crew/my/../plan', 'GET'], ['crew/my/%2e%2e/plan', 'GET'], ['CREW/my', 'GET'], ['', 'POST']];
  const before = JSON.stringify([...s.store].map(([k, v]) => [k, v.etag])), opened = [];
  for (const [path, method] of shut) { const r = await ask(s, path, { method, token: sam.token, body: method === 'GET' || method === 'DELETE' ? undefined : '{"name":"Eve","kind":"walk"}' }); if (r.status !== 403 || (await r.json()).error !== 'That is not open to the crew.') opened.push([path, method, r.status]); }
  check('a helper\'s key opens nothing else the service answers: ' + shut.length + ' addresses tried', !opened.length && JSON.stringify([...s.store].map(([k, v]) => [k, v.etag])) === before, opened);
  check('nor when it is sent the way the seed library sends its token', (await ask(s, 'fetch?url=https://www.johnnyseeds.com/', { headers: { 'x-lrf-key': maya.token } })).status === 401);
  check('a key that was changed, another person\'s id, a made-up one and the owner\'s sign-in open no helper\'s phone', (await Promise.all([maya.token.slice(0, -2) + (maya.token.endsWith('AA') ? 'BB' : 'AA'), `c1.${sam.id}.${maya.key}`, `c1.aaaaaaaa.${maya.key}`, `c1.${maya.id}.`, owner, undefined].map(t => ask(s, 'crew/my/copy', { token: t })))).every(r => r.status === 401));
  check('another website is not answered, whatever key it holds', (await ask(s, 'crew/my/copy', { token: maya.token, origin: 'https://someone-else.example' })).status === 403);
  check('a helper\'s answers carry no sign-in to the owner\'s service', !(await ask(s, 'crew/my', { token: maya.token })).headers.get('x-lrf-token'));

  // records
  const sow = rec('done', { job: 'sow:p1:0', data: { trays: 4 } });
  let r = await press(maya.token, sow);
  check('a record is numbered, and the service says who made it', r.results[0].seq === 1 && (await boss('crew/log')).records[0].name === 'Maya' && (await boss('crew/log')).records[0].by === maya.id, r);
  r = await press(maya.token, sow);
  check('sent again because the answer was lost, it is not kept twice', r.results[0].seq === 1 && (await boss('crew/log')).records.length === 1, r);
  r = await press(sam.token, rec('done', { job: 'sow:p1:0' }), rec('done', { job: 'sow:p1:0', day: '2027-04-13' }), { ...sow, data: { trays: 99 } });
  check('the second to say a job is done is told who did it; the same job on another day is another job; nobody writes over another\'s record', r.results[0].no === 'held' && r.results[0].by === 'Maya' && r.results[1].seq === 2 && r.results[2].no === 'bad' && (await boss('crew/log')).records[0].data.trays === 4, r);
  r = await press(sam.token, rec('undo', { of: sow.id }));
  check('a helper takes back only what is their own', r.results[0].no === 'notyours', r);
  r = await press(maya.token, rec('undo', { of: sow.id })); const again = await press(sam.token, rec('done', { job: 'sow:p1:0' }));
  check('and once it is taken back, someone else can do the job', r.results[0].seq === 3 && again.results[0].seq === 4, again);
  r = await press(maya.token, rec('walk', { data: { house: 'a' } }), rec('approve'), rec('done'), rec('done', { job: ['x'] }), rec('pick', { data: [1] }), rec('pick', { day: '2027-02-30' }), rec('pick', { day: { toString: 1 } }), { ...rec('pick'), id: '../plan' }, { ...rec('pick'), id: ['record-00000099'] }, null, rec('job', { data: { title: 'x'.repeat(9000) } }), rec('pick', { data: { lb: 8.5 }, by: sam.id, name: 'Sam', seq: 900 }));
  const last = (await boss('crew/log?since=4')).records;
  check('a walk from someone who has no walk, a kind that is not on the list and a record that is not whole are refused, and the good one with them is kept, under the name of whoever sent it', r.results.filter(x => x.no === 'bad').length === 11 && r.results[11].seq === 5 && last.length === 1 && last[0].name === 'Maya' && last[0].by === maya.id && last[0].seq === 5, [r, last]);
  await press(sam.token, rec('walk', { data: { house: 'a', words: 'x'.repeat(20000) } }));
  check('a walk is not shown to someone who has only the jobs', !(await mine(maya.token, 'crew/my/log')).records.some(x => x.kind === 'walk') && (await mine(sam.token, 'crew/my/log?since=5')).records.map(x => x.kind).join() === 'walk');
  r = await press(maya.token, rec('pick', { at: '2030-01-01T00:00:00Z' }), rec('pick', { at: '1999-01-01T00:00:00Z' }), rec('pick', { at: { toString: 1 } }));
  const times = (await boss('crew/log?since=6')).records.map(x => x.at), made = (await boss('crew')).people[0].made;
  check('a phone whose clock is wrong records nothing from the future, or from before its owner was let in', times[0] === new Date(clock).toISOString() && times[1] === made && times[2] === times[0], times);
  state = await boss('state');
  check('a device that asks how the plan stands also hears that the crew wrote something', state.crew.people === 2 && state.crew.seq === 9 && state.v === 3, state.crew);
  { // two phones press the same job in the same moment
    const held = s.bucket.get;
    s.bucket.get = async key => { const found = await held(key); await new Promise(resolve => setTimeout(resolve, 15)); return found; };
    const two = await Promise.all([press(maya.token, rec('done', { job: 'pot:p2' })), press(sam.token, rec('done', { job: 'pot:p2' }))]);
    s.bucket.get = held;
    const log = (await boss('crew/log?since=9')).records;
    check('of two phones that press one job in the same moment, one has it and the other is told who', log.length === 1 && two.map(x => x.results[0].no || 'kept').sort().join() === 'held,kept' && two.find(x => x.results[0].no).results[0].by === log[0].name, two);
  }

  // the copies
  check('a copy is stored only if it was made from the plan the service holds', (await copyOf('jobs', 'some-older-plan', 10)).status === 412 && (await copyOf('jobs', plan, 10)).status === 200);
  check('a copy that does not say what it holds of the crew\'s records is refused', (await copyOf('jobs', plan, undefined)).status === 400 && (await copyOf('orders', plan, 10)).status === 404 && (await copyOf('jobs', plan, 99)).status === 400);
  check('an older planner, which may leave less out, does not replace the copy of a newer one', (await copyOf('jobs', plan, 10, 0)).status === 409 && await textOf(maya.token, 'crew/my/copy') === '200 COPY FOR jobs');
  r = await press(maya.token, rec('done', { job: 'pot:p2' }));
  check('a job is the first one\'s until both copies hold it: then the planner judges', r.results[0].no === 'held');
  await copyOf('walk', plan, 10); r = await press(maya.token, rec('done', { job: 'pot:p2' }));
  check('what both copies already hold is not held against a new record', r.results[0].seq === 11, r);
  later(22 * 86400); await press(maya.token, rec('pick'));
  check('records the plan has taken in go after three weeks; one it has not taken stays, however old', (await boss('crew/log')).records.map(x => x.seq).join() === '11,12');

  // limits, a new link, and being taken off
  let busy; for (let i = 0; i < 9; i++) busy = await press(sam.token, ...Array.from({ length: 60 }, () => rec('pick')));
  check('one person records 500 things a day at most', busy.status === 429 && (await press(maya.token, rec('pick'))).status === 200, busy);
  check('nor send more than sixty at once', (await press(maya.token, ...Array.from({ length: 61 }, () => rec('pick')))).status === 400);
  const fresh = await boss('crew/' + maya.id, 'PUT', { link: true }), token2 = `c1.${maya.id}.${fresh.key}`;
  check('a new link ends the old one', fresh.status === 200 && (await mine(maya.token)).status === 401 && (await mine(token2)).me.name === 'Maya');
  await boss('crew/' + maya.id, 'PUT', { kind: 'walk', name: 'Maya R' });
  check('what someone may do changes at once', (me = await mine(token2)).me.kind === 'walk' && me.me.name === 'Maya R' && await textOf(token2, 'crew/my/copy') === '200 COPY FOR walk', me);
  const seq = (await boss('crew/log')).seq;
  await boss('crew/' + maya.id, 'DELETE');
  const out = await Promise.all([mine(token2), mine(token2, 'crew/my/copy'), mine(token2, 'crew/my/log'), press(token2, rec('pick'))]);
  check('someone taken off is shut out at once, and their phone is told so', out.every(x => x.status === 403 && x.error === 'off') && (await boss('crew/log')).seq === seq && (await mine(sam.token)).status === 200, out);
  check('with the wrong key it is not told even that', (await mine(maya.token)).status === 401);
  check('what they recorded stays, and they can\'t be let back in by changing them', (await boss('crew/log')).records.some(x => x.name === 'Maya') && (await boss('crew/' + maya.id, 'PUT', { link: true })).status === 404);
  await boss('crew/' + sam.id, 'DELETE');
  check('when the last one is taken off, no copy is left', ![...s.store.keys()].some(k => k.startsWith('crew/copy')) && (await boss('state')).crew.people === 0 && await textOf(owner, 'plan') === '200 THE WHOLE PLAN, PRICES AND ALL');
  for (let i = 0; i < 20; i++) await invite('Helper ' + i, 'jobs');
  check('twenty people at a time', (await boss('crew', 'POST', { name: 'One more', kind: 'jobs' })).status === 409);
  await s.bucket.put('crew/people', '{"people":[{"id":"secret');
  r = await mine(sam.token); check('a list that can\'t be read lets nobody in, and says nothing of what is in it', r.status === 500 && !/secret/.test(r.error), r);
}
{ // the crew's record: the first two into it, and a full one
  const s = make(), owner = (await login(s)).token, post = async (key, path, body) => { const r = await ask(s, path, { method: 'POST', token: key, body: JSON.stringify(body) }); return { status: r.status, ...(await r.json()) }; };
  const plan = (await (await putPlan(s, owner, 'PLAN', 'none', { m: 5 })).json()).plan.etag, keys = [];
  for (const name of ['Maya', 'Sam']) { const { id, key } = await post(owner, 'crew', { name, kind: 'walk' }); keys.push(`c1.${id}.${key}`); }
  let ids = 0;
  const rec = data => ({ id: 'record-' + String(++ids).padStart(8, '0'), kind: 'walk', day: '2027-04-12', at: new Date(clock).toISOString(), data }), press = (key, ...records) => post(key, 'crew/my/records', { records });
  const log = async () => (await (await ask(s, 'crew/log', { token: owner })).json()).records.map(x => x.name).sort().join();
  const real = s.bucket.put, read = s.bucket.get, firsts = [rec({ a: 1 }), rec({ a: 2 })];
  // R2 takes about one write a second under one name, and can answer the next with an error rather than with "changed"
  s.bucket.put = async (key, value, options) => { const lost = await real(key, value, options); if (key === 'crew/log' && !lost) throw new Error('Too many requests for this object.'); return lost; };
  s.bucket.get = async key => { const found = await read(key); await new Promise(resolve => setTimeout(resolve, 15)); return found; };
  const sent = await Promise.all(keys.map((key, i) => press(key, firsts[i])));
  s.bucket.put = real; s.bucket.get = read;
  check('of the first two records ever sent, in the same moment, neither takes the place of the other: the one not kept is told so', sent.map(x => x.status).sort().join() === '200,500' && (await log()) === ['Maya', 'Sam'][sent.findIndex(x => x.status === 200)], sent);
  const late = sent.findIndex(x => x.status !== 200); await press(keys[late], firsts[late]);
  check('and it is kept when it is sent again', (await log()) === 'Maya,Sam');
  const long = () => rec({ words: 'x'.repeat(125000) }), full = [];
  for (let i = 0; i < 9; i++) full.push((await press(keys[1], long(), long(), long())).status);
  check('a record the plan has not taken in is never dropped to make room: the phone is told to wait', full.join() === '200,200,200,200,200,200,200,200,507' && (await press(keys[0], long(), long())).status === 507 && (await log()).split(',').length === 26, full);
  for (const kind of ['jobs', 'walk']) await ask(s, 'crew/copy/' + kind, { method: 'PUT', token: owner, body: 'COPY', headers: { 'x-lrf-base': plan, 'x-lrf-meta': metaHeader({ savedAt: new Date(clock).toISOString(), n: 25, m: 1 }) } });
  const after = await press(keys[0], long(), long()), left = (await (await ask(s, 'crew/log', { token: owner })).json()).records.map(x => x.seq);
  check('once the owner\'s planner has taken them in, the oldest of them make room at once', after.status === 200 && left[0] > 1 && left.slice(-3).join() === '26,27,28', [after, left]);
}
{ // each farm's crew is its own
  const s = make(); s.env.SYNC_FARMS = '{"meadow":"other passphrase"}';
  const own = (await login(s)).token, theirs = (await (await ask(s, 'f/meadow/login', { method: 'POST', body: '{"key":"other passphrase"}' })).json()).token;
  const { id, key } = await (await ask(s, 'f/meadow/crew', { method: 'POST', token: theirs, body: '{"name":"Ana","kind":"walk"}' })).json(), t = `c1.${id}.${key}`;
  check('a helper on a friend\'s farm is let into that farm only', (await ask(s, 'f/meadow/crew/my', { token: t })).status === 200 && (await ask(s, 'crew/my', { token: t })).status === 401 && (await ask(s, 'f/nobody/crew/my', { token: t })).status === 401 &&
    !(await (await ask(s, 'crew', { token: own })).json()).people.length && (await ask(s, 'f/meadow/crew', { token: own })).status === 401);
}

// ── What was said to Scout, written down (/listen) ──
{
  const s = make(), token = (await login(s)).token, runs = [];
  let heard = { text:'  I picked 8 pounds of tomatoes\n in House A bed 2. ' };
  s.env.RIVER_AI = { run:async (model, input) => { runs.push([model, input]); if (heard instanceof Error) throw heard; return heard; } };
  const clip = new Uint8Array(100000).map((_, i) => (i * 7) % 256);
  const say = (opts = {}, type = 'audio/mp4') => ask(s, 'listen', { method:'POST', token, body:clip, headers:{ 'content-type':type }, ...opts });
  const used = async () => { const k = [...s.store.keys()].find(k => k.startsWith('river/')); return k ? (await s.bucket.get(k)).json() : 0; };
  const held = () => [...s.store.keys()].sort().join();
  const before = held();
  check('a clip is written down only for the owner, from the planner',
    (await say({ token:null })).status === 401 && (await say({ origin:'http://localhost:8000' })).status !== 200 &&
    (await ask(s, 'f/friend/listen', { method:'POST', token, body:clip, headers:{ 'content-type':'audio/mp4' } })).status !== 200 && !runs.length);
  check('something that is not a recording, an empty one or one over a megabyte is refused before the AI and is not counted',
    (await say({}, 'application/json')).status === 415 && (await say({}, 'video/mp4')).status === 415 && (await say({ body:new Uint8Array(0) })).status === 413 &&
    (await say({ body:new Uint8Array(1024 * 1024 + 1) })).status === 413 && !runs.length && (await used()) === 0);
  let r = await say(), got = await r.json();
  check('the words come back tidy, and nothing else', r.status === 200 && JSON.stringify(got) === '{"text":"I picked 8 pounds of tomatoes in House A bed 2."}', got);
  check('Whisper gets the whole clip as it was recorded, and nothing about the farm or the sign-in',
    /whisper-large-v3-turbo/.test(runs[0][0]) && Buffer.compare(Buffer.from(runs[0][1].audio, 'base64'), Buffer.from(clip)) === 0 &&
    Object.keys(runs[0][1]).sort().join() === 'audio,language,task,vad_filter');
  check('the clip and the words are not kept: only the day\'s count is', held().split(',').filter(k => !before.split(',').includes(k)).every(k => k.startsWith('river/requests/')) && (await used()) === 1, held());
  check('the kinds of clip that phones and browsers make are taken',
    (await Promise.all(['audio/webm;codecs=opus', 'audio/ogg; codecs=opus', 'audio/mp4;codecs=mp4a.40.2', 'audio/wav'].map(t => say({}, t).then(r => r.status)))).join() === '200,200,200,200');
  heard = { text:'x'.repeat(481) }; check('words too long for the box are refused, not cut short', (await say()).status === 422);
  heard = { text:'' }; r = await say(); check('a clip with no voice in it gives no words', r.status === 200 && (await r.json()).text === '');
  heard = {}; check('an answer that is not words is not passed on', (await say()).status === 502);
  heard = Error('model offline'); r = await say(); check('Whisper being down is said, and says nothing of why', r.status === 502 && !/offline/.test(await r.text()));
  heard = { text:'Hello' };
  const key = [...s.store.keys()].find(k => k.startsWith('river/'));
  await s.bucket.put(key, '59');
  const last = (await Promise.all([say(), say()])).map(r => r.status).sort().join();
  const asked = runs.length;
  check('speaking and asking share one daily limit: the last call goes once, then both are refused', last === '200,429' && (await say()).status === 429 &&
    (await ask(s, 'river', { method:'POST', token, body:'{"text":"Where is bed 2?"}' })).status === 429 && runs.length === asked, last);
  check('without the AI bound it says so', (await say({ e:{ ...s.env, RIVER_AI:undefined } })).status === 503);
}

// ── a name for a photo (/look) ──
{
  const s = make(), token = (await login(s)).token, runs = [];
  const b64 = (...parts) => Buffer.from(parts.flat()).toString('base64'), words = w => [...Buffer.from(w)];
  const seg = (mark, inside) => [0xff, mark, (inside.length + 2) >> 8, (inside.length + 2) & 255, ...inside];
  const START = [0xff, 0xd8], JFIF = seg(0xe0, words('JFIF\0')), SIZE = (wide = 640, tall = 480) => seg(0xc0, [8, tall >> 8, tall & 255, wide >> 8, wide & 255, 1, 1, 17, 0]);
  const SCAN = [...seg(0xda, [1, 1, 0, 0, 63, 0]), 1, 2, 3, 0xff, 0xd9], COLOR = seg(0xe2, words('ICC_PROFILE\0 P3'));
  const PHOTO = b64(START, JFIF, SIZE(), SCAN);
  const NAMES = [['grayMold', 'gray mold on leaves or stems'], ['lateBlight', 'late blight'], ['septoria', 'Septoria leaf spot'], ['edema', 'edema']].map(([code, words]) => ({ code, words }));
  const said = (codes, sure = 'likely', check = 'Look for gray fuzz early in the morning.') => JSON.stringify({ guesses:codes.map(code => ({ code, reason:'Seen for ' + code + '.' })), sure, check });
  const answer = (text, more) => Response.json({ stop_reason:'end_turn', content:[{ type:'thinking', thinking:'' }, { type:'text', text }], usage:{ input_tokens:2000, output_tokens:400 }, ...more });
  let gives = () => answer(said(['grayMold', 'septoria']));
  s.env.RIVER_AI = { run:async () => { throw Error('not this way'); }, fetch:async (...given) => { runs.push(given); return gives(); } };
  const good = { crop:'tomato', names:NAMES, photos:[PHOTO] };
  const look = (data = good, opts = {}) => ask(s, 'look', { method:'POST', token, body:JSON.stringify(data), ...opts });
  const key = () => [...s.store.keys()].find(k => k.startsWith('river/look/')), spent = async () => (key() ? (await s.bucket.get(key())).json() : 0);

  check('photos are looked at only for the owner, from the planner', (await look(good, { token:null })).status === 401 && (await look(good, { origin:'http://localhost:8000' })).status !== 200 &&
    (await ask(s, 'f/friend/look', { method:'POST', token, body:JSON.stringify(good) })).status !== 200 && !runs.length);
  check('the page can tell that photos can be looked at', (await (await ask(s, 'state', { token })).json()).look === true);
  const refused = [{ ...good, crop:'basil' }, { ...good, bed:'House A bed 3' }, { ...good, photos:[] }, { ...good, photos:[PHOTO, PHOTO, PHOTO, PHOTO] }, { ...good, photos:['aGVsbG8='] },
    { ...good, names:[] }, { ...good, names:[{ code:'edema', words:'edema, 40% likely here' }] }, { ...good, names:[{ ...NAMES[0], level:'High' }] },
    { ...good, photos:[b64(START, SIZE(4032, 3024), SCAN)] }, { ...good, photos:[b64(START, JFIF, SCAN)] }, null];
  const answers = [];
  for (const data of refused) answers.push((await look(data)).status);
  check('anything but a crop, its names and up to three small photos is refused, and costs nothing', answers.every(x => x === 400) && !runs.length && !key(), answers.join());

  let r = await look(), got = await r.json(), [href, sent] = runs[0], asked = JSON.parse(sent.body);
  check('the guesses come back likeliest first, each with its reason, and the check', r.status === 200 && JSON.stringify(got) === JSON.stringify({
    guesses:[{ code:'grayMold', likely:'most likely', why:'Seen for grayMold.' }, { code:'septoria', likely:'less likely', why:'Seen for septoria.' }], check:'Look for gray fuzz early in the morning.' }), JSON.stringify(got));
  check('the photos go the way on which nobody keeps them, unlogged and once', /\/gateways\/scout\/anthropic\/v1\/messages$/.test(href) && sent.headers['cf-aig-zdr'] === 'true' &&
    sent.headers['cf-aig-collect-log'] === 'false' && sent.headers['cf-aig-skip-cache'] === 'true' && sent.headers['cf-aig-max-attempts'] === '1');
  check('only the photo, the crop and the names are sent', asked.messages.length === 1 && asked.messages[0].content.length === 2 && asked.messages[0].content[0].source.data === PHOTO &&
    asked.system.includes('tomato') && NAMES.every(n => asked.system.includes(n.words)));
  check('nothing is kept but what the month has cost: 2,000 tokens in and 400 out are 0.84 cents', [...s.store.keys()].filter(k => k.startsWith('river/')).join() === key() && (await spent()) === 8400, String(await spent()));

  await look({ ...good, photos:[b64(START, JFIF, seg(0xe1, words('Exif\0\0 41.7 N 70.2 W')), COLOR, seg(0xfe, words('House A')), seg(0xed, words('Photoshop')), SIZE(), SCAN, words('a film after it'))] });
  const went = JSON.parse(runs.at(-1)[1].body).messages[0].content[0].source.data;
  check('where and when a photo was taken is taken out of it, and its colors stay', went === b64(START, JFIF, COLOR, SIZE(), SCAN));

  gives = () => answer(said(['grayMold', 'lateBlight'])); got = await (await look()).json();
  check('late blight among the guesses always asks for a lab or extension first', /lab or your extension office/.test(got.check) && got.check.startsWith('Look for gray fuzz'));
  gives = () => answer(said(['lateBlight'], 'sure', '')); got = await (await look()).json();
  check('even when it is sure and names no check', /lab or your extension office/.test(got.check));
  gives = () => answer(said(['septoria', 'edema'], 'cannot tell')); got = await (await look()).json();
  check('when it cannot tell, the first is only a maybe', got.guesses[0].likely === 'could be' && !/extension/.test(got.check));
  gives = () => answer(said(['aliens', 'septoria', 'septoria', 'edema'], 'sure')); got = await (await look()).json();
  check('a name that was not offered is left out, and what is left is no longer the likeliest', got.guesses.map(g => g.code + g.likely).join() === 'septoriacould be', JSON.stringify(got));
  gives = () => answer(said(['healthy'], 'sure')); got = await (await look()).json();
  check('nothing wrong is an answer, and no name', got.healthy === true && !got.guesses.length);
  gives = () => answer(said(['septoria', 'edema', 'grayMold', 'lateBlight'])); got = await (await look()).json();
  check('never more than three', got.guesses.length === 3);

  const put = n => s.bucket.put(key(), JSON.stringify(n));
  const fails = async (give, n = 1000) => { await put(n); gives = give; const x = await look(); return [x.status, (await x.json()).why, await spent()].join(); };
  check('an answer that cannot be read is said, and paid for', (await fails(() => answer('It is septoria.'))) === '502,unread,9400' && (await fails(() => answer(said(['aliens'])))) === '502,unread,9400');
  check('a refusal and an answer cut short are not guesses', (await fails(() => answer(said(['edema']), { stop_reason:'refusal' }))) === '502,refused,9400' && (await fails(() => answer(said(['edema']), { stop_reason:'max_tokens' }))) === '502,stopped,9400');
  check('a call turned away costs nothing, and its words are not passed on', (await fails(() => Response.json({ error:[{ code:2045, message:'secret' }] }, { status:429 }))) === '502,budget,1000' &&
    (await fails(() => new Response('insufficient credits', { status:402 }))) === '502,credits,1000' && (await fails(() => new Response('', { status:529 }))) === '502,error 529,1000');
  check('a call that never answers stays counted, as it may be charged for', (await fails(() => { throw Error('timeout'); })) === '502,slow,81000');
  const before = runs.length;
  gives = () => answer(said(['edema']));
  await put(5e6 - 80000);
  const both = (await Promise.all([look(), look()])).map(x => x.status).sort().join();
  check('two photos sent at once cannot both take the last of the month', both === '200,429' && runs.length === before + 1, both);
  await put(5e6 - 79999); r = await look();
  check('at $5 a month it stops, and says so', r.status === 429 && (await r.json()).why === 'month' && runs.length === before + 1);
  check('without the AI bound it says so', (await look(good, { e:{ ...s.env, RIVER_AI:undefined } })).status === 503);
}

// ── Scout's voice (/say) ──
{
  const s = make(), token = (await login(s)).token, runs = [], real = globalThis.fetch, wait = globalThis.setTimeout, fetched = [];
  const sound = new Uint8Array(5000).map((_, i) => (i * 11) % 256), LINK = 'https://outputs.example/a.mp3?signed=yes';
  let made = { state:'Completed', result:{ audio:LINK } }, file = () => new Response(sound, { headers:{ 'content-type':'audio/mpeg' } });
  s.env.RIVER_AI = { run:async (...given) => { runs.push(given); if (made instanceof Error) throw made; return made; } };
  globalThis.fetch = async href => { fetched.push(href); return file(); };
  const WORDS = 'Eight and a half pounds of tomatoes, House A, bed two. Shall I save it?';
  const say = (data = { text:WORDS }, opts = {}) => ask(s, 'say', { method:'POST', token, body:JSON.stringify(data), ...opts });
  const key = () => [...s.store.keys()].find(k => k.startsWith('river/say/')), used = async () => (key() ? (await s.bucket.get(key())).json() : 0);
  const before = [...s.store.keys()];
  try {
    check('Scout speaks only for the owner, from the planner',
      (await say(undefined, { token:null })).status === 401 && (await say(undefined, { origin:'http://localhost:8000' })).status !== 200 &&
      (await ask(s, 'f/friend/say', { method:'POST', token, body:JSON.stringify({ text:WORDS }) })).status !== 200 && !runs.length);
    check('what is not one short reply, or holds money or an address, is refused before the voice and is not counted',
      (await Promise.all([{}, { text:' ' }, { text:'x'.repeat(901) }, { text:'Hi', voice_id:'other' }, { text:'That is $40.' }, { text:'See https://a.example' }].map(d => say(d).then(r => r.status)))).join() === '400,400,400,400,400,400' &&
      (await say(undefined, { body:'not json' })).status === 400 && !runs.length && (await used()) === 0);
    const r = await say(), back = Buffer.from(await r.arrayBuffer());
    check('the reply comes back as sound, whole, and without the address it was kept at',
      r.status === 200 && r.headers.get('content-type') === 'audio/mpeg' && r.headers.get('cache-control') === 'no-store' && Buffer.compare(back, Buffer.from(sound)) === 0 &&
      fetched.join() === LINK && ![...r.headers.values()].some(v => v.includes('outputs.example')));
    check("it is the film's voice, given the words alone, at the owner's gateway with nothing logged",
      runs[0][0] === 'elevenlabs/eleven-flash-v2-5' && runs[0][1].voice_id === 'pp21kgdBvMyqnWg2wM1C' && runs[0][1].text === WORDS &&
      Object.keys(runs[0][1]).sort().join() === 'output_format,text,voice_id' && runs[0][2].gateway.id === 'scout' && runs[0][2].gateway.collectLog === false, runs[0]);
    check("the words are not kept: only the day's count of characters is, apart from Scout's questions",
      [...s.store.keys()].filter(k => !before.includes(k)).join() === key() && (await used()) === WORDS.length);
    made = Error('voice offline at 10.0.0.1'); const down = await say(); check('a voice that is down is said, and nothing of why', down.status === 502 && !/offline|10\.0/.test(await down.text()));
    made = {}; check('an answer with no sound in it is not passed on', (await say()).status === 502);
    made = { result:{ audio:LINK } }; file = () => new Response('<Error/>', { headers:{ 'content-type':'application/xml' } });
    check('a sound file that is not sound is not passed on', (await say()).status === 502);
    file = () => new Response('gone', { status:403, headers:{ 'content-type':'audio/mpeg' } }); check('nor one that could not be fetched', (await say()).status === 502);
    let given = 0; file = () => new Promise(() => {});
    globalThis.setTimeout = (f, ms) => { given = ms; return wait(f, 0); };
    check('a slow voice is given up in four seconds, so the page can use its own', (await say()).status === 502 && given > 0 && given <= 4000, given);
    globalThis.setTimeout = wait;
    check('without the AI bound it says so', (await say(undefined, { e:{ ...s.env, RIVER_AI:undefined } })).status === 503);
    file = () => new Response(sound, { headers:{ 'content-type':'audio/mpeg' } });
    await s.bucket.put(key(), String(30000 - WORDS.length));
    const last = (await Promise.all([say(), say()])).map(r => r.status).sort().join(), asked = runs.length;
    check("the voice has a day's limit of its own: the last reply goes once, and after it none is asked for",
      last === '200,429' && (await say()).status === 429 && runs.length === asked && (await used()) === 30000, last);
    later(24 * 3600); check('and it speaks again the next day', (await say()).status === 200);

    // the voice the grower keeps
    const keep = (data, opts = {}) => ask(s, 'voice', { method:'POST', token, body:JSON.stringify(data), ...opts }), last1 = () => runs.at(-1);
    check('only the owner, from the planner, chooses a voice, and only one that is on the list',
      (await keep({ voice:'aoede' }, { token:null })).status === 401 && (await keep({ voice:'aoede' }, { origin:'http://localhost:8000' })).status !== 200 &&
      (await ask(s, 'f/friend/voice', { method:'POST', token, body:'{"voice":"aoede"}' })).status !== 200 &&
      (await Promise.all([{}, { voice:'toString' }, { voice:'other' }, { voice:'aoede', more:1 }].map(d => keep(d).then(r => r.status)))).join() === '400,400,400,400' &&
      (await say({ text:WORDS, voice:'constructor' })).status === 400 && !s.store.has('river/voice'));
    const wav = Buffer.from('RIFF made here');
    made = { audio:'data:audio/wav;base64,' + wav.toString('base64') };
    let sample = await say({ text:WORDS, voice:'sulafat' });
    check('a sample is said in the voice that was pressed, and keeps nothing',
      sample.headers.get('content-type') === 'audio/wav' && Buffer.compare(Buffer.from(await sample.arrayBuffer()), wav) === 0 && last1()[0] === 'google/gemini-3.8-flash-tts' &&
      JSON.stringify(last1()[1]) === JSON.stringify({ text:WORDS, voice:'Sulafat' }) && last1()[2].gateway.collectLog === false && !s.store.has('river/voice'), last1());
    made = Error('down'); const tries = runs.length;
    check('a sample that fails is not said in another voice', (await say({ text:WORDS, voice:'aoede' })).status === 502 && runs.length === tries + 1);
    check('a kept voice is every reply\'s from then on', (made = { result:{ audio:LINK } }) && (await keep({ voice:'mary-full' })).status === 200 && (await say()).status === 200 && last1()[0] === 'elevenlabs/eleven-v3' && last1()[1].text === WORDS);
    s.env.RIVER_AI.run = async (...given) => { runs.push(given); if (given[0] === 'elevenlabs/eleven-v3') throw Error('down'); return made; };
    check('where it fails, her first voice stands in', (await say()).status === 200 && last1()[0] === 'elevenlabs/eleven-flash-v2-5');
    await s.bucket.put('river/voice', '{"gone":true}');
    check('a kept voice that is no longer on the list is no reason to say nothing', (await say()).status === 200 && last1()[0] === 'elevenlabs/eleven-flash-v2-5');
  } finally { globalThis.fetch = real; globalThis.setTimeout = wait; }
}

// ── Hearing when the grower has stopped (/hear) ──
{
  // Node has no WebSocketPair and no 101 answer, so both are stood in for; the live service is the only place the real ones are tried.
  const realResponse = globalThis.Response, realPair = globalThis.WebSocketPair, wait = globalThis.setTimeout, clear = globalThis.clearTimeout;
  class Sock {
    constructor() { this.on = {}; this.sent = []; this.closed = null; }
    accept() { this.accepted = this.binaryType; }
    addEventListener(kind, f) { (this.on[kind] ||= []).push(f); }
    send(data) { if (this.closed !== null) throw Error('closed'); this.sent.push(data); }
    close(code) { if (this.closed === null) this.closed = code; }
    fire(kind, event = {}) { for (const f of this.on[kind] || []) f(event); }
    words() { return this.sent.map(x => JSON.parse(x)); }
  }
  let pair, line, fails = false; const runs = [], timers = [];
  globalThis.WebSocketPair = class { constructor() { pair = this; this[0] = new Sock(); this[1] = new Sock(); } };
  globalThis.Response = class extends realResponse {
    constructor(body, init = {}) { super(body, init.status === 101 ? { ...init, status:200 } : init); if (init.status === 101) { this.opened = true; this.webSocket = init.webSocket; } }
  };
  globalThis.setTimeout = (f, ms) => { if (ms !== 20000) return wait(f, ms); timers.push(f); return { mine:timers.length }; };
  globalThis.clearTimeout = t => { if (t?.mine) timers[t.mine - 1] = null; else clear(t); };
  try {
    const s = make(), token = (await login(s)).token;
    s.env.RIVER_AI = { run:async (...given) => { runs.push(given); if (fails) throw Error('down'); return { webSocket:line = new Sock() }; } };
    const ticket = async (opts = {}) => (await (await ask(s, 'hear', { method:'POST', token, ...opts })).json()).ticket;
    const open = (t, { path = 'hear', origin, e, upgrade = 'websocket' } = {}) => ask(s, path, { origin, e, headers:{ upgrade, 'sec-websocket-protocol':'scout, ' + t } });
    const hears = (transcript, event = 'Update') => line.fire('message', { data:JSON.stringify({ type:'TurnInfo', event, transcript }) });
    const key = () => [...s.store.keys()].find(k => k.startsWith('river/hear/')), kept = async () => (await s.bucket.get(key())).json();
    const before = [...s.store.keys()];

    check('a ticket is for the signed-in owner, from the planner',
      (await ask(s, 'hear', { method:'POST' })).status === 401 && (await ask(s, 'hear', { method:'POST', token, origin:'http://localhost:8000' })).status !== 200 &&
      (await ask(s, 'f/friend/hear', { method:'POST', token })).status !== 200 && (await ask(s, 'hear', { method:'POST', token, e:{ ...s.env, RIVER_AI:undefined } })).status === 503);
    const one = await ticket();
    check('a ticket does not open the plan, and the sign-in does not open a line',
      (await ask(s, 'plan', { token:one })).status === 401 && (await open(token)).status === 401 && !one.includes(token) && !runs.length);
    const [, , nonce, sig] = one.split('.'), longer = `hear.${Math.floor(clock / 1000) + 9999}.${nonce}.${sig}`;
    check('a ticket that was changed, one sent from another site or to a friend\'s farm, and a plain request open nothing',
      (await open(longer)).status === 401 && (await open(one.slice(0, -2) + 'AA')).status === 401 && !(await open(one, { origin:'http://localhost:8000' })).opened &&
      !(await open(one, { path:'f/friend/hear' })).opened && !(await open(one, { upgrade:'' })).opened && !runs.length);

    const r = await open(one);
    check('a good ticket opens one line, to the listener that knows when he has stopped, and the sound is not used for training',
      r.opened && r.headers.get('sec-websocket-protocol') === 'scout' && r.webSocket === pair[0] && runs.length === 1 && runs[0][0] === '@cf/deepgram/flux' &&
      runs[0][1].sample_rate === '16000' && runs[0][1].mip_opt_out === 'true' && runs[0][1].eot_timeout_ms === '1000' && runs[0][2].websocket === true, runs[0]);
    check('the same ticket opens no second line', (await open(one)).status === 401 && runs.length === 1);
    const clip = new Uint8Array([1, 2, 3, 4]).buffer;
    pair[1].fire('message', { data:clip });
    check('his sound goes on as it came, to a line set to take it', line.sent[0] === clip && line.accepted === 'arraybuffer' && pair[1].accepted === 'arraybuffer');
    line.fire('message', { data:'{"type":"Connected"}' }); line.fire('message', { data:'not json' }); hears('', 'EndOfTurn');
    hears('eight and a half'); hears('eight and a half'); hears('eight and a half pounds', 'EagerEndOfTurn'); hears('eight and a half pounds', 'TurnResumed');
    check('nothing said yet does not end the line, and each new word is passed on once', line.closed === null && JSON.stringify(pair[1].words()) ===
      '[{"text":"eight and a half"},{"text":"eight and a half pounds","soon":true},{"text":"eight and a half pounds"}]', pair[1].sent);
    hears('eight and a half pounds of  tomatoes,\n House A, bed two.', 'EndOfTurn'); hears('and more');
    check('when he has stopped, the words come whole, once, and both ends close', JSON.stringify(pair[1].words().at(-1)) === '{"text":"eight and a half pounds of tomatoes, House A, bed two.","done":true}' &&
      pair[1].sent.length === 4 && line.closed === 1000 && pair[1].closed === 1000 && timers[0] === null, pair[1].sent);

    await open(await ticket()); hears('nine pounds of'); timers.at(-1)();
    check('after twenty seconds it closes and says the words were cut', JSON.stringify(pair[1].words().at(-1)) === '{"text":"nine pounds of","done":true,"cut":true}' && line.closed === 1000);
    await open(await ticket()); hears('nine'); pair[1].fire('close');
    check('leaving the page closes the listener', line.closed === 1000 && timers.at(-1) === null);
    await open(await ticket()); hears('nine pounds'); line.fire('close');
    check('a listener that drops never passes for a finished sentence', pair[1].closed === 1000 && !pair[1].words().some(w => w.done));
    await open(await ticket()); pair[1].fire('message', { data:new ArrayBuffer(800000) }); const took = line.sent.length; pair[1].fire('message', { data:new ArrayBuffer(2) });
    check('more sound than twenty seconds holds closes it', took === 1 && line.sent.length === 1 && line.closed === 1000);
    await open(await ticket()); pair[1].fire('message', { data:'{"type":"Configure"}' });
    check('the page cannot give the listener orders', !line.sent.length && line.closed === 1000);
    fails = true; check('a listener that is down is a plain status', (await open(await ticket())).status === 502); fails = false;

    const late = await ticket(); later(31); check('a ticket is good for half a minute', (await open(late)).status === 401);
    const k = await kept();
    check('neither the words nor the sound is kept: only the count, and tickets that could still be used',
      [...s.store.keys()].filter(x => !before.includes(x)).join() === key() && Object.keys(k).sort().join() === 'n,used' && k.n === 7 && k.used.every(u => u.length === 2) && !/pounds/.test(JSON.stringify(k)), k);
    await open(await ticket()); check('and old ones are let go of', (await kept()).used.length === 1);
    clock = Date.UTC(2026, 11, 1, 23, 59, 50); const night = await ticket(), first = (await open(night)).opened; later(15);
    check('a ticket is used once even across midnight', first && (await open(night)).status === 401);
    const both = await ticket(), two = await Promise.all([open(both), open(both)]);
    check('two hands on one ticket open one line', two.filter(x => x.opened).length === 1);
    const now = [...s.store.keys()].filter(x => x.startsWith('river/hear/')).at(-1);
    await s.bucket.put(now, '{"n":299,"used":[]}');
    const asked = runs.length; await open(await ticket());
    check("the lines have a day's limit of their own", (await open(await ticket())).status === 429 && runs.length === asked + 1);
  } finally { globalThis.Response = realResponse; globalThis.WebSocketPair = realPair; globalThis.setTimeout = wait; globalThis.clearTimeout = clear; }
}

// ── Scout's questions (/river) ──
const SAYS = (answer, topic = 'map') => ({ action:'answer', look:'none', name:'', day:'', topic, answer });
const LOOKS = (look, name, day = '') => ({ action:'look', look, name, day, topic:'map', answer:'' });
// Claude's reply as Cloudflare hands it over: a thinking block first, then the words
const SONNET = 'anthropic/claude-sonnet-5.6', OLDER = '@cf/openai/gpt-oss-120b';
const CLAUDE = (said, stop_reason = 'end_turn') => ({ type:'message', role:'assistant', stop_reason, content:[{ type:'thinking', thinking:'{"not":"this"}', signature:'x' },
  { type:'text', text:typeof said === 'string' ? said : JSON.stringify(said) }] });
const BED = { kind:'bed', asked:'House A bed 2', place:'House A bed 2', day:'Jun 27, 2027', plantings:[{ crop:'Tomato', variety:'Ember Field', place:'House A bed 2', plants:64, plantOut:'Apr 3, 2027', firstPick:'Jun 18, 2027', lastPick:'Jul 1, 2027' }] };
// one record of each of the four that hold what was read, forecast, picked and watered; the planner's own are held to the same list in tests/scoutreads_check.py
const HOUSE = { kind:'house', asked:'House A', place:'House A', day:'Sunday, Jun 27, 2027', now:{ readAt:'Jun 27, 2027, 11:55 AM', temperatureF:82, humidityPct:71, setPointF:62, heat:'off', ventsOpenPct:40 },
  night:{ from:'Saturday, Jun 26, 2027', to:'Sunday, Jun 27, 2027', lowF:56, lowAt:'5 AM', lowestOutsideF:57, mainHeatRan:'1.5 hours' } };
const WEATHER = { kind:'weather', asked:'', madeAt:'Jun 27, 2027, 11 AM', days:[{ day:'Monday, Jun 28, 2027', highF:81, lowF:61, rainChancePct:70, gustMph:14 }], watch:['Rain likely 1 pm to 6 pm Monday, 70% chance'] };
const HARVEST = { kind:'harvest', asked:'', of:'everything', day:'Tuesday, Jun 22, 2027', kindsPickedThatDay:1, thatDay:[{ crop:'Tomatoes', amount:18.5, unit:'lb' }], thatDayPounds:18.5 };
const ZONE = { kind:'zone', asked:'House A', zone:'House A tomatoes', beds:['House A bed 2'], crops:['Tomatoes'], approval:'approved', minutesADay:31, lastWeekMinutesADay:24, days:[{ day:'Monday, Jun 21, 2027', minutes:24, usableWaterPct:67 }] };
const STEER = { kind:'steering', asked:'House A', place:'House A', day:'Sunday, Jun 27, 2027', decision:'move', walkedOn:'Friday, Jun 25, 2027', plants:'Your full-size tomatoes are putting too much into leaves', move:'Drier beds',
  how:'Skip water on the next bright day, beds 1 to 3.', why:'Letting the bed run down once, and holding it there, pushes to fruit.', ruledOut:[{ way:'Warmer days', reason:'The house already hits 86°.' }], alsoOpen:['More fruit'],
  restsOn:['the forecast'], missing:['a soil meter reading'], hoursNotRead:['Thu, Jun 24, 6 PM to Fri, Jun 25, 5 AM'], hoursNotReadInAll:11 };
{
  const s = make(), token = (await login(s)).token, calls = [];
  let response = SAYS('Which seedlings?', 'nursery');
  s.env.RIVER_AI = { run:async (model, input) => { if (model !== SONNET) return { response }; calls.push(input); return CLAUDE(response); } };
  const go = (data = { text:'Seedling help', today:'2027-06-27', reads:[] }, opts = {}) =>
    ask(s, 'river', { method:'POST', token, body:JSON.stringify(data), ...opts });
  const with_ = (reads, more = {}) => go({ text:'What is in House A bed 2?', today:'2027-06-27', reads, ...more });
  check('Scout needs an owner token and the planner origin',
    (await go(undefined, { token:null })).status === 401 &&
    (await go(undefined, { origin:'http://localhost:8000' })).status !== 200 &&
    (await ask(s, 'f/friend/river', { token, method:'POST', body:'{"text":"Hello"}' })).status !== 200);
  check('Scout rejects added plan context, blank or very long submissions before inference',
    (await go({ text:'Ask', plan:{} })).status === 400 && (await go({ text:' ' })).status === 400 &&
    (await go({ text:'Ask', today:'2027-06-27', reads:[], history:[] })).status === 400 &&
    (await go({ text:'x'.repeat(481) })).status === 400 && !calls.length);
  // what may not be sent, whatever a page puts in the request
  const refused = [];
  for (const [name, bad] of Object.entries({
    'a price in a planting': [{ ...BED, plantings:[{ ...BED.plantings[0], price:4 }] }],
    'a customer on a record': [{ ...BED, customer:'Wicked Oyster' }],
    'who a planting is grown for': [{ ...BED, plantings:[{ ...BED.plantings[0], grownFor:'Pheasant Group' }] }],
    'a note': [{ ...BED, note:'call Johnny' }],
    'a dollar figure inside a permitted field': [{ ...BED, plantings:[{ ...BED.plantings[0], variety:'Ember Field $4.00' }] }],
    'an email address inside a permitted field': [{ ...BED, place:'chef@example.com' }],
    'an order': [{ kind:'orders', asked:'this week' }], 'an invoice': [{ kind:'invoice', asked:'1001' }],
    'a price on a pick': [{ ...HARVEST, thatDay:[{ ...HARVEST.thatDay[0], price:4 }] }], 'what a week of picks was worth': [{ ...HARVEST, weekDollars:74 }],
    'whom a pick is for': [{ ...HARVEST, thatDay:[{ ...HARVEST.thatDay[0], buyer:'Wicked Oyster' }] }], 'a note on a house': [{ ...HOUSE, note:'door left open' }],
    'a setting inside a house\'s reading': [{ ...HOUSE, now:{ ...HOUSE.now, serial:'HG-1' } }], 'where the farm is': [{ ...WEATHER, lat:41.9 }], 'a clock\'s own number': [{ ...ZONE, relay:1201 }],
    'a set point beside a house\'s move': [{ ...STEER, setTo:62 }], 'a move of a page\'s own': [{ ...STEER, ruledOut:[{ ...STEER.ruledOut[0], instead:'More water' }] }], 'a passage as the reason': [{ ...STEER, why:'x'.repeat(241) }],
    'a kind that is a property of every object': [{ kind:'constructor' }],
    'a long passage in a permitted field': [{ ...BED, place:'x'.repeat(81) }],
    'a fourth record': [BED, BED, BED, BED], 'the plan itself': [{ kind:'bed', asked:'all', plantings:Array(11).fill(BED.plantings[0]) }], 'something that is not a list': { 0:BED }
  })) if ((await with_(bad)).status !== 400) refused.push(name);
  check('the service refuses every record or field that is not on its list, and the AI never sees it', !refused.length && !calls.length, refused);
  check('an authenticated planner can discover the opt-in service', (await (await ask(s,'state',{token})).json()).river === true && (await (await ask(s,'state',{token})).json()).voice === true);
  const result = await go();
  check('the model receives only static instructions, the submitted text and the day',
    result.ok && (await result.json()).topic === 'nursery' && calls[0].messages.length === 1 &&
    calls[0].messages[0].content === JSON.stringify({ question:'Seedling help', today:'2027-06-27', records:[] }) && !JSON.stringify(calls).includes(token));
  // a follow-up: the last two questions and the name of what is open, and nothing else about them
  const EARLIER = ['When can I plant tomatoes in House A?', 'Is House A bed 2 ready?'], OPEN = 'House A bed 2, Ember Field';
  const sentWith = async more => { const r = await go({ text:'Why not earlier?', today:'2027-06-27', reads:[], ...more }); return r.ok && calls.at(-1).messages[0].content; };
  check('a follow-up reaches the AI with the last two questions and what is open',
    await sentWith({ before:EARLIER, open:OPEN }) === JSON.stringify({ before:EARLIER, open:OPEN, question:'Why not earlier?', today:'2027-06-27', records:[] }) &&
    await sentWith({ before:[] }) === JSON.stringify({ question:'Why not earlier?', today:'2027-06-27', records:[] }));
  const day = async () => (await s.bucket.get([...s.store.keys()].find(k => k.startsWith('river/')))).json(), asked = calls.length, counted = await day(), let_in = [];
  for (const [name, bad] of Object.entries({
    'a third question': { before:[...EARLIER, 'And before that?'] }, 'a question over 480 characters': { before:['x'.repeat(481)] }, 'a blank one': { before:[' '] },
    'what Scout answered': { before:[{ question:'When?', answer:'April 3.' }] }, 'words that are no list': { before:'When?' }, 'a price in one': { before:['Is $4 fair for lettuce?'] },
    'an address in one': { before:['Tell chef@example.com'] }, 'a long name': { open:'x'.repeat(81) }, 'a price in the name': { open:'House A $4' }, 'a bed\'s record as its name': { open:{ id:'b1', note:'wet' } },
    'an empty name': { open:'' }, 'the answers beside the questions': { before:EARLIER, answers:['April 3.'] }, 'a note beside them': { before:EARLIER, note:'call Johnny' }
  })) if ((await go({ text:'Why?', today:'2027-06-27', reads:[], ...bad })).status !== 400) let_in.push(name);
  check('a follow-up with anything else is refused, before the AI and before it counts as one of the day\'s calls', !let_in.length && calls.length === asked && await day() === counted, let_in);
  check('a page from before the look-ups cannot send them', (await go({ text:'Why?', before:EARLIER })).status === 400 && calls.length === asked);
  response = SAYS('It needs 12 more days.');
  let got = await (await go({ text:'Why not earlier?', today:'2027-06-27', reads:[], before:['Can I sow in 10 days?'], open:OPEN })).json();
  check('a figure no question holds is still held back in a follow-up', got.held?.join() === '12', got);
  response = LOOKS('bed', 'House A bed 2');
  got = await (await with_([])).json();
  check('the AI may ask for one record, by kind, name and day', JSON.stringify(got) === '{"look":{"kind":"bed","name":"House A bed 2","day":""},"model":"claude-sonnet-5.6"}', got);
  response = SAYS('Ember Field tomatoes, 64 plants, to pick until Jul 1.');
  got = await (await with_([BED])).json();
  check('an answer whose figures are all in the record is passed on', got.answer === response.answer, got);
  response = SAYS('Ember Field tomatoes, about 70 plants.');
  got = await (await with_([BED])).json();
  check('a figure that is in neither the question nor the records is not passed on', !/70/.test(got.answer) && /isn’t in your records/.test(got.answer), got);
  response = SAYS('You have twelve trays ready.');
  got = await (await with_([])).json();
  check('nor is one written as a word', !/twelve/.test(got.answer), got);
  for (const said of ['Space them eighteen inches apart.', 'About seventy plants.', 'Ninety days to pick.', 'You have a thousand seeds.', 'Twenty-five plants.',
    'Two hundred and fifty plants.', 'Keep it at 3 degrees.', 'Pick 27 lb.']) {
    response = SAYS(said);
    got = await (await with_([BED])).json();
    check('a figure not in the records is not passed on: ' + said, got.answer !== said && /isn’t in your records/.test(got.answer), got);
  }
  for (const said of ['House A bed two, sixty-four plants.', 'Ember Field, sixty-four plants, picking until July 1.', 'One thing to check: the plants out on Apr 3, 2027.', 'Picking started June 18th.']) {
    response = SAYS(said);
    got = await (await with_([BED])).json();
    check('figures and dates that are in the records are passed on: ' + said, got.answer === said, got);
  }
  for (const [said, records] of [['It got down to 56 degrees in House A at 5 this morning.', [HOUSE]], ['Yes, there\u2019s a 70 percent chance of rain on Monday, June 28.', [WEATHER]],
    ['You picked 18.5 pounds that Tuesday, all of it tomatoes.', [HARVEST]], ['It gets thirty-one minutes a day, up from 24, and the week is approved.', [ZONE, HOUSE, WEATHER]]]) {
    response = SAYS(said);
    got = await (await with_(records)).json();
    check('an answer from a house, the forecast, the picks or a zone is passed on: ' + said, got.answer === said, got);
  }
  response = SAYS('It got down to 48 degrees in House A.');
  got = await (await with_([HOUSE])).json();
  check('a temperature the house never had is not passed on', !/48/.test(got.answer), got);
  response = LOOKS('house', 'House A', '2027-06-23');
  check('the AI may ask for a house on a day', (await (await with_([])).json()).look?.kind === 'house');
  // the service is live before the page that can look a house's week up, so only a page that says so is offered it
  response = LOOKS('steering', 'House A');
  const old = await with_([]), offered = calls.at(-1), fresh = await with_([], { steering:true }), told = calls.at(-1);
  check('a house\'s week is offered only to a page that can look it up', old.status === 502 && !/steering/.test(offered.system + JSON.stringify(offered.output_config)) &&
    (await fresh.json()).look?.kind === 'steering' && told.output_config.format.schema.properties.look.enum.includes('steering') && /steering: name is one greenhouse/.test(told.system), [old.status]);
  check('and nothing but a yes says so', (await with_([], { steering:'House A' })).status === 400);
  response = SAYS('The house already hits 86 degrees, so warmer days are out. The move is drier beds.');
  got = await (await with_([STEER], { steering:true })).json();
  check('an answer from a house\'s week is passed on', got.answer === response.answer, got);
  const most = { ...STEER, how:'x'.repeat(380), midday:'Water today', restsOn:Array(14).fill('the forecast'), missing:Array(11).fill('the forecast'), hoursNotRead:['3 earlier stretches', ...Array(5).fill(STEER.hoursNotRead[0])], hoursLookedAt:'the last 7 days' };
  check('the fullest week a house can have is taken, three at once', (await with_([most, { ...most, asked:'House B' }, { ...most, asked:'Glass' }], { steering:true })).ok);
  response = SAYS('Go to 72 degrees instead.');
  got = await (await with_([STEER], { steering:true })).json();
  check('and a figure the farm model did not give is not', !/72/.test(got.answer), got);
  response = LOOKS('orders', 'this week');
  check('a look-up that is not on the list is refused', (await with_([])).status === 502);
  response = LOOKS('bed', 'House A bed 3');
  check('no more look-ups after the last turn', (await with_([BED], { last:true })).status === 502 && calls.at(-1).output_config.format.schema.properties.action.enum.join() === 'answer');
  // a page from before the look-ups sends the words alone
  response = SAYS('Open Map.');
  got = await go({ text:'Where is the map?' });
  check('an older page still gets a plain answer', got.ok && JSON.stringify(await got.json()) === '{"topic":"map","answer":"Open Map.","model":"claude-sonnet-5.6"}' && calls.at(-1).messages[0].content === 'Where is the map?');
  response = { ...response, plantingId:1 };
  check('an invented action argument is refused', (await go()).status === 502);
  response = SAYS('Done.', 'runPump');
  check('a topic that is not on the list is refused', (await go()).status === 502);
  response = SAYS('x'.repeat(481));
  check('an answer over 480 characters is refused', (await go()).status === 502);
  response = 'not JSON';
  check('a reply that cannot be read is the service\'s fault, not the grower\'s', (await go()).status === 502);
  response = SAYS('Open Map.');
  for (let n = calls.length; n < 59; n++) await go();
  const pair = await Promise.all([go(),go()]);
  check('two devices compete for the last of the day\'s sixty calls without touching the plan',
    pair.filter(x => x.ok).length === 1 && pair.some(x => x.status === 429) &&
    calls.length === 60 && !(await s.bucket.head('plan')), [calls.length, pair.map(x => x.status)]);
  check('the status page says whether Scout\'s AI is bound', /RIVER_AI: yes/.test(await (await ask(s, '')).text()) && /RIVER_AI: no/.test(await (await ask(make(), '')).text()));
}
{
  // Claude Sonnet first, the older AI when it cannot answer (#1131)
  const s = make(), token = (await login(s)).token, runs = [];
  let sonnet, older = { response:SAYS('From the older one.') };
  const give = x => { if (x instanceof Error) throw x; return x; };
  s.env.RIVER_AI = { run:async (...a) => { runs.push(a); return give(a[0] === SONNET ? await sonnet : older); } };
  const go = async (answer, back) => {
    sonnet = answer; if (back !== undefined) older = back; runs.length = 0;
    const r = await ask(s, 'river', { method:'POST', token, body:JSON.stringify({ text:'What is in House A bed 2?', today:'2027-06-27', reads:[BED] }) });
    return { status:r.status, ...await r.json(), asked:runs.map(x => x[0]).join() };
  };
  const used = async () => (await s.bucket.get([...s.store.keys()].find(k => k.startsWith('river/')))).json();
  let r = await go(CLAUDE(SAYS('Ember Field, 64 plants.')));
  const [model, input, options] = runs[0];
  check('Claude Sonnet is asked once, and a reply that opens with its thinking is read', r.answer === 'Ember Field, 64 plants.' && r.model === 'claude-sonnet-5.6' && !r.first && r.asked === SONNET, r);
  check('Sonnet is sent the instructions, the question and its records, and no field it refuses', model === SONNET &&
    Object.keys(input).sort().join() === 'max_tokens,messages,output_config,system' && input.output_config.effort === 'low' && input.max_tokens >= 1900 &&
    JSON.stringify(input.messages) === JSON.stringify([{ role:'user', content:JSON.stringify({ question:'What is in House A bed 2?', today:'2027-06-27', records:[BED] }) }]) && !JSON.stringify(input).includes(token), input);
  check('it goes through the gateway named scout, unlogged and never from a cache', JSON.stringify(options) === '{"gateway":{"id":"scout","collectLog":false,"skipCache":true}}', options);
  r = await go(CLAUDE(SAYS('Ember Field, about 70 plants.')));
  check('a figure Sonnet made up is held back, and is not asked of the other AI', !/70/.test(r.answer) && r.held.join() === '70' && /isn’t in your records/.test(r.answer) && r.asked === SONNET, r);
  const before = await used(), wrong = [];
  const cases = { credits:Error('402: Insufficient wholesale credits'), budget:Error('2045: Spend limit exceeded: $25 per 30 days'), 'error 7003':Error('7003: User Input Error, secret-ish words'), error:Error('gone'), cut:CLAUDE('{"action":"ans', 'max_tokens'),
    stopped:CLAUDE('', 'schema_enforcement_failed'), unread:CLAUDE('Open Map.'), shape:CLAUDE({ ...SAYS('Hi.'), run:'pump' }), long:CLAUDE(SAYS('x'.repeat(481))), look:CLAUDE(LOOKS('orders', 'this week')) };
  for (const [why, reply] of Object.entries(cases)) {
    const a = await go(reply);
    if (a.answer !== 'From the older one.' || a.model !== 'gpt-oss-120b' || a.first !== why || a.asked !== SONNET + ',' + OLDER || /secret/.test(JSON.stringify(a))) wrong.push([why, a]);
  }
  check('no credits, an error or a reply that cannot be used: the older AI is asked once and says so', !wrong.length, wrong);
  check('and each is one of the day\'s calls, not two', (await used()) - before === Object.keys(cases).length, [before, await used()]);
  r = await go({ error:{ code:402, message:'Insufficient wholesale credits' } });
  check('an error handed back instead of thrown is read the same way', r.first === 'credits' && r.model === 'gpt-oss-120b', r);
  r = await go(CLAUDE('', 'refusal'));
  check('a refusal stands: the other AI is not asked', r.status === 200 && r.asked === SONNET && r.model === 'claude-sonnet-5.6' && /can’t answer/.test(r.answer), r);
  const wait = globalThis.setTimeout; let given = 0;
  globalThis.setTimeout = (f, ms) => { given = ms; return wait(f, 0); };
  r = await go(new Promise(() => {}));
  globalThis.setTimeout = wait;
  check('a slow Sonnet is given twenty seconds, then the older AI answers', given === 20000 && r.first === 'slow' && r.answer === 'From the older one.', [given, r]);
  runs.length = 0;
  r = await ask(s, 'river', { method:'POST', token, body:JSON.stringify({ text:'What is in House A bed 2?', today:'2027-06-27', reads:[BED], older:true }) });
  check('later in a question Sonnet was slow on, only the older AI is asked', runs.map(x => x[0]).join() === OLDER && (await r.json()).first === 'slow', runs.length);
  r = await go(Error('402'), Error('down'));
  check('with both out, it says so', r.status === 502 && r.asked === SONNET + ',' + OLDER, r);
}
{
  // the days of a pick, however they are said (#1076)
  const s = make(), token = (await login(s)).token;
  const two = { ...BED, plantings:[['Ember Field', 'Jul 21, 2027'], ['Sable Sprite', 'Jul 22, 2027']].map(([variety, firstPick]) => ({ variety, firstPick, plants:64, plantOut:'May 12, 2027' })) };
  const said = async answer => {
    s.env.RIVER_AI = { run:async () => CLAUDE(SAYS(answer)) };
    return (await (await ask(s, 'river', { method:'POST', token, body:JSON.stringify({ text:'When is it ready?', today:'2027-06-27', reads:[two] }) })).json()).answer === answer;
  };
  const lost = [], through = [];
  for (const a of ['Ready July 21–22.', 'Ready July 21-22 in House A.', 'Between July 21 and 22, 2027.', 'From 21 July.', 'The 21st and 22nd of July 2027.', 'July 21 and 22 for the two varieties.', 'July 21st and the 22nd.', 'July 21 and 22, 2027 in House A.', 'Ready Jul\u202f21,\u00a02027.', 'Jul\u202f21\u2011Jul\u202f22.'])
    if (!await said(a)) lost.push(a);
  check('a range of days and a day-first date pass when each day is in the records', !lost.length, lost);
  for (const a of ['Ready July 21–25.', 'Ready July 20 to 22.', 'Ready 23 July.', 'July 21 and 22 plants.', 'July 21 and 22 on order.', 'July 21, 22% humidity.', 'July 21 and 22.5 lb.', 'About 12 may be ready.', 'Pick 22 lb by July 21.', 'Space the 21 marigolds.', 'Ready 21 August.', 'Sow on 22 July, 1500 seeds.', 'July 22, 1500 seeds.', 'July 21 and 22, 1500.', 'Ready July 21, 2026.', 'July 21 and 22\u202fplants.', 'Ready Jul\u202f25.'])
    if (await said(a)) through.push(a);
  check('a day that is not in the records is held back, and so is a count or an amount that only matches a day', !through.length, through);
}
{
  // Both devices read the same count before either writes: the bucket, not the reading, has to settle who gets the slot.
  const s = make(), token = (await login(s)).token;
  let answered = 0;
  s.env.RIVER_AI = { run:async () => { answered++; return CLAUDE(SAYS('Open Map.')); } };
  const go = () => ask(s, 'river', { method:'POST', token, body:'{"text":"Where is bed 2?"}' });
  await go();
  const used = [...s.store.keys()].find(k => k.startsWith('river/'));
  await s.bucket.put(used, '59');
  const get = s.bucket.get; let waiting = [], reads = 0;
  s.bucket.get = async name => {
    const got = await get.call(s.bucket, name);
    if (name === used && ++reads <= 2) await new Promise(go => { waiting.push(go); if (waiting.length === 2) waiting.forEach(f => f()); });
    return got;
  };
  answered = 0;
  const pair = await Promise.all([go(), go()]);
  check('two devices that read the same count cannot both take the last question', pair.map(x => x.status).sort().join() === '200,429' && answered === 1, [pair.map(x => x.status), answered]);
}

// ── signing in with an emailed code ──
{
  const FROM = 'code@farm.example', MEADOW = 'meadow green radish four', ME = 'grower@farm.example';
  let putBack = () => {};
  const open = (options, extra = {}) => {
    putBack();
    const f = make(options), mail = Object.assign([], { key: 'mail key' });
    putBack = fakeMail(mail);
    f.env = { ...f.env, SYNC_FARMS: JSON.stringify({ meadow: MEADOW }), SIGNIN_OPEN: '1', SIGNIN_FROM: FROM, RESEND_KEY: mail.key, ...extra };
    return { ...f, mail };
  };
  const post = async (f, path, sent, token) => { const got = await ask(f, path, { method: 'POST', token, body: JSON.stringify(sent) }), text = await got.text(); return { status: got.status, text, ...JSON.parse(text) }; };
  const invite = async (f, email, slug, key = KEY) => {
    const at = slug ? `f/${slug}/` : '', token = (await post(f, at + 'login', { key })).token;
    return { token, ...(await post(f, at + 'signin', { add: email }, token)) };
  };
  const figures = f => f.mail.at(-1).text.match(/\d{3} \d{3}/)[0].replace(' ', '');
  const wrongOf = code => String((+code + 1) % 1e6).padStart(6, '0');

  for (const [name, extra] of [['the switch', { SIGNIN_OPEN: '0' }], ['the key to mail with', { RESEND_KEY: '' }], ['an address to send from', { SIGNIN_FROM: '' }]]) {
    const f = open({}, extra);
    await invite(f, ME);
    const told = await (await ask(f, 'code')).json(), a = await post(f, 'code', { email: ME }), b = await post(f, 'code/check', { ticket: 'a'.repeat(43), code: '123456' });
    check('without ' + name + ' no code is sent or taken, and the page is told so', told.open === false && a.status === 404 && b.status === 404 && !f.mail.length, [told, a.status, b.status]);
  }

  const f = open(), before = await Promise.all([login(f), login(f), login(f)]), mine = await invite(f, '  Grower@Farm.example ');
  const plan = await putPlan(f, mine.token, 'BED 7, 40 LB', 'none');
  check('the owner names an address that may sign in, kept in small letters', mine.status === 200 && mine.people.length === 1 && mine.people[0].email === ME && plan.status === 200, mine);
  const asked = await post(f, 'code', { email: 'GROWER@farm.example' }), code = figures(f);
  const link = f.mail[0].text.match(/https:\S+/)[0], [, ticketIn, codeIn] = link.match(/#in=([\w-]{43})\.(\d{6})$/) || [];
  check('the button in the mail carries the same code, after the # where no server sees it', link.startsWith('https://planner.farmerjosh.com/#') && ticketIn === asked.ticket && codeIn === code && f.mail[0].html.includes(`href="${link}"`), link);
  check('six figures go to that address alone, from the address set for it', f.mail.length === 1 && f.mail[0].to.join() === ME && f.mail[0].from.endsWith(` <${FROM}>`) && /^\d{6}$/.test(code) && !asked.text.includes(code), f.mail);
  const nobody = await post(f, 'code', { email: 'someone@else.example' });
  check('an address nobody named gets the same answer and no mail', nobody.status === asked.status && Object.keys(nobody).join() === Object.keys(asked).join() && nobody.ticket.length === asked.ticket.length && nobody.until === asked.until && f.mail.length === 1, nobody);
  const guess = await post(f, 'code/check', { ticket: nobody.ticket, code: '000000' });
  check('and a guess on it is answered as a wrong code is', [401].includes(guess.status) && (guess.error === 'code' || guess.error === 'old'), guess);
  const wrong = await post(f, 'code/check', { ticket: asked.ticket, code: wrongOf(code) });
  check('a wrong code leaves the farm shut and says how many tries are left', wrong.status === 401 && wrong.error === 'code' && wrong.left === 4 && !wrong.farms, wrong);
  const stray = await post(f, 'code/check', { ticket: nobody.ticket, code });
  check('a code opens nothing on the ticket of another device', stray.status === 401 && !stray.farms, stray);
  const right = await post(f, 'code/check', { ticket: asked.ticket, code }), token = right.farms && right.farms[0].token;
  r = await ask(f, 'plan', { token });
  check('the right code opens the plan of that farm and no other', right.status === 200 && right.farms.length === 1 && right.farms[0].farm === '' && await r.text() === 'BED 7, 40 LB' && (await ask(f, 'f/meadow/state', { token })).status === 401, right);
  const twice = await post(f, 'code/check', { ticket: asked.ticket, code });
  check('a code used once is used up', twice.status === 401 && twice.error === 'old', twice);
  check('devices signed in before stay signed in', (await Promise.all(before.map(x => ask(f, 'state', { token: x.token })))).every(x => x.status === 200));

  const two = await post(f, 'code', { email: ME }), both = await Promise.all([0, 1].map(() => post(f, 'code/check', { ticket: two.ticket, code: figures(f) })));
  check('of two devices that send one code at once, one is let in', both.map(x => x.status).sort().join() === '200,401', both.map(x => x.status));
  const late = await post(f, 'code', { email: ME });
  later(601);
  check('a code is dead after ten minutes', (await post(f, 'code/check', { ticket: late.ticket, code: figures(f) })).error === 'old');
  const many = await post(f, 'code', { email: ME }), last = figures(f), answers = [];
  for (let i = 0; i < 5; i++) answers.push((await post(f, 'code/check', { ticket: many.ticket, code: wrongOf(last) })).left);
  check('after five wrong tries the right code opens nothing', answers.join() === '4,3,2,1,0' && (await post(f, 'code/check', { ticket: many.ticket, code: last })).error === 'old', answers);
  const burst = await post(f, 'code', { email: ME }), tries = await Promise.all(Array.from({ length: 30 }, () => post(f, 'code/check', { ticket: burst.ticket, code: wrongOf(figures(f)) })));
  check('thirty guesses at once get no more than five tries', tries.filter(x => x.error === 'code').length <= 5, tries.filter(x => x.error === 'code').length);
  const gone = await post(f, 'code', { email: ME });
  await post(f, 'signin', { remove: ME }, mine.token);
  check('an address taken off the list before its code is typed opens nothing', (await post(f, 'code/check', { ticket: gone.ticket, code: figures(f) })).error === 'old');
  const shut = await ask(f, 'state', { token }), shutSays = await shut.json();
  check('and the devices it let in are signed out, and told so', shut.status === 401 && shutSays.error === 'signin' && shutSays.out === true, [shut.status, shutSays]);
  check('while the passphrase\'s devices, from before and after, stay in', (await Promise.all([mine.token, ...before.map(x => x.token)].map(token => ask(f, 'state', { token })))).every(x => x.status === 200));
  check('an address stands only in the list of its farm', [...f.store].every(([key, rec]) => key === 'signin/people' || !new TextDecoder().decode(rec.bytes).includes('farm.example')), [...f.store.keys()]);
  later(1300);
  await post(f, 'code', { email: 'someone@else.example' });
  check('what is written down of a code doesn’t name the address it went to', [...f.store].every(([k, rec]) => !k.startsWith('signin/ask/') || !(new TextDecoder().decode(rec.bytes) + JSON.stringify(rec.customMetadata || '')).includes('@')));
  check('old codes are cleared away when the next is asked for', [...f.store.keys()].filter(k => k.startsWith('signin/ask/')).length === 1);

  const g = open();
  await invite(g, ME);
  const each = [];
  for (let i = 0; i < 8; i++) each.push((await post(g, 'code', { email: ME })).status);
  const other = await post(g, 'code', { email: 'someone@else.example' });
  check('an address gets six codes a day, and the others still get theirs', each.join() === '200,200,200,200,200,200,429,429' && g.mail.length === 6 && other.status === 200, each);
  later(3601); check('an hour later it is still shut', (await post(g, 'code', { email: ME })).status === 429);
  later(86400); check('and the next day it is open', (await post(g, 'code', { email: ME })).status === 200);
  const crowd = await Promise.all(Array.from({ length: 60 }, (_, i) => post(g, 'code', { email: `p${i}@else.example` })));
  check('everybody together gets at most forty an hour', crowd.filter(x => x.status === 200).length <= 39, crowd.filter(x => x.status === 200).length);
  check('the passphrase opens the farm while the codes are used up', (await login(g)).status === 200);

  const d = open(), told = [], log = console.log;
  await invite(d, ME); d.mail.down = true;
  console.log = (...x) => told.push(x.join(' '));
  const quiet = await post(d, 'code', { email: ME });
  console.log = log;
  check('with mail down the answer is the same, the log names nobody and the passphrase still opens the farm', quiet.status === 200 && told.length === 1 && told[0].endsWith('(503)') && !told[0].includes('@') && (await login(d)).status === 200, told);

  const m = open();
  await invite(m, ME); await invite(m, ME, 'meadow', MEADOW);
  const t2 = await post(m, 'code', { email: ME }), opened = await post(m, 'code/check', { ticket: t2.ticket, code: figures(m) });
  check('an address on two farms opens both, each with a token of its own', opened.farms.map(x => x.farm).join() === ',meadow' && (await ask(m, 'f/meadow/state', { token: opened.farms[1].token })).status === 200 && (await ask(m, 'state', { token: opened.farms[1].token })).status === 401, opened.farms);
  const bare = await ask(m, 'signin');
  check('the list is told to a signed-in device only', bare.status === 401);
  const mt = (await login(m)).token, bad = await Promise.all(['', 'grower', 'a@b', 'a b@c.example', 'x@y.example\nBcc: z@y.example'].map(email => post(m, 'signin', { add: email }, mt)));
  check('what is not an address is refused', bad.every(x => x.status === 400), bad.map(x => x.status));
  for (let i = 0; i < 19; i++) await post(m, 'signin', { add: `p${i}@farm.example` }, mt);
  check('a farm keeps twenty addresses', (await post(m, 'signin', { add: 'more@farm.example' }, mt)).status === 409);
  // ── each device has a record of its own ──
  {
    const h = open(), YOU = 'ana@farm.example', signIn = async (email, name) => { const { ticket } = await post(h, 'code', { email }); return (await post(h, 'code/check', { ticket, code: figures(h), name })).farms[0].token; };
    const names = x => x.devices.map(d => d.name).sort().join(), list = async token => (await ask(h, 'devices', { token })).json(), up = async token => (await ask(h, 'state', { token })).status;
    const laptop = (await post(h, 'login', { key: KEY, name: 'Farm laptop' })).token;
    for (const email of [ME, YOU]) await post(h, 'signin', { add: email }, laptop);
    const phone = await signIn(ME, 'iPhone de José\n'), pad = await signIn(ME, 'x'.repeat(90)), ana = await signIn(YOU, 'Ana’s phone');
    const all = await list(phone);
    check('the owner sees their own devices, by name, and which one is in hand', names(all) === ['Farm laptop', 'iPhone de José', 'x'.repeat(40)].sort().join() && all.devices.filter(d => d.here).map(d => d.name).join() === 'iPhone de José', all);
    check('and sees the same ones from the laptop that has the passphrase', names(await list(laptop)) === names(all), await list(laptop));
    check('another grower sees only theirs', names(await list(ana)) === 'Ana’s phone', await list(ana));
    const lost = all.devices.find(d => d.name[0] === 'x').id, laptopId = all.devices.find(d => d.name === 'Farm laptop').id;
    await post(h, 'devices', { out: lost }, ana);
    check('and can\'t sign out the owner\'s', await up(pad) === 200);
    const people = [await post(h, 'signin', { add: 'new@farm.example' }, ana), await post(h, 'signin', { remove: ME }, ana), await ask(h, 'signin', { token: ana })].map(x => x.status);
    check('nor say who signs in', people.join() === '403,403,403', people);
    // the lost one is in the middle of using the farm, an hour after it was last seen, as it is signed out
    later(3700);
    const real = h.bucket.head; let once = true;
    h.bucket.head = async key => { const got = await real(key); if (once && key.endsWith(lost)) { once = false; await h.bucket.delete(key); } return got; };
    await up(pad); h.bucket.head = real;
    check('a device signed out while it is asking is not written back', !h.store.has('signin/device/' + lost) && await up(pad) === 401);
    const after = await post(h, 'devices', { out: laptopId }, phone);
    check('one lost device is shut out at once and the others stay in', after.status === 200 && names(after) === 'iPhone de José' && await up(laptop) === 401 && await up(phone) === 200 && await up(ana) === 200, after);
    const parts = phone.split('.'), forged = [parts[0], parts[1], ana.split('.')[2], ...parts.slice(3)].join('.');
    check('a token changed to name another device that is in opens nothing', await up(forged) === 401);
    check('nor does it open another farm', (await ask(h, 'f/meadow/state', { token: phone })).status === 401);
    const named = await post(h, 'devices', { name: 'Field phone' }, phone);
    check('a device can be renamed', names(named) === 'Field phone', named);
    later(3700); await up(phone);
    const seen = (await list(phone)).devices[0];
    check('when it was last here is kept, by the hour', seen.seen - seen.at >= 7000, seen);
    later(8 * 86400);
    const renewed = (await ask(h, 'state', { token: phone })).headers.get('x-lrf-token');
    const id = seen.id; await post(h, 'devices', { out: id }, renewed);
    check('a renewed token is still that device\'s, and ends with it', renewed.startsWith('v3.') && await up(renewed) === 401 && await up(phone) === 401, renewed);
    const again = await signIn(ME, 'Phone two');
    const first = await post(h, 'signin', { remove: ME }, again);
    check('the owner\'s address can\'t be taken off while others are on the farm', first.status === 409 && await up(again) === 200, first);
    // taken off between the right code and the device being written down
    const late = await post(h, 'code', { email: YOU }), put = h.bucket.put; let cut = true;
    h.bucket.put = async (key, ...rest) => { if (cut && key.startsWith('signin/device/')) { cut = false; await post(h, 'signin', { remove: YOU }, again); } return put(key, ...rest); };
    const slipped = await post(h, 'code/check', { ticket: late.ticket, code: figures(h), name: 'Late' }); h.bucket.put = put;
    const left = (await Promise.all([...h.store.keys()].filter(k => k.startsWith('signin/device/')).map(k => h.bucket.head(k)))).map(o => o.customMetadata.name).join();
    check('one taken off as the code is typed is not let in, and leaves no device behind', !cut && slipped.status === 401 && !slipped.farms && !left.includes('Late'), [slipped, left]);
    check('no record of a device names an address', [...h.store].every(([k, rec]) => !k.startsWith('signin/device/') || !JSON.stringify(rec.customMetadata).includes('@')));
    // a farm of its own, whose passphrase stays as the first farm's is changed
    {
      const s = open(), key = (await post(s, 'f/meadow/login', { key: MEADOW })).token, at = (path, sent, token) => post(s, 'f/meadow/' + path, sent, token);
      for (const email of [ME, YOU]) await at('signin', { add: email }, key);
      const enter = async email => { const { ticket } = await post(s, 'code', { email }); return (await post(s, 'code/check', { ticket, code: figures(s), name: email[0] })).farms[0].token; };
      const boss = await enter(ME), anas = await enter(YOU), works = async token => (await ask(s, 'f/meadow/state', { token })).status;
      s.env.SYNC_KEY = 'another passphrase altogether';
      const went = await at('signin', { remove: YOU }, boss);
      check('with the first farm\'s passphrase changed, another farm\'s owner is still its owner, and takes a person off for good', went.status === 200 && await works(anas) === 401 && await works(boss) === 200, went);
    }
    {
      const s = open({}, { SIGNIN_OPEN: '0' }), was = (await login(s)).token;
      s.env.SIGNIN_OPEN = '1'; later(8 * 86400);
      const files = (await ask(s, 'snaps', { token: was })).headers.get('x-lrf-token'), next = (await ask(s, 'state', { token: was })).headers.get('x-lrf-token') || '';
      const its = (await (await ask(s, 'devices', { token: next })).json()).devices || [];
      if (its.length) await post(s, 'devices', { out: its[0].id }, next);
      check('a device from before there were records gets one as its token is renewed, and can then be signed out', !files && next.startsWith('v3.') && its.length === 1 && its[0].here && (await ask(s, 'state', { token: next })).status === 401, [files, next, its]);
    }
    {
      const s = open(), from = ip => (_, i) => ask(s, 'code', { method: 'POST', body: JSON.stringify({ email: `q${ip}${i}@else.example` }), headers: { 'cf-connecting-ip': '192.0.2.' + ip } });
      const one = []; for (let i = 0; i < 12; i++) one.push((await from(1)(0, i)).status);
      check('one place gets ten codes an hour, and another still gets its own', one.filter(x => x === 200).length === 10 && one.at(-1) === 429 && (await from(2)(0, 0)).status === 200, one);
    }
    // ── Google ──
    const HOST = 'planner.farmerjosh.com', there = { origin: 'https://' + HOST };
    const send = async (s, path, sent, token) => { const got = await ask(s, path, { method: 'POST', token, body: JSON.stringify(sent), headers: there }); return { status: got.status, ...(await got.json()) }; };
    {
      const s = open({}, { GOOGLE_CLIENT: 'planner-client', GOOGLE_SECRET: 'google secret' }), google = { secret: 'google secret', people: {}, asked: [] }, back = fakeGoogle(google), G = 'josh@gmail.com', OLD = 'me@oldmail.example', WORK = 'cook@farm.example';
      const key = (await login(s)).token; for (const email of [G, OLD, WORK]) await post(s, 'signin', { add: email }, key);
      const enter = async (claims, change = {}) => {
        const asked = await send(s, 'google', {}), nonce = new URL(asked.url).searchParams.get('nonce');
        google.people.c = { iss: 'https://accounts.google.com', aud: 'planner-client', exp: Math.floor((Date.now()) / 1000) + 3000, sub: '1', email: G, email_verified: true, nonce, ...claims };
        return send(s, 'google/check', { ticket: asked.ticket, code: 'c', name: 'Phone', ...change });
      };
      const ways = await (await ask(s, 'code', { headers: there })).json(), first = await enter({});
      check('Google opens the farm that named the address', ways.google && first.status === 200 && (await ask(s, 'state', { token: first.farms[0].token })).status === 200, [ways, first]);
      const asked = await send(s, 'google', {}), url = new URL(asked.url);
      check('Google is asked for the address and nothing more, and the secret stays here', url.origin === 'https://accounts.google.com' && url.searchParams.get('scope') === 'openid email' && !JSON.stringify(asked).includes('google secret'), asked);
      const bad = {};
      for (const [why, claims, change] of [['another app', { aud: 'other' }], ['another sender', { iss: 'https://evil.example' }], ['out of date', { exp: 1000 }], ['another asking', { nonce: 'x' }], ['no nonce', { nonce: undefined }], ['another ticket', {}, { ticket: 'b'.repeat(43) }]]) bad[why] = (await enter(claims, change)).error;
      check('a note from Google for another app, sender, time or asking opens nothing', Object.values(bad).every(x => x === 'google'), bad);
      check('a used code opens nothing', (await send(s, 'google/check', { ticket: asked.ticket, code: 'c' })).error === 'google');
      check('an address Google only once saw proved gets a mailed code instead', (await enter({ sub: '2', email: OLD })).error === 'mail' && (await enter({ email_verified: false })).error === 'mail');
      const cook = await enter({ sub: '3', email: WORK, hd: 'farm.example' }), next = await enter({ sub: '4', email: WORK, hd: 'farm.example' });
      check('a company address given to a new person does not open the farm for them', cook.status === 200 && next.error === 'nobody', [cook, next]);
      check('nor does an address no farm has named', (await enter({ sub: '5', email: 'who@gmail.com' })).error === 'nobody');
      google.down = true; check('with Google down the page is told so', (await enter({})).status === 502); google.down = false;
      back();
      const none = open(); check('with no Google key the way is not offered', (await (await ask(none, 'code', { headers: there })).json()).google === false && (await send(none, 'google', {})).status === 404);
    }
    // ── Face ID and its like: a device played with real keys ──
    {
      const s = open(), u = b => Buffer.from(b).toString('base64url'), h256 = async b => Buffer.from(await crypto.subtle.digest('SHA-256', b));
      const key = (await login(s)).token; for (const email of [ME, YOU]) await post(s, 'signin', { add: email }, key);
      const enter = async (email, name) => { const { ticket } = await post(s, 'code', { email }); return (await post(s, 'code/check', { ticket, code: figures(s), name })).farms[0].token; };
      const authOf = async (host = HOST, flags = 5) => Buffer.concat([await h256(Buffer.from(host)), Buffer.from([flags, 0, 0, 0, 0])]);
      const clientOf = (type, challenge, origin = there.origin) => Buffer.from(JSON.stringify({ type, challenge, origin, crossOrigin: false }));
      const der = raw => { const int = b => { let i = 0; while (i < 31 && !b[i]) i++; b = b.subarray(i); return Buffer.concat([Buffer.from([2, b.length + (b[0] >> 7)]), b[0] >> 7 ? Buffer.from([0]) : Buffer.alloc(0), b]); }; const x = Buffer.concat([int(raw.subarray(0, 32)), int(raw.subarray(32))]); return Buffer.concat([Buffer.from([0x30, x.length]), x]); };
      const make = async (token, id, alg = -7, opt = {}) => {
        const kind = alg === -7 ? { name: 'ECDSA', namedCurve: 'P-256' } : { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) }, pair = await crypto.subtle.generateKey(kind, true, ['sign', 'verify']);
        const { challenge } = await send(s, 'passkeys', { start: true }, opt.asker || token);
        const got = await send(s, 'passkeys', { add: { id, alg, key: u(await crypto.subtle.exportKey('spki', pair.publicKey)), client: u(clientOf('webauthn.create', challenge)), auth: u(await authOf(HOST, 0x45)) } }, token);
        return { id, alg, pair, got };
      };
      const answer = async (k, opt = {}) => {
        const challenge = opt.challenge || (await send(s, 'passkey', {})).challenge, client = clientOf(opt.type || 'webauthn.get', challenge, opt.origin), auth = await authOf(opt.host, opt.flags);
        const raw = Buffer.from(await crypto.subtle.sign(k.alg === -7 ? { name: 'ECDSA', hash: 'SHA-256' } : k.alg === -257 ? 'RSASSA-PKCS1-v1_5' : {}, k.pair.privateKey, Buffer.concat([auth, await h256(client)])));
        return { id: k.id, client: u(client), auth: u(auth), signature: u(k.alg === -7 ? der(raw) : raw), name: 'Back again' };
      };
      const come = async (k, opt) => send(s, 'passkey/check', await answer(k, opt)), up = async token => (await ask(s, 'state', { token })).status;
      const phone = await enter(ME, 'Phone'), k = await make(phone, 'cred-phone'), inn = await come(k);
      check('a phone that made a passkey opens the farm with it', k.got.passkeys.length === 1 && inn.status === 200 && await up(inn.farms[0].token) === 200, [k.got, inn]);
      let all = 0; for (let i = 0; i < 12; i++) all += (await come(k)).status === 200;
      check('every signature a phone may make is read, whatever its length', all === 12, all);
      const win = await make(await enter(ME, 'Laptop'), 'cred-laptop', -257);
      check('so does a Windows computer that makes the other kind of key', (await come(win)).status === 200, win.got);
      const no = {};
      for (const [why, opt] of [['another page', { origin: 'https://evil.example' }], ['the older address', { origin: 'https://loftyendeavors.github.io' }], ['another address asked for', { host: 'evil.example' }], ['nobody there', { flags: 4 }], ['its owner not known', { flags: 1 }], ['the wrong kind of answer', { type: 'webauthn.create' }], ['a question we never asked', { challenge: u('9999999999.x.y') }]]) no[why] = (await come(k, opt)).status;
      const mixed = await answer(k), other = await answer(win);
      no['another key\'s signature'] = (await send(s, 'passkey/check', { ...mixed, signature: other.signature })).status;
      no['a signature with one bit off'] = (await send(s, 'passkey/check', { ...mixed, signature: mixed.signature.slice(0, -3) + (mixed.signature.at(-3) === 'A' ? 'B' : 'A') + mixed.signature.slice(-2) })).status;
      no['rubbish'] = (await send(s, 'passkey/check', { id: 'x', client: 'x', auth: 'x', signature: 'x' })).status;
      const lateOne = await answer(k); later(301); no['ten minutes late'] = (await send(s, 'passkey/check', lateOne)).status;
      check('an answer that is not this passkey\'s, to our question, from our page, in time, opens nothing', Object.values(no).every(x => x === 401), no);
      const one = await answer(k), both = await Promise.all([0, 1].map(() => send(s, 'passkey/check', one)));
      check('one answer sent twice at once lets one in', both.map(x => x.status).sort().join() === '200,401', both.map(x => x.status));
      const ana = await enter(YOU, 'Ana'), stolen = await make(ana, 'cred-phone'), foreign = await make(ana, 'cred-ana', -7, { asker: phone });
      check('nobody writes over another\'s passkey, or makes one on a question put to another device', stolen.got.status === 400 && foreign.got.status === 400 && (await come(k)).status === 200, [stolen.got, foreign.got]);
      const hers = await make(ana, 'cred-ana2');
      check('a passkey opens the farm for its own grower, who sees only theirs', hers.got.passkeys.length === 1 && (await (await ask(s, 'signin', { token: (await come(hers)).farms[0].token })).status) === 403, hers.got);
      await send(s, 'passkeys', { remove: hers.got.passkeys[0].id }, phone);
      check('and nobody takes off another\'s', (await come(hers)).status === 200);
      check('a device that came in by the passphrase is asked to sign in first', (await send(s, 'passkeys', { start: true }, key)).status === 409);
      const tab = await enter(ME, 'Tablet'), first = await make(tab, 'cred-tablet'), second = await make(tab, 'cred-tablet2'), then = (await (await ask(s, 'devices', { token: key })).json()).devices.find(d => d.name === 'Tablet');
      const swapped = [(await come(first)).status, (await come(second)).status];
      await post(s, 'devices', { out: then.id }, key);
      check('a device has one passkey: a second takes the first one’s place, and both are gone with the device', swapped.join() === '401,200' && [await come(first), await come(second)].every(x => x.status === 401), swapped);
      const list = (await (await ask(s, 'devices', { token: key })).json()).devices, lost = list.find(d => d.name === 'Phone');
      await post(s, 'devices', { out: lost.id }, key);
      check('a phone signed out can\'t come back by Face ID', await up(phone) === 401 && (await come(k)).status === 401 && (await come(win)).status === 200);
      await post(s, 'signin', { remove: YOU }, key);
      check('nor can a person taken off the farm', (await come(hers)).status === 401);
      check('no passkey record names an address', [...s.store].every(([name, rec]) => !name.startsWith('signin/key/') || !(new TextDecoder().decode(rec.bytes) + JSON.stringify(rec.customMetadata)).includes('@')));
      check('the older address is not offered it', (await (await ask(s, 'code')).json()).passkey === false && (await post(s, 'passkey', {})).status === 404);
    }
    // ── who a device belongs to, an invitation, and a farm of one's own ──
    {
      const s = open(), key = (await login(s)).token, MINE = 'joshua@farm.example', NEW = 'new@farm.example', TRY = 'grower@other.example';
      const get = async (path, token) => { const got = await ask(s, path, { token }); return { status: got.status, ...(await got.json()) }; };
      const enter = async (email, name) => { const { ticket } = await post(s, 'code', { email }); return post(s, 'code/check', { ticket, code: figures(s), name }); };
      const first = await post(s, 'me', { email: MINE }, key), numbers = figures(s);
      const stolen = await post(s, 'code/check', { ticket: first.ticket, code: numbers }), owned = await post(s, 'me', { email: MINE, ticket: first.ticket, code: numbers, name: 'Joshua' }, key);
      check('the first address a farm names is one its owner has read a code at, and that code opens no door', stolen.error === 'old' && owned.email === MINE && owned.owner && (await get('signin', key)).people[0].name === 'Joshua', [stolen, owned]);
      check('the device it was done on is that owner’s from then on', !!owned.id && (await get('me', key)).id === owned.id && !owned.token, owned);
      const shed = (await login(s)).token, again = await post(s, 'me', { email: TRY }, shed), over = await post(s, 'me', { email: TRY, ticket: again.ticket, code: figures(s) }, shed);
      check('and nobody takes its place that way', over.status === 409 && (await get('signin', key)).people.length === 1, over);
      const claim = await post(s, 'me', { email: MINE }, shed), theirs = await post(s, 'me', { email: MINE, ticket: claim.ticket, code: figures(s) }, shed);
      check('another device in by the passphrase is the owner’s too once it reads a code at their address', theirs.id === owned.id && theirs.name === 'Joshua' && (await get('signin', key)).people.length === 1, theirs);
      const phone = (await enter(MINE, 'Phone')).farms[0].token, change = await post(s, 'me', { email: NEW }, phone), read = figures(s);
      const wrong = await post(s, 'me', { email: TRY, ticket: change.ticket, code: read }, phone), other = await post(s, 'me', { email: NEW, ticket: change.ticket, code: read }, (await login(s)).token);
      const changed = await post(s, 'me', { email: NEW, ticket: change.ticket, code: read }, phone);
      check('a changed address is one its owner can read, changed by the one who asked, and signs nobody out', wrong.error === 'old' && other.error === 'old' && changed.email === NEW && changed.owner && (await get('state', phone)).status === 200, [wrong, other, changed]);
      check('the address before opens nothing', (await enter(MINE, 'Old')).status === 401);

      const asked = await post(s, 'signin', { invite: { name: 'Ana', kind: 'farm', farm: 'Little River Farm' } }, phone), link = asked.invite, one = { id: link.id, key: link.key };
      const look = await post(s, 'join', { ...one, look: true });
      const both = await Promise.all([0, 1].map(() => post(s, 'join', { ...one, name: 'Ana phone' }))), inn = both.find(x => x.status === 200), ana = inn.farms[0].token;
      check('an invitation says whose it is, and its first press lets that one person in', look.name === 'Ana' && look.farm === 'Little River Farm' && both.map(x => x.status).sort().join() === '200,401' && (await get('state', ana)).status === 200, [look, both.map(x => x.status)]);
      check('used, it opens nothing, and is off the owner’s list', (await post(s, 'join', one)).status === 401 && (await get('signin', phone)).invites.length === 0);
      const bad = await post(s, 'signin', { invite: { name: 'Ben', kind: 'jobs', farm: 'F' } }, phone);
      check('a guessed key opens nothing, and the list never holds a key', (await post(s, 'join', { id: bad.invite.id, key: 'A'.repeat(43) })).status === 401 && !JSON.stringify((await get('signin', phone)).invites).includes(bad.invite.key));
      const ben = await post(s, 'join', { id: bad.invite.id, key: bad.invite.key }), hers = `c1.${ben.crew?.id}.${ben.crew?.key}`, helper = await ask(s, 'crew/my', { token: hers });
      check('one for the day’s jobs gives a helper’s own key, and not the plan', helper.status === 200 && (await ask(s, 'plan', { token: hers })).status === 403 && !ben.farms, [ben, helper.status]);
      const asks = async () => (await get('state', phone)).crew, dayOff = (await get('crew', phone)).people[0];
      await ask(s, 'crew/' + dayOff.id, { method: 'DELETE', token: phone });
      // 412: the page is let in, and only not made of the newest plan
      const page = async () => (await ask(s, 'crew/copy/jobs', { method: 'PUT', token: phone, body: 'COPY', headers: { 'x-lrf-base': 'none', 'x-lrf-meta': metaHeader({ savedAt: new Date(clock).toISOString(), n: 0, m: 1 }) } })).status;
      const waits = await asks(), put = await page();
      later(7 * 86400 + 1);
      const over2 = await asks(), put2 = await page();
      check('while an invitation to the day’s jobs waits, the farm is asked for the page it will open, and no longer', waits.people === 0 && waits.asked === true && put === 412 && !over2.asked && put2 === 409, [waits, put, over2, put2]);
      const late = (await post(s, 'signin', { invite: { name: 'Cy', kind: 'farm' } }, phone)).invite, gone = (await post(s, 'signin', { invite: { name: 'Di', kind: 'farm' } }, phone)).invite;
      await post(s, 'signin', { cancel: gone.id }, phone);
      check('one cancelled opens nothing', (await post(s, 'join', { id: gone.id, key: gone.key })).status === 401);
      later(8 * 86400);
      check('nor does one more than a week old', (await post(s, 'join', { id: late.id, key: late.key })).status === 401);
      const refused = [await post(s, 'signin', { invite: { name: 'Eve', kind: 'farm' } }, ana), await post(s, 'crew', { name: 'Eve', kind: 'walk' }, ana), await post(s, 'farmday', {}, ana), await post(s, 'growers', { add: TRY }, ana)].map(x => x.status);
      check('only the owner invites, or makes a key that would outlive whoever made it', refused.every(x => x === 403), refused);
      const list = (await get('signin', phone)).people, her = list.find(p => p.name === 'Ana');
      check('the owner sees who is on the farm and when each was last here, and no mark of theirs', !!her && her.seen > 0 && !her.owner && list[0].owner && !JSON.stringify(list).includes('google'), list);
      const off = await post(s, 'signin', { remove: her.id }, phone);
      check('someone with no address is taken off by name, and only their devices close', off.people.length === 1 && (await get('state', ana)).status === 401 && (await get('state', phone)).status === 200 && (await get('state', key)).status === 200, off);

      check('a grower nobody asked is not mailed and starts nothing', (await enter(TRY, 'x')).status === 401);
      await post(s, 'growers', { add: TRY }, phone);
      const { ticket } = await post(s, 'code', { email: TRY }), way = await post(s, 'code/check', { ticket, code: figures(s), name: 'Laptop' });
      check('a grower who was asked is given a pass, and no farm of anyone’s', way.status === 200 && way.farms.length === 0 && !!way.start, way);
      const unsaid = await post(s, 'farm', { start: way.start, name: 'Gro' }), forged = await post(s, 'farm', { start: way.start.slice(0, -2) + 'xx', agreed: '1' });
      check('no farm without the terms, or on a pass that isn’t ours', unsaid.status === 400 && forged.status === 401, [unsaid, forged]);
      const two = await Promise.all([0, 1].map(() => post(s, 'farm', { start: way.start, name: 'Gro', agreed: '2027-01', device: 'Laptop' }))), made = two.filter(x => x.status === 200);
      check('two presses at once make one farm, with nothing left of the other', made.length === 1 && [...s.store.keys()].filter(k => k.startsWith('signin/farm/')).length === 1 && [...s.store.keys()].filter(k => /^farms\/f-.*signin\/people$/.test(k)).length === 1, two.map(x => x.status));
      const { farm, token } = made[0].farms[0], base = `f/${farm}/`, mine = await get(base + 'me', token);
      check('the grower owns it, and it holds no plan yet', mine.owner && mine.email === TRY && (await get(base + 'state', token)).plan === null && (await ask(s, base + 'plan', { token })).status === 404, mine);
      check('its token opens no other farm, and no other’s opens it', (await get('state', token)).status === 401 && (await get(base + 'state', phone)).status === 401 && (await get(base + 'state', key)).status === 401);
      check('its grower can’t ask others to try the planner', (await post(s, base + 'growers', { add: 'z@z.example' }, token)).status === 403);
      const back = await enter(TRY, 'Phone');
      check('coming back opens the same farm and starts no second one', back.farms.length === 1 && back.farms[0].farm === farm && !back.start && (await post(s, 'farm', { start: way.start, agreed: '1' })).status === 401, back);
      const own = (await (await ask(s, base + 'me', { token })).json()).id, kept = await post(s, base + 'signin', { remove: own }, token);
      check('whoever started a farm can’t be taken off it, or nobody could open it again', kept.status === 409 && (await get(base + 'state', token)).status === 200, kept);
      check('a farm nobody made is answered as a wrong key', (await get('f/f-aaaaaaaaaaaa/state', token)).status === 401);
      // what a guest's planner tells of how they get on
      {
        const logOf = async () => (await get('growers', phone)).growers.find(g => g.email === TRY).log, tell = (batch, events, to = token) => post(s, base + 'guest', { batch, events }, to);
        const is = await get(base + 'guest', token), isnt = await get('guest', phone);
        check('a guest’s own planner is told that it is one, and by whom, and the owner’s is told that it isn’t', is.guest === true && is.by === 'Joshua' && isnt.guest === false && await logOf() === null, [is, isnt]);
        await tell('batch-one-1', [{ k: 'step', v: 'farm', ago: 400 }, { k: 'time', p: 'farm', v: 120 }, { k: 'step', v: 'garden', ago: 200 }, { k: 'time', p: 'garden', v: 360 }]);
        await tell('batch-one-1', [{ k: 'time', p: 'garden', v: 360 }]);
        const began = await logOf();
        check('the owner reads the step a guest is on and the time on each, and a batch sent twice counts once', began.step === 'garden' && began.secs.farm === 120 && began.secs.garden === 360 && began.last - began.stepAt === 200, began);
        await tell('batch-two-2', [{ k: 'page', v: 'map' }, { k: 'page', v: 'map' }, { k: 'page', v: 'sow' }, { k: 'error', v: 'Address not found', p: 'farm' }]);
        const stuck = await logOf();
        await tell('batch-thr-3', [{ k: 'time', p: 'crops', v: 5 }, { k: 'ask', v: 'Do I make a garden for each?', p: 'garden' }]);
        const wrote = await logOf();
        await tell('batch-fou-4', [{ k: 'page', v: 'map' }]);
        const on = await logOf();
        check('the pages are counted, and an error ends the visit until the guest opens another page', stuck.pages.map.n === 2 && stuck.pages.sow.n === 1 && stuck.stopped && wrote.stopped && !on.stopped && on.pages.map.n === 3 && on.errors[0].text === 'Address not found' && on.errors[0].page === 'farm', [stuck, on]);
        check('what they write arrives word for word, with its page', wrote.asks.length === 1 && wrote.asks[0].text === 'Do I make a garden for each?' && wrote.asks[0].page === 'garden', wrote.asks);
        await tell('batch-fiv-5', [{ k: 'plan', v: 'twelve beds' }, { k: 'step', v: 'beds' }, { k: 'page', v: 'Bed 7, 40 lb' }, { k: 'time', p: 'farm', v: 1e9 }, { k: 'ask', v: 'x'.repeat(5000) }, null, ...Array.from({ length: 50 }, (_, i) => ({ k: 'error', v: 'e' + i }))]);
        const most = await logOf(), text = JSON.stringify(most);
        check('nothing else is taken, and all of it stays short', !text.includes('twelve') && !text.includes('Bed 7') && most.step === 'garden' && most.secs.farm === 1920 && most.asks[1].text.length === 2000 && most.errors.length === 20 && most.wrong === 51 && !text.includes('batch-'), text.slice(0, 300));
        const today = new Date(clock).toISOString().slice(0, 10), before = new Date(clock - 86400000).toISOString().slice(0, 10);
        await tell('batch-day-1', [{ k: 'open', v: 'phone' }, { k: 'day', v: today }, { k: 'open', v: 'phone' }, { k: 'day', v: before }, { k: 'day', v: today }, { k: 'open', v: 'fridge' }, { k: 'day', v: '2019-01-01' }, { k: 'day', v: 'Bed 7' }]);
        const came = await logOf();
        check('how often it was opened, on what, and the days they came are kept, and no day far from now', came.opens.phone === 2 && Object.keys(came.opens).length === 1 && came.days.join() === [before, today].join(), [came.opens, came.days]);
        const wide = await tell('batch-six-6', Array.from({ length: 61 }, () => ({ k: 'page', v: 'map' }))), nameless = await tell('x', []);
        check('a batch too long, or with no name, is refused whole', wide.status === 400 && nameless.status === 400 && (await logOf()).pages.map.n === 3, [wide, nameless]);
        const help = (await post(s, base + 'signin', { invite: { name: 'Hal', kind: 'farm', farm: 'G' } }, token)).invite, hal = (await post(s, base + 'join', { id: help.id, key: help.key, name: 'Hal' })).farms[0].token;
        const halIs = await get(base + 'guest', hal), halSends = await tell('batch-sev-7', [{ k: 'page', v: 'map' }], hal), owns = await post(s, 'guest', { batch: 'batch-eig-8', events: [{ k: 'page', v: 'map' }] }, phone);
        check('whoever a guest lets in is not recorded, and neither is the owner’s own farm', halIs.guest === false && halSends.status === 403 && owns.status === 403 && (await logOf()).pages.map.n === 3, [halIs, halSends, owns]);
        check('a guest reads nobody’s record, their own among them', (await get(base + 'growers', token)).status === 403 && !JSON.stringify(await get(base + 'guest', token)).includes('pages') && (await ask(s, base + 'guest')).status === 401);
        // each read is held for a moment, so that both have read before either writes
        const reads = s.env.PLAN.get;
        s.env.PLAN.get = async function (key, ...more) {
          const found = await reads.call(this, key, ...more);
          if (key.startsWith('signin/guest/')) await new Promise(done => { setTimeout(done, 20); });
          return found;
        };
        const both = await Promise.all(Array.from({ length: 5 }, (_, i) => tell('at-once-' + i, [{ k: 'page', v: 'map' }])));
        check('two of a guest’s devices at once lose nothing', both.every(x => x.status === 200) && (await logOf()).pages.map.n === 8, [both, (await logOf()).pages]);
        s.env.PLAN.get = reads;
      }

      // a grower's own link, and pausing what it started
      const list3 = async () => (await get('growers', phone)).growers, rowOf = async name => (await list3()).find(p => p.name === name), RUTH = 'ruth@third.example';
      const ruth = (await post(s, 'growers', { invite: { name: 'Ruth' } }, phone)).growers.find(p => p.name === 'Ruth'), hers3 = { id: ruth.id, key: ruth.key };
      const twin = await post(s, 'growers', { invite: { name: ' ruth ' } }, phone), blank = await post(s, 'growers', { invite: { name: ' ' } }, phone);
      check('no two growers are asked under one name, nor one without', twin.status === 409 && blank.status === 400 && (await list3()).filter(p => p.name).length === 1, [twin, blank]);
      const seen3 = await post(s, 'grower', hers3), wrongKey = await post(s, 'grower', { id: ruth.id, key: 'A'.repeat(43) });
      check('a link says who it is for and who sent it, and the owner sees that it was opened', seen3.name === 'Ruth' && seen3.by === 'Joshua' && wrongKey.status === 401 && !ruth.opened && !!(await rowOf('Ruth')).opened && (await rowOf('Ruth')).key === ruth.key, [seen3, wrongKey]);
      const lettersBefore = s.mail.length, noLink = await post(s, 'code', { email: RUTH, invite: { id: ruth.id, key: 'A'.repeat(43) } });
      check('a guessed link mails nobody', noLink.error === 'invite' && s.mail.length === lettersBefore, noLink);
      const withLink = async (email, link, name = 'Phone') => { const { ticket } = await post(s, 'code', { email, invite: link }), code = figures(s); return () => post(s, 'code/check', { ticket, code, name }); };
      const ruthIn = await withLink(RUTH, hers3), thiefIn = await withLink('thief@third.example', hers3), hit = [await ruthIn(), await thiefIn()];
      check('whoever proves an address first takes the place, and the next one nothing', !!hit[0].start && hit[0].farms.length === 0 && hit[1].error === 'invite' && (await rowOf('Ruth')).email === RUTH && !(await rowOf('Ruth')).key && (await post(s, 'grower', hers3)).status === 401, hit);
      const again3 = await enter(RUTH, 'Laptop');
      check('before the farm is there, the address alone is let on', !!again3.start, again3);
      const ruthFarm = (await post(s, 'farm', { start: again3.start, name: '', agreed: '1', device: 'Laptop' })).farms[0], baseR = `f/${ruthFarm.farm}/`;
      check('the farm is in the name on the link', (await get(baseR + 'me', ruthFarm.token)).name === 'Ruth' && (await rowOf('Ruth')).started === true);
      const second3 = (await post(s, 'growers', { invite: { name: 'Ruth Two' } }, phone)).growers.find(p => p.name === 'Ruth Two'), known3 = await (await withLink(RUTH, { id: second3.id, key: second3.key }))();
      check('an address that has a farm already opens it, and the link stays good', known3.farms?.length === 1 && known3.farms[0].farm === ruthFarm.farm && !!(await rowOf('Ruth Two')).key, known3);
      later(7 * 86400 + 1);
      const ownerToo = (await enter(NEW, 'Phone')).farms[0].token, listNow = async () => (await get('growers', ownerToo)).growers;
      const dead3 = (await listNow()).find(p => p.name === 'Ruth Two'), deadLook = await post(s, 'grower', { id: second3.id, key: second3.key });
      const renewed3 = (await post(s, 'growers', { invite: { name: 'Ruth Two' } }, ownerToo)).growers.filter(p => p.name === 'Ruth Two');
      check('a link is over after a week, and a new one takes its place', !dead3.key && deadLook.error === 'invite' && renewed3.length === 1 && !!renewed3[0].key && renewed3[0].id !== second3.id, [dead3, deadLook.status]);
      const offList = await post(s, 'growers', { cancel: renewed3[0].id }, ownerToo), keepsFarm = await post(s, 'growers', { cancel: ruth.id }, ownerToo);
      check('a link shut off opens nothing, and a farm that was started is not taken away so', !offList.growers.some(p => p.name === 'Ruth Two') && (await post(s, 'grower', { id: renewed3[0].id, key: renewed3[0].key })).status === 401 && keepsFarm.status === 409, [offList, keepsFarm]);

      const inR = (await enter(RUTH, 'Laptop')).farms[0].token, sleeve = { method: 'PUT', token: inR, body: 'PLAN', headers: { 'x-lrf-base': 'none', 'x-lrf-meta': metaHeader({ savedAt: new Date(clock).toISOString(), n: 1, m: 1 }) } };
      const putR = await ask(s, baseR + 'plan', sleeve), friend = (await post(s, baseR + 'signin', { invite: { name: 'Gus', kind: 'farm' } }, inR)).invite, hand = (await post(s, baseR + 'crew', { name: 'Hal', kind: 'jobs' }, inR));
      const paused = await post(s, 'growers', { pause: ruth.id }, ownerToo);
      check('the owner sees which farm is paused, and since when', /^\d{4}-/.test(paused.growers.find(p => p.name === 'Ruth').paused) && !paused.growers.find(p => p.email === TRY).paused, paused.growers);
      const knocks = await Promise.all([ask(s, baseR + 'state', { token: inR }), ask(s, baseR + 'plan', { token: inR }), ask(s, baseR + 'plan', sleeve), ask(s, baseR + 'crew/my', { token: 'c1.x.y' }), post(s, baseR + 'join', { id: friend.id, key: friend.key }), post(s, baseR + 'login', { key: 'x' })]);
      check('a paused farm answers nothing, whoever asks and whatever they ask', knocks.every(x => x.status === 423), knocks.map(x => x.status));
      check('in words that say who paused it', (await knocks[0].json()).error.startsWith('Joshua has paused this farm'));
      const shutOut = await enter(RUTH, 'New Phone');
      check('signing in says so too, and opens nothing', shutOut.farms.length === 0 && shutOut.paused === 'Joshua' && !shutOut.start, shutOut);
      check('no other farm is touched by it', (await get('state', ownerToo)).status === 200 && (await enter(TRY, 'x')).farms.length === 1);
      check('only the owner of the farm at the root pauses one', (await post(s, 'growers', { pause: ruth.id }, (await enter(TRY, 'x')).farms[0].token)).status === 401 && (await post(s, 'growers', { pause: 'nobody' }, ownerToo)).status === 404);
      const back3 = await post(s, 'growers', { resume: ruth.id }, ownerToo), planBack = await ask(s, baseR + 'plan', { token: inR });
      check('resumed, it opens with the same key and the same plan', putR.status === 200 && !back3.growers.find(p => p.name === 'Ruth').paused && planBack.status === 200 && await planBack.text() === 'PLAN', [putR.status, planBack.status, hand.status]);
      s.env.SIGNIN_OPEN = '0';
      check('switched off again, a farm already started stays open to its devices', (await get(base + 'state', token)).status === 200 && (await post(s, 'join', one)).status === 401);
      const far = open(); let let6 = 0;
      for (let i = 0; i < 12; i++) let6 += (await ask(far, 'code', { method: 'POST', body: JSON.stringify({ email: `n${i}@x.example` }), headers: { 'cf-connecting-ip': `2001:db8:0:7::${i + 1}` } })).status === 200;
      const next6 = await ask(far, 'code', { method: 'POST', body: JSON.stringify({ email: 'm@x.example' }), headers: { 'cf-connecting-ip': '2001:db8:0:8::1' } });
      check('one machine that asks from many IPv6 addresses is one place, and its neighbour another', let6 === 10 && next6.status === 200, [let6, next6.status]);
      const old = open({}, { SIGNIN_OPEN: '0' }), v1 = (await login(old)).token;
      old.env.SIGNIN_OPEN = '1';
      const early = await post(old, 'signin', { invite: { name: 'Ana', kind: 'farm', farm: 'F' } }, v1), helps = await post(old, 'signin', { invite: { name: 'Ben', kind: 'jobs', farm: 'F' } }, v1);
      check('nobody is invited to a whole farm that has no owner yet, or they would be it', early.status === 409 && !!helps.invite, [early, helps]);
      const named = await post(old, 'me', { email: MINE }, v1), renewed = await post(old, 'me', { email: MINE, ticket: named.ticket, code: figures(old), name: 'Joshua', device: 'Old Laptop' }, v1), now2 = await (await ask(old, 'devices', { token: renewed.token || v1 })).json();
      check('a sign-in from before devices were written down is given one that is', v1.startsWith('v1.') && (now2.devices || []).filter(d => d.here && d.name === 'Old Laptop').length === 1 && !!renewed.token && (await (await ask(old, 'me', { token: renewed.token })).json()).id === renewed.id, [renewed, now2]);
      const last = (await post(old, 'signin', { invite: { name: 'Ana', kind: 'farm', farm: 'F' } }, v1)).invite;
      await post(old, 'signin', { remove: renewed.id }, v1);
      check('nor does an invitation left over make its guest the owner', (await post(old, 'join', { id: last.id, key: last.key })).status === 401 && (await (await ask(old, 'signin', { token: v1 })).json()).people.length === 0);
      const torn = open(); await torn.bucket.put('signin/people', '{"people":[{"email":"secret@');
      const said = await (await ask(torn, 'me', { token: (await login(torn)).token })).text();
      check('a list that can’t be read says nothing of what is in it', !said.includes('secret') && said.includes('could not be read'), said);
    }
    const off = open({}, { SIGNIN_OPEN: '0' }), known = open({}, { SIGNIN_OPEN: '0', GOOGLE_CLIENT: 'planner-client', GOOGLE_SECRET: 'google secret' });
    const told = await (await ask(known, 'code')).json(), doors = await Promise.all(['google', 'google/check'].map(async path => (await post(known, path, { ticket: 'a'.repeat(43), code: 'c' })).status));
    check('with Google set up and the switch off, Google is neither offered nor answered', told.open === false && told.google === false && doors.every(s => s === 404), [told, doors]);
    check('with the switch off a passphrase gives the token it always did, and nothing is written down', (await login(off)).token.startsWith('v1.') && ![...off.store.keys()].some(k => k.startsWith('signin/')));
  }
  await m.bucket.put('signin/people', 'not json');
  check('a list that can not be read is not written over', (await post(m, 'signin', { add: ME }, mt)).status === 500 && await (await m.bucket.get('signin/people')).text() === 'not json');
  putBack();
}

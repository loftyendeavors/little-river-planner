// Messages on the grower's phone: the private service (worker/messages/) behind the sync service's own code, against a stand-in bucket
// and a stand-in push service. Nothing leaves this computer. Every key and address here is made up; the phone's side is worked out with
// Node's own crypto, so that the service's encryption is not checked against itself.
import { createDecipheriv, createECDH, createHash, createPublicKey, hkdfSync, randomBytes, verify, webcrypto } from 'node:crypto';
import sync from '../worker/lrf-plan-sync.js';
import service from '../worker/messages/service.mjs';
import { encrypt } from '../worker/messages/push.mjs';
import { fakeBucket } from './fake_r2.mjs';
import { likeCloudflare } from './edge_fetch.mjs';

const KEY = 'correct horse battery';
const FRIEND = 'meadow green radish four';
const SITE = 'https://loftyendeavors.github.io';
const APPLE = 'https://web.push.apple.com/';
const results = [];
let finished = false;
const check = (name, ok, detail) => {
  results.push((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(detail)));
  if (!ok) process.exitCode = 1;
};
process.on('exit', () => {
  // a promise that never settles ends Node early and quietly: the checks after it were not run, and that is a failure
  if (!finished) {
    results.push('FAIL every check was run');
    process.exitCode = 1;
  }
  console.log(results.join('\n'));
  console.log(results.filter(x => x.startsWith('ok')).length + ' of ' + results.length + ' passed');
});
process.on('uncaughtException', error => {
  results.push('FAIL the test ran to its end ' + JSON.stringify(String(error?.stack || error).slice(0, 300)));
  process.exitCode = 1;
  process.exit();
});

const b64 = bytes => Buffer.from(bytes).toString('base64url');
const raw = text => Buffer.from(text, 'base64url');
/** A phone: its address, its two keys, and how it reads what it is sent (RFC 8291, written out again with Node's crypto). */
function phone(host = APPLE) {
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  const auth = randomBytes(16);
  const endpoint = host + 'Q' + b64(randomBytes(30));
  return {
    endpoint,
    address: { endpoint, expirationTime: null, keys: { p256dh: b64(ecdh.getPublicKey()), auth: b64(auth) } },
    id: createHash('sha256').update(endpoint).digest('base64url').slice(0, 22),
    read(body) {
      const salt = body.subarray(0, 16);
      const from = body.subarray(21, 21 + body[20]);
      const sealed = body.subarray(21 + body[20]);
      const info = Buffer.concat([Buffer.from('WebPush: info\0'), ecdh.getPublicKey(), from]);
      const secret = Buffer.from(hkdfSync('sha256', ecdh.computeSecret(from), auth, info, 32));
      const part = (name, size) => Buffer.from(hkdfSync('sha256', secret, salt, `Content-Encoding: ${name}\0`, size));
      const open = createDecipheriv('aes-128-gcm', part('aes128gcm', 16), part('nonce', 12));
      open.setAuthTag(sealed.subarray(-16));
      const text = Buffer.concat([open.update(sealed.subarray(0, -16)), open.final()]);
      if (text.at(-1) !== 2) throw new Error('no end mark');
      return JSON.parse(text.subarray(0, -1).toString());
    }
  };
}

async function newKey() {
  const pair = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign']);
  return JSON.stringify(await webcrypto.subtle.exportKey('jwk', pair.privateKey));
}
const SECRET = await newKey();
const OPEN = (({ x, y }) => b64(Buffer.concat([Buffer.of(4), raw(x), raw(y)])))(JSON.parse(SECRET));

// the stand-in push services: what they were sent, and what they answer
let sent = [];
let answer = () => new Response(null, { status: 201 });
globalThis.fetch = likeCloudflare(async (address, init) => {
  sent.push({ address: String(address), ...init, headers: new Headers(init.headers), body: Buffer.from(init.body) });
  return answer(address);
});

/** What a request is signed with: the claims, the key it names, and whether that key made the signature. */
function signed(request) {
  const [, token, open] = /^vapid t=([^,]+), k=(.+)$/.exec(request.headers.get('authorization')) || [];
  const [head, claims, mark] = String(token).split('.');
  const half = raw(open);
  const jwk = { kty: 'EC', crv: 'P-256', x: b64(half.subarray(1, 33)), y: b64(half.subarray(33)) };
  const good = verify('sha256', Buffer.from(head + '.' + claims), { key: createPublicKey({ key: jwk, format: 'jwk' }), dsaEncoding: 'ieee-p1363' }, raw(mark));
  return { good, open, token, ...JSON.parse(raw(claims)) };
}
/** A signed-in planner, the sync service, and the message service behind its binding. */
async function make({ bound = true, secret = SECRET } = {}) {
  const plan = fakeBucket();
  const phones = fakeBucket();
  const passed = [];
  const own = { PHONES: phones.bucket, MESSAGE_KEY: secret };
  const MESSAGES = { fetch: (address, init) => {
    const request = new Request(address, init);
    passed.push(request);
    return service.fetch(request, own);
  } };
  const env = { PLAN: plan.bucket, SYNC_KEY: KEY, SYNC_FARMS: JSON.stringify({ meadow: FRIEND }), ...(bound ? { MESSAGES } : {}) };
  const ask = async (path, { method = 'GET', token, origin = SITE, body } = {}) => {
    const headers = { origin, ...(token ? { authorization: 'Bearer ' + token } : {}) };
    const response = await sync.fetch(new Request('https://sync.example/' + path, { method, headers, body: body && JSON.stringify(body) }), env);
    const text = await response.text();
    return { status: response.status, text, data: JSON.parse(text) };
  };
  const signIn = async (farm, key) => (await ask(farm + 'login', { method: 'POST', body: { key } })).data.token;
  const token = await signIn('', KEY);
  const mine = (path, method, body) => ask(path, { method, token, body });
  return { ask, mine, plan, phones, passed, own, env, token, friend: await signIn('f/meadow/', FRIEND),
    on: (p, name = 'iPhone') => mine('messages/phone', 'PUT', { address: p.address, name }), test: p => mine('messages/test', 'POST', { id: p.id }) };
}
const kept = w => JSON.parse(Buffer.from(w.phones.store.get('phones')?.bytes || '{"phones":[]}').toString()).phones;
const ROUTES = [['messages', 'GET'], ['messages/phone', 'PUT'], ['messages/phone/' + phone().id, 'DELETE'], ['messages/test', 'POST']];

// ── who is answered ──
let w = await make();
let got = [];
for (const [path, method] of ROUTES) {
  const body = method === 'GET' || method === 'DELETE' ? undefined : { address: phone().address, id: phone().id };
  got.push((await w.ask(path, { method, body })).status === 401);
  got.push((await w.ask(path, { method, body, token: w.friend })).status === 401);
  got.push((await w.ask(path, { method, body, token: w.token, origin: 'https://someone-else.example' })).status === 403);
  got.push((await w.ask('f/meadow/' + path, { method, body, token: w.friend })).status === 404);
  got.push((await w.ask(path, { method, body, token: 'c1.abcdefgh.' + 'A'.repeat(43) })).status >= 400);
}
check('only the farm’s own sign-in reaches the message service', got.every(Boolean) && !w.passed.length, got);

// ── a phone gives its address and takes it back ──
const a = phone();
const b = phone('https://fcm.googleapis.com/fcm/send/');
const planBefore = w.plan.log.length;
let r = await w.mine('messages');
check('the planner is told the key a phone needs, and that no phone takes messages yet', r.status === 200 && r.data.configured === true && r.data.key === OPEN && r.data.phones.length === 0, r);
const added = [await w.on(a, '  Barn\u0000 iPhone '), await w.on(b)];
r = await w.mine('messages');
check('each phone that says yes is listed by name', added.every(x => x.status === 200) && added[0].data.id === a.id && JSON.stringify(r.data.phones.map(p => [p.id, p.name])) === JSON.stringify([[a.id, 'Barn iPhone'], [b.id, 'iPhone']]), r.data);
check('an address and its keys never come back out', ![r.text, added[0].text].some(t => [a.endpoint, a.address.keys.auth, a.address.keys.p256dh].some(s => t.includes(s))), r.text);
check('the private half of the signing key is never told', !r.text.includes(JSON.parse(SECRET).d), r.text);
await w.on(a, 'Barn iPhone');
check('the same phone turned on twice is one phone', kept(w).length === 2, kept(w).length);
check('turning messages on sends nothing', sent.length === 0, sent.length);
check('nothing of the plan is read, written or passed on, and the sign-in stays behind', w.plan.log.length === planBefore && w.passed.every(q => !q.headers.has('authorization')), w.plan.log.slice(planBefore));

// ── a test goes to that phone only, and it can read it ──
r = await w.test(a);
let one = sent[0];
check('a test goes to the phone that asked and to no other', r.status === 200 && r.data.sent === true && sent.length === 1 && one.address === a.endpoint, [r, sent.map(s => s.address)]);
const words = a.read(one.body);
check('the phone can read it, in the form an iPhone shows with no script', words.web_push === 8030 && words.notification.title.length > 0 && words.notification.navigate.startsWith(SITE + '/little-river-planner/'), words);
let opened = true;
try {
  b.read(one.body);
} catch (_) {
  opened = false;
}
check('no other phone can', !opened);
check('it is asked to arrive at once, and is dropped after ten minutes', one.headers.get('urgency') === 'high' && one.headers.get('ttl') === '600' && one.headers.get('content-encoding') === 'aes128gcm', [...one.headers]);
const held = signed(one);
const hours = (held.exp - Date.now() / 1000) / 3600;
check('it is signed with the farm’s key, for that push service, for less than a day', held.good && held.open === OPEN && held.aud === 'https://web.push.apple.com' && hours > 1 && hours < 24 && /^https:\/\//.test(held.sub), { held, hours });
await w.test(a);
check('the signature is kept between messages: Apple wants no new one within the hour', signed(sent[1]).token === held.token);
check('but each message is encrypted anew', !sent[1].body.subarray(0, 86).equals(one.body.subarray(0, 86)));
await w.test(b);
check('another push service gets a signature of its own', signed(sent[2]).aud === 'https://fcm.googleapis.com');
const clock = Date.now;
Date.now = () => clock() + 11 * 3600 * 1000;
await w.test(a);
Date.now = clock;
check('a signature is made again before it runs out', signed(sent[3]).token !== held.token);
w.own.MESSAGE_KEY = await newKey();
await w.test(a);
check('and when the farm’s key was changed', signed(sent[4]).good && signed(sent[4]).open !== OPEN && signed(sent[4]).open === (await w.mine('messages')).data.key);
w.own.MESSAGE_KEY = SECRET;
w.phones.store.get('signed').bytes = Buffer.from('not json');
r = await w.test(a);
check('a signature that can’t be read is made anew and holds nothing back', r.status === 200, r);

// ── what a push service may answer ──
const trouble = [
  ['a push service that is down is said, and the phone is kept', () => new Response('{"reason":"ServiceUnavailable"}', { status: 503 }), 502],
  ['a refused signature is said with Apple’s word for it, and the phone is kept', () => new Response('{"reason":"BadJwtToken"}', { status: 403 }), 502],
  ['a redirect is not followed and not taken for sent', () => new Response(null, { status: 307, headers: { location: 'https://elsewhere.example/' } }), 502],
  ['with no answer nobody says it was sent, and the phone is kept', () => { throw new TypeError('network'); }, 504]
];
for (const [name, says, status] of trouble) {
  answer = says;
  sent = [];
  r = await w.test(a);
  check(name, r.status === status && !r.data.sent && !r.data.gone && kept(w).length === 2 && sent.length === 1 && sent[0].redirect === 'manual', [r, kept(w).length, sent.length]);
  if (status === 502 && name.includes('Apple')) check('that word is in the answer', r.data.error.includes('BadJwtToken'), r.data);
}
for (const status of [410, 404]) {
  const gone = phone();
  await w.on(gone);
  answer = () => new Response(null, { status });
  r = await w.test(gone);
  check(`an address that has ended (${status}) is forgotten, and only that one`, r.status === 410 && r.data.gone === true && kept(w).length === 2 && !kept(w).some(p => p.id === gone.id), [r, kept(w)]);
}
answer = () => new Response(null, { status: 201 });
sent = [];
r = await w.test(phone());
check('a phone that is not on the list is told so, and nothing is sent', r.status === 410 && r.data.gone === true && !sent.length, r);
r = await w.mine('messages/phone/' + a.id, 'DELETE');
check('a phone that takes it back is forgotten, and the others stay', r.status === 200 && kept(w).length === 1 && kept(w)[0].id === b.id, kept(w));

// ── what is not taken ──
const badPoint = b64(Buffer.concat([Buffer.of(4), Buffer.alloc(64, 7)]));
const with_ = change => ({ ...phone().address, ...change });
const refused = {
  elsewhere: with_({ endpoint: 'https://push.example/abc' }), lookalike: with_({ endpoint: 'https://web.push.apple.com.example/abc' }), plain: with_({ endpoint: 'http://web.push.apple.com/abc' }),
  port: with_({ endpoint: 'https://web.push.apple.com:8443/abc' }), user: with_({ endpoint: 'https://a:b@web.push.apple.com/abc' }), inside: with_({ endpoint: 'https://orders/farm' }), none: with_({ endpoint: undefined }),
  'no keys': with_({ keys: undefined }), 'short auth': with_({ keys: { ...a.address.keys, auth: 'AAAA' } }), 'a key off the curve': with_({ keys: { ...a.address.keys, p256dh: badPoint } }), 'not text': with_({ keys: { p256dh: 7, auth: {} } })
};
for (const [name, address] of Object.entries(refused)) {
  r = await w.mine('messages/phone', 'PUT', { address, name: 'x' });
  check('an address it can’t or may not write to is refused at once: ' + name, r.status === 400 && kept(w).length === 1, r);
}
r = await w.mine('messages/phone', 'PUT', { address: a.address, name: 'x'.repeat(5000) });
check('a request too long to be one is refused', r.status === 400 && kept(w).length === 1, r);
r = await w.mine('messages/all', 'POST', { id: b.id });
check('nothing sends to every phone', r.status === 404 && !sent.length, r);

// ── two at once, and too many ──
w = await make();
const ten = Array.from({ length: 10 }, () => phone());
const get = w.phones.bucket.get;
let reading = 0;
let both;
const met = new Promise(done => { both = done; });
// both have read the empty list before either writes
w.phones.bucket.get = async name => {
  const obj = await get(name);
  if (name === 'phones' && ++reading <= 2) {
    if (reading === 2) both();
    await met;
  }
  return obj;
};
await Promise.all(ten.slice(0, 2).map(p => w.on(p)));
check('two phones turned on at the same moment are both kept', kept(w).length === 2 && reading > 2, [kept(w).length, reading]);
for (const p of ten.slice(2)) await w.on(p);
r = await w.on(phone());
check('an eleventh phone is refused in words, and the ten stay', r.status === 409 && /10 phones/.test(r.data.error) && kept(w).length === 10, r);
r = await w.on(ten[0], 'New name');
check('one of the ten can still say yes again', r.status === 200 && kept(w).length === 10 && kept(w).some(p => p.name === 'New name'), r);

// ── not set up, or in trouble ──
w.phones.store.get('phones').bytes = Buffer.from('{"phones":');
r = [await w.on(phone()), await w.test(ten[1]), await w.mine('messages/phone/' + ten[1].id, 'DELETE'), await w.mine('messages')];
check('a list that can’t be read is never started again empty', r.every(x => x.status === 500) && Buffer.from(w.phones.store.get('phones').bytes).toString() === '{"phones":', r);
w = await make({ bound: false });
r = [await w.mine('messages'), await w.on(a), await w.test(a)];
check('without the service the planner is told it is not set up', r[0].status === 200 && r[0].data.configured === false && r[1].status === 503 && r[2].status === 503, r);
w = await make({ secret: undefined });
delete w.own.MESSAGE_KEY;
r = [await w.mine('messages'), await w.on(a)];
check('and without the farm’s key', r[0].status === 200 && r[0].data.configured === false && r[1].status === 503 && !w.phones.store.size, r);
w = await make({ secret: SECRET.replace('"d":"', '"d":"!') + 'secret-tail' });
r = await w.mine('messages');
check('a key that can’t be read is said without a word of it', r.status === 500 && !r.text.includes('secret-tail') && !['d', 'x', 'y'].some(part => r.text.includes(JSON.parse(SECRET)[part].slice(0, 12))), r);
w = await make();
w.env.MESSAGES = { fetch: async () => { throw new Error('inner detail'); } };
r = await w.mine('messages');
check('a message service that fails is said plainly, and the sync service goes on', r.status === 502 && !r.text.includes('inner detail') && (await w.mine('state')).status === 200, r);

// ── the encryption, against the example printed in RFC 8291, section 5 ──
const RFC = { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg',
  open: 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8', d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw', salt: 'DGv6ra1nlYgDCS1FRnbzlw',
  body: 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN' };
const from = { kty: 'EC', crv: 'P-256', x: b64(raw(RFC.open).subarray(1, 33)), y: b64(raw(RFC.open).subarray(33)) };
const ec = { name: 'ECDH', namedCurve: 'P-256' };
const pair = { publicKey: await webcrypto.subtle.importKey('jwk', from, ec, true, []), privateKey: await webcrypto.subtle.importKey('jwk', { ...from, d: RFC.d }, ec, false, ['deriveBits']) };
check('the encryption gives the standard’s own example, byte for byte', b64(await encrypt('When I grow up, I want to be a watermelon', RFC, { pair, salt: raw(RFC.salt) })) === RFC.body);
got = await encrypt('x'.repeat(3993), RFC).then(v => v.length, String);
const over = await encrypt('x'.repeat(3994), RFC).then(() => 'sent', () => 'refused');
check('a message longer than a push service takes is refused before it is sent', got === 4096 && over === 'refused', [got, over]);
finished = true;

/* Little River Farm Planner — messages on the grower's phone (a private Cloudflare Worker).
 *
 * It keeps the addresses of the farm's own phones and sends a message to one of them. It has no public address: the sync service
 * (worker/lrf-plan-sync.js) checks the grower's sign-in and passes the request on, and nothing of the plan goes with it.
 *
 *   GET    /messages             { configured, key, phones: [{ id, name, at }] }: the key a phone needs to say yes, and who gets messages
 *   PUT    /messages/phone       { address: { endpoint, keys: { p256dh, auth } }, name }  ->  { id }: this phone takes messages
 *   DELETE /messages/phone/<id>  this phone takes no more
 *   POST   /messages/test        { id }: one test, to that phone only
 *
 * It needs an R2 bucket bound as PHONES and a secret named MESSAGE_KEY (README.md says how it is made).
 *
 * An address is a secret of its own: whoever holds it and the farm's key can write to that phone. So it is never sent back or logged;
 * a phone is named by a digest of it.
 */
import { b64url, bytesOf, deliver, encrypt, farmKey, goodKeys, pushAddress, signature } from './push.mjs';

const PLANNER = 'https://loftyendeavors.github.io/little-river-planner/';
const KEPT = { phones: 'phones', signed: 'signed' };
const LIMITS = { phones: 10, body: 4096, name: 40 };
// a test is for the phone in the grower's hand: one that comes the next day would only puzzle
const TEST_TTL = 600;

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const fail = (status, error, more) => json(status, { error, ...more });
const isPlain = value => !!value && typeof value === 'object' && !Array.isArray(value);
const cleanName = value => (typeof value === 'string' ? value.replace(/[\p{C}\p{Z}]+/gu, ' ').trim().slice(0, LIMITS.name).trim() : '') || 'Phone';
const phoneId = async endpoint => b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint))).slice(0, 22);
const listed = phones => phones.map(({ id, name, at }) => ({ id, name, at }));

async function readPhones(bucket) {
  const obj = await bucket.get(KEPT.phones);
  if (!obj) return { phones: [], etag: null };
  let kept = null;
  try {
    kept = JSON.parse(await obj.text());
  } catch (_) { /* answered below */ }
  // Started again empty, it would drop every phone without a word, and the next freeze would wake nobody.
  if (!Array.isArray(kept?.phones)) throw new Error('The list of phones can’t be read.');
  return { phones: kept.phones, etag: obj.etag };
}
/** Change the list as it stands now: written only if nobody wrote in between, worked again on theirs if somebody did. change() returns false to write nothing. */
async function changePhones(bucket, change) {
  for (let turn = 0; turn < 8; turn++) {
    const { phones, etag } = await readPhones(bucket);
    const next = change(phones);
    if (next === false) return phones;
    const onlyIf = etag ? { etagMatches: etag } : new Headers({ 'if-none-match': '*' });
    if (await bucket.put(KEPT.phones, JSON.stringify({ phones: next }), { onlyIf, httpMetadata: { contentType: 'application/json' } })) return next;
  }
  throw new Error('The list of phones is busy. Try again.');
}
const forget = (bucket, id) => changePhones(bucket, phones => (phones.some(p => p.id === id) ? phones.filter(p => p.id !== id) : false));

/** The signature for a push service, kept between messages. A signature that can't be read or kept is made anew: it must not hold a message back. */
async function signFor(bucket, key, endpoint, now) {
  let kept = {};
  try {
    const read = JSON.parse(await (await bucket.get(KEPT.signed)).text());
    if (isPlain(read)) kept = read;
  } catch (_) { /* none yet */ }
  const { token, fresh } = await signature(key, new URL(endpoint).origin, PLANNER, kept, now);
  if (fresh) await bucket.put(KEPT.signed, JSON.stringify(kept)).catch(() => null);
  return token;
}

/**
 * One message to one phone. The words are in the form an iPhone shows by itself (web_push: 8030, https://webkit.org/blog/16535/), with
 * `navigate` the page a press opens. Another browser hands the same words to the planner's own script.
 */
async function sendTo(bucket, key, phone, notification, { ttl, urgency = 'high' }, now) {
  const body = await encrypt(JSON.stringify({ web_push: 8030, notification: { lang: 'en-US', dir: 'ltr', ...notification } }), phone);
  const token = await signFor(bucket, key, phone.endpoint, now);
  const result = await deliver(phone, body, { token, key, ttl, urgency });
  if (result.gone) await forget(bucket, phone.id);
  return result;
}

async function addPhone(bucket, ask, now) {
  const endpoint = pushAddress(ask.address?.endpoint);
  const { p256dh, auth } = isPlain(ask.address?.keys) ? ask.address.keys : {};
  if (!endpoint || !await goodKeys(p256dh, auth)) return fail(400, 'This phone gave an address the planner can’t send to.');
  const id = await phoneId(endpoint);
  const phone = { id, name: cleanName(ask.name), at: new Date(now * 1000).toISOString(), endpoint, p256dh: b64url(bytesOf(p256dh)), auth: b64url(bytesOf(auth)) };
  let full = false;
  await changePhones(bucket, phones => {
    const others = phones.filter(p => p.id !== id);
    full = others.length >= LIMITS.phones;
    return full ? false : [...others, phone];
  });
  return full ? fail(409, `${LIMITS.phones} phones already take messages. Take one off first.`) : json(200, { id });
}

async function test(bucket, key, ask, now) {
  const { phones } = await readPhones(bucket);
  const phone = phones.find(p => p.id === ask.id);
  const off = () => fail(410, 'Messages are off on this phone. Turn them on again.', { gone: true });
  if (!phone) return off();
  const result = await sendTo(bucket, key, phone, { title: 'A Test From the Planner', body: 'Messages reach this phone.', navigate: PLANNER }, { ttl: TEST_TTL }, now);
  if (result.ok) return json(200, { sent: true });
  if (result.gone) return off();
  if (!result.status) return fail(504, 'No answer from the phone’s message service. The test may still arrive.');
  return fail(502, `The phone’s message service did not take the test (${[result.status, result.why].filter(Boolean).join(' ')}).`);
}

async function asked(request) {
  const text = await request.text();
  if (text.length > LIMITS.body) return null;
  try {
    const value = JSON.parse(text);
    return isPlain(value) ? value : null;
  } catch (_) {
    return null;
  }
}

async function route(request, env, now) {
  const { method } = request;
  const path = new URL(request.url).pathname;
  const bucket = env.PHONES;
  const key = bucket ? await farmKey(env.MESSAGE_KEY) : null;
  if (path === '/messages' && method === 'GET') {
    return json(200, key ? { configured: true, key: key.open, phones: listed((await readPhones(bucket)).phones) } : { configured: false });
  }
  const off = method === 'DELETE' && /^\/messages\/phone\/([A-Za-z0-9_-]{22})$/.exec(path);
  const adds = method === 'PUT' && path === '/messages/phone';
  if (!off && !adds && !(method === 'POST' && path === '/messages/test')) return fail(404, 'Nothing is served at that address.');
  if (!key) return fail(503, 'Messages are not set up on this service yet.');
  if (off) {
    await forget(bucket, off[1]);
    return json(200, { ok: true });
  }
  const ask = await asked(request);
  if (!ask) return fail(400, 'The request could not be read.');
  return adds ? addPhone(bucket, ask, now) : test(bucket, key, ask, now);
}

export default {
  async fetch(request, env) {
    try {
      return await route(request, env, Math.floor(Date.now() / 1000));
    } catch (error) {
      return fail(500, 'The message service failed: ' + String(error?.message || error).slice(0, 200));
    }
  }
};

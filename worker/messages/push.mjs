/* Little River Farm Planner — one message to one phone, by Web Push.
 *
 * The phone's browser gives an address at its maker's push service (Apple, Google or Mozilla) and two keys. The words are encrypted
 * for that phone alone (RFC 8291), so the push service carries them unread. Each request is signed with the farm's own key (RFC 8292),
 * the one the phone agreed to when messages were turned on.
 *
 * Read December 29, 2026: https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers
 */
const enc = new TextEncoder();
const SIGNED = { life: 12 * 3600, spare: 2 * 3600 };
const RECORD = 4096;
// what one encrypted record can hold: less the 86 bytes at its head, the 16 of its seal and the one that ends the words
const MOST = RECORD - 86 - 16 - 1;
const WAIT = 10000;

// The service calls no address but these: what a signed-in browser hands over is still only text.
const HOSTS = [/^[a-z0-9-]+\.push\.apple\.com$/, /^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/];

export const b64url = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export function bytesOf(text) {
  if (typeof text !== 'string' || !/^[A-Za-z0-9_-]+={0,2}$/.test(text)) throw new TypeError('Not base64url.');
  return Uint8Array.from(atob(text.replace(/=+$/, '').replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
}
function join(...parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/** The address of a push service this farm may write to, or null. */
export function pushAddress(value) {
  if (typeof value !== 'string' || value.length > 1000) return null;
  let url;
  try {
    url = new URL(value);
  } catch (_) {
    return null;
  }
  const plain = url.protocol === 'https:' && !url.port && !url.username && !url.password && !url.hash;
  return plain && HOSTS.some(host => host.test(url.hostname)) ? url.href : null;
}

const point = raw => crypto.subtle.importKey('raw', raw, { name: 'ECDH', namedCurve: 'P-256' }, true, []);
/** Whether a phone's two keys can be written to, asked when they are kept and not at the first freeze. */
export async function goodKeys(p256dh, auth) {
  try {
    if (bytesOf(auth).length !== 16 || bytesOf(p256dh).length !== 65) return false;
    await point(bytesOf(p256dh));
    return true;
  } catch (_) {
    return false;
  }
}

async function hkdf(secret, salt, info, length) {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8));
}

/** The words, encrypted for one phone. `made` gives the salt and the sender's key pair, which are new for every message: only a test names them. */
export async function encrypt(words, phone, made) {
  const text = enc.encode(words);
  if (text.length > MOST) throw new RangeError('The message is too long to send.');
  const theirs = bytesOf(phone.p256dh);
  const pair = made?.pair || await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const salt = made?.salt || crypto.getRandomValues(new Uint8Array(16));
  const ours = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await point(theirs) }, pair.privateKey, 256));
  const secret = await hkdf(shared, bytesOf(phone.auth), join(enc.encode('WebPush: info\0'), theirs, ours), 32);
  const key = await crypto.subtle.importKey('raw', await hkdf(secret, salt, enc.encode('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']);
  const iv = await hkdf(secret, salt, enc.encode('Content-Encoding: nonce\0'), 12);
  const sealed = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, join(text, Uint8Array.of(2)));
  const size = new Uint8Array(4);
  new DataView(size.buffer).setUint32(0, RECORD);
  return join(salt, size, Uint8Array.of(ours.length), ours, new Uint8Array(sealed));
}

/** The farm's signing key from the service's secret, or null where none is set. @returns { sign, open }: open is the half every phone is told. */
export async function farmKey(secret) {
  if (typeof secret !== 'string' || !secret.trim()) return null;
  try {
    const { kty, crv, x, y, d } = JSON.parse(secret);
    const sign = await crypto.subtle.importKey('jwk', { kty, crv, x, y, d }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
    return { sign, open: b64url(join(Uint8Array.of(4), bytesOf(x), bytesOf(y))) };
  } catch (_) {
    // the cause is not passed on: a parser's own words can quote the secret
    throw new Error('The secret MESSAGE_KEY can’t be read.');
  }
}

/**
 * The signature a push service asks for. Apple wants one kept for at least an hour and refuses one that ends over a day ahead, so it is
 * kept (`kept`, by push service) and made again when two hours are left.
 */
export async function signature(key, origin, about, kept, now) {
  const old = kept[origin];
  if (old && old.key === key.open && old.exp - now > SIGNED.spare) return { token: old.token, fresh: false };
  const exp = now + SIGNED.life;
  const part = value => b64url(enc.encode(JSON.stringify(value)));
  const head = part({ typ: 'JWT', alg: 'ES256' }) + '.' + part({ aud: origin, exp, sub: about });
  const token = head + '.' + b64url(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key.sign, enc.encode(head)));
  kept[origin] = { key: key.open, exp, token };
  return { token, fresh: true };
}

/** Apple's one-word reason, and nothing else of what a push service answers. */
async function reason(response) {
  try {
    const said = JSON.parse((await response.text()).slice(0, 2000)).reason;
    return typeof said === 'string' && /^[A-Za-z]{1,40}$/.test(said) ? said : '';
  } catch (_) {
    return '';
  }
}

/**
 * One request to one phone's address. @returns { ok }, { gone: true } where the address has ended, or { status, why }; status 0 when no
 * answer came, and then the message may still arrive. It is never sent again from here.
 */
export async function deliver(phone, body, { token, key, ttl, urgency }) {
  let response;
  try {
    // Cloudflare refuses redirect: 'error'. A push service has no reason to send us elsewhere, so a redirect counts as a refusal.
    response = await fetch(phone.endpoint, { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(WAIT), body,
      headers: { ttl: String(ttl), urgency, 'content-type': 'application/octet-stream', 'content-encoding': 'aes128gcm', authorization: `vapid t=${token}, k=${key.open}` } });
  } catch (_) {
    return { ok: false, status: 0, why: '' };
  }
  if (response.ok) return { ok: true };
  if (response.status === 404 || response.status === 410) return { ok: false, gone: true, status: response.status };
  return { ok: false, status: response.status, why: await reason(response) };
}

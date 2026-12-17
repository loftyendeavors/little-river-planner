/* Little River Farm Planner — plan sync (Cloudflare Worker).
 *
 * Keeps one copy of the plan off the grower's computers, in an R2 bucket of his own, so that a second
 * computer or a phone can open it and a lost laptop does not take the plan with it. It needs:
 *
 *   an R2 bucket bound to this Worker under the variable name   PLAN
 *   a secret holding the passphrase, under the name             SYNC_KEY
 *
 * Optional: a secret named SYNC_FARMS holding a JSON object {"<slug>":"<passphrase>",...} gives each
 * named farm its own isolated slot at /f/<slug>/* (keys stored under farms/<slug>/ in the same bucket,
 * with its own passphrase, login guard, and farm-scoped tokens). The root farm at / is untouched.
 * A well-formed name that is not set up answers exactly as a set-up farm answers a wrong passphrase or a missing
 * token, so nobody can learn from the answers which names exist. Its wrong passphrases are counted in one of a few
 * shared records (nofarm/<n>/guard), so a guess at an unknown name locks the same way and the bucket never grows.
 *
 * What it answers (everything but the first two needs a token from /login):
 *
 *   GET    /                 says whether it is set up
 *   POST   /login            { key }  ->  { token, exp }           the passphrase is checked here and nowhere else
 *   GET    /state            what the bucket holds: the plan's stamp, the photo files' stamps
 *   GET    /plan             the plan
 *   PUT    /plan             store the plan, only if the bucket still holds what the sender last saw
 *   GET    /file/<name>      the farm photo (map) or the small variety photos (thumbs)
 *   PUT    /file/<name>
 *   GET    /snaps            the snapshots kept here
 *   GET    /snap/<id>   PUT /snap/<id>   DELETE /snap/<id>
 *   GET    /fetch?url=…      a seed supplier's product page (or, with &kind=image, a product photo), for the seed library's reader
 *   GET    /hw/status        the irrigation controllers (Hunter Hydrawise): each one's stations, the next run, what is running
 *   POST   /hw/command       { action, controller, zone, seconds | until }: run or stop a station, stop all, suspend, resume
 *   GET    /hw/runs?since=…  the runs this service saw or started, for the planner's irrigation records
 *   GET    /history/waterings?from&to&zone   every watering kept in D1 for this farm across seasons
 *   POST   /history/backfill                 fill D1 from this farm's monthly hw/log/ files and compare counts by month
 *   GET    /houses/status    the greenhouse controllers' service: when it last read, its errors, whether it may send changes
 *   GET    /houses/now       each house as last read; /houses/weather  the farm's forecast
 *   GET    /houses/hours?house=…&date=…   one house's day by the hour; /houses/night?house=…&date=…  its night
 *
 * The /hw routes need a secret named HYDRAWISE_KEY (the key from Hydrawise, Account details). Without it they answer
 * { configured: false } and nothing else changes. A Cron Trigger of one minute lets the service see the runs the controllers
 * make by their own schedule; without one it knows only the runs the planner started. The key never leaves this Worker.
 *
 * The /history routes and lasting watering log need a D1 database bound as HISTORY (lrf-history). Without it, or when it is
 * full, slow or failing, the plan, the clocks and the monthly files work unchanged, and a later run puts the missed rows in.
 * Each farm's rows are isolated by the same bucket prefix the plans use.
 *
 * The /houses routes need a service binding named HOUSES to the Worker that reads the greenhouse controllers, at its
 * entrypoint PlannerReads. That entrypoint only reads, has no public address and needs no key, so this Worker holds none.
 * Without the binding /houses/status answers { configured: false } and nothing else changes.
 *
 * Four rules:
 *   1. A write never lands on a plan the sender has not seen. Every PUT /plan names the stamp (etag) of the plan
 *      it replaces; if the bucket holds a different one, nothing is written and the sender is told what is there.
 *   2. Nothing is lost by a write. The plan as it stood at the end of each earlier day is kept (30 days), and a
 *      plan replaced on purpose over a different one is kept as a snapshot first. Since version 3, so is a plan
 *      replaced by one that joins two devices' changes (the sender's note says `merged`): the last 10 of those,
 *      and the first of each hour for a day. That way back does not depend on the joining being right.
 *   3. The passphrase is the only thing between the internet and the plan, so guesses are counted. Five tries in
 *      fifteen minutes, then /login is shut for fifteen minutes, then thirty, doubling to a day. The count is
 *      taken before the answer is given, one request at a time, so a burst of guesses gets no more tries than
 *      a slow one. A device that is already signed in is not affected: it carries a token, not the passphrase.
 *   4. An older planner does not write over a newer one's plan (since version 3). A planner says how much it knows
 *      about a plan's book-keeping with a number in its note (`m`; a planner that says nothing is 0). Once the plan
 *      stored here carries a number, a send that carries a lower one is refused, in a sentence the older page shows
 *      as it is. It is refused with 409, which leaves that page signed in. Fetching the plan is not refused.
 *
 * Browsers are answered only from the planner's own address. The plan is never logged.
 */
const PLANNERS = ['https://loftyendeavors.github.io'];
const LIMITS = { plan: 8 * 1024 * 1024, file: 16 * 1024 * 1024, meta: 1800, days: 30, autos: 20, snaps: 300, merges: 10, mergeHours: 24 };
const GUARD = { key: 'guard', tries: 5, window: 15 * 60, lock: 15 * 60, longest: 24 * 3600, forget: 24 * 3600 };
const TOKEN = { life: 180 * 24 * 3600, renew: 7 * 24 * 3600 };
const FILES = { map: true, thumbs: true };
const VERSION = 3;
const FARM_SLUG = /^[a-z0-9][a-z0-9-]{1,31}$/;
const UNSET = { records: 16, prefix: 'nofarm/' };

const isLocal = origin => /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
const allowedOrigin = origin => PLANNERS.includes(origin) || isLocal(origin);
const cors = origin => ({
  'access-control-allow-origin': origin && allowedOrigin(origin) ? origin : PLANNERS[0],
  'access-control-allow-headers': 'authorization, content-type, x-lrf-base, x-lrf-key, x-lrf-meta, x-lrf-replace, x-lrf-type',
  'access-control-allow-methods': 'GET, PUT, POST, DELETE, OPTIONS',
  'access-control-expose-headers': 'x-lrf-etag, x-lrf-final-url, x-lrf-meta, x-lrf-token, x-lrf-type, content-type, retry-after',
  'access-control-max-age': '86400',
  'cache-control': 'no-store',
  vary: 'origin'
});
const json = (status, body, origin, extra) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...cors(origin), ...(extra || {}) } });

const enc = new TextEncoder();
const b64url = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const sha = async text => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(text)));
/** Two strings compared by their digests, so the time taken says nothing about where they differ. */
async function same(a, b) {
  const [x, y] = await Promise.all([sha('a\n' + a), sha('a\n' + b)]);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}
function parseFarms(env) {
  const raw = env && typeof env.SYNC_FARMS === 'string' ? env.SYNC_FARMS.trim() : '';
  if (!raw) return { map: Object.create(null), count: 0, invalid: false };
  let parsed;
  try { parsed = JSON.parse(raw); } catch (_) { return { map: Object.create(null), count: 0, invalid: true }; }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { map: Object.create(null), count: 0, invalid: true };
  const map = Object.create(null);
  let count = 0, invalid = false;
  for (const [slug, pass] of Object.entries(parsed)) {
    if (FARM_SLUG.test(slug) && typeof pass === 'string' && pass.length > 0) { map[slug] = pass; count += 1; }
    else invalid = true;
  }
  return { map, count, invalid };
}
function resolveScope(pathname, env, farms) {
  if (pathname === '/f' || pathname.startsWith('/f/')) {
    const fm = /^\/f\/([a-z0-9][a-z0-9-]{1,31})(\/.*)?$/.exec(pathname);
    if (!fm) return { error: 404, message: 'Nothing is served at that address.' };
    const slug = fm[1], path = (fm[2] || '/').replace(/\/+$/, '') || '/';
    // a name that is not set up is answered like one that is, with a wrong passphrase: which names exist is not told
    if (!Object.hasOwn(farms.map, slug)) return { slug, unset: true, prefix: null, key: '', path };
    return { slug, prefix: `farms/${slug}/`, key: farms.map[slug], path };
  }
  return { slug: null, prefix: '', key: env && typeof env.SYNC_KEY === 'string' ? env.SYNC_KEY : '', path: pathname.replace(/\/+$/, '') || '/' };
}
/** Where an unknown name's wrong passphrases are counted: one of UNSET.records shared records, picked by a hash of the name. */
async function unsetPrefix(env, slug) {
  const secret = env && typeof env.SYNC_KEY === 'string' ? env.SYNC_KEY : '';
  const hash = await sha('lrf-plan-sync unset farm\n' + secret + '\n' + slug);
  return `${UNSET.prefix}${hash[0] % UNSET.records}/`;
}
function scopeBucket(bucket, prefix) {
  if (!prefix) return bucket;
  const p = key => prefix + key;
  const strip = o => (o && typeof o.key === 'string' && o.key.startsWith(prefix)
    ? { key: o.key.slice(prefix.length), size: o.size, etag: o.etag, uploaded: o.uploaded, customMetadata: o.customMetadata, httpMetadata: o.httpMetadata }
    : o);
  return {
    get: key => bucket.get(p(key)),
    head: key => bucket.head(p(key)),
    put: (key, value, opts) => bucket.put(p(key), value, opts),
    delete: ks => bucket.delete(Array.isArray(ks) ? ks.map(p) : p(ks)),
    async list(opts) {
      const got = await bucket.list({ ...(opts || {}), prefix: p((opts && opts.prefix) || '') });
      return { ...got, objects: (got.objects || []).map(strip), truncated: got.truncated, cursor: got.cursor };
    }
  };
}
async function sign(secret, text) {
  const key = await crypto.subtle.importKey('raw', await sha('lrf-plan-sync token v1\n' + secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', key, enc.encode(text)));
}
const newToken = async (scope, now) => {
  const exp = now + TOKEN.life, head = scope.slug ? `v2.${scope.slug}.${exp}` : `v1.${exp}`;
  return { token: `${head}.${await sign(scope.key, head)}`, exp };
};
/** @returns seconds left on a good token, or 0. A token is made from the passphrase: change the passphrase and every token stops working. */
async function tokenLeft(scope, header, now) {
  const raw = String(header || '');
  const m = scope.slug
    ? /^Bearer (v2\.[a-z0-9][a-z0-9-]{1,31})\.(\d{9,12})\.([A-Za-z0-9_-]{20,90})$/.exec(raw)
    : /^Bearer (v1)\.(\d{9,12})\.([A-Za-z0-9_-]{20,90})$/.exec(raw);
  if (!m || +m[2] <= now) return 0;
  if (scope.slug && m[1] !== `v2.${scope.slug}`) return 0;
  const good = await same(m[3], await sign(scope.key, `${m[1]}.${m[2]}`));
  // a name that is not set up has no passphrase to sign with, so no token opens it
  return good && !scope.unset ? +m[2] - now : 0;
}

// ── the count of wrong passphrases ──
// One small record in the bucket. Each try takes its turn by rewriting the record on condition that nobody else
// has rewritten it in between; a try that cannot take its turn is answered "locked", never "wrong".
const freshGuard = () => ({ n: 0, first: 0, until: 0, level: 0 });
/**
 * Store something only if what is there is still `etag`; with no etag, only if nothing is there. @returns the stored object, or null.
 * "Only if nothing is there" is asked for with the standard header. Should a bucket refuse that form, the write goes ahead
 * without it: that can only matter in the instant a name is first used, and never once the object exists.
 */
async function putIf(bucket, key, value, etag, options) {
  if (etag) return bucket.put(key, value, { ...options, onlyIf: { etagMatches: etag } });
  try { return await bucket.put(key, value, { ...options, onlyIf: new Headers({ 'if-none-match': '*' }) }); }
  catch (_) { return bucket.put(key, value, options); }
}
async function readGuard(bucket) {
  const obj = await bucket.get(GUARD.key);
  if (!obj) return { state: freshGuard(), etag: null };
  let state = null;
  try { state = JSON.parse(await obj.text()); } catch (_) { state = null; }
  const ok = state && [state.n, state.first, state.until, state.level].every(v => Number.isFinite(v) && v >= 0);
  return { state: ok ? state : freshGuard(), etag: obj.etag };
}
/** Take one try. @returns { go: true, left } or { go: false, until }. */
async function claim(bucket, now) {
  for (let turn = 0; turn < 8; turn++) {
    const { state, etag } = await readGuard(bucket);
    if (now < state.until) return { go: false, until: state.until };
    const next = { ...state };
    if (next.level && now - next.until > GUARD.forget) next.level = 0;
    if (now - next.first > GUARD.window) { next.n = 0; next.first = now; }
    next.n += 1;
    const over = next.n > GUARD.tries;
    if (over) { next.until = now + Math.min(GUARD.lock * 2 ** next.level, GUARD.longest); next.level += 1; next.n = 0; next.first = 0; }
    const put = await putIf(bucket, GUARD.key, JSON.stringify(next), etag, { httpMetadata: { contentType: 'application/json' } });
    if (!put) continue;   // someone else took a turn first: look again
    return over ? { go: false, until: next.until } : { go: true, left: GUARD.tries - next.n };
  }
  return { go: false, until: now + 30 };
}

// ── what is kept with each stored thing: who saved it, when, how big a plan ──
function readMeta(request) {
  const raw = request.headers.get('x-lrf-meta') || '';
  if (!raw) return {};
  if (raw.length > LIMITS.meta * 3) return null;
  let meta;
  try { meta = JSON.parse(decodeURIComponent(raw)); } catch (_) { return null; }
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return null;
  const out = {};
  for (const key of ['savedAt', 'device', 'label', 'name', 'enc', 'why', 'line']) if (typeof meta[key] === 'string') out[key] = meta[key].slice(0, 120);
  for (const key of ['plantings', 'waiting', 'year', 'bytes', 'n']) if (Number.isFinite(meta[key])) out[key] = meta[key];
  if (Number.isInteger(meta.m) && meta.m > 0 && meta.m < 1000) out.m = meta.m;   // how much of a plan's book-keeping the sending planner knows (rule 4)
  if (meta.auto === true) out.auto = true;
  if (meta.merged === true) out.merged = true;                                   // this plan joins two devices' changes (rule 2)
  return JSON.stringify(out).length > LIMITS.meta ? null : out;
}
const metaOf = obj => { try { return JSON.parse((obj && obj.customMetadata && obj.customMetadata.m) || '{}'); } catch (_) { return {}; } };
const stamp = obj => (obj ? { etag: obj.etag, size: obj.size, uploaded: obj.uploaded instanceof Date ? obj.uploaded.toISOString() : null, meta: metaOf(obj) } : null);
const dayOf = text => (/^\d{4}-\d{2}-\d{2}/.exec(String(text || '')) || [null])[0];
async function body(request, limit) {
  if (+(request.headers.get('content-length') || 0) > limit) return null;
  const bytes = await request.arrayBuffer();
  return bytes.byteLength > limit || !bytes.byteLength ? null : bytes;
}
async function copy(bucket, from, to, meta, expectedEtag, onlyIfAbsent) {
  const obj = await bucket.get(from);
  if (!obj) return 'stale';
  if (expectedEtag && obj.etag !== expectedEtag) {
    const stream = obj.body;
    if (stream && typeof stream.cancel === 'function') await stream.cancel().catch(() => {});
    return 'stale';
  }
  const bytes = await obj.arrayBuffer();
  const opts = { customMetadata: { m: JSON.stringify(meta || metaOf(obj)) }, httpMetadata: { contentType: 'application/octet-stream' } };
  if (onlyIfAbsent) {
    const put = await putIf(bucket, to, bytes, null, opts);
    return put ? 'copied' : 'exists';
  }
  await bucket.put(to, bytes, opts);
  return 'copied';
}
async function dropStale(bucket, ...keys) {
  for (const key of keys) {
    if (!key) continue;
    try {
      await bucket.delete(key);
    } catch (_) {
      /* a copy left behind is thinned later; the sender is still told its plan did not land */
    }
  }
}
async function pruneDays(bucket) {
  try {
    await prune(bucket, await listAll(bucket, 'day/'), LIMITS.days);
  } catch (_) {
    /* the plan is stored: a thinning that failed is done by the next day's save */
  }
}
async function listAll(bucket, prefix) {
  const out = [];
  let cursor;
  for (let page = 0; page < 5; page++) {
    const got = await bucket.list({ prefix, cursor, include: ['customMetadata'] });
    out.push(...got.objects);
    if (!got.truncated) break;
    cursor = got.cursor;
  }
  return out;
}
/** Keep the newest `keep` of a set of stored things; the rest go. */
async function prune(bucket, objects, keep) {
  const old = objects.slice().sort((a, b) => (a.key < b.key ? 1 : -1)).slice(keep).map(o => o.key);
  if (old.length) await bucket.delete(old.slice(0, 40));
}

/**
 * The plans kept because a joined plan replaced them: the newest LIMITS.merges stay, and so does the first of each hour of
 * the last LIMITS.mergeHours. A day of two devices is some hundreds of joins: without the hours, the plan of this morning
 * would be gone by noon.
 */
async function pruneMerges(bucket, now) {
  const all = (await listAll(bucket, 'snap/merge-')).map(o => o.key).sort(), keep = new Set(all.slice(-LIMITS.merges));
  const since = 'snap/merge-' + new Date((now - LIMITS.mergeHours * 3600) * 1000).toISOString().replace(/[:.]/g, '-'), hours = new Set();
  for (const key of all) { const hour = key.slice(0, 'snap/merge-0000-00-00T00'.length); if (key >= since && !hours.has(hour)) { hours.add(hour); keep.add(key); } }
  const old = all.filter(key => !keep.has(key));
  for (let i = 0; i < old.length; i += 40) await bucket.delete(old.slice(i, i + 40));
}
async function putPlan(request, bucket, origin, now) {
  const base = request.headers.get('x-lrf-base') || '', replace = request.headers.get('x-lrf-replace') === '1', meta = readMeta(request);
  if (!base) return json(400, { error: 'Say which plan this one replaces (x-lrf-base).' }, origin);
  if (!meta || !dayOf(meta.savedAt)) return json(400, { error: 'The note sent with the plan could not be read.' }, origin);
  const bytes = await body(request, LIMITS.plan);
  if (!bytes) return json(413, { error: 'The plan is empty or larger than this service stores.' }, origin);
  const there = await bucket.head('plan');
  // an older planner does not write over a newer one's plan, whatever it names and even "on purpose": it is told to reload
  if (there && (metaOf(there).m || 0) > (meta.m || 0)) return json(409, { error: 'This device is running an older planner. Reload the page.', plan: stamp(there) }, origin);
  if ((base === 'none') !== !there || (there && there.etag !== base)) return json(412, { error: 'changed', plan: stamp(there) }, origin);
  let before = null;   // the name under which the plan about to be replaced by a joined plan is kept
  let autoBefore = null;
  let dayBefore = null;
  let wasDay = null;
  if (there) {
    const was = metaOf(there), stampNow = new Date(Date.now()).toISOString().replace(/[:.]/g, '-') + '-' + Math.random().toString(36).slice(2, 6);   // from the same clock as `now`: the kept plans are thinned by their names
    wasDay = dayOf(was.savedAt);
    // A plan replaced by one that joins two devices' changes is kept whole first. If this write then does not land (another
    // device wrote in the same moment), the copy is taken away again, below: it is the plan before nothing, and may by then be
    // a copy of the other device's plan. Only a write that lands thins the kept plans.
    if (meta.merged && !replace) {   // `merged` is true or absent: readMeta keeps nothing else
      before = `snap/merge-${stampNow}`;
      if ((await copy(bucket, 'plan', before, { ...was, name: 'The plan in the cloud before two devices’ changes were joined', auto: true, at: new Date(now * 1000).toISOString() }, there.etag)) !== 'copied') {
        before = null;
        return json(412, { error: 'changed', plan: stamp(await bucket.head('plan')) }, origin);
      }
    }
    // a plan replaced on purpose over a different one is kept whole, whatever the day
    if (replace) {
      autoBefore = `snap/auto-${stampNow}`;
      if ((await copy(bucket, 'plan', autoBefore, { ...was, name: 'The plan in the cloud before it was replaced', auto: true, at: new Date(now * 1000).toISOString() }, there.etag)) !== 'copied') {
        autoBefore = null;
        return json(412, { error: 'changed', plan: stamp(await bucket.head('plan')) }, origin);
      }
    }
    // the first save of a day: the plan as it was left on its last day goes into the daily copies
    if (wasDay && wasDay !== dayOf(meta.savedAt) && !(await bucket.head(`day/${wasDay}`))) {
      const copied = await copy(bucket, 'plan', `day/${wasDay}`, was, there.etag, true);
      if (copied === 'stale') {
        await dropStale(bucket, before, autoBefore);
        return json(412, { error: 'changed', plan: stamp(await bucket.head('plan')) }, origin);
      }
      if (copied === 'copied') {
        dayBefore = `day/${wasDay}`;
      }
    }
  }
  const put = await putIf(bucket, 'plan', bytes, there ? there.etag : null, { customMetadata: { m: JSON.stringify({ ...meta, at: new Date(now * 1000).toISOString() }) }, httpMetadata: { contentType: 'application/octet-stream' } });
  if (!put) {
    if (before) { try { await bucket.delete(before); } catch (_) { /* a copy left behind is thinned later; the sender is still told its plan did not land */ } }
    if (autoBefore) await dropStale(bucket, autoBefore);
    const current = await bucket.head('plan');
    if (dayBefore) {
      if (current && dayOf(metaOf(current).savedAt) === wasDay) await dropStale(bucket, dayBefore);
      else await pruneDays(bucket);
    }
    return json(412, { error: 'changed', plan: stamp(current) }, origin);
  }
  if (before) { try { await pruneMerges(bucket, now); } catch (_) { /* the plan is stored: a thinning that failed is done by the next joined plan, and must not turn this answer into an error */ } }
  if (autoBefore) {
    try {
      await prune(bucket, await listAll(bucket, 'snap/auto-'), LIMITS.autos);
    } catch (_) {
      /* the plan is stored: a thinning that failed is done by the next replace */
    }
  }
  if (dayBefore) await pruneDays(bucket);
  return json(200, { ok: true, plan: stamp(put) }, origin);
}
const send = (obj, origin, extra) => new Response(obj.body, { status: 200, headers: { 'content-type': (obj.httpMetadata && obj.httpMetadata.contentType) || 'application/octet-stream', 'x-lrf-etag': obj.etag, 'x-lrf-meta': encodeURIComponent(JSON.stringify(metaOf(obj))), ...cors(origin), ...(extra || {}) } });

// ── supplier pages, read for the seed library (since version 2) ──
// A web page may not read another website's pages, so the planner asks this service to fetch a seed supplier's product page for
// it: GET /fetch?url=<supplier page>, or with &kind=image a product photo. Only for a signed-in device, only from the supplier
// sites listed here (add more, comma separated, in a variable named LRF_SITES), and nothing fetched is kept.
const SITES = ['johnnyseeds.com', 'berbeeus.com', 'harrisseeds.com', 'fedcoseeds.com', 'tradewindsfruit.com', 'pepperjoe.com', 'awhaley.com',
  'paramountseeds.com', 'highmowingseeds.com', 'starkbros.com', 'trueleafmarket.com', 'territorialseed.com', 'osborneseed.com', 'ruppseeds.com', 'sandiaseed.com'];
const FETCH = { page: 3 * 1024 * 1024, image: 8 * 1024 * 1024, redirects: 4, timeout: 20000 };
const RASTER = /^image\/(jpeg|jpg|png|webp|avif|gif)$/;
function siteList(env) {
  const extra = String((env && env.LRF_SITES) || '').split(',').map(s => s.trim().toLowerCase().replace(/^www\./, '')).filter(s => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(s));
  return [...SITES, ...extra];
}
/** A public https address, or null. No bare IP addresses, no local names, no trailing dots, no odd ports. */
function publicURL(value) {
  let u;
  try { u = new URL(value); } catch (_) { return null; }
  const host = u.hostname.toLowerCase();
  if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443')) return null;
  if (host.endsWith('.') || !host.includes('.') || /^[\d.]+$/.test(host) || host.includes(':') || /(^|\.)(localhost|local|internal|lan|home|corp)$/.test(host)) return null;
  return u;
}
const onList = (u, sites) => sites.some(site => u.hostname.toLowerCase() === site || u.hostname.toLowerCase().endsWith('.' + site));
async function readCapped(response, limit) {
  if (!response.body) {
    const raw = await response.arrayBuffer();
    return raw.byteLength > limit ? null : raw;
  }
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > limit) {
        await reader.cancel().catch(() => {});
        return null;
      }
      chunks.push(value);
    }
    const out = new Uint8Array(total);
    let at = 0;
    for (const chunk of chunks) {
      out.set(chunk, at);
      at += chunk.byteLength;
    }
    return out.buffer;
  } finally {
    try { reader.releaseLock(); } catch (_) { /* stream already unlocked */ }
  }
}
async function relay(target, kind, sites) {
  const image = kind === 'image', limit = image ? FETCH.image : FETCH.page, stop = new AbortController(), timer = setTimeout(() => stop.abort(), FETCH.timeout);
  try {
    let u = target, response = null;
    for (let hop = 0; hop <= FETCH.redirects; hop++) {
      if (!onList(u, sites)) return { status: 403, error: `${u.hostname} is not one of the supplier sites this service fetches from.` };
      response = await fetch(u.href, { redirect: 'manual', signal: stop.signal, headers: { accept: image ? 'image/avif,image/webp,image/png,image/jpeg,image/gif' : 'text/html,application/xhtml+xml,application/json;q=0.9', 'accept-language': 'en-US,en;q=0.8', 'user-agent': 'Mozilla/5.0 (compatible; LittleRiverFarmPlanner/1.0; variety lookup at a grower\'s request)' } });
      if (response.status < 300 || response.status >= 400) break;
      const loc = (response.headers.get('location') || '').trim();
      if (response.body) await response.body.cancel().catch(() => {});
      if (!loc) {
        return { status: 502, error: 'The supplier page redirected without saying where.' };
      }
      let next = null;
      try { next = publicURL(new URL(loc, u).href); } catch (_) { next = null; }
      if (!next) return { status: 502, error: 'The supplier page redirected somewhere this service will not follow.' };
      u = next; response = null;
    }
    if (!response) return { status: 502, error: 'The supplier page redirected too many times.' };
    const type = (response.headers.get('content-type') || '').toLowerCase();
    const media = type.split(';')[0].trim();
    if (image ? !RASTER.test(media) : !/^(text\/html|application\/xhtml\+xml|application\/json|text\/plain)$/.test(media)) {
      if (response.body) await response.body.cancel().catch(() => {});
      return { status: 415, error: `The address returned ${type || 'an unknown kind of file'}, not a ${image ? 'picture' : 'page'}.` };
    }
    if (+response.headers.get('content-length') > limit) {
      if (response.body) await response.body.cancel().catch(() => {});
      return { status: 413, error: 'That is larger than this service will fetch.' };
    }
    const body = await readCapped(response, limit);
    if (!body) return { status: 413, error: 'That is larger than this service will fetch.' };
    return { status: response.status, body, type, final: u.href };
  } catch (error) {
    return { status: 504, error: error && error.name === 'AbortError' ? 'The supplier site took too long to answer.' : 'The supplier site could not be reached.' };
  } finally { clearTimeout(timer); }
}
async function supplierPage(env, origin, url) {
  const target = publicURL(url.searchParams.get('url') || '');
  if (!target) return json(400, { error: 'Give a full https address of a supplier page.' }, origin);
  const result = await relay(target, url.searchParams.get('kind') === 'image' ? 'image' : 'page', siteList(env));
  if (result.error) return json(result.status, { error: result.error }, origin);
  return new Response(result.body, { status: result.status, headers: { ...cors(origin), 'content-type': result.type, 'x-lrf-final-url': result.final } });
}

// ── irrigation controllers (Hunter Hydrawise) ──
// The planner's page cannot ask Hydrawise itself (Hydrawise answers no other website), and the key must not be in a page.
// So the page asks here. What is kept in the bucket: one small record of what was last read (hw/state) and the runs seen,
// a month to a file (hw/log/2026-12). Hydrawise allows 30 calls in five minutes and three commands in thirty seconds for
// a whole account: the reads here stop at 24 so that a command always has room, and a read is never repeated inside a minute.
const HW = { api: 'https://api.hydrawise.com/api/v1/', fresh: 55, reads: 24, window: 300, commands: 3, commandWindow: 30, shortest: 60, longest: 4 * 3600,
  listFresh: 6 * 3600, never: 1e9, state: 'hw/state', log: 'hw/log/', months: 14, perMonth: 6000, timeout: 12000 };
const HW_ACTIONS = { run: 'zone', stop: 'zone', suspend: 'zone', resume: 'zone', stopall: 'controller', suspendall: 'controller', resumeall: 'controller' };
const hwFresh = () => ({ calls: [], commands: [], wait: 0, listAt: 0, controllers: [], status: {}, open: {} });
const hwProblem = (status, error) => Object.assign(new Error(error), { hw: status });
async function hwRead(bucket) {
  const obj = await bucket.get(HW.state);
  let state = null;
  try { state = obj ? JSON.parse(await obj.text()) : null; } catch (_) { state = null; }
  const ok = state && Array.isArray(state.calls) && Array.isArray(state.controllers) && state.status && typeof state.status === 'object' && state.open && typeof state.open === 'object';
  return { state: { ...hwFresh(), ...(ok ? state : {}) }, etag: obj ? obj.etag : null };
}
/**
 * Change what is kept, on what is kept now. The minute's read, a device's read and a command can all be in hand at once, and
 * each asks Hydrawise (seconds) between reading the record and writing it: so the record is never written back whole. A change
 * is a function of the record as it stands; it is written only if nobody wrote in between, and worked again on the newer
 * record if somebody did (as `claim` does). change returns false to write nothing; whatever else it returns is handed back.
 */
async function hwChange(bucket, change) {
  for (let turn = 0; turn < 8; turn++) {
    const { state, etag } = await hwRead(bucket);
    const out = await change(state);
    if (out === false) return { state, out };
    if (await putIf(bucket, HW.state, JSON.stringify(state), etag, { httpMetadata: { contentType: 'application/json' } })) return { state, out };
  }
  throw hwProblem(503, 'The controllers’ record is busy. Try again shortly.');
}
/** Take room for calls to Hydrawise before they are made, so that two requests at once cannot both take the last of it. */
function hwRoom(state, now, n, command) {
  state.calls = state.calls.filter(t => now - t < HW.window); state.commands = (state.commands || []).filter(t => now - t < HW.commandWindow);
  if (now < state.wait) throw hwProblem(429, 'Hydrawise asked for a pause. Try again in a minute.');
  if (command ? state.commands.length >= HW.commands || state.calls.length >= 29 : state.calls.length + n > HW.reads) throw hwProblem(429, command ? 'Three commands in thirty seconds is all Hydrawise takes. Try again shortly.' : 'Hydrawise has been asked as often as it allows. Try again in a few minutes.');
  for (let i = 0; i < n; i++) state.calls.push(now);
  if (command) state.commands.push(now);
}
/** One call to Hydrawise, its room already taken (hwRoom). The key goes in the address Hydrawise is asked at and nowhere else: no answer, error or log here carries it,
 *  and an answer that points to another address is not followed. ('manual', because Cloudflare refuses a fetch that says 'error', #602.) */
async function hwCall(env, page, params) {
  const address = new URL(page, HW.api);
  address.search = new URLSearchParams({ ...params, api_key: env.HYDRAWISE_KEY }).toString();
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), HW.timeout);
  let response, text;
  try { response = await fetch(address.href, { redirect: 'manual', signal: stop.signal }); text = await response.text(); }
  catch (_) { throw hwProblem(502, 'Hydrawise could not be reached.'); }
  finally { clearTimeout(timer); }
  if (response.status === 429) throw Object.assign(hwProblem(429, 'Hydrawise asked for a pause. Try again in a minute.'), { pause: true });
  if (response.status >= 300 && response.status < 400) throw hwProblem(502, 'Hydrawise has moved to another address.');
  let data = null;
  try { data = JSON.parse(text); } catch (_) { data = null; }
  if (!data || typeof data !== 'object') throw hwProblem(502, /key not valid/i.test(text) ? 'Hydrawise did not accept the key set on this service (HYDRAWISE_KEY).' : 'Hydrawise did not answer as expected.');
  return data;
}
const hwText = value => Array.from(String(value == null ? '' : value), ch => (ch.charCodeAt(0) < 32 ? ' ' : ch)).join('').trim().slice(0, 80);
const hwWhole = value => (Number.isSafeInteger(Number(value)) && Number(value) > 0 ? Number(value) : 0);
/** A station as Hydrawise gives it, in the planner's terms. `next` is when its next run starts (epoch seconds), null where none is set. */
function hwZones(data, now) {
  const running = new Map((Array.isArray(data.running) ? data.running : []).map(r => [hwWhole(r.relay_id), hwWhole(r.time_left)]));
  return (Array.isArray(data.relays) ? data.relays : []).map(r => {
    const id = hwWhole(r.relay_id), time = Number(r.time), on = running.has(id) || r.timestr === 'Now';
    return { id, relay: hwWhole(r.relay), name: hwText(r.name), running: on, left: on ? running.get(id) || hwWhole(r.run) : 0,
      next: !on && Number.isFinite(time) && time >= 0 && time < HW.never ? now + time : null, run: on ? 0 : hwWhole(r.run) };
  }).filter(z => z.id && z.relay).sort((a, b) => a.relay - b.relay);
}
/** Open and close the runs a read shows. A run whose schedule had been read is given the start its length says; any other (started at the
 *  controller or in the Hydrawise app) is counted from when it was first seen, so up to the time between two reads of its water is not counted. */
function hwTrack(state, controller, zones, now, done) {
  const before = new Map(((state.status[controller.id] || {}).zones || []).map(z => [z.id, z]));
  for (const z of zones) {
    const key = controller.id + ':' + z.id, open = state.open[key], was = before.get(z.id);
    // a station the planner has just stopped may still read as running until the controller next reports: for two minutes it
    // opens no new run, or one opening of the valve would be kept as two runs (the planner's, and a short one "at the controller")
    const stopped = (state.stopped || {})[key];
    if (stopped && now - stopped >= 120) delete state.stopped[key];
    if (z.running && !open && stopped && now - stopped < 120) continue;
    if (z.running && !open) {
      // its schedule was read before it began: its start is what its length and the time left say, even where reads were missed in between
      const due = was && !was.running && was.run > 0 && was.next && was.next - now <= 180 && now - was.next <= was.run + 180 && z.left > 0 && z.left <= was.run;
      state.open[key] = { c: controller.id, cn: controller.name, zone: z.id, relay: z.relay, zn: z.name, start: due ? now - (was.run - z.left) : now, seen: now, left: z.left, by: due ? 'schedule' : 'controller', planned: due ? was.run : 0, confirmed: true };
    } else if (z.running && open) { open.seen = now; open.left = z.left; open.confirmed = true; }
    else if (!z.running && open) {
      // a run the planner has just started may not show yet: it is given two minutes to be seen before it is closed unseen
      if (open.by === 'planner' && !open.confirmed && now - open.start < 120 && now < open.start + open.planned) continue;
      done.push(hwClose(open, Math.min(now, open.seen + (open.left || 0)) || now)); delete state.open[key];
    }
  }
}
const hwClose = (open, end) => ({ id: `${open.c}:${open.zone}:${open.start}`, c: open.c, cn: open.cn, relay: open.relay, zn: open.zn, start: new Date(open.start * 1000).toISOString(),
  seconds: Math.max(1, Math.round(end - open.start)), planned: open.planned || 0, by: open.by, confirmed: !!open.confirmed });
/** Add runs to their months' files. A run is known by its id, so adding it twice adds it once; a month is written only if nobody wrote it in between. */
async function hwKeep(bucket, done) {
  const months = new Map();
  for (const run of done) { const m = run.start.slice(0, 7); months.set(m, [...(months.get(m) || []), run]); }
  const written = [];
  for (const [month, runs] of months) {
    let put = null;
    let prevEtag = null;
    let savedRuns = null;
    let added = null;
    for (let turn = 0; turn < 8 && !put; turn++) {
      const obj = await bucket.get(HW.log + month);
      let kept = [];
      try { kept = obj ? JSON.parse(await obj.text()).runs : []; } catch (_) { kept = []; }
      if (!Array.isArray(kept)) kept = [];
      const known = new Set(kept.map(r => r.id)), fresh = runs.filter(r => !known.has(r.id));
      prevEtag = obj ? obj.etag : null;
      if (!fresh.length) {
        put = obj || true;
        savedRuns = kept;
        added = runs;
        break;
      }
      savedRuns = [...kept, ...fresh].slice(-HW.perMonth);
      added = fresh;
      put = await putIf(bucket, HW.log + month, JSON.stringify({ runs: [...kept, ...fresh].slice(-HW.perMonth) }), obj ? obj.etag : null, { httpMetadata: { contentType: 'application/json' } });
    }
    if (!put) throw hwProblem(503, 'The controllers’ record is busy. Try again shortly.');
    written.push({
      month,
      prevEtag,
      etag: put && typeof put === 'object' && put.etag ? put.etag : prevEtag,
      runs: added || runs,
      allRuns: savedRuns || runs
    });
  }
  return written;
}
/** Read what is due to be read: the list of controllers a few times a day, each controller's stations no more than once a minute. */
async function hwRefresh(env, now) {
  const bucket = env.PLAN;
  let note = '', fault = '', pause = false, list = null;
  const read = [];
  // what is due, with its room taken and marked as asked, so that a second request in the same moment asks for none of it
  const take = wanted => hwChange(bucket, state => {
    if (now < state.wait) { note = 'Hydrawise asked for a pause. Try again in a minute.'; return false; }
    const due = { list: !wanted && (!state.controllers.length || now - state.listAt > HW.listFresh) && now - (state.listAsked || 0) >= 20,
      controllers: (wanted || state.controllers).filter(c => now - Math.max((state.status[c.id] || {}).at || 0, (state.asked || {})[c.id] || 0) >= HW.fresh) };
    const n = (due.list ? 1 : 0) + due.controllers.length;
    if (!n) return false;
    try { hwRoom(state, now, n); } catch (error) { note = error.message; return false; }
    if (due.list) state.listAsked = now;
    state.asked = { ...(state.asked || {}) }; for (const c of due.controllers) state.asked[c.id] = now;
    return due;
  });
  const ask = async due => {
    if (!due) return;
    if (due.list) {
      const got = await hwCall(env, 'customerdetails.php', { type: 'controllers' });
      list = (Array.isArray(got.controllers) ? got.controllers : []).map(c => ({ id: hwWhole(c.controller_id), name: hwText(c.name) })).filter(c => c.id).slice(0, 8);
    }
    for (const controller of due.controllers) read.push({ controller, zones: hwZones(await hwCall(env, 'statusschedule.php', { controller_id: controller.id }), now) });
  };
  try {
    const first = (await take()).out;
    await ask(first);
    // controllers first heard of in this read are read in it too
    if (list) { const known = new Set(((first && first.controllers) || []).map(c => c.id)), fresh = list.filter(c => !known.has(c.id)); if (fresh.length) await ask((await take(fresh)).out); }
  } catch (error) { if (!error.hw) throw error; note = error.message; fault = note; pause = !!error.pause; }
  const keptMonths = [];
  const { state } = await hwChange(bucket, async state => {
    if (!list && !read.length && !fault) return false;
    const done = [];
    // why the last read failed, and since when: nobody sees a minute's read fail, so it is written down until one goes through
    if (fault) state.fault = { since: (state.fault || {}).since || now, at: now, why: fault };
    else delete state.fault;
    if (pause) state.wait = now + 60;
    if (list) {
      state.controllers = list; state.listAt = now;
      for (const id of Object.keys(state.status)) if (!list.some(c => String(c.id) === id)) delete state.status[id];
    }
    for (const { controller, zones } of read) {
      if (!state.controllers.some(c => c.id === controller.id) || ((state.status[controller.id] || {}).at || 0) > now) continue;
      hwTrack(state, controller, zones, now, done);
      state.status[controller.id] = { at: now, zones };
    }
    if (done.length) {
      keptMonths.push(...await hwKeep(bucket, done));   // before the record: a run closed is in its month before the record forgets it was open
    }
    return true;
  });
  if (keptMonths.length) {
    await historyKeep(env, '', keptMonths, now);
  }
  return { state, note };
}
const hwView = (state, note, now) => ({ configured: true, now, note, controllers: state.controllers.map(c => ({ id: c.id, name: c.name, at: (state.status[c.id] || {}).at || 0, zones: (state.status[c.id] || {}).zones || [] })),
  open: Object.values(state.open).map(o => ({ c: o.c, zone: o.zone, start: o.start, by: o.by })) });
async function hwCommand(request, env, origin, now) {
  let ask = null;
  try { ask = await request.json(); } catch (_) { ask = null; }
  const action = ask && typeof ask.action === 'string' ? ask.action : '', scope = HW_ACTIONS[action];
  if (!scope) return json(400, { error: 'Say what to do: run, stop, stopall, suspend, resume, suspendall or resumeall.' }, origin);
  const { state: seen } = await hwRead(env.PLAN), controller = seen.controllers.find(c => c.id === hwWhole(ask.controller));
  const zone = controller && ((seen.status[controller.id] || {}).zones || []).find(z => z.id === hwWhole(ask.zone));
  // a command names a controller and a station this service has itself read from the account: nothing else is passed on
  if (!controller || (scope === 'zone' && !zone)) return json(404, { error: 'That controller or station is not one this service has read. Refresh and try again.' }, origin);
  const seconds = hwWhole(ask.seconds), until = hwWhole(ask.until), params = { action, controller_id: controller.id };
  if (scope === 'zone') params.relay_id = zone.id;
  if (action === 'run') { if (seconds < HW.shortest || seconds > HW.longest) return json(400, { error: 'A run is from 1 minute to 4 hours.' }, origin); Object.assign(params, { period_id: 999, custom: seconds }); }
  if (action === 'suspend' || action === 'suspendall') { if (until <= now || until > now + 366 * 86400) return json(400, { error: 'Suspend until a day within the next year.' }, origin); Object.assign(params, { period_id: 999, custom: until }); }
  if (action === 'resume' || action === 'resumeall') { params.action = action === 'resume' ? 'suspend' : 'suspendall'; params.period_id = 0; }
  let answer;
  try {
    await hwChange(env.PLAN, state => hwRoom(state, now, 1, true));
    answer = await hwCall(env, 'setzone.php', params);
  } catch (error) {
    if (!error.hw) throw error;
    if (error.pause) await hwChange(env.PLAN, state => { state.wait = now + 60; });
    return json(error.hw, { error: error.message }, origin);
  }
  const refused = answer.message_type === 'error';
  // Hydrawise has taken the command: the valve has moved whatever happens next. Should the record not be written (too many
  // requests writing it at once, or the bucket failing), the page is still told that the command went, never that it failed, so that nobody presses
  // Start a second time; the minute's read then finds the run for itself.
  let late = false;
  const keptMonths = [];
  if (!refused) try { await hwChange(env.PLAN, async state => {
    // the planner's own runs are kept as it starts and stops them, so they are known with no schedule read in between
    const done = [], key = scope === 'zone' ? controller.id + ':' + zone.id : '';
    const closeAll = keys => { for (const k of keys) if (state.open[k]) { done.push(hwClose(state.open[k], Math.min(now, state.open[k].by === 'planner' ? state.open[k].start + state.open[k].planned : now))); delete state.open[k]; } };
    if (action === 'run') {
      closeAll([key]); if (state.stopped) delete state.stopped[key];
      state.open[key] = { c: controller.id, cn: controller.name, zone: zone.id, relay: zone.relay, zn: zone.name, start: now, seen: now, left: seconds, by: 'planner', planned: seconds };
    }
    const halt = keys => { closeAll(keys); state.stopped = { ...(state.stopped || {}) }; for (const k of keys) state.stopped[k] = now; };
    if (action === 'stop') halt([key]);
    if (action === 'stopall') halt(((state.status[controller.id] || {}).zones || []).map(z => controller.id + ':' + z.id).concat(Object.keys(state.open).filter(k => k.startsWith(controller.id + ':'))));
    if (state.status[controller.id]) state.status[controller.id].at = 0;   // the next read shows what the command did
    if (state.asked) delete state.asked[controller.id];
    if (done.length) {
      keptMonths.push(...await hwKeep(env.PLAN, done));
    }
  }); } catch (_) { late = true; }   // whatever went wrong with the record, a busy turn or the bucket itself
  if (keptMonths.length) {
    await historyKeep(env, '', keptMonths, now);
  }
  return json(refused ? 409 : 200, refused ? { error: 'Hydrawise refused: ' + hwText(answer.message) } : { ok: true, message: hwText(answer.message), ...(late ? { note: 'Done. The record of it will catch up on the next read.' } : {}) }, origin);
}
async function irrigation(request, env, origin, path, url, now) {
  const method = request.method, keyed = typeof env.HYDRAWISE_KEY === 'string' && env.HYDRAWISE_KEY.length > 0;
  if (path === '/hw/status' && method === 'GET') {
    if (!keyed) return json(200, { configured: false }, origin);
    const { state, note } = await hwRefresh(env, now);
    return json(200, hwView(state, note, now), origin);
  }
  if (!keyed) return json(503, { error: 'No Hydrawise key is set on this service (the secret HYDRAWISE_KEY).' }, origin);
  if (path === '/hw/command' && method === 'POST') return hwCommand(request, env, origin, now);
  if (path === '/hw/runs' && method === 'GET') {
    const since = Date.parse(url.searchParams.get('since') || ''), from = Number.isFinite(since) ? Math.max(since, (now - HW.months * 31 * 86400) * 1000) : (now - 31 * 86400) * 1000;
    const runs = [];
    for (let d = new Date(Date.UTC(new Date(from).getUTCFullYear(), new Date(from).getUTCMonth(), 1)); d.getTime() <= now * 1000; d.setUTCMonth(d.getUTCMonth() + 1)) {
      const obj = await env.PLAN.get(HW.log + d.toISOString().slice(0, 7));
      try { if (obj) runs.push(...JSON.parse(await obj.text()).runs.filter(r => Date.parse(r.start) >= from)); } catch (_) { /* a month that cannot be read gives nothing */ }
    }
    return json(200, { runs }, origin);
  }
  return json(404, { error: 'Nothing is served at that address.' }, origin);
}

// ── watering history (Cloudflare D1, binding HISTORY, #601 step 1) ──
// Every closed watering run is written here beside its monthly R2 file (hw/log/YYYY-MM).
// A missing, full, slow or failing database never blocks the plan, the clocks or the monthly files;
// history_months tracks each synced month's R2 etag so a later run puts any missed rows in.
const HISTORY = {
  batch: 50,
  maxRows: 5000,
  readTimeout: 5000,
  writeTimeout: 3000,
  backfillTimeout: 10000
};
const HW_MONTH_KEY = /^hw\/log\/(\d{4}-\d{2})$/;
const HISTORY_BY = new Set(['planner', 'schedule', 'controller']);
const HISTORY_INSERT_SQL =
  'INSERT OR IGNORE INTO waterings ' +
  '(farm, id, source, month, started_at, seconds, planned_seconds, by, confirmed, ' +
  'controller_id, controller_name, station, relay_id, zone, zone_name, ' +
  'zone_id, beds_json, flow_json, feed_json, voided_at, replaces_id, recorded_at) ' +
  'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, NULL, NULL, NULL, ?)';
const HISTORY_MARK_SQL =
  'INSERT INTO history_months (farm, month, etag, file_count, synced_at) VALUES (?, ?, ?, ?, ?) ' +
  'ON CONFLICT(farm, month) DO UPDATE SET etag = excluded.etag, file_count = excluded.file_count, synced_at = excluded.synced_at';
const HISTORY_ADVANCE_SQL =
  'UPDATE history_months SET etag = ?, file_count = ?, synced_at = ? WHERE farm = ? AND month = ? AND etag = ?';

function hasHistory(env) {
  return !!(env && env.HISTORY && typeof env.HISTORY.prepare === 'function' && typeof env.HISTORY.batch === 'function');
}
function historyFarm(pathname) {
  if (!pathname.startsWith('/f/')) {
    return '';
  }
  const fm = /^\/f\/([a-z0-9][a-z0-9-]{1,31})(\/.*)?$/.exec(pathname);
  return fm ? `farms/${fm[1]}/` : null;
}
function historyCleanId(value) {
  return Array.from(String(value == null ? '' : value), ch => (ch.charCodeAt(0) < 32 ? '' : ch)).join('').trim();
}
async function historyWait(fn, ms) {
  let timer = null;
  const ctl = { stop: false };
  const guarded = Promise.resolve().then(() => fn(ctl));
  guarded.catch(() => {});
  try {
    const late = new Promise((_, reject) => {
      timer = setTimeout(() => {
        ctl.stop = true;
        reject(new Error('late'));
      }, ms);
    });
    return await Promise.race([guarded, late]);
  } finally {
    ctl.stop = true;
    clearTimeout(timer);
  }
}
function isValidCalendarDate(y, m, d) {
  const check = new Date(Date.UTC(y, m - 1, d));
  return check.getUTCFullYear() === y && check.getUTCMonth() === m - 1 && check.getUTCDate() === d;
}
function parseHistoryBound(raw, endOfDay) {
  if (!raw) {
    return { ok: true, value: null };
  }
  const dayOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (dayOnly) {
    const y = Number(dayOnly[1]);
    const m = Number(dayOnly[2]);
    const d = Number(dayOnly[3]);
    if (!isValidCalendarDate(y, m, d)) {
      return { ok: false, value: null };
    }
    return { ok: true, value: endOfDay ? `${raw}T23:59:59.999Z` : `${raw}T00:00:00.000Z` };
  }
  const full = /^(\d{4})-(\d{2})-(\d{2})T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.exec(raw);
  if (!full) {
    return { ok: false, value: null };
  }
  if (!isValidCalendarDate(Number(full[1]), Number(full[2]), Number(full[3]))) {
    return { ok: false, value: null };
  }
  const ms = Date.parse(raw);
  if (!Number.isFinite(ms)) {
    return { ok: false, value: null };
  }
  return { ok: true, value: new Date(ms).toISOString() };
}
function historyRow(farm, run, now) {
  if (!run || typeof run !== 'object') {
    return null;
  }
  const rawId = historyCleanId(run.id);
  if (!rawId) {
    return null;
  }
  const ms = typeof run.start === 'string' ? Date.parse(run.start) : NaN;
  if (!Number.isFinite(ms)) {
    return null;
  }
  const secs = Number(run.seconds);
  if (!Number.isFinite(secs) || secs <= 0) {
    return null;
  }
  const id = (rawId.startsWith('hw:') ? rawId : 'hw:' + rawId).slice(0, 120);
  const startedAt = new Date(ms).toISOString();
  const month = startedAt.slice(0, 7);
  const controllerId = hwWhole(run.c) || null;
  const station = hwWhole(run.relay) || null;
  const relayMatch = /^(?:hw:)?\d+:(\d+):\d+$/.exec(rawId);
  const relayId = relayMatch ? (hwWhole(relayMatch[1]) || null) : null;
  const zone = controllerId && station ? `${controllerId}:${station}` : '';
  const plannedNum = Number(run.planned);
  const plannedSeconds = Number.isFinite(plannedNum) && plannedNum > 0 ? Math.round(plannedNum) : 0;
  const by = HISTORY_BY.has(run.by) ? run.by : 'controller';
  return {
    farm,
    id,
    source: 'hydrawise',
    month,
    started_at: startedAt,
    seconds: Math.max(1, Math.round(secs)),
    planned_seconds: plannedSeconds,
    by,
    confirmed: run.confirmed === false ? 0 : 1,
    controller_id: controllerId,
    controller_name: hwText(run.cn),
    station,
    relay_id: relayId,
    zone,
    zone_name: hwText(run.zn),
    recorded_at: new Date(now * 1000).toISOString()
  };
}
function historyCountUnique(farm, runs, now) {
  const seen = new Set();
  for (const run of runs || []) {
    const row = historyRow(farm, run, now);
    if (row) {
      seen.add(row.id);
    }
  }
  return seen.size;
}
async function historyInsertRuns(db, farm, runs, now, ctl) {
  const rows = [];
  for (const run of runs || []) {
    const row = historyRow(farm, run, now);
    if (row) {
      rows.push(row);
    }
  }
  if (!rows.length) {
    return { valid: 0, inserted: 0 };
  }
  let inserted = 0;
  for (let i = 0; i < rows.length; i += HISTORY.batch) {
    if (ctl && ctl.stop) {
      throw new Error('late');
    }
    const slice = rows.slice(i, i + HISTORY.batch);
    const stmts = slice.map(r => db.prepare(HISTORY_INSERT_SQL).bind(
      r.farm,
      r.id,
      r.source,
      r.month,
      r.started_at,
      r.seconds,
      r.planned_seconds,
      r.by,
      r.confirmed,
      r.controller_id,
      r.controller_name,
      r.station,
      r.relay_id,
      r.zone,
      r.zone_name,
      r.recorded_at
    ));
    const results = await db.batch(stmts);
    if (!Array.isArray(results) || results.length !== stmts.length) {
      throw new Error('history batch failed');
    }
    for (const res of results) {
      if (!res || res.success === false) {
        throw new Error('history write failed');
      }
      if (res.meta && Number.isFinite(res.meta.changes)) {
        inserted += res.meta.changes;
      }
    }
  }
  return { valid: rows.length, inserted };
}
async function historyMarkMonth(db, farm, month, etag, fileCount, syncedAt) {
  const res = await db.prepare(HISTORY_MARK_SQL).bind(farm, month, etag, fileCount, syncedAt).run();
  if (!res || res.success === false) {
    throw new Error('history month update failed');
  }
}
async function historyKeep(env, farm, writtenMonths, now) {
  if (!hasHistory(env) || !writtenMonths.length) {
    return false;
  }
  try {
    await historyWait(async ctl => {
      const syncedAt = new Date(now * 1000).toISOString();
      for (const item of writtenMonths) {
        if (ctl.stop) {
          throw new Error('late');
        }
        await historyInsertRuns(env.HISTORY, farm, item.runs, now, ctl);
        if (!item.etag) {
          continue;
        }
        const fileCount = historyCountUnique(farm, item.allRuns, now);
        if (!item.prevEtag) {
          await historyMarkMonth(env.HISTORY, farm, item.month, item.etag, fileCount, syncedAt);
          continue;
        }
        const adv = await env.HISTORY.prepare(HISTORY_ADVANCE_SQL).bind(
          item.etag,
          fileCount,
          syncedAt,
          farm,
          item.month,
          item.prevEtag
        ).run();
        const advanced = adv && adv.success !== false && adv.meta && adv.meta.changes > 0;
        if (!advanced) {
          await historyInsertRuns(env.HISTORY, farm, item.allRuns, now, ctl);
          await historyMarkMonth(env.HISTORY, farm, item.month, item.etag, fileCount, syncedAt);
        }
      }
    }, HISTORY.writeTimeout);
    return true;
  } catch (_) {
    // a missing, full, slow or failing database changes nothing for the plan, the clocks or the monthly file
    return false;
  }
}
async function historyCatchUp(env, farm, bucket, now) {
  if (!hasHistory(env)) {
    return false;
  }
  try {
    await historyWait(async ctl => {
      const listed = await listAll(bucket, HW.log);
      const files = [];
      for (const obj of listed) {
        const m = HW_MONTH_KEY.exec(obj.key);
        if (m) {
          files.push({ key: obj.key, month: m[1], etag: obj.etag || '' });
        }
      }
      if (!files.length) {
        return;
      }
      if (ctl.stop) {
        throw new Error('late');
      }
      const seen = await env.HISTORY.prepare('SELECT month, etag FROM history_months WHERE farm = ?').bind(farm).all();
      if (!seen || seen.success === false || !Array.isArray(seen.results)) {
        throw new Error('history sync read failed');
      }
      const synced = new Map();
      for (const row of seen.results) {
        synced.set(row.month, row.etag);
      }
      const stale = files.filter(f => !f.etag || synced.get(f.month) !== f.etag);
      if (!stale.length) {
        return;
      }
      const syncedAt = new Date(now * 1000).toISOString();
      for (const f of stale) {
        if (ctl.stop) {
          throw new Error('late');
        }
        const obj = await bucket.get(f.key);
        if (!obj) {
          continue;
        }
        let parsed = null;
        try {
          parsed = JSON.parse(await obj.text());
        } catch (_) {
          parsed = null;
        }
        const runs = parsed && Array.isArray(parsed.runs) ? parsed.runs : null;
        if (!runs) {
          continue;
        }
        await historyInsertRuns(env.HISTORY, farm, runs, now, ctl);
        const fileCount = historyCountUnique(farm, runs, now);
        await historyMarkMonth(env.HISTORY, farm, f.month, obj.etag || f.etag, fileCount, syncedAt);
      }
    }, HISTORY.backfillTimeout);
    return true;
  } catch (_) {
    return false;
  }
}
async function historyBackfill(env, farm, bucket, origin, now) {
  if (!hasHistory(env)) {
    return json(503, { error: 'No watering history database is bound to this service (HISTORY).' }, origin);
  }
  try {
    const summary = await historyWait(async ctl => {
      const listed = await listAll(bucket, HW.log);
      const files = [];
      for (const obj of listed) {
        const m = HW_MONTH_KEY.exec(obj.key);
        if (m) {
          files.push({ key: obj.key, month: m[1], etag: obj.etag || '' });
        }
      }
      files.sort((a, b) => a.month.localeCompare(b.month));
      const syncedAt = new Date(now * 1000).toISOString();
      const fileIdsByMonth = new Map();
      const unreadable = [];
      let filesRead = 0;
      let inserted = 0;
      for (const f of files) {
        if (ctl.stop) {
          throw new Error('late');
        }
        const obj = await bucket.get(f.key);
        if (!obj) {
          continue;
        }
        let parsed = null;
        try {
          parsed = JSON.parse(await obj.text());
        } catch (_) {
          parsed = null;
        }
        const runs = parsed && Array.isArray(parsed.runs) ? parsed.runs : null;
        if (!runs) {
          unreadable.push(f.month);
          continue;
        }
        filesRead += 1;
        if (!fileIdsByMonth.has(f.month)) {
          fileIdsByMonth.set(f.month, new Set());
        }
        for (const run of runs) {
          const row = historyRow(farm, run, now);
          if (!row) {
            continue;
          }
          if (!fileIdsByMonth.has(row.month)) {
            fileIdsByMonth.set(row.month, new Set());
          }
          fileIdsByMonth.get(row.month).add(row.id);
        }
        const res = await historyInsertRuns(env.HISTORY, farm, runs, now, ctl);
        inserted += res.inserted;
        const fileCount = historyCountUnique(farm, runs, now);
        await historyMarkMonth(env.HISTORY, farm, f.month, obj.etag || f.etag, fileCount, syncedAt);
      }
      if (ctl.stop) {
        throw new Error('late');
      }
      const counts = await env.HISTORY.prepare(
        'SELECT month, COUNT(*) AS n FROM waterings WHERE farm = ? AND source = ? AND voided_at IS NULL GROUP BY month ORDER BY month ASC'
      ).bind(farm, 'hydrawise').all();
      if (!counts || counts.success === false || !Array.isArray(counts.results)) {
        throw new Error('history count failed');
      }
      const dbByMonth = new Map();
      for (const row of counts.results) {
        dbByMonth.set(row.month, Number(row.n));
      }
      const allMonths = [...new Set([...fileIdsByMonth.keys(), ...dbByMonth.keys()])].sort();
      const months = {};
      let fileTotal = 0;
      let total = 0;
      let agree = unreadable.length === 0;
      for (const m of allMonths) {
        const fc = fileIdsByMonth.has(m) ? fileIdsByMonth.get(m).size : 0;
        const dc = dbByMonth.has(m) ? dbByMonth.get(m) : 0;
        months[m] = { files: fc, database: dc };
        fileTotal += fc;
        total += dc;
        if (fc !== dc) {
          agree = false;
        }
      }
      return {
        ok: true,
        files: filesRead,
        inserted,
        total,
        fileTotal,
        agree,
        months,
        ...(unreadable.length ? { unreadable } : {})
      };
    }, HISTORY.backfillTimeout);
    return json(200, summary, origin);
  } catch (_) {
    return json(502, { error: 'The watering history database could not be updated. Try again shortly.' }, origin);
  }
}
function parseJsonColumn(raw) {
  if (typeof raw !== 'string' || !raw) {
    return null;
  }
  try {
    return JSON.parse(raw);
  } catch (_) {
    return null;
  }
}
function historyView(row) {
  return {
    id: row.id,
    source: row.source,
    zone: row.zone || '',
    zoneId: row.zone_id || null,
    controller: row.controller_id == null ? null : Number(row.controller_id),
    controllerName: row.controller_name || '',
    station: row.station == null ? null : Number(row.station),
    zoneName: row.zone_name || '',
    start: row.started_at,
    month: row.month,
    seconds: Number(row.seconds),
    planned: Number(row.planned_seconds || 0),
    by: row.by,
    confirmed: Number(row.confirmed) !== 0,
    beds: parseJsonColumn(row.beds_json),
    flow: parseJsonColumn(row.flow_json),
    feed: parseJsonColumn(row.feed_json)
  };
}
async function historyList(env, farm, origin, url) {
  if (!hasHistory(env)) {
    return json(503, { error: 'No watering history database is bound to this service (HISTORY).' }, origin);
  }
  const from = parseHistoryBound((url.searchParams.get('from') || '').trim(), false);
  if (!from.ok) {
    return json(400, { error: 'Give from as YYYY-MM-DD or an ISO timestamp with a timezone.' }, origin);
  }
  const to = parseHistoryBound((url.searchParams.get('to') || '').trim(), true);
  if (!to.ok) {
    return json(400, { error: 'Give to as YYYY-MM-DD or an ISO timestamp with a timezone.' }, origin);
  }
  if (from.value && to.value && from.value > to.value) {
    return json(400, { error: 'from must not be after to.' }, origin);
  }
  const zone = (url.searchParams.get('zone') || '').trim().slice(0, 120);
  const where = ['farm = ?', 'voided_at IS NULL'];
  const binds = [farm];
  if (from.value) {
    where.push('started_at >= ?');
    binds.push(from.value);
  }
  if (to.value) {
    where.push('started_at <= ?');
    binds.push(to.value);
  }
  if (zone) {
    where.push('(zone = ? OR zone_id = ?)');
    binds.push(zone, zone);
  }
  binds.push(HISTORY.maxRows + 1);
  const sql =
    'SELECT id, source, month, started_at, seconds, planned_seconds, by, confirmed, ' +
    'controller_id, controller_name, station, relay_id, zone, zone_name, zone_id, ' +
    'beds_json, flow_json, feed_json ' +
    'FROM waterings WHERE ' + where.join(' AND ') +
    ' ORDER BY started_at ASC, id ASC LIMIT ?';
  let got;
  try {
    got = await historyWait(() => env.HISTORY.prepare(sql).bind(...binds).all(), HISTORY.readTimeout);
  } catch (_) {
    return json(502, { error: 'The watering history database could not be read. Try again shortly.' }, origin);
  }
  if (!got || got.success === false || !Array.isArray(got.results)) {
    return json(502, { error: 'The watering history database could not be read. Try again shortly.' }, origin);
  }
  const truncated = got.results.length > HISTORY.maxRows;
  const rows = (truncated ? got.results.slice(0, HISTORY.maxRows) : got.results).map(historyView);
  return json(200, { waterings: rows, truncated }, origin);
}
async function history(request, env, bucket, origin, path, url, farm, now) {
  if (farm === null) {
    return json(404, { error: 'Nothing is served at that address.' }, origin);
  }
  const method = request.method;
  if (path === '/history/waterings' && method === 'GET') {
    return historyList(env, farm, origin, url);
  }
  if (path === '/history/backfill' && method === 'POST') {
    return historyBackfill(env, farm, bucket, origin, now);
  }
  return json(404, { error: 'Nothing is served at that address.' }, origin);
}

// ── greenhouse controllers (the Houses Worker, over a service binding) ──
// What the Houses Worker last read is passed on as it gives it. Nothing is asked of a controller, kept in the bucket or written
// anywhere by a read here, and no route here changes a setting: the entrypoint this Worker is bound to has no way to.
const HOUSE_READS = { '/houses/status': 'status', '/houses/now': 'houses', '/houses/hours': 'hours', '/houses/night': 'night', '/houses/weather': 'weather' };
const HOUSES_TIMEOUT = 10000;
async function houses(env, origin, path, url) {
  const what = Object.hasOwn(HOUSE_READS, path) ? HOUSE_READS[path] : null;
  if (!what) return json(404, { error: 'Nothing is served at that address.' }, origin);
  if (!env.HOUSES) {
    if (what === 'status') return json(200, { configured: false }, origin);
    return json(503, { error: 'The greenhouse service is not joined to this one (the service binding HOUSES).' }, origin);
  }
  const ask = {};
  for (const name of ['house', 'date']) {
    const value = url.searchParams.get(name);
    if (value) ask[name] = value;
  }
  let timer = null, answer = null;
  try {
    const late = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('late')), HOUSES_TIMEOUT); });
    answer = await Promise.race([env.HOUSES.read(what, ask), late]);
  } catch (_) {
    answer = null;   // why is not passed on: an error of another service can carry more than the page should see
  } finally {
    clearTimeout(timer);
  }
  if (!answer || typeof answer !== 'object') return json(502, { error: 'The greenhouse service did not answer. Try again shortly.' }, origin);
  if (answer.ok !== true) return json(answer.status === 400 ? 400 : 502, { error: answer.status === 400 ? String(answer.error) : 'The greenhouse service could not give that.' }, origin);
  // with no forecast stored, the weather comes as { error } and the weather service's own words: that is no reading
  if (!answer.data || typeof answer.data !== 'object' || answer.data.error) return json(502, { error: 'The greenhouse service had nothing to give.' }, origin);
  return json(200, what === 'status' ? { ...answer.data, configured: true } : answer.data, origin);
}

async function route(request, env, bucket, origin, url, path, now) {
  const method = request.method;
  // the greenhouses are the owner's too: a friend's farm at /f/<slug> never reaches them
  if (path.startsWith('/houses/')) {
    if (method !== 'GET' || url.pathname.startsWith('/f/')) return json(404, { error: 'Nothing is served at that address.' }, origin);
    return houses(env, origin, path, url);
  }
  // the irrigation controllers are the owner's (his Hydrawise key, his bucket's hw/ records): a friend's farm at /f/<slug> never reaches them
  if (path.startsWith('/hw/')) return url.pathname.startsWith('/f/') ? json(404, { error: 'Nothing is served at that address.' }, origin) : irrigation(request, env, origin, path, url, now);
  // watering history in D1: each farm reads and backfills only its own prefix
  if (path.startsWith('/history/')) {
    return history(request, env, bucket, origin, path, url, historyFarm(url.pathname), now);
  }
  if (path === '/fetch' && method === 'GET') return supplierPage(env, origin, url);
  if (path === '/state' && method === 'GET') {
    const [plan, map, thumbs] = await Promise.all([bucket.head('plan'), bucket.head('file/map'), bucket.head('file/thumbs')]);
    return json(200, { v: VERSION, plan: stamp(plan), files: { map: map ? { etag: map.etag, size: map.size } : null, thumbs: thumbs ? { etag: thumbs.etag, size: thumbs.size } : null }, now: new Date(now * 1000).toISOString() }, origin);
  }
  if (path === '/plan' && method === 'GET') { const obj = await bucket.get('plan'); return obj ? send(obj, origin) : json(404, { error: 'No plan is stored here yet.' }, origin); }
  if (path === '/plan' && method === 'PUT') return putPlan(request, bucket, origin, now);
  let m = /^\/file\/([a-z]+)$/.exec(path);
  if (m && FILES[m[1]]) {
    if (method === 'GET') { const obj = await bucket.get('file/' + m[1]); return obj ? send(obj, origin, { 'x-lrf-type': (obj.customMetadata && obj.customMetadata.type) || '' }) : json(404, { error: 'Not stored here.' }, origin); }
    if (method === 'PUT') {
      const bytes = await body(request, LIMITS.file), type = String(request.headers.get('x-lrf-type') || '').slice(0, 60);
      if (!bytes) return json(413, { error: 'The file is empty or larger than this service stores.' }, origin);
      const put = await bucket.put('file/' + m[1], bytes, { customMetadata: { type }, httpMetadata: { contentType: 'application/octet-stream' } });
      return json(200, { ok: true, etag: put.etag }, origin);
    }
  }
  if (path === '/snaps' && method === 'GET') {
    const [snaps, days] = await Promise.all([listAll(bucket, 'snap/'), listAll(bucket, 'day/')]);
    const row = (o, kind) => ({ id: o.key.slice(o.key.indexOf('/') + 1), kind, size: o.size, uploaded: o.uploaded instanceof Date ? o.uploaded.toISOString() : null, meta: metaOf(o) });
    return json(200, { snaps: [...snaps.map(o => row(o, 'snap')), ...days.map(o => row(o, 'day'))] }, origin);
  }
  m = /^\/(snap|day)\/([A-Za-z0-9-]{4,64})$/.exec(path);
  if (m) {
    const key = `${m[1]}/${m[2]}`;
    if (method === 'GET') { const obj = await bucket.get(key); return obj ? send(obj, origin) : json(404, { error: 'That snapshot is not stored here.' }, origin); }
    if (method === 'DELETE') { await bucket.delete(key); return json(200, { ok: true }, origin); }
    if (method === 'PUT' && m[1] === 'snap' && !m[2].startsWith('auto-') && !m[2].startsWith('merge-')) {
      const meta = readMeta(request), bytes = await body(request, LIMITS.plan);
      if (!meta || !meta.name) return json(400, { error: 'A snapshot needs a name.' }, origin);
      if (!bytes) return json(413, { error: 'The snapshot is empty or larger than this service stores.' }, origin);
      if (!(await bucket.head(key)) && (await listAll(bucket, 'snap/')).length >= LIMITS.snaps) return json(409, { error: `This service keeps ${LIMITS.snaps} snapshots. Delete some first.` }, origin);
      await bucket.put(key, bytes, { customMetadata: { m: JSON.stringify({ ...meta, at: new Date(now * 1000).toISOString() }) }, httpMetadata: { contentType: 'application/octet-stream' } });
      return json(200, { ok: true }, origin);
    }
  }
  return json(404, { error: 'Nothing is served at that address.' }, origin);
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('origin') || '', url = new URL(request.url), now = Math.floor(Date.now() / 1000);
    const ready = !!(env && env.PLAN && typeof env.PLAN.get === 'function'), keyed = !!(env && typeof env.SYNC_KEY === 'string' && env.SYNC_KEY.length);
    const farms = parseFarms(env);
    try {
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
      if (url.pathname === '/' && request.method === 'GET') return new Response(`Little River plan sync is running (version ${VERSION}).\nBucket bound as PLAN: ${ready ? 'yes' : 'NO'}\nPassphrase set as SYNC_KEY: ${keyed ? 'yes' : 'NO'}\nExtra farms set in SYNC_FARMS: ${farms.invalid ? `${farms.count} (check SYNC_FARMS JSON)` : farms.count}\nHydrawise key set as HYDRAWISE_KEY: ${env && typeof env.HYDRAWISE_KEY === 'string' && env.HYDRAWISE_KEY ? 'yes' : 'no (irrigation controllers are off)'}\nHistory database bound as HISTORY: ${hasHistory(env) ? 'yes' : 'no (watering history is off)'}\nGreenhouse service bound as HOUSES: ${env && env.HOUSES ? 'yes' : 'no (greenhouse readings are off)'}\n`, { headers: { 'content-type': 'text/plain; charset=utf-8', ...cors(origin) } });
      if (!allowedOrigin(origin)) return json(403, { error: 'This service answers the planner only.' }, origin);
      if (!ready) return json(503, { error: 'No bucket is bound to this Worker under the name PLAN.' }, origin);
      const scope = resolveScope(url.pathname, env, farms);
      if (scope.error) return json(scope.error, { error: scope.message }, origin);
      if (!scope.key && !scope.unset) return json(503, { error: 'No passphrase is set on this Worker (the secret SYNC_KEY).' }, origin);
      const prefix = scope.unset ? await unsetPrefix(env, scope.slug) : scope.prefix;
      const bucket = scopeBucket(env.PLAN, prefix);
      if (scope.path === '/login') {
        if (request.method !== 'POST') return json(405, { error: 'Use POST.' }, origin);
        let given = null;
        try { const sent = await request.json(); given = sent && typeof sent.key === 'string' ? sent.key : null; } catch (_) { given = null; }
        if (given == null || given.length > 400) return json(400, { error: 'Send the passphrase.' }, origin);
        const turn = await claim(bucket, now);
        if (!turn.go) return json(429, { error: 'locked', until: new Date(turn.until * 1000).toISOString(), wait: Math.max(1, turn.until - now) }, origin, { 'retry-after': String(Math.max(1, turn.until - now)) });
        const right = await same(given, scope.key);
        if (scope.unset || !right) return json(401, { error: 'wrong', left: turn.left }, origin);
        await bucket.put(GUARD.key, JSON.stringify(freshGuard()), { httpMetadata: { contentType: 'application/json' } });
        return json(200, await newToken(scope, now), origin);
      }
      // the seed library's reader sends its token the way it sends a key to a fetch service of its own
      const viaKey = scope.path === '/fetch' && !request.headers.get('authorization') ? request.headers.get('x-lrf-key') : null;
      const left = await tokenLeft(scope, viaKey ? 'Bearer ' + viaKey : request.headers.get('authorization'), now);
      if (!left) return json(401, { error: 'signin' }, origin);
      const response = await route(request, env, bucket, origin, url, scope.path, now);
      // a device in regular use never has to type the passphrase again: its token is renewed as it goes
      if (response.ok && left < TOKEN.life - TOKEN.renew) response.headers.set('x-lrf-token', (await newToken(scope, now)).token);
      return response;
    } catch (error) {
      return json(500, { error: 'The sync service failed: ' + String((error && error.message) || error).slice(0, 200) }, origin);
    }
  },
  /** A Cron Trigger of one minute: read the controllers so that the runs they make by their own schedule are seen and kept. */
  async scheduled(event, env) {
    if (!env || !env.PLAN || typeof env.HYDRAWISE_KEY !== 'string' || !env.HYDRAWISE_KEY) return;
    const now = Math.floor(Date.now() / 1000);
    try {
      await hwRefresh(env, now);
    } catch (_) {
      /* the next minute reads again; nothing of the account is logged */
    }
    try {
      await historyCatchUp(env, '', env.PLAN, now);
    } catch (_) {
      /* a failing database never touches the clocks or the monthly files */
    }
  }
};

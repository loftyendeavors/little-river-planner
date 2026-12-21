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
 * Optional: CHEF_ORIGIN is the deployed chef page's HTTPS origin, with no path or token.
 * Only the signed-in planner receives this setting. Leave it unset to hide link creation.
 *
 * What it answers (the chef reader uses its own link, other private routes need a token from /login):
 *   GET    /chef/s/<link>    the single published restaurant sheet
 *   GET    /chef/requests   latest chef plans for the signed-in farm
 *   POST   /chef/s/<link>/batches   replace one request, add a note or keep the interview's answers, via the chef Worker binding
 *   GET    /chef/links      this farm's links
 *   PUT or DELETE /chef/links/<link>   publish from a saved plan or withdraw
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
 *   GET    /houses/status    the greenhouse controllers' service: when it last read, its errors, whether it may send changes
 *   GET    /houses/now       each house as last read; /houses/weather  the farm's forecast
 *   GET    /houses/hours?house=…&date=…   one house's day by the hour; /houses/night?house=…&date=…  its night
 *   GET    /houses/history?house=…&date=… one archived farm day through the owner-only read binding
 *   GET    /houses/settings?house=…   what a house's controller is set to now, and which of it may be changed from the planner
 *   POST   /houses/propose   { house, changes, reason, shut?, open? }: the greenhouse service writes the change out in words; nothing is sent
 *   POST   /houses/approve   { id, confirm }: send exactly that; or lock a house ("hold"), or allow changes again ("clear")
 *
 * The /hw routes need a secret named HYDRAWISE_KEY (the key from Hydrawise, Account details). Without it they answer
 * { configured: false } and nothing else changes. A Cron Trigger of one minute lets the service see the runs the controllers
 * make by their own schedule; without one it knows only the runs the planner started. The key never leaves this Worker.
 *
 * The /houses routes need a service binding named HOUSES to the Worker that reads the greenhouse controllers, at its
 * entrypoint PlannerReads. That entrypoint only reads, has no public address and needs no key, so this Worker holds none.
 * Without the binding /houses/status answers { configured: false } and nothing else changes.
 * The last three need a second one, HOUSES_SEND, at its entrypoint PlannerChanges. Whether a change may be sent, and every limit on
 * it, is decided there, not here; until it is switched on there /houses/status says changes: false and the planner shows no button.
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
  for (const [month, runs] of months) {
    let put = null;
    for (let turn = 0; turn < 8 && !put; turn++) {
      const obj = await bucket.get(HW.log + month);
      let kept = [];
      try { kept = obj ? JSON.parse(await obj.text()).runs : []; } catch (_) { kept = []; }
      if (!Array.isArray(kept)) kept = [];
      const known = new Set(kept.map(r => r.id)), fresh = runs.filter(r => !known.has(r.id));
      if (!fresh.length) { put = true; break; }
      put = await putIf(bucket, HW.log + month, JSON.stringify({ runs: [...kept, ...fresh].slice(-HW.perMonth) }), obj ? obj.etag : null, { httpMetadata: { contentType: 'application/json' } });
    }
    if (!put) throw hwProblem(503, 'The controllers’ record is busy. Try again shortly.');
  }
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
    if (done.length) await hwKeep(bucket, done);   // before the record: a run closed is in its month before the record forgets it was open
    return true;
  });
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
    if (done.length) await hwKeep(env.PLAN, done);
  }); } catch (_) { late = true; }   // whatever went wrong with the record, a busy turn or the bucket itself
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

// ── greenhouse controllers (the Houses Worker, over a service binding) ──
// What the Houses Worker last read is passed on as it gives it. Nothing is asked of a controller, kept in the bucket or written
// anywhere by a read here: the entrypoint HOUSES has no way to. A change goes to the other one, HOUSES_SEND, which checks it.
const HOUSE_READS = { '/houses/status': 'status', '/houses/now': 'houses', '/houses/hours': 'hours', '/houses/night': 'night', '/houses/weather': 'weather', '/houses/history': 'history' };
const HOUSES_TIMEOUT = 10000;
const HOUSE_CHANGES = { '/houses/settings': { method: 'GET', call: 'settings', wait: 15000 }, '/houses/propose': { method: 'POST', call: 'propose', wait: 25000 }, '/houses/approve': { method: 'POST', call: 'approve', wait: 100000 } };
const HOUSE_ASK = 8 * 1024;   // bytes: the longest change is well under 2 KB
/** Asks the greenhouse service one thing, and gives up after `wait` ms: its answer, or null when there was none. */
async function askHouses(going, wait) {
  let timer = null;
  try {
    const late = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('late')), wait); });
    return await Promise.race([going, late]);
  } catch (_) {
    return null;   // why is not passed on: an error of another service can carry more than the page should see
  } finally {
    clearTimeout(timer);
  }
}
/** A house's settings as they stand, a change written out, or a change sent. `seen` (`ctx.waitUntil`) keeps this Worker alive for at most 30 seconds after the page closes, not the full 100 seconds `/houses/approve` allows: past 30 seconds the call into the greenhouse service is cancelled unless that service finishes it on its own (a Queue, a Workflow or an alarm), so the page asks to stay open while a send runs. */
async function houseChange(request, env, origin, path, url, seen) {
  const { call, wait } = HOUSE_CHANGES[path];
  if (!env.HOUSES_SEND) return json(409, { error: 'Changes from the planner are not joined to the greenhouse service yet.' }, origin);
  let ask = { house: url.searchParams.get('house') || '' };
  if (request.method === 'POST') {
    const bytes = await body(request, HOUSE_ASK);
    try { ask = JSON.parse(new TextDecoder().decode(bytes)); } catch (_) { ask = null; }
    if (!ask || typeof ask !== 'object' || Array.isArray(ask)) return json(400, { error: 'That change could not be read.' }, origin);
  }
  const going = Promise.resolve().then(() => env.HOUSES_SEND[call](ask));
  if (seen && call === 'approve') seen(going.catch(() => null));
  const answer = await askHouses(going, wait);
  // with no answer to a send nobody here knows whether it went: the page says so and points to the controller
  if (!answer || typeof answer !== 'object') return json(502, { error: 'The greenhouse service did not answer.' }, origin);
  if (answer.data && typeof answer.data === 'object' && (answer.ok === true || (call === 'approve' && answer.data.part === true))) return json(200, answer.data, origin);
  const refused = answer.status === 400 || answer.status === 409;
  return json(refused ? answer.status : 502, { error: refused ? String(answer.error).slice(0, 600) : 'The greenhouse service could not do that.' }, origin);
}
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
  if (what === 'history' && (url.searchParams.getAll('house').length !== 1 || url.searchParams.getAll('date').length !== 1 ||
      !['a', 'b', 'glass'].includes(ask.house) || !/^\d{4}-\d\d-\d\d$/.test(ask.date) ||
      !Number.isFinite(Date.parse(ask.date)) || new Date(ask.date).toISOString().slice(0, 10) !== ask.date)) {
    return json(400, { error: 'Choose one house and one farm date.' }, origin);
  }
  const answer = await askHouses(Promise.resolve().then(() => env.HOUSES.read(what, ask)), HOUSES_TIMEOUT);
  if (what === 'history') {
    const d = answer?.data;
    if (answer?.ok !== true || d?.house !== ask.house || d.date !== ask.date || !Array.isArray(d.samples) || !Array.isArray(d.reference)) {
      return json(502, { error: 'History is unavailable for this house and day.' }, origin);
    }
    return json(200, { house: ask.house, date: ask.date, samples: d.samples, reference: d.reference }, origin);
  }
  if (!answer || typeof answer !== 'object') return json(502, { error: 'The greenhouse service did not answer. Try again shortly.' }, origin);
  if (answer.ok !== true) return json(answer.status === 400 ? 400 : 502, { error: answer.status === 400 ? String(answer.error) : 'The greenhouse service could not give that.' }, origin);
  // with no forecast stored, the weather comes as { error } and the weather service's own words: that is no reading
  if (!answer.data || typeof answer.data !== 'object' || answer.data.error) return json(502, { error: 'The greenhouse service had nothing to give.' }, origin);
  // the buttons are offered only where a change has somewhere to go and the greenhouse service says it takes them
  return json(200, what === 'status' ? { ...answer.data, configured: true, changes: !!env.HOUSES_SEND && answer.data.changes === true } : answer.data, origin);
}

// Read-only chef links. Public reads are confined to a single scoped sheet.
// Only a signed-in planner can publish, enumerate its own links or withdraw one.
const chefKey = /^[A-Za-z0-9_-]{43}$/;
const chefPath = /^\/chef\/s\/([A-Za-z0-9_-]{43})$/;
const chefPrefix = 'chef/links/';
const chefGone = origin => json(410, { withdrawn: true }, origin);
const chefUnknown = origin => json(404, { error: 'Nothing is served at that address.' }, origin);
// The two production Workers share an account. Resolve the sibling only on
// the standard sync hostname. Custom domains require an explicit setting.
function chefPage(url, env) {
  if (env.CHEF_ORIGIN !== undefined) return chefOrigin(env.CHEF_ORIGIN);
  const match = /^lrf-plan-sync\.([a-z0-9-]+)\.workers\.dev$/.exec(url.hostname);
  if (url.protocol === 'https:' && match) return 'https://lrf-chef-link.' + match[1] + '.workers.dev';
}
function chefOrigin(value) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && (value === url.origin || value === url.origin + '/') ? url.origin : undefined;
  } catch (_) {
    return undefined;
  }
}
const chefFile = token => chefPrefix + token + '.json';

// This Worker is deployed as one unbundled file. Rebuild every level of the
// outgoing sheet here as well as in the planner. No passthrough or plan keys.
function chefFood(s) {
  const requireField = truth => {
    if (!truth) throw new Error('Invalid restaurant sheet');
  };
  const label = (v, len = 60) => {
    requireField(typeof v === 'string' && v.trim() && v.length <= len);
    return v.trim();
  };
  const id = value => {
    requireField(typeof value === 'string' && /^[a-zA-Z0-9_-]{1,60}$/.test(value));
    return value;
  };
  const price = n => {
    requireField(Number.isFinite(n) && n > 0);
    return n;
  };
  const checkDate = d => {
    requireField(typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && new Date(d).toISOString().startsWith(d));
    return d;
  };
  requireField(s.v === 1 && !s.sample && Array.isArray(s.mondays) && s.mondays.length >= 1 && s.mondays.length <= 54);
  const mondays = s.mondays.map(checkDate);
  requireField(new Date(mondays[0]).getUTCDay() === 1 && mondays.every((d, i) => Date.parse(d) === Date.parse(mondays[0]) + i * 604800000));
  const unique = list => {
    requireField(new Set(list.map(item => item.id)).size === list.length);
    return list;
  };
  const line = item => {
    requireField(Array.isArray(item.weekly) && item.weekly.length === mondays.length);
    requireField(item.weekly.every(q => Number.isFinite(q) && q >= 0));
    return { id: id(item.id), name: label(item.name, 40), price: price(item.price),
      photo: item.photo ? id(item.photo) : '', weekly: item.weekly };
  };
  const crops = s.crops.map(c => {
    requireField(c.kind === 'flower' ? ['stem','each','bunch'].includes(c.unit) :
      c.kind === 'veg' && ['lb','each','head','bunch','pint','oz'].includes(c.unit));
    const out = { ...line(c), kind: c.kind, unit: c.unit, min: price(c.min) };
    out.varieties = unique((c.varieties || []).map(v => {
      requireField(Array.isArray(v.weeks) && v.weeks.length && v.weeks.every((w,i) =>
        Number.isInteger(w) && w >= 0 && w < mondays.length && c.weekly[w] > 0 && (!i || w > v.weeks[i-1])));
      return { id: id(v.id), name: label(v.name, 40), photo: v.photo ? id(v.photo) : '', weeks: v.weeks };
    }));
    return out;
  });
  const mixes = s.trays ? s.trays.mixes.map(line) : [];
  unique([...crops, ...mixes]);
  requireField(mixes.every(m => m.weekly.every(Number.isInteger)));
  const sheet = { v: 1, updated: checkDate(s.updated), farm: { name: label(s.farm.name) },
    restaurant: { id: id(s.restaurant.id), name: label(s.restaurant.name) }, mondays, crops, kinds: ['veg','micro'] };
  if (mixes.length) sheet.trays = { mixes };
  if (crops.some(c => c.kind === 'flower')) sheet.kinds.push('flower');
  // No prices, stock, customer settings or private variety records on a planning page.
  if (s.planning) {
    const { mode, catalog } = s.planning;
    requireField(!crops.length && !mixes.length && ['planned', 'library'].includes(mode));
    requireField(Array.isArray(catalog) && catalog.length <= 1500);
    sheet.planning = { mode, catalog: catalog.map(c => {
      requireField(['veg', 'flower', 'micro'].includes(c.kind) && Array.isArray(c.varieties));
      requireField(mode === 'library' || c.scheduled === true);
      return { name: label(c.name, 100), kind: c.kind, scheduled: c.scheduled === true,
        photo: c.photo ? id(c.photo) : '', varieties: c.varieties.map(v => label(v, 120)) };
    }) };
  }
  return sheet;
}

// Each restaurant has one current request for its season. Use the very same
// conditional object as publication and revocation. No separate order ledger.
function chefItems(sheet, input) {
  const require = ok => { if (!ok) throw new Error('Invalid request'); };
  require(Array.isArray(input) && input.length <= 512);
  const products = new Map([...sheet.crops, ...(sheet.trays?.mixes || [])].map(r => [r.id, r]));
  const seen = new Set(), totals = new Map();
  let count = 0;
  return input.map(item => {
    if (item.kind === 'suggest') {
      require(typeof item.text === 'string' && item.text.trim() && item.text.length <= 280);
      return { kind: 'suggest', text: item.text.trim() };
    }
    const { kind, row, variant, unit, dates, amount } = item;
    const r = products.get(row);
    require(r && (kind === 'amount' || kind === 'more') && unit === (r.unit || 'tray'));
    require(typeof variant === 'string' && Array.isArray(dates) && dates.length && dates.length <= sheet.mondays.length);
    require(Number.isFinite(amount) && amount >= 0 && amount <= 1000000);
    const step = unit === 'lb' && amount < 10 ? 0.5 : 1;
    require(Number.isInteger(amount / step) && (!amount || amount >= (r.min || 1)));
    const varieties = r.varieties || [];
    const named = varieties.find(v => v.id === variant);
    for (const date of dates) {
      const i = sheet.mondays.indexOf(date);
      require(++count <= 4096 && i >= 0 && r.weekly[i] > 0);
      require(!variant || (variant === '@mix' ? varieties.filter(v => v.weeks.includes(i)).length >= 2 : named?.weeks.includes(i)));
      const key = row + '/' + date;
      const line = key + '/' + variant + '/' + kind;
      require(!seen.has(line));
      seen.add(line);
      if (kind === 'amount') {
        const total = (totals.get(key) || 0) + amount;
        require(total <= r.weekly[i]);
        totals.set(key, total);
      }
    }
    return { kind, row, variant, unit, dates, amount, name: r.name,
      variantName: variant === '@mix' ? 'Mix' : named?.name || '' };
  });
}

// Both sides append to the same link under an exact revision. A note never
// replaces a live plan. The route, never the sender, determines the author.
async function appendChefNote(bucket, key, record, raw, input, side, origin) {
  const reply = (status, data) => json(status, data, origin);
  const text = typeof input.note === 'string' && input.note.trim();
  const id = input.id;
  if (!text || text.length > 1500 || typeof id !== 'string' || !/^[a-f0-9-]{36}$/i.test(id)) return reply(400, { error: 'Check the note.' });
  const previous = raw._notes || [];
  const prior = previous.find(n => n.id === id);
  if (prior && prior.side === side && prior.text === text) return reply(200, { notes: previous, version: record.etag });
  if (prior || input.version !== record.etag) return reply(412, { changed: true });
  const at = new Date().toISOString();
  if (previous.filter(n => n.side === side && n.at.slice(0, 10) === at.slice(0, 10)).length >= 50) return reply(429, { error: 'Try tomorrow.' });
  if (previous.length >= 500) return reply(413, { error: 'Conversation full.' });
  const notes = [...previous, { side, id, text, at, planning: !!raw.planning && side === 'chef' }];
  const updated = await bucket.put(key, JSON.stringify({ ...raw, _notes: notes }), {
    onlyIf: { etagMatches: record.etag }, customMetadata: record.customMetadata, httpMetadata: { contentType: 'application/json' }
  });
  return updated ? reply(200, { notes, version: updated.etag }) : reply(412, { changed: true });
}

// The interview: Yes, Maybe or No to a crop and the varieties a chef hearted. A preference, never an amount, so it
// stays apart from the plan a chef sends. Names are read from the published sheet and kept as they were when answered.
function chefChoices(sheet, input) {
  const object = v => !!v && typeof v === 'object' && !Array.isArray(v);
  if (!object(input) || !object(input.picks) || !object(input.hearts)) throw new Error('Invalid choices');
  const items = [];
  for (const r of [...sheet.crops, ...(sheet.trays?.mixes || [])]) {
    const answer = Object.hasOwn(input.picks, r.id) ? input.picks[r.id] : '';
    const hearts = Object.hasOwn(input.hearts, r.id) ? input.hearts[r.id] : [];
    if (!['', 'yes', 'maybe', 'no'].includes(answer) || !Array.isArray(hearts)) throw new Error('Invalid choices');
    const varieties = (r.varieties || []).filter(v => hearts.includes(v.id)).map(v => ({ id: v.id, name: v.name }));
    if (answer || varieties.length) items.push({ row: r.id, name: r.name, answer, varieties });
  }
  return items;
}
// The latest answers replace the kitchen's earlier ones, on the same exact revision as a note or a sent plan.
async function saveChefChoices(bucket, key, record, raw, sheet, input) {
  const reply = (status, data) => json(status, data, null);
  if (sheet.planning) return reply(409, { changed: true });
  let items;
  try {
    items = chefChoices(sheet, input.choices);
  } catch (_) {
    return reply(400, { error: 'Check the crop choices.' });
  }
  const previous = raw._choices;
  // A crop off the sheet for now cannot be answered, so its last answer stays.
  const listed = new Set([...sheet.crops, ...(sheet.trays?.mixes || [])].map(r => r.id));
  items.push(...(previous?.items || []).filter(x => !listed.has(x.row)));
  if (JSON.stringify(items) === JSON.stringify(previous?.items || [])) return reply(200, { saved: true, version: record.etag });
  if (input.version !== record.etag) return reply(412, { changed: true });
  const at = new Date().toISOString(), day = at.slice(0, 10);
  const count = (previous?.day === day ? previous.count : 0) + 1;
  if (count > 100) return reply(429, { error: 'Try tomorrow.' });
  const updated = await bucket.put(key, JSON.stringify({ ...raw, _choices: { at, items, day, count } }), {
    onlyIf: { etagMatches: record.etag }, customMetadata: record.customMetadata, httpMetadata: { contentType: 'application/json' }
  });
  return updated ? reply(200, { saved: true, version: updated.etag }) : reply(412, { changed: true });
}

function chefSetup(value, sheet) {
  if (value == null && !sheet.planning) return null;
  if (!value || value.mode !== (sheet.planning?.mode || 'live') || !Array.isArray(value.kinds) ||
      !value.kinds.length || !value.kinds.every(k => ['veg', 'flower', 'micro'].includes(k)) ||
      !Array.isArray(value.hidden) || !value.hidden.every(k => typeof k === 'string' && /^[a-zA-Z0-9_-]{1,60}$/.test(k))) throw Error();
  const kinds = [...new Set(value.kinds)];
  if (sheet.planning?.catalog.some(c => !kinds.includes(c.kind)) ||
      sheet.crops.some(c => !kinds.includes(c.kind)) || (sheet.trays && !kinds.includes('micro'))) throw Error();
  return { mode: value.mode, kinds, hidden: [...new Set(value.hidden)] };
}

async function chefSubmit(request, bucket, token) {
  const reply = (status, data) => json(status, data, null);
  try {
    const key = chefFile(token);
    const record = await bucket.get(key);
    if (!record) return chefUnknown(null);
    const meta = record.customMetadata;
    if (meta?.withdrawn || meta?.paused) return chefGone(null);
    const bytes = await body(request, 65536);
    if (!bytes) return reply(413, { error: 'Check the plan size.' });
    const raw = await record.json();
    const sheet = chefFood(raw);
    let id, items;
    try {
      const input = JSON.parse(new TextDecoder().decode(bytes));
      if (Object.hasOwn(input, 'note')) return await appendChefNote(bucket, key, record, raw, input, 'chef', null);
      if (Object.hasOwn(input, 'choices')) return await saveChefChoices(bucket, key, record, raw, sheet, input);
      if (sheet.planning) return reply(409, { changed: true });
      id = input.id;
      if (typeof id !== 'string' || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id)) throw Error();
      if (raw._batch?.id !== id && input.version !== record.etag) return reply(412, { changed: true });
      items = chefItems(sheet, input.items);
    } catch (_) {
      return reply(400, { error: 'Check the amounts and dates.' });
    }
    if (raw._batch?.id === id) {
      if (JSON.stringify(items) !== JSON.stringify(raw._batch.items)) return reply(409, { changed: true });
      return reply(200, { batch: raw._batch, version: record.etag });
    }
    const at = new Date().toISOString(), day = at.slice(0, 10);
    const count = (raw._rate?.day === day ? raw._rate.count : 0) + 1;
    if (count > 30) return reply(429, { error: 'Try tomorrow.' });
    const batch = { id, at, items };
    const updated = await bucket.put(key, JSON.stringify({ ...raw, _batch: batch, _rate: { day, count } }), {
      onlyIf: { etagMatches: record.etag }, customMetadata: meta, httpMetadata: { contentType: 'application/json' }
    });
    return updated ? reply(200, { batch, version: updated.etag }) : reply(412, { changed: true });
  } catch (_) {
    return reply(503, { error: 'Could not confirm the plan.' });
  }
}

async function chefRequests(request, bucket, origin) {
  const base = request.headers.get('x-lrf-base');
  const plan = await bucket.head('plan');
  if (!base || base !== plan?.etag) return json(412, { changed: true }, origin);
  const batches = [], conversations = [], choices = [];
  for (const entry of await listAll(bucket, chefPrefix)) {
    const token = entry.key.slice(chefPrefix.length, -5);
    if (!chefKey.test(token) || entry.key !== chefFile(token) || entry.customMetadata?.withdrawn) continue;
    const record = await bucket.get(entry.key);
    const meta = record?.customMetadata;
    if (!meta?.account || meta.withdrawn || meta.paused) continue;
    const raw = await record.json();
    const { restaurant } = chefFood(raw);
    if (raw._notes?.length) conversations.push({ restaurant, year: meta.year, notes: raw._notes });
    if (raw._choices?.items?.length) choices.push({ restaurant, year: meta.year, at: raw._choices.at, items: raw._choices.items });
    if (!raw._batch?.items?.length || raw.planning) continue;
    batches.push({ restaurant, year: meta.year, current: meta.base === base, batch: raw._batch });
  }
  batches.sort((a, b) => b.batch.at.localeCompare(a.batch.at));
  return json(200, { batches, conversations, choices }, origin);
}


async function chefRead(bucket, token, origin, ordering) {
  try {
    const record = await bucket.get(chefFile(token));
    if (!record) return chefUnknown(origin);
    if (record.customMetadata?.withdrawn) return chefGone(origin);
    if (record.customMetadata?.paused) return json(410, { paused: true }, origin);
    const raw = await record.json();
    return json(200, { sheet: chefFood(raw), ...(ordering && !raw.planning ? {ordersEnabled:true} : {}), version: record.etag, notes: raw._notes || [], batch: raw.planning ? null : raw._batch || null,
      choices: raw.planning ? null : raw._choices?.items || null }, origin);
  } catch (_) {
    return json(503, { error: 'Harvest unavailable.' }, origin);
  }
}

async function chefLinks(request, bucket, origin, path) {
  try {
    const method = request.method;
    if (path === '/chef/links' && method === 'GET') {
      const records = await listAll(bucket, chefPrefix);
      const links = [];
      for (const row of records) {
        const token = row.key.slice(chefPrefix.length, -5);
        const m = row.customMetadata;
        if (chefKey.test(token) && row.key === chefFile(token) && m?.account && !m.withdrawn) {
          const record = await bucket.get(row.key);
          if (!record || record.customMetadata.withdrawn) continue;
          const raw = await record.json();
          const meta = record.customMetadata;
          links.push({ token, account: meta.account, base: meta.base, year: meta.year,
            setup: raw._setup || null, version: record.etag, paused: !!meta.paused });
        }
      }
      return json(200, { links }, origin);
    }
    const token = path.slice('/chef/links/'.length);
    if (!chefKey.test(token) || !['PUT','DELETE'].includes(method)) return chefUnknown(origin);
    const key = chefFile(token);
    const old = await bucket.get(key);
    if (old?.customMetadata?.withdrawn) return chefGone(origin);
    if (method === 'DELETE') {
      if (!old) return chefUnknown(origin);
      // A tombstone also prevents an older device recreating this link.
      await bucket.put(key, '{"withdrawn":true}', { customMetadata: { withdrawn: '1' } });
      return json(200, { withdrawn: true }, origin);
    }
    const bytes = await body(request, 262144);
    if (!bytes) return json(413, { error: 'The sheet is empty or too large.' }, origin);
    let payload, sheet, create, pause, setup;
    const note = () => Object.hasOwn(payload, 'note');
    try {
      payload = JSON.parse(new TextDecoder().decode(bytes));
      pause = payload.pause === true;
      if (!pause && !note()) {
        sheet = chefFood(payload.sheet);
        setup = chefSetup(payload.setup, sheet);
      }
      create = payload.create === true;
    } catch (_) {
      return json(400, { error: 'Check the restaurant sheet.' }, origin);
    }
    const base = request.headers.get('x-lrf-base');
    const plan = await bucket.head('plan');
    if (!base || base !== plan?.etag) return json(412, { error: 'Refresh the saved plan.' }, origin);
    const previous = old && await old.json();
    if (note()) {
      if (!old || old.customMetadata.paused) return chefGone(origin);
      return await appendChefNote(bucket, key, old, previous, payload, 'farm', origin);
    }
    // A previous planner cannot accidentally reopen a filtered or planning-only link.
    if (old && ((previous?._setup || payload.version || setup) && payload.version !== old.etag)) {
      return json(412, { changed: true }, origin);
    }
    const keep = { _batch: previous?._batch, _rate: previous?._rate, _revision: base,
      _notes: previous?._notes, _choices: previous?._choices, _setup: pause ? previous?._setup : setup };
    if (pause) {
      if (!old) return chefUnknown(origin);
      const paused = await bucket.put(key, JSON.stringify(keep), {
        onlyIf: { etagMatches: old.etag },
        customMetadata: { ...old.customMetadata, base, paused: '1' }
      });
      return paused ? json(200, { paused: true }, origin) : json(412, { error: 'The link changed.' }, origin);
    }
    const account = sheet.restaurant.id;
    const year = sheet.mondays[Math.floor(sheet.mondays.length/2)].slice(0, 4);
    if (!old && !create) return chefUnknown(origin);
    if (old && (create || old.customMetadata.account !== account || old.customMetadata.year !== year)) {
      return json(409, { error: 'Use the original restaurant and season.' }, origin);
    }
    if (create) {
      const entries = await listAll(bucket, chefPrefix);
      if (entries.some(r => r.customMetadata?.account === account && r.customMetadata?.year === year)) {
        return json(409, { error: 'Open the current link for this restaurant.' }, origin);
      }
    }
    const put = await bucket.put(key, JSON.stringify({ ...sheet, ...keep }), {
      onlyIf: old ? { etagMatches: old.etag } : new Headers({ 'if-none-match': '*' }),
      customMetadata: { account, year, base },
      httpMetadata: { contentType: 'application/json' }
    });
    if (!put) return json(412, { error: 'The link changed.' }, origin);
    return json(200, { ok: true, version: put.etag }, origin);
  } catch (_) {
    return json(503, { error: 'The restaurant sheet could not be updated.' }, origin);
  }
}

// Orders use the same published restaurant identity as planning, with separate
// storage and commands. Only the owner's service has a QuickBooks company.
async function orderBridge(request, env, bucket, origin, token) {
  const reply = (status,data) => json(status,data,origin,{'cache-control':'no-store'});
  if (!env.ORDERS) return reply(503,{error:'Ordering is not connected.'});
  try {
    const bytes = await body(request,token ? 16384 : 524288);
    if (!bytes) return reply(413,{error:'Check the order size.'});
    const {input,harvest} = JSON.parse(new TextDecoder().decode(bytes));
    if (!input || typeof input.action !== 'string') return reply(400,{error:'Check the order.'});
    const plan = await bucket.head('plan');
    if (!plan || (!token && request.headers.get('x-lrf-base') !== plan.etag)) {
      return reply(412,{error:'Finish syncing and refresh orders.'});
    }
    const group = !token && input.action === 'reserve-group';
    const selections = group ? input.orders : token || ['approve','reserve'].includes(input.action) ? [input] : [];
    if (group && (!Array.isArray(selections) || selections.length < 2 || selections.length > 90)) {
      return reply(400,{error:'Review between 2 and 90 orders together.'});
    }
    // Resolve each current link here. Never forward a client-supplied sheet or a link token.
    const entries = !token && selections.length ? await listAll(bucket,chefPrefix) : [];
    const sheets = [];
    const published = new Map();
    for (const choice of selections) {
      let key;
      if (token) key = chefFile(token);
      else {
        if (!choice?.buyer || typeof choice.year !== 'string') return reply(400,{error:'Choose a current restaurant.'});
        const choices = entries.filter(e => e.customMetadata?.account === choice.buyer &&
          e.customMetadata?.year === choice.year && !e.customMetadata?.paused && !e.customMetadata?.withdrawn);
        if (choices.length !== 1) return reply(412,{error:'Check this restaurant link in Forecast.'});
        key = choices[0].key;
      }
      if (!published.has(key)) {
        const obj = await bucket.get(key);
        if (!obj) return chefUnknown(origin);
        const meta = obj.customMetadata;
        if (meta?.withdrawn || meta?.paused) return chefGone(origin);
        if (meta?.base !== plan.etag) return reply(412,{error:'The harvest changed. Refresh the link in a moment.'});
        const sheet = chefFood(await obj.json());
        if (meta.account !== sheet.restaurant.id) return chefUnknown(origin);
        if (!token && (meta.account !== choice.buyer || meta.year !== choice.year)) {
          return reply(412,{error:'The restaurant link changed. Review the order again.'});
        }
        published.set(key,sheet);
        sheets.push(sheet);
      }
    }
    if (selections.length && (await bucket.head('plan'))?.etag !== plan.etag) {
      return reply(412,{error:'The harvest changed during review. Refresh orders.'});
    }
    const result = await env.ORDERS.fetch('https://orders/' + (token ? 'kitchen' : 'farm'),{
      method:'POST',body:JSON.stringify({input,sheet:group ? undefined : sheets[0],sheets:group ? sheets : undefined,
        harvest:token ? undefined : harvest})
    });
    return reply(result.status,await result.json());
  } catch {
    return reply(503,{error:'Could not confirm. Refresh orders before trying again.'});
  }
}

// Owner token and planner origin checked before entry. No plan reads, prompt
// storage or tool calls. A model can suggest a page, never an edit or a URL.
async function riverQuestion(request, env, bucket, origin, now) {
  const fail = status => json(status, { error: 'Scout could not answer this request.' }, origin);
  if (!env.RIVER_AI) return fail(503);
  try {
    const bytes = await body(request, 2400);
    const input = bytes && JSON.parse(new TextDecoder('utf-8', { fatal:true }).decode(bytes));
    if (typeof input?.text !== 'string' || !input.text.trim() || input.text.length > 480 ||
        Object.keys(input).length !== 1) return fail(400);

    // Reserve before inference, even if the provider subsequently fails.
    // Only a count lives in R2. Concurrent devices must win their own slot.
    const key = 'river/requests/' + new Date(now * 1000).toISOString().slice(0, 10);
    let reserved = false;
    for (let attempt = 0; !reserved && attempt < 4; attempt++) {
      const prior = await bucket.get(key);
      const count = prior ? await prior.json() : 0;
      if (!Number.isInteger(count) || count < 0) return fail(503);
      if (count >= 20) return fail(429);
      const onlyIf = prior ? { etagMatches:prior.etag } : new Headers({ 'if-none-match':'*' });
      reserved = await bucket.put(key, JSON.stringify(count + 1), { onlyIf });
    }
    if (!reserved) return fail(503);
    const choices = ['recordHarvest','countSeeds','tasks','harvest','stock','forecast','orders','map','nursery','crops','water','climate','other'];
    const schema = { type:'object', additionalProperties:false, required:['topic','answer'],
      properties:{ topic:{ type:'string', enum:choices }, answer:{ type:'string' } } };
    const result = await env.RIVER_AI.run('@cf/openai/gpt-oss-120b', {
      messages:[
        { role:'system', content:'You are Scout, a farm planner guide. Choose the most useful topic. Use recordHarvest only for a completed pick with its amount and countSeeds only for a measured seed balance. Give a brief general growing answer or ask one clarifying question in under 360 characters. You have no farm records or tools. Never claim an action was performed or invent farm facts. Refer equipment, chemical, money and approval requests to the grower for manual review. Plain text only.' },
        { role:'user', content:input.text }
      ], temperature:0.2, reasoning_effort:'low', max_tokens:1200,
      response_format:{ type:'json_schema', json_schema:schema }
    });
    let reply = result?.response ?? result?.choices?.[0]?.message?.content;
    if (typeof reply === 'string') { try { reply = JSON.parse(reply); } catch { return fail(502); } }
    if (!choices.includes(reply?.topic) || typeof reply.answer !== 'string' ||
        !reply.answer.trim() || reply.answer.length > 480 || Object.keys(reply).length !== 2) return fail(502);
    return json(200, { topic:reply.topic, answer:reply.answer }, origin);
  } catch (error) {
    return fail(error instanceof SyntaxError ? 400 : 502);
  }
}

async function route(request, env, bucket, origin, url, path, now, seen) {
  const method = request.method;
  if (path === '/river' && url.pathname === '/river' && method === 'POST' && PLANNERS.includes(origin))
    return riverQuestion(request, env, bucket, origin, now);
  // the greenhouses are the owner's too: a friend's farm at /f/<slug> never reaches them
  if (path.startsWith('/houses/')) {
    const change = Object.hasOwn(HOUSE_CHANGES, path) ? HOUSE_CHANGES[path] : null;
    if (method !== (change ? change.method : 'GET') || url.pathname.startsWith('/f/')) return json(404, { error: 'Nothing is served at that address.' }, origin);
    return change ? houseChange(request, env, origin, path, url, seen) : houses(env, origin, path, url);
  }
  // the irrigation controllers are the owner's (his Hydrawise key, his bucket's hw/ records): a friend's farm at /f/<slug> never reaches them
  if (path.startsWith('/hw/')) return url.pathname.startsWith('/f/') ? json(404, { error: 'Nothing is served at that address.' }, origin) : irrigation(request, env, origin, path, url, now);
  if (path === '/fetch' && method === 'GET') return supplierPage(env, origin, url);
  if (path === '/orders' && method === 'POST' && !url.pathname.startsWith('/f/')) {
    return orderBridge(request,env,bucket,origin,null);
  }
  if (path === '/chef/requests' && method === 'GET') return chefRequests(request, bucket, origin);
  if (path === '/chef/links' || path.startsWith('/chef/links/')) return chefLinks(request, bucket, origin, path);
  if (path === '/state' && method === 'GET') {
    const [plan, map, thumbs] = await Promise.all([bucket.head('plan'), bucket.head('file/map'), bucket.head('file/thumbs')]);
    return json(200, { v: VERSION, chefOrigin: chefPage(url, env),
      ...(env.RIVER_AI && url.pathname === '/state' && PLANNERS.includes(origin) ? { river:true } : {}),
      ...(env.ORDERS && !url.pathname.startsWith('/f/') ? { orders:true } : {}), plan: stamp(plan), files: { map: map ? { etag: map.etag, size: map.size } : null, thumbs: thumbs ? { etag: thumbs.etag, size: thumbs.size } : null }, now: new Date(now * 1000).toISOString() }, origin);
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
  async fetch(request, env, ctx) {
    const origin = request.headers.get('origin') || '', url = new URL(request.url), now = Math.floor(Date.now() / 1000);
    const ready = !!(env && env.PLAN && typeof env.PLAN.get === 'function'), keyed = !!(env && typeof env.SYNC_KEY === 'string' && env.SYNC_KEY.length);
    const farms = parseFarms(env);
    try {
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(origin) });
      if (url.pathname === '/' && request.method === 'GET') return new Response(`Little River plan sync is running (version ${VERSION}).\nBucket bound as PLAN: ${ready ? 'yes' : 'NO'}\nPassphrase set as SYNC_KEY: ${keyed ? 'yes' : 'NO'}\nExtra farms set in SYNC_FARMS: ${farms.invalid ? `${farms.count} (check SYNC_FARMS JSON)` : farms.count}\nHydrawise key set as HYDRAWISE_KEY: ${env && typeof env.HYDRAWISE_KEY === 'string' && env.HYDRAWISE_KEY ? 'yes' : 'no (irrigation controllers are off)'}\nGreenhouse service bound as HOUSES: ${env && env.HOUSES ? 'yes' : 'no (greenhouse readings are off)'}\nGreenhouse changes bound as HOUSES_SEND: ${env && env.HOUSES_SEND ? 'yes' : 'no'}\nScout's AI bound as RIVER_AI: ${env && env.RIVER_AI ? 'yes' : 'no (Scout answers inside the planner only)'}\n`, { headers: { 'content-type': 'text/plain; charset=utf-8', ...cors(origin) } });
      // A mail claim uses a dedicated sender credential, never a chef or planner login.
      if (url.pathname==='/order-mail' && request.method==='POST' && !origin && env.ORDERS) {
        const headers = new Headers();
        for (const name of ['x-order-mail','x-order-inbox','x-order-action','x-order-receipt']) {
          if (request.headers.has(name)) headers.set(name,request.headers.get(name));
        }
        return env.ORDERS.fetch('https://orders/mail',{method:'POST',headers});
      }
      // Other Origin-free requests are limited to the chef binding and exact paths.
      if (request.method === 'POST' && !origin && url.hostname === 'sync') {
        const chef = resolveScope(url.pathname, env, farms);
        const order = url.pathname.match(/^\/chef\/s\/([A-Za-z0-9_-]{43})\/orders$/);
        if (order && ready && keyed) return orderBridge(request,env,env.PLAN,null,order[1]);
        const suffix = '/batches';
        const match = chef.path?.endsWith(suffix) && chef.path.slice(0, -suffix.length).match(chefPath);
        if (!match || !ready || !chef.key || chef.unset) return chefUnknown(origin);
        return chefSubmit(request, scopeBucket(env.PLAN, chef.prefix), match[1]);
      }
      if (request.method === 'GET' && (allowedOrigin(origin) || (!origin && url.hostname === 'sync'))) {
        const chef = resolveScope(url.pathname, env, farms);
        const match = chef.path?.match(chefPath);
        if (match) {
          if (!ready || !chef.key || chef.unset) return chefUnknown(origin);
          return chefRead(scopeBucket(env.PLAN, chef.prefix), match[1], origin, !chef.slug && !!env.ORDERS);
        }
      }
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
      const response = await route(request, env, bucket, origin, url, scope.path, now, ctx && typeof ctx.waitUntil === 'function' ? p => ctx.waitUntil(p) : null);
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
    try { await hwRefresh(env, Math.floor(Date.now() / 1000)); } catch (_) { /* the next minute reads again; nothing of the account is logged */ }
  }
};

/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — cloud sync: one copy of the plan kept off this computer, in the grower's own storage.
 *
 * The plan open in this browser is always the one worked on; nothing here waits for a connection. When there is one:
 *
 *   a change made here is sent a few seconds later, and lands only if the cloud still holds the plan this browser
 *   last saw there. If another device has saved since, nothing is sent and nothing is replaced: the page says so and
 *   asks which plan to keep. That is the whole of it on a device set to "Ask me which plan to keep" (as every device starts).
 *
 *   on a farm that saves itself (`itself`: the service says so at every look, farm by farm) no device asks which plan to keep. A plan
 *   another device has sent is joined with the plan here, as below. Where the two can never be joined (`apart`), the cloud's plan
 *   stands: the plan here is kept as a named version first, the cloud's is opened, and the app says where the other is. Where they
 *   could not be joined this time (the records could not be read, no room to keep the plan here), nothing is replaced and the page
 *   asks. A device that signs in with another plan of its own is asked too: that plan was never the farm's.
 *
 *   on a device set to "Keep both, record by record" (`join`, set on each device), a plan another device has sent is joined
 *   with the plan here instead (js/merge.js, through the app), from the plan the two started from: taken in when the page is
 *   idle, said, and what is new here sent on. Whenever that cannot be done safely, the page asks as above: there is no plan to
 *   compare with, the service is older than version 3, the cloud's plan is of another line (a whole plan was loaded over it on
 *   another device: a backup, a snapshot), or the joined plan fails one of the merge's tests. One order, always: join against
 *   the plan as it stands; keep the plan that was here; save the joined plan in this browser, and stop if that fails; only then
 *   note being in step with the cloud's plan; then send.
 *
 *   a newer plan in the cloud is opened by itself, at whichever look finds it, when nothing has been changed here since the
 *   last sync: a page left open is as good as one just opened. It waits for the page to be idle, the plan here is kept as a
 *   snapshot first, and it takes the place of that very plan only: a change made while the cloud's plan was on its way stops
 *   it, and the next look finds two changed plans. A plan that could not be opened is offered, and not tried again by itself;
 *   one that has waited two minutes for the page to be idle is offered too, and opens at the next look that finds it idle.
 *
 * What this browser remembers (localStorage "lrf-next:sync"): the service's address, a sign-in token (not the
 * passphrase, which is typed once and not kept), the stamp of the cloud plan it is in step with, and a fingerprint of
 * the plan as it stood then, which is how it knows whether anything has been changed here since.
 *
 * A plan that differs from that fingerprint is taken to be "changed here", and is sent. That is only right when the plan
 * the page opened with is the one that was in step, or one made from it. So two more words are kept with each note of
 * being in step: `n`, the count beside the stored plan then, and `stored`, whether that plan was in fact in the browser's
 * storage (it is not when a save was refused or failed). A page that starts from a stored plan whose count is under `n`,
 * or from another plan than the one noted when `stored` is false, has a plan that is behind: it is never sent by itself.
 * The page asks which plan to keep. A note that lacks the two words says nothing: not known is never behind.
 * On a farm that saves itself nobody is asked, and one word more is kept: `made`, the count that stood when the plan sent was taken, or
 * before the plan opened took its place. `n` is asked for later, once the cloud has answered, and a change made meanwhile can be stored
 * under it. So only a stored plan that is behind, under `made` or a lower count, and untouched since the page opened is one the plan sent
 * was made from (`superseded`), and the cloud's opens over it. Any other, or a note without the word, is set aside as below.
 *
 * Three more words are kept for joining. `line`: the plan's line. A send that replaces a whole plan (one loaded over the open
 * one, or "keep this plan" over the cloud's) starts a new line; every other send carries the line on. Two plans are joined only
 * when they are of one line. `sent`: what is on its way to the cloud (when it was saved, its fingerprint, its length, and whether
 * it is stored here), noted before the request: a send whose answer was lost is known again by it at the next look, and is then what
 * this browser is in step with, not a plan from another device. Where that plan was never stored here and the page was closed since, the
 * plan that opens is behind, and the page asks. (On a farm that saves itself the cloud's opens over it, or is joined with it where it
 * holds work of its own: `wentOn`.) And every send says `m`, how much of a plan's book-keeping this planner knows,
 * once a device has been set to join or the cloud's plan carries a number: the service then refuses a planner that knows less.
 *
 * Beside the note, the plan itself is kept as the cloud held it when this browser was last in step (js/kept.js, in the
 * browser's database): the text that was sent, or the text that was opened. It is the plan a join starts from. It is written after the note, and it counts only while its stamp is the note's: a page
 * that ends between the two has a kept plan under an older stamp, which nobody trusts, and fetches the cloud's plan once
 * at its next look to keep it, as a device does that has none. A kept plan that cannot be written stops nothing, and a
 * database that does not answer is waited for once, for a few seconds, and then left alone until the page is opened
 * again: `info().kept` says there is none, and `info().keptNote` why.
 *
 * What the crew sends stands in the service, never in the plan there: a device that is in step, with nothing changed here and the page
 * idle, puts it in the plan open here and sends that. Two devices that do so at once make the same plan of it. So a plan changed by the
 * crew's records alone (`crewKey`) is not one the grower changed: where the cloud's has moved on meanwhile, that one is opened, the
 * records it lacks are put in it at the next look, and nothing is asked. The other way goes a copy of the plan with what the crew may see,
 * made here of the very plan the cloud holds, and sent again whenever that has changed.
 *
 * No page of the app is touched here. The app is reached through `host`:
 *   mode()          'plan' | 'sample' | 'held'      a real plan, the sample, or a stored plan that would not open
 *   key()           a fingerprint of the plan's content        keyBefore()     -> the same as a page of an earlier version works it out
 *   payload()       -> { text, savedAt, key, plantings, waiting, year }
 *   extrasKey()     -> a fingerprint of the photos, at once        extras() -> { map: { bytes, mime } | null, thumbs: text | null }
 *   open(text, { image, thumbs, sentThumbs, sameMap, why, from, may })  -> { key, loads, unsentPhotos } once the plan is open here (sentThumbs: the small photos both held when last in step; sameMap: the farm photo beside the cloud's plan is the very one that is here, so it is not sent along)          photos({ image, thumbs })
 *                   `may`: given when nobody asked for it. Asked in the same turn the plan is swapped: false, and nothing is
 *                   replaced. Nothing is asked of the grower either: what would need an answer is not opened.
 *                   `older`: the plan here is one the plan coming in was made from. It is opened though no version of the older one can be kept.
 *   loads()         how many whole plans have been loaded over the open one       device()   say(message)
 *   opened()        when the plan open here was opened as a whole one, as noted in the plan itself: the same after the page is opened again
 *   stored()        -> { n, ok }: the count beside the stored plan, and whether the plan open here is in the browser's storage;
 *                   null where that is not known. A host without it is one where it is not known.
 *   readOnly()      true in a window that only shows the plan: nothing is written to what this browser remembers
 *   idle()          may another device's plan or changes be taken in now? (nothing dragged or half typed, no window open, no change this last moment)
 *   join(startText, theirsText, { from, first })  -> { ok: true, same, key, taken, report, kept }: the joined plan is open and saved here.
 *                   `first`: this device has not joined by itself before, so its plan is kept as a named version too (`kept`: it was).
 *                   `same`: it is the cloud's plan (nothing of this device's to send); `key`: its fingerprint as it was adopted.
 *                   { ok: false, why } when the plans could not be joined (the page then asks), with `stop: true` when the
 *                   joined plan could not be saved here (nothing else happens), and `apart: true` when trying again can't help.
 *   aside()         keep the plan open here, whole, as a version named for this device -> its name, or null when it could not be kept
 *   asided({ name, from })         say that the cloud's plan is open here, and where this device's own is
 *   taken({ from, savedAt, taken, report, same })   say what was taken in
 *   crew: { upTo(), since(), take(records, seq, from) }   what the crew recorded on their own phones (js/crewtake.js): the number of the last record the plan
 *                   here holds, the number they are asked for from (a lower one after a join), and those since put in it at once; true when that
 *                   changed the plan. Left out: the crew's records are not asked for.
 *         copies()  the plan open here as the crew may see it (js/crew.js): { m, key, texts() -> { jobs, walk } }. `m`: how much a copy leaves out, as a
 *                   number; `key`: what of it does not come from the plan, as last read.
 *         ready()   reads that again; refused where it can't be read, and then nothing is sent.
 *   farmday: { ready(), key(), page() }   the page of jobs for the grower's own iPhone (js/farmday.js), sent as the crew's copy is and only once it is
 *                   turned on: key() says what of it does not come from the plan, page() is its text.
 *   waterings()     the plan's water records, [{ id, month, sum, text }] (js/waterfeed.js, historyRows), kept season after season by a service
 *                   that has a database for them. Left out: none are sent.
 */
(function (root) {
  'use strict';
  const KEY = 'lrf-next:sync';
  const timing = { push: 4000, poll: 300000, near: 60000, focus: 60000, timeout: 45000, retry: 30000, retryMost: 300000, kept: 8000, idle: 1500, offer: 120000 };
  /** How much of a plan's book-keeping this planner knows: 1, lines and joined plans. The service refuses a send from a planner that knows less than the plan stored. */
  const KNOWS = 1;
  /** The most water records, and characters of them, in one send: well under what the service takes at once. */
  const HISTORY = { records: 100, chars: 300000 };

  /** What to do, from what each side holds. base: the cloud stamp this browser is in step with; cloud: the stamp there now. */
  function decide({ base, cloud, dirty, sample, behind, invite }) {
    if (!cloud && invite) return 'nothing';
    if (!cloud) return sample ? 'nothing' : 'push-first';
    if (sample) return 'pull';
    if (!base) return 'ask-first';
    if (cloud === base) return dirty ? (behind ? 'conflict' : 'push') : 'in-step';   // a plan that is behind is not "changed here": it is never sent by itself
    return dirty ? 'conflict' : 'newer';
  }
  /** The service's address as it is used: https, no sign-in part, no trailing slash. '' when it is not one. */
  function address(value) {
    let text = String(value || '').trim(), u;
    if (text && !/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) text = 'https://' + text;
    try { u = new URL(text); } catch (_) { return ''; }
    const local = /^(localhost|127\.0\.0\.1)$/.test(u.hostname);
    if ((u.protocol !== 'https:' && !(local && u.protocol === 'http:')) || u.username || u.password || !u.hostname.includes('.') && !local) return '';
    return u.origin + u.pathname.replace(/\/+$/, '');
  }
  const viaStream = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
  /** Text packed for the trip: a plan is a megabyte of JSON and a tenth of that packed. */
  async function pack(text) {
    const raw = new TextEncoder().encode(text);
    if (typeof CompressionStream !== 'function') return { bytes: raw, enc: 'none' };
    try { return { bytes: await viaStream(raw, new CompressionStream('gzip')), enc: 'gzip' }; } catch (_) { return { bytes: raw, enc: 'none' }; }
  }
  async function unpack(bytes, enc) {
    if (enc === 'gzip') {
      if (typeof DecompressionStream !== 'function') throw problem('server', 'This browser cannot open a packed plan. Use a current Chrome, Edge, Firefox or Safari.');
      bytes = await viaStream(bytes, new DecompressionStream('gzip'));
    }
    return new TextDecoder().decode(bytes);
  }
  const problem = (kind, message, detail) => Object.assign(new Error(message), { kind, detail: detail || null });
  const sha256 = async bytes => { try { return [...new Uint8Array(await root.crypto.subtle.digest('SHA-256', bytes))].map(x => x.toString(16).padStart(2, '0')).join(''); } catch (_) { return null; } };
  const framed = () => { try { return root.self !== root.top; } catch (_) { return true; } };
  /** Can this page sync at all? Only from a web address: the service answers the planner's own site, not a file on disk or another site's frame. */
  const supported = () => typeof root.fetch === 'function' && !!root.location && /^https?:$/.test(root.location.protocol) && !framed() && !(root.claude && typeof root.claude.use === 'function');

  function create(host, env = {}) {
    const store = env.storage || { get: () => { try { return root.localStorage.getItem(KEY); } catch (_) { return null; } }, set: v => { try { if (v == null) root.localStorage.removeItem(KEY); else root.localStorage.setItem(KEY, v); } catch (_) { /* the session still syncs */ } } };
    const doFetch = env.fetch || ((...a) => root.fetch(...a)), later = env.setTimeout || ((fn, ms) => root.setTimeout(fn, ms)), cancel = env.clearTimeout || (id => root.clearTimeout(id));
    const listeners = [];
    let cfg = {};
    try { cfg = JSON.parse(store.get() || '{}') || {}; } catch (_) { cfg = {}; }
    const st = { status: cfg.url && cfg.token ? 'checking' : cfg.url ? 'signin' : 'off', cloud: null, files: null, first: false, error: '', until: null, checkedAt: 0, busy: false, snoozed: null, loads: 0, tries: 0, photoNote: '', refused: null, waitFrom: 0, kept: undefined, keptNote: '', keptTried: null, keptOff: false, joinNote: '', apart: false, crew: null, crewNote: '', crewSendNote: '', history: false, historyNote: '' };
    // the plan as the cloud held it when this browser was last in step (js/kept.js); null where the browser keeps no database
    const kept = env.kept !== undefined ? env.kept : root.LRFKept && root.indexedDB ? root.LRFKept.create('') : null;
    let timer = null, again = null, running = null;
    const quiet = () => { try { return typeof host.readOnly === 'function' && !!host.readOnly(); } catch (_) { return false; } };
    const keep = change => { cfg = { ...cfg, ...change }; for (const k of Object.keys(cfg)) if (cfg[k] == null) delete cfg[k]; if (!quiet()) store.set(Object.keys(cfg).length ? JSON.stringify(cfg) : null); };
    const stored = () => { try { const s = typeof host.stored === 'function' ? host.stored() : null; return s && Number.isInteger(s.n) ? { n: s.n, ok: !!s.ok } : null; } catch (_) { return null; } };
    /**
     * The words kept with a note of being in step. `ok`: the plan that note is of is in the browser's storage. `from`: what was stored as that
     * plan was taken, or before it was opened; null where what was stored then is not all in the cloud's plan.
     */
    const words = (s, ok, from) => ({ ...(s ? { n: s.n, stored: !!ok } : { n: null, stored: null }), ...(itself() ? { made: from ? from.n : null } : {}) });
    // Noted by a page of an earlier version, of the very plan that is open: the same plan, not one changed here.
    try { if (cfg.key != null && host.keyBefore && host.mode() === 'plan' && cfg.key !== host.key() && cfg.key === host.keyBefore()) keep({ key: host.key() }); } catch (_) { /* as noted */ }
    // Worked out once, from the plan the page opened with: is it behind what this browser last noted? It stays so until the grower chooses.
    let noted = false, behind = (() => {
      const s = stored();
      if (!s || !cfg.base || cfg.key == null) return false;
      try { return host.mode() === 'plan' && ((Number.isInteger(cfg.n) && s.n < cfg.n) || (cfg.stored === false && host.key() !== cfg.key)); } catch (_) { return false; }
    })();
    const emit = () => { const now = info(); for (const fn of listeners) { try { fn(now); } catch (_) { /* a listener's fault is not the sync's */ } } };
    /**
     * Since when nothing has been answered, on a farm that saves itself: noted in this browser, so that a day of it is a day though the page was
     * closed. No signal is no failure of the service's: a day in the field is not counted, and the count starts again after it.
     */
    const failing = status => {
      if (!itself()) return;
      const online = !root.navigator || root.navigator.onLine !== false;
      if (status === 'error' || (status === 'waiting' && online)) { if (!cfg.failedAt) keep({ failedAt: new Date().toISOString() }); }
      else if (cfg.failedAt && ['waiting', 'in-step', 'newer', 'joining', 'conflict', 'empty', 'signin'].includes(status)) keep({ failedAt: null });
    };
    /** `unfit`: the service answered, and this browser could not store the plan joined with what it sent. So it stays while that is tried again. */
    const set = (status, error, unfit) => { failing(unfit ? 'joining' : status); if (unfit || !['checking', 'sending', 'receiving', 'joining'].includes(status)) { st.unfit = !!unfit; if (status !== 'error') st.paused = null; } st.status = status; st.error = error || ''; if (status === 'in-step' || status === 'conflict') st.waitFrom = 0; emit(); };
    const configured = () => !!(cfg.url && cfg.token);
    /** Does this farm save itself? As the service last said, so a device that starts with no signal knows. */
    const itself = () => cfg.itself >= 1;
    const openedAt = () => (typeof host.opened === 'function' ? host.opened() || '' : '');
    /**
     * Has a whole plan (a backup, a version) been loaded here since this browser was last in step? The count is this page's own and starts
     * again when the page is opened, so on a farm that saves itself the plan's note of when it was opened is asked too: taken for one edited
     * from the plan the two devices share, a loaded plan would take out of the farm whatever it lacks.
     */
    const loadedSince = () => host.loads() !== st.loads || (itself() && cfg.opened !== undefined && cfg.opened !== openedAt());
    /** Does this device join another's changes by itself, by the farm's way or by its own setting? */
    const joins = () => itself() || !!cfg.join;
    // What the page opened with: the plan's fingerprint, the count it was stored under, and a send that had no answer yet.
    const began = { n: (stored() || { n: null }).n, key: (itself() || cfg.sent) && host.mode() === 'plan' ? host.key() : null, sent: (cfg.sent && cfg.sent.savedAt) || '' };
    /**
     * Is the plan open here, untouched since the page opened, one that was stored before the plan last sent from this browser? The cloud's then takes its
     * place, on a farm that saves itself. A plan stored after the one sent was taken may hold work that is nowhere else, though it is behind too:
     * a change stored while that one was on its way, or a second window that opened the older plan and went on from it.
     */
    const superseded = () => itself() && behind && began.key !== null && began.n !== null && Number.isInteger(cfg.made) && began.n <= cfg.made && host.mode() === 'plan' && host.key() === began.key && host.loads() === st.loads;
    /**
     * Was the page closed since that send, with neither the plan sent nor one made from it stored here? What opened is then without the change that was sent.
     * A send that doesn't say is not known, and never taken for one.
     */
    const without = sent => began.sent === sent.savedAt && sent.stored === false && began.n !== null && began.key !== null && began.key !== sent.key;
    /**
     * Was the plan here stored after the plan sent was taken, though it is without it? It holds work that may be nowhere else: a change that was still
     * being stored as the next one was sent, or one made since on the older plan. On a farm that saves itself the plan sent then counts as another
     * device's, and the two are joined on the last plan both had.
     */
    const wentOn = sent => itself() && without(sent) && began.n > sent.n;
    /**
     * A send whose answer was lost turns out to be the plan the cloud holds. What the note says of it is put right, or the page opened next would take
     * the plan from before it for one changed here. Such a plan is behind, and never sent over it.
     */
    function heardLate(sent) {
      if (sent.stored === undefined) return;
      const now = stored(), before = began.sent === sent.savedAt;
      keep(before ? words(sent, sent.stored, sent) : words(now, sent.stored || (now && now.ok), sent));
      if (without(sent)) behind = true;
      if (!before) noted = true;
    }
    function info() {
      return { supported: env.supported !== undefined ? !!env.supported : supported(), configured: configured(), url: cfg.url || '', label: cfg.label || '', status: st.status, out: !!cfg.out, cloud: st.cloud, first: st.first, error: st.error, until: st.until,
        savedAt: cfg.savedAt || null, failedAt: cfg.failedAt || null, unfit: !!st.unfit, paused: st.paused ?? null, busy: st.busy, checkedAt: st.checkedAt, offer: st.status === 'newer' && !!st.cloud && st.cloud.etag !== st.snoozed, photoNote: st.photoNote,
        kept: !!cfg.base && st.kept === cfg.base, keptNote: st.keptNote, holdFirst: !!cfg.holdFirst,
        join: joins(), itself: itself(), canJoin: (cfg.v || 0) >= 3, joinNote: st.joinNote, crewNote: st.crewNote || st.crewSendNote || '', crew: (st.crew && st.crew.people) || 0, day: st.day ?? null, dayNote: st.dayNote || '', historyNote: st.historyNote, cloudJoined: !!(st.cloud && st.cloud.meta && st.cloud.meta.merged) };
    }
    /** What the browser's database answers, or a refusal if it has not answered in time: some browsers have left a page waiting for good. */
    const answered = promise => { let t; return Promise.race([promise, new Promise((_, reject) => { t = later(() => { st.keptOff = true; reject(new Error('The browser’s database did not answer.')); }, timing.kept); })]).finally(() => cancel(t)); };
    /**
     * Keep the plan the cloud holds under `etag`, to compare with later. Called once the note of being in step is written.
     * A failure is not the sync's: the plan was sent or opened all the same. It is noted, and there is then no plan to compare with.
     */
    async function keepPlan(etag, text, key) {
      if (!kept || st.keptOff || !etag) return false;
      try { await answered(kept.put({ etag, text, key, at: new Date().toISOString() })); st.kept = etag; st.keptNote = ''; return true; }
      catch (error) {
        st.kept = null; st.keptNote = (error && error.message) || 'The plan to compare with could not be kept.';
        st.keptTried = etag;   // refused for this very plan: the look that follows does not fetch it to be refused again
        if (!st.keptOff) { try { await answered(kept.clear()); } catch (_) { /* what is left there is under an older stamp, and counts for nothing */ } }
        return false;
      }
    }
    /** In step, and no plan kept under that stamp (a browser that synced before plans were kept, or whose database was emptied): fetch the cloud's once, and keep it. */
    async function ensureKept() {
      if (!kept || st.keptOff || !cfg.base) return false;
      if (st.kept === undefined) { try { const n = await answered(kept.note()); st.kept = n ? n.etag : null; } catch (error) { st.kept = null; st.keptNote = (error && error.message) || ''; if (st.keptOff) return false; } }
      if (st.kept === cfg.base || st.keptTried === cfg.base) return st.kept === cfg.base;   // one try a stamp: a database that refuses is not asked again at every look
      const res = await call('GET', '/plan', { raw: true }), meta = readMeta(res), etag = res.headers.get('x-lrf-etag');   // a fetch that fails is tried again at the next look
      if (etag !== cfg.base) return false;   // the cloud moved between the look and the fetch: the next look says so
      return keepPlan(etag, await unpack(new Uint8Array(await res.arrayBuffer()), meta.enc), cfg.key);
    }
    /**
     * The plan to compare with: { etag, key, at, bytes, text }, or null when none is kept under the stamp this browser is in
     * step with. Null too when the plan open here does not come from that plan: it is behind what was noted, or a whole plan
     * (a backup, a snapshot) has been loaded over it since. Joined with such a plan, every difference would read as a change made here.
     */
    async function keptPlan() {
      if (!kept || st.keptOff || !cfg.base || behind || loadedSince()) return null;   // a database that did not answer is not waited for again
      const loads = host.loads(), base = cfg.base;
      try { const k = await answered(kept.get()); return k && k.etag === base && cfg.base === base && !behind && host.loads() === loads && !loadedSince() ? k : null; } catch (_) { return null; }   // asked again after the wait: a plan loaded or sent meanwhile is not the one it comes from
    }
    const forget = () => { st.kept = undefined; st.keptNote = ''; st.keptTried = null; if (kept && !st.keptOff && !quiet()) Promise.resolve().then(() => kept.clear()).catch(() => {}); };

    // The service also reads seed suppliers' pages for the seed library, from its version 2 on. A device that is signed in hands the
    // library's reader the service's address and its own token (never the passphrase); `v` is the version the service last said.
    const noteVersion = (remote, from) => {   // `from`: the address that was asked, which a switch of service meanwhile may have changed
      const v = remote && Number.isInteger(remote.v) ? remote.v : 0;
      if (v && v !== cfg.v) keep({ v });
      const level = (remote && Number.isInteger(remote.itself) && remote.itself) || null;   // a service that says nothing of it asks, as before
      if (level !== (cfg.itself || null)) keep({ itself: level });
      // Keep this optional address in memory for this connection only.
      st.chefOrigin = remote?.chefOrigin || '';
      st.orders = remote?.orders === true;
      st.day = remote?.farmday === true;
      st.history = remote?.history === true;
      st.crew = Number.isInteger(remote?.crew?.seq) ? { people: remote.crew.people || 0, seq: remote.crew.seq, asked: remote.crew.asked === true } : null;
      st.river = remote?.river === true && from === cfg.url ? from : '';
    };
    const ordersEnabled = () => !!chefOrigin() && st.orders === true;
    const chefOrigin = () => configured() ? st.chefOrigin : '';
    const linkService = () => (configured() && cfg.token ? { base: cfg.url, key: cfg.token, v: cfg.v || 0 } : null);
    // Never publish a pending local edit, an older cloud copy or a sample.
    function chefBase() {
      if (!configured() || st.busy || st.status !== 'in-step' || host.mode() !== 'plan') return null;
      if (!cfg.base || cfg.base !== st.cloud?.etag || host.key() !== cfg.key) return null;
      return cfg.base;
    }
    async function call(method, path, { body, headers, raw, at, token, keepalive } = {}) {
      const ctl = typeof AbortController === 'function' ? new AbortController() : null, t = later(() => ctl && ctl.abort(), timing.timeout), bearer = token === undefined ? cfg.token : token;
      let res;
      try { res = await doFetch((at || cfg.url) + path, { method, body, headers: { ...(bearer ? { authorization: 'Bearer ' + bearer } : {}), ...(headers || {}) }, signal: ctl ? ctl.signal : undefined, cache: 'no-store', ...(keepalive ? { keepalive } : {}) }); }
      catch (_) { throw problem('offline', 'The cloud could not be reached.'); }
      finally { cancel(t); }
      const renewed = res.headers.get('x-lrf-token');
      if (renewed && configured() && !at) keep({ token: renewed });
      if (res.ok) {
        if (raw) return res;
        try { return await res.json(); } catch (_) { throw problem('server', 'That address did not answer like the plan sync service.'); }
      }
      let said = {};
      try { said = (await res.json()) || {}; } catch (_) { said = {}; }
      if (res.status === 401 && said.error === 'wrong') throw problem('wrong', said.left > 0 ? `That is not the passphrase. ${said.left} more tr${said.left === 1 ? 'y' : 'ies'} before the service shuts for a while.` : 'That is not the passphrase. One more wrong try shuts the service for a while.', said);
      if (res.status === 400 && said.error === 'address') throw problem('address', 'That is not a whole email address.', said);
      if (res.status === 401 && said.error === 'code') throw problem('code', said.left > 0 ? `That is not the code. ${said.left} more tr${said.left === 1 ? 'y' : 'ies'}.` : 'That is not the code. Send a new one.', said);
      if (res.status === 401 && said.error === 'old') throw problem('old', 'That code no longer works. Send a new one.', said);
      if (res.status === 401 && said.error === 'google') throw problem('google', 'Google did not sign you in. Try again, or use your email.', said);
      if (res.status === 401 && said.error === 'mail') throw problem('mail', 'Use your email for this address: Google can’t vouch for it.', said);
      if (res.status === 401 && said.error === 'nobody') throw problem('nobody', 'No farm has named that address. Ask whoever runs the farm for an invitation.', said);
      if (res.status === 401 && said.error === 'invite') throw problem('invite', 'This invitation was used or has ended. Ask for a new one.', said);
      if (res.status === 401 && said.error === 'passkey') throw problem('passkey', 'That did not open the farm. Use Google or your email.', said);
      if (res.status === 429 && said.error === 'asks') throw problem('asks', `No more codes can be sent until ${when(said.until)}.`, said);
      if (res.status === 401 && said.out) throw problem('signin', 'This device was signed out. Sign in again to go on.', said);
      if (res.status === 401) throw problem('signin', 'The cloud needs the passphrase again.');
      if (res.status === 423) throw problem('paused', said.error, said);
      if (res.status === 429) throw problem('locked', `Too many wrong passphrases have been tried. The service takes no passphrase until ${clock(said.until)}.`, said);
      if (res.status === 412) throw problem('changed', 'The cloud holds a different plan.', said);
      if (res.status === 409 && said.plan && typeof said.error === 'string') throw problem('older', said.error, said);   // the plan stored was written by a planner that knows more
      if (res.status === 404 && typeof said.error === 'string' && /stored here/.test(said.error)) throw problem('missing', said.error, said);
      throw problem('server', typeof said.error === 'string' && said.error !== 'signin' ? said.error : res.status === 404 || res.status === 405 ? 'That address did not answer like the plan sync service.' : `The sync service answered with an error (${res.status}).`, { ...said, status: res.status });
    }
    const clock = iso => { const d = new Date(iso); return Number.isFinite(+d) ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : 'later'; };
    const metaHeader = meta => encodeURIComponent(JSON.stringify(meta));
    const readMeta = res => { try { return JSON.parse(decodeURIComponent(res.headers.get('x-lrf-meta') || '%7B%7D')); } catch (_) { return {}; } };

    /** Send the plan open here, on condition that the cloud still holds `base` ('none': holds nothing). */
    const cloudKnows = () => (st.cloud && st.cloud.meta && Number.isInteger(st.cloud.meta.m) ? st.cloud.meta.m : 0);
    const newLine = () => 'l-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
    async function push(base, replace, joined) {
      const loads = host.loads(), opened = openedAt();   // with the plan that is taken: a whole plan loaded while this one is on its way is still a plan loaded since
      const was = stored();   // asked in the same turn the plan is taken: whether that very plan is in the browser's storage
      const p = await host.payload(), packed = await pack(p.text);
      set('sending');
      // a whole plan put over the cloud's starts a new line; any other send carries the line on, and says so when it joins two devices' changes
      const whole = !!replace || loadedSince(), line = whole ? newLine() : cfg.line || null;
      joined = joined || String(cfg.key || '').startsWith('joined:');   // taken in, and not yet sent: said again at every try
      const meta = { savedAt: p.savedAt, device: host.device(), label: cfg.label || '', plantings: p.plantings, waiting: p.waiting, year: p.year, enc: packed.enc, bytes: p.text.length,
        ...(line ? { line } : {}), ...(joins() || cloudKnows() ? { m: KNOWS } : {}), ...(joined && !whole ? { merged: true } : {}) };
      keep({ sent: { savedAt: p.savedAt, key: p.key, bytes: p.text.length, line, opened, ...(was ? { n: was.n, stored: was.ok || !!(stored() || {}).ok } : {}) } });   // before the request: should its answer be lost, the next look knows this send again
      const done = await call('PUT', '/plan', { body: packed.bytes, headers: { 'x-lrf-base': base || 'none', 'x-lrf-meta': metaHeader(meta), ...(whole ? { 'x-lrf-replace': '1' } : {}) } });
      keep({ base: done.plan.etag, key: p.key, savedAt: p.savedAt, line, opened, sent: null, crewKey: null });
      if (cfg.holdFirst) keep({ holdFirst: null });
      const now = stored();   // in storage then, or now (the plan open now is that one or one made from it)
      keep(words(now, (was && was.ok) || (now && now.ok), was)); noted = true; behind = false;
      st.cloud = done.plan; st.first = false; st.snoozed = null; st.loads = loads;
      await keepPlan(done.plan.etag, p.text, p.key);   // what the cloud now holds is this very text. Last: nothing above waits for the database
      await photosUp(null).catch(error => { st.photoNote = error.message; });
      set('in-step');
      if (host.mode() === 'plan' && host.key() !== p.key) schedule('change', timing.push);   // changed again while it was on its way
      return true;
    }
    const thumbHash = v => {
      const s = String(v || '');
      let h = 2166136261;
      for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      return `${s.length.toString(36)}:${(h >>> 0).toString(36)}`;
    };
    const parseThumbs = raw => {
      if (!raw) return {};
      try {
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
      } catch (_) {
        return {};
      }
    };
    const thumbFingerprints = obj => {
      const out = {};
      for (const k of Object.keys(obj).sort()) {
        if (obj[k]) out[k] = thumbHash(obj[k]);
      }
      return out;
    };
    const thumbsDigest = obj => thumbHash(JSON.stringify(thumbFingerprints(obj)));
    const mapDigest = map => {
      if (!map || !map.bytes) return null;
      const bytes = map.bytes;
      let h = 2166136261;
      for (let i = 0; i < bytes.length; i++) {
        h ^= bytes[i];
        h = Math.imul(h, 16777619);
      }
      return `${bytes.length.toString(36)}:${(h >>> 0).toString(36)}:${map.mime || ''}`;
    };
    function mergeThumbs(base, ours, theirs) {
      const prior = base && typeof base === 'object' ? base : {};
      const ids = new Set([...Object.keys(prior), ...Object.keys(ours), ...Object.keys(theirs)]);
      const merged = {};
      for (const id of ids) {
        const b = prior[id] || '';
        const o = ours[id] || '';
        const th = theirs[id] || '';
        const oh = o ? thumbHash(o) : '';
        const thh = th ? thumbHash(th) : '';
        const oChanged = oh !== b;
        const tChanged = thh !== b;
        let pick = '';
        if (!oChanged && !tChanged) pick = o || th;
        else if (oChanged && !tChanged) pick = o;
        else if (!oChanged && tChanged) pick = th;
        else pick = o || th;
        if (pick) merged[id] = pick;
      }
      return merged;
    }

    function matchesNext(ex, next) {
      const cloudThumbsKey = 'thumbsKey' in next ? next.thumbsKey : (next.thumbsEtag ? null : thumbsDigest({}));
      if (thumbsDigest(parseThumbs(ex && ex.thumbs)) !== cloudThumbsKey) return false;
      const localMapKey = mapDigest(ex && ex.map);
      if (localMapKey && (!('mapKey' in next) || localMapKey !== next.mapKey)) return false;
      return true;
    }
    /** The host's current extrasKey when its photos match what `next` says the cloud holds; otherwise null so the next look sends them. */
    async function syncedExtrasKey(next) {
      try {
        const before = await host.extrasKey();
        const ex = await host.extras();
        const after = await host.extrasKey();
        if (before !== after) return null;
        return matchesNext(ex, next) ? after : null;
      } catch (_) {
        return null;
      }
    }

    /** The plan here is the very one the cloud holds. On a farm that saves itself it counts as that one from now on, though it was loaded here since. */
    function noteOpened(mode) {
      const own = itself() && mode === 'plan';
      if (own) st.loads = host.loads();
      if (host.loads() === st.loads && (cfg.opened === undefined || (own && cfg.opened !== openedAt()))) keep({ opened: openedAt() });
    }
    /** The photos travel beside the plan: the farm photo and the small variety photos. Sent when they have changed here. */
    async function photosUp(remote) {
      const mine = await host.extrasKey(), stampOf = f => (f ? f.etag : null);
      if (mine === cfg.extrasKey) {
        if (!remote) return false;
        const gone = (cfg.mapEtag && !remote.map) || (cfg.thumbsEtag && !remote.thumbs);   // the cloud has lost a photo file this browser sent: send it again
        if (!gone) return stampOf(remote.map) !== (cfg.mapEtag || null) || stampOf(remote.thumbs) !== (cfg.thumbsEtag || null) ? photosDown(remote) : false;   // unchanged here, changed there: another device added photos
      }
      if (!remote) {
        try {
          const remoteState = await call('GET', '/state');
          remote = remoteState.files || null;
          st.files = remote;
        } catch (_) {
          remote = st.files || null;
        }
      }
      const exBefore = await host.extrasKey();
      const ex = await host.extras();
      const exAfter = await host.extrasKey();
      const change = {};
      const remoteMap = stampOf(remote && remote.map);
      const remoteThumbs = stampOf(remote && remote.thumbs);
      const localMapKey = mapDigest(ex && ex.map);
      const localThumbs = parseThumbs(ex && ex.thumbs);
      const localThumbsKey = thumbsDigest(localThumbs);
      const mapChangedHere = 'mapKey' in cfg ? localMapKey !== (cfg.mapKey || null) : !!localMapKey;
      const mapGone = !!(cfg.mapEtag && !remoteMap);
      const mapChangedRemote = remoteMap !== (cfg.mapEtag || null);
      const thumbsChangedHere = 'thumbsKey' in cfg ? localThumbsKey !== cfg.thumbsKey : (Object.keys(localThumbs).length > 0 || !!cfg.thumbsEtag);
      const thumbsGone = !!(cfg.thumbsEtag && !remoteThumbs);
      const thumbsChangedRemote = remoteThumbs !== (cfg.thumbsEtag || null);
      let pullMap = null;
      let applyThumbs = null;
      // The farm photo changed on two devices, on a farm that saves itself: each keeps its own, and nothing is written over, until one is
      // chosen by adding a photo here again, be it the same one. Versions hold no photos, so the one lost could not be had back.
      // The cloud's is looked at once: it may be the very photo that is here, sent from here and its answer lost, or added on both.
      // While the two differ the cloud's stamp may come back to the one last noted: the photo both had before, put back on another device.
      let apart = null, alike = false, chosen = false;
      if (itself() && localMapKey && (cfg.mapApart || (mapChangedHere && mapChangedRemote)) && remoteMap) {
        const had = cfg.mapApart || {}, added = ex.map.at || '';
        if (had.etag !== remoteMap) {
          const { etags } = mapChangedRemote ? await fetchPhotos({ map: remote.map }) : { etags: cfg };
          apart = { etag: etags.mapEtag, theirs: etags.mapKey, key: localMapKey, added };
        } else if (had.key === localMapKey && !(added > (had.added || ''))) apart = had;
        else chosen = true;
        alike = (apart || had).theirs === localMapKey;
        if (alike) { change.mapEtag = (apart || had).etag; change.mapKey = localMapKey; apart = null; }
      }
      change.mapApart = apart;

      if (apart || alike) {
        /* neither is sent or taken in */
      } else if (ex && ex.map && ex.map.bytes && (mapChangedHere || chosen || mapGone || (!cfg.mapEtag && !remoteMap))) {
        change.mapEtag = (await call('PUT', '/file/map', { body: ex.map.bytes, headers: { 'x-lrf-type': ex.map.mime || 'image/jpeg' } })).etag;
        change.mapKey = localMapKey;
      } else if (!mapChangedHere && mapChangedRemote && remote && remote.map) {
        const gotMap = await fetchPhotos({ map: remote.map });
        pullMap = gotMap.image;
        Object.assign(change, gotMap.etags);
      } else if (!localMapKey && (!('mapKey' in cfg) || mapChangedHere)) {
        change.mapKey = null;
      }

      if (thumbsChangedHere || thumbsGone || (!cfg.thumbsEtag && !remoteThumbs && Object.keys(localThumbs).length > 0)) {
        let merged = localThumbs;
        let cloudThumbsKey = null;
        let cloudEtags = null;
        if (thumbsChangedRemote && remote && remote.thumbs) {
          const gotThumbs = await fetchPhotos({ thumbs: remote.thumbs });
          const theirs = parseThumbs(gotThumbs.thumbs);
          cloudThumbsKey = gotThumbs.etags.thumbsKey;
          cloudEtags = gotThumbs.etags;
          merged = mergeThumbs(cfg.thumbBase || null, localThumbs, theirs);
        }
        const mergedKey = thumbsDigest(merged);
        if (mergedKey !== localThumbsKey) applyThumbs = JSON.stringify(merged);
        if (cloudEtags && mergedKey === cloudThumbsKey) {
          Object.assign(change, cloudEtags);
        } else if (Object.keys(merged).length > 0 || !!(cfg.thumbsEtag || remoteThumbs)) {
          const packed = await pack(JSON.stringify(merged));
          change.thumbsEtag = (await call('PUT', '/file/thumbs', { body: packed.bytes, headers: { 'x-lrf-type': packed.enc } })).etag;
          change.thumbsKey = mergedKey;
          change.thumbBase = thumbFingerprints(merged);
        } else if (!('thumbsKey' in cfg)) {
          change.thumbsKey = localThumbsKey;
          change.thumbBase = {};
        }
      } else if (thumbsChangedRemote && remote && remote.thumbs) {
        const gotThumbs = await fetchPhotos({ thumbs: remote.thumbs });
        applyThumbs = gotThumbs.thumbs;
        Object.assign(change, gotThumbs.etags);
      } else if (!('thumbsKey' in cfg) && !remoteThumbs) {
        change.thumbsKey = localThumbsKey;
        change.thumbBase = {};
      }

      if (pullMap || applyThumbs != null) {
        if (applyThumbs != null && (exBefore !== exAfter || (await host.extrasKey()) !== exAfter)) {
          delete change.thumbsEtag;
          delete change.thumbsKey;
          delete change.thumbBase;
          applyThumbs = null;
          if (pullMap) await host.photos({ image: pullMap, thumbs: null });
          change.extrasKey = null;
        } else {
          await host.photos({ image: pullMap, thumbs: applyThumbs });
          change.extrasKey = await syncedExtrasKey({ ...cfg, ...change });
        }
      } else {
        change.extrasKey = exBefore === exAfter && matchesNext(ex, { ...cfg, ...change }) ? exAfter : null;
      }
      if (apart) change.extrasKey = null;   // the photo here may be the one both had before: noted as in step, the cloud's would be put over it at the next look
      keep(change);
      st.photoNote = apart ? 'the farm photo was changed on two devices, so each keeps its own: add the one you want again here to send it to the others' : '';
      return true;
    }
    async function fetchPhotos(files) {
      const out = { image: null, thumbs: null, etags: {} };
      if (files && files.map && files.map.etag !== cfg.mapEtag) {
        const res = await call('GET', '/file/map', { raw: true }), bytes = new Uint8Array(await res.arrayBuffer()), mime = res.headers.get('x-lrf-type') || 'image/jpeg';
        const cleanMime = /^image\/(jpeg|png|webp)$/.test(mime) ? mime : 'image/jpeg';
        out.image = { bytes, mime: cleanMime, sha256: await sha256(bytes) };
        out.etags.mapEtag = res.headers.get('x-lrf-etag') || files.map.etag;
        out.etags.mapKey = mapDigest(out.image);
      }
      if (files && files.thumbs && files.thumbs.etag !== cfg.thumbsEtag) {
        const res = await call('GET', '/file/thumbs', { raw: true });
        out.thumbs = await unpack(new Uint8Array(await res.arrayBuffer()), res.headers.get('x-lrf-type') === 'gzip' ? 'gzip' : 'none');
        out.etags.thumbsEtag = res.headers.get('x-lrf-etag') || files.thumbs.etag;
        const parsed = parseThumbs(out.thumbs);
        out.etags.thumbsKey = thumbsDigest(parsed);
        out.etags.thumbBase = thumbFingerprints(parsed);
      }
      return out;
    }
    async function photosDown(files) {
      const before = cfg.extrasKey;
      const got = await fetchPhotos(files);
      if (!got.image && got.thumbs == null) return false;
      if ((await host.extrasKey()) !== before) return false;
      await host.photos({ image: got.image, thumbs: got.thumbs });
      const extrasKey = await syncedExtrasKey({ ...cfg, ...got.etags });
      keep({ ...got.etags, extrasKey });
      return true;
    }
    /** Open the cloud's plan here. The plan open here is kept as a snapshot first (the app sees to that). `may`: see `open`, above. `told`: called once it is open and noted. `older`: see `open`, above. */
    async function pull(why, may, told, older) {
      set('receiving');
      const res = await call('GET', '/plan', { raw: true }), meta = readMeta(res), etag = res.headers.get('x-lrf-etag');
      const text = await unpack(new Uint8Array(await res.arrayBuffer()), meta.enc);
      let photos = { image: null, thumbs: null, etags: {} };
      try { photos = await fetchPhotos(st.files); } catch (error) { st.photoNote = error.message; }
      let openThumbs = photos.thumbs;
      if (photos.thumbs != null && cfg.base && host.mode() === 'plan') {
        try {
          if ((await host.extrasKey()) !== cfg.extrasKey) {
            const ex = await host.extras();
            const localThumbs = parseThumbs(ex && ex.thumbs);
            const localThumbsKey = thumbsDigest(localThumbs);
            const thumbsChangedHere = 'thumbsKey' in cfg ? localThumbsKey !== cfg.thumbsKey : Object.keys(localThumbs).length > 0;
            if (thumbsChangedHere) {
              openThumbs = JSON.stringify(mergeThumbs(cfg.thumbBase || null, localThumbs, parseThumbs(photos.thumbs)));
            }
          }
        } catch (error) {
          st.photoNote = error.message;
        }
      }
      // The farm photo here is the cloud's own: the stamp says the cloud's has not moved, the fingerprint that this one hasn't either.
      const there = st.files && st.files.map, sameMap = !!there && !!cfg.mapEtag && there.etag === cfg.mapEtag && mapDigest((await host.extras()).map) === (cfg.mapKey || null);
      const was = stored();
      const opened = await host.open(text, { image: photos.image, thumbs: openThumbs, sentThumbs: Object.keys(cfg.thumbBase || {}), sameMap, why: why || 'Before opening the plan from the cloud', from: 'the cloud', ...(may ? { may } : {}), ...(older ? { older } : {}) });
      if (!opened) return false;
      // The cloud has the plan that opened, even if an edit was made in this browser while its photos were being stored.
      const extrasKey = opened.unsentPhotos ? null : await syncedExtrasKey({ ...cfg, ...photos.etags });
      // Left with no farm photo though the cloud has one: its stamp is forgotten, and the next look brings it.
      const bare = there && !(await host.extras()).map ? { mapEtag: null, mapKey: null } : {};
      keep({ base: etag, key: opened.key, savedAt: meta.savedAt || null, line: typeof meta.line === 'string' ? meta.line : null, opened: opened.at || openedAt(), sent: null, crewKey: null, ...(cfg.mapApart && photos.etags.mapEtag ? { mapApart: null } : {}), ...photos.etags, ...bare, extrasKey });   // a photo kept here that the cloud has not: sent at the next look
      if (cfg.holdFirst) keep({ holdFirst: null });
      const now = stored();
      keep(words(now, now && now.ok, was)); noted = true; behind = false;
      st.cloud = { ...(st.cloud || {}), etag, meta }; st.first = false; st.snoozed = null; st.loads = opened.loads; st.joinNote = '';
      if (told) told();
      await keepPlan(etag, text, opened.key);
      set('in-step');
      if (host.key() !== opened.key) schedule('change', timing.push);
      return true;
    }

    /** Another device's plan or changes wait for the page to be idle. */
    function wait() { st.waitFrom = st.waitFrom || Date.now(); set('joining'); schedule('join', timing.idle); return true; }
    /** Has a newer plan waited so long (a form or a window left open) that it is offered instead, for the grower to open or not? */
    const overdue = () => !!st.waitFrom && Date.now() - st.waitFrom > timing.offer;
    const busy = () => typeof host.idle === 'function' && !host.idle();
    /** Is the plan here changed by the crew's records and nothing else since this browser was last in step? */
    const crewOnly = () => !!cfg.crewKey && !behind && host.mode() === 'plan' && host.key() === cfg.crewKey;
    /** Is the plan open here the very one the cloud holds? */
    const inStep = () => st.status === 'in-step' && host.mode() === 'plan' && !behind && !quiet() && host.key() === cfg.key && !loadedSince();
    /**
     * What the crew has sent that the plan here does not hold: put in it, and sent. Only in step and with nothing changed here, so what is sent
     * is the cloud's own plan with the crew's records in it. A record that can't be fetched or taken now is asked for again at the next look.
     */
    async function crewIn() {
      if (!host.crew || !st.crew || !inStep()) return;
      const upTo = host.crew.upTo();
      if (st.crew.seq === upTo && host.crew.since() === upTo) return;
      if (busy()) {
        schedule('crew', timing.idle);
        return;
      }
      try {
        const from = st.crew.seq < upTo ? 0 : host.crew.since(), got = await call('GET', `/crew/log?since=${from}`);
        if (!inStep()) return;
        if (busy()) {
          schedule('crew', timing.idle);
          return;
        }
        st.crewNote = '';
        if (!host.crew.take(got.records || [], got.seq, from)) return;
      } catch (error) {
        st.crewNote = (error && error.message) || 'What the crew sent could not be read.';
        return;
      }
      keep({ crewKey: host.key() });
      await push(cfg.base);
    }
    /**
     * The plan as the crew may see it, for their phones: sent when the plan in the cloud, or what is to be picked, is another than this browser
     * last sent. What is to be picked is read again first, for this very plan: read earlier, it could take the place of what another device sent
     * since. One that can't be sent is sent at the next look. Both kinds go every time, whoever is let in: the older of the two would hold back
     * the number a phone goes by. `now`: someone has just been let in and their phone has nothing to open, so it goes while the page is in use too.
     */
    async function sendCrew(now) {
      if (!host.crew || !host.crew.copies || !st.crew) return;
      if (!st.crew.people && !st.crew.asked) {   // the service takes no copy while nobody is let in, and no invitation waits
        st.crewSendNote = '';
        if (cfg.crewSent) keep({ crewSent: null });
        return;
      }
      // after a join what the crew took back is still to be read again (crewIn): the copy waits for it
      const may = () => inStep() && (now || !busy()) && host.crew.since() === host.crew.upTo();
      const as = copy => `${cfg.base} ${copy.m} ${copy.key}`;
      const noted = note => {
        const other = note !== st.crewSendNote;
        st.crewSendNote = note;
        if (other) emit();
      };
      try {
        if (!may() || cfg.crewSent === as(host.crew.copies())) return;
        await host.crew.ready();
        if (!may()) return;
        const copy = host.crew.copies(), base = cfg.base, sent = as(copy), meta = { savedAt: st.cloud.meta.savedAt, n: host.crew.upTo(), m: copy.m };
        if (cfg.crewSent !== sent) {
          for (const [kind, text] of Object.entries(copy.texts())) {
            const packed = await pack(text);
            await call('PUT', '/crew/copy/' + kind, { body: packed.bytes, headers: { 'x-lrf-base': base, 'x-lrf-meta': metaHeader({ ...meta, enc: packed.enc }) } });
          }
          keep({ crewSent: sent });
        }
        noted('');
      } catch (error) {
        // the cloud moved on while it was sent: the next look opens or joins that plan, and sends the crew that one
        if (!error || error.kind !== 'changed') noted((error && error.message) || 'The plan could not be sent to the crew’s phones.');
      }
    }
    let dayWaits = null;   // the timer of a page that waits for a pause
    /**
     * The page of jobs for the grower's own iPhone, of the very plan the cloud holds. It goes, and is said not to have gone, as the crew's copy does. One that
     * finds the page in use goes at the next pause, by a timer of its own: whoever records a job and puts the phone away brings no later look to send it.
     */
    async function sendDay(now) {
      cancel(dayWaits);
      dayWaits = null;
      if (!host.farmday || !st.day) {
        st.dayNote = '';
        if (st.day === false && cfg.daySent) keep({ daySent: null });
        return;
      }
      const as = () => `${cfg.base} ${host.farmday.key()}`;
      // asked once before the orders are read and once after, and never where a page goes: the answer can change between two askings
      const used = () => {
        if (now || !busy()) return false;
        dayWaits = later(() => dayOut(false), timing.idle);
        return true;
      };
      if (used()) return;
      let note = st.dayNote || '';
      try {
        const due = inStep() && cfg.daySent !== as();
        if (due) await host.farmday.ready();
        if (due && used()) return;
        for (let tries = 0; due && tries < 2 && st.day && inStep() && cfg.daySent !== as(); tries += 1) {
          const base = cfg.base, sent = as();
          try {
            await call('PUT', '/farmday/record', { body: host.farmday.page(), headers: { 'x-lrf-base': base } });
            keep({ daySent: sent });
          } catch (error) {
            // another device's page came between. Where the plan there is still this one, that page may be of the plan before it: this one goes again
            const there = error && error.kind === 'changed' && error.detail && error.detail.plan;
            if (!there || there.etag !== base) throw error;
          }
        }
        if (cfg.daySent === as()) note = '';
      } catch (error) {
        if (!error || error.kind !== 'changed') note = (error && error.message) || 'The jobs could not be sent for your iPhone.';
      }
      if (note === (st.dayNote || '')) return;
      st.dayNote = note;
      emit();
    }
    /**
     * The water records of the plan the cloud holds, put beside those of the seasons before. The plan itself is where a record made offline
     * waits: once this browser is in step, what the plan holds is compared with what the service has kept, a count and a sum for each month,
     * and only what differs is sent. So a send that failed, or one another device never made, is made good by any device at a later look.
     */
    async function sendHistory() {
      if (!host.waterings || !st.history || !inStep() || cfg.historySent === cfg.base) return;
      let note = '';
      const base = cfg.base, same = () => inStep() && cfg.base === base, put = body => call('PUT', '/history/records', { body: JSON.stringify(body), headers: { 'content-type': 'application/json', 'x-lrf-base': base } });
      try {
        const rows = host.waterings(), here = new Set(rows.map(r => r.id)), mine = new Map();
        for (const r of rows) {
          const [n, sum] = mine.get(r.month) || [0, 0];
          mine.set(r.month, [n + 1, sum + r.sum]);
        }
        const unlike = async () => {
          const { months } = await call('GET', '/history/book');
          return [...new Set([...mine.keys(), ...Object.keys(months)])].filter(m => String(mine.get(m) || [0, 0]) !== String(months[m] || [0, 0]));
        };
        let months = await unlike();
        if (months.length) {
          const held = new Map();
          for (const m of months) {
            for (const [id, sum] of (await call('GET', '/history/book?month=' + m)).rows) held.set(id, sum);
          }
          const parts = [[]];
          let size = 0;
          for (const r of rows.filter(x => months.includes(x.month) && held.get(x.id) !== x.sum)) {
            if (parts.at(-1).length === HISTORY.records || (size && size + r.text.length > HISTORY.chars)) {
              parts.push([]);
              size = 0;
            }
            parts.at(-1).push(r.text);
            size += r.text.length;
          }
          for (const records of parts.filter(p => p.length)) {
            if (!same()) return;
            await put({ records });
          }
          const left = [...held.keys()].filter(id => !here.has(id));
          for (let i = 0; i < left.length; i += HISTORY.records) {
            if (!same()) return;
            await put({ left: left.slice(i, i + HISTORY.records) });
          }
          months = await unlike();
        }
        if (!same()) return;
        keep({ historySent: base });   // also when some would not go: they are tried again with the next plan, not at every look
        if (months.length) note = 'Some were refused.';
      } catch (error) {
        // the cloud moved on meanwhile: the next look sends that plan's
        if (error && error.kind === 'changed') return;
        note = (error && error.message) || 'No answer.';
      }
      if (note === st.historyNote) return;
      st.historyNote = note;
      emit();
    }
    /** Beside the looks and sends of the grower's own plan, which never wait for it. One at a time: what changes meanwhile goes after it. `ended`: when none is on its way. */
    function beside(send) {
      let going = null, asked = null;   // asked: a look has ended while a copy was on its way
      async function all(now) {
        await send(now);
        while (asked) {
          const next = asked;
          asked = null;
          await send(next.now);
        }
      }
      const out = now => {
        if (going) {
          asked = { now: now || !!(asked && asked.now) };
          return Promise.resolve();
        }
        going = all(now).finally(() => { going = null; });
        return going;
      };
      return Object.assign(out, { ended: () => going || Promise.resolve() });
    }
    const crewOut = beside(sendCrew), dayOut = beside(sendDay), historyOut = beside(sendHistory);
    /**
     * The plan's fingerprint leaves the photos out. One that is only on this device is sent before the plan it stands beside is
     * replaced. False while it can't be. Nothing is sent where the cloud's farm photo has been changed too: one of the two would be
     * written over with nobody asked. (On a farm that saves itself photosUp sees to that, and settles two that are alike.)
     */
    async function photosSafe() {
      if (host.extrasKey() === cfg.extrasKey) return true;
      const there = (st.files && st.files.map && st.files.map.etag) || null;
      if (!itself() && there !== (cfg.mapEtag || null) && mapDigest((await host.extras()).map) !== (cfg.mapKey || null)) return false;
      await photosUp(st.files).catch(error => { st.photoNote = error.message; });
      return host.extrasKey() === cfg.extrasKey;
    }
    /**
     * Open a newer plan with nobody asking for it. True when it is open, or waits for the page to be idle; false when it could
     * not be opened: the page then offers it. `asked`: the grower has just signed in here, in a window that is still open.
     */
    async function openNewer(asked) {
      const etag = st.cloud.etag;
      if (st.refused === etag && !asked) return false;
      if (!asked && busy()) return overdue() ? false : wait();
      if (!(await photosSafe())) return false;   // the newer plan is offered, and this is tried again at the next look
      let stopped = false;
      const older = superseded(), old = () => older && superseded();
      const photos = cfg.extrasKey, may = () => { stopped = host.mode() !== 'plan' || (host.key() !== cfg.key && !crewOnly() && !old()) || host.extrasKey() !== photos || (!asked && busy()); return !stopped; };
      if (await pull('', may, null, older)) { if (!older) host.say(`A newer plan was opened from the cloud: ${what(st.cloud)}. The plan that was here is under Earlier versions, on the farm’s page.`); return true; }
      if (stopped) return wait();   // changed or in use meanwhile: the next look says what is there
      st.refused = etag;
      return false;
    }

    /**
     * Join the cloud's plan with the plan here, and take the result in. True when that is what happened (or is waiting for
     * the page to be idle); false when it cannot be done, and the page then does what it did before there was a join.
     */
    async function takeIn() {
      const no = (why, apart = false) => { st.joinNote = why || ''; st.apart = apart; return false; }, lineOf = meta => (meta && typeof meta.line === 'string' ? meta.line : null);
      if (typeof host.join !== 'function' || !cfg.base) return no('');   // (whether this device joins at all is asked by whoever calls)
      if (behind) return no(itself() ? 'This browser had kept an older plan than the one it last sent.' : '', true);
      if ((cfg.v || 0) < 3) return no('The sync service is older than version 3, so plans are not joined.');
      // A plan that carries no planner's number may have been sent by a page that knows nothing of lines, and may be a whole plan loaded there.
      if (cloudKnows() < KNOWS) return no('The cloud’s plan was sent by an older planner, which does not say whether it is a whole plan loaded there. Reload the planner on the other device.');
      if (lineOf(st.cloud && st.cloud.meta) !== (cfg.line || null)) return no('A whole plan was put in the cloud on another device (a backup or a snapshot loaded, or one plan kept over another). Whole plans are not joined.', true);
      if (busy()) return wait();
      const start = await keptPlan();
      if (!start) return no(st.keptNote || 'This browser has no copy of the plan the two devices started from, so there is nothing to join from.', await startGone());
      set('joining');
      const res = await call('GET', '/plan', { raw: true }), meta = readMeta(res), etag = res.headers.get('x-lrf-etag');
      const text = await unpack(new Uint8Array(await res.arrayBuffer()), meta.enc);
      const known = Number.isInteger(meta.m) && meta.m >= KNOWS;
      if (lineOf(meta) !== (cfg.line || null) || !known) return no('A whole plan was put in the cloud on another device. Whole plans are not joined.', known);
      if (loadedSince()) return no('A whole plan was loaded here while the cloud’s was being fetched. Whole plans are not joined.', true);   // asked again after the waits
      const got = await host.join(start.text, text, { from: meta.label || '', savedAt: meta.savedAt || null, first: !cfg.join && !cfg.firstKept });
      if (got && got.kept) keep({ firstKept: true });
      if (!got || !got.ok) {
        if (got && got.later) return wait();   // the page was no longer idle when the joined plan was ready: at the next pause
        if (got && got.stop) { st.joinNote = got.why || ''; set('error', got.why || 'The joined plan could not be saved in this browser.', true); return true; }   // nothing was noted and nothing is sent
        return no((got && got.why) || 'The two plans could not be joined.', !!(got && got.apart));
      }
      // The joined plan is open and saved here. Only now is this browser in step with the plan it was joined with.
      keep({ base: etag, key: got.same ? got.key : 'joined:' + etag, savedAt: got.same ? meta.savedAt || null : cfg.savedAt || null, sent: null, crewKey: null });
      const now = stored();
      keep(words(now, now && now.ok, null)); noted = true; behind = false;
      st.cloud = { ...(st.cloud || {}), etag, meta }; st.first = false; st.snoozed = null; st.joinNote = '';
      try { if (typeof host.taken === 'function') host.taken({ from: meta.label || '', savedAt: meta.savedAt || null, taken: got.taken || null, report: got.report || null, same: !!got.same }); } catch (_) { /* saying it is not the join */ }
      await keepPlan(etag, text, got.same ? got.key : '');   // after what differed is told: a page closed while the database is slow has the rows
      if (host.key() !== cfg.key) await push(etag, false, true);   // what this device had of its own, and anything changed here since
      else { await photosUp(st.files).catch(error => { st.photoNote = error.message; }); set('in-step'); }
      return true;
    }

    /** No plan is kept under the stamp the two devices share, and none will be. A database that only failed to answer may still hold it. */
    async function startGone() {
      if (!kept || loadedSince()) return true;
      if (st.keptOff) return false;
      try { const n = await answered(kept.note()); return !n || n.etag !== cfg.base; } catch (_) { return false; }
    }
    /**
     * The two plans can't be joined, on a farm that saves itself: the cloud's stands. The plan here is kept first, whole, as a version
     * named for this device, and only that very plan is replaced. True when the cloud's is open, or waits for the page to be idle; false
     * when the plan here could not be kept or the cloud's not opened: nothing is replaced then, and the page asks.
     */
    async function standAside() {
      const etag = st.cloud.etag;
      if (st.refused === etag || typeof host.aside !== 'function') return false;
      if (busy()) return wait();
      if (!(await photosSafe())) return false;
      const key = host.key(), loads = host.loads(), photos = cfg.extrasKey, name = await host.aside();
      if (!name) { st.joinNote += ' The plan here could not be kept as a version first, so nothing was replaced.'; return false; }
      let stopped = false;
      const may = () => { stopped = host.mode() !== 'plan' || host.key() !== key || host.loads() !== loads || host.extrasKey() !== photos || busy(); return !stopped; };
      if (await pull('', may, () => host.asided({ name, from: (st.cloud.meta && st.cloud.meta.label) || '' }))) return true;
      if (stopped) return wait();   // changed or in use meanwhile: the plan here is another than the one kept, and is looked at again
      st.refused = etag;
      return false;
    }

    function failed(error) {
      const kind = error && error.kind;
      st.paused = kind === 'paused' ? String(error.detail.paused || '') : null;
      if (kind === 'offline') { st.tries += 1; set('waiting', error.message); schedule('retry', Math.min(timing.retry * 2 ** (st.tries - 1), timing.retryMost)); return; }
      if (kind === 'signin') { keep({ token: null, out: (error.detail && error.detail.out) || null }); set('signin', error.message); return; }   // out: somebody signed this device out, and it stays closed until it is let in again
      if (kind === 'changed') {
        // the cloud moved between this browser's last look and its write: nothing was stored. Look again and say what is there.
        st.cloud = (error.detail && error.detail.plan) || null;
        if (!st.cloud) { keep({ base: null }); schedule('recheck', 50); set('checking'); return; }
        st.first = !cfg.base;
        // on a device that joins, the plans are joined at the next look (200 ms on): the question is asked only if that cannot be done
        if (joins() && cfg.base && (!behind || itself())) { set('joining'); schedule('join', 200); } else if (crewOnly()) { set('checking'); schedule('recheck', 50); } else set('conflict');
        return;
      }
      if (kind === 'older') {
        // The plan stored carries a planner's number and this send carried none or a lower one. A page of this build that had
        // not yet seen the number looks again and sends it; a page that knows less is told, in the service's own words.
        const there = error.detail.plan, m = there && there.meta && Number.isInteger(there.meta.m) ? there.meta.m : 0;
        if (m <= KNOWS && m > cloudKnows()) { st.cloud = there; set('checking'); schedule('recheck', 50); return; }
      }
      set('error', (error && error.message) || 'Cloud sync failed.');
    }
    /** One piece of work with the cloud at a time: a look, a send, an open. */
    function solo(work) {
      if (running) return running.then(() => solo(work));
      running = (async () => {
        st.busy = true;
        try { return await work(); }
        catch (error) { failed(error); return false; }
        finally { st.busy = false; running = null; emit(); if (again) { const r = again; again = null; schedule(r, 50); } }
      })();
      return running;
    }
    /** One look at the cloud, and whatever follows from it. */
    function run(reason) {
      if (!configured()) return Promise.resolve(info());
      if (running) { again = again || reason; return running.then(info); }
      if (reason === 'join' && st.status === 'joining' && busy() && (joins() || !overdue())) { schedule('join', timing.idle); return Promise.resolve(info()); }   // still busy: wait, without asking the cloud again
      if (reason === 'crew' && st.status === 'in-step' && busy()) {   // the crew's records wait for the page, without asking the cloud again
        schedule('crew', timing.idle);
        return Promise.resolve(info());
      }
      cancel(timer); timer = null;
      return solo(async () => {
          const mode = host.mode();
          if (mode === 'held') { st.day = null; set('held'); return; }   // what is turned on or off in the other window is not heard here
          // a change made here, while in step: straight to the conditional write, which says by itself if the cloud has moved
          if (reason === 'change' && cfg.base && st.status === 'in-step' && mode === 'plan' && !behind && host.key() !== cfg.key) { emit(); await push(cfg.base); st.tries = 0; return; }
          if (st.status === 'off' || st.status === 'signin') st.status = 'checking';
          emit();
          const from = cfg.url, remote = await call('GET', '/state');
          st.cloud = remote.plan || null; st.files = remote.files || null; st.checkedAt = Date.now(); st.tries = 0; noteVersion(remote, from);
          if (cfg.sent) {
            // A send was on its way when this browser last heard from the cloud. If the cloud holds that very send (saved by this
            // device, at that instant, of that length), its answer was lost: this browser is in step with it, and the plan to
            // compare with is fetched below. If the cloud holds anything else, or the plan here went on without it, that send is forgotten.
            const m = (st.cloud && st.cloud.meta) || {}, sent = cfg.sent;
            if (st.cloud && st.cloud.etag !== cfg.base && m.device === host.device() && m.savedAt === sent.savedAt && m.bytes === sent.bytes && !wentOn(sent)) { keep({ base: st.cloud.etag, key: sent.key, savedAt: sent.savedAt, line: sent.line || null, ...(sent.opened === undefined ? {} : { opened: sent.opened }), sent: null }); heardLate(sent); }
            else keep({ sent: null });
          }
          const moved = !!st.cloud && st.cloud.etag !== cfg.base;
          const dirty = mode === 'plan' && host.key() !== cfg.key && !(moved && crewOnly());
          if (!dirty) behind = false;   // the plan here is the very one that was noted
          const act = superseded() && st.cloud ? 'newer' : decide({ base: cfg.base || null, cloud: st.cloud && st.cloud.etag, dirty, sample: mode === 'sample', behind, invite: !!cfg.holdFirst });
          if (act === 'nothing') set('empty');
          else if (act === 'push-first') await push('none');
          else if (act === 'push') await push(cfg.base);
          else if (act === 'pull') { if (await pull('Before opening the plan from the cloud')) host.say(`Your plan was opened from the cloud: ${what(st.cloud)}.`); else set('newer'); }
          else if (act === 'in-step' && mode === 'plan' && joins() && (cfg.v || 0) >= 3 && cloudKnows() < KNOWS) await push(cfg.base);   // a device that joins says the planner's number at once: from then on a page that knows nothing of lines is refused, and this device can tell a whole plan from a change
          else if (act === 'in-step') { st.first = false; noteOpened(mode); await photosUp(st.files).catch(error => { st.photoNote = error.message; }); await ensureKept().catch(error => { st.keptNote = (error && error.message) || ''; }); set('in-step'); }
          else if ((act === 'newer' || act === 'conflict') && mode === 'plan' && joins() && !superseded() && await takeIn()) { /* joined and taken in, or waiting for the page to be idle */ }
          else if (act === 'conflict' && mode === 'plan' && itself() && st.apart && await standAside()) { /* the cloud's plan is open, or waits for the page to be idle */ }
          else if (act === 'newer') { if (!(await openNewer(reason === 'connect'))) set('newer'); }
          else { st.first = act === 'ask-first'; set('conflict'); }
          await crewIn();
      }).then(() => crewOut(reason === 'people')).then(() => { dayOut(reason === 'people'); historyOut(); }).then(info);   // what waits for a look, as Save now does, never waits for the page of jobs or the water records
    }
    const what = cloud => { const m = (cloud && cloud.meta) || {}; return `saved ${when(m.savedAt)}${m.label ? ` on ${m.label}` : ''}${Number.isFinite(m.plantings) ? `, ${m.plantings} plantings` : ''}`; };
    const when = iso => { const d = new Date(iso); if (!Number.isFinite(+d)) return 'at an unknown time'; const today = new Date().toDateString() === d.toDateString(); return `${today ? 'today' : d.toLocaleDateString([], { month: 'short', day: 'numeric' })} at ${clock(iso)}`; };
    function schedule(reason, ms) { cancel(timer); timer = later(() => { timer = null; run(reason); }, ms); }

    /** The plan has been changed here. Sent a few seconds after the last change, when in step; otherwise it waits for the choice. */
    function touch() {
      if (!configured() || st.status === 'conflict' || st.status === 'signin') return;
      if (st.status === 'newer' && !itself()) { if (host.mode() === 'plan' && host.key() !== cfg.key) { st.first = false; set('conflict'); } return; }
      schedule('change', timing.push);
    }
    /** Set the service up in this browser. The passphrase is sent once, for a token, and is not kept. */
    async function connect(url, passphrase, label, options) {
      const at = address(url);
      if (!at) throw problem('address', 'That is not an address the planner can use. It looks like https://lrf-plan-sync.your-name.workers.dev');
      if (!String(passphrase || '').length) throw problem('wrong', 'Type the passphrase.');
      let got;
      try { got = await call('POST', '/login', { at, token: null, body: JSON.stringify({ key: String(passphrase), name: String(label || '') }), headers: { 'content-type': 'application/json' } }); }
      catch (error) { if (error.kind === 'locked') st.until = error.detail && error.detail.until; throw error; }
      if (!got || typeof got.token !== 'string') throw problem('server', 'That address did not answer like the plan sync service.');
      return enter(at, got.token, label, options);
    }
    /** This browser holds a token for a farm: it is kept with the farm's address, and the plan there is looked at. */
    function enter(at, token, label, options) {
      const sameHome = cfg.url === at;
      if (cfg.out && !sameHome && host.mode() !== 'sample') throw problem('other', 'This device still holds another farm.');   // one that was closed is never sent to a second farm
      if (!sameHome) { st.cloud = null; st.checkedAt = 0; st.paused = null; st.day = null; st.chefOrigin = ''; st.river = ''; cfg = {}; behind = false; noted = false; }   // a plan kept for the other service stays under its own stamp, which is no longer the note's, until the next one replaces it
      keep({ url: at, token, out: null, label: String(label == null ? cfg.label || '' : label).trim().slice(0, 40) });
      const holds = sameHome ? cfg.holdFirst : options && options.invite && host.mode() === 'plan';   // signing in again to the same farm doesn't let go a plan that waits for a word
      keep({ holdFirst: holds ? true : null });
      st.until = null; st.status = 'checking'; st.loads = host.loads();
      return run('connect');
    }
    const home = (at, farm) => (farm.farm ? `${at}/f/${farm.farm}` : at);
    /** Signing in with a mailed code, at the address of the service and not of one farm. `at` is that address. */
    const byCode = {
      /** Whether the service can mail a code. One that can't be asked, or is older than this page, can't. */
      open: async at => (await byCode.ways(at)).open,
      /** @returns { open, google, passkey }: the ways in that the service offers this page. */
      ways: async at => { let said = {}; try { said = await call('GET', '/code', { at, token: null }) || {}; } catch (_) { said = {}; } return { open: said.open === true, google: said.google === true, passkey: said.passkey === true }; },
      /** @returns { ticket, until }, the same whether or not a farm has named that address. `invite`: a grower's own link { id, key }, which the code takes up. */
      send: (at, email, invite) => call('POST', '/code', { at, token: null, body: JSON.stringify({ email, invite }), headers: { 'content-type': 'application/json' } }),
      /** @returns { farms, start }: the farms the code opens, [{ farm, token }], farm '' for the one at the service's own address; a pass to start one, for a grower who was asked to; and `paused`, who paused the farm, where that is why none opens. */
      check: (at, ticket, code, name) => post('/code/check', { ticket, code, name }, at),
      /** What a farm holds, for someone who opens several: its plan's note, or null. */
      about: async (at, farm) => { try { return ((await call('GET', '/state', { at: home(at, farm), token: farm.token })).plan || {}).meta || null; } catch (_) { return null; } },
      /** A farm that has been opened. A plan of this browser's own is not sent there by itself. */
      enter: async (at, farm, label) => enter(home(at, farm), farm.token, label, { invite: true })
    };
    const post = (path, sent, at) => call('POST', path, { ...(at ? { at, token: null } : {}), body: JSON.stringify(sent), headers: { 'content-type': 'application/json' } });
    /** Google, and what the device itself knows its owner by. Each `check` answers as byCode.check does, and byCode.enter takes it from there. */
    const byGoogle = { ask: at => post('/google', {}, at), check: (at, ticket, code, name, invite) => post('/google/check', { ticket, code, name, invite }, at) };
    const byPasskey = { ask: at => post('/passkey', {}, at), check: (at, answer, name) => post('/passkey/check', { ...answer, name }, at) };
    const passkeys = { look: () => call('GET', '/passkeys'), start: () => post('/passkeys', { start: true }), add: made => post('/passkeys', { add: made }), remove: id => post('/passkeys', { remove: id }) };
    /** Who is on this farm, and the invitations that wait. */
    const people = {
      look: () => call('GET', '/signin'),
      add: email => post('/signin', { add: email }),
      remove: who => post('/signin', { remove: who }),
      /** `kind`: 'farm' for the whole farm, or a helper's 'jobs' or 'walk'. @returns the list with `invite`: { id, key }, the key told this once */
      async invite(name, kind, farm, by) {
        const list = await post('/signin', { invite: { name, kind, farm, by } });
        if (kind !== 'farm') {   // the day's jobs are there before the phone that opens them
          keep({ crewSent: null });
          await lookNow();
        }
        return list;
      },
      cancel: id => post('/signin', { cancel: id })
    };
    /** Whose device this is. A new address is theirs once the code mailed to it is typed. */
    const me = { look: () => call('GET', '/me'), name: name => post('/me', { name }), address: email => post('/me', { email }),
      async confirm(email, ticket, code, name) {
        const { url } = cfg, { token, ...said } = await post('/me', { email, ticket, code, name, device: cfg.label || '' });
        if (token && cfg.url === url) keep({ token });   // this sign-in was older than the records of devices
        return said;
      }
    };
    /** An invitation, at the address of the farm it is to: whose it is, and using it, which works once. @returns { farms } or, for a helper, { crew: { id, key } } */
    const joining = { look: (at, id, key) => post('/join', { id, key, look: true }, at), use: (at, id, key, name) => post('/join', { id, key, name }, at) };
    /** A farm of one's own, with the pass that signing in gave (`start`). @returns the farms, as byCode.check does */
    const startFarm = async (at, start, name, agreed, device) => (await post('/farm', { start, name, agreed, device }, at)).farms;
    /** The growers asked to try the planner, for whoever asks them. Each answers with the whole list; `id` is a row's own. */
    const growers = { look: () => call('GET', '/growers'), invite: name => post('/growers', { invite: { name } }), cancel: id => post('/growers', { cancel: id }), pause: id => post('/growers', { pause: id }), resume: id => post('/growers', { resume: id }),
      add: email => post('/growers', { add: email }), remove: email => post('/growers', { remove: email }),
      /** For the one who was asked: whose link this is, and who sent it. */
      asked: (at, link) => post('/grower', link, at) };
    /** What a guest's own planner tells whoever asked them to try it (js/guestlog.js). `look` says whether this is one: { guest, by }. */
    const guest = { look: () => call('GET', '/guest'), send: (batch, events) => call('POST', '/guest', { body: JSON.stringify({ batch, events }), headers: { 'content-type': 'application/json' }, keepalive: true }) };
    /** The devices signed in as this one is. */
    const devices = {
      look: () => call('GET', '/devices'),
      out: id => call('POST', '/devices', { body: JSON.stringify({ out: id }), headers: { 'content-type': 'application/json' } }),
      rename: name => call('POST', '/devices', { body: JSON.stringify({ name }), headers: { 'content-type': 'application/json' } })
    };
    /**
     * This very device is signed out, by the grower who holds it: the last change is sent first, and what could not be sent waits here, as on a
     * device signed out from elsewhere. Without a connection nothing happens: the service would go on taking this device's sign-in.
     */
    async function signOut() {
      const unsent = () => host.mode() === 'plan' && host.key() !== cfg.key;
      for (let turn = 0; turn < 2 && (running || unsent()); turn++) await run('change');
      try {
        const here = (await devices.look()).devices.find(d => d.here);   // a sign-in from before devices had records has none
        if (here) await devices.out(here.id);
      } catch (error) {
        if (error.kind !== 'signin' && error.kind !== 'paused') throw error;   // closed from elsewhere meanwhile, or paused: this device closes all the same
      }
      while (running) await running;
      cancel(timer);
      timer = null;
      keep({ token: null, out: true });
      set('signin', 'This device was signed out. Sign in again to go on.');
    }
    function disconnect() { st.chefOrigin = ''; st.paused = null; cancel(timer); timer = null; cfg = {}; if (!quiet()) store.set(null); behind = false; noted = false; forget(); Object.assign(st, { status: 'off', cloud: null, files: null, first: false, error: '', snoozed: null, tries: 0, day: null, dayNote: '' }); emit(); }
    const rename = label => { keep({ label: String(label || '').trim().slice(0, 40) }); emit(); };
    /** The user's answer to "which plan": the cloud's. */
    function openCloud() {
      if (!configured()) return Promise.resolve(false);
      return solo(async () => {
        const from = cfg.url, remote = await call('GET', '/state');
        st.cloud = remote.plan || null; st.files = remote.files || null; st.checkedAt = Date.now(); noteVersion(remote, from);
        if (!st.cloud) { set('empty'); return false; }
        const before = st.status, ok = await pull('Before opening the plan from the cloud');
        if (!ok) set(before === 'receiving' ? 'newer' : before);
        return ok;
      });
    }
    /** The user's answer to "which plan": this one. The cloud's is kept there as a snapshot first. */
    function keepMine() {
      if (!configured() || host.mode() !== 'plan') return Promise.resolve(false);
      if (!st.cloud) return cfg.holdFirst ? solo(() => push('none', true)) : Promise.resolve(false);
      return solo(() => push(st.cloud.etag, true));
    }
    const snooze = () => { if (st.cloud) st.snoozed = st.cloud.etag; emit(); };
    /** "Keep both, record by record" on this device, or "Ask me which plan to keep". Turned on, a plan that waits for the choice is joined at once. */
    function setJoin(on) {
      keep({ join: on ? true : null }); st.joinNote = ''; emit();
      return on && configured() ? run('join') : Promise.resolve(info());
    }
    /**
     * The app says the plan open here has just been written to the browser's storage. A note this page made while that plan was still on its way
     * there is now true of it, and so is that of a send with no answer yet: what is stored is the plan sent, or one made from it.
     */
    function saved() {
      const sent = cfg.sent && cfg.sent.stored === false && cfg.sent.savedAt !== began.sent ? cfg.sent : null;
      if (!sent && (!noted || cfg.stored !== false)) return;
      const s = stored();
      if (!s || !s.ok) return;
      if (sent) keep({ sent: { ...sent, stored: true } });
      if (noted && cfg.stored === false) keep({ n: s.n, stored: true });
    }

    // snapshots kept in the cloud beside the plan
    const snaps = async () => { const got = await call('GET', '/snaps'); return [...(got.snaps || []), ...(got.hours || [])]; };
    async function putSnap(id, meta, text) { const packed = await pack(text); await call('PUT', '/snap/' + id, { body: packed.bytes, headers: { 'x-lrf-meta': metaHeader({ ...meta, enc: packed.enc, device: host.device(), label: cfg.label || '' }) } }); return true; }
    const placeOf = kind => (['day', 'hour'].includes(kind) ? kind : 'snap');
    async function getSnap(kind, id) { const res = await call('GET', `/${placeOf(kind)}/${id}`, { raw: true }); return unpack(new Uint8Array(await res.arrayBuffer()), readMeta(res).enc); }
    const dropSnap = (kind, id) => call('DELETE', `/${placeOf(kind)}/${id}`);

    // who on the crew is let in on a phone of their own: the service keeps the list, and each key is told once
    async function lookNow() {
      while (running) await running;
      await run('people');
    }
    const crew = {
      list: () => call('GET', '/crew'),
      /** @returns { id, key }, once the plan is there for their phone to open, or can't be sent now. */
      async letIn(name, kind) {
        const got = await call('POST', '/crew', { body: JSON.stringify({ name, kind }), headers: { 'content-type': 'application/json' } });
        keep({ crewSent: null });   // with the last one taken off, maybe on another device, the service dropped the copies
        await lookNow();
        return got;
      },
      /** What somebody may do: { kind: 'jobs' or 'walk' }. Their phone goes by it from its next look. */
      change: (id, what) => call('PUT', '/crew/' + id, { body: JSON.stringify(what), headers: { 'content-type': 'application/json' } }),
      newKey: id => call('PUT', '/crew/' + id, { body: JSON.stringify({ link: true }), headers: { 'content-type': 'application/json' } }),
      async takeOff(id) {
        await call('DELETE', '/crew/' + id);
        await lookNow();
      }
    };

    // the page of jobs for the grower's own iPhone: its key is told once, and opens that page and nothing else
    const farmday = {
      look: () => call('GET', '/farmday'),
      /** Once no page is on its way. */
      ended: () => dayOut.ended(),
      /** Turned on, or given a new key, which ends the one before. @returns { url, key }, once the first page is there or can't be sent now. */
      async turnOn() {
        const { key } = await call('POST', '/farmday');
        keep({ daySent: null });
        await lookNow();
        await dayOut.ended();
        return { url: `${cfg.url}/farmday/mcp`, key };
      },
      async turnOff() {
        await call('DELETE', '/farmday');
        await lookNow();
      }
    };

    let listening = false;
    function start() {
      st.loads = host.loads();
      if (root.addEventListener && !listening) {
        listening = true;
        root.addEventListener('online', () => { if (configured()) run('online'); });
        if (root.document) root.document.addEventListener('visibilitychange', () => { if (root.document.visibilityState === 'visible' && configured() && Date.now() - st.checkedAt > timing.focus) run('focus'); });
        // while another device has saved today, a device that joins looks every minute, not every five; so does any while the crew can send
        const lively = () => { const m = (st.cloud && st.cloud.meta) || {}; return (!!st.crew && st.crew.people > 0) || (joins() && !!m.device && m.device !== host.device() && String(m.savedAt || '').slice(0, 10) === new Date().toISOString().slice(0, 10)); };
        if (root.setInterval) root.setInterval(() => { if (configured() && (!root.document || root.document.visibilityState === 'visible') && Date.now() - st.checkedAt > (lively() ? timing.near : timing.poll) * 0.9) run('poll'); }, Math.max(1000, Math.min(timing.poll, timing.near, 60000)));
      }
      if (!configured()) { emit(); return Promise.resolve(info()); }
      return run('start');
    }
    return { info, inStep, historyEnded: () => historyOut.ended(), linkService, riverEnabled: () => configured() && !!st.river && st.river === cfg.url, chefOrigin, ordersEnabled, chefBase, keptPlan, on: fn => listeners.push(fn), start, run, touch, saved, connect, byCode, byGoogle, byPasskey, passkeys, people, me, joining, startFarm, growers, guest, devices, signOut, disconnect, rename, openCloud, keepMine, snooze, setJoin, snaps, putSnap, getSnap, dropSnap, configured, when, describe: what, crew, farmday };
  }

  const api = { create, decide, address, pack, unpack, supported, timing, KEY, KNOWS };
  root.LRFSync = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);

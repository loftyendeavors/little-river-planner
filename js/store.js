/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — saving and loading the plan.
 *
 * Three places a plan can live, tried in this order:
 *   cloud   the page's own database (synced across devices, survives republish)
 *   device  this browser's localStorage (one device only)
 *   memory  nothing durable; the page still works for the session
 *
 * The cloud copy is split into parts so a small edit rewrites one small
 * document rather than the whole plan:
 *   plan/manifest   { rev, savedAt, session, parts:[names], buckets:{plantings:n, varieties:n} }
 *   plan/<part>     { json: "<JSON text>" }
 * Parts hold JSON text because the store limits documents to 256 KiB and
 * its own typing rules are stricter than a plan's records.
 *
 * The device copy is one text, written whole, and two windows of one browser share it. Two guards keep a window from
 * writing over what another has saved:
 *   one window holds the plan: the browser's lock "lrf-next:plan", asked for once as the page starts and held for the
 *   life of the page. A window without it only shows the plan. It can ask for the plan to be handed over (takeOver).
 *   a count beside the stored plan ("lrf-next:plan-n"), read with the plan and read again before every write. If it is
 *   not the one this window last read or wrote, another window has written since, and nothing is written here.
 * A window that writes nothing is read-only and says why (readOnly): 'window' another window holds the plan, 'moved' the
 * plan was handed to another window, 'changed' another window has written. Only a reload ends it.
 *
 * Each device save is also copied (text and count, in one transaction) into a browser database of its own ("lrf-next-plan").
 * The browser's small store (localStorage) stays the one the planner answers for; on start-up the larger copy is used only
 * to recover what the small one lost or fell behind on (such as a browser killed right after "Saved", #646), saying so to
 * the grower. Counts are compared so an older copy is never opened over a newer one; when unsure, both are kept and asked.
 *
 * On a farm that saves itself (options.itself) the copy also stands in for the small store when that has no room for the plan.
 * The plan is written to the database first, under the next count; only once it is there does a short mark take the place of the
 * small store's plan, so no older plan is left to be opened. The count moves last. So a page that ends anywhere between is known:
 *   the database holds nothing newer      the change was not saved, and the plan from before it opens
 *   a newer plan there, and no mark       that plan opens, and the mark is written
 *                                         (where the small store has gone on from another plan than it was made from, the grower is asked)
 *   the mark, and a count that is behind  the mark says which save it stands for: that plan opens, and the count follows
 * The mark is no plan: a page that knows nothing of it opens nothing and writes over nothing. A plan the mark stands for that the
 * database can't give back whole is held, like any stored plan that would not open. Every save tries the small store first, whose
 * write is done before the page can close, so a plan that fits again goes back there by itself.
 */
(function (root) {
  'use strict';

  const DEVICE_KEY = 'lrf-next:plan', COUNT_KEY = 'lrf-next:plan-n', LOCK = 'lrf-next:plan', PART_TARGET = 100000, LOAD_TIMEOUT_MS = 10000, AGAIN = 10, RETRY_MS = 1500;
  const PLAN_DB = 'lrf-next-plan';
  const PLAN_STORE = 'plan';
  const PLAN_KEY = 'current';
  const LEAD_KEY = 'lead';   // beside the plan: the count of the last one the database took in the small store's place
  const PLAN_DB_TIMEOUT_MS = 8000;
  const PLAN_DB_READ_TIMEOUT_MS = 2000;
  const HAND_OVER_MS = 9000;   // how long a window waits for the one that holds the plan to finish a write: a second longer than the write itself may take
  // Browser storage holds about 5 MiB a site (MDN, "Storage quotas and eviction criteria"); some browsers count it in two-byte
  // characters, so a plan of about 2.5 million characters can fill it. Past ROOM characters the page warns once; when a write is
  // refused for room, the save fails with FULL, which names the cause and the way out.
  const ROOM = 2000000;
  const FULL = 'This browser has no room left for the plan, so it is not saved here. Download a backup now (Take a copy, on the farm’s page), then keep the plan in a folder or in the cloud.';
  const isFull = error => !!error && (error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED' || error.code === 22 || error.code === 1014);
  /** What the small store holds while the database has the plan: which save it stands for, and the plan's year for js/putaway.js, which reads that before any database. */
  const markFor = (n, plan) => JSON.stringify({ lrfMoved: 'indexeddb', n, settings: { year: (plan && plan.settings && plan.settings.year) || null } });
  function markOf(text) {
    if (typeof text !== 'string' || !text.startsWith('{"lrfMoved"')) return null;
    try {
      const mark = JSON.parse(text);
      return mark.lrfMoved === 'indexeddb' && Number.isInteger(mark.n) ? mark : null;
    } catch (_) { return null; }
  }
  const SESSION = Math.random().toString(36).slice(2, 10);
  const BUCKETED = ['plantings', 'varieties'], WHOLE = ['gardens', 'beds', 'crops'];
  /** One large record cut into pieces of JSON text: seed stock and its change log grow with every count. */
  const CHUNKED = ['seedInventory'], CHUNK = 150000;
  const hash = s => { let x = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); } return x >>> 0; };
  const pad2 = n => String(n).padStart(2, '0');
  const timeout = (promise, ms, label) => Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error(label + ' timed out')), ms))]);

  /** Plan -> { name: jsonText } with stable part boundaries. */
  function toParts(core, bucketCounts) {
    const parts = {}, buckets = {};
    const base = {};
    for (const [key, value] of Object.entries(core)) if (!BUCKETED.includes(key) && !WHOLE.includes(key) && !CHUNKED.includes(key)) base[key] = value;
    parts.base = JSON.stringify(base);
    for (const key of WHOLE) parts[key] = JSON.stringify(core[key] || []);
    for (const key of BUCKETED) {
      const list = core[key] || [], size = JSON.stringify(list).length;
      // Keep the bucket count once chosen; grow it only when a bucket would get too big.
      const n = Math.max(bucketCounts[key] || 1, Math.ceil(size / PART_TARGET));
      const groups = Array.from({ length: n }, () => []);
      for (const item of list) groups[hash(item && item.id) % n].push(item);
      groups.forEach((group, i) => { parts[`${key}-${pad2(i)}`] = JSON.stringify(group); });
      buckets[key] = n;
      // Record order separately: buckets scramble it and the plan's lists are order-sensitive.
      parts[`${key}-order`] = JSON.stringify(list.map(item => item && item.id));
    }
    for (const key of CHUNKED) {
      if (core[key] === undefined) continue;
      const text = JSON.stringify(core[key]), n = Math.max(1, Math.ceil(text.length / CHUNK));
      for (let i = 0; i < n; i++) parts[`${key}-${pad2(i)}`] = text.slice(i * CHUNK, (i + 1) * CHUNK);
      buckets[key + 'Parts'] = n;
    }
    return { parts, buckets };
  }
  function fromParts(parts, buckets) {
    const core = JSON.parse(parts.base);
    for (const key of WHOLE) core[key] = JSON.parse(parts[key] || '[]');
    for (const key of BUCKETED) {
      const byId = new Map();
      for (let i = 0; i < (buckets[key] || 0); i++) for (const item of JSON.parse(parts[`${key}-${pad2(i)}`] || '[]')) byId.set(item.id, item);
      const order = JSON.parse(parts[`${key}-order`] || '[]');
      core[key] = order.map(id => byId.get(id)).filter(Boolean);
    }
    for (const key of CHUNKED) {
      const n = buckets[key + 'Parts'] || 0;
      if (n) core[key] = JSON.parse(Array.from({ length: n }, (_, i) => parts[`${key}-${pad2(i)}`] || '').join(''));
    }
    return core;
  }

  /** Why a read-only window does not save, as saveNow says it. */
  const ELSEWHERE = { window: 'The planner is open in another window of this browser, and the plan is saved from there.', moved: 'The plan is now being worked on in another window.', changed: 'The plan was changed in another window.' };

  function create(onStatus, options = {}) {
    let db = null, backend = 'memory', rev = 0, saved = {}, buckets = {}, dirty = null, saving = false, unsubscribe = null, failed = false, why = '';
    let timer = null, readOnly = '', count = 0, read = false, letGo = null, channel = null, given = null, size = 0;
    let heldRaw = null;
    let recovered = '';
    let moved = false;   // the small store holds the mark, and the database the plan
    let tried = 0;   // the highest count given to the database: a write that seemed to fail may still arrive there, and the next save is counted past it
    let gone = false;   // the plan is another window's now: a write that is still under way here changes nothing more
    let flushing = null, more = null;
    /** May the database take a plan the small store has no room for? Once it has one it goes on, signed in or not: there is no other way to save it. */
    const leads = () => { try { return moved || !!(options.itself && options.itself()); } catch (_) { return moved; } };
    const status = (state, detail) => onStatus && onStatus({ backend, state, detail: detail || '', size });
    /** From here on this window writes nothing. The first reason stands. */
    function stop(why) {
      if (readOnly) return;
      readOnly = why; clearTimeout(timer);
      status('elsewhere', why);
    }
    /** The count beside the stored plan. A stored plan with no count beside it reads as 0. */
    const countNow = () => { const n = Number(root.localStorage.getItem(COUNT_KEY)); return Number.isInteger(n) && n > 0 ? n : 0; };

    /**
     * Ask for the plan, once. Without the lock this window is read-only. With it, the lock is kept until the page ends or
     * hands the plan over. A browser without locks has no gate: there the count alone guards the plan.
     */
    function gate() {
      const locks = root.navigator && root.navigator.locks;
      if (!locks || typeof locks.request !== 'function') return Promise.resolve();
      return new Promise(resolve => {
        const started = Date.now();
        let settled = false;
        let retry = null;
        let wait = null;
        const go = () => {
          if (settled) return;
          settled = true;
          clearTimeout(wait);
          clearTimeout(retry);
          resolve();
        };
        // If the browser never answers, fail closed as a second window so two windows cannot write at once.
        wait = setTimeout(() => {
          if (settled) return;
          stop('window');
          go();
        }, 3000);
        // A page that is being reloaded can still hold the lock for a moment as the page after it starts. So a lock that is
        // not free is asked for again, for up to 1.5 s, before this window is taken to be a second one.
        let tries = 0;
        const ask = () => {
          if (settled) return;
          let asked;
          try {
            asked = locks.request(LOCK, { mode: 'exclusive', ifAvailable: true }, lock => {
              if (settled) return undefined;
              if (!lock && ++tries < AGAIN && Date.now() - started < RETRY_MS) {
                retry = setTimeout(ask, 150);
                return undefined;
              }
              if (!lock) { stop('window'); go(); return undefined; }
              return new Promise(done => { letGo = done; go(); });
            });
          } catch (_) { go(); return; }
          Promise.resolve(asked).then(
            () => { if (readOnly === 'moved' && channel) channel.postMessage('given'); },   // let go on request: the lock is free now, and the asking window is told
            () => { if (letGo || readOnly === 'moved') gone = true; if (letGo) { letGo = null; stop('moved'); } go(); });                    // taken from this window, or not allowed on this page (then there is no gate)
        };
        ask();
        listen();
      });
    }
    /** Windows of one browser talk here: 'take' asks the window that holds the plan to hand it over, 'saving' says it is still writing, 'given' says it has let go. */
    function listen() {
      if (channel || typeof root.BroadcastChannel !== 'function') return;
      try { channel = new root.BroadcastChannel(LOCK); } catch (_) { channel = null; return; }
      channel.onmessage = event => {
        if (event.data === 'take' && letGo) handOver();
        else if (event.data === 'given' && given) given();
        else if (event.data === 'saving' && more) more();
      };
    }
    /**
     * The window that holds the plan gives it up: what is waiting is written first, and nothing after. A write to the small store
     * is done at once. One to the database is waited for, and no change is taken here meanwhile.
     */
    function handOver() {
      clearTimeout(timer);
      if (dirty && !saving) flush();
      const done = letGo; letGo = null;
      const end = () => { gone = true; done(); };
      stop('moved');
      if (!saving) { end(); return; }
      if (channel) channel.postMessage('saving');
      let limit = null;
      Promise.race([flushing, new Promise(resolve => { limit = setTimeout(resolve, PLAN_DB_TIMEOUT_MS); })]).then(() => { clearTimeout(limit); end(); });
    }
    /**
     * Called in a window that only shows the plan: have the plan handed to this one. Resolves when the lock is free: given
     * up by its holder, or taken from it when it has not answered within 1.5 s (a page the browser has put to sleep), or has
     * not finished the write it said it was at. The page then reloads, and takes the lock as it starts.
     */
    function takeOver() {
      const locks = root.navigator && root.navigator.locks;
      if (!locks || typeof locks.request !== 'function') return Promise.resolve(true);
      return new Promise(resolve => {
        const end = () => { if (!given) return; given = more = null; resolve(true); };
        const steal = () => {
          if (!given) return;
          try { Promise.resolve(locks.request(LOCK, { mode: 'exclusive', steal: true }, () => { end(); return new Promise(() => {}); })).catch(end); } catch (_) { end(); }
        };
        given = end;
        listen();
        let wait = setTimeout(steal, 1500);
        more = () => {
          clearTimeout(wait);
          wait = setTimeout(steal, HAND_OVER_MS);
        };
        if (channel) channel.postMessage('take');
      });
    }

    async function connect() {
      try { db = root.claude && typeof root.claude.use === 'function' ? await timeout(root.claude.use('db'), LOAD_TIMEOUT_MS + 2000, 'Storage') : null; } catch (_) { db = null; }
      if (db) { backend = 'cloud'; return backend; }
      try { root.localStorage.setItem('lrf-next:probe', '1'); root.localStorage.removeItem('lrf-next:probe'); backend = 'device'; } catch (_) { backend = 'memory'; }
      if (backend === 'device') await gate();
      return backend;
    }

    /** @returns the saved plan, or null when nothing has been saved yet. */
    async function load() {
      if (backend === 'cloud') {
        const manifest = await timeout(db.doc('plan/manifest').get(), LOAD_TIMEOUT_MS, 'Loading the plan');
        if (!manifest.exists) return null;
        const info = manifest.data(), names = info.parts || [];
        const docs = await timeout(Promise.all(names.map(name => db.doc('plan/' + name).get())), LOAD_TIMEOUT_MS * 2, 'Loading the plan');
        const parts = {};
        docs.forEach((doc, i) => { if (!doc.exists) throw new Error(`The saved plan is incomplete (missing "${names[i]}").`); parts[names[i]] = doc.data().json; });
        rev = info.rev || 0; buckets = info.buckets || {}; saved = parts;
        return fromParts(parts, buckets);
      }
      if (backend === 'device') {
        return await loadDevice();
      }
      return null;
    }

    function watch(onRemoteChange) {
      if (backend !== 'cloud' || unsubscribe) return;
      try {
        unsubscribe = db.doc('plan/manifest').onSnapshot(snap => {
          if (!snap.exists || snap.metadata.hasPendingWrites) return;
          const info = snap.data();
          if (info.session !== SESSION && (info.rev || 0) > rev) onRemoteChange(info);
        }, () => { unsubscribe = null; });
      } catch (_) { unsubscribe = null; }
    }

    /** One write, retried once after a pause if the store says it is busy. */
    async function put(path, data) {
      try { await db.doc(path).set(data); }
      catch (error) {
        if (!error || !['resource_exhausted', 'unavailable'].includes(error.code)) throw error;
        await new Promise(resolve => setTimeout(resolve, 1800 + Math.random() * 600));
        await db.doc(path).set(data);
      }
    }
    async function writeCloud(core) {
      const next = toParts(core, buckets), names = Object.keys(next.parts);
      for (const name of names) {
        if (saved[name] === next.parts[name]) continue;
        await put('plan/' + name, { json: next.parts[name] });
      }
      for (const name of Object.keys(saved)) if (!(name in next.parts)) await db.doc('plan/' + name).delete();
      rev += 1;
      await put('plan/manifest', { schema: 1, rev, savedAt: new Date().toISOString(), session: SESSION, parts: names, buckets: next.buckets });
      saved = next.parts; buckets = next.buckets;
    }

    // Second copy of the device plan in IndexedDB (#597): written after localStorage succeeds, and consulted on start-up
    // only to recover what localStorage lost or fell behind on (#646). Any failure writing it changes nothing.
    let planDb = null;
    let copyOff = false;
    let copyWanted = null;
    let copying = false;

    function openPlanDb() {
      if (planDb) return planDb;
      let settled = false;
      let opening = null;
      opening = new Promise((resolve, reject) => {
        if (!root.indexedDB || typeof root.indexedDB.open !== 'function') {
          settled = true;
          reject(new Error('This browser keeps no database for the page.'));
          return;
        }
        const req = root.indexedDB.open(PLAN_DB, 1);
        const fail = error => {
          if (settled) return;
          settled = true;
          reject(error);
        };
        req.onupgradeneeded = () => {
          const conn = req.result;
          if (!conn.objectStoreNames || !conn.objectStoreNames.contains(PLAN_STORE)) {
            conn.createObjectStore(PLAN_STORE);
          }
        };
        req.onerror = () => fail(req.error || new Error('The plan copy could not be opened.'));
        req.onblocked = () => fail(new Error('The plan copy is in use by another tab.'));
        req.onsuccess = () => {
          const conn = req.result;
          if (settled || copyOff) {
            try { conn.close(); } catch (_) { /* already closed */ }
            return;
          }
          settled = true;
          conn.onversionchange = () => {
            try { conn.close(); } catch (_) { /* already closed */ }
            if (planDb === opening) planDb = null;
          };
          conn.onclose = () => {
            if (planDb === opening) planDb = null;
          };
          resolve(conn);
        };
      });
      planDb = opening;
      opening.catch(() => {
        if (planDb === opening) planDb = null;
      });
      return opening;
    }

    /** Wait for the copy database, or give up for this session if it does not answer in time. */
    function answeredPlanDb(promise, ms = PLAN_DB_TIMEOUT_MS) {
      let timerId = null;
      const limit = new Promise((_, reject) => {
        timerId = setTimeout(() => {
          copyOff = true;
          copyWanted = null;
          const was = planDb;
          planDb = null;
          if (was) {
            was.then(conn => {
              try { conn.close(); } catch (_) { /* already closed */ }
            }, () => {});
          }
          reject(new Error('The browser’s database did not answer.'));
        }, ms);
      });
      return Promise.race([promise, limit]).finally(() => clearTimeout(timerId));
    }

    /** Read `{ n, text, savedAt }` from `lrf-next-plan`, or null if absent, unreadable or timed out. `lead`: the database took this one in the small store's place, and `from` is the count that stood there then. */
    async function readPlanCopy(ms = PLAN_DB_READ_TIMEOUT_MS) {
      if (copyOff || !root.indexedDB || typeof root.indexedDB.open !== 'function') return null;
      try {
        const record = await answeredPlanDb((async () => {
          const opening = openPlanDb();
          const conn = await opening;
          if (copyOff) return null;
          if (conn.objectStoreNames && !conn.objectStoreNames.contains(PLAN_STORE)) return null;
          return new Promise((resolve, reject) => {
            let tx;
            try {
              tx = conn.transaction(PLAN_STORE, 'readonly');
            } catch (error) {
              if (planDb === opening) planDb = null;
              reject(error);
              return;
            }
            let value = null;
            let reqError = null;
            tx.oncomplete = () => resolve(value);
            tx.onerror = tx.onabort = () => reject(tx.error || reqError || new Error('The plan copy could not be read.'));
            try {
              const req = tx.objectStore(PLAN_STORE).get(PLAN_KEY);
              req.onsuccess = () => {
                value = req.result === undefined ? null : req.result;
              };
              req.onerror = () => {
                reqError = req.error;
              };
            } catch (error) {
              try { tx.abort(); } catch (_) { /* already over */ }
              reject(error);
            }
          });
        })(), ms);
        return record && typeof record === 'object' ? record : null;
      } catch (_) {
        return null;
      }
    }

    /** Parse text and verify it passes the plan guard's hold rules (without mutating start-up check counts). */
    function parseValidPlan(text) {
      if (typeof text !== 'string' || !text) return null;
      let parsed;
      try {
        parsed = JSON.parse(text);
      } catch (_) {
        return null;
      }
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
      if (root.LRFPlanShape && typeof root.LRFPlanShape.check === 'function') {
        const crops = root.LRFLibrary && root.LRFLibrary.crops;
        const found = root.LRFPlanShape.check(parsed, { crops });
        if (found.some(x => x.level === 'hold')) return null;
        return parsed;
      }
      if (root.LRFLibrary) return null;
      if (!Array.isArray(parsed.gardens) || !Array.isArray(parsed.beds) || !Array.isArray(parsed.plantings)) return null;
      return parsed;
    }

    function planSummary(plan, n, savedAt) {
      const plantings = Array.isArray(plan && plan.plantings) ? plan.plantings.length : 0;
      let done = 0;
      if (Array.isArray(plan && plan.plantings)) {
        for (const p of plan.plantings) {
          if (p && p.done && typeof p.done === 'object') done += Object.keys(p.done).length;
        }
      }
      const farm = String((plan && plan.settings && plan.settings.farm) || '').trim();
      const year = plan && plan.settings && plan.settings.year ? Number(plan.settings.year) : null;
      return { n, savedAt: savedAt || null, plantings, done, farm, year };
    }

    function smallTimestampMs(plan) {
      const mine = plan && plan.lrfNext;
      if (!mine || typeof mine !== 'object') return NaN;
      let best = NaN;
      for (const key of ['importedAt', 'startedAt', 'lastExport']) {
        const t = typeof mine[key] === 'string' ? Date.parse(mine[key]) : NaN;
        if (Number.isFinite(t) && (!Number.isFinite(best) || t > best)) best = t;
      }
      return best;
    }

    /** The small store's plan gives way to the mark, once the database holds save `n`. Where even the mark finds no room there is no plan there at all, and start-up finds the database's. */
    function markMoved(n, plan) {
      try { root.localStorage.setItem(DEVICE_KEY, markFor(n, plan)); }
      catch (_) { try { root.localStorage.removeItem(DEVICE_KEY); } catch (_) { /* an older plan under an older count: start-up opens the database's */ } }
      try { root.localStorage.setItem(COUNT_KEY, String(n)); } catch (_) { /* the mark says which save it stands for */ }
      count = countNow();
      takeDatabase();
    }
    let early = false;
    /** From here on the plan is in the database. A page that goes does not wait for it, so what is waiting is written at the first word of going, not only as the page is hidden. */
    function takeDatabase() {
      moved = true;
      if (early || !root.addEventListener) return;
      early = true;
      root.addEventListener('beforeunload', () => { if (moved) hidden(); });
    }

    /** Copy a recovered plan back into localStorage, keeping COUNT_KEY ahead of DEVICE_KEY and rolling back on refusal. Refused for room where the database may lead, the copy stays the plan. */
    function restoreToDevice(n, text) {
      const beforeCount = root.localStorage.getItem(COUNT_KEY);
      const beforeText = root.localStorage.getItem(DEVICE_KEY);
      try {
        root.localStorage.setItem(COUNT_KEY, String(n));
        root.localStorage.setItem(DEVICE_KEY, text);
        count = n;
        size = text.length;
        return { ok: true, full: false };
      } catch (error) {
        try {
          if (beforeCount === null) root.localStorage.removeItem(COUNT_KEY);
          else root.localStorage.setItem(COUNT_KEY, beforeCount);
          if (beforeText === null) root.localStorage.removeItem(DEVICE_KEY);
          else root.localStorage.setItem(DEVICE_KEY, beforeText);
        } catch (_) { /* best effort rollback */ }
        count = countNow();
        if (isFull(error) && leads()) {
          tried = n;
          markMoved(n, JSON.parse(text));
          size = text.length;
          return { ok: true, full: false };
        }
        return { ok: false, full: isFull(error) };
      }
    }

    /** Tell the grower that the plan was recovered from the browser's larger backup copy. */
    function sayRecovery(message, needBackup) {
      recovered = message;
      status('recovered', message);
      if (typeof options.say === 'function') {
        options.say(message, { needBackup: !!needBackup });
        return;
      }
      const show = () => {
        if (!root.LRFUI || typeof root.LRFUI.toast !== 'function') return;
        const action = needBackup && root.LRFApp && typeof root.LRFApp.exportBackup === 'function'
          ? { label: 'Backup', run: () => root.LRFApp.exportBackup() }
          : null;
        root.LRFUI.toast(message, action);
      };
      if (typeof root.setTimeout === 'function' && root.document && root.document.body) {
        root.setTimeout(show, 0);
      } else {
        show();
      }
    }

    function formatSavedAt(iso) {
      if (!iso) return '';
      const d = new Date(iso);
      if (!Number.isFinite(+d)) return '';
      try {
        return d.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
      } catch (_) {
        return String(iso).slice(0, 16);
      }
    }

    function formatSummary(sum) {
      if (!sum) return '';
      const parts = [];
      if (sum.farm) parts.push(sum.farm + (sum.year ? ` ${sum.year}` : ''));
      parts.push(`${sum.plantings} planting${sum.plantings === 1 ? '' : 's'}`);
      if (sum.done > 0) parts.push(`${sum.done} recorded task${sum.done === 1 ? '' : 's'}`);
      return parts.join(' · ');
    }

    function downloadCopyText(doc, text, filename) {
      try {
        const blob = new root.Blob([text], { type: 'application/json' });
        const url = root.URL.createObjectURL(blob);
        const a = doc.createElement('a');
        a.href = url;
        a.download = filename;
        doc.body.append(a);
        a.click();
        a.remove();
        root.setTimeout(() => root.URL.revokeObjectURL(url), 4000);
      } catch (_) { /* downloads not available in this view */ }
    }

    /**
     * When the two browser copies disagree and count comparison cannot prove which is newer, keep both untouched
     * and ask the grower which one to open. Returns 'copy', 'small' (only when readable), or 'hold'.
     */
    function askWhichCopy(info) {
      if (typeof options.ask === 'function') {
        return Promise.resolve(options.ask(info)).then(v => (v === 'copy' || (v === 'small' && info.small.readable) ? v : 'hold'), () => 'hold');
      }
      const doc = root.document;
      if (!doc || !doc.body || typeof doc.createElement !== 'function') {
        return Promise.resolve('hold');
      }
      return new Promise(resolve => {
        let done = false;
        const dialog = doc.createElement('dialog');
        dialog.className = 'dialog';
        dialog.dataset.hook = 'recover-dialog';
        dialog.setAttribute('aria-labelledby', 'lrfRecoverTitle');

        const finish = value => {
          if (done) return;
          done = true;
          try {
            if (dialog.open) dialog.close();
          } catch (_) { /* already closed */ }
          dialog.remove();
          resolve(value);
        };

        const title = doc.createElement('h2');
        title.id = 'lrfRecoverTitle';
        title.textContent = info.small.readable
          ? 'Two copies of the plan are in this browser'
          : 'Open the backup copy in this browser?';

        const lead = doc.createElement('p');
        if (info.reason === 'uncounted-small') {
          lead.textContent = 'This browser holds two different copies of the plan, and the smaller copy has no save count, so the planner cannot tell which is newer. Both copies are kept as they are until you choose.';
        } else if (info.reason === 'same-count-diff') {
          lead.textContent = `This browser holds two different copies of the plan under save #${info.copy.n}, so the planner cannot tell which is newer. Both copies are kept as they are until you choose.`;
        } else if (info.reason === 'small-newer-time') {
          lead.textContent = 'This browser holds two different copies of the plan whose counts and times disagree, so the planner cannot tell which is newer. Both copies are kept as they are until you choose.';
        } else if (info.reason === 'small-went-on') {
          lead.textContent = 'This browser holds two different copies of the plan, and each may hold changes that the other lacks. Both copies are kept as they are until you choose.';
        } else if (info.reason === 'small-missing-older-copy') {
          lead.textContent = `The smaller copy in this browser is missing after save #${info.small.n}, and the backup copy is older (save #${info.copy.n}). Both are kept as they are until you choose.`;
        } else {
          lead.textContent = `The smaller copy in this browser could not be opened, and the backup copy (save #${info.copy.n}) may not hold every recent change. Both are kept as they are until you choose.`;
        }

        const makeRow = (label, detailText, rawText, filename, dlHook) => {
          const row = doc.createElement('p');
          row.className = 'dlg-hint';
          const strong = doc.createElement('strong');
          strong.textContent = label + ': ';
          row.append(strong, doc.createTextNode(detailText));
          if (rawText) {
            const dl = doc.createElement('button');
            dl.type = 'button';
            dl.className = 'btn small';
            dl.dataset.hook = dlHook;
            dl.textContent = 'Download';
            dl.addEventListener('click', () => downloadCopyText(doc, rawText, filename));
            row.append(doc.createTextNode(' '), dl);
          }
          return row;
        };

        const smallLabel = info.small.n > 0 ? `Smaller copy (save #${info.small.n})` : 'Smaller copy (no save count)';
        const smallDetail = info.small.readable
          ? formatSummary(info.small.summary)
          : info.small.exists ? 'could not be opened' : 'missing';
        const copyWhen = formatSavedAt(info.copy.savedAt);
        const copyLabel = `Backup copy (save #${info.copy.n}${copyWhen ? `, ${copyWhen}` : ''})`;
        const copyDetail = formatSummary(info.copy.summary);

        const actions = doc.createElement('div');
        actions.className = 'dialog-actions';
        actions.style.flexWrap = 'wrap';

        const holdBtn = doc.createElement('button');
        holdBtn.type = 'button';
        holdBtn.className = 'btn';
        holdBtn.dataset.hook = 'recover-hold';
        holdBtn.autofocus = true;
        holdBtn.textContent = 'Keep both untouched';
        holdBtn.addEventListener('click', () => finish('hold'));
        actions.append(holdBtn);

        if (info.small.readable) {
          const smallBtn = doc.createElement('button');
          smallBtn.type = 'button';
          smallBtn.className = 'btn';
          smallBtn.dataset.hook = 'recover-small';
          smallBtn.textContent = 'Open smaller copy';
          smallBtn.addEventListener('click', () => finish('small'));
          actions.append(smallBtn);
        }

        const copyBtn = doc.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'btn primary';
        copyBtn.dataset.hook = 'recover-copy';
        copyBtn.textContent = `Open backup copy (save #${info.copy.n})`;
        copyBtn.addEventListener('click', () => finish('copy'));
        actions.append(copyBtn);

        dialog.append(
          title,
          lead,
          makeRow(smallLabel, smallDetail, info.small.text, 'plan-smaller-copy.json', 'recover-download-small'),
          makeRow(copyLabel, copyDetail, info.copy.text, 'plan-backup-copy.json', 'recover-download-copy'),
          actions
        );
        dialog.addEventListener('cancel', e => {
          e.preventDefault();
          finish('hold');
        });
        dialog.addEventListener('close', () => finish('hold'));
        doc.body.append(dialog);
        try {
          dialog.showModal();
        } catch (_) {
          finish('hold');
        }
      });
    }

    /** The plan the mark stands for, from the database: without a word when it is that save or a newer one, and otherwise held. */
    async function loadMoved(startCount, text, mark) {
      const copyOnly = root.LRFPutAway && root.LRFPutAway.on;   // a practice copy has no database of its own, and all the room it wants
      if (!copyOnly) takeDatabase();
      const copy = copyOnly ? await root.LRFPutAway.plan() : await readPlanCopy(PLAN_DB_TIMEOUT_MS);
      if (!readOnly && (countNow() !== startCount || root.localStorage.getItem(DEVICE_KEY) !== text)) {
        stop('changed');
        return loadDevice();
      }
      read = true;
      const n = copy && Number.isInteger(copy.n) ? copy.n : 0;
      const plan = copy && n >= mark.n ? parseValidPlan(copy.text) : null;
      tried = Math.max(n, mark.n);
      heldRaw = (copy && copy.text) || null;   // also where it opens: the page's own check may still hold it, and then it can be downloaded
      if (!plan) {
        throw new Error(!heldRaw ? 'the browser’s database did not give the plan back: reload the page to ask again' : n < mark.n ? 'the browser’s database holds an older plan than the last one saved' : 'the plan in the browser’s database is not whole');
      }
      size = copy.text.length;
      if (copyOnly) root.localStorage.setItem(DEVICE_KEY, copy.text);
      else if (!readOnly && n > startCount) markMoved(n, plan);
      return plan;
    }

    /**
     * Load the plan from localStorage, consulting lrf-next-plan only to recover what localStorage lost or fell behind on (#646).
     */
    async function loadDevice() {
      const startCount = countNow();
      const text = root.localStorage.getItem(DEVICE_KEY);
      count = startCount;
      heldRaw = null;
      recovered = '';
      moved = false;
      const mark = markOf(text);
      if (mark) return loadMoved(startCount, text, mark);
      if (readOnly) {
        read = true;
        return text ? JSON.parse(text) : null;
      }
      const movedWhileAsking = () => countNow() !== startCount || root.localStorage.getItem(DEVICE_KEY) !== text;
      const copy = await readPlanCopy();
      if (movedWhileAsking()) {
        stop('changed');
        const latest = root.localStorage.getItem(DEVICE_KEY);
        count = countNow();
        read = true;
        return latest ? JSON.parse(latest) : null;
      }
      const hasCopy = !!(copy && typeof copy === 'object' && typeof copy.text === 'string' && copy.text.length > 0);
      if (!hasCopy) {
        read = true;
        return text ? JSON.parse(text) : null;
      }
      const copyN = Number.isInteger(copy.n) && copy.n > 0 ? copy.n : 0;
      const hasSmall = typeof text === 'string' && text.length > 0;

      if (hasSmall && text === copy.text) {
        if (copyN > startCount) {
          const valid = parseValidPlan(text);
          if (valid) {
            try {
              root.localStorage.setItem(COUNT_KEY, String(copyN));
              count = copyN;
            } catch (_) { /* keep startCount if storage refuses */ }
            size = text.length;
            read = true;
            return valid;
          }
        }
        size = text.length;
        read = true;
        return JSON.parse(text);
      }

      const copyPlan = copyN > 0 ? parseValidPlan(copy.text) : null;
      if (copy.lead || leads()) tried = copyN;

      // The database had taken this plan, and the page ended before the small store said so: it is the last save, and nothing was lost.
      // Only while the small store has the plan it was made from: one opened and changed since, by a page the database did not answer, holds work that this one lacks.
      const last = !!copy.lead && (hasSmall ? startCount > 0 && startCount === copy.from && copyN > startCount : startCount === copy.from || startCount === copyN);
      if (copyPlan && last) {
        markMoved(copyN, copyPlan);
        size = copy.text.length;
        read = true;
        return copyPlan;
      }

      if (!copyPlan) {
        if (hasSmall) {
          read = true;
          return JSON.parse(text);
        }
        heldRaw = copy.text;
        read = true;
        if (root.LRFLibrary && !root.LRFPlanShape) {
          throw new Error('what is stored could not be checked (js/planshape.js is not loaded)');
        }
        throw new Error('The backup copy stored in this browser could not be opened.');
      }

      if (!hasSmall) {
        if (startCount === 0 || copyN >= startCount) {
          const restored = restoreToDevice(copyN, copy.text);
          const msg = restored.ok
            ? `Recovered your plan (save #${copyN}) from this browser’s backup copy because the smaller copy was missing.`
            : `Recovered your plan (save #${copyN}) from this browser’s backup copy, but browser storage could not keep it. Download a backup now.`;
          read = true;
          sayRecovery(msg, !restored.ok);
          return copyPlan;
        }
        const choice = await askWhichCopy({
          reason: 'small-missing-older-copy',
          small: { exists: false, readable: false, n: startCount, text: null, summary: null },
          copy: { exists: true, readable: true, n: copyN, text: copy.text, savedAt: copy.savedAt || null, summary: planSummary(copyPlan, copyN, copy.savedAt) }
        });
        if (choice === 'copy') {
          if (movedWhileAsking()) {
            stop('changed');
            read = true;
            throw new Error(ELSEWHERE.changed);
          }
          const restored = restoreToDevice(copyN, copy.text);
          const msg = restored.ok
            ? `Opened this browser’s backup copy (save #${copyN}).`
            : `Opened this browser’s backup copy (save #${copyN}), but browser storage could not keep it. Download a backup now.`;
          read = true;
          sayRecovery(msg, !restored.ok);
          return copyPlan;
        }
        heldRaw = copy.text;
        read = true;
        throw new Error(`The smaller copy in this browser is missing after save #${startCount}, and the older backup copy (save #${copyN}) was kept as it is. Reload to choose.`);
      }

      if (root.LRFLibrary && !root.LRFPlanShape) {
        read = true;
        return JSON.parse(text);
      }

      const smallPlan = parseValidPlan(text);
      if (!smallPlan) {
        if (startCount > 0 && copyN > startCount) {
          const restored = restoreToDevice(copyN, copy.text);
          const msg = restored.ok
            ? `Recovered a newer plan (save #${copyN}) from this browser’s backup copy because the smaller copy could not be opened.`
            : `Recovered a newer plan (save #${copyN}) from this browser’s backup copy, but browser storage could not keep it. Download a backup now.`;
          read = true;
          sayRecovery(msg, !restored.ok);
          return copyPlan;
        }
        const choice = await askWhichCopy({
          reason: 'small-unreadable',
          small: { exists: true, readable: false, n: startCount, text, summary: null },
          copy: { exists: true, readable: true, n: copyN, text: copy.text, savedAt: copy.savedAt || null, summary: planSummary(copyPlan, copyN, copy.savedAt) }
        });
        if (choice === 'copy') {
          if (movedWhileAsking()) {
            stop('changed');
            read = true;
            throw new Error(ELSEWHERE.changed);
          }
          const restored = restoreToDevice(copyN, copy.text);
          const msg = restored.ok
            ? `Opened this browser’s backup copy (save #${copyN}).`
            : `Opened this browser’s backup copy (save #${copyN}), but browser storage could not keep it. Download a backup now.`;
          read = true;
          sayRecovery(msg, !restored.ok);
          return copyPlan;
        }
        read = true;
        JSON.parse(text);
        throw new Error('The smaller copy stored in this browser could not be opened, and both copies were kept as they are.');
      }

      if (startCount > 0 && copyN < startCount) {
        size = text.length;
        read = true;
        return smallPlan;
      }

      const smallMs = smallTimestampMs(smallPlan);
      const copyMs = typeof copy.savedAt === 'string' ? Date.parse(copy.savedAt) : NaN;
      const smallNewerByTime = Number.isFinite(smallMs) && Number.isFinite(copyMs) && smallMs > copyMs;

      if (startCount > 0 && copyN > startCount && !smallNewerByTime && !copy.lead) {
        const restored = restoreToDevice(copyN, copy.text);
        const msg = restored.ok
          ? `Recovered a newer plan (save #${copyN}) from this browser’s backup copy (the smaller copy was at save #${startCount}).`
          : `Recovered a newer plan (save #${copyN}) from this browser’s backup copy, but browser storage could not keep it. Download a backup now.`;
        read = true;
        sayRecovery(msg, !restored.ok);
        return copyPlan;
      }

      const reason = startCount === 0 ? 'uncounted-small' : copyN === startCount ? 'same-count-diff' : copy.lead ? 'small-went-on' : 'small-newer-time';
      const choice = await askWhichCopy({
        reason,
        small: { exists: true, readable: true, n: startCount, text, summary: planSummary(smallPlan, startCount, null) },
        copy: { exists: true, readable: true, n: copyN, text: copy.text, savedAt: copy.savedAt || null, summary: planSummary(copyPlan, copyN, copy.savedAt) }
      });
      if (choice === 'copy') {
        if (movedWhileAsking()) {
          stop('changed');
          read = true;
          throw new Error(ELSEWHERE.changed);
        }
        const restored = restoreToDevice(copyN, copy.text);
        const msg = restored.ok
          ? `Opened this browser’s backup copy (save #${copyN}).`
          : `Opened this browser’s backup copy (save #${copyN}), but browser storage could not keep it. Download a backup now.`;
        read = true;
        sayRecovery(msg, !restored.ok);
        return copyPlan;
      }
      if (choice === 'small') {
        if (movedWhileAsking()) {
          stop('changed');
          read = true;
          throw new Error(ELSEWHERE.changed);
        }
        if (copyN >= startCount) {
          const nextN = copyN + 1;
          try {
            root.localStorage.setItem(COUNT_KEY, String(nextN));
            count = nextN;
          } catch (_) {
            count = countNow();
          }
        }
        size = text.length;
        read = true;
        return smallPlan;
      }
      read = true;
      throw new Error('Two different copies of the plan are in this browser, and both were kept as they are. Reload to choose which one to open.');
    }

    /**
     * Write `{ n, text, savedAt }` to `lrf-next-plan` in one transaction: a copy while `n` is still the stored count, a plan that
     * takes the small store's place (`lead`) while `n` is the last count given out and not yet the stored one. Where the
     * database may lead, a plan already there under a higher count is never written over: a window that slept, or a write that was given
     * up on, can still come after it.
     */
    async function writePlanCopy(record) {
      const opening = openPlanDb();
      const conn = await opening;
      if (record.lead && (record.n !== tried || countNow() >= record.n)) throw new Error('Another save has come after this one.');
      if (!record.lead && (copyOff || countNow() !== record.n)) return;
      return new Promise((resolve, reject) => {
        let tx;
        let reqError = null;
        try {
          tx = record.lead ? conn.transaction(PLAN_STORE, 'readwrite', { durability: 'strict' }) : conn.transaction(PLAN_STORE, 'readwrite');   // strict: on the disk before the small store's plan goes
        } catch (error) {
          if (planDb === opening) planDb = null;
          reject(error);
          return;
        }
        tx.oncomplete = () => resolve(true);
        tx.onerror = tx.onabort = () => reject(tx.error || reqError || new Error('The plan copy could not be written.'));
        try {
          const box = tx.objectStore(PLAN_STORE);
          const put = () => {
            try {
              const req = box.put(record, PLAN_KEY);
              req.onerror = () => { reqError = req.error; };
              if (record.lead) box.put(record.n, LEAD_KEY);
            } catch (error) {
              reqError = error;
              tx.abort();
            }
          };
          if (record.lead || leads()) {
            const ahead = box.get(LEAD_KEY);
            ahead.onsuccess = () => {
              if (!(ahead.result >= record.n + (record.lead ? 0 : 1))) { put(); return; }
              tried = Math.max(tried, ahead.result);
              if (record.lead) tx.abort();
            };
          } else put();
        } catch (error) {
          try { tx.abort(); } catch (_) { /* already over */ }
          reject(error);
        }
      });
    }

    /** Drain queued copy writes one at a time so an older save never overtakes a newer one. */
    function drainCopy() {
      if (copying || copyOff || !copyWanted) return;
      copying = true;
      (async () => {
        try {
          while (copyWanted && !copyOff) {
            const next = copyWanted;
            copyWanted = null;
            if (countNow() !== next.n) continue;
            await answeredPlanDb(writePlanCopy(next));
          }
        } catch (_) {
          // A failure in the second copy changes nothing: not the save line, not the count, no message.
        } finally {
          copying = false;
          if (copyWanted && !copyOff) drainCopy();
        }
      })();
    }

    function mirrorDevice(n, text) {
      if (copyOff || !root.indexedDB || typeof root.indexedDB.open !== 'function') return;
      copyWanted = { n, text, savedAt: new Date().toISOString() };
      drainCopy();
    }

    /** The count as it was before a write that was refused, unless another window has moved it since: then the next write sees that. */
    function uncount(before, from) {
      if (countNow() !== count) return;
      try {
        if (before === null) root.localStorage.removeItem(COUNT_KEY);
        else root.localStorage.setItem(COUNT_KEY, before);
      } catch (_) { /* the count stays moved, here as in the store */ }
      if (countNow() === from) count = from;
    }
    /**
     * One write of the plan to this browser's storage. The count is read again first: if it is not the one this window last
     * read or wrote, another window has written since, and nothing is written. The count is written before the plan: a page
     * that ends between the two leaves a moved count over an old plan, which only makes other windows stop, where the other
     * order could let a window write over a newer plan unseen. A plan that is refused puts the count back (uncount): nothing
     * new is stored, so nothing is counted (#592).
     */
    function writeDevice(text) {
      if (gone) return false;
      if (countNow() !== count) { stop('changed'); return false; }
      const before = root.localStorage.getItem(COUNT_KEY);
      const from = count, next = Math.max(count, tried) + 1;
      try {
        root.localStorage.setItem(COUNT_KEY, String(next));
        count = next;
        root.localStorage.setItem(DEVICE_KEY, text);
      } catch (error) {
        if (count !== from) uncount(before, from);
        if (!isFull(error)) throw error;
        const full = new Error(FULL);
        full.full = true;
        throw full;
      }
      size = text.length;
      moved = false;
      mirrorDevice(count, text);
      return true;
    }
    /** The database takes a plan the small store has no room for: false where another window has written or taken over meanwhile, and refused where it can't be kept there either. */
    async function leadDevice(core, text) {
      const n = tried = Math.max(count, tried) + 1;
      copyWanted = null;
      copyOff = false;   // a database that once did not answer is asked again: nothing else can keep this plan
      await answeredPlanDb(writePlanCopy({ n, text, savedAt: new Date().toISOString(), lead: true, from: count }));
      if (gone) return false;
      if (countNow() !== count) { stop('changed'); return false; }
      markMoved(n, core);
      size = text.length;
      return true;
    }
    /** What is waiting is written. The promise ends once nothing more is, also for who asks while a write is under way. */
    function flush() {
      if (held || readOnly || saving || !dirty) return flushing || Promise.resolve();
      const run = write();
      flushing = run;
      run.then(() => { if (flushing === run) flushing = null; });
      return run;
    }
    async function write() {
      saving = true;
      while (dirty) {
        const core = dirty; dirty = null;
        status('saving');
        try {
          if (backend === 'cloud') await writeCloud(core);
          else if (backend === 'device') {
            const text = JSON.stringify(core);
            let kept;
            try { kept = writeDevice(text); } catch (error) {
              if (!error.full || !leads()) throw error;
              try { kept = await leadDevice(core, text); } catch (_) { throw error; }   // no room in either: the cause is the small store's
            }
            if (!kept) { dirty = dirty || core; saving = false; return; }
          }
          failed = false;
        } catch (error) {
          failed = true; dirty = dirty || core; saving = false;
          why = String((error && (error.message || error.code)) || 'The plan could not be saved.');
          status('error', why);
          return;
        }
      }
      saving = false;
      status('saved');   // said once nothing is waiting or being written: whoever hears it can ask `pending` and be told no
    }
    /** Queue a save; bursts of edits collapse into one write. */
    function save(core) {
      dirty = core;
      if (readOnly) { status('elsewhere', readOnly); return; }
      if (held) { status('held'); return; }
      if (backend === 'memory') { status('unsaved'); return; }
      status('pending');
      clearTimeout(timer);
      timer = setTimeout(flush, moved ? 100 : 700);   // a page that closes does not wait for the database: that write begins as soon as a burst is over
    }
    const retry = () => { if (failed && dirty && !held) flush(); };
    // A stored plan that would not open is never written over by accident: while saving is held, nothing reaches the store.
    let held = false;
    const hold = () => { held = true; clearTimeout(timer); }, release = () => { held = false; };
    /** What is stored on this device, exactly as it is (for a plan that would not open). */
    const raw = () => {
      try {
        if (backend !== 'device') return null;
        const small = root.localStorage.getItem(DEVICE_KEY);
        return small !== null && !markOf(small) ? small : heldRaw;
      } catch (_) {
        return heldRaw;
      }
    };
    /** Save and wait for it. Throws if the plan could not be written. */
    async function saveNow(core) {
      clearTimeout(timer); dirty = core;
      if (held) { status('held'); throw new Error('The plan stored here could not be opened and is being kept as it is.'); }
      if (readOnly) { status('elsewhere', readOnly); throw new Error(ELSEWHERE[readOnly]); }
      if (backend === 'memory') { status('unsaved'); return; }
      await flush();
      if (readOnly) throw new Error(ELSEWHERE[readOnly]);
      if (failed) throw new Error('The plan could not be saved.');
    }
    // A save that is waiting is written as the page is hidden or put away: on a phone its timer may never fire again.
    const hidden = () => { if (backend !== 'memory' && dirty && !saving) { clearTimeout(timer); flush(); } };
    if (root.addEventListener) {
      root.addEventListener('pagehide', hidden);
      if (root.document && root.document.addEventListener) root.document.addEventListener('visibilitychange', () => { if (root.document.visibilityState === 'hidden') hidden(); });
      // Another window has written the plan or its count: this one stops at once, before another change is made in it. Only a
      // write this window has not read stops it: a page that is reloaded hears of the last write of the page before it, which
      // is the very plan it opened with, and a page that has not yet read the plan will read whatever is there.
      root.addEventListener('storage', event => { if (backend === 'device' && read && (event.key === DEVICE_KEY || event.key === COUNT_KEY || event.key === null) && (!event.storageArea || event.storageArea === root.localStorage) && countNow() !== count) stop('changed'); });
    }

    /** Large read-only text (the attic) kept beside the plan, in the cloud only. */
    const idb = mode => new Promise((resolve, reject) => {
      const open = root.indexedDB.open('lrf-next', 1);
      open.onupgradeneeded = () => open.result.createObjectStore('blobs');
      open.onerror = () => reject(open.error);
      open.onsuccess = () => { const tx = open.result.transaction('blobs', mode); tx.onerror = () => reject(tx.error); resolve(tx.objectStore('blobs')); };
    });
    const idbDo = (mode, run) => idb(mode).then(storeIn => new Promise((resolve, reject) => { const q = run(storeIn); q.onsuccess = () => resolve(q.result); q.onerror = () => reject(q.error); }));
    async function saveBlob(name, text, onProgress) {
      if (backend === 'device' && root.indexedDB) { await idbDo('readwrite', st => st.put(text, name)); if (onProgress) onProgress(1, 1); return true; }
      if (backend !== 'cloud') return false;
      // Pieces are sized by what they weigh once stored (quotes and backslashes are escaped), under the 256 KiB limit.
      const limit = 232000, encoder = new TextEncoder(), pieces = [];
      for (let at = 0; at < text.length;) {
        let size = Math.min(200000, text.length - at);
        while (size > 1000 && encoder.encode(JSON.stringify(text.slice(at, at + size))).length > limit) size = Math.floor(size * 0.85);
        pieces.push(text.slice(at, at + size)); at += size;
      }
      for (let i = 0; i < pieces.length; i++) {
        await put(`blob-${name}/part-${String(i).padStart(3, '0')}`, { i, text: pieces[i] });
        if (onProgress) onProgress(i + 1, pieces.length);
      }
      await put(`blob-${name}/manifest`, { n: pieces.length, length: text.length, savedAt: new Date().toISOString() });
      return true;
    }
    async function loadBlob(name) {
      if (root.LRFPutAway && root.LRFPutAway.on) return root.LRFPutAway.photo(name);   // a practice copy has no database: it may only read here
      if (backend === 'device' && root.indexedDB) { const text = await idbDo('readonly', st => st.get(name)); return typeof text === 'string' ? text : null; }
      if (backend !== 'cloud') return null;
      const manifest = await db.doc(`blob-${name}/manifest`).get();
      if (!manifest.exists) return null;
      const { n } = manifest.data(), parts = [];
      for (let i = 0; i < n; i++) {
        const doc = await db.doc(`blob-${name}/part-${String(i).padStart(3, '0')}`).get();
        if (!doc.exists) throw new Error('The stored backup data is incomplete.');
        parts.push(doc.data().text);
      }
      return parts.join('');
    }
    async function clearBlob(name) {
      if (backend === 'device' && root.indexedDB) { await idbDo('readwrite', st => st.delete(name)); return; }
      if (backend !== 'cloud') return;
      const manifest = await db.doc(`blob-${name}/manifest`).get();
      if (!manifest.exists) return;
      const data = manifest.data();
      const n = data && Number.isInteger(data.n) && data.n > 0 ? data.n : 0;
      await db.doc(`blob-${name}/manifest`).delete();
      for (let i = 0; i < n; i++) await db.doc(`blob-${name}/part-${String(i).padStart(3, '0')}`).delete();
    }

    return { room: ROOM, full: FULL, connect, load, save, saveNow, retry, hold, release, raw, get held() { return held; }, takeOver, get readOnly() { return readOnly; }, get count() { return count; }, get failing() { return failed ? why : ''; }, get recovered() { return recovered; }, watch, saveBlob, loadBlob, clearBlob, get backend() { return backend; }, get pending() { return !!dirty || saving; } };
  }

  root.LRFStore = { create, toParts, fromParts };
  if (typeof module === 'object' && module.exports) module.exports = root.LRFStore;
})(typeof self !== 'undefined' ? self : globalThis);

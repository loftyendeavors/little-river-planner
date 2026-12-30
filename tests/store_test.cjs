'use strict';
// Saving the plan in a browser with more than one window of the planner open (js/store.js), without a browser.
// The rules under test:
//   1. a count is kept beside the stored plan. It is read with the plan and read again before every write: if it has moved,
//      another window has written, and nothing is written. The count is written before the plan.
//   2. one window holds the plan (the browser's lock, asked for once as the page starts). A window without it writes nothing.
//      Asked to, the holder saves what is waiting, lets go, and writes nothing after. A holder that does not answer within
//      1.5 s has the lock taken from it.
//   3. a save that is waiting is written when the page is hidden.
//   4. on a farm that saves itself, a plan the small store has no room for goes to the database, and a mark takes its place. Wherever the
//      page ends on the way, the newest plan that was stored opens, and an older one never does.
// Each "window" is the store's own script run in a context of its own, with stand-ins for what a browser gives it: the storage
// and the lock are shared by the windows of one made-up browser, the timers are turned by hand.
// usage: node store_test.cjs <app-dir>
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const appDir = process.argv[2] || path.join(__dirname, '..');
const SRC = fs.readFileSync(path.join(appDir, 'js/store.js'), 'utf8');
const PLAN = 'lrf-next:plan', COUNT = 'lrf-next:plan-n';
const results = [], fail = [];
let ended = false;
const check = (name, ok, detail) => { results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail !== undefined && (!ok || process.env.VERBOSE) ? ' ' + JSON.stringify(detail).slice(0, 900) : ''}`); if (!ok) fail.push(name); };
// The report is printed as the process ends, whatever happened on the way: a line that throws is one failed line, not a silent stop.
process.on('exit', () => {
  if (!ended) check('the test ran to its end', false, 'it stopped before its last line');
  console.log(results.join('\n'));
  console.log(JSON.stringify({ passed: results.length - fail.length, of: results.length, failed: fail }));
  process.exitCode = fail.length ? 1 : 0;
});
process.on('uncaughtException', error => { check('the test ran to its end', false, String(error && error.stack || error).slice(0, 400)); ended = true; process.exit(1); });
process.on('unhandledRejection', error => { check('the test ran to its end', false, String(error && error.stack || error).slice(0, 400)); ended = true; process.exit(1); });

const turn = () => new Promise(resolve => setImmediate(resolve));
const settle = async () => { for (let i = 0; i < 6; i++) await turn(); };

/** One shared in-memory IndexedDB stand-in for a made-up browser, with fault modes for open, tx, quota, block and hang. */
function createFakeIdb() {
  const state = {
    dbs: new Map(),
    opens: [],
    writes: [],
    txStarts: [],
    mode: 'ok',
    heldOpens: [],
    heldTxs: [],
    lateOpens: [],
    copy() {
      const db = state.dbs.get('lrf-next-plan');
      const store = db && db.stores.get('plan');
      return store && store.has('current') ? JSON.parse(JSON.stringify(store.get('current'))) : null;
    },
    openConns(name = 'lrf-next-plan') {
      const db = state.dbs.get(name);
      return db ? [...db.conns].filter(c => !c.closed).length : 0;
    },
    versionChange(name = 'lrf-next-plan') {
      const db = state.dbs.get(name);
      if (!db) return;
      for (const conn of [...db.conns]) {
        if (!conn.closed && typeof conn.onversionchange === 'function') conn.onversionchange({});
      }
    },
    releaseOpen() {
      const list = state.heldOpens.splice(0);
      for (const fn of list) fn();
    },
    releaseTx() {
      const list = state.heldTxs.splice(0);
      for (const fn of list) fn();
    },
    deliverLate() {
      const list = state.lateOpens.splice(0);
      for (const fn of list) fn();
    },
    forWindow(winName, modeOverride) {
      const currentMode = () => (typeof modeOverride === 'function' ? modeOverride() : (modeOverride || state.mode));
      return {
        open(name, version = 1) {
          state.opens.push({ by: winName, name, version });
          const mode = currentMode();
          if (mode === 'throw-open') {
            throw Object.assign(new Error('The operation is insecure.'), { name: 'SecurityError' });
          }
          const req = { result: null, error: null, onupgradeneeded: null, onsuccess: null, onerror: null, onblocked: null };
          const makeConn = () => {
            let db = state.dbs.get(name);
            const fresh = !db;
            if (!db) {
              db = { stores: new Map(), conns: new Set() };
              state.dbs.set(name, db);
            }
            const conn = {
              name,
              closed: false,
              onversionchange: null,
              onclose: null,
              objectStoreNames: { contains: storeName => db.stores.has(storeName) },
              createObjectStore(storeName) {
                if (!db.stores.has(storeName)) db.stores.set(storeName, new Map());
              },
              close() {
                if (conn.closed) return;
                conn.closed = true;
                db.conns.delete(conn);
              },
              transaction(storeName, txMode = 'readonly') {
                state.txStarts.push({ by: winName, db: name, store: storeName, mode: txMode });
                const m = currentMode();
                if (conn.closed || m === 'throw-tx') {
                  throw Object.assign(new Error('The database connection is closing.'), { name: 'InvalidStateError' });
                }
                if (!db.stores.has(storeName)) {
                  throw Object.assign(new Error('No such object store.'), { name: 'NotFoundError' });
                }
                const staged = new Map();
                const tx = { error: null, oncomplete: null, onerror: null, onabort: null, aborted: false };
                let scheduled = false;
                const finish = () => {
                  if (scheduled) return;
                  scheduled = true;
                  const runMode = currentMode();
                  if (runMode === 'hang-tx') return;
                  const commit = () => {
                    if (tx.aborted) return;
                    if (runMode === 'quota' || runMode === 'abort-tx') {
                      const err = runMode === 'quota'
                        ? Object.assign(new Error('The quota has been exceeded.'), { name: 'QuotaExceededError' })
                        : Object.assign(new Error('Transaction aborted.'), { name: 'AbortError' });
                      tx.error = err;
                      tx.aborted = true;
                      if (tx.onerror) tx.onerror({ target: tx });
                      if (tx.onabort) tx.onabort({ target: tx });
                      return;
                    }
                    const backing = db.stores.get(storeName);
                    for (const [k, v] of staged.entries()) {
                      const cloned = JSON.parse(JSON.stringify(v));
                      backing.set(k, cloned);
                      state.writes.push({ by: winName, db: name, store: storeName, key: k, value: cloned });
                    }
                    if (tx.oncomplete) tx.oncomplete({ target: tx });
                  };
                  if (runMode === 'hold-tx') state.heldTxs.push(commit);
                  else setImmediate(commit);
                };
                tx.abort = () => {
                  if (tx.aborted) return;
                  tx.aborted = true;
                  setImmediate(() => { if (tx.onabort) tx.onabort({ target: tx }); });
                };
                tx.objectStore = sName => {
                  if (sName !== storeName) throw new Error('Object store not in transaction.');
                  return {
                    put(value, key) {
                      if (txMode !== 'readwrite') throw new Error('Read-only transaction.');
                      const putReq = { result: key, error: null, onsuccess: null, onerror: null };
                      staged.set(key, value);
                      if (currentMode() === 'quota') {
                        putReq.error = Object.assign(new Error('The quota has been exceeded.'), { name: 'QuotaExceededError' });
                        setImmediate(() => { if (putReq.onerror) putReq.onerror({ target: putReq }); });
                      }
                      finish();
                      return putReq;
                    },
                    get(key) {
                      const getReq = { result: undefined, error: null, onsuccess: null, onerror: null };
                      setImmediate(() => {
                        const backing = db.stores.get(storeName);
                        getReq.result = backing.has(key) ? JSON.parse(JSON.stringify(backing.get(key))) : undefined;
                        if (getReq.onsuccess) getReq.onsuccess({ target: getReq });
                      });
                      finish();
                      return getReq;
                    }
                  };
                };
                return tx;
              }
            };
            db.conns.add(conn);
            return { conn, fresh };
          };
          const succeed = () => {
            const { conn, fresh } = makeConn();
            req.result = conn;
            if (fresh && typeof req.onupgradeneeded === 'function') req.onupgradeneeded({ target: req });
            if (typeof req.onsuccess === 'function') req.onsuccess({ target: req });
          };
          if (mode === 'error-open') {
            setImmediate(() => {
              req.error = Object.assign(new Error('Internal error opening backing store.'), { name: 'UnknownError' });
              if (req.onerror) req.onerror({ target: req });
            });
          } else if (mode === 'blocked') {
            setImmediate(() => { if (req.onblocked) req.onblocked({ target: req }); });
            state.lateOpens.push(succeed);
          } else if (mode === 'hang-open') {
            state.lateOpens.push(succeed);
          } else if (mode === 'hold-open') {
            state.heldOpens.push(succeed);
          } else {
            setImmediate(succeed);
          }
          return req;
        }
      };
    }
  };
  return state;
}

/** One made-up browser: the storage, the lock, the channel and the database its windows share. `room`: how many characters a stored text may have. */
function browser({ locks = true, events = true, idb = true } = {}) {
  const b = { data: new Map(), writes: [], windows: [], room: Infinity, holder: null, asked: 0, locks, events, idb: idb ? createFakeIdb() : null };
  b.text = () => b.data.get(PLAN) ?? null;
  b.count = () => b.data.get(COUNT) ?? null;
  return b;
}
/** A window of that browser, with the store made and connected in it. `deaf`: it hears nothing the other windows say. */
async function open(b, name, { deaf = false, meanwhile = null, throttle = 0, hangLock = false, defer = false, idbMode = null, ask = null, say = null, skipLoad = false, itself = false } = {}) {
  const w = { name, now: 0, timers: [], listeners: {}, docListeners: {}, said: [], asked: 0, closed: false, known: false, deliverLock: null, prompts: [], notes: [] };
  const fire = (list, event) => { for (const fn of list || []) fn(event); };
  const RealDate = Date;
  class FakeDate extends RealDate {
    constructor(...args) { super(...(args.length ? args : [w.now])); }
    static now() { return w.now; }
  }
  const storage = {
    getItem: key => (b.data.has(key) ? b.data.get(key) : null),
    setItem: (key, value) => {
      if (w.closed) return;   // a page that has ended writes nothing more
      value = String(value);
      if (value.length > b.room) throw Object.assign(new Error('The quota has been exceeded.'), { name: 'QuotaExceededError' });
      const old = storage.getItem(key);
      b.data.set(key, value); b.writes.push({ by: name, key });
      if (b.endsAfter === key) w.close();
      if (b.events && old !== value) for (const other of b.windows) if (other !== w && !other.closed) fire(other.listeners.storage, { key, oldValue: old, newValue: value, storageArea: other.box.localStorage });
    },
    removeItem: key => { if (!w.closed) b.data.delete(key); }
  };
  const lockManager = {
    request(lockName, options, callback) {
      w.asked++; b.asked++;
      return new Promise((resolve, reject) => {
        const take = () => {
          const mine = { by: w, reject };
          b.holder = mine;
          Promise.resolve().then(() => callback({ name: lockName })).then(value => { if (b.holder === mine) b.holder = null; resolve(value); }, error => { if (b.holder === mine) b.holder = null; reject(error); });
        };
        if (hangLock && !options.steal) { w.deliverLock = take; return; }
        if (options.steal) { const was = b.holder; b.holder = null; if (was) was.reject(Object.assign(new Error('The lock was taken.'), { name: 'AbortError' })); take(); }
        else if (!b.holder) take();
        else if (options.ifAvailable) Promise.resolve().then(() => callback(null)).then(resolve, reject);
        else reject(new Error('this stand-in does not queue for a lock'));
      });
    }
  };
  class Channel {
    constructor(channelName) { this.name = channelName; this.onmessage = null; w.channels.push(this); }
    postMessage(data) { for (const other of b.windows) if (other !== w && !other.closed && !other.deaf) for (const c of other.channels) if (c.name === this.name) setImmediate(() => { if (c.onmessage) c.onmessage({ data }); }); }
  }
  w.channels = []; w.deaf = deaf;
  w.box = {
    Date: FakeDate,
    localStorage: storage, navigator: b.locks ? { locks: lockManager } : {}, BroadcastChannel: Channel,
    ...(b.idb ? { indexedDB: b.idb.forWindow(name, idbMode) } : {}),
    addEventListener: (type, fn) => { (w.listeners[type] = w.listeners[type] || []).push(fn); },
    document: { visibilityState: 'visible', addEventListener: (type, fn) => { (w.docListeners[type] = w.docListeners[type] || []).push(fn); } },
    setTimeout: (fn, ms) => { const t = { fn, due: w.now + (throttle > 0 ? Math.max(ms, throttle) : ms) }; w.timers.push(t); return t; },
    clearTimeout: t => { w.timers = w.timers.filter(x => x !== t); }
  };
  w.box.self = w.box;
  vm.runInNewContext(SRC, w.box, { filename: 'store.js' });
  /** Let time pass in this window: its timers that fall due fire, in order. */
  w.pass = async ms => { w.now += ms; for (let due; (due = w.timers.filter(t => t.due <= w.now).sort((x, y) => x.due - y.due)[0]);) { w.timers = w.timers.filter(t => t !== due); due.fn(); await settle(); } await settle(); };
  w.hide = () => { w.box.document.visibilityState = 'hidden'; fire(w.docListeners.visibilitychange, {}); };
  w.show = () => { w.box.document.visibilityState = 'visible'; fire(w.docListeners.visibilitychange, {}); };
  w.away = () => fire(w.listeners.pagehide, {});
  /** The page ends: what it held of the lock is free again, and it hears and says nothing more. */
  w.close = () => { w.closed = true; if (b.holder && b.holder.by === w) b.holder = null; };
  /** What this window has written of the plan and its count, in order. */
  w.wrote = () => b.writes.filter(x => x.by === name && (x.key === PLAN || x.key === COUNT)).map(x => x.key);
  b.windows.push(w);
  w.infos = [];
  const storeOpts = { itself: () => itself };
  if (ask) {
    storeOpts.ask = info => {
      w.prompts.push(info);
      return ask(info);
    };
  }
  if (say) {
    storeOpts.say = (msg, meta) => {
      w.notes.push({ msg, meta });
      return say(msg, meta);
    };
  }
  w.store = w.box.LRFStore.create(info => { w.infos.push(info); w.said.push(info.state + (info.detail ? ':' + info.detail : '')); }, storeOpts);
  // A window that finds the lock taken asks again for a moment before it gives up: time is let pass in it until it has its answer.
  w.connecting = w.store.connect().then(value => { w.known = true; return value; });
  await settle(); if (meanwhile) meanwhile(w);
  if (defer) return w;
  for (let i = 0; i < 12 && !w.known; i++) { await w.pass(150); }
  w.backend = await w.connecting;
  if (!skipLoad) w.plan = await w.store.load();
  return w;
}
function seedCopy(b, record) {
  if (!b.idb.dbs.has('lrf-next-plan')) {
    b.idb.dbs.set('lrf-next-plan', { stores: new Map([['plan', new Map()]]), conns: new Set() });
  }
  const store = b.idb.dbs.get('lrf-next-plan').stores.get('plan');
  if (record === null) store.delete('current');
  else store.set('current', JSON.parse(JSON.stringify(record)));
}
const plan = (n, word) => ({ plantings: Array.from({ length: n }, (_, i) => ({ id: `p-${i}` })), beds: [], gardens: [], word });
const refused = async promise => { try { await promise; return null; } catch (error) { return String(error && error.message); } };

(async () => {
  // ── the count beside the stored plan ──
  let b = browser({ locks: false, events: false });
  b.data.set(PLAN, JSON.stringify(plan(3, 'stored with no count')));
  let a = await open(b, 'one');
  check('a stored plan with no count beside it opens: no count reads as 0, and that is not a mismatch', a.backend === 'device' && a.plan && a.plan.word === 'stored with no count' && a.store.count === 0 && a.store.readOnly === '' && b.count() === null, [a.backend, a.store.count, a.store.readOnly]);
  b.writes.length = 0;
  await a.store.saveNow(plan(4, 'first save'));
  check('its first save here is taken, and writes the count 1', JSON.parse(b.text()).word === 'first save' && b.count() === '1' && a.store.count === 1, [b.count(), a.store.count]);
  check('the count is written before the plan', JSON.stringify(a.wrote()) === JSON.stringify([COUNT, PLAN]), a.wrote());
  a.store.save(plan(5, 'second save')); await a.pass(700);
  await a.store.saveNow(plan(6, 'third save'));
  check('each write moves the count by one, and the window that wrote goes on writing', b.count() === '3' && a.store.count === 3 && JSON.parse(b.text()).word === 'third save' && a.store.readOnly === '', [b.count(), a.store.readOnly]);
  check('“saved” is said once nothing is waiting: whoever hears it is told so', a.said[a.said.length - 1] === 'saved' && a.store.pending === false, a.said.slice(-3));

  // two windows that do not hear each other: only the count stands between them
  let c = await open(b, 'two');
  await a.store.saveNow(plan(7, 'from window one'));
  const kept = [b.text(), b.count()]; b.writes.length = 0;
  const why = await refused(c.store.saveNow(plan(2, 'from window two, which read an older count')));
  check('a moved count refuses the write', why !== null && /another window/.test(why) && c.store.readOnly === 'changed' && JSON.parse(b.text()).word === 'from window one', [why, c.store.readOnly, JSON.parse(b.text()).word]);
  check('a refused write leaves the stored text as it was', b.text() === kept[0] && b.count() === kept[1] && c.wrote().length === 0, [b.count(), kept[1], c.wrote()]);
  check('and the page is told: it says the plan was changed in another window', c.said.includes('elsewhere:changed') && c.store.pending === true, c.said);
  c.store.save(plan(2, 'again')); await c.pass(700); c.store.retry(); c.hide(); c.away(); await settle();
  const again = await refused(c.store.saveNow(plan(2, 'and again')));
  check('from then on that window writes nothing: not from its timer, a retry, the page hidden, or a save asked for outright', b.text() === kept[0] && b.count() === kept[1] && c.wrote().length === 0 && again !== null, [c.wrote(), again]);
  await a.store.saveNow(plan(8, 'window one carries on'));
  check('the window that holds the newest count carries on', JSON.parse(b.text()).word === 'window one carries on' && a.store.readOnly === '');
  // the queued save too: the 0.7 s timer goes through the same count
  c = await open(b, 'three');
  await a.store.saveNow(plan(9, 'one again'));
  c.store.save(plan(1, 'three, late')); await c.pass(700);
  check('a save from the timer is refused by a moved count like any other', c.store.readOnly === 'changed' && JSON.parse(b.text()).word === 'one again' && c.wrote().length === 0, [c.store.readOnly, c.wrote()]);

  // ── a write by another window is heard ──
  b = browser({ locks: false, events: true });
  a = await open(b, 'one'); c = await open(b, 'two');
  await a.store.saveNow(plan(3, 'one writes'));
  check('a write by another window stops this one at once, before another change is made in it', c.store.readOnly === 'changed' && c.said.includes('elsewhere:changed') && a.store.readOnly === '', [c.store.readOnly, a.store.readOnly]);
  b.writes.length = 0;
  c.store.save(plan(1, 'two, too late')); await c.pass(700);
  check('and it writes nothing after', c.wrote().length === 0 && JSON.parse(b.text()).word === 'one writes', c.wrote());
  let d = await open(b, 'three');
  a.box.localStorage.setItem('lrf-next:probe', '1'); a.box.localStorage.setItem('lrf-next:sync', '{}'); a.box.localStorage.setItem('some-other-key', 'x');
  check('a window is not stopped by what is written beside the plan and its count', d.store.readOnly === '' && a.store.readOnly === '', [d.store.readOnly]);

  // ── one window holds the plan ──
  b = browser();
  a = await open(b, 'one'); await a.store.saveNow(plan(4, 'held by one'));
  c = await open(b, 'two');
  check('the first window holds the plan; a second is read-only and says why', a.store.readOnly === '' && c.store.readOnly === 'window' && c.said.includes('elsewhere:window') && c.plan && c.plan.word === 'held by one', [a.store.readOnly, c.store.readOnly, c.said]);
  const text0 = [b.text(), b.count()]; b.writes.length = 0;
  c.store.save(plan(1, 'two')); await c.pass(700); c.hide(); c.show(); c.away(); c.store.retry(); await settle();
  const no = await refused(c.store.saveNow(plan(1, 'two, outright')));
  check('a read-only window writes nothing: a queued save, its timer, the page hidden, a save asked for outright', b.text() === text0[0] && b.count() === text0[1] && c.wrote().length === 0 && no !== null && /another window/.test(no), [c.wrote(), no]);
  await a.store.saveNow(plan(5, 'one, again')); a.store.save(plan(6, 'one, queued')); await a.pass(700);
  check('the lock is asked for once in a page that gets it, however often it saves; a page that finds it taken asks ten times over 1.5 s, and then no more', a.asked === 1 && c.asked === 10, [a.asked, c.asked]);
  // a reload: the page after hears, late, of the last write of the page before it
  {
    const br = browser(), first = await open(br, 'before'); await first.store.saveNow(plan(2, 'the last write before the reload')); first.close();
    const after = await open(br, 'after');
    for (const key of [COUNT, PLAN]) for (const fn of after.listeners.storage || []) fn({ key, storageArea: after.box.localStorage });
    check('a page told of a write it has already read is not stopped: the count beside the plan is the one it read', after.store.readOnly === '' && after.plan.word === 'the last write before the reload', [after.store.readOnly]);
    await after.store.saveNow(plan(3, 'and it saves'));
    check('and its next save is taken', JSON.parse(br.text()).word === 'and it saves', [br.count()]);
  }
  // a reload: the page before still holds the lock for a moment as the page after it starts
  {
    const br = browser(), first = await open(br, 'before the reload'); await first.store.saveNow(plan(2, 'saved before the reload'));
    const after = await open(br, 'after the reload', { meanwhile: () => first.close() });
    check('a page that starts while the page before it is still letting go of the lock gets it a moment later: it is not taken to be a second window', after.store.readOnly === '' && after.asked >= 2 && after.asked < 10 && after.plan.word === 'saved before the reload', [after.store.readOnly, after.asked]);
    await after.store.saveNow(plan(3, 'saved after the reload'));
    check('and it saves', JSON.parse(br.text()).word === 'saved after the reload' && br.count() === '2', [br.count()]);
  }

  // handing over
  a.store.save(plan(7, 'waiting in one when it was asked')); b.writes.length = 0;
  let done = false;
  c.store.takeOver().then(() => { done = true; });
  await settle();
  check('asked to hand the plan over, the holder writes at once what was waiting, lets go, and is read-only', done && JSON.parse(b.text()).word === 'waiting in one when it was asked' && a.store.readOnly === 'moved' && a.said.includes('elsewhere:moved') && b.holder === null, [done, JSON.parse(b.text()).word, a.store.readOnly, !!b.holder]);
  const text1 = [b.text(), b.count()]; b.writes.length = 0;
  a.store.save(plan(1, 'one, after letting go')); await a.pass(700); a.hide(); a.away(); a.store.retry(); await settle();
  const gone = await refused(a.store.saveNow(plan(1, 'one, outright')));
  check('after letting go it writes nothing: not from its timer, not when the page is hidden, not when asked outright', b.text() === text1[0] && b.count() === text1[1] && a.wrote().length === 0 && gone !== null, [a.wrote(), gone]);
  c.close();
  c = await open(b, 'two, reloaded');
  await c.store.saveNow(plan(8, 'two holds it now'));
  check('the window that asked takes the lock as it starts again, opens what the holder saved, and saves', c.store.readOnly === '' && c.plan.word === 'waiting in one when it was asked' && JSON.parse(b.text()).word === 'two holds it now' && a.store.readOnly === 'moved', [c.store.readOnly, c.plan.word]);

  // a holder that does not answer
  b = browser();
  a = await open(b, 'asleep', { deaf: true }); await a.store.saveNow(plan(3, 'saved by the one asleep'));
  c = await open(b, 'two');
  done = false; c.store.takeOver().then(() => { done = true; });
  await c.pass(1400);
  const early = done;
  await c.pass(100);
  check('a holder that does not answer within 1.5 s has the lock taken from it', !early && done && b.holder && b.holder.by === c && a.store.readOnly === 'moved', [early, done, a.store.readOnly]);
  const text2 = [b.text(), b.count()]; b.writes.length = 0;
  a.store.save(plan(1, 'the one asleep wakes')); await a.pass(700); a.hide(); a.away(); await settle();
  check('and writes nothing when it wakes', b.text() === text2[0] && b.count() === text2[1] && a.wrote().length === 0, a.wrote());

  // a browser without the lock
  b = browser({ locks: false, events: false });
  a = await open(b, 'one'); c = await open(b, 'two');
  await a.store.saveNow(plan(3, 'no lock: one'));
  const late = await refused(c.store.saveNow(plan(3, 'no lock: two')));
  check('a browser without the lock has no gate: both windows open for changes, and the count refuses the second write', a.asked === 0 && a.store.readOnly === '' && late !== null && c.store.readOnly === 'changed' && JSON.parse(b.text()).word === 'no lock: one', [a.store.readOnly, c.store.readOnly, late]);

  // ── the page is hidden ──
  b = browser();
  a = await open(b, 'one'); await a.store.saveNow(plan(3, 'before'));
  a.store.save(plan(4, 'changed just before the page was hidden')); a.hide();
  const hid = JSON.parse(b.text()).word;
  a.show(); a.store.save(plan(5, 'changed just before the page was put away')); a.away();
  check('a save that is waiting is written as the page is hidden or put away, without its timer', hid === 'changed just before the page was hidden' && JSON.parse(b.text()).word === 'changed just before the page was put away' && a.store.pending === false && a.now === 0, [hid, JSON.parse(b.text()).word]);
  b.writes.length = 0; a.hide(); a.away(); await a.pass(700);
  check('with nothing waiting, hiding the page writes nothing, and the timer that was waiting does not write a second time', a.wrote().length === 0, a.wrote());

  // ── a write the browser refuses ──
  b = browser();
  a = await open(b, 'one'); await a.store.saveNow(plan(3, 'fits'));
  const fits = b.text(); b.room = fits.length + 5;
  const full = await refused(a.store.saveNow(plan(400, 'too large for the room there is')));
  check('a write the browser refuses is said, stays waiting, and leaves the stored plan as it was', full !== null && b.text() === fits && a.store.pending === true && a.said.some(x => x.startsWith('error')) && a.store.readOnly === '', [full, a.store.pending, a.said.slice(-2)]);
  check('a write refused for room names the cause and the way out', /no room left/.test(a.store.full) && /Download a backup/.test(a.store.full) && a.said[a.said.length - 1] === 'error:' + a.store.full, a.said.slice(-1));
  check('a write refused for room leaves the count as it was, after a retry and as the page is hidden too', await (async () => {
    const seen = [b.count(), a.store.count];
    a.store.retry(); await settle(); seen.push(b.count(), a.store.count);
    a.hide(); a.show(); await settle(); seen.push(b.count(), a.store.count);
    return seen.every(n => Number(n) === 1);
  })(), [b.count(), a.store.count]);
  check('while saving fails the store says so, with the reason', a.store.failing === a.store.full, a.store.failing);
  b.room = Infinity; a.store.retry(); await settle();
  check('once a save goes through the store no longer says that saving fails, and the count has moved by one', a.store.failing === '' && Number(b.count()) === 2 && a.store.count === 2, [a.store.failing, b.count(), a.store.count]);
  check('and is written when there is room again', JSON.parse(b.text()).word === 'too large for the room there is' && a.store.pending === false && Number(b.count()) === a.store.count, [b.count(), a.store.count]);

  // another window writes in the moment between this window's count and its refused plan (a browser without locks, in two processes)
  b = browser({ locks: false, events: false });
  a = await open(b, 'one'); await a.store.saveNow(plan(3, 'both read this'));
  const put = a.box.localStorage.setItem;
  a.box.localStorage.setItem = (key, value) => {
    if (key !== PLAN) return put(key, value);
    b.data.set(COUNT, '7'); b.data.set(PLAN, JSON.stringify(plan(4, 'the other window’s')));
    throw Object.assign(new Error('The quota has been exceeded.'), { name: 'QuotaExceededError' });
  };
  await refused(a.store.saveNow(plan(400, 'too large')));
  a.box.localStorage.setItem = put; a.store.retry(); await settle();
  check('another window that writes while a refused count is put back keeps its count, and stops this one', b.count() === '7' && a.store.readOnly === 'changed' && JSON.parse(b.text()).word === 'the other window’s', [b.count(), a.store.readOnly]);

  // the very first write refused: no count was there, and none is left
  b = browser();
  a = await open(b, 'one'); b.room = 50;
  await refused(a.store.saveNow(plan(400, 'never fitted')));
  check('a first write refused for room leaves no count behind', b.count() === null && a.store.count === 0, [b.count(), a.store.count]);
  // two windows where the browser has no locks: a write by the other between a refused write and the next is still seen
  b = browser({ locks: false, events: false });
  a = await open(b, 'one'); await a.store.saveNow(plan(3, 'both read this'));
  const beside = await open(b, 'two');
  b.room = b.text().length + 5; await refused(a.store.saveNow(plan(400, 'too large')));
  b.room = Infinity; await beside.store.saveNow(plan(4, 'written by the other window'));
  a.store.retry(); await settle();
  check('a refused write does not hide another window’s write: the next one here stops and leaves it', a.store.readOnly === 'changed' && JSON.parse(b.text()).word === 'written by the other window', [a.store.readOnly, JSON.parse(b.text()).word]);

  b = browser();
  const sized = await open(b, 'sized');
  await sized.store.saveNow(plan(50, 'sized'));
  const last = sized.infos.filter(x => x.state === 'saved').pop();
  check('a save says how many characters the stored plan takes, for the warning as it nears the room', sized.store.room === 2000000 && !!last && last.size === b.text().length, [sized.store.room, last && last.size, b.text().length]);

  // ── a write refused for another reason is not called a full browser ──
  b = browser();
  const otherWin = await open(b, 'other');
  await otherWin.store.saveNow(plan(2, 'kept'));
  const real = otherWin.box.localStorage.setItem;
  otherWin.box.localStorage.setItem = (key, value) => { if (key === PLAN) throw Object.assign(new Error('The operation is insecure.'), { name: 'SecurityError' }); return real(key, value); };
  const other = await refused(otherWin.store.saveNow(plan(3, 'refused')));
  check('a write refused for another reason keeps its own words', other !== null && otherWin.said[otherWin.said.length - 1] === 'error:The operation is insecure.', otherWin.said.slice(-1));

  // ── throttled background tab and fail-closed lock timeout ──
  b = browser();
  await (await open(b, 'holder')).store.saveNow(plan(3, 'held'));
  const bg1 = await open(b, 'bg1', { throttle: 1000, defer: true });
  await bg1.pass(1000);
  const midAsked = bg1.asked;
  const midKnown = bg1.known;
  await bg1.pass(1000);
  if (bg1.known) await bg1.connecting;
  check('throttled background tab stops retrying after 1.5 s',
    !midKnown && midAsked === 2 && bg1.known && bg1.store.readOnly === 'window' && bg1.asked === 3,
    { midKnown, midAsked, known: bg1.known, readOnly: bg1.store.readOnly, asked: bg1.asked });

  const bg60 = await open(b, 'bg60', { throttle: 60000, defer: true });
  await bg60.pass(60000);
  const bg60BeforeSave = bg60.store.readOnly;
  if (bg60.known) await bg60.connecting;
  const beforeBg60 = b.text();
  const bg60Refused = await refused(bg60.store.saveNow(plan(1, 'bg60-clobber')));
  check('a deeply throttled background tab never becomes writable',
    bg60.known && bg60BeforeSave === 'window' && bg60.store.readOnly === 'window' && bg60Refused !== null && b.text() === beforeBg60,
    { known: bg60.known, bg60BeforeSave, readOnly: bg60.store.readOnly, bg60Refused });

  b = browser();
  const hung = await open(b, 'hung', { hangLock: true, defer: true });
  await hung.pass(3000);
  if (hung.known) await hung.connecting;
  const hungRefused = await refused(hung.store.saveNow(plan(1, 'hung-write')));
  const timedOutReadOnly = hung.known && hung.store.readOnly === 'window' && hungRefused !== null;
  hung.deliverLock();
  await settle();
  check('a lock that never answers fails closed',
    timedOutReadOnly && b.holder === null && hung.store.readOnly === 'window',
    { timedOutReadOnly, holder: !!b.holder, readOnly: hung.store.readOnly });

  // ── cloud clearBlob deletes manifest first, then removes every part-* document ──
  const docs = new Map();
  const deleteOrder = [];
  const fakeDb = {
    doc(key) {
      return {
        async get() {
          const has = docs.has(key);
          return { exists: has, data: () => (has ? JSON.parse(docs.get(key)) : undefined) };
        },
        async set(value) {
          docs.set(key, JSON.stringify(value));
        },
        async delete() {
          deleteOrder.push(key);
          docs.delete(key);
        }
      };
    }
  };
  const cw = await open(browser({ locks: false, events: false }), 'cloud', { defer: true });
  cw.box.TextEncoder = TextEncoder;
  cw.box.claude = { use: async () => fakeDb };
  const cStore = cw.box.LRFStore.create(() => {});
  const cBackend = await cStore.connect();
  const bigAttic = 'x'.repeat(450000);
  await cStore.saveBlob('attic', bigAttic);
  const savedKeys = [...docs.keys()].sort();
  const loadedAttic = await cStore.loadBlob('attic');
  await cStore.clearBlob('attic');
  const clearedKeys = [...docs.keys()];
  const reloadedAttic = await cStore.loadBlob('attic');
  check('cloud clearBlob deletes the manifest first and removes all part-* documents',
    cBackend === 'cloud'
    && savedKeys.length === 4
    && loadedAttic === bigAttic
    && clearedKeys.length === 0
    && deleteOrder[0] === 'blob-attic/manifest'
    && deleteOrder.length === 4
    && reloadedAttic === null,
    { cBackend, savedKeys, clearedKeys, deleteOrder, loadedOk: loadedAttic === bigAttic, reloadedAttic });

  // ── #597 & #646: second copy in IndexedDB (lrf-next-plan) and startup recovery ──
  {
    const br = browser();
    const first = await open(br, 'snap');
    const snapPlan = { ...plan(4, '4 trays of snapdragon sown'), nursery: { trays: 4, crop: 'snapdragon' } };
    await first.store.saveNow(snapPlan);
    await settle();
    const copy1 = br.idb.copy();
    const tx1 = br.idb.txStarts.filter(t => t.db === 'lrf-next-plan' && t.mode === 'readwrite');
    check('after an edit, the second copy in lrf-next-plan equals the stored plan, count and text, in one transaction',
      !!copy1
      && copy1.n === Number(br.count())
      && copy1.n === 1
      && copy1.text === br.text()
      && typeof copy1.savedAt === 'string'
      && tx1.length === 1
      && tx1[0].store === 'plan'
      && tx1[0].mode === 'readwrite',
      { copy1, count: br.count(), tx1 });

    first.store.save({ ...snapPlan, word: 'second edit' });
    await first.pass(700);
    await settle();
    const copy2 = br.idb.copy();
    check('later edits reuse the open copy database and update count and text together',
      br.idb.opens.length === 1
      && !!copy2
      && copy2.n === Number(br.count())
      && copy2.n === 2
      && copy2.text === br.text()
      && JSON.parse(copy2.text).word === 'second edit',
      { opens: br.idb.opens.length, copy2, count: br.count() });

    // normal reload when both stores agree opens localStorage with no recovery message
    first.close();
    const reloaded = await open(br, 'reloaded');
    await settle();
    const copyAfterReload = br.idb.copy();
    check('after a reload, the second copy still equals the stored plan, count and text',
      reloaded.plan && reloaded.plan.word === 'second edit'
      && reloaded.store.recovered === ''
      && !!copyAfterReload
      && copyAfterReload.n === Number(br.count())
      && copyAfterReload.text === br.text(),
      { loadedWord: reloaded.plan && reloaded.plan.word, recovered: reloaded.store.recovered, copyAfterReload, count: br.count() });
    reloaded.close();
  }

  // ── #646: recover what localStorage lost or fell behind on, never open older over newer, keep both and ask when unsure ──
  {
    // 1. Fresh profile SIGKILL: localStorage is empty (no plan, no count), lrf-next-plan holds n=2
    const br = browser();
    const killedPlan = {
      ...plan(4, 'lettuce sown + watered + soil test'),
      plantings: [{ id: 'p-0', done: { sow: { date: '2027-01-18' } } }, { id: 'p-1' }],
      lrfNext: { waterFeed: { reports: { 'r-1': { id: 'r-1' } }, labTests: [{ id: 'lab-1' }] } }
    };
    const killedText = JSON.stringify(killedPlan);
    seedCopy(br, { n: 2, text: killedText, savedAt: '2026-12-17T23:00:00.000Z' });
    const recovered = await open(br, 'after-kill', { skipLoad: true, say: () => {} });
    const recErr = await refused(recovered.store.load().then(p => { recovered.plan = p; }));
    check('when localStorage is empty, startup recovers the plan from lrf-next-plan, restores localStorage and says so',
      recErr === null
      && !!recovered.plan
      && recovered.plan.word === 'lettuce sown + watered + soil test'
      && recovered.store.count === 2
      && br.count() === '2'
      && br.text() === killedText
      && /Recovered your plan \(save #2\)/.test(recovered.store.recovered)
      && recovered.notes.length === 1
      && recovered.said.some(s => s.startsWith('recovered:')),
      { recErr, word: recovered.plan && recovered.plan.word, count: br.count(), storeCount: recovered.store.count, recovered: recovered.store.recovered });
    await recovered.store.saveNow(plan(5, 'edit after recovery'));
    await settle();
    check('saving after recovery advances the count from the recovered save without overwriting it with 1',
      recovered.store.count === 3
      && br.count() === '3'
      && JSON.parse(br.text()).word === 'edit after recovery'
      && br.idb.copy().n === 3
      && br.idb.copy().text === br.text(),
      { count: br.count(), copy: br.idb.copy() });
    recovered.close();
  }

  {
    // 2. Existing profile SIGKILL: localStorage rolled back to n=1 while lrf-next-plan holds n=2
    const br = browser();
    const oldPlan = { ...plan(3, 'yesterday save 1'), lrfNext: { startedAt: '2026-12-17T20:00:00.000Z' } };
    const newPlan = { ...plan(4, 'today save 2'), lrfNext: { startedAt: '2026-12-17T20:00:00.000Z' } };
    br.data.set(COUNT, '1');
    br.data.set(PLAN, JSON.stringify(oldPlan));
    seedCopy(br, { n: 2, text: JSON.stringify(newPlan), savedAt: '2026-12-17T21:00:00.000Z' });
    const w = await open(br, 'behind', { skipLoad: true, say: () => {} });
    const behindErr = await refused(w.store.load().then(p => { w.plan = p; }));
    check('when localStorage is behind by count, startup recovers the newer backup copy and says so',
      behindErr === null
      && !!w.plan
      && w.plan.word === 'today save 2'
      && w.store.count === 2
      && br.count() === '2'
      && JSON.parse(br.text()).word === 'today save 2'
      && /save #2/.test(w.store.recovered)
      && /save #1/.test(w.store.recovered),
      { behindErr, word: w.plan && w.plan.word, count: br.count(), recovered: w.store.recovered });
    w.close();
  }

  {
    // 3. Small store missing text with equal count (split write before flush): recovers copy at same count
    const br = browser();
    const copyPlan = plan(3, 'copy at n=3');
    br.data.set(COUNT, '3');
    seedCopy(br, { n: 3, text: JSON.stringify(copyPlan), savedAt: '2026-12-17T21:00:00.000Z' });
    const w = await open(br, 'missing-same-n', { skipLoad: true, say: () => {} });
    const sameErr = await refused(w.store.load().then(p => { w.plan = p; }));
    check('when localStorage lost the plan text at the same count as lrf-next-plan, startup recovers it and says so',
      sameErr === null && !!w.plan && w.plan.word === 'copy at n=3' && w.store.count === 3 && br.count() === '3' && br.text() === JSON.stringify(copyPlan) && /save #3/.test(w.store.recovered),
      { sameErr, word: w.plan && w.plan.word, count: br.count(), recovered: w.store.recovered });
    w.close();
  }

  {
    // 4. Never open an older copy over a newer small store (lsCount > copy.n)
    const br = browser();
    const newerText = JSON.stringify(plan(6, 'newer in small store'));
    const olderText = JSON.stringify(plan(2, 'older in backup copy'));
    br.data.set(COUNT, '5');
    br.data.set(PLAN, newerText);
    seedCopy(br, { n: 4, text: olderText, savedAt: '2026-12-17T20:00:00.000Z' });
    let asked = false;
    const w = await open(br, 'newer-small', { ask: () => { asked = true; return 'copy'; }, say: () => {} });
    check('an older backup copy is never opened over a newer small store',
      !asked
      && !!w.plan
      && w.plan.word === 'newer in small store'
      && w.store.count === 5
      && w.store.recovered === ''
      && br.text() === newerText
      && br.count() === '5',
      { asked, word: w.plan && w.plan.word, count: br.count(), recovered: w.store.recovered });
    w.close();
  }

  {
    // 5. Identical plan text in both stores with missing COUNT_KEY aligns count quietly without asking
    const br = browser();
    const sameText = JSON.stringify(plan(3, 'identical text'));
    br.data.set(PLAN, sameText);
    seedCopy(br, { n: 3, text: sameText, savedAt: '2026-12-17T20:00:00.000Z' });
    let asked = false;
    const w = await open(br, 'same-text', { ask: () => { asked = true; return 'hold'; } });
    check('when both stores hold byte-for-byte identical text and localStorage lacked a count, startup aligns the count without asking',
      !asked && !!w.plan && w.plan.word === 'identical text' && w.store.count === 3 && br.count() === '3' && w.store.recovered === '',
      { asked, count: br.count(), storeCount: w.store.count, recovered: w.store.recovered });
    w.close();
  }

  {
    // 6. Unsure: uncounted small store vs different valid backup copy -> keep both and ask (test hold/default, small, copy)
    const br = browser();
    const smallText = JSON.stringify(plan(3, 'uncounted small plan'));
    const copyText = JSON.stringify(plan(5, 'backup copy n=4'));
    br.data.set(PLAN, smallText);
    seedCopy(br, { n: 4, text: copyText, savedAt: '2026-12-17T20:00:00.000Z' });
    // default (no ask hook) fails closed and keeps both untouched
    const wDefault = await open(br, 'uncounted-default', { skipLoad: true });
    const errDefault = await refused(wDefault.store.load());
    check('when unsure (uncounted small store vs different backup copy) and unanswered, both copies are kept untouched and load holds',
      errDefault !== null && /kept as they are/.test(errDefault) && br.text() === smallText && br.count() === null && br.idb.copy().n === 4 && br.idb.copy().text === copyText,
      { errDefault, count: br.count(), copyN: br.idb.copy().n });
    wDefault.close();

    // explicit hold keeps both untouched
    const wHold = await open(br, 'uncounted-hold', { skipLoad: true, ask: () => 'hold' });
    const errHold = await refused(wHold.store.load());
    check('choosing keep both untouched leaves localStorage and lrf-next-plan untouched',
      errHold !== null && wHold.prompts.length === 1 && wHold.prompts[0].reason === 'uncounted-small' && br.text() === smallText && br.count() === null && br.idb.copy().text === copyText,
      { errHold, prompts: wHold.prompts.map(p => p.reason) });
    wHold.close();

    // choosing small opens small plan, leaves backup copy untouched, and advances COUNT_KEY past copyN so copy never resurrects
    const wSmall = await open(br, 'uncounted-small-pick', { ask: () => 'small' });
    const afterSmallCopy = br.idb.copy();
    wSmall.close();
    let askedAgain = false;
    const wSmallReload = await open(br, 'uncounted-small-reload', { skipLoad: true, ask: () => { askedAgain = true; return 'hold'; } });
    const reloadErr = await refused(wSmallReload.store.load().then(p => { wSmallReload.plan = p; }));
    check('choosing the smaller copy opens it, keeps the backup copy untouched and advances the count past it',
      wSmall.plan && wSmall.plan.word === 'uncounted small plan'
      && wSmall.store.count === 5
      && br.count() === '5'
      && afterSmallCopy.n === 4 && afterSmallCopy.text === copyText
      && !askedAgain && reloadErr === null
      && wSmallReload.plan && wSmallReload.plan.word === 'uncounted small plan',
      { smallCount: wSmall.store.count, brCount: br.count(), askedAgain, reloadErr, reloadWord: wSmallReload.plan && wSmallReload.plan.word });
    wSmallReload.close();

    // choosing copy restores backup copy into localStorage and says so
    const brCopy = browser();
    brCopy.data.set(PLAN, smallText);
    seedCopy(brCopy, { n: 4, text: copyText, savedAt: '2026-12-17T20:00:00.000Z' });
    const wCopy = await open(brCopy, 'uncounted-copy-pick', { ask: () => 'copy', say: () => {} });
    check('choosing the backup copy when asked restores it to localStorage and says so',
      wCopy.prompts.length === 1 && wCopy.plan && wCopy.plan.word === 'backup copy n=4' && brCopy.count() === '4' && brCopy.text() === copyText && /save #4/.test(wCopy.store.recovered),
      { word: wCopy.plan && wCopy.plan.word, count: brCopy.count(), recovered: wCopy.store.recovered });
    wCopy.close();
  }

  {
    // 7. Unsure: same count, different text -> keep both and ask
    const br = browser();
    const smallText = JSON.stringify(plan(3, 'same-count small'));
    const copyText = JSON.stringify(plan(4, 'same-count backup'));
    br.data.set(COUNT, '3');
    br.data.set(PLAN, smallText);
    seedCopy(br, { n: 3, text: copyText, savedAt: '2026-12-17T20:00:00.000Z' });
    const wHold = await open(br, 'same-n-hold', { skipLoad: true, ask: () => 'hold' });
    const err = await refused(wHold.store.load());
    wHold.close();
    const wPick = await open(br, 'same-n-copy', { ask: () => 'copy', say: () => {} });
    check('same count with different text keeps both and asks instead of guessing',
      err !== null
      && wHold.prompts.length === 1
      && wHold.prompts[0].reason === 'same-count-diff'
      && wPick.plan && wPick.plan.word === 'same-count backup'
      && br.text() === copyText
      && br.count() === '3',
      { err, reason: wHold.prompts[0] && wHold.prompts[0].reason, picked: wPick.plan && wPick.plan.word });
    wPick.close();
  }

  {
    // 8. Unsure: localStorage missing plan text, COUNT_KEY (5) > copy.n (4) -> older copy is NOT auto-opened
    const br = browser();
    const olderCopyText = JSON.stringify(plan(3, 'older backup save 4'));
    br.data.set(COUNT, '5');
    seedCopy(br, { n: 4, text: olderCopyText, savedAt: '2026-12-17T20:00:00.000Z' });
    const wHold = await open(br, 'missing-older-hold', { skipLoad: true, ask: () => 'hold' });
    const err = await refused(wHold.store.load());
    const rawHeld = wHold.store.raw();
    wHold.close();
    const wOpen = await open(br, 'missing-older-open', { ask: () => 'copy', say: () => {} });
    check('when localStorage lost the plan and the backup copy has an older count, startup asks instead of silently opening an older copy',
      err !== null
      && wHold.prompts.length === 1
      && wHold.prompts[0].reason === 'small-missing-older-copy'
      && rawHeld === olderCopyText
      && wOpen.plan && wOpen.plan.word === 'older backup save 4'
      && wOpen.store.count === 4
      && br.count() === '4',
      { err, reason: wHold.prompts[0] && wHold.prompts[0].reason, count: br.count(), storeCount: wOpen.store.count });
    wOpen.close();
  }

  {
    // 9. Unsure: small store has a newer importedAt timestamp than copy.savedAt even though copy.n > lsCount
    const br = browser();
    const newerImported = { ...plan(3, 'fresh import'), lrfNext: { importedAt: '2026-12-18T12:00:00.000Z' } };
    const staleCopy = { ...plan(4, 'stale high-n copy'), lrfNext: { startedAt: '2026-12-10T12:00:00.000Z' } };
    br.data.set(COUNT, '1');
    br.data.set(PLAN, JSON.stringify(newerImported));
    seedCopy(br, { n: 10, text: JSON.stringify(staleCopy), savedAt: '2026-12-15T12:00:00.000Z' });
    const wHold = await open(br, 'time-conflict', { skipLoad: true, ask: () => 'hold' });
    const err = await refused(wHold.store.load());
    check('a small store imported after the backup copy was saved is not silently overwritten even if the backup count is higher',
      err !== null && wHold.prompts.length === 1 && wHold.prompts[0].reason === 'small-newer-time' && JSON.parse(br.text()).word === 'fresh import' && br.count() === '1',
      { err, reason: wHold.prompts[0] && wHold.prompts[0].reason, word: JSON.parse(br.text()).word });
    wHold.close();
  }

  {
    // 10. Small store unreadable + valid backup copy: auto-recovers only when copy.n > lsCount; asks when copy.n <= lsCount
    const br1 = browser();
    br1.data.set(COUNT, '2');
    br1.data.set(PLAN, '{cut-short');
    seedCopy(br1, { n: 3, text: JSON.stringify(plan(4, 'valid save 3')), savedAt: '2026-12-17T21:00:00.000Z' });
    const w1 = await open(br1, 'corrupt-older', { say: () => {} });
    w1.close();

    const br2 = browser();
    br2.data.set(COUNT, '3');
    br2.data.set(PLAN, '{cut-short');
    seedCopy(br2, { n: 3, text: JSON.stringify(plan(4, 'same-count valid')), savedAt: '2026-12-17T21:00:00.000Z' });
    const w2 = await open(br2, 'corrupt-same', { skipLoad: true, ask: () => 'hold' });
    const err2 = await refused(w2.store.load());
    w2.close();
    check('a corrupt small store auto-recovers a strictly newer backup copy, and asks when the backup copy is not newer',
      w1.plan && w1.plan.word === 'valid save 3' && br1.count() === '3' && /save #3/.test(w1.store.recovered)
      && err2 !== null && w2.prompts.length === 1 && w2.prompts[0].reason === 'small-unreadable' && br2.text() === '{cut-short',
      { w1Word: w1.plan && w1.plan.word, err2, reason2: w2.prompts[0] && w2.prompts[0].reason });
  }

  {
    // 11. Damaged backup copy in lrf-next-plan: ignored when localStorage is valid; held (never overwritten) when localStorage is empty
    const brValid = browser();
    brValid.data.set(COUNT, '2');
    brValid.data.set(PLAN, JSON.stringify(plan(3, 'good small plan')));
    seedCopy(brValid, { n: 5, text: '{corrupt-copy', savedAt: '2026-12-17T21:00:00.000Z' });
    const wValid = await open(brValid, 'damaged-copy-good-small');
    wValid.close();

    const brEmpty = browser();
    seedCopy(brEmpty, { n: 5, text: '{corrupt-copy', savedAt: '2026-12-17T21:00:00.000Z' });
    const wEmpty = await open(brEmpty, 'damaged-copy-empty-small', { skipLoad: true });
    const errEmpty = await refused(wEmpty.store.load());
    const rawDamaged = wEmpty.store.raw();
    wEmpty.close();
    check('a damaged backup copy is ignored when localStorage is valid, and held with raw() downloadable when localStorage is empty',
      wValid.plan && wValid.plan.word === 'good small plan' && wValid.store.recovered === ''
      && errEmpty !== null && rawDamaged === '{corrupt-copy' && brEmpty.idb.copy().text === '{corrupt-copy',
      { validWord: wValid.plan && wValid.plan.word, errEmpty, rawDamaged });
  }

  {
    // 12. Recovery when localStorage refuses the restored write (browser full at startup): rolls back localStorage, opens plan, warns to back up
    const br = browser();
    const bigText = JSON.stringify(plan(30, 'too big for full localStorage'));
    seedCopy(br, { n: 4, text: bigText, savedAt: '2026-12-17T21:00:00.000Z' });
    br.room = 40;
    const w = await open(br, 'full-on-recover', { say: () => {} });
    check('if localStorage refuses the recovered plan, count and text roll back, the plan still opens and the grower is warned to back up',
      !!w.plan && w.plan.word === 'too big for full localStorage'
      && br.count() === null && br.text() === null
      && w.store.count === 0
      && w.notes.length === 1 && w.notes[0].meta && w.notes[0].meta.needBackup === true
      && /Download a backup/.test(w.store.recovered)
      && br.idb.copy().n === 4 && br.idb.copy().text === bigText,
      { word: w.plan && w.plan.word, brCount: br.count(), brText: br.text(), notes: w.notes });
    w.close();
  }

  {
    // 13. Concurrent write by another window while the choice prompt is open stops and does not overwrite it
    const br = browser({ locks: false, events: false });
    const smallText = JSON.stringify(plan(2, 'initial small'));
    const copyText = JSON.stringify(plan(3, 'initial copy'));
    br.data.set(PLAN, smallText);
    seedCopy(br, { n: 2, text: copyText, savedAt: '2026-12-17T20:00:00.000Z' });
    let resolveAsk = null;
    const w1 = await open(br, 'asking', { skipLoad: true, ask: () => new Promise(res => { resolveAsk = res; }) });
    const loading = w1.store.load();
    await settle();
    br.data.set(COUNT, '9');
    br.data.set(PLAN, JSON.stringify(plan(7, 'other window wrote during prompt')));
    resolveAsk('copy');
    const err = await refused(loading);
    check('if another window writes while the recovery prompt is open, choosing a copy stops and leaves the other window’s write intact',
      err !== null && w1.store.readOnly === 'changed' && br.count() === '9' && JSON.parse(br.text()).word === 'other window wrote during prompt',
      { err, readOnly: w1.store.readOnly, count: br.count(), word: JSON.parse(br.text()).word });
    w1.close();
  }

  {
    // 14. Concurrent write by another window while readPlanCopy() is in flight stops read-only and leaves the other window's write intact
    const br = browser({ locks: false, events: false });
    const oldCopyText = JSON.stringify(plan(3, 'older copy while empty'));
    seedCopy(br, { n: 4, text: oldCopyText, savedAt: '2026-12-17T20:00:00.000Z' });
    br.idb.mode = 'hold-open';
    const w1 = await open(br, 'reading-copy', { skipLoad: true, say: () => {} });
    const loading = w1.store.load();
    await settle();
    br.data.set(COUNT, '9');
    br.data.set(PLAN, JSON.stringify(plan(7, 'other window wrote during read')));
    br.idb.mode = 'ok';
    br.idb.releaseOpen();
    const loaded = await loading;
    check('if another window writes while lrf-next-plan is being read, start-up stops read-only and leaves the other window’s write intact',
      w1.store.readOnly === 'changed'
      && w1.store.count === 9
      && w1.store.recovered === ''
      && br.count() === '9'
      && JSON.parse(br.text()).word === 'other window wrote during read'
      && loaded && loaded.word === 'other window wrote during read',
      { readOnly: w1.store.readOnly, storeCount: w1.store.count, brCount: br.count(), brWord: JSON.parse(br.text()).word, loadedWord: loaded && loaded.word });
    w1.close();
  }

  // a window that only shows the plan writes nothing to the second copy (nor does its load touch lrf-next-plan)
  {
    const br = browser();
    const holder = await open(br, 'holder');
    await holder.store.saveNow(plan(4, 'held plan'));
    await settle();
    const opensBeforeReader = br.idb.opens.length;
    const reader = await open(br, 'reader');
    const copyBefore = br.idb.copy();
    const opensAfterReaderLoad = br.idb.opens.length;
    const writesBefore = br.idb.writes.length;
    reader.store.save(plan(1, 'reader queued'));
    await reader.pass(700);
    reader.hide();
    reader.away();
    reader.store.retry();
    await settle();
    await refused(reader.store.saveNow(plan(1, 'reader outright')));
    await settle();
    check('a window that only shows the plan writes nothing to the second copy',
      reader.store.readOnly === 'window'
      && opensAfterReaderLoad === opensBeforeReader
      && br.idb.opens.length === opensBeforeReader
      && br.idb.writes.length === writesBefore
      && JSON.stringify(br.idb.copy()) === JSON.stringify(copyBefore),
      { readOnly: reader.store.readOnly, opens: br.idb.opens.length - opensBeforeReader, writes: br.idb.writes.length - writesBefore });

    // handing over with a waiting edit copies that committed edit, and writes nothing after letting go
    holder.store.save(plan(5, 'waiting before handover'));
    let handed = false;
    reader.store.takeOver().then(() => { handed = true; });
    await settle();
    const copyAfterHand = br.idb.copy();
    const writesAfterHand = br.idb.writes.length;
    holder.store.save(plan(1, 'holder after handover'));
    await holder.pass(700);
    holder.hide();
    holder.away();
    await refused(holder.store.saveNow(plan(1, 'holder outright')));
    await settle();
    check('after handing over, the waiting edit reaches the second copy and later attempts write nothing',
      handed
      && holder.store.readOnly === 'moved'
      && !!copyAfterHand
      && copyAfterHand.n === Number(br.count())
      && copyAfterHand.text === br.text()
      && JSON.parse(copyAfterHand.text).word === 'waiting before handover'
      && br.idb.writes.length === writesAfterHand,
      { handed, readOnly: holder.store.readOnly, copyAfterHand, extraWrites: br.idb.writes.length - writesAfterHand });
  }

  // stale copy writes never overwrite a newer count, and rapid saves coalesce
  {
    const br = browser();
    let aMode = 'ok';
    const aWin = await open(br, 'a', { idbMode: () => aMode });
    await aWin.store.saveNow(plan(1, 'warm'));
    await settle();
    aMode = 'hold-tx';
    await aWin.store.saveNow(plan(2, 'first rapid'));
    await settle();
    await aWin.store.saveNow(plan(3, 'second rapid'));
    await aWin.store.saveNow(plan(4, 'third rapid'));
    await settle();
    aMode = 'ok';
    br.idb.releaseTx();
    await settle();
    const copyRapid = br.idb.copy();
    const rapidTx = br.idb.txStarts.filter(t => t.db === 'lrf-next-plan' && t.mode === 'readwrite').length;
    check('rapid saves coalesce so lrf-next-plan ends on the latest count and text',
      !!copyRapid && copyRapid.n === 4 && copyRapid.text === br.text() && JSON.parse(copyRapid.text).word === 'third rapid' && rapidTx === 3,
      { copyRapid, count: br.count(), rapidTx });

    // cross-window race: window 1 writes n=1 while its IDB open is held; window 2 takes over and commits n=2; window 1's open then resolves
    const br2 = browser({ locks: false, events: false });
    let w1Mode = 'ok';
    const w1 = await open(br2, 'w1', { idbMode: () => w1Mode });
    br2.idb.versionChange();
    w1Mode = 'hold-open';
    await w1.store.saveNow(plan(2, 'older window write'));
    await settle();
    const w2 = await open(br2, 'w2', { idbMode: 'ok' });
    await w2.store.saveNow(plan(5, 'newer window write'));
    await settle();
    w1Mode = 'ok';
    br2.idb.releaseOpen();
    await settle();
    const copyRace = br2.idb.copy();
    check('a stale copy write never overwrites a newer count in lrf-next-plan',
      !!copyRace && copyRace.n === 2 && copyRace.text === br2.text() && JSON.parse(copyRace.text).word === 'newer window write',
      { copyRace, count: br2.count() });
  }

  // a save in the small store that is refused leaves the second copy as it was
  {
    const br = browser();
    const w = await open(br, 'refused');
    await w.store.saveNow(plan(3, 'fits both'));
    await settle();
    const copyBefore = br.idb.copy();
    const writesBefore = br.idb.writes.length;
    br.room = br.text().length + 5;
    await refused(w.store.saveNow(plan(400, 'too large for localStorage')));
    w.store.retry();
    w.hide();
    await settle();
    check('a save in the small store that is refused leaves the second copy as it was',
      JSON.stringify(br.idb.copy()) === JSON.stringify(copyBefore) && br.idb.writes.length === writesBefore,
      { copyBefore, copyNow: br.idb.copy(), extraWrites: br.idb.writes.length - writesBefore });

    // non-quota refusal in localStorage also leaves the copy untouched
    br.room = Infinity;
    const realSet = w.box.localStorage.setItem;
    w.box.localStorage.setItem = (k, v) => {
      if (k === PLAN) throw Object.assign(new Error('The operation is insecure.'), { name: 'SecurityError' });
      return realSet(k, v);
    };
    await refused(w.store.saveNow(plan(4, 'security refused')));
    await settle();
    check('a non-quota refusal in the small store also leaves the second copy as it was',
      JSON.stringify(br.idb.copy()) === JSON.stringify(copyBefore) && br.idb.writes.length === writesBefore,
      { copyNow: br.idb.copy(), extraWrites: br.idb.writes.length - writesBefore });

    // once localStorage accepts writes again, retry updates both stores
    w.box.localStorage.setItem = realSet;
    w.store.retry();
    await settle();
    const copyRecovered = br.idb.copy();
    check('once the small store accepts a retry, the second copy catches up to match it',
      !!copyRecovered && copyRecovered.n === 2 && copyRecovered.text === br.text() && JSON.parse(copyRecovered.text).word === 'security refused',
      { copyRecovered, count: br.count() });
  }

  // with the database missing, refusing, blocked, versionchanged or never answering
  {
    // missing
    const brMiss = browser({ idb: false });
    brMiss.data.set(PLAN, JSON.stringify(plan(2, 'stored before')));
    const wMiss = await open(brMiss, 'missing');
    await wMiss.store.saveNow(plan(3, 'saved without idb'));
    await settle();
    check('with the database missing, start-up and saving behave as today',
      wMiss.plan && wMiss.plan.word === 'stored before'
      && wMiss.store.count === 1
      && brMiss.count() === '1'
      && JSON.parse(brMiss.text()).word === 'saved without idb'
      && wMiss.said[wMiss.said.length - 1] === 'saved'
      && !wMiss.said.some(s => s.startsWith('error'))
      && wMiss.store.failing === ''
      && wMiss.store.pending === false,
      { count: brMiss.count(), said: wMiss.said, failing: wMiss.store.failing });

    // refusing: sync throw on open, async open error, quota on put, tx abort, closed/throwing tx
    const modes = ['throw-open', 'error-open', 'quota', 'abort-tx', 'throw-tx'];
    let allRefuseOk = true;
    const refuseDetail = {};
    for (const mode of modes) {
      const brRef = browser();
      const wRef = await open(brRef, 'ref-' + mode);
      if (mode === 'throw-open' || mode === 'error-open') {
        brRef.idb.versionChange();
      }
      if (mode === 'throw-tx') {
        await wRef.store.saveNow(plan(2, 'warm first'));
        await settle();
      }
      brRef.idb.mode = mode;
      const beforeCount = wRef.store.count;
      const err = await refused(wRef.store.saveNow(plan(3, 'saved despite ' + mode)));
      await settle();
      const okThis = err === null
        && wRef.store.count === beforeCount + 1
        && Number(brRef.count()) === beforeCount + 1
        && JSON.parse(brRef.text()).word === 'saved despite ' + mode
        && wRef.said[wRef.said.length - 1] === 'saved'
        && !wRef.said.some(s => s.startsWith('error'))
        && wRef.store.failing === ''
        && wRef.store.pending === false;
      brRef.idb.mode = 'ok';
      await wRef.store.saveNow(plan(4, 'recovered after ' + mode));
      await settle();
      const rec = brRef.idb.copy();
      const okRecover = !!rec && rec.n === wRef.store.count && rec.text === brRef.text();
      if (!okThis || !okRecover) {
        allRefuseOk = false;
        refuseDetail[mode] = { okThis, okRecover, err, said: wRef.said, rec };
      }
    }
    check('with the database refusing (sync throw, open error, quota, tx abort, closed tx), saving behaves as today and recovers',
      allRefuseOk, refuseDetail);

    // blocked by another window
    const brBlk = browser();
    brBlk.idb.mode = 'blocked';
    const wBlk = await open(brBlk, 'blocked', { skipLoad: true });
    let loadBlockedDone = false;
    wBlk.store.load().then(() => { loadBlockedDone = true; });
    await settle();
    const loadBlockedImmediately = loadBlockedDone;
    if (!loadBlockedDone) await wBlk.pass(2000);
    const blkErr = await refused(wBlk.store.saveNow(plan(3, 'saved while blocked')));
    await settle();
    brBlk.idb.deliverLate();
    await settle();
    const connsAfterLate = brBlk.idb.openConns();
    brBlk.idb.mode = 'ok';
    await wBlk.store.saveNow(plan(4, 'saved once unblocked'));
    await settle();
    const copyUnblk = brBlk.idb.copy();
    check('with the database blocked by another window, saving behaves as today and a late open closes cleanly',
      loadBlockedImmediately
      && blkErr === null
      && wBlk.said[wBlk.said.length - 1] === 'saved'
      && !wBlk.said.some(s => s.startsWith('error'))
      && wBlk.store.failing === ''
      && connsAfterLate === 0
      && !!copyUnblk && copyUnblk.n === 2 && copyUnblk.text === brBlk.text(),
      { loadBlockedImmediately, blkErr, said: wBlk.said, connsAfterLate, copyUnblk });

    // onversionchange closes cached connection and next save reopens it
    const brVc = browser();
    const wVc = await open(brVc, 'vc');
    await wVc.store.saveNow(plan(2, 'before vc'));
    await settle();
    const connsBeforeVc = brVc.idb.openConns();
    brVc.idb.versionChange();
    const connsAfterVc = brVc.idb.openConns();
    await wVc.store.saveNow(plan(3, 'after vc'));
    await settle();
    const copyAfterVc = brVc.idb.copy();
    check('onversionchange closes the cached database connection and the next save reopens it',
      connsBeforeVc === 1
      && connsAfterVc === 0
      && brVc.idb.opens.length === 2
      && brVc.idb.openConns() === 1
      && !!copyAfterVc && copyAfterVc.n === 2 && copyAfterVc.text === brVc.text(),
      { connsBeforeVc, connsAfterVc, opens: brVc.idb.opens.length, openNow: brVc.idb.openConns(), copyAfterVc });

    // never answering on open at start-up: times out cleanly after 2 s, opens localStorage, stops retrying and closes late connection
    const brHangStart = browser();
    brHangStart.data.set(COUNT, '2');
    brHangStart.data.set(PLAN, JSON.stringify(plan(2, 'stored while idb hangs at start')));
    brHangStart.idb.mode = 'hang-open';
    const wHangStart = await open(brHangStart, 'hang-start', { skipLoad: true });
    let loadedHang = null;
    wHangStart.store.load().then(p => { loadedHang = p; });
    await settle();
    const beforeTimeout = loadedHang;
    await wHangStart.pass(2000);
    await wHangStart.store.saveNow(plan(3, 'saved after start hang'));
    await settle();
    const opensAfterStartTimeout = brHangStart.idb.opens.length;
    brHangStart.idb.deliverLate();
    await settle();
    check('with lrf-next-plan never answering at start-up, load times out cleanly, opens localStorage, stops retrying and closes a late connection',
      beforeTimeout === null
      && !!loadedHang && loadedHang.word === 'stored while idb hangs at start'
      && opensAfterStartTimeout === 1
      && brHangStart.idb.openConns() === 0
      && wHangStart.store.count === 3
      && !wHangStart.said.some(s => s.startsWith('error')),
      { beforeTimeout, loadedWord: loadedHang && loadedHang.word, opensAfterStartTimeout, openConns: brHangStart.idb.openConns() });

    // never answering on open during save
    const brHang = browser();
    const wHang = await open(brHang, 'hang-open');
    brHang.idb.versionChange();
    const opensBeforeHangSave = brHang.idb.opens.length;
    brHang.idb.mode = 'hang-open';
    const hangErr = await refused(wHang.store.saveNow(plan(3, 'saved while open hangs')));
    const immediateOk = hangErr === null
      && wHang.now === 0
      && wHang.store.count === 1
      && JSON.parse(brHang.text()).word === 'saved while open hangs'
      && wHang.said[wHang.said.length - 1] === 'saved'
      && !wHang.said.some(s => s.startsWith('error'))
      && wHang.store.failing === ''
      && wHang.store.pending === false;
    await wHang.pass(8000);
    await wHang.store.saveNow(plan(4, 'second save after hang'));
    await settle();
    const opensAfterTimeout = brHang.idb.opens.length - opensBeforeHangSave;
    brHang.idb.deliverLate();
    await settle();
    check('with the database never answering on open, saving behaves as today, times out cleanly, stops retrying and closes a late connection',
      immediateOk
      && opensAfterTimeout === 1
      && brHang.idb.openConns() === 0
      && wHang.store.count === 2
      && !wHang.said.some(s => s.startsWith('error'))
      && wHang.store.failing === '',
      { immediateOk, opensAfterTimeout, openConns: brHang.idb.openConns(), count: wHang.store.count, said: wHang.said });

    // never answering on transaction during save
    const brHangTx = browser();
    const wHangTx = await open(brHangTx, 'hang-tx');
    const txStartsBefore = brHangTx.idb.txStarts.length;
    brHangTx.idb.mode = 'hang-tx';
    const txErr = await refused(wHangTx.store.saveNow(plan(3, 'saved while tx hangs')));
    await settle();
    const txImmediateOk = txErr === null
      && wHangTx.now === 0
      && wHangTx.store.count === 1
      && wHangTx.said[wHangTx.said.length - 1] === 'saved'
      && !wHangTx.said.some(s => s.startsWith('error'))
      && wHangTx.store.failing === ''
      && wHangTx.store.pending === false;
    await wHangTx.pass(8000);
    await wHangTx.store.saveNow(plan(4, 'after tx hang'));
    await settle();
    check('with a transaction never answering, saving behaves as today, times out cleanly and closes the connection',
      txImmediateOk
      && brHangTx.idb.openConns() === 0
      && brHangTx.idb.txStarts.length - txStartsBefore === 1
      && wHangTx.store.count === 2
      && !wHangTx.said.some(s => s.startsWith('error')),
      { txImmediateOk, openConns: brHangTx.idb.openConns(), txStarts: brHangTx.idb.txStarts.length - txStartsBefore, count: wHangTx.store.count });
  }

  // ── a farm that saves itself: the database takes what the small store has no room for ──
  {
    const itself = { itself: true, ask: () => 'hold', say: () => {} };
    /** The page opened, and what it opens with: null where the store holds what it found. */
    const page = async (br, name) => {
      const w = await open(br, name, { ...itself, skipLoad: true });
      w.why = await refused(w.store.load().then(got => { w.plan = got; }));
      return w;
    };
    const isMark = br => /^\{"lrfMoved":"indexeddb"/.test(br.text() || '');
    const word = w => (w.plan ? w.plan.word : null);
    /** A browser whose small store has room for a small plan and no more, with one saved in it. */
    const small = async (opts = {}) => {
      const br = browser(opts), w = await page(br, 'one');
      await w.store.saveNow(plan(3, 'small'));
      await settle();
      br.room = 400;
      return { br, w };
    };
    const large = text => plan(200, text);
    const heldBack = async (br, w, value) => {   // the database is asked to keep it, and has not yet
      br.idb.mode = 'hold-tx';
      w.store.save(value);
      await w.pass(700);
    };

    let { br, w } = await small();
    const err = await refused(w.store.saveNow(large('large')));
    check('a plan too large for the small store is saved in the database, and a mark stands where the older plan was', err === null && isMark(br) && br.count() === '2' && JSON.parse(br.idb.copy().text).word === 'large' && w.store.failing === '' && w.said[w.said.length - 1] === 'saved', [err, br.text(), br.count()]);
    w.close();
    w = await page(br, 'reloaded');
    check('it opens after a reload, with nothing asked or said', word(w) === 'large' && w.store.count === 2 && !w.prompts.length && !w.notes.length && w.store.recovered === '' && JSON.parse(w.store.raw()).word === 'large', [word(w), w.prompts.length, w.notes]);
    const second = await page(br, 'second');
    check('it opens in a second window, which only shows it', word(second) === 'large' && second.store.readOnly === 'window', [word(second), second.store.readOnly]);

    await heldBack(br, w, large('changed as the plan is handed over'));
    let over = false;
    second.store.takeOver().then(() => { over = true; });
    await settle(); await second.pass(1500);
    const waited = !over;
    br.idb.releaseTx(); br.idb.mode = 'ok'; await settle(); await second.pass(0);
    second.close();
    const after = await page(br, 'after');
    check('a hand-over waits for a write that is under way, and the window that takes the plan has it', waited && over && word(after) === 'changed as the plan is handed over' && after.store.readOnly === '' && w.store.readOnly === 'moved', [waited, over, word(after), after.store.readOnly]);

    br.room = Infinity;
    await after.store.saveNow(plan(4, 'fits again')); await settle();
    after.close();
    const back = await page(br, 'back');
    check('a plan that fits again goes back to the small store', !isMark(br) && word(back) === 'fits again' && back.store.count === Number(br.count()) && !back.prompts.length && !back.notes.length, [br.count(), word(back)]);

    // the page ends on the way
    ({ br, w } = await small());
    await heldBack(br, w, large('never kept'));
    w.close(); br.idb.heldTxs = []; br.idb.mode = 'ok';
    w = await page(br, 'a');
    check('a page that ends before the database has the plan opens the one from before it', word(w) === 'small' && br.count() === '1' && !w.prompts.length, [word(w), br.count()]);

    ({ br, w } = await small());
    await heldBack(br, w, large('kept, and no mark yet'));
    w.close(); br.idb.releaseTx(); br.idb.mode = 'ok'; await settle();
    const unmarked = !isMark(br);
    w = await page(br, 'b');
    check('a page that ends before the mark opens the newest plan, and the mark is written then', unmarked && word(w) === 'kept, and no mark yet' && isMark(br) && br.count() === '2' && !w.prompts.length && !w.notes.length, [unmarked, word(w), br.text(), w.prompts.length, w.notes]);

    ({ br, w } = await small());
    br.endsAfter = PLAN;
    w.store.save(large('kept and marked')); await w.pass(700);
    br.endsAfter = null;
    const behind = br.count();
    w = await page(br, 'c');
    const next = await refused(w.store.saveNow(large('the save after'))); await settle();
    check('a page that ends before the count opens the newest plan, and its next save counts on from it', next === null && behind === '1' && word(w) === 'kept and marked' && br.count() === '3' && br.idb.copy().n === 3, [next, behind, word(w), br.count()]);

    // the database's plan was made from an older plan than the one the small store has now
    ({ br, w } = await small());
    br.idb.mode = 'quota';
    for (const text of ['refused', 'refused again', 'and again']) await refused(w.store.saveNow(large(text)));
    await heldBack(br, w, large('kept, and no mark yet'));
    w.close(); br.idb.releaseTx(); await settle();
    br.idb.mode = 'error-open';
    w = await page(br, 'no database');
    const went = [word(w), await refused(w.store.saveNow(plan(4, 'went on from the small plan')))]; await settle();
    w.close(); br.idb.mode = 'ok';
    const lead = JSON.parse(br.idb.copy().text).word, countThen = br.count();
    w = await page(br, 'd');
    const stands = [w.prompts.length, w.plan, isMark(br) ? 'mark' : JSON.parse(br.text()).word, br.count(), JSON.parse(br.idb.copy().text).word];
    check('a plan the database took before the small store went on from its own asks which to open, and both are kept', went[0] === 'small' && went[1] === null && lead === 'kept, and no mark yet' && br.idb.copy().n > Number(countThen) && JSON.stringify(stands) === JSON.stringify([1, null, 'went on from the small plan', countThen, lead]), [went, lead, countThen, stands]);

    // a device whose first plan is too large: there is no small one to go on from
    br = browser(); w = await page(br, 'first'); br.room = 400;
    await heldBack(br, w, large('the first plan'));
    w.close(); br.idb.releaseTx(); br.idb.mode = 'ok'; await settle();
    w = await page(br, 'e');
    check('a first plan too large for the small store opens from the database with nothing asked or said', word(w) === 'the first plan' && isMark(br) && !w.prompts.length && !w.notes.length, [word(w), br.text(), w.prompts.length, w.notes]);

    // neither store
    ({ br, w } = await small());
    br.idb.mode = 'quota';
    const none = await refused(w.store.saveNow(large('no room anywhere')));
    const left = [JSON.parse(br.text()).word, br.count(), w.store.failing === w.store.full, w.store.pending];
    br.idb.mode = 'ok'; w.store.retry(); await settle();
    check('with no room in either the save is refused and the older plan stays as it was; with room again it is saved', none !== null && JSON.stringify(left) === JSON.stringify(['small', '1', true, true]) && w.store.failing === '' && JSON.parse(br.idb.copy().text).word === 'no room anywhere', [none, left, w.store.failing]);

    // a database that answers late
    ({ br, w } = await small());
    await w.store.saveNow(large('large'));
    br.idb.versionChange(); br.idb.mode = 'hold-open';
    w.store.save(large('from a window that sleeps')); await w.pass(700);
    br.idb.mode = 'ok';
    const other = await open(br, 'other', { ...itself, skipLoad: true });
    const taking = other.store.takeOver(); await other.pass(1500); await other.pass(9000); await taking;
    other.close();
    const on = await page(br, 'on');
    await on.store.saveNow(plan(4, 'from the window that took the plan')); await settle();
    br.idb.releaseOpen(); await settle(); await w.pass(8000);
    check('a window that lost the plan as its write was under way writes over nothing', JSON.parse(br.idb.copy().text).word === 'from the window that took the plan' && br.count() === String(on.store.count) && on.store.readOnly === '' && w.store.readOnly !== '', [JSON.parse(br.idb.copy().text).word, br.count(), on.store.count, on.store.readOnly]);

    // what the mark stands for is not there
    const bad = [];
    for (const [name, record] of [['older', { n: 1, text: JSON.stringify(plan(1, 'older')) }], ['gone', null], ['not whole', { n: 2, text: '{"plantings":[' }]]) {
      ({ br, w } = await small());
      await w.store.saveNow(large('large')); w.close();
      const text = br.text();
      seedCopy(br, record);
      w = await page(br, 'held');
      const { why } = w;
      w.store.hold(); w.store.save(plan(1, 'over it')); await w.pass(700);
      if (why === null || br.text() !== text || JSON.stringify(br.idb.copy()) !== JSON.stringify(record) || w.store.raw() !== (record && record.text)) bad.push([name, why, br.text()]);
    }
    check('a mark whose plan the database has not got whole, or has an older one for, opens nothing and nothing is written over', !bad.length, bad);

    // a farm that doesn't save itself
    ({ br, w } = await small());
    w.close(); w = await open(br, 'today');
    const today = await refused(w.store.saveNow(large('large')));
    check('a farm that does not save itself is refused as before, with its older plan where it was', today !== null && JSON.parse(br.text()).word === 'small' && JSON.parse(br.idb.copy().text).word === 'small', [today, br.text().slice(0, 60)]);
  }

  ended = true;
})();

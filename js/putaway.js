/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* A copy that is put away: the grower's own plan, opened in memory to practice on, and gone when it is left.
 *
 * The first script of the page, because the copy is a page load of its own (?practice=2027-05-03, or ?practice for today) and everything
 * below has to be in place before any other script can keep a reference to the real thing. Some 25 files write to the browser's storage
 * and a dozen call the network; none of them has to know. In a copy:
 *   storage   what the browser holds is read once, into memory. Every read and write from then on is of that, and the real storage and
 *             databases refuse. One door is left: reading the plan's photos (photo()), and the plan itself where the browser's
 *             small store had no room for it (plan(), js/store.js), in a transaction that can only read.
 *   network   the page's own files, and three addresses on the farm's service: Scout's voice (/say) and hearing (/hear, /listen).
 *             No sync is made (js/appsave.js), and only voice() knows the service's address and key, so nothing reaches equipment.
 *             A Content Security Policy tells the browser the same.
 *   others    no lock and no channel to another window, no folder, no download.
 *   the day   the page's clock starts at 7:00 am on the day asked for. Work due before it is recorded, in the copy, on its own day.
 * If any of it can't be put in place the page stops there, says so, and opens no plan.
 *
 * ?practice=july is a copy with its Water pages filled in: it opens on a Monday in July with made-up waterings, tank fills and readings
 * in it, and clocks that answer out of memory (js/practicefarm.js). They are put in after the storage and the network are shut, so
 * no made-up figure can reach the grower's plan and no press can reach a clock.
 *
 * open({ day }) and leave() are the whole of it for whoever wants a copy. With no day it is today and nothing is recorded first; 'july' is the filled week.
 */
(root => {
  'use strict';
  const KEY = 'practice', JULY = 'july', PLAN = 'lrf-next:plan', SYNC = 'lrf-next:sync', HEARS = ['/say', '/hear', '/listen'];
  const doc = root.document, RealDate = root.Date;
  /** A device that was signed out shows no farm, so no copy of one either: the page goes on as itself, and js/signin.js, which stands only at the planner's own address, closes it. */
  const shutOut = () => {
    try {
      return root.location.origin === 'https://planner.farmerjosh.com' && !!JSON.parse(root.localStorage.getItem(SYNC) || '{}').out;
    } catch (_) {
      return false;
    }
  };
  const here = new URL(root.location.href), on = here.searchParams.has(KEY) && !shutOut();
  const iso = d => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
  const real = iso(new RealDate());                    // the real day, whatever the copy's clock says
  const isDay = text => /^20\d\d-\d\d-\d\d$/.test(text) && iso(new RealDate(text + 'T12:00')) === text;
  const address = (day, tour) => {
    const to = new URL(root.location.href);
    if (tour) to.searchParams.set('tour', tour);         // Scout shows the grower around in it (js/tour.js); kept as the copy is left
    to.searchParams.delete(KEY);
    if (day !== null) to.searchParams.set(KEY, day);
    return to.href;
  };

  /** Only from a plan of the grower's own that this browser holds: a sample, a plan that would not open or one kept elsewhere can't be copied. */
  function canOpen() {
    const A = root.LRFApp;
    return !on && !!A?.state.ready && !A.state.unreadable && !A.isSample() && A.storage() === 'device';
  }
  /** Open the copy, in this window. A change still waiting to be saved is saved first, and if it can't be, the page stays where it is. */
  async function open({ day = '', tour = '' } = {}) {
    if (!canOpen()) return false;
    const A = root.LRFApp;
    if (A.pending() && !(await A.kept())) {
      root.LRFUI.toast('Your last change isn’t saved yet, so practice was not opened.');
      return false;
    }
    root.location.assign(address(isDay(day) || day === JULY ? day : '', tour));
    return true;
  }
  const leave = () => root.location.replace(address(null));

  /** The day to practice on: May 3 of the plan's year while that is still to come, and after it today, with today's own jobs. */
  function practiceDay() {
    const may = root.LRFApp.planYear() + '-05-03';
    return may > real ? may : '';
  }
  /** The Monday the filled week opens on: the second in July of the plan's year, or today between that Monday and September, while the week can still be a real one. */
  function julyDay() {
    let year = 0;
    try {
      year = Number(JSON.parse(root.localStorage.getItem(PLAN)).settings.year);
    } catch { /* no plan that can be read: the page stops before it opens one */ }
    const monday = new RealDate(`${year || real.slice(0, 4)}-07-08T12:00`);
    monday.setDate(monday.getDate() + (8 - monday.getDay()) % 7);
    const first = iso(monday);
    return real > first && real < first.slice(0, 5) + '09-01' ? real : first;
  }
  const dayName = day => new RealDate(day + 'T12:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

  if (!on) {
    root.LRFPutAway = { on: false, filled: false, day: '', open, leave, canOpen, practiceDay, julyDay, ready: () => null, voice: () => null };
    return;
  }

  // ── from here on: a copy ──
  const asked = here.searchParams.get(KEY), filled = asked === JULY, day = filled ? julyDay() : isDay(asked) ? asked : real;
  const put = (thing, name, value) => {
    Object.defineProperty(thing, name, { value, configurable: false, enumerable: true, writable: false });
    if (thing[name] !== value) throw Error(name);
  };
  const refuse = () => {
    throw new root.DOMException('This is a practice copy: nothing is stored.', 'InvalidStateError');
  };
  const no = what => {
    root.LRFUI?.toast(what);
    return null;
  };

  function memory(from) {
    const held = new Map(from);
    return Object.freeze({
      getItem: k => (held.has(String(k)) ? held.get(String(k)) : null),
      setItem: (k, v) => void held.set(String(k), String(v)),
      removeItem: k => void held.delete(String(k)),
      clear: () => held.clear(),
      key: i => [...held.keys()][i] ?? null,
      get length() { return held.size; }
    });
  }

  let service = null, databases = null, openDatabase = null;
  function shut() {
    // 1. storage. The note of the sync is taken out of the copy: what is left of it is the address for Scout's voice, in here
    const kept = root.localStorage, all = [];
    for (let i = 0; i < kept.length; i++) all.push([kept.key(i), kept.getItem(kept.key(i))]);
    if (!all.some(([k, v]) => k === PLAN && v)) return false;
    try {
      const note = JSON.parse(all.find(([k]) => k === SYNC)?.[1] || '{}');
      if (note.token && /^https:\/\/lrf-plan-sync\.[a-z0-9-]+\.workers\.dev$/.test(note.url)) service = Object.freeze({ base: note.url, key: note.token });
    } catch { /* no voice of her own: the device's is used */ }
    databases = root.indexedDB;
    openDatabase = root.IDBFactory?.prototype.open;
    put(root, 'localStorage', memory(all.filter(([k]) => k !== SYNC)));
    put(root, 'sessionStorage', memory([]));
    put(root, 'indexedDB', undefined);
    put(root, 'caches', undefined);
    put(doc, 'cookie', '');
    for (const name of ['setItem', 'removeItem', 'clear']) put(root.Storage.prototype, name, refuse);
    if (root.IDBFactory) for (const name of ['open', 'deleteDatabase']) put(root.IDBFactory.prototype, name, refuse);

    // 2. network
    const live = service && service.base.replace(/^http/, 'ws') + '/hear';
    const rule = doc.createElement('meta');
    rule.httpEquiv = 'Content-Security-Policy';
    rule.content = `connect-src 'self' blob: data: ${service ? HEARS.map(p => service.base + p).join(' ') + ' ' + live : ''}`.trim();
    doc.head.prepend(rule);
    const may = (url, method) => {
      const to = new URL(url, root.location.href);
      if (/^(?:blob|data):$/.test(to.protocol)) return true;
      if (to.origin === root.location.origin) return /^(?:GET|HEAD)$/i.test(method);
      return !!service && method.toUpperCase() === 'POST' && HEARS.some(p => to.href === service.base + p);
    };
    const { fetch, WebSocket } = root;
    put(root, 'fetch', (what, how) => {
      const asks = what instanceof root.Request, url = asks ? what.url : what, method = how?.method || (asks ? what.method : 'GET');
      return may(url, method) ? fetch.call(root, what, how) : Promise.reject(new TypeError('This is a practice copy: nothing is sent.'));
    });
    put(root, 'WebSocket', WebSocket && function (url, ...rest) {
      if (!live || String(url) !== live) throw new root.DOMException('This is a practice copy: nothing is sent.', 'SecurityError');
      return new WebSocket(url, ...rest);
    });
    for (const name of ['XMLHttpRequest', 'EventSource', 'WebTransport', 'RTCPeerConnection', 'webkitRTCPeerConnection', 'Worker', 'SharedWorker', 'claude']) put(root, name, undefined);
    put(root.navigator, 'sendBeacon', () => false);

    // 3. other windows, folders and files
    put(root, 'BroadcastChannel', undefined);
    put(root.navigator, 'locks', undefined);
    put(root.navigator, 'storage', undefined);
    for (const name of ['showDirectoryPicker', 'showSaveFilePicker', 'showOpenFilePicker']) put(root, name, undefined);
    if (root.ServiceWorkerContainer) put(root.ServiceWorkerContainer.prototype, 'register', () => Promise.reject(Error('practice')));
    put(root, 'open', () => no('Practice: no other page is opened'));
    const press = root.HTMLElement.prototype.click, isFile = a => a.hasAttribute('download'), isAway = a => /^https?:$/.test(a.protocol) && a.origin !== root.location.origin;
    put(root.HTMLAnchorElement.prototype, 'click', function () {
      if (isAway(this)) return no('Practice: no other page is opened');
      return isFile(this) ? no('Practice: no file is made') : press.call(this);
    });
    // the real clocks have a page of their own, where a press opens a real valve
    for (const kind of ['click', 'auxclick']) doc.addEventListener(kind, e => {
      const a = e.target.closest?.('a[href]');
      if (!a || !isAway(a)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      no('Practice: no other page is opened');
    }, true);
    doc.addEventListener('click', e => {
      const a = e.target.closest?.('a[download]');
      if (!a) return;
      e.preventDefault();
      no('Practice: no file is made');
    }, true);
    doc.addEventListener('keydown', e => {             // Ctrl+S would download a backup, of the copy
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 's') return;
      e.preventDefault();
      e.stopImmediatePropagation();
    }, true);

    // 4. the day: the clock is moved, and runs
    const shift = day === real ? 0 : new RealDate(day + 'T07:00') - RealDate.now(), now = () => RealDate.now() + shift;
    put(root, 'Date', new Proxy(RealDate, {
      construct: (D, args, as) => Reflect.construct(D, args.length ? args : [now()], as === root.Date ? D : as),
      apply: D => new D(now()).toString(),
      get: (D, name) => (name === 'now' ? now : Reflect.get(D, name))
    }));
    return true;
  }

  /** One record of the real databases: the plan's photos and the plan are the only things read there. A database that isn't there is not made. */
  function record(database, store, name) {
    if (!databases || !openDatabase) return Promise.resolve(null);
    return new Promise(resolve => {
      const ask = openDatabase.call(databases, database);
      ask.onupgradeneeded = () => ask.transaction.abort();
      ask.onerror = () => resolve(null);
      ask.onsuccess = () => {
        const db = ask.result, end = got => {
          db.close();
          resolve(got ?? null);
        };
        try {
          const got = db.transaction(store, 'readonly').objectStore(store).get(name);
          got.onsuccess = () => end(got.result);
          got.onerror = () => end(null);
        } catch {
          end(null);
        }
      };
    });
  }

  const photo = name => record('lrf-next', 'blobs', name).then(got => (typeof got === 'string' ? got : null));
  const plan = () => record('lrf-next-plan', 'plan', 'current');

  /** What was due before the day, recorded on the day it was planned for: a job can open the next one, so more than once round. */
  function catchUp() {
    const A = root.LRFApp, S = root.LRFSowView;
    const shelf = A.state.plan.seedInventory || A.inventoryNow();
    const behind = () => S.tasks().filter(t => (t.state === 'open' || t.state === 'part') && !t.before && t.due < day).flatMap(t => t.items().map(i => ({ ...i, date: t.due })));
    // each job is given once: one that the planner turns down stays late on the list, where it would stand in May too
    const given = new Set();
    for (;;) {
      const list = behind().filter(i => !given.has(i.id + '|' + i.kind));
      if (!list.length) break;
      for (const i of list) given.add(i.id + '|' + i.kind);
      A.recordWork(list, { date: day, follow: false });
    }
    // The seed is the seed on the shelf now. Four months of sowings would empty it, with none of the spring's orders in, and every
    // question of the day would come with a warning that the real May won't have.
    const drawn = A.state.plan.seedInventory;
    if (shelf && drawn !== shelf) A.commit('Seed', [{ kind: 'inventory', before: drawn, after: shelf }], { quiet: true });
  }

  /** The made-up month behind the day: lines of tape first, since the gallons of every watering are worked out from them. */
  async function fillIn() {
    const A = root.LRFApp, F = root.LRFPracticeFarm, now = root.Date.now(), lines = F.lines(A.state.engine, now);
    if (lines.length) A.commit('Lines of tape', lines, { quiet: true, unchecked: true });
    A.saveWaterFeed(F.fill(A.state.engine, now), 'A week in July');
    await root.LRFService.ask('/hw/status');           // the days that have come are fixed as filled, before an approval can change what a clock does
  }

  const say = what => {                                // the band of Scout's tour, over every page
    const band = doc.getElementById('copyBand');
    band.querySelector('b').lastChild.data = what;
    band.hidden = false;
  };
  /** Called once the plan is open (js/main.js). */
  async function ready() {
    const A = root.LRFApp;
    if (!A.state.ready || A.state.unreadable) return;
    const work = doc.querySelector('main.work'), away = () => no('Not in practice');
    Object.assign(root.LRFBackupUI, { openSync: away, openSnaps: away });
    doc.getElementById('copyLeave').addEventListener('click', leave);
    A.setView('sow');
    if (day > real || filled) {
      work.inert = true;
      say(`. Getting ${dayName(day)} ready…`);
      for (let tries = 0; tries < 5 && A.stockBlock(); tries++) await A.loadInventory().catch(() => {});   // a read that a newer one overtook ends with the seed still unread, and then no sowing can be recorded
      await new Promise(done => root.setTimeout(done, 50));   // so that the words are on the screen while the work is done
      try {
        if (day > real) catchUp();
        if (filled) await fillIn();
      } finally {
        work.inert = false;
      }
      A.state.undo.length = A.state.redo.length = 0;    // what stands is where the day starts: nothing of it can be undone
      A.state.last = null;
      doc.getElementById('toast').classList.remove('show');
    }
    say(`, ${dayName(day)}.${filled ? ' The water figures are made up.' : ''}`);
    A.setDate(new RealDate(day + 'T12:00'));
    A.emit('plan');
    doc.body.dataset.copy = 'ready';
  }

  let opens = false, why = '';
  try {
    opens = shut();
    if (!opens) why = 'No plan is kept in this browser yet.';
  } catch {
    why = 'This browser can’t keep a practice copy apart from your plan.';
  }
  if (!opens) {
    const link = doc.createElement('a'), line = doc.createElement('p');
    link.href = address(null);
    link.textContent = 'Back to the planner';
    line.append(why + ' Nothing was changed. ', link);
    doc.body.replaceChildren(line);
    root.stop();                                       // no script after this one is read
    throw Error(why);
  }
  doc.body.classList.add('practice');
  doc.title = 'Practice · ' + doc.title;
  root.LRFPutAway = Object.freeze({ on: true, filled, day, open, leave, canOpen, practiceDay, julyDay, ready, photo, plan, voice: () => service });
})(window);

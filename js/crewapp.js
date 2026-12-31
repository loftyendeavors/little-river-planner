/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The planner on a helper's own phone (#482): opened by the link the grower sent them, it shows Today, the Map and the picking, and nothing of
 * the plan can be changed from it. js/crewphone.js holds what the phone keeps, sends and fetches; this file puts that on the page.
 *
 *   LRFApp.crew      null in the grower's own planner. On a helper's phone:
 *     .start()             in place of opening a plan (js/app.js)
 *     .store               what stands where the browser's saved plan would: nothing is ever written to it
 *     .owner()             the grower's name, as the crew is told it
 *     .picks()             how much of each crop goes out on a day (js/crewcopy.js), or null where no restaurant orders
 *     .record(...records)  a press of theirs: { kind, day, job, data }, today's where no day is said; the ids
 *     .takeBack(...ids)    their own, taken back
 *     .mine(id), .waits(id)     is it theirs; is it still only on this phone, with no signal to send it by
 *     .line(), .press()    the line over the bar at the foot, and a press on it
 *
 * A browser that holds a farm's plan stays the grower's: a helper's link opened in it is not taken in, for the plan would vanish behind it.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp;
  const E = root.LRFEngine;
  const P = root.LRFParts;
  const Phone = root.LRFCrewPhone;
  const Sync = root.LRFSync;
  const { h, day, toast } = root.LRFUI;
  const PAGES = ['sow', 'map', 'pick'];
  const MET = 'lrf-crew-met';   // whose first page has been pressed away
  const EVERY = 60000;   // how often an open page looks for what the others did, in ms
  const SETTLE = 1200;   // how long after a press the page is left to stand, in ms: the row pressed is still folding away
  const WEEK = 7 * 86400000;
  const HEAVIEST = 120 * 1024;   // letters of a photo in a record of the walk: the service takes 128 KB with the words around it (worker/lrf-plan-sync.js)

  const stored = key => {
    try {
      return root.localStorage.getItem(key) || '';
    } catch (_) {
      return '';
    }
  };
  const read = text => {
    try {
      return JSON.parse(text) || {};
    } catch (_) {
      return {};
    }
  };
  /** Does this browser hold a farm's plan, or the sign-in to one? The sample is nobody's. */
  function growers() {
    const text = stored('lrf-next:plan');
    return (!!text && !(read(text).lrfNext || {}).sample) || !!read(stored('lrf-next:sync')).token;
  }
  /** Is a plan left in the copy js/store.js keeps beside it, for the day the browser loses the plan itself? Asked without making that database. */
  const spared = () => new Promise(answer => {
    const req = root.indexedDB.open('lrf-next-plan');
    req.onupgradeneeded = () => req.transaction.abort();
    req.onerror = () => answer(false);
    req.onsuccess = () => {
      const db = req.result;
      const done = text => {
        db.close();
        answer(!!text && !(read(text).lrfNext || {}).sample);
      };
      if (!db.objectStoreNames.contains('plan')) {
        done('');
        return;
      }
      const got = db.transaction('plan').objectStore('plan').get('current');
      got.onsuccess = () => done((got.result || {}).text);
      got.onerror = () => done('');
    };
  });
  const hash = String(root.location.hash || '');
  const asked = hash.startsWith('#crew=');
  const practice = !!(root.LRFPutAway && root.LRFPutAway.on);
  let link = asked ? Phone.read(hash) : null;
  // the link lets whoever has it in: it does not stay in the address, a bookmark or a tab that is shown to somebody
  if (asked) root.history.replaceState(null, '', root.location.pathname + root.location.search);
  // a link pressed while the planner is open changes only the end of the address: the page starts again with it
  root.addEventListener('hashchange', () => {
    if (String(root.location.hash).startsWith('#crew=')) root.location.reload();
  });
  App.crew = null;
  const theirs = !practice && !growers() && (!!link || !!stored('lrf-crew'));
  if (asked && !theirs) {
    let told = false;
    App.on('view', () => {
      if (told || !App.state.ready) return;
      told = true;
      if (practice || growers()) toast('This browser has a farm plan of its own, so the link was not opened here. Open it on the phone it is for.');
      else cover({ over: '', title: 'This link can’t be read', lines: ['Part of it may be missing. Ask for it to be sent again.'], keys: () => [P.key('Close', () => cover(null), { big: true })] });
    });
  }

  // ── a page that lies over the planner ──
  let lies = null;
  /** x: { over, title, lines, list, keys() }, or null to take it away. Drawn again only where it says something else. */
  function cover(x) {
    const say = x && JSON.stringify(x);
    if (lies && lies.say === say) return;
    if (lies) lies.el.remove();
    lies = null;
    if (!x) return;
    const picture = 'pictures/walk-house-tomato.webp';
    const el = h('div.np.np-crew-hello', { role: 'dialog', 'aria-modal': 'true', 'aria-label': x.title }, h('img', { src: root.LRF_BUNDLED?.pictures?.[picture] || picture, alt: '' }),
      h('section', x.over ? h('p', x.over) : null, h('h1', x.title), x.lines.filter(Boolean).map(words => h('p', words)), x.list ? h('ul', x.list.map(words => h('li', words))) : null, x.keys()));
    document.body.append(el);
    lies = { say, el };
  }
  if (!theirs) return;

  // ── the phone ──
  let last = null;   // the farm as it was last worked, for the words of what a record is about
  let shown = null;
  let drawn = '';   // the state of the line over the bar when the page was last drawn
  let hung = null;   // the farm's pictures on the page: { at, of, map: { mime, text }, thumbs }
  let inside = false;
  let pressed = 0;
  let timer = 0;
  let waits = false;   // another person's records are still on this phone, and the link that was opened is not theirs
  let looked = false;
  const kept = root.LRFKept.create('crew');
  const album = root.LRFKept.create('crew-pictures');
  const phone = Phone.create({
    storage: root.localStorage,
    kept,
    fetch: (url, init) => root.fetch(url, init),
    now: () => new Date(),
    today: App.today,
    make: plan => (last = E.create(plan, root.LRFLibrary)),
    say: { crop: p => App.cropLabel(p, last), bed: b => App.bedLabel(b, last), day },
    changed: () => changed(),
    told: tell,
    forgotten() {
      hung = null;
      album.clear().catch(() => {});
    }
  });
  const owner = () => {
    const { crew } = (shown && shown.lrfNext) || {};
    return (crew && crew.owner) || 'the grower';
  };
  const { clock } = root.LRFCrewToday;
  const cap = words => words.charAt(0).toUpperCase() + words.slice(1);
  function tell({ kind, name, by, at }) {
    const what = name || 'What you recorded';
    toast(kind === 'held' ? `${what}: already done by ${by || owner()}${at ? `, ${clock(at)}` : ''}` : `${what}: this could not be recorded. Tell ${owner()}.`);
  }

  /** Is the helper writing something? A page drawn again under them would lose it. */
  function writing() {
    if (document.querySelector('dialog.np-walk[open]')) return true;   // a plan that changes under the walk closes it
    const el = document.activeElement;
    return !!el && el.matches('input:not([type="checkbox"], [type="radio"]), textarea, select');
  }
  /** Something on the phone is another. now: it is the helper's own press, which shows at once; what the others did waits for a quiet moment. */
  function changed(now) {
    if (inside) return;
    if (waits && !phone.state().waiting) {
      enter();
      setTimeout(look);
      return;
    }
    const { status } = phone.state();
    if (shown && status !== 'in') {   // no longer let in: what the page still holds of the farm goes with it
      root.location.reload();
      return;
    }
    const left = pressed + SETTLE - Date.now();
    if (!now && shown && (writing() || left > 0)) {
      clearTimeout(timer);
      if (left > 0) timer = setTimeout(changed, left);
      return;
    }
    const got = status === 'in' && !waits ? phone.view() : null;
    const { state } = line();   // a record says under its job whether it is still only on this phone
    if (got && (got.plan !== shown || (state !== drawn && phone.state().waiting))) {
      show(got.plan);
      drawn = state;
    }
    drawCover(!!got);
    App.sayCrew();
  }
  /** What is a house's or a clock's to set is not on a helper's phone, so its pages and cards close, as they do on a farm without them. */
  function show(plan) {
    shown = plan;
    const photos = Object.entries(phone.photos()).filter(([id]) => !root.LRFThumbs.get(id));
    if (photos.length) root.LRFThumbs.putAll(Object.fromEntries(photos));
    App.showCopy({ ...plan, settings: { ...plan.settings, features: { ...(plan.settings || {}).features, climate: false, water: false } } });
  }
  function enter(sure) {
    waits = false;
    waits = phone.enter(link, sure) === 'waits';
    if (!waits) link = null;
  }
  /** Several presses told as one: the page is drawn once, with all of them on it. */
  function own(run) {
    pressed = Date.now();
    inside = true;
    try {
      return run();
    } finally {
      inside = false;
      changed(true);
    }
  }

  // ── before the first page, and when there is none ──
  const many = n => (n === 1 ? 'One thing' : `${n} things`);
  function drawCover(ready) {
    const { status, me, waiting, offline, said, left } = phone.state();
    const over = (me && me.farm) || '';
    const goes = n => (n === 1 ? 'goes' : 'go');
    if (waits) {
      const whose = (me && me.name) || 'somebody else';
      cover({ over, title: `${cap(whose)}’s work is still here`, lines: [`${many(waiting)} recorded on this phone ${waiting === 1 ? 'has' : 'have'} not been sent. Where there is a signal ${waiting === 1 ? 'it goes' : 'they go'} in, and your own link opens.`],
        keys: () => [P.key('Leave it out, and open mine', () => {
          enter(true);
          look();
        }, { big: true })] });
    } else if (status === 'signin') {
      cover({ over, title: 'This link was replaced', lines: ['Open the newest one you were sent.', waiting ? `${many(waiting)} you recorded ${goes(waiting)} in with it.` : ''], keys: () => [] });
    } else if (status === 'off') {
      cover({ over, title: 'This link has ended', lines: ['The farm’s jobs are no longer on this phone.', left.length ? 'This was not sent before it ended:' : ''], list: left.length ? left : null, keys: () => [P.key('Close', () => {
        phone.leave();
        root.location.reload();
      }, { big: true })] });
    } else if (status === 'in' && (!ready || stored(MET) !== me.id)) {
      const wait = said || (offline ? 'There is no signal here. Your jobs open as soon as there is one.' : looked ? 'The farm’s planner has not sent the jobs yet. They come the next time it is open.' : 'Getting your jobs…');
      const hello = stored(MET) === me.id ? '' : `${cap(owner())} added you. Here you’ll find each day’s jobs, ${me.kind === 'walk' ? 'what to pick, the Map and the walk through the houses' : 'what to pick and the Map'}.`;
      cover({ over, title: me.name ? `Hello, ${me.name}` : 'Hello', lines: ready ? [hello] : [wait], ready, keys: () => (hello ? [P.key('Start', () => {
        try {
          root.localStorage.setItem(MET, me.id);
        } catch (_) { /* asked again the next time */ }
        cover(null);
      }, { look: 'go', big: true, shut: !ready })] : []) });
    } else cover(null);
  }

  // ── the line over the bar ──
  function line() {
    const { waiting, offline, said, stopped } = phone.state();
    if (stopped === 'newer') return { text: 'This page is older than the farm’s. Press to open the new one.', state: 'error', title: '' };
    if (said) return { text: said, state: 'error', title: '' };
    if (offline) return { text: waiting ? `No signal. ${many(waiting)} on this phone ${waiting === 1 ? 'waits' : 'wait'} to be sent.` : 'No signal', state: 'unsaved', title: '' };
    return { text: 'Saved', state: 'saved', title: '' };
  }
  function press() {
    if (phone.state().stopped === 'newer') root.location.reload();
    else look();
  }

  // ── the farm's photo and its crops' ──
  const toText = bytes => {
    let text = '';
    for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(text);
  };
  const toBytes = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));
  const photoOf = plan => (((plan || {}).map || {}).imageFile || {}).sha256 || '';
  function hang(got) {
    hung = got;
    App.takePhotos({ image: got.map ? { bytes: toBytes(got.map.text), mime: got.map.mime } : null, thumbs: got.thumbs });
  }
  /** Asked for once a week, and when the farm has another photo: they are heavy, and a crop whose picture is new has the crop's own till then. */
  async function pictures() {
    if (!shown || phone.state().offline) return;
    if (hung && hung.of === photoOf(shown) && Date.now() - hung.at < WEEK) return;
    const [map, thumbs] = await Promise.all([phone.picture('map'), phone.picture('thumbs')]);
    if (!map && !thumbs) return;
    const got = { at: Date.now(), of: photoOf(shown), map: map && { mime: /^image\/(jpeg|png|webp)$/.test(map.type) ? map.type : 'image/jpeg', text: toText(map.bytes) }, thumbs: thumbs && (await Sync.unpack(thumbs.bytes, thumbs.type === 'gzip' ? 'gzip' : 'none')) };
    hang(got);
    album.put({ etag: 'pictures', text: JSON.stringify(got) }).catch(() => {});   // where they can't be kept they are fetched again the next time
  }

  async function look() {
    if (document.hidden) return;
    await phone.look();
    looked = true;
    changed();
    pictures().catch(() => {});   // the page stands without them
  }
  /** What the harvest page asks for in the grower's planner, answered by a record of the helper's. */
  let picked = [];
  function stand() {
    App.recordHarvests = list => {
      const name = App.cropLabel(App.state.engine.planting(list[0].plantingId));
      // the same picking by somebody else, where this phone already shows it: the helper knew of it, so the grower is not asked whether it is one picking
      const seen = x => App.harvestEntries().filter(e => !phone.mine(e.rec) && root.LRFRecording.samePick(x, e)).map(e => e.id);
      picked = App.crew.record({ kind: 'pick', day: list[0].date, data: { name, picks: list.map(x => {
        const { plantingId, unit, marketable, culls, thing, part } = x, shown = seen(x);
        return { plantingId, unit, marketable, culls, ...(thing ? { thing } : {}), ...(part ? { part } : {}), ...(shown.length ? { seen: shown } : {}) };
      }) } });
      return true;
    };
    App.takeBackHarvest = (...ids) => {
      const recs = [...new Set(App.harvestEntries().filter(x => ids.includes(x.id) && phone.mine(x.rec) && !x.updatedAt).map(x => x.rec))];
      App.crew.takeBack(...recs);
      return recs.length > 0;
    };
    App.undo = () => App.crew.takeBack(...picked.splice(0));
    // The walk writes in the plan's own book, as it does in the grower's planner. Here each save of it goes as the readings that are another after it.
    App.saveWaterFeed = (next, label) => {
      const book = (App.state.plan.lrfNext || {}).waterFeed || {};
      const { walks, done, undone } = root.LRFCrewWalk.changes(book, next);
      const nameOf = id => (App.state.plan.gardens.find(g => g.id === id) || {}).name || '';
      const list = [
        ...walks.map(({ gardenId, day, parts, jobs }) => ({ kind: 'walk', day, data: { name: nameOf(gardenId), gardenId, parts, ...(jobs.length ? { jobs } : {}) } })),
        ...done.map(t => ({ kind: 'done', job: `task|${t.id}`.slice(0, 200), data: { task: t.id, name: t.text } }))
      ];
      const back = undone.map(t => ((book.tasks[t.id] || {}).tick || {}).rec).filter(phone.mine);
      if (list.length || back.length) own(() => {
        for (const r of list) phone.record({ day: App.today(), ...r });
        back.forEach(phone.takeBack);
      });
      return !!label;
    };
    App.keepThumb = async (id, taken) => {
      const uri = await lighter(taken);
      root.LRFThumbs.putAll({ [id]: uri });
      inside = true;   // the page is drawn again with the find itself, which is saved next: a plan that changes before that closes the walk
      try {
        phone.record({ kind: 'walk', day: App.today(), data: { photo: { id, uri } } });
      } finally {
        inside = false;
      }
      return true;
    };
  }
  /** A photo as large as one record may be: leaves close up can come out heavier than the service takes. */
  async function lighter(uri) {
    let made = uri;
    for (const px of [480, 360, 240]) {
      if (made.length <= HEAVIEST) break;
      const img = new Image();
      img.src = uri;
      await img.decode();
      made = await root.LRFThumbs.make(img, px);
    }
    return made;
  }
  async function start() {
    if (link && !stored('lrf-crew') && (await spared().catch(() => false))) {
      root.location.reload();   // without the link, which has left the address: the grower's planner opens, and brings that plan back
      return;
    }
    document.body.classList.add('crew');
    stand();
    for (const tab of document.querySelectorAll('[data-view-btn]')) if (!PAGES.includes(tab.dataset.viewBtn)) tab.hidden = true;
    E.setToday(App.today());
    if (link) enter();
    await phone.open();
    changed(true);
    const got = shown && (await album.get().catch(() => null));
    if (got) hang(read(got.text));
    look();
    for (const [on, name] of [[document, 'visibilitychange'], [root, 'online'], [root, 'pageshow']]) on.addEventListener(name, look);
    setInterval(look, EVERY);
    document.addEventListener('focusout', () => setTimeout(changed));
    root.addEventListener('lrf:walk-closed', () => setTimeout(changed));
    root.addEventListener('storage', e => phone.heard(e.key));
  }

  const none = async () => null;
  App.crew = {
    start,
    store: { readOnly: 'crew', backend: 'memory', failing: '', full: '', pending: false, held: false, count: 0, save: () => {}, saveNow: none, loadBlob: none, saveBlob: none, clearBlob: none, release: () => {}, retry: none, raw: () => null, takeOver: none },
    owner,
    picks: () => (phone.view() || {}).picks || null,
    /** Is this helper let in to walk the houses, and does the farm have a walk? */
    walks: () => (phone.state().me || {}).kind === 'walk' && !!(phone.view() || {}).asks,
    asked: () => (phone.view() || {}).asks || null,
    /** What the farm's readings make the walk ask in each house. They are of one day: on another only what the houses themselves ask is asked. */
    walk(day) {
      const { asks } = phone.view() || {};
      return asks && asks.day === day ? asks.stops : {};
    },
    /** The water and feed book of the newest copy this phone has, also one the page has not taken in: an open walk holds the page still. */
    newestBook: () => (((phone.view() || {}).plan || {}).lrfNext || {}).waterFeed || {},
    record: (...records) => own(() => records.map(r => phone.record({ day: App.today(), ...r }))),
    takeBack: (...ids) => own(() => ids.forEach(phone.takeBack)),
    mine: phone.mine,
    waits: id => phone.here(id) && line().state !== 'saved',
    line,
    press
  };
})(window);

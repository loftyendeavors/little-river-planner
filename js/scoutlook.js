/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Photos of what the grower can't name, on their way to Scout and back. Nothing goes before "Send to Scout" is pressed. What goes is up to three
 * photos, the crop, and the names the walk lists for it: never the farm, the bed, the day or the place. With no signal the photos wait on this
 * device and go by themselves. An answer that comes while a walk is open is kept beside the plan until the walk is closed, because a walk closes
 * when the plan changes under it. A guess names nothing: only the grower does (js/walkfinds.js). */
(function (root) {
  'use strict';
  const App = root.LRFApp;
  const K = root.LRFWalkLog;
  const F = root.LRFCore;
  const Thumbs = root.LRFThumbs;
  if (!App || !K || !F || !Thumbs) return;

  const KEY = 'lrf-scout-look';
  const CAN = 'lrf-scout-can-look';
  const WAIT = 60000;   // a little longer than the service itself waits
  const REACH = 10000;
  const HELD = 7 * 86400000;   // an answer stays on the device this long, so that Undo of a name or a photo can't lose what was paid for
  const CROPS = ['tomato', 'cucumber', 'pepper'];
  const BLIGHT = 'If it could be late blight, have a lab or your extension office confirm it before you pull or spray anything.';
  const SAID = {
    month: 'Scout has looked at all the photos this month’s $5 pays for. Name it by hand.',
    none: 'These photos are not on this device. Name it by hand.',
    healthy: 'Scout sees nothing wrong in these photos.',
    lost: 'The connection was lost while Scout was looking. Send the photos again, or name it by hand.',
    failed: 'Scout could not look at these photos. Send them again, or name it by hand.'
  };
  /** Said over the guesses that stand, where one more photo brought no new ones. */
  const AFTER = 'These guesses are from the photos before it.';
  const MORE = { month: 'The new photo was not looked at: this month’s $5 for photos is spent.', healthy: 'Scout sees nothing wrong with the new photo.', failed: 'The new photo was not looked at.' };
  /** What a problem is called to Scout, where the walk's own word is too short to be told from its neighbor. */
  const WORDS = {
    mites: 'spider mites', bacterial: 'bacterial spot or speck on a leaf (which of the two cannot be told)', bactSpeck: 'bacterial speck', bactSpot: 'bacterial spot', earlyBlight: 'early blight or target spot',
    tswv: 'tomato spotted wilt virus', grayMold: 'gray mold on leaves or stems', grayMoldFruit: 'gray mold on fruit', russetMites: 'tomato russet mites', septoria: 'Septoria leaf spot', nDef: 'low nitrogen',
    pDef: 'low phosphorus', kDef: 'low potassium', yellowLower: 'low magnesium', feDef: 'low iron', bDef: 'low boron', caDef: 'low calcium', sDef: 'low sulfur', mnDef: 'low manganese'
  };

  const isObj = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
  const keyOf = item => item.walk + '|' + item.find;
  const stamp = () => new Date().toISOString();
  const listeners = new Set();
  const tell = () => [...listeners].forEach(fn => fn());

  /**
   * What was sent from this device, and for some days what came back: { key: { walk, find, crop, names, photos: [id], at, more?, left?, got?, kept? } }. `more` is a
   * photo added to ones Scout has looked at, `left` when the photos went, `kept` once the plan has had the answer. Another window of this browser reads and writes the same list.
   */
  let asks = {}, isStored = true;
  function load() {
    if (!isStored) return;
    try {
      const kept = JSON.parse(root.localStorage.getItem(KEY) || '{}');
      asks = Object.fromEntries(Object.entries(isObj(kept) ? kept : {}).filter(([, x]) => isObj(x) && x.walk && x.find && x.at && Array.isArray(x.names) && Array.isArray(x.photos)));
    } catch { /* what can't be read is left as it was */ }
  }
  function store() {
    try {
      root.localStorage.setItem(KEY, JSON.stringify(asks));
      isStored = true;
    } catch {
      isStored = false;   // it is still sent while the page stays open
    }
    tell();
  }
  load();

  const linked = () => {
    const to = App.crew || root.LRFPutAway?.on || !App.feature('water') ? null : App.linkService?.();
    return to && /^https:\/\/lrf-plan-sync\.[a-z0-9-]+\.workers\.dev$/.test(to.base) ? to : null;
  };
  /** The farm's own service, once it can look at photos for the owner. None for a helper, or in a practice copy. */
  const service = () => (App.sync()?.riverEnabled?.() ? linked() : null);
  /** Whether photos can be sent, now or once there is signal: a planner opened out of reach goes by what the service said the last time. */
  function isReady() {
    const to = linked();
    if (!to) return false;
    if (service()) return true;
    try {
      return root.localStorage.getItem(CAN) === to.base;
    } catch {
      return false;
    }
  }
  /** Keeps what the service says of itself for a day that begins with no signal. */
  function note() {
    const to = service();
    try {
      if (to) root.localStorage.setItem(CAN, to.base);
      else if (App.sync()?.info?.().status === 'in-step') root.localStorage.removeItem(CAN);
    } catch { /* then the photos are only kept on such a day */ }
  }

  /** The crop a find is on: what stood in its beds that day, else the one crop of the house. '' where that can't be told. */
  function cropOf(engine, gardenId, day, bedIds) {
    const stood = F.units(engine, gardenId, day).climate.occupants.filter(o => CROPS.includes(o.crop));
    const there = new Set((bedIds.length ? stood.filter(o => bedIds.includes(o.bedId)) : stood).map(o => o.crop));
    return there.size === 1 ? [...there][0] : '';
  }
  /** The names Scout may choose from, of those the house's walk lists: [{ code, words }]. */
  const namesFor = (entries, crop) => entries.filter(x => F.PROBLEMS[x.code] && (!F.PROBLEMS[x.code].crops?.length || F.PROBLEMS[x.code].crops.includes(crop)))
    .map(({ code, words }) => ({ code, words: (WORDS[code] || words).replace(/[^a-zA-Z ,()'’-]+/g, ' ').trim().slice(0, 80) }));

  const isOpen = row => isObj(row) && row.code === 'unknown' && !row.keptUnknown;
  const idsOf = row => (row.photos?.length ? row.photos : [row.photo]).filter(Boolean);
  /** Whether what was sent still stands in the plan: the find has no name, its photos are the ones sent, and sending them was not undone. */
  function isMeant(ask, book = App.state.plan?.lrfNext?.waterFeed) {
    const walk = book?.walks?.[ask.walk], row = walk?.problems?.[ask.find];
    return isOpen(row) && idsOf(row).join() === ask.photos.join() && (Boolean(ask.more) || walk.suggestions?.[ask.find]?.askedAt === ask.at);
  }
  const photosOf = ask => ask.photos.map(id => Thumbs.get(id)).filter(uri => /^data:image\/jpeg;base64,/.test(uri || '')).slice(0, 3).map(uri => uri.split(',')[1]);

  const failed = why => ({ state: 'failed', names: [], check: SAID[why], more: MORE[why] || MORE.failed });
  /** The service's answer as the plan keeps it. Only names that were offered are taken from it. */
  function read(ask, data) {
    const text = v => (typeof v === 'string' ? v.trim() : ''), offered = new Set(ask.names.map(x => x.code));
    const names = (Array.isArray(data?.guesses) ? data.guesses : []).filter(g => offered.has(g?.code)).slice(0, 3).map(g => ({ code: g.code, likely: text(g.likely), why: text(g.why) }));
    let check = text(data?.check);
    if (data?.healthy) check = [SAID.healthy, check].filter(Boolean).join(' ');
    if (names.some(x => x.code === 'lateBlight') && !/extension office/i.test(check)) check = [check, BLIGHT].filter(Boolean).join(' ');
    return names.length ? { state: 'answered', names, check } : data?.healthy ? { ...failed('healthy'), check } : failed('failed');
  }

  async function fetchFor(wait, url, options) {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), wait);
    try {
      const res = await fetch(url, { signal: ctl.signal, credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', ...options });
      return { ok: res.ok, data: options.method === 'POST' ? await res.json().catch(() => null) : null };
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
  /** Whether the service can be reached. Asked first, since photos that were lost on their way may have been looked at and paid for. */
  const isReached = async to => Boolean(await fetchFor(REACH, to.base + '/', { mode: 'no-cors' }));
  /** One request, made once. */
  async function send(ask, photos, to) {
    const res = await fetchFor(WAIT, to.base + '/look', {
      method: 'POST', redirect: 'error', headers: { Authorization: 'Bearer ' + to.key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ crop: ask.crop, names: ask.names, photos })
    });
    if (!res) return failed('lost');
    return res.ok && res.data ? read(ask, res.data) : failed(res.data?.why === 'month' ? 'month' : 'failed');
  }

  /** Photos that left and brought nothing back, from a page that was closed or another window, are not sent again unasked. Until then they are waited for. */
  let later = 0;
  function giveUp() {
    clearTimeout(later);
    for (const [key, ask] of Object.entries(asks).filter(([, x]) => x.left && !x.got)) {
      const rest = Date.parse(ask.left) + WAIT + 5000 - Date.now();
      if (rest > 0) later = setTimeout(run, rest);
      else {
        asks[key] = { ...ask, got: { ...failed('lost'), at: stamp() } };
        store();
      }
    }
  }

  let busy = false;
  async function run() {
    if (busy || !App.state.ready || App.windowState()) return;
    busy = true;
    try {
      load();
      giveUp();
      for (;;) {
        const [key, ask] = Object.entries(asks).find(([, x]) => !x.got && !x.left) || [];
        if (!ask) break;
        if (!isMeant(ask)) {   // named, left unknown, taken out, changed or undone since: there is nothing left to ask
          delete asks[key];
          store();
          continue;
        }
        const to = service(), photos = photosOf(ask);
        let got = photos.length ? null : failed('none');
        if (!got) {
          if (!to || navigator.onLine === false || !(await isReached(to))) break;
          load();
          if (App.windowState()) break;
          if (asks[key]?.at !== ask.at || asks[key].left || !isMeant(ask)) continue;
          asks[key] = { ...ask, left: stamp() };
          store();
          got = await send(ask, photos, to);
        }
        load();
        if (asks[key]?.at !== ask.at) continue;   // sent anew, or named, while this one was on its way
        asks[key] = { ...ask, got: { ...got, at: stamp() } };
        store();
      }
    } finally {
      busy = false;
      tell();
    }
    keep();
  }

  /** What an ask brought, beside what the plan holds already: guesses that stand are not lost to a photo that brought none. */
  function outcomeOf(book, ask) {
    const kept = book?.walks?.[ask.walk]?.suggestions?.[ask.find], { got } = ask;
    if (got.state === 'answered' || kept?.state !== 'answered' || !kept.names?.length) return { ...got, askedAt: ask.at };
    const before = (kept.check || '').split(AFTER).at(-1).trim();
    return { state: 'answered', names: kept.names, check: [got.more, AFTER, before].filter(Boolean).join(' '), askedAt: kept.askedAt, at: got.at };
  }
  const into = (book, ask) => {
    const [gardenId, day] = ask.walk.split('|'), { state, names, check, askedAt, at } = outcomeOf(book, ask);
    return K.suggest(book, gardenId, day, { find: ask.find, state, askedAt, names, check, at });
  };
  /** Whether a book has nothing to take from an ask: it holds what came back, or the ask no longer stands there. */
  function isSettled(book, ask) {
    if (!isMeant(ask, book)) return true;
    const kept = book.walks[ask.walk].suggestions?.[ask.find], due = outcomeOf(book, ask);
    return kept?.state === due.state && kept.askedAt === due.askedAt && (due.askedAt === ask.at || kept.check === due.check);
  }
  /** Puts what came back into the plan, once no walk is open, and once only: undone, it stays undone until the grower goes on with the find. */
  function keep() {
    if (root.LRFWalkView.isOpen() || !App.state.ready || App.windowState()) return;
    load();
    for (const [key, ask] of Object.entries(asks).filter(([, x]) => x.got)) {
      if (!ask.kept && isMeant(ask)) {
        const book = App.state.plan.lrfNext.waterFeed;
        try {
          if (!isSettled(book, ask) && !App.saveWaterFeed(into(book, ask), 'Scout looked at your photos')) return;
        } catch { /* a find that can't take it is named by hand */ }
        asks[key] = { ...ask, kept: true };
      } else if (Date.now() - Date.parse(ask.got.at) > HELD) delete asks[key];
      else continue;
      store();
    }
  }

  /** Sends a find's photos, which the plan holds by now. at: when the plan says they were sent; more: one was added to photos Scout has looked at. */
  function ask(item, { crop, names }, { at = stamp(), photos, more = false }) {
    load();
    asks[keyOf(item)] = { walk: item.walk, find: item.find, crop, names, photos, at, ...(more ? { more } : {}) };
    store();
    run();
  }

  /** Where a find stands with Scout: null where it was never sent, else { state: looking, queued, away, answered or failed, names, check }. */
  function stateOf(book, item) {
    const mine = asks[keyOf(item)], kept = book?.walks?.[item.walk]?.suggestions?.[item.find];
    if (mine && isMeant(mine, book)) {
      if (mine.got) return outcomeOf(book, mine);
      return { state: !mine.left && (navigator.onLine === false || !service()) ? 'queued' : 'looking', names: [] };
    }
    if (kept?.state === 'answered' && kept.names?.length) return kept;
    return kept ? { ...kept, state: kept.state === 'waiting' ? 'away' : kept.state, names: [] } : null;
  }

  root.LRFScoutLook = {
    ready: isReady,
    cropOf, namesFor, ask, stateOf, BLIGHT,
    /** The book with the answers the plan doesn't hold yet. A walk works from it, so that they are kept with what the grower does next and are not undone with it. */
    settle(book) {
      return Object.values(asks).reduce((to, ask) => (ask.got && !isSettled(to, ask) && outcomeOf(to, ask).state === 'answered' ? into(to, ask) : to), book);
    },
    on(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    }
  };
  const goOn = first => {
    first();
    run();
  };
  for (const name of ['online', 'offline']) root.addEventListener(name, () => goOn(tell));
  root.addEventListener('lrf:walk-closed', () => setTimeout(goOn, 0, keep));
  root.addEventListener('storage', e => {
    if (e.key !== KEY) return;
    load();
    goOn(tell);
  });
  App.on('sync', () => {
    note();
    if (Object.keys(asks).length) run();
  });
})(window);

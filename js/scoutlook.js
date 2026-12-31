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
  const WAIT = 60000;   // a little longer than the service itself waits
  const CROPS = ['tomato', 'cucumber', 'pepper'];
  const BLIGHT = 'If it could be late blight, have a lab or your extension office confirm it before you pull or spray anything.';
  const SAID = {
    month: 'Scout has looked at all the photos this month’s $5 pays for. Name it by hand.',
    none: 'These photos are not on this device. Name it by hand.',
    healthy: 'Scout sees nothing wrong in these photos.',
    failed: 'Scout could not look at these photos. Send them again, or name it by hand.'
  };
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

  /** What was sent from this device and is not in the plan yet: { key: { walk, find, crop, names, at, got? } }. */
  let asks = {};
  try {
    const kept = JSON.parse(root.localStorage.getItem(KEY) || '{}');
    if (isObj(kept)) asks = Object.fromEntries(Object.entries(kept).filter(([, x]) => isObj(x) && x.walk && x.find && Array.isArray(x.names)));
  } catch { /* storage that can't be read holds nothing that waits */ }
  function store() {
    try {
      root.localStorage.setItem(KEY, JSON.stringify(asks));
    } catch { /* it is still sent while the page stays open */ }
    tell();
  }

  /** The farm's own service, once it can look at photos for the owner. None for a helper, or in a practice copy. */
  function service() {
    if (App.crew || root.LRFPutAway?.on || !App.feature('water') || !App.sync()?.riverEnabled?.()) return null;
    const s = App.linkService?.();
    return s && /^https:\/\/lrf-plan-sync\.[a-z0-9-]+\.workers\.dev$/.test(s.base) ? s : null;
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

  const findOf = ask => App.state.plan?.lrfNext?.waterFeed?.walks?.[ask.walk]?.problems?.[ask.find];
  const isOpen = row => isObj(row) && row.code === 'unknown' && !row.keptUnknown;
  const photosOf = row => (row.photos?.length ? row.photos : [row.photo]).filter(Boolean).map(id => Thumbs.get(id)).filter(uri => /^data:image\/jpeg;base64,/.test(uri || '')).slice(0, 3).map(uri => uri.split(',')[1]);

  /** The service's answer as the plan keeps it. Only names that were offered are taken from it. */
  function read(ask, data) {
    const text = v => (typeof v === 'string' ? v.trim() : ''), offered = new Set(ask.names.map(x => x.code));
    const names = (Array.isArray(data?.guesses) ? data.guesses : []).filter(g => offered.has(g?.code)).slice(0, 3).map(g => ({ code: g.code, likely: text(g.likely), why: text(g.why) }));
    let check = text(data?.check);
    if (data?.healthy) check = [SAID.healthy, check].filter(Boolean).join(' ');
    if (names.some(x => x.code === 'lateBlight') && !/extension office/i.test(check)) check = [check, BLIGHT].filter(Boolean).join(' ');
    return names.length ? { state: 'answered', names, check } : { state: 'failed', names, check: data?.healthy ? check : SAID.failed };
  }

  /** One request. null where there was no signal, so that it goes again later. */
  async function send(ask, photos, to) {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), WAIT);
    try {
      const res = await fetch(to.base + '/look', {
        method: 'POST', signal: ctl.signal, redirect: 'error', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer',
        headers: { Authorization: 'Bearer ' + to.key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ crop: ask.crop, names: ask.names, photos })
      });
      const data = await res.json().catch(() => null);
      if (res.ok) return read(ask, data);
      return { state: 'failed', names: [], check: data?.why === 'month' ? SAID.month : SAID.failed };
    } catch {
      return ctl.signal.aborted ? { state: 'failed', names: [], check: SAID.failed } : null;   // one that ran out of time may have been charged for, so it is not sent again unasked
    } finally {
      clearTimeout(timer);
    }
  }

  let busy = false;
  async function run() {
    if (busy || !App.state.ready) return;
    busy = true;
    try {
      for (;;) {
        const to = service(), [key, ask] = Object.entries(asks).find(([, x]) => !x.got) || [];
        if (!ask) break;
        const row = findOf(ask);
        if (!isOpen(row)) {   // named, left unknown or taken out since: there is nothing left to ask
          delete asks[key];
          store();
          continue;
        }
        if (!to || navigator.onLine === false) break;
        const photos = photosOf(row);
        const got = photos.length ? await send(ask, photos, to) : { state: 'failed', names: [], check: SAID.none };
        if (!got) break;
        if (asks[key] !== ask) continue;   // asked again, or named, while this one was on its way
        asks[key] = { ...ask, got: { ...got, at: stamp() } };
        store();
      }
    } finally {
      busy = false;
      tell();
    }
    keep();
  }

  const into = (book, ask) => {
    const [gardenId, day] = ask.walk.split('|');
    return K.suggest(book, gardenId, day, { find: ask.find, state: ask.got.state, askedAt: ask.at, names: ask.got.names, check: ask.got.check, at: ask.got.at });
  };
  /** Puts what came back into the plan, once no walk is open. */
  function keep() {
    if (root.LRFWalkView.isOpen() || !App.state.ready) return;
    for (const [key, ask] of Object.entries(asks).filter(([, x]) => x.got)) {
      if (isOpen(findOf(ask))) {
        try {
          if (!App.saveWaterFeed(into(App.state.plan.lrfNext.waterFeed, ask), 'Scout looked at your photos')) return;
        } catch { /* a find that can't take it is named by hand */ }
      }
      delete asks[key];
      store();
    }
  }

  /** Sends a find's photos, which the plan holds by now. */
  function ask(item, crop, names) {
    asks[keyOf(item)] = { walk: item.walk, find: item.find, crop, names, at: stamp() };
    store();
    run();
  }

  /** Where a find stands with Scout: null where it was never sent, else { state: looking, queued, away, answered or failed, names, check }. */
  function stateOf(book, item) {
    const mine = asks[keyOf(item)], kept = book?.walks?.[item.walk]?.suggestions?.[item.find];
    const answered = kept?.state === 'answered' && kept.names?.length ? kept : null;
    if (mine && !mine.got) return { state: navigator.onLine === false || !service() ? 'queued' : 'looking', names: [] };
    if (mine?.got && (mine.got.state === 'answered' || !answered)) return mine.got;
    if (answered) return answered;
    return kept ? { ...kept, state: kept.state === 'waiting' ? 'away' : kept.state, names: [] } : null;
  }

  root.LRFScoutLook = {
    ready: () => Boolean(service()),
    cropOf, namesFor, ask, stateOf, BLIGHT,
    /** The book with an answer the plan doesn't hold yet, so that a name can be taken from it in the same save. */
    settle(book, item) {
      const mine = asks[keyOf(item)];
      return mine?.got?.state === 'answered' ? into(book, mine) : book;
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
  App.on('sync', () => Object.keys(asks).length && run());
})(window);

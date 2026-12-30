/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The seed count by voice (#1262): the grower says the packet in hand, Scout finds its row, writes it down and says it back. Saying it back is the
 * save: "no" or "undo" takes it back. What a sentence means is js/counttalk.js; the list and the saving are js/seedcount.js's own (spoken), so a
 * packet said and a packet pressed leave one record. The bar, her voice and the microphone are the day's jobs' (js/scoutguide.js, host).
 *
 * The question that is open is on.q = { page, row, of, by, quantity, last }, as js/counttalk.js asks it; on.was is what is known of its packet so far.
 * js/seedcount.js tells of every drawing of the page (drawn): a row pressed by thumb, or counted on another phone, is followed from there.
 */
(root => {
  'use strict';
  const T = root.LRFCountTalk, SL = root.LRFSeedLib, App = root.LRFApp;
  const Page = () => root.LRFSeedCount.spoken, Guide = () => root.LRFScoutGuide, Bar = () => root.LRFRiverBar;
  const { SAID } = T;
  const MISSES = 3, QUIET = 8;       // times she asks again what she didn't get; turns of nothing said, a quarter of a minute each, before she waits
  const PATIENCE = 15000;            // a packet is looked for, and looked into, before its name is said
  const MANY = 3;                    // more rows than a thumb changes at once came from another device, and lead nowhere
  const MIDWAY = ['open', 'size', 'how', 'seeds', 'far'];
  let on = null;

  // ── the rows ──
  const viewOf = r => T.view(r, Page().size(r.key));
  const views = () => Page().list().rows.map(viewOf);
  const rowOf = key => Page().list().rows.find(r => r.key === key);
  const nameOf = v => T.label(v, views());
  const stateOf = r => JSON.stringify([r.counted, r.asksYear, r.mark, r.lot && [r.lot.quantity, r.lot.year]]);
  const states = () => new Map(Page().list().rows.map(r => [r.key, stateOf(r)]));
  /** Runs what changes the page, and tells which rows it changed. */
  function changed(run) {
    const was = on.states, busy = on.busy;
    on.busy = true;
    const got = run();
    if (!on) return { got, keys: [] };
    on.busy = busy;
    on.states = states();
    return { got, keys: [...on.states].filter(([key, now]) => was.get(key) !== now).map(([key]) => key) };
  }

  // ── saying and asking ──
  function tell(part, note = '') {
    on.told.push(part);
    on.note = note;
  }
  function say(then) {
    const parts = on.told, { note } = on;
    on.told = [];
    on.note = '';
    on.asked = false;
    on.ctl.say(parts, note, () => {
      on.asked = true;
      if (then) then();
      else if (on.deaf) on.ctl.wait();
      else on.ctl.listen();
    });
  }
  const asking = () => ({ ...on.q, planYear: App.planYear(), rows: views() });
  /** Puts a question: on her card, its rows outlined, and aloud. again: in its longer words. */
  function ask(q, { again, still } = {}) {
    const fresh = on.q !== q;
    on.q = q;
    if (fresh) {
      changed(() => (q.page === 'end' ? Page().end() : Page().show((q.of || [q.row]).filter(Boolean).map(v => v.key))));
      const why = T.lead(asking());
      if (why) tell(why);
    }
    const words = T.question(asking());
    on.ctl.card(words);
    on.told.push(again ? words.again : words.asks);
    say(still ? () => on.ctl.wait() : null);
  }
  function askAgain() {
    on.fresh = false;                                 // what she asks again stands between the last packet and a "no"
    ask(on.q, { again: true });
  }
  function miss() {
    if (++on.misses < MISSES) {
      tell(SAID.miss, 'Didn’t catch that');
      return askAgain();
    }
    on.misses = 0;
    wait(SAID.wait);
  }
  function wait(part) {
    on.fresh = false;
    on.told.push(part);
    say(() => on.ctl.wait());
  }

  // ── from packet to packet ──
  /** Asks a row what the page would ask of it: the year where only that is missing, else how much is left. just: it is the packet of a moment ago, and needs no name. */
  function askRow(r, just = false) {
    const row = viewOf(r);
    Object.assign(on, { was: {}, named: false });
    ask({ page: row.asksYear ? 'year' : row.lot && row.packet.packs > 1 ? 'full' : 'row', row, just });
  }
  /** The next packet not counted yet, from this row on and round to the top; the end where none is left. */
  function next(key) {
    const rows = Page().shown(), from = rows.findIndex(r => r.key === key), open = [...rows.slice(from + 1), ...rows.slice(0, from + 1)].find(r => !r.counted && !on.skipped.has(r.key));
    if (open) return askRow(open);
    end();
  }
  /** still: the grower said stop, so she says how it stands and the microphone stays shut. */
  function end(still = false) {
    const list = Page().list(), { now } = SL.countShort(list);
    Object.assign(on, { was: {}, named: false, stopped: still });
    for (const part of T.sums(list, now, Page().dayOf)) on.told.push(part);
    ask({ page: 'end' }, { still });
  }
  /** Where the page stands: her question again, or the row that comes next where the one she asked about is settled. */
  function turn() {
    if (!on || !on.ctl || on.held || on.ctl.paused()) return;
    on.ctl.hears(!on.deaf);
    const { q } = on;
    if (!q) {                                         // dropped while she waited, for a packet pressed meanwhile: that one, where something of it is missing
      const r = rowOf(on.from);
      return r && !r.counted ? askRow(r) : next(on.from);
    }
    if (q.page === 'end') return Page().list().counted === Page().list().rows.length ? end() : next(on.from);
    const keys = q.row ? [q.row.key] : (q.of || []).map(v => v.key);
    if (keys.some(key => !rowOf(key)) || (q.row && rowOf(q.row.key).counted && !on.named)) return next(on.from);
    if (q.page === 'size' && Page().size(q.row.key)) return one(viewOf(rowOf(q.row.key)), on.was);      // the size she asked for, by thumb
    askAgain();
  }

  // ── what was said ──
  function heard(text) {
    if (!on || !on.q) return;
    on.quiet = 0;
    const h = T.hear(asking(), text), { page } = on.q;
    if (!h) return page === 'name' ? unknown() : miss();
    const does = {
      stop: () => {
        tell(SAID.stop);
        end(true);
      },
      short: () => end(),
      wait: () => wait(SAID.time),
      repeat: askAgain,
      undo,
      skip,
      yes: () => {
        if (page === 'end') {                         // nothing is ordered by voice, and the sheet is where it is
          tell(SAID.order);
          return askAgain();
        }
        if (!['maybe', 'far', 'back'].includes(page)) return miss();
        return on.asked ? yes() : askAgain();         // a yes from before she was through is to nothing the grower has heard
      },
      no,
      name: () => unknown(h),
      count: () => count(h)
    }[h.do];
    if (h.do !== 'wait' && h.do !== 'repeat') on.misses = 0;
    does();
  }
  function count(h) {
    const { page, row, of } = on.q, has = v => h.rows.some(r => r.key === v.key), empty = h.full === 0 || h.level === 0;
    const unopened = page === 'full' && !h.named && (empty || h.full != null || h.all);   // it answers "unopened?"
    const several = !(empty && !h.full && !h.level) && on.last?.row.packet?.packs > 1;   // and it could be of several packets before
    if (h.fix && on.fresh && page !== 'back' && !begun() && !(unopened && !several)) {
      if (h.named || !(empty || unopened)) return fix(h);
      tell(SAID.whose);                               // "no, none", or "no, one full": the packet before, or the one she asks about
      return askAgain();
    }
    on.fresh = false;
    const here = h.named && h.sure && row && has(row) && (page === 'year' ? !says(h) : MIDWAY.includes(page));   // the packet she asks about, by its name
    if (h.named && !here) {
      const carried = page === 'maybe' || page === 'name' || (page === 'which' && h.rows.every(r => of.some(v => v.key === r.key)));
      return place(h.rows, T.joined(page, carried ? on.was : {}, h), h.sure);
    }
    if (!on.asked && !here) return askAgain();        // half of a question was heard: nobody can say which packet it is for
    if (page === 'end' || page === 'back') return miss();
    if (['maybe', 'which', 'name'].includes(page)) {  // how much, and still not of which
      on.was = T.joined(page, on.was, h);
      return askAgain();
    }
    if (page === 'year') return (h.year || h.noYear) && !says(h) ? saveYear(row, h) : miss();
    if ((page === 'size' || page === 'seeds') && (h.near || h.heavy)) return miss();        // no picture stands for what a full one holds
    one(row, T.joined(page, on.was, h));
  }
  const says = s => ['level', 'full', 'all', 'number', 'grams', 'near', 'heavy'].some(k => s[k] != null);
  /** Whether a packet was begun and isn't down yet: "undo" and "no, half" are said of that one, and not of the last one saved. */
  const begun = () => on.named || MIDWAY.includes(on.q.page) || says(on.was);
  /** The packet a name means: taken, asked about, or asked between. */
  function place(named, s, sure = true) {
    const rows = named.map(v => rowOf(v.key)).filter(Boolean).map(viewOf);      // as they stand now: one of them may just have been taken back
    if (!rows.length) return onward();
    const p = T.pick(rows, s);
    Object.assign(on, { was: s, named: true });
    if (!sure) return ask({ page: 'maybe', row: p.one || p.of[0], rows, fits: rows });
    if (p.of) return ask({ page: 'which', of: p.of, by: T.apart(p.of).by });
    one(p.one, s);
  }
  /** What was said of one packet: saved, or the rest of it asked. */
  function one(row, s) {
    const got = T.left(row, s, SL);
    if (got.full != null) s = { ...s, full: got.full, number: undefined };
    on.was = s;
    if (!got.ask) return save(row, { ...s, size: got.size }, got.quantity);
    if (got.ask === 'differs') {
      tell(SAID.differs);
      return next(on.from);
    }
    if (SAID[got.ask] || got.ask === 'how') {         // it can't be taken as it was said
      if (SAID[got.ask] || s.full != null) tell(SAID[got.ask] || SAID.near);
      on.was = Object.fromEntries(['full', 'year', 'noYear', 'size'].filter(k => s[k] != null).map(k => [k, s[k]]));
      return ask({ page: got.ask === 'grams' && s.full == null ? 'seeds' : howPage(row, s), row });
    }
    if (got.ask === 'open' && s.level === 1) tell(SAID.near);
    ask({ page: got.ask, row, quantity: got.quantity });
  }
  /** Where the amount is asked once more. Of several packets "none" could be the open one or all of them, so the unopened ones are asked first, and kept. */
  const howPage = (row, s) => (s.full != null ? 'open' : row.lot && row.packet.packs > 1 ? 'full' : 'how');
  function save(row, s, quantity) {
    const { year, size } = s, noYear = s.noYear && !row.year, name = on.named ? nameOf(row) : '';   // a year on record is not taken off by one that can't be read
    const { got: key } = changed(() => Page().save(row.key, { quantity, size, year, noYear }));
    if (!key) return failed();
    on.saves.push({ key, row, s, name: nameOf(row), step: App.state.undo.at(-1) });
    if (App.lastChange()?.stored === false) return failed(key);
    after(key, row.key, T.tells(row, { ...s, noYear }, rowOf(key), name), name);
  }
  function saveYear(row, { year, noYear }) {
    const { got: key } = changed(() => Page().save(row.key, { year, noYear }));
    if (!key) return failed();
    const amount = on.saves.at(-1), follows = amount && amount.key === row.key && !amount.dated && App.state.undo.at(-2) === amount.step;
    on.saves.push({ key, row, s: { year, noYear }, name: nameOf(row), step: App.state.undo.at(-1), dated: true, amount: follows ? amount : null });
    if (App.lastChange()?.stored === false) return failed(key);
    after(key, row.key, T.tells(row, { year, noYear }, rowOf(key), '', true), '');
  }
  function after(key, was, said) {
    Object.assign(on, { last: on.saves.at(-1), fresh: true, from: key });
    on.skipped.delete(was);
    tell(said);
    if (rowOf(key).asksYear) return askRow(rowOf(key), true);
    next(key);
  }
  /** key: the change stands on the page, and only the browser couldn't keep it. It can be taken back as any other. */
  function failed(key) {
    if (key) {
      Object.assign(on, { was: {}, named: false, last: on.saves.at(-1), fresh: true, from: key, q: { page: 'row', row: viewOf(rowOf(key)) } });
      on.ctl.card(T.question(asking()));
    }
    on.told.push(SAID.unsaved);
    say(() => on.ctl.wait());
  }
  /** A name that is on no row. What was said with it is kept, and the name is asked once more; after that the packet is left to the thumb. */
  function unknown(h) {
    on.fresh = false;
    if (['name', 'maybe'].includes(on.q.page)) {
      tell(SAID.hand);
      return onward();
    }
    Object.assign(on, { was: T.joined('name', {}, h), named: true });
    ask({ page: 'name' });
  }
  /** Back to the row she would have asked about, had this packet not come between. */
  function onward() {
    Object.assign(on, { was: {}, named: false });
    next(on.from);
  }

  // ── putting right ──
  function yes() {
    const { page, row, fits, then } = on.q;
    if (page === 'maybe') return place(fits, on.was);
    if (page === 'far') return one(row, { ...on.was, sure: true });
    if (!on.last || App.state.undo.at(-1) !== on.last.step) {   // something was changed since: it is no longer the last one
      tell(SAID.later, 'Use Undo');
      return onward();
    }
    const { amount } = on.last;                       // "back": the last one was the wrong packet, and its year may be a step of its own
    if (!takeBack() || (amount && !takeBack())) return;
    tell(SAID.undone);
    place(then.rows, T.joined('row', {}, then), then.sure);
  }
  function no() {
    const { page, row, then } = on.q;
    if (page === 'maybe' || page === 'which') return ask({ page: 'name' });
    if (page === 'far') {
      on.was = {};
      return ask({ page: howPage(row, on.was), row });
    }
    if (page === 'back') return place(then.rows, T.joined('row', {}, then), then.sure);
    if (page === 'end') return notNow();
    if (on.fresh && on.last && !begun() && page !== 'full') return undo();   // "unopened?" "no" is no word about the last one
    tell(SAID.none);
    askAgain();
  }
  /** "No, half": the last packet once more, with what is said now in the place of what was wrong. */
  function fix(h) {
    const { last } = on;
    if (h.named && !h.rows.some(v => v.key === last.key)) return ask({ page: 'back', last: last.dated && !last.amount ? `the year of ${last.name}` : last.name, then: h });
    if (App.state.undo.at(-1) !== last.step) {        // something was pressed since: it is no longer the last one
      tell(SAID.later, 'Use Undo');
      return askAgain();
    }
    if (last.dated && says(h) && !last.amount) {      // its year was said here and its amount was not: a new amount is counted over the old one
      Object.assign(on, { named: true, fresh: false });
      return one(viewOf(rowOf(last.key)), T.joined('row', {}, h));
    }
    const first = last.dated && says(h) ? last.amount : last;                    // a year that was asked for is a step of its own, after the amount
    if ((first !== last && !takeBack()) || !takeBack()) return;
    const { year, noYear } = last.s, { size } = first.s;
    Object.assign(on, { named: true, fresh: false });
    const s = T.joined('row', says(h) ? JSON.parse(JSON.stringify({ year, noYear, size })) : first.s, h);
    const row = rowOf(first.row.key) ? viewOf(rowOf(first.row.key)) : first.row;
    if (!says(s) && (s.year || s.noYear)) return saveYear(row, s);
    one(row, s);
  }
  /** Takes the last step back, and says why where it can't. The rows it changed, or null. */
  function takeBack() {
    const { got, keys } = changed(() => Page().undo());
    if (got !== 'done') {
      tell(got === 'none' ? SAID.nothing : SAID.later, got === 'none' ? 'Nothing to take back' : 'Use Undo');
      askAgain();
      return null;
    }
    on.saves = on.saves.filter(x => App.state.undo.includes(x.step));
    Object.assign(on, { last: on.saves.at(-1) || null, fresh: false });
    return keys;
  }
  function undo() {
    if (begun()) {                                    // nothing of this packet is down yet
      tell(SAID.okay);
      return onward();
    }
    const keys = takeBack();
    if (!keys) return;
    tell(SAID.undone, 'Taken back');
    const r = keys.map(rowOf).find(x => !x.counted) || rowOf(on.q.row?.key);
    if (!r) return next(on.from);
    on.skipped.delete(r.key);
    askRow(r);
  }
  function skip() {
    const { page, row } = on.q;
    if (page === 'end') return notNow();
    on.fresh = false;
    if (on.named && !row) return onward();
    if (row) {
      on.skipped.add(row.key);
      if (!on.named) on.from = row.key;
    }
    tell(SAID.okay);
    onward();
  }
  const leave = () => on.ctl.close();
  /** "Not now", to the order sheet: the count goes on where one was only asked how it stands. */
  function notNow() {
    on.fresh = false;                                 // how it stands was said between the last packet and what comes next
    const { counted, rows } = Page().list();
    if (on.stopped || counted === rows.length || rows.every(r => r.counted || on.skipped.has(r.key))) return leave();
    next(on.from);
  }

  // ── her keys ──
  function key(which) {
    if (!on || !on.q) return;
    const { page, row, of } = on.q, left = which === 'no';
    on.quiet = on.misses = 0;
    on.asked = true;
    if (page === 'end') {
      if (left) return notNow();
      leave();
      return Page().order();
    }
    if (page === 'row' || page === 'name' || of?.length > 2) return left ? undo() : skip();
    if (of) return place([of[left ? 1 : 0]], on.was);
    if (page === 'maybe' || page === 'far' || page === 'back') return left ? no() : yes();
    if (!left) return Page().type(row.key, page === 'year' ? 'year' : page === 'size' ? 'size' : 'left');
    if (page === 'year') return saveYear(row, { noYear: true });
    one(row, page === 'full' ? T.joined('full', on.was, { full: 0 }) : page === 'open' ? T.joined('open', on.was, { level: 0 }) : { ...on.was, full: undefined, number: undefined, grams: undefined, level: 0, all: true });
  }

  // ── the page ──
  /** The page was drawn. Another page over the list keeps her quiet; what was pressed on the list is followed. */
  function drawn() {
    if (!on || !on.ctl || on.busy) return;
    const page = Page().page(), held = away(), back = on.held && !held, paused = on.ctl.paused();
    document.body.classList.toggle('count-held', held);
    if (!on.ready) return;                            // she still asks whether she may listen
    if (held !== on.held) {
      on.held = held;
      if (held) return paused ? undefined : on.ctl.wait();
    } else if (held) return;
    const { keys } = changed(() => {});
    if (paused) {
      if (keys.length) on.fresh = false;              // a "no" after she goes on is about nothing pressed meanwhile
      if (keys.includes(on.q?.row?.key)) Object.assign(on, { was: {}, named: false, from: on.q.row.key, q: null });
      return;
    }
    if (on.q?.page === 'size' && !keys.length && Page().size(on.q.row.key)) return turn();
    if (page === 'end' && on.q?.page !== 'end') return end();
    if (page === 'list' && on.q?.page === 'end') {
      on.fresh = false;
      return Page().list().counted === Page().list().rows.length ? leave() : next(on.from);
    }
    if (!keys.length || keys.length > MANY) return back || (on.q?.row && !rowOf(on.q.row.key)) ? turn() : undefined;
    Object.assign(on, { was: {}, named: false, fresh: false, misses: 0, quiet: 0 });
    const r = keys.map(rowOf).find(x => !x.counted);
    if (r) return askRow(r);                          // by its name: it may have been counted on another phone
    on.from = keys.at(-1);
    next(on.from);
  }

  // ── on and off ──
  /** Whether a page stands over the list that needs the grower's eyes: she is quiet over it. */
  const away = () => !['list', 'end'].includes(Page().page());
  const guest = {
    label: 'Scout counts seed with you',
    patience: PATIENCE,
    share: () => {
      const { counted, rows } = Page().list();
      return rows.length ? counted / rows.length : 0;
    },
    ready() {
      Object.assign(on, { ready: true, states: states(), held: away() });
      if (on.held) return on.ctl.wait();
      if (on.deaf) tell(SAID.deaf, 'Can’t hear you here');
      const first = Page().shown().find(r => !r.counted);
      if (first) askRow(first);
      else end();
      Bar().record(T.stock().map(text => root.LRFScoutDay.formatSpeech(Guide().aloud(text))));
    },
    heard,
    key,
    silent() {
      if (++on.quiet < QUIET) return on.ctl.listen();
      on.quiet = 0;
      wait(SAID.wait);
    },
    deaf() {
      if (on.deaf) return;
      on.deaf = true;
      wait(SAID.deaf);
    },
    again: () => turn(),
    ended: () => off()
  };
  let lock = null, bar = null;
  async function start() {
    if (on) return;
    root.LRFScoutDay.prepare();
    const mine = on = { ctl: null, q: null, was: {}, named: false, told: [], note: '', asked: false, saves: [], last: null, fresh: false, from: '', skipped: new Set(), misses: 0, quiet: 0, stopped: false, ready: false, held: false, busy: false, states: states() };
    const ears = await Bar().hearing().catch(() => 'no');
    if (on !== mine) return;
    on.deaf = ears === 'no';
    on.ctl = Guide().host(guest, ears);
    if (!on.ctl) {                                    // she is going through the day's jobs: her own card says what can be done
      off();
      Bar().open();
      return;
    }
    document.body.classList.add('count-voice');
    bar = new ResizeObserver(([x]) => document.body.style.setProperty('--count-voice', x.target.offsetHeight + 'px'));
    bar.observe(document.getElementById('pguide'));
    stay();
  }
  function off() {
    if (!on) return;
    on = null;
    letGo();
    bar?.disconnect();
    bar = null;
    document.body.classList.remove('count-voice', 'count-held');
    Page().left();
  }
  // a phone that locks itself can't listen, and packets are counted with nothing pressed for minutes on end
  async function stay() {
    lock = await root.navigator.wakeLock?.request('screen').catch(() => null) || null;
    if (!on) letGo();
  }
  function letGo() {
    lock?.release().catch(() => {});
    lock = null;
  }
  document.addEventListener('visibilitychange', () => on && !document.hidden && stay());
  root.addEventListener('online', async () => {
    if (on?.deaf && (await Bar().hearing().catch(() => 'no')) === 'ready' && on) on.deaf = false;
  });

  root.LRFCountVoice = {
    on: () => Boolean(on),
    /** Whether she can count here: she speaks, and this isn't a helper's phone, where she is kept from the plan. */
    can: () => !App.crew && Boolean(Bar()) && !document.getElementById('priver')?.hidden && Bar().speaks(),
    start,
    drawn,
    close() {
      if (on?.ctl) on.ctl.close();
      else off();
    }
  };
})(window);

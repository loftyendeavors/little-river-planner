/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — Crops: every figure a crop rests on.
 *
 * Every crop: a line to a crop, with its price, what is ready this week, what the season gives, the season itself as a bar week by week,
 * and its revenue. A press on a line opens the crop beside the list; × or a second press on the line puts it away. The crop: its year as
 * one picture, a bar to a place (nursery, growing, picked) with its days typed in the bar and what each week gives under them; then bed,
 * trays and seed, harvest and sale, and varieties, which on a phone open in place under a line that says what is in them.
 * Crop figures: one figure of every crop down a column, typed one after the other. Seed is js/seeds.js.
 * "Every crop's defaults", under the three dots, opens the farm's own.
 *
 * Sources names where each figure comes from. A change is typed where the figure stands, and an emptied box goes back to the default.
 * Enter goes on to the next figure, Escape puts back what was there. A figure typed or chosen waits, with a dark edge, until Save: the
 * foot of its card says what the waiting ones do to the season. Save writes them as one step, and what it did is said along the same
 * foot, with one Undo, until the next change. Leaving with something waiting asks. What is pressed and not typed (a price confirmed, a
 * crop or a product added, taken away or renamed) is written at once.
 *
 * Where a figure the crop started with looks wrong, it keeps its field with an orange edge, and Scout's line asks about it; it counts until one of the two keys is pressed.
 * Where a figure is missing, the one Scout would put there stands pale in its field, with where it comes from (js/gaps.js). It counts for
 * nothing: a press takes it, and it then waits for Save as a typed one does. Its × refuses it, on every device.
 *
 * Nothing is written by opening the page, a crop or a place. What is shown is worked out in js/cropdata.js; what is typed is
 * written by the calls of js/appassume.js, first to a draft of the plan (`draft` there), then as one step to the plan itself. "Days counted from" is kept as it stands: see js/cropdata.js, daysToKeep.
 */
(function (root) {
  'use strict';
  const Plan = root.LRFApp, UI = root.LRFUI, P = root.LRFParts, D = root.LRFCropData, N = root.LRFNursery, E = root.LRFEngine, F = root.LRFForecast, Check = root.LRFCropCheck, G = root.LRFGaps;
  let App = Plan;   // the plan, or while `within` runs the plan with what waits for Save in it
  const { h, clear, num, day } = UI;
  const { PLACE, SHORT, IN, FROM, HOW, KINDS, KIND_IDS, plural } = D;
  const $ = UI.$, fig = Check.fig, money = UI.dollars;
  const PATTERN = { weekly: 'Gradually', once: 'Clear', spread: 'On demand' };
  const UNITS = ['each', 'bunch', 'lb', 'pint', 'quart', 'clamshell', 'head', 'stem'];
  // published guidance can wait: it is listed under Check, and neither counted nor flagged
  const QUIET = new Set(['from', 'raise']);
  // below 1400 a whole thing leaves; from 2400 the crop stands open beside a whole list, and from 3000 the prices to confirm too
  const PHONE = root.matchMedia('(max-width: 700px)'), ONE = root.matchMedia('(max-width: 1099px)'), LESS = root.matchMedia('(max-width: 1399px)'), WIDE = root.matchMedia('(min-width: 2400px)'), WIDEST = root.matchMedia('(min-width: 3000px)');
  const SIZES = [PHONE, ONE, LESS, WIDE, WIDEST], STILL = root.matchMedia('(prefers-reduced-motion: reduce)');
  const EASE = 'cubic-bezier(.22,.9,.3,1)', MOVE = { duration: 240, easing: EASE };

  // cur: the crop opened ('farm' for Every crop's defaults; null: none, and the list has the page). shut: the grower closed it on a wide screen, where one stands open.
  // table: Crop figures, and figure: which. parts: the groups open on a phone. from: the planting's card the page was opened from. said: the last
  // answer. focus: the figure the keyboard goes to at the next drawing. asked: places a crop has been given a line for, to set a figure before it is planted there
  // next: the page of next year's beds (js/nextyearpage.js)
  const ui = { cur: null, shut: false, table: false, next: false, figure: 'price', sources: false, sort: 'revenue', dir: 1, show: '', kind: '', pinned: null, query: '', from: null, said: null, focus: null, every: false, open: new Set(), parts: new Set(['bed']), finding: false, menu: false, acting: 0, dirty: true, frame: 0, drawn: null, held: false, asked: new Map(), listScroll: 0, sheetScroll: 0 };
  let thumbsRev = 0, viewShown = false;
  const drawn = { ok: false, eng: null, friends: false, thumbs: -1, size: '', date: '', key: '' };
  const stateKey = () => JSON.stringify([ui.cur, ui.table, ui.next, ui.figure, ui.sources, ui.sort, ui.dir, ui.show, ui.kind, ui.pinned, ui.query, ui.from, ui.every, [...ui.open], [...ui.parts], ui.finding, ui.menu, ui.said ? ui.said.text : '', wait.rev, [...ui.asked.entries()]]);
  const sizeNow = () => SIZES.map(q => +q.matches).join('');
  const friendsNow = () => !!(App.friendsFarm && App.friendsFarm());
  const needsRender = () => ui.dirty || !drawn.ok || drawn.eng !== App.state.engine || drawn.friends !== friendsNow() || drawn.thumbs !== thumbsRev || drawn.size !== sizeNow() || drawn.date !== App.today() || drawn.key !== stateKey();

  // ───────────────────────── the crops ─────────────────────────
  const cache = new WeakMap();
  /** Every crop the page lists, worked out once for an engine. */
  function crops() {
    const eng = App.state.engine, plan = App.state.plan;
    if (cache.has(eng)) return cache.get(eng);
    const shows = App.shows(eng), study = D.study(eng, shows), listed = plan.settings.cropTypeList || {};
    const used = new Map([...study.crops].filter(([, x]) => x.n).map(([id, x]) => [id, x.n]));
    const all = eng.crops().filter(c => root.LRFPanels.isMine(c, used, c.micro ? [] : eng.varietiesOf(c.id), listed));
    const of = id => { const m = D.crop(eng, id, shows, ui.asked.get(id)); if (m) m.issues = D.issuesOf(eng, m); return m; };
    const list = all.map(c => of(c.id)), by = new Map(list.map(m => [m.id, m]));
    const get = id => { if (!by.has(id)) by.set(id, of(id)); return by.get(id); };
    const open = list.filter(m => m.toConfirm).sort((a, b) => b.worth - a.worth);
    const names = list.map(m => UI.cropName(m.c.name)), same = new Set(names.filter((name, i) => names.indexOf(name) !== i));
    const out = { eng, plan, study, list, get, open, same, worth: study.worth, year: study.year, shows };
    cache.set(eng, out);
    return out;
  }
  const loud = m => m.issues.filter(i => !QUIET.has(i.kind));
  const kindOf = m => { const at = m.issues.map(i => KIND_IDS.indexOf(i.kind)); return at.length ? Math.min(...at) : 99; };
  const full = m => `${m.name[0]}${m.name[1] ? `, ${m.name[1]}` : ''}`;
  /** Under a pressed "Microgreens" a crop's own word is enough. */
  const underMicro = () => ui.kind === 'micro' && !ui.table && !LESS.matches;
  /** The name as a list of crops says it: Tomatoes, Grape tomatoes. One that is not known in the plural, or that another crop of the list
   *  is called too, stands as the plan has it. */
  function shownName(m) {
    if (m.hc.micro && underMicro()) return m.name[0];
    const said = UI.cropName(m.c.name);
    return said === m.c.name || crops().same.has(said) ? full(m) : said;
  }
  const unitWord = (unit, n) => (unit === 'each' ? '' : unit === 'lb' || n === 1 ? unit : unit === 'bunch' ? 'bunches' : `${unit}s`);
  const aUnit = unit => (unit === 'each' ? 'each' : `per ${unit}`);
  const price = n => `$${Number(n || 0).toFixed(2)}`;
  const photo = (m, size, variety) => h('span.np-tile', root.LRFThumbs.el(variety && (root.LRFThumbs.has(variety.id) || root.LRFThumbs.pic(variety.id)) ? { varietyId: variety.id, label: variety.name, size } : { cropId: m.id, color: App.state.engine.cropColor(m.c), label: shownName(m), size }));
  /** A key of the page with the name the page's own code and its checks know it by. */
  const key = (words, press, look = {}, data = {}) => { const el = P.key(words, press, look); Object.assign(el.dataset, data); return el; };

  // ───────────────────────── an answer ─────────────────────────
  const top = () => App.state.undo[App.state.undo.length - 1] || null;
  const isUndo = a => a.label === 'Undo';
  function say(text, actions = []) {
    ui.said = { text, actions, step: top() };
    schedule();
  }
  /** What a step of this page did is said on the page, and nowhere else (DESIGN.md, rule 3). Anything else is the toast's, and so is what comes
   * while More covers the page on a phone. */
  function answer(text, actions) {
    if (App.state.view !== 'assume' || !$('morePage').hidden || root.LRFKindsPage.on()) return false;
    const last = App.lastChange(), refused = !!last && last.kind === 'refused' && Date.now() - last.at < 50;
    if (!ui.acting && !refused && !actions.some(isUndo)) return false;
    say(text, actions);
    return true;
  }
  function undo() {
    const said = ui.said;
    if (!said || !said.step || top() !== said.step || !App.undo({ quiet: true, forStep: said.step })) return;
    say(`Undone · ${said.step.label}`);
  }
  /** Run a step of this page. Its answer is shown here; when it is turned down, the figures are drawn again as they stand. */
  function act(run) {
    ui.acting++;
    return Promise.resolve().then(run).then(done => { if (!done) schedule(); return done; }, error => { say(error && error.message ? error.message : 'That could not be saved.'); return false; })
      .finally(() => { ui.acting--; });
  }
  function bar() {
    const said = ui.said;
    if (!said) return null;
    // "Tomatoes: growing 70 to 72 days · 4 plantings…": the crop's name is left out on its own card, and the step itself is bold
    const m = ui.cur && ui.cur !== 'farm' && !ui.table ? crops().get(ui.cur) : null;
    const text = m && said.text.startsWith(m.c.name) ? said.text.slice(m.c.name.length).replace(/^\s*(?:[·,:]\s*)?/, '') : said.text;
    const [head, ...rest] = text.split(' · ');
    return h('div.np-cr-said', { role: 'status', dataset: { hook: 'cd-said' } },
      h('p', h('b', head.replace(/^./, x => x.toUpperCase())), rest.length ? ` · ${rest.join(' · ')}` : ''),
      said.actions.map(a => key(a.label, isUndo(a) ? undo : () => act(a.run), {}, isUndo(a) ? { hook: 'cd-undo' } : { hook: 'cd-offer' })),
      P.key('', () => { ui.said = null; schedule(); }, { icon: 'close', look: 'quiet', label: 'Close this message' }));
  }

  // ───────────────────────── figures that wait for Save ─────────────────────────
  // log: every typing that counts, in order: { id, key, value, place, run, reads, was }. An edit can turn the figures before it (a yield a
  // season into one a week), so they are put in as they were typed, and Save writes what the same typings saved one by one would. items: the
  // last typing of each figure. draft: the plan with all of it put in (js/appassume.js), from which the card and Crop figures are drawn. busy:
  // changes still being worked out, one after the other
  const wait = { log: [], items: new Map(), draft: null, line: Promise.resolve(), busy: 0, rev: 0, asking: false, saving: null };   // saving: settles when the Save at work has ended
  function keepLog(log) {
    wait.log = log;
    wait.items = new Map();
    for (const item of log) { wait.items.delete(item.id); wait.items.set(item.id, item); }
  }
  /** Run with the page's plan being another: a draft, or the plan itself. Only while it runs, so nothing in it may wait. */
  function within(app, run) {
    const was = App;
    App = app;
    root.LRFThings.on(app);
    try { return run(); } finally { App = was; root.LRFThings.on(was); }
  }
  const drafted = run => within(wait.draft ? wait.draft.app : Plan, run);
  /** A figure has a box in more than one place: its name without the place. */
  const figureOf = key => key.replace(/^(strip|row|sheet|ask|sold|none)\|/, '');
  const waits = key => wait.items.has(figureOf(key));
  let made = null;   // while the boxes of a place are made only to be found: figure → { put, reads }
  const known = (key, put, reads) => { if (made) made.set(figureOf(key), { put, reads }); };
  /** The box a waiting figure is typed in, as the plan drawn from has it now: what it reads, and how it is written there. */
  function boxOf(item) {
    if (item.run) return { put: item.run, reads: item.reads ? item.reads() : '' };
    const { place } = item, was = made;
    made = new Map();
    try {
      if (place.crop === 'farm') farmSheet();
      else {
        const m = crops().get(place.crop);
        if (!m) return null;
        if (place.at === 'ask') priceBox(m, 'ask');
        else if (place.at === 'table') { const C = columns(place.figure); for (const c of C) c[3](m); } else cropSheet(m);
      }
      return made.get(item.id) || null;
    } finally { made = was; }
  }
  /** Write one waiting figure to a draft. Answers the figure with what its answer offers there, or null where it changed nothing. */
  async function putIn(draft, item) {
    const steps = draft.steps.length, owns = draft.owns.length, offers = draft.offers.length;
    draft.refused = '';
    await within(draft.app, () => { const box = boxOf(item); return box && box.put(item.value); });
    return draft.steps.length > steps ? { ...item, owns: draft.owns.slice(owns), offers: draft.offers.slice(offers) } : null;
  }
  const readsNow = item => within(Plan, () => (boxOf(item) || { reads: null }).reads);
  /** A list of typings put into a new draft of the plan as it stands, in order. `log`: those that change something there. */
  async function draftOf(typed) {
    const draft = Plan.draft(), log = [], refused = [];
    for (const item of typed) {
      const put = await putIn(draft, item);
      if (put) log.push(put);
      else if (draft.refused) refused.push(draft.refused);
    }
    return { draft, log, refused };
  }
  /**
   * Do two plans say the same? The order figures were first typed in is no difference, nor is a list left empty. A figure emptied (null) is
   * one: it hides the library's, which a figure never typed lets through.
   */
  function same(a, b) {
    const none = x => x === undefined || (x !== null && typeof x === 'object' && !Object.keys(x).length);
    if (a === b || a === null || b === null) return a === b;
    if (none(a) || none(b)) return none(a) && none(b);
    if (typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
    if (Array.isArray(a) && a.length !== b.length) return false;
    if (Array.isArray(a) && a.every(x => x && x.id)) { const there = new Map(b.map(x => [x && x.id, x])); return a.every(x => same(x, there.get(x.id))); }
    return [...new Set([...Object.keys(a), ...Object.keys(b)])].every(k => same(a[k], b[k]));
  }
  const planOf = draft => draft.app.state.plan;
  /** What waits from now on, and its draft. Where the plan would come out as it is, nothing does. */
  function use(log, draft) {
    const some = log.length > 0 && !same(planOf(draft), draft.base);
    keepLog(some ? log : []);
    wait.draft = some ? draft : null;
  }
  /** Everything that waits, drafted again. What changes nothing waits no more. */
  async function redraft() {
    const next = await draftOf(wait.log);
    use(next.log, next.draft);
    return next.refused;
  }
  /** One after the other: a figure typed while the one before is being worked out is worked out on top of it. */
  function inLine(run) {
    wait.busy++;
    $('cdWrap').setAttribute('aria-busy', 'true');
    const done = wait.line.then(run).catch(error => { say(error && error.message ? error.message : 'That could not be taken.'); return false; }).finally(() => { if (!--wait.busy) $('cdWrap').removeAttribute('aria-busy'); wait.rev++; schedule(); });
    wait.line = done;
    return done;
  }
  /**
   * A figure typed or chosen: it waits for Save. `run(value)` writes one that has no box of its own, and `reads()` says what the plan has for
   * it. Answers whether it was taken: turned down, what waited before still does. Typed while a Save is at work, it waits for the next one.
   */
  function hold(key, value, run, reads) {
    const id = figureOf(key), scope = key.split('|');
    const place = scope[0] === 'ask' ? { at: 'ask', crop: scope[1] } : ui.table ? { at: 'table', figure: ui.figure, crop: scope[1] } : { at: 'card', crop: ui.cur };
    return inLine(async () => {
      await wait.saving;
      if (!wait.draft || wait.draft.base !== Plan.state.plan) await redraft();
      const had = wait.items.get(id), item = had ? { ...had, value } : { id, key, value, place, run, reads }, draft = wait.draft || Plan.draft();
      if (!had) item.was = readsNow(item);
      // typed again, its last typing alone will do where the plan comes out the same: one put back to what the plan has waits no more
      const alone = had ? await draftOf([...wait.log.filter(x => x.id !== id), item]) : null;
      const put = id === 'confirm' && had ? null : await putIn(draft, item);
      if (id === 'confirm' && had) use(alone.log, alone.draft);   // a list of crops, given whole each time
      else if (put) use(...(alone && !alone.refused.length && same(planOf(alone.draft), planOf(draft)) ? [alone.log, alone.draft] : [[...wait.log, put], draft]));
      else if (draft.refused) { say(draft.refused); return false; }
      ui.said = null;
      return true;
    });
  }
  /** Nothing waits any more, and every box reads as the plan does. A Save already at work is not called back: its Undo is. */
  function letGo() {
    if (wait.saving) return;
    use([]);
    wait.rev++;
    ui.said = null;
    schedule();
  }
  /** The undo key, while figures wait: the last typing or choice is taken off. The plan's own last step is not what the grower means then. */
  function takeBack() {
    if (App.state.view !== 'assume' || !wait.items.size && !wait.busy) return false;
    inLine(async () => {
      if (wait.saving) return;
      wait.log.pop();
      await redraft();
    });
    return true;
  }
  /**
   * The plan has changed under what waits: by Undo, or from another device. What waits goes on waiting, on the plan as it now stands. A
   * figure that changed there too is said, so that Save never writes over it unseen. Answers whether one did.
   */
  function follow() {
    if (!wait.items.size && !wait.busy) return Promise.resolve(false);
    return inLine(async () => {
      await wait.saving;
      return onNewPlan();
    });
  }
  async function onNewPlan() {
    if (!wait.items.size || wait.draft && wait.draft.base === Plan.state.plan) return false;
    const news = [], before = [...wait.items.values()];
    for (const item of before) {
      const now = readsNow(item);
      if (now !== item.was && now != null) news.push(`${nounOf(item)} is now ${now || 'empty'} in the plan`);
      item.was = now;
    }
    for (const item of wait.log) item.was = wait.items.get(item.id).was;
    const refused = await redraft(), gone = before.filter(item => !wait.items.has(item.id)), told = [];
    if (news.length) told.push(`${news.join(', ')}${wait.items.size ? '. What you typed still waits' : ''}`);
    const lost = gone.length === 1 ? ['waits', 'it'] : ['wait', 'them'];
    if (gone.length && (refused.length || !news.length || gone.some(item => item.was == null))) told.push(refused.join(' ') || `${listOf(gone.map(nounOf))} no longer ${lost[0]}: the plan has ${gone.some(item => item.was == null) ? `no place for ${lost[1]} now` : lost[1]}`);
    if (told.length) say(told.join('. '));
    return news.length > 0;
  }

  // ── what waits, in words ──
  const NOUN = { yield: 'yield', price: 'price', unit: 'unit', nursery: 'nursery days', growing: 'growing days', harvest: 'harvest days', held: 'harvest days', end: 'last picking', turnover: 'turnover', inRow: 'spacing', rowSp: 'row spacing', rowsPerBed: 'rows',
    tapeLines: 'drip lines', season: 'season', frost: 'frost', how: 'start', tray: 'plug tray', cells: 'cells', spc: 'seeds a cell', perCell: 'seeds a cell', grams: 'seed a tray', station: 'extra cells', germ: 'germination', spare: 'spare plants', seedsFt: 'seeds a foot',
    potup: 'potting up', upat: 'potting up', pot: 'pot size', carrier: 'carrier', bench: 'bench', heat: 'days of heat', harden: 'hardening off', picked: 'picking', pattern: 'picking', span: 'harvest period', young: 'young yield', keep: 'storage', home: 'personal use',
    house: 'personal use', from: 'days counted from', starts: 'days counted from', less: 'days less', share: 'share', helper: 'size', days: 'harvest days', before: 'days ahead', over: 'overplanting', garden: 'kind of place', variety: 'variety days', confirm: 'price' };
  function nounOf(item) {
    const parts = item.key.split('|');
    if (parts[0] === 'v' && parts[2] === 'days') return App.nurseryWord('nursery days');
    if (parts[0] === 'v') return App.nurseryWord(NOUN[parts[2]]);
    return App.nurseryWord(NOUN[parts[0]] || NOUN[parts[parts.length - 1]] || 'figure');
  }
  const many = (noun, n) => (n === 1 || /s$|storage|use|up|off|germination|picking/.test(noun) ? noun : `${noun}s`);
  /** What Save saves: "yield and storage", "2 prices, confirm 5", "4 changes". On a phone, one typed figure is said as it is typed: "13 lb". */
  function saveWords(phone) {
    const L = [...wait.items.values()], typed = L.filter(x => x.id !== 'confirm'), sure = L.length > typed.length ? wait.items.get('confirm').value.length : 0, by = new Map();
    for (const item of typed) by.set(nounOf(item), (by.get(nounOf(item)) || 0) + 1);
    const said = [...by].map(([noun, n]) => (n > 1 ? `${n} ${many(noun, n)}` : ui.table && noun === 'price' ? '1 price' : noun)), yes = sure ? `confirm ${num(sure)}` : '';
    if (!typed.length) return yes;
    if (phone && sure) return `${typed.length}, ${yes}`;
    return [said.length > (phone ? 1 : 2) ? plural(typed.length, 'change') : said.join(' and '), yes].filter(Boolean).join(', ');
  }
  /** The step's own name, for its answer and its Undo. */
  function stepLabel() {
    const steps = wait.draft.steps, L = [...new Set(steps.map(x => x.label))];
    if (L.length === 1) return L[0];
    const head = /^(.*?): /.exec(L[0]), one = head && L.every(x => x.startsWith(head[0])) ? head[0] : '';
    if (one && L.length < 4) return one + L.map(x => x.slice(one.length)).join(', ');
    const words = saveWords(false).replace(/(^|, )confirm (\d+)$/, '$1$2 confirmed');
    return `${one || (ui.table ? 'Crops: ' : `${shownCard()}: `)}${words}`;
  }
  const shownCard = () => (ui.cur && ui.cur !== 'farm' ? crops().get(ui.cur).c.name : 'Every crop');
  /** What else the answer says: what each step says of itself, and once for all of them what they do to the sowings. */
  function stepMore() {
    const { steps, app } = wait.draft, more = [...new Set(steps.flatMap(x => x.more))];
    if (!steps.some(x => x.sown)) return more.join(' · ');
    const sowings = D.sowingsSaid(Plan.state.engine, app.state.engine);
    return [...more, sowings || (more.length || steps.some(x => !x.sown) ? '' : 'nothing in the plan moves')].filter(Boolean).join(' · ');
  }
  /** Save all that waits as one step. Turned down, or cancelled in the window that asks, all of it still waits. */
  async function saveAll() {
    while (wait.busy && !wait.saving) await wait.line;
    if (wait.saving) return false;
    let ended;
    wait.saving = new Promise(done => { ended = done; });
    schedule();
    try {
      while (wait.items.size) {
        if (wait.draft.base !== Plan.state.plan) {
          if (await onNewPlan()) return false;   // a figure that waits was changed there too: it is seen before it is saved
          continue;
        }
        // what an answer offers beside a figure is offered for its last typing
        const last = [...wait.items.values()], draft = { ...wait.draft, owns: last.flatMap(x => x.owns), offers: last.flatMap(x => x.offers) };
        const done = await act(() => Plan.saveDraft(draft, stepLabel(), stepMore()));
        if (done === 'moved') continue;
        if (!done) return false;
        use([]);
        wait.rev++;
        schedule();
      }
      return true;
    } finally {
      wait.saving = null;
      ended();
      schedule();
      if (wait.draft && wait.draft.base !== Plan.state.plan) follow();   // the plan changed while a window asked, and the answer was no
    }
  }
  /** Go on to something else. With figures waiting it asks first, once: save them, leave without, or stay. */
  function leave(go, stay) {
    if (!wait.items.size && !wait.busy) { go(); return true; }
    if (!wait.asking) askLeave(go, stay);
    return false;
  }
  async function askLeave(go, stay) {
    wait.asking = true;
    let way = 'go';
    try {
      await wait.line;
      if (wait.items.size) way = await leaveWindow();
      if (way === 'save') way = await saveAll() ? 'go' : 'stay';
      else if (way === 'go' && wait.items.size) letGo();
    } finally { wait.asking = false; }
    if (way === 'go') go(); else if (stay) stay();
  }
  function leaveWindow() {
    return new Promise(resolve => {
      const done = way => { dialog.close(); dialog.remove(); resolve(way); };
      const save = h('button.btn.primary', { type: 'button', dataset: { hook: 'cd-leave-save' }, onclick: () => done('save') }, 'Save');
      const dialog = h('dialog.dialog', { id: 'cdLeave', oncancel: e => { e.preventDefault(); done('stay'); } }, h('h2', `Save ${saveWords(false)}?`), h('p', 'What you changed is not in the plan yet.'), h('p', seasonSaid().map((x, i, L) => (x !== ' ' ? x : L[i + 1] ? ', ' : ''))),
        h('div.dialog-actions', h('button.btn', { type: 'button', dataset: { hook: 'cd-leave-stay' }, onclick: () => done('stay') }, 'Stay'), h('button.btn', { type: 'button', dataset: { hook: 'cd-leave-go' }, onclick: () => done('go') }, 'Leave without saving'), save));
      document.body.append(dialog);
      dialog.showModal();
      save.focus();
    });
  }
  /** What the waiting figures do to the season: of the open crop, or of the whole plan where they are not that crop's alone. */
  function seasonSaid() {
    const from = within(Plan, crops), to = drafted(crops), id = ui.table || ui.cur === 'farm' || [...wait.items.values()].some(x => x.place.crop !== ui.cur) ? null : ui.cur;
    const less = (a, b) => (Math.abs(b - a) < 0.5 ? null : h(`b${b < a ? '.np-cr-hot' : ''}`, `${money(Math.abs(b - a))} ${b < a ? 'less' : 'more'}`));
    if (!id) return Math.abs(from.worth - to.worth) < 0.5 ? ['Projected ', h('b.np-cr-to', money(from.worth)), ' '] : ['Projected ', h('b.np-cr-to', `${money(from.worth)} to ${money(to.worth)}`), ' ', less(from.worth, to.worth)];
    const a = from.get(id), b = to.get(id), main = m => m.units.filter(u => u.total > 0).sort((x, y) => y.worth - x.worth || y.total - x.total)[0], amount = u => (u ? F.amount(u.total, u.unit, u.group) : 'nothing');
    const [x, y] = [amount(main(a)), amount(main(b))], unit = /^[\d.,]+(.*)$/, same = unit.exec(x) && unit.exec(y) && unit.exec(x)[1] === unit.exec(y)[1];
    if (x !== y) return ['This season ', h('b.np-cr-to', `${same ? x.slice(0, x.length - unit.exec(x)[1].length) : x} to ${y}`), ' ', less(a.worth, b.worth)];
    if (Math.abs(a.worth - b.worth) >= 0.5) return ['This season ', h('b.np-cr-to', `${money(a.worth)} to ${money(b.worth)}`), ' ', less(a.worth, b.worth)];
    let n = 0, most = 0, sown = 0;
    for (const p of from.plan.plantings) {
      const was = p.cropId === id && from.eng.calc(p), now = was && to.eng.planting(p.id) && to.eng.calc(to.eng.planting(p.id));
      if (!now || +was.first === +now.first && +was.last === +now.last) { if (now && !was.sow && now.sow) sown++; continue; }
      n++;
      const shift = E.dayDiff(now.first, was.first);
      if (Math.abs(shift) > Math.abs(most)) most = shift;
    }
    if (!n && sown) return ['This season ', h('b.np-cr-to', plural(sown, 'planting')), ` ${sown === 1 ? 'gets' : 'get'} a sowing date`];
    return n ? ['This season ', h('b.np-cr-to', plural(n, 'planting')), most ? ` picked up to ${plural(Math.abs(most), 'day')} ${most > 0 ? 'later' : 'sooner'}` : ' picked to another day'] : ['This season ', h('b.np-cr-to', x === 'nothing' ? 'as it is' : x), x === 'nothing' ? '' : ' as it is'];
  }
  /** Cancel, and the one key that saves. */
  const waitKeys = () => [key('Cancel', letGo, { look: PHONE.matches ? 'white' : undefined, shut: !!wait.saving }, { hook: 'cd-cancel', key: 'cancel' }), key(`Save ${saveWords(PHONE.matches)}`, () => saveAll(), { look: 'go', shut: !!wait.saving }, { hook: 'cd-save', key: 'save' })];
  const waitFoot = () => (wait.items.size ? h('div.np-cr-wait', { dataset: { hook: 'cd-wait' } }, h('p', { role: 'status' }, seasonSaid()), waitKeys()) : null);

  /** Along the foot of a card: what the last save did, or while figures wait, what they do and the keys (over them, what was turned down). */
  const feet = scout => [bar(), scout, waitFoot()];

  // ───────────────────────── a figure, typed in place ─────────────────────────
  const shownAs = (v, o) => (v == null ? '' : o.money ? price(v) : o.percent ? `${fig(v)}%` : fig(v));
  // The name of a source is separate from the way a figure is printed. A zero can be a setting, too.
  function origin(o, own) {
    if (o.source) return o.source;
    const scope = o.key.split('|')[0];
    if (scope === 'farm') return own ? 'Farm setting' : 'Default';
    if (scope === 'v' || scope === 'variety') return own ? 'Variety setting' : 'Crop';
    if (o.key.endsWith('|first|share')) return 'Calculated';
    if (own) return 'Crop setting';
    if (o.farm != null) return 'Farm';
    return o.base || (o.value == null ? 'Not set' : 'Default');
  }
  function sourceLabel(el, short = false) {
    const source = el?.dataset?.source;
    if (!ui.sources || !source) return null;
    const brief = { 'Crop setting': 'Crop', 'Variety setting': 'Variety', 'Crop record': 'Record', 'Farm setting': 'Farm' };
    return h('small.np-cr-origin', short && brief[source] || source);
  }
  // A price, variety or table cell has no row label to carry its source.
  function annotated(field) {
    const label = sourceLabel(field.querySelector('[data-source]') || field, true);
    return label ? h('span.np-cr-entry', field, label) : field;
  }
  const sourceButton = () => key('Sources', () => { ui.sources = !ui.sources; schedule(); }, { on: ui.sources }, { key: 'sources' });
  const help = () => UI.help('Press a crop to see the figures used in the plan.', null, [
    ['Spacing in inches', 'Between plants is the distance from one plant to the next in the same row. Between rows is measured from the center of one row to the center of the next.'],
    ['Editing', 'Type in a shaded field or in the bar of a crop’s year. Enter goes on to the next figure and Escape puts back what was there. What you change waits, with a dark edge, until you press Save. Undo reverses the whole save.'],
    ['Sources', 'Sources says where each figure comes from. A crop setting takes precedence over the crop library or the farm defaults in Every crop’s defaults.'],
    ['Links', 'Underlined words open a related part of the planner.']
  ], { label: 'About Crops' });

  // A hint belongs to its field. Restoring uses the same save and Undo as clearing that field.
  let hint = null;
  function hideHint() {
    if (hint) hint.remove();
    hint = null;
  }
  function showHint(el, restore) {
    hideHint();
    const reset = restore && h('button.np-key', {
      type: 'button', onpointerdown: e => e.preventDefault(),
      onclick: () => {
        hideHint();
        restore();
      }
    }, el.dataset.reset);
    hint = h('div.np.np-cr-hint', h('b', el.getAttribute('aria-label')), h('p', el.dataset.hint || el.dataset.source), reset);
    document.body.append(hint);
    const rect = el.getBoundingClientRect();
    const above = rect.top - hint.offsetHeight - 8;
    hint.style.top = `${above >= 8 ? above : rect.bottom + 8}px`;
    hint.style.left = `${Math.max(8, Math.min(rect.right - hint.offsetWidth, root.innerWidth - hint.offsetWidth - 8))}px`;
  }
  /**
   * One figure of a crop. `value` is what is in force, `mine` the grower's own (null: a default). Typed, it waits for Save; `save(n)` writes it, and
   * null takes the grower's own away. A figure equal to the one in force is not written. What cannot be read is refused in words and never half taken.
   */
  function box(o) {
    const shown = shownAs(o.value, o), own = o.mine != null && o.mine !== false;
    const source = origin(o, own);
    const el = h(`input.np-cr-f${o.cls || ''}`, { type: 'text', inputMode: o.digits ? 'numeric' : 'decimal', autocomplete: 'off', value: shown, placeholder: o.ph || '', title: o.tip || null, 'aria-label': o.label, 'aria-description': source, dataset: { key: o.key, source } });
    const put = n => (n == null ? own && o.save(null) : !(o.value != null && Math.abs(n - o.value) < 1e-9) && o.save(n));
    known(o.key, put, shown);
    if (waits(o.key)) el.classList.add('on');
    const take = n => hold(o.key, n).then(done => { if (!done) el.value = shown; });   // turned down: the box reads as before
    const clearSetting = () => take(null);
    if (own && o.reset) el.dataset.reset = o.reset;
    el.addEventListener('focus', () => {
      if (!menuQuiet) showHint(el, own && o.reset ? clearSetting : null);
    });
    el.addEventListener('click', () => {
      if (!hint && el.value === shown) showHint(el, own && o.reset ? clearSetting : null);
    });
    el.addEventListener('input', hideHint);
    el.addEventListener('blur', hideHint);
    el.addEventListener('change', () => {
      const raw = el.value.trim();
      if (raw === shown) return;
      if (raw === '') {
        if (!own) { el.value = shown; return; }
        clearSetting();
        return;
      }
      if (o.digits && !/^\d+$/.test(raw)) {
        el.value = shown;
        say(`Enter a whole number from 0 to ${o.max}.`);
        return;
      }
      const typed = D.numberTyped(raw), n = typed != null && o.whole ? Math.round(typed) : typed, min = o.min == null ? 0 : o.min;
      if (n == null || n < min || (o.max != null && n > o.max)) {
        el.value = shown;
        say(n == null ? `Type one number · “${raw}” was not taken` : `Type a number ${o.max != null ? `from ${min} to ${num(o.max)}` : `of ${min} or more`} · ${raw} was not taken`);
        return;
      }
      if (o.value != null && Math.abs(n - o.value) < 1e-9) { el.value = shown; return; }
      take(n);
    });
    return el;
  }
  /** A menu. Its options are [value, words]; a null is a line between two sets, and { group, options } a set under a name. What is chosen
   *  waits for Save, but a choice that `now` answers for (one more unit, a line taken away) is done at once. */
  function pick(o) {
    const option = ([value, text]) => h('option', { value, selected: String(value) === String(o.value) }, text);
    const source = origin(o, o.mine);
    const flat = o.options.flatMap(x => (!x ? [] : x.group ? x.options : [x])), chosen = flat.find(([value]) => String(value) === String(o.value));
    known(o.key, value => String(value) !== String(o.value) && o.save(value), chosen ? String(chosen[1]) : '');
    return h(`select.np-cr-f${o.cls || ''}${waits(o.key) ? '.on' : ''}`, { title: o.tip || null, 'aria-label': o.label, 'aria-description': source, dataset: { key: o.key, source },
      onchange: e => { const { value } = e.target; if (o.now && o.now(value)) act(() => o.save(value)); else hold(o.key, value); } },
      o.options.map(x => (!x ? h('hr') : x.group ? h('optgroup', { label: x.group }, x.options.map(option)) : option(x))));
  }
  const daysWord = n => (n === 1 ? 'day' : 'days');
  const weeksWord = n => (n === 1 ? 'week' : 'weeks');
  const unitLabel = (unit, value) => {
    const n = Number(value);
    if (unit === 'd') return daysWord(n);
    if (unit === 'wk') return weeksWord(n);
    return unit;
  };
  /** A figure with its unit in the same field: words at its right edge, or the menu that changes it. */
  const field = (control, unit = '') => h('span.np-cr-box', control, !unit || control.matches('select') ? null : typeof unit === 'string' ? h('span.np-cr-u', unitLabel(unit, control.value)) : unit);
  /** A line of a group: its name at one edge, its figure and unit at the other. Pressing the line goes to the figure. */
  const line = (name, control, unit = '') => {
    const typed = control.matches('input, select, button');
    return h(control.matches('input, select') ? 'label.np-cr-l' : 'div.np-cr-l', h('span', name, sourceLabel(control)), typed ? field(control, unit) : control);
  };
  const fixed = text => h('b.np-cr-t', text);
  /** On a phone a group opens in place, under a line that says what is in it: the figures themselves, as they stand in it. */
  function fold(id, title, node, says) {
    if (!node || !PHONE.matches) return node;
    const opened = ui.parts.has(id);
    node.classList.add('np-cr-part');
    node.hidden = !opened;
    return h('div.np-cr-fold', h('button', { type: 'button', 'aria-expanded': String(opened), dataset: { key: `part|${id}`, part: id }, onclick: () => { if (opened) ui.parts.delete(id); else ui.parts.add(id); schedule(); } },
      h('span', h('b', title), opened ? null : h('small', says(node))), P.icon(opened ? 'up' : 'down')), node);
  }
  /** What a box or a menu of a drawn group reads. */
  const reads = (node, key) => {
    const el = [...node.querySelectorAll('[data-key]')].find(x => x.dataset.key.split('|').includes(key));
    return !el ? '' : el.matches('select') ? el.selectedOptions[0].textContent : el.value || (/^\d/.test(el.placeholder) ? el.placeholder : '');
  };
  const listOf = parts => { const text = parts.filter(Boolean).join(', '); return text.charAt(0).toUpperCase() + text.slice(1); };
  const says = {
    bed: node => listOf([reads(node, 'inRow') && `${reads(node, 'inRow')} in by ${reads(node, 'rowSp')} in`, reads(node, 'rowsPerBed') && `${reads(node, 'rowsPerBed')} rows`, reads(node, 'tapeLines') && plural(+reads(node, 'tapeLines'), 'drip line'), reads(node, 'season').toLowerCase(), reads(node, 'frost').toLowerCase()]),
    nursery: node => listOf([reads(node, 'how'), reads(node, 'tray') && `${reads(node, 'tray')} tray`, reads(node, 'germ') && `${reads(node, 'germ')}%`, reads(node, 'heat') && `${reads(node, 'heat')} days of heat`]),
    harvest: node => listOf([reads(node, 'picked') && `picked ${reads(node, 'picked').toLowerCase()}`, reads(node, 'keep') ? `keeps ${reads(node, 'keep')} weeks` : 'no storage', reads(node, 'home') && `${reads(node, 'home')}% personal use`])
  };
  const group = (title, rows, note, small) => h('section.np-cr-g', h('h3', title, small ? h('small', small) : null), rows, note ? h('p', note) : null);
  const kit = { line, box, pick, issue, field };

  // ───────────────────────── what a press writes ─────────────────────────
  const words = (m, env, text) => `${m.c.name}${env && m.places.length > 1 ? `, ${SHORT[env].toLowerCase()}` : ''}: ${text}`;
  const fromTo = (a, b) => (a == null || a === '' ? `${b}` : `${a} to ${b}`);
  /** A step on a record that moves sowings and no harvest: `sown` has the answer say what it does to the sowings (`stepMore`). */
  function recordStep(m, label, ops) {
    if (!ops) return false;
    const before = App.state.engine, after = App.engineAfter(ops), grown = [];
    for (const p of m ? m.places : []) {
      const t = p.timing && after.timingFor(m.id, null, p.env);
      if (t && t.bed !== p.bed && p.timing.off) grown.push(`growing ${p.bed} to ${t.bed} days${m.places.length > 1 ? ` ${IN[p.env]}` : ''}, because they count from ${FROM[p.timing.start]}`);
    }
    return App.revise(label, ops, { still: true, more: grown, sown: true });
  }
  const setRecord = (m, change, text) => recordStep(m, words(m, null, text), D.cropOps(App.state.engine, m.c, change));
  function setGrowing(m, p, n) {
    const eng = App.state.engine, label = words(m, p.env, n == null ? 'growing days back to the default' : `growing ${fromTo(p.varies ? null : p.bed, n)} days`);
    return App.setAssumption('crops', m.id, p.env, n == null ? 0 : D.daysToKeep(eng, 'crops', m.id, p.env, n), label);
  }
  function setNursery(m, p, n) {
    const change = p.env === 'tower' ? { rockwoolDays: n } : n == null ? { gh: null, startDays: null } : { gh: n / 7, startDays: n };
    const name = p.env === 'tower' ? 'rockwool' : App.nurseryWord('nursery'), ops = D.cropOps(App.state.engine, m.c, change);
    return recordStep(m, words(m, null, n == null ? `${name} days back to the default` : `${name} ${fromTo(p.nursery || null, n)} days`), p.env === 'tower' ? ops : answered(m, 'nursery', n, ops));
  }
  /** A count of drip lines moves no sowing: what it does is said of the water. */
  const dripStep = (label, ops) => (ops ? App.revise(label, ops, { still: true, more: App.feature('water') ? 'water and feed count by it' : '' }) : false);
  const setDrip = (m, n) => dripStep(words(m, null, n == null ? 'drip lines per bed not set' : `drip lines per bed ${fromTo(+m.c.tapeLines > 0 ? m.c.tapeLines : null, n)}`), answered(m, 'drip', n, D.cropOps(App.state.engine, m.c, { tapeLines: n })));
  function setSeason(m, v) {
    const ops = D.cropOps(App.state.engine, m.c, { fieldSeason: v === (App.state.engine.lib.fieldSeasons[m.id] || 'none') ? null : v });
    return recordStep(m, words(m, null, v === 'none' ? 'no field season' : `a ${v}-season crop`), answered(m, 'season', v === 'none' ? null : v, ops));
  }
  const setHarvest = (m, p, n) => App.setSell(m.id, { days: n }, words(m, null, n == null ? 'harvest days back to the default' : `harvest ${fromTo(p.season ? null : p.window, n)} days`));
  const setTurnover = (m, p, n) => App.setSell(m.id, { turnover: n }, words(m, null, n == null ? 'turnover back to the farm’s' : `turnover ${fromTo(p.turnover, n)} days`), { still: true, more: n == null ? '' : `each bed is free ${plural(Math.abs(n - p.turnover), 'day')} ${n > p.turnover ? 'later' : 'sooner'}` });
  function setPrice(m, n) {
    const unit = m.hc.unit.value;
    return App.setSell(m.id, { price: n, looked: n != null }, words(m, null, n == null ? 'price back to the default' : `price ${fromTo(m.hc.price.value ? price(m.hc.price.value) : null, price(n))} ${m.hc.micro ? 'per tray' : aUnit(unit)}, confirmed for ${m.year}`), { still: true });
  }
  function setUnit(m, to) {
    const { unit } = m.hc;
    return App.setSell(m.id, { unit: to === unit.fallback ? null : to }, words(m, null, to === 'each' ? 'sold each' : `sold by the ${to}`), { still: true, more: 'no figure is converted: check the price and the yield' });
  }
  const patternOf = to => ({ pattern: to === 'spread' ? null : to });
  /** How the crop's yield reads where it grows, before a switch and after it: "its yield of 5 lb in all is 0.26 lb a week in the field". */
  function turnedSaid(m, after) {
    const next = after.harvestFor(m.id);
    const say = (cell, weekly) => `${fig(cell.value)} ${unitWord(m.hc.unit.value, cell.value)}`.trim() + (weekly ? ' a week' : ' in all');
    const places = m.places.filter(p => p.cell && p.cell.value != null);
    const planted = places.filter(p => p.n);
    const rows = (planted.length ? planted : places.slice(0, 1)).map(p => ({ was: say(p.cell, m.hc.weekly), now: say(next.cells[p.env], next.weekly), where: places.length > 1 ? ` ${IN[p.env]}` : '' })).filter(r => r.was !== r.now);
    if (!rows.length) return '';
    const F = root.LRFForecast;
    const sold = eng => (F.kept ? F.kept(eng) : F.build(eng)).rows.filter(r => r.cropId === m.id && r.total > 0);
    const before = sold(App.state.engine);
    const then = sold(after);
    const same = before.length && then.length === before.length && then.every((r, i) => r.key === before[i].key && Math.abs(r.total / before[i].total - 1) < 1e-6);
    const alike = key => rows.every(r => r[key] === rows[0][key]);
    const now = alike('now') ? rows[0].now : rows.map(r => r.now + r.where).join(', ');
    const text = alike('was') ? `its yield of ${rows[0].was} is ${now}` : `its yield is now ${rows.map(r => `${r.now}${r.where}, was ${r.was}`).join('; ')}`;
    return same ? `${text} · still ${before.map(r => F.amount(r.total, r.unit, r.group)).join(' and ')} in the season` : text;
  }
  function setPattern(m, to) {
    const ops = App.sellOps(m.id, patternOf(to));
    if (!ops) return false;
    return App.setSell(m.id, patternOf(to), words(m, null, `picked ${PATTERN[to].toLowerCase()}`), { still: true, more: turnedSaid(m, App.engineAfter(ops)) || App.state.engine.perSaid(m.hc.basis) });
  }
  const setSpan = (m, to) => App.setSell(m.id, { days: to === 'season' ? 'season' : Math.max(1, Math.round(+m.c.hw > 0 ? +m.c.hw : m.hc.nominal)) }, words(m, null, to === 'season' ? 'picked to the season’s end' : `picked for ${Math.max(1, Math.round(+m.c.hw > 0 ? +m.c.hw : m.hc.nominal))} days`));
  /** The rows or the spacing a yield is typed for is kept beside it, so a bed with other rows still reads it right. */
  function setYield(m, p, n) {
    const cell = p.cell, stored = n == null ? null : p.sellable ? n / 100 : n, st = p.env === 'tower' ? null : App.state.engine.statedFor(m.id, p.env);
    const fresh = stored != null && cell.mine == null && st && !p.sellable ? m.hc.basis === 'ft' ? { rows: st.rows } : st.spacings <= 1 ? { inRow: st.inRow } : undefined : undefined;
    const say = v => (v == null ? null : p.sellable ? `${fig(v * 100)}%` : fig(v));
    return App.setYield('crops', m.id, p.env, stored, words(m, p.env, n == null ? 'yield back to the default' : p.sellable ? `sellable ${fromTo(say(cell.value), say(stored))}` : `yield ${fromTo(say(cell.value), say(stored))} ${unitWord(m.hc.unit.value, stored)}`.trim()), fresh);
  }
  /** A place's last picking: 'MM-DD', or null to follow the season's end there. Offered for every heated crop while the farm has no day. */
  function setEnd(m, p, md) {
    const end = p.end, was = end && end.date, to = md ? E.monthDayDate(m.year, md) : end && end.fallback;
    const offers = md && p.env === 'heated' && !App.lastPicking('heated') && crops().list.some(x => x.id !== m.id && x.issues.some(i => i.kind === 'end' && i.env === 'heated'))
      ? [{ label: 'Use for every heated crop', run: () => setFarmEnd(md) }] : [];
    return App.setSell(m.id, { until: { [p.env]: md } }, words(m, p.env, `last picking ${fromTo(was && to && +was !== +to ? day(was) : null, to ? day(to) : 'as the season')}`), { offers });
  }
  const setFarmEnd = md => App.setLastPicking('heated', md);
  function setSpacing(m, change, text) {
    const eng = App.state.engine, ops = D.cropOps(eng, m.c, change), [field] = Object.keys(change);
    return spaceStep(m, words(m, null, text), ops && G.DOUBTS.includes(field) ? [...ops, ...G.typedOps(eng, m.id, field, change[field])] : ops);
  }
  function spaceStep(m, label, ops) {
    if (!ops) return false;
    const a = D.perFoot(App.state.engine, m.c, m.main.env), next = App.engineAfter(ops), b = D.perFoot(next, next.crop(m.id), m.main.env);
    return App.revise(label, ops, { still: true, more: Math.abs(a - b) > 1e-6 ? `${fig(a)} to ${fig(b)} plants per foot of bed` : m.n ? 'its plantings keep the spacing they were given' : '' });
  }
  const confirmPrice = (m, on) => {
    // a price or a unit that waits is confirmed with it, not the one the plan still has
    if (on && (wait.items.has(`${m.id}|price`) || wait.items.has(`${m.id}|unit`) || wait.items.has(`unit|${m.id}`))) return hold(`confirm|${m.id}`, true, () => App.setLookedAll([m.id]));
    // a tick that only waits is taken off again before it is saved
    if (!on && wait.items.has(`confirm|${m.id}`)) return inLine(async () => { await wait.saving; wait.log = wait.log.filter(x => x.id !== `confirm|${m.id}`); await redraft(); return true; });
    const rest = wait.items.get('confirm');
    if (!on && rest && rest.value.includes(m.id)) {
      const asks = new Set(drafted(crops).open.map(x => x.id));   // one that a later change asks about again is not confirmed by this
      return hold('confirm', rest.value.filter(id => id !== m.id && !asks.has(id)));
    }
    if (!on && m.hc.price.mine != null) { say('This price is your own, so it counts as confirmed · type another to change it'); return true; }
    const left = crops().open.filter(x => x.id !== m.id).length;
    return App.setLooked(m.id, on, on ? (left ? `${plural(left, 'price')} to go` : 'every price is confirmed') : '');
  };

  /** Every price that still waits to be confirmed: they wait for Save together. */
  function confirmRest() {
    const had = wait.items.get('confirm'), ids = [...(had ? had.value : []), ...drafted(crops).open.map(m => m.id)];
    hold('confirm', ids, L => { const open = new Set(crops().open.map(m => m.id)), rest = L.filter(id => open.has(id)); return rest.length > 0 && App.setLookedAll(rest); });
  }

  // ───────────────────────── Scout's figure in an empty field ─────────────────────────
  const pages = new Map();   // the seller's pages kept with the plan, by variety: read for the crops that miss a figure a page could give
  let readFor = null;
  async function readPages() {
    const { plan, engine } = Plan.state;
    if (readFor === plan) return;
    readFor = plan;
    const need = within(Plan, crops).list.filter(m => ['nursery', 'season'].some(field => G.blank(engine, m, field)) || G.wantsPage(engine, m)).flatMap(m => engine.varietiesOf(m.id)).filter(v => !pages.has(v.id));
    let news = false;
    for (const v of need) {
      const kept = await Plan.varietyRecord(v.id), text = kept && (kept.catalogSourceText || (kept.webImport || {}).sourceText);
      if (text) { pages.set(v.id, text); news = true; }
    }
    if (news) { wait.rev++; schedule(); }
  }
  const offered = new WeakMap();
  function askedOf(m, eng, what) {
    let kept = offered.get(eng);
    if (!kept || kept.pages !== pages.size) offered.set(eng, kept = { pages: pages.size, offers: new Map(), doubts: new Map(), moves: new Map() });
    if (!kept[what].has(m.id)) kept[what].set(m.id, G[what](eng, m, { pages, seller: root.LRFSeeds.page.supplierShort, most: root.LRFWaterFeed.MOST_LINES }));
    return kept[what].get(m.id);
  }
  /** What Scout would put in the empty figures of a crop, as the plan stands (or the draft with what waits in it). */
  const offersOf = (m, eng = App.state.engine) => askedOf(m, eng, 'offers');
  const offerOf = (m, field) => offersOf(m).find(o => o.field === field) || null;
  /** The figures of a crop that look wrong, each with the one Scout would have. */
  const doubtsOf = m => askedOf(m, App.state.engine, 'doubts');
  const doubtOf = (m, field) => doubtsOf(m).find(o => o.field === field) || null;
  /** What keeping one would move in the season, tried on a copy of the plan. */
  function movesOf(o) {
    const eng = App.state.engine, { moves } = offered.get(eng), key = `${o.crop}|${o.field}`;
    if (!moves.has(key)) moves.set(key, G.moves(eng, o.field === 'days' ? G.withDays(eng, o) : App.engineAfter(G.keepOps(eng, o, App.today())), e => F.kept(e).rows.reduce((n, r) => n + (r.worth || 0), 0)));
    return moves.get(key);
  }
  const SEASON = { none: 'Not set', cool: 'Cool', warm: 'Warm' };
  const spaceGap = (key, where) => ({ key: m => `sheet|${m.id}|${key}`, says: n => fig(n), full: n => `${fig(n)} in ${where}`, set: (m, n) => setSpacing(m, { [key]: n }, `${fig(n)} in ${where}`) });
  /** Where a crop's nursery days are shown. None once every planting of it is in a tower: what waited for them then writes nothing. */
  const raisedAt = m => m.places.find(p => p.env !== 'tower');
  const GAP = {
    inRow: spaceGap('inRow', 'between plants'),
    rowSp: spaceGap('rowSp', 'between rows'),
    days: { key: (m, env) => `strip|${m.id}|${env}|growing`, says: n => String(n), full: n => plural(n, 'growing day') },
    nursery: { key: m => `strip|${m.id}|${raisedAt(m).env}|nursery`, says: n => String(n), full: n => App.nurseryWord(plural(n, 'nursery day')), set: (m, n) => raisedAt(m) && setNursery(m, raisedAt(m), n) },
    season: { key: m => `season|${m.id}`, says: v => SEASON[v], full: v => `${v} season`, set: (m, v) => setSeason(m, v) },
    drip: { key: m => `rec|${m.id}|tapeLines`, says: n => String(n), full: n => plural(n, 'drip line'), set: (m, n) => setDrip(m, n) }
  };
  const fullOf = o => GAP[o.field].full(o.value);
  /** The name of the figure of one crop, and of the kind over all crops: "season", "seasons". */
  const oneOf = field => (field === 'season' ? 'season' : kindName(field)), kindName = field => App.nurseryWord(G.NAME[field]);
  /** Take one: it waits for Save under the name of its own field, so that typing another figure there takes its place. */
  function keepGap(o) {
    const g = GAP[o.field], m = () => crops().get(o.crop);
    if (o.field === 'days') return hold(g.key(m(), o.env), o.value);   // they are one place's, as the box there writes them: taken, they are typed in it
    const keep = () => { const label = words(m(), null, `${fullOf(o)} (${o.short})`), ops = G.keepOps(App.state.engine, o, App.today()); return o.field === 'drip' ? dripStep(label, ops) : G.DOUBTS.includes(o.field) ? spaceStep(m(), label, ops) : recordStep(m(), label, ops); };
    // the crop may be taken away on another device while the figure waits: then there is nothing to write
    return hold(g.key(m()), o.value, v => m() && (v === o.value ? keep() : g.set(m(), v)),
      () => { if (!m()) return null; const v = G.stands(App.state.engine, m().c, o.field); return v == null ? '' : g.says(v); });
  }
  const refuse = L => act(() => App.revise(`${crops().get(L[0].crop).c.name}: ${L.length > 1 ? `${L.length} figures` : oneOf(L[0].field)} left empty`, G.refuseOps(App.state.plan, L), { still: true }));
  /** The steps of a figure the grower typed or cleared by hand. Typed, it is no longer Scout's; cleared, that is a no to Scout's as well, and the field stays empty. */
  function answered(m, field, value, ops) {
    if (!ops) return ops;
    const { plan } = App.state, own = G.ownOps(plan, m.id, field);
    if (value) return [...ops, ...own];
    const after = App.engineAfter(ops), now = D.crop(after, m.id, App.shows(after), ui.asked.get(m.id)), o = now && offersOf(now, after).find(x => x.field === field);
    return [...ops, ...(o ? G.refuseOps(plan, [o]) : own)];
  }
  /** At a computer the keyboard goes to the field that was answered, which the next drawing leaves it in. On a phone that would bring up the keys. */
  function goField(m, field, env) {
    const none = PHONE.matches || field === 'nursery' && m.places.every(p => p.env === 'tower');
    const at = none ? null : [...$('cdSheet').querySelectorAll('[data-key]')].find(el => el.dataset.key === GAP[field].key(m, env));
    if (!at) return;
    menuQuiet = true;
    try { at.focus({ preventScroll: true }); } finally { menuQuiet = false; }
  }
  /** A figure that was asked about stays, and is not asked about again until it is another one. */
  const leaveIt = o => act(() => App.revise(`${crops().get(o.crop).c.name}: ${fullOf({ ...o, value: o.have })} left as it is`, G.leaveOps(App.state.plan, o), { still: true }));
  const crest = () => h('span.np-cr-crest', { 'aria-hidden': 'true' }, document.querySelector('#pmark svg').cloneNode(true));
  /** Where a figure of Scout's comes from: on a seller's page, the way to that page. */
  const fromWords = (words, url) => (/^https?:/.test(url || '') ? h('a', { href: url, target: '_blank', rel: 'noopener' }, words) : words);
  /** The name of a line with Scout's source under it, while its figure is offered and after it was taken. */
  function named(m, field, name) {
    const odd = doubtOf(m, field);
    if (odd) return [name, h('small.np-cr-from.odd', { title: odd.words }, `${GAP[field].says(odd.value)}?`)];
    const o = offerOf(m, field), t = o ? null : G.taken(App.state.engine, m.c, field);
    return o || t ? [name, h(`small.np-cr-from${o ? '.pen' : ''}`, { title: (o || t).from || o.words }, o ? fromWords(o.short, o.url) : t.short)] : name;
  }
  /**
   * The empty field with Scout's figure in it. On a computer the box itself holds it, so that typing goes over it; a menu, and any field on
   * a phone, is a key instead, which takes the figure and brings up no keyboard.
   */
  function penned(m, field, control, unit = '') {
    const o = offerOf(m, field);
    if (!o) return null;
    const g = GAP[field], typed = control.matches('input') && !PHONE.matches, label = `${fullOf(o)}, from Scout: ${o.words}`;
    const el = typed ? control : h('button.np-cr-f', { type: 'button', dataset: { key: PHONE.matches ? `pen|${field}` : g.key(m) } }, g.says(o.value));
    el.classList.add('pen');
    if (typed) el.placeholder = g.says(o.value);
    el.setAttribute('aria-label', typed ? `${el.getAttribute('aria-label')}. Scout suggests ${label}` : `Keep ${label}`);
    el.title = o.words;
    let typing = false;   // one Backspace too many while typing is no answer to Scout
    el.addEventListener('input', () => { typing = true; });
    el.addEventListener('blur', () => { typing = false; });
    el.addEventListener('click', () => { if (!el.value) keepGap(o); });
    el.addEventListener('keydown', e => {
      if (el.value || typing) return;
      const no = ['Escape', 'Delete', 'Backspace'].includes(e.key);
      if (!no && !(typed && e.key === 'Enter')) return;
      e.preventDefault();
      e.stopPropagation();
      if (no) refuse([o]); else keepGap(o);
    });
    return h('span.np-cr-pen', { dataset: { gap: field } }, crest(), el, unit ? h('span.np-cr-u', unit) : null,
      h('button.np-cr-no', { type: 'button', tabIndex: -1, 'aria-label': `Leave ${oneOf(field)} empty`, title: 'Leave it empty', dataset: { hook: 'cd-gap-no' }, onclick: e => { e.preventDefault(); e.stopPropagation(); goField(m, field); refuse([o]); } }, h('i', P.icon('close'))));
  }
  /**
   * A field whose figure looks wrong: the figure stays, with Scout's mark and an orange edge. Null where nothing is asked. The figure typed again
   * as it stands is the grower's word for it, and answers.
   */
  function doubted(m, field, control) {
    const o = doubtOf(m, field);
    if (!o) return null;
    let typed = '';
    control.setAttribute('aria-label', `${control.getAttribute('aria-label')}. Scout asks: ${fullOf(o)}? ${o.words}`);
    control.addEventListener('input', () => { typed = control.value; });
    control.addEventListener('keydown', e => { if (e.key === 'Escape') typed = ''; });
    control.addEventListener('blur', () => { if (typed && D.numberTyped(typed) === o.have) leaveIt(o); });
    return field === 'days' ? control : h('span.np-cr-box.odd', { dataset: { odd: field } }, crest(), control, h('span.np-cr-u', 'in'));
  }
  /** What keeping one does to the season, in a few words. */
  function movesSaid(o) {
    const x = movesOf(o), said = [], more = (n, word) => Math.abs(n) >= 0.5 && said.push(`${num(Math.abs(Math.round(n)))} ${n < 0 ? 'fewer' : 'more'} ${Math.abs(Math.round(n)) === 1 ? word : `${word}s`}`);
    if (x.sown) said.push(`${plural(x.sown, 'planting')} ${x.sown === 1 ? 'gets' : 'get'} a sowing date`);
    if (x.first) said.push(`${x.dates > 1 ? 'picked up to' : 'first picked'} ${plural(Math.abs(x.first), 'day')} ${x.first < 0 ? 'sooner' : 'later'}`);
    else if (x.dates && !x.sown) said.push(`${plural(x.dates, 'planting')} on another day`);
    if (o.have != null) { more(x.plants, 'plant'); more(x.seeds, 'seed'); }
    if (Math.abs(x.dollars) >= 0.5) said.push(`${money(Math.abs(x.dollars))} ${x.dollars < 0 ? 'less' : 'more'}`);
    if (x.booked > 0) said.push(`${plural(x.booked, 'bed')} booked twice`);
    return said.join(', ').replace(/^./, c => c.toUpperCase()) || (o.have != null ? 'Moves nothing planned' : '') || `Moves no date${o.field === 'drip' && App.feature('water') ? '. Water and feed count by it' : ''}`;
  }
  /**
   * After a press in Scout's line another key stands at the same spot: the next question, or Save. For a moment nothing along the foot can be
   * pressed, so that the second half of a double press answers nothing.
   */
  let resting = 0;
  function restFoot(done) {
    const host = $('cdWrap'), mine = ++resting;
    host.toggleAttribute('data-rests', true);
    Promise.resolve(done).finally(() => setTimeout(() => { if (mine === resting) host.removeAttribute('data-rests'); }, 500));
  }
  /** Scout's one line at the foot of a crop: how many it can fill, and the two keys that answer for all of them. */
  function scoutLine(m) {
    const odd = doubtsOf(m)[0], say = (head, more, ...keys) => h(`div.np-cr-scout${odd && !kind ? '.odd' : ''}`, { dataset: { hook: 'cd-scout' } }, crest(), h('p', h('b', head), more ? h('small', more) : null), h('div', keys));
    const one = (text, field, press, data, look) => key(text, () => { goField(m, field); restFoot(press()); }, { look }, { key: data.hook, ...data });
    const kind = G.toAsk(App.state.plan), go = on => act(() => App.revise(`Scout ${on ? 'goes on suggesting' : 'suggests no more'} ${kindName(kind)}`, G.askOps(App.state.plan, kind, on), { still: true }));
    if (kind) return say(`Stop suggesting ${kindName(kind)}?`, '', one('Keep suggesting', kind, () => go(true), { hook: 'cd-gap-go' }), one('Stop', kind, () => go(false), { hook: 'cd-gap-stop' }));
    if (odd) {
      const answer = (text, run, data, look) => key(text, () => { goField(m, odd.field, odd.env); restFoot(run()); }, { look }, { key: data.hook, ...data });
      return say(`${fullOf({ ...odd, value: odd.have })}?`, [h('span', fromWords(odd.words.replace(/^./, x => x.toUpperCase()), odd.url)), `. ${movesSaid(odd)}`],
        answer(`Leave ${GAP[odd.field].says(odd.have)}`, () => leaveIt(odd), { hook: 'cd-odd-leave' }), answer(`Use ${GAP[odd.field].says(odd.value)}`, () => keepGap(odd), { hook: 'cd-odd-use' }, 'pale'));
    }
    const L = offersOf(m), [first] = L;
    if (!L.length) return null;
    const none = words => one(words, first.field, () => refuse(L), { hook: 'cd-gap-none' });
    if (L.length === 1) return say(fullOf(first).replace(/^./, x => x.toUpperCase()) + '?', `${first.words.replace(/^./, x => x.toUpperCase())}. ${movesSaid(first)}`, none('Leave it empty'), one(`Keep ${GAP[first.field].says(first.value)}`, first.field, () => keepGap(first), { hook: 'cd-gap-keep' }, 'pale'));
    const free = L.filter(o => o.sure && !movesOf(o).any), rest = L.length - free.length, dated = L.filter(o => movesOf(o).any).length;
    const why = !rest ? '' : `. ${dated < rest ? (rest === 1 ? 'Two sources differ on one: press it' : `${num(rest)} to answer one by one: press each`) : rest === 1 ? 'One moves a date: press it' : `${num(rest)} move a date: press each`} in its field`;
    return say(`Scout can fill ${num(L.length)}`, `Not in the plan yet${why}`, none('None of these'), free.length ? one(`Keep ${num(free.length)}`, free[0].field, () => Promise.all(free.map(keepGap)), { hook: 'cd-gap-keep' }, 'pale') : null);
  }
  /** In the list: that Scout has figures for a planted crop. */
  const scoutNote = (m, brief) => {
    const [odd] = m.n ? doubtsOf(m) : [];
    if (odd) return h('small.np-cr-sn2.odd', { title: `${fullOf({ ...odd, value: odd.have })}? ${odd.words}` }, crest(), brief ? `${GAP[odd.field].says(odd.have)}?` : `${fullOf({ ...odd, value: odd.have })}?`);
    const n = m.n ? offersOf(m).length : 0;
    return n ? h('small.np-cr-sn2', { title: `${num(n)} from Scout` }, crest(), brief ? num(n) : `${num(n)} from Scout`) : null;
  };

  // ───────────────────────── the list ─────────────────────────
  const mainYield = m => (m.hc.micro ? 1 : m.main.cell && m.main.cell.value) || 0;
  const gave = m => m.units.reduce((n, u) => n + u.total, 0);
  const SORT = { name: m => shownName(m).toLowerCase(), price: m => -m.hc.price.value, week: m => -readyNow(m).reduce((n, x) => n + x.worth, 0), season: m => -gave(m), revenue: m => -m.worth,
    nursery: m => -m.main.nursery, growing: m => -m.main.days, harvest: m => -(m.main.window || 0), yield: m => -mainYield(m) };
  const foundVariety = m => {
    const q = ui.query.trim().toLowerCase();
    return q && !m.c.name.toLowerCase().includes(q) && !m.hc.micro ? App.state.engine.varietiesOf(m.id).find(v => String(v.name).toLowerCase().includes(q)) || null : null;
  };
  const cropKind = m => root.LRFForecast.groupOf(m.c, m.hc.unit.value, (App.state.plan.lrfNext || {}).groups);
  function kindWord(kind) {
    const hit = root.LRFForecast.GROUPS.find(([g]) => g === kind);
    return hit ? hit[1].toLowerCase() : '';
  }
  function baseList() {
    const all = crops();
    const q = ui.query.trim().toLowerCase();
    return all.list.filter(m => (q ? m.c.name.toLowerCase().includes(q) || foundVariety(m) : ui.show === 'ask' ? m.toConfirm : ui.show === 'check' ? m.issues.length : true));
  }
  function shown() {
    const all = crops();
    const q = ui.query.trim().toLowerCase();
    const key = SORT[ui.sort];
    const L = baseList().filter(m => !ui.kind || cropKind(m) === ui.kind);
    // a crop opened by a link that is not in the grower's list, or outside the chosen kind, is listed while it is open
    const keepOpen = ui.cur && ui.cur !== 'farm' && ((!q && !ui.show && !ui.kind) || ui.pinned === ui.cur);
    if (keepOpen && !L.some(m => m.id === ui.cur) && all.get(ui.cur)) {
      L.push(all.get(ui.cur));
    }
    return L.sort((a, b) => {
      const x = key(a), y = key(b), group = m => (m.cover ? 2 : m.worth || m.n ? 0 : 1);
      const apart = q ? 0 : ui.show === 'check' ? kindOf(a) - kindOf(b) : ui.sort === 'revenue' ? group(a) - group(b) : group(a) === 2 ? 1 : group(b) === 2 ? -1 : 0;
      return apart || (x < y ? -1 : x > y ? 1 : 0) * ui.dir || shownName(a).localeCompare(shownName(b));
    });
  }
  const NA = () => h('span.np-cr-na', { 'aria-label': 'does not apply' }, '–');
  const none = () => h('span.np-cr-na', 'none');
  function tick(m) {
    if (!m.toConfirm && !m.confirmed) return h('span');
    const what = `${price(m.hc.price.value)} ${m.hc.micro ? 'per tray' : aUnit(m.hc.unit.value)}`;
    return h('button.np-cr-tick', { type: 'button', 'aria-pressed': String(m.confirmed), 'aria-label': `${m.c.name}: ${what}, ${m.confirmed ? 'confirmed' : 'not confirmed'}`, title: m.confirmed ? `${what} is confirmed for ${m.year}` : `Confirm ${what} for ${m.year}`, dataset: { hook: 'cd-tick' },
      onclick: e => { e.stopPropagation(); act(() => confirmPrice(m, !m.confirmed)); } }, h('i', m.confirmed ? P.icon('tick') : null));
  }
  /** The days of a place as its three figures, for the strip and for the table. `at`: 'strip' or 'row', which names the box. */
  // Timing calls the base "library" even for a crop created on the farm. Check the actual record.
  function recordBase(m, key) {
    const f = D.cropFig(App.state.engine, m.c, key);
    if (f.mine != null) return 'Crop record';
    return f.fallback != null ? 'Library' : 'Default';
  }
  function timingBase(m, t, env) {
    if (t?.source === 'library') return recordBase(m, env === 'tower' && m.c.towerDays > 0 ? 'towerDays' : 'dtm');
    return { guide: 'Guide', supplier: 'Supplier', crop: 'Crop', 'crop-mine': 'Crop' }[t?.source];
  }
  /** Raised in the nursery with no days given, the box is empty: a 0 would read as a figure. */
  const noDays = (m, p) => p.env !== 'tower' && D.raised(m.c) && !p.nursery;
  const nurseryBox = (m, p, at) => box({ key: `${at}|${m.id}|${p.env}|nursery`, value: noDays(m, p) ? null : p.nursery, ph: noDays(m, p) ? 'not set' : '', base: recordBase(m, p.env === 'tower' ? 'rockwoolDays' : 'gh'), reset: 'Use default', mine: recordMine(m, p.env === 'tower' ? 'rockwoolDays' : 'gh'), whole: true, max: 366, label: `${full(m)}, ${p.env === 'tower' ? 'rockwool' : App.feature('nursery') ? 'nursery' : 'tray'} days ${IN[p.env]}`, save: n => setNursery(m, p, n) });
  const recordMine = (m, key) => D.cropFig(App.state.engine, m.c, key).mine;
  const keptSaid = p => (p.timing && p.timing.off && p.timing.mine ? `Kept as ${p.timing.mine} days from ${FROM[p.timing.start]}.` : null);
  const daysSource = m => m.hc.micro ? 'Tray plan' : App.state.engine.varietiesOf(m.id).length ? 'Variety' : 'Planting';
  const byWhom = m => (App.state.engine.varietiesOf(m.id).length ? 'Set by its varieties' : 'Its plantings carry days of their own');
  const growingBox = (m, p, at) => box({ key: `${at}|${m.id}|${p.env}|growing`, value: p.bed, base: timingBase(m, p.timing, p.env), reset: 'Use default', mine: p.timing && p.timing.mine, whole: true, min: 1, max: 730, tip: keptSaid(p), label: `${full(m)}, growing days ${IN[p.env]}`, save: n => setGrowing(m, p, n) });
  const harvestBox = (m, p, at) => box({ key: `${at}|${m.id}|${p.env}|harvest`, value: p.window, base: recordBase(m, 'hw'), reset: 'Use default', mine: m.hc.days.mine, whole: true, min: 1, max: 400, label: `${full(m)}, harvest days`, save: n => setHarvest(m, p, n) });
  const yieldBox = (m, p, at) => box({ key: `${at}|${m.id}|${p.env}|yield`, value: p.cell.value == null ? null : p.sellable ? p.cell.value * 100 : p.cell.value, mine: p.cell.mine, base: p.cell.fallback == null ? 'Not set' : recordBase(m, 'yield'), reset: 'Use default', max: p.sellable ? 100 : null, ph: 'to set', tip: p.cell.rows ? `For a bed of ${plural(p.cell.rows, 'row')}: a bed of other rows gives it by its rows.` : p.cell.inRow ? `For plants ${fig(p.cell.inRow)} in apart: other spacings give the same from a foot of row.` : null, label: `${full(m)}, yield ${IN[p.env]}`, save: n => setYield(m, p, n) });
  const priceBox = (m, at) => (traysPriced(m) ? h('button.np-cr-f.by', { type: 'button', disabled: !App.feature('nursery'), title: traysTitle(), dataset: { source: 'Tray plan' }, onclick: toTrays }, trayPrice(m)) : box({ key: `${at}|${m.id}|price`, value: m.hc.price.value || null, mine: m.hc.price.mine, base: m.hc.price.value ? recordBase(m, 'price') : 'Not set', reset: m.hc.price.fallback ? `Use ${price(m.hc.price.fallback)}` : 'Clear price', money: true, ph: 'to set', label: `${full(m)}, price`, save: n => setPrice(m, n) }));
  const unitOf = m => (m.hc.micro ? 'tray' : m.hc.unit.value);
  /**
   * What a crop is sold by. `at`: 'row', beside its price in Crop figures, 'sold', in the crop's table of units, or 'sheet', beside its price
   * there. The menu also sells it by one more unit, but in the table, which has "Add a unit" under it.
   */
  function unitBox(m, at) {
    if (m.hc.micro) return h('span.np-cr-u', 'tray');
    const left = root.LRFThings.unitsLeft(m), units = [...new Set([...UNITS, m.hc.unit.fallback, m.hc.unit.value])].filter(u => u === m.hc.unit.value || left.includes(u));
    const also = at === 'sold' ? [] : [{ group: 'Also sell it by', options: left.map(u => [`+${u}`, u]) }];
    return pick({ key: at === 'sheet' ? `unit|${m.id}` : `${at}|${m.id}|unit`, value: m.hc.unit.value, mine: m.hc.unit.mine != null, base: 'Crop record', label: at === 'row' ? `${full(m)}, sold by` : 'Sold by', options: [...units.map(u => [u, u]), ...also], now: u => u.startsWith('+'),
      save: u => (u.startsWith('+') ? root.LRFThings.sellAlso(m, u.slice(1), at === 'row' ? 'row' : 'sold') : setUnit(m, u)) });
  }
  const onPhone = () => document.body.classList.contains('phone');
  const traysTitle = () => (App.feature('nursery') ? 'Set on the Nursery’s tray plan' : 'Set on the tray plan');
  const toTrays = () => { if (onPhone()) root.LRFSowView.openPage('trays'); root.LRFTraysView.open('live'); };
  const traysPriced = m => !!(m.hc.micro && m.hc.trayPrice && m.hc.trayPrice.prices.length && m.hc.trayPrice.allOwn);
  const trayPrice = m => { const L = m.hc.trayPrice.prices; return L.length === 1 ? price(L[0]) : `${price(L[0])} to ${price(L[L.length - 1])}`; };
  const perWord = (m, p) => (p.sellable ? '% sellable' : `${unitWord(m.hc.unit.value, p.cell.value) || 'each'} per ${m.hc.basis === 'ft' ? 'ft' : p.env === 'tower' ? 'site' : 'plant'}${m.hc.weekly ? ' weekly' : ''}`);
  const daysSaid = p => (p.lo === p.hi ? String(p.lo) : `${p.lo} to ${p.hi}`);
  /** The other units a crop is sold by that the list has a line for. One sold by a unit that is listed already is on its own card alone. */
  const listed = m => m.lines.slice(1).filter((line, i, L) => line.unit !== m.hc.unit.value && L.findIndex(x => x.unit === line.unit) === i);

  // ── the season: what there is to sell of a crop, week by week ──
  const TONES = { produce: ['#cfe3d2', '#8fc3a0', '#57a074', '#2f8058'], micro: ['#cfe9e6', '#9bd3cf', '#64b1b0', '#358a8c'], flower: ['#d3dfec', '#a3bad4', '#7391b5', '#4d6e98'] };
  const tones = m => TONES[cropKind(m)] || TONES.produce;
  const seasons = new WeakMap();
  /** Every other month is shaded behind the bars; and the day it is, as a share of the width, while it is in the picture. */
  function monthsOver(from, to) {
    const span = E.dayDiff(to, from), at = d => E.dayDiff(d, from) / span * 100, months = [];
    for (let d = new Date(from.getFullYear(), from.getMonth(), 1); d < to; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
      const x = at(d), next = new Date(d.getFullYear(), d.getMonth() + 1, 1);
      months.push({ name: d.toLocaleString('en-US', { month: 'short' }), x, w: at(next > to ? to : next) - x });
    }
    const bands = `linear-gradient(to right, ${months.map((m, i) => `${i % 2 ? 'transparent' : 'var(--np-cr-shade)'} ${m.x.toFixed(2)}% ${(m.x + m.w).toFixed(2)}%`).join(', ')})`;
    const now = E.s2d(App.today());
    return { from, to, at, months, bands, now: now >= from && now < to ? at(now) : null };
  }
  /** The months the season bars run over, April to December or from the first month there is anything to sell; each crop's weeks in them; and what is ready this week. */
  function seasonOf() {
    const eng = App.state.engine, today = App.today(), had = seasons.get(eng);
    if (had && had.today === today) return had;
    const model = F.kept(eng), season = F.season(model), first = Math.min(3, season ? model.date(season.i0).getMonth() : 3);
    const lo = model.index(new Date(model.year, first, 1)), over = monthsOver(new Date(model.year, first, 1), new Date(model.year + 1, 0, 1)), weeks = new Map(), ready = new Map();
    for (const row of model.rows) {
      const W = weeks.get(row.cropId) || { days: [], value: [] };
      for (let i = lo; i < model.days; i++) {
        const k = Math.floor((i - lo) / 7);
        W.days[k] = (W.days[k] || 0) + row.days[i];
        W.value[k] = (W.value[k] || 0) + row.value[i];
      }
      weeks.set(row.cropId, W);
    }
    // this week, from its Monday: only while the plan on screen has this week in it, and only from the parts that are on, since what another gave earlier in the week is not there to pick
    const monday = model.index(F.monday(E.s2d(today))), i0 = Math.max(0, monday), i1 = Math.min(model.days - 1, monday + 6);
    let worth = 0;
    if (i1 >= i0) for (const row of F.kept(App.seenEngine()).rows) {
      let n = 0, v = 0;
      for (let i = i0; i <= i1; i++) { n += row.days[i]; v += row.value[i]; }
      if (!(n > 1e-9)) continue;
      worth += v;
      ready.set(row.cropId, [...(ready.get(row.cropId) || []), { n, unit: row.unit, group: row.group, worth: v, thing: row.thing }]);
    }
    const out = { today, weeks, ready, worth, week: 7 / (model.days - lo) * 100, ...over };
    seasons.set(eng, out);
    return out;
  }
  const readyNow = m => seasonOf().ready.get(m.id) || [];
  const anyReady = () => seasonOf().ready.size > 0;
  /** The same season week by week, with its amounts: the crop's own line on Forecast, its varieties under it where it has more than one. */
  const toForecast = m => leave(() => {
    goView('harvest');
    root.LRFHarvestView.openCrop(m.id);
  });
  /**
   * A crop's season as one bar on the months: a piece a week, its strength how much of its best week that week gives. Beside a mouse it opens the
   * crop on Forecast; on a phone it is too thin to press by itself, and the whole line opens the crop.
   */
  function seasonBar(m) {
    const S = seasonOf(), W0 = S.weeks.get(m.id), W = W0 ? (W0.value.some(v => v > 0) ? W0.value : W0.days) : [], most = Math.max(...W, 0), T = tones(m), runs = [];
    W.forEach((v, k) => { if (!(v > 1e-9)) return; const last = runs[runs.length - 1]; if (last && last.to === k) { last.to++; last.W.push(v); } else runs.push({ from: k, to: k + 1, W: [v] }); });
    const tone = v => T[v / most > 0.8 ? 3 : v / most > 0.5 ? 2 : v / most > 0.2 ? 1 : 0], end = r => Math.min(100, r.to * S.week);
    return h('div.np-cr-season', { role: 'cell', 'aria-label': m.n && m.from ? `${day(m.from)} to ${day(m.to)}` : 'nothing to sell' }, runs.map(r =>
      h('i', { style: { left: `${(r.from * S.week).toFixed(2)}%`, width: `${(end(r) - r.from * S.week).toFixed(2)}%`, background: `linear-gradient(to right, ${r.W.map((v, i) => `${tone(v)} ${(i / r.W.length * 100).toFixed(2)}% ${((i + 1) / r.W.length * 100).toFixed(2)}%`).join(', ')})` } })), runs.length && !PHONE.matches ? h('button', { type: 'button', 'aria-label': `${UI.cropName(m.name)} on Forecast`, title: 'Open on Forecast, week by week', dataset: { hook: 'cd-season', key: `season|${m.id}` }, onclick: () => toForecast(m) }) : null);
  }
  const share = (part, cls = '') => h(`i.np-cr-share${cls}`, { 'aria-hidden': 'true' }, h('i', { style: { width: `${Math.min(100, Math.max(0, part * 100)).toFixed(1)}%` } }));
  /** What wants a look, in the few words a line has room for. */
  const wants = m => { const flag = loud(m)[0]; return flag ? h('small.np-cr-hot', { title: App.nurseryWord(flag.say) }, flag.kind === 'end' ? 'When does picking end?' : App.nurseryWord(KINDS[flag.kind][0])) : null; };
  /** A press on a crop's line opens it; a press on the line of the one that is open puts it away. */
  const toggle = id => { if (ui.cur === id && sheetShown()) close(); else open(id); };
  const amounts = L => L.map(u => { const [n, ...unit] = F.amount(u.n == null ? u.total : u.n, u.unit, u.group).split(' '); return h('div', { title: u.thing ? 'Another product of this crop' : null }, h('b', n), unit.length ? h('small', unit.join(' ')) : null); });
  /** A crop's prices as the list says them, a line to each unit it is sold by. They are typed on its card and in Crop figures. */
  function prices(m) {
    const said = n => (n == null || n === 0 ? '–' : price(n));
    return m.cover ? NA() : [h('div', h('b', traysPriced(m) ? trayPrice(m).replace(' to ', '–') : said(m.hc.price.value)), h('small', unitOf(m))), ...listed(m).map(line => h('div', h('b', said(line.price)), h('small', line.unit)))];
  }
  const notPlanted = m => (m.n || m.cover ? null : h('small', leftOut(m) ? 'In a part now left out' : 'Not planted'));
  /** The variety searched for, else what wants a look, else where the crop stands. */
  const under = m => { const found = foundVariety(m); return found ? h('small.np-cr-found', D.varietyName(found, m.c)) : answeredFor(m) || wants(m) || scoutNote(m) || notPlanted(m); };
  /** Scout's figure answers what the crop is flagged for. */
  const answeredFor = m => { const [flag] = loud(m); return flag && flag.kind === 'nursery' && offerOf(m, 'nursery') ? scoutNote(m) : null; };
  const cell = (cls, ...kids) => h(`div.np-cr-n${cls}`, { role: 'cell' }, kids);
  /** The list with nothing beside it, and on the widest screens always: a column to a figure. */
  function openRow(m, most) {
    const sold = m.units.filter(u => u.total > 0), now = readyNow(m);
    return [cell('.c-price', prices(m)), h('div.np-cr-ticks', { role: 'cell' }, tick(m)), anyReady() ? cell('.c-week', now.length ? amounts(now) : none()) : null, cell('.c-gives', sold.length ? amounts(sold) : m.cover ? NA() : none()),
      seasonBar(m), LESS.matches ? null : share(most ? m.worth / most : 0), cell('.c-rev', h('b', m.worth ? money(m.worth) : '–'))];
  }
  /** Beside an open crop: its name over its price, the season small, the revenue. */
  const tightRow = m => [seasonBar(m), cell('.c-rev', h('b', m.worth ? money(m.worth) : '–'))];
  /** On a phone: the name over its season, the revenue over what is ready now. */
  const phoneRow = m => { const now = readyNow(m)[0]; return [cell('.c-rev', h('b', m.worth ? money(m.worth) : '–'), now ? h('small.np-cr-now', `${F.amount(now.n, now.unit, now.group)} now`) : m.hc.price.value && !m.cover ? h('small', `${price(m.hc.price.value)} ${unitOf(m)}`) : null)]; };
  function row(m, most, form) {
    const on = ui.cur === m.id && sheetShown(), phone = form === 'phone', tight = form === 'tight';
    const said = tight ? foundVariety(m) ? under(m) : m.cover ? null : h('small', `${traysPriced(m) ? trayPrice(m) : m.hc.price.value ? price(m.hc.price.value) : 'No price'} ${m.hc.price.value || traysPriced(m) ? unitOf(m) : ''}`, scoutNote(m, true)) : under(m);
    return h(`div.np-cr-r${on ? '.on' : ''}`, { role: 'row', dataset: { crop: m.id }, onclick: e => { if (!e.target.closest('button')) toggle(m.id); } },
      h('div.np-cr-who', { role: 'cell' }, photo(m, phone ? 40 : 32, foundVariety(m)), h('div', h('button.np-cr-name', { type: 'button', 'aria-expanded': String(on), dataset: { hook: 'cd-open', key: `name|${m.id}` }, onclick: () => toggle(m.id) }, shownName(m)), phone ? [seasonBar(m), foundVariety(m) || loud(m).length || scoutNote(m) ? under(m) : null] : said)),
      phone ? phoneRow(m) : tight ? tightRow(m) : openRow(m, most));
  }
  /** The titles of the list: each sorts by its column, and a second press turns the order round. */
  const arrow = id => (ui.sort === id ? h('i', { 'aria-hidden': 'true' }, ui.dir > 0 ? '↓' : '↑') : null);
  const sorted = id => (ui.sort === id ? ((ui.dir > 0) === (id === 'name') ? 'ascending' : 'descending') : null);
  const by = (id, text) => h('button', { type: 'button', 'aria-pressed': String(ui.sort === id), dataset: { key: `sort|${id}` }, onclick: () => { ui.dir = ui.sort === id ? -ui.dir : 1; ui.sort = id; schedule(); } }, text, arrow(id));
  const col = (cls, id, text) => h(`div.np-cr-n${cls}`, { role: 'columnheader', 'aria-sort': sorted(id) }, by(id, text));
  const monthNames = (S, few) => h('div.np-cr-months', { role: 'columnheader', 'aria-label': 'Season' }, S.months.map(m => h('span', { style: { left: `${m.x}%` } }, few ? m.name[0] : m.name)));
  function titles(form) {
    const S = seasonOf(), last = S.months[S.months.length - 1];
    return h('div.np-cr-r.np-cr-hd', { role: 'row' }, h('div', { role: 'columnheader', 'aria-sort': sorted('name') }, by('name', 'Crop')),
      form === 'tight' ? [h('div.np-cr-mid', { role: 'columnheader' }, `${S.months[0].name} to ${last.name}`), col('.c-rev', 'revenue', 'Revenue')]
        : [col('.c-price', 'price', 'Price'), h('span', { role: 'columnheader', 'aria-label': 'Price confirmed' }), anyReady() ? col('.c-week', 'week', 'This week') : null, col('.c-gives', 'season', 'Season'), monthNames(S), LESS.matches ? null : h('span'), col('.c-rev', 'revenue', 'Revenue')]);
  }
  /** The press that mends a whole group under Check. */
  function groupActs(kind, L) {
    if (kind === 'end') {
      const heated = L.filter(m => m.issues.some(i => i.kind === 'end' && i.env === 'heated'));
      if (!heated.length) return null;
      const md = E.d2s(D.thanksgiving(crops().year)).slice(5);
      return h('div.np-cr-opts', h('button.np-key', { type: 'button', dataset: { hook: 'cd-end-all' }, onclick: () => act(() => setFarmEnd(md)) }, h('b', day(D.thanksgiving(crops().year))), 'Thanksgiving, every heated crop'),
        h('button.np-key', { type: 'button', onclick: () => open('farm', { focus: 'farm|end' }) }, 'Another day'));
    }
    if (kind === 'from') {
      const changes = L.map(m => ({ m, hint: (m.issues.find(i => i.kind === 'from') || {}).hint })).filter(x => x.hint).map(({ m, hint }) => startChange(m.id, hint));
      return h('div.np-cr-opts', h('button.np-key', { type: 'button', dataset: { hook: 'cd-guide-all' }, title: 'What it moves is shown first', onclick: () => act(() => App.setStarts(changes, `Published starts used for ${plural(changes.length, 'crop')}`, { ask: true })) }, 'Use them all…'));
    }
    return null;
  }
  const startChange = (cropId, hint) => ({ cropId, from: hint.from, less: hint.less != null && hint.less !== App.state.engine.START_LESS ? hint.less : null });
  const inches = n => (n === 1 ? 'inch' : 'inches');
  function spaceBox(m, key, at) {
    const name = key === 'inRow' ? 'In-row spacing' : 'Spacing between rows';
    const f = D.cropFig(App.state.engine, m.c, key);
    return box({
      key: `${at}|${m.id}|${key}`,
      value: +m.c[key] > 0 ? +m.c[key] : 12,
      mine: f.mine,
      base: f.fallback > 0 ? 'Library' : 'Default',
      reset: f.fallback > 0 ? `Use ${fig(f.fallback)} ${inches(f.fallback)}` : 'Use default',
      min: 0.01,
      max: 2400,
      label: `${full(m)}, ${name.toLowerCase()} in inches`,
      save: n => setSpacing(m, { [key]: n }, `${name.toLowerCase()} ${n == null ? 'back to the default' : `${fromTo(fig(m.c[key]), fig(n))} ${inches(n)}`}`)
    });
  }
  const divider = (title, note, acts) => h('div.np-cr-dv', { role: 'row' }, h('div', { role: 'cell' }, h('h3', title), note ? h('p', note) : null), acts || null);
  function rows(L, draw) {
    const out = [], year = crops().year;
    let was = null;
    for (const m of L) {
      const now = ui.query ? null : ui.show === 'check' ? KIND_IDS[kindOf(m)] : m.cover ? 'cover' : ui.sort === 'revenue' && ui.dir > 0 && !m.worth && !m.n ? 'idle' : null;
      if (now && now !== was) {
        if (now === 'cover') out.push(divider('Cover crops'));
        else if (now === 'idle') out.push(divider(`Not in the ${year} plan`));
        else out.push(divider(App.nurseryWord(KINDS[now][0]), KINDS[now][1], groupActs(now, L.filter(x => KIND_IDS[kindOf(x)] === now))));
      }
      was = now;
      out.push(draw(m));
    }
    return out;
  }
  /** Under Check, after the crops: the plantings that keep figures of their own, and the way to the rest of the loose ends. */
  function differs() {
    const n = Check.count();
    if (!n.figures && !n.guessed) return null;
    return divider('Plantings with figures of their own', n.figures ? `${plural(n.figures, 'figure')} on plantings ${n.figures === 1 ? 'does' : 'do'} not follow the crop’s. Most can, with nothing changing.` : `${plural(n.guessed, 'planting')} count from a start guessed from a supplier’s page.`,
      h('div.np-cr-opts', n.figures ? h('button.np-key', { type: 'button', id: 'cdTidy', title: 'What can follow with no date, yield or dollar changing. Shown first.', onclick: () => act(() => Check.tidy()) }, 'Let them follow where nothing changes…') : null,
        h('button.np-key', { type: 'button', id: 'cdDiffer', onclick: () => Check.open() }, 'See what differs…')));
  }
  /** Why the list is empty, in one sentence, and the one key that mends it. */
  function emptyNote() {
    const said = (words, name, press, hook) => h('div.np-cr-none', h('p', words), name ? key(name, press, { look: 'go' }, { hook }) : null);
    if (ui.query) return said(ui.kind ? `No ${kindWord(ui.kind)} match “${ui.query}”.` : `Nothing matches “${ui.query}”.`, 'Add it as a crop', () => adder(ui.query), 'cd-add');
    const all = () => { ui.show = ''; ui.kind = ''; schedule(); };
    if (ui.show === 'ask') return said('Every price is confirmed.', 'See every crop', all, 'cd-all');
    if (ui.show === 'check') return said('Nothing to check.', 'See every crop', all, 'cd-all');
    if (ui.kind) return said(`No ${kindWord(ui.kind)} in this plan.`, 'See every crop', all, 'cd-all');
    return said('No crops yet: add the first one, and its figures are set here.', 'Add a crop', () => adder(''), 'cd-add');
  }

  // ───────────────────────── one figure of every crop ─────────────────────────
  /** A figure's columns: [title, sorts by, width, what a crop has there, given what its waiting figures read before]. A crop it does not apply to has a dash. */
  function columns(id) {
    const ground = m => m.places.find(x => x.env !== 'tower'), soil = m => !m.hc.micro && !m.cover && !!ground(m), sown = m => ['tp', 'pot'].includes(m.how) && !m.hc.micro && !m.cover, seeded = m => sown(m) || (m.how === 'ds' && !m.hc.micro && !m.cover), was = v => h('span.np-cr-was', v);
    const p = m => m.main, only = (ok, of) => m => (ok(m) ? of(m) : NA());
    const had = PHONE.matches ? null : ['Was', '', id === 'days' ? 96 : 64, (m, text) => (text ? was(text) : null)];
    return {
      price: [['Price', 'price', PHONE.matches ? 120 : 136, m => (m.cover ? NA() : [field(priceBox(m, 'row'), unitBox(m, 'row')), ...listed(m).map(x => field(root.LRFThings.priceBox(m, x, 'row', box), root.LRFThings.unitBox(m, x, 'row', pick)))])],
        had, PHONE.matches ? null : ['Library', '', 64, m => (m.hc.price.fallback > 0 && !m.cover ? was(price(m.hc.price.fallback)) : null)]],
      yield: [['Yield', 'yield', 208, m => (m.hc.micro || m.cover ? NA() : field(yieldBox(m, p(m), 'row'), perWord(m, p(m))))],
        had, PHONE.matches ? null : ['Library', '', 64, m => { const c = p(m).cell; return !m.cover && c && c.fallback != null ? was(p(m).sellable ? `${fig(c.fallback * 100)}%` : fig(c.fallback)) : null; }]],
      days: [[App.nurseryWord('Nursery'), 'nursery', 72, m => (m.cover || !p(m).nursery && !D.raised(m.c) ? NA() : field(nurseryBox(m, p(m), 'row')))],
        ['Growing', 'growing', 88, m => field(p(m).varies || m.hc.micro ? byDays(m, p(m), () => open(m.id, { varieties: true })) : growingBox(m, p(m), 'row'))],
        ['Harvest', 'harvest', 104, m => (m.hc.micro || m.cover ? NA() : field(p(m).season ? endBox(m, p(m), 'row') : harvestBox(m, p(m), 'row')))], had],
      spacing: [['Between plants', '', 104, only(soil, m => field(spaceBox(m, 'inRow', 'row'), 'in'))], ['Between rows', '', 104, only(soil, m => field(spaceBox(m, 'rowSp', 'row'), 'in'))],
        had, PHONE.matches ? null : ['A foot of bed', '', 96, m => (soil(m) ? was(plural(D.perFoot(App.state.engine, m.c, ground(m).env), 'plant').replace(/^[\d.]+/, x => fig(+x))) : NA())]],
      trays: [['Plug tray', '', 96, only(m => sown(m) && soil(m) && m.c.prop !== 'pot', m => field(trayPick(m), 'cells'))], ['Seeds a cell', '', 96, only(sown, m => field(recordBox(m, 'Seeds per cell', 'spc', { min: 0.1, max: 50, table: true, label: `${full(m)}, seeds per cell` })))],
        ['Spare plants', '', 96, only(m => sown(m) || (m.how === 'plant' && !m.cover && !m.hc.micro), m => field(recordBox(m, 'Spare plants', 'spare', { farm: m.how === 'plant' && !farmFig().spareSet ? 0 : farmFig().spare, unit: '%', max: 100, table: true, label: `${full(m)}, spare plants in percent` }), '%'))], had],
      seed: [['Germination', '', 104, only(seeded, m => field(germination(m, true), '%'))], ['Seeds a foot', '', 136, only(m => m.how === 'ds' && !m.hc.micro && !m.cover, m => field(recordBox(m, 'Seeds per foot of row', 'seedsFt', { max: 1000, ph: 'one a plant', table: true, label: `${full(m)}, seeds per foot of row` })))], had],
      water: [['Drip lines', '', 104, only(soil, m => field(dripBox(m)))], had]
    }[id].filter(Boolean);
  }
  /** The figures there are to show: water leaves with its part of the farm. */
  const figures = () => [['price', 'Price'], ['yield', 'Yield'], ['days', 'Days'], ['spacing', 'Spacing'], ['trays', 'Trays'], ['seed', 'Seed'], App.feature('water') ? ['water', 'Water'] : null].filter(Boolean);
  /** On a phone wide boxes leave a crop's name no room beside them: it stands on a line of its own, and where there are several each says what it is. */
  const stacked = C => PHONE.matches && C.reduce((all, c) => all + c[2], 0) > 160;
  /** What a crop's figures on show read before they were changed, in the order of their boxes. */
  const wasOf = m => [...wait.items.values()].filter(x => x.id !== 'confirm' && x.key.split('|')[1] === m.id && x.place.figure === ui.figure && x.was).map(x => x.was).join(', ');
  function figureRow(m, C, most) {
    const several = m.places.filter(x => x.n).length > 1 && ['yield', 'days'].includes(ui.figure), money_ = ui.figure === 'price';
    const had = wasOf(m), note = PHONE.matches && had ? h('small', `was ${had}`) : foundVariety(m) ? under(m) : several ? h('small', `${SHORT[m.main.env]}, ${num(m.main.n)} of ${plural(m.n, 'planting')}`) : notPlanted(m);
    return h('div.np-cr-r', { role: 'row', dataset: { crop: m.id } },
      h('div.np-cr-who', { role: 'cell' }, photo(m, PHONE.matches ? 40 : 28, foundVariety(m)), h('div', h('button.np-cr-name', { type: 'button', title: 'Open this crop', dataset: { hook: 'cd-open', key: `name|${m.id}` }, onclick: () => open(m.id) }, shownName(m)), note)),
      C.map(([text, , , of]) => h('div.np-cr-n', { role: 'cell' }, stacked(C) && C.length > 1 ? h('small.np-cr-over', text) : null, [of(m, had)].flat().map(x => (x && ui.sources && !x.matches('.np-cr-was') ? annotated(x) : x)))),
      PHONE.matches ? null : [money_ && !LESS.matches ? share(most ? m.worth / most : 0) : null, h('div.np-cr-n.c-rev', { role: 'cell' }, h('b', m.worth ? money(m.worth) : '–'))],
      money_ ? h('div.np-cr-ticks', { role: 'cell' }, tick(m)) : null);
  }
  function figureTable(L, C, most) {
    const money_ = ui.figure === 'price', bars = money_ && !LESS.matches, phone = PHONE.matches;
    const cols = stacked(C) ? `repeat(${C.length}, minmax(0, 1fr))` : ['minmax(0, 1fr)', ...C.map(c => `${c[2]}px`), phone ? '' : bars ? '96px' : '', phone ? '' : '72px', money_ ? '24px' : ''].filter(Boolean).join(' ');
    return h('section.np-cr-card.np-cr-table', { role: 'table', dataset: stacked(C) ? { stacked: '1' } : {}, 'aria-label': `${figures().find(x => x[0] === ui.figure)[1]} of every crop`, style: { '--np-cr-cols': cols } },
      phone ? null : h('div.np-cr-r.np-cr-hd', { role: 'row' }, h('div', { role: 'columnheader', 'aria-sort': sorted('name') }, by('name', 'Crop')),
        C.map(([text, id]) => (id ? h('div.np-cr-lead', { role: 'columnheader', 'aria-sort': sorted(id) }, by(id, text)) : h('div.np-cr-lead', { role: 'columnheader' }, h('span', text)))),
        bars ? h('span') : null, col('.c-rev', 'revenue', 'Revenue'), money_ ? h('span', { role: 'columnheader', 'aria-label': 'Price confirmed' }) : null),
      rows(L, m => drafted(() => figureRow(crops().get(m.id), C, most))));
  }
  function drawFigure(host) {
    if (!figures().some(([id]) => id === ui.figure)) ui.figure = 'price';
    // the lines stand in the plan's order, so that none moves away while a figure of it waits
    const all = drafted(crops), L = shown(), C = drafted(() => columns(ui.figure)), most = Math.max(...all.list.map(m => m.worth), 0), n = ONE.matches ? 1 : WIDE.matches ? 4 : 2, high = Math.ceil(L.length / n);
    const priced = all.list.filter(m => m.toConfirm || m.confirmed), sure = priced.length - all.open.length;
    UI.add(host, h('div.np-cr-scroll.np-cr-tables', { style: { '--np-cr-n': L.length ? n : 1 } }, L.length ? Array.from({ length: n }, (_, i) => L.slice(i * high, (i + 1) * high)).filter(x => x.length).map(x => figureTable(x, C, most)) : h('section.np-cr-card', emptyNote())),
      wait.items.size && ui.said ? h('section.np-cr-foot', bar()) : null,
      !all.list.length && !ui.said ? null : h('section.np-cr-foot', ui.said && !wait.items.size ? bar() : [ui.figure === 'price' && priced.length ? [h('p', h('b', `${num(sure)} of ${num(priced.length)}`), ' confirmed'), share(sure / priced.length)] : null,
        wait.items.size ? h('p.np-cr-sum', { role: 'status' }, seasonSaid()) : PHONE.matches ? null : h('p.np-cr-sum', 'Projected ', h('b', money(all.worth))),
        ui.figure !== 'price' || !all.open.length ? null : [wait.items.size ? null : key(ui.show === 'ask' ? 'Show every crop' : `Show the ${num(all.open.length)} to confirm`, () => showOnly('ask'), {}, { show: 'ask', key: 'show|ask' }),
          key(sure ? `Confirm the other ${num(all.open.length)}` : `Confirm all ${num(all.open.length)}`, confirmRest, {}, { hook: 'cd-confirm-rest', key: 'confirm-rest' })],
        wait.items.size ? waitKeys() : sourceButton()]));
  }

  // ───────────────────────── the head ─────────────────────────
  const showOnly = what => { ui.show = ui.show === what ? '' : what; ui.query = ''; ui.finding = false; ui.menu = false; ui.pinned = null; schedule(); };
  function goTo(id) {
    if (wait.items.size || wait.busy) { leave(() => goTo(id)); return; }
    ui.menu = false;
    root.LRFKindsPage.shut();
    if (id === 'seeds') { goView('seeds'); return; }
    ui.table = id === 'one';
    ui.next = id === 'next';
    ui.said = null;
    schedule();
  }
  /** The kinds of crop on the farm: a kind with none has no side, and with one kind there is nothing to choose. */
  function kinds() {
    const counts = new Map();
    for (const m of crops().list) counts.set(cropKind(m), (counts.get(cropKind(m)) || 0) + 1);
    const L = F.GROUPS.filter(([g]) => counts.get(g));
    return L.length > 1 ? [['', `All ${num(crops().list.length)}`], ...L] : [];
  }
  function kindSeg() {
    const L = kinds();
    if (!L.length) return null;
    const el = P.segment('Which kinds', L, ui.kind, g => { ui.kind = g; ui.pinned = null; schedule(); });
    [...el.children].forEach((b, i) => Object.assign(b.dataset, { hook: 'cd-kind', kind: L[i][0], key: `kind|${L[i][0]}` }));
    return el;
  }
  function figureSeg() {
    const el = P.segment('Which figure', figures(), ui.figure, id => { ui.figure = id; ui.said = null; schedule(); });
    [...el.children].forEach((b, i) => Object.assign(b.dataset, { hook: 'cd-figure', figure: figures()[i][0], key: `figure|${figures()[i][0]}` }));
    return el;
  }
  const checkKey = look => { const n = crops().list.filter(m => loud(m).length).length; return !crops().list.length ? null : key(n ? `Check ${num(n)}` : 'Check', () => showOnly('check'), { look: ui.show === 'check' ? undefined : look, on: ui.show === 'check' }, { show: 'check', key: 'show|check' }); };
  function confirmKey(look) {
    const n = crops().open.length;
    return n || ui.show === 'ask' ? key(PHONE.matches || n === 1 ? `Confirm ${plural(n, 'price')}` : `Confirm ${num(n)} prices`, () => showOnly('ask'), { look: ui.show === 'ask' ? undefined : look, on: ui.show === 'ask' }, { show: 'ask', key: 'show|ask' }) : null;
  }
  /** What narrows the list while the control that says so is out of sight: each is said in the head, and a press takes it off. */
  function narrowed() {
    const kind = kinds().find(([g]) => g && g === ui.kind), off = kind && key(kind[1], () => { ui.kind = ''; ui.pinned = null; schedule(); }, { icon: 'close', on: true, label: `${kind[1]} only: show every kind` }, { hook: 'cd-kind-off', key: 'kind-off' });
    if (off) off.classList.add('np-cr-off');
    return [off, ui.show === 'check' ? checkKey() : PHONE.matches && ui.show === 'ask' ? confirmKey() : null].filter(Boolean);
  }
  const finder = () => h('label.np-cr-find', P.icon('find'), h('input', { type: 'search', id: 'cdFind', placeholder: 'Find a crop or variety', 'aria-label': 'Find a crop or variety', autocomplete: 'off', value: ui.query, dataset: { key: 'find' }, oninput: e => { ui.query = e.target.value; ui.pinned = null; schedule(); } }),
    P.key('', () => { ui.finding = false; ui.query = ''; schedule(); }, { icon: 'close', look: 'quiet', label: 'Close Find' }));
  const findPress = () => { ui.finding = true; ui.menu = false; ui.focus = 'find'; schedule(); };
  /** The three dots: what is pressed now and then, and below 1400 what has left the head. */
  function dots() {
    const el = key('', () => { ui.menu = !ui.menu; schedule(); }, { icon: 'more', look: 'white', label: 'More of Crops' }, { hook: 'cd-more', key: 'dots' });
    el.setAttribute('aria-expanded', String(ui.menu));
    if (!ui.menu) return h('div.np-cr-dots', el);
    const phone = PHONE.matches, less = LESS.matches || phone, one = (name, note, press, hook) => h('button', { type: 'button', dataset: { hook, key: hook }, onclick: () => { ui.menu = false; schedule(); press(); } }, h('b', name), note ? h('small', note) : null);
    const put = less && !ui.table ? [phone ? null : checkKey(), kindSeg()] : [];
    return h('div.np-cr-dots', el, h('div.np-pop', { role: 'group', 'aria-label': 'More of Crops' },
      phone ? [ui.table ? one('Every crop', 'Season and revenue', () => goTo('assume'), 'cd-all') : one('Crop figures', 'Prices, yields and days, down one column', () => goTo('one'), 'cd-table'), one('Next year', 'How many beds of each crop', () => goTo('next'), 'cd-next'), checkKey(), confirmKey()] : null, put,
      phone ? null : one('Find a crop or variety', 'In this list', findPress, 'cd-finding'), one('Add a crop', 'One the planner knows, or a name of your own', () => adder(''), 'cd-add'),
      one('Every crop’s defaults', 'What a crop follows until it has a figure of its own', () => open('farm'), 'cd-every'),
      G.FIELDS.filter(field => G.stopped(App.state.plan, field)).map(field => one(`Suggest ${kindName(field)} again`, 'Scout was told to stop', () => act(() => App.revise(`Scout suggests ${kindName(field)} again`, G.askOps(App.state.plan, field, true), { still: true })), `cd-gap-again-${field}`)), phone ? one('Seeds', 'Varieties, seed stock and orders', () => goTo('seeds'), 'cd-to-seed') : null, h('div.np-cr-about', 'How this page works', help())));
  }
  function drawHead(host) {
    const all = crops(), S = seasonOf(), phone = PHONE.matches, own = onPhone();
    if (phone && sheetShown()) {
      const m = ui.cur === 'farm' ? null : all.get(ui.cur);
      return UI.add(host, P.phoneHead(m ? shownName(m) : 'Every crop’s defaults', { note: m ? m.n ? m.places.filter(p => p.n).map(p => SHORT[p.env]).join(', ') : leftOut(m) ? 'In a part now left out' : `Not in the ${m.year} plan` : 'Until a crop has its own', back: close, keys: sourceButton() }));
    }
    if (ui.next) {
      const page = root.LRFNextYearPage, one = page.opened();
      if (phone) return UI.add(host, P.phoneHead(one || 'Next year', { back: one ? page.close : () => goTo('assume') }));
      root.LRFDrawer.draw();
      return UI.add(host, P.head('Next year'));
    }
    const finding = ui.finding || !!ui.query;
    if (phone) {
      const priced = all.list.filter(m => m.toConfirm || m.confirmed);
      const name = ui.table ? { price: 'Prices', yield: 'Yields' }[ui.figure] || figures().find(x => x[0] === ui.figure)[1] : 'Crops';
      const note = ui.table ? ui.figure === 'price' ? `${num(priced.length - drafted(crops).open.length)} of ${num(priced.length)} confirmed` : 'Of every crop' : `${num(all.list.filter(m => m.n).length)} this season`, any = all.list.length > 0;
      const back = ui.table ? () => goTo('assume') : own ? () => root.LRFPhoneBar.open() : null, find = key('', findPress, { icon: 'find', look: 'white', label: 'Find a crop or variety' }, { hook: 'cd-finding', key: 'finding' });
      return UI.add(host, P.phoneHead(name, { note: any ? note : null, back, keys: [finding || !any ? null : find, dots()] }), finding ? finder() : null, ui.table && any ? h('div.np-cr-segs', figureSeg()) : null, any && narrowed().length ? h('div.np-cr-only', narrowed()) : null);
    }
    root.LRFDrawer.draw();
    const head = P.head('Crops', { keys: [finding ? finder() : !all.list.length ? null : ui.table ? [narrowed(), figureSeg()] : LESS.matches ? narrowed() : [kindSeg(), checkKey('white')], ui.table || (WIDEST.matches && ui.show !== 'ask') ? null : confirmKey('white'), dots()] });
    head.querySelector('h1').id = 'cdTitle';
    if (!ui.table && all.list.length) head.querySelector('h1').after(h('p.np-cr-figs', S.worth > 0 ? h('span', h('b', money(S.worth)), ' ready this week') : null, h('span', h('b', money(all.worth)), ' projected')));
    UI.add(host, head);
  }
  function drawList(host) {
    const all = crops(), L = shown(), S = seasonOf(), phone = PHONE.matches, form = phone ? 'phone' : sheetShown() && !WIDE.matches ? 'tight' : 'open', most = Math.max(...all.list.map(m => m.worth), 0);
    if (quietLink) $('cdKeep').append(quietLink);
    UI.add(host, phone && all.list.length ? h('div.np-cr-figs', S.worth > 0 ? h('span', h('b', money(S.worth)), ' ready this week') : null, h('span', h('b', money(all.worth)), ' projected')) : null,
      h('div.np-cr-scroll', { role: 'table', 'aria-label': 'Crops', dataset: { form, ...(anyReady() ? { now: '1' } : {}), ...(S.now == null ? {} : { today: '1' }) }, style: { '--np-cr-bands': S.bands, '--np-cr-today': S.now == null ? null : `${S.now.toFixed(2)}%` } }, phone || !L.length ? null : titles(form), rows(L, m => row(m, most, form)),
        L.length ? null : emptyNote(), ui.show === 'check' && !ui.query ? [differs(), h('p.np-cr-quiet', quietLink)] : null),
      sheetShown() ? null : bar());
  }
  /** On the widest screens the prices to confirm stand open beside the crop, each with its tick. */
  function drawAsk(host) {
    const L = crops().open, sure = crops().list.filter(m => m.confirmed).length;
    UI.add(host, h('h3', L.length ? `${plural(L.length, 'price')} to confirm` : 'Every price is confirmed'),
      h('div.np-cr-scroll', L.map(m => h('div.np-cr-r', { dataset: { ask: m.id } }, h('div.np-cr-who', photo(m, 28), h('button.np-cr-name', { type: 'button', onclick: () => open(m.id) }, shownName(m))),
        h('div.np-cr-n', drafted(() => field(priceBox(crops().get(m.id), 'ask'), unitOf(m)))), h('div.np-cr-n.c-rev', h('b', money(m.worth))), h('div.np-cr-ticks', tick(m))))),
      h('p.np-cr-quiet', `${num(sure)} of ${num(sure + L.length)} are confirmed`));
  }
  let quietLink = null;   // the way to Loose ends while nothing is counted (js/panels.js writes it): lent to the list under Check
  const sheetShown = () => !!ui.cur && !ui.table && !ui.next;

  // ───────────────────────── one crop: its year ─────────────────────────
  function farmFig() {
    const s = App.state.plan.settings, set = s.buffer != null && s.buffer !== '' && Number.isFinite(+s.buffer);
    return { germ: +s.germ > 0 ? +s.germ : 85, spare: set ? +s.buffer : 10, spareSet: set, turnover: Math.max(0, Math.round(s.turnover != null && Number.isFinite(+s.turnover) ? +s.turnover : 7)) };
  }
  /** When a crop is sown, set out, first and last picked in each place, over all its plantings there, as the engine has them. */
  function datesOf(m) {
    const eng = App.state.engine, shows = App.shows(eng), out = new Map(), least = (a, b) => (!a || b < a ? b : a);
    for (const p of eng.plan.plantings || []) {
      if (p.cropId !== m.id || !shows.planting(p)) continue;
      const b = eng.bedOf(p.bedId), r = b && eng.calc(p);
      if (!r) continue;
      const env = eng.isRack(b) ? 'tray' : eng.envOf(b) || 'tray', at = out.get(env) || {};
      if (!r.established) at.start = least(at.start, r.sow || r.field);
      if (r.harvestDays > 0) {
        at.first = least(at.first, r.first);
        if (!at.last || r.last > at.last) at.last = r.last;
      }
      out.set(env, at);
    }
    return out;
  }
  /** The months of a crop's year: from the one its first seed is sown in to December, or on to its last pick. */
  function yearOver(m, dates) {
    const year = m.year, early = new Date(year - 1, 7, 1), late = new Date(year + 1, 3, 1), all = [...dates.values()];
    const starts = all.flatMap(d => [d.start, d.first]).filter(d => d && d >= early), ends = all.map(d => d.last).filter(Boolean);
    const from = starts.length ? new Date(Math.min(...starts)) : new Date(year, 1, 1), to = ends.length ? new Date(Math.max(...ends)) : null;
    const end = to && to.getFullYear() > year ? new Date(Math.min(late, new Date(to.getFullYear(), to.getMonth() + 1, 1))) : new Date(year + 1, 0, 1);
    return monthsOver(new Date(from.getFullYear(), from.getMonth(), 1), end);
  }
  const byDays = (m, p, press) => h('button.np-cr-f.by', { type: 'button', dataset: { source: daysSource(m) }, disabled: m.hc.micro && !App.feature('nursery'), title: m.hc.micro ? traysTitle() : byWhom(m), 'aria-label': `${full(m)}, ${daysSaid(p)} growing days`, onclick: () => { if (m.hc.micro) toTrays(); else press(); } }, daysSaid(p));
  /** A place's year as one bar: nursery, growing and picked, where they fall over all its plantings; the days of each are typed in it. */
  function strip(m, p, at, Y) {
    const x = d => Math.max(0, Math.min(100, Y.at(d))), T = tones(m), raised = D.raised(m.c) && !!p.timing, lead = p.days + (raised ? p.nursery : 0);
    const first = at.first || E.addDays(at.start || Y.from, lead), last = at.last || E.addDays(first, Math.max(1, p.window || 1));
    const stage = (cls, control, unit, name, look) => h(`label.np-cr-sg${cls}`, { style: look }, h('span', control, unit ? h('span.np-cr-u', unit) : null), h('small', name), sourceLabel(control, true));
    const S = [];
    // the first place in soil that has none carries Scout's days: they are one figure for all of them
    const o = raised && !p.nursery && p === m.places.find(x => x.env !== 'tower') ? offerOf(m, 'nursery') : null, days = o ? o.value : p.nursery;
    const typed = raised ? nurseryBox(m, p, 'strip') : null;
    if (raised) S.push(stage(o ? '.s1.pen' : '.s1', o ? penned(m, 'nursery', typed, daysWord(days)) : typed, o || noDays(m, p) ? '' : daysWord(days), p.env === 'tower' ? 'Rockwool' : App.nurseryWord('Nursery'), { background: o ? 'var(--np-g1)' : T[0], flexGrow: String(Math.max(days, 1)) }));
    const grows = p.varies || m.hc.micro ? byDays(m, p, toVarieties) : growingBox(m, p, 'strip'), odd = [doubtOf(m, 'days')].find(x => x && x.env === p.env);
    S.push(stage(odd ? '.s2.odd' : '.s2', odd ? doubted(m, 'days', grows) : grows, daysWord(p.days), odd ? [h('span', 'Growing '), h('b', `${odd.value}?`)] : 'Growing', { background: T[1], flexGrow: String(Math.max(p.days, 1)) }));
    const start = x(first), wait = start - x(E.addDays(first, -lead));
    const look = { background: T[3], width: `${(x(E.addDays(last, 1)) - start).toFixed(2)}%` }, over = `${p.once ? 'One cut' : 'Picked'}, ${day(first)}${+last > +first ? ` to ${day(last)}` : ''}`;
    const least = `${S.length * 72 + (o ? 72 : 0) + (odd && !PHONE.matches ? 40 : 0)}px`;
    let picked = null;
    if (m.hc.micro) picked = h('div.np-cr-sg.s3.ink', { style: look }, h('b', `Ready ${day(first)}`), h('small', `to ${day(last)}`));
    else if (!m.cover) picked = p.season && p.end ? stage(`.s3.dt${p.end.by === 'year' && p.env !== 'field' ? '.open' : ''}`, endBox(m, p, 'strip'), '', endSaid(m, p), look) : stage('.s3', harvestBox(m, p, 'strip'), daysWord(p.window), over, look);
    return h('div.np-cr-strip', { dataset: { place: p.env } }, h('div.np-cr-before', { style: { width: `${start.toFixed(2)}%`, minWidth: least, '--np-cr-least': least, '--np-cr-wait': `${(start > 0 ? wait / start * 100 : 100).toFixed(2)}%` } }, h('div', S)), picked);
  }
  const ENDS_BY = { frost: 'to first frost', cover: 'to frost, under cover', close: 'the garden closes', record: 'the crop’s own day', farm: 'the farm’s day', year: 'no end set' };
  function endSaid(m, p) {
    const e = p.end;
    if (p.once) return 'One cut, bed held';
    if (e.cut) return `${e.cut === 'frost' ? 'First frost' : 'The closing day'} cuts ${day(e.typed)} short`;
    if (e.mine) return +e.date === +D.thanksgiving(m.year) ? 'Picked to Thanksgiving' : 'Last picking';
    return `Picked, ${e.by === 'year' && p.env === 'field' ? 'to the year’s end' : ENDS_BY[e.by]}`;
  }
  const turnoverBox = (m, p) => box({ key: `strip|${m.id}|${p.env}|turnover`, value: p.turnover, mine: m.hc.turnover.mine, base: 'Farm', reset: `Use ${farmFig().turnover} ${daysWord(farmFig().turnover)}`, whole: true, max: 400, label: `${full(m)}, turnover days`, save: n => setTurnover(m, p, n) });
  /**
   * What a crop gives in a week, a tile a month under the month's name, in the unit it is sold by and every place together: the average of
   * the month's weeks that give any, and how many they are where some give none. A tile pointed at or pressed says each of its weeks.
   */
  function weekly(m, Y) {
    const model = F.kept(App.state.engine), mine = model.rows.filter(r => r.cropId === m.id && r.total > 0), main = mine.find(r => !r.thing && r.unit === unitOf(m)) || mine.sort((a, b) => b.total - a.total)[0];
    if (!main) return null;
    const phone = PHONE.matches, today = E.s2d(App.today()), now = model.index(F.monday(today)), figure = n => F.amount(n, main.unit, main.group).split(' ')[0];
    const M = Y.months.map((x, k) => ({ ...x, weeks: [], year: new Date(Y.from.getFullYear(), Y.from.getMonth() + k, 1).getFullYear() }));
    // a week belongs to the month its Monday is in; the one the year opens in the middle of, to the first
    for (let i = model.index(F.monday(Y.from)); i < model.index(Y.to); i += 7) {
      const d = model.date(i), k = Math.max(0, (d.getFullYear() - Y.from.getFullYear()) * 12 + d.getMonth() - Y.from.getMonth());
      const from = Math.max(0, i), to = Math.min(model.days, i + 7);
      let n = 0;
      for (let j = from; j < to; j++) n += main.days[j];
      M[k].weeks.push({ i, n: F.shown(n) ? n : 0, part: (to - from) / 7 });   // less than can be written is none
    }
    for (const x of M) {
      x.gives = x.weeks.filter(w => w.n);
      x.each = x.gives.reduce((sum, w) => sum + w.n, 0) / (x.gives.reduce((sum, w) => sum + w.part, 0) || 1);   // the forecast's first and last week can be a few days of one
    }
    const most = Math.max(...M.map(x => x.each));
    if (!(most > 0)) return null;
    // a phone has no months over the row: there it runs from the first month that gives to the last, each with its name
    const shown = phone ? M.slice(M.findIndex(x => x.each), M.findLastIndex(x => x.each) + 1) : M, across = Math.min(shown.length, shown.length > 7 ? 6 : 7);
    const T = tones(m), unit = F.amount(2, main.unit, main.group).split(' ').slice(1).join(' '), fit = (whole, short) => [h('span', whole), h('span', short)];   // the second where a tile is too narrow for the first
    const tile = (x, k) => {
      const place = phone ? { '--np-cr-at': ((k % across) + 0.5) / across } : { left: `${x.x.toFixed(2)}%`, width: `calc(${x.w.toFixed(2)}% - 4px)`, '--np-cr-at': (x.x + x.w / 2) / 100 }, name = phone ? h('small', x.name) : null;
      if (!x.each) return h('div', { 'aria-hidden': 'true', style: place }, h('i'), name);
      const some = x.gives.length < x.weeks.length, when = w => (w.i === now ? 'This week' : day(model.date(w.i)));
      return h('div', { style: place }, h('button', { type: 'button', dataset: { key: `week|${m.id}|${x.year}|${x.name}`, ...(x.weeks.some(w => w.i === now) ? { now: '1' } : {}) }, style: { '--np-cr-full': `${(x.each / most * 100).toFixed(0)}%` },
        'aria-label': `${x.name}${x.year === m.year ? '' : ` ${x.year}`}: ${F.amount(x.each, main.unit, main.group)} a week on average. ${x.weeks.map(w => `${when(w)}, ${w.n ? figure(w.n) : 'none'}`).join('; ')}` },
        h('b', x.each < 1000 ? figure(x.each) : fit(figure(x.each), `${Math.floor(x.each / 100) / 10}k`)), some ? h('small', fit(plural(x.gives.length, 'week'), `${x.gives.length} wk`)) : null),
      h('div.np-cr-of', { 'aria-hidden': 'true' }, x.weeks.map(w => h('span', h('b', w.n ? figure(w.n) : 'None'), h('small', when(w))))), name);
    };
    return [h('div.np-cr-place', h('b', 'Each week'), h('small', `Average${unit ? ` ${unit}` : ''}`)),
      h('div.np-cr-weeks', { role: 'group', 'aria-label': `What ${full(m)} gives each week, on average by month`, style: { '--np-cr-pale': T[0], '--np-cr-deep': T[1], '--np-cr-across': phone ? across : null } }, shown.map(tile))];
  }
  function yearOf(m) {
    const dates = datesOf(m), Y = yearOver(m, dates), figured = !m.hc.micro && !m.cover, phone = PHONE.matches, yields = m.places.filter(p => p.cell);
    const each = !yields.length ? '' : yields.every(p => p.sellable) ? 'Sellable' : m.hc.basis === 'ft' ? 'A foot gives' : 'Each gives';
    const side = (name, control, unit) => h('label.np-cr-side', phone ? h('span', name) : null, field(control, unit), sourceLabel(control, true));
    const places = m.places.map(p => {
      const e = p.earns, worth = e ? `${e.value >= 1000 ? money(e.value) : `$${num(e.value, e.value < 10 ? 2 : 0)}`} ${e.per.replace('bed foot', 'foot')}` : null;
      const from = e ? e.planned ? `What the plantings ${IN[p.env]} come to in ${m.year}, on average, from the Forecast` : 'From its yield, price and spacing: it is not planted there' : null;
      return [h(`div.np-cr-place${ui.from && ui.from.env === p.env ? '.here' : ''}`, { dataset: { place: p.env } }, h('b', SHORT[p.env]), h('small', { title: from }, p.n ? worth || plural(p.n, 'planting') : 'Not planted')),
        strip(m, p, dates.get(p.env) || {}, Y),
        figured ? [side(`Turnover${m.places.length > 1 ? `, ${SHORT[p.env].toLowerCase()}` : ''}`, turnoverBox(m, p), daysWord(p.turnover)), side(`${each}${m.hc.weekly ? ' each week' : ''}${m.places.length > 1 ? `, ${SHORT[p.env].toLowerCase()}` : ''}`, yieldBox(m, p, 'strip'), p.sellable ? '%' : unitWord(m.hc.unit.value, p.cell.value))] : null];
    });
    return h(`section.np-cr-year${figured ? '' : '.plain'}`, { style: { '--np-cr-bands': Y.bands } },
      h('div.np-cr-back', { 'aria-hidden': 'true' }, Y.now == null ? null : h('i', { style: { left: `${Y.now.toFixed(2)}%` } })),
      phone ? null : [h('span'), monthNames(Y, Y.months.length > 13), figured ? [h('span.np-cr-title', 'Turnover'), h('span.np-cr-title', m.hc.weekly ? `${each}, a week` : each)] : null], places, weekly(m, Y));
  }

  /** Under the strips: seed to first pick, what the days are counted from, and the option to add another place. */
  function foot(m) {
    const sums = m.places.filter(p => p.nursery).map(p => [p.env, p.nursery + p.days]);
    const same = new Set(sums.map(s => s[1])).size === 1;
    return h('div.np-cr-under',
      sums.length ? h('p', 'Seed to first pick: ', same ? h('b', `${sums[0][1]} days`) : sums.map(([env, n], i) => [i ? ', ' : '', h('b', i ? `${n}` : `${n} days`), ` ${IN[env]}`])) : null,
      counted(m), addPlace(m));
  }
  /** A line for a place the crop is not planted in yet, so that its figures there can be set first. Nothing is written by asking. */
  function addPlace(m) {
    if (!m.more.length) return null;
    const add = env => {
      ui.asked.set(m.id, [...(ui.asked.get(m.id) || []), env]);
      for (const app of [Plan, wait.draft && wait.draft.app]) if (app) cache.delete(app.state.engine);
      ui.focus = `strip|${m.id}|${env}|growing`;
      schedule();
    };
    return h('span.np-cr-add',
      h('select.np-cr-f', { 'aria-label': `Another place for ${full(m)}`, title: 'Set figures for a place it is not planted in yet', dataset: { key: `place|${m.id}`, hook: 'cd-place' }, onchange: e => { if (e.target.value) add(e.target.value); } },
        h('option', { value: '' }, 'Add a place'), m.more.map(env => h('option', { value: env }, PLACE[env]))));
  }

  /** "Days counted from": never changed by typing days, only here, and the answer says what moved. */
  function counted(m) {
    const eng = App.state.engine;
    if (m.hc.micro || eng.startFixed(m.c)) return null;
    const rule = eng.startRule(m.id);
    const kept = m.places.find(p => p.timing && p.timing.off && p.timing.mine);
    return h('div.np-cr-counted', { dataset: { hook: 'cd-counted' } }, h('label', 'Counted from ',
      pick({ key: `from|${m.id}`, value: rule.set ? rule.from : '', mine: rule.set, label: 'Days counted from', tip: 'What a typed figure is kept as. The strip always shows days in the bed.', options: [['', 'transplanting, not set'], ...Object.entries(FROM)], save: v => App.setStart(m.id, { from: v || null }, words(m, null, v ? `days counted from ${FROM[v]}` : 'where its days count from is not set')) })),
    rule.from === 'direct' ? h('label', ', less ', box({ key: `less|${m.id}`, value: rule.less, mine: rule.lessSet ? rule.less : null, whole: true, max: 120, label: 'Days less as a transplant', save: n => App.setStart(m.id, { less: n }, words(m, null, `${n == null ? eng.START_LESS : n} days less as a transplant`)) }), ' as a transplant') : null,
    kept ? `: ${kept.bed} in the bed is ${kept.timing.mine}` : '');
  }

  function issue(m, i) {
    const acts = [];
    let say = App.nurseryWord(i.say);
    const gap = i.kind === 'nursery' ? offerOf(m, 'nursery') : null;
    if (gap) say = [App.nurseryWord(`No nursery days, so no sowing date. Scout has ${gap.value}: `), fromWords(gap.words, gap.url)];
    const op = (bold, text, run, hook) => acts.push(h('button.np-key', { type: 'button', dataset: { hook: hook || 'cd-mend' }, onclick: run }, bold ? h('b', bold) : null, text));
    if (i.kind === 'end') {
      const p = m.places.find(x => x.env === i.env);
      for (const [date, name] of endDays(m.year, i.env).slice(0, 2)) op(day(date), name, () => hold(`strip|${m.id}|${p.env}|end`, E.d2s(date).slice(5)), 'cd-end-day');
      op('', 'Another day', () => { const el = document.querySelector(`#cdSheet [data-key="strip|${CSS.escape(m.id)}|${i.env}|end"]`); if (el) el.focus(); });
    } else if (i.kind === 'from') op('', `Count from ${FROM[i.hint.from]}`, () => hold(`starts|${m.id}`, startChange(m.id, i.hint), change => App.setStarts([change], words(m, null, `days counted from ${FROM[change.from]}`)), () => FROM[App.state.engine.startRule(m.id).from]), 'cd-guide');
    else if (i.kind === 'product' && i.t) {
      const [asks, answers] = root.LRFThings.question(m, i);
      say = `${say} ${asks}`.trim();
      for (const [bold, text, run] of answers) op(bold, text, run);
    } else if (i.kind === 'raise') op('', `Use ${i.days} days`, () => hold(`nursery|${m.id}`, i.days, days => setRecord(m, { gh: days / 7, startDays: days }, `${App.nurseryWord('nursery')} ${days} days`), () => String(Math.round((crops().get(m.id).c.gh || 0) * 7))));
    return h(`p${QUIET.has(i.kind) ? '.quiet' : ''}`, { dataset: { issue: i.kind } }, h('span', say), acts.length ? h('span.np-cr-opts', acts) : null);
  }

  // ── nursery ──
  const how = m => line('Started', m.how === 'live' ? fixed('Live trays') : pick({ key: `how|${m.id}`, value: m.how, mine: ['method', 'prop', 'plantingMaterial'].some(k => (D.ownRec(App.state.plan, m.id) || {})[k] != null), label: 'Started as', options: Object.entries(HOW).filter(([k]) => k !== 'live'),
    save: to => recordStep(m, words(m, null, `started as ${HOW[to].toLowerCase()}`), D.howOps(App.state.engine, m.c, to)) }));
  function recordBox(m, name, key, o = {}) {
    const f = D.cropFig(App.state.engine, m.c, key, o.farm), k = o.times || 1, unit = o.unit || '';
    const reset = f.fallback == null ? 'Clear setting' : `Use ${fig(f.fallback * k)}${unit === '%' ? '%' : unit ? ` ${unit}` : ''}`;
    const field = box({ key: `rec|${m.id}|${key}`, base: f.fallback != null ? 'Library' : null, reset, value: f.value == null ? null : f.value * k, mine: f.mine, label: `${name}${unit ? `, ${unit}` : ''}`, ph: o.ph || 'not set', ...o, save: n => setRecord(m, { [key]: n == null ? null : n / k, ...(o.with ? o.with(n) : {}) }, `${name.toLowerCase()} ${n == null ? 'back to the default' : `${fromTo(f.value == null ? null : fig(f.value * k), fig(n))}${unit ? (unit === '%' ? '%' : ` ${unit}`) : ''}`}`) });
    return o.table ? field : line(o.said || name, field, f.value == null ? '' : unit);
  }
  function germination(m, table = false) {
    const label = table ? `${full(m)}, germination in percent` : 'Germination, %';
    return recordBox(m, 'Germination', 'germ', { farm: farmFig().germ, unit: '%', min: 0.1, max: 100, label, table });
  }
  function hardeningRow(m, mine, farmDays) {
    // Leave the inherited value empty so typing the same number can still pin it to this crop.
    const field = box({
      key: `harden|${m.id}`, cls: '.np-cr-harden', value: mine, mine, ph: String(farmDays), max: 21, digits: true,
      source: mine == null ? 'Farm default' : 'Crop setting', label: 'Hardening off, days',
      reset: `Use ${plural(farmDays, 'day')}`,
      save: n => setRecord(m, { hardenDays: n },
        n == null ? `hardening off follows the farm default (${plural(farmDays, 'day')})` : n ? `harden off for ${plural(n, 'day')}` : 'skip hardening off')
    });
    field.defaultValue = field.value;
    field.dataset.hint = mine == null ? `Farm default · ${plural(farmDays, 'day')}. Enter 0 to skip.` : 'Enter 0 to skip or clear to use the farm default.';
    field.setAttribute('aria-description', field.dataset.hint);
    const note = mine == null ? 'Farm default' : mine === 0 ? 'Skipped' : '';
    const label = note && !ui.sources ? ['Hardening off', h('small.np-cr-origin', note)] : 'Hardening off';
    return line(label, field, daysWord(mine ?? farmDays));
  }
  /** Days a picking stays fit to sell: Inventory offers what is getting old by it. */
  function freshRow(m) {
    const K = root.LRFKeeping, mine = K.own(m.c), from = K.daysOf(App.state.engine, m.id, { suggestion: true });
    const field = box({ key: `fresh|${m.id}`, value: mine, mine, ph: String(from), whole: true, min: 1, max: K.MOST, label: 'Fresh after picking, days',
      tip: 'Days a picking stays fit to sell.', reset: `Use ${plural(from, 'day')}`,
      save: n => setRecord(m, { freshDays: n }, n == null ? `fresh for the suggested ${plural(from, 'day')}` : `fresh for ${plural(n, 'day')} after picking`) });
    return line(mine == null && !ui.sources ? ['Fresh for', h('small.np-cr-origin', 'Suggested')] : 'Fresh for', field, daysWord(mine ?? from));
  }
  /** The plug tray a crop is sown in, by its cells: of the farm's trays, or the one it has. */
  function trayPick(m) {
    const trays = root.LRFSowing.list(App.state.plan.nursery || {}).filter(x => x.active !== false && !x.sheet && x.cells > 1 && !x.invalid).map(x => x.cells), cells = +m.c.tray || 72;
    return pick({ key: `tray|${m.id}`, value: cells, base: recordBase(m, 'tray'), mine: recordMine(m, 'tray') != null, label: 'Plug tray, cells', options: [...new Set([...trays, cells])].sort((a, b) => a - b).map(n => [n, n]), save: v => setRecord(m, { tray: +v }, `plug tray ${cells} to ${v} cells`) });
  }
  function nursery(m) {
    const eng = App.state.engine, plan = App.state.plan, c = m.c, farm = farmFig();
    if (m.hc.micro) return trayGroup(m);
    if (['plant', 'bulb', 'clove', 'piece'].includes(m.how)) {
      return group('Trays and seed', [how(m), m.how === 'plant' ? recordBox(m, 'Spare plants', 'spare', { farm: farm.spareSet ? farm.spare : 0, unit: '%', max: 100 }) : null], App.nurseryWord('Nothing is sown in the nursery.'));
    }
    if (m.how === 'ds') {
      const ft = D.cropFig(eng, c, 'seedsFt').value;
      return group('Trays and seed', [how(m), recordBox(m, 'Seeds per foot of row', 'seedsFt', { max: 1000, ph: 'one a plant', said: 'Seeds a foot' }), germination(m)], ft ? ['100 ft of bed takes ', h('b', num(100 * D.perFoot(eng, c, m.main.env) * (+c.inRow > 0 ? +c.inRow : 12) / 12 * ft)), ' seeds.'] : 'One seed a plant.');
    }
    const soil = m.places.find(p => p.env !== 'tower'), tower = m.places.find(p => p.env === 'tower'), spc = D.cropFig(eng, c, 'spc'), potted = c.prop === 'potup' || c.prop === 'pot', harden = eng.hardenDays(c);
    const g = D.cropFig(eng, c, 'germ', farm.germ).value, spare = D.cropFig(eng, c, 'spare', farm.spare).value;
    const R = [how(m)];
    if (soil && c.prop !== 'pot') R.push(line('Plug tray', trayPick(m), 'cells'));
    if (tower) R.push(line('Rockwool sheet', fixed(String(root.LRFSowing.ROCKWOOL_SHEET.cells))));
    R.push(recordBox(m, 'Seeds per cell', 'spc', { min: 0.1, max: 50, said: 'Seeds a cell' }));
    if (spc.value > 1) R.push(line('Extra cells', pick({ key: `station|${m.id}`, value: c.station === true ? 'none' : 'germ', mine: c.station === true, label: 'Extra cells', tip: 'A cell of several seeds can be counted as one sure station, with no cells over for germination.', options: [['germ', 'For germination'], ['none', 'None']], save: v => setRecord(m, { station: v === 'none' ? true : null }, v === 'none' ? 'no extra cells for germination' : 'extra cells for germination') })));
    R.push(germination(m), recordBox(m, 'Spare plants', 'spare', { farm: farm.spare, unit: '%', max: 100 }));
    if (soil) {
      const after = Math.round((+c.potUpWk > 0 ? +c.potUpWk : 2) * 7), up = c.prop === 'potup', upAt = n => setRecord(m, { prop: 'potup', potUpWk: n / 7 }, `potted up at ${n} days`);
      if (c.prop !== 'pot') R.push(line('Potted up', pick({ key: `potup|${m.id}`, value: up ? 'yes' : 'no', mine: up, label: 'Potted up', options: [['no', 'No'], ['yes', 'Yes']], save: v => (v === 'yes' ? upAt(after) : setRecord(m, { prop: null }, 'not potted up')) })));
      if (up) R.push(line('Potted up at', box({ key: `upat|${m.id}`, value: after, mine: recordMine(m, 'potUpWk') != null ? after : null, whole: true, min: 1, max: 365, label: 'Days from seeding to potting up', save: n => (n == null ? setRecord(m, { potUpWk: null }, 'potted up at the default days') : upAt(n)) }), daysWord(after)));
      if (potted) {
        const size = +c.potSize > 0 ? +c.potSize : 4.5, carrier = c.carrierSize || 0;
        R.push(line('Pot', pick({ key: `pot|${m.id}`, value: size, mine: recordMine(m, 'potSize') != null, label: 'Pot size', options: [...new Set([4, 4.5, 5.5, size])].sort((a, b) => a - b).map(n => [n, `${n} in`]), save: v => setRecord(m, { potSize: +v }, `into ${v} in pots`) })),
          line('Pots per carrier', pick({ key: `carrier|${m.id}`, value: carrier, mine: !!carrier, label: 'Pots per carrier', options: [[0, `The farm’s ${eng.carrierSize(null) || N.heldPockets((plan.lrfNext || {}).supplies) || N.ASSUMED_POCKETS}`], [10, 10], [15, 15]], save: v => { const ops = D.cropOps(eng, c, { carrierSize: +v || null }); return recordStep(m, words(m, null, +v ? `${v} pots a carrier` : 'pots a carrier as the farm’s'), ops && ops.concat(+v ? D.carrierOps(plan, null) || [] : [])); } })));
      }
      if (soil.nursery) {
        const outside = c.raisedOutside === true, benchKey = `bench|${m.id}`;
        known(benchKey, on => on !== outside && setRecord(m, { raisedOutside: on || null }, on ? 'raised outdoors from sowing' : 'raised under cover'), outside ? 'on' : 'off');
        R.push(h('label.np-cr-l', h('span', App.feature('nursery') ? 'Outdoor bench' : 'Raised outdoors'), h('input', {
          type: 'checkbox', class: waits(benchKey) ? 'on' : null, checked: outside, dataset: { key: benchKey }, onchange: e => hold(benchKey, e.target.checked)
        })));
        if (outside) R.push(line('Hardening off', fixed('Not needed')));
        else {
          const mine = eng.hardenOverride(c), farmDays = eng.hardenDays();
          const rule = eng.coolRules().find(x => x.cropId === m.id), heat = rule && rule.after != null ? +rule.after : Math.max(0, soil.nursery - harden);
          // how long a tray stays on a heated bench moves no day: it only says where it stands in the Nursery
          if (App.feature('nursery')) R.push(line('Under heat', box({ key: `heat|${m.id}`, value: heat, base: 'Calculated', reset: 'Use default', mine: rule ? heat : null, whole: true, max: 60, label: 'Days under heat', tip: 'Days on the heated benches before the trays move to the unheated ones.', save: n => { const before = plan.nursery || null, after = n == null ? N.removeCool(before, m.id) : N.setCool(before, m.id, { after: n }); return recordStep(m, words(m, null, n == null ? 'under heat until hardening off' : `under heat ${fromTo(heat, n)} days, then the unheated benches`), [{ kind: 'nursery', before, after }]); } }), daysWord(heat)));
          R.push(hardeningRow(m, mine, farmDays));
        }
      }
    }
    const need = c.station === true && spc.value > 1 ? 100 * (1 + spare / 100) : 100 * (1 + spare / 100) / (g / 100);
    return group('Trays and seed', R, ['For 100 plants, sow ', h('b', num(Math.ceil(need - 1e-9))), ' cells']);
  }
  /** A live tray: how one is sown. Its days and its price are the tray plan's. */
  function trayGroup(m) {
    const eng = App.state.engine, live = eng.liveSow(m.c), own = D.ownRec(App.state.plan, m.id), rec = (own && own.liveSow) || {};
    const set = (change, text, grams) => {
      const after = { ...own, liveSow: { ...rec, how: live.how, ...change } };
      for (const key of Object.keys(after.liveSow)) if (after.liveSow[key] == null) delete after.liveSow[key];
      if (grams !== undefined) after.seedG = grams;
      return recordStep(m, words(m, null, text), [{ kind: 'crop', before: own, after }]);
    };
    const figure = (name, key, value, o, save) => line(name, own ? box({ key: `live|${m.id}|${key}`, value: +value > 0 ? +value : null, mine: +value > 0 ? +value : null, ph: 'to set', label: name, ...o, save }) : fixed('–'), o.unit || '');
    return group('Tray', [line('Price', priceBox(m, 'sheet'), 'tray'), line('Tray', fixed('open 10 × 20')),
      line('Sown in', own ? pick({ key: `live|${m.id}|how`, value: live.how, mine: !!rec.how, label: 'Sown in', options: [['open', 'An open tray'], ['cells', 'Cells']], save: v => set({ how: v }, `sown in ${v === 'open' ? 'an open tray' : 'cells'}`) }) : fixed(live.how === 'open' ? 'an open tray' : 'cells')),
      live.how === 'cells' ? [figure('Cells per tray', 'cells', rec.cells, { whole: true, min: 1, max: 1000 }, n => set({ cells: n }, `cells a tray ${n == null ? 'emptied' : num(n)}`)), figure('Seeds per cell', 'perCell', rec.perCell, { min: 0.1, max: 1000 }, n => set({ perCell: n }, `seeds a cell ${n == null ? 'emptied' : fig(n)}`))]
        : figure('Seed per tray', 'grams', m.c.seedG, { unit: 'g', max: 2000 }, n => set({}, `seed a tray ${n == null ? 'emptied' : `${fig(n)} g`}`, n))],
    App.feature('nursery') ? ['Days and prices are set on the ', h('button.np-cr-link', { type: 'button', onclick: toTrays }, 'Nursery’s tray plan'), '.'] : 'Days and prices are set on the tray plan.');
  }

  // ── bed ──
  const dripBox = m => box({ key: `rec|${m.id}|tapeLines`, value: +m.c.tapeLines > 0 ? +m.c.tapeLines : null, mine: recordMine(m, 'tapeLines'), reset: 'Clear setting', whole: true, min: 1, max: root.LRFWaterFeed.MOST_LINES, ph: 'not set', label: 'Drip lines per bed', save: n => setDrip(m, n) });
  function bed(m) {
    if (m.hc.micro) return null;
    const eng = App.state.engine, c = m.c, own = D.ownRec(App.state.plan, m.id) || {}, soil = m.places.some(p => p.env !== 'tower'), base = !!(D.libCrop(eng, m.id) || {}).frostTender;
    const seasons = pick({ key: `season|${m.id}`, value: eng.fieldSeasonFor(c), mine: !!own.fieldSeason, label: 'Season', tip: 'When the field opens to it: the farm’s cool-season or warm-season day.', options: Object.entries(SEASON), save: v => setSeason(m, v) });
    const season = line(named(m, 'season', 'Season'), penned(m, 'season', seasons) || seasons), drips = dripBox(m);
    const frost = line('Frost', pick({ key: `frost|${m.id}`, value: c.frostTender ? 1 : 0, mine: own.frostTender != null && !!D.libCrop(eng, m.id), label: 'Frost', tip: 'A tender crop’s harvest ends at the first frost in open ground.', options: [[1, 'Tender'], [0, 'Hardy']],
      save: v => { const tender = v === '1', ops = D.cropOps(eng, c, { frostTender: D.libCrop(eng, m.id) && tender === base ? null : tender }); return ops ? App.revise(words(m, null, tender ? 'frost-tender' : 'hardy to frost'), ops) : false; } }));
    if (!soil) return group('Tower', [line('Plants a site', fixed('1')), season, frost]);
    const ownRows = +c.rowsPerBed > 0 ? +c.rowsPerBed : null;
    return group('Bed', [
      ...[['inRow', 'Between plants'], ['rowSp', 'Between rows']].map(([field, name]) => { const el = spaceBox(m, field, 'sheet'); return line(named(m, field, name), doubted(m, field, el) || el, 'in'); }),
      line('Rows in a bed', box({ key: `rec|${m.id}|rowsPerBed`, value: ownRows, mine: ownRows, base: 'Bed width', reset: 'Use bed width', whole: true, min: 1, max: 1000, ph: 'by width', label: 'Rows per bed', save: n => setSpacing(m, { rowsPerBed: n }, n == null ? 'rows per bed by its width' : `rows per bed ${fromTo(ownRows, n)}`) })),
      line(named(m, 'drip', 'Drip lines'), penned(m, 'drip', drips) || drips, +m.c.tapeLines > root.LRFWaterFeed.MOST_LINES ? `${root.LRFWaterFeed.MOST_LINES} at most, say how many` : ''),
      season, frost], [h('b', fig(D.perFoot(eng, c, m.places.find(p => p.env !== 'tower').env))), ' plants a foot of bed']);
  }

  // ── harvest and sale ──
  const otherWayCache = new WeakMap();
  /** Each place's yield said the other way, a total for a week's picking or a week's for a total: what the switch would make of it. */
  function otherWay(m) {
    const eng = App.state.engine;
    const places = m.places.filter(p => p.cell && p.cell.value != null && !p.sellable);
    if (!places.length) return [];
    let byCrop = otherWayCache.get(eng);
    if (!byCrop) {
      byCrop = new Map();
      otherWayCache.set(eng, byCrop);
    }
    const key = `${m.id}|${places.map(p => p.env).join(',')}`;
    if (byCrop.has(key)) return byCrop.get(key);
    const ops = App.sellOps(m.id, patternOf(m.hc.weekly ? 'spread' : 'weekly'));
    if (!ops) {
      byCrop.set(key, []);
      return [];
    }
    const after = ops.length === 1 && ops[0].kind === 'assume'
      ? E.create({ ...App.state.plan, assumptions: ops[0].after, plantings: [] }, eng.lib)
      : App.engineAfter(ops);
    const { cells } = after.harvestFor(m.id);
    const res = places.map(p => ({ p, n: cells[p.env].value }));
    byCrop.set(key, res);
    return res;
  }
  function harvest(m) {
    if (m.hc.micro || m.cover) return null;
    const { hc } = m, season = m.main.season, R = [m.lines.length ? null : line('Price', priceBox(m, 'sheet'), unitBox(m, 'sheet'))];
    R.push(line('Picked', pick({ key: `picked|${m.id}`, value: hc.pattern.value, mine: hc.pattern.mine != null, label: 'Picked', tip: 'Gradually: the yield is a week’s picking. On demand: a total, spread evenly. Clear: a total, all of it the day it is ready.', options: Object.entries(PATTERN), save: v => setPattern(m, v) })));
    if (hc.pattern.value !== 'once') R.push(line('Harvest period', pick({ key: `span|${m.id}`, value: season ? 'season' : 'days', mine: hc.days.mine != null, label: 'Harvest period', options: [['season', 'The season'], ['days', 'Set days']], save: v => setSpan(m, v) })));
    if (hc.young) ['Yield, planting year', 'Yield, second year'].forEach((name, i) => { const y = hc.young[i]; R.push(line(name, box({ key: `young|${m.id}|${i}`, value: y.value, mine: y.mine, max: 100, ph: 'all of it', tip: y.source ? `Published: ${y.source}` : null, label: `${name}, percent of a full yield`, save: n => App.setSell(m.id, { young: hc.young.map((x, j) => (j === i ? n : x.mine)) }, words(m, null, `${name.toLowerCase()} ${n == null ? 'back to the default' : `${fig(n)}%`}`), { still: true }) }), y.value == null ? '' : '%')); });
    R.push(line('Keeps', box({ key: `keep|${m.id}`, value: hc.keep.value || null, mine: hc.keep.mine || null, max: 104, ph: 'none', label: 'Storage, weeks', save: n => App.setSell(m.id, { keep: n }, words(m, null, n ? `keeps ${fig(n)} week${n === 1 ? '' : 's'}` : 'does not keep'), { still: true }) }), hc.keep.value ? weeksWord(hc.keep.value) : ''));
    R.push(freshRow(m));
    if (hc.house.farm) R.push(line('Personal use', box({ key: `home|${m.id}`, value: 100 - hc.house.sold, mine: hc.share.mine, max: 100, label: 'Personal use, percent', save: n => App.setSell(m.id, { share: n == null ? null : 100 - n }, words(m, null, n == null ? 'personal use back to the default' : `personal use ${fig(100 - hc.house.sold)} to ${fig(n)}%`), { still: true }) }), '%'));
    const unit = hc.unit.value, per = hc.basis === 'ft' ? 'per ft' : 'per plant', rates = hc.pattern.value === 'once' ? [] : otherWay(m);
    const about = !rates.length ? null : ['About ', rates.map(({ p, n }, i) => [i ? ', ' : '', h('b', `${fig(n)}${i ? '' : ` ${unitWord(unit, n)}`}`.trim()), i ? '' : ` ${per} ${hc.weekly ? 'in all' : 'each week'}`, rates.length > 1 ? ` ${IN[p.env]}` : '']), '.'];
    const sold = root.LRFThings.sold(m);
    return h('div', group('Harvest and sale', R, sold ? [about, about ? ' ' : '', `${sold} to sell in ${m.year}.`] : about), root.LRFThings.parts(m, kit));
  }

  // ── varieties ──
  const toVarieties = () => { if (PHONE.matches && !ui.parts.has('varieties')) { ui.parts.add('varieties'); render(); } const el = document.querySelector('#cdSheet .np-cr-vs'); if (!el) return; el.scrollIntoView({ block: 'nearest', behavior: STILL.matches ? 'auto' : 'smooth' }); const f = el.querySelector('input.np-cr-f'); if (f) f.focus({ preventScroll: true }); };
  function setVarietyDays(m, v, envs, was, n) {
    const eng = App.state.engine, label = `${m.c.name}: ${D.varietyName(v, m.c)} ${n == null ? 'back to its default days' : `growing ${fromTo(was, n)} days`}`;
    return App.setAssumption('varieties', v.id, envs, n == null ? 0 : D.daysToKeep(eng, 'varieties', v.id, envs[0], n), label);
  }
  function variety(m, v, cols) {
    const eng = App.state.engine;
    const used = m.used.get(v.id);
    const places = D.varietyPlaces(eng, m, v, App.shows(eng));
    const has = new Set(places);
    const name = D.varietyName(v, m.c);
    const opened = ui.open.has(v.id) || !!made;
    const rule = eng.sellVRule(v.id);
    const cells = cols.map(env => {
      if (!has.has(env)) {
        return h('span.np-cr-na', { 'aria-label': `not in ${PLACE[env].toLowerCase()}` }, '–');
      }
      const t = eng.timingFor(m.id, v.id, env);
      return box({
        key: `variety|${v.id}|${env}`,
        value: t.bed,
        mine: t.mine,
        source: t.mine != null ? 'Variety setting' : timingBase(m, t, env) || 'Variety',
        reset: 'Use default',
        whole: true,
        min: 1,
        max: 730,
        cls: '.d',
        tip: cols.length > 1 ? PLACE[env] : null,
        label: `${name}, growing days${cols.length > 1 ? ` ${IN[env]}` : ''}`,
        save: n => setVarietyDays(m, v, [env], t.bed, n)
      });
    });
    const own = rule.unit || rule.price != null ? `, ${rule.price != null ? price(rule.price) : ''} ${rule.unit ? aUnit(rule.unit) : ''}`.replace(/\s+$/, '') : '';
    return h(`div.np-cr-v${used ? '' : '.off'}${opened ? '.open' : ''}`, { dataset: { variety: v.id } },
      h('span.np-tile', root.LRFThumbs.el({ varietyId: v.id, color: eng.cropColor(m.c), label: name, size: 24 })),
      h('button.np-cr-vn', { type: 'button', 'aria-expanded': String(opened), title: `${v.name}. Its own unit, price, yield and ${App.nurseryWord('nursery figures')}.`, dataset: { key: `open|${v.id}` }, onclick: () => { if (opened) ui.open.delete(v.id); else ui.open.add(v.id); schedule(); } }, h('b', name), h('small', used ? `${plural(used.n, 'planting')}${own}` : `Not planted${own}`)),
      h('span.np-cr-vd', cells.map(x => annotated(field(x)))), opened ? varietyMore(m, v, places) : null);
  }
  /** A variety's own figures, opened in place: each empty one follows the crop. */
  function varietyMore(m, v, places) {
    const eng = App.state.engine, hv = eng.harvestFor(m.id, v.id), name = D.varietyName(v, m.c), label = text => `${m.c.name}: ${name} ${text}`, R = [], farm = farmFig(), nd = D.varietyDays(v);
    // one box where its yield is the same figure in every place, else one to a place; a share of what is planted only if the variety itself is sold so
    const Y = places.filter(env => hv.cells[env]).map(env => ({ envs: [env], cell: hv.cells[env], k: D.sellable(hv, env) ? 100 : 1 }));
    const alike = Y.length > 1 && !places.some(env => m.asked.includes(env)) && Y.every(y => y.cell.value === Y[0].cell.value && y.cell.mine === Y[0].cell.mine && y.k === Y[0].k), yields = alike ? [{ ...Y[0], envs: places }] : Y;
    const yieldLine = ({ envs, cell, k }) => {
      const where = Y.length > 1 && !alike ? envs[0] : null, unit = k === 100 ? '%' : hv.unit.value === 'each' ? '' : hv.unit.value;
      return line(where ? `Yield, ${SHORT[where].toLowerCase()}` : 'Yield', box({ key: `v|${v.id}|yield${where ? `|${where}` : ''}`, value: cell.value == null ? null : cell.value * k, mine: cell.mine, max: k === 100 ? 100 : null, label: `${name}, yield${where ? ` ${IN[where]}` : ''}`,
        save: n => App.setYield('varieties', v.id, envs, n == null ? null : n / k, label(`yield${where ? ` ${IN[where]}` : ''} ${n == null ? 'as the crop’s' : `${fig(n)}${k === 100 ? '%' : unit && ` ${unitWord(unit, n)}`}`}`)) }), unit);
    };
    const rec = (title, key, value, fallback, o) => line(title, box({ key: `v|${v.id}|${key}`, value: value != null ? value : fallback, reset: 'Use crop setting', mine: value, label: `${name}, ${title.toLowerCase()}`, ...o, save: n => recordStep(m, label(`${title.toLowerCase()} ${n == null ? 'as the crop’s' : `${fig(n)}${{ d: ' days', day: ' day', days: ' days', '%': '%' }[o.unit] || ''}`}`), D.varietyOps(v, key, n)) }), o.unit || '');
    if (!m.cover) {
      R.push(line('Sold by', pick({ key: `v|${v.id}|unit`, value: hv.unit.value, mine: hv.unit.mine != null, label: `${name}, sold by`, options: [...new Set([...UNITS, hv.unit.fallback, hv.unit.value])].map(u => [u, u]), save: u => App.setSellV(v.id, { unit: u === hv.unit.fallback ? null : u }, label(u === hv.unit.fallback ? 'sold as the crop is' : `sold ${u === 'each' ? 'each' : `by the ${u}`}`)) })),
        line('Price', box({ key: `v|${v.id}|price`, value: hv.price.value, reset: 'Use crop price', mine: hv.price.mine, money: true, label: `${name}, price`, save: n => App.setSellV(v.id, { price: n }, label(n == null ? 'price as the crop’s' : `price ${price(n)}`)) })),
        yields.map(yieldLine));
    }
    if (D.raised(m.c) && !m.places.every(p => p.env === 'tower')) {
      const soilNursery = m.places.find(p => p.env !== 'tower').nursery;
      const nDays = nd.one != null ? nd.one : soilNursery;
      R.push(nd.split ? line(App.nurseryWord('Nursery'), fixed(`${nd.field == null ? 'crop’s' : nd.field} field${App.shows(eng).greenhouses ? `, ${nd.greenhouse == null ? 'crop’s' : nd.greenhouse} covered` : ''}`)) : rec(App.nurseryWord('Nursery'), 'days', nd.one, soilNursery, { whole: true, max: 366, unit: daysWord(nDays) }));
    }
    if (D.raised(m.c)) R.push(rec('Seeds per cell', 'spc', +v.spc > 0 ? +v.spc : null, +m.c.spc > 0 ? +m.c.spc : 1, { min: 0.1, max: 50 }));
    if (['tp', 'pot', 'ds'].includes(m.how)) R.push(rec('Germination', 'germ', +v.germ > 0 ? +v.germ : null, D.cropFig(eng, m.c, 'germ', farm.germ).value, { min: 0.1, max: 100, unit: '%' }));
    const basis = eng.STARTS.includes(v.catalogMaturityBasis) ? `Its days are kept as counted from ${FROM[v.catalogMaturityBasis]}. ` : '';
    return h('div.np-cr-vm', R, h('p', basis, h('button.np-cr-link', { type: 'button', dataset: { hook: 'cd-to-seeds' }, onclick: () => { root.LRFSeeds.showFound({ varietyId: v.id }); goView('seeds'); } }, 'Open in Seeds')));
  }
  function varieties(m) {
    if (m.hc.micro) return null;
    const eng = App.state.engine;
    const shows = App.shows(eng);
    const found = foundVariety(m);
    const all = eng.varietiesOf(m.id).slice().sort((a, b) => (b === found) - (a === found) || (m.used.get(b.id) || { n: 0 }).n - (m.used.get(a.id) || { n: 0 }).n);
    const most = 6;
    const L = ui.every || made || all.length <= most + 1 ? all : all.slice(0, most);
    const rest = all.length - L.length;
    const baseCols = m.places.map(p => p.env).filter(env => env !== 'tray');
    const extraCols = new Set();
    for (const v of all) {
      for (const env of D.varietyPlaces(eng, m, v, shows)) {
        if (!baseCols.includes(env)) extraCols.add(env);
      }
    }
    const cols = extraCols.size ? eng.ENVS.filter(env => baseCols.includes(env) || extraCols.has(env)) : baseCols;
    const varying = m.places.filter(p => p.varies);
    const byPlace = new Map(varying.map(p => [p.env, p]));
    const unnamed = varying.length ? h('div.np-cr-v.def',
      h('span', all.length ? 'No variety named' : 'The crop’s own days'),
      h('span.np-cr-vd', cols.map(env => {
        const p = byPlace.get(env);
        return p ? annotated(field(growingBox(m, p, 'none'))) : h('span.np-cr-na', { 'aria-label': `not in ${PLACE[env].toLowerCase()}` }, '–');
      }))) : null;
    const colHead = (cls = '') => h(`div.np-cr-vh-c${cls}`, h('span.np-cr-vd', cols.map(env => h('span', SHORT[env]))));
    const rows = [unnamed, ...L.map(v => variety(m, v, cols))].filter(Boolean);
    const subhead = cols.length > 1 ? h('div.np-cr-vh', { 'aria-hidden': 'true' }, colHead(), rows.length > 1 ? colHead('.np-cr-vh-2') : null) : null;
    const attrs = { dataset: { places: String(cols.length) }, style: { '--cols': String(cols.length) } };
    if (!all.length) {
      return h('section.np-cr-g.np-cr-vs', attrs, h('h3', 'Varieties', varying.length ? h('small', 'growing days') : null), varying.length ? subhead : null, unnamed, addKinds(m));
    }
    return h('section.np-cr-g.np-cr-vs', attrs, h('h3', 'Varieties', h('small', 'growing days')), subhead, h('div.np-cr-vl', rows), rest ? h('button.np-key.np-cr-more', { type: 'button', 'data-look': 'quiet', dataset: { key: 'more' }, onclick: () => { ui.every = true; schedule(); } }, `${num(rest)} more, growing days`) : null, addKinds(m));
  }
  /** The varieties are named on a page of their own (js/kindspage.js). */
  const addKinds = m => key('Add Varieties', () => leave(() => root.LRFKindsPage.open(m.id)), { icon: 'plus' }, { key: 'kinds', hook: 'cd-kinds' });
  function seasonGroup(m) {
    if (!m.hc.micro) return null;
    const n = m.units.reduce((t, u) => t + u.total, 0);
    return group(`${m.year} season`, m.n ? [line('Plantings', fixed(num(m.n))), line('Trays to sell', fixed(num(n))), line('First sown', fixed(day(m.from))), line('Last ready', fixed(day(m.to)))] : [line('Plantings', fixed('none'))]);
  }
  // ───────────────────────── every crop ─────────────────────────
  function farmSheet() {
    const all = crops(), eng = all.eng, plan = all.plan, farm = farmFig(), s = plan.settings, L = all.list.filter(m => !m.hc.micro && !m.cover);
    const own = { harden: m => m.c.raisedOutside ? 'outside' : eng.hardenOverride(m.c), germ: m => D.cropFig(eng, m.c, 'germ').mine, spare: m => D.cropFig(eng, m.c, 'spare').mine, turnover: m => m.hc.turnover.mine, end: m => (m.hc.until || {}).heated, carrier: m => m.c.carrierSize };
    const who = (key, word) => {
      const C = own[key] ? L.filter(m => own[key](m) != null && own[key](m) !== '') : [];
      return C.length ? [C.slice(0, 3).map(m => h('button.np-cr-link', { type: 'button', onclick: () => open(m.id) }, `${full(m)}, ${word(own[key](m))}`)), C.length > 3 ? h('span', `and ${C.length - 3} more`) : null] : null;
    };
    const settings = (change, label) => recordStep(null, label, D.settingsOps(plan, change));
    const R = [
      ['Germination', 'Seeds that come up', box({ key: 'farm|germ', value: farm.germ, reset: 'Use 85%', mine: s.germ > 0 ? s.germ : null, min: 1, max: 100, label: 'Germination, percent', save: n => settings({ germ: n }, `Every crop: germination ${fromTo(farm.germ, n == null ? 85 : fig(n))}%`) }), '%', who('germ', v => `${fig(v)}%`)],
      ['Spare plants', 'Sown beyond what is planted', box({ key: 'farm|spare', value: farm.spare, reset: 'Use 10%', mine: farm.spareSet ? farm.spare : null, max: 100, label: 'Spare plants, percent', save: n => settings({ buffer: n }, `Every crop: spare plants ${fromTo(farm.spare, n == null ? 10 : fig(n))}%`) }), '%', who('spare', v => `${fig(v)}%`)],
      ['Hardening off', 'Days before planting out unless a crop has its own setting', box({ key: 'farm|harden', value: eng.hardenDays(), reset: 'Use 7 days', mine: plan.nursery && plan.nursery.harden != null ? plan.nursery.harden : null, whole: true, max: 21, label: 'Hardening off, days', save: n => { const before = plan.nursery || null, after = N.setOptions(before, { harden: n == null ? 7 : n }); return recordStep(null, `Farm default for hardening off changed from ${eng.hardenDays()} to ${plural(n ?? 7, 'day')}`, [{ kind: 'nursery', before, after }]); } }), 'days', who('harden', v => v === 'outside' ? 'Outdoor' : v ? plural(v, 'day') : 'Skip')],
      ['Pots per carrier', 'Potted-up plants to a carrying tray', pick({ key: 'farm|carrier', value: eng.carrierSize(null) || '', mine: !!eng.carrierSize(null), label: 'Pots per carrier', options: [...(eng.carrierSize(null) ? [] : [['', `${N.heldPockets((plan.lrfNext || {}).supplies) || N.ASSUMED_POCKETS}, not set`]]), ...N.POCKETS.map(n => [n, n])], save: v => recordStep(null, `Every crop: ${v} pots a carrier`, D.carrierOps(plan, +v)) }), '', who('carrier', v => v)],
      ['Turnover', 'A bed between one crop and the next', box({ key: 'farm|turnover', value: farm.turnover, reset: 'Use 7 days', mine: s.turnover != null ? farm.turnover : null, whole: true, max: 400, label: 'Turnover, days', save: n => { const to = n == null ? 7 : n, ops = D.settingsOps(plan, { turnover: n }); return ops ? App.revise(`Every crop: turnover ${fromTo(farm.turnover, to)} days`, ops, { still: true, more: `beds are free ${plural(Math.abs(to - farm.turnover), 'day')} ${to > farm.turnover ? 'later' : 'sooner'}` }) : false; } }), 'days', who('turnover', v => `${v} days`)],
      ...(App.shows(eng).env('heated') ? [['Last picking, heated greenhouse', 'For crops picked all season: tomatoes, peppers', farmEndBox(), '', who('end', md => day(E.monthDayDate(all.year, md)))]] : []),
      ['Weekly overplanting', 'Added to new weekly-amount successions only', box({ key: 'farm|over', value: App.weeklyOverplanting() || 0, mine: App.weeklyOverplanting(), max: 1000, label: 'Weekly overplanting, percent', save: n => App.setWeeklyOverplanting(n) }), '%', null],
      ['Personal use', 'Part of some crops is kept and not sold', pick({ key: 'farm|house', value: s.houseKeeps === false ? 'no' : 'yes', mine: s.houseKeeps === false, label: 'Personal use', options: [['yes', 'By crop'], ['no', 'None']], save: v => App.setHouseFarm(v === 'yes') }), '', null]
    ];
    const any = R.some(r => r[4]);
    return [PHONE.matches ? null : h('header.np-cr-head', h('div.np-cr-tt', h('h2', 'Every crop’s defaults'), h('p', 'A crop follows them until it has a figure of its own.')), sourceButton(), away()),
      h('div.np-cr-in', h(`section.np-cr-farm${any ? '' : '.bare'}`, h('div.np-cr-fr.np-cr-fh', { 'aria-hidden': 'true' }, h('span', 'Default'), any ? h('span', 'Crops with their own') : null),
        R.map(([name, what, control, unit, crop]) => h('div.np-cr-fr', h('label', h('span', h('b', name), h('small', what), sourceLabel(control)), field(control, unit)), any ? h('div.np-cr-fw', crop) : null))),
      grows()), ...feet()];
  }
  /** What kind of place each garden is: it decides which of a crop's figures its plantings take. */
  function grows() {
    const eng = App.state.engine, plan = App.state.plan, shows = App.shows(eng), R = [];
    for (const g of [...plan.gardens].sort((a, b) => String(a.name).localeCompare(String(b.name)))) {
      const spaces = plan.beds.filter(b => b.gardenId === g.id && b.active !== false && shows.bed(b) && (App.feature('nursery') || !eng.isRack(b)));
      if (!spaces.length || g.active === false) continue;
      const towers = spaces.every(b => eng.isTower(b)), env = eng.envOf(spaces[0]);
      R.push(line([g.name, h('small', plural(spaces.length, 'space'))], towers || !env ? fixed(towers ? 'Towers' : 'Live trays') : pick({ key: `garden|${g.id}`, value: g.type, label: `${g.name}, kind of place`, options: [['field', 'Field'], ['tunnel', 'Unheated tunnel'], ['greenhouse', 'Heated greenhouse']].filter(([type]) => type === 'field' || type === g.type || shows.greenhouses), save: v => App.setGardenType(g.id, v) })));
    }
    return R.length ? h('section.np-cr-g.np-cr-grows', h('h3', 'Where things grow'), h('div.np-cr-vl', R), h('p', 'A planting takes its crop’s figures for the kind of place its garden is.')) : null;
  }
  // ───────────────────────── the day picking ends: a short menu, or a day typed ─────────────────────────
  let menu = null;
  let menuQuiet = false;
  let chosenBox = null;
  function endDays(year, env) {
    const frost = App.farmDates().dates.frostFirst, days = [[D.thanksgiving(year), 'Thanksgiving']];
    if (frost) days[env === 'field' ? 'unshift' : 'push']([E.monthDayDate(year, frost), 'First frost']);
    return days.concat([[new Date(year, 11, 31), 'Year’s end']]);
  }
  function comboBox(key, shownText, own, label, options, title, take, cls = '', base = 'Not set') {
    const source = origin({ key, base }, own);
    known(key, md => take(md), shownText);
    const el = h(`input.np-cr-f.dt${cls}${waits(key) ? '.on' : ''}`, { type: 'text', autocomplete: 'off', value: shownText, placeholder: 'not set', role: 'combobox', 'aria-expanded': 'false', 'aria-controls': 'cdEnds', 'aria-label': label, 'aria-description': source, dataset: { key, source } });
    const openMenu = () => showMenu(el, title, options(), choose);
    const choose = md => {
      chosenBox = el;
      el.value = shownText;
      hideMenu();
      hold(key, md);
    };
    el.addEventListener('focus', () => {
      if (menuQuiet || chosenBox === el) {
        chosenBox = null;
        return;
      }
      openMenu();
    });
    el.addEventListener('click', () => {
      chosenBox = null;
      if (!menu) openMenu();
    });
    el.addEventListener('keydown', e => {
      if (!menu && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
        e.preventDefault();
        e.stopPropagation();
        chosenBox = null;
        openMenu();
      }
    });
    el.addEventListener('blur', hideMenu);
    el.addEventListener('change', () => {
      const raw = el.value.trim();
      if (raw === shownText) return;
      el.value = shownText;
      if (raw === '') {
        if (own) hold(key, null);
        return;
      }
      const md = D.dayTyped(raw, crops().year);
      if (!md) {
        say(`Type a day, such as Oct 15 or 10/15 · “${raw}” was not taken`);
        return;
      }
      hold(key, md);
    });
    return el;
  }
  function endBox(m, p, at) {
    const e = p.end;
    if (p.once) return box({ key: `${at}|${m.id}|${p.env}|held`, source: 'Season', value: null, ph: `to ${day(e.date)}`, whole: true, min: 1, max: 400, cls: '.dt', tip: 'Cleared in one cut, and the bed is held to the season’s end. Type its harvest days to free it sooner.', label: `${full(m)}, harvest days, held to ${day(e.date)}`, save: n => setHarvest(m, p, n) });
    const options = () => {
      const L = endDays(m.year, p.env).map(([date, name]) => ({ md: E.d2s(date).slice(5), date, name })), back = e.fallback ? { md: null, date: e.fallback, name: { farm: 'The farm’s day', frost: 'First frost', cover: 'Frost, under cover', close: 'The garden closes', record: 'The crop’s own day', year: 'Year’s end' }[e.fallbackBy] } : null;
      // a day already in force is taken by following it, not by writing it down, so the crop still moves with the farm's
      const rest = L.filter(o => !back || +o.date !== +back.date);
      return (back ? [back, ...rest] : rest).map(o => ({ ...o, on: e.mine ? o.md === e.mine : o.md === null && e.by !== 'year' }));
    };
    return comboBox(`${at}|${m.id}|${p.env}|end`, `to ${day(e.date)}`, !!e.mine, `${full(m)}, last picking ${IN[p.env]}`, options, `Picked ${IN[p.env]} until`, md => setEnd(m, p, md), p.end.by === 'year' && p.env !== 'field' ? '.bad' : '', e.by === 'farm' ? 'Farm' : 'Season');
  }
  function farmEndBox() {
    const year = crops().year, md = App.lastPicking('heated');
    const options = () => endDays(year, 'heated').map(([date, name]) => ({ md: E.d2s(date).slice(5), date, name, on: E.d2s(date).slice(5) === md })).concat(md ? [{ md: null, date: null, name: 'No day for the farm', on: false }] : []);
    return comboBox('farm|end', md ? day(E.monthDayDate(year, md)) : '', !!md, 'Last picking, heated greenhouse', options, 'Every heated crop is picked until', setFarmEnd);
  }
  function showMenu(el, title, options, choose) {
    hideMenu();
    const items = options.map((o, i) => h('button', { type: 'button', role: 'option', id: `cdEnd${i}`, tabIndex: -1, 'aria-selected': String(!!o.on), dataset: { md: o.md || '' }, onclick: () => choose(o.md) }, h('b', o.date ? day(o.date) : '–'), h('span', o.name)));
    const box0 = h('div.np.np-cr-menu', { id: 'cdEnds', role: 'listbox', 'aria-label': title, onpointerdown: e => e.preventDefault() }, h('p', title), items, h('p', 'Or type a day'));
    document.body.append(box0);
    if ('showPopover' in box0) { box0.setAttribute('popover', 'manual'); box0.showPopover(); }
    const onKey = e => {
      const i = items.findIndex(b => b.classList.contains('at'));
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        const next = items[Math.min(items.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1)))];
        for (const b of items) b.classList.toggle('at', b === next);
        next.scrollIntoView({ block: 'nearest' });
        el.setAttribute('aria-activedescendant', next.id);
      } else if (e.key === 'Enter' && i >= 0) {
        e.preventDefault();
        e.stopPropagation();
        choose(options[i].md);
      } else if (e.key.length === 1) for (const b of items) b.classList.remove('at');
    };
    el.addEventListener('keydown', onKey);
    el.setAttribute('aria-expanded', 'true');
    menu = { el, box: box0, off: () => el.removeEventListener('keydown', onKey) };
    placeMenu();
    el.select();
  }
  function placeMenu(e) {
    if (!menu) return;
    if (e && e.target === menu.box) return;
    if (!menu.el.isConnected) {
      hideMenu();
      return;
    }
    const anchor = menu.el.closest('.np-cr-sg') || menu.el;
    const r = anchor.getBoundingClientRect();
    if ((!r.width && !r.height) || r.bottom < 0 || r.top > root.innerHeight) {
      hideMenu();
      return;
    }
    const scroller = menu.el.closest('.np-cr-in, .np-cr-scroll');
    if (scroller) {
      const cr = scroller.getBoundingClientRect();
      if (r.bottom <= cr.top || r.top >= cr.bottom || r.right <= cr.left || r.left >= cr.right) {
        hideMenu();
        return;
      }
    }
    menu.box.style.maxHeight = '';
    const w = menu.box.offsetWidth;
    const hgt = menu.box.scrollHeight;
    const below = root.innerHeight - r.bottom - 12;
    const above = r.top - 12;
    const putBelow = hgt <= below || below >= above;
    const avail = Math.max(64, Math.min(root.innerHeight - 16, Math.floor(putBelow ? below : above)));
    menu.box.style.maxHeight = `${avail}px`;
    const boxH = Math.min(hgt, avail);
    const left = Math.max(8, Math.min(root.innerWidth - w - 8, anchor !== menu.el ? r.left : r.right - w));
    const top = putBelow ? Math.min(root.innerHeight - boxH - 8, Math.max(8, r.bottom + 4)) : Math.max(8, r.top - boxH - 4);
    menu.box.style.left = `${left}px`;
    menu.box.style.top = `${top}px`;
  }
  function hideMenu() {
    if (!menu) return;
    menu.off();
    menu.box.remove();
    menu.el.setAttribute('aria-expanded', 'false');
    menu.el.removeAttribute('aria-activedescendant');
    menu = null;
  }
  // ───────────────────────── drawing the crop ─────────────────────────
  const away = () => P.key('', close, { icon: 'close', label: 'Close this crop' });
  /** What the grower can say of the price: that it holds for the year. Once it does, the way to the next one that waits. */
  function confirmPriceKey(m) {
    if (m.cover) return null;
    const many = m.lines.length, said = traysPriced(m) ? trayPrice(m) : price(m.hc.price.value), next = crops().open.find(x => x.id !== m.id);
    if (m.toConfirm) {
      const el = key(many ? 'Confirm the prices' : `Confirm ${said}`, () => act(() => confirmPrice(m, true)), {}, { hook: 'cd-confirm', key: 'confirm' });
      el.setAttribute('aria-label', `Confirm ${said} ${m.hc.micro ? 'per tray' : aUnit(m.hc.unit.value)} for ${m.year}`);
      return el;
    }
    return m.confirmed ? [h('span.np-cr-sure', tick(m), 'Confirmed'), next ? key('Next to confirm', () => open(next.id), {}, { hook: 'cd-next', key: 'confirm' }) : null] : null;
  }
  function renameKey(m) {
    const el = key('', () => rename(m), { look: 'quiet', label: `Rename ${m.c.name}` }, { hook: 'cd-rename' });
    el.title = 'Its name and family';
    el.append(UI.s('svg', { class: 'np-icon', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, UI.s('path', { d: 'M4 20l1-4L16.5 4.5l3 3L8 19ZM14 7l3 3' })));
    return el;
  }
  /** Grown only in a part of the farm that is now left out: what was picked of it still counts, and no planting of it is on a page. */
  const leftOut = m => !m.n && m.units.some(u => u.total > 0);
  /** What it brings, what it gives and how often it is planted: each opens the page that says how. */
  function sums(m) {
    if (!m.n && !leftOut(m)) return h('p.np-cr-sums', h('span', `Not in the ${m.year} plan`));
    const main = m.units.filter(u => u.total > 0).sort((a, b) => b.worth - a.worth || b.total - a.total)[0];
    const to = (view, tip, big, small) => h('button', { type: 'button', title: tip, onclick: () => goView(view) }, h('b', big), h('small', small));
    return h('div.np-cr-sums', m.cover ? null : to('harvest', 'Open the Forecast', money(m.worth), 'projected'), main ? to('harvest', 'Open the Forecast', F.amount(main.total, main.unit, main.group), 'this season') : null,
      m.n ? to('timeline', `${day(m.from)} to ${day(m.to)}: open the Timeline`, num(m.n), m.n === 1 ? 'planting' : 'plantings') : h('div', { dataset: { hook: 'cd-left-out' } }, h('b', 'Left out'), h('small', 'the part it grew in')));
  }
  /** Another page of the planner: on a phone its own page there, and one a phone has no page for opens in the full planner, as Find does. */
  const goView = view => leave(() => {
    if (onPhone() && ['harvest', 'timeline', 'seeds'].includes(view)) { root.LRFSowView.openPage(view); return; }
    if (onPhone()) root.LRFSowView.leavePhone();
    App.setView(view);
  });
  /** `m` is the crop with what waits in it; `saved` is the crop as the plan has it, for what it comes to until Save. */
  function cropSheet(m, saved = m) {
    const from = ui.from && ui.from.cropId === m.id ? ui.from : null, phone = PHONE.matches, own = m.issues.filter(i => !i.t), ask = L => (L.length ? h('div.np-cr-issues', L.map(i => issue(m, i))) : null), bedded = m.places.some(p => p.env !== 'tower');
    const kept = G.taken(App.state.engine, m.c, 'nursery');
    const back = from ? key(from.label, goBack, { icon: 'left' }, { hook: 'cd-back-card' }) : null;
    return [phone ? back : h('header.np-cr-head', photo(m, 48), h('div.np-cr-tt', h('h2', shownName(m)), renameKey(m)), back, sums(saved), h('div.np-cr-keys', confirmPriceKey(m), sourceButton(), away())),
      h('div.np-cr-in', phone ? h('div.np-cr-phone-sums', sums(saved), confirmPriceKey(m)) : null, yearOf(m), ask(own.filter(i => !QUIET.has(i.kind))),
        root.LRFThings.table(m, { ...kit, firstPrice: m.lines.length ? priceBox(m, 'sold') : null, firstUnit: m.lines.length ? unitBox(m, 'sold') : null }),
        h('div.np-cr-cols', fold('bed', bedded ? 'Bed' : 'Tower', bed(m), says.bed), fold('nursery', m.hc.micro ? 'Tray' : 'Trays and seed', nursery(m), says.nursery), fold('harvest', 'Harvest and sale', harvest(m), says.harvest), seasonGroup(m), fold('varieties', 'Varieties', varieties(m), () => varietiesSaid(m))), ask(own.filter(i => QUIET.has(i.kind))), kept ? h('p.np-cr-quiet', `${App.nurseryWord('Nursery days')} from Scout: ${kept.from}`) : null, foot(m),
        phone ? h('p.np-cr-quiet', key('Name and family', () => rename(m), { look: 'quiet' }, { hook: 'cd-rename' })) : null), ...feet(scoutLine(m))];
  }
  function varietiesSaid(m) {
    const n = App.state.engine.varietiesOf(m.id).length, used = m.used.size;
    return !n ? 'None yet' : `${used ? `${num(used)} planted` : 'None planted'}${n > used ? `, ${num(n - used)} more` : ''}`;
  }

  // ───────────────────────── drawing the page ─────────────────────────
  function drawSheet(host) {
    if (ui.cur === 'farm') return UI.add(host, drafted(farmSheet));
    const saved = crops().get(ui.cur);
    UI.add(host, drafted(() => cropSheet(crops().get(ui.cur), saved)));
    // a figure that no line names carries its source beside it
    if (ui.sources) for (const el of host.querySelectorAll('.np-cr-sl [data-source], .np-cr-counted [data-source]')) (el.closest('.np-cr-box') || el).after(sourceLabel(el, true));
    return null;
  }
  function drawCrops(list, sheet, asks) {
    list.hidden = PHONE.matches && sheetShown();
    if (!list.hidden) (ui.table ? drawFigure : drawList)(list);
    sheet.hidden = !sheetShown();
    if (!sheet.hidden) drawSheet(sheet);
    asks.hidden = !WIDEST.matches || ui.table || !crops().list.length;
    if (!asks.hidden) drawAsk(asks);
    if (sheet.hidden && !ui.table && wait.items.size) UI.add(list, waitFoot());   // prices typed beside a list with no crop open
  }
  function render() {
    ui.frame = 0;
    if (App.state.view !== 'assume' || !App.state.ready) { ui.dirty = true; return; }
    if (ui.held) { ui.dirty = true; return; }   // a press is under way: the page is drawn when it is over, so that it lands
    const friends = friendsNow();
    if (drawn.ok && drawn.friends !== friends) cache.delete(App.state.engine);
    ui.dirty = false;
    const host = $('cdWrap'), list = $('cdList'), sheet = $('cdSheet'), asks = $('cdAsk');
    if (ui.cur && ui.cur !== 'farm' && !App.state.engine.crop(ui.cur)) ui.cur = null;
    host.toggleAttribute('data-waits', wait.items.size > 0);
    // where there is room for both, the first crop of the list stands open beside it until it is closed
    if (WIDE.matches && !ui.table && !ui.next && !ui.cur && !ui.shut) { const first = shown()[0]; if (first) ui.cur = first.id; }
    const was = document.activeElement, id = ui.focus || (host.contains(was) && was.dataset ? was.dataset.key : null), inSheet = !!was && !!was.closest && !!was.closest('#cdSheet'), caret = was && was.id === 'cdFind' ? was.selectionStart : null, picked = !!ui.focus;
    const wasOpen = !!menu && menu.el === was, same = drawn.ok && drawn.cur === ui.cur, form = drawn.table === ui.table && drawn.next === ui.next && drawn.figure === ui.figure;
    const scrolled = (el, sel, kept) => { const x = viewShown && el.querySelector(sel); return x ? x.scrollTop : kept; };
    const listAt = form ? scrolled(list, '.np-cr-scroll', ui.listScroll) : 0, sheetAt = same ? scrolled(sheet, '.np-cr-in', ui.sheetScroll) : 0;
    const lineAt = () => { const el = ui.cur && list.querySelector(`.np-cr-r[data-crop="${CSS.escape(ui.cur)}"]`), box = el && el.closest('.np-cr-scroll'); return el ? el.getBoundingClientRect().top - box.getBoundingClientRect().top : null; };
    const pressedAt = viewShown && !same && !ui.table && form ? lineAt() : null, arrives = sheet.hidden;
    hideMenu();
    hideHint();
    chosenBox = null;
    for (const el of [$('cdHead'), list, sheet, asks]) clear(el);
    Object.assign(host.dataset, { open: sheetShown() ? '1' : '', table: ui.table ? '1' : '', phone: PHONE.matches ? '1' : '' });
    for (const [name, on] of [['data-empty', !crops().list.length], ['data-open', sheetShown()], ['data-table', ui.table], ['data-phone', PHONE.matches]]) host.toggleAttribute(name, on);
    host.toggleAttribute('data-sources', ui.sources);
    const next = $('cdNext');
    clear(next);
    next.hidden = !ui.next;
    if (ui.next) for (const el of [list, sheet, asks]) el.hidden = true;
    drawHead($('cdHead'));
    if (ui.next) root.LRFNextYearPage.draw(next, PHONE.matches);
    else drawCrops(list, sheet, asks);
    if (!sheet.hidden && arrives && viewShown && !STILL.matches) sheet.animate([{ opacity: 0, translate: '24px 0' }, { opacity: 1, translate: '0 0' }], MOVE);
    // on a phone, a figure to go to in a group that is shut opens the group
    if (ui.focus && PHONE.matches) { const shut = [...host.querySelectorAll('.np-cr-part[hidden]')].find(el => [...el.querySelectorAll('[data-key]')].some(x => x.dataset.key === ui.focus)); if (shut) { ui.parts.add(shut.previousElementSibling.dataset.part); shut.hidden = false; shut.previousElementSibling.setAttribute('aria-expanded', 'true'); } }
    const scroller = list.querySelector('.np-cr-scroll'), inner = sheet.querySelector('.np-cr-in');
    if (scroller) {
      scroller.scrollTop = listAt;
      const now = pressedAt == null ? null : lineAt();
      if (now != null) scroller.scrollTop += now - pressedAt;   // the line pressed stays where it was pressed
      ui.listScroll = scroller.scrollTop;
      scroller.addEventListener('scroll', () => { ui.listScroll = scroller.scrollTop; }, { passive: true });
    }
    if (inner) {
      inner.scrollTop = sheetAt;
      ui.sheetScroll = inner.scrollTop;
      inner.addEventListener('scroll', () => { ui.sheetScroll = inner.scrollTop; }, { passive: true });
    }
    ui.focus = null;
    readPages();
    Object.assign(drawn, { ok: true, cur: ui.cur, table: ui.table, next: ui.next, figure: ui.figure, eng: App.state.engine, friends, thumbs: thumbsRev, size: sizeNow(), date: App.today(), key: stateKey() });
    viewShown = true;
    if (!id) return;
    const all = [...host.querySelectorAll('[data-key]')].filter(el => el.dataset.key === id), el = all.find(x => !!x.closest('#cdSheet') === inSheet) || all[0];
    if (!el) return;
    menuQuiet = !picked && !wasOpen;
    try {
      el.focus({ preventScroll: !picked });
    } finally {
      menuQuiet = false;
    }
    if (caret != null && el.id === 'cdFind') el.setSelectionRange(caret, caret);
    else if (el.matches('input.np-cr-f') && !el.matches('.dt')) el.select();
  }
  const schedule = () => {
    if (App.state.view !== 'assume' || !App.state.ready) { ui.dirty = true; return; }
    if (!ui.frame) ui.frame = root.requestAnimationFrame(render);
  };

  // ───────────────────────── going about ─────────────────────────
  /** Bring the page up: on a phone it is a page of its own, over the bar at the foot. */
  const show = () => {
    root.LRFKindsPage.shut();
    if (App.state.view !== 'assume') root.LRFSowView.openPage('assume');
  };
  /** Open a crop, or 'farm' for the farm's defaults. Nothing in the plan changes. */
  function open(id, options = {}) {
    if (id !== 'farm' && !App.state.engine.crop(id)) return false;
    if ((ui.table || ui.cur !== id) && (wait.items.size || wait.busy)) return leave(() => open(id, options));
    if (ui.cur !== id) { ui.every = false; ui.open.clear(); ui.said = null; }
    if (ui.from && ui.from.cropId !== id) ui.from = null;
    ui.cur = id;
    ui.pinned = null;
    ui.table = ui.next = false;
    ui.menu = false;
    ui.shut = false;
    ui.focus = options.focus || null;
    if (options.from) ui.from = { cropId: id, ...options.from };
    if (id !== 'farm' && !shown().some(m => m.id === id)) {
      if (!baseList().some(m => m.id === id)) {
        ui.show = '';
        ui.query = '';
      }
      if (!shown().some(m => m.id === id)) {
        ui.pinned = id;
      }
    }
    show();
    if (needsRender() || ui.focus) render();
    const at = document.querySelector('#cdList .np-cr-r.on');
    if (at) at.scrollIntoView({ block: 'nearest' });
    if (options.varieties) toVarieties();
    return true;
  }
  function close() {
    if (wait.items.size || wait.busy) { leave(close); return; }
    ui.focus = ui.cur === 'farm' ? 'dots' : `name|${ui.cur}`;
    ui.cur = null;
    ui.shut = true;
    ui.pinned = null;
    ui.from = null;
    ui.said = null;
    schedule();
  }
  function stepCrop(by) {
    const L = shown(), i = L.findIndex(m => m.id === ui.cur), next = L[i + by];
    if (next) open(next.id);
  }
  /** Back to the planting's card the page was opened from: the view it stood on, with the planting still picked. */
  function goBack() {
    if (wait.items.size || wait.busy) { leave(goBack); return; }
    const { view, sel } = ui.from;
    ui.from = null;
    App.setView(view);
    App.select(sel);
  }
  /** The whole list at what wants a look: Loose ends opens it. */
  function check() {
    if (wait.items.size || wait.busy) { leave(check); return; }
    ui.show = 'check';
    ui.query = '';
    ui.pinned = null;
    ui.cur = null;
    ui.table = ui.next = false;
    show();
    if (needsRender()) render();
  }

  /** The list at the prices to confirm, at the one that is asked about: the Forecast's note and Loose ends open it. */
  function ask(id) {
    if (wait.items.size || wait.busy) { leave(() => ask(id)); return; }
    const first = id ? crops().get(id) : crops().open[0];
    ui.show = 'ask';
    ui.query = '';
    ui.table = ui.next = false;
    ui.pinned = null;
    if (first && (id || !PHONE.matches)) open(first.id);
    else {
      ui.cur = null;
      show();
      if (needsRender()) render();
    }
  }

  // ── a crop's name, and a crop added ──
  function rename(m) {
    const c = m.c, name = h('input', { type: 'text', id: 'cdName', value: c.name, maxLength: 160, required: true }), family = h('input', { type: 'text', id: 'cdFamily', value: c.family || '', maxLength: 160 }), said = h('p.dlg-status', { role: 'status' });
    const shut = () => { dialog.close(); dialog.remove(); };
    const go = () => {
      const eng = App.state.engine, to = name.value.trim(), norm = root.LRFSeedLib.norm;
      if (!to) return;
      if (eng.crops().some(x => x.id !== c.id && norm(x.name) === norm(to))) { said.dataset.kind = 'bad'; said.textContent = 'A crop with that name already exists.'; return; }
      const change = { name: to === c.name ? undefined : to, family: family.value.trim() === (c.family || '') ? undefined : family.value.trim() }, ops = D.cropOps(eng, c, change);
      shut();
      if (ops) act(() => App.revise(change.name ? `${c.name} is now called ${to}` : `${c.name}: family ${family.value.trim() || 'cleared'}`, ops, { still: true, more: 'nothing in the plan moves' }));
    };
    const dialog = h('dialog.dialog', { id: 'cdRename', oncancel: e => { e.preventDefault(); shut(); } }, h('form.np-cr-newp', { onsubmit: e => { e.preventDefault(); go(); } }, h('h2', 'Name and family'),
      h('label.field', h('span', 'Crop'), name), h('label.field', h('span', 'Plant family'), family), said, h('div.sheet-foot', h('button.btn', { type: 'button', onclick: shut }, 'Cancel'), h('button.btn.primary', { type: 'submit' }, 'Save'))));
    document.body.append(dialog);
    dialog.showModal();
    name.select();
  }
  /** Add a crop: one the planner knows that is not in the list yet, a common one with its published figures, or a new name. It is in the
   * list, and in no bed. A common crop nobody publishes days for asks for them first: the engine would count it as 30. */
  function adder(text) {
    const eng = App.state.engine, Add = root.LRFCropAdd, mine = new Set(crops().list.map(m => m.id));
    const find = h('input', { type: 'search', id: 'cdAddName', value: text, placeholder: 'Name a crop, or pick one the planner knows', 'aria-label': 'Name of the crop', autocomplete: 'off', oninput: () => fill() }), list = h('div.np-cr-al', { role: 'list' });
    const shut = () => { dialog.close(); dialog.remove(); };
    const put = (pick, name, more) => {
      shut();
      const id = pick.fresh ? pick.fresh.id : pick.id;
      act(() => App.revise(`${name} added to your crops`, Add.steps(App.state.plan, pick), { still: true, more })).then(done => {
        if (!done) return;
        const said = ui.said;
        ui.query = '';
        ui.show = '';
        open(id);
        ui.said = said;
        schedule();
      });
    };
    const fresh = name => put({ fresh: root.LRFSeedLib.newCrop({ name, family: '', method: 'TP', material: 'seed' }, 'c_' + App.uid()) }, name, 'set its figures here; it is not planted yet');
    const take = x => {
      if (x.common && !x.days) askDays(x);
      else put(x, x.name, x.common ? `with published figures; ${toSet(x)}` : 'it is not planted yet');
    };
    // with no weeks of picking the engine counts one day, and frees the bed after it
    const toSet = x => (root.LRFCommonCrops.gaps(x.id).includes('hw') ? 'set its price and its harvest period here, or it counts as picked on one day' : 'set its price here');
    const record = x => (x.common ? root.LRFCommonCrops.record(x.id) : eng.crop(x.id));
    const how = x => `${HOW[D.howOf(record(x))].toLowerCase()}${x.common ? `, ${x.days ? `picked after ${num(x.days)} days` : 'days not known'}` : ''}`;
    function askDays(x) {
      const c = record(x), from = c.plantingMaterial ? 'planting' : c.method === 'TP' ? 'setting out' : 'sowing';
      const box = h('input', { type: 'number', id: 'cdAddDays', min: 1, step: 1, inputmode: 'numeric', required: true, 'aria-describedby': 'cdAddWhy' });
      const go = e => {
        e.preventDefault();
        const days = Add.daysOf(+box.value);
        if (days) put({ ...x, days }, x.name, `with your days; ${toSet(x)}`);
        else box.focus();
      };
      const back = () => {
        ask.replaceWith(pick);
        find.focus();
      };
      const ask = h('form.np-cr-newp', { onsubmit: go }, h('h2', `Add ${x.name}`), h('label.field', h('span', `Days from ${from} to its first picking`), box), h('p', { id: 'cdAddWhy' }, 'No growing guide gives them. The days can be changed later.'),
        h('div.sheet-foot', h('button.btn', { type: 'button', onclick: back }, 'Back'), h('button.btn.primary', { type: 'submit' }, 'Add')));
      pick.replaceWith(ask);
      box.focus();
    }
    const fill = () => {
      const q = find.value.trim(), L = Add.offers(eng, mine, q, UI.cropName), taken = q ? Add.taken(eng, q, UI.cropName) : null;
      UI.add(clear(list), L.map(x => h('button', { type: 'button', role: 'listitem', dataset: { add: x.id }, onclick: () => take(x) }, h('b', x.name), h('small', how(x)))),
        q && !taken ? h('button', { type: 'button', role: 'listitem', dataset: { add: 'new' }, onclick: () => fresh(q) }, h('b', `Add “${q}”`), h('small', 'a new crop')) : null, taken && mine.has(taken.id) ? h('p.np-cr-none', `${UI.cropName(taken.name)}: in your list already.`) : null, !L.length && !q ? h('p.np-cr-none', 'Every crop the planner knows is in your list. Type a new name.') : null);
    };
    const pick = h('div.np-cr-pick', h('h2', 'Add a crop'), find, list, h('div.sheet-foot', h('button.btn', { type: 'button', onclick: shut }, 'Cancel')));
    const dialog = h('dialog.dialog.np-cr-adder', { id: 'cdAdder', oncancel: e => { e.preventDefault(); shut(); } }, pick);
    // Enter takes the crop whose whole name is typed; where the name is only part of one, it goes to the list to choose
    find.addEventListener('keydown', e => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const rows = [...list.querySelectorAll('button')], q = find.value.trim(), taken = q && Add.taken(eng, q, UI.cropName), sure = rows.find(b => (taken ? b.dataset.add === taken.id : rows.length === 1 && b.dataset.add === 'new'));
      if (sure) sure.click();
      else if (rows.length) rows[0].focus();
    });
    document.body.append(dialog);
    dialog.showModal();
    fill();
    find.focus();
  }

  // ───────────────────────── what Loose ends lists for this page ─────────────────────────
  const endAsked = L => L.filter(m => m.issues.some(i => i.kind === 'end' && i.env === 'heated'));
  /** The crops with a planting in the heated houses that this last picking day would end on another day than now. */
  function endMoves(md) {
    const { plan, engine } = App.state, after = E.create({ ...plan, settings: { ...plan.settings, lastPicking: { ...plan.settings.lastPicking, v: 1, heated: md } } }, engine.lib);
    const ends = (eng, p) => +(eng.calc(p) || {}).last;
    return new Set(plan.plantings.filter(p => ends(engine, p) !== ends(after, p) && engine.calc(p)).map(p => p.cropId));
  }
  /** The farm's one last picking day in the heated houses, asked in a window of its own. The crops it moves are
   *  worked out from the day and named, since it also moves one whose own record ends its picking on another day. */
  function askEnd() {
    const year = crops().year, held = h('p', { dataset: { hook: 'loose-end-moves' } });
    const input = h('input', { type: 'date', value: E.d2s(D.thanksgiving(year)), min: `${year}-01-01`, max: `${year}-12-31`, dataset: { hook: 'loose-end-date' } });
    const status = h('p.help', { role: 'status' });
    const says = () => {
      const date = E.s2d(input.value), right = E.validDate(date) && date.getFullYear() === year;
      status.textContent = !right ? `Choose a day in ${year}.` : +date === +D.thanksgiving(year) ? 'Thanksgiving.' : '';
      if (right) {
        const ids = endMoves(input.value.slice(5)), moved = crops().list.filter(m => ids.has(m.id)).map(shownName);
        held.textContent = moved.length ? `Picked until then: ${moved.join(' · ')}` : 'No planting’s last picking moves.';
      }
      return right;
    };
    const close = () => {
      dialog.close();
      dialog.remove();
    };
    const save = async () => {
      if (!says()) {
        input.focus();
        return;
      }
      const md = input.value.slice(5);
      close();
      await setFarmEnd(md);
    };
    input.addEventListener('input', says);
    input.addEventListener('keydown', e => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      save();
    });
    const dialog = h('dialog.dialog.loose-pull-dlg', { dataset: { hook: 'loose-end-dlg' }, oncancel: e => { e.preventDefault(); close(); } },
      h('h2', 'When do you stop picking in the heated houses?'),
      h('label.field', h('span', 'Last picking'), input), status, held,
      h('div.dialog-actions', h('button.btn', { type: 'button', onclick: close }, 'Cancel'), h('button.btn.primary', { type: 'button', dataset: { hook: 'loose-end-save' }, onclick: save }, 'Set the day')));
    says();
    document.body.append(dialog);
    dialog.showModal();
  }
  /**
   * A crop's price as one question that a yes answers, "Kale, $3.00 a bunch?", or null where that is not all there is to say: it sells by
   * another unit or as another product too, or a variety or a planting of it has a price or a unit of its own.
   */
  function onePrice(m) {
    const eng = App.state.engine, value = m.hc.price.value, unit = m.hc.unit.value;
    if (!m.toConfirm || !(value > 0) || m.lines.length || m.units.some(u => u.thing)) return null;
    const own = App.state.plan.plantings.some(p => {
      const v = eng.variety(p.varietyId);
      return p.cropId === m.id && (eng.priceOf(p, m.c, v) !== value || eng.unitOf(m.c, v) !== unit);
    });
    return own ? null : { name: m.hc.micro ? m.name[0] : shownName(m), said: `${price(value)} ${unit === 'each' ? unit : `a ${unit}`}`, value: price(value) };
  }
  /** The question on the prices to confirm: for the crop that brings most, of those a yes answers. Its yes is the tick Crops gives it. */
  function priceQuestion() {
    const { open: L, year } = crops(), waiting = () => wait.items.size > 0 || wait.busy > 0;   // a price typed on Crops and not saved yet is not in the question
    const m = (!waiting() && L.find(onePrice)) || L[0], q = waiting() ? null : onePrice(m), more = { detail: `${plural(L.length, 'price')} to confirm`, crop: m.id, open: () => ask(m.id) };
    if (!q) return { ...more, name: `Is the price of ${shownName(m)} right?`, go: 'Look', run: more.open };
    const run = () => {
      const now = waiting() ? null : onePrice(crops().get(m.id));
      return !!now && now.said === q.said && App.setLooked(m.id, true, '', true);
    };
    const words = `Yes, ${q.value}`, name = `${q.name}, ${q.said}`;
    return { ...more, name: `${name}?`, answer: { words, phone: words, done: { name, detail: `Confirmed for ${year}` }, run } };
  }
  /** The prices to confirm. What is asked is worked out when the card is drawn: a price typed on Crops changes it, and not the plan. */
  function priceRow() {
    const n = crops().open.length;
    return n ? { key: 'prices', kind: 'minute', name: 'Prices to confirm', n, open: () => ask(), get question() { return priceQuestion(); } } : null;
  }
  /** All of it can wait: none is counted on the header's button. */
  function loose() {
    const n = Check.count(), L = crops().list, with_ = kinds => L.filter(m => m.issues.some(i => kinds.includes(i.kind))).length;
    const guide = with_(['from', 'raise']), open0 = with_(['price', 'yield', 'product']), look = with_(['end', 'nursery', 'early', 'held']);
    const row0 = (key, name, count) => ({ key, kind: 'minute', name, n: count, open: check });
    // the first of the crops to look at is asked about by name where one answer settles its whole kind
    const [first] = endAsked(L), question = first && { name: `When do you stop picking ${root.LRFMapSay.cropWord(first.c.name).toLowerCase()}?`, detail: `${num(look)} ${look === 1 ? 'crop' : 'crops'} to check`, crop: first.id, go: 'Set the day', run: askEnd };
    return [
      n.figures || n.guessed ? row0('differ', 'Plantings with figures of their own', n.figures || n.guessed) : null,
      priceRow(),
      look ? { ...row0('look', 'Crop figures that want a look', look), question } : null,
      open0 ? row0('yields', 'Yields not checked, and crops with no price', open0) : null,
      guide ? row0('guide', 'Published guidance not yet used', guide) : null
    ].filter(Boolean);
  }

  // ───────────────────────── the keyboard, and start-up ─────────────────────────
  function onKey(e) {
    const t = e.target, host = $('cdWrap');
    if (App.state.view !== 'assume' || document.querySelector('dialog[open]')) return;
    if (t.matches && t.matches('#cdWrap input.np-cr-f')) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        t.value = t.defaultValue;
        hideMenu();
        t.blur();
      } else if (e.key === 'Enter') {
        // the next figure: down the column in the table, on to the next one on the sheet
        const plate = t.closest('#cdList') ? $('cdList') : $('cdSheet'), tail = t.dataset.key.split('|').pop(), all = [...plate.querySelectorAll('input.np-cr-f')].filter(el => el.offsetParent);
        const L = plate.id === 'cdList' ? all.filter(el => { const k = el.dataset.key.split('|').pop(); return k === tail || (['harvest', 'end'].includes(k) && ['harvest', 'end'].includes(tail)); }) : all, next = L[L.indexOf(t) + (e.shiftKey ? -1 : 1)];
        e.preventDefault();
        ui.focus = next ? next.dataset.key : null;
        t.blur();
        if (next) next.focus();
      }
      return;
    }
    if (t.matches && t.matches('#cdWrap select.np-cr-f') && (e.key === 'ArrowDown' || e.key === 'ArrowUp') && !e.altKey && !e.ctrlKey && !e.metaKey) {
      if (root.CSS && root.CSS.supports && root.CSS.supports('appearance', 'base-select') && !t.matches(':open')) {
        const dir = e.key === 'ArrowDown' ? 1 : -1;
        let idx = t.selectedIndex + dir;
        while (idx >= 0 && idx < t.options.length && t.options[idx].disabled) {
          idx += dir;
        }
        e.preventDefault();
        if (idx >= 0 && idx < t.options.length && idx !== t.selectedIndex) {
          t.selectedIndex = idx;
          t.dispatchEvent(new Event('change', { bubbles: true }));
        }
        return;
      }
    }
    if (e.key === 'Escape' && !ui.menu && wait.items.size && !(t.matches && t.matches('input, select, textarea')) && !document.querySelector('.hint')) {
      e.preventDefault();
      leave(() => { if (sheetShown()) close(); });
      return;
    }
    if (e.key === 'Escape' && ui.menu) { ui.menu = false; ui.focus = 'dots'; schedule(); return; }
    if (!(t === document.body || host.contains(t)) || (t.matches && t.matches('input, select, textarea'))) return;
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && ui.cur && ui.cur !== 'farm' && sheetShown()) {
      e.preventDefault();
      stepCrop(e.key === 'ArrowDown' ? 1 : -1);
    }
  }
  function init() {
    // Crop figures is this page's own table, a page of its own among the pages of Crops
    root.LRFDrawer.own('crops', ({ tabs, view }) => ({
      tabs: tabs.flatMap(t => (t[0] === 'assume' ? [[t[0], t[1], { hook: 'cd-table-close' }], ['one', 'Crop figures', { hook: 'cd-table' }], ['next', 'Next year', { hook: 'cd-next' }]] : [[t[0], t[1], { hook: 'cd-to-seed' }]])),
      view: view !== 'assume' ? view : ui.next ? 'next' : ui.table ? 'one' : view,
      open: id => {
        const at = App.state.view;
        if (id === 'seeds' && at === 'seeds') { root.LRFSeedPage.leaveOrders(); return; }
        goTo(id);
        if (at === 'seeds') App.setView('assume');
      }
    }));
    quietLink = $('asLoose');
    UI.answerHere(answer);
    App.on('plan', () => { if (ui.said && ui.said.step !== top()) ui.said = null; if (!wait.saving) follow(); schedule(); });
    // another page of the planner is another place to go: on a phone, Stay also keeps this one as the page the phone is on
    App.onLeave((go, view) => {
      if (!view || view === 'assume' || App.state.view !== 'assume' || !wait.items.size && !wait.busy) return false;
      leave(go, () => { if (onPhone()) root.LRFSowView.openPage('assume'); });
      return true;
    });
    root.addEventListener('beforeunload', e => { if (wait.items.size || wait.busy) { e.preventDefault(); e.returnValue = ''; } });
    App.on('view', () => {
      if (App.state.view === 'assume') {
        if (needsRender()) render();
        else viewShown = true;
        return;
      }
      viewShown = false;
      ui.menu = false;
      hideMenu();
      hideHint();
      if (ui.said) { ui.said = null; for (const el of $('cdWrap').querySelectorAll('.np-cr-said')) el.remove(); }
    });
    App.on('date', schedule);
    root.LRFThumbs.on(() => { thumbsRev++; schedule(); });
    for (const q of SIZES) q.addEventListener('change', schedule);
    root.addEventListener('resize', () => { placeMenu(); hideHint(); });
    document.addEventListener('scroll', placeMenu, true);
    document.addEventListener('scroll', hideHint, true);
    document.addEventListener('keydown', onKey);
    const host = $('cdWrap');
    host.addEventListener('focusin', e => { if (e.target.matches('input.np-cr-f')) e.target.select(); });
    // a press that also takes a typed figure: the page waits to be drawn until the press has landed
    host.addEventListener('pointerdown', () => { ui.held = true; }, true);
    const let_ = () => { if (!ui.held) return; setTimeout(() => { ui.held = false; if (ui.dirty) schedule(); }, 0); };
    document.addEventListener('pointerup', let_, true);
    document.addEventListener('pointercancel', let_, true);
    // the three dots shut at a press outside them
    document.addEventListener('pointerdown', e => { if (ui.menu && !(e.target.closest && e.target.closest('.np-cr-dots, .hint'))) { ui.menu = false; schedule(); } }, true);
  }

  root.LRFCropView = { init, act, hold, takeBack, leave: (id, go) => (!ui.table && ui.cur === id ? (go(), true) : leave(go)), open, goTo, check, ask, add: adder, loose, crops, focusNext: key => { ui.focus = key; schedule(); }, state: ui };
})(window);

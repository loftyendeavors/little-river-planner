/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — application state, edits, undo and start-up.
 *
 * One plan object, one engine built from it, and a short list of events the
 * views listen to. Every edit goes through commit(), which records how to
 * undo it, rebuilds the engine, queues a save and tells the views.
 */
(function (root) {
  'use strict';
  const E = root.LRFEngine, Lib = root.LRFLibrary, IO = root.LRFPlanIO, UI = root.LRFUI, Rails = root.LRFRails;
  const { h, toast, day, span } = UI;

  const state = {
    plan: null, engine: null, attic: null, extras: null, inventoryBase: null, inventoryAsked: null, inventoryRead: null, inventoryLoad: null, packsBase: {}, keptThumbs: {}, bundled: null, mapImageUrl: '',
    date: new Date(), view: 'map', sel: null, armed: null,
    undo: [], redo: [], ready: false,
    last: null   // the last change taken or refused: { kind: 'saved' | 'refused', label | text, at, step }, read by the panel's "Saved" line
  };
  const listeners = {};
  const on = (event, fn) => { (listeners[event] = listeners[event] || []).push(fn); };
  const emit = (event, detail) => { for (const fn of listeners[event] || []) fn(detail); };
  const uid = () => root.crypto && root.crypto.randomUUID ? root.crypto.randomUUID() : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 11);
  const clone = v => JSON.parse(JSON.stringify(v));

  const shared = {
    store: null,
    thumbsRev: 0,
    planLoads: 0,
    lastTouch: 0,
    quietRefusal: null
  };
  /** Why this window takes no change, in words: the plan is held by, or was changed in, another window of this browser (see js/store.js). '' in the window that holds the plan. */
  const elsewhere = () => ({
    window: 'This window only shows the plan: the planner is open in another window of this browser, and changes are made there.',
    moved: 'This window only shows the plan: it is now being worked on in another window.',
    changed: 'This window takes no more changes: the plan was changed in another window. Reload it to carry on.',
    crew: 'Only the grower can change the plan.'
  }[shared.store && shared.store.readOnly] || '');
  const rebuild = () => { state.engine = E.create(state.plan, Lib); };
  /** What this app keeps beside a plan, apart from the plan's own records. It travels in a plan file's own note (see withOwn). */
  const OWN_KEYS = ['crates', 'trayStart', 'trays', 'groups', 'facts', 'waiting', 'supplies', 'runs', 'buyerDemand', 'harvestEntries', 'pickedTwice', 'sales', 'saleItems', 'saleBuyers', 'saleApart', 'waterFeed', 'houses', 'gapsHidden', 'crew', 'kitchenAnswers'];
  /**
   * A fingerprint of what the plan says: the same for the same plan, whenever and wherever it was opened. The app's own
   * bookkeeping (when the plan was loaded, from which file) is left out, and so is what it noted of each week's forecast and asks: such a note is no
   * change to send or to ask about, and goes along with the next one that is. Sync and snapshots tell "changed" from "the same" by it.
   * `weeks`: with those notes, as a page from before they were left out counts them.
   */
  function contentKey(plan = state.plan, weeks = false) {
    const mine = plan.lrfNext || {}, keep = {};
    for (const key of OWN_KEYS) { const value = key === 'waterFeed' && !weeks ? root.LRFForecastLog.without(mine[key]) : mine[key]; if (value != null) keep[key] = value; }
    const text = JSON.stringify({ ...plan, lrfNext: keep });
    let a = 2166136261, b = 5381;
    for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = (Math.imul(b, 33) ^ c) | 0; }
    return `${(a >>> 0).toString(36)}-${(b >>> 0).toString(36)}-${text.length.toString(36)}`;
  }

  // ───────────────────────────── navigation ─────────────────────────────
  function setDate(d) {
    if (!E.validDate(d)) return;
    const year = planYear(), lo = new Date(year, 0, 1), hi = new Date(year, 11, 31);
    state.date = d < lo ? lo : d > hi ? hi : new Date(d.getFullYear(), d.getMonth(), d.getDate());
    emit('date', { moved: true });   // moved by the grower or a control, not drawn afresh with a plan
  }
  const isSample = () => !!(state.plan && state.plan.lrfNext && state.plan.lrfNext.sample);
  const planYear = () => +(state.plan && state.plan.settings && state.plan.settings.year) || new Date().getFullYear();
  /** The start of a backup file's name: the farm's own name as a file can carry it, where the plan says one of its own. */
  const fileStem = () => { const name = String((state.plan && state.plan.settings && state.plan.settings.farm) || '').trim(), farm = name.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40); return `${farm || (name ? 'farm' : 'little-river')}-plan`; };   // accents are dropped, not their letters; a name with no letter a file can carry is "farm"
  /**
   * A page with something that waits for its Save key asks before the grower goes on. ask(go, view) is given what comes next, and the page it
   * opens where it is one, and says whether it took it over, to do it once it is answered.
   */
  const asking = new Set(), held = (go, view) => [...asking].some(ask => ask(go, view));
  function select(sel) {
    if (sel && held(() => select(sel))) return;
    state.sel = sel; if (sel) document.body.dataset.sel = sel.type; else delete document.body.dataset.sel; emit('sel');
  }
  function setView(view, again = () => setView(view)) {
    if (held(again, view)) return;
    state.view = view;
    document.body.dataset.view = view;
    emit('view');
  }
  const onMap = () => state.view === 'map';
  function arm(payload) {
    if (payload && held(() => arm(payload))) return;
    state.armed = payload;
    document.body.classList.toggle('armed', !!payload);
    emit('armed');
  }

  const bedLabel = (b, eng = state.engine) => { const g = eng.gardenOf(b); return `${g ? g.name : 'Garden'} · ${eng.isTower(b) ? 'Tower ' : ''}${b.bed}`; };
  const cropLabel = (p, eng = state.engine) => { const c = eng.crop(p.cropId), v = eng.variety(p.varietyId); return v && v.name ? `${v.name} ${c ? c.name.toLowerCase() : ''}`.trim() : c ? c.name : 'Crop'; };
  const dollars = UI.dollars;
  const names = list => list.length <= 2 ? list.join(' and ') : `${list[0]} and ${list.length - 1} more`;
  const forecastOf = eng => (root.LRFForecast.kept ? root.LRFForecast.kept(eng) : root.LRFForecast.build(eng));
  const worthOf = eng => forecastOf(eng).rows.reduce((n, r) => n + r.worth, 0);
  const worthSaid = (was, now) => Math.abs(now - was) >= 0.5 ? `projected revenue goes from ${dollars(was)} to ${dollars(now)}` : `projected revenue stays ${dollars(now)}`;
  const FD = root.LRFFarmDates;
  const Thumbs = root.LRFThumbs;
  const SL = root.LRFSeedLib;
  const Trays = root.LRFTrays;
  const todayText = () => E.d2s(new Date());
  let dayTimer = 0, watchingDay = false;
  function turnDay() {
    if (!E.setToday(todayText())) return false;
    if (state.plan) {
      rebuild();
      if (state.ready) emit('plan');
    }
    return true;
  }
  function scheduleDayTurn() {
    if (dayTimer) clearTimeout(dayTimer);
    const now = new Date();
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1) - now;
    dayTimer = setTimeout(() => {
      dayTimer = 0;
      turnDay();
      scheduleDayTurn();
    }, Math.max(1000, Math.min(60000, (Number.isFinite(next) ? next : 60000) + 50)));
  }
  function watchDayTurn() {
    scheduleDayTurn();
    if (watchingDay) return;
    watchingDay = true;
    const check = () => {
      turnDay();
      scheduleDayTurn();
    };
    if (root && typeof root.addEventListener === 'function') {
      root.addEventListener('focus', check);
      root.addEventListener('pageshow', check);
    }
    if (typeof document === 'object' && document && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) check();
      });
    }
  }

  // ─────────────────────────── edits and undo ───────────────────────────
  /**
   * ops: [{ before, after, kind? }] — add, change or remove a planting (or a bed, kind: 'bed').
   * Every edit passes the guard rails first: one that would put two plantings in the same
   * ground at the same time, or run a planting past the end of its bed, does not happen.
   */
  function withOps(plan, ops, direction) {
    const lists = { plantings: plan.plantings.slice() }, next = { ...plan };
    // Undo runs a step backwards, last change first, so that a record taken out goes back where it stood (its place is noted on
    // the step as it is taken out). Put back at the end instead, the plan would read the same and still count as changed.
    for (const op of direction === 'undo' ? ops.slice().reverse() : ops) {
      const from = direction === 'undo' ? op.after : op.before, to = direction === 'undo' ? op.before : op.after;
      if (op.kind === 'assume') { if (to) next.assumptions = to; else delete next.assumptions; continue; }
      if (op.kind === 'settings') { next.settings = to; continue; }
      if (op.kind === 'map') { next.map = to || {}; continue; }   // the photo's scale and the like (mapedit.js)
      if (op.kind === 'inventory') { if (to) next.seedInventory = to; else delete next.seedInventory; continue; }
      if (op.kind === 'trays') { if (to) next.liveTrayPlans = to; else delete next.liveTrayPlans; continue; }
      if (op.kind === 'nursery') { if (to) next.nursery = to; else delete next.nursery; continue; }
      if (op.kind === 'own') { next.lrfNext = { ...(next.lrfNext || {}) }; if (to == null) delete next.lrfNext[op.key]; else next.lrfNext[op.key] = to; continue; }
      const key = { bed: 'beds', garden: 'gardens', variety: 'varieties', crop: 'crops', customer: 'customers' }[op.kind] || 'plantings', list = lists[key] || (lists[key] = (plan[key] || []).slice());
      const index = from ? list.findIndex(x => x.id === from.id) : -1;
      if (to && index >= 0) list[index] = to;
      else if (to) { if (direction === 'undo' && Number.isInteger(op.at) && op.at <= list.length) list.splice(op.at, 0, to); else list.push(to); }
      else if (index >= 0) { if (direction !== 'undo') op.at = index; list.splice(index, 1); }
    }
    return Object.assign(next, lists);
  }
  /** Whether the planner may write a record of its own into the plan open here: not in a window that only shows the plan, or in the sample, a practice copy or a helper's copy. */
  const mayNote = () => state.ready && !isSample() && !state.unreadable && !elsewhere() && !root.LRFApp.crew && !(root.LRFPutAway && root.LRFPutAway.on);
  /**
   * The plan with what the Forecast said each week (js/forecastlog.js): this week's record, made from the plan open here where the week has none
   * yet, and every earlier one, so that no step and no Undo takes a record out; and with what kitchens asked for each week (js/asklog.js), as it
   * is kept here. The very same plan where there is nothing to add.
   */
  function withForecasts(plan) {
    const Log = root.LRFForecastLog, bookOf = p => (p.lrfNext || {}).waterFeed;
    if (!mayNote()) return plan;
    let here = bookOf(state.plan);
    try { here = Log.keep(here, state.engine, new Date()); } catch (_) { /* a forecast that cannot be worked out never stops a change: the week has no record */ }
    const was = bookOf(plan), book = Log.carry(here, was);
    return book === was ? plan : { ...plan, lrfNext: { ...(plan.lrfNext || {}), waterFeed: book } };
  }
  function adopt(plan, engine) {
    if (engine !== state.engine) plan = withForecasts(plan);   // before the week's first change, from the plan as it stood
    shared.lastTouch = Date.now();
    save.startOfDay();   // the plan as it stood before the first change of a day is kept as a snapshot
    state.plan = plan; state.engine = engine || E.create(plan, Lib);
    shared.store.save(state.plan);
    save.folderSoon();
    save.touchSync();
    emit('plan');
  }
  const touched = (ops, engine) => { const ids = new Set(); for (const op of ops) { if (['assume', 'garden', 'variety', 'crop', 'settings', 'map', 'inventory', 'trays', 'nursery', 'own', 'customer'].includes(op.kind)) continue; if (op.kind === 'bed') { for (const p of engine.plantingsIn((op.after || op.before).id)) ids.add(p.id); } else if (op.after) ids.add(op.after.id); } return [...ids]; };
  /** Why the guard rails refuse an edit, in words. */
  function refusalText(no, engine) {
    const bed = engine.bedOf(no.p.bedId), what = cropLabel(no.p, engine), unit = engine.capUnit(bed);
    if (no.kind === 'too-long') return `${what} would run past the end: ${bedLabel(bed, engine)} is ${UI.num(engine.capOf(bed), 1)} ${unit}`;
    if (!no.other) return `${bedLabel(bed, engine)} is resting then`;
    const r = engine.calc(no.other), until = engine.occupancyThrough(no.other, r), starts = engine.occupancyFrom(no.other, r) > engine.occupancyFrom(no.p, no.r);
    return `${what} would overlap ${cropLabel(no.other, engine)} in ${bedLabel(bed, engine)} (${starts ? 'goes in ' + day(r.field) : until === Infinity ? 'stays all season' : 'holds the ground until ' + day(until)})`;
  }
  /**
   * A change made here to a crop, variety, garden or bed is a statement about the farm. It is noted beside the plan,
   * in the same step, so that loading a newer full backup does not quietly take it back (see IO.carry).
   */
  function noted(ops, plan = state.plan) {
    const lists = { crop: 'crops', variety: 'varieties', garden: 'gardens', bed: 'beds' }, own = ops.find(op => op.kind === 'own' && op.key === 'facts');
    const was = own ? own.after : (plan.lrfNext || {}).facts || null;   // a step may write the notes itself: these go on top of its own
    let facts = was;
    for (const op of ops) if (lists[op.kind] && op.after) facts = IO.note(facts, lists[op.kind], op.before, op.after, op.kind === 'crop' && Lib.crops.some(c => c.id === op.after.id));
    return JSON.stringify(facts) === JSON.stringify(was) ? ops : own ? ops.map(op => (op === own ? { ...op, after: facts } : op)) : [...ops, { kind: 'own', key: 'facts', before: was, after: facts }];
  }
  /**
   * Everything that turns an edit down, and the plan as the edit would leave it. Nothing is written and nothing is said:
   * commit takes its step from here, and a page that asks before pressing (a delay's calendar, #759) asks here too, so the
   * two cannot disagree. `options.ask` builds the guard rails' own light engine (dates and ground, no sowing batches).
   * Returns { refused: why, no? } or { ops, plan, engine }.
   */
  function judge(ops, options = {}) {
    // Stock that has not been read is not a plan with no stock: a first write would replace it with an empty list.
    const block = !state.plan.seedInventory && ops.some(op => op.kind === 'inventory' && !op.before) ? work.stockBlock() : '';
    if (block) return { refused: block };
    if (placeMod.movesHarvestedPlanting(ops)) return { refused: 'This planting has a recorded harvest. Take back its harvest entries before changing its planting date or bed, or removing it.' };
    if (elsewhere()) return { refused: elsewhere() };
    // A sowing day set by hand belongs to the date it was set against: when the planting moves, the plan's own day applies again.
    const rawOps = ops;
    const clearSow = ops.some(op => !op.kind && op.before && op.after && op.after.sowOn && !op.after.liveTray && op.before.date !== op.after.date && op.before.sowOn === op.after.sowOn);
    if (clearSow) {
      ops = ops.map(op => {
        if (op.kind || !op.before || !op.after || !op.after.sowOn || op.after.liveTray || op.before.date === op.after.date || op.before.sowOn !== op.after.sowOn) return op;
        const after = { ...op.after };
        delete after.sowOn;
        return { ...op, after };
      });
    }
    ops = settleLines(ops);
    ops = settlePlaces(ops);
    if (!isSample() && !options.noted) ops = noted(ops);   // `noted`: the steps bring their notes, and one put back would be noted again as new
    const prebuilt = options.prebuilt;
    const reuse = Boolean(prebuilt && ops === rawOps && prebuilt.basePlan === state.plan && prebuilt.plan && prebuilt.engine);
    let plan = reuse ? prebuilt.plan : withOps(state.plan, ops, 'do');
    const build = next => E.create(next, Lib, options.ask ? { sowing: false } : undefined);
    let engine = reuse ? prebuilt.engine : build(plan);
    const settled = besideHarvests(plan, ops, 'do');
    if (settled) {
      // one change of the list, from what it was to what it is: as two, an Undo would find neither as the step left it
      const isOf = more => op => op.kind === 'own' && op.key === more.key;
      for (const more of settled) ops = ops.some(isOf(more)) ? ops.map(op => (isOf(more)(op) ? { ...op, after: more.after } : op)) : [...ops, more];
      plan = withOps(plan, settled, 'do'); engine = build(plan);
    }
    // a change of Grown for sale applies going forward (#771): picks it would reword are written as they read, in the same step
    const kept = root.LRFForecast.keptPicks(state.plan, plan);
    if (kept) {
      const op = { kind: 'own', key: 'harvestEntries', before: plan.lrfNext.harvestEntries, after: kept };
      ops = [...ops, op]; plan = withOps(plan, [op], 'do'); engine = build(plan);
    }
    const no = options.unchecked ? null : Rails.refusal(state.engine, engine, touched(ops, engine));
    if (no) return { refused: refusalText(no, engine), no, engine };
    return { ops, plan, engine };
  }
  /**
   * What a step that touches the harvests changes for the pickings kept beside them (js/recording.js, settleTwice), as steps of their own; null
   * where nothing. A step that says itself where they stand, as the grower's answer does, is taken at its word.
   */
  function besideHarvests(plan, ops, direction) {
    const op = ops.find(o => o.kind === 'own' && o.key === 'harvestEntries'), was = plan.lrfNext;
    if (!op || !was || !was.pickedTwice) return null;
    const [from, to] = direction === 'undo' ? [op.after, op.before] : [op.before, op.after];
    const now = root.LRFRecording.settleTwice(was, ops.some(o => o.kind === 'own' && o.key === 'pickedTwice') ? null : { from, to, undo: direction === 'undo' });
    return now === was ? null : ['harvestEntries', 'pickedTwice'].filter(key => now[key] !== was[key]).map(key => ({ kind: 'own', key, before: was[key] == null ? null : was[key], after: now[key] }));
  }
  const settledAfter = (plan, ops, direction) => { const more = besideHarvests(plan, ops, direction); return more ? withOps(plan, more, 'do') : plan; };
  function commit(label, edits, options = {}) {
    if (!edits.length) return false;
    // options.quiet: a refusal is said by the page that asked, where it was asked (Tasks says a refused delay on its row), not in a message
    const { refused, ops, plan, engine } = judge(edits, options);
    if (refused) return refuse(refused, options.quiet);
    const step = { label, ops };
    state.undo.push(step);
    if (state.undo.length > 200) state.undo.shift();
    state.redo.length = 0;
    // options.page: the change is answered by the page's own answer (a drop on the map or the timeline), so the panel that shows
    // what it changed does not say it again (L3, DESIGN.md rule 3)
    state.last = { kind: 'saved', label, at: Date.now(), step, page: !!options.page };
    UI.syncToast();
    adopt(plan, engine);
    return true;
  }
  /** A change turned down before it reached commit (the layout's own guard rail): said the same way, in a toast and in the panel. */
  // quiet: the page that asked says it where it was asked, so it is kept from the panel's "Not changed" line and from every other
  // listener as well (one answer, DESIGN.md rule 3); the reason is left for that page in quietRefusal
  function refuse(text, quiet) { if (quiet) { shared.quietRefusal = text; return false; } state.last = { kind: 'refused', text, at: Date.now() }; toast(text); emit('refused'); return false; }
  /**
   * The last change, as the panel says it: taken ("Saved", with its Undo while it is still the last step) or refused, and when.
   * `stored` is false from a save that failed until one goes through: a change is not called saved then (#592).
   */
  function lastChange() {
    const l = state.last;
    if (!l) return null;
    return l.kind === 'saved' ? { kind: 'saved', stored: !(shared.store && shared.store.failing), label: l.label, at: l.at, canUndo: state.undo[state.undo.length - 1] === l.step, page: !!l.page } : { kind: 'refused', text: l.text, at: l.at };
  }
  /**
   * How a step is undone. While every record it touched is still as the step left it: as it was made ({ ops: the step's own }).
   * Once another device's changes have been taken in, a record may have moved on. Then only what the step itself changed is
   * taken back out of it, by the merge's own rules (the record after the step is the start, the record before it one side, the
   * record now the other): { ops, kept }, `kept` counting what stays as the other device left it. A step that recorded work or
   * seed is not taken out of a record that has moved on: null.
   */
  function undoWay(step) {
    const M = root.LRFMerge, plan = state.plan, lists = { bed: 'beds', garden: 'gardens', variety: 'varieties', crop: 'crops', customer: 'customers' };
    const whole = { assume: 'assumptions', settings: 'settings', map: 'map', inventory: 'seedInventory', trays: 'liveTrayPlans', nursery: 'nursery' };
    const listOf = op => lists[op.kind] || 'plantings';
    const now = op => (op.kind === 'own' ? (plan.lrfNext || {})[op.key] : whole[op.kind] ? plan[whole[op.kind]] : (plan[listOf(op)] || []).find(x => x.id === (op.after || op.before).id));
    const alike = (a, b) => (M ? M.same(a == null ? null : a, b == null ? null : b) : JSON.stringify(a == null ? null : a) === JSON.stringify(b == null ? null : b));
    const left = op => (op.kind === 'map' ? op.after || {} : op.after);
    // The planner's own records in the water and feed book move on by themselves, and no Undo takes them out (withForecasts): they are not another device's change
    const stands = op => (op.kind === 'own' && op.key === 'waterFeed' ? alike(root.LRFForecastLog.without(now(op)), root.LRFForecastLog.without(left(op))) : alike(now(op), left(op)));
    if (step.ops.every(stands)) return { ops: step.ops, kept: 0 };
    if (!M || !M.joinOne) return null;
    const worked = p => JSON.stringify([(p && p.done) || null, (p && p.workflow) || null]);
    const ops = [], made = [];
    let kept = 0;
    for (const op of step.ops) {
      const is = now(op);
      if (!op.kind && op.before == null && is && is.liveTray && step.ops.some(o => o.kind === 'trays')) { made.push([op, is]); continue; }   // a batch of a demand plan the step changed: below
      if (stands(op)) { ops.push(op); continue; }
      if (op.kind === 'inventory' || (!op.kind && worked(op.before) !== worked(op.after))) return null;
      if (is == null || op.before == null || op.after == null) { kept++; continue; }   // made or taken out by the step, and changed or gone since: it stays as it is now
      const place = op.kind === 'own' ? 'lrfNext.' + op.key : whole[op.kind] || listOf(op) + '[]', joined = M.joinOne(place, op.after, op.before, is);
      kept += joined.items.length;
      if (!alike(joined.value, is)) ops.push({ ...op, before: joined.value, after: is });
    }
    // A weekly batch the step made follows its demand plan as the undo leaves it, as an unsown batch does whenever the demand
    // changes: it goes when that plan no longer lists its week, and stays when it does (another device may have widened the plan
    // further since). One the other device has changed goes only with nothing recorded on it; one with work recorded stays, as history.
    if (made.length) {
      const Trays = root.LRFTrays, back = ops.find(o => o.kind === 'trays'), plans = back ? back.before || [] : plan.liveTrayPlans || [];
      const listed = p => Trays.lists(plans, p);
      // work can also be recorded in the records kept beside the plan (harvests, picks): read where they are loaded; where they are
      // kept and not loaded, nothing is taken out
      const records = keptBeside(plan);
      for (const [op, is] of made) if ((alike(is, left(op)) || (records && !Trays.locked(plan, is, records))) && !listed(is)) ops.push({ ...op, after: is }); else kept++;
    }
    return { ops, kept };
  }
  /** The harvests and picks kept beside the plan, or null where they are kept and not loaded. */
  function keptBeside(plan) {
    const kept = state.attic ? state.attic.rest || {} : ((plan.lrfNext || {}).attic || 'none') === 'none' ? {} : null;
    return kept && { harvests: kept.harvests, fieldRecords: kept.fieldRecords };
  }
  /**
   * A step holds the extra trays of its own day. One made before another device's changes came in (step.joined) leaves the others to be
   * worked out again when it is taken out or put on again. Any other step changes what it holds and nothing else.
   */
  function extrasSettled(plan, step) {
    const records = step.joined ? keptBeside(plan) : null;
    return records ? root.LRFTrays.settle(plan, { today: todayText(), records }) : plan;
  }
  function clearGoneSelection() {
    if (!state.sel) return;
    if (state.sel.type === 'planting' && !state.engine.planting(state.sel.id)) select(null);
    else if (state.sel.type === 'waiting' && !placeMod.waitingOne(state.sel.id)) select(null);
    else if ((state.sel.type === 'bed' || state.sel.type === 'opening') && !state.engine.bedOf(state.sel.bedId || state.sel.id)) select(null);
  }
  /** Take the last step back. `options.quiet`: the page that offered the Undo says so where it was pressed (N1), so no message.
   *  `options.forStep`: take back only that step, never a newer one (a message's Undo, #483). */
  function undo(options) {
    const quiet = !!options && options.quiet === true;
    const scoped = !!options && typeof options === 'object' && 'forStep' in options;
    if (scoped && (!options.forStep || state.undo[state.undo.length - 1] !== options.forStep)) return false;
    if (elsewhere()) { refuse(elsewhere()); return false; }
    const step = state.undo.pop();
    if (!step) return false;
    if (step.back) {
      const plan = carriedOn(step.back.after, step.back.before, step);
      if (!plan) { state.undo.push(step); return refuse(`“${step.label}” cannot be undone by itself: another device has changed the same records since. The plan from before is under Earlier versions.`); }
      state.last = null;
      state.redo.push(step);
      UI.syncToast();
      adopt(plan);
      Thumbs.index(state.plan);
      clearGoneSelection();
      if (!quiet) toast(`Undid: ${step.label}`);
      return true;
    }
    const harvests = placeMod.harvestEntries();
    if (harvests.length && step.ops.some(op => !op.kind && op.after && (!op.before || op.before.date !== op.after.date || op.before.bedId !== op.after.bedId) && harvests.some(x => x.plantingId === op.after.id))) {
      state.undo.push(step);
      return refuse('A harvest is recorded on this planting. Take back the harvest before undoing its dates or place.');
    }
    const way = undoWay(step);
    if (!way) { state.undo.push(step); refuse(`“${step.label}” cannot be undone by itself: it recorded work or seed, and another device has changed the same records since. Take the work back where it was recorded.`); return false; }
    state.last = null;
    if (way.ops === step.ops) state.redo.push(step); else state.redo.length = 0;   // a step taken out part by part is not one to do again whole
    UI.syncToast();
    const twiceWas = state.joined ? save.bookedTwice(state.engine) : 0;   // counted only once another device's changes are in: before that a step cannot undo into taken ground
    const back = settledAfter(way.ops.length ? keepPicks(extrasSettled(withOps(state.plan, way.ops, 'undo'), step)) : state.plan, step.ops, 'undo');
    // where another device's record of the same harvest took the place of the one undone, a Redo puts this one back in it, and not beside it
    if (way.ops === step.ops && state.redo.at(-1) === step) {
      const own = p => p.lrfNext || {}, moved = besideHarvests(withOps(state.plan, way.ops, 'undo'), step.ops, 'undo');
      if (moved) state.redo[state.redo.length - 1] = { ...step, ops: [...step.ops.filter(op => !(op.kind === 'own' && ['harvestEntries', 'pickedTwice'].includes(op.key))), ...['harvestEntries', 'pickedTwice'].map(key => ({ kind: 'own', key, before: own(back)[key] ?? null, after: own(state.plan)[key] ?? null }))] };
    }
    if (way.ops.length || back !== state.plan) adopt(back);
    clearGoneSelection();
    const more = state.joined ? Math.max(0, save.bookedTwice(state.engine) - twiceWas) : 0;
    if (more) { toast(`Undid: ${step.label}. Another device has planted that ground since: ${UI.num(more)} more to settle.`); return true; }
    if (!quiet) toast(way.kept ? `Undid: ${step.label}. ${way.kept} part${way.kept === 1 ? '' : 's'} of it stay${way.kept === 1 ? 's' : ''} as another device changed ${way.kept === 1 ? 'it' : 'them'}.` : `Undid: ${step.label}`);
    return true;
  }
  /** An Undo that changes a use rewords no pick either: one that arrived from another device since is written as it reads now. */
  function keepPicks(plan) {
    const kept = root.LRFForecast.keptPicks(state.plan, plan);
    return kept ? { ...plan, lrfNext: { ...plan.lrfNext, harvestEntries: kept } } : plan;
  }
  /**
   * The plan put back as it was at a version (js/appsave.js, goBack), as one step. What changed is found by the merge's own rules, for the
   * whole plan, so an Undo leaves what another device has done since as it is. `before`: the plan now, as an Undo puts it back.
   */
  function goBackTo(label, after, before) {
    const step = { label, ops: [], back: { before, after } };
    state.undo.push(step);
    if (state.undo.length > 200) state.undo.shift();
    state.redo.length = 0;
    state.last = { kind: 'saved', label, at: Date.now(), step };
    UI.syncToast();
    adopt(after);
    Thumbs.index(state.plan);
    clearGoneSelection();
    return step;
  }
  /** The plan now, with what changed from one plan to another put on it; null when that can't be done. */
  function carriedOn(from, to, step) {
    const now = JSON.parse(JSON.stringify(state.plan));   // as a file holds it, as the two are: an edit can leave a field that is there and says nothing, which the merge takes for a fault
    const r = root.LRFMerge.merge(from, to, now, { order: SL.DONE_ORDER });
    return r.ok ? extrasSettled(r.plan, step) : null;
  }
  function redo() {
    if (elsewhere()) { refuse(elsewhere()); return; }
    const step = state.redo.pop();
    if (!step) return;
    state.last = null;
    const again = step.back ? carriedOn(step.back.before, step.back.after, step) : null;
    if (step.back && !again) { state.redo.push(step); return refuse(`“${step.label}” cannot be redone: the plan has changed since. The version is under Earlier versions.`); }
    if (placeMod.movesHarvestedPlanting(step.ops)) {
      state.redo.push(step);
      return refuse('A harvest is recorded on this planting. Its date and bed cannot be redone.');
    }
    state.undo.push(step);
    UI.syncToast();
    adopt(again || settledAfter(extrasSettled(withOps(state.plan, step.ops, 'do'), step), step.ops, 'do'));
    clearGoneSelection();
    toast(`Redid: ${step.label}`);
  }
  const changed = (record, change) => { const after = { ...record }; for (const [key, value] of Object.entries(change)) { if (value === undefined || value === null || value === '') delete after[key]; else after[key] = value; } return after; };
  function updatePlanting(id, change, label) {
    const before = state.engine.planting(id);
    return !!before && commit(label || 'Edit planting', [{ before, after: changed(before, change) }]);
  }
  /**
   * Lines of drip tape on a planting (H0). A press writes this planting alone: its count and when it was set (tapeLinesAt). A bed
   * has one header, so on any day the bed's count is resolved from the plantings in it then (LRFWaterFeed.resolveLines): the one
   * set latest stands, and every planting in the bed at the same time shows it. One step, one Undo; the answer names the plantings
   * that follow it. Moves no date, ground or figure of the plan. Returns { label, mates } or false.
   */
  function setLines(plantingId, count) {
    const W = root.LRFWaterFeed, p = state.engine.planting(plantingId);
    if (!p || !W) return false;
    let ops;
    try { ops = W.linesOps(state.engine, p, count, new Date().toISOString()); } catch (error) { return refuse(error.message); }
    const mates = W.lineMates(state.engine, p).filter(q => q.id !== plantingId).map(q => cropLabel(q));
    const label = `${cropLabel(p)}: ${count} line${count === 1 ? '' : 's'} of tape${mates.length ? ` · the bed holds ${count} while it is in, with ${mates.join(', ')}` : ''}`;
    return commit(label, ops, { unchecked: true }) ? { label, mates } : false;
  }
  /**
   * A planting moved into a bed loses its own lines in the same step, and follows that bed's count, when the bed is held on its days
   * by a planting that did not arrive with it: from the same old bed, in the same step (a pair that shared a bed and trade places
   * together keeps its counts). Moved into an empty bed, or only with those it came with, it keeps them (H0).
   */
  function settleLines(ops) {
    const BL = root.LRFBedLines;
    const shifts = ops.filter(op => !op.kind && op.before && op.after && op.before.bedId !== op.after.bedId);
    const moved = shifts.filter(op => op.after.tapeLines != null || op.after.tapeLinesAt != null || op.after.tapeAt != null);
    if (!BL || !moved.length) return ops;
    const eng = E.create(withOps(state.plan, ops, 'do'), Lib);
    return BL.settleMoved(eng, ops);
  }
  function settlePlaces(ops) {
    const BL = root.LRFBedLines;
    if (!BL || !state.plan.plantings.some(p => p.tapeAt != null)) return ops;
    const eng = E.create(withOps(state.plan, ops, 'do'), Lib);
    return BL.settlePlaces(state.engine, eng, ops);
  }
  function updateBeds(ids, change, label) {
    const ops = ids.map(id => state.engine.bedOf(id)).filter(Boolean).map(before => ({ kind: 'bed', before, after: changed(before, change) }));
    return commit(label || 'Edit bed', ops);
  }
  // ───────────────────── how the gardens stand on the Map ─────────────────────
  /**
   * Gardens set on the Map, any number in one step with one Undo (#1387). list: [{ id, onMap }]. Each onMap is the garden's whole
   * record ({ x, y, turned, long, apart, spare, name }, every part optional), or null to take it away: the garden then stands where
   * the rule of js/mapplace.js puts it. The ground, the beds and their feet are not touched. A part outside its bounds refuses the step.
   */
  function setOnMap(list, label) {
    const ops = [];
    for (const [id, given] of new Map(list.map(x => [x.id, x.onMap]))) {
      const before = state.plan.gardens.find(g => g.id === id), { on: onMap, wrong } = root.LRFPlanShape.onMap(given);
      if (!before) return refuse('That garden is no longer in the plan.');
      if (wrong.length) return refuse(wrong.includes('name') ? 'A garden’s name on the Map has 24 letters or fewer.' : `${before.name} cannot stand like that on the Map.`);
      if (JSON.stringify(before.onMap || null) !== JSON.stringify(onMap)) ops.push({ kind: 'garden', before, after: changed(before, { onMap }) });
    }
    return commit(label || (ops.length === 1 ? `${ops[0].after.name} on the Map` : `${ops.length} gardens on the Map`), ops, { unchecked: true });
  }
  /** A variety's short name for the whole farm (#1387), 1 to 14 letters; null or nothing typed takes it away. */
  function setShort(varietyId, text) {
    const before = (state.plan.varieties || []).find(v => v.id === varietyId), typed = String(text == null ? '' : text).trim(), short = root.LRFPlanShape.shortName(typed);
    if (!before) return refuse('That variety is no longer in the plan.');
    if (typed && !short) return refuse('A short name has 14 letters or fewer.');
    if ((before.short || '') === short) return false;
    return commit(short ? `${before.name}: ${short} for short` : `${before.name}: short name removed`, [{ kind: 'variety', before, after: changed(before, { short }) }], { unchecked: true });
  }
  /** The heights of the land round the farm's place (js/land.js): a promise of the grid, or of null where there is no place or no survey. */
  const land = async () => root.LRFLand.of(root.LRFPlanShape.place(state.plan.settings?.place), shared.store);
  /** Keep heights already read for a place about to be set, as js/land.js packed them. Not kept is no fault: they are read again. */
  const keepLand = text => shared.store.saveBlob('land', text).catch(() => {});
  /** The grower's own picture behind the Map (js/mapback.js), as a data address: kept with a text, read without one. On this device alone. */
  const backPhoto = text => (text ? shared.store.saveBlob('backphoto', text) : shared.store.loadBlob('backphoto'));
  // ───────────────────── personal use or commercial ─────────────────────
  /**
   * Whom a planting is grown for: the farm's own table, or to sell. A flag, not a share. A planting follows its bed and a bed its
   * garden, so the word is kept only where it differs from what the record would follow. kind: 'planting' | 'bed' | 'garden'.
   * It moves no date and no yield: a personal planting is sown, grown and picked like any other, and is left out of revenue and
   * out of the list that is sent. What that does to the season's worth is said with the change.
   */
  function setUse(kind, ids, use) {
    const F = root.LRFForecast, eng = state.engine, want = use === 'personal' || use === 'commercial' ? use : null, ops = [];
    const find = id => kind === 'planting' ? eng.planting(id) : kind === 'bed' ? eng.bedOf(id) : (state.plan.gardens || []).find(g => g.id === id);
    for (const id of ids) {
      const before = find(id);
      if (!before) continue;
      const after = { ...before };
      delete after.use;
      if (want && want !== F.follows(eng, kind, after)) after.use = want;
      if ((before.use || null) !== (after.use || null)) ops.push(kind === 'planting' ? { before, after } : { kind, before, after });
    }
    if (!ops.length) return false;
    const first = ops[0].after, n = ops.length;
    const what = kind === 'planting' ? (n === 1 ? cropLabel(first) : `${n} plantings`) : kind === 'bed' ? (n === 1 ? bedLabel(first) : `${n} spaces`) : n === 1 ? first.name || 'Garden' : `${n} gardens`;
    const label = `${what}: ${want === 'personal' ? 'personal use' : want === 'commercial' ? 'commercial' : kind === 'planting' ? 'follows its bed' : 'follows its garden'}`;
    const nextPlan = withOps(state.plan, ops, 'do');
    const engine = E.create(nextPlan, Lib);
    const was = worthOf(eng);
    const now = worthOf(engine);
    let out = 0, back = 0;
    for (const p of engine.plan.plantings) { const q = eng.planting(p.id), a = !!q && F.useOf(eng, q).personal, b = F.useOf(engine, p).personal; if (b && !a) out++; else if (a && !b) back++; }
    if (!commit(label, ops, { unchecked: true, prebuilt: { basePlan: state.plan, plan: nextPlan, engine } })) return false;
    const count = (k, words) => k ? `${k} planting${k === 1 ? '' : 's'} ${words}` : '';
    const moved = [count(out, `${out === 1 ? 'is' : 'are'} left out of revenue`), count(back, `${back === 1 ? 'counts' : 'count'} as revenue again`)].filter(Boolean).join(', ') || 'no planting changes';
    toast(`${label} · ${moved} · ${Math.abs(now - was) >= 0.5 ? `projected revenue goes from ${dollars(was)} to ${dollars(now)}` : `projected revenue stays ${dollars(now)}`}`, { label: 'Undo', run: undo });
    return { was, now, out, back };
  }
  // ───────────────────── which thing a planting is grown for ─────────────────────
  /**
   * Where two things come out of one bed of a crop, which of them one planting is grown for. value: 'first' (the crop's own
   * line and nothing else), a thing's id (that thing on the whole planting), or nothing (both, by the crop's shares, which is
   * what a planting does until it is told otherwise). It moves no date. What it does to the season's worth is said with it.
   */
  function setGives(id, value) {
    const eng = state.engine, before = eng.planting(id);
    if (!before) return false;
    const beds = eng.thingsOf(before.cropId).filter(t => t.counts && t.from === 'bed'), want = value === 'first' || beds.some(t => t.id === value) ? value : null;
    if ((before.gives || null) === want) return false;
    const ops = [{ before, after: changed(before, { gives: want }) }], c = eng.crop(before.cropId), t = beds.find(x => x.id === want);
    const nextPlan = withOps(state.plan, ops, 'do');
    const nextEngine = E.create(nextPlan, Lib);
    const was = worthOf(eng);
    const now = worthOf(nextEngine);
    const label = `${cropLabel(before)}: grown for ${want === 'first' ? `${c.name} only` : t ? `${t.name} only` : `both, by ${c.name}’s shares`}`;
    if (!commit(label, ops, { unchecked: true, prebuilt: { basePlan: state.plan, plan: nextPlan, engine: nextEngine } })) return false;
    toast(`${label} · ${worthSaid(was, now)} · no date moves`, { label: 'Undo', run: undo });
    return { was, now };
  }
  // ───────────────────── the year a cane stand was planted (E2c part 2) ─────────────────────
  /**
   * The year a stand of a perennial crop was planted (`plantedIn`), or nothing: a mature stand, as before. A young stand gives the
   * share of a mature stand's yield its crop's line gives for its season (engine.standAge). It moves no date. A year after the
   * one it is picked in is refused in a sentence. What it does to the season's worth is said with it, and one Undo takes it back.
   */
  function setPlantedIn(id, value) {
    const eng = state.engine, before = eng.planting(id), r = before ? eng.calc(before) : null;
    if (!before || !r || !eng.isPerennial(r.c)) return false;
    const year = value == null || String(value).trim() === '' ? null : Math.round(+value), at = r.first.getFullYear();   // the planting's own first picking: a year saved never falls out of the box
    if (year != null && !(year >= 1900 && year <= at)) return refuse(`A stand picked in ${at} was planted in ${at} or before. Type a year up to ${at}, or empty the box for a mature stand.`);
    if ((Number.isInteger(before.plantedIn) ? before.plantedIn : null) === year) return false;
    const ops = [{ before, after: changed(before, { plantedIn: year }) }];
    const nextPlan = withOps(state.plan, ops, 'do');
    const next = E.create(nextPlan, Lib);
    const was = worthOf(eng);
    const now = worthOf(next);
    const q = next.planting(id), age = next.standAge(q), y = next.yieldOf(q);
    const label = `${cropLabel(before)}, ${bedLabel(eng.bedOf(before.bedId))}: ${year == null ? 'year planted emptied' : `planted in ${year}`}`;
    const said = y && y.own ? 'its own yield stands' : !age || age.season >= 3 ? 'a mature stand' : age.season === 0 ? 'picked before it is planted: none counted' : `its ${age.season === 1 ? 'first' : 'second'} season, ${Math.round(age.share * 10) / 10}% of a mature stand’s yield`;
    if (!commit(label, ops, { unchecked: true, prebuilt: { basePlan: state.plan, plan: nextPlan, engine: next } })) return false;
    toast(`${label} · ${said} · ${worthSaid(was, now)} · no date moves`, { label: 'Undo', run: undo });
    return { was, now };
  }
  /**
   * Names this app has since changed, put right on a plan as it is opened. The stand-in space live trays are filed under may
   * still be named "Shared heated space"; here it is the heated greenhouse benches. Every plan opened or loaded passes through
   * here, so a full backup loaded later is renamed too, with nothing to remember.
   */
  function tidy(plan) {
    let changed = false;
    const gardens = (plan.gardens || []).map(g => { const after = Trays.poolRenamed(g); if (after) changed = true; return after || g; });
    // the seed log's lines slimmed to the count and what changed (#223): no count, date or total moves, the plan takes less room
    const seedInventory = SL.slimLog(plan.seedInventory);
    if (!changed && !seedInventory) return plan;
    return { ...plan, ...(changed ? { gardens } : {}), ...(seedInventory ? { seedInventory } : {}) };
  }

  // ───────────────────────────── start-up ─────────────────────────────
  function defaultDate() {
    const year = planYear(), today = new Date();
    if (today.getFullYear() === year) return today;
    // a plan for another year opens on its first sowing day, or on January 1 where nothing is planted yet
    let first = null;
    for (const p of (state.plan && state.plan.plantings) || []) {
      let r = null;
      try { r = state.engine.calc(p); } catch (_) { r = null; }
      const d = r && (r.sow || r.field);
      if (E.validDate(d) && d.getFullYear() === year && (!first || d < first)) first = d;
    }
    return first ? new Date(first.getFullYear(), first.getMonth(), first.getDate()) : new Date(year, 0, 1);
  }

  const mods = {};

  const work = root.LRFAppWork.create({
    E,
    Lib,
    toast,
    day,
    state,
    shared,
    emit,
    uid,
    elsewhere,
    isSample,
    planYear,
    cropLabel,
    bedLabel,
    withOps,
    adopt,
    commit,
    judge,
    refuse,
    Thumbs,
    SL,
    todayText,
    Trays,
    mods
  });

  const placeMod = root.LRFAppPlace.create({
    E,
    Lib,
    UI,
    Rails,
    h,
    toast,
    day,
    span,
    state,
    on,
    emit,
    uid,
    select,
    arm,
    bedLabel,
    cropLabel,
    Trays,
    todayText,
    withOps,
    touched,
    refusalText,
    commit,
    refuse,
    undo,
    changed,
    names,
    worthOf,
    worthSaid,
    mods
  });

  const save = root.LRFAppSave.create({
    E,
    Lib,
    IO,
    UI,
    h,
    toast,
    day,
    state,
    shared,
    on,
    emit,
    elsewhere,
    rebuild,
    OWN_KEYS,
    contentKey,
    isSample,
    planYear,
    fileStem,
    select,
    bedLabel,
    cropLabel,
    adopt,
    withForecasts,
    mayNote,
    commit,
    undo,
    goBackTo,
    refuse,
    emptyExtras: work.emptyExtras,
    takeCrew: work.takeCrew,
    crewSince: work.crewSince,
    loadExtras: work.loadExtras,
    Thumbs,
    refreshRemote: work.refreshRemote,
    keptPhotosRead: work.keptPhotosRead,
    rebuildThumbs: work.rebuildThumbs,
    photoGaps: work.photoGaps,
    importPhotos: work.importPhotos,
    digest: work.digest,
    pictureType: work.pictureType,
    addPhotos: work.addPhotos,
    SL,
    traysToMonday: work.traysToMonday,
    waitingOne: placeMod.waitingOne,
    tidy,
    defaultDate
  });

  const assumeMod = root.LRFAppAssume.create({
    noted,
    E,
    Lib,
    IO,
    UI,
    toast,
    state,
    uid,
    clone,
    elsewhere,
    setDate,
    isSample,
    planYear,
    bedLabel,
    cropLabel,
    withOps,
    commit,
    refuse,
    undo,
    names,
    worthOf,
    worthSaid,
    dollars,
    FD,
    save
  });

  mods.save = save;
  mods.assume = assumeMod;

  /** The plan as a helper's own phone has it (js/crewapp.js): shown, and never saved, sent or joined from here. */
  function showCopy(plan) {
    const first = !state.ready;
    state.plan = plan;
    rebuild();
    if (first) {
      state.date = defaultDate();
      state.ready = true;
      watchDayTurn();
      document.body.dataset.view = state.view;
    }
    for (const event of first ? ['plan', 'date', 'sel', 'view'] : ['plan']) emit(event);
  }

  async function start() {
    if (root.LRFApp.crew) {
      shared.store = root.LRFApp.crew.store;
      return root.LRFApp.crew.start();
    }
    save.showStatus({ backend: 'cloud', state: 'loading' });
    // What the store reports goes to the indicator. Sync is told when the plan has reached the browser's storage, and the page when this window stops taking changes.
    let failing = false;
    shared.store = root.LRFStore.create(info => {
      save.showStatus(info);
      save.roomNote(info);
      if (info.state === 'saved') save.onStoreSaved();
      // saving has begun to fail, or works again: what the last change is called on the page goes with it (#592)
      if (failing !== !!shared.store.failing) {
        failing = !failing;
        emit('stored');
      }
      if (info.state === 'elsewhere') {
        emit('window');
        save.onStoreElsewhere();
      }
    }, { itself: save.savesItself });
    const getJSON = path => fetch(path).then(r => r.ok ? r.json() : null).catch(() => null);
    const inlined = root.LRF_BUNDLED || null;   // the single-file build carries its data in the page
    // The built site carries no plan of its own (no data folder): it is the page installed as an app, the one with a manifest, and
    // it asks for nothing there. The app folder, which carries its plan in data/, asks as before.
    const site = !!document.querySelector('link[rel="manifest"]');
    const bundledInfo = inlined ? Promise.resolve(inlined.info) : site ? Promise.resolve(null) : getJSON('data/plan-info.json');
    let saved = null, loadError = null, firstRun = false, shippedHeld = '';
    await shared.store.connect();
    try { saved = await shared.store.load(); } catch (error) { loadError = error; }
    // something is stored but it is not a whole plan (a list, an object with no plantings, a planting's id twice): held by the
    // hold rules of js/planshape.js, the same as the join's, so not opened and not written over. Notes hold nothing: counted and said.
    if (saved) {
      const Shape = root.LRFPlanShape, found = Shape ? Shape.check(saved, { crops: Lib.crops }) : [{ level: 'hold', where: '', what: 'could not be checked' }], held = found.filter(x => x.level === 'hold');
      if (Shape) Shape.record('start-up', found);
      if (held.length) { loadError = new Error(Array.isArray(saved) || typeof saved !== 'object' || held[0].what.startsWith('has no') ? 'what is stored is not a plan' : 'what is stored ' + held[0].what); saved = null; }
    }
    state.bundled = await bundledInfo;
    if (saved) {
      state.plan = saved;
      // The plan saved here wins. When this copy of the page was built from a later full backup, say so instead of opening the older plan silently.
      const mine = saved.lrfNext || {}, held = String(mine.backup || mine.importedAt || mine.startedAt || '');
      if (state.bundled && state.bundled.backup && !mine.sample && String(state.bundled.backup) > held && mine.passedOver !== state.bundled.backup) state.newer = { backup: state.bundled.backup, held: mine.backup || null, counts: state.bundled.counts || null };
    } else {
      // Nothing saved yet: start from the farm's plan that ships with the page. It passes the plan guard first (js/planshape.js);
      // one that is held, or cannot be read at all, is not opened: the sample is shown and saying so is left to a toast below.
      const compact = inlined ? inlined.plan : state.bundled ? await getJSON('data/plan.json') : null;
      let shipped = null;
      if (compact) {
        try { shipped = IO.unpack(compact); const checked = save.guard(shipped, 'bundled'); if (!checked.ok) throw new Error(`it ${checked.why}`); }
        catch (error) { shipped = null; shippedHeld = `The plan this copy of the planner came with could not be opened (${error.message}). The sample is shown in its place.`; }
      }
      if (shipped) { state.plan = shipped; state.plan.lrfNext = { source: 'bundled', attic: 'none', backup: state.bundled.backup, startedAt: new Date().toISOString(), ...(state.bundled.keep || {}) }; firstRun = !loadError; }
      else { state.plan = IO.sample(Lib); save.guard(state.plan, 'sample'); }   // made here by the planner: checked and counted, and it is what there is to show
    }
    const opened = state.plan;
    state.plan = tidy(state.plan);
    const tidied = state.plan !== opened;
    state.mapImageUrl = save.bundledImage();
    E.setToday(todayText());
    rebuild();
    state.date = defaultDate(); state.ready = true;
    watchDayTurn();
    document.body.dataset.view = state.view;
    emit('plan'); emit('date'); emit('sel'); emit('view');
    save.onFolderChange();
    if (loadError) {
      // Kept as it is: saving is held until the grower brings a plan in or says to start from the one shown.
      shared.store.hold();
      state.unreadable = { why: loadError.message, stored: shared.store.raw() != null };
      save.showStatus({ backend: shared.store.backend, state: 'held', detail: loadError.message });
      emit('plan');
      toast('The plan stored in this browser could not be opened. It is kept as it is: nothing done here is saved over it.');
      save.startSync();   // nothing is sent or opened by itself in this state; the cloud's plan can be asked for
      return;
    }
    if (shippedHeld) toast(shippedHeld);
    if (firstRun || (tidied && saved)) shared.store.save(state.plan); else save.showStatus({ backend: shared.store.backend, state: saved ? 'saved' : 'sample' });
    if (saved) save.restoreMapImage();
    const photosReady = work.loadThumbs();
    work.loadPacks(); work.topUpVarieties().catch(() => {}); work.adoptTrayPlans();
    // Stock is needed wherever a sowing can be recorded, not only on the Seeds view: fetch it now, not on first visit.
    work.loadInventory().then(found => { if (found) emit('plan'); }).catch(() => {});
    shared.store.watch(() => toast('This plan was changed on another device.', { label: 'Reload', run: () => root.location.reload() }));
    save.restoreFolder(tidied);
    save.startSync(photosReady);
    // Ask the browser not to clear this site's data when the disk runs short. Chrome grants it without a question to a site in regular use.
    try { if (saved && root.navigator && root.navigator.storage && root.navigator.storage.persist) root.navigator.storage.persist().catch(() => {}); } catch (_) { /* not offered here */ }
  }

  /** What a new plan would be started with, or why it cannot be: { ok, farm, year, dates } or { ok: false, why, key }. */
  function startPlanCheck(input) {
    const farm = String((input && input.farm) || '').replace(/\s+/g, ' ').trim(), year = Number(input && input.year);
    if (!farm) return { ok: false, key: 'farm', why: 'Give the farm a name.' };
    if (farm.length > 60) return { ok: false, key: 'farm', why: 'A name of 60 letters or fewer.' };
    if (!Number.isInteger(year) || year < 2000 || year > 2100) return { ok: false, key: 'year', why: 'A year, such as ' + IO.seasonYear() + '.' };
    const dates = FD.fromFrosts(Lib, input.frostLast, input.frostFirst, year);
    if (!dates) return { ok: false, key: 'frostLast', why: `A day of ${year} is needed for each of the two frosts.` };
    if (!(dates.frostLast < dates.frostFirst)) return { ok: false, key: 'frostFirst', why: 'The first fall frost has to come after the last spring frost.' };
    // the field dates are worked, not typed: where they make no season, that is said of the frosts, which were
    if (FD.check(dates).length) return { ok: false, key: 'frostFirst', why: 'The two frosts are too close together, or too near the year’s end, for a season of field planting.' };
    return { ok: true, farm, year, dates };
  }
  /**
   * A plan of one's own, started from nothing: the farm's name, its year and its two frosts (the three field dates are worked
   * from them, FD.fromFrosts, and are changed under Season…). Only where no plan of the grower's is in this browser: the
   * sample showing, and no stored plan held unread. It is opened as a loaded plan is, by the same steps, and saved.
   * quiet: the page that starts it says itself what comes next; a plan that could not be kept is always said.
   */
  async function startPlan(input, { quiet } = {}) {
    if (!isSample() || state.unreadable) return refuse('A plan is already in this browser. Download a copy of it before starting another.');
    if (elsewhere()) return refuse(elsewhere());
    // a device set up for Cloud sync has a plan to fetch: an empty plan is not started over that. Where the cloud holds none, there is nothing to fetch and the new plan is the first sent
    if (save.cloudMayHoldPlan()) return refuse('This device is connected to Cloud sync. Get the plan from the cloud, or disconnect under Devices and sync before starting a new one.');
    const start = startPlanCheck(input);
    if (!start.ok) return refuse(start.why);
    const file = new File([JSON.stringify(IO.blank(Lib, start))], 'a new plan', { type: 'application/json' });
    if (!(await save.importBackup(file, { quiet: true, fresh: true, entry: 'new plan' }))) return false;
    // said as kept only once it is written: a browser with no storage, or one whose storage is full, opens the plan and cannot keep it
    let kept = shared.store.backend !== 'memory';
    if (kept) try { await shared.store.saveNow(state.plan); } catch (_) { kept = false; }
    const phone = document.body.classList.contains('phone');
    if (!kept || !quiet) toast(kept ? `${start.farm}, ${start.year}: the plan is started and kept in this browser.${phone ? ' Make your first garden from the farm’s page.' : ' Press Make a garden to lay out your first beds.'}`
      : `${start.farm}, ${start.year}: the plan is started but could not be saved in this browser. Download a copy before closing the page.`);
    return true;
  }

  /**
   * Start over (#278, a trial behind ?invites): an empty plan in place of the one here, for a grower trying the planner out.
   * The plan here is kept as a named snapshot first, and nothing is replaced when it cannot be. Not while Cloud sync is
   * connected: an empty plan sent over the cloud's would be joined with the old one on the other devices.
   */
  async function startOver(input) {
    if (elsewhere()) return refuse(elsewhere());
    if (isSample()) return startPlan(input);
    if (state.unreadable) return refuse('The plan stored in this browser could not be opened. The choices are at the top of the page.');
    if (save.syncConfigured()) return refuse('Disconnect Cloud sync first, under Devices and sync on the farm’s page, so the old plan is not joined back in. Connect again afterwards and keep the new plan.');
    const start = startPlanCheck(input);
    if (!start.ok) return refuse(start.why);
    const kept = await save.snapshot(`Before starting over (${start.farm}, ${start.year})`, { plan: state.plan, quiet: true });
    if (!kept) return refuse('The plan here could not be kept under Earlier versions first, so nothing was replaced. Download a copy, then try again.');
    const file = new File([JSON.stringify(IO.blank(Lib, start))], 'a new plan', { type: 'application/json' });
    if (!(await save.importBackup(file, { quiet: true, fresh: true, asked: true, entry: 'new plan', why: `Before starting over (${start.farm}, ${start.year})` }))) return false;
    try { await shared.store.saveNow(state.plan); } catch (_) { /* the save line says so */ }
    toast(`${start.farm}, ${start.year}: a new plan is started. The plan before is under Earlier versions.`, { label: 'Earlier versions', run: () => root.LRFBackupUI && root.LRFBackupUI.openSnaps() });
    return true;
  }

  /** Replace the plan saved here with the one this copy of the page carries. */
  async function useBundled() {
    const inlined = root.LRF_BUNDLED || null, compact = inlined ? inlined.plan : await fetch('data/plan.json').then(r => r.ok ? r.json() : null).catch(() => null);
    if (!compact || !state.bundled) { toast('The newer plan could not be read.'); return; }
    // the plan guard (js/planshape.js) before it is saved over the plan here: held, or not readable at all, nothing is changed
    let newer;
    try { newer = IO.unpack(compact); } catch (error) { toast(`The newer plan could not be read (${error.message}). Nothing was changed.`); return; }
    const checked = save.guard(newer, 'newer');
    if (!checked.ok) { toast(`The newer plan was not opened: it ${checked.why}. Nothing was changed.`); return; }
    const carried = IO.carry(state.plan, newer), plan = carried.plan, shipped = state.bundled.keep || {};
    const facts = {};
    for (const list of ['crops', 'varieties', 'gardens', 'beds']) { const both = { ...((shipped.facts || {})[list] || {}), ...((carried.keep.facts || {})[list] || {}) }; if (Object.keys(both).length) facts[list] = both; }
    plan.lrfNext = { source: 'bundled', attic: 'none', backup: state.bundled.backup, startedAt: new Date().toISOString(), ...shipped, ...carried.keep, ...(Object.keys(facts).length ? { facts } : {}) };
    const book = root.LRFForecastLog.carry((state.plan.lrfNext || {}).waterFeed, plan.lrfNext.waterFeed);
    if (book) plan.lrfNext.waterFeed = book;
    try { await shared.store.saveNow(plan); } catch (error) { toast(`The newer plan could not be saved here (${error.message}). Nothing was changed.`); return; }
    root.location.reload();
  }

  /** In a window that only shows the plan: have the plan handed to this one. The page reloads, and holds the plan as it starts. */
  async function useThisWindow() {
    if (!shared.store || !shared.store.readOnly) return false;
    await shared.store.takeOver();
    root.location.reload();
    return true;
  }

  /** Keep the plan saved here and stop offering the one this copy carries. */
  function keepMine() {
    if (!state.newer) return;
    const passedOver = state.newer.backup; state.newer = null;
    adopt({ ...state.plan, lrfNext: { ...(state.plan.lrfNext || {}), passedOver } }, state.engine);
  }

  on('plan', () => {
    Thumbs.index(state.plan);
    UI.syncToast();
  });   // first listener: views drawn after it see the right crop pictures

  root.LRFApp = {
    state, on, emit, start, planYear, setDate, select, setView, judge, onMap, arm, bedLabel, cropLabel,
    commit, undo, redo, lastChange, refuse, setLines, setOnMap, setShort, setUse, setGives, setPlantedIn, farmDates: assumeMod.farmDates, farmDatesPreview: assumeMod.farmDatesPreview, setFarmDates: assumeMod.setFarmDates, setFarmInfo: assumeMod.setFarmInfo, setOwnYields: assumeMod.setOwnYields, setNextBeds: assumeMod.setNextBeds, setPlace: assumeMod.setPlace, setHarvestOrder: assumeMod.setHarvestOrder, land, keepLand, backPhoto, setLookedAll: assumeMod.setLookedAll, draft: assumeMod.draft, saveDraft: assumeMod.saveDraft, onLeave: ask => asking.add(ask), offLeave: ask => asking.delete(ask), feature: assumeMod.feature, shows: assumeMod.shows, seenEngine: assumeMod.seenEngine, featuresAfter: assumeMod.featuresAfter, setFeature: assumeMod.setFeature, setFeatures: assumeMod.setFeatures, friendsFarm: assumeMod.friendsFarm, nurseryWord: assumeMod.nurseryWord, buyerDemand: assumeMod.buyerDemand, shareDrop: placeMod.shareDrop, applyShare: placeMod.applyShare, askShare: placeMod.askShare, asksToShare: placeMod.asksToShare, equalShares: placeMod.equalShares, planVarieties: placeMod.planVarieties, addVarieties: placeMod.addVarieties, sendToWait: placeMod.sendToWait, updatePlanting, updateBeds, removePlantings: placeMod.removePlantings, preview: placeMod.preview, place: placeMod.place, addPlantings: placeMod.addPlantings, openAhead: placeMod.openAhead, setAssumption: assumeMod.setAssumption, setGardenType: assumeMod.setGardenType, setStart: assumeMod.setStart, setStarts: assumeMod.setStarts, setYield: assumeMod.setYield, setSell: assumeMod.setSell, setSellV: assumeMod.setSellV, setLooked: assumeMod.setLooked, setHouseFarm: assumeMod.setHouseFarm, weeklyOverplanting: assumeMod.weeklyOverplanting, setWeeklyOverplanting: assumeMod.setWeeklyOverplanting, lastPicking: assumeMod.lastPicking, setLastPicking: assumeMod.setLastPicking, addThing: assumeMod.addThing, setThing: assumeMod.setThing, removeThing: assumeMod.removeThing, thingWaits: assumeMod.thingWaits, thingWhy: assumeMod.thingWhy, THING_UNITS: assumeMod.THING_UNITS, sellOps: assumeMod.sellOps, thingsAfter: assumeMod.thingsAfter,
    auditSurvey: assumeMod.auditSurvey, auditStudy: assumeMod.auditStudy, auditPreview: assumeMod.auditPreview, auditApply: assumeMod.auditApply, setPhone: assumeMod.setPhone,
    waiting: placeMod.waiting, waitingOne: placeMod.waitingOne, placeWaiting: placeMod.placeWaiting, removeWaiting: placeMod.removeWaiting, updateWaiting: placeMod.updateWaiting, runs: placeMod.runs, pickRefusal: placeMod.pickRefusal, addRun: placeMod.addRun, removeRun: placeMod.removeRun, runEditRecords: placeMod.runEditRecords, editMembers: placeMod.editMembers, previewRunEdit: placeMod.previewRunEdit, applyRunEdit: placeMod.applyRunEdit, harvestEntries: placeMod.harvestEntries, askedTwice: placeMod.askedTwice, answerTwice: placeMod.answerTwice, harvestProducts: placeMod.harvestProducts, harvestRows: placeMod.harvestRows, recordHarvest: placeMod.recordHarvest, recordHarvests: placeMod.recordHarvests, leaveHarvest: placeMod.leaveHarvest, correctHarvest: placeMod.correctHarvest, takeBackHarvest: placeMod.takeBackHarvest, startPlan, startOver, startPlanCheck, canStartPlan: () => isSample() && !state.unreadable && !elsewhere() && !save.cloudMayHoldPlan(),
    revise: assumeMod.assume, impact: assumeMod.impact, varietyRecord: work.varietyRecord, keepVarietyRecord: work.keepVarietyRecord, keepThumb: work.keepThumb, addPhotos: work.addPhotos, openFiles: save.openFiles, rebuildThumbs: work.rebuildThumbs, photoGaps: work.photoGaps, photoSource: work.photoSource, loadInventory: work.loadInventory, stockBlock: work.stockBlock, inventoryNow: work.inventoryNow, stockNow: work.stockNow, editStock: work.editStock, packsFor: work.packsFor, coverFor: work.coverFor, sowingOf: work.sowingOf, recordSowing: work.recordSowing, takeBackSowing: work.takeBackSowing, correctSowing: work.correctSowing, previewCorrection: work.previewCorrection, sowAgain: work.sowAgain, takeBackAgain: work.takeBackAgain, recordSowings: work.recordSowings, takeBackSowings: work.takeBackSowings, planSowings: work.planSowings, recordWork: work.recordWork, previewWork: work.previewWork, takeBackWork: work.takeBackWork, recountPlants: work.recountPlants, delayWork: work.delayWork, delayCheck: work.delayCheck, skipWork: work.skipWork, noteWork: work.noteWork, failedRange: work.failedRange, previewFailed: work.previewFailed, failedBuyerRisks: work.failedBuyerRisks, markFailed: work.markFailed, finishFailed: work.finishFailed, toldKitchen: work.toldKitchen, seasonRecords: work.seasonRecords, takeBackSeason: work.takeBackSeason, today: todayText, uid, storage: () => (shared.store ? shared.store.backend : 'memory'), pending: () => !!(shared.store && shared.store.pending),
    crewOpen: work.crewOpen, answerCrew: work.answerCrew, setCrewOwner: work.setCrewOwner, showCopy, takePhotos: save.takePhotos, sayCrew: save.refreshStatus,
    gardenPreview: assumeMod.gardenPreview, setGarden: assumeMod.setGarden, yieldOps: assumeMod.yieldOps, engineAfter: ops => E.create(withOps(state.plan, ops, 'do'), Lib),
    saveTrays: work.saveTrays, saveExtraTrays: work.saveExtraTrays, removeTrays: work.removeTrays, trayRecords: work.trayRecords, useBundled, keepMine, exportBackup: save.exportBackup, importBackup: save.importBackup, retrySave: save.retrySave,
    saveNow: save.saveNow, chooseFolder: save.chooseFolder, reconnectFolder: save.reconnectFolder, openFolderPlan: save.openFolderPlan, openMyFolder: save.openMyFolder, downloadStored: save.downloadStored, useShown: save.useShown, overwriteFolder: save.overwriteFolder, leaveFolder: save.leaveFolder, folder: save.folderInfo, saveToFolder: save.saveToFolder, isSample, setOwn: work.setOwn, saveWaterFeed: work.saveWaterFeed, setGardenFloor: assumeMod.setGardenFloor, editNursery: work.editNursery, setSupply: work.setSupply, setLiveSow: work.setLiveSow, traysToMonday: () => work.applyTrayStart(),
    snapshot: save.snapshot, snapshots: save.snapshots, restoreSnapshot: save.restoreSnapshot, deleteSnapshot: save.deleteSnapshot, downloadSnapshot: save.downloadSnapshot, contentKey, joined: save.joined, useMine: save.useMine, doneJoined: save.doneJoined, windowState: () => (shared.store ? shared.store.readOnly : ''), kept: () => (shared.store && shared.store.backend !== 'memory' ? shared.store.saveNow(state.plan).then(() => true, () => false) : Promise.resolve(false)), useThisWindow, keepAsks: save.keepAsks, sync: save.sync, syncInfo: save.syncInfo, linkService: save.linkService, snapshotsKept: save.snapsKept,
    photoCredits: work.photoCredits,
    storePhotos: work.storePhotos
  };
})(window);

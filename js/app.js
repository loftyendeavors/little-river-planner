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
    plan: null, engine: null, attic: null, extras: null, inventoryBase: null, inventoryAsked: null, packsBase: {}, keptThumbs: {}, bundled: null, mapImageUrl: '',
    date: new Date(), view: 'map', sel: null, armed: null,
    undo: [], redo: [], ready: false,
    mixing: null,   // the bed varieties are being dropped into one after another: { bedId, by: 'length' | 'rows' } (see shareDrop)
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
    changed: 'This window takes no more changes: the plan was changed in another window. Reload it to carry on.'
  }[shared.store && shared.store.readOnly] || '');
  const rebuild = () => { state.engine = E.create(state.plan, Lib); };
  /** What this app keeps beside a plan, apart from the plan's own records. It travels in a plan file's own note (see withOwn). */
  const OWN_KEYS = ['crates', 'trayStart', 'trays', 'groups', 'facts', 'waiting', 'supplies', 'runs', 'buyerDemand', 'harvestEntries', 'sales', 'saleItems', 'waterFeed'];
  /**
   * A fingerprint of what the plan says: the same for the same plan, whenever and wherever it was opened. The app's own
   * bookkeeping (when the plan was loaded, from which file) is left out. Sync and snapshots tell "changed" from "the same" by it.
   */
  function contentKey(plan = state.plan) {
    const mine = plan.lrfNext || {}, keep = {};
    for (const key of OWN_KEYS) if (mine[key] != null) keep[key] = mine[key];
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
  function select(sel) { state.sel = sel; if (sel) document.body.dataset.sel = sel.type; else delete document.body.dataset.sel; emit('sel'); }
  function setView(view) { state.view = view; document.body.dataset.view = view; emit('view'); }
  function arm(payload) { state.armed = payload; document.body.classList.toggle('armed', !!payload); emit('armed'); }

  const bedLabel = (b, eng = state.engine) => { const g = eng.gardenOf(b); return `${g ? g.name : 'Garden'} · ${eng.isTower(b) ? 'Tower ' : ''}${b.bed}`; };
  const cropLabel = (p, eng = state.engine) => { const c = eng.crop(p.cropId), v = eng.variety(p.varietyId); return v && v.name ? `${v.name} ${c ? c.name.toLowerCase() : ''}`.trim() : c ? c.name : 'Crop'; };
  const dollars = n => '$' + Math.round(n).toLocaleString('en-US');
  const FD = root.LRFFarmDates;
  const Thumbs = root.LRFThumbs;
  const SL = root.LRFSeedLib;
  const Trays = root.LRFTrays;
  const todayText = () => E.d2s(new Date());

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
      const key = { bed: 'beds', garden: 'gardens', variety: 'varieties', crop: 'crops' }[op.kind] || 'plantings', list = lists[key] || (lists[key] = (plan[key] || []).slice());
      const index = from ? list.findIndex(x => x.id === from.id) : -1;
      if (to && index >= 0) list[index] = to;
      else if (to) { if (direction === 'undo' && Number.isInteger(op.at) && op.at <= list.length) list.splice(op.at, 0, to); else list.push(to); }
      else if (index >= 0) { if (direction !== 'undo') op.at = index; list.splice(index, 1); }
    }
    return Object.assign(next, lists);
  }
  function adopt(plan, engine) {
    shared.lastTouch = Date.now();
    save.startOfDay();   // the plan as it stood before the first change of a day is kept as a snapshot
    state.plan = plan; state.engine = engine || E.create(plan, Lib);
    shared.store.save(state.plan);
    save.folderSoon();
    save.touchSync();
    emit('plan');
  }
  const touched = (ops, engine) => { const ids = new Set(); for (const op of ops) { if (['assume', 'garden', 'variety', 'crop', 'settings', 'map', 'inventory', 'trays', 'nursery', 'own'].includes(op.kind)) continue; if (op.kind === 'bed') { for (const p of engine.plantingsIn((op.after || op.before).id)) ids.add(p.id); } else if (op.after) ids.add(op.after.id); } return [...ids]; };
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
  function noted(ops) {
    const lists = { crop: 'crops', variety: 'varieties', garden: 'gardens', bed: 'beds' }, was = (state.plan.lrfNext || {}).facts || null;
    let facts = was;
    for (const op of ops) if (lists[op.kind] && op.after) facts = IO.note(facts, lists[op.kind], op.before, op.after, op.kind === 'crop' && Lib.crops.some(c => c.id === op.after.id));
    return JSON.stringify(facts) === JSON.stringify(was) ? ops : [...ops, { kind: 'own', key: 'facts', before: was, after: facts }];
  }
  function commit(label, ops, options = {}) {
    if (!ops.length) return false;
    // options.quiet: a refusal is said by the page that asked, where it was asked (Tasks says a refused delay on its row), not in a message
    if (movesHarvestedPlanting(ops)) return refuse('This planting has a recorded harvest. Take back its harvest entries before changing its planting date or bed, or removing it.', options.quiet);
    if (elsewhere()) return refuse(elsewhere(), options.quiet);
    // A sowing day set by hand belongs to the date it was set against: when the planting moves, the plan's own day applies again.
    ops = ops.map(op => { if (op.kind || !op.before || !op.after || !op.after.sowOn || op.after.liveTray || op.before.date === op.after.date || op.before.sowOn !== op.after.sowOn) return op; const after = { ...op.after }; delete after.sowOn; return { ...op, after }; });
    ops = settleLines(ops);
    if (!isSample()) ops = noted(ops);
    const plan = withOps(state.plan, ops, 'do'), engine = E.create(plan, Lib);
    const no = options.unchecked ? null : Rails.refusal(state.engine, engine, touched(ops, engine));
    if (no) return refuse(refusalText(no, engine), options.quiet);
    const step = { label, ops };
    state.undo.push(step);
    if (state.undo.length > 200) state.undo.shift();
    state.redo.length = 0;
    // options.page: the change is answered by the page's own answer (a drop on the map or the timeline), so the panel that shows
    // what it changed does not say it again (L3, DESIGN.md rule 3)
    state.last = { kind: 'saved', label, at: Date.now(), step, page: !!options.page };
    adopt(plan, engine);
    return true;
  }
  /** A change turned down before it reached commit (the layout's own guard rail): said the same way, in a toast and in the panel. */
  // quiet: the page that asked says it where it was asked, so it is kept from the panel's "Not changed" line and from every other
  // listener as well (one answer, DESIGN.md rule 3); the reason is left for that page in quietRefusal
  function refuse(text, quiet) { if (quiet) { shared.quietRefusal = text; return false; } state.last = { kind: 'refused', text, at: Date.now() }; toast(text); emit('refused'); return false; }
  /** The last change, as the panel says it: taken ("Saved", with its Undo while it is still the last step) or refused, and when. */
  function lastChange() {
    const l = state.last;
    if (!l) return null;
    return l.kind === 'saved' ? { kind: 'saved', label: l.label, at: l.at, canUndo: state.undo[state.undo.length - 1] === l.step, page: !!l.page } : { kind: 'refused', text: l.text, at: l.at };
  }
  /**
   * How a step is undone. While every record it touched is still as the step left it: as it was made ({ ops: the step's own }).
   * Once another device's changes have been taken in, a record may have moved on. Then only what the step itself changed is
   * taken back out of it, by the merge's own rules (the record after the step is the start, the record before it one side, the
   * record now the other): { ops, kept }, `kept` counting what stays as the other device left it. A step that recorded work or
   * seed is not taken out of a record that has moved on: null.
   */
  function undoWay(step) {
    const M = root.LRFMerge, plan = state.plan, lists = { bed: 'beds', garden: 'gardens', variety: 'varieties', crop: 'crops' };
    const whole = { assume: 'assumptions', settings: 'settings', map: 'map', inventory: 'seedInventory', trays: 'liveTrayPlans', nursery: 'nursery' };
    const listOf = op => lists[op.kind] || 'plantings';
    const now = op => (op.kind === 'own' ? (plan.lrfNext || {})[op.key] : whole[op.kind] ? plan[whole[op.kind]] : (plan[listOf(op)] || []).find(x => x.id === (op.after || op.before).id));
    const alike = (a, b) => (M ? M.same(a == null ? null : a, b == null ? null : b) : JSON.stringify(a == null ? null : a) === JSON.stringify(b == null ? null : b));
    const left = op => (op.kind === 'map' ? op.after || {} : op.after);
    if (step.ops.every(op => alike(now(op), left(op)))) return { ops: step.ops, kept: 0 };
    if (!M || !M.joinOne) return null;
    const worked = p => JSON.stringify([(p && p.done) || null, (p && p.workflow) || null]);
    const ops = [], made = [];
    let kept = 0;
    for (const op of step.ops) {
      const is = now(op);
      if (!op.kind && op.before == null && is && is.liveTray && step.ops.some(o => o.kind === 'trays')) { made.push([op, is]); continue; }   // a batch of a demand plan the step changed: below
      if (alike(is, left(op))) { ops.push(op); continue; }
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
      const listed = p => { const demand = plans.find(t => t.id === p.liveTray.planId); try { return !!demand && Trays.schedule(demand).batches.some(b => b.key === p.liveTray.key); } catch (_) { return false; } };
      // work can also be recorded in the records kept beside the plan (harvests, picks): read where they are loaded; where they are
      // kept and not loaded, nothing is taken out
      const kept0 = state.attic ? state.attic.rest || {} : ((plan.lrfNext || {}).attic || 'none') === 'none' ? {} : null, records = kept0 && { harvests: kept0.harvests, fieldRecords: kept0.fieldRecords };
      for (const [op, is] of made) if ((alike(is, left(op)) || (records && !Trays.locked(plan, is, records))) && !listed(is)) ops.push({ ...op, after: is }); else kept++;
    }
    return { ops, kept };
  }
  function clearGoneSelection() {
    if (!state.sel) return;
    if (state.sel.type === 'planting' && !state.engine.planting(state.sel.id)) select(null);
    else if (state.sel.type === 'waiting' && !waitingOne(state.sel.id)) select(null);
    else if ((state.sel.type === 'bed' || state.sel.type === 'opening') && !state.engine.bedOf(state.sel.bedId || state.sel.id)) select(null);
  }
  /** Take the last step back. `options.quiet`: the page that offered the Undo says so where it was pressed (N1), so no message. */
  function undo(options) {
    const quiet = !!options && options.quiet === true;
    if (elsewhere()) { refuse(elsewhere()); return; }
    const step = state.undo.pop();
    if (!step) return;
    const harvests = harvestEntries();
    if (harvests.length && step.ops.some(op => !op.kind && op.after && (!op.before || op.before.date !== op.after.date || op.before.bedId !== op.after.bedId) && harvests.some(x => x.plantingId === op.after.id))) {
      state.undo.push(step);
      return refuse('A harvest is recorded on this planting. Take back the harvest before undoing its dates or place.');
    }
    const way = undoWay(step);
    if (!way) { state.undo.push(step); refuse(`“${step.label}” cannot be undone by itself: it recorded work or seed, and another device has changed the same records since. Take the work back where it was recorded.`); return; }
    state.last = null;
    if (way.ops === step.ops) state.redo.push(step); else state.redo.length = 0;   // a step taken out part by part is not one to do again whole
    const twiceWas = state.joined ? save.bookedTwice(state.engine) : 0;   // counted only once another device's changes are in: before that a step cannot undo into taken ground
    if (way.ops.length) adopt(withOps(state.plan, way.ops, 'undo'));
    clearGoneSelection();
    const more = state.joined ? Math.max(0, save.bookedTwice(state.engine) - twiceWas) : 0;
    if (more) { toast(`Undid: ${step.label}. Another device has planted that ground since: ${UI.num(more)} more to settle.`); return; }
    if (!quiet) toast(way.kept ? `Undid: ${step.label}. ${way.kept} part${way.kept === 1 ? '' : 's'} of it stay${way.kept === 1 ? 's' : ''} as another device changed ${way.kept === 1 ? 'it' : 'them'}.` : `Undid: ${step.label}`);
  }
  function redo() {
    if (elsewhere()) { refuse(elsewhere()); return; }
    const step = state.redo.pop();
    if (!step) return;
    state.last = null;
    if (movesHarvestedPlanting(step.ops)) {
      state.redo.push(step);
      return refuse('A harvest is recorded on this planting. Its date and bed cannot be redone.');
    }
    state.undo.push(step); adopt(withOps(state.plan, step.ops, 'do'));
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
    const W = root.LRFWaterFeed;
    const shifts = ops.filter(op => !op.kind && op.before && op.after && op.before.bedId !== op.after.bedId);
    const moved = shifts.filter(op => op.after.tapeLines != null || op.after.tapeLinesAt != null);
    if (!W || !moved.length) return ops;
    const cameFrom = new Map(shifts.map(op => [op.after.id, op.before.bedId]));
    const eng = E.create(withOps(state.plan, ops, 'do'), Lib);
    return ops.map(op => {
      if (!moved.includes(op)) return op;
      const p = eng.planting(op.after.id), r = p && eng.calc(p);
      if (!r) return op;
      const [a, b] = W.spanOf(eng, p, r);
      const held = eng.plantingsIn(p.bedId).some(q => {
        if (q.id === p.id) return false;
        const x = eng.calc(q);
        if (!x) return false;
        const [c, d] = W.spanOf(eng, q, x);
        return c <= b && a <= d && cameFrom.get(q.id) !== op.before.bedId;
      });
      if (!held) return op;
      const after = { ...op.after }; delete after.tapeLines; delete after.tapeLinesAt;
      return { ...op, after };
    });
  }
  function updateBeds(ids, change, label) {
    const ops = ids.map(id => state.engine.bedOf(id)).filter(Boolean).map(before => ({ kind: 'bed', before, after: changed(before, change) }));
    return commit(label || 'Edit bed', ops);
  }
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
    const engine = E.create(withOps(state.plan, ops, 'do'), Lib), worthOf = e => F.build(e).rows.reduce((sum, r) => sum + r.worth, 0), was = worthOf(eng), now = worthOf(engine);
    let out = 0, back = 0;
    for (const p of engine.plan.plantings) { const q = eng.planting(p.id), a = !!q && F.useOf(eng, q).personal, b = F.useOf(engine, p).personal; if (b && !a) out++; else if (a && !b) back++; }
    if (!commit(label, ops, { unchecked: true })) return false;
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
    const F = root.LRFForecast, eng = state.engine, before = eng.planting(id);
    if (!before) return false;
    const beds = eng.thingsOf(before.cropId).filter(t => t.counts && t.from === 'bed'), want = value === 'first' || beds.some(t => t.id === value) ? value : null;
    if ((before.gives || null) === want) return false;
    const ops = [{ before, after: changed(before, { gives: want }) }], c = eng.crop(before.cropId), t = beds.find(x => x.id === want);
    const worthOf = e => F.build(e).rows.reduce((sum, r) => sum + r.worth, 0), was = worthOf(eng), now = worthOf(E.create(withOps(state.plan, ops, 'do'), Lib));
    const label = `${cropLabel(before)}: grown for ${want === 'first' ? `${c.name} only` : t ? `${t.name} only` : `both, by ${c.name}’s shares`}`;
    if (!commit(label, ops, { unchecked: true })) return false;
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
    const F = root.LRFForecast, eng = state.engine, before = eng.planting(id), r = before ? eng.calc(before) : null;
    if (!before || !r || !eng.isPerennial(r.c)) return false;
    const year = value == null || String(value).trim() === '' ? null : Math.round(+value), at = r.first.getFullYear();   // the planting's own first picking: a year saved never falls out of the box
    if (year != null && !(year >= 1900 && year <= at)) return refuse(`A stand picked in ${at} was planted in ${at} or before. Type a year up to ${at}, or empty the box for a mature stand.`);
    if ((Number.isInteger(before.plantedIn) ? before.plantedIn : null) === year) return false;
    const ops = [{ before, after: changed(before, { plantedIn: year }) }], next = E.create(withOps(state.plan, ops, 'do'), Lib);
    const worth = e => F.build(e).rows.reduce((sum, row) => sum + row.worth, 0), was = worth(eng), now = worth(next);
    const q = next.planting(id), age = next.standAge(q), y = next.yieldOf(q);
    const label = `${cropLabel(before)}, ${bedLabel(eng.bedOf(before.bedId))}: ${year == null ? 'year planted emptied' : `planted in ${year}`}`;
    const said = y && y.own ? 'its own yield stands' : !age || age.season >= 3 ? 'a mature stand' : age.season === 0 ? 'picked before it is planted: none counted' : `its ${age.season === 1 ? 'first' : 'second'} season, ${Math.round(age.share * 10) / 10}% of a mature stand’s yield`;
    if (!commit(label, ops, { unchecked: true })) return false;
    toast(`${label} · ${said} · ${worthSaid(was, now)} · no date moves`, { label: 'Undo', run: undo });
    return { was, now };
  }
  function removePlantings(ids, label) {
    // a batch tied to a weekly demand plan follows it: it is changed on Live trays, never removed by itself (LRFTrays.removable)
    const { ids: free, kept } = root.LRFTrays.removable(state.plan, ids), demand = p => ((state.plan.liveTrayPlans || []).find(t => t.id === p.liveTray.planId) || {}).name || 'its plan';
    if (kept.length && !free.length) return refuse(`${cropLabel(kept[0])} follows the weekly demand in ${demand(kept[0])}: it stays. Change its weeks or trays on Live trays, in Nursery.`);
    const ops = free.map(id => state.engine.planting(id)).filter(Boolean).map(before => ({ before, after: null }));
    if (!ops.length) return;
    const was = state.sel;
    if (state.sel && state.sel.type === 'planting' && ids.includes(state.sel.id)) select({ type: 'bed', id: ops[0].before.bedId });
    // a refused removal (a recorded harvest, another window) says why and stops: no "Removed", and no Undo that would take back
    // the step before it (#152, the running review)
    if (!commit(label || (ops.length === 1 ? `Remove ${cropLabel(ops[0].before)}` : `Remove ${ops.length} plantings`), ops)) {
      // Restore the pick before saying the refusal again so a slow redraw cannot age the answer out of the card.
      if (was !== state.sel) {
        const last = state.last;
        select(was);
        if (last?.kind === 'refused') return refuse(last.text);
      }
      return false;
    }
    toast((ops.length === 1 ? `Removed ${cropLabel(ops[0].before)}` : `Removed ${ops.length} plantings`) + (kept.length ? ` · ${kept.length} live-tray batch${kept.length === 1 ? '' : 'es'} stay${kept.length === 1 ? 's' : ''}: ${kept.length === 1 ? 'it follows' : 'they follow'} weekly demand` : ''), { label: 'Undo', run: undo });
  }

  // ─────────────────── placing plantings (drag, tap, move) ───────────────────
  const names = list => list.length <= 2 ? list.join(' and ') : `${list[0]} and ${list.length - 1} more`;
  function heldText(result) {
    const first = (result.blockers || []).slice().sort((a, b) => a.from - b.from)[0];
    if (!first) return 'No room for these dates';
    if (first.rest) return `Resting until ${day(first.through)}`;
    return `Held by ${cropLabel(first.p)} ${first.through === Infinity ? 'all season' : first.from > result.from ? 'from ' + day(first.r.field) : 'until ' + day(first.through)}`;
  }
  /**
   * Check a drop without changing anything: used for live feedback while dragging.
   * target: { bedId, date, along?, across? }. Returns the proposal plus `text` to show.
   */
  /** Whether a drop on held ground asks to split or replace: only what comes from the library, and only on the map. */
  const asksToShare = payload => !!payload && !payload.plantingId && !payload.waitingId && state.view === 'map';
  function preview(payload, target) {
    const eng = state.engine, bed = eng.bedOf(target.bedId);
    if (payload.waitingId) return previewWaiting(payload.waitingId, target);
    let res = Rails.propose(eng, payload, target);
    // A trade is only offered where the grower can see it coming: while dragging.
    const mixingHere = !!state.mixing && state.mixing.bedId === target.bedId;
    if (res.state === 'blocked' && res.why === 'held' && payload.plantingId && !target.noSwap) res = Rails.swap(eng, payload, target) || res;
    // Ground that is held can be shared, or what holds it replaced: the drop asks which (shareDrop). Only a crop or a variety brought
    // from the library onto the map asks (asksToShare). A planting that is moved, on the map or on the timeline, trades places where
    // it can and is otherwise refused: two plantings brought up against each other are not offered a share of one bed. A pass over
    // every bed while something is in the air only asks whether the question would arise; the bed under the pointer gets the ways worked out.
    if (res.state === 'blocked' && res.why === 'held' && asksToShare(payload) && !target.noSwap && bed && eng.isSoilBed(bed)) {
      const sh = sharing(eng, payload, target);
      if (sh && (target.survey ? !sh.no.replace : sh.length || sh.rows || sh.replace)) res = { ...res, state: 'split', share: sh };
      else if (sh && sh.no.replace && sh.no.replace.who) res = { ...res, fixedBy: sh.no.replace };
    }
    const unit = bed ? eng.capUnit(bed) : 'ft', r = res.r, harvest = r ? `harvest ${span(r.first, r.last)}` : '';
    if (res.state === 'split') {
      const way = mixingHere && res.share[state.mixing.by];
      res.text = way ? (state.mixing.by === 'rows' ? `Splits the rows again: ${UI.num(way.each)} of ${UI.num(way.total)} each` : `Splits again: ${UI.num(way.each, 1)} ft each`) : `${heldText(res)} · drop to ${res.share.length || res.share.rows || target.survey ? 'split or replace' : 'replace'}`;
    } else if (res.fixedBy) res.text = `${heldText(res)}, and ${{ recorded: 'it is already recorded as sown or planted', standing: 'it stands for years', tray: 'it follows weekly demand' }[res.fixedBy.why] || 'it cannot give up ground'}`;
    else if (res.state === 'swap') res.text = `Trade places with ${names(res.traded.map(q => cropLabel(q)))}`;
    else if (res.state === 'ok') res.text = payload.plantingId ? `${payload.copy ? 'Copy' : 'Move'} here · ${harvest}` : `${day(r.field)} · ${harvest}`;
    else if (res.state === 'partial') {
      const rows = res.rect && res.rect.rows && res.rect.rows.count < res.rect.rows.total ? `${res.rect.rows.count} of ${res.rect.rows.total} rows · ` : '';
      res.text = `${rows}${UI.num(r.physicalLength, 1)} ${unit} free${res.was && res.shrunk ? ` (it has ${UI.num(res.was.len, 1)})` : ''} · ${harvest}`;
    } else res.text = { space: 'Not a growing space', crop: 'This crop cannot be planned here', 'micro-needs-bench': 'Microgreens go on a living-tray bench', 'bench-needs-micro': 'This bench takes living trays only', 'no-count': 'This bench has no tray count yet', 'too-long': 'Does not fit this space', pool: 'Live trays follow weekly demand: change it under Live trays, in the Nursery view' }[res.why] || heldText(res);
    return res;
  }
  // ─────────────────── plantings with no bed yet ───────────────────
  // A planting sent off its bed waits to be placed (and a series, before 0.84, could leave some). They live in a list of their own beside the plan (lrfNext.waiting), so nothing
  // counts them: not seeds required, sowing lists, bench load nor the forecast. Putting one on a bed makes it a planting like any other,
  // on its own date, through the same guard rails. Every change to the list is one step that can be undone.
  const Ahead = root.LRFSuccession;
  const waiting = () => Ahead.waiting(state.plan);
  const waitingOne = id => waiting().find(w => w.id === id) || null;
  const waitingOp = after => ({ kind: 'own', key: 'waiting', before: (state.plan.lrfNext || {}).waiting || null, after: after.length ? after : null });
  /** What a drop of a waiting planting would do in a space. It keeps its own date; `target.survey` is the quick pass over every space. */
  function previewWaiting(id, target) {
    const eng = state.engine, w = waitingOne(id), bed = eng.bedOf(target.bedId);
    if (!w) return { state: 'blocked', why: 'gone', text: 'That planting is no longer waiting' };
    const res = Ahead.landing(eng, w, target, { quick: !!target.survey }), unit = bed ? eng.capUnit(bed) : 'ft', r = res.r, harvest = r ? `harvest ${span(r.first, r.last)}` : '';
    if (res.state === 'ok') res.text = `${day(r.field)} · ${harvest}`;
    else if (res.state === 'split') res.text = `Held by ${cropLabel(res.holder.p)} then · drop to share the bed`;
    else if (res.state === 'partial') {
      const rows = res.rect && res.rect.rows && res.rect.rows.count < res.rect.rows.total ? `${res.rect.rows.count} of ${res.rect.rows.total} rows · ` : '';
      res.text = `${rows}${UI.num(r.physicalLength, 1)} ${unit} free${res.wants ? ` (it asks for ${UI.num(res.wants, 1)})` : ''} · ${eng.isSoilBed(bed) ? 'drop to choose' : harvest}`;
    } else res.text = { space: 'Not a growing space', crop: 'This crop cannot be planned here', 'micro-needs-bench': 'Microgreens go on a living-tray bench', 'bench-needs-micro': 'This bench takes living trays only', 'no-count': 'This bench has no tray count yet', 'too-long': 'Does not fit this space', pool: 'Live trays follow weekly demand: change it under Live trays, in the Nursery view' }[res.why] || heldText(res);
    return res;
  }
  /**
   * Put a waiting planting on a bed. A free bed takes it whole. A soil bed that is held then by one crop, or only partly free, asks how
   * the bed is to be shared (`pick` answers without asking: 'free', or { id: 'length' | 'rows', n }). Resolves to the planting, or null.
   */
  async function placeWaiting(id, bedId, aim = {}, pick) {
    const eng = state.engine, w = waitingOne(id), bed = eng.bedOf(bedId);
    if (!w || !bed) return null;
    const result = previewWaiting(id, { bedId, ...aim });
    if (result.state === 'blocked') { toast(result.why === 'held' ? heldSaid(bed, result, { waitingId: id }, E.s2d(w.date)) : result.text); return null; }
    let ops, p;
    if (result.state === 'ok' || !eng.isSoilBed(bed) || pick === 'free') { if (!result.p || result.state === 'split') return null; p = result.p; ops = [{ before: null, after: p }]; }
    else {
      let made = null;
      if (pick && pick.id) { const way = (result.ways || []).find(x => x.id === pick.id); made = way ? way.make(pick.n == null ? way.def : pick.n) : null; }
      else { const answer = root.LRFSeries ? await root.LRFSeries.share(w, bed, result) : null; made = answer === 'free' ? { ops: [{ before: null, after: result.p }], p: result.p } : answer; }
      if (!made) { if (pick) toast('That way of sharing the bed does not fit.'); return null; }
      if (state.engine !== eng) { toast('The plan changed meanwhile. Nothing was placed.'); return null; }
      ops = made.ops.slice(); p = made.p;
    }
    ops.push(waitingOp(waiting().filter(x => x.id !== id)));
    const what = cropLabel(p), shared = ops.length > 2;
    if (!commit(shared ? `Place ${what}, sharing ${bedLabel(bed)}` : `Place ${what}`, ops, { page: true })) return null;
    select({ type: 'planting', id: p.id });
    const r = state.engine.calc(p), unit = state.engine.capUnit(bed), f = state.engine.footprint(p, r);
    const size = f && f.rows && f.rows.count < f.rows.total ? ` · ${f.rows.count} of ${f.rows.total} rows` : r.partial ? ` · ${UI.num(r.physicalLength, 1)} ${unit}` : '';
    toast(`${what} → ${bedLabel(bed)} · ${day(r.field)}${size}`, { label: 'Undo', run: undo });
    return p;
  }
  // ─────────────────── a run of successions (E4) ───────────────────
  // A run is kept as a record of its own beside the plan (lrfNext.runs), and each of its plantings carries run: { id, n, gap }.
  // Its plantings are plantings like any other: they count everywhere, and go through the same guard rails.
  const runs = () => Ahead.runs(state.plan);
  const runsOp = after => ({ kind: 'own', key: 'runs', before: (state.plan.lrfNext || {}).runs || null, after: after.length ? after : null });
  /**
   * Add a run as one step, which one Undo takes back: its record and every planting LRFSuccession.planRun found a bed for.
   * Refused whole, with nothing added, when the result is an error or has no sowing, when the run is already in the plan, or when
   * the guard rails turn down any one of its plantings (the plan changed after it was worked out). True when it was added.
   */
  function addRun(result, label) {
    if (!result || result.error || !result.run || !Ahead.isRun(result.run) || !Array.isArray(result.sowings) || !result.sowings.length) return refuse((result && result.error) || 'Nothing to add: no planting of this succession has a bed.');
    if (runs().some(r => r.id === result.run.id)) return refuse('That succession is already in the plan.');
    const ps = result.sowings.map(s => s.p);
    if (ps.some(p => !p || !p.run || p.run.id !== result.run.id || state.engine.planting(p.id))) return refuse('That succession was worked out on another plan. Nothing was added.');
    const crop = state.engine.crop(result.run.cropId), n = ps.length;
    return commit(label || `Add a succession of ${crop ? crop.name.toLowerCase() : 'a crop'}: ${n} planting${n === 1 ? '' : 's'}`, [...ps.map(p => ({ before: null, after: p })), runsOp([...runs(), result.run])]);
  }
  /**
   * Take a run's record out, as one step. Its plantings stay, as plain plantings (their mark of the run is taken off, nothing else
   * of them changes), unless options.plantings: then they go with it. True when it was taken out.
   */
  function removeRun(id, options = {}, label) {
    const list = runs(), record = list.find(r => r.id === id);
    if (!record) return false;
    const mine = state.plan.plantings.filter(p => p.run && p.run.id === id), crop = state.engine.crop(record.cropId), what = crop ? crop.name.toLowerCase() : 'a crop';
    const ops = mine.map(before => { if (options.plantings) return { before, after: null }; const after = { ...before }; delete after.run; return { before, after }; });
    // a planting of the run sent to To place waits with its mark of the run: it goes with the run, or loses the mark, as the others do (Codex on #103)
    const list0 = waiting(), held = list0.filter(w => w.run && w.run.id === id);
    if (held.length) ops.push(waitingOp(options.plantings ? list0.filter(w => !(w.run && w.run.id === id)) : list0.map(w => { if (!(w.run && w.run.id === id)) return w; const after = { ...w }; delete after.run; return after; })));
    if (options.plantings && state.sel && state.sel.type === 'planting' && mine.some(p => p.id === state.sel.id)) select(null);
    // nothing takes new ground: a planting given up, or the same planting less its mark, never overlaps anything it did not already
    const n = mine.length + held.length;
    return commit(label || (options.plantings ? `Remove a succession of ${what} and its ${n} planting${n === 1 ? '' : 's'}` : `Remove a succession of ${what}, keeping its plantings`), [...ops, runsOp(list.filter(r => r.id !== id))], { unchecked: true });
  }
  /** Preserve planting identity, bed geometry and recorded work throughout a bulk edit. */
  const harvestEntries = () => state.plan.lrfNext?.harvestEntries || [];
  function harvestProducts(p) {
    const eng = state.engine, r = p && eng.calc(p), y = r && eng.yieldOf(p,r);
    return y ? (eng.soldOf(p,r,y) || [y]).map(item => ({
      thing: item.thing || '', name: item.thing ? item.name : eng.crop(p.cropId).name, unit: item.unit
    })) : [];
  }
  function movesHarvestedPlanting(ops) {
    const ids = new Set(harvestEntries().map(x => x.plantingId));
    return ids.size > 0 && ops.some(op => !op.kind && op.before && ids.has(op.before.id) &&
      (!op.after || op.after.date !== op.before.date || op.after.bedId !== op.before.bedId));
  }
  function recordHarvest(input) {
    const p = state.engine.planting(input.plantingId), product = harvestProducts(p).find(x => x.thing === input.thing && x.unit === input.unit);
    const when = E.s2d(input.date);
    if (!product || !E.validDate(when) || E.d2s(when) !== input.date || input.date > todayText()) return refuse('Choose a planting, its selling unit and a harvest date on or before today.');
    const values = [input.marketable, input.culls];
    if (!input.id || values.some(v => !Number.isFinite(v) || v < 0 || (root.LRFForecast.counted(product.unit) && !Number.isSafeInteger(v))) || !values.some(v => v > 0)) return refuse('Enter a positive harvest quantity. Use whole numbers for items sold by count.');
    const before = harvestEntries();
    if (before.some(x => x.id === input.id)) return false;
    const entry = {id:input.id, plantingId:p.id, cropId:p.cropId, date:input.date, name:product.name, unit:product.unit, thing:product.thing,
      space:bedLabel(state.engine.bedOf(p.bedId)), marketable:input.marketable, culls:input.culls};
    return commit('Record harvest', [{kind:'own',key:'harvestEntries',before:state.plan.lrfNext?.harvestEntries || null,after:[...before,entry]}], {page:true});
  }
  function takeBackHarvest(id) {
    const before = harvestEntries(), after = before.filter(x => x.id !== id);
    return before.length !== after.length && commit('Take back harvest entry', [{kind:'own',key:'harvestEntries',before,after:after.length ? after : null}], {page:true});
  }
  async function runEditRecords() {
    const attic = await save.loadAttic();
    return attic.rest || {};
  }
  function editMembers(id, records) {
    const mine = [...Ahead.runPlantings(state.plan, id), ...waiting().filter(p => p.run?.id === id)];
    return mine.sort((a, b) => a.run.n - b.run.n).map(p => ({
      p, locked: !!p.liveTray || Trays.locked(state.plan, p, records)
    }));
  }
  function previewRunEdit(id, input, records) {
    const plan = state.plan, eng = state.engine, run = runs().find(x => x.id === id);
    if (!run) return { error: 'This succession is no longer in the plan.' };
    const shift = Number(input.shift), every = input.every === '' ? null : Number(input.every);
    if (!Number.isInteger(shift) || Math.abs(shift) > 366 || (every !== null && (!Number.isInteger(every) || every < 1 || every > 366))) return { error: 'Enter whole days. Shift up to 366 days or space plantings 1–366 days apart.' };
    if (every !== null && run.reach === 'refill') return { error: 'Back to back plantings follow each bed as it clears: shift them, they are not spaced again.' };
    const members = editMembers(id, records), first = members.find(x => !x.locked && !input.drop.includes(x.p.id));
    const rows = [], ops = [], held = new Map();
    for (const { p, locked } of members) {
      let after = p;
      if (!locked && input.drop.includes(p.id)) after = null;
      else if (!locked && first) {
        const delta = every === null ? shift : E.dayDiff(E.s2d(first.p.date), E.s2d(p.date)) + shift + (p.run.n - first.p.run.n) * every;
        if (delta) {
          after = { ...p, date: E.d2s(E.addDays(E.s2d(p.date), delta)) };
          if (p.sowOn && E.validDate(E.s2d(p.sowOn))) after.sowOn = E.d2s(E.addDays(E.s2d(p.sowOn), delta));
        }
        if (every !== null && every !== p.run.gap) after = { ...after, run: { ...p.run, gap: every } };
      }
      rows.push({ before: p, after, locked });
      if (after === p) continue;
      if (p.bedId) ops.push({ before: p, after });
      else held.set(p.id, after);
    }
    if (held.size) ops.push(waitingOp(waiting().map(p => held.has(p.id) ? held.get(p.id) : p).filter(Boolean)));
    const next = ops.length ? E.create(withOps(plan, ops, 'do'), Lib) : eng;
    let error = '';
    for (const { before, after } of rows) {
      if (!after || !after.bedId || after.date === before.date) continue;
      const r = next.calc(after);
      if (!r) { error = 'This planting has no valid growing space.'; break; }
      const trouble = Ahead.seasonTrouble(next, after, r);
      if (trouble) { error = bedLabel(r.b, next) + ' · ' + trouble; break; }
    }
    const conflict = Rails.refusal(eng, next, touched(ops, next));
    if (conflict) error = refusalText(conflict, next);
    const weeks = [];
    if (ops.length) {
      const F = root.LRFForecast, years = new Set(), crops = new Set();
      for (const {before, after} of rows.filter(m => m.before !== m.after)) {
        for (const [engine, p] of [[eng,before],[next,after]]) {
          const r = p?.bedId && engine.calc(p);
          if (!r) continue;
          crops.add(p.cropId);
          const y = engine.yieldOf(p,r);
          if (!y) continue;
          for (const part of engine.soldOf(p,r,y) || [y]) {
            const from = part.first || r.first, last = E.addDays(part.last || r.last, Math.max(0, Math.ceil((part.keep || 0) * 7) - 1));
            for (let year = from.getFullYear(); year <= last.getFullYear(); year++) years.add(year);
          }
        }
      }
      for (const year of [...years].sort()) {
        const options = {year, use:'commercial'}, base = F.kept(eng,options), trial = F.kept(next,options);
        const relevant = m => new Map(m.rows.filter(r => crops.has(r.cropId)).map(r => [r.key, r]));
        const a = relevant(base), b = relevant(trial), keys = new Set([...a.keys(), ...b.keys()]);
        for (const week of F.periods(base, 'week')) {
          for (const key of keys) {
            const old = a.get(key), now = b.get(key), crop = now || old;
            const was = old ? F.sum(old.days, week.i0, week.i1) : 0, total = now ? F.sum(now.days, week.i0, week.i1) : 0;
            if (Math.abs(was - total) > 0.00001) weeks.push({start:week.start, name:crop.name, unit:crop.unit, was, total});
          }
        }
      }
    }
    return { plan, ops, rows, next, weeks, error };
  }
  function applyRunEdit(preview) {
    if (!preview || preview.plan !== state.plan) return refuse('The plan changed. Preview the succession again.');
    if (preview.error || !preview.ops.length) return false;
    return commit('Edit remaining succession plantings', preview.ops, { page: true });
  }
  function removeWaiting(ids, label) {
    const gone = new Set(ids), list = waiting(), left = list.filter(w => !gone.has(w.id)), n = list.length - left.length;
    if (!n) return false;
    if (state.sel && state.sel.type === 'waiting' && gone.has(state.sel.id)) select(null);
    const said = label || (n === 1 ? `Remove ${cropLabel(list.find(w => gone.has(w.id)))}, not yet placed` : `Remove ${n} plantings not yet placed`);
    if (!commit(said, [waitingOp(left)])) return false;
    toast(n === 1 ? `Removed ${cropLabel(list.find(w => gone.has(w.id)))}. It had no bed yet.` : `Removed ${n} plantings that had no bed yet`, { label: 'Undo', run: undo });
    return true;
  }
  /** Change a waiting planting: its date, its variety, the feet it asks for. Still no bed, still counted nowhere. */
  function updateWaiting(id, change, label) {
    const list = waiting(), before = list.find(w => w.id === id);
    if (!before) return false;
    const after = changed(before, change);
    delete after.bedId;
    if (!Ahead.isWaiting(after)) { toast('Choose a real calendar date.'); return false; }
    return commit(label || 'Change a planting not yet placed', [waitingOp(list.map(w => w.id === id ? after : w))]);
  }

  const sameSpot = (a, b) => a.bedId === b.bedId && a.date === b.date && (a.ft || 0) === (b.ft || 0) && (a.trays || 0) === (b.trays || 0) && (a.startFt || 0) === (b.startFt || 0) && JSON.stringify(a.bedLayout || null) === JSON.stringify(b.bedLayout || null);
  // ── a bed that is held: split it, or replace what is there ──
  let sharedMemo = { eng: null, key: '', value: null };
  /** Rails.share for a drop, remembered while the pointer stays on the same foot of the same bed. */
  function sharing(eng, payload, target) {
    const key = `${target.survey ? 'q' : 'f'}|${target.bedId}|${+target.date}|${JSON.stringify(payload)}|${target.along == null ? '' : Math.round(target.along)}`;
    if (sharedMemo.eng !== eng || sharedMemo.key !== key) sharedMemo = { eng, key, value: Rails.share(eng, payload, target, target.survey ? { quick: true } : {}) };
    return sharedMemo.value;
  }
  function setMixing(next) {
    const was = state.mixing;
    if ((was && was.bedId) === (next && next.bedId) && (was && was.by) === (next && next.by)) return;
    state.mixing = next; emit('mixing');
  }
  const worthOf = eng => root.LRFForecast.build(eng).rows.reduce((n, r) => n + r.worth, 0);
  const worthSaid = (was, now) => Math.abs(now - was) >= 0.5 ? `projected revenue goes from ${dollars(was)} to ${dollars(now)}` : `projected revenue stays ${dollars(now)}`;
  const plantsSaid = x => `${cropLabel(x.p)} goes from ${UI.num(x.was.plants)} plant${x.was.plants === 1 ? '' : 's'} to ${UI.num(x.now.plants)}`;
  /** What each way would do, in a line, said before it is chosen. */
  function shareLines(sh, payload) {
    const eng = state.engine, what = cropLabel(sh.base), bed = sh.bed, cap = eng.capOf(bed), out = {};
    const held = way => way.shares.filter(x => !x.isNew && x.was && x.was.plants !== x.now.plants), counts = way => { const list = held(way); return list.length ? ` ${plantsSaid(list[0])}${list.length > 1 ? `, and ${list.length - 1} more likewise` : ''}.` : ''; };
    if (sh.length) {
      const w = sh.length, n = w.shares.length, mine = w.shares.find(x => x.isNew) || w.shares[w.shares.length - 1];
      out.length = w.equal ? `${n === 2 ? `${cropLabel(w.shares.find(x => x !== mine).p)} and ${what} take` : `All ${n} take`} ${UI.num(w.each, 1)} ft each of ${UI.num(cap, 1)}.${counts(w)}`
        : `${held(w).length ? cropLabel(held(w)[0].p) : 'The share it is dropped on'} keeps ${UI.num(held(w).length ? held(w)[0].now.len : w.each, 1)} ft and ${what} takes ${UI.num(w.each, 1)}.${counts(w)}`;
    }
    if (sh.rows) { const w = sh.rows, n = w.shares.length; out.rows = `${n === 2 ? `${cropLabel(w.shares.find(x => !x.isNew).p)} keeps ${UI.num(w.each)} of ${UI.num(w.total)} rows and ${what} takes ${UI.num(w.each)}` : `All ${n} take ${UI.num(w.each)} of ${UI.num(w.total)} rows each`}.${counts(w)}`; }
    if (sh.replace) { const gone = sh.holders.map(o => cropLabel(o.p)), one = gone.length === 1; out.replace = `${what} takes ${sh.replace.r && sh.replace.r.partial ? 'the ground' : 'the bed'}. ${names(gone)} ${one ? 'leaves it and waits' : 'leave it and wait'} under To place, with ${one ? 'its date' : 'their dates'}.`; }
    return out;
  }
  let asking = null;
  /** The question, asked at the bed: split the length, split the rows, or replace. Resolves to the way chosen, or null. Nothing changes until one is. */
  function askShare(sh, payload) {
    if (asking) asking(null);
    return new Promise(resolve => {
      const bed = sh.bed, lines = shareLines(sh, payload), first = sh.holders.slice().sort((a, b) => a.from - b.from)[0], n = sh.holders.length;
      const done = value => { if (asking !== done) return; asking = null; root.removeEventListener('keydown', onKey, true); root.removeEventListener('pointerdown', onAway, true); box.remove(); resolve(value); };
      const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); done(null); } };
      const onAway = e => { if (!box.contains(e.target)) done(null); };
      const way = (id, title, line) => line ? h('button.fix-btn', { type: 'button', dataset: { way: id }, onclick: () => done(id) }, h('b', title), h('small', line)) : null;
      const through = Math.max(...sh.holders.map(o => +o.through)), until = Number.isFinite(through) ? `to ${day(new Date(through))}` : 'for the rest of the season';
      const not = [['length', 'the length'], ['rows', 'the rows']].filter(([id]) => !sh[id] && sh.no[id] && !['rows'].includes(sh.no[id].why)).map(([id, word]) => `${word} cannot be split here (${{ short: 'a share would be under a foot', crowded: 'another crop lies in the feet that would be given up', fit: 'it would not fit' }[sh.no[id].why] || 'it would not fit'})`);
      const box = h('div.share-ask', { id: 'shareAsk', role: 'dialog', 'aria-label': `${bedLabel(bed)} is held` },
        h('button.icon-btn.close', { type: 'button', id: 'shareAskClose', 'aria-label': 'Close', title: 'Close. Nothing is planted.', onclick: () => done(null) }, '×'),
        h('p.share-ask-head', h('b', `${bedLabel(bed)} is held by ${n === 1 ? cropLabel(first.p) : `${cropLabel(first.p)} and ${n - 1} more`}`), h('small', `${day(first.r.field)} ${until}. No date changes, whichever you choose.`)),
        h('div.fix-actions', way('length', 'Split the length', lines.length), way('rows', 'Split the rows', lines.rows), way('replace', 'Replace', lines.replace)),
        not.length ? h('p.help', { id: 'shareAskNot' }, `${not.join('; ').replace(/^./, c => c.toUpperCase())}.`) : null,
        sh.length || sh.rows ? h('p.help', 'After a split, the next variety dropped on this bed splits it again without asking, until you press Done.') : null);
      document.body.append(box);
      // beside the bed where it is drawn; in the middle of the page where it is not (a drop on the Timeline)
      const el = state.view === 'map' ? document.querySelector(`#mapBeds [data-bed="${CSS.escape(bed.id)}"]`) : null, at = el ? el.getBoundingClientRect() : null, w = box.offsetWidth, hgt = box.offsetHeight, vw = root.innerWidth, vh = root.innerHeight;
      const left = at ? (at.right + 14 + w <= vw - 8 ? at.right + 14 : at.left - 14 - w >= 8 ? at.left - 14 - w : Math.max(8, vw - w - 8)) : (vw - w) / 2, top = at ? Math.min(Math.max(60, at.top), Math.max(60, vh - hgt - 8)) : Math.max(60, (vh - hgt) / 3);
      box.style.left = `${Math.round(left)}px`; box.style.top = `${Math.round(top)}px`;
      asking = done;
      root.addEventListener('keydown', onKey, true);
      setTimeout(() => { if (asking === done) root.addEventListener('pointerdown', onAway, true); }, 0);
      const firstBtn = box.querySelector('.fix-btn'); if (firstBtn) firstBtn.focus();
    });
  }
  /** Make the split or the replacement, in one step, and say what it did. */
  function applyShare(payload, sh, by) {
    const eng = state.engine, way = sh[by], bed = sh.bed;
    if (!way) return null;
    const ops = way.ops.slice(), what = cropLabel(way.p), where = bedLabel(bed);
    if (by === 'replace') ops.push(waitingOp([...waiting(), ...way.waiting]));
    const gone = sh.holders.map(o => cropLabel(o.p));
    const label = by === 'replace' ? `Replace ${names(gone)} with ${what}` : `Split ${where} for ${what}`;
    const was = worthOf(eng);
    if (!commit(label, ops, { page: true })) return null;
    const now = worthOf(state.engine), n = way.shares.length;
    setMixing(by === 'replace' ? null : { bedId: bed.id, by });
    select({ type: 'planting', id: way.p.id });
    toast(by === 'replace' ? `${what} took ${where} · ${names(gone)} ${gone.length === 1 ? 'waits' : 'wait'} under To place · ${worthSaid(was, now)}`
      : `${what} → ${where} · ${by === 'rows' ? `${UI.num(way.each)} of ${UI.num(way.total)} rows` : `${UI.num(way.each, 1)} ft`}${way.equal && n > 2 ? `, as each of the ${n} has` : ''} · ${worthSaid(was, now)}`, { label: 'Undo', run: undo });
    return state.engine.planting(way.p.id);
  }
  /** A drop onto ground that is held: asked once a bed, then split the same way again for as long as that bed is being mixed. */
  async function shareDrop(payload, target, result) {
    const eng = state.engine, sh = result.share.length || result.share.rows || result.share.replace ? result.share : Rails.share(eng, payload, target);
    let by = state.mixing && state.mixing.bedId === target.bedId && sh[state.mixing.by] ? state.mixing.by : null;
    if (!by) {
      by = await askShare(sh, payload);
      if (!by) return null;
      if (state.engine !== eng) { toast('The plan changed meanwhile. Nothing was planted.'); return null; }
    }
    return applyShare(payload, sh, by);
  }
  /** Equal shares again for the plantings that stand together with this one. */
  function equalShares(plantingId) {
    const eng = state.engine, p = eng.planting(plantingId), group = p ? Rails.mates(eng, p) : [];
    if (group.length < 2) return false;
    const res = Rails.equalize(eng, group.map(x => x.p.id)), bed = eng.bedOf(p.bedId);
    if (res.no) { toast({ recorded: `${cropLabel(res.who)} is already recorded as sown or planted: its ground is not changed.`, standing: `${cropLabel(res.who)} stands for years: its ground is not changed.`, rows: 'The rows of this bed do not divide evenly among them.', short: 'A share would come to under a foot.' }[res.no] || 'They cannot be given equal shares as they stand.'); return false; }
    if (!res.ops.length) { toast('They already have equal shares.'); return false; }
    const was = worthOf(eng);
    const twice = Rails.cleanup(eng).groups.length;
    if (!commit(`Equal shares in ${bedLabel(bed)}`, res.ops)) return false;
    const settled = twice - Rails.cleanup(state.engine).groups.length;   // where they were booked into the same ground, sharing it settles that
    toast(`Equal shares in ${bedLabel(bed)}${settled > 0 ? ' · that ground is no longer booked twice' : ''} · ${worthSaid(was, worthOf(state.engine))}`, { label: 'Undo', run: undo });
    return true;
  }
  /**
   * Several varieties in the bed a planting stands in: each variety named becomes a planting of its own beside it, with its date
   * and its choices, and the bed is shared again in equal parts among all that stand in it together (Rails.equalize).
   * Worked out here without changing anything.
   * Returns { ops, added, n, bed, by, len, plants: [was, now] } or { no: the reason in words }.
   */
  function planVarieties(plantingId, varietyIds, by = 'length') {
    const eng = state.engine, p0 = eng.planting(plantingId), bed = p0 && eng.bedOf(p0.bedId);
    if (!p0 || !bed || !eng.isSoilBed(bed)) return { no: 'Only a bed in the ground can be divided this way.' };
    if (!varietyIds.length) return { no: 'Tick the varieties to add.' };
    // each variety is a copy of the planting: its date and its choices, another variety, no record of work, and ground of its own
    const drafts = varietyIds.map(varietyId => { const d = { ...p0, id: uid(), varietyId }; for (const key of ['variety', 'done', 'workflow', 'flagReviews', 'planningSource', 'standId', 'plantedIn', 'tasks', 'failed', 'sowOn', 'seat', 'ft', 'startFt', 'bedLayout', 'run', 'tapeLines', 'tapeLinesAt']) delete d[key]; return d; });
    const group = Rails.mates(eng, p0), res = Rails.equalize(eng, group.length ? group.map(x => x.p.id) : [p0.id], { extra: drafts, by });
    if (res.no) return { no: res.who ? `${cropLabel(res.who)} cannot give up ground: it ${{ recorded: 'is already recorded as sown or planted', standing: 'stands for years', tray: 'follows weekly demand' }[res.no] || 'is held'}.`
      : res.no === 'rows' ? (by === 'rows' ? 'The rows of this bed do not divide evenly among that many, or the bed is already shared along its length.' : 'This bed is shared by rows: choose By rows.')
        : res.no === 'short' ? 'A share would come to under a foot.' : 'They would not fit beside what else is planted in this bed on those days.' };
    const mine = res.shares.find(x => x.p.id === plantingId), r0 = eng.calc(p0);
    return { ops: res.ops, added: drafts.map(d => d.id), n: (group.length || 1) + drafts.length, bed, by, len: mine ? mine.now.len : r0.physicalLength, rows: by === 'rows' ? { count: res.each, total: res.total } : null, plants: [r0.plants, mine ? mine.now.plants : r0.plants] };
  }
  /** Make it so, in one step. Returns the ids of the plantings added, or null. */
  function addVarieties(plantingId, varietyIds, by = 'length') {
    const plan = planVarieties(plantingId, varietyIds, by);
    if (plan.no) { toast(plan.no); return null; }
    const was = worthOf(state.engine);
    if (!commit(`Divide ${bedLabel(plan.bed)} among ${plan.n} varieties`, plan.ops)) return null;
    toast(`${bedLabel(plan.bed)}: ${plan.n} plantings, ${by === 'rows' ? `${UI.num(plan.rows.count)} of ${UI.num(plan.rows.total)} rows each` : `${UI.num(plan.len, 1)} ft each`} · ${worthSaid(was, worthOf(state.engine))}`, { label: 'Undo', run: undo });
    return plan.added;
  }
  /** A planting taken out of its bed and sent to wait under To place, with its date; those it stood with share its ground again. One step. */
  function sendToWait(plantingId, options = {}) {
    const eng = state.engine, p = eng.planting(plantingId), r = p && eng.calc(p), bed = r && r.b;
    if (!p || !r || eng.isPool(bed)) return false;
    const stuck = Rails.fixed(eng, { p });
    if (stuck) { toast(`${cropLabel(p)} ${{ recorded: 'is already recorded as sown or planted', standing: 'stands for years', tray: 'follows weekly demand' }[stuck]}: it stays where it is.`); return false; }
    const w = { ...p }, asked = !p.bedLayout && +p.ft > 0 && r.physicalLength < r.cap - 1e-6 ? +p.ft : null;
    for (const key of ['bedId', 'ft', 'startFt', 'bedLayout', 'trays', 'shelter', 'out', 'seat', 'tapeLines', 'tapeLinesAt']) delete w[key];   // H0: its lines were its bed's
    if (asked) w.ft = asked;
    const run = p.run && runs().find(x => x.id === p.run.id);
    if (run?.kind === 'containers') w.ft = r.physicalLength;
    if (run?.kind === 'bench') w.trays = r.physicalLength;
    w.wait = { why: options.why || 'It was taken out of its bed', from: bed.id };
    const ops = [{ before: p, after: null }];
    // the ones it stood with take up its ground: two or more in equal shares; one alone, the whole bed again where it held the full width
    const others = eng.isSoilBed(bed) ? Rails.mates(eng, p).filter(x => x.p.id !== p.id) : [];
    if (others.length) {
      const without = E.create({ ...eng.plan, plantings: eng.plan.plantings.filter(q => q.id !== p.id) }, Lib);
      if (others.length >= 2) { const res = Rails.equalize(without, others.map(x => x.p.id)); if (res.ops) ops.push(...res.ops); }
      else {
        const q = others[0].p, f = others[0].rect;
        if (!q.bedLayout && (!f.rows || f.rows.count === f.rows.total) && !Rails.fixed(eng, others[0])) {
          const whole = { ...q }; delete whole.ft; delete whole.startFt;
          if (!Rails.refusal(without, E.create({ ...without.plan, plantings: without.plan.plantings.map(x => x.id === q.id ? whole : x) }, Lib), [q.id])) ops.push({ before: q, after: whole });
        }
      }
    }
    ops.push(waitingOp([...waiting(), w]));
    const was = worthOf(eng);
    if (!commit(`Send ${cropLabel(p)} to wait`, ops)) return false;
    toast(`${cropLabel(p)} left ${bedLabel(bed)} and waits under To place · ${worthSaid(was, worthOf(state.engine))}`, { label: 'Undo', run: undo });
    return true;
  }
  // a bed stops being mixed when something outside it is selected, when another view is shown, or on Escape
  on('sel', () => { const m = state.mixing, sel = state.sel; if (!m || !sel) return; const inBed = sel.type === 'planting' ? (state.engine.planting(sel.id) || {}).bedId === m.bedId : sel.type === 'bed' && sel.id === m.bedId; if (!inBed) setMixing(null); });
  on('view', () => { if (state.mixing && state.view !== 'map') setMixing(null); });
  root.addEventListener('keydown', e => { if (e.key === 'Escape' && state.mixing && !asking && !(root.LRFDrag && root.LRFDrag.active()) && !/^(INPUT|SELECT|TEXTAREA)$/.test((e.target && e.target.tagName) || '')) setMixing(null); });
  /**
   * A drop turned down because the ground is held names the day it was judged on (L3): on the map a crop from the library goes in
   * on the map's date and a planting keeps its own; on the Timeline it is the day it was dropped on.
   */
  function heldSaid(bed, result, payload, date) {
    const source = payload.plantingId ? state.engine.planting(payload.plantingId) : null, own = !!payload.waitingId || (!!source && E.d2s(date) === source.date);
    const when = own ? `judged on its own date, ${day(date)}` : state.view === 'map' ? `judged on ${day(date)}, the map’s date` : `judged on ${day(date)}`;
    return `${bedLabel(bed)}: ${result.text.charAt(0).toLowerCase()}${result.text.slice(1)} · ${when}`;
  }
  /** How far a planting moved, said with the move (L3): "4 days later, May 19 → May 23". Nothing when its day stayed. */
  function movedSaid(was, now) {
    const n = was && now ? E.dayDiff(now, was) : 0;
    return n ? `${Math.abs(n)} day${Math.abs(n) === 1 ? '' : 's'} ${n > 0 ? 'later' : 'earlier'}, ${day(was)} → ${day(now)}` : '';
  }
  /**
   * `aim.putDown`: once a crop from the library is planted, nothing is carried any more, so the next click on the map picks a bed
   * again (the grower, Dec 3: after a drop the "+" stayed and it was not clear how to get back to picking). A drop asks it, and so
   * does a click on the map unless Shift is held. The Timeline's openings keep the crop carried: its line says so and puts it down.
   */
  function place(payload, bedId, date, aim = {}) {
    const { putDown, ...at } = aim, down = () => { if (putDown && state.armed && !payload.plantingId && !payload.waitingId) arm(null); };
    aim = at;
    if (payload.waitingId) { placeWaiting(payload.waitingId, bedId, aim); return null; }   // it may ask how to share the bed first
    const result = preview(payload, { bedId, date, ...aim }), bed = state.engine.bedOf(bedId);
    if (state.mixing && state.mixing.bedId !== bedId) setMixing(null);   // a drop somewhere else ends the mixing of a bed
    if (result.state === 'split') { shareDrop(payload, { bedId, date, ...aim }, result).then(p => { if (p) down(); }); return null; }   // it asks first, unless this bed is being mixed
    if (result.state === 'blocked') { toast(bed && result.why === 'held' ? heldSaid(bed, result, payload, date) : result.text); return null; }
    const p = result.p, before = payload.plantingId && !payload.copy ? state.engine.planting(payload.plantingId) : null;
    if (before && sameSpot(before, p)) return null;
    const what = cropLabel(p), where = bedLabel(bed), unit = state.engine.capUnit(bed), r0 = before ? state.engine.calc(before) : null;
    const ops = result.state === 'swap' ? result.ops : [{ before, after: p }];
    const label = result.state === 'swap' ? `Trade ${what} with ${names(result.traded.map(q => cropLabel(q)))}` : before ? `Move ${what}` : payload.copy ? `Copy ${what}` : `Plant ${what}`;
    if (!commit(label, ops, { page: true })) return null;
    down();
    select({ type: 'planting', id: p.id });
    const r = state.engine.calc(p), size = result.state === 'partial' || r.partial ? ` · ${UI.num(r.physicalLength, 1)} ${unit}` : '';
    const moved = result.state !== 'swap' && r0 ? movedSaid(r0.field, r.field) : '';
    toast(result.state === 'swap' ? `${what} traded places with ${names(result.traded.map(q => cropLabel(q)))}`
      : moved ? (before.bedId === bedId ? `${what}, ${where}: ${moved}${size}` : `${what} → ${where} · ${moved}${size}`) : `${what} → ${where} · ${day(r.field)}${size}`, { label: 'Undo', run: undo });
    return p;
  }
  /** Add plantings worked out elsewhere (a series of successions, a crop for an opening) as one step. The guard rails still have the last word.
   *  `options` are commit's: { page: true } where the page that asked answers it itself (the Openings list's "Plant", on its row). */
  function addPlantings(list, label, options) {
    const ops = (list || []).map(p => ({ before: null, after: p }));
    return ops.length ? commit(label || `Add ${ops.length} planting${ops.length === 1 ? '' : 's'}`, ops, options) : false;
  }
  /**
   * Plan ahead with something in mind: { mode: 'succession', sourceId?, cropId?, varietyId?, thing?, bedId?, gardenId?, from?, by? } opens
   * the Successions page on a new run filled in from it; { bedId, openingId } shows that opening in the details panel, as a click on it does.
   */
  function openAhead(focus) {
    focus = focus || {};
    if (focus.mode === 'succession') { if (root.LRFSuccessions) root.LRFSuccessions.open(focus); return; }
    if (focus.openingId && focus.bedId) select({ type: 'opening', id: focus.openingId, bedId: focus.bedId });
    else if (focus.bedId) select({ type: 'bed', id: focus.bedId });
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
    withOps,
    adopt,
    commit,
    refuse,
    Thumbs,
    SL,
    todayText,
    Trays,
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
    commit,
    refuse,
    emptyExtras: work.emptyExtras,
    loadExtras: work.loadExtras,
    Thumbs,
    refreshRemote: work.refreshRemote,
    rebuildThumbs: work.rebuildThumbs,
    photoGaps: work.photoGaps,
    importPhotos: work.importPhotos,
    digest: work.digest,
    pictureType: work.pictureType,
    addPhotos: work.addPhotos,
    SL,
    traysToMonday: work.traysToMonday,
    waitingOne,
    tidy,
    defaultDate
  });

  const assumeMod = root.LRFAppAssume.create({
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

  async function start() {
    save.showStatus({ backend: 'cloud', state: 'loading' });
    // What the store reports goes to the indicator. Sync is told when the plan has reached the browser's storage, and the page when this window stops taking changes.
    shared.store = root.LRFStore.create(info => {
      save.showStatus(info);
      save.roomNote(info);
      if (info.state === 'saved') save.onStoreSaved();
      if (info.state === 'elsewhere') {
        emit('window');
        save.onStoreElsewhere();
      }
    });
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
    rebuild();
    state.date = defaultDate(); state.ready = true;
    document.body.dataset.view = state.view;
    emit('plan'); emit('date'); emit('sel'); emit('view');
    save.onFolderChange();
    if (loadError) {
      // Kept as it is: saving is held until he brings a plan in or says to start from the one shown. (Before 0.20 the next change wrote over it.)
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
   */
  async function startPlan(input) {
    if (!isSample() || state.unreadable) return refuse('A plan is already in this browser. Download a backup of it before starting another.');
    if (elsewhere()) return refuse(elsewhere());
    // a device set up for Cloud sync has a plan to fetch: an empty plan is not started over that. Where the cloud holds none, there is nothing to fetch and the new plan is the first sent
    if (save.cloudMayHoldPlan()) return refuse('This device is connected to Cloud sync. Get the plan from the cloud, or disconnect under Backup before starting a new one.');
    const start = startPlanCheck(input);
    if (!start.ok) return refuse(start.why);
    const file = new File([JSON.stringify(IO.blank(Lib, start))], 'a new plan', { type: 'application/json' });
    if (!(await save.importBackup(file, { quiet: true, fresh: true, entry: 'new plan' }))) return false;
    // said as kept only once it is written: a browser with no storage, or one whose storage is full, opens the plan and cannot keep it (Codex on #125)
    let kept = shared.store.backend !== 'memory';
    if (kept) try { await shared.store.saveNow(state.plan); } catch (_) { kept = false; }
    toast(kept ? `${start.farm}, ${start.year}: the plan is started and kept in this browser. Press New garden… and drag a block on the map.`
      : `${start.farm}, ${start.year}: the plan is started but could not be saved in this browser. Download a backup before closing the page.`);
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
    if (save.syncConfigured()) return refuse('Disconnect Cloud sync under Backup first, so the old plan is not joined back in. Connect again afterwards and keep the new plan.');
    const start = startPlanCheck(input);
    if (!start.ok) return refuse(start.why);
    const kept = await save.snapshot(`Before starting over (${start.farm}, ${start.year})`, { plan: state.plan, quiet: true });
    if (!kept) return refuse('The plan here could not be kept as a snapshot first, so nothing was replaced. Download a backup, then try again.');
    const file = new File([JSON.stringify(IO.blank(Lib, start))], 'a new plan', { type: 'application/json' });
    if (!(await save.importBackup(file, { quiet: true, fresh: true, asked: true, entry: 'new plan', why: `Before starting over (${start.farm}, ${start.year})` }))) return false;
    try { await shared.store.saveNow(state.plan); } catch (_) { /* the save line says so */ }
    toast(`${start.farm}, ${start.year}: a new plan is started. The plan before is under Snapshots.`, { label: 'Snapshots', run: () => root.LRFBackupUI && root.LRFBackupUI.openSnaps() });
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

  on('plan', () => Thumbs.index(state.plan));   // first listener: views drawn after it see the right crop pictures

  root.LRFApp = {
    state, on, emit, start, planYear, setDate, select, setView, arm, bedLabel, cropLabel,
    commit, undo, redo, lastChange, refuse, setLines, setUse, setGives, setPlantedIn, farmDates: assumeMod.farmDates, farmDatesPreview: assumeMod.farmDatesPreview, setFarmDates: assumeMod.setFarmDates, setFarmInfo: assumeMod.setFarmInfo, feature: assumeMod.feature, shows: assumeMod.shows, seenEngine: assumeMod.seenEngine, setFeature: assumeMod.setFeature, friendsFarm: assumeMod.friendsFarm, shareDrop, applyShare, askShare, asksToShare, equalShares, planVarieties, addVarieties, sendToWait, mixing: () => state.mixing, endMixing: () => setMixing(null), updatePlanting, updateBeds, removePlantings, preview, place, addPlantings, openAhead, setAssumption: assumeMod.setAssumption, setGardenType: assumeMod.setGardenType, setStart: assumeMod.setStart, setStarts: assumeMod.setStarts, setYield: assumeMod.setYield, setSell: assumeMod.setSell, setSellV: assumeMod.setSellV, setLooked: assumeMod.setLooked, setStartLooked: assumeMod.setStartLooked, setStarting: assumeMod.setStarting, setHouse: assumeMod.setHouse, setHouseFarm: assumeMod.setHouseFarm, weeklyOverplanting: assumeMod.weeklyOverplanting, setWeeklyOverplanting: assumeMod.setWeeklyOverplanting, addThing: assumeMod.addThing, setThing: assumeMod.setThing, removeThing: assumeMod.removeThing, thingWaits: assumeMod.thingWaits, thingWhy: assumeMod.thingWhy, THING_UNITS: assumeMod.THING_UNITS, sellOps: assumeMod.sellOps, thingsAfter: assumeMod.thingsAfter,
    auditSurvey: assumeMod.auditSurvey, auditStudy: assumeMod.auditStudy, auditPreview: assumeMod.auditPreview, auditApply: assumeMod.auditApply,
    waiting, waitingOne, placeWaiting, removeWaiting, updateWaiting, runs, addRun, removeRun, runEditRecords, editMembers, previewRunEdit, applyRunEdit, harvestEntries, harvestProducts, recordHarvest, takeBackHarvest, startPlan, startOver, startPlanCheck, canStartPlan: () => isSample() && !state.unreadable && !elsewhere() && !save.cloudMayHoldPlan(),
    revise: assumeMod.assume, impact: assumeMod.impact, varietyRecord: work.varietyRecord, keepVarietyRecord: work.keepVarietyRecord, keepThumb: work.keepThumb, addPhotos: work.addPhotos, openFiles: save.openFiles, rebuildThumbs: work.rebuildThumbs, photoGaps: work.photoGaps, photoSource: work.photoSource, loadInventory: work.loadInventory, inventoryNow: work.inventoryNow, stockNow: work.stockNow, editStock: work.editStock, packsFor: work.packsFor, coverFor: work.coverFor, sowingOf: work.sowingOf, recordSowing: work.recordSowing, takeBackSowing: work.takeBackSowing, recordSowings: work.recordSowings, takeBackSowings: work.takeBackSowings, planSowings: work.planSowings, recordWork: work.recordWork, previewWork: work.previewWork, takeBackWork: work.takeBackWork, delayWork: work.delayWork, skipWork: work.skipWork, noteWork: work.noteWork, failedRange: work.failedRange, previewFailed: work.previewFailed, markFailed: work.markFailed, seasonRecords: work.seasonRecords, takeBackSeason: work.takeBackSeason, today: todayText, uid, storage: () => (shared.store ? shared.store.backend : 'memory'),
    yieldOps: assumeMod.yieldOps, engineAfter: ops => E.create(withOps(state.plan, ops, 'do'), Lib),
    saveTrays: work.saveTrays, removeTrays: work.removeTrays, trayRecords: work.trayRecords, useBundled, keepMine, exportBackup: save.exportBackup, importBackup: save.importBackup, retrySave: save.retrySave,
    saveNow: save.saveNow, chooseFolder: save.chooseFolder, reconnectFolder: save.reconnectFolder, openFolderPlan: save.openFolderPlan, openMyFolder: save.openMyFolder, downloadStored: save.downloadStored, useShown: save.useShown, overwriteFolder: save.overwriteFolder, leaveFolder: save.leaveFolder, folder: save.folderInfo, saveToFolder: save.saveToFolder, isSample, setOwn: work.setOwn, saveWaterFeed: work.saveWaterFeed, setGardenFloor: assumeMod.setGardenFloor, editNursery: work.editNursery, setSupply: work.setSupply, setLiveSow: work.setLiveSow, traysToMonday: () => work.applyTrayStart(),
    snapshot: save.snapshot, snapshots: save.snapshots, restoreSnapshot: save.restoreSnapshot, deleteSnapshot: save.deleteSnapshot, downloadSnapshot: save.downloadSnapshot, contentKey, joined: () => state.joined || null, useMine: save.useMine, doneJoined: () => { state.joined = null; emit('joined'); }, windowState: () => (shared.store ? shared.store.readOnly : ''), useThisWindow, sync: save.sync, syncInfo: save.syncInfo, linkService: save.linkService, snapshotsKept: save.snapsKept
  };
})(window);

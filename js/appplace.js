/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Placing plantings, waiting list, runs of successions, harvest recording and bed sharing: extracted from js/app.js (#267). */
(function (root) {
  'use strict';

  /** Wire planting placement, waiting list, succession runs, harvest entries and bed sharing against the host app state. */
  function create(ctx) {
    const {
      E,
      Lib,
      UI,
      Rails,
      h,
      toast,
      day,
      span,
      state,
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
    } = ctx;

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
    /** Map library drops advance an out-of-season day (such as Jan 1 on a new plan) to the space's first sound planting date. */
    function dropTarget(eng, payload, target) {
      if (!asksToShare(payload)) return { target, shiftedFrom: null };
      const bed = eng.bedOf(target.bedId);
      const crop = eng.crop(payload.cropId);
      const sound = bed && crop && E.validDate(target.date) ? eng.firstSoundDate(crop, bed, target.date) : null;
      if (sound && +sound > +target.date) return { target: { ...target, date: sound }, shiftedFrom: target.date };
      return { target, shiftedFrom: null };
    }
    function preview(payload, target) {
      const eng = state.engine, bed = eng.bedOf(target.bedId);
      if (payload.waitingId) return previewWaiting(payload.waitingId, target);
      const { target: at, shiftedFrom } = dropTarget(eng, payload, target);
      let res = Rails.propose(eng, payload, at);
      // A trade is only offered where the grower can see it coming: while dragging.
      if (res.state === 'blocked' && res.why === 'held' && payload.plantingId && !at.noSwap) res = Rails.swap(eng, payload, at) || res;
      // Ground that is held can be shared, or what holds it replaced: the drop asks which (shareDrop). Only a crop or a variety brought
      // from the library onto the map asks (asksToShare). A planting that is moved, on the map or on the timeline, trades places where
      // it can and is otherwise refused: two plantings brought up against each other are not offered a share of one bed. A pass over
      // every bed while something is in the air only asks whether the question would arise; the bed under the pointer gets the ways worked out.
      if (res.state === 'blocked' && res.why === 'held' && asksToShare(payload) && !at.noSwap && bed && eng.isSoilBed(bed)) {
        const sh = sharing(eng, payload, at);
        if (sh && (at.survey ? !sh.no.replace : sh.length || sh.rows || sh.replace)) res = { ...res, state: 'split', share: sh };
        else if (sh && sh.no.replace && sh.no.replace.who) res = { ...res, fixedBy: sh.no.replace };
      }
      res.shiftedFrom = shiftedFrom;
      res.dropDate = at.date;
      const unit = bed ? eng.capUnit(bed) : 'ft', r = res.r, harvest = r ? `harvest ${span(r.first, r.last)}` : '';
      const warn = !shiftedFrom && res.p && r ? eng.dateWarnings(res.p, r)[0] : null;
      const warnText = warn ? ` · ${UI.plainDays(warn.t)}` : '';
      if (res.state === 'split') {
        res.text = `${heldText(res)}${shiftedFrom ? ` on ${day(at.date)}` : ''} · drop to ${res.share.length || res.share.rows || at.survey ? 'split or replace' : 'replace'}`;
      } else if (res.fixedBy) res.text = `${heldText(res)}, and ${{ recorded: 'it is already recorded as sown or planted', standing: 'it stands for years', tray: 'it follows weekly demand' }[res.fixedBy.why] || 'it cannot give up ground'}`;
      else if (res.state === 'swap') res.text = `Trade places with ${names(res.traded.map(q => cropLabel(q)))}`;
      else if (res.state === 'ok') res.text = payload.plantingId ? `${payload.copy ? 'Copy' : 'Move'} here · ${harvest}${warnText}`
        : shiftedFrom ? `${day(r.field)} (first planting day, not ${day(shiftedFrom)}) · ${harvest}` : `${day(r.field)} · ${harvest}${warnText}`;
      else if (res.state === 'partial') {
        const rows = res.rect && res.rect.rows && res.rect.rows.count < res.rect.rows.total ? `${res.rect.rows.count} of ${res.rect.rows.total} rows · ` : '';
        res.text = shiftedFrom ? `${rows}${UI.num(r.physicalLength, 1)} ${unit} free · ${day(r.field)} (first planting day, not ${day(shiftedFrom)}) · ${harvest}`
          : `${rows}${UI.num(r.physicalLength, 1)} ${unit} free${res.was && res.shrunk ? ` (it has ${UI.num(res.was.len, 1)})` : ''} · ${harvest}${warnText}`;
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
     * the bed is to be shared (`pick` answers without asking: 'free', or { id: 'length' | 'rows', n }; 'whole' takes a free bed or nothing).
     * `said`: the page that asked says it where it was pressed, so nothing is selected and no message is shown. Resolves to the planting, or null.
     */
    async function placeWaiting(id, bedId, aim = {}, pick, said = false) {
      const eng = state.engine, w = waitingOne(id), bed = eng.bedOf(bedId);
      if (!w || !bed) return null;
      const result = previewWaiting(id, { bedId, ...aim });
      if (pick === 'whole' && result.state !== 'ok') return null;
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
      if (said) return p;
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
    function addRun(result, label, options = {}) {
      if (!result || result.error || !result.run || !Ahead.isRun(result.run) || !Array.isArray(result.sowings) || !result.sowings.length) return refuse((result && result.error) || 'Nothing to add: no planting of this succession has a bed.');
      if (runs().some(r => r.id === result.run.id)) return refuse('That succession is already in the plan.');
      const ps = result.sowings.map(s => s.p);
      if (ps.some(p => !p || !p.run || p.run.id !== result.run.id || state.engine.planting(p.id))) return refuse('That succession was worked out on another plan. Nothing was added.');
      if (!(options && options.allowPast === true)) {
        const late = Ahead.pastSowings(state.engine, ps, todayText());
        if (late.length) return refuse(`Cannot add an unsown planting dated before today (${day(late[0].sow)}): choose a later date, or mark it as already started.`);
      }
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
      // a planting of the run sent to To place waits with its mark of the run: it goes with the run, or loses the mark, as the others do
      const list0 = waiting(), held = list0.filter(w => w.run && w.run.id === id);
      if (held.length) ops.push(waitingOp(options.plantings ? list0.filter(w => !(w.run && w.run.id === id)) : list0.map(w => { if (!(w.run && w.run.id === id)) return w; const after = { ...w }; delete after.run; return after; })));
      if (options.plantings && state.sel && state.sel.type === 'planting' && mine.some(p => p.id === state.sel.id)) select(null);
      // nothing takes new ground: a planting given up, or the same planting less its mark, never overlaps anything it did not already
      const n = mine.length + held.length;
      return commit(label || (options.plantings ? `Remove a succession of ${what} and its ${n} planting${n === 1 ? '' : 's'}` : `Remove a succession of ${what}, keeping its plantings`), [...ops, runsOp(list.filter(r => r.id !== id))], { unchecked: true });
    }
    /** Preserve planting identity, bed geometry and recorded work throughout a bulk edit. */
    const harvestEntries = () => state.plan.lrfNext?.harvestEntries || [];
    // what a harvest is judged by, for the grower's own press and for a helper's alike (js/recording.js)
    const Recording = root.LRFRecording, say = { crop: p => cropLabel(p), bed: b => bedLabel(b), day };
    const harvestProducts = p => Recording.products(state.engine, p);
    const movesHarvestedPlanting = ops => Recording.movesPicked(harvestEntries(), ops).length > 0;
    /** Why a planting cannot have been picked on a day, in words; '' when it can. The form says it and the write holds to it. */
    const pickRefusal = (plantingId, date) => Recording.pickRefusal(state.engine, state.engine.planting(plantingId), date, say);
    /** The rows of a planting a harvest can be recorded from, and how many feet each runs: { rows, feet }, or null where it stands in no rows (a tower, a bench, containers). */
    const harvestRows = plantingId => Recording.rows(state.engine, state.engine.planting(plantingId));
    /** The record a harvest makes, or false with the reason told. */
    function harvestRecord(input) {
      const got = Recording.pick(state.engine, input, { today: todayText(), say });
      return got.record || refuse(got.no);
    }
    const keepHarvests = (label, after) => commit(label, [{kind:'own',key:'harvestEntries',before:state.plan.lrfNext?.harvestEntries || null,after}], {page:true});
    /** One picking that filled an amount from several beds: a record for each planting, all of them or none, and one Undo. */
    function recordHarvests(inputs) {
      const before = harvestEntries(), known = new Set(before.map(x => x.id)), records = [];
      for (const input of inputs) {
        const record = harvestRecord(input);
        if (!record || known.has(record.id)) return false;
        known.add(record.id);
        records.push(record);
      }
      return records.length > 0 && keepHarvests('Record harvest', [...before, ...records]);
    }
    const recordHarvest = input => recordHarvests([input]);
    /**
     * A picking that came to less than was asked for and is left at that (`left` on its record), so that every device shows it as
     * done and short, and no longer as one to go on with. It moves no amount.
     */
    function leaveHarvest(id, on = true) {
      const before = harvestEntries(), was = before.find(x => x.id === id);
      if (!was || (was.left === true) === !!on) return false;
      const { left, ...rest } = was;
      return keepHarvests(on ? 'Leave a harvest as it is' : 'Go on with a harvest', before.map(x => (x === was ? (on ? { ...rest, left: true } : rest) : x)));
    }
    /**
     * The amounts of a harvest on record, { marketable, culls }, put right in its place, as one change: its id stays, and it is never out of
     * the plan in between. `was` is the record as the grower saw it: where it is another by now (corrected or taken back on another device),
     * nothing is written over it.
     * Returns '' once it is saved, or why it isn't.
     */
    function correctHarvest(was, amounts) {
      const before = harvestEntries(), at = before.findIndex(x => x.id === was.id), alike = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].every(k => JSON.stringify(a[k]) === JSON.stringify(b[k]));
      if (at < 0) return 'It was taken back on another device in the meantime. Nothing was saved.';
      if (!alike(before[at], was)) return 'It was changed on another device in the meantime. Close this and open it again to see how it stands.';
      const { record, no } = Recording.correct(was, amounts, new Date().toISOString());
      if (no) return no;
      return keepHarvests('Correct a harvest', before.map((x, i) => (i === at ? record : x))) ? '' : (state.last && state.last.text) || 'It could not be saved.';
    }
    function takeBackHarvest(...ids) {
      const before = harvestEntries(), after = before.filter(x => !ids.includes(x.id));
      return before.length !== after.length && commit('Take back harvest entry', [{kind:'own',key:'harvestEntries',before,after:after.length ? after : null}], {page:true});
    }
    /** The grower's answer to a picking two devices recorded alike: 'one' picking, or 'both'. One step, with one Undo. */
    function answerTwice(id, answer) {
      const was = state.plan.lrfNext, now = Recording.answerTwice(was, id, answer, new Date().toISOString());
      return !!now && commit(answer === 'both' ? 'Keep both harvests' : 'Keep one harvest', ['harvestEntries', 'pickedTwice'].filter(key => now[key] !== was[key]).map(key => ({kind:'own',key,before:was[key],after:now[key]})), {page:true});
    }
    const askedTwice = () => Recording.askedTwice(state.plan.lrfNext);
    async function runEditRecords() {
      const attic = await mods.save.loadAttic();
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
      if (sh.replace) { const gone = sh.holders.map(o => cropLabel(o.p)), one = gone.length === 1; out.replace = `${what} takes ${sh.replace.r && sh.replace.r.partial ? 'the ground' : 'the bed'}. ${names(gone)} ${one ? 'leaves it and waits' : 'leave it and wait'} for a bed, with ${one ? 'its date' : 'their dates'}.`; }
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
          not.length ? h('p.help', { id: 'shareAskNot' }, `${not.join('; ').replace(/^./, c => c.toUpperCase())}.`) : null);
        document.body.append(box);
        // beside the bed where it is drawn; in the middle of the page where it is not (a drop on the Timeline)
        const at = root.LRFMapPage.boxOf(bed.id), w = box.offsetWidth, hgt = box.offsetHeight, vw = root.innerWidth, vh = root.innerHeight;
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
      select({ type: 'planting', id: way.p.id });
      toast(by === 'replace' ? `${what} took ${where} · ${names(gone)} ${gone.length === 1 ? 'waits' : 'wait'} for a bed · ${worthSaid(was, now)}`
        : `${what} → ${where} · ${by === 'rows' ? `${UI.num(way.each)} of ${UI.num(way.total)} rows` : `${UI.num(way.each, 1)} ft`}${way.equal && n > 2 ? `, as each of the ${n} has` : ''} · ${worthSaid(was, now)}`, { label: 'Undo', run: undo });
      return state.engine.planting(way.p.id);
    }
    /** A crop put on ground that is held: how the bed is to be shared is asked, each time. */
    async function shareDrop(payload, target, result) {
      const eng = state.engine, sh = result.share.length || result.share.rows || result.share.replace ? result.share : Rails.share(eng, payload, target), by = await askShare(sh, payload);
      if (!by) return null;
      if (state.engine !== eng) { toast('The plan changed meanwhile. Nothing was planted.'); return null; }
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
      const drafts = varietyIds.map(varietyId => { const d = { ...p0, id: uid(), varietyId }; for (const key of ['variety', 'done', 'workflow', 'flagReviews', 'planningSource', 'standId', 'plantedIn', 'tasks', 'failed', 'sowOn', 'seat', 'ft', 'startFt', 'bedLayout', 'run', 'tapeLines', 'tapeLinesAt', 'tapeAt', 'raisedN']) delete d[key]; return d; });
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
      for (const key of ['bedId', 'ft', 'startFt', 'bedLayout', 'trays', 'shelter', 'out', 'seat', 'tapeLines', 'tapeLinesAt', 'tapeAt']) delete w[key];   // H0: its lines were its bed's
      if (asked) w.ft = asked;
      const run = p.run && runs().find(x => x.id === p.run.id);
      if (run?.kind === 'containers') w.ft = r.physicalLength;
      if (run?.kind === 'bench') w.trays = r.physicalLength;
      w.wait = { why: options.why || 'It was taken out of its bed', from: bed.id, plants: r.plants };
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
      toast(`${cropLabel(p)} left ${bedLabel(bed)} and waits for a bed · ${worthSaid(was, worthOf(state.engine))}`, { label: 'Undo', run: undo });
      return true;
    }
    /**
     * A drop turned down because the ground is held names the day it was judged on (L3): a planting's own while it keeps it, else the
     * day it was planted or dropped on.
     */
    function heldSaid(bed, result, payload, date) {
      const source = payload.plantingId ? state.engine.planting(payload.plantingId) : null, own = !!payload.waitingId || (!!source && E.d2s(date) === source.date);
      const when = own ? `judged on its own date, ${day(date)}` : result.shiftedFrom ? `judged on ${day(date)}, the first planting day` : `judged on ${day(date)}`;
      return `${bedLabel(bed)}: ${result.text.charAt(0).toLowerCase()}${result.text.slice(1)} · ${when}`;
    }
    /** How far a planting moved, said with the move (L3): "4 days later, May 19 → May 23". Nothing when its day stayed. */
    function movedSaid(was, now) {
      const n = was && now ? E.dayDiff(now, was) : 0;
      return n ? `${Math.abs(n)} day${Math.abs(n) === 1 ? '' : 's'} ${n > 0 ? 'later' : 'earlier'}, ${day(was)} → ${day(now)}` : '';
    }
    /**
     * `aim.putDown`: once a crop from the library is dropped on the Timeline, nothing is carried any more, so the next click picks
     * again, and the "+" goes. A click in one of the Timeline's openings keeps the crop carried: its line says so and puts it down.
     */
    function place(payload, bedId, date, aim = {}) {
      const { putDown, ...at } = aim, down = () => { if (putDown && state.armed && !payload.plantingId && !payload.waitingId) arm(null); };
      aim = at;
      if (payload.waitingId) { placeWaiting(payload.waitingId, bedId, aim); return null; }   // it may ask how to share the bed first
      const result = preview(payload, { bedId, date, ...aim }), bed = state.engine.bedOf(bedId);
      const effectiveDate = result.dropDate || date;
      if (result.state === 'split') { shareDrop(payload, { bedId, date: effectiveDate, ...aim }, result).then(p => { if (p) down(); }); return null; }   // it asks first
      if (result.state === 'blocked') { toast(bed && result.why === 'held' ? heldSaid(bed, result, payload, effectiveDate) : result.text); return null; }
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
      const shifted = !moved && result.shiftedFrom ? ` (first planting day, not ${day(result.shiftedFrom)})` : '';
      const note = !shifted && result.state !== 'swap' ? state.engine.dateWarnings(p, r)[0] : null;
      const due = !payload.plantingId && Ahead.seedGone(r, todayText());   // a crop set down by hand on a day its trays were to be sown before today
      const warn = note ? ` · ${UI.plainDays(note.t)}` : due ? ` · its seed was due ${day(due)}` : '';
      toast(result.state === 'swap' ? `${what} traded places with ${names(result.traded.map(q => cropLabel(q)))}`
        : moved ? (before.bedId === bedId ? `${what}, ${where}: ${moved}${size}${warn}` : `${what} → ${where} · ${moved}${size}${warn}`) : `${what} → ${where} · ${day(r.field)}${shifted}${size}${warn}`, { label: 'Undo', run: undo });
      return p;
    }
    /** Add plantings worked out elsewhere (a series of successions, a crop for an opening) as one step. The guard rails still have the last word.
     *  `options` are commit's: { page: true } where the page that asked answers it itself (the Openings list's "Plant", on its row). */
    function addPlantings(list, label, options) {
      const items = list || [];
      if (options && options.noPast === true) {
        const late = Ahead.pastSowings(state.engine, items, todayText());
        if (late.length) return refuse(`Cannot add an unsown planting dated before today (${day(late[0].sow)}): choose a later date, or mark it as already started.`);
      }
      const ops = items.map(p => ({ before: null, after: p }));
      return ops.length ? commit(label || `Add ${ops.length} planting${ops.length === 1 ? '' : 's'}`, ops, options) : false;
    }
    /**
     * Plan ahead with something in mind: { mode: 'succession', sourceId?, cropId?, varietyId?, thing?, bedId?, gardenId?, from?, by? } opens
     * the Successions page on a new run filled in from it, or Fill Short Weeks for a planting of the towers or the crates; { bedId, openingId } shows that opening in the details panel, as a click on it does.
     */
    function openAhead(focus) {
      focus = focus || {};
      if (focus.mode === 'succession') {
        const where = focus.sourceId && root.LRFShortPage ? root.LRFShortPage.whereIs(state.engine.planting(focus.sourceId)) : null;
        if (where) root.LRFShortPage.open(where);
        else if (root.LRFSuccessions) root.LRFSuccessions.open(focus);
        return;
      }
      if (focus.openingId && focus.bedId) select({ type: 'opening', id: focus.openingId, bedId: focus.bedId });
      else if (focus.bedId) select({ type: 'bed', id: focus.bedId });
    }

    return {
      removePlantings,
      asksToShare,
      preview,
      waiting,
      waitingOne,
      placeWaiting,
      runs,
      addRun,
      removeRun,
      harvestEntries, askedTwice, answerTwice,
      harvestRows,
      recordHarvests,
      leaveHarvest,
      harvestProducts,
      movesHarvestedPlanting,
      pickRefusal,
      recordHarvest,
      correctHarvest,
      takeBackHarvest,
      runEditRecords,
      editMembers,
      previewRunEdit,
      applyRunEdit,
      removeWaiting,
      updateWaiting,
      askShare,
      applyShare,
      shareDrop,
      equalShares,
      planVarieties,
      addVarieties,
      sendToWait,
      place,
      addPlantings,
      openAhead
    };
  }

  root.LRFAppPlace = { create };
})(window);

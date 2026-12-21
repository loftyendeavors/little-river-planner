/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — live trays: weekly demand turned into sowing batches.
 *
 * The records are the plan's own: a demand plan in `liveTrayPlans` (crops, days to ready, price,
 * trays a week in spring, summer and fall), and one ordinary planting per crop per week, filed
 * under the heated greenhouse benches.
 *
 * A demand plan with work recorded on any batch is changed only with `keepRecorded`:
 * such batches then stay exactly as they are and the rest follow the demand.
 *
 * Nothing here touches the page. Functions take a plan and return a new one.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api; else root.LRFTrays = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const clone = x => JSON.parse(JSON.stringify(x));
  const date = s => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) throw Error('Choose a complete calendar date.');
    const [y, m, d] = s.split('-').map(Number), v = new Date(y, m - 1, d, 12);
    if (v.getFullYear() !== y || v.getMonth() !== m - 1 || v.getDate() !== d) throw Error('Choose a real calendar date.');
    return v;
  };
  const iso = d => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
  const add = (s, n) => { const d = date(s); d.setDate(d.getDate() + n); return iso(d); };
  const monday = s => { const d = date(s); return add(s, -((d.getDay() + 6) % 7)); };
  /** The Monday on or after a date: where a demand window opens when trays are wanted on Mondays only. */
  const mondayOnOrAfter = s => { const m = monday(s); return m === s ? s : add(m, 7); };
  const sum = (xs, f) => xs.reduce((n, x) => n + f(x), 0);
  const norm = s => String(s || '').toLowerCase().replace(/^micro\s*[·-]?\s*/, '').replace(/[^a-z0-9]/g, '');
  /** "Micro · Arugula" and "Micro -  Thai Basil" are shown as the crop alone. */
  const short = s => String(s || '').replace(/^micro\s*[·-]?\s*/i, '').trim();
  const SEASONS = ['spring', 'summer', 'fall'];

  /** An empty demand plan for a season: May 1 to Thanksgiving, summer from July 1, fall from September 16. */
  function draft(year) {
    const nov = new Date(year, 10, 1, 12), thanksgiving = new Date(year, 10, 1 + (4 - nov.getDay() + 7) % 7 + 21, 12);
    return { v: 1, year, name: '', customerId: '', from: year + '-05-01', through: iso(thanksgiving), summer: year + '-07-01', fall: year + '-09-16', rows: [] };
  }
  /** A checked copy of a demand plan, or an error in words. */
  function validate(input) {
    const p = clone(input);
    if (!Number.isInteger(p.year) || p.year < 2000 || p.year > 2200) throw Error('Choose a supported planning season.');
    if (!String(p.name || '').trim()) throw Error('Name this weekly demand plan.');
    p.name = p.name.trim();
    for (const k of ['from', 'through', 'summer', 'fall']) date(p[k]);
    if (p.from > p.through || date(p.from).getFullYear() !== p.year || date(p.through).getFullYear() !== p.year) throw Error('Choose an active demand window within this planning season.');
    if (p.summer >= p.fall) throw Error('Summer must start before fall.');
    if (!Array.isArray(p.rows) || !p.rows.length || p.rows.length > 50) throw Error('Add between 1 and 50 crops.');
    const keys = new Set();
    for (const r of p.rows) {
      if (!r.id || keys.has(r.id)) throw Error('Crop rows need unique identities.');
      keys.add(r.id); r.name = String(r.name || '').trim();
      if (!r.name) throw Error('Name every live-tray crop.');
      if (!Number.isInteger(r.days) || r.days < 1 || r.days > 366) throw Error(r.name + ': days to ready must be a whole number from 1 to 366.');
      if (!Number.isFinite(r.price) || r.price < 0) throw Error(r.name + ': enter a price of zero or greater.');
      for (const k of SEASONS) if (!Number.isInteger(r[k]) || r[k] < 0 || r[k] > 10000) throw Error(r.name + ': weekly quantities must be whole trays from 0 to 10,000.');
    }
    return p;
  }
  /**
   * Weekly demand -> batches. Each active week has one batch per crop, ready on its Monday (the first
   * active date in the opening week) and sown `days` before that. Both partial boundary weeks get a full week's trays.
   */
  function schedule(input) {
    const p = validate(input), batches = [], weeks = [];
    for (let w = monday(p.from); w <= p.through; w = add(w, 7)) {
      const ready = w < p.from ? p.from : w, season = ready >= p.fall ? 'fall' : ready >= p.summer ? 'summer' : 'spring', rows = [];
      for (const r of p.rows) {
        const trays = r[season];
        if (!trays) continue;
        const b = { key: r.id + ':' + w, rowId: r.id, name: r.name, week: w, ready, sow: add(ready, -r.days), days: r.days, season, trays, price: r.price, revenue: trays * r.price };
        batches.push(b); rows.push(b);
      }
      weeks.push({ week: w, ready, season, trays: sum(rows, r => r.trays), revenue: sum(rows, r => r.revenue) });
    }
    return { plan: p, batches, weeks, trays: sum(batches, b => b.trays), revenue: sum(batches, b => b.revenue), firstSow: batches.map(b => b.sow).sort()[0] || null };
  }
  // The stand-in garden live trays are filed under: the grower calls it the heated greenhouse benches. A plan may still hold it under the name it had before.
  const POOL_NAME = 'Heated greenhouse benches', POOL_NAME_BEFORE = 'Shared heated space';
  /** That garden's record under its present name, or null when there is nothing to rename. A name the grower gave it himself is left alone. */
  const poolRenamed = g => (g && g.liveTrayPool === true && g.name === POOL_NAME_BEFORE ? { ...g, name: POOL_NAME } : null);
  /**
   * Ids worked from what a thing is, for what this script makes that two devices could each make for one real thing: the merge
   * keeps a record either side added, so one thing made under two random ids is two things (js/merge.js). An id is worked only
   * when the thing is made; what a plan already holds keeps the id it has.
   *   a weekly batch                   its demand plan and its key (crop row and Monday). The plan's id is escaped and holds no
   *                                    colon, so no two of them give one id
   *   the heated greenhouse benches    one garden and one bed in a plan
   *   a crop a demand row adds         its name as a row is matched to a crop (norm); none where the name has no letter or digit
   */
  const batchId = (planId, key) => 'tray:' + encodeURIComponent(planId) + ':' + key, POOL_ID = 'live-tray-pool', POOL_BED_ID = 'live-tray-pool-bed';
  const cropIdOf = name => (norm(name) ? 'micro-' + norm(name) : null);
  /** The worked id, or where something else already holds it the first of id~2, id~3 … that is free: worked from the plan as it stands, so two devices that hold one plan choose alike. */
  const free = (id, taken) => { let out = id; for (let n = 2; taken(out); n++) out = id + '~' + n; return out; };
  /** Where an id stands in that line: 1 for the worked id, n for id~n, 0 for any other. */
  const nth = (base, id) => (id === base ? 1 : typeof id === 'string' && id.startsWith(base + '~') && /^[1-9]\d*$/.test(id.slice(base.length + 1)) ? +id.slice(base.length + 1) : 0);
  /** Has work been recorded on this batch? Such a batch is history and is never regenerated or removed with its plan. */
  function locked(plan, p, records) {
    const harvests = (records && records.harvests) || plan.harvests, picks = ((records && records.fieldRecords) || plan.fieldRecords || {}).picks;
    return !!(plan.lrfNext?.harvestEntries?.some(x => x.plantingId === p.id) || Object.values(p.done || {}).some(Boolean) || p.established || (p.workflow && Object.keys(p.workflow).length) || p.harvestComplete || p.outcome || p.failed
      || (harvests && harvests[p.id] && Object.keys(harvests[p.id]).length) || (Array.isArray(picks) && picks.some(h => h.plantingId === p.id)));
  }
  /**
   * Save a demand plan into a farm plan: the plan record, its crops, and its batches as plantings.
   * A batch that already exists (same crop row, same week) keeps its id and anything else recorded on it. A new one takes the id
   * worked from its plan and key. A plain planting on the benches, of the row's crop, that holds that id is this week's batch taken off
   * the plan with its work (see below): it is the week's batch again. Any other planting that holds it keeps it, and the batch takes
   * the first free id after it.
   * options: uid() for a new demand plan's id, now (ISO time), crop(id) to find a crop the plan does not list itself, records { harvests, fieldRecords },
   * keepRecorded: batches with work recorded are history: left untouched, whatever the demand now says, while the others follow it.
   */
  function apply(farm, input, options) {
    const { uid, crop } = options, state = { ...farm, gardens: farm.gardens.slice(), beds: farm.beds.slice(), crops: (farm.crops || []).slice(), plantings: farm.plantings.slice() };
    const model = schedule(input), plan = model.plan, prior = (state.liveTrayPlans || []).find(x => x.id === plan.id);
    if (plan.customerId && !(state.customers || []).some(c => c.id === plan.customerId)) throw Error('Choose an existing customer.');
    if (prior && prior.year !== plan.year) throw Error('Keep an existing demand plan in its saved season.');
    const old = state.plantings.filter(p => plan.id && p.liveTray && p.liveTray.planId === plan.id);
    const done = old.filter(p => locked(state, p, options.records));
    if (done.length && !options.keepRecorded) throw Error('This plan contains recorded work. Keep those batches intact; create a separate demand plan for new weeks.');
    plan.id = (prior && prior.id) || uid();
    let garden = state.gardens.find(g => g.liveTrayPool === true), bed = state.beds.find(b => b.liveTrayPool === true);
    if (bed && (!garden || bed.gardenId !== garden.id)) throw Error('Review the heated greenhouse benches record before continuing.');
    const gardenIds = new Set(state.gardens.map(g => g.id)), bedIds = new Set(state.beds.map(b => b.id));
    if (!garden) { garden = { id: free(POOL_ID, id => gardenIds.has(id)), name: POOL_NAME, type: 'greenhouse', active: true, frost: false, dtmFactor: 1, curveMode: 'flat', gapMode: 'none', liveTrayPool: true, growingEnvironment: { v: 1, kind: 'heated', minTempF: null } }; state.gardens.push(garden); }
    if (!bed) { bed = { id: free(POOL_BED_ID, id => bedIds.has(id)), gardenId: garden.id, bed: 'Live trays · shared benches', type: 'Bench', trays: 0, w: 0, l: 0, orient: '', active: true, px: null, liveTrayPool: true, note: 'Uses existing heated nursery benches; adds no physical capacity.' }; state.beds.push(bed); }
    if (garden.active === false || bed.active === false) throw Error('The heated greenhouse benches are set inactive. Reactivate them before planning trays.');
    // a crop's id is taken by a crop of the plan's own, or by one the planner ships (a row of the same name finds the one made here before)
    const crops = new Map(), cropIds = new Set(state.crops.map(c => c.id)), cropTaken = id => cropIds.has(id) || !!(crop && crop(id));
    for (const r of plan.rows) {
      let c = r.cropId && crop ? crop(r.cropId) : null;
      if (!c) c = state.crops.find(c => c.micro && norm(c.name) === norm(r.name));
      if (!c) { const id = cropIdOf(r.name) ? free(cropIdOf(r.name), cropTaken) : uid(); c = { id, name: 'Micro · ' + r.name, micro: true, family: 'Microgreens', method: 'DS', gh: 0, dtm: r.days, hw: 1, baseUnit: 'tray', yBasis: 'tray', yield: 1, mk: 1, price: r.price, seedG: null, seedLb: null, tower: false, frostTender: false }; state.crops.push(c); }
      if (!c.micro) throw Error(r.name + ' must be a live-tray crop.');
      r.cropId = c.id; crops.set(r.id, c.id);
    }
    const taken = new Set(state.plantings.map(p => p.id));   // every id a planting holds (keys differ, so no two batches here are given one)
    let back = 0;
    const records = model.batches.map(b => {
      let original = old.find(p => p.liveTray && p.liveTray.key === b.key);
      // A sown batch taken off its demand plan stays a plain planting under its id (remove, keepRecorded). Where it meets its plan
      // again (one device deleted the plan while the other changed it, and the join kept both), its id says which week it is: it is
      // that week's batch again, as it was recorded, and the week is not made a second time beside it.
      // (or under one of the free ids after it, where the worked one was held when the batch was made: the one with work recorded first).
      // It is one only if it is still on the benches and of the row's crop: a planting given such an id by a file edited by hand keeps it.
      const base = batchId(plan.id, b.key), line = original ? [] : state.plantings.filter(p => !p.liveTray && nth(base, p.id) && p.bedId === bed.id && p.cropId === crops.get(b.rowId)).sort((x, y) => nth(base, x.id) - nth(base, y.id));
      const plain = line.find(p => locked(state, p, options.records)) || line[0];
      if (plain && locked(state, plain, options.records)) { back++; return { ...plain, liveTray: { planId: plan.id, key: b.key, ready: b.ready, week: b.week, rowId: b.rowId } }; }
      if (plain) original = plain;   // nothing recorded on it (only a hand edit leaves one plain beside its plan: a join ties such a batch back first): made the week's batch again, under its id
      if (original && done.includes(original)) return original;
      const id = (original && original.id) || free(base, x => taken.has(x));   // held by anything else: only by a file edited by hand
      const p = { ...(original || {}), id, bedId: bed.id, cropId: crops.get(b.rowId), date: b.sow, trays: b.trays, dtm: b.days, timingMode: 'manual', price: b.price, yield: 1,
        liveTray: { ...((original && original.liveTray) || {}), planId: plan.id, key: b.key, ready: b.ready, week: b.week, rowId: b.rowId } };
      p.growingDefaults = { v: 1, cropId: p.cropId, crop: { mk: { present: true, value: 1 }, baseUnit: { present: true, value: 'tray' }, yBasis: { present: true, value: 'tray' }, gh: { present: true, value: 0 } } };
      if (plan.customerId) p.customerId = plan.customerId; else delete p.customerId;
      // A batch's sowing day can be set by hand on the Sowing view. It holds while it falls before the day the batch is due.
      if (p.sowOn && p.sowOn < b.ready) { p.date = p.sowOn; p.dtm = Math.round((date(b.ready) - date(p.sowOn)) / 86400000); } else delete p.sowOn;
      // A crop row may name the variety its trays are sown with, so that sowing them draws that variety's seed.
      const row = plan.rows.find(r => r.id === b.rowId);
      if (row && 'varietyId' in row) { if (row.varietyId) p.varietyId = row.varietyId; else delete p.varietyId; }
      return p;
    });
    const wanted = new Map(records.map(p => [p.id, p]));
    for (const p of done) if (!wanted.has(p.id)) wanted.set(p.id, p);   // sown for a week or a crop the demand no longer lists: still history
    state.plantings = state.plantings.filter(p => !(p.liveTray && p.liveTray.planId === plan.id) || wanted.has(p.id)).map(p => wanted.get(p.id) || p);
    const have = new Set(state.plantings.map(p => p.id));
    state.plantings.push(...records.filter(p => !have.has(p.id)));
    state.liveTrayPlans = (state.liveTrayPlans || []).filter(p => p.id !== plan.id).concat({ ...prior, ...plan, updatedAt: options.now || new Date().toISOString() });
    return { plan: state, saved: plan, records, model, kept: done.length + back };
  }
  /**
   * Take a demand plan and its batches out of a farm plan. With keepRecorded, batches with work recorded
   * stay as plain plantings on the benches, no longer tied to a demand plan.
   */
  function remove(farm, id, records, options = {}) {
    const old = farm.plantings.filter(p => p.liveTray && p.liveTray.planId === id), done = new Set(old.filter(p => locked(farm, p, records)).map(p => p.id));
    if (done.size && !options.keepRecorded) throw Error('Recorded work is attached to this plan. Keep its production history intact.');
    const plantings = farm.plantings.filter(p => !(p.liveTray && p.liveTray.planId === id) || done.has(p.id)).map(p => { if (!done.has(p.id)) return p; const { liveTray, ...rest } = p; return rest; });
    return { ...farm, plantings, liveTrayPlans: (farm.liveTrayPlans || []).filter(p => p.id !== id) };
  }
  /**
   * Which of these plantings may be removed by hand: { ids, kept }. A batch tied to a demand plan the farm plan holds follows that
   * demand, as the batch's own panel says (it offers no removal): its weeks and trays change on Live trays, and its plan's next save
   * would make the week again, under the same id. A sown one so made again would come back unsown while its seed stays drawn, and
   * two devices' plans could then not be joined. `kept`: the tied batches, which stay.
   */
  function removable(farm, ids) {
    const plans = new Set((farm.liveTrayPlans || []).map(t => t.id)), byId = new Map((farm.plantings || []).map(p => [p.id, p])), kept = [], free = [];
    for (const id of ids) { const p = byId.get(id); if (p && p.liveTray && plans.has(p.liveTray.planId)) kept.push(p); else free.push(id); }
    return { ids: free, kept };
  }
  /** The difference between two farm plans as undoable steps, in the form the app commits. */
  function ops(before, after) {
    const out = [], same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
    for (const [key, kind] of [['gardens', 'garden'], ['beds', 'bed'], ['crops', 'crop'], ['plantings', null]]) {
      const was = new Map((before[key] || []).map(x => [x.id, x])), now = new Map((after[key] || []).map(x => [x.id, x]));
      for (const [id, x] of was) if (!now.has(id)) out.push({ ...(kind ? { kind } : {}), before: x, after: null });
      for (const [id, x] of now) if (!was.has(id)) out.push({ ...(kind ? { kind } : {}), before: null, after: x }); else if (!same(was.get(id), x)) out.push({ ...(kind ? { kind } : {}), before: was.get(id), after: x });
    }
    if (!same(before.liveTrayPlans, after.liveTrayPlans)) out.push({ kind: 'trays', before: before.liveTrayPlans || null, after: after.liveTrayPlans || null });
    return out;
  }

  /** The live-tray batches a plan holds, as the engine works them out: sow and ready dates, trays, expected revenue, seed. */
  function batches(eng, E) {
    const out = [];
    for (const p of eng.plan.plantings) {
      const r = eng.calc(p);
      if (!r || !r.rack || !r.c.micro || r.b.active === false || r.g.active === false) continue;
      const price = p.price != null && p.price !== '' ? Math.max(0, +p.price || 0) : Math.max(0, +r.c.price || 0);
      const yld = Math.max(0, +(p.yield != null && p.yield !== '' ? p.yield : r.c.yield) || 0);
      const mk = Math.min(1, Math.max(0, Number.isFinite(+r.c.mk) && r.c.mk !== null && r.c.mk !== '' ? +r.c.mk : 0.9));
      const lost = !(r.harvestDays > 0);
      const revenue = lost ? 0 : r.len * yld * mk * price;
      out.push({
        p, r, id: p.id, cropId: p.cropId, name: short(r.c.name),
        sow: E.d2s(r.field), ready: E.d2s(r.first), trays: r.len, price, revenue, failed: lost,
        seedG: r.seedG || 0, seeds: r.rack ? r.seeds || 0 : 0,
        sown: !!(p.done && p.done.sow), planned: !!p.liveTray, planId: p.liveTray ? p.liveTray.planId : null,
      });
    }
    return out.sort((a, b) => a.sow.localeCompare(b.sow) || a.name.localeCompare(b.name));
  }
  /** Trays to sow, trays ready and expected revenue for each week (Monday) the batches touch, with the empty weeks between. */
  function weeks(list) {
    const map = new Map();
    for (const b of list) {
      for (const [d, k] of [[b.sow, 'sow'], [b.ready, 'ready']]) {
        const w = monday(d);
        const row = map.get(w) || { week: w, sow: 0, ready: 0, revenue: 0 };
        if (k === 'sow') {
          row.sow += b.trays;
        } else {
          if (!b.failed) row.ready += b.trays;
          row.revenue += b.revenue;
        }
        map.set(w, row);
      }
    }
    if (map.size) { const keys = [...map.keys()].sort(); for (let w = keys[0]; w <= keys[keys.length - 1]; w = add(w, 7)) if (!map.has(w)) map.set(w, { week: w, sow: 0, ready: 0, revenue: 0 }); }
    return [...map.values()].sort((a, b) => a.week.localeCompare(b.week));
  }
  /** Season totals for each crop: trays, batches, expected revenue, and seed where the crop has a rate. */
  function byCrop(list) {
    const map = new Map();
    for (const b of list) {
      const row = map.get(b.cropId) || { cropId: b.cropId, name: b.name, crop: b.r.c, trays: 0, batches: 0, revenue: 0, seedG: 0, seeds: 0, sown: 0, first: b.sow, last: b.ready };
      row.trays += b.trays; row.batches++; row.revenue += b.revenue; row.seedG += b.seedG; row.seeds += b.seeds; if (b.sown) row.sown += b.trays;
      if (b.sow < row.first) row.first = b.sow; if (b.ready > row.last) row.last = b.ready;
      map.set(b.cropId, row);
    }
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  return { POOL_NAME, POOL_NAME_BEFORE, poolRenamed, draft, validate, schedule, locked, apply, remove, removable, ops, batches, weeks, byCrop, monday, mondayOnOrAfter, add, short, norm, SEASONS };
});

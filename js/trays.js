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
 * Extra trays, sown in case some fail, are a demand plan of their own (`extra: true`, one a season) and not a figure on a kitchen's:
 * two devices that change an extra and a kitchen's amount then change two records, and a join keeps both. Its rows say how many more of
 * each crop; the weeks, the days and the variety are read off the kitchens, so its batches are worked out again whenever theirs are.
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
  const addDay = s => add(s, 1), add7 = s => add(s, 7);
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
  /** That garden's record under its present name, or null when there is nothing to rename. A name the grower gave it is left alone. */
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
  // ── extra trays ──
  /** The start of the id the season's extra trays are kept under: one record a season, whichever device makes it. js/engine.js knows it too (isSpare). */
  const EXTRA = 'tray-extra-';
  const isExtra = plan => !!plan && (plan.extra === true || String(plan.id || '').startsWith(EXTRA));
  /** A tray sown as an extra. The mark stays on one that is sown and off its record; the record's id tells one made by a planner that sets no mark. */
  const isSpare = p => p.spare === true || !!(p.liveTray && String(p.liveTray.planId).startsWith(EXTRA));
  /** The season's kitchens, by their ids: saving one moves it to the end of the plan's list, and which of two kitchens an extra goes by must not turn on that. */
  const kitchensOf = (farm, year) => (farm.liveTrayPlans || []).filter(t => t.year === year && !isExtra(t)).sort((a, b) => (a.id < b.id ? -1 : 1));
  const extraOf = (farm, year) => (farm.liveTrayPlans || []).find(t => t.year === year && isExtra(t)) || null;
  /**
   * What the kitchens' own plans ask to be sown: a line a crop, with each week any of them takes it.
   * Where two kitchens take one crop, the days and the variety are those of the first here that has it that week.
   * [{ cropId, name, days, weeks: [{ week, ready, sow, days, varietyId, trays, from: [{ planId, key }] }] }]
   */
  function wantedOf(plans) {
    const crops = new Map();
    for (const plan of plans) {
      let model;
      try { model = schedule(plan); } catch (_) { continue; }   // a record that makes no season has no weeks to add to
      const rows = new Map(plan.rows.map(r => [r.id, r]));
      for (const r of plan.rows) if (r.cropId && !crops.has(r.cropId)) crops.set(r.cropId, { cropId: r.cropId, name: r.name, days: r.days, weeks: new Map() });
      for (const b of model.batches) {
        const row = rows.get(b.rowId), crop = crops.get(row.cropId);
        if (!crop) continue;
        const w = crop.weeks.get(b.week) || { week: b.week, ready: b.ready, sow: b.sow, days: b.days, varietyId: row.varietyId || null, trays: 0, from: [] };
        w.trays += b.trays;
        w.from.push({ planId: plan.id, key: b.key });
        crop.weeks.set(b.week, w);
      }
    }
    return [...crops.values()].map(c => ({ ...c, weeks: [...c.weeks.values()].sort((a, b) => a.week.localeCompare(b.week)) }));
  }
  /** The extra batches a season's record asks for beside those kitchens: the shape of schedule's, with the crop and variety each is of. */
  function extraBatches(record, plans) {
    const rows = new Map(record.rows.map(r => [r.cropId, r])), out = [];
    for (const c of wantedOf(plans)) {
      const row = rows.get(c.cropId), trays = row ? row.spring : 0;   // one figure for the whole season, written in all three
      if (trays > 0) for (const w of c.weeks) out.push({ key: row.id + ':' + w.week, rowId: row.id, cropId: c.cropId, name: c.name, week: w.week, ready: w.ready, sow: w.sow, days: w.days, varietyId: w.varietyId, from: w.from, trays, price: 0 });
    }
    return out;
  }
  /** The put-off that stands on an unsown batch due to be sown on `sow` (js/week.js, delay): { from, to }, or null. One with a day set by hand carries it there. */
  function putOff(p, sow) {
    const d = p && !p.sowOn && p.tasks && p.tasks.delay && p.tasks.delay.sow;
    return d && d.from === sow && d.to === p.date ? d : null;
  }
  /** Does a demand plan among these ask for the week this batch is of? */
  function lists(plans, p) {
    const own = (plans || []).find(t => t.id === p.liveTray.planId);
    if (!own) return false;
    try { return (isExtra(own) ? extraBatches(own, plans.filter(t => t.year === own.year && !isExtra(t))) : schedule(own).batches).some(b => b.key === p.liveTray.key); } catch (_) { return false; }
  }

  /**
   * Put a demand plan's weekly batches ({ key, rowId, cropId, week, ready, sow, days, trays, price, varietyId, sowOn }) into `state`, in place of those it had (`old`).
   * `done`: those of them with work recorded, which stay as they are.
   */
  function write(state, plan, batches, bed, old, done, options) {
    const taken = new Set(state.plantings.map(p => p.id));   // every id a planting holds (keys differ, so no two batches here are given one)
    let back = 0;
    const records = batches.map(b => {
      let original = old.find(p => p.liveTray && p.liveTray.key === b.key);
      // A sown batch taken off its demand plan stays a plain planting under its id (remove, keepRecorded). Where it meets its plan
      // again (one device deleted the plan while the other changed it, and the join kept both), its id says which week it is: it is
      // that week's batch again, as it was recorded, and the week is not made a second time beside it.
      // (or under one of the free ids after it, where the worked one was held when the batch was made: the one with work recorded first).
      // It is one only if it is still on the benches and of the row's crop: a planting given such an id by a file edited by hand keeps it.
      const base = batchId(plan.id, b.key), line = original ? [] : state.plantings.filter(p => !p.liveTray && nth(base, p.id) && p.bedId === bed.id && p.cropId === b.cropId).sort((x, y) => nth(base, x.id) - nth(base, y.id));
      const plain = line.find(p => locked(state, p, options.records)) || line[0];
      if (plain && locked(state, plain, options.records)) { back++; return { ...plain, liveTray: { planId: plan.id, key: b.key, ready: b.ready, week: b.week, rowId: b.rowId } }; }
      if (plain) original = plain;   // nothing recorded on it (only a hand edit leaves one plain beside its plan: a join ties such a batch back first): made the week's batch again, under its id
      if (original && done.includes(original)) return original;
      const id = (original && original.id) || free(base, x => taken.has(x));   // held by anything else: only by a file edited by hand
      const p = { ...(original || {}), id, bedId: bed.id, cropId: b.cropId, date: b.sow, trays: b.trays, dtm: b.days, timingMode: 'manual', price: b.price, yield: 1,
        liveTray: { ...((original && original.liveTray) || {}), planId: plan.id, key: b.key, ready: b.ready, week: b.week, rowId: b.rowId } };
      p.growingDefaults = { v: 1, cropId: p.cropId, crop: { mk: { present: true, value: 1 }, baseUnit: { present: true, value: 'tray' }, yBasis: { present: true, value: 'tray' }, gh: { present: true, value: 0 } } };
      if (plan.customerId) p.customerId = plan.customerId; else delete p.customerId;
      // A batch's sowing day can be set by hand on the Sowing view. It holds while it falls before the day the batch is due.
      if (!original && b.sowOn) p.sowOn = b.sowOn;
      if (p.sowOn && p.sowOn < b.ready) { p.date = p.sowOn; p.dtm = Math.round((date(b.ready) - date(p.sowOn)) / 86400000); } else delete p.sowOn;
      // A crop row may name the variety its trays are sown with, so that sowing them draws that variety's seed.
      if ('varietyId' in b) { if (b.varietyId) p.varietyId = b.varietyId; else delete p.varietyId; }
      if (isExtra(plan)) {
        p.spare = true;
        const { sow, ...others } = (p.tasks && p.tasks.delay) || {};
        // put off by the grower, it keeps that day. A day it was put off from that is no longer its own is forgotten with the put-off.
        if (b.put) Object.assign(p, { date: b.put.to, tasks: { ...p.tasks, delay: { ...others, sow: b.put } } });
        else if (sow && !p.sowOn) {
          const { delay, ...tasks } = p.tasks;
          if (Object.keys(others).length) tasks.delay = others;
          if (Object.keys(tasks).length) p.tasks = tasks; else delete p.tasks;
        }
      }
      return p;
    });
    const wanted = new Map(records.map(p => [p.id, p]));
    for (const p of done) if (!wanted.has(p.id)) wanted.set(p.id, p);   // sown for a week or a crop the demand no longer lists: still history
    state.plantings = state.plantings.filter(p => !(p.liveTray && p.liveTray.planId === plan.id) || wanted.has(p.id)).map(p => wanted.get(p.id) || p);
    const have = new Set(state.plantings.map(p => p.id));
    state.plantings.push(...records.filter(p => !have.has(p.id)));
    return { records, back };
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
    if (isExtra(input)) throw Error('Extra trays follow the kitchens. Change them under Bench Trays, in Successions.');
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
    const rows = new Map(plan.rows.map(r => [r.id, r]));
    const { records, back } = write(state, plan, model.batches.map(b => ({ ...b, cropId: crops.get(b.rowId), ...('varietyId' in rows.get(b.rowId) ? { varietyId: rows.get(b.rowId).varietyId } : {}) })), bed, old, done, options);
    state.liveTrayPlans = (state.liveTrayPlans || []).filter(p => p.id !== plan.id).concat({ ...prior, ...plan, updatedAt: options.now || new Date().toISOString() });
    return { plan: follow(state, plan.year, options), saved: plan, records, model, kept: done.length + back };
  }
  /**
   * The season's extra trays, made to follow its kitchens: as many more of each crop as its record says, in each week a kitchen takes that
   * crop. The record itself is not touched, so that a kitchen changed on one device and an extra changed on another are never one record
   * changed twice. A week whose sowing day is past (before options.today) gains no extra: those trays can't be sown for it any more.
   */
  function follow(farm, year, options) {
    const plan = extraOf(farm, year), kitchens = kitchensOf(farm, year);
    if (!plan) return farm;
    if (!kitchens.length) return remove(farm, plan.id, options.records, { ...options, keepRecorded: true });
    const state = { ...farm, plantings: farm.plantings.slice() }, bed = state.beds.find(b => b.liveTrayPool === true);
    if (!bed) return farm;
    const old = state.plantings.filter(p => p.liveTray && p.liveTray.planId === plan.id), done = old.filter(p => locked(state, p, options.records)), had = new Map(old.map(p => [p.liveTray.key, p]));
    const at = new Map(state.plantings.filter(p => p.liveTray).map(p => [p.liveTray.planId + '\u0000' + p.liveTray.key, p]));
    const batches = [];
    for (const b of extraBatches(plan, kitchens)) {
      const first = at.get(b.from[0].planId + '\u0000' + b.from[0].key), was = had.get(b.key), sowOn = first && first.sowOn < b.ready ? first.sowOn : undefined;
      const put = putOff(was || first, b.sow), sow = (put && put.to) || (was ? was.sowOn : sowOn) || b.sow;
      if (options.today && sow < options.today) {
        if (was) batches.push({ ...b, put, trays: Math.min(b.trays, +was.trays || 0) });
      } else batches.push({ ...b, put, sowOn });
    }
    write(state, plan, batches, bed, old, done, options);
    return state;
  }
  /**
   * A plan two devices' changes were joined into, or a step was taken out of since, with its extras worked out again: a join takes the extra one device added and the week
   * another device took from a kitchen, each as it was. The same plan gives both devices the same answer. The plan itself, where nothing differs.
   */
  function settle(farm, options) {
    const records = (farm.liveTrayPlans || []).filter(isExtra), held = new Set(records.map(t => t.id)), loose = new Set(farm.plantings.filter(p => p.liveTray && isSpare(p) && !held.has(p.liveTray.planId)).map(p => p.liveTray.planId)), how = { ...options, keepRecorded: true };
    if (!records.length && !loose.size) return farm;
    let next = farm;
    for (const id of loose) next = remove(next, id, options.records, how);   // the extras were taken off, and a batch of theirs was changed or made meanwhile
    for (const t of records) next = follow(next, t.year, how);
    return ops(farm, next).length ? next : farm;
  }
  /**
   * Say how many extra trays of each crop to sow every week a kitchen takes it: each: { cropId: trays }. A crop left out, or that no kitchen
   * takes, gets none; none of any crop takes the record out. options: as apply's, and today (a date).
   */
  function setExtras(farm, year, each, options) {
    const kitchens = kitchensOf(farm, year), prior = extraOf(farm, year), crops = wantedOf(kitchens);
    if (!kitchens.length) throw Error('No kitchen takes live trays this season, so there is nothing to add to.');
    if (!crops.some(c => each[c.cropId] > 0)) return prior ? remove(farm, prior.id, options.records, { ...options, keepRecorded: true }) : farm;
    const past = new Map((prior ? prior.rows : []).map(r => [r.cropId, r.id])), least = k => kitchens.map(p => p[k]).sort()[0], most = k => kitchens.map(p => p[k]).sort().at(-1);
    // every field a kitchen's record has: a planner that does not know extras lists this one as a kitchen that pays nothing, and keeps it
    const plan = validate({ v: 1, ...prior, id: prior ? prior.id : EXTRA + year, extra: true, year, name: 'Extra trays', customerId: '', from: least('from'), through: most('through'), summer: kitchens[0].summer, fall: kitchens[0].fall,
      rows: crops.map(c => ({ id: past.get(c.cropId) || 'x-' + c.cropId, cropId: c.cropId, name: c.name, days: c.days, price: 0, ...Object.fromEntries(SEASONS.map(k => [k, each[c.cropId] || 0])) })) });
    const record = { ...plan, updatedAt: options.now || new Date().toISOString() }, list = farm.liveTrayPlans || [];
    return follow({ ...farm, liveTrayPlans: prior ? list.map(t => (t === prior ? record : t)) : [...list, record] }, year, options);
  }
  /**
   * The season as it stands without the extras that are still to sow, for weigh to lay others on. E is the engine's own module, engineOf(plan)
   * the engine of a plan. An extra already sown is history: it is part of what stands.
   */
  function standing(farm, year, { E, engineOf, ...options }) {
    const bare = setExtras(farm, year, {}, options), eng = engineOf(bare), days = [];
    for (let d = new Date(year, 0, 1); d.getFullYear() === year; d = E.addDays(d, 1)) days.push({ day: iso(d), base: eng.benchDay(d).pools.heated.used });
    return { farm, year, options, cap: eng.heatedTraySpaces(), days, kept: new Set(bare.plantings.map(p => p.id)) };
  }
  /**
   * What the season comes to with these extras ({ cropId: trays }), read off the plan that would then be saved.
   * weeks: the fullest day of each on the heated benches, { key: its Monday, base: without the extras still to sow, most, day }.
   * crops: { cropId, name, days, varietyId, runs: the weeks in a row that sow alike, { from, last, ready, kitchens, extra } }.
   * full: the days the benches are over full. crowded: an extra still to sow stands on one of them. changed: whether the plan would differ.
   */
  function weigh(base, each) {
    const { farm, year, options, cap, kept } = base, prior = extraOf(farm, year), next = setExtras(farm, year, each, { ...options, now: (prior && prior.updatedAt) || options.now });
    const more = next.plantings.filter(p => isSpare(p) && !kept.has(p.id)), up = new Map();
    for (const p of more) for (let d = p.date, end = add(p.date, p.dtm); d < end; d = addDay(d)) up.set(d, (up.get(d) || 0) + p.trays);
    const weeks = [], full = [];
    for (const { day, base: b } of base.days) {
      const key = monday(day), most = b + (up.get(day) || 0);
      let w = weeks.at(-1);
      if (!w || w.key !== key) weeks.push(w = { key, base: b, most: -1, day });
      w.base = Math.max(w.base, b);
      if (cap > 0 && most > cap + 0.05) full.push(day);
      if (most > w.most + 1e-9) Object.assign(w, { most, day });
    }
    const at = new Map(next.plantings.filter(p => p.liveTray).map(p => [p.liveTray.planId + '\u0000' + p.liveTray.key, p])), extra = new Map(next.plantings.filter(p => p.liveTray && isSpare(p)).map(p => [p.cropId + p.liveTray.week, p]));
    const crops = wantedOf(kitchensOf(next, year)).map(({ weeks: list, ...c }) => {
      const runs = [];
      for (const w of list) {
        const kitchens = sum(w.from, f => { const p = at.get(f.planId + '\u0000' + f.key); return p ? +p.trays || 0 : 0; }), more = extra.get(c.cropId + w.week), n = more ? more.trays : 0, run = runs.at(-1);
        if (run && run.kitchens === kitchens && run.extra === n && add7(run.week) === w.week) Object.assign(run, { last: w.sow, week: w.week });
        else runs.push({ from: w.sow, last: w.sow, ready: w.ready, week: w.week, kitchens, extra: n });
      }
      return { ...c, varietyId: list.length ? list[0].varietyId : null, runs };
    });
    const beds = new Set(farm.beds.filter(b => b.liveTrayPool === true).map(b => b.id)), on = plan => plan.plantings.filter(p => beds.has(p.bedId) && (p.date.startsWith(year + '-') || (p.liveTray && p.liveTray.ready.startsWith(year + '-'))));
    const all = on(next), spare = all.filter(isSpare), trays = list => sum(list, p => +p.trays || 0);
    return { cap, weeks, crops, total: trays(all), extra: trays(spare), more: trays(spare) - trays(on(farm).filter(isSpare)), first: more.map(p => p.date).filter(d => !options.today || d >= options.today).sort()[0] || null,
      changed: ops(farm, next).length > 0, crowded: full.some(d => up.has(d)), full };
  }
  /**
   * Take a demand plan and its batches out of a farm plan. With keepRecorded, batches with work recorded
   * stay as plain plantings on the benches, no longer tied to a demand plan.
   */
  function remove(farm, id, records, options = {}) {
    const old = farm.plantings.filter(p => p.liveTray && p.liveTray.planId === id), done = new Set(old.filter(p => locked(farm, p, records)).map(p => p.id));
    if (done.size && !options.keepRecorded) throw Error('Recorded work is attached to this plan. Keep its production history intact.');
    const plantings = farm.plantings.filter(p => !(p.liveTray && p.liveTray.planId === id) || done.has(p.id)).map(p => { if (!done.has(p.id)) return p; const { liveTray, ...rest } = p; return isSpare(p) ? { ...rest, spare: true } : rest; });
    const gone = (farm.liveTrayPlans || []).find(p => p.id === id), left = { ...farm, plantings, liveTrayPlans: (farm.liveTrayPlans || []).filter(p => p.id !== id) };
    return gone && !isExtra(gone) ? follow(left, gone.year, { ...options, records }) : left;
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
      if (!r || !r.rack || !r.c.micro || eng.offGround(p, r)) continue;
      const price = p.price != null && p.price !== '' ? Math.max(0, +p.price || 0) : Math.max(0, +r.c.price || 0);
      const yld = Math.max(0, +(p.yield != null && p.yield !== '' ? p.yield : r.c.yield) || 0);
      const mk = Math.min(1, Math.max(0, Number.isFinite(+r.c.mk) && r.c.mk !== null && r.c.mk !== '' ? +r.c.mk : 0.9));
      const lost = !(r.harvestDays > 0);
      const spare = isSpare(p), revenue = lost || spare ? 0 : r.len * yld * mk * price;
      out.push({
        p, r, id: p.id, cropId: p.cropId, name: short(r.c.name),
        sow: E.d2s(r.field), ready: E.d2s(r.first), trays: r.len, price, revenue, failed: lost,
        seedG: r.seedG || 0, seeds: r.rack ? r.seeds || 0 : 0,
        sown: !!(p.done && p.done.sow), spare, planned: !!p.liveTray, planId: p.liveTray ? p.liveTray.planId : null,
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

  return { POOL_NAME, POOL_NAME_BEFORE, poolRenamed, draft, validate, schedule, locked, apply, remove, removable, isExtra, isSpare, kitchensOf, extraOf, wantedOf, setExtras, settle, standing, weigh, lists, ops, batches, weeks, byCrop, monday, mondayOnOrAfter, add, short, norm, SEASONS };
});

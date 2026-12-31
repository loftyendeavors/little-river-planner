/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — planning ahead: successions, and openings in the ground.
 *
 * Two questions a plan is asked once the main crops are in:
 *
 *   planRun()   "This crop, one whole bed every so many days, or so much a week, picked from here to there": a run of
 *               successions, each sowing one whole bed, worked out without changing the plan. Planned to an amount the
 *               spacing is found, never the size. What has no bed is said: a date is never moved to make a sowing fit.
 *               A run is kept as one (lrfNext.runs, and run: { id, n, gap } on each of its plantings).
 *   waiting()   plantings that have no bed yet. They are kept apart from the plan's plantings, so they
 *               count toward nothing (seeds, sowing, benches, the forecast) until one is put on a bed:
 *               landing() says where one would go in a space, and splits() how a bed could be shared.
 *   openings()  "Where is there room?": stretches of a bed that stand empty before, after or between the
 *               crops planned there, and fits() the crops whose whole cycle (growing, harvest, turnover)
 *               goes into one. Radishes before the eggplant; cabbage after the potatoes.
 *   fillGaps()  "This crop has weeks with none: which open bed fills them, and by what day?" The last day to sow, the
 *               first and last picking, how much a week and what it earns. One answer for every page that asks (#1374).
 *
 * All obey the guard rails (nothing lands on ground that is held) and the season (nothing goes out
 * before its first field date or into a closed house). A frost date never stops a planting: it is placed,
 * and carries the engine's frost note (frostNote). None changes the plan: they return plantings for the
 * app to add as one step.
 *
 * No DOM and no storage in this file. It runs in the browser and in Node.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine.js'), require('./rails.js'), require('./forecast.js'));
  else root.LRFSuccession = factory(root.LRFEngine, root.LRFRails, root.LRFForecast);
})(typeof self !== 'undefined' ? self : this, function (E, Rails, F) {
  'use strict';
  const EPS = 1e-6, PROBE = { sowing: false }, SEASON_KINDS = ['field', 'closed', 'timing'];
  const day = d => E.validDate(d) ? `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()]} ${d.getDate()}` : '—';
  const natural = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true });
  const round = v => Math.round(v * 1e9) / 1e9, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  let counter = 0;
  const newId = () => (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `id-${Date.now().toString(36)}-${(counter++).toString(36)}-${Math.random().toString(36).slice(2, 8)}`);
  const planYear = eng => +(eng.plan.settings && eng.plan.settings.year) || new Date().getFullYear();
  /** Why the season refuses a planting, in the engine's own words; null when it does not. A frost date is a note, never a refusal (frostNote). */
  function seasonTrouble(eng, p, r) {
    const early = eng.fieldFrostOnly(p, r), w = eng.warnings(p, r).find(x => SEASON_KINDS.includes(x.k) && !(x.k === 'field' && x.t === early));
    if (w) return w.t;
    // a crop with no season of its own still does not go into open ground before the farm's first field date
    const win = eng.fieldPlantingWindow(r.b, r.field.getFullYear());
    if (win.from && r.field < win.from && !p.established && !(r.out && r.out >= win.from)) return `Outdoor planting starts ${day(win.from)} here; this goes in ${day(r.field)}.`;
    return null;
  }
  /** What a frost date does to a planting, in the engine's own words (its frost warning, or a field day set by the frost alone); null when nothing. */
  function frostNote(eng, p, r) {
    const w = eng.warnings(p, r).find(x => x.k === 'frost');
    return w ? w.t : eng.fieldFrostOnly(p, r);
  }
  /** What a crop's summer gap does to a planting, in the engine's own words; null when none of its harvest falls in it. */
  function summerNote(eng, p, r) {
    if (!r || !(r.blackoutDays > 0)) return null;
    const w = eng.warnings(p, r).find(x => x.k === 'season' && /summer gap/i.test(x.t));
    return w ? w.t : null;
  }
  const kindWord = { bed: 'bed', tower: 'tower', containers: 'container group', bench: 'bench' };
  const unitOfKind = { bed: 'ft', tower: 'sites', containers: 'containers', bench: 'trays' };
  /** May this crop be planned in this space at all? */
  function suits(eng, crop, bed) {
    if (!crop || !bed || bed.active === false || (eng.gardenOf(bed) || {}).active === false || eng.isPool(bed)) return false;
    if (crop.micro) return eng.isRack(bed);
    if (eng.isRack(bed)) return false;
    return !eng.isTower(bed) || crop.tower === true;
  }
  /** The spaces a series may use: those of the gardens named, in that order, that suit the crop. */
  function spaces(eng, crop, gardenIds) {
    const order = new Map((gardenIds || []).map((id, i) => [id, i]));
    return (eng.plan.beds || []).filter(b => order.has(b.gardenId) && suits(eng, crop, b)).sort((a, b) => order.get(a.gardenId) - order.get(b.gardenId) || natural(a.bed, b.bed));
  }
  /** Gardens with any space this crop could go in, and how many. */
  function gardensFor(eng, crop) {
    const out = [];
    for (const g of eng.plan.gardens || []) {
      if (g.active === false) continue;
      const list = (eng.plan.beds || []).filter(b => b.gardenId === g.id && suits(eng, crop, b));
      if (list.length) out.push({ garden: g, spaces: list.length, kind: eng.spaceKind(list[0]), planted: list.some(b => eng.plantingsIn(b.id).some(p => p.cropId === crop.id)) });
    }
    return out;
  }

  // ───────────────────────────── successions ─────────────────────────────
  const LIMIT = 60;
  /** A space to judge a crop's days by when it has no bed: where the planting it copies stands, else where the crop is already grown, else the first that suits. */
  function refSpace(eng, crop, source) {
    const home = source && eng.bedOf(source.bedId);
    if (home && suits(eng, crop, home)) return home;
    const grown = gardensFor(eng, crop), pick = grown.find(g => g.planted) || grown[0];
    return pick ? (eng.plan.beds || []).find(b => b.gardenId === pick.garden.id && suits(eng, crop, b)) || null : null;
  }
  const SPACE_FIELDS = ['bedId', 'ft', 'startFt', 'bedLayout', 'trays', 'shelter', 'out'];
  /** Gardens can hold several kinds of space. Offer each kind separately. */
  function runGardens(eng, crop) {
    const out = [];
    for (const garden of eng.plan.gardens || []) {
      const groups = new Map();
      for (const bed of spaces(eng, crop, [garden.id])) {
        const kind = eng.spaceKind(bed);
        if (!groups.has(kind)) groups.set(kind, { garden, kind, spaces: 0, planted: false });
        const row = groups.get(kind);
        row.spaces++;
        if (!row.planted) row.planted = eng.plantingsIn(bed.id).some(p => p.cropId === crop.id);
      }
      out.push(...groups.values());
    }
    return out;
  }
  /** The latest planting of this crop and variety in this kind of space. Automatic live-tray batches follow demand. */
  function runSource(eng, cropId, varietyId, kind) {
    if (kind !== 'tower' && kind !== 'containers') return null;
    let latest = null, lastField = null;
    for (const p of eng.plan.plantings) {
      if (p.cropId !== cropId || (varietyId && p.varietyId !== varietyId) || p.liveTray || p.established || p.failed) continue;
      const bed = eng.bedOf(p.bedId);
      if (!bed || eng.spaceKind(bed) !== kind) continue;
      const r = eng.calc(p);
      if (r && (!lastField || r.field > lastField)) { latest = p; lastField = r.field; }
    }
    return latest;
  }
  /** Make a new planting. Crops on beds use their defaults. Other spaces can follow a planting's cycle and block size. */
  function draftFor(eng, o, bed, date) {
    let source = o.source;
    if (source) {
      source = { ...source };
      // The model supplies the growing settings. The variety and its sales unit belong to this run.
      if (!o.variety) delete source.varietyId;
      delete source.sowOn;
      delete source.harvestEnd;
      delete source.out;       // an absolute date from the earlier sowing
      if (o.kind === 'bench') source.trays = o.size;
      if (o.kind === 'containers') source.ft = o.size;
    }
    const payload = source ? { plantingId: source.id, copy: true } : { cropId: o.crop.id, varietyId: o.variety ? o.variety.id : undefined };
    const res = Rails.propose(eng, payload, { bedId: bed.id, date }, { source, noShrink: false });
    if (o.kind === 'tower' && res.r && res.r.plants !== eng.capOf(bed)) {
      res.p = { ...res.p, towerUsedSites: eng.capOf(bed) };
      res.r = eng.evaluate(res.p);
    }
    return res;
  }
  // ── sized by harvest ──
  /**
   * What a planting gives of what a series is sized by: the crop's own line, or (`o.thing`, an id) another thing the crop sells.
   * Null where the planting gives none of it: a thing sold from one place only is not had from another.
   */
  function given(eng, o, p, r) {
    const y = eng.yieldOf(p, r), parts = y && eng.soldOf ? eng.soldOf(p, r, y) : null;
    if (!y || !parts) return o.thing ? null : y;
    return parts.find(x => (x.thing || '') === (o.thing || '')) || null;
  }
  /** Why the crop's own line cannot be sized from a planting: where it stands, everything is sold as another thing. Null where that is not so. */
  function soldElse(eng, p, r) {
    const own = eng.yieldOf(p, r), parts = own && eng.soldOf ? eng.soldOf(p, r, own) : null;
    if (!parts || parts.some(x => !x.thing)) return null;
    return `Everything ${r.c.name} gives there is sold as ${parts.map(x => x.name).join(' and ')}, so there is no amount of ${r.c.name} itself to plan from it. Choose ${parts[0].name} under “Of”, or a garden where ${r.c.name} itself is sold.`;
  }
  const NEAR = 0.05;           // a week within a twentieth of what was asked is a full week
  /**
   * What a planting worked out in a space is expected to give, and what that rests on: `per` is what one foot of bed (or one
   * whole tower or group) gives to sell; `open` says the yield is the new-crop starting figure nobody has looked at; `part` is how
   * much of the stretch it is meant to serve its harvest really covers (a harvest the season cuts short serves fewer days).
   */
  function gauge(eng, o, p, r) {
    const y = given(eng, o, p, r);
    if (!y) return null;
    const soil = eng.isSoilBed(r.b), size = soil ? r.physicalLength : 1, hf = eng.harvestFor(o.crop.id, p.varietyId), env = eng.envOf(r.b);
    const keepDays = Math.round((y.keep || 0) * 7), once = y.pattern === 'once', more = keepDays > 0 ? keepDays - 1 : 0;
    const meant = once ? Math.max(1, keepDays) : Math.max(1, r.expectedHarvestDays) + more, there = once ? Math.max(1, keepDays) : r.harvestDays + more;
    return { y, soil, size, per: size > 0 ? y.units / size : 0, env, meant, there, part: clamp(there / Math.max(1, Math.min(meant, o.every || meant)), 0, 1),
      open: !y.own && y.by === 'default' && !!(hf && hf.open && hf.open.yield), first: r.first, last: r.last, field: r.field, cap: r.cap, bed: r.b };
  }
  const openWhy = crop => `${crop.name} stands on a yield nobody has checked. Set it on Crops, and plantings can be sized from it.`;
  function heldWhy(eng, res) {
    const first = (res.blockers || []).slice().sort((a, b) => a.from - b.from)[0];
    if (!first) return 'No room for these dates';
    if (first.rest) return 'Resting then';
    const c = eng.crop(first.p.cropId);
    return `Held by ${c ? c.name.toLowerCase() : 'another crop'}`;
  }
  /** What holds a space a trial planting was refused, for the page to say without reading the sentence: `own` where it is a planting of
   * the succession being laid (`runId`), `by` the crop's name where it is another planting, `rest` where it rests. */
  function heldBy(eng, res, runId) {
    const first = (res.blockers || []).slice().sort((a, b) => a.from - b.from)[0];
    if (!first) return {};
    if (first.rest) return { rest: true };
    const c = eng.crop(first.p.cropId), by = c ? c.name.toLowerCase() : 'another crop';
    return first.p.run && runId && first.p.run.id === runId ? { own: true, by } : { by };
  }

  // ───────────────────────────── a run (E4, #90 section 9, #102) ─────────────────────────────
  // A run is one succession kept as one thing: a sowing of one whole bed every so many days. Planned by beds, the spacing is
  // given; planned to an amount a week, the spacing is found: the largest number of whole days apart at which whole beds give,
  // on average over the weeks asked, at least the amount wanted, of the run's own (what the plan already gives is said beside it, and
  // not taken off: a run is planned for an amount of its own, #102's example). The size of a sowing never
  // changes, a date is never moved to make one fit, and a frost date stops none (it is placed and marked). The yield of a bed
  // is asked of the engine (yieldOf) on a trial planting of that whole bed, and the weeks are read off the forecast itself, built
  // with the trial plantings in the plan, less the forecast without them: nothing here multiplies a stored figure.
  const RUN_BY = ['beds', 'amount'], RUN_DATES = ['picking', 'planting'], RUN_REACH = ['spacing', 'refill'];
  const isRun = x => !!x && typeof x === 'object' && !Array.isArray(x) && typeof x.id === 'string' && !!x.id && typeof x.cropId === 'string';
  /** The runs a plan keeps (lrfNext.runs), in the order they were added. */
  function runs(plan) {
    const list = plan && plan.lrfNext && plan.lrfNext.runs;
    return Array.isArray(list) ? list.filter(isRun) : [];
  }
  /** The plantings of a run, by their number in it. */
  const runPlantings = (plan, id) => ((plan && plan.plantings) || []).filter(p => p.run && p.run.id === id).sort((a, b) => (a.run.n || 0) - (b.run.n || 0));
  const ids = list => (Array.isArray(list) ? list.filter(x => typeof x === 'string' && x) : []);
  /** A run's description read and checked: the options the solver works from, or { error }. */
  function runOptions(eng, input) {
    const o0 = input || {}, crop = eng.crop(o0.cropId);
    if (!crop) return { error: 'Choose a crop.' };
    const kind = o0.kind || 'bed';
    if (!Object.hasOwn(kindWord, kind)) return { error: 'Choose a kind of growing space.' };
    if (crop.micro && (kind !== 'bench' || !o0.sourceId || o0.by === 'amount')) return { error: 'Live trays are planned from weekly demand, under Live trays in the Nursery view. Open a manual bench planting to repeat its trays by spacing.' };
    if (eng.isCoverCrop(crop) || (!crop.micro && !(+crop.dtm > 0))) return { error: `${crop.name} has no harvest to plan a succession by.` };
    let variety = o0.varietyId ? eng.variety(o0.varietyId) : null;
    if (o0.varietyId && (!variety || variety.cropId !== crop.id)) return { error: 'That variety belongs to another crop.' };
    const source = kind === 'bed' ? null : o0.sourceId ? eng.planting(o0.sourceId) : runSource(eng, crop.id, o0.varietyId, kind);
    const model = source && eng.calc(source);
    if (o0.sourceId && kind !== 'bed' && (!model || source.cropId !== crop.id || (o0.varietyId && source.varietyId !== o0.varietyId) || source.liveTray || source.established || eng.isPool(eng.bedOf(source.bedId)) || eng.spaceKind(eng.bedOf(source.bedId)) !== kind)) return { error: 'Choose a planting of this crop and variety in this kind of space.' };
    if (kind === 'bench' && (!source || !crop.micro)) return { error: 'Open a live-tray planting on a bench to repeat its trays.' };
    if (kind === 'bench' && !variety && source.varietyId) variety = eng.variety(source.varietyId);
    const size = source && (kind === 'bench' || kind === 'containers') ? model.physicalLength : null;
    const by = o0.by || 'beds', datesFor = o0.datesFor || 'picking', reach = o0.reach || 'spacing';
    if (!RUN_BY.includes(by)) return { error: 'Plan by days apart, or by an amount a week.' };
    if (!RUN_DATES.includes(datesFor)) return { error: 'The dates are for picking, or for planting.' };
    if (!RUN_REACH.includes(reach)) return { error: 'A planting is one whole bed: only the spacing changes to reach the amount.' };
    const refill = reach === 'refill';
    if (refill && by !== 'beds') return { error: 'Back to back is planned by beds, not by an amount a week.' };
    if (refill && kind !== 'bed') return { error: `Back to back is for beds: a ${kindWord[kind]} is planned by days apart.` };
    if (o0.wholeBeds === false) return { error: 'A planting of a succession is one whole bed.' };
    const from = E.s2d(o0.from), to = E.s2d(o0.to);
    if (!E.validDate(from)) return { error: 'Choose the first date.' };
    if (!E.validDate(to) || to < from) return { error: 'Choose a last date on or after the first.' };
    let every = null, want = null, margin = 0, beds = null;
    if (refill) {
      // back to back: how many beds, and (only where the grower gives it) the days between their first plantings
      beds = +o0.beds;
      if (!(Number.isInteger(beds) && beds >= 1 && beds <= LIMIT)) return { error: `Beds: a whole number from 1 to ${LIMIT}.` };
      if (o0.every != null && o0.every !== '') {
        every = Math.round(+o0.every);
        if (!(every >= 1 && every <= 366)) return { error: 'Days apart: a whole number from 1 to 366.' };
      }
    } else if (by === 'beds') {
      every = Math.round(+o0.every);
      if (!(every >= 1 && every <= 366)) return { error: 'Days apart: a whole number from 1 to 366.' };
      const count = Math.floor(E.dayDiff(to, from) / every) + 1;
      if (count > LIMIT) return { error: `That is ${count} plantings. Plan up to ${LIMIT} at a time: shorten the dates or widen the days apart.` };
    } else {
      want = +o0.want; margin = o0.margin == null || o0.margin === '' ? 0 : +o0.margin;
      if (!(want > 0 && want <= 1e6)) return { error: 'Wanted a week: a number above zero.' };
      if (!(margin >= 0 && margin <= 1000)) return { error: 'Weekly overplanting: a percentage from 0 to 1000.' };
    }
    // where the sowings go: the beds named, in that order; else the gardens named; then the gardens to use if those run out of room
    const bedIds = ids(o0.bedIds), gardenIds = ids(o0.gardenIds), then = ids(o0.then), seen = new Set(), list = [];
    const take = b => { if (b && !seen.has(b.id) && eng.spaceKind(b) === kind && suits(eng, crop, b)) { seen.add(b.id); list.push({ bed: b, then: false }); } };
    if (bedIds.length) bedIds.map(id => eng.bedOf(id)).forEach(take);
    else spaces(eng, crop, gardenIds).forEach(take);
    const first = list.length;
    // a garden whose beds were named one by one is not opened again by "then": a bed left out of it stays out
    const named = new Set(bedIds.length ? list.map(x => x.bed.gardenId) : []);
    for (const b of spaces(eng, crop, then)) if (eng.spaceKind(b) === kind && !seen.has(b.id) && !named.has(b.gardenId)) { seen.add(b.id); list.push({ bed: b, then: true }); }
    if (!list.length) return { error: bedIds.length ? 'This crop cannot go in the beds chosen.' : 'Choose a garden with ground this crop can go in.' };
    const thing = by === 'amount' && o0.thing ? String(o0.thing) : '';
    const record = { ...(kind !== 'bed' ? { kind } : {}), ...(source ? { sourceId: source.id } : {}), id: typeof o0.id === 'string' && o0.id ? o0.id : 'run-' + newId(), cropId: crop.id, ...(variety ? { varietyId: variety.id } : {}), ...(thing ? { thing } : {}), by,
      ...(by === 'amount' ? { want, margin } : {}), datesFor, from: E.d2s(from), to: E.d2s(to), reach: refill ? 'refill' : 'spacing', ...(refill ? { beds } : {}), ...(every ? { every } : {}), wholeBeds: true, gardenIds, bedIds, then };
    // the sowings the grower dropped from the proposal, by their number: left out of what is laid, never of the spacing found
    const drop = new Set((Array.isArray(o0.drop) ? o0.drop : []).map(Number).filter(n => Number.isInteger(n) && n >= 1));
    const today = parseToday(o0.today), alreadyStarted = o0.alreadyStarted === true, minSow = today && !alreadyStarted ? today : null;
    return { record, drop, crop, variety, thing, by, datesFor, from, to, every, want, margin, wanted: want == null ? null : weeklyTarget(want, margin), spaces: list, named: first, source, kind, size, reach, beds, today, alreadyStarted, minSow, notBefore: typeof o0.notBefore === 'function' ? o0.notBefore : null };
  }
  /** Normalize a calendar day (`Date` or `YYYY-MM-DD`) to local midnight, or null. */
  function parseToday(value) {
    if (!value) return null;
    if (value instanceof Date) return E.validDate(value) ? new Date(value.getFullYear(), value.getMonth(), value.getDate()) : null;
    const d = E.s2d(value);
    return E.validDate(d) ? d : null;
  }
  /** Plantings whose start date (nursery sow, or planting date when direct-sown) is before `today` and not already recorded. */
  function pastSowings(eng, plantings, today) {
    const cut = parseToday(today);
    if (!cut || !Array.isArray(plantings) || !plantings.length) return [];
    const cutIso = E.d2s(cut), out = [];
    for (const p of plantings) {
      if (!p || p.established === true) continue;
      const done = p.done || {};
      if (typeof done.sow === 'string' && done.sow) continue;
      const r = eng.evaluate(p);
      if (!r) continue;
      if (!r.sow && typeof done.field === 'string' && done.field) continue;
      const start = r.sow || r.field;
      if (E.validDate(start) && E.d2s(start) < cutIso) out.push({ p, r, sow: start });
    }
    return out;
  }
  /** The day a planting's trays were to be sown, where that is before today and it has still to go out: only a grower who has the plants can set it out. Else null. `r`: as the engine has it. */
  function seedGone(r, today) {
    const on = parseToday(today);
    return on && r && E.validDate(r.sow) && r.sow < on && r.field >= on ? r.sow : null;
  }
  /** Try the planting for a target date, dating back from a first-pick target in this bed. */
  function draftOn(probe, o, bed, target) {
    if (o.datesFor !== 'picking') return draftFor(probe, o, bed, target);
    const first = draftFor(probe, o, bed, target);
    if (!first.r) return null;
    const date = E.addDays(target, -E.dayDiff(first.r.first, first.r.field));
    return draftFor(probe, o, bed, date);
  }
  /** One sowing tried in one whole bed, on the date of the run it is numbered for: { p, r } or { why }. A date is never moved. */
  function sowIn(probe, o, bed, target) {
    const res = draftOn(probe, o, bed, target);
    if (!res) return { why: 'This crop cannot be worked out here' };
    if (o.minSow) {
      const r0 = res.r || (res.p ? probe.evaluate(res.p) : null);
      const startDay = r0 ? (r0.sow || r0.field) : null;
      if (startDay && E.validDate(startDay) && E.d2s(startDay) < E.d2s(o.minSow)) {
        return { why: `${r0.sow ? 'Nursery sow' : 'Start'} date (${day(startDay)}) is before ${day(o.minSow)}`, pastSow: true, sow: startDay };
      }
    }
    if (res.state === 'blocked' || !res.r) return res.why === 'held' ? { why: heldWhy(probe, res), ...heldBy(probe, res, o.record && o.record.id) } : { why: res.why === 'too-long' ? 'Does not fit the space' : 'This crop cannot go here' };
    if (res.p.bedLayout) return { why: 'Only some of the rows are free' };
    if (!(res.r.tw || res.r.physicalLength >= (o.size ?? res.r.cap) - EPS)) return { why: `Only part of it is free (${Math.floor(res.r.physicalLength)} ${probe.capUnit(bed)})` };
    const trouble = seasonTrouble(probe, res.p, res.r);
    if (trouble) return { why: trouble };
    const opens = o.notBefore && o.notBefore(bed);   // a day the caller holds this bed to, over the season's own
    if (opens && res.r.field < opens) return { why: `Planting starts ${day(opens)} here; this goes in ${day(res.r.field)}.` };
    if (!(res.r.harvestDays > 0) && !res.r.frostCut) return { why: 'Nothing would be ready before the season ends' };   // the frost stops none
    return { p: res.p, r: res.r };
  }
  /** The first picking of a whole bed sown on a day, read off the first bed of the run: how planting days are turned into picking days. */
  function pickOf(eng, o, day0) {
    const bed = o.spaces[0].bed, res = draftFor(eng, o, bed, day0);
    return res.r ? res.r.first : null;
  }
  /**
   * Earliest feasible whole-space planting starting on or after `today`, using real nursery lead time,
   * transplant/field dates, bed availability, season windows, and a non-empty harvest window.
   */
  function earliestFeasible(eng, oOrInput, todayArg) {
    const o = oOrInput && oOrInput.spaces ? oOrInput : runOptions(eng, { ...(oOrInput || {}), reach: 'spacing', by: 'beds', every: 1, from: (oOrInput && oOrInput.from) || `${planYear(eng)}-01-01`, to: (oOrInput && oOrInput.to) || `${planYear(eng)}-12-31` });
    if (!o || o.error || !o.spaces || !o.spaces.length) return null;
    const cut = parseToday(todayArg || o.today);
    if (!cut) return null;
    const cutIso = E.d2s(cut), year = planYear(eng);
    const limitEnd = o.to && E.validDate(o.to) && o.to > new Date(year, 11, 31) ? o.to : new Date(year, 11, 31);
    const asPlanting = { ...o, datesFor: 'planting', minSow: cut };
    let best = null;
    for (const s of o.spaces) {
      const bed = s.bed, g = eng.gardenOf(bed) || {};
      const probe = draftFor(eng, o, bed, cut);
      const pr = (probe && probe.r) || eng.evaluate({ id: 'lead-probe', bedId: bed.id, cropId: o.crop.id, ...(o.variety ? { varietyId: o.variety.id } : {}), date: cutIso });
      if (!pr) continue;
      const leadDays = pr.sow && E.validDate(pr.sow) ? Math.max(0, E.dayDiff(pr.field, pr.sow)) : 0;
      const minBySow = E.addDays(cut, leadDays);
      const startYear = minBySow.getFullYear();
      const win = eng.gWindow(g, startYear);
      const fieldWin = eng.fieldPlantingWindow(bed, startYear);
      const firstField = eng.firstFieldDate(o.crop, bed, startYear);
      const lastField = eng.lastFieldDate(o.crop, bed, startYear);
      const floors = [minBySow, win.open, fieldWin.from, firstField].filter(E.validDate);
      let date = new Date(Math.max(...floors.map(Number)));
      const limits = [limitEnd, win.close, lastField].filter(E.validDate);
      const maxDate = new Date(Math.min(...limits.map(Number)));
      if (date > maxDate) continue;
      let guard = 0;
      while (date <= maxDate && ++guard <= 200) {
        const t = sowIn(eng, asPlanting, bed, date);
        if (t.p && t.r) {
          if (t.r.harvestDays > 0) {
            const y = given(eng, o, t.p, t.r);
            const cand = {
              p: t.p, r: t.r, bed, garden: g, then: s.then,
              sow: t.r.sow || t.r.field, plant: t.r.field, nursery: !!t.r.sow,
              firstPick: t.r.first, lastPick: t.r.last,
              units: y ? y.units : 0, unit: y ? y.unit : '',
              frost: frostNote(eng, t.p, t.r) || null,
              through: eng.occupancyThrough(t.p, t.r),
            };
            if (!best || cand.firstPick < best.firstPick
              || (+cand.firstPick === +best.firstPick && !cand.then && best.then)
              || (+cand.firstPick === +best.firstPick && cand.then === best.then && cand.plant < best.plant)) {
              best = cand;
            }
          }
          break;
        }
        if (t.pastSow && E.validDate(t.sow) && E.d2s(t.sow) < cutIso) {
          date = E.addDays(date, Math.max(1, E.dayDiff(cut, t.sow)));
          continue;
        }
        const h = heldAt(eng, asPlanting, bed, date);
        if (h) {
          if (h.through === Infinity) break;
          const next = E.addDays(h.through, 1);
          date = next > date ? next : E.addDays(date, 1);
          continue;
        }
        break;
      }
    }
    return best;
  }
  /**
   * The run laid out at a spacing: each numbered date from the first to the last, into the first whole bed of the list that is
   * free then, the plan worked out again after each so that two sowings never take the same ground. What finds no bed is said,
   * with why, and (`say`) with the gardens outside the run that have a whole bed free for it that day. `ghosts` are what the
   * sowings that found no bed would have been in the run's first bed with nothing else planted: what the spacing is judged by,
   * so that room running out is said as room, and never makes the sowings closer.
   */
  function layRun(eng, o, gap, end, say, firstMiss, startFrom) {
    const origin = startFrom || o.from;
    const count = end < origin ? 0 : Math.floor(E.dayDiff(end, origin) / gap) + 1, sowings = [], unplaced = [], ghosts = [];
    let work = eng.plan, probe = eng, bare = null;
    for (let k = 0; k < count; k++) {
      const n = k + 1, target = E.addDays(origin, k * gap), reasons = new Map();
      if (say && o.drop.has(n)) continue;   // dropped by the grower: no bed is asked for it, and it is not said as wanting one
      let got = null;
      for (const s of o.spaces) {
        const t = sowIn(probe, o, s.bed, target);
        if (t.p) { got = { ...t, bed: s.bed, then: s.then }; break; }
        // kept apart by what holds the space, so that the succession's own plantings are told from another crop of the same name
        const key = `${t.why}|${t.own ? 'own' : ''}|${t.pastSow ? 'past' : ''}`;
        if (!reasons.has(key)) reasons.set(key, { why: t.why, spaces: 0, ...(t.own ? { own: true } : {}), ...(t.by ? { by: t.by } : {}), ...(t.rest ? { rest: true } : {}), ...(t.pastSow ? { pastSow: true } : {}) });
        reasons.get(key).spaces++;
      }
      if (!got) {
        if (firstMiss) return { count, sowings, unplaced: [{ n, target }], ghosts, work, missed: true };
        bare = bare || E.create({ ...eng.plan, plantings: [] }, eng.lib, PROBE);
        const ghostSpaces = [
          ...o.spaces.filter(s => !F.useOfBed(eng, s.bed).personal),
          ...o.spaces.filter(s => F.useOfBed(eng, s.bed).personal),
        ];
        for (const s of ghostSpaces) {
          const g = sowIn(bare, o, s.bed, target);
          if (g.p) {
            ghosts.push(g.p);
            break;
          }
        }
        const all = [...reasons.values()].sort((a, b) => b.spaces - a.spaces);
        const pastOnly = all.length > 0 && all.every(w => w.pastSow);
        unplaced.push({ n, target, ...(pastOnly ? { pastSow: true } : {}), why: all.slice(0, 2).map(w => ({ why: w.why, spaces: w.spaces })), held: all, ...(say ? { room: roomElse(probe, o, target) } : {}) });
        continue;
      }
      const p = { ...got.p, run: { id: o.record.id, n, gap } }, r = got.r, y = given(eng, o, p, r);
      sowings.push({ p, r, bed: got.bed, garden: eng.gardenOf(got.bed), then: got.then, n, target, sow: r.sow || r.field, plant: r.field, nursery: !!r.sow, firstPick: r.first, lastPick: r.last,
        units: y ? y.units : 0, unit: y ? y.unit : '', frost: frostNote(probe, p, r) || null, through: probe.occupancyThrough(p, r) });
      work = { ...work, plantings: [...work.plantings, p] };
      probe = E.create(work, eng.lib, PROBE);
    }
    return { count, sowings, unplaced, ghosts, work };
  }
  /** The gardens outside a run with a whole bed free for one of its sowings on its day: [{ garden, beds }]. */
  function roomElse(probe, o, target) {
    // the gardens outside the succession: one it already has ground in is not offered, so a bed left out of it is not counted as room
    const mine = new Set(o.spaces.map(s => s.bed.id)), own = new Set(o.spaces.map(s => s.bed.gardenId)), out = [];
    for (const g of gardensFor(probe, o.crop)) {
      if (own.has(g.garden.id)) continue;
      let beds = 0;
      for (const b of probe.plan.beds || []) if (b.gardenId === g.garden.id && !mine.has(b.id) && probe.spaceKind(b) === o.kind && suits(probe, o.crop, b) && sowIn(probe, o, b, target).p) beds++;
      if (beds) out.push({ garden: g.garden, beds });
    }
    return out;
  }
  /** The weeks between two picking days: wanted, what the plan already gives, and what the run gives, read off the forecast. */
  function runWeeks(eng, o, base, work, unit, a, z) {
    if (!E.validDate(a) || !E.validDate(z) || z < a) {
      return { weeks: [], days: 0 };
    }
    const workEng = work === eng.plan ? eng : E.create(work, eng.lib);
    const baseOf = y => (y === base.year ? base : F.kept(eng, { year: y, use: 'commercial' }));
    const afterOf = y => (work === eng.plan ? baseOf(y) : F.kept(workEng, { year: y, use: 'commercial' }));
    const mine = row => row.cropId === o.crop.id && row.unit === unit && (row.thing || '') === (o.thing || '');
    const qtySpan = (modelOf, from, to) => {
      let total = 0;
      for (let y = from.getFullYear(); y <= to.getFullYear(); y++) {
        const m = modelOf(y);
        const i0 = m.index(from);
        const i1 = m.index(to);
        for (const row of m.rows) {
          if (mine(row)) {
            total += F.sum(row.days, i0, i1);
          }
        }
      }
      return total;
    };
    const weeks = [];
    for (let mon = F.monday(a); mon <= z; mon = E.addDays(mon, 7)) {
      const sun = E.addDays(mon, 6);
      const from = mon < a ? a : mon;
      const to = sun > z ? z : sun;
      const days = Math.round(E.dayDiff(to, from)) + 1;
      const have = qtySpan(baseOf, from, to);
      const run = Math.max(0, qtySpan(afterOf, from, to) - have);
      const wanted = o.wanted == null ? null : o.wanted * days / 7;
      const item = { start: mon, from, to, key: E.d2s(mon), days, wanted, have, run, total: have + run, need: wanted, short: wanted != null && run < wanted * (1 - NEAR) };
      weeks.push(item);
    }
    return { weeks, days: weeks.reduce((n, w) => n + w.days, 0) };
  }
  const sumOf = (list, key) => list.reduce((n, x) => n + (x[key] || 0), 0);
  /**
   * What a run would plant, without changing the plan. input (a run's record, as lrfNext.runs keeps it):
   *   { id?, cropId, varietyId?, thing?, by: 'beds' | 'amount', want?, margin?, datesFor: 'picking' | 'planting', from, to,
   *     reach: 'spacing', every? (by beds), wholeBeds: true, gardenIds, bedIds, then }
   * by beds: one whole bed every `every` days from `from` to `to`. by amount: `want` (plus `margin` %) of the crop's unit (or of
   * the thing `thing`) each week between the first and the last picking day, from the run's own sowings; the spacing is
   * found. datesFor 'picking': `from` and `to` are picking days and each sowing is dated back from its number's day by the crop's
   * days in its bed; 'planting': they are days into the bed, and the weeks asked run from the first picking of a bed planted on
   * `from` to that of one planted on `to`.
   * Returns { run, every, sowings, unplaced, weeks, average, short, overshoot, totals, rests, where } or { error, unchecked? }:
   *   run        the record to keep, its id and its spacing in it (`every`, found or given)
   *   sowings    one a bed: { p, r, bed, garden, then, n, target, sow, plant, nursery, firstPick, lastPick, units, unit, frost },
   *              p a trial planting carrying run: { id, n, gap }; frost the engine's note where a frost date touches it, else null
   *   unplaced   [{ n, target, why: [{ why, spaces }], room: [{ garden, beds }] }]: numbered dates no bed of the run takes
   *   weeks      [{ start, key, days, wanted, have, run, total, need, short }] from the first picking day asked to the last
   *   average    a week, over those weeks: { wanted, have, run, total }; short: the weeks that come up short (by amount)
   *   overshoot  { days, lastPick, end } where the last sowing is picked past the last day asked, else null
   *   totals     { sowings, beds, feet, units, unit, frost }
   */
  function feasibilityOf(eng, o, base, unit, a, z, laid, weeks, earliest, pastCount) {
    if (!o.today) return null;
    let earliestOut = null;
    if (earliest) {
      let inWindow = 0;
      if (earliest.firstPick <= z || o.thing) {
        const ew = runWeeks(eng, o, base, { ...eng.plan, plantings: [...eng.plan.plantings, earliest.p] }, unit, a, z);
        inWindow = sumOf(ew.weeks, 'run');
      }
      earliestOut = {
        ...earliest,
        inWindow,
        inWindowShown: F.sendShown(inWindow, unit),
        reachesWindow: inWindow > EPS,
      };
    }
    const windowHave = sumOf(weeks.weeks, 'have');
    const windowAdded = sumOf(weeks.weeks, 'run');
    let firstPick = null;
    for (const s of laid.sowings) {
      if (s.r && s.r.harvestDays > 0 && E.validDate(s.firstPick) && (!firstPick || s.firstPick < firstPick)) firstPick = s.firstPick;
    }
    return {
      today: E.d2s(o.today),
      enforced: !!o.minSow,
      alreadyStarted: !!o.alreadyStarted,
      pastCount,
      earliest: earliestOut,
      windowHave,
      windowHaveShown: F.sendShown(windowHave, unit),
      windowAdded,
      windowAddedShown: F.sendShown(windowAdded, unit),
      firstPick,
    };
  }
  function planRun(eng, input) {
    const o = runOptions(eng, input);
    if (o.error) return o;
    const year = planYear(eng), base = F.build(eng, { year, use: 'commercial' });
    // the picking days asked: as given, or turned from planting days by the run's first bed
    let a = o.from, z = o.to;
    if (o.datesFor === 'planting') { a = pickOf(eng, o, o.from); z = pickOf(eng, o, o.to); if (!a || !z) return { error: 'This crop cannot be worked out where it is headed.' }; }
    // what one whole bed gives, read once off the run's first bed: by amount, a yield nobody has checked plans nothing (as a series)
    const lead = draftFor(eng, o, o.spaces[0].bed, o.from), back = lead.r && o.datesFor === 'picking' ? draftFor(eng, o, o.spaces[0].bed, E.addDays(o.from, -E.dayDiff(lead.r.first, lead.r.field))) : lead;
    const ref = back.r ? back : lead, rests = ref.r ? gauge(eng, o, ref.p, ref.r) : null;
    let unit = rests ? rests.y.unit : eng.unitOf(o.crop, o.variety);
    if (o.by === 'amount') {
      if (!rests) return { error: (!o.thing && ref.r && soldElse(eng, ref.p, ref.r)) || (o.thing ? 'That is not sold from the beds of this succession.' : 'This crop cannot be worked out where it is headed.') };
      if (rests.open) return { unchecked: true, error: openWhy(o.crop) };
      if (!rests.y.set || !(rests.y.units > 0)) return { error: `${o.crop.name} has no yield to plan an amount from. Set it on Crops.`, unchecked: true };
      unit = rests.y.unit;
    }
    if (o.reach === 'refill') return planRefill(eng, o, base, a, z, ref, rests, unit);   // the days a bed is held: the planting proposed (dated back where the dates are for picking)
    const earliest = o.today ? earliestFeasible(eng, o, o.today) : null;
    // the last numbered date: picking or planting, as the dates are
    const end = o.to;
    let laid = null, every = o.every, weeks = null, layFrom = o.from;
    if (o.by === 'beds') {
      laid = layRun(eng, o, every, end, true);
      // planting days: the weeks run through every picking day of the succession's own plantings, so that the chart adds up to what it
      // plants (the weeks from the first picking of a bed planted on the first day to that of one planted on the last left the last
      // plantings' harvest off it). Picking days keep the weeks asked. Only the chart and its average read these weeks.
      let wa = a, wz = z;
      if (o.datesFor === 'planting') for (const x of laid.sowings) { if (!(x.r.harvestDays > 0)) continue; const y = given(eng, o, x.p, x.r), keep = Math.round(((y && y.keep) || 0) * 7), last = E.addDays(x.lastPick, keep > 0 ? keep - 1 : 0); if (x.firstPick < wa) wa = x.firstPick; if (last > wz) wz = last; }   // as Back to back reads them (#150)
      weeks = runWeeks(eng, o, base, laid.work, unit, wa, wz);
    }
    else {
      const asked = runWeeks(eng, o, base, eng.plan, unit, a, z), fullNeed = sumOf(asked.weeks, 'need');
      if (!(fullNeed > EPS)) return { error: 'The first and last picking days give no week to plan for.' };
      let solveA = a;
      if (o.minSow && earliest) {
        if (o.datesFor === 'picking' && earliest.firstPick > o.from && earliest.firstPick <= end) {
          layFrom = earliest.firstPick;
          solveA = earliest.firstPick;
        } else if (o.datesFor === 'planting' && earliest.plant > o.from && earliest.plant <= end) {
          layFrom = earliest.plant;
          if (earliest.firstPick > a && earliest.firstPick <= z) solveA = earliest.firstPick;
        }
      }
      const solveAsked = +solveA !== +a ? runWeeks(eng, o, base, eng.plan, unit, solveA, z) : asked;
      const need = sumOf(solveAsked.weeks, 'need');
      {
        // the spacing a whole bed's yield gives against the amount still wanted a week, and from there the largest whole number of
        // days apart that gives it on average over the weeks asked, as the run would be with room for every sowing (what finds no bed
        // is then said, and never makes the sowings closer). Wider is tried while it gives enough, closer until it does, halving and
        // then halving the difference.
        const perWeek = need * 7 / Math.max(1, solveAsked.days), steady = clamp(Math.floor(rests.y.units * 7 / perWeek + EPS), 1, 366), tried = new Map();
        const span = E.dayDiff(end, layFrom);
        const most = Math.max(1, Math.ceil((span + 1) / LIMIT));
        const fits = gap => Math.floor(span / gap) + 1 <= LIMIT;
        const at = gap => {
          if (!tried.has(gap)) { const l = layRun(eng, o, gap, end, false, false, layFrom), w = runWeeks(eng, o, base, { ...l.work, plantings: [...l.work.plantings, ...l.ghosts] }, unit, solveA, z), run = sumOf(w.weeks, 'run'); tried.set(gap, { gap, run, enough: run >= need - EPS }); }
          return tried.get(gap);
        };
        let good = null, bad = null;   // the widest that gives enough, and the closest that does not
        let gap = Math.max(steady, most);
        if (at(gap).enough) { good = gap; for (let up = gap * 2; ; up *= 2) { const g = Math.min(366, up); if (at(g).enough) { good = g; if (g === 366) break; } else { bad = g; break; } } }
        else { bad = gap; for (let down = Math.floor(gap / 2); ; down = Math.floor(down / 2)) { const g = Math.max(most, down); if (g >= bad) break; if (at(g).enough) { good = g; break; } bad = g; if (g === most) break; } }
        if (good != null && bad != null) while (bad - good > 1) { const mid = Math.floor((good + bad) / 2); if (at(mid).enough) good = mid; else bad = mid; }
        // nothing gives enough even as close as the limit of sowings allows: the closest, unless no sowing of it gives anything (out of season), then the steady one
        every = good != null ? good : at(most).run > EPS ? most : clamp(steady, most, 366);
        if (!fits(every)) return { error: `That takes more than ${LIMIT} plantings. Plan fewer weeks at a time, or a smaller amount.` };
        const pick = { l: layRun(eng, o, every, end, true, false, layFrom) };
        pick.w = runWeeks(eng, o, base, pick.l.work, unit, a, z);
        laid = pick.l; weeks = pick.w;
      }
    }
    const list = laid.sowings, last = list[list.length - 1], perDay = key => (weeks.days ? sumOf(weeks.weeks, key) * 7 / weeks.days : 0);
    const asksPicking = o.datesFor === 'picking' || o.by === 'amount';
    const overshoot = asksPicking && last && last.lastPick > z ? { days: E.dayDiff(last.lastPick, z), lastPick: last.lastPick, end: z } : null;
    const where = [];
    for (const s of o.spaces) {
      const g = eng.gardenOf(s.bed);
      let row = where.find(x => x.garden.id === g.id);
      if (!row) where.push(row = { garden: g, spaces: 0, used: 0, then: s.then });
      row.spaces++;
      if (list.some(x => x.bed.id === s.bed.id)) row.used++;
    }
    const run = { ...o.record, ...(list.length && +layFrom !== +o.from ? { from: E.d2s(layFrom) } : {}), ...(every ? { every } : {}) };
    if (!every) delete run.every;
    // one lane a space the succession uses, in the list's order, its plantings in date order (the page draws one row a bed)
    const lanes = o.spaces.filter(s => list.some(x => x.bed.id === s.bed.id)).map(s => ({ bed: s.bed, then: s.then, sowings: list.filter(x => x.bed.id === s.bed.id), stop: null }));
    const pastCount = laid.unplaced.filter(u => u.pastSow).length;
    const feasibility = feasibilityOf(eng, o, base, unit, a, z, laid, weeks, earliest, pastCount);
    return { run, every, sowings: list, unplaced: laid.unplaced, count: laid.count, picking: { from: a, to: z }, lanes, hold: holdOf(eng, ref),
      weeks: weeks.weeks, average: { wanted: o.wanted, have: perDay('have'), run: perDay('run'), total: perDay('total') }, short: weeks.weeks.filter(w => w.short), overshoot,
      totals: { sowings: list.length, beds: new Set(list.map(x => x.bed.id)).size, feet: list.reduce((n, x) => n + (eng.isSoilBed(x.bed) ? x.r.physicalLength : 0), 0), units: sumOf(list, 'units'), unit, frost: list.filter(x => x.frost).length },
      rests: rests ? { units: rests.y.units, unit: rests.y.unit, by: rests.y.by, open: rests.open, bed: rests.bed, days: rests.there } : null, where, ...(feasibility ? { feasibility } : {}) };
  }

  // ── back to back (#148) ──
  // A set of beds, each planted again the day it clears. The first plantings go on the spacing (from `from`, every so many days,
  // dated as the run's dates say), each into the first bed of the list that has none of this run yet and takes a whole planting
  // that day, until the beds asked have one; a date no such bed takes is passed over. Then bed by bed, earliest first: the day
  // after a planting of the run stops holding its bed (turnover included) that bed is planted again, a planting day, never dated
  // back. Where something else in the plan holds it then, it waits until that clears, and says so; it stops, and says why, where
  // the season refuses it, where what holds it does not clear in time, or past the last date. Nothing in the plan moves.
  const lowerName = (eng, p) => { const c = p && eng.crop(p.cropId); return c ? c.name.toLowerCase() : 'another crop'; };
  /** What else holds a whole bed planted on a day: the first of it, by the day it takes the bed; null when nothing does. */
  function heldAt(probe, o, bed, date) {
    const res = draftFor(probe, o, bed, date), r = res.r || (res.p ? probe.evaluate(res.p) : null);
    if (!r) return null;
    const list = probe.holders(bed, probe.occupancyFrom(res.p, r), probe.occupancyThrough(res.p, r), res.p.id).sort((x, y) => x.from - y.from);
    return list[0] || null;
  }
  /** How long one whole bed is held by one planting of the run: from its day into the bed through its turnover, and the parts. */
  function holdOf(eng, lead) {
    if (!lead || !lead.r) return null;
    const r = lead.r, through = eng.occupancyThrough(lead.p, r);
    if (through === Infinity) return null;
    const first = r.harvestDays > 0 ? r.first : E.addDays(r.last, 1), last = r.harvestDays > 0 ? r.last : E.addDays(first, -1);
    return { days: E.dayDiff(through, r.field) + 1, grow: E.dayDiff(first, r.field), pick: Math.max(0, E.dayDiff(last, first) + 1), turn: Math.max(0, E.dayDiff(through, last)) };
  }
  function layRefill(eng, o, gap, end) {
    const index = new Map(o.spaces.map((s, i) => [s.bed.id, i])), placed = [], lanes = new Map(), stops = [], asPlanting = { ...o, datesFor: 'planting' };
    let work = eng.plan, probe = eng;
    const put = (t, s, target, cycle, waited) => {
      const p = t.p, r = t.r, through = probe.occupancyThrough(p, r);
      placed.push({ p, r, bed: s.bed, then: s.then, target, cycle, waited, through });
      work = { ...work, plantings: work.plantings.concat([p]) };
      probe = E.create(work, eng.lib, PROBE);
      if (placed.length > LIMIT) return false;
      return through === Infinity ? null : E.addDays(through, 1);
    };
    // the days from planting out to a first picking of the planting a bed has now: what its next would need, near enough to say why it ends
    const queue = [], growOf = r => r.harvestDays > 0 ? E.dayDiff(r.first, r.field) : null;
    // a. the first plantings, on the spacing; a date no bed takes is counted as passed over, to tell want of room from want of dates
    let passed = 0, pastSkipped = 0, lastTook = false;
    for (let k = 0; lanes.size < o.beds; k++) {
      const target = E.addDays(o.from, k * gap);
      if (target > end) break;
      lastTook = false;
      let sawNonPast = false, triedAny = false;
      for (const s of o.spaces) {
        if (lanes.has(s.bed.id)) continue;
        triedAny = true;
        const t = sowIn(probe, o, s.bed, target);
        if (!t.p) { if (!t.pastSow) sawNonPast = true; continue; }
        lanes.set(s.bed.id, s);
        const next = put(t, s, target, 1, null);
        if (next === false) return { error: true };
        if (next) queue.push({ s, next, cycle: 2, grow: growOf(t.r) });
        lastTook = true;
        break;
      }
      if (!lastTook && triedAny && !sawNonPast) pastSkipped++;
      if (!lastTook) passed++;
    }
    const started = lanes.size, dates = Math.floor(E.dayDiff(end, o.from) / gap) + 1;
    // b. then each bed again the day after it clears, earliest first (ties in the list's order), the plan worked again after each
    let guard = 0;
    while (queue.length) {
      queue.sort((x, y) => x.next - y.next || index.get(x.s.bed.id) - index.get(y.s.bed.id));
      const q = queue.shift(), bed = q.s.bed;
      let date = q.next, waited = null, stop = null;
      while (!stop) {
        if (++guard > 2000) { stop = { why: 'No room for these dates' }; break; }
        if (date > end) { stop = waited ? { why: waited.stops } : { why: `Its next planting, ${day(date)}, is after the last date`, end: true }; break; }
        const t = sowIn(probe, asPlanting, bed, date);
        if (t.p) {
          if (o.datesFor === 'picking' && t.r.first > end) { stop = waited ? { why: waited.stops } : { why: `Its next planting would be first picked ${day(t.r.first)}, after the last day asked`, end: true }; break; }
          // a replanting the frost leaves nothing to pick ends the bed's chain (a first planting is placed and marked, as the frost stops none)
          if (!(t.r.harvestDays > 0)) { stop = { why: `Stops: frost ${day(t.r.frostCut ? t.r.frostCut.day : t.r.last)}, before a first picking` }; break; }
          const next = put(t, q.s, q.next, q.cycle, waited && { days: E.dayDiff(date, q.next), why: waited.why, what: waited.what });
          if (next === false) return { error: true };
          if (next) queue.push({ s: q.s, next, cycle: q.cycle + 1, grow: growOf(t.r) });
          break;
        }
        // something else in the plan holds the bed then: the first day it is clear, unless that never comes
        const h = heldAt(probe, asPlanting, bed, date);
        // nothing holds the bed: the season refuses the day. With dates for picking, a planting that late would also be first picked
        // after the last day asked, which is where every bed's chain ends: that is the reason, and not the season's (the walk on #157:
        // "Outdoor planting ends…" was said of a planting no window would have taken, in some beds and not in others)
        if (!h) { const pick = q.grow == null ? null : E.addDays(date, q.grow); stop = o.datesFor === 'picking' && pick && pick > end ? { why: `Its next planting would be first picked ${day(pick)}, after the last day asked`, end: true } : { why: t.why }; break; }
        const what = h.rest ? 'a rest' : lowerName(probe, h.p), says = `Stops for ${what}, ${day(h.from)}`;
        if (!waited) waited = { why: h.rest ? 'Resting then' : `Held by ${what}`, what, stops: says };
        if (h.through === Infinity) { stop = { why: says }; break; }
        waited.stops = says;
        date = E.addDays(h.through, 1);
      }
      if (stop) stops.push({ bed, ...stop });
    }
    for (const s of o.spaces) if (lanes.has(s.bed.id) && !stops.some(x => x.bed.id === s.bed.id)) stops.push({ bed: s.bed, why: 'Its planting holds the bed with no end', end: true });
    // numbered in order of planting day, ties in the list's order
    placed.sort((x, y) => x.r.field - y.r.field || index.get(x.bed.id) - index.get(y.bed.id));
    const sowings = placed.map((x, i) => {
      const n = i + 1, p = { ...x.p, run: { id: o.record.id, n, gap } }, y = given(eng, o, p, x.r);
      return { p, r: x.r, bed: x.bed, garden: eng.gardenOf(x.bed), then: x.then, n, target: x.target, sow: x.r.sow || x.r.field, plant: x.r.field, nursery: !!x.r.sow, firstPick: x.r.first, lastPick: x.r.last,
        units: y ? y.units : 0, unit: y ? y.unit : '', frost: frostNote(probe, p, x.r) || null, cycle: x.cycle, through: x.through, ...(x.waited ? { waited: x.waited } : {}) };
    });
    stops.sort((x, y) => index.get(x.bed.id) - index.get(y.bed.id));
    const order = [...lanes.values()].sort((x, y) => index.get(x.bed.id) - index.get(y.bed.id));
    return { sowings, started, dates, passed, pastSkipped, lastTook, next: E.addDays(o.from, dates * gap), stops, lanes: order.map(s => ({ bed: s.bed, then: s.then, sowings: sowings.filter(x => x.bed.id === s.bed.id).sort((x, y) => x.cycle - y.cycle), stop: stops.find(x => x.bed.id === s.bed.id) || null })),
      work: { ...eng.plan, plantings: [...eng.plan.plantings, ...sowings.map(x => x.p)] }, probe };
  }
  /** Could the next first planting give a harvest in a bed the run has not started? Room is reported separately. */
  function nextFirstHarvest(eng, o, laid) {
    const started = new Set(laid.lanes.map(lane => lane.bed.id));
    let frost = false;
    for (const { bed } of o.spaces) {
      if (started.has(bed.id)) continue;
      const trial = draftOn(eng, o, bed, laid.next);
      if (!trial || !trial.r || seasonTrouble(eng, trial.p, trial.r)) continue;
      if (trial.r.harvestDays > 0) return 'harvest';
      if (trial.r.frostCut) frost = true;
    }
    return frost ? 'frost' : 'none';
  }
  /** planRun for a run laid back to back (reach 'refill'). */
  function planRefill(eng, o, base, a, z, lead, rests, unit) {
    const hold = holdOf(eng, lead);
    if (!lead.r) return { error: 'This crop cannot be worked out where it is headed.' };
    if (!hold) return { error: `${o.crop.name} holds its bed with no end, so a bed cannot be planted again after it.` };
    const spread = Math.max(1, Math.ceil(hold.days / o.beds)), every = o.every || spread;
    const laid = layRefill(eng, o, every, o.to);
    if (laid.error) return { error: `That is more than ${LIMIT} plantings. Plan up to ${LIMIT} at a time: shorten the dates or use fewer beds.` };
    // dates for planting: the weeks run on through the last picking of the run's own plantings (dates for picking keep the weeks asked,
    // and what is picked after them is the overshoot)
    if (o.datesFor === 'planting') for (const x of laid.sowings) { const y = given(eng, o, x.p, x.r), keep = Math.round(((y && y.keep) || 0) * 7), end = E.addDays(x.lastPick, keep > 0 ? keep - 1 : 0); if (end > z) z = end; }
    const list = laid.sowings, weeks = runWeeks(eng, o, base, laid.work, unit, a, z), perDay = key => (weeks.days ? sumOf(weeks.weeks, key) * 7 / weeks.days : 0);
    const latest = list.reduce((m, x) => !m || x.lastPick > m.lastPick ? x : m, null);
    const overshoot = o.datesFor === 'picking' && latest && latest.lastPick > z ? { days: E.dayDiff(latest.lastPick, z), lastPick: latest.lastPick, end: z } : null;
    const where = [];
    for (const s of o.spaces) {
      const g = eng.gardenOf(s.bed);
      let row = where.find(x => x.garden.id === g.id);
      if (!row) where.push(row = { garden: g, spaces: 0, used: 0, then: s.then });
      row.spaces++;
      if (list.some(x => x.bed.id === s.bed.id)) row.used++;
    }
    // fewer beds started than asked: said once. For want of room (dates passed over, no bed of the run free), with the gardens outside
    // the run that have a bed free for it on the first date; for want of dates (the last first-planting date of the window took a bed
    // and the window holds no more), with the date the next would have had
    const short = laid.started < o.beds, started = { beds: laid.started, asked: o.beds, dates: laid.dates, passed: laid.passed, ranOut: short && laid.lastTook, next: laid.next };
    if (started.ranOut) started.nextHarvest = nextFirstHarvest(eng, o, laid);
    const roomPassed = Math.max(0, laid.passed - laid.pastSkipped);
    const unplaced = short ? [{ started: laid.started, asked: o.beds, to: o.to, on: o.from, passed: roomPassed, pastSkipped: laid.pastSkipped, ranOut: started.ranOut, next: laid.next, every, room: laid.passed ? roomElse(laid.probe, o, o.from) : [] }] : [];
    const earliest = o.today ? earliestFeasible(eng, o, o.today) : null;
    const feasibility = feasibilityOf(eng, o, base, unit, a, z, laid, weeks, earliest, laid.pastSkipped);
    return { run: { ...o.record, placedSlots: list.length }, every, even: !o.every, spread, hold, started, stops: laid.stops, lanes: laid.lanes,
      sowings: list, unplaced, count: list.length, picking: { from: a, to: z },
      weeks: weeks.weeks, average: { wanted: o.wanted, have: perDay('have'), run: perDay('run'), total: perDay('total') }, short: weeks.weeks.filter(x => x.short), overshoot,
      totals: { sowings: list.length, beds: new Set(list.map(x => x.bed.id)).size, feet: list.reduce((n, x) => n + (eng.isSoilBed(x.bed) ? x.r.physicalLength : 0), 0), units: sumOf(list, 'units'), unit, frost: list.filter(x => x.frost).length },
      rests: rests ? { units: rests.y.units, unit: rests.y.unit, by: rests.y.by, open: rests.open, bed: rests.bed, days: rests.there } : null, where, ...(feasibility ? { feasibility } : {}) };
  }
  /**
   * The closest spacing, from the one asked (`every`) up to 366 days, at which every numbered date of a succession planned by days
   * apart finds a whole space: the solver lays it out at each spacing in turn, wider and wider, and stops at the first where none is
   * left without one. Null where none does, or where the input is not by days apart. What the grower left out is not carried over.
   */
  function spaceOut(eng, input) {
    const o = runOptions(eng, { ...input, drop: [] });
    if (o.error || o.by !== 'beds' || o.reach !== 'spacing') return null;
    for (let gap = o.every; gap <= 366; gap++) if (!layRun(eng, o, gap, o.to, false, true).missed) return gap === o.every ? null : gap;
    return null;
  }
  /** How many spaces of a run's own gardens a whole planting of it could go into on its first date (Back to back starts from this many beds). */
  function freeOn(eng, input) {
    const o = runOptions(eng, { ...input, reach: 'spacing', by: 'beds', every: 1, to: input && input.from, then: [] });
    return o.error ? 0 : o.spaces.filter(s => sowIn(eng, o, s.bed, o.from).p).length;
  }

  // ───────────────────────────── plantings with no bed yet ─────────────────────────────
  // They are kept in a list of their own beside the plan (lrfNext.waiting), never among its plantings: whatever walks the
  // plan's plantings (seeds required, sowing lists, bench load, the forecast, the map) cannot count one by accident.
  const isWaiting = w => !!w && typeof w === 'object' && !Array.isArray(w) && typeof w.id === 'string' && !!w.id && typeof w.cropId === 'string' && E.validDate(E.s2d(w.date)) && !w.bedId;
  /** The plantings waiting to be placed, in the order they were added. */
  function waiting(plan) {
    const list = plan && plan.lrfNext && plan.lrfNext.waiting;
    return Array.isArray(list) ? list.filter(isWaiting) : [];
  }
  /** The planting a waiting record becomes once it has a bed: itself, less the note of why it waits and the length it asks for. */
  function bare(w) {
    const p = { ...w };
    for (const key of ['wait', ...SPACE_FIELDS]) delete p[key];
    return p;
  }
  /** Put a change onto a record the way an edit does: an empty value takes the field away. */
  const changed = (record, change) => { const after = { ...record }; for (const [key, value] of Object.entries(change)) { if (value === undefined || value === null || value === '') delete after[key]; else after[key] = value; } return after; };
  const wholeWidth = f => !f || !f.rows || (f.x0 <= EPS && f.x1 >= 1 - EPS);
  /**
   * Where a waiting planting would land in a space, on its own date (the date is never moved here).
   * target: { bedId, along?, across? }. Returns what Rails.propose returns, with these differences:
   *   - a planting that asks for so many feet takes that many, where the free ground is longer;
   *   - state 'split': the ground is held then, by one crop the bed could be shared with (see splits());
   *   - `holder` is that crop, when there is exactly one.
   * options.quick leaves the ways to share unworked (for a pass over every space while something is dragged).
   */
  function landing(eng, w, target, options = {}) {
    const bed = eng.bedOf(target.bedId), date = E.s2d(w.date), source = bare(w);
    if (!bed || !isWaiting(w)) return { state: 'blocked', why: 'space' };
    const run = w.run && runs(eng.plan).find(x => x.id === w.run.id), originalBed = eng.bedOf(w.wait?.from);
    const kind = run?.kind || (originalBed && eng.spaceKind(originalBed) === eng.spaceKind(bed) && eng.spaceKind(bed));
    if (kind && kind !== 'bed') {
      if (eng.spaceKind(bed) !== kind || !suits(eng, eng.crop(w.cropId), bed)) return { state: 'blocked', why: 'space' };
      // A kept sowing owns this many containers or trays, including when its original space was full.
      const key = kind === 'bench' ? 'trays' : 'ft', size = +w[key];
      if (kind !== 'tower' && size > eng.capOf(bed)) return { state: 'blocked', why: 'too-long' };
      if (Rails.portsMissing(eng, { ...source, bedId: w.wait?.from }, bed)) delete source.ports;   // it left a tower of another size
      source.bedId = bed.id;
      if (kind === 'tower' && run?.kind) source.towerUsedSites = eng.capOf(bed);
      else if (size > 0) source[key] = size;
      return Rails.propose(eng, { plantingId: w.id }, { bedId: bed.id, date }, { source, noShrink: true });
    }
    let res = Rails.propose(eng, { plantingId: w.id }, { bedId: bed.id, date, along: target.along, across: target.across }, { source });
    const soil = eng.isSoilBed(bed), own = soil && +w.ft > 0 ? +w.ft : null;
    if (own && res.state !== 'blocked' && res.r && !res.p.bedLayout) {
      const rect = res.rect, free = rect ? rect.a1 - rect.a0 : res.r.physicalLength;
      if (free > own + EPS) {
        const a0 = round(clamp(target.along != null ? Math.round(target.along - own / 2) : rect.a0, rect.a0, rect.a1 - own)), p = { ...res.p, ft: round(own) };
        if (a0 > EPS) p.startFt = a0; else delete p.startFt;
        const fit = eng.fit(p);
        if (fit.ok) res = { ...res, state: 'ok', p, r: fit.r, rect: fit.rect, from: fit.from, through: fit.through, shrunk: false };
      } else if (free < own - EPS) res = { ...res, state: 'partial', shrunk: true, wants: own };
      else res = { ...res, state: 'ok' };
    }
    if (!soil || (res.state !== 'partial' && !(res.state === 'blocked' && res.why === 'held'))) return res;
    // ground that is held, or only partly free: is there one crop it could be shared with?
    const r0 = res.r, from = res.from || (r0 && eng.occupancyFrom(res.p, r0)), through = res.through || (r0 && eng.occupancyThrough(res.p, r0));
    if (!r0 || !from) return res;
    const others = eng.holders(bed, from, through, null);
    const holder = others.length === 1 && !others[0].rest && !eng.standKey(others[0].p) && !others[0].p.liveTray ? others[0] : null;
    if (!holder) return res;
    res = { ...res, holder };
    if (options.quick) {
      // without trying them: is there anything to give up? Two feet of full width at least, or two rows
      const f = holder.rect, rows = f && f.rows ? f.rows.count : holder.r.rows, room = f && ((wholeWidth(f) && Math.min(f.a1, eng.capOf(bed)) - f.a0 >= 2 * Rails.MIN_FT - EPS) || (rows >= 2 && (f.rows ? f.rows.total : rows) <= 12));
      return res.state === 'blocked' && room ? { ...res, state: 'split' } : res;
    }
    const ways = splits(eng, w, { ...target, bedId: bed.id }, holder);
    if (ways.length) res = { ...res, ways, state: res.state === 'blocked' ? 'split' : res.state };
    return res;
  }
  /**
   * Ways a waiting planting could share a soil bed with the one crop that holds it then. Each: { id: 'length' | 'rows', holder, min, max, def, unit,
   * make(n) → { ops, p, r, keeps } | null }. `length`: the crop there gives up its last n feet. `rows`: it gives up n of its rows.
   * Nothing here changes the plan; make() tries the split on a copy and returns the edits for the app to make as one step.
   */
  function splits(eng, w, target, holder) {
    const bed = eng.bedOf(target.bedId), out = [], date = E.s2d(w.date), source = bare(w), f = holder.rect, L = eng.capOf(bed);
    if (!bed || !eng.isSoilBed(bed) || !f) return out;
    const trial = after => E.create({ ...eng.plan, plantings: eng.plan.plantings.map(q => q.id === holder.p.id ? after : q) }, eng.lib, PROBE);
    const end = Math.min(f.a1, L), len = end - f.a0;
    // by length: only a crop that holds the full width gives up feet (one that holds some rows gives up rows)
    if (wholeWidth(f) && len >= 2 * Rails.MIN_FT - EPS) {
      const max = Math.floor(len - Rails.MIN_FT + EPS), def = clamp(+w.ft > 0 ? Math.round(+w.ft) : Math.round(len / 2), 1, max);
      const make = n => {
        n = Math.round(+n);
        if (!(n >= 1 && n <= max)) return null;
        const st = Rails.stretch(eng, holder.p, 'end', end - n);
        if (!st || st.same || Math.abs(end - st.a1 - n) > 0.51 || end - st.a1 < Rails.MIN_FT - EPS) return null;
        const gave = round(end - st.a1);
        const after = changed(holder.p, st.change), probe = trial(after);
        let got = Rails.propose(probe, { plantingId: w.id }, { bedId: bed.id, date, along: st.a1 + n / 2 }, { source });
        if (got.state === 'blocked' || !got.r || got.p.bedLayout || !got.rect || got.rect.a0 < st.a1 - EPS) return null;
        // exactly the feet given up, where more happens to be free beyond them
        if (got.rect.a1 - got.rect.a0 > gave + EPS || got.rect.a0 > st.a1 + EPS) {
          const p = { ...got.p, ft: gave, startFt: round(st.a1) }, fit = probe.fit(p);
          if (!fit.ok) return null;
          got = { ...got, p, r: fit.r, rect: fit.rect };
        }
        return { ops: [{ before: holder.p, after }, { before: null, after: got.p }], p: got.p, r: got.r, keeps: round(st.a1 - st.a0), takes: round(got.r.physicalLength) };
      };
      if (max >= 1 && make(def)) out.push({ id: 'length', holder, min: 1, max, def, unit: 'ft', make });
    }
    // by rows: the crop there keeps its first rows and gives up the rest
    const total = f.rows ? f.rows.total : holder.r.rows, start = f.rows ? f.rows.start : 0, count = f.rows ? f.rows.count : total;
    if (Number.isInteger(total) && total >= 2 && total <= 12 && count >= 2) {
      const max = count - 1, def = Math.floor(count / 2);
      const make = n => {
        n = Math.round(+n);
        if (!(n >= 1 && n <= max)) return null;
        const change = Rails.rowsChange(eng, holder.p, start, count - n, total);
        if (!change) return null;
        const after = changed(holder.p, change), probe = trial(after), mid = (f.a0 + end) / 2;
        const got = Rails.propose(probe, { plantingId: w.id }, { bedId: bed.id, date, along: mid, across: (start + count - n / 2) / total }, { source });
        if (got.state === 'blocked' || !got.r || !got.rect || !got.rect.rows || got.rect.rows.count !== n) return null;
        return { ops: [{ before: holder.p, after }, { before: null, after: got.p }], p: got.p, r: got.r, keeps: count - n, takes: n, total };
      };
      if (make(def)) out.push({ id: 'rows', holder, min: 1, max, def, unit: 'rows', total, make });
    }
    return out;
  }
  /**
   * The spaces a waiting planting could go into whole, on its own date and in season: those of the gardens or beds it was
   * headed for first, then the rest of the farm. Each: { bed, garden, p, r, wanted }.
   */
  function homes(eng, w) {
    const crop = eng.crop(w.cropId), out = [];
    if (!crop || !isWaiting(w)) return out;
    const wait = w.wait || {}, beds = new Set(wait.beds || []), gardens = new Map((wait.gardens || []).map((id, i) => [id, i]));
    const rank = b => beds.has(b.id) ? -1 : gardens.has(b.gardenId) ? gardens.get(b.gardenId) : 1e6;
    for (const bed of eng.plan.beds || []) {
      if (!suits(eng, crop, bed)) continue;
      const res = landing(eng, w, { bedId: bed.id }, { quick: true });
      if (res.state !== 'ok' || !res.r || seasonTrouble(eng, res.p, res.r) || !(res.r.harvestDays > 0 || res.r.frostCut)) continue;
      out.push({ bed, garden: eng.gardenOf(bed), p: res.p, r: res.r, wanted: rank(bed) < 1e6, frost: frostNote(eng, res.p, res.r) });
    }
    const order = new Map((eng.plan.gardens || []).map((g, i) => [g.id, g.order ?? i]));
    return out.sort((a, b) => rank(a.bed) - rank(b.bed) || (order.get(a.bed.gardenId) ?? 0) - (order.get(b.bed.gardenId) ?? 0) || natural(a.bed.bed, b.bed.bed));
  }
  /** A waiting planting worked out in a space like the ones it is headed for, to show its days before it has a bed. Null when it cannot be. */
  function about(eng, w) {
    const crop = eng.crop(w.cropId);
    if (!crop || !isWaiting(w)) return null;
    const wait = w.wait || {}, named = (wait.beds || []).map(id => eng.bedOf(id)).filter(b => b && suits(eng, crop, b))[0];
    const origin = wait.from && eng.bedOf(wait.from);
    const bed = origin || named || spaces(eng, crop, wait.gardens || [])[0] || refSpace(eng, crop, null);
    if (!bed) return null;
    const p = { ...bare(w), bedId: bed.id, ...(origin && w.ft ? { ft: w.ft } : {}), ...(origin && w.trays ? { trays: w.trays } : {}) }, r = eng.evaluate(p);
    return r ? { p, r, bed, from: eng.occupancyFrom(p, r), through: eng.occupancyThrough(p, r) } : null;
  }
  /**
   * "Where on the farm could this crop go, and when?" Every opening its whole cycle fits, soonest first, and the beds with nothing
   * planned all year, by garden. options: { varietyId?, from? }.
   */
  function room(eng, cropId, options = {}) {
    const crop = eng.crop(cropId), out = { crop, openings: [], empty: [] };
    if (!crop) return out;
    const emptyBy = new Map();
    for (const o of openings(eng, { from: options.from, empty: true })) {
      if (!suits(eng, crop, o.bed)) continue;
      const t = tryCrop(eng, o, crop, { varietyId: options.varietyId });
      if (!t.ok) continue;
      if (!o.planted) { const g = emptyBy.get(o.garden.id) || emptyBy.set(o.garden.id, { garden: o.garden, beds: [], from: t.earliest, to: t.latest }).get(o.garden.id); g.beds.push(o.bed); if (t.earliest < g.from) g.from = t.earliest; if (t.latest > g.to) g.to = t.latest; }
      else out.openings.push({ opening: o, earliest: t.earliest, latest: t.latest, first: t.r.first, spare: t.spare, frost: t.frost || null });
    }
    out.empty = [...emptyBy.values()];
    return out;
  }

  // ───────────────────────────── openings ─────────────────────────────
  const crosses = (f, g) => f.a0 < g.a1 - EPS && g.a0 < f.a1 - EPS && f.x0 < g.x1 - EPS && g.x0 < f.x1 - EPS;
  /**
   * The first day this plan puts anything into unheated ground, field or tunnel. Days to harvest are the same in every
   * month here, so without a floor the planner would offer radishes for a cold tunnel on New Year's Day. The plan's own
   * first planting is the grower's word on when that ground wakes up; a heated house is offered from January.
   */
  function unheatedStart(eng) {
    const year = planYear(eng);
    let first = null;
    for (const p of eng.plan.plantings || []) {
      const r = eng.calc(p);
      if (!r || !eng.isSoilBed(r.b) || (r.g || {}).type === 'greenhouse' || eng.isStandingCrop(p, r) || r.field.getFullYear() !== year) continue;
      if (!first || r.field < first) first = r.field;
    }
    return first;
  }
  const fullWidth = r => r.x0 <= EPS && r.x1 >= 1 - EPS;
  /**
   * Stretches of soil beds that stand empty. options: { from, to, minDays = 21, minFt = 8, gardenIds?, bedId?, empty = false (beds with nothing planned at all),
   * unheatedFrom? (the first day unheated ground is offered: by default the plan's own first planting in it; null for no floor) }.
   * Each opening is a piece of ground the full width of its bed, free from one day to another, with the crop it follows and the crop it comes before.
   */
  function openings(eng, options = {}) {
    const year = planYear(eng), lo = E.validDate(E.s2d(options.from)) ? E.s2d(options.from) : new Date(year, 0, 1), hi = E.validDate(E.s2d(options.to)) ? E.s2d(options.to) : new Date(year, 11, 31);
    const minDays = options.minDays > 0 ? Math.round(options.minDays) : 21, minFt = options.minFt > 0 ? +options.minFt : 8, out = [];
    const gardens = options.gardenIds && options.gardenIds.length ? new Set(options.gardenIds) : null;
    const cold = options.unheatedFrom === undefined ? unheatedStart(eng) : E.validDate(E.s2d(options.unheatedFrom)) ? E.s2d(options.unheatedFrom) : null;
    for (const bed of eng.plan.beds || []) {
      if (!eng.isSoilBed(bed) || bed.active === false || (options.bedId && bed.id !== options.bedId) || (gardens && !gardens.has(bed.gardenId))) continue;
      const g = eng.gardenOf(bed);
      if (!g || g.active === false) continue;
      const L = eng.capOf(bed), planted = eng.plantingsIn(bed.id).some(p => eng.calc(p));
      if (!(L > 0) || (!planted && !options.empty)) continue;
      // open ground is no use before the farm's first field date, or a house before it opens
      const win = eng.gWindow(g, year);
      const field = eng.fieldPlantingWindow(bed, year);
      const unheatedFloor = g.type === 'greenhouse' || (options.unheatedFrom === undefined && win.open) ? null : cold;
      const opens = [lo, win.open, field.from, unheatedFloor].filter(E.validDate);
      const from = new Date(Math.max(...opens));
      const to = win.close && win.close < hi ? win.close : hi;
      if (to < from) continue;
      const minLen = Math.min(minFt, L);
      const dayAfterTo = E.addDays(to, 1);
      // everything that holds any of this bed at any time in the year, with the days it holds it (turnover included) and where
      const held = eng.holders(bed, new Date(year - 1, 0, 1), new Date(year + 1, 11, 31), null).filter(x => x.rect);
      const byDay = new Map();
      for (const x of held) {
        if (x.from > from && x.from <= to) {
          const k = +x.from;
          if (!byDay.has(k)) byDay.set(k, []);
          byDay.get(k).push(x);
        }
      }
      const upcoming = [...byDay.entries()].sort((a, b) => a[0] - b[0]);
      const subtract = (span, blockers) => {
        let pieces = [span];
        for (const b of blockers.slice().sort((p, q) => p.rect.a0 - q.rect.a0)) {
          const next = [];
          for (const q of pieces) {
            if (b.rect.a0 >= q.a1 - EPS || b.rect.a1 <= q.a0 + EPS) {
              next.push(q);
              continue;
            }
            if (b.rect.a0 - q.a0 >= minLen - EPS) next.push({ a0: round(q.a0), a1: round(b.rect.a0), x0: 0, x1: 1 });
            if (q.a1 - b.rect.a1 >= minLen - EPS) next.push({ a0: round(b.rect.a1), a1: round(q.a1), x0: 0, x1: 1 });
          }
          pieces = next;
        }
        return pieces;
      };
      const starts = new Set([+from]);
      for (const x of held) if (x.through !== Infinity) { const next = E.addDays(x.through, 1); if (next > from && next <= to) starts.add(+next); }
      for (const t of [...starts].sort((a, b) => a - b)) {
        const a = new Date(t);
        const active = held.filter(x => x.from <= a && (x.through === Infinity || x.through >= a));
        const justEnded = held.filter(x => x.through !== Infinity && +E.addDays(x.through, 1) === t);
        const emit = (rect, end, later) => {
          const a0 = round(rect.a0);
          const a1 = round(rect.a1);
          const length = round(a1 - a0);
          if (length < minLen - EPS) return;
          if (t !== +from && !justEnded.some(x => crosses(rect, x.rect))) return;                   // it was already open yesterday: listed from the day it opened
          const clipped = end > to ? to : end;
          const days = E.dayDiff(clipped, a) + 1;
          if (days < minDays) return;
          const before = held.filter(x => x.through !== Infinity && x.through < a && crosses(rect, x.rect) && !x.rest).sort((p, q) => q.through - p.through)[0] || null;
          const whole = length >= L - EPS;
          const id = whole ? `${bed.id}|${E.d2s(a)}|${a0}` : `${bed.id}|${E.d2s(a)}|${a0}|${a1}`;
          out.push({ id, bed, garden: g, from: a, to: clipped, days, a0, a1, length, whole, cap: L,
            after: before ? { p: before.p, r: before.r } : null, before: later && !later.rest && later.from <= dayAfterTo ? { p: later.p, r: later.r } : null, rests: !!(later && later.rest && later.from <= dayAfterTo), planted });
        };
        let spans = (active.length ? Rails.freeRects(L, active.map(x => x.rect)).filter(fullWidth) : [{ a0: 0, a1: L, x0: 0, x1: 1 }]).filter(r => r.a1 - r.a0 >= minLen - EPS);
        for (const [dMs, list] of upcoming) {
          if (dMs <= t || !spans.length) continue;
          const d = new Date(dMs);
          const nextSpans = [];
          for (const rect of spans) {
            const hit = list.filter(x => crosses(rect, x.rect)).sort((p, q) => (p.rest ? 1 : 0) - (q.rest ? 1 : 0) || p.rect.a0 - q.rect.a0);
            if (hit.length) {
              emit(rect, E.addDays(d, -1), hit[0]);
              nextSpans.push(...subtract(rect, hit));
            } else {
              nextSpans.push(rect);
            }
          }
          spans = nextSpans;
        }
        for (const rect of spans) {
          const afterTo = held.filter(x => x.from > to && crosses(rect, x.rect)).sort((p, q) => p.from - q.from)[0] || null;
          emit(rect, to, afterTo);
        }
      }
    }
    return out.sort((a, b) => a.from - b.from || natural(a.garden.name, b.garden.name) || natural(a.bed.bed, b.bed.bed) || a.a0 - b.a0 || b.a1 - a.a1);
  }
  /** Crops worth offering for an opening: annual, harvested, grown in the ground. `mine` keeps to crops already in the plan or with varieties saved. */
  function candidates(eng, mine = true) {
    const used = new Set((eng.plan.plantings || []).map(p => p.cropId)), kept = new Set((eng.plan.varieties || []).filter(v => v.active !== false && !v.deleted).map(v => v.cropId));
    return eng.crops().filter(c => !c.micro && !eng.isPerennial(c) && !eng.isCoverCrop(c) && c.material !== 'bulb' && +c.dtm > 0 && (!mine || used.has(c.id) || kept.has(c.id)));
  }
  /**
   * Try one crop in one opening. options: { varietyId?, date? (else the first day it may go in), ft? (else the whole opening) }.
   * Returns { ok, p, r, earliest, latest, spare, why, frost } — `why` says what stops it when it does not fit. A frost date stops
   * nothing: where it is all that is short, it is ok and `frost` is the engine's note. On its own first day a crop the frost
   * leaves nothing to pick is not offered; on a day asked for, it is.
   */
  function tryCrop(eng, opening, crop, options = {}) {
    const bed = opening.bed, year = opening.from.getFullYear(), first = eng.firstFieldDate(crop, bed, year), last = eng.lastFieldDate(crop, bed, year);
    // an opening is worth its planting days: the days in it on which something may still go in
    const plantBy = last && last < opening.to ? last : opening.to;
    const earliest = first && first > opening.from ? first : opening.from, asked = options.date ? E.s2d(options.date) : null, date = E.validDate(asked) ? asked : earliest;
    const ft = options.ft > 0 ? Math.min(+options.ft, opening.length) : opening.length;
    const p = { id: options.id || 'opening-probe', bedId: bed.id, cropId: crop.id, date: E.d2s(date) };
    if (options.varietyId) p.varietyId = options.varietyId;
    if (ft < opening.cap - EPS) {
      p.ft = Math.floor(ft * 100 + 1e-6) / 100;
      if (opening.a0 > EPS) p.startFt = opening.a0;
    }
    const base = { p, earliest, latest: null, spare: null };
    if (date < opening.from) return { ...base, ok: false, why: `This ground is not free until ${day(opening.from)}` };
    if (date > opening.to) return { ...base, ok: false, why: `This ground is taken again after ${day(opening.to)}` };
    if (date > plantBy) return { ...base, ok: false, why: `Outdoor planting ends ${day(last)}` };
    const fit = eng.fit(p), r = fit.r;
    if (!r) return { ...base, ok: false, why: 'This crop cannot be worked out here' };
    base.r = r; base.through = fit.through;
    const minSow = options.today ? parseToday(options.today) : null;
    if (minSow) {
      const start = r.sow || r.field;
      if (E.validDate(start) && E.d2s(start) < E.d2s(minSow)) {
        return { ...base, ok: false, pastSow: true, sow: start, why: `${r.sow ? 'Nursery sow' : 'Start'} date (${day(start)}) is before ${day(minSow)}` };
      }
    }
    const trouble = seasonTrouble(eng, p, r);
    if (trouble) return { ...base, ok: false, why: trouble };
    const frost = frostNote(eng, p, r);
    if (!(r.harvestDays > 0) && !(r.frostCut && E.validDate(asked))) return { ...base, ok: false, why: r.frostCut ? frost : 'Nothing would be ready before the season ends' };
    // a harvest is whole when it has the days it needs; the days the frost cuts off are counted, since the frost stops nothing
    const need = r.harvestMode === 'season' ? r.expectedHarvestDays : Math.max(1, Math.min(r.c.hw || 1, r.expectedHarvestDays || r.c.hw || 1));
    if (!(r.harvestDays >= need || (r.frostCut && r.frostCut.plannedDays >= need))) return { ...base, ok: false, why: `Only ${r.harvestDays} of its ${r.harvestMode === 'season' ? r.expectedHarvestDays : r.c.hw} harvest days fit` };
    if (frost) base.frost = frost;
    const summer = summerNote(eng, p, r);
    if (summer) base.summer = summer;
    const spare = fit.through === Infinity ? -1 : E.dayDiff(opening.to, fit.through);
    if (!fit.ok || spare < 0) {
      const next = opening.before ? eng.crop(opening.before.p.cropId) : null;
      return { ...base, ok: false, spare, why: fit.over ? 'Does not fit the space' : spare < 0 ? `Needs the ground until ${day(fit.through)}, ${-spare} day${spare === -1 ? '' : 's'} past ${next ? 'the ' + next.name.toLowerCase() : 'the end of this opening'}` : 'Another crop holds part of this ground then' };
    }
    // the last day it could go in and still be out of the way: checked, because a later start can run a crop into a frost or a closed house
    let latest = date;
    if (!options.inner && spare > 0) {
      const lastDay = E.addDays(date, spare), wanted = last && last < lastDay ? last : lastDay;
      const late = wanted > date ? tryCrop(eng, opening, crop, { ...options, date: E.d2s(wanted), inner: true }) : null;
      if (late && late.ok && !late.frost) latest = wanted;   // as late as it goes in clear of the frost
    }
    const y = eng.yieldOf(p, r), prev = opening.after && opening.after.r.c, rotation = !!(prev && prev.family && prev.family === r.c.family && prev.id !== r.c.id && prev.family !== 'Cover crop');
    return { ...base, ok: true, spare, latest, units: y ? y.units : 0, unit: y ? y.unit : '', rotation, family: r.c.family || '' };
  }
  /**
   * The crops that fit an opening, best first. options: { mine = true, cropId?, today?, covered?: (cropId, from, to) => share of those days the crop is already being picked }.
   * With `today`, each crop stands on the first day it can still be sown for: a bed open today takes no plants whose seed was due weeks ago.
   * A crop the plan has no harvest of in those weeks comes before one it already has plenty of; one that follows its own family comes last.
   */
  function fits(eng, opening, options = {}) {
    const list = options.cropId ? [eng.crop(options.cropId)].filter(Boolean) : candidates(eng, options.mine !== false), out = [];
    for (const crop of list) {
      const t = offerDay(eng, opening, crop, undefined, options.today);
      if (!t.ok) continue;
      t.crop = crop;
      t.covered = options.covered ? options.covered(crop.id, t.r.first, t.r.last) : null;
      out.push(t);
    }
    const band = t => (t.frost ? 8 : 0) + (t.rotation ? 4 : 0) + (t.covered == null ? 1 : t.covered < 0.25 ? 0 : t.covered < 0.75 ? 1 : 2);   // a crop the frost cuts after those that fit whole
    return out.sort((a, b) => band(a) - band(b) || a.r.first - b.r.first || a.crop.name.localeCompare(b.crop.name));
  }
  /**
   * Search every feasible planting date inside one opening for one crop and Forecast period [from, to], keeping the date
   * whose whole cycle fits (bed turnover, field dates, real today floor with nursery lead time for transplants) and adds the
   * most to that period. Pure read; returns the tryCrop result (with crop, covered, adds, addsRaw, and optional stock) or null.
   */
  function fitForPeriod(eng, opening, crop, options = {}) {
    if (!opening || !crop || !options.key || !suits(eng, crop, opening.bed)) return null;
    const from = options.from instanceof Date ? options.from : E.s2d(options.from);
    const to = options.to instanceof Date ? options.to : E.s2d(options.to);
    if (!E.validDate(from) || !E.validDate(to) || to < from) return null;
    const use = options.use === 'commercial' || options.use === 'personal' ? options.use : 'all';
    const personal = F.useOfBed(eng, opening.bed).personal;
    if (use === 'commercial' && personal) return null;
    if (use === 'personal' && !personal) return null;
    const year = opening.from.getFullYear();
    const first = eng.firstFieldDate(crop, opening.bed, year);
    const last = eng.lastFieldDate(crop, opening.bed, year);
    let lo = first && first > opening.from ? first : opening.from;
    const hi = last && last < opening.to ? last : opening.to;
    if (lo > hi) return null;
    const cut = parseToday(options.today);
    const probeP = { id: 'opening-probe', bedId: opening.bed.id, cropId: crop.id, ...(options.varietyId ? { varietyId: options.varietyId } : {}), date: E.d2s(lo) };
    const pr = eng.evaluate(probeP);
    if (!pr) return null;
    const y0 = eng.yieldOf(probeP, pr);
    const parts = (y0 && eng.soldOf && eng.soldOf(probeP, pr, y0)) || (y0 ? [y0] : []);
    const part = parts.find(x => (crop.id + '|' + x.unit + (x.thing ? '|' + x.thing : '')) === options.key);
    if (parts.length && !part) return null;
    const startOff = part && part.first ? E.dayDiff(part.first, pr.field) : E.dayDiff(pr.first, pr.field);
    const maxForEnd = E.addDays(to, -startOff);
    const scanHi = maxForEnd < hi ? maxForEnd : hi;
    let scanLo = lo;
    if (pr.harvestMode !== 'season') {
      const keepDays = Math.max(0, Math.round(((part && part.keep) || 0) * 7));
      const maxPick = Math.max(E.dayDiff((part && part.last) || pr.last, pr.field), E.dayDiff(pr.first, pr.field) + Math.max(1, pr.expectedHarvestDays || pr.c.hw || 1));
      const minForStart = E.addDays(from, -(maxPick + keepDays));
      if (minForStart > scanLo) scanLo = minForStart;
    }
    if (scanLo > scanHi) return null;
    const grain = options.grain || 'week';
    const unit = options.unit || (part && part.unit) || eng.unitOf(crop);
    let best = null;
    for (let d = new Date(scanLo); d <= scanHi; d = E.addDays(d, 1)) {
      const t = tryCrop(eng, opening, crop, { varietyId: options.varietyId, date: E.d2s(d), today: cut, inner: true });
      if (!t.ok || !(t.r.harvestDays > 0)) continue;
      const proxy = { ...eng, plan: { ...eng.plan, plantings: [t.p] }, calc: q => (q === t.p ? t.r : eng.calc(q)) };
      const raw = F.spanSupply(F.build(proxy, { year: from.getFullYear(), use }), proxy, options.key, from, to, { use }).available;
      const adds = grain === 'day' ? F.shown(raw) : F.sendShown(raw, unit);
      if (!(adds > 0)) continue;
      const cf = t.frost ? 1 : 0;
      const cs = t.r.blackoutDays || 0;
      const beats = !best
        || adds > best.adds
        || (adds === best.adds && (cf < best.cf
          || (cf === best.cf && (cs < best.cs
            || (cs === best.cs && raw > best.raw + 1e-6)))));
      if (beats) best = { t, adds, raw, cf, cs };
    }
    if (!best) return null;
    const chosen = tryCrop(eng, opening, crop, { varietyId: options.varietyId, date: best.t.p.date, today: cut });
    if (!chosen.ok) return null;
    chosen.crop = crop;
    chosen.covered = options.covered ? options.covered(crop.id, chosen.r.first, chosen.r.last) : null;
    chosen.adds = best.adds;
    chosen.addsRaw = best.raw;
    if (options.stock !== undefined || options.inventory !== undefined) {
      chosen.stock = seedStockFor(eng, chosen.p, chosen.r, readStockMap(options.stock, options.inventory), chosen.r.field.getFullYear());
    }
    return chosen;
  }
  /** Free room on the heated benches, week by week: what the benches hold less the fullest day of each week. */
  function benchRoom(eng) {
    const cap = eng.heatedTraySpaces(), year = planYear(eng), weeks = [];
    if (!cap) return { cap: 0, weeks, least: null };
    for (let d = new Date(year, 0, 1); d.getFullYear() === year; d = E.addDays(d, 1)) {
      const monday = E.addDays(d, -((d.getDay() + 6) % 7)), key = E.d2s(monday), total = eng.benchDay(d).pools.heated.used;   // what stands under heat: seedlings hardening off outside are not in it
      let w = weeks[weeks.length - 1];
      if (!w || w.key !== key) { w = { key, start: new Date(Math.max(+monday, +new Date(year, 0, 1))), most: 0 }; weeks.push(w); }
      if (total > w.most) w.most = total;
    }
    for (const w of weeks) w.free = Math.max(0, cap - w.most);
    const least = weeks.reduce((a, b) => !a || b.free < a.free ? b : a, null);
    return { cap, weeks, least };
  }

  const SOWN_DONE_KINDS = ['sow', 'potup', 'harden', 'field', 'move', 'harvest', 'flip'];
  const weeklyTarget = (want, margin) => want * (1 + margin / 100);
  const trimQty = v => Math.round(v * 1e6) / 1e6;

  function readStockMap(stock, inventory) {
    if (stock && typeof stock === 'object') {
      return stock;
    }
    if (!inventory || !Array.isArray(inventory.lots)) {
      return null;
    }
    const out = {};
    const lots = inventory.lots.filter(l => l && typeof l === 'object');
    const seen = new Map();
    for (const lot of lots) {
      seen.set(lot.id, (seen.get(lot.id) || 0) + 1);
    }
    for (const lot of lots) {
      if (lot.deleted === true || !lot.key || !lot.id || seen.get(lot.id) !== 1) continue;
      if (typeof lot.usable !== 'boolean' || lot.quantity == null || lot.quantity === '') continue;
      const q = Number(lot.quantity);
      if (!Number.isFinite(q) || q < 0) continue;
      if (!['seeds', 'g', 'plants'].includes(lot.unit)) continue;
      if (['seeds', 'plants'].includes(lot.unit) && !Number.isSafeInteger(q)) continue;
      const life = typeof lot.status === 'string' ? lot.status : (lot.usable === true ? 'usable' : 'excluded');
      const k = lot.key + '|' + lot.unit;
      if (!out[k]) {
        out[k] = { onHand: 0, onOrder: 0, lots: 0 };
      }
      if (life === 'ordered') {
        out[k].onOrder += q;
        out[k].lots++;
      } else if (life === 'usable' && lot.usable === true) {
        out[k].onHand += q;
        out[k].lots++;
      }
    }
    return out;
  }

  function existingSeedNeed(eng, cropId, varietyId, stockUnit, year) {
    let total = 0;
    for (const p of (eng.plan && eng.plan.plantings) || []) {
      if (p.cropId !== cropId || p.established === true) continue;
      const r = eng.calc(p);
      if (!r || r.b.active === false || (r.g && r.g.active === false)) continue;
      const done = p.done || {};
      const sown = SOWN_DONE_KINDS.some(k => typeof done[k] === 'string' && done[k]) || !!eng.harvestedOn(p);
      if (sown) continue;
      const failed = !!(eng.failedOn && eng.failedOn(p)) || !!(p.workflow && p.workflow.outcome === 'failed');
      if (failed) continue;
      const saved = eng.variety(p.varietyId);
      const v = saved && saved.cropId === p.cropId ? saved : null;
      if ((v ? v.id : '') !== (varietyId || '')) continue;
      const pYear = r.field && E.validDate(r.field) ? r.field.getFullYear() : null;
      const sYear = r.first && E.validDate(r.first) ? r.first.getFullYear() : pYear;
      if (pYear !== year && sYear !== year) continue;
      const part = E.partsSown(p).reduce((n, x) => n + (+x.sown || 0), 0);   // of one sown to a row, the rest: what went in is off the stock
      total += stockUnit === 'seeds' ? Math.max(0, (r.seeds || 0) - part) : r.plants || 0;
    }
    return Math.ceil(total - 1e-9);
  }

  function checkSeedStock(eng, p, r, stockMap, year) {
    const material = (r && r.c && r.c.material) || 'seed';
    const seedUnit = material === 'seed' ? 'seeds' : material + 's';
    const stockUnit = seedUnit === 'seeds' ? 'seeds' : 'plants';
    const needed = Math.max(0, Math.ceil((stockUnit === 'seeds' ? (r && r.seeds) || 0 : (r && r.plants) || 0) - 1e-9));
    if (!stockMap) {
      return { state: 'unknown', needed, unit: seedUnit, stockUnit, onHand: null, onOrder: null, committed: 0, available: null, shortBy: 0 };
    }
    const saved = p.varietyId ? eng.variety(p.varietyId) : null;
    const v = saved && saved.cropId === p.cropId ? saved : null;
    const key = (v ? 'v:' + v.id : 'c:' + p.cropId) + '|' + stockUnit;
    const entry = stockMap[key] || null;
    if (!entry || !(entry.lots > 0)) {
      return { state: 'untracked', needed, unit: seedUnit, stockUnit, onHand: null, onOrder: null, committed: 0, available: null, shortBy: 0 };
    }
    const committed = existingSeedNeed(eng, p.cropId, v ? v.id : '', stockUnit, year);
    const available = Math.max(0, entry.onHand - committed);
    if (available >= needed) {
      return { state: 'ok', needed, unit: seedUnit, stockUnit, onHand: entry.onHand, onOrder: entry.onOrder, committed, available, shortBy: 0 };
    }
    const shortBy = Math.ceil(needed - available);
    const state = available + entry.onOrder >= needed ? 'ordered' : 'short';
    return { state, needed, unit: seedUnit, stockUnit, onHand: entry.onHand, onOrder: entry.onOrder, committed, available, shortBy };
  }

  /**
   * Seed stock check for a proposed planting: variety-specific when a variety is chosen, or across every saved
   * variety of the crop when none is chosen and no crop-level lot exists. Never reports "short" when stock is
   * missing or any saved variety is untracked (returns 'unknown' or 'untracked' instead).
   */
  function seedStockFor(eng, p, r, stockMap, year) {
    const info = checkSeedStock(eng, p, r, stockMap, year);
    if (info.state !== 'untracked' || p.varietyId) return info;
    const vars = eng.varietiesOf(p.cropId);
    if (!vars.length) return info;
    let hasUntracked = false;
    let bestShort = null;
    let bestOrdered = null;
    for (const v of vars) {
      const entry = stockMap['v:' + v.id + '|' + info.stockUnit];
      if (!entry || !(entry.lots > 0)) {
        hasUntracked = true;
        continue;
      }
      const vr = eng.evaluate({ ...p, varietyId: v.id }) || r;
      const vNeeded = Math.max(0, Math.ceil((info.stockUnit === 'seeds' ? (vr && vr.seeds) || 0 : (vr && vr.plants) || 0) - 1e-9));
      const committed = existingSeedNeed(eng, p.cropId, v.id, info.stockUnit, year);
      const available = Math.max(0, entry.onHand - committed);
      if (available >= vNeeded) {
        return { ...info, state: 'ok', needed: vNeeded, onHand: entry.onHand, onOrder: entry.onOrder, committed, available, shortBy: 0 };
      }
      const shortBy = Math.ceil(vNeeded - available);
      const rec = { ...info, needed: vNeeded, onHand: entry.onHand, onOrder: entry.onOrder, committed, available, shortBy };
      if (available + entry.onOrder >= vNeeded) {
        if (!bestOrdered || shortBy < bestOrdered.shortBy) bestOrdered = { ...rec, state: 'ordered' };
      } else if (!bestShort || shortBy < bestShort.shortBy) {
        bestShort = { ...rec, state: 'short' };
      }
    }
    if (hasUntracked) return info;
    return bestOrdered || bestShort || info;
  }

  function checkNursery(eng, trialEng, r, today) {
    const out = [];
    if (!r || !r.sow || !E.validDate(r.sow)) {
      return out;
    }
    if (today && E.validDate(today) && r.sow < today) {
      out.push({ kind: 'nursery', severity: 'warn', text: `Nursery sowing date (${day(r.sow)}) has passed; use starts on hand or choose a later date.` });
    }
    const cap = typeof eng.heatedTraySpaces === 'function' ? eng.heatedTraySpaces() : 0;
    if (cap > 0 && trialEng && r.field && E.validDate(r.field) && r.sow < r.field) {
      let peakOver = 0;
      let peakNeed = 0;
      for (let d = new Date(r.sow); d < r.field; d = E.addDays(d, 1)) {
        const extra = trialEng.benchDay(d).pools.heated.used;
        if (!(extra > 0)) continue;
        const used = eng.benchDay(d).pools.heated.used + extra;
        if (used - cap > peakOver) {
          peakOver = used - cap;
          peakNeed = extra;
        }
      }
      if (peakOver > EPS) {
        const over = Math.ceil(peakOver - 1e-9);
        const trays = Math.ceil(peakNeed - 1e-9);
        out.push({ kind: 'nursery', severity: 'warn', text: `Heated greenhouse benches would be over capacity by ${over} tray${over === 1 ? '' : 's'} (needs ${trays}).` });
      }
    }
    return out;
  }

  function hasRowSplitOn(eng, bed, from, through) {
    const a = from;
    const z = through && through !== Infinity ? through : from;
    for (const q of eng.plantingsIn(bed.id)) {
      if (!q || !q.bedLayout) continue;
      const qr = eng.calc(q);
      if (!qr) continue;
      const qFrom = eng.occupancyFrom(q, qr);
      const qTo = eng.occupancyThrough(q, qr);
      if (qFrom <= z && (qTo === Infinity || qTo >= a)) {
        return true;
      }
    }
    return false;
  }

  function collectSizingWarnings(eng, trialEng, opening, t, stockInfo, today) {
    const out = [];
    const seen = new Set();
    const push = (kind, severity, text) => {
      if (!text || seen.has(text)) return;
      seen.add(text);
      out.push({ kind, severity, text });
    };
    const ws = eng.warnings(t.p, t.r) || [];
    for (const w of ws) {
      if (w.k === 'frost') push('frost', 'warn', w.t);
      else if (w.k === 'season' || w.k === 'field' || w.k === 'closed' || w.k === 'timing') push('season', 'warn', w.t);
      else if (w.k === 'rotation') push('rotation', 'info', w.t);
      else if (w.k === 'overlap') push('space', 'warn', w.t);
    }
    if (t.frost) {
      push('frost', 'warn', t.frost);
    }
    if (t.rotation && opening.after && opening.after.r && opening.after.r.c) {
      push('rotation', 'info', `${t.r.c.name} would follow ${opening.after.r.c.name.toLowerCase()} here, the same family (${t.family}).`);
    }
    for (const nw of checkNursery(eng, trialEng, t.r, today)) {
      push(nw.kind, nw.severity, nw.text);
    }
    if (stockInfo.state === 'short') {
      push('stock', 'warn', `Seed stock short by ${stockInfo.shortBy.toLocaleString('en-US')} ${stockInfo.unit} (${stockInfo.available.toLocaleString('en-US')} free of ${stockInfo.onHand.toLocaleString('en-US')} on hand; needs ${stockInfo.needed.toLocaleString('en-US')}).`);
    } else if (stockInfo.state === 'ordered') {
      push('stock', 'warn', `Seed on hand covers ${stockInfo.available.toLocaleString('en-US')} of ${stockInfo.needed.toLocaleString('en-US')} ${stockInfo.unit} (${stockInfo.onOrder.toLocaleString('en-US')} on order).`);
    } else if (stockInfo.state === 'untracked') {
      const varHint = !t.p.varietyId && eng.varietiesOf(t.p.cropId).length ? ' (choose a variety to check variety stock)' : '';
      push('stock', 'info', `No seed stock recorded for this ${t.p.varietyId ? 'variety' : 'crop'} yet${varHint}.`);
    }
    if (opening.length < opening.cap - EPS) {
      push('space', 'info', `Usable space in this opening is ${+opening.length.toFixed(1)} ft of a ${+opening.cap.toFixed(1)} ft bed.`);
    }
    const hf = eng.harvestFor(t.p.cropId, t.p.varietyId);
    if (hf && hf.open && hf.open.yield) {
      push('yield', 'info', 'Estimated from the default crop guide yield (not yet confirmed on Crops).');
    }
    return out;
  }

  /**
   * Optional shorter-planting comparison for a soil bed opening (#750).
   * Compares three choices on request: Meet demand, Meet demand plus buffer (grower margin %), and Fill the bed.
   * Uses half-foot increments, commercial forecast marketable units (sendShown), single-counted existing supply,
   * individual per-week gap tracking, and rechecks usable space, row splits, turnover, nursery timing, seed stock,
   * and seasonal warnings. Pure read; writes nothing to the plan.
   */
  function sizeBedOptions(eng, options = {}) {
    const crop = eng.crop(options.cropId);
    if (!crop) {
      return { ok: false, error: 'Choose a crop.' };
    }
    if (crop.micro || eng.isCoverCrop(crop) || !(+crop.dtm > 0)) {
      return { ok: false, unsupported: true, error: `${crop.name} cannot be sized by bed feet.` };
    }
    const variety = options.varietyId ? eng.variety(options.varietyId) : null;
    if (options.varietyId && (!variety || variety.cropId !== crop.id)) {
      return { ok: false, error: 'That variety belongs to another crop.' };
    }
    const want = +options.want;
    if (!(want > 0 && want <= 1e6)) {
      return { ok: false, error: 'Weekly target must be a number above zero.' };
    }
    const margin = options.margin == null || options.margin === '' ? 0 : +options.margin;
    if (!(margin >= 0 && margin <= 1000)) {
      return { ok: false, error: 'Buffer must be a percentage from 0 to 1000.' };
    }
    const targetMode = options.targetMode === 'additional' ? 'additional' : 'total';
    const bed = (options.opening && options.opening.bed) || eng.bedOf(options.bedId);
    if (!bed || bed.active === false || (eng.gardenOf(bed) || {}).active === false) {
      return { ok: false, error: 'Choose an active bed.' };
    }
    if (eng.isPool(bed)) {
      return { ok: false, unsupported: true, error: 'Live-tray pools are planned from Nursery demand, not bed length.' };
    }
    if (!eng.isSoilBed(bed)) {
      const kind = eng.spaceKind(bed);
      const reason = kind === 'tower'
        ? 'Fractional bed sizing is for soil beds; towers are planted whole.'
        : kind === 'bench'
          ? 'Fractional bed sizing is for soil beds; benches are planned by trays.'
          : 'Fractional bed sizing is for soil beds; container groups are planned by containers.';
      return { ok: false, unsupported: true, spaceKind: kind, error: reason };
    }
    if (!suits(eng, crop, bed)) {
      return { ok: false, unsupported: true, error: `${crop.name} cannot be grown in this bed.` };
    }
    const rawFrom = E.s2d(options.from);
    if (!E.validDate(rawFrom)) {
      return { ok: false, error: 'Choose a target picking week.' };
    }
    let fromDate = rawFrom;
    let toDate = options.to ? E.s2d(options.to) : null;
    if (options.to) {
      if (!E.validDate(toDate) || toDate < fromDate) {
        return { ok: false, error: 'Choose a last picking date on or after the first.' };
      }
    } else {
      fromDate = F.monday(rawFrom);
      toDate = E.addDays(fromDate, 6);
    }
    let plantDate = options.date ? E.s2d(options.date) : null;
    if (!E.validDate(plantDate)) {
      const probe = eng.evaluate({ id: 'size-date-probe', bedId: bed.id, cropId: crop.id, ...(variety ? { varietyId: variety.id } : {}), date: E.d2s(fromDate) });
      if (!probe || !E.validDate(probe.first) || !E.validDate(probe.field)) {
        return { ok: false, error: 'This crop cannot be worked out in this bed.' };
      }
      plantDate = E.addDays(fromDate, -E.dayDiff(probe.first, probe.field));
      const soonest = options.notBefore ? E.s2d(options.notBefore) : null;   // the first day the crop can go in: a week too soon for it is worked out from there
      if (E.validDate(soonest) && plantDate < soonest) plantDate = soonest;
    }
    const plantIso = E.d2s(plantDate);
    let opening = options.opening || null;
    if (!opening) {
      const matches = openings(eng, { bedId: bed.id, empty: true }).filter(o => o.from <= plantDate && o.to >= plantDate);
      matches.sort((a, b) => b.length - a.length || b.days - a.days);
      opening = matches[0] || null;
    }
    if (!opening) {
      if (hasRowSplitOn(eng, bed, plantDate, plantDate)) {
        return { ok: false, unsupported: true, rowSplit: true, error: 'Only some rows of this bed are free then (row split). Fractional bed sizing requires full bed width.' };
      }
      const proposed = Rails.propose(eng, { cropId: crop.id, ...(variety ? { varietyId: variety.id } : {}) }, { bedId: bed.id, date: plantIso }, { noShrink: false });
      if (proposed && proposed.p && proposed.p.bedLayout) {
        return { ok: false, unsupported: true, rowSplit: true, error: 'Only some rows of this bed are free then (row split). Fractional bed sizing requires full bed width.' };
      }
      return { ok: false, error: `This bed is not free on ${day(plantDate)}.` };
    }
    const minFt = Rails.MIN_FT || 1;
    const maxFt = Math.floor(opening.length * 100 + 1e-6) / 100;
    if (maxFt < minFt - EPS) {
      return { ok: false, error: `Less than ${minFt} ft of usable space is free in this opening.` };
    }
    const fullTry = tryCrop(eng, opening, crop, { varietyId: variety ? variety.id : undefined, date: plantIso, ft: maxFt, id: 'size-probe' });
    if (!fullTry.ok) {
      if (hasRowSplitOn(eng, bed, plantDate, fullTry.through || plantDate)) {
        return { ok: false, unsupported: true, rowSplit: true, error: 'Only some rows of this bed are free then (row split). Fractional bed sizing requires full bed width.' };
      }
      return { ok: false, error: fullTry.why || 'This crop does not fit this opening on that date.' };
    }
    const thing = options.thing ? String(options.thing) : '';
    const y0 = given(eng, { crop, thing }, fullTry.p, fullTry.r);
    if (!y0 || !y0.set || !(y0.units > 0)) {
      return { ok: false, unchecked: true, error: `${crop.name} has no yield to size a planting from. Set it on Crops.` };
    }
    const unit = y0.unit;
    const prodKey = crop.id + '|' + unit + (thing ? '|' + thing : '');
    const use = options.use === 'personal' ? 'personal' : 'commercial';
    const personalBed = F.useOf(eng, fullTry.p).personal;
    const baseYear = fromDate.getFullYear();
    const baseModel = F.kept(eng, { year: baseYear, use });
    const bufferedWant = weeklyTarget(want, margin);
    const baseWeeks = [];
    for (let mon = F.monday(fromDate); mon <= toDate; mon = E.addDays(mon, 7)) {
      const sun = E.addDays(mon, 6);
      const wFrom = mon < fromDate ? fromDate : mon;
      const wTo = sun > toDate ? toDate : sun;
      const days = Math.round(E.dayDiff(wTo, wFrom)) + 1;
      const haveRaw = F.spanSupply(baseModel, eng, prodKey, wFrom, wTo, { use }).available;
      const haveMarketable = F.sendShown(haveRaw, unit);
      baseWeeks.push({
        key: E.d2s(mon),
        start: mon,
        from: wFrom,
        to: wTo,
        days,
        haveRaw,
        haveMarketable,
        baseTarget: want * days / 7,
        bufferedTarget: bufferedWant * days / 7,
      });
    }
    if (!baseWeeks.length) {
      return { ok: false, error: 'Choose a target picking week.' };
    }
    const stockMap = readStockMap(options.stock, options.inventory);
    const today = options.today ? (options.today instanceof Date ? options.today : E.s2d(options.today)) : null;
    const evalCache = new Map();
    const evalFt = ftVal => {
      const key = Math.round(ftVal * 100);
      if (evalCache.has(key)) {
        return evalCache.get(key);
      }
      const ft = Math.min(maxFt, key / 100);
      const t = ft === maxFt ? fullTry : tryCrop(eng, opening, crop, { varietyId: variety ? variety.id : undefined, date: plantIso, ft, id: 'size-probe' });
      if (!t.ok) {
        const failed = { ok: false, ft, why: t.why || 'Does not fit.' };
        evalCache.set(key, failed);
        return failed;
      }
      const trialEng = E.create({ ...eng.plan, plantings: [t.p] }, eng.lib, PROBE);
      const trialModel = F.build(trialEng, { year: baseYear, use });
      const perWeek = baseWeeks.map(w => {
        const addRaw = F.spanSupply(trialModel, trialEng, prodKey, w.from, w.to, { use }).available;
        const addMarketable = F.sendShown(addRaw, unit);
        const totalRaw = w.haveRaw + addRaw;
        const totalMarketable = F.sendShown(totalRaw, unit);
        return { addRaw, addMarketable, totalRaw, totalMarketable };
      });
      const out = { ok: true, ft, t, trialEng, perWeek };
      evalCache.set(key, out);
      return out;
    };
    const fullEval = evalFt(maxFt);
    const activeIndices = [];
    for (let i = 0; i < baseWeeks.length; i++) {
      if (fullEval.perWeek[i].addRaw > EPS) {
        activeIndices.push(i);
      }
    }
    const grid = [];
    for (let v = minFt; v <= maxFt + EPS; v = Math.round((v + 0.5) * 100) / 100) {
      if (v <= maxFt + EPS) {
        grid.push(Math.min(maxFt, v));
      }
    }
    if (!grid.length || maxFt - grid[grid.length - 1] > EPS) {
      grid.push(maxFt);
    }
    const achievedOf = pw => (targetMode === 'total' ? pw.totalMarketable : pw.addMarketable);
    const alreadyCovers = targetKey => targetMode === 'total' && baseWeeks.every(w => w.haveMarketable >= w[targetKey] - 1e-9);
    const meetsAllActive = (ev, targetKey) => {
      if (!ev || !ev.ok || !activeIndices.length) return false;
      for (const i of activeIndices) {
        if (achievedOf(ev.perWeek[i]) < baseWeeks[i][targetKey] - 1e-9) {
          return false;
        }
      }
      return true;
    };
    const group = F.groupOf(crop, unit, (eng.plan.lrfNext || {}).groups);
    const fmtUnits = n => F.amount(n, unit, group);
    const findSmallest = targetKey => {
      if (alreadyCovers(targetKey)) {
        return { feasible: true, needed: false, why: 'Existing plantings already cover this weekly target.' };
      }
      if (!activeIndices.length) {
        if (personalBed && use === 'commercial') {
          return { feasible: false, needed: true, why: 'This bed is marked for personal use, so it adds nothing to the commercial weekly forecast.' };
        }
        return { feasible: false, needed: true, why: `This planting does not harvest during the requested ${baseWeeks.length === 1 ? 'week' : 'weeks'}.` };
      }
      const activeUncovered = activeIndices.filter(i => targetMode !== 'total' || baseWeeks[i][targetKey] - baseWeeks[i].haveMarketable > 1e-9);
      if (!activeUncovered.length) {
        return { feasible: false, needed: true, why: 'This planting only harvests in weeks already covered by the plan; remaining gaps fall outside its harvest window.' };
      }
      if (!meetsAllActive(fullEval, targetKey)) {
        let worstShort = 0;
        let worstHave = 0;
        for (const i of activeIndices) {
          const got = achievedOf(fullEval.perWeek[i]);
          const short = Math.max(0, trimQty(baseWeeks[i][targetKey] - got));
          if (short > worstShort) {
            worstShort = short;
            worstHave = got;
          }
        }
        const why = `Even a full ${+maxFt.toFixed(1)} ft bed gives ${fmtUnits(worstHave)}, short by ${fmtUnits(worstShort)}.`;
        return { feasible: false, needed: true, why };
      }
      let lo = 0;
      let hi = grid.length - 1;
      while (lo < hi) {
        const mid = Math.floor((lo + hi) / 2);
        if (meetsAllActive(evalFt(grid[mid]), targetKey)) {
          hi = mid;
        } else {
          lo = mid + 1;
        }
      }
      while (lo > 0 && meetsAllActive(evalFt(grid[lo - 1]), targetKey)) {
        lo--;
      }
      return { feasible: true, needed: true, ev: evalFt(grid[lo]) };
    };
    const avgOf = (list, fn) => (list.length ? list.reduce((n, x) => n + fn(x), 0) / list.length : 0);
    const buildOption = (id, label, targetKey, res) => {
      const targetVal = targetKey === 'bufferedTarget' ? bufferedWant : want;
      if (!res.needed) {
        const weeks = baseWeeks.map((w, i) => {
          const got = targetMode === 'total' ? w.haveMarketable : 0;
          const gap = Math.max(0, trimQty(w.baseTarget - got));
          const targetGap = Math.max(0, trimQty(w[targetKey] - got));
          const excess = Math.max(0, trimQty(got - w.baseTarget));
          return {
            key: w.key, start: w.start, from: w.from, to: w.to, days: w.days,
            haveRaw: w.haveRaw, haveMarketable: w.haveMarketable,
            addRaw: 0, addMarketable: 0,
            totalRaw: w.haveRaw, totalMarketable: w.haveMarketable,
            baseTarget: w.baseTarget, target: w[targetKey],
            gap, targetGap, excess, active: activeIndices.includes(i),
          };
        });
        const haveRaw = baseWeeks.length === 1 ? baseWeeks[0].haveRaw : avgOf(baseWeeks, w => w.haveRaw);
        const haveMarketable = baseWeeks.length === 1 ? baseWeeks[0].haveMarketable : F.sendShown(haveRaw, unit);
        return {
          id, label, feasible: true, needed: false, why: res.why,
          p: null, r: null, date: plantIso, sow: null, firstPick: null, lastPick: null, through: null, spare: null,
          ft: 0, feetLeft: round(opening.length), usableLength: round(opening.length), bedLength: round(opening.cap),
          weeklyRaw: 0, weeklyMarketable: 0, haveRaw, haveMarketable, totalRaw: haveRaw, totalMarketable: haveMarketable,
          target: targetVal, shortfall: 0, excess: Math.max(0, trimQty(haveMarketable - want)), bufferExcess: Math.max(0, trimQty(haveMarketable - targetVal)),
          seeds: 0, seedUnit: 'seeds', stock: { state: 'unknown', needed: 0, unit: 'seeds', onHand: null, onOrder: null, committed: 0, available: null, shortBy: 0 },
          trays: 0, coversAllWeeks: true, weeks, remainingGaps: [], warnings: [],
        };
      }
      const ev = res.feasible ? res.ev : fullEval;
      const weeks = baseWeeks.map((w, i) => {
        const pw = ev.perWeek[i];
        const got = achievedOf(pw);
        const gap = Math.max(0, trimQty(w.baseTarget - got));
        const targetGap = Math.max(0, trimQty(w[targetKey] - got));
        const excess = Math.max(0, trimQty(got - w.baseTarget));
        return {
          key: w.key, start: w.start, from: w.from, to: w.to, days: w.days,
          haveRaw: w.haveRaw, haveMarketable: w.haveMarketable,
          addRaw: pw.addRaw, addMarketable: pw.addMarketable,
          totalRaw: pw.totalRaw, totalMarketable: pw.totalMarketable,
          baseTarget: w.baseTarget, target: w[targetKey],
          gap, targetGap, excess, active: activeIndices.includes(i),
        };
      });
      const remainingGaps = weeks.filter(w => w.gap > 1e-9);
      const refWeeks = activeIndices.length ? activeIndices.map(i => weeks[i]) : weeks;
      const single = weeks.length === 1;
      const weeklyRaw = single ? weeks[0].addRaw : avgOf(refWeeks, w => w.addRaw);
      const weeklyMarketable = single ? weeks[0].addMarketable : F.sendShown(weeklyRaw, unit);
      const haveRaw = single ? weeks[0].haveRaw : avgOf(refWeeks, w => w.haveRaw);
      const haveMarketable = single ? weeks[0].haveMarketable : F.sendShown(haveRaw, unit);
      const totalRaw = single ? weeks[0].totalRaw : haveRaw + weeklyRaw;
      const totalMarketable = single ? weeks[0].totalMarketable : F.sendShown(totalRaw, unit);
      const achieved = targetMode === 'total' ? totalMarketable : weeklyMarketable;
      const shortfall = res.feasible
        ? (single ? weeks[0].gap : Math.max(0, ...weeks.map(w => w.gap)))
        : (single ? weeks[0].targetGap : Math.max(0, ...weeks.map(w => w.targetGap)));
      const excess = single ? weeks[0].excess : Math.max(0, trimQty(achieved - want));
      const bufferExcess = Math.max(0, trimQty(achieved - targetVal));
      const stockInfo = checkSeedStock(eng, ev.t.p, ev.t.r, stockMap, plantDate.getFullYear());
      const warnings = collectSizingWarnings(eng, ev.trialEng, opening, ev.t, stockInfo, today);
      return {
        id,
        label,
        feasible: res.feasible,
        needed: true,
        why: res.feasible ? null : res.why,
        p: res.feasible ? ev.t.p : null,
        r: res.feasible ? ev.t.r : null,
        date: ev.t.p.date,
        sow: ev.t.r.sow || null,
        firstPick: ev.t.r.first || null,
        lastPick: ev.t.r.last || null,
        through: ev.t.through || null,
        spare: ev.t.spare,
        ft: res.feasible ? ev.ft : null,
        feetLeft: res.feasible ? round(Math.max(0, opening.length - ev.ft)) : null,
        usableLength: round(opening.length),
        bedLength: round(opening.cap),
        weeklyRaw,
        weeklyMarketable,
        haveRaw,
        haveMarketable,
        totalRaw,
        totalMarketable,
        target: targetVal,
        shortfall,
        excess,
        bufferExcess,
        seeds: stockInfo.needed,
        seedUnit: stockInfo.unit,
        stock: stockInfo,
        trays: (ev.t.r && ev.t.r.trays) || 0,
        coversAllWeeks: remainingGaps.length === 0,
        weeks,
        remainingGaps,
        warnings,
      };
    };
    const optionsList = [
      buildOption('meet', 'Meet demand', 'baseTarget', findSmallest('baseTarget')),
      buildOption('buffer', 'Meet demand plus buffer', 'bufferedTarget', findSmallest('bufferedTarget')),
      buildOption('full', 'Fill the bed', 'baseTarget', { feasible: true, needed: true, ev: fullEval }),
    ];
    return {
      ok: true,
      bed,
      garden: opening.garden,
      opening,
      crop,
      variety,
      unit,
      thing,
      date: plantIso,
      from: E.d2s(fromDate),
      to: E.d2s(toDate),
      targetMode,
      want,
      margin,
      bufferedWant,
      alreadyCovered: alreadyCovers('baseTarget'),
      weeks: baseWeeks,
      options: optionsList,
    };
  }

  // ───────────────────────────── what fills a crop's weeks with none, and what earns most (#1374) ─────────────────────────────
  // One answer for Forecast ("Sow by"), Timeline and Successions. A gap is three weeks or more with nothing of a crop, between its first
  // picking of the year and its last. The day given is the last one that still has it picked from the first day of the first empty week.
  const GAP_WEEKS = 3;   // fewer weeks with none are no gap
  const HOT_DAYS = 4;    // so many days of a week in the crop's own summer gap (Crop data), and the week is too hot, not empty
  /** What a row of the Forecast gives in each week, without stock carried in: [{ key, start, end, i0, i1, n }], weeks with none left out. */
  function weeksOf(model, row) {
    return F.periods(model, 'week').map(c => ({ ...c, n: F.sum(row.days, c.i0, c.i1) - (row.carried ? F.sum(row.carried, c.i0, c.i1) : 0) })).filter(c => c.n > EPS);
  }
  /**
   * A crop's usual week: the amount it reaches in a quarter of the weeks it is picked. The first and last weeks of a picking are
   * short, so the middle week would size a planting to those.
   */
  function usualWeek(weeks) {
    const list = weeks.map(c => c.n).sort((a, b) => a - b);
    return list.length ? list[Math.min(list.length - 1, Math.floor(list.length * 0.75))] : 0;
  }
  /** The name a gap hidden on purpose is kept by (lrfNext.gapsHidden: this, to the gap's last day). */
  const gapKey = (row, gap) => `${row.key}|${E.d2s(gap.from)}`;
  /** Is this gap hidden on purpose? For as long as it lies inside the days hidden. */
  function gapHidden(plan, row, gap) {
    const kept = (plan.lrfNext || {}).gapsHidden || {}, from = E.d2s(gap.from), to = E.d2s(gap.to);
    return Object.keys(kept).some(key => key.slice(0, -11) === row.key && key.slice(-10) <= from && String(kept[key]) >= to);
  }
  /** The gaps of one crop's row: [{ from, to, weeks }]. Weeks too hot for it are no part of one, and part the weeks on either side. */
  function emptyWeeks(eng, model, row) {
    const crop = eng.crop(row.cropId), grown = eng.variety(mostGrown(eng, row)), out = [];
    for (const g of F.gaps(model, [row])) {
      let run = null;
      for (const c of F.periods(model, 'week', g.i0, g.i1)) {
        if (crop && eng.blackoutOverlapDays(crop, c.start, c.end, grown) >= HOT_DAYS) { run = null; continue; }
        if (!run) out.push(run = { from: c.start, to: c.end, weeks: 0 });
        run.to = c.end;
        run.weeks++;
      }
    }
    return out.filter(g => g.weeks >= GAP_WEEKS);
  }
  /** What stands against a planting, worst first: the frost cuts it, its summer gap is in it, it follows its own family. */
  const against = t => (t.frost ? 4 : 0) + (t.r.blackoutDays > 0 ? 2 : 0) + (t.rotation ? 1 : 0);
  /**
   * Does what a planting gives (`y`, see given) rest on a yield of the grower's own? A product with a yield of its own does; the crop's own
   * line, and what is packed from it, rest on the crop's yield for the place the bed stands in. The library's starting figure is not one.
   */
  const ownYield = (eng, crop, variety, bed, y) => (y.by === 'thing' && !y.packed) || (eng.harvestFor(crop.id, variety).cells[eng.envOf(bed)] || {}).by !== 'default';
  /** The variety most is picked of on a row, of those still in use; undefined where its plantings name none. */
  const mostGrown = (eng, row) => (((row && row.varieties) || []).find(v => { const x = eng.variety(v.id); return x && x.active !== false && !x.deleted; }) || {}).id;
  /** What one planting gives, as the Forecast counts it: the row it gives to, with its weeks. Null where it gives none of it. */
  function givesOf(eng, p, r, key, use) {
    const alone = { ...eng, plan: { ...eng.plan, plantings: [p] }, calc: q => (q === p ? r : eng.calc(q)) };
    const model = F.build(alone, { year: planYear(eng), use }), rows = model.rows.filter(x => x.total > EPS), row = key ? rows.find(x => x.key === key) : rows.find(x => !x.thing) || rows[0];
    if (!row) return null;
    const weeks = weeksOf(model, row);
    return { row, weeks, units: row.total, week: usualWeek(weeks), picked: usualWeek(F.periods(model, 'week').map(c => ({ n: F.sum(row.picked, c.i0, c.i1) })).filter(c => c.n > EPS)), worth: key ? row.worth : rows.reduce((n, x) => n + x.worth, 0) };
  }
  /**
   * The days a planting gives something (`y`, see given): `first` and `last`, its own picking days or its product's, and `until`, the last day
   * that picking still serves: a crop cleared in one cut is all picked on the first day, and there after it only for as long as it keeps.
   */
  function daysOf(y, r) {
    const first = y.first || r.first, last = y.last || r.last;
    return { first, last, until: y.pattern === 'once' ? E.addDays(first, Math.max(1, Math.round((y.keep || 0) * 7)) - 1) : last };
  }
  /** A planting on offer, as every page reads it. `sow` is the day to sow, in trays or in the bed; `week` what it gives in a usual week. */
  const offered = (eng, kind, crop, x, gives, more = {}, days = daysOf(given(eng, { crop, thing: gives.row.thing || '' }, x.t.p, x.t.r), x.t.r)) => ({ kind, crop, varietyId: x.t.p.varietyId || '', bed: x.o.bed, garden: x.o.garden, opening: x.o, p: x.t.p, r: x.t.r, ft: x.t.r.physicalLength,
    sow: x.t.r.sow || x.t.r.field, plant: x.t.r.field, nursery: !!x.t.r.sow, firstPick: days.first, lastPick: days.last, week: gives.week, units: gives.units, unit: gives.row.unit, worth: gives.worth,
    frost: x.t.frost || null, summer: x.t.summer || null, rotation: !!x.t.rotation, ...more });
  /**
   * The last day one crop can go into an opening and still be picked from the first day of a gap: { t, y } (tryCrop's answer on that day, and what it gives), or
   * { y, miss: { by, why?, spare? } } where it cannot: 'past' (that day has gone by), 'held' (it does not fit there), 'late' (the bed opens
   * later), 'shut' (it is taken again before). Null where it never gives this row anything there. `days` keeps the day found for a garden.
   */
  function lastDay(eng, o, crop, variety, row, gap, days, today) {
    const weekEnd = E.addDays(F.monday(gap.from), 6), known = days.get(o.garden.id);
    let ideal = known || null, miss = null, y = null;
    for (let d = known ? known.plant : gap.from, n = 0; n < 500; d = E.addDays(d, -1), n++) {
      const p = { id: 'opening-probe', bedId: o.bed.id, cropId: crop.id, ...(variety ? { varietyId: variety } : {}), date: E.d2s(d) }, r = eng.evaluate(p);
      y = r && given(eng, { crop, thing: row.thing || '' }, p, r);
      if (!y || `${crop.id}|${y.unit}${y.thing ? '|' + y.thing : ''}` !== row.key) return null;
      const { first, until } = daysOf(y, r);
      if (first > gap.from) continue;
      if (until < (ideal && +d !== +ideal.plant ? weekEnd : gap.from)) break;   // sown this early it is over before the week is
      if (!ideal) days.set(o.garden.id, ideal = { plant: d, sow: r.sow || r.field });
      if (today && ideal.sow < today) { miss = { by: 'past' }; break; }
      if (d < o.from) { miss = miss || { by: 'late' }; break; }
      if (d > o.to) { miss = miss || { by: 'shut' }; continue; }
      const t = tryCrop(eng, o, crop, { varietyId: variety, date: E.d2s(d), today, inner: true });
      if (t.ok && t.r.harvestDays > 0 && y.units > 0) return { t, y };
      if (t.pastSow) break;   // earlier days have gone by, and the last one has not: what stood in the way of that one is the reason
      if (!miss || miss.by === 'shut') miss = { by: 'held', why: t.why || 'Nothing would be ready before the season ends', spare: t.spare == null ? -Infinity : t.spare };
    }
    return { y, miss: { by: 'shut', ...miss, day: ideal } };
  }
  /** The open beds that fill one gap of a crop's row, best first, or `why` there are none. Only beds open from end to end: a succession goes in by the bed. */
  function* bedsFor(eng, row, gap, ask) {
    const crop = eng.crop(row.cropId), variety = mostGrown(eng, row), beds = [], misses = [], days = new Map();
    if (!crop || !candidates(eng, false).includes(crop)) return { beds, why: `${row.name} is not a crop that is sown again through the season, so no sowing fills these weeks.` };
    const usual = F.sendShown(usualWeek(weeksOf(ask.model, row)), row.unit);
    for (const o of ask.openings) {
      if (!suits(eng, crop, o.bed)) continue;
      yield 0;
      const got = lastDay(eng, o, crop, variety, row, gap, days, ask.today);
      if (!got) continue;
      if (!ownYield(eng, crop, variety, o.bed, got.y)) { if (got.t) misses.push({ by: 'yield', o }); else if (got.miss.by === 'past') misses.push({ ...got.miss, o }); continue; }
      if (got.miss) { misses.push({ ...got.miss, o }); continue; }
      const { week } = givesOf(eng, got.t.p, got.t.r, row.key, ask.use);
      beds.push({ o, t: got.t, y: got.y, usual, week, adds: usual > 0 ? Math.min(week, usual) : week });
    }
    beds.sort((a, b) => against(a.t) - against(b.t) || (Math.abs(b.adds - a.adds) > EPS ? b.adds - a.adds : 0) || b.t.r.field - a.t.r.field);
    return { beds, crop, why: beds.length ? null : whyNone(crop, misses) };
  }
  /** Why no open bed fills a gap, in one sentence. */
  function whyNone(crop, misses) {
    const of = by => misses.filter(m => m.by === by), late = of('late'), day0 = m => day(m.day.plant);
    const held = of('held').sort((a, b) => b.spare - a.spare)[0];
    if (held) return `${held.o.garden.name} ${held.o.bed.bed}: ${held.why}.`;
    if (of('yield').length) return `No yield of its own is set for ${crop.name} where a bed is open then. Set it on Crops.`;
    if (late.length) return `No bed is open on ${day0(late[0])}, its last day to go in. The next opens ${day(late.reduce((a, m) => (m.o.from < a ? m.o.from : a), late[0].o.from))}.`;
    const shut = of('shut').find(m => m.day);
    if (shut) return `No bed is open on ${day0(shut)}, its last day to go in.`;
    const past = of('past');   // only where it has gone by for every bed: gardens can differ by days
    return past.length ? `Its last day to sow was ${day(past.reduce((a, m) => (m.day.sow > a ? m.day.sow : a), past[0].day.sow))}.` : `No bed is open that ${crop.name} can go in.`;
  }
  /** One of those beds as an offer: cut to the crop's usual week where the whole bed gives more. */
  function gapOffer(eng, row, crop, gap, x, ask) {
    if (x.offer) return x.offer;
    let t = x.t;
    if (x.usual > 0 && x.usual < x.week - EPS) {
      const { first, last } = daysOf(x.y, t.r), to = x.y.pattern === 'once' ? E.addDays(first, Math.max(7, Math.round((x.y.keep || 0) * 7)) - 1) : last;   // one cut serves a week at least
      const sized = sizeBedOptions(eng, { opening: x.o, cropId: crop.id, varietyId: t.p.varietyId, thing: row.thing, date: t.p.date, from: E.d2s(first), to: E.d2s(to), want: x.usual, targetMode: 'additional', use: ask.use, today: ask.today });
      const meet = sized.ok && sized.options.find(y => y.id === 'meet' && y.p);
      if (meet && meet.ft < x.o.length - EPS) t = { ...t, p: meet.p, r: meet.r };
    }
    return x.offer = offered(eng, 'gap', crop, { o: x.o, t }, givesOf(eng, t.p, t.r, row.key, ask.use), { row, gap });
  }
  /**
   * One crop as a whole bed, or `more.ft` of it, on the first day it can go into an opening and still be sown from today on, the weeks its
   * plants are raised counted: tryCrop's answer. Without `today`, the first day of the opening it can go in. A later day than the opening's
   * own is not one the grower asked for, so a crop the frost would leave nothing to pick of is not offered on it either.
   */
  function firstDay(eng, o, crop, varietyId, today, more = {}) {
    const on = parseToday(today), t = tryCrop(eng, o, crop, { ...more, varietyId, today: on });
    if (!t.pastSow) return t;
    const next = tryCrop(eng, o, crop, { ...more, varietyId, today: on, date: E.d2s(E.addDays(E.s2d(t.p.date), E.dayDiff(on, t.sow))) });
    return next.ok && !(next.r.harvestDays > 0) ? { ...next, ok: false, why: next.frost || 'Nothing would be ready before the season ends' } : next;
  }
  /**
   * The same for a crop offered to a grower who looks at an opening: one that has wholly gone by keeps its own first day, since what is
   * put in it writes down what was done.
   */
  function offerDay(eng, o, crop, varietyId, today, more) {
    const on = parseToday(today);
    return firstDay(eng, o, crop, varietyId, on && o.to < on ? undefined : on, more);
  }
  /** What earns most in one opening: every crop the farm grows, as a whole bed on the first day it can go in. */
  function* earners(eng, o, ask) {
    const out = [];
    for (const crop of candidates(eng)) {
      yield 0;
      if (!suits(eng, crop, o.bed)) continue;
      const rows = ask.model.rows.filter(r => r.cropId === crop.id), variety = mostGrown(eng, rows.find(r => !r.thing) || rows[0]);
      const t = firstDay(eng, o, crop, variety, ask.today);
      const gives = t.ok && t.r.harvestDays > 0 ? givesOf(eng, t.p, t.r, '', ask.use) : null;
      if (gives && gives.worth > 0 && ownYield(eng, crop, variety, o.bed, given(eng, { crop, thing: gives.row.thing || '' }, t.p, t.r))) out.push(offered(eng, 'earns', crop, { o, t }, gives));
    }
    return out;
  }
  /**
   * What would fill the weeks a crop has none (#1374). ask: { use = 'commercial', today?, bedId?, model? (the Forecast's), openings? }.
   * Gives { gaps, list }. `gaps` is every gap of the year: { row, crop, from, to, weeks, hidden, offer, why }, `offer` null where it is hidden
   * or no open bed fills it, and `why` says which. `list` is the offers, best first.
   *   - for the farm: each gap has its own bed, never one bed twice. The gap whose sowing earns most has the first pick;
   *   - for one bed (`bedId`): what could go in it, one or the other. What fills a gap first, by what it earns, then what earns most.
   * Changes nothing. It works a step at a time and yields between, so that a page can draw: its answer is what it returns.
   */
  function* fillGaps(eng, options = {}) {
    const use = options.use || 'commercial', model = options.model || F.build(eng, { year: planYear(eng), use });
    const all = options.openings || openings(eng, { empty: true, bedId: options.bedId });
    const ask = { use, model, today: parseToday(options.today), openings: all.filter(o => o.whole && (!options.bedId || o.bed.id === options.bedId) && (use === 'all' || F.useOfBed(eng, o.bed).personal === (use === 'personal'))) };
    const gaps = [], open = [];
    for (const row of model.rows) {
      if (row.group === 'micro' || !(row.total > EPS)) continue;   // live trays follow their weekly demand, not a bed
      for (const gap of emptyWeeks(eng, model, row)) {
        const g = { row, crop: eng.crop(row.cropId), ...gap, hidden: gapHidden(eng.plan, row, gap), offer: null, why: null };
        gaps.push(g);
        if (g.hidden) { g.why = 'Hidden on purpose.'; continue; }
        const found = yield* bedsFor(eng, row, gap, ask);
        g.why = found.why;
        if (found.beds.length) open.push({ g, gap, beds: found.beds });
      }
    }
    const list = [], taken = new Map(), offer = (x, bed) => gapOffer(eng, x.g.row, x.g.crop, x.gap, bed, ask);
    if (options.bedId) for (const x of open) list.push(x.g.offer = offer(x, x.beds[0]));
    else while (open.length) {
      let best = null;
      for (const x of open.slice()) {
        const bed = x.beds.find(b => !taken.has(b.o.bed.id));
        if (!bed) { x.g.why = `Every open bed it fits goes to a crop that earns more: ${[...new Set(x.beds.map(b => taken.get(b.o.bed.id)))].join(', ')}.`; open.splice(open.indexOf(x), 1); continue; }
        const got = offer(x, bed);
        if (!best || got.worth > best.got.worth + EPS) best = { x, got };
        yield 0;
      }
      if (!best) break;
      list.push(best.x.g.offer = best.got);
      taken.set(best.got.bed.id, best.x.g.row.name);
      open.splice(open.indexOf(best.x), 1);
    }
    list.sort((a, b) => b.worth - a.worth);
    if (options.bedId) {
      const more = [];
      for (const o of ask.openings) for (const x of yield* earners(eng, o, ask)) {
        if (list.some(y => y.crop.id === x.crop.id)) continue;
        const was = more.findIndex(y => y.crop.id === x.crop.id);
        if (was < 0) more.push(x); else if (against(x) < against(more[was]) || (against(x) === against(more[was]) && x.worth > more[was].worth)) more[was] = x;
      }
      list.push(...more.sort((a, b) => against(a) - against(b) || b.worth - a.worth));
    }
    return { gaps, list };
  }

  /**
   * More of a crop that gives less than it should: of the open beds with the least against them (frost, summer gap, its own
   * family before it), the one picked soonest, as an offer cut to `want` picked a week, or null where none takes it.
   * ask: { today, want, use = 'commercial', model? (the Forecast's), openings? }. Changes nothing.
   */
  function sowMore(eng, row, options) {
    const use = options.use || 'commercial', ask = { use, model: options.model || F.build(eng, { year: planYear(eng), use }), today: parseToday(options.today) }, crop = eng.crop(row.cropId), variety = mostGrown(eng, row);
    if (!crop || !candidates(eng, false).includes(crop)) return null;
    let best = null;
    for (const o of options.openings || openings(eng, { empty: true })) {
      if (!o.whole || !suits(eng, crop, o.bed) || (use !== 'all' && F.useOfBed(eng, o.bed).personal !== (use === 'personal'))) continue;
      const t = firstDay(eng, o, crop, variety, ask.today);
      if (!t.ok || !(t.r.harvestDays > 0)) continue;
      const y = given(eng, { crop, thing: row.thing || '' }, t.p, t.r), gives = y && givesOf(eng, t.p, t.r, row.key, use);
      if (!gives || !ownYield(eng, crop, variety, o.bed, y)) continue;
      const x = { o, t, week: gives.picked }, first = daysOf(y, t.r).first;
      if (!best || against(t) < against(best.x.t) || (against(t) === against(best.x.t) && (first < best.first || (+first === +best.first && x.week > best.x.week)))) best = { x, first };
    }
    if (!best) return null;
    // Cut by what is picked in a usual week. What is on hand of a crop that keeps builds up slowly and stays after: it says little about one week.
    const { o, week } = best.x, picks = t => { const gives = givesOf(eng, t.p, t.r, row.key, use); return gives && { ...gives, week: gives.picked }; };
    let t = best.x.t;
    for (let ft = Math.max(Rails.MIN_FT || 1, Math.ceil(o.length * options.want / week * 2 - EPS) / 2); options.want < week - EPS && ft < o.length - EPS; ft += 0.5) {
      const cut = tryCrop(eng, o, crop, { varietyId: variety, today: ask.today, date: best.x.t.p.date, ft }), gives = cut.ok && picks(cut);
      if (gives && gives.week >= options.want - EPS) { t = cut; break; }
    }
    return offered(eng, 'gap', crop, { o, t }, picks(t), { row, gap: null });
  }

  const MOVES = [-7, 7, -14, 14];   // days: a sowing is moved a week or two, the smaller move first
  const MOVED = 3;                  // sowings one offer moves
  const EVENER = 0.95;              // each of them takes a twentieth at least off the unevenness of the weeks
  const LOWER = 0.85;               // and together they bring the fullest week down by 15% at least
  const NEARBY = 21;                // days between two pickings of one crop that still belong to one stretch of it
  /**
   * What one planting's weeks would gain from another day (js/timelinecard.js). ask: { plantingId, today?, model? (the Forecast's), free? }.
   * `free` tells whether a planting's days are still a plan, with no work recorded; without it, nothing recorded and not yet sown is enough.
   * Gives { fill, spread }, each null where there is none:
   *   - fill: this planting a week or two sooner or later, where that ends a gap of the crop's (GAP_WEEKS), opens no other and makes none longer:
   *     { p, q, r, days, gap: { from, to }, left, none }, `left` the weeks of that gap that still have none, `none` all the crop's;
   *   - spread: up to three sowings of the crop, this one's stretch of picking, moved a week or two each, so that the same crop comes evenly:
   *     { moves: [{ p, was, q, r, days }], weeks: [{ from, was, now }], fullest: { was, now }, picked: { was, now } }, the weeks in order.
   * A move stays in its own bed, in ground that is free, brings no warning of season or frost that was not there and
   * goes no deeper into one that was, nor into the crop's summer gap, and gives no less.
   * Changes nothing. It yields between steps, as fillGaps does.
   */
  function* betterDays(eng, row, options) {
    const model = options.model || F.build(eng, { year: planYear(eng) }), today = parseToday(options.today), use = model.use || 'all', weeks = F.periods(model, 'week'), crop = eng.crop(row.cropId), none = { fill: null, spread: null };
    const weekly = x => weeks.map(c => F.sum(x.days, c.i0, c.i1)), gives = (q, r) => { const g = givesOf(eng, q, r, row.key, use); return g && { r, units: g.units, weeks: weekly(g.row) }; };
    const free = options.free || (p => !p.done && !p.workflow), me = eng.planting(options.plantingId), mine = me && eng.calc(me);
    if (!crop || !mine || mine.failed || !(mine.harvestDays > 0) || !eng.isSoilBed(mine.b)) return none;
    const total = weekly(row).map((n, i) => n - (row.carried ? F.sum(row.carried, weeks[i].i0, weeks[i].i1) : 0)), hot = weeks.map(c => eng.blackoutOverlapDays(crop, c.start, c.end, eng.variety(mostGrown(eng, row))) >= HOT_DAYS);
    const near = r => r.first <= E.addDays(mine.last, NEARBY) && r.last >= E.addDays(mine.first, -NEARBY), swap = (all, was, now) => all.map((n, i) => { const x = n - was[i] + now[i]; return x > EPS ? x : 0; });
    const can = [], stretch = [];   // the sowings that can move, and the weeks of every planting picked near this one, those that can't among them
    for (const p of eng.plan.plantings) {
      if (p.cropId !== crop.id) continue;
      const r = eng.calc(p);
      if (!r || r.failed || !(r.harvestDays > 0) || !near(r)) continue;
      const now = gives(p, r);
      if (!now) continue;
      stretch.push(now.weeks);   // with the weeks it keeps, where a crop is fullest after its last picking
      if (eng.standKey(p) || !free(p) || !eng.isSoilBed(r.b) || (r.sow || r.field) < today) continue;   // a stand is in the ground for years: its day is no sowing to move
      yield 0;
      const warned = eng.dateWarnings(p, r).map(w => w.k + w.side);
      // a warning the sowing already has may stay only where the move goes away from it: a late one sooner, an early one later
      const worse = (w, days) => !warned.includes(w.k + w.side) || !(['late', 'fall'].includes(w.side) ? days < 0 : ['early', 'spring'].includes(w.side) && days > 0);
      for (const days of MOVES) {
        const q = { ...p, date: E.d2s(E.addDays(E.s2d(p.date), days)) };
        delete q.sowOn;   // a sowing day set by hand belongs to the day in the bed it was set against
        const at = eng.fit(q);
        if (!at.ok || (at.r.sow || at.r.field) < today || eng.dateWarnings(q, at.r).some(w => worse(w, days)) || (at.r.blackoutDays || 0) > (r.blackoutDays || 0)) continue;
        const then = gives(q, at.r);
        if (then && then.units > now.units * 0.98) can.push({ p, was: r, q, r: at.r, days, now, then });
      }
    }
    // the weeks with none between the crop's first picking and its last, too hot ones apart, as runs of weeks: [[index, …], …]
    const runsOf = list => {
      const a = list.findIndex(n => n > EPS), z = list.findLastIndex(n => n > EPS), out = [];
      let run = null;
      for (let i = a + 1; i < z; i++) {
        if (list[i] > EPS || hot[i]) { run = null; continue; }
        if (!run) out.push(run = []);
        run.push(i);
      }
      return out;
    };
    const uneven = list => list.reduce((n, x) => n + x * x, 0), empty = list => runsOf(list).reduce((n, run) => n + run.length, 0), holes = empty(total);
    const gaps = list => runsOf(list).filter(run => run.length >= GAP_WEEKS), before = gaps(total);
    const widens = list => gaps(list).some(g => !before.some(run => g.every(i => run.includes(i))));   // a gap that was not there, or one grown longer
    let fill = null;
    for (const x of can) {
      if (x.p !== me) continue;
      const to = swap(total, x.now.weeks, x.then.weeks), still = gaps(to);
      if (still.length >= before.length || widens(to) || empty(to) >= (fill ? fill.none : holes)) continue;
      const gone = before.find(run => !still.some(g => g.some(i => run.includes(i)))), left = gone ? runsOf(to).flat().filter(i => gone.includes(i)).length : 0;
      if (gone) fill = { p: me, q: x.q, r: x.r, days: x.days, left, none: empty(to), gap: { from: weeks[gone[0]].start, to: weeks[gone[gone.length - 1]].end } };
    }
    const moves = [];
    let after = total;
    while (moves.length < MOVED) {
      let best = null;
      for (const x of can) {
        if (moves.some(m => m.p.bedId === x.p.bedId)) continue;
        const to = swap(after, x.now.weeks, x.then.weeks), n = uneven(to);
        if (n < uneven(after) * EVENER && empty(to) <= holes && !widens(to) && (!best || n < best.n - EPS)) best = { x, to, n };
      }
      if (!best) break;
      moves.push(best.x);
      after = best.to;
      yield 0;
    }
    const touched = weeks.map((c, i) => stretch.some(own => own[i] > EPS) || moves.some(x => x.then.weeks[i] > EPS));
    // the fullest week and the weeks with any of it, picked or kept, are read from every week drawn
    const first = touched.indexOf(true), last = touched.lastIndexOf(true), drawn = list => list.slice(first, last + 1), top = list => Math.max(0, ...drawn(list)), picked = list => drawn(list).filter(n => n > EPS).length;
    const spread = moves.length && top(after) <= top(total) * LOWER ? {
      moves: moves.map(({ p, was, q, r, days }) => ({ p, was, q, r, days })).sort((a, b) => a.r.first - b.r.first),
      weeks: weeks.slice(first, last + 1).map((c, i) => ({ from: c.start, was: total[first + i], now: after[first + i] })),
      fullest: { was: top(total), now: top(after) }, picked: { was: picked(total), now: picked(after) },
    } : null;
    return { fill, spread };
  }

  return { planRun, earliestFeasible, pastSowings, seedGone, sizeBedOptions, weeklyTarget, freeOn, spaceOut, runs, runPlantings, isRun, runGardens, runSource, NEAR, spaces, gardensFor, suits, openings, unheatedStart, candidates, tryCrop, firstDay, offerDay, fits, fitForPeriod, fillGaps, sowMore, betterDays, emptyWeeks, usualWeek, weeksOf, gapKey, gapHidden, benchRoom, seasonTrouble, frostNote, summerNote, seedStockFor, kindWord, unitOfKind, LIMIT,
    waiting, isWaiting, bare, landing, splits, homes, about, room, refSpace };
});

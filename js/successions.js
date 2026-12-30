/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — the Successions page: a succession of whole beds, planned and kept as one (E4, #90 section 9, #102, #148).
 * On the page a succession is the set and a planting each of its members (#148, build 2); in the code a kept succession is still a
 * run (lrfNext.runs, LRFSuccession.planRun) and a member a sowing of it.
 *
 *   In the plan   listed at the left: the succession being planned, and each the plan keeps. "New succession" starts one.
 *   01 What       the crop, its variety, and Plan by: Days apart (one whole bed every so many days, the days typed here),
 *                 Weekly amount (with weekly overplanting; the days apart are found) or Back to back (a set of beds, each planted again the
 *                 day it clears); then how long a planting holds its bed.
 *   02 When       whether the dates are for picking or for planting, the first and the last, and the spacing found.
 *   03 Where      the garden, its beds as squares a press leaves out, and the gardens with room to go on to.
 *   What it would plant   a bar a week: this succession on top of what the plan already gives of the crop (Weekly amount: the
 *                 succession alone against the amount wanted); the dates no bed takes, said once with what would give them one;
 *                 then one row a bed, its plantings drawn as the Timeline draws them, and Sow, Plant and First pick one line a
 *                 planting. A planting's bar leaves it out. "Add N plantings" adds the succession as one step with one Undo.
 *   A kept succession   opens to the same rows, its plantings solid, each opening the planting. "Remove succession" takes its
 *                 record out and keeps its plantings as plain plantings, unless asked to take them too; one Undo puts it back.
 *
 * Every figure is the solver's (LRFSuccession.planRun), which asks the engine and the forecast for each: nothing here works a
 * figure out. Desktop only: a phone shows Tasks. Ways in, ready filled: a bed or an opening, a crop in the library, a planting,
 * and a week of a crop on the Forecast (App.openAhead({ mode: 'succession', … })).
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, S = root.LRFSuccession, F = root.LRFForecast, T = root.LRFThumbs;
  const { h, clear, add, num, day } = UI;
  const $ = UI.$;
  const plural = (n, one, many) => `${num(n)} ${n === 1 ? one : many || (one === 'bench' ? 'benches' : one + 's')}`;
  const lower = c => String((c && c.name) || 'crop').toLowerCase();
  const iso = d => (E.validDate(d) ? E.d2s(d) : '');

  // ── what is on the page ──
  // D: the run being planned, as the solver is asked it. pick: what the main part shows, 'draft' or a kept run's id.
  // answer: the one answer to the last action taken here (Add, Remove), with its Undo. shown: the run being planned is drawn on
  // the Timeline as ghosts, after "See them on the Timeline", until it is added, cancelled or opened here again.
  // by: 'beds' (Days apart), 'amount' (Weekly amount) or 'refill' (Back to back: `beds` of them, first planted `gap` days apart unless `even`)
  // out: the beds of the garden the grower left out (sent as the garden's other beds, bedIds); cleared when the garden changes
  const D = { cropId: '', varietyId: '', thing: '', by: 'amount', want: '', margin: 0, every: 14, datesFor: 'picking', from: '', to: '', gardenId: '', kind: 'bed', sourceId: '', then: [], drop: [], out: [], fresh: true, beds: '', bedsHand: false, even: true, gap: '', alreadyStarted: false, askedWindow: null,
    // on the Map: first is the bed it was begun from, taken before the others; moved gives plantings, by number, a bed and a day of their own; less counts what the plan already gives of the crop
    first: '', moved: {}, less: false };
  // planning: a succession is being planned (the page opened on one, or New succession); after Add or Cancel none is, until New succession.
  // menu: the number of the planting whose bar was pressed, its one choice open; allGardens: every garden listed under "If it runs out of room"
  const UI_STATE = { pick: 'draft', answer: null, shown: false, removeAll: false, planning: true, menu: null, allGardens: false, sizeOpen: false, sizePick: null, sizeMargin: null, sizeMode: 'additional' };
  let dirty = true;

  /** Bench sowings are repeated from a manual planting. Nursery demand owns its automatic batches. */
  function plans(eng, crop, planting) {
    if (!crop || eng.isCoverCrop(crop) || eng.isPerennial(crop) || planting?.established || planting?.liveTray) return false;
    const sh = App.shows(eng);
    if (planting && (!sh.planting(planting) || !eng.calc(planting))) return false;
    if (crop.micro) return !!planting && S.suits(eng, crop, eng.bedOf(planting.bedId));
    if (!(+crop.dtm > 0)) return false;
    return planting ? S.suits(eng, crop, eng.bedOf(planting.bedId)) : eng.plan.beds.some(b => sh.bed(b) && S.suits(eng, crop, b) && (crop.material !== 'bulb' || eng.isCt(b)));
  }
  function runShown(run) {
    const sh = App.shows();
    if (sh.all) return true;
    const kind = run && run.kind;
    if (kind === 'tower') return sh.towers;
    if (kind === 'crate' || kind === 'crates' || kind === 'containers') return sh.crates;
    const g = run && run.gardenId && App.state.plan.gardens.find(x => x.id === run.gardenId);
    if (g && !sh.garden(g)) return false;
    const list = S.runPlantings(App.state.plan, run.id);
    return !list.length || list.some(p => sh.planting(p));
  }
  const crops = (eng, source) => eng.crops().filter(c => plans(eng, c, source && source.cropId === c.id ? source : null));
  const spaceName = kind => S.kindWord[kind] || 'bed';
  const sowingName = kind => ({ bed: 'whole bed', tower: 'whole tower', containers: 'whole group', bench: 'bench place' })[kind] || 'whole bed';
  const blockName = () => D.kind === 'containers' && D.sourceId ? 'block of containers' : sowingName(D.kind);
  const sourceOf = eng => D.sourceId ? eng.planting(D.sourceId) : null;
  const backToBack = (n, kind) => `${plural(n, spaceName(kind))}, back to back`;
  const canStartHere = (eng, bed) => !!bed && !eng.isPool(bed) && (!eng.isRack(bed) || eng.plantingsIn(bed.id).some(p => plans(eng, eng.crop(p.cropId), p)));
  const thingsFor = (eng, cropId) => (eng.thingsOf ? eng.thingsOf(cropId) : []).filter(t => t.counts && (t.from !== 'place' || App.shows(eng).env(t.place)));
  const groupOf = (crop, unit) => F.groupOf(crop, unit, (App.state.plan.lrfNext || {}).groups);
  const word = (n, crop, unit) => F.unitWord(n, unit, groupOf(crop, unit)) || unit || 'each';
  /** The unit an amount of a run is in: the thing it is of, where it is of another thing the crop sells, else the crop's (or the variety's) own. */
  const unitFor = (eng, crop, thingId, varietyId) => { const t = thingId ? thingsFor(eng, crop.id).find(x => x.id === thingId) : null; return t ? t.unit : eng.unitOf(crop, varietyId ? eng.variety(varietyId) : undefined); };
  /** The gardens and kinds of space this crop can go in, in the farm's order. */
  // Towers or Crates and containers off in Features (#355): their gardens and kinds of space are not offered for a new run
  const offered = (eng, g) => { const v = App.shows(eng); return v.garden(g.garden) && (g.kind !== 'tower' || v.towers) && (g.kind !== 'containers' || v.crates); };
  const bedGardens = (eng, crop) => S.runGardens(eng, crop).filter(g => (crop.material !== 'bulb' || g.kind === 'containers') && offered(eng, g));
  function selectGarden(eng, crop, selected, planting) {
    D.gardenId = selected?.garden.id || '';
    D.kind = selected?.kind || 'bed';
    const source = planting && D.kind !== 'bed' && eng.spaceKind(eng.bedOf(planting.bedId)) === D.kind ? planting : S.runSource(eng, crop.id, D.varietyId, D.kind);
    D.sourceId = source?.id || '';
    const allowed = new Set(bedGardens(eng, crop).filter(g => g.kind === D.kind).map(g => g.garden.id));
    D.then = D.then.filter(id => id !== D.gardenId && allowed.has(id));
    D.out = [];   // the beds left out were of the garden before
    D.first = '';
    if (D.kind === 'bench' || (D.kind !== 'bed' && D.by === 'refill')) D.by = 'beds';
    D.bedsHand = false;   // the number of beds Back to back starts from follows the garden until it is typed
  }
  /** The spaces of the garden chosen that this crop can go in, in the order the solver takes them. */
  const gardenSpaces = (eng, crop) => D.gardenId && crop ? S.spaces(eng, crop, [D.gardenId]).filter(b => eng.spaceKind(b) === D.kind) : [];
  /**
   * The garden's beds less those left out, in their order; none while none is left out (the garden is then sent whole). One begun from a bed
   * takes that bed first, then the beds after it, then the ones before. A bed left out of a garden it would go on to names that garden's beds too.
   */
  function bedIdsAsked() {
    if (!D.out.length && !D.first) return [];
    const eng = App.seenEngine(), crop = eng.crop(D.cropId), beds = gardenSpaces(eng, crop), at = Math.max(0, beds.findIndex(b => b.id === D.first)), on = crop ? D.then.flatMap(id => S.spaces(eng, crop, [id]).filter(b => eng.spaceKind(b) === D.kind)) : [];
    return [...beds.slice(at), ...beds.slice(0, at), ...(on.some(b => D.out.includes(b.id)) ? on : [])].filter(b => !D.out.includes(b.id)).map(b => b.id);
  }
  /** Calendar day used to guard unsown replacements on the Successions page. */
  const draftToday = () => (App.today ? App.today() : E.d2s(new Date()));
  /** The input the solver is given for the succession being planned. */
  function ask() {
    const gardenIds = D.gardenId ? [D.gardenId] : [], bedIds = bedIdsAsked(), timing = { today: draftToday(), alreadyStarted: !!D.alreadyStarted };
    if (D.by === 'refill') return { cropId: D.cropId, kind: D.kind, varietyId: D.varietyId || undefined, by: 'beds', reach: 'refill', beds: +D.beds, ...(D.even ? {} : { every: +D.gap }),
      datesFor: D.datesFor, from: D.from, to: D.to, wholeBeds: true, gardenIds, bedIds, then: D.then.slice(), drop: [], ...timing };
    const by = D.by === 'beds' ? 'beds' : 'amount';
    return { cropId: D.cropId, kind: D.kind, sourceId: D.sourceId || undefined, varietyId: D.varietyId || undefined, thing: by === 'amount' && D.thing ? D.thing : undefined, by, ...(by === 'amount' ? { want: +D.want, margin: +D.margin || 0 } : { every: +D.every }),
      datesFor: D.datesFor, from: D.from, to: D.to, reach: 'spacing', wholeBeds: true, gardenIds, bedIds, then: D.then.slice(), drop: D.drop.slice(), ...timing };
  }
  /**
   * Back to back starts from the beds of the garden a planting could go into on the first date, until a number is typed. Settled
   * before anything of the page is drawn, so that the runs at the left, the heading and the fields say the same number.
   */
  function settle(eng) {
    if (D.by === 'refill' && !D.bedsHand && eng.crop(D.cropId)) D.beds = String(Math.max(1, S.freeOn(eng, { cropId: D.cropId, kind: D.kind, varietyId: D.varietyId || undefined, datesFor: D.datesFor, from: D.from, gardenIds: D.gardenId ? [D.gardenId] : [], bedIds: bedIdsAsked(), today: draftToday(), alreadyStarted: !!D.alreadyStarted })));
  }
  // the run worked out for the page as it stands, kept until the page or the plan changes
  let memo = { eng: null, key: '', result: null };
  function current() {
    const eng = App.seenEngine();
    if (!eng.crop(D.cropId)) return null;
    settle(eng);
    const input = ask(), key = JSON.stringify([input, D.less]);
    if (memo.eng !== eng || memo.key !== key) memo = { eng, key, result: withPlanned(eng, input), spaced: undefined, moved: '', set: null };
    const moved = JSON.stringify([D.moved, D.out]);
    if (!Object.keys(D.moved).length) return memo.result;
    if (memo.moved !== moved) Object.assign(memo, { moved, set: byHand(eng, memo.result) });
    return memo.set;
  }
  /** What the plan already gives of the crop counts toward the weekly amount, where the grower asks for that: only the rest is planned. */
  function withPlanned(eng, input) {
    const all = S.planRun(eng, input), have = D.less && input.by === 'amount' && all.average ? all.average.have : 0;
    if (!(have > 1e-9)) return all;
    const rest = input.want - have / S.weeklyTarget(1, input.margin);
    return rest > 1e-6 ? S.planRun(eng, { ...input, want: rest }) : { error: 'What is already planned gives that much. Ask for more, or do not count it.', given: true };
  }
  /** One planting of the crop in one bed, set out on one day: { sowing }, or { why } where it can't stand there. */
  function single(eng, bedId, date) {
    const x = S.planRun(eng, { cropId: D.cropId, kind: D.kind, sourceId: D.sourceId || undefined, varietyId: D.varietyId || undefined, ...(D.by === 'amount' && D.thing ? { thing: D.thing, by: 'amount', want: 1 } : { by: 'beds' }), every: 366, datesFor: 'planting', from: date, to: date, reach: 'spacing', wholeBeds: true, gardenIds: [], bedIds: [bedId], then: [], drop: [], today: draftToday(), alreadyStarted: !!D.alreadyStarted });
    const off = !x.error && !x.sowings.length && x.unplaced[0];
    return x.error ? { why: x.error } : x.sowings.length ? { sowing: x.sowings[0] } : { why: off && off.pastSow ? 'It would have to be sown before today.' : (off && App.nurseryWord(off.why)) || 'It can’t stand there on that day.' };
  }
  /** Only so many feet of its bed, for a planting set to that by hand. */
  function cut(eng, x, ft) {
    if (!(ft > 0) || !(ft < eng.capOf(x.bed) - 0.01)) return x;
    const p = { ...x.p, ft }, r = eng.calc(p);
    return r ? { ...x, p, r, units: x.units * ft / eng.capOf(x.bed) } : x;
  }
  const together = (a, b) => a.bed.id === b.bed.id && a.plant <= b.through && b.plant <= a.through;
  /** What the draft would come to planned another way. The draft stays as it is. */
  function peek(change) {
    const was = { ...D }, eng = App.seenEngine();
    try {
      Object.assign(D, change);
      settle(eng);
      return withPlanned(eng, ask());
    } finally {
      Object.assign(D, was);
    }
  }
  /**
   * The succession with the plantings the grower has given a bed and a day by hand. They are held against each other where they end up, so that
   * one may take the ground another has left. One that can't stand there any more, or whose bed is left out, stays where the spacing puts it.
   */
  function byHand(eng, result) {
    if (!result || result.error) return result;
    const placed = new Map();
    for (const x of result.sowings) {
      const to = D.moved[x.n], { sowing } = to && !D.out.includes(to.bedId) ? single(eng, to.bedId, to.date) : {};
      if (sowing) placed.set(x.n, cut(eng, { ...x, ...sowing, n: x.n, p: { ...sowing.p, id: x.p.id, run: x.p.run } }, to.ft));
    }
    const standing = () => result.sowings.map(x => placed.get(x.n) || x);
    for (let off = true; off;) {
      const all = standing();
      off = all.find(x => placed.has(x.n) && all.some(y => y !== x && together(x, y)));
      if (off) placed.delete(off.n);
    }
    const sowings = standing();
    const lanes = [];
    for (const x of sowings) {
      const lane = lanes.find(l => l.bed.id === x.bed.id);
      if (lane) lane.sowings.push(x);
      else lanes.push({ bed: x.bed, garden: x.garden, then: x.then, sowings: [x] });
    }
    return { ...result, sowings, lanes };
  }
  /** A planting of the draft given another bed, another day or fewer feet. '' when it stands there; else why not, in words. */
  function setByHand(n, { bedId, date, ft }) {
    const eng = App.seenEngine(), result = current(), x = result && !result.error && result.sowings.find(q => q.n === n);
    if (!x) return 'It is not in the succession any more.';
    const had = D.moved[n] || {}, to = { bedId: bedId || x.bed.id, date: date || iso(x.plant), ft: ft || (bedId ? 0 : had.ft) || 0 }, { sowing, why } = single(eng, to.bedId, to.date);
    if (!sowing) return why;
    const other = result.sowings.find(q => q !== x && together(q, sowing));
    if (other) return `Planting ${num(other.n)} of this succession stands there then.`;
    D.moved = { ...D.moved, [n]: to };
    return '';
  }
  /** Days apart with dates no bed takes: the closest spacing, from the one typed, at which every date finds one (the solver's; null where none to 366 does). Kept with the result. */
  function spacedOut() {
    if (memo.spaced === undefined) memo.spaced = S.spaceOut(App.seenEngine(), ask());
    return memo.spaced;
  }
  // how many whole spaces each garden of this kind has free for a planting on the first date, worked out once for a crop, variety and day
  let roomMemo = { eng: null, key: '', free: null };
  function freeByGarden(eng, crop) {
    const today = draftToday(), started = !!D.alreadyStarted;
    const key = JSON.stringify([crop.id, D.varietyId, D.sourceId, D.kind, D.from, D.datesFor, today, started]);
    if (roomMemo.eng !== eng || roomMemo.key !== key) {
      const free = new Map();
      for (const g of bedGardens(eng, crop)) if (g.kind === D.kind) free.set(g.garden.id, S.freeOn(eng, { cropId: crop.id, kind: D.kind, sourceId: D.sourceId || undefined, varietyId: D.varietyId || undefined, datesFor: D.datesFor, from: D.from, gardenIds: [g.garden.id], today, alreadyStarted: started }));
      roomMemo = { eng, key, free };
    }
    return roomMemo.free;
  }

  // ── starting a succession from what it was opened on ──
  /** The first day a crop could go into the garden's ground: the planning date, or the first field date there, whichever is later. */
  function firstDay(eng, crop, gardenId) {
    const bed = S.spaces(eng, crop, [gardenId]).find(b => eng.spaceKind(b) === D.kind), year = App.planYear();
    const floors = bed ? [eng.firstFieldDate(crop, bed, year), eng.fieldPlantingWindow(bed, year).from].filter(E.validDate) : [];
    const d = new Date(Math.max(+App.state.date, +new Date(year, 0, 1), ...floors.map(x => +x)));
    return d.getFullYear() > year ? new Date(year, 11, 31) : d;
  }
  /** A round figure to start the amount on: what one bed gives in the days it is picked, a week. */
  const round = n => (!(n > 0) ? 1 : n >= 20 ? Math.round(n / 5) * 5 : n >= 2 ? Math.round(n) : Math.max(0.1, Math.round(n * 10) / 10));
  /**
   * Fill the page from what it was opened on: { cropId?, varietyId?, sourceId?, bedId?, gardenId?, from?, by?, thing? }. A planting
   * gives its crop, variety and garden, and the run starts after it; a bed or an opening its garden and day; a week on the Forecast
   * its crop, by amount, from that week. Whatever is not given is the farm's own: a crop it grows, the first garden it can go in.
   */
  function seed(focus) {
    const eng = App.seenEngine(), year = App.planYear();
    let source = focus.sourceId ? eng.planting(focus.sourceId) : null;
    const bed = focus.bedId ? eng.bedOf(focus.bedId) : source ? eng.bedOf(source.bedId) : null;
    const here = bed ? eng.plantingsIn(bed.id).filter(p => eng.calc(p)).sort((a, b) => eng.calc(b).field - eng.calc(a).field) : [];
    if (!source && bed && eng.isRack(bed)) source = here.find(p => plans(eng, eng.crop(p.cropId), p));
    const list = crops(eng, source), ok = c => !!c && list.includes(c) && (!bed || S.suits(eng, c, bed)) && (!bed || c.material !== 'bulb' || eng.isCt(bed));
    const used = new Set(eng.plan.plantings.map(p => p.cropId));
    let crop = eng.crop(source ? source.cropId : focus.cropId);
    if (!ok(crop) && bed) crop = here.map(p => eng.crop(p.cropId)).find(ok);
    if (!ok(crop)) {
      const inGarden = c => ok(c) && (!focus.gardenId || bedGardens(eng, c).some(g => g.garden.id === focus.gardenId));
      crop = [eng.crop(D.cropId), list.find(c => used.has(c.id) && inGarden(c)), list.find(inGarden)].find(inGarden) || list.find(ok);
    }
    Object.assign(D, { cropId: crop ? crop.id : '', varietyId: '', thing: '', by: focus.by === 'beds' ? 'beds' : 'amount', drop: [], out: [], then: [], fresh: false, gardenHand: false, first: '', moved: {}, alreadyStarted: false, askedWindow: null });
    if (!crop) return;
    if (source && source.varietyId) D.varietyId = source.varietyId;
    else if (focus.varietyId && eng.varietiesOf(crop.id).some(v => v.id === focus.varietyId)) D.varietyId = focus.varietyId;
    if (focus.thing && thingsFor(eng, crop.id).some(t => t.id === focus.thing)) D.thing = focus.thing;
    const gardens = bedGardens(eng, crop);
    const selected = (bed && gardens.find(g => g.garden.id === bed.gardenId && g.kind === eng.spaceKind(bed))) ||
      gardens.find(g => g.garden.id === focus.gardenId && g.kind === 'bed') ||
      gardens.find(g => g.garden.id === focus.gardenId && g.planted) || gardens.find(g => g.garden.id === focus.gardenId) ||
      gardens.find(g => g.planted && g.garden.type === 'field' && g.kind === 'bed') ||
      gardens.find(g => g.planted) || gardens[0];
    selectGarden(eng, crop, selected, source);
    const garden = D.gardenId, r = source ? eng.calc(source) : null;
    const hw = D.kind === 'tower' ? 7 : Math.max(7, Math.min(28, +crop.hw || 14));
    D.every = hw;
    // a planting or a bed: the run's days are planting days, from the day asked (or after the planting); a week on the Forecast:
    // picking days from that week; else picking days, from the first a bed could give
    if (focus.from && focus.to && E.validDate(E.s2d(focus.from)) && E.validDate(E.s2d(focus.to))) {
      // A Forecast period is the grower's selection, even when every candidate space is too late for it.
      D.datesFor = D.kind === 'bench' ? 'planting' : 'picking'; D.from = focus.from; D.to = focus.to;
    }
    else if (source && r && !focus.bedId) { D.by = 'beds'; D.datesFor = 'planting'; D.from = iso(E.addDays(r.field, hw)); D.to = iso(E.addDays(r.field, hw * 4)); }
    else if (focus.bedId || focus.gardenId) { D.datesFor = 'planting'; D.by = focus.by === 'amount' && D.kind !== 'bench' ? 'amount' : 'beds'; const f = E.validDate(E.s2d(focus.from)) ? E.s2d(focus.from) : firstDay(eng, crop, garden); D.from = iso(f); D.to = iso(E.addDays(f, hw * 3)); }
    else {
      D.datesFor = 'picking';
      const start = firstDay(eng, crop, garden), probe = S.planRun(eng, { cropId: crop.id, kind: D.kind, sourceId: D.sourceId || undefined, varietyId: D.varietyId || undefined, by: 'beds', every: 7, datesFor: 'planting', from: iso(start), to: iso(start), gardenIds: garden ? [garden] : [] });
      const soonest0 = probe && !probe.error && probe.sowings[0] ? probe.sowings[0].firstPick : E.addDays(start, +crop.dtm || 60);
      const early = S.earliestFeasible(eng, { cropId: crop.id, kind: D.kind, sourceId: D.sourceId || undefined, varietyId: D.varietyId || undefined, gardenIds: garden ? [garden] : [], from: iso(start), to: `${year}-12-31` }, draftToday());
      const soonest = early && early.firstPick > soonest0 ? early.firstPick : soonest0;
      const asked = E.validDate(E.s2d(focus.from)) && E.s2d(focus.from).getFullYear() === year ? E.s2d(focus.from) : null;
      const a = asked && asked > soonest ? asked : soonest, last = new Date(year, 11, 31);
      // a crop first picked only after the plan's year (one that stands over the winter): its days are planting days, and it is
      // planned by beds, since no week of the year is picked to plan an amount for
      if (a > last) { D.datesFor = 'planting'; if (focus.by !== 'amount') D.by = 'beds'; D.from = iso(start); D.to = iso(E.addDays(start, hw * 3) > last ? last : E.addDays(start, hw * 3)); }
      else { D.from = iso(a); D.to = iso(E.addDays(a, 55) > last ? last : E.addDays(a, 55)); }
    }
    // a crop on a yield nobody has checked plans no amount: unless asked for one, it opens by beds, which it can be planned by
    if (D.by === 'amount' && focus.by !== 'amount' && (eng.harvestFor(crop.id).open || {}).yield) D.by = 'beds';
    if (D.by === 'amount') D.want = focus.want > 0 ? String(focus.want) : String(round(wantedFor(eng, crop)));
  }
  /** What to start the amount on: the crop's ordinary week where the plan already gives it, else what one bed gives in a week of its picking. */
  function wantedFor(eng, crop) {
    const m = root.LRFHarvestView ? root.LRFHarvestView.model('commercial') : F.build(eng, { year: App.planYear(), use: 'commercial' });
    const unit = unitFor(eng, crop, D.thing, D.varietyId), rows = m.rows.filter(r => r.cropId === crop.id && r.unit === unit && (r.thing || '') === D.thing && r.total > 0), s = rows.length ? F.season(m, rows) : null;
    if (s) return rows.reduce((n, r) => n + F.sum(r.days, s.i0, s.i1), 0) / Math.max(1, F.periods(m, 'week', s.i0, s.i1).length);
    // one bed's sowing, read as the thing asked for where it is another thing the crop sells (a run is only of a thing to an amount)
    const probe = S.planRun(eng, { cropId: crop.id, kind: D.kind, sourceId: D.sourceId || undefined, varietyId: D.varietyId || undefined, ...(D.thing ? { thing: D.thing, by: 'amount', want: 1 } : { by: 'beds' }), every: 7, datesFor: 'planting', from: D.from || iso(App.state.date), to: D.from || iso(App.state.date), gardenIds: D.gardenId ? [D.gardenId] : [] });
    const first = probe && !probe.error && probe.sowings[0];
    return first ? first.units * 7 / Math.max(7, E.dayDiff(first.lastPick, first.firstPick) + 1) : 10;
  }
  /**
   * Another crop on the same page: the dates and the way it is planned are kept. A garden the grower picked is kept while its kind of
   * space can grow the new crop; otherwise, and where nobody picked one, the garden is the crop's own, as a new run would choose it
   * (lettuce left on a crate yard it had been chosen for planned 270 heads a week, every day).
   */
  function changeCrop(id) {
    const eng = App.seenEngine(), crop = eng.crop(id);
    if (!crop) return;
    const keep = { by: D.by, datesFor: D.datesFor, from: D.from, to: D.to, every: D.every, gardenId: D.gardenId, kind: D.kind, then: D.then };
    Object.assign(D, { cropId: id, varietyId: '', thing: '', drop: [], moved: {}, alreadyStarted: false, askedWindow: null });
    const gardens = bedGardens(eng, crop), was = gardens.find(g => g.garden.id === keep.gardenId && g.kind === keep.kind);
    // a garden picked by hand stays wherever its kind of space can grow the new crop; one nobody picked is chosen afresh for it
    const suits = was && D.gardenHand;
    selectGarden(eng, crop, (suits ? was : null) || gardens.find(g => g.planted && g.garden.type === 'field' && g.kind === 'bed') || gardens.find(g => g.planted) ||
      gardens.find(g => g.garden.type === 'field' && g.kind === 'bed') || gardens[0]);
    if (!suits) D.gardenHand = false;   // a garden chosen for the crop by the planner is not one the grower picked
    if (D.by === 'amount') D.want = String(round(wantedFor(eng, crop)));
  }

  // ── opening the page ──
  /**
   * Plan a succession, filled in from what it was opened on (see seed). One of whole beds is planned on the Map, over its garden
   * (js/mapsuccession.js); towers, containers and bench trays have no picture of their own there, and are planned on this page.
   */
  function open(focus) {
    if (!App.state.ready || !begin(focus)) return;
    if (D.kind === 'bed' && D.cropId && root.LRFMapPage && roomOnMap() && focus && (focus.cropId || focus.sourceId || focus.bedId)) onMap(acts => acts.succession(focus)).then(ok => ok || !onScreen() || show());
    else show();
  }
  /** Whether a garden, its weeks and the panel stand beside each other: on a phone they are pages of their own, in a narrow window of the full planner they don't fit. */
  const roomOnMap = () => document.body.classList.contains('phone') || root.innerWidth >= 760;
  /** Whether the Map is still the page in sight: a grower who has gone on to another page meanwhile is not brought back. */
  const onScreen = () => $('mapPage').getClientRects().length > 0;
  /** The Map opened, and something done on it once every garden stands. On a phone it is one of the phone's own pages. */
  async function onMap(act) {
    if (document.body.classList.contains('phone')) root.LRFSowView.openPage('map');
    else App.setView('map');
    return await root.LRFMapPage.whenReady() && onScreen() && act(root.LRFMapPage.acts());
  }
  /** A new draft from what was pressed. False, and said, for a crop that no succession can be planned of. */
  function begin(focus) {
    const f = focus || {}, eng = App.seenEngine(), from = f.sourceId ? eng.planting(f.sourceId) : null, asked = eng.crop(from ? from.cropId : f.cropId);
    if (asked && !plans(eng, asked, from)) { UI.toast(asked.micro ? `${asked.name} is planned from weekly demand${App.feature('nursery') ? ', under Live trays in the Nursery view' : ''}.` : `${asked.name} has no harvest to plan a succession by.`); return false; }
    startDraft(asked || from || f.bedId || f.gardenId ? f : null);
    return true;
  }
  /** The successions the plan keeps, on the Map. */
  const seeOnMap = id => onMap(acts => acts.successions(id));
  /** This page, on a new draft. */
  function page(focus) { if (App.state.ready && begin(focus)) show(); }
  function show() {
    if (document.body.classList.contains('phone')) root.LRFSowView.leavePhone();   // it is a page of the full planner
    App.setView('succession');
    render();
    const view = $('suWrap') && $('suWrap').parentElement;
    if (view) view.scrollTop = 0;   // a run opened from elsewhere is read from its head
  }
  /** What the run being planned would add, for the Timeline to draw as ghosts: only after "See them on the Timeline". */
  function ghosts() {
    if (!UI_STATE.shown || UI_STATE.pick !== 'draft' || !App.state.ready) return null;
    const r = current();
    return r && !r.error ? { placed: r.sowings.map(x => ({ p: x.p, r: x.r, bed: x.bed })), held: [], named: [] } : null;
  }

  // ── the parts of the page ──
  /** A defined term behind "?" beside its control, the term in bold. */
  const term = (name, text) => UI.help(() => h('p', h('b', name), ' ', text), null, null, { label: `What “${name}” means` });
  const fld = (label, control, extra) => h('label.fld', h('span', label, extra || null), control);
  const set = change => {
    if (!Object.hasOwn(change, 'askedWindow') && ('from' in change || 'to' in change || 'datesFor' in change || 'alreadyStarted' in change || 'gardenId' in change || 'cropId' in change)) D.askedWindow = null;
    Object.assign(D, change); UI_STATE.menu = null; UI_STATE.sizePick = null; render();
  };
  const seg = (name, data, value, options, onpick) => h('div.seg', { role: 'group', 'aria-label': name, dataset: data },
    options.map(([v, text, title]) => h('button', { type: 'button', 'aria-pressed': String(value === v), title: title || null, dataset: { hook: 'succ-choice', value: v }, onclick: () => { if (value !== v) onpick(v); } }, text)));
  // typed, a date is taken on Enter or on leaving the field (UI.dateTyped): drawing the page again at each key took the field away mid-date
  const dateBox = (id, data, value, onset) => UI.dateTyped(h('input', { type: 'date', id, value, dataset: data }), v => { if (E.validDate(E.s2d(v))) onset(v); else render(); });
  const cardOf = (n, title, ...body) => h('section.su-card', { dataset: { hook: 'succ-card' }, 'aria-label': title }, h('header.su-card-head', h('span.su-num', n), h('h3', UI.units(title))), ...body);

  /** How long one planting holds its space, as the solver works it out: said under Plan by in every way of planning. */
  const holdLine = result => result && !result.error && result.hold ? h('p.su-line', { dataset: { hook: 'succ-hold' } },
    `A planting holds its ${spaceName(D.kind)} ${plural(result.hold.days, 'day')}: ${num(result.hold.grow)} growing, ${num(result.hold.pick)} picking, ${num(result.hold.turn)} turnover.`) : null;
  /** 01 What and how much */
  function whatCard(eng, crop, result) {
    const list = crops(eng, sourceOf(eng)), mine = new Set(S.candidates(eng, true).map(c => c.id)), v = eng.variety(D.varietyId), unit = result && !result.error && result.totals ? result.totals.unit : unitFor(eng, crop, D.thing, D.varietyId), sold = thingsFor(eng, crop.id);
    const cropSel = h('select', { id: 'suCrop', dataset: { hook: 'succ-crop' }, onchange: e => { changeCrop(e.target.value); render(); } },
      h('optgroup', { label: 'Crops you grow' }, list.filter(c => mine.has(c.id)).map(c => h('option', { value: c.id, selected: c.id === crop.id }, c.name))),
      h('optgroup', { label: 'Every other crop' }, list.filter(c => !mine.has(c.id)).map(c => h('option', { value: c.id, selected: c.id === crop.id }, c.name))));
    const varSel = h('select', { id: 'suVariety', dataset: { hook: 'succ-variety' }, onchange: e => {
      D.varietyId = e.target.value;
      const source = (!D.varietyId && sourceOf(eng)) || S.runSource(eng, crop.id, D.varietyId, D.kind);
      D.sourceId = D.kind === 'bench' ? D.sourceId : source?.id || '';
      set({ drop: [] });
    }, disabled: D.kind === 'bench' }, h('option', { value: '' }, 'No variety chosen'), eng.varietiesOf(crop.id).map(x => h('option', { value: x.id, selected: x.id === D.varietyId }, x.name)));
    const photo = T.el({ varietyId: D.varietyId || undefined, cropId: crop.id, color: eng.cropColor(crop), label: (v && v.name) || crop.name, size: 40, cls: 'su-photo' });
    photo.dataset.hook = 'succ-photo';
    const amount = D.by === 'amount', refill = D.by === 'refill';
    const planBy = D.kind === 'bench' ? term('Plan by', `Repeat this planting’s trays every so many days.${App.feature('nursery') ? ' Weekly live-tray demand is set in Nursery.' : ''}`)
      : UI.help(() => h('div', h('p', h('b', 'Days apart'), ': a planting every so many days, in the first free bed'), h('p', h('b', 'Weekly amount'), ': so much a week; the days apart are found'),
        ...(D.kind === 'bed' ? [h('p', h('b', 'Back to back'), ': a set of beds, each planted again the day it clears')] : [])), null, null, { label: 'What “Plan by” means' });
    return cardOf('01', 'What and how much',
      h('div.su-pair.su-what', fld('Crop', cropSel), h('div.su-variety', photo, fld('Variety', varSel))),
      h('div.fld', h('span', 'Plan by', planBy),
        seg('Plan by', { hook: 'succ-plan-by' }, D.by, [['beds', 'Days apart', `One ${blockName()} every so many days`], ...(D.kind === 'bench' ? [] : [['amount', 'Weekly amount', 'So much a week: the spacing is found']]),
          ...(D.kind === 'bed' ? [['refill', 'Back to back', 'A set of beds, each planted again the day it clears']] : [])], by => { if (by === 'amount' && !(+D.want > 0)) D.want = String(round(wantedFor(eng, crop))); set({ by, drop: [] }); })),
      refill ? refillFields(eng, result) : amount ? h('div.su-pair',
        fld('Wanted a week', h('input', { type: 'number', id: 'suWant', min: 0, step: 'any', value: D.want, dataset: { hook: 'succ-want' }, onchange: e => set({ want: e.target.value, drop: [] }) })),
        sold.length ? fld('Sold by', h('select', { id: 'suThing', dataset: { hook: 'succ-thing' }, onchange: e => set({ thing: e.target.value, drop: [] }) },
          h('option', { value: '', selected: !D.thing }, `${word(2, crop, unitFor(eng, crop, '', D.varietyId))} · ${crop.name}`), sold.map(t => h('option', { value: t.id, selected: t.id === D.thing }, `${word(2, crop, t.unit)} · ${t.name}`))))
          : fld('Sold by', h('input', { type: 'text', id: 'suUnit', disabled: true, value: word(2, crop, unit), dataset: { hook: 'succ-unit' } })))
        // Days apart: the days are its own figure, beside the choice that owns it
        : h('div.su-every', fld('Every (days)', h('input', { type: 'number', id: 'suEvery', min: 1, max: 366, step: 1, value: D.every, dataset: { hook: 'succ-every' }, onchange: e => set({ every: e.target.value, drop: [] }) })),
          h('p.su-line', { dataset: { hook: 'succ-each' } }, `Each planting is one ${blockName()}.`)),
      amount ? weeklyOverplantingLine(crop, unit, +D.want, D.margin) : null,
      refill ? null : holdLine(result));
  }
  /** Back to back's own fields under Plan by: how many beds, and the days between their first plantings; then what it comes to. */
  function refillFields(eng, result) {
    const ok = result && !result.error && result.hold, noun = spaceName(D.kind), n = +D.beds || 0;
    const beds = h('input', { type: 'number', id: 'suBeds', min: 1, max: S.LIMIT, step: 1, value: D.beds, dataset: { hook: 'succ-refill-beds' }, onchange: e => set({ beds: e.target.value, bedsHand: true }) });
    const first = h('select', { id: 'suFirst', dataset: { hook: 'succ-refill-first' }, onchange: e => set(e.target.value === 'even' ? { even: true } : { even: false, gap: D.gap || String(ok ? result.spread : D.every) }) },
      h('option', { value: 'even', selected: D.even }, ok ? `Spread evenly: ${plural(result.spread, 'day')} apart` : 'Spread evenly'), h('option', { value: 'own', selected: !D.even }, 'Days apart of my own'));
    const own = D.even ? null : fld('Days apart', h('input', { type: 'number', id: 'suGap', min: 1, max: 366, step: 1, value: D.gap, dataset: { hook: 'succ-refill-every' }, onchange: e => set({ gap: e.target.value }) }));
    return h('div.su-refill', { dataset: { hook: 'succ-refill' } },
      h('div.su-refill-fields' + (own ? '.own' : ''), fld(noun.replace(/^./, c => c.toUpperCase()) + 's', beds), fld('First plantings', first), own),
      ok ? h('p.su-line.su-ink', { dataset: { hook: 'succ-refill-says' } }, `${plural(n, noun)}, first planted ${plural(result.every, 'day')} apart, then each planted again the day it clears.`) : null,
      holdLine(result));
  }
  /** 02 When */
  function whenCard(eng, crop, result) {
    const picking = D.datesFor === 'picking', ok = result && !result.error;
    const total = ok ? (result.sowings || []).length + (result.unplaced || []).length : 0;
    const spacing = ok && result.every
      ? (total === 1 && result.every >= 365 ? `One ${blockName()} covers the whole window.` : `One ${blockName()} every ${plural(result.every, 'day')}.`)
      : '';
    const startedTick = h('input', {
      type: 'checkbox',
      id: 'suStarted',
      checked: !!D.alreadyStarted,
      dataset: { hook: 'succ-already-started' },
      onchange: e => set({ alreadyStarted: e.target.checked, drop: [] }),
    });
    return cardOf('02', 'When',
      h('div.fld', h('span', 'Dates are for'), seg('Dates are for', { hook: 'succ-dates-are-for' }, D.datesFor, [['picking', 'Picking', 'The first and the last day of picking'], ['planting', 'Planting', 'The first and the last day a bed is planted']], v => set({ datesFor: v, drop: [] }))),
      h('div.su-pair', fld(picking ? 'First picking' : 'First planting', dateBox('suFrom', { hook: 'succ-from' }, D.from, v => set({ from: v, drop: [] }))), fld(picking ? 'Picked through' : 'Last planting', dateBox('suTo', { hook: 'succ-to' }, D.to, v => set({ to: v, drop: [] })))),
      D.by === 'amount' ? h('p.su-line', { dataset: { hook: 'succ-spacing' } }, spacing || 'The spacing is found from the amount.') : null,
      h('label.su-tick', startedTick, h('span', 'Crop already started (allow earlier dates)')));
  }
  /** 03 Where */
  function whereCard(eng, crop, result) {
    const gardens = bedGardens(eng, crop), first = gardens.find(g => g.garden.id === D.gardenId && g.kind === D.kind), ok = result && !result.error;
    const beds = first ? gardenSpaces(eng, crop) : [], noun = spaceName(D.kind), out = new Set(D.out);
    const uses = new Map();
    if (ok) for (const x of result.sowings) uses.set(x.bed.id, (uses.get(x.bed.id) || 0) + 1);
    const used = beds.filter(b => uses.has(b.id)).length;
    const gardenSel = h('select', { id: 'suGarden', dataset: { hook: 'succ-garden' }, onchange: e => {
      selectGarden(eng, crop, gardens[e.target.selectedIndex], sourceOf(eng)); D.gardenHand = true;   // picked by hand: kept through a change of crop where it can be
      set({ drop: [] });
    } }, gardens.map((g, i) => h('option', { value: gardens.findIndex(other => other.garden.id === g.garden.id) === i ? g.garden.id : g.garden.id + '/' + g.kind,
      selected: g === first }, `${g.garden.name} (${plural(g.spaces, spaceName(g.kind))})`)));
    // a bed's square: its number, filled where a planting of this succession goes in it; pressed, it is left out (the last is kept)
    const square = (b, i) => {
      const left = out.has(b.id), k = uses.get(b.id) || 0, short = String(b.bed || '').length <= 3 ? String(b.bed) : String(i + 1);
      return h('button.su-bed-sq' + (k && !left ? '.on' : ''), { type: 'button', 'aria-pressed': String(left), disabled: !left && beds.length - out.size <= 1,
        title: `${App.bedLabel(b, eng)}: ${left ? 'left out of this succession' : k ? `${plural(k, 'planting')} of this succession` : 'free for this succession, not needed'}`,
        dataset: { hook: 'succ-bed-pick', bed: b.id }, onclick: () => set({ out: left ? D.out.filter(id => id !== b.id) : [...D.out, b.id], drop: [] }) }, short);
    };
    // the gardens to go on to: those with a whole space free for a planting on the first date, and those already chosen; the rest on asking
    const free = freeByGarden(eng, crop), others = gardens.filter(g => g.kind === D.kind && g.garden.id !== D.gardenId);
    const listed = UI_STATE.allGardens ? others : others.filter(g => D.then.includes(g.garden.id) || free.get(g.garden.id) > 0);
    return cardOf('03', 'Where',
      fld('Garden', gardenSel),
      first ? h('div.su-beds', { dataset: { hook: 'succ-beds' } },
        h('div.su-beds-head', h('span', first.garden.name), h('span', { dataset: { hook: 'succ-beds-used' } }, `${num(used)} of ${plural(beds.length, noun)} used`)),
        h('div.su-bed-pick', { role: 'group', 'aria-label': `${first.garden.name}: its ${noun}s`, style: { '--n': String(Math.min(12, Math.max(1, beds.length))) },
          dataset: { helpGroup: `The ${noun}s`, helpText: `Press a ${noun} to leave it out of this succession; press it again to use it.` } }, beds.map(square)),
        h('p.su-line', `Press a ${noun} to leave it out.`)) : null,
      others.length ? h('div.fld', h('span', 'If it runs out of room'),
        h('div.su-then', { dataset: { hook: 'succ-then', helpGroup: 'If it runs out of room', helpText: 'A garden pressed is used, in the order numbered, once the gardens before it have no room.' } },
          listed.map(g => { const k = D.then.indexOf(g.garden.id), n = free.get(g.garden.id) || 0;
            return h('button.chip', { type: 'button', 'aria-pressed': String(k >= 0), dataset: { hook: 'succ-then-garden', garden: g.garden.id, free: String(n) },
              onclick: () => set({ then: k >= 0 ? D.then.filter(x => x !== g.garden.id) : [...D.then, g.garden.id], drop: [] }) }, k >= 0 ? `${num(k + 2)} · ${g.garden.name}` : g.garden.name, h('small', ` · ${num(n)} free`)); }),
          listed.length < others.length || UI_STATE.allGardens ? h('button.link', { type: 'button', dataset: { hook: 'succ-then-all' }, onclick: () => { UI_STATE.allGardens = !UI_STATE.allGardens; render(); } }, UI_STATE.allGardens ? 'Only gardens with room' : 'All gardens') : null),
        // the count is of one day, and a garden with none that day may still take a later planting: said, so the two do not contradict
        listed.length ? h('p.su-line', { dataset: { hook: 'succ-then-note' } }, `“Free” counts the ${noun}s free for the first planting. Later dates can have more or fewer.`) : null) : null);
  }

  /** The months the bed rows are drawn over: from the first planting's sowing to the end of the month of the last one's turnover. */
  function spanOf(list) {
    const ds = list.flatMap(x => [x.sow, x.through === Infinity ? x.lastPick : x.through, x.plant]).filter(E.validDate);
    const a = new Date(Math.min(...ds.map(Number))), z = new Date(Math.max(...ds.map(Number)));
    const lo = new Date(a.getFullYear(), a.getMonth(), 1), hi = new Date(z.getFullYear(), z.getMonth() + 1, 1);
    return { lo, hi, days: E.dayDiff(hi, lo) };
  }
  const at = (sp, d) => `${Math.max(0, Math.min(100, (E.dayDiff(d, sp.lo) / sp.days) * 100)).toFixed(2)}%`;
  /** The months over the rows, as the column's head. */
  const months = sp => { const out = []; for (let d = new Date(sp.lo); d < sp.hi; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) out.push(h('span', { style: { left: at(sp, d) } }, UI.MONTHS[d.getMonth()])); return h('div.su-months', out); };

  /**
   * A bar a week. Days apart and Back to back: this succession on top of what the plan already gives of the crop that week, in two
   * tones, the week's total over it. Weekly amount: the succession alone against the amount wanted (the amount asked is its own), the
   * short weeks marked. A figure stands above its own bar, never on it, and the amount wanted is said in the key, not on the bars.
   */
  function weeksChart(eng, crop, result) {
    const unit = result.totals.unit, weeks = result.weeks, w2 = n => word(n, crop, unit), amt = n => F.amount(n, unit, groupOf(crop, unit));
    const pct = (n, top) => `${Math.min(100, (n / top) * 100).toFixed(2)}%`;
    const partialDates = w => (w.days < 7 && w.from && w.to ? (w.days === 1 ? day(w.from) : UI.span(w.from, w.to)) : null);
    const weekHeading = w => partialDates(w) || `Week of ${day(w.start)}`;
    const tickLabel = w => partialDates(w) || day(w.start);
    if (D.by === 'amount') {
      const want = result.average.wanted, asked = want != null, top = Math.max(want || 0, ...weeks.map(w => w.run), 1) * 1.22;
      const short = result.short, firstShort = short[0];
      const says = [`Averages ${num(result.average.run, 0)}.`];
      if (firstShort) says.push(short.length === 1 ? `${firstShort === weeks[0] ? 'The first week' : (partialDates(firstShort) || `The week of ${day(firstShort.start)}`)} gives ${num(firstShort.run, 0)}.` : `${plural(short.length, 'week')} ${short.length === 1 ? 'gives' : 'give'} less: ${short.slice(0, 3).map(w => `${tickLabel(w)} (${num(w.run, 0)})`).join(', ')}${short.length > 3 ? `, and ${num(short.length - 3)} more` : ''}.`);
      const have = result.average.have;
      return h('div.su-weeks', { dataset: { hook: 'succ-weeks' } },
        h('div.su-weeks-head', h('h4', UI.units(asked ? `${w2(2)} a week, against ${num(want, 1)}` : `${w2(2)} a week`)), h('p', { dataset: { hook: 'succ-average' } }, says.join(' '))),
        h('div.su-bars' + (asked ? '' : '.no-line'), { role: 'img', 'aria-label': `${w2(2)} a week from this succession: ${weeks.map(w => num(w.run, 0)).join(', ')}${asked ? `, against ${num(want, 1)} wanted` : ''}`, style: { '--n': String(weeks.length), '--line': `${(((want || 0) / top) * 100).toFixed(2)}%` } },
          weeks.map(w => h('div.su-bar' + (w.short ? '.short' : ''), { dataset: { hook: 'succ-week', week: w.key, run: String(w.run), have: String(w.have), total: String(w.run), short: String(!!w.short) }, title: `${weekHeading(w)}: ${amt(w.run)} from this succession${asked ? `, ${amt(w.wanted)} wanted` : ''}${w.have > 1e-9 ? `; the plan already gives ${amt(w.have)}` : ''}` },
            h('b', num(w.run, 0)), h('i.su-mine', { style: { height: pct(w.run, top) } })))),
        h('div.su-ticks', { style: { '--n': String(weeks.length) } }, weeks.map(w => h('span', { dataset: { hook: 'succ-tick', week: w.key, days: String(w.days) } }, tickLabel(w)))),
        asked ? h('p.su-key', h('span', { dataset: { hook: 'succ-want-line' } }, h('i.su-k-line'), `${num(want, 1)} a week wanted`), short.length ? h('span', h('i.su-k-short'), 'a short week') : null) : null,
        h('p.su-note', { dataset: { hook: 'succ-have' } }, have > 1e-9 ? `The plan already gives about ${amt(have)} a week of ${lower(crop)} in these weeks, besides this succession; it is not taken off the amount.` : `The plan gives no ${lower(crop)} in these weeks today.`,
          // what the plan gives is what is grown to sell (the forecast's commercial count): said where the crop has plantings for personal use
          F.useOf && eng.plan.plantings.some(p => p.cropId === crop.id && F.useOf(eng, p).personal) ? ' Plantings for personal use are not counted as giving any.' : ''));
    }
    const top = Math.max(...weeks.map(w => w.have + w.run), 1) * 1.22, personal = F.useOf && eng.plan.plantings.some(p => p.cropId === crop.id && F.useOf(eng, p).personal);
    return h('div.su-weeks', { dataset: { hook: 'succ-weeks' } },
      h('div.su-weeks-head', h('h4', UI.units(`${crop.name} a week, ${w2(2)}`)), h('p', { dataset: { hook: 'succ-average' } }, `This succession adds about ${num(result.average.run, 0)} a week.`)),
      h('div.su-bars.no-line', { role: 'img', 'aria-label': `${w2(2)} a week, this succession and what the plan already gives: ${weeks.map(w => num(w.have + w.run, 0)).join(', ')}`, style: { '--n': String(weeks.length) } },
        weeks.map(w => h('div.su-bar', { dataset: { hook: 'succ-week', week: w.key, run: String(w.run), have: String(w.have), total: String(w.have + w.run), short: 'false' },
          title: `${weekHeading(w)}: ${amt(w.have + w.run)} in all, ${amt(w.run)} from this succession and ${amt(w.have)} already in the plan` },
          h('b', num(w.have + w.run, 0)), h('i.su-mine', { style: { height: pct(w.run, top) } }), h('i.su-have', { style: { height: pct(w.have, top) } })))),
      h('div.su-ticks', { style: { '--n': String(weeks.length) } }, weeks.map(w => h('span', { dataset: { hook: 'succ-tick', week: w.key, days: String(w.days) } }, tickLabel(w)))),
      h('p.su-key', { dataset: { hook: 'succ-weeks-key' } }, h('span', h('i.su-k-mine'), 'this succession'), h('span', h('i.su-k-have'), `${lower(crop)} already in the plan${personal ? ', not counting plantings for personal use' : ''}`)));
  }

  /**
   * The dates no space takes (Days apart, Weekly amount), said once above the rows: how many, from when to when, and what holds the
   * spaces (the succession's own plantings named as such, from the solver's flag); then what would give them one: a garden with room on
   * those dates, the closest spacing at which none is left out, or Back to back.
   */
  function noticeOf(eng, crop, result) {
    const list = result.unplaced.slice().sort((a, b) => a.n - b.n);
    const shown = list.filter(u => !u.pastSow);
    if (!shown.length) return null;
    const noun = spaceName(D.kind), a = shown[0].target, z = shown[shown.length - 1].target;
    const where = [D.gardenId, ...D.then].map(id => (eng.plan.gardens || []).find(g => g.id === id)).filter(Boolean).map(g => g.name);
    const named = where.length > 1 ? `${where.slice(0, -1).join(', ')} or ${where[where.length - 1]}` : where[0] || 'its gardens';
    // what holds the spaces: of each cause, the most spaces it holds on any one of those dates
    const most = new Map();
    for (const u of shown) for (const w of u.held || []) { const k = `${w.why}|${w.own ? 'own' : ''}`, was = most.get(k); if (!was || w.spaces > was.spaces) most.set(k, w); }
    const causes = [...most.values()].sort((x, y) => (y.own ? 1 : 0) - (x.own ? 1 : 0) || y.spaces - x.spaces);
    const held = causes.filter(w => w.own || w.by || w.rest), other = causes.filter(w => !(w.own || w.by || w.rest));
    const parts = held.map((w, i) => w.own ? `this succession’s own plantings hold ${plural(w.spaces, noun)}` : `${w.rest ? 'resting' : w.by} ${i ? num(w.spaces) : `on ${plural(w.spaces, noun)}`}`);
    const said = `${plural(shown.length, 'planting')}, ${shown.length === 1 ? day(a) : `${day(a)} to ${day(z)}`}, ${shown.length === 1 ? 'finds' : 'find'} no free ${noun} in ${named}${parts.length ? `: ${parts.join(', ')}` : ''}.`
      + other.map(w => ` ${UI.plainDays(App.nurseryWord(w.why)).replace(/\.?$/, '.')}`).join('');
    // the gardens outside the succession with a whole space free on any of those dates, by the most on any one of them
    const room = new Map();
    for (const u of shown) for (const g of u.room || []) { const was = room.get(g.garden.id); if (!was || g.beds > was.beds) room.set(g.garden.id, g); }
    const spaced = D.by === 'beds' ? spacedOut() : null, b2b = D.by === 'beds' && D.kind === 'bed';
    return h('div.su-notice', { dataset: { hook: 'succ-unplaced', count: String(shown.length), ns: shown.map(u => u.n).join(','), own: String(causes.find(w => w.own)?.spaces || 0) } },
      h('p', h('i.dot.amber'), said),   // short of a bed, not impossible: amber (DESIGN.md), never the error's red
      room.size || spaced || b2b ? h('div.su-notice-acts', { dataset: { helpGroup: 'Add room on those dates', helpText: 'A garden pressed is added under “If it runs out of room”. Nothing is added to the plan.' } },
        room.size ? h('span', 'Add room on those dates:') : null,
        [...room.values()].map(g => h('button.chip', { type: 'button', dataset: { hook: 'succ-room-garden', garden: g.garden.id, beds: String(g.beds) }, onclick: () => set({ then: [...D.then, g.garden.id], drop: [] }) }, `+ ${g.garden.name} (${plural(g.beds, noun)})`)),
        spaced ? h('button.btn.small', { type: 'button', dataset: { hook: 'succ-space-out', every: String(spaced) }, onclick: () => set({ every: String(spaced), drop: [] }) }, `Space them out: every ${plural(spaced, 'day')}`) : null,
        b2b ? h('button.btn.small', { type: 'button', dataset: { hook: 'succ-to-b2b' }, onclick: () => set({ by: 'refill', drop: [] }) }, 'Back to back') : null) : null);
  }
  /** Earliest feasible first pick and what the draft adds to the chosen week, shown before Add (#766). */
  function timingSummary(eng, crop, result) {
    const f = result && !result.error ? result.feasibility : null;
    if (!f) return null;
    const unit = result.totals.unit, group = groupOf(crop, unit);
    const fmt = n => F.sendAmount(n, unit, group);
    const weeks = result.weeks || [], singleWeek = weeks.length === 1 && D.datesFor === 'picking';
    const w0 = singleWeek ? weeks[0] : null;
    const spanText = w0
      ? (w0.days < 7 && w0.from && w0.to ? (w0.days === 1 ? day(w0.from) : UI.span(w0.from, w0.to)) : UI.span(w0.start, E.addDays(w0.start, 6)))
      : (weeks.length > 1
        ? UI.span(weeks[0].from || weeks[0].start, weeks[weeks.length - 1].to || E.addDays(weeks[weeks.length - 1].start, 6))
        : (E.validDate(E.s2d(D.from)) && E.validDate(E.s2d(D.to)) ? UI.span(E.s2d(D.from), E.s2d(D.to)) : 'this window'));
    const pkey = crop.id + '|' + unit + (D.thing ? '|' + D.thing : '');
    const requested = w0 && w0.days === 7
      ? App.buyerDemand().filter(x => x.product === pkey && x.week === w0.key).reduce((n, x) => n + (+x.amount || 0), 0)
      : 0;
    const haveRaw = w0 ? w0.have : f.windowHave;
    const addedRaw = w0 ? w0.run : f.windowAdded;
    const haveShown = F.sendShown(haveRaw, unit);
    const addedShown = F.sendShown(addedRaw, unit);
    const totalShown = F.sendShown(haveRaw + addedRaw, unit);
    const short = requested > 0
      ? Math.max(0, requested - totalShown)
      : (singleWeek && D.by === 'amount' && +D.want > 0 ? Math.max(0, +D.want - addedShown) : 0);
    const e = f.earliest;
    const earliestLine = e
      ? `First pick ${day(e.firstPick)} if ${e.nursery ? `sown ${day(e.sow)} (transplant ${day(e.plant)})` : `direct-sown ${day(e.sow)}`} in ${App.bedLabel(e.bed, eng)}.`
      : `No planting started on or after ${day(E.s2d(f.today))} can harvest in these beds this season.`;
    const baseData = {
      hook: 'succ-feasibility',
      added: String(addedShown),
      have: String(haveShown),
      requested: String(requested),
      short: String(short),
      firstPick: f.firstPick ? iso(f.firstPick) : '',
      earliestPick: e ? iso(e.firstPick) : '',
      earliestSow: e ? iso(e.sow) : '',
      earliestPlant: e ? iso(e.plant) : '',
    };
    if (!D.alreadyStarted && f.pastCount > 0 && !result.sowings.length) {
      const balance = requested > 0
        ? ` (${fmt(requested)} requested · ${fmt(haveShown)} forecast${short > 0 ? ` · still ${fmt(short)} short` : ''})`
        : (short > 0 ? ` (${fmt(haveShown)} forecast · still ${fmt(short)} short of target)` : (haveShown > 0 ? ` (${fmt(haveShown)} forecast)` : ''));
      const shiftToEarliest = () => {
        if (!e) return;
        const from0 = E.s2d(D.from), to0 = E.s2d(D.to);
        const spanDays = E.validDate(from0) && E.validDate(to0) ? Math.max(0, E.dayDiff(to0, from0)) : 6;
        const nextStart = D.datesFor === 'planting' ? e.plant : e.firstPick;
        const nextEnd = E.addDays(nextStart, spanDays);
        set({
          from: iso(nextStart),
          to: iso(nextEnd),
          drop: [],
          askedWindow: { label: spanText, from: D.from, to: D.to, have: haveShown, requested, short },
        });
      };
      return h('div.su-notice', { dataset: { ...baseData, state: 'late' } },
        h('p', h('i.dot.amber'), `${spanText}: adds ${fmt(addedShown)}${balance}. ${earliestLine}`),
        e ? h('div.su-notice-acts',
          h('button.btn.small', { type: 'button', dataset: { hook: 'succ-use-earliest' }, onclick: shiftToEarliest },
            D.datesFor === 'planting' ? `Plan from ${day(e.plant)} instead` : `Plan for ${day(e.firstPick)} instead`)) : null);
    }
    if (D.alreadyStarted) {
      const tail = f.firstPick ? ` Earliest first pick ${day(f.firstPick)} · adds ${fmt(addedShown)} to ${spanText}.` : '';
      return h('p.su-said.su-none', { dataset: { ...baseData, state: 'started' } }, h('i.dot.amber'),
        `Marked as already started: earlier dates are allowed without marking work done.${tail}`);
    }
    if (!result.sowings.length) return null;
    const parts = [`Earliest first pick ${f.firstPick ? day(f.firstPick) : 'none'} · adds ${fmt(addedShown)} to ${spanText}${requested > 0 ? ` (${fmt(requested)} requested · ${fmt(totalShown)} forecast${short > 0 ? ` · still ${fmt(short)} short` : ''})` : ''}.`];
    if (f.pastCount > 0) parts.push(`${plural(f.pastCount, 'earlier date')} skipped because its start date is before ${day(E.s2d(f.today))}.`);
    else if (D.askedWindow) parts.push(`Earlier window (${D.askedWindow.label}) still gets ${fmt(0)}${D.askedWindow.short > 0 ? ` (${fmt(D.askedWindow.short)} short)` : ''}.`);
    return h('p.su-said.su-none', { dataset: { ...baseData, state: f.pastCount > 0 ? 'partial' : 'ok' } },
      f.pastCount > 0 ? h('i.dot.amber') : null, parts.join(' '));
  }

  // ── one row a bed, its strip drawn as the Timeline draws a bed ──
  const pictureOf = p => p.varietyId && (T.has(p.varietyId) || T.pic(p.varietyId)) ? { varietyId: p.varietyId } : T.cropHas(p.cropId) ? { cropId: p.cropId } : null;
  /**
   * One bar in a strip (ph-grow, ph-pick, ph-turn, ph-nursery), placed by share of the strip rather
   * than by the Timeline's pixels a day. It is not a planting of the Timeline: nothing drags it or picks it up.
   */
  function tlBar(eng, sp, x, lane) {
    const lo = x.from < sp.lo ? sp.lo : x.from, last = E.addDays(sp.hi, -1), hi = x.to > last ? last : x.to, n = E.dayDiff(hi, lo) + 1;
    if (n < 1) return null;
    const part = (a, b) => { a = a < lo ? lo : a; b = b > hi ? hi : b; return b < a ? null : { left: `${((E.dayDiff(a, lo) / n) * 100).toFixed(3)}%`, width: `${(((E.dayDiff(b, a) + 1) / n) * 100).toFixed(3)}%` }; };
    const seg = (cls, a, b) => { const at = part(a, b); return at ? h('i.' + cls, { style: at }) : null; };
    const r = x.r, color = eng.cropColor(r.c), pic = pictureOf(x.p), beforePick = E.addDays(r.first, -1);   // a planting with no harvest grows to its last day, and is picked never (8b0ca2d)
    const el = h('div.su-tlbar' + x.cls, { dataset: x.data, title: x.title, style: { left: `${((E.dayDiff(lo, sp.lo) / sp.days) * 100).toFixed(3)}%`, width: `${((n / sp.days) * 100).toFixed(3)}%`, top: `${lane * 22 + 3}px`, '--crop': color, color: UI.inkOn(color) } },
      seg('ph-grow', r.field, r.last < beforePick ? r.last : beforePick), r.harvestDays > 0 ? seg('ph-pick', r.first, r.last) : null,
      x.to > r.last ? seg('ph-turn', E.addDays(r.last < r.field ? r.field : r.last, 1), x.to) : null,
      h('span.su-tlname' + (pic ? '.pic' : ''), pic ? T.el({ ...pic, color, label: r.c.name, size: 14 }) : null, r.c.vname ? `${r.c.name} · ${r.c.vname}` : r.c.name));
    // the nursery is off the bed: a lead-in line before the bar, as on the Timeline
    if (r.sow && r.sow < r.field && r.sow >= sp.lo) { const d = E.dayDiff(r.field, r.sow); el.append(h('i.ph-nursery', { style: { left: `${((-d / n) * 100).toFixed(3)}%`, width: `${((d / n) * 100).toFixed(3)}%` }, title: `Sow ${day(r.sow)}` })); }
    return el;
  }
  /** A planting of the succession, read alike from the solver's result and from a kept planting in the plan. */
  const memberOf = (eng, p, r) => ({ p, r, n: p.run && p.run.n, sow: r.sow || r.field, plant: r.field, firstPick: r.harvestDays > 0 ? r.first : null, lastPick: r.last, through: eng.occupancyThrough(p, r), frost: null });
  /** Press a bar or a line as a button: the pointer, Enter and the space bar. */
  const pressable = (el, label, go) => {
    Object.assign(el, { tabIndex: 0, onclick: e => { e.stopPropagation(); go(); }, onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } } });
    el.setAttribute('role', 'button'); el.setAttribute('aria-label', label);
    return el;
  };
  /**
   * One row a bed: the bed and its size, a strip of the season with the succession's plantings and what else the plan has in that bed
   * (muted), Sow, Plant and First pick one line a planting. mode 'draft' (Days apart, Weekly amount: a bar offers to leave its planting
   * out), 'refill' (Back to back: a single planting is not left out) or 'kept' (a succession in the plan: solid bars, each opening its
   * planting). lanes: [{ bed, sowings, stop? }] in the list's order.
   */
  function bedTable(eng, crop, lanes, mode) {
    const all = lanes.flatMap(l => l.sowings), sp = spanOf(all), noun = spaceName(mode === 'kept' ? (lanes[0] && eng.spaceKind(lanes[0].bed)) || 'bed' : D.kind), out = [], kept = mode === 'kept';
    const today = new Date(), past = kept ? [] : all.filter(x => E.validDate(x.sow) && E.d2s(x.sow) < E.d2s(today));   // a sowing due today is not past
    out.push(h('div.su-row.su-row-head', h('span', noun.replace(/^./, c => c.toUpperCase())), months(sp), h('span.su-col', 'Sow'), h('span.su-col', 'Plant'), h('span.su-col', 'First pick')));
    const rules = [];
    for (let d = new Date(sp.lo); d < sp.hi; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) rules.push(`${((E.dayDiff(d, sp.lo) / sp.days) * 100).toFixed(3)}%`);
    for (const lane of lanes) {
      const mine = lane.sowings.slice().sort((a, b) => a.plant - b.plant), ids = new Set(mine.map(x => x.p.id)), end = E.addDays(sp.hi, -1);
      const items = mine.map(x => {
        const what = `${App.cropLabel(x.p)} · in ${day(x.plant)} · ${x.firstPick && x.r.harvestDays > 0 ? `harvest ${day(x.firstPick)} to ${day(x.lastPick)}` : 'no harvest'}`;
        const it = { p: x.p, r: x.r, from: x.plant, to: x.through === Infinity ? end : x.through, x };
        if (kept) return { ...it, cls: '.su-mine.su-press', data: { hook: 'succ-kept-bar', planting: x.p.id, n: String(x.n) }, title: `${what}. Press to open it.` };
        return { ...it, cls: '.su-new' + (mode === 'draft' ? '.su-press' : ''), data: { hook: 'succ-bar', n: String(x.n), frost: String(!!x.frost) }, title: `Not added yet: ${what}` };
      });
      for (const p of eng.plantingsIn(lane.bed.id)) {
        const r = eng.calc(p);
        if (!r || ids.has(p.id)) continue;
        const from = eng.occupancyFrom(p, r), through = eng.occupancyThrough(p, r), to = through === Infinity ? end : through;
        if (to < sp.lo || from >= sp.hi) continue;
        items.push({ p, r, from, to, cls: '.su-other', data: { hook: 'succ-other', planting: p.id }, title: `Already in the plan: ${App.cropLabel(p)} · in ${day(r.field)}` });
      }
      // lanes as the Timeline stacks plantings that share a bed at the same time
      const ends = [];
      for (const it of items.sort((a, b) => a.from - b.from)) { let k = ends.findIndex(e => e < it.from); if (k < 0) { k = ends.length; ends.push(0); } ends[k] = it.to; it.lane = k; }
      const notes = [...mine.filter(x => x.waited).map(x => `Waited ${plural(x.waited.days, 'day')}: ${x.waited.what}`), ...(lane.stop && !lane.stop.end ? [UI.plainDays(App.nurseryWord(lane.stop.why))] : [])];
      const r0 = mine[0] && mine[0].r, size = eng.isSoilBed(lane.bed) ? `${num(r0 ? r0.physicalLength : eng.capOf(lane.bed), 1)} ft` : `${num(r0 && !r0.tw ? r0.physicalLength : eng.capOf(lane.bed))} ${eng.capUnit(lane.bed)}`;
      const open = x => () => { App.setView('timeline'); App.select({ type: 'planting', id: x.p.id }); };
      const bars = items.map(it => {
        const el = tlBar(eng, sp, it, it.lane);
        if (!el || !it.x) return el;
        if (kept) return pressable(el, `Open ${App.cropLabel(it.p)}, in ${day(it.x.plant)}`, open(it.x));
        if (mode === 'draft') { pressable(el, `Planting in ${day(it.x.plant)}: leave it out?`, () => { UI_STATE.menu = UI_STATE.menu === it.x.n ? null : it.x.n; render(); }); el.setAttribute('aria-haspopup', 'menu'); el.setAttribute('aria-expanded', String(UI_STATE.menu === it.x.n)); el.dataset.n = String(it.x.n); }
        return el;
      });
      const line = (x, text, extra) => h('span', { dataset: { n: String(x.n) } }, text, extra || null);
      out.push(h('div.su-row', { dataset: { hook: 'succ-row', bed: lane.bed.id, plantings: String(mine.length) } },
        h('span.su-bed.su-bed-stack', h('b', App.bedLabel(lane.bed, eng)), h('small', `${size} · ${plural(mine.length, 'planting')}`),
          notes.length ? h('small.su-bed-note', { dataset: { hook: 'succ-bed-note' } }, notes.join('; ')) : null),
        h('div.su-lane', { dataset: { hook: 'succ-strip' }, style: { height: `${Math.max(1, ends.length) * 22 + 4}px` } }, rules.map(left => h('i.su-rule', { style: { left } })), bars),
        h('span.su-col.su-lines', { dataset: { hook: 'succ-sow' } }, mine.map(x => kept
          ? h('button.link', { type: 'button', dataset: { hook: 'succ-kept-link', planting: x.p.id }, title: 'Open this planting on the Timeline', onclick: open(x) }, day(x.sow))
          : h('span' + (past.includes(x) ? '.su-past' : ''), { dataset: { n: String(x.n), past: String(past.includes(x)) } }, day(x.sow)))),
        h('span.su-col.su-lines', { dataset: { hook: 'succ-plant' } }, mine.map(x => line(x, day(x.plant)))),
        h('span.su-col.su-lines', { dataset: { hook: 'succ-first' } }, mine.map(x => line(x, x.firstPick && x.r.harvestDays > 0 ? day(x.firstPick) : 'No harvest',
          x.frost ? h('small.frost', { dataset: { hook: 'succ-frost' }, title: UI.plainDays(x.frost) }, 'frost') : null)))));
    }
    // what is said of the plantings, once, under the rows: the frost, the last one picked past the dates, those already due
    const said = [];
    if (!kept) {
      // what the frost does, each sentence said once (#150)
      for (const text of new Set(all.filter(x => x.frost).sort((a, b) => a.plant - b.plant).map(x => UI.plainDays(x.frost)))) said.push(h('p.su-said', { dataset: { hook: 'succ-frost-said' } }, h('i.dot.amber'), text));
      const o = memo.result && !memo.result.error ? memo.result.overshoot : null;
      if (o) said.push(h('p.su-said', { dataset: { hook: 'succ-overshoot' } }, h('i.dot.amber'), `Picked to ${day(o.lastPick)}, ${plural(o.days, 'day')} past the last day asked.${mode === 'draft' ? ' Leave the last planting out to end the succession sooner.' : ''}`));
      if (past.length) said.push(h('p.su-said', { dataset: { hook: 'succ-past-said' } }, h('i.dot.amber'), `${past.length === 1 ? `The sowing date, ${day(past[0].sow)}, has passed.` : `The sowing dates for ${plural(past.length, 'planting')} have passed.`} Sow now, or leave ${past.length === 1 ? 'it' : 'them'} out.`));
      if (mode === 'draft' && D.drop.length) said.push(h('p.su-said', { dataset: { hook: 'succ-dropped' } }, `${plural(D.drop.length, 'planting')} left out. `, h('button.link', { type: 'button', dataset: { hook: 'succ-undrop' }, onclick: () => set({ drop: [] }) }, D.drop.length === 1 ? 'Put it back' : 'Put them back')));
    }
    const KEY = [['su-k-nursery', 'nursery'], ['su-k-grow', 'growing'], ['su-k-pick', 'harvest'], ['su-k-turn', 'turnover'], kept ? null : ['su-k-new', 'not added yet'], ['su-k-other', 'already in the plan']].filter(Boolean);
    return h('div.su-table', { dataset: { hook: 'succ-table', helpGroup: kept ? 'A planting' : mode === 'draft' ? 'A planting’s bar' : '', helpText: kept ? 'Press its bar or its sow date to open it on the Timeline.' : mode === 'draft' ? 'Press it to leave that planting out. The others keep their dates; a later one may take its bed.' : '' } },
      out, said, h('p.su-key', { dataset: { hook: 'succ-key' }, style: { '--crop': eng.cropColor(crop) } }, KEY.map(([cls, text]) => h('span', h('i.' + cls), App.nurseryWord(text)))));
  }
  /** The one choice a draft planting's bar offers, under the bar: leave it out. Escape, or a press elsewhere, closes it. */
  function placeMenu(host) {
    const n = UI_STATE.menu, bar = n == null ? null : host.querySelector(`.su-press[data-n="${n}"]`), card = bar && bar.closest('.su-out');
    if (!bar || !card) { UI_STATE.menu = null; return; }
    const x = (memo.result && !memo.result.error ? memo.result.sowings : []).find(s => s.n === n);
    if (!x) { UI_STATE.menu = null; return; }
    const close = () => { UI_STATE.menu = null; render(); const again = $('suWrap').querySelector(`.su-press[data-n="${n}"]`); if (again) again.focus(); };
    const btn = h('button', { type: 'button', role: 'menuitem', dataset: { hook: 'succ-leave-out', n: String(n) }, onclick: () => set({ drop: [...D.drop, n] }) },
      h('span', 'Leave this planting out'), h('small', `Planted ${day(x.plant)} in ${App.bedLabel(x.bed, App.seenEngine())}. The others keep their dates; a later one may take its bed.`));
    const menu = h('div.menu-pop.su-menu', { role: 'menu', 'aria-label': 'This planting', dataset: { hook: 'succ-bar-menu' }, onkeydown: e => { if (e.key === 'Escape') { e.preventDefault(); close(); } } }, btn);
    const a = bar.getBoundingClientRect(), c = card.getBoundingClientRect();
    menu.style.left = `${Math.round(Math.max(0, Math.min(a.left - c.left, c.width - 300)))}px`;
    menu.style.top = `${Math.round(a.bottom - c.top + 4)}px`;
    card.append(menu);
    btn.focus({ preventScroll: true });
  }

  /** The main part while a succession is being planned. */
  function draftView(host, eng) {
    const crop = eng.crop(D.cropId), list = crops(eng, null);
    if (!crop && !list.length) { add(host, h('p.su-empty', { dataset: { hook: 'succ-empty' } }, 'There is no crop with beds to plan a succession of.')); return; }
    if (!crop) {
      const sh = App.shows(eng);
      const count = new Map();
      const shownIds = new Set();
      for (const p of eng.plan.plantings) { count.set(p.cropId, (count.get(p.cropId) || 0) + 1); shownIds.add(p.cropId); }
      for (const p of App.waiting()) if (sh.planting(p)) shownIds.add(p.cropId);
      const mine = new Set(S.candidates(eng, true).filter(c => shownIds.has(c.id)).map(c => c.id));
      const pick = h('select', { id: 'suCrop', dataset: { hook: 'succ-crop' }, onchange: e => { if (e.target.value) { seed({ cropId: e.target.value }); render(); } } },
        h('option', { value: '', selected: true }, 'Choose a crop'),
        h('optgroup', { label: 'Crops you grow' }, list.filter(c => mine.has(c.id)).map(c => h('option', { value: c.id }, c.name))),
        h('optgroup', { label: 'Every other crop' }, list.filter(c => !mine.has(c.id)).map(c => h('option', { value: c.id }, c.name))));
      const grown = list.filter(c => mine.has(c.id));
      const tile = c => h('button.su-tile', { type: 'button', dataset: { hook: 'succ-crop-tile', crop: c.id }, onclick: () => { seed({ cropId: c.id }); render(); } },
        T.el({ cropId: c.id, color: eng.cropColor(c), label: c.name, size: 40 }),
        h('span', h('b.su-tile-name', c.name), h('span.su-tile-count', plural(count.get(c.id) || 0, 'planting'))));
      add(host, h('section.card.su-out.su-ask', { dataset: { hook: 'succ-ask' }, 'aria-labelledby': 'suTitle' },
        h('h3', { id: 'suTitle', dataset: { hook: 'succ-title' } }, 'New succession'),
        fld('Crop', pick),
        h('p.su-note', 'The crop first: its garden, its dates and its amount a week are then filled in from the plan, to be changed.'),
        grown.length ? h('p.su-tiles-label', 'Or one you grow') : null,
        grown.length ? h('div.su-tiles', { dataset: { hook: 'succ-tiles' } }, grown.map(tile)) : null));
      return;
    }
    const result = current(), ok = result && !result.error, amount = D.by === 'amount';
    const unit = ok ? result.totals.unit : unitFor(eng, crop, D.thing, D.varietyId);
    const title = D.by === 'refill' ? `${crop.name}: ${backToBack(+D.beds || 0, D.kind)}` : amount ? `${crop.name}: ${num(+D.want || 0, 1)} ${word(+D.want || 0, crop, unit)} a week` : `${crop.name}: one ${D.kind === 'bed' ? 'bed' : blockName()} every ${plural(+D.every || 0, 'day')}`;
    add(host, h('section.card.su-setup', { dataset: { hook: 'succ-setup' }, 'aria-labelledby': 'suTitle' },
      h('h3', { id: 'suTitle', dataset: { hook: 'succ-title' } }, UI.units(title)),
      h('div.su-cards', whatCard(eng, crop, result), whenCard(eng, crop, result), whereCard(eng, crop, result))));
    const out = h('section.card.su-out', { dataset: { hook: 'succ-plant-out' }, 'aria-label': 'What it would plant' });
    add(host, out);
    if (!ok) {
      add(out, h('h3', 'What it would plant'), h('p.su-error', { dataset: { hook: 'succ-error', unchecked: result && result.unchecked ? '1' : '' } }, h('i.dot.red'), (result && result.error) || 'Choose a crop.'),
        result && result.unchecked && crop ? h('button.btn', { type: 'button', dataset: { hook: 'succ-to-yield' }, onclick: () => root.LRFCropView.open(crop.id) }, `Open ${crop.name} on Crops`) : null);
      return;
    }
    const t = result.totals, n = result.sowings.length;
    add(out, h('div.su-out-head', h('h3', 'What it would plant'),
      h('p.frame-figs', { dataset: { hook: 'succ-totals' } }, h('span', h('b', num(n)), n === 1 ? ' planting' : ' plantings'), h('span', h('b', num(t.beds)), D.kind === 'bed' ? (t.beds === 1 ? ' whole bed' : ' whole beds') : ` ${spaceName(D.kind)}${t.beds === 1 ? '' : (D.kind === 'bench' ? 'es' : 's')}`),
        t.feet > 0 ? h('span', h('b', num(Math.round(t.feet))), ' ft') : null, h('span', 'about ', h('b', F.amount(t.units, t.unit, groupOf(crop, t.unit)))), t.frost ? h('span', { dataset: { hook: 'succ-frost-count' } }, h('b', num(t.frost)), ` cross${t.frost === 1 ? 'es' : ''} a frost date`) : null)));
    if (amount || result.weeks.length) add(out, weeksChart(eng, crop, result));
    let stagedShorter = null;
    const canCompareShorter = amount && D.kind === 'bed' && n === 1 && eng.isSoilBed(result.sowings[0].bed) && root.LRFAhead && root.LRFAhead.sizeChoices;
    if (canCompareShorter) {
      const s0 = result.sowings[0];
      add(out, h('div.su-size-bar',
        h('button.btn.quiet.small.su-size-toggle', {
          type: 'button',
          id: 'suSizeToggle',
          'aria-expanded': String(!!UI_STATE.sizeOpen),
          'aria-controls': 'suSizePanel',
          dataset: { hook: 'succ-size-toggle' },
          onclick: () => {
            UI_STATE.sizeOpen = !UI_STATE.sizeOpen;
            if (!UI_STATE.sizeOpen) {
              UI_STATE.sizePick = null;
            }
            render();
          },
        }, UI_STATE.sizeOpen ? 'Hide shorter planting options' : 'Compare a shorter planting instead of a whole bed…')));
      if (UI_STATE.sizeOpen) {
        const curMargin = UI_STATE.sizeMargin != null ? UI_STATE.sizeMargin : (D.margin > 0 ? D.margin : 20);
        const w0 = result.weeks && result.weeks[0];
        const wLast = result.weeks && result.weeks[result.weeks.length - 1];
        const pickFrom = w0 && E.validDate(w0.from) ? E.d2s(w0.from) : D.from;
        const pickTo = wLast && E.validDate(wLast.to) ? E.d2s(wLast.to) : D.to;
        const sized = S.sizeBedOptions(eng, {
          bedId: s0.bed.id,
          cropId: D.cropId,
          varietyId: D.varietyId || undefined,
          thing: D.thing || undefined,
          date: s0.p.date,
          from: pickFrom,
          to: pickTo,
          want: +D.want,
          margin: curMargin,
          targetMode: UI_STATE.sizeMode,
          stock: App.stockNow ? App.stockNow() : null,
          today: App.today ? App.today() : null,
        });
        const hasExisting = sized.ok && sized.weeks.some(w => w.haveRaw > 1e-9);
        const marginInput = h('input', {
          type: 'number',
          id: 'suSizeMargin',
          min: 0,
          max: 1000,
          step: 1,
          inputmode: 'numeric',
          value: String(curMargin),
          dataset: { hook: 'succ-size-margin' },
          onchange: e => {
            const v = e.target.value === '' ? 0 : +e.target.value;
            UI_STATE.sizeMargin = Number.isFinite(v) && v >= 0 && v <= 1000 ? v : 0;
            if (UI_STATE.sizePick === 'buffer') {
              UI_STATE.sizePick = null;
            }
            render();
          },
        });
        const modeCheck = hasExisting
          ? h('label.ah-check.ah-size-mode',
            h('input', {
              type: 'checkbox',
              id: 'suSizeMode',
              checked: UI_STATE.sizeMode === 'total',
              dataset: { hook: 'succ-size-mode' },
              onchange: e => {
                UI_STATE.sizeMode = e.target.checked ? 'total' : 'additional';
                UI_STATE.sizePick = null;
                render();
              },
            }),
            h('span', 'Count supply already in the plan toward this target'))
          : null;
        const selectedOpt = sized.ok && UI_STATE.sizePick && UI_STATE.sizePick !== 'full'
          ? sized.options.find(x => x.id === UI_STATE.sizePick && x.feasible && x.needed && x.p)
          : null;
        if (selectedOpt) {
          stagedShorter = { opt: selectedOpt, bed: s0.bed };
        }
        const choices = root.LRFAhead.sizeChoices(sized, {
          name: 'suSizeOpt',
          selected: stagedShorter ? stagedShorter.opt.id : 'full',
          onPick: opt => {
            UI_STATE.sizePick = opt.id;
            render();
          },
        });
        add(out, h('div.su-size-panel', { id: 'suSizePanel', dataset: { hook: 'succ-size-panel' } },
          h('div.su-size-controls',
            fld('Buffer (%)', marginInput),
            modeCheck),
          choices,
          h('p.su-note', 'Nothing is added until you press Add below. Choosing Fill the bed keeps the whole-bed succession.')));
      }
    }
    add(out, timingSummary(eng, crop, result));
    if (D.by === 'refill') {
      // fewer beds than asked had room for a first planting: one line, with the gardens that have room
      // fewer beds than asked: for want of room (with the gardens that have it), for want of dates (with the date the next would have had), or both
      const noun = spaceName(D.kind), NTH = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'], nth = k => NTH[k - 1] || `${num(k)}th`;
      for (const u of result.unplaced) {
        const room = (u.room || []).map(g => `${g.garden.name} (${plural(g.beds, noun)})`).join(', '), says = [];
        if (u.passed) says.push(`Only ${num(u.started)} of ${plural(u.asked, noun)} had room by ${day(u.to)}.${room ? ` Room on ${day(u.on)} in ${room}.` : ''}`);
        if (u.ranOut) {
          const canExtend = result.started.nextHarvest === 'harvest', frost = result.started.nextHarvest === 'frost';
          const choices = canExtend ? `fewer ${noun}s, a later last day, or first plantings closer together` : `fewer ${noun}s or first plantings closer together`;
          says.push(`${num(u.started)} of ${plural(u.asked, noun)} start by ${day(u.to)}: at ${plural(u.every, 'day')} apart the target for the ${nth(u.started + 1)} ${noun}'s ${D.datesFor === 'picking' ? 'first pick' : 'planting'} is ${day(u.next)}. ${frost ? 'Frost ends the season for this crop by that date. ' : ''}Ask for ${choices}.`);
        }
        if (says.length) add(out, h('p.su-said.su-none', { dataset: { hook: 'succ-refill-short' } }, h('i.dot.amber'), says.join(' ')));
      }
      if (n) add(out, bedTable(eng, crop, result.lanes, 'refill'));
    } else {
      add(out, noticeOf(eng, crop, result));
      if (n) add(out, bedTable(eng, crop, result.lanes, 'draft'));
      // every planting left out: no row is left to draw, but the way back still stands
      else if (D.drop.length) add(out, h('p.su-said.su-none', { dataset: { hook: 'succ-dropped' } }, `${plural(D.drop.length, 'planting')} left out. `, h('button.link', { type: 'button', dataset: { hook: 'succ-undrop' }, onclick: () => set({ drop: [] }) }, D.drop.length === 1 ? 'Put it back' : 'Put them back')));
    }
    const addLabel = stagedShorter
      ? `Add ${num(stagedShorter.opt.ft, 1)} ft planting`
      : (n ? `Add ${plural(n, 'planting')}` : 'Nothing to add');
    const onAdd = stagedShorter ? () => addShorter(stagedShorter.opt, crop, stagedShorter.bed) : addIt;
    add(out, h('div.su-foot',
      h('button.btn.primary', { type: 'button', id: 'suAdd', dataset: { hook: 'succ-add' }, disabled: !n, onclick: onAdd }, addLabel),
      n ? h('button.link', { type: 'button', dataset: { hook: 'succ-see' }, title: 'Drawn as ghosts on the Timeline, where they would go. Nothing is added.', onclick: () => { UI_STATE.shown = true; App.setView('timeline'); App.emit('ghost'); if (root.LRFTimeline && root.LRFTimeline.showGhosts) setTimeout(() => root.LRFTimeline.showGhosts(), 60); } }, 'See them on the Timeline') : null,
      h('button.btn', { type: 'button', dataset: { hook: 'succ-cancel' }, onclick: cancel }, 'Cancel'),
      h('span.su-foot-note', 'One step, and one Undo takes it back. No date is moved to make a planting fit.')));
  }
  function addShorter(opt, crop, bed) {
    const eng = App.seenEngine();
    if (!opt || !opt.p || !crop || !bed) return;
    const p = { ...opt.p, id: App.uid() };
    const ftLabel = `${num(opt.ft, 1)} ft`;
    const bedText = App.bedLabel(bed, eng);
    if (!App.addPlantings([p], `Plant ${lower(crop)} (${ftLabel} in ${bedText})`, { noPast: !D.alreadyStarted })) {
      render();
      return;
    }
    Object.assign(UI_STATE, {
      pick: 'draft',
      shown: false,
      removeAll: false,
      planning: false,
      menu: null,
      sizeOpen: false,
      sizePick: null,
      answer: {
        kind: 'added',
        text: `Added ${ftLabel} of ${lower(crop)} in ${bedText} (${day(E.s2d(opt.date))}).`,
        step: App.state.undo[App.state.undo.length - 1],
      },
    });
    render();
  }
  /** The draft added to the plan, as one step. Its id, or '' when the plan refused it. */
  function addIt() {
    memo = { eng: null, key: '', result: null };
    const eng = App.seenEngine(), result = current(), crop = eng.crop(D.cropId);
    if (!result || result.error || !result.sowings.length) { render(); return ''; }
    const n = result.sowings.length;
    if (!App.addRun(result, `Add a succession of ${lower(crop)}: ${plural(n, 'planting')}`, { allowPast: !!D.alreadyStarted })) { render(); return ''; }
    Object.assign(UI_STATE, { pick: result.run.id, shown: false, removeAll: false, planning: false, menu: null, sizeOpen: false, sizePick: null, answer: { kind: 'added', id: result.run.id, text: `Added ${plural(n, 'planting')} of ${lower(crop)}, as one succession.`, step: App.state.undo[App.state.undo.length - 1] } });
    render();
    return result.run.id;
  }
  function cancel() {
    Object.assign(UI_STATE, { shown: false, answer: null, planning: false, menu: null });
    Object.assign(UI_STATE, { sizeOpen: false, sizePick: null, sizeMargin: null, sizeMode: 'additional' });
    Object.assign(D, { drop: [], out: [], first: '', moved: {}, less: false, fresh: true, alreadyStarted: false, askedWindow: null });
    App.emit('ghost');
    render();
  }
  /** A new succession with nothing to start from: the page asks for the crop first, and fills the rest in from it (see seed). */
  function blank() { Object.assign(D, { cropId: '', varietyId: '', thing: '', gardenId: '', kind: 'bed', sourceId: '', drop: [], out: [], then: [], first: '', moved: {}, fresh: false, gardenHand: false, alreadyStarted: false, askedWindow: null }); }
  function startDraft(focus) {
    D.margin = App.weeklyOverplanting() ?? 0;
    D.less = false;
    if (focus) seed(focus); else blank();
    Object.assign(UI_STATE, { pick: 'draft', answer: null, shown: false, removeAll: false, planning: true, menu: null, allGardens: false, sizeOpen: false, sizePick: null, sizeMargin: null, sizeMode: 'additional' });
  }
  function newRun() { startDraft(); render(); }

  function weeklyOverplantingLine(crop, unit, want, margin) {
    const target = S.weeklyTarget(want, margin);
    return h('p.su-line', { dataset: { hook: 'succ-weekly-target' } }, `${margin}% weekly overplanting`,
      target > 0 && Number.isFinite(target) ? [' · target ', h('b', `${num(target, 3)} ${word(target, crop, unit)} a week`)] : null);
  }

  /** A kept succession's line in its own words: "1 bed every 14 days · Jun 1 to Jul 13", or its amount a week. */
  function runLine(eng, run, crop) {
    const noun = run.kind === 'containers' && run.sourceId ? 'block' : run.kind === 'bench' ? 'bench place' : spaceName(run.kind), unit = unitFor(eng, crop, run.thing, run.varietyId), dates = `${day(E.s2d(run.from))} to ${day(E.s2d(run.to))}`;
    if (run.reach === 'refill') return `${backToBack(+run.beds || 0, run.kind)} · ${dates}`;
    return run.by === 'amount' && run.want > 0 ? `${num(run.want, 1)} ${word(run.want, crop, unit)} a week${run.every ? `, a ${noun} every ${plural(run.every, 'day')}` : ''} · ${dates}` : `1 ${noun} every ${plural(run.every || 0, 'day')} · ${dates}`;
  }
  /**
   * The numbers missing from a kept succession (1, 2, 3, 5). The plan does not keep whether a planting found no bed, was left out or was taken
   * out later. How many it was drafted with: by days apart, from its own record as the solver lays it out (from its first date to its last,
   * every so many days); back to back, the last number it laid, which its record keeps (placedSlots, never more than the solver lays at a
   * time). So a number missing after the last one kept is said too. A succession whose record has no such number says only those below its last.
   */
  function missing(run, list, held) {
    const have = new Set([...list.map(x => x.p.run.n), ...held.map(w => w.run.n)]), from = E.s2d(run.from), to = E.s2d(run.to);
    const spaced = E.validDate(from) && E.validDate(to) && +run.every > 0 ? Math.floor(E.dayDiff(to, from) / +run.every) + 1 : 0;
    const placed = Number.isInteger(run.placedSlots) && run.placedSlots > 0 && run.placedSlots <= S.LIMIT ? run.placedSlots : 0, gaps = [];
    for (let k = 1; k <= Math.max(run.reach === 'refill' ? placed : spaced, Math.max(0, ...have) - 1); k++) if (!have.has(k)) gaps.push(k);
    return gaps;
  }
  /** The main part for a succession the plan keeps: one row a bed, its plantings solid, each opening the planting; and Remove succession. */
  function keptView(host, eng, run) {
    const sh = App.shows(eng);
    const crop = eng.crop(run.cropId) || { name: 'Crop', id: run.cropId };
    const list = S.runPlantings(eng.plan, run.id).filter(p => sh.planting(p)).map(p => ({ p, r: eng.calc(p) })).filter(x => x.r);
    const held = App.waiting().filter(w => w.run && w.run.id === run.id);
    const all = list.length + held.length;
    const out = h('section.card.su-out', { dataset: { hook: 'succ-kept' }, 'aria-label': 'Its plantings' });
    add(host, out);
    add(out, h('div.su-out-head',
      h('h3', { id: 'suTitle', dataset: { hook: 'succ-title' } }, `${crop.name}: original request · ${runLine(eng, run, crop).split(' · ')[0]}`),
      h('button.btn', { type: 'button', disabled: !all, dataset: { hook: 'succ-edit' }, onclick: () => editRun(run) }, 'Edit remaining plantings…')));
    add(out, h('p.frame-figs', { dataset: { hook: 'succ-kept-figs' } }, h('span', h('b', num(list.length)), list.length === 1 ? ' planting in the plan' : ' plantings in the plan'),
      h('span', 'original request from ', h('b', day(E.s2d(run.from))), ' to ', h('b', day(E.s2d(run.to)))), run.datesFor === 'picking' ? h('span', 'dates for picking') : h('span', 'dates for planting')));
    add(out, run.by === 'amount' ? weeklyOverplantingLine(crop, unitFor(eng, crop, run.thing, run.varietyId), run.want, run.margin ?? 0) : null);
    const refill = run.reach === 'refill', gaps = missing(run, list, held.filter(sh.planting));
    if (gaps.length) {
      const one = gaps.length === 1;
      const noun = spaceName(run.kind);
      const who = one ? `Planting ${num(gaps[0])} is` : `Plantings ${gaps.slice(0, -1).map(k => num(k)).join(', ')} and ${num(gaps[gaps.length - 1])} are`;
      const gapText = refill
        ? `${who} not in the plan: ${one ? 'it was' : 'they were'} left out or taken out since the succession was added.`
        : `${who} not in the plan: no ${noun} was free when the succession was added, or ${one ? 'it was' : 'they were'} left out or taken out since. To add ${one ? 'it, place a planting' : 'them, place plantings'} on the Map or Timeline, or start a new succession.`;
      add(out, h('p.su-said.su-none', { dataset: { hook: 'succ-kept-gap', n: gaps.join(',') } }, h('i.dot.amber'), gapText));
    }
    // one row a bed, in the order the succession first takes them
    const lanes = [];
    for (const x of list.sort((a, b) => a.p.run.n - b.p.run.n)) {
      let lane = lanes.find(l => l.bed.id === x.r.b.id);
      if (!lane) lanes.push(lane = { bed: x.r.b, sowings: [] });
      lane.sowings.push(memberOf(eng, x.p, x.r));
    }
    if (lanes.length) add(out, bedTable(eng, crop, lanes, 'kept'));
    // a planting of it sent to To place waits with its mark of the succession: said here, and taken out with it when asked
    if (held.length) out.append(h('p.su-note', { dataset: { hook: 'succ-kept-waiting' } }, `${plural(held.length, 'planting')} of it ${held.length === 1 ? 'waits' : 'wait'} under To place, with no bed yet.`));
    for (const w of held.sort((x, y) => x.run.n - y.run.n)) {
      const variety = eng.variety(w.varietyId), date = E.s2d(w.date);
      out.append(h('button.link', { type: 'button', dataset: { hook: 'succ-waiting-link', waiting: w.id }, onclick: () => {
        App.setDate(date); App.setView('timeline'); App.select({ type: 'waiting', id: w.id });
      } }, `${num(w.run.n)} · ${variety?.name || crop.name} · ${day(date)} · To place`));
    }
    if (!all) out.append(h('p.su-note', { dataset: { hook: 'succ-kept-none' } }, 'None of its plantings is in the plan now.'));
    const removalText = () => UI_STATE.removeAll && all ? 'The succession and its plantings go, as one step.' : 'Its plantings stay, as plain plantings. One Undo puts the succession back.';
    const removalNote = h('span.su-foot-note', { dataset: { hook: 'succ-remove-effect' }, 'aria-live': 'polite' }, removalText());
    const tick = h('input', { type: 'checkbox', checked: UI_STATE.removeAll, dataset: { hook: 'succ-remove-all' }, onchange: e => {
      UI_STATE.removeAll = e.target.checked;
      removalNote.textContent = removalText();
    } });
    add(out, h('div.su-foot', h('button.btn', { type: 'button', dataset: { hook: 'succ-remove' }, onclick: () => removeIt(run, all) }, 'Remove succession'),
      all ? h('label.su-tick', tick, h('span', `Take its ${plural(all, 'planting')} out too`)) : null,
      removalNote));
  }
  async function editRun(run) {
    let records;
    try { records = await App.runEditRecords(); } catch (_) { UI.toast('The work recorded for this succession could not be read. Load its copy again to edit it.'); return; }
    const plan = App.state.plan, drop = new Set();
    const number = (label, value, min, max) => h('input', { type: 'number', value, min, max, step: 1, 'aria-label': label });
    const shift = number('Shift planting dates by days', '0', -366, 366), every = number('Days between planting slots', '', 1, 366);
    every.placeholder = 'Keep spacing';
    const previewArea = h('div'), apply = h('button.btn.primary', { type: 'button', disabled: true, dataset: { hook: 'succ-edit-apply' } }, 'Apply changes');
    const sheet = h('dialog.dialog.run-edit', { 'aria-label': 'Edit remaining plantings' });
    let result;
    const refresh = () => {
      result = App.previewRunEdit(run.id, { shift: shift.value, every: every.value, drop: [...drop] }, records);
      const eng = App.state.engine, fmt = (a, b) => a === b ? a : a + ' → ' + b;
      const dated = date => date.getFullYear() === App.planYear() ? day(date) : day(date) + ', ' + date.getFullYear();
      const schedule = (engine, p) => {
        if (!p) return ['Skip', '—', '—'];
        const r = p.bedId ? engine.calc(p) : S.about(engine, p)?.r;
        return r ? [dated(r.sow || r.field), dated(r.field), r.harvestDays ? dated(r.first) : '—'] : ['—', dated(E.s2d(p.date)), '—'];
      };
      const row = (...cells) => h('tr', cells.map(c => h('td', c)));
      clear(previewArea);
      if (result.rows) {
        const body = h('tbody');
        for (const m of result.rows) {
          const a = schedule(eng, m.before), b = schedule(result.next, m.after), p = m.before;
          const tick = h('input', { type: 'checkbox', 'aria-label': 'Skip planting ' + p.run.n, checked: drop.has(p.id), onchange: e => { if (e.target.checked) drop.add(p.id); else drop.delete(p.id); refresh(); } });
          body.append(row(p.run.n + ' · ' + (p.bedId ? App.bedLabel(eng.bedOf(p.bedId), eng) : 'To place'), ...a.map((v,i) => fmt(v,b[i])), m.locked ? 'Recorded' : tick));
        }
        add(previewArea, h('table.run-edit-table', h('thead', h('tr', ['Space', 'Sow', 'Plant', 'First pick', 'Skip'].map(t => h('th', t)))), body));
        if (result.ops.length) add(previewArea, h('details', { open: true }, h('summary', 'Weekly forecast to sell'),
          result.weeks.length ? h('ul', result.weeks.map(w => h('li', dated(w.start) + ' · ' + w.name + ' · ' + num(w.was, 1) + ' → ' + num(w.total, 1) + ' ' + w.unit))) : 'Weekly totals stay the same.'));
      }
      const stale = plan !== App.state.plan;
      if (result.error || stale) add(previewArea, h('p', { role: 'alert' }, stale ? 'The plan changed. Close and reopen this edit.' : result.error));
      apply.disabled = !!result.error || stale || !result.ops?.length;
    };
    apply.onclick = () => {
      if (!App.applyRunEdit(result)) return;
      sheet.close();
      UI_STATE.answer = { kind: 'edited', id: run.id, text: 'Saved the changes to this succession.', step: App.state.undo.at(-1) };
      render();
    };
    shift.oninput = every.oninput = refresh;
    add(sheet, h('h2', 'Edit remaining plantings'), h('p', 'Recorded work stays in place. Skipping a planting leaves its slot open.'),
      run.reach === 'refill' ? h('div.su-pair', h('label.fld', 'Shift planting dates by days', shift), h('p.su-line', { dataset: { hook: 'succ-edit-no-every' } }, 'Back to back plantings follow each bed as it clears, so they are not spaced again here. Shift moves them all by the same days.'))
        : h('div.su-pair', h('label.fld', 'Shift planting dates by days', shift), h('label.fld', { dataset: { hook: 'succ-edit-every' } }, 'Days between planting slots', every)), previewArea,
      h('div.dialog-actions', h('button.btn', { type: 'button', onclick: () => sheet.close() }, 'Cancel'), apply));
    sheet.addEventListener('close', () => sheet.remove(), { once: true });
    document.body.append(sheet); refresh(); sheet.showModal();
  }
  function removeIt(run, n) {
    const eng = App.seenEngine(), crop = eng.crop(run.cropId), all = UI_STATE.removeAll && n > 0;
    if (!App.removeRun(run.id, { plantings: all })) { render(); return; }
    Object.assign(UI_STATE, { pick: 'draft', removeAll: false, answer: { kind: 'removed', id: run.id, text: all ? `Removed the succession of ${lower(crop)} and its ${plural(n, 'planting')}.` : `Removed the succession of ${lower(crop)}; its ${plural(n, 'planting')} stay as plain plantings.`, step: App.state.undo[App.state.undo.length - 1] } });
    render();
  }

  /** The successions at the left, "In the plan": the one being planned, then each the plan keeps. */
  function runsList(eng) {
    const kept = App.runs().filter(runShown), crop = eng.crop(D.cropId), sh = App.shows(eng), unitWord = crop ? word(+D.want || 0, crop, unitFor(eng, crop, D.thing, D.varietyId)) : '';
    const row = (picked, photo, name, detail, wordAt, data, onclick) => h('button.row.su-run' + (picked ? '.on' : ''), { type: 'button', 'aria-pressed': String(picked), dataset: data, onclick }, photo, h('span', h('b.row-name', name), h('span.row-detail', detail), h('span.row-word', { dataset: { hook: 'succ-run-word' } }, wordAt)));
    return h('aside.card.su-runs', { 'aria-label': 'Successions in the plan', dataset: { hook: 'succ-runs' } },
      h('div.su-runs-head', h('h3', 'In the plan'), h('button.btn.small', { type: 'button', dataset: { hook: 'succ-new' }, title: 'Start planning a new succession', onclick: newRun }, 'New succession')),
      crop && UI_STATE.planning ? row(UI_STATE.pick === 'draft', T.el({ varietyId: D.varietyId || undefined, cropId: crop.id, color: eng.cropColor(crop), label: crop.name, size: 40 }), crop.name,
        D.by === 'refill' ? `${backToBack(+D.beds || 0, D.kind)} · ${day(E.s2d(D.from))} to ${day(E.s2d(D.to))}` : D.by === 'amount' ? `${num(+D.want || 0, 1)} ${unitWord} a week · ${day(E.s2d(D.from))} to ${day(E.s2d(D.to))}` : `1 ${D.kind === 'bed' ? 'bed' : blockName()} every ${plural(+D.every || 0, 'day')} · ${day(E.s2d(D.from))} to ${day(E.s2d(D.to))}`,
        'Being planned', { hook: 'succ-run', run: 'draft' }, () => { UI_STATE.pick = 'draft'; render(); }) : null,
      kept.map(run => { const c = eng.crop(run.cropId) || { name: 'Crop', id: run.cropId }, n = S.runPlantings(eng.plan, run.id).length + App.waiting().filter(w => w.run && w.run.id === run.id && sh.planting(w)).length;   // placed and under To place
        return row(UI_STATE.pick === run.id, T.el({ varietyId: run.varietyId, cropId: c.id, color: eng.cropColor(c), label: c.name, size: 40 }), c.name, 'Requested: ' + runLine(eng, run, c), plural(n, 'planting'), { hook: 'succ-run', run: run.id }, () => { if (UI_STATE.pick !== run.id) UI_STATE.removeAll = false; UI_STATE.pick = run.id; render(); }); }),
      kept.length || (crop && UI_STATE.planning) ? null : h('p.su-note', { dataset: { hook: 'succ-runs-none' } }, 'No succession is in the plan yet.'));
  }
  /** The one answer to the last action taken here, with its Undo while it is still the last step. */
  function answerLine() {
    const a = UI_STATE.answer;
    if (!a) return null;
    if (a.step && !App.state.undo.includes(a.step)) {
      UI_STATE.answer = null;
      return null;
    }
    const last = App.state.undo[App.state.undo.length - 1];
    const can = last && last === a.step;
    return h('p.su-answer', { role: 'status', dataset: { hook: 'succ-answer' } }, h('i.dot.green'), a.text, can ? h('button.btn.small', { type: 'button', dataset: { hook: 'succ-undo' }, onclick: () => { App.undo(); UI_STATE.answer = null; UI_STATE.menu = null; UI_STATE.pick = a.kind === 'added' ? 'draft' : a.id; if (a.kind === 'added') UI_STATE.planning = true; render(); } }, 'Undo') : null);
  }
  let helpBtn = null;
  let pendingFocus = null;
  function focusTargetOf(node) {
    if (!node || !node.closest) return null;
    const ctrl = node.closest('input, select, textarea, button');
    if (ctrl) return ctrl;
    const lbl = node.closest('label');
    return lbl && lbl.control ? lbl.control : null;
  }
  function controlKey(host, el) {
    if (!host || !el) return null;
    if (el.id) return { id: el.id };
    const idx = [...host.querySelectorAll('input, select, textarea, button')].indexOf(el);
    return idx >= 0 ? { idx, tag: el.tagName } : null;
  }
  function findControl(host, key) {
    if (!host || !key) return null;
    if (key.id) {
      const byId = document.getElementById(key.id);
      return byId && host.contains(byId) ? byId : null;
    }
    const byIdx = host.querySelectorAll('input, select, textarea, button')[key.idx];
    return byIdx && byIdx.tagName === key.tag ? byIdx : null;
  }
  function render() {
    if (!App.state.ready || App.state.view !== 'succession') {
      pendingFocus = null;
      dirty = true;
      return;
    }
    dirty = false;
    const host = $('suWrap'), eng = App.seenEngine(), keep = host.parentElement.scrollTop;
    const curActive = document.activeElement;
    const focusOutside = !!curActive && curActive !== document.body && !host.contains(curActive);
    const active = curActive && host.contains(curActive) ? controlKey(host, curActive) : null;
    const restoreKey = focusOutside ? null : (pendingFocus || active);
    pendingFocus = null;
    // the page opened from its tab asks for the crop (it opened on a draft of the first crop listed, 0.97); a crop gone from the plan is asked again
    if (UI_STATE.planning && D.fresh) startDraft();
    else if (UI_STATE.planning && !eng.crop(D.cropId)) blank();
    const kept = App.runs().filter(runShown);
    if (UI_STATE.pick !== 'draft' && !kept.some(r => r.id === UI_STATE.pick)) UI_STATE.pick = 'draft';
    if (D.cropId) {
      const sh = App.shows(eng);
      const curCrop = eng.crop(D.cropId);
      const source = sourceOf(eng);
      const kindHidden = (D.kind === 'tower' && !sh.towers) || ((D.kind === 'crates' || D.kind === 'containers') && !sh.crates);
      const gardenHidden = D.gardenId && !eng.plan.beds.some(b => b.gardenId === D.gardenId && sh.bed(b));
      if (!plans(eng, curCrop, source)) blank();
      else if (kindHidden || gardenHidden) seed({ cropId: D.cropId });
    }
    if (UI_STATE.planning) settle(eng);
    if (!helpBtn) helpBtn = UI.help(() => {
      const sh = App.shows();
      const places = [sh.towers ? 'bed or tower' : 'bed', sh.crates ? 'a block of containers' : '', 'or a planting’s trays on a bench'].filter(Boolean);
      return h('p', h('b', 'A succession'), ' is one crop planted again and again through the season so that it is picked without a gap, kept as one. Each ', h('b', 'planting'), ` of it is one whole ${places.join(', ')}. Nothing is added until Add is pressed, and one Undo takes a succession back.`);
    }, () => $('suWrap'), null, { id: 'suHelp', label: 'What a succession is', hook: 'succ-help' });
    const ids = new Set(kept.map(r => r.id)), sh = App.shows(eng), inRuns = [...App.state.plan.plantings, ...App.waiting()].filter(p => p.run && ids.has(p.run.id) && sh.planting(p)).length;   // placed and under To place, of the runs kept
    const main = h('div.su-main');
    const run = UI_STATE.pick !== 'draft' ? kept.find(r => r.id === UI_STATE.pick) : null;
    add(clear(host),
      h('header.su-head', h('h2', { dataset: { hook: 'succ-page-title' } }, 'Successions'), helpBtn, h('button.btn.small', { type: 'button', dataset: { hook: 'succ-from-crop' }, title: 'The crops with weeks of nothing to pick, and what fills them', onclick: () => App.setView('sowings') }, 'From A Crop'), root.LRFMapPage && roomOnMap() ? h('button.btn.small', { type: 'button', dataset: { hook: 'succ-on-map' }, title: 'The successions in the plan, on their beds and week by week', onclick: () => seeOnMap() }, 'On the Map') : null,
        h('p.frame-figs', { dataset: { hook: 'succ-figs' } }, kept.length
          ? [h('span', h('b', num(kept.length)), kept.length === 1 ? ' succession in the plan' : ' successions in the plan'), h('span', h('b', num(inRuns)), inRuns === 1 ? ' planting in them' : ' plantings in them')]
          : h('span', 'No succession kept yet. Plantings made one at a time are not counted here.'))),
      answerLine(),
      h('div.su-body', runsList(eng), main));
    if (run) keptView(main, eng, run);
    else if (UI_STATE.planning) draftView(main, eng);
    else add(main, h('div.card.su-out', { dataset: { hook: 'succ-idle' } }, h('p.su-note', 'No succession is being planned. A succession is one crop planted again and again, kept as one.'), h('div.su-foot', h('button.btn.primary', { type: 'button', dataset: { hook: 'succ-new-main' }, onclick: newRun }, 'New succession'))));
    host.parentElement.scrollTop = keep;
    if (UI_STATE.menu != null) {
      placeMenu(host);
    } else if (restoreKey && (!document.activeElement || document.activeElement === document.body || host.contains(document.activeElement))) {
      const again = findControl(host, restoreKey);
      if (again && !again.disabled) again.focus({ preventScroll: true });
    }
  }
  function init() {
    App.on('plan', () => { memo = { eng: null, key: '', result: null }; render(); });
    App.on('view', () => { if (App.state.view === 'succession') { if (UI_STATE.shown) { UI_STATE.shown = false; App.emit('ghost'); } Object.assign(D, { moved: {}, less: false }); render(); } else if (dirty) { /* drawn when it is opened */ } });
    App.on('date', () => { if (App.state.view === 'succession') render(); });
    const clearPending = () => {
      setTimeout(() => { pendingFocus = null; }, 0);
    };
    // a planting's choice closes on a press anywhere else. It is closed where it stands: drawing the page again here would take away the
    // control under the press before its click, and that press (Add, Cancel, a garden) would be lost
    document.addEventListener('pointerdown', e => {
      const host = $('suWrap');
      if (host && host.contains(e.target)) {
        const target = focusTargetOf(e.target);
        pendingFocus = target && host.contains(target) && !target.disabled ? controlKey(host, target) : null;
      } else {
        pendingFocus = null;
      }
      if (UI_STATE.menu == null || e.target.closest('.su-menu, .su-press')) return;
      UI_STATE.menu = null;
      for (const m of document.querySelectorAll('.su-menu')) m.remove();
      for (const b of document.querySelectorAll('.su-press[aria-expanded="true"]')) b.setAttribute('aria-expanded', 'false');
    }, true);
    document.addEventListener('focusout', e => {
      const host = $('suWrap');
      if (!host || !host.contains(e.target)) return;
      if (e.relatedTarget && host.contains(e.relatedTarget)) {
        const target = focusTargetOf(e.relatedTarget);
        pendingFocus = target && !target.disabled ? controlKey(host, target) : null;
        clearPending();
      } else {
        pendingFocus = null;
      }
    }, true);
    document.addEventListener('pointerup', clearPending, true);
    document.addEventListener('pointercancel', clearPending, true);
  }
  root.LRFSuccessions = { init, open, page, ghosts, plans, canStartHere, render, current, state: { D, UI: UI_STATE },
    // what js/mapsuccession.js and js/sulines.js plan with on the Map
    roomOnMap,
    draft: { start: startDraft, begin, add: addIt, cancel, changeCrop, setByHand, peek, selectGarden, gardens: bedGardens, spaces: gardenSpaces, free: freeByGarden, crops, things: thingsFor, word, unit: unitFor, usual: (eng, crop) => String(round(wantedFor(eng, crop))), spacedOut, today: draftToday },
    kept: { shown: runShown, line: runLine, missing, onMap: seeOnMap } };
})(window);

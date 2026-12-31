/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The sowings of one crop, planned from the crop: the weeks with nothing to pick, the fewest sowings that fill them in beds, towers or crates
 * that stand open, and the changes that move or take out a sowing already planned. A page asks; nothing here touches the page or the plan.
 *
 *   read(eng, { year, today, shows })   what a page asks, for the plan of `eng` as it stands on `today`. shows: the farm's parts in use (js/features.js, view)
 *     .weeks              the weeks of the year, as the Forecast has them
 *     .crops()            every crop that is picked this year, by itself: { id, name, unit, group, price, list, kinds, have, total, worth, sown, first, last, gaps, rests }
 *                           have: what there is each week; kinds: its plantings by the kind of space; grown: its most grown variety, whose summer it is read by; sown: on how many days it goes in
 *                           gaps: three weeks or more with none, still to come; rests: the other weeks with none between its first and its last
 *     .others()           the crops that are not in the plan and could still be picked this year, the first to sow first: as in crops(), and
 *                           isNew; sow: the first day it can be sown; one, oneWorth: what a bed sown then gives; seeds: whether there is seed of it on hand;
 *                           unsure: its yield is a starting value nobody has checked. gaps: the weeks it could be picked in; hot: too hot between them
 *     .setInFall()        those of them that are set one fall and picked the next year: bulbs and cloves, by name
 *     .places(id)         the gardens it may go in, by kind of space, those that grow it first
 *     .propose(id, ask)   the sowings that answer `ask`: { sowings, n, own, units, worth, open, rate, every, each, missed, run } or with { error }
 *                           n: how many were tried for, those left out or without a place among them
 *     .lengths(id, ask)   what a proposal of beds would give at other lengths: { cap, list: [{ ft, each, enough }] }, the longest first. cap: the longest of
 *                           its beds, in feet; each: what one sowing then gives; enough: the shortest that still comes to the amount a week
 *     .seedFor(sowings)   the seed they take of each variety: [{ key, varietyId, unit, need, have, grams, counted }]. grams: seed kept by weight,
 *                           which nothing turns into a number of seeds. counted: whether each packet was, this year
 *     .fits(id, ask, n)   the beds sowing n of a proposal could stand in on its own day, the others in place
 *     .add(id, ask)       what puts a proposal in the plan: { run, sowings } for App.addRun where it is of beds, else { ops } for App.commit
 *     .next(id)           what is planned of it and not begun, a sowing at a time, the first first
 *     .move(ids, days)    { ops, next } that sets a sowing that many days later, or { why } where it can't stand there
 *     .takeOut(ids)       { ops } that takes it out of the plan, or { why }
 *
 *   ask: { kind, from, to, n, each, ft, want, way, off, out, moved }
 *     from, to  the weeks to fill, as days. n: how many sowings, 0 for as few as leave no week empty. each: towers at a time
 *     ft        how much of its bed a sowing takes, in feet from the bed's end; 0 for all of it
 *     want      an amount a week; sowings are added until the weeks reach it on average
 *     way       'earlier' or 'later': not a gap, but weeks before its first picking or after its last
 *     off       gardens left out. out: sowings left out, by number. moved: { [number]: { date, bedId, varietyId } }, set by hand
 *
 * A sowing is { n, beds, sow, plant, first, last, units, frost, list: [{ p, r }] }; of towers or crates also { count, starts, others }:
 * how many, what is started for them (js/shortweeks.js, starts) and the other crops that stand in the same ones.
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = node ? factory(require('./engine.js'), require('./forecast.js'), require('./succession.js'), require('./rails.js'), require('./trays.js'), require('./shortweeks.js'), require('./towerjob.js'), require('./cratejob.js'), require('./seedlib.js'))
    : factory(root.LRFEngine, root.LRFForecast, root.LRFSuccession, root.LRFRails, root.LRFTrays, root.LRFShortWeeks, root.LRFTowerJob, root.LRFCrateJob, root.LRFSeedLib);
  if (node) module.exports = api;
  else root.LRFCropSowings = api;
})(typeof self !== 'undefined' ? self : this, function (E, F, S, Rails, Trays, Short, Towers, Crates, Seeds) {
  'use strict';
  const TINY = 1e-6, WEEK = 7, HOT = 4;   // HOT: so many days of a week in the crop's own summer gap, and the week is too hot for it, not empty
  const FEW = 6, MOST = 9;                // sowings offered at most: for weeks with none, and for an amount a week
  const TRIES = 8;                        // spacings tried for the weeks before its first picking or after its last
  const FASTEST = 0.7;                    // the share of its days to picking, as planned, that a crop could at best do with in a warmer month
  const HALF = 183;                       // days looked ahead and back for the nearest a season allows
  const AFAR = 8;                         // weeks before its first planting or after its last that towers and crates are tried in
  const SLIPS = [0, -1, 1, -2, 2, -3, 3, -7, 7];   // days a planting of towers or crates may come sooner or later than the day that would suit the weeks best
  const OPEN_UNTIL = '11-30';             // open ground is not counted on after this day, where the farm names no last picking of its own: too little light to grow by
  const iso = E.d2s, day = E.s2d, add = E.addDays, apart = E.dayDiff;
  const sum = (list, of) => list.reduce((n, x) => n + of(x), 0);
  const early = (list, of) => new Date(Math.min(...list.map(x => +of(x)))), late = (list, of) => new Date(Math.max(...list.map(x => +of(x))));
  const start = r => r.sow || r.field;

  function read(eng, { year, today, shows = null }) {
    const model = F.build(eng, { year, use: 'commercial' }), weeks = F.periods(model, 'week'), memo = new Map(), begin = day(today);
    const kept = (key, make) => {
      if (!memo.has(key)) memo.set(key, make());
      return memo.get(key);
    };
    const withOps = (of, ops) => {
      const plantings = of.plan.plantings.slice();
      for (const { before, after } of ops) {
        const i = before ? plantings.findIndex(p => p.id === before.id) : -1;
        if (i < 0) plantings.push(after);
        else plantings.splice(i, 1, ...(after ? [after] : []));
      }
      return E.create({ ...of.plan, plantings }, eng.lib);
    };
    const having = list => withOps(eng, list.map(p => ({ before: null, after: p })));
    const kindOf = p => eng.spaceKind(eng.bedOf(p.bedId)), gardenOf = bedId => eng.bedOf(bedId).gardenId;
    const weekly = row => weeks.map(w => (row ? F.sum(row.days, w.i0, w.i1) : 0));
    /** What these plantings and no others give of the crop: { weeks, units, worth, by }, by: how much each planting gives. */
    function alone(list, crop) {
      const of = new Map(list.map(x => [x.p, x.r])), only = { ...eng, plan: { ...eng.plan, plantings: list.map(x => x.p) }, calc: p => of.get(p) || eng.calc(p) };
      const row = list.length ? F.build(only, { year, use: 'commercial' }).rows.find(r => r.key === crop.key) : null;
      return { weeks: weekly(row), units: row ? row.total : 0, worth: row ? row.worth : 0, by: new Map(row ? row.plantings.map(q => [q.p.id, q.inYear]) : []) };
    }

    // ── the crops ──
    /** Weeks with none from the first picking to the last that are no gap: too hot for the crop, or too few to call one. */
    function restsOf(c) {
      const out = [], used = c.have.map((n, k) => (n > TINY ? k : -1)).filter(k => k >= 0);
      for (let k = used[0]; k <= used[used.length - 1]; k++) {
        const w = weeks[k], last = out[out.length - 1];
        if (c.have[k] > TINY || c.empty.some(g => w.start >= g.from && w.end <= g.to)) continue;
        if (last && last.k === k - 1 && last.hot === hot(c, w)) Object.assign(last, { k, to: w.end, n: last.n + 1 });
        else out.push({ k, from: w.start, to: w.end, hot: hot(c, w), n: 1 });
      }
      return out.map(({ k, ...x }) => x);
    }
    const hot = (c, w) => eng.blackoutOverlapDays(eng.crop(c.id), w.start, w.end, c.grown) >= HOT;
    const crops = () => kept('crops', () => {
      const can = new Set(S.candidates(eng, false).map(c => c.id)), rows = new Map(), now = weeks.find(w => w.end >= begin);
      // a crop sold as more than one thing is read by its own line; one that is only sold as another thing, by what it gives most of
      for (const row of model.rows) {
        const had = rows.get(row.cropId);
        if (row.group === 'micro' || !(row.total > TINY) || !row.plantings.length || !can.has(row.cropId)) continue;
        if (!had || (!row.thing && had.thing) || (!row.thing === !had.thing && row.total > had.total)) rows.set(row.cropId, row);
      }
      return [...rows.values()].map(row => {
        const crop = eng.crop(row.cropId), list = row.plantings.map(q => ({ p: q.p, r: q.r })), kinds = {}, grown = (row.varieties || []).map(v => eng.variety(v.id)).find(v => v && v.active !== false && !v.deleted), empty = now ? S.emptyWeeks(eng, model, row) : [];
        for (const x of list) (kinds[kindOf(x.p)] = kinds[kindOf(x.p)] || []).push(x);
        const c = { id: crop.id, key: row.key, thing: row.thing || '', name: crop.name, unit: row.unit, group: row.group, price: row.worth / row.total, list, kinds, grown, have: weekly(row), total: row.total, worth: row.worth, first: row.first, last: row.last };
        const open = empty.filter(g => g.to >= now.start && !S.gapHidden(eng.plan, row, g));   // of a gap that has begun, only what is still to come
        return { ...c, sown: new Set(list.map(x => x.p.date)).size, gaps: open.map(g => ({ from: iso(g.from < now.start ? now.start : g.from), to: iso(g.to) })), rests: restsOf({ ...c, empty: open }) };
      });
    });
    const crop = id => crops().find(c => c.id === id) || others().find(c => c.id === id) || null;

    // ── the crops that are not in the plan ──
    const unplanted = () => kept('unplanted', () => {
      const used = new Set(eng.plan.plantings.map(p => p.cropId));
      return S.candidates(eng, false).filter(c => !used.has(c.id));
    });
    const inFall = c => ['bulb', 'clove'].includes(c.plantingMaterial);
    const setInFall = () => unplanted().filter(inFall).map(c => c.name);
    /** The gardens whose beds it may go in and be sold from: open ground where the farm has any for it, else under cover. */
    function grounds(c) {
      const all = S.runGardens(eng, c).filter(g => g.kind === 'bed' && seen(g) && bedsIn(c, g.garden.id).length), field = all.filter(g => g.garden.type === 'field');
      return (field.length ? field : all).map(g => g.garden.id);
    }
    /** The bed a crop with none yet is judged by: the first of the usual length, in the ground that can be planted soonest. */
    function usualBed(c) {
      const all = grounds(c).flatMap(id => bedsIn(c, id)), opens = b => +(coldUntil(c, b) || 0), soonest = Math.min(...all.map(opens)), beds = all.filter(b => opens(b) === soonest), long = beds.map(b => eng.capOf(b)).sort((a, b) => a - b);
      return beds.find(b => eng.capOf(b) === long[(long.length - 1) >> 1]) || null;
    }
    /** The day the farm's cold ground wakes up, under a cover whose frost ends `ahead` days before the field's: the plan's first planting in it, or that much before the field's first cool crops where that is sooner or nothing is planted. */
    const wakes = ahead => kept(`wakes|${ahead}`, () => {
      const first = S.unheatedStart(eng), cool = add(day(`${year}-${eng.plan.settings.firstCoolField || '04-15'}`), -ahead);
      return first && first < cool ? first : cool;
    });
    /** Before this day a crop is not offered for a bed under cover with no heat. Days to harvest are the same in every month here, so nothing else keeps it from New Year's Day. */
    function coldUntil(c, bed) {
      const g = eng.gardenOf(bed), own = eng.firstFieldDate(eng.crop(c.id), bed, year);   // the day the garden opens, and for a tender crop its last frost
      if (g.type === 'greenhouse' || g.type === 'field') return null;
      return eng.gWindow(g, year).open ? own : new Date(Math.max(wakes(+g.frostOffset || 0), own || 0));
    }
    /** What a run of a crop that is not in the plan yet is held to, bed by bed. */
    const held = c => (c.isNew ? { notBefore: bed => coldUntil(c, bed) } : {});
    /** The varieties of a crop there is seed of, the one that sows the most beds first. at: any planting of the crop. */
    function onHand(c, at) {
      const shelf = Seeds.stock(eng.plan.seedInventory), held = (key, unit) => (shelf[`${key}|${unit}`] || {}).onHand || 0, sows = v => {
        const s = Seeds.sowing(eng, { ...at, varietyId: v.id });
        // for a bed nothing says how many seeds a gram holds: seed by weight is seed on hand, and comes after what can be counted
        return !s ? 0 : s.amount > 0 && held(s.key, s.stockUnit) / s.amount || (held(s.key, 'g') > 0 ? TINY : 0);
      };
      return eng.varietiesOf(c.id).map(v => ({ v, beds: sows(v) })).filter(x => x.beds > 0).sort((a, b) => b.beds - a.beds).map(x => x.v);
    }
    /** Whether there is seed of the crop that names no variety. */
    const anyOf = c => {
      const shelf = Seeds.stock(eng.plan.seedInventory);
      return ['seeds', 'g', 'plants'].some(unit => (shelf[`c:${c.id}|${unit}`] || {}).onHand > 0);
    };
    /** One bed of it tried a week at a time over the year: when it can be sown, the weeks it could be picked in, and what the first bed gives. */
    function other(c) {
      const bed = usualBed(c);
      if (!bed) return null;
      const at = { id: 'other', cropId: c.id, bedId: bed.id, date: iso(weeks[weeks.length >> 1].start) }, seeds = onHand(c, at), loose = !seeds.length && anyOf(c), grown = seeds[0] || (loose ? undefined : eng.varietiesOf(c.id)[0]), end = weeks[weeks.length - 1].end, cold = coldUntil(c, bed);
      const sown = date => {
        const p = { ...at, date: iso(date), ...(grown ? { varietyId: grown.id } : {}) }, r = eng.evaluate(p);
        return r && r.harvestDays > 0 && r.first >= weeks[0].start && r.first <= end && start(r) >= begin && !S.seasonTrouble(eng, p, r) && !(cold && r.field < cold) ? { p, r } : null;
      };
      const tries = weeks.map(w => sown(w.start)).filter(Boolean);
      if (!tries.length) return null;
      // the season opens and shuts on a day, not on a Monday
      for (let x = tries[0]; x; x = sown(add(tries[0].r.field, -1))) tries[0] = x;
      for (let x = tries[tries.length - 1]; x; x = sown(add(tries[tries.length - 1].r.field, 1))) tries[tries.length - 1] = x;
      const [{ p, r }] = tries, own = eng.plan.settings.lastPicking, stop = eng.gardenOf(bed).type === 'field' ? day(`${year}-${own && own.v === 1 && own.field || OPEN_UNTIL}`) : end, last = new Date(Math.min(stop, late(tries, x => x.r.last)));
      const row = r.first <= stop ? F.build({ ...eng, plan: { ...eng.plan, plantings: [p] }, calc: q => (q === p ? r : eng.calc(q)) }, { year, use: 'commercial' }).rows.filter(x => x.cropId === c.id).sort((a, b) => !!a.thing - !!b.thing || b.total - a.total)[0] : null;
      if (!row || !(row.total > TINY)) return null;
      const gaps = [];
      let run = null, hotAt = false;
      for (const w of weeks) {
        const warm = eng.blackoutOverlapDays(c, w.start, w.end, grown) >= HOT, can = !warm && w.start <= last && tries.some(x => x.r.first <= w.end && x.r.last >= w.start);
        if (warm && gaps.length) hotAt = true;
        if (can && !run) gaps.push(run = { from: iso(w.start > r.first ? w.start : r.first), hot: hotAt });
        if (can) run.to = iso(w.end < last ? w.end : last);
        else run = null;
        if (can) hotAt = false;
      }
      if (!gaps.length) return null;
      const y = eng.yieldOf(p, r), hf = eng.harvestFor(c.id, grown && grown.id);
      return { id: c.id, key: row.key, thing: row.thing || '', name: c.name, unit: row.unit, group: row.group, price: row.worth / row.total, list: [{ p, r }], kinds: {}, grown, have: weeks.map(() => 0), total: 0, worth: 0, sown: 0, first: r.first, last,
        gaps: gaps.map(({ from, to }) => ({ from, to })), hot: gaps.some(g => g.hot), rests: [], isNew: true, sow: start(r), one: row.total, oneWorth: row.worth, seeds: seeds.length > 0 || loose, unsure: !!(y && !y.own && y.by === 'default' && hf && hf.open && hf.open.yield) };
    }
    const others = () => kept('others', () => unplanted().filter(c => !inFall(c)).map(other).filter(Boolean).sort((a, b) => a.sow - b.sow || a.name.localeCompare(b.name)));
    /** For how many days one planting of it is picked: the middle one of those in the plan. */
    function lasts(c, kind) {
      const all = (c.kinds[kind] || c.list).map(x => x.r.harvestDays).sort((a, b) => a - b);
      return Math.max(WEEK, all[all.length >> 1]);
    }

    // ── where ──
    const sells = bed => !F.useOfBed(eng, bed).personal;
    /** The beds of a garden it may go in and be sold from, in the order they are taken. */
    const bedsIn = (c, gardenId) => S.spaces(eng, eng.crop(c.id), [gardenId]).filter(b => eng.spaceKind(b) === 'bed' && sells(b));
    const seen = g => !shows || (shows.garden(g.garden) && (g.kind !== 'tower' || shows.towers) && (g.kind !== 'containers' || shows.crates));
    const places = id => kept(`places|${id}`, () => {
      const c = crop(id), judged = c.isNew ? grounds(eng.crop(id)) : [];   // a crop with none yet begins where it was judged; on a farm with no open ground for it, it goes under cover
      const own = new Set(c.list.map(x => `${kindOf(x.p)}|${gardenOf(x.p.bedId)}`));
      return S.runGardens(eng, eng.crop(id)).filter(seen).map(g => ({ id: g.garden.id, name: g.garden.name, kind: g.kind, own: own.has(`${g.kind}|${g.garden.id}`), n: g.kind === 'bed' ? bedsIn(c, g.garden.id).length : g.spaces, field: g.garden.type === 'field' }))
        .filter(g => g.n > 0 && (g.own || (g.kind === 'bed' && (g.field || judged.includes(g.id))))).sort((a, b) => b.own - a.own);
    });
    const taken = (id, ask) => places(id).filter(g => g.kind === ask.kind && !ask.off.includes(g.id));

    // ── what would fill the weeks ──
    const plain = ask => ({ kind: 'bed', n: 0, each: 0, ft: 0, want: 0, way: '', moved: {}, ...ask, off: [...(ask.off || [])].sort(), out: [...(ask.out || [])].sort((a, b) => a - b) });
    const emptyOf = why => ({ error: why, sowings: [], own: weeks.map(() => 0), units: 0, worth: 0, open: Infinity, rate: 0, short: Infinity, n: 0, every: 0, each: 0, missed: [], run: null });
    function propose(id, asked) {
      const ask = plain(asked), c = crop(id);
      if (!c) return emptyOf('That crop is not in the plan any more.');
      return kept(`propose|${id}|${JSON.stringify(ask)}`, () => {
        const long = lasts(c, ask.kind);
        if (ask.way) return weigh(c, ask, ask.kind === 'bed' ? beyond(c, ask, long) : again(c, ask, ask.n || 1, WEEK));
        const from = soonest(c, ask, long), span = apart(day(ask.to), from) + 1, late = from > day(ask.from) ? [day(ask.from)] : [];
        const at = n => {
          const laid = layOf(ask)(c, ask, n, Math.max(1, Math.min(long, Math.floor(span / n))), from);
          return weigh(c, ask, laid.error ? laid : { ...laid, missed: [...late, ...laid.missed] });
        };
        if (ask.n) return at(ask.n);
        let best = null;
        for (let n = Math.min(FEW, Math.max(1, Math.ceil(span / long))); n <= (ask.want ? MOST : FEW); n++) {
          const x = at(n);
          if (!best || x.open < best.open || (ask.want && x.open === best.open && x.short < best.short - TINY)) best = x;
          if (x.error || (!x.open && !(x.short > 0.05))) break;   // one without a place is no reason to stop: another number of them falls on other days
        }
        return best;
      });
    }
    const layOf = ask => (ask.kind === 'bed' ? inBeds : again);
    /**
     * The first of the weeks asked for that a sowing can still be picked in, a week at a time. Where the season or today's date is past helping
     * the first weeks, the sowings are spaced over the others: laid from the first week on, they would leave holes between them.
     */
    const soonest = (c, ask, long) => kept(`soonest|${c.id}|${JSON.stringify([ask.kind, ask.from, ask.to, ask.each, ask.off])}`, () => {
      const begins = day(ask.from), one = { ...ask, out: [], moved: {} }, grows = Math.min(...c.list.map(x => apart(x.r.first, start(x.r))));
      for (let from = begins; from <= day(ask.to); from = add(from, WEEK)) {
        if (apart(add(from, WEEK), begin) < grows * FASTEST) continue;   // no use trying a week that nothing sown from today on could be picked in
        const laid = layOf(ask)(c, one, 1, long, from);
        if (laid.error) break;
        if (laid.sowings.some(s => s.list.some(x => x.r.harvestDays > 0))) return from;
      }
      return begins;
    });
    /** The weeks asked for that are not too hot for the crop, by their place in the year. */
    const askedOf = (c, ask) => weeks.map((w, k) => k).filter(k => weeks[k].end >= day(ask.from) && weeks[k].start <= day(ask.to) && !hot(c, weeks[k]));
    /** What a proposal comes to: the weeks with its sowings in, which of those asked for still have none, and what they have on average. */
    function weigh(c, ask, laid) {
      if (laid.error) return emptyOf(laid.error);
      const { by } = alone(laid.sowings.flatMap(s => s.list), c), counted = laid.sowings.map(s => ({ ...s, units: sum(s.list, x => by.get(x.p.id) || 0) }));
      // one that frost or the end of the year takes before anything is picked is not offered
      const sowings = counted.filter(s => s.units > TINY && s.last >= s.first).sort((a, b) => a.sow - b.sow || a.n - b.n), got = alone(sowings.flatMap(s => s.list), c);
      const asked = askedOf(c, ask), has = k => c.have[k] + got.weeks[k];
      const rate = asked.length ? sum(asked, has) / asked.length : 0;
      return { ...laid, sowings, own: got.weeks, units: got.units, worth: got.worth, open: asked.filter(k => !(has(k) > TINY)).length, rate, short: ask.want ? Math.max(0, ask.want - rate) : 0, each: ask.kind === 'tower' && sowings.length ? sowings[0].count : 0 };
    }

    // ── beds ──
    const sowing = (x, n) => ({ n, beds: [x.p.bedId], sow: start(x.r), plant: x.r.field, first: x.r.first, last: x.r.last, frost: S.frostNote(eng, x.p, x.r), list: [{ p: x.p, r: x.r }] });
    /** One planting as so many feet of its bed, or as all of it where that is no less. */
    function sized({ p, r }, ft) {
      const { ft: was, startFt, ...whole } = p, q = ft > 0 && ft < eng.capOf(r.b) - TINY ? { ...whole, ft } : whole;
      return { p: q, r: eng.calc(q) };
    }
    /** The first of `n` picked from the first of these weeks on, the others so many days apart, each a whole bed, or `ask.ft` of one that is open its whole length. */
    function inBeds(c, ask, n, every, from = day(ask.from)) {
      const gardens = taken(c.id, ask);
      if (!gardens.length) return { error: 'Choose a garden.' };
      const some = gardens.some(g => S.spaces(eng, eng.crop(c.id), [g.id]).some(b => eng.spaceKind(b) === 'bed' && !sells(b)));
      const laid = S.planRun(eng, { cropId: c.id, kind: 'bed', by: 'beds', reach: 'spacing', every, ...(c.isNew && c.grown ? { varietyId: c.grown.id } : {}), datesFor: 'picking', from: iso(from), to: iso(add(from, (n - 1) * every)), gardenIds: [gardens[0].id], then: gardens.slice(1).map(g => g.id),
        ...(some ? { bedIds: gardens.flatMap(g => bedsIn(c, g.id).map(b => b.id)) } : {}), drop: ask.out, today, ...held(c) });
      if (laid.error) return { error: laid.error };
      const numbers = new Map(laid.sowings.map(s => [s.n, sowing(s, s.n)]));
      byHand(c, ask, numbers);
      if (ask.ft) for (const [k, s] of numbers) numbers.set(k, { ...s, ...sowing(sized(s.list[0], ask.ft), k) });
      return { sowings: [...numbers.values()], n, every, missed: laid.unplaced.map(u => u.target), run: laid.run };
    }
    const single = (c, on, { date, bedId, varietyId }) => {
      const x = S.planRun(on, { cropId: c.id, kind: 'bed', by: 'beds', reach: 'spacing', every: 366, datesFor: 'planting', from: date, to: date, gardenIds: [], bedIds: [bedId], today, ...held(c), ...(varietyId ? { varietyId } : {}) }), off = !x.error && x.unplaced[0];
      return x.error || off ? { why: x.error || (off.reasons || off.held || off.why || [{}])[0].why || 'It has no room there on that day.' } : { x: x.sowings[0] };
    };
    /**
     * The sowings given a bed, a day or a variety by hand, each held against where the others end up: one may take the ground another has left.
     * One that can't stand where it was put stays where the spacing puts it, and says why.
     */
    function byHand(c, ask, numbers) {
      let left = Object.keys(ask.moved).map(Number).filter(n => numbers.has(n));
      for (let was = Infinity; left.length && left.length < was;) {
        was = left.length;
        left = left.filter(n => {
          const s = numbers.get(n), [{ p }] = s.list, others = [...numbers.values()].filter(q => q !== s).flatMap(q => q.list.map(y => y.p));
          const { x, why } = single(c, having(others), { date: iso(s.plant), bedId: p.bedId, varietyId: p.varietyId, ...ask.moved[n] });
          if (x) numbers.set(n, sowing({ p: { ...x.p, run: p.run }, r: x.r }, n));
          else s.why = why;
          return !x;
        });
      }
    }
    /** Weeks before its first picking or after its last, joined to them: spaced as wide as reaches furthest. */
    function beyond(c, ask, long) {
      const n = ask.n || 1;
      // a crop picked for half a year is not tried at every week of it: a try is a run of its own, and the page waits for all of them
      const step = Math.max(WEEK, Math.ceil(long / TRIES));
      let best = null, far = 0;
      for (let every = long; every >= Math.min(WEEK, long); every -= step) {
        const laid = inBeds(c, ask, n, every, ask.way === 'earlier' ? add(c.first, -every * n) : add(c.last, 1));
        const list = laid.error ? [] : laid.sowings.filter(s => s.last >= s.first), reach = list.length ? (ask.way === 'earlier' ? apart(c.first, early(list, s => s.first)) : apart(late(list, s => s.last), c.last)) : 0;
        if (!best || reach > far) {
          best = laid;
          far = reach;
        }
      }
      return best;
    }
    function fits(id, asked, n) {
      // a bed is offered where it is open its whole length, as byHand takes it
      const ask = { ...plain(asked), n: propose(id, asked).n, ft: 0 }, s = propose(id, ask).sowings.find(x => x.n === n);
      if (!s || ask.kind !== 'bed') return new Set(s ? s.beds : []);
      return kept(`fits|${id}|${n}|${JSON.stringify(ask)}`, () => {
        const c = crop(id), on = having(propose(id, ask).sowings.filter(x => x !== s).flatMap(x => x.list.map(y => y.p))), out = new Set(s.beds);
        for (const bed of taken(id, ask).flatMap(g => bedsIn(c, g.id))) {
          if (out.has(bed.id)) continue;
          const p = { ...s.list[0].p, id: 'fits', bedId: bed.id }, r = on.calc(p), opens = c.isNew && coldUntil(c, bed);
          if (r && r.harvestDays > 0 && start(r) >= begin && !on.conflicts(p, r).length && !S.seasonTrouble(on, p, r) && !(opens && r.field < opens)) out.add(bed.id);
        }
        return out;
      });
    }

    function lengths(id, asked) {
      const ask = plain(asked), c = crop(id), { sowings } = propose(id, ask);
      if (ask.kind !== 'bed' || !sowings.length) return null;
      return kept(`lengths|${id}|${JSON.stringify(ask)}`, () => {
        const cap = Math.max(...sowings.map(s => eng.capOf(s.list[0].r.b))), asks = askedOf(c, ask), list = new Map();
        const at = ft => {
          const { units, weeks: own } = alone(sowings.map(s => sized(s.list[0], ft)), c);
          return { ft, each: units / sowings.length, rate: asks.length ? sum(asks, k => c.have[k] + own[k]) / asks.length : 0 };
        };
        for (const ft of [cap, Math.round(cap / 2), ask.ft].filter(n => n >= 1 && n <= cap)) list.set(ft, at(ft));
        if (ask.want && list.get(cap).rate > ask.want) {
          let short = 0, enough = Math.ceil(cap);
          while (enough - short > 1) {
            const mid = (short + enough) >> 1;
            if (at(mid).rate >= ask.want) enough = mid;
            else short = mid;
          }
          if (enough < cap) list.set(enough, { ...at(enough), enough: true });
        }
        return { cap, list: [...list.values()].sort((a, b) => b.ft - a.ft) };
      });
    }
    function seedFor(sowings) {
      const book = eng.plan.seedInventory, shelf = Seeds.stock(book), marks = ((book && book.counts || {})[Seeds.countId(book, year)] || {}).rows || {}, out = new Map();
      for (const { p } of sowings.flatMap(s => s.list)) {
        const s = Seeds.sowing(eng, p);
        if (!s || !(s.estimate > 0)) continue;
        const held = unit => (shelf[`${s.key}|${unit}`] || {}).onHand || 0, had = out.get(s.key) || { key: s.key, varietyId: s.variety ? s.variety.id : '', unit: s.stockUnit, need: 0, have: held(s.stockUnit), grams: held('g') };
        out.set(s.key, { ...had, need: had.need + s.estimate });
      }
      const lots = key => (book && Array.isArray(book.lots) ? book.lots : []).filter(l => l && l.key === key && l.deleted !== true && Seeds.lifeOf(l) === 'usable' && +l.quantity > 0);
      return [...out.values()].map(x => ({ ...x, need: Math.ceil(x.need - TINY), counted: lots(x.key).length > 0 && lots(x.key).every(l => !!marks[l.id]) }));
    }

    // ── towers and crates: a planting of the plan, once more ──
    /**
     * The towers or the crates of the crop that were set out on one day and picked nearest to this one, as js/shortweeks.js plants them once more:
     * those of the gardens asked for, and only where they have none, the others. One grown for the farm's own table is no pattern for what is
     * sold, and round pots are planted by the pot, not by the crate.
     */
    function jobNear(c, kind, near, may) {
      const dayOf = x => iso(E.validDate(x.r.planned) ? x.r.planned : x.r.field), setOf = x => Crates.sets(eng, Crates.byDay(eng, x.p.bedId).get(dayOf(x))).find(q => q.flowers.some(f => f.id === x.p.id));
      const all = c.kinds[kind].filter(x => !x.p.failed && (kind === 'tower' || setOf(x))), here = all.filter(x => may(x.r.b)), mine = here.length ? here : all, off = x => Math.abs(apart(x.r.first, near)), next = [...mine].sort((a, b) => off(a) - off(b) || a.p.date.localeCompare(b.p.date))[0];
      if (!next) return null;
      const on = dayOf(next), its = p => p.cropId === c.id && !F.useOf(eng, p).personal;
      let stands, bed, n;
      if (kind === 'tower') {
        const all = Towers.read(eng, on).towers.filter(t => t.parts.some(x => its(x.p))), own = all.filter(t => may(t.bed)), towers = own.length ? own : all;
        stands = towers.map(t => ({ total: t.total, list: t.parts.map(x => x.p) }));
        n = towers.length;
        bed = n && towers[0].id;
      } else {
        const set = setOf(next);
        stands = [{ total: 0, list: set.flowers.map(f => f.p) }];
        n = set.n;
        bed = set.bed.id;
      }
      if (!n) return null;
      const own = stands.flatMap(t => t.list).filter(its).map(p => eng.calc(p)).filter(r => r && r.harvestDays > 0);
      return { kind: kind === 'tower' ? 'tower' : 'crate', cropId: c.id, day: on, n, bed, stands, first: early(own, r => r.first) };
    }
    const once = (on, job, date, may) => Short.plantOn(on, job, iso(date), { today, may, after: ops => withOps(on, ops) });
    /** One planting of it as a sowing of the page: its days are the crop's own, whatever else stands in the same towers or crates. */
    function planting(c, got, n) {
      const mine = got.list.filter(x => x.p.cropId === c.id), others = [...new Set(got.list.map(x => x.p.cropId).filter(id => id !== c.id))];
      return { n, beds: got.beds, sow: early(mine, x => start(x.r)), plant: got.field, first: got.first, last: got.last, frost: null, list: got.list, count: got.n, starts: Short.starts(got), others };
    }
    function again(c, ask, n, every, from = day(ask.from)) {
      const gardens = new Set(taken(c.id, ask).map(g => g.id)), may = bed => gardens.has(bed.gardenId) && sells(bed);
      if (!gardens.size) return { error: places(c.id).some(g => g.kind === ask.kind) ? 'Choose a garden.' : 'None is planted yet.' };
      const job0 = c.kinds[ask.kind] ? jobNear(c, ask.kind, ask.way ? (ask.way === 'earlier' ? c.first : c.last) : from, may) : null;
      if (!job0) return { error: 'None is planted yet.' };
      const job = ask.each && ask.kind === 'tower' ? { ...job0, n: ask.each, stands: Array.from({ length: ask.each }, (_, i) => job0.stands[i % job0.stands.length]) } : job0;
      const lead = Math.max(...job.stands.flatMap(t => t.list).map(p => apart(day(job.day), start(eng.calc(p))))), plantOn = (on, date) => (apart(date, begin) < lead ? null : once(on, job, date, may));
      const sowings = [], missed = [], days = c.kinds[ask.kind].map(x => x.p.date).sort();
      let on = eng;
      const take = (got, number) => {
        on = got.next;
        sowings.push(planting(c, got, number));
      };
      if (ask.way) {
        const step = ask.way === 'earlier' ? -WEEK : WEEK, edge = day(step < 0 ? days[0] : days[days.length - 1]), found = [];
        for (let k = 1; k <= AFAR && found.length < n; k++) {
          const date = add(edge, k * step), got = plantOn(on, date);
          if (got) {
            on = got.next;
            found.push(got);
          } else missed.push(add(job.first, apart(date, day(job.day))));
        }
        found.sort((a, b) => a.field - b.field).forEach((got, i) => ask.out.includes(i + 1) || sowings.push(planting(c, got, i + 1)));
      } else {
        for (let k = 1; k <= n; k++) {
          if (ask.out.includes(k)) continue;
          const hand = ask.moved[k], aim = add(from, (k - 1) * every + Math.min(3, every - 1)), date = add(day(job.day), apart(aim, job.first));
          const put = hand && plantOn(on, day(hand.date));
          let got = put || null;
          for (const slip of SLIPS) if (!got) got = plantOn(on, add(date, slip));
          if (!got) {
            missed.push(aim);
            continue;
          }
          take(got, k);
          if (hand && !put) sowings[sowings.length - 1].why = `As many ${ask.kind === 'tower' ? 'towers' : 'crates'} are not open then.`;
        }
      }
      return { sowings, n, every, missed, run: null };
    }
    function put(id, asked) {
      const { sowings, run } = propose(id, asked);
      return run ? { run, sowings: sowings.map(s => ({ p: s.list[0].p })) } : { ops: sowings.flatMap(s => s.list.map(x => ({ before: null, after: x.p }))) };
    }

    // ── what is planned already ──
    /** Work is on record, it follows the weekly trays, or it stands for years: such a planting is not moved or taken out from here. */
    const fast = p => !!Rails.fixed(eng, { p }) || eng.begun(p) || Trays.locked(eng.plan, p);
    /** What stands in the same towers or crates and went in on the same day: it is one job, and moves as one. */
    function withMates(list) {
      const out = new Map(list.map(p => [p.id, p]));
      for (const p of list) {
        const bed = eng.bedOf(p.bedId), mix = p.net && p.net.mix;
        if (eng.isTower(bed) || (eng.isCt(bed) && mix)) for (const q of eng.plantingsIn(bed.id)) if (q.date === p.date && (eng.isTower(bed) || (q.net && q.net.mix === mix))) out.set(q.id, q);
      }
      return [...out.values()];
    }
    const next = id => kept(`next|${id}`, () => {
      const c = crop(id), sets = new Map();
      if (!c) return [];
      const { by } = alone(c.list, c);
      for (const x of c.list) {
        if (start(x.r) < begin || fast(x.p)) continue;
        const kind = kindOf(x.p), key = `${x.p.date}|${kind === 'bed' ? gardenOf(x.p.bedId) : kind === 'tower' ? 'tower' : x.p.bedId}`;
        sets.set(key, [...(sets.get(key) || []), x]);
      }
      return [...sets].map(([key, list]) => {
        const kind = kindOf(list[0].p), beds = [...new Set(list.map(x => x.p.bedId))], sorts = new Set(list.map(x => x.p.varietyId || '')), mates = withMates(list.map(x => x.p));
        const count = kind === 'tower' ? beds.length : kind === 'containers' ? Math.max(1, Math.round(Crates.together(eng, list))) : 0;
        return { key, kind, ids: list.map(x => x.p.id), beds, count, list, sow: early(list, x => start(x.r)), plant: early(list, x => x.r.field), first: early(list, x => x.r.first), last: late(list, x => x.r.last),
          units: sum(list, x => by.get(x.p.id) || 0), varietyId: sorts.size === 1 ? [...sorts][0] : '', others: [...new Set(mates.map(p => p.cropId).filter(q => q !== id))] };
      }).sort((a, b) => a.sow - b.sow || a.first - b.first).map((s, k) => ({ ...s, n: k + 1 }));
    });
    /**
     * Whether the way a sowing out of its season is moved leads back into it: going on that way, a day the season allows comes sooner than going
     * back would bring one. p stands on its new day.
     */
    function homeward(after, p, days) {
      const way = Math.sign(days), allows = k => {
        const q = { ...p, date: iso(add(day(p.date), k)), ...(p.sowOn ? { sowOn: iso(add(day(p.sowOn), k)) } : {}) }, r = after.evaluate(q);
        return !!r && !S.seasonTrouble(after, q, r);
      };
      for (let k = 1; k <= HALF; k++) {
        if (allows(way * k)) return true;
        if (allows(-way * k)) return false;
      }
      return false;
    }
    const planned = ids => ids.map(id => eng.planting(id)).filter(Boolean), GONE = 'It is not in the plan any more.', BEGUN = 'Work on it is recorded already.';
    function move(ids, days) {
      const mine = planned(ids);
      if (!mine.length || mine.length < ids.length) return { why: GONE };
      const list = withMates(mine);
      if (list.some(fast)) return { why: BEGUN };
      const later = date => iso(add(day(date), days));
      const ops = list.map(p => ({ before: p, after: { ...p, date: later(p.date), ...(p.sowOn ? { sowOn: later(p.sowOn) } : {}) } })), after = withOps(eng, ops);
      for (const { before, after: p } of ops) {
        const r = after.calc(p), trouble = r && S.seasonTrouble(after, p, r);
        if (!r) return { why: 'It has no growing space.' };
        if (start(r) < begin) return { why: 'It would have to be sown before today.' };
        if (trouble && !(S.seasonTrouble(eng, before, eng.calc(before)) && homeward(after, p, days))) return { why: trouble };   // one that is out of season already may be on its way back
        if (!(r.harvestDays > 0)) return { why: 'Nothing would be picked from it.' };
      }
      const held = Rails.refusal(eng, after, list.map(p => p.id));
      return held ? { why: 'Its place is taken then.', held: held.other || null, bedId: held.p.bedId } : { ops, next: after };
    }
    function takeOut(ids) {
      const list = planned(ids);
      return !list.length ? { why: GONE } : list.some(fast) ? { why: BEGUN } : { ops: list.map(before => ({ before, after: null })) };
    }
    return { weeks, model, crops, crop, others, setInFall, places, propose, lengths, seedFor, fits, add: put, next, move, takeOut, lasts: (id, kind) => lasts(crop(id), kind) };
  }
  return { read };
});

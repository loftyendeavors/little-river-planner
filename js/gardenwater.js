/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* What one garden got (#1488): its water by the week since its first planting, this week's share of what its crops need, the minutes that
 * would make up the rest, every entry in one list, and a watering as the grower writes it down.
 * Pure rules only: no screen, nothing saved, nothing sent to a clock.
 *
 * Inches are over the ground of the beds that had something in them that week, so a garden half planted is not read as half watered, and a
 * garden's need reads as its zones' do on This week. Rain is not in any figure until a source gives it in inches (#1429). */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const E = node ? require('./engine.js') : root.LRFEngine;
  const W = node ? require('./waterfeed.js') : root.LRFWaterFeed;
  const Q = node ? require('./equipment.js') : root.LRFEquipment;
  const D = node ? require('./dosatrons.js') : root.LRFDosatrons;
  const N = node ? require('./waterneed.js') : root.LRFWaterNeed;
  const F = node ? require('./farmcore.js') : root.LRFCore;

  const finite = v => typeof v === 'number' && Number.isFinite(v);
  const sum = (list, of = x => x) => list.reduce((total, x) => total + of(x), 0);
  const plus = (iso, n) => E.d2s(E.addDays(E.s2d(iso), n));
  const mondayOf = iso => plus(iso, -((E.s2d(iso).getDay() + 6) % 7));
  const MM_PER_IN = 25.4;
  const LAT = 41.6;   // where a day's weather carries no place, as js/farmweek.js takes it
  /** Less than this is even: it is the last figure the page shows. */
  const EVEN_IN = 0.05;

  /** A garden's soil beds, their ground, and when each had something in it. */
  function groundOf(eng, garden) {
    const basis = W.bedBasis(eng, garden);
    const spans = basis.beds.flatMap(bed => eng.plantingsIn(bed.id).map(p => {
      const r = eng.calc(p), span = r ? W.spanOf(eng, p, r) : [NaN];
      return { bed: bed.id, from: span[0], to: span[1] };
    })).filter(x => finite(x.from) && finite(x.to));
    const planted = (from, to = from) => {
      const a = +E.s2d(from), b = +E.s2d(to), here = new Set(spans.filter(x => x.from <= b && x.to >= a).map(x => x.bed));
      return basis.beds.filter(bed => here.has(bed.id)).map(bed => bed.id);
    };
    /** The ground of some beds, or of every bed where none of them is named. */
    const area = ids => (ids.length ? sum(ids, basis.areaOf) : basis.area);
    return { basis, spans, planted, area, has: id => eng.bedOf(id)?.gardenId === garden.id && eng.bedOf(id).active !== false };
  }
  const gardenOf = (eng, id) => eng.plan.gardens.find(g => g && g.id === id) || null;
  /** A run's day on the farm's clock, or '' where no report of it has a time that reads. */
  function dayOfRun(eng, group) {
    const zone = Q.farmTimeZone(eng.plan), at = [group.chosen, ...group.reports].map(r => r.at).find(W.hasTime);
    return at ? Q.farmDayOf(at, zone) : '';
  }
  /** Water run through an open leak went by the crops, so it counts for none of them, as in the farm's own sums. A skipped watering lost none. */
  const lostTo = (eng, book, group) => group.chosen.status !== 'Skipped' && F.lostWater(book, group.chosen.zoneId, group.chosen.at, Q.farmTimeZone(eng.plan));
  const LAST = '9999-12-31T00:00:00.000Z';   // a leak nobody has mended has no end
  const runsOf = (eng, book, gardenId) => W.groups(book, 'run').filter(g => g.chosen.gardenId === gardenId).map(group => ({ group, day: dayOfRun(eng, group), lost: lostTo(eng, book, group) }));

  /** The water of some runs: what is known of it added up, how many are not known, and how many a leak took. */
  function waterOf(runs) {
    const kept = runs.filter(x => !x.lost), gallons = kept.map(x => W.water(x.group).gallons);
    return { gallons: sum(gallons.filter(g => g !== null)), unknown: gallons.filter(g => g === null).length, leaked: runs.length - kept.length };
  }
  /**
   * Where a run's water went, as [bed, its part]: by the flow stored for each bed, else by the ground of the beds it names. A bed the flow
   * says took none is left out, unless none took any. A bed the garden has no more keeps its part, or its water would be counted for the beds that
   * are left: by its stored flow, else as a bed of the usual size among those it was watered with. null for a run that names no bed: it watered the garden.
   */
  function placesOf(ground, group) {
    const named = group.chosen.beds || [], flow = new Map((W.runBeds(group) || []).map(b => [b.id, b.gpm])), wet = named.filter(id => flow.get(id) !== 0);
    if (!named.length) return null;
    if (wet.length && wet.every(id => finite(flow.get(id)))) return wet.map(id => [id, flow.get(id)]);
    const beds = wet.length ? wet : named, sizes = beds.map(ground.basis.areaOf).filter(size => size > 0), usual = sizes.length ? sum(sizes) / sizes.length : 0;
    return beds.map(id => [id, ground.has(id) ? ground.basis.areaOf(id) : usual]);
  }
  /** The gallons of some runs that went to the beds given: what lay on open ground, or in crates, fed none of their crops. */
  function laidOn(ground, runs, beds) {
    const share = group => {
      const places = placesOf(ground, group), whole = places ? sum(places, x => x[1]) : 0;
      return !places ? 1 : whole > 0 ? sum(places.filter(x => beds.includes(x[0])), x => x[1]) / whole : 0;
    };
    return sum(runs.filter(x => !x.lost), x => (W.water(x.group).gallons ?? 0) * share(x.group));
  }
  /**
   * A garden's water by the week, Monday to Sunday, from the week of its first planting of the year to the week of `today`.
   * weeks: { monday, gallons, inches, unknown, leaked }. inches is null for a garden with no soil bed: its water has no ground to lie on.
   */
  function season(eng, book, gardenId, today, year = Number(today.slice(0, 4))) {
    const ground = groundOf(eng, gardenOf(eng, gardenId)), first = `${year}-01-01`, last = today < `${year}-12-31` ? today : `${year}-12-31`;
    const runs = runsOf(eng, book, gardenId).filter(x => x.day >= first && x.day <= last);
    const starts = ground.spans.filter(x => x.to >= +E.s2d(first)).map(x => E.d2s(new Date(Math.max(x.from, +E.s2d(first)))));
    const since = [...starts, ...runs.map(x => x.day)].sort()[0] || '';
    const weeks = [];
    for (let monday = since && mondayOf(since); monday && monday <= last; monday = plus(monday, 7)) {
      const sunday = plus(monday, 6), own = runs.filter(x => x.day >= monday && x.day <= sunday), planted = ground.planted(monday, sunday), area = ground.area(planted);
      weeks.push({ monday, ...waterOf(own), inches: area > 0 ? W.inchesOver(laidOn(ground, own, planted), area) : null });
    }
    return { since, weeks, gallons: sum(weeks, w => w.gallons), inches: ground.basis.area > 0 ? sum(weeks, w => w.inches) : null, unknown: sum(weeks, w => w.unknown), leaked: sum(weeks, w => w.leaked) };
  }

  /** The seven days of a week as js/waterneed.js reads them. A day with no figure takes the nearest day's that has one, as This week does. */
  function weatherOf(monday, days) {
    const read = d => (finite(d?.et0In) ? { etoIn: d.et0In } : finite(d?.et0Mm) ? { etoIn: d.et0Mm / MM_PER_IN }
      : finite(d?.tmaxF) && finite(d?.tminF) ? { tmaxF: d.tmaxF, tminF: d.tminF, lat: finite(d.lat) ? d.lat : LAT } : null);
    const own = Array.from({ length: 7 }, (_, i) => read((days || []).find(d => d.date === plus(monday, i))));
    const known = own.map((d, i) => i).filter(i => own[i]);
    return !known.length ? [] : own.map((d, i) => ({ date: plus(monday, i), ...own[known.reduce((best, k) => (Math.abs(k - i) < Math.abs(best - i) ? k : best))] }));
  }
  const WHY = { 'not-soil-bed': 'bags', 'missing-weather': 'weather', 'missing-kc': 'crop' };
  /**
   * The inches a garden's crops use from Monday to Sunday, on average over its planted beds. A bed in a zone that This week has worked
   * out takes that zone's figure (rows), so the two pages agree; the others are worked out from the week's weather (days).
   * inches is null with `why`: 'empty', 'bags', 'weather' or 'crop'. left: the planted beds with no figure, which count as the rest do.
   */
  function need(eng, book, gardenId, monday, { days = [], rows = [] } = {}) {
    const ground = groundOf(eng, gardenOf(eng, gardenId)), planted = ground.planted(monday, plus(monday, 6));
    if (!planted.length) return { inches: null, why: 'empty', left: 0 };
    const zones = rows.filter(r => r.gardens.includes(gardenId) && r.inches && finite(r.inches.drew)).map(r => ({ inches: r.inches.drew, beds: book.zones?.[r.zoneId]?.beds || [] }));
    const worked = new Map(N.gardenWaterNeed(eng, gardenId, monday, { book, weather: weatherOf(monday, days) }).beds.map(b => [b.bedId, b]));
    const beds = planted.map(id => {
      const zone = zones.find(z => z.beds.includes(id)) || zones.find(z => !z.beds.length), own = worked.get(id);
      return { area: ground.basis.areaOf(id), inches: zone ? zone.inches : own?.need.inches ?? null, why: WHY[own?.status] || 'weather' };
    });
    const known = beds.filter(b => b.inches !== null && b.area > 0), left = beds.length - known.length;
    if (!known.length) return { inches: null, why: beds[0].why, left };
    return { inches: sum(known, b => b.inches * b.area) / sum(known, b => b.area), why: '', left };
  }

  /** The valves a garden is watered by, each with its flow on a day and the ground it wets; one whose beds are all open that day is left out while another has a crop. A garden with no zone is watered as one, by its own tape. */
  function valvesOf(eng, book, gardenId, day) {
    const ground = groundOf(eng, gardenOf(eng, gardenId)), planted = ground.planted(day);
    const own = W.values(book.zones).filter(z => z.gardenId === gardenId), busy = own.filter(z => !z.beds?.length || z.beds.some(id => planted.includes(id))), zones = busy.length ? busy : own;
    return (zones.length ? zones : [{ id: '', name: '', gardenId, beds: planted }]).map(zone => {
      const flow = W.zoneRateOn(book, eng, zone, E.s2d(day)), area = flow.beds.length ? sum(flow.beds, ground.basis.areaOf) : ground.area(planted);
      return { id: zone.id, name: zone.name, clock: zone.controller || '', gpm: flow.gpm, perMinute: flow.gpm > 0 && area > 0 ? W.inchesOver(flow.gpm, area) : null };
    });
  }
  /**
   * This week's water against what the crops need: { need, got, unknown, leaked, leak, percent, short, over, clock, runs, why }.
   * short and over are inches, 0 when even. runs: the minutes each valve would take to make up what is short, or null where a flow is not known, or a watering's
   * gallons aren't: minutes asked on top of water nobody counted would drown the crop.
   * leak: one of its valves has a leak nobody has mended, so no minutes are asked for: they would run out of it too.
   * clock: a clock waters it, so its minutes are This week's to say and none are asked for here.
   */
  function thisWeek(eng, book, gardenId, today, opts = {}) {
    const monday = mondayOf(today), asked = need(eng, book, gardenId, monday, opts), ground = groundOf(eng, gardenOf(eng, gardenId));
    const runs = runsOf(eng, book, gardenId).filter(x => x.day >= monday && x.day <= today), water = waterOf(runs), planted = ground.planted(monday, plus(monday, 6)), area = ground.area(planted);
    const got = area > 0 ? W.inchesOver(laidOn(ground, runs, planted), area) : null, valves = valvesOf(eng, book, gardenId, today), clock = valves.some(v => v.clock);
    const leak = W.values(book.zones).some(z => z.gardenId === gardenId && F.lostWater(book, z.id, LAST));
    const base = { monday, sunday: plus(monday, 6), need: asked.inches, got, unknown: water.unknown, leaked: water.leaked, leak, left: asked.left, why: asked.why, clock, percent: null, short: 0, over: 0, runs: null };
    if (got === null || !(asked.inches > 0)) return base;
    const gap = asked.inches - got, short = gap >= EVEN_IN ? gap : 0;
    return { ...base, percent: got / asked.inches * 100, short, over: -gap >= EVEN_IN ? -gap : 0,
      runs: short && !clock && !leak && !water.unknown && valves.every(v => v.perMinute) ? valves.map(v => ({ name: v.name, minutes: Math.round(short / v.perMinute) })) : null };
  }
  /** The weeks before this one whose weather the plan still holds, each with the inches it was over (plus) or under (minus) its need. */
  function weeksBefore(eng, book, gardenId, weeks, daysOf) {
    return weeks.map(w => {
      const asked = w.unknown || w.inches === null ? null : need(eng, book, gardenId, w.monday, { days: daysOf(w.monday) }).inches;
      return asked === null ? null : { monday: w.monday, off: w.inches - asked };
    }).filter(Boolean);
  }

  /** The job the missing minutes are on Today: one a week for a garden, and another only when that one is ticked and it is short again. */
  function jobId(tasks, gardenId, monday) {
    const own = tasks.filter(t => t.id.startsWith(`water|${gardenId}|${monday}|`)), open = own.find(t => !t.done);
    return open ? open.id : `water|${gardenId}|${monday}|${own.length + 1}`;
  }

  /** One watering's water: { gallons, basis, inches }, the inches over the soil beds it went to; for one that names none, over the garden's planted beds that day. */
  function amountOf(eng, group, ground = groundOf(eng, gardenOf(eng, group.chosen.gardenId)), day = dayOfRun(eng, group)) {
    const { gallons, basis } = W.water(group), places = placesOf(ground, group), soil = places && places.map(x => x[0]).filter(id => ground.basis.areaOf(id) > 0);
    const area = soil ? sum(soil, ground.basis.areaOf) : ground.basis.area > 0 ? ground.area(day ? ground.planted(day) : []) : 0;
    return { gallons, basis, inches: gallons !== null && area > 0 ? W.inchesOver(laidOn(ground, [{ group }], soil || []), area) : null };
  }
  /**
   * Everything written down for a garden, newest first: { id, kind, day, at, group or test, gallons, inches, lost }. lost: a leak took it, so it is in no sum.
   * kind: 'run', 'spread', 'refill' or 'test'. An entry with no time that reads has no day and stands last.
   */
  function entries(eng, book, gardenId, tests = []) {
    const ground = groundOf(eng, gardenOf(eng, gardenId)), zone = Q.farmTimeZone(eng.plan);
    const runs = runsOf(eng, book, gardenId).map(({ group, day, lost }) => ({ id: group.id, kind: 'run', day, at: group.chosen.at, group, lost, ...amountOf(eng, group, ground, day) }));
    const others = ['spread', 'refill'].flatMap(kind => W.groups(book, kind).filter(g => g.chosen.gardenId === gardenId)
      .map(group => ({ id: group.id, kind, day: W.hasTime(group.chosen.at) ? Q.farmDayOf(group.chosen.at, zone) : '', at: group.chosen.at, group })));
    const labs = tests.map(test => ({ id: test.id, kind: 'test', day: String(test.date || '').slice(0, 10), at: test.date || '', test }));
    return [...runs, ...others, ...labs]
      .sort((a, b) => b.day.localeCompare(a.day) || String(b.at).localeCompare(String(a.at)) || String(a.id).localeCompare(String(b.id)));
  }

  // ── two reports of one job that disagree ──
  /** The book with one report's figures standing for its job. The reports beside it are settled with it. */
  function accept(book, group, reportId) {
    const review = { ...book.review };
    for (const r of group.reports) if (review[r.id] !== 'separate') review[r.id] = 'same';
    return { ...book, review, accepted: { ...book.accepted, [group.id]: reportId } };
  }
  /**
   * The book with the reports of a job still in question counted as jobs of their own, or null where that can't be: two waterings can't start one
   * station in the same minute, and one run of a clock is one watering. The typed report keeps the job and the clock's run leaves it: left in, the run
   * would join the nearest typed watering again. A run that two devices added stays one, so the copies are taken back.
   */
  function apart(book, group) {
    const clocked = r => r.kind === 'run' && String(r.id).startsWith('hw:'), main = clocked(group.chosen) ? group.pending.find(r => !clocked(r)) || group.chosen : group.chosen;
    const review = { ...book.review }, voids = { ...book.voids }, runs = new Set();
    for (const r of group.pending) {
      if (r === main) continue;
      if (clocked(r) && (runs.has(r.job) || r.job === main.job)) voids[r.id] = true;
      else review[r.id] = 'separate';
      if (clocked(r)) runs.add(r.job);
    }
    const next = { ...book, review, voids, accepted: { ...book.accepted, [group.id]: main.id } }, ids = [group.id, ...group.reports.map(r => r.id)], now = W.groups(next, group.chosen.kind).filter(g => ids.includes(g.id));
    return now.length < 2 || now.some(g => g.overlap || g.unsettled.length) ? null : next;
  }
  /** The book with an entry taken back: its reports stay in the plan and count for nothing. */
  const without = (book, group) => ({ ...book, voids: { ...book.voids, ...Object.fromEntries(group.reports.map(r => [r.id, true])) }, cancelled: { ...book.cancelled, [group.id]: true } });

  // ── a watering written down ──
  /** The garden watered as one, where no zone is named. */
  const wholeGarden = gardenId => ({ id: JSON.stringify(['garden watering', gardenId]), name: 'Garden watering', gardenId, beds: [] });
  /** A valve whose beds nobody has said. Its clock's runs are kept by its own flow and name no bed, so one written by hand is too, or the two would disagree. */
  const unsaid = (book, zone) => !!book.zones?.[zone.id] && !zone.beds?.length;
  /**
   * What the beds chosen take a minute on a day: { on, typed, gpm, why }. on: from the garden's tape and the plantings in the ground that
   * day, the figure a run keeps; typed: the zone's own flow, less the share of the beds left out.
   */
  function flowOf(eng, book, zone, beds, day) {
    const garden = gardenOf(eng, zone.gardenId), loose = unsaid(book, zone), tape = loose ? null : W.gardenFlow(book, zone.gardenId);
    if (tape) {
      const on = W.zoneFlowOn(eng, { beds }, tape.gpm, E.s2d(day));
      return { on, kit: tape.kit, typed: W.zoneRate(zone, eng.plan.beds), gpm: on.gpm, why: on.gpm == null ? on.why : '' };
    }
    const all = loose ? groundOf(eng, garden).planted(day) : zone.beds || [], areaOf = W.bedBasis(eng, garden).areaOf, fewer = beds.length > 0 && beds.length < all.length;
    const whole = W.zoneRate(zone, eng.plan.beds), ground = sum(all, areaOf);
    const typed = !fewer || whole === null ? whole : zone.tapeRate != null ? W.zoneRate({ ...zone, beds }, eng.plan.beds) : ground > 0 ? whole * sum(beds, areaOf) / ground : null;
    return { on: null, kit: null, typed, gpm: typed, why: typed === null ? 'No flow is set for this garden' : '' };
  }
  /**
   * A watering as it is kept, from what the grower said. said: { zone, beds, at, minutes, gallons, planned, status, source, estimate, feed }.
   * estimate false leaves an unmetered run's gallons unknown. feed: null (not said), { plain: true }, or { id, ratio, part, treated }.
   */
  function run(eng, book, said) {
    // a skipped watering put nothing on, whatever was typed before it was said to be skipped
    if (said.status === 'Skipped') said = { ...said, minutes: '', gallons: '', feed: null };
    const { zone } = said, beds = said.beds || [], day = Q.farmDayOf(said.at, Q.farmTimeZone(eng.plan)), flow = flowOf(eng, book, zone, beds, day);
    const metered = said.gallons != null && said.gallons !== '', worked = flow.on && beds.length && (flow.on.gpm == null || said.estimate !== false || metered);
    // a metered run keeps its flow too, only to share its gallons among its beds; a run never keeps both a tape's flow and none beside a typed one
    const rate = flow.on ? (worked ? flow.typed : null) : said.estimate !== false ? flow.typed : null;
    const r = W.run({ ...zone, beds, rate }, { id: '', at: said.at, elapsed: said.minutes ?? '', meter: said.gallons ?? '', planned: said.planned ?? '', status: said.status || 'Completed', source: said.source || 'Grower observation' });
    if (worked) r.flow = W.storedFlow(flow.on, W.flowBasis(flow.kit));
    if (!said.feed) return r;
    if (said.feed.plain) r.feed = W.injectedFeed(null, null, 'plain');
    else {
      const dosatron = D.one(book, said.feed.id);
      if (!dosatron) throw Error('Choose the Dosatron that fed this watering.');
      r.feed = D.fed(book, dosatron, said.feed.part ? 'part' : 'whole', said.feed.ratio ?? D.scaleThen(book, dosatron, said.at), said.feed.treated ?? null, said.at);
      const volume = W.water({ chosen: r, reports: [r] });
      if (r.feed.mode === 'part' && volume.gallons != null && r.feed.treated > volume.gallons) throw Error('Gallons with fertilizer exceed the total water applied.');
    }
    return r;
  }
  /**
   * How a clock's run is kept (js/hydrawise.js add): for a zone and its start, { zone, flow, feed }. The flow is that of the beds planted that
   * day. The feed is what the Dosatron of those beds held then, and it is left unsaid where they are on more than one thing, or nobody has said
   * what feeds them or what is mixed.
   */
  function clockRun(eng, book) {
    const grounds = new Map(), planted = (id, day) => {
      if (!grounds.has(id)) grounds.set(id, groundOf(eng, gardenOf(eng, id)));
      return grounds.get(id).planted(day);
    };
    return (zone, at) => {
      const beds = (zone.beds || []).filter(id => eng.bedOf(id)), live = { ...zone, beds }, day = Q.farmDayOf(at, Q.farmTimeZone(eng.plan));
      const flow = flowOf(eng, book, live, beds, day), inGround = gardenOf(eng, zone.gardenId) ? planted(zone.gardenId, day) : [];
      const wet = beds.length ? beds.filter(id => inGround.includes(id)) : inGround, fed = wet.length ? wet : beds;
      const source = D.sourceOfAll(book, eng.plan.beds.filter(b => b.gardenId === zone.gardenId && b.active !== false && (!fed.length || fed.includes(b.id))));
      return { zone: { ...live, rate: flow.typed }, flow: flow.on && beds.length ? W.storedFlow(flow.on, W.flowBasis(flow.kit)) : null, feed: source && carried(book, source, at) };
    };
  }
  /** What a watering carried by what feeds its beds: plain water once every tank had run out, null where what is mixed has not been said. */
  function carried(book, source, at) {
    if (source.plain || D.ranDry(book, source.dosatron, at)) return W.injectedFeed(null, null, 'plain');
    try {
      return D.fed(book, source.dosatron, 'whole', D.scaleThen(book, source.dosatron, at), null, at);
    } catch {
      return null;
    }
  }
  /**
   * The feed left in a Dosatron's tanks: what its last fill made, less what the waterings since have drawn. A pair is drawn down side by side,
   * so the lower of the two is said: { gallons, of }, of: what the fill made. Null where a tank isn't marked full, or a watering since took an
   * amount that isn't known.
   */
  function tankLeft(book, dosatron) {
    const drawn = W.groups(book, 'run').map(group => ({ at: Date.parse(group.chosen.at), feed: W.feedDelivery(group) })).filter(x => x.feed && !x.feed.plain && x.feed.feed.tankId === dosatron.id);
    const left = D.tanksOf(dosatron).map(tank => {
      const level = D.level(book, tank);
      if (level.state !== 'full' || !(level.gallons > 0)) return null;
      const since = drawn.filter(x => x.at >= Date.parse(level.at)).map(x => x.feed.stockGallons);
      return since.every(finite) ? { gallons: Math.max(0, level.gallons - sum(since)), of: level.gallons } : null;
    });
    return left.length && left.every(Boolean) ? left.sort((a, b) => a.gallons - b.gallons)[0] : null;
  }
  /** Whether a watering of this zone is already written at the same start. */
  const startsWith = (book, row) => W.values(book.reports).filter(r => r.kind === 'run' && r.gardenId === row.gardenId && !book.voids?.[r.id] && r.job === W.nextJob(book, row.job));
  /** The watering ready to be kept. same: it is another report of the one already there. */
  function entered(book, row, { id, at, same = false }) {
    const zone = book.zones?.[row.zoneId], there = startsWith(book, row);
    const kept = { ...row, id, entered: at, job: W.nextJob(book, row.job), ...Q.station(zone?.controller, zone?.station) };
    if (there.some(r => W.sameRunEvidence(r, kept))) throw Error('This watering is already written down. For a second one, change when it started.');
    if (there.length && !same) throw Error('A watering already starts at that time. Change when this one started, or add it to that one.');
    return kept;
  }

  /**
   * What a watering's amount can be put right by, where one report typed by the grower is all there is of it: { report, what: 'elapsed' or
   * 'meter' }. Null for the clock's own run, for two reports that both count, and where more than one figure was typed: those are settled
   * on the watering's own page, which shows them all.
   */
  function typedAlone(book, group) {
    const r = group.chosen, what = r.meter != null ? 'meter' : 'elapsed';
    if (r.kind !== 'run' || group.pending.length !== 1 || group.overlap || group.id !== r.job || book.review?.[r.id] === 'separate') return null;
    if (r.source !== 'Grower observation' || group.reports.some(x => String(x.id).startsWith('hw:')) || r.planned != null || (r.meter != null && r.elapsed != null) || !(r[what] > 0) || r.feed?.mode === 'part') return null;
    return { report: r, what };
  }
  /**
   * The book with a watering's minutes or gallons put right: { after, undo }, or null where it is no longer there to correct. The first
   * report stays and the new one counts in its place, as with any two reports. undo is the book before it, with the new report voided,
   * so that a copy of it that arrives late from another device counts for nothing.
   */
  function corrected(book, groupId, amount, { id, entered }) {
    const group = W.groups(book, 'run').find(g => g.id === groupId), typed = group && typedAlone(book, group);
    if (!typed || !(amount > 0) || !Number.isFinite(amount)) return null;
    const put = W.put(book, 'reports', { ...typed.report, id, entered, [typed.what]: amount });
    return { after: accept(put, group, id), undo: { ...put, voids: { ...put.voids, [id]: true } } };
  }

  const api = { mondayOf, groundOf, season, need, valvesOf, thisWeek, weeksBefore, jobId, amountOf, entries, tankLeft, accept, apart, without, wholeGarden, unsaid, flowOf, runsOf, placesOf, run, clockRun, startsWith, entered, dayOfRun, typedAlone, corrected };
  if (node) module.exports = api;
  else root.LRFGardenWater = api;
})(typeof self !== 'undefined' ? self : globalThis);

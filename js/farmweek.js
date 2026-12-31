/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* A house's week, gathered once from the plan (#493). Rules only: it reads; nothing is kept, fetched or drawn here.
 *
 * farmcore.weekPlan says what a house should do next week from what it is handed. farmWeek is the one place that hands it over,
 * so every screen that speaks of a house says the same thing. Each reading comes through the rule the planner already has for it
 * (js/walklog.js, js/advicelog.js, js/waterfeed.js, js/equipment.js), and what the plan does not hold is named in `notKnown`,
 * never filled in.
 *
 * A week runs Monday to Sunday and is worked out on the day of its walk, so Saturday's answer is Monday's: the crops' ages, the
 * figures approved and the dates given to Houses do not slide. A walk is one on which plants were read (farmcore.plantsRead, the
 * week's own test): a squeeze, a problem, a job or a crop the model does not steer is passed on and counts as no walk. With no walk
 * yet that week, it is worked out on the day asked.
 */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const E = node ? require('./engine.js') : root.LRFEngine;
  const W = node ? require('./waterfeed.js') : root.LRFWaterFeed;
  const Q = node ? require('./equipment.js') : root.LRFEquipment;
  const A = node ? require('./advicelog.js') : root.LRFAdviceLog;
  const F = node ? require('./farmcore.js') : root.LRFCore;
  const C = node ? require('./climate.js') : root.LRFClimate;
  const K = node ? require('./walklog.js') : root.LRFWalkLog;
  const J = node ? require('./walkjobs.js') : root.LRFWalkJobs;
  const D = node ? require('./dosatrons.js') : root.LRFDosatrons;
  const L = node ? require('./labtests.js') : root.LRFLabTests;
  if (!E || !W || !Q || !A || !F || !K || !J || !D || !L || !C) throw Error('farmweek needs js/engine.js, waterfeed.js, dosatrons.js, labtests.js, equipment.js, advicelog.js, climate.js, farmcore.js, walklog.js and walkjobs.js loaded first.');

  const finite = Number.isFinite;
  const round = (n, places) => Number(n.toFixed(places));
  const addDays = (day, n) => E.d2s(E.addDays(E.s2d(day), n));
  const mondayOf = day => addDays(day, -((E.s2d(day).getDay() + 6) % 7));
  const median = list => {
    const s = [...list].sort((a, b) => a - b);
    const m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  };
  /** What weekPlan can read and the plan has no place for yet: leaves counted, a valve's full bright-day run. */
  const NO_PLACE = ['leaf-count', 'full-run'];
  const SAME_WEEK = 7;   // days a probe's reading or a figure read back from Houses speaks for now, as a lab test does (farmcore.rootZoneEC)
  const LEAF_TEST_DAYS = 35;   // monthly cadence a leaf or sap test speaks for a standing crop (matches farmcore.rootZoneEC)
  const SWING = 1.5;   // a probe's factor that changed by more than half between lab tests is not used

  // ── the walks ──
  const isRow = x => !!x && typeof x === 'object' && !Array.isArray(x);
  /** A walk as it can be read: the rows that are no reading passed over, so that one stops no house and covers no good reading; and whether plants were read on it. */
  function readable(eng, walk, links) {
    const rowsOf = part => Object.fromEntries(Object.entries(walk[part] || {}).filter(([, row]) => isRow(row)));
    const plants = rowsOf('plants');
    const read = F.plantsRead(Object.values(plants), F.units(eng, walk.gardenId, walk.date, links).climate.occupants);
    return { ...walk, plants, soil: rowsOf('soil'), drain: K.drainOf(walk), turgor: rowsOf('turgor'), problems: rowsOf('problems'), jobs: rowsOf('jobs'), answers: rowsOf('answers'), set: rowsOf('set'), picks: rowsOf('picks'), read };
  }
  /** The grower's word for a crop as the move's own key; a crop the move does not steer keeps its word. */
  const cropKey = word => F.normalizeMoveCrop(word) || word;
  /** The walks of one week read as one: the later reading of a plant, a zone, a bag drain, a problem, a job, a crop's fruit set or a pick stands. Its day is the last one plants were read on; each squeeze keeps its own. */
  function joined(walks) {
    if (!walks.length) return null;
    const part = name => Object.assign({}, ...walks.map(w => w[name]));
    const read = walks.filter(w => w.read);
    const { gardenId, date } = (read.length ? read : walks).at(-1);
    const soil = Object.assign({}, ...walks.map(w => Object.fromEntries(Object.entries(w.soil).map(([id, row]) => [id, { ...row, date: w.date }]))));
    const turgor = {};
    for (const walk of walks) {
      for (const [crop, row] of Object.entries(walk.turgor)) {
        if (F.TURGOR.includes(row.answer)) turgor[crop] = { ...row, date: walk.date };
      }
    }
    const set = Object.assign({}, ...walks.map(w => Object.fromEntries(Object.entries(w.set).map(([id, row]) => [cropKey(row.crop || id), row]))));
    return { gardenId, date, read: read.length > 0, plants: part('plants'), soil, drain: part('drain'), turgor, problems: part('problems'), jobs: part('jobs'), set, picks: part('picks') };
  }
  /** A reading with its crop and variety: the plan's own, of the day it was taken, where the reading does not say. */
  function named(eng, row, date) {
    let out = row;
    if (!out.varietyId && out.plantingId) {
      const planting = eng.planting(out.plantingId);
      if (planting && planting.varietyId) out = { ...out, varietyId: planting.varietyId };
    }
    const bedIds = Array.isArray(out.beds) ? [...new Set(out.beds)] : [];
    if (bedIds.length && date && (!out.crop || (!out.varietyId && !out.plantingId))) {
      const occ = F.occupants(eng, bedIds, date);
      if (occ.length) {
        const add = {};
        if (!out.crop && occ.every(o => o.crop || o.cropId)) {
          const crops = [...new Set(occ.map(o => o.crop || o.cropId))];
          if (crops.length === 1) add.crop = crops[0];
        }
        if (!out.varietyId && !out.plantingId && occ.every(o => o.varietyId)) {
          const varieties = [...new Set(occ.map(o => o.varietyId))];
          if (varieties.length === 1) add.varietyId = varieties[0];
        }
        if (Object.keys(add).length) out = { ...out, ...add };
      }
    }
    return out;
  }
  /** A walk in weekPlan's shape, with the grower's picks and each crop's fruit set answer beside it. */
  function checkin(eng, walk) {
    const c = K.checkinOf(walk);
    const set = Object.entries(walk.set || {}).flatMap(([id, row]) => (isRow(row) ? [[cropKey(row.crop || id), row.answer]] : []));
    return { ...c, entries: c.entries.map(row => named(eng, row, walk.date)), problems: c.problems.map(row => named(eng, row, walk.date)),
      ...(set.length ? { fruitSet: Object.fromEntries(set) } : {}), picks: K.picksOf(walk) };
  }
  /** What is wrong in the house as of the last of these walks, one week's: the week's own finds, and those of the weeks before that
   *  are still open (K.openFinds), less every one last answered Gone. End rot, split fruit and the others K.NOT_ASKED_AGAIN lists
   *  are not asked about again, so an earlier one counts only in a week it was answered better, same or worse. A code counts once:
   *  an earlier find of one already counted is marked again, and gives its crop alone (farmcore.problemSignals). */
  function standingFinds(eng, book, walks) {
    const { gardenId, date } = walks.at(-1);
    const monday = mondayOf(date);
    const last = new Map();
    for (const row of walks.flatMap(w => Object.values(w.answers))) last.set(row.walk + '|' + row.find, row);
    const answerOn = (walk, id, row) => (last.get(walk + '|' + id) || last.get(walk + '|' + row.id) || {}).answer;
    const own = Object.assign({}, ...walks.map(w => Object.fromEntries(Object.entries(w.problems).filter(([id, row]) => answerOn(K.keyOf(gardenId, w.date), id, row) !== 'gone')
      .map(([id, row]) => [id, named(eng, row, w.date)]))));
    const earlier = K.openFinds(book, gardenId, addDays(date, 1)).filter(f => f.date < monday);
    for (const { walk, find, answer } of last.values()) {
      const from = book.walks[walk];
      const row = from && from.gardenId === gardenId && from.date < monday && from.problems && from.problems[find];
      if (isRow(row) && K.ANSWERS.includes(answer) && answer !== 'gone' && !earlier.some(f => f.walk === walk && f.find === find)) earlier.push({ walk, find, date: from.date, row });
    }
    const finds = Object.values(own);
    for (const f of earlier.sort((a, b) => b.date.localeCompare(a.date))) {
      const row = named(eng, f.row, f.date);
      finds.push(finds.some(x => x.code === row.code) ? { ...row, again: true } : row);
    }
    return finds;
  }
  /** A week's walks up to one of them, as weekPlan reads them: that walk's readings, or all of them joined, and every find still standing by then. */
  const checkinWith = (eng, book, walk, walks) => ({ ...checkin(eng, walk), problems: standingFinds(eng, book, walks), standing: true });
  const weekOfWalk = walk => A.weekOf(walk.date);
  const answersOf = walk => Object.values((walk && walk.jobs) || {});

  /** Everything kept on one house up to the day asked. */
  function houseBook(eng, book, gardenId, date, links, farmDay) {
    const week = A.weekOf(date);
    const walks = K.walks(book, gardenId).filter(w => w.date <= date).map(w => readable(eng, w, links));
    const walkOf = wk => joined(walks.filter(w => weekOfWalk(w) === wk));
    const before = wk => walks.filter(w => weekOfWalk(w) < wk);
    /** How the house read in a week: always from the walk itself, so a reading joined or corrected since counts. */
    const readOf = wk => {
      const walk = walkOf(wk);
      if (!walk || !walk.read) return null;
      const history = before(wk).flatMap(w => checkin(eng, w).entries.map(e => ({ ...e, date: w.date })));
      return F.readHouse(checkin(eng, walk), history, F.units(eng, gardenId, walk.date, links).climate.occupants);
    };
    /** The season's lines: the weeks kept (js/advicelog.js), oldest first. What was intended stands as it was: it is what was done. */
    const season = Object.values(book.weeks || {}).filter(rec => rec && rec.gardenId === gardenId && rec.week <= week)
      .sort((a, b) => a.week.localeCompare(b.week))
      .map(kept => {
        const rec = { ...kept };
        if (rec.week === week && rec.intent && farmDay(rec.intent.at) > date) delete rec.intent;   // kept after the day asked
        const read = readOf(rec.week);
        if (!read) return rec;
        const { score, balance, paceScore, pace, plants } = read;
        return { ...rec, read: { ...rec.read, walk: K.keyOf(gardenId, walkOf(rec.week).date), plants: plants.length, score, balance, paceScore, pace } };
      });
    return { week, walk: walkOf(week), sameWeek: walks.filter(w => weekOfWalk(w) === week), past: before(week), read: readOf(week), season };
  }

  /** Where the week starts from: a house set by hand stays so until its day, and the last walk says whether one was missed. */
  function startOf(kept, book, gardenId, day) {
    const was = A.weekBefore(book, gardenId, day);
    const { mode, until = null, lastCheckin } = (was && was.intent.state) || {};
    const walk = kept.past.filter(w => w.read).at(-1);
    return { ...(mode === 'hand' ? { mode, until } : {}), lastCheckin: [lastCheckin, walk && walk.date].filter(Boolean).sort().pop() || null };
  }

  // ── the evidence ──
  /** Each probe's latest reading of the week to that day, for a set of plantings. */
  function probesOf(eng, book, occupants, day) {
    const latest = new Map();
    for (const o of occupants) {
      const series = Q.probeSeriesForPlanting(book, eng.planting(o.plantingId), eng.plan, { fromDay: addDays(day, 1 - SAME_WEEK), toDay: day });
      for (const r of series) {
        const key = r.gatewayId + '|' + r.channel;
        if (!latest.has(key) || r.ms > latest.get(key).ms) latest.set(key, r);
      }
    }
    return [...latest.values()].map(({ gateway, gatewayId, channel, day: on, ec, bedId, ms }) => ({ gateway, gatewayId, channel, day: on, ec, bedId, ms }));
  }
  /** What turns a probe's EC into the lab's: the middle one of its last three pairs with a comparable lab test, three at least (equipment.MIN_PROBE_MATCH_CHECKS). */
  function calibrationOf(book, reports, probe) {
    const pairs = Q.labProbePairs(book, reports.filter(r => r.solubleSalts > 0))
      .filter(x => x.probe && x.probe.ec > 0 && Q.sameProbeSource(x.probe, probe))
      .sort((a, b) => a.report.date.localeCompare(b.report.date));
    const byMethod = new Map();
    for (const p of pairs) {
      const kind = L.kindKey(p.report.kind) || 'soil';
      const mKey = kind + '|' + String(p.report.saltsMethod || '').trim().toLowerCase().replace(/\s+/g, ' ');
      if (!byMethod.has(mKey)) {
        byMethod.set(mKey, []);
      }
      byMethod.get(mKey).push(p);
    }
    let chosen = null;
    for (const group of byMethod.values()) {
      if (group.length < Q.MIN_PROBE_MATCH_CHECKS) {
        continue;
      }
      const recent = group.slice(-Q.MIN_PROBE_MATCH_CHECKS);
      if (!chosen || recent.at(-1).report.date > chosen.at(-1).report.date) {
        chosen = recent;
      }
    }
    if (!chosen) {
      return null;
    }
    const factors = chosen.map(x => x.report.solubleSalts / x.probe.ec);
    return { factor: round(median(factors), 2), from: chosen.at(-1).report.date, unstable: Math.max(...factors) / Math.min(...factors) > SWING };
  }

  // ── the valves ──
  /** The ground of a set of beds; null where beds is missing or not a list, or one of them has no known size or is out of use: its water is in the flow, so leaving it out would read too wet. */
  function groundOf(beds, areaOf) {
    const list = Array.isArray(beds) ? beds : [];
    const areas = list.map(areaOf);
    return areas.length && areas.every(a => a > 0) ? areas.reduce((sum, a) => sum + a, 0) : null;
  }
  /** How fast a valve wets its beds, inches an hour, from its flow that day; null where its flow or its beds' size is not known. */
  function inPerHour(eng, book, zone, day, areaOf) {
    const flow = W.zoneRateOn(book, eng, zone, E.s2d(day));
    const area = groundOf(flow.beds, areaOf);
    return flow.gpm > 0 && area ? round(W.inchesOver(flow.gpm * 60, area), 3) : null;
  }
  /** When a watering began: the first of its reports whose time reads. */
  const runTime = (group, farmDay) => [group.chosen, ...group.reports].map(r => r.at).find(farmDay);
  /** The hour and minute of each watering on the farm's own clock, earliest first. */
  function startsOf(groups, timeZone, farmDay) {
    const clock = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    return groups.map(group => clock.format(new Date(runTime(group, farmDay)))).sort();
  }
  /** The inches some waterings put over the beds they reached, or null where the water of one is not known. */
  function inchesOfRuns(groups, areaOf) {
    const inches = groups.map(group => {
      const { gallons } = W.water(group);
      const shares = W.runBeds(group);
      const beds = shares ? shares.filter(b => b.gpm !== 0).map(b => b.id) : group.chosen.beds;
      const area = groundOf(beds, areaOf);
      return gallons !== null && area ? W.inchesOver(gallons, area) : null;
    });
    return inches.includes(null) ? null : inches.reduce((total, x) => total + x, 0);
  }
  /** The week before, Monday to Sunday in farm time, as it ran: from the waterings the plan holds. None kept is not known (null), never "did not run". A run whose reports disagree is counted apart (`disputed`), and no sum is given over it.
   *  So is one whose time does not read in any report of it, one turned down in review included (`noTime`, except a non-conflicting skipped run): the one other date it holds is the day it was first written down, which says only that it ran no later. It is counted in each week it may belong to, all but those that began after that day; with no such day either, in every week. */
  function lastWeekOf(ctx, zoneId, areaOf) {
    const { runs, date, timeZone, farmDay } = ctx;
    const from = addDays(mondayOf(date), -7);
    const to = addDays(from, 6);
    const dayOf = group => farmDay(runTime(group, farmDay));
    const ofValve = runs.filter(group => group.chosen.zoneId === zoneId);
    const mine = ofValve.filter(group => dayOf(group) >= from && dayOf(group) <= to);
    const noTime = ofValve.filter(group => !dayOf(group) && (group.workConflict || group.chosen.status !== 'Skipped') && !(farmDay(group.reports[0].entered) < from)).length;
    if (!mine.length && !noTime) return null;
    const ran = mine.filter(group => !group.workConflict && group.chosen.status !== 'Skipped');
    const sum = W.runSummary(mine);
    const starts = startsOf(ran, timeZone, farmDay);
    const inches = inchesOfRuns(ran, areaOf);
    const apart = sum.disputed + noTime;
    const whole = !sum.unknown && !apart;
    return { from, to, runs: ran.length || !apart ? ran.length : null, days: ran.length || !apart ? new Set(ran.map(dayOf)).size : null, skipped: sum.skipped, disputed: sum.disputed, noTime,
      minutesARun: ran.length && !sum.unknownMinutes && !apart ? round(sum.minutes / ran.length, 1) : null,
      first: starts[0] || null, last: starts.at(-1) || null,
      gallons: whole ? round((sum.metered || 0) + (sum.estimated || 0), 1) : null,
      inches: !whole || inches === null ? null : round(inches, 2) };
  }
  /** One valve's line for the week. When a water forecast is given, thisWeek is sized by #800; what the week already changes for this valve is said in the digest's own words. In a house the model does not steer there is no week: the valve runs as scheduled. */
  /** A week is worked out from Monday's root zone: what a valve's beds ask of it on a later day is left out, and Monday's is read in its place. */
  const atMonday = (consensus, day) => (day === mondayOf(day) ? consensus : null);
  /** Every squeeze of a garden's walks this week up to a day, each on its own day: a joined walk keeps only a valve's last. */
  const squeezesOf = (book, gardenId, day) => ({ date: day, soil: K.walks(book, gardenId).filter(w => w.date <= day && A.weekOf(w.date) === A.weekOf(day))
    .flatMap(w => Object.values(w.soil || {}).filter(isRow).map(row => ({ ...row, date: row.date || w.date }))) });
  function valveLine(ctx, zone, { week, walk, day, seen, current, areaOf, consensus }) {
    const { eng, book, opts } = ctx;
    const plantings = zone.occupants.map(o => eng.planting(o.plantingId));
    const injectors = new Map(zone.bedIds.map(id => D.sourceOf(book, eng.bedOf(id))?.dosatron).filter(Boolean).map(d => [d.id, d]));
    const squeeze = F.feltIn(zone.id, zone.bedIds, walk && K.checkinOf(walk)).at(-1);
    const turgor = week?.rows.water.find(r => r.unitId === zone.id)?.turgor;
    const byHand = !!week && week.mode === 'hand';
    const changes = byHand || !week ? [] : F.digest(week, current).changes.filter(c => c.module === 'water' && c.unitId === zone.id);
    const checks = plantings.map(p => ({ plantingId: p.id, ...W.plantingFertility(seen, p, eng.plan, { asOf: day }) })).filter(x => x.latestCheck);
    const lastWeek = lastWeekOf(ctx, zone.id, areaOf);
    const savedZone = (book.zones && book.zones[zone.id]) || zone;
    const approvedLast = lastWeek ? null : A.approvedBefore(book, day, zone.id);
    const sized = !byHand && hasWaterForecast(opts && opts.forecast)
      ? sizeWeek({
        ...(approvedLast ? { schedule: approvedLast } : {}),
        ...(ctx.leaks ? { leaks: ctx.leaks } : {}),
        eng,
        book: seen,
        date: day,
        opts,
        forecast: opts.forecast,
        forecastDays: opts.forecast && Array.isArray(opts.forecast.days) ? opts.forecast.days : undefined,
        week,
        walk,
        checkin: squeezesOf(seen, zone.gardenId, day),
        consensus: atMonday(consensus, day),
        lastWeek,
        runs: ctx.runs,
        areaFor: ctx.areaFor,
        timeZone: ctx.timeZone,
        farmDay: ctx.farmDay
      }, savedZone)
      : null;
    const lastDayMins = lastWeek && finite(lastWeek.minutesARun) && lastWeek.runs > 0 && lastWeek.days > 0
      ? Math.round(lastWeek.minutesARun * (lastWeek.runs / lastWeek.days))
      : null;
    let state = byHand ? 'held' : changes.length ? 'proposed' : 'as scheduled';
    if (!byHand && sized) {
      if (sized.leakHeld) {
        state = 'as scheduled';
      } else if (changes.length || sized.steerWeek || (lastDayMins != null && sized.minutesADay != null && sized.minutesADay !== lastDayMins)) {
        state = 'proposed';
      }
    }
    const thisWeek = sized
      ? {
        state,
        runsADay: sized.runsADay,
        minutesARun: sized.minutesARun,
        minutesADay: sized.minutesADay,
        first: lastWeek ? lastWeek.first : null,
        last: lastWeek ? lastWeek.last : null,
        changes,
        sizing: sized
      }
      : { state, runsADay: null, minutesARun: null, first: null, last: null, changes };
    return { zoneId: zone.id, name: zone.name, gardenId: zone.gardenId, controller: zone.controller, station: zone.station, beds: zone.bedIds,
      crops: [...new Set(zone.occupants.map(o => o.crop || o.cropId))],
      lastWeek,
      thisWeek,
      consensus: consensus || null,
      feed: { injectors: [...injectors.values()].map(d => ({ id: d.id, name: d.name })), ratio: injectors.size === 1 ? [...injectors.values()][0].ratio : null, sharedWith: [] },
      restsOn: { squeeze: squeeze ? { date: squeeze.date, feel: squeeze.feel } : null, ...(turgor ? { turgor } : {}),
        probes: probesOf(eng, seen, zone.occupants, day), forecast: !!opts.forecast,
        rootZone: checks.map(x => ({ plantingId: x.plantingId, date: x.latestCheck.date, method: x.latestCheck.method, ec: x.latestCheck.ec, status: x.status })) } };
  }
  /** Two valves on one Dosatron cannot be fed apart: each names the others. */
  function shareFeed(valves) {
    const idsOf = v => v.feed.injectors.map(x => x.id);
    for (const v of valves) v.feed.sharedWith = valves.filter(o => o !== v && idsOf(o).some(id => idsOf(v).includes(id))).map(o => o.zoneId);
  }

  // ── one house ──
  /** The book as it stood on the week's day: a lab test, a check or a probe's reading taken since changes the next week, not this one. */
  function asOf(book, day, farmDay) {
    const until = list => list.filter(x => x && String(x.date) <= day);
    const readBy = row => farmDay(row && (row.observedAt === undefined ? row.at : row.observedAt)) || '';
    const rowsWhere = (map, keep) => Object.fromEntries(Object.entries(map || {}).filter(([, row]) => row && keep(row)));
    return { ...book,
      labTests: until(L.saved(book)),
      labReports: until(Array.isArray(book?.labReports) ? book.labReports : []),
      labs: rowsWhere(book.labs, row => String(row.date) <= day),
      fertilityChecks: until(W.fertilityChecks(book)),
      soil: rowsWhere(book.soil, row => readBy(row) <= day),
      soilDays: rowsWhere(book.soilDays, row => String(row.date) <= day) };
  }
  /** The lab tests of a house taken after the week's day, by the day asked, the last one first: those on a day that reads, with a salts figure or not; a pre-season one counts, since the sample has been taken. */
  function labsSince(ctx, gardenId, day) {
    const { eng, book, date } = ctx;
    const { reports } = W.houseLabSummary(book, gardenId, eng.plan, { asOf: date });
    return reports.filter(r => L.validDate(r.date) && r.date > day && r.date <= date);
  }
  /** Whether a lab test was of ground not planted yet: pre-season, of beds it names, with nothing standing in any of them on the day it was sampled. It says nothing of a probe among the crops. A winter crop's bed is pre-season too, and is no such ground. */
  function ofBareGround(eng, gardenId, report, links) {
    const beds = Array.isArray(report.bedIds) ? report.bedIds : [];
    if (!report.preSeason || !beds.length) return false;
    return !F.units(eng, gardenId, report.date, links).climate.occupants.some(o => beds.includes(o.bedId));
  }
  const LIGHT_WORDS = ['dull', 'mixed', 'bright'];
  const DEFAULT_LAT = 41.63;
  function sunFromDay(d) {
    if (finite(d.sun) && d.sun >= 0 && d.sun <= 1) {
      return d.sun;
    }
    if (finite(d.mj) && d.mj >= 0 && L.validDate(d.date)) {
      return C.sunniness(d.mj * 2.06, DEFAULT_LAT, d.date);
    }
    if (finite(d.lightMol) && d.lightMol >= 0 && L.validDate(d.date)) {
      return C.sunniness(d.lightMol, DEFAULT_LAT, d.date);
    }
    return null;
  }
  /** The house's own high and light since the last walk, seven days at most (#1012). A silent or stale house never counts as cool. */
  function houseAirOf(opts, gardenId, day, lastCheckin) {
    const raw = opts && opts.houseAir && opts.houseAir[gardenId];
    if (!isRow(raw)) {
      return { air: undefined, known: false };
    }
    if (raw.days !== undefined) {
      const sevenBack = addDays(day, 1 - SAME_WEEK);
      const afterLast = lastCheckin && L.validDate(lastCheckin) && lastCheckin < day ? addDays(lastCheckin, 1) : '';
      const from = afterLast && afterLast > sevenBack ? afterLast : sevenBack;
      const entries = Array.isArray(raw.days)
        ? raw.days.filter(isRow)
        : isRow(raw.days)
          ? Object.entries(raw.days).filter(([, d]) => isRow(d)).map(([k, d]) => ({ ...d, date: d.date || k }))
          : [];
      const inWindow = entries.filter(d => L.validDate(d.date) && d.date >= from && d.date <= day);
      const historyFrom = addDays(mondayOf(day), 1 - SAME_WEEK);
      const collectHighs = list => {
        const map = new Map();
        for (const d of list) {
          const highF = [d.highF, d.maxF, d.high, d.max].find(finite);
          if (highF === undefined) {
            continue;
          }
          const sun = sunFromDay(d);
          const light = LIGHT_WORDS.includes(d.light) ? d.light : null;
          const prev = map.get(d.date);
          if (!prev) {
            map.set(d.date, {
              date: d.date,
              highF,
              ...(sun !== null ? { sun } : {}),
              ...(light ? { light } : {})
            });
          } else {
            if (highF > prev.highF) {
              prev.highF = highF;
            }
            if (sun !== null) {
              prev.sun = sun;
            }
            if (light) {
              prev.light = light;
            }
          }
        }
        return [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
      };
      const windowDays = collectHighs(inWindow);
      const historyDays = collectHighs(entries.filter(d => L.validDate(d.date) && d.date >= historyFrom && d.date <= day));
      const maxHigh = windowDays.length ? Math.max(...windowDays.map(d => d.highF)) : null;
      const latestDay = windowDays.length ? windowDays.at(-1).date : null;
      const stale = !latestDay || latestDay < addDays(day, -1);
      const silent = Boolean(raw.silent) || stale;
      let sunVal = null;
      let lightWord = null;
      if (!silent) {
        const suns = inWindow.map(sunFromDay).filter(finite);
        if (suns.length) {
          sunVal = round(suns.reduce((sum, x) => sum + x, 0) / suns.length, 2);
        } else {
          const words = inWindow.map(d => d.light).filter(w => LIGHT_WORDS.includes(w));
          if (words.length) {
            const dullCount = words.filter(w => w === 'dull').length;
            const brightCount = words.filter(w => w === 'bright').length;
            lightWord = dullCount > words.length / 2 ? 'dull' : brightCount > words.length / 2 ? 'bright' : 'mixed';
          }
        }
      }
      if (maxHigh === null && sunVal === null && !lightWord) {
        return { air: undefined, known: false };
      }
      const air = {};
      if (maxHigh !== null) {
        air.highF = maxHigh;
      }
      if (historyDays.length) {
        air.days = historyDays;
      }
      if (sunVal !== null) {
        air.sun = sunVal;
      } else if (lightWord) {
        air.light = lightWord;
      }
      if (silent) {
        air.silent = true;
      }
      return { air, known: maxHigh !== null && !silent };
    }
    const silent = Boolean(raw.silent);
    const directHigh = [raw.highF, raw.high].find(finite);
    const directSun = !silent && finite(raw.sun) && raw.sun >= 0 && raw.sun <= 1 ? raw.sun : null;
    const directLight = !silent && LIGHT_WORDS.includes(raw.light) ? raw.light : null;
    if (directHigh === undefined && directSun === null && !directLight) {
      return { air: undefined, known: false };
    }
    const air = {};
    if (directHigh !== undefined) {
      air.highF = directHigh;
    }
    if (directSun !== null) {
      air.sun = directSun;
    } else if (directLight) {
      air.light = directLight;
    }
    if (silent) {
      air.silent = true;
    }
    return { air, known: directHigh !== undefined && !silent };
  }
  const FEEL_WORDS = ['dry', 'moist', 'wet', 'soggy'];
  const FEEL_SHARE = { soggy: 0, wet: 0.15, moist: 0.5, dry: 1.1 };
  const DEFAULT_ET0_IN = 0.15;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  /** Latest moisture and optional epoch seconds from a book.soilDays summary.soilmoisture array (matching waterseason.js). */
  function readSoilDayMoisture(arr) {
    if (!Array.isArray(arr) || !arr.length) {
      return null;
    }
    if (arr.length >= 3) {
      const latest = finite(arr[2]) ? arr[2] : null;
      if (latest === null) {
        return null;
      }
      const epochSec = arr.length >= 4 && finite(arr[3]) && arr[3] > 0 ? arr[3] : null;
      return { value: latest, epochSec };
    }
    for (let i = arr.length - 1; i >= 0; i--) {
      if (finite(arr[i])) {
        return { value: arr[i], epochSec: null };
      }
    }
    return null;
  }
  /** Each fresh soil moisture meter of the house from book.soil and book.soilDays, its latest reading. Raw unmarked Ecowitt % is never
   *  read as % usable water, and a deep meter never speaks for the roots. */
  function meterReadings(eng, seen, gardenId, day, here, farmDay) {
    const placements = Q.activePlacements(seen);
    if (!placements.length) {
      return [];
    }
    const voids = seen.voids || {};
    const freshFrom = addDays(day, -1);
    const timeZone = Q.farmTimeZone(eng.plan);
    const inHouse = p => {
      if (!p || Q.isSteppedOut(p) || Q.isDeepMeter(p)) {
        return false;
      }
      if (p.gardenId && p.gardenId === gardenId) {
        return true;
      }
      const bed = p.bedId ? eng.bedOf(p.bedId) : null;
      return Boolean(bed && bed.gardenId === gardenId);
    };
    const depletionFor = p => {
      const crop = here.find(o => o.bedId === p.bedId && o.crop)?.crop || null;
      return F.depletionP(crop, DEFAULT_ET0_IN * 25.4);
    };
    const parseReading = (reading, p, ms, rDay) => {
      const pFrac = depletionFor(p);
      const dryLine = round((1 - pFrac) * 100, 1);
      if (finite(reading.pctUsable) || finite(reading.pctFull)) {
        const pct = clamp(finite(reading.pctUsable) ? reading.pctUsable : reading.pctFull, 0, 100);
        return { pctFull: round(pct, 1), dryLine, ready: true, score: pct, ms, rDay, placement: p };
      }
      const pct = finite(reading.value) ? Q.bandsFor(p, rDay, pFrac, { timeZone }).pct(reading.value) : null;
      if (pct !== null) {
        return { pctFull: round(pct, 1), dryLine, ready: true, score: pct, ms, rDay, placement: p };
      }
      if (typeof reading.feel === 'string' && FEEL_WORDS.includes(reading.feel)) {
        const score = clamp(100 * (1 - FEEL_SHARE[reading.feel] * pFrac), 0, 100);
        return { feel: reading.feel, ready: true, score, ms, rDay, placement: p };
      }
      if (finite(reading.ratio)) {
        const feel = F.probeFeel(reading.ratio);
        if (feel) {
          const score = clamp(100 * (1 - FEEL_SHARE[feel] * pFrac), 0, 100);
          return { ratio: reading.ratio, feel, ready: true, score, ms, rDay, placement: p };
        }
      }
      return null;
    };
    const byPlacement = new Map();
    const takeLatest = candidate => {
      if (!candidate) {
        return;
      }
      const key = candidate.placement.id;
      const prev = byPlacement.get(key);
      if (!prev) {
        byPlacement.set(key, candidate);
        return;
      }
      if (candidate.rDay > prev.rDay) {
        byPlacement.set(key, candidate);
      } else if (candidate.rDay === prev.rDay) {
        const prevMs = finite(prev.ms) ? prev.ms : -Infinity;
        const nextMs = finite(candidate.ms) ? candidate.ms : -Infinity;
        if (nextMs > prevMs) {
          byPlacement.set(key, candidate);
        }
      }
    };
    for (const [key, r] of Object.entries(seen.soil || {})) {
      if (!isRow(r) || voids[key] || (r.id && voids[r.id])) {
        continue;
      }
      if (r.kind && r.kind !== 'soilmoisture') {
        continue;
      }
      const hasMoisture = r.kind === 'soilmoisture' || finite(r.pctUsable) || finite(r.pctFull) || finite(r.ratio) || (typeof r.feel === 'string' && FEEL_WORDS.includes(r.feel));
      if (!hasMoisture) {
        continue;
      }
      const at = r.observedAt !== undefined ? r.observedAt : r.at;
      const ms = Date.parse(String(at || ''));
      if (!finite(ms)) {
        continue;
      }
      const rDay = farmDay(ms);
      if (!rDay || rDay < freshFrom || rDay > day) {
        continue;
      }
      const resolved = Q.resolvePlacement(placements, r, at);
      if (!resolved || resolved.status === 'conflict' || !resolved.placement || !inHouse(resolved.placement)) {
        continue;
      }
      takeLatest(parseReading(r, resolved.placement, ms, rDay));
    }
    const placementCoversDay = (cand, row) => {
      if (!Q.sameProbeSource(row, cand)) {
        return false;
      }
      if (row.gardenId && cand.gardenId && row.gardenId !== cand.gardenId) {
        return false;
      }
      const startMs = cand.startAt != null && String(cand.startAt).trim() !== '' ? Date.parse(String(cand.startAt)) : NaN;
      const endMs = cand.endAt != null && String(cand.endAt).trim() !== '' ? Date.parse(String(cand.endAt)) : NaN;
      if (cand.startAt != null && String(cand.startAt).trim() !== '' && !finite(startMs)) {
        return false;
      }
      if (cand.endAt != null && String(cand.endAt).trim() !== '' && !finite(endMs)) {
        return false;
      }
      if (finite(startMs) && finite(endMs) && endMs <= startMs) {
        return false;
      }
      const dayOfMs = ms => (Q.isLegacyUtcDay && Q.isLegacyUtcDay(row) ? new Date(ms).toISOString().slice(0, 10) : farmDay(ms));
      if (finite(startMs) && row.date < dayOfMs(startMs)) {
        return false;
      }
      if (finite(endMs) && row.date > dayOfMs(endMs - 1)) {
        return false;
      }
      return true;
    };
    for (const [key, row] of Object.entries(seen.soilDays || {})) {
      if (!isRow(row) || voids[key] || (row.id && voids[row.id])) {
        continue;
      }
      if (!L.validDate(row.date) || !isRow(row.summary) || !Array.isArray(row.summary.soilmoisture)) {
        continue;
      }
      const parsed = readSoilDayMoisture(row.summary.soilmoisture);
      if (!parsed) {
        continue;
      }
      let p = null;
      let obsMs = NaN;
      let rDay = row.date;
      if (parsed.epochSec !== null) {
        obsMs = parsed.epochSec * 1000;
        rDay = Q.isLegacyUtcDay && Q.isLegacyUtcDay(row) ? row.date : (farmDay(obsMs) || row.date);
        if (!rDay || rDay < freshFrom || rDay > day) {
          continue;
        }
        const resolved = Q.resolvePlacement(placements, row, new Date(obsMs).toISOString());
        if (!resolved || resolved.status === 'conflict' || !resolved.placement) {
          continue;
        }
        p = resolved.placement;
      } else {
        if (rDay < freshFrom || rDay > day) {
          continue;
        }
        const matches = placements.filter(cand => placementCoversDay(cand, row));
        if (matches.length !== 1) {
          continue;
        }
        p = matches[0];
      }
      if (!inHouse(p)) {
        continue;
      }
      takeLatest(parseReading({ value: parsed.value }, p, obsMs, rDay));
    }
    return [...byPlacement.values()];
  }
  /** Those meters as one level a bed (LRFCore.bedMeter), and the driest bed per valve and per crop. */
  function soilMetersOf(eng, seen, gardenId, day, zones, here, farmDay) {
    const meters = meterReadings(eng, seen, gardenId, day, here, farmDay);
    const chosen = {};
    const scores = {};
    const takeDriest = (targetKey, m) => {
      if (!(targetKey in scores) || m.score < scores[targetKey]) {
        scores[targetKey] = m.score;
        const entry = { ready: true, date: m.rDay };
        if (finite(m.pctFull)) {
          entry.pctFull = m.pctFull;
          entry.dryLine = m.dryLine;
        }
        if (m.feel) {
          entry.feel = m.feel;
        }
        if (finite(m.ratio)) {
          entry.ratio = m.ratio;
        }
        chosen[targetKey] = entry;
      }
    };
    const houseZoneIds = new Set(zones.map(z => z.id));
    const beds = [...new Set(meters.map(m => m.placement.bedId))]
      .map(id => F.bedMeter(meters.filter(m => m.placement.bedId === id).map(m => ({ ...m, id: m.placement.id, spot: m.placement.spot, pct: m.score }))));
    for (const m of beds) {
      const bedId = m.placement.bedId;
      const directZone = Q.zoneOfPlacement(m.placement, seen);
      if (directZone && houseZoneIds.has(directZone.id)) {
        takeDriest(directZone.id, m);
      }
      for (const z of zones) {
        if (bedId && z.bedIds.includes(bedId)) {
          takeDriest(z.id, m);
        }
      }
      for (const o of here) {
        if (o.bedId !== bedId) {
          continue;
        }
        const mc = F.moveCropOf(eng, o);
        if (mc) {
          takeDriest(mc, m);
        }
      }
    }
    const known = Object.keys(chosen).length > 0;
    return { map: known ? chosen : undefined, known };
  }
  /** Weighted crop Kc standing in a zone's beds on a given day, falling back to 1 when no crop Kc is known. */
  function zoneKcOn(eng, bedIds, date, link) {
    let sum = 0;
    let weight = 0;
    for (const o of F.occupants(eng, bedIds, date, link)) {
      const kc = F.kcOn(o.crop, addDays(date, -o.ageDays), o.out, date, o.trained);
      if (finite(kc) && kc > 0) {
        sum += kc * o.weight;
        weight += o.weight;
      }
    }
    return weight > 0 ? sum / weight : 1;
  }
  /** Past watering days for one valve over the last week up to `day` (#1012), each with its runs ({ at, inches }). Disputed, untimed or unknown-inch runs return null instead of fabricating 0. */
  function pastWaterDays(ctx, zone, day, areaOf, forecast, link, earliestObs) {
    const { eng, runs, farmDay } = ctx;
    const winStart = addDays(day, 1 - SAME_WEEK);
    const runTimeOf = g => {
      const list = [g.chosen].concat(g.reports || []);
      return list.map(r => r && r.at).find(farmDay);
    };
    const runDayOf = g => farmDay(runTimeOf(g));
    const ofValve = runs.filter(g => g.chosen.zoneId === zone.id);
    const hasNoTime = ofValve.some(g => {
      if (runDayOf(g)) {
        return false;
      }
      if (!g.workConflict && g.chosen.status === 'Skipped') {
        return false;
      }
      const firstReport = Array.isArray(g.reports) ? g.reports[0] : null;
      return !(farmDay(firstReport && firstReport.entered) < winStart);
    });
    if (hasNoTime) {
      return null;
    }
    const mine = ofValve.filter(g => {
      const d = runDayOf(g);
      return d && d >= winStart && d <= day;
    });
    if (!mine.length) {
      return null;
    }
    const appliedByDay = new Map();
    const runsByDay = new Map();
    let firstDay = null;
    for (const group of mine) {
      if (group.workConflict) {
        return null;
      }
      const d = runDayOf(group);
      if (!firstDay || d < firstDay) {
        firstDay = d;
      }
      if (group.chosen.status === 'Skipped') {
        if (!appliedByDay.has(d)) {
          appliedByDay.set(d, 0);
        }
        continue;
      }
      const { gallons } = W.water(group);
      const shares = W.runBeds(group);
      const beds = shares ? shares.filter(b => b.gpm !== 0).map(b => b.id) : group.chosen.beds;
      const area = groundOf(beds, areaOf);
      if (gallons === null || !area) {
        return null;
      }
      const inches = W.inchesOver(gallons, area);
      appliedByDay.set(d, (appliedByDay.get(d) || 0) + inches);
      runsByDay.set(d, [...(runsByDay.get(d) || []), { at: runTimeOf(group), inches }]);
    }
    if (earliestObs && earliestObs >= winStart && earliestObs < firstDay) {
      firstDay = earliestObs;
    }
    const endDay = appliedByDay.has(day) ? day : (firstDay < day ? addDays(day, -1) : day);
    const fcByDate = new Map();
    if (forecast && Array.isArray(forecast.days)) {
      for (const item of forecast.days) {
        if (item && typeof item.date === 'string') {
          fcByDate.set(item.date, item);
        }
      }
    }
    const fallbackEt0 = forecast && finite(forecast.et0In) && forecast.et0In >= 0
      ? forecast.et0In
      : (forecast && finite(forecast.et0Mm) && forecast.et0Mm >= 0 ? forecast.et0Mm / MM_PER_IN : DEFAULT_ET0_IN);
    const days = [];
    for (let d = firstDay; d <= endDay; d = addDays(d, 1)) {
      const fd = fcByDate.get(d);
      let etcIn;
      if (fd && finite(fd.etcIn) && fd.etcIn >= 0) {
        etcIn = fd.etcIn;
      } else {
        const et0 = et0FromEntry(fd, d, true) ?? fallbackEt0;
        // under a cloth marked on that day, that much less was used, as for the days to come; a use that was given is left as given
        etcIn = et0 * zoneKcOn(eng, zone.bedIds, d, link) * (1 - F.gardenCut(eng, zone.gardenId, d));
      }
      days.push({ date: d, etcIn: round(etcIn, 3), appliedIn: round(appliedByDay.get(d) || 0, 3), ...(runsByDay.has(d) ? { runs: runsByDay.get(d) } : {}) });
    }
    return days.length ? days : null;
  }
  const LEAF_ELEMENTS = {
    n: 'N',
    nitrogen: 'N',
    'total n': 'N',
    'total nitrogen': 'N',
    p: 'P',
    phosphorus: 'P',
    k: 'K',
    potassium: 'K',
    ca: 'Ca',
    calcium: 'Ca',
    mg: 'Mg',
    magnesium: 'Mg',
    s: 'S',
    sulfur: 'S',
    sulphur: 'S',
    b: 'B',
    boron: 'B',
    fe: 'Fe',
    iron: 'Fe',
    mn: 'Mn',
    manganese: 'Mn',
    zn: 'Zn',
    zinc: 'Zn',
    cu: 'Cu',
    copper: 'Cu',
    'no3-n': 'NO3-N',
    'n-no3': 'NO3-N',
    nitrate: 'NO3-N'
  };
  const TISSUE_MACRO = new Set(['N', 'P', 'K', 'Ca', 'Mg', 'S']);
  const normUnit = raw => String(raw == null ? '' : raw).trim().toLowerCase().replace(/\s+/g, '');
  const normAnalyte = raw => String(raw == null ? '' : raw).trim().toLowerCase().replace(/\s+/g, ' ');
  /** Plain water EC (mS/cm) from the latest fresh water test (this house first, else farm-wide), within 12 months (#1012). */
  function waterECOf(seen, gardenId, day) {
    const ecFrom = test => {
      const disagrees = Array.isArray(test.disagrees) ? test.disagrees : [];
      if (disagrees.some(d => d && (d.analyte === 'Sample date' || L.analyteKey(d.analyte) === 'soluble-salts'))) {
        return null;
      }
      const hit = L.readingOf(test, 'EC');
      if (!hit) {
        return null;
      }
      const val = L.numeric(hit.value);
      if (val === null || val < 0) {
        return null;
      }
      const u = normUnit(hit.unit);
      if (u === 'ms/cm' || u === 'mmhos/cm' || u === 'ds/m') {
        return round(val, 4);
      }
      if (/^[uµμ](?:s|mhos)\/cm$/i.test(u)) {
        return round(val / 1000, 4);
      }
      return null;
    };
    const fresh = L.all(seen).filter(t => t.kind === 'water'
      && L.validDate(t.date)
      && t.date <= day
      && t.status !== 'read'
      && L.addMonths(t.date, L.RENEWAL_MONTHS) >= day);
    for (const scope of [t => t.gardenId === gardenId, t => !t.gardenId]) {
      for (const t of fresh.filter(scope)) {
        const ec = ecFrom(t);
        if (ec !== null) {
          return ec;
        }
      }
    }
    return null;
  }
  /** Fresh leaf tissue and plant sap tests for standing crops in this house, within LEAF_TEST_DAYS (#1012). */
  function leafSapOf(seen, gardenId, day, here) {
    const empty = { tissue: null, tissues: [], saps: [], any: false };
    if (!here.length) {
      return empty;
    }
    const cutoff = addDays(day, -LEAF_TEST_DAYS);
    const tests = L.forGarden(seen, gardenId).filter(t => (t.kind === 'tissue' || t.kind === 'sap')
      && L.validDate(t.date)
      && t.date <= day
      && t.date >= cutoff
      && t.status !== 'read');
    const tissues = [];
    const saps = [];
    for (const t of tests) {
      const bedIds = Array.isArray(t.bedIds) ? t.bedIds : [];
      const scopeOcc = bedIds.length ? here.filter(o => bedIds.includes(o.bedId)) : here;
      if (!scopeOcc.some(o => addDays(day, -o.ageDays) <= t.date)) {
        continue;
      }
      const disagrees = Array.isArray(t.disagrees) ? t.disagrees : [];
      if (disagrees.some(d => d && d.analyte === 'Sample date')) {
        continue;
      }
      const badEls = new Set(disagrees.map(d => LEAF_ELEMENTS[normAnalyte(d && d.analyte)]).filter(Boolean));
      const grouped = new Map();
      for (const r of Array.isArray(t.readings) ? t.readings : []) {
        const el = LEAF_ELEMENTS[normAnalyte(r && r.analyte)];
        if (!el || badEls.has(el)) {
          continue;
        }
        const val = L.numeric(r.value);
        if (val === null) {
          continue;
        }
        if (!grouped.has(el)) {
          grouped.set(el, []);
        }
        grouped.get(el).push({ val, unit: normUnit(r.unit) });
      }
      const values = {};
      const sapValues = {};
      for (const [el, list] of grouped.entries()) {
        if (list.length !== 1) {
          continue;
        }
        const { val, unit } = list[0];
        if (t.kind === 'tissue') {
          if (el === 'NO3-N') {
            continue;
          }
          if (TISSUE_MACRO.has(el)) {
            if (unit === '%' || unit === 'pct' || unit === 'percent' || unit === 'g/100g') {
              values[el] = val;
            }
          } else if (unit === 'ppm' || unit === 'mg/kg') {
            values[el] = val;
          }
        } else if (unit === 'ppm' || unit === 'mg/l') {
          sapValues[el] = val;
        }
      }
      const hasValues = t.kind === 'sap' ? Object.keys(sapValues).length > 0 : Object.keys(values).length > 0;
      if (!hasValues) {
        continue;
      }
      const row = {
        id: t.id,
        kind: t.kind,
        date: t.date,
        bedIds: [...bedIds],
        values,
        ...(t.kind === 'sap' ? { sapValues } : {})
      };
      if (t.kind === 'sap') {
        saps.push(row);
      } else {
        tissues.push(row);
      }
    }
    return { tissue: tissues[0] || null, tissues, saps, any: tissues.length > 0 || saps.length > 0 };
  }
  /** What the beds of each valve ask of it on a day, by zone; a valve with one bed needs none. */
  function consensusesOf({ eng, book, opts }, seen, zones, day, gardenId, walkCheckin) {
    const { forecast } = opts;
    return Object.fromEntries(zones.filter(z => (z.bedIds || []).length > 1).map(z => [z.id, F.valveConsensus(eng, seen, book.zones[z.id], day, {
      checkin: walkCheckin,
      link: (opts.links || {})[gardenId],
      forecastDays: forecast && Array.isArray(forecast.days) ? forecast.days : undefined,
      et0In: forecast && finite(forecast.et0In) ? forecast.et0In : undefined,
      hotEt0In: forecast && finite(forecast.hotEt0In) ? forecast.hotEt0In : undefined
    })]));
  }
  function houseWeek(ctx, gardenId) {
    const { eng, book, date, opts, areaFor, farmDay } = ctx;
    const links = opts.links || {};
    const kept = houseBook(eng, book, gardenId, date, links, farmDay);
    const walked = !!kept.walk && kept.walk.read;
    const day = walked ? kept.walk.date : date;
    const seen = asOf(book, day, farmDay);
    const units = F.units(eng, gardenId, day, links);
    const here = units.climate.occupants;
    const zones = units.zones.filter(z => !z.proposed);
    const areaOf = areaFor(gardenId);
    const walkCheckin = kept.walk ? checkinWith(eng, book, kept.walk, kept.sameWeek) : undefined;
    const consensuses = consensusesOf(ctx, seen, zones, day, gardenId, walkCheckin);
    const linesFor = (week, current) => zones.map(z => valveLine(ctx, z, { week, walk: kept.walk, day, seen, current, areaOf, consensus: consensuses[z.id] || null }));
    if (here.length && !here.some(o => o.crop)) return { season: kept.season, valves: linesFor(), notKnown: ['steered-crop'] };   // no week, and never "empty": something stands here that the model does not steer
    const current = heldNow(kept.season, date, farmDay);
    const state = startOf(kept, book, gardenId, day);
    const houseAirInfo = houseAirOf(opts, gardenId, day, state.lastCheckin);
    const meterInfo = soilMetersOf(eng, seen, gardenId, day, zones, here, farmDay);
    const earlierWalkDays = [...new Set(kept.sameWeek.filter(w => w && w.date && w.date < day).map(w => w.date))].sort();
    let soilMetersByDay;
    if (earlierWalkDays.length) {
      soilMetersByDay = {};
      for (const prevDay of earlierWalkDays) {
        const prevSeen = asOf(book, prevDay, farmDay);
        const prevUnits = F.units(eng, gardenId, prevDay, links);
        const prevZones = prevUnits.zones.filter(z => !z.proposed);
        const prevHere = prevUnits.climate.occupants;
        soilMetersByDay[prevDay] = soilMetersOf(eng, prevSeen, gardenId, prevDay, prevZones, prevHere, farmDay).map || null;
      }
    }
    const leafInfo = leafSapOf(seen, gardenId, day, here);
    const waterEC = waterECOf(seen, gardenId, day);
    const flatRanges = isRow(opts.tissueRanges) && Object.values(opts.tissueRanges).some(Array.isArray) ? opts.tissueRanges : null;
    const gardenRanges = isRow(opts.tissueRanges) && isRow(opts.tissueRanges[gardenId]) ? opts.tissueRanges[gardenId] : null;
    const tissueRanges = leafInfo.tissues.length ? (gardenRanges || flatRanges || opts.ranges) : undefined;
    const moves = K.movesGiven(book, gardenId, kept.season);
    const own = moves.find(m => m.week === kept.week);
    const given = own ? { ...own, on: farmDay(kept.season.find(rec => rec.week === kept.week).intent.at) } : null;
    const pastMoves = moves.filter(m => m.week < kept.week);   // the whole season's: a move that failed weeks ago is still out
    const lab = W.houseLabSummary(seen, gardenId, eng.plan, { asOf: day });
    const since = labsSince(ctx, gardenId, day);
    // any test since settles an overdue one; only a salts figure, and not one of ground still unplanted, settles an unchecked probe
    const saltsSince = since.find(r => finite(r.solubleSalts) && !ofBareGround(eng, gardenId, r, links));
    const sme = lab.reports.filter(r => L.validDate(r.date) && !r.preSeason && finite(r.solubleSalts)).map(r => ({ date: r.date, ec: r.solubleSalts })).reverse();
    const probes = probesOf(eng, seen, here, day);
    const probe = probes.length === 1 ? probes[0] : null;   // two probes in a house: neither stands for it; each valve's line has its own
    const calibration = probe && calibrationOf(seen, lab.reports, probe);
    const soil = {};
    for (const z of zones) {
      const rate = inPerHour(eng, book, book.zones[z.id], day, areaOf);
      const consensus = consensuses[z.id] || null;
      const plantedBeds = consensus ? consensus.beds.length : 0;
      const distinctCrops = consensus ? new Set(consensus.beds.map(b => b.crop || b.cropId).filter(Boolean)).size : 0;
      const hasAssumed = consensus ? consensus.beds.some(b => b.assumed) : false;
      const varyingRates = consensus && consensus.beds.length > 1 && new Set(consensus.beds.map(b => b.inPerHour).filter(finite)).size > 1;
      const leadRate = consensus && consensus.lead && finite(consensus.lead.inPerHour) ? round(consensus.lead.inPerHour, 3) : null;
      const useConsensusRate = Boolean(consensus && (distinctCrops > 1 || hasAssumed || varyingRates || (plantedBeds > 1 && !rate)) && leadRate > 0);
      const effectiveRate = useConsensusRate ? leadRate : rate;
      const feltDays = walkCheckin ? F.feltIn(z.id, z.bedIds, walkCheckin).map(o => o && o.date).filter(Boolean) : [];
      const days = pastWaterDays(ctx, z, day, areaOf, opts.forecast, links[gardenId], feltDays[0] || null);
      if (effectiveRate || days) {
        soil[z.id] = {
          ...(effectiveRate ? { zone: { inPerHour: effectiveRate } } : {}),
          ...(days ? { days } : {})
        };
      }
    }
    const steeredZones = zones.filter(z => z.occupants.some(o => o.crop));
    const hasPastWater = steeredZones.length > 0 && steeredZones.every(z => Boolean(soil[z.id] && soil[z.id].days && soil[z.id].days.length));
    const daysIn = crop => Math.max(...here.filter(o => o.crop === crop).map(o => o.ageDays), -1);
    // a job ticked on To do counts as one answered on the walk; one ticked after the week's day changes the next week, as a lab test does
    const ticked = J.jobReplies(book, gardenId).filter(j => j.date <= day).map(j => ({ ...j, crop: F.profileKeyOfMoveCrop(j.crop) || j.crop }));
    const workDone = kept.past.flatMap(w => answersOf(w).filter(j => j.reply === 'done').map(j => ({ ...j, date: w.date }))).concat(ticked)
      .filter(j => j.date >= addDays(day, -daysIn(j.crop))).map(j => j.id + ':' + j.crop);
    // each job's last word since the Monday of the last week walked: the answer on a walk or a tick on To do, the tick where both are of one day
    const lastWeek = kept.past.filter(w => weekOfWalk(w) === weekOfWalk(kept.past.at(-1)));
    const said = lastWeek.flatMap(w => answersOf(w).map(j => ({ job: j, date: w.date }))).concat(ticked.filter(j => lastWeek.length && j.date >= mondayOf(lastWeek[0].date)).map(j => ({ job: j, date: j.date })));
    const lastWord = new Map(said.sort((a, b) => a.date.localeCompare(b.date)).map(({ job }) => [job.id + ':' + (F.profileKeyOfMoveCrop(job.crop) || job.crop), job]));
    const lastAnswers = [...lastWord.values()];
    const week = F.weekPlan({ engine: eng, gardenId, date: day, links, checkin: walkCheckin, checkins: kept.past.map(w => checkin(eng, w)),
      state, pastMoves, given, sameWeek: kept.sameWeek.map((w, i) => checkinWith(eng, book, w, kept.sameWeek.slice(0, i + 1))), asOf: date, forecast: opts.forecast, houseAir: houseAirInfo.air, soil, soilMeter: meterInfo.map, ...(soilMetersByDay ? { soilMetersByDay } : {}), waterEC: waterEC === null ? undefined : waterEC, labOverdue: lab.checkDue && !since.length, labSince: saltsSince ? saltsSince.date : null, lastAnswers, workDone,
      evidence: { sme, tissue: leafInfo.tissue, ...(leafInfo.tissues.length ? { tissues: leafInfo.tissues } : {}), ...(leafInfo.saps.length ? { saps: leafInfo.saps } : {}), ranges: tissueRanges, probe: probe ? probe.ec : undefined, calibration } });
    const missing = { walk: !walked, forecast: !opts.forecast, lab: !lab.reports.some(r => finite(r.solubleSalts)), probe: !probe, 'probe-check': probe && !calibration, valves: !zones.length, 'held-now': !finite(current.night) || !finite(current.day), 'house-air': !houseAirInfo.known, 'soil-meter': !meterInfo.known, 'past-water': !hasPastWater, 'leaf-test': !leafInfo.any, 'water-ec': waterEC === null };
    return { week, season: kept.season, current, valves: linesFor(week, current), notKnown: Object.keys(missing).filter(k => missing[k]).concat(NO_PLACE) };
  }
  /** The air targets Houses holds now, as last read back within the week: `night`, `dayHeat` and `day` must be air targets, set points go under names of their own (#480, #665). */
  function heldNow(season, date, farmDay) {
    const out = {};
    const atMs = {};
    for (const rec of season) {
      for (const what of ['night', 'dayHeat', 'day']) {
        const row = rec.houses && rec.houses[what];
        const on = row && finite(row.value) ? farmDay(row.at) : null;
        if (on && on <= date && on > addDays(date, -SAME_WEEK)) {
          const ms = typeof row.at === 'number' ? row.at : row.at instanceof Date ? row.at.getTime() : Date.parse(String(row.at).trim());
          if (!(what in atMs) || (finite(ms) && ms >= atMs[what])) {
            out[what] = row.value;
            atMs[what] = ms;
          }
        }
      }
    }
    return out;
  }

  /** What every house's week is worked out from, on a farm day. */
  function contextOf(eng, date, opts) {
    A.weekOf(date);   // refuses a day that does not read as one
    const book = F.waterFeedOf(eng);
    const areaFor = id => W.bedBasis(eng, eng.plan.gardens.find(g => g.id === id)).areaOf;
    const timeZone = Q.farmTimeZone(eng.plan);
    /** The farm's day of a time; null for one that does not read, so that one bad record does not stop every house. */
    const farmDay = stamp => {
      try {
        return Q.farmDayOf(stamp, timeZone);
      } catch { return null; }
    };
    return { eng, book, date, opts, areaFor, runs: W.groups(book, 'run', { untimed: true }), timeZone, farmDay };
  }

  /**
   * Every house's week on a farm day ("2027-05-13"), from the plan alone. What it gives is also what farmcore.sectionSignals takes.
   * opts.forecast: { sun, highF, dewRisk } for the week, from the forecast Houses keeps (never fetched here); opts.links: each
   * house's controller and growing method, as farmcore.units reads them. The plan has a place for neither yet.
   */
  function farmWeek(eng, date, opts = {}) {
    const ctx = contextOf(eng, date, opts);
    const { book } = ctx;
    const until = list => list.filter(x => x && String(x.date) <= date);
    const out = { date, weeks: {}, walks: until(K.walks(book)).map(w => checkin(eng, w)), current: {}, links: opts.links || {}, stepHistory: until(K.stepHistory(book)), season: {}, valves: {}, notKnown: {} };
    for (const id of F.houseIds(eng)) {
      const house = houseWeek(ctx, id);
      if (house.week) out.weeks[id] = house.week;
      if (house.current) out.current[id] = house.current;
      for (const key of ['season', 'valves', 'notKnown']) out[key][id] = house[key];
    }
    shareFeed(Object.values(out.valves).flat());
    return out;
  }

  // ── what the walk still has to ask (#1178) ──
  const ODD_BANDS = 2;   // START: how many water bands a meter stands from the others before the grower is asked to squeeze the soil there
  /** Whether last week's move worked, asked where it can be told: a fast way kept in last week's record, its crop read then and
   *  now, and a hand way only once its job is ticked. proposed is the drawing's own rule: worked, partly or didnt from the two readings. */
  function askWorked(ctx, gardenId, kept, checkins) {
    const { eng, book, date, opts } = ctx;
    const lastMonday = addDays(mondayOf(date), -7);
    const move = K.movesGiven(book, gardenId, kept.season).find(m => m.week === A.weekOf(lastMonday));
    const way = move && F.moveWay(move.id);
    if (!way || way.slow) return null;
    if (way.lever === 'hand') {
      const done = K.tasks(book).some(task => {
        if (!task.from || !(task.done >= lastMonday && task.done <= date)) return false;
        const [kind, id, crop] = task.from.key.split(':');
        const at = task.from.walk.lastIndexOf('|');
        return kind === 'move' && id === move.id && (!crop || F.normalizeMoveCrop(crop) === move.crop)
          && task.from.walk.slice(0, at) === gardenId && task.from.walk.slice(at + 1) < mondayOf(date);
      });
      if (!done) return null;
    }
    const read = F.moveReadings(eng, gardenId, move, checkins, { links: opts.links });
    if (!read) return null;
    const now = Math.sign(read.now) === Math.sign(read.was) ? Math.abs(read.now) : 0;
    return { id: move.id, crop: move.crop, ...read, proposed: !now ? 'worked' : now < Math.abs(read.was) ? 'partly' : 'didnt' };
  }
  /** Whether to ask if flowers are setting: the week would be More fruit without that answer, and the house reached the crop's day ceiling in the last 7 days. Dropping flowers already found rule More fruit out. */
  function askSet(ctx, gardenId, kept) {
    if (!kept.walk) return false;
    const { book, date, opts } = ctx;
    const walks = { ...book.walks };
    for (const w of kept.sameWeek) {
      const key = K.keyOf(gardenId, w.date);
      const { worked } = w.picks;
      walks[key] = { ...walks[key], set: {}, picks: worked ? { worked } : {} };
    }
    const { week } = houseWeek({ ...ctx, book: { ...book, walks } }, gardenId);
    if (!week || week.move.kind !== 'move' || week.move.first.id !== 'more') return false;
    const { air } = houseAirOf(opts, gardenId, date, null);
    const ceiling = F.dayCeilingOf(week.move.lead.crop);
    return !!air && finite(air.highF) && finite(ceiling) && air.highF >= ceiling;
  }
  /** The one spot to squeeze: a meter ODD_BANDS or more from the middle band of the others on its crop in this house, two others at
   *  least. A silent or stepped-out meter is neither asked about nor counted. pctFull and dryLine are the meter's, others the middle of theirs. */
  function askSoil(ctx, gardenId) {
    const { eng, book, date, opts, farmDay } = ctx;
    const here = F.units(eng, gardenId, date, opts.links || {}).climate.occupants;
    const meters = meterReadings(eng, asOf(book, date, farmDay), gardenId, date, here, farmDay).filter(m => finite(m.pctFull) && finite(m.dryLine))
      .flatMap(m => [...new Set(here.filter(o => o.bedId === m.placement.bedId).map(o => F.moveCropOf(eng, o)).filter(Boolean))]
        .map(crop => ({ crop, id: m.placement.id, bedId: m.placement.bedId, spot: m.placement.spot || null, pctFull: m.pctFull, dryLine: m.dryLine, band: F.WATER_BANDS.indexOf(F.rootZoneState(m.pctFull, m.dryLine)) })));
    const odd = meters.map(m => {
      const others = meters.filter(o => o.crop === m.crop && o.id !== m.id);
      return { m, others, off: others.length >= 2 ? Math.abs(m.band - median(others.map(o => o.band))) : 0 };
    }).filter(x => x.off >= ODD_BANDS && x.m.spot)
      .sort((x, y) => y.off - x.off || x.m.id.localeCompare(y.m.id))[0];
    if (!odd) return null;
    const { bedId, spot, crop, pctFull, dryLine } = odd.m;
    return { bedId, spot, crop, pctFull, dryLine, others: round(median(odd.others.map(o => o.pctFull)), 1) };
  }
  /** The questions this walk still owes, for the screen only to show: { worked: { id, crop, was, now, proposed } or null, set: true
   *  or false, soil: { bedId, spot, crop, pctFull, dryLine, others } or null }. opts as farmWeek's. */
  function walkAsks(eng, gardenId, date, opts = {}) {
    const ctx = contextOf(eng, date, opts);
    const kept = houseBook(eng, ctx.book, gardenId, date, opts.links || {}, ctx.farmDay);
    const checkins = kept.walk ? kept.past.map(w => checkin(eng, w)).concat(checkinWith(eng, ctx.book, kept.walk, kept.sameWeek)) : [];
    return { worked: kept.walk ? askWorked(ctx, gardenId, kept, checkins) : null, set: askSet(ctx, gardenId, kept), soil: askSoil(ctx, gardenId) };
  }

  // Read-only preview. Recompute age and neighbours on each forecast day.
  // The week's move counts only where it is the climate's, and only on its
  // own days. Do not carry it into another week.
  function climateOutlook(eng, gardenId, date, days, opts = {}) {
    const current = farmWeek(eng, date, opts).weeks[gardenId];
    const row = current?.rows?.climate;
    const link = opts.links?.[gardenId]?.climate;
    const controller = opts.house || (typeof link === 'string' ? link : link?.house);
    const unit = d => F.units(eng, gardenId, d, opts.links || {}).climate;
    const key = u => JSON.stringify(u.occupants.map(o => [o.plantingId, o.crop, o.weight]).sort());
    const start = current && key(unit(current.date));
    const result = [];
    for (let i = 0; i < 7; i++) {
      const on = addDays(date, i);
      const matches = days.filter(d => d.date === on && (!d.house || d.house === controller) && (!d.gardenId || d.gardenId === gardenId));
      const forecast = matches.length === 1 ? matches[0] : null;
      const sun = C.underCloth(forecast?.sun, F.gardenCut(eng, gardenId, on));
      const hold = status => result.push({ date: on, status, canSend: false });
      if (!current || row?.status !== 'ok') {
        hold(row?.status || 'unknown-crop');
        continue;
      }
      const here = unit(on);
      if (here.occupants.some(o => !o.crop) || key(here) !== start) {
        hold('check-crops');
        continue;
      }
      if (mondayOf(on) !== mondayOf(current.date)) {
        hold('next-walk');
        continue;
      }
      if (!finite(sun) || sun < 0 || sun > 1) {
        hold('missing-light');
        continue;
      }
      const projected = F.climateFor(here, { sun, step: F.stepOn(current.move, on) });
      if (projected.status !== 'ok') {
        hold(projected.status);
        continue;
      }
      const beyond = Object.entries(current.envelope || {}).some(([k, [lo, hi]]) =>
        projected[k] && (projected[k].target < lo || projected[k].target > hi));
      if (beyond || projected.settling !== row.settling) {
        hold('review-band');
        continue;
      }
      result.push({ date: on, status: 'preview', canSend: false, sun, move: projected.step ? projected.step.id : null,
        dayF: projected.day.target, nightF: projected.night.target, dayHeatF: projected.dayHeat?.target ?? null,
        floor: projected.floor, ceiling: projected.ceiling, settling: projected.settling, blockedBy: projected.blockedBy,
        basis: forecast.basis || 'Forecast light and this week’s crop band' });
    }
    return result;
  }

  // ── water autopilot sizing (#800) ──
  const HOUSE_RUNS = 3;
  const MISSED_RAIN_MIN_IN = 0.05;
  const HOT_DEMAND_DELTA_IN = 0.02;
  const HOT_HIGH_DELTA_F = 5;
  const MM_PER_IN = 25.4;
  const roundClean = (n, places) => {
    const r = Number(n.toFixed(places));
    return Object.is(r, -0) ? 0 : r;
  };
  function hasWaterForecast(forecast) {
    if (!forecast || typeof forecast !== 'object') {
      return false;
    }
    if (Array.isArray(forecast.days) && forecast.days.length > 0) {
      return true;
    }
    return finite(forecast.et0In) || finite(forecast.et0Mm);
  }
  function resolveZoneRecord(ctx, zone) {
    const book = (ctx && ctx.book) || (ctx && ctx.eng ? F.waterFeedOf(ctx.eng) : {});
    if (typeof zone === 'string') {
      return { z: (book.zones && book.zones[zone]) || null, book };
    }
    if (!zone || typeof zone !== 'object') {
      return { z: null, book };
    }
    const saved = zone.id && book.zones && book.zones[zone.id] ? book.zones[zone.id] : null;
    if (!saved) {
      return { z: zone, book };
    }
    return {
      z: { ...saved, ...zone, beds: zone.beds || zone.bedIds || saved.beds },
      book
    };
  }
  function resolveZoneKind(ctx, z, weekStart) {
    const rawKind = z.kind || (ctx && ctx.kind) || null;
    const rawMethod = z.method || (ctx && ctx.method) || null;
    const bedIds = Array.isArray(z.beds) ? z.beds : Array.isArray(z.bedIds) ? z.bedIds : [];
    const eng = ctx && ctx.eng;
    const firstBed = eng ? bedIds.map(id => eng.bedOf(id)).find(Boolean) : null;
    const gardenId = z.gardenId || (firstBed && firstBed.gardenId) || null;
    const garden = eng && gardenId ? (eng.plan.gardens || []).find(g => g.id === gardenId) || null : null;
    const links = (ctx && (ctx.links || (ctx.opts && ctx.opts.links))) || {};
    const link = gardenId ? links[gardenId] : undefined;
    let kind;
    if (rawKind === 'bags' || rawKind === 'bag' || rawMethod === 'bag') {
      kind = 'bags';
    } else if (rawKind === 'house') {
      kind = 'house';
    } else if (rawKind === 'out') {
      kind = 'out';
    } else {
      const occs = eng && bedIds.length ? F.occupants(eng, bedIds, weekStart, link) : [];
      const hasBag = occs.length > 0 && occs.some(o => o.method === 'bag');
      const isCoveredGarden = Boolean(
        garden && (
          ['greenhouse', 'tunnel'].includes(garden.type)
          || ['heated', 'tunnel'].includes(garden.growingEnvironment)
          || (eng && F.houseIds(eng).includes(garden.id))
        )
      );
      if (hasBag) {
        kind = 'bags';
      } else if (isCoveredGarden) {
        kind = 'house';
      } else {
        kind = 'out';
      }
    }
    const covered = typeof z.covered === 'boolean'
      ? z.covered
      : typeof (ctx && ctx.covered) === 'boolean'
        ? ctx.covered
        : kind !== 'out';
    return { kind, covered, bedIds, gardenId, garden, link };
  }
  function resolveSkipSet(rawSkip, weekDays) {
    const out = new Set();
    if (!rawSkip) {
      return out;
    }
    const list = rawSkip instanceof Set ? [...rawSkip] : Array.isArray(rawSkip) ? rawSkip : [];
    for (const item of list) {
      if (typeof item === 'string' && weekDays.includes(item)) {
        out.add(item);
      } else if (Number.isInteger(item) && item >= 0 && item < weekDays.length) {
        out.add(weekDays[item]);
      }
    }
    return out;
  }
  function resolveSteer(ctx, z, weekStart, weekDays) {
    const weekIso = A.weekOf(weekStart);
    const skipSet = resolveSkipSet(ctx?.skipDays ?? z?.skipDays ?? z?.skip, weekDays);
    let steerWeek = false;
    const steerPlan = { minutesADay: null, minutesARun: null, runsADay: null };
    const applySteerObj = obj => {
      if (!obj || typeof obj !== 'object') {
        return;
      }
      if (obj.active === false) {
        return;
      }
      const targetZone = obj.zoneId || (obj.lands && obj.lands.zoneId) || null;
      if (targetZone && z.id && targetZone !== z.id) {
        return;
      }
      if (obj.week && obj.week !== weekIso) {
        return;
      }
      if (obj.date && mondayOf(obj.date) !== weekStart) {
        return;
      }
      steerWeek = true;
      const rawSkips = obj.skipDays || obj.skip
        || ((!obj.id || obj.id === 'drier') ? (obj.days || (obj.lands && obj.lands.days)) : null);
      for (const d of resolveSkipSet(rawSkips, weekDays)) {
        skipSet.add(d);
      }
      if (finite(obj.minutesADay)) {
        steerPlan.minutesADay = obj.minutesADay;
      }
      if (finite(obj.minutesARun)) {
        steerPlan.minutesARun = obj.minutesARun;
      }
      if (finite(obj.runsADay)) {
        steerPlan.runsADay = obj.runsADay;
      }
    };
    const rawSteer = (ctx && ctx.steer && typeof ctx.steer === 'object' && z.id && ctx.steer[z.id] && typeof ctx.steer[z.id] === 'object')
      ? ctx.steer[z.id]
      : (ctx && ctx.steer) || z.steer || null;
    if (rawSteer === true) {
      steerWeek = true;
    } else if (rawSteer && typeof rawSteer === 'object') {
      applySteerObj(rawSteer);
    }
    if (ctx && ctx.steerWeek === true) {
      steerWeek = true;
    } else if (z && z.steerWeek === true) {
      steerWeek = true;
    }
    const wk = ctx && ctx.week;
    if (wk && wk.date && mondayOf(wk.date) === weekStart) {
      const firstMove = wk.move && wk.move.kind === 'move' ? wk.move.first : null;
      if (firstMove && firstMove.lever === 'water' && firstMove.lands && firstMove.lands.zoneId === z.id) {
        steerWeek = true;
        if (firstMove.id === 'drier' && Array.isArray(firstMove.lands.days)) {
          for (const d of resolveSkipSet(firstMove.lands.days, weekDays)) {
            skipSet.add(d);
          }
        }
      }
    }
    return { steerWeek, skipSet, steerPlan };
  }
  function resolveZoneLeakHeld(ctx, z, book, day) {
    if ((ctx && ctx.leakHeld === true) || (z && z.leakHeld === true)) {
      return true;
    }
    if (ctx && ctx.leaks && ctx.leaks.states && z.id && ctx.leaks.states[z.id] && ctx.leaks.states[z.id].held) {
      return true;
    }
    if (ctx && ctx.week && ctx.week.rows && Array.isArray(ctx.week.rows.water) && z.id) {
      const row = ctx.week.rows.water.find(r => r && r.unitId === z.id);
      if (row && row.status === 'as-approved') {
        return true;
      }
    }
    if (ctx && ctx.eng && z && z.id) {
      const engBook = F.waterFeedOf(ctx.eng);
      const leakEng = book && book !== engBook
        ? { ...ctx.eng, plan: { ...ctx.eng.plan, lrfNext: { ...(ctx.eng.plan.lrfNext || {}), waterFeed: book } } }
        : ctx.eng;
      const report = F.leakReport(leakEng, day);
      if (report && report.states && report.states[z.id] && report.states[z.id].held) {
        return true;
      }
    }
    return false;
  }
  function et0FromEntry(entry, date, covered) {
    if (!entry || typeof entry !== 'object') {
      return null;
    }
    if (finite(entry.et0In) && entry.et0In >= 0) {
      return entry.et0In;
    }
    if (finite(entry.et0Mm) && entry.et0Mm >= 0) {
      return entry.et0Mm / MM_PER_IN;
    }
    if (finite(entry.tmaxF) && finite(entry.tminF)) {
      const lat = finite(entry.lat) ? entry.lat : 41.6;
      if (!covered) {
        const res = F.etoOutdoor({ date: entry.date || date, lat, ...entry });
        if (res && res.ok && finite(res.etoIn)) {
          return res.etoIn;
        }
      }
      const mm = F.etoHargreaves({ date: entry.date || date, tmaxF: entry.tmaxF, tminF: entry.tminF, lat, cover: covered ? F.COVER : null });
      if (finite(mm)) {
        return mm / MM_PER_IN;
      }
    }
    return null;
  }
  function resolveZoneHydrology(ctx, z, book, weekStart, meta) {
    const { kind, bedIds, gardenId, garden, link } = meta;
    const eng = ctx && ctx.eng;
    const forecast = (ctx && ctx.forecast) || (ctx && ctx.opts && ctx.opts.forecast) || null;
    const forecastDays = (ctx && Array.isArray(ctx.forecastDays) && ctx.forecastDays)
      || (forecast && Array.isArray(forecast.days) && forecast.days)
      || (ctx && Array.isArray(ctx.days) && ctx.days)
      || null;
    let consensus = (ctx && ctx.consensus) || null;
    if (!consensus && eng && bedIds.length > 0) {
      const walk = ctx && ctx.walk;
      const walkCheckin = (ctx && ctx.checkin) || (walk ? checkin(eng, walk) : undefined);
      consensus = F.valveConsensus(eng, book, z, weekStart, {
        checkin: walkCheckin,
        link,
        forecastDays: forecastDays || undefined,
        et0In: forecast && finite(forecast.et0In) ? forecast.et0In : undefined,
        hotEt0In: forecast && finite(forecast.hotEt0In) ? forecast.hotEt0In : undefined
      });
    }
    const areaOf = eng && garden
      ? (ctx && typeof ctx.areaFor === 'function' ? ctx.areaFor(gardenId) : W.bedBasis(eng, garden).areaOf)
      : null;
    let rate = null;
    if (ctx && finite(ctx.inPerHour) && ctx.inPerHour > 0) {
      rate = ctx.inPerHour;
    } else if (finite(z.inPerHour) && z.inPerHour > 0) {
      rate = z.inPerHour;
    } else if (eng) {
      const baseRate = areaOf ? inPerHour(eng, book, z, weekStart, areaOf) : null;
      const plantedBeds = consensus ? consensus.beds.length : 0;
      const distinctCrops = consensus ? new Set(consensus.beds.map(b => b.crop || b.cropId).filter(Boolean)).size : 0;
      const hasAssumed = consensus ? consensus.beds.some(b => b.assumed) : false;
      const varyingRates = consensus && consensus.beds.length > 1 && new Set(consensus.beds.map(b => b.inPerHour).filter(finite)).size > 1;
      const leadRate = consensus && consensus.lead && finite(consensus.lead.inPerHour) && consensus.lead.inPerHour > 0
        ? consensus.lead.inPerHour
        : null;
      const useLead = Boolean(consensus && (distinctCrops > 1 || hasAssumed || varyingRates || (plantedBeds >= 1 && !baseRate)) && leadRate);
      if (useLead) {
        rate = leadRate;
      } else if (baseRate && baseRate > 0) {
        rate = baseRate;
      } else if (kind === 'bags' && finite(z.rate) && z.rate > 0 && bedIds.length > 0) {
        const areas = bedIds.map(id => {
          const b = eng.bedOf(id);
          return b && b.w > 0 && b.l > 0 ? b.w * b.l : 0;
        });
        if (areas.length && areas.every(a => a > 0)) {
          rate = W.inchesOver(z.rate * 60, areas.reduce((s, a) => s + a, 0));
        }
      }
    }
    const lead = consensus && consensus.lead ? consensus.lead : null;
    const method = kind === 'bags' ? 'bag' : 'soil';
    const d0 = F.SOIL_DEFAULTS[method] || F.SOIL_DEFAULTS.soil;
    let tawIn = d0.tawIn;
    if (ctx && finite(ctx.tawIn) && ctx.tawIn > 0) {
      tawIn = ctx.tawIn;
    } else if (finite(z.tawIn) && z.tawIn > 0) {
      tawIn = z.tawIn;
    } else if (kind !== 'bags' && lead && finite(lead.tawIn) && lead.tawIn > 0) {
      tawIn = lead.tawIn;
    }
    const crop = (ctx && ctx.crop) || z.crop || (lead && lead.crop) || null;
    const kc = (ctx && finite(ctx.kc) ? ctx.kc : null) ?? (finite(z.kc) ? z.kc : null) ?? (lead && finite(lead.kc) ? lead.kc : null);
    let refill = null;
    let p = null;
    if (ctx && finite(ctx.refill)) {
      refill = ctx.refill;
    } else if (finite(z.refill)) {
      refill = z.refill;
    }
    if (ctx && finite(ctx.p) && ctx.p > 0 && ctx.p <= 1) {
      p = ctx.p;
    } else if (finite(z.p) && z.p > 0 && z.p <= 1) {
      p = z.p;
    } else if (refill != null) {
      p = (100 - refill) / 100;
    } else if (lead && finite(lead.p) && lead.p > 0 && lead.p <= 1) {
      p = lead.p;
    } else {
      p = F.depletionP(crop, 0.15 * MM_PER_IN);
    }
    if (refill == null) {
      refill = roundClean(100 * (1 - p), 1);
    }
    let lastWeek = (ctx && ctx.lastWeek) || null;
    if (!lastWeek && eng && areaOf && z.id && (ctx.runs || (book && book.reports))) {
      const tz = (ctx && ctx.timeZone) || Q.farmTimeZone(eng.plan);
      const fd = (ctx && ctx.farmDay) || (stamp => {
        try {
          return Q.farmDayOf(stamp, tz);
        } catch {
          return null;
        }
      });
      const runs = (ctx && ctx.runs) || W.groups(book, 'run', { untimed: true });
      lastWeek = lastWeekOf({ runs, date: weekStart, timeZone: tz, farmDay: fd }, z.id, areaOf);
    }
    return { rate, tawIn, p, refill, crop, kc, consensus, lead, lastWeek, areaOf };
  }
  /* what of the sky's light reaches the crop on a day: all of it, but under a shade cloth marked on (#1118) */
  const litOf = (ctx, meta) => date => (meta.covered && ctx?.eng ? 1 - F.gardenCut(ctx.eng, meta.gardenId, date) : 1);
  function resolveDemandDays(dayDates, rawList, forecast, covered, kc, lit = () => 1) {
    const byDate = new Map();
    const list = Array.isArray(rawList) ? rawList : [];
    const positional = list.length === dayDates.length && list.every(d => d && !d.date);
    if (!positional) {
      for (const item of list) {
        if (item && typeof item.date === 'string') {
          byDate.set(item.date, item);
        }
      }
    }
    const defaultEt0 = forecast && finite(forecast.et0In)
      ? forecast.et0In
      : (forecast && finite(forecast.et0Mm) ? forecast.et0Mm / MM_PER_IN : null);
    const cropKc = finite(kc) && kc > 0 ? kc : 1;
    const srcOf = i => (positional ? list[i] : byDate.get(dayDates[i]));
    const uses = dayDates.map((date, i) => {
      const src = srcOf(i);
      if (src && finite(src.etcIn)) {
        return Math.max(0, src.etcIn);
      }
      const et0 = et0FromEntry(src, date, covered) ?? defaultEt0;
      const dayKc = src && finite(src.kc) && src.kc > 0 ? src.kc : cropKc;
      return et0 == null ? null : Math.max(0, et0 * dayKc) * lit(date);
    });
    const known = uses.map((use, i) => i).filter(i => uses[i] != null);
    if (!known.length) {
      return null;
    }
    // The hourly forecast starts at the hour it is read, so the day itself has no full figures: it uses what the nearest day with them does, and counts no rain.
    const useOf = i => uses[known.reduce((best, k) => (Math.abs(k - i) < Math.abs(best - i) ? k : best))];
    const out = [];
    for (let i = 0; i < dayDates.length; i++) {
      const date = dayDates[i];
      const src = srcOf(i);
      const etcIn = useOf(i);
      const rainIn = covered ? 0 : (src && finite(src.rainIn) && src.rainIn > 0 ? src.rainIn : 0);
      const highF = src && finite(src.highF) ? src.highF : (src && finite(src.tmaxF) ? src.tmaxF : null);
      const minutes = src && finite(src.minutes) ? Math.max(0, src.minutes) : null;
      const appliedIn = src && finite(src.appliedIn) ? Math.max(0, src.appliedIn) : null;
      const plannedRainIn = src && finite(src.plannedRainIn) ? Math.max(0, src.plannedRainIn) : null;
      const plannedEtcIn = src && finite(src.plannedEtcIn) ? Math.max(0, src.plannedEtcIn) : null;
      const plannedHighF = src && finite(src.plannedHighF) ? src.plannedHighF : null;
      out.push({ date, etcIn, rainIn, highF, minutes, appliedIn, plannedRainIn, plannedEtcIn, plannedHighF });
    }
    return out;
  }
  function resolveStartDr(ctx, z, weekStart, hydrology, meta) {
    const { tawIn, p, refill, rate, lead } = hydrology;
    const { kind, covered } = meta;
    const raw = tawIn * p;
    const sundayBefore = addDays(weekStart, -1);
    const directDr = ctx && finite(ctx.startDr) ? ctx.startDr : (finite(z.startDr) ? z.startDr : null);
    if (directDr != null) {
      return Math.max(0, Math.min(tawIn, directDr));
    }
    const directLevel = ctx && finite(ctx.startLevel) ? ctx.startLevel : (finite(z.startLevel) ? z.startLevel : null);
    if (directLevel != null) {
      const lvl = Math.max(0, Math.min(100, directLevel));
      return tawIn * (1 - lvl / 100);
    }
    if (ctx && Array.isArray(ctx.pastDays) && ctx.pastDays.length) {
      const before = ctx.pastDays.filter(d => d && (!d.date || d.date <= sundayBefore));
      if (before.length) {
        const pastSim = F.soilWaterForward(
          { tawIn, p, refill, covered, kind, inPerHour: rate, startDr: ctx.pastStartDr, startLevel: ctx.pastStartLevel },
          before,
          { obs: ctx.obs, meters: ctx.meters }
        );
        return tawIn * (1 - pastSim.levelExact / 100);
      }
    }
    if (lead && lead.soil && finite(lead.level)) {
      return tawIn * (1 - Math.max(0, Math.min(100, lead.level)) / 100);
    }
    return raw * 0.5;
  }
  function resolveCurrentSchedule(ctx, z, kind, hydrology) {
    const { consensus, lastWeek } = hydrology;
    const sched = (ctx && (ctx.approved || ctx.schedule)) || {};
    const inferredRuns = lastWeek && lastWeek.runs > 0 && lastWeek.days > 0
      ? Math.max(1, Math.round(lastWeek.runs / lastWeek.days))
      : null;
    const runsFrom = [sched.runsADay, ctx && ctx.runsADay, z.runsADay, inferredRuns].find(v => Number.isInteger(v) && v >= 1);
    let runsADay;
    if (kind === 'bags') {
      runsADay = runsFrom ?? null;
    } else if (kind === 'house') {
      runsADay = runsFrom ?? HOUSE_RUNS;
    } else {
      runsADay = runsFrom ?? (consensus && Number.isInteger(consensus.runsADay) && consensus.runsADay >= 1 ? consensus.runsADay : 1);
    }
    const lastDayMins = [sched.minutesADay, ctx && ctx.minutesADay, ctx && ctx.lastMinutesADay, z.minutesADay, z.lastMinutesADay].find(v => finite(v) && v >= 0) ?? null;
    const rawPerRun = [sched.minutesARun, ctx && ctx.minutesARun, z.minutesARun].find(v => finite(v) && v > 0)
      ?? (lastWeek && finite(lastWeek.minutesARun) && lastWeek.minutesARun > 0 ? Math.round(lastWeek.minutesARun) : null)
      ?? (lastDayMins != null && runsADay > 0 ? Math.round(lastDayMins / runsADay) : null);
    const minutesARun = rawPerRun != null && rawPerRun > 0 ? rawPerRun : null;
    const minutesADay = lastDayMins != null
      ? lastDayMins
      : (minutesARun != null && runsADay != null ? minutesARun * runsADay : null);
    return { runsADay, minutesARun, minutesADay };
  }
  function pickNearer(ideal, loVal, hiVal, simLo, simHi) {
    const distLo = Math.abs(simLo.levelExact - ideal);
    const distHi = Math.abs(simHi.levelExact - ideal);
    return distLo <= distHi + 1e-9 ? { picked: loVal, sim: simLo } : { picked: hiVal, sim: simHi };
  }

  /**
   * Autopilot weekly sizing (#800): sizes Monday-to-Sunday water so the root zone ends Sunday in Ideal,
   * never exceeding the zone's hard maximum. Bag zones size in whole runs a day at their set minutes a run;
   * outside and house zones size in whole minutes a run. A steer week keeps its plan unchanged.
   */
  function sizeWeek(ctx, zone) {
    const date = ctx && (ctx.date || ctx.day);
    A.weekOf(date);
    const weekStart = mondayOf(date);
    const weekDays = [];
    for (let i = 0; i < 7; i++) {
      weekDays.push(addDays(weekStart, i));
    }
    const { z, book } = resolveZoneRecord(ctx, zone);
    if (!z) {
      return null;
    }
    const meta = resolveZoneKind(ctx, z, weekStart);
    const hydrology = resolveZoneHydrology(ctx, z, book, weekStart, meta);
    const { rate, tawIn, p, refill, kc } = hydrology;
    if (!(rate > 0) || !(tawIn > 0)) {
      return null;
    }
    const forecast = (ctx && ctx.forecast) || (ctx && ctx.opts && ctx.opts.forecast) || null;
    const rawForecastDays = (ctx && Array.isArray(ctx.forecastDays) && ctx.forecastDays)
      || (forecast && Array.isArray(forecast.days) && forecast.days)
      || (ctx && Array.isArray(ctx.days) && ctx.days)
      || null;
    const demand = resolveDemandDays(weekDays, rawForecastDays, forecast, meta.covered, kc, litOf(ctx, meta));
    if (!demand) {
      return null;
    }
    const sched = resolveCurrentSchedule(ctx, z, meta.kind, hydrology);
    if (meta.kind === 'bags' && !(sched.minutesARun > 0)) {
      return null;
    }
    const steer = resolveSteer(ctx, z, weekStart, weekDays);
    const leakHeld = resolveZoneLeakHeld(ctx, z, book, date);
    const hardMax = W.zoneHardMax(z, {
      kind: meta.kind,
      runsADay: steer.steerPlan.runsADay ?? sched.runsADay,
      minutesARun: steer.steerPlan.minutesARun ?? sched.minutesARun
    });
    const startDr = resolveStartDr(ctx, z, weekStart, hydrology, meta);
    const startLevelExact = Math.max(0, Math.min(100, 100 * (1 - startDr / tawIn)));
    const zoneModel = { tawIn, p, refill, covered: meta.covered, kind: meta.kind, inPerHour: rate, startDr };
    const simWith = (dailyMins, skipSet) => F.soilWaterForward(
      zoneModel,
      demand.map(d => ({ date: d.date, etcIn: d.etcIn, rainIn: d.rainIn, minutes: skipSet.has(d.date) ? 0 : dailyMins }))
    );
    const zeroSim = simWith(0, steer.skipSet);
    const ideal = zeroSim.ideal;
    const useExact = zeroSim.etcExact;
    const rainExact = zeroSim.countedRainExact;
    const gapExact = (ideal - startLevelExact) / 100 * tawIn;
    const needIn = {
      use: roundClean(useExact, 3),
      gap: roundClean(gapExact, 3),
      rain: roundClean(rainExact, 3)
    };
    if (leakHeld) {
      const keptMins = sched.minutesADay != null ? sched.minutesADay : 0;
      const leakSim = simWith(keptMins, steer.skipSet);
      return {
        minutesADay: sched.minutesADay,
        minutesARun: sched.minutesARun,
        runsADay: sched.runsADay,
        raw: null,
        max: hardMax.max,
        maxSet: hardMax.maxSet,
        capped: false,
        wanted: null,
        steerWeek: false,
        leakHeld: true,
        needIn,
        endsSunday: { level: leakSim.level, state: leakSim.state }
      };
    }
    if (steer.steerWeek) {
      let runsADay = steer.steerPlan.runsADay ?? sched.runsADay;
      let minutesARun = steer.steerPlan.minutesARun ?? sched.minutesARun;
      let minutesADay = steer.steerPlan.minutesADay ?? sched.minutesADay;
      if (minutesARun == null && minutesADay != null && runsADay > 0) {
        minutesARun = Math.round(minutesADay / runsADay);
      }
      if (minutesADay == null && minutesARun != null && runsADay != null) {
        minutesADay = minutesARun * runsADay;
      }
      let capped = false;
      let wanted = null;
      if (hardMax.maxSet && hardMax.max != null && minutesADay != null && minutesADay > hardMax.max) {
        wanted = minutesADay;
        capped = true;
        if (meta.kind === 'bags' && hardMax.maxRuns != null) {
          minutesARun = Math.min(minutesARun || hardMax.maxMinutes, hardMax.maxMinutes);
          runsADay = Math.min(runsADay || hardMax.maxRuns, hardMax.maxRuns);
          minutesADay = minutesARun * runsADay;
        } else {
          minutesARun = hardMax.maxMinutes;
          minutesADay = hardMax.max;
        }
      }
      const steerSim = simWith(minutesADay != null ? minutesADay : 0, steer.skipSet);
      return {
        minutesADay,
        minutesARun,
        runsADay,
        raw: minutesADay != null ? roundClean(minutesADay, 2) : null,
        max: hardMax.max,
        maxSet: hardMax.maxSet,
        capped,
        wanted,
        steerWeek: true,
        skipDays: [...steer.skipSet].sort(),
        needIn,
        endsSunday: { level: steerSim.level, state: steerSim.state }
      };
    }
    const daysThatRun = weekDays.filter(d => !steer.skipSet.has(d)).length;
    const need = Math.max(0, useExact + gapExact - rainExact);
    const rawDaily = daysThatRun > 0 ? need / daysThatRun / rate * 60 : 0;
    if (meta.kind === 'bags') {
      const perRun = sched.minutesARun;
      const inPerRun = perRun / 60 * rate;
      const rawRuns = daysThatRun > 0 && inPerRun > 0 ? need / daysThatRun / inPerRun : 0;
      const fRuns = Math.max(0, Math.floor(rawRuns));
      const cRuns = Math.max(0, Math.ceil(rawRuns));
      const simF = simWith(fRuns * perRun, steer.skipSet);
      const simC = cRuns === fRuns ? simF : simWith(cRuns * perRun, steer.skipSet);
      const chosen = pickNearer(ideal, fRuns, cRuns, simF, simC);
      const uncappedRuns = chosen.picked;
      const uncappedMinutes = uncappedRuns * perRun;
      let finalPerRun = perRun;
      let finalRuns = uncappedRuns;
      let capped = false;
      let wanted = null;
      if (hardMax.maxSet) {
        const cappedPerRun = perRun > hardMax.maxMinutes;
        const cappedRuns = hardMax.maxRuns != null && uncappedRuns > hardMax.maxRuns;
        if (cappedPerRun || cappedRuns) {
          capped = true;
          wanted = uncappedMinutes;
          finalPerRun = Math.min(perRun, hardMax.maxMinutes);
          finalRuns = cappedRuns ? hardMax.maxRuns : uncappedRuns;
        }
      }
      const minutesADay = finalPerRun * finalRuns;
      const finalSim = capped ? simWith(minutesADay, steer.skipSet) : chosen.sim;
      return {
        minutesADay,
        minutesARun: finalPerRun,
        runsADay: finalRuns,
        raw: roundClean(rawDaily, 2),
        max: hardMax.max,
        maxSet: hardMax.maxSet,
        capped,
        wanted,
        steerWeek: false,
        needIn,
        endsSunday: { level: finalSim.level, state: finalSim.state }
      };
    }
    const runs = sched.runsADay;
    const rawPerRun = daysThatRun > 0 && runs > 0 ? rawDaily / runs : 0;
    const fMin = Math.max(0, Math.floor(rawPerRun));
    const cMin = Math.max(0, Math.ceil(rawPerRun));
    const simF = simWith(fMin * runs, steer.skipSet);
    const simC = cMin === fMin ? simF : simWith(cMin * runs, steer.skipSet);
    const chosen = pickNearer(ideal, fMin, cMin, simF, simC);
    const uncappedPerRun = chosen.picked;
    const uncappedMinutes = uncappedPerRun * runs;
    let finalPerRun = uncappedPerRun;
    let capped = false;
    let wanted = null;
    if (hardMax.maxSet && uncappedPerRun > hardMax.maxMinutes) {
      capped = true;
      wanted = uncappedMinutes;
      finalPerRun = hardMax.maxMinutes;
    }
    const minutesADay = finalPerRun * runs;
    const finalSim = capped ? simWith(minutesADay, steer.skipSet) : chosen.sim;
    return {
      minutesADay,
      minutesARun: finalPerRun,
      runsADay: runs,
      raw: roundClean(rawDaily, 2),
      max: hardMax.max,
      maxSet: hardMax.maxSet,
      capped,
      wanted,
      steerWeek: false,
      needIn,
      endsSunday: { level: finalSim.level, state: finalSim.state }
    };
  }

  function resolveOneOffCause(ctx, z, day, oneOffDay, weekStart, covered, simDays, remainingDays, plannedList) {
    if (ctx && typeof ctx.cause === 'string' && ctx.cause.trim()) {
      return ctx.cause.trim();
    }
    const plannedByDate = new Map();
    if (Array.isArray(plannedList)) {
      for (const p of plannedList) {
        if (p && typeof p.date === 'string') {
          plannedByDate.set(p.date, p);
        }
      }
    }
    if (!covered) {
      let bestDay = null;
      let bestShortfall = MISSED_RAIN_MIN_IN;
      for (const d of simDays) {
        if (d.date < weekStart || d.date > day) {
          continue;
        }
        const p = plannedByDate.get(d.date);
        const plannedRain = finite(d.plannedRainIn)
          ? d.plannedRainIn
          : (p && finite(p.rainIn) ? p.rainIn : 0);
        const actualRain = finite(d.rainIn) ? d.rainIn : 0;
        const shortfall = plannedRain - actualRain;
        if (shortfall > bestShortfall + 1e-9) {
          bestShortfall = shortfall;
          bestDay = d.date;
        }
      }
      if (bestDay) {
        return 'missed-rain:' + bestDay + ':' + oneOffDay;
      }
    }
    let remActualEtc = 0;
    let remPlannedEtc = 0;
    let hasPlannedEtc = false;
    let remActualHigh = -Infinity;
    let remPlannedHigh = -Infinity;
    for (const d of remainingDays) {
      const p = plannedByDate.get(d.date);
      remActualEtc += finite(d.etcIn) ? d.etcIn : 0;
      const pEtc = finite(d.plannedEtcIn) ? d.plannedEtcIn : (p && finite(p.etcIn) ? p.etcIn : null);
      if (pEtc != null) {
        remPlannedEtc += pEtc;
        hasPlannedEtc = true;
      }
      if (finite(d.highF)) {
        remActualHigh = Math.max(remActualHigh, d.highF);
      }
      const pHigh = finite(d.plannedHighF) ? d.plannedHighF : (p && finite(p.highF) ? p.highF : (p && finite(p.tmaxF) ? p.tmaxF : null));
      if (pHigh != null) {
        remPlannedHigh = Math.max(remPlannedHigh, pHigh);
      }
    }
    if ((hasPlannedEtc && remActualEtc - remPlannedEtc > HOT_DEMAND_DELTA_IN)
      || (finite(remActualHigh) && finite(remPlannedHigh) && remActualHigh - remPlannedHigh >= HOT_HIGH_DELTA_F)) {
      return 'forecast-demand:' + oneOffDay;
    }
    return 'dry-zone:' + (z.id || 'zone') + ':' + oneOffDay;
  }

  /**
   * Mid-week one-off sizing (#800 Rules 4 & 5): between Mondays, asked only when a zone would drop under
   * its refill point before Monday. Sized to end Sunday in Ideal, never over maxMinutes (or maxRuns for bags).
   * Shared-cause one-offs on the same morning (such as missed rain) carry one deterministic `cause` key.
   * When a bag zone's daily run limit leaves no room for an extra run, returns a distinct blocked result
   * (`blockedBy: 'maxRuns'`, `runs: 0`, `minutes: 0`, no `cause`) rather than offering a zero-run ask.
   */
  function sizeOneOff(ctx, zone, day) {
    const askDay = day || (ctx && (ctx.day || ctx.date));
    A.weekOf(askDay);
    const weekStart = mondayOf(askDay);
    const weekEnd = addDays(weekStart, 6);
    if (askDay <= weekStart || askDay >= weekEnd) {
      return null;
    }
    const weekDays = [];
    for (let i = 0; i < 7; i++) {
      weekDays.push(addDays(weekStart, i));
    }
    const { z, book } = resolveZoneRecord(ctx, zone);
    if (!z) {
      return null;
    }
    if (resolveZoneLeakHeld(ctx, z, book, askDay)) {
      return null;
    }
    const oneOffDay = ctx && typeof ctx.oneOffDay === 'string' && ctx.oneOffDay > askDay && ctx.oneOffDay <= weekEnd
      ? ctx.oneOffDay
      : addDays(askDay, 1);
    const meta = resolveZoneKind(ctx, z, weekStart);
    const hydrology = resolveZoneHydrology(ctx, z, book, weekStart, meta);
    const { rate, tawIn, p, refill, kc } = hydrology;
    if (!(rate > 0) || !(tawIn > 0)) {
      return null;
    }
    const sched = resolveCurrentSchedule(ctx, z, meta.kind, hydrology);
    if (meta.kind === 'bags' && !(sched.minutesARun > 0)) {
      return null;
    }
    const steer = resolveSteer(ctx, z, weekStart, weekDays);
    const scheduledMins = sched.minutesADay != null ? sched.minutesADay : 0;
    const forecast = (ctx && ctx.forecast) || (ctx && ctx.opts && ctx.opts.forecast) || null;
    const rawDays = (ctx && Array.isArray(ctx.days) && ctx.days)
      || (ctx && Array.isArray(ctx.forecastDays) && ctx.forecastDays)
      || (forecast && Array.isArray(forecast.days) && forecast.days)
      || null;
    const remainingDates = weekDays.filter(d => d > askDay);
    let fullWeekDemand = resolveDemandDays(weekDays, rawDays, forecast, meta.covered, kc, litOf(ctx, meta));
    let remainingDemand = null;
    let drOnAskDay = null;
    let baseRemainingSim = null;
    const zoneBase = { tawIn, p, refill, covered: meta.covered, kind: meta.kind, inPerHour: rate };
    if (fullWeekDemand) {
      const startDr = resolveStartDr(ctx, z, weekStart, hydrology, meta);
      const scheduledSeries = fullWeekDemand.map(d => ({
        date: d.date,
        etcIn: d.etcIn,
        rainIn: d.rainIn,
        appliedIn: d.appliedIn != null ? d.appliedIn : undefined,
        minutes: d.minutes != null ? d.minutes : (steer.skipSet.has(d.date) ? 0 : scheduledMins)
      }));
      const fullSim = F.soilWaterForward(
        { ...zoneBase, startDr },
        scheduledSeries,
        { obs: ctx && ctx.obs, meters: ctx && ctx.meters }
      );
      const askIdx = fullSim.daily.findIndex(r => r.date === askDay);
      if (askIdx < 0) {
        return null;
      }
      drOnAskDay = tawIn * (1 - fullSim.daily[askIdx].levelExact / 100);
      remainingDemand = scheduledSeries.slice(askIdx + 1);
      baseRemainingSim = F.soilWaterForward({ ...zoneBase, startDr: drOnAskDay }, remainingDemand);
    } else {
      const remRaw = resolveDemandDays(remainingDates, rawDays, forecast, meta.covered, kc, litOf(ctx, meta));
      if (!remRaw) {
        return null;
      }
      const curDr = ctx && finite(ctx.currentDr) ? ctx.currentDr : null;
      const curLevel = ctx && finite(ctx.currentLevel)
        ? ctx.currentLevel
        : (ctx && finite(ctx.levelOnDay) ? ctx.levelOnDay : null);
      if (curDr != null) {
        drOnAskDay = Math.max(0, Math.min(tawIn, curDr));
      } else if (curLevel != null) {
        drOnAskDay = tawIn * (1 - Math.max(0, Math.min(100, curLevel)) / 100);
      } else {
        drOnAskDay = resolveStartDr(ctx, z, weekStart, hydrology, meta);
      }
      remainingDemand = remRaw.map(d => ({
        date: d.date,
        etcIn: d.etcIn,
        rainIn: d.rainIn,
        appliedIn: d.appliedIn != null ? d.appliedIn : undefined,
        minutes: d.minutes != null ? d.minutes : (steer.skipSet.has(d.date) ? 0 : scheduledMins)
      }));
      baseRemainingSim = F.soilWaterForward({ ...zoneBase, startDr: drOnAskDay }, remainingDemand);
      fullWeekDemand = remRaw;
    }
    if (baseRemainingSim.minLevelExact >= refill - 1e-9) {
      return null;
    }
    const ideal = baseRemainingSim.ideal;
    const levelOnAskDay = Math.max(0, Math.min(100, 100 * (1 - drOnAskDay / tawIn)));
    const remUse = baseRemainingSim.etcExact;
    const remSchedIrr = remainingDemand.reduce((s, d) => s + (finite(d.appliedIn) ? d.appliedIn : (d.minutes || 0) / 60 * rate), 0);
    const remRain = baseRemainingSim.countedRainExact;
    const wantForSundayIdeal = Math.max(0, remUse + (ideal - levelOnAskDay) / 100 * tawIn - remRain - remSchedIrr);
    const wantForRefill = Math.max(0, (refill - baseRemainingSim.minLevelExact) / 100 * tawIn);
    const wantIn = Math.max(wantForSundayIdeal, wantForRefill);
    if (!(wantIn > 0)) {
      return null;
    }
    const hardMax = W.zoneHardMax(z, {
      kind: meta.kind,
      runsADay: sched.runsADay,
      minutesARun: sched.minutesARun
    });
    const simWithExtra = extraMin => F.soilWaterForward(
      { ...zoneBase, startDr: drOnAskDay },
      remainingDemand,
      { extraMinutes: { [oneOffDay]: extraMin } }
    );
    const rawMin = roundClean(wantIn / rate * 60, 2);
    let minutes;
    let runs;
    let capped = false;
    let wanted = null;
    let finalSim;
    if (meta.kind === 'bags') {
      const perRun = hardMax.maxSet ? Math.min(sched.minutesARun, hardMax.maxMinutes) : sched.minutesARun;
      const inPerRun = perRun / 60 * rate;
      const rawRuns = inPerRun > 0 ? wantIn / inPerRun : 0;
      const fR = Math.max(1, Math.floor(rawRuns));
      const cR = Math.max(1, Math.ceil(rawRuns));
      const simF = simWithExtra(fR * perRun);
      const simC = cR === fR ? simF : simWithExtra(cR * perRun);
      const chosen = pickNearer(ideal, fR, cR, simF, simC);
      const uncappedRuns = chosen.picked;
      const uncappedMinutes = uncappedRuns * sched.minutesARun;
      const scheduledOnDay = steer.skipSet.has(oneOffDay) ? 0 : (sched.runsADay || 0);
      if (hardMax.maxSet && hardMax.maxRuns != null) {
        const allowedExtra = Math.max(0, hardMax.maxRuns - scheduledOnDay);
        const cappedRuns = uncappedRuns > allowedExtra;
        const cappedPerRun = sched.minutesARun > hardMax.maxMinutes;
        if (cappedRuns || cappedPerRun) {
          capped = true;
          wanted = uncappedMinutes;
          runs = cappedRuns ? allowedExtra : uncappedRuns;
        } else {
          runs = uncappedRuns;
        }
      } else {
        runs = uncappedRuns;
      }
      if (runs === 0) {
        return {
          day: oneOffDay,
          minutes: 0,
          runs: 0,
          raw: rawMin,
          capped: true,
          wanted,
          blockedBy: 'maxRuns',
          endsSunday: { level: baseRemainingSim.level, state: baseRemainingSim.state }
        };
      }
      minutes = runs * perRun;
      finalSim = capped ? simWithExtra(minutes) : chosen.sim;
    } else {
      const exactMins = wantIn / rate * 60;
      const fM = Math.max(1, Math.floor(exactMins));
      const cM = Math.max(1, Math.ceil(exactMins));
      const simF = simWithExtra(fM);
      const simC = cM === fM ? simF : simWithExtra(cM);
      const chosen = pickNearer(ideal, fM, cM, simF, simC);
      const uncappedMinutes = chosen.picked;
      runs = 1;
      if (hardMax.maxSet && uncappedMinutes > hardMax.maxMinutes) {
        capped = true;
        wanted = uncappedMinutes;
        minutes = hardMax.maxMinutes;
      } else {
        minutes = uncappedMinutes;
      }
      finalSim = capped ? simWithExtra(minutes) : chosen.sim;
    }
    const plannedList = (ctx && (ctx.plannedDays || ctx.mondayForecastDays))
      || (forecast && forecast.plannedDays)
      || null;
    const causeDays = fullWeekDemand.length === 7
      ? fullWeekDemand
      : [...((ctx && (ctx.actualDays || ctx.pastDays)) || []), ...fullWeekDemand];
    const remainingSrc = fullWeekDemand.filter(d => d.date > askDay);
    const cause = resolveOneOffCause(ctx, z, askDay, oneOffDay, weekStart, meta.covered, causeDays, remainingSrc, plannedList);
    return {
      day: oneOffDay,
      minutes,
      runs,
      raw: rawMin,
      capped,
      wanted,
      cause,
      endsSunday: { level: finalSim.level, state: finalSim.state }
    };
  }

  // ── every zone's week, for one approval (#702) ──
  /**
   * What a valve is known to have run, by farm day: { minutes, inches, runs, starts, each }, each run beside them with the time it began. A day with none between two known ones ran
   * nothing. A day before the first known one or after the last is left out: whether it ran is not known. Inches are null where
   * the water of a run is not known; a day whose runs disagree, or have no length, is left out.
   */
  function ranByDay({ runs, timeZone, farmDay }, zoneId, areaOf, from, to) {
    const byDay = new Map();
    for (const group of runs.filter(g => g.chosen.zoneId === zoneId)) {
      const day = farmDay(runTime(group, farmDay));
      if (day && day >= from && day <= to) {
        byDay.set(day, [...(byDay.get(day) || []), group]);
      }
    }
    const seen = [...byDay.keys()].sort(), last = seen.at(-1);
    const out = new Map();
    for (let day = seen[0]; last && day <= last; day = addDays(day, 1)) {
      const groups = byDay.get(day) || [];
      const sum = W.runSummary(groups);
      if (sum.disputed || sum.unknownMinutes) {
        continue;
      }
      const ran = groups.filter(group => group.chosen.status !== 'Skipped');
      const inches = inchesOfRuns(ran, areaOf);
      out.set(day, { minutes: round(sum.minutes, 1), inches: inches === null ? null : round(inches, 3), runs: groups.length, starts: startsOf(ran, timeZone, farmDay),
        each: ran.map(group => ({ ms: Date.parse(runTime(group, farmDay)), minutes: W.runSummary([group]).minutes, inches: inchesOfRuns([group], areaOf) })) });
    }
    return out;
  }
  /**
   * The forecast an approval was sized on, with the newest word on each day over it: a day nobody read since stays as it was counted.
   * What really falls today is not known until it has ended, so today keeps the rain it was counted with, or what it is now forecast where that is more.
   */
  function withNewest(planned, forecast) {
    const byDate = new Map((planned || []).map(d => [d.date, d]));
    const today = forecast?.rainToday;
    const counted = byDate.get(today?.date)?.rainIn || 0;
    for (const d of forecast?.days || []) {
      byDate.set(d.date, { ...byDate.get(d.date), ...d });
    }
    if (planned && today) {
      byDate.set(today.date, { ...byDate.get(today.date), date: today.date, rainIn: Math.max(counted, today.in) });
    }
    return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  }
  /** What a zone's root zone is worked out from, as sizeWeek takes it. startLevel is Monday's, once a week is approved. */
  function sizingOf(ctx, line, { walk, kept, planned }) {
    const { eng, book, date, opts, areaFor, runs, timeZone, farmDay } = ctx;
    const forecast = opts.forecast || {};
    const days = withNewest(planned, forecast);
    const seen = asOf(book, date, farmDay);
    return { eng, book: seen, date, opts, walk, checkin: squeezesOf(seen, line.gardenId, date), consensus: atMonday(line.consensus, date), lastWeek: line.lastWeek, runs, areaFor, timeZone, farmDay, leaks: ctx.leaks,
      forecast: { ...forecast, days }, forecastDays: days, ...(kept && finite(kept.startLevel) ? { startLevel: kept.startLevel } : {}) };
  }
  /** The meters and the hand on the bed that sets a valve, by day: what a balance takes its level from. */
  function levelsRead(sizing, z, lead, date) {
    const now = F.valveConsensus(sizing.eng, sizing.book, z, date, { checkin: sizing.checkin, link: (sizing.opts.links || {})[z.gardenId] });
    const bed = [lead, now.lead].map(x => x && now.beds.find(b => b.bedId === x.bedId)).find(Boolean);   // the bed that set Monday's week may be pulled since
    return (bed?.soil?.daily || []).filter(r => r.source !== 'account').map(r => ({ date: r.date, ms: r.readAt, meterId: r.source, pctUsable: r.level }));
  }
  /**
   * A zone's root zone, evening by evening from Monday to Sunday, on the minutes given: what ran where that is known, a level
   * where one was read, and the forecast after today. extra: the minutes of the one-offs approved, by day.
   */
  function zoneWeek(sizing, zone, { minutesADay, runsADay, skipDays = [], extra = {}, areaOf }) {
    const { date } = sizing;
    const monday = mondayOf(date);
    const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
    const { z, book } = resolveZoneRecord(sizing, zone.zoneId);
    if (!z) {
      return null;
    }
    const meta = resolveZoneKind(sizing, z, monday);
    const hydrology = resolveZoneHydrology(sizing, z, book, monday, meta);
    const { rate, tawIn, p, refill, kc, lead } = hydrology;
    if (!(rate > 0) || !(tawIn > 0) || !finite(minutesADay)) {
      return null;
    }
    const demand = resolveDemandDays(week, sizing.forecastDays, sizing.forecast, meta.covered, kc, litOf(sizing, meta));
    if (!demand) {
      return null;
    }
    const startDr = resolveStartDr(sizing, z, monday, hydrology, meta);
    const known = ranByDay(sizing, z.id, areaOf, monday, date);
    const inchesOf = minutes => minutes / 60 * rate;
    const raised = (r, inches) => ({ ...r, pctUsable: round(Math.min(100, r.pctUsable + inches / tawIn * 100), 1) });
    // a reading holds from its hour on, so what ran after it that day comes on top
    const read = levelsRead(sizing, z, lead, date).map(r => raised(r, (known.get(r.date)?.each || []).filter(run => run.ms > r.ms).reduce((sum, run) => sum + (run.inches ?? inchesOf(run.minutes)), 0)));
    const plannedOn = day => (skipDays.includes(day) ? 0 : minutesADay) + (extra[day] || 0);
    const owed = Math.min(extra[date] || 0, Math.max(0, plannedOn(date) - (known.get(date)?.minutes || 0)));   // today's extra run, until it is seen to have run
    const series = demand.map(d => {
      const got = known.get(d.date);
      const done = got && (d.date < date || got.runs >= runsADay) ? got : null;   // the rest of today's runs are still to come
      const toCome = !done ? plannedOn(d.date) : d.date < date ? 0 : owed;
      return { date: d.date, etcIn: d.etcIn, rainIn: d.rainIn, highF: d.highF, minutes: (done ? done.minutes : 0) + toCome,
        ...(done && done.inches !== null ? { appliedIn: done.inches + inchesOf(toCome) } : {}) };
    });
    const meters = read.filter(r => r.date > monday).map(r => (r.date === date ? raised(r, inchesOf(owed)) : r));   // it sets where its day ends, with today's extra run still to come
    const sim = F.soilWaterForward({ tawIn, p, refill, covered: meta.covered, kind: meta.kind, inPerHour: rate, startDr }, series, { meters });
    return { sim, series, read, meters, refill, kc, rate, tawIn, startLevel: sim.startLevel, bandSource: lead?.bandSource || 'table' };
  }
  /** A root zone as it stands on a day: as read that day, or as the evening before left it. short: the inches it is under its refill point.
   *  perMinute: the points a minute of its water adds. readAt: when today's reading was taken, or null. */
  function levelNow({ sim, read, refill, rate, tawIn, startLevel }, date) {
    const readToday = read.find(r => r.date === date);
    const before = sim.daily.findLast(d => d.date < date);
    const level = readToday ? readToday.pctUsable : before ? before.level : startLevel;
    return { level, state: F.rootZoneState(level, refill), short: round(Math.max(0, refill - level) / 100 * tawIn, 2),
      perMinute: round(rate / 60 / tawIn * 100, 4), readAt: finite(readToday?.ms) ? readToday.ms : null };
  }
  /** Which way a zone's water goes from last week to this one, by its minutes at its rate: under 0.05 in is no change, a fifth of what the crop uses in the week or more is a lot. */
  function changeOf(ran, before, plan, account) {
    if (!account || !before || !finite(plan.minutesADay)) {
      return null;
    }
    const lastMinutes = before.from === 'ran' ? ran.minutesARun * ran.runs : before.minutesADay * (7 - (before.daysOff || 0));
    const inches = round((plan.minutesADay * (7 - plan.skipDays.length) - lastMinutes) / 60 * account.rate, 2);
    const way = Math.abs(inches) < 0.05 ? 'same' : inches > 0 ? 'more' : 'less';
    return { way, inches, lot: way !== 'same' && Math.abs(inches) >= 0.2 * account.sim.etcIn };
  }
  const evening = (r, refill) => ({ date: r.date, etc: r.etcIn, rain: r.rainIn, irrigation: r.appliedIn, minutes: r.minutes, pctFull: r.level, state: r.state, dryLine: refill, drained: r.drainedIn });
  /** Last week's evenings: what ran and the level where one was read. The weather it had is not kept, so nothing is worked out between them. */
  const eveningsBefore = (monday, ran, read, refill) => Array.from({ length: 7 }, (_, i) => addDays(monday, i - 7)).map(date => {
    const done = ran.get(date);
    const seen = read.find(r => r.date === date);
    return { date, etc: null, rain: null, irrigation: done ? done.inches : null, minutes: done ? done.minutes : null, pctFull: seen ? seen.pctUsable : null,
      state: seen ? F.rootZoneState(seen.pctUsable, refill) : null, dryLine: refill, drained: null };
  });
  /** A valve's schedule before this week: as it ran, or the figures last approved where no run of it is known. */
  function scheduleBefore(ctx, line) {
    const ran = line.lastWeek;
    if (ran && finite(ran.minutesARun) && ran.runs > 0 && ran.days > 0) {
      const runsADay = Math.max(1, Math.round(ran.runs / ran.days));
      return { minutesADay: Math.round(ran.minutesARun * (ran.runs / ran.days)), minutesARun: Math.round(ran.minutesARun), runsADay, from: 'ran' };
    }
    const kept = ran ? null : A.approvedBefore(ctx.book, ctx.date, line.zoneId);
    const daysOff = kept?.skipDays?.length;
    return kept ? { minutesADay: kept.minutesADay, minutesARun: kept.minutesARun, runsADay: kept.runsADay, from: 'approved', ...(daysOff ? { daysOff } : {}) } : null;
  }
  /** Why the autopilot leaves a zone on the schedule it has, or ''. */
  function holdsFor(ctx, line, week) {
    if (week && week.mode === 'hand') {
      return 'This house is set by hand';
    }
    if (ctx.leaks.states[line.zoneId]?.held) {
      return 'A leak is suspected: it runs as before until the Monday after the repair';
    }
    if (!line.crops.length) {
      return 'Nothing is growing on it';
    }
    if (line.thisWeek.sizing && finite(line.thisWeek.sizing.minutesADay)) {
      return line.thisWeek.sizing.minutesADay > A.MAX_MINUTES ? 'It would need more minutes than a day has, so its flow or its area looks wrong' : '';
    }
    return hasWaterForecast(ctx.opts.forecast) ? 'Its flow or its last minutes are not known, so none can be worked out' : 'There is no forecast for the week yet';
  }
  /** Whether a zone's clock is in place: null with no clock named on it. Without the list of clocks it is taken to be. */
  function clockIn(ctx, line) {
    if (!line.controller || line.station == null) {
      return null;
    }
    const clocks = ctx.opts.clocks?.controllers;
    const same = name => String(name || '').trim().toLowerCase() === String(line.controller).trim().toLowerCase();
    return !Array.isArray(clocks) || clocks.some(c => same(c.name));
  }
  function whyOf({ hold, steer, account }) {
    const why = [];
    const say = (kind, text) => why.push({ kind, text });
    if (hold) {
      say('held', hold + '.');
    }
    if (steer) {
      const others = steer.sameValve.map(crop => F.MOVE_CROP_LABELS[crop].plural);
      say('steer', steer.how + (others.length ? ` The ${others.join(' and ')} on this valve get the same.` : ''));
    }
    if (account) {
      say('soil', `The soil starts the week at ${Math.round(account.startLevel)}% of usable water, ${account.read.length ? 'as read' : 'worked out'}.`);
      say('need', `The crop uses ${account.sim.etcIn.toFixed(2)} in from Monday to Sunday.`);
      if (account.sim.countedRainIn > 0) {
        say('rain', `${account.sim.countedRainIn.toFixed(2)} in of rain is counted.`);
      }
    }
    return why;
  }
  /** One zone's row: last week as it ran, this week, why, and where the root zone ends Sunday; and why it is left as it is, where it is. */
  function weekRow(ctx, line, { week, walk, approval, extra }) {
    const { eng, date, areaFor } = ctx;
    const monday = mondayOf(date);
    const areaOf = areaFor(line.gardenId);
    const kept = approval?.zones[line.zoneId] || null;
    const before = scheduleBefore(ctx, line);
    const { sizing: sized } = line.thisWeek;
    const hold = kept ? '' : holdsFor(ctx, line, week);
    const inPlace = clockIn(ctx, line);
    const wanted = kept ? kept.wanted : !hold && sized.capped ? sized.wanted : null;
    const plan = { minutesADay: null, minutesARun: null, runsADay: null, skipDays: [], ...(kept || (hold ? before : sized)) };
    const same = before && plan.minutesADay === before.minutesADay && plan.runsADay === before.runsADay;
    plan.state = kept ? kept.state
      : inPlace === null ? 'no valve'
        : !inPlace ? 'draft'
          : hold ? 'held'
            : sized.steerWeek ? 'steer'
              : same ? 'same' : 'change';
    const ranBefore = ranByDay(ctx, line.zoneId, areaOf, addDays(monday, -7), addDays(monday, -1));
    const starts = [...ranBefore.values()].map(d => d.starts).filter(list => list.length === plan.runsADay).at(-1) || [];
    const account = zoneWeek(sizingOf(ctx, line, { walk, kept, planned: approval?.days }), line, { ...plan, extra, areaOf });
    const steer = plan.state === 'steer' && week?.move.kind === 'move' && week.move.first.lands?.zoneId === line.zoneId ? week.move.first : null;
    const evenings = account ? account.sim.daily : [];
    const row = {
      zoneId: line.zoneId, name: line.name, gardenId: line.gardenId, clock: line.controller || null, station: line.station ?? null,
      gardens: [...new Set(line.beds.map(id => eng.bedOf(id)?.gardenId).filter(Boolean).concat(line.gardenId))], crops: line.crops,
      lastWeek: before,
      thisWeek: { minutesADay: plan.minutesADay, minutesARun: plan.minutesARun, runsADay: plan.runsADay, starts, skipDays: plan.skipDays, state: plan.state },
      change: changeOf(line.lastWeek, before, plan, account),
      atMax: finite(wanted) ? { wanted } : null,
      refill: account ? account.refill : null,
      soil: account ? { tawIn: account.tawIn, kc: account.kc || 1, perMinute: account.rate / 60 / account.tawIn * 100 } : null,   // what js/lastwatering.js works a run's rise and a day's use out from
      now: account ? levelNow(account, date) : null,
      ends: account ? { level: account.sim.level, state: account.sim.state } : null,
      why: whyOf({ hold, steer, account }),
      estimated: !account || account.bandSource !== 'meter',
      measured: Boolean(account && account.read.some(r => r.meterId === 'meter')),
      ...(steer ? { alsoReaches: [...steer.sameValve] } : {}),
      sharesFeedWith: line.feed.sharedWith,
      startLevel: account ? account.startLevel : null,
      inches: account ? { drew: account.sim.etcIn, rain: account.sim.countedRainIn, toGoOn: account.sim.appliedIn, lowestPct: account.sim.minLevel } : null,
      days: account ? [...eveningsBefore(monday, ranBefore, account.read, account.refill), ...evenings.map(d => evening(d, account.refill))] : []
    };
    return { row, hold };
  }
  /** A garden's valves outside the houses the model steers: a house's lines, with no walk and no move. */
  function fieldLines(ctx, gardenId) {
    const { eng, book, date, opts, areaFor, farmDay } = ctx;
    const seen = asOf(book, date, farmDay);
    const zones = F.units(eng, gardenId, date, opts.links || {}).zones.filter(z => !z.proposed);
    const consensuses = consensusesOf(ctx, seen, zones, date, gardenId);
    return zones.map(z => valveLine(ctx, z, { day: date, seen, areaOf: areaFor(gardenId), consensus: consensuses[z.id] || null }));
  }
  /** Everything a week's rows and its one-offs are worked out from, once for the farm. */
  function farmLines(eng, date, opts) {
    const farm = farmWeek(eng, date, opts);
    const ctx = contextOf(eng, date, opts);
    ctx.leaks = F.leakReport(eng, date);
    const gardens = eng.plan.gardens.filter(g => g && g.active !== false);
    const lines = gardens.flatMap(g => farm.valves[g.id] || fieldLines(ctx, g.id));
    shareFeed(lines);
    const walks = Object.fromEntries(F.houseIds(eng).map(id => [id, houseBook(eng, ctx.book, id, date, opts.links || {}, ctx.farmDay).walk]));
    const approval = A.approvalOf(ctx.book, date);
    const yes = A.oneOffsOf(ctx.book, date).filter(a => a.fate === 'approved');
    const extraOf = id => Object.fromEntries(yes.filter(a => a.zoneId === id).map(a => [a.on, a.minutes]));
    return { farm, ctx, gardens, lines, walks, approval, extraOf };
  }
  /**
   * Every zone's week, for one approval: last week as it ran and this week, in minutes a day. opts are weekOpts', with
   * opts.clocks (the irrigation service's list of clocks) where it is known: a zone whose clock is not on it is a draft.
   * An approved week keeps its figures and never grows by itself; opts.anew works it out again, to be approved in its place.
   *   approval  what advicelog.approveWeek keeps when it is approved: the zones with minutes, the forecast they rest on, and each
   *             house's reading and move. zoneIds are those zones: a held zone keeps its schedule and is not one of them.
   */
  function weekWater(eng, date, opts = {}) {
    const { farm, ctx, gardens, lines, walks, approval, extraOf } = farmLines(eng, date, opts);
    const standing = opts.anew ? null : approval;
    const worked = lines.map(line => weekRow(ctx, line, { week: farm.weeks[line.gardenId], walk: walks[line.gardenId], approval: standing, extra: extraOf(line.zoneId) }));
    const rows = worked.map(x => x.row);
    const monday = mondayOf(date);
    const zones = Object.fromEntries(worked.filter(x => !x.hold).map(x => x.row)
      .map(r => [r.zoneId, { ...r.thisWeek, startLevel: r.startLevel, ...(r.atMax ? { wanted: r.atMax.wanted } : {}) }]));
    // a zone approved later in the week leaves the days that have ended as they were counted: they say what rain the other zones are short of
    const counted = day => day < date && standing?.days?.find(d => d.date === day);
    const days = withNewest(approval?.days, opts.forecast).filter(d => d.date >= monday && d.date <= addDays(monday, 6)).map(d => counted(d.date) || d);
    const houses = Object.fromEntries(Object.entries(farm.weeks).filter(([, week]) => week.mode !== 'guard').map(([id, week]) => [id, {
      read: week.read ? { walk: K.keyOf(id, week.date), plants: week.read.plants.length, score: week.read.score, balance: week.read.balance, paceScore: week.read.paceScore, pace: week.read.pace } : null,
      plan: { mode: week.mode, move: week.move, state: week.state }
    }]));
    return {
      week: A.weekOf(date), monday, rows,
      byHand: gardens.filter(g => eng.plan.beds.some(b => b.gardenId === g.id) && !rows.some(r => r.gardens.includes(g.id))).map(g => ({ gardenId: g.id, name: g.name })),
      approved: approval ? { at: approval.at, by: approval.by, zoneIds: Object.keys(approval.zones) } : null,
      zoneIds: Object.keys(zones),
      approval: { zones, days, houses }
    };
  }

  // ── what needs a yes between Mondays (#702) ──
  /** One zone's one-off, where it would go under its refill point before Monday on the schedule it has. A schedule nobody approved or saw run is not known, and asks nothing. */
  function oneOffFor(ctx, line, { row, walk, approval, extra, answers }) {
    const { date } = ctx;
    const kept = approval?.zones[line.zoneId];
    const schedule = kept || row.lastWeek;
    const on = addDays(date, 1);
    if (!line.crops.length || extra[on] || ctx.leaks.states[line.zoneId]?.held) {
      return null;
    }
    const areaOf = ctx.areaFor(line.gardenId);
    const sizing = sizingOf(ctx, line, { walk, kept, planned: approval?.days });
    const account = zoneWeek(sizing, line, { ...schedule, extra, areaOf });
    if (!account) {
      return null;
    }
    const planned = (approval?.days || []).map(d => ({ ...d, ...(finite(d.et0In) ? { etcIn: d.et0In * (account.kc || 1) } : {}) }));
    const ask = sizeOneOff({ ...sizing, schedule, skipDays: schedule.skipDays, startLevel: account.startLevel, days: account.series, plannedDays: planned, meters: account.meters }, line.zoneId, date);
    if (!ask || ask.minutes > A.MAX_MINUTES) {   // more than a day has: the zone's own row says its flow looks wrong
      return null;
    }
    const reason = ask.cause ? ask.cause.slice(0, -(ask.day.length + 1)) : 'dry-zone:' + line.zoneId;
    if (answers.some(a => a.zoneId === line.zoneId && a.reason === reason && a.fate === 'declined')) {
      return null;
    }
    const withRun = zoneWeek(sizing, line, { ...schedule, extra: { ...extra, [ask.day]: ask.minutes }, areaOf });
    return { reason, on: ask.day, zone: { zoneId: line.zoneId, name: line.name, gardenId: line.gardenId, minutes: ask.minutes, runs: ask.runs, atMax: ask.capped ? { wanted: ask.wanted } : null,
      left: { level: account.sim.level, state: account.sim.state }, ends: ask.endsSunday, days: withRun.sim.daily.map(d => evening(d, account.refill)), answer: null, ...(ask.blockedBy ? { blockedBy: ask.blockedBy } : {}) } };
  }
  /**
   * Rain that was counted when the week was approved and did not fall: { short, fellBy, came }. short is in inches. fellBy is what says so:
   * 'gauge', 'estimate' (the radar's), 'forecast' (nobody measured the day, and the last forecast that had it had dropped the rain), or null
   * where nothing newer than the approval does. came: a figure put right since says it did fall, on a run that was approved without it.
   * stands: the approval that counted the rain is the one planned is from. Taken back since, how much was counted is not known, and nothing is said.
   */
  function rainShort(reason, planned, forecast, stands) {
    const day = reason.startsWith('missed-rain:') ? reason.slice('missed-rain:'.length) : null;
    const on = list => (list || []).find(d => d.date === day);
    const got = on(forecast?.days);
    if (!day || !stands || !finite(got?.rainIn)) {
      return { short: null, fellBy: null, came: false };
    }
    const counted = on(planned)?.rainIn || 0;
    const short = counted - got.rainIn;
    const isShort = short > MISSED_RAIN_MIN_IN;
    return { short: isShort ? round(short, 2) : null, fellBy: got.rainFrom || 'forecast', came: !isShort && counted > MISSED_RAIN_MIN_IN && Boolean(got.rainFrom) };
  }
  const CLEAR_FINISH = ['move', 'sample', 'soil', 'roots', 'set', 'drain'];   // jobs of a walk that end when they are done; the crops' weekly work and finds the next walk asks after are not among them
  /** Last week's asks nobody ticked, and those of the week before it, which have moved to To do. */
  function unfinished({ book, date }) {
    const monday = mondayOf(date);
    const answered = A.asksAnswered(book);
    const asks = K.tasks(book).filter(task => !task.done && !answered.has(task.id) && task.from && CLEAR_FINISH.includes(task.from.key.split(':')[0])).map(task => {
      const asked = task.from.walk.slice(task.from.walk.lastIndexOf('|') + 1);
      return { id: task.id, key: task.from.key, text: task.text, note: task.note || '', gardenId: task.gardenId || task.from.walk.slice(0, task.from.walk.lastIndexOf('|')), asked, age: E.dayDiff(E.s2d(date), E.s2d(asked)) };
    });
    const within = (from, to) => asks.filter(a => a.asked >= from && a.asked < to).sort((a, b) => a.asked.localeCompare(b.asked) || a.id.localeCompare(b.id));
    return { carried: within(addDays(monday, -7), monday), toTodo: within(addDays(monday, -14), addDays(monday, -7)) };
  }
  /**
   * What waits for a yes between Mondays, one item for one cause, each zone its own press: { cause, reason, kind, on, short,
   * fellBy, came, push, zones }. kind is rainMissed or crossing (a zone going under its refill point); a zone's days are its week with the run in it.
   * A yes stays on its row until its day has passed; one left alone does not come back in the week for the same reason. Beside
   * them last week's asks not done yet (carried), and the older ones that have moved to To do (toTodo).
   */
  function needsYou(eng, date, opts = {}) {
    const { farm, ctx, lines, walks, approval, extraOf } = farmLines(eng, date, opts);
    const answers = A.oneOffsOf(ctx.book, date);
    const items = new Map();
    // an approval newer than a yes counted the rain that yes was for only where it was added to the one before it, for one more zone
    const stands = yes => Boolean(approval) && (!yes || !(Date.parse(approval.at) > Date.parse(yes.at)) || Boolean(approval.was?.approval));
    const put = ({ reason, on, zone }) => {
      const cause = reason + ':' + on;
      if (!items.has(cause)) {
        items.set(cause, { cause, reason, kind: reason.startsWith('missed-rain:') ? 'rainMissed' : 'crossing', on, push: true, zones: [] });
      }
      const item = items.get(cause);
      // a zone still waiting asks by the approval that stands, so it speaks for those approved beside it
      if (!item.zones.length || !zone.answer) {
        Object.assign(item, rainShort(reason, approval?.days, opts.forecast, stands(zone.answer)));
      }
      item.zones.push(zone);
    };
    for (const line of lines) {
      const extra = extraOf(line.zoneId);
      const row = { lastWeek: scheduleBefore(ctx, line) };
      const given = answers.filter(a => a.zoneId === line.zoneId && a.fate === 'approved' && a.on >= date);
      for (const a of given) {
        put({ reason: a.reason, on: a.on, zone: { zoneId: line.zoneId, name: line.name, gardenId: line.gardenId, minutes: a.minutes, answer: { fate: a.fate, at: a.at } } });
      }
      const ask = oneOffFor(ctx, line, { row, walk: walks[line.gardenId], approval, extra, answers });
      if (ask) {
        put(ask);
      }
    }
    return { week: A.weekOf(date), items: [...items.values()], ...unfinished(ctx) };
  }

  // ── shared opts for every screen (#1012) ──
  const HOUR_MS = 3600000;
  const FORECAST_MAX_ISSUED_MS = 12 * HOUR_MS;
  const FORECAST_MAX_RECEIVED_MS = 6 * HOUR_MS;
  const HOUSE_SILENT_MIN = 180;
  const liveWeekCache = new Map();
  function parseStampMs(raw) {
    if (finite(raw)) {
      return raw;
    }
    if (typeof raw === 'string' && raw.trim()) {
      const ms = Date.parse(raw.trim());
      return finite(ms) ? ms : NaN;
    }
    return NaN;
  }
  function weatherHoursOf(weather) {
    if (!isRow(weather) || !Array.isArray(weather.hours)) {
      return [];
    }
    const num = v => (v == null || v === '' || !finite(+v) ? null : +v);
    if (Array.isArray(weather.cols)) {
      const ix = {};
      weather.cols.forEach((c, i) => {
        ix[c] = i;
      });
      const col = (r, k) => (ix[k] == null || !Array.isArray(r) ? null : r[ix[k]]);
      return weather.hours
        .map(r => ({
          ms: parseStampMs(col(r, 't')),
          tempF: num(col(r, 'tempF')),
          dewF: num(col(r, 'dewF')),
          skyPct: num(col(r, 'skyPct')),
          popPct: num(col(r, 'popPct')),
          rainIn: num(col(r, 'rainIn')) ?? num(col(r, 'precipIn'))
        }))
        .filter(r => finite(r.ms))
        .sort((a, b) => a.ms - b.ms);
    }
    return weather.hours
      .filter(isRow)
      .map(r => ({
        ms: finite(r.ms) ? r.ms : parseStampMs(r.t),
        tempF: num(r.tempF),
        dewF: num(r.dewF),
        skyPct: num(r.skyPct),
        popPct: num(r.popPct),
        rainIn: num(r.rainIn) ?? num(r.precipIn)
      }))
      .filter(r => finite(r.ms))
      .sort((a, b) => a.ms - b.ms);
  }
  function classifySun(sun) {
    if (!finite(sun)) {
      return null;
    }
    return sun < 1 / 3 ? 'dull' : sun >= 2 / 3 ? 'bright' : 'mixed';
  }
  /**
   * Build the week's forecast for farmWeek from Climate's weather snapshot, keeping the week's earlier days
   * (Monday through Sunday) so Drier beds never skips a second bright day when re-read mid-week (#1012, PR #1190).
   * highs: the hottest hour known of each of those days, today's from the hours still to come where its earlier ones are gone.
   * Returns null when weather is missing, stale (> 12 h issued or > 6 h received), or has no upcoming days.
   */
  function weekForecast(weather, day, opts = {}) {
    A.weekOf(day);
    if (!isRow(weather) || weather.stale === true) {
      return null;
    }
    const nowMs = finite(opts.now) ? opts.now : Date.now();
    const hasIssued = weather.issued !== undefined || weather.madeAt !== undefined;
    const hasReceived = weather.received !== undefined || weather.receivedAt !== undefined;
    const issued = hasIssued ? parseStampMs(weather.issued !== undefined ? weather.issued : weather.madeAt) : NaN;
    const received = hasReceived ? parseStampMs(weather.received !== undefined ? weather.received : weather.receivedAt) : NaN;
    if (hasIssued && (!finite(issued) || issued > nowMs + 5 * 60000 || nowMs - issued > FORECAST_MAX_ISSUED_MS)) {
      return null;
    }
    if (hasReceived && (!finite(received) || received > nowMs + 5 * 60000 || nowMs - received > FORECAST_MAX_RECEIVED_MS)) {
      return null;
    }
    if (finite(issued) && finite(received) && issued > received) {
      return null;
    }
    const hasPrebuiltDays = Array.isArray(weather.days) && weather.days.length > 0;
    if (!hasPrebuiltDays && !hasIssued && !hasReceived) {
      return null;
    }
    const timeZone = opts.timeZone || Q.farmTimeZone();
    const lat = finite(opts.latitude) ? opts.latitude : DEFAULT_LAT;
    const farmDay = ms => {
      try {
        return Q.farmDayOf(ms, timeZone);
      } catch {
        return null;
      }
    };
    const hourFmt = new Intl.DateTimeFormat('en-GB', { hourCycle: 'h23', hour: '2-digit', timeZone });
    const farmHour = ms => Number(hourFmt.format(new Date(ms)));
    const weekStart = mondayOf(day);
    const weekEnd = addDays(day, 6);
    const weekDays = [];
    for (let d = weekStart; d <= weekEnd; d = addDays(d, 1)) {
      weekDays.push(d);
    }
    const dayMap = new Map();
    if (hasPrebuiltDays) {
      for (const rawDay of weather.days) {
        if (!isRow(rawDay) || !L.validDate(rawDay.date) || rawDay.date < weekStart || rawDay.date > weekEnd) {
          continue;
        }
        const sun = sunFromDay(rawDay);
        const light = LIGHT_WORDS.includes(rawDay.light) ? rawDay.light : classifySun(sun);
        const highF = [rawDay.highF, rawDay.tmaxF, rawDay.omax].find(finite);
        const lowF = [rawDay.lowF, rawDay.tminF].find(finite);
        const entry = { date: rawDay.date };
        if (sun !== null) {
          entry.sun = round(sun, 2);
        }
        if (light) {
          entry.light = light;
        }
        if (highF !== undefined) {
          entry.highF = round(highF, 1);
          entry.tmaxF = round(highF, 1);
        }
        if (lowF !== undefined) {
          entry.lowF = round(lowF, 1);
          entry.tminF = round(lowF, 1);
        }
        if (finite(rawDay.dewF)) {
          entry.dewF = round(rawDay.dewF, 1);
        }
        if (typeof rawDay.dewRisk === 'boolean') {
          entry.dewRisk = rawDay.dewRisk;
        }
        if (finite(rawDay.et0In) && rawDay.et0In >= 0) {
          entry.et0In = rawDay.et0In;
        }
        if (finite(rawDay.et0Mm) && rawDay.et0Mm >= 0) {
          entry.et0Mm = rawDay.et0Mm;
        }
        if (finite(rawDay.etcIn) && rawDay.etcIn >= 0) {
          entry.etcIn = rawDay.etcIn;
        }
        if (finite(rawDay.rainIn) && rawDay.rainIn >= 0) {
          entry.rainIn = rawDay.rainIn;
        }
        dayMap.set(rawDay.date, entry);
      }
    }
    const rows = weatherHoursOf(weather);
    const byDay = new Map();
    // the hourly table begins at the hour it was read: the rain forecast for the hours before it is kept by the service, as { date, in, hours }
    const passed = (Array.isArray(weather.passed) ? weather.passed : []).filter(d => isRow(d) && L.validDate(d.date) && finite(d.in) && d.in >= 0 && finite(d.hours));
    /** The rain forecast for all of a day's hours, and how many of them it is known for. */
    const rainOn = date => {
      const gone = passed.find(d => d.date === date) || { in: 0, hours: 0 };
      const rains = (byDay.get(date) || []).map(r => r.rainIn).filter(v => finite(v) && v >= 0);
      return { date, in: round(rains.reduce((sum, x) => sum + x, gone.in), 3), hours: gone.hours + rains.length };
    };
    if (rows.length) {
      const seenMs = new Set();
      for (const r of rows) {
        if (r.ms % HOUR_MS !== 0 || seenMs.has(r.ms)) {
          continue;
        }
        seenMs.add(r.ms);
        const d = farmDay(r.ms);
        if (!d || d < weekStart || d > weekEnd) {
          continue;
        }
        if (!byDay.has(d)) {
          byDay.set(d, []);
        }
        byDay.get(d).push(r);
      }
      for (const d of weekDays) {
        if (dayMap.has(d)) {
          continue;
        }
        const list = (byDay.get(d) || []).sort((a, b) => a.ms - b.ms);
        if (!list.length) {
          continue;
        }
        const validTemps = list.every(r => finite(r.tempF) && r.tempF >= -80 && r.tempF <= 140);
        if (!validTemps) {
          continue;
        }
        const complete = list.length >= 23
          && farmDay(list[0].ms - HOUR_MS) === addDays(d, -1)
          && farmDay(list.at(-1).ms + HOUR_MS) === addDays(d, 1)
          && list.every((r, i) => i === 0 || r.ms - list[i - 1].ms === HOUR_MS);
        const mj = weather.light && finite(weather.light[d]) && weather.light[d] >= 0 ? weather.light[d] : null;
        const noon = list.filter(r => {
          const h = farmHour(r.ms);
          return h >= 10 && h < 16;
        });
        const sky = noon.length >= 6 && noon.every(r => finite(r.skyPct) && r.skyPct >= 0 && r.skyPct <= 100)
          ? noon.reduce((sum, r) => sum + r.skyPct, 0) / noon.length
          : null;
        const sun = mj !== null ? C.sunniness(mj * 2.06, lat, d) : (sky !== null ? round(1 - sky / 100, 2) : null);
        if (!complete && !(d <= day && sun !== null)) {
          continue;
        }
        const light = classifySun(sun);
        const entry = { date: d };
        if (complete) {
          const temps = list.map(r => r.tempF);
          const highF = round(Math.max(...temps), 1);
          const lowRow = list.reduce((a, b) => (a.tempF <= b.tempF ? a : b));
          entry.highF = highF;
          entry.tmaxF = highF;
          entry.lowF = round(lowRow.tempF, 1);
          entry.tminF = entry.lowF;
          if (finite(lowRow.dewF)) {
            entry.dewF = round(lowRow.dewF, 1);
          }
          const rains = list.map(r => r.rainIn).filter(v => finite(v) && v >= 0);
          if (rains.length) {
            entry.rainIn = round(rains.reduce((sum, x) => sum + x, 0), 3);
          }
        }
        if (sun !== null) {
          entry.sun = round(sun, 2);
        }
        if (light) {
          entry.light = light;
        }
        dayMap.set(d, entry);
      }
    }
    for (const prev of Array.isArray(opts.earlierDays) ? opts.earlierDays : []) {
      if (!isRow(prev) || !L.validDate(prev.date) || prev.date < weekStart || prev.date >= day || dayMap.has(prev.date)) {
        continue;
      }
      dayMap.set(prev.date, { ...prev });
    }
    // a day nobody has measured has the rain its own hours were last forecast, where all of them are known
    for (const d of weekDays) {
      const own = rainOn(d);
      if (d < day && own.hours >= 23 && !dayMap.get(d)?.rainFrom) {
        dayMap.set(d, { ...dayMap.get(d), date: d, rainIn: own.in });
      }
    }
    // the rain that fell takes the place of the rain forecast, for the days that have ended
    for (const got of Array.isArray(weather.fell) ? weather.fell : []) {
      if (!isRow(got) || !L.validDate(got.date) || got.date < weekStart || got.date >= day || !finite(got.in) || got.in < 0) {
        continue;
      }
      dayMap.set(got.date, { ...dayMap.get(got.date), date: got.date, rainIn: round(got.in, 3), rainFrom: got.from === 'gauge' ? 'gauge' : 'estimate' });
    }
    const rainToday = rainOn(day);
    // the hottest hour known of each day: the day the table is read on has no full day's figures, and its afternoon may still be ahead
    const hottest = weekDays
      .map(d => ({ date: d, highF: dayMap.get(d)?.highF ?? Math.max(...(byDay.get(d) || []).map(r => r.tempF).filter(t => finite(t) && t >= -80 && t <= 140)) }))
      .filter(d => finite(d.highF));
    const days = [...dayMap.values()].sort((a, b) => a.date.localeCompare(b.date));
    const coming = days.filter(d => d.date >= day);
    if (!coming.length) {
      return null;
    }
    const suns = coming
      .map(d => (finite(d.sun) ? d.sun : (d.light === 'bright' ? 0.85 : d.light === 'dull' ? 0.15 : d.light === 'mixed' ? 0.5 : null)))
      .filter(finite);
    const sun = suns.length ? round(suns.reduce((sum, x) => sum + x, 0) / suns.length, 2) : null;
    const light = classifySun(sun);
    const highs = coming.map(d => [d.highF, d.tmaxF].find(finite)).filter(finite);
    const highF = highs.length ? round(Math.max(...highs), 1) : null;
    const dewDays = coming.filter(d => typeof d.dewRisk === 'boolean' || (finite(d.lowF) && finite(d.dewF)));
    const dewRisk = dewDays.length
      ? dewDays.some(d => d.dewRisk === true || (finite(d.lowF) && finite(d.dewF) && d.lowF - d.dewF <= 3))
      : undefined;
    const hasWater = coming.some(d => finite(d.et0In) || finite(d.et0Mm) || (finite(d.tmaxF) && finite(d.tminF)));
    if (sun === null && highF === null && !hasWater) {
      return null;
    }
    return {
      ...(sun !== null ? { sun } : {}),
      ...(light ? { light } : {}),
      ...(highF !== null ? { highF } : {}),
      ...(dewRisk !== undefined ? { dewRisk } : {}),
      ...(rainToday.hours ? { rainToday } : {}),
      ...(hottest.length ? { highs: hottest } : {}),
      days
    };
  }
  /**
   * The one place every screen builds `opts` for farmWeek(eng, day, opts) (#1012), so two screens never give two answers.
   * Reads house highs from Climate's walkDays (marking silent houses so they never count as cool) and the week's forecast
   * from Climate's weather (keeping the week's earlier days).
   */
  function weekOpts(eng, day, sources = {}) {
    A.weekOf(day);
    const nowMs = finite(sources.now) ? sources.now : Date.now();
    const climate = sources.climate !== undefined
      ? sources.climate
      : (root.LRFClimateView && typeof root.LRFClimateView.walkDays === 'function' ? root.LRFClimateView.walkDays() : null);
    const H = root.LRFHouses;
    const shortName = house => {
      if (!house || !house.name) {
        return '';
      }
      const raw = H && typeof H.short === 'function' ? H.short(house) : String(house.name).replace(/^Production\s+/i, '');
      return String(raw || '').trim().toLowerCase();
    };
    const houseAir = {};
    if (isRow(climate) && isRow(climate.houses) && eng && eng.plan && Array.isArray(eng.plan.gardens)) {
      const gardens = eng.plan.gardens.filter(g => g && g.active !== false);
      const houses = Object.values(climate.houses).filter(isRow);
      for (const house of houses) {
        const hName = shortName(house);
        const same = g => hName && hName === shortName(g);
        const match = gardens.find(g => g.id === house.id)
          || (hName && gardens.filter(same).length === 1 && houses.filter(same).length === 1 && gardens.find(same));
        if (!match) {
          continue;
        }
        const hasNow = Object.prototype.hasOwnProperty.call(house, 'now');
        const silent = Boolean(house.silent) || (hasNow && (
          house.now === null
          || (H && typeof H.isSilent === 'function'
            ? H.isSilent(house, nowMs)
            : !finite(Date.parse(house.now && house.now.at)) || (nowMs - Date.parse(house.now.at)) / 60000 > HOUSE_SILENT_MIN)
        ));
        const days = climate.days && climate.days[house.id];
        houseAir[match.id] = {
          ...(days !== undefined ? { days } : {}),
          ...(silent ? { silent: true } : {})
        };
      }
    }
    const useLiveWeather = sources.weather === undefined;
    const rawWeather = !useLiveWeather
      ? sources.weather
      : (climate ? (climate.weather || (root.LRFClimateKit && root.LRFClimateKit.W) || null) : null);
    const signInKey = useLiveWeather && climate && root.LRFService && typeof root.LRFService.signIn === 'function'
      ? String(root.LRFService.signIn() || '')
      : '';
    const cacheKey = signInKey ? `${signInKey}|${A.weekOf(day)}` : '';
    const earlierDays = Array.isArray(sources.earlierDays)
      ? sources.earlierDays
      : (cacheKey ? liveWeekCache.get(cacheKey) : undefined);
    const timeZone = eng && eng.plan ? Q.farmTimeZone(eng.plan) : Q.farmTimeZone();
    const forecast = rawWeather
      ? weekForecast(rawWeather, day, { now: nowMs, timeZone, earlierDays, latitude: sources.latitude })
      : null;
    if (cacheKey && forecast && Array.isArray(forecast.days)) {
      const merged = new Map();
      for (const prev of liveWeekCache.get(cacheKey) || []) {
        if (isRow(prev) && L.validDate(prev.date)) {
          merged.set(prev.date, { ...prev });
        }
      }
      for (const cur of forecast.days) {
        if (isRow(cur) && L.validDate(cur.date)) {
          merged.set(cur.date, { ...cur });
        }
      }
      liveWeekCache.set(cacheKey, [...merged.values()].sort((a, b) => a.date.localeCompare(b.date)));
      if (liveWeekCache.size > 4) {
        const oldest = liveWeekCache.keys().next().value;
        liveWeekCache.delete(oldest);
      }
    }
    const out = {};
    if (Object.keys(houseAir).length) {
      out.houseAir = houseAir;
    }
    if (forecast) {
      out.forecast = forecast;
    }
    if (sources.links) {
      out.links = sources.links;
    }
    if (sources.tissueRanges) {
      out.tissueRanges = sources.tissueRanges;
    }
    if (sources.ranges) {
      out.ranges = sources.ranges;
    }
    return out;
  }

  const api = { climateOutlook, farmWeek, walkAsks, weekWater, needsYou, weekOpts, weekForecast, sizeWeek, sizeOneOff, NO_PLACE };
  if (node) module.exports = api;
  root.LRFFarmWeek = api;
})(typeof self !== 'undefined' ? self : globalThis);

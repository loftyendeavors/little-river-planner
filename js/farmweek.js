/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* A house's week, gathered once from the plan (#493). Rules only: it reads; nothing is kept, fetched or drawn here.
 *
 * farmcore.weekPlan says what a house should do next week from what it is handed. farmWeek is the one place that hands it over,
 * so every screen that speaks of a house says the same thing. Each reading comes through the rule the planner already has for it
 * (js/walklog.js, js/advicelog.js, js/waterfeed.js, js/equipment.js), and what the plan does not hold is named in `notKnown`,
 * never filled in.
 *
 * A week runs Monday to Sunday and is worked out on the day of its walk, so Saturday's answer is Monday's: the crops' ages, the
 * figures he approved and the dates given to Houses do not slide. A walk is one on which plants were read (farmcore.plantsRead, the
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
  const K = node ? require('./walklog.js') : root.LRFWalkLog;
  const D = node ? require('./dosatrons.js') : root.LRFDosatrons;
  const L = node ? require('./labtests.js') : root.LRFLabTests;
  if (!E || !W || !Q || !A || !F || !K || !D || !L) throw Error('farmweek needs js/engine.js, waterfeed.js, dosatrons.js, labtests.js, equipment.js, advicelog.js, farmcore.js and walklog.js loaded first.');

  const finite = Number.isFinite;
  const round = (n, places) => Number(n.toFixed(places));
  const addDays = (day, n) => E.d2s(E.addDays(E.s2d(day), n));
  const mondayOf = day => addDays(day, -((E.s2d(day).getDay() + 6) % 7));
  const median = list => {
    const s = [...list].sort((a, b) => a - b);
    const m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  };
  /** What weekPlan can read and the plan has no place for yet: leaves counted, a leaf test, a valve's full bright-day run, the plain water's EC. */
  const NO_PLACE = ['leaf-count', 'leaf-test', 'full-run', 'water-ec'];
  const SAME_WEEK = 7;   // days a probe's reading or a figure read back from Houses speaks for now, as a lab test does (farmcore.rootZoneEC)
  const SWING = 1.5;   // a probe's factor that changed by more than half between lab tests is not used

  // ── the walks ──
  const isRow = x => !!x && typeof x === 'object' && !Array.isArray(x);
  /** A walk as it can be read: the rows that are no reading passed over, so that one stops no house and covers no good reading; and whether plants were read on it. */
  function readable(eng, walk, links) {
    const rowsOf = part => Object.fromEntries(Object.entries(walk[part] || {}).filter(([, row]) => isRow(row)));
    const plants = rowsOf('plants');
    const read = F.plantsRead(Object.values(plants), F.units(eng, walk.gardenId, walk.date, links).climate.occupants);
    return { ...walk, plants, soil: rowsOf('soil'), turgor: rowsOf('turgor'), problems: rowsOf('problems'), jobs: rowsOf('jobs'), read };
  }
  /** The walks of one week read as one: the later reading of a plant, a zone, a problem or a job stands. Its day is the last one plants were read on; each squeeze keeps its own. */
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
    return { gardenId, date, read: read.length > 0, plants: part('plants'), soil, turgor, problems: part('problems'), jobs: part('jobs') };
  }
  /** A walk in weekPlan's shape, each plant and problem with its variety: the plan's own where the reading does not say. */
  function checkin(eng, walk) {
    const named = row => {
      const planting = row.varietyId || !row.plantingId ? null : eng.planting(row.plantingId);
      return planting && planting.varietyId ? { ...row, varietyId: planting.varietyId } : row;
    };
    const c = K.checkinOf(walk);
    return { ...c, entries: c.entries.map(named), problems: c.problems.map(named) };
  }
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
    return { week, walk: walkOf(week), past: before(week), read: readOf(week), season };
  }

  /** Where the week starts from: the week before's plan, never this week's own, and whether its lever worked. */
  function startOf(kept, book, gardenId, day) {
    const was = A.weekBefore(book, gardenId, day);
    const state = (was && was.intent.state) || {};
    const walk = kept.past.filter(w => w.read).at(-1);
    const lastCheckin = [state.lastCheckin, walk && walk.date].filter(Boolean).sort().pop() || null;
    const { mode, missed } = F.modeOf({ ...state, lastCheckin }, day, true);
    if (mode === 'hand') return { state: { ...state, lastCheckin }, last: null };
    // two walks missed: the house went back to following age and light, so this walk does not pick the old lean up again.
    // A walk since the last plan kept: what that week led to is not known, so the older lean is not carried over it.
    if (missed === 2 || (was && walk && weekOfWalk(walk) > was.week)) return { state: { lastCheckin }, last: null };
    const line = was && kept.season.find(rec => rec.week === was.week);
    const last = line ? { lever: line.intent.lever, direction: line.intent.direction, answered: F.answered(line, kept.read) } : null;
    return { state: { ...state, lastCheckin }, last };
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
  /** The week before, Monday to Sunday in farm time, as it ran: from the waterings the plan holds. None kept is not known (null), never "did not run". A run whose reports disagree is counted apart (`disputed`), and no sum is given over it.
   *  So is one whose time does not read in any report of it, one turned down in review included (`noTime`, except a non-conflicting skipped run): the one other date it holds is the day it was first written down, which says only that it ran no later. It is counted in each week it may belong to, all but those that began after that day; with no such day either, in every week. */
  function lastWeekOf(ctx, zoneId, areaOf) {
    const { runs, date, timeZone, farmDay } = ctx;
    const from = addDays(mondayOf(date), -7);
    const to = addDays(from, 6);
    const timeOf = group => [group.chosen, ...group.reports].map(r => r.at).find(farmDay);
    const dayOf = group => farmDay(timeOf(group));
    const ofValve = runs.filter(group => group.chosen.zoneId === zoneId);
    const mine = ofValve.filter(group => dayOf(group) >= from && dayOf(group) <= to);
    const noTime = ofValve.filter(group => !dayOf(group) && (group.workConflict || group.chosen.status !== 'Skipped') && !(farmDay(group.reports[0].entered) < from)).length;
    if (!mine.length && !noTime) return null;
    const ran = mine.filter(group => !group.workConflict && group.chosen.status !== 'Skipped');
    const sum = W.runSummary(mine);
    const clock = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    const starts = ran.map(group => clock.format(new Date(timeOf(group)))).sort();
    const inches = ran.map(group => {
      const { gallons } = W.water(group);
      const shares = W.runBeds(group);
      const beds = shares ? shares.filter(b => b.gpm !== 0).map(b => b.id) : group.chosen.beds;
      const area = groundOf(beds, areaOf);
      return gallons !== null && area ? W.inchesOver(gallons, area) : null;
    });
    const apart = sum.disputed + noTime;
    const whole = !sum.unknown && !apart;
    return { from, to, runs: ran.length || !apart ? ran.length : null, days: ran.length || !apart ? new Set(ran.map(dayOf)).size : null, skipped: sum.skipped, disputed: sum.disputed, noTime,
      minutesARun: ran.length && !sum.unknownMinutes && !apart ? round(sum.minutes / ran.length, 1) : null,
      first: starts[0] || null, last: starts.at(-1) || null,
      gallons: whole ? round((sum.metered || 0) + (sum.estimated || 0), 1) : null,
      inches: !whole || inches.includes(null) ? null : round(inches.reduce((total, x) => total + x, 0), 2) };
  }
  /** One valve's line for the week. The four figures of a schedule stay empty until #497 works them out; what the week already changes for this valve is said in the digest's own words. In a house the model does not steer there is no week: the valve runs as scheduled. */
  function valveLine(ctx, zone, { week, walk, day, seen, current, areaOf, consensus }) {
    const { eng, book, opts } = ctx;
    const plantings = zone.occupants.map(o => eng.planting(o.plantingId));
    const injectors = new Map(zone.bedIds.map(id => D.sourceOf(book, eng.bedOf(id))?.dosatron).filter(Boolean).map(d => [d.id, d]));
    const squeeze = F.feltIn(zone.id, zone.bedIds, walk && K.checkinOf(walk)).at(-1);
    const turgor = week?.rows.water.find(r => r.unitId === zone.id)?.turgor;
    const byHand = !!week && week.mode === 'hand';
    const changes = byHand || !week ? [] : F.digest(week, current).changes.filter(c => c.module === 'water' && c.unitId === zone.id);
    const checks = plantings.map(p => ({ plantingId: p.id, ...W.plantingFertility(seen, p, eng.plan, { asOf: day }) })).filter(x => x.latestCheck);
    return { zoneId: zone.id, name: zone.name, gardenId: zone.gardenId, controller: zone.controller, station: zone.station, beds: zone.bedIds,
      crops: [...new Set(zone.occupants.map(o => o.crop || o.cropId))],
      lastWeek: lastWeekOf(ctx, zone.id, areaOf),
      thisWeek: { state: byHand ? 'held' : changes.length ? 'proposed' : 'as scheduled', runsADay: null, minutesARun: null, first: null, last: null, changes },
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
    const walkCheckin = kept.walk ? checkin(eng, kept.walk) : undefined;
    const consensuses = {};
    for (const z of zones) {
      if ((z.bedIds || []).length <= 1) {
        continue;
      }
      consensuses[z.id] = F.valveConsensus(eng, seen, book.zones[z.id], day, {
        checkin: walkCheckin,
        link: links[gardenId],
        forecastDays: opts.forecast && Array.isArray(opts.forecast.days) ? opts.forecast.days : undefined,
        et0In: opts.forecast && finite(opts.forecast.et0In) ? opts.forecast.et0In : undefined,
        hotEt0In: opts.forecast && finite(opts.forecast.hotEt0In) ? opts.forecast.hotEt0In : undefined
      });
    }
    const linesFor = (week, current) => zones.map(z => valveLine(ctx, z, { week, walk: kept.walk, day, seen, current, areaOf, consensus: consensuses[z.id] || null }));
    if (here.length && !here.some(o => o.crop)) return { season: kept.season, valves: linesFor(), notKnown: ['steered-crop'] };   // no week, and never "empty": something stands here that the model does not steer
    const current = heldNow(kept.season, date, farmDay);
    const { state, last } = startOf(kept, book, gardenId, day);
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
      if (effectiveRate) {
        soil[z.id] = { zone: { inPerHour: effectiveRate } };
      }
    }
    const daysIn = crop => Math.max(...here.filter(o => o.crop === crop).map(o => o.ageDays), -1);
    const lastWalk = kept.past.length ? joined(kept.past.filter(w => weekOfWalk(w) === weekOfWalk(kept.past.at(-1)))) : null;
    const workDone = kept.past.flatMap(w => answersOf(w).filter(j => j.reply === 'done' && w.date >= addDays(day, -daysIn(j.crop))).map(j => j.id + ':' + j.crop));
    const week = F.weekPlan({ engine: eng, gardenId, date: day, links, checkin: walkCheckin, checkins: kept.past.map(w => checkin(eng, w)),
      state, last, asOf: date, forecast: opts.forecast, soil, labOverdue: lab.checkDue && !since.length, labSince: saltsSince ? saltsSince.date : null, lastAnswers: answersOf(lastWalk), workDone,
      evidence: { sme, probe: probe ? probe.ec : undefined, calibration } });
    const missing = { walk: !walked, forecast: !opts.forecast, lab: !lab.reports.some(r => finite(r.solubleSalts)), probe: !probe, 'probe-check': probe && !calibration, valves: !zones.length, 'held-now': !finite(current.night) || !finite(current.day) };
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

  /**
   * Every house's week on a farm day ("2027-05-13"), from the plan alone. What it gives is also what farmcore.sectionSignals takes.
   * opts.forecast: { sun, highF, dewRisk } for the week, from the forecast Houses keeps (never fetched here); opts.links: each
   * house's controller and growing method, as farmcore.units reads them. The plan has a place for neither yet.
   */
  function farmWeek(eng, date, opts = {}) {
    A.weekOf(date);   // refuses a day that does not read as one
    const book = F.waterFeedOf(eng);
    const until = list => list.filter(x => x && String(x.date) <= date);
    const areaFor = id => W.bedBasis(eng, eng.plan.gardens.find(g => g.id === id)).areaOf;
    const timeZone = Q.farmTimeZone(eng.plan);
    /** The farm's day of a time; null for one that does not read, so that one bad record does not stop every house. */
    const farmDay = stamp => {
      try {
        return Q.farmDayOf(stamp, timeZone);
      } catch { return null; }
    };
    const ctx = { eng, book, date, opts, areaFor, runs: W.groups(book, 'run', { untimed: true }), timeZone, farmDay };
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

  // Read-only preview. Recompute age and neighbours on each forecast day.
  // Read the lean chosen for CLIMATE by the walk, never the overall lean,
  // which may have gone to water instead. Do not carry it into another week.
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
      const sun = forecast?.sun;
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
      const projected = F.climateFor(here, { sun, lean: row.lean, pace: row.pace });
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
      result.push({ date: on, status: 'preview', canSend: false, sun, lean: projected.lean, pace: projected.pace,
        dayF: projected.day.target, nightF: projected.night.target, dayHeatF: projected.dayHeat?.target ?? null,
        floor: projected.floor, ceiling: projected.ceiling, settling: projected.settling, blockedBy: projected.blockedBy,
        basis: forecast.basis || 'Forecast light and this week’s crop band' });
    }
    return result;
  }

  const api = { climateOutlook, farmWeek, NO_PLACE };
  if (node) module.exports = api;
  root.LRFFarmWeek = api;
})(typeof self !== 'undefined' ? self : globalThis);

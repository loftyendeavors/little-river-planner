/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* A practice copy with its Water pages filled in: a week of July in which the clocks have run, the tanks have been filled and the soil
 * meters read. Every figure in here is made up, and none can reach the grower's plan: it is written only into a copy that is put away
 * (js/putaway.js), which has no way to save or to send.
 *
 *   fill()    the copy's water and feed book with figures in it. What the grower has entered stands: a zone that has a longest run, a
 *             tank that has a fill or a bed that has a meter keeps it, and only what is empty is filled in.
 *   service() stands where js/service.js does, which has no address in a copy: the clocks and the greenhouses answer out of memory, so
 *             a valve can be started, stopped and suspended and the page shows it done. Only what is asked here is answered; it holds
 *             no address and makes no request.
 *
 * The clocks run by one timetable (programme), so the runs in the records, the runs still to be added and the valve that is open now
 * are the same waterings.
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = factory(name => (node ? require('./' + name[0]) : root[name[1]]));
  if (node) module.exports = api;
  else {
    root.LRFPracticeFarm = api;
    if (root.LRFPutAway?.filled) root.LRFService = api.service(() => root.LRFApp?.state.plan);
  }
})(typeof self !== 'undefined' ? self : this, function (load) {
  'use strict';
  const MODULES = { E: ['engine.js', 'LRFEngine'], W: ['waterfeed.js', 'LRFWaterFeed'], D: ['dosatrons.js', 'LRFDosatrons'], Q: ['equipment.js', 'LRFEquipment'], M: ['soilmeter.js', 'LRFSoilMeter'],
    H: ['hydrawise.js', 'LRFHydrawise'], S: ['fertshelf.js', 'LRFFertShelf'], A: ['advicelog.js', 'LRFAdviceLog'], N: ['farmweek.js', 'LRFFarmWeek'], F: ['farmcore.js', 'LRFCore'] };
  const use = key => load(MODULES[key]);
  const DAY = 86400000, HOUR = 3600000, MIN = 60000, WEEKS = 4;
  const FIRST = 4, APART = 75;   // the hour the first clock begins, before the sun is on the ground, and the minutes until the next one does: so one is watering when the copy opens
  const MINUTES = 30, BAG_MINUTES = 6, BAG_HOURS = [6, 10, 14];
  const METERS = 6, METER = 'practice:meter:', HEARD = 14, DRY = 2;   // how many soil meters, for how many days they have been heard, and which of them stands in the bed that dries
  const pad = n => String(n).padStart(2, '0');
  const at = (day, hour, minute = 0) => new Date(`${day}T${pad(hour)}:${pad(minute)}:00`).getTime();
  const dayOf = ms => {
    const d = new Date(ms);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };
  const plus = (day, n) => {
    const d = new Date(day + 'T12:00:00');
    d.setDate(d.getDate() + n);
    return dayOf(d.getTime());
  };
  const mondayOf = day => plus(day, -((new Date(day + 'T12:00:00').getDay() + 6) % 7));
  const iso = ms => new Date(ms).toISOString();
  const rows = (book, table) => Object.values(book?.[table] || {}).filter(r => r && r.id && !book.voids?.[r.id]);
  const bookOf = plan => plan?.lrfNext?.waterFeed || {};

  // ── the weather: two July weeks by the sea, over and over, from a Monday. High and low in °F, how much of the sky is cloud, inches of rain ──
  const SKY = [[81, 64, 20, 0], [84, 66, 25, 0], [87, 69, 35, 0], [79, 68, 85, 0.45], [80, 65, 30, 0], [82, 64, 20, 0], [83, 66, 30, 0],
    [80, 63, 25, 0], [82, 65, 40, 0], [77, 66, 80, 0.3], [79, 64, 30, 0], [83, 65, 20, 0], [86, 68, 25, 0], [82, 67, 45, 0]];
  const skyOf = day => SKY[((Math.floor(at(day, 12) / DAY) + 3) % 14 + 14) % 14];
  const outside = ms => {
    const [high, low] = skyOf(dayOf(ms)), d = new Date(ms), hour = d.getHours() + d.getMinutes() / 60;
    return low + (high - low) * (1 + Math.cos((hour - 15) / 24 * 2 * Math.PI)) / 2;
  };
  const COLS = ['t', 'tempF', 'dewF', 'windMph', 'windDir', 'gustMph', 'skyPct', 'popPct', 'rh', 'rainIn'];
  function weather(now) {
    const from = at(dayOf(now), 0) - DAY, hours = [];
    for (let ms = from; ms < from + 9 * DAY; ms += HOUR) {
      const [, low, cloud, rain] = skyOf(dayOf(ms)), hour = new Date(ms).getHours(), temp = outside(ms), wet = rain > 0 && hour >= 14 && hour < 18, dew = low - 3;
      hours.push([iso(ms), Math.round(temp), dew, 6 + (hour > 10 && hour < 19 ? 5 : 0), 'SW', 14, cloud, wet ? 80 : rain ? 30 : 5, Math.round(100 - 2.4 * (temp - dew)), wet ? rain / 4 : 0]);
    }
    return { issued: iso(now - HOUR), received: iso(now - HOUR / 2), cols: COLS, hours, alerts: [] };
  }

  // ── the clocks ──
  const stationed = book => rows(book, 'zones').filter(z => z.controller && Number.isInteger(Number(z.station)) && Number(z.station) > 0);
  const clockKey = zone => String(zone.controller).trim().toLowerCase();
  const inBags = (plan, zone) => {
    const beds = (zone.beds || []).map(id => plan.beds.find(b => b.id === id)).filter(Boolean);
    return beds.length > 0 && beds.every(b => use('F').methodOf(b) === 'bag');
  };
  /** The clocks a plan's zones name, each with its stations in order. A number two zones share is one station. */
  function clocksOf(book) {
    const clocks = new Map();
    for (const zone of stationed(book)) {
      const key = clockKey(zone);
      if (!clocks.has(key)) clocks.set(key, { id: 900 + clocks.size, first: clocks.size * APART, name: String(zone.controller).trim(), stations: new Map() });
      clocks.get(key).stations.set(Number(zone.station), zone);
    }
    return [...clocks.values()].map(c => ({ ...c, stations: [...c.stations].sort((a, b) => a[0] - b[0]).map(([relay, zone]) => ({ id: c.id * 100 + relay, relay, zone })) }));
  }
  /** What a clock does on a day: one valve after another from its first hour, and bags three short runs a day. minutesOf(zone, day): the minutes a day it was given. */
  function programme(plan, clock, day, minutesOf) {
    const out = [], ends = { 0: at(day, FIRST) + clock.first * 60000 };
    const open = (s, from, minutes) => out.push({ c: clock.id, cn: clock.name, zone: s.id, relay: s.relay, zn: s.zone.name, plan: s.zone, start: from, seconds: Math.round(minutes * 60) });
    for (const s of clock.stations) {
      const bags = inBags(plan, s.zone), day0 = minutesOf(s.zone, day), each = bags ? day0 / BAG_HOURS.length : day0;
      if (!(each > 0)) continue;
      for (const hour of bags ? BAG_HOURS : [0]) {
        const from = ends[hour] ?? at(day, hour);
        open(s, from, each);
        ends[hour] = from + each * 60000;
      }
    }
    return out.sort((a, b) => a.start - b.start);
  }
  const runId = r => `${r.c}:${r.relay}:${Math.round(r.start / 1000)}`;
  const asRun = r => ({ id: runId(r), c: r.c, cn: r.cn, relay: r.relay, zn: r.zn, start: iso(r.start), seconds: r.seconds, planned: r.planned ?? r.seconds, by: r.by || 'schedule', confirmed: true });
  /** The minutes a day a zone has been given: the week approved for that day, else what its last run was, else a usual morning. */
  function given(plan) {
    const book = bookOf(plan), last = new Map();
    for (const r of rows(book, 'reports')) if (r.kind === 'run' && r.elapsed > 0) last.set(r.zoneId, r.elapsed);
    return (zone, day) => {
      const week = use('A').approvalOf(book, day)?.zones[zone.id];
      if (week?.minutesADay != null) return week.skipDays?.includes(day) ? 0 : week.minutesADay;
      return inBags(plan, zone) ? (last.get(zone.id) || BAG_MINUTES) * BAG_HOURS.length : last.get(zone.id) || MINUTES;
    };
  }

  // ── filling the book ──
  const engine = (eng, book) => ({ ...eng, plan: { ...eng.plan, lrfNext: { ...eng.plan.lrfNext, waterFeed: book } } });
  /** The lines of drip tape a crop runs, as changes to the plan's crops: two, for each crop on tape that nobody has said it for, or no gallons can be worked out for its beds. */
  function lines(eng, now) {
    const W = use('W'), book = bookOf(eng.plan), date = use('E').s2d(dayOf(now)), bare = new Set();
    for (const zone of rows(book, 'zones').filter(z => W.gardenKit(book, z.gardenId).tape)) {
      for (const bed of (zone.beds || []).map(id => eng.bedOf(id)).filter(b => b && eng.isSoilBed(b))) {
        for (const p of eng.plantingsIn(bed.id)) if (W.linesOf(eng, p, date).lines == null) bare.add(p.cropId);
      }
    }
    return [...bare].filter(id => eng.crop(id)).map(id => {
      const own = eng.plan.crops?.find(c => c.id === id) || null;
      return { kind: 'crop', before: own, after: { ...(own || { id }), tapeLines: 2 } };
    });
  }
  /** A flow for a zone that has none: where no drip tape is chosen for its garden the planner can't work one out. Four tenths of an inch an hour over its beds. */
  function flows(eng, book) {
    const W = use('W');
    return rows(book, 'zones').reduce((next, zone) => {
      if (W.gardenKit(book, zone.gardenId).tape || W.zoneRate(zone, eng.plan.beds) != null) return next;
      const area = (zone.beds || []).map(id => eng.bedOf(id)).filter(Boolean).reduce((sum, b) => sum + (b.w * b.l || 0), 0);
      return W.put(next, 'zones', { ...zone, rate: Math.round(Math.max(0.5, area * 0.4 / 12 * 7.48 / 60) * 100) / 100 });
    }, book);
  }
  /** The longest each valve may run. */
  function limits(eng, book) {
    const W = use('W');
    return rows(book, 'zones').reduce((next, zone) => {
      const said = W.readZoneLimits(zone), bags = inBags(eng.plan, zone);
      const fields = { ...(said.maxSet ? {} : { maxMinutes: bags ? 15 : 90 }), ...(bags && said.maxRuns == null ? { maxRuns: 6 } : {}) };
      return Object.keys(fields).length ? W.setZoneLimits(next, zone.id, fields) : next;
    }, book);
  }
  const LONGEST = 90;   // the most days a tank is taken to last
  const LEFT = [1, 0.85, 0.5, 0.2, 0.7, 0.35, 0.95, 0.6, 0.1];   // how far through its days each tank has got
  /**
   * The fertilizer tanks, filled and run out as the waterings on the record draw them down: a tank said to be gone sooner than its water
   * took it is reported as a leak. A tank that lasts longer than the record was filled before it, and ran out once before that, so its usual days
   * are known. They stand from nearly full to nearly out, and the first has just run out, one tank only where it is a pair. opened: when the record begins.
   */
  function tanks(eng, book, day, opened) {
    const D = use('D'), known = new Set(rows(book, 'reports').filter(r => r.kind === 'refill' || r.kind === 'empty').map(r => r.tankId)), drawn = new Map();
    for (const r of rows(book, 'reports').filter(x => x.kind === 'run' && x.elapsed > 0 && Date.parse(x.at) >= opened)) {
      const zone = book.zones[r.zoneId], d = zone && D.sourceOfAll(book, (zone.beds || []).map(id => eng.bedOf(id)).filter(Boolean))?.dosatron, gpm = r.flow?.gpm ?? r.rate;
      if (!d || !(gpm > 0)) continue;
      const start = Date.parse(r.at);
      drawn.set(d.id, [...(drawn.get(d.id) || []), { end: start + r.elapsed * MIN, gallons: r.elapsed * gpm / (D.scaleThen(book, d, r.at) || d.ratio) }]);
    }
    let next = book, n = 0;
    D.all(book).forEach((d, i) => {
      const slots = [...D.tanksOf(d), ...(D.phTankOf(d) ? [D.phTankOf(d)] : [])].filter(t => !known.has(t.id)).map(t => t.slot), feed = slots.filter(s => s !== 'ph');
      if (!feed.length || feed.some(s => !D.mixOf(book, d, s))) return;   // nobody has said what goes in it, and that is not made up
      const takes = (drawn.get(d.id) || []).filter(x => x.end < at(day, 0)).sort((x, y) => x.end - y.end), holds = Math.max(...D.tanksOf(d).map(t => t.gallons));
      const daily = takes.reduce((sum, x) => sum + x.gallons, 0) / ((at(day, 0) - opened) / DAY), lasts = daily > 0 ? Math.min(LONGEST, holds / daily) * DAY : 0;
      const fills = [];   // latest first; `out`: it ran out at the fill after it
      let need = holds * LEFT[i % LEFT.length];
      for (let k = takes.length - 1; k > 0; k--) {
        need -= takes[k].gallons;
        if (need > 0) continue;
        fills.push({ ms: takes[k - 1].end + 5 * MIN, out: true });
        need = holds;
      }
      const before = opened - (lasts ? Math.min(lasts, Math.max(0, need) / daily * DAY) : 0);
      fills.push({ ms: before, out: false }, ...(lasts ? [{ ms: before - lasts, out: true }] : []));
      fills.reverse().forEach(({ ms, out }, k) => {
        const stamp = iso(ms), again = fills[k + 1]?.ms;
        next = D.refill(next, d.id, { slots, at: stamp, entered: stamp, id: () => `practice:fill:${n++}`, plan: eng.plan });
        if (again && !out) return;
        if (!again && LEFT[i % LEFT.length] < 1) return;
        const dry = iso(again ? again - MIN : at(day, 6, 30));
        for (const slot of again ? slots : feed.slice(0, 1)) next = D.empty(next, d.id, slot, { id: `practice:empty:${n++}`, at: dry, entered: dry, plan: eng.plan });
      });
    });
    return next;
  }
  /** What was on the fertilizer shelf before those fills, so that what is left of it can be counted: what they took, and some bags over. */
  function shelf(book, day) {
    const S = use('S'), W = use('W'), stamp = iso(at(plus(day, -(WEEKS + 1) * 7), 9)), taken = {};
    const counted = new Set(rows(book, 'reports').filter(r => r.kind === 'count' || r.kind === 'delivery').map(r => r.productId));
    for (const g of W.groups(book, 'refill')) for (const [id, x] of Object.entries(g.chosen.items || {})) taken[id] = (taken[id] || 0) + (x.lb || 0);
    return Object.entries(taken).filter(([id, lb]) => lb > 0 && book.products?.[id] && !counted.has(id)).reduce((next, [id, lb], i) => {
      const loose = Math.ceil(lb) + [40, 8, 75][i % 3];
      return W.put(next, 'reports', S.stockRow(next, book.products[id], 'count', { bags: '', loose, reference: '' }, { id: 'practice:count:' + id, at: stamp, now: stamp }));
    }, book);
  }
  /** Soil meters, one in a garden for as many as there are, each with both its marks. A plan with a meter in it gets none. */
  function meters(eng, book, day, now) {
    const M = use('M'), Q = use('Q'), seen = new Set(), from = at(plus(day, -HEARD), 0);
    if (M.standing(book).length) return book;
    let next = book;
    for (const zone of stationed(book)) {
      const lead = use('F').valveConsensus(eng, book, zone, day, {}).lead, bed = lead && eng.bedOf(lead.bedId);   // the bed its valve is run for: a meter anywhere else would not be asked
      if (!bed || !(bed.l > 0) || !eng.isSoilBed(bed) || seen.has(zone.gardenId) || seen.size === METERS) continue;
      seen.add(zone.gardenId);
      const id = METER + seen.size, source = { gateway: 'Practice gateway', gatewayId: null, channel: `soil_moisture_ec_ch${seen.size}` };
      next = M.put(eng, next, { mode: 'place', id: '', source, bedId: bed.id, zoneId: zone.id, ft: Math.round(bed.l / 3), away: 2, depth: 6, hardware: '', note: '', when: iso(from) }, { uid: () => id, now }).book;
      for (const [kind, reading, after] of [['full', 36, 1], ['refill', 21, 4]]) {
        next = Q.markMeter(next, id, kind, { reading, at: iso(from + after * DAY + 7 * HOUR) }, { plan: eng.plan, book: next, now }).book;
      }
    }
    return next;
  }
  /**
   * What the practice meters read between two times, every three hours: each bed dries from the end of its last watering, by day. One of
   * them dries a little further every day of the last week, so there is a bed that asks for more. ran: the waterings, a list for each zone.
   * A watering that is on the clock and in no record yet is not read, since soil that wets without one is taken for a leak.
   */
  function readings(book, ran, from, to, now) {
    const soil = {};
    for (const p of use('M').standing(book).filter(x => x.id.startsWith(METER))) {
      const n = Number(p.id.slice(METER.length)), ends = ran.get(p.zoneId) || [];
      for (let ms = Math.max(from, Date.parse(p.startAt)) + HOUR; ms < to; ms += 3 * HOUR) {
        const last = ends.findLast(end => end <= ms), dried = last === undefined ? 1 : Math.min(1, (ms - last) / (13 * HOUR));
        const further = n === DRY ? Math.max(0, 6 - (now - ms) / DAY) * 2.5 : 0;
        const put = (kind, value, unit) => {
          const id = `practice:${n}:${Math.round(ms / HOUR)}:${kind}`;
          soil[id] = { id, gardenId: p.gardenId, gateway: p.gateway, gatewayId: p.gatewayId, channel: p.channel, kind, value, unit, at: iso(ms) };
        };
        put('soilmoisture', Math.round(35 - n * 0.4 - further - dried * 7), '%');
        put('ec', Math.round((0.9 + n * 0.1 + dried * 0.15) * 100) / 100, 'mS/cm');
        put('temperature', Math.round(68 + 5 * Math.cos((new Date(ms).getHours() - 16) / 24 * 2 * Math.PI)), '°F');
      }
    }
    return { ...book, soil: { ...book.soil, ...soil } };
  }
  /** A zone as its runs are worked out from, and the flow stored on each, as a run added from a clock keeps it. */
  function runner(eng, book) {
    const W = use('W');
    return (zone, stamp) => {
      const beds = (zone.beds || []).filter(id => eng.bedOf(id)), tape = beds.length ? W.gardenFlow(book, zone.gardenId) : null;
      const on = tape && W.zoneFlowOn(eng, { beds }, tape.gpm, use('E').s2d(dayOf(Date.parse(stamp))));
      return { zone: { ...zone, beds, rate: W.zoneRate(zone, eng.plan.beds) }, flow: on ? W.storedFlow(on, W.flowBasis(tape.kit)) : null };
    };
  }
  /** What each practice watering carried, from the tanks as they stood when it began. */
  function fedBy(eng, book) {
    const D = use('D'), reports = { ...book.reports };
    for (const r of Object.values(reports).filter(x => x?.kind === 'run' && x.id.endsWith(':practice'))) {
      const source = D.sourceOfAll(book, (r.beds || []).map(b => eng.bedOf(b.id ?? b)).filter(Boolean)), d = source?.dosatron;
      const feed = d && !D.ranDry(book, d, r.at) && D.tanksOf(d).every(t => D.mixOf(book, d, t.slot)) ? D.fed(book, d, 'whole', D.scaleThen(book, d, r.at), null, r.at) : source?.plain ? { mode: 'plain' } : null;
      if (feed) reports[r.id] = { ...r, feed };
    }
    return { ...book, reports };
  }
  /** Four weeks of waterings and what the meters read of them, each week approved on its Monday as the planner sizes it. The week that opens is left to approve, and today's runs are left on the clock to add. */
  function weeks(eng, book, day, now) {
    const H = use('H'), A = use('A'), N = use('N'), watered = new Set(rows(book, 'reports').filter(r => r.kind === 'run').map(r => r.zoneId));
    const monday = mondayOf(day), prep = runner(eng, book), clocks = clocksOf(book), ran = new Map();
    let next = book;
    for (let week = plus(monday, -WEEKS * 7); week <= monday; week = plus(week, 7)) {
      if (week < monday && !A.approvalOf(next, week)) {
        const dawn = at(week, FIRST - 1), sized = N.weekWater(engine(eng, next), week, { forecast: N.weekForecast(weather(dawn), week, { now: dawn }), clocks: { controllers: clocks } });
        if (sized.zoneIds.length) next = A.approveWeek(next, week, { ...sized.approval, by: 'Practice', at: iso(dawn) });
      }
      const plan = engine(eng, next).plan, minutes = given(plan), reports = { ...next.reports };
      for (let on = week; on < plus(week, 7) && on < day; on = plus(on, 1)) {
        for (const r of clocks.flatMap(c => programme(plan, c, on, minutes))) {
          ran.set(r.plan.id, [...(ran.get(r.plan.id) || []), r.start + r.seconds * 1000]);
          if (watered.has(r.plan.id)) continue;
          const { zone, flow } = prep(r.plan, iso(r.start)), report = H.report(zone, asRun(r), flow, 'practice');
          reports[report.id] = report;
        }
      }
      next = readings({ ...next, reports }, ran, at(week, 0), Math.min(at(plus(week, 7), 0), at(day, FIRST), now), now);
    }
    return next;
  }
  /** The water and feed book of a plan with a made-up month behind the day it opens on. eng: the engine on that plan. now: the time it opens, in ms. */
  function fill(eng, now) {
    const day = dayOf(now), had = bookOf(eng.plan);
    let book = weeks(eng, meters(eng, limits(eng, flows(eng, had)), day, now), day, now);
    book = tanks(eng, book, day, at(plus(mondayOf(day), -WEEKS * 7), 0));
    return fedBy(eng, shelf(book, day));
  }

  // ── what answers for the clocks and the greenhouses ──
  const HOUSES = { a: 4, b: 6, glass: 9 };     // how much warmer than outside each stands on a summer day, °F
  const PROGRAMME = { dayst: '06:00', daysp: 70, nitst: '20:00', nitsp: 62, difst: '04:00', difsp: 60 };
  const inside = (id, ms) => Math.round((Math.max(62, outside(ms)) + HOUSES[id] * Math.max(0, Math.sin((new Date(ms).getHours() - 6) / 14 * Math.PI))) * 10) / 10;
  const humid = ms => Math.round(88 - (outside(ms) - 62) * 1.3);
  const vents = ms => (outside(ms) > 78 ? 100 : outside(ms) > 70 ? 50 : 0);
  function reading(id, now) {
    const seen = iso(now - 4 * 60000);
    return { name: id, at: seen, readAt: seen, t: inside(id, now), rh: humid(now), setF: PROGRAMME.daysp, heat1: false, heat2: false, vent: vents(now), cool: [vents(now) > 50], alarm: 'NONE', prog: PROGRAMME, writes: false, hold: false };
  }
  function hoursOf(id, date, now) {
    return Array.from({ length: 24 }, (_, hour) => ({ hour, ms: at(date, hour, 30) })).filter(x => x.ms <= now).map(({ hour, ms }) => {
      const t = inside(id, ms);
      return { date, hour, n: 30, t, tmin: t - 1, tmax: t + 1, rh: humid(ms), setF: hour >= 6 && hour < 20 ? PROGRAMME.daysp : PROGRAMME.nitsp, heatPct: 0, heat2Pct: 0, vent: vents(ms), coolPct: vents(ms) > 50 ? 60 : 0, outF: Math.round(outside(ms)) };
    });
  }

  function service(planNow, clock = () => Date.now()) {
    const by = [], stopped = new Map(), holds = [];      // valves opened by a press; when one was shut early; what was suspended, from when until when
    const seconds = () => Math.floor(clock() / 1000);
    const whole = c => String(c), one = (c, station) => `${c}:${station}`;
    const holdOf = (key, ms) => holds.findLast(h => h.key === key && h.from <= ms && ms < h.until);
    /** Every watering of a clock on a day as it went, those opened by a press among them. */
    function waterings(plan, c, day) {
      const timed = programme(plan, c, day, given(plan)).filter(r => !holdOf(whole(c.id), r.start) && !holdOf(one(c.id, r.zone), r.start));
      return [...timed, ...by.filter(r => r.c === c.id && dayOf(r.start) === day)].map(r => {
        const cut = stopped.get(runId(r));
        return cut === undefined ? r : { ...r, planned: r.seconds, seconds: Math.max(0, Math.floor((cut - r.start) / 1000)) };
      });
    }
    const ending = r => r.start + r.seconds * 1000;
    const openNow = (list, now) => list.filter(r => r.start <= now && ending(r) > now);
    function status() {
      const plan = planNow(), now = clock(), today = dayOf(now), open = [];
      const controllers = clocksOf(bookOf(plan)).map(c => {
        const list = waterings(plan, c, today), running = openNow(list, now), later = [0, 1, 2].flatMap(n => (n ? waterings(plan, c, plus(today, n)) : list)).filter(r => r.start > now);
        const until = key => (hold => (hold ? { suspendedUntil: Math.floor(hold.until / 1000) } : {}))(holdOf(key, now));
        for (const r of running) open.push({ c: c.id, zone: r.zone, start: Math.floor(r.start / 1000), planned: r.planned ?? r.seconds, by: r.by || 'schedule' });
        return { id: c.id, name: c.name, at: seconds() - 60, ...until(whole(c.id)), zones: c.stations.map(s => {
          const on = running.find(r => r.zone === s.id), next = later.find(r => r.zone === s.id);
          return { id: s.id, relay: s.relay, name: s.zone.name, running: !!on, left: on ? Math.round((ending(on) - now) / 1000) : 0, planned: on ? on.planned ?? on.seconds : 0,
            next: next ? Math.floor(next.start / 1000) : null, run: next ? next.seconds : 0, ...until(one(c.id, s.id)) };
        }) };
      });
      return { configured: true, now: seconds(), note: '', open, controllers };
    }
    function runs(since) {
      const plan = planNow(), now = clock(), from = Math.max(Date.parse(since) || 0, now - 7 * DAY), out = [];
      for (const c of clocksOf(bookOf(plan))) for (let day = dayOf(from); day <= dayOf(now); day = plus(day, 1)) {
        out.push(...waterings(plan, c, day).filter(r => r.start >= from && ending(r) <= now && r.seconds > 0).map(asRun));
      }
      return { runs: out.sort((a, b) => a.start.localeCompare(b.start)) };
    }
    function command({ action, controller, zone, seconds: length, until }) {
      const plan = planNow(), now = clock(), c = clocksOf(bookOf(plan)).find(x => x.id === controller), station = c?.stations.find(s => s.id === zone);
      if (!c || (!station && !/all$/.test(action))) throw Error('That valve is not on this clock.');
      const shut = which => {
        for (const r of openNow(waterings(plan, c, dayOf(now)), now)) if (which(r)) stopped.set(runId(r), now);
      };
      const key = /all$/.test(action) ? whole(c.id) : one(c.id, station.id);
      if (action === 'run') {
        shut(() => true);       // a clock opens one valve at a time
        by.push({ c: c.id, cn: c.name, zone: station.id, relay: station.relay, zn: station.zone.name, plan: station.zone, start: now, seconds: length, by: 'planner' });
      } else if (action === 'stop') shut(r => r.zone === station.id);
      else if (action === 'stopall') shut(() => true);
      else if (/^suspend/.test(action)) holds.push({ key, from: now, until: until * 1000 });
      else if (/^resume/.test(action)) {
        for (const h of holds) if (h.key === key || (key === whole(c.id) && h.key.startsWith(key + ':'))) h.until = Math.min(h.until, now);
      } else throw Error('A clock can’t do that in practice.');
      return { ok: true };
    }
    const ANSWERS = {
      '/hw/status': status,
      '/hw/runs': ask => runs(ask.get('since')),
      '/hw/command': (_, body) => command(body || {}),
      '/houses/status': () => ({ configured: true, notices: [], changes: false }),
      '/houses/now': () => Object.fromEntries(Object.keys(HOUSES).map(id => [id, reading(id, clock())])),
      '/houses/hours': ask => hoursOf(ask.get('house'), ask.get('date'), clock()),
      '/houses/night': ask => ({ date: ask.get('date'), complete: true, lowF: 62, outLowF: skyOf(ask.get('date'))[1], heaterHours: 0 }),
      '/houses/season': ask => ({ house: ask.get('house'), from: ask.get('from'), to: ask.get('to'), days: [] }),
      '/houses/weather': () => weather(clock())
    };
    /** As js/service.js asks: a copy of the answer, so that no page holds what is kept here. */
    async function ask(path, { body } = {}) {
      const to = new URL(path, 'http://practice.invalid'), answer = ANSWERS[to.pathname];
      if (!answer) throw Object.assign(Error('That is not in practice.'), { status: 404 });
      return JSON.parse(JSON.stringify(answer(to.searchParams, body)));
    }
    const stand = Object.freeze({ base: 'practice', key: 'practice' });
    return Object.freeze({ service: () => stand, signIn: () => 'practice', ask });
  }

  return { lines, fill, service, weather, clocksOf, programme };
});

/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The soil meters of a garden (#1493): where along its bed each one stands, its last week, and when that bed reaches the line it is watered at.
 * Pure rules only: no screen, and nothing saved here.
 *
 * A draft is a meter as the page has it in hand: { mode, id, source, gardenId, bedId, zoneId, ft, away, depth, hardware, note, when }.
 * mode: 'place', 'move', 'replace' or 'spot' (only say where a standing one is). id: the place it is about. source: { gateway, gatewayId,
 * channel }. ft: feet from the top of the bed. away: inches from the nearest drip line. when: an ISO time, or '' for now. */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const E = node ? require('./equipment.js') : root.LRFEquipment;
  const F = node ? require('./farmcore.js') : root.LRFCore;

  const DAY = 86400000, WEEK = 7;
  const TOGETHER = 15 * 60000;   // a meter sends its figures one after another: those this near make one reading
  const WET = 2;                 // a meter reads in whole percent, so one point up is noise and two are water
  const BLIND = 1.5 * DAY;       // a watering can hide between readings further apart than this
  const HOUR_WORDS = [[5, 'at night'], [9, 'early in the morning'], [12, 'late in the morning'], [14, 'around noon'], [17, 'mid afternoon'], [20, 'early evening'], [24, 'at night']];

  const finite = v => typeof v === 'number' && Number.isFinite(v);
  const live = (book, table) => Object.values(book[table] || {}).filter(r => r && r.id && !book.voids?.[r.id]);
  const numberOf = source => String(source.channel || '').match(/(\d+)$/)?.[1] || '?';
  const modelOf = source => (String(source.channel).startsWith('soil_ch') ? 'WH51' : 'WH52');
  const middle = list => list.slice().sort((a, b) => a - b)[Math.floor((list.length - 1) / 2)];

  // ── which meters, and where ──
  const standing = (book, gardenId) => E.activePlacements(book).filter(p => p.endAt == null && (!gardenId || p.gardenId === gardenId));
  const standsAs = (book, source) => standing(book).find(p => E.sameProbeSource(p, source)) || null;
  /** "Meter 4", by its channel. Two that share a number are told apart by their model, or by their gateway. */
  function nameOf(book, source) {
    const n = numberOf(source), twins = standing(book).filter(p => numberOf(p) === n && !E.sameProbeSource(p, source));
    if (!twins.length) return `Meter ${n}`;
    return `Meter ${n} (${twins.some(p => modelOf(p) === modelOf(source)) ? source.gateway : modelOf(source)})`;
  }
  /** Every meter the farm knows, from its readings and from the places they had. on: where it stands now. */
  function sources(book) {
    const out = [];
    for (const row of [...live(book, 'soil'), ...live(book, 'soilDays'), ...E.activePlacements(book)]) {
      if (!row.channel || !row.gateway || out.some(s => E.sameProbeSource(s, row))) continue;
      out.push({ gateway: row.gateway, gatewayId: row.gatewayId || null, channel: row.channel, on: standsAs(book, row) });
    }
    return out.sort((a, b) => Number(numberOf(a)) - Number(numberOf(b)) || modelOf(b).localeCompare(modelOf(a)));
  }
  const gateways = book => [...new Set(sources(book).map(s => s.gateway))];
  /** Places on one channel that share a time: a reading then belongs to neither. */
  const clashing = book => new Set(E.placementConflicts(E.activePlacements(book)).flatMap(c => [c.a.id, c.b.id]));

  // ── its readings ──
  /** Readings on one source between two times, those sent together joined, oldest first: { ms, sensor, ec, temp }. Of a day kept only as a summary, its last figures stand. */
  function readings(book, source, from = -Infinity, to = Infinity) {
    const inside = ms => finite(ms) && ms >= from && ms < to, own = table => live(book, table).filter(r => E.sameProbeSource(r, source));
    const KEY = { soilmoisture: 'sensor', ec: 'ec', temperature: 'temp' }, points = [];
    for (const r of own('soil').map(r => ({ r, ms: Date.parse(r.at) })).filter(x => inside(x.ms) && KEY[x.r.kind]).sort((a, b) => a.ms - b.ms)) {
      let point = points.at(-1);
      if (!point || r.ms - point.ms > TOGETHER) points.push(point = { ms: r.ms, sensor: null, ec: null, temp: null });
      point[KEY[r.r.kind]] = Number(r.r.value);
    }
    const days = own('soilDays').map(r => ({ ms: Math.max(...Object.values(r.summary || {}).map(s => s[3] * 1000)), ...Object.fromEntries(Object.entries(KEY).map(([kind, key]) => [key, r.summary?.[kind]?.[2] ?? null])) }));
    return [...points, ...days.filter(d => inside(d.ms) && !points.some(p => Math.abs(p.ms - d.ms) <= TOGETHER))].sort((a, b) => a.ms - b.ms);
  }
  const ofPlacement = (book, p) => readings(book, p, Date.parse(p.startAt), p.endAt ? Date.parse(p.endAt) : Infinity);
  const latest = (points, key) => points.findLast(p => p[key] !== null) || null;
  /** What a meter sends now, with no place asked for: the last of each figure, and when it was last heard. */
  function heard(book, source) {
    const points = readings(book, source), row = live(book, 'soil').filter(r => r.battery && E.sameProbeSource(r, source)).sort((a, b) => a.at.localeCompare(b.at)).at(-1);
    return { at: points.at(-1)?.ms ?? null, sensor: latest(points, 'sensor')?.sensor ?? null, ec: latest(points, 'ec')?.ec ?? null, temp: latest(points, 'temp')?.temp ?? null, battery: E.formatBattery(row?.battery) };
  }

  // ── drying and watering ──
  /** The stretches between waterings, each from its highest reading on. A meter that was not heard for a day and a half begins a new one. */
  function stretches(points) {
    const out = [];
    let now = null, climbing = false, low = 0;
    for (const p of points.filter(x => x.sensor !== null)) {
      const last = now?.at(-1);
      if (!now || p.ms - last.ms > BLIND) {
        out.push(now = [p]);
        climbing = false;
      } else if (climbing && p.sensor >= last.sensor) now.splice(0, now.length, p);   // still soaking in: it dries from the top of the climb
      else if (p.sensor >= low + WET) {
        out.push(now = [p]);
        climbing = true;
      } else {
        now.push(p);
        climbing = false;
      }
      low = now.length > 1 ? Math.min(low, p.sensor) : p.sensor;
    }
    return out;
  }
  /** Points of usable water a bed loses in a day with no water given, over the days it was seen drying. null until it was seen for one whole day. */
  function lossOf(points) {
    let fell = 0, took = 0;
    for (const run of stretches(points)) {
      const from = run.findIndex(p => p.pct !== null && p.pct < 100), to = run.findLast(p => p.pct !== null);   // over full it is held at 100 and tells no pace
      if (from < 0 || to.ms <= run[from].ms) continue;
      fell += run[from].pct - to.pct;
      took += to.ms - run[from].ms;
    }
    return took >= DAY ? Math.max(0, fell) / (took / DAY) : null;
  }
  /** Whole days until a bed at `level` falls to `line`, losing `loss` a day: 0 today, 1 tomorrow. null where it will not within a week. */
  function daysTo(level, line, loss) {
    if (level <= line) return 0;
    const days = loss > 0 ? Math.floor((level - line) / loss + 1e-9) : Infinity;
    return days < WEEK ? days : null;
  }
  /** The hour of the farm's day at a time, with its minutes as a share. */
  const hourIn = tz => {
    const shown = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: 'numeric', hourCycle: 'h23' });
    return ms => shown.formatToParts(new Date(ms)).reduce((sum, x) => sum + (x.type === 'hour' ? Number(x.value) : x.type === 'minute' ? x.value / 60 : 0), 0);
  };
  /** When of the day the soil is warmest, in words, over the days read through. '' until there are two of them. */
  function warmest(points, tz) {
    const days = new Map(), hour = hourIn(tz);
    for (const p of points.filter(x => x.temp !== null)) {
      const day = E.farmDayOf(p.ms, tz);
      days.set(day, [...(days.get(day) || []), p]);
    }
    const tops = [...days.values()].filter(d => d.length >= 4 && d.at(-1).ms - d[0].ms >= DAY / 2).map(d => hour(d.reduce((top, p) => (p.temp > top.temp ? p : top)).ms));
    return tops.length < 2 ? '' : HOUR_WORDS.find(([until]) => middle(tops) < until)[1];
  }
  /** What a watering does to the EC here: 'drops', 'rises' or ''. */
  function ecAtWatering(points) {
    let ways = 0;
    const all = stretches(points);
    for (let i = 1; i < all.length; i++) {
      const [was, is] = [all[i - 1].at(-1), all[i][0]];
      if (is.ms - was.ms > BLIND || was.ec === null || is.ec === null) continue;
      ways += Math.abs(is.ec - was.ec) < 0.03 ? 0 : Math.sign(is.ec - was.ec);
    }
    return ways < 0 ? 'drops' : ways > 0 ? 'rises' : '';
  }

  // ── one meter ──
  /**
   * A standing meter as its page shows it at `now` (ms). line: the % of usable water its bed is watered at, the one its zone's week goes by.
   * estimated: it has no marks of its own yet, so there is no % of usable water, only what the sensor reads. next: { days } to the line, or
   * why it can't be told: 'marks', 'deep', 'left out', 'silent' (not heard for a day) or 'early' (not seen drying for a day yet).
   */
  function look(eng, book, placement, now) {
    const tz = E.farmTimeZone(eng.plan), points = ofPlacement(book, placement), last = latest(points, 'sensor'), week = points.filter(p => p.ms > now - WEEK * DAY);
    const own = F.meterReading(placement, { eng, book, date: E.farmDayOf(now, tz), sensor: last?.sensor ?? null }), marked = own.bands.source === 'meter';
    const scaled = list => list.map(p => ({ ...p, pct: marked && p.sensor !== null ? own.pctOn(p.ms, p.sensor) : null }));
    const level = marked ? own.reading.pctUsable : null, line = own.bands.refill, loss = lossOf(week.map(p => ({ ...p, pct: marked && p.sensor !== null ? own.pctOn(now, p.sensor) : null }))), deep = E.isDeepMeter(placement);
    const why = deep ? 'deep' : E.isSteppedOut(placement) ? 'left out' : !marked ? 'marks' : !last || now - last.ms > DAY ? 'silent' : level > line && loss === null ? 'early' : '';
    const drier = why ? null : Math.max(0, level - (loss || 0) * (now - last.ms) / DAY);
    return {
      placement, bands: own.bands, name: nameOf(book, placement), model: modelOf(placement), deep, estimated: !marked, line, level, loss, state: deep ? null : F.rootZoneState(level, line),
      next: why ? { why } : { days: daysTo(drier, line, loss) }, heard: heard(book, placement), sensor: last?.sensor ?? null, temp: latest(points, 'temp')?.temp ?? null, ec: latest(points, 'ec')?.ec ?? null,
      warmest: warmest(week, tz), ecAtWatering: ecAtWatering(week), points: scaled(points),
      health: E.probeHealth({ source: placement, readings: live(book, 'soil').filter(r => r.gardenId === placement.gardenId), placements: E.activePlacements(book), book, plan: eng.plan, gardenId: placement.gardenId, now })
    };
  }

  // ── placing one ──
  /** What of a standing meter goes into a draft that moves or replaces it. It stays as deep as it was, since a deep one never sets its bed's water; a new meter has a hardware ID of its own. */
  const drawn = (p, mode) => ({ mode, id: p.id, source: { gateway: p.gateway, gatewayId: p.gatewayId, channel: p.channel }, bedId: p.bedId, ft: p.fromTopFt ?? null, away: p.distanceTapeIn ?? '', depth: p.depthIn ?? '', hardware: mode === 'replace' ? '' : p.probeId || '' });
  const bedOf = (eng, id) => eng.plan.beds.find(b => b.id === id && b.active !== false) || null;
  /** A draft whose meter becomes another one: a meter that stands brings its own depth and hardware ID, and they leave with it. A replacement stays as deep as the one it follows. */
  function taken(book, draft, source) {
    const on = standsAs(book, source), had = standsAs(book, draft.source), own = !on || (draft.mode === 'replace' && on.id === draft.id) ? '' : on.probeId || '';
    return { source, depth: draft.mode === 'replace' ? draft.depth : on ? on.depthIn ?? '' : had ? '' : draft.depth, hardware: on || had ? own : draft.hardware };
  }
  /** The valves that water a bed: those that name it, and where none does the one that names no beds at all. */
  function valves(book, gardenId, bedId) {
    const { serving, unspecified } = E.zonesForBed(book.zones, gardenId, bedId);
    return serving.length ? serving : unspecified.length === 1 ? unspecified : [];
  }
  /** The book with the places of `next`, and one to go back to: those that were there stand as they were, and the new ones are taken out. */
  function kept(before, next, placed) {
    const added = Object.keys(next.probePlacements).filter(id => !before.probePlacements?.[id]);
    return { book: next, placed, undoBook: { ...next, probePlacements: { ...next.probePlacements, ...before.probePlacements }, voids: { ...before.voids, ...Object.fromEntries(added.map(id => [id, true])) } } };
  }
  /** Puts the meter of a draft in its place. One that stands somewhere else is moved from there, and its history there stays with that bed. */
  function put(eng, book, draft, { uid, now }) {
    const stamp = new Date(now).toISOString(), ctx = { plan: eng.plan, book, uid, now }, prior = draft.id ? book.probePlacements?.[draft.id] : null;
    if (draft.mode === 'spot') return E.placeAlong(book, draft.id, draft.ft, { ...ctx, now: stamp });
    const bed = bedOf(eng, draft.bedId), startAt = draft.when || stamp;
    if (!bed) throw Error('Press a bed first.');
    if (bed.l > 0 && draft.ft == null) throw Error('Press the bed at the spot where the meter goes.');
    if (!draft.source.gateway) throw Error('Say what Ecowitt calls its gateway, so its readings find it.');
    const zones = valves(book, bed.gardenId, bed.id), there = standsAs(book, draft.source);
    const { gateway, gatewayId, channel } = draft.source, input = { gateway, gatewayId, channel, probeId: draft.hardware || null, gardenId: bed.gardenId, bedId: bed.id, zoneId: (zones.find(z => z.id === draft.zoneId) || (zones.length === 1 && zones[0].beds?.length ? zones[0] : null))?.id || null,
      fromTopFt: draft.ft ?? null, fromTopAt: draft.ft == null ? null : stamp, distanceTapeIn: draft.away === '' ? null : draft.away, depthIn: draft.depth === '' ? null : draft.depth, startAt, note: draft.note || null };
    for (const p of [prior, there]) if (p && Date.parse(startAt) <= Date.parse(p.startAt)) throw Error(`${nameOf(book, p)} went in later than that. Choose a time after it did.`);
    if (draft.mode === 'replace' && prior.endAt == null) {
      if (E.sameProbeSource(prior, draft.source)) {
        const done = E.relinkChannel(book, { ...input, gateway: prior.gateway, gatewayId: prior.gatewayId, channel: prior.channel }, { ...ctx, confirmed: true, replaceActive: true });
        return kept(book, done.book, done.placed);
      }
      const out = E.endPlacement(book, prior.id, startAt, ctx).book;
      return kept(book, ...(done => [done.book, done.placed])(put(eng, out, { ...draft, mode: 'place', id: '' }, { uid, now })));
    }
    if (there?.bedId === bed.id && there.fromTopFt === input.fromTopFt) throw Error(`${nameOf(book, there)} stands there already. Press where it goes now.`);
    const done = there ? E.moveProbe(book, there.id, input, ctx) : E.placeProbe(book, input, { ...ctx, allowReuse: true });
    return kept(book, done.book, done.placed);
  }
  /** It came out of the ground: its history ends there, and stays with the bed. */
  const takeOut = (book, id, { at, now }) => E.endPlacement(book, id, at || new Date(now).toISOString(), { now });

  const api = { DAY, standing, standsAs, nameOf, numberOf, modelOf, sources, gateways, clashing, readings, ofPlacement, heard, stretches, lossOf, daysTo, warmest, ecAtWatering, hourIn, look, valves, bedOf, drawn, taken, put, takeOut };
  if (node) module.exports = api;
  else root.LRFSoilMeter = api;
})(typeof window === 'undefined' ? globalThis : window);

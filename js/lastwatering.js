/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* What a zone's last watering did at its soil meter: the run as its clock or the grower reported it, the reading before it, the highest one after,
 * and how the bed then dried beside what the approved week had counted on.
 * Pure rules only: no screen, and nothing saved here. It changes no minutes.
 *
 * A rise is claimed only where a reading stands on both sides of the run and nothing else can have wetted the soil: rain that is not known is not taken for a dry day. An approval or a silent meter
 * is never taken for water in the ground. The meter reads one spot, so nothing here is said of the whole bed. */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const E = node ? require('./equipment.js') : root.LRFEquipment;
  const F = node ? require('./farmcore.js') : root.LRFCore;
  const W = node ? require('./waterfeed.js') : root.LRFWaterFeed;
  const A = node ? require('./advicelog.js') : root.LRFAdviceLog;
  const M = node ? require('./soilmeter.js') : root.LRFSoilMeter;

  const HOUR = 3600000, DAY = 24 * HOUR;
  const BACK = 7 * DAY;          // a run older than this says little of the week in hand
  const NEAR = 2 * HOUR;         // a reading this near a run stands for the soil just before it, or just after
  const LEAD = 3 * HOUR, TAIL = 6 * HOUR;   // how much of the day is shown on each side of a run
  const PULSES = 3;              // a zone that runs more often than this in a day waters in pulses, and one of them tells nothing by itself
  const RAIN = 0.05;             // inches of rain that a meter can feel
  const DAWN = 6, DUSK = 20;     // the hours between which a crop drinks, most of it at midday

  const finite = v => typeof v === 'number' && Number.isFinite(v);
  /** The share of a day's use that is behind at an hour of it. */
  const drunk = hour => (1 - Math.cos(Math.PI * Math.min(1, Math.max(0, (hour - DAWN) / (DUSK - DAWN))))) / 2;

  /** The waterings of a zone that have ended, oldest first: { ms, end, minutes, gallons, metered, doubt }. */
  function runsOf(book, zoneId, now) {
    return W.groups(book, 'run').filter(g => g.chosen.zoneId === zoneId && (g.workConflict || g.chosen.status !== 'Skipped')).map(g => {
      const ms = Date.parse(g.chosen.at), minutes = g.elapsed ?? g.chosen.elapsed ?? null, water = W.water(g);
      return { ms, minutes, end: ms + (minutes || 0) * 60000, gallons: water.gallons, metered: water.basis === 'Metered', doubt: !!g.workConflict || g.unsettled.length > 0 };
    }).filter(r => finite(r.ms) && r.end <= now && r.ms > now - BACK).sort((a, b) => a.ms - b.ms);
  }
  /** The shallow meters of a zone's beds that are marked full and refill point: only those read in usable water. */
  function metersOf(eng, book, zone, day) {
    return M.standing(book).filter(p => E.zoneOfPlacement(p, book)?.id === zone.id && !E.isDeepMeter(p) && !E.isSteppedOut(p))
      .map(p => ({ placement: p, own: F.meterReading(p, { eng, book, date: day, sensor: null }) })).filter(m => m.own?.bands.source === 'meter');
  }
  /**
   * What the soil was counted on to hold after the run: the reading before it, the run's points, less what the approved week had the crop drink
   * by each hour. Null where that week, its forecast for the day, or the water of the run is not known.
   */
  function countedOn({ before, run, hours, hourOf, soil, forecast }) {
    const use = finite(forecast?.etcIn) ? forecast.etcIn : finite(forecast?.et0In) && finite(soil?.kc) ? forecast.et0In * soil.kc : null;
    if (!before || use === null || !finite(run.minutes) || !(soil?.tawIn > 0) || !(soil.perMinute > 0)) return null;
    const from = drunk(hourOf(before.ms)), top = run.minutes * soil.perMinute;
    return ms => {
      const ran = run.end > run.ms ? Math.min(1, Math.max(0, (ms - run.ms) / (run.end - run.ms))) : ms >= run.ms ? 1 : 0;
      return Math.max(0, Math.min(100, before.pct + top * ran) - (drunk(hourOf(ms)) - from) * use / soil.tawIn * 100);
    };
  }
  /** The rain of every farm day that a stretch of time touches: 'dry', 'unknown', or the wettest of the days a meter can have felt, as { day, inches }. */
  function rainOver(from, to, farmDay, rainOn) {
    const days = new Set([farmDay(to)]);
    for (let ms = from; ms < to; ms += HOUR) days.add(farmDay(ms));
    const fell = [...days].map(day => ({ day, inches: rainOn(day) })), known = fell.filter(d => finite(d.inches)), wettest = known.reduce((top, d) => (top && top.inches >= d.inches ? top : d), null);
    return wettest?.inches > RAIN ? wettest : known.length < fell.length ? 'unknown' : 'dry';
  }
  /**
   * A zone's last watering, or null where it has no marked meter or no run in the last week. soil: { tawIn, kc, perMinute, refill } as the week
   * was worked out (js/farmweek.js). rainOn: the inches that fell on a day, 0 under cover, or null where that is not known.
   *   state     'read': a reading on both sides. 'silent': none after it. 'early': none after it yet, and it ended less than two hours ago.
   *             'unread': none before it. 'rain': rain fell on a day between those readings. 'unsure': a reading on both sides, and that rain is not known.
   *             'doubt': its reports don't agree
   *   run       { ms, minutes, gallons, metered, approved: the minutes a run was approved for, or null }
   *   rain      { day, inches } on state 'rain' alone
   *   gain      whole points of usable water between before and after, as both are shown, on state 'read' alone
   *   dry       no rain is known or feared in what is shown, so the forecast can stand beside it
   *   points    the day's readings; expected: [[ms, points]], or null, as it counts no rain;  last: { ms, pct, expected } the last reading shown
   */
  function look(eng, book, zoneId, now, { soil, rainOn = () => null } = {}) {
    const zone = book.zones?.[zoneId], runs = zone ? runsOf(book, zoneId, now) : [], raw = runs.at(-1);
    if (!raw) return null;
    const tz = E.farmTimeZone(eng.plan), day = E.farmDayOf(raw.ms, tz), hourOn = M.hourIn(tz), farmDay = ms => E.farmDayOf(ms, tz);
    if (runs.filter(r => farmDay(r.ms) === day).length > PULSES) return null;
    const from = raw.ms - LEAD, to = Math.min(raw.end + TAIL, now);
    const seen = metersOf(eng, book, zone, day).map(m => {
      const points = M.ofPlacement(book, m.placement).filter(p => p.sensor !== null && p.ms >= from && p.ms <= to).map(p => ({ ms: p.ms, pct: m.own.pctOn(p.ms, p.sensor) })).filter(p => finite(p.pct));
      const before = points.findLast(p => p.ms <= raw.ms && p.ms >= raw.ms - NEAR && !runs.some(r => r !== raw && r.end > p.ms && r.ms < raw.ms)) || null;
      const after = points.filter(p => p.ms >= raw.end && p.ms <= raw.end + NEAR).reduce((top, p) => (top && top.pct >= p.pct ? top : p), null);
      return { ...m, points, before, after };
    });
    if (!seen.length) return null;
    const mine = seen.toSorted((a, b) => (!!b.before + !!b.after) - (!!a.before + !!a.after) || (a.before?.pct ?? 101) - (b.before?.pct ?? 101))[0];   // the meter that saw it best, and of those the driest
    const { before, after, points } = mine;
    const week = A.approvalOf(book, day), approved = week?.zones[zoneId]?.minutesARun ?? null, forecast = week?.days?.find(d => d.date === day) || null;
    const rain = rainOver(before?.ms ?? raw.ms, after?.ms ?? raw.end, farmDay, rainOn), last = points.at(-1) || null;
    const state = raw.doubt ? 'doubt' : rain.inches ? 'rain' : !before ? 'unread' : after ? (rain === 'unknown' ? 'unsure' : 'read') : now - raw.end < NEAR ? 'early' : 'silent';
    const hourOf = ms => hourOn(ms) + (farmDay(ms) > day ? 24 : farmDay(ms) < day ? -24 : 0);
    const dry = !['doubt', 'rain', 'unsure'].includes(state) && !(state === 'read' && rainOver(before.ms, last.ms, farmDay, rainOn) !== 'dry');
    const way = !dry ? null : countedOn({ before, run: raw, hourOf, soil, forecast }), end = raw.end + TAIL;
    const stops = way ? [before.ms, raw.ms, raw.end, ...Array.from({ length: Math.ceil((end - before.ms) / HOUR) }, (_, i) => before.ms + (i + 1) * HOUR)].filter(ms => ms <= end).sort((a, b) => a - b) : [];
    return {
      zoneId, day, state, meter: mine.placement, bedId: mine.placement.bedId, line: mine.own.bands.refill, from, to: end, hourOf,
      run: { ms: raw.ms, end: raw.end, minutes: raw.minutes, gallons: raw.gallons, metered: raw.metered, approved }, before, after, rain: rain.inches ? rain : null, dry, gain: state === 'read' ? Math.round(after.pct) - Math.round(before.pct) : null,
      points, expected: way ? stops.map(ms => [ms, way(ms)]) : null, last: last && { ...last, expected: way && last.ms >= raw.end ? way(last.ms) : null }
    };
  }

  const api = { look, runsOf, drunk };
  if (node) module.exports = api;
  else root.LRFLastWatering = api;
})(typeof window === 'undefined' ? globalThis : window);

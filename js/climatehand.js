/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* What is worked by hand in a greenhouse (#824, #1117): the doors and the shade cloth, marked by the grower on a house's own page (js/housepage.js) and
 * said in one line on All houses. Nothing here is sent to a controller, and no door is ever supposed to have moved.
 *
 * What an open door does to cooling, gas and damp, and what the cloth takes of the light, are js/farmcore.js's (#1118), all estimates.
 *
 * The record is plan.lrfNext.houses[house].log = { [id]: { at, kind: 'door', end, far, by: 'hand' } }, far 0, 0.5 or 1: the grower's presses, every
 * one, and no guess. One key a press, so two devices keep both (js/merge.js). What the usual door day says is worked out from Setup
 * whenever it is read and never written, so a guess can never stand in the record against the grower's. Which of the two a door stands by is
 * settled in one place, LRFCore.doorContext.
 *
 * The cloth is in the same record. { at, kind: 'cloth', end: 'on' | 'off', day, by: 'hand' } says it went on or came off on a day, and
 * { at, kind: 'clothday', end, year, day, by: 'hand' } is the grower's own day for it ('MM-DD', or '' for Scout's again). The newest entry for
 * a season's end stands. A mark whose day was corrected is kept: the correction names it in `fixes`, and only the newest of the two counts
 * (LRFCore.clothMarks, the one reader of the marks). A mark that ticked a To do carries the day it was ticked on before ('' for none) as
 * `was`, for Undo. Scout's days are js/farmcore.js's clothDays(), from last season's record; they are kept nowhere.
 *
 * start(view): { doors(house), cloth(house), lines(house, host, go), open(house) }: what there is to say and to press, drawn by js/housepage.js, and the line
 * on All houses. view: App, saved() (plan.lrfNext.houses), write(houses, label),
 * record(id) (js/housecontrols.js), name(house), wind() ({ gust } or null), low() ({ v } or null), high() (today's high outside, or
 * null), ahead(ms) ({ high, low, gust } as they stand for that time), ask(path) (the greenhouse service), redraw().
 * And for the figures: live(id) (the house as read) and outside() (the outside now).
 */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const Core = () => (node ? require('./farmcore.js') : root.LRFCore);
  const KEPT = 500;   // presses a door, the newest: about two seasons of them. By door, so that one never pushes out the other's last word. As many of each kind for the cloth
  const GUST = 35, COLD = 40;
  const FAR = [[0, 'Shut'], [0.5, 'Half'], [1, 'Open']];
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);

  const day = ms => { const d = new Date(ms); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const atHour = (ms, h, back = 0) => { const d = new Date(ms); d.setDate(d.getDate() - back); d.setHours(Math.floor(h), Math.round((h % 1) * 60), 0, 0); return d.getTime(); };

  /** The doors a house has, by end: two where Setup counts two, else the one at the south. */
  const endsOf = r => (r && r.gear && r.gear.doors && r.gear.doors.n === 1 ? ['south'] : ['north', 'south']);
  const netted = r => !!(r && r.gear && r.gear.net && r.gear.net.by !== 'none');
  const sized = r => { const d = r && r.gear && r.gear.doors; return !!d && Number.isFinite(d.wide) && Number.isFinite(d.high); };

  /** The presses in the record that can be read, each with its id, the newest first. Two in one instant: the wider open. */
  const pressesOf = log => Object.entries(isObj(log) ? log : {}).filter(([, c]) => isObj(c) && c.kind === 'door' && c.by === 'hand' && Number.isFinite(Date.parse(c.at)) && FAR.some(f => f[0] === c.far))
    .map(([id, c]) => ({ end: c.end, far: c.far, at: Date.parse(c.at), id })).sort((a, b) => b.at - a.at || b.far - a.far || (a.id < b.id ? 1 : -1));

  /** The last change the usual door day makes to a door by `now`: { at, far }, or null where it says nothing. It opens on a day known to be
   * over its heat, and its shut hour comes every day. In its open hours, on a day not known to be warm or cool, it says nothing. */
  function usualSays(usual, end, now, high, known) {
    if (!usual || usual.set !== true || !(usual.c > usual.o) || (usual.which !== 'Both' && String(usual.which).toLowerCase() !== end)) return null;
    const open = atHour(now, usual.o), shut = atHour(now, usual.c);
    if (now >= shut) return { at: shut, far: 0 };
    if (now < open) return { at: atHour(now, usual.c, 1), far: 0 };
    if (high > usual.t) return { at: open, far: usual.far === 'Half' ? 0.5 : 1 };
    return known && Number.isFinite(high) ? { at: atHour(now, usual.c, 1), far: 0 } : null;
  }

  /** Each door as it stands, by the farm model's rule (LRFCore.doorContext). record: the house as Setup has it; log: its record; high, low,
   * gust: today's high and tonight's low outside and the strongest gust of the next day, each null where it is not known. */
  function read(record, log, { now, high, low, gust }) {
    const ends = endsOf(record), presses = pressesOf(log), known = Number.isFinite(low) && Number.isFinite(gust), changes = [];
    const windy = Number.isFinite(gust) && gust >= GUST, cold = Number.isFinite(low) && low < COLD;
    for (const end of ends) {
      const hand = presses.find(c => c.end === end), usual = usualSays(record.gear && record.gear.usual, end, now, high, known);
      if (hand) changes.push({ ...hand, at: Math.min(hand.at, now), house: record.id, source: 'manual' });   // another device's clock may run ahead
      if (usual) changes.push({ ...usual, end, house: record.id, source: 'schedule' });
    }
    const context = Core().doorContext({ house: record.id, ends, at: now, windWarning: windy, lowF: cold ? low : undefined, forecast: known, changes });
    const doors = context.states.map(s => ({ end: s.end, known: s.open !== null, far: s.open === null ? 0 : s.far, by: s.source === 'manual' ? 'hand' : s.source ? 'usual' : '', since: s.since, id: s.id, counted: !!s.override }));
    return { doors, known: doors.some(d => d.known), open: doors.filter(d => d.far > 0).map(d => d.end), held: doors.filter(d => d.counted).map(d => d.end), windy, cold };
  }

  /** The doors as they stood, or as they will stand, at time t. A press made after t is no part of a time already gone; for a time ahead
   * every press stands. cond: { high, low, gust } as read() takes them, for that time's own day and night, each null where not known. */
  function readAt(record, log, t, now, cond) {
    const then = t < now ? Object.fromEntries(Object.entries(isObj(log) ? log : {}).filter(([, c]) => !(isObj(c) && c.kind === 'door' && Date.parse(c.at) > t))) : log;
    return read(record, then, { ...cond, now: t });
  }

  /** The doors in one forecast hour, for the estimate of the air inside: { air, size, therms }, or null where there are no doors here or
   * nothing is marked. row: { ms, windMph, windDir }. */
  function doorHour(record, log, row, now, cond) {
    if (!record || !record.gear || !record.gear.doors || netted(record)) return null;
    const s = readAt(record, log, row.ms, now, cond);
    const air = Core().doorAir({ doors: s.doors, wide: record.gear.doors.wide, high: record.gear.doors.high, windMph: row.windMph, windDir: row.windDir });
    return air && { air, size: record.gear.house, therms: record.gas && record.gas.thermsPerHour };
  }

  /** The lowest outside of one night, { ms, v }, or null where the forecast does not reach its morning. points: [{ ms, v }], hourly;
   * set, rise: that night's sunset and sunrise. It runs to an hour past sunrise. whole: the whole night from sunset, as the doors are
   * judged; else what is left of it at `now`, the hour under way included. */
  function nightLow(points, { now, set, rise, whole }) {
    const from = Math.max(whole ? 0 : now - 36e5, set || 0), pts = points.filter(p => p.ms >= from && p.ms <= rise + 36e5);
    return pts.some(p => p.ms >= rise - 36e5) ? pts.reduce((x, p) => (p.v < x.v ? p : x)) : null;
  }

  const names = (list, all) => (list.length > 1 ? 'both doors' : all === 1 ? 'the door' : `the ${list[0]} door`);
  const cap = s => s[0].toUpperCase() + s.slice(1);
  const state = f => (f === 1 ? 'open' : f ? 'half open' : 'shut');

  /** What to do about the doors, or null: only where one is marked open and wind or a cold night is forecast. */
  function advice(seen, { low, gust }) {
    if (!seen.open.length || !(seen.windy || seen.cold)) return null;
    const why = [seen.cold ? `${Math.round(low)} °F forecast tonight.` : '', seen.windy ? `Gusts to ${Math.round(gust)} mph forecast.` : ''].filter(Boolean).join(' ');
    return { ends: seen.open, say: 'Shut ' + names(seen.open, seen.doors.length), why, figure: seen.cold ? 'Gas' : 'Wind', effect: seen.cold ? 'the house can hold its heat' : 'stays out of the house' };
  }

  const thousands = v => (v < 1000 ? '0' : Math.round(v / 1000).toLocaleString('en-US') + ',000');
  /** What the doors as they stand do to the house now, in words, from LRFCore.doorAir and doorDamp: { why, figure, effect }. facts:
   * { heatOn, inF } of the house and { tempF } outside; null for what is not known. */
  function effect(air, damp, { heatOn, inF, outF }) {
    if (!air || air.state === 'unknown') return { why: 'Mark both doors to see what they do to heat, cooling and damp.', figure: '', effect: '' };
    if (air.state === 'shut') return { why: 'Shut doors add nothing to cooling, heat or damp.', figure: '', effect: '' };
    const dry = damp === 'dries' ? 'Outside air holds less water, so this is drying the house.' : damp === 'wets' ? 'Outside air holds no less water, so this is not drying the house.' : 'Whether this dries the house is not known.';
    if (air.state === 'one') return { why: `One door has no through-draft. Its heat loss is not worked out. ${dry}`, figure: '', effect: '' };
    if (!air.cfm) return { why: `${air.why === 'size' ? 'The door’s size is not said' : 'The wind is not known'}, so the air through the house is not either. ${dry}`, figure: '', effect: '' };
    const lost = heatOn ? Core().doorLost(air.cfm.mid, inF, outF) : null;
    const through = `About ${thousands(air.cfm.lo)} to ${thousands(air.cfm.hi)} cfm of wind through the house, estimated.`;
    if (lost) return { why: `${through} ${dry}`, figure: `${thousands(lost)} Btu/h`, effect: 'of heat going out, estimated' };
    return { why: `${through} ${dry}`, figure: `${thousands(air.cfm.mid)} cfm`, effect: 'through the house, estimated' };
  }

  /** The doors in a few words, for All houses. */
  function words(seen) {
    const d = seen.doors;
    if (d.length === 1) return `Door: ${d[0].known ? state(d[0].far) : 'not marked'}`;
    if (d.every(x => x.known && x.far === d[0].far)) return 'Doors: both ' + state(d[0].far);
    return 'Doors: ' + d.map(x => `${x.end} ${x.known ? state(x.far) : 'not marked'}`).join(', ');
  }

  /** The record with a press in it, after every press on that door it holds. The newest KEPT of each door stay. */
  function pressed(log, end, far, now, id) {
    const before = pressesOf(log).filter(c => c.end === end), out = { ...(isObj(log) ? log : {}) };
    out[id] = { at: new Date(before.length ? Math.max(now, before[0].at + 1) : now).toISOString(), kind: 'door', end, far, by: 'hand' };
    for (const c of before.slice(KEPT - 1)) delete out[c.id];
    return out;
  }

  // ───────────────────────────── the shade cloth (#1117) ─────────────────────────────
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const SEASON_OVER = '11-12';   // after it, what is planned is next year's (js/climateseason.js ends a season here)
  const word = md => MONTHS[Number(md.slice(0, 2)) - 1] + ' ' + Number(md.slice(3));
  const short = md => MON[Number(md.slice(0, 2)) - 1] + ' ' + Number(md.slice(3));
  const isDate = v => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v);
  const apart = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 864e5);

  const clothRows = (log, kind) => Object.entries(isObj(log) ? log : {}).filter(([, c]) => isObj(c) && c.kind === kind && (c.end === 'on' || c.end === 'off') && Number.isFinite(Date.parse(c.at)) &&
    (kind === 'cloth' ? isDate(c.day) : Number.isInteger(c.year) && typeof c.day === 'string')).map(([id, c]) => ({ ...c, id })).sort((a, b) => Date.parse(a.at) - Date.parse(b.at) || (a.id < b.id ? -1 : 1));

  /** How the cloth stands on a day ('2027-07-02') by the marks that stand (LRFCore.clothMarks): the season being looked at, whether the
   * cloth is on, and the grower's own days for it. `on` and `off` are the marks the season's line shows: `off` is null while the cloth is on, though
   * it came off once before; `since` is that day then, or ''. A cloth never marked off stays on into the next year. */
  function clothRead(log, today) {
    const marks = Core().clothMarks(log), last = marks.at(-1), isOn = !!last && last.end === 'on';
    const year = isOn ? last.season : Number(today.slice(0, 4)) + (today.slice(5) > SEASON_OVER ? 1 : 0);
    const season = marks.filter(m => m.season === year), on = season.findLast(m => m.end === 'on') || null, before = on && season[season.indexOf(on) - 1];
    const own = end => clothRows(log, 'clothday').filter(c => c.end === end && c.year === year).at(-1)?.day || '';
    return { year, isOn, on, off: isOn ? null : season.findLast(m => m.end === 'off') || null, since: before && before.end === 'off' ? before.day : '', own: { on: own('on'), off: own('off') }, latest: clothRows(log, 'cloth').at(-1) || null };
  }
  const dayOn = (d, k) => day(new Date(d + 'T12:00:00').getTime() + k * 864e5);
  /** What the calendar behind a day on the line changes: { mark, value, min, max }. `mark` is the mark that day shows, or null where it is
   * a day planned. A mark is moved between the marks beside it and never past today; a planned day keeps clear of the other end. */
  function clothEdit(read, scout, end, today) {
    const y = read.year, mark = read[end], at = md => md && `${y}-${md}`, least = (a, b) => (a < b ? a : b), most = (a, b) => (a > b ? a : b);
    if (mark) {
      const min = end === 'on' ? most(read.since, `${y}-04-01`) : read.on ? read.on.day : `${y}-04-01`, max = end === 'on' ? least(read.off ? read.off.day : `${y}-11-30`, today) : today;
      return { mark, value: mark.day, min: least(min, mark.day), max: most(max, mark.day) };
    }
    const other = end === 'on' ? at(planned(read, scout, 'off')) : read.on ? read.on.day : at(planned(read, scout, 'on'));
    return { mark: null, value: at(planned(read, scout, end)), min: end === 'off' && other ? dayOn(other, 1) : `${y}-04-01`, max: end === 'on' && other ? dayOn(other, -1) : `${y}-11-30` };
  }
  /** The grower's day where one was picked, else Scout's; '' where there is neither. */
  const planned = (read, scout, end) => read.own[end] || (scout && scout[end]) || '';

  /** The cloth in words: { say, why, late, done }. scout: clothDays() of last season's record, or null; none: why there is no record. */
  function clothSays(read, scout, today, none) {
    const was = read.year - 1, on = planned(read, scout, 'on'), off = planned(read, scout, 'off'), has = !!(scout && scout.on);
    const scouts = end => (has ? ` Scout said ${word(scout[end])}.` : '');
    const noDays = has ? '' : ' ' + (none || (scout && scout.why === 'no-hot-week' ? `No week of ${was} had 12 hours over 90 °F here.` : scout ? `The ${was} record has no hours over 90 °F for this house.` : `No record of the ${was} season to work from yet.`));
    if (read.on && !read.isOn) return { say: read.off ? `The cloth came off ${word(read.off.day.slice(5))}` : 'The cloth is off', why: has ? `Scout works next year’s days out from ${read.year}’s record.` : noDays.trim(), done: true };
    if (read.isOn) {
      const since = `On since ${word(read.on.day.slice(5))}.`, due = off && `${read.year}-${off}`;
      if (due && today > due) {
        const n = apart(due, today), past = `${n} ${n === 1 ? 'day' : 'days'} past `;
        return { say: 'Take the cloth off now', why: read.own.off ? `${past}your day, ${word(off)}.${scouts('off')}` : `${past}${word(off)}. The hot weeks are over and it only costs light.`, late: true };
      }
      if (!off) return { say: 'The cloth is on', why: since + noDays };
      return { say: `Take the cloth off about ${word(off)}`, why: `${since} ${read.own.off ? 'Your day.' + scouts('off') : `The days come from ${was}’s hours over 90 °F.`}` };
    }
    if (!on || !off) return { say: 'Scout has no days for the cloth', why: noDays.trim() };
    const day = `${read.year}-${on}`, end = `${read.year}-${off}`, mine = read.own.on || read.own.off;
    if (today >= day && today < end) return { say: 'Put the cloth on now', why: read.own.on ? `Your day was ${word(on)}.${scouts('on')}` : `The hot weeks began ${word(on)} in ${was}.`, late: true };
    if (today >= end) return { say: 'No cloth marked this year', why: `${mine ? 'Your days were' : 'Scout’s days were'} ${word(on)} to ${word(off)}.` };
    return { say: `Put the cloth on ${word(on)}, off ${word(off)}`, why: mine ? `Your days.${has ? ` Scout said ${word(scout.on)} and ${word(scout.off)}.` : ''}` : `From the first to the last week of ${was} with 12 or more hours over 90 °F.` };
  }

  /** The record with an entry of the cloth's in it, after those of its kind and end it holds; of those the newest KEPT stay. */
  function clothPut(log, entry, at, id) {
    const before = clothRows(log, entry.kind), same = before.filter(c => c.end === entry.end), out = { ...(isObj(log) ? log : {}) };
    out[id] = { at: new Date(before.length ? Math.max(at, Date.parse(before.at(-1).at) + 1) : at).toISOString(), ...entry, by: 'hand' };
    const old = same.slice(0, Math.max(0, same.length - KEPT + 1)), named = new Set([entry, ...same.slice(old.length)].map(c => c.fixes));
    for (const c of old) if (!named.has(c.id)) delete out[c.id];   // a mark that a kept correction names stays: it says when the cloth was marked
    return out;
  }
  /** more: { fixes: the first id of the mark whose day this corrects, was: the day its To do was ticked before, '' for none }. */
  const clothMark = (log, end, date, at, id, more = {}) => clothPut(log, { kind: 'cloth', end, day: date, ...more }, at, id);
  const clothOwn = (log, end, year, md, at, id) => clothPut(log, { kind: 'clothday', end, year, day: md }, at, id);

  const Walk = () => (node ? require('./walklog.js') : root.LRFWalkLog);
  const todoId = (house, year, end) => `cloth-${year}-${house}-${end}`;
  const todoOf = (book, id) => Walk().tasks(book || {}).find(t => t.id === id);
  /** The book with the two To dos of a season on it, each on its day. */
  function clothTodos(book, house, name, year, on, off, today, stamp) {
    let next = book || {};
    for (const [end, md, text] of [['on', on, `Put the shade cloth on ${name}`], ['off', off, `Take the shade cloth off ${name}`]]) next = Walk().task(next, { id: todoId(house, year, end), text, due: `${year}-${md}`, date: today, at: stamp });
    return next;
  }
  /** The book with one of them ticked on a day, unticked (date null), or as it was where there is no such To do. */
  const clothTick = (book, house, year, end, date, stamp) => (todoOf(book, todoId(house, year, end)) ? Walk().tick(book, todoId(house, year, end), date, stamp) : book);

  // ───────────────────────────── on the page ─────────────────────────────
  const nb = s => s.replace(/(\d) (°F|am|pm|mph)/g, '$1\u00a0$2').replace(/(January|February|March|April|May|June|July|August|September|October|November|December) (\d)/g, '$1\u00a0$2');
  const clock = ms => { const d = new Date(ms), h = d.getHours(), m = d.getMinutes(); return ((h + 11) % 12 + 1) + (m ? ':' + String(m).padStart(2, '0') : '') + (h < 12 ? ' am' : ' pm'); };
  const since = (d, now) => (!d.known ? 'not marked' : `${d.by === 'hand' ? 'you' : 'usual day'}, ${day(d.since) === day(now) ? clock(d.since) : MON[new Date(d.since).getMonth()] + ' ' + new Date(d.since).getDate()}`);

  const ARCH = 'M3 20V10C5 6 8 4 12 3C16 4 19 6 21 10V20M3 20H21';
  const eqIcon = open => `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" class="cl-ico"><path d="${ARCH}${open ? 'M8 20V11H5.5M16 20V11H18.5' : 'M8 20V11H16V20M12 11V20'}"/></svg>`;
  const clothIcon = `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" class="cl-ico"><path d="${ARCH}H3"/><path d="M14 5.2C17 6.5 19 8.5 19.7 11.5" style="stroke-width:4"/></svg>`;
  /* the season line runs May 20 to September 25; a day outside it stands at its end */
  const AX = ['05-20', '09-25'], at = md => Math.max(0, Math.min(1, apart('2001-' + AX[0], '2001-' + md) / apart('2001-' + AX[0], '2001-' + AX[1])));
  /** A clear July day's light by the hour, and in gray what the cloth takes of it. */
  function curve(course) {
    const smooth = course.filter(q => q[0] >= 5.5 && q[0] <= 20).map(q => {
      const near = course.filter(r => Math.abs(r[0] - q[0]) <= 0.75);
      return [q[0], near.reduce((n, r) => n + r[1], 0) / 7, near.reduce((n, r) => n + r[2], 0) / 7];
    });
    const w = 360, h = 112, B = 20, top = Math.max(...smooth.map(v => v[1])), x = q => (q - 5.5) / 14.5 * w, y = v => h - B - v / top * (h - B - 6);
    const p = i => smooth.map((v, j) => (j ? 'L' : 'M') + x(v[0]).toFixed(1) + ' ' + y(v[i]).toFixed(1)).join('');
    return `<svg class="np-hs-curve" viewBox="0 0 ${w} ${h}" role="img" aria-label="Light on the crop through a clear July day. Gray is what the cloth takes"><path d="${p(2)}L${w} ${h - B}L0 ${h - B}Z" fill="#f8ecc9"/><path d="${p(1)}${[...smooth].reverse().map(v => 'L' + x(v[0]).toFixed(1) + ' ' + y(v[2]).toFixed(1)).join('')}Z" fill="#a9b5ae"/><path d="${p(2)}" fill="none" stroke="#c98a0b" stroke-width="2.5"/><path d="M0 ${h - B}H${w}" stroke="currentColor" stroke-opacity=".2"/>${[7, 10, 13, 16, 19].map(q => `<text x="${x(q)}" y="${h - 4}" font-size="13" text-anchor="middle">${q === 13 ? '1 pm' : q > 12 ? q - 12 + ' pm' : q + ' am'}</text>`).join('')}</svg>`;
  }
  const PLANT = 'M-7 0C-7 -22 -4 -34 0 -42C4 -34 7 -22 7 0Z';

  /** A doorway with its leaf or leaves, --o of the way open. to: how far the arrows ask it to go, where they do. */
  function picture(leaves, o, to, green) {
    const W = 36.8, arrow = (x, left) => `<path class="np-hs-arrow" d="M${x + (left ? 9 : -9)} 52H${x + (left ? -9 : 9)}M${x + (left ? -3 : 3)} 46L${x + (left ? -9 : 9)} 52L${x + (left ? -3 : 3)} 58"/>`;
    const leaf = s => {
      const x = s < 0 ? 80 - W : 80;
      return `<g class="np-hs-leaf" data-side="${s < 0 ? 'left' : 'right'}"><rect x="${x}" y="15" width="${W}" height="73" fill="#fbfdfc" stroke="#97a59e" stroke-width="1.2"/><path d="M${x + 6} 22H${x + W - 6}V54H${x + 6}Z" fill="#e3ebee"/><path d="M${s < 0 ? 76 : 84} 60v9" stroke="#6b7d7a" stroke-width="2" stroke-linecap="round"/>${to !== null && to !== o ? arrow(x + W / 2, to > o ? s < 0 : s > 0) : ''}</g>`;
    };
    const beyond = green ? [-24, 0, 24].map(x => `<path d="${PLANT}" transform="translate(${80 + x} 88)" fill="#4f8a5c"/>`).join('') : '<path d="M43 80H117" stroke="#b7a67f" stroke-width="3"/>';
    return `<svg viewBox="0 0 160 92" aria-hidden="true"><rect width="160" height="92" fill="#d7e1ee"/><path d="M22 0V88M138 0V88" stroke="#b4c2d2"/><rect y="80" width="160" height="8" fill="#c98f4a"/><rect x="43.2" y="15" width="73.6" height="73" fill="${green ? '#86ad8c' : '#cdbf9f'}"/>${beyond}${leaves > 1 ? leaf(-1) + leaf(1) : leaf(-1) + `<rect x="80" y="15" width="${W}" height="73" fill="#fbfdfc" stroke="#97a59e" stroke-width="1.2"/>`}<path d="M4 12H156" stroke="#7c8a86" stroke-width="3" stroke-linecap="round"/><rect y="88" width="160" height="4" fill="#e2cf9f"/></svg>`;
  }

  function start(view) {
    const { App } = view;
    const mine = new Set(), seasons = {};   // mine: the door presses made on this page, which Undo takes back
    const now = () => Date.now();
    const logOf = id => (((view.saved() || {})[id]) || {}).log;
    const outside = () => ({ now: now(), high: view.high(), low: (view.low() || {}).v, gust: (view.wind() || {}).gust });
    function seen(id) {
      const r = view.record(id);
      if (!r || !r.gear || !r.gear.doors) return null;
      const at = outside();
      return { r, at, net: netted(r), ...read(r, logOf(id), at) };
    }
    const put = (id, log, label) => {
      const all = view.saved() || {};
      return view.write({ ...all, [id]: { ...all[id], log } }, label);
    };
    /** A press: always kept, also where the usual day says the same, for only a press stands against the usual day. */
    function mark(id, end, far) {
      const s = seen(id);
      if (!s || s.net || !s.doors.some(x => x.end === end)) return;
      const key = 'h' + now().toString(36) + Math.random().toString(36).slice(2, 6);
      mine.add(key);
      put(id, pressed(logOf(id), end, far, now(), key), `${view.name(id)}: ${end} door ${state(far)}`);
    }
    function takeBack(id, end, key) {
      const log = { ...logOf(id) };
      delete log[key];
      put(id, log, `${view.name(id)}: ${end} door mark taken back`);
    }

    const el = (tag, cls, html) => {
      const e = document.createElement(tag);
      if (cls) e.className = cls;
      if (html) e.innerHTML = html;
      return e;
    };
    const press = (cls, word, at, run) => {
      const b = el('button', cls);
      b.type = 'button';
      b.textContent = word;
      b.dataset.at = at;
      b.addEventListener('click', run);
      return b;
    };

    const airNow = (id, s, out) => Core().doorAir({ doors: s.doors, wide: s.r.gear.doors.wide, high: s.r.gear.doors.high, windMph: out.windMph, windDir: out.windDir });
    const doorsAt = (id, row) => doorHour(view.record(id), logOf(id), row, now(), view.ahead(row.ms));
    /** A night on which the heater is on and the house stays near the outside air (LRFCore.heaterCheck), or null. */
    function heater(id) {
      const s = seen(id), now = (view.live?.(id) || {}), out = (view.outside?.() || {});
      return s && !s.net ? Core().heaterCheck({ heatOn: now.heatOn, night: now.night, inF: now.inF, setF: now.setF, outF: out.tempF, doors: s.doors }) : null;
    }

    // ── the cloth on the page ──
    const today = () => day(now());
    /** Scout's days for a house's season, from the year before it: { scout, none }. Asked of the service once, and again after a failure. */
    function season(id, year) {
      const key = id + year, kept = seasons[key];
      if (!kept || (kept.failed && now() - kept.failed > 6e5)) {
        const s = seasons[key] = { none: `Reading the ${year - 1} season…` };
        Promise.resolve().then(() => view.ask(`/houses/season?house=${id}&from=${year - 1}-05-01&to=${year - 1}-11-12`)).then(got => {
          s.scout = Core().clothDays(got && got.days);
          s.none = '';
        }).catch(error => {
          if (error && (error.status === 404 || error.status === 400)) s.none = `No record of the ${year - 1} season to work from yet.`;
          else {
            s.none = `The ${year - 1} season could not be read.`;
            s.failed = now();
          }
        }).then(() => view.redraw());
      }
      return { scout: seasons[key].scout || null, none: seasons[key].none };
    }
    /** A house's cloth as it stands, or null where Setup has none. */
    function cloth(id) {
      const r = view.record(id);
      if (!r || !r.gear || !r.gear.cloth) return null;
      const read = clothRead(logOf(id), today()), from = season(id, read.year);
      return { r, read, ...from, says: clothSays(read, from.scout, today(), from.none) };
    }
    const book = () => (App.state.plan.lrfNext || {}).waterFeed || null;
    const key = () => 'h' + now().toString(36) + Math.random().toString(36).slice(2, 6);
    /** The cloth's record and its To dos, written in one step, so that one Undo takes back both. */
    function save(id, log, todos, label) {
      const all = view.saved() || {}, ops = [];
      if (log) ops.push({ kind: 'own', key: 'houses', before: all, after: { ...all, [id]: { ...all[id], log } } });
      if (todos && todos !== book()) ops.push({ kind: 'own', key: 'waterFeed', before: book(), after: todos });
      if (ops.length) App.commit(label, ops, { unchecked: true });
    }
    const stamp = () => new Date(now()).toISOString();
    /** The cloth put on or taken off on a day; with `mark`, that mark moved to the day. */
    function clothDone(id, end, date, mark) {
      const k = key(), at = now(), fixes = mark ? { fixes: mark.first } : {}, put = more => clothMark(logOf(id), end, date, at, k, { ...fixes, ...more });
      const year = Core().clothMarks(put()).find(m => m.id === k).season, todo = todoOf(book(), todoId(id, year, end));
      const log = put(todo ? { was: todo.done || '' } : {});
      save(id, log, clothTick(book(), id, year, end, date, stamp()), `${view.name(id)}: cloth ${end === 'on' ? 'put on' : 'taken off'}`);
    }
    /** The last mark taken back, and its To do ticked or not as it was before it. */
    function clothBack(id) {
      const { latest } = clothRead(logOf(id), today()), m = latest && Core().clothMarks(logOf(id)).find(x => x.id === latest.id);
      if (!m) return;
      const log = { ...logOf(id) };
      delete log[m.id];
      save(id, log, m.was === undefined ? null : clothTick(book(), id, m.season, m.end, m.was || null, stamp()), `${view.name(id)}: cloth mark taken back`);
    }
    /** The grower's own day, or '' for Scout's again; a To do already there moves with it. */
    function clothDay(id, ends, year, scout) {
      let log = logOf(id), todos = book();
      for (const [end, md] of Object.entries(ends)) {
        log = clothOwn(log, end, year, md, now(), key());
        const t = todoOf(todos, todoId(id, year, end)), due = md || (scout && scout[end]);
        if (t && !t.done && due) todos = Walk().task(todos, { id: t.id, due: `${year}-${due}`, at: stamp() });
      }
      save(id, log, todos, `${view.name(id)}: cloth day`);
    }
    const addTodos = (id, c) => save(id, null, clothTodos(book(), id, view.name(id), c.read.year, planned(c.read, c.scout, 'on'), planned(c.read, c.scout, 'off'), today(), stamp()), `${view.name(id)}: cloth days on To do`);
    function dropTodos(id, year) {
      let next = book();
      for (const end of ['on', 'off']) next = Walk().removeTask(next, todoId(id, year, end));
      save(id, null, next, `${view.name(id)}: cloth days off To do`);
    }

    /** What picking a day would mean, for the calendar. */
    function tell(c, end, date) {
      const { scout, read } = c, md = date.slice(5), out = [];
      if (!scout || !scout.on) return [el('p', '', word(md))];
      const d = apart(`${read.year}-${scout[end]}`, date), n = Math.abs(d);
      const hours = Math.round(Object.entries(scout.hours).filter(([h]) => (end === 'on' ? h < md : h >= md)).reduce((sum, [, v]) => sum + v, 0));
      const head = el('p');
      head.appendChild(el('b')).textContent = d ? `${n} ${n === 1 ? 'day' : 'days'} ${d < 0 ? 'before' : 'after'} Scout’s` : 'Scout’s day';
      out.push(head, el('p', '', nb(`${hours} hours over 90 °F came ${end === 'on' ? 'before' : 'after'} it in ${read.year - 1}`)));
      return out;
    }
    function calendar(id, c, end, from) {
      const { read, scout } = c, { mark, ...days } = clothEdit(read, scout, end, today());
      root.LRFCard.pickDay(from, { title: end === 'on' ? (mark ? 'Put on' : 'Put the cloth on') : (mark ? 'Came off' : 'Take the cloth off'), sub: view.name(id), ...days, hook: 'cloth-cal', says: date => tell(c, end, date),
        pick: date => {
          if (!mark) clothDay(id, { [end]: scout && date.slice(5) === scout[end] ? '' : date.slice(5) }, read.year, scout);
          else if (date !== mark.day) clothDone(id, end, date, mark);
        } });
    }

    const lit = g => [g.house.wide, g.house.long, g.cloth.wide, g.cloth.long, g.cloth.op].every(Number.isFinite) && !!g.cloth.side;
    /** The two days of a cloth's season, for its line: { on, off, year, now, was }, each a place from 0 to 1 along it (now -1 out of season), or null with no days. */
    function seasonOf(id, c) {
      const { read, scout, r } = c, t = today(), end = way => {
        const md = read[way] ? read[way].day.slice(5) : planned(read, scout, way);
        return md && { end: way, at: at(md), day: short(md), words: `${way === 'on' ? 'Put on' : 'Take off'} ${word(md)}`, did: !!read[way], press: from => calendar(id, c, way, from) };
      };
      const on = end('on'), off = end('off'), was = r.cloth2026;
      return on && off ? { on, off, now: t.startsWith(read.year + '-') && t.slice(5) >= '04-01' && t.slice(5) <= '11-30' ? at(t.slice(5)) : -1, was: was && read.year === 2027 ? at(was.on) : null } : null;
    }
    /** Why the cloth's days are what they are: { course, says }. course: the light on the crop through a clear July day, with the cloth and without. */
    function clothWhy(id, c) {
      const g = c.r.gear, was = c.r.cloth2026, last = c.scout && c.scout.last;
      return { course: g.house && lit(g) ? curve(Core().clothCourse(g.cloth, g.house, !!g.ridge)) : '', says: [
        was && c.read.year - 1 === 2026 && last ? `In 2026 the cloth stayed up long after it was any use: past ${word(last)} no hour went over 90 °F in ${view.name(id)}, so from then on it only cost light.` : '',
        was ? `In 2026, after it went on, mornings were ${was.cooler} °F cooler, give or take ${was.err}: too little to tell from none. Leaves and fruit may run cooler in its shade. Nothing measured that.` : '',
        'The 12 hours is a starting rule. The days come from last season alone: the forecast does not move them.'
      ].filter(Boolean).map(nb) };
    }
    /**
     * The cloth for a house's own page, or null where Setup has none: { say, why, late, isOn, keys, onTodo, days, light, seen, reasons }. keys: [{ id, words,
     * press, quiet }], what may be marked or put on To do now; light: the percent of July's light it takes; seen: what last season showed of its cooling;
     * reasons(): { course, says }.
     */
    function clothOf(id) {
      const c = cloth(id);
      if (!c) return null;
      const { read, scout, says, r } = c, t = today(), g = r.gear, keys = [], add = (name, words, press, quiet) => keys.push({ id: 'cloth.' + name, words, press, quiet: !!quiet });
      const marked = read.latest && day(Date.parse(read.latest.at)) === t, season = t.slice(5) >= '04-01' && t.slice(5) <= '11-30' && t.startsWith(read.year + '-'), on = planned(read, scout, 'on');
      const ahead = !read.on && on && planned(read, scout, 'off') && t < `${read.year}-${on}`, onTodo = !!ahead && !!todoOf(book(), todoId(id, read.year, 'on'));
      if (read.isOn) add('tookoff', 'Took it off today', () => clothDone(id, 'off', today()));
      else if (season && !(marked && read.off)) add('puton', 'Put it on today', () => clothDone(id, 'on', today()));
      if (onTodo) add('untodo', 'Undo', () => dropTodos(id, read.year), true);
      else if (ahead) add('todo', 'Put both days on To do', () => addTodos(id, c));
      if (marked) add('undo', 'Undo', () => clothBack(id), true);
      if ((read.own.on || read.own.off) && !says.done && scout && scout.on) add('scout', 'Back to Scout’s days', () => clothDay(id, { on: '', off: '' }, read.year, scout), true);
      return { say: nb(says.say), why: nb(says.why), late: !!says.late, isOn: read.isOn, keys, onTodo, days: seasonOf(id, c), light: g.house && lit(g) ? Core().clothLight(g.cloth, g.house, !!g.ridge) : null,
        seen: r.cloth2026 ? 'No cooling of the air seen in 2026' : '', reasons: () => clothWhy(id, c) };
    }

    /**
     * The doors for a house's own page, or null where none is written down: { say, why, warn, figure, effect, leaves, green, rows, ask }. A house with a net, or
     * with a door nobody has measured (ask), has no rows. rows: [{ end, name, known, far, since, to, set(far), undo }]; to: how far it is asked to stand, or null.
     */
    function doorsOf(id) {
      const s = seen(id);
      if (!s) return null;
      if (s.net) return { say: 'The doors stay shut', why: 'This house has a bug net.', rows: [] };
      if (!sized(s.r)) return { say: 'Its door is not measured yet', why: 'With its size and how it opens, you can mark it here.', rows: [], ask: true };
      const tip = advice(s, s.at), one = s.doors.length === 1;
      let say, why = '';
      if (tip) ({ say, why } = tip);
      else if (s.held.length) { say = 'The usual door day counts as shut'; why = s.windy ? `Gusts to ${Math.round(s.at.gust)} mph forecast.` : `${Math.round(s.at.low)} °F forecast tonight.`; }
      else if (!s.known) { say = one ? 'The door is not marked' : 'The doors are not marked'; why = one ? 'Press it when you open or shut it.' : 'Press a door when you open or shut it.'; }
      else say = words(s).replace(/^(Doors?): (.*)$/, (m, w, rest) => cap(rest.startsWith('both') ? rest.replace('both', 'both doors') : one ? 'door ' + rest : rest));
      // what they do now (#1118): the air through, what it carries out, whether it dries, and a heater night that needs a look
      const now = (view.live?.(id) || {}), out = (view.outside?.() || {}), eff = effect(airNow(id, s, out), Core().doorDamp({ inF: now.inF, inRh: now.inRh, outF: out.tempF, outRh: out.rh, outDewF: out.dewF }), { heatOn: now.heatOn, inF: now.inF, outF: out.tempF });
      const check = heater(id), month = new Date(s.at.now).getMonth();
      if (!tip && check) ({ say: why, action: say } = check);
      else if (!tip && !s.held.length && s.known) ({ why } = eff);
      return { say: nb(say), why: nb(why), warn: !!tip, figure: tip ? '' : eff.figure, effect: tip ? '' : eff.effect, leaves: s.r.gear.doors.kind === 'Slides' && !one ? 2 : 1, green: month > 2 && month < 10,
        rows: s.doors.map(d => ({ end: d.end, name: one ? 'Door' : cap(d.end), known: d.known, far: d.far, since: nb(since(d, s.at.now)), to: tip && tip.ends.includes(d.end) ? 0 : null,
          set: far => mark(id, d.end, far), undo: mine.has(d.id) ? () => takeBack(id, d.end, d.id) : null })) };
    }

    /** One line on a house's card under All houses: how its doors and cloth are, and what to do if anything. Nothing where nothing is known. */
    function lines(id, host, go) {
      host.querySelectorAll('.hand, .do1').forEach(e => e.remove());
      const s = seen(id), c = cloth(id), chips = [], todo = [];
      const doors = s && !s.net && s.known;
      if (doors) {
        chips.push([eqIcon(s.open.length), words(s), !!s.open.length]);
        const tip = advice(s, s.at);
        if (tip) todo.push(tip.say);
      }
      if (c && (c.read.on || c.read.off)) chips.push([clothIcon, c.read.isOn ? 'Cloth on' : 'Cloth off', c.read.isOn]);
      if (c && c.says.late) todo.push(c.says.say);
      if (chips.length) {
        const eq = host.appendChild(el('div', 'cl-eqs hand'));
        for (const [pic, text, on] of chips) {
          const b = eq.appendChild(el('button', 'cl-eq' + (on ? ' on' : ''), pic));
          b.type = 'button';
          b.append(text);
          b.addEventListener('click', e => { e.stopPropagation(); go(); });
        }
      }
      for (const say of todo) host.appendChild(el('p', 'cl-clash do1')).appendChild(press('cl-link', nb(say), 'do', e => { e.stopPropagation(); go(); }));
    }

    /** The doors marked open, in words ("the north door"), for Close up the house: what it sends shuts none of them. */
    function open(id) {
      const s = seen(id);
      return s && !s.net && s.open.length ? names(s.open, s.doors.length) : '';
    }
    return { doors: doorsOf, cloth: clothOf, lines, open, doorsAt, heater };
  }

  const api = { clothRead, clothEdit, clothSays, clothMark, clothOwn, clothTodos, clothTick, planned, endsOf, usualSays, read, readAt, doorHour, nightLow, advice, effect, words, pressed, picture, start, FAR, KEPT };
  if (node) module.exports = api; else root.LRFClimateHand = api;
})(typeof window !== 'undefined' ? window : globalThis);

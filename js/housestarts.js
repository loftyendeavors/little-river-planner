/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* What comes on when (#1373): the temperature at which each thing in a greenhouse starts, the warmest at the top, each number level with its
 * own line in a picture of the day. The picture has three zones, which say what runs: the vents open, nothing, the heater. Today's hill climbs
 * through them as far as now, and its edge takes the color of what ran. The hours still ahead show the day before, as a low mist.
 * A number is pressed and moved a degree at a time, by day or by night; what has to move with it is HC.moveStart()'s to say
 * (js/housecontrols.js), and the draft, its Send and the service's words are js/climateset.js's. Nothing is worked out or sent here.
 * The hills are the shared chart's (js/landchart.js), the parts the shared ones (js/parts.js); what only this page has is in css/page-starts.css.
 *
 * On a computer the day's numbers stand at the left of the picture and the night's at its right end. Where before dawn has a set point of its
 * own it is a picture beside it, with its numbers to read. On a phone the picture lies over a list of the numbers, for one part of the day at
 * a time: the part in force, until the other is chosen.
 *
 * The hours ahead are never a forecast: they can only be estimated for a house that is shut, and that misses a day's high by more than the
 * day before does.
 *
 * start(view) gives back { draw(host, house, room), rest(host) }: draw after every change, with the height there is for the whole of it.
 * view: SET, BOARD, houseOf(id), controls(id) (opens the vents' steps, rain, wind and drying).
 */
(function (root) {
  'use strict';
  const { h, s } = root.LRFUI, P = root.LRFParts, K = root.LRFClimateKit, HC = root.LRFHouseControls, H = root.LRFHouses, { FIELD, START, holding } = root.LRFClimateSet;
  const HOUR = 3600000, SILENT = 3 * HOUR;                // SILENT: with no reading for this long the hill is broken, and nothing is said of the hours between
  const GAP = 8;                                          // px between two rows at the least
  const MARGIN = 3;                                       // °F the scale goes on under the lowest number and over the highest
  const DAY = 0.706;                                      // the day's share of the picture; the night, in which little changes, is drawn closer
  const WIDE = { row: 54, dense: 46, names: 462, number: 242, heads: 106, nights: 114, named: 214, dawn: 128, top: 74, rows: 90, total: 176, most: 880 };   // px, as drawn at 1707 by 842
  const SLIM = { row: 58, least: 52, tall: 180, low: 132, side: 8, head: 70, hours: 30, keys: 68 };                                              // px, as drawn at 390 by 844
  const LETTER = 8.2, NOTE = { wide: 340, letter: 7.4 };  // px: a letter of a word in the picture; the widest a note stands there, and a letter of it (css/page-starts.css)
  const PLAIN = { 'Main heat': 'Heater' };                // beside "Backup heater" on its own line, one word is enough
  const deg = v => `${Math.round(v)}°`;
  const low = text => text[0].toLowerCase() + text.slice(1);
  const cap = text => text[0].toUpperCase() + text.slice(1);
  const MINUTES = 60000;
  const when = ms => K.hourText(new Date(ms));
  const phone = () => document.body.classList.contains('phone');
  const named = (el, name) => {
    el.dataset.at = name;
    return el;
  };

  // ── the equipment, 64 by 64: one outline, white metal, blue where it cools, amber where it heats, dark where it stands open ──
  const line = (d, look = 'edge') => s('path', { d, class: `np-st-${look}` });
  const metal = d => line(d, 'metal');
  const hung = () => [line('M16 11V3M48 11V3'), metal('M10 11H54a5 5 0 0 1 5 5V34a5 5 0 0 1-5 5H10a5 5 0 0 1-5-5V16a5 5 0 0 1 5-5Z'), line('M14 18.500H50M14 25H50M14 31.500H50', 'warm')];
  const round = (cx, cy, r, look) => s('circle', { cx, cy, r, class: `np-st-${look}` });
  const SIGNS = {
    ridge: () => [line('M27 18L45 33L55 13Z', 'dark'), metal('M5 60V43C6 34 19 29 27 19C35 29 48 34 49 43V60Z'), line('M27 16.500L57 9', 'flap'), line('M27 16.500L57 9', 'pane')],
    sides: () => [line('M16 34L5 54H16Z', 'dark'), metal('M16 60V34C18 25 26 21 36 13C46 21 54 25 56 34V60Z'), line('M16 34L5 55', 'flap'), line('M16 34L5 55', 'pane')],
    louvers: () => [metal('M11 5H53a6 6 0 0 1 6 6V53a6 6 0 0 1-6 6H11a6 6 0 0 1-6-6V11a6 6 0 0 1 6-6Z'), line('M12 12H52V52H12Z', 'dark'), ...[0, 13.2, 26.4].map(y => line(`M12 ${13 + y}H52V${15.5 + y}L47.500 ${22 + y}H16.500L12 ${15.5 + y}Z`, 'blade'))],
    heater: () => [hung(), line('M17 46c-4 4 4 7 0 11.500M32 46c-4 4 4 7 0 11.500M47 46c-4 4 4 7 0 11.500', 'warm')],
    backup: () => [hung(), round(44, 45, 18, 'gap'), round(44, 45, 13.5, 'metal'), line('M44 45l5-6.500'), round(44, 45, 2.8, 'solid')],
    boiler: () => [line('M22 12V4M42 12V4M17 57v3M47 57v3'), metal('M17 11H47a5 5 0 0 1 5 5V52a5 5 0 0 1-5 5H17a5 5 0 0 1-5-5V16a5 5 0 0 1 5-5Z'), round(32, 23, 6.5, 'metal'), line('M32 23l2.500-3'), line('M19.500 36H44.500V50H19.500Z', 'dark'), line('M32 37.500c.8 3.200 5 4.300 5 8.200a5 4.300 0 0 1-10 0c0-2 1.100-3 2-4.100.7 1 1.200 1.300 1.800 1.500-.2-2.200 0-4 1.200-5.600Z', 'flame')],
    fan: () => [line('M11 7H53a4 4 0 0 1 4 4V53a4 4 0 0 1-4 4H11a4 4 0 0 1-4-4V11a4 4 0 0 1 4-4Z', 'steel'), round(32, 32, 21, 'dark'), s('g', { transform: 'translate(32 32)' }, [0, 72, 144, 216, 288].map(turn => s('path', { transform: `rotate(${turn})`, d: 'M0 0C-8.200-3.900-9.800-14-2.300-18.300C5.900-17.600 7-8.200 0 0Z', class: 'np-st-fan' }))), round(32, 32, 3.6, 'hub')],
    alarm: () => [line('M32 4.500V9', 'stub'), line('M24 53a8 8 0 0 0 16 0Z', 'solid'), metal('M9.500 49c5.500-5 6-10.500 6-19.500a16.500 16.500 0 0 1 33 0c0 9 .5 14.500 6 19.500Z')]
  };
  const sign = name => s('svg', { viewBox: '0 0 64 64', 'aria-hidden': 'true' }, SIGNS[name]().flat());
  const signOf = t => (t.as === 'heater' ? (/boiler/i.test(t.name) ? 'boiler' : 'heater') : t.as === 'louvers' ? 'louvers' : 'fan');

  function start(view) {
    const { SET, BOARD } = view;
    const at = { id: null, open: '', last: '', part: '', scale: null };   // open: the number in hand, "day.c1"; last: the one moved last; part: the part of the day a phone shows

    // ── what starts, and where ──
    const otherOf = x => {
      const o = K.otherHeat(x), boiler = x.ownThermostatF !== null && x.gear.boiler;
      return o && { atF: o.atF, name: o.name, setF: boiler ? x.gear.boiler.atF : o.atF, sign: boiler ? 'boiler' : 'backup' };
    };
    /** What the house has, as HC.things() has it, with the two vents told apart by what each one opens: they are two rows of this page. */
    function hasOf(x) {
      const opens = HC.VENT.map(key => [key, ['ridge', 'sides'].filter(kind => (x.gear[kind] || {}).by === key)]).filter(([, kinds]) => kinds.length);
      return HC.things(SET.settings(x).set, x.drives).things.flatMap(t => {
        if (t.kind !== 'vent') return [{ ...t, name: PLAIN[t.name] || t.name, sign: signOf(t) }];
        if (!opens.length) return [{ ...t, sign: 'ridge' }];
        return opens.map(([key, kinds]) => ({ ...t, id: key, keys: [key], name: kinds.map((kind, i) => (i ? low(HC.GEAR[kind].name) : HC.GEAR[kind].name)).join(' and '), sign: kinds[0] }));
      });
    }
    const thingsOf = x => hasOf(x).filter(t => !HC.isOff(t, SET.all(x)));
    const opening = t => t.kind === 'vent' || t.as === 'louvers';
    const moves = t => opening(t) || t.kind === 'heat';   // what HC.moveStart() moves; a fan has a distance of its own and nothing moves with it
    /** One part of the day: its numbers, the warmest first, vents and louvers that start together under one of them, and what does not go together. */
    function partOf(x, stage, things) {
      const set = SET.all(x), was = SET.settings(x).set, sp = SET.value(x, 'prog1')[FIELD[stage]], old = SET.was(x, 'prog1')[FIELD[stage]], rows = [], other = otherOf(x);
      for (const t of things) {
        const now = HC.startsAt(t, set, sp), before = HC.startsAt(t, was, old), same = opening(t) && rows.find(r => r.opens && r.at === now && r.was === before);
        if (same) same.things.push(t);
        else rows.push({ id: t.id, look: t.kind === 'heat' ? 'heat' : 'cool', at: now, was: before, opens: opening(t), things: [t] });
      }
      for (const r of rows) r.things.sort((a, b) => (a.kind === 'vent') - (b.kind === 'vent'));   // louvers over the vent, as they stand in the wall and in the roof
      const alarm = id => ({ id, look: 'alarm', at: set[id], was: was[id], things: [] }), rank = { alarm1h: 0, cool: 1, heat: 2, alarm1l: 3 };
      rows.push(alarm('alarm1h'), alarm('alarm1l'));
      rows.sort((a, b) => b.at - a.at || (rank[a.id] ?? rank[a.look]) - (rank[b.id] ?? rank[b.look]));
      const steps = [...new Set(things.filter(t => t.kind !== 'heat').flatMap(t => (t.kind === 'vent' ? HC.steps(set[t.keys[0]], sp).map(q => q.at) : [HC.startsAt(t, set, sp)])))].sort((a, b) => a - b);
      const warm = rows.filter(r => r.look === 'heat').map(r => r.at);
      const clash = HC.clashes(HC.things(SET.settings(x).set, x.drives).things, set, sp, other);   // the house as a whole: a fan asks whether anything else is open
      for (const t of things) if (t.kind === 'vent') clash[t.id] = HC.clashes([t], set, sp, other)[t.id];
      const said = r => (r.id === 'alarm1l' ? clash.alarm : r.things.map(t => clash[t.id]).find(Boolean)) || '';
      return { stage, sp, rows: rows.map(r => ({ ...r, clash: said(r) })), steps, heat: warm.length ? Math.max(...warm) : null };
    }
    /** What one degree up or down would change: { fields, why }. No fields: it can go no further that way, and why. */
    function moved(x, row, stage, way) {
      const things = thingsOf(x), t = row.things[0], set = SET.all(x);
      if (!t || moves(t)) return HC.moveStart({ settings: { ...SET.settings(x), set }, prog: SET.value(x, 'prog1'), list: things, house: x.id, other: otherOf(x) }, row.id, stage, row.at + way);
      const sp = SET.value(x, 'prog1')[FIELD[stage]], f = HC.startFields(t, set, sp, row.at + way, SET.settings(x));
      return f.offset === set[t.id].offset ? { fields: {}, why: 'Cooling starts in the controller’s order, so it can’t pass the one beside it.' } : { fields: { [t.id]: f }, why: '' };
    }
    const canSend = (x, fields) => Object.keys(fields).every(key => SET.sendable(x, key));
    /** Whether a number is offered to be moved at all. Before dawn has no key here: it goes with the night until it is given a set point of its own. */
    const offered = (x, row, stage) => SET.offered() && !SET.gate(x) && stage !== 'dif' && (stage === 'day' || row.things.every(moves)) && [-1, 1].some(way => {
      const { fields } = moved(x, row, stage, way);
      return Object.keys(fields).length > 0 && canSend(x, fields);
    });
    function press(id, stage, rowId, way) {
      const x = view.houseOf(id), row = x && partOf(x, stage, thingsOf(x)).rows.find(r => r.id === rowId || r.things.some(t => t.id === rowId));
      if (!row || SET.still(x)) return;
      at.open = at.last = `${stage}.${row.id}`;
      const { fields } = moved(x, row, stage, way);
      if (!canSend(x, fields) || !SET.move(x, fields)) SET.draw(x);
    }

    // ── a number, and the row it belongs to ──
    const wordsOf = row => (row.id === 'alarm1h' ? 'Too hot' : row.id === 'alarm1l' ? 'Too cold' : row.things.map((t, i) => (i ? low(t.name) : t.name)).join(' and '));
    function numberOf(x, row, stage) {
      const id = `${stage}.${row.id}`, changed = row.at !== row.was, figure = [h('b', deg(row.at)), changed ? h('s', deg(row.was)) : null];
      if (!offered(x, row, stage)) return h('span.np-st-num', { 'data-plain': true, 'data-moved': changed }, figure);
      const open = at.open === id, still = SET.still(x), can = way => Object.keys(moved(x, row, stage, way).fields).length > 0;
      const by = way => press(x.id, stage, row.id, way);
      const side = (way, icon, words) => {
        const b = named(P.key('', null, { icon, label: `${words}: ${wordsOf(row)}`, shut: still || !can(way) }), id + way);
        b.tabIndex = -1;   // the arrow keys do the same from the number itself
        return holding(b, () => by(way));
      };
      const value = named(h('span.np-st-value', { role: 'spinbutton', tabIndex: 0, 'aria-label': `${wordsOf(row)}, ${stage === 'nite' ? 'by night' : 'by day'}`, 'aria-valuenow': row.at, 'aria-valuetext': `${row.at} degrees${changed ? `, was ${row.was}` : ''}`, 'aria-disabled': String(still),
        onclick: () => {
          at.open = open ? '' : id;
          SET.draw(x);
        },
        onkeydown: e => {
          const way = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key];
          if (way) {
            e.preventDefault();
            by(way);
          } else if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.currentTarget.click();
          } else if (e.key === 'Escape' && open) {
            e.stopPropagation();   // the first Escape puts the number down; the next leaves the page
            e.currentTarget.click();
          }
        } }, figure), id);
      return h('span.np-st-num', { 'data-open': open, 'data-moved': changed }, open ? side(-1, 'minus', 'Lower') : null, value, open ? side(1, 'plus', 'Higher') : null);
    }
    /** What a row says of the number in hand that can go no further, or of settings that do not go together. */
    function noteOf(x, row, stage) {
      if (row.clash) return row.clash;
      if (at.open !== `${stage}.${row.id}` || SET.still(x)) return '';
      return [-1, 1].map(way => moved(x, row, stage, way)).filter(a => !Object.keys(a.fields).length).map(a => a.why)[0] || '';
    }
    /** What a thing does at its number. beside: the number of the day's other part, for a phone; shares: it shares its number with another. */
    const says = (x, t, beside, shares) => {
      if (t.kind === 'vent' && !beside && !shares) return `opens more every ${SET.all(x)[t.keys[0]].st}°`;
      return [t.kind === 'heat' ? 'on below' : opening(t) ? 'open above' : 'on above', beside].filter(Boolean).join(', ');
    };
    /** Pictures on one plate, each with its name and what it does. list: [[picture, name, words], …] */
    const plate = (list, look, size) => h('div.np-st-faces', { 'data-look': look, style: { '--size': `${size}px` } }, h('span', list.map(([name]) => sign(name))), h('div', list.map(([, name, words]) => h('p', h('b', name), h('small', words)))));
    const faces = (x, row, { size }) => plate(row.things.length ? row.things.map(t => [t.sign, t.name, says(x, t)]) : [['alarm', wordsOf(row), row.id === 'alarm1h' ? 'alarm above' : 'alarm below']], row.look, size);
    /** Each row level with its line. Where two would touch they give way evenly, and a number's line leans to where it belongs. */
    function place(rows, Y, size, tall = r => Math.max(1, r.things.length), gap = GAP) {
      const need = rows.map(r => Math.max(size, tall(r) * size)), y = rows.map(r => Y(r.at));
      for (let turn = 0; turn < 200; turn++) for (let i = 1; i < rows.length; i++) {
        const short = (need[i - 1] + need[i]) / 2 + gap - (y[i] - y[i - 1]);
        if (short > 0.05) {
          y[i - 1] -= short / 2;
          y[i] += short / 2;
        }
      }
      return y;
    }

    // ── the day in the house ──
    /** The controller's day that is under way: when its day, its night and its before-dawn begin, and where the picture of it ends. */
    function clockOf(x) {
      const p = SET.value(x, 'prog1'), now = Date.now(), minutes = key => {
        const [hour, minute] = String(p[START[key]]).split(':').map(Number);
        return hour * 60 + minute;
      };
      const on = (days, mins) => {
        const d = new Date(now);
        return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days, 0, mins).getTime();
      };
      const next = (key, from) => [0, 1, 2].map(days => on(days - 1, minutes(key))).find(ms => ms > from);
      const day = [0, -1].map(days => on(days, minutes('day'))).find(ms => ms <= now), night = next('nite', day), dawn = next('dif', night), end = next('day', night), apart = !SET.follows(x);
      return { day, night, dawn, end, apart, last: apart ? dawn : end };
    }
    const X = (clock, ms) => (ms <= clock.night ? (DAY * (ms - clock.day)) / (clock.night - clock.day) : DAY + ((1 - DAY) * (ms - clock.night)) / (clock.last - clock.night));
    const ranOf = p => (p.heatOn ? 'heat' : p.ventPct > 0 || p.coolOn ? 'cool' : '');
    /** The air in the house as it was read, an hour at a time, and what ran in it. A day's high stands in its warmest hour. */
    function airOf(x) {
      const at = Date.parse(x.now.at), out = [];
      for (const d of Object.values(K.S.days[x.id] || {})) {
        const top = d.points.reduce((a, p) => (p.tempF > a.tempF ? p : a), d.points[0]);
        for (const p of d.points) out.push({ ms: K.pointMs(d.date, p.t), f: p === top ? Math.max(p.tempF, d.maxF) : p.tempF, ran: ranOf(p), known: p.ventPct !== null || p.coolOn !== null });
      }
      return [...out.filter(p => p.ms < at - 10 * MINUTES).sort((a, b) => a.ms - b.ms), { ms: at, f: x.now.tempF, ran: ranOf(x.now), known: true }];
    }
    /** What was read at a time, between two readings if need be; null where nothing was. */
    function readAt(list, ms) {
      const i = list.findIndex(p => p.ms >= ms), [a, b] = [list[i - 1], list[i]];
      if (!b || b.ms === ms) return b ? b.f : null;
      return !a || b.ms - a.ms > SILENT ? null : a.f + ((b.f - a.f) * (ms - a.ms)) / (b.ms - a.ms);
    }
    /** The part of a list between two times, ended where they are. */
    function cut(list, from, to) {
      const before = list.findLast(p => p.ms <= from) || {}, ends = [[from, before.ran], [to, '']].map(([ms, ran]) => ({ ms, f: readAt(list, ms), ran })).filter(p => p.f !== null);
      return [...ends, ...list.filter(p => p.ms > from && p.ms < to)].sort((a, b) => a.ms - b.ms);
    }
    /** Its runs: a silence breaks it in two. */
    const runsOf = list => list.reduce((out, p, i) => (i && p.ms - list[i - 1].ms <= SILENT ? out[out.length - 1].push(p) : out.push([p]), out), []);
    /** Today as far as now, and the day before laid over the same hours. now: the last reading, or this moment where there is none of today. */
    function daysOf(x, clock) {
      const air = airOf(x), last = air[air.length - 1], old = H.isOld(x, Date.now()), now = last.ms >= clock.day ? last.ms : Date.now(), dayOf = ms => H.dateKey(ms);
      const later = ms => {
        const d = new Date(ms);
        return d.setDate(d.getDate() + 1);
      };
      const today = last.ms >= clock.day ? cut(air, clock.day, now) : [], before = cut(air.map(p => ({ ...p, ms: later(p.ms) })), clock.day, clock.end);
      const past = dayOf(now) !== dayOf(clock.day), eve = new Date(clock.day).setDate(new Date(clock.day).getDate() - 1), names = weekday => (past ? [clock.day, eve].map(ms => new Date(ms).toLocaleDateString('en-US', { weekday })) : ['Today', 'Yesterday']);
      return { today, before, now, last, old, names: names('short'), eve: names('long')[1] };   // after midnight "today" would say the wrong day
    }
    /** Whether a list was read right through the hours between two times: only then is its highest reading the high of them. */
    const whole = (list, from, to) => runsOf(list.filter(p => p.ms >= from && p.ms <= to)).length === 1 && readAt(list, from) !== null && readAt(list, to) !== null;
    const highOf = list => list.reduce((a, p) => (!a || p.f > a.f ? p : a), null);
    /** The scale's two ends. While a change is in hand it only grows, so that nothing else moves under the finger. */
    function scaleOf(x, parts, days) {
      const all = [...parts.flatMap(p => p.rows.map(r => r.at)), ...[...days.today, ...days.before].map(p => p.f)], [lo, hi] = [Math.min(...all), Math.max(...all)], kept = at.scale;
      at.scale = kept && SET.changed(x).length ? [Math.min(kept[0], lo - 1), Math.max(kept[1], hi + 1)] : [Math.floor(lo - MARGIN), Math.ceil(hi + MARGIN)];
      return at.scale;
    }
    /** The hours that are written under the picture: now, where the day and the night begin, then as many between them as there is room for. spare: px at its end that the day's high needs. */
    function hoursOf(clock, days, width, spare = 0) {
      const small = phone(), room = small ? 38 : 58, edge = small ? 14 : 20, all = [[days.now, 0], [clock.night, 1], [clock.day, 1]];
      for (let ms = new Date(clock.day).setMinutes(0, 0, 0) + HOUR; ms < clock.last; ms += HOUR) {
        const hour = new Date(ms).getHours();
        if (hour % (ms < clock.night ? 2 : 3) === 0) all.push([ms, hour % 12 ? 3 : 2]);
      }
      const kept = [];
      for (const [ms, rank] of all.filter(q => q[0] >= clock.day && q[0] <= clock.last).sort((a, b) => a[1] - b[1])) {
        const px = Math.max(edge, X(clock, ms) * width);
        if (px <= width - Math.max(edge, spare) && kept.every(q => Math.abs(q.px - px) >= room)) kept.push({ ms, px, x: px / width, now: rank === 0 });
      }
      const words = ({ ms, now }) => {
        const d = new Date(ms), hour = d.getHours(), said = when(ms);
        if (hour === 12 && !d.getMinutes()) return small ? 'noon' : 'Noon';
        return small && hour && (now || ![clock.day, clock.night].includes(ms)) ? said.replace(/ .*/, '') : said;
      };
      return kept.sort((a, b) => a.ms - b.ms).map(q => ({ ...q, words: words(q) }));
    }

    // ── the picture of it ──
    let made = 0;
    const flat = (x1, x2, y, look, more) => s('path', { d: `M${x1.toFixed(1)} ${y.toFixed(1)}H${x2.toFixed(1)}`, class: 'np-st-line', 'data-look': look, ...more });
    /** The zones of a part of the day: where each begins and ends, in °F. first: the lowest number that opens or cools. */
    const zonesOf = (part, [lo, hi]) => {
      const first = Math.min(part.steps[0] ?? hi, hi), heat = Math.min(part.heat ?? lo, first);
      return { first, heat, list: [['open', first, hi], ['rest', heat, first], ['heat', lo, heat]].filter(([, a, b]) => b > a) };
    };
    /** From where to where an hour in which something ran is colored. An hour is read as one, so where the air passed the number in it, the color ends there. */
    function spanOf(parts, a, b, look, place) {
      const from = place(a.ms), to = place(b.ms), part = parts.find(p => from >= p.from && from < p.to) || parts[0], set = part.rows.filter(r => r.look === look).map(r => r.was), at = look === 'heat' ? Math.max(...set) : Math.min(...set);
      const runs = f => (look === 'heat' ? f < at : f > at), pass = from + ((to - from) * (at - a.f)) / (b.f - a.f);
      return !set.length || runs(a.f) === runs(b.f) ? [from, to] : runs(a.f) ? [from, pass] : [pass, to];
    }
    /**
     * What this page draws in the shared chart: the zones and the vents' further steps behind the hills; over them each number's line, the zone of
     * the heater laid thinly over the day before, where the night begins, where now is, and the edge of today in the color of what ran.
     * parts: with from and to, 0 to 1; list, now: today's readings and the place of now, null in a picture of hours that are all ahead.
     */
    function scene({ X: at, Y, tall, edge }, { parts, scale, list, now, last, px, place }) {
      const id = `np-st-${++made}`, use = name => `url(#${id}-${name})`, behind = [], veil = [], lines = [], land = runsOf(list).filter(run => run.length > 1).map(run => run.map(p => [place(p.ms), p.f]));
      const defs = ['open', 'rest', 'heat'].flatMap(look => [false, true].map(night => s('linearGradient', { id: `${id}-${look}${night ? '-night' : ''}`, x2: 0, y2: 1, class: 'np-st-air', 'data-look': look, 'data-dark': night }, s('stop', { offset: 0 }), s('stop', { offset: 0.5 }), s('stop', { offset: 1 }))));
      const block = (from, to, a, b, look, night) => s('rect', { x: at(from), y: Y(b), width: Math.max(0, at(to) - at(from)), height: Math.max(0, Y(a) - Y(b)), fill: use(look + (night ? '-night' : '')) });
      for (const p of parts) {
        const { list: zones, first } = zonesOf(p, scale), night = p.stage !== 'day';
        for (const [look, a, b] of zones) behind.push(block(p.from, p.to, a, b, look, night));
        behind.push(p.steps.filter(f => f > first && f < scale[1]).map(f => flat(at(p.from), at(p.to), Y(f), 'step')));
        const ahead = Math.max(p.from, now ?? 0), heat = zones.find(([look]) => look === 'heat');
        if (heat && ahead < p.to) veil.push(s('g', { class: 'np-st-veil' }, block(ahead, p.to, heat[1], heat[2], 'heat', night)));
        for (const r of p.rows) lines.push([p.from, p.to, Y(r.at), r.look]);
      }
      const clips = [s('clipPath', { id: `${id}-land` }, land.map(run => s('path', { d: `${edge(run)}V${tall}H${at(run[0][0]).toFixed(1)}Z` })))], ran = [];
      for (const look of ['heat', 'cool']) {
        const spans = list.slice(1).flatMap((b, i) => (list[i].ran === look ? [spanOf(parts, list[i], b, look, place)] : []));
        if (!spans.length || !land.length) continue;
        clips.push(s('clipPath', { id: `${id}-${look}-ran` }, spans.map(([a, b]) => s('rect', { x: at(a), y: 0, width: at(b) - at(a) + 0.2, height: tall }))));
        ran.push(land.map(run => s('path', { d: edge(run), class: 'np-st-ran', 'data-look': look, 'clip-path': use(look + '-ran') })));
      }
      const turns = parts.slice(1).map((p, i) => {
        const x = at(p.from), beside = x + (2.4 * at(1)) / px;   // a number that differs by night: its line steps there, just past the white one
        const steps = parts[i].rows.flatMap(r => {
          const mate = p.rows.find(q => q.look === r.look && q.look !== 'alarm' && q.things.some(t => r.things.some(n => n.id === t.id)));
          return mate && mate.at !== r.at ? [s('path', { d: `M${beside.toFixed(1)} ${Y(r.at).toFixed(1)}V${Y(mate.at).toFixed(1)}`, class: 'np-st-line', 'data-look': r.look })] : [];
        });
        return [s('path', { d: `M${x.toFixed(1)} 0V${tall}`, class: 'np-st-turn' }), steps];
      });
      return {
        behind: [s('defs', defs, clips), behind],
        over: [veil, lines.map(([a, b, y, look]) => flat(at(a), at(b), y, look)), land.length ? s('g', { 'clip-path': use('land') }, lines.map(([a, b, y, look]) => flat(at(a), at(b), y, look, { 'data-on': 'land' }))) : null, turns,
          now !== null && land.length ? s('path', { d: `M${at(now).toFixed(1)} ${Y(last).toFixed(1)}V${tall}`, class: 'np-st-turn' }) : null, ran],
        lines: lines.map(([a, b, y]) => [a, b, y])
      };
    }
    /** What each zone means, once, in the day, and where the night begins: each where it lies wholly in the open or wholly on the hill. */
    function wordsOn({ parts: [day, night], scale, days, clock, notes }, width, Y) {
      const { first, heat } = zonesOf(day, scale), rows = day.rows.map(r => Y(r.at)), taken = notes.map(n => n.box), out = [], tall = 20;
      const top = ms => {
        const f = readAt(ms <= days.now ? days.today : days.before, ms);
        return f === null ? Infinity : Y(f);
      };
      const timeAt = px => {
        const share = px / width;
        return share <= DAY ? clock.day + (share / DAY) * (clock.night - clock.day) : clock.night + ((share - DAY) / (1 - DAY)) * (clock.last - clock.night);
      };
      /** 'open', 'land' or '' for neither: the hill's edge would run through the word. */
      const ground = (left, y, wide, look) => {
        const tops = Array.from({ length: Math.ceil(wide / 8) + 1 }, (_, i) => timeAt(left + Math.min(wide, i * 8))).map(ms => (look === 'heat' && ms > days.now ? Infinity : [top(ms), ms <= days.now])).map(q => (Array.isArray(q) ? q : [q, false]));
        if (tops.every(([t, today]) => t > y + tall + (today ? 3 : -3))) return 'open';
        return tops.every(([t]) => t < y - 2) && new Set(tops.map(q => q[1])).size === 1 ? (tops[0][1] ? 'land' : 'open') : '';
      };
      const put = (words, look, y, lefts, clear = rows) => {
        const wide = words.length * LETTER;
        if (y < 2 || y + tall > Y(scale[0]) - 2 || clear.some(line => line > y - 1 && line < y + tall + 1)) return false;
        for (const left of lefts(wide)) {
          const on = ground(left, y, wide, look);
          if (!on || taken.some(b => left < b[2] + 8 && left + wide > b[0] - 8 && y < b[3] + 4 && y + tall > b[1] - 4)) continue;
          taken.push([left, y, left + wide, y + tall]);
          out.push(h('span.np-st-word', { 'data-look': look, 'data-on': on, style: { top: `${y.toFixed(1)}px`, ...(left > (DAY * width) / 2 && look !== 'night' && look !== 'night-rest' ? { right: `${(width - left - wide).toFixed(1)}px` } : { left: `${left.toFixed(1)}px` }) } }, words));
          return true;
        }
        return false;
      };
      const end = DAY * width - 14, across = wide => [end - wide, ...Array.from({ length: 12 }, (_, i) => end - wide - 40 * (i + 1)).filter(x => x > 14), 14];
      const cool = day.rows.filter(r => r.look === 'cool').sort((a, b) => a.at - b.at)[0], warm = day.rows.find(r => r.look === 'heat');
      if (cool) {
        const name = day.rows.filter(r => r.opens).length > 1 ? 'vents' : subject(cool)[0].replace(/^the /, '');
        day.rows.filter(r => r.look === 'cool').map(r => Y(r.at) - 26).sort((a, b) => b - a).some(y => put(`${cap(name)} ${cool.opens ? 'open' : 'on'}`, 'open', y, across));
      }
      if (Y(heat) - Y(first) > 30) (cool ? [Y(first) + 6, Y(first) + 1.5] : [Y(heat) - 26]).some(y => put('Nothing runs', 'rest', y, across));
      if (warm) put(`${warm.things[0].name} on`, 'heat', Y(heat) + 7, across);
      const dark = zonesOf(night, scale), from = Math.max(8, ...night.rows.filter(r => r.id === 'alarm1h').map(r => Y(r.at) + 7)), lines = night.rows.map(r => Y(r.at)), steps = night.steps.map(Y), said = phone() ? 'Night' : `Night, from ${when(clock.night)}`;
      const least = y => Math.min(...steps.map(at => Math.abs(at - y - tall / 2))), high = Array.from({ length: 12 }, (_, i) => from + 2 * i).sort((a, b) => least(b) - least(a));   // near the top, as clear of the thin lines as it can be
      for (const y of [...high, ...Array.from({ length: Math.max(0, Math.ceil((Y(scale[0]) - 48 - from) / 4)) }, (_, i) => from + 24 + 4 * i)]) {
        if (put(said, y + tall < Y(dark.first) ? 'night' : 'night-rest', y, () => [DAY * width + (phone() ? 9 : 16)], lines)) break;
      }
      return out;
    }
    /** The picture: today as far as now, the day before from there on, over the zones of the day and the night. */
    function picture(x, { clock, parts, days, scale, width, tall, notes, rows, spare }) {
      const [day, night] = parts, px = ms => X(clock, ms), now = Math.min(1, px(days.now)), hours = hoursOf(clock, days, width, spare), small = phone(), { eve } = days, ahead = cut(days.before, Math.max(days.now, clock.day), clock.last), full = whole(days.before, clock.day, clock.night), high = highOf(days.before);
      const Y = v => tall - ((v - scale[0]) * tall) / (scale[1] - scale[0]), pins = [];
      Object.assign(day, { from: 0, to: DAY });
      Object.assign(night, { from: DAY, to: 1 });
      if (days.last.ms >= clock.day && days.last.ms <= clock.last) pins.push({ x: now, sheet: 1, name: days.old ? when(days.last.ms) : 'Now', figure: deg(days.last.f), look: days.old ? null : 'strong', above: true });
      const later = hours.find(q => q.px > now * width + (small ? 40 : 74)), still = full && high.ms > days.now + HOUR && high.ms <= clock.last, mark = still ? high : later && readAt(ahead, later.ms) !== null ? { ms: later.ms, f: readAt(ahead, later.ms) } : null;
      if (mark) pins.push({ x: px(mark.ms), sheet: 0, name: still && !small ? `${eve}’s high` : eve, figure: deg(mark.f), above: true });
      const points = list => runsOf(list).flatMap((run, i) => [...(i ? [[px(run[0].ms), null]] : []), ...run.map(p => [px(p.ms), p.f])]);   // a silence leaves the ground open
      const said = `${parts.map(p => `${{ day: 'By day', nite: 'By night', dif: 'Before dawn' }[p.stage]} ${p.rows.map(r => `${low(wordsOf(r))} ${r.at}°`).join(', ')}`).join('. ')}`;
      const cells = (list, look) => hours.map(q => [q.x, readAt(list, q.ms), q.now ? 'strong' : look]).filter(c => c[1] !== null).map(([at, f, l]) => [at, deg(f), l]);
      const top = highOf(days.today), opened = days.before.some(p => p.ran === 'cool'), vents = [...day.rows, ...night.rows].some(r => r.opens) && (opened || days.before.every(p => p.known));
      return P.land({ label: said, from: 0, to: 1, low: scale[0], high: scale[1], tall, pins, places: hours.map(q => [q.x, q.words, q.now ? 'strong' : null]), at: rows && hours.some(q => q.now) ? [now, now] : undefined,
        sheets: [{ points: [[now, null], ...points(ahead)] }, { points: [...points(days.today.filter(p => p.ms <= clock.last)), [now, null]] }],   // neither goes on past now
        rows: rows ? [{ sheet: 1, name: days.names[0], cells: [...cells(days.today, 'strong'), ...(later && days.last.ms >= clock.day ? [[later.x, 'still to come', 'quiet']] : [])], total: top && whole(days.today, clock.day, days.now) && `high ${deg(top.f)} so far` },
          high && { sheet: 0, name: days.names[1], cells: cells(days.before), total: full && `high ${deg(high.f)}${vents ? `, vents ${opened ? 'opened' : 'shut'}` : ''}` }].filter(Boolean) : [],
        own: chart => ({ ...scene(chart, { parts, scale, list: days.today.filter(p => p.ms <= clock.last), now, last: Math.min(scale[1], days.last.f), px: width, place: px }), words: [...notes.map(n => n.el), ...wordsOn({ parts, scale, days, clock, notes }, width, Y)] }) });
    }
    /** Before dawn, where it has a set point of its own: its hours beside the night's, with nothing to press. */
    function dawnPicture(x, { clock, part, days, scale, tall }) {
      const place = ms => (ms - clock.dawn) / (clock.end - clock.dawn), now = days.now > clock.dawn ? place(days.now) : null, today = now === null ? [] : cut(days.today, clock.dawn, days.now), ahead = cut(days.before, Math.max(days.now, clock.dawn), clock.end), at0 = now ?? 0;
      Object.assign(part, { from: 0, to: 1 });
      return P.land({ label: `Before dawn ${part.rows.map(r => `${low(wordsOf(r))} ${r.at}°`).join(', ')}`, from: 0, to: 1, low: scale[0], high: scale[1], tall,
        sheets: [{ points: [[at0, null], ...ahead.map(p => [place(p.ms), p.f])] }, { points: [...today.map(p => [place(p.ms), p.f]), [at0, null]] }],
        own: chart => scene(chart, { parts: [part], scale, list: today, now, last: Math.min(scale[1], days.last.f), px: WIDE.dawn - 12, place }) });
    }

    // ── what a change does, in a sentence ──
    const many = words => /s$/i.test(words) || / and /.test(words);
    function subject(row) {
      const both = row.opens && row.things.some(t => t.kind === 'vent') && row.things.length > 1, name = both ? 'the vents' : `the ${low(wordsOf(row))}`;
      const does = row.opens ? ['open', 'opens'] : row.look === 'heat' ? ['come on', 'comes on'] : ['start', 'starts'];
      return [name, many(name) ? does[0] : does[1]];
    }
    const swap = row => `at ${row.at}°, not ${row.was}°`;
    /** The two lines of a change: the number moved last leads, and the rest follow it. */
    function told(parts) {
      const [day, night, dawn] = parts, list = [];
      const mate = (part, row) => part && part.rows.find(r => r.look !== 'alarm' && r.things.some(t => row.things.some(q => q.id === t.id)));
      for (const row of day.rows) {
        const [name, does] = subject(row), by = mate(night, row), before = mate(dawn, row), sunk = by && by.at !== by.was, early = before && before.at !== before.was;
        const rest = [sunk ? `At night ${by.at}°, not ${by.was}°` : '', early ? `Before dawn ${before.at}°, not ${before.was}°` : ''].filter(Boolean);
        if (row.look === 'alarm') {
          if (row.at !== row.was) list.push({ row, lead: `The ${row.id === 'alarm1h' ? 'hot' : 'cold'} alarm goes ${swap(row)}`, rest: [] });
        } else if (row.at !== row.was) {
          list.push({ row, lead: `${cap(name)} ${does} ${swap(row)}`, rest });
        } else if (sunk || early) list.push({ row, lead: sunk ? `At night ${name} ${does} ${swap(by)}` : `Before dawn ${name} ${does} ${swap(before)}`, rest: sunk ? rest.slice(1) : [] });
      }
      if (!list.length) return null;
      const lead = list.find(q => q.row.things.some(t => at.last.endsWith('.' + t.id)) || at.last.endsWith('.' + q.row.id)) || list[0], others = list.filter(q => q !== lead), by = q => q.row.at - q.row.was;
      /* three and more that move alike are named, not counted out: each has its old number struck through beside it */
      const alike = others.length > 1 && others.every(q => q.row.look !== 'alarm' && by(q) === by(lead)), names = others.map(q => subject(q.row)[0]);
      return { row: lead.row, lead: lead.lead, rest: [...lead.rest, ...(alike ? [cap(`${names.slice(0, -1).join(', ')} and ${names[names.length - 1]} move with ${many(subject(lead.row)[0]) ? 'them' : 'it'}`)] : others.flatMap(q => [q.lead, ...q.rest]))] };
    }
    /** Anything else in the draft, changed on another page: Send takes it along, so it is said here too. all: nothing of it moved a number on this one. */
    function besides(x, all) {
      const shown = { prog1: Object.values(FIELD), vent3: ['st'], vent4: ['st'], h1: ['offset'], h2: ['offset'], c1: ['offset'], c2: ['offset'], c3: ['offset'], c4: ['offset'] }, on = new Set(thingsOf(x).flatMap(t => t.keys));
      return SET.changed(x).flatMap(key => {
        const now = SET.value(x, key), was = SET.was(x, key), fields = typeof now === 'object' ? Object.keys(now).filter(f => !HC.same(now[f], was[f])) : [];
        const here = /^alarm1/.test(key) || (fields.length > 0 && fields.every(f => (shown[key] || []).includes(f)) && (key === 'prog1' || on.has(key)));
        return here && !all ? [] : BOARD.words(x, key, was, now);
      });
    }
    const running = (x, t) => (t.kind === 'vent' ? x.now.ventPct > 0 : t.keys.some(key => (x.outputs || {})[key]));
    const fresh = x => !!x.now && !H.isOld(x, Date.now());
    const inForce = (x, parts) => parts.find(p => p.stage === SET.running(x)) || parts[1];
    /** What a change does this minute, where that is sure: "It’s 76° now, so they stay shut". */
    function atOnce(x, parts, row) {
      if (!fresh(x)) return '';
      const said = `It’s ${deg(x.now.tempF)} now`, here = inForce(x, parts).rows.find(r => r.look === row.look && r.look !== 'alarm' && r.things.some(t => row.things.some(q => q.id === t.id)));
      if (!here || here.at === here.was || phone()) return said;
      if (x.now.ventPct === null && here.things.some(t => t.kind === 'vent')) return said;   // not read: they may stand open
      const calls = v => (here.look === 'heat' ? x.now.tempF < v : x.now.tempF > v), will = calls(here.at), on = here.things.some(t => running(x, t)), plural = many(subject(here)[0]);
      if (on !== calls(here.was) && on !== will) return said;   // something else holds it as it is: rain, wind, or the time the controller waits
      const does = here.opens ? { stay: ['stay shut', 'stay open'], turn: ['shut', 'open'] } : { stay: ['stay off', 'stay on'], turn: ['go off', 'come on'] }, [verb, ...rest] = does[on === will ? 'stay' : 'turn'][Number(will)].split(' ');
      return `${said}, so ${plural ? 'they' : 'it'} ${[plural ? verb : verb === 'go' ? 'goes' : `${verb}s`, ...rest].join(' ')}`;
    }
    /** Before anything is pressed: what runs now, and the number nearest to it. */
    function rests(x, parts, days) {
      const now = deg(x.now.tempF), part = inForce(x, parts), rows = part.rows.filter(r => r.look !== 'alarm'), eve = readAt(days.before, days.now), at = when(days.now);
      if (!fresh(x)) return [`It was ${now} at ${when(days.last.ms)}`, 'Nothing has been read since'];
      const on = rows.filter(r => r.things.some(t => running(x, t))), opened = on.filter(r => r.opens), does = opened.length ? [opened.some(r => r.things.some(t => t.kind === 'vent')) ? 'the vents are open' : `${subject(opened[0])[0]} are open`] : [];
      for (const r of on) if (!r.opens) does.push(`${subject(r)[0]} is on`);
      const near = (on.length ? on : rows).slice().sort((a, b) => Math.abs(a.at - x.now.tempF) - Math.abs(b.at - x.now.tempF))[0], [name, verb] = near ? subject(near) : [];
      const says = near && `${on.length ? (many(name) ? 'They' : 'It') : cap(name)} ${verb} ${near.look === 'heat' ? 'below' : 'above'} ${near.at}°`;
      return [`${does.length ? cap(does.join(' and ')) : 'Nothing runs now'}, at ${now}`, [says, eve === null || phone() ? '' : `Yesterday at ${at} it was ${deg(eve)}`].filter(Boolean).join('. ')];
    }
    /** What stands over the picture: the change and its two keys, the service's word on it, or what runs now and why nothing can be sent. { words, keys } */
    function sendOf(x, parts, days) {
      const mine = SET.state(x.id), big = phone(), list = SET.changed(x);
      if (list.length && !mine.busy && !mine.wait) {
        const tell = told(parts), also = besides(x, !tell), left = SET.hourly(x);
        const warn = [mine.said ? mine.said.text : '', BOARD.caution(x), list.length > left.left ? `Only ${left.left} of ${left.limit} settings are left this hour, and this change needs ${list.length}.` : ''].filter(Boolean);
        const words = h('div.np-st-said', { role: 'status' }, h('b', tell ? tell.lead : 'Changed and not sent'), h('p', [...(tell ? tell.rest : []), tell ? atOnce(x, parts, tell.row) : '', also.length ? `${tell ? 'Also ' : ''}${also.join(', ')}` : '', mine.d.prog1 && !mine.d.steer && BOARD.piloted(x) ? 'Autopilot then leaves the set points alone until tomorrow' : ''].filter(Boolean).join('. ')), warn.map(text => h('p', { 'data-look': 'hot' }, text)));
        const cancel = named(P.key('Cancel', () => {
          Object.assign(at, { open: '', last: '' });
          SET.put(x);
        }, { big, look: big ? 'white' : null }), 'cancel');
        const send = named(P.key(`Send to ${H.short(x)}`, () => {
          at.open = '';
          SET.apply(view.houseOf(x.id));
        }, { big, look: 'go' }), 'send');
        send.dataset.hook = 'climate-send';
        return { words, keys: h('div.np-st-keys', cancel, send) };
      }
      const said = h('div.np-st-said'), act = h('div');
      if (BOARD.send(x, act)) {
        const keys = act.querySelector('.cl-set-go');
        if (keys) {
          keys.remove();
          keys.classList.add('np-st-keys');
        }
        said.append(...act.childNodes);
        return { words: said, keys };
      }
      const no = SET.look(x) ? 'Shown as they stand. Nothing can be sent from here yet.' : SET.gate(x), [lead, more] = rests(x, parts, days);
      said.append(h('b', lead), h('p', no ? { role: 'status', dataset: { hook: 'climate-gate' } } : {}, no || more));
      return { words: said, keys: no && SET.isBlocked(x) ? h('div.np-st-keys', SET.clearButton(x)) : null };
    }

    // ── the page ──
    /** What is off has no row; its name says that it was not forgotten. */
    function offLine(x) {
      const names = hasOf(x).filter(t => HC.isOff(t, SET.all(x))).map(t => low(t.name));
      return names.length ? h('p.np-st-off', `Off, so not on the chart: ${names.join(', ')}.`) : null;
    }
    const lean = (pairs, width) => s('svg', { class: 'np-st-lean', width, height: 10, 'aria-hidden': 'true' }, pairs.map(([from, to, look, x]) => s('path', { d: `M${x} ${from.toFixed(1)}H${width - 14}L${width} ${to.toFixed(1)}`, class: 'np-st-line', 'data-look': look })));
    const backWords = other => [other.sign, other.name, other.sign === 'boiler' ? 'a fail-safe of its own' : 'its own thermostat'];
    /** What stands in a change's way, on the picture beside the number it is about: { el, box }, clear of now where there is room. */
    function notesOn(list, { clock, days, width, tall, Y }) {
      const small = phone(), now = X(clock, days.now) * width;
      return list.filter(([text]) => text).map(([text, r, night]) => {
        const long = text.length * NOTE.letter, wide = Math.min(small ? width - 16 : NOTE.wide, long + 24), height = Math.ceil(long / (wide - 24)) * 20 + 16, over = r.look === 'heat' || r.id === 'alarm1l';   // on the side of its line that is nearer the middle
        const left = small ? 8 : night ? width - wide - 16 : now + 24 + wide < DAY * width ? now + 24 : Math.max(16, now - wide - 24), top = small ? tall - height - 8 : Math.max(8, Math.min(tall - height - 8, Y(r.at) + (over ? -8 - height : 8)));
        return { box: [left, top, left + wide, top + height], el: h('p.np-st-note', { role: 'status', dataset: { note: r.id }, style: { left: `${left.toFixed(1)}px`, top: `${top.toFixed(1)}px`, width: `${wide.toFixed(1)}px` } }, text) };
      });
    }

    function wide(x, width, room) {
      const things = thingsOf(x), clock = clockOf(x), parts = (clock.apart ? ['day', 'nite', 'dif'] : ['day', 'nite']).map(stage => partOf(x, stage, things)), [day, night, dawn] = parts, days = daysOf(x, clock), send = sendOf(x, parts, days), off = offLine(x), other = otherOf(x);
      const count = day.rows.reduce((n, r) => n + Math.max(1, r.things.length), 0), dense = count > 7, size = dense ? WIDE.dense : WIDE.row, need = count * size + (day.rows.length - 1) * GAP;
      const nights = night.rows.filter(r => r.look !== 'alarm'), wordy = nights.length > 2, nightWide = wordy ? WIDE.named : WIDE.nights, dawnWide = dawn ? WIDE.dawn : 0;
      const tall = Math.round(Math.max(need, Math.min(WIDE.most, room - WIDE.top - WIDE.rows - (off ? 28 : 0) - 40))), w = Math.max(320, width - WIDE.names - nightWide - dawnWide), scale = scaleOf(x, parts, days), Y = v => ((scale[1] - v) * tall) / (scale[1] - scale[0]);
      /* a number stands on its own line; its pictures and names, which are taller, give way round it */
      const spots = place(day.rows, Y, size), numbers = place(day.rows, Y, dense ? 48 : 54, () => 1, 2), nightSpots = place(nights, Y, 56, () => 1), dawns = dawn ? dawn.rows.filter(r => r.look !== 'alarm') : [], dawnSpots = place(dawns, Y, 24, () => 1, 2);
      const rows = day.rows.map((r, i) => h('div.np-st-row', { style: { top: `${spots[i].toFixed(1)}px` }, dataset: { starts: r.id } }, faces(x, r, { size }), h('div', { style: { left: `${WIDE.number}px`, top: `${(numbers[i] - spots[i]).toFixed(1)}px` } }, numberOf(x, r, 'day'))));
      const notes = notesOn([...day.rows.map(r => [noteOf(x, r, 'day'), r]), ...nights.map(r => [noteOf(x, r, 'nite'), r, true])], { clock, days, width: w, tall, Y });
      const chart = picture(x, { clock, parts: [day, night], days, scale, width: w, tall, notes, rows: true, spare: WIDE.total - nightWide });
      Object.assign(chart.style, { marginLeft: `${WIDE.names - WIDE.heads}px`, marginRight: `${dawnWide}px`, gridTemplateColumns: `${WIDE.heads}px minmax(0, 1fr) ${nightWide}px` });
      const early = dawn ? h('div.np-st-dawn', { style: { width: `${dawnWide - 12}px` } }, dawnPicture(x, { clock, part: dawn, days, scale, tall }), dawns.map((r, i) => h('span', { style: { top: `${dawnSpots[i].toFixed(1)}px` } }, deg(r.at))), h('small', `Pre-dawn, ${when(clock.dawn)}`)) : null;
      return [h('div.np-st-top', send.words, send.keys), h('div.np-st-chart', { 'data-close': numbers.some((y, i) => i && y - numbers[i - 1] < 62) }, lean(day.rows.map((r, i) => [numbers[i], Y(r.at), r.look, offered(x, r, 'day') ? WIDE.number + 40 : WIDE.number + 80]), WIDE.names), chart, rows,
        h('div.np-st-night', { style: { left: `${WIDE.names + w}px`, width: `${nightWide}px` } }, s('svg', { class: 'np-st-lean', width: 24, height: 10, 'aria-hidden': 'true' }, nights.map((r, i) => s('path', { d: `M0 ${Y(r.at).toFixed(1)}L12 ${nightSpots[i].toFixed(1)}H24`, class: 'np-st-line', 'data-look': r.look }))),
          nights.length ? h('b.np-st-part', { style: { top: `${Math.max(0, nightSpots[0] - (nights[0].at !== nights[0].was || at.open === `nite.${nights[0].id}` ? 65 : 60)).toFixed(1)}px` } }, 'Night') : null,
          nights.map((r, i) => h('div.np-st-row', { style: { top: `${nightSpots[i].toFixed(1)}px` }, dataset: { night: r.id } }, h('div', { style: wordy || at.open !== `nite.${r.id}` ? { left: '22px' } : { right: 0, left: 'auto' } }, numberOf(x, r, 'nite'), wordy && at.open !== `nite.${r.id}` ? h('small', wordsOf(r)) : null)))),
        early, other ? h('div.np-st-row', { style: { top: `${tall + WIDE.rows / 2 + 6}px` } }, plate([backWords(other)], 'heat', WIDE.row), h('div', { style: { left: `${WIDE.number}px` } }, h('span.np-st-num', { 'data-plain': true }, h('b', deg(other.setF))))) : null), off];
    }

    /** On a phone: the same picture over a list of the numbers, for one part of the day. */
    function slim(x, width, room) {
      const things = thingsOf(x), clock = clockOf(x), stages = clock.apart ? ['day', 'nite', 'dif'] : ['day', 'nite'], now = SET.running(x), force = stages.includes(now) ? now : 'nite', shown = stages.includes(at.part) ? at.part : force;
      const parts = stages.map(stage => partOf(x, stage, things)), part = parts[stages.indexOf(shown)], mate = parts[shown === 'day' ? 1 : 0], days = daysOf(x, clock), send = sendOf(x, parts, days), other = otherOf(x), off = offLine(x);
      /* the list has its room first, then the picture; more things than fit make the page longer */
      const count = part.rows.length + (other ? 1 : 0), left = room - SLIM.head - SLIM.hours - SLIM.keys - (off ? 48 : 0) - 8, tall = Math.round(Math.max(SLIM.low, Math.min(SLIM.tall * Math.max(1, room / 700), left - count * SLIM.least))), size = Math.max(SLIM.least, Math.min(SLIM.row, Math.floor((left - tall) / count)));
      const w = width - 2 * SLIM.side, scale = scaleOf(x, parts, days), Y = v => ((scale[1] - v) * tall) / (scale[1] - scale[0]);
      const notes = notesOn(part.rows.map(r => [noteOf(x, r, shown), r]).filter(([text]) => text).slice(0, 1).map(([text, r]) => [at.open === `${shown}.${r.id}` ? text : `${wordsOf(r)}. ${text}`, r]), { clock, days, width: w, tall, Y });
      const beside = r => {
        const q = mate.rows.find(m => m.look !== 'alarm' && r.things.some(t => m.things.some(n => n.id === t.id)));
        return q && q.at !== r.at ? `${q.at}° ${shown === 'day' ? 'at night' : 'by day'}` : '';
      };
      const item = (look, [name, words, more], number, id) => h('div.np-st-item', { style: { minHeight: `${size}px` }, dataset: id ? { starts: id } : {} }, plate([[name, words, more]], look, 47), number);
      const rows = part.rows.map(r => {
        const open = at.open === `${shown}.${r.id}`, t = r.things[0], sign = t ? t.sign : 'alarm', words = open && r.opens && r.things.length > 1 ? 'Vents' : wordsOf(r);
        return item(r.look, [sign, words, t ? says(x, t, open ? '' : beside(r), open || r.things.length > 1) : r.id === 'alarm1h' ? 'alarm above' : 'alarm below'], numberOf(x, r, shown), r.id);
      });
      const choose = value => {
        Object.assign(at, { part: value, open: '' });
        SET.draw(x);
      };
      const names = { day: 'Day', nite: 'Night', dif: 'Pre-dawn' }, pick = P.segment('Part of the day', stages.map(key => [key, names[key]]), shown, choose);
      pick.querySelectorAll('button').forEach((b, i) => named(b, 'part.' + stages[i]));
      return [h('section.np-st-slim', { 'aria-label': 'What comes on when' }, send.words, h('div.np-st-chart', picture(x, { clock, parts: parts.slice(0, 2), days, scale, width: w, tall, notes })), rows, other ? item('heat', backWords(other), h('span.np-st-num', { 'data-plain': true }, h('b', deg(other.setF)))) : null, off),
        send.keys || h('div.np-st-keys', pick, named(P.key('Controls', () => view.controls(x.id), { big: true, look: 'white' }), 'controls'))];
    }

    /** room: the height there is for the whole of it. */
    function draw(host, x, room) {
      if (at.id !== x.id) Object.assign(at, { id: x.id, open: '', last: '', part: '', scale: null });
      const width = host.clientWidth, slimmed = phone();
      if (!width) return;
      host.classList.add('np-st');
      host.toggleAttribute('data-phone', slimmed);
      const kept = document.activeElement && host.contains(document.activeElement) ? document.activeElement.dataset.at : '';
      if (!x.now || !SET.settings(x) || SET.stages(x).length !== 3) {
        host.replaceChildren(h('section.np-card', h('p', x.now ? 'The greenhouse service does not give this house’s settings yet. They are in HeadGrower.' : 'No reading from this house.')));
        return;
      }
      host.replaceChildren(...(slimmed ? slim(x, width, room) : [h('section.np-card', { 'aria-label': 'What comes on when' }, wide(x, width - 48, room))]).flat().filter(Boolean));
      const again = kept && host.querySelector(`[data-at="${CSS.escape(kept)}"]`);
      if (again) again.focus({ preventScroll: true });
    }
    /** The page is left: the next time it opens at rest, with the part of the day in force. */
    function rest() {
      at.id = null;
    }
    return { draw, rest };
  }
  root.LRFHouseStarts = { start };
})(window);

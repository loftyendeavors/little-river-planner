/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The farm's cards beside the day's jobs on Today (#1299): the houses, by what the greenhouse service last read (LRFClimateView.forToday), and
 * what the plan has to be picked this week against what is recorded (js/forecast.js, the records of js/appplace.js). A card is drawn only
 * where there are figures for it: each gives null otherwise, and the page closes up. No figure is worked out here that has a rule elsewhere.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, F = root.LRFForecast, P = root.LRFParts, { LOW, HIGH, heldWords } = P.dial;
  const { h, s, num } = UI;
  const phone = () => document.body.classList.contains('phone');
  const deg = v => `${Math.round(v)}°`;

  // ── the houses ──
  const clock = ms => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric' }).replace(/\s/g, ' ').toLowerCase();
  /** How far a house is over the point where it opens; 0 under it. */
  const over = x => (!x.old && x.openF !== null ? Math.max(0, x.tempF - x.openF) : 0);
  /** How far a house is under the point where its heat starts; 0 over it. */
  const under = x => (!x.old && x.heatF !== null ? Math.max(0, x.heatF - x.tempF) : 0);
  const off = x => Math.max(over(x), under(x));
  /** What the card is headed when no house asks for anything: the one that is out of the range it is kept in, or that none is. */
  function calmTitle(all) {
    const [first] = all, read = all.filter(x => !x.old && x.tempF !== null);
    if (!read.length) return 'The houses have not been read lately';
    if (off(first) >= 3) return `${first.name}: ${deg(first.tempF)}, ${over(first) ? `opens at ${deg(first.openF)}` : `heat from ${deg(first.heatF)}`}`;
    return read.length < all.length ? `${num(read.length)} of ${num(all.length)} houses read, and in range` : all.length > 1 ? `All ${num(all.length)} houses are in range` : `${first.name} is in range`;
  }
  const HILL = { w: 190, h: 58, top: 18, foot: 54 }, SILENT = 100 * 6e4;   // SILENT: with no reading for this long the hill is broken
  /** The last 24 hours read, [{ ms, v }], as one small hill, darker toward now, with its high and its low. */
  function dayHill(name, read) {
    const parts = read.reduce((all, p) => (all.length && p.ms - all.at(-1).at(-1).ms < SILENT ? all.at(-1).push(p) : all.push([p]), all), [])
      .map(part => (part.length > 1 ? part : [part[0], { ...part[0], ms: part[0].ms + 6e4 }]));   // a reading alone between two gaps is a short stroke
    const by = [...read].sort((a, b) => a.v - b.v), low = by[0], high = by.at(-1), from = Date.now() - 24 * 36e5;
    const X = p => 2 + (p.ms - from) / (24 * 36e5) * (HILL.w - 4), Y = p => 36 - (p.v - low.v) / (high.v - low.v || 1) * (36 - HILL.top);
    // Through every reading, turning evenly.
    const line = part => part.slice(1).reduce((d, p, i) => {
      const a = part[i], step = (X(p) - X(a)) / 3, rise = (q, r) => (Y(r) - Y(q)) / 6;
      return `${d}C${[X(a) + step, Y(a) + rise(part[i - 1] || a, p), X(p) - step, Y(p) - rise(a, part[i + 2] || p), X(p), Y(p)].map(v => v.toFixed(1)).join(' ')}`;
    }, `M${X(part[0]).toFixed(1)} ${Y(part[0]).toFixed(1)}`);
    const tag = (p, look, y) => h('small', { 'data-look': look, style: { left: `${Math.max(8, Math.min(92, X(p) / HILL.w * 100))}%`, bottom: `${100 - y / HILL.h * 100}%` } }, deg(p.v));
    return h('div.np-day-hill', { role: 'img', 'aria-label': `${name}, the last 24 hours: ${deg(low.v)} to ${deg(high.v)}` },
      s('svg', { viewBox: `0 0 ${HILL.w} ${HILL.h}`, preserveAspectRatio: 'none' }, parts.map(part => [s('path', { d: `${line(part)}V${HILL.foot}H${X(part[0]).toFixed(1)}Z` }), s('path', { 'data-look': 'edge', d: line(part) })])),
      tag(high, 'high', Y(high) - 2), tag(low, 'low', HILL.foot));
  }
  /** The hills' colors, once a card, across the whole day so that a broken hill keeps one shade. */
  const hillShades = () => s('svg', { width: 0, height: 0, 'aria-hidden': 'true' }, s('defs', ['fill', 'edge'].map(n => s('linearGradient', { id: 'np-day-' + n, gradientUnits: 'userSpaceOnUse', x1: 0, y1: 0, x2: HILL.w, y2: 0 }, s('stop', { offset: 0 }), s('stop', { offset: 1 })))));
  /** A line of the card with its last 24 hours between its name and its temperature. */
  const hillRow = (name, says, day, now) => [h('span', h('b', name), says), dayHill(name, day), h('b', now)];
  /** A house on one line: its last 24 hours on a computer; on a phone, and where too little was read, its temperature on the range it is kept in. */
  function houseRow(x) {
    const at = v => `${Math.max(0, Math.min(100, ((v - LOW) / (HIGH - LOW)) * 100))}%`, warm = x.heatF ?? LOW, cool = x.openF ?? HIGH;
    const words = h('small', { 'data-look': x.level === 'alert' ? 'hot' : x.level === 'ok' ? null : 'amb' }, x.level === 'ok' ? heldWords(x).replace(/^./, c => c.toUpperCase()) : x.word), hill = !phone() && x.day.length > 0;
    return h('button.np-house-row', { type: 'button', 'data-hill': hill, onclick: () => root.LRFClimateView.openAt(x.id), dataset: { hook: 'today-house', house: x.id } }, hill ? hillRow(x.name, words, x.day, deg(x.tempF)) : [h('b', x.name), h('b', x.old || x.tempF === null ? '' : deg(x.tempF)),
      h('span', x.old || x.tempF === null || !heldWords(x) ? null : h('i', { 'aria-hidden': 'true' }, h('i', { style: { left: at(warm), right: `calc(100% - ${at(cool)})` } }), h('i', { style: { left: at(x.tempF) } })),
        words)]);
  }
  /** The house that needs the grower first on a dial, the others a line each, and the air outside. Null with Climate off or nothing read. */
  function houses() {
    const got = root.LRFClimateView.forToday();
    if (!got || !got.houses.length) return null;
    const needOf = x => got.needs.find(n => n.house === x.id), rank = x => (needOf(x) ? (needOf(x).level === 'alert' ? 0 : 1) : 2);
    const all = [...got.houses].sort((a, b) => rank(a) - rank(b) || off(b) - off(a)), first = all[0], need = needOf(first) || got.needs.find(n => !n.house), { outside } = got, out = [outside.now === null ? '' : deg(outside.now)];
    const title = need ? (need.house ? `${first.name}: ${need.title}` : need.title) : calmTitle(all);
    const ahead = outside.low && !(outside.high !== null && outside.high > outside.now) ? `${deg(outside.low.v)} tonight` : outside.high !== null ? `${deg(outside.high)} today` : '';
    const hill = !phone() && !!out[0] && outside.day.length > 0;
    return h('section.np-card.np-houses', { 'aria-label': 'Houses', dataset: { hook: 'today-houses', house: first.id } }, h('header', h('h3', UI.named(title, all.map(x => x.name))), h('span', 'Houses')),
      first.old || first.tempF === null ? null : P.dial(first), h('div.np-house-rows', phone() ? null : hillShades(), (first.old || first.tempF === null ? all : all.slice(1)).map(houseRow), out[0] || ahead ? h('div.np-house-row', { 'data-hill': hill }, hill ? hillRow('Outside', h('small', ahead), outside.day, out[0]) : [h('b', 'Outside'), h('b', out[0]), h('span', h('small', ahead))]) : null),
      h('footer', h('p', need ? need.text : first.opens ? `By the forecast, it should open around ${clock(first.opens)}.` : first.says), P.key(UI.own(first.name, 'Open '), () => root.LRFClimateView.openAt(first.id))));
  }

  /** A freezing night ahead: how far the house kept warmest goes down, each house over the cold outside, and when the heat is expected. few: beside other cards, with one house's row. */
  function night(few) {
    const got = root.LRFClimateView.forToday()?.night;
    if (!got) return null;
    const { hours, low, set, rise } = got, x = ms => (ms - set) / 36e5;
    const sheets = [...got.houses].sort((a, b) => b.low - a.low), [warm] = sheets;
    const under = Math.floor(low.v / 10) * 10 + 10, cold = hours.filter(o => o.out !== null && o.out < under), steps = [0, 20, 32, 50, 70].filter(v => v >= low.v - 6 && v <= Math.max(...warm.temps));
    const points = temps => hours.map(({ ms }, i) => [x(ms), temps[i]]), cells = temps => hours.map(({ ms }, i) => [x(ms), temps[i] === null ? '' : deg(temps[i])]), out = hours.map(o => o.out);
    const at = x(low.ms), first = sheets.filter(s => s.heat).sort((a, b) => a.heat - b.heat)[0], title = `${warm.name} ${warm.holds ? 'holds' : 'falls to'} ${deg(warm.low)}`;
    return h('section.np-card.np-night', { 'aria-label': 'Tonight', dataset: { hook: 'today-night' } }, h('header', h('h3', { 'data-look': warm.holds ? null : 'hot' }, UI.named(title, [warm.name])), h('span', 'Tonight, estimated')),
      P.land({ label: title, from: x(hours[0].ms) - 0.8, to: x(rise) + 0.8, low: Math.min(low.v, 26) - 8, tall: phone() || few ? 130 : 240, night: [0, x(rise)], sheets: [...sheets.map(s => ({ points: points(s.temps) })), { points: points(out) }], light: [{ x: at, kind: 'cold' }],
        scale: steps.map(v => [v, `${v}°`]), pins: [{ x: Math.round(at), sheet: sheets.length, name: 'Outside', figure: deg(low.v), look: 'strong' }], places: hours.map(({ ms }) => [x(ms), clock(ms)]),
        rows: [...sheets.map((s, i) => ({ sheet: i, name: s.name, cells: cells(s.temps) })).slice(0, few ? 1 : undefined), { sheet: sheets.length, name: 'Outside', cells: cells(out) }] }),
      h('footer', h('p', h('b', `Heat from about ${clock(first.heat)}`), h('small', cold.length > 1 ? `Under ${under}° outside, ${clock(cold[0].ms)} to ${clock(cold[cold.length - 1].ms)}` : '')), P.key(UI.own(first.name, 'Open '), () => root.LRFClimateView.openAt(first.id))));
  }

  // ── picking ──
  const leftOf = r => Math.max(0, r.want - r.got);
  /** This week's picking by crop: { name, cropId, unit, group, want, got }, first what is worth the most of what is left. Tray crops are cut to orders, not recorded here. */
  function week(m) {
    const eng = App.seenEngine(), from = E.s2d(root.LRFTrays.monday(m.now)), to = E.addDays(from, 6), year = E.s2d(m.now).getFullYear(), model = F.kept(eng, { year }), sh = App.shows(App.state.engine), a = E.d2s(from), z = E.d2s(to), got = new Map();
    for (const x of App.harvestEntries()) {
      const p = x.plantingId && App.state.engine.planting(x.plantingId), key = [x.cropId, x.unit, x.thing || ''].join('|');
      if (x.date >= a && x.date <= z && (!p || sh.planting(p))) got.set(key, (got.get(key) || 0) + x.marketable);
    }
    return model.rows.filter(r => r.group !== 'micro').map(r => ({ cropId: r.cropId, name: UI.cropName(r.name), unit: r.unit, group: r.group, each: r.total > 0 ? r.worth / r.total : 0, want: F.spanSupply(model, eng, r.key, from, to).picking, got: got.get([r.cropId, r.unit, r.thing || ''].join('|')) || 0 }))
      .filter(r => r.want >= 0.5 || r.got > 0).sort((x, y) => leftOf(y) * y.each - leftOf(x) * x.each || leftOf(y) - leftOf(x));
  }
  const said = (n, r) => num(n, r.unit === 'lb' && n < 10 ? 1 : 0);   // what is counted is said whole
  function picking(m) {
    const rows = week(m), done = rows.filter(r => r.got >= r.want - 0.5).length, any = App.harvestEntries().length > 0, most = phone() ? 5 : innerWidth >= 2400 && innerHeight >= 1300 ? 9 : 6;
    if (!rows.length) return null;
    const crops = n => `${num(n)} crop${n === 1 ? '' : 's'}`;
    return h('section.np-card.np-picking', { 'aria-label': 'Picking', 'data-bars': any, dataset: { hook: 'today-picking' } }, h('header', h('h3', done === rows.length ? 'This week’s picking is in' : done ? `${num(done)} of ${crops(rows.length)} picked` : `${crops(rows.length)} to pick this week`), h('span', 'Picking')),
      h('div', rows.slice(0, most).map(r => h('p', P.tile({ cropId: r.cropId, color: App.state.engine.cropColor(App.state.engine.crop(r.cropId)), label: r.name }), h('b', r.name), any ? h('i', { 'aria-hidden': 'true' }, h('i', { style: { width: `${Math.round(100 * Math.min(1, r.got / (r.want || r.got)))}%` } })) : null,
        h('span', any ? `${said(r.got, r)} of ` : '', `${said(r.want, r)} ${F.unitWord(r.unit === 'lb' ? r.want : Math.round(r.want), r.unit, r.group)}`)))),
      h('footer', h('p', rows.length > most ? `${crops(rows.length - most)} more` : ''), phone() ? null : P.key('Open the forecast', () => App.setView('harvest'))));
  }
  root.LRFTodayCards = { houses, night, picking };
})(window);

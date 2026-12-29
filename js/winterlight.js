/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* When a house tomato sown in winter is likely to be picked first, from the daylight of its first weeks (#351). It stands beside the
 * planned first pick on the Map's card of a bed (js/mapbed.js) and only reads: no date, forecast or offer comes from here.
 *
 *   LRFWinterLight.firstRipe(sow, latitude)   { days, likely, from, to } for a sowing day. No screen: tests/winterlight_test.cjs
 *   LRFWinterLight.of(x)                      the same for a planting (LRFCardKit.read), or null where the figures don't hold
 *   LRFWinterLight.row(light, x, year, press) the likely days under the bed's year, on its scale of months
 *   LRFWinterLight.why(light, x, wide)        what the days are counted from, beside the plan's own
 */
(function (root) {
  'use strict';
  const climate = () => root.LRFClimate || require('./climate.js');
  const DAY = 864e5, FIRST = 84, SIDE = 10, HOME = 41.63;
  /* Days from sowing to the first ripe fruit = BASE + SHADE / the mean daylight of the first 12 weeks, in MJ a square metre a day above
     the clouds. Fitted to seven sowings of full-size tomatoes in heated New England houses: Connecticut Agricultural Experiment Station
     Bulletin 990 (Gent, 2003), page 5, and University of Connecticut, "Scheduling a greenhouse tomato crop" (McAvoy). Six lie within 3
     days of it; one, in a warm and sunny spring, was 11 days sooner. */
  const BASE = 81.7, SHADE = 1003.5;
  /** Farther north or south than this the seven sowings say nothing. */
  const NORTH = 46, SOUTH = 38;

  const add = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const text = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const between = (a, b) => Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / DAY);
  /** The day's light above the clouds: clearSky gives three quarters of it, in mol. */
  const daylight = (d, latitude) => climate().clearSky(latitude, text(d)).light / (0.75 * 2.06);
  function firstRipe(sow, latitude = HOME) {
    let sum = 0;
    for (let i = 0; i < FIRST; i++) sum += daylight(add(sow, i), latitude);
    const days = Math.round(BASE + SHADE * FIRST / sum), likely = add(sow, days);
    return { days, likely, from: add(likely, -SIDE), to: add(likely, SIDE), latitude };
  }
  /** How far the planned first pick falls outside the likely days: sooner is below 0, inside them 0. */
  const apart = (light, first) => (first < light.from ? -between(first, light.from) : first > light.to ? between(light.to, first) : 0);

  const api = { firstRipe, apart };
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
    return;
  }

  const App = root.LRFApp, UI = root.LRFUI, K = root.LRFCardKit, Parts = root.LRFParts, { h, s, day } = UI;
  const words = light => `${day(light.from)} to ${light.from.getMonth() === light.to.getMonth() ? light.to.getDate() : day(light.to)}`;
  /** Only where the figures were taken: a full-size tomato in a heated house, sown from October to March, with nothing picked yet. */
  function of(x) {
    const { p, r, sow } = x, e = K.eng(), g = e.gardenOf(r.b), place = root.LRFPlanShape.place((App.state.plan.settings || {}).place), latitude = place ? place.lat : HOME;
    if (p.cropId !== 'tomato' || !sow || ![9, 10, 11, 0, 1, 2].includes(sow.getMonth()) || e.envOf(r.b) !== 'heated' || (g && g.frost) || !(r.harvestDays > 0)) return null;
    if (latitude > NORTH || latitude < SOUTH || (p.failed && p.failed.on) || App.harvestEntries().some(q => q.plantingId === p.id)) return null;
    return firstRipe(sow, latitude);
  }

  function row(light, x, year, press) {
    const off = apart(light, x.r.first), a = year.at(add(light.from, -5)), z = year.at(add(light.to, 5));
    return h('button.np-light', { type: 'button', dataset: { hook: 'gc-light' }, title: 'Where these days come from', onclick: press },
      h('i', { style: { left: `${a}px`, width: `${z - a}px` } }), h('span', h('small', 'Likely First Pick'), h('b', words(light))),
      off ? h('em', `${K.plural(Math.abs(off), 'day')} ${off < 0 ? 'later' : 'sooner'}`) : null, Parts.icon('right'));
  }

  // ── the year's daylight as a hill, with the planting's days on it ──
  const TALL = 226, FOOT = TALL - 22;
  function hill(light, x, W) {
    const a = new Date(x.sow.getFullYear(), x.sow.getMonth(), 1), z = new Date(a.getFullYear(), a.getMonth() + 8, 1), days = between(a, z), X = d => between(a, d) / days * W;
    const low = daylight(new Date(a.getFullYear(), 11, 21), light.latitude), high = daylight(new Date(a.getFullYear(), 5, 21), light.latitude);
    const Y = d => FOOT - 26 - (daylight(d, light.latitude) - low) / (high - low) * 82, f = v => v.toFixed(1), end = add(x.sow, FIRST);
    const ridge = (from, to, down = 0) => {
      const at = [];
      for (let d = from; d < to; d = add(d, 3)) at.push(d);
      return 'M' + [...at, to].map(d => `${f(X(d))} ${f(Y(d) + down)}`).join('L');
    };
    const land = (from, to) => `${ridge(from, to)}L${f(X(to))} ${FOOT}L${f(X(from))} ${FOOT}Z`, fade = (id, ...stops) => s('linearGradient', { id }, ...stops.map(([offset, color, o]) => s('stop', { offset, 'stop-color': color, 'stop-opacity': o })));
    const left = X(light.from) - 9, shaft = X(light.to) + 9 - left, all = land(a, z);
    const svg = s('svg', { viewBox: `0 0 ${W} ${FOOT}`, 'aria-hidden': 'true' },
      s('defs', fade('np-light-low', [0, '#3d8f60', 0], [0.5, '#3d8f60', 0.9], [1, '#3d8f60', 0]), fade('np-light-high', [0, '#c9e08c', 0], [0.5, '#c9e08c', 0.95], [1, '#c9e08c', 0]), s('clipPath', { id: 'np-light-land' }, s('path', { d: all }))),
      s('path', { class: 'land', d: all }), s('path', { class: 'first', d: land(x.sow, end) }),
      s('g', { 'clip-path': 'url(#np-light-land)' }, ...[1, 2, 3, 4].map(i => s('path', { class: 'line', d: ridge(a, z, i * 17), 'stroke-width': 2.6 - i * 0.45, opacity: 0.5 - i * 0.07 }))),
      s('rect', { x: left, y: 26, width: shaft, height: FOOT - 26, fill: 'url(#np-light-high)' }),
      s('g', { 'clip-path': 'url(#np-light-land)' }, s('rect', { x: left, y: 0, width: shaft, height: FOOT, fill: 'url(#np-light-low)' })));
    const pin = (d, name, up) => h('span.pin', { style: { left: `${f(X(d))}px`, top: `${f(Y(d) - up)}px`, height: `${up}px` } }, h('span', h('small', name), h('b', day(d))));
    const months = Array.from({ length: 8 }, (_, i) => new Date(a.getFullYear(), a.getMonth() + i, 1)), half = 74;
    return h('div.np-light-hill', svg, pin(x.sow, 'Sown', 46), x.from < light.from ? pin(x.from, 'Planted', 56) : null,
      h('b.ripe', { style: { left: `${f(K.clamp(X(light.likely), half, W - half))}px` } }, words(light)),
      h('span.twelve', { style: { left: `${f((X(x.sow) + X(end)) / 2)}px` } }, 'First 12 Weeks'),
      months.map(d => h('span.month', { style: { left: `${f(X(d))}px` } }, UI.MONTHS[d.getMonth()].slice(0, 3))));
  }
  function why(light, x, W) {
    const { first } = x.r, off = apart(light, first), line = (name, under, value) => h('div', h('dt', h('b', name), h('small', under)), h('dd', value));
    return [hill(light, x, W),
      h('dl.np-light-two', line('By Winter Light', `${light.days} days from sowing, give or take ${SIDE}`, words(light)), line('Your Plan', `${K.dayDiffWords(first, x.from)} from planting`, day(first))),
      h('p.np-light-says' + (off ? '.far' : ''), h('b', off ? `Your plan is ${K.plural(Math.abs(off), 'day')} ${off < 0 ? 'sooner' : 'later'} than this` : 'Your plan is inside these days'), h('span', 'No date in your plan moves.')),
      h('p.np-light-from', 'The less light a seedling gets in its first 12 weeks, the longer it takes. Worked out from full-size tomatoes in heated Connecticut houses, and not yet checked against a crop of yours.')];
  }

  root.LRFWinterLight = { ...api, of, row, why };
})(typeof window === 'object' ? window : globalThis);

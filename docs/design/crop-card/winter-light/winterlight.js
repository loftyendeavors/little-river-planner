/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* A drawing, not a build. When a house tomato sown in winter is likely to ripen, from the daylight of its first weeks.
 * It only reads: no date in the plan comes from here.
 */
(function (root) {
  'use strict';
  const DAY = 864e5, WEEKS = 12, EITHER_SIDE = 10;
  /** Days from sowing to the first ripe fruit = BASE + SHADE / daylight, fitted to seven sowings in heated New England houses (README.md). */
  const LAT = 41.63;
  const FIT = { base: 81.7, shade: 1003.5 };
  /** The sun's energy on a level place above the clouds, for one day, in MJ a square metre. */
  function sun(date) {
    const n = Math.round((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(date.getFullYear(), 0, 0)) / DAY);
    const p = LAT * Math.PI / 180, tilt = 0.409 * Math.sin(2 * Math.PI * n / 365 - 1.39), half = Math.acos(-Math.tan(p) * Math.tan(tilt));
    return 37.6 * (1 + 0.033 * Math.cos(2 * Math.PI * n / 365)) * (half * Math.sin(p) * Math.sin(tilt) + Math.cos(p) * Math.cos(tilt) * Math.sin(half));
  }
  const add = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  /** { days, likely, from, to, words } for a sowing day. */
  function firstRipe(sow) {
    let sum = 0;
    for (let i = 0; i < WEEKS * 7; i++) sum += sun(add(sow, i));
    const days = Math.round(FIT.base + FIT.shade * WEEKS * 7 / sum), likely = add(sow, days), from = add(likely, -EITHER_SIDE), to = add(likely, EITHER_SIDE), { day } = root.LRFUI;
    return { days, likely, from, to, words: `${day(from)} to ${from.getMonth() === to.getMonth() ? to.getDate() : day(to)}` };
  }
  /** Only where the figures were taken: a full-size tomato, in a heated house, sown from October to March, not picked yet. */
  function of(x) {
    const { p, r, sow } = x, winter = sow && [9, 10, 11, 0, 1, 2].includes(sow.getMonth());
    const garden = root.LRFApp.state.plan.gardens.find(g => g.id === r.b.gardenId);
    return p.cropId === 'tomato' && winter && garden && garden.type === 'greenhouse' && !garden.frost && r.harvestDays > 0 ? firstRipe(sow) : null;
  }
  root.LRFWinterLight = { firstRipe, of };
})(window);

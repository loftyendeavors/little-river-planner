/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The two frosts of a place, from the weather station nearest to it.
 *
 * The figures are NOAA's normals for 1991 to 2020 (readers/frosts.txt, written by tools/build_frosts.py): the middle day of the last night of
 * 32 °F in spring and of the first in fall. Half of the years freeze after the one, and half before the other, so they are a place to start
 * from and the grower's own days win. The list is fetched when it is first asked for.
 *
 *   LRFFrostDays.near({ lat, lon })   { name, miles, last: '04-16', first: '10-30' }; mild: hardly ever a freeze; always: a freeze in any month;
 *                                     null where no station stands within FAR miles
 *   LRFFrostDays.nearest(text, place) the same from the list's own text. No DOM: it runs in Node
 */
(function (root) {
  'use strict';
  const FAR = 60;   // miles: past this a station says little of a farm's own frost
  const RAD = Math.PI / 180;
  const milesTo = (a, lat, lon) => {
    const half = Math.sin((lat - a.lat) * RAD / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(lat * RAD) * Math.sin((lon - a.lon) * RAD / 2) ** 2;
    return 7917.5 * Math.asin(Math.sqrt(half));
  };
  const day = md => `${md.slice(0, 2)}-${md.slice(2)}`;
  function nearest(text, place) {
    let best = null, miles = FAR;
    for (const line of text.split('\n')) {
      const cut = line.split(' ', 4), far = cut.length === 4 ? milesTo(place, cut[0] / 100, cut[1] / 100) : Infinity;
      if (far < miles) [best, miles] = [line, far];
    }
    if (!best) return null;
    const [, , last, first, ...name] = best.split(' '), said = { name: name.join(' '), miles: Math.round(miles) };
    if (last === '-') return { ...said, mild: true, last: '01-01', first: '12-31' };
    if (last === '!') return { ...said, always: true, last: '', first: '' };
    return { ...said, last: day(last), first: day(first) };
  }
  let asked = null;
  async function near(place) {
    asked = asked || root.fetch('readers/frosts.txt').then(answer => {
      if (!answer.ok) throw new Error('The list of frosts could not be reached.');
      return answer.text();
    });
    try {
      return nearest(await asked, place);
    } catch (error) {
      asked = null;   // asked again the next time
      throw error;
    }
  }
  const api = { near, nearest };
  root.LRFFrostDays = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);

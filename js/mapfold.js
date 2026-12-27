/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* A big field on the Map, laid in rows (#1414).
 *
 * A garden with more beds side by side than the page has room for is read like lines of writing: the first bed at the upper left, one row under the
 * other, and a row ends at a full ten, with a wider path after every ten. There are as few rows as show a bed's number in it, and they share the
 * height of the page. Beds that lie west to east stand under each other instead, so there the lines go down and the next one is to the right.
 * It stays one garden: only where its beds are drawn changes, and nothing of it is saved.
 *
 *   LRFMapFold.rows(n, { wide, high, apart, phone })   how n beds are laid on a page of wide by high pixels, `wide` being the way the beds follow each
 *                             other: { per, lines, long, head, path, gap }, or null where one row shows them well enough
 *       per, lines            beds in a row, and how many rows
 *       long                  how long the longest bed is drawn, in the Map's units
 *       head                  the room over each ten for its numbers, on a phone, where a bed has none for its own
 *       path, gap             past a full ten, more than from bed to bed; between two rows
 *       down                  the beds follow each other down the page
 *   LRFMapFold.place(fold, i, { long, apart })         where the bed that comes i-th stands: [across, along], from the garden's corner
 *   LRFMapFold.size(fold, n, { long, apart })          how much ground they take, their edge with them: [across, along]
 *   LRFMapFold.TEN
 *
 * Only + - * / are used, so the same page gives the same rows in every browser. No DOM: it runs in the browser and in Node.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LRFMapFold = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const TEN = 10, THICK = 14.6, EDGE = 5, PATH = 7, GAP = 9;
  const LONG = [40, 190], MOST = 2.4;     // how long a bed is drawn (a shorter one is refused where a garden's measures are saved); the most the whole farm is enlarged
  const DESK = { one: 20, least: 30 };    // how wide a bed must come out, in pixels: for its name, to stay in one row; for its number too, once there are rows
  const HAND = { one: 13, least: 13, head: 15, gap: 4, tall: 1.5 };   // on a phone: a photo is enough, each ten says its numbers over it, and the farm may go on under the keys

  const across = ({ per, path }, apart) => 2 * EDGE + (per - 1) * apart + THICK + (Math.ceil(per / TEN) - 1) * path;
  const along = ({ lines, head, gap, down }, long) => 2 * EDGE + lines * (long + (down ? 0 : head)) + (lines - 1) * gap;

  function rows(n, { wide, high, apart = 18.6, phone = false, down = false }) {
    const want = phone ? HAND : DESK, one = wide / across({ per: n, path: 0 }, apart);
    if (n <= TEN || one * THICK >= want.one) return null;
    let best = null;
    for (let r = 2, last = 0; last !== TEN; r++) {
      const per = Math.ceil(n / r / TEN) * TEN;
      if (per === last) continue;
      last = per;
      // the numbers over a ten are as large as the letters of a name, whatever the scale
      const plain = wide / across({ per, path: PATH }, apart), head = phone ? Math.round(HAND.head / Math.min(MOST, plain)) : 0;
      const fold = { per, lines: Math.ceil(n / per), head, path: down && head ? head + HAND.gap : PATH, gap: phone && !down ? HAND.gap : GAP, down };
      const scale = Math.min(MOST, wide / (across(fold, apart) + (down ? head : 0)), high * (phone ? HAND.tall : 1) / along(fold, LONG[0]));
      if (!best || scale > best.scale + 1e-9) best = { scale, fold };
      if (scale * THICK >= want.least - 0.5) break;
    }
    const { scale, fold } = best, bare = along(fold, 0);
    return { ...fold, long: Math.max(LONG[0], Math.min(LONG[1], Math.floor((high / scale - bare) / fold.lines * 10) / 10)) };
  }
  function place(fold, i, { long, apart }) {
    const at = i % fold.per, line = (i - at) / fold.per, over = fold.down ? 0 : fold.head;
    return [EDGE + (fold.down ? fold.head : 0) + at * apart + Math.floor(at / TEN) * fold.path, EDGE + over + line * (long + over + fold.gap)];
  }
  const size = (fold, n, { long, apart }) => [across({ ...fold, per: Math.min(fold.per, n) }, apart) + (fold.down ? fold.head : 0), along(fold, long)];

  return { rows, place, size, TEN };
});

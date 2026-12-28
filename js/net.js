/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — flower crates under a net: how many plants a crate holds, counted by the net's squares.
 *
 * Flowers in crates grow up through a net of 6 inch squares, stretched over a row of crates, and a plant stands in the middle of a
 * square. A crate is not a whole number of squares wide, so what one holds depends on where it stands under the net. The net is laid
 * where the crates hold the most plants, and none nearer to a crate's side than it has to be.
 *
 *   crops[].netPer        plants to a square: 0.5 (every other square), 1, 2 …, said once for each flower
 *   plantings[].net       { v: 1, per?, mix?, lines?, turn? }
 *     per    for this planting only, over its flower's own
 *     mix    the plantings that stand in the same crates together say the same mix, and each says which squares are its own:
 *     lines  the lines along the row it stands in, from 0; without it, every line
 *     turn   [k, n]: along those lines, every n-th square, starting with the k-th
 *
 * Measures are in inches here. Nothing here touches the page or the plan.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LRFNet = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const SQUARE = 6, EPS = 1e-6;
  /** Feet as inches, to the quarter: a crate is kept in feet, and 1.333 ft is 16 inches. */
  const inches = ft => Math.round(ft * 48) / 4;
  const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const whole = v => typeof v === 'number' && Number.isInteger(v);
  /** Plants to a square: every other square, or a whole number up to 9. Anything else is not a figure. */
  const perOf = v => (v === 0.5 || (whole(v) && v >= 1 && v <= 9) ? v : null);

  // The places tried for the net put a plant line on half inches. A line this near a crate's side, or nearer, has no room to root.
  const STEP = 0.5, SIDE = 1;
  /**
   * The plant lines of one direction of the net: for each of `n` crates in a run, the lines whose middle stands in it, numbered from
   * the first line that holds anything. The net is laid where the crates hold most, and of those places where the plant nearest to a
   * crate's side stands farthest from it. A line that falls between two crates holds nothing.
   */
  function linesUnder(size, gap, n) {
    const pitch = size + gap;
    let best = null;
    for (let shift = 0; shift > -SQUARE; shift -= STEP) {
      const crates = [];
      let near = Infinity, held = 0;
      for (let c = 0; c < n; c++) {
        const start = c * pitch, list = [];
        for (let i = Math.floor((start - shift) / SQUARE) - 1; shift + i * SQUARE + SQUARE / 2 <= start + size + EPS; i++) {
          const at = shift + i * SQUARE + SQUARE / 2, side = Math.min(at - start, start + size - at);
          if (side < SIDE - EPS) continue;
          near = Math.min(near, side);
          held++;
          list.push(i);
        }
        crates.push(list);
      }
      if (held && (!best || held > best.held || (held === best.held && near > best.near + EPS))) best = { shift, crates, near, held };
    }
    if (!best) return { shift: 0, crates: Array.from({ length: n }, () => []), near: 0, held: 0 };
    const first = Math.min(...best.crates.flat());
    return { ...best, crates: best.crates.map(list => list.map(i => i - first)), shift: best.shift + first * SQUARE };
  }

  /** The group's own way of standing: how many crates stand side by side under one net, and whether the net runs on over the next line of them. */
  function standing(layout, count) {
    const l = isObj(layout) ? layout : {}, across = whole(l.across) && l.across > 0 ? l.across : 0, columns = whole(l.columns) && l.columns > 0 ? l.columns : 0;
    const gap = typeof l.gapFt === 'number' && l.gapFt >= 0 && l.gapFt <= 100 ? inches(l.gapFt) : 0;
    const under = across && across < (columns || Infinity) ? across : 0;
    return { gap, wide: Math.max(1, under || columns || count), runsOn: !!under };
  }

  /** Which squares are this planting's: `i` counted along the whole net, `line` the square's line inside its own crate. Null for one that is not, else its number among its own. */
  function ownSquare(rec) {
    const lines = isObj(rec) && Array.isArray(rec.lines) ? new Set(rec.lines.filter(whole)) : null;
    const turn = isObj(rec) && Array.isArray(rec.turn) && whole(rec.turn[0]) && whole(rec.turn[1]) && rec.turn[1] > 0 ? [((rec.turn[0] % rec.turn[1]) + rec.turn[1]) % rec.turn[1], rec.turn[1]] : [0, 1];
    return (i, line) => (!lines || lines.has(line)) && (i + line) % turn[1] === turn[0] ? Math.floor((i + line) / turn[1]) : null;
  }

  const laid = new Map();
  /** The squares of `n` crates, one after another from the start of a net: [{ i, j, line, crate }], and how near a plant comes to a side. */
  function squares({ w, l, n, layout, seat = 0 }) {
    const crates = Math.max(0, Math.floor(n)), at = whole(seat) && seat > 0 ? seat : 0, { gap, wide, runsOn } = standing(layout, crates + at);
    const key = [w, l, gap, wide, runsOn, crates, at].join('|');
    if (laid.has(key)) return laid.get(key);
    const deep = Math.ceil((crates + at) / wide), X = linesUnder(w, gap, Math.min(wide, crates + at)), Y = linesUnder(l, gap, runsOn ? deep : 1), list = [];
    for (let k = 0; k < crates; k++) {
      const c = (at + k) % wide, r = Math.floor((at + k) / wide), js = Y.crates[runsOn ? r : 0];
      for (const i of X.crates[c]) js.forEach((j, line) => list.push({ i, j, line, crate: k }));
    }
    const out = { list, near: Math.min(X.near, Y.near), shift: [X.shift, Y.shift], gap, wide };
    if (laid.size > 400) laid.clear();
    laid.set(key, out);
    return out;
  }
  /** The squares one planting stands in, as `squares` gives them. At every other square it is every other one of its own, so that no two stand side by side. */
  function planted({ w, l, n, layout, seat, per, net }) {
    const mine = ownSquare(net);
    return squares({ w, l, n, layout, seat }).list.filter(s => {
      const nth = mine(s.i, s.line);
      return nth !== null && !(perOf(per) === 0.5 && nth % 2);
    });
  }
  /** The plants of one planting, `per` to a square: { plants, byCrate, near }. */
  function count(o) {
    const byCrate = new Array(Math.max(0, Math.floor(o.n))).fill(0), each = Math.max(1, perOf(o.per) || 1);
    for (const s of planted(o)) byCrate[s.crate] += each;
    return { plants: byCrate.reduce((a, b) => a + b, 0), byCrate, near: squares(o).near };
  }
  /** Do two plantings of one mix claim a square of the same crates? */
  function meet(a, b, box) {
    const x = ownSquare(a), y = ownSquare(b);
    return squares(box).list.some(s => x(s.i, s.line) !== null && y(s.i, s.line) !== null);
  }

  // ── several flowers in the same crates ──
  const ARRANGE = Object.freeze(['middle', 'lines', 'mixed']);
  /**
   * Which squares each flower takes, for `k` flowers over crates of `lines` lines. The first flower is the tall one.
   *   middle  the first flower in the inner lines, the others by turns in the outer two
   *   lines   whole lines for each flower, the first one in the middle and taking the line that is over
   *   mixed   the first flower in every other square, the others by turns in the squares between
   * Gives one { lines?, turn? } a flower, or null where there are more flowers than lines to give them.
   */
  function arrange(how, k, lines = 4) {
    if (!whole(k) || k < 1 || !ARRANGE.includes(how)) return null;
    if (k === 1) return [{}];
    if (how === 'mixed') return Array.from({ length: k }, (_, i) => ({ turn: i ? [2 * i - 1, 2 * (k - 1)] : [0, 2] }));
    if (how === 'middle' && lines >= 3) {
      const inner = Array.from({ length: lines - 2 }, (_, i) => i + 1), outer = [0, lines - 1];
      return [{ lines: inner }, ...Array.from({ length: k - 1 }, (_, i) => (k === 2 ? { lines: outer } : { lines: outer, turn: [i, k - 1] }))];
    }
    if (k > lines) return null;
    const share = Array.from({ length: k }, (_, i) => Math.floor(lines / k) + (i < lines % k ? 1 : 0));
    // the first flower stands in the middle of the others, so the tall one does not shade a side
    const order = Array.from({ length: k }, (_, i) => i).slice(1), before = order.slice(0, Math.ceil(order.length / 2)), out = new Array(k);
    let line = 0;
    for (const i of [...before, 0, ...order.slice(before.length)]) out[i] = { lines: Array.from({ length: share[i] }, () => line++) };
    return out;
  }

  return { SQUARE, ARRANGE, inches, perOf, standing, squares, planted, count, meet, arrange };
});

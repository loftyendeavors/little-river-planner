/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — bed top widths and where each drip line lies (#1122).
 *
 * Pure functions, no DOM, no storage. Usable from Node and from the browser (Edit layout, commit, and the crop card).
 *
 *   settings.bedTopIn    farm-wide width of a bed's top in inches (6 to 360); absent uses each bed's own width
 *   beds[].topIn         one bed's own top width in inches (6 to that bed's width); absent follows settings.bedTopIn
 *   plantings[].tapeAt   each drip line's offset in inches from the middle of the bed's top, in order across the bed,
 *                        to a tenth; absent uses the usual places
 *
 * A bed's top is never read by js/engine.js for row counts, plants, yield, area, water, feed, or money.
 * A bed has one header: places are read from and written to the planting LRFWaterFeed.linesOf names (`by`),
 * usual places are worked from `by`'s rows, and a move writes `tapeAt` alone (never `tapeLines` or `tapeLinesAt`).
 */
(function (root) {
  'use strict';

  const node = typeof module === 'object' && module.exports;
  const waterFeed = () => (node ? require('./waterfeed.js') : root.LRFWaterFeed);

  const MIN_TOP = 6;
  const MAX_TOP = 360;
  const EDGE_CLEAR = 0.5;
  const LINE_CLEAR = 1;

  function clamp(value, lo, hi) {
    return Math.min(hi, Math.max(lo, value));
  }

  /** Round to the nearest tenth of an inch, avoiding -0. */
  function tidy(value) {
    const rounded = Math.round(value * 10) / 10;
    return Object.is(rounded, -0) ? 0 : rounded;
  }

  /** Format a non-negative inch offset to the nearest half inch for readouts. */
  function halfText(value) {
    const rounded = Math.round(value * 2) / 2;
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  }

  /** Whether two lists of line positions agree within rounding tolerance (0.06 in). */
  function same(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
      return false;
    }
    return a.every((v, i) => Math.abs(v - b[i]) < 0.06);
  }

  /** Whether two raw tapeAt values are identical entry for entry. */
  function sameList(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b)) {
      return a === b;
    }
    if (a.length !== b.length) {
      return false;
    }
    return a.every((v, i) => v === b[i]);
  }

  /** Valid bed-level top width in inches, or null when unset/invalid. */
  function ownTop(bed) {
    if (!bed || typeof bed.topIn !== 'number' || !Number.isFinite(bed.topIn)) {
      return null;
    }
    return bed.topIn >= MIN_TOP ? bed.topIn : null;
  }

  /** Valid farm-wide bed top width in inches (6 to 360) from a plan, engine, or settings object, or null. */
  function farmTop(source) {
    if (!source || typeof source !== 'object') {
      return null;
    }
    const settings = source.plan && source.plan.settings
      ? source.plan.settings
      : source.settings && typeof source.settings === 'object'
        ? source.settings
        : source;
    const raw = settings && settings.bedTopIn;
    if (typeof raw !== 'number' || !Number.isFinite(raw)) {
      return null;
    }
    return raw >= MIN_TOP && raw <= MAX_TOP ? raw : null;
  }

  /** Effective bed top width in inches: bed's own, else farm's, else bed width; never wider than the bed. */
  function topOf(bed, source) {
    if (!bed) {
      return 0;
    }
    const widthIn = Number.isFinite(+bed.w) && +bed.w > 0 ? +bed.w * 12 : 0;
    if (!(widthIn > 0)) {
      return 0;
    }
    const own = ownTop(bed);
    const farm = farmTop(source);
    const chosen = own != null ? own : farm != null ? farm : widthIn;
    return Math.min(widthIn, chosen);
  }

  /**
   * Where rows lie across the bed's top, in inches from its edge, centred at their row spacing.
   * When (rows - 1) * spacing exceeds the top width, rows are spaced as far apart as the top allows and fits is false.
   */
  function rowsAcross(eng, bed, planting, calcResult) {
    const W = topOf(bed, eng);
    const r = calcResult || (eng && planting ? eng.calc(planting) : null);
    if (!r || !(W > 0) || (eng && eng.isSoilBed && !eng.isSoilBed(bed))) {
      return { W, gap: 0, at: [], from: 0, count: 0, need: 0, fits: true, n: 0, rowSp: 0 };
    }
    const foot = eng.footprint(planting, r);
    const n = foot && foot.rows ? foot.rows.total : Math.max(1, r.totalRows || r.rows || 1);
    const rowSp = Number.isFinite(+r.rowSp) && +r.rowSp > 0 ? +r.rowSp : 12;
    const need = (n - 1) * rowSp;
    const fits = need <= W + 0.1;
    let gap = 0;
    if (n >= 2) {
      gap = fits ? rowSp : Math.max(W / n, (W - 9) / (n - 1));
    }
    const start = (W - (n - 1) * gap) / 2;
    const at = Array.from({ length: n }, (_, k) => start + k * gap);
    return {
      W,
      gap,
      at,
      from: foot && foot.rows ? foot.rows.start : 0,
      count: foot && foot.rows ? foot.rows.count : n,
      need,
      fits,
      n,
      rowSp,
    };
  }

  /** Index of the row in R.at closest to position y (inches from the bed top's edge). */
  function nearestRowIndex(y, R) {
    let best = 0;
    for (let k = 1; k < R.at.length; k++) {
      if (Math.abs(R.at[k] - y) < Math.abs(R.at[best] - y)) {
        best = k;
      }
    }
    return best;
  }

  /** Position (inches from edge) of the row nearest to y. */
  function beside(y, R) {
    if (!R || !R.at || !R.at.length) {
      return 0;
    }
    return R.at[nearestRowIndex(y, R)];
  }

  /** How far from its row a line beside it usually lies: 4 in, or a third of the row spacing where rows stand closer. */
  const besideBy = R => (R.n > 1 ? Math.min(4, R.gap / 3) : 4);

  /**
   * Usual places for n drip lines over rows R, each as { row, off } (row index and offset in inches from that row):
   *   2 or 3 on 2 rows  one beside each row, 4 in from it (or a third of row spacing where less): 2 lie on the inner sides,
   *                     where the roots of both rows meet; with 3 those two lie outside and the third midway
   *   n === rows        2 in beside each row, all on one side (flipping an edge row inside if it would fall off)
   *   n === 2 * rows    4 in either side of each row (or a third of row spacing where less)
   *   n === rows - 1    midway between rows
   *   any other count   evenly across the top
   */
  function usual(n, R) {
    if (!Number.isInteger(n) || n < 1 || !R || !R.at || !R.at.length) {
      return [];
    }
    if (R.n === 2 && n === 2) {
      return [{ row: 0, off: besideBy(R) }, { row: 1, off: -besideBy(R) }];
    }
    if (R.n === 2 && n === 3) {
      return [{ row: 0, off: -besideBy(R) }, { row: 0, off: R.gap / 2 }, { row: 1, off: besideBy(R) }];
    }
    if (n === R.n) {
      return R.at.map((y, k) => ({ row: k, off: y + 2 > R.W - 1 ? -2 : 2 }));
    }
    if (n === 2 * R.n) {
      const dist = besideBy(R);
      const out = [];
      for (let k = 0; k < R.n; k++) {
        out.push({ row: k, off: -dist });
        out.push({ row: k, off: dist });
      }
      return out;
    }
    if (n === R.n - 1) {
      const out = [];
      for (let k = 0; k < n; k++) {
        out.push({ row: k, off: R.gap / 2 });
      }
      return out;
    }
    const out = [];
    for (let k = 0; k < n; k++) {
      const y = (k + 0.5) * R.W / n;
      const row = nearestRowIndex(y, R);
      out.push({ row, off: y - R.at[row] });
    }
    return out;
  }

  /** Lay usual descriptors { row, off } onto the bed top in inches from its edge, clamped 1/2 in clear of edges. */
  function laid(U, R) {
    if (!Array.isArray(U) || !R || !R.at || !R.at.length) {
      return [];
    }
    return U.map(u => tidy(clamp(R.at[u.row] + u.off, EDGE_CLEAR, R.W - EDGE_CLEAR)));
  }

  /** Whether stored offsets from the middle count for n lines on a top of widthIn inches (Rule 10). */
  function validPlaces(raw, n, widthIn) {
    if (!Array.isArray(raw) || raw.length !== n || !(widthIn > 0)) {
      return false;
    }
    const half = widthIn / 2;
    for (let i = 0; i < raw.length; i++) {
      const v = raw[i];
      if (typeof v !== 'number' || !Number.isFinite(v) || Math.abs(v) >= half) {
        return false;
      }
      if (i > 0 && v <= raw[i - 1]) {
        return false;
      }
    }
    return true;
  }

  /**
   * Resolved drip lines and their positions across a bed top for a planting (Rules 8 and 10).
   * Reads the count and header planting `by` from LRFWaterFeed.linesOf, computes usual places from `by`'s rows,
   * and reads `tapeAt` from `by`. Invalid or off-top places show usual without rewriting anything.
   */
  function tapeOf(eng, planting, opts) {
    const W = waterFeed();
    const o = opts || {};
    const r = o.r || (eng && planting ? eng.calc(planting) : null);
    const bed = o.bed || (r && r.b) || (eng && planting ? eng.bedOf(planting.bedId) : null);
    const widthIn = bed ? topOf(bed, eng) : 0;
    const empty = { n: 0, by: null, from: null, R: null, U: [], usual: [], at: [], moved: false, W: widthIn };
    if (!W || !eng || !planting || !bed || !(widthIn > 0) || (eng.isSoilBed && !eng.isSoilBed(bed))) {
      return empty;
    }
    const date = o.date || (r && (r.first || r.field));
    const info = o.linesInfo || W.linesOf(eng, planting, date);
    const n = info && Number.isInteger(info.lines) && info.lines > 0 ? info.lines : 0;
    const by = (info && info.by) || null;
    if (!n || !by) {
      return { ...empty, by, from: (info && info.from) || null };
    }
    const byR = rowsAcross(eng, bed, by);
    if (!byR.n) {
      return { ...empty, by, from: (info && info.from) || null };
    }
    const U = usual(n, byR);
    const u = laid(U, byR);
    const own = validPlaces(by.tapeAt, n, byR.W)
      ? by.tapeAt.map(v => tidy(v + byR.W / 2))
      : null;
    return {
      n,
      by,
      from: (info && info.from) || null,
      R: byR,
      U,
      usual: u,
      at: own || u,
      moved: Boolean(own && !same(own, u)),
      W: byR.W,
    };
  }

  /** Allowed [lo, hi] range in inches from the edge for line i (1 in clear of neighbours, 1/2 in clear of edges). */
  function boundsOf(at, i, widthIn) {
    const lo = i > 0 ? at[i - 1] + LINE_CLEAR : EDGE_CLEAR;
    const hi = i < at.length - 1 ? at[i + 1] - LINE_CLEAR : widthIn - EDGE_CLEAR;
    return lo <= hi ? [lo, hi] : [at[i], at[i]];
  }

  /**
   * Move line i to position v (inches from edge), snapped to whole inches from its nearest row,
   * never past the next line (1 in clear) nor off the top (1/2 in clear) (Rule 7).
   */
  function at_(T, R, i, v) {
    const at = T.at.slice();
    const row = beside(v, R);
    const [lo, hi] = boundsOf(at, i, R.W);
    at[i] = tidy(clamp(row + Math.round(v - row), lo, hi));
    const off = at[i] - beside(at[i], R);
    const said = Math.abs(off) < 0.06 ? 'On the row' : `${halfText(Math.abs(off))} in from the row`;
    return { at, said };
  }

  /**
   * Move line i by a typed distance in inches from its nearest row (may be a half inch, Rule 7),
   * keeping its current side of that row unless `side` (-1 or 1) is given.
   */
  function atTyped(T, R, i, inches, side) {
    if (typeof inches !== 'number' || !Number.isFinite(inches) || inches < 0) {
      return null;
    }
    const at = T.at.slice();
    const row = beside(at[i], R);
    const dir = side === -1 || side === 1 ? side : (Math.sign(at[i] - row) || 1);
    const [lo, hi] = boundsOf(at, i, R.W);
    at[i] = tidy(clamp(row + dir * inches, lo, hi));
    const off = at[i] - beside(at[i], R);
    const said = Math.abs(off) < 0.06 ? 'On the row' : `${halfText(Math.abs(off))} in from the row`;
    return { at, said };
  }

  /** Lay every line as line i lies: the same distance from its own row, on the matching side of it. */
  function alike(T, R, i) {
    if (!T || !T.U || !T.U[i] || !R || !R.at || !R.at.length) {
      return T && T.at ? T.at.slice() : [];
    }
    const u = T.U[i];
    const rel = T.at[i] - R.at[u.row];
    const sideOf = v => Math.sign(v.off) || (R.at[v.row] < R.W / 2 ? 1 : -1);
    const out = Math.sign(rel || 1) * sideOf(u);
    const dist = Math.abs(rel);
    const raw = T.U.map(v => clamp(R.at[v.row] + sideOf(v) * out * dist, EDGE_CLEAR, R.W - EDGE_CLEAR));
    for (let k = 1; k < raw.length; k++) {
      if (raw[k] < raw[k - 1] + LINE_CLEAR) {
        const mid = (raw[k - 1] + raw[k]) / 2;
        raw[k - 1] = clamp(mid - LINE_CLEAR / 2, EDGE_CLEAR, R.W - EDGE_CLEAR);
        raw[k] = clamp(mid + LINE_CLEAR / 2, EDGE_CLEAR, R.W - EDGE_CLEAR);
      }
    }
    for (let k = 1; k < raw.length; k++) {
      if (raw[k] < raw[k - 1] + LINE_CLEAR) {
        raw[k] = raw[k - 1] + LINE_CLEAR;
      }
    }
    if (raw.length && raw[raw.length - 1] > R.W - EDGE_CLEAR) {
      raw[raw.length - 1] = R.W - EDGE_CLEAR;
      for (let k = raw.length - 2; k >= 0; k--) {
        if (raw[k] > raw[k + 1] - LINE_CLEAR) {
          raw[k] = Math.max(EDGE_CLEAR, raw[k + 1] - LINE_CLEAR);
        }
      }
    }
    return raw.map(tidy);
  }

  // ── the bed's card: on the rows or between them, a line an inch nearer or farther, and the same for a crop's other beds ──
  const NEAR = 0.1;
  const offRow = (v, R) => Math.abs(v - beside(v, R));
  /** The row before the gap a line lies midway in, or -1. */
  function midwayAfter(v, R) {
    return R.at.findIndex((y, k) => k < R.n - 1 && Math.abs(v - y - R.gap / 2) < NEAR);
  }

  /** 'between' where every line lies between two rows and farther from both than a line beside a row would; else 'rows'. */
  function sideOf(at, R) {
    const between = v => v > R.at[0] && v < R.at[R.n - 1] && offRow(v, R) > R.gap / 3 + NEAR;
    return at.length && R.n > 1 && at.every(between) ? 'between' : 'rows';
  }

  /** So many places spread over a number of gaps or rows, first to last. */
  const spread = (n, over) => Array.from({ length: n }, (_, k) => Math.floor((k + 0.5) * over / n));

  /**
   * Every line laid on the one side or the other, as { n, at }. Between: one line midway in each gap. On the rows: the crop's
   * usual count where it gives each row a line, else both sides of each of two rows, or one beside each of more. Never more
   * than `most`: in a bed with more rows than that they are spread over it.
   */
  function onSide(side, R, usualCount, most) {
    if (side === 'between') {
      const gaps = R.n - 1, n = Math.min(most, gaps);
      return { n, at: spread(n, gaps).map(k => tidy(R.at[k] + R.gap / 2)) };
    }
    if (R.n > 2) {
      const n = Math.min(most, R.n), U = usual(R.n, R);
      return { n, at: laid(spread(n, R.n).map(k => U[k]), R) };
    }
    const n = usualCount >= R.n && usualCount <= most ? usualCount : Math.min(most, 2 * R.n);
    return { n, at: laid(usual(n, R), R) };
  }

  /**
   * Line i one whole inch farther from its row (by 1) or nearer to it (by -1), on the side `side` of it; midway to the next
   * row is the farthest, and there `side` says which of the two rows is its own. Null where it can go no further that way.
   */
  function nudge(at, R, i, by, side) {
    const mid = midwayAfter(at[i], R), row = mid >= 0 && side < 0 ? R.at[mid + 1] : beside(at[i], R), now = Math.abs(at[i] - row), way = Math.sign(tidy(at[i] - row)) || side || 1;
    const next = R.at.some(y => (y - row) * way > NEAR), most = next ? R.gap / 2 : Infinity;
    const wish = Math.min(most, by > 0 ? Math.floor(now + NEAR) + 1 : Math.max(0, Math.ceil(now - NEAR) - 1));
    const [lo, hi] = boundsOf(at, i, R.W), v = tidy(clamp(row + way * wish, lo, hi)), moved = Math.abs(v - row) - now;
    return moved * by > NEAR / 2 ? at.map((x, k) => (k === i ? v : x)) : null;
  }

  /** The same lines over another bed's rows: each as far from the same row, or midway there too. Where they do not fit, the usual places. */
  function carried(at, from, to) {
    const usualThere = laid(usual(at.length, to), to);
    if (from.n !== to.n) {
      return usualThere;
    }
    const there = at.map(v => {
      const mid = midwayAfter(v, from), row = nearestRowIndex(v, from);
      return tidy(mid >= 0 ? to.at[mid] + to.gap / 2 : to.at[row] + v - from.at[row]);
    });
    const fits = there.every((v, i) => v >= EDGE_CLEAR && v <= to.W - EDGE_CLEAR && (!i || v - there[i - 1] >= LINE_CLEAR));
    return fits ? there : usualThere;
  }

  /**
   * The ops that lay lines `at` over rows R in the bed of a planting, as it stands on a day. The bed's count as it is: places
   * alone, on the planting that holds the bed's lines. Another count: this planting's own count, when it was set, and its places.
   */
  function layOps(eng, planting, at, R, date, when) {
    const T = tapeOf(eng, planting, { date });
    if (T.n === at.length) {
      return placeOps(T, carried(at, R, T.R));
    }
    const own = rowsAcross(eng, eng.bedOf(planting.bedId), planting), there = carried(at, R, own);
    const [{ before, after }] = waterFeed().linesOps(eng, planting, at.length, when);
    const { tapeAt } = placed({ usual: laid(usual(at.length, own), own), W: own.W }, there), next = { ...after, tapeAt };
    if (!tapeAt) {
      delete next.tapeAt;
    }
    return [{ before, after: next }];
  }

  /** The plantings of this one's crop in the ground of its garden on a day, one for each soil bed; its own bed's is itself. */
  function cropBeds(eng, planting, date) {
    const { gardenId } = eng.bedOf(planting.bedId), W = waterFeed();
    return eng.plan.beds.filter(b => b.gardenId === gardenId && eng.isSoilBed(b)).map(b => {
      const same = W.bedLinesOn(eng, b, date).plantings.filter(p => p.cropId === planting.cropId);
      return same.find(p => p.id === planting.id) || same[0];
    }).filter(Boolean);
  }

  /**
   * Patch for moving lines (Rule 9): writes `tapeAt` alone (offsets from the middle of the top),
   * or `{ tapeAt: null }` when back to usual. Never writes `tapeLines` or `tapeLinesAt`.
   */
  function placed(T, at) {
    if (!at || same(at, T.usual)) {
      return { tapeAt: null };
    }
    return { tapeAt: at.map(v => tidy(v - T.W / 2)) };
  }

  /**
   * Commit ops for moving lines or resetting back to usual (Rules 8 and 9).
   * Writes `tapeAt` alone onto `T.by` (the header planting) and deletes `tapeAt` when back to usual.
   */
  function placeOps(T, at) {
    const target = T && T.by;
    if (!target) {
      return [];
    }
    const patch = placed(T, at);
    const after = { ...target };
    for (const [key, value] of Object.entries(patch)) {
      if (value == null) {
        delete after[key];
      } else {
        after[key] = value;
      }
    }
    if (sameList(target.tapeAt, after.tapeAt) && ('tapeAt' in target) === ('tapeAt' in after) && target.tapeLines === after.tapeLines) {
      return [];
    }
    return [{ before: target, after }];
  }

  /**
   * Rule 13: a planting moved into a bed loses its own lines and places in the same step when the target bed
   * is held on overlapping days by a planting that did not arrive from the same old bed in the same step.
   * Catches plantings with `tapeAt` even when they hold no `tapeLines` of their own.
   */
  function settleMoved(afterEng, ops) {
    const W = waterFeed();
    const shifts = ops.filter(op => !op.kind && op.before && op.after && op.before.bedId !== op.after.bedId);
    const moved = shifts.filter(op => op.after.tapeLines != null || op.after.tapeLinesAt != null || op.after.tapeAt != null);
    if (!W || !afterEng || !moved.length) {
      return ops;
    }
    const cameFrom = new Map(shifts.map(op => [op.after.id, op.before.bedId]));
    let changed = false;
    const next = ops.map(op => {
      if (!moved.includes(op)) {
        return op;
      }
      const p = afterEng.planting(op.after.id);
      const r = p && afterEng.calc(p);
      if (!r) {
        return op;
      }
      const [a, b] = W.spanOf(afterEng, p, r);
      const held = afterEng.plantingsIn(p.bedId).some(q => {
        if (q.id === p.id) {
          return false;
        }
        const x = afterEng.calc(q);
        if (!x) {
          return false;
        }
        const [c, d] = W.spanOf(afterEng, q, x);
        return c <= b && a <= d && cameFrom.get(q.id) !== op.before.bedId;
      });
      if (!held) {
        return op;
      }
      changed = true;
      const after = { ...op.after };
      delete after.tapeLines;
      delete after.tapeLinesAt;
      delete after.tapeAt;
      return { ...op, after };
    });
    return changed ? next : ops;
  }

  /**
   * Rules 11 and 12: a step that changes a planting's crop or line count, or, by editing the planting or its bed, its
   * rows across the bed or row spacing, and does not itself set new places, removes `tapeAt` in that step. The planting
   * need not be named by the step (another planting's press changes the bed's count, a wider bed the rows): it is then
   * added to it, so one Undo puts everything back. Crop data's spacing is not among these: the drip lines have not moved.
   */
  function settlePlaces(beforeEng, afterEng, ops) {
    if (!beforeEng || !afterEng || !ops.length) {
      return ops;
    }
    const W = waterFeed();
    const named = new Set(ops.filter(op => !op.kind).map(op => (op.after || op.before).id));
    const beds = new Set(ops.filter(op => op.kind === 'bed' && op.before && op.after).map(op => op.after.id));
    const lets = (before, after, edited) => {
      if (before.cropId !== after.cropId) {
        return true;
      }
      if (W ? W.linesOf(beforeEng, before).lines !== W.linesOf(afterEng, after).lines : before.tapeLines !== after.tapeLines) {
        return true;
      }
      const was = edited && beforeEng.calc(before);
      const is = was && afterEng.calc(after);
      return Boolean(is && (!afterEng.isSoilBed(is.b) || was.totalRows !== is.totalRows || Math.abs(was.rowSp - is.rowSp) > 1e-6));
    };
    const without = planting => {
      const cleaned = { ...planting };
      delete cleaned.tapeAt;
      return cleaned;
    };
    let changed = false;
    const next = ops.map(op => {
      if (op.kind || !op.before || !op.after || op.after.tapeAt == null || !sameList(op.before.tapeAt, op.after.tapeAt) || !lets(op.before, op.after, true)) {
        return op;
      }
      changed = true;
      return { ...op, after: without(op.after) };
    });
    for (const p of beforeEng.plan.plantings) {
      if (p.tapeAt == null || named.has(p.id) || !afterEng.planting(p.id) || !lets(p, afterEng.planting(p.id), beds.has(p.bedId))) {
        continue;
      }
      changed = true;
      next.push({ before: p, after: without(p) });
    }
    return changed ? next : ops;
  }

  const api = {
    MIN_TOP,
    MAX_TOP,
    EDGE_CLEAR,
    LINE_CLEAR,
    tidy,
    same,
    ownTop,
    farmTop,
    topOf,
    rowsAcross,
    beside,
    usual,
    laid,
    validPlaces,
    tapeOf,
    boundsOf,
    at_,
    atTyped,
    alike,
    midwayAfter,
    sideOf,
    onSide,
    nudge,
    carried,
    layOps,
    cropBeds,
    placed,
    placeOps,
    settleMoved,
    settlePlaces,
  };

  if (node) {
    module.exports = api;
  } else {
    root.LRFBedLines = api;
  }
})(typeof self !== 'undefined' ? self : globalThis);

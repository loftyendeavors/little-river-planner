/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Counts loose seed in a photo taken from above, seed spread in one layer on something plain. Picture work only: it runs on the
 * device, sends nothing, saves nothing and touches no page. What it gives is an estimate for the grower to accept or put right.
 *
 * How it sees: the surface is what most of each part of the picture looks like, so a shadow across the paper moves with it. What
 * stands out from the surface is seed. The size of one seed comes from the pieces that lie alone, and a piece where seeds touch is
 * counted by how many times that size it is. Seeds that lie on each other hide some of themselves, so a pile counts low: past a
 * point the picture is refused and the seed is to be spread again.
 */
(function (root) {
  'use strict';
  /** One function whole, so that a thread beside the page can be given it as text: a photo takes a phone seconds, and the page must not stand still. */
  function make() {
    /** The longest side worked at. A phone's photo is far larger, and a seed of 10 dots or more is counted no better for it. */
    const SIDE = 1200, FINE_SIDE = 1800;
    /** A seed narrower than this many dots can't be told from a speck or the grain of the paper. */
    const LEAST = 6;
    /** How much lighter one side of a tile must be than the other for a shadow's edge to run through it. */
    const SHADE = 6;
    /** Seeds touching in one piece, past which some are likely to lie under others. */
    const HEAP = 12;
    /** More pieces than anyone tips out to be counted: print, grass, a rug. */
    const MOST = 3000;
    const median = list => {
      const a = Float64Array.from(list).sort(), n = a.length;
      return n ? (n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2) : 0;
    };
    const rank = (list, share) => {
      const a = Float64Array.from(list).sort();
      return a[Math.min(a.length - 1, Math.floor(a.length * share))];
    };

    /** The picture made smaller by averaging, as lightness and two colors (CIE Lab), where equal steps look equally different. */
    function labOf(image, side, box = { x: 0, y: 0, w: image.width, h: image.height }) {
      const { data } = image, k = Math.min(1, side / Math.max(box.w, box.h)), w = Math.max(1, Math.round(box.w * k)), h = Math.max(1, Math.round(box.h * k));
      const sum = new Float32Array(w * h * 3), n = new Float32Array(w * h);
      for (let y = 0; y < box.h; y++) {
        const row = Math.min(h - 1, Math.floor(y * h / box.h)) * w;
        for (let x = 0; x < box.w; x++) {
          const to = row + Math.min(w - 1, Math.floor(x * w / box.w)), from = ((y + box.y) * image.width + x + box.x) * 4;
          sum[to * 3] += data[from];
          sum[to * 3 + 1] += data[from + 1];
          sum[to * 3 + 2] += data[from + 2];
          n[to]++;
        }
      }
      const f = t => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116), light = v => {
        const c = v / 255;
        return c > 0.04045 ? Math.pow((c + 0.055) / 1.055, 2.4) : c / 12.92;
      };
      const L = new Float32Array(w * h), A = new Float32Array(w * h), B = new Float32Array(w * h);
      for (let i = 0; i < w * h; i++) {
        const r = light(sum[i * 3] / n[i]), g = light(sum[i * 3 + 1] / n[i]), b = light(sum[i * 3 + 2] / n[i]);
        const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505), y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089);
        L[i] = 116 * y - 16;
        A[i] = 500 * (x - y);
        B[i] = 200 * (y - z);
      }
      return { w, h, k: w / box.w, planes: [L, A, B] };
    }

    /**
     * The surface under the seed: the middle value of each tile's dots that are not seed (skip), evened out with its neighbors. A tile
     * with too little bare surface left to go by takes what the ones around it say. lean: 1 where seed stands above the surface in this
     * plane, -1 where below. The surface is then read from the other end, so seed not yet found doesn't pull it over.
     */
    function surface(plane, w, h, size, skip, lean) {
      const tw = Math.ceil(w / size), th = Math.ceil(h / size), pace = Math.max(1, Math.floor(size / 20));
      let tiles = new Float32Array(tw * th).fill(NaN);
      for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
        const list = [];
        let seen = 0;
        for (let y = ty * size; y < Math.min(h, (ty + 1) * size); y += pace) for (let x = tx * size; x < Math.min(w, (tx + 1) * size); x += pace) {
          seen++;
          if (!skip || !skip[y * w + x]) list.push(plane[y * w + x]);
        }
        if (list.length > seen * 0.15) tiles[ty * tw + tx] = lean ? rank(list, 0.5 - lean * 0.22) : median(list);
      }
      const around = (tx, ty) => {
        const list = [];
        for (let y = Math.max(0, ty - 1); y <= Math.min(th - 1, ty + 1); y++) for (let x = Math.max(0, tx - 1); x <= Math.min(tw - 1, tx + 1); x++) if (!Number.isNaN(tiles[y * tw + x])) list.push(tiles[y * tw + x]);
        return list;
      };
      for (let turn = 0; turn < tw + th && tiles.some(Number.isNaN); turn++) tiles = tiles.map((v, i) => {
        const list = Number.isNaN(v) ? around(i % tw, Math.floor(i / tw)) : [];
        return list.length ? list.reduce((a, c) => a + c, 0) / list.length : v;
      });
      const even = tiles.map((v, i) => median(around(i % tw, Math.floor(i / tw))));
      return { size, tw, th, even };
    }

    /**
     * How far each dot stands out from the surface under it. Across a shadow's edge the surface is any shade between the lit side and the
     * dark one, so a dot there is held against the nearest of those and the edge itself is not taken for seed.
     */
    function standOut(planes, w, h, size, skip, lean, d) {
      const under = planes.map((p, k) => surface(p, w, h, size, skip, lean && lean[k])), { tw, th } = under[0], [L, A, B] = under.map(u => u.even), light = new Int32Array(tw * th), dark = new Int32Array(tw * th);
      for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
        let up = ty * tw + tx, down = up;
        for (let y = Math.max(0, ty - 1); y <= Math.min(th - 1, ty + 1); y++) for (let x = Math.max(0, tx - 1); x <= Math.min(tw - 1, tx + 1); x++) {
          const j = y * tw + x;
          if (L[j] > L[up]) up = j;
          if (L[j] < L[down]) down = j;
        }
        light[ty * tw + tx] = up;
        dark[ty * tw + tx] = down;
      }
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x, l = planes[0][i], a = planes[1][i], b = planes[2][i], t = Math.min(th - 1, Math.floor(y / size)) * tw + Math.min(tw - 1, Math.floor(x / size)), up = light[t], down = dark[t], sl = L[up] - L[down];
        if (lean && sl > SHADE) {
          const sa = A[up] - A[down], sb = B[up] - B[down], at = Math.min(1, Math.max(0, ((l - L[down]) * sl + (a - A[down]) * sa + (b - B[down]) * sb) / (sl * sl + sa * sa + sb * sb)));
          d[i] = Math.hypot(l - L[down] - at * sl, a - A[down] - at * sa, b - B[down] - at * sb);
          continue;
        }
        const gx = Math.min(tw - 1, Math.max(0, (x + 0.5) / size - 0.5)), gy = Math.min(th - 1, Math.max(0, (y + 0.5) / size - 0.5)), x0 = Math.floor(gx), y0 = Math.floor(gy);
        const x1 = Math.min(tw - 1, x0 + 1), y1 = Math.min(th - 1, y0 + 1), fx = gx - x0, fy = gy - y0, p = y0 * tw + x0, q = y0 * tw + x1, r = y1 * tw + x0, s = y1 * tw + x1;
        const mix = e => (e[p] * (1 - fx) + e[q] * fx) * (1 - fy) + (e[r] * (1 - fx) + e[s] * fx) * fy;
        d[i] = Math.hypot(l - mix(L), a - mix(A), b - mix(B));
      }
    }

    /** A soft blur, three dots wide, twice: takes out the camera's noise and leaves a seed's edge where it was. */
    function blur(p, w, h) {
      let from = p;
      for (let turn = 0; turn < 2; turn++) {
        const mid = new Float32Array(w * h), out = new Float32Array(w * h);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const i = y * w + x;
          mid[i] = (from[x ? i - 1 : i] + 2 * from[i] + from[x < w - 1 ? i + 1 : i]) / 4;
        }
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const i = y * w + x;
          out[i] = (mid[y ? i - w : i] + 2 * mid[i] + mid[y < h - 1 ? i + w : i]) / 4;
        }
        from = out;
      }
      return from;
    }

    /** How far a dot must stand out to be seed: the split that parts the picture best in two (Otsu), never within the surface's own grain. */
    function splitAt(d) {
      const bins = new Float64Array(256);
      for (let i = 0; i < d.length; i++) bins[Math.min(255, Math.floor(d[i] * 2))]++;
      let total = 0, all = 0, below = 0, under = 0, best = -1, at = 0;
      bins.forEach((n, i) => {
        total += n;
        all += n * i;
      });
      bins.forEach((n, i) => {
        below += n;
        under += n * i;
        if (!below || below === total) return;
        const apart = under / below - (all - under) / (total - below), v = below * (total - below) * apart * apart;
        if (v > best) {
          best = v;
          at = i;
        }
      });
      let seen = 0, mid = 0;
      while (mid < 255 && (seen += bins[mid]) < total / 2) mid++;
      return Math.max((at + 1) / 2, mid / 2 * 3, 7);
    }

    /** Dots grown (grow true) or worn away by one all round. */
    function step(m, w, h, grow) {
      const out = new Uint8Array(m.length), v = grow ? 1 : 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x;
        out[i] = m[i] === v || (x && m[i - 1] === v) || (x < w - 1 && m[i + 1] === v) || (y && m[i - w] === v) || (y < h - 1 && m[i + w] === v) ? v : 1 - v;
      }
      return out;
    }
    /** Each piece of touching dots of a value: its dots, box, and whether it reaches the picture's edge. */
    function pieces(m, w, h, value) {
      const seen = new Uint8Array(m.length), out = [], stack = new Int32Array(m.length);
      for (let s = 0; s < m.length; s++) {
        if (seen[s] || m[s] !== value) continue;
        let top = 0, edge = false, x0 = w, x1 = 0, y0 = h, y1 = 0;
        const dots = [];
        stack[top++] = s;
        seen[s] = 1;
        while (top) {
          const i = stack[--top], x = i % w, y = (i - x) / w;
          dots.push(i);
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
          if (!x || !y || x === w - 1 || y === h - 1) edge = true;
          if (x && !seen[i - 1] && m[i - 1] === value) {
            seen[i - 1] = 1;
            stack[top++] = i - 1;
          }
          if (x < w - 1 && !seen[i + 1] && m[i + 1] === value) {
            seen[i + 1] = 1;
            stack[top++] = i + 1;
          }
          if (y && !seen[i - w] && m[i - w] === value) {
            seen[i - w] = 1;
            stack[top++] = i - w;
          }
          if (y < h - 1 && !seen[i + w] && m[i + w] === value) {
            seen[i + w] = 1;
            stack[top++] = i + w;
          }
        }
        out.push({ dots, edge, x0, x1, y0, y1 });
      }
      return out;
    }

    /** The tightest outline round some points, corner by corner. */
    function outline(points) {
      const sorted = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const half = list => {
        const hull = [];
        for (const c of list) {
          while (hull.length > 1) {
            const [a, b] = hull.slice(-2);
            if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0) break;
            hull.pop();
          }
          hull.push(c);
        }
        hull.pop();
        return hull;
      };
      const there = half(sorted);
      return there.concat(half(sorted.reverse()));
    }
    const areaOf = hull => Math.abs(hull.reduce((sum, a, i) => {
      const b = hull[(i + 1) % hull.length];
      return sum + a[0] * b[1] - b[0] * a[1];
    }, 0)) / 2;
    const within = (hull, x, y) => hull.length > 2 && hull.every((a, i) => {
      const b = hull[(i + 1) % hull.length];
      return (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]) >= 0;
    });

    /** How full a piece's own outline is, 1 for a plain rounded shape: seeds that touch leave notches between them. */
    function solidity(p, w) {
      const left = new Map(), right = new Map(), points = [];
      for (const i of p.dots) {
        const x = i % w, y = (i - x) / w;
        if (!(left.get(y) <= x)) left.set(y, x);
        if (!(right.get(y) >= x + 1)) right.set(y, x + 1);
      }
      for (const [y, x] of left) points.push([x, y], [x, y + 1]);
      for (const [y, x] of right) points.push([x, y], [x, y + 1]);
      return p.dots.length / Math.max(1, areaOf(outline(points)));
    }

    /**
     * The sheet the seed lies on, where the picture shows the table round it as well: the outline of the plain surface that has most of
     * the picture's middle, a place counting the more the nearer the middle it is. A shadow dims a sheet and hardly colors it, so it is not taken for the edge. Null where the surface
     * fills the picture, or where none can be told.
     */
    function sheetOf([L, A, B], w, h) {
      const size = Math.max(4, Math.round(Math.max(w, h) / 60)), tw = Math.floor(w / size), th = Math.floor(h / size), tone = [L, A, B].map(() => new Float32Array(tw * th));
      [L, A, B].forEach((p, k) => {
        for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) {
          const list = [];
          for (let y = ty * size; y < (ty + 1) * size; y += 2) for (let x = tx * size; x < (tx + 1) * size; x += 2) list.push(p[y * w + x]);
          tone[k][ty * tw + tx] = median(list);
        }
      });
      // a shadow makes all of a color darker by the same share, and a little bluer; another surface differs in the color itself, or by more
      const alike = (i, j) => {
        const share = (tone[0][j] + 16) / (tone[0][i] + 16);
        return share > 0.62 && share < 1.6 && Math.hypot(tone[1][j] - tone[1][i] * share, tone[2][j] - tone[2][i] * share) < 8;
      };
      const seen = new Uint8Array(tw * th);
      let best = 0, sheet = null;
      for (let s = 0; s < tw * th; s++) {
        if (seen[s]) continue;
        const own = [s];
        let middle = 0;
        seen[s] = 1;
        for (let at = 0; at < own.length; at++) {
          const i = own[at], x = i % tw, y = (i - x) / tw;
          middle += ((1 - Math.abs(2 * (x + 0.5) / tw - 1)) * (1 - Math.abs(2 * (y + 0.5) / th - 1))) ** 2;
          for (const j of [x ? i - 1 : -1, x < tw - 1 ? i + 1 : -1, y ? i - tw : -1, y < th - 1 ? i + tw : -1]) if (j >= 0 && !seen[j] && alike(i, j)) {
            seen[j] = 1;
            own.push(j);
          }
        }
        if (middle > best) {
          best = middle;
          sheet = own;
        }
      }
      if (best < tw * th / 9 * 0.15) return null;
      const hull = outline(sheet.flatMap(i => {
        const x = i % tw * size, y = Math.floor(i / tw) * size;
        return [[x, y], [x + size, y], [x, y + size], [x + size, y + size]];
      }));
      if (areaOf(hull) > w * h * 0.985) return null;
      // a tile on the sheet's edge may be half table: the outline is drawn in by as much, but for where the sheet runs off the picture
      const cx = hull.reduce((sum, c) => sum + c[0], 0) / hull.length, cy = hull.reduce((sum, c) => sum + c[1], 0) / hull.length;
      const drawn = (v, middle, end) => (v <= 0 || v >= end - size ? v : v + Math.sign(middle - v) * size * 0.6);
      return outline(hull.map(([x, y]) => [drawn(x, cx, w), drawn(y, cy, h)]));
    }

    /** Where the n seeds of a piece lie, for the rings the grower checks by: each is put where the most of it that has no ring yet lies within a seed's width. */
    function middles(p, n, w, r) {
      const mean = [p.dots.reduce((s, i) => s + i % w, 0) / p.dots.length, p.dots.reduce((s, i) => s + Math.floor(i / w), 0) / p.dots.length];
      if (n === 1) return [mean];
      const bw = p.x1 - p.x0 + 1, bh = p.y1 - p.y0 + 1, left = new Float32Array(bw * bh), own = new Uint8Array(bw * bh), out = [], reach = Math.max(1, Math.round(r * 0.9));
      for (const i of p.dots) own[(Math.floor(i / w) - p.y0) * bw + i % w - p.x0] = 1;
      left.set(own);
      while (out.length < n) {
        // the sum over a square round each dot, from running totals
        const run = new Float64Array((bw + 1) * (bh + 1));
        for (let y = 0; y < bh; y++) for (let x = 0, row = 0; x < bw; x++) {
          row += left[y * bw + x];
          run[(y + 1) * (bw + 1) + x + 1] = run[y * (bw + 1) + x + 1] + row;
        }
        let best = -1, at = null;
        for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
          if (!own[y * bw + x]) continue;
          const x0 = Math.max(0, x - reach), x1 = Math.min(bw, x + reach + 1), y0 = Math.max(0, y - reach), y1 = Math.min(bh, y + reach + 1);
          const v = run[y1 * (bw + 1) + x1] - run[y0 * (bw + 1) + x1] - run[y1 * (bw + 1) + x0] + run[y0 * (bw + 1) + x0];
          if (v > best) {
            best = v;
            at = [x, y];
          }
        }
        out.push([at[0] + p.x0, at[1] + p.y0]);
        for (let y = Math.max(0, at[1] - reach); y <= Math.min(bh - 1, at[1] + reach); y++) for (let x = Math.max(0, at[0] - reach); x <= Math.min(bw - 1, at[0] + reach); x++) left[y * bw + x] = 0;
      }
      return out;
    }

    /** The part of the photo the sheet is in, so its seed is looked at as large as can be. */
    function partOf(image) {
      const { w, h, k, planes } = labOf(image, 480), sheet = sheetOf(planes, w, h);
      if (!sheet) return undefined;
      const xs = sheet.map(c => c[0] / k), ys = sheet.map(c => c[1] / k), x = Math.max(0, Math.floor(Math.min(...xs))), y = Math.max(0, Math.floor(Math.min(...ys)));
      return { x, y, w: Math.min(image.width, Math.ceil(Math.max(...xs))) - x, h: Math.min(image.height, Math.ceil(Math.max(...ys))) - y };
    }

    /** The pieces that stand out from the surface, in a part of the photo worked at so many dots a side. */
    function look(image, side, box) {
      const { w, h, k, planes } = labOf(image, side, box), soft = planes.map(p => blur(p, w, h)), long = Math.max(w, h), d = new Float32Array(w * h);
      const sheet = sheetOf(soft, w, h), off = new Uint8Array(w * h);
      if (sheet) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!within(sheet, x, y)) off[y * w + x] = 1;
      const stands = i => (off[i] ? 0 : d[i] > cut ? 1 : 0);
      let m = null, cut = 0, lean = null;
      // first against wide tiles, which a heap can't fill; then against small ones that leave the seed found so far out, so they follow a shadow's edge
      for (const size of [Math.ceil(long / 5), Math.ceil(long / 12), Math.ceil(long / 24), Math.ceil(long / 24)]) {
        const skip = off.slice();
        // what is found so far is left out, but for a wide piece that runs off the picture: that is surface in the shade
        if (m) for (const p of pieces(step(step(m, w, h, true), w, h, true), w, h, 1)) if (!(p.edge && p.dots.length > w * h * 0.02) && p.dots.length < w * h * 0.15) for (const i of p.dots) skip[i] = 1;
        standOut(soft, w, h, size, skip, lean, d);
        cut = splitAt(sheet ? d.filter((_, i) => !off[i]) : d);
        m = new Uint8Array(w * h);
        for (let i = 0; i < d.length; i++) m[i] = stands(i);
        if (!lean) lean = soft.map(p => {
          const seed = [], bare = [];
          for (let i = 0; i < p.length; i += 7) if (!off[i]) (m[i] ? seed : bare).push(p[i]);
          const gap = seed.length ? median(seed) - median(bare) : 0;
          return Math.abs(gap) > 4 ? Math.sign(gap) : 0;
        });
      }
      // the edge of a seed lies halfway up to how far its middle stands out: set lower, each seed is drawn with its shadow and the ones that touch are counted too few
      const core = median(Array.from(d).filter((v, i) => m[i] && i % 3 === 0));
      if (core / 2 > cut) {
        cut = core / 2;
        for (let i = 0; i < d.length; i++) m[i] = stands(i);
      }
      m = step(step(m, w, h, true), w, h, false);
      // a pale middle is part of the seed around it: any gap that doesn't reach the picture's edge and is no larger than a seed or so
      const seeds = pieces(m, w, h, 1), typical = median(seeds.filter(p => p.dots.length > 12).map(p => p.dots.length));
      for (const gap of pieces(m, w, h, 0)) if (!gap.edge && gap.dots.length < typical * 0.6) for (const i of gap.dots) m[i] = 1;
      m = step(step(m, w, h, false), w, h, true);
      const found = pieces(m, w, h, 1).filter(p => p.dots.length > 12);
      // along the sheet's edge the table and its shadow show through: what is long there is no seed
      if (sheet) for (const p of found) p.rim = p.dots.some(i => off[i - 2] || off[i + 2] || off[i - 2 * w] || off[i + 2 * w]);
      return { w, h, k, found };
    }

    /**
     * The seeds in a photo. image: { data, width, height }, four values a dot, as a canvas gives them.
     * Returns { count, low, high, marks: [{ x, y, r }] in the photo's own dots, touching, why }. why is '' where the count can be offered,
     * and otherwise what stopped it: 'none' (no seed seen), 'small' (too fine to tell apart: closer, or weigh it), 'crowded' (too much
     * of it touches or overlaps: spread it again), 'mixed' (something that is no seed lies among it). marks and count come with the last
     * two as well, for what was seen.
     */
    function countSeeds(image) {
      if (!image || !(image.width > 0) || !(image.height > 0) || !image.data || image.data.length < image.width * image.height * 4) throw new Error('This photo can’t be read.');
      const nothing = why => ({ count: 0, low: 0, high: 0, marks: [], touching: 0, why });
      const box = partOf(image) || { x: 0, y: 0, w: image.width, h: image.height };
      let seen = look(image, SIDE, box), one = seen.found.length > MOST ? null : sizeOfOne(seen);
      if (one && Math.sqrt(one.area) < LEAST * 2 && Math.max(box.w, box.h) > SIDE) {
        seen = look(image, FINE_SIDE, box);
        one = seen.found.length > MOST ? null : sizeOfOne(seen);
      }
      if (seen.found.length > MOST) return nothing('mixed');
      const packet = one ? packets(seen, one) : new Set();
      if (packet.size) {
        seen.found = seen.found.filter(p => !packet.has(p));
        one = sizeOfOne(seen);
        if (!one) return nothing('mixed');   // a packet, and no seed beside it
      }
      if (!one) return nothing('none');
      if (2 * Math.sqrt(one.area / Math.PI) < LEAST) return nothing('small');
      const marks = [], r = Math.sqrt(one.area / Math.PI) / seen.k;
      let touching = 0, heaped = 0, low = 0, high = 0, covered = 0;
      for (const p of one.pieces) {
        const times = p.dots.length / one.area, n = times < 1.5 || (times < 1.8 && p.solid > 0.93) ? 1 : Math.round(times);
        covered += p.dots.length;
        if (n > 1) touching += n;
        if (n > HEAP) heaped += n;
        low += n > 1 ? Math.max(2, Math.floor(times * 0.92)) : 1;
        high += n > 1 ? Math.ceil(times * 1.15) : 1;
        for (const [x, y] of middles(p, n, seen.w, Math.sqrt(one.area / Math.PI))) marks.push({ x: box.x + (x + 0.5) / seen.k, y: box.y + (y + 0.5) / seen.k, r });
      }
      // what lies among the seed and is none of it: print, a hand, the hard edge of a shadow. Seed near it may be hidden, so no number is offered
      const spread = outline(one.pieces.flatMap(p => [[p.x0, p.y0], [p.x1 + 1, p.y0], [p.x0, p.y1 + 1], [p.x1 + 1, p.y1 + 1]])), mine = new Set(one.pieces);
      let other = 0;
      for (const p of seen.found) if (!mine.has(p)) for (let i = 0; i < p.dots.length; i += 4) if (within(spread, p.dots[i] % seen.w, Math.floor(p.dots[i] / seen.w))) other += 4;
      // seeds of one lot are near one size and plainly rounded; letters, hardware and folds are neither
      const lone = one.pieces.filter(p => !p.edge && p.dots.length < one.area * 1.5), even = lone.filter(p => p.dots.length > one.area * 0.7 && p.dots.length < one.area * 1.4);
      const unlike = lone.length >= 5 && (even.length < lone.length * 0.8 || lone.reduce((sum, p) => sum + p.solid, 0) < lone.length * 0.82), specks = seen.found.filter(p => p.dots.length < one.area * 0.45).length;
      const mixed = packet.doubt || unlike || specks > marks.length / 2 || other > Math.max(2, marks.length * 0.05) * one.area;
      const why = mixed ? 'mixed' : heaped > marks.length * 0.4 || covered > seen.w * seen.h * 0.4 ? 'crowded' : '';
      return { count: marks.length, low, high, marks, touching, why };
    }

    /**
     * The packet the seed came from, where it lies on the sheet: print and a picture, close together in one straight-sided shape. Its
     * pieces are of all sizes, many of them far smaller than a seed. A heap of seed has no such specks in it, and stays.
     */
    function packets(seen, one) {
      const cell = Math.max(2, Math.sqrt(one.area / Math.PI)), cw = Math.ceil(seen.w / cell) + 2, ch = Math.ceil(seen.h / cell) + 2, near = new Uint8Array(cw * ch), at = (x, y) => (Math.floor(y / cell) + 1) * cw + Math.floor(x / cell) + 1;
      for (const p of seen.found) for (const i of p.dots) near[at(i % seen.w, Math.floor(i / seen.w))] = 1;
      const out = new Set(), wide = step(step(near, cw, ch, true), cw, ch, true), group = new Int32Array(cw * ch);
      const groups = pieces(wide, cw, ch, 1);
      groups.forEach((g, n) => {
        for (const i of g.dots) group[i] = n + 1;
      });
      const own = groups.map(() => []);
      for (const p of seen.found) own[group[at(p.dots[0] % seen.w, Math.floor(p.dots[0] / seen.w))] - 1].push(p);
      groups.forEach((g, n) => {
        const hull = outline(g.dots.flatMap(i => {
          const x = i % cw, y = Math.floor(i / cw);
          return [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]];
        }));
        if (areaOf(hull) < 60) return;
        const all = own[n].reduce((sum, p) => sum + p.dots.length, 0), alike = own[n].filter(p => p.dots.length > one.area * 0.6 && p.dots.length < one.area * 1.5 && p.solid > 0.88).reduce((sum, p) => sum + p.dots.length, 0);
        const specks = own[n].filter(p => p.dots.length < one.area * 0.45).length;
        if (specks <= own[n].length * 0.3 || alike >= all * 0.35) return;
        // its corners may be cut off by the picture's edge, or joined to the sheet's: then it is a packet only where next to nothing in it is like seed
        if (alike < all * 0.05 || squareness(hull) > 0.84) for (const p of own[n]) out.add(p);
        else out.doubt = true;
      });
      return out;
    }
    /** How much of the smallest upright or tilted box round it a shape fills: 1 for a rectangle, 0.79 for a circle. */
    function squareness(hull) {
      let least = Infinity;
      hull.forEach((a, i) => {
        const b = hull[(i + 1) % hull.length], long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / long, uy = (b[1] - a[1]) / long;
        const along = hull.map(c => c[0] * ux + c[1] * uy), across = hull.map(c => c[1] * ux - c[0] * uy);
        least = Math.min(least, (Math.max(...along) - Math.min(...along)) * (Math.max(...across) - Math.min(...across)));
      });
      return areaOf(hull) / least;
    }

    /** The size of one seed, from the pieces that lie alone, and the pieces that are seed. A paper's edge, a hand or a packet is none. */
    function sizeOfOne(seen) {
      const all = seen.found.filter(p => p.dots.length < seen.w * seen.h * 0.25);
      if (!all.length) return null;
      for (const p of all) p.solid = solidity(p, seen.w);
      const plain = all.filter(p => !p.edge && p.solid > 0.88), sizes = (plain.length >= 3 ? plain : all).map(p => p.dots.length).sort((a, b) => a - b);
      // the size most of them share: the one with the most others within a third of it. Specks are many but small, so size counts too.
      let area = sizes[0], best = -1;
      for (const s of sizes) {
        const near = sizes.filter(v => v > s * 0.7 && v < s * 1.4), v = near.length * Math.sqrt(s);
        if (v > best) {
          best = v;
          area = median(near);
        }
      }
      const seed = all.filter(p => p.dots.length > area * 0.45 && !(p.edge && p.dots.length > area * 4) && !(p.rim && p.dots.length > area * 1.8) && !(p.dots.length > area * 5 && p.solid > 0.93));
      return seed.length ? { area, pieces: seed } : null;
    }

    return { countSeeds };
  }

  const api = { make, ...make() };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LRFSeedEye = api;
})(typeof self !== 'undefined' ? self : this);

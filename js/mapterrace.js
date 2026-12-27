/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* One more ground behind the Map, painted: the farm's land as terraced fields that fall to a river. js/mapback.js lays it under the page.
 *
 * The shape of the ground is the farm's own; the river, the edges of the fields and their rows are made up, the same ones each time.
 * It runs in the painter's thread (js/mappaint.js), so `make` stands alone: nothing of the page is used in it.
 *
 *   terraces(job) → { c, box: {}, pieces: [{ kind: 'edges', c }] }      job: { what: 'terraces', W, H, dpr, grid (js/land.js), span: meters across the page,
 *                                                                   calm: [[x, y, w, h], …], where words stand on the land }
 *
 * As with the two greens, the ground's color is one picture and all that is drawn on it another, so its strength is an opacity and nothing is
 * painted again. The second is painted for a strength of 1; KEPT is where it starts.
 */
(function (root) {
  'use strict';
  function make() {
    'use strict';
    const KEPT = 0.6, CELL = 4, BANDS = 12, TAU = 2 * Math.PI;               // the land is reckoned every 4 pixels of the page; so many terraces from the river to the top
    const rgb = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
    const FIELDS = ['#0f3a2b', '#134533', '#18503b', '#1d5a42', '#25654a', '#2c6d4f'].map(rgb), WALL = rgb('#0c2f22'), LIGHT = rgb('#9fd0b0'), WATER = ['#0a2f33', '#0f4448'].map(rgb), RIPPLE = rgb('#7fb5ae'), FAR = rgb('#06201a');
    const clamp = v => (v < 0 ? 0 : v > 1 ? 1 : v), ease = (a, b, v) => {
      const t = clamp((v - a) / (b - a));
      return t * t * (3 - 2 * t);
    };
    function canvas(w, h) {
      if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      return c;
    }
    /** Chance that falls the same way each time, so a farm's fields never move. */
    function chance(seed) {
      const next = () => {
        seed = seed * 16807 % 2147483647;
        return seed / 2147483647;
      };
      return { next, from: (a, b) => a + (b - a) * next(), bell: () => Math.sqrt(-2 * Math.log(next())) * Math.cos(TAU * next()) };
    }

    // ── numbers on a sheet w wide: { w, h, m } ──
    const sheet = (w, h, value) => {
      const m = new Float32Array(w * h);
      for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) m[r * w + c] = value(c, r);
      return { w, h, m };
    };
    /** Softened by a bell curve `by` cells wide. */
    function soft({ w, h, m }, by) {
      const n = Math.ceil(by * 3), bell = Array.from({ length: 2 * n + 1 }, (_, i) => Math.exp(-(((i - n) / by) ** 2) / 2)), all = bell.reduce((a, b) => a + b, 0);
      const run = (from, across) => sheet(w, h, (c, r) => {
        let sum = 0;
        for (let k = -n; k <= n; k++) sum += bell[k + n] * (across ? from[r * w + Math.min(w - 1, Math.max(0, c + k))] : from[Math.min(h - 1, Math.max(0, r + k)) * w + c]);
        return sum / all;
      }).m;
      return { w, h, m: run(run(m, true), false) };
    }
    /** The four weights of a smooth curve at `t` between its second and third point. */
    const weights = t => [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6];
    /** A sheet read smoothly, a whole row of the picture at a time: row(y) for the picture's row y. `size`: the picture's points to a cell. */
    function reader({ w, h, m }, size, W) {
      const wide = new Float32Array(W * h), out = new Float32Array(W);
      for (let x = 0; x < W; x++) {
        const at = x / size, c = Math.floor(at), k = weights(at - c), from = [-1, 0, 1, 2].map(i => Math.min(w - 1, Math.max(0, c + i)));
        for (let r = 0; r < h; r++) wide[r * W + x] = k[0] * m[r * w + from[0]] + k[1] * m[r * w + from[1]] + k[2] * m[r * w + from[2]] + k[3] * m[r * w + from[3]];
      }
      return y => {
        const at = y / size, r = Math.floor(at), k = weights(at - r), [a, b, c, d] = [-1, 0, 1, 2].map(i => Math.min(h - 1, Math.max(0, r + i)) * W);
        for (let x = 0; x < W; x++) out[x] = k[0] * wide[a + x] + k[1] * wide[b + x] + k[2] * wide[c + x] + k[3] * wide[d + x];
        return out;
      };
    }
    /** An unevenness that changes over `size` points of the picture, as often above nothing as below it. */
    function uneven(W, H, size, seed) {
      const by = chance(seed);
      return reader(sheet(Math.ceil(W / size) + 3, Math.ceil(H / size) + 3, () => by.bell() * 2.1), size, W);   // the smooth reading takes about half of it away
    }

    // ── the land ──
    /** How high the ground lies, 0 to 1, with the page shared out about evenly between low and high. */
    function heights(grid, w, h, across) {
      const { cols, rows, step, m } = grid, known = Float32Array.from(m);
      let last = 0;
      for (const back of [false, true]) for (let k = 0; k < known.length; k++) {
        const i = back ? known.length - 1 - k : k;
        if (Number.isNaN(m[i])) known[i] = last;                              // no survey there: the nearest height it has
        last = known[i];
      }
      const at = (x, y) => {
        const c = Math.min(cols - 2, Math.max(0, Math.floor(x))), r = Math.min(rows - 2, Math.max(0, Math.floor(y))), u = clamp(x - c), v = clamp(y - r), i = r * cols + c;
        return (known[i] * (1 - u) + known[i + 1] * u) * (1 - v) + (known[i + cols] * (1 - u) + known[i + cols + 1] * u) * v;
      };
      const per = across / w / step, f = soft(sheet(w, h, (c, r) => at((c - w / 2) * per + (cols - 1) / 2, (r - h / 2) * per + (rows - 1) / 2)), 20 / CELL);
      const order = Float32Array.from(f.m).sort(), n = order.length, low = order[0], rise = order[n - 1] - low || 1, marks = Array.from({ length: 60 }, (_, i) => order[Math.round(i / 59 * (n - 1))]);
      return sheet(w, h, (c, r) => {
        const v = f.m[r * w + c];
        let i = 0;
        while (i < 58 && marks[i + 1] < v) i++;
        return 0.6 * (i + clamp((v - marks[i]) / (marks[i + 1] - marks[i] || 1))) / 59 + 0.4 * (v - low) / rise;
      });
    }
    /** The lowest way over the ground from the top of the page to its foot: points x, y in cells, a smooth line. */
    function river(f, from, to) {
      const PACE = 3, w = Math.ceil(f.w / PACE), h = Math.ceil(f.h / PACE), by = chance(77), low = f.m.reduce((a, b) => Math.min(a, b));
      const bend = soft(sheet(w, h, () => by.bell()), 3), toil = sheet(w, h, (c, r) => 0.05 + Math.max(0, f.m[Math.min(f.h - 1, r * PACE) * f.w + Math.min(f.w - 1, c * PACE)] - low + 0.5 * bend.m[r * w + c]) ** 1.5 + (r > h - 6 && Math.abs(c / (w - 1) - to) > 0.08 ? 0.3 : 0)).m;   // it leaves the page, and doesn't run along its foot
      const best = new Float32Array(w * h).fill(Infinity), came = new Int32Array(w * h).fill(-1), done = new Uint8Array(w * h), start = Math.round(from * (w - 1)), end = (h - 1) * w + Math.round(to * (w - 1));
      best[start] = 0;
      for (let open = [start]; open.length && !done[end];) {
        let k = 0;
        for (let i = 1; i < open.length; i++) if (best[open[i]] < best[open[k]]) k = i;
        const i = open[k], x = i % w, y = (i - x) / w;
        open[k] = open[open.length - 1];
        open.pop();
        done[i] = 1;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const j = i + dy * w + dx;
          if ((!dx && !dy) || x + dx < 0 || x + dx >= w || y + dy < 0 || y + dy >= h || done[j]) continue;
          const cost = best[i] + (toil[i] + toil[j]) / 2 * Math.hypot(dx, dy);
          if (cost >= best[j]) continue;
          if (best[j] === Infinity) open.push(j);
          best[j] = cost;
          came[j] = i;
        }
      }
      const way = [];
      for (let i = end; i >= 0; i = came[i]) way.unshift([(i % w) * PACE, Math.floor(i / w) * PACE]);
      const n = way.length, [a, b, y, z] = [way[0], way[1], way[n - 2], way[n - 1]], all = [[a[0] - 4 * (b[0] - a[0]), a[1] - 6 * PACE], ...way, [z[0] + 4 * (z[0] - y[0]), z[1] + 6 * PACE]];
      return all.map((_, i) => [0, 1].map(k => {
        let sum = 0, all2 = 0;
        for (let j = -10; j <= 10; j++) {
          const g = Math.exp(-((j / 4) ** 2) / 2), p = all[i + j] || (i + j < 0 ? all[0] : all[all.length - 1]);
          sum += g * p[k];
          all2 += g;
        }
        return sum / all2;
      })).map((p, i, list) => (i ? p : [p[0] - (list[1][0] - p[0]), p[1] - 40])).map((p, i, list) => (i < list.length - 1 ? p : [p[0] + (p[0] - list[i - 1][0]), p[1] + 40]));
    }
    /** From each cell to the river: how far, in cells, to one side of it or the other, and how far along it (0 to 1). */
    function beside(way, w, h) {
      const far = new Float32Array(w * h), along = new Float32Array(w * h), n = way.length - 1, runs = new Float64Array(n * 6);   // of each stretch: where it starts, how it runs, one over its length squared, and the way before it
      let long = 0;
      for (let i = 0; i < n; i++) {
        const [x, y] = way[i], dx = way[i + 1][0] - x, dy = way[i + 1][1] - y, ll = dx * dx + dy * dy || 1e-9;
        runs.set([x, y, dx, dy, 1 / ll, long], i * 6);
        long += Math.sqrt(ll);
      }
      for (let r = 0, i = 0; r < h; r++) for (let c = 0; c < w; c++, i++) {
        let near = Infinity, at = 0, part = 0;
        for (let o = 0; o < runs.length; o += 6) {
          const px = c - runs[o], py = r - runs[o + 1], dx = runs[o + 2], dy = runs[o + 3], t = clamp((px * dx + py * dy) * runs[o + 4]), a = px - t * dx, b = py - t * dy, d = a * a + b * b;
          if (d < near) {
            near = d;
            at = o;
            part = t;
          }
        }
        far[i] = (runs[at + 2] * (r - runs[at + 1]) < runs[at + 3] * (c - runs[at]) ? -1 : 1) * Math.sqrt(near);
        along[i] = (runs[at + 5] + part / Math.sqrt(runs[at + 4])) / long;
      }
      return { far: { w, h, m: far }, along: soft({ w, h, m: along }, 1.5) };
    }

    function terraces({ W, H, dpr, grid, span, calm = [] }) {
      const size = W < 600 ? 0.8 : 1, k = 0.675 * size * dpr, wide = Math.round(W * dpr), tall = Math.round(H * dpr), cell = CELL * dpr;   // k: the thickness of a line, in the picture's points
      const w = Math.ceil(W / CELL) + 3, h = Math.ceil(H / CELL) + 3, by = chance(4), f = heights(grid, w, h, span / W * w * CELL);
      const { far, along } = beside(river(f, 0.16, W < 600 ? 0.9 : 0.6), w, h), HALF = 23 * size;
      const half = al => HALF * (0.75 + 0.5 * al) * (1 + 0.22 * Math.sin(al * 24.75) + 0.12 * Math.sin(al * 65.25));   // half the river's width: it widens on its way down, and never evenly
      const from = (d, al) => Math.abs(d) * CELL - half(al);
      let F = soft(sheet(w, h, (c, r) => 0.5 * f.m[r * w + c] + 0.62 * clamp(from(far.m[r * w + c], along.m[r * w + c]) / (Math.min(W, H) * 0.62)) ** 0.75), 8.1 * size / CELL);
      const low = F.m.reduce((a, b) => Math.min(a, b)), rise = F.m.reduce((a, b) => Math.max(a, b)) - low || 1;
      F = sheet(w, h, (c, r) => (F.m[r * w + c] - low) / rise * 0.98);              // the highest spot lies within the last terrace, not on its edge
      const slope = sheet(w, h, (c, r) => {
        const x = Math.min(w - 2, Math.max(1, c)), y = Math.min(h - 2, Math.max(1, r)), i = y * w + x;
        return Math.hypot(F.m[i + 1] - F.m[i - 1], F.m[i + w] - F.m[i - w]) / 2 / cell * BANDS + 1e-6;
      });
      const tilt = soft(sheet(w, h, (c, r) => F.m[r * w + Math.min(w - 1, c + 1)] - F.m[r * w + Math.max(0, c - 1)] + F.m[Math.min(h - 1, r + 1) * w + c] - F.m[Math.max(0, r - 1) * w + c]), 0.9), much = tilt.m.reduce((sum, v) => sum + Math.abs(v), 0) / tilt.m.length || 1;
      const lit = sheet(w, h, (c, r) => Math.max(0.12, clamp(0.5 + tilt.m[r * w + c] / much / 3)));   // the light comes from the top left

      // where words stand, what is drawn on the ground steps back
      const quiet = soft(sheet(w, h, (c, r) => (calm.some(([x, y, across, high]) => c * CELL > x - 12 && c * CELL < x + across + 12 && r * CELL > y - 6 && r * CELL < y + high + 6) ? 0.65 : 0)), 2.5);

      // ── the fields of each terrace: one round each of these spots, up to half way to the next ──
      const S = 125 * size * dpr, bands = Array.from({ length: BANDS + 1 }, (_, band) => {
        const spots = [], on = [], middle = [];
        for (let i = 0; i < F.m.length; i++) {
          const u = F.m[i] * BANDS;
          if (Math.floor(u) !== band) continue;
          on.push(i);
          if (Math.abs(u - band - 0.5) < 0.12) middle.push(i);
        }
        const some = middle.length ? middle : on;
        for (let tries = Math.min(4000, some.length * 4); tries > 0; tries--) {
          const i = some[Math.floor(by.next() * some.length)], x = (i % w) * cell, y = Math.floor(i / w) * cell, room = S * by.from(0.7, 1.5);
          if (spots.every(s => Math.hypot(s.x - x, s.y - y) > room)) spots.push({ x, y });
        }
        for (const s of spots) {
          const mean = clamp(F.m[Math.min(F.m.length - 1, Math.round(s.y / cell) * w + Math.round(s.x / cell))]), tone = Math.min(4.999, Math.max(0, mean * 5 + by.bell() * 0.63)), t = tone % 1, bright = 1 + by.bell() * 0.0275, turn = by.from(0, Math.PI), room = by.from(9, 17) * k;
          s.color = FIELDS[Math.floor(tone)].map((v, n) => (v * (1 - t) + FIELDS[Math.ceil(tone)][n] * t) * bright);
          Object.assign(s, { rows: Math.floor(by.from(3, 8)), straight: by.next() < 0.33, cos: Math.cos(turn) / room, sin: Math.sin(turn) / room, room, shows: by.from(0.25, 1) * 0.2, ink: by.next() < 0.55 ? LIGHT : WALL });
        }
        return spots;
      });
      /** The fields that can be the nearest two anywhere on a tile of the picture, so that no point asks all of them. */
      const TILE = 32, near = (spots, x, y) => {
        const all = spots.map(s => [Math.hypot(s.x - x, s.y - y), s]).sort((p, q) => p[0] - q[0]), most = all.length > 1 ? all[1][0] + TILE * 1.42 : Infinity;
        return all.filter(p => p[0] <= most).map(p => p[1]);
      };
      const carve = Array.from({ length: 20 }, () => by.next());

      // ── the picture, a row at a time ──
      const c = canvas(wide, tall), e = canvas(wide, tall), pen = c.getContext('2d'), over = e.getContext('2d'), STRIP = TILE;
      const read = [F, slope, lit, far, along, quiet].map(s => reader(s, cell, wide)), broken = uneven(wide, tall, 26 * k, 61), worn = uneven(wide, tall, 90 * k, 5), ripple = uneven(wide, tall, 120 * k, 9), gaps = uneven(wide, tall, 60 * k, 15);
      const fade = Float32Array.from({ length: 256 }, (_, i) => 0.4 * Math.exp(-((i / 4) ** 1.2)));   // the shade at the foot of a terrace, by sixteenths of its reach
      const o = [0, 0, 0], lay = (color, a) => {
        if (a <= 0) return;
        const t = a > 1 ? 1 : a;
        o[0] += (color[0] - o[0]) * t;
        o[1] += (color[1] - o[1]) * t;
        o[2] += (color[2] - o[2]) * t;
      };
      for (let top = 0; top < tall; top += STRIP) {
        const rows = Math.min(STRIP, tall - top), under = new ImageData(wide, rows), drawn = new ImageData(wide, rows), a = under.data, b = drawn.data;
        const tiles = Array.from({ length: Math.ceil(wide / TILE) }, () => []);
        for (let y = top, i = 0; y < top + rows; y++) {
          const [hi, st, li, fa, al, qu] = read.map(r => r(y)), br = broken(y), wo = worn(y), ri = ripple(y), ga = gaps(y);
          for (let x = 0; x < wide; x++, i += 4) {
            const height = clamp(hi[x]), u = Math.min(height * BANDS, BANDS - 1e-4), band = Math.floor(u), part = u - band, g = st[x], tone = Math.min(4.999, height * 5), low5 = Math.floor(tone), t5 = tone - low5;
            const away = Math.sqrt(((x / wide - 0.42) * 1.2) ** 2 + (y / tall - 0.38) ** 2), dim = 0.24 * clamp(away - 0.2), grain = by.next() * 1.6 - 0.3;
            // the field this point lies in, and how far it is to the next one
            let s = null, second = null, d1 = Infinity, d2 = Infinity;
            const tile = tiles[(x / TILE) | 0], spots = tile[band] || (tile[band] = near(bands[band], (Math.floor(x / TILE) + 0.5) * TILE, top + TILE / 2));
            for (let j = 0; j < spots.length; j++) {
              const spot = spots[j];
              const dx = x - spot.x, dy = y - spot.y, d = dx * dx + dy * dy;
              if (d < d1) {
                second = s;
                d2 = d1;
                s = spot;
                d1 = d;
              } else if (d < d2) {
                second = spot;
                d2 = d;
              }
            }
            const shade = 1 + 0.13 * (part - 0.4);
            for (let n = 0; n < 3; n++) o[n] = s.color[n] * shade;
            // its rows: most follow the terrace, some run straight across
            const shows = s.shows * ease(-1.3, -0.3, br[x]);
            if (shows > 0) {
              if (s.straight) {
                const v = x * s.cos + y * s.sin;
                lay(s.ink, shows * clamp(1.05 * k - Math.abs(v - Math.round(v)) * s.room + 0.5));
              } else {
                const v = part * s.rows, gap = 1 / (g * s.rows);
                lay(s.ink, shows * clamp(1.05 * k - Math.abs(v - Math.round(v)) * gap + 0.5) * clamp(gap / (5 * k) - 0.6));
              }
            }
            // the walls between fields, and the drop from one terrace to the next
            if (second) lay(WALL, 0.62 * clamp(2.3 * k + 0.5 - (d2 - d1) / 2 / Math.sqrt((second.x - s.x) ** 2 + (second.y - s.y) ** 2)));
            const down = part / g, up = (1 - part) / g;
            lay(WALL, fade[Math.min(255, Math.round(up / (15 * k) * 4))]);
            lay(WALL, 0.75 * clamp(2.2 * k - up));
            lay(LIGHT, 0.62 * li[x] * clamp(2.6 * k * (1 + 0.4 * wo[x]) - down));
            // the river, with lines carved along it
            const broad = half(al[x]) * dpr, d = Math.abs(fa[x]) * cell - broad;
            if (d < 11 * k) {
              if (d > 0) lay(WALL, 0.75 * (1 - d / (11 * k)));
              if (d < 1) {
                const q = clamp(0.5 - d), into = clamp(-d / broad), lane = (d / broad + 1) * 7 + 0.35 * ri[x], r = carve[Math.min(19, Math.max(0, Math.round(lane)))], reach = al[x] * 225;
                const line = clamp(1.7 * k * (0.5 + r) - Math.abs(lane - Math.round(lane)) * broad / 7 + 0.5) * ease(-0.4, 0.5, Math.sin(reach * (0.05 + 0.05 * r) + r * 40) + 0.4 * ga[x]) * 0.62;
                for (let n = 0; n < 3; n++) {
                  const water = WATER[0][n] * (1 - into) + WATER[1][n] * into;
                  o[n] += (water * (1 - line) + RIPPLE[n] * line - o[n]) * q;
                }
              }
              lay(RIPPLE, 0.55 * clamp(1.6 * k - Math.abs(d + 2 * k)));
            }
            for (let n = 0; n < 3; n++) {
              const plain = (FIELDS[low5][n] * (1 - t5) + FIELDS[low5 + 1][n] * t5) * 0.91 * (1 - dim) + FAR[n] * dim, full = o[n] * 0.91 * (1 - dim) + FAR[n] * dim;
              a[i + n] = plain + grain;
              b[i + n] = plain + (full - plain) * (1 - qu[x]) / KEPT + grain;
            }
            a[i + 3] = b[i + 3] = 255;
          }
        }
        pen.putImageData(under, 0, top);
        over.putImageData(drawn, 0, top);
      }
      return { c, box: {}, pieces: [{ kind: 'edges', c: e }] };
    }
    return { terraces };
  }
  const api = { make };
  root.LRFMapTerrace = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);

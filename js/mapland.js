/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The ground behind the Map, painted: the farm's own land in two greens, fields, or the grower's photo. js/mapback.js lays it under the page.
 *
 * It runs in the painter's thread (js/mappaint.js), so `make` stands alone: nothing of the page is used in it.
 *
 *   land(job) → { c, box, pieces: [{ kind: 'edges', c }] }      job: { what: 'land', look, W, H, dpr, … }
 *     look 'rich' or 'deep'     grid (js/land.js), span: meters across the page, want: about how many lines; lines, water: shown or not;
 *                               calm: [[x, y, w, h], …], where words stand on the land. box: { every }, the feet from one line to the next
 *     look 'fields', 'photo'    photo: an ImageBitmap
 *
 * The land is two pictures: the ground, which is the color of each height, and over it the edges of the layers with the height lines. How strongly
 * the land shows is the second one's opacity alone, so nothing is painted again for it. Both are painted for a strength of 1; KEPT is where it starts.
 */
(function (root) {
  'use strict';
  function make() {
    'use strict';
    const FOOT = 0.3048, KEPT = 0.6, CELL = 4, PAST = 5;                      // the land is reckoned every 4 pixels of the page, and a little past its sides
    const STEPS = [0.5, 1, 2, 3, 5, 10, 20, 50, 100, 200, 500];               // feet a person would choose
    const LAYER = 4, SHORE = 0.4;                                             // lines to a layer; how much of a point must be water
    const LOOKS = {
      rich: { low: '#74a88d', mid: '#9dcab2', high: '#d9efe2', edge: '#f4fff8', line: '#0f4a32', far: '#1d5c40', water: ['#8abfab', '#79ae99'], shade: 0.3, rim: 0.63, lines: 0.3, glow: 0.34, bloom: 0.34, fall: 0.3, wet: 0.72, calm: 0.06, clear: 0.27 },
      deep: { low: '#0f3727', mid: '#1f553d', high: '#4a8a69', edge: '#d6ffe7', line: '#c4ecd5', far: '#04180f', water: ['#123f33', '#08271f'], shade: 0.42, rim: 0.44, lines: 0.24, glow: 0.24, bloom: 0.55, fall: 0.5, wet: 0.79, calm: -0.1, clear: 0.14 }
    };                                                                        // clear: how light (rich) or dark (deep) the ground is at least under words: small ones then stand 4.6 to 1 on it, on any land
    const rgb = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
    const css = (color, a) => `rgba(${color.map(Math.round).join()},${a})`;
    const clamp = v => (v < 0 ? 0 : v > 1 ? 1 : v);
    const pen = c => c.getContext('2d', { willReadFrequently: true });
    function canvas(w, h) {
      if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      return c;
    }
    /** The share `p` of a list lies under this value. */
    const under = (list, p) => {
      const some = list.filter((_, i) => i % 7 === 0).sort();
      return some[Math.min(some.length - 1, Math.floor(some.length * p))];
    };

    // ── numbers on a sheet w wide: { w, h, m } ──
    /** Softened, as light through a lens: three running means are as good as a bell curve. */
    function soft({ w, h, m }, by) {
      const r = Math.max(1, Math.round(Math.sqrt(by * by * 4 + 1) / 2 - 0.5)), n = 2 * r + 1;
      let from = m;
      const run = (count, long, step, next) => {
        const out = new Float32Array(from.length);
        for (let i = 0; i < count; i++) {
          const o = i * next, at = k => from[o + (k < 0 ? 0 : k >= long ? long - 1 : k) * step];
          let sum = 0;
          for (let k = -r; k <= r; k++) sum += at(k);
          for (let k = 0; k < long; k++) {
            out[o + k * step] = sum / n;
            sum += at(k + r + 1) - at(k - r);
          }
        }
        from = out;
      };
      for (let i = 0; i < 3; i++) {
        run(h, w, 1, w);
        run(w, h, w, 1);
      }
      return { w, h, m: from };
    }
    /** The value between the points of a sheet, bent smoothly through sixteen of them. */
    function between({ w, h, m }, x, y) {
      const c = Math.floor(x), r = Math.floor(y), u = x - c, v = y - r;
      const by = t => [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6], a = by(u), b = by(v);
      let sum = 0;
      for (let j = 0; j < 4; j++) {
        const row = Math.min(h - 1, Math.max(0, r + j - 1)) * w;
        for (let i = 0; i < 4; i++) sum += m[row + Math.min(w - 1, Math.max(0, c + i - 1))] * a[i] * b[j];
      }
      return sum;
    }
    const flatly = ({ w, h, m }, x, y) => {
      const c = Math.min(w - 2, Math.max(0, Math.floor(x))), r = Math.min(h - 2, Math.max(0, Math.floor(y))), u = clamp(x - c), v = clamp(y - r), i = r * w + c;
      return (m[i] * (1 - u) + m[i + 1] * u) * (1 - v) + (m[i + w] * (1 - u) + m[i + w + 1] * u) * v;
    };

    // ── the land of a grid ──
    /** Where the survey has nothing, the nearest height it has. */
    function filled({ cols, rows, m }) {
      const out = Float32Array.from(m);
      let last = NaN;
      for (const back of [false, true]) for (let k = 0; k < out.length; k++) {
        const i = back ? out.length - 1 - k : k;
        if (Number.isNaN(out[i])) out[i] = last;
        last = out[i];
      }
      return { w: cols, h: rows, m: out };
    }
    /** The survey lays open water dead flat, which no ground is, and leaves the sea out: 1 where there is water. */
    function wet({ cols: w, rows: h, m }) {
      const LEAST = 20, LEVEL = 0.011, out = new Float32Array(m.length), seen = new Uint8Array(m.length);
      const same = (a, b) => Math.abs(m[a] - m[b]) < 0.004;
      for (let i = 0; i < m.length; i++) {
        if (Number.isNaN(m[i])) out[i] = 1;
        if (seen[i] || Number.isNaN(m[i])) continue;
        const all = [i];
        seen[i] = 1;
        for (let k = 0; k < all.length; k++) {
          const at = all[k], x = at % w;
          for (const next of [x ? at - 1 : -1, x < w - 1 ? at + 1 : -1, at - w, at + w]) {
            if (next < 0 || next >= m.length || seen[next] || !same(at, next) || Math.abs(m[next] - m[i]) > LEVEL) continue;
            seen[next] = 1;
            all.push(next);
          }
        }
        if (all.length >= LEAST) for (const at of all) out[at] = 1;
      }
      return { w, h, m: out };
    }
    /**
     * The line of one height through a sheet of heights, as closed ways round all that is higher; past the sheet's border nothing is.
     * Each way: x, y in turn, the higher ground on one side all along it.
     */
    function ways({ w, h, m }, level) {
      const W = w + 2, at = (c, r) => (c < 0 || r < 0 || c >= w || r >= h ? -1e6 : m[r * w + c]) - level, next = new Map(), place = new Map();
      const cut = (a, b) => (Math.abs(a) > 1e5 || Math.abs(b) > 1e5 ? (a > b ? 0.02 : 0.98) : a / (a - b));
      // an edge of a cell has a number: twice its corner's, and one more where it goes down
      const across = (c, r, a, b) => {
        const id = ((r + 1) * W + c + 1) * 2;
        if (!place.has(id)) place.set(id, [c + cut(a, b), r]);
        return id;
      };
      const down = (c, r, a, b) => {
        const id = ((r + 1) * W + c + 1) * 2 + 1;
        if (!place.has(id)) place.set(id, [c, r + cut(a, b)]);
        return id;
      };
      for (let r = -1; r < h; r++) for (let c = -1; c < w; c++) {
        const a = at(c, r), b = at(c + 1, r), d = at(c, r + 1), e = at(c + 1, r + 1), kind = (a >= 0) | (b >= 0) << 1 | (e >= 0) << 2 | (d >= 0) << 3;
        if (!kind || kind === 15) continue;
        const top = () => across(c, r, a, b), foot = () => across(c, r + 1, d, e), left = () => down(c, r, a, d), right = () => down(c + 1, r, b, e), go = (p, q) => next.set(p(), q());
        const middle = a + b + d + e >= 0;
        if (kind === 1) go(left, top);
        else if (kind === 2) go(top, right);
        else if (kind === 3) go(left, right);
        else if (kind === 4) go(right, foot);
        else if (kind === 6) go(top, foot);
        else if (kind === 7) go(left, foot);
        else if (kind === 8) go(foot, left);
        else if (kind === 9) go(foot, top);
        else if (kind === 11) go(foot, right);
        else if (kind === 12) go(right, left);
        else if (kind === 13) go(right, top);
        else if (kind === 14) go(top, left);
        else if ((kind === 5) === middle) {
          go(kind === 5 ? left : top, kind === 5 ? foot : left);
          go(kind === 5 ? right : foot, kind === 5 ? top : right);
        } else {
          go(kind === 5 ? left : top, kind === 5 ? top : right);
          go(kind === 5 ? right : foot, kind === 5 ? foot : left);
        }
      }
      const out = [];
      while (next.size) {
        const [first] = next.keys(), way = [];
        for (let k = first; next.has(k);) {
          way.push(...place.get(k));
          const to = next.get(k);
          next.delete(k);
          k = to;
        }
        if (way.length > 8) out.push(way);
      }
      return out;
    }

    function ground({ look, W, H, dpr, grid, span, want, lines = true, water = true, calm = [] }) {
      const L = LOOKS[look], w = Math.ceil(W / CELL) + 2 * PAST, h = Math.ceil(H / CELL) + 2 * PAST, per = span / W;   // per: meters to a pixel
      const inGrid = (x, y) => [((x - W / 2) * per) / grid.step + (grid.cols - 1) / 2, ((y - H / 2) * per) / grid.step + (grid.rows - 1) / 2];
      const sheet = read => {
        const m = new Float32Array(w * h);
        for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) m[r * w + c] = read(...inGrid((c - PAST) * CELL, (r - PAST) * CELL));
        return { w, h, m };
      };
      const land = soft(filled(grid), 1.1), f = sheet((x, y) => between(land, x, y)), low = under(f.m, 0.02), high = under(f.m, 0.98), rise = (high - low) / FOOT;
      const every = STEPS.reduce((a, b) => (Math.abs(Math.log(Math.max(rise, 0.1) / b / want)) < Math.abs(Math.log(Math.max(rise, 0.1) / a / want)) ? b : a));
      const line = every * FOOT, layer = line * LAYER, base = Math.floor(low / layer) * layer, top = f.m.reduce((a, b) => Math.max(a, b), -Infinity), count = Math.ceil((top - base) / layer), reach = Math.max(LAYER, (high - base) / layer);
      /** How the ground rises to the east and the south, by the pixel. */
      const slope = ({ m }) => {
        const gx = new Float32Array(m.length), gy = new Float32Array(m.length);
        for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
          const i = r * w + c;
          gx[i] = (m[r * w + Math.min(w - 1, c + 1)] - m[r * w + Math.max(0, c - 1)]) / 2 / CELL;
          gy[i] = (m[Math.min(h - 1, r + 1) * w + c] - m[Math.max(0, r - 1) * w + c]) / 2 / CELL;
        }
        return { gx, gy };
      };
      const { gx, gy } = slope(f), steep = f.m.map((_, i) => Math.hypot(gx[i], gy[i]) + 1e-9), flat = under(steep, 0.12);
      const lake = water && soft(wet(grid), 0.8), wetness = lake && sheet((x, y) => between(lake, x, y)), wetAt = v => clamp((v - SHORE) * 4 + 0.5);

      // ── the edges and the lines ──
      const e = canvas(Math.round(W * dpr), Math.round(H * dpr)), g = pen(e), X = v => (v - PAST) * CELL;
      const drawn = list => {
        const p = new Path2D();
        for (const way of list) {
          for (let i = 0; i < way.length; i += 2) p[i ? 'lineTo' : 'moveTo'](X(way[i]), X(way[i + 1]));
          p.closePath();
        }
        return p;
      };
      /** A line whose strength changes along it, in eight steps. */
      const stroke = (pen2, list, color, most, wide, strong) => {
        const steps = Array.from({ length: 8 }, () => new Path2D()), used = new Set();
        for (const way of list) {
          let was = -1;
          for (let i = 0; i < way.length; i += 2) {
            const j = (i + 2) % way.length, c = Math.round(way[i]), r = Math.round(way[i + 1]), inside = c > 0 && r > 0 && c < w - 1 && r < h - 1, n = inside ? Math.round(clamp(strong(r * w + c)) * 8) - 1 : -1;   // the sheet's own border is no edge of the land
            if (n < 0) {
              was = -1;
              continue;
            }
            if (n !== was) steps[n].moveTo(X(way[i]), X(way[i + 1]));
            steps[n].lineTo(X(way[j]), X(way[j + 1]));
            used.add(n);
            was = n;
          }
        }
        pen2.lineWidth = wide;
        for (const n of used) {
          pen2.strokeStyle = css(color, most * (n + 1) / 8);
          pen2.stroke(steps[n]);
        }
      };
      g.scale(dpr, dpr);
      const rimmed = canvas(w, h), k = pen(rimmed), lit = i => (gx[i] + gy[i]) / steep[i] / Math.SQRT2;   // the light comes from the top left
      k.setTransform(1 / CELL, 0, 0, 1 / CELL, PAST, PAST);
      const dark = rgb('#1d4a36'), bright = rgb(L.edge);
      for (let i = 1; i < count; i++) {
        const level = base + i * layer, list = ways(f, level), path = drawn(list);
        // its shadow on what lies lower: a wide soft one, and a near one that lifts the edge
        const s = { w, h, m: f.m.map((v, n) => clamp((v - level) / steep[n] / CELL + 0.5)) }, far = soft(s, 13 / CELL), shade = new ImageData(w, h);
        for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
          const o = (r * w + c) * 4;
          shade.data.set(dark, o);
          shade.data[o + 3] = 255 * L.shade / KEPT * flatly(far, c - 1, r - 2.25);
        }
        const soften = canvas(w, h);
        pen(soften).putImageData(shade, 0, 0);
        g.drawImage(soften, X(-0.5), X(-0.5), w * CELL, h * CELL);
        g.save();
        g.shadowColor = css(dark, L.shade / KEPT * 0.4);
        g.shadowBlur = 4.4 * dpr;
        g.shadowOffsetX = (4 * W + 1.2) * dpr;                                // drawn off the page: only its shadow falls on it
        g.shadowOffsetY = 2.4 * dpr;
        g.translate(-4 * W, 0);
        g.fill(path);
        g.restore();
        for (const p of [g, k]) {
          p.globalCompositeOperation = 'destination-out';
          p.fill(path);
          p.globalCompositeOperation = 'source-over';
          p.save();
          p.clip(path);
          stroke(p, list, bright, p === g ? Math.min(1, L.rim / KEPT) : 1, p === g ? 3.2 : 4, lit);
          p.restore();
        }
      }
      if (lines) {
        const c = canvas(e.width, e.height), p = pen(c);
        p.scale(dpr, dpr);
        for (let n = Math.ceil(low / line) - LAYER; n * line < top; n++) if ((n - Math.round(base / line)) % LAYER) stroke(p, ways(f, n * line), rgb(L.line), L.lines / KEPT, 1, i => steep[i] / flat);
        // they step back where words stand on them
        p.globalCompositeOperation = 'destination-out';
        p.shadowColor = 'rgba(0,0,0,.8)';
        p.shadowBlur = 12 * dpr;
        p.shadowOffsetX = 4 * W * dpr;
        for (const [x, y, wide, tall] of calm) p.fillRect(x - 8 - 4 * W, y - 3, wide + 16, tall + 6);
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.drawImage(c, 0, 0);
        g.scale(dpr, dpr);
      }

      // ── the ground ──
      const light = pen(rimmed).getImageData(0, 0, w, h).data, rim = { w, h, m: Float32Array.from({ length: w * h }, (_, i) => light[i * 4 + 3] / 255) }, near = soft(rim, 7 / CELL), wide = soft(rim, 26 / CELL);
      const smooth = slope(soft(f, 22 / CELL)), z = f.m.map((_, i) => smooth.gx[i] + smooth.gy[i]), most = under(z.map(Math.abs), 0.97) + 1e-9;
      const words = new Float32Array(w * h);
      for (const [x, y, across, tall] of calm) for (let r = Math.max(0, Math.floor(y / CELL) + PAST); r <= Math.min(h - 1, (y + tall) / CELL + PAST); r++) for (let c = Math.max(0, Math.floor(x / CELL) + PAST - 2); c <= Math.min(w - 1, (x + across) / CELL + PAST + 2); c++) words[r * w + c] = 1;
      const quiet = soft({ w, h, m: words }, 14 / CELL), deep = wetness && soft({ w, h, m: wetness.m.map(wetAt) }, 30 / CELL);
      const [lo, mid, hi, vast, w1, w0] = [L.low, L.mid, L.high, L.far, ...L.water].map(rgb), GLOW = rgb('#e9fff2'), BLOOM = rgb('#eafff3');
      const three = [0, 1, 2].map(() => new Float32Array(w * h));
      for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
        const i = r * w + c, x = X(c) / W, y = X(r) / H, v = clamp((f.m[i] - base) / layer / reach), sun = 1 + 0.05 * Math.tanh(z[i] / most), away = Math.hypot((x - 0.4) * 1.25, y);
        const fall = L.fall * clamp(away - 0.25) ** 1.2, glow = L.glow * Math.exp(-((away / 0.42) ** 2)), bloom = Math.min(0.75, L.bloom * (1.5 * near.m[i] + 3.2 * wide.m[i])), hush = L.calm * quiet.m[i], d = clamp((x * 0.6 + y * 0.7) / 1.3), wa = wetness ? L.wet * wetAt(wetness.m[i]) : 0;
        for (let n = 0; n < 3; n++) {
          let o = (v < 0.5 ? lo[n] * (1 - 2 * v) + mid[n] * 2 * v : mid[n] * (2 - 2 * v) + hi[n] * (2 * v - 1)) * sun;
          o = o * (1 - fall) + vast[n] * fall;
          o = 255 - (255 - o) * (1 - glow * GLOW[n] / 255);
          o = 255 - (255 - o) * (1 - bloom * BLOOM[n] / 255);
          o = hush > 0 ? o + (255 - o) * hush : o * (1 + hush);
          if (wa) o = o * (1 - wa) + (w1[n] * (1 - d) + w0[n] * d) * (1.06 - 0.1 * deep.m[i]) * wa;
          three[n][i] = o;
        }
        const on = clamp(quiet.m[i] * 2.5);
        if (on) {
          const bright = [0.2126, 0.7152, 0.0722].reduce((sum, k, n) => sum + k * (three[n][i] / 255) ** 2.2, 0), turn = (L.clear / bright) ** (1 / 2.2);
          if (L.calm > 0 ? turn > 1 : turn < 1) for (let n = 0; n < 3; n++) three[n][i] = Math.min(255, three[n][i] * (1 + (turn - 1) * on));
        }
      }
      const c = toned(W, H, (x, y, n) => flatly({ w, h, m: three[n] }, x / CELL + PAST, y / CELL + PAST));
      if (wetness && wetness.m.some(v => v > SHORE)) {
        // the water covers the layers under it, and has a thin light shore
        const shore = drawn(ways(wetness, SHORE));
        g.globalCompositeOperation = 'destination-out';
        g.fill(shore);
        const p = pen(c);
        p.lineWidth = 1.6;
        p.strokeStyle = css(rgb('#f0fff6'), look === 'deep' ? 0.14 : 0.32);
        p.stroke(shore);
      }
      return { c, box: { every }, pieces: [{ kind: 'edges', c: e }] };
    }

    /** A picture from a color for each point, with a grain too fine to see: without it a slow change of color shows as steps. */
    function toned(W, H, color) {
      const c = canvas(W, H), out = new ImageData(W, H), d = out.data;
      let seed = 1;
      for (let y = 0, o = 0; y < H; y++) for (let x = 0; x < W; x++, o += 4) {
        seed = seed * 16807 % 2147483647;
        const grain = seed / 2147483647 * 1.6 - 0.3;                          // the store of a color drops what is left of the point
        for (let n = 0; n < 3; n++) d[o + n] = color(x, y, n) + grain;
        d[o + 3] = 255;
      }
      pen(c).putImageData(out, 0, 0);
      return c;
    }
    // ── fields, for a farm without a survey, and the grower's own photo: each is laid over the page's own ground as strongly as the grower wants it ──
    const PAGE = [228, 235, 231], full = color => color.map((v, n) => (v - PAGE[n] * (1 - KEPT)) / KEPT);   // --np-map-ground: at KEPT the picture has the color given
    // each field: its tone, the way of its rows in degrees, the room between them, and its corners on a page of 1707 by 960
    const TONES = ['#dde7e0', '#d8e3dc', '#e0e9e3', '#d4e0d8', '#dbe6df'], FIELDS = [
      [2, 82.5, 26, 1321, -389, 1083, -351, 1151, 162, 1451, 122], [3, 82.5, 26, 1153, 179, 1199, 529, 1536, 461, 1455, 139], [1, 168, 26, -124, -160, -538, -94, -452, 448, 3, 351],
      [1, 171, 32, 1663, 1297, 2347, 1189, 2297, 868, 1642, 923], [4, 170.9, 32, 1626, 943, 1598, 466, 1121, 563, 1150, 1019], [4, 172.5, 20, 1066, -348, 554, -267, 589, 103, 1122, 75],
      [3, 171, 20, 718, 1447, 1154, 1378, 1128, 946, 678, 1035], [4, 78, 26, 261, -221, -107, -163, 20, 347, 358, 275], [4, 168.8, 26, 1127, 929, 1104, 566, 642, 660, 677, 1018],
      [3, 171, 32, 1172, 1375, 1646, 1300, 1627, 961, 1151, 1037], [1, 87, 32, 591, 120, 641, 642, 936, 583, 932, 102], [3, 170.3, 26, -364, 1002, -319, 1288, 207, 1198, 161, 907],
      [3, 76, 20, 1805, -28, 1453, 60, 1553, 457, 1883, 391], [1, 167, 26, 609, 488, 585, 244, 63, 356, 123, 619], [3, 77, 32, 185, 885, 639, 802, 610, 506, 127, 636],
      [1, 166, 32, 1635, -439, 1338, -392, 1448, 43, 1716, -24], [4, 171, 32, 536, -265, 279, -224, 375, 271, 584, 227], [3, 79.7, 26, 663, 1061, 640, 819, 178, 903, 217, 1149],
      [0, 79.7, 32, -45, 926, 167, 888, 46, 359, -140, 399], [2, 85.2, 20, 1839, 417, 1615, 463, 1641, 905, 1894, 884], [4, 87, 20, 953, 579, 1182, 533, 1124, 92, 949, 101]
    ];
    function fields({ W, H, dpr }) {
      const c = canvas(Math.round(W * dpr), Math.round(H * dpr)), g = pen(c), s = Math.max(W / 1707, H / 960);
      g.fillStyle = css(full(rgb('#e7eeea')), 1);
      g.fillRect(0, 0, c.width, c.height);
      g.scale(dpr, dpr);
      g.translate((W - 1707 * s) / 2, (H - 960 * s) / 2);
      g.scale(s, s);
      g.lineWidth = 1.5 / s;
      for (const [tone, turn, room, ...at] of FIELDS) {
        const all = at.flatMap((v, i) => (i % 2 ? [] : [[v, at[i + 1]]])), n = all.length, p = new Path2D(), far = 1100;
        p.moveTo((all[n - 1][0] + all[0][0]) / 2, (all[n - 1][1] + all[0][1]) / 2);
        for (let i = 0; i < n; i++) p.arcTo(...all[i], ...all[(i + 1) % n], 12);
        p.closePath();
        g.fillStyle = css(full(rgb(TONES[tone])), 1);
        g.fill(p);
        g.save();
        g.clip(p);
        g.translate(all.reduce((sum, q) => sum + q[0], 0) / n, all.reduce((sum, q) => sum + q[1], 0) / n);
        g.rotate(turn * Math.PI / 180);
        g.beginPath();
        for (let y = -far; y < far; y += room * 0.62) {
          g.moveTo(-far, y);
          g.lineTo(far, y);
        }
        g.strokeStyle = 'rgba(255,255,255,.45)';
        g.stroke();
        g.restore();
      }
      return { c, box: {} };
    }
    /** A photo in the page's greens: light where it is light, a breath of its own color left, nothing darker than words can stand on. */
    function photo({ W, H, photo: picture }) {
      const c = canvas(W, H), g = pen(c), s = Math.max(W / picture.width, H / picture.height), [lo, hi] = ['#a9c2b4', '#f1f5f2'].map(v => full(rgb(v)));
      g.imageSmoothingQuality = 'high';
      g.drawImage(picture, (W - picture.width * s) / 2, (H - picture.height * s) / 2, picture.width * s, picture.height * s);
      const d = g.getImageData(0, 0, W, H).data, light = new Float32Array(W * H);
      for (let i = 0; i < light.length; i++) light[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11;
      const dark = under(light, 0.02), span = under(light, 0.98) - dark || 1;
      return { c: toned(W, H, (x, y, n) => {
        const i = y * W + x, t = clamp((light[i] - dark) / span) ** 0.8;
        return lo[n] * (1 - t) + hi[n] * t + (d[i * 4 + n] - light[i]) * 0.35;
      }), box: {} };
    }

    return { land: job => (job.look === 'fields' ? fields(job) : job.look === 'photo' ? photo(job) : ground(job)) };
  }
  const api = { make };
  root.LRFMapLand = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);

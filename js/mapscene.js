/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Three drawn grounds: lily pads with a small boat, a river valley, and a carved swell. js/mapback.js lays them behind the Map, dark, and behind every other page, pale.
 *
 * They are pictures and not the farm's own land, so any farm has them. Each is made up from a fixed chance and stays the same every time.
 * It runs in the painter's thread (js/mappaint.js), so `make` stands alone: nothing of the page is used in it.
 *
 *   scene(job) → { c, box: {}, pieces }      job: { what: 'scene', scene: 'pads', 'valley' or 'swell', pale, W, H, dpr, calm: [[x, y, w, h], …], where words stand on it }
 *
 * Dark, the ground is one picture (the scene's own colors, softened) and the drawing on it another, so its strength is an opacity and nothing is
 * painted again. The drawing is made for the strength it starts at (js/mapback.js, FIRST). Pale, it is one picture.
 */
(function (root) {
  'use strict';
  function make() {
    'use strict';
    const TAU = 2 * Math.PI;
    const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), mix = (a, b, t) => a + (b - a) * t, ease = (a, b, v) => {
      const t = clamp((v - a) / (b - a));
      return t * t * (3 - 2 * t);
    };
    const rgb = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)), css = (c, a = 1) => `rgba(${c.map(v => Math.round(v)).join(',')},${a})`, blend = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
    const ramp = (list, t) => {
      const n = list.length - 1, x = clamp(t) * n, i = Math.min(n - 1, Math.floor(x));
      return blend(list[i], list[i + 1], x - i);
    };
    // how each looks: dark for the Map, where names in white stand on it, and pale for the other pages. much: how strong the drawing is on its ground
    const LOOKS = {
      pads: { much: 1, dark: { leaf: ['#0f4335', '#14503c', '#1c6147', '#2a7351', '#3f875b'], water: ['#0a3633', '#0f4541'], vein: '#bcdcb8', veins: 0.46, rim: 0.45, range: 0.72, shadow: 'rgba(2,24,22,.42)', boat: true },
        pale: { leaf: ['#c3d5cb', '#cddcd3', '#d7e4db', '#e0eae2', '#e8f0e8'], water: ['#cfdfdb', '#d8e5e1'], vein: '#ffffff', veins: 0.95, rim: 0.8, range: 0.8, shadow: 'rgba(60,100,85,.20)', boat: false } },
      valley: { much: 0.92, dark: { leaf: ['#114a38', '#1a5a42', '#266c4c', '#377d54', '#4e8f5c'], mist: '#2f6f5e', sky: 0.04, ink: '#cfe3c4', deep: '#0a3a2d', water: ['#6fa9a0', '#3f8380'], say: 0.5, vary: 0.62, tone: 0.34, shade: 0.28 },
        pale: { leaf: ['#c2d6c9', '#cbdcd0', '#d5e3d8', '#dee9de', '#e7efe3'], mist: '#dde8e2', sky: 0.6, ink: '#ffffff', deep: '#9dbcab', water: ['#e6f0ee', '#cfe0dd'], say: 0.62, vary: 0.8, tone: 0.42, shade: 0.1 } },
      swell: { much: 0.92, dark: { far: '#2a7566', near: '#0d3f38', ink: '#cfe5d6', line: 0.4, edge: 0.62, streak: 0.45, shade: 0.32, glow: 0.06 },
        pale: { far: '#e2ebe6', near: '#c6d8ce', ink: '#ffffff', line: 0.85, edge: 1, streak: 0.7, shade: 0.1, glow: 0.25 } },
    };
    function canvas(w, h) {
      const W = Math.max(1, Math.round(w)), H = Math.max(1, Math.round(h));
      if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(W, H);
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      return c;
    }
    /** Chance that falls the same way each time, so a picture never changes between two visits. */
    function chance(seed) {
      const next = () => {
        seed = seed * 16807 % 2147483647;
        return seed / 2147483647;
      };
      next();
      return { next, from: (a, b) => a + (b - a) * next() };
    }
    /** Smooth hills and hollows between -1 and 1. */
    function noise(seed) {
      const r = chance(seed), at = Array.from({ length: 512 }, () => r.next()), g = (i, j) => at[((i * 73856093) ^ (j * 19349663)) & 511];
      return (x, y) => {
        const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
        return mix(mix(g(i, j), g(i + 1, j), a), mix(g(i, j + 1), g(i + 1, j + 1), a), b) * 2 - 1;
      };
    }
    const through = (g, points) => {
      g.beginPath();
      for (const p of points) g.lineTo(p[0], p[1]);
      g.closePath();
    };
    /** A stroke that is thick and thin along its way: [[x, y, width], …]. */
    function brush(g, points) {
      const n = points.length, left = [], right = [];
      if (n < 2) return;
      points.forEach(([x, y, w], i) => {
        const a = points[Math.max(0, i - 1)], b = points[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = 2 * Math.hypot(dx, dy) || 1;
        left.push([x - dy / l * w, y + dx / l * w]);
        right.push([x + dy / l * w, y - dx / l * w]);
      });
      through(g, [...left, ...right.reverse()]);
      g.fill();
    }
    const fall = (g, x0, y0, x1, y1, stops) => {
      const f = g.createLinearGradient(x0, y0, x1, y1);
      for (const [at, color] of stops) f.addColorStop(at, color);
      return f;
    };

    // ── a carved swell: rows of waves, each cut with lines that run thin in the hollow and thick at the crest ──
    function swell(g, { W, H, dpr, z, small }, look) {
      const R = chance(12), wob = noise(5), far = rgb(look.far), near = rgb(look.near), ink = rgb(look.ink), rows = small ? 15 : 12, steps = [];
      for (let u = -160; u <= W + 160; u += 5) steps.push(u);
      g.fillStyle = css(far);
      g.fillRect(0, 0, W, H);
      for (let i = 0; i < rows; i++) {
        const t = i / (rows - 1), base = mix(-H * 0.02, H * 1.1, Math.pow(t, 1.22)), amp = mix(13, 47, t) * z, long = mix(330, 760, t) * z, gap = mix(H * 0.055, H * 0.17, t);
        const waves = [[amp, long, R.from(0, TAU)], [amp * 0.42, long * 0.57, R.from(0, TAU)], [amp * 0.6, long * 1.9, R.from(0, TAU)]], all = waves.reduce((s, w) => s + w[0], 0);
        /** The water `d` under its face: the wave dies away with depth, and its crests lean to the right. */
        const at = (u, d) => {
          let x = u, y = base + d;
          for (const [a, l, p] of waves) {
            const k = TAU / l, e = a * Math.exp(-k * d * 0.75), q = k * u + p;
            x -= 0.82 * e * Math.sin(q) - 0.35 * e * Math.cos(q);
            y -= e * Math.cos(q);
          }
          return [x, y];
        };
        const crest = u => waves.reduce((s, [a, l, p]) => s + a * Math.cos(TAU / l * u + p), 0) / all;
        const lean = (u, from) => clamp(from - 1.1 * (at(u + 6, 0)[1] - at(u - 6, 0)[1]) / 14);
        const body = blend(far, near, Math.pow(t, 0.8));
        g.save();
        through(g, [...steps.map(u => at(u, 0)), [W + 200, H + 300], [-200, H + 300]]);
        g.shadowColor = css(near, look.shade);
        g.shadowBlur = 26 * z * dpr;
        g.shadowOffsetY = -7 * z * dpr;
        g.fillStyle = fall(g, 0, base - amp, 0, base + gap * 1.7, [[0, css(blend(body, ink, look.glow))], [0.35, css(body)], [1, css(blend(body, near, 0.55))]]);
        g.fill();
        g.restore();
        const step = mix(5.2, 11, t) * z * 1.55, lines = Math.ceil((gap + amp * 2.2) / step);
        for (let r = 1; r < lines; r++) {
          const d = r * step * (1 + 0.012 * r), off = R.from(0, 900);
          let run = [];
          const cut = () => {
            const n = run.length;
            if (n > 5) brush(g, run.map(([x, y, w], j) => [x, y, w * Math.min(1, j / 9, (n - 1 - j) / 9)]));
            run = [];
          };
          g.fillStyle = css(ink, look.line * (1 - ease(0.3, 1, r / lines) * 0.72));
          for (const u of steps) {
            const p = at(u, d + wob(u / 140 + off, r) * step * 0.28), high = crest(u), w = (mix(0.7, 1.7, t) * (0.35 + 0.75 * clamp(0.5 + high * 0.75)) + 0.5 * wob(u / 60 + off, 3.3)) * z * 1.25;
            if (wob(u / 190 + off * 0.7, r * 0.31) + high * 0.5 < -0.42 || w < 0.18) cut();
            else run.push([...p, w]);
          }
          cut();
        }
        const wide = mix(5, 13, t) * z;
        g.fillStyle = css(ink, look.edge);
        brush(g, steps.map(u => {
          const p = at(u, 0), w = clamp((crest(u) - 0.12) / 0.75) * wide, side = lean(u, 0.5);
          return [p[0], p[1] + (1 + w * side) / 2, 1.1 * z + w * (0.25 + 0.75 * side)];
        }));
        for (let k = 1; k < 4; k++) {
          let run = [];
          const cut = () => {
            if (run.length > 3) brush(g, run);
            run = [];
          };
          g.fillStyle = css(ink, (0.88 - 0.12 * k) * look.streak);
          for (const u of steps) {
            const high = clamp((crest(u + k * long * 0.02) - 0.3) / 0.6), p = at(u, step * k * 1.25 * (1 + 0.5 * high)), w = high * (0.25 + 0.75 * lean(u, 0.55)) * mix(4.4, 9.5, t) * z * (1 - k * 0.24);
            if (w < 0.25) cut();
            else run.push([...p, w]);
          }
          cut();
        }
      }
    }

    // ── lily pads round a bend of open water ──
    function pads(g, { W, H, dpr, z, small }, look) {
      const R = chance(7), size = noise(3), shade = noise(9), water = look.water.map(rgb), leaf = look.leaf.map(rgb), vein = rgb(look.vein);
      const mid = y => {
        const t = y / H;
        return W * (0.66 - 0.36 * t + 0.115 * Math.sin(t * 5.6 + 0.2) + 0.03 * Math.sin(t * 12));
      };
      const half = y => W * (small ? 0.12 : 0.042) * (1 + 0.45 * Math.sin(y / H * 4 + 1.2)) + 14 * z;
      g.fillStyle = fall(g, 0, 0, W * 0.4, H, [[0, css(water[1])], [1, css(water[0])]]);
      g.fillRect(0, 0, W, H);
      g.fillStyle = css(vein, 0.1);
      for (let i = 0; i < 46; i++) {
        const y = H * i / 46 + R.from(-8, 8), long = R.from(30, 130) * z, x = mid(y) + R.from(-1, 1) * half(y);
        brush(g, Array.from({ length: 21 }, (_, s) => [x + (s / 20 - 0.5) * long, y + 3 * Math.sin(s / 20 * 7 + i), 1.5 * z * Math.sin(Math.PI * s / 20)]));
      }
      const all = [];
      for (let n = 0; n < 26000 && all.length < 2600; n++) {                 // the large leaves first, then small ones where there is room
        const x = R.from(-60, W + 60), y = R.from(-60, H + 60), bed = 0.5 + 0.5 * size(x / 260 / z, y / 260 / z);
        const r = (n < 2600 ? mix(38, 82, Math.pow(clamp(bed + R.from(-0.25, 0.25)), 1.3)) : R.from(20, 34)) * z * 1.3, near = r > 36 * z ? 0.74 : 0.8;
        if (Math.abs(x - mid(y)) / 1.25 - half(y) < r * 0.72) continue;
        if (!all.some(q => (q.x - x) ** 2 + (q.y - y) ** 2 < ((q.r + r) * near) ** 2)) all.push({ x, y, r });
      }
      all.sort((a, b) => a.r - b.r || a.y - b.y);
      for (const { x, y, r } of all) {
        const turn = R.from(0, TAU), tone = clamp(0.4 + look.range * (0.36 * shade(x / 330 / z, y / 330 / z) + R.from(-0.16, 0.16) + 0.1 * (r / (82 * z)) - 0.12 * (y / H))), color = ramp(leaf, tone);
        const slit = 0.035 + 0.05 * R.next(), hx = x + Math.cos(turn) * r * 0.1, hy = y + Math.sin(turn) * r * 0.1;
        const rim = a => r * (1 + 0.03 * Math.sin(3 * a + turn) + 0.022 * Math.sin(7 * a + turn * 2) + 0.012 * Math.sin(13 * a));
        const shape = [[hx, hy], ...Array.from({ length: 73 }, (_, k) => {
          const a = turn + slit + (TAU - 2 * slit) * k / 72, q = rim(a);
          return [x + Math.cos(a) * q, y + Math.sin(a) * q];
        })];
        g.save();
        through(g, shape);
        g.shadowColor = look.shadow;
        g.shadowBlur = 0.28 * r * dpr;
        g.shadowOffsetX = 0.07 * r * dpr;
        g.shadowOffsetY = 0.15 * r * dpr;
        const lit = g.createRadialGradient(x - 0.34 * r, y - 0.42 * r, r * 0.05, x, y, r * 1.15);
        lit.addColorStop(0, css(blend(color, leaf[4], 0.22)));
        lit.addColorStop(0.6, css(color));
        lit.addColorStop(1, css(blend(color, leaf[0], 0.42)));
        g.fillStyle = lit;
        g.fill();
        g.restore();
        g.save();
        through(g, shape);
        g.clip();
        const ribs = Math.max(9, Math.round(r / z / 3.1));
        for (let k = 0; k < ribs; k++) {
          const a = turn + slit + (TAU - 2 * slit) * (k + 0.5) / ribs, long = rim(a) * 0.97, on = (b, q, w) => [hx + Math.cos(b) * long * q, hy + Math.sin(b) * long * q, w];
          g.fillStyle = css(vein, (0.2 + 0.3 * clamp(0.5 - 0.5 * (Math.cos(a) * 0.6 + Math.sin(a) * 0.8))) * look.veins);
          brush(g, Array.from({ length: 11 }, (_, s) => on(a + 0.1 * Math.sin(s / 10 * 3 + k) * s / 10, s / 10, mix(1.5, 0.45, s / 10) * z * clamp(r / (40 * z), 0.55, 1.25))));
          if (r > 30 * z) for (const side of [-1, 1]) brush(g, Array.from({ length: 7 }, (_, s) => on(a + side * (s / 6) * (TAU / ribs) * 0.36, 0.58 + 0.4 * s / 6, 0.62 * z)));
        }
        g.restore();
        through(g, shape);
        g.lineWidth = 1.1 * z;
        g.strokeStyle = fall(g, x - r * 0.7, y - r * 0.7, x + r * 0.7, y + r * 0.7, [[0, css(vein, 0.62 * look.rim)], [0.5, css(vein, 0.14 * look.rim)], [1, css(vein, 0.04 * look.rim)]]);
        g.stroke();
      }
      if (look.boat) boat(g, mid(H * 0.3), H * 0.3, Math.atan2(8, mid(H * 0.3 + 8) - mid(H * 0.3)), z, dpr, vein);
    }
    /** One small boat with someone in it: what says how large the leaves are. */
    function boat(g, x, y, turn, z, dpr, vein) {
      g.save();
      g.translate(x, y);
      g.rotate(turn);
      g.scale(z, z);
      g.lineWidth = 1.2;
      for (const k of [1, 2, 3]) {
        g.strokeStyle = css(vein, 0.24 / k);
        g.beginPath();
        g.moveTo(-30 - k * 16, -6 - k * 7);
        g.quadraticCurveTo(-8, -3 - k * 2, 24, 0);
        g.quadraticCurveTo(-8, 3 + k * 2, -30 - k * 16, 6 + k * 7);
        g.stroke();
      }
      const hull = color => {
        g.beginPath();
        g.moveTo(40, 0);
        g.quadraticCurveTo(12, -11, -34, -5.5);
        g.lineTo(-36, 5.5);
        g.quadraticCurveTo(12, 11, 40, 0);
        g.closePath();
        g.fillStyle = color;
        g.fill();
      };
      const round = (cx, rx, ry, color) => {
        g.beginPath();
        g.ellipse(cx, 0, rx, ry, 0, 0, TAU);
        g.fillStyle = color;
        g.fill();
      };
      g.save();
      g.shadowColor = 'rgba(0,16,16,.7)';
      g.shadowBlur = 12 * dpr;
      g.shadowOffsetX = 4 * dpr;
      g.shadowOffsetY = 8 * dpr;
      hull('#a9743f');
      g.restore();
      g.save();
      g.scale(0.84, 0.72);
      hull('#5e3b20');
      g.restore();
      g.fillStyle = '#c79257';
      for (const at of [-18, 2, 20]) g.fillRect(at, -6.2 + Math.abs(at) * 0.04, 3.4, 12.4 - Math.abs(at) * 0.08);
      g.strokeStyle = '#dcc08c';
      g.lineWidth = 1.8;
      g.beginPath();
      g.moveTo(-14, 3);
      g.lineTo(-46, 21);
      g.stroke();
      round(-12, 7, 8.4, '#1c3b45');
      round(-11, 6.6, 6.6, '#f1e3b4');
      g.restore();
    }

    // ── a river valley: hills on both sides, each worked in fields of its own ──
    function valley(g, { W, H, dpr, z }, look) {
      const R = chance(31), hills = noise(6), P = look.leaf.map(rgb), mist = rgb(look.mist), ink = rgb(look.ink), deep = rgb(look.deep), water = look.water.map(rgb), { say, vary } = look;
      const top = H * 0.168, down = y => (y - top) / (H - top);
      const mid = y => {
        const t = clamp(down(y), 0, 1.3);
        return W * (0.6 + 0.17 * Math.sin(t * 6.4 + 0.6) * Math.pow(t, 0.55) - 0.1 * t);
      };
      const half = y => (4 + 74 * Math.pow(clamp(down(y), 0, 1.3), 1.3)) * z;
      g.fillStyle = fall(g, 0, 0, 0, H * 0.3, [[0, css(blend(mist, ink, look.sky))], [1, css(mist)]]);
      g.fillRect(0, 0, W, H);
      for (let i = 0; i < 4; i++) {
        const line = [[-9, H]];
        for (let x = -9; x <= W + 9; x += 6) line.push([x, H * (0.055 + 0.035 * i) + 26 * hills(x / 210 + i * 9, i * 3.3) + 9 * hills(x / 70, i * 5)]);
        through(g, [...line, [W + 9, H]]);
        g.fillStyle = css(blend(mist, P[1], 0.12 + 0.13 * i));
        g.fill();
      }
      const bed = [];
      for (let y = top; y <= H + 20; y += 5) bed.push(y);
      through(g, [...bed.map(y => [mid(y) - half(y) * 1.3, y]), ...bed.reverse().map(y => [mid(y) + half(y) * 1.3, y])]);
      g.fillStyle = fall(g, 0, top, 0, H, [[0, css(water[0])], [1, css(water[1])]]);
      g.fill();
      for (let i = 0; i < 150; i++) {
        const from = mix(top, H * 1.02, Math.pow(R.next(), 0.75)), k = R.from(-0.95, 0.95), long = mix(20, 150, down(from)) * z;
        g.fillStyle = css(i % 3 ? ink : P[1], (i % 3 ? 0.55 : 0.25) * say);
        brush(g, Array.from({ length: 23 }, (_, j) => {
          const y = from + long * j / 22;
          return [mid(y) + k * half(y), y, mix(0.8, 2.4, down(y)) * z * Math.sin(Math.PI * j / 22)];
        }));
      }
      const HILLS = 19;
      for (let i = 0; i < HILLS; i++) {
        const t = i / (HILLS - 1), side = i % 2 ? 1 : -1, foot = mix(H * 0.17, H * 1.22, Math.pow(t, 1.22)), rise = mix(34, 215, t) * z * R.from(0.8, 1.2), wide = W * R.from(0.5, 0.75), seed = R.from(0, 99);
        const start = mid(foot) + side * half(foot) * 0.96, far = c => blend(c, mist, 0.34 * (1 - t) * (1 - t));
        const face = x => {
          const away = side * (x - start) / wide;
          if (away < 0) return foot;
          return foot - rise * Math.sin(Math.min(away * 2.3, 1.9)) * ease(-0.06, 0.3, away) * (1 + 0.1 * hills(x / 160 / z, seed)) - rise * 0.12 * hills(x / 85 / z + seed, 3) * Math.min(1, away * 6);
        };
        const xs = [];
        for (let x = -20; x <= W + 20; x += 4) if (side * (x - start) >= -2) xs.push(x);
        if (xs.length < 3) continue;
        const bank = y => mid(y) + side * half(y) * (1 + 0.12 * hills(y / 60 / z, seed)), shore = [], last = xs[xs.length - 1];
        for (let y = foot; y <= H + 40; y += 5) shore.push([bank(y), y]);
        const line = xs.map(x => [x, face(x)]), shape = side > 0 ? [...line, [W + 60, H + 60], ...shore.reverse()] : [[-60, H + 60], ...line, ...shore];
        const tone = clamp(look.tone + R.from(-0.18, 0.42) * vary - 0.1 * t), color = far(ramp(P, tone));
        g.save();
        through(g, shape);
        g.shadowColor = css(deep, look.shade);
        g.shadowBlur = 20 * z * dpr * t + 4;
        g.shadowOffsetY = -5 * z * dpr * t;
        g.fillStyle = fall(g, 0, foot - rise, 0, foot + rise * 0.7, [[0, css(blend(color, P[4], 0.34))], [0.5, css(color)], [1, css(blend(color, P[0], 0.55))]]);
        g.fill();
        g.restore();
        g.save();
        through(g, shape);
        g.clip();
        // its fields: each lies between two lines that run down the hill
        const at = (x, d) => [x + side * d * 0.55 * Math.sin(d / rise * 1.2 + seed) + d * 0.2, face(clamp(x, xs[0], last)) + d], cuts = [xs[0] - 60];
        while (cuts[cuts.length - 1] < last + 160) cuts.push(cuts[cuts.length - 1] + R.from(130, 300) * z * mix(0.5, 1.15, t));
        for (let k = 0; k < cuts.length - 1; k++) {
          const kind = Math.floor(R.from(0, 4.6));
          field({ a: cuts[k], b: cuts[k + 1], kind, color: far(ramp(P, clamp(tone + R.from(-0.26, 0.26) * vary))), at, t, foot, rise });
          const hedge = [];
          for (let d = -2; d <= rise * 2.1; d += 7) hedge.push([...at(cuts[k], d), mix(1.6, 5, t) * z * (1 + 0.5 * hills(d / 9, k))]);
          g.fillStyle = css(deep, 0.62 * say);
          brush(g, hedge);
        }
        g.restore();
        g.fillStyle = css(ink, 0.72 * say);
        brush(g, xs.map(x => [x, face(x) + 1, mix(1, 2.8, t) * z * (0.7 + 0.5 * hills(x / 40, seed))]));
        const edge = [];
        for (let y = foot; y <= H + 40; y += 6) edge.push([bank(y), y, mix(1, 3.4, down(y)) * z]);
        g.fillStyle = css(ink, 0.6 * say);
        brush(g, edge);
      }
      /** One field, worked in its own way: rows along the hill, rows down it, round plants, or short tufts. */
      function field({ a, b, kind, color, at, t, foot, rise }) {
        const D = rise * 2.1, u = mix(3.6, 11, t) * z, thin = mix(0.7, 1.9, t) * z, round = [];
        for (let x = a; x <= b; x += 6) round.push(at(x, -3));
        for (let d = 0; d <= D; d += 8) round.push(at(b, d));
        for (let x = b; x >= a; x -= 6) round.push(at(x, D));
        for (let d = D; d >= 0; d -= 8) round.push(at(a, d));
        g.save();
        through(g, round);
        g.fillStyle = fall(g, 0, foot - rise, 0, foot + rise * 0.8, [[0, css(blend(color, P[4], 0.35))], [1, css(blend(color, P[0], 0.5))]]);
        g.fill();
        g.clip();
        if (kind === 0 || kind === 4) {
          g.fillStyle = css(ink, 0.42 * say);
          for (let d = u; d < D; d += u * (1 + d / D * 0.5)) {
            const row = [];
            for (let x = a - 6; x <= b + 6; x += 7) row.push([...at(x, d), thin * (0.7 + 0.5 * hills(x / 30, d))]);
            brush(g, row);
          }
        } else if (kind === 1) {
          g.fillStyle = css(deep, 0.34 * say);
          for (let x = a; x < b; x += u * 1.25) {
            const row = [];
            for (let d = 0; d <= D; d += 9) row.push([...at(x, d), thin * 1.35]);
            brush(g, row);
          }
        } else if (kind === 2) {
          const dots = (color2, off, r) => {
            g.fillStyle = color2;
            g.beginPath();
            for (let d = u; d < D; d += u * 1.35) for (let x = a + (Math.round(d / u) % 2) * u * 0.7; x < b; x += u * 1.5) {
              const [px, py] = at(x, d);
              g.moveTo(px + u * off[0] + r, py + u * off[1]);
              g.arc(px + u * off[0], py + u * off[1], r, 0, TAU);
            }
            g.fill();
          };
          dots(css(deep, 0.4 * say), [0.14, 0.18], u * 0.46);
          dots(css(blend(color, P[4], 0.55 * say)), [0, 0], u * 0.4);
        } else {
          g.fillStyle = css(ink, 0.45 * say);
          for (let d = u * 0.8; d < D; d += u * 0.8) for (let x = a + R.from(0, u); x < b; x += u * 1.7) {
            const [px, py] = at(x + R.from(-1, 1), d);
            brush(g, [[px - u * 0.34, py, 0.2], [px, py - u * 0.05, thin], [px + u * 0.34, py, 0.2]]);
          }
        }
        g.restore();
      }
    }

    const CELL = 16, SOFT = 4.4;                                              // the ground is reckoned every 16 pixels of the page, and softened over about 70
    /** The scene's own colors with no shape left in them, a little darker: what a name stands on once the drawing has stepped back. Softened in numbers, because not every browser can blur a canvas. */
    function softened(from, W, H, dpr) {
      const w = Math.ceil(W / CELL), h = Math.ceil(H / CELL), little = canvas(w, h), g = little.getContext('2d', { willReadFrequently: true }), half = canvas(w * 4, h * 4), k = half.getContext('2d');
      for (const x of [k, g]) x.imageSmoothingQuality = 'high';
      k.drawImage(from, 0, 0, w * 4, h * 4);
      g.drawImage(half, 0, 0, w, h);
      const n = Math.ceil(SOFT * 3), bell = Array.from({ length: 2 * n + 1 }, (_, i) => Math.exp(-(((i - n) / SOFT) ** 2) / 2)), sum = bell.reduce((a, b) => a + b, 0), data = g.getImageData(0, 0, w, h), px = data.data;
      const run = (read, across) => {
        const out = new Float32Array(w * h * 4);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
          let v = 0;
          for (let i = -n; i <= n; i++) v += bell[i + n] * read[(across ? y * w + clamp(x + i, 0, w - 1) : clamp(y + i, 0, h - 1) * w + x) * 4 + c];
          out[(y * w + x) * 4 + c] = v / sum;
        }
        return out;
      };
      const soft = run(run(px, true), false);
      for (let i = 0; i < soft.length; i += 4) for (let c = 0; c < 3; c++) px[i + c] = soft[i + c] * 0.86;
      g.putImageData(data, 0, 0);
      const out = canvas(W * dpr, H * dpr), o = out.getContext('2d');
      o.imageSmoothingQuality = 'high';
      o.drawImage(little, 0, 0, W * dpr, H * dpr);
      return out;
    }

    const DRAW = { pads, valley, swell };
    function scene({ scene: name, pale, W, H, dpr, calm = [] }) {
      const c = canvas(W * dpr, H * dpr), g = c.getContext('2d', { willReadFrequently: true }), small = W < 600, { much, ...look } = LOOKS[name];
      g.scale(dpr, dpr);
      DRAW[name](g, { W, H, dpr, small, z: small ? 0.62 : 1 }, pale ? look.pale : look.dark);
      if (pale) return { c, box: {}, pieces: [] };
      const ground = softened(c, W, H, dpr);
      // the drawing steps back where words stand on it: a soft patch, whose shadow alone falls on the page
      g.globalCompositeOperation = 'destination-out';
      g.fillStyle = '#000';
      g.shadowColor = 'rgba(0,0,0,.8)';
      g.shadowBlur = 18 * dpr;
      g.shadowOffsetX = 2 * W * dpr;
      for (const [x, y, w, h] of calm) g.fillRect(x - 16 - 2 * W, y - 7, w + 32, h + 14);
      g.shadowColor = 'transparent';
      g.fillStyle = `rgba(0,0,0,${1 - much})`;
      if (much < 1) g.fillRect(0, 0, W, H);
      return { c: ground, box: {}, pieces: [{ kind: 'drawing', c }] };
    }
    return { scene };
  }
  root.LRFMapScene = { make };
})(window);

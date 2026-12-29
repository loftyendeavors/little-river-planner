/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* How the Map paints a farm that is played through the year (js/mapyear.js). A garden with nothing in it is drawn in lines on pale ground; the first
 * crop that goes in turns it deep green. Color runs along a bed as it is planted and leaves it the same way, so its marks are painted anew on every
 * frame while they glide, where the Map's other pictures are finished ones that fade.
 *
 *   LRFMapYearDraw.bed(g, bed, box, day, lit, { small, round })     bed: { level, plants, soon, bare, dim, chosen }; lit: how green its garden is, 0 to 1
 *   LRFMapYearDraw.ground(g, box, lit, small)                       a garden's ground, or a phone's tile
 *   LRFMapYearDraw.farmed(g, garden, box, S, dpr, lit)              the same for a garden of the Map, whose houses keep their roofs
 *   LRFMapYearDraw.crates(g, rows, lit)                             rows: { box, name, n, pick, grow, tone, dim }
 *   LRFMapYearDraw.tone(planting, day)
 * A planting: { s, e: its first and last day, picks: [[first, last]], p0, p1: the first and last day of them all, or null, a, z: where along the bed,
 * x0, x1: where across it, v: how much of it is there, 0 to 1, out: it is leaving, back: it was planted from the far end }.
 */
(function (root) {
  'use strict';
  const { clamp } = root.LRFSpring, Draw = root.LRFMapDraw, { mix, roofed } = Draw.kit;
  const NEW = '#2f8f58', NEAR = '#6cac49', PICK = '#cbd343', STAND = '#3d8a5b';   // just planted, near its first picking, being picked, standing after its last
  const DEEP = ['#1b5a45', '#0c3a30'], LINE = '#2f4a3d', PALE = 'rgba(247,250,246,.66)';
  const GROWS = 90;       // days: how long a crop that is never picked takes to its full green
  const COVERS = 0.7;     // the share of its days to the first pick after which a crop has closed over its bed
  const HAIR = 2.4;       // pixels: crates narrower than this are one bar

  const picked = (p, d) => p.picks.some(([a, z]) => a <= d && d <= z);
  const ripe = p => (p.p0 == null ? Math.min(p.e, p.s + GROWS) : p.p0);
  const share = (p, d) => clamp((d - p.s) / Math.max(1, ripe(p) - p.s));
  function tone(p, d) {
    if (picked(p, d)) return PICK;
    if (p.p1 != null && d > p.p1) return p.p1 >= p.e ? PICK : STAND;
    return mix(NEW, NEAR, share(p, d));
  }
  const path = (g, x, y, w, h, r) => {
    g.beginPath();
    g.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2)));
  };
  const down = (g, x0, y0, x1, y1, a, b) => {
    const l = g.createLinearGradient(x0, y0, x1, y1);
    l.addColorStop(0, a);
    l.addColorStop(1, b);
    return l;
  };

  // ── a bed ──
  function planted(g, b, p, [x, y, w, h], day, { small, round }) {
    const from = p.out === !p.back ? p.a + (p.z - p.a) * (1 - p.v) : p.a, to = p.out === !p.back ? p.z : p.a + (p.z - p.a) * p.v, R = Math.round, D = g.getTransform().a || 1, at = v => R(v * D) / D;
    // on whole pixels, or a seam shows between two plantings
    const [X0, X1, Y0, Y1] = (b.level ? [x + from * w, x + to * w, y + p.x0 * h, y + p.x1 * h] : [x + p.x0 * w, x + p.x1 * w, y + (1 - to) * h, y + (1 - from) * h]).map(at), W = X1 - X0, H = Y1 - Y0;
    // a young crop is a slim column within its bed and closes over it well before its first pick, so the open ground still shows round it.
    // Crops that share a stretch of bed, and beds too small for it, go by color alone
    const alone = !small && !round && p.x1 - p.x0 > 0.98 && !b.plants.some(o => o !== p && o.v > 0 && o.a < p.z - 0.01 && o.z > p.a + 0.01);
    const wide = alone && p.s <= day && (p.p0 == null || day < p.p0) ? 0.36 + 0.64 * clamp(share(p, day) / COVERS) : 1, side = R((1 - wide) * (b.level ? H : W)) / 2, end = Math.min(side, 5), [ix, iy] = b.level ? [end, side] : [side, end];
    if (W - 2 * ix <= 0 || H - 2 * iy <= 0) return;
    const t = tone(p, Math.min(day, p.e)), colors = [mix(t, '#f2f7c8', 0.12), mix(t, '#0c3a30', 0.12)];
    g.fillStyle = b.level ? down(g, 0, y, 0, y + h, ...colors) : down(g, x, 0, x + w, 0, ...colors);
    path(g, X0 + ix, Y0 + iy, W - 2 * ix, H - 2 * iy, side < 0.5 ? 0 : Math.min(w, h) * 0.2);
    g.fill();
  }
  function bed(g, b, box, day, lit, how = {}) {
    const { small, round } = how, [x, y, w, h] = box, r = round ? w / 2 : small ? Math.min(3, w / 3) : Math.min(w, h) * 0.2, green = lit > 0.5, line = mix('#4a6457', '#7dab95', lit), most = Math.max(0, ...b.plants.map(p => p.v));
    g.save();
    if (small && w < 5) {   // no room for a line
      path(g, x, y, w, h, r);
      g.globalAlpha = 0.35;
      g.fillStyle = line;
      g.fill();
    } else {
      path(g, x + 0.5, y + 0.5, w - 1, h - 1, r);
      g.globalAlpha = 1 - 0.75 * most;
      g.strokeStyle = line;
      g.lineWidth = 1;
      g.stroke();
    }
    if (b.bare > 0) {
      g.globalAlpha = b.bare;
      g.fillStyle = green ? '#f2f6f0' : '#1c4c3b';
      path(g, x, y, w, h, r);
      g.fill();
    }
    if (most > 0) {
      g.save();
      path(g, x, y, w, h, r);
      g.clip();
      g.globalAlpha = 0.13 * most;
      g.fillStyle = '#dff2e4';
      g.fillRect(x, y, w, h);
      g.globalAlpha = 1;
      for (const p of b.plants) if (p.v > 0) planted(g, b, p, box, day, how);
      g.restore();
    }
    g.globalAlpha = 1;
    if (b.dim > 0) {
      g.globalAlpha = 0.8 * b.dim;
      g.fillStyle = green ? mix(...DEEP, 0.5) : '#e8efe9';
      path(g, x - 1, y - 1, w + 2, h + 2, r + 1);
      g.fill();
      g.globalAlpha = 1 - 0.8 * b.dim;
    }
    if (b.soon > 0.02) {
      const o = small ? 0.75 : 1;
      g.globalAlpha *= b.soon;
      g.strokeStyle = green ? '#ffffff' : '#13241c';
      g.lineWidth = 2 * o;
      path(g, x + o, y + o, w - 2 * o, h - 2 * o, r);
      g.stroke();
    }
    if (b.chosen) {
      g.globalAlpha = 1;
      g.strokeStyle = green ? '#ffffff' : '#13241c';
      g.lineWidth = 3;
      path(g, x - 2.5, y - 2.5, w + 5, h + 5, r + 2.5);
      g.stroke();
    }
    g.restore();
  }

  // ── a garden ──
  const deep = (g, [x, y, w, h]) => down(g, x, y, x + w * 0.4, y + h, ...DEEP);
  function lined(g) {
    g.fillStyle = PALE;
    g.strokeStyle = LINE;
    g.lineWidth = 1.5;
  }
  /** Its shadow, by the canvas's own pixels: a shadow does not follow the scale of what throws it. */
  function under(g, blur, y) {
    const D = g.getTransform().a;
    g.shadowColor = 'rgba(8,42,34,.28)';
    g.shadowBlur = blur * D;
    g.shadowOffsetY = y * D;
  }
  function ground(g, box, lit, small, corner = 12) {
    const [x, y, w, h] = box;
    if (lit > 0) {
      g.save();
      g.globalAlpha *= lit;
      under(g, small ? 6 : 16, small ? 2 : 6);
      g.fillStyle = deep(g, box);
      path(g, x, y, w, h, corner);
      g.fill();
      g.restore();
    }
    if (lit < 1) {
      g.save();
      g.globalAlpha *= 1 - lit;
      lined(g);
      path(g, x + 0.75, y + 0.75, w - 1.5, h - 1.5, corner);
      g.fill();
      g.stroke();
      g.restore();
    }
  }
  /** A house of the Map: in lines while it is bare, and with its own roof, as green as the gardens, once something grows in it. */
  function house(g, garden, box, S, lit) {
    const G = { sheet: box, S, corner: Math.min(16, 5.4 * S), k: Math.min(1.25, Math.max(0.42, S * 0.36)), below: garden.below };
    if (lit) {
      const { all, roof } = roofed(g, G, garden.house);
      g.globalAlpha = 0.93;
      g.fillStyle = deep(g, box);
      g.fill(roof);
      g.globalAlpha = 1;
      g.strokeStyle = 'rgba(224,246,233,.8)';
      g.lineWidth = 1.25;
      g.stroke(roof);
      g.stroke(all);
      return;
    }
    const none = root.document.createElement('canvas').getContext('2d'), { all, roof } = roofed(none, G, garden.house);   // for its shape alone
    lined(g);
    g.lineJoin = 'round';
    g.fill(all);
    g.stroke(all);
    g.lineWidth = 1;
    g.stroke(roof);
  }
  function farmed(g, garden, box, S, lit) {
    if (garden.house) house(g, garden, box, S, lit);
    else ground(g, box, lit ? 1 : 0, false, Math.min(16, 5.4 * S));
  }

  // ── crates: a row a crop, a square a crate, as on the Map ──
  function crates(g, rows, lit) {
    for (const { box: [x, y, w, h], name, n, pick, grow, tone: t, dim } of rows) {
      const z = Math.min(14.5, h * 0.56), word = z >= 6.5 && name.find(t => Draw.width(t, z, 600) <= w), high = word ? h * 0.36 : h * 0.6, step = Math.min(high * 1.22, (w + 1) / Math.max(1, n)), gap = Math.max(0.9, step * 0.2), top = y + h - high - 0.5;
      g.save();
      g.globalAlpha = 1 - 0.75 * dim;
      if (word) {
        g.fillStyle = mix(LINE, '#ffffff', lit);
        g.font = `600 ${z}px "Instrument Sans", sans-serif`;
        g.fillText(word, x, y + z * 0.76);
      }
      const color = i => (i < pick ? PICK : t), line = mix('#4a6457', '#7dab95', lit);
      if (step < HAIR) {   // so many that a square each would be a hair
        const at = k => w * Math.min(1, k / n);
        g.strokeStyle = line;
        g.strokeRect(x + 0.5, top + 0.5, w - 1, high - 1);
        g.fillStyle = t;
        g.fillRect(x, top, at(grow), high);
        g.fillStyle = PICK;
        g.fillRect(x, top, at(pick), high);
      } else for (let i = 0; i < n; i++) {
        const has = clamp(grow - i), q = [x + i * step, top, step - gap, high];
        path(g, ...q, 2);
        if (has > 0) {
          g.save();
          g.globalAlpha *= has;
          g.fillStyle = color(i);
          g.fill();
          g.restore();
        }
        if (has < 1) {
          path(g, q[0] + 0.5, q[1] + 0.5, q[2] - 1, q[3] - 1, 2);
          g.strokeStyle = line;
          g.lineWidth = 1;
          g.stroke();
        }
      }
      g.restore();
    }
  }
  root.LRFMapYearDraw = { bed, ground, farmed, crates, tone, picked, share, young: s => mix(NEW, NEAR, s), PICK };
})(window);

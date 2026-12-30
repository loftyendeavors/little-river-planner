/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* How the farm is drawn (#1389): a bed, a garden, towers and crates, into any canvas.
 *
 * The same bed stands on the Map, and later on Harvest, Which bed, Successions and paper, so it is drawn here once. White is open. Green
 * is a crop: pale while it grows, a clear step deeper while it is picked. One green for every crop: the photo says which. The corner of a
 * bed is a fifth of its width at every size, and its photo has the same corner. An upright bed has its photo at the south end and its number
 * at the north; a level bed is read from the left.
 *
 *   draw.wear(colors)            the colors by name; the page reads them from css/page-map.css (--np-map-…), see COLORS
 *   draw.photos(key => image)    where a variety's picture is found, and under pictures/tower and pictures/tower-plants what a tower is drawn from
 *   draw.garden(ctx, spec, o)    a garden from the whole farm. o: { S: pixels to one of the Map's units, dpr, ox, oy: the units at the
 *                                canvas's corner }. The spec is what js/mapsay.js gives: plain values, so that it can be sent to a worker
 *   draw.boxes(spec, o)          the same beds' places in pixels, [[id, [x, y, w, h]], …]
 *   draw.one(ctx, spec, o, id, q)   one bed of that garden by itself, with the words and the size it has there
 *   draw.letters(width)          the size of letter on a bed that wide; 0 where none can be read
 *   draw.dress(name)            what the gardens lie on: 'glass' or 'soil', and -light, -dark or -plain for the land under them; draw.groundCss(name) for the page
 *   draw.flat(on)                for paper: no shadows, thin lines, and the largest letters most beds of a garden have room for
 *   draw.tape(q, bed, dpr)       where a bed's drip lines lie over its rows, for the page to lay over the drawing
 *   draw.width(text, size, weight), draw.fill(tone)     what a page needs to set words and samples beside the drawing
 *
 * Some beds can come forward (bed.lit: open ground, with a line round it and a stronger plus; bed.show: what is looked for, as it is); with
 * spec.front set all others step back: pale, without a word or a photo. An opened garden is js/mapopen.js, drawn with the parts in `kit`.
 *
 * `make` holds everything it needs, so that the painter can start it again in a thread of its own (js/mappaint.js). It is given what draws a
 * tower (js/towerpic.js) and what stands in the towers' and the crates' gardens (js/mapcrates.js).
 * No plan is read in this file.
 */
(function (root) {
  'use strict';
  function make(pic, stands) {
    'use strict';
    const FACE = '"Instrument Sans", "Segoe UI", system-ui, -apple-system, sans-serif';   // the page's own list (--np-face): a word is as wide as it is measured here, before the letters have come too
    /** What the page hands over by name. Four shades of each bed: its light, its foot, the line of its rows, the deepest a row may be. */
    const COLORS = ['young', 'young-foot', 'young-row', 'young-deep', 'ripe', 'ripe-foot', 'ripe-row', 'ripe-deep', 'pick', 'pick-foot', 'pick-row', 'pick-deep',
      'next', 'next-foot', 'next-row', 'next-deep', 'open', 'open-foot', 'open-row', 'open-deep', 'open-line', 'best', 'best-row', 'best-deep', 'good-line', 'rest', 'rest-foot', 'rest-row', 'rest-deep',
      'more-0', 'more-1', 'more-2', 'more-3', 'more-4', 'more-5', 'more-line', 'more-foot', 'card', 'house', 'go', 'ink', 'mut', 'on', 'on-pick', 'on-more', 'number', 'faint', 'clash', 'shade'];
    const C = {};
    let photo = () => null, FLAT = false, dressed = null, K = C;   // K: the colors of the ground the beds lie on, for what stands on it

    // ── colors ──
    const parts = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
    const mix = (a, b, t) => {
      const to = parts(b);
      return '#' + parts(a).map((v, i) => Math.round(v + (to[i] - v) * t).toString(16).padStart(2, '0')).join('');
    };
    const clear = (c, share) => `rgba(${parts(c).join()},${share})`;
    const shades = name => ({ a: C[name], b: C[`${name}-foot`], m: C[`${name}-row`], d: C[`${name}-deep`] });
    /** A growing crop's green: from its planting (0) to its first picking (1). */
    function growing(grown) {
      const a = shades('young'), b = shades('ripe'), t = Math.max(0, Math.min(1, grown || 0));
      return { a: mix(a.a, b.a, t), b: mix(a.b, b.b, t), m: mix(a.m, b.m, t), d: mix(a.d, b.d, t) };
    }
    const STEPS = [0, 0.2, 0.45, 0.7, 0.88, 1];
    /** One green for money and use, without steps: the more, the deeper, so that two beds are only alike when their figures are. */
    function more(share) {
      const t = Math.max(0, Math.min(1, share));
      let i = 1;
      while (STEPS[i] < t) i++;
      const a = mix(C[`more-${i - 1}`], C[`more-${i}`], (t - STEPS[i - 1]) / (STEPS[i] - STEPS[i - 1])), b = mix(a, C['more-foot'], 0.1);
      return { a, b, m: b, d: b, line: t < 0.36 ? C['more-line'] : null, ink: t > 0.6 ? C['on-more'] : C.on };
    }
    const light = c => parts(c).map(v => v / 255).map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
    const contrast = (a, b) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);
    /** The color of a row on its bed: as quiet as it can be and still be seen. */
    function rowInk(tone, on, share) {
      let t = share, c = mix(on, tone.m, t);
      for (; contrast(c, on) < 1.3 && t < 1; t += 0.02) c = mix(on, tone.m, t);
      for (let k = 0; contrast(c, on) < 1.3 && k < 1; k += 0.02) c = mix(tone.m, tone.d, k);
      return c;
    }

    // ── small tools ──
    const pixels = g => {
      const t = g.getTransform();
      return Math.hypot(t.a, t.b);
    };
    const box = (g, q, r) => {
      g.beginPath();
      g.roundRect(q[0], q[1], Math.max(0, q[2]), Math.max(0, q[3]), Math.max(0, Math.min(r, q[2] / 2, q[3] / 2)));
    };
    const font = (size, weight = 600) => `${weight >= 560 ? 600 : 400} ${size}px ${FACE}`;
    const text = (g, t, x, y, size, weight, color, align = 'left') => {
      g.font = font(size, weight);
      g.fillStyle = color;
      g.textAlign = align;
      g.textBaseline = 'alphabetic';
      g.fillText(t, x, y);
    };
    const canvas = (w, h) => {
      if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      return c;
    };
    const ruler = canvas(9, 9).getContext('2d'), widths = new Map();
    function width(t, size, weight = 600) {
      const key = `${size}|${weight}${t}`;
      let w = widths.get(key);
      if (w == null) {
        ruler.font = font(size, weight);
        w = ruler.measureText(t).width;
        widths.set(key, w);
      }
      return w;
    }
    /** On whole pixels of the screen, so that an edge is an edge. */
    function snap(g, q) {
      const D = pixels(g), f = v => Math.round(v * D) / D, x = f(q[0]), y = f(q[1]);
      return q[2] > q[3] ? [x, y, f(q[0] + q[2]) - x, f(q[3])] : [x, y, f(q[2]), f(q[1] + q[3]) - y];
    }

    // ── what a bed is made of: one body, a little light on its upper edge, two shadows under it ──
    const AWAY = 9999;
    const outline = (g, q, r) => (dx = 0, hole = false) => {
      g.beginPath();
      if (hole) g.rect(q[0] + dx - 60, q[1] - 60, q[2] + 120, q[3] + 120);
      g.roundRect(q[0] + dx, q[1], q[2], q[3], r);
    };
    /** A shadow of a shape, without the shape: it is drawn far to the side and only its shadow falls here. */
    function shadow(g, path, color, blur, down) {
      const D = pixels(g);
      g.save();
      g.shadowColor = color;
      g.shadowBlur = blur * D;
      g.shadowOffsetX = -AWAY * D;
      g.shadowOffsetY = down * D;
      g.fillStyle = '#000';
      path(AWAY);
      g.fill();
      g.restore();
    }
    function shadowInside(g, path, color, blur, down) {
      const D = pixels(g);
      g.save();
      path(0);
      g.clip();
      g.shadowColor = color;
      g.shadowBlur = blur * D;
      g.shadowOffsetX = -AWAY * D;
      g.shadowOffsetY = down * D;
      g.fillStyle = '#000';
      path(AWAY, true);
      g.fill('evenodd');
      g.restore();
    }
    function skin(g, q, tone) {
      const l = g.createLinearGradient(0, q[1], 0, q[1] + q[3]);
      l.addColorStop(0, mix(tone.a, '#ffffff', 0.06));
      l.addColorStop(0.42, tone.a);
      l.addColorStop(1, mix(tone.a, tone.b, 0.75));
      return l;
    }
    /** The same for a page's own sample of a bed. */
    const fill = tone => `linear-gradient(${mix(tone.a, '#ffffff', 0.06)},${tone.a} 42%,${mix(tone.a, tone.b, 0.75)})`;
    const CORNER = 0.2, PHOTO_CORNER = (CORNER - 0.078) / 0.844;
    /**
     * One body with one edge. pieces: [[the box from the head to where the piece ends, its tone], …]; the last is the whole. `parted`: they are
     * different crops, so the ground shows between them.
     */
    function body(g, pieces, parted, corner = CORNER) {
      const n = pieces.length - 1, Q = pieces[n][0], level = Q[2] > Q[3], t = Math.min(Q[2], Q[3]), D = pixels(g), r = t * corner, path = outline(g, Q, r), tone = pieces[n][1];
      const m = Math.max(0, Math.min(1, (t - 25) / 40)), v = (a, b) => a + (b - a) * m, z = Math.min(1, t / 25);
      g.save();
      if (!FLAT) {
        shadow(g, path, clear(C.shade, 0.07), v(6, 13) * z, v(2.4, 5) * z);
        shadow(g, path, clear(C.shade, 0.16), v(1.6, 2.6) * z, v(0.8, 1.2) * z);
      }
      g.save();
      path();
      g.fillStyle = n && parted ? K.card : skin(g, Q, tone);
      g.fill();
      if (n) {
        g.clip();
        const gap = parted ? Math.max(1, Math.round(Math.max(t < 12 ? 0.6 : 1.4, t * 0.045) * D)) / D : 0, fromFoot = !level && pieces[0][0][1] > Q[1] + 0.01;
        for (let i = n; i >= 0; i--) {
          const end = level ? pieces[i][0][2] : pieces[i][0][3], from = i ? (level ? pieces[i - 1][0][2] : pieces[i - 1][0][3]) + gap : 0;
          g.fillStyle = skin(g, Q, pieces[i][1]);
          if (level) g.fillRect(Q[0] + from, Q[1], end - from, Q[3]);
          else if (fromFoot) g.fillRect(Q[0], Q[1] + Q[3] - end, Q[2], end - from);
          else g.fillRect(Q[0], Q[1] + from, Q[2], end - from);
        }
      }
      g.restore();
      if (FLAT) {
        path();
        g.strokeStyle = C['more-line'];
        g.lineWidth = 1;
        g.stroke();
      } else if (t >= 9) {
        shadowInside(g, path, `rgba(255,255,255,${tone.bare ? 0.01 : 0.72})`, v(0.7, 1.3), v(0.8, 1.15));
        shadowInside(g, path, pieces[0][1].bare ? clear(C.shade, 0.2) : pieces[0][1].white ? 'rgba(255,255,255,0.2)' : 'rgba(18,58,36,0.2)', v(2, 4), -v(1, 2));
      }
      const thick = v(1.25, 1.75);
      pieces.forEach(([q, own], i) => {
        if (!own.line) return;
        g.save();
        if (n && level) {
          const from = i ? pieces[i - 1][0][2] : 0;
          g.beginPath();
          g.rect(Q[0] + from, Q[1], q[2] - from, Q[3]);
          g.clip();
        }
        g.strokeStyle = own.line;
        g.lineWidth = thick;
        box(g, [Q[0] + thick / 2, Q[1] + thick / 2, Q[2] - thick, Q[3] - thick], r - thick / 2);
        g.stroke();
        g.restore();
      });
      g.restore();
    }
    /** The bed that suits best what the grower is about to plant (tier 1); the others that suit it stay white. */
    const bestTone = () => ({ a: C.best, b: C.best, m: C['best-row'], d: C['best-deep'], white: true });
    const openTone = () => ({ ...shades('open'), line: C['open-line'], white: true });
    const restTone = () => ({ ...shades('rest'), bare: true });
    /**
     * In use: the bed is full as far as its share of the season goes, and pale after that, so that it is not taken for the shades of money. The pieces
     * for body(); long: the bed's length, upTo: its box to a length. Within a hair of either end it is one piece: a sliver would look like a fault.
     */
    function filled(share, long, thick, upTo) {
      const to = Math.round(long * Math.min(1, share)), whole = share >= 0.985, tone = whole ? shades('pick') : shades('rest');
      return !whole && to > thick * 0.1 ? [[upTo(to), shades('pick')], [upTo(long), tone]] : [[upTo(long), tone]];
    }
    const CARE = { hot: { a: '#ff8f57', b: '#e2602b', ink: '#ffffff' }, watch: { a: '#8fb4bf', b: '#82a9b5', ink: '#0e2c35' }, fine: { a: '#cfe8d3', b: '#c7e2cb', ink: '#1c3a2a' }, unseen: { a: '#f4f6f4', b: '#eff3f0', ink: '#46504a', white: true }, none: { a: '#6f9a86', b: '#6a9581', ink: '#46504a', bare: true } };
    /** Health: a bed in the one shade of how it does. dim: another card is pressed. */
    function cared({ look, dim }) {
      const { a, b, ...tone } = CARE[look], pale = c => (dim ? mix(c, '#dfe8e3', 0.72) : c);
      return { ...tone, a: pale(a), b: pale(b), m: pale(b), d: pale(b) };
    }
    const WATER = { water: ['#17608f', '#3d92c6'], 'soon-water': ['#5fa9cc', '#a3d6ea'], hot: ['#cf5019', '#f47c44'] };   // [at the foot, at the top]
    /** Water: the bed as it is, and within it, a little slimmer, what is left in its soil. The bed shows all round, so that only the water has color. */
    function pool(g, q, b, w, h) {
      const [x, y, W, H] = q, { look, level, dim } = b.care, D = pixels(g), edge = Math.max(1, Math.round(w * 0.17 * D)) / D, cut = Math.round((h - 2 * edge) * Math.max(level, 0.025) * D) / D, [foot, top] = WATER[look];
      const f = b.level ? [x + edge, y + edge, cut, H - 2 * edge] : [x + edge, y + H - edge - cut, W - 2 * edge, cut], l = b.level ? g.createLinearGradient(f[0], 0, f[0] + cut, 0) : g.createLinearGradient(0, f[1] + cut, 0, f[1]);
      l.addColorStop(0, foot);
      l.addColorStop(1, top);
      g.save();
      if (dim) g.globalAlpha = 0.26;
      outline(g, q, w * 0.24)();
      g.fillStyle = FLAT ? '#e9eeeb' : 'rgba(210,233,228,.40)';
      g.fill();
      outline(g, f, Math.min((w - 2 * edge) * 0.32, cut / 2))();
      g.fillStyle = l;
      g.fill();
      g.restore();
    }
    const cropTone = p => (p.pick ? shades('pick') : growing(p.grown));

    /** The even margin round a photo in its bed. */
    const margin = (g, w) => Math.max(1, Math.round(w * 0.078 * pixels(g))) / pixels(g);
    // Made once for a size and kept: photo and shade first, then one clean edge for both, or the edge would be drawn three times over and look cut
    const prints = new Map();
    function print(keys, px, fine, corner, D, m) {
      const c = canvas(px, px), x = c.getContext('2d', { willReadFrequently: true });
      x.imageSmoothingQuality = 'high';
      keys.forEach((key, i) => {
        const p = photo(key), w = px / keys.length, s = Math.max(px / p.width, px / p.height) * 1.02, x0 = Math.round(i * w), x1 = Math.round((i + 1) * w);
        x.save();
        x.beginPath();
        x.rect(x0 + (i ? 1 : 0), 0, x1 - x0 - (i ? 1 : 0), px);
        x.clip();
        x.drawImage(p, (x0 + x1) / 2 - p.width * s / 2, px / 2 - p.height * s / 2, p.width * s, p.height * s);
        x.restore();
      });
      if (fine) {
        const path = (dx = 0, hole = false) => {
          x.beginPath();
          if (!hole) {
            x.rect(-1, -1, px + 2, px + 2);
            return;
          }
          x.rect(dx - px, -px, 3 * px, 3 * px);
          x.roundRect(dx, 0, px, px, px * corner);
        };
        shadowInside(x, path, 'rgba(6,24,14,0.52)', (1.6 + 2 * m) * D, (0.7 + 0.8 * m) * D);
      }
      x.globalCompositeOperation = 'destination-in';
      x.beginPath();
      x.roundRect(0, 0, px, px, px * corner);
      x.fill();
      return c;
    }
    const pictured = keys => [...new Set(keys)].filter(k => k && photo(k));
    /** The photos of a bed as one square, its middle at cx, cy. */
    function picture(g, keys, cx, cy, d, corner = PHOTO_CORNER) {
      const D = pixels(g), px = Math.max(1, Math.round(d * D)), fine = d > 13 && !FLAT, m = Math.max(0, Math.min(1, (d - 21) / 36)), key = [keys.join(), px, fine ? D.toFixed(2) : 0, corner].join('|');
      let c = prints.get(key);
      if (!c) {
        if (prints.size > 700) prints.clear();
        c = print(keys, px, fine, corner, D, m);
        prints.set(key, c);
      }
      if (fine) {
        g.fillStyle = 'rgba(255,255,255,0.52)';
        g.beginPath();
        g.roundRect(cx - d / 2 + 0.1, cy - d / 2 + 0.85 + 0.45 * m, d - 0.2, d - 0.2, d * corner);
        g.fill();
      }
      g.drawImage(c, cx - px / D / 2, cy - px / D / 2, px / D, px / D);
    }
    function plus(g, cx, cy, d, strong) {
      if (d >= 13 || strong) {
        g.fillStyle = strong ? C.go : C.best;
        g.beginPath();
        g.roundRect(cx - d / 2, cy - d / 2, d, d, d * PHOTO_CORNER);
        g.fill();
      }
      const a = Math.max(3, Math.min(9, d * 0.18));
      g.strokeStyle = strong ? '#ffffff' : C.go;
      g.lineWidth = Math.max(1.5, Math.min(2.4, d * 0.07));
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(cx - a, cy);
      g.lineTo(cx + a, cy);
      g.moveTo(cx, cy - a);
      g.lineTo(cx, cy + a);
      g.stroke();
    }
    /** Two plantings are booked on the same ground here: an orange tag at the bed's far end, before its number. */
    function clash(g, w, h, numbered) {
      const d = Math.min(18, w * 0.7), y = h - w * 0.5 - (numbered ? w * 0.8 : 0);
      g.fillStyle = C.clash;
      g.beginPath();
      g.arc(w / 2, y, d / 2, 0, 7);
      g.fill();
      return y;
    }

    // ── one bed ──
    /** Its parts from the head on: crops that lie side by side over the same feet are one part. */
    function lengths(b) {
      const out = [];
      for (const p of b.parts) {
        const had = out.find(s => Math.abs(s.f0 - p.f0) < 0.01);
        if (had) had.p.push(p);
        else out.push({ f0: p.f0, f1: p.f1, p: [p] });
      }
      if (b.tier === 4) return holes(out);
      if (out.length === 1) {
        out[0].f0 = 0;
        out[0].f1 = 1;
      }
      return out;
    }
    /** Where a crop could stand in what is left of a bed, the feet that are free are a part too. */
    function holes(list) {
      const out = [];
      let to = 0;
      for (const s of [...list, { f0: 1 }]) {
        if (s.f0 - to > 0.04) out.push({ f0: to, f1: s.f0, p: [], hole: true });
        if (s.p) out.push(s);
        to = Math.max(to, s.f1 || 1);
      }
      return out;
    }
    const partTone = s => s.hole ? openTone() : cropTone({ pick: s.p.some(p => p.pick), grown: Math.max(...s.p.map(p => p.grown || 0)) });
    const partPhotos = (s, w) => pictured(s.p.flatMap(p => p.photos)).slice(0, w < 44 ? 2 : 3);
    /** From here on everything is drawn along the bed: its head at 0,0, w across, h along. */
    function along(g, b, q, w, h) {
      if (b.level) {
        g.translate(q[0], q[1] + w);
        g.rotate(-Math.PI / 2);
        return;
      }
      g.translate(q[0] + w, q[1] + h);
      g.rotate(Math.PI);
    }
    /** What must not turn with the bed: a photo, a plus, a number. */
    function upright(g, b, cx, cy, act) {
      g.save();
      g.translate(cx, cy);
      g.rotate(b.level ? Math.PI / 2 : Math.PI);
      act();
      g.restore();
    }
    function wordAlong(g, t, w, y, size, weight, color) {
      g.save();
      g.translate(w / 2, y);
      g.rotate(Math.PI / 2);
      text(g, t, 0, size * 0.355, size, weight, color);
      g.restore();
    }
    /** A bed that steps back: its own color, almost gone into the card. */
    function faint(g, pieces, w) {
      const Q = pieces[pieces.length - 1][0], r = w * CORNER;
      g.save();
      box(g, Q, r);
      g.clip();
      for (const [q, tone] of pieces.slice().reverse()) {
        g.fillStyle = mix(tone.a, K.card, 0.74);
        g.fillRect(...q);
      }
      g.restore();
      const line = pieces.map(p => p[1].line).find(Boolean);
      if (!line) return;
      g.strokeStyle = mix(line, K.card, 0.62);
      g.lineWidth = 1;
      box(g, [Q[0] + 0.5, Q[1] + 0.5, Q[2] - 1, Q[3] - 1], r - 0.5);
      g.stroke();
    }
    /**
     * The line round a bed that comes forward. Where a crop looks for its bed: strong round the best and round the one the grower has chosen, quieter
     * round the others that suit it, thin where only a part is free, none where the same family has just stood (tiers 1 to 4).
     */
    const RINGS = { 1: 3, 2: 1.6, 4: 1.2 };
    function ring(g, q, w, b, corner = CORNER) {
      if (b.tier === 3 && !b.on) return;
      const m = (b.on ? 3 : b.tier ? RINGS[b.tier] : 2.2) * Math.max(0.7, Math.min(1, w / 26));
      g.strokeStyle = FLAT ? (b.tier > 1 && !b.on ? C['good-line'] : C.go) : b.tier > 1 && !b.on ? K.mut : K.ring;
      g.lineWidth = m;
      box(g, [q[0] - m / 2, q[1] - m / 2, q[2] + m, q[3] + m], w * corner + m / 2);
      g.stroke();
    }
    const NUMBERED = 29.5;   // how wide a bed is to show its number, in pixels before it is set on whole ones: so every bed of a garden shows it, or none
    const numberSize = w => (w >= 100 ? 20 : w >= 34 ? 16 : 13);
    function bed(g, box0, b) {
      const q = snap(g, box0), w = b.level ? q[3] : q[2], h = b.level ? q[2] : q[3], number = (b.level ? box0[3] : box0[2]) >= NUMBERED ? b.number : '';
      if (w < 1 || h < 1) return;
      if (b.follow) {
        follow(g, q, b, w, h);
        return;
      }
      if (b.care && b.care.level != null) {
        pool(g, q, b, w, h);
        return;
      }
      const segs = b.state === 'crop' ? lengths(b) : [], own = b.care ? cared(b.care) : b.fill != null ? { ink: C.on } : b.more == null ? null : more(b.more), upTo = l => (b.level ? [q[0], q[1], l, w] : [q[0], q[1] + h - l, w, l]);
      const pieces = b.care ? [[upTo(h), own]] : b.fill != null ? filled(b.fill, h, w, upTo) : segs.length ? segs.map((s, i) => [upTo(i === segs.length - 1 ? h : Math.round(h * s.f1)), own || partTone(s)])
        : [[upTo(h), own || (b.state === 'open' ? (b.tier === 1 ? bestTone() : openTone()) : restTone())]];
      if (b.dim) {
        faint(g, pieces, w);
        numbered(g, b, number, q, w, h, C.faint);
        return;
      }
      body(g, pieces, b.fill == null && !b.care);
      if (b.lit || b.on) ring(g, q, w, b);
      g.save();
      along(g, b, q, w, h);
      const e = margin(g, w), d = w - 2 * e, tag = b.tag;
      segs.forEach((s, i) => {
        const y0 = h * s.f0, len = h * (s.f1 - s.f0), size = Math.min(d, len - 4), photos = partPhotos(s, w);
        if (size > 4 && photos.length) upright(g, b, w / 2, y0 + e + size / 2, () => picture(g, photos, 0, 0, size));
        if (!own && (tag ? w >= 40 : w >= 20)) rows(g, b, s, { w, h, y0, number, len, one: segs.length === 1, last: i === segs.length - 1, tag: tag && tag.at.get(i), photos });
      });
      const coming = b.state === 'open' ? pictured(b.coming || []) : [];   // what is to be planted there this week
      if (b.state === 'open' && w >= 11 && !own) upright(g, b, w / 2, w / 2, () => (coming.length ? picture(g, coming.slice(0, 2), 0, 0, d) : plus(g, 0, 0, d, b.tier ? b.tier === 1 : b.lit)));
      if (tag) for (const [i, t] of tag.at) wordAlong(g, t.text, w, t.from, tag.size, 600, own ? own.ink : segs[i] && segs[i].p.some(p => p.pick) ? C['on-pick'] : b.tier === 3 ? C.mut : C.on);
      if (b.clash) {
        const y = clash(g, w, h, number), size = Math.min(13, w * 0.5);
        upright(g, b, w / 2, y, () => text(g, '!', 0, size * 0.36, size, 600, '#ffffff', 'center'));
      }
      g.restore();
      numbered(g, b, number, q, w, h, own ? own.ink : b.parts.some(p => p.pick) ? C.ink : b.state === 'rest' ? C.mut : C.number);
    }
    /** Its number, at its far end. */
    function numbered(g, b, number, q, w, h, color) {
      if (!number) return;
      const size = numberSize(w), [x, y] = b.level ? [q[0] + h - w / 2, q[1] + w / 2] : [q[0] + w / 2, q[1] + w / 2];
      text(g, number, x, y + size * 0.36, size, 640, color, 'center');
    }
    /** Along a bed: from where to where the rows of a part run, clear of its photo, its words and the bed's number. */
    function runOf(w, h, { y0, len, last, photo, number, tag }) {
      const from = y0 + (photo ? w : w * 0.28) + (w >= 100 ? w * 0.09 : Math.max(4, w * 0.11)) + (tag ? tag.w + w * 0.12 : 0);
      return [from, last ? h - (number ? Math.max(w * 0.8, w * 0.5 + 15) : Math.max(4, w * 0.11)) : y0 + len - Math.max(5, w * 0.12)];
    }
    /** Across a bed: u, the size of an inch of its top; X, where an inch from the top's edge lies. */
    function acrossOf(w, inches) {
      const pad = w * 0.13, u = (w - 2 * pad) / inches;
      return { u, X: a => w - pad - u * Math.max(0, Math.min(inches, a)) };
    }
    /**
     * Where a bed's drip lines lie over its rows, as boxes [x, y, w, h] on whole pixels of the screen (D to one of the page's), by the
     * measure its rows are drawn with; a little shorter than they are. b: { level, number, photo, across: inches of its top, at: a line's inches }.
     */
    function tape(q, b, D) {
      const f = v => Math.round(v * D) / D, w = b.level ? q[3] : q[2], h = b.level ? q[2] : q[3], { X } = acrossOf(w, b.across), short = w * 0.1;
      const [from, to] = runOf(w, h, { y0: 0, len: h, last: true, photo: b.photo, number: w >= NUMBERED && b.number }), long = f(to - from - 2 * short), thick = Math.max(1, Math.round(Math.max(1.5, Math.min(3, w * 0.032)) * D)) / D;
      if (long <= 10) return [];
      return b.at.map(a => {
        const side = w - X(a) - thick / 2;
        return b.level ? [f(q[0] + from + short), f(q[1] + side), long, thick] : [f(q[0] + side), f(q[1] + h - to + short), thick, long];
      });
    }
    /** The rows of a part as plain bands, where they lie across the bed; the rows of its bed top that stand empty, paler. */
    function rows(g, b, s, { w, h, y0, number, len, one, last, tag, photos }) {
      const all = s.p.flatMap(p => (p.rows || []).map(a => [a, p]));
      const [from, to] = runOf(w, h, { y0, len, last, photo: photos.length, number, tag });
      if (to - from <= 10 || !all.length) return;
      const inches = (s.p.find(p => p.across) || {}).across || 42, { u, X } = acrossOf(w, inches);
      const used = all.map(a => a[0]), free = one ? [...new Set(s.p.flatMap(p => p.free || []))].filter(a => !used.some(v => Math.abs(v - a) < 4)) : [];
      const places = [...used, ...free].sort((a, z) => a - z), gap = places.length > 1 ? u * Math.min(...places.slice(1).map((v, i) => v - places[i])) : w * 0.5;
      const edge = all.map(([a]) => 2 * (Math.min(X(a), w - X(a)) - w * 0.085)).filter(v => v > 1.3);
      const wide = p => Math.max(1.3, Math.min(p.spread * u * (0.46 + 0.54 * (p.pick ? 1 : p.grown || 0)), Math.max(gap * 0.62, 1.3), ...edge));
      const band = (x, z) => g.roundRect(x - z / 2, from, z, to - from, Math.min(z / 2, w * 0.055));
      const tone = partTone(s), picking = s.p.some(p => p.pick);
      if (free.length) {
        const z = wide(s.p[0]);
        g.fillStyle = mix(tone.a, '#ffffff', picking ? 0.26 : 0.42);
        g.beginPath();
        for (const a of free) band(X(a), z);
        g.fill();
      }
      const l = g.createLinearGradient(0, y0, 0, y0 + len), c = rowInk(tone, tone.a, picking ? 0.56 : 0.66);
      l.addColorStop(0, c);
      l.addColorStop(0.4, c);
      l.addColorStop(1, rowInk(tone, tone.b, picking ? 0.56 : 0.66));
      g.fillStyle = l;
      g.beginPath();
      for (const [a, p] of all) band(X(a), wide(p));
      g.fill();
    }
    /**
     * What follows: the bed's end with the photo is today's crop, as always; after it stands what comes next, its photo, its name and the day.
     * White: open ground from that day on. Where nothing follows the bed stays in one piece and says what it holds.
     */
    function follow(g, q, b, w, h) {
      const { now, then, words } = b.follow, e = margin(g, w), z = letters(w), d = w - 2 * e, upTo = l => (b.level ? [q[0], q[1], l, w] : [q[0], q[1] + h - l, w, l]);
      const tone = !now ? null : now.open ? openTone() : cropTone(now), nowPhotos = now && !now.open ? pictured(now.photos).slice(0, w < 44 ? 2 : 3) : [];
      const cut = then && tone ? Math.round(Math.min(h * 0.62, w * (now.open ? 1.12 : 1.42))) : 0, rest = !then ? tone || restTone() : then.open ? openTone() : shades('next');
      b.missed = null;
      body(g, cut ? [[upTo(cut), tone], [upTo(h), rest]] : [[upTo(h), rest]], false);
      g.save();
      along(g, b, q, w, h);
      if (now && now.open) upright(g, b, w / 2, w / 2, () => plus(g, 0, 0, d));
      if (nowPhotos.length) upright(g, b, w / 2, w / 2, () => picture(g, nowPhotos, 0, 0, d));
      if (then) followed(g, b, then, { w, h, z, e, d, cut });
      else if (now && !now.open && z && words) {
        const y = (nowPhotos.length ? w - e : w * 0.28) + z * 0.42, room = h - w * 0.24 - y, color = now.pick ? C['on-pick'] : C.on, t = words.find(s => width(s, z) <= room);
        const tight = t ? null : words.find(s => z * room / width(s, z) >= 11);
        if (t) wordAlong(g, t, w, y, z, 600, color);
        else if (tight) wordAlong(g, tight, w, y, z * room / width(tight, z), 600, color);
        else b.missed = words;
      }
      if (b.number && w >= 30) {
        const size = w >= 34 ? 15 : 13;
        upright(g, b, w / 2, h - w / 2, () => text(g, b.number, 0, size * 0.36, size, 640, C.number, 'center'));
      }
      g.restore();
    }
    function followed(g, b, then, { w, h, z, e, d, cut }) {
      const photos = then.open ? [] : pictured(then.photos).slice(0, 2);
      let y = cut + (cut ? z * 0.45 : w * 0.42);
      if (photos.length) {
        const y0 = cut ? cut + e * 0.6 : e;
        upright(g, b, w / 2, y0 + d / 2, () => picture(g, photos, 0, 0, d));
        y = y0 + d + z * 0.42;
      }
      if (!z) return;
      const room = h - w * 0.24, says = [`${then.text} ${then.day}`, then.day], t = says.find(s => y + width(s, z) <= room), quiet = then.open ? C.go : C.mut;
      if (t) {
        const lead = t.slice(0, t.length - then.day.length);
        if (lead) wordAlong(g, lead, w, y, z, 600, then.open ? C.go : C.on);
        wordAlong(g, then.day, w, y + width(lead, z), z, lead ? 500 : 600, quiet);
        return;
      }
      const size = (room - y) * z / width(then.day, z);
      // a day is only figures: it may be one step smaller than a word before it has to leave the bed
      if (size >= 11) wordAlong(g, then.day, w, y, size, 600, quiet);
      else b.missed = says;
    }

    // ── what the beds of a garden say: one size of letter for the whole farm, never under 11 ──
    const letters = w => (FLAT ? w * 0.62 : w < 16 ? 0 : w < 44 ? Math.min(14.5, Math.max(11, Math.round(w * 0.54 * 4) / 4)) : 18);
    /**
     * A bed says its variety, right after the photo and along the bed. A bed of several varieties, or one whose name has no room, says its crop.
     * A word with no room in the bed stands on the ground: past the end of a level bed, beside an upright one. Gives back those words. In a field laid
     * in rows (js/mapfold.js) it does not: only the last bed of a ten has ground beside it, and it would say its crop in another place than its neighbors.
     */
    function tags(G) {
      const list = G.beds.filter(b => !b.follow && !b.dim && (b.state === 'crop' || b.word)), z = G.letters, out = [];
      if (!z || !list.length) return out;
      const w = Math.min(...list.map(b => (b.level ? b.q[3] : b.q[2]))), e = w * 0.078, gap = z * 0.38, right = G.sheet[0] + G.sheet[2];
      const besides = b => {
        if (G.rows) return 0;
        const q = b.q, stops = G.beds.filter(c => c !== b && c.q[0] > q[0] + q[2] && c.q[1] < q[1] + q[3] && c.q[1] + c.q[3] > q[1]).map(c => c.q[0]);
        const room = Math.min(right, ...stops) - q[0] - q[2];
        return b.level ? room - z * 0.5 - 4 : room > z * 1.25 ? q[3] : 0;
      };
      for (const b of list) {
        const segs = b.state === 'crop' ? lengths(b) : [], h = b.level ? b.q[2] : b.q[3], n = segs.length, at = new Map();
        const head = i => ((segs[i] ? partPhotos(segs[i], w).length : b.state === 'open' && w >= 11) ? w - e : w * 0.2) + gap, foot = i => (i < n - 1 ? 0.08 : b.number && w >= NUMBERED ? 0.86 : 0.1) * w + (b.clash && i === n - 1 ? w * 0.7 : 0);
        const room = i => h * (segs[i] ? segs[i].f1 - segs[i].f0 : 1) - head(i) - foot(i), fits = (t, i) => t && width(t, z) <= room(i);
        const put = (i, t) => at.set(i, { text: t, w: width(t, z), from: (segs[i] ? h * segs[i].f0 : 0) + head(i) });
        b.tag = { size: z, at };
        if (b.word) {
          const free = Math.max(0, segs.findIndex(s => s.hole)), t = b.word.find(s => fits(s, free));
          if (t) put(free, t);
          else if (besides(b) >= width(b.word[0], z)) out.push([b, b.word[0]]);
          else if (b.word.some(s => width(s, z) <= besides(b))) out.push([b, b.word.find(s => width(s, z) <= besides(b))]);
          continue;
        }
        const names = segs.map(s => (b.called && n === 1 ? b.called : [...new Set(s.p.map(p => p.name))].filter(Boolean).join(', ')));
        if (names.every(fits)) {
          names.forEach((t, i) => put(i, t));
          continue;
        }
        const beside = besides(b), own = n === 1 && names[0] && !names[0].includes(', ') ? names[0] : '', outside = [b.level ? own : '', ...b.crops].find(t => t && width(t, z) <= (b.level ? beside : Math.min(beside, h * 0.94)));
        const inBed = n === 1 && b.crops.find(t => fits(t, 0));
        if (outside && (outside === own || !inBed)) out.push([b, outside]);
        else if (inBed) put(0, inBed);
        else if (n > 1) segs.forEach((s, i) => {
          const t = [names[i], ...new Set(s.p.map(p => p.crop))].find(w => fits(w, i));
          if (t) put(i, t);
        });
        else {
          // The word comes before the number: it takes the number's room before it is cut short. In a field laid in rows it takes it even then: its beds
          // are short, two letters say nothing, and the open beds of each ten still have their numbers to count from.
          const all = [...names, ...b.crops], bare = b.number && w >= NUMBERED ? all.find(t => width(t, z) <= room(0) + 0.76 * w) : null;
          let t = bare || all.reduce((least, c) => (width(c, z) < width(least, z) ? c : least));
          if (bare || G.rows) b.number = '';
          if (!bare) while (t.length > 2 && !fits(`${t.trim()}…`, 0)) t = t.slice(0, -1);
          put(0, bare || `${t.trim()}…`);
        }
      }
      return out;
    }

    // ── a garden ──
    /**
     * What a garden's beds lie on: green glass or soil, each for a light land, a dark one and the plain page. Stops are [place, color, how much of it].
     * ground: lit from the upper left, as the land is; inner: the same light within its edge; rim: the edge; bloom, under: the light and the shadow
     * round it; ink, mut, go: words that stand on it; card: what a bed steps back into; land: the land's own color there; ring: the line round one that
     * comes forward; hills: the light and the dark of those behind towers and crates.
     */
    const GLASS = { ink: '#ffffff', mut: '#e2f3e9', go: '#d2f7de', ring: '#d9ffe6', hills: { dark: '5,46,30', sun: '226,250,226', hill: ['176,226,190', '150,210,170', '120,190,150'] } };
    const SOIL = { ink: '#fffdf6', mut: '#f7ecd9', go: '#fff1cf', ring: '#ffefc4', hills: { dark: '40,24,8', sun: '255,236,206', hill: ['232,196,146', '210,168,116', '184,142,94'] } };
    const EARTH = share => [[0, '144,103,64', share], [0.12, '132,93,57', share], [0.5, '125,87,52', share], [1, '109,74,42', share]], SOIL_RIM = [[0, '255,240,214', 1], [0.5, '250,222,184', 0.75], [1, '232,196,150', 0.55]];
    const GROUNDS = {
      'glass-light': { ...GLASS, card: '#4a8266', land: '#93c1a8', under: ['12,50,32', 0.2], bloom: [['242,255,248', 0.85, 6], ['222,252,234', 0.75, 30]],
        ground: [[0, '30,94,65', 0.76], [0.5, '25,87,59', 0.76], [1, '20,78,52', 0.76]], inner: ['205,250,224', 0.34], rim: [[0, '244,255,249', 1], [0.5, '228,251,238', 0.75], [1, '210,243,224', 0.55]] },
      'glass-dark': { ...GLASS, card: '#2c6549', land: '#24573f', under: ['2,20,12', 0.34], bloom: [['186,246,211', 0.55, 7], ['130,224,170', 0.5, 30]],
        ground: [[0, '62,120,90', 0.66], [0.5, '46,104,75', 0.62], [1, '36,90,63', 0.56]], inner: ['190,245,214', 0.3], rim: [[0, '224,255,237', 0.85], [0.5, '190,240,210', 0.5], [1, '170,225,195', 0.28]] },
      'glass-plain': { ...GLASS, card: '#5d9377', land: '#e4ebe7', under: ['27,58,42', 0.16], bloom: [['255,255,255', 0.95, 6], ['150,214,176', 0.5, 28]],
        ground: [[0, '42,110,78', 0.86], [0.5, '34,98,68', 0.86], [1, '28,88,60', 0.86]], inner: ['210,250,226', 0.34], rim: [[0, '236,252,243', 0.95], [0.5, '196,234,212', 0.75], [1, '160,212,182', 0.6]] },
      'soil-light': { ...SOIL, card: '#8d6b47', land: '#93c1a8', under: ['40,30,14', 0.24], bloom: [['255,238,206', 0.85, 6], ['255,236,212', 0.7, 30]], ground: EARTH(0.86), inner: ['255,222,176', 0.3], rim: SOIL_RIM },
      'soil-dark': { ...SOIL, card: '#7d5d3b', land: '#24573f', under: ['10,14,6', 0.36], bloom: [['255,220,168', 0.6, 7], ['246,195,137', 0.48, 30]], ground: EARTH(0.8), inner: ['255,222,176', 0.3], rim: SOIL_RIM },
      'soil-plain': { ...SOIL, card: '#8d6b47', land: '#e4ebe7', under: ['50,42,26', 0.18], bloom: [['255,246,230', 0.95, 6], ['222,188,142', 0.5, 28]], ground: EARTH(0.95), inner: ['255,222,176', 0.3], rim: SOIL_RIM }
    };
    /** Which of them the next garden lies on. */
    const dress = name => {
      dressed = GROUNDS[name] || GROUNDS['glass-plain'];
      K = FLAT ? C : dressed;
    };
    /** A garden's ground. On paper it is a white card, and a house has a cooler floor. */
    function sheet(g, G) {
      const q = G.sheet, r = G.corner, k = G.k, path = outline(g, q, r), D = pixels(g), rgba = (c, share) => `rgba(${c},${share})`;
      if (FLAT) {
        g.fillStyle = G.house ? C.house : C.card;
        box(g, q, r);
        g.fill();
        g.strokeStyle = clear(C.ink, 0.07);
        g.lineWidth = 1.5 / D;
        box(g, [q[0] + 0.5, q[1] + 0.5, q[2] - 1, q[3] - 1], r - 0.5);
        g.stroke();
        return;
      }
      const s = dressed, lift = G.lift ? 1.6 : 1, soft = 0.45 + 0.55 * k;   // an opened garden stands higher over the page
      const slope = stops => {
        const l = g.createLinearGradient(q[0], q[1], q[0] + Math.min(q[2], q[3] * 0.7), q[1] + q[3]);
        for (const [at, c, share] of stops) l.addColorStop(at, rgba(c, share));
        return l;
      };
      g.save();
      // the light falls outside alone: what lies under the garden stays as it is, and so does a garden that stands against it
      for (const [x, y, w, h] of [q, ...(G.near || [])]) {
        g.beginPath();
        g.rect(q[0] - 200, q[1] - 200, q[2] + 400, q[3] + 400);
        g.roundRect(x, y, w, h, r);
        g.clip('evenodd');
      }
      shadow(g, path, rgba(...s.under), (9 + 9 * k) * lift, (4 + 6 * k) * lift);
      for (const [c, share, blur] of s.bloom) shadow(g, path, rgba(c, share), blur * soft * lift, 0);
      g.restore();
      box(g, q, r);
      if (G.lift) {   // an opened garden covers its own pieces while they come and go: under its ground is the land's color, not the land
        g.fillStyle = s.land;
        g.fill();
      }
      g.fillStyle = slope(s.ground);
      g.fill();
      shadowInside(g, path, rgba(...s.inner), 9 * soft, 0);
      g.strokeStyle = slope(s.rim);
      g.lineWidth = 1.25;
      box(g, [q[0] + 0.625, q[1] + 0.625, q[2] - 1.25, q[3] - 1.25], r - 0.625);
      g.stroke();
    }
    /** The same ground for the page's own elements: { card, ink, mut, go, ground, glow } as CSS says them. */
    function groundCss(name) {
      const s = GROUNDS[name], stops = list => list.map(([at, c, share]) => `rgba(${c},${share}) ${at * 100}%`).join();
      return { card: s.card, ink: s.ink, mut: s.mut, go: s.go, ground: `linear-gradient(150deg,${stops(s.ground)}) ${s.land}`, glow: `inset 0 0 0 1px rgba(${s.rim[1][1]},.75),0 0 8px rgba(${s.bloom[1][0]},${s.bloom[1][1]})` };
    }
    /** A garden's spec set out on the canvas: every place in pixels, and how large what goes by the scale is. */
    function set(spec, { S, ox = 0, oy = 0, near }) {
      const P = q => [(q[0] - ox) * S, (q[1] - oy) * S, q[2] * S, q[3] * S];
      const beds = spec.beds.map(b => ({ ...b, q: P(b.q), dim: !!spec.front && !b.lit && !b.show }));
      const G = { ...spec, S, sheet: P(spec.sheet), near: (near || []).map(P), corner: Math.min(16, 5.4 * S), k: Math.min(1.25, Math.max(0.42, S * 0.36)), letters: letters(spec.thick * S), beds };
      if (FLAT && spec.kind === 'beds') G.letters = largest(G);
      return G;
    }
    /** On paper a garden takes the largest letters at which most of its beds say their word. */
    function largest(G) {
      let best = [-1, G.letters];
      for (let z = G.letters; z >= G.letters * 0.6; z -= 0.25) {
        const beds = G.beds.map(b => ({ ...b })), out = tags({ ...G, letters: z, beds });
        const n = beds.reduce((sum, b) => sum + (b.tag ? [...b.tag.at.values()].filter(t => !t.text.endsWith('…')).length : 0), out.length);
        if (n > best[0]) best = [n, z];
      }
      return best[1];
    }
    function beds(g, G) {
      const out = tags(G), z = G.letters, right = G.sheet[0] + G.sheet[2], words = [];
      for (const b of G.beds) {
        if (!b.missed || !b.level) continue;
        const x = b.q[0] + b.q[2] + z * 0.5, t = b.missed.find(s => width(s, z) <= right - x - 4);
        if (t) words.push({ t, x, y: b.q[1] + b.q[3] / 2, size: z, turn: 0 });
      }
      for (const [b, t] of out) {
        const q = b.q;
        if (b.level) {
          words.push({ t, x: q[0] + q[2] + z * 0.5, y: q[1] + q[3] / 2, size: z, turn: 0 });
          continue;
        }
        const gap = Math.min(right, ...G.beds.filter(c => c.q[0] > q[0] + q[2]).map(c => c.q[0])) - q[0] - q[2];
        words.push({ t, x: q[0] + q[2] + Math.min(gap / 2, z * 0.72), y: q[1] + q[3] - q[2] * 0.18, size: Math.min(z, gap * 0.78), turn: -Math.PI / 2 });
      }
      const at = (w, draw) => {
        g.save();
        g.translate(w.x, w.y);
        g.rotate(w.turn);
        draw();
        g.restore();
      };
      // under a lit roof the floor is too pale for a white word: it lies in shade there, and the beds lie over the shade
      if (G.house && !FLAT) for (const w of words) at(w, () => {
        g.shadowColor = g.fillStyle = 'rgba(24,78,58,.86)';
        g.shadowBlur = w.size * 0.5 * pixels(g);
        box(g, [-w.size * 0.3, -w.size * 0.62, width(w.t, w.size) + w.size * 0.6, w.size * 1.24], w.size * 0.5);
        g.fill();
      });
      for (const b of G.beds) bed(g, b.q, b);
      for (const w of words) at(w, () => text(g, w.t, 0, w.size * 0.355, w.size, 600, K.ink));
    }
    // ── towers ──
    const stand = stands.make(pic, canvas);
    /** The two pictures a tower is drawn from, or null: a tower is a round bed until they are there. */
    const towerPictures = () => {
      const [tower, plants] = ['tower', 'tower-plants'].map(name => photo(`pictures/${name}`));
      return tower && plants ? { tower, 'tower-plants': plants } : null;
    };
    /** Do these towers stand as themselves? Where a figure is asked, or some come forward, every one of them has its own answer and is a round bed. */
    const standing = G => !G.front && !!towerPictures() && !G.beds.some(t => t.more != null);
    /** From the whole farm one tower stands for each row: [{ beds, x, foot, high }]. */
    function towerRows(G) {
      const [x, y, w, h] = G.sheet, S = G.S, z = letters(13 * S), rows = [...new Set(G.beds.map(b => b.line))].map(n => G.beds.filter(b => b.line === n));
      const room = (w - 6 * S) / rows.length, high = Math.min(h - 12 * S - z * 1.7, room / 0.262), foot = y + (h + high - z * 1.5) / 2;
      return rows.map((beds, i) => ({ beds, x: x + 3 * S + room * (i + 0.5), foot, high, room }));
    }
    /** Towers as themselves, or as round beds. From the whole farm neighbors that say the same say it once, on the ground beside them. */
    function towers(g, G) {
      if (standing(G)) {
        const z = letters(13 * G.S), rows = towerRows(G), pictures = towerPictures();
        g.save();
        box(g, G.sheet, G.corner);
        g.clip();
        if (!FLAT) stand.hills(g, G.sheet, G.corner, [rows[0].foot], rows[0].high * 0.5, K.hills);
        // for each row the one whose day comes first; under all of them the same is said: their days where each has room for its own, else how many there are
        const first = rows.map(r => r.beds.reduce((a, b) => (b.due < a.due ? b : a))), fits = words => Math.min(z, ...words.map((w, i) => z * rows[i].room / (width(w, z) || 1)));
        const days = z && G.dated ? [first.map(t => t.say[0]), first.map(t => t.say[t.say.length - 1])].find((words, i) => words.some(Boolean) && fits(words) >= z * (i ? 0.75 : 1)) : null;
        rows.forEach(({ beds, x, foot, high }, i) => {
          stand.tower(g, x, foot, high, first[i].tower, pictures);
          if (z) text(g, days ? days[i] : String(beds.length), x, foot + z * 1.25, days ? fits(days) : z, 600, K.ink, 'center');
        });
        g.restore();
        return;
      }
      const D = pixels(g), z = letters(13 * G.S);
      for (const t of G.beds) {
        const d = Math.round(t.q[2] * D) / D, x = Math.round((t.q[0] + t.q[2] / 2 - d / 2) * D) / D, y = Math.round((t.q[1] + t.q[3] / 2 - d / 2) * D) / D, e = margin(g, d);
        const p = t.parts[0], tone = t.more != null ? more(t.more) : p ? cropTone(p) : openTone(), photos = p ? pictured(p.photos).slice(0, 1) : [];
        if (t.dim) {
          g.fillStyle = mix(tone.a, K.card, 0.74);
          box(g, [x, y, d, d], d / 2);
          g.fill();
          continue;
        }
        body(g, [[[x, y, d, d], tone]], false, 0.5);
        if (t.lit || t.on) ring(g, [x, y, d, d], d, t, 0.5);
        if (d > 24 && photos.length) picture(g, photos, x + d / 2, y + d / 2, d - 2 * e, 0.5);
        else if (d > 24 && !p) plus(g, x + d / 2, y + d / 2, d - 2 * e, t.tier === 1);
      }
      if (!z || G.front) return;
      const lines = Math.max(...G.beds.map(b => b.line)) + 1;
      for (let j = 0; j < lines; j++) {
        const L = G.beds.filter(b => b.line === j), right = j === lines - 1;
        for (let i = 0, k; i < L.length; i = k + 1) {
          k = i;
          while (k + 1 < L.length && L[k + 1].say[0] === L[i].say[0]) k++;
          const a = L[i].q[1], h = L[k].q[1] + L[k].q[3] - a, t = L[i].say.find(s => s && width(s, z) <= (k < L.length - 1 ? h - z * 0.3 : h + 2));
          if (!t) continue;
          g.save();
          g.translate(L[i].q[0] + L[i].q[2] / 2 + (right ? 1 : -1) * (L[i].q[2] / 2 + z * 0.72), a + h - 1);
          g.rotate(-Math.PI / 2);
          text(g, t, 0, z * 0.355, z, 600, K.ink);
          g.restore();
        }
      }
    }

    // ── crates: a crop's crates are its photo, its name and a small square for each: being picked, growing, still to be planted ──
    /** What a crop's crates are doing on the day, those that are done left out: [{ what, n, tone }]. Asked for a figure, all of them have its color. */
    function crateParts(c) {
      const later = { ...openTone(), edge: FLAT ? C.go : 'rgba(255,255,255,.55)' };
      if (c.fill != null) {
        const n = Math.round(c.n * Math.min(1, c.fill));
        return [{ what: 'in', n, tone: shades('pick') }, { what: 'in', n: c.n - n, tone: shades('rest') }].filter(p => p.n);
      }
      if (c.more != null) return [{ what: 'in', n: c.n, tone: more(c.more) }];
      return [{ what: 'pick', n: c.picking, tone: shades('pick') }, { what: 'in', n: c.standing - c.picking, tone: growing(0.55) }, { what: 'later', n: c.later, tone: later }].filter(p => p.n);
    }
    /** Where each crop lies: in as many columns as let its photo be largest. */
    function crateLay(g, G) {
      const S = G.S, pad = 7 * S, [a, b, w, h] = [G.sheet[0] + pad, G.sheet[1] + pad, G.sheet[2] - 2 * pad, G.sheet[3] - 2 * pad], n = G.crops.length, gy = Math.max(3, h * 0.045);
      const [rows, W, H] = [1, 2, 3].map(cols => {
        const rows = Math.ceil(n / cols), W = (w - pad * (cols - 1)) / cols;
        return [rows, W, Math.min(G.thick * S * 2, (h - gy * (rows - 1)) / rows, W / 3.2)];
      }).reduce((best, x) => (x[2] > best[2] + 0.5 ? x : best));
      const top = b + (h - rows * H - (rows - 1) * gy) / 2;
      return G.crops.map((c, i) => ({ c, q: snap(g, [a + (W + pad) * Math.floor(i / rows), top + (i % rows) * (H + gy), W, H]) }));
    }
    function crates(g, G) {
      for (const { c, q: [x, y, W, H] } of crateLay(g, G)) {
        const z = G.front ? 0 : Math.min(G.letters, H * 0.56), photos = pictured([c.photo]), X = x + (photos.length ? H * 1.24 : 0), w = W - (X - x);
        const parts = crateParts(c).filter(p => p.what !== 'later'), n = parts.reduce((sum, p) => sum + p.n, 0), t = z ? c.say.find(s => width(s, z) <= w) || shortened(c.say[0], z, w) : '';
        const tall = t ? H * 0.32 : H * 0.6, step = Math.min(tall * 1.22, (w + 1) / Math.max(1, n)), gap = Math.max(0.9, step * 0.2);
        g.save();
        if (G.front) g.globalAlpha = 0.34;
        if (photos.length) picture(g, photos, x + H / 2, y + H / 2, H);
        if (t) text(g, t, X, y + z * 0.76, z, 600, K.ink);
        // so many that a square each would be a hair: then one piece for all that do the same
        const whole = step < 2.4 && n > 0, u = whole ? w / n : step;
        let i = 0;
        for (const p of parts) for (let k = 0; k < p.n; k += whole ? p.n : 1) {
          const many = whole ? p.n : 1;
          stand.crate(g, [X + i * u, y + H - tall - 0.5, Math.max(0.5, many * u - gap), tall], p.what, p.tone);
          i += many;
        }
        g.restore();
      }
    }
    /** A name cut to its room; nothing where two letters would be left of it. */
    function shortened(t, z, room) {
      let out = t;
      while (out.length > 2 && width(`${out.trim()}…`, z) > room) out = out.slice(0, -1);
      return out.length > 2 ? `${out.trim()}…` : '';
    }

    const KINDS = { beds, towers, crates };
    function garden(g, spec, o) {
      const G = set(spec, o);
      if (spec.house && !FLAT) roofed(g, G, spec.house);
      else sheet(g, G);
      KINDS[spec.kind](g, G);
    }
    const BAY = 120; // the width under one ridge, in the Map's units: the same count however near the grower looks
    /** A house from above and a little in front: its roof, open to the beds, and its lit front wall at the foot. Pitched for a glasshouse, round for a tunnel, hung cloth for a shade house. */
    function shell(G, how) {
      const lift = !!G.lift,
        k = lift ? 1.6 : 0.55 + 0.45 * G.k,
        [x, y, w, h] = G.sheet,
        e = 3 * k,
        L = x - e,
        R = x + w + e,
        W = R - L,
        shade = how === 'shade',
        tun = how === 'tunnel',
        bays = how !== 'glass' || lift ? 1 : Math.max(1, Math.round(w / G.S / BAY)),
        B = W / bays;
      // the roof stays clear of the beds: its edges run past their corners, and its peak at the front stops short of their ends
      const ends = G.beds.length ? [Math.min(...G.beds.map(b => b.q[1])), Math.max(...G.beds.map(b => b.q[1] + b.q[3]))] : [Infinity, -Infinity],
        clear = 3 * k,
        pitch = lift ? 14 : shade ? Math.min(6 * k, B * 0.07) : Math.min(14 * k, Math.max(5 * k, B * 0.15)),
        top = shade ? y - 1 * k : Math.min(y + (lift ? 12 : 8 * k), ends[0] - clear),
        reach = (shade ? 18 : 24) * k,
        // where another garden lies close below, the front wall is lower, so that the name there stands clear of it
        low = G.below ? Math.min(reach, Math.max(5 * k, G.below[0] * G.S - (G.below[1] ? 32 : 25))) : reach,
        foot = lift ? y + h : y + h + low,
        eave = foot - (lift ? 10 : ((shade ? 17 : 18) * k * low) / reach),
        rise = shade ? pitch : Math.min(pitch, Math.max(3 * k, eave - ends[1] - clear)),
        c = lift ? 26 : Math.min(7 * k, B * 0.09);
      /** One line over the roof at the height yy, from side to side; its peaks are rounded. */
      const over = (g, yy, back) => {
        const at = [...Array(bays).keys()];
        if (back) at.reverse();
        for (const n of at) {
          const a = back ? L + B * (n + 1) : L + B * n,
            b = back ? a - B : a + B,
            s = Math.sign(b - a),
            m = (a + b) / 2;
          if (shade) g.bezierCurveTo(a + (b - a) * 0.25, yy + rise, b - (b - a) * 0.25, yy + rise, b, yy);
          else if (tun) g.bezierCurveTo(a + (b - a) * 0.13, yy - rise * 1.33, b - (b - a) * 0.13, yy - rise * 1.33, b, yy);
          else {
            g.lineTo(m - s * c, yy - rise * (1 - (2 * c) / B));
            g.quadraticCurveTo(m, yy - rise, m + s * c, yy - rise * (1 - (2 * c) / B));
            g.lineTo(b, yy);
          }
        }
      };
      return { lift, k, L, R, W, B, bays, rise, top, eave, foot, over, shade, tun, peak: rise * (shade ? 0 : tun ? 1 : 1 - c / B) };
    }
    function roofed(g, G, how) {
      const { lift, k, L, R, W, B, bays, rise, top, eave, foot, over, shade, tun, peak } = shell(G, how),
        D = pixels(g),
        r = 2.5 * k,
        all = new Path2D(),
        roof = new Path2D(),
        wall = new Path2D(),
        brow = new Path2D(),
        len = eave - top;
      const lin = (x0, y0, x1, y1, ...s) => {
        const l = g.createLinearGradient(x0, y0, x1, y1);
        for (const [a, c] of s) l.addColorStop(a, c);
        return l;
      };
      const feet = p => {
        p.lineTo(R, foot - r);
        p.quadraticCurveTo(R, foot, R - r, foot);
        p.lineTo(L + r, foot);
        p.quadraticCurveTo(L, foot, L, foot - r);
        p.closePath();
      };
      all.moveTo(L, top);
      over(all, top);
      feet(all);
      roof.moveTo(L, top);
      over(roof, top);
      roof.lineTo(R, eave);
      over(roof, eave, true);
      roof.closePath();
      wall.moveTo(L, eave);
      over(wall, eave);
      feet(wall);
      brow.moveTo(L, eave);
      over(brow, eave);
      if (!shade && !lift) {
        // the light from inside lies on the ground before it
        const m = (L + R) / 2,
          w = Math.min(W * 0.62, W / 2 + 28),
          l = g.createRadialGradient(0, 0, 0, 0, 0, 1);
        l.addColorStop(0, 'rgba(255,240,184,.62)');
        l.addColorStop(0.55, 'rgba(255,244,204,.2)');
        l.addColorStop(1, 'rgba(255,246,214,0)');
        g.save();
        g.translate(m, foot);
        g.scale(w, 17 * k);
        g.fillStyle = l;
        g.fillRect(-1, -1, 2, 2);
        g.restore();
      }
      // where it stands: a long soft shadow away from the light, a close one, and light coming off the glass
      const cast = (c, blur, dx, dy) => {
        g.save();
        g.shadowColor = c;
        g.shadowBlur = blur * D;
        g.shadowOffsetX = dx * D;
        g.shadowOffsetY = dy * D;
        g.fillStyle = '#2f6b52';
        g.fill(all);
        g.restore();
      };
      if (!shade) cast('rgba(222,255,238,.42)', 16 * k, -3 * k, 0);
      cast('rgba(3,30,19,.36)', 13 * k, 3 * k, 7 * k);
      cast('rgba(3,30,19,.32)', 5 * k, 2 * k, 3 * k);
      // the floor in the gardens' own green, seen through the roof
      const f = g.createLinearGradient(L, 0, R, 0);
      if (shade)
        for (const [a, c] of [
          [0, '#2e6a54'],
          [0.45, '#447f67'],
          [1, '#235744']
        ])
          f.addColorStop(a, c);
      else if (tun)
        for (const [a, c] of [
          [0, '#27614c'],
          [0.1, '#37775e'],
          [0.3, '#67a78b'],
          [0.4, '#72b096'],
          [0.55, '#4f8f75'],
          [0.82, '#2b654f'],
          [1, '#174736']
        ])
          f.addColorStop(a, c);
      else
        for (let n = 0; n < bays; n++)
          for (const [a, c] of lift
            ? [
                [0, '#2f7058'],
                [0.499, '#437f66'],
                [0.501, '#2a634d'],
                [1, '#1d4f3d']
              ]
            : [
                [0, '#387a61'],
                [0.3, '#5b9a7f'],
                [0.499, '#7bb59c'],
                [0.501, '#2f6d55'],
                [0.75, '#26604a'],
                [1, '#1b4d3b']
              ])
            f.addColorStop(Math.min(1, (n + a) / bays), c);
      g.fillStyle = f;
      g.fill(roof);
      g.save();
      g.clip(roof);
      g.fillStyle = lin(0, top - rise, 0, eave, [0, 'rgba(230,255,243,.42)'], [0.22, 'rgba(230,255,243,.08)'], [0.7, 'rgba(4,34,24,0)'], [1, 'rgba(4,34,24,.26)']);
      g.fillRect(L, top - rise * 1.4, W, len + rise * 1.4);
      if (!shade) {
        // the sky in the glass
        g.globalAlpha = lift ? 0.36 : 1;
        g.fillStyle = lin(
          L,
          top,
          L + W,
          top + W * 0.8,
          [0, 'rgba(255,255,255,0)'],
          [0.14, 'rgba(255,255,255,0)'],
          [0.22, 'rgba(255,255,255,.2)'],
          [0.3, 'rgba(255,255,255,.13)'],
          [0.42, 'rgba(255,255,255,0)'],
          [0.6, 'rgba(255,255,255,0)'],
          [0.68, 'rgba(255,255,255,.09)'],
          [0.78, 'rgba(255,255,255,0)'],
          [1, 'rgba(255,255,255,0)']
        );
        g.fillRect(L, top - rise, W, len + rise);
        g.globalAlpha = 1;
      }
      // its bows or bars: bright at the sides where the glass bends to the light, nearly gone over the middle
      const bar = (c, hi, lo) => lin(L, 0, R, 0, [0, `rgba(${c},${hi})`], [lift ? 0.028 : 0.16, `rgba(${c},${lo})`], [lift ? 0.972 : 0.84, `rgba(${c},${lo})`], [1, `rgba(${c},${hi})`]);
      const n = Math.max(3, Math.round(len / (lift ? 58 : 33 * k)));
      if (!shade)
        for (let i = 1; i < n; i++) {
          const y = top + (len * i) / n;
          g.beginPath();
          g.moveTo(L, y + 1.3 * k);
          over(g, y + 1.3 * k);
          g.strokeStyle = bar('3,36,24', 0.2, lift ? 0 : 0.08);
          g.lineWidth = 1.4 * k;
          g.stroke();
          g.beginPath();
          g.moveTo(L, y);
          over(g, y);
          g.strokeStyle = bar('240,255,248', 0.72, lift ? 0 : 0.2);
          g.lineWidth = 0.9 * k;
          g.stroke();
        }
      else {
        g.lineWidth = 0.6;
        g.strokeStyle = 'rgba(228,250,238,.12)';
        g.beginPath();
        for (let x = L; x < R; x += 3) {
          g.moveTo(x, top);
          g.lineTo(x, foot);
        }
        for (let y = top; y < foot; y += 3) {
          g.moveTo(L, y);
          g.lineTo(R, y);
        }
        g.stroke();
        for (let i = 1; i < 4; i++) {
          const y = top + (len * i) / 4;
          g.fillStyle = lin(0, y - 7 * k, 0, y + 7 * k, [0, 'rgba(255,255,255,0)'], [0.45, 'rgba(255,255,255,.13)'], [0.55, 'rgba(4,34,24,.16)'], [1, 'rgba(4,34,24,0)']);
          g.fillRect(L, y - 7 * k, W, 14 * k);
        }
      }
      if (how === 'glass')
        for (let b = 0; b < bays; b++) {
          // the ridge
          const x = L + B * (b + 0.5);
          g.fillStyle = lin(x, 0, x + 7 * k, 0, [0, 'rgba(3,36,24,.36)'], [1, 'rgba(3,36,24,0)']);
          g.fillRect(x, top - rise, 7 * k, len + rise);
          g.strokeStyle = 'rgba(247,255,251,.88)';
          g.lineWidth = 1.9 * k;
          g.beginPath();
          g.moveTo(x, top - rise);
          g.lineTo(x, eave - peak);
          g.stroke();
        }
      g.restore();
      // the front wall, lit from inside
      g.fillStyle = shade ? lin(0, eave, 0, foot, [0, '#0d3728'], [1, '#2f6b54']) : lin(0, eave - peak, 0, foot, [0, '#fffbe6'], [0.5, '#eaf5e4'], [1, '#b4d9c2']);
      g.fill(wall);
      g.save();
      g.clip(wall);
      if (shade) {
        g.strokeStyle = '#f2faf6';
        g.lineWidth = 1.7 * k;
        g.beginPath();
        for (let i = 1; i < (lift ? 8 : 4); i++) {
          const x = L + (W * i) / (lift ? 8 : 4);
          g.moveTo(x, eave);
          g.lineTo(x, foot);
        }
        g.stroke();
      } else
        for (let b = 0; b < bays; b++) {
          // a narrow house keeps what fits: one pane each side of the door, and with a single bed the door alone
          const x0 = L + B * b,
            m = x0 + B / 2,
            one = !lift && B < 54 * k,
            two = !lift && B < 80 * k,
            dw = lift ? 34 : one ? B * 0.4 : Math.min(B * 0.2, 16 * k),
            dh = lift ? foot - eave + 6 : 18.5 * k,
            panes = lift ? 12 : one ? 1 : two ? 2 : B > 110 * k ? 4 : 3,
            gap = (B - dw) / 2 / panes,
            sill = 3.2 * k;
          if (!lift)
            for (const [high, wave, long, c1, c2, turn] of [
              [13.5, 2, 21, '#d9ecc9', '#a9d2a7', 0.6],
              [9, 1.7, 15, '#93c897', '#4f986b', 2.6]
            ]) {
              // the crop inside: two soft banks of green
              g.fillStyle = lin(0, foot - (high + 3) * k, 0, foot, [0, c1], [1, c2]);
              g.beginPath();
              g.moveTo(x0, foot);
              for (let X = x0; X <= x0 + B + 1; X += 1.5) g.lineTo(X, foot - (high + wave * Math.sin(((X - m) / (long * k)) * 6.283 + turn) + 2.4 * Math.max(0, 1 - Math.abs(X - m) / (B * 0.5))) * k);
              g.lineTo(x0 + B, foot);
              g.fill();
            }
          g.strokeStyle = lift ? 'rgba(34,98,72,.3)' : 'rgba(255,255,255,.9)';
          g.lineWidth = (lift ? 0.8 : 1) * k;
          g.beginPath();
          for (let i = 2; i <= panes; i++)
            for (const s of [-1, 1]) {
              const x = m + s * (dw / 2 + gap * (i - 1));
              g.moveTo(x, eave - rise);
              g.lineTo(x, foot);
            }
          if (!one) {
            g.moveTo(x0, eave + 1.2 * k);
            g.lineTo(m - dw / 2, eave + 1.2 * k);
            g.moveTo(m + dw / 2, eave + 1.2 * k);
            g.lineTo(x0 + B, eave + 1.2 * k);
          }
          g.stroke();
          if (!lift) {
            g.fillStyle = lin(0, foot - sill, 0, foot, [0, '#fbfefb'], [1, '#bcd8c8']);
            g.fillRect(x0, foot - sill, B, sill);
            g.fillStyle = 'rgba(20,74,50,.22)';
            g.fillRect(x0, foot - sill - 0.7 * k, B, 0.7 * k);
          }
          const top0 = tun ? dw * 0.45 : 1.8 * k,
            door = new Path2D();
          door.roundRect(m - dw / 2, foot - dh, dw, dh + 4, [top0, top0, 0, 0]);
          g.fillStyle = lin(m - dw / 2, foot - dh, m + dw / 2, foot, [0, '#4d9a78'], [0.45, '#2a7354'], [1, '#164d36']);
          g.fill(door);
          g.strokeStyle = '#fffef6';
          g.lineWidth = 1.2 * k;
          g.stroke(door);
          g.lineWidth = 0.8 * k;
          g.beginPath();
          g.moveTo(m, foot - dh);
          g.lineTo(m, foot);
          g.stroke();
        }
      g.shadowColor = 'rgba(3,40,26,.55)';
      g.shadowBlur = 5 * k * D;
      g.shadowOffsetY = 2.5 * k * D;
      g.strokeStyle = '#fff';
      g.lineWidth = 2 * k;
      g.stroke(brow); // the roof throws a little shade on it
      g.restore();
      // the frame
      g.lineJoin = 'round';
      g.strokeStyle = lin(L, top, R, foot, [0, '#ffffff'], [0.55, '#f1fbf6'], [1, '#c5e2d4']);
      g.lineWidth = 1.7 * k;
      g.stroke(all);
      g.strokeStyle = '#fff';
      g.lineWidth = 2.3 * k;
      g.stroke(brow);
      return { all, roof };
    }
    function one(g, G, id, q) {
      const b = G.beds.find(x => x.id === id);
      if (b) bed(g, q, b);
    }
    /** A garden set out and its words chosen, for drawing its beds one at a time with one(). */
    function ready(spec, o) {
      const G = set(spec, o);
      tags(G);
      return G;
    }
    const wear = colors => {
      Object.assign(C, colors);
      prints.clear();
    };
    /** Where a garden opens from, in the Map's units: a crop's crates are one bed, and every tower comes out of the one that stands for its row, or out of its own round. */
    const crateBoxes = (spec, o) => crateLay({ getTransform: () => ({ a: o.dpr, b: 0 }) }, set(spec, o)).map(({ c, q }) => [c.id, q]);
    function towerBoxes(spec, o) {
      const G = set(spec, o), at = (x, foot, high) => [x - stand.wide(high) / 2, foot - high, stand.wide(high), high];
      return standing(G) ? towerRows(G).flatMap(r => r.beds.map(b => [b.id, at(r.x, r.foot, r.high)])) : G.beds.map(({ id, q }) => [id, at(q[0] + q[2] / 2, q[1] + q[3], q[3])]);
    }
    const kit = { roofed, mix, clear, shades, growing, more, box, text, canvas, pixels, snap, margin, body, bed, ring, sheet, picture, pictured, plus, cropTone, openTone, restTone, crateParts, stand, towerPictures, CORNER, on: () => K };
    return { COLORS, kit, crateBoxes, towerBoxes, flat: on => {
      FLAT = on;
      K = on || !dressed ? C : dressed;
      prints.clear();
    }, wear, photos: find => {
      photo = find;
      prints.clear();
    }, garden, ready, one, snap, tape, dress, groundCss, letters, width, forget: () => widths.clear(), fill, tones: { crop: cropTone, more, open: openTone, rest: restTone }, C };
  }
  root.LRFMapDraw = Object.assign(make(root.LRFTowerPic.make(), root.LRFMapCrates), { make });
})(typeof window !== 'undefined' ? window : globalThis);

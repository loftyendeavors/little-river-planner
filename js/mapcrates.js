/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* What stands in the towers' and the crates' gardens on the Map: the real tower, as grown as its plants are, a small square for each crate, and
 * the soft hills behind them.
 *
 *   const stand = LRFMapCrates.make(pic, canvas)     pic: what LRFTowerPic.make() gives; canvas(w, h): an empty one, also in the painter's thread
 *   stand.tower(g, x, foot, high, t, pictures)       a tower standing at x, its foot at `foot`; `high` is one of 11 sections, and one of fewer stands lower. t: { sections, per, total, parts: [{ leaf, grown, at }], turn }; at: its ports, null for all
 *   stand.wide(high)                                 how much of the ground one takes beside another
 *   stand.crate(g, q, what, tone, photo)             one crate. what: 'pick', 'in' or 'later'; photo(g, x, y, size) draws its crop's photo
 *   stand.hills(g, q, corner, feet, tall, light)     on the ground q, for towers that stand at these feet; tall: how high the hills may rise; light: { dark, sun, hill: [top, middle, foot] }, the ground's own colors
 *
 * `make` holds everything it needs, so that the painter's thread can start from its text (js/mappaint.js).
 */
(function (root) {
  'use strict';
  function make(pic, canvas) {
    'use strict';
    const pixels = g => g.getTransform().a;
    const kept = new Map();
    const wide = high => high * 0.295;   // its plants reach a little over that, as neighbors in a greenhouse do
    function drawn(t, high, dense, pictures) {
      const key = JSON.stringify([t.total, t.parts, t.turn, high, dense]);
      let c = kept.get(key);
      if (c && c.from === pictures.tower) return c.canvas;
      const plants = new Map(), all = Array.from({ length: t.total }, (_, n) => n);
      // no two plants are one size
      for (const p of t.parts) for (const n of p.at || all) plants.set(n, { leaf: p.leaf, grown: p.grown * (0.94 + ((n * 7 + t.turn * 5) % 11) * 0.026) });
      c = canvas(Math.ceil(pic.WIDE * high / pic.tall(t.sections) * dense), Math.ceil(high * dense));
      pic.paint(c.getContext('2d', { willReadFrequently: true }), { sections: t.sections, per: t.per, high, plants }, pictures, dense);
      if (kept.size > 60) kept.clear();
      kept.set(key, { canvas: c, from: pictures.tower });
      return c;
    }
    function tower(g, x, foot, high, t, pictures) {
      const D = pixels(g), tall = Math.round(high * Math.min(1, pic.tall(t.sections) / pic.tall(11)) * D) / D, c = drawn(t, tall, D, pictures), w = c.width / D;
      g.save();
      // it stands on the ground: a flat soft shadow round its foot
      g.translate(x, foot - tall * 0.012);
      g.scale(1, 0.16);
      const l = g.createRadialGradient(0, 0, 0, 0, 0, w * 0.62);
      l.addColorStop(0, 'rgba(2,26,16,.55)');
      l.addColorStop(1, 'rgba(2,26,16,0)');
      g.fillStyle = l;
      g.fillRect(-w, -w, 2 * w, 2 * w);
      g.restore();
      g.drawImage(c, Math.round((x - w / 2) * D) / D, Math.round((foot - tall) * D) / D, w, c.height / D);
    }

    function crate(g, [x, y, w, h], what, tone, photo) {
      if (!(w > 0 && h > 0)) return;   // on a page only a few pixels high there is no room for one
      const r = Math.min(w, h) * 0.24, D = pixels(g), big = Math.min(w, h) > 16;
      g.save();
      g.beginPath();
      if (what === 'later') {
        const line = big ? 1.4 : 0.8, i = line / 2;
        g.roundRect(x + i, y + i, w - line, h - line, r);
        g.strokeStyle = tone.edge;
        g.lineWidth = line;
        g.stroke();
      } else {
        const l = g.createLinearGradient(0, y, 0, y + h);
        l.addColorStop(0, tone.a);
        l.addColorStop(1, tone.b);
        g.roundRect(x, y, w, h, r);
        g.fillStyle = l;
        if (big) {
          g.shadowColor = 'rgba(2,30,18,.28)';
          g.shadowBlur = 7 * D;
          g.shadowOffsetY = 2 * D;
        }
        g.fill();
        g.shadowColor = 'transparent';
        if (big && what === 'pick' && photo) photo(g, x + w / 2, y + h / 2, w);
      }
      g.restore();
    }

    function hills(g, [x, y, w, h], corner, feet, tall, { dark, sun: bright, hill }) {
      g.save();
      g.beginPath();
      g.roundRect(x, y, w, h, corner);
      g.clip();
      g.fillStyle = `rgba(${dark},.24)`;   // white words have to read on the brightest hill
      g.fillRect(x, y, w, h);
      const sun = g.createRadialGradient(x + w * 0.3, y - h * 0.1, 0, x + w * 0.3, y - h * 0.1, Math.max(w * 0.55, h));
      sun.addColorStop(0, `rgba(${bright},.12)`);
      sun.addColorStop(1, `rgba(${bright},0)`);
      g.fillStyle = sun;
      g.fillRect(x, y, w, h);
      feet.forEach((foot, n) => {
        const end = n + 1 < feet.length ? feet[n + 1] - tall * 0.2 : y + h, turn = n % 2 ? -1 : 1;
        // three hills, the farthest first: how high its middle lies, how much it rises and falls, how light it is, where its wave begins
        for (const [rise, wave, light, at] of [[0.86, 0.3, 0.13, 0.1], [0.42, 0.22, 0.15, 0.62], [0.06, 0.1, 0.14, 0.35]]) {
          const Y = t => foot - tall * (rise + wave * Math.sin((t * 1.15 + at) * Math.PI * 1.6) * turn), l = g.createLinearGradient(0, foot - tall * (rise + wave), 0, Math.max(foot + 10, end));
          l.addColorStop(0, `rgba(${hill[0]},${light * 1.15})`);
          l.addColorStop(0.3, `rgba(${hill[1]},${light * 0.5})`);
          l.addColorStop(1, `rgba(${hill[2]},0)`);
          g.fillStyle = l;
          g.beginPath();
          g.moveTo(x, Y(0));
          for (let i = 1; i <= 60; i++) g.lineTo(x + w * i / 60, Y(i / 60));
          g.lineTo(x + w, end);
          g.lineTo(x, end);
          g.fill();
        }
      });
      g.restore();
    }
    return { tower, wide, crate, hills };
  }
  root.LRFMapCrates = { make };
})(typeof window !== 'undefined' ? window : globalThis);

/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* A garden as a block of beds: so many, so wide, so long, with a path between them.
 *
 * Beds lie side by side and paths lie between them, never outside: 12 beds of 30 in with 18 in paths are 12 × 30 + 11 × 18 in = 46 ft 6 in
 * across. Sizes are real feet; a garden may be drawn larger or smaller than true, so its place on the ground is worked out with its own
 * map pixels to a foot.
 *
 *   LRFGardenBlock.read(text)              what one line of words says of a garden: { spec: any of { beds, w, l, path, type } } or { why }
 *   LRFGardenBlock.size(spec)              { wide, long, sqft }: the block, in feet, and the ground its beds cover
 *   LRFGardenBlock.feet(n)                 a length in feet and inches, as a tape says it
 *   LRFGardenBlock.lay(spec, at, k)        its beds on the ground about `at` { x, y, rot }, k map pixels to a foot: [{ x, y, rot, w, l }]
 *   LRFGardenBlock.fit(spec)               the same with every figure inside its limits
 *   LRFGardenBlock.paths(shapes)           the paths between the rows of a garden that stands, in map pixels
 *   LRFGardenBlock.set(shapes, to, first)  a standing garden with another width, length or path: Map id -> { x, y, W, L }
 *
 * No DOM and no storage. It runs in the browser and in Node.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./mapgeo.js'));
  else root.LRFGardenBlock = factory(root.LRFMapGeo);
})(typeof self !== 'undefined' ? self : this, function (Geo) {
  'use strict';
  // the least and the most of each, in feet, and what one press of minus or plus is
  const LIMITS = {
    beds: { least: 1, most: 200, by: 1 },
    w: { least: 0.5, most: 30, by: 0.5 },
    l: { least: 1, most: 2000, by: 5 },
    path: { least: 0, most: 50, by: 0.5 }
  };
  const FIGURES = Object.keys(LIMITS);
  const EXAMPLE = 'Twelve beds, 30 inches by 50 feet, 18 inch paths';
  const tidy = n => Math.round(n * 10000) / 10000;
  const within = (name, n) => n >= LIMITS[name].least && n <= LIMITS[name].most;

  // ── one line of words ──
  const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
  const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
  const UNITS = { ft: 1, foot: 1, feet: 1, '\'': 1, in: 1 / 12, inch: 1 / 12, inches: 1 / 12, '"': 1 / 12 };
  const KINDS = { field: 'field', fields: 'field', tunnel: 'tunnel', greenhouse: 'greenhouse' };
  const PLAIN = new Set(['a', 'an', 'the', 'of', 'with', 'and', 'in', 'is', 'are', 'it', 'has', 'each', 'make', 'me', 'i', 'want', 'have', 'garden', 'please', 'between', 'them', 'apart']);
  /** Words and figures one by one: { n } a number, { ft } a unit in feet, or { word }. A comma is kept: what it parts is not read together. */
  function pieces(text) {
    const flat = String(text).toLowerCase().replace(/[’′]/g, '\'').replace(/[”“″]|''/g, '"').replace(/×/g, ' by ')
      .replace(/(?<![a-wyz])x\s*(?=\d)/g, ' by ').replace(/(\d)-(?=[a-z])/g, '$1 ').replace(/([a-z])-(?=[a-z])/g, '$1 ');
    const out = [];
    for (const raw of flat.match(/\d+(?:\.\d+)?|\.\d+|[a-z]+|["',½¼¾]|[^\s.]/g) || []) {
      const last = out.at(-1), before = out.at(-2);
      if (/^[\d.]+$/.test(raw)) out.push({ n: +raw });
      else if ('½¼¾'.includes(raw)) {
        const part = { '½': 0.5, '¼': 0.25, '¾': 0.75 }[raw];
        if (last && last.n != null) last.n += part;
        else out.push({ n: part });
      } else if (raw === 'half') {
        // "two and a half", "half a foot"
        const from = out.length - (last && last.word === 'a' ? 2 : 1);
        if (out[from] && out[from].word === 'and' && out[from - 1] && out[from - 1].n != null) {
          out.length = from;
          out.at(-1).n += 0.5;
        } else out.push({ n: 0.5 });
      } else if (ONES.includes(raw)) {
        const n = ONES.indexOf(raw), joins = last && last.said && n > 0 && ((n < 10 && last.tens) || last.hundred);
        if (joins) Object.assign(last, { n: last.n + n, tens: false, hundred: false });
        else if (last && last.word === 'and' && before && before.hundred) {
          out.pop();
          Object.assign(before, { n: before.n + n, hundred: false });
        } else out.push({ n, said: true });
      } else if (TENS[raw]) {
        const from = last && last.word === 'and' ? before : last;
        if (from && from.hundred) {
          if (from === before) out.pop();
          Object.assign(from, { n: from.n + TENS[raw], tens: true, hundred: false });
        }
        else out.push({ n: TENS[raw], said: true, tens: true });
      } else if (raw === 'hundred') {
        if (last && last.said && last.n < 10) Object.assign(last, { n: last.n * 100, hundred: true });
        else {
          if (last && last.word === 'a') out.pop();
          out.push({ n: 100, said: true, hundred: true });
        }
      } else if (UNITS[raw] && !(raw === 'in' && !(last && last.n != null))) out.push({ ft: UNITS[raw] });
      else out.push({ word: raw });
    }
    return out;
  }
  /** Numbers with their units made into lengths: { len } in feet. "2 ft 6 in" is one length; "50 feet 18 inch paths" is two. */
  function lengths(list) {
    const out = [];
    for (let i = 0; i < list.length; i++) {
      const [a, unit, b, small, after] = list.slice(i, i + 5);
      if (a.n == null || !unit || unit.ft == null) {
        out.push(a);
        continue;
      }
      const goesOn = unit.ft === 1 && b && b.n != null && b.n < 12 && small && small.ft === UNITS.in, paths = after && /^paths?$/.test(after.word || '');
      if (goesOn && !(paths && out.at(-1) && out.at(-1).word === 'by')) {
        out.push({ len: a.n + b.n / 12 });
        i += 3;
      } else {
        out.push({ len: a.n * unit.ft });
        i += 1;
      }
    }
    return out;
  }
  const manyBeds = (list, i) => /^beds?$/.test((list[list[i + 1] && list[i + 1].word === 'by' ? i + 3 : i + 1] || {}).word || '');
  const NAMES = { beds: 'beds', w: 'the width of a bed', l: 'the length of a bed', path: 'the path' };
  function read(text) {
    const list = lengths(pieces(text)), spec = {}, no = why => ({ why });
    if (!list.length) return no(`Say it like this: ${EXAMPLE}.`);
    let twice = '';
    const put = (name, value) => {
      if (spec[name] != null && spec[name] !== value) twice = name;
      spec[name] = value;
    };
    for (let i = 0; i < list.length; i++) {
      const at = list[i], next = list[i + 1] || {}, then = list[i + 2] || {}, word = at.word;
      if (word === ',' || PLAIN.has(word)) continue;
      if (KINDS[word]) put('type', KINDS[word]);
      else if (at.n != null && /^beds?$/.test(next.word || '')) {
        put('beds', at.n);
        i += 1;
      } else if (at.n != null && next.len != null && manyBeds(list, i + 1)) {
        // "twelve 30 inch beds", "twelve 30 inch by 50 foot beds"
        put('beds', at.n);
        if (then.word !== 'by') {
          put('w', next.len);
          i += 2;
        }
      } else if ((at.len != null || at.n != null) && next.word === 'by' && (then.len != null || then.n != null)) {
        if (at.len == null || then.len == null) return no(`Say feet or inches for both: ${EXAMPLE}.`);
        put('w', at.len);
        put('l', then.len);
        i += 2;
      } else if (at.len != null && /^paths?$/.test(next.word || '')) {
        put('path', at.len);
        i += 1;
      } else if (at.len != null && /^(wide|long)$/.test(next.word || '')) {
        put(next.word === 'wide' ? 'w' : 'l', at.len);
        i += 1;
      } else if (/^(paths?|beds?)$/.test(word || '')) {
        // "paths of 18 inches", "paths 18 inches"; "beds 30 inches by 50 feet" goes on by itself
        const near = list.slice(i + 1).findIndex(x => !PLAIN.has(x.word));
        const value = near >= 0 ? list[i + 1 + near] : null;
        if (/^path/.test(word)) {
          if (!value || value.len == null) return no(`Say how wide the paths are: ${EXAMPLE}.`);
          put('path', value.len);
          i += 1 + near;
        }
      } else if (word) return no(`“${word}” isn’t something this line knows. Say it like this: ${EXAMPLE}.`);
      else return no(`${at.len != null ? feet(at.len) : at.n} of what? Say it like this: ${EXAMPLE}.`);
    }
    if (twice) return no(twice === 'type' ? 'Say one kind of garden.' : `Two figures for ${NAMES[twice]}. Say one.`);
    for (const name of FIGURES) if (spec[name] != null && !within(name, spec[name])) return no(limit(name));
    if (spec.beds != null && !Number.isInteger(spec.beds)) return no('Say a whole number of beds.');
    if (!Object.keys(spec).length) return no(`Say it like this: ${EXAMPLE}.`);
    for (const name of ['w', 'l', 'path']) if (spec[name] != null) spec[name] = tidy(spec[name]);
    return { spec };
  }
  const limit = name => ({
    beds: 'Between 1 and 200 beds.', w: 'A bed is between 6 in and 30 ft wide.', l: 'A bed is between 1 and 2,000 ft long.', path: 'A path is 50 ft wide or less.'
  }[name]);

  // ── the figures ──
  const size = ({ beds, w, l, path }) => ({ wide: tidy(beds * w + (beds - 1) * path), long: l, sqft: beds * w * l });
  /** To the half inch, as a tape is read: 46.5 is "46 ft 6 in", 0.5 is "6 in". */
  function feet(n) {
    const half = Math.round(n * 24), ft = Math.floor(half / 24), inches = (half - ft * 24) / 2;
    return [ft || !inches ? `${ft.toLocaleString('en-US')} ft` : '', inches ? `${inches} in` : ''].filter(Boolean).join(' ');
  }
  function fit(spec) {
    const out = { ...spec };
    for (const name of FIGURES) out[name] = Math.min(LIMITS[name].most, Math.max(LIMITS[name].least, name === 'beds' ? Math.round(out[name]) : tidy(out[name])));
    return out;
  }

  // ── on the ground ──
  function lay(spec, at, k) {
    const { wide } = size(spec), step = spec.w + spec.path;
    return Array.from({ length: spec.beds }, (_, i) => {
      const [x, y] = Geo.outOf(at.rot, (i * step + spec.w / 2 - wide / 2) * k, 0);
      return { x: at.x + x, y: at.y + y, rot: at.rot, w: spec.w, l: spec.l };
    });
  }
  /** Beds that share any of their width stand in one column, one behind the other; the next column starts past all of them. */
  function columns(boxes, lo, hi) {
    const out = [];
    for (const b of [...boxes].sort((p, q) => p[lo] - q[lo])) {
      const last = out.at(-1);
      if (last && b[lo] < last.hi - 1e-6 * Math.max(1, Math.abs(last.hi))) {
        last.list.push(b);
        last.hi = Math.max(last.hi, b[hi]);
      } else out.push({ lo: b[lo], hi: b[hi], list: [b] });
    }
    return out;
  }
  const boxesOf = (shapes, frame) => shapes.map(x => ({ ...Geo.box(x, frame), id: x.id }));
  function paths(shapes) {
    if (!shapes.length) return [];
    const cols = columns(boxesOf(shapes, shapes[0].rot || 0), 'u0', 'u1');
    return cols.slice(1).map((c, i) => c.lo - cols[i].hi);
  }
  /**
   * Another width, length or path for beds that already lie on the ground, each part in map pixels. The bed called `first` keeps its near
   * corner, and the others move so that every path (and every gap from end to end) stays what it was, or becomes the one asked for.
   */
  function set(shapes, to, first) {
    const at = shapes.find(x => x.id === first) || shapes[0], frame = at.rot || 0, out = new Map();
    const grown = boxesOf(shapes, frame).map(b => {
      const x = shapes.find(o => o.id === b.id), along = Geo.offAxis(x.rot || 0, frame) < 1 && Math.abs(Geo.turn((x.rot || 0) - frame + 90) % 180 - 90) < 45;
      const W = to.w ?? x.W, L = to.l ?? x.L, [hu, hv] = Geo.half({ ...x, W, L }, frame);
      return { ...b, W, L, along, nu: 2 * hu, nv: 2 * hv };
    });
    const run = (lo, hi, now, gap) => {
      const cols = columns(grown, lo, hi), mine = cols.findIndex(c => c.list.some(b => b.id === at.id)), flip = mine > (cols.length - 1) / 2;
      // laid out away from the first bed: from its own outer edge
      const order = flip ? [...cols].reverse() : cols, place = new Map();
      let edge = flip ? order[0].hi : order[0].lo;
      order.forEach((c, i) => {
        const before = order[i - 1];
        if (before) edge += (flip ? -1 : 1) * (gap ?? (flip ? before.lo - c.hi : c.lo - before.hi));
        let far = edge;
        for (const b of c.list) {
          const from = flip ? edge - (c.hi - b[hi]) - b[now] : edge + (b[lo] - c.lo);
          place.set(b.id, from + b[now] / 2);
          far = flip ? Math.min(far, from) : Math.max(far, from + b[now]);
        }
        edge = far;
      });
      return place;
    };
    const us = run('u0', 'u1', 'nu', to.path), vs = run('v0', 'v1', 'nv', null);
    for (const b of grown) {
      const [x, y] = Geo.outOf(frame, us.get(b.id), vs.get(b.id));
      out.set(b.id, { x, y, W: b.W, L: b.L });
    }
    return out;
  }
  return { LIMITS, EXAMPLE, read, size, feet, fit, limit, lay, paths, set };
});

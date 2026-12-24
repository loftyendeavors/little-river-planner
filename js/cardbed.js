/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — the crop card's second picture (#1123): the bed as it lies in the field, its rows running along it
 * from its end at the left, to one scale both ways, so every plant stands at its true spacing; its drip lines, each with its
 * inches from the row beside it; who else has which feet of it. A tower shows its sites and containers stand on the same plate.
 * Where the rows and the lines lie is js/bedlines.js's.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, K = root.LRFCardKit, BL = root.LRFBedLines;
  const { h, clear, num } = UI, S = K.svgEl;
  // the plate's height never changes; the gutter at the bed's end holds the lines' knobs and inches, the ground at the right the inches between rows
  const PLAN = { h: 138, top: 26, strip: 38, foot: 12, gutter: 52, right: 58 };
  let serial = 0;

  const rowsOf = (bed, x) => BL.rowsAcross(K.eng(), bed, x.p, x.r);
  const inRoom = (v, top) => BL.tidy(K.clamp(v, BL.EDGE_CLEAR, top - BL.EDGE_CLEAR));

  /** The lines of the planting drawn. A count tried and not yet kept is the tried planting's own, in the usual places. */
  function linesShown(t, x) {
    const W = root.LRFWaterFeed, empty = { n: 0, at: [], usual: [], U: [], W: 0 };
    if (!W) return empty;
    const tried = t.now && x.p !== t.now.p && x.p.tapeLines !== t.now.p.tapeLines;
    const linesInfo = tried ? { lines: x.p.tapeLines, by: { ...x.p, tapeAt: undefined } } : W.linesOf(K.eng(), t.now ? t.now.p : x.p, x.r.first || x.from);
    return BL.tapeOf(K.eng(), t.now ? t.now.p : x.p, { r: x.r, bed: t.bed, linesInfo });
  }

  /** The bed's other plantings that stand beside this one on the same days. */
  function beside(t, x) {
    if (!x || !t.soil) return [];
    const e = K.eng();
    return e.plantingsIn(t.bed.id).filter(p => p.id !== x.p.id && (!t.now || p.id !== t.now.p.id)).map(K.read)
      .filter(o => o && +o.from < +(x.free || x.out) && +(o.free || 1e15) > +x.from && e.footprint(o.p, o.r) && !K.cross(o, x));
  }

  /** The bed's length and who has which feet of it: only where it is shared, or part of it is empty. */
  function strip(t, x, mates) {
    const e = K.eng(), cap = t.cap, mine = e.footprint(x.p, x.r) || { a0: 0, a1: cap, x0: 0, x1: 1 };
    if (!mates.length && mine.a1 - mine.a0 > cap - 0.1) return null;
    const bar = h('div.gc-strip');
    const at = (f, colour) => ({ left: f.a0 / cap * 100 + '%', width: (Math.min(cap, f.a1) - f.a0) / cap * 100 + '%', top: f.x0 * 100 + '%', height: (f.x1 - f.x0) * 100 + '%', background: colour });
    for (const o of mates) {
      const f = e.footprint(o.p, o.r);
      bar.append(h('button', { type: 'button', title: `${App.cropLabel(o.p)}, ${num(f.a0, 1)} to ${num(f.a1, 1)} ft`, dataset: { hook: 'gc-mate', planting: o.p.id }, style: at(f, K.mix(K.toneOf(o.r), '#ffffff', 0.6)), onclick: () => t.env.go(o.p.id) }));
    }
    bar.append(h('i', { style: at(mine, K.toneOf(x.r)) }));
    if (t.now && !K.readOnly() && !e.isPerennial(x.r.c)) bar.append(h('button.gc-grip', { type: 'button', 'aria-label': 'Longer or shorter in the bed', title: 'Pull for the length', style: { left: mine.a1 / cap * 100 + '%' }, dataset: { grip: 'ft' } }));
    return bar;
  }

  /** The sizes of one drawing of the bed. */
  function measuresOf(t, x, mates, places) {
    const R = rowsOf(t.bed, x), shown = linesShown(t, x), T = places ? { ...shown, at: places } : shown, wide = K.inWidth();
    const Y0 = strip(t, x, mates) ? PLAN.strip : PLAN.top, H = PLAN.h - PLAN.foot, k = (H - Y0) / R.W, x0 = T.n ? PLAN.gutter : K.PAD, across = R.n > 1;
    const bedEnd = x0 + t.cap * 12 * k, runs = bedEnd > wide - K.PAD, cropEnd = x0 + Math.min(t.cap, x.r.physicalLength || t.cap) * 12 * k;
    const room = wide - (across ? PLAN.right : K.PAD), fades = cropEnd > room, end = Math.min(cropEnd, room);
    return { R, T, wide, Y0, H, k, x0, across, bedEnd, runs, fades, end, Y: v => Y0 + v * k, id: `gc-top-${++serial}` };
  }

  function defs(m) {
    const stop = (offset, attributes) => S('stop', { offset, ...attributes });
    return S('defs', {},
      S('linearGradient', { id: m.id + 's', x1: 0, x2: 0, y1: 0, y2: 1 }, stop(0, { class: 'soil-edge' }), stop(0.16, { class: 'soil' }), stop(0.84, { class: 'soil' }), stop(1, { class: 'soil-edge' })),
      S('linearGradient', { id: m.id + 'f', gradientUnits: 'userSpaceOnUse', x1: m.end - 36, x2: m.end, y1: 0, y2: 0 }, stop(0, { 'stop-color': '#fff' }), stop(1, { 'stop-color': '#000' })),
      S('mask', { id: m.id + 'm', maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: m.wide, height: PLAN.h }, S('rect', { width: m.fades ? m.end : m.wide, height: PLAN.h, fill: m.fades ? `url(#${m.id}f)` : '#fff' })));
  }

  /** How near the usual lines come to a row, in the drawing: the dots are kept clear of them. */
  function nearestLine(m) {
    if (!m.T.n) return 1e3 * m.k;
    return Math.min(1e3, ...m.T.usual.map(v => Math.abs(v - BL.beside(v, m.R))).filter(v => v > 0.1)) * m.k;
  }
  /** The planting that stands on row i: this one, or a mate that has part of the bed's width. */
  function onRow(x, mates, m, i) {
    if (i >= m.R.from && i < m.R.from + m.R.count) return x;
    const c = (i + 0.5) / m.R.n;
    return mates.find(o => {
      const f = K.eng().footprint(o.p, o.r);
      return f.x0 <= c && f.x1 >= c && f.x1 - f.x0 < 0.99;
    });
  }
  /** The plants as dots, row by row. `mine` says where this planting's first stands, its step and its size. */
  function plants(x, mates, m) {
    const g = S('g', { class: 'crop' }), gap = m.R.gap || m.R.W, near = nearestLine(m), mine = { first: m.x0, step: 1, size: 2 };
    m.R.at.forEach((v, i) => {
      const o = onRow(x, mates, m, i);
      if (!o) return;
      const tone = K.seen(K.toneOf(o.r), 2.9), step = Math.max(0.6, o.r.inRow * m.k), own = Math.min(o.r.inRow, gap) * m.k, tight = own < 14;
      const r = Math.max(1.5, Math.min(own * 0.37, 15, Math.max(near - (tight ? 1.6 : 3.5), own * (tight ? 0.26 : 0.16))));
      const from = m.x0 + Math.max(r + 6, step / 2), row = S('g', { opacity: o === x ? 1 : 0.4 });
      if (o === x) Object.assign(mine, { first: from, step, size: r });
      row.append(S('line', { x1: m.x0 + 5, x2: m.end, y1: m.Y(v), y2: m.Y(v), stroke: tone, 'stroke-width': 1, opacity: 0.45, mask: `url(#${m.id}m)` }));
      const skip = Math.max(1, Math.ceil(1.5 / step));   // plants closer than a pixel and a half are a line, not a thousand dots
      for (let q = from; q < m.end - (m.fades ? r : r / 2); q += step * skip) {
        const fade = m.fades ? K.clamp((m.end - q - r) / 52, 0.12, 1) : 1;
        row.append(S('circle', { cx: +q.toFixed(1), cy: +m.Y(v).toFixed(1), r: +r.toFixed(1), fill: tone, ...(fade < 1 ? { 'fill-opacity': +fade.toFixed(2) } : {}) }));
      }
      g.append(row);
    });
    return { g, mine };
  }

  /** The drip lines' knobs and inches, which keep clear of each other where lines lie close; the knobs stay on their lines. */
  function knobs(t, g, m) {
    const { T, R } = m, off = T.at.map(v => v - BL.beside(v, R)), ys = T.at.map(m.Y);
    const closest = Math.min(99, ...ys.slice(1).map((y, i) => y - ys[i])), knob = K.clamp(closest / 2 - 0.5, 2.5, 5.5), lay = ys.slice();
    for (let pass = 0; pass < 40; pass++) {
      for (let i = 1; i < lay.length; i++) {
        const short = 12 - (lay[i] - lay[i - 1]);
        if (short > 0) {
          lay[i - 1] -= short / 2;
          lay[i] += short / 2;
        }
      }
    }
    T.at.forEach((v, i) => {
      const above = i ? (ys[i - 1] + ys[i]) / 2 : ys[i] - 14, below = i < T.n - 1 ? (ys[i + 1] + ys[i]) / 2 : ys[i] + 14, top = Math.max(above, ys[i] - 14), said = K.halfNumber(Math.abs(off[i]));
      const slider = t.now && !K.readOnly() ? { 'data-tape': i, tabindex: 0, role: 'slider', 'aria-orientation': 'vertical', 'aria-label': `Drip line ${i + 1}`, 'aria-valuenow': v, 'aria-valuemin': 0, 'aria-valuemax': R.W,
        'aria-valuetext': Math.abs(off[i]) < 0.06 ? 'on the row' : `${said} inches from the row` } : {};
      g.append(S('g', { class: 'line', 'data-of': i, ...slider }, S('title', {}, 'Pull it, or press to type its inches from the row'),
        S('rect', { x: 2, y: top, width: m.x0 + 14, height: Math.max(6, Math.min(below, ys[i] + 14) - top), rx: 4, class: 'grab' }),
        S('circle', { cx: m.x0 - 13, cy: ys[i], r: knob, class: 'knob' }),
        S('text', { x: m.x0 - 22, y: lay[i] + 4, 'text-anchor': 'end', class: 'wet' }, `${said} in`)));
    });
  }

  /**
   * A length measured: a line with an arrow at both ends and the inches on it; where two marks stand too close for that, the
   * arrows point in from outside. o: { a, b, at, word, up, room, key, bad }. Pressed, its figure under the drawing is typed.
   */
  function measure(t, o) {
    const { a, b, at, word, up, room, key } = o, g = S('g', { class: 'dim' + (o.bad ? ' bad' : ''), 'data-dim': key, 'aria-hidden': 'true' }), width = K.textWidth(word);
    const line = (p, q) => g.append(S('line', up ? { x1: at, x2: at, y1: p, y2: q } : { x1: p, x2: q, y1: at, y2: at }));
    const head = (p, d) => g.append(S('path', { d: up ? `M${at - 3} ${p - 4 * d}L${at} ${p}L${at + 3} ${p - 4 * d}` : `M${p - 4 * d} ${at - 3}L${p} ${at}L${p - 4 * d} ${at + 3}` }));
    const text = (x, anchor) => g.append(S('text', { x, y: (up ? (a + b) / 2 : at) + 4, 'text-anchor': anchor }, word));
    const tight = b - a < 14, onLine = !up && !tight && b - a >= width + 28;
    if (tight) {
      line(a - 10, a);
      line(b, b + 10);
      head(a, 1);
      head(b, -1);
    } else {
      const mid = (a + b) / 2, half = width / 2 + 4;
      if (onLine) {
        line(a, mid - half);
        line(mid + half, b);
      } else line(a, b);
      head(a, -1);
      head(b, 1);
    }
    if (up) text(at + room * 7, room > 0 ? 'start' : 'end');
    else if (onLine) text((a + b) / 2, 'middle');
    else {
      const x = b + (tight ? 14 : 6);
      if (x + width < room - 4) text(x, 'start');
      else text(a - (tight ? 14 : 6), 'end');
    }
    if (t.now) g.addEventListener('click', () => {
      const n = t.env.C.box.querySelector(`.gc-lie [data-cell="${key}"]`);
      if (n && n.click) n.click();
    });
    return g;
  }
  /** The inches in the row, over two plants; the inches between rows, at the right. */
  function dims(t, g, x, m, mine) {
    let a = mine.first;
    while (a < m.x0 + 26 && mine.step > 0) a += mine.step;
    const tight = mine.step < 14, y1 = m.Y(m.R.at[Math.min(m.R.from, m.R.n - 1)]), fits = a + mine.step < m.end;
    if (fits) {
      if (!tight) for (const q of [a, a + mine.step]) g.append(S('line', { x1: q, x2: q, y1: m.Y0 - 7, y2: y1 - mine.size - 2, class: 'dim-ext' }));
      g.append(measure(t, { a, b: a + mine.step, at: m.Y0 - 11, word: K.inch(x.r.inRow), up: false, room: m.wide, key: 'inRow' }));
    }
    if (m.across) {
      const j = K.clamp(m.R.from, 0, m.R.n - 2);
      g.append(measure(t, { a: m.Y(m.R.at[j]), b: m.Y(m.R.at[j + 1]), at: Math.min(m.end + 12, m.wide - 46), word: K.inch(x.r.rowSp), up: true, room: 1, key: 'rowSp', bad: !m.R.fits }));
    }
  }

  /** The bed looked down on. A long bed runs on past the plate and its rows fade out; a short one ends where it ends. */
  function plan(t, x, mates, places) {
    const m = measuresOf(t, x, mates, places);
    const g = S('svg', { width: m.wide, height: PLAN.h, viewBox: `0 0 ${m.wide} ${PLAN.h}`, role: 'group', 'aria-label': `${m.R.n} rows ${K.inch(x.r.rowSp)} apart, ${m.T.n ? K.plural(m.T.n, 'drip line') : 'no drip lines set'}` });
    g.append(defs(m));
    g.append(S('rect', { x: m.x0, y: m.Y0, width: (m.runs ? m.wide + 20 : m.bedEnd) - m.x0, height: m.H - m.Y0, rx: 8, class: 'ground', fill: `url(#${m.id}s)` }));
    const tapes = S('g', { mask: `url(#${m.id}m)` });
    m.T.at.forEach((v, i) => tapes.append(S('line', { x1: m.x0 - 12, x2: m.end, y1: m.Y(v), y2: m.Y(v), class: 'tape', 'data-of': i })));
    const crop = plants(x, mates, m);
    g.append(tapes, crop.g);   // the plants stand over the tape, as leaves do
    knobs(t, g, m);
    dims(t, g, x, m, crop.mine);
    t.kept = m;
    return g;
  }

  /** Under the drawing, once a line was moved: the rest matched to it, or all put back. */
  function under(t, x) {
    if (!t.now || x !== t.now || K.readOnly() || !t.kept || !t.kept.T.n || !t.kept.T.moved) return null;
    const { T } = t.kept, C = t.env.C;
    const furthest = () => T.at.reduce((b, v, j) => (Math.abs(v - T.usual[j]) > Math.abs(T.at[b] - T.usual[b]) ? j : b), 0);
    const i = C.line && C.line.id === t.now.p.id && C.line.i < T.n ? C.line.i : furthest(), all = BL.alike(T, T.R, i);
    return h('div.gc-lines',
      BL.same(all, T.at) ? null : h('button.w', { type: 'button', dataset: { hook: 'gc-match' }, title: 'Every line as far from its row as the one you moved', onclick: () => t.env.keepPlaces(T, all, 'Match the drip lines') }, 'Same for every line'),
      h('button.w', { type: 'button', dataset: { hook: 'gc-usual' }, onclick: () => t.env.keepPlaces(T, T.usual, 'Put the drip lines back') }, 'Back to usual'));
  }

  /** A tower's sites on its white face, or its containers standing on the floor: the plate, the white and the plants of a bed. */
  function sites(x, bed) {
    const e = K.eng(), tower = e.isTower(bed), n = Math.max(1, Math.round(x ? (x.r.tw ? x.r.plants : x.r.len || 1) : e.capOf(bed) || 1));
    const tone = x ? K.seen(K.toneOf(x.r), 2.2) : null, H = PLAN.h, W = K.plateWidth(), many = Math.min(n, 60), wide = K.inWidth();
    const size = q => Math.min(52, W / Math.ceil(many / q), (H - 2 * K.PAD) / q) * (many % q ? 0.7 : 1);
    const rows = [1, 2, 3, 4].reduce((b, r) => (size(r) > size(b) + 0.5 ? r : b), 1), per = Math.ceil(many / rows);
    const g = S('svg', { width: wide, height: H, viewBox: `0 0 ${wide} ${H}`, 'aria-hidden': 'true' });
    const w = Math.min(52, W / per), tall = Math.min(44, (H - 2 * K.PAD) / rows), x0 = (wide - w * per) / 2, y0 = (H - tall * rows) / 2, own = K.clamp(Math.min(w, tall) * 0.42, 4, 19);
    if (tower) g.append(S('rect', { x: K.PAD, y: K.PAD, width: W, height: H - 2 * K.PAD, rx: 8, class: 'face' }));
    for (let i = 0; i < many; i++) {
      const cx = x0 + (i % per + 0.5) * w, cy = y0 + (Math.floor(i / per) + 0.5) * tall;
      if (!tower) g.append(S('circle', { cx, cy, r: own, class: 'face' }));
      if (tone) g.append(S('circle', { cx, cy, r: tower ? own * 0.82 : own * 0.7, fill: tone }));
    }
    return g;
  }

  function paint(t, x, places) {
    clear(t.box);
    if (!t.soil) return t.box.append(h('div.gc-plate.gc-plan', sites(x, t.bed)));
    if (!x) return null;
    const mates = beside(t, x), g = plan(t, x, mates, places);
    UI.add(t.box, [h('div.gc-plate.gc-plan', g, strip(t, x, mates)), under(t, x)]);
    if (t.pull && t.pull.by === 'tape') {
      const n = g.querySelector(`[data-tape="${t.pull.i}"]`);
      if (n) n.classList.add('on');
    }
    return refocus(t);
  }
  /** A line moved by the keyboard keeps the keyboard when the card is drawn again. */
  function refocus(t) {
    const C = t.env.C;
    if (!t.now || !C.focus || C.focus.id !== t.now.p.id) return;
    const i = C.focus.i;
    C.focus = null;
    requestAnimationFrame(() => {
      const n = document.querySelector(`.gc-bed [data-tape="${i}"]`);
      if (n) n.focus({ preventScroll: true });
    });
  }

  /** A line pressed, not pulled: its inches from its row are typed where they stand, on the side it lies. */
  function typeLine(t, i) {
    const { R, T, Y, x0 } = t.kept, row = BL.beside(T.at[i], R), was = K.halfNumber(Math.abs(T.at[i] - row)), plate = t.box.querySelector('.gc-plan');
    const input = h('input.gc-inches', { type: 'number', step: 0.5, min: 0, value: was, 'aria-label': `Drip line ${i + 1}, inches from its row`, style: { top: Y(T.at[i]) - 10 + 'px', width: x0 - 12 + 'px' } });
    const current = K.sincePlan();
    let done = false;
    const end = ok => {
      if (done) return;
      done = true;
      input.remove();
      if (!ok || !current() || input.value === '' || input.value === String(was)) return;
      const moved = BL.atTyped(T, T.R, i, +input.value);
      if (!moved) return;
      t.env.C.line = t.env.C.focus = { id: t.now.p.id, i };
      t.env.keepPlaces(T, moved.at, 'Move a drip line');
    };
    input.onkeydown = ev => {
      ev.stopPropagation();
      if (ev.key !== 'Enter' && ev.key !== 'Escape') return;
      ev.preventDefault();
      end(ev.key === 'Enter');
    };
    input.onblur = () => end(true);
    plate.append(input);
    input.focus({ preventScroll: true });
    input.select();
  }

  function down(t, ev) {
    const grip = ev.target.closest('[data-grip]'), tape = ev.target.closest('[data-tape]');
    if (!(grip || tape) || ev.button) return;
    if (grip) t.pull = { by: 'ft', x: ev.clientX };
    else {
      const i = +tape.dataset.tape;
      t.pull = { by: 'tape', i, from: t.kept.T.at.slice(), y: ev.clientY, fine: ev.pointerType === 'touch' ? 2.5 : 1, base: t.kept };
      tape.classList.add('on');
    }
    t.box.setPointerCapture(ev.pointerId);
    ev.preventDefault();
  }
  const DEAD = 3;   // a press trembles by this much and is still a press
  /** The length a pull of the grip has come to: its own, longer or shorter by as far as it was pulled from where it was pressed. */
  function pulledLength(t, ev) {
    const strip = (t.box.querySelector('.gc-strip') || t.box).getBoundingClientRect(), f = K.eng().footprint(t.now.p, t.now.r);
    const own = Math.min(f.a1, t.cap) - f.a0, by = Math.round((ev.clientX - t.pull.x) / strip.width * t.cap);
    return { own, to: by ? K.clamp(own + by, 1, t.cap - f.a0) : own };
  }
  /** While pulled: what it would come to, shown and not saved. */
  function move(t, ev) {
    const pull = t.pull;
    if (!pull) return;
    const e = K.eng(), now = t.now;
    let change = null, places = null, said, at;
    if (pull.by === 'ft') {
      if (!pull.went && Math.abs(ev.clientX - pull.x) <= DEAD) return;
      pull.went = true;
      const { own, to } = pulledLength(t, ev);
      if (Math.abs(to - own) > 0.01) change = root.LRFPanels.edit.length(e, now.p, to)[0];
      said = `${num(to, 1)} ft`;
      at = { on: t.box, x: ev.clientX, up: 16 };
    } else {
      if (!pull.went && Math.abs(ev.clientY - pull.y) <= DEAD) return;
      pull.went = true;
      const { T } = pull.base, q = BL.at_({ ...T, at: pull.from }, T.R, pull.i, pull.from[pull.i] + (ev.clientY - pull.y) / pull.base.k / pull.fine);
      places = BL.same(q.at, pull.from) ? null : q.at;
      said = q.said;
      at = { on: null };
    }
    const moved = !!(change || places);
    if (said === pull.said && moved === pull.moved) return;
    Object.assign(pull, { said, moved, change, places });
    const x = change ? K.read(K.after(now.p, change)) : now;
    if (x) t.env.live(x, said, at, places);
  }
  function up(t) {
    const pull = t.pull;
    if (!pull) return;
    t.pull = null;
    const now = t.now;
    if (pull.by === 'ft') {
      if (!pull.change) t.env.live(now);
      else if (!t.env.held(now, pull.change)) t.env.keep(now.p, pull.change, 'Change length');
      return;
    }
    if (!pull.went) {
      t.env.live(now);
      typeLine(t, pull.i);
      return;
    }
    t.env.C.line = { id: now.p.id, i: pull.i };
    if (pull.places) t.env.keepPlaces(pull.base.T, pull.places, 'Move a drip line');
    else t.env.live(now);
  }
  function key(t, ev) {
    const tape = ev.target.closest('[data-tape]'), step = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[ev.key];
    if (!tape) return;
    const i = +tape.dataset.tape;
    if (ev.key === 'Enter') {
      ev.preventDefault();
      typeLine(t, i);
      return;
    }
    if (!step) return;
    ev.preventDefault();
    ev.stopPropagation();
    const { T } = t.kept, q = BL.at_(T, T.R, i, T.at[i] + step);
    if (BL.same(q.at, T.at)) return;
    t.env.C.line = t.env.C.focus = { id: t.now.p.id, i };
    t.env.keepPlaces(T, q.at, 'Move a drip line');
  }
  function pulls(t) {
    // a finger on a knob pulls the line; anywhere else on the bed it scrolls the card
    const stopScroll = ev => {
      if (ev.target.closest('[data-tape]')) ev.preventDefault();
    };
    t.box.addEventListener('touchstart', stopScroll, { passive: false });
    t.box.addEventListener('pointerdown', ev => down(t, ev));
    t.box.addEventListener('pointermove', ev => move(t, ev));
    t.box.addEventListener('pointerup', () => up(t));
    t.box.addEventListener('pointercancel', () => {
      if (!t.pull) return;
      t.pull = null;
      t.env.live(t.now);
    });
    t.box.addEventListener('keydown', ev => key(t, ev));
  }

  /**
   * The bed's plate. `now` is this planting (K.read), or null on open ground.
   * env: { C, go(id), live(x, said, at, places), held(now, change), keep(p, change, label), keepPlaces(T, at, label) }.
   * Returns { box, paint(x, places), lines(x), fits() }.
   */
  function make(env, bed, now) {
    const e = K.eng(), t = { env, bed, now, soil: e.isSoilBed(bed), cap: e.capOf(bed) || 1, box: h('div.gc-bed', { dataset: { hook: 'gc-bed' } }), pull: null, kept: null };
    if (now && t.soil && !K.readOnly()) pulls(t);
    paint(t, now);
    return { box: t.box, paint: (x, places) => paint(t, x, places), lines: x => (t.soil ? linesShown(t, x) : null), fits: () => !t.kept || t.kept.R.fits };
  }

  root.LRFCardBed = { make, rowsOf, inRoom };
})(window);

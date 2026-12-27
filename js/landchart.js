/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The land chart: a night, a week, a season or a field drawn as hills, for a figure that rises and falls along one line and helps to decide
 * something. DESIGN.md ("Charts") says when to use it; its colors and sizes are in css/parts.css.
 * An edge goes through every reading and never past the readings beside it, so a place on a hill and the figure under it always agree.
 * The drawing stretches sideways with its card. What has words in it does not: marks and figures are put in their places by fit().
 */
(function (root) {
  'use strict';
  const { h, s } = root.LRFUI;
  const WIDE = 600;   // the drawing's own width, before it is stretched
  const ROOM = 48;    // left free over the highest reading, for its mark
  const LINES = [[9, 0.28], [20, 0.19], [33, 0.12], [48, 0.07]];   // height lines: how far under the edge, how strong
  const DEEPER = [[74, 0.14], [104, 0.13], [138, 0.12], [176, 0.1], [218, 0.08], [264, 0.06]], DEEP = 300;   // more of them under the hills of a chart as high as DEEP
  // how far each light reaches, as a share of the chart's width and height; behind the hills it is air, before them it lies on the ground
  const LIGHTS = {
    hot: [{ rx: 0.34, ry: 0.75, behind: true }], sun: [{ rx: 0.3, ry: 0.7, behind: true }], none: [{ rx: 0.17, ry: 0.8, behind: true }],
    cold: [{ rx: 0.24, ry: 0.36, behind: true }, { rx: 0.24, ry: 0.44, strong: 0.7 }],
  };
  const AROUND = [-27, -32, -44, -60, -80, -104, 32, 44, 60, 80];   // how far from its reading a mark may stand, the nearest first
  const UPWARD = [...Array.from({ length: 24 }, (_, i) => -27 - 6 * i), 32, 44];   // and one that belongs over it
  let made = 0;

  /** The way through a run of points, rounded between two of them and never higher or lower than both. */
  function edge(points) {
    const last = points.length - 1, at = ([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`;
    const steep = points.slice(1).map((p, i) => (p[1] - points[i][1]) / (p[0] - points[i][0]));
    const lean = points.map((p, i) => {
      if (i === 0 || i === last) return steep[i === 0 ? 0 : last - 1];
      const [a, b] = [steep[i - 1], steep[i]];
      return a * b <= 0 ? 0 : Math.sign(a) * Math.min(Math.abs(a + b) / 2, 2.6 * Math.min(Math.abs(a), Math.abs(b)));
    });
    return at(points[0]) + points.slice(1).map((p, i) => {
      const from = points[i], third = (p[0] - from[0]) / 3;
      return `C${at([from[0] + third, from[1] + lean[i] * third])} ${at([p[0] - third, p[1] - lean[i + 1] * third])} ${at(p)}`;
    }).join('');
  }
  /** The points in runs: a reading that is missing leaves the ground open, and is never guessed. One reading alone draws nothing. */
  function runs(points) {
    const out = [[]];
    for (const p of points) {
      if (p[1] == null) out.push([]);
      else out[out.length - 1].push(p);
    }
    return out.filter(run => run.length > 1);
  }
  /** The ground goes on level to an end of the chart that is less than a step away; a hill that begins or stops farther in does so there. */
  function toEnds(points, from, to) {
    const n = points.length;
    if (n < 2) return points;
    const [a, b, y, z] = [points[0], points[1], points[n - 2], points[n - 1]];
    return [...(a[0] > from && a[0] - from <= b[0] - a[0] ? [[from, a[1]]] : []), ...points, ...(z[0] < to && to - z[0] <= z[0] - y[0] ? [[to, z[1]]] : [])];
  }
  /** How high a hill stands at x: at a reading or between two that stand side by side. Null where it has none, and nothing is drawn there. */
  function heightAt(points, x) {
    const i = points.findIndex(p => p[0] >= x), [a, b] = [points[i - 1], points[i]];
    if (!b || b[0] === x) return b ? b[1] : null;
    return !a || a[1] == null || b[1] == null ? null : a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]);
  }
  /** Hills with no color of their own are greens: pale at the back, dark in front. */
  function toned(sheets) {
    const greens = sheets.filter(q => !q.tone && !q.outline), last = greens.length - 1;
    return sheets.map(q => {
      if (q.tone || q.outline) return { ...q, look: { 'data-tone': q.outline ? 'outline' : q.tone } };
      const depth = last ? 2 * greens.indexOf(q) / last : 2;
      return { ...q, look: { 'data-tone': depth < 1 ? 'pale' : 'deep', style: { '--np-depth': `${Math.round(100 * (depth < 1 ? depth : depth - 1))}%` } } };
    });
  }

  /**
   * label   the answer the chart gives, in words, for a reader who can't see it
   * from, to, low   the ends of the line, and the foot of the scale; its top leaves room for a mark over the highest reading and over the line, unless high is given.
   *         Leave half a step free at both ends of the line, so the first and last figure have room
   * tall    how high the hills are drawn, in px
   * sheets  the hills, back to front: { points: [[x, reading or null], …], tone, outline }. No tone: greens. Tones: flower, micro, veg,
   *         water, more (water a longer run would add), dry, was, warm. outline: only its edge, for what is not decided yet
   * scale   [[reading, words with their unit], …]
   * pins    [{ x, sheet or y, figure, name, thumb, look: 'strong' or 'needs', above }]. A mark stands on its hill (the first, if none is named); one whose hill has no reading there is left out.
   *         above: straight over its reading, as far up as it must be, for a chart with room there
   * light   [{ x, kind: 'hot', 'cold', 'sun' or 'none' }];  night: [sunset, sunrise];  air: 'soil' for ground instead of sky
   * shade   [[from, to], …], every other month;  at: [from, to], the one hour, week or bed that matters;  line: { at, words, note }
   * over    [[x where it begins, words], …], the months over their weeks
   * places  [[x, words, look], …], the hours, days, weeks or months under the chart. With no room for all, every second or third is left out
   * rows    [{ sheet, name, cells: [[x, words, look], …], total, bars: [{ from, to, words, quiet }], photos: [[x, thumb, words, figure], …], rule }]
   *         look: 'strong', 'needs' or 'quiet'. sheet: the hill it reads, whose color stands before its name. rule: a line over it
   * own     what one page alone draws in the picture: (chart) → { behind, over, words, lines }. behind lies on the air, over on the hills; words are
   *         put in their places by the page, and no mark covers them; lines: [[from, to, y in px], …], which a mark keeps clear of where it can.
   *         chart: { X, Y, wide, tall, edge(points) }, the picture's own measures and the way of a hill's edge
   */
  function land({ label, from, to, low = 0, high, tall = 200, sheets, scale = [], pins = [], light = [], night, air, shade = [], at, line, over, places = [], rows = [], own }) {
    const most = Math.max(low, ...sheets.flatMap(q => q.points.map(p => p[1] ?? low)), line ? line.at : low), steps = scale.map(([y]) => y);
    high ??= Math.max(low + (most - low || 1) * tall / (tall - ROOM), ...steps.map(y => low + (y - low) * tall / (tall - 8)));
    const id = `np-land-${++made}`, X = x => (x - from) / (to - from) * WIDE, Y = y => tall - (y - low) / (high - low) * tall;
    const part = x => `${((x - from) / (to - from) * 100).toFixed(2)}%`, use = name => `url(#${id}-${name})`;
    const hills = toned(sheets), stands = (q, x) => heightAt(toEnds(q.points, from, to), x), front = hills.findLast(q => !q.outline), defs = [];
    const blur = (name, much) => defs.push(s('filter', { id: `${id}-${name}`, filterUnits: 'userSpaceOnUse', x: -20, y: -20, width: WIDE + 40, height: tall + 40 }, much));
    blur('shade', s('feDropShadow', { class: 'np-land-shade', dx: 0, dy: -1, stdDeviation: 5 }));
    blur('soft', s('feGaussianBlur', { stdDeviation: 5 }));

    const mine = { words: [], lines: [], ...(own && own({ X, Y, wide: WIDE, tall, edge: points => `M${edge(points.map(([x, y]) => [X(x), Y(y)]))}` })) };
    const stops = list => list.map(([offset, name, strong]) => s('stop', { offset, 'data-stop': name, 'stop-opacity': strong }));
    const across = y => `M0 ${Y(y).toFixed(1)}H${WIDE}`;
    const block = ([a, b], cls, fill) => s('rect', { class: cls, x: X(a), width: X(b) - X(a), height: tall, fill });
    const lamps = light.flatMap(({ x, kind }) => LIGHTS[kind].map(lamp => {
      const name = `light-${defs.length}`, lit = kind === 'cold' ? front : hills[0], much = lamp.strong || 0.95;
      defs.push(s('radialGradient', { id: `${id}-${name}`, 'data-light': kind }, stops([[0, 'light', much], [0.4, 'light', much * 0.6], [1, 'light', 0]])));
      return { behind: lamp.behind, el: s('ellipse', { cx: X(x), cy: kind === 'none' ? tall : Y(stands(lit, x) ?? low), rx: lamp.rx * WIDE, ry: lamp.ry * tall, fill: use(name) }) };
    }));
    const drawn = hills.map((q, i) => {
      const ways = runs(toEnds(q.points, from, to)).map(run => {
        const way = edge(run.map(([x, y]) => [X(x), Y(y)]));
        return { way, body: `M${X(run[0][0]).toFixed(1)} ${tall + 4}L${way}L${X(run[run.length - 1][0]).toFixed(1)} ${tall + 4}Z` };
      });
      if (q.outline) return s('g', q.look, ways.map(w => [s('path', { class: 'np-land-body', d: w.body }), s('path', { class: 'np-land-edge', d: `M${w.way}` })]));
      defs.push(s('linearGradient', { id: `${id}-hill-${i}`, x2: 0.35, y2: 1, ...q.look }, stops([[0, 'top'], [1, 'foot']])),
        s('clipPath', { id: `${id}-in-${i}` }, ways.map(w => s('path', { d: w.body }))));
      return s('g', q.look, ways.map(w => [
        s('path', { d: w.body, fill: use(`hill-${i}`), filter: use('shade') }),
        s('g', { 'clip-path': use(`in-${i}`) }, s('path', { class: 'np-land-glow', d: `M${w.way}`, filter: use('soft') }),
          [...LINES, ...(tall < DEEP ? [] : DEEPER)].map(([down, strong]) => s('path', { class: 'np-land-line', d: `M${w.way}`, transform: `translate(0 ${down})`, 'stroke-opacity': strong }))),
        s('path', { class: 'np-land-edge', d: `M${w.way}` })]));
    });
    defs.push(s('linearGradient', { id: `${id}-air`, x2: 1, y2: 1 }, stops([[0, 'air'], [1, 'far']])), s('linearGradient', { id: `${id}-at`, x2: 0, y2: 1 }, stops([[0, 'at', 0], [0.6, 'at', 0.2]])));
    if (night) {
      const [set, rise] = night, dark = f => X(set + (rise - set) * f) / WIDE;
      defs.push(s('linearGradient', { id: `${id}-night` }, stops([[0, 'dusk'], [0.15, 'early'], [0.5, 'night'], [0.8, 'early'], [1, 'dawn']].map(([f, name]) => [Math.min(1, Math.max(0, dark(f))), name]))));
    }
    const picture = s('svg', { viewBox: `0 0 ${WIDE} ${tall}`, preserveAspectRatio: 'none', role: 'img', 'aria-label': [label, ...pins.map(p => [p.name, p.figure].filter(Boolean).join(' '))].join('. ') },
      s('defs', defs), s('rect', { width: WIDE, height: tall, fill: use(night ? 'night' : 'air') }), mine.behind,
      shade.map(span => block(span, 'np-land-month')), scale.map(([y]) => s('path', { class: 'np-land-step', d: across(y) })),
      lamps.filter(l => l.behind).map(l => l.el), drawn, lamps.filter(l => !l.behind).map(l => l.el), scale.map(([y]) => s('path', { class: 'np-land-step', 'data-on': 'land', d: across(y) })), mine.over,
      line ? [s('path', { class: 'np-land-mark', d: across(line.at) }), s('path', { class: 'np-land-mark', 'data-on': 'land', d: across(line.at), 'clip-path': use(`in-${hills.indexOf(front)}`) })] : null,
      at ? block(at, null, use('at')) : null);

    // the words of a line stand where the ground under them is all one shade: on the front hill, or in the open over it
    const deep = line && front.points.filter(p => p[0] <= from + (to - from) / 4).every(p => p[1] >= line.at);
    const said = line && line.words ? h('span.np-land-said', { 'data-on': deep ? 'land' : null, style: deep ? { top: `${Y(line.at)}px` } : { bottom: `${tall - Y(line.at)}px` } }, h('b', line.words), line.note ? h('span', line.note) : null) : null;
    const stems = s('svg', { class: 'np-land-stems', 'aria-hidden': 'true' });
    const known = pins.map(p => ({ ...p, y: p.y ?? stands(sheets[p.sheet || 0], p.x) })).filter(p => p.y != null);
    const marks = known.sort((a, b) => !!b.look - !!a.look).map(p => {
      const stem = s('path', { 'data-look': p.look }), dot = s('circle', { r: 4.6, 'data-look': p.look });
      const el = h('span.np-land-pin', { 'aria-hidden': 'true', 'data-look': p.look, 'data-photo': !!p.thumb }, p.thumb ? root.LRFThumbs.el({ ...p.thumb, size: 24 }) : null, p.name ? h('span', p.name) : null, h('b', p.figure));
      stems.prepend(stem);
      stems.append(dot);
      return { el, stem, dot, above: p.above, x: X(p.x) / WIDE, y: Y(p.y) };
    });
    const view = h('div.np-land-view', { 'data-air': air, style: { height: `${tall}px` } }, picture, said, mine.words, stems, marks.map(m => m.el));

    const cell = ([x, words, look], role) => (words == null || words === '' ? null : h('span', { role, 'data-look': look, dataset: { x }, style: { left: part(x) } }, words));
    const row = ({ sheet, name, cells = [], total, bars = [], photos = [], rule }, role = 'cell') => h('div.np-land-row', { role: 'row', 'data-rule': !!rule, 'data-photos': !!photos.length },
      h('span', { role: 'rowheader' }, sheet == null ? null : h('i', hills[sheet].look), name),
      h('div', { role: 'presentation' }, cells.map(c => cell(c, role)),
        bars.map(b => h('span.np-land-bar', { role: 'cell', 'data-quiet': !!b.quiet, style: { left: part(b.from), width: `calc(${part(b.to)} - ${part(b.from)})` } }, b.words)),
        photos.map(([x, thumb, words, figure]) => cell([x, [root.LRFThumbs.el({ ...thumb, size: 28 }), h('span', words), figure ? h('small', figure) : null]], 'cell'))),
      total ? h('b', { role: 'cell' }, total) : null);
    const lines = [over ? h('div.np-land-row', { role: 'row' }, h('span', { role: 'rowheader' }), h('div', { role: 'presentation' }, over.map(([x, words]) => h('b', { role: 'columnheader', style: { left: part(x) } }, words)))) : null,
      places.length ? row({ cells: places }, 'columnheader') : null, rows.map((r, i) => row({ ...r, rule: r.rule || !i }))].flat().filter(Boolean);
    for (const [i, l] of lines.entries()) l.style.gridRow = i + 1;   // each on its own line, so the pale band can lie behind them all
    const el = h('div.np-land', h('div.np-land-scale', { 'aria-hidden': 'true' }, scale.map(([y, words]) => h('span', { style: { top: `${Y(y)}px` } }, words))), view,
      lines.length ? h('div.np-land-rows', { role: 'table', 'aria-label': label }, at ? h('div.np-land-at', { role: 'presentation', style: { gridRow: `1 / span ${lines.length}` } }, h('i', { style: { left: part((at[0] + at[1]) / 2), width: `calc(${part(at[1])} - ${part(at[0])})` } })) : null, lines) : null);

    const watch = new ResizeObserver(() => {
      const wide = view.clientWidth;
      if (!wide) return;
      fit(wide, tall, marks, [said, ...mine.words].filter(Boolean), mine.lines.map(([a, b, y]) => [X(a) / WIDE * wide, X(b) / WIDE * wide, y]));
      thin(lines, wide, places.map(p => p[0]), at, x => (x - from) / (to - from));
    });
    for (const it of [view, ...marks.map(m => m.el)]) watch.observe(it);   // a mark grows when its typeface or its photo arrives
    return el;
  }

  /**
   * Puts every mark near its reading, over it if there is room, clear of the other marks, of their readings and of the words in the chart.
   * The ones with a look go first. A mark with no clear place is left out: its figure stands in the rows.
   */
  function fit(wide, tall, marks, words, lines) {
    const taken = words.map(el => [el.offsetLeft, el.offsetTop, el.offsetLeft + el.offsetWidth, el.offsetTop + el.offsetHeight]);
    const spots = marks.map(m => [m.x * wide, m.y]);
    marks.forEach((m, i) => {
      const [x, y] = spots[i], half = m.el.offsetWidth / 2, up = m.el.offsetHeight / 2;
      let best = null;
      for (const down of m.above ? UPWARD : AROUND) for (const side of [0, -0.6, 0.6, -1.2, 1.2]) {
        const cx = Math.min(wide - half - 6, Math.max(half + 6, x + side * half)), cy = y + down;
        if (cy < up + 4 || cy > tall - up - 4) continue;
        const box = [cx - half, cy - up, cx + half, cy + up];
        const over = taken.some(t => box[0] < t[2] + 6 && box[2] > t[0] - 6 && box[1] < t[3] + 6 && box[3] > t[1] - 6);
        const hidden = spots.filter(([a, b], j) => (a > box[0] - 5 && a < box[2] + 5 && b > box[1] - 5 && b < box[3] + 5)
          || (j !== i && Math.abs(a - x) < 8 && (b - y) * (b - cy) < 0)).length;   // under the mark, or under its stem
        if (over) continue;
        const crossed = lines.filter(([a, b, at]) => b > box[0] && a < box[2] && at > box[1] - 3 && at < box[3] + 3).length;
        const cost = Math.abs(down) + Math.abs(cx - x) * (m.above ? 3 : 0.6) + (down > 0 ? (m.above ? 200 : 24) : 0) + hidden * 400 + crossed * 40;
        if (!best || cost < best.cost) best = { cost, cx, cy, box };
      }
      for (const it of [m.el, m.stem, m.dot]) it.toggleAttribute('data-out', !best);
      if (!best) return;
      taken.push(best.box);
      Object.assign(m.el.style, { left: `${best.cx - half}px`, top: `${best.cy - up}px` });
      m.stem.setAttribute('d', `M${x} ${y}L${Math.min(best.cx + half - 14, Math.max(best.cx - half + 14, x))} ${best.cy}`);
      m.dot.setAttribute('cx', x);
      m.dot.setAttribute('cy', y);
    });
  }
  /** Where the figures under the chart would touch, only every second or third place keeps its own; the one that matters always does. */
  function thin(rows, wide, places, at, share) {
    const lines = rows.map(row => [...row.querySelectorAll('[data-x]')].map(el => {
      const spot = share(Number(el.dataset.x)) * wide, half = el.offsetWidth / 2;
      return { el, spot, half, x: Math.min(spot, wide - half), i: places.indexOf(Number(el.dataset.x)) };   // the last word under a narrow chart ends where the chart does
    }).filter(c => c.i >= 0));
    const keep = at ? Math.max(0, places.findIndex(x => x >= at[0] && x <= at[1])) : 0, stays = (c, every) => (c.i - keep) % every === 0;
    let every = 1;
    const touch = line => line.filter(c => stays(c, every)).some((c, j, list) => j && c.x - c.half < list[j - 1].x + list[j - 1].half + 4);
    while (every < places.length && lines.some(touch)) every++;
    for (const c of lines.flat()) {
      c.el.toggleAttribute('data-out', !stays(c, every));
      c.el.style.marginLeft = `${c.x - c.spot}px`;
    }
  }

  root.LRFParts.land = land;
})(window);

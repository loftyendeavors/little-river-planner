/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/**
 * The trays a day's sowings fill, on paper and in small. The sowing report prints the day on screen, or each sowing day of the week, on
 * letter paper in ink: each day starts a sheet with its list to get ready, then its trays two to a row, every sheet with the report's
 * head and its page number. The small trays stand wherever a sowing is shown (Tasks, the planting card, the week's sheet) and open its
 * tray on the Nursery's This week, which draws them large (js/nurseryweek.js). Nothing is stored for it: the lines are Tasks' own
 * (js/sowview.js), the trays and the labels' places are worked out in js/traymap.js, the mix and the bag are the Nursery's Supplies figures.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, TM = root.LRFTrayMap;
  const { h, s, num, clear } = UI;
  const $ = UI.$;
  const plural = (n, one, many) => `${num(n)} ${n === 1 ? one : many || one + 's'}`;

  // ── the day's figures, worked out once per plan state, per Features view and per day: what is left of a set takes fresh trays the next morning ──
  // With Towers or Crates and containers off (#355) a line Tasks does not draw is not drawn here, counted or printed either.
  const cache = new WeakMap();
  function model() {
    const eng = App.state.engine;
    const view = App.shows();
    const now = App.today();
    const kept = cache.get(eng);
    if (kept && kept.view === view && kept.now === now) return kept;
    const Sow = root.LRFSowView;
    const all = Sow.figures().list.filter(l => TM.inTrays(l) && Sow.seen(l));
    const out = { view, now, all, days: TM.days(all), byDay: new Map(), byKey: new Map(all.map(l => [l.key, l])) };
    cache.set(eng, out);
    return out;
  }
  // Varieties of one crop are told apart by shades of the crop's own colour: the hue stays the crop's (DESIGN.md, Colour).
  const SHADES = [null, ['#ffffff', 32], ['#13241c', 24], ['#ffffff', 54], ['#13241c', 40], ['#ffffff', 18]];
  function dayModel(m, day) {
    if (m.byDay.has(day)) return m.byDay.get(day);
    const eng = App.state.engine, lines = m.all.filter(l => l.date === day), { trays, rest } = TM.dayTrays(lines);
    const own = (App.state.plan.lrfNext || {}).supplies || null, N = root.LRFNursery;
    const mat = TM.materials(lines, id => (N ? N.mixEach(own, id) : null), own && +own.bagCuFt > 0 ? +own.bagCuFt : N ? N.BAG_CUFT : 0);
    const colour = new Map(), perCrop = new Map();
    for (const l of lines) {
      const base = eng.cropColor(l.crop) || '#8fa69a', id = l.crop ? l.crop.id : '', i = perCrop.get(id) || 0, shade = SHADES[i % SHADES.length];
      perCrop.set(id, i + 1);
      colour.set(l.key, shade ? `color-mix(in srgb, ${base} ${100 - shade[1]}%, ${shade[0]})` : base);
    }
    const out = { day, lines, trays, rest, mat, colour, total: lines.length, done: lines.filter(l => l.state === 'done').length, cells: trays.reduce((n, t) => n + t.parts.reduce((k, p) => k + p.cells, 0), 0) };
    m.byDay.set(day, out);
    return out;
  }
  const amountText = (amount, unit) => (unit === 'g' ? `${num(amount, amount < 10 ? 1 : 0)} g` : plural(Math.round(amount), 'seed'));
  const sizeName = t => (t.wool ? `${num(t.cells)}-cell sheet` : `${num(t.cells)}-cell tray`);
  const rowsText = p => (p.from === p.to ? `Row ${p.from}` : `Rows ${p.from}–${p.to}`);
  const trayWord = t => (t.wool ? 'sheet' : 'tray');
  /** Which of the trays its sowings fill a tray is, numbered as the list numbers them: "sheet 2 of 4", or "1 tray". */
  const trayNumber = t => (t.of > 1 ? `${trayWord(t)} ${t.at} of ${t.of}` : `1 ${trayWord(t)}`);
  const runsOn = (t, p) => [p.before ? `continued from ${trayWord(t)} ${t.at - 1}` : '', p.after ? `continues on ${trayWord(t)} ${t.at + 1}` : ''].filter(Boolean).join(', ');
  const cap = text => text.charAt(0).toUpperCase() + text.slice(1);

  // ── one tray, drawn to its own grid ──
  /**
   * A 10 × 20 tray is the same outside whatever its cells, so the cells change size. Ink on white, varieties told apart by tone
   * and a hatch. Each variety's rows stand a little apart, with a rule between.
   */
  function drawTray(t, o) {
    const P = o.inner / t.cols, rim = o.rim, numW = o.numW, capH = o.capH, G = o.gap;
    const spans = [];
    let cursor = 1;
    t.parts.forEach((p, pi) => {
      if (p.from > cursor) spans.push({ part: null, pi: -1, from: cursor, to: p.from - 1 });
      spans.push({ part: p, pi, from: p.from, to: p.to });
      cursor = p.to + 1;
    });
    if (cursor <= t.rows) spans.push({ part: null, pi: -1, from: cursor, to: t.rows });
    const nb = spans.length;
    const bodyH = t.rows * P + Math.max(0, nb - 1) * G;
    const bandOf = row => {
      const i = spans.findIndex(sp => row >= sp.from && row <= sp.to);
      return i < 0 ? Math.max(0, nb - 1) : i;
    };
    const w = numW + o.inner + rim * 2 + o.gutter, height = capH + bodyH + rim * 2, x0 = numW + rim, y0 = capH + rim, ink = '#111111', fs = o.numFont;
    const svg = s('svg.tm-svg', { width: w, height, viewBox: `0 0 ${w} ${height}`, role: 'img', 'aria-label': `${sizeName(t)}, ${t.rows} rows of ${t.cols}: ${t.parts.map(p => `${p.name}, ${rowsText(p).toLowerCase()}`).join('; ')}` });
    svg.append(s('text', { x: x0 + o.inner / 2, y: capH - 5, 'text-anchor': 'middle', 'font-size': fs, fill: ink }, 'Stake end'));
    const hatch = 'tmh' + Math.random().toString(36).slice(2, 8);
    svg.append(s('defs', s('pattern', { id: hatch, width: 4, height: 4, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, s('rect', { width: 4, height: 4, fill: '#ffffff' }), s('line', { x1: 0, y1: 0, x2: 0, y2: 4, stroke: '#111111', 'stroke-width': 1.6 }))));
    svg.append(s('rect', { x: numW + 0.75, y: capH + 0.75, width: o.inner + rim * 2 - 1.5, height: bodyH + rim * 2 - 1.5, rx: 8, fill: '#ffffff', stroke: '#111111', 'stroke-width': 1.5 }));
    const pad = Math.max(1, P * 0.08), c = P - pad * 2, r4 = Math.min(4, c * 0.22), TONES = ['#ffffff', '#cfcfcf', '#9a9a9a', `url(#${hatch})`];
    const cell = (g, row, col, part, pi) => {
      const x = x0 + col * P, y = y0 + (row - 1) * P + bandOf(row) * G;
      g.append(s('rect', { x: x + pad, y: y + pad, width: c, height: c, rx: r4, fill: part ? TONES[pi % 4] : '#ffffff', stroke: part ? '#111111' : '#999999', 'stroke-width': part ? 0.8 : 0.6, 'stroke-dasharray': part ? null : '2 2' }));
    };
    const bands = [];
    spans.forEach((sp, si) => {
      const g = s('g');
      for (let row = sp.from; row <= sp.to; row++) {
        for (let col = 0; col < t.cols; col++) cell(g, row, col, sp.part, sp.pi);
      }
      svg.append(g);
      bands.push({ part: sp.part, from: sp.from, to: sp.to, top: y0 + (sp.from - 1) * P + si * G, bottom: y0 + sp.to * P + si * G, g });
    });
    // where one variety ends and the next begins
    bands.forEach((b, i) => { if (i < bands.length - 1) svg.append(s('line', { x1: numW, x2: numW + o.inner + rim * 2, y1: b.bottom + G / 2, y2: b.bottom + G / 2, stroke: '#111111', 'stroke-width': 1.25 })); });
    // row numbers: every row where they fit, else the first, every fifth and the last
    const every = P >= fs * 1.05;
    for (let row = 1; row <= t.rows; row++) {
      if (!every && !(row === 1 || row % 5 === 0 || (row === t.rows && t.rows % 5 > 1))) continue;
      svg.append(s('text', { x: numW - 6, y: y0 + (row - 1) * P + bandOf(row) * G + P / 2 + fs * 0.35, 'text-anchor': 'end', 'font-size': fs, fill: ink }, String(row)));
    }
    return { svg, bands, width: w, height, edge: numW + o.inner + rim * 2, gutter: o.gutter };
  }
  /** A bracket down each variety's rows and a line to its label, in the gutter between the tray and the labels. */
  function leaders(d, items, o) {
    items.forEach((it, i) => {
      const b = d.bands[i], x = d.edge + o.off, lm = it.top + it.a, bm = (b.top + b.bottom) / 2, end = d.edge + d.gutter - o.end;
      d.svg.append(s('path', { d: `M${x - 3} ${b.top + o.inset}H${x}V${b.bottom - o.inset}H${x - 3}`, fill: 'none', stroke: b.part ? '#111111' : '#999999', 'stroke-width': b.part ? 1 : 0.75, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
      if (!b.part) return;
      const mx = x + (end - x) * 0.5, dy = lm - bm, r = Math.max(0, Math.min(5, Math.abs(dy) / 2, (end - x) / 2 - 1)), sg = dy < 0 ? -1 : 1;
      d.svg.append(s('path', { d: Math.abs(dy) < 1 ? `M${x} ${bm}H${end}` : `M${x} ${bm}H${mx - r}Q${mx} ${bm} ${mx} ${bm + sg * r}V${lm - sg * r}Q${mx} ${lm} ${mx + r} ${lm}H${end}`, fill: 'none', stroke: '#111111', 'stroke-width': 0.75, 'stroke-linecap': 'round' }));
    });
  }

  /** A live sowing's tray: whole trays of one crop, every cell sown, so one is drawn for all of them. Null where it is not sown in cells of a known grid. */
  function liveTray(line) {
    const how = App.state.engine.liveSow(line.crop);
    if (line.kind !== 'live' || how.how !== 'cells') return null;
    const grid = root.LRFSowing.DEFAULTS.find(t => t.cells === how.cells && t.rows > 1);
    if (!grid) return null;
    const state = line.skipped ? 'skipped' : line.state === 'done' ? 'done' : 'open';
    const part = { key: line.key, line, name: line.name, crop: line.crop.name, from: 1, to: grid.rows, cells: grid.cells, state };
    return { n: 1, cells: grid.cells, rows: grid.rows, cols: grid.columns, crops: [line.crop.name], parts: [part], emptyFrom: null, same: Math.ceil(line.trays - 1e-9), perCell: how.perCell };
  }
  const liveColour = line => new Map([[line.key, App.state.engine.cropColor(line.crop) || '#8fa69a']]);
  const countWord = (amount, unit) => (unit === 'g' ? amountText(amount, unit) : num(Math.round(amount)));
  function partSeedText(p) {
    if (!p) return '';
    if (p.partial) {
      const bits = [];
      if (p.doneAmount > 0) bits.push(`${countWord(p.doneAmount, p.unit)} done`);
      if (p.skippedAmount > 0) bits.push(`${countWord(p.skippedAmount, p.unit)} skipped`);
      if (p.openAmount > 0) bits.push(`${countWord(p.openAmount, p.unit)} left`);
      if (bits.length) return bits.join(' · ');
    }
    if (p.state === 'done' && p.doneAmount > 0 && p.doneAmount < p.amount) {
      return amountText(p.doneAmount, p.unit);
    }
    return p.amount > 0 ? amountText(p.amount, p.unit) : '';
  }
  function lineSeedText(l) {
    if (!l || !(l.amount > 0)) return '';
    return partSeedText({
      partial: l.state === 'part',
      state: l.skipped ? 'skipped' : l.state === 'done' ? 'done' : 'open',
      amount: l.amount,
      doneAmount: l.doneAmount || 0,
      openAmount: l.openAmount != null ? l.openAmount : l.amount,
      skippedAmount: l.skippedAmount || 0,
      unit: l.unit || 'seeds',
    });
  }
  /** The way in from anywhere: the Nursery's This week with the tray of a sowing beside the list. Tasks' own week is kept; from elsewhere, the week of the sowing, or this week while it is late. */
  function open(line) {
    // the week on screen stays while it holds that day, or is this week and the day is late
    const week = iso => root.LRFTrays.monday(iso), now = week(App.today()), at = week(line.date), shown = root.LRFSowView.where().week;
    const listed = ['sow', 'trays'].includes(App.state.view) && (shown === at || (shown === now && line.date < App.today()));
    root.LRFSowView.place(null, listed ? shown : at < now && line.state !== 'done' ? now : at);
    root.LRFNurseryWeek.pick(line.key);
    root.LRFTraysView.open('week');
  }

  // ── the same trays wherever a sowing is shown: Tasks' rows, the planting card, the week's sheet ──
  /** The trays one sowing fills on its day, with that day's colours; null where it is not drawn (pots, part rows, live trays, the ground). */
  function traysOf(key) {
    const m = model(), line = m.byKey.get(key);
    if (!line) return null;
    const dm = dayModel(m, line.date), trays = dm.trays.filter(t => t.parts.some(p => p.key === key));
    return trays.length ? { dm, trays } : null;
  }
  /**
   * One tray as a small picture: every sowing's rows in its colour as the tray map draws them, sown rows solid. With `key`, that
   * sowing's rows stand out and the others are faint. On paper, ink: that sowing's rows black, the others grey, empty rows white.
   */
  function miniTray(t, dm, key, o) {
    const W = o.print ? 10 : 20, H = o.print ? 18 : 36, pad = o.print ? 1.5 : 2.5, inner = H - pad * 2;
    const svg = s('svg.tm-mini-svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true' });
    svg.append(s('rect', o.print ? { x: 0.4, y: 0.4, width: W - 0.8, height: H - 0.8, rx: 2, fill: '#ffffff', stroke: '#111111', 'stroke-width': 0.8 } : { width: W, height: H, rx: 3, fill: '#2e3d35' }));
    for (const p of t.parts) {
      const mine = !key || p.key === key;
      const r = s('rect', { x: pad, y: pad + (p.from - 1) * inner / t.rows + 0.3, width: W - pad * 2, height: Math.max(0.8, (p.to - p.from + 1) * inner / t.rows - 0.6), rx: 1 });
      if (o.print) r.setAttribute('fill', mine ? '#111111' : '#bdbdbd');
      else {
        r.style.fill = dm.colour.get(p.key);
        r.setAttribute('fill-opacity', !mine ? 0.3 : p.state === 'done' ? 1 : 0.8);
      }
      svg.append(r);
    }
    return svg;
  }
  // on a phone's rows a small tray is a picture, never a key: it is far under 48
  const onPhone = () => document.body.classList.contains('phone');
  const whereText = (key, trays) => trays.map(t => { const p = t.parts.find(x => x.key === key); return `${cap(trayWord(t))} ${t.at}, ${rowsText(p).toLowerCase()}`; }).join('; ');
  /**
   * The trays one sowing fills, as small pictures: a button to its tray in the Nursery. `still` draws them with no button (a
   * phone), `print` in ink for paper, `words` with "Tray 2, rows 3–5" beside.
   */
  function lineTrays(key, o = {}) {
    const f = TM && traysOf(key);
    if (!f) return o.live ? livePics(key) : null;
    const { dm, trays } = f, said = whereText(key, trays), pics = trays.map(t => miniTray(t, dm, key, o));
    const words = o.words ? h('span.tm-mini-words', said) : null;
    if (o.print) return h('span.tm-mini.print', pics);
    if (o.still || onPhone()) return h('span.tm-mini', { role: 'img', 'aria-label': said, title: said }, pics, words);
    return h('button.tm-mini', { type: 'button', dataset: { hook: 'tray-mini' }, title: `${said}: show its tray map`, 'aria-label': `${said}. Show its tray map`,
      onclick: e => { e.stopPropagation(); open(root.LRFSowView.figures().list.find(l => l.key === key)); } }, pics, words);
  }
  /** One tray with its cells, light, to be read at a glance: every sowing's cells in its colour, the empty ones pale. */
  function cellTray(t, dm) {
    const w = t.cols * 10 + 6, l = t.rows * 10 + 6, svg = s('svg', { viewBox: `0 0 ${w} ${l}`, 'aria-hidden': 'true' }, s('rect', { x: 0.5, y: 0.5, width: w - 1, height: l - 1, rx: 6, fill: '#ffffff', stroke: '#c5d1c9' }));
    const cells = (from, to) => Array.from({ length: (to - from + 1) * t.cols }, (_, i) => `M${4 + (i % t.cols) * 10} ${4 + (from - 1 + Math.floor(i / t.cols)) * 10}h8v8h-8z`).join('');
    svg.append(s('path', { d: cells(1, t.rows), fill: '#e6ece8' }));
    for (const p of t.parts) {
      const path = s('path', { d: cells(p.from, p.to) });
      path.style.fill = dm.colour.get(p.key);
      svg.append(path);
    }
    return svg;
  }
  /** The trays several sowings fill, each once, the first `most` as small pictures; null where none is drawn (pots, the ground). */
  function traysFor(keys, most) {
    const m = TM && model(), pics = [], sizes = new Set();
    let n = 0, sheets = true, way = null;
    if (!m) return null;
    const take = (t, dm, count, to) => {
      for (let i = 0; i < count && pics.length < most; i++) pics.push(cellTray(t, dm));
      n += count;
      sizes.add(t.cells);
      sheets = sheets && !!t.wool;
      way = way || to;
    };
    const lines = keys.map(k => m.byKey.get(k) || root.LRFSowView.figures().list.find(l => l.key === k)).filter(Boolean);
    for (const date of new Set(lines.filter(l => m.byKey.has(l.key)).map(l => l.date))) {
      const dm = dayModel(m, date);
      dm.trays.forEach(t => t.parts.some(p => keys.includes(p.key)) && take(t, dm, 1, () => open(t.parts.find(p => keys.includes(p.key)).line)));
    }
    for (const line of lines) {
      const t = line.kind === 'live' && liveTray(line);
      if (t) take(t, { colour: liveColour(line) }, t.same, () => open(line));
    }
    return n ? { n, pics, sheets, cells: sizes.size === 1 ? [...sizes][0] : 0, open: way } : null;
  }
  /** A live sowing's trays as small pictures, all alike; past six, one and their number in words beside it. */
  function livePics(key) {
    const line = root.LRFSowView.figures().list.find(l => l.key === key), t = line && liveTray(line);
    if (!t) return null;
    const dm = { colour: liveColour(line) }, pics = Array.from({ length: t.same > 6 ? 1 : t.same }, () => miniTray(t, dm, key, {}));
    return h('button.tm-mini', { type: 'button', dataset: { hook: 'tray-mini' }, title: 'Show its tray map', 'aria-label': `${plural(t.same, 'tray')} of ${num(t.cells)} cells. Show its tray map`, onclick: e => { e.stopPropagation(); open(line); } }, pics);
  }
  /** The trays a planting is sown in (the planting card): its sowing's line, found by the planting. */
  function plantingTrays(plantingId, o = {}) {
    if (!TM) return null;
    const line = model().all.find(l => l.members && l.members.some(x => x.p && x.p.id === plantingId));
    return line ? lineTrays(line.key, { words: true, ...o }) : null;
  }

  // ── the report: sheets of 7.5 × 9.9 in, each filled until the next row of trays would not fit ──
  const box = (done) => {
    if (!done) return h('span.tm-box');
    const mark = s('svg', { viewBox: '0 0 12 12', width: '100%', height: '100%', 'aria-hidden': 'true' },
      s('path', { d: 'M2.2 6.4l2.6 2.6 5-5.8', fill: 'none', stroke: '#111111', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
    return h('span.tm-box.done', { style: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center' } }, mark);
  };
  /** One day's sheets, put into `into` without their page numbers: [{ body, right }]. */
  function daySheets(into, dm) {
    const date = E.s2d(dm.day).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }), sheets = [], m = dm.mat;
    const newSheet = () => {
      const right = h('div.tm-p-right'), body = h('div.tm-p-body');
      into.append(h('div.tm-paper', h('div.tm-sheet', h('div.tm-p-head', h('div', h('div.tm-p-title', 'Sowing report'), h('div.tm-p-sub', date)), right), body)));
      const sheet = { body, right }; sheets.push(sheet); return sheet;
    };
    const fits = sh => sh.body.scrollHeight <= sh.body.clientHeight + 0.5;
    let sh = newSheet();
    const line = (n, word) => h('div.tm-p-line', box(), h('b', num(n)), word);
    const mixNote = [
      m.mix > 0 ? `${num(m.mix, 1)} cu ft for ${plural(m.trays, 'tray')}, from ${num(m.bag, 1)} cu ft bags` : '',
      m.mixUnsaid ? `no figure for ${plural(m.mixUnsaid, 'tray')}: say it under Supplies` : ''
    ].filter(Boolean).join(' · ');
    sh.body.append(h('div.tm-p-prep', h('div.tm-p-h', 'Get ready'), h('div.tm-p-grid',
      h('div', h('div.tm-p-lab', 'Trays'), m.sizes.length ? m.sizes.map(z => line(z.n, `× ${num(z.cells)}-cell${z.wool ? ' sheet' : ''}`)) : h('div.tm-p-note', 'None')),
      h('div', h('div.tm-p-lab', 'Potting mix'), m.bags ? line(m.bags, m.bags === 1 ? 'bag' : 'bags') : null, h('div.tm-p-note', mixNote || 'None')),
      h('div', h('div.tm-p-lab', `Seed · ${plural(m.seeds.length, 'variety', 'varieties')}`), h('div.tm-p-seeds' + (m.seeds.length > 12 ? '.three' : ''), m.seeds.map(x => h('div.tm-p-seed', box(), h('span', x.name), h('b', amountText(x.amount, x.unit)))))))));
    const block = t => {
      const body = h('div.tm-p-tbody');
      return { t, body, el: h('div.tm-p-tray', h('div.tm-p-thead', h('span.tm-p-size', sizeName(t)), h('span.tm-p-small', `${t.rows} rows of ${t.cols}`), h('span.tm-p-small', cap(trayNumber(t)))), h('div.tm-p-tsub', (t.wool ? 'Rockwool · ' : '') + t.crops.join(' and ')), body) };
    };
    const finish = b => {   // drawn once it is in the sheet, so its labels can be measured
      const t = b.t, dr = drawTray(t, { inner: 120, rim: 8, numW: 18, capH: 13, gap: 8, gutter: 26, numFont: 9 }), labels = h('div.tm-p-labels');
      labels.style.height = dr.height + 'px'; b.body.append(dr.svg, labels);
      const items = dr.bands.map(band => {
        const p = band.part;
        const note = p ? runsOn(t, p) : '';
        const skipped = p && p.state === 'skipped';
        const done = p && p.state === 'done';
        const stateNote = skipped ? 'Skipped' : done ? 'Sown' : '';
        const seedText = p ? partSeedText(p) : '';
        const row = p ? h('div.tm-p-v' + (skipped ? '.none' : ''), skipped ? null : box(done), h('div',
          h('div.tm-p-vn', p.name),
          h('div.tm-p-vd', `${rowsText(p)} · ${plural(p.cells, 'cell')}${stateNote ? ' · ' + stateNote : ''}`),
          seedText ? h('div.tm-p-vd', seedText) : null,
          note ? h('div.tm-p-vd.note', cap(note)) : null))
          : h('div.tm-p-v.none', h('div.tm-p-vd', `${band.from === band.to ? 'Row ' + band.from : `Rows ${band.from}–${band.to}`} empty`));
        labels.append(row);
        const bx = row.querySelector('.tm-box');
        return { el: row, mid: (band.top + band.bottom) / 2, h: row.offsetHeight, a: bx ? bx.offsetTop + bx.offsetHeight / 2 : row.offsetHeight / 2 };
      });
      TM.place(items, dr.height, 5);
      const needH = Math.max(dr.height, ...items.map(it => Math.ceil(it.top + it.h)));
      if (needH > dr.height) {
        labels.style.height = needH + 'px';
        dr.svg.setAttribute('height', String(needH));
        dr.svg.setAttribute('viewBox', `0 0 ${dr.width} ${needH}`);
      }
      for (const it of items) it.el.style.top = it.top + 'px';
      leaders(dr, items, { off: 6, end: 3, inset: 1 });
    };
    for (let i = 0; i < dm.trays.length; i += 2) {
      const blocks = [block(dm.trays[i])]; if (dm.trays[i + 1]) blocks.push(block(dm.trays[i + 1]));
      const row = h('div.tm-p-row', blocks.map(b => b.el));
      sh.body.append(row); blocks.forEach(finish);
      if (!fits(sh) && sh.body.children.length > 1) { row.remove(); sh = newSheet(); sh.body.append(row); }
    }
    if (dm.rest.length) {
      const also = h('div.tm-p-also', h('div.tm-p-h', 'Also sown this day'), dm.rest.map(l => {
        const restCells = l.state === 'part' && l.openCells != null ? l.openCells : l.batch ? l.batch.cells : 0;
        const restSeed = lineSeedText(l);
        return h('div.tm-p-seed',
          l.skipped ? null : box(l.state === 'done'),
          h('span', `${l.name}${l.batch && l.batch.medium === 'pots' ? ' · ' + plural(restCells, 'pot') : l.batch ? ' · ' + plural(restCells, 'cell') : ''}${l.skipped ? ' · skipped' : l.state === 'done' ? ' · sown' : ''}`),
          restSeed ? h('b', restSeed) : null);
      }));
      sh.body.append(also); if (!fits(sh)) { also.remove(); sh = newSheet(); sh.body.append(also); }
    }
    const blank = () => h('i');
    const sign = h('div.tm-p-sign', h('span', 'Sown by'), blank(), h('span', 'Date'), blank(), h('span', 'Notes'), h('i.wide'));
    sign.style.marginTop = '12px'; sh.body.append(sign);
    if (!fits(sh)) {   // never a sheet with the sign-off alone: the last block goes over with it
      sign.remove();
      const last = sh.body.lastElementChild;
      const many = sh.body.children.length > 1;
      sh = newSheet();
      if (last && many) sh.body.append(last);
      sh.body.append(sign);
    }
    sign.style.marginTop = '';
    return sheets;
  }
  /** The days given, each starting a sheet of its own, numbered as one report; gives back the number of sheets. */
  function report(into, days) {
    const farm = String(((App.state.plan.settings || {}).farm) || '').trim();
    const sheets = days.flatMap(dm => daySheets(into, dm));
    sheets.forEach((x, i) => x.right.append(farm, farm ? h('br') : null, `Page ${i + 1} of ${sheets.length}`));
    return sheets.length;
  }
  /** The report of these days put into #printSheet, ready to print; gives back its number of sheets (0 where none has a tray sowing). */
  function prepare(...asked) {
    const m = model(), days = m.days.filter(d => asked.includes(d));
    if (!days.length) return 0;
    let host = $('printSheet');
    if (!host) { host = h('div', { id: 'printSheet' }); document.body.append(host); }
    const measure = h('div.tm-report.tm-measure'); document.body.append(measure);   // laid out off the page: #printSheet is not shown until it prints
    const n = report(measure, days.map(d => dayModel(m, d)));
    measure.classList.remove('tm-measure'); clear(host); host.append(measure);
    return n;
  }
  function printDays(days) {
    if (!prepare(...days)) return;
    document.body.classList.add('printing', 'print-traymap');
    const done = () => { document.body.classList.remove('printing', 'print-traymap'); root.removeEventListener('afterprint', done); };
    root.addEventListener('afterprint', done);
    try { root.print(); } catch (_) { UI.toast('Printing is not available in this view.'); }
    setTimeout(done, 1500);
  }

  /** The sowing days of the day or week on screen, which "Trays drawn" prints. */
  function daysShown() {
    const { day, week } = root.LRFSowView.where();
    return model().days.filter(d => (day ? d === day : root.LRFTrays.monday(d) === week));
  }

  root.LRFTrayMapView = { open, prepare, daysShown, printDays, lineTrays, traysFor, plantingTrays, liveTray, dayTrays: day => dayModel(model(), day).trays };
})(window);

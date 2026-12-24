/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/**
 * The tray map on the page and on paper. Beside the jobs on the Nursery's Week page it draws the tray of the sowing picked, to its
 * own grid with every variety's rows, each row with a tick that records the sowing as its row in the list does; and above it what
 * the sowings on screen take (trays by size, potting mix, seed). "Print sowing report", at the head of the page, prints the day on
 * screen, or each sowing day of the week, on letter paper in ink: each day starts a sheet with its list to get ready, then its trays
 * two to a row, every sheet with the report's head and its page number. Nothing is
 * stored for it: the lines are Tasks' own (js/sowview.js), the trays and the labels' places are worked out in js/traymap.js, the
 * mix and the bag are the Nursery's Supplies figures.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, TM = root.LRFTrayMap;
  const { h, s, num, clear } = UI;
  const $ = UI.$;
  // the tray drawn: one of a day's shared trays (`cur` of `day`), or a live sowing's whole tray (`live`, its key)
  const ui = { day: null, cur: 0, live: null };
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
  /** The day shown: the one asked for while it still has a sowing, else the next day with one, else the last. */
  function dayOf(m) {
    if (ui.day && m.days.includes(ui.day)) return ui.day;
    const now = App.today();
    return m.days.find(d => d >= now) || m.days[m.days.length - 1] || null;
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
   * A 10 × 20 tray is the same outside whatever its cells, so the cells change size. On the page: dark plastic, each variety's
   * rows in its colour, the cells of a recorded sowing solid with a seed. On paper: ink on white, varieties told apart by tone
   * and a hatch. Each variety's rows stand a little apart, with a rule between.
   */
  function drawTray(t, o) {
    const print = o.print, P = o.inner / t.cols, rim = o.rim, numW = o.numW, capH = o.capH, G = o.gap;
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
    const w = numW + o.inner + rim * 2 + o.gutter, height = capH + bodyH + rim * 2, x0 = numW + rim, y0 = capH + rim, ink = print ? '#111111' : '#586a60', fs = o.numFont;
    const svg = s('svg.tm-svg', { width: w, height, viewBox: `0 0 ${w} ${height}`, role: 'img', 'aria-label': `${sizeName(t)}, ${t.rows} rows of ${t.cols}: ${t.parts.map(p => `${p.name}, ${rowsText(p).toLowerCase()}`).join('; ')}` });
    svg.append(s('text', { x: x0 + o.inner / 2, y: capH - 5, 'text-anchor': 'middle', 'font-size': fs, fill: ink }, 'Stake end'));
    const hatch = 'tmh' + Math.random().toString(36).slice(2, 8);
    if (print) {
      svg.append(s('defs', s('pattern', { id: hatch, width: 4, height: 4, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, s('rect', { width: 4, height: 4, fill: '#ffffff' }), s('line', { x1: 0, y1: 0, x2: 0, y2: 4, stroke: '#111111', 'stroke-width': 1.6 }))));
      svg.append(s('rect', { x: numW + 0.75, y: capH + 0.75, width: o.inner + rim * 2 - 1.5, height: bodyH + rim * 2 - 1.5, rx: 8, fill: '#ffffff', stroke: '#111111', 'stroke-width': 1.5 }));
    } else {
      svg.append(s('rect', { x: numW, y: capH, width: o.inner + rim * 2, height: bodyH + rim * 2, rx: 12, fill: '#2e3d35' }),
        s('rect', { x: numW + 1, y: capH + 1, width: o.inner + rim * 2 - 2, height: bodyH + rim * 2 - 2, rx: 11, fill: 'none', stroke: '#4b5d53' }),
        s('rect', { x: numW + 6, y: capH + 6, width: o.inner + rim * 2 - 12, height: bodyH + rim * 2 - 12, rx: 8, fill: '#1d2923' }));
    }
    const pad = print ? Math.max(1, P * 0.08) : 2, c = P - pad * 2, r4 = Math.min(4, c * 0.22), hole = c * 0.44, ho = (P - hole) / 2, TONES = ['#ffffff', '#cfcfcf', '#9a9a9a', `url(#${hatch})`];
    const cell = (g, row, col, part, pi) => {
      const x = x0 + col * P, y = y0 + (row - 1) * P + bandOf(row) * G;
      if (print) { g.append(s('rect', { x: x + pad, y: y + pad, width: c, height: c, rx: r4, fill: part ? TONES[pi % 4] : '#ffffff', stroke: part ? '#111111' : '#999999', 'stroke-width': part ? 0.8 : 0.6, 'stroke-dasharray': part ? null : '2 2' })); return; }
      g.append(s('rect', { x: x + pad, y: y + pad, width: c, height: c, rx: r4, fill: '#0f1713' }));
      if (!part) { g.append(s('rect', { x: x + ho, y: y + ho, width: hole, height: hole, rx: r4 * 0.75, fill: '#080d0a' })); return; }
      const on = part.state === 'done', tint = s('rect.tm-cell', { x: x + pad, y: y + pad, width: c, height: c, rx: r4, 'fill-opacity': on ? 1 : 0.55 });
      tint.style.fill = o.colour.get(part.key);
      g.append(tint, on ? s('circle', { cx: x + P / 2, cy: y + P / 2, r: Math.max(1.4, P / 13), fill: '#4a2c1c' }) : s('rect', { x: x + ho, y: y + ho, width: hole, height: hole, rx: r4 * 0.75, fill: '#0f1713', 'fill-opacity': 0.4 }));
    };
    const bands = [];
    spans.forEach((sp, si) => {
      const g = sp.part ? s('g.tm-band', { dataset: { key: sp.part.key } }) : s('g');
      for (let row = sp.from; row <= sp.to; row++) {
        for (let col = 0; col < t.cols; col++) cell(g, row, col, sp.part, sp.pi);
      }
      svg.append(g);
      bands.push({ part: sp.part, from: sp.from, to: sp.to, top: y0 + (sp.from - 1) * P + si * G, bottom: y0 + sp.to * P + si * G, g });
    });
    // where one variety ends and the next begins
    bands.forEach((b, i) => { if (i < bands.length - 1) svg.append(s('line', { x1: numW + (print ? 0 : 6), x2: numW + o.inner + rim * 2 - (print ? 0 : 6), y1: b.bottom + G / 2, y2: b.bottom + G / 2, stroke: print ? '#111111' : '#f6f9f6', 'stroke-opacity': print ? 1 : 0.55, 'stroke-width': print ? 1.25 : 1 })); });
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
      if (o.colour) { const bar = s('line', { x1: x, x2: x, y1: b.top + o.inset, y2: b.bottom - o.inset, 'stroke-width': 4, 'stroke-linecap': 'round' }); bar.style.stroke = b.part ? o.colour.get(b.part.key) : '#dbe3dd'; d.svg.append(bar); }
      else d.svg.append(s('path', { d: `M${x - 3} ${b.top + o.inset}H${x}V${b.bottom - o.inset}H${x - 3}`, fill: 'none', stroke: b.part ? '#111111' : '#999999', 'stroke-width': b.part ? 1 : 0.75, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
      if (!b.part) return;
      const from = x + (o.colour ? 5 : 0), mx = from + (end - from) * 0.5, dy = lm - bm, r = Math.max(0, Math.min(5, Math.abs(dy) / 2, (end - from) / 2 - 1)), sg = dy < 0 ? -1 : 1;
      d.svg.append(s('path', { d: Math.abs(dy) < 1 ? `M${from} ${bm}H${end}` : `M${from} ${bm}H${mx - r}Q${mx} ${bm} ${mx} ${bm + sg * r}V${lm - sg * r}Q${mx} ${lm} ${mx + r} ${lm}H${end}`, fill: 'none', stroke: o.colour ? '#aebbb2' : '#111111', 'stroke-width': o.colour ? 1.25 : 0.75, 'stroke-linecap': 'round' }));
      if (o.colour) { const dot = s('circle', { cx: end, cy: lm, r: 2.5 }); dot.style.fill = o.colour.get(b.part.key); d.svg.append(dot); }
    });
  }

  function hover(host, key) {
    for (const g of host.querySelectorAll('.tm-band')) g.style.opacity = !key || g.dataset.key === key ? '' : '0.45';
    for (const r of host.querySelectorAll('.tm-row')) r.classList.toggle('hot', !!key && r.dataset.key === key);
  }

  // ── beside the jobs: one tray drawn, and what to get ready ──
  const CHECK = () => s('svg', { viewBox: '0 0 12 12', 'aria-hidden': 'true' }, s('path', { d: 'M2.5 6.5l2.5 2.5 4.5-5.5' }));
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
  /** The trays of the jobs on screen, in the order of the list: each shared tray once, each live sowing once. */
  function stops(tasks) {
    const m = model(), list = [], seen = new Set();
    for (const t of tasks) {
      if (!t.sow) continue;
      if (liveTray(t.line)) { list.push({ live: t.key, open: t.state !== 'done' && t.state !== 'skipped' }); continue; }
      if (!m.byKey.has(t.key)) continue;
      const day = t.line.date, dm = dayModel(m, day);
      dm.trays.forEach((tray, cur) => {
        const id = `${day}|${cur}`;
        if (seen.has(id) || !tray.parts.some(p => p.key === t.key)) return;
        seen.add(id);
        list.push({ day, cur, open: tray.parts.some(p => p.state === 'open') });
      });
    }
    return list;
  }
  const same = (a, b) => (a.live || b.live ? a.live === b.live : a.day === b.day && a.cur === b.cur);
  const go = stop => {
    ui.live = stop.live || null;
    if (!stop.live) { ui.day = stop.day; ui.cur = stop.cur; }
  };
  /** The sowings on the tray drawn: their rows in the list are marked. */
  let onTray = new Set();
  const shows = key => onTray.has(key);
  /** Settle which tray is drawn for the jobs on screen: the one picked while it is among them, else the first still to sow, else the first. */
  function settle(tasks) {
    const list = stops(tasks);
    let at = list.findIndex(x => same(x, ui));
    if (at < 0) at = Math.max(0, list.findIndex(x => x.open));
    const stop = list[at];
    onTray = new Set();
    if (!stop) return { list, at: -1 };
    go(stop);
    if (stop.live) onTray.add(stop.live);
    else for (const p of dayModel(model(), stop.day).trays[stop.cur].parts) onTray.add(p.key);
    return { list, at };
  }
  /** Bring up the first tray of a sowing: a press on its row. */
  function choose(key) {
    const m = model(), line = m.byKey.get(key);
    if (!line) { if (root.LRFSowView.figures().list.some(l => l.key === key && liveTray(l))) go({ live: key }); return; }
    const cur = dayModel(m, line.date).trays.findIndex(t => t.parts.some(p => p.key === key));
    if (cur >= 0) go({ day: line.date, cur });
  }
  /** What the sowings on screen still take: trays by size and mix as Tasks' "Trays to fill" counts them, and seed by variety. */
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
  function prep(tasks) {
    const open = tasks.filter(t => t.sow && t.line.kind !== 'direct' && (t.state === 'open' || t.state === 'part')), f = root.LRFSowView.fillFigures(open), N = root.LRFNursery;
    const own = (App.state.plan.lrfNext || {}).supplies || null, lines = open.map(t => t.line), mat = TM.materials(lines, id => N.mixEach(own, id), +own?.bagCuFt > 0 ? +own.bagCuFt : N.BAG_CUFT);
    if (!f && !mat.pots) return null;
    const seeds = new Map();
    const unsaid = new Set();   // live trays whose seed is not said yet: counted here as Tasks counts them, with where to say it
    for (const l of lines) {
      const kind = l.variety ? l.variety.id : 'c:' + l.crop.id;
      const need = l.state === 'part' && l.openAmount != null ? l.openAmount : l.amount;
      if (!(need > 0)) {
        if (l.kind === 'live' && !(l.amount > 0)) unsaid.add(kind);
        continue;
      }
      const id = `${kind}|${l.unit}`, row = seeds.get(id) || { name: l.name, amount: 0, unit: l.unit, colour: App.state.engine.cropColor(l.crop) };
      row.amount += need;
      if (l.stockKey) {
        row.stock = l.stockKey + '|' + l.stockUnit;
        row.stockUnit = l.stockUnit;
      }
      row.wants = (row.wants || 0) + (l.estimate || 0);
      seeds.set(id, row);
    }
    const mix = f ? f.mix : 0, bags = mix > 0 ? Math.ceil(mix / mat.bag - 1e-9) : 0;
    const line = (name, value, colour, flag) => h('div.tm-ready-line', colour ? h('i', { style: { background: colour } }) : null, h('span', name, flag ? h('small', flag) : null), h('b', value));
    // what is on hand for a variety, said where the sowings listed take more of it (including 0 on hand or on order)
    const stock = App.stockNow();
    const stockReady = !!(App.state.plan && App.state.plan.seedInventory) || App.state.inventoryRead === 'ready';
    const shortOf = x => {
      if (!stockReady || !x.stock || !(x.wants > 0)) return '';
      const entry = stock[x.stock] || {};
      const have = entry.onHand || 0;
      if (!(have + 1e-9 < x.wants)) return '';
      if (have > 0) return `Short: ${amountText(have, x.stockUnit)} on hand`;
      return entry.onOrder > 0 ? 'On order: 0 on hand' : 'No seed on hand';
    };
    const sizes = f ? f.sizes : [];
    const trays = f ? f.trays : 0;
    const sheets = f ? f.sheets : 0;
    const kinds = f ? f.kinds : seeds.size + unsaid.size;
    const lead = (n, one, many) => (n > 0 ? h('div', h('b', num(n)), h('span', n === 1 ? one : many)) : null);
    return h('section.tm-ready', { dataset: { hook: 'tray-map-ready' }, 'aria-label': 'Get ready' },
      h('h3', 'Get ready'),
      h('div.tm-ready-lead', lead(trays, 'tray', 'trays'), lead(sheets, 'rockwool sheet', 'rockwool sheets'), lead(mat.pots, 'pot', 'pots'), lead(bags, 'bag of mix', 'bags of mix'), lead(kinds, 'variety of seed', 'varieties of seed')),
      sizes.length || mat.pots ? h('div.tm-ready-part', h('h4', 'Trays'), sizes.map(([label, n]) => line(/^\d+$/.test(label) ? `${label}-cell tray` : cap(label), num(n))), mat.pots ? line('Pots', num(mat.pots)) : null) : null,
      h('div.tm-ready-part', h('h4', 'Potting mix'), mix > 0 ? line(`${num(mix, mix < 10 ? 1 : 0)} cu ft, in ${num(mat.bag, 1)} cu ft bags`, plural(bags, 'bag')) : h('p.tm-detail', 'None'),
        mat.mixUnsaid ? h('p.tm-detail', `No figure for ${plural(mat.mixUnsaid, 'tray')}: say it under Supplies.`) : null),
      seeds.size || unsaid.size ? h('details.tm-ready-part', { open: seeds.size <= 14 }, h('summary', 'Seed'), [...seeds.values()].map(x => line(x.name, amountText(x.amount, x.unit), x.colour, shortOf(x))),
        unsaid.size ? h('p.tm-detail', { dataset: { hook: 'tray-map-seed-unsaid' } }, `No seed figure for ${plural(unsaid.size, 'live tray crop')}: say it under Live trays.`) : null) : null);
  }
  function trayCard(tray, host, step) {
    const { t, colour, day } = tray, card = h('section.tm-tray', { dataset: { hook: 'tray-map-tray' } }), body = h('div.tm-body');
    const SV = root.LRFSowView, tick = key => SV.tickKey(key);
    card.append(h('div.tm-tray-head', h('h3.tm-size', sizeName(t)),
      step.of > 1 ? h('span.tr-stepper.tm-which', { role: 'group', 'aria-label': 'The tray drawn' },
        h('button.icon-btn', { type: 'button', 'aria-label': 'The tray before', disabled: step.at <= 0, onclick: () => step.to(-1) }, '‹'),
        h('span', `${num(step.at + 1)} of ${num(step.of)}`),
        h('button.icon-btn', { type: 'button', 'aria-label': 'The next tray', disabled: step.at >= step.of - 1, onclick: () => step.to(1) }, '›')) : null),
      h('div.tm-detail.tm-crop', `${UI.dayLong(E.s2d(day)).replace(/, \d{4}$/, '')} · ${t.same ? `${plural(t.same, 'tray')}${t.same > 1 ? ' alike' : ''}, ${num(t.perCell, 1)} ${t.perCell === 1 ? 'seed' : 'seeds'} a cell` : trayNumber(t)}`), body);
    host.append(card);
    const stack = card.clientWidth < 600;
    card.classList.toggle('stack', stack);
    const dr = drawTray(t, { inner: 208, rim: 13, numW: 24, capH: 18, gap: 10, gutter: stack ? 0 : 36, numFont: 11, colour });
    const labels = h('div.tm-labels'); labels.style.height = dr.height + 'px';
    body.append(dr.svg, labels);
    const items = dr.bands.map(b => {
      let row;
      if (b.part) {
        const p = b.part, on = p.state === 'done', note = runsOn(t, p);
        const partialNote = p.partial ? partSeedText(p) : '';
        row = h('button.tm-row' + (on ? '.done' : '') + (p.state === 'skipped' ? '.skipped' : ''), { type: 'button', 'aria-pressed': String(on), disabled: p.state === 'skipped', dataset: { key: p.key }, title: on ? 'Take this sowing back' : 'Record this sowing as done',
          onclick: () => tick(p.key), onmouseenter: () => hover(card, p.key), onmouseleave: () => hover(card, null), onfocus: () => hover(card, p.key), onblur: () => hover(card, null) },
        h('span.tm-sw', { style: { background: colour.get(p.key) } }), h('span.tick.round', CHECK()),
        h('span.tm-text', h('span.tm-name', p.name), h('span.tm-detail', `${t.same ? 'Every cell' : rowsText(p)} · ${plural(p.cells, 'cell')}${partialNote ? ' · ' + partialNote : ''}${note ? ' · ' + note : ''}`)),
        h('span.tm-word', h('i'), on ? 'Sown' : p.state === 'skipped' ? 'Skipped' : 'To sow'));
        b.g.addEventListener('click', () => tick(p.key)); b.g.addEventListener('mouseenter', () => hover(card, p.key)); b.g.addEventListener('mouseleave', () => hover(card, null));
      } else row = h('div.tm-row.none', h('span.tm-detail', `${b.from === b.to ? 'Row ' + b.from : `Rows ${b.from}–${b.to}`} stay empty · ${plural((b.to - b.from + 1) * t.cols, 'cell')}`));
      labels.append(row);
      return { el: row, mid: (b.top + b.bottom) / 2, h: row.offsetHeight };
    });
    if (!stack) {
      const ticked = items.filter(it => !it.el.classList.contains('none')), wide = Math.ceil(Math.max(0, ...ticked.map(it => it.el.getBoundingClientRect().width))) + 1;
      for (const it of ticked) it.el.style.width = Math.min(wide, labels.clientWidth) + 'px';   // one width, so the words at the right line up
      TM.place(items, dr.height, 4);
      const needH = Math.max(dr.height, ...items.map(it => Math.ceil(it.top + it.h)));
      if (needH > dr.height) {
        labels.style.height = needH + 'px';
        dr.svg.setAttribute('height', String(needH));
        dr.svg.setAttribute('viewBox', `0 0 ${dr.width} ${needH}`);
      }
      for (const it of items) it.el.style.top = it.top + 'px';
      leaders(dr, items, { colour, off: 6, end: 4, inset: 3 });
    }
    const open = t.parts.filter(p => p.state === 'open'), whole = open.length > 1 && !SV.isFar(day);   // a week or more off each is asked by itself: what it moves is said first
    if (whole) card.append(h('div.tm-foot', h('button.btn', { type: 'button', id: 'tmWhole', onclick: e => SV.tickKeys([...new Set(open.map(p => p.key))], e.currentTarget) }, 'Whole tray sown')));
  }
  /** The place for the tray and the list to get ready, filled by paint() once it is on the page: the labels are measured. */
  const side = () => h('aside.tm', { dataset: { hook: 'tray-map' }, 'aria-label': 'Tray map' });
  function paint(host, tasks, open) {
    if (!host.isConnected) return;
    clear(host);
    const { list, at } = settle(tasks), stop = list[at], ready = prep(open);
    if (ready) host.append(ready);
    if (stop) {
      const to = by => { go(list[at + by]); root.LRFTraysView.render(); };
      const m = model(), line = stop.live ? tasks.find(t => t.key === stop.live).line : null, dm = line ? null : dayModel(m, stop.day);
      trayCard(line ? { t: liveTray(line), colour: liveColour(line), day: line.date } : { t: dm.trays[stop.cur], colour: dm.colour, day: stop.day }, host, { at, of: list.length, to });
    }
  }
  /** The way in from anywhere: the Nursery's week with a tray drawn. Tasks' own day or week is kept; from elsewhere, the week of the sowing, or this week while it is late. */
  function open(day, at) {
    ui.live = null;
    ui.day = day;
    ui.cur = at > 0 ? at : 0;
    // the week on screen stays while it holds that day, or is this week and the day is late
    const week = iso => root.LRFTrays.monday(iso), now = week(App.today()), shown = root.LRFSowView.where().week;
    const listed = ['sow', 'trays'].includes(App.state.view) && (shown === week(day) || (shown === now && day < App.today()));
    if (!listed) {
      const tray = dayModel(model(), day).trays[ui.cur], late = week(day) < now && tray && tray.parts.some(p => p.state === 'open');
      root.LRFSowView.place(null, late ? now : week(day));
    }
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
  // the Nursery is not shown on a phone: there a small tray is a picture, never a way to it
  const onPhone = () => document.body.classList.contains('phone');
  const whereText = (key, trays) => trays.map(t => { const p = t.parts.find(x => x.key === key); return `${cap(trayWord(t))} ${t.at}, ${rowsText(p).toLowerCase()}`; }).join('; ');
  /**
   * The trays one sowing fills, as small pictures: a button to its tray in the Nursery. `still` draws them with no button (a
   * phone, where the Nursery is not shown), `print` in ink for paper, `words` with "Tray 2, rows 3–5" beside.
   */
  function lineTrays(key, o = {}) {
    const f = TM && traysOf(key);
    if (!f) return o.live ? livePics(key) : null;
    const { dm, trays } = f, said = whereText(key, trays), pics = trays.map(t => miniTray(t, dm, key, o));
    const words = o.words ? h('span.tm-mini-words', said) : null;
    if (o.print) return h('span.tm-mini.print', pics);
    if (o.still || onPhone()) return h('span.tm-mini', { role: 'img', 'aria-label': said, title: said }, pics, words);
    return h('button.tm-mini', { type: 'button', dataset: { hook: 'tray-mini' }, title: `${said}: show its tray map`, 'aria-label': `${said}. Show its tray map`,
      onclick: e => { e.stopPropagation(); open(dm.day, dm.trays.indexOf(trays[0])); } }, pics, words);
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
      dm.trays.forEach((t, i) => t.parts.some(p => keys.includes(p.key)) && take(t, dm, 1, () => open(date, i)));
    }
    for (const line of lines) {
      const t = line.kind === 'live' && liveTray(line);
      if (t) take(t, { colour: liveColour(line) }, t.same, () => { go({ live: line.key }); root.LRFTraysView.open('week'); });
    }
    return n ? { n, pics, sheets, cells: sizes.size === 1 ? [...sizes][0] : 0, open: way } : null;
  }
  /** A live sowing's trays as small pictures, all alike; past six, one and their number in words beside it. */
  function livePics(key) {
    const line = root.LRFSowView.figures().list.find(l => l.key === key), t = line && liveTray(line);
    if (!t) return null;
    const dm = { colour: liveColour(line) }, pics = Array.from({ length: t.same > 6 ? 1 : t.same }, () => miniTray(t, dm, key, {}));
    return h('button.tm-mini', { type: 'button', dataset: { hook: 'tray-mini' }, title: 'Show its tray map', 'aria-label': `${plural(t.same, 'tray')} of ${num(t.cells)} cells. Show its tray map`, onclick: e => { e.stopPropagation(); go({ live: key }); root.LRFTraysView.open('week'); } }, pics);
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
      const t = b.t, dr = drawTray(t, { print: true, inner: 120, rim: 8, numW: 18, capH: 13, gap: 8, gutter: 26, numFont: 9 }), labels = h('div.tm-p-labels');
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
      leaders(dr, items, { colour: null, off: 6, end: 3, inset: 1 });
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

  /** The button at the head of the Nursery: it prints what the page shows, the day picked or the week's sowing days. */
  function printButton() {
    const { day, week } = root.LRFSowView.where();
    const days = model().days.filter(d => (day ? d === day : root.LRFTrays.monday(d) === week));
    const none = day ? 'Nothing to sow in plug trays or pots on this day' : 'Nothing to sow in plug trays or pots this week';
    const what = day ? 'This day on paper' : days.length === 1 ? 'This week’s sowing day on paper' : `This week’s ${num(days.length)} sowing days on paper, each starting a new sheet`;
    return h('button.btn.small.primary.tm-print', { type: 'button', disabled: !days.length, dataset: { hook: 'tray-map-print' }, onclick: () => printDays(days),
      title: days.length ? `${what}: what to get ready, then every tray with the rows each variety takes` : none }, 'Print sowing report');
  }

  root.LRFTrayMapView = { side, paint, settle, shows, choose, open, prepare, printButton, lineTrays, traysFor, plantingTrays, day: () => ui.day, tray: () => ui.cur };
})(window);

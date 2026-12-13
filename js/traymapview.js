/**
 * The tray map on the page and on paper. The Nursery's Sowing tab shows one day's tray sowings as the trays they fill: what to
 * get ready (trays by size, potting mix, seed), then each tray drawn to its own grid with every variety's rows, a row beside the
 * tray for each variety, level with its rows, and a tick that records the sowing as Tasks does. "Print sowing report" prints the
 * same day on letter paper in ink: the list to get ready, then the trays two to a row, every sheet with the report's head and
 * its page number. Nothing is stored for it: the lines are Tasks' own (js/sowview.js), the trays and the labels' places are
 * worked out in js/traymap.js, the mix and the bag are the Nursery's Supplies figures.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, TM = root.LRFTrayMap;
  const { h, s, num, clear } = UI;
  const $ = id => document.getElementById(id);
  const ui = { day: null, cur: 0 };
  const plural = (n, one, many) => `${num(n)} ${n === 1 ? one : many || one + 's'}`;
  const AHEAD_ASK = 7;   // as on Tasks: a tick a week or more before its day is asked first, so it is left to Tasks

  // ── the day's figures, worked out once per plan state and per Features view ──
  // With Towers or Crates and containers off (#355) a line Tasks does not draw is not drawn here, counted or printed either.
  const cache = new WeakMap();
  function model() {
    const eng = App.state.engine;
    const view = App.shows();
    const kept = cache.get(eng);
    if (kept && kept.view === view) return kept;
    const Sow = root.LRFSowView;
    const all = Sow.figures().list.filter(l => TM.inTrays(l) && Sow.seen(l));
    const out = { view, all, days: TM.days(all), byDay: new Map(), byKey: new Map(all.map(l => [l.key, l])) };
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
  const sizeName = t => (t.wool ? `${num(t.cells)}-cell rockwool sheet` : `${num(t.cells)}-cell tray`);
  const rowsText = p => (p.from === p.to ? `Row ${p.from}` : `Rows ${p.from}–${p.to}`);
  const runsOn = (t, p) => [p.before ? `continued from tray ${t.n - 1}` : '', p.after ? `continues on tray ${t.n + 1}` : ''].filter(Boolean).join(', ');
  const cap = text => text.charAt(0).toUpperCase() + text.slice(1);

  // ── one tray, drawn to its own grid ──
  /**
   * A 10 × 20 tray is the same outside whatever its cells, so the cells change size. On the page: dark plastic, each variety's
   * rows in its colour, the cells of a recorded sowing solid with a seed. On paper: ink on white, varieties told apart by tone
   * and a hatch. Each variety's rows stand a little apart, with a rule between.
   */
  function drawTray(t, o) {
    const print = o.print, P = o.inner / t.cols, rim = o.rim, numW = o.numW, capH = o.capH, G = o.gap;
    const nb = t.parts.length + (t.emptyFrom ? 1 : 0), bodyH = t.rows * P + (nb - 1) * G, bandOf = row => { const i = t.parts.findIndex(p => row >= p.from && row <= p.to); return i < 0 ? t.parts.length : i; };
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
    t.parts.forEach((p, pi) => {
      const g = s('g.tm-band', { dataset: { key: p.key } });
      for (let row = p.from; row <= p.to; row++) for (let col = 0; col < t.cols; col++) cell(g, row, col, p, pi);
      svg.append(g); bands.push({ part: p, top: y0 + (p.from - 1) * P + pi * G, bottom: y0 + p.to * P + pi * G, g });
    });
    if (t.emptyFrom) {
      const g = s('g'), at = t.parts.length * G;
      for (let row = t.emptyFrom; row <= t.rows; row++) for (let col = 0; col < t.cols; col++) cell(g, row, col, null, 0);
      svg.append(g); bands.push({ part: null, top: y0 + (t.emptyFrom - 1) * P + at, bottom: y0 + t.rows * P + at, g });
    }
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

  // ── recording ──
  /**
   * A tick on the day itself, or up to a week before it, records the sowing today, as a tick on Tasks does; a tick on a recorded
   * sowing takes it back. Tasks' own message says it, with Undo. A day already past is left to Tasks, which asks which day it was
   * sown; so is a day a week or more ahead. A skipped sowing is not changed here.
   */
  function tick(dm, keys) {
    const SV = root.LRFSowView, now = App.today(), ahead = E.dayDiff(E.s2d(dm.day), E.s2d(now));
    const lineOf = k => dm.lines.find(l => l.key === k);
    const open = keys.filter(k => { const l = lineOf(k); return l && l.state !== 'done' && !l.skipped; });
    if (keys.length === 1 && !open.length) {
      const l = lineOf(keys[0]);
      if (l && l.state === 'done' && !l.skipped) SV.tickKey(keys[0], now);   // a recorded sowing: taken back
      return;
    }
    if (!open.length) return;
    const toTasks = { label: 'Open Tasks', run: () => SV.open('nursery') };
    if (ahead < 0) { UI.toast(`This day is ${plural(-ahead, 'day')} past. Tick it on Tasks, which asks which day it was sown.`, toTasks); return; }
    if (ahead >= AHEAD_ASK) { UI.toast(`This day is ${plural(ahead, 'day')} off. A sowing recorded that far ahead moves the plan: tick it on Tasks, which asks first.`, toTasks); return; }
    if (open.length === 1) SV.tickKey(open[0], now); else SV.tickKeys(open, now);
  }
  function hover(host, key) {
    for (const g of host.querySelectorAll('.tm-band')) g.style.opacity = !key || g.dataset.key === key ? '' : '0.45';
    for (const r of host.querySelectorAll('.tm-row')) r.classList.toggle('hot', !!key && r.dataset.key === key);
  }

  // ── the tab ──
  const CHECK = () => s('svg', { viewBox: '0 0 12 12', 'aria-hidden': 'true' }, s('path', { d: 'M2.5 6.5l2.5 2.5 4.5-5.5' }));
  const LEAD = 'One day’s sowing in trays, as the trays themselves: what to get ready, then each tray with the rows every variety takes. A tick records the sowing as it does on Tasks.';
  function prep(dm) {
    const m = dm.mat, col = (label, ...kids) => h('div.tm-prep-col', h('div.tm-lab', label), kids), qty = (n, word) => h('div.tm-qty', h('b', num(n)), h('span', word));
    const mixNote = [m.mix > 0 ? `${num(m.mix, 1)} cu ft to fill ${plural(m.trays, 'tray')}, from ${num(m.bag, 1)} cu ft bags` : '', m.mixUnsaid ? `no figure for ${plural(m.mixUnsaid, 'tray')}: say it under Supplies` : ''].filter(Boolean).join(' · ');
    return h('section.tm-prep', { dataset: { hook: 'tray-map-ready' }, 'aria-label': 'Get ready' },
      h('div.tm-prep-head', h('h3', 'Get ready'), h('span.tm-detail', [m.trays ? plural(m.trays, 'tray') : '', m.sheets ? plural(m.sheets, 'rockwool sheet') : '', m.pots ? plural(m.pots, 'pot') : ''].filter(Boolean).join(' · '))),
      h('div.tm-prep-grid',
        col('Trays', m.sizes.length ? m.sizes.map(z => qty(z.n, `× ${num(z.cells)}-cell${z.wool ? ' sheet' : ''}`)) : h('div.tm-detail', 'None')),
        col('Potting mix', m.bags ? qty(m.bags, m.bags === 1 ? 'bag' : 'bags') : null, h('div.tm-detail', mixNote || (m.trays ? 'No figure for mix' : 'None: no plug trays this day'))),
        col(`Seed · ${plural(m.seeds.length, 'variety', 'varieties')}`, h('div.tm-seeds' + (m.seeds.length <= 5 ? '.one' : ''), m.seeds.map(x => h('div.tm-seed', h('i', { style: { background: dm.colour.get(x.key) || 'var(--line)' } }), h('span', x.name), h('b', amountText(x.amount, x.unit))))))));
  }
  function rail(dm, redraw) {
    return h('div.tm-rail', { role: 'group', 'aria-label': 'Trays to sow' }, dm.trays.map((t, i) => {
      const done = t.parts.every(p => p.state === 'done'), svg = s('svg', { width: 28, height: 52, viewBox: '0 0 28 52', 'aria-hidden': 'true' }, s('rect', { width: 28, height: 52, rx: 4, fill: '#2e3d35' }));
      for (const p of t.parts) { const r = s('rect', { x: 3, y: 3 + (p.from - 1) * 46 / t.rows + 0.5, width: 22, height: Math.max(1, (p.to - p.from + 1) * 46 / t.rows - 1), rx: 1.5, 'fill-opacity': p.state === 'done' ? 1 : 0.6 }); r.style.fill = dm.colour.get(p.key); svg.append(r); }
      return h('button.tm-thumb', { type: 'button', 'aria-pressed': String(i === ui.cur), 'aria-label': `Tray ${t.n}: ${sizeName(t)}, ${t.crops.join(' and ')}${done ? ', sown' : ''}`, onclick: () => { ui.cur = i; redraw(); } },
        svg, h('b', num(t.cells)), h('small', `Tray ${t.n}`), done ? h('span.tm-ok', { 'aria-hidden': 'true' }, CHECK()) : null);
    }));
  }
  function trayCard(dm, host, redraw) {
    const t = dm.trays[ui.cur], card = h('section.tm-tray', { dataset: { hook: 'tray-map-tray' } }), body = h('div.tm-body');
    card.append(h('div.tm-tray-head', h('h3.tm-size', sizeName(t)), h('span.tm-detail', `${t.rows} rows of ${t.cols}`), h('span.tm-detail.tm-which', `Tray ${t.n} of ${dm.trays.length}`)),
      h('div.tm-detail.tm-crop', t.crops.join(' and ')), body);
    host.append(card);
    const stack = card.clientWidth < 600;
    card.classList.toggle('stack', stack);
    const dr = drawTray(t, { inner: 208, rim: 13, numW: 24, capH: 18, gap: 10, gutter: stack ? 0 : 36, numFont: 11, colour: dm.colour });
    const labels = h('div.tm-labels'); labels.style.height = dr.height + 'px';
    body.append(dr.svg, labels);
    const items = dr.bands.map(b => {
      let row;
      if (b.part) {
        const p = b.part, on = p.state === 'done', note = runsOn(t, p);
        row = h('button.tm-row' + (on ? '.done' : '') + (p.state === 'skipped' ? '.skipped' : ''), { type: 'button', 'aria-pressed': String(on), disabled: p.state === 'skipped', dataset: { key: p.key }, title: on ? 'Take this sowing back' : 'Record this sowing as done today',
          onclick: () => tick(dm, [p.key]), onmouseenter: () => hover(card, p.key), onmouseleave: () => hover(card, null), onfocus: () => hover(card, p.key), onblur: () => hover(card, null) },
        h('span.tm-sw', { style: { background: dm.colour.get(p.key) } }), h('span.tick.round', CHECK()),
        h('span.tm-text', h('span.tm-name', p.name), h('span.tm-detail', `${rowsText(p)} · ${plural(p.cells, 'cell')}${note ? ' · ' + note : ''}`)),
        h('span.tm-word', h('i'), on ? 'Sown' : p.state === 'skipped' ? 'Skipped' : 'To sow'));
        b.g.addEventListener('click', () => tick(dm, [p.key])); b.g.addEventListener('mouseenter', () => hover(card, p.key)); b.g.addEventListener('mouseleave', () => hover(card, null));
      } else row = h('div.tm-row.none', h('span.tm-detail', `${t.emptyFrom === t.rows ? 'Row ' + t.rows : `Rows ${t.emptyFrom}–${t.rows}`} stay empty · ${plural((t.rows - t.emptyFrom + 1) * t.cols, 'cell')}`));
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
      leaders(dr, items, { colour: dm.colour, off: 6, end: 4, inset: 3 });
    }
    const all = t.parts.every(p => p.state !== 'open'), next = dm.trays.findIndex((x, i) => i !== ui.cur && x.parts.some(p => p.state === 'open'));
    card.append(h('div.tm-foot', all && next < 0 ? h('span.tm-detail', dm.done === dm.total ? 'Every sowing of this day is recorded.' : '') : null,
      all ? (next >= 0 ? h('button.btn.primary', { type: 'button', onclick: () => { ui.cur = next; redraw(); } }, 'Next tray') : null)
        : h('button.btn', { type: 'button', onclick: () => tick(dm, [...new Set(t.parts.map(p => p.key))]) }, 'Whole tray sown')));
  }
  function restList(dm) {
    if (!dm.rest.length) return null;
    return h('section.tm-rest', h('h3', 'Also sown this day'), h('p.tm-detail', 'In pots, or in a tray that is not sown in whole rows: listed, not drawn. Tick these on Tasks.'),
      h('ul', dm.rest.map(l => h('li', h('b', l.name), h('span.tm-detail', ` · ${l.batch && l.batch.medium === 'pots' ? plural(l.batch.cells, 'pot') : l.batch ? `${plural(l.batch.cells, 'cell')} of a ${num(l.batch.tray.cells)}-cell tray` : ''}${l.amount > 0 ? ' · ' + amountText(l.amount, l.unit) : ''}${l.skipped ? ' · skipped' : l.state === 'done' ? ' · sown' : ''}`)))));
  }
  function paint(host) {
    if (!host.isConnected) return;
    clear(host);
    const m = model(), day = dayOf(m), redraw = () => paint(host);
    if (!day) {
      const raised = App.shows().towers ? 'plug trays or rockwool' : 'plug trays';
      host.append(h('p.tm-none', `No sowing in trays in this plan yet. A crop raised in ${raised} shows here on the day it is sown.`));
      return;
    }
    ui.day = day;
    const dm = dayModel(m, day), at = m.days.indexOf(day), go = by => { ui.day = m.days[at + by]; ui.cur = 0; redraw(); };
    ui.cur = Math.min(Math.max(0, ui.cur), Math.max(0, dm.trays.length - 1));
    const main = h('div.tm-main');
    host.append(h('div.tm-tools',
      h('div.tm-step', { role: 'group', 'aria-label': 'Sowing day' },
        h('button.btn.small', { type: 'button', disabled: at <= 0, 'aria-label': 'The sowing day before', onclick: () => go(-1) }, '‹'),
        h('strong.tm-day', UI.dayLong(E.s2d(day)).replace(/, \d{4}$/, '')),
        h('button.btn.small', { type: 'button', disabled: at >= m.days.length - 1, 'aria-label': 'The next sowing day', onclick: () => go(1) }, '›')),
      h('p.frame-figs', h('span', h('b', num(dm.trays.length)), dm.trays.length === 1 ? ' tray' : ' trays'), h('span', h('b', num(dm.total)), dm.total === 1 ? ' sowing' : ' sowings'), h('span', h('b', `${num(dm.done)} of ${num(dm.total)}`), ' sown')),
      h('button.btn.small.tm-print', { type: 'button', dataset: { hook: 'tray-map-print' }, title: 'The day on paper: what to get ready, then every tray with its rows', onclick: () => printDay() }, 'Print sowing report')),
    h('div.tm-cols', main, nextDays(m, at, go)));
    main.append(prep(dm));
    if (dm.trays.length) {
      main.append(rail(dm, redraw));
      trayCard(dm, main, redraw);
    }
    const rest = restList(dm);
    if (rest) main.append(rest);
  }
  /**
   * Sown next: the sowing days after the one shown, each with what it takes and its trays drawn small; a press shows that day.
   * The plan's own days, so it says what the nursery is in for over the coming sowings.
   */
  const NEXT_DAYS = 6;
  function nextDays(m, at, go) {
    const list = m.days.slice(at + 1, at + 1 + NEXT_DAYS), now = App.today(), left = m.days.length - at - 1 - list.length;
    const when = d => { const away = E.dayDiff(E.s2d(d), E.s2d(now)); return away === 0 ? 'today' : away > 0 ? `in ${plural(away, 'day')}` : `${plural(-away, 'day')} ago`; };
    const day = (d, k) => {
      const dm = dayModel(m, d), mat = dm.mat, MAX = 10;
      const figs = [mat.trays ? plural(mat.trays, 'tray') : '', mat.sheets ? plural(mat.sheets, 'rockwool sheet') : '', mat.pots ? plural(mat.pots, 'pot') : '', plural(mat.seeds.length, 'variety', 'varieties'), dm.done ? `${num(dm.done)} of ${num(dm.total)} sown` : ''];
      const pics = dm.trays.slice(0, MAX).map(t => miniTray(t, dm, null, {}));
      return h('button.tm-next-day', { type: 'button', dataset: { hook: 'tray-map-next-day', day: d }, onclick: () => go(k + 1) },
        h('span.tm-next-head', h('b', UI.dayLong(E.s2d(d)).replace(/, \d{4}$/, '')), h('span.tm-detail', when(d))),
        h('span.tm-detail', figs.filter(Boolean).join(' · ')),
        pics.length ? h('span.tm-next-trays', pics, dm.trays.length > MAX ? h('small', `+${num(dm.trays.length - MAX)}`) : null) : null);
    };
    return h('aside.tm-next', { dataset: { hook: 'tray-map-next' }, 'aria-label': 'Sown next' },
      h('h3', 'Sown next'),
      list.length ? list.map(day) : h('p.tm-detail', 'No sowing in trays after this day in the plan.'),
      left > 0 ? h('p.tm-detail.tm-next-more', `${plural(left, 'more sowing day')} in the plan`) : null);
  }
  /** The Nursery's Sowing tab (js/traysview.js): drawn once it is on the page, because the labels are measured. */
  function tab(manual) {
    const host = h('div.tm', { dataset: { hook: 'tray-map' } });
    if (!manual) Promise.resolve().then(() => paint(host));
    return host;
  }
  /** The way in from Tasks: the Nursery, on Sowing, at a day; `at` picks a tray of that day. */
  function open(day, at) {
    if (day) {
      ui.day = day;
      ui.cur = at > 0 ? at : 0;
    }
    root.LRFTraysView.open('sow');
  }

  // ── the same trays wherever a sowing is shown: Tasks' rows and their head, the planting card, the week's sheet ──
  /** The trays one sowing fills on its day, with that day's colours; null where it is not drawn (pots, part rows, the ground). */
  function traysOf(key) {
    const m = model(), line = m.byKey.get(key);
    if (!line) return null;
    const dm = dayModel(m, line.date), trays = dm.trays.filter(t => t.parts.some(p => p.key === key));
    return trays.length ? { dm, trays } : null;
  }
  /**
   * One tray as a small picture: every sowing's rows in its colour as the Sowing tab draws them, sown rows solid. With `key`, that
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
  // the Sowing tab is not shown on a phone: there a small tray is a picture, never a way to it
  const onPhone = () => document.body.classList.contains('phone');
  const whereText = (key, trays) => trays.map(t => { const p = t.parts.find(x => x.key === key); return `${t.wool ? 'Sheet' : 'Tray'} ${t.n}, ${rowsText(p).toLowerCase()}`; }).join('; ');
  /**
   * The trays one sowing fills, as small pictures: a button to its tray on the Sowing tab. `still` draws them with no button (a
   * phone, where the Sowing tab is not shown), `print` in ink for paper, `words` with "Tray 2, rows 3–5" beside.
   */
  function lineTrays(key, o = {}) {
    const f = TM && traysOf(key);
    if (!f) return null;
    const { dm, trays } = f, said = whereText(key, trays), pics = trays.map(t => miniTray(t, dm, key, o));
    const words = o.words ? h('span.tm-mini-words', said) : null;
    if (o.print) return h('span.tm-mini.print', pics);
    if (o.still || onPhone()) return h('span.tm-mini', { role: 'img', 'aria-label': said, title: said }, pics, words);
    return h('button.tm-mini', { type: 'button', dataset: { hook: 'tray-mini' }, title: `${said}: open on the Sowing tab`, 'aria-label': `${said}. Open on the Sowing tab`,
      onclick: e => { e.stopPropagation(); open(dm.day, dm.trays.indexOf(trays[0])); } }, pics, words);
  }
  /**
   * The trays that hold any of these sowings, as small pictures in order of day and tray, each with its cells under it and a
   * button to it on the Sowing tab (or none, `still`). Null when none of them is drawn.
   */
  function trayRail(keys, o = {}) {
    if (!TM) return null;
    const m = model(), want = new Set(keys), seen = [];
    for (const day of [...new Set(keys.map(k => m.byKey.get(k)).filter(Boolean).map(l => l.date))].sort()) {
      const dm = dayModel(m, day);
      dm.trays.forEach((t, i) => { if (t.parts.some(p => want.has(p.key))) seen.push({ dm, t, i }); });
    }
    if (!seen.length) return null;
    const many = new Set(seen.map(x => x.dm.day)).size > 1;
    return h('span.tm-minis', { role: 'group', 'aria-label': 'Trays to sow', dataset: { hook: 'tray-rail' } }, seen.map(({ dm, t, i }) => {
      const said = `${many ? UI.dayLong(E.s2d(dm.day)).replace(/, \d{4}$/, '') + ': ' : ''}${sizeName(t)}, tray ${t.n} of ${dm.trays.length}`;
      const kids = [miniTray(t, dm, null, o), h('small', num(t.cells))];
      return o.still || onPhone() ? h('span.tm-mini.col', { role: 'img', 'aria-label': said, title: said }, kids)
        : h('button.tm-mini.col', { type: 'button', title: `${said}: open on the Sowing tab`, 'aria-label': `${said}. Open on the Sowing tab`, onclick: e => { e.stopPropagation(); open(dm.day, i); } }, kids);
    }));
  }
  /** The trays a planting is sown in (the planting card): its sowing's line, found by the planting. */
  function plantingTrays(plantingId, o = {}) {
    if (!TM) return null;
    const line = model().all.find(l => l.members && l.members.some(x => x.p && x.p.id === plantingId));
    return line ? lineTrays(line.key, { words: true, ...o }) : null;
  }

  // ── the report: sheets of 7.5 × 10 in, each filled until the next row of trays would not fit ──
  const box = (done) => {
    if (!done) return h('span.tm-box');
    const mark = s('svg', { viewBox: '0 0 12 12', width: '100%', height: '100%', 'aria-hidden': 'true' },
      s('path', { d: 'M2.2 6.4l2.6 2.6 5-5.8', fill: 'none', stroke: '#111111', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
    return h('span.tm-box.done', { style: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center' } }, mark);
  };
  function report(into, dm) {
    const date = E.s2d(dm.day).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }), farm = String(((App.state.plan.settings || {}).farm) || '').trim(), sheets = [], m = dm.mat;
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
      return { t, body, el: h('div.tm-p-tray', h('div.tm-p-thead', h('span.tm-p-size', t.wool ? `${num(t.cells)}-cell sheet` : sizeName(t)), h('span.tm-p-small', `${t.rows} rows of ${t.cols}`), h('span.tm-p-small', `Tray ${t.n} of ${dm.trays.length}`)), h('div.tm-p-tsub', (t.wool ? 'Rockwool · ' : '') + t.crops.join(' and ')), body) };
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
        const row = p ? h('div.tm-p-v' + (skipped ? '.none' : ''), skipped ? null : box(done), h('div',
          h('div.tm-p-vn', p.name),
          h('div.tm-p-vd', `${rowsText(p)} · ${plural(p.cells, 'cell')}${stateNote ? ' · ' + stateNote : ''}`),
          p.amount > 0 ? h('div.tm-p-vd', amountText(p.amount, p.unit)) : null,
          note ? h('div.tm-p-vd.note', cap(note)) : null))
          : h('div.tm-p-v.none', h('div.tm-p-vd', `${t.emptyFrom === t.rows ? 'Row ' + t.rows : `Rows ${t.emptyFrom}–${t.rows}`} empty`));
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
      const also = h('div.tm-p-also', h('div.tm-p-h', 'Also sown this day'), dm.rest.map(l => h('div.tm-p-seed',
        l.skipped ? null : box(l.state === 'done'),
        h('span', `${l.name}${l.batch && l.batch.medium === 'pots' ? ' · ' + plural(l.batch.cells, 'pot') : l.batch ? ' · ' + plural(l.batch.cells, 'cell') : ''}${l.skipped ? ' · skipped' : l.state === 'done' ? ' · sown' : ''}`),
        l.amount > 0 ? h('b', amountText(l.amount, l.unit)) : null)));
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
    sheets.forEach((x, i) => x.right.append(farm, farm ? h('br') : null, `Page ${i + 1} of ${sheets.length}`));
    return sheets.length;
  }
  /** The day's report put into #printSheet, ready to print; gives back its number of sheets (0 when there is no day). */
  function prepare(day) {
    const m = model(), d = day && m.days.includes(day) ? day : dayOf(m);
    if (!d) return 0;
    let host = $('printSheet');
    if (!host) { host = h('div', { id: 'printSheet' }); document.body.append(host); }
    const measure = h('div.tm-report.tm-measure'); document.body.append(measure);   // laid out off the page: #printSheet is not shown until it prints
    const n = report(measure, dayModel(m, d));
    measure.classList.remove('tm-measure'); clear(host); host.append(measure);
    return n;
  }
  function printDay(day) {
    if (!prepare(day)) return;
    document.body.classList.add('printing', 'print-traymap');
    const done = () => { document.body.classList.remove('printing', 'print-traymap'); root.removeEventListener('afterprint', done); };
    root.addEventListener('afterprint', done);
    try { root.print(); } catch (_) { UI.toast('Printing is not available in this view.'); }
    setTimeout(done, 1500);
  }

  root.LRFTrayMapView = { tab, paint, open, prepare, printDay, lineTrays, rail: trayRail, plantingTrays, LEAD, day: () => ui.day, tray: () => ui.cur };
})(window);

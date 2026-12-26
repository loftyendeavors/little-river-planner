/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/**
 * The trays a day's sowings fill, in small: wherever a sowing is shown (Tasks, the planting card, the week's sheet), opening its tray on
 * the Nursery's This week, which draws them large (js/nurseryweek.js; on paper js/nurserysheet.js). Nothing is stored for it: the lines
 * are Tasks' own (js/sowview.js), the trays are worked out in js/traymap.js.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, TM = root.LRFTrayMap;
  const { h, s, num } = UI;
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
    const out = { view, now, all, byDay: new Map(), byKey: new Map(all.map(l => [l.key, l])) };
    cache.set(eng, out);
    return out;
  }
  // Varieties of one crop are told apart by shades of the crop's own colour: the hue stays the crop's (DESIGN.md, Colour).
  const SHADES = [null, ['#ffffff', 32], ['#13241c', 24], ['#ffffff', 54], ['#13241c', 40], ['#ffffff', 18]];
  function dayModel(m, day) {
    if (m.byDay.has(day)) return m.byDay.get(day);
    const eng = App.state.engine, lines = m.all.filter(l => l.date === day), { trays } = TM.dayTrays(lines);
    const colour = new Map(), perCrop = new Map();
    for (const l of lines) {
      const base = eng.cropColor(l.crop) || '#8fa69a', id = l.crop ? l.crop.id : '', i = perCrop.get(id) || 0, shade = SHADES[i % SHADES.length];
      perCrop.set(id, i + 1);
      colour.set(l.key, shade ? `color-mix(in srgb, ${base} ${100 - shade[1]}%, ${shade[0]})` : base);
    }
    const out = { trays, colour };
    m.byDay.set(day, out);
    return out;
  }
  const rowsText = p => (p.from === p.to ? `Row ${p.from}` : `Rows ${p.from}–${p.to}`);
  const trayWord = t => (t.wool ? 'sheet' : 'tray');
  const cap = text => text.charAt(0).toUpperCase() + text.slice(1);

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

  root.LRFTrayMapView = { open, lineTrays, traysFor, plantingTrays, liveTray, dayTrays: day => dayModel(model(), day).trays };
})(window);

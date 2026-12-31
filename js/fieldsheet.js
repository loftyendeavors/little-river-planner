/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/**
 * The field's day on paper (#1310). Page one: the gardens with work, today's beds black, then a line a bed: its rows, how far apart, the crop
 * and the job, how many, and a box. After it each spacing of the day once, drawn as a bed's end with the measures outside the bed; and a page
 * of its own for a bed that takes several varieties, the whole bed to scale with where each one starts. Black on letter paper, in points.
 *
 * Work whose bed is still taken stands under the day's lines with what it waits for, and with no box: it is not to be ticked as done. What is
 * picked is not on it (the pick sheet has it), and what is recorded or skipped is left off. Nothing here writes the plan.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, Paper = root.LRFPaper;
  const { h, s, num } = UI, { box, notes, noteEl } = Paper;
  const WIDE = 522, GAP = 16;   // the paper between its margins, and the gutter between two drawings side by side
  const FOLD = 396;   // half of a letter page: the sheet is folded once to go in a pocket
  const INK = '#000', GREY = '#c4c4c4', SOIL = '#dedede';
  const f = n => (+n).toFixed(2);
  const cap = x => x.charAt(0).toUpperCase() + x.slice(1);
  const inOrder = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true });
  function cropWords(crop) {
    const name = UI.cropName(root.LRFTrays.short(crop.name));
    return /[A-Z]/.test(name.slice(1)) ? name : name.toLowerCase();
  }

  // ── the day's work ──
  /** Every job in the field, by day: Map iso → [{ did, kind, p, r, bed, garden, n, unit }], kind as js/week.js names the job. Nothing on a bed or a garden that is switched off (#355). */
  function work() {
    const e = App.state.engine, shows = App.shows(e), Tasks = root.LRFSowView, days = new Map();
    const add = (iso, did, kind, p, r, n, unit) => {
      const bed = r && r.b, garden = bed && e.gardenOf(bed);
      if (!garden || bed.active === false || garden.active === false || !shows.bed(bed) || !shows.garden(garden) || !shows.planting(p)) return;
      if (!days.has(iso)) days.set(iso, []);
      days.get(iso).push({ did, kind, p, r, bed, garden, n, unit });
    };
    for (const l of Tasks.figures().list) if (l.kind === 'direct') for (const m of l.open) add(l.date, 'Sow', m.s.kind, m.p, m.r, m.s.amount, m.s.unit);
    for (const j of Tasks.jobs()) {
      if (!['plant', 'move'].includes(j.section) || j.passed) continue;
      for (const m of j.open) add(j.date, j.section === 'move' ? 'Move out' : 'Plant', j.kind, m.p, m.r, m.r.plants, j.section === 'plant' && j.stock ? j.stock.unit : 'plants');
    }
    for (const p of App.state.plan.plantings) {
      const r = e.calc(p), rem = r && e.removalOf(p, r);
      if (!rem || rem.actual || !E.validDate(rem.out) || rem.kind === 'never-in-ground' || rem.kind === 'bench') continue;
      add(E.d2s(rem.out), rem.kind === 'clears-at-harvest' ? 'Clear' : 'Pull out', 'out', p, r);
    }
    return days;
  }
  /**
   * How a planting is laid out in its bed, in inches: { w: the bed's width, rows, gap: between rows, inRow }. A gap of 0 is a line to write on:
   * the plan's rows do not fit the bed at the plan's spacing. Two rows of tomatoes that do not fit stand 20 inches apart. Null where nothing is
   * measured (towers, crates and pots).
   */
  function layOf(r) {
    if (!App.state.engine.isSoilBed(r.b) || !(r.totalRows > 0) || !(r.inRow > 0)) return null;
    const w = (+r.b.w || 0) * 12, rows = r.totalRows, apart = +r.rowSp || 0;
    const fits = apart > 0 && (rows - 1) * apart < w, narrow = rows === 2 && w > 20 && /tomato/i.test(r.c.name) ? 20 : 0;
    return w > 0 ? { w, rows, gap: rows < 2 ? null : fits ? apart : narrow, inRow: r.inRow } : null;
  }
  /** The rows a variety's plantings take: null for every row of the bed, { start, count } for the same few rows all along, 'mixed' where they differ from stretch to stretch. */
  function partOf(jobs) {
    const at = jobs.map(j => App.state.engine.footprint(j.p, j.r)), stretches = new Map();
    for (const q of at) {
      const key = q ? `${q.a0.toFixed(1)}|${q.a1.toFixed(1)}` : '';
      stretches.set(key, (stretches.get(key) || 0) + (q && q.rows ? q.rows.count / q.rows.total : 1));
    }
    if ([...stretches.values()].every(share => share > 0.99)) return null;
    const { rows } = at[0];
    return rows && at.every(q => q.rows && q.rows.start === rows.start && q.rows.count === rows.count) ? { start: rows.start, count: rows.count } : 'mixed';
  }
  /** Which rows of a bed, seen from its 0 ft end. */
  function sideWords(rows, part) {
    if (!part || part.count >= rows) return rows === 2 ? 'Both rows' : rows > 2 ? 'All rows' : 'The full width';
    if (rows === 2) return part.start ? 'Right row' : 'Left row';
    return part.count > 1 ? `Rows ${part.start + 1} ${part.count > 2 ? 'to' : 'and'} ${part.start + part.count} from the left` : `Row ${part.start + 1} from the left`;
  }
  const sameLay = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  /** The day the bed of a job is free, where another crop still stands in it on the sheet's day, or today for a sheet printed late: as on the job itself. '' where it can be done. */
  function waitsFor(j, iso) {
    if (j.did !== 'Plant' && j.did !== 'Sow') return '';
    const free = root.LRFSowView.groundFree(j.p, j.r), now = App.today();
    return free > (iso > now ? iso : now) ? free : '';
  }
  /** The day's jobs that can be done. */
  const free = (iso, jobs = work().get(iso) || []) => jobs.filter(j => !waitsFor(j, iso));
  /** The day's jobs that wait for their bed, a line a variety and bed, each with the day it is `free`. */
  function held(iso, jobs = work().get(iso) || []) {
    const out = new Map();
    for (const j of jobs) {
      const until = waitsFor(j, iso), key = [j.bed.id, j.did, j.r.c.id, j.r.c.vname, j.unit, until].join('|'), was = out.get(key);
      if (!until) continue;
      if (was) {
        was.n += j.n || 0;
        was.jobs.push(j);
      } else out.set(key, { did: j.did, garden: j.garden, beds: [j.bed], crop: cropWords(j.r.c), name: j.r.c.vname || '', n: j.n || 0, unit: j.unit, free: until, jobs: [j] });
    }
    return [...out.values()].sort(byPlace);
  }
  const byPlace = (a, b) => (+a.garden.order || 0) - (+b.garden.order || 0) || inOrder(a.garden.name, b.garden.name) || inOrder(a.beds[0].bed, b.beds[0].bed);
  /** The day's lines of what can be done: a bed to a line, garden after garden. Beds of one garden to clear of one crop share a line, as nothing is measured there. A tower that is planted again the same day has its own, just before what goes in. */
  function lines(iso, jobs = work().get(iso) || []) {
    const out = [], byBed = new Map();
    for (const j of free(iso, jobs)) byBed.set(j.bed.id, [...(byBed.get(j.bed.id) || []), j]);
    const line = (j, more) => ({ did: j.did, garden: j.garden, beds: [j.bed], crop: cropWords(j.r.c), name: j.r.c.vname || '', lay: null, n: null, unit: '', jobs: [j], ...more });
    const once = new Map();   // what shares a line, and its crop said once however many plantings it is
    const together = (j, own) => {
      const key = [j.did, j.garden.id, cropWords(j.r.c), ...(own ? [j.bed.id, j.r.c.vname] : [])].join('|'), was = once.get(key);
      if (!was) {
        once.set(key, line(j, own ? {} : { name: '' }));
        out.push(once.get(key));
      } else {
        was.jobs.push(j);
        if (!was.beds.some(b => b.id === j.bed.id)) was.beds.push(j.bed);
      }
    };
    for (const list of byBed.values()) {
      const leaving = list.filter(j => j.did === 'Pull out' || j.did === 'Clear'), into = list.filter(j => j.did === 'Plant' || j.did === 'Sow'), tower = !!list[0].r.tw;
      for (const j of list) if (j.did === 'Move out' || leaving.includes(j)) together(j, tower && into.length > 0);
      for (const did of ['Plant', 'Sow']) {
        const kinds = [];   // one variety laid out one way is one line, however many plantings it was planned as
        for (const j of into.filter(x => x.did === did)) {
          const lay = layOf(j.r), was = kinds.find(k => k.c.id === j.r.c.id && k.c.vname === j.r.c.vname && k.unit === j.unit && sameLay(k.lay, lay));
          if (was) {
            was.n += j.n || 0;
            was.jobs.push(j);
          } else kinds.push({ c: j.r.c, lay, n: j.n || 0, unit: j.unit, jobs: [j] });
        }
        const measured = kinds.filter(k => k.lay);
        for (const k of measured) k.part = partOf(k.jobs);
        if (measured.length > 1) {
          const same = measured.every(k => sameLay(k.lay, measured[0].lay)), unit = measured.every(k => k.unit === measured[0].unit) ? measured[0].unit : '';
          out.push(line(measured[0].jobs[0], { crop: '', name: `${num(measured.length)} varieties`, lay: same ? measured[0].lay : null, n: unit ? measured.reduce((n, k) => n + k.n, 0) : null, unit, several: measured, jobs: measured.flatMap(k => k.jobs) }));
        }
        for (const k of measured.length > 1 ? kinds.filter(x => !x.lay) : kinds) out.push(line(k.jobs[0], { did, jobs: k.jobs, lay: k.lay, n: k.n, unit: k.unit, part: k.part && k.part !== 'mixed' ? k.part : null, several: k.part === 'mixed' ? [k] : null }));
      }
    }
    for (const x of out) {
      x.beds.sort((a, b) => inOrder(a.bed, b.bed));
      x.size = x.did === 'Sow' && x.lay ? root.LRFSowView.rowsBy(x.jobs) : null;
    }
    return out.sort(byPlace);
  }
  const days = () => [...work().keys()].sort();

  // ── the gardens: level, their beds in the rows they have on the farm, all cells of one width and one height ──
  const middle = list => list.sort((a, b) => a - b)[Math.floor(list.length / 2)];
  /** A garden's beds as lanes, each lane's beds in order with where they start and end along it (0 to 1). Beds not placed on the Map stand in one lane by number. */
  function lanesOf(garden) {
    const e = App.state.engine, Map_ = root.LRFMap, mine = App.state.plan.beds.filter(b => b.gardenId === garden.id && b.active !== false && !e.isRack(b)).sort((a, b) => inOrder(a.bed, b.bed));
    const at = mine.map(bed => ({ bed, shape: Map_.shapeOf(bed.id) }));
    if (at.every(x => e.isTower(x.bed))) return { kind: 'tower', beds: mine };
    if (!at.every(x => x.shape && x.shape.placed)) return { kind: 'up', lanes: [mine.map(bed => ({ bed, from: 0, to: 1 }))] };
    const turn = (at[0].shape.rot - 90 * Math.round(at[0].shape.rot / 90)) * Math.PI / 180;
    const spots = at.map(({ bed, shape: q }) => ({ bed, x: q.x * Math.cos(turn) + q.y * Math.sin(turn), y: q.y * Math.cos(turn) - q.x * Math.sin(turn), long: Math.max(q.W, q.L) }));
    const step = k => middle(spots.slice(1).map((p, i) => Math.abs(p[k] - spots[i][k])));
    const up = spots.length > 1 ? step('x') > step('y') : at[0].bed.orient !== 'EW', side = up ? 'x' : 'y', along = up ? 'y' : 'x', lanes = [];
    for (const p of spots.slice().sort((a, b) => a[along] - b[along])) {
      const lane = lanes[lanes.length - 1];
      if (lane && p[along] - lane[lane.length - 1][along] < p.long * 0.6) lane.push(p);
      else lanes.push([p]);
    }
    return { kind: up ? 'up' : 'flat', lanes: lanes.map(lane => {
      const low = Math.min(...lane.map(p => p[along] - p.long / 2)), high = Math.max(...lane.map(p => p[along] + p.long / 2));
      return lane.sort((a, b) => a[side] - b[side]).map(p => ({ bed: p.bed, from: (p[along] - p.long / 2 - low) / (high - low), to: (p[along] + p.long / 2 - low) / (high - low) }));
    }) };
  }
  const NAME = 17, UNDER = 11, STRIP = 26;   // a garden's name over it, the room under it, a line of towers
  /** The gardens two across, an odd last one the full width, a line of towers a strip under them. → { rows, least: the height they need } */
  function gardenRows(list, strips) {
    const all = list.map(garden => ({ garden, ...lanesOf(garden) })), most = g => Math.max(...g.lanes.map(l => l.length)), rows = [];
    for (const g of all.filter(x => x.kind !== 'tower')) {
      const last = rows[rows.length - 1];
      g.need = g.kind === 'flat' ? most(g) * 13 + 12 : g.lanes.length * (g.lanes.length > 1 ? 20 : 34) + (g.lanes.length - 1) * 5 + 12;
      if (last && last.length < 2) last.push(g);
      else rows.push([g]);
    }
    const out = rows.map(row => ({ row, need: Math.max(...row.map(g => g.need)), wide: row.length === 1 && (row[0].kind === 'flat' || most(row[0]) > 8) }));
    if (strips || !out.length) for (const g of all.filter(x => x.kind === 'tower')) out.push({ row: [g], need: STRIP, wide: true, strip: true });
    return { rows: out, least: out.reduce((n, r) => n + r.need + NAME, 0) + (out.length - 1) * UNDER };
  }
  const text = (words, x, y, size, more) => s('text', { x: f(x), y: f(y), 'font-size': size, fill: INK, ...more }, String(words));
  function drawGardens({ rows, least }, today, high) {
    const half = (WIDE - GAP) / 2, plain = rows.filter(r => !r.strip).length, spare = plain ? Math.max(0, high - least) / plain : 0, pad = 6, marks = [];
    const cell = (bed, x, y, w, tall, cx, cy, size) => {
      const on = today.has(bed.id), long = String(bed.bed).length > 2;
      marks.push(s('rect', { x: f(x), y: f(y), width: f(w), height: f(tall), rx: f(Math.min(w, tall, 14) * 0.25), fill: on ? INK : '#fff', stroke: on ? INK : '#777', 'stroke-width': 0.5, dataset: { bed: bed.id, on: String(on) } }),
        text(bed.bed, long ? x + 6 : cx, cy + size * 0.36, f(long ? Math.min(size, (w - 12) / (String(bed.bed).length * 0.56)) : size), { 'text-anchor': long ? 'start' : 'middle', 'font-weight': on ? 720 : 500, fill: on ? '#fff' : INK }));
    };
    const sizeOf = bed => (today.has(bed.id) ? 11.5 : 10);
    let top = 0;
    for (const r of rows) {
      const tall = r.need + (r.strip ? 0 : spare), y0 = top + NAME;
      r.row.forEach((g, i) => {
        const left = i * (half + GAP), wide = r.wide ? WIDE : half, w = wide - 2 * pad, high_ = tall - 2 * pad;
        marks.push(text(g.garden.name, left, top + 11, 12, { 'font-weight': 660 }), s('rect', { x: f(left), y: f(y0), width: f(wide), height: f(tall), rx: 6, fill: SOIL }));
        if (g.kind === 'tower') {
          const c = w / g.beds.length, z = Math.min(18, c - 2);
          g.beds.forEach((bed, k) => cell(bed, left + pad + (k + 0.5) * c - z / 2, y0 + tall / 2 - z / 2, z, z, left + pad + (k + 0.5) * c, y0 + tall / 2, Math.min(sizeOf(bed), z * 0.7)));
          return;
        }
        const most = Math.max(...g.lanes.map(l => l.length)), n = g.lanes.length;
        g.lanes.forEach((lane, j) => lane.forEach((b, k) => {
          if (g.kind === 'up') {
            const c = w / most, long = (high_ - (n - 1) * 5) / n, bw = Math.min(c - 2.8, n > 1 ? 60 : 36), bh = (b.to - b.from) * long, cx = left + pad + (k + 0.5) * c, y = y0 + pad + j * (long + 5) + b.from * long;
            cell(b.bed, cx - bw / 2, y, bw, bh, cx, bh < 28 ? y + bh / 2 : y + 11, Math.min(sizeOf(b.bed), bw * 0.8));
          } else {
            const c = high_ / most, long = (w - (n - 1) * 6) / n, bh = Math.min(c - 2, 28), cy = y0 + pad + (k + 0.5) * c, x = left + pad + j * (long + 6) + b.from * long;
            cell(b.bed, x, cy - bh / 2, (b.to - b.from) * long, bh, x + 13, cy, Math.min(sizeOf(b.bed), bh * 0.95));
          }
        }));
      });
      top += tall + NAME + UNDER;
    }
    return h('div.np-pr-gardens', picture(marks, WIDE, Math.max(least, high)));
  }
  function picture(marks, w, tall, more) {
    const el = s('svg', { viewBox: `0 0 ${f(w)} ${f(tall)}`, 'aria-hidden': 'true', ...more }, marks);
    el.style.width = `${f(w)}pt`;
    el.style.height = `${f(tall)}pt`;
    return el;
  }

  // ── the list ──
  const bedTags = beds => beds.map(b => h('i.np-pr-no', { 'data-long': String(b.bed).length > 2 }, String(b.bed)));
  /** A number stands in a disc; a name, as crates have, in a pill as long as it is. */
  const tagWide = b => (String(b.bed).length > 2 ? String(b.bed).length * 6.8 + 18 : 23.5);
  const blank = () => h('u.np-pr-blank');   // a figure the plan can't give: the grower writes it
  const amount = l => (l.n > 0 ? l.unit === 'g' ? [h('b', num(l.n, l.n < 10 ? 1 : 0)), ' g'] : [h('b', num(l.n)), ` ${l.n === 1 ? l.unit.replace(/s$/, '') : l.unit}`] : null);
  /** A note for some of a line's beds, or some of its varieties, says which. */
  const notesOf = l => notes(l.jobs.map(j => ({ id: j.p.id, kind: j.kind, who: l.beds.length > 1 ? `${j.r.tw ? 'Tower' : /^\d/.test(j.bed.bed) ? 'Bed' : ''} ${j.bed.bed}`.trim() : j.r.c.vname || cap(cropWords(j.r.c)) })));
  const jobOf = l => [`${l.did} `, l.name ? [h('b', l.name), l.crop ? ` ${l.crop}` : ''] : h('b', l.crop)];
  /** cols: 'rows' where a bed of the day is measured, 'many' where there is only an amount to say, '' where there is only a crop to clear. A bed with no rows has the room of all three columns. */
  function row(l, cols) {
    const page = l.several ? h('span.np-pr-ref') : null, wide = cols === 'rows' && !l.lay;
    const rows = l.size ? l.size.rows : l.part ? l.part.count : l.lay ? l.lay.rows : 0, size = l.size ? h('span', ` × ${num(l.size.ft, 1)} ft`) : null, note = noteEl(notesOf(l));
    const el = h('p.np-pr-row', { 'data-cols': cols, 'data-wide': wide, 'data-note': !!note, dataset: { hook: 'field-line', beds: l.beds.map(b => b.id).join(' '), did: l.did } }, h('span.np-pr-beds', bedTags(l.beds)),
      cols === 'rows' && l.lay ? [h('span.np-pr-gap', h('b', num(rows)), rows > 1 ? [' rows', size, ', ', l.lay.gap ? h('b', num(l.lay.gap, 1)) : blank(), h('b', ' in')] : [' row', size]), h('span.np-pr-gap', h('b', `${num(l.lay.inRow, 1)} in`))] : null,
      h('span.np-pr-job', jobOf(l), l.part ? `, ${sideWords(l.lay.rows, l.part).toLowerCase()}` : null, page), cols ? h('span.np-pr-many', amount(l)) : null, note, box());
    return { el, page };
  }
  /** Work that waits: its place and what it waits for, in words, and no box. */
  function heldRow(l) {
    const note = noteEl(notesOf(l));
    return h('p.np-pr-row.np-pr-held', { 'data-note': !!note, dataset: { hook: 'field-held', beds: l.beds[0].id, did: l.did } }, h('span.np-pr-beds', bedTags(l.beds)), h('span', h('span', jobOf(l)), h('span', `${l.garden.name}. ${root.LRFSowView.freeWords(l.free)}`)), note, h('span.np-pr-many', amount(l)));
  }
  const columns = cols => h('p.np-pr-row.np-pr-cols', { 'data-cols': cols }, h('span', 'Bed'), cols === 'rows' ? [h('span', 'Rows'), h('span', 'Plants apart')] : null, h('span', 'Crop and job'), cols ? h('span.np-pr-many', 'How many') : null, h('span', 'Done'));

  // ── a bed's end, as a builder draws it: rows as bands, three plants a row, measures outside the bed ──
  /** A measure: a thin line with a slanted stroke at each mark, the figure beside it. at: the marks; an empty figure is a line to write on. */
  function measure(at, off, words, { down, size = 14 } = {}) {
    const to = (a, b) => (down ? `${f(b)} ${f(a)}` : `${f(a)} ${f(b)}`), slant = down ? -2.6 : 2.6;
    const marks = [s('path', { d: `M${to(at[0], off)}L${to(at[at.length - 1], off)}${at.map(a => `M${to(a, off - 4.5)}L${to(a, off + 4.5)}M${to(a - 2.6, off + slant)}L${to(a + 2.6, off - slant)}`).join('')}`, fill: 'none', stroke: INK, 'stroke-width': 0.8 })];
    words.forEach((word, i) => {
      if (word == null) return;
      const mid = (at[i] + at[i + 1]) / 2, reach = Math.min(13, Math.abs(at[i + 1] - at[i]) / 2 - 3);
      if (word === '') marks.push(s('path', { d: `M${f(mid - reach)} ${f(off + 20)}H${f(mid + reach)}`, stroke: INK, 'stroke-width': 1 }));
      else marks.push(down ? text(word, off + 9, mid + size * 0.36, size, { 'font-weight': 700 }) : text(word, mid, off + 17, size, { 'text-anchor': 'middle', 'font-weight': 700 }));
    });
    return marks;
  }
  const feet = inches => {
    const all = Math.round(inches), ft = Math.floor(all / 12), left = all % 12;
    return left ? `${ft} ft ${left} in` : `${ft} ft`;
  };
  let made = 0;
  /** k: points to an inch; long: inches of bed shown. tones: each row's own, where the rows are different varieties; null for a row that is not planted that day, which is drawn empty. next: where the next variety starts, in inches. */
  function bedEnd(l, k, long, { tones = [], next, plants = 3 } = {}) {
    const W = l.w * k, H = long * k, gap = l.gap || (l.rows > 1 ? l.w / l.rows : 0), edge = (l.w - gap * (l.rows - 1)) / 2, xs = Array.from({ length: l.rows }, (_, i) => (edge + i * gap) * k);
    const band = Math.min(8, Math.max(3.2, (l.rows > 1 ? gap : 20) * 0.42), Math.max(1.8, 1.7 * edge)) * k, first = l.inRow / 2, y = i => H - (first + i * l.inRow) * k, id = `npf${++made}`, mid = W / 2;
    const shown = Math.max(1, Array.from({ length: plants }, (_, i) => i).filter(i => first + i * l.inRow < long - 1).length), dot = Math.min(3.4, Math.max(2.1, l.inRow * k * 0.16), band * 0.36);
    const marks = [s('defs', s('clipPath', { id }, s('rect', { width: f(W), height: f(H) }))),
      s('g', { 'clip-path': `url(#${id})` }, xs.map((x, i) => s('rect', { x: f(x - band / 2), y: -9, width: f(band), height: f(H + 9 - Math.min(first * 0.4, 2) * k), rx: f(Math.min(band / 2, 6)), fill: tones[i] === null ? '#fff' : tones[i] || GREY, stroke: INK, 'stroke-width': 0.45, 'stroke-dasharray': tones[i] === null ? '3 3' : null }))),
      s('path', { d: `M0 0V${f(H)}H${f(W)}V0`, fill: 'none', stroke: INK, 'stroke-width': 1.5, 'stroke-linejoin': 'round' }),
      s('path', { d: `M-7 0H${f(mid - 5)}L${f(mid - 2)} -6L${f(mid + 2)} 6L${f(mid + 5)} 0H${f(W + 7)}`, fill: 'none', stroke: INK, 'stroke-width': 0.8 }),   // the bed goes on past here
      xs.filter((x, i) => tones[i] !== null).flatMap(x => Array.from({ length: shown }, (_, i) => s('circle', { cx: f(x), cy: f(y(i)), r: f(dot), fill: INK })))];
    if (next) marks.push(s('path', { d: `M0 ${f(H - next * k)}H${f(W)}`, stroke: INK, 'stroke-width': 1.5 }), text(feet(next), W + 9, H - next * k + 4, 11.5, { 'font-weight': 600 }));
    const room = Math.min(edge, l.rows > 1 ? gap : 99) * k >= 33, said = v => num(v, 1) + (room ? ' in' : ''), inside = Array.from({ length: l.rows - 1 }, () => (l.gap ? said(l.gap) : ''));
    marks.push(measure([0, ...xs, W], H + 13, [l.gap === 0 ? '' : said(edge), ...inside, l.gap === 0 ? '' : said(edge)]));
    const steps = Math.min(shown - 1, 2), tight = l.inRow * k < 14.5 && steps > 0, along = `${num(l.inRow, 1)} in`;
    marks.push(measure([H, ...Array.from({ length: steps + 1 }, (_, i) => y(i))].reverse(), W + 13, tight ? [along, ...Array.from({ length: steps }, () => null)] : [...Array.from({ length: steps }, () => along), `${num(first, 1)} in`], { down: true, size: l.inRow * k < 20 ? 12 : 14 }));
    return picture(marks.flat(3), W + 55, H + 34);
  }
  const DEEP = 188;   // how much paper a bed's end takes under two lines of words, so that two stand over one another on a page folded in half
  const twoPlants = inRow => 1.5 * inRow + 2;   // inches of bed that show two plants of a row, so that the figure between them is said
  /** A spacing's words, the whole width of its half of the page, and under them the bed's end in the room they leave. */
  function spacingCell({ lay, part, crops, at }) {
    const where = [...at].map(([garden, beds]) => `${garden} ${[...new Set(beds)].sort(inOrder).join(', ')}`).join('; '), words = [h('p', h('b', cap(crops.join(', ')))), h('p', part ? `${sideWords(lay.rows, part)}: ${where}` : where)];
    const el = h('div.np-pr-cell', { dataset: { hook: 'field-spacing' } }, words);
    el.style.width = `${(WIDE - GAP) / 2}pt`;
    return { el, draw() {
      const deep = Math.max(90, DEEP + 36 - words.reduce((sum, p) => sum + p.offsetHeight, 0) * 0.75), k = Math.min(4.05, 194 / lay.w, deep / twoPlants(lay.inRow));
      el.append(bedEnd(lay, k, deep / k, { tones: part ? tonesOf(lay.rows, [{ ...part, tone: GREY }]) : [] }));
    } };
  }
  /** A tone for each row of a bed, null for the ones none of the parts holds. */
  const tonesOf = (rows, parts) => Array.from({ length: rows }, (_, i) => (parts.find(q => i >= q.start && i < q.start + q.count) || { tone: null }).tone);
  /** Two across and two down, so that the fold falls between them. */
  function spacingPages(paper, iso, cells, head) {
    for (let i = 0; i < cells.length; i += 4) {
      paper.page(iso);
      cells.slice(i, i + 4).forEach(({ el, draw: drawEnd }, j) => {
        el.style.left = `${j % 2 ? (WIDE + GAP) / 2 : 0}pt`;
        el.style.top = `${j > 1 ? FOLD + 14 - head : 12}pt`;
        paper.body.append(el);
        drawEnd();
      });
    }
  }

  // ── a bed with several varieties ──
  function trayWords(p) {
    const { sowings, all } = root.LRFTrayMap.standing(root.LRFSowView.figures().list, [p.id]), at = all ? [...new Set(sowings.flatMap(x => x.trays.map(t => t.at)))].filter(n => n != null).sort((a, b) => a - b) : [];
    return at.length ? `, ${sowings[0].line.kind === 'rockwool' ? 'sheet' : 'tray'}${at.length > 1 ? 's' : ''} ${at.map(num).join(' and ')}` : '';
  }
  const rowWords = lay => (lay.rows > 1 ? [`${num(lay.rows)} rows, `, lay.gap ? num(lay.gap, 1) : blank(), ' in'] : ['1 row']);
  const layWords = lay => [...rowWords(lay), `; plants ${num(lay.inRow, 1)} in`];
  /** The whole bed to scale with each variety's stretch or rows, their names level with their middles, and the bed's end beside it. */
  function bedPage(paper, iso, l) {
    const e = App.state.engine, [bed] = l.beds, wide = +bed.w * 12, tall = +bed.l * 12, top = 58, X = 58, H = Math.min(552, 100 / wide * tall), W = H / tall * wide, y = v => H - v / tall * H, scale = W / wide;
    const parts = l.several.flatMap(k => k.jobs.map(j => ({ ...j, lay: k.lay, at: e.footprint(j.p, j.r) }))).sort((a, b) => a.at.a0 - b.at.a0 || a.at.x0 - b.at.x0), lay = parts[0].lay, two = parts.some(m => m.at.x1 - m.at.x0 < 0.99);
    paper.page(iso);
    paper.body.append(h('div.np-pr-title', { dataset: { hook: 'field-bed', bed: bed.id } }, h('b', l.garden.name), bedTags(l.beds), h('span', [`${num(+bed.w, 1)} by ${num(+bed.l, 1)} ft`, l.n ? `${num(l.n)} ${l.unit}` : ''].filter(Boolean).join(', '))));
    const marks = [], put = (el, left, at, w) => {
      if (w) el.style.width = `${f(w)}pt`;
      el.style.left = `${f(left)}pt`;
      el.style.top = `${f(at)}pt`;
      paper.body.append(el);
    };
    parts.forEach((m, i) => {
      const gap = m.lay.gap || m.lay.w / m.lay.rows, edge = (m.lay.w - gap * (m.lay.rows - 1)) / 2, { start, count } = m.held = m.at.rows || { start: 0, count: m.lay.rows }, band = Math.max(3, Math.min(9, gap * 0.42) * scale);
      m.top = y(m.at.a1 * 12);
      m.end = y(m.at.a0 * 12);
      m.tone = two && i % 2 ? '#fff' : GREY;
      for (let c = start; c < start + count; c++) {
        marks.push(s('rect', { x: f(X + (edge + c * gap) * scale - band / 2), y: f(m.top + 4), width: f(band), height: f(Math.max(4, m.end - m.top - 8)), rx: f(band / 2), fill: m.tone, stroke: INK, 'stroke-width': 0.45 }));
      }
    });
    for (const v of new Set([0, ...parts.map(m => (m.at.a0 < 0.2 ? 0 : m.at.a0)), +bed.l])) {
      const end = v === 0 || v === +bed.l;
      marks.push(s('path', { d: `M${X - 6} ${f(y(v * 12))}H${f(X + W + (two ? 0 : 20))}`, stroke: INK, 'stroke-width': end ? 1.4 : 0.9 }), text(feet(v * 12), X - 10, y(v * 12) + (v === 0 ? -1 : v === +bed.l ? 9 : 4), 11.5, { 'text-anchor': 'end', 'font-weight': 600 }));
    }
    marks.push(s('rect', { x: X, y: 0, width: f(W), height: H, fill: 'none', stroke: INK, 'stroke-width': 1.4 }));
    if (bed.orient === 'NS') marks.push(text('North', X + W / 2, -6, 11.5, { 'text-anchor': 'middle' }), text('South', X + W / 2, H + 14, 11.5, { 'text-anchor': 'middle' }));
    put(picture(marks, X + W, H, { class: 'np-pr-at' }), 0, top);
    // names beside their stretch, pushed apart where stretches are short, never past the page
    const least = Math.min(48, H / parts.length), seats = parts.map(m => {
      const beside = parts.filter(q => q.at.a0 === m.at.a0);   // on the same stretch, in rows of their own
      return { m, mid: (m.top + m.end) / 2 + (beside.indexOf(m) - (beside.length - 1) / 2) * 70 };
    }).sort((a, b) => a.mid - b.mid);
    seats.forEach((q, i) => {
      q.mid = Math.max(q.mid, i ? seats[i - 1].mid + least : least / 2);
    });
    for (let i = seats.length - 1, floor = H - least / 2; i >= 0; i--, floor = seats[i + 1] && seats[i + 1].mid - least) seats[i].mid = Math.min(seats[i].mid, floor);
    for (const { m, mid } of seats) {
      const side = sideWords(m.lay.rows, m.held);
      const mine = l.did === 'Sow' ? amount({ n: m.n, unit: m.unit }) : [`${num(m.r.plants)} plants`, trayWords(m.p)];
      put(h('div.np-pr-name', { dataset: { line: m.p.id } }, two ? h('i.np-sheet-box.np-pr-tone', { style: { background: m.tone } }) : null, h('div', h('b', m.r.c.vname || cap(cropWords(m.r.c))), h('span', two ? side : cap(cropWords(m.r.c))), h('span', mine), l.lay ? null : h('span', layWords(m.lay))), box()), X + W + 20, top + mid - 23, 350 - 12 - X - W - 20);
    }
    if (!l.lay) return;   // each its own spacing: they stand on the page of spacings
    const near = parts.find(m => m.at.a0 * 12 > 1), stretch = (parts[0].at.a1 - parts[0].at.a0) * 12, short = !two && near && stretch < 90, left = 350, long = short ? near.at.a0 * 12 + 10 : Math.min(Math.max(72, twoPlants(lay.inRow)), tall), tones = tonesOf(lay.rows, parts.filter(m => m.at.a0 === parts[0].at.a0).map(m => ({ ...m.held, tone: m.tone })));
    const end = bedEnd(lay, Math.min((WIDE - left - 56) / lay.w, (H - 60) / long), long, { tones, next: short ? near.at.a0 * 12 : null, plants: short ? Math.max(1, Math.floor(stretch / lay.inRow)) : 3 });
    put(h('div.np-pr-cell.np-pr-near', h('p', h('b', rowWords(lay))), h('p', h('b', `Plants ${num(lay.inRow, 1)} in`)), end), left, top);
  }

  // ── a day ──
  function drawDay(paper, iso, jobs) {
    const list = lines(iso, jobs), waiting = held(iso, jobs), cols = list.some(l => l.lay) ? 'rows' : list.some(l => l.n) ? 'many' : '', gardens = [...new Set(list.map(l => l.garden))], today = new Set(list.flatMap(l => l.beds.map(b => b.id)));
    paper.page(iso);
    // the drawing and the lines share the page: lines of 30 points where there is room, 22.7 on the fullest day, and then the towers' strip goes, as a tower is found by its number
    const first = paper.pages.length, PT = 0.75, head = (paper.body.getBoundingClientRect().top - paper.body.parentElement.getBoundingClientRect().top) * PT, HEADING = 20;
    const long = list.some(l => l.size) ? 132 : 95, bed = l => l.beds.reduce((w, b) => w + tagWide(b), 8), widest = of => Math.min(196, Math.max(30, ...of.map(bed))), beds = widest(list.filter(l => cols !== 'rows' || l.lay)), deep = l => Math.ceil(bed(l) / (cols === 'rows' && !l.lay ? beds + long + 71 : beds)), many = list.some(l => l.n >= 1000) ? 40 : 28;   // a garden's worth of beds to clear takes a second row of numbers
    const under_ = l => notesOf(l).reduce((sum, w) => sum + 14 * Math.ceil(w.length / 80), 0), more = [...list, ...waiting].reduce((sum, l) => sum + under_(l), waiting.length ? 30 + 36 * waiting.length : 0);   // the notes, and what waits for its bed
    const full = paper.body.clientHeight * PT - 9 - 14 - 22 - 3 - gardens.length * HEADING, n = list.reduce((sum, l) => sum + deep(l), 0), all = gardenRows(gardens, true), room = (full - more - gardenRows(gardens, false).least) / n < 22.7 ? full : full - more, plan = (room - all.least) / n < 23.9 ? gardenRows(gardens, false) : all, { least } = plan;   // where a second page is needed anyway, what comes last goes over
    const most = gardens.length === 1 ? 230 : 260, want = Math.max(least, Math.min(most, least * 1.3)), line = Math.min(30, Math.max(22.7, (room - want) / n));
    let high = Math.max(least, Math.min(most, room - line * n));
    // the fold falls between two lines, not through one
    const at = [];
    let y = head + 9 + high + 14 + 22;
    list.forEach((l, i) => {
      at.push(y);
      if (!i || l.garden !== list[i - 1].garden) y += HEADING;
      y += line * deep(l) + under_(l);
    });
    const nudge = [...at, y].map(v => FOLD - v).sort((a, b) => Math.abs(a) - Math.abs(b))[0];
    if (high + nudge >= least && high + nudge <= room - line * n + 0.1) high += nudge;
    const wide = el => {
      el.style.setProperty('--np-pr-beds', `${f(beds)}pt`);
      el.style.setProperty('--np-pr-rows', `${long}pt`);
      el.style.setProperty('--np-pr-figure', `${many}pt`);
      return el;
    };
    if (list.length) paper.body.append(drawGardens(plan, today, high), wide(columns(cols)));
    const refs = [], els = [], gardenAt = new Map(), WAITS = 'On hold';
    list.forEach((l, i) => {
      const { el, page } = row(l, cols);
      wide(el);
      el.style.setProperty('--np-pr-line', `${f(line)}pt`);
      el.toggleAttribute('data-tight', line < 26);
      el.toggleAttribute('data-last', i === list.length - 1);
      el.toggleAttribute('data-next', l.beds.length === 1 && !!list[i + 1] && list[i + 1].beds[0] === l.beds[0]);   // out and in again: a bed's steps stay on one page
      gardenAt.set(el, l.garden.name);
      if (page) {
        page.textContent = ', page 00';
        refs.push(page);
      }
      if (!i || l.garden !== list[i - 1].garden) els.push(h('p.np-pr-garden.np-sheet-head', h('b', l.garden.name)));
      els.push(el);
    });
    waiting.forEach((l, i) => {
      const el = heldRow(l);
      el.style.setProperty('--np-pr-beds', `${f(widest(waiting))}pt`);
      el.toggleAttribute('data-last', i === waiting.length - 1);
      gardenAt.set(el, WAITS);
      if (!i) els.push(h('p.np-pr-garden.np-pr-waits.np-sheet-head', h('b', WAITS)));
      els.push(el);
    });
    // a long name takes two small lines, never cut
    const settle = some => some.map(el => el.querySelector('.np-pr-job')).filter(job => job && job.scrollWidth > job.clientWidth).forEach(job => job.setAttribute('data-long', ''));
    const under = headed => {
      const next = els.find(el => gardenAt.has(el) && !el.isConnected);
      return [gardenAt.get(next) === WAITS ? null : wide(columns(cols)), headed ? null : h('p.np-pr-garden', h('b', `${gardenAt.get(next)}, continued`))].filter(Boolean);
    };
    paper.lines(els, { settle, under });
    // each spacing of the day once, with the beds it is for
    const spacings = new Map();
    const each = list.flatMap(l => (l.several ? (l.lay ? [] : l.several.map(k => ({ ...l, lay: k.lay, part: k.part === 'mixed' ? null : k.part, crop: cropWords(k.c) }))) : l.lay ? [l] : []));
    for (const l of each) {
      const key = JSON.stringify([l.lay, l.part || null]), q = spacings.get(key) || { lay: l.lay, part: l.part, crops: [], at: new Map() };
      if (!q.crops.includes(l.crop)) q.crops.push(l.crop);
      q.at.set(l.garden.name, [...(q.at.get(l.garden.name) || []), ...l.beds.map(b => b.bed)]);
      spacings.set(key, q);
    }
    spacingPages(paper, iso, [...spacings.values()].map(spacingCell), head);
    list.filter(l => l.several).forEach((l, i) => {
      bedPage(paper, iso, l);
      refs[i].textContent = `, page ${paper.pages.length}`;
    });
    return first;
  }
  function draw(host, form, list) {
    const paper = new Paper.Paper(host, { hook: 'field-sheet', form, name: 'Field' }), all = work();
    for (const iso of list) drawDay(paper, iso, all.get(iso));
    return paper.end();
  }
  root.LRFFieldSheet = { id: 'field', page: 'map', name: 'Field', forms: [['field', 'Field']], days, draw, lines, free, held, work, cropWords, none: { field: 'No work in the field' } };
})(window);

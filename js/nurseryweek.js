/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The Nursery's This week (#1301), on a computer and on a phone: the week's nursery work by the tray that is filled, with the tray drawn
 * beside what goes in it and one key a tray. A variety pressed opens its own answers, a tray pressed is drawn large. What stands on the
 * page, and what a press records, is Tasks' own (LRFSowView.desk, js/sowview.js): the same sowings, the same questions, the same Undo.
 * js/traymap.js says which rows of which tray each variety takes. js/traysview.js puts the page on screen under the Nursery's head.
 *
 * A row pressed on a drawn tray is the last one sowed: what stands above it is recorded, a variety stopped part-way with the seed that went
 * in, and the rest stays on the list. A sowing not sown by the row, or recorded in part already, is answered down to its end.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, P = root.LRFParts, TM = root.LRFTrayMap, T = root.LRFTrays;
  const { h, s, num, clear, add, day } = UI;
  const Desk = () => root.LRFSowView.desk;
  const d = iso => E.s2d(iso);
  const plural = (n, one, many) => `${num(n)} ${n === 1 ? one : many || one + 's'}`;
  const onPhone = () => document.body.classList.contains('phone');
  const FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const plus = (iso, n) => E.d2s(E.addDays(d(iso), n));
  const diff = (a, b) => E.dayDiff(d(a), d(b));
  const weekday = iso => FULL[d(iso).getDay()];
  const short = iso => `${UI.DAYS[d(iso).getDay()]} ${d(iso).getDate()}`;
  const list = words => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`);
  const wide = () => root.matchMedia('(min-width: 2400px)').matches;

  // what stands open beside the list: { what: 'tray' | 'job' | 'ready', key: a job on it, stop: the last row sown, { key: its job, rows: how many
  // of that job's rows, or null for all of it }, or null }
  let open = null, typed = null, focusOn = null;

  // ── the jobs on screen, by the tray that is filled ──
  const isOpen = t => t.state === 'open' || t.state === 'part';
  const wordOf = g => (g.wool ? 'sheet' : 'tray');
  const cap = x => x.charAt(0).toUpperCase() + x.slice(1);
  const seedsACell = l => (l.kind === 'live' ? App.state.engine.liveSow(l.crop).perCell : l.batch ? l.batch.seedsPerCell : 0) || 0;
  /** Seed of several sowings in one phrase: seeds together, weight beside it. */
  /** The seed a sowing still takes: of one recorded in part, what is left. */
  const leftOf = t => (t.line.state === 'part' || t.line.begun ? t.line.openAmount : t.line.amount);
  /** All a sowing takes, also what is in already of one stopped part-way. */
  const wholeOf = t => (t.line.state === 'part' ? t.line.openAmount : t.line.amount);
  const begun = t => !!t.sow && !!t.line.begun;
  function seedWords(jobs, amount = leftOf) {
    const by = new Map();
    for (const t of jobs) if (t.sow && amount(t) > 0) by.set(t.line.unit, (by.get(t.line.unit) || 0) + amount(t));
    return [...by].map(([unit, n]) => Desk().amountText(n, unit)).join(', ');
  }
  /**
   * One group is what is answered with one key: a tray and the varieties on it, several trays of one variety, the live trays of a size,
   * or a day's potting up or hardening off. Trays one sowing runs across stand in one group, because that sowing can only be recorded
   * whole. { kind, day, wool, trays: [{ t, at, of, size }], jobs: every job on it, open, done, title, sub, sown, whole }
   */
  function groupsOf(jobs) {
    const out = [], byKey = new Map(jobs.map(t => [t.key, t])), at = new Map(jobs.map((t, i) => [t.key, i]));
    const make = (kind, date, mine, more = {}) => out.push({ kind, day: date, trays: [], wool: false, ...more, jobs: mine });
    const drawn = new Set();
    for (const date of [...new Set(jobs.filter(t => t.sow && t.id !== 'live').map(t => t.line.date))]) {
      const sets = [];
      for (const t of root.LRFTrayMapView.dayTrays(date)) {
        const keys = t.parts.map(p => p.key).filter(k => byKey.has(k));
        if (!keys.length) continue;
        const near = sets.find(x => keys.some(k => x.keys.has(k)));
        if (near) { near.trays.push(t); keys.forEach(k => near.keys.add(k)); } else sets.push({ trays: [t], keys: new Set(keys) });
      }
      for (const x of sets) {
        x.keys.forEach(k => drawn.add(k));
        make('trays', date, [...x.keys].map(k => byKey.get(k)), { trays: x.trays.map(t => ({ t, at: t.at, of: t.of })), wool: x.trays[0].wool });
      }
    }
    const together = (kind, mine, key) => {
      const by = new Map();
      for (const t of mine) { const k = key(t); by.set(k, [...(by.get(k) || []), t]); }
      for (const same of by.values()) make(kind, same[0].sow ? same[0].line.date : same[0].due, same);
    };
    together('live', jobs.filter(t => t.id === 'live'), t => { const how = App.state.engine.liveSow(t.line.crop); return `${t.line.date}|${how.how === 'cells' ? how.cells : 'open'}|${isOpen(t)}`; });
    together('pots', jobs.filter(t => t.sow && t.id !== 'live' && !drawn.has(t.key)), t => `${t.line.date}|${isOpen(t)}`);
    for (const id of ['potup', 'harden']) together(id, jobs.filter(t => t.id === id), t => `${t.due}|${isOpen(t)}|${isOpen(t) ? '' : t.on}`);
    for (const g of out) finish(g);
    tellApart(out);
    return out.sort((a, b) => a.day.localeCompare(b.day) || Math.min(...a.jobs.map(t => at.get(t.key))) - Math.min(...b.jobs.map(t => at.get(t.key))));
  }
  /**
   * What fills it, in a name the same on the head, the key, the picker and the open tray: "Stock tray", "3 Lettuce sheets", "Tomato pots".
   * One crop gives its name; two or more share a tray only where they are sown together, and that tray is said to be shared.
   */
  function called(g, word, n) {
    const crops = [...new Set(g.jobs.map(t => t.line.crop.name))], one = crops.length === 1 ? `${T.short(crops[0])} ${word}` : g.trays.length && g.kind !== 'live' ? `shared ${word}` : word;
    return n === 1 ? cap(one) : `${n ? `${num(n)} ` : ''}${n ? one : cap(one)}s`;
  }
  /** Two groups of one day never carry one name: a numbered tray then says its crop, any other its variety. */
  function tellApart(groups) {
    const by = new Map();
    for (const g of groups) if (g.kind === 'trays') { const k = `${g.day}|${g.title}`; by.set(k, [...(by.get(k) || []), g]); }
    for (const same of by.values()) if (same.length > 1) for (const g of same) {
      const crops = [...new Set(g.jobs.map(t => t.line.crop.name))];
      if (g.numbered && crops.length === 1) g.title = `${T.short(crops[0])} ${g.title.charAt(0).toLowerCase()}${g.title.slice(1)}`;
      else if (!g.numbered && g.jobs.length === 1) g.title = `${g.trays.length > 1 ? `${num(g.trays.length)} ` : ''}${g.jobs[0].line.name} ${wordOf(g)}${g.trays.length > 1 ? 's' : ''}`;
      g.sown = `${g.title} sown`;
    }
  }
  /** What a group is called, what its key says, and how it is drawn. */
  function finish(g) {
    g.open = g.jobs.filter(isOpen);
    g.done = g.jobs.filter(t => !isOpen(t));
    const seeds = seedWords(g.jobs, wholeOf);
    if (g.kind === 'live') {
      const how = App.state.engine.liveSow(g.jobs[0].line.crop);
      for (const t of g.jobs) {
        const n = Math.ceil(t.line.trays - 1e-9), one = root.LRFTrayMapView.liveTray(t.line) || { plain: true, cells: how.how === 'cells' ? how.cells : 1, rows: 1, cols: 1, parts: [{ key: t.key, line: t.line, from: 1, to: 1, state: t.state === 'skipped' ? 'skipped' : t.state }] };
        for (let i = 0; i < n; i++) g.trays.push({ t: one, at: 0, of: 1 });
      }
      g.size = how.how === 'cells' && how.cells > 0 ? num(how.cells) : '';
      const n = g.trays.length;
      g.title = n === 1 ? 'Live tray' : `${num(n)} live trays`;
      g.sub = g.size ? `${g.size} cells${n > 1 ? ' each' : ''}` : `open tray${n > 1 ? 's' : ''}`;
      g.seeds = seeds;
      g.sown = `${g.title} sown`;
      return;
    }
    if (g.kind === 'trays') {
      const n = g.trays.length, { t, of } = g.trays[0], word = wordOf(g);
      g.size = num(t.cells);
      g.numbered = of > n;   // some of a larger set: named by the number the planner gives it, on Tasks and on paper too
      const ats = g.trays.map(x => num(x.at)), named = `${word}${n > 1 ? 's' : ''} ${list(ats)}`;
      // a set of its own has no number to say: Tasks and the printed sheet count from 1 again in every set, so a day's count would clash with theirs
      g.title = g.numbered ? cap(named) : called(g, word, n);
      g.sub = `${g.size} cells${n > 1 ? ' each' : ''}${g.wool ? ', rockwool' : ''}`;
      g.seeds = seeds;
      g.sown = `${g.title} sown`;
      return;
    }
    if (g.kind === 'pots') {
      const n = g.jobs.reduce((k, t) => k + (t.line.batch ? t.line.batch.cells : 0), 0), pots = g.jobs.every(t => t.line.batch && t.line.batch.medium === 'pots');
      g.title = called(g, pots ? 'pot' : 'tray', 0);
      g.sub = plural(n, pots ? 'pot' : 'cell');
      g.seeds = seeds;
      g.sown = `${g.title} sown`;
      return;
    }
    const pot = g.kind === 'potup', pots = g.jobs.reduce((n, t) => n + (t.line.pots || 0), 0), n = g.open.length || g.jobs.length;
    g.title = pot ? 'Pot up' : 'Harden off';
    const sizes = pot ? [...new Set(g.jobs.map(t => +t.line.crop.potSize || 4.5))] : [];
    g.sub = pot ? `${plural(pots, 'pot')}${sizes.length === 1 ? `, ${num(sizes[0], 2)} in` : ''}` : plural(g.jobs.length, 'crop');
    g.sown = pot ? 'Potted up' : n === 2 ? 'Both out' : n > 2 ? `All ${num(n)} out` : 'Out';
  }
  const holds = (g, key) => g.jobs.some(t => t.key === key);
  /** The rows of the trays a job takes: [{ tray, p }]. */
  const partsOf = (g, t) => (g.kind === 'trays' ? g.trays.flatMap(x => x.t.parts.filter(p => p.key === t.key).map(p => ({ x, p }))) : []);
  const rowsWord = p => (p.from === p.to ? `Row ${num(p.from)}` : `Rows ${num(p.from)} to ${num(p.to)}`);
  /** Where on its trays, or how many of them: one line, or one a tray where the sowing runs on. */
  function whereOf(g, t) {
    const l = t.line, mine = partsOf(g, t);
    if (g.kind === 'live') return [plural(Math.ceil(l.trays - 1e-9), 'tray')];
    if (!mine.length) return Desk().handling(t).filter(Boolean);
    if (g.jobs.length === 1 && !g.numbered && g.trays.every(x => x.t.parts.length === 1)) return [`${plural(l.batch.rowsSown, 'row')} of ${num(mine[0].x.t.cols)}`];
    if (g.trays.length === 1) return [rowsWord(mine[0].p)];
    const word = cap(wordOf(g));
    return mine.map(({ x, p }) => `${word} ${num(x.at)}, ${rowsWord(p).toLowerCase()}`);
  }
  const howOf = t => { const n = seedsACell(t.line); return n ? `${plural(+n.toFixed(1), 'seed')} a cell` : ''; };

  // ── the tray, drawn. Its soft colors are for trays only: a kind keeps one color through what is on screen ──
  let colors = new Map();
  function paintKinds(groups) {
    colors = new Map();
    const kinds = new Map();
    for (const g of groups) for (const t of g.jobs) {
      const kind = t.line.variety ? t.line.variety.id : 'c:' + t.line.crop.id;
      if (!kinds.has(kind)) kinds.set(kind, `var(--np-fruit-${kinds.size % 12 + 1})`);
      colors.set(t.key, kinds.get(kind));
    }
    paintBeside(groups);
  }
  /** A variety sown on an earlier day beside one stopped part-way fills its rows still, though its job is not on this day's list. */
  function paintBeside(groups) {
    for (const g of groups) if (g.kind === 'trays') for (const { t } of g.trays) for (const p of t.parts) if (!colors.has(p.key)) colors.set(p.key, `var(--np-fruit-${new Set(colors.values()).size % 12 + 1})`);
  }
  const chip = key => h('i.np-chip', { style: { background: colors.get(key) }, 'aria-hidden': 'true' });
  const isBegun = g => g.jobs.some(t => t.state === 'done' || begun(t));
  /** The places a group can be stopped at, in the order it is sown: every row still to sow of a sowing that can be stopped among its rows, else its end. */
  function stopsOf(g) {
    return g.open.flatMap(t => {
      const all = Desk().rowsToStop(t), from = t.line.rowsIn || 0;
      return all ? Array.from({ length: all - from }, (_, i) => ({ t, key: t.key, rows: from + i + 1 < all ? from + i + 1 : null })) : [{ t, key: t.key, rows: null }];
    });
  }
  const sameStop = (a, b) => !!a && !!b && a.key === b.key && a.rows === b.rows;
  /**
   * How many of a part's rows are lit, from its first: all of them on a tray not begun; once some of it is sown, or a row is pressed, only
   * what is sown or meant.
   */
  function litOf(g, stop) {
    const upTo = stop ? g.jobs.findIndex(t => t.key === stop.key) : -1, some = isBegun(g);
    return p => {
      const t = g.jobs.find(x => x.key === p.key), all = p.to - p.from + 1;
      if (p.state === 'skipped') return 0;
      if (!t) return p.state === 'done' ? all : 0;
      if (!isOpen(t) || (!stop && !some) || g.jobs.indexOf(t) < upTo) return all;
      if (stop && t.key === stop.key) return stop.rows == null ? all : Math.max(0, Math.min(all, stop.rows - p.first));
      return p.sown || 0;
    };
  }
  const DOTS = { 1: [[0.5, 0.5]], 2: [[0.33, 0.5], [0.67, 0.5]], 3: [[0.5, 0.3], [0.3, 0.66], [0.7, 0.66]] };
  /**
   * One tray, every cell, in `w` by `ht`: a 10 × 20 tray is the same outside whatever its cells. o.lit: how many rows of a part are lit; o.dots: a
   * dot a seed, up to three a cell; o.rows: the row numbers; o.mark: a line under the last row lit. A plain tray (sown all over, or with cells no
   * tray here has) is one piece: no dots, no rows.
   */
  function drawTray(t, w, ht, o) {
    const m = o.dots ? 8 : 4, gap = o.dots ? 3 : 1.5, x0 = o.rows ? 26 : 0, cw = (w - 2 * m + gap) / t.cols, ch = (ht - 2 * m + gap) / t.rows;
    const svg = s('svg.np-tray-pic', { width: x0 + w, height: ht, viewBox: `0 0 ${x0 + w} ${ht}`, 'aria-hidden': 'true' }, s('rect.np-tray-rim', { x: x0, width: w, height: ht, rx: o.dots ? 11 : 6 }));
    const cells = (from, to, cls, style) => {
      const g = s('g', { class: cls });
      if (style) g.style.fill = style;
      for (let r = from - 1; r < to; r++) for (let c = 0; c < t.cols; c++) g.append(s('rect', { x: x0 + m + c * cw, y: m + r * ch, width: cw - gap, height: ch - gap, rx: Math.min(cw, ch) * 0.2 }));
      return g;
    };
    let next = 1;
    for (const p of [...t.parts].sort((a, b) => a.from - b.from)) {
      if (p.from > next) svg.append(cells(next, p.from - 1, 'np-tray-none'));
      const lit = o.lit(p), end = p.from + lit - 1, n = o.dots && !t.plain && lit && DOTS[seedsACell(p.line)];
      if (lit) svg.append(cells(p.from, end, '', colors.get(p.key)));
      if (end < p.to) svg.append(cells(end + 1, p.to, p.state === 'skipped' ? 'np-tray-none' : 'np-tray-dim', colors.get(p.key)));
      if (n) {
        const r = Math.min(cw, ch) * 0.085, dots = s('g.np-tray-seed');
        for (let row = p.from - 1; row < end; row++) for (let c = 0; c < t.cols; c++) for (const [x, y] of n) dots.append(s('circle', { cx: x0 + m + c * cw + x * (cw - gap), cy: m + row * ch + y * (ch - gap), r }));
        svg.append(dots);
      }
      next = p.to + 1;
    }
    if (next <= t.rows) svg.append(cells(next, t.rows, 'np-tray-none'));
    const last = o.mark && !t.plain ? lastLit(t, o.lit) : 0, marked = last > 0 && t.parts.some(p => p.to > last && p.state !== 'skipped');
    if (o.rows && !t.plain) {
      const every = ch >= 14;
      for (let r = 1; r <= t.rows; r++) if (every || r === 1 || r % 5 === 0 || (marked && r === last)) svg.append(s('text.np-tray-row', { x: 18, y: m + (r - 1) * ch + (ch - gap) / 2 + 5, 'text-anchor': 'end', 'data-last': marked && r === last ? '' : null }, String(r)));
    }
    if (marked) { const y = m + last * ch - gap / 2; svg.append(s('path.np-tray-mark', { d: `M${x0 - 2} ${y}H${x0 + w + 2}` })); }
    return { svg, height: ht, top: row => m + (row - 1) * ch };
  }
  /** The last row lit on a tray, 0 for none. */
  const lastLit = (t, lit) => Math.max(0, ...t.parts.filter(p => lit(p)).map(p => p.from + lit(p) - 1));
  /** A tray too small for its cells: its rows as bands, the empty part dark. */
  function smallTray(t, ht, lit) {
    const w = Math.round(ht * 0.55), svg = s('svg.np-tray-pic', { width: w, height: ht, viewBox: `0 0 ${w} ${ht}`, 'aria-hidden': 'true' }, s('rect.np-tray-rim', { width: w, height: ht, rx: 4 })), one = (ht - 5) / t.rows;
    for (const p of t.parts) {
      const end = p.from + lit(p) - 1;
      for (const [from, to, cls] of [[p.from, end, ''], [end + 1, p.to, p.state === 'skipped' ? 'np-tray-none' : 'np-tray-dim']]) if (to >= from) {
        const band = s('rect', { x: 2.5, y: 2.5 + (from - 1) * one, width: w - 5, height: Math.max(1, (to - from + 1) * one - 0.6), rx: 1.5, class: cls });
        band.style.fill = p.state === 'skipped' ? '' : colors.get(p.key);
        svg.append(band);
      }
    }
    return svg;
  }
  const small = (g, ht, most = 12) => [g.trays.slice(0, most).map(x => smallTray(x.t, ht, litOf(g))), g.trays.length > most ? h('small', `+${num(g.trays.length - most)}`) : null];

  // ── what a press does ──
  const render = () => root.LRFTraysView.render();
  const toTop = () => { root.document.getElementById('traysView').scrollTop = 0; };
  let listAt = 0, lastSown = -1e9;
  function show(next) {
    const box = root.document.getElementById('traysView'), full = onPhone() && !!next, was = onPhone() && !!open;
    if (full && !was) listAt = box.scrollTop;
    open = next;
    typed = null;
    render();
    if (full) toTop(); else if (was) box.scrollTop = listAt;
  }
  /** An amount typed in an open sheet is not passed over: a key that would record that sowing waits for its own (#777). */
  function typedWaits(keys) {
    const box = typed && keys.includes(typed.key) && root.document.getElementById('nuUsed');
    if (!box) return false;
    const amount = Desk().amount(typed.key), r = amount.says(typed.value);
    if (r.ok && r.value === amount.planned) return false;
    box.focus();
    UI.toast(r.ok ? `${Desk().amountText(r.value, amount.unit)} typed and not recorded. Press Sown under it, or Seed used to leave it.` : `${r.why} Then press Sown under it, or Seed used to leave it.`);
    return true;
  }
  /**
   * Record. The list closes up under the finger, so a second press that lands on the next tray's key within a moment is not taken:
   * a tray nobody sowed is never recorded by a double press.
   */
  function sow(e, keys, input) {
    if (e.timeStamp - lastSown < 700) return;
    if ((!input || input.quantity == null) && typedWaits(keys)) return;
    lastSown = e.timeStamp;
    Desk().unsaid();
    if (onPhone() && open) { open = null; render(); root.document.getElementById('traysView').scrollTop = listAt; }
    Desk().record(keys, input);
  }
  const quietly = run => () => { Desk().unsaid(); run(); };
  const keyId = (what, key) => `nu-${what}-${String(key).replace(/[^\w-]/g, '_')}`;
  const at = (el, id) => { el.id = id; return el; };

  // ── a group's own words ──
  const tile = (l, big) => P.tile({ varietyId: l.variety && l.variety.id, cropId: l.crop.id, color: App.state.engine.cropColor(l.crop), label: l.name }, big);
  const subOf = t => (t.id === 'live' ? (t.line.variety ? T.short(t.line.crop.name) : 'live tray') : t.line.variety ? T.short(t.line.crop.name) : 'no variety chosen');
  function sayings(t) {
    const x = Desk().says(t);
    return [x.flag ? h('small.np-hot', x.full ? { title: x.full } : null, x.flag) : null, x.notes.length ? h('small', x.notes.join(', ')) : null, x.note ? h('small', `“${x.note}”`) : null];
  }
  const doneWord = (t, now) => (t.state === 'skipped' ? 'skipped' : `${t.id === 'potup' ? 'potted up' : t.id === 'harden' ? 'out' : 'sown'} ${t.on === now ? 'today' : diff(now, t.on) < 7 && t.on < now ? weekday(t.on) : day(d(t.on))}`);
  /** The bar of what is on hand against what a sowing takes, only where seed is entered; orange is a real shortage. */
  function handOf(t, m) {
    const x = isOpen(t) ? Desk().seed(t, m.stock) : null;
    if (!x || !x.entered) return null;
    const short = x.have + 1e-9 < x.need, bare = n => (x.unit === 'g' ? Desk().amountText(n, 'g') : num(n));
    return h('span.np-hand', { 'data-short': short }, h('i', { 'aria-hidden': 'true' }, h('i', { style: { width: `${Math.round(100 * Math.min(1, x.have / x.need))}%` } })),
      h('span', h('b', short ? `${bare(x.need - x.have)} short` : 'Enough'), ` ${short && !(x.have > 0) && x.ordered > 0 ? 'on order' : `${short ? '' : 'of '}${bare(x.have)} on hand`}`));
  }
  /** The same shortage in words, where there is no room for the bar. */
  function shortOf(t, m) {
    const x = isOpen(t) ? Desk().seed(t, m.stock) : null;
    return x && x.entered && x.have + 1e-9 < x.need ? h('small.np-hot', `${Desk().amountText(x.need - x.have, x.unit)} short`) : null;
  }
  /** Where the group's plants go and when: said once where every job says the same. */
  function toOf(g, m) {
    const each = g.jobs.map(t => Desk().goesTo(t)), one = each.every(x => x[0] === each[0][0] && x[1] === each[0][1]);
    const later = g.late && Desk().outIfToday(g.open.map(t => t.key));
    if (later) return [h('p', h('b', list([...new Set(each.map(x => x[0]))])), h('small', `out ${day(d(later.to))}, if sown today`))].map(p => (g.kind === 'harden' || g.kind === 'potup' ? h('p', p.firstChild, h('small', `out ${day(d(later.to))}, if done today`)) : p));
    return (one ? each.slice(0, 1) : each).map(([place, when]) => h('p', h('b', place), h('small', when)));
  }
  const dayWord = (iso, m) => (iso === m.now ? 'today' : iso === plus(m.now, 1) ? 'tomorrow' : iso < m.now ? `${diff(m.now, iso) < 14 ? plural(diff(m.now, iso), 'day') : plural(Math.floor(diff(m.now, iso) / 7), 'week')} late` : MONTH[d(iso).getMonth()]);
  const onDue = iso => (iso.slice(0, 4) !== String(App.planYear()) || diff(App.today(), iso) > 6 ? `on ${day(d(iso))}` : weekday(iso));
  /** Sown, today or on its day, or put off: what late work is answered with. */
  function lateKeys(g, big) {
    const keys = g.open.map(t => t.key), id = keyId('put', keys[0]), done = g.open[0].sow ? 'Sown' : 'Done', go = g.go;
    const since = g.open.some(t => begun(t) && t.line.partDay > g.day);   // the rest can't have been sown before the part that was
    return [P.key(`${done} today`, e => sow(e, keys, { date: App.today() }), { look: go ? 'go' : 'pale', big }),
      since ? null : P.key(`${done} ${onDue(g.day)}`, e => sow(e, keys, { date: g.day }), { big }), at(P.key('Put it off', quietly(() => Desk().putOff(keys, id)), { big }), id)];
  }
  const groupKey = (g, big) => at(P.key(isBegun(g) || g.done.length ? 'Rest sown' : UI.named(g.sown, g.jobs.map(t => t.line.name)), e => sow(e, g.open.map(t => t.key)), { look: g.go ? 'go' : null, big, label: `${isBegun(g) || g.done.length ? `The rest of ${g.title}` : g.sown}: ${list(g.open.map(t => t.line.name))}` }), keyId('sown', g.open[0].key));
  const jobData = (g, key) => ({ job: '1', line: key, hook: 'nursery-group' });
  const saidOf = (m, keys) => (m.said && (keys.includes(m.said.key) || m.said.key === Desk().setKey(keys)) ? h('p.np-hot', { role: 'status' }, h('b', m.said.word), ` ${m.said.text}`) : null);

  // ── the list, on a computer ──
  function rowEl(g, t, m, cols) {
    const l = t.line, over = !isOpen(t), where = whereOf(g, t), how = howOf(t), seeds = t.sow && leftOf(t) > 0 ? (l.unit === 'seeds' ? num(leftOf(t)) : Desk().amountText(leftOf(t), l.unit)) : '';
    return h('div.np-job', { dataset: { job: '1', line: t.key, state: t.state, hook: 'nursery-job' }, 'data-on': !!open && open.what === 'job' && open.key === t.key },
      h('span.np-job-pic', g.trays.length ? chip(t.key) : null, tile(l, g.jobs.length < 3 && g.trays.length === 1 && g.kind === 'trays')),
      h('p', at(h('button', { type: 'button', onclick: quietly(() => show({ what: 'job', key: t.key })) }, l.name), keyId('job', t.key)), h('small', over ? [P.icon('tick'), doneWord(t, m.now)] : subOf(t)), over ? null : sayings(t)),
      h('p.np-where', where.map(x => h('span', x)), how ? h('small.np-how-in', how) : null), h('span.np-how', how), h('b.np-seeds', seeds), cols.hand ? handOf(t, m) || h('span.np-hand') : null);
  }
  function groupEl(g, m, cols, first) {
    const keys = g.open.map(t => t.key), cells = g.trays.length === 1 && g.kind === 'trays' && g.jobs.length > 1, on = !!open && holds(g, open.key);
    const words = [h('b', g.title), h('small', g.sub), g.seeds ? h('small', g.seeds) : null];
    const pic = !g.trays.length ? null : cells ? drawTray(g.trays[0].t, 66, 124, { lit: litOf(g) }).svg : h('span.np-minis', small(g, 40, 24));
    return h('section.np-group', { dataset: jobData(g, Desk().setKey(keys)), 'aria-label': `${g.title}, ${weekday(g.day)} ${day(d(g.day))}`, 'data-on': on, 'data-late': g.late, 'data-tall': cells },
      h('p.np-group-day', first ? [h('b', diff(m.now, g.day) < 7 ? short(g.day) : day(d(g.day))), h('small', dayWord(g.day, m))] : null),
      g.trays.length ? at(h('button.np-group-tray', { type: 'button', title: 'The tray, drawn large', 'data-side': cells || g.trays.length < 4, onclick: quietly(() => show({ what: 'tray', key: g.open[0].key, stop: null })) }, cells || g.trays.length < 4 ? [pic, h('span', words)] : [h('span', words), pic]), keyId('tray', g.jobs[0].key))
        : h('p.np-group-tray', h('span', words)),
      h('div.np-group-jobs', g.jobs.map(t => rowEl(g, t, m, cols)), saidOf(m, keys)),
      h('div.np-group-to', toOf(g, m)),
      h('div.np-group-key', g.late ? lateKeys(g) : groupKey(g)));
  }
  const andUndo = (keys, big, words = 'Undo') => at(P.key(words, quietly(() => Desk().takeBack(keys)), { big }), keyId('undo', keys[0]));
  const doneTitle = g => (g.kind === 'potup' || g.kind === 'harden' ? `${g.kind === 'potup' ? g.sub : list(g.jobs.map(t => t.line.name))}` : g.title);
  /** A week on a phone's narrow key: the month is said once where both ends share it. */
  const shortWeek = from => { const a = d(from), b = d(plus(from, 6)); return `${day(a)} to ${a.getMonth() === b.getMonth() ? b.getDate() : day(b)}`; };
  /** Four names at the most, and how many are left out. */
  const someOf = names => (names.length > 4 ? `${names.slice(0, 3).join(', ')} and ${num(names.length - 3)} more` : list(names));
  function doneEl(g, m) {
    const kept = g.jobs.filter(t => t.state !== 'skipped'), words = doneWord(kept[0] || g.jobs[0], m.now), skipped = g.jobs.length - kept.length;
    return h('div.np-done', { dataset: { hook: 'nursery-done', keys: g.jobs.map(t => t.key).join(' ') } }, P.icon('tick'), h('span.np-stack', g.jobs.slice(0, 4).map(t => tile(t.line))),
      h('p', h('b', doneTitle(g)), ` ${words}`, h('small', [g.kind === 'harden' ? '' : someOf([...new Set(g.jobs.map(t => t.line.name))]), g.kind === 'trays' || g.kind === 'live' ? seedWords(kept, t => t.line.doneAmount || t.line.amount) : '', kept.length && skipped ? `${num(skipped)} skipped` : ''].filter(Boolean).join(', '))),
      h('div.np-done-keys', undoKeys(g, kept)));
  }
  /** Undo for what the last press on it recorded, by name where more was recorded before; a skipped sowing is put back by itself. */
  function undoKeys(g, kept) {
    if (g.jobs.length === 1) return andUndo([g.jobs[0].key]);
    const last = Desk().lastPress(kept.map(t => t.key)), names = [...new Set(last.map(t => t.line.name))];
    return [last.length ? andUndo(last.map(t => t.key), false, last.length === kept.length ? 'Undo' : `Undo ${list(names)}`) : null,
      g.jobs.filter(t => t.state === 'skipped').map(t => andUndo([t.key], false, `Put back ${t.line.name}`))];
  }
  /** What comes after what is on screen: its day, its trays in small, how many varieties. */
  function nextEl(m) {
    if (!m.next.length) return null;
    const groups = groupsOf(m.next), date = m.next[0].due, fig = root.LRFSowView.fillFigures(m.next);
    paintMore(groups);
    paintBeside(groups);
    return h('button.np-next', { type: 'button', id: 'nuNext', dataset: { hook: 'nursery-next' }, onclick: () => goDay(date) },
      h('span', h('b', `Next, ${UI.DAYS[d(date).getDay()]} ${day(d(date))}`), h('small', [fig && fig.trays ? plural(fig.trays, 'tray') : '', fig && fig.sheets ? plural(fig.sheets, 'sheet') : '', plural(new Set(m.next.map(t => t.line.name)).size, 'variety', 'varieties'), seedWords(m.next)].filter(Boolean).join(', '))),
      h('span.np-minis', groups.flatMap(g => g.trays.map(x => smallTray(x.t, 40, litOf(g)))).slice(0, 8)), P.icon('right'));
  }
  function paintMore(groups) {
    let n = new Set(colors.values()).size;
    for (const g of groups) for (const t of g.jobs) if (!colors.has(t.key)) colors.set(t.key, `var(--np-fruit-${n++ % 12 + 1})`);
  }

  // ── the lines over the list ──
  const packet = () => s('svg.np-seed-sign', { viewBox: '0 0 24 34', 'aria-hidden': 'true' }, s('path', { d: 'M3 8h18v21a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3ZM4 8l2-6h12l2 6' }));
  const line = (sign, words, keys, data) => h('div.np-line-card', { dataset: data }, sign, h('p', words), h('div', keys));
  /** Kinds on the list with no lot of seed entered, in one line with one key; the first of them is where Count seed opens. */
  function unentered(m) {
    const kinds = new Map();
    for (const t of m.open) { const x = Desk().seed(t, m.stock); if (x && !x.entered) kinds.set(t.line.stockKey, t); }
    return [...kinds.values()];
  }
  const countSeed = t => Desk().openStock(t.line.variety ? { varietyId: t.line.variety.id } : { query: T.short(t.line.crop.name) });
  function linesOver(m) {
    const none = unentered(m), all = none.length === new Set(m.open.filter(t => t.line.stockKey).map(t => t.line.stockKey)).size, late = m.groups.filter(g => g.late), out = [], phone = onPhone();
    if (m.earlier.length) {
      const years = [...new Set(m.earlier.map(t => t.due.slice(0, 4)))].sort();
      out.push(line(null, `${plural(m.earlier.length, 'earlier job')} from ${list(years)}, not recorded`, P.key('Show', () => Desk().showEarlier()), { hook: 'nursery-earlier' }));
    }
    if (late.length > 2) out.push(line(null, [h('b.np-hot', `${plural(late.length, 'job')} late`), h('small', ` since ${day(d(late[0].day))}`)], P.key(phone ? 'Mark all done' : 'Mark them all done', () => { const keys = late.flatMap(g => g.open.map(t => t.key)); if (!typedWaits(keys)) Desk().markAll(keys); }), { hook: 'nursery-late-all' }));
    if (none.length) out.push(line(packet(), h('b', phone ? 'No seed entered' : none.length === 1 ? `No seed is entered for ${none[0].line.name}` : `No seed is entered for ${all ? 'these ' : ''}${num(none.length)} varieties`, phone ? h('small', none.length === 1 ? none[0].line.name : `for ${num(none.length)} varieties`) : null), P.key('Count seed', () => countSeed(none[0]), { look: 'pale' }), { hook: 'nursery-count-seed' }));
    for (const { item, when, canSwap } of m.shorts.filter(x => x.item.onHand > 0 || x.item.onOrder > 0)) {
      const say = n => Desk().amountText(n, item.unit);
      out.push(line(packet(), [h('b', h('span.np-hot', `${say(item.short)} short`), ` of ${item.name}`), h('small', ` ${say(item.need)} needed ${when}, ${say(item.onHand)} on hand${item.onOrder > 0 ? `, ${say(item.onOrder)} on order` : ''}`)],
        [canSwap ? P.key('Could stand in', () => root.LRFSwap.open(item.varietyId, render)) : null, P.key('Look at the seed', () => Desk().openStock(item.varietyId ? { varietyId: item.varietyId } : { query: item.name }))], { hook: 'nursery-seed-short' }));
    }
    return out;
  }

  // ── beside the list; on a phone, the whole screen ──
  const closing = () => at(P.key('Close', () => show(null), { look: onPhone() ? 'white' : null }), 'nuClose');
  const headOf = (title, note, pic, back) => (onPhone() ? P.phoneHead(title, { note, back, keys: closing(), scout: null }) : h('header', back ? P.key('', back, { icon: 'left', label: 'Back' }) : null, pic || null, h('p', h('h3', title), note ? h('small', note) : null), closing()));
  /** The seed of one variety's rows on one tray: what they take, or of a sowing recorded in part what is left and what is done. */
  function partSeeds(p, t) {
    const got = p.amount == null ? t.line.amount : p.amount, unit = p.unit || t.line.unit, seeds = n => (n > 0 ? Desk().amountText(unit === 'g' ? n : Math.round(n), unit) : '');
    return p.partial && isOpen(t) && p.state === 'open' ? [`${seeds(p.openAmount)} left`, p.doneAmount > 0 ? `${num(Math.round(p.doneAmount))} done` : ''].filter(Boolean).join(', ') : seeds(got);
  }
  /** Where a tray's names stand beside it: level with their rows, pushed apart where rows are few. */
  function namesBeside(g, x, pic, height, stop, m) {
    const phone = onPhone(), parts = [...x.t.parts].sort((a, b) => a.from - b.from), room = height / Math.max(1, parts.length), size = room >= 96 ? 'l' : room >= 60 ? 'm' : 's', box = h('div.np-names', { 'data-size': size }), lit = litOf(g, stop), said = !!stop || g.open.some(begun);
    for (const p of parts) {
      const t = g.jobs.find(j => j.key === p.key);
      if (!t) { box.append(h('div.np-name', chip(p.key), h('span', h('b', p.name), h('small', p.state === 'skipped' || !p.line.doneOn ? p.state : doneWord({ state: p.state, on: p.line.doneOn }, m.now))))); continue; }
      const over = !isOpen(t), to = lit(p), all = p.to - p.from + 1, part = said && to > 0 && to < all, seeds = part ? `${num(Desk().seedsTo(t.line, to))} of ${Desk().amountText(t.line.amount, t.line.unit)}` : '', row = part ? `${phone ? '' : 'sown '}to row ${num(p.from + to - 1)}` : '';
      const amount = part ? (phone ? seeds.replace(/ seeds?$/, '') : cap(row)) : t.line.begun ? Desk().amountText(t.line.amount, t.line.unit) : partSeeds(p, t), rows = part || x.t.plain ? '' : rowsWord(p);
      box.append(at(h('button.np-name', { type: 'button', dataset: { job: '1', line: t.key }, onclick: quietly(() => show({ what: 'job', key: t.key, back: g.jobs[0].key })) }, chip(t.key), size === 's' ? null : tile(t.line, size === 'l'),
        h('span', h('b', t.line.name), size === 's' ? h('small', [amount, rows.toLowerCase()].filter(Boolean).join(', ')) : [amount, rows].filter(Boolean).map(w => h('small', w)), shortOf(t, m), over || said ? h('small', { 'data-sown': over || to > 0 }, over ? doneWord(t, m.now) : part ? (phone ? row : seeds) : to ? 'sown' : 'not yet') : null)), keyId('name', t.key)));
    }
    // measured once it stands on the page
    root.requestAnimationFrame(() => {
      if (!box.isConnected) return;
      const items = [...box.children].map((el, i) => ({ el, mid: pic.top(parts[i].from) + el.offsetHeight / 2, h: el.offsetHeight }));
      TM.place(items, height, 4);
      for (const it of items) it.el.style.top = `${it.top}px`;
      box.style.minHeight = `${Math.max(height, ...items.map(it => it.top + it.h))}px`;
    });
    return box;
  }
  function trayPanel(g, m) {
    const phone = onPhone(), live = g.kind === 'live', stops = stopsOf(g), press = stops.length > 1, i = stops.findIndex(x => sameStop(x, open.stop)), stop = i < 0 ? null : stops[i];
    if (!stop) open.stop = null;   // what was pressed is recorded since, or gone
    const lit = litOf(g, stop), upTo = stop ? g.jobs.indexOf(stop.t) : -1, part = stop && stop.rows != null ? stop.t : null;
    const meant = g.open.filter(t => g.jobs.indexOf(t) < upTo || (stop && t === stop.t && !part)), rates = [...new Set(g.jobs.map(howOf).filter(Boolean))];
    // the seed this press would record, and the seed in once it is
    const now = t => (meant.includes(t) ? leftOf(t) : t === part ? Desk().seedsTo(t.line, stop.rows) - t.line.part : 0), sown = t => (t.state === 'done' ? wholeOf(t) : (begun(t) ? t.line.part : 0) + now(t));
    const inAll = seedWords(g.jobs, sown), all = g.jobs.reduce((n, t) => n + wholeOf(t), 0), begunNow = isBegun(g);
    const note = inAll ? `${inAll.replace(/ seeds?$/, '')} of ${seedWords(g.jobs, wholeOf) || num(all)} sown` : [g.sub, rates.length === 1 ? rates[0] : ''].filter(Boolean).join(', ');
    const stopAt = x => { open = { ...open, stop: x ? { key: x.key, rows: x.rows } : null }; };
    const stopId = x => keyId('cells', x.rows == null ? x.key : `${x.key}-${x.rows}`);
    const pressed = (x, id = stopId(x)) => () => { stopAt(sameStop(x, stop) ? null : x); focusOn = id; render(); };
    /** The rows of one drawn tray that can be pressed; `byRow` false: the tray as one, down to the last row of it. */
    const pressable = (x, pic, width, byRow) => {
      if (!press || (live && g.jobs.length > 1)) return;
      const hits = stops.flatMap(y => {
        const p = x.t.parts.find(q => q.key === y.key);
        if (!p) return [];
        const all = Desk().rowsToStop(y.t), row = all ? p.from + (y.rows == null ? all : y.rows) - 1 - p.first : p.to;
        return row < p.from || row > p.to ? [] : [{ y, p, row, from: all ? row : p.from }];
      });
      for (const { y, p, row, from } of byRow ? hits : hits.slice(-1)) {
        const end = row === p.to && y.rows == null, top = byRow ? pic.top(from) : 0;
        const hit = s('rect.np-tray-hit', { x: 0, y: top, width, height: byRow ? pic.top(row + 1) - top : pic.height, rx: 6, role: 'button', tabindex: end || !byRow || sameStop(y, stop) ? '0' : '-1', id: stopId(y),
          'aria-label': `Sown to ${g.trays.length > 1 ? `${wordOf(g)} ${num(x.at)}, ` : ''}row ${row}, ${end ? 'the end of ' : ''}${y.t.line.name}`, 'aria-pressed': String(sameStop(y, stop)), dataset: { hook: 'nursery-tray-row', row } });
        hit.addEventListener('click', pressed(y));
        hit.addEventListener('keydown', e => {
          const by = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0, next = by && stops[stops.indexOf(y) + by];
          if (e.key !== 'Enter' && e.key !== ' ' && !next) return;
          e.preventDefault();
          e.stopPropagation();
          if (next) { stopAt(next); focusOn = stopId(next); render(); } else pressed(y)();
        });
        pic.svg.append(hit);
        pic.svg.removeAttribute('aria-hidden');
      }
    };
    const body = [];
    if (g.trays.length === 1 && !(live && g.jobs.length > 1)) {
      const height = phone ? Math.max(280, Math.min(493, root.innerHeight - 350)) : Math.max(300, Math.min(413, root.innerHeight - 478)), width = phone ? Math.min(200, root.innerWidth - 175) : 229, pic = drawTray(g.trays[0].t, width, height, { lit, dots: true, rows: true, mark: true });
      pressable(g.trays[0], pic, width + 26, true);
      body.push(h('div.np-one-tray', h('div', g.trays[0].t.plain ? null : h('small.np-stake', 'Stake end'), pic.svg), namesBeside(g, g.trays[0], pic, height, stop, m)));
    } else {
      const many = g.trays.length, size = many > 24 ? [44, 80] : many > 6 ? [62, 112] : many > 3 ? [98, 154] : [phone ? 108 : 142, phone ? 214 : 268], count = !live;
      const drawn = x => { const pic = drawTray(x.t, size[0], size[1], { lit, dots: many < 4, mark: true }); if (count) pressable(x, pic, size[0], many < 4); return pic.svg; };
      const reached = x => { const last = lastLit(x.t, lit), end = Math.max(...x.t.parts.map(p => p.to)); return !last ? 'not yet' : last < end ? `to row ${num(last)}` : 'sown'; };
      body.push(h('div.np-trays', { 'data-many': many > 6 }, g.trays.map(x => h('figure', many > 24 ? smallTray(x.t, size[1], lit) : drawn(x), count ? h('figcaption', `${g.wool ? 'Sheet' : 'Tray'} ${num(x.at)}`, (stop && count) || g.open.some(begun) ? h('small', reached(x)) : null) : null))));
      body.push(h('div.np-names-list', g.jobs.map(t => {
        const over = !isOpen(t), on = meant.includes(t), to = sown(t), seeds = !over && to > 0 && to < wholeOf(t) ? h('small', { 'data-sown': true }, `${num(to)} of ${Desk().amountText(wholeOf(t), t.line.unit)}`) : h('small', Desk().amountText(wholeOf(t), t.line.unit));
        return h('div.np-variety', { dataset: { job: '1', line: t.key }, 'data-on': on }, chip(t.key), tile(t.line),
          h('p', at(h('button', { type: 'button', onclick: quietly(() => show({ what: 'job', key: t.key, back: g.jobs[0].key })) }, t.line.name), keyId('name', t.key)), seeds, whereOf(g, t).map(x => h('small', x)), shortOf(t, m)),
          over ? h('small', doneWord(t, m.now)) : g.open.length > 1 ? at(P.key(on ? 'Sown to here' : 'To here', pressed({ key: t.key, rows: null }, keyId('cells', `${t.key}-here`)), { on: !!stop && stop.key === t.key && !part }), keyId('cells', `${t.key}-here`)) : null);
      })));
      if (rates.length === 1) body.push(h('p.np-mut', `${rates[0]}, ${seedWords(g.jobs, wholeOf)}`));
    }
    /** The last tray and row that would be sown: of the last sowing meant, where its lit rows end. */
    const lastAt = stop ? partsOf(g, stop.t).filter(({ p }) => lit(p) > 0).pop() : null;
    const say = !stop ? g.sown : lastAt && !live ? `Sown to ${g.trays.length > 1 ? `${wordOf(g)} ${num(lastAt.x.at)}, ` : ''}row ${num(lastAt.p.from + lit(lastAt.p) - 1)}` : `Sown, ${plural(meant.reduce((n, t) => n + Math.ceil(t.line.trays - 1e-9), 0), 'tray')}`;
    const go = P.key(stop ? say : begunNow || g.done.length ? 'Rest of it sown' : 'All of it sown', e => { const keys = (stop ? [...meant, ...(part ? [part] : [])] : g.open).map(t => t.key); sow(e, keys, part ? { part: { key: part.key, rows: stop.rows } } : undefined); }, { look: 'go', big: phone });
    const togo = t => (isOpen(t) ? leftOf(t) - now(t) : 0), left = seedWords(g.jobs, togo), rest = g.open.filter(t => !meant.includes(t)), white = { look: phone ? 'white' : null, big: phone };
    const nudge = (by, icon, words) => { const next = stops[i + by], key = at(P.key(words, () => { stopAt(next); focusOn = key.id; render(); }, { ...white, icon }), by < 0 ? 'nuLess' : 'nuMoreRow'); key.disabled = !next; return key; };
    const byRow = stops.some(x => x.rows != null), words = stop ? [h('b', seedWords(g.jobs, now) || plural(meant.length, 'variety', 'varieties')), h('span', rest.length ? `${left ? left.replace(/ seeds?$/, '') : num(rest.length)} to go` : '')]
      : press && byRow ? h('span', `${begunNow && left ? `${left} to go. ` : 'Stopped part-way? '}Press the last row you sowed.`) : press ? h('span', 'Stopped part-way? Press the last variety you finished.') : null;
    const foot = [
      h('div.np-panel-sum', words),
      phone && stop && byRow ? h('div.np-nudge', nudge(-1, 'up', 'One row less'), nudge(1, 'down', 'One row more')) : phone && !stop && m.groups.filter(x => x.trays.length).length > 1 ? stripOf(g, m) : null,
      h('div.np-panel-keys', stop ? P.key('Undo', () => { stopAt(null); render(); }, white) : g.open.some(begun) ? at(P.key('Undo', quietly(() => Desk().takeBack(g.jobs.map(t => t.key))), white), keyId('undo', g.jobs[0].key)) : phone || live || g.wool ? null : P.key('Print the day', () => root.LRFPrint.open('nursery', { day: g.day, form: 'drawn' })), at(go, 'nuPanelGo'))];
    return [headOf(UI.named(g.title, g.jobs.map(t => t.line.name)), note), body, foot];
  }
  /** On a phone, the day's other trays under the one drawn. More of them than the page is wide are pushed sideways, and the one drawn is kept in sight. */
  function stripOf(g, m) {
    const strip = h('div.np-strip', m.groups.filter(x => x.trays.length && x.day === g.day).slice(0, 5).map(x => h('button', { type: 'button', 'aria-label': `${x.title}, ${x.jobs[0].line.crop.name}`, 'aria-pressed': String(x === g), onclick: () => { open = { what: 'tray', key: x.open[0].key, stop: null }; render(); } }, smallTray(x.trays[0].t, 44, litOf(x)), h('b', x.numbered ? list(x.trays.map(y => num(y.at))) : T.short(x.jobs[0].line.crop.name)))));
    root.requestAnimationFrame(() => {
      const at = strip.querySelector('[aria-pressed="true"]');
      if (at) strip.scrollLeft = at.offsetLeft - strip.offsetLeft - (strip.clientWidth - at.offsetWidth) / 2;
    });
    return strip;
  }
  function jobPanel(t, g, m) {
    const phone = onPhone(), over = !isOpen(t), amount = !over && t.sow ? Desk().amount(t.key) : null, places = Desk().places(t.key), seed = Desk().seed(t, m.stock), says = Desk().says(t), putId = keyId('putone', t.key), k = { big: phone };
    const where = whereOf(g, t), carried = !t.sow && Desk().carried(t), told = typed && typed.key === t.key ? typed : null, sum = t.sow && leftOf(t) > 0 ? Desk().amountText(leftOf(t), t.line.unit) : '';
    const back = open.back ? () => show({ what: 'tray', key: open.back, stop: null }) : null;
    const place = h('select.np-input', { 'aria-label': 'Which bed to show on the Map' }, places.map(x => h('option', { value: x.id }, x.name)));
    const note = h('input.np-input', { type: 'text', id: 'nuNote', maxLength: 400, placeholder: 'Add a note', value: says.note, 'aria-label': `Note for ${t.line.name}` });
    note.addEventListener('change', () => Desk().note(t.key, note.value));
    note.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Enter') note.blur();
      if (e.key !== 'Tab' || e.shiftKey || !note.value.trim()) return;
      e.preventDefault();
      note.blur();   // the note is kept as its box is left, and the panel drawn afresh: the switch is the one drawn then
      document.getElementById('tkShare').focus();
    });
    let go = null, used = null;
    if (over) go = andUndo([t.key], phone);
    else {
      go = P.key(t.sow ? `${begun(t) ? 'Rest sown' : 'Sown'}, ${sum}` : t.id === 'potup' ? 'Potted up' : 'Out', e => {
        const r = typed && typed.key === t.key ? amount.says(typed.value) : null;   // as the box stands at the press
        if (!r || r.ok) sow(e, [t.key], r ? { quantity: r.value } : {});
      }, { look: 'go', big: phone });
      go.id = 'nuPanelGo';
      if (told) {
        const box = h('input.np-input', { type: 'number', id: 'nuUsed', min: 0, step: amount.stockUnit === 'g' ? 'any' : 1, value: told.value, 'aria-label': `Seed used, in ${amount.unit === 'g' ? 'grams' : amount.unit}` }), words = h('small', { role: 'status' });
        const read = () => { typed = { key: t.key, value: box.validity.badInput ? 'NaN' : box.value }; const r = amount.says(typed.value); go.disabled = !r.ok; go.textContent = r.ok ? `Sown, ${Desk().amountText(r.value, amount.unit)}` : 'Sown'; words.textContent = r.words; };
        box.addEventListener('input', read);
        box.addEventListener('keydown', e => e.stopPropagation());
        read();
        used = h('label.np-used', h('b', 'Seed used'), box, words);
      }
    }
    return [headOf(UI.own(t.line.name), [g.title, ...where, sum].filter(Boolean).join(', ').replace(', Row', ', row'), tile(t.line, true)),
      [h('p', subOf(t)), h('p', Desk().goesTo(t).filter(Boolean).join(', ')), carried ? carried.where.map(x => h('p.np-mut', x)) : null, sayings(t), handOf(t, m), seed && !seed.entered ? h('p.np-mut', 'No seed is entered for it.') : null, over ? h('p', doneWord(t, m.now).replace(/^./, c => c.toUpperCase())) : null, saidOf(m, [t.key])],
      [used, go, over ? null : h('div.np-two', at(P.key('Put it off', quietly(() => Desk().putOff([t.key], putId)), k), putId),
        amount && amount.can ? P.key('Seed used', () => { typed = told ? null : { key: t.key, value: String(amount.planned) }; focusOn = told ? null : 'nuUsed'; render(); }, { ...k, on: !!told }) : null,
        begun(t) ? andUndo([t.key], phone) : P.key('Skip it', quietly(() => { open = null; Desk().skip(t.key); render(); }), k),   // what is part sown is not skipped: its sown part is taken back first
        seed && (!seed.entered || seed.have < seed.need) ? P.key('Count seed', () => countSeed(t), k) : null,
        seed && seed.have < seed.need && !begun(t) && t.line.variety && root.LRFSwap.choices(App.state.engine, t.line.variety.id).length ? P.key('Could stand in', () => root.LRFSwap.open(t.line.variety.id, render), k) : null,
        back ? P.key('The whole tray', back, k) : null),
      over ? null : [note, Desk().shareEl(t, note)], phone || !places.length ? null : h('div.np-to-map', places.length > 1 ? place : null, P.key('Show on the Map', () => Desk().toMap(t.key, places.length > 1 ? place.value : places[0].id), { look: 'quiet' }))]];
  }
  /**
   * What is still to sow takes: the trays, the mix and the seed, as Tasks' "Trays to fill" and Supplies count them. For Get ready and for
   * the printed sheet. seeds: [{ t: a job of it, need, wants: what stock is asked for }]; unsaid: live tray crops with no seed figure.
   */
  function readyOf(all) {
    const jobs = all.filter(t => t.sow && isOpen(t)), f = root.LRFSowView.fillFigures(jobs), N = root.LRFNursery, own = (App.state.plan.lrfNext || {}).supplies || null, bag = own && +own.bagCuFt > 0 ? +own.bagCuFt : N.BAG_CUFT;
    const mat = TM.materials(jobs.map(t => t.line), id => N.mixEach(own, id), bag), mix = f ? f.mix : 0, bags = mix > 0 ? Math.ceil(mix / bag - 1e-9) : 0, seeds = new Map(), unsaid = new Set();
    for (const t of jobs) {
      const l = t.line, id = `${l.variety ? l.variety.id : 'c:' + l.crop.id}|${l.unit}`, need = leftOf(t);
      if (!(need > 0)) { if (l.kind === 'live') unsaid.add(l.crop.id); continue; }
      const row = seeds.get(id) || { t, need: 0, wants: 0 };
      row.need += need; row.wants += l.estimate || 0;
      seeds.set(id, row);
    }
    return { f, pots: mat.pots, mix, bag, bags, mixSays: `uses ${num(mix, mix < 10 ? 2 : 0)} cu ft of ${num(bag, 1)} a bag`, seeds: [...seeds.values()],
      unsaid: [mat.mixUnsaid ? `No mix figure for ${plural(mat.mixUnsaid, 'tray')}: say it under Supplies.` : '', unsaid.size ? `No seed figure for ${plural(unsaid.size, 'live tray crop')}: say it under Live trays.` : ''] };
  }
  /** Was what is planted out raised on a bench? Bulbs, canes and bought-in plants never stood on one. */
  const fromBench = line => line.members.some(m => m.r.plannedSow && m.r.sowing);
  /** What there is of a kind of seed, where that is too little for it; '' where there is enough or stock is not read. */
  function shortSays({ t, wants }, stock) {
    const x = Desk().seed(t, stock);
    return !x || x.have + 1e-9 >= wants ? '' : !x.entered ? 'no seed entered' : x.have > 0 ? `${Desk().amountText(x.have, x.unit)} on hand` : x.ordered > 0 ? 'on order, none on hand' : 'none on hand';
  }
  function readyPanel(m) {
    const { f, pots, bags, mixSays, seeds, unsaid } = readyOf(m.open);
    const figure = (b, small) => h('div', h('b', b), h('small', small)), none = unentered(m), phone = onPhone();
    const shortOf = x => { const says = shortSays(x, m.stock); return !says || (says === 'no seed entered' && none.length === seeds.length) ? null : h('small.np-hot', says); };
    return [headOf('Get ready', m.day ? `${weekday(m.day)}, ${day(d(m.day))}` : ''),
      [f || pots ? h('div.np-figures', f ? f.sizes.map(([label, n]) => (/^\d+$/.test(label) ? figure(plural(n, 'tray'), `of ${label} cells`) : figure(num(n), n === 1 ? label : `${label}s`))) : null, pots ? figure(plural(pots, 'pot'), 'to sow in') : null,
        bags ? figure(`${plural(bags, 'bag')} of mix`, mixSays) : null) : h('p.np-mut', 'No trays to fill.'),
      unsaid[0] ? h('p.np-mut', unsaid[0]) : null,
      seeds.length ? h('div.np-seed-list', h('p.np-mut', h('span', plural(seeds.length, 'variety', 'varieties')), h('span', 'Seeds')), seeds.map(x => h('div', { dataset: { seed: x.t.line.name } }, tile(x.t.line), h('p', x.t.line.name, h('small', subOf(x.t)), shortOf(x)), h('b', x.t.line.unit === 'seeds' ? num(x.need) : Desk().amountText(x.need, x.t.line.unit))))) : null,
      unsaid[1] ? h('p.np-mut', unsaid[1]) : null],
      none.length ? [P.key('Count seed', () => countSeed(none[0]), { look: phone ? 'go' : 'pale', big: phone })] : null];
  }
  /** What can be sown again, and what was (LRFSeedLib.sownRows), with what the page draws of each. */
  const sownOnes = () => root.LRFSeedLib.sownRows(App.state.engine, App.today()).map(x => ({ ...x, unit: x.s.unit, name: (x.s.variety || x.s.crop).name, line: { crop: x.s.crop, variety: x.s.variety } }));
  const dayOn = iso => (iso === App.today() ? 'today' : day(d(iso)));
  const moreOf = (n, unit) => (unit === 'g' ? `${Desk().amountText(n, unit)} more` : `${num(n)} more ${n === 1 ? 'seed' : 'seeds'}`);
  const againSays = row => row.again.map(x => `${moreOf(x.quantity, x.unit)} ${dayOn(x.date)}`).join(', ');
  const moreKey = (big, white) => (sownOnes().length ? at(P.key('Sow more', () => show(open && open.what.startsWith('more') ? null : { what: 'more' }), { look: white ? 'white' : null, big, on: open && open.what.startsWith('more') ? true : null }), 'nuMore') : null);
  /** Those rows by the tray they stand in, as the week's list has them: [{ g: the group, or null where no tray is known, rows }]. Each row gets the jobs it was sown as. */
  function sownTrays(rows) {
    const jobs = root.LRFSowView.tasks().filter(t => t.sow && !isOpen(t) && t.state !== 'skipped'), out = new Map();
    for (const row of rows) row.jobs = jobs.filter(t => t.line.members.some(x => row.ids.has(x.p.id)));
    const mine = new Set(rows.flatMap(row => row.jobs)), groups = groupsOf(jobs.filter(t => mine.has(t)));
    paintMore(groups);
    for (const row of rows) {
      row.groups = groups.filter(g => row.jobs.some(t => g.jobs.includes(t)));
      const g = row.groups[0] || null, key = g || row.date;
      if (!out.has(key)) out.set(key, { g, date: row.date, rows: [] });
      out.get(key).rows.push(row);
    }
    for (const { g, rows: on } of out.values()) if (g) on.sort((x, y) => g.jobs.indexOf(x.jobs[0]) - g.jobs.indexOf(y.jobs[0]));
    return [...out.values()].sort((x, y) => (x.date === y.date ? groups.indexOf(x.g) - groups.indexOf(y.g) : x.date < y.date ? 1 : -1));
  }
  const ago = iso => { const n = diff(App.today(), iso); return n > 1 ? `${plural(n, 'day')} ago` : n === 1 ? 'yesterday' : ''; };
  const whereSown = row => row.groups.flatMap(g => row.jobs.filter(t => g.kind === 'trays' && g.jobs.includes(t)).flatMap(t => whereOf(g, t)));
  /** Sow more: the varieties by the tray they were sown in, then how many more, and when, of the one pressed. */
  function morePanel() {
    const phone = onPhone(), rows = sownOnes(), row = open.what === 'more-of' && rows.find(x => x.key === open.key), trays = sownTrays(rows);
    if (!row) return [headOf('Sow more', 'Press what came up thin'), rows.length ? trays.map(({ g, date, rows: on }) => h('section.np-again',
      h('header', g && g.trays.length ? h('span.np-minis', g.trays.slice(0, 4).map(x => smallTray(x.t, 48, p => p.to - p.from + 1))) : null, h('p', h('b', g ? g.title : 'Sown'), h('small', phone && ago(date) ? `Sown ${ago(date)}` : [`Sown ${dayOn(date)}`, ago(date)].filter(Boolean).join(', '))), on.every(x => x.unit === 'seeds') ? h('span', 'Seeds') : null),
      on.map(x => at(h('button', { type: 'button', dataset: { hook: 'nursery-more' }, onclick: () => { typed = null; show({ what: 'more-of', key: x.key }); if (!phone && x.can) { focusOn = 'nuMoreSeeds'; render(); } } },
        x.jobs.length ? chip(x.jobs[0].key) : null, tile(x.line), h('p', h('b', x.name), whereSown(x).map(w => h('small', w)), x.again.length ? h('small', { 'data-sown': true }, againSays(x)) : null),
        h('b', !x.first ? '' : x.unit === 'seeds' ? num(x.seeds) : Desk().amountText(x.seeds, x.unit)), P.icon('right')), `nuMore-${x.key}`)))) : h('p.np-mut', 'Nothing sown is still in the nursery.'), null];

    const mine = p => row.jobs.some(t => t.key === p.key), pics = row.groups.flatMap(g => g.trays.filter(x => g.kind === 'trays' && x.t.parts.some(mine)).map(x => ({ g, x }))).slice(0, 3), places = whereSown(row);
    const head = headOf(UI.own(row.name), row.first ? `${Desk().amountText(row.seeds, row.unit)}, sown ${dayOn(row.date)}` : '', tile(row.line, true), () => { typed = null; show({ what: 'more' }); });
    const where = h('section.np-again-where', pics.map(({ x }) => drawTray(x.t, pics.length > (phone ? 1 : 2) ? 60 : 76, pics.length > (phone ? 1 : 2) ? 104 : 132, { lit: p => (mine(p) ? p.to - p.from + 1 : 0) }).svg),
      h('p', row.groups[0] ? h('span', row.groups[0].title) : null, places.map(w => h('b', w)), h('small', row.can ? `They go out with the rest, ${day(d(row.out))}.` : row.why)));
    const before = row.again.length ? h('section.np-again', row.again.map(x => h('div', h('p', h('b', moreOf(x.quantity, x.unit)), h('small', `Sown ${dayOn(x.date)}`)), P.key('Undo', () => { const y = App.takeBackAgain(x.id, x.batchId); if (y) UI.toast(`${row.name}: taken back${y.returned ? `, ${Desk().amountText(y.returned, y.stockUnit)} back on the shelf` : ''}${y.lost ? `, ${Desk().amountText(y.lost, y.stockUnit)} could not go back: that lot is gone` : ''}`, { label: 'Undo', run: App.undo }); render(); })))) : null;
    if (!row.can) return [head, [where, before], null];

    const now = App.today(), was = plus(now, -1), told = typed && typed.key === row.key ? typed : { key: row.key, value: '', date: now }, SL = root.LRFSeedLib, unit = row.s.stockUnit, grams = unit === 'g', by = grams ? 0.1 : 1;
    const held = SL.lotsToUse(App.inventoryNow(), row.s.key, unit).reduce((n, l) => n + Number(l.quantity), 0);
    typed = told;
    const go = P.key('Sown', () => {
      const x = App.sowAgain(row.id, { date: typed.date, quantity: Number(box.value) });
      if (!x) return;
      typed = null;
      UI.toast(`${row.name}: ${moreOf(x.quantity, x.stockUnit)} sown${x.used.length ? `, ${Desk().amountText(x.quantity - x.untracked, x.stockUnit)} off stock` : ''}`, { label: 'Undo', run: App.undo });
      show({ what: 'more' });
    }, { look: 'go', big: phone });
    go.id = 'nuPanelGo'; go.dataset.hook = 'nursery-more-go';
    const box = h('input', { type: 'number', id: 'nuMoreSeeds', inputMode: grams ? 'decimal' : 'numeric', min: grams ? 0 : 1, step: grams ? 'any' : 1, value: told.value, placeholder: '0', 'aria-label': grams ? 'Seed used, in grams' : 'Seeds sown again' });
    const turn = way => { box.value = String(Math.max(0, Math.round((Number(box.value || 0) + way * by) * 10) / 10) || ''); read(); };
    const less = P.key('', () => turn(-1), { icon: 'minus', look: phone ? null : 'white', label: `Less: ${grams ? 'grams' : 'seeds'}` }), more = P.key('', () => turn(1), { icon: 'plus', look: phone ? null : 'white', label: `More: ${grams ? 'grams' : 'seeds'}` });
    const words = h('small', { role: 'status' }), left = h('i'), level = held > 0 ? h('div.np-level', { 'aria-hidden': 'true' }, left) : null;
    const other = told.other || (told.date !== now && told.date !== was), day_ = other ? h('input.np-input', { type: 'date', id: 'nuMoreDay', min: row.date, max: now, value: told.date, 'aria-label': 'Sown again on' }) : null;
    const read = () => {
      typed = { ...typed, value: box.value, date: day_ ? day_.value : typed.date };
      const n = Number(box.value), good = n > 0 && (grams || Number.isInteger(n)) && !box.validity.badInput && !!typed.date && (!day_ || day_.validity.valid);
      go.disabled = !good;
      go.textContent = good ? `Sown, ${Desk().amountText(n, unit)}` : 'Sown';
      less.disabled = !(n > 0);
      box.style.width = `calc(${Math.max(1, box.value.length)} * (1ch - 0.04em))`;
      words.textContent = good || !held ? root.LRFPanels.onHandSays(row.s, n) : `${Desk().amountText(held, unit)} on hand.`;
      if (level) { left.style.width = `${Math.round(100 * Math.max(0, held - (n > 0 ? n : 0)) / held)}%`; level.dataset.kind = n > held ? 'short' : 'ok'; }
    };
    for (const el of [box, day_]) if (el) { el.addEventListener('input', read); el.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter' && !go.disabled) go.click(); }); }
    read();
    const days = [[now, 'Today'], was >= row.date ? [was, 'Yesterday'] : null, row.date < was ? ['other', 'Another day'] : null].filter(Boolean);
    const choose = v => { typed = { ...typed, date: v === 'other' ? typed.date : v, other: v === 'other' }; focusOn = v === 'other' ? 'nuMoreDay' : null; render(); };
    return [head,
      [where,
      h('section.np-again-set', h('div', { role: 'group', 'aria-label': grams ? 'Grams' : 'Seeds' }, less, h('label', box, h('span', grams ? 'grams' : 'seeds')), more), level, words),
      days.length > 1 ? h('section.np-again-day', h('b', 'Sown'), P.segment('Sown', days, other ? 'other' : told.date, choose), day_) : null,
      before],
      go];
  }
  /** The panel that stands open: its body, or null once what it was about is no longer on the page. */
  function panelOf(m) {
    if (!open) return wide() && !onPhone() && m.open.some(t => t.sow) ? readyPanel(m).map((x, i) => (i ? x : h('header', h('p', h('h3', 'Get ready'))))) : null;
    if (open.what === 'ready') return readyPanel(m);
    if (open.what.startsWith('more')) return morePanel();
    const g = [...m.groups, ...m.finished].find(x => holds(x, open.key)), t = g && g.jobs.find(x => x.key === open.key);
    if (!g || (open.what === 'tray' && (!g.open.length || !g.trays.length))) { open = null; return panelOf(m); }
    return open.what === 'tray' ? trayPanel(g, m) : jobPanel(t, g, m);
  }

  // ── the head and the days ──
  const goDay = iso => { open = null; Desk().show(iso, T.monday(iso)); toTop(); };
  function step(m, by) {
    open = null;
    if (m.day) Desk().show(plus(m.day, by), T.monday(plus(m.day, by)));
    else Desk().show(null, plus(m.week, 7 * by));
  }
  function titleOf(m) {
    if (m.day) return `${weekday(m.day)}, ${MONTH[d(m.day).getMonth()]} ${d(m.day).getDate()}`;
    const a = d(m.week), z = d(plus(m.week, 6));
    return `${MONTH[a.getMonth()]} ${a.getDate()} to ${a.getMonth() === z.getMonth() ? '' : `${MONTH[z.getMonth()]} `}${z.getDate()}`;
  }
  /** The trays, sheets and pots some jobs fill, else how many jobs they are. */
  function amounts(jobs) {
    const f = root.LRFSowView.fillFigures(jobs), pots = jobs.reduce((n, t) => n + (t.id === 'potup' ? t.line.pots || 0 : t.sow && t.line.batch && t.line.batch.medium === 'pots' ? t.line.batch.cells : 0), 0);
    return [f && f.trays ? plural(f.trays, 'tray') : '', f && f.sheets ? plural(f.sheets, 'sheet') : '', pots ? plural(pots, 'pot') : ''].filter(Boolean).join(', ') || (jobs.length ? plural(jobs.length, 'job') : '');
  }
  function noteOf(m) {
    const late = m.open.filter(t => t.due < m.now), due = m.open.filter(t => t.due >= m.now);
    if (onPhone() && m.groups.length) return late.length ? h('b.np-hot', `${num(m.groups.filter(g => g.late).length)} late`) : amounts(due).split(', ')[0];   // one short line
    const said = [due.length ? amounts(due) : '', due.length && !onPhone() ? seedWords(due) : '', late.length ? '' : !due.length && m.done.length ? 'all done' : ''].filter(Boolean).join(', ');
    return [said, said && late.length ? ', ' : '', late.length ? h('b.np-hot', `${amounts(late)} late`) : ''];
  }
  const daysEl = m => P.week('nuDays', Desk().days().map(x => {
    const late = !!x.late.length, rows = late ? x.late : x.open, parts = rows.length ? amounts(rows).split(', ').map(part => [parseInt(part.replace(/,/g, ''), 10), part.replace(/^\S+ /, '')]) : [];
    const held = late ? [[parts.reduce((n, part) => n + part[0], 0), 'late']] : parts;   // late trays, sheets and pots in one figure
    const seen = new Map(rows.map(t => [t.line.variety ? t.line.variety.id : 'c:' + t.line.crop.id, t.line]));
    return { day: x.day, id: `nuDay-${x.day}`, name: weekday(x.day), date: d(x.day).getDate(), held, brief: held.length ? `${num(held[0][0])} ${held[0][1]}` : x.done.length ? `${num(x.done.length)} done` : 'No jobs',
      busy: rows.length, pics: onPhone() ? null : [...seen.values()].slice(0, 3).map(l => tile(l)), late, none: !rows.length && !x.done.length, now: x.day === m.now, on: x.day === m.day,
      said: `${weekday(x.day)} ${day(d(x.day))}${rows.length ? `: ${amounts(rows)}${late ? ' late' : ''}` : x.done.length ? ': done' : ', nothing'}`, data: { hook: 'nursery-day' }, press: () => { open = null; if (x.day === m.day) Desk().show(null, m.week); else Desk().show(x.day, m.week); } };
  }));
  /** Print, for the day or the week on screen. */
  function printKey({ day: on, week }) {
    const key = at(P.key('Print', () => root.LRFPrint.open('nursery', { day: on, week }), { look: 'white', hook: 'nursery-print' }), 'nuPrint');
    key.setAttribute('aria-haspopup', 'dialog');
    return key;
  }
  /** The head's title and keys on a computer: the tabs are the Nursery's (js/traysview.js). */
  function head() {
    const m = Desk().nursery();
    const stepKey = (by, sign) => at(P.key('', () => step(m, by), { icon: sign, look: 'white', label: `${by < 0 ? 'Back' : 'Forward'} one ${m.day ? 'day' : 'week'}` }), by < 0 ? 'nuBack' : 'nuOn');
    return {
      title: [h('button.np-title-key', { type: 'button', id: 'nuDate', 'aria-haspopup': 'dialog', title: 'Go to another day', onclick: () => Desk().calendar('nuDate') }, titleOf(m), P.icon('down'))],
      keys: [h('span.np-note', noteOf(m)), printKey(m),
      m.open.some(t => t.sow) ? at(P.key('Get ready', () => show(open && open.what === 'ready' ? null : { what: 'ready' }), { look: 'white', on: open && open.what === 'ready' ? true : null }), 'nuReady') : null, moreKey(false, true),
      at(P.key('Whole week', () => { open = null; if (m.day) Desk().show(null, m.week); else goDay(m.week === T.monday(m.now) ? m.now : (m.open[0] || { due: m.week }).due); }, { look: 'white', on: !m.day }), 'nuWeek'),
      h('div.np-trio', stepKey(-1, 'left'), at(P.key('Today', () => { open = null; Desk().show(m.day ? m.now : null, T.monday(m.now)); }, { look: 'white' }), 'nuToday'), stepKey(1, 'right'))]
    };
  }

  // ── what the printed sheet says (js/nurserysheet.js): the same groups, names, rows and seeds as the list ──
  /** One day's nursery work: its groups, what they take, and what is planted out from the benches. */
  function dayOf(iso) {
    const all = root.LRFSowView.tasks().filter(t => (t.sow ? t.line.date : t.due) === iso), jobs = all.filter(t => t.half === 'nursery');
    return { day: iso, groups: groupsOf(jobs), ready: readyOf(jobs), out: all.filter(t => t.id === 'plant' && fromBench(t.line)) };
  }

  // ── the page ──
  function read() {
    const m = Desk().nursery(), all = groupsOf([...m.open, ...m.done]);
    m.groups = all.filter(g => g.open.length);
    m.finished = all.filter(g => !g.open.length);
    for (const g of m.groups) g.late = g.day < m.now;
    // the one solid green key: the next tray to sow; none while a panel holds it
    const next = m.groups[0];
    if (next && !(open && open.what !== 'ready')) next.go = true;
    paintKinds(all);
    return m;
  }
  function empty(m) {
    const more = m.next[0], any = root.LRFSowView.tasks().some(t => t.half === 'nursery'), when = m.day ? (m.day === m.now ? 'today' : `on ${weekday(m.day)}, ${day(d(m.day))}`) : m.live ? 'this week' : 'that week';
    const words = m.done.length || m.later || m.live ? (m.done.length ? `Nothing is left ${when}.` : any ? `Nothing to sow, pot up or harden off ${when}.` : 'Nothing in this plan is raised in the nursery yet.') : m.done.length ? '' : `Nothing was recorded ${when}.`;
    const go = more ? P.key(`Go to ${UI.DAYS[d(more.due).getDay()]} ${day(d(more.due))}`, () => goDay(more.due), { look: 'go', big: onPhone() }) : any || onPhone() ? null : P.key('Open the Map', () => App.setView('map'), { look: 'go' });
    if (go) go.dataset.hook = 'nursery-empty-go';
    return h('section.np-empty', { dataset: { hook: 'nursery-empty' } }, h('p', words), go);
  }
  const fieldKey = m => (m.field ? h('p.np-field-too', P.key(`${plural(m.field, 'field job')} as well, under Today`, () => root.LRFSowView.open('nursery'), { look: 'quiet', icon: 'today' })) : null);
  function computer(m) {
    const panel = panelOf(m), slim = !!panel && !wide(), cols = { hand: m.open.some(t => { const x = Desk().seed(t, m.stock); return x && x.entered; }) };
    const over = linesOver(m), where = m.groups.every(g => g.kind === 'trays' && (g.numbered || g.jobs.length > 1)), rows = [];
    let was = '';
    for (const g of m.groups) { rows.push(groupEl(g, m, cols, g.day !== was)); was = g.day; }
    const table = !rows.length && !m.finished.length ? null : h('div.np-list', { 'data-slim': slim, 'data-hand': cols.hand, 'data-late': m.groups.some(g => g.late), dataset: { hook: 'nursery-list' } },
      rows.length ? h('div.np-list-head', { 'aria-hidden': 'true' }, h('span', 'Day'), h('span', 'Tray to fill'), h('div', h('span'), h('span', 'Variety'), h('span', where ? 'Where' : 'How many'), h('span.np-how', 'How'), h('span.np-seeds', 'Seeds'), cols.hand ? h('span', 'Seed on hand') : null), h('span', 'Goes to'), h('span')) : null,
      rows, m.groups.some(g => !g.late) ? null : nextEl(m), m.finished.map(g => doneEl(g, m)));
    const main = h('div', over.length ? h('div.np-lines', over) : null, m.groups.length ? null : empty(m), m.groups.length || m.finished.length ? table : null, fieldKey(m));
    return [daysEl(m), h('div.np-beside', { 'data-open': !!panel }, main, panel ? h('aside.np-panel', { 'aria-label': 'What is pressed', dataset: { hook: 'nursery-panel' } }, panel) : null)];
  }

  // ── a phone ──
  function phoneGroup(g, m) {
    const keys = g.open.map(t => t.key), tray = g.trays.length === 1 && g.kind === 'trays', data = { dataset: jobData(g, Desk().setKey(keys)), 'data-late': g.late };
    const press = () => show(g.trays.length ? { what: 'tray', key: g.open[0].key, stop: null } : { what: 'job', key: g.open[0].key });
    const job = t => h('div.np-kind', { dataset: { job: '1', line: t.key }, 'data-over': !isOpen(t) }, tile(t.line), h('p', h('b', t.line.name), shortOf(t, m) || h('small', !isOpen(t) ? doneWord(t, m.now) : tray ? plural(t.line.batch.cells, 'cell') : [whereOf(g, t).join(', '), g.kind === 'live' ? Desk().goesTo(t)[0] : ''].filter(Boolean).join(', ')), isOpen(t) ? sayings(t) : null), g.trays.length ? chip(t.key) : null);
    const jobs = g.trays.length ? h('div', g.jobs.map(job)) : h('div', g.jobs.map(t => at(h('button.np-kind', { type: 'button', dataset: { job: '1', line: t.key }, onclick: quietly(() => show({ what: 'job', key: t.key })) }, tile(t.line), h('p', t.line.name, h('small', whereOf(g, t).join(', ')), sayings(t)), P.icon('right')), keyId('job', t.key))));
    const later = g.late && Desk().outIfToday(keys), late = g.late ? h('small.np-hot', `Not ${g.open.some(begun) ? 'finished' : g.open[0].sow ? 'sown' : 'done'} ${onDue(g.day)}`) : null;
    const face = [tray ? drawTray(g.trays[0].t, 40, 56, { lit: litOf(g) }).svg : null, h('div', h('h3', UI.named(g.title, g.jobs.map(t => t.line.name)), h('small', [g.sub, g.seeds].filter(Boolean).join(', ')), late), g.trays.length && !tray ? h('span.np-minis', small(g, 36, 10)) : null)];
    return h('section.np-group', data, g.trays.length ? at(h('button.np-face', { type: 'button', 'aria-label': `${g.title}: ${list(g.jobs.map(t => t.line.name))}`, onclick: quietly(press) }, h('span', face, P.icon('right')), jobs), keyId('tray', g.jobs[0].key)) : [h('div.np-face', face), jobs],
      later ? h('p', h('b', `${g.open[0].sow ? 'Sown' : 'Done'} today, it goes out ${day(d(later.to))}.`), ` ${plural(later.days, 'day')} later than planned.`) : null, saidOf(m, keys),
      g.late ? h('div.np-late-keys', lateKeys(g, true)) : g.trays.length ? null : h('div.np-late-keys', groupKey(g, true)));
  }
  function phone(m) {
    const panel = panelOf(m);
    if (panel) return [h('div.np-full', { dataset: { hook: 'nursery-panel' }, 'data-what': open.what }, panel[0], h('div.np-full-body', panel[1]), panel[2] ? h('div.np-full-foot', panel[2]) : null)];
    const days = [], seen = new Set();
    for (const g of m.groups) {
      if (!m.day && !seen.has(g.day) && !g.late) days.push(h('h2', `${weekday(g.day)}, ${day(d(g.day))}`));
      seen.add(g.day);
      days.push(phoneGroup(g, m));
    }
    return [P.phoneHead('Nursery', { note: noteOf(m), keys: [at(P.key('Week', () => { open = null; if (m.day) Desk().show(null, m.week); else goDay(m.week === T.monday(m.now) ? m.now : m.week); }, { look: 'white', on: !m.day }), 'nuWeek'),
      h('div.np-trio', at(P.key('', () => step(m, -1), { icon: 'left', look: 'white', label: `Back one ${m.day ? 'day' : 'week'}` }), 'nuBack'), at(P.key('', () => step(m, 1), { icon: 'right', look: 'white', label: `Forward one ${m.day ? 'day' : 'week'}` }), 'nuOn'))] }),
    h('div.np-topkeys', at(P.key([m.day ? day(d(m.day)) : shortWeek(m.week), P.icon('down')], () => Desk().calendar('nuDate'), { look: 'white', big: true }), 'nuDate'), m.open.some(t => t.sow) ? at(P.key('Get ready', () => show({ what: 'ready' }), { look: 'white', big: true }), 'nuReady') : null, moreKey(true, true)),
    daysEl(m), linesOver(m), days, m.groups.length ? null : empty(m), m.groups.some(g => !g.late) ? null : nextEl(m),
    m.finished.length ? h('section.np-group.np-done-card', h('h3', m.day ? 'Done' : 'Done this week', h('small', amountsDone(m))), m.finished.map(g => doneEl(g, m))) : null];
  }
  const amountsDone = m => plural(m.finished.length, 'job');

  /** Draw the page into `host`; what had the keyboard (`had`, its id) has it again. */
  function draw(host, had) {
    const id = focusOn || had, m = read(), tabbed = onPhone();
    focusOn = null;
    clear(host);
    add(host, h('div.np.np-nursery', { dataset: { hook: 'nursery-week' }, 'data-phone': tabbed }, tabbed ? phone(m) : computer(m)));
    document.body.toggleAttribute('data-nursery-full', tabbed && !!open);
    const el = id && root.document.getElementById(id);
    if (el) el.focus({ preventScroll: true });
    else if (id && /^nu-(sown|put|undo|cells)/.test(id)) { const next = host.querySelector('.np-key[data-look="go"]'); if (next) next.focus({ preventScroll: true }); }
  }
  function escape() {
    if (!open) return false;
    show(null);
    return true;
  }
  root.LRFNurseryWeek = { dayOf, says: { DOTS, isOpen, seedsACell, partSeeds, partsOf, rowsWord, whereOf, wordOf, shortSays, fromBench }, draw, head, escape, printKey, pick: key => { open = { what: 'tray', key, stop: null }; }, forget: () => { open = null; typed = null; } };
})(window);

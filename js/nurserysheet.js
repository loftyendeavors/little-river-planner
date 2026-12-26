/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/**
 * The Nursery's day on paper (#1310), in two forms: "drawn", every tray cell for cell with its varieties beside their rows, and "page",
 * the same trays small with their figures in columns and what leaves the benches. Both are laid out from one reading of the day
 * (LRFNurseryWeek.dayOf), so a tray's name, rows and seeds are This week's own; a tray's figures are worked out in one place (trayOf)
 * for both. Letter paper, black, three quarters of an inch clear at the left for holes.
 *
 * A page is filled block by block, measured off the screen: a block that does not fit goes whole to the next page, and a heading goes
 * with what stands under it. Each day starts a page of its own.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, TM = root.LRFTrayMap, T = root.LRFTrays;
  const { h, s, num } = UI;
  const Week = () => root.LRFNurseryWeek, Desk = () => root.LRFSowView.desk;
  const plural = (n, one, many) => `${num(n)} ${n === 1 ? one : many || one + 's'}`;
  const cap = x => x.charAt(0).toUpperCase() + x.slice(1);
  const fullDate = date => date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  const PT = 0.75;   // points to a CSS pixel: a block is measured in pixels, paper is laid out in points

  // ── what a day says ──
  const fromBench = t => root.LRFCrewSheet.fromBench(t.line);
  /** The days of the day or week on screen a form has something for: the drawn one those with a sowing, the one page those with any nursery work. */
  function days(form) {
    const { day, week } = root.LRFSowView.where(), found = new Set();
    for (const t of root.LRFSowView.tasks()) {
      const on = t.sow ? t.line.date : t.due;
      if (!(day ? on === day : T.monday(on) === week)) continue;
      if (t.half === 'nursery' ? t.sow || form === 'page' : form === 'page' && t.id === 'plant' && fromBench(t)) found.add(on);
    }
    return [...found].sort();
  }
  /** One tray of a group: its name, what kind it is, and each band of rows on it with its variety's figures, or empty. */
  function trayOf(g, x, stock, seeds) {
    const W = Week().says, { t } = x, word = W.wordOf(g), many = g.trays.length > 1, crops = t.crops.map(c => T.short(c));
    const name = !many ? g.title : x.more ? `${cap(word)}s ${num(x.at)} to ${num(x.at + x.more - 1)}` : `${cap(word)} ${num(x.at)}`;
    const beside = many && !g.numbered ? `of ${g.title}` : '', said = `${name} ${beside}`.toLowerCase();
    const bands = [];
    let next = 1;
    const empty = to => { if (to >= next) bands.push({ from: next, to, rows: `${W.rowsWord({ from: next, to })} empty` }); };
    t.parts.forEach((p, i) => {
      const job = g.jobs.find(j => j.key === p.key), each = W.seedsACell(p.line), seed = seeds.find(q => q.keys.has(p.key)), share = p.unit === 'g' ? n => n : n => Math.round(n);
      empty(p.from - 1);
      bands.push({ part: p, tone: i, from: p.from, to: p.to, name: p.name, rows: W.rowsWord(p), each: each ? num(each, 1) : '', state: p.state,
        crop: crops.length > 1 ? T.short(p.crop) : '', seeds: W.partSeeds(p, job), skipped: p.partial && p.skippedAmount > 0 ? `${num(share(p.skippedAmount))} skipped` : '',
        figure: Desk().amountText(share(p.partial && W.isOpen(job) ? p.openAmount : p.amount), p.unit).replace(/ seeds?$/, ''),
        runs: [p.before ? `carries on from ${word} ${num(x.at - 1)}` : '', (x.end || p).after ? `goes on in ${word} ${num(x.at + (x.more || 1))}` : ''].filter(Boolean),
        hand: W.isOpen(job) && seed ? W.shortSays(seed, stock) : '' });
      next = p.to + 1;
    });
    empty(t.rows);
    return { t, more: x.more || 0, name, beside: [beside, crops.length === 1 && !said.includes(crops[0].toLowerCase()) ? crops[0] : ''].filter(Boolean).join(', '), size: `${num(t.cells)} cells`, bands };
  }
  /** Three or more full trays of one variety, one after another, stand as one drawing with a small tray to tick for each. */
  function alike(trays) {
    const out = [], full = x => x.t.parts.length === 1 && x.t.emptyFrom === null;
    for (const x of trays) {
      const run = out[out.length - 1];
      if (run && full(x) && full(run[0]) && run[0].t.parts[0].key === x.t.parts[0].key) run.push(x); else out.push([x]);
    }
    return out.flatMap(run => (run.length > 2 ? [{ ...run[0], more: run.length, end: run[run.length - 1].t.parts[0] }] : run));
  }
  function read(iso) {
    const d = Week().dayOf(iso), W = Week().says, stock = App.stockNow(), kinds = new Map();
    for (const g of d.groups) for (const t of g.open) if (t.line.stockKey) kinds.set(t.line.stockKey, [...(kinds.get(t.line.stockKey) || []), t.key]);
    const seeds = d.ready.seeds.map(x => ({ ...x, on: Desk().seed(x.t, stock), keys: new Set(kinds.get(x.t.line.stockKey) || [x.t.key]) }));
    const known = seeds.some(x => x.on && x.on.entered);   // no lot of any of it entered: stock has nothing to say, here as on the page
    const kind = wool => d.groups.filter(g => g.kind === 'trays' && !!g.wool === wool).flatMap(g => alike(g.trays).map(x => trayOf(g, x, stock, known ? seeds : [])));
    const live = d.groups.filter(g => g.kind === 'live');
    const stakes = d.groups.reduce((n, g) => n + (g.kind === 'trays' ? g.trays.reduce((k, x) => k + x.t.parts.filter(p => p.state === 'open').length, 0) : g.kind === 'live' ? g.open.reduce((k, t) => k + Math.ceil(t.line.trays - 1e-9), 0) : g.kind === 'pots' ? g.open.length : 0), 0);
    return { ...d, stock, seeds, known, stakes, trays: kind(false), sheets: kind(true), live, pots: d.groups.filter(g => g.kind === 'pots'), leaves: d.groups.filter(g => g.kind === 'potup' || g.kind === 'harden'), isOpen: W.isOpen };
  }

  // ── pages ──
  /** One report: its pages, all of one form, each filled until the next block would not fit. */
  class Paper {
    constructor(host, form) {
      Object.assign(this, { host, form, farm: String((App.state.plan.settings || {}).farm || '').trim(), printed: new Date(), pages: [] });
    }
    page(iso) {
      this.day = iso;
      const date = E.s2d(iso), number = h('span.np-sheet-n'), body = h('div.np-sheet-body');
      const el = h('section.np-sheet', { dataset: { hook: 'nursery-sheet', form: this.form, day: iso } },
        h('header', h('p', h('b', this.form === 'page' ? 'Nursery' : 'Sow'), this.farm ? h('span.np-sheet-farm', sprig(), this.farm) : null, number), h('h1', h('b', date.toLocaleDateString('en-US', { weekday: 'long' })), ` ${date.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}`)),
        body, h('footer', `For ${fullDate(date)}. Printed ${fullDate(this.printed)}, ${this.printed.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).toLowerCase()}`));
      this.host.append(el);
      this.pages.push({ number, body });
      this.body = body;
    }
    fits() { return this.body.scrollHeight <= this.body.clientHeight + 0.5; }
    /** Put a block on the page, or whole on the next. `settle` lays out what has to be measured first. `held`: it never starts a page alone. `under`: the heading said again where it goes over without it. */
    add(el, { settle, held, under } = {}) {
      this.body.append(el);
      if (settle) settle();
      if (this.fits() || this.body.children.length < 2) return;
      const with_ = [el];
      while (this.body.children.length > 1) {
        const last = this.body.children[this.body.children.length - 1 - with_.length];
        if (!last || !(last.classList.contains('np-sheet-head') || (held && with_.length === 1))) break;
        with_.unshift(last);
      }
      if (with_.length === this.body.children.length) return;   // it is all the page holds: a new page would not have more room
      for (const x of with_) x.remove();
      this.page(this.day);
      if (under && !with_[0].classList.contains('np-sheet-head')) this.body.append(heading(under, 'continued'));
      this.body.append(...with_);
    }
    end() { this.pages.forEach((p, i) => { p.number.textContent = `Page ${i + 1} of ${this.pages.length}`; }); }
  }
  const sprig = () => s('svg', { viewBox: '0 0 20 20', 'aria-hidden': 'true' }, s('path', { d: 'M9.4 19.5V8h1.2v11.500ZM10 9.500C7 6.500 7.600 2.500 10 .5c2.400 2 3 6 0 9ZM10 14.500c-4 .3-6.600-1.500-7.200-4.500 3.200-.4 6.200 1 7.200 4.500ZM10 14.500c4 .3 6.600-1.500 7.200-4.500-3.200-.4-6.200 1-7.200 4.500Z' }));
  const box = done => h('i.np-sheet-box', done ? s('svg', { viewBox: '0 0 12 12', 'aria-hidden': 'true' }, s('path', { d: 'M2.200 6.400l2.600 2.600 5-5.800' })) : null);
  const heading = (words, small, end) => h('div.np-sheet-head', h('h2', words), small ? h('span', small) : null, end ? h('span.np-sheet-end', end) : null);
  const smallTrays = n => h('span.np-sheet-lots', Array.from({ length: Math.min(n, 24) }, () => h('i')), n > 24 ? h('span', `+${num(n - 24)}`) : null);

  // ── a tray, to its real proportions: 10 by 20 inches outside whatever its cells ──
  let made = 0;
  /** Four tones that a worn black printer still keeps apart: light grey, a slanted line, dots, level lines. White is always empty. */
  function tones(id, k) {
    const tile = (name, size, turn, ...marks) => s('pattern', { id: id + name, width: size * k, height: size * k, patternUnits: 'userSpaceOnUse', patternTransform: turn ? 'rotate(45)' : null }, s('rect', { width: 9, height: 9, fill: '#fff' }), ...marks);
    return s('defs', tile('b', 2.5, true, s('rect', { width: 0.62 * k, height: 9 })), tile('c', 2.7, true, s('circle', { cx: 1.35 * k, cy: 1.35 * k, r: 0.62 * k })), tile('d', 2.4, false, s('rect', { width: 9, height: 0.6 * k })));
  }
  function drawTray({ t, bands }, big) {
    const W = big ? 118 : 52, H = W * 2, rim = big ? 6 : 3.6, left = big ? 16 : 13, top = big ? 12 : 0, gap = big ? 5 : 3, id = `npt${++made}`;
    const ph = (H - rim * 2 - (bands.length - 1) * gap) / t.rows, pw = (W - rim * 2) / t.cols, edge = big ? 0.95 : 0.5, places = [];
    const svg = s('svg', { viewBox: `0 0 ${left + W + 1} ${top + H + 1}`, role: 'img', 'aria-label': bands.map(b => (b.part ? `${b.name}, ${b.rows.toLowerCase()}` : b.rows)).join('; ') }, tones(id, big ? 1 : 0.82),
      big ? s('text', { x: left + W / 2, y: 8, 'text-anchor': 'middle', 'font-size': 9 }, 'Stake end') : null, s('rect', { x: left + 0.5, y: top + 0.5, width: W - 1, height: H - 1, rx: big ? 9 : 5.5, fill: '#fff', stroke: '#000', 'stroke-width': big ? 1.1 : 0.8 }));
    svg.style.width = `${left + W + 1}pt`; svg.style.height = `${top + H + 1}pt`;
    let y = top + rim;
    for (const b of bands) {
      const start = y, sown = b.part && b.state !== 'skipped', cw = pw - edge * 2, ch = ph - edge * 2, tone = b.tone % 4, seeds = big && sown && Week().says.DOTS[Week().says.seedsACell(b.part.line)];
      const cells = s('g', { fill: !sown ? '#fff' : tone ? `url(#${id}${'abcd'[tone]})` : '#dedede', stroke: sown ? '#000' : '#a4a4a4', 'stroke-width': sown ? (big ? 0.6 : 0.42) : 0.4, dataset: { rows: `${b.from}-${b.to}` } }), dots = s('g'), round = Math.min(cw, ch) * 0.27;
      let shape = '';   // one shape a variety: filled cell by cell, a print carries the pattern again for every cell and one page passes 30 MB
      for (let r = b.from; r <= b.to; r++, y += ph) {
        for (let c = 0; c < t.cols; c++) {
          const x = left + rim + c * pw;
          shape += `M${x + edge + round} ${y + edge}h${cw - round * 2}a${round} ${round} 0 0 1 ${round} ${round}v${ch - round * 2}a${round} ${round} 0 0 1 ${-round} ${round}h${round * 2 - cw}a${round} ${round} 0 0 1 ${-round} ${-round}v${round * 2 - ch}a${round} ${round} 0 0 1 ${round} ${-round}z`;
          for (const [dx, dy] of seeds || []) {
            const at = { cx: x + edge + dx * cw, cy: y + edge + dy * ch }, r0 = Math.min(1.5, Math.min(cw, ch) * 0.16);
            if (tone) dots.prepend(s('circle', { ...at, r: r0 * 2, fill: '#fff' }));   // a clear ring, so a seed is not lost in the tone
            dots.append(s('circle', { ...at, r: r0 }));
          }
        }
        if (ph >= 9.6 || r === b.from || (r === t.rows && (b.to - b.from) * ph >= 9)) svg.append(s('text', { x: left - 4, y: y + ph / 2 + 3.1, 'text-anchor': 'end', 'font-size': 9 }, String(r)));
      }
      cells.append(s('path', { d: shape }));
      svg.append(cells, dots);
      places.push({ top: start - top, bottom: y - top });
      y += gap;
    }
    return { svg, places, height: H, top };
  }
  /** Each label starts level with its first row and is pushed down only where rows are few; the bar holds it to the rows it names. */
  function settle(labels, drawn) {
    const items = labels.els.map((el, i) => ({ el, mid: drawn.places[i].top, a: 0, h: el.offsetHeight * PT }));
    TM.place(items, drawn.height, 1);
    items.forEach((it, i) => {
      it.el.style.top = `${it.top}pt`;
      const from = Math.max(drawn.places[i].top, it.top) + 15.5, to = drawn.places[i].bottom - 1, bar = labels.bars[i];
      if (bar && to - from >= 3) { bar.style.top = `${from}pt`; bar.style.height = `${to - from}pt`; } else if (bar) bar.remove();
    });
    labels.box.style.height = `${Math.max(drawn.height, ...items.map(it => it.top + it.h))}pt`;
  }
  const stateSays = b => (b.state === 'skipped' ? 'Skipped' : b.state === 'done' ? 'Sown' : '');
  const tick = b => (b.state === 'skipped' ? null : box(b.state === 'done'));
  const nameOf = b => h('b', { 'data-long': b.name.split(/[\s-]/).some(w => w.length > 11) }, b.name);
  /** The words of one variety beside a tray drawn large. Past six on a tray the lines run together, so that the tray keeps to its page. */
  function wordsLarge(b, x, tight) {
    const seeds = [b.seeds, b.skipped, b.each && !b.part.partial ? `${b.each} a cell` : ''].filter(Boolean).join(', '), alikes = x.more ? `${num(x.more)} alike, ${allSeeds(x)} in all` : '';
    const lines = [seeds, [b.rows, b.crop].filter(Boolean).join(', '), stateSays(b), ...b.runs.map(cap)].filter(Boolean);
    return [tick(b), nameOf(b), tight ? h('span', lines.join(', ')) : lines.map(w => h('span', w)), x.more ? [smallTrays(x.more), h('span', alikes)] : null];
  }
  /** The seed of trays all alike together: of a sowing recorded in part, what is left. */
  const allSeeds = x => {
    const { part, state } = x.bands[0], left = part.partial && state === 'open', each = left ? part.openAmount : part.amount;
    return `${Desk().amountText((part.unit === 'g' ? each : Math.round(each)) * x.more, part.unit)}${left ? ' left' : ''}`;
  };
  /** The seed of a sowing that is listed, not drawn: what it takes, or what is left, done and skipped of one recorded in part. */
  function lineSeeds(l) {
    if (l.state === 'part') return [`${Desk().amountText(l.openAmount, l.unit)} left`, l.doneAmount > 0 ? `${num(l.doneAmount)} done` : '', l.skippedAmount > 0 ? `${num(l.skippedAmount)} skipped` : ''].filter(Boolean).join(', ');
    return l.amount > 0 ? Desk().amountText(l.state === 'done' && l.doneAmount > 0 ? l.doneAmount : l.amount, l.unit) : '';
  }
  /** On the one page: rows, seeds a cell and seeds in columns, the rest in small under the name. */
  function wordsSmall(b, x) {
    const state = [b.crop, stateSays(b), b.part.partial && b.state === 'open' ? b.seeds : '', b.skipped, b.hand, ...b.runs].filter(Boolean).join(', ');
    return [tick(b), nameOf(b), h('span', b.from === b.to ? num(b.from) : `${num(b.from)}–${num(b.to)}`), h('span', b.each), h('b', b.figure), state ? h('small', cap(state)) : null, x.more ? h('small', smallTrays(x.more), `${num(x.more)} alike, ${allSeeds(x)} in all`) : null];
  }
  function trayBlock(x, big) {
    const drawn = drawTray(x, big), named = x.named || x.bands, tight = named.filter(b => b.part).length > 6;
    const bars = named.map(b => (b.part ? h('i.np-sheet-bar') : null));
    const els = named.map(b => h('div.np-sheet-label', { 'data-empty': !b.part, dataset: b.part ? { line: b.part.key } : {} }, b.part ? (big ? wordsLarge(b, x, tight) : wordsSmall(b, x)) : h('span', b.rows)));
    const holder = h('div.np-sheet-labels', { style: { marginTop: `${drawn.top}pt` } }, bars, els);
    const el = h('div.np-sheet-tray', { dataset: { hook: 'nursery-sheet-tray', trays: String(named[0] === x.bands[0] ? x.more || 1 : 0), name: x.name } },
      h('p', h('b', x.name), x.beside ? h('span', x.beside) : null, x.named ? h('span', `rows ${num(named[0].from)} to ${num(named[named.length - 1].to)}`) : null, big ? h('span.np-sheet-end', x.size) : [h('span.np-sheet-small', x.size), h('span.np-sheet-cols', h('span', 'Rows'), h('span', 'A cell'), h('span', 'Seeds'))]),
      h('div', drawn.svg, holder));
    return { el, settle: () => settle({ box: holder, els, bars }, { ...drawn, places: named.map(b => drawn.places[x.bands.indexOf(b)]) }) };
  }
  /** A tray with more names than a page is long stands twice, each time with half of them, and again if need be. */
  function halve(x) {
    const named = x.named || x.bands, half = Math.ceil(named.length / 2);
    return named.length < 2 ? [x] : [{ ...x, named: named.slice(0, half) }, { ...x, named: named.slice(half) }];
  }
  function addTrays(paper, list, big) {
    for (let i = 0; i < list.length; i += 2) {
      const pair = list.slice(i, i + 2).map(x => trayBlock(x, big));
      const el = h('div.np-sheet-pair', pair.map(b => b.el));
      paper.add(el, { settle: () => pair.forEach(b => b.settle()) });
      const halves = paper.fits() ? [] : list.slice(i, i + 2).flatMap(halve);
      if (halves.length > pair.length) { el.remove(); addTrays(paper, halves, big); }
    }
  }

  // ── the other blocks ──
  /** What to bring out: [how many, of what, a small line]. */
  function readyList({ ready: r, stakes }) {
    const of = ([label, n]) => (/^\d+$/.test(label) ? [n, `${label}-cell ${n === 1 ? 'tray' : 'trays'}`] : [n, n === 1 ? label : `${label}s`]);
    return [...(r.f ? r.f.sizes.map(of) : []), r.pots ? [r.pots, r.pots === 1 ? 'pot to sow in' : 'pots to sow in'] : null, r.bags ? [r.bags, `${r.bags === 1 ? 'bag' : 'bags'} of mix`, r.mixSays] : null, stakes ? [stakes, stakes === 1 ? 'stake' : 'stakes'] : null].filter(Boolean);
  }
  const unsaidOf = d => d.ready.unsaid.filter(Boolean).map(w => h('p.np-sheet-unsaid', w));
  function seedTable(d) {
    const bare = (n, unit) => Desk().amountText(n, unit).replace(/ seeds?$/, ''), half = d.seeds.length > 4 ? Math.ceil(d.seeds.length / 2) : d.seeds.length;
    const row = x => {
      const { unit, name } = x.t.line, on = x.on, short = on && on.entered && on.have + 1e-9 < x.wants;
      return h('p', { dataset: { seed: name } }, box(), h('b', name), h('span', bare(x.need, unit)), d.known ? [h('span', on && on.entered ? bare(on.have, unit) : '–'), h('b', short ? bare(x.wants - on.have, unit) : '')] : null);
    };
    const part = list => h('div', h('p.np-sheet-small', h('i'), h('span', 'Seed'), h('span', 'Sow'), d.known ? [h('span', 'Have'), h('span', 'Short')] : null), list.map(row));
    return h('div.np-sheet-seeds', { 'data-known': d.known, 'data-two': half < d.seeds.length }, part(d.seeds.slice(0, half)), half < d.seeds.length ? part(d.seeds.slice(half)) : null,
      d.known && d.seeds.some(x => !x.on || !x.on.entered) ? h('div.np-sheet-small', '– no seed entered') : null);
  }
  function addLive(paper, d, big) {
    for (const g of d.live) {
      const to = [...new Set(g.jobs.map(t => Desk().goesTo(t)[0]).filter(Boolean))], word = t => (t.state === 'skipped' ? 'skipped' : d.isOpen(t) ? '' : 'sown');
      paper.add(heading(g.title, g.sub, to.length === 1 ? `for ${to[0]}` : ''));
      for (let i = 0; i < g.jobs.length; i += 4) {
        paper.add(h('div.np-sheet-live', { 'data-big': big }, g.jobs.slice(i, i + 4).map(t => {
          const n = Math.ceil(t.line.trays - 1e-9), each = Week().says.seedsACell(t.line), amount = lineSeeds(t.line);
          return h('div', { dataset: { hook: 'nursery-sheet-live', trays: String(n), line: t.key } }, word(t) === 'sown' ? box(true) : null, smallTrays(n), h('p', h('b', t.line.name), h('span', plural(n, 'tray')), amount ? h('span', `${amount}${each ? `, ${num(each, 1)} a cell` : ''}`) : null, to.length > 1 ? h('span', `for ${Desk().goesTo(t)[0]}`) : null, word(t) ? h('span', word(t)) : null));
        })));
      }
    }
  }
  const row = (t, name, small, where, amount, open) => h('div.np-sheet-row', { dataset: t ? { line: t.key } : {} }, t && t.state === 'skipped' ? h('i') : box(!open), h('span', h('b', name), small ? ` ${small}` : ''), h('span', where), h('span', amount));
  /** Pots, and trays whose rows can't be told: listed, not drawn. */
  function addPots(paper, d) {
    for (const g of d.pots) {
      paper.add(heading(g.title));
      for (const t of g.jobs) paper.add(row(t, t.line.name, t.line.variety ? T.short(t.line.crop.name) : '', Week().says.whereOf(g, t).join(', '), [lineSeeds(t.line), t.state === 'skipped' ? 'skipped' : ''].filter(Boolean).join(', '), d.isOpen(t)), { under: g.title });
    }
  }
  /** What leaves the benches: potted up, hardened off, planted out. Several varieties for the towers are one line, as one walk with one stack of sheets. */
  function addLeaving(paper, d) {
    const rows = [], done = t => !d.isOpen(t), crop = t => (t.line.variety ? T.short(t.line.crop.name) : '');
    for (const g of d.leaves) for (const t of g.jobs) if (t.state !== 'skipped') rows.push(row(t, t.line.name, crop(t), g.kind === 'potup' ? 'pot up' : 'harden off', Desk().handling(t).filter(Boolean).join(', '), !done(t)));
    const out = d.out.filter(t => t.state !== 'skipped'), towers = new Map();
    for (const t of out) {
      const inTower = t.line.members.every(m => m.r.tw), key = inTower ? `${t.line.garden ? t.line.garden.id : ''}|${done(t)}` : t.key;
      towers.set(key, [...(towers.get(key) || []), t]);
    }
    for (const list of towers.values()) {
      const [t] = list, where = `to ${list.length > 1 ? T.short(t.line.garden.name) : Desk().goesTo(t)[0]}`;
      if (list.length === 1) { rows.push(row(t, t.line.name, crop(t), where, Desk().handling(t)[0], !done(t))); continue; }
      const beds = new Set(list.flatMap(x => x.line.members.map(m => m.r.b.id))).size, crops = [...new Set(list.map(x => T.short(x.line.crop.name)))], stand = TM.standing(root.LRFSowView.figures().list, list.flatMap(x => x.line.members.map(m => m.p.id)));
      rows.push(row(t, crops.join(', '), '', `${where}, ${plural(beds, 'tower')}`, stand.all ? plural(new Set(stand.sowings.flatMap(x => x.trays.map(y => y.id))).size, 'sheet') : plural(Math.ceil(list.reduce((n, x) => n + x.line.plants, 0) - 1e-9), 'plant'), !done(t)));
    }
    if (rows.length) paper.add(heading('Off the benches'));
    for (const r of rows) paper.add(r, { under: 'Off the benches' });
  }
  const sign = who => h('div.np-sheet-sign', [who, 'Date', 'Time'].map((w, i) => [h('span', w), h('i', { 'data-wide': !i })]));
  const STOP = 'Stopped early? Draw a line where you stopped.';
  const grid = list => { const { t } = list[0]; return list.every(x => x.t.cells === t.cells && x.t.rows === t.rows) ? `${num(t.rows)} rows of ${num(t.cols)}` : ''; };

  /** The day with every tray drawn. */
  function drawnDay(paper, iso) {
    const d = read(iso), list = readyList(d);
    paper.page(iso);
    if (list.length || d.seeds.length) paper.add(h('div.np-sheet-ready', h('div', list.map(([n, what, small]) => h('p', box(), h('b', num(n)), h('span', what, small ? h('small', small) : null)))), d.seeds.length ? seedTable(d) : null));
    for (const p of unsaidOf(d)) paper.add(p);
    if (d.trays.length) { paper.add(heading('Trays', grid(d.trays), STOP)); addTrays(paper, d.trays, true); }
    addLive(paper, d, true);
    addPots(paper, d);
    if (d.sheets.length) { paper.add(heading('Rockwool sheets', grid(d.sheets), STOP)); addTrays(paper, d.sheets, true); }
    paper.add(sign('Sown by'), { held: true });
  }
  /** The same day on one page, with what leaves the benches. */
  function pagedDay(paper, iso) {
    const d = read(iso), list = readyList(d);
    paper.page(iso);
    if (list.length) paper.add(h('div.np-sheet-strip', list.map(([n, what]) => h('p', box(), h('b', num(n)), h('span', what)))));
    for (const p of unsaidOf(d)) paper.add(p);
    addTrays(paper, [...d.trays, ...d.sheets], false);
    addLive(paper, d, false);
    addPots(paper, d);
    addLeaving(paper, d);
    paper.add(sign('Done by'), { held: true });
  }

  /** The sheets of these days put into #printSheet, ready to print; gives back their number (0 where no day is asked for). */
  function prepare(form, list) {
    if (!list.length) return 0;
    let host = root.document.getElementById('printSheet');
    if (!host) { host = h('div', { id: 'printSheet' }); root.document.body.append(host); }
    const pages = h('div.np-sheets', { 'data-measure': true });   // laid out off the page: #printSheet is not shown until it prints
    root.document.body.append(pages);
    const paper = new Paper(pages, form);
    for (const iso of list) (form === 'page' ? pagedDay : drawnDay)(paper, iso);
    paper.end();
    pages.removeAttribute('data-measure');
    host.replaceChildren(pages);
    return paper.pages.length;
  }
  function print(form, list) {
    if (!prepare(form, list)) return;
    const { classList } = root.document.body;
    classList.add('printing');
    const done = () => { classList.remove('printing'); root.removeEventListener('afterprint', done); };
    root.addEventListener('afterprint', done);
    try { root.print(); } catch (_) { UI.toast('Printing is not available in this view.'); }
    setTimeout(done, 1500);
  }
  root.LRFNurserySheet = { days, prepare, print };
})(window);

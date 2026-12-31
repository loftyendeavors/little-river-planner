/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — the crop card (#1123): what it comes to, its year, its bed, and Scout at the foot. Each picture
 * has one line of figures under it; every other figure and step is one press on the revenue. A pressed bed shows what stands
 * in it on the map's day, else its open ground and what fits there.
 *
 * On the Map a bed's card is js/mapbed.js, made from the figures, steps and menus here. The year is js/cardyear.js, the bed js/cardbed.js, Scout js/cardscout.js; what they share is js/cardkit.js. Every change goes
 * through the function that made it before (App.updatePlanting and the rest), one step and one Undo. The card's host (its
 * menus, its calendar, the walk) is js/card.js, handed in as H.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, K = root.LRFCardKit, BL = root.LRFBedLines;
  const { h, clear, day, num, span } = UI;

  // what stays as the card is drawn again: what is open in it, a pull that was refused. The crop picked in an opening is kept
  // where the Openings list and the side panel keep it (LRFAhead.state.O)
  const C = { open: '', ask: false, over: null, key: '', stay: null, sort: '', line: null, warned: false, focus: null, box: null, pose: null, tall: 0, H: null };

  // ── saving ──
  const keep = (p, change, label) => {
    if (!K.same(p, change) && App.updatePlanting(p.id, change, label)) return true;
    C.H.draw();
    return false;
  };
  const keepPlaces = (T, at, label) => {
    if (!App.commit(label, BL.placeOps(T, at), { unchecked: true })) C.H.draw();
  };
  /** A change that would run into another crop is not saved: Scout says so, with the nearest day that fits, or what to move. */
  function held(now, change) {
    const x = K.read(K.after(now.p, change)), no = x && K.stops(now.p, x.p);
    if (!no) return false;
    const nearer = K.nearest(now.p, change);
    C.over = { id: now.p.id, bad: true, text: no, act: nearer ? `${day(E.s2d(nearer.date))} fits` : '', change: nearer, label: 'Change date' };
    const more = !nearer && K.pushed(now.p, change);
    if (more) Object.assign(C.over, { act: more.who.length > 1 ? 'Move the rest too' : `Move the ${more.who[0]} too`, ops: more.ops, label: `Move ${K.joined(now.r)} and what follows` });
    C.H.draw();
    return true;
  }
  function toggle(name) {
    C.open = C.open === name ? '' : name;
    C.H.draw();
    if (!C.open || C.open === 'steps') return;
    requestAnimationFrame(() => {
      const panel = document.querySelector('.gc-more');
      if (panel) panel.scrollIntoView({ block: 'start', behavior: still() ? 'auto' : 'smooth' });
    });
  }
  /** Another sowing or planting of this bed, gone to from a picture. */
  function go(id) {
    C.ask = false;
    C.stay = id;
    App.select({ type: 'planting', id });
  }

  // ── a day pressed: the one calendar, which says first what the day would do ──
  function solve(p, change, test) {
    for (let n = 1; n < 400; n++) {
      const x = K.read(K.after(p, change(n)));
      if (x && test(x)) return change(n);
    }
    return null;
  }
  function changeDay(kind, x, anchor) {
    const p = x.p;
    if (kind === 'plant') return C.H.openCalendar(p, anchor);
    const first = kind === 'pick', from = first ? x.r.first : x.out;
    const to = v => (first ? solve(p, n => ({ dtm: n, timingMode: 'manual' }), y => +y.r.first >= +E.s2d(v))
      : root.LRFPanels.edit.picked(K.eng(), p, Math.max(1, E.dayDiff(E.s2d(v), x.r.first) + 1))[0]);
    const says = v => {
      const change = to(v), y = change && K.read(K.after(p, change));
      if (!y) return [h('p', 'That day cannot be worked out.')];
      const w = K.worth(y.p, y.r);
      return [h('p', h('b', day(E.s2d(v)))), h('p', first ? `${K.dayDiffWords(y.r.first, y.from)} in the bed before picking` : `Picked for ${K.plural(y.r.harvestDays, 'day')}`),
        h('p', `Bed ready ${y.free ? day(y.free) : 'later'}`), w ? h('p', w.amount) : null];
    };
    return C.H.pickDay(anchor, { title: first ? 'First picking' : 'Last picking', sub: App.cropLabel(p), value: E.d2s(from), min: E.d2s(first ? E.addDays(x.from, 1) : x.r.first), says,
      pick: v => {
        const change = to(v);
        if (change && !held(x, change)) keep(p, change, first ? 'Change days to harvest' : 'Change harvest days');
      } });
  }
  function sowDay(x, anchor) {
    C.H.pickDay(anchor, { title: 'Sow on', sub: App.cropLabel(x.p), value: E.d2s(x.sow), max: E.d2s(E.addDays(x.from, -1)),
      says: v => [h('p', h('b', day(E.s2d(v)))), h('p', `${K.dayDiffWords(x.from, E.s2d(v))} in the tray before planting`)],
      pick: v => {
        if (!App.planSowings([x.p.id], v)) C.H.draw();
      } });
  }

  // ── the name pressed: the crop's varieties, with their pictures ──
  let pop = null;
  const shutPop = () => {
    if (pop) pop.remove();
    pop = null;
  };
  document.addEventListener('pointerdown', ev => {
    if (pop && !pop.contains(ev.target) && !ev.target.closest('.gc-name')) shutPop();
  }, true);
  document.addEventListener('keydown', ev => {
    if (!pop || ev.key !== 'Escape') return;
    ev.stopPropagation();
    shutPop();
  }, true);
  /** A sowing recorded stays counted from the packet it came from, whatever its planting is called next: said once, with the way to put it right. */
  function packetKept(id) {
    const said = root.LRFPanels.stillFrom(K.eng().planting(id));
    if (!said) return;
    C.H.say(said, [{ label: 'Undo', run: App.undo }, { label: 'Correct sowing', run: () => {
      C.open = 'work';
      C.H.draw();
      const key = C.box.querySelector('[data-sow="correct"]');
      if (!key) return;
      key.click();
      C.box.querySelector('.card-sow').scrollIntoView({ block: 'center' });
    } }]);
  }
  function varieties(p, anchor) {
    if (pop) return shutPop();
    const e = K.eng(), at = anchor.getBoundingClientRect(), list = e.varietiesOf(p.cropId).slice(), own = e.variety(p.varietyId);
    if (own && !list.includes(own)) list.unshift(own);
    const row = v => h('button', { type: 'button', role: 'menuitemradio', 'aria-checked': String((v ? v.id : null) === (p.varietyId || null)), dataset: { hook: 'gc-variety', variety: v ? v.id : '' },
      onclick: () => {
        shutPop();
        const edit = root.LRFPanels.edit.variety(v ? v.id : '');
        if (edit && keep(p, ...edit)) packetKept(p.id);
      } },
      v ? root.LRFThumbs.el({ varietyId: v.id, cropId: p.cropId, color: e.cropColor(e.crop(p.cropId)), label: v.name, size: 40 }) : h('i.gc-none'), h('span', v ? v.name : 'No variety chosen'));
    pop = h('div.gc-pop', { role: 'menu', 'aria-label': 'Variety', style: { left: at.left - 8 + 'px', top: at.bottom + 4 + 'px' } }, list.map(row), row(null));
    document.body.append(pop);
    const size = pop.getBoundingClientRect();
    if (size.right > root.innerWidth - 8) pop.style.left = root.innerWidth - 8 - size.width + 'px';
    if (size.bottom > root.innerHeight - 8) pop.style.maxHeight = root.innerHeight - 8 - size.top + 'px';
    const first = pop.querySelector('[aria-checked="true"]') || pop.querySelector('button');
    first.focus({ preventScroll: true });
    return null;
  }

  // ── the figures of a planting ──
  /** What it is sown in, in a word or two, said with the sowing day. */
  function vessel(x) {
    const s = x.r.sowing;
    if (!s || s.error) return '';
    if (s.medium === 'pots') return `${num(x.r.c.potSize || 4.5, 2)} in pots`;
    return s.medium === 'rockwool' ? 'rockwool' : `${num((s.tray || {}).cells || x.r.c.tray)}-cell`;
  }
  const rate = r => (r.physicalLength && r.seeds ? `${num(r.seeds / Math.max(1, r.rows * r.physicalLength), 1)} a ft` : '');
  /** What is planted out: the pot it was moved up to where it has one, else how many plants, and how many of them went in once that is recorded. */
  function goes(x) {
    if (root.LRFWeek.steps(K.eng(), x.p).some(j => j.kind === 'potup')) return `${num(x.r.c.potSize || 4.5, 2)} in pots`;
    if (!x.r.plants) return '';
    return K.eng().setOut(x.p) == null ? K.plural(Math.round(x.r.plants), 'plant') : `${K.plantsSaid(x.p, x.r)} plants`;
  }
  /** Orange, while a change is tried, on each figure it would move. */
  const mark = (node, moved) => {
    if (moved) node.classList.add('diff');
    return node;
  };

  /** The line under the year: its days. `y` is what is shown, `x` what the plan has. */
  function whenCells(x, y, brief = false) {
    const R = y.r, words = brief ? { sow: 'Sown', plant: 'Planted', pick: 'First pick', out: 'Last pick' } : { sow: 'Sow', plant: 'Plant', pick: 'First picking', out: 'Last picking' }, live = y !== x, inTray = y.sow || R.c.method === 'TP' || R.bulbs, shut = K.closed(x.p, x.r), cells = [];
    if (y.sow) cells.push(mark(K.cell(words.sow, day(y.sow), { under: vessel(y), press: a => sowDay(x, a), title: App.nurseryWord(`Change the sowing day. ${K.dayDiffWords(y.from, y.sow)} in the nursery`), why: shut.sow, key: 'sow' }), live && +y.sow !== +x.sow));
    cells.push(mark(K.cell(inTray ? words.plant : words.sow, day(y.from), { under: inTray ? goes(y) : 'direct', press: a => changeDay('plant', x, a), why: shut.plant, key: 'plant' }), live && +y.from !== +x.from));
    if (!inTray && R.seeds) cells.push(mark(K.cell('Seeds', num(R.seeds), { under: rate(R), key: 'seeds' }), live && R.seeds !== x.r.seeds));
    if (!(R.harvestDays > 0)) return [...cells, K.cell(words.pick, 'None', { off: true }), K.cell('Out', day(y.out), { off: true })];
    cells.push(mark(K.cell(words.pick, day(R.first), { under: `in ${K.dayDiffWords(R.first, y.from)}`, press: a => changeDay('pick', x, a), why: shut.pick, key: 'pick', title: 'Press to change' }), live && +R.first !== +x.r.first));
    cells.push(mark(K.cell(words.out, day(y.out), { under: `${brief ? '' : 'for '}${K.plural(R.harvestDays, 'day')}`, press: a => changeDay('out', x, a), why: shut.out, key: 'out', title: 'Press to change' }), live && +y.out !== +x.out));
    return cells;
  }
  /** A typed change saved, unless it changes nothing or cannot be held. */
  function typed(now, change, label) {
    if (K.same(now.p, change)) C.H.draw();
    else if (!held(now, change)) keep(now.p, change, label);
  }
  /**
   * The rows or a spacing typed: a number over none is saved as the one field it is. A spacing emptied is Crop data's again, where
   * the planting has one of its own and has its bed's rows to itself; any other emptied box, a zero or less, changes nothing.
   */
  function typedLie(x, field, raw, shown, label) {
    const across = field !== 'inRow' && x.p.tapeAt ? { tapeAt: null } : {};   // the drip lines go back with the rows
    const n = field === 'rowsPerBed' ? Math.min(24, Math.round(+raw)) : +raw, emptied = String(raw).trim() === '';
    const back = emptied && field !== 'rowsPerBed' && x.p[field] != null && !x.p.bedLayout;
    if (!back && (emptied || !(n > 0) || n === shown)) C.H.draw();
    else typed(x, { [field]: back ? null : n, ...across }, label);
  }
  /** Its feet of the bed, or how many containers it fills. Emptied: all of it. A zero or less changes nothing. */
  function typedLength(x, raw) {
    const emptied = String(raw).trim() === '', n = x.r.ct ? Math.round(+raw) : +raw;
    if (!emptied && !(n > 0)) C.H.draw();
    else typed(x, ...root.LRFPanels.edit.length(K.eng(), x.p, emptied ? '' : n));
  }
  /** Its days to harvest (`dtm`) or its harvest days (`hw`), as the side panel's boxes take them. Emptied: Crop data's. */
  function typedDays(x, field, raw) {
    const { dtm, picked } = root.LRFPanels.edit, text = String(raw).trim(), least = field === 'dtm' ? 1 : 0;
    if (text !== '' && !(Math.round(+text) >= least)) C.H.draw();
    else typed(x, ...(field === 'dtm' ? dtm(x.p, text) : picked(K.eng(), x.p, text)));
  }
  /** The line under the bed: its rows, spacings and drip lines; a tower's sites; containers. */
  function lieCells(x, y, bed) {
    const R = y.r, live = y !== x, e = K.eng(), p = x.p;
    if (!e.isSoilBed(R.b)) {
      const cells = [R.tw ? K.cell('Sites', num(R.plants), { key: 'count' })
        : K.cell('Containers', num(R.len), { type: { value: R.len, set: v => typedLength(x, v) }, title: `Of ${num(R.cap)}. Press to change`, key: 'count' })];
      if (!R.tw && R.len) cells.push(K.cell('Each holds', num(R.plants / R.len, 1), { off: true }));
      return cells;
    }
    const f = e.footprint(y.p, R), shared = f && f.rows, lines = bed.lines(y), wet = lines && lines.n, was = bed.lines(x);
    const rows = shared ? K.cell('Rows', `${f.rows.count} of ${f.rows.total}`, { press: () => toggle('rows'), key: 'rows' })
      : mark(K.cell('Rows', num(R.rows), { type: { value: R.rows, set: v => typedLie(x, 'rowsPerBed', v, R.rows, 'Change rows') }, key: 'rows' }), live && R.rows !== x.r.rows);
    const most = root.LRFWaterFeed.MOST_LINES, over = wet > most;
    const drip = n => {
      const count = Math.round(+n);
      if (count > most) UI.toast(`${most} drip lines is the most a bed takes.`);
      if (!(count >= 1 && count <= most) || count === wet || !App.setLines(p.id, count)) C.H.draw();
    };
    return [rows,
      mark(K.cell('Between rows', K.inch(R.rowSp), { warn: !bed.fits(), type: { value: R.rowSp, set: v => typedLie(x, 'rowSp', v, R.rowSp, 'Change row spacing') }, key: 'rowSp' }), live && R.rowSp !== x.r.rowSp),
      mark(K.cell('In-row', K.inch(R.inRow), { type: { value: R.inRow, set: v => typedLie(x, 'inRow', v, R.inRow, 'Change spacing in the row') }, key: 'inRow' }), live && R.inRow !== x.r.inRow),
      mark(K.cell('Drip lines', wet || 'Add', { off: !wet, warn: over, type: { value: wet || '', set: drip }, key: 'drip', title: `${dripFrom(x)}${over ? '' : `How many, 1 to ${most}. `}Pull one on the drawing to move it` }), live && was && wet !== was.n)];
  }
  /** Where its count of drip lines comes from, in the side panel's words, on the day the figure is of. */
  function dripFrom(x) {
    const e = K.eng(), W = root.LRFWaterFeed;
    return W ? `${root.LRFPanels.linesFrom(e, x.p, W.linesOf(e, x.p, x.r.first || x.from))} ` : '';
  }
  /** The head row: what it comes to, pressed for every figure and step, and which sowing this is. */
  function worthButton(x, y) {
    const w = K.worth(y.p, y.r), was = K.worth(x.p, x.r), live = y !== x && w && was;
    const figure = mark(h('b', w ? (w.personal ? w.amount : w.money) : 'Nothing to pick'), live && w.money !== was.money);
    const under = w && !w.personal ? mark(h('span', w.amount), live && w.amount !== was.amount) : w ? h('span', 'for the house') : null;
    if (under && w.parts) under.classList.add('gc-many');
    return h('button.gc-worth', { type: 'button', title: 'Every figure and step', 'aria-expanded': String(C.open === 'work'), dataset: { hook: 'gc-worth' }, onclick: () => toggle('work') },
      figure, under, K.art(K.DOWN, '.gc-down' + (C.open === 'work' ? '.up' : '')));
  }

  // ── every figure and step ──
  /** How many it takes, as the engine has it. What the face of the card already says is not said again. */
  function raised(x) {
    const r = x.r, s = r.sowing, group = s && (s.batch || s).trayGroup, off = { off: true };
    const plants = (x.sow || r.c.method === 'TP' || r.bulbs) && /plant/.test(goes(x)) ? null : K.cell('Plants', K.plantsSaid(x.p, r), off);
    if (x.sow && s && !s.error) {
      const what = s.medium === 'pots' ? 'Pots' : s.medium === 'rockwool' ? 'Sheets' : 'Plug trays';
      return [K.cell(what, num(s.medium === 'pots' ? r.cells : Math.max(0.1, r.trays), 1), { ...off, title: group ? 'Its share: the trays are shared with other sowings of the same day' : '' }),
        K.cell('Seeds', num(r.seeds), off), plants];
    }
    if (r.bulbs) return [K.cell(r.c.id === 'potato' ? 'Seed pieces' : 'Bulbs', num(r.bulbs), off)];
    return [plants];
  }
  function sizeCells(x) {
    const r = x.r, e = K.eng(), soil = e.isSoilBed(r.b), shut = K.closed(x.p, r), w = K.worth(x.p, r), none = x.p.hw != null && x.p.hw !== '' && +x.p.hw === 0 && !x.p.harvestEnd, picked = none ? 0 : r.harvestDays, unit = w && w.unit && w.unit !== 'each' ? w.unit : 'piece';
    return [
      soil ? K.cell('Length', `${num(r.physicalLength, 1)} ft`, { type: { value: Math.round(r.physicalLength * 10) / 10, set: v => typedLength(x, v) }, key: 'ft', title: `Of ${num(r.cap, 1)} ft. Press to change` }) : null,
      K.cell('Bed free', x.free ? day(x.free) : 'Stays', { off: true }), ...raised(x),
      K.cell('Days to harvest', num(r.c.dtm), { type: { value: r.c.dtm, set: v => typedDays(x, 'dtm', v) }, why: shut.pick, key: 'dtm', title: 'Press to change. Emptied, it follows its crop' }),
      K.cell('Harvest days', num(picked), { type: { value: picked, set: v => typedDays(x, 'hw', v) }, why: shut.out, key: 'hw', title: 'Press to change. Emptied, it follows its crop' }),
      w && (w.price || w.parts) ? K.cell(w.parts ? 'Sold as' : `Price a ${unit}`, w.parts ? K.plural(w.parts.length, 'thing') : K.cash(w.price), { press: () => C.H.toCropData(x.p, r), title: 'On Crops', key: 'price' }) : null,
      w && w.total > 0 && !w.personal && soil ? K.cell('A bed ft', K.cash(w.total / r.physicalLength), { off: true }) : null];
  }
  /** Each thing it is sold as, with its own amount and price, and its picking days where they are not the planting's own. */
  function soldAs(x) {
    const w = K.worth(x.p, x.r), parts = K.soldParts(x.p, x.r) || [];
    const apart = s => (s.first && (+s.first !== +x.r.first || +s.last !== +x.r.last) ? `, picked ${span(s.first, s.last)}` : '');
    if (!parts.some(s => parts.length > 1 || apart(s))) return null;
    const F = root.LRFForecast, one = s => `${K.shownAmount(F, s.units, s.unit, s.price, w.personal)}${!w.personal && s.price > 0 ? ` at ${K.cash(s.price)} · ${UI.dollars(s.units * s.price)}` : ''}`;
    return h('ul.gc-sold', { dataset: { hook: 'gc-sold' } }, parts.map(s => h('li', h('span', (s.thing ? s.name : x.r.c.name) + apart(s)), h('b', one(s)))));
  }
  /** Where its days and yield come from, and the way back to Crop data's days once it has its own. */
  function daysAndYield(x) {
    const p = x.p, r = x.r, e = K.eng(), P = root.LRFPanels, shut = K.closed(p, r);
    const change = { ...(shut.pick ? {} : P.edit.dtm(p, '')[0]), ...(shut.out ? {} : P.edit.hw('')[0]) }, own = (p.dtm > 0 && !shut.pick) || (((p.hw != null && p.hw !== '') || !!p.harvestEnd) && !shut.out);
    const back = () => {
      if (!held(x, change)) keep(p, change, 'Use the crop’s days');
    };
    return h('div.gc-days',
      h('p.card-note', { dataset: { hook: 'card-days-said' } }, P.daysSaid(e, p, r)),
      own && !K.readOnly() ? h('button.btn.quiet.small', { type: 'button', dataset: { hook: 'gc-own-days' }, onclick: back }, 'Use the crop’s days') : null,
      P.yieldLine(e, p, r), soldAs(x));
  }
  /** The work steps and the sowing with the seed it used, the seed standing on its own step. */
  function stepsPart(x) {
    const body = C.H.workBody(x.p, x.r).filter(Boolean), steps = body.find(n => n.matches('.schedule')), seed = body.find(n => n.matches('.card-sow:not(.card-count)')), count = body.find(n => n.matches('.card-count'));
    const at = job => steps && steps.querySelector(`[data-job="${job}"]`), home = at('sow') || at('field'), up = at('potup');
    if (seed && home) home.append(seed);
    if (count) at('field').append(count);
    if (up) up.querySelector('span').firstChild.after(`, ${num(x.r.c.potSize || 4.5, 2)} in`);
    return body.filter(n => n !== count && (n !== seed || !home));
  }
  /** Its plants, and what goes in to make them: cells, seed, or the seed pieces, cloves and bulbs. */
  function quantities(x) {
    const r = x.r, e = K.eng(), from = r.bulbs ? e.startedFrom(x.p, r.c) : null;
    const made = r.cells ? [r.sowing && r.sowing.medium === 'pots' ? 'Pots to sow' : 'Cells to sow', r.cells]
      : r.seeds ? ['Seeds', r.seeds] : r.bulbs ? [from === 'piece' ? 'Seed pieces' : from === 'clove' ? 'Cloves' : 'Bulbs', r.bulbs] : null;
    const figs = [['Plants', K.plantsSaid(x.p, r)], made && [made[0], num(made[1])]].filter(Boolean);
    return h('p.card-figs', { dataset: { hook: 'card-quantities' } }, figs.map(([k, v]) => h('span', `${k} `, h('b', v))));
  }
  function jobs(x, more = []) {
    if (C.open !== 'work') return null;
    const p = x.p, r = x.r, e = K.eng(), P = root.LRFPanels, warns = e.dateWarnings(p, r);
    const stand = e.isPerennial(r.c) ? h('div.card-box', h('label.card-box', h('span', 'Stand planted in'), P.standBox(e, p, r, { name: 'gc-stand', onFail: C.H.draw })), h('small.card-note', { dataset: { hook: 'stand-said' } }, P.standSays(e, p, r))) : null;
    const panel = h('div.gc-more', { dataset: { hook: 'gc-more' } },
      h('div.gc-five', more, sizeCells(x)),
      warns.length > (C.warned ? 1 : 0) ? P.seasonNotes(e, p, r, 'card-warn') : null,
      h('label.card-box', h('span', 'Growing space'), C.H.spaceSelect(p, r)), e.isSoilBed(r.b) ? P.matesBox(e, p) : null,
      stand, P.givesPart(e, p, r), stepsPart(x), quantities(x), P.sowingNote(r, p), daysAndYield(x));
    if (K.readOnly()) for (const n of panel.querySelectorAll('button, input, select')) n.disabled = true;
    return panel;
  }
  /** A picking recorded from the card, from the first picking until the planting is out; only on a day the window would take (App.pickRefusal). */
  function pickKey(x) {
    const { p, r } = x, today = App.today();
    if (K.readOnly() || !App.harvestProducts(p).length || !(E.d2s(r.first) <= today) || App.pickRefusal(p.id, today) || (K.eng().removalOf(p, r) || {}).actual) return null;
    return h('button.gc-act', { type: 'button', dataset: { hook: 'gc-pick' }, onclick: () => root.LRFHarvestForm.open({ planting: p.id }) }, 'Record harvest');
  }
  /** The rows it takes, or several varieties side by side, opened from a figure or from ⋯. */
  function extra(x) {
    const p = x.p, e = K.eng(), P = root.LRFPanels;
    if (!e.isSoilBed(x.r.b)) return null;
    if (C.open === 'several') return h('div.gc-more', P.severalPart(e, p, x.r, C.H.draw), P.matesBox(e, p));
    if (C.open !== 'rows') return null;
    const f = e.footprint(p, x.r), total = f && f.rows ? f.rows.total : x.r.rows;
    return h('div.gc-more', { dataset: { hook: 'card-rows' } }, P.rowPicker(p, f, total, (change, label) => keep(p, change, label)),
      h('small.card-note', f.rows && f.rows.count < total ? 'The other rows are free for another crop.' : 'Uses every row. Release some to grow another crop alongside.'));
  }

  // ── what moved, moves: the bars, the drip lines and the card's own height go from where they stood to where they stand ──
  const still = () => root.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let pace = null;
  function glide(node, frames) {
    if (!pace) {
      const style = getComputedStyle(document.documentElement);
      pace = { duration: parseFloat(style.getPropertyValue('--speed-move')) || 240, easing: style.getPropertyValue('--ease').trim() || 'ease-out' };
    }
    return node.animate(frames, pace);
  }
  const PARTS = ['.gc-track', '.gc-bar', '.gc-bar i:first-child', '.gc-bar i:nth-child(2)', '.gc-rest', '.gc-tray', '.gc-weeks', '.gc-weeks .own', '.gc-year', '.gc-pin'];
  const EDGES = ['left', 'top', 'width', 'height'];
  function pose(box) {
    const at = {};
    for (const q of PARTS) {
      const n = box.querySelector(q);
      if (!n) continue;
      at[q] = {};
      for (const k of EDGES) if (n.style[k] && n.style[k] !== '0px') at[q][k] = n.style[k];
    }
    return { at, tapes: [...box.querySelectorAll('.tape')].map(n => +n.getAttribute('y1')), plants: (box.querySelector('.gc-plan .crop') || {}).innerHTML || '' };
  }
  function slide(was, now, box) {
    for (const q of PARTS) {
      const a = was.at[q], b = now.at[q], n = box.querySelector(q);
      if (!a || !b) continue;
      const moved = EDGES.filter(k => a[k] && b[k] && a[k] !== b[k]);
      if (moved.length) glide(n, [Object.fromEntries(moved.map(k => [k, a[k]])), Object.fromEntries(moved.map(k => [k, b[k]]))]);
    }
    if (was.tapes.length === now.tapes.length) {
      now.tapes.forEach((y, i) => {
        const by = was.tapes[i] - y;
        if (Math.abs(by) > 0.5) for (const n of box.querySelectorAll(`.gc-plan [data-of="${i}"]`)) glide(n, [{ transform: `translateY(${by}px)` }, { transform: 'none' }]);
      });
    }
    const crop = was.plants !== now.plants && box.querySelector('.gc-plan .crop');
    if (crop) glide(crop, [{ opacity: 0.3 }, { opacity: 1 }]);
  }
  /** Called once the new card stands: from the pose before to this one. Another crop's pictures come up in place. */
  function moved(was, box, key) {
    const now = pose(box);
    C.pose = { ...now, ...key };
    if (!was || still()) return;
    if (was.crop !== key.crop) {
      for (const n of box.querySelectorAll('.gc-plate > *')) glide(n, [{ opacity: 0 }, { opacity: 1 }]);
      return;
    }
    slide(was, now, box);
    if (was.open !== key.open) for (const n of box.querySelectorAll('.gc-step')) glide(n, [{ opacity: 0 }, { opacity: 1 }]);
  }
  /** The card's own height, from what it was to what it is. */
  function sized(box) {
    const card = box.closest('.lrf-card');
    if (!card) return;
    const to = card.offsetHeight, from = C.tall;
    C.tall = to;
    if (from && Math.abs(from - to) > 1 && !still()) glide(card, [{ height: from + 'px' }, { height: to + 'px' }]);
  }
  function shell(kids, crop) {
    const box = h('div.gc', { dataset: { hook: 'gc' } }, kids), was = C.pose;
    C.box = box;
    if (!document.querySelector('.lrf-card:not(.leaving) > .gc')) C.tall = 0;
    const first = !C.tall;
    requestAnimationFrame(() => {
      if (C.box !== box || !box.isConnected) return;
      sized(box);
      moved(first ? null : was, box, { crop, open: C.open });
    });
    return [box];
  }
  const lensLine = bed => (root.LRFMapLens && App.state.view === 'map' ? root.LRFMapLens.bedLine(bed) : null);
  const env = { C, go, toggle, held, keep, keepPlaces, live: () => {} };

  // ── the ⋯ of a planting's card ──
  function menu(x) {
    const p = x.p, bed = x.r.b, e = K.eng(), H = C.H, soil = e.isSoilBed(bed), mine = H.plantingMenu(p), theirs = H.bedMenu(bed);
    const from = (list, act) => list.items.find(i => i && i[0] === act) || null;
    const here = from(theirs, 'succession'), use = root.LRFForecast.useOf(e, p);
    const f = soil && e.footprint(p, x.r), whole = f && (!f.rows || f.rows.count === f.rows.total) && x.r.rows > 1 && x.r.rows <= 12;
    const items = [
      ['work', 'Every figure and step', () => toggle('work')],
      root.LRFMapBed.takes(x.r) && !K.readOnly() ? ['tell', 'Tell Scout what to change', () => C.tell()] : null,
      from(mine, 'succession'), from(mine, 'fail'), from(mine, 'wait'), null,
      H.canAdd(bed) ? ['add', 'Add planting…', () => H.startAdd(bed)] : null,
      here ? ['here', here[1], here[2]] : null,
      ['data', 'Open its crop', () => H.toCropData(p, x.r)],
      whole && !K.readOnly() ? ['share', 'Share its rows…', () => toggle('rows')] : null,
      soil && !K.readOnly() && e.varietiesOf(p.cropId).length > 1 ? ['several', 'Several varieties in this bed…', () => toggle('several')] : null,
      soil ? ['top', `Bed top, ${K.inch(BL.topOf(bed, e))}…`, () => root.LRFMapEdit.open({ bedId: bed.id, returnToBed: true, returnToPlanting: p.id, field: 'leTop' })] : null,
      ['use', use.personal ? 'Count it as sold' : 'For personal use', () => App.setUse('planting', [p.id], use.personal ? 'commercial' : 'personal')],
      use.by === 'planting' ? ['asbed', `As its bed, ${root.LRFForecast.useOfBed(e, bed).personal ? 'for personal use' : 'for sale'}`, () => App.setUse('planting', [p.id], null)] : null, null,
      from(theirs, 'layout'), from(theirs, 'water'),
      App.onMap() ? null : ['map', 'Show on the Map', () => {
        App.setView('map');
        H.openBedFromMap(bed.id, p.id);
      }], null,
      from(mine, 'remove')];
    return { title: mine.title, sub: App.bedLabel(bed), items: items.filter((i, k, all) => i || (k && all[k - 1])) };
  }

  // ── a planting ──
  function failedPart(p) {
    const on = p.failed && p.failed.on;
    if (!on) return null;
    const off = () => {
      const done = App.markFailed(p.id, null);
      if (done) UI.toast(`${App.cropLabel(p)} is no longer marked failed${done.overlaps ? ` · it now overlaps ${done.overlaps === 1 ? 'another planting' : done.overlaps + ' plantings'}: see Loose ends` : ''}`, { label: 'Undo', run: App.undo });
    };
    return h('div.gc-failed', { dataset: { hook: 'card-failed' } }, h('p', h('b', `Failed ${day(E.s2d(on))}`)),
      K.readOnly() ? null : h('button.gc-act', { type: 'button', dataset: { hook: 'card-failed-back' }, onclick: off }, 'Take the mark off'),
      root.LRFPanels.failBuyerRiskNow(p));
  }
  /** The name, its last word holding the arrow. */
  function nameWords(text) {
    const words = String(text).split(' '), last = words.pop();
    return [words.length ? words.join(' ') + ' ' : '', h('span.gc-last', last, K.art(K.DOWN, '.gc-down'))];
  }
  function header(x) {
    const p = x.p, r = x.r, e = K.eng(), bed = r.b, H = C.H;
    const size = e.isSoilBed(bed) && r.physicalLength < r.cap - 0.1 ? `, ${num(r.physicalLength, 1)} of ${num(r.cap, 1)} ft` : '';
    const where = App.bedLabel(bed).replace(/ · /g, '\u00a0· ').replace(/ (\S+)$/, '\u00a0$1');
    const ask = !p.varietyId && e.varietiesOf(p.cropId).length && H.justPlanted(p);
    return h('header.gc-head', root.LRFThumbs.el({ varietyId: p.varietyId, cropId: p.cropId, color: e.cropColor(r.c), label: K.niceName(r), size: 52 }),
      h('div.gc-title', h('button.gc-name' + (ask ? '.ask' : ''), { type: 'button', 'aria-haspopup': 'menu', disabled: K.readOnly(), dataset: { hook: 'gc-name' }, title: 'Change the variety', onclick: ev => varieties(p, ev.currentTarget) }, nameWords(r.c.vname || r.c.name)),
        h('p', { dataset: { hook: 'gc-where' } }, `${r.c.vname ? K.shortName(r.c) + ', ' : ''}${where}${size}`)),
      H.dots(() => menu(x)), H.cross());
  }
  /** While something is pulled or tried: the pictures and the figures show what it would come to, with a word over the hand. */
  function liveOn(x, year, bed, bubble, lines = () => {}) {
    env.live = (y, said, at, places) => {
      if (!y) return;
      const was = C.pose;
      year.paint(y);
      bed.paint(y, places);
      lines(y);
      if (said || C.box.querySelector('.pulling, .line.on')) C.pose = { ...pose(C.box), crop: was && was.crop, open: C.open };
      else moved(was, C.box, { crop: x.p.cropId, open: C.open });
      bubble.hidden = !said;
      bubble.textContent = said || '';
      bubble.classList.toggle('heard', !at || !at.on);
      if (!said || !at || !at.on) return;
      const card = C.box.getBoundingClientRect(), on = at.on.getBoundingClientRect(), half = bubble.offsetWidth / 2 + 8;
      bubble.style.left = K.clamp(at.x - card.left, half, card.width - half) + 'px';
      bubble.style.top = on.top - card.top + (at.up || 0) + 'px';
    };
    return (y, places) => env.live(y, '', null, places);
  }
  function crop(p) {
    const x = K.read(p), H = C.H, own = root.LRFMapBed.takes(x.r);
    if (C.key !== p.id) {
      C.key = p.id;
      C.ask = false;
      if (!(C.open === 'steps' && C.stay === p.id)) C.open = '';
    }
    if (own) {
      const box = shell(root.LRFMapBed.face(x, C, kit), p.cropId);
      box[0].classList.add('np-bed-card');
      C.over = null;
      return box;
    }
    const year = root.LRFCardYear.make(env, x.r.b, x), bed = root.LRFCardBed.make(env, x.r.b, x);
    const bubble = h('span.gc-bubble', { hidden: true, role: 'status' }), lead = h('div.gc-lead'), when = h('div.gc-five'), lie = h('div.gc-five');
    const lines = y => {
      for (const [box, kids] of [[lead, [worthButton(x, y), year.head]], [when, whenCells(x, y)], [lie, lieCells(x, y, bed)]]) {
        clear(box);
        UI.add(box, kids);
      }
    };
    liveOn(x, year, bed, bubble, lines);
    lines(x);
    const foot = root.LRFCardScout.make({ C, H, live: (y, places) => env.live(y, '', null, places), keep, keepPlaces }, x);
    C.over = null;
    return shell([header(x), root.LRFPestSay.onBed(x.r.b), lensLine(x.r.b), failedPart(p), bubble, lead,
      h('div.gc-time', year.box, when), h('div.gc-lie', bed.box, lie), pickKey(x), extra(x), jobs(x), foot], p.cropId);
  }

  const kit = { env, go, toggle, mark, typedLie, whenCells, varieties, nameWords, menu, failedPart, liveOn, extra, jobs, pickKey };

  // ── open ground: the same pictures, and what fits as a table ──
  const bedSize = bed => (K.eng().isSoilBed(bed) ? `${num(bed.w, 1)} × ${num(bed.l, 1)} ft` : `${num(K.eng().capOf(bed))} ${K.eng().capUnit(bed)}`);
  function bareHead(bed, said) {
    const H = C.H;
    return h('header.gc-head.bare', h('div.gc-title', h('h2', { 'data-own': true, dataset: { hook: 'card-title' } }, App.bedLabel(bed)), h('p', `${bedSize(bed)}, ${said}`)),
      H.dots(() => {
        const list = H.bedMenu(bed).items.filter(i => i && i[0] !== 'open');
        return { title: App.bedLabel(bed), sub: '', items: [H.canAdd(bed) ? ['add', 'Add planting…', () => H.startAdd(bed)] : null, ...list].filter(Boolean) };
      }), H.cross());
  }
  /** The crops that fit, each tried: in the order asked for. */
  function fitList(fits) {
    const list = fits.map(t => {
      const x = K.read(t.p), w = x && K.worth(x.p, x.r);
      return { t, x, w, cash: w && !w.personal ? w.total : 0 };
    }).filter(q => q.x);
    if (C.sort === 'cash') list.sort((a, b) => b.cash - a.cash);
    if (C.sort === 'first') list.sort((a, b) => a.x.r.first - b.x.r.first);
    return list;
  }
  function openCells(o, x) {
    if (!x) return [K.cell('Free from', day(o.from)), K.cell('Until', day(o.to)), K.cell('Open', K.plural(o.days, 'day')), K.cell('Length', `${num(o.length, 1)} ft`)];
    const inTray = x.sow || x.r.c.method === 'TP';
    return [x.sow ? K.cell('Sow', day(x.sow), { under: vessel(x) }) : null, K.cell(inTray ? 'Plant' : 'Sow', day(x.from), { under: inTray ? goes(x) : 'direct' }),
      !x.sow && x.r.seeds ? K.cell('Seeds', num(x.r.seeds), { under: rate(x.r) }) : null,
      K.cell('First picking', day(x.r.first), { under: `in ${K.dayDiffWords(x.r.first, x.from)}` }), K.cell('Last picking', day(x.out), { under: `for ${K.plural(x.r.harvestDays, 'day')}` })];
  }
  function fitTable(list, show, press) {
    const by = (key, words, cls) => h('button' + (cls || ''), { type: 'button', 'aria-pressed': String((C.sort || '') === key), title: key ? 'Sort by this' : 'What the plan has least of first',
      onclick: () => {
        C.sort = key;
        C.H.draw();
      } }, words);
    const rows = list.map(q => h('button.gc-tr', { type: 'button', 'aria-pressed': 'false', title: root.LRFAhead.fitSaid(q.t), dataset: { hook: 'gc-fit', crop: q.t.crop.id },
      onpointerenter: ev => {
        if (ev.pointerType === 'mouse') show(q, true);
      },
      onpointerleave: () => show(null, false), onclick: () => press(q) },
      root.LRFThumbs.el({ cropId: q.t.crop.id, color: K.eng().cropColor(q.t.crop), label: q.t.crop.name, size: 28 }), h('span', K.shortName(q.t.crop)), h('span', day(q.x.r.first)),
      h('span' + (q.w && q.w.parts ? '.gc-many' : ''), q.w ? q.w.amount : ''), h('b', q.w && !q.w.personal ? q.w.money : '')));
    const body = h('div.gc-table', rows);
    return { body, box: h('div', h('div.gc-tr.th', by('', 'What fits', '.wide'), by('first', 'First picking'), h('span', 'Harvest'), by('cash', 'Revenue')), body) };
  }
  /** Scout's word on open ground: what the plan has least of then. */
  function suggestion(list, show, press) {
    const best = list.find(q => !q.t.frost && !q.t.rotation && (q.t.covered == null || q.t.covered < 0.25));
    if (!best) return null;
    const face = h('span.gc-crest');
    face.innerHTML = K.CREST;
    return h('div.gc-scout', { dataset: { hook: 'gc-scout', state: 'has' } }, face,
      h('p', h('b', K.shortName(best.t.crop)), h('small', best.t.covered == null || best.t.covered < 0.05 ? 'None in the plan then' : 'Little of it in the plan then')),
      h('button.gc-act', { type: 'button', dataset: { hook: 'gc-act' }, onpointerenter: () => show(best, true), onpointerleave: () => show(null, false), onclick: () => press(best) }, 'Try it'));
  }
  /** The crop picked in an opening, tried there with the variety, the day and the length asked for (LRFAhead.state.O.pick); null for none. */
  function triedIn(o, fits) {
    const { O } = root.LRFAhead.state, e = K.eng(), crop = O.key === o.id && O.pick && e.crop(O.pick.cropId);
    if (!crop) return null;
    const fit = fits.find(t => t.crop.id === crop.id);
    return { covered: fit ? fit.covered : null, ...root.LRFAhead.tryPick(e, o, crop), crop };
  }
  /** Under the crop picked: its variety, day and length, or a weekly target to size it to, in the form the side panel has. */
  function fitForm(o) {
    if (K.readOnly()) return null;
    const open = C.open === 'form';
    return h('div.gc-form', h('button.btn.quiet.small', { type: 'button', 'aria-expanded': String(open), dataset: { hook: 'gc-form' }, onclick: () => {
      C.open = open ? '' : 'form';
      C.H.draw();
    } }, open ? 'Hide these' : 'Variety, day, length or a weekly target…'), open ? root.LRFAhead.review(o, C.H.draw, { hosted: true }) : null);
  }
  /** Nothing to offer: because nothing fits, or because the grower has no crop on the list yet, who is then led to one. */
  function noneFit(bed) {
    if (root.LRFAhead.hasCrops(K.eng())) return h('p.gc-none-fit', 'Nothing on your crop list fits here.');
    return h('div.gc-none-fit', h('p', 'No crop on your list yet.'), K.readOnly() ? null : h('button.btn.primary', { type: 'button', dataset: { hook: 'gc-choose' }, onclick: () => root.LRFAhead.chooseCrop(bed) }, 'Choose a crop'));
  }
  function openGround(bed, o, fits) {
    const key = 'open ' + o.id;
    if (C.key !== key) {
      C.key = key;
      C.sort = '';
      C.open = '';
    }
    const A = root.LRFAhead, tried = triedIn(o, fits), list = fitList(fits.map(t => (tried && tried.ok && t.crop.id === tried.crop.id ? tried : t)));
    const year = root.LRFCardYear.make(env, bed, null, o), ground = root.LRFCardBed.make(env, bed, null);
    const chosen = tried && (list.find(q => q.t === tried) || fitList([tried])[0]) || null;
    let table = null, foot = null;
    const when = h('div.gc-five'), lie = h('div.gc-five'), lieBox = h('div.gc-lie', ground.box, lie);
    const plant = () => {
      const q = chosen && tried.ok && A.plant(o, tried, tried.crop, { page: true });
      if (!q) return;
      A.pickIn(o.id, null);
      App.select({ type: 'planting', id: q.id });
      UI.toast(`${App.cropLabel(q)} added · ${day(chosen.x.from)}`, { label: 'Undo', run: App.undo });
    };
    const add = h('button.gc-add', { type: 'button', dataset: { hook: 'gc-add' }, onclick: plant }), addRow = h('div.gc-scout', add);
    const warns = h('div.gc-warns');
    /** The pictures with one of the fits on them: pointed at (`peek`), or the one pressed. */
    const show = (pointed, peek) => {
      const q = pointed || chosen, x = q && q.x;
      year.paint(x);
      ground.paint(x);
      clear(when);
      clear(lie);
      UI.add(when, openCells(o, x));
      if (!peek) lieBox.hidden = !q;
      if (x) UI.add(lie, [K.cell('Rows', num(x.r.rows)), K.cell('Between rows', K.inch(x.r.rowSp)), K.cell('In-row', K.inch(x.r.inRow)), K.cell('Plants', num(x.r.plants))]);
      clear(warns);
      const no = q === chosen && tried && !tried.ok && C.open !== 'form' ? tried.why : '';   // the open form says it itself
      for (const [hook, text] of [['opening-why', no], ['opening-gone', q && root.LRFAhead.seedGone(q.t)], ['opening-frost', q && q.t.frost], ['opening-summer', q && q.t.summer]]) if (text) warns.append(h('p', { dataset: { hook } }, UI.plainDays(text)));
      addRow.hidden = !chosen || K.readOnly();
      if (foot) foot.hidden = !!chosen;
      if (chosen) {
        add.textContent = `Plant ${K.shortName(chosen.t.crop).toLowerCase()}`;
        add.dataset.date = chosen.x.p.date;
        add.disabled = !tried.ok;
      }
    };
    const press = q => {
      const again = !!chosen && chosen.t.crop.id === q.t.crop.id;
      if (again) C.open = '';
      A.pickIn(o.id, again ? null : { cropId: q.t.crop.id });
      C.H.draw();
    };
    env.live = () => {};
    table = fitTable(list, show, press);
    const row = chosen && [...table.body.children].find(b => b.dataset.crop === chosen.t.crop.id), form = chosen && fitForm(o);
    if (row) {
      row.setAttribute('aria-pressed', 'true');
      if (form) row.after(form);
    }
    const waiting = root.LRFCardScout.settle(C.H, bed);
    foot = waiting ? h('div.gc-scout', { dataset: { hook: 'gc-scout', state: waiting.classList.contains('shut') ? 'waiting' : 'settle' } }, waiting) : suggestion(list, show, press);
    const back = App.state.sel && App.state.sel.fromOpenings ? h('button.link.insp-back', { type: 'button', title: 'Back to the list of openings, where it was left', dataset: { hook: 'opening-back' },
      onclick: () => root.LRFOpenings.open() }, h('span', { 'aria-hidden': 'true' }, '‹'), 'Openings') : null;
    const card = shell([back, bareHead(bed, 'open'), lensLine(bed), h('div.gc-time', year.box, when), lieBox, warns,
      list.length ? table.box : noneFit(bed), row ? null : form, foot, addRow], '');
    show(null, false);
    return card;
  }
  /** A tower or containers with nothing on them. */
  function emptySpace(bed) {
    C.key = 'bed ' + bed.id;
    const ground = root.LRFCardBed.make(env, bed, null), waiting = root.LRFCardScout.settle(C.H, bed);
    return shell([bareHead(bed, 'empty'), lensLine(bed), h('div.gc-lie', ground.box),
      h('p.gc-none-fit', 'Nothing planted here yet. Drag a crop onto it.'),
      waiting ? h('div.gc-scout', { dataset: { hook: 'gc-scout', state: waiting.classList.contains('shut') ? 'waiting' : 'settle' } }, waiting) : null], '');
  }

  /**
   * What a pick opens: the planting itself; for a bed, what stands in it on the map's day (the one that went in first), else its
   * open ground then, else what comes next. Null for a bench or a live tray batch, which keep the card they have.
   */
  function parts(what, H) {
    C.H = H;
    const e = K.eng();
    if (what.kind === 'planting') return e.isRack(what.r.b) ? null : crop(what.p);
    const bed = what.bed, shown = bed && root.LRFMapPage.showing() && what.kind === 'bed' ? e.planting((root.LRFMapPage.acts().card() || {}).planting) : null;
    if (shown && shown.bedId === bed.id && !e.isRack(bed) && !e.isPool(bed)) return crop(shown);
    if (!bed || e.isRack(bed) || e.isPool(bed)) return null;
    const list = e.isSoilBed(bed) ? H.openings(bed) : [];
    if (what.kind === 'opening') {
      const o = list.find(q => q.opening.id === App.state.sel.id);
      if (o) return openGround(bed, o.opening, o.fits);
    }
    const d = +App.state.date, all = e.plantingsIn(bed.id).map(K.read).filter(Boolean).sort((a, b) => a.from - b.from);
    const inIt = all.find(q => +q.from <= d && d < +(q.free || 1e15));
    if (inIt) return crop(inIt.p);
    const next = all.find(q => +q.from > d), o = openOn(list, d, next);
    if (o) return openGround(bed, o.opening, o.fits);
    const then = next || all[all.length - 1];
    return then ? crop(then.p) : emptySpace(bed);
  }
  /** The open ground for a day: the stretch holding it, else one that starts before anything else goes in. */
  function openOn(list, d, next) {
    const holding = list.find(q => +q.opening.from <= d && d <= +q.opening.to);
    const before = list.find(q => +q.opening.from > d && (!next || +q.opening.from < +next.from));
    return holding || before || (next ? null : list[list.length - 1]);
  }
  /** Open a part of the card from outside it (a menu of the map or the Timeline). */
  function show(name) {
    C.open = name;
    C.stay = null;
  }

  root.LRFCropCard = { parts, show };
})(window);

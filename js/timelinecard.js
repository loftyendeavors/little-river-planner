/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — the card beside the Timeline.
 *
 * A planting pressed: when it is picked, when it is sown and goes in, what it gives, and that crop week by week around its own weeks, so
 * a week with none is seen beside the planting that could fill it. Open ground pressed: what fits it, best first (LRFSuccession.fillGaps:
 * what fills weeks the crop has none, then what earns most), the first of them drawn in the bed at once.
 *
 * "Plan …" plants the chosen crop as it is drawn. Where another day in its bed would end a gap of the crop's, a key moves the planting there;
 * where a crop comes too much at once, "See how" shows up to three sowings a week or two from where they stand, old place and new,
 * and moves them or leaves them (LRFSuccession.betterDays). Each is one step with one Undo. "Other day" is the calendar every page uses;
 * "Everything about it" and "Change it first" open the full card (js/card.js), where everything else is changed. Any other pick (a bed, a tray batch, a planting with no bed)
 * has the full card from the start. js/card.js asks `holds` whether this one stands in its place.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, S = root.LRFSuccession, F = root.LRFForecast, P = root.LRFParts, K = root.LRFCardKit;
  const { h, day, num } = UI;
  const WIDE = root.matchMedia('(min-width: 1200px)');   // from here the card has a place of its own beside the chart; below it lies over the chart's right side
  const plural = (n, one, many) => `${num(n)} ${n === 1 ? one : many || one + 's'}`;
  const listName = c => UI.cropName(c.name || 'Crop'), low = c => listName(c).toLowerCase();
  /** "Sep 13 to Oct 3", "Sep 6 to 12". */
  const days = (a, b) => +a === +b ? day(a) : `${day(a)} to ${a.getMonth() === b.getMonth() ? b.getDate() : day(b)}`;
  const keyOf = sel => sel ? `${sel.type}:${sel.id}` : '';
  let full = '';   // the pick whose full card was asked for
  let fits = null;   // what fits the opening picked: { eng, id, list, done, chosen, all }
  let better = null; // what another day would give the crop of the planting picked: { eng, id, fill, spread }
  let moving = '';   // the planting whose crop's moves are shown, not yet made

  /** What the card is for, or null where the full card stands, or nothing is picked. */
  function what() {
    const sel = App.state.sel, C = root.LRFCard;
    if (!sel || App.state.view !== 'timeline' || !App.state.ready || !C || !C.on() || C.walking() || full === keyOf(sel) || (root.LRFMapEdit && root.LRFMapEdit.on())) return null;
    const eng = App.state.engine, shows = App.shows(eng), seen = bed => bed && shows.bed(bed) && shows.garden(eng.gardenOf(bed));
    if (sel.type === 'planting') {
      const p = eng.planting(sel.id), r = p && eng.calc(p);
      return r && !r.failed && seen(r.b) && !eng.isPool(r.b) && !eng.isRack(r.b) ? { kind: 'planting', p, r } : null;
    }
    if (sel.type !== 'opening' || sel.fromOpenings) return null;   // from the list of open ground: its card has the way back
    const bed = eng.bedOf(sel.bedId), o = seen(bed) && S.openings(eng, { bedId: bed.id, empty: true }).find(x => x.id === sel.id);
    return o && o.whole ? { kind: 'opening', bed, o } : null;
  }
  function holds() {
    if (full && full !== keyOf(App.state.sel)) full = '';
    return !!what();
  }
  function more() {
    if (root.document.body.classList.contains('phone')) root.LRFSowView.leavePhone();   // the full card is a part of the full planner
    full = keyOf(App.state.sel);
    root.LRFCard.redraw();
    draw();
  }

  const head = (pic, title, note) => h('header', pic || null, h('p', h('b', { dataset: { hook: 'tl-card-name' } }, title), h('small', note)), P.key('', () => App.select(null), { icon: 'close', label: 'Close' }));
  /** A key's hook for the checks, and the name it is found again by when the card is drawn anew. */
  function mark(el, data) {
    Object.assign(el.dataset, data, { key: data.hook });
    return el;
  }

  /** Work that yields between its steps, done between frames for as long as it is still wanted. */
  function slowly(steps, wanted, done) {
    const step = () => {
      if (!wanted()) return;
      const until = performance.now() + 8;
      for (;;) {
        const x = steps.next();
        if (x.done) {
          done(x.value);
          return;
        }
        if (performance.now() >= until) break;
      }
      setTimeout(step, 0);
    };
    setTimeout(step, 0);
  }

  // ── a planting ──
  function vessel(r) {
    const s = r.sowing;
    if (!s || s.error) return '';
    if (s.medium === 'pots') return `${num(r.c.potSize || 4.5, 2)} in pots`;
    return s.medium === 'rockwool' ? 'rockwool' : `${num((s.tray || {}).cells || r.c.tray)}-cell trays`;
  }
  /** The Forecast's line for a planting's crop: the crop itself, or the first of what it is sold as. */
  function rowOf(model, r) {
    const rows = model.rows.filter(x => x.cropId === r.c.id && x.total > 1e-6);
    return rows.find(x => !x.thing) || rows[0];
  }
  /** What another day would give this crop, worked out between frames and kept while the plan stands: { fill, spread }, null until found. */
  function betterFor(p, r) {
    const eng = App.state.engine;
    if (better && better.eng === eng && better.id === p.id) return better;
    const mine = better = { eng, id: p.id, fill: null, spread: null }, model = root.LRFHarvestView.model(), row = rowOf(model, r);
    if (row && !K.readOnly()) slowly(S.betterDays(eng, row, { plantingId: p.id, today: App.today(), model, free: q => !K.closed(q, eng.calc(q)).plant && !K.closed(q, eng.calc(q)).sow }), () => better === mine, found => {
      Object.assign(mine, found);
      if (mine.fill || mine.spread) draw();
    });
    return mine;
  }
  /**
   * The crop a week, round this planting's own weeks: this one's part in its color, the other beds' gray, and the weeks of a gap (three or
   * more with none, S.emptyWeeks, as Forecast counts them) orange. Null for a crop the Forecast has no line for.
   */
  function weeksOf(p, r, closes) {
    const eng = App.state.engine, model = root.LRFHarvestView.model(), row = rowOf(model, r);
    if (!row || !(r.harvestDays > 0)) return null;
    const alone = { ...eng, plan: { ...eng.plan, plantings: [p] }, calc: q => (q === p ? r : eng.calc(q)) };
    const mine = F.build(alone, { year: App.planYear() }).rows.find(x => x.key === row.key), weeks = F.periods(model, 'week'), at = i => weeks.findIndex(w => w.i0 <= i && w.i1 >= i);
    const from = at(Math.max(0, model.index(r.first))), to = at(Math.min(model.days - 1, model.index(r.last)));
    if (from < 0 || to < 0) return null;
    // the gap another day would end, where there is one; else the gap nearest its picking, if one is within four weeks of it
    const gap = S.emptyWeeks(eng, model, row).map(g => ({ ...g, a: at(model.index(g.from)), z: at(model.index(g.to)) })).map(g => ({ ...g, off: g.z < from ? from - g.z : g.a > to ? g.a - to : 0 })).filter(g => (closes ? g.from <= closes.to && g.to >= closes.from : g.off <= 4)).sort((a, b) => a.off - b.off)[0] || null;
    const n = Math.min(16, Math.max(11, to - from + 6)), start = Math.max(0, Math.min(weeks.length - n, gap && gap.a < from ? Math.max(from - n + 2, Math.min(gap.a - 2, from - 3)) : from - 3));
    const list = weeks.slice(start, start + n).map((w, i) => ({ from: w.start, all: F.sum(row.days, w.i0, w.i1), own: mine ? F.sum(mine.days, w.i0, w.i1) : 0, none: !!gap && start + i >= gap.a && start + i <= gap.z }));
    return { list, gap, unit: row.unit, group: F.groupOf(r.c, row.unit, (eng.plan.lrfNext || {}).groups) };
  }
  function chart(x, color) {
    const top = Math.max(...x.list.map(w => w.all), 1e-6), figure = n => num(n, n < 10 ? 1 : 0);
    let last = '', dated = -9;
    const cols = x.list.map((w, i) => {
      const said = w.none ? '0' : w.all > 1e-6 ? figure(F.sendShown(w.all, x.unit)) : '', firstNone = w.none && !(x.list[i - 1] || {}).none, date = firstNone || (i - dated >= 3 && !(x.list.slice(i + 1, i + 3).some((v, k) => v.none && !(x.list[i + k] || {}).none)));
      if (date) dated = i;
      const show = said && (said !== last || w.none) && (!w.none || firstNone);
      last = said;
      return h('div', { style: { '--high': (w.all / top).toFixed(3), '--part': w.all > 1e-6 ? Math.min(1, w.own / w.all).toFixed(3) : 0 }, dataset: { none: w.none ? '' : 'no', own: w.own > 1e-6 ? '' : 'no' }, title: `Week of ${day(w.from)}: ${w.all > 1e-6 ? F.amount(w.all, x.unit, x.group) : 'none'}${w.own > 1e-6 && w.own < w.all - 1e-6 ? `, ${F.amount(w.own, x.unit, x.group)} of it here` : ''}` },
        h('b', show ? said : ''), h('i'), h('small', date ? day(w.from) : ''));
    });
    return h('div.np-tl-weeks', { dataset: { hook: 'tl-card-weeks', ...(figure(top).length > 2 ? { long: '' } : {}) }, style: color }, cols);
  }
  function plantingCard({ p, r }) {
    const eng = App.state.engine, w = K.worth(p, r), picked = r.harvestDays > 0, sown = r.sow && r.sow < r.field, direct = !sown && r.seeds > 0, where = root.LRFTimeline.aloneNow() && eng.isSoilBed(r.b) ? `bed ${r.b.bed}` : App.bedLabel(r.b);
    const went = eng.setOut(p), plants = went != null ? `${K.plantsSaid(p, r)} plants` : r.plants ? plural(Math.round(r.plants), eng.isTower(r.b) ? 'site' : 'plant') : '';
    const rows = [sown ? ['Sow', day(r.sow), vessel(r)] : null, [direct ? 'Sow' : 'In the bed', day(r.field), plants], w ? ['Yield', w.amount, w.money] : null].filter(Boolean);
    const { fill, spread } = betterFor(p, r), x = weeksOf(p, r, fill && fill.gap), warns = eng.dateWarnings(p, r), other = mark(P.key('Other day', () => root.LRFCard.openCalendar(p, other)), { hook: 'tl-card-day' });
    return [head(P.tile({ varietyId: p.varietyId, cropId: p.cropId, color: eng.cropColor(r.c), label: r.c.vname || r.c.name }, true), r.c.vname || listName(r.c), `${r.c.vname ? listName(r.c) + ', ' : ''}${where}`),
      h('h2', { dataset: { hook: 'tl-card-pick' } }, picked ? `Pick ${days(r.first, r.last)}` : `Grows to ${day(r.last < r.field ? r.field : r.last)}`),
      h('dl', rows.map(([k, v, note]) => [h('dt', k), h('dd', h('b', v)), h('dd', note)])),
      ...warns.map(q => h('p.np-tl-watch', { dataset: { hook: 'tl-card-watch' } }, UI.plainDays(q.t))),
      x ? h('section', h('header', h('h3', { dataset: { none: x.gap ? '' : 'no' } }, x.gap ? `No ${low(r.c)} ${days(x.gap.from, x.gap.to)}` : `${listName(r.c)}, all beds`), h('span', `${F.unitWord ? F.unitWord(2, x.unit, x.group) || 'each' : x.unit} a week`)), fill ? h('p.np-mut', { dataset: { hook: 'tl-card-fill' } }, `${sooner(fill.days)} ${fill.left ? `leaves ${plural(fill.left, 'week')} with none` : 'fills it'}, pick ${days(fill.r.first, fill.r.last)}`) : null, chart(x, root.LRFTimeline.hueOf(eng.cropColor(r.c))), h('p.np-tl-cardkey', { style: root.LRFTimeline.hueOf(eng.cropColor(r.c)) }, h('span', h('i'), 'This planting'), h('span', h('i', { 'data-rest': true }), 'Other beds'))) : null,
      spread ? h('div.np-tl-rest', h('span', `${shown(spread.fullest.was, p, r)} in the fullest week around it, could be ${shown(spread.fullest.now, p, r)}`), mark(h('button', { type: 'button', title: 'The same crop, picked more evenly: what would move, before anything does', onclick: () => showMoves(p.id) }, 'See how'), { hook: 'tl-card-spread' })) : null,
      fill ? h('div.np-tl-rest', h('span'), mark(h('button', { type: 'button', onclick: more }, 'Everything about it'), { hook: 'tl-card-more' })) : null,
      h('footer', K.readOnly() || K.closed(p, r).plant ? null : other, fill ? mark(P.key(fill.r.sow && fill.r.sow < fill.r.field ? `Sow ${day(fill.r.sow)}, plant ${day(fill.r.field)}` : `Sow ${day(fill.r.field)}`, () => moveAll([fill], r), { look: 'go' }), { hook: 'tl-card-fill-go' }) : mark(P.key('Everything about it', more), { hook: 'tl-card-more' }))];
  }

  // ── what would move ──
  const sooner = n => `${Math.abs(n) === 7 ? 'A week' : `${['', '', 'Two', 'Three', 'Four'][Math.abs(n) / 7]} weeks`} ${n < 0 ? 'sooner' : 'later'}`;
  const amountOf = (n, p, r) => {
    const unit = rowOf(root.LRFHarvestView.model(), r).unit;
    return F.amount(F.sendShown(n, unit), unit, F.groupOf(r.c, unit, (App.state.engine.plan.lrfNext || {}).groups));
  };
  const shown = (n, p, r) => num(F.sendShown(n, rowOf(root.LRFHarvestView.model(), r).unit), n < 10 ? 1 : 0);
  function showMoves(id) {
    moving = id;
    draw();
    const side = root.document.getElementById('tlSide'), to = side.querySelector(id ? '[data-key="tl-moves-go"]' : '[data-key="tl-card-spread"]');
    side.scrollTop = 0;
    if (to) to.focus({ preventScroll: true });
  }
  const firstDayOf = r => (r.sow && r.sow < r.field ? r.sow : r.field);
  /** The weeks as planned, pale, and after the moves beside them. */
  function twoWeeks(list, color, say, figure) {
    const top = Math.max(...list.map(w => Math.max(w.was, w.now)), 1e-6), step = Math.ceil(list.length / 4);
    return h('div.np-tl-weeks.np-tl-two', { style: color }, list.map((w, i) => h('div', { style: { '--was': (w.was / top).toFixed(3), '--now': (w.now / top).toFixed(3) }, title: `Week of ${day(w.from)}: ${say(w.now)}, ${say(w.was)} as planned` },
      h('b', w.now > 1e-6 && (!i || figure(w.now) !== figure(list[i - 1].now)) ? figure(w.now) : ''), h('i.was'), h('i'), h('small', i % step ? '' : day(w.from)))));
  }
  function movesCard({ p, r }, { moves, weeks, fullest, picked }) {
    const eng = App.state.engine, alone = root.LRFTimeline.aloneNow(), back = () => showMoves('');
    const line = (m, i) => h('button', { type: 'button', dataset: { hook: 'tl-moves-bed', key: 'move' + i }, onclick: () => root.LRFTimeline.seeMove(i) }, h('i', num(i + 1)),
      P.tile({ varietyId: m.p.varietyId, cropId: m.p.cropId, color: eng.cropColor(m.r.c), label: m.r.c.vname || m.r.c.name }), h('span', h('b', alone && /^\d/.test(String(m.r.b.bed)) ? `Bed ${m.r.b.bed}` : App.bedLabel(m.r.b)), h('small', sooner(m.days))),
      h('span', h('b', `Sow ${day(firstDayOf(m.r))}`), h('small', `was ${day(firstDayOf(m.was))}`)));
    return [head(P.tile({ cropId: p.cropId, color: eng.cropColor(r.c), label: r.c.name }, true), `${listName(r.c)}, spread out`, picked.now === picked.was ? `${plural(picked.now, 'week')} of it, as now` : `${plural(picked.now, 'week')} of it, not ${num(picked.was)}`),
      h('div.np-tl-fullest', h('p', h('b', { dataset: { hook: 'tl-moves-now' } }, amountOf(fullest.now, p, r)), h('small', 'in the fullest week')), h('p', h('b', amountOf(fullest.was, p, r)), h('small', 'as planned'))),
      h('section', twoWeeks(weeks, root.LRFTimeline.hueOf(eng.cropColor(r.c)), n => amountOf(n, p, r), n => shown(n, p, r))),
      h('div.np-tl-fits-list.np-tl-moves', moves.map(line)),
      h('footer', mark(P.key('Keep as it is', back), { hook: 'tl-moves-keep' }), mark(P.key(moves.length === 1 ? 'Move it' : moves.length === 2 ? 'Move both' : `Move all ${num(moves.length)}`, () => moveAll(moves, r), { look: 'go' }), { hook: 'tl-moves-go' }))];
  }
  /** The moves made in one step, with one Undo. What the plan's own rules turn down, they say themselves, and then none is made. */
  function moveAll(moves, r) {
    const one = moves[0], label = moves.length === 1 ? `${App.cropLabel(one.p)}, ${App.bedLabel(one.r.b)}: ${sooner(one.days).toLowerCase()}` : `${num(moves.length)} sowings of ${low(r.c)} moved`;
    moving = '';
    if (!App.commit(label, moves.map(m => ({ before: m.p, after: m.q })), { page: true })) {
      draw();
      return;
    }
    root.requestAnimationFrame(root.LRFTimeline.showPick);   // the chart may have been left on another garden: back to the planting picked, once it is drawn
    UI.toast(moves.length === 1 ? `${listName(r.c)}, ${App.bedLabel(one.r.b)}: ${firstDayOf(one.r) < one.r.field ? `sow ${day(one.r.sow)}, plant ${day(one.r.field)}` : `sow ${day(one.r.field)}`}` : label, { label: 'Undo', run: App.undo });
  }

  // ── open ground ──
  /** Where nothing that fits has a price and a yield of the grower's own, what fits is still said, with no figure to go by: none is guessed. */
  const bare = (eng, o) => root.LRFAhead.fitsIn(eng, o).filter(t => t.ok !== false && !t.frost && t.r.harvestDays > 0).map(t => ({ kind: 'bare', crop: t.crop, varietyId: t.p.varietyId || '', p: t.p, r: t.r, ft: t.r.physicalLength, sow: t.r.sow || t.r.field, plant: t.r.field, nursery: !!t.r.sow, firstPick: t.r.first, lastPick: t.r.last, summer: t.summer })).filter(q => q.sow >= E.s2d(App.today()));
  /** What fits an opening, gaps first, then what earns most, worked out between frames: done(list). wanted: false once nobody waits for it. */
  function fitsOf(eng, o, wanted, done) {
    slowly(S.fillGaps(eng, { bedId: o.bed.id, today: App.today(), openings: [o], model: root.LRFHarvestView.model('commercial') }), wanted, found => {
      const list = found.list.filter(q => !q.frost && q.worth > 0 && q.sow >= E.s2d(App.today()));
      done(list.length ? list : bare(eng, o));
    });
  }
  const groupName = (eng, bed) => ({ gap: 'Fills weeks you run short', earns: 'Earns most, if it sells', bare: F.useOfBed(eng, bed).personal ? 'Fits, for your own use' : 'Fits, with no yield of your own to go by yet' });
  /** The press is answered at once, and what fits is kept while the plan stands. */
  function findFits(o) {
    const eng = App.state.engine;
    if (fits && fits.eng === eng && fits.id === o.id) return;
    const mine = fits = { eng, id: o.id, list: [], done: false, chosen: 0, all: false };
    fitsOf(eng, o, () => fits === mine, list => {
      Object.assign(mine, { list, done: true });
      draw();
    });
  }
  function redrawn(change) {
    Object.assign(fits, change);
    draw();
  }
  /** A crop that needs only part of the bed to give its usual week says how much of it: "33 of 100 ft", or null for the whole bed. */
  const partOf = (o, q) => (q.ft && q.ft < o.length - 0.01 ? `${num(q.ft, 1)} of ${num(o.length, 1)} ft` : null);
  function openCard({ bed, o }) {
    findFits(o);
    const eng = App.state.engine, frost = eng.frostDates(App.planYear()).first, today = E.s2d(App.today()), from = o.from < today ? today : o.from, cold = o.garden.type === 'field' && E.validDate(frost) && o.to >= frost && from < frost;
    const weeks = Math.floor(E.dayDiff(cold ? frost : E.addDays(o.to, 1), from) / 7), alone = root.LRFTimeline.aloneNow();
    const when = o.after && o.from > today ? `open from ${day(o.from)}` : o.before && !cold ? `open to ${day(o.to)}` : 'open all season';
    const note = [alone ? '' : o.garden.name, cold ? `${plural(weeks, 'week')} to first frost` : plural(weeks, 'week'), o.after ? `after ${low(o.after.r.c)}` : o.before ? `before ${low(o.before.r.c)}` : ''].filter(Boolean).join(', ');
    const list = fits.list, chosen = list[fits.chosen] || null, shown = fits.all ? list : list.slice(0, 7);
    root.LRFTimeline.tryIn(o.id, chosen);
    const row = (q, i) => h('button', { type: 'button', 'aria-pressed': String(i === fits.chosen), dataset: { hook: 'tl-fit', key: 'fit', crop: q.crop.id }, onclick: () => redrawn({ chosen: i }) },
      P.tile({ varietyId: q.varietyId, cropId: q.crop.id, color: eng.cropColor(q.crop), label: q.crop.name }), h('span', h('b', listName(q.crop)), h('small', q.gap ? h('em', `none ${days(q.gap.from, q.gap.to)}`) : `Pick ${days(q.firstPick, q.lastPick)}`)),
      q.kind === 'bare' ? null : h('span', h('b', UI.dollars(q.worth)), h('small', F.amount(q.units, q.unit, F.groupOf(q.crop, q.unit, (eng.plan.lrfNext || {}).groups)))));
    const parts = [];
    shown.forEach((q, i) => {
      if (list[0].kind !== 'earns' && (!i || shown[i - 1].kind !== q.kind)) parts.push(h('h3', groupName(eng, bed)[q.kind]));
      parts.push(row(q, i));
    });
    return [head(null, `${/^\d/.test(String(bed.bed)) ? 'Bed ' : ''}${bed.bed}, ${when}`, note),
      list.length ? h('div.np-tl-fits-list', parts) : h('p.np-mut', { dataset: { hook: 'tl-fit-none' } }, fits.done ? root.LRFAhead.hasCrops(eng) ? 'Nothing on your crop list fits here before the season ends.' : 'No crop on your list yet.' : 'Working out what fits…'),
      chosen && chosen.summer ? h('p.np-tl-watch', { dataset: { hook: 'tl-fit-watch' } }, UI.plainDays(chosen.summer)) : null,
      chosen ? h('div.np-tl-rest', list.length > shown.length ? h('button', { type: 'button', dataset: { hook: 'tl-fit-all' }, onclick: () => redrawn({ all: true }) }, `Show ${num(list.length - shown.length)} more`) : h('span'),
        K.readOnly() ? null : h('button', { type: 'button', dataset: { hook: 'tl-fit-change' }, title: 'Its variety, day and length', onclick: () => change(o, chosen) }, 'Change it first')) : null,
      h('footer', chosen ? h('p', h('b', chosen.nursery ? `Sow ${day(chosen.sow)}` : `Sow ${day(chosen.plant)}`), h('small', [partOf(o, chosen), chosen.nursery ? `in the bed ${day(chosen.plant)}` : 'straight in the bed'].filter(Boolean).join(', '))) : h('p'),
        chosen ? K.readOnly() ? null : mark(P.key(`Plan ${low(chosen.crop)}`, () => plan(o, chosen), { look: 'go' }), { hook: 'tl-fit-plan' }) : fits.done && !root.LRFAhead.hasCrops(eng) && !K.readOnly() ? mark(P.key('Choose a crop', () => root.LRFAhead.chooseCrop(bed), { look: 'go' }), { hook: 'tl-choose' }) : fits.done ? mark(P.key('Everything about it', more), { hook: 'tl-card-more' }) : null)];
  }
  /** The crop as it stands in the bed on the chart, planted as it is: one step, and one Undo. What the plan's own rules turn down, they say themselves. */
  function plan(o, q) {
    const p = root.LRFAhead.plant(o, q, q.crop, { noPast: true });
    if (!p) return;
    UI.toast(`${listName(q.crop)} planned in ${App.bedLabel(o.bed)}, ${partOf(o, q) ? partOf(o, q) + ', ' : ''}${q.nursery ? `sow ${day(q.sow)}, plant ${day(q.plant)}` : `sow ${day(q.plant)}`}`, { label: 'Undo', run: App.undo });
    App.select({ type: 'planting', id: p.id });
  }
  /** The opening's full card with this crop picked on its day: there its variety, day and length are changed, and one press plants it. */
  function change(o, q) {
    root.LRFAhead.pickIn(o.id, { cropId: q.crop.id, varietyId: q.varietyId || '', date: E.d2s(q.plant), ft: partOf(o, q) ? q.ft : '' });
    more();
  }

  function draw() {
    const side = root.document.getElementById('tlSide'), T = root.LRFTimeline;
    if (!side || App.state.view !== 'timeline' || !App.state.ready) return;
    const x = what(), key = keyOf(App.state.sel);
    if (!x || x.kind !== 'opening') T.tryIn('', null);
    if (!x || x.kind !== 'planting' || moving !== x.p.id) moving = '';
    const moves = moving && betterFor(x.p, x.r).spread;
    if (!x) {
      side.hidden = true;
      side.replaceChildren();
      delete side.dataset.key;
    } else {
      const had = side.contains(root.document.activeElement) ? root.document.activeElement.dataset.key : '', top = side.dataset.key === key ? side.scrollTop : 0;
      side.hidden = false;
      side.dataset.key = key;
      side.dataset.kind = x.kind;
      UI.add(UI.clear(side), moves ? movesCard(x, moves) : x.kind === 'planting' ? plantingCard(x) : openCard(x));
      side.scrollTop = top;
      const again = had && (side.querySelector(`[data-key="${had}"][aria-pressed="true"]`) || side.querySelector(`[data-key="${had}"]`));
      if (again) again.focus({ preventScroll: true });
    }
    T.beside(!WIDE.matches ? '' : x ? 'short' : root.LRFCard.docked() ? 'full' : '');
    T.showMoves(moves ? moves.moves : []);
    if (x && !moves && !WIDE.matches) T.showPick();   // on a phone the card takes its height from the chart: the row it is about stays in sight
  }
  function init() {
    for (const kind of ['sel', 'view', 'photos']) App.on(kind, draw);
    WIDE.addEventListener('change', draw);
  }
  root.LRFTimelineCard = { init, draw, holds, more, slowly, fitsOf, groupName };   // Successions on the Map asks the same of an open bed (js/mapsuccession.js)
})(window);

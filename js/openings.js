/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — Openings: where on the farm there is room, when, and what fits there, in one list.
 *
 * Every opening the beds' own panels show (LRFSuccession.openings, beds with nothing planned all year among them), a row each, and by
 * default only those where something on the farm's crop list fits (the rest one press away, at the foot of the list):
 * the bed and its garden, the days it stands open and its feet, where it lies in the season, and the first three crops that fit
 * it in the order its panel offers them (LRFAhead.fitsIn), each with what it would give, its revenue and its days to spare.
 * Filtered by the Timeline's own kinds of ground, by the least days, and by a crop ("only where this fits"); longest first or
 * soonest first. A press on a row shows the opening on the Timeline with its panel, whose way back returns here. "Plant" puts a
 * crop in through the step the panel's "Add planting" takes, answered on the row, with Undo.
 *
 * Reached from a short week on the Forecast, the list keeps the openings whose suggestion supplies that week, most first, each saying
 * how much; "Show all dates" gives the list on the crop again.
 *
 * Nothing here is stored in the plan: the choice of order and filters is this browser's (localStorage). The openings, and whether
 * anything fits each (stopping at the first crop that does), are worked out once per plan (per engine); what fits a row, best first,
 * is worked out when the row comes into view, and kept.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, S = root.LRFSuccession, F = root.LRFForecast;
  const { h, clear, num, day, span } = UI;
  const $ = UI.$;
  const A = () => root.LRFAhead;
  const PREF_KEY = 'lrf-next:openings';
  const KINDS = [['all', 'All'], ['field', 'Field'], ['cover', 'Greenhouses and tunnels']];
  const KIND_WORD = { all: 'on the farm', field: 'in the field', cover: 'in the greenhouses and tunnels' };
  const LEAST = [21, 30, 45, 60, 90];
  const ORDERS = [['longest', 'Longest first', 'Days open × feet, most first'], ['soonest', 'Soonest first', 'The first day open, earliest first']];
  const money = n => Number(n || 0).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  const lower = c => String((c && c.name) || 'crop').toLowerCase();

  // ── what this browser keeps of the list: the kind of ground, the least days, the order. The crop, bed scope and week are asked each time. ──
  const view = { kind: 'all', least: LEAST[0], order: 'longest', cropId: '', bedId: '', from: '', week: null, scroll: 0, all: false };
  try {
    const kept = JSON.parse(root.localStorage.getItem(PREF_KEY) || 'null');
    if (kept && KINDS.some(k => k[0] === kept.kind)) view.kind = kept.kind;
    if (kept && LEAST.includes(kept.least)) view.least = kept.least;
    if (kept && ORDERS.some(o => o[0] === kept.order)) view.order = kept.order;
  } catch (_) { /* nothing kept: the defaults stand */ }
  const savePrefs = () => { try { root.localStorage.setItem(PREF_KEY, JSON.stringify({ kind: view.kind, least: view.least, order: view.order })); } catch (_) { /* a browser that keeps nothing still works */ } };

  // ── the openings of the plan as it stands, once per plan; what fits each, once per row ──
  let kept = null;
  function stockNow() {
    const ready = !!(App.state.plan.seedInventory || App.state.inventoryRead === 'ready');
    return ready && App.stockNow ? App.stockNow() : null;
  }
  function source() {
    const eng = App.state.engine, mine = A().state.O.mine, today = App.today ? App.today() : E.d2s(new Date());
    const stockReady = !!(App.state.plan.seedInventory || App.state.inventoryRead === 'ready');
    const invRef = App.state.plan.seedInventory || App.state.inventoryBase || null;
    if (!kept || kept.eng !== eng || kept.mine !== mine || kept.today !== today || kept.stockReady !== stockReady || kept.invRef !== invRef) {
      kept = { eng, mine, today, stockReady, invRef, stock: stockNow(), all: S.openings(eng, { empty: true }).filter(o => App.shows(eng).bed(o.bed)), fits: new Map(), crop: new Map(), weekFit: new Map(), any: new Map(), adds: new Map() };
    }
    return kept;
  }
  /** Does anything fit this opening, as its panel would offer it: the panel's crops (LRFSuccession.candidates, the farm's list or the library)
   *  tried in turn, stopping at the first that fits; what fits, where it is already worked out, answers at once. */
  function fitsAny(o) {
    const k = source();
    if (!k.any.has(o.id)) {
      if (!k.cands) k.cands = S.candidates(k.eng, k.mine);
      k.any.set(o.id, k.fits.has(o.id) ? k.fits.get(o.id).length > 0 : k.cands.some(c => S.offerDay(k.eng, o, c, undefined, k.today).ok));
    }
    return k.any.get(o.id);
  }
  /** The crops that fit, best first, as the opening's own panel lists them. */
  function fitsOf(o) {
    const k = source();
    if (!k.fits.has(o.id)) k.fits.set(o.id, A().fitsIn(k.eng, o));
    return k.fits.get(o.id);
  }
  /** One crop in one opening, as the panel would show it: null where it does not fit. */
  function cropFit(o, cropId) {
    const k = source();
    let byId = k.crop.get(cropId);
    if (!byId) { byId = new Map(); k.crop.set(cropId, byId); }
    if (!byId.has(o.id)) byId.set(o.id, A().fitsIn(k.eng, o, { cropId })[0] || null);
    return byId.get(o.id);
  }
  /** Best feasible date in one opening for one crop and Forecast period, respecting today, nursery lead time and turnover. */
  function weekFit(o, cropId, w, todayArg) {
    const k = source(), crop = k.eng.crop(cropId);
    if (!crop || !w) return null;
    const today = todayArg === undefined ? k.today : todayArg;
    const key = [cropId, w.key, w.use, +w.from, +w.to, w.grain, today || '', o.id].join('|');
    if (!k.weekFit.has(key)) {
      k.weekFit.set(key, A().fitForPeriod(k.eng, o, crop, {
        key: w.key, unit: w.unit, from: w.from, to: w.to, grain: w.grain, use: w.use,
        today: today || null, stock: k.stock,
      }));
    }
    return k.weekFit.get(key);
  }
  /**
   * What an opening's suggestion adds in the week asked about from the Forecast, as the Forecast counts it: its own forecast of the
   * plan's settings with that one planting, for the product and unit of the row clicked, read as the page was (commercial or personal).
   */
  function addsIn(o, fit) {
    if (!fit) return 0;
    const k = source(), w = view.week, key = [w.key, w.use, +w.from, +w.to, w.grain, o.id, fit.p.date].join('|');
    if (!k.adds.has(key)) {
      const n = fit.addsRaw || 0;
      k.adds.set(key, w.grain === 'day' ? F.shown(n) : F.sendShown(n, w.unit));
    }
    return k.adds.get(key);
  }
  const roundWeek = (n, w) => (w.grain === 'day' ? F.shown(n) : F.sendShown(n, w.unit));
  /** Current target, raw existing supply, and rounded gap for the period; null when no target is known. */
  function weekGap(w) {
    if (!w || !(w.target > 0)) return null;
    const eng = App.state.engine;
    const haveRaw = F.spanSupply(F.kept(eng, { year: App.planYear(), use: w.use }), eng, w.key, w.from, w.to, { use: w.use }).available;
    const have = roundWeek(haveRaw, w);
    const short = Math.round((w.target - have) * 1e6) / 1e6;
    return { target: w.target, haveRaw, have, short: short > 1e-6 ? short : 0 };
  }
  /** True when even sowing today (with nursery lead time for a transplant) could not reach the period's last day. */
  function neededBeforeToday(eng, cropId, w, todayIso) {
    const crop = eng.crop(cropId), cut = E.s2d(todayIso);
    if (!crop || !E.validDate(cut)) return false;
    const bed = (eng.plan.beds || []).find(b => eng.isSoilBed(b) && S.suits(eng, crop, b));
    if (!bed) return false;
    const pr = eng.evaluate({ id: 'past-probe', bedId: bed.id, cropId: crop.id, date: todayIso });
    if (!pr || !E.validDate(pr.first)) return false;
    const lead = pr.sow && E.validDate(pr.sow) ? Math.max(0, E.dayDiff(pr.field, pr.sow)) : 0;
    return E.addDays(pr.first, lead) > w.to;
  }
  const kindOf = o => (root.LRFTimeline && root.LRFTimeline.sectionOf ? root.LRFTimeline.sectionOf(App.state.engine, o.bed, o.garden) : o.garden.type === 'field' ? 'field' : 'cover');
  const size = o => o.days * o.length;
  const isoDay = d => {
    if (d instanceof Date) return E.validDate(d) ? E.d2s(d) : '';
    const parsed = typeof d === 'string' && d ? E.s2d(d) : null;
    return E.validDate(parsed) ? E.d2s(parsed) : '';
  };
  /** Openings on one soil bed starting on or after `from` (Date or YYYY-MM-DD). */
  function forBed(bedId, from) {
    if (!bedId) return [];
    const fromIso = isoDay(from);
    return source().all.filter(o => o.bed.id === bedId && (!fromIso || E.d2s(o.from) >= fromIso));
  }
  /**
   * The rows the filters keep, in the order chosen; how many each kind of ground would keep; and, for the ground and days chosen, how
   * many openings there are in all and how many of them have a crop that fits (the chosen crop, or anything on the farm's list). Those with
   * nothing that fits are left out unless the grower asked to see them (view.all).
   */
  function rows() {
    const eng = App.state.engine;
    if (view.cropId && !eng.crop(view.cropId)) view.cropId = '';
    if (view.bedId && !eng.bedOf(view.bedId)) {
      view.bedId = '';
      view.from = '';
    }
    if (view.week && (!view.cropId || view.week.from.getFullYear() !== App.planYear())) view.week = null;
    const week = view.week;
    if (view.kind === 'cover' && !App.shows().greenhouses) view.kind = 'all';   // Greenhouses is switched off since it was chosen
    const k = source(), counts = { all: 0, field: 0, cover: 0 }, out = [];
    const scoped = !!view.bedId;
    let total = 0, fitting = 0;
    for (const o of k.all) {
      if (scoped) {
        if (o.bed.id !== view.bedId) continue;
        if (view.from && E.d2s(o.from) < view.from) continue;
      } else if (o.days < view.least) {
        continue;
      }
      const kind = kindOf(o), here = scoped || view.kind === 'all' || kind === view.kind;
      let fit = null, any;
      if (view.cropId) {
        fit = week ? weekFit(o, view.cropId, week) : cropFit(o, view.cropId);
        any = !!fit;
      } else {
        any = fitsAny(o);
      }
      if (here) { total++; if (any) fitting++; }
      if (!any && (view.cropId || (!view.all && !scoped))) continue;
      const adds = week ? addsIn(o, fit) : 0;                               // a week asked about: only what supplies it, in the list and its counts
      counts.all++; counts[kind] = (counts[kind] || 0) + 1;
      if (!here) continue;
      out.push({ o, fit, any, adds });
    }
    // soonest first is the openings' own order (first day, garden, bed); longest first keeps it among equals
    if (view.order === 'longest') out.sort((a, b) => size(b.o) - size(a.o));
    if (!week) return { list: out, counts, total, fitting };
    // most first until an order is chosen
    if (week.ranked) out.sort((a, b) => b.adds - a.adds);
    const elsewhere = !out.length && k.all.some(o => { const fit = weekFit(o, view.cropId, week); return !!fit && addsIn(o, fit) > 0; });
    const past = !out.length && !elsewhere && !!k.today && (
      neededBeforeToday(k.eng, view.cropId, week, k.today)
      || k.all.some(o => { const fit = weekFit(o, view.cropId, week, null); return !!fit && addsIn(o, fit) > 0; })
    );
    return { list: out, counts, total, fitting, elsewhere, past, gap: weekGap(week) };
  }

  // ── the sheet ──
  let sheet = null, list = null, observer = null, answer = null;
  const isOpen = () => !!(sheet && sheet.open);
  /**
   * Open the list where it was left (the way back from an opening's panel), or (options) on a crop ({ cropId }, '' for none)
   * or on a specific bed from a date ({ bedId, from }). From the Forecast, `week` says which period of which row is short
   * ({ key, unit, from, to, grain, label, use }). A crop the planner cannot offer for an opening (a perennial, a
   * microgreen, a bulb) is not a filter: the list opens on every crop.
   */
  function open(options = {}) {
    const eng = App.state.engine;
    if (options.bedId !== undefined || options.from !== undefined) {
      const b = options.bedId ? eng.bedOf(options.bedId) : null;
      view.bedId = b && eng.isSoilBed(b) ? b.id : '';
      view.from = view.bedId ? isoDay(options.from) : '';
      if (options.cropId === undefined) view.cropId = '';
      view.scroll = 0;
      answer = null;
    } else if (options.cropId !== undefined) {
      view.bedId = '';
      view.from = '';
    }
    if (options.cropId !== undefined || options.bedId !== undefined || options.from !== undefined) view.week = options.week ? { ...options.week, ranked: true } : null;
    if (options.cropId !== undefined) {
      const c = eng.crop(options.cropId);
      view.cropId = c && S.candidates(eng, false).includes(c) ? c.id : '';
      view.scroll = 0; answer = null;
    }
    if (!sheet) build();
    if (!sheet.open) { document.body.append(sheet); sheet.showModal(); }
    draw(true);
  }
  function close() {
    if (!sheet) return;
    view.scroll = list.scrollTop;
    if (sheet.open) sheet.close();
    sheet.remove();
  }
  function build() {
    sheet = h('dialog.dialog.op-sheet', { id: 'opSheet', 'aria-labelledby': 'opTitle', dataset: { hook: 'openings-sheet' }, oncancel: e => { e.preventDefault(); answer = null; close(); } });
    list = h('div.op-list', { id: 'opList', role: 'list' });
    observer = root.IntersectionObserver ? new IntersectionObserver(seen, { root: list, rootMargin: '240px 0px' }) : null;
  }
  const helpWords = [
    ['Openings', 'Every stretch of a soil bed that stands open this season, the whole width of the bed: before, after or between the crops planned there, and the beds with nothing planned. The same openings each bed’s own panel shows. Those where nothing on your crop list fits are at the foot of the list, behind one press.'],
    ['What fits', 'The first three crops that go in whole, in the order the opening’s own panel offers them. The amount and revenue are for the whole opening, from its first day.'],
    ['Fills a short week', 'The plan has little or none of that crop while this would be picked.'],
    ['Frost', 'The first frost cuts its harvest short; it is listed after the crops that fit whole.'],
    ['Plant', 'Puts the crop in the whole opening on the first day it can go in, as “Add planting” in the opening’s panel does. Undo takes it back.'],
    ['A row', 'Shows the opening on the Timeline with its panel; a crop’s name opens it there with that crop picked, to change its variety, day or length. “‹ Openings” comes back here.']];
  /** Everything but the rows' crops: drawn again on any change; the rows' crops are drawn as they come into view. */
  function draw(first) {
    if (!sheet) return;
    const keep = first ? view.scroll : list.scrollTop;
    const eng = App.state.engine, { list: shown, counts, total, fitting, elsewhere, past, gap } = rows(), crop = view.cropId ? eng.crop(view.cropId) : null;
    const week = view.week, groups = (App.state.plan.lrfNext || {}).groups, short = gap ? gap.short : null;
    const bed = view.bedId ? eng.bedOf(view.bedId) : null;
    const fromDate = view.from ? E.s2d(view.from) : null;
    const mineWord = A().state.O.mine ? 'on your crop list' : 'in the library', hidden = crop || bed || (A().state.O.mine && !A().hasCrops(eng)) ? 0 : total - fitting;
    if (observer) observer.disconnect();
    // two lines that keep their places: which ground and how long on the first, which crop and the order on the second
    const tools = h('div.op-tools',
      h('div.op-line',
      App.shows().greenhouses ? h('div.sd-filters.op-kinds', { role: 'group', 'aria-label': 'Which ground' }, KINDS.map(([id, name]) => h('button.chip', { type: 'button', 'aria-pressed': String(!bed && view.kind === id), dataset: { hook: 'openings-kind', kind: id },
        title: id === 'all' ? 'Every kind of ground' : `Only ${KIND_WORD[id].replace(/^in the /, 'the ')}`, onclick: () => set({ kind: id, bedId: '', from: '' }) }, name, h('small', num(counts[id] || 0))))) : null,
      h('div.op-least', h('span', 'At least'), h('div.seg', { role: 'group', 'aria-label': 'At least so many days open' }, LEAST.map(n => h('button', { type: 'button', 'aria-pressed': String(!bed && view.least === n), dataset: { hook: 'openings-days', days: String(n) },
        title: `Openings of ${n} days or more`, onclick: () => set({ least: n, bedId: '', from: '' }) }, `${n} d`))))),
      h('div.op-line',
      cropBox(eng, crop),
      h('label.ah-check.op-mine', h('input', { type: 'checkbox', checked: !A().state.O.mine, onchange: e => { A().state.O.mine = !e.target.checked; kept = null; set({}); } }), h('span', 'Offer crops I do not grow yet')),
      h('div.seg.op-order', { role: 'group', 'aria-label': 'Order' }, ORDERS.map(([id, name, says]) => h('button', { type: 'button', 'aria-pressed': String(view.order === id && !(week && week.ranked)), dataset: { hook: 'openings-order', order: id }, title: says, onclick: () => set({ order: id }) }, name)))));
    // two counts, for the ground and days chosen: the openings where something fits (the crop chosen, or anything on the farm's list), and all of them
    const figs = h('p.frame-figs.op-figs', { id: 'opFigs', dataset: { hook: 'openings-figs' } },
      h('span', h('b', { dataset: { hook: 'openings-count' } }, num(fitting)), ` opening${fitting === 1 ? '' : 's'} `, crop ? ['where ', h('b', crop.name), ' fits'] : 'with a crop that fits'),
      h('span', h('b', { dataset: { hook: 'openings-total' } }, num(total)), ' in all'));
    const scope = bed ? h('p.op-scope', { dataset: { hook: 'openings-bed-scope', bed: bed.id, from: view.from } },
      'Showing ', h('b', App.bedLabel(bed)), E.validDate(fromDate) ? [' from ', h('b', day(fromDate))] : null, '. ',
      h('button.link', { type: 'button', dataset: { hook: 'openings-bed-clear' }, onclick: () => set({ bedId: '', from: '' }) }, 'Show all beds')) : null;
    const asked = week ? h('p.op-scope', { dataset: { hook: 'openings-week', from: E.d2s(week.from), to: E.d2s(week.to) } },
      'Showing what supplies ', /^week /.test(week.label) ? 'the ' : null, h('b', week.label),
      short > 0 ? ` (${exactAmount(short, week.unit, crop, groups)} short)` : null, '. ',
      h('button.link', { type: 'button', dataset: { hook: 'openings-all-dates' }, onclick: () => set({ week: null }) }, 'Show all dates')) : null;
    clear(sheet);
    UI.add(sheet,
      h('header.op-head', h('h2', { id: 'opTitle' }, 'Openings'), UI.help(helpWords[0][1], () => tools, helpWords.slice(1), { label: 'What the list of openings shows', hook: 'openings-help' })),
      figs, scope, asked, tools,
      h('div.op-cols', { 'aria-hidden': 'true' }, h('span', 'Bed'), h('span', 'Open'), h('span', crop ? `${crop.name} here` : 'What fits first'), h('span.n', 'About'), h('span.n', 'Revenue'), h('span.n', 'Days to spare'), h('span')),
      list,
      h('div.sheet-foot', h('button.btn.primary', { type: 'button', id: 'opDone', dataset: { hook: 'openings-done' }, onclick: () => { answer = null; close(); } }, 'Done')));
    clear(list);
    list.classList.toggle('one', !!crop);
    const ans = answer && answer.eng === eng ? answer : null;
    if (!ans) answer = null;
    shown.forEach((x, i) => { if (ans && ans.at === i) list.append(answerRow(ans)); list.append(row(x, gap)); });
    if (ans && ans.at >= shown.length) list.append(answerRow(ans));
    if (!shown.length) list.append(h('p.op-none', { dataset: { hook: 'openings-empty' } }, week
      ? weekEmptyWords(week, elsewhere, past)
      : emptyWords(crop, total, mineWord, bed, fromDate)));
    // the openings where nothing fits: one quiet line at the foot, to show them, and to hide them again
    if (hidden > 0) list.append(h('p.op-rest', view.all
      ? [`${num(hidden)} opening${hidden === 1 ? '' : 's'} where nothing ${mineWord} fits ${hidden === 1 ? 'is' : 'are'} shown. `, h('button.link', { type: 'button', dataset: { hook: 'openings-rest' }, onclick: () => set({ all: false }) }, 'Hide them')]
      : [`${num(hidden)} more opening${hidden === 1 ? '' : 's'} where nothing ${mineWord} fits. `, h('button.link', { type: 'button', dataset: { hook: 'openings-rest' }, onclick: () => set({ all: true }) }, 'Show them')]));
    list.scrollTop = keep;
  }
  function weekEmptyWords(w, elsewhere, past) {
    if (elsewhere) return `No date in openings of ${view.least} days or more ${KIND_WORD[view.kind]} supplies this ${w.grain}.`;
    if (past) {
      const d = E.s2d(source().today);
      return `No date is left to supply this ${w.grain}: sowing needed to start before ${E.validDate(d) ? day(d) : 'today'}.`;
    }
    return `No date fits to supply this ${w.grain}.`;
  }
  function emptyWords(crop, total, mineWord, bed, fromDate) {
    if (bed) {
      const place = `${App.bedLabel(bed)}${E.validDate(fromDate) ? ` from ${day(fromDate)}` : ''}`;
      if (crop) return `${crop.name} fits no opening in ${place}.`;
      return `No opening in ${place}.`;
    }
    const where = KIND_WORD[view.kind];
    if (crop) return `${crop.name} fits no opening of ${view.least} days or more ${where}.`;
    if (total && A().state.O.mine && !A().hasCrops(App.state.engine)) return 'No crop on your list yet. Plant one on the Map first.';
    if (total) return `Nothing ${mineWord} fits any opening of ${view.least} days or more ${where}.`;
    return `No opening of ${view.least} days or more ${where}.`;
  }
  function set(change) {
    if ('cropId' in change) view.week = null;                               // the week was asked of the crop it came with
    if ('order' in change && view.week) view.week.ranked = false;
    Object.assign(view, change);
    answer = null;
    if ('kind' in change || 'least' in change || 'order' in change) savePrefs();
    list.scrollTop = 0;
    draw();
  }
  /** "Only where this fits": a crop typed or picked from the planner's crops that can go in an opening. */
  function cropBox(eng, crop) {
    const crops = S.candidates(eng, false).slice().sort((a, b) => a.name.localeCompare(b.name));
    // a crop's whole name, or the start of one crop's name alone; anything else is not taken, and the box says again what the list is on:
    // text that names no crop must not leave the box saying one thing and the list filtered by another
    const pick = value => {
      const v = String(value || '').trim().toLowerCase(), starts = v ? crops.filter(x => x.name.toLowerCase().startsWith(v)) : [];
      const c = v ? crops.find(x => x.name.toLowerCase() === v) || (starts.length === 1 ? starts[0] : null) : null;
      // a start several crops share is kept as typed, and the box says so; the list stays as it was until one is picked
      if (v && !c && starts.length > 1) { note.textContent = 'Several crops start so: pick one'; note.hidden = false; return; }
      if (v && !c) { input.value = crop ? crop.name : ''; input.select(); note.hidden = true; return; }
      note.hidden = true;
      if ((c ? c.id : '') !== view.cropId) set({ cropId: c ? c.id : '' });
      else input.value = c ? c.name : '';
    };
    const note = h('small.op-crop-note', { role: 'status', hidden: true, dataset: { hook: 'openings-crop-note' } });
    const input = h('input', { type: 'text', id: 'opCrop', list: 'opCrops', autocomplete: 'off', spellcheck: false, placeholder: 'Any crop', value: crop ? crop.name : '', 'aria-label': 'Only where this crop fits', dataset: { hook: 'openings-crop' },
      title: 'Type or pick a crop: the list keeps only the openings it fits, each with what it would give there', onchange: e => pick(e.target.value), onkeydown: e => { if (e.key === 'Enter') pick(e.target.value); } });
    return h('label.op-crop', h('span', 'Only where'),
      h('span.op-crop-box', crop ? root.LRFThumbs.el({ cropId: crop.id, color: eng.cropColor(crop), label: crop.name, size: 20 }) : null, input,
        crop ? h('button.op-crop-x', { type: 'button', 'aria-label': 'Any crop', title: 'Any crop', dataset: { hook: 'openings-crop-clear' }, onclick: e => { e.preventDefault(); set({ cropId: '' }); } }, '×') : null),
      h('span', 'fits'), note,
      h('datalist', { id: 'opCrops' }, crops.map(c => h('option', { value: c.name }))));
  }

  // ── a row: the opening, and what fits it ──
  /** Where the opening lies in the season: the year as a track, the crop before and after in their colours, the opening in ink. */
  function seasonBar(eng, o) {
    const year = App.planYear(), a = +new Date(year, 0, 1), z = +new Date(year + 1, 0, 1), w = z - a;
    const at = (from, to) => { const l = Math.max(a, +from), r = Math.min(z, +to); return r > l ? { left: `${((l - a) / w * 100).toFixed(2)}%`, width: `${((r - l) / w * 100).toFixed(2)}%` } : null; };
    const near = [o.after ? at(eng.occupancyFrom(o.after.p, o.after.r), E.addDays(eng.occupancyThrough(o.after.p, o.after.r), 1)) : null, o.before ? at(eng.occupancyFrom(o.before.p, o.before.r), E.addDays(eng.occupancyThrough(o.before.p, o.before.r), 1)) : null];
    const now = App.state.date, mark = +now >= a && +now < z ? h('i.op-now', { style: { left: `${((+now - a) / w * 100).toFixed(2)}%` } }) : null;
    return h('span.op-season', { 'aria-hidden': 'true', title: `${span(o.from, o.to)} in ${year}` },
      near.map((x, i) => x ? h('i.op-near', { style: { ...x, '--crop': eng.cropColor((i ? o.before : o.after).r.c) } }) : null),
      h('i.op-span', { style: at(o.from, E.addDays(o.to, 1)) || {} }), mark);
  }
  function row(x, gap) {
    const eng = App.state.engine, o = x.o, fitDate = view.week && x.fit ? x.fit.p.date : '';
    const around = [o.after ? `after ${lower(o.after.r.c)}` : null, o.before ? `before ${lower(o.before.r.c)}` : null].filter(Boolean).join(' · ') || (o.planted ? (o.rests ? 'until the bed rests' : 'nothing after it') : 'nothing planned this season');
    const fits = h('div.op-fits', { dataset: { opening: o.id } }), more = h('span.op-more-slot');
    fits.more = more;
    const mapBtn = view.week ? h('button.link.op-more', { type: 'button', title: 'See this bed on the Map', dataset: { hook: 'openings-map' }, onclick: () => showOnMap(o, x.fit) }, 'On the map') : null;
    const el = h('div.op-row', { role: 'listitem', dataset: { hook: 'openings-row', opening: o.id, bed: o.bed.id, from: E.d2s(o.from), to: E.d2s(o.to), days: String(o.days), ft: String(o.length) },
      onclick: e => { if (!e.target.closest('button, a, input')) show(o, x.fit ? x.fit.crop.id : '', fitDate); } },
      h('div.op-place', h('button.op-where', { type: 'button', title: 'Show this opening on the Timeline, with its panel', dataset: { hook: 'openings-show' }, onclick: () => show(o, x.fit ? x.fit.crop.id : '', fitDate) },
        h('span.op-bed', App.bedLabel(o.bed)), h('span.op-around', around)), mapBtn, more),
      h('span.op-when', h('b', span(o.from, o.to)), h('span.op-size', `${num(o.days)} days · ${o.whole ? `${num(o.length, 1)} ft` : `${num(o.length, 1)} of ${num(o.cap, 1)} ft`}`), seasonBar(eng, o)),
      fits);
    if (x.fit) fillFits(fits, o, [x.fit], true, 1, x.adds, gap);
    else if (x.any === false) fillFits(fits, o, [], false);
    else if (observer) { fits.classList.add('waiting'); observer.observe(fits); }
    else fillFits(fits, o, fitsOf(o).slice(0, 3), false);
    return el;
  }
  function seen(entries) {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const host = entry.target, o = source().all.find(x => x.id === host.dataset.opening);
      observer.unobserve(host);
      host.classList.remove('waiting');
      if (o) { const all = fitsOf(o); fillFits(host, o, all.slice(0, 3), false, all.length); }
    }
  }
  /** What it would give, as the panel says it; a bare count is "each", as the bed's card writes it. */
  const amount = (t, crop, groups) => (a => /\d$/.test(a) ? a + ' each' : a)(F.amount(t.units, t.unit, F.groupOf(crop, t.unit, groups)));
  const exactAmount = (n, unit, crop, groups) => {
    const w = F.unitWord(n, unit, F.groupOf(crop, unit, groups));
    return `${num(Math.round(n * 100) / 100, 2)} ${w || 'each'}`;
  };
  const frostWords = t => (t.r.frostCut ? `frost: ${num(t.r.harvestDays)} of ${num(t.r.frostCut.plannedDays)} days` : 'frost');
  const summerWords = t => (t.r && t.r.blackoutDays > 0 ? `summer: ${num(t.r.blackoutDays)} of ${num(E.dayDiff(t.r.last, t.r.first) + 1)} days` : 'summer heat');
  function weekWords(adds, t, gap, crop, groups) {
    const w = view.week, addsStr = amount({ units: adds, unit: w.unit }, crop, groups);
    if (gap && gap.short > 0) {
      const shortStr = exactAmount(gap.short, w.unit, crop, groups);
      const after = roundWeek(gap.haveRaw + (t.addsRaw || 0), w);
      const left = Math.max(0, Math.round((gap.target - after) * 1e6) / 1e6);
      if (left > 1e-6) return `${addsStr} of the ${shortStr} short · ${exactAmount(left, w.unit, crop, groups)} still short · `;
      return `${addsStr} this ${w.grain} · fills the ${shortStr} short · `;
    }
    return `${addsStr} this ${w.grain} · `;
  }
  function seedTag(t) {
    const st = t && t.stock;
    if (!st || (st.state !== 'short' && st.state !== 'ordered')) return null;
    if (st.state === 'short') {
      return h('span.op-frost', { style: { color: 'var(--warn)' }, dataset: { hook: 'openings-seed', state: 'short' },
        title: `Seed short by ${num(st.shortBy)} ${st.unit} (${num(st.available)} available, ${num(st.needed)} needed)` }, 'seed short');
    }
    return h('span.op-frost', { style: { color: 'var(--warn)' }, dataset: { hook: 'openings-seed', state: 'ordered' },
      title: `Seed on order (${num(st.onOrder)} ${st.unit} ordered; ${num(st.available)} available, ${num(st.needed)} needed)` }, 'seed on order');
  }
  /**
   * Nothing is offered for an opening. "Nothing on your crop list fits here" read as if the list were the cause: on the made-up farm,
   * of the 74 openings where none of the grower's crops fits, none takes a crop from the library either. Where the library has none
   * either it says so; where it would have some, the line stays as it was. It says nothing of why (#121 took "too short" out).
   */
  function noFit(o) {
    const k = source();
    if (k.mine && !A().hasCrops(k.eng)) return 'No crop on your list yet.';
    if (!k.lib) k.lib = new Map();
    if (k.mine && !k.lib.has(o.id)) k.lib.set(o.id, S.candidates(k.eng, false).some(c => S.offerDay(k.eng, o, c, undefined, k.today).ok));
    if (k.mine && k.lib.get(o.id)) return 'Nothing on your crop list fits here.';
    return k.mine ? 'No crop fits here, on your crop list or in the library.' : 'No crop in the library fits here.';
  }
  function fillFits(host, o, list3, one, total, adds, gap) {
    const eng = App.state.engine, groups = (App.state.plan.lrfNext || {}).groups, readOnly = !!App.windowState(), weekMode = !!view.week;
    clear(host);
    host.style.gridAutoRows = weekMode ? 'auto' : '';
    if (!list3.length) { host.append(h('p.op-nofit', { dataset: { hook: 'openings-nofit' } }, noFit(o))); return; }
    for (const t of list3) {
      const crop = t.crop, given = eng.givenOf(t.p, t.r), personal = F.useOf(eng, t.p).personal, worth = given && !personal ? given.units * given.price : 0;
      const short = !weekMode && t.covered != null && t.covered < 0.25;
      const sowLead = weekMode && t.r.sow && E.validDate(t.r.sow) && E.d2s(t.r.sow) !== E.d2s(t.r.field) ? `sow ${day(t.r.sow)} · ` : '';
      const wrapStyle = weekMode ? { whiteSpace: 'normal', overflow: 'visible' } : null;
      host.append(h('div.op-fit', { dataset: { hook: 'openings-fit', crop: crop.id } },
        h('button.op-crop-name', { type: 'button', title: `${crop.name} here: ${sowLead}in ${day(t.r.field)}, harvest ${span(t.r.first, t.r.last)}. Opens it in the opening’s panel, to change its variety, day or length.`, onclick: () => show(o, crop.id, weekMode ? t.p.date : '') },
          root.LRFThumbs.el({ cropId: crop.id, color: eng.cropColor(crop), label: crop.name, size: 28 }),
          h('span.op-crop-copy', h('b', crop.name),
            h('small', { style: wrapStyle },
              adds ? h('b', { style: wrapStyle, dataset: { hook: 'openings-week-amount' } }, weekWords(adds, t, gap, crop, groups)) : null,
              `${sowLead}in ${day(t.r.field)}`,
              short ? h('span.op-short', { dataset: { hook: 'openings-short' }, title: 'The plan has little or none of it while this would be picked' }, h('i', { 'aria-hidden': 'true' }), 'fills a short week') : null,
              t.frost ? h('span.op-frost', { dataset: { hook: 'openings-frost' }, title: UI.plainDays(t.frost) }, frostWords(t)) : null,
              weekMode && t.summer ? h('span.op-frost', { style: { color: 'var(--warn)' }, dataset: { hook: 'openings-summer' }, title: UI.plainDays(t.summer) }, summerWords(t)) : null,
              weekMode ? seedTag(t) : null))),
        h('span.n', { dataset: { hook: 'openings-amount' } }, t.units > 0 ? amount(t, crop, groups) : '—'),
        h('span.n', { dataset: { hook: 'openings-revenue' }, title: personal ? 'This bed is for personal use: not counted as revenue' : null }, personal ? 'personal' : worth >= 1 ? money(worth) : '—'),
        h('span.n', { dataset: { hook: 'openings-spare' } }, num(Math.max(0, t.spare))),
        h('button.btn.small', { type: 'button', disabled: readOnly, title: `${A().labelFor(o, crop)}: the whole opening, from ${day(t.r.field)}`, dataset: { hook: 'openings-plant', crop: crop.id }, onclick: () => plant(o, t, crop) }, 'Plant')));
    }
    if (!one && total > list3.length) clear(host.more || host).append(h('button.link.op-more', { type: 'button', dataset: { hook: 'openings-more' }, title: 'Every crop that fits, in the opening’s panel', onclick: () => show(o) }, `${num(total - list3.length)} more fit`));
  }

  // ── what a row does ──
  /** The opening on the Timeline, with its panel; with a crop, that crop picked in the panel. The list keeps its place. */
  function show(o, cropId, date) {
    close();
    const O = A().state.O;
    // with a crop, that crop picked; without, nothing picked, whatever was looked at in this opening before
    Object.assign(O, { key: o.id, pick: cropId ? { cropId, varietyId: '', date: '', ft: '' } : null, all: false });
    if (O.pick && date) O.pick.date = date;
    if (App.state.view !== 'timeline') App.setView('timeline');
    App.select({ type: 'opening', id: o.id, bedId: o.bed.id, fromOpenings: true });
    // across: the opening drawn, else its first day, brought into the part of the chart that can be seen
    requestAnimationFrame(() => {
      const scroll = $('tlScroll'), T = root.LRFTimeline;
      if (!scroll || !T) return;
      const label = T.labelWidth(), x = label + E.dayDiff(o.from, new Date(App.planYear(), 0, 1)) * T.scale();
      if (x < scroll.scrollLeft + label || x > scroll.scrollLeft + scroll.clientWidth - 40) scroll.scrollLeft = Math.max(0, x - label - 24);
    });
  }
  /** The bed of an opening on the Map, with its opening card and "‹ Openings" back. */
  function showOnMap(o, fit) {
    close();
    const O = A().state.O, date = view.week && fit && fit.p ? fit.p.date : '';
    O.key = o.id;
    O.pick = fit ? { cropId: fit.crop.id, varietyId: '', date, ft: '' } : null;
    O.all = false;
    const when = fit && fit.r && E.validDate(fit.r.field) ? fit.r.field : o.from;
    if (E.validDate(when) && when.getFullYear() === App.planYear()) App.setDate(when);
    if (App.state.view !== 'map') App.setView('map');
    App.select({ type: 'opening', id: o.id, bedId: o.bed.id, fromOpenings: true });
  }
  /** "Plant": the panel's own step, answered here, on the row, with Undo, or back on the Forecast week it came from. */
  function plant(o, t, crop) {
    const at = [...list.querySelectorAll('.op-row')].findIndex(el => el.dataset.opening === o.id);
    const p = A().plant(o, t, crop, { page: true });
    const says = `${crop.name} → ${App.bedLabel(o.bed)} · ${day(t.r.field)}`;
    if (!p) {
      // turned down by the guard rails (or a window that only shows the plan): said here, since a message under the sheet is not seen
      const last = App.lastChange();
      answer = { at: Math.max(0, at), crop, p: null, says, why: last && last.kind === 'refused' ? last.text : 'Not added.', eng: App.state.engine, keep: o.id };
      draw();
      return;
    }
    if (view.week) {
      const back = view.week;
      answer = null;
      close();
      if (!root.LRFHarvestView || !root.LRFHarvestView.showPeriod(back, { added: { p, says } })) UI.toast(says, { label: 'Undo', run: App.undo });
      return;
    }
    answer = { at: Math.max(0, at), crop, p, says, eng: App.state.engine, made: Date.now() };
    draw();
  }
  // the answer's Undo comes where Plant was: a press within a double-click's time is the same press, not an Undo
  const SETTLE = 600;
  function answerRow(ans) {
    const eng = App.state.engine;
    return h('div.op-row.op-answer' + (ans.p ? '' : '.no'), { role: 'listitem', dataset: { hook: 'openings-answer', planting: ans.p ? ans.p.id : '', state: ans.p ? 'saved' : 'refused' } },
      root.LRFThumbs.el({ cropId: ans.crop.id, color: eng.cropColor(ans.crop), label: ans.crop.name, size: 28 }),
      h('span', h('b', ans.says), h('small', ans.p ? 'Added to the plan, the whole opening.' : `Not added · ${ans.why}`)),
      ans.p ? h('button.btn.small', { type: 'button', dataset: { hook: 'openings-undo' }, onclick: () => { if (Date.now() - ans.made < SETTLE) return; answer = null; App.undo({ quiet: true }); } }, 'Undo') : null);
  }

  // the plan changed under the list (a Plant here, an Undo, anything else): drawn again, where it was
  App.on('plan', () => { if (isOpen()) draw(); });
  root.LRFOpenings = { open, close, isOpen, forBed, rows: () => rows().list, view: () => ({ ...view }) };
})(window);

/* Little River Farm Planner — the map's lenses, and the year in twelve maps.
 *
 * "Colour by", a switch among the map's tools, colours every growing space by one figure the planner already works out:
 *   Crop       the map as it always was (the default)
 *   Revenue    the space's projected revenue for the season, per bed-foot; towers, containers and benches per place, on a
 *              scale of their own. The figures are the forecast's own (LRFForecast.kept, the Forecast page's model): each
 *              planting's revenue in the year, added up by the space it stands in. Ground grown for personal use earns nothing.
 *   In use     the share of the farm's season (the first day of field planting to the first fall frost, the farm's dates) on
 *              which the space holds a crop, as the map draws it on that day (engine.cropsAt). Idle ground is the lightest.
 *   Grown for  sale or personal use (LRFForecast.useOfBed), two plain tones.
 * The space's card and the map's hint say the figure the colour stands for. The lens is how this browser likes to see the map:
 * it is kept in the browser and nowhere else, never in the plan.
 *
 * "Year" opens the farm as twelve small maps, one a month, each drawn in the lens in hand for the 15th of its month, with the
 * month's figure under it. A press on a month closes the year and takes the map to that day.
 *
 * Nothing here changes the plan: it reads the engine and the forecast, and it moves the map's date through App.setDate.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, F = root.LRFForecast, FD = root.LRFFarmDates;
  const { h, s, clear, num, day } = UI;
  const $ = id => document.getElementById(id);
  const KEY = 'lrf.map.lens';
  const LENSES = [['crop', 'Crop'], ['revenue', 'Revenue'], ['use', 'In use'], ['for', 'Grown for']];
  const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const STEPS = 5;   // a scale in five steps above nothing: a step can be told from its neighbour over the photo and on the plates

  let lens = 'crop';
  try { const kept = root.localStorage.getItem(KEY); if (LENSES.some(([k]) => k === kept)) lens = kept; } catch (_) { /* a browser that keeps nothing: Crop */ }

  const money = n => '$' + Math.round(n).toLocaleString('en-US');
  const cents = n => '$' + (Math.round(n * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const pct = share => `${Math.round(share * 100)}%`;
  const plural = (n, one, many) => `${num(n)} ${n === 1 ? one : many || one + 's'}`;
  /** A space's own word for one of its places: "site" on a tower, "container" in a group of crates or pots, "tray space" on a bench. */
  const placeWord = (eng, b) => eng.isTower(b) ? 'site' : eng.isCt(b) ? 'container' : 'tray space';

  // ── the figures, worked out once for an engine (a change to the plan makes a new engine) ──
  /** The spaces the map draws: every active space of an active garden, but the shared heated benches (js/map.js, build). */
  const drawn = eng => eng.plan.beds.filter(b => b.active !== false && (eng.gardenOf(b) || {}).active !== false && !eng.isPool(b));
  /** The farm's season: from the first day of field planting (the earlier of its two dates) to the first fall frost. */
  function seasonOf(eng, year) {
    const dates = FD.read(eng).dates, starts = [dates.firstCoolField, dates.firstWarmField].map(md => E.monthDayDate(year, md)).filter(E.validDate);
    let from = starts.length ? new Date(Math.min(...starts)) : new Date(year, 3, 15), to = eng.frostDates(year).first;
    if (!E.validDate(to) || to <= from) { from = new Date(year, 0, 1); to = new Date(year, 11, 31); }
    return { from, to, days: E.dayDiff(to, from) + 1 };
  }
  /** "Nice" top of a scale: the 90th of the positive figures, rounded up to a round figure of its power of ten (40, 60, 150). */
  function topOf(values) {
    const list = values.filter(v => v > 1e-9).sort((a, b) => a - b);
    if (!list.length) return 0;
    const v = list[Math.min(list.length - 1, Math.floor(list.length * 0.9))], p = Math.pow(10, Math.floor(Math.log10(v)));
    return [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map(k => k * p).find(n => n >= v - 1e-9);
  }
  /** Which step of a scale a figure stands on: 0 for nothing, then 1 to 5; the top step holds everything over the scale's top. */
  const stepOf = (v, top) => !(v > 1e-9) || !(top > 0) ? 0 : Math.min(STEPS, Math.max(1, Math.ceil(v / top * STEPS - 1e-9)));

  /**
   * Whom a space's ground is grown for, by its plantings: each takes its own word, else its bed's, else its garden's (LRFForecast.useOf).
   * grown: 'sale', 'personal' or 'both' (a planting for sale in ground for the house, or the other way round); with nothing planted, the
   * space's own word. sale and house count its plantings each way.
   */
  function grownFor(eng, b, use) {
    const list = eng.plantingsIn(b.id).filter(p => eng.calc(p)), house = list.filter(p => F.useOf(eng, p).personal).length, sale = list.length - house;
    return { sale, house, grown: !list.length ? (use.personal ? 'personal' : 'sale') : sale && house ? 'both' : house ? 'personal' : 'sale' };
  }
  const KEPT = new WeakMap();
  function figures(eng) {
    if (KEPT.has(eng)) return KEPT.get(eng);
    const year = App.planYear(), m = F.kept(eng, { year }), season = seasonOf(eng, year);
    // the forecast's own entries, by the space they stand in: a planting's revenue in the year is its amount there times its price
    const entries = new Map(), add = (id, x) => { let list = entries.get(id); if (!list) entries.set(id, list = []); list.push(x); };
    let all = 0;
    for (const row of m.rows) for (const x of row.plantings) { add(x.p.bedId, x); all += x.inYear * x.price; }
    const spaces = new Map();
    for (const b of drawn(eng)) {
      const own = entries.get(b.id) || [], revenue = own.reduce((n, x) => n + x.inYear * x.price, 0), soil = eng.isSoilBed(b), cap = eng.capOf(b), use = F.useOfBed(eng, b);
      let held = 0;
      for (let d = new Date(season.from), i = 0; i < season.days; i++, d = E.addDays(d, 1)) if (eng.cropsAt(b.id, d).length) held++;
      // a planting for sale that earns nothing: no price set for its crop (the forecast counts it at $0), or nothing to pick (a cover crop)
      const unpriced = [...new Set(own.filter(x => !x.personal && !(x.price > 0)).map(x => (eng.crop(x.p.cropId) || {}).name).filter(Boolean))];
      spaces.set(b.id, { bed: b, soil, cap, revenue, per: cap > 0 ? revenue / cap : 0, held, free: season.days - held, share: held / season.days, use, unpriced,
        planted: eng.plantingsIn(b.id).some(p => eng.calc(p)), entries: own,
        ...grownFor(eng, b, use) });
    }
    const list = [...spaces.values()], onMap = list.reduce((n, x) => n + x.revenue, 0);
    const out = { eng, year, m, season, spaces, entries, all, onMap, off: all - onMap,
      top: { ft: topOf(list.filter(x => x.soil).map(x => x.per)), place: topOf(list.filter(x => !x.soil).map(x => x.per)) }, months: null };
    KEPT.set(eng, out);
    return out;
  }
  /** The twelve months, each on its 15th: what stands, what it earns in the month, and the scales the small maps share. */
  function months(fig) {
    if (fig.months) return fig.months;
    const { eng, year, m } = fig, out = [];
    for (let k = 0; k < 12; k++) {
      const date = new Date(year, k, 15), i0 = m.index(new Date(year, k, 1)), i1 = m.index(new Date(year, k + 1, 0)), spaces = new Map();
      let planted = 0, revenue = 0, sale = 0, personal = 0;
      for (const [id, x] of fig.spaces) {
        const status = eng.bedStatus(x.bed, date), here = status.crops.length > 0, earned = x.entries.reduce((n, e) => n + F.share(e, i0, i1) * e.price, 0);
        // whom the ground is grown for this month: the crops standing on the 15th, each by its own word (a spring crop for the house
        // and a fall crop for sale make the space both over the season, and one or the other in a month)
        const house = status.crops.filter(r => F.useOf(eng, r.planting).personal).length, grown = !here ? null : house && house < status.crops.length ? 'both' : house ? 'personal' : 'sale';
        spaces.set(id, { status, here, grown, revenue: earned, per: x.cap > 0 ? earned / x.cap : 0 });
        revenue += earned;
        if (here) { planted++; if (grown !== 'sale') personal++; if (grown !== 'personal') sale++; }
      }
      out.push({ k, date, i0, i1, spaces, planted, revenue, sale, personal });
    }
    const per = soil => out.flatMap(mo => [...mo.spaces].filter(([id, x]) => x.here && fig.spaces.get(id).soil === soil).map(([, x]) => x.per));
    fig.months = { list: out, top: { ft: topOf(per(true)), place: topOf(per(false)) } };
    return fig.months;
  }

  // ── what a space looks like in a lens ──
  /** { fill: a colour of the style sheet's lens scales, cls, label: the figure written on the space }. */
  function look(eng, b, which = lens, month) {
    const fig = figures(eng), x = fig.spaces.get(b.id);
    if (!x) return null;
    const scaleTop = month ? months(fig).top : fig.top, top = x.soil ? scaleTop.ft : scaleTop.place, unit = x.soil ? 'ft' : placeWord(eng, b);
    if (which === 'revenue') {
      const per = month ? month.per : x.per, k = stepOf(per, top), held = month ? month.here : x.planted;
      if (month && !month.here) return { fill: 'var(--lens-empty)', cls: 'lens-empty', label: '' };
      // ground that holds a crop and earns nothing (personal use, no price set, a cover crop, a month before the picking): a grey, off the scale
      const fill = k === 0 && held ? 'var(--rev-idle)' : `var(--rev-${k})`;
      return { fill, cls: `lens-rev-${k}${x.use.personal ? ' lens-personal' : ''}`, label: per > 1e-9 ? `${cents(per)}/${unit}` : x.use.personal ? 'Personal' : '$0', step: k };
    }
    if (which === 'use') {
      if (month) return month.here ? { fill: 'var(--use-5)', cls: 'lens-use-5', label: '' } : { fill: 'var(--lens-empty)', cls: 'lens-empty', label: '' };
      const k = x.held >= fig.season.days ? 5 : x.held <= 0 ? 0 : Math.min(4, Math.max(1, Math.ceil(x.share * 4 - 1e-9)));
      return { fill: `var(--use-${k})`, cls: `lens-use-${k}`, label: pct(x.share), step: k };
    }
    if (which === 'for') {
      if (month && !month.here) return { fill: 'var(--lens-empty)', cls: 'lens-empty', label: '' };
      return { sale: { fill: 'var(--for-sale)', cls: 'lens-for-sale', label: 'Sale' }, personal: { fill: 'var(--for-personal)', cls: 'lens-for-personal', label: 'Personal' },
        both: { fill: 'var(--for-both)', cls: 'lens-for-both', label: 'Both' } }[month ? month.grown : x.grown];
    }
    return null;
  }
  /** The figure a space's colour stands for, in words: "Revenue $412 · $18.70 per bed-foot". Empty on Crop. */
  function said(eng, b, which = lens) {
    const fig = figures(eng), x = fig.spaces.get(b.id);
    if (!x || which === 'crop') return '';
    if (which === 'revenue') {
      // the forecast's figure whatever the ground's word: a planting marked for sale in ground for the house earns, and is counted
      if (!(x.revenue > 0) && x.planted) {
        // the reason, truly: a planting for sale with no price set earns nothing whatever its ground's word
        if (x.unpriced.length) return `Revenue $0 · grown for sale, no price set for ${x.unpriced.join(', ')}`;
        if (x.grown === 'personal') return 'Grown for personal use · no revenue';
        return 'Revenue $0 · nothing to sell this season';
      }
      const mixed = x.grown === 'both' ? ` · ${plural(x.sale, 'planting')} for sale, ${num(x.house)} for personal use` : '';
      return `Revenue ${money(x.revenue)} · ${cents(x.per)} per ${x.soil ? 'bed-foot' : placeWord(eng, b)}${mixed}`;
    }
    if (which === 'use') return `In use ${pct(x.share)} of the season · ${plural(x.free, 'day')} free`;
    if (x.grown === 'both') return `Sale and personal use · ${plural(x.sale, 'planting')} for sale, ${num(x.house)} for personal use`;
    return `Grown for ${x.grown === 'personal' ? 'personal use' : 'sale'}${x.use.by === 'garden' && x.use.personal === (x.grown === 'personal') ? ', as all of its garden' : ''}`;
  }

  // ── the line on a space's card and in the side panel ──
  /** An element that says the figure of the lens in hand for a space: hidden on Crop, kept up to date as the lens changes. */
  function bedLine(b) {
    const el = h('p.lens-line', { dataset: { hook: 'lens-line', bed: b.id } });
    fillLine(el);
    return el;
  }
  function fillLine(el) {
    const eng = App.state.engine, b = eng && eng.bedOf(el.dataset.bed), text = b && lens !== 'crop' && App.state.view === 'map' ? said(eng, b) : '', l = text ? look(eng, b) : null;
    clear(el); el.hidden = !text; el.dataset.lens = lens;
    if (!text) return;
    const [lead, ...rest] = text.split(' · ');
    el.append(h('i.lens-swatch', { style: { background: l.fill }, 'aria-hidden': 'true' }), h('b', lead), rest.length ? h('span', ' · ' + rest.join(' · ')) : null);
  }
  /** The line at the head of the map's hint over a space. */
  function tip(b) {
    const eng = App.state.engine, text = lens !== 'crop' && b ? said(eng, b) : '';
    if (!text) return null;
    const [lead, ...rest] = text.split(' · ');
    return h('div.tip-lens', { dataset: { hook: 'lens-tip' } }, h('i.lens-swatch', { style: { background: look(eng, b).fill } }), h('b', lead), rest.length ? h('span', ' · ' + rest.join(' · ')) : null);
  }

  // ── the key under the map ──
  const ramp = (prefix, n0) => Array.from({ length: STEPS + 1 - n0 }, (_, i) => i + n0).map(k => h('i.lens-step', { style: { background: `var(--${prefix}-${k})` }, dataset: { step: k } }));
  /** The steps of a scale with their bounds as the swatches' hints, between the figures at its two ends. */
  function scale(prefix, top, fmt, label) {
    const steps = ramp(prefix, 0);
    steps.forEach((el, k) => { el.title = k === 0 ? `${fmt(0)}: nothing` : k === STEPS ? `over ${fmt(top * (k - 1) / STEPS)}` : `${fmt(top * (k - 1) / STEPS)} to ${fmt(top * k / STEPS)}`; });
    return h('span.lens-scale', { dataset: { hook: 'lens-scale' } }, label ? h('span.lens-unit', label) : null, h('small', fmt(0)), h('span.lens-ramp', steps), h('small', `${fmt(top)}+`));
  }
  /** The places the spaces off the bed-foot scale are counted in, as their cards say them: "site or container", "site, container or tray space". */
  function placesSaid(fig) {
    const words = [...new Set([...fig.spaces.values()].filter(x => !x.soil).map(x => placeWord(fig.eng, x.bed)))];
    return words.length > 1 ? `${words.slice(0, -1).join(', ')} or ${words[words.length - 1]}` : words[0] || 'place';
  }
  const dollars = n => n >= 100 ? money(n) : '$' + (Math.round(n * 10) / 10).toLocaleString('en-US');
  const TITLES = { revenue: 'Projected revenue', use: 'In use', for: 'Grown for' };
  /** The key for the lens in hand, drawn into the map's bar in place of the crops in the ground. */
  function legend(host) {
    const eng = App.state.engine, fig = figures(eng), list = [...fig.spaces.values()], places = list.filter(x => !x.soil);
    const parts = [];
    if (lens === 'revenue') {
      parts.push(scale('rev', fig.top.ft, dollars, 'per bed-foot'));
      if (places.length) parts.push(scale('rev', fig.top.place, dollars, `per ${placesSaid(fig)}`));
      parts.push(h('span.lens-scale', { dataset: { hook: 'lens-idle' } }, h('i.lens-step', { style: { background: 'var(--rev-idle)' } }), h('span', 'planted, no revenue'),
        list.some(x => x.use.personal) ? [h('i.lens-step.lens-dash'), h('span', 'personal use')] : null));
      // what the map adds up to, and beside it what grows where the map does not draw (the Forecast's figure is the two together)
      parts.push(h('span.lens-sum', { dataset: { hook: 'lens-total', total: fig.onMap.toFixed(2) } }, h('b', money(fig.onMap)), ' on the map',
        fig.off > 0.5 ? [' · ', h('b', money(fig.off)), ' more on the heated benches'] : null));
    } else if (lens === 'use') {
      const idle = list.filter(x => x.held <= 0).length, full = list.filter(x => x.held >= fig.season.days).length;
      const steps = ramp('use', 0);
      ['free all season', 'in use under 25%', '25 to 50%', '50 to 75%', '75% or more', 'all season'].forEach((t, k) => { steps[k].title = t; });
      parts.push(h('span.lens-scale', { dataset: { hook: 'lens-scale' } }, h('span.lens-unit', `${day(fig.season.from)} – ${day(fig.season.to)}`), h('small', '0%'), h('span.lens-ramp', steps), h('small', '100%')));
      parts.push(h('span.lens-sum', { dataset: { hook: 'lens-total', idle: String(idle) } }, h('b', plural(idle, 'space')), ' free all season'), h('span.lens-sum', h('b', num(full)), ' in use all season'));
    } else if (lens === 'for') {
      const count = k => num(list.filter(x => x.grown === k).length), both = list.some(x => x.grown === 'both');
      parts.push(h('span.lens-scale', { dataset: { hook: 'lens-scale' } }, h('i.lens-step', { style: { background: 'var(--for-sale)' } }), h('span', 'Sale'), h('b', count('sale')),
        h('i.lens-step', { style: { background: 'var(--for-personal)' } }), h('span', 'Personal use'), h('b', count('personal')),
        both ? [h('i.lens-step', { style: { background: 'var(--for-both)' } }), h('span', 'Sale and personal use (“Both” on the bed)'), h('b', count('both'))] : null));
    }
    clear(host).append(...parts, UI.help(null, null, () => helpRows(fig), { id: 'lensHelp', label: 'What the colours stand for', hook: 'lens-help', card: { hook: 'lens-help-card' } }));
    // the hint opens over the key, not under it: the key stands at the foot of the map
    const btn = host.querySelector('.help-btn');
    btn.addEventListener('click', () => {
      const box = $('lensHelpCard');
      if (!box) return;
      const r = btn.getBoundingClientRect(), hgt = Math.min(box.scrollHeight, r.top - 24);
      box.style.maxHeight = Math.round(hgt) + 'px'; box.style.top = Math.round(r.top - 6 - box.offsetHeight) + 'px';
    });
    return TITLES[lens] || '';
  }
  function helpRows(fig) {
    const estimates = ['Projected', 'Worked out from the yield and price estimates under Assumptions, not from what has sold.'];
    if (lens === 'revenue') return [
      ['Revenue', 'Each space’s projected revenue for the season, from the Forecast, divided by its length in feet. The deeper the blue, the more a foot of it earns.'],
      ['Towers, containers, benches', `Per ${placesSaid(fig)}, on a scale of their own: they have no bed-feet.`],
      ['Personal use', 'A planting grown for the farm’s own table earns nothing, as in the Forecast; one marked for sale earns, whatever its ground.'],
      ['Grey', 'Planted, no revenue: grown for personal use, grown for sale with no price set (Loose ends lists the prices to set), a cover crop, or in a month’s map a crop not yet picked. White is free ground.'],
      ['Dashed edge', 'Ground grown for personal use.'],
      ['On the map', `${money(fig.onMap)} of ${money(fig.all)} projected revenue${fig.off > 0.5 ? `; ${money(fig.off)} more is on the heated benches, which the map does not draw` : ''}.`],
      estimates];
    if (lens === 'use') return [
      ['In use', `The share of the season, ${day(fig.season.from)} to ${day(fig.season.to)}, on which a crop stands in the space. The palest ground stands idle: room for a crop.`],
      ['The season', 'From the first day of field planting to the first fall frost: the farm’s dates, under Season… on the ribbon.'],
      ['Turnover', 'Days a space is turning over between crops are not counted as in use.']];
    return [
      ['Grown for', 'Sale, or the farm’s own table. Set for a space or a whole garden in Edit layout; a planting can say otherwise on its own card.'],
      ['Personal use', 'Picked like any other crop, and counted as no revenue.'],
      ['Sale and personal use', 'Ground that holds plantings of both (“Both” written on the bed): its card says how many of each.']];
  }

  // ── the switch, and Year, under the map's tools ──
  let row = null;
  function segOf(onPick) {
    return h('div.seg.lens-seg', { role: 'group', 'aria-label': 'Colour by', dataset: { hook: 'lens-switch' } },
      LENSES.map(([key, label]) => h('button', { type: 'button', dataset: { lens: key, hook: 'lens-choice' }, 'aria-pressed': String(key === lens),
        title: { crop: 'Each space by what stands in it on the map’s date', revenue: 'Each space by its projected revenue for the season, per bed-foot', use: 'Each space by the share of the season it holds a crop', for: 'Each space by whom it is grown for: sale or personal use' }[key],
        onclick: () => onPick(key) }, label)));
  }
  function setLens(key) {
    if (!LENSES.some(([k]) => k === key) || key === lens) return;
    lens = key;
    try { root.localStorage.setItem(KEY, lens); } catch (_) { /* as above */ }
    for (const el of document.querySelectorAll('.lens-seg button')) el.setAttribute('aria-pressed', String(el.dataset.lens === lens));
    for (const el of document.querySelectorAll('.lens-line')) fillLine(el);
    root.LRFMap.repaint();
    if (year) drawYear();
  }

  // ── the year: twelve small maps ──
  let year = null, yearSize = null;
  function openYear() {
    if (year || !App.state.ready) return;
    const bar = h('div.year-head',
      h('div.year-lead', h('h2', { id: 'yearTitle' }), h('p.frame-figs.year-figs', { id: 'yearFigs', dataset: { hook: 'year-figs' } }), h('p.year-key', { id: 'yearKey', dataset: { hook: 'year-key' } })),
      h('div.year-acts', h('span.lens-label', { 'aria-hidden': 'true' }, 'Colour by'), segOf(setLens),
      h('button.btn', { type: 'button', id: 'yearDone', dataset: { hook: 'year-done' }, title: 'Back to the map (Esc)', onclick: closeYear }, 'Done')));
    year = h('section.year', { id: 'mapYear', role: 'dialog', 'aria-labelledby': 'yearTitle', dataset: { hook: 'year' } }, bar, h('div.year-grid', { id: 'yearGrid', role: 'list' }));
    // the year takes the window under the header: twelve maps need the room, and a press on any of them is the way back to the map
    year.style.setProperty('--year-top', Math.round(document.querySelector('header.top').getBoundingClientRect().bottom) + 'px');
    document.body.append(year);
    $('mapYearBtn').setAttribute('aria-pressed', 'true');
    yearSize = new ResizeObserver(() => layoutYear());
    yearSize.observe(year);
    drawYear();
    (year.querySelector('.year-month.now') || year.querySelector('.year-month'))?.focus({ preventScroll: true });
  }
  function closeYear() {
    if (!year) return;
    yearSize.disconnect(); yearSize = null;
    year.remove(); year = null;
    $('mapYearBtn').setAttribute('aria-pressed', 'false');
    $('mapYearBtn').focus({ preventScroll: true });
  }
  /** The farm's spaces as plain shapes, and the box that holds them all, in the map's own drawing space. */
  function shapes() {
    const ids = root.LRFMap.spaces(), out = [], box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    for (const id of ids) {
      const g = root.LRFMap.shapeOf(id);
      if (!g) continue;
      out.push(g);
      const r = g.rot * Math.PI / 180, c = Math.abs(Math.cos(r)), sn = Math.abs(Math.sin(r)), hw = (g.W * c + g.L * sn) / 2, hh = (g.W * sn + g.L * c) / 2;
      box.x0 = Math.min(box.x0, g.x - hw); box.x1 = Math.max(box.x1, g.x + hw); box.y0 = Math.min(box.y0, g.y - hh); box.y1 = Math.max(box.y1, g.y + hh);
    }
    const pad = Math.max(box.x1 - box.x0, box.y1 - box.y0) * 0.04;
    return { list: out, box: { x: box.x0 - pad, y: box.y0 - pad, w: box.x1 - box.x0 + 2 * pad, h: box.y1 - box.y0 + 2 * pad } };
  }
  /** A colour made deeper, as the map draws a crop being picked. */
  const deeper = (hex, k) => { const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || ''); return m ? '#' + [1, 2, 3].map(i => Math.round(parseInt(m[i], 16) * (1 - k)).toString(16).padStart(2, '0')).join('') : hex; };
  /** One space in one month's map: its ground, and in Crop what stands in it on the 15th, where it stands. */
  function smallSpace(eng, g, month, b) {
    // the fill goes in as a style: an attribute would not read the style sheet's scales (var(--rev-3))
    const x = month.spaces.get(g.id), base = (cls, fill) => g.round ? s('circle.' + cls, { r: g.W / 2, style: fill ? `fill:${fill}` : null }) : s('rect.' + cls, { x: -g.W / 2, y: -g.L / 2, width: g.W, height: g.L, style: fill ? `fill:${fill}` : null });
    const el = s('g.ys', { transform: `translate(${g.x} ${g.y}) rotate(${g.rot})`, dataset: { hook: 'year-bed', bed: g.id, empty: String(!x.here) } });
    if (lens !== 'crop') {
      const l = look(eng, b, lens, x);
      el.append(base('ys-ground', l.fill));
      el.dataset.fill = l.cls;
      return el;
    }
    el.append(base('ys-ground', null));
    const cap = eng.capOf(b) || 1, soil = eng.isSoilBed(b);
    let used = 0;
    for (const r of x.status.crops) {
      const fill = eng.pickingOn(r.planting, r, month.date) ? deeper(eng.cropColor(r.c), 0.3) : eng.cropColor(r.c);
      if (!soil || r.tw) { el.append(base('ys-crop', fill)); break; }
      const f = eng.footprint(r.planting, r) || { a0: used, a1: Math.min(cap, used + r.len), x0: 0, x1: 1 }, k = g.L / cap, a1 = Math.min(f.a1, cap);
      used = a1;
      if (a1 - f.a0 <= 0) continue;
      el.append(s('rect.ys-crop', { x: g.W * (f.x0 - 0.5), y: g.L / 2 - a1 * k, width: g.W * (f.x1 - f.x0), height: (a1 - f.a0) * k, fill }));
    }
    el.dataset.fill = x.here ? 'crop' : 'lens-empty';
    return el;
  }
  /** What a month comes to, under its map, in the lens in hand. */
  function monthSays(fig, mo) {
    const n = fig.spaces.size;
    if (lens === 'revenue') return [h('b', money(mo.revenue)), ' revenue'];
    if (lens === 'use') return [h('b', pct(n ? mo.planted / n : 0)), ' of spaces planted'];
    if (lens === 'for') return [h('b', num(mo.sale)), ' for sale', mo.personal ? [' · ', h('b', num(mo.personal)), ' personal use'] : null];
    return [h('b', num(mo.planted)), ` of ${num(n)} planted`];
  }
  function yearFigs(fig, list) {
    const n = fig.spaces.size, peak = list.reduce((a, mo) => (mo.planted > a.planted ? mo : a), list[0]), best = list.reduce((a, mo) => (mo.revenue > a.revenue ? mo : a), list[0]);
    const fig1 = (value, words) => h('span.fig', h('b', value), words ? ' ' + words : '');
    if (lens === 'revenue') return [fig1(money(fig.onMap), 'projected revenue on the map'), best.revenue > 0 ? fig1(`${UI.MONTHS[best.k]}, ${money(best.revenue)}`, 'best month') : null];
    if (lens === 'use') return [fig1(pct([...fig.spaces.values()].reduce((t, x) => t + x.share, 0) / (n || 1)), 'of the season in use, on average'), fig1(`${pct(n ? peak.planted / n : 0)}`, `planted in ${MONTHS_LONG[peak.k]}`)];
    if (lens === 'for') { const all = [...fig.spaces.values()], count = k => all.filter(x => x.grown === k).length; return [fig1(num(count('sale')), 'spaces for sale'), fig1(num(count('personal')), 'for personal use'), count('both') ? fig1(num(count('both')), 'for sale and personal use') : null]; }
    return [fig1(`${num(peak.planted)} of ${num(n)}`, `planted at the peak, ${MONTHS_LONG[peak.k]}`)];
  }
  /** The key of the small maps: their own scale in Revenue (a month earns a twelfth of a season, near enough), and what free ground looks like. */
  function yearKey(fig) {
    const swatch = (fill, words) => [h('i.lens-step', { style: { background: fill } }), h('span', words)];
    const empty = swatch('var(--lens-empty)', 'free');
    if (lens === 'revenue') {
      // towers, containers and benches on their own scale, as on the map's key
      const top = months(fig).top, places = [...fig.spaces.values()].some(x => !x.soil);
      return [scale('rev', top.ft, dollars, 'per bed-foot in the month'), places ? scale('rev', top.place, dollars, `per ${placesSaid(fig)} in the month`) : null, ...swatch('var(--rev-idle)', 'planted, no revenue'), ...empty].filter(Boolean);
    }
    if (lens === 'use') return [...swatch('var(--use-5)', 'planted on the 15th'), ...empty];
    if (lens === 'for') return [...swatch('var(--for-sale)', 'for sale'), ...swatch('var(--for-personal)', 'personal use'), ...swatch('var(--for-both)', 'sale and personal use'), ...empty];
    return [...swatch('var(--lens-empty)', 'free on the 15th · crops as the map draws them')];
  }
  function drawYear() {
    if (!year) return;
    const eng = App.state.engine, fig = figures(eng), list = months(fig).list, { list: all, box } = shapes(), photo = App.state.mapImageUrl, map = App.state.plan.map || {};
    const plates = [...$('mapPlates').children].map(el => el.cloneNode(false));
    const now = App.state.date.getMonth(), grid = clear($('yearGrid')), byId = new Map(all.map(g => [g.id, eng.bedOf(g.id)]));
    $('yearTitle').textContent = `${fig.year} by month`;
    clear($('yearFigs')).append(...yearFigs(fig, list).filter(Boolean));
    clear($('yearKey')).append(...yearKey(fig));
    year.dataset.lens = lens;
    for (const mo of list) {
      const svg = s('svg.year-map', { viewBox: `${box.x} ${box.y} ${box.w} ${box.h}`, preserveAspectRatio: 'xMidYMid meet', 'aria-hidden': 'true' },
        photo ? s('image', { href: photo, x: 0, y: 0, width: map.imgW || 2000, height: map.imgH || 1200, preserveAspectRatio: 'none' }) : null,
        s('g.year-plates', plates.map(el => el.cloneNode(false))),
        all.map(g => smallSpace(eng, g, mo, byId.get(g.id))));
      grid.append(h('button.year-month' + (mo.k === now ? '.now' : ''), { type: 'button', role: 'listitem', dataset: { hook: 'year-month', month: String(mo.k) },
        title: `Show the map on ${MONTHS_LONG[mo.k]} ${mo.date.getDate()}`, 'aria-label': `${MONTHS_LONG[mo.k]}: show the map on the 15th`,
        onclick: () => pickMonth(mo.k) },
        h(photo ? 'span.year-frame.on-photo' : 'span.year-frame', svg),
        h('span.year-cap', h('span.year-name', MONTHS_LONG[mo.k]), h('span.year-said', { dataset: { hook: 'year-said', revenue: mo.revenue.toFixed(2) } }, monthSays(fig, mo)))));
    }
    year.style.setProperty('--year-aspect', String(box.w / box.h));
    layoutYear();
  }
  /** As many columns as give each month's map the most room, the grid centred in what the map has. */
  function layoutYear() {
    if (!year) return;
    const grid = $('yearGrid'), head = year.querySelector('.year-head'), aspect = +year.style.getPropertyValue('--year-aspect') || 1.5;
    const W = year.clientWidth - 48, H = year.clientHeight - head.offsetHeight - 40, GAP = 16, CAP = 40;
    let best = { cols: 4, w: 0 };
    for (let cols = 1; cols <= 12; cols++) {
      const rows = Math.ceil(12 / cols), w = Math.min((W - GAP * (cols - 1)) / cols, ((H - GAP * (rows - 1)) / rows - CAP) * aspect);
      if (w > best.w + 0.5) best = { cols, w };
    }
    grid.style.setProperty('--year-cols', String(best.cols));
    const w = Math.max(120, Math.floor(best.w));
    grid.style.setProperty('--year-w', w + 'px');
    // the head stands over the grid, its ends in line with the grid's, on a desktop as wide as 3440
    year.style.setProperty('--year-span', (best.cols * w + GAP * (best.cols - 1) + 48) + 'px');
  }
  function pickMonth(k) {
    if (root.LRFMap.wholeSeason()) root.LRFMap.wholeSeason(false);
    App.setDate(new Date(App.planYear(), k, 15));
    closeYear();
  }

  function init() {
    // Colour by and Year are a row of their own under the map's tools: beside Whole season, Year pushed the tools onto the map's scale
    // at 1280 wide, and the row of 0.92 stays as it was. Year is drawn in the lens in hand, so it stands at the switch's end
    const yearBtn = h('button.tool-btn', { type: 'button', id: 'mapYearBtn', dataset: { hook: 'year-open' }, 'aria-pressed': 'false',
      title: 'The farm as twelve small maps, one a month, in the colours in hand', onclick: () => (year ? closeYear() : openYear()) }, 'Year');
    row = h('div.map-lens', { id: 'mapLens' }, h('span.lens-label', { 'aria-hidden': 'true' }, 'Colour by'), segOf(setLens), yearBtn);
    document.querySelector('.map-tools').after(row);
    // Escape closes the year and does nothing else: heard first (capture), so the page's own Escape does not also let go of what is picked
    root.addEventListener('keydown', e => { if (e.key === 'Escape' && year && !document.querySelector('dialog[open]')) { e.preventDefault(); e.stopImmediatePropagation(); closeYear(); } }, true);
    App.on('plan', () => { if (year) drawYear(); for (const el of document.querySelectorAll('.lens-line')) fillLine(el); });
    // anything asked for outside the year (Loose ends, a bed, a sheet, the header) closes it first, so what opens is there to see
    document.addEventListener('pointerdown', e => { if (year && !year.contains(e.target) && !e.target.closest('dialog, .hint, .menu-pop')) closeYear(); }, true);
    App.on('sel', () => { if (year && App.state.sel) closeYear(); });
    App.on('date', () => { if (year) for (const el of year.querySelectorAll('.year-month')) el.classList.toggle('now', +el.dataset.month === App.state.date.getMonth()); });
    App.on('view', () => { if (App.state.view !== 'map') closeYear(); for (const el of document.querySelectorAll('.lens-line')) fillLine(el); });
  }

  root.LRFMapLens = { init, lens: () => lens, set: setLens, look: b => look(App.state.engine, b), said: b => said(App.state.engine, b), bedLine, tip, legend,
    figures: () => figures(App.state.engine), months: () => months(figures(App.state.engine)), openYear, closeYear, yearOpen: () => !!year };
})(window);

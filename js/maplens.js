/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* What a space earns, and how much of the season it is in use: the figures behind two of the Map's questions (js/mapsay.js), and the same in words
 * on a space's card.
 *
 *   Revenue   the space's projected revenue for the season, in all and per bed-foot; towers, containers and benches per place. The figures are the
 *             forecast's own (LRFForecast.kept, the Forecast page's model): each planting's revenue in the year, added up by the space it stands
 *             in. Ground grown for personal use earns nothing.
 *   In use    the share of the farm's season (the first day of field planting to the first fall frost, the farm's dates) on which the space holds
 *             a crop (engine.cropsAt).
 *
 * Nothing here changes the plan: it reads the engine and the forecast.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, F = root.LRFForecast, FD = root.LRFFarmDates;
  const { h, clear, num } = UI;

  const money = UI.dollars;
  const cents = n => '$' + (Math.round(n * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const pct = share => `${Math.round(share * 100)}%`;
  const plural = (n, one, many) => `${num(n)} ${n === 1 ? one : many || one + 's'}`;
  /** A space's own word for one of its places: "site" on a tower, "container" in a group of crates or pots, "tray space" on a bench. */
  const placeWord = (eng, b) => eng.isTower(b) ? 'site' : eng.isCt(b) ? 'container' : 'tray space';

  // ── the figures, worked out once for an engine (a change to the plan makes a new engine) ──
  /** Every space on the Map: active, in an active garden, and not the shared heated benches. */
  const drawn = eng => eng.plan.beds.filter(b => b.active !== false && (eng.gardenOf(b) || {}).active !== false && !eng.isPool(b) && shown(eng, b));
  /** A space a part switched off in Features hides (#355): the Map does not draw it, and it is left out here too. */
  const shown = (eng, b) => { const v = App.shows(eng); return v.bed(b) && v.garden(eng.gardenOf(b)); };
  /** The farm's season: from the first day of field planting (the earlier of its two dates) to the first fall frost. */
  function seasonOf(eng, year) {
    const dates = FD.read(eng).dates, starts = [dates.firstCoolField, dates.firstWarmField].map(md => E.monthDayDate(year, md)).filter(E.validDate);
    let from = starts.length ? new Date(Math.min(...starts)) : new Date(year, 3, 15), to = eng.frostDates(year).first;
    if (!E.validDate(to) || to <= from) { from = new Date(year, 0, 1); to = new Date(year, 11, 31); }
    return { from, to, days: E.dayDiff(to, from) + 1 };
  }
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
    const entries = new Map();
    for (const x of m.rows.flatMap(row => row.plantings)) entries.set(x.p.bedId, [...(entries.get(x.p.bedId) || []), x]);
    const spaces = new Map();
    for (const b of drawn(eng)) {
      const own = entries.get(b.id) || [], revenue = own.reduce((n, x) => n + x.inYear * x.price, 0), cap = eng.capOf(b);
      let held = 0;
      for (let d = new Date(season.from), i = 0; i < season.days; i++, d = E.addDays(d, 1)) if (eng.cropsAt(b.id, d).length) held++;
      // a planting for sale that earns nothing: no price set for its crop (the forecast counts it at $0), or nothing to pick (a cover crop)
      const unpriced = [...new Set(own.filter(x => !x.personal && !(x.price > 0)).map(x => (eng.crop(x.p.cropId) || {}).name).filter(Boolean))];
      spaces.set(b.id, { soil: eng.isSoilBed(b), cap, revenue, per: cap > 0 ? revenue / cap : 0, free: season.days - held, share: held / season.days, unpriced, planted: eng.plantingsIn(b.id).some(p => eng.calc(p)), entries: own, ...grownFor(eng, b, F.useOfBed(eng, b)) });
    }
    const out = { year, season, spaces };
    KEPT.set(eng, out);
    return out;
  }
  /** A figure in words: "Revenue $412 · $18.70 per bed-foot", "In use 62% of the season · 71 days free". */
  function said(eng, b, which) {
    const fig = figures(eng), x = fig.spaces.get(b.id);
    if (!x) return '';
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
    return `In use ${pct(x.share)} of the season · ${plural(x.free, 'day')} free`;
  }

  /** The line at the head of a space's card, in the Map's question: hidden while that asks for neither figure, and said again as it changes. */
  function bedLine(b) {
    const el = h('p.lens-line', { dataset: { hook: 'lens-line', bed: b.id } });
    fill(el);
    return el;
  }
  function fill(el) {
    const eng = App.state.engine, b = eng.bedOf(el.dataset.bed), which = { money: 'revenue', use: 'use' }[root.LRFMapPage.ask()], text = b && which ? said(eng, b, which) : '', [lead, ...rest] = text.split(' · ');
    el.hidden = !text;
    clear(el).append(h('b', lead), rest.length ? h('span', ` · ${rest.join(' · ')}`) : '');
  }
  const asked = () => document.querySelectorAll('.lens-line').forEach(fill);

  root.LRFMapLens = { figures: () => figures(App.state.engine), said: (b, which) => said(App.state.engine, b, which), bedLine, asked };
})(window);

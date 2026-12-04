/* Little River Farm Planner — an opening, shown in place.
 *
 * An opening is ground that stands free before, after or between the crops planned in a bed. Clicked on the
 * timeline or in a bed's panel, it shows in the details panel with the crops whose whole cycle goes into it.
 * Pick one, check its dates, add it; or start a series from that day (js/series.js).
 *
 * Nothing is added until its button is pressed, and each addition is one step that can be undone.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, S = root.LRFSuccession, F = root.LRFForecast, Lib = root.LRFLibrary;
  const { h, clear, num, day, span, plainDays: plain } = UI;
  const $ = id => document.getElementById(id);
  const lower = c => String((c && c.name) || 'crop').toLowerCase();
  const O = { key: '', mine: true, pick: null, all: false };

  // ── what the plan is already picking, so an addition can be judged against it ──
  const forecast = eng => root.LRFHarvestView && eng === App.state.engine ? root.LRFHarvestView.model() : F.build(eng, { year: App.planYear() });
  function pickedShare(model) {
    const byCrop = new Map();
    for (const row of model.rows) { if (!byCrop.has(row.cropId)) byCrop.set(row.cropId, []); byCrop.get(row.cropId).push(row); }
    return (cropId, from, to) => {
      const rows = byCrop.get(cropId);
      if (!rows) return 0;
      let on = 0, all = 0;
      for (let i = model.index(from), end = model.index(to); i <= end; i++) { all++; if (i >= 0 && i < model.days && rows.some(r => r.days[i] > 1e-9)) on++; }
      return all ? on / all : 0;
    };
  }
  /** What fits an opening, as its panel lists it. `extra` is handed to LRFSuccession.fits ({ cropId } for one crop: the Openings list's filter). */
  const fitsIn = (eng, o, extra) => S.fits(eng, o, { mine: O.mine, covered: pickedShare(forecast(eng)), ...extra });

  // ───────────────────────────── an opening, in the details panel ─────────────────────────────
  const stat = (label, value) => h('div.stat', h('span', label), h('b', value));
  const labelFor = (o, crop) => `Plant ${lower(crop)} ${o.before ? 'before the ' + lower(o.before.r.c) : o.after ? 'after the ' + lower(o.after.r.c) : 'in open ground'}`;
  const find = (eng, sel) => S.openings(eng, { bedId: sel.bedId, empty: true }).find(o => o.id === sel.id) || null;
  /** What makes a crop fit, behind "?" beside "What fits" (DESIGN.md, rule 1). */
  const fitsHelp = () => UI.help(null, null, [['What fits', 'A crop that goes in whole, in season: its growing days, its harvest window and its turnover. A green edge: the plan has little or none of it then. Dashed: it would follow its own family. Marked “frost”: the first frost cuts its harvest; it is listed after the crops that fit whole.']], { label: 'What makes a crop fit', hook: 'fits-help', card: { hook: 'fits-help-card' } });
  /** The step "Add planting" takes: the crop as tried in the opening, as one planting, one step to undo. The Openings list's "Plant"
   *  takes it too, with { page: true }: the list answers it on its row, so no panel says it again (DESIGN.md, rule 3). */
  function plant(o, t, crop, options) {
    const p = { ...t.p, id: App.uid() };
    return App.addPlantings([p], labelFor(o, crop), options) ? p : null;
  }
  function addFit(o, t, crop) {
    const p = plant(o, t, crop);
    if (!p) return;
    O.pick = null;
    UI.toast(`${crop.name} → ${App.bedLabel(o.bed)} · ${day(t.r.field)}`, { label: 'Undo', run: App.undo });
    App.select({ type: 'planting', id: p.id });
  }
  /** One crop looked at closely in the opening: variety, day and length can be changed, and the schedule follows. */
  function review(o, redraw) {
    const eng = App.state.engine, crop = eng.crop(O.pick.cropId);
    if (!crop) return null;
    const t = S.tryCrop(eng, o, crop, { varietyId: O.pick.varietyId || undefined, date: O.pick.date || undefined, ft: O.pick.ft || undefined, id: 'opening-review' }), r = t.r;
    const set = change => { Object.assign(O.pick, change); redraw(); };
    const variety = h('select', { id: 'ahVariety', onchange: e => set({ varietyId: e.target.value, date: '' }) }, h('option', { value: '' }, 'No variety chosen'), eng.varietiesOf(crop.id).map(v => h('option', { value: v.id, selected: v.id === O.pick.varietyId }, v.name)));
    const dateIn = UI.dateTyped(h('input', { type: 'date', id: 'ahDate', value: t.p.date, min: E.d2s(o.from), max: E.d2s(o.to) }), v => set({ date: E.validDate(E.s2d(v)) ? v : '' }));   // typed: taken when the date is whole (UI.dateTyped)
    const ftIn = h('input', { type: 'number', id: 'ahFt', min: 1, max: o.length, step: 0.5, value: O.pick.ft || '', placeholder: `${num(o.length, 1)}`, onchange: e => { const n = +e.target.value; set({ ft: n > 0 && n < o.length ? n : '' }); } });
    const next = o.before ? `before the ${lower(o.before.r.c)}` : 'before this opening ends';
    const line = (label, value) => h('li', h('span', label), h('b', value));
    const sched = t.ok ? h('ol.schedule', { id: 'ahSched' },
      r.sow ? line('Sow in the nursery', day(r.sow)) : null,
      line(r.c.method === 'TP' ? 'Transplant' : 'Sow', day(r.field)),
      line('Harvest', r.harvestDays > 0 ? span(r.first, r.last) : 'none'),
      line('Ground free again', day(E.addDays(t.through, 1))),
      line('Days to spare', t.spare ? `${num(t.spare)} ${next}` : `none ${next}`),
      t.units > 0 ? line('About', F.amount(t.units, t.unit, F.groupOf(crop, t.unit, (App.state.plan.lrfNext || {}).groups))) : null,
      E.d2s(t.latest) !== t.p.date ? line('Could go in as late as', day(t.latest)) : null)
      : h('p.ah-why', { id: 'ahWhy' }, t.why);
    // a frost date is a note, never a stop: one quiet line under the schedule (#100)
    const frost = t.ok && t.frost ? h('p.help.ah-frost', { id: 'ahFrost', dataset: { hook: 'opening-frost' } }, plain(t.frost)) : null;
    return h('section.insp-section.form.ah-review', { id: 'ahReview' },
      h('h3', `${crop.name} here`),
      h('label.field', h('span', 'Variety'), variety),
      h('div.field-pair', h('label.field', h('span', r && r.c.method === 'TP' ? 'Transplant date' : 'Sowing date'), dateIn), h('label.field', h('span', 'Length (ft)'), ftIn)),
      sched, frost,
      t.ok && t.rotation ? h('p.help', `${crop.name} would follow ${lower(o.after.r.c)} here, the same family (${t.family}).`) : null,
      h('div.ah-actions', h('button.btn.primary', { type: 'button', id: 'ahAdd', disabled: !t.ok, onclick: () => addFit(o, t, crop) }, 'Add planting'), h('button.btn', { type: 'button', onclick: () => { O.pick = null; redraw(); } }, 'Cancel')),
      t.ok ? h('button.btn.quiet.small', { type: 'button', id: 'ahSeries', dataset: { hook: 'opening-succession' }, title: `A succession of ${lower(crop)}, one whole bed every so many days, the first planted on this day, in ${o.garden.name}: opens the Successions page`, onclick: () => App.openAhead({ mode: 'succession', cropId: crop.id, varietyId: O.pick.varietyId || undefined, from: t.p.date, gardenId: o.garden.id }) }, `Or plan a succession of ${lower(crop)} from this day…`) : null);
  }
  /**
   * Draw the opening that is selected into the details panel. False when it is no longer there (something was planted
   * in it, or the plan changed), so the panel can show the bed instead.
   */
  function opening(host, sel, redraw) {
    const eng = App.state.engine, o = find(eng, sel);
    if (!o) return false;
    if (O.key !== o.id) Object.assign(O, { key: o.id, pick: null, all: false });
    const fits = fitsIn(eng, o), shown = O.all ? fits : fits.slice(0, 8);
    const frostMark = t => t.r.frostCut ? `frost: ${num(t.r.harvestDays)} of ${num(t.r.frostCut.plannedDays)} days` : 'frost';
    const chips = shown.map(t => h('button.ah-fit' + (t.rotation ? '.rot' : t.covered != null && t.covered < 0.25 ? '.gap' : ''), { type: 'button', 'aria-pressed': String(!!(O.pick && O.pick.cropId === t.crop.id)), style: { '--crop': eng.cropColor(t.crop) }, dataset: { crop: t.crop.id, ...(t.frost ? { hook: 'fit-frost' } : {}) },
      title: `${t.crop.name}: in ${day(t.r.field)}, harvest ${span(t.r.first, t.r.last)}${t.rotation ? '. Follows its own family here.' : t.covered != null && t.covered < 0.25 ? '. The plan has little or none of it then.' : ''}${t.frost ? ` ${plain(t.frost)}` : ''}`,
      onclick: () => { O.pick = O.pick && O.pick.cropId === t.crop.id ? null : { cropId: t.crop.id, varietyId: '', date: '', ft: '' }; redraw(); } },
      h('i'), t.crop.name, h('small', `harvest ${day(t.r.first)}`), t.frost ? h('small.ah-frost', { dataset: { hook: 'fit-frost-mark' } }, frostMark(t)) : null));
    const around = [o.after ? ['After', o.after, x => `ground clear ${day(E.addDays(eng.occupancyThrough(x.p, x.r), 1))}`] : null, o.before ? ['Before', o.before, x => `goes in ${day(eng.occupancyFrom(x.p, x.r))}`] : null].filter(Boolean);
    UI.add(host,
      // the way back to the bed, at the head where a way back is looked for: from the bed's card it is that card again (his, Nov 19)
      h('header.insp-head', h('button.link.insp-back', { type: 'button', id: 'ahToBed', title: 'Back to the bed', dataset: { hook: 'opening-back' },
          onclick: () => (sel.fromBedSeason && root.LRFCard ? root.LRFCard.backToBed(o.bed.id) : App.select({ type: 'bed', id: o.bed.id })) }, h('span', { 'aria-hidden': 'true' }, '‹'), App.bedLabel(o.bed)),
        h('p.eyebrow', 'Opening'), h('h2', { id: 'ahTitle' }, span(o.from, o.to)),
        h('button.icon-btn.close', { type: 'button', 'aria-label': 'Close', onclick: () => App.select(null) }, '×')),
      h('div.stats', { id: 'ahFigures' }, stat('Days open', num(o.days)), stat(o.whole ? 'Whole bed (ft)' : `Feet of ${num(o.cap, 1)}`, num(o.length, 1))),
      h('section.insp-section', h('h3', 'It comes'), around.length
        ? h('ul.ah-around', around.map(([word, x, when]) => h('li', h('span', `${word} ${lower(x.r.c)}${x.r.c.vname ? ' · ' + x.r.c.vname : ''}`), h('b', when(x)))))
        : h('p.note', o.rests ? 'Until the bed rests.' : 'Nothing else is planned here.')),
      h('section.insp-section', { id: 'ahFits' }, h('div.sec-head', h('h3', fits.length ? `What fits · ${num(fits.length)}` : 'What fits'), fits.length ? fitsHelp() : null),
        fits.length ? h('div.ah-fits', chips, fits.length > shown.length ? h('button.ah-more', { type: 'button', id: 'ahMore', onclick: () => { O.all = true; redraw(); } }, `+${num(fits.length - shown.length)} more`) : null)
          : h('p.note', { id: 'ahNone' }, O.mine ? 'Too short for anything on your crop list.' : 'Too short for any crop in the library.'),
        h('label.ah-check', h('input', { type: 'checkbox', id: 'ahMine', checked: !O.mine, onchange: e => { O.mine = !e.target.checked; O.pick = null; redraw(); } }), h('span', 'Offer crops I do not grow yet')),
        null),
      O.pick && O.pick.cropId ? review(o, redraw) : null);
    // shown from the Openings list (js/openings.js), the way back is to the list, where he left it, in the same place
    const back = sel.fromOpenings && root.LRFOpenings ? host.querySelector('#ahToBed') : null;
    if (back) back.replaceWith(h('button.link.insp-back', { type: 'button', id: 'ahToBed', title: 'Back to the list of openings, where it was left', dataset: { hook: 'opening-back' },
      onclick: () => root.LRFOpenings.open() }, h('span', { 'aria-hidden': 'true' }, '‹'), 'Openings'));
    return true;
  }

  function init() { /* nothing to wire: an opening is drawn by the details panel, when one is selected */ }
  root.LRFAhead = { init, opening, fitsIn, plant, labelFor, state: { O } };
})(window);

/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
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
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, S = root.LRFSuccession, F = root.LRFForecast;
  const { h, num, day, span, plainDays: plain } = UI;
  const lower = c => String((c && c.name) || 'crop').toLowerCase();
  const O = { key: '', mine: true, pick: null, all: false };

  /** What is picked in an opening, kept here alone: for its panel, the crop card and the Openings list. No pick: null. */
  const pickIn = (id, pick) => Object.assign(O, { key: id, pick: pick ? { varietyId: '', date: '', ft: '', sizing: null, ...pick } : null, all: false });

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
  /** What fits an opening, as its panel lists it, each crop on the first day it can still be sown for. `extra` is handed to LRFSuccession.fits ({ cropId } for one crop: the Openings list's filter). */
  const fitsIn = (eng, o, extra) => S.fits(eng, o, { mine: O.mine, today: App.today(), covered: pickedShare(forecast(eng)), ...extra });
  /** Has the grower a crop on the list yet? Without one nothing can fit, and that says nothing of the bed. */
  const hasCrops = eng => S.candidates(eng, true).length > 0;
  /** From an open bed to the Map's list of crops, for that bed: there a crop the grower has never grown is found by its name. */
  function chooseCrop(bed) {
    App.setView('map');
    root.LRFMapPage.crops(bed.id);
  }
  /** The crop picked in an opening (O.pick), tried there: on the day the grower typed, else on the first day it can still be sown for. */
  function tryPick(eng, o, crop, id) {
    const { varietyId, date, ft } = O.pick, more = { ft: ft || undefined, id };
    return date ? S.tryCrop(eng, o, crop, { ...more, varietyId: varietyId || undefined, date }) : S.offerDay(eng, o, crop, varietyId || undefined, App.today(), more);
  }
  /** A day typed for plants the grower has already is taken, and it is said that their seed was due before today. '' where it wasn't. */
  function seedGone(t) {
    const due = t.ok && S.seedGone(t.r, App.today());
    return due ? `Its seed was due ${day(due)}: only with plants you have.` : '';
  }
  /** Best feasible date in an opening for one crop and Forecast period (LRFSuccession.fitForPeriod). */
  const fitForPeriod = (eng, o, crop, extra) => S.fitForPeriod(eng, o, crop, { covered: pickedShare(forecast(eng)), ...extra });

  // ───────────────────────────── an opening, in the details panel ─────────────────────────────
  const stat = (label, value) => h('div.stat', h('span', UI.units(label)), h('b', value));
  const labelFor = (o, crop) => `Plant ${lower(crop)} ${o.before ? 'before the ' + lower(o.before.r.c) : o.after ? 'after the ' + lower(o.after.r.c) : 'in open ground'}`;
  const find = (eng, sel) => S.openings(eng, { bedId: sel.bedId, empty: true }).find(o => o.id === sel.id) || null;
  /** What makes a crop fit, behind "?" beside "What fits" (DESIGN.md, rule 1). */
  const fitsHelp = () => UI.help(null, null, [['What fits', 'A crop that goes in whole, in season: its growing days, its harvest window and its turnover. A green edge: the plan has little or none of it then. Dashed: it would follow its own family. Marked “frost”: the first frost cuts its harvest; it is listed after the crops that fit whole.']], { label: 'What makes a crop fit', hook: 'fits-help', card: { hook: 'fits-help-card' } });
  /** What a crop that fits comes with, in a line: its days, whether it follows its own family or the plan has little of it then, and the frost. */
  const fitSaid = t => `${t.crop.name}: in ${day(t.r.field)}, harvest ${span(t.r.first, t.r.last)}${t.rotation ? '. Follows its own family here.' : t.covered != null && t.covered < 0.25 ? '. The plan has little or none of it then.' : ''}${t.frost ? ` ${plain(t.frost)}` : ''}`;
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
  const groupOf = (crop, unit) => F.groupOf(crop, unit, (App.state.plan && App.state.plan.lrfNext && App.state.plan.lrfNext.groups) || null);
  const unitAmt = (n, crop, unit) => F.amount(n, unit, groupOf(crop, unit));
  const seedFmt = (n, seedUnit) => `${num(n)} ${seedUnit || 'seeds'}`;
  const fmtFt = n => `${num(n, 1)} ft`;

  /**
   * Inline radio comparison of Meet demand, Meet demand plus buffer, and Fill the bed (#750).
   * Shared by the Opening review panel (js/ahead.js) and Successions draft view (js/successions.js).
   * Never adds a planting on its own: selecting a radio only notifies `onPick(opt)`.
   */
  function sizeChoices(res, config = {}) {
    if (!res || !res.ok) {
      const msg = (res && res.error) || 'Could not compare planting lengths.';
      return h('p.ah-size-err', { role: 'status', dataset: { hook: 'size-error', unsupported: res && res.unsupported ? '1' : '' } }, msg);
    }
    const name = config.name || 'ahSizeOpt';
    const selected = config.selected || '';
    const crop = res.crop;
    const unit = res.unit;
    const onPick = config.onPick || (() => {});
    const showHave = res.weeks.some(w => w.haveRaw > 1e-9);
    const items = res.options.map(opt => {
      const selectable = !!(opt.feasible && opt.needed && opt.p);
      const isPicked = selectable && selected === opt.id;
      const title = opt.id === 'buffer' && res.margin > 0
        ? `${opt.label} (+${num(res.margin, 1)}%)`
        : opt.label;
      const headRight = !opt.feasible
        ? 'No feasible fit'
        : !opt.needed
          ? 'No extra planting needed'
          : `${fmtFt(opt.ft)} · ${fmtFt(opt.feetLeft)} left`;
      const dates = [];
      if (opt.sow) {
        dates.push(App.nurseryWord(`Nursery sow ${day(opt.sow)}`));
      }
      if (opt.date) {
        const plantVerb = opt.r && opt.r.c && opt.r.c.method === 'TP' ? 'Transplant' : 'Sow';
        dates.push(`${plantVerb} ${day(E.s2d(opt.date))}`);
      }
      if (opt.through && opt.through !== Infinity) {
        dates.push(`Free ${day(E.addDays(opt.through, 1))}`);
      }
      const contribParts = [];
      if (opt.feasible) {
        const weeklyLabel = res.weeks.length > 1 ? 'Avg adds' : 'Adds';
        contribParts.push(`${weeklyLabel} ${unitAmt(opt.weeklyMarketable, crop, unit)}/wk`);
        if (showHave) {
          contribParts.push(`${unitAmt(opt.haveMarketable, crop, unit)} in plan`);
          contribParts.push(`${unitAmt(opt.totalMarketable, crop, unit)} total`);
        }
        if (opt.needed) {
          contribParts.push(seedFmt(opt.seeds, opt.seedUnit));
        }
      }
      let balanceText = '';
      let balanceCls = '.ok';
      if (!opt.feasible) {
        balanceText = App.nurseryWord(opt.why) || 'Does not meet the target in this bed.';
        balanceCls = '.warn';
      } else if (!opt.needed) {
        balanceText = App.nurseryWord(opt.why) || 'Existing plantings already cover this weekly target.';
      } else if (opt.shortfall > 1e-9) {
        balanceText = `Short by ${unitAmt(opt.shortfall, crop, unit)}`;
        balanceCls = '.warn';
      } else if (opt.excess > 1e-9) {
        balanceText = `+${unitAmt(opt.excess, crop, unit)} over target`;
      } else {
        balanceText = 'Matches target';
      }
      const multiWeeks = opt.weeks && opt.weeks.length > 1
        ? h('ul.ah-size-weeks', { dataset: { hook: 'size-option-weeks', option: opt.id } },
          opt.weeks.map(w => {
            const label = w.days < 7 ? span(w.from, w.to) : `Week of ${day(w.start)}`;
            const hasGap = w.gap > 1e-9;
            const status = hasGap
              ? `short by ${unitAmt(w.gap, crop, unit)}`
              : `meets ${unitAmt(w.baseTarget, crop, unit)}`;
            return h('li' + (hasGap ? '.gap' : ''), { dataset: { hook: hasGap ? 'size-week-gap' : 'size-week-ok', week: w.key, gap: String(w.gap) } },
              `${label}: adds ${unitAmt(w.addMarketable, crop, unit)}${w.haveRaw > 1e-9 ? ` (${unitAmt(w.totalMarketable, crop, unit)} total)` : ''} · ${status}`);
          }))
        : null;
      const warnList = opt.warnings && opt.warnings.length
        ? h('ul.ah-size-warns', { dataset: { hook: 'size-warnings', option: opt.id } },
          opt.warnings.map(w => h('li.' + w.severity, { dataset: { hook: 'size-warning', kind: w.kind } }, plain(App.nurseryWord(w.text)))))
        : null;
      const radio = h('input', {
        type: 'radio',
        name,
        value: opt.id,
        checked: isPicked,
        disabled: !selectable,
        dataset: { hook: 'size-option-radio', option: opt.id },
        onchange: () => {
          if (selectable) {
            onPick(opt);
          }
        },
      });
      return h('label.ah-size-opt' + (isPicked ? '.sel' : '') + (!selectable ? '.off' : ''),
        { dataset: { hook: 'size-option', option: opt.id, feasible: String(!!opt.feasible), ft: opt.ft != null ? String(opt.ft) : '' } },
        h('div.ah-size-opt-head',
          h('span.ah-size-opt-title', radio, h('b', title)),
          h('span.ah-size-opt-len', { dataset: { hook: 'size-option-len' } }, headRight)),
        dates.length && opt.needed ? h('p.ah-size-meta', { dataset: { hook: 'size-option-dates' } }, dates.join(' · ')) : null,
        contribParts.length ? h('p.ah-size-meta', { dataset: { hook: 'size-option-figs' } }, contribParts.join(' · ')) : null,
        h('p.ah-size-bal' + balanceCls, { dataset: { hook: 'size-option-balance' } }, balanceText),
        multiWeeks,
        warnList);
    });
    return h('fieldset.ah-size-opts', { dataset: { hook: 'size-options' } },
      h('legend', 'Compare planting lengths'),
      items);
  }

  /**
   * One crop looked at closely in the opening: variety, day and length can be changed, and the schedule follows. `hosted`: in the
   * crop card, which has its own name, notes and Plant button (js/cropcard.js), so the form leaves those out.
   */
  function review(o, redraw, { hosted } = {}) {
    const eng = App.state.engine, crop = eng.crop(O.pick.cropId);
    if (!crop) return null;
    const t = tryPick(eng, o, crop, 'opening-review'), r = t.r, gone = seedGone(t);
    const set = change => {
      if (O.pick.sizing) {
        O.pick.sizing.pick = '';
      }
      Object.assign(O.pick, change);
      redraw();
    };
    const variety = h('select', { id: 'ahVariety', onchange: e => set({ varietyId: e.target.value, date: '' }) }, h('option', { value: '' }, 'No variety chosen'), eng.varietiesOf(crop.id).map(v => h('option', { value: v.id, selected: v.id === O.pick.varietyId }, v.name)));
    const dateIn = UI.dateTyped(h('input', { type: 'date', id: 'ahDate', value: t.p.date, min: E.d2s(o.from), max: E.d2s(o.to) }), v => set({ date: E.validDate(E.s2d(v)) ? v : '' }));   // typed: taken when the date is whole (UI.dateTyped)
    const ftIn = h('input', { type: 'number', id: 'ahFt', min: 1, max: o.length, step: 0.5, value: O.pick.ft || '', placeholder: `${num(o.length, 1)}`, onchange: e => { const n = +e.target.value; set({ ft: n > 0 && n < o.length ? n : '' }); } });
    const next = o.before ? `before the ${lower(o.before.r.c)}` : 'before this opening ends';
    const line = (label, value) => h('li', h('span', label), h('b', value));
    const sched = t.ok ? h('ol.schedule', { id: 'ahSched' },
      r.sow ? line(App.nurseryWord('Sow in the nursery'), day(r.sow)) : null,
      line(r.c.method === 'TP' ? 'Transplant' : 'Sow', day(r.field)),
      line('Harvest', r.harvestDays > 0 ? span(r.first, r.last) : 'none'),
      line('Ground free again', day(E.addDays(t.through, 1))),
      line('Days to spare', t.spare ? `${num(t.spare)} ${next}` : `none ${next}`),
      t.units > 0 ? line('About', F.amount(t.units, t.unit, F.groupOf(crop, t.unit, (App.state.plan.lrfNext || {}).groups))) : null,
      E.d2s(t.latest) !== t.p.date ? line('Could go in as late as', day(t.latest)) : null)
      : h('p.ah-why', { id: 'ahWhy' }, App.nurseryWord(t.why));
    // a frost date is a note, never a stop: one quiet line under the schedule (#100)
    const frost = t.ok && t.frost ? h('p.help.ah-frost', { id: 'ahFrost', dataset: { hook: 'opening-frost' } }, plain(t.frost)) : null;
    const summer = t.ok && t.summer ? h('p.help.ah-frost', { id: 'ahSummer', dataset: { hook: 'opening-summer' }, style: { color: 'var(--warn)' } }, t.summer) : null;
    const sz = O.pick.sizing;
    const openSizing = () => {
      if (O.pick.sizing && O.pick.sizing.open) {
        O.pick.sizing.open = false;
        redraw();
        return;
      }
      const firstPick = r && E.validDate(r.first) ? r.first : o.from;
      const mon = F.monday(firstPick);
      const sun = E.addDays(mon, 6);
      const unitNow = (t && t.unit) || eng.unitOf(crop, O.pick.varietyId ? eng.variety(O.pick.varietyId) : undefined);
      const weeksInHarvest = r && r.harvestDays > 0 ? Math.max(1, r.harvestDays / 7) : 1;
      const estWeekly = t && t.units > 0 ? F.sendShown(t.units / weeksInHarvest, unitNow) : 10;
      const defaultWant = estWeekly >= 2 ? Math.max(1, Math.floor(estWeekly / 2)) : 1;
      O.pick.sizing = O.pick.sizing || {
        open: true,
        want: String(defaultWant),
        margin: '20',
        from: E.d2s(mon),
        to: E.d2s(sun),
        targetMode: 'total',
        pick: '',
      };
      O.pick.sizing.open = true;
      redraw();
    };
    const sizeToggle = eng.isSoilBed(o.bed)
      ? h('button.btn.quiet.small.ah-size-toggle', {
        type: 'button',
        id: 'ahSizeToggle',
        'aria-expanded': String(!!(sz && sz.open)),
        'aria-controls': 'ahSizePanel',
        dataset: { hook: 'opening-size-toggle' },
        onclick: openSizing,
      }, sz && sz.open ? 'Hide weekly target sizing' : 'Size to a weekly target…')
      : null;
    let sizePanel = null;
    if (sz && sz.open) {
      const setSz = change => {
        Object.assign(sz, change);
        redraw();
      };
      const unitNow = (t && t.unit) || eng.unitOf(crop, O.pick.varietyId ? eng.variety(O.pick.varietyId) : undefined);
      const unitWordNow = F.unitWord(2, unitNow, groupOf(crop, unitNow)) || unitNow || 'units';
      const sized = S.sizeBedOptions(eng, {
        opening: o,
        cropId: crop.id,
        varietyId: O.pick.varietyId || undefined,
        date: O.pick.date || undefined,
        notBefore: t.p.date,
        from: sz.from,
        to: sz.to,
        want: +sz.want,
        margin: sz.margin === '' ? 0 : +sz.margin,
        targetMode: sz.targetMode,
        stock: App.stockNow ? App.stockNow() : null,
        today: App.today ? App.today() : null,
      });
      const hasExisting = sized.ok && sized.weeks.some(w => w.haveRaw > 1e-9);
      const wantIn = h('input', {
        type: 'number',
        id: 'ahTargetWant',
        min: 0,
        step: 'any',
        inputmode: 'decimal',
        value: sz.want,
        dataset: { hook: 'opening-size-want' },
        onchange: e => setSz({ want: e.target.value, pick: '' }),
      });
      const marginIn = h('input', {
        type: 'number',
        id: 'ahTargetMargin',
        min: 0,
        max: 1000,
        step: 1,
        inputmode: 'numeric',
        value: sz.margin,
        dataset: { hook: 'opening-size-margin' },
        onchange: e => setSz({ margin: e.target.value, pick: '' }),
      });
      const fromIn = UI.dateTyped(h('input', {
        type: 'date',
        id: 'ahTargetFrom',
        value: sz.from,
        dataset: { hook: 'opening-size-from' },
      }), v => {
        if (!E.validDate(E.s2d(v))) return;
        const d = E.s2d(v);
        const curTo = E.s2d(sz.to);
        const nextTo = !E.validDate(curTo) || curTo < d ? E.d2s(E.addDays(F.monday(d), 6)) : sz.to;
        setSz({ from: v, to: nextTo, pick: '' });
      });
      const toIn = UI.dateTyped(h('input', {
        type: 'date',
        id: 'ahTargetTo',
        value: sz.to,
        dataset: { hook: 'opening-size-to' },
      }), v => {
        if (E.validDate(E.s2d(v))) {
          setSz({ to: v, pick: '' });
        }
      });
      const modeToggle = hasExisting
        ? h('label.ah-check.ah-size-mode',
          h('input', {
            type: 'checkbox',
            id: 'ahTargetCountHave',
            checked: sz.targetMode === 'total',
            dataset: { hook: 'opening-size-mode' },
            onchange: e => setSz({ targetMode: e.target.checked ? 'total' : 'additional', pick: '' }),
          }),
          h('span', 'Count supply already in the plan toward this target'))
        : null;
      const choicesEl = sizeChoices(sized, {
        name: 'ahSizeOpt',
        selected: sz.pick,
        onPick: opt => {
          sz.pick = opt.id;
          O.pick.date = opt.date;
          O.pick.ft = opt.ft < o.length - 1e-6 ? opt.ft : '';
          redraw();
        },
      });
      sizePanel = h('div.ah-size-panel', { id: 'ahSizePanel', dataset: { hook: 'opening-size-panel' } },
        h('div.field-pair',
          h('label.field', h('span', `Weekly target (${unitWordNow})`), wantIn),
          h('label.field', h('span', 'Buffer (%)'), marginIn)),
        h('div.field-pair',
          h('label.field', h('span', 'Target week from'), fromIn),
          h('label.field', h('span', 'Through'), toIn)),
        modeToggle,
        choicesEl,
        h('p.help.ah-size-note', 'Choosing an option fills the length above. Nothing is added until you press ' + (hosted ? 'Plant.' : 'Add planting.')));
    }
    return h('section.insp-section.form.ah-review', { id: 'ahReview' },
      hosted ? null : h('h3', `${crop.name} here`),
      h('label.field', h('span', 'Variety'), variety),
      h('div.field-pair', h('label.field', h('span', r && r.c.method === 'TP' ? 'Transplant date' : 'Sowing date'), dateIn), h('label.field', h('span', UI.units('Length (ft)')), ftIn)),
      sched, hosted ? null : [gone ? h('p.help', { dataset: { hook: 'opening-gone' } }, gone) : null, frost, summer],
      t.ok && t.rotation ? h('p.help', `${crop.name} would follow ${lower(o.after.r.c)} here, the same family (${t.family}).`) : null,
      sizeToggle, sizePanel,
      hosted ? null : h('div.ah-actions', h('button.btn.primary', { type: 'button', id: 'ahAdd', disabled: !t.ok, onclick: () => addFit(o, t, crop) }, 'Add planting'), h('button.btn', { type: 'button', onclick: () => { O.pick = null; redraw(); } }, 'Cancel')),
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
      title: fitSaid(t),
      onclick: () => { O.pick = O.pick && O.pick.cropId === t.crop.id ? null : { cropId: t.crop.id, varietyId: '', date: '', ft: '', sizing: null }; redraw(); } },
      h('i'), t.crop.name, h('small', `harvest ${day(t.r.first)}`), t.frost ? h('small.ah-frost', { dataset: { hook: 'fit-frost-mark' } }, frostMark(t)) : null));
    const around = [o.after ? ['After', o.after, x => `ground clear ${day(E.addDays(eng.occupancyThrough(x.p, x.r), 1))}`] : null, o.before ? ['Before', o.before, x => `goes in ${day(eng.occupancyFrom(x.p, x.r))}`] : null].filter(Boolean);
    UI.add(host,
      // the way back to the bed, at the head where a way back is looked for: from the bed's card it is that card again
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
          : h('p.note', { id: 'ahNone' }, !O.mine ? 'No crop in the library fits here.' : hasCrops(eng) ? 'Nothing on your crop list fits here.' : 'No crop on your list yet. Tick the box to see what fits.'),
        h('label.ah-check', h('input', { type: 'checkbox', id: 'ahMine', checked: !O.mine, onchange: e => { O.mine = !e.target.checked; O.pick = null; redraw(); } }), h('span', 'Offer crops I do not grow yet')),
        null),
      O.pick && O.pick.cropId ? review(o, redraw) : null);
    // shown from the Openings list (js/openings.js), the way back is to the list, where the grower left it, in the same place
    const back = sel.fromOpenings && root.LRFOpenings ? host.querySelector('#ahToBed') : null;
    if (back) back.replaceWith(h('button.link.insp-back', { type: 'button', id: 'ahToBed', title: 'Back to the list of openings, where it was left', dataset: { hook: 'opening-back' },
      onclick: () => root.LRFOpenings.open() }, h('span', { 'aria-hidden': 'true' }, '‹'), 'Openings'));
    return true;
  }

  function init() { /* nothing to wire: an opening is drawn by the details panel, when one is selected */ }
  root.LRFAhead = { init, opening, review, pickIn, hasCrops, chooseCrop, tryPick, seedGone, fitSaid, fitsIn, fitForPeriod, plant, labelFor, sizeChoices, state: { O } };
})(window);

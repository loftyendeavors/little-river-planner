/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The crops that run out: every crop with weeks of none still to come, and the open bed that fills them. Which crops these are is known at once
 * (js/succession.js, emptyWeeks); which bed fits, and the last day to sow it, takes longer (fillGaps), so it is worked out a little at a time
 * while a page that shows it is open, and kept with the plan's engine and the day. The Forecast and Today read the same answer.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, E = root.LRFEngine, F = root.LRFForecast, S = root.LRFSuccession;
  const SLICE = 10;   // ms: a press is never kept waiting longer
  const answers = new WeakMap(), readers = new Map();   // readers: the page (App.state.view) and what draws it again once the beds are known
  let last = null;    // the answer before this one, for a page that would rather show it than nothing for the moment the beds take

  /** What is grown to sell, as the Forecast counts it. */
  function model() {
    const eng = App.seenEngine(), all = F.kept(eng, { year: App.planYear() });
    return all.personal ? F.kept(eng, { year: App.planYear(), use: 'commercial' }) : all;   // nothing is marked for personal use: the two are one
  }
  const same = (a, b) => a.row.key === b.row.key && +a.from === +b.from && +a.to === +b.to;
  /** The answer as far as it is known: { rows: Map of a row's key to its gaps, work }. work is null once the beds are known. A gap is { row, from, to, weeks, offer, why, was }; was: the offer it had before the plan changed. */
  function now(redraw) {
    readers.set(App.state.view, redraw);
    const eng = App.seenEngine(), today = App.today();
    let kept = answers.get(eng);
    if (!kept || kept.today !== today) {
      const m = model(), again = new Set(S.candidates(eng, false)), rows = new Map(), before = last ? [...last.rows.values()].flat() : [];
      for (const row of m.rows) {
        if (row.group === 'micro' || !(row.total > 1e-9) || !again.has(eng.crop(row.cropId))) continue;
        const gaps = S.emptyWeeks(eng, m, row).filter(g => E.d2s(g.to) >= today && !S.gapHidden(eng.plan, row, g)).map(g => ({ ...g, row, offer: null, why: null }));
        for (const g of gaps) g.was = before.find(x => same(x, g))?.offer || null;
        if (gaps.length) rows.set(row.key, gaps);
      }
      answers.set(eng, kept = { eng, today, rows, work: rows.size ? S.fillGaps(eng, { use: 'commercial', today, model: m }) : null, busy: false });
    }
    if (kept.work && !kept.busy) later(kept);
    return kept;
  }
  function later(kept) {
    kept.busy = true;
    setTimeout(workOn, 0, kept);
  }
  function workOn(kept) {
    kept.busy = false;
    if (!readers.has(App.state.view) || App.seenEngine() !== kept.eng) return;   // taken up again when a page that shows it is next drawn
    const until = performance.now() + SLICE;
    let step;
    do step = kept.work.next(); while (!step.done && performance.now() < until);
    if (!step.done) {
      later(kept);
      return;
    }
    kept.work = null;
    const rows = new Map();
    for (const g of step.value.gaps) if (kept.rows.has(g.row.key) && !g.hidden && E.d2s(g.to) >= kept.today) rows.set(g.row.key, [...(rows.get(g.row.key) || []), g]);
    // the first day to sow leads, whichever gap it is for; a gap nothing fills waits behind
    for (const gaps of rows.values()) gaps.sort((a, b) => (a.offer && b.offer ? a.offer.sow - b.offer.sow : !!b.offer - !!a.offer) || a.from - b.from);
    kept.rows = rows;
    last = kept;
    readers.get(App.state.view)();
  }
  /** The crops with weeks of none, the first day to sow leading; a gap nothing fills waits behind. */
  function bySowing(rows) {
    const at = r => (([g]) => (g.offer ? +g.offer.sow : 9e15 + +g.from))(rows.get(r.key));
    return (a, b) => at(a) - at(b);
  }
  /** What the bed on offer would give, week by week: [{ i0, i1, n }], as the Forecast would count it once planned. */
  function gives(gap) {
    const { offer, row } = gap, eng = App.seenEngine(), alone = { ...eng, plan: { ...eng.plan, plantings: [offer.p] }, calc: p => (p === offer.p ? offer.r : eng.calc(p)) };
    const m = F.build(alone, { year: App.planYear(), use: 'commercial' }), mine = m.rows.find(r => r.key === row.key);
    return mine ? S.weeksOf(m, mine) : [];
  }
  /** Successions with this crop and its empty weeks filled in: the variety, the bed's garden and the amount of the offer, or the crop's usual week. */
  function plan(gap) {
    if (document.body.classList.contains('phone')) root.LRFSowView.leavePhone();   // Successions is a page of the full planner
    const { row, offer } = gap, want = offer ? offer.week : S.usualWeek(S.weeksOf(model(), row));
    App.openAhead({ mode: 'succession', by: 'amount', cropId: row.cropId, thing: row.thing || '', varietyId: offer ? offer.varietyId : undefined, bedId: offer ? offer.bed.id : undefined,
      from: E.d2s(gap.from), to: E.d2s(gap.to), want: want > 0 ? Number(want.toFixed(2)) : undefined });
  }
  root.LRFWeeksToFill = { now, bySowing, gives, plan, model };
})(window);

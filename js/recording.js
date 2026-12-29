/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* What recording a job or a picking does to the plan: no screen attached, and nothing written. The grower's own press (js/appwork.js,
 * js/appplace.js) and what a helper recorded on their own phone (js/crewtake.js) are worked here, so the two can't be judged differently.
 *
 *   LRFRecording.jobs(eng, inventory, items, work, { ctx, label, stays })
 *       -> { ops, done, failed, waiting, inventory }    several jobs as one step; inventory: the seed as they leave it, null where none was drawn
 *   LRFRecording.jobWork(eng, input), jobStays(eng, input)   the `work` and `stays` that record jobs on a day: input { date, follow?, note?, together? }
 *   LRFRecording.products(eng, planting)        what it is picked as: [{ thing, name, unit }]
 *   LRFRecording.rows(eng, planting)            { rows, feet } a harvest can be recorded from, or null where it stands in no rows
 *   LRFRecording.pickRefusal(eng, planting, date, say)       why it can't have been picked that day, in words; '' when it can
 *   LRFRecording.pick(eng, input, { today, say })            -> { record } or { no: why }
 *   LRFRecording.correct(eng, was, input, { today, now, say })   the record `was` put right, under its own id -> { record } or { no: why }
 *
 * items: [{ id, kind, date?, quantity? }]. say: { crop(planting), bed(bed), day(date) }, how the page names them.
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = factory(node ? require('./engine.js') : root.LRFEngine, node ? require('./week.js') : root.LRFWeek,
    node ? require('./forecast.js') : root.LRFForecast, node ? () => require('./planshape.js') : () => root.LRFPlanShape);
  if (node) module.exports = api;
  else root.LRFRecording = api;
})(typeof self !== 'undefined' ? self : this, function (E, Week, F, Shape) {
  'use strict';
  /** The jobs of each planting in the order they are done, whatever order the list gave them; each planting keeps its places in it. */
  function inJobOrder(items) {
    const mine = new Map();
    for (const item of items) {
      if (!mine.has(item.id)) mine.set(item.id, []);
      mine.get(item.id).push(item);
    }
    for (const list of mine.values()) list.sort((a, b) => Week.ORDER.indexOf(a.kind) - Week.ORDER.indexOf(b.kind));
    return items.map(item => mine.get(item.id).shift());
  }
  /**
   * Several jobs as one step. Each planting is worked exactly as it would be alone, with the seed stock carried from one to the
   * next, so two plantings of a variety draw the same lots down in turn. A planting that cannot be done (a date that contradicts
   * work already recorded, say) is left alone and reported; the rest go ahead. With `stays` (one day recorded for all, jobStays
   * below), a job an earlier one of the step has pushed past that day is left open.
   */
  function jobs(eng, stock, items, work, { ctx, label, stays }) {
    const ops = [];
    const done = [];
    const failed = [];
    const waiting = [];
    let inventory = stock;
    let drawn = false;
    // two jobs of one planting in one step (Mark all done: its sowing and its hardening off) are worked one after the other on the
    // planting as the first left it, and give one change, so that neither record is lost
    const at = new Map();
    const pushed = new Set();
    for (const item of stays ? inJobOrder(items || []) : items || []) {
      const was = at.has(item.id) ? ops[at.get(item.id)].after : eng.planting(item.id);
      if (!was) continue;
      const due = stays && pushed.has(item.id) ? stays(item, was) : null;
      if (due) {
        waiting.push({ id: was.id, kind: item.kind, due });
        continue;
      }
      try {
        const result = work(was, item, inventory, ctx);
        if (at.has(item.id)) {
          ops[at.get(item.id)].after = result.planting;
        } else {
          at.set(item.id, ops.length);
          ops.push({ before: was, after: result.planting });
        }
        if (result.inventory) {
          inventory = result.inventory;
          drawn = true;
        }
        if (result.moved) pushed.add(item.id);
        done.push({ id: was.id, ...result });
      } catch (error) {
        failed.push({ id: was.id, kind: item.kind, label: label(was), why: error.message || 'It could not be recorded.' });
      }
    }
    const kept = eng.keepTraySlots(ops.map(op => op.after), ctx.now);
    ops.forEach((op, i) => {
      op.after = kept[i];
    });
    return { ops, done, failed, waiting, inventory: drawn ? inventory : null };
  }
  // an item may carry a day of its own ("Mark all done", each on the day it was due); otherwise the day given for all of them
  const jobWork = (eng, input) => (p, item, inventory, ctx) => Week.record(eng, inventory, p, item.kind,
    { date: item.date || input.date, quantity: item.quantity, note: input.note, follow: input.follow }, ctx);
  // Catching up never finishes work that is still to come (#779). With one day for all, where an earlier job of the step has pushed a
  // planting, its next job's day is read again from the planting as pushed; one now after the day recorded stays open. Not for an item
  // with a day of its own, nor where the grower says the later jobs were done that day too (input.together), nor when nothing may move.
  const jobStays = (eng, input) => (!input || !input.date || input.together || input.follow === false ? null : (item, pushed) => {
    if (item.date) return null;
    const was = Week.step(eng, eng.planting(item.id), item.kind);
    const st = Week.step(eng, pushed, item.kind);
    if (!was || !st || st.done) return null;
    const due = E.d2s(st.planned);
    return due > input.date && st.planned > was.planned ? due : null;
  });

  /**
   * The plantings a change would move or take out although a harvest is on record for them, by their ids: what was picked would then be
   * picked before it was planted, or in another bed.
   */
  function movesPicked(entries, ops) {
    const picked = new Set((entries || []).map(x => x.plantingId));
    return ops.filter(op => !op.kind && op.before && picked.has(op.before.id)
      && (!op.after || op.after.date !== op.before.date || op.after.bedId !== op.before.bedId)).map(op => op.before.id);
  }

  function products(eng, p) {
    const r = p && eng.calc(p);
    const y = r && eng.yieldOf(p, r);
    return y ? (eng.soldOf(p, r, y) || [y]).map(item => ({
      thing: item.thing || '', name: item.thing ? item.name : eng.crop(p.cropId).name, unit: item.unit
    })) : [];
  }
  function rows(eng, p) {
    const r = p && eng.calc(p);
    return r && eng.isSoilBed(r.b) && Number.isInteger(r.rows) && r.rows > 0 && r.physicalLength > 0 ? { rows: r.rows, feet: r.physicalLength } : null;
  }
  function pickRefusal(eng, p, date, say) {
    if (!p) return '';
    const { from, to } = Week.pickDays(eng, p);
    const early = !!from && date < from;
    if (!early && !(to && date > to)) return '';
    const at = E.s2d(early ? from : to);
    const said = `${say.crop(p)} in ${say.bed(eng.bedOf(p.bedId))}`;
    const on = `${say.day(at)}, ${at.getFullYear()}`;
    return early ? `${said} was not started until ${on}. Choose that day or later. If it went in earlier, record that day on its card or change its planting date first.`
      : `${said} was marked failed on ${on}. Choose that day or earlier. If that day is wrong, take the mark off on its card and mark it again.`;
  }
  /** Is it a day, written as one, that has come? */
  const dayFits = (date, today) => {
    const when = E.s2d(date);
    return E.validDate(when) && E.d2s(when) === date && date <= today;
  };
  const NO_AMOUNT = 'Enter a positive harvest quantity. Use whole numbers for items sold by count.';
  /** Can these be the amounts of a harvest: { marketable, culls }, whole for what is sold by count, and not both 0? */
  function amountsFit({ marketable, culls }, unit) {
    const values = [marketable, culls];
    return values.every(v => Number.isFinite(v) && v >= 0 && (!F.counted(unit) || Number.isSafeInteger(v))) && values.some(v => v > 0);
  }
  /**
   * The record a picking makes, or why it can't be one. `input.part`, where given: the rows picked and how far, [{ row, from, to }]
   * (js/planshape.js pickPart). It says where; the amounts alone are counted.
   */
  function pick(eng, input, { today, say }) {
    const p = eng.planting(input.plantingId);
    const product = products(eng, p).find(x => x.thing === input.thing && x.unit === input.unit);
    if (!product || !dayFits(input.date, today)) return { no: 'Choose a planting, its selling unit and a harvest date on or before today.' };
    if (!input.id || !amountsFit(input, product.unit)) return { no: NO_AMOUNT };
    const why = pickRefusal(eng, p, input.date, say);
    if (why) return { no: why };
    const said = input.part != null;
    const part = said ? Shape().pickPart(input.part) : null;
    const ground = said ? rows(eng, p) : null;
    if (said && (!part || !ground || part.length !== input.part.length || part.some(x => x.row > ground.rows || x.to > ground.feet + 1e-6))) return { no: 'Choose rows of this planting, and feet along them.' };
    return { record: { id: input.id, plantingId: p.id, cropId: p.cropId, date: input.date, name: product.name, unit: product.unit, thing: product.thing,
      space: say.bed(eng.bedOf(p.bedId)), marketable: input.marketable, culls: input.culls, use: F.useOf(eng, p).use, ...(part ? { part } : {}) } };
  }

  /**
   * A harvest on record put right. `input`: its plantingId, date, thing, unit, marketable and culls as they should be. What was not changed is
   * not judged again, so that an amount can be corrected after its planting was removed or came to be sold by another unit, and the rest of the
   * record stays as it was made: what it was grown for, whose it is, the rows. The rows are those of a planting, and go with it.
   * That it was left short was said of one product on one day, and goes with either. `updatedAt` marks it as the grower's own from here on.
   */
  function correct(eng, was, input, { today, now, say }) {
    const same = keys => keys.every(k => (input[k] || '') === (was[k] || ''));
    const samePlanting = same(['plantingId']);
    const { marketable, culls } = input;
    const amounts = { marketable, culls };
    const { left, ...kept } = was;
    if (samePlanting && same(['thing', 'unit'])) {
      if (!amountsFit(amounts, was.unit)) return { no: NO_AMOUNT };
      if (same(['date'])) return { record: { ...was, ...amounts, updatedAt: now } };
      const no = dayFits(input.date, today) ? pickRefusal(eng, eng.planting(was.plantingId), input.date, say) : 'Choose a date on or before today.';
      return no ? { no } : { record: { ...kept, ...amounts, date: input.date, updatedAt: now } };
    }
    const { part: asked, ...rest } = input;
    const made = pick(eng, { ...rest, id: was.id }, { today, say });
    if (made.no) return made;
    const { part, use, ...record } = kept;
    return { record: { ...record, ...made.record, ...(samePlanting && use ? { use } : {}), ...(samePlanting && part ? { part } : {}), updatedAt: now } };
  }

  return { jobs, jobWork, jobStays, movesPicked, products, rows, pickRefusal, pick, correct };
});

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
 *   LRFRecording.correct(was, amounts, now)     the record `was` with its amounts put right -> { record } or { no: why }
 *   LRFRecording.settleTwice(own, step), askedTwice(own), answerTwice(own, id, answer, at)      a picking two devices recorded alike (below)
 *
 * items: [{ id, kind, date?, quantity?, plants?, part? }], part: a sowing stopped part-way, `quantity` seeds of it in; plants: how many were set out, where that isn't what the spacing plans. say: { crop(planting), bed(bed), day(date) }, how the page names them.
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
    { date: item.date || input.date, quantity: item.quantity, plants: item.plants, part: item.part, note: input.note, follow: input.follow }, ctx);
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
    const when = E.s2d(input.date);
    if (!product || !E.validDate(when) || E.d2s(when) !== input.date || input.date > today) return { no: 'Choose a planting, its selling unit and a harvest date on or before today.' };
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
   * A harvest on record with its amounts, { marketable, culls }, put right. All else stays as it was made, and none of it is judged again, so
   * that an amount can be corrected after its planting was removed or came to be sold by another unit. `updatedAt` marks it as the grower's
   * own from here on.
   */
  function correct(was, { marketable, culls }, now) {
    return amountsFit({ marketable, culls }, was.unit) ? { record: { ...was, marketable, culls, updatedAt: now } } : { no: NO_AMOUNT };
  }

  // ── a picking two devices recorded alike ──
  /**
   * Two devices that had not yet met each recorded a picking of one planting, day, product and unit, with the same amounts. It may be one picking
   * written down twice or two pickings, and only the grower knows. Until they say, one counts: it stands in the plan's list of harvests, and the
   * other is kept whole beside it, in `pickedTwice` by its id: { kept, pick, gave?, answer?, at? }. `kept`: the id of the one that counts; `gave`:
   * what that one took over from the other (its rows, that it was left short); `answer`: 'one' or 'both', given at `at`. Every figure reads the
   * list alone, so none has to know of this.
   */
  const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const alike = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const listIn = own => (isObj(own) && Array.isArray(own.harvestEntries) ? own.harvestEntries : []);
  const twiceIn = own => (isObj(own) && isObj(own.pickedTwice) ? own.pickedTwice : {});
  /**
   * The pickings kept beside the list and not kept as harvests of their own, by the record they all stand behind: Map(id → their ids, sorted).
   * With three devices one can stand behind another that is itself kept beside: they are one harvest written down three times. Two devices
   * can each have put their own behind the other's; then the smaller id leads.
   */
  function sameHarvest(twice) {
    const open = id => isObj(twice[id]) && twice[id].answer !== 'both', sets = new Map();
    for (const id of Object.keys(twice).filter(open).sort()) {
      const met = [id];
      let at = twice[id].kept;
      while (open(at) && !met.includes(at)) {
        met.push(at);
        at = twice[at].kept;
      }
      const lead = open(at) ? met.slice(met.indexOf(at)).sort()[0] : at;
      sets.set(lead, [...(sets.get(lead) || []), id]);
    }
    return sets;
  }
  /** Of one harvest written down more than once, the record that counts: the one the others stand behind, else one already in the list, else the first. */
  const countsOf = (lead, ids, has) => (has(lead) && !ids.includes(lead) ? lead : ids.find(has) || ids[0]);
  /**
   * The planner's own records (lrfNext) with one record of each such harvest in the list and the others out of it. Where the one that counted
   * has gone, one of the others takes its place, answered or not: a grower who said "one harvest" on one device, while the other took back one
   * of the two, still has one harvest.
   * `step`, where a change made this: { from, to, undo }, the list of harvests before and after it, and whether it is an Undo. A picking that
   * change took out is taken back, and is not kept beside the list, unless the same change put back the one it stands behind. Taking back a
   * harvest already said to be one takes back every record of it; an Undo of one device's recording takes back that record alone.
   * The very same record where nothing moves.
   */
  function settleTwice(own, step) {
    const wasTwice = twiceIn(own), wasList = listIn(own);
    let twice = wasTwice, list = wasList;
    const has = id => list.some(x => x.id === id);
    if (step) {
      const from = new Set((step.from || []).map(x => x.id)), to = new Set((step.to || []).map(x => x.id)), out = id => from.has(id) && !to.has(id), gone = new Set();
      for (const [lead, ids] of sameHarvest(twice)) for (const id of ids) if ((out(id) && !(to.has(lead) && !from.has(lead))) || (!step.undo && twice[id].answer === 'one' && out(lead))) gone.add(id);
      if (gone.size) twice = Object.fromEntries(Object.entries(twice).filter(([id]) => !gone.has(id)));
    }
    for (const [lead, ids] of sameHarvest(twice)) {
      const counts = countsOf(lead, ids, has);
      for (const id of ids) {
        const { pick } = twice[id], now = list.find(x => x.id === id);
        if (id === counts && !now) list = [...list, pick];
        if (id === counts || !now) continue;
        list = list.filter(x => x.id !== id);
        if (!alike(now, pick)) twice = { ...twice, [id]: { ...twice[id], pick: now } };   // it may have been put right while it counted
      }
    }
    if (twice === wasTwice && list === wasList) return own;
    return { ...own, ...(list === wasList ? {} : { harvestEntries: list }), ...(twice === wasTwice ? {} : { pickedTwice: twice }) };
  }
  /** What waits for the grower's answer, the latest day first: [{ id, counted, pick }], the record that counts and the one kept beside it. */
  function askedTwice(own) {
    const list = new Map(listIn(own).map(x => [x.id, x])), twice = twiceIn(own), has = id => list.has(id), asked = [];
    for (const [lead, ids] of sameHarvest(twice)) {
      const counted = list.get(countsOf(lead, ids, has));
      if (counted) for (const id of ids) if (!twice[id].answer && !has(id)) asked.push({ id, counted, pick: twice[id].pick });
    }
    return asked.sort((a, b) => String(b.pick.date).localeCompare(String(a.pick.date)) || (a.id < b.id ? -1 : 1));
  }
  /** The planner's own records once the grower said it was 'one' picking, or 'both' are pickings; null where that is no longer asked. */
  function answerTwice(own, id, answer, at) {
    const asked = askedTwice(own).find(x => x.id === id);
    if (!asked) return null;
    const was = twiceIn(own)[id], twice = { ...twiceIn(own), [id]: { ...was, answer, at } };
    if (answer !== 'both') return { ...own, pickedTwice: twice };
    const { counted } = asked, back = { ...counted };
    if (counted.id === was.kept) for (const key of was.gave || []) if (alike(back[key], was.pick[key])) delete back[key];   // each is again as it was recorded
    const pick = was.pick.use === undefined && counted.use !== undefined ? { ...was.pick, use: counted.use } : was.pick;
    return { ...own, pickedTwice: twice, harvestEntries: [...listIn(own).map(x => (x === counted ? back : x)), pick] };
  }

  return { settleTwice, askedTwice, answerTwice, jobs, jobWork, jobStays, movesPicked, products, rows, pickRefusal, pick, correct };
});

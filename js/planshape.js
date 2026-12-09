/* Little River Farm Planner — the plan's shape, checked where a plan comes in.
 *
 * check(plan) says what is wrong with a plan, as a list of problems { level, where, what }:
 *   hold   the plan is not opened as if it were whole, and nothing is saved over the good one. Only the rules that already
 *          held somewhere before this file: gardens, beds and plantings are lists; and gardens, beds, plantings, crops,
 *          varieties, seed lots and changes to seed lots (where a plan has them) are records with ids, each id once.
 *   note   recorded and nothing more: a reference to a bed, garden, crop or variety that is not there; a number that is
 *          not a number (NaN, Infinity); a date that does not read as one. A note holds nothing.
 * It never repairs a plan and never changes one: a plan in, a list out.
 *
 * Wired at start-up (js/app.js, what this browser has stored) and at the joining of two devices' plans (js/merge.js, which
 * takes its hold rules from here). record(where, problems) keeps a count a check can read (counts()) and says the notes on
 * the console.
 */
(function (root) {
  'use strict';

  /**
   * The plan as a file holds it and as the planner works on it. Only what the checks here read is named; tests/plan_shape.cjs
   * lists every place a plan may hold.
   * @typedef {Object} Plan
   * @property {Garden[]} gardens
   * @property {Bed[]} beds
   * @property {Planting[]} plantings
   * @property {Crop[]} [crops]           the plan's own crops; the library's are read beside them
   * @property {Variety[]} [varieties]
   * @property {{ lots?: SeedLot[], adjustments?: SeedChange[] }} [seedInventory]
   *
   * @typedef {{ id: string|number }} Record
   * @typedef {Record & { name?: string, type?: string }} Garden
   * @typedef {Record & { gardenId?: string }} Bed
   * @typedef {Record & { name?: string }} Crop
   * @typedef {Record & { cropId?: string }} Variety
   * @typedef {Record & { lotId?: string|null, batchId?: string, date?: string }} SeedChange
   * @typedef {Record & { quantity?: number }} SeedLot
   * @typedef {Record & { bedId?: string, cropId?: string, varietyId?: string|null, date?: string, sowOn?: string,
   *   workflow?: { history?: { date?: string }[], seedUse?: { date?: string }[] } }} Planting
   *
   * @typedef {Object} Problem
   * @property {'hold'|'note'} level
   * @property {string} where   the place in the plan ("plantings", "plantings.p12.bedId")
   * @property {string} what    in words; a hold's are the words the planner said before this file ("has no beds")
   */

  const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const usable = id => typeof id === 'string' || typeof id === 'number';
  /** The ids of a list of records, or null when it is not one: every member an object with an id, no id twice. */
  function idsOf(list) {
    if (!Array.isArray(list)) return null;
    const seen = new Set();
    for (const x of list) { if (!isObj(x) || !usable(x.id) || seen.has(x.id)) return null; seen.add(x.id); }
    return seen;
  }
  const stockOf = plan => (isObj(plan) && isObj(plan.seedInventory) ? plan.seedInventory : null);
  const REQUIRED = ['gardens', 'beds', 'plantings'];

  /**
   * The hold rules: the plan's three lists, then its lists of records, in the order js/merge.js has always tested them. The
   * first missing list ends the test (as before): the rest is not read.
   * @param {Plan} plan
   * @returns {Problem[]}
   */
  function holds(plan) {
    if (!isObj(plan)) return [{ level: 'hold', where: '', what: 'is not a plan' }];
    for (const key of REQUIRED) if (!Array.isArray(plan[key])) return [{ level: 'hold', where: key, what: `has no ${key}` }];
    const inv = stockOf(plan), out = [];
    const lists = [['gardens', 'gardens', plan.gardens], ['beds', 'beds', plan.beds], ['plantings', 'plantings', plan.plantings], ['crops', 'crops', plan.crops], ['varieties', 'varieties', plan.varieties],
      ['seedInventory.lots', 'seed lots', inv ? inv.lots : undefined], ['seedInventory.adjustments', 'changes to seed lots', inv ? inv.adjustments : undefined]];
    for (const [where, name, list] of lists) if (list != null && !idsOf(list)) out.push({ level: 'hold', where, what: `has ${name} that are not records with ids, each id once` });
    return out;
  }

  /** "2027-04-14", or the same day with a time after it ("2027-04-14T08:00:00.000Z"): a day that is on the calendar. */
  function isDay(text) {
    const m = /^(\d{4})-(\d{2})-(\d{2})(T.+)?$/.exec(text);
    if (!m) return false;
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    if (d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return false;
    return !m[4] || Number.isFinite(Date.parse(text));
  }
  const given = v => v !== undefined && v !== null && v !== '';
  const idSet = list => new Set((Array.isArray(list) ? list : []).filter(isObj).map(x => x.id));
  /** The crops a planting may name: the plan's own and the library's. */
  function cropIds(plan, options) {
    const out = idSet(plan.crops), lib = (options && options.crops) || (root.LRFLibrary && root.LRFLibrary.crops) || [];
    for (const c of lib) out.add(isObj(c) ? c.id : c);
    return out;
  }

  /**
   * The note rules. Read only where the hold rules pass: a plan that is held is not read further.
   * @param {Plan} plan
   * @param {{ crops?: Array<string|Crop> }} [options]  the library's crops; by default the library this page has loaded
   * @returns {Problem[]}
   */
  function notes(plan, options) {
    const out = [], note = (where, what) => out.push({ level: 'note', where, what });
    const gardens = idSet(plan.gardens), beds = idSet(plan.beds), crops = cropIds(plan, options), varieties = idSet(plan.varieties);
    for (const b of plan.beds) if (isObj(b) && given(b.gardenId) && !gardens.has(b.gardenId)) note(`beds.${b.id}.gardenId`, `a bed is in a garden that is not there (${b.gardenId})`);
    for (const p of plan.plantings) {
      if (!isObj(p)) continue;
      const at = `plantings.${p.id}`;
      if (given(p.bedId) && !beds.has(p.bedId)) note(at + '.bedId', `a planting is in a bed that is not there (${p.bedId})`);
      if (given(p.cropId) && !crops.has(p.cropId)) note(at + '.cropId', `a planting is of a crop that is not there (${p.cropId})`);
      if (given(p.varietyId) && !varieties.has(p.varietyId)) note(at + '.varietyId', `a planting is of a variety that is not there (${p.varietyId})`);
      for (const key of ['date', 'sowOn']) if (given(p[key]) && !(typeof p[key] === 'string' && isDay(p[key]))) note(`${at}.${key}`, `a day that does not read as one (${p[key]})`);
      const flow = isObj(p.workflow) ? p.workflow : {};
      for (const key of ['history', 'seedUse']) if (Array.isArray(flow[key])) flow[key].forEach((x, i) => { if (isObj(x) && given(x.date) && !(typeof x.date === 'string' && isDay(x.date))) note(`${at}.workflow.${key}.${i}.date`, `a day that does not read as one (${x.date})`); });
    }
    (function walk(path, node) {
      if (typeof node === 'number') { if (!Number.isFinite(node)) note(path, `a number that is not one (${node})`); return; }
      if (Array.isArray(node)) node.forEach((x, i) => walk(`${path}.${isObj(x) && usable(x.id) ? x.id : i}`, x));
      else if (isObj(node)) for (const key of Object.keys(node)) walk(path ? `${path}.${key}` : key, node[key]);
    })('', plan);
    return out;
  }

  /**
   * Everything wrong with a plan: its holds and, where it has none, its notes.
   * @param {Plan} plan
   * @param {{ crops?: Array<string|Crop> }} [options]
   * @returns {Problem[]}
   */
  function check(plan, options) {
    const held = holds(plan);
    return held.length ? held : notes(plan, options);
  }
  /** Why a plan cannot be opened as whole, in the planner's words ("has no beds"), or '' when it can. */
  const why = plan => { const first = holds(plan)[0]; return first ? first.what : ''; };

  // ── what was found, for the checks to read and the console to say ──
  const seen = {};
  /**
   * Counts what a check found at one entry point ('start-up', 'join'), keeps the last list, and says the notes on the console.
   * @param {string} where
   * @param {Problem[]} problems
   */
  function record(where, problems) {
    const list = Array.isArray(problems) ? problems : [], at = seen[where] || (seen[where] = { checks: 0, holds: 0, notes: 0, last: [] });
    const nHold = list.filter(x => x.level === 'hold').length, nNote = list.length - nHold;
    at.checks++; at.holds += nHold; at.notes += nNote; at.last = list.slice(0, 50);
    if (list.length && root.document && root.console) root.console.warn(`Plan check at ${where}: ${nHold} to hold, ${nNote} noted (nothing changed).`, list.slice(0, 20));
  }
  /** { 'start-up': { checks, holds, notes, last }, join: … } — a copy. */
  const counts = () => JSON.parse(JSON.stringify(seen));

  const api = { check, holds, notes, why, record, counts };
  root.LRFPlanShape = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);

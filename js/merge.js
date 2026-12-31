/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — two copies of one plan joined, record by record.
 *
 * merge(start, mine, theirs) takes three plans: the plan as it stood when this device and the cloud last held the same one
 * (start), the plan as it is here (mine), and the plan the cloud holds now (theirs). It gives one plan that keeps what each
 * side changed since the start, and a report of what it could not keep. No page is touched and nothing is stored: three
 * plans in, one plan out. The three are never changed. It takes a plan as a file holds it or as the planner works on it.
 *
 * It goes by shape, not by a list of the kinds of record a plan holds:
 *   an object                         is joined key by key
 *   a list of records that have ids   is joined record by record. A record either side added is kept. One side took a
 *                                     record out and the other changed it: it stays, as changed. The order is the cloud's,
 *                                     then what this device added.
 *   anything else                     is one value. Changed on one side: that side's. Changed on both, to different values:
 *                                     the cloud's stands, and this device's is in the report.
 *
 * and these are not left to shape:
 *   a thing taken whole     a bed's place on the map, a planting's layout in its bed and the like (WHOLE): never half from
 *                           each side.
 *   a stamp                 "last changed at": the later one, and nothing is said. A thing taken whole that one side holds as the
 *                           start held it, but for its stamp, that side did not change.
 *   a planting's place      which bed, how long, where in it; and its day with a sowing day set by hand. Each is one value.
 *   a recording             a job ticked as done on a planting is one unit: its day, its lines of history, the seed it drew.
 *                           Recorded on one side: it stands whole, and the planting's place and day are that side's (a move
 *                           made on the other side is reported, not applied). The same job recorded on both: the cloud's
 *                           stands whole and this device's is dropped whole, its seed with it. Two different jobs, one on
 *                           each side: both stand, and the planting's place and day are joined as for any planting
 *                           (joinPlanting says the rest).
 *   a sale from the books   the later read of its invoice stands whole, whichever side it is on; a sale voided or deleted is
 *                           kept as a mark with its read, so an older copy does not bring it back (joinSale, #347).
 *   seed on hand            a lot's count is never joined as a number. It is the cloud's count, plus what this device did to
 *                           it other than by a recorded sowing (read from the change log, whose entries have ids, so the same
 *                           change seen twice counts once), and then, sowing by sowing, the difference between what that
 *                           sowing took in the joined plan and what the cloud's log says it took. What a sowing took is read
 *                           from the log of the side whose record of it stands, so a sowing dropped takes nothing, one taken
 *                           back gives its seed back once, and a planting removed after it was sown keeps its seed used.
 *                           A count never goes below zero: what a lot could not cover is kept as seed used without a
 *                           counted lot.
 *   a reading on a walk     and the week it feeds, taken whole by the time it was taken, not by which device synced last
 *                           (joinByTime, #451). A map of them missing on one side is joined as an empty one (joinMissing).
 *
 * Before the joined plan is given back it is put through five tests (verify). If one fails nothing is joined: the answer is
 * { ok: false, why }, and whoever asked does what the planner did before there was a merge, which is to ask which plan to keep.
 */
(function (root) {
  'use strict';

  const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  /** The same value: objects whatever the order of their keys, lists in their order. */
  function same(a, b) {
    if (a === b) return true;
    if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
    const listA = Array.isArray(a);
    if (listA !== Array.isArray(b)) return false;
    if (listA) {
      if (a.length !== b.length) return false;
      for (let i = 0; i < a.length; i++) if (!same(a[i], b[i])) return false;
      return true;
    }
    const keys = Object.keys(a);
    if (keys.length !== Object.keys(b).length) return false;
    for (const key of keys) if (!Object.prototype.hasOwnProperty.call(b, key) || !same(a[key], b[key])) return false;
    return true;
  }
  /** A value as text that is the same for the same value (keys in order): how a line with no id is told from another. */
  const canon = v => JSON.stringify(v, (key, value) => (isObj(value) ? Object.keys(value).sort().reduce((o, k) => { o[k] = value[k]; return o; }, {}) : value));
  const usable = id => typeof id === 'string' || typeof id === 'number';
  /** The ids of a list of records, or null when it is not one: every member an object with an id, no id twice. */
  function idsOf(list) {
    if (!Array.isArray(list)) return null;
    const seen = new Set();
    for (const x of list) { if (!isObj(x) || !usable(x.id) || seen.has(x.id)) return null; seen.add(x.id); }
    return seen;
  }
  /** Are these the same list of records, seen on each side? A side that has no such list, or an empty one, does not say no. */
  const recordLists = (...lists) => lists.some(l => Array.isArray(l) && l.length) && lists.every(l => l === undefined || l === null || (Array.isArray(l) && !!idsOf(l)));
  /** Lines with no ids, as a bag: `a` without one of each line of `b`. */
  function minus(a, b) {
    const left = new Map();
    for (const x of b) { const k = canon(x); left.set(k, (left.get(k) || 0) + 1); }
    return a.filter(x => { const k = canon(x), n = left.get(k) || 0; if (n) { left.set(k, n - 1); return false; } return true; });
  }
  const num = v => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  const round6 = n => Math.round(n * 1e6) / 1e6;
  const near = (a, b) => Math.abs(a - b) < 1e-6;

  // Where a rule other than shape applies, by the place in the plan: "plantings[].bedLayout" is the key bedLayout of any
  // record of the list plantings.
  /** Taken whole from one side, never half from each. */
  const WHOLE = new Set(['beds[].px', 'beds[].potLayout', 'gardens[].bedOrder', 'gardens[].measuredSize', 'gardens[].liquidFeedProfile',
    'lrfNext.waterFeed.constantFeed.*', 'lrfNext.waterFeed.targets.*', 'lrfNext.waterFeed.products.*', 'lrfNext.waterFeed.recipes.*', 'lrfNext.waterFeed.tanks.*', 'lrfNext.waterFeed.zones.*',
    'lrfNext.waterFeed.dosatrons.*',   // #416: a Dosatron's scale and what is mixed for it are one decision (js/dosatrons.js)
    'lrfNext.waterFeed.waters.*',
    'lrfNext.houses.*.log.*',   // #824: one change worked by hand
    'lrfNext.waterFeed.tapes.*', 'lrfNext.waterFeed.regulators.*', 'lrfNext.waterFeed.injectors.*', 'lrfNext.waterFeed.setups.*', 'lrfNext.waterFeed.reports.*.flow',   // H0: an item of equipment, a garden's setup, a run's stored flow
    'lrfNext.waterFeed.soilDays.*', 'lrfNext.waterFeed.soil.*', 'lrfNext.waterFeed.requests.*', 'lrfNext.waterFeed.reports.*', 'lrfNext.waterFeed.receipts.*', 'lrfNext.waterFeed.labs.*', 'lrfNext.waterFeed.labReports[]', 'lrfNext.waterFeed.labTests[]', 'lrfNext.waterFeed.labSamples.*', 'lrfNext.waterFeed.cropTargets.*', 'lrfNext.houses.*.gear.*', 'lrfNext.waterFeed.fertilityChecks[]', 'gardens[].mapLayout', 'map.imageFile', 'nursery.spaces[].benchLayout',
    // #317: the season's record of advice, one week of one house joined key by key; each day's advice, run, verdict and link taken whole (js/advicelog.js)
    'lrfNext.waterFeed.weeks.*.days.*.advised', 'lrfNext.waterFeed.weeks.*.days.*.ran', 'lrfNext.waterFeed.weeks.*.days.*.after', 'lrfNext.waterFeed.weeks.*.days.*.links.*',
    'plantings[].bedLayout', 'plantings[].growingDefaults', 'plantings[].liveTray', 'varieties[].supplierPacks', 'varieties[].prices', 'varieties[].webImport',
    // a thing written in one act, or whose parts are read together: a job put off (from, to), a planting marked failed (on, at), what the planner noted of an edit (set, was),
    // a photo's file and its type, a crop's selling line (its price, yield and weight are by its unit), a demand plan (its editor checks it whole)
    'plantings[].tasks.delay.*', 'plantings[].failed', 'plantings[].towerCycle', 'plantings[].ports', 'plantings[].net', 'lrfNext.facts.*.*', 'lrfNext.waiting[].wait', 'varieties[].photo', 'varieties[].environmentDefaults',
    // #678: physical tray slot recorded with a sowing (from, to, rows, cols, cells, medium, shared, group): read as one
    'plantings[].workflow.history[].traySlot',
    // a run of successions (E4): its record is read as one (its dates, its amount and its spacing were worked out together), and a
    // planting's place in it (which run, its number, the spacing it was made at) is one fact
    'lrfNext.runs[]', 'lrfNext.buyerDemand[]', 'lrfNext.harvestEntries[]', 'plantings[].run',
    // #347: a row of the table that places an item's spelling or SKU: read as one (js/sales.js). A sale has a rule of its own (joinSale).
    'lrfNext.saleItems[]',
    'lrfNext.pickedTwice.*',   // a picking recorded alike on two devices, with the grower's answer (js/recording.js)
    'lrfNext.kitchenAnswers.*',   // #1308: an answer to a kitchen, its weeks and the day it was sent, given in one act; what was sent has a rule of its own (joinAnswer)
    'lrfNext.crew.open.*',   // #482: what a helper said, or what of theirs could not be recorded: written once, and taken away when it is answered
    'assumptions.starts.*', 'settings.cropTypeList', 'settings.weeklyOverplanting', 'settings.lastPicking', 'settings.place', 'settings.harvestOrder', 'settings.ownYields', 'settings.nextBeds', 'assumptions.sell.*', 'assumptions.sellV.*', 'cropUnits.*', 'crops[].liveSow', 'gardens[].growingEnvironment', 'gardens[].ground', 'gardens[].onMap', 'seedInventory.lots[].germination', 'liveTrayPlans[]']);
  /**
   * Who saved a file and with what, and what a device notes for itself about the plan it holds (when it was loaded, from which
   * file, whether it has the farm photo): the cloud's, and nothing is said. A device that takes a joined plan in keeps its own.
   */
  const QUIET = new Set(['lrfNextKeep.device', 'lrfNextKeep.v',
    'lrfNext.attic', 'lrfNext.backup', 'lrfNext.from', 'lrfNext.importedAt', 'lrfNext.lastExport', 'lrfNext.mapImage', 'lrfNext.passedOver', 'lrfNext.source', 'lrfNext.startedAt']);
  /**
   * Keys of one record that are read together, joined as one value: changed on one side, that side's, all of them; changed on
   * both to different values, the cloud's, and this device's are reported once. (A planting's place and its day are two more
   * such groups, with rules of their own below.)
   */
  const TOGETHER = { 'nursery.spaces[]': [['from', 'to']], 'crops[]': [['yield', 'yBasis'], ['method', 'prop', 'plantingMaterial'], ['gh', 'startDays']], 'plantings[]': [['yield', 'yieldBasis'], ['hw', 'harvestMode', 'harvestEnd'], ['tapeLines', 'tapeLinesAt', 'tapeAt']],   // #1349 harvest end; H0 + #1122 drip lines
    'seedInventory.lots[]': [['status', 'usable']],
    // the days a garden is open, from and to; and its kind with what a kind brings: half of each would close it before it opens, or keep frost out of a tunnel
    'gardens[]': [['open', 'close'], ['type', 'dtmFactor', 'frost', 'frostOffset', 'growingEnvironment']],
    'varieties[]': [['catalogDtm', 'catalogDtmMax', 'catalogDtmText', 'catalogMaturityBasis', 'catalogHarvestStage']],
    // a crop's figure on the list and the rows, or the spacing, it was typed for (E2d): one value, in a cell under keys the data chose
    'assumptions.crops.*.*': [['yield', 'rows', 'inRow']] };
  const STAMPS = new Set(['updatedAt', 'savedAt']);
  /**
   * Lists that hold records with no id and are still joined line by line, and what answers for each. Any other list whose
   * members are objects without ids is one value: the cloud's stands when both sides change it, which is safe and blunt.
   * A check holds the made-up farm to this list and to WHOLE, so that a build which adds such a list has to say how it is joined.
   */
  const NO_IDS = {
    'plantings[].workflow.history': 'the lines each side added are kept',
    'plantings[].workflow.seedUse': 'by the sowing each line belongs to'
  };
  /** Where a planting is, and when: each is one value. */
  const PLACE = ['bedId', 'ft', 'startFt', 'bedLayout', 'seat', 'ports', 'net'], TIME = ['date', 'sowOn'];
  // The demand editor changes these on unsown trays. Once sown, the batch keeps the figures it was sown with.
  const TRAY_DEMAND = ['cropId', 'varietyId', 'trays', 'dtm', 'price', 'yield', 'yieldBasis', 'growingDefaults', 'customerId', 'timingMode'];
  function sameTraySlot(a, b) {
    const from = a?.liveTray, to = b?.liveTray;
    return isObj(from) && isObj(to) && from.planId != null && from.key != null
      && ['planId', 'key', 'rowId', 'week'].every(key => from[key] === to[key]);
  }

  // ───────────────────────────── by shape ─────────────────────────────
  const said = (ctx, item) => { ctx.report.items.push(item); };
  /** A key as it stands in a pattern: one chosen by the data may hold a dot, a bracket or a star, and is never read as two keys or as a list. */
  const esc = key => String(key).replace(/[\\.*[\]]/g, '\\$&');
  /** A pattern cut at its dots: "plantings[].tasks.delay.sow" is four parts. */
  function parts(pat) {
    const out = [];
    let part = '';
    for (let i = 0; i < pat.length; i++) { const c = pat[i]; if (c === '\\') { part += c + (pat[i + 1] || ''); i++; } else if (c === '.') { out.push(part); part = ''; } else part += c; }
    out.push(part);
    return out;
  }
  const STARRED = [...WHOLE].filter(p => p.includes('*')).map(p => p.split('.'));
  /** What a file keeps of the planner's own record is that record, and a planting waiting to be placed is a planting: each is held to the other's rules. */
  const alike = pat => { const out = [pat]; let p = pat; if (p === 'lrfNextKeep.keep' || p.startsWith('lrfNextKeep.keep.')) { p = 'lrfNext' + p.slice('lrfNextKeep.keep'.length); out.push(p); } if (p === 'lrfNext.waiting[]' || p.startsWith('lrfNext.waiting[].')) out.push('plantings[]' + p.slice('lrfNext.waiting[]'.length)); return out; };
  /** Is a place, cut at its dots, the one written with * for a key the data chose? */
  const fitsStars = (written, place) => written.length === place.length && written.every((x, i) => (x === '*' ? !place[i].endsWith('[]') : x === place[i]));
  /** Is the thing at this place taken whole? By its place as written, or by one written with * for a key the data chose. */
  function wholeAt(pat) {
    for (const p of alike(pat)) {
      if (WHOLE.has(p)) return true;
      if (!STARRED.length) continue;
      const mine = parts(p);
      if (STARRED.some(w => w.length === mine.length && w.every((x, i) => (x === '*' ? !mine[i].endsWith('[]') : x === mine[i])))) return true;
    }
    return false;
  }
  /** The keys of a record that are read together, joined as one value each group: into `special`, for joinObject. */
  const TOGETHER_STARRED = Object.keys(TOGETHER).filter(p => p.includes('*')).map(p => [p.split('.'), TOGETHER[p]]);
  const groupsOf = pat => {
    for (const p of alike(pat)) {
      if (TOGETHER[p]) return TOGETHER[p];
      // a place written with * for a key the data chose, as for a thing taken whole
      const mine = TOGETHER_STARRED.length ? parts(p) : null, hit = mine && TOGETHER_STARRED.find(([w]) => w.length === mine.length && w.every((x, i) => (x === '*' ? !mine[i].endsWith('[]') : x === mine[i])));
      if (hit) return hit[1];
    }
    return null;
  };
  function together(ctx, pat, path, s, m, t, special) {
    for (const keys of groupsOf(pat) || []) {
      const at = o => keys.map(k => o[k]), ms = same(at(m), at(s)), ts = same(at(t), at(s)), mt = same(at(m), at(t));
      const from = mt || ms ? t : ts ? m : t;
      if (!mt && !ms && !ts) said(ctx, { kind: 'same-box', path: path.concat(keys.join('+')), keys, mine: Object.fromEntries(keys.filter(k => m[k] !== undefined).map(k => [k, m[k]])), theirs: Object.fromEntries(keys.filter(k => t[k] !== undefined).map(k => [k, t[k]])) });
      for (const key of keys) special[key] = from[key];
    }
    return special;
  }
  /** The rule of its own for a place written with * for a key the data chose (#451: the farm walk's records). */
  function starredRule(ctx, pat) {
    if (!pat.includes('waterFeed.') && !pat.includes('houses.') && !pat.includes('kitchenAnswers.') && !pat.includes('pickedTwice.') && !pat.includes('scoutGaps.')) return null;
    for (const p of alike(pat)) {
      const place = parts(p);
      const hit = STARRED_RULES.find(([written]) => fitsStars(written, place));
      if (hit) return ctx.rules[hit[1]];
    }
    return null;
  }
  /**
   * #739: taking back the last harvest record, or the last buyer demand, takes its key out of the plan with it (js/app.js). Where the
   * start held a list of records and a side leaves the key out, that side took back every row: it holds an empty list. Only these two
   * lists, and only a key left out. The key is reached only where both sides' record of their own is an object (joinObject), so a
   * side whose record is missing or unreadable, or a key that holds null, is said as a box changed on both sides, as before.
   */
  const EMPTIED = new Set(['lrfNext.harvestEntries', 'lrfNext.buyerDemand']);
  function emptied(pat, s, v) {
    if (v !== undefined || !idsOf(s)) return v;
    return alike(pat).some(p => EMPTIED.has(p)) ? [] : v;
  }
  function join(ctx, pat, path, s, m, t) {
    if (same(m, t) || same(s, m)) return t;
    if (same(s, t)) return m;
    // changed on both sides, and not to the same thing
    let rule = null;
    for (const p of alike(pat)) {
      if (ctx.rules[p]) {
        rule = ctx.rules[p];
        break;
      }
    }
    if (!rule) rule = starredRule(ctx, pat);
    if (rule) return rule(ctx, pat, path, s, m, t);
    const key = path[path.length - 1];
    if (STAMPS.has(key) && typeof m === 'string' && typeof t === 'string') return m > t ? m : t;
    if (alike(pat).some(p => QUIET.has(p))) return t;
    if (!wholeAt(pat)) {
      if (isObj(m) && isObj(t) && (s === undefined || s === null || isObj(s))) return joinObject(ctx, pat, path, s || {}, m, t, groupsOf(pat) ? together(ctx, pat, path, s || {}, m, t, {}) : undefined);
      const mList = emptied(pat, s, m);
      const tList = emptied(pat, s, t);
      if (recordLists(s, mList, tList) && Array.isArray(mList) && Array.isArray(tList)) return joinRecords(ctx, pat, path, s || [], mList, tList);
    }
    return joinWhole(ctx, path, s, m, t);
  }
  /** A thing changed on both sides, of which one side's stands whole. */
  function joinWhole(ctx, path, s, m, t) {
    // a thing taken whole that the two sides changed to the same thing, each stamping it at its own moment: the later, and nothing is said
    if (isObj(m) && isObj(t)) {
      const bare = o => { const out = { ...o }; for (const k of STAMPS) delete out[k]; return out; }, stamp = o => { for (const k of STAMPS) if (typeof o[k] === 'string') return o[k]; return ''; };
      if (same(bare(m), bare(t))) return stamp(m) > stamp(t) ? m : t;
      // and one that a side holds as the start held it, but for its stamp, that side did not change: the other side's. (Undo meets
      // this: another device made the very change the step made, at its own moment, so the record now is the step's but for the stamp.)
      if (isObj(s)) { if (same(bare(s), bare(t))) return m; if (same(bare(s), bare(m))) return t; }
    }
    said(ctx, { kind: 'same-box', path, mine: m, theirs: t });
    return t;
  }
  function joinObject(ctx, pat, path, s, m, t, special) {
    const out = {};
    for (const key of [...Object.keys(t), ...Object.keys(m).filter(k => !Object.prototype.hasOwnProperty.call(t, k))]) {
      const value = special && Object.prototype.hasOwnProperty.call(special, key) ? special[key] : join(ctx, pat ? pat + '.' + esc(key) : esc(key), path.concat(key), s[key], m[key], t[key]);
      if (value !== undefined) { if (key === '__proto__') Object.defineProperty(out, key, { value, enumerable: true, writable: true, configurable: true }); else out[key] = value; }
    }
    return out;
  }
  /**
   * Some of what a pick keeps is said about it and is no change of it: the word for what it was grown for, given when that setting
   * changes (#771) and taken off by an Undo; that it was left short; and the rows it was picked from, which a join adds where the other
   * device recorded them. A pick taken back on one device while the other did no more than that is taken back: it would else count
   * beside the one recorded in its place.
   */
  const PICKS = /(^|\.)harvestEntries(\[\])?$/, SAID = ['use', 'part', 'left'];
  function untouched(pat, was, now) {
    if (same(was, now)) return true;
    if (!PICKS.test(pat) || !isObj(was) || !isObj(now)) return false;
    const before = { ...was }, after = { ...now };
    for (const k of SAID) if (was[k] === undefined || now[k] === undefined) { delete before[k]; delete after[k]; }
    return same(before, after);
  }
  /**
   * A harvest put right on one device (js/recording.js `correct` stamps it) while the other did no more than say something about it: the
   * correction stands, whichever side saved first, and takes what was said along. Without this the cloud's copy would stand whole, and the mistyped amount could come back.
   */
  function joinPick(ctx, pat, path, s, m, t) {
    const put = x => isObj(x) && (isObj(s) ? x.updatedAt !== s.updatedAt : typeof x.updatedAt === 'string');   // or a correction undone
    if (put(m) === put(t)) return joinWhole(ctx, path, s, m, t);
    const [right, other] = put(m) ? [m, t] : [t, m];
    // a harvest neither began from (a helper's, taken in on both) is as it was sent on the side that did not put it right
    if (isObj(s) && !untouched(pat, s, other)) return joinWhole(ctx, path, s, m, t);
    const out = { ...right }, was = isObj(s) ? s : {};
    for (const k of SAID) if (same(right[k], was[k]) && !same(other[k], was[k])) {
      if (other[k] === undefined) delete out[k]; else out[k] = other[k];
    }
    return out;
  }
  function joinRecords(ctx, pat, path, s, m, t) {
    const S = new Map(s.map(x => [x.id, x])), M = new Map(m.map(x => [x.id, x])), T = new Map(t.map(x => [x.id, x])), out = [];
    for (const rec of t) {
      const here = [...path, '#' + rec.id];
      if (M.has(rec.id)) {
        const sr = S.get(rec.id);
        const mr = M.get(rec.id);
        const mDel = isObj(sr) && sr.deleted !== true && isObj(mr) && mr.deleted === true;
        const tDel = isObj(sr) && sr.deleted !== true && isObj(rec) && rec.deleted === true;
        if (mDel && !tDel && !same(sr, rec)) {
          out.push(rec);
          said(ctx, { kind: 'kept', path: here, id: rec.id, removedBy: 'mine' });
        } else if (tDel && !mDel && !same(sr, mr)) {
          out.push(mr);
          said(ctx, { kind: 'kept', path: here, id: rec.id, removedBy: 'theirs' });
        } else {
          out.push(join(ctx, pat + '[]', here, sr, mr, rec));
        }
      }
      else if (!S.has(rec.id)) out.push(rec);                                    // the cloud added it
      else if (!untouched(pat, S.get(rec.id), rec)) { out.push(rec); said(ctx, { kind: 'kept', path: here, id: rec.id, removedBy: 'mine' }); }   // taken out here, changed there: it stays, as changed
    }
    for (const rec of m) {
      if (T.has(rec.id)) continue;
      const here = [...path, '#' + rec.id];
      if (!S.has(rec.id)) out.push(rec);                                         // this device added it
      else if (!untouched(pat, S.get(rec.id), rec)) { out.push(rec); said(ctx, { kind: 'kept', path: here, id: rec.id, removedBy: 'theirs' }); }
    }
    return out;
  }

  // ───────────────────────────── a planting, and the work recorded on it ─────────────────────────────
  const flowOf = p => (isObj(p) && isObj(p.workflow) ? p.workflow : {});
  const linesOf = (p, key) => { const list = flowOf(p)[key]; return Array.isArray(list) ? list : []; };
  const doneOf = p => (isObj(p) && isObj(p.done) ? p.done : {});
  /** A planting whose record of work this script cannot read is joined by shape alone. */
  const readable = p => (p.done == null || isObj(p.done)) && (p.workflow == null || (isObj(p.workflow) && ['history', 'seedUse'].every(k => p.workflow[k] == null || Array.isArray(p.workflow[k]))));
  const kindOf = line => (isObj(line) ? line.kind : undefined), batchOf = line => (isObj(line) && line.batchId != null ? line.batchId : null);
  const isAgain = line => isObj(line) && line.source === 'again';   // seed sown again into a tray already sown: no line of history names it
  /** The sowing a line of history names, if it names one. */
  const sowingOf = line => (isObj(line) && isObj(line.sowingReview) && line.sowingReview.batchId != null ? line.sowingReview.batchId : null);
  /** A job as it is recorded on a planting: its day, and the line of history that recorded it (the last line of its kind, when that is a completion). */
  function jobOf(p, kind) {
    const date = doneOf(p)[kind];
    if (date == null) return null;
    const history = linesOf(p, 'history');
    let line = null;
    for (let i = history.length - 1; i >= 0; i--) { const x = history[i]; if (kindOf(x) === kind) { line = x.action === 'complete' ? x : null; break; } }
    return { date, line };
  }
  /**
   * A job's lines without those written when a sowing's packet was put right (js/seedlib.js, correctSowing): they moved its seed and never
   * the planting, whose place and day follow from the lines that are left. The last of these, where it recorded the job, is `lastOf`.
   */
  const told = lines => lines.filter(x => !(isObj(x) && x.corrected === true));
  const lastOf = lines => { const x = told(lines).at(-1); return isObj(x) && x.action === 'complete' ? x : null; };
  /** The parts of a sowing that stand on one side's lines (js/sowing.js, partsSown). */
  const partsIn = lines => lines.filter(x => isObj(x) && x.action === 'part' && !lines.some(y => isObj(y) && y.action === 'clear-work' && y.part === x.part));
  /** The last of them that is not among the other side's. */
  const stoppedOf = (lines, other) => partsIn(lines).filter(x => !other.some(y => same(x, y))).at(-1) || null;
  const sameJob = (a, b) => (!a && !b) || (!!a && !!b && same(a.date, b.date) && same(a.line, b.line));
  /** Lines as a bag that can be taken from one at a time. */
  const bagOf = lines => { const bag = new Map(); for (const x of lines) { const k = canon(x); bag.set(k, (bag.get(k) || 0) + 1); } return bag; };
  const take = (bag, x) => { const k = canon(x), n = bag.get(k) || 0; if (n) bag.set(k, n - 1); return n > 0; };
  /** Does list `a` begin list `b`, and stop short of its end? */
  const begins = (a, b) => a.length < b.length && a.every((x, i) => same(x, b[i]));
  /** Is `b` list `a` carried on, or `a` itself? A side that took lines out (an undo) has not carried on. */
  const carriesOn = (a, b) => same(a, b) || begins(a, b);

  /**
   * The work of one planting, joined job by job. For each kind of job (sow, pot up, harden off, plant out …) each side has a
   * story: the lines of that kind in the planting's history, and the day it stands recorded on, if any. One side's story
   * stands whole:
   *   only one side's story differs from the start       that side's
   *   one side's story begins the other's and stops      the longer one: that device had seen all the other holds, and went on
   *                                                      (a sowing sent, its answer lost, then taken back here)
   *   the two differ, and neither begins the other       the cloud's, and this device's is dropped whole: its lines, its day,
   *                                                      the seed it drew. Reported, unless this device left the job as it found it.
   * Two different jobs recorded one on each side both stand, unless together they are in an order the planner refuses (planted
   * out before it was sown): then the cloud's stands and this device's is dropped, and reported.
   */
  function joinPlanting(ctx, pat, path, s, m, t) {
    if (!isObj(m) || !isObj(t) || (s != null && !isObj(s))) { said(ctx, { kind: 'same-box', path, mine: m, theirs: t }); return t; }
    const s0 = s || {};
    if (![s0, m, t].every(readable)) return joinObject(ctx, pat, path, s0, m, t);
    const id = t.id, hs = linesOf(s0, 'history'), hm = linesOf(m, 'history'), ht = linesOf(t, 'history');
    const kinds = new Set([...Object.keys(doneOf(t)), ...Object.keys(doneOf(m)), ...Object.keys(doneOf(s0)), ...[...ht, ...hm, ...hs].map(kindOf).filter(k => typeof k === 'string')]);
    const side = new Map(), jobs = new Map(), of = (list, kind) => list.filter(x => kindOf(x) === kind);
    for (const kind of kinds) {
      const js = jobOf(s0, kind), jm = jobOf(m, kind), jt = jobOf(t, kind), ks = of(hs, kind), km = of(hm, kind), kt = of(ht, kind);
      const mineSame = sameJob(js, jm) && same(ks, km), theirsSame = sameJob(js, jt) && same(ks, kt);
      let who = 't';
      if (mineSame || (sameJob(jm, jt) && same(km, kt))) who = 't';
      else if (theirsSame || (carriesOn(ks, kt) && begins(kt, km))) who = 'm';
      else {
        // a sowing stopped part-way here, which the cloud's side has not seen, is work that goes too, and so is taking back a part that stands there
        const part = stoppedOf(km, kt), back = partsIn(kt).some(x => [...ks, ...km].some(y => same(x, y)) && !partsIn(km).some(y => same(x, y)));
        if (!(carriesOn(ks, km) && begins(km, kt)) && (part || back || !sameJob(jm, js))) said(ctx, { kind: 'recorded-twice', path, id, job: kind, mine: jm ? jm.date : part ? part.date : null, theirs: jt ? jt.date : (stoppedOf(kt, []) || {}).date || null });
      }
      // The same story on both sides (a recording sent, its answer lost, the page then carried on) is one that both have seen.
      // For the planting's place and day the stories are read without a packet put right: two that differ in that alone are the same.
      const day = job => job && job.date, settled = same(day(jm), day(jt)) && same(told(km), told(kt));
      side.set(kind, who); jobs.set(kind, { jm, jt, settled, theirsSame, last: jt ? lastOf(kt) : null });
    }
    // a failed mark and work recorded after its day, one on each side, are an order the planner refuses too (it takes no work
    // after a planting failed, nor a failure day before its last work): the cloud's stands and this device's is dropped, reported.
    // The mark is one fact taken whole (WHOLE); which side's stands is worked out as joinObject would.
    const fs = s0.failed, fm = m.failed, ft = t.failed, markOn = f => (isObj(f) && typeof f.on === 'string' ? f.on : null);
    const markWho = same(fm, ft) ? 'both' : same(fs, fm) ? 't' : same(fs, ft) ? 'm' : 't';
    let failedDrop = false;
    if (markWho === 't' && markOn(ft)) for (const kind of kinds) {   // the cloud's mark: this device's later work goes
      const j = jobs.get(kind);
      if (side.get(kind) === 'm' && j.jm && String(j.jm.date) > markOn(ft)) {
        said(ctx, { kind: 'failed-before-work', path, id, job: kind, on: markOn(ft), whose: 'theirs', work: String(j.jm.date) });
        side.set(kind, 't');
        failedDrop = true;
      }
    }
    // two jobs that stand from different sides, in an order the planner refuses on one device: the cloud's stands
    // until nothing moves: a job given back to the cloud's side can then be out of order with another
    for (let moved = true; moved;) { moved = false; for (const [first, second] of ctx.order) {
      if (!side.has(first) || !side.has(second) || side.get(first) === side.get(second)) continue;
      const day = kind => { const j = jobs.get(kind), job = side.get(kind) === 'm' ? j.jm : j.jt; return job ? String(job.date) : null; };
      if (day(first) == null || day(second) == null || day(first) <= day(second)) continue;
      if (seeds().unheld(first, second, m, t)) continue;   // a potting up that was put off may be recorded after what follows it (#782)
      const kind = side.get(first) === 'm' ? first : second, j = jobs.get(kind);
      said(ctx, { kind: 'recorded-twice', path, id, job: kind, mine: j.jm ? j.jm.date : null, theirs: j.jt ? j.jt.date : null, against: kind === first ? second : first });
      side.set(kind, 't'); moved = true;
    } }
    // this device's mark, before work the cloud's record holds: the mark goes, and the cloud's (none, or its own) stands
    let markGoes = false;
    if (markWho === 'm' && markOn(fm)) for (const kind of kinds) {
      const j = jobs.get(kind), job = side.get(kind) === 'm' ? j.jm : j.jt;
      if (side.get(kind) === 't' && job && String(job.date) > markOn(fm) && !markGoes) { said(ctx, { kind: 'failed-before-work', path, id, job: kind, on: markOn(fm), whose: 'mine', work: String(job.date) }); markGoes = true; }
    }
    const done = {};
    let mineStands = false, theirsRecorded = false;
    for (const kind of kinds) {
      const { jm, jt, settled, theirsSame } = jobs.get(kind), who = side.get(kind), job = who === 'm' ? jm : jt;
      if (job) done[kind] = job.date;
      // where the two stories differ, the side whose story stands has the planting's place and day: a job recorded there may have
      // pushed the day, one taken back there may have put it back, and a story that goes takes the day it left with it. A cloud that
      // did nothing to the job, and stands because this device's work came after its failed mark, has said nothing of either.
      if (!settled && who === 'm') mineStands = true;
      if (!settled && who === 't' && !theirsSame) theirsRecorded = true;
    }
    // which side's record of each sowing stands: the seed lines below follow it, and so do the lots (settleStock)
    const sowing = new Map();
    for (const x of [...hs, ...hm, ...ht]) if (sowingOf(x) != null && side.has(kindOf(x))) sowing.set(sowingOf(x), side.get(kindOf(x)));
    // Seed sown again has no line of history: its own seed lines tell its story. What one side changed is that side's. Where both did,
    // one undone as if it never was (no line left) goes first, then one taken back (a line of 0 seeds), and otherwise the cloud's stand.
    const us = linesOf(s0, 'seedUse'), um = linesOf(m, 'seedUse'), ut = linesOf(t, 'seedUse');
    for (const batch of new Set([...us, ...um, ...ut].filter(isAgain).map(batchOf).filter(b => b != null))) {
      const [ls, lm, lt] = [us, um, ut].map(list => list.filter(u => batchOf(u) === batch)), back = list => list.every(u => !(num(u.quantity) > 0));
      sowing.set(batch, same(lm, lt) || same(ls, lm) ? 't' : same(ls, lt) ? 'm' : !lt.length ? 't' : back(lm) ? 'm' : 't');
    }
    for (const [batch, who] of sowing) ctx.sowings.set(batch, who);
    // history: the cloud's lines in the cloud's order, without the lines of a job whose story is this device's and which this
    // device no longer has; then this device's lines of those jobs that the cloud's history lacks. Lines of no kind: by the bag.
    const loose = x => !side.has(kindOf(x)), mineHas = bagOf(hm.filter(x => side.get(kindOf(x)) === 'm')), gone = bagOf(minus(hs.filter(loose), hm.filter(loose)));
    const history = ht.filter(x => (loose(x) ? !take(gone, x) : side.get(kindOf(x)) === 't' || take(mineHas, x)));
    for (const x of hm) if (!loose(x) && side.get(kindOf(x)) === 'm' && take(mineHas, x)) history.push(x);
    history.push(...minus(minus(hm.filter(loose), hs.filter(loose)), ht.filter(loose)));
    // seed used: the lines of a sowing come from the side whose record of that sowing stands. Lines of no known sowing: by the bag.
    const whose = u => sowing.get(batchOf(u)), free = u => whose(u) === undefined;
    const goneUse = bagOf(minus(us.filter(free), um.filter(free)));
    const seedUse = [...ut.filter(u => (free(u) ? !take(goneUse, u) : whose(u) === 't')), ...um.filter(u => whose(u) === 'm'), ...minus(minus(um.filter(free), us.filter(free)), ut.filter(free))];
    const special = { done: Object.keys(done).length ? done : undefined };
    if (markGoes) special.failed = ft;
    if (isObj(m.workflow) || isObj(t.workflow)) {
      const own = { history: history.length || Array.isArray(flowOf(t).history) ? history : undefined, seedUse: seedUse.length ? seedUse : undefined };
      special.workflow = joinObject(ctx, pat + '.workflow', path.concat('workflow'), flowOf(s0), { history: [], seedUse: [], ...flowOf(m) }, { history: [], seedUse: [], ...flowOf(t) }, own);
    }
    // Where it is and when: one value each. Where work was recorded on one side only, both are that side's, and a move the
    // other side made is reported, not applied. Where it was recorded on neither side, or on both (two different jobs), a
    // value only one side changed is that side's, and one both changed is the cloud's, reported.
    const recorder = theirsRecorded && !mineStands ? 't' : mineStands && !theirsRecorded ? 'm' : '';
    // A recording both sides hold that pushed the planting out moved its day on both: that day, and not the start's, is what each
    // side's day is measured from. (A sowing day set by hand goes when a recording pushes the planting, js/week.js.)
    // The last such push in the cloud's history is where the shared state left the day.
    let pushedTo = null;
    const sharedLines = [...kinds].map(kind => jobs.get(kind)).filter(j => j.settled && j.last && !hs.some(x => same(x, j.last))).map(j => j.last);   // added since the start: a push the start holds is in the start's day already
    for (const x of ht) if (sharedLines.some(line => same(line, x)) && isObj(x.follow) && x.follow.to && !same(x.follow.from, x.follow.to)) pushedTo = x.follow.to;
    const shared = pushedTo ? { ...s0, date: pushedTo, sowOn: undefined } : s0;
    for (const [keys, what] of [[PLACE, 'place'], [TIME, 'day']]) {
      const s1 = what === 'day' ? shared : s0, at = p => keys.map(k => p[k]), ms = same(at(m), at(s1)), ts = same(at(t), at(s1)), mt = same(at(m), at(t)), shown = p => Object.fromEntries(keys.filter(k => p[k] !== undefined).map(k => [k, p[k]]));
      let from = t;
      if (what === 'day' && failedDrop && !mineStands) {
        if (!mt && !ms) {
          said(ctx, { kind: 'move-not-applied', path, id, what, whose: 'mine', mine: shown(m), theirs: shown(t) });
        }
      }
      else if (recorder === 't') { if (!mt && !ms) said(ctx, { kind: 'move-not-applied', path, id, what, whose: 'mine', mine: shown(m), theirs: shown(t) }); }
      else if (recorder === 'm') { from = m; if (!mt && !ts) said(ctx, { kind: 'move-not-applied', path, id, what, whose: 'theirs', mine: shown(m), theirs: shown(t) }); }
      else if (mt || ms) from = t;
      else if (ts) from = m;
      else if (theirsRecorded) said(ctx, { kind: 'move-not-applied', path, id, what, whose: 'mine', mine: shown(m), theirs: shown(t) });
      else said(ctx, { kind: 'same-box', path: path.concat(what), keys, mine: shown(m), theirs: shown(t) });
      for (const key of keys) special[key] = from[key];
    }
    together(ctx, pat, path, s0, m, t, special);
    if (recorder && done.sow && !doneOf(s0).sow) {
      const sown = recorder === 'm' ? m : t, unsown = recorder === 'm' ? t : m;
      if (doneOf(sown).sow && !doneOf(unsown).sow && sameTraySlot(s0, unsown)
        && (!sown.liveTray || sameTraySlot(s0, sown)) && s0.bedId === sown.bedId && s0.bedId === unsown.bedId) {
        const changed = key => !same(unsown[key], s0[key]) && !same(unsown[key], sown[key]);
        // The same week can acquire a different ready day when the other device edits the plan's opening date.
        // Keep the link as recorded, or let settleTrays restore it if that device deleted the demand plan.
        special.liveTray = sown.liveTray;
        if (TRAY_DEMAND.some(changed)) {
          for (const key of TRAY_DEMAND) special[key] = sown[key];
          said(ctx, { kind: 'move-not-applied', path, id, what: 'tray-demand', whose: recorder === 'm' ? 'theirs' : 'mine' });
        }
      }
    }
    return joinObject(ctx, pat, path, s0, m, t, special);
  }

  // ───────────────────────────── seed on hand ─────────────────────────────
  const stockOf = plan => (isObj(plan) && isObj(plan.seedInventory) ? plan.seedInventory : null);
  const listOf = (obj, key) => (obj && Array.isArray(obj[key]) ? obj[key].filter(isObj) : []);
  /**
   * The sowing an entry of the change log belongs to: a recorded sowing drawing on a lot, or one taken back. These are the
   * planner's own words for the two (js/seedlib.js); a check holds the two scripts to them. The third is written here only:
   * what a sowing drew beyond what a lot held, when two devices together drew more (settleStock).
   */
  function batchIn(e) {
    const reason = String(e.reason || ''), found = e.kind === 'use' ? /^Reviewed sowing (\S+): /.exec(reason) : e.kind === 'count' ? /^Sowing (\S+) taken back: /.exec(reason) || /^Joined: sowing (\S+) drew /.exec(reason) : null;
    return found ? found[1] : null;
  }
  const changeOf = e => (e.kind !== 'split' && e.kind !== 'pour' && isObj(e.before) && isObj(e.after) ? round6(num(e.after.quantity) - num(e.before.quantity)) : 0);   // packets set apart or poured into one are counted by setApart
  /**
   * What each lot has gained or lost by packets set apart: lot id -> amount. Of an order that comes in part, the packets still on
   * the way become a lot of their own, which says which lot it came off and with how much (js/seedlib.js, receiveLot). A side that
   * took in the whole order, or took the step back, holds the same seed in one lot. So a count is carried from one side to the
   * joined plan with the difference between the two in this, and never as a change made to the lot. Packets poured into one are the
   * other way round: the new lot says which lots are in it and what each brought (pourLots there).
   */
  const partsOf = lot => listOf(lot, 'pouredFrom').filter(x => usable(x.id));
  const ONCE = 'Joined: poured on two devices, counted once';
  function setApart(inv) {
    const out = new Map(), add = (id, n) => out.set(id, round6((out.get(id) || 0) + n));
    for (const lot of listOf(inv, 'lots')) if (usable(lot.splitFrom)) { add(lot.id, num(lot.splitQuantity)); add(lot.splitFrom, -num(lot.splitQuantity)); }
    for (const lot of listOf(inv, 'lots')) for (const x of partsOf(lot)) { add(lot.id, num(x.quantity)); add(x.id, -num(x.quantity)); }
    return id => out.get(id) || 0;
  }
  /** What each sowing has taken from each lot, less what a take-back put back, as one side's change log has it: 'sowing lot' -> amount (zero or less). */
  function sowingsOf(inv) {
    const out = new Map();
    for (const e of listOf(inv, 'adjustments')) { const batch = batchIn(e), d = batch == null || e.lotId == null ? 0 : changeOf(e); if (d) { const key = batch + '\u0000' + e.lotId; out.set(key, round6((out.get(key) || 0) + d)); } }
    return out;
  }
  /**
   * What one side did to each lot's count, other than by a sowing, that the other side's log does not hold: lot id -> amount.
   * Entries the side has and neither the other nor the start has count as made; entries of the start that the other still
   * has and the side no longer has count as taken back (an undo). `all` counts the sowings too.
   */
  function ownChanges(side, other, start, all) {
    const has = inv => new Set(listOf(inv, 'adjustments').map(e => e.id)), mine = has(side), theirs = has(other), first = has(start), out = new Map();
    const add = (e, sign) => { if (!usable(e.id) || e.lotId == null || (!all && batchIn(e) != null)) return; const d = changeOf(e); if (d) out.set(e.lotId, round6((out.get(e.lotId) || 0) + sign * d)); };
    for (const e of listOf(side, 'adjustments')) if (!theirs.has(e.id) && !first.has(e.id)) add(e, 1);   // an entry of the start that the other side lacks is one the other side took back, not one this side made
    for (const e of listOf(start, 'adjustments')) if (theirs.has(e.id) && !mine.has(e.id)) add(e, -1);
    return out;
  }
  /**
   * The same seed poured on both devices: packets that only one side has, with a bought lot in common, however many pours ago. What a
   * grower counted in them beside what the lots were said to hold (84 in them, 80 counted), as they were poured or on the card after, is
   * one finding, so one side's stands whole: that of the side that counted, and the cloud's where both did. A count from before gives way
   * where its pour was undone and the same lots were poured again. Counts that do not cover the very same lots can't be told apart, nor
   * a count that has since been turned into grams: then the join is left, and the grower is asked which plan to keep.
   * packet id -> { found, say, second }: what its count goes without, what there is to say where the two differ, and whether its seed is
   * the seed of a packet on the other side.
   */
  function pouredTwice(start, mine, theirs, plan) {
    const [iS, iM, iT] = [start, mine, theirs].map(stockOf), known = new Set(listOf(iS, 'lots').map(l => l.id)), joined = new Set(listOf(stockOf(plan), 'lots').map(l => l.id)), out = new Map();
    const lines = (inv, id) => listOf(inv, 'adjustments').filter(e => e.lotId === id && (e.kind === 'count' || e.kind === 'details') && batchIn(e) == null && isObj(e.before) && isObj(e.after));
    const sum = list => round6(list.reduce((n, x) => n + x, 0)), found = (inv, id) => sum(lines(inv, id).map(changeOf));
    const alone = (side, other) => {
      const there = new Set(listOf(other, 'lots').map(l => l.id)), all = new Map(listOf(side, 'lots').map(l => [l.id, l]));
      const within = (lot, seen) => { for (const { id } of partsOf(lot)) if (!seen.has(id)) { seen.add(id); if (all.has(id)) within(all.get(id), seen); } return seen; };
      return listOf(side, 'lots').filter(l => usable(l.id) && l.deleted !== true && !there.has(l.id) && partsOf(l).length).map(l => {
        const inIt = within(l, new Set()), log = lines(side, l.id), last = log.filter(e => e.reason !== ONCE && changeOf(e)).pop() || listOf(side, 'adjustments').find(e => e.lotId === l.id && e.kind === 'pour' && e.before == null), n = found(side, l.id);
        return { id: l.id, side, unit: l.unit, inIt, bought: [...inIt].filter(id => !partsOf(all.get(id)).length), found: n, counted: !near(n, known.has(l.id) ? found(iS, l.id) : 0),
          said: last && isObj(last.after) && !(near(num(l.quantity), 0) && log.some(e => e.reason === ONCE)) && !near(sum(partsOf(l).map(x => num(x.quantity))), 0) ? num(last.after.quantity) : 0, turned: log.some(e => e.before.unit && e.after.unit && e.before.unit !== e.after.unit) };
      });
    };
    let left = [...alone(iM, iT), ...alone(iT, iM)];
    while (left.length) {
      const same = [left.shift()], seed = new Set(same[0].bought);
      for (let k = 0; k < left.length; k++) if (left[k].bought.some(id => seed.has(id))) { const [x] = left.splice(k, 1); same.push(x); x.bought.forEach(id => seed.add(id)); k = -1; }
      const here = same.filter(x => x.side === iM), there = same.filter(x => x.side === iT);
      if (!here.length || !there.length) continue;
      const lots = g => [...new Set(g.flatMap(x => x.bought))].sort().join('\u0000'), bears = x => x.counted || !near(x.found, 0), [seenHere, seenThere] = [here, there].map(g => lots(g.filter(bears)));
      const newHere = here.some(x => x.counted), newThere = there.some(x => x.counted), both = newHere && newThere, old = !newHere && !newThere;
      const alike = seenHere && seenThere ? seenHere === seenThere && !old : !old || !(seenHere || seenThere) || lots(here) === lots(there);
      const less = both ? here : newHere ? there : newThere ? here : seenThere ? there : here, stands = less === here ? there : here;
      // a count that stands has to be on a packet of the joined plan: one whose pour the other device undid may be out of it
      if (!alike || same.some(x => x.turned || x.unit !== same[0].unit) || stands.some(x => bears(x) && !joined.has(x.id))) throw new Error('Both devices poured the same seed packets into one, and their counts can’t be joined.');
      const outer = g => sum(g.filter(x => !g.some(y => y.inIt.has(x.id))).map(x => x.said)), differ = both && !near(sum(here.map(x => x.found)), sum(there.map(x => x.found)));
      less.forEach(x => out.set(x.id, { found: x.found, say: null, second: true }));
      if (differ) out.get(less.find(x => x.counted).id).say = { mine: outer(here), theirs: outer(there) };
    }
    return out;
  }
  /**
   * The count each lot of the joined plan should hold: lot id -> { q, clash, mine, theirs, twice }. `sowingStands(batch, lotId, s, m, t)`
   * says what a sowing has taken from a lot in the joined plan, given what each side's log says it took.
   * A lot both sides hold starts from the cloud's count; one only this device holds, from this device's.
   */
  function counts(start, mine, theirs, plan, sowingStands) {
    const iS = stockOf(start), iM = stockOf(mine), iT = stockOf(theirs), out = new Map();
    const lotsM = new Map(listOf(iM, 'lots').map(l => [l.id, l])), lotsT = new Map(listOf(iT, 'lots').map(l => [l.id, l]));
    const nS = sowingsOf(iS), nM = sowingsOf(iM), nT = sowingsOf(iT), fromTheirs = new Map(), fromMine = new Map();
    for (const key of new Set([...nS.keys(), ...nM.keys(), ...nT.keys()])) {
      const [batch, lotId] = key.split('\u0000'), s = nS.get(key) || 0, m = nM.get(key) || 0, t = nT.get(key) || 0, said = sowingStands(batch, lotId, s, m, t), stands = said === 'm' ? m : said === 't' ? t : said;
      fromTheirs.set(lotId, round6((fromTheirs.get(lotId) || 0) + stands - t)); fromMine.set(lotId, round6((fromMine.get(lotId) || 0) + stands - m));
    }
    const mineOnly = ownChanges(iM, iT, iS, false), theirsOnly = ownChanges(iT, iM, iS, false), apart = setApart(stockOf(plan)), apartM = setApart(iM), apartT = setApart(iT);
    for (const lot of listOf(stockOf(plan), 'lots')) {
      const lt = lotsT.get(lot.id), lm = lotsM.get(lot.id), base = lt || lm;
      if (!base || !usable(lot.id)) continue;
      let own = lt && lm ? mineOnly.get(lot.id) || 0 : 0, clash = false;   // a lot only this device holds already carries this device's changes in its count
      if (own && theirsOnly.get(lot.id)) { own = 0; clash = true; }   // counted by hand on both sides: the cloud's count stands
      out.set(lot.id, { q: round6(num(base.quantity) + own + ((lt ? fromTheirs : fromMine).get(String(lot.id)) || 0) + apart(lot.id) - (lt ? apartT : apartM)(lot.id)), clash, mine: lm, theirs: lt, counted: theirsOnly.get(lot.id) ? lt : own ? lm : null });
    }
    for (const [id, twice] of pouredTwice(start, mine, theirs, plan)) { const to = out.get(id); if (to) Object.assign(to, { q: round6(to.q - twice.found), twice }); }
    return out;
  }
  /** The lot, marked as an estimate or not. One that is so already is handed back as it is. */
  const markAbout = (lot, is) => { if (is === (lot.about === true)) return lot; const { about, ...rest } = lot; return is ? { ...rest, about: true } : rest; };
  /** A sowing neither side's planting spoke for in this merge (its planting was changed on one side only, or is gone): what only one side changed is that side's. */
  const byLog = (s, m, t) => (near(m, s) ? t : near(t, s) ? m : t);
  /** Set each lot's count. A lot that would go below zero is left at zero, and the seed it could not cover is kept on its sowing as seed used without a counted lot. */
  function settleStock(ctx, start, mine, theirs, plan) {
    const inv = stockOf(plan);
    if (!inv || !Array.isArray(inv.lots)) return plan;
    // this device's own log must account for its counts: if it does not, the arithmetic below would lose a change without a word
    const iS = stockOf(start), iM = stockOf(mine);
    if (iM) {
      const was = new Map(listOf(iS, 'lots').map(l => [l.id, l])), did = ownChanges(iM, iS, iS, true), apart = setApart(iM), apartS = setApart(iS);
      for (const lot of listOf(iM, 'lots')) { const before = was.get(lot.id); if (before && !near(num(lot.quantity), num(before.quantity) + (did.get(lot.id) || 0) + apart(lot.id) - apartS(lot.id))) throw new Error('The seed on hand here does not follow its own record of changes.'); }
    }
    let plantings = plan.plantings;
    const theirsById = new Map(listOf(theirs, 'plantings').map(p => [p.id, p])), iT = stockOf(theirs);
    // Seeds set apart can't be taken off grams. A lot turned to another unit on one side while the other set packets apart from it,
    // or took that back, is for the grower to settle: the two plans are not joined.
    const lotsBy = inv => new Map(listOf(inv, 'lots').map(l => [l.id, l])), was = lotsBy(iS), apartIn = [iS, iM, iT].map(setApart);
    for (const [turned, other] of [[iM, 2], [iT, 1]]) for (const [id, lot] of lotsBy(turned)) {
      const before = was.get(id);
      if (before && lot.unit !== before.unit && !near(apartIn[other](id), apartIn[0](id))) throw new Error('A seed packet was turned to another unit on one device while part of its order came, or it was poured into another packet, on the other.');
    }
    // Whose record of each sowing stands, so that what it took, and the lines of the change log that say so, come from one side.
    //   its planting was joined in this merge    the side whose story of that job stood (joinPlanting)
    //   its planting is in the joined plan       the side whose log agrees with the seed lines the planting ended up with
    //                                            (a planting kept because one side took it out and the other changed it)
    //   its planting is in no plan               what only one side changed is that side's (a planting removed after it was sown)
    const net = (inv, batch) => { let n = 0; for (const e of listOf(inv, 'adjustments')) if (batchIn(e) === batch && e.lotId != null) n = round6(n + changeOf(e)); return n; };
    const home = new Map(), lines = new Map();
    for (const side of [start, mine, theirs, plan]) for (const p of listOf(side, 'plantings')) {
      for (const x of linesOf(p, 'history')) if (sowingOf(x) != null) home.set(String(sowingOf(x)), p.id);
      for (const u of linesOf(p, 'seedUse')) if (isAgain(u) && batchOf(u) != null) home.set(String(batchOf(u)), p.id);
    }
    const placed = new Set(listOf(plan, 'plantings').map(p => p.id));
    for (const p of listOf(plan, 'plantings')) for (const u of linesOf(p, 'seedUse')) if (isObj(u) && u.lotId != null && batchOf(u) != null) lines.set(String(batchOf(u)), round6((lines.get(String(batchOf(u))) || 0) - num(u.quantity)));
    const startIds = new Set(listOf(iS, 'adjustments').map(e => e.id)), sideOf = new Map(), unlinked = [];
    for (const e of [...listOf(iS, 'adjustments'), ...listOf(iM, 'adjustments'), ...listOf(iT, 'adjustments')]) {
      const batch = batchIn(e);
      if (batch == null || sideOf.has(batch)) continue;
      const known = ctx.sowings.get(batch), sN = net(iS, batch), mN = net(iM, batch), tN = net(iT, batch);
      // where both sides' logs would do, the side that has lines of this sowing the start lacks (recorded and taken back there)
      const fresh = inv => listOf(inv, 'adjustments').some(x => batchIn(x) === batch && !startIds.has(x.id)), tie = () => (fresh(iM) && !fresh(iT) ? 'm' : 't');
      const want = lines.get(batch) || 0, t = near(tN, want), m = near(mN, want);
      // the log of the side that stands can say more than its lines do: seed taken back after its lot was gone went onto no lot
      if (known) sideOf.set(batch, t === m ? known : t ? 't' : 'm');
      else if (placed.has(home.get(batch))) sideOf.set(batch, t && m ? tie() : t ? 't' : m ? 'm' : 't');
      else {
        const who = near(mN, sN) && near(tN, sN) ? tie() : near(mN, sN) ? 't' : near(tN, sN) ? 'm' : 't';
        sideOf.set(batch, who);
        if (!home.has(batch) && !near(who === 'm' ? mN : tN, sN)) unlinked.push({ batch, whose: who === 'm' ? 'mine' : 'theirs' });
      }
    }
    // a sowing recorded on a planting that its side then took out, where the other side kept the planting: the seed stays used, and it is said
    const kept = ctx.report.items.filter(x => x.kind === 'kept' && Array.isArray(x.path) && x.path[0] === 'plantings');
    for (const u of unlinked) if (kept.some(k => k.removedBy === u.whose)) said(ctx, { kind: 'sowing-of-removed-planting', path: ['seedInventory'], batch: u.batch, whose: u.whose, planting: kept.filter(k => k.removedBy === u.whose).map(k => k.id) });
    // The lot some packets were set apart from can itself have gone back where it came from (an undo): they are then off that one.
    const cameOff = new Map([iS, iM, iT].flatMap(x => listOf(x, 'lots').map(l => [l.id, l.splitFrom]))), here = new Set(listOf(inv, 'lots').map(l => l.id));
    // A packet stays with every lot that was poured into it: one that a device took back (an Undo) while the other's packet holds it is
    // kept too, or the seed would stand on the lots before it and in the packet after it.
    const held = [...inv.lots], from = [iT, iM].map(lotsBy);
    for (let i = 0; i < held.length; i++) for (const { id } of partsOf(held[i])) { const gone = here.has(id) ? null : from[0].get(id) || from[1].get(id); if (gone) { here.add(id); held.push(gone); } }
    const lots = held.map(lot => {
      let from = isObj(lot) ? lot.splitFrom : undefined;
      for (let n = cameOff.size; n > 0 && usable(from) && !here.has(from); n--) from = cameOff.get(from);
      return !usable(from) || from === lot.splitFrom ? lot : { ...lot, splitFrom: from };
    });
    const want = counts(start, mine, theirs, { ...plan, seedInventory: { ...inv, lots } }, batch => sideOf.get(batch) || 't');
    // The change log is joined record by record, so it holds both sides' lines for a sowing recorded on both. Only the lines of the
    // side whose record stands are kept, and a lot counted by hand on both keeps the cloud's count and the cloud's lines: so that the
    // joined plan's counts follow its own log, as a plan made on one device does, and it can be joined again.
    const idsIn = inv => new Set(listOf(inv, 'adjustments').map(e => e.id)), mineIds = idsIn(iM), theirIds = idsIn(iT);
    const clashed = new Set([...want].filter(([, to]) => to.clash).map(([lotId]) => lotId));
    let log = Array.isArray(inv.adjustments) ? inv.adjustments.filter(e => {
      if (!isObj(e)) return true;
      const batch = batchIn(e), keep = batch != null ? ((sideOf.get(batch) || 't') === 'm' ? mineIds.has(e.id) : theirIds.has(e.id)) : !(clashed.has(e.lotId) && mineIds.has(e.id) && !theirIds.has(e.id) && !startIds.has(e.id));
      if (!keep) ctx.report.dropped.push(e.id);   // the five tests are told, so that a line left out on purpose is not taken for one lost
      return keep;
    }) : inv.adjustments;
    // A packet one side took back (an Undo) and the join keeps, because the other side had changed it, keeps its lines too: the Undo
    // took them out, and without them its count would not follow the log.
    if (Array.isArray(log)) for (const [side, other] of [[iT, iM], [iM, iT]]) {
      const there = new Set(listOf(other, 'lots').map(l => l.id)), stays = new Set(listOf(side, 'lots').filter(l => !there.has(l.id) && here.has(l.id)).map(l => l.id)), has = new Set(log.map(e => isObj(e) && e.id));
      log = [...log, ...listOf(side, 'adjustments').filter(e => stays.has(e.lotId) && batchIn(e) == null && !has.has(e.id))];
    }
    // The two sides can draw on one order as different lots: all of it taken in on one, a packet of it on the other. A lot that is
    // drawn below zero then has its seed in the lots it is split from or into, and gets it back from them, by a change to how much
    // was split, before any of it is called short. So with packets poured into one here while the other device sowed from them: that
    // packet has as much less in it. And where both poured the same lots, each into a packet of its
    // own, the seed is in one of the two: a packet drawn below zero gets it back out of the other, by way of the lots in both.
    const brought = (lot, id, n) => ({ ...lot, pouredFrom: lot.pouredFrom.map(x => (isObj(x) && x.id === id ? { ...x, quantity: round6(num(x.quantity) + n) } : x)) });
    const evenOut = (i, short, via) => {
      let got = 0;
      const met = [...via, i];
      // where both devices poured the seed, the packet whose count was left out gives first: the other then holds what was counted in it
      const second = j => isObj(lots[j]) && !!((want.get(lots[j].id) || {}).twice || {}).second, order = [...lots.keys()].sort((a, b) => second(b) - second(a));
      for (const j of order) {
        if (!(short - got > 1e-6)) break;
        if (met.includes(j) || !isObj(lots[j]) || lots[j].deleted === true || lots[j].unit !== lots[i].unit) continue;
        const part = usable(lots[j].splitFrom) && lots[j].splitFrom === lots[i].id, whole = usable(lots[i].splitFrom) && lots[i].splitFrom === lots[j].id, to = want.get(lots[j].id);
        const poured = partsOf(lots[j]).some(x => x.id === lots[i].id);
        if (!(part || whole || poured) || !to) continue;
        if (to.q < short - got) to.q = round6(to.q + evenOut(j, short - got - to.q, met));
        const n = Math.min(Math.max(0, to.q), short - got), k = part ? j : i;
        if (!(n > 1e-6)) continue;
        to.q = round6(to.q - n); got = round6(got + n);
        if (poured) lots[j] = brought(lots[j], lots[i].id, -n);
        else lots[k] = { ...lots[k], splitQuantity: round6(num(lots[k].splitQuantity) + (part ? -n : n)) };
        if (to.q < 1e-6 && lots[j].status === 'ordered') lots[j] = { ...lots[j], status: 'usable', usable: true };   // it came with the other, so nothing more is on the way
      }
      for (const { id } of partsOf(lots[i])) {
        const j = short - got > 1e-6 ? lots.findIndex(l => isObj(l) && l.id === id) : -1, part = j < 0 || met.includes(j) || lots[j].unit !== lots[i].unit ? null : want.get(id);
        if (!part) continue;
        if (part.q < short - got) part.q = round6(part.q + evenOut(j, short - got - part.q, met));
        const n = Math.min(Math.max(0, part.q), short - got);
        if (!(n > 1e-6)) continue;
        part.q = round6(part.q - n); got = round6(got + n); lots[i] = brought(lots[i], id, n);
      }
      return got;
    };
    // the count left out of one of two pours gets its line in the log, so that the packet's count still follows it
    for (const lot of lots) {
      const { found, say } = (isObj(lot) && want.get(lot.id) || {}).twice || {};
      if (found && Array.isArray(log)) log = [...log, { id: `seed_adjustment_joined_${lot.id}_twice_${Math.round(Math.abs(found) * 1e6)}`, lotId: lot.id, at: null, kind: 'count', reason: ONCE, before: { ...lot, quantity: Math.max(0, found) }, after: { ...lot, quantity: Math.max(0, -found) } }];
      if (say) said(ctx, { kind: 'same-box', path: ['seedInventory', 'lots', '#' + lot.id, 'quantity'], ...say });
    }
    for (let i = 0; i < lots.length; i++) { const to = isObj(lots[i]) ? want.get(lots[i].id) : null; if (to && to.q < -1e-6) to.q = round6(to.q + evenOut(i, -to.q, [])); }
    // Seed that came back to a lot on one device (a sowing taken back, a recount) while the other poured it into a packet goes on into
    // that packet, and from there into the one that was poured into. A packet deleted, or counted in another unit, takes none.
    for (let again = lots.length, moved = true; moved && again > 0; again--) {
      moved = false;
      for (const lot of lots) {
        const from = isObj(lot) && lot.deleted !== true ? want.get(lot.id) : null;
        if (!from || !(from.q > 1e-6)) continue;
        const j = lots.findIndex(l => isObj(l) && l.deleted !== true && l.unit === lot.unit && want.has(l.id) && partsOf(l).some(x => x.id === lot.id));
        if (j < 0) continue;
        const to = want.get(lots[j].id);
        lots[j] = brought(lots[j], lot.id, from.q); to.q = round6(to.q + from.q); from.q = 0; moved = true;
      }
    }
    for (let i = 0; i < lots.length; i++) {
      const lot = lots[i], to = isObj(lot) ? want.get(lot.id) : null;
      if (!to) continue;
      let q = to.q;
      if (to.clash) said(ctx, { kind: 'same-box', path: ['seedInventory', 'lots', '#' + lot.id, 'quantity'], mine: to.mine.quantity, theirs: to.theirs.quantity });
      if (q < -1e-6) {
        // more was drawn on two devices than the lot held. What this device's sowings took beyond it becomes seed used without a counted lot.
        let short = round6(-q);
        const whole = short, beyond = new Map();
        plantings = plantings.slice();
        for (let j = plantings.length - 1; j >= 0 && short > 1e-6; j--) {
          const p = plantings[j], uses = linesOf(p, 'seedUse');
          if (!uses.some(u => isObj(u) && u.lotId === lot.id)) continue;
          const added = new Set(minus(uses, linesOf(theirsById.get(p.id), 'seedUse')).map(canon)), next = [];
          for (let k = uses.length - 1; k >= 0; k--) {
            const u = uses[k];
            if (!(short > 1e-6) || !isObj(u) || u.lotId !== lot.id || !added.has(canon(u))) { next.unshift(u); continue; }
            const part = Math.min(short, num(u.quantity)), left = round6(num(u.quantity) - part);
            short = round6(short - part);
            if (batchOf(u) != null) beyond.set(String(batchOf(u)), round6((beyond.get(String(batchOf(u))) || 0) + part));
            const loose = { ...u, lotId: null, quantity: part, untracked: true };
            if (left > 1e-6) next.unshift({ ...u, quantity: left }, loose); else next.unshift(loose);
          }
          plantings[j] = { ...p, workflow: { ...p.workflow, seedUse: next } };
        }
        said(ctx, { kind: 'seed-short', path: ['seedInventory', 'lots', '#' + lot.id], id: lot.id, short: whole, loose: round6(whole - short) });
        // And lines in the log, so that the lot's count still follows it: one for each sowing whose seed was made loose, which belongs
        // to that sowing (so that its draw in the log is its seed lines), and one for what no sowing of this side could take. Their
        // ids are made from what they record, so that two devices that join the same two plans write the same lines.
        if (Array.isArray(log)) {
          const n = log.filter(e => isObj(e) && e.lotId === lot.id).length, line = (tag, amount, reason) => ({ id: `seed_adjustment_joined_${lot.id}_${tag}_${n}_${Math.round(amount * 1e6)}`, lotId: lot.id, at: null, kind: 'count', reason, before: { ...lot, quantity: 0 }, after: { ...lot, quantity: amount } });
          const lines = [...beyond].map(([batch, amount]) => line(batch, amount, `Joined: sowing ${batch} drew ${amount} beyond the lot`));
          if (short > 1e-6) lines.push(line('rest', short, `Joined from two devices: more was drawn than the lot held (${short})`));
          log = [...log, ...lines];
        }
        q = 0;
      }
      if (!near(num(lot.quantity), q)) lots[i] = { ...lot, quantity: q };
      // whether it is an estimate goes with the count that stands
      if (to.counted) lots[i] = markAbout(lots[i], to.counted.about === true);
    }
    // A packet poured on one device while the other counted a lot that went into it takes that count in, so it is an estimate where a lot
    // in it is one. Where the packet was counted itself, as it was poured or after, its own count says. A lot whose seed has all gone out of
    // it makes it none, but doesn't make one that was an estimate sure: a join can take one lot's seed out by way of another.
    const byId = new Map(lots.filter(isObj).map(l => [l.id, l])), ownCount = new Set(listOf({ log }, 'log').filter(e => e.kind === 'count' && batchIn(e) == null && !String(e.id).startsWith('seed_adjustment_joined_')).map(e => e.lotId));
    const estimate = (lot, met) => (!partsOf(lot).length || ownCount.has(lot.id) ? lot.about === true : partsOf(lot).some(({ id, quantity }) => (num(quantity) > 1e-6 || lot.about === true) && byId.has(id) && !met.includes(id) && estimate(byId.get(id), [...met, id])));
    for (let i = 0; i < lots.length; i++) if (isObj(lots[i]) && partsOf(lots[i]).length) lots[i] = markAbout(lots[i], estimate(lots[i], [lots[i].id]));
    return { ...plan, plantings, seedInventory: { ...inv, lots, ...(Array.isArray(log) ? { adjustments: log } : {}) } };
  }

  /**
   * What waits to be placed, set against what is placed. A planting put on a bed on one side while the other changed it as it
   * waited would be both on a bed and waiting: placed wins. One put on a bed on one side and taken off the waiting list on
   * the other is on its bed: both are reported.
   */
  /**
   * One picking recorded on both devices counts once. A picking's id is its device's own, so one picking typed into two devices
   * that had not yet met is two records, and joined record by record Recorded harvest would count it twice. Of the pickings each
   * side recorded since the start, one of this device's and one of the cloud's that name the same planting, day, product and unit
   * and the same amounts count as one picking: the cloud's record stands, this device's leaves the list, and the report says so
   * (`picked-twice`, `dropped`). They may still be two pickings alike, so this device's is kept whole beside the list, in `pickedTwice`,
   * until the grower says (`held`; js/recording.js, settleTwice). Where the amounts differ they may be one picking typed twice or two (a morning's and an afternoon's): that is for
   * the grower to say, so both stay and the report says so (`conflict`). One to one: of two alike this device recorded, the
   * second stays.
   *
   * A picking the start held is one of these where a side changed it and the other took it back: put right on one device, and on the
   * other taken back and recorded again as it should be, it is one picking still, and nothing is asked. One of the two at least is
   * recorded since the start.
   *
   * A record can say which rows it was picked from (`part`). Two that say the same ground are one picking as above; two whose
   * ground doesn't meet are two pickings, whatever their amounts, and nothing is asked; two whose ground meets without being the
   * same are for the grower to say. Where only one of them says, the ground can't tell them apart, and the record that stands
   * takes what was said. So it is with a picking left short of what was asked (`left`): left on one device, it is left.
   */
  const pickKey = x => canon([x.plantingId, x.date, x.thing || '', x.unit]);
  const pickAmounts = x => [num(x.marketable), num(x.culls)];
  const amountsOf = x => ({ marketable: num(x.marketable), culls: num(x.culls) });
  const partOf = x => { const S = shape(); return S ? S.pickPart(x.part) : null; };
  const sameGround = (a, b) => same(partOf(a), partOf(b));
  const groundAgrees = (a, b) => !partOf(a) || !partOf(b) || sameGround(a, b);
  const groundApart = (a, b) => { const A = partOf(a), B = partOf(b); return !!A && !!B && !A.some(x => B.some(y => x.row === y.row && x.from < y.to && y.from < x.to)); };
  const samePick = (a, b) => pickKey(a) === pickKey(b) && groundAgrees(a, b) && pickAmounts(a).every((v, i) => near(v, pickAmounts(b)[i]));
  /**
   * The pickings of the start that one side took back, wherever each side had them: in the list, or beside it. Taking back the one that counts
   * moves another into the list, so in the list alone that one would look like a harvest recorded since. One that the other side changed
   * meanwhile, or said was a harvest of its own, is not among them. Where each side took back another record of one harvest and both still
   * count it, one of those stays: neither took back the harvest. Each argument is a plan's own records.
   */
  function picksTakenBack(s, m, t) {
    const beside = own => (isObj(own) && isObj(own.pickedTwice) ? own.pickedTwice : {}), all = own => new Map([...Object.entries(beside(own)).filter(([, x]) => x.answer !== 'both').map(([id, x]) => [id, x.pick]), ...listOf(own, 'harvestEntries').map(x => [x.id, x])]);
    const [S, M, T] = [s, m, t].map(all), both = own => id => (beside(own)[id] || {}).answer === 'both';
    const back = new Set([...S.keys()].filter(id => M.has(id) !== T.has(id) && untouched('lrfNext.harvestEntries', S.get(id), M.get(id) || T.get(id)) && !(!both(s)(id) && (both(m)(id) || both(t)(id)))));
    const listed = new Set([m, t].flatMap(own => listOf(own, 'harvestEntries').map(x => x.id))), groups = new Map();
    for (const [id, x] of Object.entries(beside(s))) if (x.answer !== 'both') groups.set(x.kept, [...(groups.get(x.kept) || []), id]);
    for (const [lead, ids] of groups) {
      const all = [lead, ...ids].filter(id => M.has(id) || T.has(id));
      if (all.length && all.every(id => back.has(id)) && [M, T].every(side => all.some(id => side.has(id)))) back.delete(ids.filter(id => listed.has(id)).sort()[0]);
    }
    return back;
  }
  function settlePickings(ctx, start, mine, theirs, plan) {
    const keepOf = p => (isObj(p) && isObj(p.lrfNextKeep) ? p.lrfNextKeep.keep : null), ids = list => new Set(list.map(x => x.id));
    const clean = (own, s, m, t, path) => {
      const back = picksTakenBack(s, m, t);
      if (back.size && isObj(own)) {
        own = { ...own };
        if (Array.isArray(own.harvestEntries)) own.harvestEntries = own.harvestEntries.filter(x => !(isObj(x) && back.has(x.id)));
        if (isObj(own.pickedTwice)) own.pickedTwice = Object.fromEntries(Object.entries(own.pickedTwice).filter(([id]) => !back.has(id)));
      }
      // the one that counted was put right on one device and taken back on the other, where one kept beside it took its place: it stays, so that
      // one goes back behind it, with what was said of it
      const beside = own => (isObj(own) && isObj(own.pickedTwice) ? own.pickedTwice : {}), inList = new Map(listOf(own, 'harvestEntries').map(x => [x.id, x]));
      for (const [id, x] of Object.entries(beside(s))) {
        const said = [x, beside(m)[id], beside(t)[id]].filter(isObj), last = said.filter(y => y.kept === x.kept).at(-1);
        if (inList.has(x.kept) && inList.has(id) && !beside(own)[id] && !said.some(y => y.answer === 'both') && untouched('lrfNext.harvestEntries', x.pick, inList.get(id))) own = { ...own, pickedTwice: { ...own.pickedTwice, [id]: said.find(y => y.answer) || last } };
      }
      // one put behind a record on one device, or answered there, while the other took that record back: behind the one that took its place
      if (isObj(own) && isObj(own.pickedTwice)) {
        const there = new Set([...listOf(own, 'harvestEntries').map(x => x.id), ...Object.keys(own.pickedTwice)]);
        for (const [id, x] of Object.entries(own.pickedTwice)) {
          if (x.answer === 'both' || there.has(x.kept)) continue;
          const now = [beside(m)[id], beside(t)[id]].map(y => (y || {}).kept).find(kept => there.has(kept)) || [s, m, t].flatMap(side => Object.entries(beside(side))).filter(([other, y]) => y.kept === x.kept && inList.has(other)).map(([other]) => other).sort()[0];
          if (now) own = { ...own, pickedTwice: { ...own.pickedTwice, [id]: recording().behind(x, now) } };
        }
      }
      own = recording().settleTwice(own);   // first, so that a picking already kept beside the list isn't paired again
      if (!isObj(own) || !Array.isArray(own.harvestEntries)) return own;
      const S = ids(listOf(s, 'harvestEntries')), M = ids(listOf(m, 'harvestEntries')), T = ids(listOf(t, 'harvestEntries'));
      // Only what is in the joined list is paired. Of what the start held, a record one side changed is there, and one it left alone is gone with
      // the other's taking back. A list that was joined as one value (a line without an id) is one side's alone, so the other has nothing in it.
      const O = ids(listOf(own, 'harvestEntries'));
      const fresh = (side, other) => listOf(side, 'harvestEntries').filter(x => !other.has(x.id) && O.has(x.id));
      const pairs = (x, y) => samePick(x, y) && !(S.has(x.id) && S.has(y.id));
      const newM = fresh(m, T), left = fresh(t, M);
      if (!newM.length || !left.length) return own;
      const gone = new Map(), taken = new Map(), held = {};
      let open = newM;
      // the two that say the same of the ground first, so that a record that says nothing of it doesn't take the place of one that does
      for (const pair of [(x, y) => pairs(x, y) && sameGround(x, y), pairs]) open = open.filter(x => {
        const i = left.findIndex(y => pair(x, y));
        if (i < 0) return true;
        const [y] = left.splice(i, 1);
        gone.set(x.id, y.id);
        // that it was taken back on one device and stays, as changed, is no longer all there is to say of it
        ctx.report.items = ctx.report.items.filter(k => !(k.kind === 'kept' && [x.id, y.id].includes(k.id) && same(k.path.slice(0, -1), path)));
        const adds = { ...(x.use !== undefined && y.use === undefined ? { use: x.use } : {}), ...(partOf(x) && !partOf(y) ? { part: x.part } : {}), ...(x.left === true && y.left !== true ? { left: true } : {}) };
        if (Object.keys(adds).length) taken.set(y.id, adds);
        const asks = !S.has(x.id) && !S.has(y.id), gave = Object.keys(adds).filter(key => key !== 'use');
        if (asks) held[x.id] = { kept: y.id, pick: x, ...(gave.length ? { gave } : {}) };
        said(ctx, { kind: 'picked-twice', path: path.concat('#' + y.id), id: y.id, plantingId: y.plantingId, date: y.date, unit: y.unit, kept: [y.id], dropped: [x.id], conflict: false, ...(asks ? { held: true } : {}) });
        return false;
      });
      // what is left on each side for one planting, day, product and unit, with other amounts or other ground that meets: said once, and all of it stays
      const told = new Set(), mayBe = (z, y) => !groundApart(z, y) && !(S.has(z.id) && S.has(y.id));
      for (const x of open) {
        const k = pickKey(x), here = open.filter(z => pickKey(z) === k), there = left.filter(y => pickKey(y) === k && here.some(z => mayBe(z, y)));
        if (!there.length || told.has(k)) continue;
        told.add(k);
        const mineToo = here.filter(z => there.some(y => mayBe(z, y)));
        said(ctx, { kind: 'picked-twice', path: path.concat('#' + there[0].id), id: there[0].id, plantingId: x.plantingId, date: x.date, unit: x.unit, kept: [...there, ...mineToo].map(z => z.id), dropped: [], conflict: true,
          mine: mineToo.map(amountsOf), theirs: there.map(amountsOf) });
      }
      if (!gone.size) return own;
      // one kept beside a record that goes here stands behind the record that takes its place
      const twice = { ...Object.fromEntries(Object.entries(beside(own)).map(([id, x]) => [id, gone.has(x.kept) ? recording().behind(x, gone.get(x.kept)) : x])), ...held };
      return { ...own, harvestEntries: own.harvestEntries.filter(x => !(isObj(x) && gone.has(x.id))).map(x => (isObj(x) && taken.has(x.id) ? { ...x, ...taken.get(x.id) } : x)), ...(Object.keys(twice).length ? { pickedTwice: twice } : {}) };
    };
    const out = { ...plan };
    if (isObj(plan.lrfNext)) out.lrfNext = clean(plan.lrfNext, start.lrfNext, mine.lrfNext, theirs.lrfNext, ['lrfNext', 'harvestEntries']);
    if (isObj(keepOf(plan))) out.lrfNextKeep = { ...plan.lrfNextKeep, keep: clean(keepOf(plan), keepOf(start), keepOf(mine), keepOf(theirs), ['lrfNextKeep', 'keep', 'harvestEntries']) };
    return out.lrfNext === plan.lrfNext && (!isObj(keepOf(plan)) || out.lrfNextKeep.keep === keepOf(plan)) ? plan : out;
  }
  /**
   * A change of Grown for sale applies going forward (#771). A device on a page from before picks carried their word changes the
   * setting and leaves them bare: here each bare pick the joined plan would read otherwise than where it came from (the start, for
   * one held then; the device that recorded it, for a new one) is written as it read there.
   */
  function settleUses(start, mine, theirs, plan) {
    const F = forecast(), entries = p => listOf(p?.lrfNextKeep?.keep || p?.lrfNext, 'harvestEntries');
    if (!F || !entries(plan).some(x => isObj(x) && x.use === undefined)) return plan;
    const sides = [start, mine, theirs].map(side => ({ rows: new Map(entries(side).filter(isObj).map(x => [x.id, x])), use: F.usesOf(side) })), now = F.usesOf(plan);
    const clean = own => {
      if (!isObj(own) || !Array.isArray(own.harvestEntries)) return own;
      let changed = false;
      const list = own.harvestEntries.map(x => {
        const from = isObj(x) && x.use === undefined && sides.find(side => side.rows.has(x.id));
        // how that side read the pick: the word it had on it there (an Undo here may since have taken it off), else its setting
        const said = from && from.rows.get(x.id).use;
        const was = said === 'personal' || said === 'commercial' ? said : from && from.use(x.plantingId);
        if (!was || was === now(x.plantingId)) return x;
        changed = true;
        return { ...x, use: was };
      });
      return changed ? { ...own, harvestEntries: list } : own;
    };
    const lrfNext = clean(plan.lrfNext), keep = clean(plan.lrfNextKeep?.keep);
    if (lrfNext === plan.lrfNext && keep === plan.lrfNextKeep?.keep) return plan;
    return { ...plan, ...(lrfNext !== plan.lrfNext ? { lrfNext } : {}), ...(keep !== plan.lrfNextKeep?.keep ? { lrfNextKeep: { ...plan.lrfNextKeep, keep } } : {}) };
  }
  /**
   * A picking that only one device still holds anchors the planting when another device edited its place or dates offline: a new one, or
   * one put right here that the other took back, which stays (joinRecords). The other could move the planting only once it was gone there.
   */
  function settleHarvests(ctx, start, mine, theirs, plan) {
    const entries = p => listOf(p?.lrfNextKeep?.keep || p?.lrfNext, 'harvestEntries');
    const idsIn = p => new Set(entries(p).map(x => x.id)), baseIds = idsIn(start), savedIds = idsIn(plan);
    const anchors = (p, other) => {
      const there = idsIn(other);
      return new Set(entries(p).filter(x => savedIds.has(x.id) && !(baseIds.has(x.id) && there.has(x.id))).map(x => x.plantingId));
    };
    const m = anchors(mine, theirs), t = anchors(theirs, mine);
    if (!m.size && !t.size) return plan;
    const plantings = listOf(plan,'plantings').slice();
    for (const id of new Set([...m,...t])) {
      const who = t.has(id) ? 'theirs' : 'mine', recorded = who === 'mine' ? mine : theirs;
      const p = listOf(recorded,'plantings').find(x => x.id === id);
      if (!p) continue;
      const index = plantings.findIndex(x => x.id === id), at = plantings[index], path = ['plantings','#' + id];
      if (!at) {
        const restored = {...p};
        if (restored.liveTray && !listOf(plan,'liveTrayPlans').some(r => r.id === restored.liveTray.planId)) delete restored.liveTray;
        plantings.push(restored);
        said(ctx,{kind:'kept', path, id, removedBy:who === 'mine' ? 'theirs' : 'mine'});
        continue;
      }
      let next = at;
      for (const [keys, what] of [[PLACE,'place'],[TIME,'day']]) {
        if (keys.every(k => same(at[k],p[k]))) continue;
        if (next === at) next = {...at};
        for (const k of keys) { if (p[k] === undefined) delete next[k]; else next[k] = p[k]; }
        const pick = x => Object.fromEntries(keys.filter(k => x[k] !== undefined).map(k => [k,x[k]]));
        said(ctx,{kind:'move-not-applied',path,id,what,whose:who === 'mine' ? 'theirs':'mine',mine:pick(who === 'mine' ? p:at),theirs:pick(who === 'mine' ? at:p)});
      }
      if (p.liveTray) {
        const stillPlanned = listOf(plan,'liveTrayPlans').some(r => r.id === p.liveTray.planId);
        const batch = {...p, liveTray:stillPlanned ? p.liveTray : undefined};
        const fields = [...TRAY_DEMAND,'liveTray'];
        if (fields.some(k => !same(next[k],batch[k]))) {
          next = {...next};
          for (const k of fields) { if (batch[k] === undefined) delete next[k]; else next[k] = batch[k]; }
          said(ctx,{kind:'move-not-applied',path,id,what:'tray-demand',whose:who === 'mine' ? 'theirs':'mine'});
        }
      }
      plantings[index] = next;
    }
    return {...plan,plantings};
  }
  function settleWaiting(ctx, start, mine, theirs, plan) {
    const placed = new Set(listOf(plan, 'plantings').map(p => p.id)), ownOf = p => (isObj(p) ? [p.lrfNext, isObj(p.lrfNextKeep) ? p.lrfNextKeep.keep : null] : [null, null]);
    const clean = (own, theirOwn, path) => {
      if (!isObj(own) || !Array.isArray(own.waiting)) return own;
      const before = new Set(listOf(theirOwn, 'waiting').map(w => w.id)), stillTheirs = new Set(listOf(theirs, 'plantings').map(p => p.id));
      const waiting = own.waiting.filter(w => { const twice = isObj(w) && placed.has(w.id) && !(before.has(w.id) && stillTheirs.has(w.id)); if (twice) said(ctx, { kind: 'placed-and-waiting', path: path.concat('#' + w.id), id: w.id }); return !twice; });
      return waiting.length === own.waiting.length ? own : { ...own, waiting };
    };
    const out = { ...plan };
    if (isObj(plan.lrfNext)) out.lrfNext = clean(plan.lrfNext, theirs.lrfNext, ['lrfNext', 'waiting']);
    if (isObj(plan.lrfNextKeep) && isObj(plan.lrfNextKeep.keep)) out.lrfNextKeep = { ...plan.lrfNextKeep, keep: clean(plan.lrfNextKeep.keep, isObj(theirs.lrfNextKeep) ? theirs.lrfNextKeep.keep : null, ['lrfNextKeep', 'keep', 'waiting']) };
    // waiting at the start, put on a bed by one side, and taken off the list by the other without placing it
    const waited = new Set(ownOf(start).flatMap(o => listOf(o, 'waiting')).map(w => w.id)), was = new Set(listOf(start, 'plantings').map(p => p.id));
    for (const [side, other, removedBy] of [[mine, theirs, 'theirs'], [theirs, mine, 'mine']]) {
      const stillWaits = new Set(ownOf(other).flatMap(o => listOf(o, 'waiting')).map(w => w.id)), there = new Set(listOf(other, 'plantings').map(p => p.id));
      for (const p of listOf(side, 'plantings')) if (waited.has(p.id) && !was.has(p.id) && placed.has(p.id) && !stillWaits.has(p.id) && !there.has(p.id)) said(ctx, { kind: 'kept', path: ['plantings', '#' + p.id], id: p.id, removedBy });
    }
    return out;
  }

  /**
   * Each planting sits on at most one fertilizer injector at a time. When two devices concurrently assign the same garden or
   * planting to different injectors, or assign a garden on one side and a planting in that garden on the other, settleInjectors
   * keeps the cloud's assignment (or expands a garden-wide assignment into individual plantings when the cloud assigned a
   * single planting in that garden elsewhere) and reports the dropped assignment.
   */
  function settleInjectors(ctx, start, mine, theirs, plan) {
    const wfOf = p => (isObj(p) && isObj(p.lrfNext) && isObj(p.lrfNext.waterFeed) ? p.lrfNext.waterFeed : null);
    const keepWfOf = p => (isObj(p) && isObj(p.lrfNextKeep) && isObj(p.lrfNextKeep.keep) && isObj(p.lrfNextKeep.keep.waterFeed) ? p.lrfNextKeep.keep.waterFeed : null);
    const hasOverlapRisk = r => isObj(r) && Array.isArray(r.gardenIds) && r.gardenIds.length > 0 && Array.isArray(r.plantingIds) && r.plantingIds.length > 0;
    const needsSettle = wf => isObj(wf) && Array.isArray(wf.feedInjectors) && (wf.feedInjectors.length >= 2 || wf.feedInjectors.some(hasOverlapRisk));
    if (!needsSettle(wfOf(plan)) && !needsSettle(keepWfOf(plan))) {
      return plan;
    }
    const bedGarden = new Map(listOf(plan, 'beds').map(b => [b.id, b.gardenId]));
    const plantingGarden = new Map(listOf(plan, 'plantings').map(p => [p.id, bedGarden.get(p.bedId) || '']));
    const gardenPlantings = new Map();
    for (const p of listOf(plan, 'plantings')) {
      const gid = plantingGarden.get(p.id);
      if (!gid) {
        continue;
      }
      if (!gardenPlantings.has(gid)) {
        gardenPlantings.set(gid, []);
      }
      gardenPlantings.get(gid).push(p.id);
    }
    for (const ids of gardenPlantings.values()) {
      ids.sort();
    }
    const clean = (wf, sWf, mWf, tWf, path) => {
      if (!isObj(wf) || !Array.isArray(wf.feedInjectors)) {
        return wf;
      }
      if (!recordLists(sWf?.feedInjectors, mWf?.feedInjectors, tWf?.feedInjectors, wf.feedInjectors)) {
        return wf;
      }
      const rows = wf.feedInjectors.map(x => ({
        ...x,
        plantingIds: Array.isArray(x.plantingIds) ? x.plantingIds.slice() : [],
        gardenIds: Array.isArray(x.gardenIds) ? x.gardenIds.slice() : [],
      }));
      const theirsList = Array.isArray(tWf?.feedInjectors) ? tWf.feedInjectors.filter(isObj) : [];
      const rowInTheirs = id => theirsList.find(r => r.id === id);
      const hasInTheirs = (id, key, val) => {
        const tr = rowInTheirs(id);
        return Boolean(tr && Array.isArray(tr[key]) && tr[key].includes(val));
      };
      let changed = false;

      if (rows.length >= 2) {
        // Pass 1: duplicate gardenIds across injectors
        const byGarden = new Map();
        for (const row of rows) {
          for (const gid of row.gardenIds) {
            if (!byGarden.has(gid)) {
              byGarden.set(gid, []);
            }
            byGarden.get(gid).push(row);
          }
        }
        for (const [gid, holders] of byGarden) {
          if (holders.length < 2) {
            continue;
          }
          const winner = holders.find(r => hasInTheirs(r.id, 'gardenIds', gid)) || holders[0];
          const losers = holders.filter(r => r.id !== winner.id);
          for (const r of losers) {
            r.gardenIds = r.gardenIds.filter(x => x !== gid);
          }
          changed = true;
          said(ctx, { kind: 'same-box', path: path.concat('garden', gid), mine: losers.map(r => r.id), theirs: winner.id });
        }

        // Pass 2: cross-conflict (gardenIds on Row A vs plantingIds in that garden on Row B)
        for (const rowA of rows) {
          const expand = [];
          for (const gid of rowA.gardenIds) {
            const claims = [];
            for (const rowB of rows) {
              if (rowB.id === rowA.id) {
                continue;
              }
              for (const pid of rowB.plantingIds) {
                if (plantingGarden.get(pid) === gid) {
                  claims.push({ pid, rowB });
                }
              }
            }
            if (!claims.length) {
              continue;
            }
            const cloudAssignedGarden = hasInTheirs(rowA.id, 'gardenIds', gid);
            const claimingRows = new Set();
            for (const { pid, rowB } of claims) {
              const cloudPutPlanting = hasInTheirs(rowB.id, 'plantingIds', pid);
              if (cloudPutPlanting || !cloudAssignedGarden) {
                claimingRows.add(rowB.id);
              } else {
                rowB.plantingIds = rowB.plantingIds.filter(x => x !== pid);
                changed = true;
                said(ctx, { kind: 'same-box', path: path.concat('planting', pid), mine: rowB.id, theirs: rowA.id });
              }
            }
            if (claimingRows.size) expand.push({ gid, claimingIds: [...claimingRows] });
          }
          if (expand.length) {
            const claimedByOthers = new Set();
            for (const other of rows) {
              if (other.id === rowA.id) {
                continue;
              }
              for (const pid of other.plantingIds) {
                claimedByOthers.add(pid);
              }
            }
            for (const { gid, claimingIds } of expand) {
              rowA.gardenIds = rowA.gardenIds.filter(x => x !== gid);
              const nextPids = new Set(rowA.plantingIds);
              for (const pid of gardenPlantings.get(gid) || []) {
                if (!claimedByOthers.has(pid)) {
                  nextPids.add(pid);
                }
              }
              rowA.plantingIds = [...nextPids].sort();
              changed = true;
              said(ctx, { kind: 'same-box', path: path.concat('garden', gid), mine: rowA.id, theirs: claimingIds });
            }
          }
        }

        // Pass 3: duplicate plantingIds across injectors
        const byPlanting = new Map();
        for (const row of rows) {
          for (const pid of row.plantingIds) {
            if (!byPlanting.has(pid)) {
              byPlanting.set(pid, []);
            }
            byPlanting.get(pid).push(row);
          }
        }
        for (const [pid, holders] of byPlanting) {
          if (holders.length < 2) {
            continue;
          }
          const winner = holders.find(r => hasInTheirs(r.id, 'plantingIds', pid)) || holders[0];
          const losers = holders.filter(r => r.id !== winner.id);
          for (const r of losers) {
            r.plantingIds = r.plantingIds.filter(x => x !== pid);
          }
          changed = true;
          said(ctx, { kind: 'same-box', path: path.concat('planting', pid), mine: losers.map(r => r.id), theirs: winner.id });
        }
      }

      // Normalize redundant self-overlap on any injector row holding both a garden and a planting in that garden
      for (const row of rows) {
        if (!row.gardenIds.length || !row.plantingIds.length) {
          continue;
        }
        const ownedGardens = new Set(row.gardenIds);
        const filtered = row.plantingIds.filter(pid => !ownedGardens.has(plantingGarden.get(pid)));
        if (filtered.length !== row.plantingIds.length) {
          row.plantingIds = filtered;
          changed = true;
        }
      }

      return changed ? { ...wf, feedInjectors: rows } : wf;
    };
    const out = { ...plan };
    if (isObj(plan.lrfNext) && isObj(plan.lrfNext.waterFeed)) {
      const nextWf = clean(wfOf(plan), wfOf(start), wfOf(mine), wfOf(theirs), ['lrfNext', 'waterFeed', 'feedInjectors']);
      if (nextWf !== wfOf(plan)) {
        out.lrfNext = { ...plan.lrfNext, waterFeed: nextWf };
      }
    }
    if (isObj(keepWfOf(plan))) {
      const nextKeepWf = clean(keepWfOf(plan), keepWfOf(start), keepWfOf(mine), keepWfOf(theirs), ['lrfNextKeep', 'keep', 'waterFeed', 'feedInjectors']);
      if (nextKeepWf !== keepWfOf(plan)) {
        out.lrfNextKeep = { ...plan.lrfNextKeep, keep: { ...plan.lrfNextKeep.keep, waterFeed: nextKeepWf } };
      }
    }
    return out.lrfNext === plan.lrfNext && (!isObj(plan.lrfNextKeep) || out.lrfNextKeep === plan.lrfNextKeep) ? plan : out;
  }

  /**
   * Two devices entering the same lab report offline give it two separate identities. Pair newly added reports whose garden,
   * beds, sample name, lab number, date and reported figures match, keep the cloud's record and drop this device's duplicate
   * (`lab-report-twice`, `dropped`) so fertility baselines are never counted twice.
   */
  const normLabText = v => String(v || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const sameOptNum = (x, y) => (x == null && y == null) || (typeof x === 'number' && typeof y === 'number' && near(x, y));
  function sameLabReport(a, b) {
    if (!isObj(a) || !isObj(b)) {
      return false;
    }
    const aBeds = Array.isArray(a.bedIds) ? a.bedIds.slice().sort() : [];
    const bBeds = Array.isArray(b.bedIds) ? b.bedIds.slice().sort() : [];
    if (a.gardenId !== b.gardenId || !same(aBeds, bBeds)) {
      return false;
    }
    if (normLabText(a.sampleName) !== normLabText(b.sampleName) || normLabText(a.labNumber) !== normLabText(b.labNumber) || a.date !== b.date) {
      return false;
    }
    for (const key of ['solubleSalts', 'nitrate', 'ammonium', 'ph', 'organicMatter']) {
      if (!sameOptNum(a[key], b[key])) {
        return false;
      }
    }
    return true;
  }
  function settleLabReports(ctx, start, mine, theirs, plan) {
    const wfOf = p => (isObj(p) && isObj(p.lrfNext) && isObj(p.lrfNext.waterFeed) ? p.lrfNext.waterFeed : null);
    const keepWfOf = p => (isObj(p) && isObj(p.lrfNextKeep) && isObj(p.lrfNextKeep.keep) && isObj(p.lrfNextKeep.keep.waterFeed) ? p.lrfNextKeep.keep.waterFeed : null);
    const hasReports = wf => isObj(wf) && Array.isArray(wf.labReports) && wf.labReports.length > 0;
    if (!hasReports(wfOf(plan)) && !hasReports(keepWfOf(plan))) {
      return plan;
    }
    const idSetOf = list => new Set(list.filter(isObj).map(x => x.id));
    const addedOnly = (list, a, b) => list.filter(x => isObj(x) && !a.has(x.id) && !b.has(x.id));
    const clean = (wf, sWf, mWf, tWf, path) => {
      if (!isObj(wf) || !Array.isArray(wf.labReports)) {
        return wf;
      }
      if (!recordLists(sWf?.labReports, mWf?.labReports, tWf?.labReports, wf.labReports)) {
        return wf;
      }
      const startIds = idSetOf(listOf(sWf, 'labReports'));
      const mineIds = idSetOf(listOf(mWf, 'labReports'));
      const theirIds = idSetOf(listOf(tWf, 'labReports'));
      const newMine = addedOnly(listOf(mWf, 'labReports'), startIds, theirIds);
      const leftTheirs = addedOnly(listOf(tWf, 'labReports'), startIds, mineIds);
      if (!newMine.length || !leftTheirs.length) {
        return wf;
      }
      const gone = new Set();
      for (const x of newMine) {
        const idx = leftTheirs.findIndex(y => sameLabReport(x, y));
        if (idx < 0) {
          continue;
        }
        const [y] = leftTheirs.splice(idx, 1);
        gone.add(x.id);
        said(ctx, { kind: 'lab-report-twice', path: path.concat('#' + y.id), id: y.id, kept: [y.id], dropped: [x.id] });
      }
      if (!gone.size) {
        return wf;
      }
      return { ...wf, labReports: wf.labReports.filter(x => !(isObj(x) && gone.has(x.id))) };
    };
    const out = { ...plan };
    if (isObj(wfOf(plan))) {
      const nextWf = clean(wfOf(plan), wfOf(start), wfOf(mine), wfOf(theirs), ['lrfNext', 'waterFeed', 'labReports']);
      if (nextWf !== wfOf(plan)) {
        out.lrfNext = { ...plan.lrfNext, waterFeed: nextWf };
      }
    }
    if (isObj(keepWfOf(plan))) {
      const nextKeepWf = clean(keepWfOf(plan), keepWfOf(start), keepWfOf(mine), keepWfOf(theirs), ['lrfNextKeep', 'keep', 'waterFeed', 'labReports']);
      if (nextKeepWf !== keepWfOf(plan)) {
        out.lrfNextKeep = { ...plan.lrfNextKeep, keep: { ...plan.lrfNextKeep.keep, waterFeed: nextKeepWf } };
      }
    }
    return out.lrfNext !== plan.lrfNext || out.lrfNextKeep !== plan.lrfNextKeep ? out : plan;
  }
  /**
   * Two devices entering the same lab test offline give it two separate identities. Pair newly added tests whose kind,
   * date, garden, beds, sample name, lab, report ID, baseline mark, note and readings (regardless of order) match, keep
   * the cloud's record and drop this device's duplicate (`lab-test-twice`) so tests and baselines are never counted twice.
   */
  const normLabTestVal = v => {
    const text = String(v == null ? '' : v).trim();
    if (/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(text)) {
      const n = Number(text);
      if (Number.isFinite(n)) {
        return 'n:' + round6(n);
      }
    }
    if (/^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(text)) {
      const n = Number(text.replace(/,/g, ''));
      if (Number.isFinite(n)) {
        return 'n:' + round6(n);
      }
    }
    return 't:' + normLabText(text);
  };
  const labTestReadingKeys = list => list.map(r => JSON.stringify([
    normLabText(r.analyte),
    normLabTestVal(r.value),
    normLabText(r.unit),
    Array.isArray(r.range) && r.range.length === 2 ? r.range : null,
    normLabText(r.word),
    normLabText(r.method),
  ])).sort();
  function sameLabTest(a, b) {
    if (!isObj(a) || !isObj(b)) {
      return false;
    }
    const clean = x => String(x == null ? '' : x).trim();
    const normRef = x => normLabText(x).replace(/^#\s*/, '');
    const sortedBeds = list => [...new Set((Array.isArray(list) ? list : []).map(clean).filter(Boolean))].sort();
    if (normLabText(a.kind) !== normLabText(b.kind) || clean(a.date) !== clean(b.date) || clean(a.gardenId) !== clean(b.gardenId)) {
      return false;
    }
    if (!same(sortedBeds(a.bedIds), sortedBeds(b.bedIds))) {
      return false;
    }
    if (normLabText(a.sampleName) !== normLabText(b.sampleName) || normLabText(a.lab) !== normLabText(b.lab) || normRef(a.reportId) !== normRef(b.reportId)) {
      return false;
    }
    if (Boolean(a.baseline) !== Boolean(b.baseline) || normLabText(a.note) !== normLabText(b.note)) {
      return false;
    }
    if (!Array.isArray(a.readings) || !Array.isArray(b.readings) || a.readings.length !== b.readings.length) {
      return false;
    }
    if (!a.readings.every(isObj) || !b.readings.every(isObj)) {
      return false;
    }
    return same(labTestReadingKeys(a.readings), labTestReadingKeys(b.readings));
  }
  function settleLabTests(ctx, start, mine, theirs, plan) {
    const wfOf = p => (isObj(p) && isObj(p.lrfNext) && isObj(p.lrfNext.waterFeed) ? p.lrfNext.waterFeed : null);
    const keepWfOf = p => (isObj(p) && isObj(p.lrfNextKeep) && isObj(p.lrfNextKeep.keep) && isObj(p.lrfNextKeep.keep.waterFeed) ? p.lrfNextKeep.keep.waterFeed : null);
    const hasTests = wf => isObj(wf) && Array.isArray(wf.labTests) && wf.labTests.length > 0;
    if (!hasTests(wfOf(plan)) && !hasTests(keepWfOf(plan))) {
      return plan;
    }
    const idSetOf = list => new Set(list.filter(isObj).map(x => x.id));
    const addedOnly = (list, a, b) => list.filter(x => isObj(x) && !a.has(x.id) && !b.has(x.id));
    const clean = (wf, sWf, mWf, tWf, path) => {
      if (!isObj(wf) || !Array.isArray(wf.labTests)) {
        return wf;
      }
      if (!recordLists(sWf?.labTests, mWf?.labTests, tWf?.labTests, wf.labTests)) {
        return wf;
      }
      const startIds = idSetOf(listOf(sWf, 'labTests'));
      const mineIds = idSetOf(listOf(mWf, 'labTests'));
      const theirIds = idSetOf(listOf(tWf, 'labTests'));
      const newMine = addedOnly(listOf(mWf, 'labTests'), startIds, theirIds);
      const leftTheirs = addedOnly(listOf(tWf, 'labTests'), startIds, mineIds);
      if (!newMine.length || !leftTheirs.length) {
        return wf;
      }
      const gone = new Set();
      const remapped = new Map();
      const keptReplaces = new Map();
      const cleanRefs = list => (Array.isArray(list) ? list.filter(v => typeof v === 'string' && v.trim()).map(v => v.trim()) : []);
      for (const x of newMine) {
        const idx = leftTheirs.findIndex(y => sameLabTest(x, y));
        if (idx < 0) {
          continue;
        }
        const [y] = leftTheirs.splice(idx, 1);
        gone.add(x.id);
        remapped.set(x.id, y.id);
        const mergedRefs = [...new Set([...cleanRefs(y.replaces), ...cleanRefs(x.replaces)])].sort();
        if (mergedRefs.length) {
          keptReplaces.set(y.id, mergedRefs);
        }
        said(ctx, { kind: 'lab-test-twice', path: path.concat('#' + y.id), id: y.id, kept: [y.id], dropped: [x.id] });
      }
      if (!gone.size) {
        return wf;
      }
      const nextTests = wf.labTests
        .filter(x => !(isObj(x) && gone.has(x.id)))
        .map(x => (isObj(x) && keptReplaces.has(x.id) ? { ...x, replaces: keptReplaces.get(x.id) } : x));
      let nextWalks = wf.walks;
      if (remapped.size && isObj(wf.walks)) {
        let walksChanged = false;
        const copyWalks = { ...wf.walks };
        for (const [wKey, walk] of Object.entries(wf.walks)) {
          if (!isObj(walk) || !isObj(walk.samples)) {
            continue;
          }
          let samplesChanged = false;
          const copySamples = { ...walk.samples };
          for (const [sKey, smp] of Object.entries(walk.samples)) {
            if (!isObj(smp) || typeof smp.testId !== 'string' || !remapped.has(smp.testId)) {
              continue;
            }
            copySamples[sKey] = { ...smp, testId: remapped.get(smp.testId) };
            samplesChanged = true;
          }
          if (samplesChanged) {
            copyWalks[wKey] = { ...walk, samples: copySamples };
            walksChanged = true;
          }
        }
        if (walksChanged) {
          nextWalks = copyWalks;
        }
      }
      return nextWalks !== wf.walks ? { ...wf, labTests: nextTests, walks: nextWalks } : { ...wf, labTests: nextTests };
    };
    const out = { ...plan };
    if (isObj(wfOf(plan))) {
      const nextWf = clean(wfOf(plan), wfOf(start), wfOf(mine), wfOf(theirs), ['lrfNext', 'waterFeed', 'labTests']);
      if (nextWf !== wfOf(plan)) {
        out.lrfNext = { ...plan.lrfNext, waterFeed: nextWf };
      }
    }
    if (isObj(keepWfOf(plan))) {
      const nextKeepWf = clean(keepWfOf(plan), keepWfOf(start), keepWfOf(mine), keepWfOf(theirs), ['lrfNextKeep', 'keep', 'waterFeed', 'labTests']);
      if (nextKeepWf !== keepWfOf(plan)) {
        out.lrfNextKeep = { ...plan.lrfNextKeep, keep: { ...plan.lrfNextKeep.keep, waterFeed: nextKeepWf } };
      }
    }
    return out.lrfNext !== plan.lrfNext || out.lrfNextKeep !== plan.lrfNextKeep ? out : plan;
  }
  /**
   * When one device moves an old lab test from labReports or labs into labTests[] (recording the moved rows in `replaces`),
   * drop any surviving legacy labReports or labs entry only when it is unchanged from start on the side holding it (`conflict: false`).
   * Where another device edited (or added without a common start) the old row, keep it (`conflict: true`) so no corrected figure
   * is silently lost; js/labtests.js surfaces the kept row as a disagreement on the moved test without double-counting.
   */
  function settleMovedLabs(ctx, start, mine, theirs, plan) {
    const wfOf = p => (isObj(p) && isObj(p.lrfNext) && isObj(p.lrfNext.waterFeed) ? p.lrfNext.waterFeed : null);
    const keepWfOf = p => (isObj(p) && isObj(p.lrfNextKeep) && isObj(p.lrfNextKeep.keep) && isObj(p.lrfNextKeep.keep.waterFeed) ? p.lrfNextKeep.keep.waterFeed : null);
    const hasMoved = wf => isObj(wf) && Array.isArray(wf.labTests) && wf.labTests.length > 0
      && ((Array.isArray(wf.labReports) && wf.labReports.length > 0) || (isObj(wf.labs) && Object.keys(wf.labs).length > 0));
    if (!hasMoved(wfOf(plan)) && !hasMoved(keepWfOf(plan))) {
      return plan;
    }
    const byId = list => new Map((Array.isArray(list) ? list : []).filter(x => isObj(x) && x.id != null).map(x => [String(x.id), x]));
    const unchangedRow = (sRow, mRow, tRow) => sRow !== undefined
      && (mRow === undefined || same(sRow, mRow))
      && (tRow === undefined || same(sRow, tRow));
    const clean = (wf, sWf, mWf, tWf, basePath) => {
      if (!hasMoved(wf)) {
        return wf;
      }
      const replacedReports = new Map();
      const replacedLabs = new Map();
      for (const t of wf.labTests) {
        if (!isObj(t) || t.id == null || String(t.id).trim() === '') {
          continue;
        }
        const tid = String(t.id);
        replacedReports.set(tid, tid);
        if (!Array.isArray(t.replaces)) {
          continue;
        }
        for (const ref of t.replaces) {
          if (typeof ref !== 'string') {
            continue;
          }
          if (ref.startsWith('labReports:')) {
            replacedReports.set(ref.slice('labReports:'.length), tid);
          } else if (ref.startsWith('labs:')) {
            replacedLabs.set(ref.slice('labs:'.length), tid);
          }
        }
      }
      let nextWf = wf;
      if (Array.isArray(wf.labReports) && wf.labReports.length > 0 && recordLists(sWf?.labReports, mWf?.labReports, tWf?.labReports, wf.labReports)) {
        const sRep = byId(sWf?.labReports);
        const mRep = byId(mWf?.labReports);
        const tRep = byId(tWf?.labReports);
        const keptReports = [];
        let droppedAny = false;
        for (const r of wf.labReports) {
          const rid = isObj(r) && r.id != null ? String(r.id) : '';
          const to = rid ? replacedReports.get(rid) : null;
          if (!to) {
            keptReports.push(r);
            continue;
          }
          if (unchangedRow(sRep.get(rid), mRep.get(rid), tRep.get(rid))) {
            droppedAny = true;
            said(ctx, { kind: 'lab-test-moved', path: basePath.concat('labReports', '#' + r.id), id: r.id, to, dropped: [r.id], conflict: false });
          } else {
            keptReports.push(r);
            said(ctx, { kind: 'lab-test-moved', path: basePath.concat('labReports', '#' + r.id), id: r.id, to, kept: [r.id], dropped: [], conflict: true });
          }
        }
        if (droppedAny) {
          nextWf = { ...nextWf, labReports: keptReports };
        }
      }
      if (isObj(wf.labs) && replacedLabs.size > 0) {
        const sLabs = isObj(sWf?.labs) ? sWf.labs : {};
        const mLabs = isObj(mWf?.labs) ? mWf.labs : {};
        const tLabs = isObj(tWf?.labs) ? tWf.labs : {};
        let nextLabs = null;
        for (const [k, r] of Object.entries(wf.labs)) {
          const rid = isObj(r) && r.id != null ? String(r.id) : '';
          const to = replacedLabs.get(k) || (rid ? replacedLabs.get(rid) : null);
          if (!to) {
            continue;
          }
          if (unchangedRow(sLabs[k], mLabs[k], tLabs[k])) {
            if (!nextLabs) {
              nextLabs = { ...wf.labs };
            }
            delete nextLabs[k];
            said(ctx, { kind: 'lab-test-moved', path: basePath.concat('labs', k), id: k, to, dropped: [k], conflict: false });
          } else {
            said(ctx, { kind: 'lab-test-moved', path: basePath.concat('labs', k), id: k, to, kept: [k], dropped: [], conflict: true });
          }
        }
        if (nextLabs) {
          nextWf = { ...nextWf, labs: nextLabs };
        }
      }
      return nextWf;
    };
    const out = { ...plan };
    if (isObj(wfOf(plan))) {
      const nextWf = clean(wfOf(plan), wfOf(start), wfOf(mine), wfOf(theirs), ['lrfNext', 'waterFeed']);
      if (nextWf !== wfOf(plan)) {
        out.lrfNext = { ...plan.lrfNext, waterFeed: nextWf };
      }
    }
    if (isObj(keepWfOf(plan))) {
      const nextKeepWf = clean(keepWfOf(plan), keepWfOf(start), keepWfOf(mine), keepWfOf(theirs), ['lrfNextKeep', 'keep', 'waterFeed']);
      if (nextKeepWf !== keepWfOf(plan)) {
        out.lrfNextKeep = { ...plan.lrfNextKeep, keep: { ...plan.lrfNextKeep.keep, waterFeed: nextKeepWf } };
      }
    }
    return out.lrfNext !== plan.lrfNext || out.lrfNextKeep !== plan.lrfNextKeep ? out : plan;
  }
  function sameFertilityCheck(a, b) {
    if (!isObj(a) || !isObj(b)) {
      return false;
    }
    const clean = x => String(x || '').trim();
    if (clean(a.plantingId) !== clean(b.plantingId) || clean(a.cropId) !== clean(b.cropId) || clean(a.bedId) !== clean(b.bedId) || clean(a.gardenId) !== clean(b.gardenId)) {
      return false;
    }
    if (clean(a.date) !== clean(b.date) || normLabText(a.method) !== normLabText(b.method) || Boolean(a.baseline) !== Boolean(b.baseline) || normLabText(a.note) !== normLabText(b.note)) {
      return false;
    }
    if (['zoneId', 'sky', 'walk', 'at'].some(key => clean(a[key]) !== clean(b[key]))) {
      return false;
    }
    return ['ec', 'share', 'feedEc', 'ph'].every(key => sameOptNum(a[key], b[key]));
  }
  function settleFertilityChecks(ctx, start, mine, theirs, plan) {
    const wfOf = p => (isObj(p) && isObj(p.lrfNext) && isObj(p.lrfNext.waterFeed) ? p.lrfNext.waterFeed : null);
    const keepWfOf = p => (isObj(p) && isObj(p.lrfNextKeep) && isObj(p.lrfNextKeep.keep) && isObj(p.lrfNextKeep.keep.waterFeed) ? p.lrfNextKeep.keep.waterFeed : null);
    const hasChecks = wf => isObj(wf) && Array.isArray(wf.fertilityChecks) && wf.fertilityChecks.length > 0;
    if (!hasChecks(wfOf(plan)) && !hasChecks(keepWfOf(plan))) {
      return plan;
    }
    const idSetOf = list => new Set(list.filter(isObj).map(x => x.id));
    const addedOnly = (list, a, b) => list.filter(x => isObj(x) && !a.has(x.id) && !b.has(x.id));
    const clean = (wf, sWf, mWf, tWf, path) => {
      if (!isObj(wf) || !Array.isArray(wf.fertilityChecks)) {
        return wf;
      }
      if (!recordLists(sWf?.fertilityChecks, mWf?.fertilityChecks, tWf?.fertilityChecks, wf.fertilityChecks)) {
        return wf;
      }
      const startIds = idSetOf(listOf(sWf, 'fertilityChecks'));
      const mineIds = idSetOf(listOf(mWf, 'fertilityChecks'));
      const theirIds = idSetOf(listOf(tWf, 'fertilityChecks'));
      const newMine = addedOnly(listOf(mWf, 'fertilityChecks'), startIds, theirIds);
      const leftTheirs = addedOnly(listOf(tWf, 'fertilityChecks'), startIds, mineIds);
      if (!newMine.length || !leftTheirs.length) {
        return wf;
      }
      const gone = new Set();
      for (const x of newMine) {
        const idx = leftTheirs.findIndex(y => sameFertilityCheck(x, y));
        if (idx < 0) {
          continue;
        }
        const [y] = leftTheirs.splice(idx, 1);
        gone.add(x.id);
        said(ctx, { kind: 'fertility-check-twice', path: path.concat('#' + y.id), id: y.id, kept: [y.id], dropped: [x.id] });
      }
      if (!gone.size) {
        return wf;
      }
      return { ...wf, fertilityChecks: wf.fertilityChecks.filter(x => !(isObj(x) && gone.has(x.id))) };
    };
    const out = { ...plan };
    if (isObj(wfOf(plan))) {
      const nextWf = clean(wfOf(plan), wfOf(start), wfOf(mine), wfOf(theirs), ['lrfNext', 'waterFeed', 'fertilityChecks']);
      if (nextWf !== wfOf(plan)) {
        out.lrfNext = { ...plan.lrfNext, waterFeed: nextWf };
      }
    }
    if (isObj(keepWfOf(plan))) {
      const nextKeepWf = clean(keepWfOf(plan), keepWfOf(start), keepWfOf(mine), keepWfOf(theirs), ['lrfNextKeep', 'keep', 'waterFeed', 'fertilityChecks']);
      if (nextKeepWf !== keepWfOf(plan)) {
        out.lrfNextKeep = { ...plan.lrfNextKeep, keep: { ...plan.lrfNextKeep.keep, waterFeed: nextKeepWf } };
      }
    }
    return out.lrfNext !== plan.lrfNext || out.lrfNextKeep !== plan.lrfNextKeep ? out : plan;
  }

  /**
   * The weekly batches of a live-tray demand plan follow the demand plan that stands. A demand plan is taken whole (WHOLE):
   * where both devices changed one, the cloud's stands; where one took it out and the other changed it, the changed one stays.
   * Its batches are then that side's, each as that side holds it: one the other side made for its own version goes, one the
   * other side took out comes back, one the other side changed is put back as it was (said: `reset`). A batch with work
   * recorded on it that the side that stands does not hold stays as joined. Without this, two devices that each changed the
   * trays wanted would leave both sets of batches, or a demand plan with part of its batches.
   */
  function settleTrays(ctx, start, mine, theirs, plan) {
    const stands = new Map();   // demand plan id -> the side whose version stands
    const keptAfterDelete = new Set();
    for (const x of ctx.report.items) {
      if (!Array.isArray(x.path) || x.path.length !== 2 || x.path[0] !== 'liveTrayPlans') continue;
      if (x.kind === 'same-box') stands.set(String(x.path[1]).slice(1), 't');
      else if (x.kind === 'kept') stands.set(String(x.path[1]).slice(1), x.removedBy === 'mine' ? 't' : 'm');
      if (x.kind === 'kept') keptAfterDelete.add(String(x.path[1]).slice(1));
    }
    if (!stands.size || !Array.isArray(plan.plantings)) return plan;
    const planOf = p => (isObj(p) && isObj(p.liveTray) && stands.has(String(p.liveTray.planId)) ? String(p.liveTray.planId) : null);
    const T = new Map(listOf(theirs, 'plantings').map(p => [p.id, p])), M = new Map(listOf(mine, 'plantings').map(p => [p.id, p])), work = p => [doneOf(p), linesOf(p, 'history'), linesOf(p, 'seedUse')];
    const S = new Map(listOf(start, 'plantings').map(p => [p.id, p]));
    const sideOf = id => (stands.get(id) === 'm' ? M : T);
    const told = new Map(), tell = (id, key, pid) => { if (!told.has(id)) told.set(id, { kind: 'tray-batches', path: ['liveTrayPlans', '#' + id], id, whose: stands.get(id) === 'm' ? 'mine' : 'theirs', dropped: [], back: [], reset: [] }); told.get(id)[key].push(pid); };
    const out = [], here = new Set();
    for (const p of plan.plantings) {
      // a batch of the plan as joined, or one the side that stands still holds as a batch (the other side may have taken it off the plan)
      let id = planOf(p);
      if (id == null) for (const side of [T, M]) { const q = side.get(p.id), qid = planOf(q); if (qid != null && sideOf(qid) === side) id = qid; }
      if (id == null) { out.push(p); continue; }
      const own = sideOf(id).get(p.id);
      if (own && planOf(own) === id) {
        const keep = same(work(p), work(own)) ? own : p;
        if (keep === own && !same(p, own)) tell(id, 'reset', p.id);
        const detached = (sideOf(id) === M ? T : M).get(p.id), was = S.get(p.id);
        // The other device still names this exact batch and week, including for batches whose IDs predate the worked IDs.
        if (keep === p && !p.liveTray && keptAfterDelete.has(id) && doneOf(p).sow && doneOf(detached).sow
          && !detached.liveTray && sameTraySlot(was, own) && was.bedId === p.bedId && p.bedId === own.bedId) {
          out.push({ ...p, liveTray: was.liveTray });
          tell(id, 'back', p.id);
        } else out.push(keep);
        here.add(p.id);
      }
      else if (Object.keys(doneOf(p)).length) { out.push(p); here.add(p.id); }   // work recorded on a batch the version that stands does not have: it stays
      else tell(id, 'dropped', p.id);
    }
    for (const [id, who] of stands) for (const q of listOf(who === 'm' ? mine : theirs, 'plantings')) if (planOf(q) === id && !here.has(q.id)) { out.push(q); here.add(q.id); tell(id, 'back', q.id); }
    if (!told.size && out.length === plan.plantings.length && out.every((p, i) => p === plan.plantings[i])) return plan;
    const gone = new Set([...told.values()].flatMap(x => x.dropped));
    ctx.report.items = ctx.report.items.filter(x => !(x.kind === 'kept' && Array.isArray(x.path) && x.path[0] === 'plantings' && gone.has(x.id)));   // said once, by the batches' own line
    for (const item of told.values()) said(ctx, item);
    return { ...plan, plantings: out };
  }

  /**
   * One row of a demand plan and one delivery week is one batch. A batch is now made under an id worked from its plan and week
   * (js/trays.js), so two devices that each widen a demand plan the same way make one record, joined as any planting. Batches
   * made before that, or by an older page on one of the devices, have ids of their own: joined record by record both would
   * stand, and that week would hold twice the trays wanted. Of such twins, not all of them the start's, one stays: the one with work recorded on it (and no other,
   * not even one the start held and this device has changed since: its change is in the report's `dropped`); where none has,
   * the one the start held, or else the cloud's. Where work is recorded on more than one, each of those stays, with its
   * history and the seed it drew, and the report says so (`conflict`): which is the true record is for the grower to say.
   */
  function settleTwins(ctx, start, mine, theirs, plan) {
    if (!Array.isArray(plan.plantings)) return plan;
    const groups = new Map();
    for (const p of plan.plantings) { const lt = isObj(p) && isObj(p.liveTray) ? p.liveTray : null; if (lt && lt.planId != null && lt.key != null) { const k = lt.planId + '\u0000' + lt.key; groups.set(k, [...(groups.get(k) || []), p]); } }
    const S = new Set(listOf(start, 'plantings').map(p => p.id)), T = new Set(listOf(theirs, 'plantings').map(p => p.id)), gone = new Set();
    for (const twins of groups.values()) {
      if (twins.length < 2 || twins.every(p => S.has(p.id))) continue;   // one batch, or twins the start already held: not this join's to settle
      const worked = twins.filter(p => Object.keys(doneOf(p)).length || linesOf(p, 'history').length || linesOf(p, 'seedUse').length), old = twins.filter(p => S.has(p.id));
      const stay = worked.length ? worked : old.length ? old : [twins.find(p => T.has(p.id)) || twins[0]];   // work recorded stands alone: a twin the start held, changed here but never sown, goes with the rest
      const dropped = twins.filter(p => !stay.includes(p)).map(p => p.id);
      for (const id of dropped) gone.add(id);
      said(ctx, { kind: 'tray-batch-twice', path: ['plantings', '#' + stay[0].id], id: stay[0].id, planId: stay[0].liveTray.planId, key: stay[0].liveTray.key, kept: stay.map(p => p.id), dropped, conflict: worked.length > 1 });
    }
    if (!gone.size) return plan;
    ctx.report.items = ctx.report.items.filter(x => !(x.kind === 'kept' && Array.isArray(x.path) && x.path[0] === 'plantings' && gone.has(x.id)));
    return { ...plan, plantings: plan.plantings.filter(p => !gone.has(p.id)) };
  }

  // ───────────────────────────── the five tests ─────────────────────────────
  /** Every list of records in a plan, with the same list on the other plans beside it: fn(pattern, path, list, ...others). */
  function eachList(pat, path, node, others, fn) {
    if (Array.isArray(node)) {
      if (!node.length || !idsOf(node)) return;
      fn(pat, path, node, others.map(o => (Array.isArray(o) && idsOf(o) ? o : null)));
      const maps = others.map(o => (Array.isArray(o) && idsOf(o) ? new Map(o.map(x => [x.id, x])) : null));
      for (const rec of node) eachList(pat + '[]', path.concat('#' + rec.id), rec, maps.map(mp => (mp ? mp.get(rec.id) : undefined)), fn);
    } else if (isObj(node)) for (const key of Object.keys(node)) { const child = node[key]; if (child !== null && typeof child === 'object') eachList(pat ? pat + '.' + key : key, path.concat(key), child, others.map(o => (isObj(o) ? o[key] : undefined)), fn); }
  }
  const repeats = list => { const seen = new Set(); for (const x of list) { if (isObj(x) && usable(x.id)) { if (seen.has(x.id)) return x.id; seen.add(x.id); } } return null; };
  /** Lists whose members are objects and that have no usable ids, or an id twice: [{ pattern, why: 'no-id' | 'repeated', n }]. */
  function unkeyed(plan) {
    const out = new Map();
    (function walk(pat, node) {
      if (wholeAt(pat)) return;   // taken whole: what is inside it is never joined
      if (Array.isArray(node)) {
        const objects = node.filter(isObj);
        if (objects.length && !idsOf(node)) { const why = objects.every(x => usable(x.id)) && objects.length === node.length ? 'repeated' : 'no-id', key = pat + '|' + why; out.set(key, { pattern: pat, why, n: ((out.get(key) || {}).n || 0) + 1 }); }
        for (const x of node) walk(pat + '[]', x);
      } else if (isObj(node)) for (const key of Object.keys(node)) walk(pat ? pat + '.' + esc(key) : esc(key), node[key]);
    })('', plan);
    return [...out.values()];
  }
  /** The walk's readings, the week's parts and the grower's tasks in one water and feed book, each under its place: { 'walks.<key>.plants.<key>': record }. */
  function walkRecords(book) {
    const out = new Map();
    const mapOf = (rec, key) => (isObj(rec) && isObj(rec[key]) ? Object.entries(rec[key]) : []);
    const add = (place, rec) => { if (isObj(rec)) out.set(place, rec); };
    for (const [key, walk] of mapOf(book, 'walks')) {
      for (const part of ['plants', 'soil', 'drain', 'leaks', 'turgor', 'problems', 'answers', 'suggestions', 'samples', 'set', 'lowered', 'pages', 'picks', 'jobs', 'steps']) {
        for (const [id, rec] of mapOf(walk, part)) add(['walks', key, part, id].join('.'), rec);
      }
    }
    for (const [key, week] of mapOf(book, 'weeks')) {
      for (const part of ['read', 'call', 'intent', 'approval']) add(['weeks', key, part].join('.'), isObj(week) ? week[part] : undefined);
      for (const part of ['changes', 'houses']) {
        for (const [id, rec] of mapOf(week, part)) add(['weeks', key, part, id].join('.'), rec);
      }
      for (const [day, rec] of mapOf(week, 'days')) {
        for (const part of ['advised', 'ran', 'after']) {
          add(['weeks', key, 'days', day, part].join('.'), isObj(rec) ? rec[part] : undefined);
        }
        for (const [id, link] of mapOf(rec, 'links')) {
          add(['weeks', key, 'days', day, 'links', id].join('.'), link);
        }
      }
    }
    for (const [id, rec] of mapOf(book, 'tasks')) add(['tasks', id].join('.'), rec);
    for (const [id, rec] of mapOf(book, 'probePlacements')) add(['probePlacements', id].join('.'), rec);
    for (const part of ['log', 'products']) for (const [id, rec] of mapOf(isObj(book) ? book.pests : null, part)) add(['pests', part, id].join('.'), rec);
    for (const part of ['forecasts', 'asks']) for (const [week, rec] of mapOf(book, part)) add([part, week].join('.'), rec);
    return out;
  }
  /** The place of a walk's record one side added or changed that the joined plan has not, or ''. */
  function walkLost(start, mine, theirs, plan) {
    for (const own of [p => p.lrfNext, p => (isObj(p.lrfNextKeep) ? p.lrfNextKeep.keep : undefined)]) {
      const read = p => walkRecords(isObj(own(p)) ? own(p).waterFeed : undefined);
      const was = read(start);
      const now = read(plan);
      for (const side of [read(mine), read(theirs)]) {
        for (const [place, rec] of side) if (!same(was.get(place), rec) && !now.has(place)) return place;
      }
    }
    return '';
  }
  /**
   * The five tests a joined plan must pass before it is used. Returns '' when it passes, or the reason it does not.
   *   1. it opens as a plan
   *   2. no id is repeated
   *   3. every record either side added or changed is there, or its absence is in the report
   *   4. every day of recorded work, from either side, is there
   *   5. the seed that came off the lots adds up
   */
  function verify(start, mine, theirs, plan, report) {
    const items = (report && report.items) || [];
    // 1
    if (!isObj(plan)) return 'The joined plan is not a plan.';
    const not = unreadable(plan);
    if (not) return `The joined plan ${not}.`;
    let text;
    try { text = JSON.stringify(plan); } catch (_) { return 'The joined plan cannot be written as a file.'; }
    if (!same(JSON.parse(text), plan)) return 'The joined plan does not read back as it was written.';
    // 2: a list that is joined record by record has each id once. A list that already had an id twice on a side is not held to it.
    let why = '';
    const lists = (node, fn) => (function walk(pat, path, n, a, b) {
      if (Array.isArray(n)) {
        fn(pat, path, n, Array.isArray(a) ? a : null, Array.isArray(b) ? b : null);
        const ok = idsOf(n), A = ok && Array.isArray(a) && idsOf(a) ? new Map(a.map(x => [x.id, x])) : null, B = ok && Array.isArray(b) && idsOf(b) ? new Map(b.map(x => [x.id, x])) : null;
        if (ok) for (const rec of n) walk(pat + '[]', path.concat('#' + rec.id), rec, A ? A.get(rec.id) : undefined, B ? B.get(rec.id) : undefined);
      } else if (isObj(n)) for (const key of Object.keys(n)) { const child = n[key]; if (child !== null && typeof child === 'object') walk(pat ? pat + '.' + key : key, path.concat(key), child, isObj(a) ? a[key] : undefined, isObj(b) ? b[key] : undefined); }
    })('', [], node, mine, theirs);
    lists(plan, (pat, path, list, a, b) => { const twice = repeats(list); if (twice != null && !why && !(a && repeats(a) != null) && !(b && repeats(b) != null)) why = `An id is there twice in the joined plan (${path.join('.') || 'the plan'}: ${twice}).`; });
    if (why) return why;
    // 3
    const batches = new Set(items.filter(x => x.kind === 'tray-batches' || x.kind === 'tray-batch-twice').flatMap(x => x.dropped || []).map(String));
    const excused = new Set(items.filter(x => x.kind === 'placed-and-waiting').map(x => String(x.id))), droppedLines = new Set(((report && report.dropped) || []).map(String));
    const whole = items.filter(x => x.kind === 'same-box' && Array.isArray(x.path)).map(x => x.path.join('\u0000') + '\u0000'), under = path => { const at = path.join('\u0000') + '\u0000'; return whole.some(w => at.startsWith(w)); };
    // a picking this device recorded that the cloud holds too (picked-twice): excused only while the cloud's record of it is in the joined list, alike
    // (one of the cloud's answers for one of this device's, in each of the two places a file keeps the list)
    const pickOf = new Map(), answers = new Map();
    for (const x of items) if (x.kind === 'picked-twice' && !x.conflict && Array.isArray(x.path)) for (const id of x.dropped || []) { const at = x.path.slice(0, -1).join('.'), kept = (x.kept || [])[0]; pickOf.set(at + '|' + id, kept); answers.set(at + '|' + kept, (answers.get(at + '|' + kept) || 0) + 1); }
    // and only a picking the cloud doesn't hold, answered for by one this device doesn't: never one of a side's own for another of its own, and never one the start held for another it held
    const listAt = (plan, path) => { let node = plan; for (const key of path) node = isObj(node) ? node[key] : undefined; return new Set((Array.isArray(node) ? node : []).filter(isObj).map(x => x.id)); };
    const pickedOnce = (path, rec, after) => {
      const at = path.join('.'), kept = pickOf.get(at + '|' + rec.id);
      if (!pickOf.has(at + '|' + rec.id) || answers.get(at + '|' + kept) !== 1) return false;
      const S = listAt(start, path), M = listAt(mine, path), T = listAt(theirs, path);
      return M.has(rec.id) && !T.has(rec.id) && T.has(kept) && !M.has(kept) && !(S.has(rec.id) && S.has(kept)) && !!after && after.some(y => y.id === kept && samePick(y, rec));
    };
    // a picking kept beside the list is in the joined plan while it is there as the side has it; two that both sides recorded since the start are never one without that
    const besideAt = (plan, path) => { let node = plan; for (const key of path.slice(0, -1)) node = isObj(node) ? node[key] : undefined; return isObj(node) && isObj(node.pickedTwice) ? node.pickedTwice : {}; };
    const keptBeside = (path, rec) => { const x = path[path.length - 1] === 'harvestEntries' ? besideAt(plan, path)[rec.id] : null; return isObj(x) && x.answer !== 'both' && same(x.pick, rec); };
    const ownAt = (plan, path) => { let node = plan; for (const key of path.slice(0, -1)) node = isObj(node) ? node[key] : undefined; return node; };
    const takenBack = (path, id) => path[path.length - 1] === 'harvestEntries' && picksTakenBack(...[start, mine, theirs].map(side => ownAt(side, path))).has(id);
    const pickDropped = (path, rec, after) => {
      if (takenBack(path, rec.id)) return true;
      const beside = keptBeside(path, rec), asked = [mine, theirs].some(side => besideAt(side, path)[rec.id]);   // kept beside the list by an earlier join
      return beside && asked ? true : pickedOnce(path, rec, after) && (beside || [rec.id, pickOf.get(path.join('.') + '|' + rec.id)].some(id => listAt(start, path).has(id)));
    };
    const labOf = new Map();
    const labAns = new Map();
    for (const x of items) {
      if (x.kind === 'lab-report-twice' && Array.isArray(x.path)) {
        const at = x.path.slice(0, -1).join('.');
        const keptLab = (x.kept || [])[0];
        for (const dropId of x.dropped || []) {
          labOf.set(at + '|' + dropId, keptLab);
          labAns.set(at + '|' + keptLab, (labAns.get(at + '|' + keptLab) || 0) + 1);
        }
      }
    }
    const checkOf = new Map();
    const checkAns = new Map();
    for (const x of items) {
      if (x.kind === 'fertility-check-twice' && Array.isArray(x.path)) {
        const at = x.path.slice(0, -1).join('.');
        const keptCheck = (x.kept || [])[0];
        for (const dropId of x.dropped || []) {
          checkOf.set(at + '|' + dropId, keptCheck);
          checkAns.set(at + '|' + keptCheck, (checkAns.get(at + '|' + keptCheck) || 0) + 1);
        }
      }
    }
    const checkOnce = (path, rec, after) => {
      const at = path.join('.');
      const keptCheck = checkOf.get(at + '|' + rec.id);
      if (!checkOf.has(at + '|' + rec.id) || checkAns.get(at + '|' + keptCheck) !== 1) {
        return false;
      }
      const startIds = listAt(start, path);
      const mineIds = listAt(mine, path);
      const theirIds = listAt(theirs, path);
      const isFresh = mineIds.has(rec.id) && !startIds.has(rec.id) && !theirIds.has(rec.id);
      const keptFresh = theirIds.has(keptCheck) && !startIds.has(keptCheck) && !mineIds.has(keptCheck);
      return isFresh && keptFresh && Boolean(after) && after.some(y => y.id === keptCheck && sameFertilityCheck(y, rec));
    };
    const labOnce = (path, rec, after) => {
      const at = path.join('.');
      const keptLab = labOf.get(at + '|' + rec.id);
      if (!labOf.has(at + '|' + rec.id) || labAns.get(at + '|' + keptLab) !== 1) {
        return false;
      }
      const startIds = listAt(start, path);
      const mineIds = listAt(mine, path);
      const theirIds = listAt(theirs, path);
      const isFresh = mineIds.has(rec.id) && !startIds.has(rec.id) && !theirIds.has(rec.id);
      const keptFresh = theirIds.has(keptLab) && !startIds.has(keptLab) && !mineIds.has(keptLab);
      return isFresh && keptFresh && Boolean(after) && after.some(y => y.id === keptLab && sameLabReport(y, rec));
    };
    const labTestOf = new Map();
    const labTestAns = new Map();
    for (const x of items) {
      if (x.kind === 'lab-test-twice' && Array.isArray(x.path)) {
        const at = x.path.slice(0, -1).join('.');
        const keptTest = (x.kept || [])[0];
        for (const dropId of x.dropped || []) {
          labTestOf.set(at + '|' + dropId, keptTest);
          labTestAns.set(at + '|' + keptTest, (labTestAns.get(at + '|' + keptTest) || 0) + 1);
        }
      }
    }
    const labTestOnce = (path, rec, after) => {
      const at = path.join('.');
      const keptTest = labTestOf.get(at + '|' + rec.id);
      if (!labTestOf.has(at + '|' + rec.id) || labTestAns.get(at + '|' + keptTest) !== 1) {
        return false;
      }
      const startIds = listAt(start, path);
      const mineIds = listAt(mine, path);
      const theirIds = listAt(theirs, path);
      const isFresh = mineIds.has(rec.id) && !startIds.has(rec.id) && !theirIds.has(rec.id);
      const keptFresh = theirIds.has(keptTest) && !startIds.has(keptTest) && !mineIds.has(keptTest);
      return isFresh && keptFresh && Boolean(after) && after.some(y => y.id === keptTest && sameLabTest(y, rec));
    };
    for (const side of [mine, theirs]) {
      eachList('', [], side, [start, plan], (pat, path, list, [before, after]) => {
        if (why) return;
        const was = before ? new Map(before.map(x => [x.id, x])) : new Map(), now = after ? new Set(after.map(x => x.id)) : null;
        for (const rec of list) if ((!was.has(rec.id) || !untouched(pat, was.get(rec.id), rec)) && !(now && now.has(rec.id)) && !(excused.has(String(rec.id)) && /waiting$/.test(pat)) && !(pat === 'seedInventory.adjustments' && droppedLines.has(String(rec.id))) && !(pat === 'plantings' && batches.has(String(rec.id))) && !pickDropped(path, rec, after) && !labOnce(path, rec, after) && !labTestOnce(path, rec, after) && !checkOnce(path, rec, after) && !under(path)) { why = `A record one side added or changed is not in the joined plan (${path.concat('#' + rec.id).join('.')}).`; return; }
      });
      if (why) return why;
    }
    for (const path of [['lrfNext', 'harvestEntries'], ['lrfNextKeep', 'keep', 'harvestEntries']]) for (const side of [mine, theirs]) for (const [id, x] of Object.entries(besideAt(side, path))) {
      if (!besideAt(start, path)[id] && !besideAt(plan, path)[id] && !listAt(plan, path).has(id) && !takenBack(path, id)) return `A picking kept until the grower says what it was is not in the joined plan (${id}).`;
    }
    const lost = walkLost(start, mine, theirs, plan);
    if (lost) return `A farm walk's record one side added or changed is not in the joined plan (${lost}).`;
    // 4
    const twice = new Set(items.filter(x => x.kind === 'recorded-twice' || (x.kind === 'failed-before-work' && x.whose === 'theirs')).map(x => `${x.id}|${x.job}`));   // dropped from this device, and said
    const S = new Map(listOf(start, 'plantings').map(p => [p.id, p])), P = new Map(listOf(plan, 'plantings').map(p => [p.id, p]));
    const M = new Map(listOf(mine, 'plantings').map(p => [p.id, p])), T = new Map(listOf(theirs, 'plantings').map(p => [p.id, p]));
    for (const [side, other, name] of [[M, T, 'mine'], [T, M, 'theirs']]) for (const [id, p] of side) {
      for (const [kind, date] of Object.entries(doneOf(p))) {
        const before = doneOf(S.get(id))[kind], joined = P.get(id);
        if (same(before, date)) { const o = other.get(id); if (!o || !same(doneOf(o)[kind], date)) continue; }   // unchanged here: the other side may have taken it back or dated it again, or taken the planting out
        if (name === 'mine' && twice.has(`${id}|${kind}`)) continue;
        // the other side had seen this very recording (its line is in that side's history) and went on from it, to take it back or record it again
        const job = jobOf(p, kind), seen = job && job.line && other.has(id) && linesOf(other.get(id), 'history').some(x => same(x, job.line));
        if (seen && !same(doneOf(other.get(id))[kind], date)) continue;
        if (!joined || !same(doneOf(joined)[kind], date)) return `Work recorded on a planting is not in the joined plan (${id}, ${kind}, ${date}).`;
      }
    }
    // 5: worked a second way. The counts were set from which side's record of each sowing stands; here they are worked from
    // the seed lines the joined plantings ended up with, and the two must agree.
    const inv = stockOf(plan);
    if (inv) {
      for (const p of listOf(plan, 'plantings')) {
        const n = q => new Set(linesOf(q, 'seedUse').filter(u => !isAgain(u)).map(batchOf).filter(b => b != null)).size;   // a tray sown again draws more than once
        if (n(p) > Math.max(1, n(M.get(p.id)), n(T.get(p.id)))) return `A planting draws seed for more than one sowing (${p.id}).`;
      }
      const home = new Map();
      for (const side of [start, mine, theirs, plan]) for (const p of listOf(side, 'plantings')) {
        for (const x of linesOf(p, 'history')) if (sowingOf(x) != null) home.set(String(sowingOf(x)), p.id);
        for (const u of linesOf(p, 'seedUse')) if (isAgain(u) && batchOf(u) != null) home.set(String(batchOf(u)), p.id);
      }
      const unitOf = new Map(), lotP = new Map(listOf(inv, 'lots').map(l => [String(l.id), l]));
      const drawn = plan => { const out = new Map(); for (const p of listOf(plan, 'plantings')) for (const u of linesOf(p, 'seedUse')) if (isObj(u) && u.lotId != null && batchOf(u) != null) { const key = batchOf(u) + '\u0000' + u.lotId; out.set(key, round6((out.get(key) || 0) + num(u.quantity))); unitOf.set(key, u.unit); } return out; };
      drawn(start);   // for the units
      const lines = drawn(plan), linesM = drawn(mine), linesT = drawn(theirs);
      // What a sowing drew from a lot: its seed lines. Only seed taken back after its lot was gone is in the logs and not in the lines:
      // both logs then say so alike, and either both sides hold the planting with those lines, or one does and the lot is
      // deleted or refiled in the joined plan too. A lot that stays on hand has to get its seed back.
      const drew = (batch, lotId, m, t) => {
        const key = batch + '\u0000' + lotId, id = home.get(batch), n = lines.get(key) || 0, own = [[M, linesM], [T, linesT]].filter(([has, x]) => has.has(id) && near(x.get(key) || 0, n)).length, lot = lotP.get(String(lotId));
        return near(m, t) && (own === 2 || (own === 1 && !!lot && (lot.deleted === true || (unitOf.has(key) && lot.unit !== unitOf.get(key))))) ? t : -n;
      };
      let want;
      try { want = counts(start, mine, theirs, plan, (batch, lotId, s, m, t) => (P.has(home.get(batch)) ? drew(batch, lotId, m, t) : byLog(s, m, t))); } catch (_) { return 'The seed on hand could not be added up.'; }
      for (const lot of listOf(inv, 'lots')) {
        const to = want.get(lot.id);
        if (!to) continue;
        if (num(lot.quantity) < 0) return `A seed lot's count is below zero (${lot.id}).`;
        if (!near(num(lot.quantity), Math.max(0, to.q))) return `The seed on hand does not add up (${lot.id}: ${lot.quantity}, and it should be ${Math.max(0, to.q)}).`;
        if (to.q < -1e-6 && !items.some(x => x.kind === 'seed-short' && x.id === lot.id)) return `A seed lot was drawn below zero and the report does not say so (${lot.id}).`;
      }
      // and a third way: each lot's count follows the joined change log, as the cloud's follows the cloud's, so that the joined plan can be joined again
      const iT = stockOf(theirs), logT = new Map(listOf(iT, 'adjustments').map(e => [e.id, e])), logP = new Map(listOf(inv, 'adjustments').map(e => [e.id, e])), lotsT = new Map(listOf(iT, 'lots').map(l => [l.id, l])), apart = setApart(inv), apartT = setApart(iT);
      const moved = new Map(), add = (e, sign) => { if (e.lotId != null) moved.set(e.lotId, round6((moved.get(e.lotId) || 0) + sign * changeOf(e))); };
      for (const [id, e] of logP) if (!logT.has(id)) add(e, 1);
      for (const [id, e] of logT) if (!logP.has(id)) add(e, -1);
      for (const lot of listOf(inv, 'lots')) { const was = lotsT.get(lot.id); if (was && lot.deleted !== true && was.deleted !== true && !near(num(lot.quantity), num(was.quantity) + (moved.get(lot.id) || 0) + apart(lot.id) - apartT(lot.id))) return `A seed lot's count does not follow the joined record of changes (${lot.id}).`; }
    }
    return '';
  }

  // ───────────────────────────── a sale read from the books ─────────────────────────────
  /** An invoice's SyncToken as a number, or null: the books raise it by one at each edit. */
  function tokenOf(rec) {
    const raw = isObj(rec) && rec.syncToken != null ? String(rec.syncToken).trim() : '';
    const n = raw === '' ? NaN : Number(raw);
    return Number.isFinite(n) ? n : null;
  }
  /** An invoice's LastUpdatedTime in milliseconds, or null. */
  function updatedOf(rec) {
    const ms = isObj(rec) && typeof rec.lastUpdated === 'string' ? Date.parse(rec.lastUpdated) : NaN;
    return Number.isFinite(ms) ? ms : null;
  }
  /**
   * Which of two reads of one invoice line is the later: above zero for `a`, below for `b`, zero when they cannot be told.
   * By the SyncToken, compared as a number; where either has none, or the two are equal, by LastUpdatedTime. Where neither
   * tells, a mark of a sale gone is the later: the books do not bring back a voided or deleted invoice.
   */
  function laterRead(a, b) {
    const ta = tokenOf(a);
    const tb = tokenOf(b);
    if (ta !== null && tb !== null && ta !== tb) return ta - tb;
    const ua = updatedOf(a);
    const ub = updatedOf(b);
    if (ua !== null && ub !== null && ua !== ub) return ua - ub;
    const goneA = isObj(a) && !!a.gone;
    const goneB = isObj(b) && !!b.gone;
    if (goneA === goneB) return 0;
    return goneA ? 1 : -1;
  }
  /**
   * #347: one sale that both sides read again since they last agreed (js/sales.js). It is taken whole from the side whose read
   * of the invoice is the later, the cloud or this device alike; a void or delete is kept as a mark with its read, so it beats
   * an older edit. Two reads that cannot be told apart: the cloud's, and this device's is reported.
   */
  function joinSale(ctx, pat, path, s, m, t) {
    const order = laterRead(m, t);
    if (order > 0) return m;
    if (order < 0) return t;
    said(ctx, { kind: 'same-box', path, mine: m, theirs: t });
    return t;
  }

  // ───────────────────────────── the farm walk and the week it feeds (#451) ─────────────────────────────
  /** When a reading says it was taken, in milliseconds, or null. Times are compared as times, never as text. */
  function takenAt(rec) {
    const ms = isObj(rec) && typeof rec.at === 'string' ? Date.parse(rec.at) : NaN;
    return Number.isFinite(ms) ? ms : null;
  }
  /** One side took it out and the other changed it: it stays, as changed, whichever side that is. */
  function keepChanged(ctx, path, m, t) {
    const removedBy = m == null ? 'mine' : 'theirs';
    said(ctx, { kind: 'kept', path, id: String(path[path.length - 1]).replace(/^#/, ''), removedBy });
    return m == null ? t : m;
  }
  /**
   * One reading both sides changed, taken whole by the time it was taken and not by which device synced last: the later stands
   * (sign 1) or the earlier (sign -1), and nothing is said. One time that does not read gives way to one that does. Where the
   * times cannot tell, the cloud's stands and this device's is reported, as for a sale (joinSale).
   */
  function joinByTime(sign) {
    return function (ctx, pat, path, s, m, t) {
      if (m == null || t == null) return keepChanged(ctx, path, m, t);
      const mineAt = takenAt(m);
      const theirsAt = takenAt(t);
      if (mineAt !== null && theirsAt !== null && mineAt !== theirsAt) return (mineAt - theirsAt) * sign > 0 ? m : t;
      if (mineAt !== null && theirsAt === null) return m;
      if (mineAt === null && theirsAt !== null) return t;
      said(ctx, { kind: 'same-box', path, mine: m, theirs: t });
      return t;
    };
  }
  const joinLater = joinByTime(1);
  const joinEarlier = joinByTime(-1);
  /**
   * One look, spray or release, or one product's label, changed on both sides (js/pestlog.js): whole from the later time, but what stands
   * beside it is no change of what was done or of the label's figures. A note added offline would else put back the hours to stay out that
   * the other phone put right, or bring back an entry the other took out; and an order pressed on one would be lost to a count put right on
   * the other.
   */
  const joinBesides = beside => function (ctx, pat, path, s, m, t) {
    const done = x => Object.fromEntries(Object.entries(x).filter(([k]) => k !== 'at' && !beside.includes(k)));
    if (![s, m, t].every(isObj)) return joinLater(ctx, pat, path, s, m, t);
    const mine = !same(done(m), done(s)), theirs = !same(done(t), done(s));
    if ((mine && theirs) || takenAt(m) === null || takenAt(t) === null) return joinLater(ctx, pat, path, s, m, t);
    const late = takenAt(m) > takenAt(t) ? m : t, out = { ...(mine ? m : theirs ? t : late), at: late.at };
    for (const k of beside) {
      const from = same(m[k], s[k]) ? t : same(t[k], s[k]) ? m : late;
      if (from[k] === undefined) delete out[k]; else out[k] = from[k];
    }
    return out;
  };
  const PROBLEM_NAMING = ['code', 'namedBy', 'namedAt', 'keptUnknown'];
  function namedAtMs(rec) {
    const ms = isObj(rec) && typeof rec.namedAt === 'string' ? Date.parse(rec.namedAt) : NaN;
    return Number.isFinite(ms) ? ms : null;
  }
  function hasProblemNaming(rec) {
    return isObj(rec) && (namedAtMs(rec) !== null || Boolean(rec.namedBy) || rec.keptUnknown === true);
  }
  function problemNamingOf(rec) {
    if (!isObj(rec)) return null;
    const out = {};
    for (const k of PROBLEM_NAMING) {
      if (Object.prototype.hasOwnProperty.call(rec, k)) out[k] = rec[k];
    }
    return out;
  }
  function problemBodyOf(rec) {
    if (!isObj(rec)) return null;
    const out = {};
    for (const [k, v] of Object.entries(rec)) {
      if (!PROBLEM_NAMING.includes(k)) out[k] = v;
    }
    return out;
  }
  /**
   * One walk find changed on both sides (#1090): naming fields (code, namedBy, namedAt, keptUnknown) join by namedAt and the
   * rest (places, severity, photos, note, at) join by at, so an offline edit never erases a name and a name never erases a photo.
   */
  function joinProblem(ctx, pat, path, s, m, t) {
    if (m == null || t == null) return keepChanged(ctx, path, m, t);
    if (!isObj(m) || !isObj(t)) {
      said(ctx, { kind: 'same-box', path, mine: m, theirs: t });
      return t;
    }
    if (!hasProblemNaming(m) && !hasProblemNaming(t) && !hasProblemNaming(s)) {
      return joinLater(ctx, pat, path, s, m, t);
    }
    const baseOk = isObj(s);
    const sBody = baseOk ? problemBodyOf(s) : null;
    const mBody = problemBodyOf(m);
    const tBody = problemBodyOf(t);
    let bodyWin;
    if (baseOk && same(mBody, sBody) && !same(tBody, sBody)) bodyWin = t;
    else if (baseOk && same(tBody, sBody) && !same(mBody, sBody)) bodyWin = m;
    else if (same(mBody, tBody)) bodyWin = t;
    else bodyWin = joinLater(ctx, pat, path, s, m, t);

    const sName = baseOk ? problemNamingOf(s) : null;
    const mName = problemNamingOf(m);
    const tName = problemNamingOf(t);
    let nameWin;
    if (baseOk && same(mName, sName) && !same(tName, sName)) nameWin = t;
    else if (baseOk && same(tName, sName) && !same(mName, sName)) nameWin = m;
    else if (same(mName, tName)) nameWin = t;
    else {
      const mNamed = namedAtMs(m);
      const tNamed = namedAtMs(t);
      const mMs = mNamed !== null ? mNamed : (baseOk && m.code !== s.code ? takenAt(m) : null);
      const tMs = tNamed !== null ? tNamed : (baseOk && t.code !== s.code ? takenAt(t) : null);
      if (!baseOk && m.code !== t.code && (mNamed === null) !== (tNamed === null)) {
        said(ctx, { kind: 'same-box', path, mine: m, theirs: t });
        nameWin = t;
      } else if (mMs !== null && tMs !== null && mMs !== tMs) {
        nameWin = mMs > tMs ? m : t;
      } else if (mMs !== null && tMs === null) {
        nameWin = m;
      } else if (mMs === null && tMs !== null) {
        nameWin = t;
      } else {
        said(ctx, { kind: 'same-box', path, mine: m, theirs: t });
        nameWin = t;
      }
    }

    const out = { ...bodyWin };
    for (const k of PROBLEM_NAMING) {
      if (Object.prototype.hasOwnProperty.call(nameWin, k)) out[k] = nameWin[k];
      else delete out[k];
    }
    return out;
  }
  /** Scout's guesses for one find (#1090): an answered row stands over waiting or failed whatever the times; later time decides between two answers. */
  function joinSuggestion(ctx, pat, path, s, m, t) {
    if (m == null || t == null) return keepChanged(ctx, path, m, t);
    if (!isObj(m) || !isObj(t)) {
      said(ctx, { kind: 'same-box', path, mine: m, theirs: t });
      return t;
    }
    const mAns = m.state === 'answered' && Array.isArray(m.names) && m.names.length > 0;
    const tAns = t.state === 'answered' && Array.isArray(t.names) && t.names.length > 0;
    if (mAns && !tAns) return m;
    if (tAns && !mAns) return t;
    return joinLater(ctx, pat, path, s, m, t);
  }
  function sampleMetaOf(rec) {
    if (!isObj(rec)) return null;
    const out = {};
    for (const [k, v] of Object.entries(rec)) {
      if (k !== 'testId' && k !== 'answer' && k !== 'at') out[k] = v;
    }
    return out;
  }
  /** One lab sample row (#1091): keeps a linked tissue test or disease lab answer alongside an offline metadata edit in either time order. */
  function joinSample(ctx, pat, path, s, m, t) {
    if (m == null || t == null) return keepChanged(ctx, path, m, t);
    if (!isObj(m) || !isObj(t) || m.kind !== t.kind) return joinLater(ctx, pat, path, s, m, t);
    const resKey = m.kind === 'tissue' ? 'testId' : m.kind === 'disease' ? 'answer' : '';
    if (!resKey) return joinLater(ctx, pat, path, s, m, t);
    const mHas = m.kind === 'tissue' ? (typeof m.testId === 'string' && Boolean(m.testId.trim())) : isObj(m.answer);
    const tHas = t.kind === 'tissue' ? (typeof t.testId === 'string' && Boolean(t.testId.trim())) : isObj(t.answer);
    const baseOk = isObj(s) && s.kind === m.kind;
    const sMeta = baseOk ? sampleMetaOf(s) : null;
    const mMeta = sampleMetaOf(m);
    const tMeta = sampleMetaOf(t);
    let metaWin;
    if (baseOk && same(mMeta, sMeta) && !same(tMeta, sMeta)) metaWin = t;
    else if (baseOk && same(tMeta, sMeta) && !same(mMeta, sMeta)) metaWin = m;
    else if (same(mMeta, tMeta)) metaWin = t;
    else metaWin = joinLater(ctx, pat, path, s, m, t);

    let resWin;
    if (baseOk && same(m[resKey], s[resKey]) && !same(t[resKey], s[resKey])) resWin = t;
    else if (baseOk && same(t[resKey], s[resKey]) && !same(m[resKey], s[resKey])) resWin = m;
    else if (same(m[resKey], t[resKey])) resWin = t;
    else if (mHas && !tHas) resWin = m;
    else if (tHas && !mHas) resWin = t;
    else resWin = joinLater(ctx, pat, path, s, m, t);

    const out = { ...metaWin };
    if (Object.prototype.hasOwnProperty.call(resWin, resKey)) out[resKey] = resWin[resKey];
    else delete out[resKey];
    const mAt = takenAt(m);
    const tAt = takenAt(t);
    if (mAt !== null && tAt !== null) out.at = mAt >= tAt ? m.at : t.at;
    else if (mAt !== null) out.at = m.at;
    else if (tAt !== null) out.at = t.at;
    return out;
  }
  /**
   * One fertility check changed on both sides: two readings that each say when, the later. A check is also edited in its own
   * sheet, and one moved to another day has lost its time (js/waterfeed.js), so a time on one side alone says nothing of which
   * change came last: the cloud's stands and this device's is reported.
   */
  function joinCheck(ctx, pat, path, s, m, t) {
    if (takenAt(m) !== null && takenAt(t) !== null) return joinLater(ctx, pat, path, s, m, t);
    said(ctx, { kind: 'same-box', path, mine: m, theirs: t });
    return t;
  }
  /** A record of two parts, each with its own time (a task's words and its tick, a change's proposal and its answer): joined part by part, and kept whole where one side took it out. */
  function joinKept(ctx, pat, path, s, m, t) {
    if (m == null || t == null) return keepChanged(ctx, path, m, t);
    if (!isObj(m) || !isObj(t)) {
      said(ctx, { kind: 'same-box', path, mine: m, theirs: t });
      return t;
    }
    return joinObject(ctx, pat, path, isObj(s) ? s : {}, m, t);
  }
  /**
   * A map of records, or a record that holds maps, that one side no longer has at all (its first entry was undone there) while
   * the other side changed it: joined as a map with nothing in it, so that what the other side added stays and what was taken
   * out stays out. A record keeps its own plain keys (its garden, its day). Nothing left in it: it is gone.
   */
  function joinMissing(ctx, pat, path, s, m, t) {
    if ((m == null) === (t == null) || !isObj(m == null ? t : m)) return joinKept(ctx, pat, path, s, m, t);
    const start = isObj(s) ? s : {};
    const bare = Object.fromEntries(Object.entries(start).filter(([, value]) => !isObj(value)));
    const out = joinObject(ctx, pat, path, start, m == null ? bare : m, t == null ? bare : t);
    return Object.values(out).some(isObj) ? out : undefined;
  }
  /**
   * One day of watering advice, or its links map: missing on one side is joined as empty (as joinMissing), and a part
   * removed on one side while corrected on the other stays as corrected, whichever side removed it (keepChanged).
   */
  function joinDayParts(ctx, pat, path, s, m, t) {
    const oneGone = (m == null) !== (t == null);
    if (oneGone && !isObj(m == null ? t : m)) {
      return keepChanged(ctx, path, m, t);
    }
    if (!oneGone && (!isObj(m) || !isObj(t))) {
      said(ctx, { kind: 'same-box', path, mine: m, theirs: t });
      return t;
    }
    const start = isObj(s) ? s : {};
    const bare = oneGone ? Object.fromEntries(Object.entries(start).filter(([, value]) => !isObj(value))) : {};
    const mm = m == null ? bare : m;
    const tt = t == null ? bare : t;
    const special = Object.create(null);
    for (const key of new Set([...Object.keys(tt), ...Object.keys(mm)])) {
      const childPat = pat ? pat + '.' + esc(key) : esc(key);
      if (starredRule(ctx, childPat)) {
        continue;
      }
      const sv = start[key];
      const mv = mm[key];
      const tv = tt[key];
      if ((mv == null) === (tv == null)) {
        continue;
      }
      if (same(sv, mv) || same(sv, tv)) {
        continue;
      }
      special[key] = keepChanged(ctx, path.concat(key), mv, tv);
    }
    const out = joinObject(ctx, pat, path, start, mm, tt, Object.keys(special).length ? special : undefined);
    return oneGone && !Object.values(out).some(isObj) ? undefined : out;
  }
  /** One whole record in a map: taken whole on concurrent edits, and kept when one side took it out while the other changed it. */
  function joinWholeKept(ctx, pat, path, s, m, t) {
    if (m == null || t == null) {
      return keepChanged(ctx, path, m, t);
    }
    said(ctx, { kind: 'same-box', path, mine: m, theirs: t });
    return t;
  }
  /**
   * One thing standing in a greenhouse, taken whole (#1046): `at` is when it was said, so the same word said on two devices is one.
   * Taken out here and changed there, or the other way round: it stays, as changed. So does one a side undid.
   */
  function joinThing(ctx, pat, path, s, m, t) {
    if (m == null || t == null) return keepChanged(ctx, path, m, t);
    const bare = o => (isObj(o) ? { ...o, at: null } : o), later = String(m.at) > String(t.at) ? m : t;
    if (same(bare(m), bare(t))) return later;
    if (isObj(s) && same(bare(s), bare(t))) return m;
    if (isObj(s) && same(bare(s), bare(m))) return t;
    if (!m.gone !== !t.gone) {
      said(ctx, { kind: 'kept', path, id: String(path[path.length - 1]), removedBy: m.gone ? 'mine' : 'theirs' });
      return m.gone ? t : m;
    }
    // #1133: a thermostat set on both sides keeps both settings, each from its day; only what else differs is a choice between them
    const set = joinSettings(s, m, t), rest = o => ({ ...o, at: null, atF: null, was: null });
    if (!set || !same(rest(m), rest(t))) said(ctx, { kind: 'same-box', path, mine: m, theirs: t });
    return set ? { ...t, ...set, at: later.at } : t;
  }
  /** The backup thermostat's two histories as one, by the days of the changes (`was`: the setting in force before the day `to`).
   *  Of two changes on one day the later said stands. Null where a side's setting is not told by its history. */
  function joinSettings(s, m, t) {
    const changes = o => (Array.isArray(o.was) ? [...o.was].sort((a, b) => (a.to < b.to ? -1 : 1)).map((w, i, all) => ({ day: w.to, from: w.atF, atF: i + 1 < all.length ? all[i + 1].atF : o.atF, at: String(o.at) })) : []);
    const before = isObj(s) ? changes(s) : [], fresh = o => changes(o).filter(c => !before.some(b => b.day === c.day && b.atF === c.atF));
    const told = o => fresh(o).length > 0 || (isObj(s) && o.atF === s.atF);
    const mine = fresh(m), theirs = fresh(t);
    if (!(mine.length || theirs.length) || !told(m) || !told(t)) return null;
    const days = new Map();
    for (const c of [...before, ...[...mine, ...theirs].sort((a, b) => (a.at < b.at ? -1 : 1))]) days.set(c.day, c);
    const all = [...days.values()].sort((a, b) => (a.day < b.day ? -1 : 1)), was = [];
    let atF = all[0].from;
    for (const c of all) {
      if (c.atF !== atF) was.push({ to: c.day, atF });
      atF = c.atF;
    }
    return { atF, was };
  }
  /** The whole water and feed book gone in the cloud, and changed here: gone, as ever, but for the walk's and the week's records. */
  function joinBook(ctx, pat, path, s, m, t) {
    if (isObj(m) && isObj(t) && (s == null || isObj(s))) return joinObject(ctx, pat, path, s || {}, m, t);
    said(ctx, { kind: 'same-box', path, mine: m, theirs: t });
    if (!isObj(m) || t != null) return t;
    const out = {};
    for (const key of WALK_MAPS) {
      const value = join(ctx, pat + '.' + key, path.concat(key), isObj(s) ? s[key] : undefined, m[key], undefined);
      if (value !== undefined) out[key] = value;
    }
    return Object.keys(out).length ? out : t;
  }
  const PLACEMENT_PARTS = new Set(['endAt', 'steppedOut', 'steppedOutAt', 'at', 'atUpdatedAt', 'fromTopFt', 'fromTopAt', 'marks']);
  const MARK_KINDS = ['full', 'refill'];
  const MARK_DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
  const MARK_TZ_RE = /(?:Z|[+-]\d{2}:?\d{2})$/i;
  const markDayFormatters = new Map();
  function isoMs(raw) {
    const ms = typeof raw === 'string' ? Date.parse(raw) : NaN;
    return Number.isFinite(ms) ? ms : null;
  }
  function markDayOf(raw, timeZone) {
    if (typeof raw !== 'string') {
      return { day: null, ms: null };
    }
    const text = raw.trim();
    const match = MARK_DAY_RE.exec(text);
    if (match) {
      const y = Number(match[1]);
      const mo = Number(match[2]);
      const d = Number(match[3]);
      const dt = new Date(Date.UTC(y, mo - 1, d));
      if (y >= 2000 && dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d) {
        return { day: text, ms: null };
      }
      return { day: null, ms: null };
    }
    if (!MARK_TZ_RE.test(text)) {
      return { day: null, ms: null };
    }
    const ms = Date.parse(text);
    if (!Number.isFinite(ms)) {
      return { day: null, ms: null };
    }
    const tz = typeof timeZone === 'string' && timeZone.trim() ? timeZone.trim() : 'America/New_York';
    let fmt = markDayFormatters.get(tz);
    if (!fmt) {
      try {
        fmt = new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' });
      } catch (_) {
        fmt = markDayFormatters.get('America/New_York')
          || new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
      }
      markDayFormatters.set(tz, fmt);
    }
    const parts = fmt.formatToParts(new Date(ms));
    const y = parts.find(x => x.type === 'year')?.value;
    const mo = parts.find(x => x.type === 'month')?.value;
    const d = parts.find(x => x.type === 'day')?.value;
    return { day: y && mo && d ? `${y}-${mo}-${d}` : null, ms };
  }
  /**
   * A placement's marks as the meter's own code keeps them (js/equipment.js, markEntriesOf): one for each kind and day. Two on a day
   * are told apart by their time where both have one; else the later in the history stands, and the mark that counts now over both.
   */
  function markDays(marks, timeZone) {
    const out = new Map();
    const put = (kind, raw) => {
      if (!isObj(raw) || !MARK_KINDS.includes(kind)) {
        return;
      }
      const entry = { kind, reading: raw.reading, at: raw.at };
      const { day, ms } = markDayOf(raw.at, timeZone);
      const key = `${day || canon(raw.at)}|${kind}`;
      const prev = out.get(key);
      if (!prev || ms === null || prev.ms === null || ms >= prev.ms) {
        out.set(key, { entry, ms });
      }
    };
    if (isObj(marks)) {
      for (const item of Array.isArray(marks.history) ? marks.history : []) {
        put(isObj(item) ? item.kind : '', item);
      }
      for (const kind of MARK_KINDS) {
        put(kind, marks[kind]);
      }
    }
    return out;
  }
  /**
   * One placement's meter marks (#801 part 2a), joined day by day: what one side set, put right or took back is that side's. Two
   * readings of one kind for one day: the later time, or the cloud's, and this device's is reported. The marks that count now and the
   * history are then made from the days, so neither can say what the other does not.
   */
  function joinPlacementMarks(ctx, path, base, m, t) {
    const hasBase = isObj(base);
    const sMarks = hasBase ? base.marks : undefined;
    const mMarks = m.marks;
    const tMarks = t.marks;
    if (same(mMarks, tMarks) || (hasBase && same(sMarks, mMarks))) {
      return tMarks;
    }
    if (hasBase && same(sMarks, tMarks)) {
      return mMarks;
    }
    if ((mMarks != null && !isObj(mMarks)) || (tMarks != null && !isObj(tMarks))) {
      said(ctx, { kind: 'same-box', path: path.concat('marks'), mine: mMarks, theirs: tMarks });
      return tMarks;
    }
    const S = markDays(sMarks, ctx.timeZone);
    const A = markDays(mMarks, ctx.timeZone);
    const B = markDays(tMarks, ctx.timeZone);
    const joined = [];
    for (const key of new Set([...S.keys(), ...A.keys(), ...B.keys()])) {
      const was = S.get(key);
      const mine = A.get(key);
      const theirs = B.get(key);
      const unchanged = side => same(was && was.entry, side && side.entry);
      let stands = theirs;
      if (unchanged(theirs) || (!theirs && !unchanged(mine))) {
        stands = mine;
      } else if (mine && theirs && !unchanged(mine) && !same(mine.entry.reading, theirs.entry.reading)) {
        if (mine.ms !== null && theirs.ms !== null && mine.ms !== theirs.ms) {
          stands = mine.ms > theirs.ms ? mine : theirs;
        } else {
          const box = side => ({ reading: side.entry.reading, at: side.entry.at });
          said(ctx, { kind: 'same-box', path: path.concat('marks', mine.entry.kind, key.split('|')[0]), mine: box(mine), theirs: box(theirs) });   // by its day: two clashed days are two rows to the grower
        }
      }
      if (stands) {
        joined.push({ key, entry: stands.entry });
      }
    }
    joined.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));   // by day, and full before refill
    const out = {};
    for (const { entry } of joined) {
      out[entry.kind] = { reading: entry.reading, at: entry.at };
    }
    if (joined.length > Object.keys(out).length) {
      out.history = joined.map(x => x.entry);
    }
    return joined.length ? out : null;
  }
  function corePlacement(rec) {
    const out = {};
    for (const key of Object.keys(rec)) {
      if (!PLACEMENT_PARTS.has(key)) {
        out[key] = rec[key];
      }
    }
    return out;
  }
  function joinStampedField(ctx, path, valueKey, stampKey, base, m, t) {
    const hasBase = isObj(base);
    const sVal = hasBase ? base[valueKey] : undefined;
    const sStamp = hasBase ? base[stampKey] : undefined;
    const mVal = m[valueKey];
    const mStamp = m[stampKey];
    const tVal = t[valueKey];
    const tStamp = t[stampKey];
    const mMs = isoMs(mStamp);
    const tMs = isoMs(tStamp);
    if (same(mVal, tVal)) {
      const stamp = mMs !== null && (tMs === null || mMs > tMs) ? mStamp : tStamp;
      return [tVal, stamp];
    }
    const mineSame = hasBase && same(sVal, mVal) && same(sStamp, mStamp);
    const theirsSame = hasBase && same(sVal, tVal) && same(sStamp, tStamp);
    if (mineSame) {
      return [tVal, tStamp];
    }
    if (theirsSame) {
      return [mVal, mStamp];
    }
    if (mMs !== null && tMs !== null && mMs !== tMs) {
      return mMs > tMs ? [mVal, mStamp] : [tVal, tStamp];
    }
    if (mMs !== null && tMs === null) {
      return [mVal, mStamp];
    }
    if (mMs === null && tMs !== null) {
      return [tVal, tStamp];
    }
    said(ctx, { kind: 'same-box', path: path.concat(valueKey), mine: mVal, theirs: tVal });
    return [tVal, tStamp];
  }
  function joinPlacementEnd(ctx, path, base, m, t) {
    const hasBase = isObj(base);
    const sEnd = hasBase ? base.endAt : undefined;
    const mEnd = m.endAt;
    const tEnd = t.endAt;
    if (same(mEnd, tEnd)) {
      return tEnd;
    }
    if (mEnd != null && tEnd == null) {
      if (hasBase && same(sEnd, mEnd)) {
        return tEnd;
      }
      return mEnd;
    }
    if (tEnd != null && mEnd == null) {
      if (hasBase && same(sEnd, tEnd)) {
        return mEnd;
      }
      return tEnd;
    }
    if (hasBase && same(sEnd, mEnd)) {
      return tEnd;
    }
    if (hasBase && same(sEnd, tEnd)) {
      return mEnd;
    }
    said(ctx, { kind: 'same-box', path: path.concat('endAt'), mine: mEnd, theirs: tEnd });
    return tEnd;
  }
  /** One soil-probe placement (#703, #801): core location stays whole, a set endAt from either side stands, steppedOut, at and fromTopFt follow their stamp, and marks join by day. */
  function joinPlacement(ctx, pat, path, s, m, t) {
    if (m == null || t == null) {
      return keepChanged(ctx, path, m, t);
    }
    if (!isObj(m) || !isObj(t)) {
      said(ctx, { kind: 'same-box', path, mine: m, theirs: t });
      return t;
    }
    const base = isObj(s) ? s : null;
    const sCore = base ? corePlacement(base) : null;
    const mCore = corePlacement(m);
    const tCore = corePlacement(t);
    let out;
    if (same(mCore, tCore) || (base && same(sCore, mCore))) {
      out = { ...tCore };
    } else if (base && same(sCore, tCore)) {
      out = { ...mCore };
    } else {
      said(ctx, { kind: 'same-box', path, mine: m, theirs: t });
      out = { ...tCore };
    }
    const endAt = joinPlacementEnd(ctx, path, base, m, t);
    if (endAt !== undefined) {
      out.endAt = endAt;
    }
    const [atVal, atStamp] = joinStampedField(ctx, path, 'at', 'atUpdatedAt', base, m, t);
    if (atVal !== undefined) {
      out.at = atVal;
    }
    if (atStamp !== undefined) {
      out.atUpdatedAt = atStamp;
    }
    const [ftVal, ftStamp] = joinStampedField(ctx, path, 'fromTopFt', 'fromTopAt', base, m, t);
    if (ftVal !== undefined) {
      out.fromTopFt = ftVal;
    }
    if (ftStamp !== undefined) {
      out.fromTopAt = ftStamp;
    }
    const [stepVal, stepStamp] = joinStampedField(ctx, path, 'steppedOut', 'steppedOutAt', base, m, t);
    if (stepVal !== undefined) {
      out.steppedOut = stepVal;
    }
    if (stepStamp !== undefined) {
      out.steppedOutAt = stepStamp;
    }
    const marks = joinPlacementMarks(ctx, path, base, m, t);
    if (marks !== undefined) {
      out.marks = marks;
    }
    return out;
  }
  /**
   * What the crew recorded (#482), where one device has come further down the service's list than the other. A job one of them worked may only
   * have waited on the other, and be taken back there with nothing left to say so. So whatever was taken back since the lower number is read
   * once more (js/crewtake.js, take), from there.
   */
  function joinCrew(ctx, pat, path, s, m, t) {
    const out = joinKept(ctx, pat, path, s, m, t);
    const [low, high] = [m, t].map(x => (isObj(x) && x.upTo) || 0).sort((a, b) => a - b);
    return isObj(out) && low < high ? { ...out, undoFrom: Math.min(low, out.undoFrom ?? low) } : out;
  }
  /**
   * The jobs of helpers that going back to a version took off (backTo): `record planting` -> when the helper recorded it. All that either side
   * wrote down since the start, less what either put back since. Only a device that took such a job in and has not joined since needs the word,
   * and without it the job is joined as any other work: so the newest are enough, as many as the plantings one record may name (js/crewtake.js).
   */
  const WENT_BACK = 400;
  const newestJobs = jobs => Object.fromEntries(Object.entries(jobs).sort(([a, x], [b, y]) => (x === y ? (a < b ? -1 : 1) : x < y ? 1 : -1)).slice(0, WENT_BACK));
  function joinWentBack(ctx, pat, path, s, m, t) {
    const [S, M, T] = [s, m, t].map(x => (isObj(x) ? x : {})), all = { ...M, ...T };
    const out = newestJobs(Object.fromEntries(Object.entries(all).filter(([key]) => !Object.hasOwn(S, key) || (Object.hasOwn(M, key) && Object.hasOwn(T, key)))));
    return Object.keys(out).length ? out : undefined;
  }
  /**
   * An answer to a kitchen (#1308), changed on both devices. What the kitchen was told can't be taken back here, so a sent answer is never
   * dropped for one that was not: it stands, or stays as the `was` of the new answer that waits to be sent. Of two sent, the later;
   * on one day, the one that was not there at the start.
   */
  function joinAnswer(ctx, pat, path, s, m, t) {
    const toldOf = x => (!isObj(x) ? null : x.told ? x : isObj(x.was) && x.was.told ? x.was : null), bare = ({ was, ...rest }) => rest;
    const [mine, theirs] = [toldOf(m), toldOf(t)], older = !!theirs && same(theirs, toldOf(s));
    const last = mine && (!theirs || String(mine.told) > String(theirs.told) || (mine.told === theirs.told && older)) ? mine : theirs;
    if (last && t === undefined) return m;
    if (last && m === undefined) return t;
    if (last && isObj(m) && isObj(t)) {
      if (last === m) {
        const { told, ...sent } = bare(m);
        // the other device still has it as not sent, or has another answer that the kitchen was not told
        if (t.told || same(sent, bare(t))) return m;
      }
      if (last === t && !m.told) {
        const { told, ...sent } = bare(t);
        if (same(sent, bare(m))) return t;
      }
      said(ctx, { kind: 'same-box', path, mine: m, theirs: t });
      const stands = t.told ? (m.told ? t : m) : t;
      return stands.told ? stands : { ...bare(stands), was: bare(last) };
    }
    said(ctx, { kind: 'same-box', path, mine: m, theirs: t });
    return t;
  }
  /**
   * What the grower answered, a key to an answer: to Scout's figures (js/gaps.js), and how far ahead a crop is promised (js/promise.js). Taking the last answer away takes the map with it, so a
   * side without one holds no answers: the other side's own stay, and the map goes when none is left.
   */
  function joinAnswers(ctx, pat, path, s, m, t) {
    if (![s, m, t].every(x => x == null || isObj(x))) return joinKept(ctx, pat, path, s, m, t);
    const out = joinObject(ctx, pat, path, s || {}, m || {}, t || {});
    return Object.keys(out).length ? out : undefined;
  }
  /** One answer, never half of each. Kept on one device and refused on the other: the figure is on the crop, so where it came from stays with it. */
  function joinGap(ctx, pat, path, s, m, t) {
    said(ctx, { kind: 'same-box', path, mine: m, theirs: t });
    return isObj(m) && m.took != null && isObj(t) && t.took == null ? m : t;
  }
  /** What the Forecast said, a week at a time (js/forecastlog.js): every week either side holds, the earlier record of one whole. No record is ever taken out. */
  const joinForecasts = (ctx, pat, path, s, m, t) => (forecastLog() ? forecastLog().join(m, t) : joinMissing(ctx, pat, path, s, m, t));
  /** What kitchens asked for, a week at a time (js/asklog.js): every week either side holds, the later record of one whole. */
  const joinAsks = (ctx, pat, path, s, m, t) => (askLog() ? askLog().join(m, t) : joinMissing(ctx, pat, path, s, m, t));
  const WALK_MAPS = ['weeks', 'walks', 'tasks', 'probePlacements', 'pests', 'forecasts', 'asks'];

  // ───────────────────────────── the merge ─────────────────────────────
  const RULES = {
    'plantings[]': joinPlanting,
    'seedInventory.lots[].quantity': (ctx, pat, path, s, m, t) => t,   // a lot's count is worked out afterwards, from all three plans
    'seedInventory.lots[].splitQuantity': (ctx, pat, path, s, m, t) => t,   // the count of the lot it came off is worked out with it
    'seedInventory.lots[].pouredFrom[].quantity': (ctx, pat, path, s, m, t) => t,   // what each lot brought is worked out with the count of the packet it is in
    'lrfNext.sales[]': joinSale,
    'lrfNext.harvestEntries[]': joinPick,
    'settings.promised': joinAnswers,
    'settings.scoutGaps': joinAnswers,
    'settings.scoutGaps.*': joinGap,
    'lrfNext.kitchenAnswers.*': joinAnswer,
    'lrfNext.pickedTwice': joinMissing,
    'lrfNext.pickedTwice.*': joinLater,   // answered on both devices: the later answer
    'lrfNext.houses': joinMissing,
    'lrfNext.houses.*': joinMissing,
    'lrfNext.houses.*.gear': joinMissing,
    'lrfNext.houses.*.gear.*': joinThing,
    'lrfNext.houses.*.free': joinMissing,
    // #824: what was worked by hand, one key a change: two devices keep both, and one change written by both is taken whole
    'lrfNext.houses.*.log': joinMissing,
    'lrfNext.houses.*.log.*': (ctx, pat, path, s, m, t) => (m == null || t == null ? keepChanged(ctx, path, m, t) : t),
    // #482: each side holds every record up to its number, so the two joined hold every one up to the higher
    'lrfNext.crew': joinCrew,
    'lrfNext.crew.wentBack': joinWentBack,
    'lrfNext.crew.undoFrom': (ctx, pat, path, s, m, t) => (m == null || (t != null && t < m) ? t : m),
    'lrfNext.crew.upTo': (ctx, pat, path, s, m, t) => (m > t ? m : t),
    'lrfNext.waterFeed': joinBook,
    'lrfNext.waterFeed.labs': joinMissing,
    'lrfNext.waterFeed.labs.*': joinWholeKept,
    'lrfNext.waterFeed.probePlacements': joinMissing,
    'lrfNext.waterFeed.probePlacements.*': joinPlacement,
    'lrfNext.waterFeed.fertilityChecks[]': joinCheck,
    'lrfNext.waterFeed.weeks': joinMissing,
    'lrfNext.waterFeed.weeks.*': joinMissing,
    'lrfNext.waterFeed.weeks.*.days': joinMissing,
    'lrfNext.waterFeed.weeks.*.days.*': joinDayParts,
    'lrfNext.waterFeed.weeks.*.days.*.links': joinDayParts,
    'lrfNext.waterFeed.weeks.*.read': joinLater,
    'lrfNext.waterFeed.weeks.*.call': joinEarlier,
    'lrfNext.waterFeed.weeks.*.intent': joinLater,
    'lrfNext.waterFeed.weeks.*.approval': joinLater,   // one decision for every zone, so never half of each
    'lrfNext.waterFeed.weeks.*.changes': joinMissing,
    'lrfNext.waterFeed.weeks.*.changes.*': joinKept,
    'lrfNext.waterFeed.weeks.*.changes.*.proposal': joinLater,
    'lrfNext.waterFeed.weeks.*.changes.*.answer': joinLater,
    'lrfNext.waterFeed.weeks.*.houses': joinMissing,
    'lrfNext.waterFeed.weeks.*.houses.*': joinLater,
    'lrfNext.waterFeed.walks': joinMissing,
    'lrfNext.waterFeed.walks.*': joinMissing,
    'lrfNext.waterFeed.walks.*.plants': joinMissing,
    'lrfNext.waterFeed.walks.*.plants.*': joinLater,
    'lrfNext.waterFeed.walks.*.soil': joinMissing,
    'lrfNext.waterFeed.walks.*.soil.*': joinLater,
    'lrfNext.waterFeed.walks.*.drain': joinMissing,
    'lrfNext.waterFeed.walks.*.drain.*': joinLater,
    'lrfNext.waterFeed.walks.*.leaks': joinMissing,
    'lrfNext.waterFeed.walks.*.leaks.*': joinLater,
    'lrfNext.waterFeed.walks.*.turgor': joinMissing,
    'lrfNext.waterFeed.walks.*.turgor.*': joinLater,
    'lrfNext.waterFeed.walks.*.problems': joinMissing,
    'lrfNext.waterFeed.walks.*.problems.*': joinProblem,
    'lrfNext.waterFeed.walks.*.answers': joinMissing,
    'lrfNext.waterFeed.walks.*.answers.*': joinLater,
    'lrfNext.waterFeed.walks.*.suggestions': joinMissing,
    'lrfNext.waterFeed.walks.*.suggestions.*': joinSuggestion,
    'lrfNext.waterFeed.walks.*.samples': joinMissing,
    'lrfNext.waterFeed.walks.*.samples.*': joinSample,
    'lrfNext.waterFeed.walks.*.set': joinMissing,
    'lrfNext.waterFeed.walks.*.set.*': joinLater,
    'lrfNext.waterFeed.walks.*.lowered': joinMissing,
    'lrfNext.waterFeed.walks.*.lowered.*': joinLater,
    'lrfNext.waterFeed.walks.*.pages': joinMissing,
    'lrfNext.waterFeed.walks.*.pages.*': joinLater,
    'lrfNext.waterFeed.walks.*.picks': joinMissing,
    'lrfNext.waterFeed.walks.*.picks.*': joinLater,
    'lrfNext.waterFeed.walks.*.jobs': joinMissing,
    'lrfNext.waterFeed.walks.*.jobs.*': joinLater,
    'lrfNext.waterFeed.walks.*.steps': joinMissing,
    'lrfNext.waterFeed.walks.*.steps.*': joinLater,
    'lrfNext.waterFeed.tasks': joinMissing,
    'lrfNext.waterFeed.tasks.*': joinKept,
    'lrfNext.waterFeed.tasks.*.auto': joinLater,
    'lrfNext.waterFeed.tasks.*.body': joinLater,
    'lrfNext.waterFeed.tasks.*.tick': joinLater,
    'lrfNext.waterFeed.forecasts': joinForecasts,
    'lrfNext.waterFeed.asks': joinAsks,
    // #1551: a look, a spray, a release or a product's label is one act, so never half from each phone (js/pestlog.js)
    'lrfNext.waterFeed.pests': joinMissing,
    'lrfNext.waterFeed.pests.log': joinMissing,
    'lrfNext.waterFeed.pests.log.*': joinBesides(['note', 'by', 'ordered']),
    'lrfNext.waterFeed.pests.products': joinMissing,
    'lrfNext.waterFeed.pests.products.*': joinBesides(['name', 'off'])
  };
  const STARRED_RULES = Object.keys(RULES).filter(p => p.includes('*')).map(p => [p.split('.'), p]);
  /**
   * Why a plan cannot be joined, or '' when it can: the hold rules of js/planshape.js (its gardens, beds and plantings, and its
   * crops, varieties and seed lots where it has them, must each be a list of records that have ids, none twice). A plan with a
   * planting that has no id would otherwise have its whole list of plantings joined as one value. Without that file nothing is
   * joined.
   */
  function unreadable(plan) {
    const Shape = shape();
    return Shape ? Shape.why(plan) : 'cannot be checked (js/planshape.js is not loaded)';
  }
  const shape = () => root.LRFPlanShape || (typeof module === 'object' && module.exports ? require('./planshape.js') : null);
  const seeds = () => root.LRFSeedLib || (typeof module === 'object' && module.exports ? require('./seedlib.js') : null);
  const forecast = () => root.LRFForecast || (typeof module === 'object' && module.exports ? require('./forecast.js') : null);
  const askLog = () => root.LRFAskLog || (typeof module === 'object' && module.exports ? require('./asklog.js') : null);
  const forecastLog = () => root.LRFForecastLog || (typeof module === 'object' && module.exports ? require('./forecastlog.js') : null);
  const recording = () => root.LRFRecording || (typeof module === 'object' && module.exports ? require('./recording.js') : null);
  const crewTake = () => root.LRFCrewTake || (typeof module === 'object' && module.exports ? require('./crewtake.js') : null);
  const ownYields = () => root.LRFOwnYields || (typeof module === 'object' && module.exports ? require('./ownyields.js') : null);
  /**
   * @param options.order  the pairs of jobs the planner keeps in order on one planting ([['sow', 'field'], …]: the first is
   *                       never dated after the second). The planner's own list is LRFSeedLib.DONE_ORDER. Without it two
   *                       jobs recorded one on each device are not held to an order.
   * @returns { ok: true, plan, report } or { ok: false, why, report }. report.items: what could not be kept as each side left it:
   *   { kind: 'same-box', path, mine, theirs }             changed on both sides to different values: the cloud's stands
   *   { kind: 'kept', path, id, removedBy }                taken out on one side, changed on the other: it stays, as changed
   *   { kind: 'failed-before-work', id, job, on, whose, work }   one device marked the planting failed on `on`, the other recorded
   *                                                        `job` on the later day `work`: the cloud's stands. `whose`: whose was dropped
   *                                                        ('mine': this device's mark; 'theirs': this device's work, against the cloud's mark)
   *   { kind: 'recorded-twice', id, job, mine, theirs }    a job recorded on both sides, or (with `against`) two jobs in an order
   *                                                        the planner refuses: the cloud's stands, this device's is dropped
   *   { kind: 'move-not-applied', id, what, whose }        work was recorded on a planting the other side moved: the move is not applied
   *   { kind: 'seed-short', id, short, loose }             two devices drew more from a lot than it held
   *   { kind: 'placed-and-waiting', id }                   placed on one side, changed while waiting on the other: placed
   *   { kind: 'tray-batches', id, whose, dropped, back, reset }   one live-tray demand plan stands whole from one side (`whose`), and its weekly
   *                                                        batches with it. `dropped`: batches the other side had made; `back`: ones it had
   *                                                        taken out; `reset`: ones it had changed, put back as the side that stands holds them
   *   { kind: 'tray-batch-twice', id, planId, key, kept, dropped, conflict }   each side made a batch for one demand row and week: one stays (`kept`),
   *                                                        the one with work recorded. `conflict`: work is recorded on more than one, and each stays
   *   { kind: 'picked-twice', id, plantingId, date, unit, kept, dropped, conflict }   each side recorded a picking of one planting, day,
   *                                                        product and unit. The same amounts: one is counted, the cloud's (`kept`), and this
   *                                                        device's leaves the list (`dropped`); `held`: it is kept beside it, and the grower is asked. Other amounts, or the same from rows that only partly meet (`conflict`;
   *                                                        `mine` and `theirs`: each side's { marketable, culls }): all stay
   *   { kind: 'sowing-of-removed-planting', batch, whose, planting }   a side sowed a planting and then took it out, and the other side kept
   *                                                        it (`kept`): that sowing's seed stays used. It may be the very sowing the other
   *                                                        side recorded, which then drew seed twice: that is for the grower to say
   */
  const UNSAID = ['houses', 'gapsHidden', 'crew', 'kitchenAnswers', 'pickedTwice', 'saleBuyers', 'saleApart'];
  /**
   * #1046: a planner from before the houses' equipment was saved leaves the whole key out of what it sends. Nothing takes the key away
   * (it is only ever emptied: js/climateview.js), so a side without it says nothing of it: it holds what the start held. The same holds
   * for the weeks with none hidden on purpose (#1374): the page that shows one again leaves the record, emptied. And for what the crew
   * sent (#482): without the number of the last record taken in, those the plan holds would be asked for again. And for the answers given to
   * kitchens (#1308), emptied when the last one is taken back, and the pickings kept until the grower says what they were, and for who bought and
   * the crops not compared with last year (#347), emptied the same.
   */
  function unsaid(start, side) {
    const at = [p => p.lrfNext, p => p.lrfNextKeep?.keep], put = [(p, v) => ({ ...p, lrfNext: v }), (p, v) => ({ ...p, lrfNextKeep: { ...p.lrfNextKeep, keep: v } })];
    return UNSAID.reduce((said, key) => at.reduce((plan, of, i) => {
      const was = of(start)?.[key], own = of(plan);
      if (was === undefined || (own !== undefined && (!isObj(own) || own[key] !== undefined))) return plan;
      const said = { ...own, [key]: was };
      // it may have taken back a harvest that others are kept beside, without knowing of them
      return put[i](plan, key === 'pickedTwice' && own ? recording().settleTwice(said, { from: of(start).harvestEntries, to: own.harvestEntries }) : said);
    }, said), side);
  }
  /** What of a plan is the planner's own, as it is open or as it is saved. */
  const ownIn = plan => (isObj(plan.lrfNext) ? plan.lrfNext : isObj(plan.lrfNextKeep) && isObj(plan.lrfNextKeep.keep) ? plan.lrfNextKeep.keep : {});
  const wentBackIn = plan => { const { crew } = ownIn(plan); return isObj(crew) && isObj(crew.wentBack) ? crew.wentBack : {}; };
  const jobKey = (rec, plantingId) => `${rec} ${plantingId}`;
  /**
   * `side` as it is joined, without the jobs of helpers that the other device took off by going back to a version. Two devices take the same
   * record in by themselves, and one of them then goes back: against the plan both began from, the job would look like work of this side alone.
   * That the job is missing there says nothing, as a record can be passed over or answered too. So a going back writes down which jobs it took off
   * which plantings (backTo, lrfNext.crew.wentBack), and only those go here. One the start has written down already is here again by the
   * grower's own doing (an Undo, or going on to a later version), and stays.
   * The planting is then as the start has it, but for what the grower changed on it, and the seed is back on its lots. That is done only where the
   * jobs taken off are all the work this side adds to the planting. With work, a harvest or a failed mark of the grower's after it, a job
   * is what that work stands on: it stays, and is said. `from`: which side this is, for the report.
   */
  function goneBack(report, start, side, other, from) {
    const known = wentBackIn(start), told = new Set(Object.keys(wentBackIn(other)).filter(key => !Object.hasOwn(known, key)));
    if (!told.size) return side;
    const byId = plan => new Map(listOf(plan, 'plantings').map(p => [p.id, p])), S = byId(start), T = byId(other), picksOf = plan => listOf(ownIn(plan), 'harvestEntries');
    const gone = (x, id) => isObj(x) && !!x.rec && told.has(jobKey(x.rec, id));
    const without = (obj, keys) => Object.fromEntries(Object.entries(obj || {}).filter(([key]) => !keys.has(key))), FLOW = new Set(['history', 'seedUse']);
    const inv = stockOf(side), lots = new Map(listOf(inv, 'lots').map(l => [l.id, l])), poured = new Set([...lots.values()].flatMap(l => partsOf(l).map(x => x.id)));
    const knownPicks = new Set([start, other].flatMap(picksOf).map(x => x.id)), picked = new Set(picksOf(side).filter(x => !knownPicks.has(x.id)).map(x => x.plantingId));
    const batches = new Set(), back = new Map();
    for (const p of listOf(side, 'plantings')) {
      const was = S.get(p.id), there = T.get(p.id);
      if (!was || ![was, p, there || {}].every(readable)) continue;
      const hs = linesOf(was, 'history'), hp = linesOf(p, 'history');
      if (!begins(hs, hp) || !hp.slice(hs.length).some(x => gone(x, p.id))) continue;
      const added = hp.slice(hs.length), kinds = new Set(added.map(kindOf)), sown = new Set(added.map(sowingOf).filter(b => b != null)), us = linesOf(was, 'seedUse'), up = linesOf(p, 'seedUse');
      // a job of the start taken back since, or one the other device recorded itself, is joined as any other
      if ([...kinds].some(kind => doneOf(was)[kind] != null || (there && minus(linesOf(there, 'history'), hs).some(x => kindOf(x) === kind)))) continue;
      // the grower's own work is a line with no record's name, and putting a helper's right writes one too
      const drew = up.filter(u => sown.has(batchOf(u)));
      const alone = added.every(x => isObj(x) && x.rec) && !picked.has(p.id) && same(p.failed, was.failed) && same(without(doneOf(p), kinds), doneOf(was))
        && same(up.filter(u => !sown.has(batchOf(u))), us) && same(without(flowOf(p), FLOW), without(flowOf(was), FLOW))
        && drew.every(u => { const l = lots.get(u.lotId); return u.lotId == null || (!!l && l.deleted !== true && l.unit === u.unit && !poured.has(l.id)); });   // seed goes back only on the lot it came off, as that lot was counted then
      if (!alone) { if (there) said({ report }, { kind: 'kept', path: ['plantings', '#' + p.id], id: p.id, removedBy: from === 'mine' ? 'theirs' : 'mine' }); continue; }
      if (!added.every(x => gone(x, p.id))) continue;   // another helper's job, which nobody went back on, stands on it
      const next = { ...p, done: was.done, workflow: was.workflow };
      for (const key of ['done', 'workflow']) if (next[key] === undefined) delete next[key];
      for (const { follow } of added.slice().reverse()) if (isObj(follow) && same(next.date, follow.to)) { next.date = follow.from; if (follow.sowOn) next.sowOn = follow.sowOn; }
      back.set(p.id, next);
      for (const batch of sown) batches.add(String(batch));
    }
    if (!back.size) return side;
    const out = { ...side, plantings: side.plantings.map(p => back.get(p && p.id) || p) }, logged = new Set(listOf(stockOf(start), 'adjustments').map(e => e.id));
    const drawn = listOf(inv, 'adjustments').filter(e => batches.has(String(batchIn(e))) && !logged.has(e.id));
    if (!drawn.length) return out;
    const lines = new Set(drawn), put = new Map(), wasLot = new Map(listOf(stockOf(start), 'lots').map(l => [l.id, l]));
    for (const e of drawn) put.set(e.lotId, round6((put.get(e.lotId) || 0) - changeOf(e)));
    const lotAsWas = lot => {
      if (!isObj(lot) || !put.has(lot.id)) return lot;
      const now = { ...lot, quantity: round6(num(lot.quantity) + put.get(lot.id)) }, first = wasLot.get(lot.id);
      return first && same({ ...now, updatedAt: first.updatedAt }, { ...first, updatedAt: first.updatedAt }) ? first : now;
    };
    return { ...out, seedInventory: { ...inv, lots: inv.lots.map(lotAsWas), adjustments: inv.adjustments.filter(e => !lines.has(e)) } };
  }
  function merge(start, mine, theirs, options) {
    const report = { items: [], dropped: [] };
    try {
      for (const [plan, name] of [[start, 'at the start'], [mine, 'here'], [theirs, 'in the cloud']]) {
        if (!isObj(plan)) throw new Error(`The plan ${name} is not a plan.`);
        const not = unreadable(plan);
        if (not) throw new Error(`The plan ${name} ${not}.`);
      }
      mine = unsaid(start, mine);
      theirs = unsaid(start, theirs);
      const Crew = crewTake();
      if (Crew) [mine, theirs] = [Crew.heard(start, mine, theirs), Crew.heard(start, theirs, mine)];
      [mine, theirs] = [goneBack(report, start, mine, theirs, 'mine'), goneBack(report, start, theirs, mine, 'theirs')];
      const order = options && Array.isArray(options.order) ? options.order.filter(pair => Array.isArray(pair) && pair.length === 2) : [];
      const sTz = start.settings && start.settings.timeZone;
      const mTz = mine.settings && mine.settings.timeZone;
      const tTz = theirs.settings && theirs.settings.timeZone;
      const timeZone = (same(sTz, tTz) && !same(sTz, mTz) ? mTz : tTz) || mTz || sTz || 'America/New_York';
      const ctx = { report, rules: RULES, order, sowings: new Map(), timeZone };
      let plan = join(ctx, '', [], start, mine, theirs);
      if (plan === mine || plan === theirs) return { ok: true, plan: settleUses(start, mine, theirs, settlePickings(ctx, start, plan, plan, plan)), report };   // one side changed nothing: the other's plan, with its bare picks held to their word
      plan = settleStock(ctx, start, mine, theirs, settleTwins(ctx, start, mine, theirs, settleTrays(ctx, start, mine, theirs, plan)));
      plan = settleWaiting(ctx, start, mine, theirs, settleHarvests(ctx, start, mine, theirs, settlePickings(ctx, start, mine, theirs, plan)));
      plan = settleInjectors(ctx, start, mine, theirs, plan);
      plan = settleLabReports(ctx, start, mine, theirs, plan);
      plan = settleLabTests(ctx, start, mine, theirs, plan);
      plan = settleMovedLabs(ctx, start, mine, theirs, plan);
      plan = settleFertilityChecks(ctx, start, mine, theirs, plan);
      plan = settleUses(start, mine, theirs, plan);
      const why = verify(start, mine, theirs, plan, report);
      // held to its two sides first: the figures an answer brings in with the year may stand on neither
      return why ? { ok: false, why, report } : { ok: true, plan: ownYields() ? ownYields().settle(mine, theirs, plan) : plan, report };
    } catch (error) {
      return { ok: false, why: (error && error.message) || 'The two plans could not be joined.', report };
    }
  }

  // ───────────────────────────── for whoever takes a joined plan in ─────────────────────────────
  /** A plan without what a device notes for itself and without who saved it: two plans alike in this are the same plan to a grower. */
  function bare(plan) {
    if (!isObj(plan)) return plan;
    const out = { ...plan };
    if (isObj(plan.lrfNext)) { out.lrfNext = { ...plan.lrfNext }; for (const pat of QUIET) if (pat.startsWith('lrfNext.')) delete out.lrfNext[pat.slice('lrfNext.'.length)]; }
    if (isObj(plan.lrfNextKeep)) out.lrfNextKeep = { keep: plan.lrfNextKeep.keep };
    return out;
  }
  /** The same, without what the Forecast said and kitchens asked for each week. */
  function unnoted(plan) {
    const out = bare(plan), Log = forecastLog(), less = own => { const { waterFeed, ...rest } = own, book = Log.without(waterFeed); return book == null ? rest : { ...rest, waterFeed: book }; };
    if (!Log || !isObj(out)) return out;
    if (isObj(out.lrfNext)) out.lrfNext = less(out.lrfNext);
    if (isObj(out.lrfNextKeep) && isObj(out.lrfNextKeep.keep)) out.lrfNextKeep = { keep: less(out.lrfNextKeep.keep) };
    return out;
  }
  /**
   * What one plan holds that another did not, counted in a grower's kinds: for the line that says what was taken in.
   * { added, removed, changed, recorded: { sow: n, … }, takenBack: { … }, lists: ['seedInventory', …] } — plantings added, taken
   * out, changed other than by work recorded; jobs recorded, and taken back, by kind; and the other collections that differ.
   */
  function tally(before, after) {
    const B = new Map(listOf(before, 'plantings').map(p => [p.id, p])), seen = new Set(), out = { added: 0, removed: 0, changed: 0, recorded: {}, takenBack: {}, lists: [] };
    for (const p of listOf(after, 'plantings')) {
      seen.add(p.id);
      const b = B.get(p.id);
      let jobs = 0;
      for (const kind of new Set([...Object.keys(doneOf(p)), ...Object.keys(doneOf(b))])) if (!same(doneOf(p)[kind], doneOf(b)[kind])) { const to = doneOf(p)[kind] == null ? out.takenBack : out.recorded; to[kind] = (to[kind] || 0) + 1; jobs++; }
      if (!b) out.added++; else if (!jobs && !same(b, p)) out.changed++;
    }
    for (const id of B.keys()) if (!seen.has(id)) out.removed++;
    const a = bare(after), b = bare(before), own = plan => (isObj(plan.lrfNextKeep) && isObj(plan.lrfNextKeep.keep) ? plan.lrfNextKeep.keep : plan.lrfNext) || {};
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) if (!['plantings', 'lrfNext', 'lrfNextKeep'].includes(key) && !same(a[key], b[key])) out.lists.push(key);
    for (const key of new Set([...Object.keys(own(a)), ...Object.keys(own(b))])) if (!same(own(a)[key], own(b)[key])) out.lists.push(key === 'waterFeed' && forecastLog() && same(forecastLog().without(own(a)[key]) || {}, forecastLog().without(own(b)[key]) || {}) ? 'own.notes' : 'own.' + key);
    out.any = !!(out.added || out.removed || out.changed || Object.keys(out.recorded).length || Object.keys(out.takenBack).length || out.lists.length);
    return out;
  }
  /**
   * Three plans as files hold them, joined: { ok: true, plan, text, same, taken, report } or { ok: false, why, report }.
   * `same`: the joined plan is the cloud's (this device had nothing of its own to add), and `text` is then the cloud's very text. A week's
   * forecast or asks noted here are nothing to send by itself (js/app.js, contentKey): the plan is the same, and `text` holds the note.
   * `taken`: what the joined plan holds that the plan here did not (tally).
   */
  function joinTexts(startText, mineText, theirsText, options) {
    let start, mine, theirs;
    try { start = JSON.parse(startText); mine = JSON.parse(mineText); theirs = JSON.parse(theirsText); } catch (_) { return { ok: false, why: 'One of the plans could not be read.', report: { items: [], dropped: [] } }; }
    const r = merge(start, mine, theirs, options);
    if (!r.ok) return r;
    const Shape = shape();   // what is noted holds nothing: it is counted and said on the console
    if (Shape) Shape.record('join', Shape.notes(r.plan));
    const alike = same(bare(r.plan), bare(theirs));
    return { ok: true, plan: alike ? theirs : r.plan, text: alike ? theirsText : JSON.stringify(r.plan), same: alike || same(unnoted(r.plan), unnoted(theirs)), taken: tally(mine, r.plan), report: r.report };
  }

  /**
   * One record, or one of a plan's collections, joined by the same rules: { value, items }. `place` is where it stands in a plan
   * ("plantings[]", "assumptions", "lrfNext.groups"). The planner's undo uses it to take one step's changes out of a record
   * another device has changed since: the record after the step is the start, the record before it one side, the record now the other.
   * A harvest that is gone since stays gone: undoing its correction would else put it on record again, at the amount that was wrong.
   */
  function joinOne(place, start, mine, theirs) {
    const report = { items: [], dropped: [] };
    if (PICKS.test(place) && [start, mine, theirs].every(Array.isArray)) {
      const after = new Map(start.map(x => [x.id, x])), now = new Set(theirs.map(x => x.id)), gone = mine.filter(x => after.has(x.id) && !now.has(x.id));
      for (const x of gone) if (!same(x, after.get(x.id))) said({ report }, { kind: 'kept', path: [place, '#' + x.id], id: x.id, removedBy: 'theirs' });
      mine = mine.filter(x => !gone.includes(x));
    }
    const ctx = { report, rules: RULES, order: [], sowings: new Map(), timeZone: 'America/New_York' };
    return { value: join(ctx, place, [place], start, mine, theirs), items: report.items };
  }

  // ───────────────────────────── going back to a version ─────────────────────────────
  /**
   * What going back to a version does with each thing a plan holds, by its place. How the farm is laid out, what is planned on it, the work and
   * the seed of its plantings, and how its equipment is set go back with the plan. What was picked, sold, asked for, measured, watered, fed or
   * sprayed happened whatever the plan says, so it stays. A place named in neither stays too, as nothing is lost by it; tests/shape_test.cjs
   * holds every key a plan can have to these two, so that a new one is put in one of them.
   */
  const GOES_BACK = new Set(['v', 'gardens', 'beds', 'plantings', 'crops', 'varieties', 'customers', 'containers', 'map', 'settings', 'assumptions', 'cropUnits', 'salesMix', 'products', 'nursery',
    'planningPreferences', 'seedInventory', 'liveTrayPlans',
    ...['crates', 'trayStart', 'trays', 'groups', 'facts', 'waiting', 'supplies', 'runs', 'gapsHidden', 'houses.*.gear', 'houses.*.free'].map(key => 'lrfNext.' + key),
    ...['zones', 'tanks', 'recipes', 'products', 'constantFeed', 'targets', 'cropTargets', 'tapes', 'regulators', 'injectors', 'setups', 'standard', 'dosatrons', 'feedInjectors', 'fedBy'].map(key => 'lrfNext.waterFeed.' + key)]);
  const STAYS = new Set([
    ...['harvestEntries', 'pickedTwice', 'sales', 'saleItems', 'saleBuyers', 'saleApart', 'buyerDemand', 'kitchenAnswers', 'crew', 'houses.*.log'].map(key => 'lrfNext.' + key),
    ...['reports', 'receipts', 'requests', 'voids', 'accepted', 'review', 'cancelled', 'soil', 'soilDays', 'probePlacements', 'labs', 'labReports', 'labTests', 'labSamples', 'waters', 'fertilityChecks', 'walks', 'weeks', 'tasks',
      'pests', 'forecasts', 'asks'].map(key => 'lrfNext.waterFeed.' + key)]);
  /** Records that are one text under a key: who bought, and the crops left out of a year. They come back with the sales they belong to. */
  const TEXTS = new Set(['lrfNext.saleBuyers', 'lrfNext.saleApart']);
  const PLACES = [...GOES_BACK, ...STAYS], holdsPlaces = pat => PLACES.some(p => p.startsWith(pat + '.'));
  /** Marks on another record, by its id or its job: that it is struck, or which of two reports of one job counts. */
  const MARKS = ['voids', 'accepted', 'review', 'cancelled'];
  /** One thing a plan holds, in two: what goes back with the plan, and what stays. */
  function parted(node, pat) {
    if (GOES_BACK.has(pat)) return [node, undefined];
    if (STAYS.has(pat) || !holdsPlaces(pat) || !isObj(node)) return [undefined, node];
    const back = {}, stays = {}, any = holdsPlaces(pat + '.*');
    for (const [key, value] of Object.entries(node)) {
      const [a, b] = parted(value, `${pat}.${any ? '*' : key}`);
      if (a !== undefined) back[key] = a;
      if (b !== undefined) stays[key] = b;
    }
    return [back, Object.keys(stays).length ? stays : undefined];
  }
  /** The two parts as one again. */
  const whole = (back, stays) => (isObj(back) && isObj(stays) ? Object.fromEntries([...new Set([...Object.keys(back), ...Object.keys(stays)])].map(key => [key, whole(back[key], stays[key])])) : stays === undefined ? back : stays);
  const ruleAt = pat => RULES[pat] || starredRule({ rules: RULES }, pat);
  /** Does a place hold records, each by its own id or key, rather than being one? */
  const holdsRecords = pat => pat === 'lrfNext' || pat === 'lrfNext.waterFeed' || STAYS.has(pat) || ruleAt(pat) === joinMissing;
  /** Is a place one named part of a record, as a week's approval is, and not one of many under keys the data chose? */
  const namedPart = pat => { const place = parts(pat), hit = STARRED_RULES.find(([written]) => fitsStars(written, place)); return !!hit && hit[0][hit[0].length - 1] !== '*'; };
  /**
   * What a version's records and the plan's now are taken to have begun from: what both hold, as the version has it. So one changed or put right
   * since stands as it is now, and one that only one of them holds is that one's own, and stays. That is said of records alone: a part of a record
   * both hold that is there in the version and not now was cleared since, so it is begun from too, and stays cleared. A record is left out where
   * the version's says it is the later, as in one kept aside from another device: then the rules above tell the two apart.
   */
  function shared(then, now, pat) {
    if (idsOf(then) && idsOf(now) && holdsRecords(pat)) { const N = new Map(now.map(x => [x.id, x])); return then.filter(x => N.has(x.id)).map(x => shared(x, N.get(x.id), pat + '[]')).filter(x => x !== undefined); }
    if (!isObj(then) || !isObj(now)) return then;
    const holds = holdsRecords(pat), at = x => [x.updatedAt, wholeAt(pat) ? '' : x.at].filter(v => typeof v === 'string').sort().pop() || '';
    if (!holds && (at(then) > at(now) || (pat === 'lrfNext.sales[]' && laterRead(then, now) > 0))) return undefined;
    if (!holds && ![joinKept, joinDayParts].includes(ruleAt(pat))) return then;   // one record, or one part of it that is read as one
    const own = (key, value) => holds && now[key] === undefined && value !== null && (typeof value === 'object' || TEXTS.has(pat)) && (holdsRecords(`${pat}.${esc(key)}`) || !namedPart(`${pat}.${esc(key)}`));
    return Object.fromEntries(Object.entries(then).filter(([key, value]) => !own(key, value)).map(([key, value]) => [key, shared(value, now[key], `${pat}.${esc(key)}`)]).filter(([, value]) => value !== undefined));
  }
  /** Every key and text in a record, for whether it names another. */
  function namesIn(node, out = new Set()) {
    if (typeof node === 'string') out.add(node);
    else if (node && typeof node === 'object') for (const [key, value] of Object.entries(node)) { out.add(key); namesIn(value, out); }
    return out;
  }
  const without = (book, keys) => Object.fromEntries(Object.entries(book || {}).filter(([key]) => !keys.includes(key)));
  /**
   * A list or a map of records the plan now holds and the version doesn't is left empty, so that what another device put in it meanwhile can still
   * be joined; one that is empty in the version and not in the plan now is nothing.
   */
  function emptiedAs(now, own) {
    const out = { ...own }, none = v => (Array.isArray(v) ? !v.length : isObj(v) && !Object.keys(v).length);
    for (const [key, value] of Object.entries(now)) if (out[key] === undefined && (Array.isArray(value) || UNSAID.includes(key) || (isObj(value) && Object.values(value).every(v => v && typeof v === 'object')))) out[key] = Array.isArray(value) ? [] : {};
    for (const key of Object.keys(out)) if (now[key] === undefined && none(out[key])) delete out[key];
    return out;
  }
  /** The helpers' jobs on a plan's plantings: `record planting` -> when the helper recorded it. */
  const jobsIn = plan => new Map(listOf(plan, 'plantings').flatMap(p => linesOf(p, 'history').filter(x => isObj(x) && x.rec).map(x => [jobKey(x.rec, p.id), String(x.at || '')])));
  /** What the crew sent, with the helpers' jobs that `back` has off its plantings and `now` has on them written down, and those it has on again struck off. */
  function crewGoneBack(crew, now, back) {
    const had = jobsIn(now), has = jobsIn(back), { wentBack, ...rest } = crew;
    const jobs = newestJobs(Object.fromEntries([...Object.entries(isObj(wentBack) ? wentBack : {}).filter(([key]) => had.has(key) || !has.has(key)), ...[...had].filter(([key]) => !has.has(key))]));
    return Object.keys(jobs).length ? { ...rest, wentBack: jobs } : rest;
  }
  /**
   * The plan gone back to a version: `then`, with what stays joined from both by the rules above: every record either holds, and of one both
   * hold the later. What the crew sent, and how far it was read, is as it is now: read again, a helper's work that went back with the plan
   * would be put on it once more. Which of the helpers' jobs went is written down with it, for a device that took them in by itself (goneBack).
   * A record whose planting, bed or garden the version hasn't got keeps its own words.
   * @returns { ok: true, plan, before, returned } or { ok: false, why }. `before`: the plan now, as an Undo puts it back. `returned`: how many
   *   harvests taken back since are on record again.
   */
  function backTo(then, now, options) {
    const own = plan => (isObj(plan.lrfNext) ? plan.lrfNext : {}), bookIn = part => (isObj(part) && isObj(part.waterFeed) ? part.waterFeed : null);
    const [back, had] = parted(own(then), 'lrfNext'), held = parted(own(now), 'lrfNext')[1] || {}, { crew: sent, ...records } = had || {};
    if (bookIn(records) && bookIn(held)) {
      // a mark taken off since stays off: the version's stand only on records the plan now hasn't got
      const known = namesIn(without(held.waterFeed, MARKS)), marks = {};
      for (const key of MARKS) if (isObj(records.waterFeed[key])) marks[key] = Object.fromEntries(Object.entries(records.waterFeed[key]).filter(([id]) => !known.has(id)));
      records.waterFeed = { ...records.waterFeed, ...marks };
    }
    const began = shared(isObj(records.waterFeed) ? { ...records, waterFeed: without(records.waterFeed, MARKS) } : records, held, 'lrfNext');
    const r = merge({ ...then, lrfNext: whole(back, began) }, { ...then, lrfNext: whole(back, records) }, { ...then, lrfNext: whole(back, held) }, options);
    if (!r.ok) return r;
    const out = { ...own(r.plan) };
    if (sent !== undefined && out.crew === undefined) out.crew = sent;
    if (isObj(out.crew)) out.crew = crewGoneBack(out.crew, now, r.plan);
    const book = own(now).waterFeed;
    if (isObj(out.waterFeed) && isObj(book)) {
      // a fertilizer got since stays on the shelf where its deliveries and fills are on record: they would else be of nothing
      const named = namesIn(parted(out.waterFeed, 'lrfNext.waterFeed')[1]), shelf = Object.entries(book.products || {}).filter(([id]) => named.has(id) && !(out.waterFeed.products || {})[id]);
      out.waterFeed = emptiedAs(book, shelf.length ? { ...out.waterFeed, products: { ...out.waterFeed.products, ...Object.fromEntries(shelf) } } : out.waterFeed);
    }
    // a pick that says no use of its own is read by its planting, which may have gone or been set otherwise in the version
    const plan = settleUses(now, then, now, { ...r.plan, lrfNext: emptiedAs(own(now), out) });
    const lacks = UNSAID.filter(key => own(plan)[key] !== undefined && own(now)[key] === undefined), picks = new Set(listOf(own(now), 'harvestEntries').map(x => x.id));
    return { ok: true, plan, before: lacks.length ? { ...now, lrfNext: { ...own(now), ...Object.fromEntries(lacks.map(key => [key, {}])) } } : now, returned: listOf(own(plan), 'harvestEntries').filter(x => !picks.has(x.id)).length };
  }

  const api = { merge, verify, unkeyed, same, tally, bare, joinTexts, joinOne, backTo, laterRead, WHOLE, NO_IDS, TOGETHER, PLACE, TIME, GOES_BACK, STAYS };
  root.LRFMerge = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);

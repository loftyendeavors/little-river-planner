/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — the week's work, with no screen attached.
 *
 * A planting is a chain of jobs: sow, pot up, harden off, plant out, move out. Each has the day the plan works out
 * for it and, once it is ticked, the day it was really done. A recorded day is a fact: it is never refused, and it
 * is never assumed. A job whose day has passed with no record stays listed as not recorded.
 *
 * Late work pushes what comes after it. A transplant sown or hardened off N days late goes out N days late, in the
 * same step, because the seedlings need their days. Early work pulls nothing: the bed is free when it is free, and
 * the day it goes out is still the plan's to set. Planting out and sowing in the ground need no push: the harvest is
 * counted from the day recorded.
 *
 *   Week.steps(engine, p)                        -> the jobs of one planting, in order
 *   Week.lines(engine, plan, year)               -> pot up, harden off, plant out and move out, as lines of a list
 *   Week.record(engine, inventory, p, kind, input, ctx)   -> the planting with that job dated (and pushed, when late)
 *   Week.takeBack(engine, inventory, p, kind, ctx)        -> the planting with that job cleared (and put back)
 *   Week.delay(engine, p, kind, date)            -> the planting with that job put off to a day, on purpose
 *   Week.pastPotUp(engine, items, date)          -> the job a potting up moved to that day would come after, or null
 *   Week.skip(p, kind, day | null)               -> the planting with that job skipped, or no longer skipped
 *   Week.fail(p, day | null, at)                 -> the planting marked failed on a day, or no longer marked
 *
 * A job put off on purpose is a change to the plan, not a record. Sowing, hardening off and planting are tied to the
 * day the planting goes out, so putting one off moves the planting, and every job after it, by as many days. Potting
 * up and moving out push nothing, so only the day they are listed on changes. A skipped job is left out of the list
 * and nothing else changes, unless it is the sowing itself (or the planting of what is sown in place): then nothing was
 * started, and its seed, trays, bench room and later jobs go with it until it is put back (#1361). What was put off, skipped or noted is kept on the planting, under `tasks`.
 *
 * Potting up comes before hardening off (before planting out, where there is no hardening or it is skipped): it is not
 * put off past that day, and hardening and planting are not brought forward to before a potting up put off (#782).
 * Recording what was done is never held to this.
 *
 * A planting marked failed has no work left to list: only what was recorded is kept (js/engine.js failedOn).
 *
 * Sowing itself is recorded by the seed library (LRFSeedLib.recordSowing), which takes the seed off stock; this
 * file calls it and adds the push. The records are the planting's done and workflow.history.
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = factory(node ? require('./engine.js') : root.LRFEngine, node ? require('./seedlib.js') : root.LRFSeedLib);
  if (node) module.exports = api; else root.LRFWeek = api;
})(typeof self !== 'undefined' ? self : this, function (E, SL) {
  'use strict';
  const { s2d, d2s, addDays, dayDiff, validDate } = E;
  // In the order the jobs are done. `field` is the day a planting goes into its bed, tower or container.
  const ORDER = ['sow', 'potup', 'harden', 'field', 'move', 'out'];
  // What ends the wait for a job with no day of its own: work that can only have come after it.
  const AFTER = { sow: ['potup', 'harden', 'field', 'move', 'harvest', 'flip'], potup: ['harden', 'field', 'move', 'harvest', 'flip'], harden: ['field', 'move', 'harvest', 'flip'], field: ['move', 'harvest', 'flip'], move: ['flip'], out: [] };
  const NAME = { sow: 'Sow', potup: 'Pot up', harden: 'Harden off', field: 'Plant out', move: 'Move out', out: 'Pull out' };
  const DID = { sow: 'sown', potup: 'potted up', harden: 'hardened off', field: 'planted', move: 'moved out', out: 'pulled out' };
  // The jobs that push the day a transplant goes out when they are done late.
  const PUSHES = ['sow', 'harden'];
  // The jobs that move their planting when they are put off on purpose: the rest of its jobs are counted from the day it goes out.
  const MOVES = ['sow', 'harden', 'field'];
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monday = iso => { const d = s2d(iso); return d2s(addDays(d, -((d.getDay() + 6) % 7))); };
  const doneKind = kind => (kind === 'out' ? 'flip' : kind);
  const done = (p, kind) => SL.doneDate(p, doneKind(kind));
  const objectOr = (x, fallback) => (x && typeof x === 'object' && !Array.isArray(x) ? x : fallback);
  const shortDay = d => (validDate(d) ? `${MONTHS[d.getMonth()]} ${d.getDate()}` : '');

  /** Plain crop name without a Micro prefix or a trailing parenthetical note. */
  function cropName(name) {
    const bare = String(name || '').replace(/^micro\s*[·-]?\s*/i, '').trim();
    const clean = bare.replace(/\s*\([^)]*\)\s*$/, '').trim();
    return clean || bare;
  }

  /** Row title for a Pull out task; drops "plants" when the crop name already says it or reads badly with it. */
  function pullOutTitle(name) {
    const crop = cropName(name);
    if (!crop) return 'Pull out plants';
    if (/(?:\bplants?\b|plant\s*$)/i.test(crop) || /^cover\b/i.test(crop)) return `Pull out ${crop}`;
    return `Pull out ${crop} plants`;
  }

  /** Garden and bed list in grower words: "House A, bed 2", "House A, beds 2 to 4", "House A, beds 1 and 3". */
  function placeText(gardenName, bedLabels) {
    const clean = x => String(x || '').trim().replace(/^beds?\s+/i, '');
    const uniq = [...new Set((bedLabels || []).map(clean).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    const garden = String(gardenName || '').trim();
    if (!uniq.length) return garden;
    if (uniq.length === 1) return garden ? `${garden}, bed ${uniq[0]}` : `Bed ${uniq[0]}`;
    const parts = [];
    let i = 0;
    while (i < uniq.length) {
      if (/^\d+$/.test(uniq[i])) {
        const start = +uniq[i];
        let end = start;
        while (i + 1 < uniq.length && /^\d+$/.test(uniq[i + 1]) && +uniq[i + 1] === end + 1) {
          i++;
          end = +uniq[i];
        }
        if (end - start >= 2) {
          parts.push(`${start} to ${end}`);
        } else if (end === start + 1) {
          parts.push(String(start), String(end));
        } else {
          parts.push(String(start));
        }
      } else {
        parts.push(uniq[i]);
      }
      i++;
    }
    const beds = parts.length === 2 && !parts[0].includes(' to ') && !parts[1].includes(' to ')
      ? `${parts[0]} and ${parts[1]}`
      : parts.join(', ');
    return garden ? `${garden}, beds ${beds}` : `Beds ${beds}`;
  }

  const PROPER_START = /^(Asian|French|Greek|Italian|Japanese|Persian|Roman|Russian|Spanish|Swiss|Hakurei|Salanova|Little Gem)\b/;
  const PLURAL_CROP = /\b(beets|carrots|sprouts|shoots|plants|peas|beans|greens|herbs|tomatoes|peppers|cucumbers|radishes|onions|scallions|leeks|turnips|potatoes|berries|strawberries|raspberries|blackberries)\b$/i;
  const COUNTABLE_TAIL = /^(.*?\b)?(tomato|potato|radish|strawberry|raspberry|blackberry|cucumber|pepper|eggplant|turnip|onion|scallion|leek|bean|pea|zinnia|sunflower|dahlia|snapdragon|tulip)$/i;
  const IRREGULAR_PLURAL = { tomato: 'tomatoes', potato: 'potatoes', radish: 'radishes', strawberry: 'strawberries', raspberry: 'raspberries', blackberry: 'blackberries' };

  /** Loose ends prompt for a crop still in a heated house or tunnel past its pull-out day. */
  function leftInPrompt(name, place, dueDate) {
    const base = cropName(name);
    const worded = PROPER_START.test(base) ? base : base.charAt(0).toLowerCase() + base.slice(1);
    const due = shortDay(dueDate);
    if (PLURAL_CROP.test(worded)) {
      return `Are the ${worded} still in ${place}? They were due out ${due}.`;
    }
    const hit = COUNTABLE_TAIL.exec(worded);
    if (hit) {
      const lead = hit[1] || '';
      const tail = hit[2].toLowerCase();
      const plural = IRREGULAR_PLURAL[tail] || `${tail}s`;
      return `Are the ${lead}${plural} still in ${place}? They were due out ${due}.`;
    }
    return `Is the ${worded} still in ${place}? It was due out ${due}.`;
  }

  /**
   * One sentence saying what is next in a planting's space after it comes out (shared by Tasks #443 and Map/Timeline/crew sheet #444).
   * Returns '' for benches, containers, open-ended stands, or plantings that never reached the ground.
   */
  function nextHere(engine, p, r, options) {
    if (!engine || !p) return '';
    const calc = r || engine.calc(p);
    if (!calc || calc.rack || calc.ct) return '';
    const rem = (options && options.rem) || (engine.removalOf ? engine.removalOf(p, calc) : null);
    if (!rem || rem.kind === 'never-in-ground' || rem.kind === 'bench' || rem.kind === 'containers') return '';
    if (!validDate(rem.out)) return '';
    const space = calc.tw ? 'this tower' : 'this bed';
    if (rem.follows) {
      const fr = engine.calc(rem.follows);
      if (fr) {
        const fFrom = engine.occupancyFrom(rem.follows, fr);
        const fName = cropName(fr.c.name);
        const turn = engine.turnoverFor(p);
        const inBedAlready = !rem.actual && !!(SL.doneDate(rem.follows, 'field') && !SL.doneDate(rem.follows, 'flip'));
        if (validDate(fFrom) && (fFrom <= rem.out || inBedAlready)) {
          return `${fName} is already in ${space}`;
        }
        if (validDate(fFrom) && validDate(rem.cleanUpThrough) && fFrom <= rem.cleanUpThrough && turn > 0) {
          const daysWord = turn === 1 ? '1 turnover day is' : `${turn} turnover days are`;
          return `${fName} goes in ${shortDay(fFrom)}, before the ${daysWord} over`;
        }
        if (validDate(fFrom)) {
          return `Next here: ${fName}, ${shortDay(fFrom)}`;
        }
      }
    }
    if (rem.crowded && validDate(rem.cleanUpThrough)) {
      const clean = addDays(rem.cleanUpThrough, 1);
      const stand = engine.standKey ? engine.standKey(p) : null;
      const mine = engine.footprint ? engine.footprint(p, calc) : null;
      const crosses = (a, b) => !a || !b || (a.a0 < b.a1 - 1e-9 && b.a0 < a.a1 - 1e-9 && a.x0 < b.x1 - 1e-9 && b.x0 < a.x1 - 1e-9);
      const holders = engine.holders ? engine.holders(calc.b, rem.out, clean, p.id) : [];
      const other = holders.find(o => !o.rest && o.p && (!stand || engine.standKey(o.p) !== stand) && crosses(mine, o.rect) && o.from < clean && o.through >= clean);
      if (other && other.r && other.r.c) {
        return `${cropName(other.r.c.name)} is already in ${space}`;
      }
      return `Another crop is already in ${space}`;
    }
    return 'Nothing planned here after this';
  }

  /** Planned pull-out day for a planting in a heated house or tunnel bed; null for field, towers, benches, crates or open stands. */
  function pullOutPlanned(engine, p, r) {
    if (!r || !engine.isSoilBed(r.b)) return null;
    const env = engine.envOf(r.b);
    if (env !== 'heated' && env !== 'tunnel') return null;
    const rem = engine.removalOf ? engine.removalOf(p, r) : null;
    if (!rem || rem.kind === 'never-in-ground' || !validDate(rem.planned)) return null;
    return rem.planned;
  }

  // ── what the Tasks page keeps on a planting: tasks: { skip: { kind: day }, delay: { kind: { from, to, own? } }, note: { kind: text } } ──
  const part = (p, name) => objectOr(objectOr(p && p.tasks, {})[name], {});
  const isDay = x => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) && validDate(s2d(x));
  /** The day a job was skipped on, or null. */
  const skipOf = (p, kind) => { const x = part(p, 'skip')[kind]; return isDay(x) ? x : null; };
  /** Where a job was put off from and to: { from, to, own? }, or null. */
  const delayOf = (p, kind) => { const x = objectOr(part(p, 'delay')[kind], null); return x && isDay(x.from) && isDay(x.to) ? x : null; };
  const noteOf = (p, kind) => { const x = part(p, 'note')[kind]; return typeof x === 'string' ? x : ''; };
  /** The planting with one thing kept for one of its jobs, or with it cleared when the value is empty. */
  function withTask(p, name, kind, value) {
    const tasks = { ...objectOr(p.tasks, {}) }, group = { ...objectOr(tasks[name], {}) };
    if (value == null || value === '') delete group[kind]; else group[kind] = value;
    if (Object.keys(group).length) tasks[name] = group; else delete tasks[name];
    const out = { ...p };
    if (Object.keys(tasks).length) out.tasks = tasks; else delete out.tasks;
    return out;
  }

  /** Earliest recorded pull-out date (done.flip) on another planting sharing p's stand in the same bed, or null. */
  function mateClearDate(engine, p) {
    const key = engine && engine.standKey ? engine.standKey(p) : null;
    if (!key || !engine.plantingsIn) return null;
    let best = null;
    for (const q of engine.plantingsIn(p.bedId)) {
      if (!q || q.id === p.id || engine.standKey(q) !== key) continue;
      const d = done(q, 'out');
      if (d && (!best || d < best)) best = d;
    }
    return best;
  }

  /**
   * The jobs of one planting, in order: [{ kind, planned: Date, done: 'YYYY-MM-DD' | null, passed, late }].
   * `planned` is the day the plan works out now; `passed` says later work is recorded though this job has no day;
   * `late` is days after the plan's day (negative when early), once done: counted from the day first planned when the
   * job pushed its planting, whose plan then moved to meet it (`pushed`: { days, from, to }).
   * `seed` marks the job that uses the seed or the bulbs, which is recorded with what was used.
   * `skipped` is the day an open job was skipped on. `delayedFrom` is the day a job was first planned for, while it
   * stands where it was put off to; `own` is the day the plan itself works out, whatever was put off. `after` marks a
   * potting up put off past the job it has to come before ('harden' or 'field'): it stays listed until it is recorded,
   * moved or skipped.
   */
  function steps(engine, p) {
    const r = engine.calc(p);
    if (!r) return [];
    const s = SL.sowing(engine, p), out = [], use = s ? s.kind : null;
    const push = (kind, planned) => { if (validDate(planned)) out.push({ kind, planned, seed: kind === use }); };
    if (p.established === true) {
      push('out', pullOutPlanned(engine, p, r));
      if (!out.length) return [];
    } else if (r.rack) push('sow', r.planned);
    else {
      if (r.plannedSow) {
        push('sow', r.plannedSow);
        push('potup', engine.potUpPlanned(r));
        // A completed job stays on the record even if future seedlings now skip it.
        push('harden', engine.hardenPlanned(r) || engine.hardenStart(r));
      }
      push('field', r.planned);
      push('move', engine.outPlanned(p, r));
      push('out', pullOutPlanned(engine, p, r));
    }
    const stack = pushStack(p);
    const sowOrigin = stack.filter(x => !x.cleared).map(x => x.follow).find(f => isDay(f.sowOn) && f.sowOn < f.from);
    const standCleared = mateClearDate(engine, p);
    for (const st of out) {
      st.done = done(p, st.kind);
      st.passed = !st.done && AFTER[st.kind].some(k => done(p, k));
      if (!st.done && st.kind === 'out' && standCleared) {
        st.passed = true;
      }
      st.own = st.planned;
      const put = st.done ? null : delayOf(p, st.kind), own = d2s(st.planned);
      // a job that moved its planting stands on the new day already; one that moves nothing is listed on the day chosen, for as long as the plan's own day is where it was
      if (put && own === put.to) st.delayedFrom = put.from;
      // a late hardening moves potting up's own day too where the sowing was never recorded: what was put off stays put off (#782)
      else if (put && !MOVES.includes(st.kind) && (put.own === own || (st.kind === 'potup' && !done(p, 'sow') && put.own === d2s(addDays(st.planned, -pushShift(stack, 'harden')))))) { st.planned = s2d(put.to); st.delayedFrom = put.from; }
      st.skipped = !st.done && !st.passed ? skipOf(p, st.kind) : null;
      if (st.kind === 'out') st.skipped = null;
      st.pushed = st.done ? pushed(p, st.kind) : null;
      if (!st.done) {
        st.late = null;
      } else if (st.kind === 'sow' && r.sowBaseline === 'unknown') {
        st.late = null;
        st.lateUncertain = true;
      } else if (st.kind === 'sow' && !r.sowSet && sowOrigin) {
        st.late = dayDiff(s2d(st.done), s2d(sowOrigin.sowOn));
      } else {
        // a sowing's day holds only its own push: a late hardening leaves it where it is (#1065)
        const shift = pushShift(st.kind === 'sow' ? stack.filter(x => x.kind === 'sow' || x.cleared) : stack, st.kind);
        st.late = dayDiff(s2d(st.done), st.planned) + shift;
      }
    }
    // a potting up put off to the day of the next job or later does not leave the list when that job is recorded first
    const pot = out.find(st => st.kind === 'potup');
    if (pot && !pot.done && pot.delayedFrom) {
      const next = out.find(st => (st.kind === 'harden' || st.kind === 'field') && (st.done || !skipOf(p, st.kind)));
      // the day it was due, before any push of its own late record
      const due = next && (next.done ? addDays(next.planned, -pushShift(stack, next.kind)) : next.planned);
      if (due && pot.planned >= due) {
        pot.passed = false;
        pot.skipped = skipOf(p, 'potup');
        if (pot.planned > due) pot.after = next.kind;
      }
    }
    // a planting marked failed has no work left: what was recorded stays, and nothing else is listed
    return engine.failedOn && engine.failedOn(p) ? out.filter(st => st.done) : out;
  }
  const step = (engine, p, kind) => steps(engine, p).find(st => st.kind === kind) || null;
  /** The job a potting up has to come before: the next one still to do, { kind, date }, or null. */
  function potUpLimit(list) {
    const st = list.find(x => (x.kind === 'harden' || x.kind === 'field') && !x.done && !x.passed && !x.skipped);
    return st ? { kind: st.kind, date: d2s(st.planned) } : null;
  }
  /** The job a potting up moved to that day would come after, or null. The next job's own day fits; so does the plan's own day. */
  function tooLate(engine, p, date) {
    const list = steps(engine, p), pot = list.find(x => x.kind === 'potup'), limit = potUpLimit(list);
    return pot && !pot.done && limit && date > limit.date && date !== d2s(pot.own) ? { id: p.id, ...limit } : null;
  }
  /** For a row of jobs (items [{ id, kind }]): the earliest job a potting up among them would come after on that day, or null. */
  function pastPotUp(engine, items, date) {
    let first = null;
    for (const item of items || []) {
      const p = item.kind === 'potup' ? engine.planting(item.id) : null, limit = p && tooLate(engine, p, date);
      if (limit && (!first || limit.date < first.date)) first = limit;
    }
    return first;
  }
  const pastText = limit => `${limit.kind === 'harden' ? 'Hardening starts' : 'Planting out is'} ${shortDay(s2d(limit.date))}. Choose that day or earlier, or review ${limit.kind === 'harden' ? 'hardening' : 'planting out'}.`;
  /** A move refused because of the order of potting up and what follows it: a row of plantings then moves all or none. */
  const orderRefusal = text => Object.assign(new Error(text), { order: true });
  /** The last record of a job in a planting's history that has not been taken back since. */
  function lastRecord(p, kind) {
    const dk = doneKind(kind);
    const history = Array.isArray(objectOr(p.workflow, {}).history) ? p.workflow.history : [];
    for (let i = history.length - 1; i >= 0; i--) {
      const x = history[i];
      if (!x || x.kind !== dk) continue;
      return x.action === 'complete' ? x : null;
    }
    return null;
  }
  function validFollow(f) {
    return !!(f && typeof f === 'object' && isDay(f.from) && isDay(f.to) && Number.isInteger(f.days) && f.days > 0 && d2s(addDays(s2d(f.from), f.days)) === f.to);
  }
  /** Active push stack that carried `p.date` to where it stands now, keeping earlier pushes cleared while a later push held `p.date`. */
  function pushStack(p) {
    const history = Array.isArray(objectOr(p && p.workflow, {}).history) ? p.workflow.history : [];
    const stack = [];
    for (const x of history) {
      if (!x || typeof x !== 'object' || !PUSHES.includes(x.kind)) continue;
      if (x.action === 'complete') {
        const f = x.follow;
        if (validFollow(f)) {
          if (stack.length && stack[stack.length - 1].follow.to !== f.from) stack.length = 0;
          stack.push({ kind: x.kind, follow: f, cleared: false });
        }
      } else if (x.action === 'clear-work') {
        for (let i = stack.length - 1; i >= 0; i--) {
          if (stack[i].kind === x.kind) stack[i].cleared = true;
        }
        while (stack.length && stack[stack.length - 1].cleared) stack.pop();
      }
    }
    for (const entry of stack) {
      if (!entry.cleared && !done(p, entry.kind)) entry.cleared = true;
    }
    while (stack.length && stack[stack.length - 1].cleared) stack.pop();
    return stack.length && stack[stack.length - 1].follow.to === (p && p.date) ? stack : [];
  }
  /** Collapse an active stack entry at `idx` with any earlier cleared pushes directly beneath it. */
  function combinedFollow(stack, idx) {
    let i = idx;
    while (i > 0 && stack[i - 1].cleared) i--;
    if (i === idx) return stack[idx].follow;
    let days = 0;
    let sowOn = null;
    for (let j = i; j <= idx; j++) {
      days += stack[j].follow.days;
      if (!sowOn && isDay(stack[j].follow.sowOn)) sowOn = stack[j].follow.sowOn;
    }
    const out = { days, from: stack[i].follow.from, to: stack[idx].follow.to };
    if (sowOn) out.sowOn = sowOn;
    return out;
  }
  /** Where a late job pushed its planting to, while the planting is still there (including any earlier push cleared beneath it). */
  function pushed(p, kind) {
    if (!PUSHES.includes(kind)) return null;
    const stack = pushStack(p);
    if (!stack.length || stack[stack.length - 1].kind !== kind) return null;
    return combinedFollow(stack, stack.length - 1);
  }
  /** Active push days affecting a recorded job's lateness, including any earlier cleared push carried directly by that job. */
  function pushShift(stack, kind) {
    const at = PUSHES.indexOf(kind);
    if (at < 0) return 0;
    let shift = 0;
    for (let i = 0; i < stack.length; i++) {
      const x = stack[i];
      if (x.cleared || PUSHES.indexOf(x.kind) < at) continue;
      shift += x.kind === kind ? combinedFollow(stack, i).days : x.follow.days;
    }
    return shift;
  }

  /**
   * How far recording a job on a day would push the day the planting goes out: { days, from, to } or null.
   * Only a transplant's sowing and hardening off push, only when late, never past work already recorded, and
   * never out of the plan's year.
   */
  function pushFor(engine, p, kind, date) {
    if (!PUSHES.includes(kind) || AFTER[kind].some(k => done(p, k))) return null;
    const r = engine.calc(p), st = r && !r.rack && r.plannedSow ? step(engine, p, kind) : null;
    if (!st) return null;
    const days = dayDiff(s2d(date), st.planned);
    if (!(days > 0)) return null;
    const to = d2s(addDays(s2d(p.date), days));
    return to.slice(0, 4) === String(p.date).slice(0, 4) ? { days, from: p.date, to } : { days, from: p.date, to: null };
  }

  /**
   * Record a job. input: { date, quantity?, note?, follow? }; ctx: { now, uid, today }.
   * follow (on unless false): a transplant sown or hardened off late goes out as many days later.
   * Returns what LRFSeedLib.recordSowing returns, with `moved` ({ days, from, to }) when the planting was pushed and
   * `held` when it would have left the plan's year and was left where it was.
   */
  function record(engine, inventory, p, kind, input, ctx) {
    const date = String((input && input.date) || ''), st = step(engine, p, kind);
    if (!st) throw new Error(`This planting has no ${kind === 'out' ? 'pull out' : SL.DONE_WORD[kind] || 'such work'} to record.`);
    const push = input && input.follow === false ? null : SL.realDay(date) ? pushFor(engine, p, kind, date) : null;
    let result;
    if (st.seed) result = SL.recordSowing(engine, inventory, p, input, ctx);
    else {
      if (kind === 'out' && st.done) {
        throw new Error(`This pull out is already recorded, on ${st.done}.`);
      }
      const mateOut = kind === 'out' ? mateClearDate(engine, p) : null;
      if (mateOut) {
        throw new Error(`This pull out is already recorded, on ${mateOut}.`);
      }
      if (st.done) throw new Error(`This ${SL.DONE_WORD[kind]} is already recorded, on ${st.done}.`);
      if (!SL.realDay(date)) throw new Error('Choose a real calendar date.');
      if (date > ctx.today) throw new Error('Work that has not happened yet cannot be recorded. Choose today or an earlier day.');
      const far = SL.yearAway(date, st.planned);
      if (far) throw new Error(far);
      if (kind === 'out') {
        const r = engine.calc(p);
        const start = r && engine.occupancyFrom ? engine.occupancyFrom(p, r) : r && r.field;
        if (validDate(start) && date < d2s(start)) {
          throw new Error(`That is before it goes into the bed (${d2s(start)}).`);
        }
      }
      if (p.done != null && !objectOr(p.done, null)) throw new Error('The recorded work of this planting cannot be read. It is kept as it is; nothing was changed.');
      const dk = doneKind(kind);
      const dates = { ...(p.done || {}), [dk]: date };
      for (const [a, b] of SL.DONE_ORDER) {
        const first = done({ done: dates }, a), second = done({ done: dates }, b);
        // only the pairs this record is one of: what two devices' records left out of order does not stop a later one (#782)
        if ((a !== dk && b !== dk) || SL.unheld(a, b, p)) continue;
        if (first && second && first > second) throw new Error(a === dk ? `That is after the ${SL.DONE_WORD[b]} already recorded for this planting (${second}).` : `That is before the ${SL.DONE_WORD[a]} already recorded for this planting (${first}).`);
      }
      const flow = objectOr(p.workflow, {}), history = flow.history;
      if (history != null && !Array.isArray(history)) throw new Error('The saved work history of this planting cannot be read. It is kept as it is; nothing was changed.');
      const entry = { action: 'complete', date, note: String((input && input.note) || '').trim(), at: ctx.now, kind: dk, previousActual: null };
      if (kind === 'sow' && validDate(st.planned)) entry.planned = d2s(st.planned);
      const planting = { ...p, done: dates, workflow: { ...flow, history: [...(history || []), entry] } };
      if (kind === 'sow' && typeof engine.traySlotFor === 'function') {
        const traySlot = engine.traySlotFor(planting, date);
        if (traySlot) entry.traySlot = traySlot;
      }
      result = { planting,
        inventory: null, used: [], untracked: 0, quantity: 0, kind: dk, unit: null, stockUnit: null };
    }
    result.moved = null; result.held = false;
    if (push && push.to) {
      const planting = { ...result.planting, date: push.to }, history = planting.workflow.history.slice(), last = history.length - 1;
      const follow = { days: push.days, from: push.from, to: push.to };
      if (planting.sowOn) { follow.sowOn = planting.sowOn; delete planting.sowOn; }   // a sowing day set by hand belonged to the day it went out
      history[last] = { ...history[last], follow };
      planting.workflow = { ...planting.workflow, history };
      if (result.kind === 'sow' && typeof engine.traySlotFor === 'function') {
        const traySlot = engine.traySlotFor(planting, date);
        if (traySlot) {
          history[last] = { ...history[last], traySlot };
        } else if ('traySlot' in history[last]) {
          const nextEntry = { ...history[last] };
          delete nextEntry.traySlot;
          history[last] = nextEntry;
        }
      }
      result.planting = planting; result.moved = follow;
    } else if (push) result.held = true;
    return result;
  }
  /**
   * Take a recorded job back: its day is cleared, the seed it used goes back onto its lots, and a planting it
   * pushed returns to where it was, unless it has been moved since.
   */
  function takeBack(engine, inventory, p, kind, ctx) {
    const dk = doneKind(kind);
    const st = step(engine, p, kind), was = done(p, kind);
    if (!was) throw new Error(`No ${kind === 'out' ? 'pull out' : SL.DONE_WORD[kind] || 'work'} is recorded for this planting.`);
    const back = pushed(p, kind);
    let result;
    if (st && st.seed) result = SL.takeBackSowing(engine, inventory, p, ctx);
    else {
      const flow = objectOr(p.workflow, {}), history = flow.history;
      if (history != null && !Array.isArray(history)) throw new Error('The saved work history of this planting cannot be read. It is kept as it is; nothing was changed.');
      const dates = { ...p.done };
      delete dates[dk];
      const planting = { ...p, workflow: { ...flow, history: [...(history || []), { action: 'clear-work', kind: dk, previousActual: was, date: ctx.today, note: '', at: ctx.now }] } };
      if (Object.keys(dates).length) planting.done = dates; else delete planting.done;
      result = { planting, inventory: null, returned: 0, lost: 0, kind: dk, unit: null, stockUnit: null };
    }
    result.restored = null;
    if (back) {
      const planting = { ...result.planting, date: back.from };
      if (back.sowOn) planting.sowOn = back.sowOn;
      result.planting = planting; result.restored = back;
    }
    return result;
  }

  /**
   * Put a job off to a day (or bring it forward), on purpose: { planting, days, from, to, moves } or null when it is
   * on that day already. `moves` says the planting itself moved, and its later jobs with it. It throws where potting up
   * would come after hardening or planting out, unless `anyDay` (a put-off being taken back).
   */
  function delay(engine, p, kind, date, anyDay) {
    const st = step(engine, p, kind);
    if (!st) throw new Error('This planting has no such work to put off.');
    if (st.done) throw new Error(`This ${SL.DONE_WORD[kind] || 'work'} is already recorded, on ${st.done}.`);
    if (!isDay(date)) throw new Error('Choose a real calendar date.');
    const was = d2s(st.planned), days = dayDiff(s2d(date), st.planned), first = st.delayedFrom || was;
    if (!days) return null;
    if (kind === 'out') {
      const r = engine.calc(p);
      if (!r) throw new Error('This planting has no such work to put off.');
      if (validDate(r.field) && date < d2s(r.field)) {
        throw new Error('Choose a day on or after the day it goes into the bed.');
      }
      const planYear = +(engine.plan && engine.plan.settings && engine.plan.settings.year);
      const maxYear = Math.max(Number.isInteger(planYear) ? planYear : 0, st.planned.getFullYear());
      if (maxYear && +date.slice(0, 4) > maxYear) {
        throw new Error(`That would take it out of ${maxYear}, the plan’s year.`);
      }
      if (engine.isStandingCrop && engine.isStandingCrop(p, r)) {
        throw new Error('A perennial stand’s end day is not moved from Tasks.');
      }
      let nextP = { ...p, harvestEnd: date };
      if (date === first) {
        const bare = { ...p };
        delete bare.harvestEnd;
        const backDay = pullOutPlanned(engine, bare, engine.evaluate ? engine.evaluate(bare) : null);
        if (backDay && d2s(backDay) === date) nextP = bare;
      }
      const planting = withTask(nextP, 'delay', kind, date === first ? null : { from: first, to: date });
      return { planting, days, from: was, to: date, moves: false };
    }
    if (!MOVES.includes(kind)) {
      const own = d2s(st.own);
      const past = !anyDay && kind === 'potup' ? tooLate(engine, p, date) : null;
      if (past) throw orderRefusal(pastText(past));
      return { planting: withTask(p, 'delay', kind, date === own ? null : { from: own, to: date, own }), days, from: was, to: date, moves: false };
    }
    const to = d2s(addDays(s2d(p.date), days));
    // within its own year, or into the season it is for (a December tray sowing for January put off into January)
    if (!SL.staysIn(engine, p, to)) {
      const from = String(p.date).slice(0, 4), year = +(engine.plan.settings && engine.plan.settings.year), season = SL.seasonOf(engine, p);
      throw new Error(+to.slice(0, 4) === year && season === year ? `That would take it out of ${from} and make it ready after the ${season} season it is for.` : `That would take it out of ${from}${+from === year ? ', the plan’s year' : ''}.`);
    }
    const planting = withTask({ ...p, date: to }, 'delay', kind, date === first ? null : { from: first, to: date });
    // a sowing day set by hand is the day being put off: it goes to the day chosen, and the planting goes out as many days later
    if (kind === 'sow' && p.sowOn) planting.sowOn = date;
    // hardening or planting is not brought forward to before a potting up that was put off
    if (!anyDay && days < 0) {
      const after = steps(engine, planting), pot = after.find(x => x.kind === 'potup'), limit = potUpLimit(after);
      if (pot && !pot.done && !pot.skipped && pot.delayedFrom && limit && d2s(pot.planned) > limit.date) throw orderRefusal(`Potting up is set for ${shortDay(pot.planned)}. Move it first.`);
    }
    return { planting, days, from: was, to: date, moves: true };
  }
  /** Skip a job on a day, or with no day put it back on the list. Nothing else about the planting changes. */
  function skip(p, kind, day) {
    if (kind === 'out' && day != null) throw new Error('Pull out cannot be skipped.');
    if (day != null && !isDay(day)) throw new Error('Choose a real calendar date.');
    return withTask(p, 'skip', kind, day);
  }

  /**
   * A planting marked failed on a day (`at`: when it was marked), or with no day the mark taken off. The day and the moment are one
   * record, written in one act (tests/plan_shape.cjs: plantings[].failed, taken whole). What the mark does is the engine's (failedOn).
   */
  function fail(p, day, at) {
    if (day == null) { const out = { ...p }; delete out.failed; return out; }
    if (!isDay(day)) throw new Error('Choose a real calendar date.');
    return { ...p, failed: { on: day, at: String(at || '') } };
  }

  // ── the days a crop can have been picked (#742, #768) ──
  /** The day a planting was started: sown or planted as the engine reckons it, or a sowing or planting recorded before that. */
  function startedOn(engine, p) {
    const r = engine.calc(p);
    return r ? [d2s(r.start), SL.doneDate(p, 'sow'), SL.doneDate(p, 'field')].filter(Boolean).sort()[0] : null;
  }
  /**
   * The one rule a pick's day and a failure's day are held to, both days included. `from`: the day its crop was started (the
   * forecast's first pick bounds nothing). A stand starts with the earliest of its records, and an established one has no first day
   * (null). `to`: the day this planting failed, its own record only (the forecast's last pick bounds nothing).
   */
  function pickDays(engine, p) {
    const key = engine.standKey(p), mates = key ? engine.plan.plantings.filter(q => q.bedId === p.bedId && engine.standKey(q) === key) : [p];
    const marked = engine.failedOn(p), to = marked ? d2s(marked) : (p.workflow && p.workflow.outcome === 'failed' && p.workflow.failureDate) || null;
    if (mates.some(q => q.established === true)) return { from: null, to };
    return { from: mates.map(q => startedOn(engine, q)).filter(Boolean).sort()[0] || null, to };
  }
  /** The latest pick recorded for a planting, culls only included: it cannot have failed before that day. */
  function lastPick(plan, id) {
    return (plan.lrfNext?.harvestEntries || []).filter(x => x.plantingId === id).sort((a, b) => String(a.date).localeCompare(String(b.date))).pop() || null;
  }

  // ── the lines of the list ──
  const SECTIONS = [['potup', 'Pot up'], ['harden', 'Harden off'], ['plant', 'Plant out'], ['move', 'Move out'], ['out', 'Pull out']];
  const KIND_OF = { potup: 'potup', harden: 'harden', plant: 'field', move: 'move', out: 'out' };
  /**
   * Everything but sowing seed, as the acts a grower performs: one line is one variety potted up, hardened off,
   * planted into one garden, or moved out to one garden, on one day (and for Pull out, one crop in one house or
   * tunnel on one day with the same what-is-next). A line carries its plantings, and stands on the day the work
   * was done once it is recorded.
   *
   * "Plant out" holds transplants going into their beds, towers and containers, and whatever is planted and not sown:
   * bulbs, canes and bought-in plants. Seed sown straight into the ground is a sowing, and is not listed here.
   */
  function lines(engine, plan, year) {
    const map = new Map();
    for (const p of plan.plantings || []) {
      const r = engine.calc(p);
      if (!r || r.rack || r.b.active === false || r.g.active === false || !SL.onTasks(engine, p, year, r)) continue;   // the year's own, and its season's (js/seedlib.js)
      const s = SL.sowing(engine, p), vkey = s ? s.key : 'c:' + p.cropId, notStarted = !!engine.skippedStart && engine.skippedStart(p, r);
      for (const st of steps(engine, p)) {
        if (st.kind === 'sow') continue;
        if (notStarted && !st.skipped) continue;   // nothing was sown to do it with; its own panel can still record that it was (#1361)
        const seedInGround = st.kind === 'field' && st.seed && (s.unit === 'seeds' || s.unit === 'g');
        if (seedInGround) continue;
        const section = st.kind === 'field' ? 'plant' : st.kind;
        let iso = st.done || d2s(st.planned), there = section === 'plant' || section === 'move' || section === 'out';
        if (section === 'out' && !st.done && st.passed) {
          const mateOut = mateClearDate(engine, p);
          if (mateOut) {
            iso = mateOut;
          }
        }
        const key = [section, vkey, iso, there ? r.g.id : ''].join('|');
        const nextText = section === 'out' ? nextHere(engine, p, r) : '';
        const lineKey = section === 'out' ? [section, 'c:' + p.cropId, iso, r.g.id, nextText].join('|') : key;
        let line = map.get(lineKey);
        if (!line) map.set(lineKey, line = { key: lineKey, section, kind: st.kind, date: iso, week: monday(iso), crop: r.c, variety: s ? s.variety : null, garden: there ? r.g : null, members: [], stock: null, ...(section === 'out' ? { next: nextText } : {}) });
        line.members.push({ p, r, s, st });
        if (st.seed && s) line.stock = line.stock || { unit: s.unit, stockUnit: s.stockUnit, key: s.key };
      }
    }
    const list = [...map.values()];
    for (const line of list) {
      const open = line.members.filter(m => !m.st.done && !m.st.passed && !m.st.skipped), dated = line.members.filter(m => m.st.done), left = line.members.filter(m => m.st.skipped);
      line.open = open;
      line.skipped = !open.length && !dated.length && left.length ? left.map(m => m.st.skipped).sort().pop() : null;   // the day it was skipped on, when nothing of it was done
      line.delayedFrom = open.map(m => m.st.delayedFrom).filter(Boolean).sort()[0] || null;
      line.state = !open.length ? 'done' : open.length === line.members.length ? 'open' : 'part';
      const shown = line.state === 'part' ? open : left.length && dated.length ? line.members.filter(m => !m.st.skipped) : line.members;
      line.passed = !open.length && !dated.length;                       // later work is recorded; this job never got a day
      line.doneOn = dated.length ? dated.map(m => m.st.done).sort().pop() : null;
      line.late = dated.length ? Math.max(...dated.map(m => m.st.late)) : null;
      if (line.section === 'out') {
        const varIds = [...new Set(line.members.map(m => (m.s && m.s.variety ? m.s.variety.id : '')))];
        line.variety = varIds.length === 1 && varIds[0] ? line.members[0].s.variety : null;
        line.name = String(line.crop.name);
        line.sub = '';
        line.place = placeText(line.garden ? line.garden.name : '', shown.map(m => m.r.b.bed));
        line.title = pullOutTitle(line.crop.name);
      } else {
        line.name = line.variety ? line.variety.name : String(line.crop.name);
        line.sub = line.variety ? String(line.crop.name) : 'no variety chosen';
      }
      line.plants = shown.reduce((n, m) => n + (m.r.plants || 0), 0);
      const inPots = m => {
        if (!m.r.plannedSow || !m.r.sowing || m.r.sowing.error) return false;
        if (m.r.sowing.medium === 'pots') return true;
        if (line.section === 'potup' || m.r.tw || m.r.c.prop !== 'potup') return false;
        const pd = engine.potUpDate(m.r);
        const at = m.st.done ? s2d(m.st.done) : m.st.planned;
        return !!(pd && pd <= at);
      };
      for (const m of line.members) m.potted = inPots(m);   // in pots by then, so not among the plug trays (#783)
      line.trays = shown.reduce((n, m) => n + ((m.r.plannedSow && m.r.sowing && !m.r.sowing.error && !inPots(m) && m.r.sowing.trays) || 0), 0);
      line.pots = shown.reduce((n, m) => n + ((m.r.plannedSow && m.r.sowing && !m.r.sowing.error && (line.section === 'potup' || inPots(m)) && m.r.sowing.potUpCells) || 0), 0);
      line.containers = shown.reduce((n, m) => n + (m.r.ct ? m.r.len : 0), 0);
      line.estimate = line.stock ? open.reduce((n, m) => n + (m.s ? m.s.estimate : 0), 0) : 0;
      line.planned = line.members.map(m => d2s(m.st.planned)).sort()[0];
      line.pushed = shown.map(m => pushed(m.p, 'sow') || pushed(m.p, 'harden')).filter(Boolean);
    }
    const at = l => SECTIONS.findIndex(x => x[0] === l.section);
    list.sort((a, b) => a.date.localeCompare(b.date) || at(a) - at(b) || String(a.crop.name).localeCompare(String(b.crop.name)) || a.name.localeCompare(b.name) || a.key.localeCompare(b.key));
    return list;
  }

  /**
   * Heated-house and tunnel crops left in past their pull-out day, grouped once per crop, house/tunnel, and due day.
   * Shown under Loose ends -> "When you have a minute".
   */
  function leftIn(engine, plan, year, today) {
    if (!isDay(today)) return [];
    const groups = new Map();
    for (const line of lines(engine, plan, year)) {
      if (line.section !== 'out' || !line.open.length || !(line.date < today)) continue;
      const gId = line.garden ? line.garden.id : '';
      const key = `pullout:${line.crop.id}|${gId}|${line.date}`;
      let entry = groups.get(key);
      if (!entry) {
        entry = { key, crop: line.crop, garden: line.garden, due: line.date, members: [] };
        groups.set(key, entry);
      }
      entry.members.push(...line.open);
    }
    const out = [];
    for (const entry of groups.values()) {
      const place = placeText(entry.garden ? entry.garden.name : '', entry.members.map(m => m.r.b.bed));
      out.push({
        key: entry.key,
        crop: entry.crop,
        garden: entry.garden,
        due: entry.due,
        place,
        prompt: leftInPrompt(entry.crop.name, place, s2d(entry.due)),
        members: entry.members,
        items: entry.members.map(m => ({ id: m.p.id, kind: 'out' }))
      });
    }
    out.sort((a, b) => a.due.localeCompare(b.due) || String(a.garden ? a.garden.name : '').localeCompare(String(b.garden ? b.garden.name : '')) || String(a.crop.name).localeCompare(String(b.crop.name)));
    return out;
  }

  return { ORDER, NAME, DID, PUSHES, MOVES, SECTIONS, KIND_OF, monday, cropName, pullOutTitle, placeText, leftInPrompt, nextHere, pullOutPlanned, steps, step, lastRecord, pushed, pushFor, record, takeBack, delay, pastPotUp, pastText, skip, fail, skipOf, delayOf, noteOf, withTask, startedOn, pickDays, lastPick, lines, leftIn };
});

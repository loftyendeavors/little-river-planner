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
 *   Week.recount(engine, p, plants, ctx)         -> the planting with the plants that went in put right; { planting, was, now }
 *   Week.presses(engine, items)                  -> recorded jobs by the press that recorded them, for a choice of what to take back
 *   Week.delay(engine, p, kind, date)            -> the planting with that job put off to a day, on purpose
 *   Week.delayAll(engine, p, kinds, date)       -> the planting with several of its jobs put off to one day
 *   Week.makeRoom(engine, edits, build)         -> the crops after those edits that have to move for them, and by how much
 *   Week.canWait(engine, items, build)          -> how many days those jobs can wait with nothing else moving
 *   Week.effects(before, after, ids)            -> what a change does to first pickings, amounts and frost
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

  /** A crop's name as it stands inside a sentence: "summer squash", "pak choi", and "Swiss chard" with its capital. */
  function nameInSentence(name) {
    const base = cropName(name);
    return PROPER_START.test(base) ? base : (base.charAt(0).toLowerCase() + base.slice(1)).replace(/^(pak|bok) cho[iy]\b/i, both => both.toLowerCase());
  }
  /** Loose ends prompt for a crop still in a heated house or tunnel past its pull-out day. */
  function leftInPrompt(name, place, dueDate) {
    const worded = nameInSentence(name);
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
      const other = holders.find(o => !o.rest && o.p && (!stand || engine.standKey(o.p) !== stand) && !(engine.standApart && engine.standApart(calc.b, p, o.p)) && crosses(mine, o.rect) && o.from < clean && o.through >= clean);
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

  // ── what the Tasks page keeps on a planting: tasks: { skip: { kind: day }, delay: { kind: { from, to, own? } }, note: { kind: text }, share: { kind: the note, as it was shared } } ──
  const part = (p, name) => objectOr(objectOr(p && p.tasks, {})[name], {});
  const isDay = x => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) && validDate(s2d(x));
  /** The day a job was skipped on, or null. */
  /** The day a job was skipped. A sowing begun on one device and skipped on another is begun. */
  const skipOf = (p, kind) => { const x = part(p, 'skip')[kind]; return isDay(x) && !(kind === 'sow' && E.partsSown(p).length) ? x : null; };
  /** Where a job was put off from and to: { from, to, own? }, or null. */
  const delayOf = (p, kind) => { const x = objectOr(part(p, 'delay')[kind], null); return x && isDay(x.from) && isDay(x.to) ? x : null; };
  const noteOf = (p, kind) => { const x = part(p, 'note')[kind]; return typeof x === 'string' ? x : ''; };
  /**
   * The note the crew may read, or ''. What was shared is kept word for word beside the note, and counts only while the two are the same: a note
   * written over it here, on another device or by an older planner stays private until it is shared itself.
   */
  const toldOf = (p, kind) => { const x = part(p, 'share')[kind]; return typeof x === 'string' ? x : ''; };
  const sharedOf = (p, kind) => { const x = noteOf(p, kind); return x === toldOf(p, kind) ? x : ''; };
  /** The planting with one thing kept for one of its jobs, or with it cleared when the value is empty. */
  function withTask(p, name, kind, value) {
    const tasks = { ...objectOr(p.tasks, {}) }, group = { ...objectOr(tasks[name], {}) };
    if (value == null || value === '') delete group[kind]; else group[kind] = value;
    if (Object.keys(group).length) tasks[name] = group; else delete tasks[name];
    const out = { ...p };
    if (Object.keys(tasks).length) out.tasks = tasks; else delete out.tasks;
    return out;
  }
  /** The planting with a note on one of its jobs, or none; other words than the ones there are nobody's to read yet. */
  const withNote = (p, kind, text) => (noteOf(p, kind) === text ? p : withTask(withTask(p, 'note', kind, text), 'share', kind, null));
  /** The planting with that job's note shared with the crew, or kept from them. */
  const share = (p, kind, on) => withTask(p, 'share', kind, on ? noteOf(p, kind) : null);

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
   * `planned` is the day the plan works out now; `passed` says later work or a harvest is recorded though this job has no day;
   * `late` is days after the plan's day (negative when early), once done: counted from the day the job was planned for when
   * it was recorded, which its line of history holds. A transplant's sowing has the engine's own reckoning of that day, and a
   * record without the day is counted from the plan as it stands, less what the job itself pushed (`pushed`: { days, from, to }).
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
    const standCleared = mateClearDate(engine, p), picked = !!engine.harvestedOn(p);
    for (const st of out) {
      st.done = done(p, st.kind);
      st.passed = !st.done && (AFTER[st.kind].some(k => done(p, k)) || (picked && AFTER[st.kind].includes('harvest')));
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
      const kept = st.done && (st.kind !== 'sow' || r.rack) ? plannedWhenDone(engine, p, st.kind) : null;
      if (!st.done) {
        st.late = null;
      } else if (kept) {
        st.late = dayDiff(s2d(st.done), kept);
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
    // a potting up put off to the day of the next job or later does not leave the list when that job is recorded first; a harvest closes it all the same
    const pot = out.find(st => st.kind === 'potup');
    if (pot && !pot.done && pot.delayedFrom && !picked) {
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
    const along = new Set((items || []).filter(i => MOVES.includes(i.kind)).map(i => i.id));   // its next job goes to that day with it, so the order is judged as they are put off (delayAll)
    for (const item of items || []) {
      const p = item.kind === 'potup' && !along.has(item.id) ? engine.planting(item.id) : null, limit = p && tooLate(engine, p, date);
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
  /** The work whose record can move a job's own day: a late sowing or hardening pushes it, the day in the bed is counted from, and a crop's days go by the age it went out at. */
  const HELD_BY = { potup: ['sow', 'harden', 'field'], harden: ['sow', 'field'], field: ['sow', 'harden'], move: ['sow', 'harden', 'field'], out: ['sow', 'harden', 'field'] };
  /** How a recorded job stands: its day, and the days it pushed its planting where it did; null where it is not recorded. */
  function standing(p, kind) {
    const f = objectOr(lastRecord(p, kind), {}).follow, date = done(p, kind);
    return date ? { date, ...(validFollow(f) ? { push: f.days } : {}) } : null;
  }
  /**
   * What a recording keeps of the plan it was made in: the plan's own day for the job, and `before`: the day its planting was to go out
   * (`date`) and its seed sown, where that was set by hand (`sowOn`), both without what late work had pushed them, and how the work that
   * can move this job was recorded then (`jobs`). There, `late` is the days a push held by then, where they are not the days it was
   * recorded with: it holds a sowing's too once that is taken back. `held` marks a push that a move since has made part of the plan: it is
   * in `date`, and stays there. A potting up is counted from the day its seed is sown, so it keeps that too (`sow`): other nursery days
   * given to the crop since would change it.
   */
  function planKept(engine, p, kind, own) {
    if (!HELD_BY[kind]) return { planned: d2s(own) };
    const stack = pushStack(p), date = stack.length ? stack[0].follow.from : p.date, sowOn = stack.length ? stack.map(x => x.follow.sowOn).find(isDay) : p.sowOn, jobs = {};
    for (const k of HELD_BY[kind]) {
      const x = standing(p, k), at = stack.findIndex(y => y.kind === k && !y.cleared);
      if (!x) continue;
      const late = at < 0 ? null : combinedFollow(stack, at).days;
      jobs[k] = !x.push ? x : at < 0 ? { ...x, held: true } : late !== x.push ? { ...x, late } : x;
    }
    const sow = kind === 'potup' && !isDay(sowOn) ? planWith(engine, p, { date }, {}).own('sow') : null;
    return { planned: d2s(own), before: { date, ...(isDay(sowOn) ? { sowOn } : {}), ...(sow ? { sow: d2s(sow) } : {}), ...(Object.keys(jobs).length ? { jobs } : {}) } };
  }
  /**
   * The plan a job was recorded in, with the work before it as `jobs` has it. What pushed the planting then pushes it here too, by the days
   * `lateBy(job, the planting's day before that push)` gives. Returns that day for each push (`at`), the day the planting goes in
   * after them all (`field`), and the plan's own day for a job there (`own`).
   */
  function planWith(engine, p, before, jobs, lateBy) {
    let q = { ...p, date: before.date, sowOn: before.sowOn || before.sow, done: {}, failed: null, workflow: { history: [] } };
    const at = {};
    for (const k of ['sow', 'harden', 'field']) {
      const x = jobs[k];
      if (!x || !isDay(x.date)) continue;
      let late = 0;
      if (x.push > 0 && !x.held) {
        at[k] = q.date;
        late = Math.max(0, lateBy(k, q.date));
      }
      q = { ...q, done: { ...q.done, [doneKind(k)]: x.date } };
      // a push takes off a sowing day set by hand, as recording it did
      if (late) q = { ...q, date: d2s(addDays(s2d(q.date), late)), sowOn: before.sow ? d2s(addDays(s2d(q.sowOn), late)) : undefined };
    }
    return { at, field: () => engine.calc(q).field, own: k => { const st = step(engine, q, k); return st ? st.own : null; } };
  }
  /**
   * The day a recorded job was planned for when it was recorded (a Date), or null for a record that does not hold it. How late it
   * was is counted from this day, so nothing moved afterwards changes it. Only the work before it does, where that was recorded, put
   * right or taken back since (#776): the day then moves by what that changes in the plan as it was. Both days of that difference are
   * worked out with the crop's days of now, and a push counts by the days recorded, so a crop given other nursery days since changes
   * nothing. It is told by how the work stands now, not by the order of the history, which two devices' records joined do not keep.
   * `asked`: the jobs this is already being worked out for.
   */
  function plannedWhenDone(engine, p, kind, asked = []) {
    const line = lastRecord(p, kind);
    if (!line || !isDay(line.planned)) return null;
    const planned = s2d(line.planned), before = objectOr(line.before, {}), was = objectOr(before.jobs, {}), now = {}, kept = new Set();
    let same = true;
    for (const k of HELD_BY[kind] || []) {
      const then = objectOr(was[k], null), x = standing(p, k);
      if (x && !then && AFTER[kind].includes(k)) continue;   // later work, recorded since, has no say in it
      if (then && x && then.date === x.date && then.push === x.push) { now[k] = then; kept.add(k); continue; }
      if (then || x) same = false;
      now[k] = x && then && then.held ? { ...x, held: true } : x;   // put right since on another device: the plan it was made in had taken its days in
    }
    if (same || !isDay(before.date)) return planned;
    const lateThen = k => (Number.isInteger(was[k].late) ? was[k].late : was[k].push);
    const a = planWith(engine, p, before, was, lateThen);
    const b = planWith(engine, p, before, now, (k, date) => {
      if (kept.has(k)) return lateThen(k) + dayDiff(s2d(a.at[k]), s2d(date));   // it stood the same days after a planting that is now pushed less, or more
      const day = asked.includes(k) ? null : plannedWhenDone(engine, p, k, [...asked, kind]);
      return day ? dayDiff(s2d(now[k].date), day) : now[k].push;
    });
    const from = a.own(kind), to = b.own(kind);
    // a hardening the crop no longer has goes with its planting's day
    return addDays(planned, from && to ? dayDiff(to, from) : dayDiff(b.field(), a.field()));
  }
  function validFollow(f) {
    return !!(f && typeof f === 'object' && isDay(f.from) && isDay(f.to) && Number.isInteger(f.days) && f.days > 0 && d2s(addDays(s2d(f.from), f.days)) === f.to);
  }
  /** Active push stack that carried `p.date` to where it stands now, keeping earlier pushes cleared while a later push held `p.date`. */
  function pushStack(p) {
    const history = Array.isArray(objectOr(p && p.workflow, {}).history) ? p.workflow.history : [];
    const stack = [];
    for (const x of history) {
      // the two lines of a sowing whose seed was put right stand for the one before them, whose push still holds (js/seedlib.js, correctSowing)
      if (!x || typeof x !== 'object' || x.corrected || !PUSHES.includes(x.kind)) continue;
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

  /** Can the plants that went in be counted: a planting set out as plants, not one sown where it stands. */
  function canCount(engine, p) {
    const st = step(engine, p, 'field'), s = st && st.seed ? SL.sowing(engine, p) : null, r = st && engine.calc(p);
    return !!r && r.plants > 0 && !r.rack && !(s && (s.unit === 'seeds' || s.unit === 'g'));
  }
  /** The planting as it would be with that many plants set out, for its forecast: on the plan's own day, so that two counts differ by their plants alone. */
  const withCount = (engine, p, plants) => ({ ...p, done: { ...(p.done || {}), field: d2s(engine.calc(p).planned) }, workflow: { history: [{ action: 'complete', kind: 'field', plants }] } });
  /** A count as it is kept with the planting out: null where it is what the spacing plans, since a full stand says nothing more. */
  function counted(engine, p, kind, plants) {
    if (kind !== 'field' || !canCount(engine, p)) throw new Error('Plants are counted when they are set out in their bed.');
    if (!Number.isInteger(plants) || plants < 0) throw new Error('Enter the plants that went in as a whole number.');
    return plants === Math.round(engine.calc(p).plants) ? null : plants;
  }
  /**
   * Put right how many plants went in: a miscount, or plugs set in the gaps later. The planting out is written once more with its own day
   * and moment, so nothing moves; the pair stands for the line before it (`corrected`, as in js/seedlib.js).
   */
  function recount(engine, p, plants, ctx) {
    const was = done(p, 'field');
    if (!was) throw new Error('No planting out is recorded for this planting.');
    const flow = objectOr(p.workflow, {}), history = flow.history;
    if (history != null && !Array.isArray(history)) throw new Error('The saved work history of this planting cannot be read. It is kept as it is; nothing was changed.');
    const n = counted(engine, p, 'field', plants), { plants: before, ...line } = lastRecord(p, 'field') || { action: 'complete', date: was, note: '', at: ctx.now, kind: 'field', previousActual: null };
    const cleared = { action: 'clear-work', kind: 'field', previousActual: was, date: ctx.today, note: '', at: ctx.now, corrected: true };
    return { planting: { ...p, workflow: { ...flow, history: [...(history || []), cleared, { ...line, ...(n == null ? {} : { plants: n }), corrected: true }] } }, was: before == null ? null : before, now: n };
  }
  /**
   * Recorded jobs by the press that recorded them, the first one first: [{ at, items }]. One press writes one moment on all it records;
   * records with no moment are not known to be one press, so each stands by itself. items: [{ id, kind }].
   */
  function presses(engine, items) {
    const out = [];
    for (const item of items) {
      const p = engine.planting(item.id);
      if (!p || !done(p, item.kind)) continue;
      const at = String((lastRecord(p, item.kind) || {}).at || ''), press = at && out.find(x => x.at === at);
      if (press) press.items.push(item); else out.push({ at, items: [item] });
    }
    return out.sort((a, b) => a.at.localeCompare(b.at));
  }
  /**
   * Record a job. input: { date, quantity?, note?, follow?, part? }; ctx: { now, uid, today }.
   * part: a sowing stopped part-way, `quantity` seeds of it in (js/seedlib.js, sowPart).
   * follow (on unless false): a transplant sown or hardened off late goes out as many days later.
   * Returns what LRFSeedLib.recordSowing returns, with `moved` ({ days, from, to }) when the planting was pushed and
   * `held` when it would have left the plan's year and was left where it was.
   */
  function record(engine, inventory, p, kind, input, ctx) {
    const date = String((input && input.date) || ''), st = step(engine, p, kind);
    if (!st) throw new Error(`This planting has no ${kind === 'out' ? 'pull out' : SL.DONE_WORD[kind] || 'such work'} to record.`);
    const plants = input && input.plants != null ? counted(engine, p, kind, input.plants) : null;
    const push = input && input.follow === false ? null : SL.realDay(date) ? pushFor(engine, p, kind, date) : null;
    let result;
    if (input && input.part && kind === 'sow') return { ...SL.sowPart(engine, inventory, p, input, ctx), moved: null, held: false };   // stopped part-way: the rest is still to do
    if (st.seed) {
      result = SL.recordSowing(engine, inventory, p, input, ctx);
      const history = result.planting.workflow.history;
      if (kind !== 'sow') history.push({ ...history.pop(), ...planKept(engine, p, kind, st.own) });   // a sowing's line has it from the seed library
    } else {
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
      Object.assign(entry, planKept(engine, p, kind, st.own));   // the plan's own day, not the one a potting up was put off to: putting it off does not make it on time
      const planting = { ...p, done: dates, workflow: { ...flow, history: [...(history || []), entry] } };
      if (kind === 'sow' && typeof engine.traySlotFor === 'function') {
        const traySlot = engine.traySlotFor(planting, date);
        if (traySlot) entry.traySlot = traySlot;
      }
      result = { planting,
        inventory: null, used: [], untracked: 0, quantity: 0, kind: dk, unit: null, stockUnit: null };
    }
    if (plants != null) {
      const history = result.planting.workflow.history.slice();
      history.push({ ...history.pop(), plants });
      result.planting = { ...result.planting, workflow: { ...result.planting.workflow, history } };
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
    if (!was && kind === 'sow' && E.partsSown(p).length) return { ...SL.takeBackPart(engine, inventory, p, ctx), restored: null };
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
  /** Jobs of one planting in the order they are put off together: those that move it first, from its sowing on, because the others go along. */
  const leading = kinds => [...new Set(kinds)].sort((a, b) => MOVES.includes(b) - MOVES.includes(a) || ORDER.indexOf(a) - ORDER.indexOf(b));
  /**
   * Several jobs of one planting put off to one day: { planting, done: [{ kind, days, from, to, moves }] }. The first job that moves the planting goes
   * first and takes the later ones along, so a job that then stands on that day or after it stays there and is not brought forward. One that is no
   * longer there needs nothing: crates planted after their shelter ends are not moved out.
   */
  function delayAll(engine, p, kinds, date) {
    const done = [];
    let planting = p;
    for (const [i, kind] of leading(kinds).entries()) {
      const was = step(engine, p, kind), now = planting === p ? was : step(engine, planting, kind);
      if (i && (!now || d2s(now.planned) >= date)) {
        if (now && +now.planned !== +was.planned) done.push({ kind, days: dayDiff(now.planned, was.planned), from: d2s(was.planned), to: d2s(now.planned), moves: true });
        continue;
      }
      const r = delay(engine, planting, kind, date);
      if (!r) continue;
      planting = r.planting;
      done.push({ kind, days: r.days, from: d2s(was.planned), to: r.to, moves: r.moves });
    }
    return { planting, done };
  }
  // ── what a job put off does to the ground after it (#1304) ──
  /** How many days a planting shares its ground with each other one: Map(id | 'rest' -> days). */
  function sharing(engine, p) {
    const r = p && engine.calc(p), out = new Map();
    if (!r) return out;
    const from = +engine.occupancyFrom(p, r), through = +engine.occupancyThrough(p, r);
    for (const o of engine.conflicts(p, r)) out.set(nameOf(o), daysTo(Math.min(through, +o.through), Math.max(from, +o.from)));
    return out;
  }
  /** The days from one day to another, both counted. A stand that is left for years has no last day. */
  const daysTo = (last, first) => (last === Infinity ? Infinity : dayDiff(new Date(last), new Date(first)) + 1);
  const nameOf = o => (o.rest ? 'rest' : o.p.id);
  /** What stands in a space on a day, and whether `len` more of it fits. */
  function roomOn(engine, b, day, id, len) {
    const p = engine.planting(id), here = engine.holders(b, day, day, id).filter(o => o.rest || !engine.standApart(b, p, o.p));
    return { here, fits: !here.length || engine.lengthTogether(b, here) + len <= engine.capOf(b) + 0.01 };
  }
  /**
   * What stands in the way of planting `id` in the plan `after` that did not in `before`, or for fewer days: null, or { crops, need(o) }, the crop to
   * move first at the head and the days it has to go in later. A double booking already in the plan is let stand for as many days as it lasts now,
   * as the guard rails do (js/rails.js refusal). In a bed or a tower the crops come in the order they go in. Crates and benches are shared by count:
   * there the last to come on the first day short of room gives way, because what came before it had fitted.
   */
  function inWay(before, after, id) {
    const p = after.planting(id), r = after.calc(p), had = sharing(before, before.planting(id)), has = sharing(after, p), was = o => had.get(nameOf(o)) || 0;
    const more = r ? after.conflicts(p, r).filter(o => has.get(nameOf(o)) > was(o)) : [];
    if (!more.length) return null;
    const from = after.occupancyFrom(p, r), through = after.occupancyThrough(p, r), past = o => daysTo(+through, +o.from) - was(o);
    const on = day => more.filter(o => o.from <= day && o.through >= day), days = [from, ...after.holders(r.b, from, through, id).map(o => o.from).filter(day => day > from)].sort((a, b) => a - b);
    const short = r.tw || after.footprint(p, r) ? null : days.find(day => on(day).length && !roomOn(after, r.b, day, id, r.len).fits);
    if (!short) return { crops: more.sort((a, b) => a.from - b.from), need: past };
    // in shared ground a crop need not wait for this one to leave: any crop that does makes room, from the day after
    const need = o => {
      const free = after.holders(r.b, short, Infinity, o.p.id).filter(x => x.through !== Infinity).map(x => addDays(x.through, 1)).sort((a, b) => a - b);
      const day = free.find(x => roomOn(after, r.b, x, o.p.id, o.len).fits);
      return Math.min(past(o), day ? dayDiff(day, o.from) : Infinity);
    };
    return { crops: on(short).sort((a, b) => b.from - a.from), need };
  }
  /** The next job of a planting that takes its day in the ground along with it; null where it stands in its bed already. */
  function nextMove(engine, p) {
    if (p.established === true || engine.isStandingCrop(p, engine.calc(p))) return null;
    return steps(engine, p).find(st => MOVES.includes(st.kind) && !st.done && !st.passed && !st.skipped) || null;
  }
  const STEPS_MOST = 200;   // enough for a year of towers, each round pushed by the one before it
  /**
   * The crops that have to go in later for `edits` ([{ before, after }], one planting each) to have their ground, each moved by the days it
   * lacks and no more, and so on down the bed. build(plan): an engine for a plan. A double booking that is already in the plan grows no longer.
   * Returns { edits, moves: [{ id, days, from, to }] } with the days each goes into its ground, or { no: { kind, id?, why? } }:
   *   'rest'     the bed rests then            'planted'  the crop in the way is in the ground, or stands for years
   *   'before'   the ground is still held by a crop that was there first      'year'  the crop in the way would leave its season
   */
  function makeRoom(engine, edits, build) {
    const now = new Map(edits.map(e => [e.before.id, e.after])), queue = [...now.keys()], pushed = new Set();
    const worked = () => build({ ...engine.plan, plantings: engine.plan.plantings.map(p => now.get(p.id) || p) });
    const inGround = (eng, id) => { const p = eng.planting(id); return eng.occupancyFrom(p, eng.calc(p)); };
    let eng = worked(), left = STEPS_MOST;
    while (queue.length) {
      const id = queue[0], way = inWay(engine, eng, id);
      if (!way) { queue.shift(); continue; }
      if (way.crops.some(o => o.rest)) return { no: { kind: 'rest' } };
      const later = way.crops.filter(x => inGround(engine, x.p.id) > inGround(engine, id) && (!now.has(x.p.id) || pushed.has(x.p.id)));
      if (!later.length) return { no: { kind: 'before', id: way.crops[0].p.id } };
      const o = later.find(x => nextMove(eng, x.p) && Number.isFinite(way.need(x)));
      if (!o) return { no: { kind: 'planted', id: later[0].p.id } };
      const job = nextMove(eng, o.p);
      try {
        if (!left--) throw new Error('Too many crops would move.');
        now.set(o.p.id, delay(eng, o.p, job.kind, d2s(addDays(job.planned, way.need(o)))).planting);
      } catch (error) { return { no: { kind: 'year', id: o.p.id, why: error.message } }; }
      pushed.add(o.p.id);
      if (!queue.includes(o.p.id)) queue.push(o.p.id);
      eng = worked();
    }
    const moves = [...pushed].map(id => { const from = inGround(engine, id), to = inGround(eng, id); return { id, days: dayDiff(to, from), from: d2s(from), to: d2s(to) }; });
    return { edits: [...edits, ...[...pushed].map(id => ({ before: engine.planting(id), after: now.get(id) }))], moves: moves.sort((a, b) => a.from.localeCompare(b.from)) };
  }
  /** The last day a job that moves nothing can be put off to: the day its planting leaves the ground, or the end of the plan's year where it stands on. */
  function lastDay(engine, p, r) {
    const through = engine.occupancyThrough(p, r), end = new Date(+(engine.plan.settings && engine.plan.settings.year) || r.planned.getFullYear(), 11, 31);
    return validDate(through) && through < end ? through : end;
  }
  /**
   * How long jobs (items [{ id, kind }]) can wait with nothing else moving, all put off together: { days, stop }. build(plan): an engine for a plan.
   * `stop` is what ends it: { kind: 'crop', id, from } the next crop in that ground and the day it goes in, 'rest', 'harvest' (nothing would be left to
   * pick), or 'order' (the job after it, the end of the crop, or the year).
   */
  function canWait(engine, items, build) {
    // of several jobs of one planting the first that moves it decides, and the others go along (delayAll)
    const own = items.filter(i => i.kind === leading(items.filter(x => x.id === i.id).map(x => x.kind))[0]).map(i => { const p = engine.planting(i.id); return { ...i, p, st: step(engine, p, i.kind), r: engine.calc(p) }; });
    if (!own.length || own.some(o => !o.st || o.st.done)) return null;
    // only what stands in the same ground can stop them, so a plan of that alone is worked out, and only for a day on which something else stands there
    const grounds = new Set(own.map(o => o.p.bedId)), near = engine.plan.plantings.filter(p => grounds.has(p.bedId));
    for (let n = 1; ; n++) {
      const now = new Map();
      for (const o of own) {
        const day = addDays(o.st.planned, n);
        let put;
        try { put = delay(engine, o.p, o.kind, d2s(day)); } catch (error) { return { days: n - 1, stop: { kind: 'order', why: error.message } }; }
        if (!put.moves && o.kind !== 'out' && day > lastDay(engine, o.p, o.r)) return { days: n - 1, stop: { kind: 'order', why: '' } };
        if (put.moves || o.kind === 'out') now.set(o.id, put.planting);
      }
      if (!now.size) continue;
      const alone = grounds.size === own.length && [...now.values()].every(p => { const r = engine.evaluate(p); return r && !engine.holders(r.b, engine.occupancyFrom(p, r), engine.occupancyThrough(p, r), p.id).length; });
      const eng = alone ? null : build({ ...engine.plan, plantings: near.map(p => now.get(p.id) || p) });
      for (const o of own) {
        if (!now.has(o.id)) continue;
        const way = eng && inWay(engine, eng, o.id), first = way && (way.crops.find(x => x.rest) || way.crops.find(x => !now.has(x.p.id)) || way.crops[0]);
        if (first) return { days: n - 1, stop: first.rest ? { kind: 'rest', from: d2s(first.from) } : { kind: 'crop', id: first.p.id, from: d2s(first.from) } };
        if (o.kind !== 'out' && o.r.harvestDays > 0 && !((eng ? eng.calc(eng.planting(o.id)) : engine.evaluate(now.get(o.id))).harvestDays > 0)) return { days: n - 1, stop: { kind: 'harvest' } };
      }
    }
  }
  /** The first fall frost of the year a planting goes into its ground, or null under cover. What is picked in the winter after it is late too. */
  function fallFrost(engine, p, r) {
    const g = r.b && engine.gardenOf(r.b);
    return g && !r.rack && engine.openGround(g) ? addDays(engine.frostDates(engine.occupancyFrom(p, r).getFullYear()).first, Number(g.frostOffset) || 0) : null;
  }
  /**
   * What a change does to plantings, from two engines: for each id { id, into, first, units, unit, none, frost }. into and first are { was, now }: the
   * day in the ground and the first picking (null where nothing is picked). none: 'frost' or 'season', where the change leaves nothing to pick.
   * frost: the first fall frost, where picking would now start after it and did not before.
   */
  function effects(before, after, ids) {
    return ids.map(id => {
      const p = before.planting(id), q = after.planting(id), a = p && before.calc(p), b = q && after.calc(q);
      if (!a || !b) return null;
      const pick = r => (r.harvestDays > 0 && validDate(r.first) ? d2s(r.first) : null), late = (eng, x, r) => { const f = fallFrost(eng, x, r); return f && r.first > f ? d2s(f) : null; };
      const ya = before.yieldOf(p, a), yb = after.yieldOf(q, b), first = { was: pick(a), now: pick(b) };
      return { id, into: { was: d2s(before.occupancyFrom(p, a)), now: d2s(after.occupancyFrom(q, b)) }, first,
        units: { was: ya && ya.set ? ya.units : 0, now: yb && yb.set ? yb.units : 0 }, unit: (ya && ya.unit) || (yb && yb.unit) || null,
        none: first.was && !first.now ? (b.frostCut ? 'frost' : 'season') : null, frost: first.now && !late(before, p, a) ? late(after, q, b) : null };
    }).filter(Boolean);
  }
  /** Skip a job on a day, or with no day put it back on the list. Nothing else about the planting changes. */
  function skip(p, kind, day) {
    if (kind === 'out' && day != null) throw new Error('Pull out cannot be skipped.');
    if (day != null && !isDay(day)) throw new Error('Choose a real calendar date.');
    if (day != null && kind === 'sow' && E.partsSown(p).length) throw new Error('Part of it is sown. Take that back first, or record the rest.');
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
      const crates = shown.filter(m => m.r.ct);
      // several plantings of one job can stand in the same crates, and those are moved or planted once
      line.containers = [...new Set(crates.map(m => m.r.b.id))].reduce((n, id) => n + engine.lengthTogether(engine.bedOf(id), crates.filter(m => m.r.b.id === id).map(m => ({ p: m.p, len: m.r.len }))), 0);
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

  return { ORDER, NAME, DID, PUSHES, MOVES, SECTIONS, KIND_OF, monday, cropName, pullOutTitle, placeText, nameInSentence, leftInPrompt, nextHere, pullOutPlanned, steps, step, lastRecord, pushed, pushFor, record, canCount, withCount, recount, presses, takeBack, delay, delayAll, makeRoom, canWait, effects, pastPotUp, pastText, skip, fail, skipOf, delayOf, noteOf, toldOf, sharedOf, withTask, withNote, share, startedOn, pickDays, lastPick, lines, leftIn };
});

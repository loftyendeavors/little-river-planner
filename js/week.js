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
 *   Week.skip(p, kind, day | null)               -> the planting with that job skipped, or no longer skipped
 *   Week.fail(p, day | null, at)                 -> the planting marked failed on a day, or no longer marked
 *
 * A job put off on purpose is a change to the plan, not a record. Sowing, hardening off and planting are tied to the
 * day the planting goes out, so putting one off moves the planting, and every job after it, by as many days. Potting
 * up and moving out push nothing, so only the day they are listed on changes. A skipped job is left out of the list
 * and nothing else changes. What was put off, skipped or noted is kept on the planting, under `tasks`.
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
  const ORDER = ['sow', 'potup', 'harden', 'field', 'move'];
  // What ends the wait for a job with no day of its own: work that can only have come after it.
  const AFTER = { sow: ['potup', 'harden', 'field', 'move', 'harvest', 'flip'], potup: ['harden', 'field', 'move', 'harvest', 'flip'], harden: ['field', 'move', 'harvest', 'flip'], field: ['move', 'harvest', 'flip'], move: ['flip'] };
  const NAME = { sow: 'Sow', potup: 'Pot up', harden: 'Harden off', field: 'Plant out', move: 'Move out' };
  const DID = { sow: 'sown', potup: 'potted up', harden: 'hardened off', field: 'planted', move: 'moved out' };
  // The jobs that push the day a transplant goes out when they are done late.
  const PUSHES = ['sow', 'harden'];
  // The jobs that move their planting when they are put off on purpose: the rest of its jobs are counted from the day it goes out.
  const MOVES = ['sow', 'harden', 'field'];
  const monday = iso => { const d = s2d(iso); return d2s(addDays(d, -((d.getDay() + 6) % 7))); };
  const done = (p, kind) => SL.doneDate(p, kind);
  const objectOr = (x, fallback) => (x && typeof x === 'object' && !Array.isArray(x) ? x : fallback);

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

  /**
   * The jobs of one planting, in order: [{ kind, planned: Date, done: 'YYYY-MM-DD' | null, passed, late }].
   * `planned` is the day the plan works out now; `passed` says later work is recorded though this job has no day;
   * `late` is days after the plan's day (negative when early), once done: counted from the day first planned when the
   * job pushed its planting, whose plan then moved to meet it (`pushed`: { days, from, to }).
   * `seed` marks the job that uses the seed or the bulbs, which is recorded with what was used.
   * `skipped` is the day an open job was skipped on. `delayedFrom` is the day a job was first planned for, while it
   * stands where it was put off to; `own` is the day the plan itself works out, whatever was put off.
   */
  function steps(engine, p) {
    const r = engine.calc(p);
    if (!r || p.established === true) return [];
    const s = SL.sowing(engine, p), out = [], use = s ? s.kind : null;
    const push = (kind, planned) => { if (validDate(planned)) out.push({ kind, planned, seed: kind === use }); };
    if (r.rack) push('sow', r.planned);
    else {
      if (r.plannedSow) { push('sow', r.plannedSow); push('potup', engine.potUpPlanned(r)); push('harden', engine.hardenPlanned(r)); }
      push('field', r.planned);
      push('move', engine.outPlanned(p, r));
    }
    const chain = pushChain(p);
    const sowOrigin = chain.map(x => x.follow).find(f => isDay(f.sowOn) && f.sowOn < f.from);
    for (const st of out) {
      st.done = done(p, st.kind);
      st.passed = !st.done && AFTER[st.kind].some(k => done(p, k));
      st.own = st.planned;
      const put = st.done ? null : delayOf(p, st.kind), own = d2s(st.planned);
      // a job that moved its planting stands on the new day already; one that moves nothing is listed on the day chosen, for as long as the plan's own day is where it was
      if (put && own === put.to) st.delayedFrom = put.from;
      else if (put && !MOVES.includes(st.kind) && put.own === own) { st.planned = s2d(put.to); st.delayedFrom = put.from; }
      st.skipped = !st.done && !st.passed ? skipOf(p, st.kind) : null;
      st.pushed = st.done ? pushed(p, st.kind) : null;
      if (!st.done) {
        st.late = null;
      } else if (st.kind === 'sow' && !r.sowSet && sowOrigin) {
        st.late = dayDiff(s2d(st.done), s2d(sowOrigin.sowOn));
      } else {
        const at = PUSHES.indexOf(st.kind);
        const shift = at >= 0 ? chain.filter(x => PUSHES.indexOf(x.kind) >= at).reduce((n, x) => n + x.follow.days, 0) : 0;
        st.late = dayDiff(s2d(st.done), st.planned) + shift;
      }
    }
    // a planting marked failed has no work left: what was recorded stays, and nothing else is listed
    return engine.failedOn && engine.failedOn(p) ? out.filter(st => st.done) : out;
  }
  const step = (engine, p, kind) => steps(engine, p).find(st => st.kind === kind) || null;
  /** The last record of a job in a planting's history that has not been taken back since. */
  function lastRecord(p, kind) {
    const history = Array.isArray(objectOr(p.workflow, {}).history) ? p.workflow.history : [];
    for (let i = history.length - 1; i >= 0; i--) {
      const x = history[i];
      if (!x || x.kind !== kind) continue;
      return x.action === 'complete' ? x : null;
    }
    return null;
  }
  /** Where a late job pushed its planting to, while the planting is still there. */
  function pushed(p, kind) {
    const x = lastRecord(p, kind), f = x && x.follow;
    return f && f.to === p.date ? f : null;
  }
  /** Active pushes that carried `p.date` to where it stands now, walking back from hardening off to sowing. */
  function pushChain(p) {
    const out = [];
    let at = p.date;
    for (let i = PUSHES.length - 1; i >= 0; i--) {
      const kind = PUSHES[i];
      const rec = lastRecord(p, kind);
      const f = rec && rec.follow;
      if (f && f.to === at && isDay(f.from) && Number.isFinite(f.days)) {
        out.push({ kind, follow: f });
        at = f.from;
      }
    }
    return out;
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
    if (!st) throw new Error(`This planting has no ${SL.DONE_WORD[kind] || 'such work'} to record.`);
    const push = input && input.follow === false ? null : SL.realDay(date) ? pushFor(engine, p, kind, date) : null;
    let result;
    if (st.seed) result = SL.recordSowing(engine, inventory, p, input, ctx);
    else {
      if (st.done) throw new Error(`This ${SL.DONE_WORD[kind]} is already recorded, on ${st.done}.`);
      if (!SL.realDay(date)) throw new Error('Choose a real calendar date.');
      if (date > ctx.today) throw new Error('Work that has not happened yet cannot be recorded. Choose today or an earlier day.');
      const far = SL.yearAway(date, st.planned);
      if (far) throw new Error(far);
      if (p.done != null && !objectOr(p.done, null)) throw new Error('The recorded work of this planting cannot be read. It is kept as it is; nothing was changed.');
      const dates = { ...(p.done || {}), [kind]: date };
      for (const [a, b] of SL.DONE_ORDER) {
        const first = done({ done: dates }, a), second = done({ done: dates }, b);
        if (first && second && first > second) throw new Error(a === kind ? `That is after the ${SL.DONE_WORD[b]} already recorded for this planting (${second}).` : `That is before the ${SL.DONE_WORD[a]} already recorded for this planting (${first}).`);
      }
      const flow = objectOr(p.workflow, {}), history = flow.history;
      if (history != null && !Array.isArray(history)) throw new Error('The saved work history of this planting cannot be read. It is kept as it is; nothing was changed.');
      result = { planting: { ...p, done: dates, workflow: { ...flow, history: [...(history || []), { action: 'complete', date, note: String((input && input.note) || '').trim(), at: ctx.now, kind, previousActual: null }] } },
        inventory: null, used: [], untracked: 0, quantity: 0, kind, unit: null, stockUnit: null };
    }
    result.moved = null; result.held = false;
    if (push && push.to) {
      const planting = { ...result.planting, date: push.to }, history = planting.workflow.history.slice(), last = history.length - 1;
      const follow = { days: push.days, from: push.from, to: push.to };
      if (planting.sowOn) { follow.sowOn = planting.sowOn; delete planting.sowOn; }   // a sowing day set by hand belonged to the day it went out
      history[last] = { ...history[last], follow };
      planting.workflow = { ...planting.workflow, history };
      result.planting = planting; result.moved = follow;
    } else if (push) result.held = true;
    return result;
  }
  /**
   * Take a recorded job back: its day is cleared, the seed it used goes back onto its lots, and a planting it
   * pushed returns to where it was, unless it has been moved since.
   */
  function takeBack(engine, inventory, p, kind, ctx) {
    const st = step(engine, p, kind), was = done(p, kind);
    if (!was) throw new Error(`No ${SL.DONE_WORD[kind] || 'work'} is recorded for this planting.`);
    const back = pushed(p, kind);
    let result;
    if (st && st.seed) result = SL.takeBackSowing(engine, inventory, p, ctx);
    else {
      const flow = objectOr(p.workflow, {}), history = flow.history;
      if (history != null && !Array.isArray(history)) throw new Error('The saved work history of this planting cannot be read. It is kept as it is; nothing was changed.');
      const dates = { ...p.done };
      delete dates[kind];
      const planting = { ...p, workflow: { ...flow, history: [...(history || []), { action: 'clear-work', kind, previousActual: was, date: ctx.today, note: '', at: ctx.now }] } };
      if (Object.keys(dates).length) planting.done = dates; else delete planting.done;
      result = { planting, inventory: null, returned: 0, lost: 0, kind, unit: null, stockUnit: null };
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
   * on that day already. `moves` says the planting itself moved, and its later jobs with it.
   */
  function delay(engine, p, kind, date) {
    const st = step(engine, p, kind);
    if (!st) throw new Error('This planting has no such work to put off.');
    if (st.done) throw new Error(`This ${SL.DONE_WORD[kind] || 'work'} is already recorded, on ${st.done}.`);
    if (!isDay(date)) throw new Error('Choose a real calendar date.');
    const was = d2s(st.planned), days = dayDiff(s2d(date), st.planned), first = st.delayedFrom || was;
    if (!days) return null;
    if (!MOVES.includes(kind)) {
      const own = d2s(st.own);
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
    return { planting, days, from: was, to: date, moves: true };
  }
  /** Skip a job on a day, or with no day put it back on the list. Nothing else about the planting changes. */
  function skip(p, kind, day) {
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

  // ── the lines of the list ──
  const SECTIONS = [['potup', 'Pot up'], ['harden', 'Harden off'], ['plant', 'Plant out'], ['move', 'Move out']];
  const KIND_OF = { potup: 'potup', harden: 'harden', plant: 'field', move: 'move' };
  /**
   * Everything but sowing seed, as the acts a grower performs: one line is one variety potted up, hardened off,
   * planted into one garden, or moved out to one garden, on one day. A line carries its plantings, and stands on the
   * day the work was done once it is recorded.
   *
   * "Plant out" holds transplants going into their beds, towers and containers, and whatever is planted and not sown:
   * bulbs, canes and bought-in plants. Seed sown straight into the ground is a sowing, and is not listed here.
   */
  function lines(engine, plan, year) {
    const map = new Map();
    for (const p of plan.plantings || []) {
      const r = engine.calc(p);
      if (!r || r.rack || r.b.active === false || r.g.active === false || !SL.onTasks(engine, p, year, r)) continue;   // the year's own, and its season's (js/seedlib.js)
      const s = SL.sowing(engine, p), vkey = s ? s.key : 'c:' + p.cropId;
      for (const st of steps(engine, p)) {
        if (st.kind === 'sow') continue;
        const seedInGround = st.kind === 'field' && st.seed && (s.unit === 'seeds' || s.unit === 'g');
        if (seedInGround) continue;
        const section = st.kind === 'field' ? 'plant' : st.kind, iso = st.done || d2s(st.planned), there = section === 'plant' || section === 'move';
        const key = [section, vkey, iso, there ? r.g.id : ''].join('|');
        let line = map.get(key);
        if (!line) map.set(key, line = { key, section, kind: st.kind, date: iso, week: monday(iso), crop: r.c, variety: s ? s.variety : null, garden: there ? r.g : null, members: [], stock: null });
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
      line.passed = !open.length && !dated.length;                       // later work is recorded; this job never got a day
      line.doneOn = dated.length ? dated.map(m => m.st.done).sort().pop() : null;
      line.late = dated.length ? Math.max(...dated.map(m => m.st.late)) : null;
      line.name = line.variety ? line.variety.name : String(line.crop.name);
      line.sub = line.variety ? String(line.crop.name) : 'no variety chosen';
      line.plants = line.members.reduce((n, m) => n + (m.r.plants || 0), 0);
      const inPots = m => {
        if (!m.r.plannedSow || !m.r.sowing || m.r.sowing.error) return false;
        if (m.r.sowing.medium === 'pots') return true;
        if (line.section !== 'harden' || m.r.tw || m.r.c.prop !== 'potup') return false;
        const pd = engine.potUpDate(m.r);
        const at = m.st.done ? s2d(m.st.done) : m.st.planned;
        return !!(pd && pd <= at);
      };
      line.trays = line.members.reduce((n, m) => n + ((m.r.plannedSow && m.r.sowing && !m.r.sowing.error && !inPots(m) && m.r.sowing.trays) || 0), 0);
      line.pots = line.members.reduce((n, m) => n + ((m.r.plannedSow && m.r.sowing && !m.r.sowing.error && (line.section === 'potup' || inPots(m)) && m.r.sowing.potUpCells) || 0), 0);
      line.containers = line.members.reduce((n, m) => n + (m.r.ct ? m.r.len : 0), 0);
      line.estimate = line.stock ? open.reduce((n, m) => n + (m.s ? m.s.estimate : 0), 0) : 0;
      line.planned = line.members.map(m => d2s(m.st.planned)).sort()[0];
      line.pushed = line.members.map(m => pushed(m.p, 'sow') || pushed(m.p, 'harden')).filter(Boolean);
    }
    const at = l => SECTIONS.findIndex(x => x[0] === l.section);
    list.sort((a, b) => a.date.localeCompare(b.date) || at(a) - at(b) || String(a.crop.name).localeCompare(String(b.crop.name)) || a.name.localeCompare(b.name) || a.key.localeCompare(b.key));
    return list;
  }

  return { ORDER, NAME, DID, PUSHES, MOVES, SECTIONS, KIND_OF, monday, steps, step, lastRecord, pushed, pushFor, record, takeBack, delay, skip, fail, skipOf, delayOf, noteOf, withTask, lines };
});

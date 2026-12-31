/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* What the crew recorded on their own phones, taken into the plan (#482): no screen attached, and nothing fetched or saved.
 *
 *   LRFCrewTake.take(plan, records, o) -> { plan, before, stopped }     plan: the very one given where nothing came of them
 *       records: as the sync service keeps them (worker/lrf-plan-sync.js, "the crew's own phones"), each with its number `seq`
 *       o: { engine, make(plan), today, year, stock, say, seq }    stock: the seed on hand, null while it has not been read; say: as in
 *       js/recording.js; seq: the number the service's own list has come to
 *       before: the plan as it stood before the first job any plan of its year has, where one of these was that; else null
 *       stopped: 'seed' (a sowing waits for the seed on hand to be read) or 'newer' (a kind this planner does not know): that record and
 *       those after it wait for the next look, so none is passed over
 *   LRFCrewTake.upTo(plan)            the number of the last record this plan holds
 *   LRFCrewTake.since(plan)           the number the service's list is asked for from: the same, or a lower one where two devices were joined
 *   LRFCrewTake.open(plan, engine)    what still waits for the owner, oldest first: [{ id, ...as kept }]
 *   LRFCrewTake.answered(plan, id)    the plan's `crew` with that one answered
 *   LRFCrewTake.who(planting, kind)   { who, at } of a job a helper recorded, null for the owner's own
 *   LRFCrewTake.heard(start, side, other)   for js/merge.js: `side` without what the other device had heard was taken back
 *
 * Every record is worked as the owner's own press on that day would be (js/recording.js), one after the other, and says who made it. Two of
 * the owner's devices can take the same records in at the same time: whatever is written here comes from the record alone (its time, its id),
 * never from the device or the clock, so the two write the same and js/merge.js finds nothing to settle.
 *
 * A record is known by its id: one already in the plan is passed over, however often it is sent. So a plan with no number of its own (an
 * older backup, or one an older planner saved) is safely read from the first record the service still has. What a record could not do (the
 * planting is gone, its bed has other work on record) is never dropped: it waits in lrfNext.crew.open with why.
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = factory(node ? require('./engine.js') : root.LRFEngine, node ? require('./seedlib.js') : root.LRFSeedLib, node ? require('./week.js') : root.LRFWeek,
    node ? require('./recording.js') : root.LRFRecording, node ? () => require('./walklog.js') : () => root.LRFWalkLog,
    node ? () => require('./bedlines.js') : () => root.LRFBedLines, node ? require('./crewwalk.js') : root.LRFCrewWalk);
  if (node) module.exports = api;
  else root.LRFCrewTake = api;
})(typeof self !== 'undefined' ? self : this, function (E, SL, Week, Recording, Walk, Lines, CrewWalk) {
  'use strict';
  const MOST = 400;   // plantings one record may name: a row of Today is a day's sowing, not a season
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const words = (v, most) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, most) : '');
  const listOf = v => (Array.isArray(v) ? v.slice(0, MOST) : []);
  const crewOf = plan => (isObj(plan.lrfNext) && isObj(plan.lrfNext.crew) ? plan.lrfNext.crew : {});
  const openOf = plan => (isObj(crewOf(plan).open) ? crewOf(plan).open : {});
  const historyOf = p => (isObj(p.workflow) && Array.isArray(p.workflow.history) ? p.workflow.history : []);
  const upTo = plan => (Number.isInteger(crewOf(plan).upTo) ? crewOf(plan).upTo : 0);
  /** Where the service's list is read from: after two devices are joined (js/merge.js, joinCrew), from where the one behind had come to. */
  const since = plan => (Number.isInteger(crewOf(plan).undoFrom) ? Math.min(crewOf(plan).undoFrom, upTo(plan)) : upTo(plan));
  const own = (plan, key, value) => ({ ...plan, lrfNext: { ...(plan.lrfNext || {}), [key]: value } });
  const recorded = plan => plan.plantings.some(p => (isObj(p.done) && Object.keys(p.done).length) || E.partsSown(p).length);

  const itemsOf = data => listOf(data.items).filter(i => isObj(i) && typeof i.id === 'string' && Week.ORDER.includes(i.kind)).map(i => ({ id: i.id, kind: i.kind }));
  const taskOf = data => (typeof data.task === 'string' ? data.task : null);
  /** The day a record is of: the helper's, and never one still to come here. */
  const dayOf = (r, today) => (r.day > today ? today : r.day);

  function take(plan, records, o) {
    let now = plan;
    let engine = o.engine;
    let before = null;
    let stopped = null;
    const known = knownIn(plan);
    const eng = () => {
      if (!engine) engine = o.make(now);
      return engine;
    };
    // a list that has not come as far as the plan has is a new one (another service, or its record begun again): it is read from its start
    const had = o.seq < upTo(plan) ? 0 : upTo(plan);
    const from = Math.min(since(plan), had);
    const { undoFrom, ...crew } = crewOf(plan);
    let last = had;
    let again = {};   // the numbers still to be read a second time, should this stop among them
    for (const r of records.filter(x => x.seq > from).sort((a, b) => a.seq - b.seq)) {
      // read a second time after a join, for what was taken back alone: what else the plan lacks of these, the grower took out
      const second = r.seq <= had;
      if (second && r.kind !== 'undo') continue;
      if (!Object.hasOwn(KINDS, r.kind)) {
        stopped = 'newer';
        break;
      }
      if (second || !known.has(r.id)) {
        const at = { plan: now, eng, r, o, day: dayOf(r, o.today), data: isObj(r.data) ? r.data : {} };
        const got = worked(at);
        if (got.wait) {
          stopped = got.wait;
          if (second) again = { undoFrom: from };
          break;
        }
        if (!before && !recorded(now) && recorded(got.plan)) before = now;
        if (got.plan !== now) engine = null;   // the next is worked on the farm as this one left it
        now = got.plan;
        if (r.kind !== 'undo') known.add(r.id);
      }
      last = Math.max(last, r.seq);
    }
    if (!stopped && Number.isInteger(o.seq)) last = o.seq;
    if (last === upTo(plan) && now === plan && undoFrom === again.undoFrom) return { plan, before, stopped };
    const waiting = Object.fromEntries(Object.entries(openOf(now)).filter(([, x]) => waits(eng(), now, x)));
    return { plan: own(now, 'crew', { ...crew, upTo: last, open: waiting, ...again }), before, stopped };
  }
  /** The pickings kept beside the list until the grower says whether each is a picking of its own (js/recording.js): [[id, { kept, pick, … }], …]. */
  const besideIn = book => Object.entries(isObj(book) && isObj(book.pickedTwice) ? book.pickedTwice : {});
  /** The ids of the records a plan already holds, wherever each kind leaves its mark. */
  function knownIn(plan) {
    const known = new Set([...Object.keys(openOf(plan)), ...CrewWalk.recs(bookOf(plan))]);
    for (const p of plan.plantings) for (const x of historyOf(p)) if (isObj(x) && x.rec) known.add(x.rec);
    const next = plan.lrfNext || {};
    for (const x of [...(next.harvestEntries || []), ...besideIn(next).map(([, x]) => x.pick)]) if (x.rec) known.add(x.rec);
    for (const t of Object.values((next.waterFeed || {}).tasks || {})) {
      if (!isObj(t)) continue;
      if (t.rec) known.add(t.rec);
      if (isObj(t.tick) && t.tick.rec) known.add(t.tick.rec);
    }
    return known;
  }
  /** One record worked, or kept for the owner with why it can't be: one that can't be read must not hold back the ones after it. */
  function worked(at) {
    try {
      return KINDS[at.r.kind](at);
    } catch (error) {
      return { plan: keep(at, at.plan, { ...what(at), why: (error && error.message) || 'It could not be read.' }) };
    }
  }
  const signed = (r, x) => ({ ...x, who: words(r.name, 40), rec: r.id });
  /** Signed, with the record's number too, by which `heard` tells what a device has not come to from what was taken back there. */
  const numbered = (r, x) => ({ ...signed(r, x), seq: r.seq });
  /** Kept for the owner to answer. */
  function keep({ r, day }, plan, x, id = r.id) {
    const entry = { ...x, who: words(r.name, 40), at: r.at, day, seq: r.seq };
    return own(plan, 'crew', { ...crewOf(plan), open: { ...openOf(plan), [id]: entry } });
  }
  /** What a record was of, in the few words the owner is told it by. */
  function what({ r, data }) {
    const x = { kind: 'stuck', what: r.kind, name: words(data.name, 120) };
    if (r.job) x.job = r.job;
    return x;
  }
  const planned = (eng, i) => {
    const p = eng.planting(i.id);
    const st = p && Week.step(eng, p, i.kind);
    return st ? { ...i, due: E.d2s(st.planned) } : i;
  };

  const put = (plan, ops) => {
    const after = new Map(ops.map(op => [op.before.id, op.after]));
    return { ...plan, plantings: plan.plantings.map(p => after.get(p.id) || p) };
  };
  /** Put a step's changes in the plan, each new line of its history saying who and which record. */
  function withWork(at, plan, { ops, inventory }) {
    let mine = ops.map(op => {
      const had = historyOf(op.before).length;
      const history = historyOf(op.after).map((x, i) => (i < had ? x : signed(at.r, x)));
      return { ...op, after: { ...op.after, workflow: { ...op.after.workflow, history } } };
    });
    // drip lines set by hand are let go where the step changes who shares a bed, as they are at the owner's own press (js/app.js, judge)
    if (mine.length && plan.plantings.some(p => p.tapeAt != null)) mine = Lines().settlePlaces(at.eng(), at.o.make(put(plan, mine)), mine);
    const next = put(plan, mine);
    if (inventory) next.seedInventory = inventory;
    return next;
  }
  function contextOf({ r, day, o }, today) {
    let n = 0;
    return { now: r.at, uid: () => `${r.id}-${++n}`, year: o.year, name: '', today: today || day };
  }
  const stockOf = ({ plan, o }) => plan.seedInventory || o.stock;
  const drawsSeed = (eng, i) => {
    const s = SL.sowing(eng, eng.planting(i.id));
    return !!s && s.kind === i.kind;
  };

  /**
   * Jobs worked as one step (js/recording.js). A planting that has been picked is not moved, as it is not at the grower's own press: it is
   * left as it was and counted among those that failed, and the rest are worked without it, so that no seed is drawn for it.
   */
  function stepOf(at, items, work, today, stays) {
    const { plan, o } = at;
    const eng = at.eng();
    const run = list => Recording.jobs(eng, stockOf(at), list, work, { ctx: contextOf(at, today), label: o.say.crop, stays });
    const step = run(items);
    const fixed = new Set(Recording.movesPicked((plan.lrfNext || {}).harvestEntries, step.ops));
    if (!fixed.size) return step;
    const rest = run(items.filter(i => !fixed.has(i.id)));
    const left = items.filter(i => fixed.has(i.id)).map(i => ({ ...i, label: o.say.crop(eng.planting(i.id)), why: 'It has a recorded harvest, so its planting date can’t move.' }));
    return { ...rest, failed: [...rest.failed, ...left] };
  }
  function done(at) {
    const { data, day, o } = at;
    if (taskOf(data)) return ticked(at, taskOf(data), day);
    const eng = at.eng();
    const named = itemsOf(data);
    if (!named.length) throw new Error('It does not say which plantings.');
    const gone = named.filter(i => !eng.planting(i.id));
    // whoever recorded a job first has it: one recorded since is passed over, and the helper's phone shows whose it is
    const items = named.filter(i => eng.planting(i.id) && !(Week.step(eng, eng.planting(i.id), i.kind) || {}).done);
    if (!stockOf(at) && items.some(i => drawsSeed(eng, i))) return { wait: 'seed' };
    const input = { date: day, follow: true };
    const step = stepOf(at, items, Recording.jobWork(eng, input), o.today, Recording.jobStays(eng, input));
    const left = [...step.failed.map(f => ({ id: f.id, kind: f.kind })), ...gone];
    const plan = withWork(at, at.plan, step);
    if (!left.length) return { plan };
    const why = step.failed.length ? step.failed[0].why : 'It is no longer in the plan.';
    return { plan: keep(at, plan, { ...what(at), items: left, why }) };
  }
  const bookOf = plan => (plan.lrfNext || {}).waterFeed || {};
  const todo = (plan, id) => {
    const tasks = bookOf(plan).tasks;
    return isObj(tasks) && Object.hasOwn(tasks, id) && isObj(tasks[id]) ? tasks[id] : null;
  };
  const withTask = (plan, id, change) => {
    const book = bookOf(plan);
    return own(plan, 'waterFeed', { ...book, tasks: { ...book.tasks, [id]: change(book.tasks[id]) } });
  };
  /** One of the houses' and fields' own To dos, done on a day or, with none, not done. */
  function ticked({ plan, r }, id, day) {
    const task = todo(plan, id);
    if (!task) throw new Error('It is no longer on the list.');
    if (day && isObj(task.tick) && task.tick.on) return { plan };
    const next = own(plan, 'waterFeed', Walk().tick(bookOf(plan), id, day, r.at));
    return { plan: withTask(next, id, t => ({ ...t, tick: numbered(r, t.tick) })) };
  }
  function pick(at) {
    const { r, data, day, o, plan } = at;
    const eng = at.eng();
    const got = [];
    const seen = {};   // what the helper's phone already showed of each when it was recorded
    const left = [];
    let why = '';
    const picks = listOf(data.picks).filter(isObj);
    if (!picks.length) throw new Error('It does not say what was picked.');
    picks.forEach((x, i) => {
      const input = { id: `pick-${r.id}-${i + 1}`, plantingId: x.plantingId, date: day, thing: x.thing || '', unit: x.unit, marketable: x.marketable, culls: x.culls || 0, ...(x.part ? { part: x.part } : {}) };
      const made = Recording.pick(eng, input, { today: o.today, say: o.say });
      if (made.record) {
        got.push({ ...numbered(r, made.record), at: r.at });
        seen[input.id] = listOf(x.seen);
        return;
      }
      const p = eng.planting(x.plantingId);
      why = why || (p ? made.no : 'It is no longer in the plan.');
      left.push({ plantingId: words(x.plantingId, 60), name: p ? o.say.crop(p) : words(data.name, 120), unit: words(x.unit, 20), marketable: +x.marketable || 0, culls: +x.culls || 0 });
    });
    const mine = plan.lrfNext || {};
    // a helper's own phone counts every record: what is asked is the grower's to answer, and the helper must still find their own to take it back
    const next = !got.length ? plan : o.asks ? { ...plan, lrfNext: Recording.takePicks(mine, got, seen) } : own(plan, 'harvestEntries', [...(mine.harvestEntries || []), ...got]);
    return { plan: left.length ? keep(at, next, { ...what(at), picks: left, why }) : next };
  }
  function job({ plan, r, data, day }) {
    const text = words(data.text, 200);
    if (!text) throw new Error('It does not say what needs doing.');
    const bed = plan.beds.find(b => b.id === data.bedId);
    const garden = plan.gardens.find(g => g.id === (bed ? bed.gardenId : data.gardenId));
    const id = `crew-${r.id}`;
    const book = Walk().task(bookOf(plan), { id, text, date: day, at: r.at, ...(garden ? { gardenId: garden.id } : {}), ...(bed ? { bedId: bed.id } : {}) });
    return { plan: withTask(own(plan, 'waterFeed', book), id, t => ({ ...numbered(r, t), at: t.body.at })) };
  }
  /** Readings of the farm walk, or a photo of a find. A house walked to its end waits for the grower, who alone picks the week's move. */
  function walk(at) {
    const { r, data, day, plan } = at;
    if (data.photo) {
      if (!CrewWalk.photo(data)) throw new Error('The photo could not be read.');
      return { plan };   // js/appwork.js keeps it where the grower's own are
    }
    const got = CrewWalk.take(plan, { ...r, day, data }, { sign: x => numbered(r, x) });
    let next = got.plan;
    const x = { kind: 'walk', name: words(data.name, 120), gardenId: data.gardenId };
    if (isObj(data.parts) && isObj(data.parts.pages) && data.parts.pages.finish && CrewWalk.waits(next, { ...x, day })) next = keep(at, next, x, `walk-${data.gardenId}`);
    return { plan: got.failed.length ? keep(at, next, { ...what(at), why: got.failed[0] }) : next };
  }
  /** An added job in the words its helper sent it in (`at`, the moment those were written). */
  const asSent = t => isObj(t.body) && t.body.at === t.at;
  const isDone = t => isObj(t.tick) && !!t.tick.on;
  function cant(at) {
    const { data, plan, r } = at;
    const eng = at.eng();
    const x = { kind: 'cant', job: r.job, name: words(data.name, 120), why: words(data.why, 60) };
    if (words(data.more, 200)) x.more = words(data.more, 200);
    if (taskOf(data)) x.task = taskOf(data);
    // the day each stood on when it was said: the answer is seen in the plan, once the job is done, skipped or on another day
    else x.items = itemsOf(data).map(i => planned(eng, i));
    return { plan: keep(at, plan, x) };
  }
  /** Is this planting's job on record by that record, and not taken back or recorded again since? */
  function stands(p, kind, id) {
    const x = Week.lastRecord(p, kind);
    return !!x && x.rec === id;
  }
  /** A helper takes back what they recorded: only what still stands as they left it. What was changed since is the owner's. */
  function undo(at) {
    const { r, day } = at;
    let plan = at.plan;
    if (openOf(plan)[r.of]) plan = own(plan, 'crew', answered(plan, r.of));
    const next = plan.lrfNext || {};
    const picks = next.harvestEntries || [];
    const sent = x => x.rec === r.of && !x.updatedAt;   // one the grower put right is the grower's
    if (picks.some(sent)) plan = own(plan, 'harvestEntries', picks.filter(x => !sent(x)));
    const beside = besideIn(next);
    const stays = beside.filter(([, x]) => x.answer === 'both' || !sent(x.pick));
    if (stays.length < beside.length) plan = own(plan, 'pickedTwice', Object.fromEntries(stays));
    const settled = Recording.settleTwice(plan.lrfNext);   // where the picking that counted went, the one kept beside it counts
    if (settled !== plan.lrfNext) plan = { ...plan, lrfNext: settled };
    for (const [id, t] of Object.entries(bookOf(plan).tasks || {})) {
      if (!isObj(t)) continue;
      if (t.rec === r.of && asSent(t) && !(isDone(t) && t.tick.who !== t.who)) plan = own(plan, 'waterFeed', Walk().removeTask(bookOf(plan), id));
      else if (isObj(t.tick) && t.tick.rec === r.of && t.tick.on) plan = ticked({ plan, r }, id, null).plan;
    }
    const ORDER = Week.ORDER;
    const mine = plan.plantings.flatMap(p => ORDER.filter(kind => stands(p, kind, r.of) && !Week.lastRecord(p, kind).corrected).map(kind => ({ id: p.id, kind }))).sort((a, b) => ORDER.indexOf(b.kind) - ORDER.indexOf(a.kind));
    if (!mine.length) return { plan };
    const eng = at.eng();
    if (!stockOf(at) && mine.some(i => drawsSeed(eng, i))) return { wait: 'seed' };
    const step = stepOf({ ...at, plan }, mine, (p, item, inventory, ctx) => Week.takeBack(eng, inventory, p, item.kind, ctx), day, null);
    plan = withWork(at, plan, step);
    return { plan: step.failed.length ? keep(at, plan, { ...what(at), items: step.failed.map(f => ({ id: f.id, kind: f.kind })), name: step.failed[0].label, why: step.failed[0].why }) : plan };
  }
  const KINDS = { done, pick, job, cant, walk, undo };

  // ── what waits for the owner ──
  /** Does it still wait? "Can't do it" is answered by the job itself: done, skipped, failed or put to another day. What could not be recorded waits
   *  until its jobs are recorded some other way, or the owner says it is seen to. */
  function waits(eng, plan, x) {
    if (!isObj(x)) return false;
    if (x.kind === 'walk') return CrewWalk.waits(plan, x);
    if (x.task) {
      const t = todo(plan, x.task);
      return !!t && !(isObj(t.tick) && t.tick.on);
    }
    const steps = listOf(x.items).map(i => {
      const p = eng.planting(i.id);
      return { i, p, st: p && !eng.failedOn(p) ? Week.step(eng, p, i.kind) : null };
    });
    if (x.kind === 'cant') return steps.some(({ i, st }) => st && !st.done && !st.skipped && E.d2s(st.planned) === i.due);
    return !steps.length || x.what === 'undo' || steps.some(({ st }) => !st || !st.done);
  }
  const open = (plan, eng) => Object.entries(openOf(plan)).filter(([, x]) => waits(eng, plan, x)).map(([id, x]) => ({ id, ...x })).sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  function answered(plan, id) {
    const left = { ...openOf(plan) };
    delete left[id];
    return { ...crewOf(plan), open: left };
  }

  // ── two of the owner's devices ──
  /**
   * `side` as it is joined with the other device's plan: without what a helper recorded that the other had taken in too (its number has come
   * as far) and no longer holds. Its helper took it back, or the grower took it out, and `side` has not heard. What the plan both began from
   * (`start`) already held is joined as any other record is, and so is a job of a planting: its history says whether it was taken back, and
   * where the other device only kept it waiting, its taking back is read a second time (`since`).
   */
  function heard(start, side, other) {
    const saved = p => (isObj(p.lrfNextKeep) ? p.lrfNextKeep.keep : undefined);   // a plan as it is saved keeps all this there
    const stood = (id, x) => listOf(x.items).some(i => stands(other.plantings.find(p => p.id === i.id) || {}, i.kind, id));
    const next = heardIn(start.lrfNext, side.lrfNext, other.lrfNext, stood);
    const kept = heardIn(saved(start), saved(side), saved(other), stood);
    let out = side;
    if (next !== side.lrfNext) out = { ...out, lrfNext: next };
    if (kept !== saved(side)) out = { ...out, lrfNextKeep: { ...side.lrfNextKeep, keep: kept } };
    return out;
  }
  /** The same record can be worked on one device and wait on the other, where the planting was gone or failed: that is no taking back. */
  function heardIn(start, side, other, stood) {
    const far = upTo({ lrfNext: other });
    if (!far || !isObj(side)) return side;
    const picksOf = book => (isObj(book) && Array.isArray(book.harvestEntries) ? book.harvestEntries.filter(isObj) : []);
    const tasksOf = book => (isObj(book) && isObj(book.waterFeed) && isObj(book.waterFeed.tasks) ? book.waterFeed.tasks : {});
    const waitOf = book => openOf({ lrfNext: book });
    const walksOf = book => (isObj(book) && isObj(book.waterFeed) ? book.waterFeed.walks : undefined);
    const come = x => isObj(x) && Number.isInteger(x.seq) && x.seq <= far;   // the other device has come to that record
    let out = side;

    const known = new Set([...[start, other].flatMap(picksOf).map(x => x.id), ...[start, other].flatMap(besideIn).map(([id]) => id)]);
    const waits = x => listOf((waitOf(other)[x.rec] || {}).picks).some(y => y.plantingId === x.plantingId && y.unit === x.unit);
    const picks = picksOf(side).filter(x => !come(x) || known.has(x.id) || waits(x) || x.updatedAt);   // one put right here since is the grower's, and stays
    if (picks.length < picksOf(side).length) out = { ...out, harvestEntries: picks };
    const beside = besideIn(side);
    const stays = beside.filter(([id, x]) => !come(x.pick) || known.has(id) || x.pick.updatedAt);
    if (stays.length < beside.length) out = { ...out, pickedTwice: Object.fromEntries(stays) };

    /** One of a book's lists by id, without those gone; null where none is. */
    const without = (inBook, gone) => {
      const list = Object.entries(inBook(side));
      const left = list.filter(([id, x]) => !come(x) || Object.hasOwn(inBook(start), id) || Object.hasOwn(inBook(other), id) || !gone(x, id));
      return left.length < list.length ? Object.fromEntries(left) : null;
    };
    const tasks = without(tasksOf, t => asSent(t) && (!isDone(t) || come(t.tick)));
    if (tasks) out = { ...out, waterFeed: { ...side.waterFeed, tasks } };
    const walks = CrewWalk.without(walksOf(side), (row, there) => come(row) && !there(walksOf(start)) && !there(walksOf(other)));
    if (walks !== walksOf(side)) out = { ...out, waterFeed: { ...out.waterFeed, walks } };
    // a job the other has on record goes on waiting here: should the join let that go (the planting failed first), the grower is still told
    const open = without(waitOf, (x, id) => !stood(id, x));
    if (open) out = { ...out, crew: { ...side.crew, open } };
    return out;
  }
  function who(p, kind) {
    const x = Week.lastRecord(p, kind);
    return x && x.who ? { who: x.who, at: x.at } : null;
  }

  return { take, upTo, since, open, answered, who, heard };
});

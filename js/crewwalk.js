/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The farm walk of a helper (#482): what they read on their own phone, as a record for the service, and that record taken into a plan's water
 * and feed book. No screen attached, and nothing fetched or saved.
 *
 *   LRFCrewWalk.changes(before, after) -> { walks, done, undone }     one save of the walk: what in the book is another after it
 *       walks: [{ gardenId, day, parts, jobs }]   parts: { plants, soil, … : { id: the reading, or null where it was taken out } }
 *                                                 jobs: the To dos the walk itself made, for plants that must have water today
 *       done, undone: the To dos ticked, and those whose tick was taken off: [{ id, text }]
 *   LRFCrewWalk.take(plan, r, o) -> { plan, failed }     o: { sign(x) }   failed: [why], one for each reading the plan could not take
 *   LRFCrewWalk.photo(data) -> { id, uri } or null       a photo of a find, which comes as a record of its own: a reading names it by its id
 *   LRFCrewWalk.unkept(records, { book, has(id), now }) -> the number of the first of them whose photo is still to be kept, null where none is
 *   LRFCrewWalk.waits(plan, x)     does a house a helper walked still wait for the week's move?
 *   LRFCrewWalk.without(walks, gone(row, there))     the same walks without some readings; there(others) finds the same reading in others
 *   LRFCrewWalk.recs(book)         the records whose readings the book holds
 *
 * A reading is worked by the walk's own rules (js/walklog.js), at the time the record gives it, so that it is judged and kept as the grower's
 * own is. Of two readings of one thing the later stands, whoever made it. What the week's move is worked out from and says is the grower's: a
 * record can't pick the move or its answer, name a find from its photo, or send a sample.
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = factory(node ? () => require('./walklog.js') : () => root.LRFWalkLog, node ? () => require('./walkjobs.js') : () => root.LRFWalkJobs);
  if (node) module.exports = api;
  else root.LRFCrewWalk = api;
})(typeof self !== 'undefined' ? self : this, function (Walk, Jobs) {
  'use strict';
  const MOST = 400;       // readings in one record: a house of many beds has about a hundred
  const PICTURE = 128 * 1024;
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const mapOf = v => (isObj(v) ? v : {});
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const own = (map, id) => (isObj(map) && Object.hasOwn(map, id) && isObj(map[id]) ? map[id] : null);

  // What each part's reading is worked by. A find comes before what is answered of it, and a page is passed once its readings are in.
  const PARTS = {
    plants(book, w, row, at, id) {
      const { newClusters, fruitSet, ...said } = row;   // whether fruit has set is the grower's: the week's move reads it
      const was = own(walkOf(book, w).plants, id) || {};
      const kept = Object.fromEntries(['newClusters', 'fruitSet'].filter(k => was[k] !== undefined).map(k => [k, was[k]]));
      return Walk().plant(book, w.gardenId, w.day, { ...said, ...kept, at });
    },
    soil(book, w, row, at) {
      const meter = { above: { pctFull: 1, others: 0 }, below: { pctFull: 0, others: 1 } }[row.meter];   // the side it stood on is all that is kept of its figures
      return Walk().squeeze(book, w.gardenId, w.day, { bedId: row.bedId, spot: row.spot, feel: row.feel, meter, at });
    },
    problems(book, w, row, at, id) {
      const was = own(walkOf(book, w).problems, id);
      const { beds, spots, namedBy, namedAt, keptUnknown, ...said } = row;
      // what a find is called stands from its first record: a name given since is the grower's or a lab's
      const code = was ? { code: was.code } : {};
      // the note under a find is not on a helper's phone, so one that comes back without it has lost nothing
      const note = was && was.note ? { note: was.note } : {};
      return Walk().problem(book, w.gardenId, w.day, { ...said, ...code, ...note, ...(row.places ? {} : { beds, spots }), at });
    },
    answers: (book, w, row, at) => Walk().answer(book, w.gardenId, w.day, { ...row, at }),
    turgor: (book, w, row, at) => Walk().turgor(book, w.gardenId, w.day, { ...row, at }),
    leaks: (book, w, row, at) => Walk().leak(book, w.gardenId, w.day, { ...row, at }),
    lowered: (book, w, row, at) => Walk().lower(book, w.gardenId, w.day, { rows: [row], at }),
    steps: (book, w, row, at, id) => Walk().step(book, w.gardenId, w.day, id, { ...row, at }),
    pages(book, w, row, at, id) {
      if (GROWERS_PAGES.includes(id)) throw Error('That page of the walk is the grower’s.');
      return Walk().page(book, w.gardenId, w.day, id, at);
    }
  };
  const GROWERS_PAGES = ['worked', 'set', 'move', 'also'];
  const keyOf = w => `${w.gardenId}|${w.day}`;
  const walkOf = (book, w) => mapOf(mapOf(book && book.walks)[keyOf(w)]);
  const bookOf = plan => mapOf(mapOf(plan.lrfNext).waterFeed);

  // ── on the helper's phone ──
  function changes(before, after) {
    const walks = [];
    const tasks = mapOf(after.tasks);
    const were = mapOf(before && before.tasks);
    for (const [key, walk] of Object.entries(mapOf(after.walks))) {
      const was = mapOf(mapOf(before && before.walks)[key]);
      if (was === walk) continue;
      const parts = {};
      for (const part of Object.keys(PARTS)) {
        const now = mapOf(walk[part]);
        const had = mapOf(was[part]);
        const rows = {};
        for (const [id, row] of Object.entries(now)) {
          if (part === 'leaks' && had[id] && row.result === 'found') continue;   // mended: that goes with the tick of its To do
          if (!same(row, had[id])) rows[id] = bare(row);
        }
        for (const id of Object.keys(had)) if (!Object.hasOwn(now, id)) rows[id] = null;
        if (Object.keys(rows).length) parts[part] = rows;
      }
      const jobs = Object.values(tasks).filter(t => isObj(t.from) && t.from.walk === key && !were[t.id] && isObj(t.auto)).map(t => ({ ...bare(t.auto), id: t.id, from: t.from }));
      if (Object.keys(parts).length || jobs.length) walks.push({ gardenId: walk.gardenId, day: walk.date, parts, jobs });
    }
    const on = t => !!(isObj(t) && isObj(t.tick) && t.tick.on);
    const turned = Object.values(tasks).filter(t => were[t.id] && on(t) !== on(were[t.id]) && !(isObj(t.tick) && t.tick.with));   // one ticked with another goes with it
    const said = t => ({ id: t.id, text: (t.body || t.auto || {}).text || '' });
    return { walks, done: turned.filter(on).map(said), undone: turned.filter(t => !on(t)).map(said) };
  }
  /** A reading without its stamp, which the record gives, and without whose it was before. */
  function bare({ at, who, rec, seq, ...row }) {
    return row;
  }

  // ── taken into a plan ──
  function take(plan, r, { sign }) {
    const { gardenId, parts, jobs } = r.data;
    const w = { gardenId, day: r.day };
    // whose a reading is goes by the start of its record's id, which the phone writes; who sent it the service says
    if (r.by && !r.id.startsWith(`${r.by}-`)) throw Error('It could not be read.');
    if (!plan.gardens.some(g => g.id === gardenId)) throw Error('The house is no longer in the plan.');
    const beds = new Set(plan.beds.filter(b => b.gardenId === gardenId).map(b => b.id));
    const plantings = new Set(plan.plantings.map(p => p.id));
    const failed = [];
    let book = bookOf(plan);
    let left = MOST;
    const check = row => {
      if (row.plantingId && !plantings.has(row.plantingId)) throw Error('The planting is no longer in the plan.');
      if ([row.bedId, ...listOf(row.places).map(x => x.bedId), ...listOf(row.beds)].some(id => id && !beds.has(id))) throw Error('The bed is no longer in the plan.');
    };
    for (const [part, work] of Object.entries(PARTS)) {
      for (const [id, row] of Object.entries(mapOf(mapOf(parts)[part]))) {
        if (left-- <= 0) return { plan, failed: ['It holds more than one walk of a house can.'] };
        const had = own(walkOf(book, w)[part], id);
        if (row === null ? !had || !mine(had, r) : had && stays(had, r)) continue;   // only their own is taken out
        try {
          if (row === null) {
            book = Walk().remove(book, gardenId, r.day, part, id);
            continue;
          }
          if (!isObj(row)) throw Error('It could not be read.');
          check(row);
          const next = work(book, w, row, r.at, id);
          const kept = own(walkOf(next, w)[part], id);
          if (!kept) throw Error('It could not be read.');   // it would stand under another name than the phone gave it
          book = withRow(next, w, part, id, sign(kept));
          if (part === 'leaks' && own(book.tasks, id)) book = withTask(book, id, t => ({ ...sign(t), at: t.body.at }));
        } catch (error) {
          failed.push((error && error.message) || 'It could not be read.');
        }
      }
    }
    for (const job of listOf(jobs)) {
      try {
        if (!isObj(job) || !isObj(job.from) || job.from.walk !== keyOf(w)) throw Error('It could not be read.');
        if (own(book.tasks, job.id)) continue;
        check(job);
        book = withTask(Walk().walkTask(book, { id: job.id, text: job.text, note: job.note, bedId: job.bedId, gardenId, date: r.day, from: job.from, at: r.at }), job.id, t => ({ ...sign(t), at: t.auto.at }));
      } catch (error) {
        failed.push((error && error.message) || 'It could not be read.');
      }
    }
    // What the readings leave to do is on the list from the end of the house, as it is after the grower's own walk. The move and the week's jobs
    // come from the grower's part, which is not read here: those on the list stay there.
    if (own(mapOf(mapOf(parts).pages), 'finish')) {
      const were = mapOf(book.tasks);
      const kept = Jobs().keepJobs(book, gardenId, r.day, Jobs().jobsOf(book, gardenId, r.day, { beds: plan.beds }), r.at);
      const theirs = Object.entries(were).filter(([id, t]) => !mapOf(kept.tasks)[id] && isObj(t.from) && t.from.walk === keyOf(w) && /^(move|work):/.test(t.from.key));
      const next = Jobs().withoutGone({ ...kept, tasks: { ...kept.tasks, ...Object.fromEntries(theirs) } }, gardenId, r.day);
      book = Object.keys(mapOf(next.tasks)).filter(id => !were[id]).reduce((all, id) => withTask(all, id, t => ({ ...sign(t), at: t.auto.at })), next);
    }
    return { plan: book === bookOf(plan) ? plan : { ...plan, lrfNext: { ...(plan.lrfNext || {}), waterFeed: book } }, failed };
  }
  const listOf = v => (Array.isArray(v) ? v.slice(0, MOST) : []);
  /** Does what is there stand? Their own go by their numbers, since the service sets the clock of a phone that runs fast back to its own. */
  const stays = (had, r) => (mine(had, r) ? had.seq >= r.seq : had.at >= r.at);
  const mine = (row, r) => typeof row.rec === 'string' && row.rec.split('-')[0] === r.id.split('-')[0];
  function withRow(book, w, part, id, row) {
    const walk = walkOf(book, w);
    return { ...book, walks: { ...book.walks, [keyOf(w)]: { ...walk, [part]: { ...walk[part], [id]: row } } } };
  }
  const withTask = (book, id, change) => ({ ...book, tasks: { ...book.tasks, [id]: change(book.tasks[id]) } });
  function photo(data) {
    const x = data.photo;
    if (!isObj(x) || typeof x.id !== 'string' || typeof x.uri !== 'string') return null;
    return /^walk-[\w-]{4,60}$/.test(x.id) && x.uri.length <= PICTURE && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(x.uri) ? { id: x.id, uri: x.uri } : null;
  }

  const DAYS = 86400000;
  /**
   * A photo comes as a record of its own, before its find. One this browser has no room for is asked for again as long as the service holds it, and
   * one whose find has not come for a day after it came in, since a phone that was offline sends them hours apart: a plan opened from another device in between takes out a photo that nothing names.
   */
  function unkept(records, { book, has, now }) {
    const named = Walk().photoIds(book);
    const late = records.filter(r => {
      const x = r.kind === 'walk' && isObj(r.data) && r.data.photo ? photo(r.data) : null;
      return !!x && (named.has(x.id) ? !has(x.id) : now - Date.parse(r.got || r.at) < DAYS);
    });
    return late.length ? Math.min(...late.map(r => r.seq)) : null;
  }

  // ── a house a helper walked ──
  /** Until the grower has picked its move or finished that house after them, on that walk or a later one. */
  function waits(plan, x) {
    if (!plan.gardens.some(g => g.id === x.gardenId && g.active !== false)) return false;
    const there = Walk().walks(bookOf(plan), x.gardenId).filter(w => w.date >= x.day);
    const [first] = there;
    if (!first || first.date !== x.day || !own(first.pages, 'finish')) return false;   // they opened it again: it is told once they finish it
    return !there.some(w => own(w.picks, 'way') || (own(w.pages, 'finish') && !w.pages.finish.rec));
  }
  function recs(book) {
    const out = [];
    for (const walk of Object.values(mapOf(book && book.walks))) {
      for (const part of Object.keys(PARTS)) for (const row of Object.values(mapOf(mapOf(walk)[part]))) if (isObj(row) && row.rec) out.push(row.rec);
    }
    return out;
  }

  /** The walks of a book without the readings `gone` picks out; the same where it picks none. */
  function without(walks, gone) {
    let out = walks;
    for (const [key, walk] of Object.entries(mapOf(walks))) {
      for (const part of Object.keys(PARTS)) {
        const rows = Object.entries(mapOf(mapOf(walk)[part]));
        const left = rows.filter(([id, row]) => !gone(row, x => own(mapOf(mapOf(x)[key])[part], id)));
        if (left.length < rows.length) out = { ...out, [key]: { ...out[key], [part]: Object.fromEntries(left) } };
      }
    }
    return out;
  }

  return { changes, take, photo, unkept, waits, recs, without };
});

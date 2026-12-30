/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The weeks a crop of the towers or the crates runs short, and the plantings that fill them: the towers or crates planted on one day, planted
 * once more on another day, wherever as many stand open. The page (js/shortpage.js) asks; nothing here touches the page or the plan.
 *
 * A `job` is what is planted once more, from jobOf(): { kind: 'tower' | 'crate', cropId, day, n, bed, stands, kinds, first, lasts }.
 *   n       how many towers or crates it takes
 *   stands  [{ total, list }], the plantings of each tower with its ports, or of the crates; kinds: as in inside()
 *   first   the day its crop is first picked; lasts: for how many days
 * A `planting` is that job on another day: { day, ops, list: [{ p, r }], beds, n, sow, field, first, last, next, own }.
 *   ops     the changes that put it in the plan; next: the plan's engine with them in; own: what it adds to each week
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = node ? factory(require('./engine.js'), require('./forecast.js'), require('./succession.js'), require('./rails.js'), require('./towerjob.js'), require('./cratejob.js'), require('./towers.js'))
    : factory(root.LRFEngine, root.LRFForecast, root.LRFSuccession, root.LRFRails, root.LRFTowerJob, root.LRFCrateJob, root.LRFTowers);
  if (node) module.exports = api;
  else root.LRFShortWeeks = api;
})(typeof self !== 'undefined' ? self : this, function (E, F, S, Rails, Towers, Crates, Tower) {
  'use strict';
  const WEEK = 7, EARLY = 14, LATE = 35;   // days a harvest can come sooner or later than the job's own did, in a warmer or a colder part of the year
  const MOST = 4;   // plantings tried for one week: one that needs more is not short of a planting but of towers
  const TINY = 1e-6;
  const sum = (list, of) => list.reduce((n, x) => n + of(x), 0);
  const early = (list, of) => new Date(Math.min(...list.map(x => +of(x)))), late = (list, of) => new Date(Math.max(...list.map(x => +of(x))));
  const main = list => {
    const by = new Map();
    for (const [crop, n] of list) by.set(crop, (by.get(crop) || 0) + n);
    return [...by].sort((a, b) => b[1] - a[1])[0][0];
  };

  /** What is planted once more: the towers of a day, or one set of crates of a day (js/cratejob.js, sets). Null where nothing of it is picked. */
  function jobOf(eng, { day, set = null }) {
    const towers = set ? [] : Towers.read(eng, day).towers, stands = set ? [{ total: 0, list: set.flowers.map(f => f.p) }] : towers.map(t => ({ total: t.total, list: t.parts.map(x => x.p) }));
    const all = stands.flatMap(x => x.list).map(p => ({ p, r: eng.calc(p) })), list = all.filter(x => x.r && x.r.harvestDays > 0);
    if (!list.length) return null;
    const cropId = main(list.map(x => [x.p.cropId, x.r.plants])), mine = list.filter(x => x.p.cropId === cropId), first = early(mine, x => x.r.first);
    return { kind: set ? 'crate' : 'tower', cropId, day, n: set ? set.n : towers.length, bed: set ? set.bed.id : towers[0].id, stands, kinds: inside({ list: all }), personal: mine.every(x => F.useOf(eng, x.p).personal), first, lasts: E.dayDiff(late(mine, x => x.r.last), first) };
  }

  // ── one planting of it ──
  /**
   * A planting once more in this place, `off` days later, with the days, spacing and yield the grower gave it. What was written for the one
   * planting (its note, a sowing day of its own, the last day it is picked) stays with it. Crates that were sheltered until a day in spring
   * are sheltered again only when they are planted before it. Null where there is no room or the season refuses it.
   */
  function copy(eng, p, bedId, off) {
    const source = { ...p }, date = E.addDays(E.s2d(p.date), off);
    for (const k of ['note', 'sowOn', 'harvestEnd', 'seat']) delete source[k];
    const spring = p.shelter && p.out && date < E.s2d(p.out);
    delete source.out;
    if (p.out && !spring) source.shelter = null;
    const made = Rails.propose(eng, { plantingId: p.id, copy: true }, { bedId, date }, { source, noShrink: true });
    if (made.state !== 'ok') return null;
    const next = spring && p.bedId === bedId ? { ...made.p, out: p.out } : made.p;
    return S.seasonTrouble(eng, next, eng.evaluate(next)) ? null : next;
  }
  /** Each tower whole as it stands, in the next open one that is as large, from the job's first tower on. may(bed): whether a tower may be taken. */
  function inTowers(eng, job, off, may) {
    const all = Towers.towersOf(eng), at = Math.max(0, all.findIndex(t => t.id === job.bed)), open = [...all.slice(at), ...all.slice(0, at)], out = [], beds = [];
    for (const { total, list } of job.stands) {
      let made = null;
      for (const t of open.filter(x => x.total === total && may(x.bed))) {
        const copies = list.map(p => copy(eng, p, t.id, off));
        if (copies.some(p => !p)) continue;   // it can still take one that grows for fewer days
        made = copies.map((p, k) => (list[k].ports ? { ...p, ports: list[k].ports } : p));   // those that share a tower keep the ports they had
        beds.push(t.id);
        open.splice(open.indexOf(t), 1);
        break;
      }
      if (!made) return null;
      out.push(...made);
    }
    return { list: out, beds };
  }
  /** In the job's own group of crates, or another whose crates are of that size and as many as the job takes: Rails.propose would fill a smaller group and say it is all there. Flowers that share crates share the new ones, and those only with each other. */
  function inCrates(eng, job, off, may) {
    const own = eng.bedOf(job.bed), size = b => String(eng.ctDims(eng.ctOf(b))), [{ list }] = job.stands;
    for (const bed of [own, ...Crates.groupsOf(eng).filter(b => b.id !== own.id && size(b) === size(own) && eng.capOf(b) >= job.n)].filter(may)) {
      const copies = list.map(p => copy(eng, { ...p, ft: eng.calc(p).len }, bed.id, off));
      if (copies.some(p => !p)) continue;
      const mix = `mix-${copies[0].id}`;
      return { list: list.length > 1 ? copies.map((p, i) => ({ ...p, net: { ...(list[i].net || { v: 1 }), mix } })) : copies, beds: [bed.id] };
    }
    return null;
  }
  /** The job on another day, or null where it has no room, is out of season, gives nothing or should have been sown before today. after(ops): the engine with those changes in the plan of `eng`. may(bed): the towers and groups of crates it may go in, all of them unless said. */
  function plantOn(eng, job, day, { today, after, may = () => true }) {
    const made = (job.kind === 'tower' ? inTowers : inCrates)(eng, job, E.dayDiff(E.s2d(day), E.s2d(job.day)), may);
    if (!made) return null;
    const ops = made.list.map(p => ({ before: null, after: p }));
    const next = after(ops), list = made.list.map(p => ({ p, r: next.calc(p) })), begin = E.s2d(today);
    if (!list.every(({ p, r }) => r && r.harvestDays > 0 && (r.sow || r.field) >= begin)) return null;
    const mine = list.filter(x => x.p.cropId === job.cropId);
    return { ops, beds: made.beds, n: job.n, day, next, list, sow: early(list, x => x.r.sow || x.r.field), field: early(list, x => x.r.field), first: early(mine, x => x.r.first), last: late(mine, x => x.r.last) };
  }

  // ── the weeks ──
  /** The weeks of the year from this one on, no sooner than its first with something to pick, to `until`, or where `whole` to the last with something if that is later. A week with nothing after the first pick is a short one, also once the last pick is past: [{ i, from, to, i0, i1, have }]. model, row: the Forecast's. */
  function weeksOf(model, row, { today, until, whole = true }) {
    const now = E.s2d(today), list = F.periods(model, 'week').map((w, i) => ({ i, from: w.start, to: w.end, i0: w.i0, i1: w.i1, have: F.sum(row.days, w.i0, w.i1) }));
    const some = list.filter(w => w.have > 0.5);
    if (!some.length) return [];
    const last = whole ? Math.max(+some[some.length - 1].to, +until) : +until;
    return list.filter(w => w.to >= now && w.from >= some[0].from && +w.from <= last);
  }
  /** What a planting adds to each of these weeks of what is grown to sell, as the Forecast would count it: a list as long as weeks. What is for personal use adds nothing, as the weeks don't count it either. */
  function addsTo(planting, job, row, weeks, year) {
    const only = { ...planting.next, plan: { ...planting.next.plan, plantings: planting.list.map(x => x.p) } };
    const mine = F.build(only, { year, use: 'commercial' }).rows.find(r => r.cropId === job.cropId && r.unit === row.unit && !r.thing);
    return weeks.map(w => (mine ? F.sum(mine.days, w.i0, w.i1) : 0));
  }
  /** What is picked in one week, by where it stands, the most first: [{ gardenId, bed, n }]. A garden's towers and beds count together, a group of crates by itself. */
  function fromWhere(eng, row, week) {
    const out = new Map();
    for (const x of row.plantings) {
      let n = 0;
      for (let k = Math.max(0, week.i0 - x.lo); k < x.avail.length && x.lo + k <= week.i1; k++) n += x.avail[k];
      if (!(n > TINY)) continue;
      const bed = x.r.b, crate = eng.isCt(bed), key = crate ? bed.id : bed.gardenId, had = out.get(key);
      if (had) had.n += n;
      else out.set(key, { gardenId: bed.gardenId, bed: crate ? bed : null, n });
    }
    return [...out.values()].sort((a, b) => b.n - a.n);
  }

  /**
   * The plantings that can fill these weeks. engineAfter(ops): the engine with those changes in the plan as it stands.
   *   look(week)         a generator that ends with the one that brings a week the most, or null; best(week): the same, at once
   *   fill(least)        a generator that ends with { plantings, all, filled }: as few plantings as bring the short weeks to `least`, what each
   *                      week then has, and how many of them are filled. It gives way after every planting it looks at.
   */
  function finder(eng, job, { row, weeks, year, today, engineAfter }) {
    const known = new Map(), start = E.s2d(job.day);
    const reckon = (e, k, ops) => {
      const x = plantOn(e, job, E.d2s(E.addDays(start, k * WEEK)), { today, after: more => engineAfter([...ops, ...more]) });
      return x && { ...x, own: addsTo(x, job, row, weeks, year) };
    };
    const alone = k => {
      if (!known.has(k)) known.set(k, reckon(eng, k, []));
      return known.get(k);
    };
    /** Those whose picking can reach a week: `k` weeks after the job itself. */
    function reach(week) {
      const out = [], off = E.dayDiff(week.from, job.first);
      for (let k = Math.ceil((off - job.lasts - LATE) / WEEK); k * WEEK <= off + EARLY; k++) if (k && E.addDays(start, k * WEEK).getFullYear() === year) out.push(k);
      return out;
    }
    const at = week => weeks.indexOf(week);
    function* look(week, done = []) {
      const list = [];
      for (const k of reach(week)) {
        const known1 = known.has(k), x = alone(k);
        if (!known1) yield;
        if (x && x.own[at(week)] > 0.5 && !done.some(d => d.day === x.day)) list.push([k, x]);
      }
      list.sort((a, b) => b[1].own[at(week)] - a[1].own[at(week)] || b[0] - a[0]);
      if (!done.length) return list.length ? list[0][1] : null;
      const ops = done.flatMap(d => d.ops), now = done[done.length - 1].next;
      for (const [k] of list) {   // what is planted already may have taken the room
        const x = reckon(now, k, ops);
        yield;
        if (x && x.own[at(week)] > 0.5) return x;
      }
      return null;
    }
    const best = week => {
      const work = look(week);
      let step;
      do step = work.next(); while (!step.done);
      return step.value;
    };
    function* fill(least) {
      const now = done => weeks.map((w, i) => w.have + sum(done, d => d.own[i])), low = weeks.map((w, i) => i).filter(i => weeks[i].have < least);
      let done = [];
      for (const i of low) {
        let more = done;
        while (now(more)[i] < least && more.length - done.length < MOST) {
          const x = yield* look(weeks[i], more);
          if (!x) break;
          more = [...more, x];
        }
        if (now(more)[i] >= least) done = more;   // a week that stays short all the same is not worth its plantings
      }
      const all = now(done);
      return { plantings: done, all, filled: low.filter(i => all[i] >= least).length };
    }
    return { look, best, fill };
  }

  // ── what a planting is made of ──
  /** Its varieties, the most plants first: [{ cropId, varietyId, plants }]. */
  function inside(planting) {
    const by = new Map();
    for (const { p, r } of planting.list) {
      const key = `${p.cropId}|${p.varietyId || ''}`, had = by.get(key);
      if (had) had.plants += r.plants;
      else by.set(key, { cropId: p.cropId, varietyId: p.varietyId || '', plants: r.plants });
    }
    return [...by.values()].sort((a, b) => b.plants - a.plants);
  }
  /**
   * What is started for it: { sheets, trays, pots, bulbs }. sheets: rockwool, for the towers. trays: [{ cells, n }], one line for each size, with
   * varieties side by side in a tray as far as whole rows go. Trays that other sowings of the day would share are counted in full.
   */
  function starts(planting) {
    const out = { sheets: 0, trays: [], pots: 0, bulbs: 0 }, sizes = new Map(), rows = new Map();
    for (const { p, r } of planting.list) {
      const plan = r.sowing;
      if (!plan || plan.error) out.bulbs += r.bulbs || 0;
      else if (plan.medium === 'pots') out.pots += plan.cells;
      else {
        const lot = `${plan.batchId || p.id}`, whole = plan.batch || plan, size = plan.medium === 'rockwool' ? 0 : whole.tray.cells;
        if (!rows.has(lot)) {
          rows.set(lot, true);
          sizes.set(size, (sizes.get(size) || 0) + (size ? whole.cells : whole.rowsSown || Math.ceil(whole.cells / (whole.tray.columns || 7))));
        }
      }
    }
    for (const [size, n] of sizes) if (size) out.trays.push({ cells: size, n: Math.ceil(n / size) });
      else out.sheets = Tower.sheetsFor(n).sheets;
    return out;
  }
  return { jobOf, plantOn, weeksOf, addsTo, fromWhere, finder, inside, starts };
});

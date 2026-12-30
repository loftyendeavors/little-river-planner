/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The towers planted on one day, as one job: what stands in them, how a change of the varieties is laid over them again, the changes to the
 * plan that makes, and the rockwool sheets its plugs are sown in. The Towers page (js/towerspage.js) asks; nothing here touches the page.
 *
 * A lot is one variety of the job: { key, cropId, varietyId, plants, scheme, at }. scheme is how it uses a tower (js/towers.js); `at` holds the
 * ports of a scheme of the grower's own. A tower with work recorded on any of its plantings is `fixed`: it stays as it is, and the
 * varieties are laid over the others.
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = node ? factory(require('./engine.js'), require('./rails.js'), require('./towers.js')) : factory(root.LRFEngine, root.LRFRails, root.LRFTowers);
  if (node) module.exports = api;
  else root.LRFTowerJob = api;
})(typeof self !== 'undefined' ? self : this, function (E, Rails, Towers) {
  'use strict';
  const NEAR = 3;   // days within which two sowings can go into one sheet: a plug that old is still planted out with the rest
  const keyOf = x => `${x.cropId}|${x.varietyId || ''}`;
  const sum = (list, of) => list.reduce((n, x) => n + of(x), 0);
  const alike = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const begun = p => (!!p.done && Object.keys(p.done).length > 0) || E.partsSown(p).length > 0;
  const portsOf = eng => b => Math.floor(eng.capOf(b));

  /** Every tower of the farm in the order they are walked: garden after garden, each by its number. */
  function towersOf(eng) {
    const gardens = new Map(eng.plan.gardens.map((g, i) => [g.id, { g, i }])), size = portsOf(eng);
    return eng.plan.beds.filter(b => b.active !== false && eng.isTower(b) && gardens.has(b.gardenId) && gardens.get(b.gardenId).g.active !== false && size(b) > 0)
      .map(b => ({ id: b.id, bed: b, garden: gardens.get(b.gardenId).g, total: size(b) }))
      .sort((a, b) => gardens.get(a.bed.gardenId).i - gardens.get(b.bed.gardenId).i || String(a.bed.bed).localeCompare(String(b.bed.bed), 'en', { numeric: true }));
  }
  /** The plantings of the towers, by the day they are planned to go in: a Map of day → [{ p, r, bed }], the first day first. One planted a day early or late stays with its job. */
  function byDay(eng) {
    const days = new Map(), towers = new Set(towersOf(eng).map(t => t.id));
    for (const p of eng.plan.plantings) {
      if (!towers.has(p.bedId)) continue;
      const r = eng.calc(p);
      if (!r || !E.validDate(r.field)) continue;
      const day = E.d2s(E.validDate(r.planned) ? r.planned : r.field);
      if (!days.has(day)) days.set(day, []);
      days.get(day).push({ p, r, bed: p.bedId });
    }
    return new Map([...days].sort(([a], [b]) => a.localeCompare(b)));
  }
  /** The ports a planting stands in. One that names none and holds fewer than the tower has is drawn from the top down. */
  const standsIn = (x, total) => Towers.portsIn(x.p.ports, total) || Array.from({ length: Math.min(total, x.r.plants) }, (_, n) => n);

  /** Ports filled from the top with none left out: what is over of a variety that takes every port. */
  const fromTop = at => at.every((n, i) => n === i);
  /** How a variety uses its towers: one scheme if they all say it, a pattern of the grower's own if each tower it has to itself repeats it, else every port. */
  function schemeOf(list) {
    const named = new Set(list.map(x => (x.ports && x.ports.scheme !== 'own' ? x.ports.scheme : ''))), one = [...named][0];
    if (named.size === 1 && one) return { scheme: one, at: null };
    const alone = list.filter(x => x.alone).map(x => x.at).sort((a, b) => b.length - a.length), at = alone[0];
    if (named.size > 1 || !at || alone.length < list.length || at.length >= list[0].total || (alone.length === 1 && fromTop(at))) return { scheme: 'all', at: null };
    const last = alone[alone.length - 1], same = alone.slice(0, -1).every(x => alike(x, at)) && alike(last, at.slice(0, last.length));   // the last tower can hold fewer
    return same ? { scheme: 'own', at } : { scheme: 'all', at: null };
  }
  /** The job of a day as the plan has it: { day, towers: [{ id, bed, garden, total, fixed, parts: [{ key, ports, at, plants, p, done }] }], lots }. */
  function read(eng, day, days = byDay(eng)) {
    const here = days.get(day) || [], towers = [], lots = new Map();
    for (const t of towersOf(eng)) {
      const mine = here.filter(x => x.bed === t.id);
      if (!mine.length) continue;
      const parts = mine.map(x => ({ key: keyOf(x.p), ports: x.p.ports || null, at: standsIn(x, t.total), plants: x.r.plants, p: x.p, done: begun(x.p) })).sort((a, b) => a.at[0] - b.at[0]);
      towers.push({ ...t, fixed: parts.some(x => x.done), parts });
      for (const x of mine) {
        const key = keyOf(x.p), lot = lots.get(key) || { key, cropId: x.p.cropId, varietyId: x.p.varietyId || '', plants: 0, fixed: 0, scheme: 'all', at: null, uses: [] };
        lot.plants += x.r.plants;
        if (parts.some(part => part.done)) lot.fixed += x.r.plants;
        lot.uses.push({ ports: Towers.portsIn(x.p.ports, t.total) ? x.p.ports : null, at: standsIn(x, t.total), alone: mine.length === 1, total: t.total });
        lots.set(key, lot);
      }
    }
    return { day, towers, lots: [...lots.values()].map(({ uses, ...lot }) => ({ ...lot, ...schemeOf(uses) })) };
  }

  /** The record a lot has on a tower it has to itself, and how many plants that is. A pattern of the grower's own stops at `most`, so that no plant is added to what was asked. */
  const wholeOf = (lot, total, most = Infinity) => {
    const ports = lot.scheme === 'own' ? { v: 1, scheme: 'own', at: lot.at.filter(n => n < total).slice(0, most) } : { v: 1, scheme: lot.scheme }, plants = Towers.countOf(ports, total) || 0;
    return { ports, plants };
  };
  /**
   * The varieties laid over the towers: whole towers first, each variety keeping those it has, then what is over shares one, in the order given.
   *   lots    as in read(), `plants` the number the grower wants of each
   *   free    the towers to take, in the order they are taken, from freeFor(): [{ id, bed, garden, total, takes }]; takes: the varieties it can hold
   * Gives { towers, short: [{ key, plants }], open }: `short` found no tower, `open` is the ports left empty in the towers that are used.
   */
  function lay(job, lots, free = []) {
    const kept = job.towers.filter(t => t.fixed), left = new Map(lots.map(l => [l.key, Math.max(0, l.plants - sum(kept, t => sum(t.parts.filter(x => x.key === l.key), x => x.plants)))]));
    const mine = job.towers.filter(t => !t.fixed), room = [...mine, ...free.filter(t => !job.towers.some(x => x.id === t.id))], out = new Map();
    const taking = new Map(free.map(t => [t.id, t.takes])), had = new Map(mine.map(t => [t.id, new Set(t.parts.map(x => x.key))]));
    // a variety that stays longer than its tower is open for goes elsewhere; what is planned in a tower already is not asked of it again
    const can = (t, key) => !!(had.get(t.id) && had.get(t.id).has(key)) || !!(taking.get(t.id) && taking.get(t.id).has(key));
    const give = (t, lot, whole) => {
      out.set(t.id, [{ key: lot.key, ports: whole.ports, plants: whole.plants }]);
      left.set(lot.key, Math.max(0, left.get(lot.key) - whole.plants));
    };
    const takes = (t, lot) => {
      const over = left.get(lot.key), whole = wholeOf(lot, t.total, over);
      // a pattern of the grower's own is never shared: its last tower is its own as well
      if (!out.has(t.id) && can(t, lot.key) && whole.plants && (over >= whole.plants || (lot.scheme === 'own' && over > 0))) give(t, lot, whole);
    };
    // a variety that is as it was keeps the towers where its ports were picked: a change of another one is no reason to plant them otherwise
    for (const t of mine) {
      const [part] = t.parts, was = job.lots.find(l => l.key === part.key), now = lots.find(l => l.key === part.key);
      if (t.parts.length > 1 || !part.ports || part.ports.scheme !== 'own' || fromTop(part.at) || !now || now.plants !== was.plants || now.scheme !== was.scheme || !alike(now.at, was.at)) continue;
      give(t, now, part);
    }
    for (const lot of lots) for (const t of mine) if (t.parts.length === 1 && t.parts[0].key === lot.key) takes(t, lot);
    for (const lot of lots) for (const t of room) takes(t, lot);
    const over = lots.filter(l => l.scheme !== 'own' && left.get(l.key) > 0).map(l => ({ id: l.key, scheme: l.scheme, plants: left.get(l.key) }));
    const bare = room.filter(t => !out.has(t.id)), sharing = over.filter(l => bare.some(t => can(t, l.id))), rest = bare.filter(t => sharing.every(l => can(t, l.id))), exact = sharing.some(l => l.plants % 4), shared = Towers.split(rest.map(t => ({ id: t.id, total: t.total })), sharing, { exact });
    for (const t of shared.towers) if (t.parts.length) out.set(t.id, t.parts.map(x => ({ key: x.id, ports: x.ports, plants: x.plants })));
    const used = room.filter(t => out.has(t.id)).map(t => ({ ...t, fixed: false, parts: out.get(t.id).map(x => ({ ...x, at: Towers.portsIn(x.ports, t.total) })) }));
    const ids = new Map(towersAt([...kept, ...used]).map((t, i) => [t.id, i]));
    const short = [...over.filter(l => !sharing.includes(l)).map(l => ({ key: l.id, plants: l.plants })), ...shared.short.map(x => ({ key: x.id, plants: x.plants })), ...lots.filter(l => l.scheme === 'own' && left.get(l.key) > 0).map(l => ({ key: l.key, plants: left.get(l.key) }))];
    const towers = [...kept, ...used].sort((a, b) => ids.get(a.id) - ids.get(b.id));
    return { towers, short, open: sum(towers, t => t.total - new Set(t.parts.flatMap(x => x.at)).size) };
  }
  /** Towers with one variety before those that share one, each in the order they are walked. */
  const towersAt = list => [...list.filter(t => t.parts.length < 2), ...list.filter(t => t.parts.length > 1)];

  /** The plan with the job's own plantings out of it, but for those of its fixed towers: what a tower can take is asked of this. */
  function without(eng, job, after) {
    const ops = job.towers.filter(t => !t.fixed).flatMap(t => t.parts).map(x => ({ before: x.p, after: null }));
    return ops.length ? after(ops) : eng;
  }
  /** The towers that can take any of these varieties on that day, each with those it `takes`, in the order they are walked, starting at the one named `from`. */
  function freeFor(bare, day, lots, from) {
    const all = towersOf(bare), at = Math.max(0, all.findIndex(t => t.id === from)), date = E.s2d(day);
    const can = (t, l) => Rails.propose(bare, { cropId: l.cropId, ...(l.varietyId ? { varietyId: l.varietyId } : {}) }, { bedId: t.id, date, noSwap: true }).state === 'ok';
    return [...all.slice(at), ...all.slice(0, at)].map(t => ({ ...t, takes: new Set(lots.filter(l => can(t, l)).map(l => l.key)) })).filter(t => t.takes.size);
  }
  /**
   * The changes that make the plan stand as laid. A planting that stays in its tower keeps its record, one whose tower changes is moved, and
   * only what is left is new or taken out, so notes and what was set by hand stay with the plants they were written for.
   * bare: the plan as without() gives it. Returns [{ before, after }], none where nothing changes.
   */
  function changes(bare, job, laid, lots) {
    const lotOf = new Map(lots.map(l => [l.key, l])), old = job.towers.filter(t => !t.fixed).flatMap(t => t.parts), kept = new Set(), ops = [], open = [];
    const said = (p, part, t) => {
      const plain = { ...p, bedId: t.id };
      delete plain.ports;
      const whole = part.ports && part.ports.scheme === 'all' && part.ports.from == null, r = whole && bare.calc(plain);
      return r && r.plants === part.plants ? plain : { ...plain, ports: part.ports };
    };
    for (const t of laid.towers) if (!t.fixed) for (const part of t.parts) {
      const same = old.find(x => x.key === part.key && x.p.bedId === t.id && !kept.has(x.p.id));
      if (!same) {
        open.push([t, part]);
        continue;
      }
      kept.add(same.p.id);
      const after = same.plants === part.plants && alike(same.at, part.at) ? same.p : said(same.p, part, t);
      if (!alike(after, same.p)) ops.push({ before: same.p, after });
    }
    for (const [t, part] of open) {
      const moved = old.find(x => x.key === part.key && !kept.has(x.p.id)), lot = lotOf.get(part.key);
      if (moved) {
        kept.add(moved.p.id);
        ops.push({ before: moved.p, after: said(moved.p, part, t) });
        continue;
      }
      const made = Rails.propose(bare, { cropId: lot.cropId, ...(lot.varietyId ? { varietyId: lot.varietyId } : {}) }, { bedId: t.id, date: E.s2d(job.day), noSwap: true });
      if (made.p) ops.push({ before: null, after: said(made.p, part, t) });
    }
    return [...old.filter(x => !kept.has(x.p.id)).map(x => ({ before: x.p, after: null })), ...ops];
  }

  // ── the rockwool ──
  /** The rows the towers' plugs are sown in, by the day they are sown: [{ day, lots: [{ key, cropId, varietyId, rows, ids, sown }], rows }]. */
  function sowings(eng, days = byDay(eng)) {
    const out = new Map(), seen = new Set();
    for (const [field, list] of days) for (const { p, r } of list) {
      const plan = r.sowing;
      if (!plan || plan.error || plan.medium !== 'rockwool' || !E.validDate(r.sow)) continue;
      const day = E.d2s(r.sow), key = keyOf(p), on = out.get(day) || { day, lots: [] };
      out.set(day, on);
      let lot = on.lots.find(l => l.key === key && l.field === field);
      if (!lot) on.lots.push(lot = { key, field, cropId: p.cropId, varietyId: p.varietyId || '', rows: 0, ids: [], sown: false });
      lot.ids.push(p.id);
      if ((p.done && p.done.sow) || E.partsSown(p).length) lot.sown = true;
      const batch = plan.batch || plan, id = plan.batchId || p.id;
      if (!seen.has(id)) {
        seen.add(id);
        lot.rows += batch.rowsSown || Math.ceil((batch.cells || 0) / (batch.tray && batch.tray.columns || 7));
      }
    }
    return [...out.values()].map(d => ({ ...d, rows: sum(d.lots, l => l.rows) })).sort((a, b) => a.day.localeCompare(b.day));
  }
  /** Rows cut into sheets, in the order the lots are sown: [[{ key, rows }, …], …]. */
  function sheets(lots) {
    const out = [];
    let room = 0;
    for (const l of lots) for (let left = l.rows; left > 0;) {
      if (!room) {
        out.push([]);
        room = Towers.SHEET_ROWS;
      }
      const n = Math.min(left, room), last = out[out.length - 1];
      last.push({ key: l.key, rows: n });
      room -= n;
      left -= n;
    }
    return out;
  }
  /**
   * The job's sheets, day by day, with what else is sown for the towers that day, and the sowing near one of them that would save a sheet
   * if it were sown with it: { days: [{ day, lots, rows, sheets, open }], save: { day, from, lots, ids, rows, sheets } | null }.
   * What is sown already is not moved, nor is anything moved to a day that is past.
   */
  function wool(eng, day, today) {
    const all = sowings(eng), days = all.filter(d => d.lots.some(l => l.field === day)).map(d => {
      const lots = [...d.lots.filter(l => l.field === day), ...d.lots.filter(l => l.field !== day)];
      return { ...d, lots, sheets: sheets(lots), open: Towers.sheetsFor(d.rows).open };
    });
    let save = null;
    for (const d of days) {
      if (save || d.day < today) continue;
      const others = all.filter(o => o.day !== d.day && o.day >= today && !o.lots.some(l => l.sown || l.field === day) && o.lots.every(l => l.field > d.day)).map(o => ({ id: o.day, day: o.day, rows: o.rows }));
      const found = Towers.saveSheet({ id: d.day, day: d.day, rows: d.rows }, others, { days: NEAR }), other = found && all.find(o => o.day === found.with);
      if (other) save = { day: d.day, from: other.day, lots: other.lots, ids: other.lots.flatMap(l => l.ids), rows: other.rows, sheets: sheets(other.lots), saves: found.saves };
    }
    return { days, save };
  }
  return { keyOf, towersOf, byDay, read, lay, without, freeFor, changes, sowings, sheets, wool, begun };
});

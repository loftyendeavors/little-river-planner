/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The layout as the grower is changing it, before it is saved.
 *
 * A draft stands between the plan and the page that changes the ground. It holds a copy of the gardens and beds as they are wanted, and the
 * plan it began from. Nothing in the plan changes until the draft is saved, and then the difference goes in as one step.
 *
 *   start(plan)                          a draft with nothing changed: { base, want, out, move }
 *                                        want: the plan as the grower wants it. out: beds of the plan to be taken out. move: gardens whose
 *                                        plantings the grower said may go to other beds
 *   apply(draft, ops)                    the draft with changes: [{ kind: 'garden' | 'bed' | 'map' | 'settings', before, after }]
 *   takeOut(draft, ids), putBack(draft, ids), moveThem(draft, gardenId)
 *   settle(draft, eng, tools)            what the draft comes to: { plan, held, ask, moved, gone, over }
 *   lines(draft, settled, eng)           what is changed, a line for a garden and what was changed of it (its words: js/layoutpanel.js)
 *   revert(draft, key)                   the draft without one line
 *   rebase(draft, plan)                  the draft on a plan that has changed underneath: { draft, lost }
 *   step(base, plan)                     the difference, as the operations of one step
 *   shape(eng, bed), clashes(was, now)   where a space lies, and the gardens whose spaces newly lie on something
 *
 * A bed is judged by what stands in it. With nothing in it, it goes. With crops that are not sown yet the grower is asked. With a crop that
 * is sown or planted by the grower's own record it stays until its last pick, whatever else is saved. A bed whose crops are all over leaves
 * the ground and keeps its records.
 *
 * No DOM and no storage. It runs in the browser and in Node.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine.js'), require('./rails.js'), require('./mapgeo.js'), require('./gardenblock.js'), require('./forecast.js'));
  else root.LRFLayoutDraft = factory(root.LRFEngine, root.LRFRails, root.LRFMapGeo, root.LRFGardenBlock, root.LRFForecast);
})(typeof self !== 'undefined' ? self : this, function (E, Rails, Geo, Block, Fore) {
  'use strict';
  /** What a line covers. Each kind has fields of its own, so one line can be taken back and the others stay. */
  const ASPECTS = {
    lie: { bed: ['px', 'w', 'l', 'orient', 'count', 'ct', 'potLayout'], garden: ['ground', 'mapScale'] },
    names: { bed: ['bed'], garden: [] },
    media: { bed: ['media'], garden: [] },
    tops: { bed: ['topIn'], garden: [] },
    use: { bed: ['use'], garden: ['use'] }
  };
  const HERE = 0.02;   // map pixels: a space this near to where it was has not moved
  const list = x => (Array.isArray(x) ? x : []);
  const byId = (records, id) => list(records).find(x => x && x.id === id);
  function same(a, b) {
    if (a === b) return true;
    if (a == null || b == null || typeof a !== 'object' || typeof b !== 'object') return (a ?? null) === (b ?? null);
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    return Array.isArray(a) === Array.isArray(b) && [...keys].every(k => same(a[k], b[k]));
  }
  const turned = (from, to) => Geo.turn((+to || 0) - (+from || 0) + 180) - 180;
  const near = (a, b) => Math.abs(a.x - b.x) < HERE && Math.abs(a.y - b.y) < HERE && Math.abs(turned(a.rot, b.rot)) < 0.02;
  /** Do two values of a field say the same? A place on the ground does where it is the same to the eye. */
  function alike(a, b, field) {
    if (!a || !b || (field !== 'px' && field !== 'ground')) return same(a, b);
    const { x, y, rot, ...rest } = a, { x: bx, y: by, rot: brot, ...other } = b;
    return near(a, b) && same(rest, other);
  }
  const differs = (a, b, fields) => fields.some(f => !alike(a[f], b[f], f));
  /** A record with some of its fields as another record has them. */
  function withFields(record, from, fields) {
    const out = { ...record };
    for (const f of fields) {
      if (from[f] === undefined) delete out[f];
      else out[f] = from[f];
    }
    return out;
  }

  /** A record as it goes into the plan: a place that is the same to the eye is written as it was, so a space put back where it stood has not moved by a hair. */
  function settled(was, now) {
    const same = was ? ['px', 'ground'].filter(f => was[f] && now[f] && was[f] !== now[f] && alike(was[f], now[f], f)) : [];
    return same.length ? withFields(now, was, same) : now;
  }

  // ── where a space lies ──
  const scaleOf = garden => {
    const k = garden && garden.mapScale;
    return typeof k === 'number' && Number.isFinite(k) && k >= 0.05 && k <= 20 ? k : 1;
  };
  const feetPerPx = eng => (+(eng.plan.map || {}).ftPerPx > 0 ? +eng.plan.map.ftPerPx : (eng.lib && eng.lib.blankFeetPerPx) || 0.25);
  const pxPerFt = (eng, garden) => scaleOf(garden) / feetPerPx(eng);
  /** A space as it is drawn: { id, x, y, rot, W, L, round }, or null for one that has no place on the ground yet. */
  function shape(eng, bed) {
    if (!bed || !bed.px || !Number.isFinite(+bed.px.x) || !Number.isFinite(+bed.px.y)) return null;
    const k = pxPerFt(eng, eng.gardenOf(bed)), at = { id: bed.id, x: +bed.px.x, y: +bed.px.y, rot: +bed.px.rot || 0, placed: true, round: false };
    if (eng.isTower(bed)) {
      const w = Math.max(1, 3 * k);
      return { ...at, W: w, L: w, round: (eng.plan.map || {}).towerShape !== 'square' };
    }
    if (eng.isCt(bed)) {
      const layout = bed.potLayout || {}, [cw, cl] = eng.ctDims(eng.ctOf(bed)), gap = typeof layout.gapFt === 'number' && layout.gapFt >= 0 && layout.gapFt <= 100 ? layout.gapFt : 0;
      const grid = Geo.crateGrid({ count: Math.max(1, Math.floor(+bed.count || 1)), columns: Number.isInteger(layout.columns) && layout.columns > 0 ? layout.columns : 0, across: layout.across, cw, cl, gap, aisle: Geo.aisleOf(layout) });
      return { ...at, W: Math.max(1, grid.W * k), L: Math.max(1, grid.L * k) };
    }
    return { ...at, W: Math.max(1, (+bed.w || 1) * k), L: Math.max(1, (+bed.l || 1) * k) };
  }
  function groundOf(eng, garden) {
    const g = garden && garden.ground;
    if (!g || !(+g.w > 0) || !(+g.l > 0) || !Number.isFinite(+g.x) || !Number.isFinite(+g.y)) return null;
    const k = pxPerFt(eng, garden);
    return { x: +g.x, y: +g.y, rot: +g.rot || 0, W: g.w * k, L: g.l * k };
  }
  const drawnBeds = eng => list(eng.plan.beds).filter(b => b && b.active !== false && !eng.isPool(b));
  /** The gardens with a space that lies on another space, or off its own garden's ground, and did not before. */
  function clashes(was, now) {
    const slack = 0.15 / feetPerPx(now), before = new Map(drawnBeds(was).map(b => [b.id, shape(was, b)])), after = drawnBeds(now).map(b => ({ bed: b, at: shape(now, b) })).filter(x => x.at), out = new Set();
    const moved = after.filter(x => !same(before.get(x.bed.id), x.at));
    for (const x of moved) {
      const from = before.get(x.bed.id);
      for (const y of after) {
        if (y === x || !Geo.overlaps(x.at, y.at, slack)) continue;
        const other = before.get(y.bed.id);
        if (!(from && other && Geo.overlaps(from, other, slack))) out.add(x.bed.gardenId);
      }
    }
    for (const g of list(now.plan.gardens)) {
      const ground = groundOf(now, g), old = byId(was.plan.gardens, g.id), stood = old && groundOf(was, old);
      if (!ground) continue;
      for (const x of after) {
        const from = before.get(x.bed.id), off = (box, at) => (x.bed.gardenId === g.id ? !Geo.holds(box, [at], slack) : Geo.overlaps(box, at, slack));
        if (off(ground, x.at) && !(from && stood && off(stood, from))) out.add(same(from, x.at) ? g.id : x.bed.gardenId);
      }
    }
    return [...out];
  }

  // ── changes ──
  const start = plan => ({ base: plan, want: plan, out: [], move: [] });
  function apply(draft, ops) {
    const next = { ...draft.want, gardens: draft.want.gardens.slice(), beds: draft.want.beds.slice() };
    for (const { kind, before, after } of ops) {
      if (kind === 'map' || kind === 'settings') {
        next[kind] = after || {};
        continue;
      }
      const records = kind === 'garden' ? next.gardens : next.beds, i = before ? records.findIndex(x => x.id === before.id) : -1;
      if (after && i >= 0) records[i] = after;
      else if (after) records.push(after);
      else if (i >= 0) records.splice(i, 1);
    }
    return { ...draft, want: next };
  }
  /** Beds to be taken out. One that is only in the draft goes at once, and a garden that is only in the draft goes with its last bed. */
  function takeOut(draft, ids) {
    const going = new Set(ids), kept = new Set(ids.filter(id => byId(draft.base.beds, id))), beds = draft.want.beds.filter(b => !going.has(b.id) || kept.has(b.id));
    const gardens = draft.want.gardens.filter(g => byId(draft.base.gardens, g.id) || beds.some(b => b.gardenId === g.id));
    return { ...draft, want: { ...draft.want, beds, gardens }, out: [...new Set([...draft.out, ...kept])] };
  }
  function putBack(draft, ids) {
    const back = new Set(ids), gardens = new Set(ids.map(id => (byId(draft.want.beds, id) || {}).gardenId));
    return { ...draft, out: draft.out.filter(id => !back.has(id)), move: draft.move.filter(id => !gardens.has(id)) };
  }
  const moveThem = (draft, gardenId) => ({ ...draft, move: [...new Set([...draft.move, gardenId])] });

  // ── beds taken out ──
  /** A day as the engine reads it: today is handed on as '2027-07-23'. */
  const dayOf = x => (typeof x === 'string' ? E.s2d(x) : x);
  /** A bed to be taken out: { how: 'gone' | 'over' | 'ask' | 'held', live, until } */
  function judge(eng, id, today) {
    const live = [], day = dayOf(today);
    let any = false, until = null;
    for (const p of eng.plantingsIn(id)) {
      const r = eng.calc(p), through = r ? eng.standsThrough(p, r) : Infinity;
      any = true;
      if (through !== Infinity && through < day) continue;
      live.push(p);
      // a stand that was there before the plan began is in the ground too
      if (p.established === true || eng.begun(p)) until = until === Infinity || through === Infinity ? Infinity : until && until > through ? until : through;
    }
    return { how: until ? 'held' : live.length ? 'ask' : any ? 'over' : 'gone', live, until };
  }
  const natural = (a, b) => String(a).localeCompare(String(b), 'en', { numeric: true });
  /** A planting in another bed, as long as it is now and in as many rows, at the first open feet: { p, r }, or null. */
  function inBed(eng, p, r, bed) {
    const at = Rails.propose(eng, { plantingId: p.id }, { bedId: bed.id, date: E.s2d(p.date) }, { noShrink: true }), long = r.physicalLength, keeps = q => q && Math.abs(q.physicalLength - long) < 0.01;
    if (at.state === 'ok' && keeps(at.r)) return at;
    if (!eng.isSoilBed(bed) || p.bedLayout || long > eng.capOf(bed)) return null;
    // a longer bed: it takes its own feet of it, and leaves the rest open
    const moved = { ...p, bedId: bed.id, ft: Math.round(long * 100) / 100 }, x = eng.evaluate(moved);
    if (!x) return null;
    const starts = [0, ...eng.holders(bed, eng.occupancyFrom(moved, x), eng.occupancyThrough(moved, x), p.id).map(o => o.rect.a1)];
    for (const startFt of starts.sort((a, b) => a - b)) {
      const { startFt: was, ...rest } = moved, one = startFt > 0 ? { ...rest, startFt } : rest, fit = eng.fit(one);
      if (fit.ok && keeps(fit.r)) return { p: one, r: fit.r };
    }
    return null;
  }
  /**
   * Another bed for each planting, one after the other, so two never get the same place: Map planting id -> { from, to, after }, or null when
   * one of them has none. A place fits when the crop keeps its dates, its length and its rows there, and is grown for whom it was. Its own
   * garden is looked through first.
   */
  function places(plan, plantings, avoid, lib) {
    const out = new Map(), order = new Map(plan.gardens.map((g, i) => [g.id, +g.order || i]));
    let work = plan;
    for (const p of [...plantings].sort((a, b) => String(a.date).localeCompare(String(b.date)) || natural(a.id, b.id))) {
      const eng = E.create(work, lib, { sowing: false }), from = eng.bedOf(p.bedId), r = eng.calc(p);
      if (!from || !r) return null;
      const near = b => (b.gardenId === from.gardenId ? 0 : 1);
      const beds = drawnBeds(eng).filter(b => !avoid.has(b.id) && (eng.gardenOf(b) || {}).active !== false && eng.spaceKind(b) === eng.spaceKind(from) && eng.envOf(b) === eng.envOf(from) && Fore.useOf(eng, { ...p, bedId: b.id }).use === Fore.useOf(eng, p).use)
        .sort((a, b) => near(a) - near(b) || order.get(a.gardenId) - order.get(b.gardenId) || natural(a.bed, b.bed));
      let found = null;
      for (const b of beds) {
        const at = inBed(eng, p, r, b), q = at && at.r;
        if (q && q.totalRows === r.totalRows && q.plants === r.plants && +q.first === +r.first && +q.last === +r.last && +(q.sow || 0) === +(r.sow || 0)) {
          found = { from: from.id, to: b.id, before: p, after: at.p };
          break;
        }
      }
      if (!found) return null;
      out.set(p.id, found);
      work = { ...work, plantings: work.plantings.map(q => (q.id === p.id ? found.after : q)) };
    }
    return out;
  }
  /**
   * What the draft comes to. eng: the engine of the plan it began from.
   *   plan   the plan as a save would leave it
   *   held   { gardenId, ids, plantings, until }: beds that stay for a crop that is sown. until: its last day there, or Infinity
   *   ask    { gardenId, ids, plantings, places }: beds that stay until the grower says. places: where their crops can go, or null
   *   moved  the same, where the grower said that they may go there
   *   gone   beds that go; over: beds that leave the ground and keep the records of what grew there
   */
  function settle(draft, eng, { today, lib }) {
    const held = [], ask = [], gone = [], over = [], out = draft.out.filter(id => byId(draft.base.beds, id)), avoid = new Set(out);
    let plantings = draft.want.plantings;
    const into = (where, gardenId, id, x) => {
      let one = where.find(o => o.gardenId === gardenId);
      if (!one) {
        one = { gardenId, ids: [], plantings: [], until: null };
        where.push(one);
      }
      one.ids.push(id);
      one.plantings.push(...x.live);
      if (x.until && !(one.until && one.until > x.until)) one.until = x.until;
    };
    for (const id of out) {
      const { gardenId } = byId(draft.want.beds, id), x = judge(eng, id, today);
      if (x.how === 'held') into(held, gardenId, id, x);
      else if (x.how === 'ask') into(ask, gardenId, id, x);
      else (x.how === 'over' ? over : gone).push(id);
    }
    const waiting = [], moved = [];
    for (const one of ask) {
      const work = { ...draft.want, plantings, beds: draft.want.beds.filter(b => !gone.includes(b.id) && !over.includes(b.id)) };
      one.places = places(work, one.plantings, avoid, lib);
      if (!one.places || !draft.move.includes(one.gardenId)) {
        waiting.push(one);
        continue;
      }
      const to = one.places;
      moved.push(one);
      plantings = plantings.map(p => (to.has(p.id) ? to.get(p.id).after : p));
      for (const id of one.ids) (eng.plantingsIn(id).length > one.plantings.filter(p => p.bedId === id).length ? over : gone).push(id);
    }
    const going = new Set(gone), closed = new Set(over);
    const beds = draft.want.beds.filter(b => !going.has(b.id)).map(b => (closed.has(b.id) ? { ...b, active: false } : b));
    const gardens = draft.want.gardens.filter(g => !draft.want.beds.some(b => b.gardenId === g.id) || beds.some(b => b.gardenId === g.id));
    return { plan: { ...draft.want, gardens, beds, plantings }, held, ask: waiting, moved, gone, over };
  }

  // ── what is changed ──
  const bedsOf = (plan, gardenId) => list(plan.beds).filter(b => b.gardenId === gardenId && b.active !== false);
  /** The one motion that carries every bed of a garden from one plan to another: { x, y, by, move(px) }, or null where they did not move as one. */
  function motion(was, now) {
    const first = was.find(b => b.px && byId(now, b.id) && byId(now, b.id).px);
    if (!first) return null;
    const a = first.px, b = byId(now, first.id).px, by = turned(a.rot, b.rot);
    const move = px => {
      const [x, y] = Geo.outOf(by, px.x - a.x, px.y - a.y);
      return { ...px, x: Math.round((b.x + x) * 100) / 100, y: Math.round((b.y + y) * 100) / 100, rot: Math.round(Geo.turn((+px.rot || 0) + by) * 100) / 100 };
    };
    const together = was.every(o => {
      const n = byId(now, o.id);
      if (!n || !o.px || !n.px) return false;
      const to = move(o.px);
      return Math.abs(to.x - n.px.x) < 0.1 && Math.abs(to.y - n.px.y) < 0.1 && Math.abs(turned(to.rot, n.px.rot)) < 0.05;
    });
    return together ? { x: b.x - a.x, y: b.y - a.y, by, move } : null;
  }
  const one = (records, of) => {
    const all = [...new Set(records.map(of))];
    return all.length === 1 ? all[0] : null;
  };
  /** The parts of a garden's lie that differ: [{ what, now, was }]; ids: the beds it is, where it isn't all of them. */
  function lieParts(was, now, gardenId, out, engs) {
    const gone = new Set(out), a = bedsOf(was, gardenId), b = bedsOf(now, gardenId).filter(x => !gone.has(x.id)), parts = [], g = byId(was.gardens, gardenId), n = byId(now.gardens, gardenId);
    const soil = x => !engs.now.isTower(x) && !engs.now.isCt(x) && !engs.now.isRack(x);
    if (a.length !== b.length || a.some(x => !byId(b, x.id))) parts.push({ what: 'beds', now: b.length, was: a.length, unit: b.concat(a).every(soil) ? 'bed' : b.concat(a).every(x => engs.now.isTower(x)) ? 'tower' : 'group' });
    const mine = b.filter(x => byId(a, x.id)), old = mine.map(x => byId(a, x.id));
    for (const f of ['w', 'l']) {
      const other = mine.filter((x, i) => soil(x) && +x[f] !== +old[i][f]), all = mine.filter(soil).length;
      if (other.length) parts.push({ what: f, now: one(other, x => +x[f]), was: one(other, x => +byId(a, x.id)[f]), ids: other.length < all || all === 1 ? other.map(x => x.id) : null });
    }
    const pathOf = (eng, beds) => {
      const k = pxPerFt(eng, byId(eng.plan.gardens, gardenId)), all = Block.paths(beds.filter(soil).map(x => shape(eng, x)).filter(Boolean)).map(p => Math.round(p / k * 48) / 48);
      return all.length ? one(all, x => x) : null;
    };
    const p = [pathOf(engs.now, mine), pathOf(engs.was, old)];
    if (p[0] !== p[1]) parts.push({ what: 'path', now: p[0], was: p[1] });
    if (mine.some((x, i) => ['count', 'ct', 'potLayout'].some(f => !same(x[f], old[i][f])))) parts.push({ what: 'pots', now: mine.reduce((s, x) => s + (+x.count || 0), 0), was: old.reduce((s, x) => s + (+x.count || 0), 0) });
    if (scaleOf(g) !== scaleOf(n)) parts.push({ what: 'fit', now: scaleOf(n), was: scaleOf(g) });
    // a bed made longer from its corner has its middle elsewhere, and lies where it lay
    const pinned = parts.some(x => x.what === 'w' || x.what === 'l') && mine.some((x, n) => {
      const from = shape(engs.was, old[n]), to = shape(engs.now, x), corners = from && to ? Geo.corners(from) : [];
      return corners.length > 0 && Geo.corners(to).some((c, k) => Math.hypot(c[0] - corners[k][0], c[1] - corners[k][1]) < 0.1);
    });
    const go = mine.length ? motion(old, mine) : null, far = go && !pinned && (Math.hypot(go.x, go.y) >= HERE || Math.abs(go.by) >= 0.02);
    if (far) parts.push({ what: Math.abs(go.by) >= 0.02 ? 'turned' : 'moved', by: Math.round(go.by * 10) / 10 });
    else if (!go && !parts.some(x => ['w', 'l', 'path', 'fit'].includes(x.what)) && mine.some((x, i) => !alike(x.px, old[i].px, 'px'))) parts.push({ what: 'spots', now: mine.filter((x, i) => !alike(x.px, old[i].px, 'px')).length });
    const size = x => (x.ground ? [x.ground.w, x.ground.l, x.ground.outline || null] : null);
    if (!same(size(g), size(n))) parts.push({ what: 'ground', now: n.ground ? { w: n.ground.w, l: n.ground.l, odd: !!n.ground.outline } : null, was: g.ground ? { w: g.ground.w, l: g.ground.l, odd: !!g.ground.outline } : null });
    else if (!parts.length && !same(g.ground, n.ground)) parts.push({ what: 'ground', now: n.ground && { w: n.ground.w, l: n.ground.l }, was: g.ground && { w: g.ground.w, l: g.ground.l } });
    return parts;
  }
  /**
   * What is changed: [{ key, gardenId, name, what, parts, now, was, counts }]. `counts` is false on a line that would save nothing yet: only beds
   * that have to stay. what: 'new', one of ASPECTS, or 'scale' and 'farmtops' for the whole farm.
   */
  function lines(draft, settled, engs) {
    const { base, want, out } = draft, now = settled.plan, found = [];
    const add = (gardenId, what, more) => found.push({ key: `${gardenId || 'farm'}|${what}`, gardenId, what, name: gardenId ? (byId(want.gardens, gardenId) || {}).name : '', counts: true, ...more });
    for (const g of want.gardens) {
      const was = byId(base.gardens, g.id), mine = bedsOf(want, g.id);
      if (!was) {
        add(g.id, 'new', { parts: [{ what: 'beds', now: mine.length, unit: mine.every(b => engs.now.isCt(b)) ? 'group' : mine.every(b => engs.now.isTower(b)) ? 'tower' : 'bed' }], sqft: mine.reduce((n, b) => n + (+b.w || 0) * (+b.l || 0), 0) });
        continue;
      }
      const outs = out.filter(id => mine.some(b => b.id === id)), old = bedsOf(base, g.id), left = byId(now.gardens, g.id) || { id: g.id };
      for (const [what, fields] of Object.entries(ASPECTS)) {
        const touched = mine.filter(b => byId(old, b.id) && differs(byId(old, b.id), b, fields.bed)), whole = differs(was, g, fields.garden), added = what === 'lie' && mine.some(b => !byId(old, b.id));
        if (!touched.length && !whole && !added && !(what === 'lie' && outs.length)) continue;
        if (what === 'lie') {
          const parts = lieParts(base, want, g.id, outs, engs), changes = bedsOf(now, g.id), real = whole || changes.length !== old.length || changes.some(b => !byId(old, b.id) || differs(byId(old, b.id), b, fields.bed));
          if (parts.length) add(g.id, what, { parts, counts: real });
        } else {
          const value = x => (what === 'names' ? x.bed : x[fields.bed[0]] ?? null);
          add(g.id, what, { ids: touched.map(b => b.id), whole, now: whole ? left[fields.garden[0]] ?? null : one(touched, value), was: whole ? was[fields.garden[0]] ?? null : one(touched, b => value(byId(old, b.id))) });
        }
      }
    }
    const scale = [(want.map || {}).ftPerPx ?? null, (base.map || {}).ftPerPx ?? null], tops = [(want.settings || {}).bedTopIn ?? null, (base.settings || {}).bedTopIn ?? null];
    if (scale[0] !== scale[1]) add('', 'scale', { now: scale[0], was: scale[1] });
    if (tops[0] !== tops[1]) add('', 'farmtops', { now: tops[0], was: tops[1] });
    return found;
  }
  function revert(draft, key) {
    const cut = key.lastIndexOf('|'), gardenId = key.slice(0, cut), what = key.slice(cut + 1), { base, want } = draft;
    if (what === 'scale') return { ...draft, want: { ...want, map: base.map } };
    if (what === 'farmtops') return { ...draft, want: { ...want, settings: withFields(want.settings || {}, base.settings || {}, ['bedTopIn']) } };
    if (what === 'new') return { ...draft, want: { ...want, gardens: want.gardens.filter(g => g.id !== gardenId), beds: want.beds.filter(b => b.gardenId !== gardenId) } };
    const fields = ASPECTS[what], here = b => b.gardenId === gardenId, lie = what === 'lie';
    const beds = want.beds.filter(b => !here(b) || !lie || byId(base.beds, b.id)).map(b => (here(b) && byId(base.beds, b.id) ? withFields(b, byId(base.beds, b.id), fields.bed) : b));
    const gardens = want.gardens.map(g => (g.id === gardenId ? withFields(g, byId(base.gardens, g.id), fields.garden) : g)), mine = new Set(beds.filter(here).map(b => b.id));
    return { ...draft, want: { ...want, beds, gardens }, out: lie ? draft.out.filter(id => !mine.has(id)) : draft.out, move: lie ? draft.move.filter(id => id !== gardenId) : draft.move };
  }

  // ── the plan changed underneath ──
  const FIELDS = { bed: Object.values(ASPECTS).flatMap(a => a.bed), garden: Object.values(ASPECTS).flatMap(a => a.garden) };
  /** The record as the plan has it now, with only the fields the grower changed in the draft set to what the grower set. */
  function carry(was, mine, now, fields) {
    return withFields(now, mine, fields.filter(f => !alike(was[f], mine[f], f)));
  }
  /**
   * The draft carried onto the plan as it is now. Only what the grower changed is carried, field by field; all else is as the plan has it. A
   * garden moved as a whole on one side goes on being moved whatever was changed in it on the other. lost: [{ name, why: 'gone' }], what can no
   * longer stand because its garden or bed is no more.
   */
  function rebase(draft, now) {
    const { base, want } = draft, lost = [], gardens = list(now.gardens).slice(), beds = [], ids = new Set([...list(want.beds), ...list(now.beds)].map(b => b.id));
    const fieldsLie = ASPECTS.lie, rest = f => FIELDS.bed.filter(x => !f.includes(x)), motions = new Map();
    const touched = (a, b, gardenId) => {
      const x = bedsOf(a, gardenId), y = bedsOf(b, gardenId);
      return x.length !== y.length || x.some(o => !byId(y, o.id) || differs(o, byId(y, o.id), fieldsLie.bed)) || differs(byId(a.gardens, gardenId), byId(b.gardens, gardenId), fieldsLie.garden);
    };
    const onlyMoved = (a, b, gardenId) => {
      const x = bedsOf(a, gardenId), y = bedsOf(b, gardenId), go = x.length === y.length && motion(x, y), size = fieldsLie.bed.filter(f => f !== 'px' && f !== 'orient');
      if (!go || (Math.hypot(go.x, go.y) < HERE && Math.abs(go.by) < 0.02)) return null;   // its beds lie where they lay: what changed is its ground, a field like any other
      return !x.some(o => differs(o, byId(y, o.id), size)) && scaleOf(byId(a.gardens, gardenId)) === scaleOf(byId(b.gardens, gardenId)) ? go : null;
    };
    for (const g of list(want.gardens)) {
      const was = byId(base.gardens, g.id), i = gardens.findIndex(x => x.id === g.id);
      if (!was) {
        if (i < 0) gardens.push(g);
        continue;
      }
      if (i < 0) {
        const mine = bedsOf(want, g.id), changed = differs(was, g, FIELDS.garden) || mine.length !== bedsOf(base, g.id).length || mine.some(b => draft.out.includes(b.id) || !byId(base.beds, b.id) || differs(byId(base.beds, b.id), b, FIELDS.bed));
        if (changed) lost.push({ name: g.name, why: 'gone' });
        continue;
      }
      if (touched(base, want, g.id) && touched(base, now, g.id)) {
        const theirs = onlyMoved(base, now, g.id), mine = onlyMoved(base, want, g.id);
        if (theirs || mine) motions.set(g.id, { theirs, mine: theirs ? null : mine });
      }
      gardens[i] = carry(was, g, gardens[i], FIELDS.garden);
      // the ground one side gave a garden goes where the other side moved that garden
      const go = motions.get(g.id), moved = (ground, by) => ground && { ...ground, ...at(by.move(ground)) };
      if (go && go.theirs && !alike(was.ground, g.ground, 'ground')) gardens[i] = { ...gardens[i], ground: moved(g.ground, go.theirs) };
      if (go && go.mine && alike(moved(was.ground, go.mine), g.ground, 'ground')) gardens[i] = { ...gardens[i], ground: moved(byId(now.gardens, g.id).ground, go.mine) };
    }
    for (const id of ids) {
      const was = byId(base.beds, id), mine = byId(want.beds, id), theirs = byId(now.beds, id), any = mine || theirs, go = motions.get(any.gardenId);
      if (!gardens.some(g => g.id === any.gardenId)) {
        if (theirs) beds.push(theirs);
        continue;
      }
      if (was && (!theirs || (theirs.active === false && was.active !== false))) {   // taken out there: gone, or off the ground with the records of what grew in it
        if (theirs) beds.push(theirs);
        if (mine && (draft.out.includes(id) || differs(was, mine, FIELDS.bed))) lost.push({ name: `${(byId(gardens, any.gardenId) || {}).name} ${mine.bed}`, why: draft.out.includes(id) ? '' : 'gone' });
        continue;
      }
      if (!theirs) beds.push(go && go.theirs && mine.px ? { ...mine, px: go.theirs.move(mine.px) } : mine);
      else if (!was || !mine) beds.push(go && go.mine && theirs.px ? { ...theirs, px: go.mine.move(theirs.px) } : theirs);
      else if (go && go.theirs) beds.push(movedWith(carry(was, mine, theirs, FIELDS.bed), mine, go.theirs));
      else if (go) beds.push(movedWith(carry(was, mine, theirs, rest(fieldsLie.bed)), theirs, go.mine));
      else beds.push(carry(was, mine, theirs, FIELDS.bed));
    }
    const map = (want.map || {}).ftPerPx === (base.map || {}).ftPerPx ? now.map : { ...now.map, ftPerPx: want.map.ftPerPx };
    const settings = ((want.settings || {}).bedTopIn ?? null) === ((base.settings || {}).bedTopIn ?? null) ? now.settings : withFields(now.settings || {}, want.settings || {}, ['bedTopIn']);
    const stands = id => bedsOf(now, (byId(now.beds, id) || {}).gardenId).some(b => b.id === id);
    return { draft: { base: now, want: { ...now, gardens, beds, map, settings }, out: draft.out.filter(stands), move: draft.move.filter(id => byId(gardens, id)) }, lost: lost.filter(x => x.why) };
  }
  const at = ({ x, y, rot }) => ({ x, y, rot });
  const movedWith = (record, from, go) => (from.px ? { ...record, px: go.move(from.px) } : record);

  // ── the save ──
  /** The difference between two plans as the operations of one step. A record that reads the same is not part of it. */
  function step(base, plan) {
    const ops = [];
    for (const [kind, key] of [['garden', 'gardens'], ['bed', 'beds'], [undefined, 'plantings']]) {
      const was = new Map(list(base[key]).map(x => [x.id, x])), now = new Map(list(plan[key]).map(x => [x.id, x])), op = (before, after) => ops.push(kind ? { kind, before, after } : { before, after });
      if (base[key] === plan[key]) continue;
      for (const [id, x] of now) {
        const before = was.get(id) || null, after = settled(before, x);
        if (!before || !same(before, after)) op(before, after);
      }
      for (const [id, x] of was) if (!now.has(id)) op(x, null);
    }
    for (const kind of ['map', 'settings']) if (!same(base[kind] || {}, plan[kind] || {})) ops.push({ kind, before: base[kind] || {}, after: plan[kind] || {} });
    return ops;
  }
  return { ASPECTS, start, apply, takeOut, putBack, moveThem, settle, judge, lines, revert, rebase, step, shape, groundOf, clashes, places, motion, scaleOf, same };
});

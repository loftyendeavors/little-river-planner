/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Crates planted on one day: which plantings stand in the same crates, how the flowers share their squares, where each plant stands, and the
 * changes to the plan that a change of them makes. The Crates page (js/cratespage.js) asks; nothing here touches the page.
 *
 * A set is the crates of a group that are planted alike on one day: { id, bed, n, how, flowers, mix, seat, done, begun }.
 *   done, begun   all of its flowers are recorded as planted, or some of them
 *   flowers   [{ id, p, cropId, varietyId, per, each }], the tall one first. per: plants to a square of the net (js/net.js), null where the
 *             grower counts `each` plants a crate by hand; p: its planting, none for a flower that is not in the plan yet
 *             n: how many of the set's crates it stands in, all of them where it says none
 *   how       how the flowers share the squares, one of LRFNet.ARRANGE; '' for squares that were given out some other way
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = node ? factory(require('./engine.js'), require('./rails.js'), require('./net.js')) : factory(root.LRFEngine, root.LRFRails, root.LRFNet);
  if (node) module.exports = api;
  else root.LRFCrateJob = api;
})(typeof self !== 'undefined' ? self : this, function (E, Rails, Net) {
  'use strict';
  const APART = 2 / 12;   // feet between two crates of a row: every crate then holds as many plants, none near its side
  const alike = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const sizeOf = (eng, bed) => eng.ctDims(eng.ctOf(bed)).map(Net.inches);
  const boxOf = (eng, bed, n, seat) => {
    const [w, l] = sizeOf(eng, bed);
    return { w, l, n: Math.max(0, Math.round(n)), seat, layout: bed.potLayout };
  };
  /** The groups of crates a net can lie over: pots are round and a small tray holds no square. */
  const groupsOf = eng => eng.plan.beds.filter(b => {
    const g = eng.gardenOf(b);
    return b.active !== false && g && g.active !== false && eng.isCt(b) && eng.ctOf(b).shape !== 'round' && eng.capOf(b) >= 1 && Net.squares(boxOf(eng, b, 1)).list.length > 0;
  });
  /** How many lines of the net one crate has, across the way its row runs. */
  const linesOf = (eng, bed) => Math.max(0, ...Net.squares(boxOf(eng, bed, 1)).list.map(s => s.line)) + 1;

  /** The plantings of a group of crates by the day they go in: a Map of day → [{ p, r, bed }], the first day first. One planted a day early or late stays with its job. */
  function byDay(eng, bedId) {
    const days = new Map(), bed = groupsOf(eng).find(b => b.id === bedId);
    for (const p of bed ? eng.plantingsIn(bedId) : []) {
      const r = eng.calc(p);
      if (!r || !E.validDate(r.field) || eng.neverInGround(p, r)) continue;
      const day = E.d2s(E.validDate(r.planned) ? r.planned : r.field);
      if (!days.has(day)) days.set(day, []);
      days.get(day).push({ p, r, bed });
    }
    return new Map([...days].sort(([a], [b]) => a.localeCompare(b)));
  }

  /** How many plants a square a planting is counted by, or null where it is so many a crate by hand. The engine reads it the same way (underNet). */
  function perOf(eng, p) {
    const crops = Net.perOf(eng.crop(p.cropId).netPer);
    if (p.net && p.net.v === 1) return Net.perOf(p.net.per) || crops || 1;
    return +p.perC > 0 ? null : crops;
  }
  /** The squares a record names, without the mix and the count it is kept with. */
  const placeOf = net => ({ ...(net && net.lines ? { lines: net.lines } : {}), ...(net && net.turn ? { turn: net.turn } : {}) });
  /** Which arrangement the flowers' records come to, and the flowers in its order. */
  function howOf(flowers, lines) {
    if (flowers.length < 2) return { how: '', flowers };
    for (const how of Net.ARRANGE) {
      const places = Net.arrange(how, flowers.length, lines), left = [...flowers], order = [];
      for (const place of places || []) {
        const i = left.findIndex(f => alike(placeOf(f.p.net), placeOf(place)));
        if (i < 0) break;
        order.push(...left.splice(i, 1));
      }
      if (places && order.length === flowers.length) return { how, flowers: order };
    }
    return { how: '', flowers };
  }
  const planted = f => !!(f.p.done && f.p.done.field);
  /** The sets of one day, from byDay(): in the order the plan has them. */
  function sets(eng, list) {
    const out = new Map();
    for (const { p, r, bed } of list || []) {
      const mix = (p.net && p.net.v === 1 && p.net.mix) || '', id = `${bed.id}|${mix || p.id}`, had = out.get(id);
      const flower = { id: p.id, p, cropId: p.cropId, varietyId: p.varietyId || '', per: perOf(eng, p), each: +p.perC > 0 ? +p.perC : eng.ctOf(bed).plants || 1, n: Math.max(1, Math.round(r.len)) };
      if (had) {
        had.flowers.push(flower);
        had.n = Math.max(had.n, flower.n);
      } else out.set(id, { id, bed, mix, seat: Number.isInteger(p.seat) ? p.seat : undefined, n: flower.n, flowers: [flower] });
    }
    return [...out.values()].map(set => ({ ...set, ...howOf(set.flowers, linesOf(eng, set.bed)), done: set.flowers.every(planted), begun: set.flowers.some(planted) }));
  }

  // ── a change ──
  /** The plantings of other days that stand in the crates of a set: one of its flowers was put off, or follows another in the squares it left. */
  function beside(eng, set) {
    const mine = new Set(set ? set.flowers.map(f => f.id) : []), ids = new Set(set ? set.flowers.flatMap(f => (eng.sharedCrates(f.p) || { ids: [] }).ids) : []);
    return [...ids].filter(id => !mine.has(id)).map(id => eng.planting(id));
  }
  /** Those of beside() that share the crates of the set now and need crates of their own after a change: next is the plan with it, plantings the set's in it. */
  function parted(eng, next, was, plantings) {
    const long = (e, p) => ({ p, len: e.calc(p).len }), alone = (e, bed, list, q) => {
      const all = list.map(p => long(e, p)), own = long(e, q);
      return e.lengthTogether(bed, [...all, own]) > Math.max(e.lengthTogether(bed, all), own.len);
    };
    return beside(eng, was).filter(q => !alone(eng, was.bed, was.flowers.map(f => f.p), q) && alone(next, was.bed, plantings, q));
  }
  /** Whether crates of a flower outside the set are counted by the net only because the flower has no number: one said on the flower would count their plants anew. */
  const recounts = (eng, cropId, mine) => eng.plan.plantings.some(p => p.cropId === cropId && !mine.has(p.id) && !p.net && !(+p.perC > 0) && eng.isCt(eng.bedOf(p.bedId) || {}));
  const cropPer = (eng, f) => Net.perOf(eng.crop(f.cropId).netPer);
  /** A set as the page may ask for it: several flowers are always counted by the net, and an arrangement that has no room for so many gives way to one that has. */
  function sound(eng, set) {
    const many = set.flowers.length > 1, flowers = many ? set.flowers.map(f => (f.per ? f : { ...f, per: cropPer(eng, f) || 1 })) : set.flowers;
    const lines = linesOf(eng, set.bed), kept = !set.how && flowers.every(f => f.p && f.p.net && f.p.net.mix && f.p.net.mix === set.mix);
    const how = !many || kept ? '' : [set.how, 'middle', 'mixed'].find(x => x && Net.arrange(x, flowers.length, lines));
    return { ...set, flowers, how };
  }
  /** The plan without the plantings of a set, those taken into it from crates of their own too: what its crates can take is asked of this. */
  function without(eng, was, set, after) {
    const mine = new Map([...(was ? was.flowers : []), ...set.flowers].filter(f => f.p).map(f => [f.p.id, f.p]));
    return mine.size ? after([...mine.values()].map(p => ({ before: p, after: null }))) : eng;
  }
  /**
   * The changes that make the plan stand as the set asks. was: the set as the plan has it, none for a new one; bare: the plan as without() gives it.
   * How many plants stand in a square is said once for each flower: the first time it is asked it goes on the crop, and later only what differs from that on the planting.
   * Where the crop has other crates that no number was said for, it stays on the planting, so that those keep their plants.
   * Gives { ops: [{ kind?, before, after }], plantings, refused }: plantings are the flowers' as they would then be, refused says a flower that can't be planted there on that day.
   */
  function changes(eng, bare, was, set, day) {
    const { flowers, how, bed, n } = set, many = flowers.length > 1, places = many && how ? Net.arrange(how, flowers.length, linesOf(eng, bed)) : null, ops = [], plantings = [], said = new Map(), mine = new Set([...(was ? was.flowers : []), ...flowers].map(f => f.id));
    let refused = null;
    const drafts = flowers.map(f => {
      if (f.p) return f.p;
      const made = Rails.propose(bare, { cropId: f.cropId, ...(f.varietyId ? { varietyId: f.varietyId } : {}) }, { bedId: bed.id, date: E.s2d(day), noSwap: true });
      if (!made.p) refused = f;
      return made.p || null;
    });
    if (refused) return { ops: [], plantings: [], refused };
    const shares = many || beside(eng, was).length > 0, mix = shares ? set.mix || `mix-${drafts[0].id}` : '';
    flowers.forEach((f, i) => {
      const wide = f.n || n, next = { ...drafts[i], bedId: bed.id, ft: wide };
      if (set.seat === undefined) delete next.seat;
      else next.seat = set.seat;
      if (f.per) {
        const usual = said.get(f.cropId) || cropPer(eng, f);
        if (!usual && !recounts(eng, f.cropId, mine)) {
          said.set(f.cropId, f.per);
          const own = (eng.plan.crops || []).find(c => c.id === f.cropId) || null;
          ops.push({ kind: 'crop', before: own, after: { ...(own || { id: f.cropId }), netPer: f.per } });
        }
        delete next.perC;
        delete next.net;
        const per = (usual || !said.has(f.cropId)) && usual !== f.per ? { per: f.per } : {};
        if (shares) next.net = { v: 1, ...per, mix, ...(places ? places[i] : placeOf(f.p && f.p.net)) };
        else if (per.per) next.net = { v: 1, ...per };
      } else {
        delete next.net;
        if (!f.p || +f.p.perC > 0) next.perC = f.each;
      }
      const same = f.p && Math.round(eng.calc(f.p).len) === wide && alike({ ...next, ft: 0 }, { ...f.p, ft: 0 });
      if (same) plantings.push(f.p);
      else {
        plantings.push(next);
        ops.push({ before: f.p || null, after: next });
      }
    });
    for (const f of was ? was.flowers : []) if (!flowers.some(x => x.p && x.p.id === f.p.id)) ops.push({ before: f.p, after: null });
    return { ops, plantings, refused: null };
  }
  /** The most crates the set can stand in, by what else is in the group while its flowers are. */
  function most(bare, set, drafts) {
    let least = Math.floor(bare.capOf(set.bed));
    for (const p of drafts) {
      const r = bare.evaluate(p);
      if (r) least = Math.min(least, Math.floor(bare.roomFor(set.bed, bare.occupancyFrom(p, r), bare.occupancyThrough(p, r), p.id, null, 0, p) + 1e-9));
    }
    return Math.max(0, least);
  }

  /** How many crates these plantings are, [{ p, r }]: those that several flowers stand in together are counted once. What is not in crates counts nothing. */
  function together(eng, list) {
    const beds = new Map();
    for (const { p, r } of list) if (r && r.ct) beds.set(r.b.id, [...(beds.get(r.b.id) || []), { p, len: r.len || 0 }]);
    return [...beds].reduce((n, [id, there]) => n + eng.lengthTogether(eng.bedOf(id), there), 0);
  }

  // ── where the plants stand ──
  /** So many plants spread evenly over a crate, in inches from its corner: a crate that is counted by hand and has no net. */
  function spread(many, w, l) {
    const across = Math.max(1, Math.min(many, Math.round(Math.sqrt(many * w / l)))), down = Math.ceil(many / across);
    return Array.from({ length: many }, (_, i) => {
      const row = Math.floor(i / across), here = row === down - 1 ? many - row * across : across;
      return [w * (i % across + 0.5) / here, l * (row + 0.5) / down];
    });
  }
  /** The plants of one square, in inches from its middle. */
  function inSquare(per) {
    if (per <= 1) return [[0, 0]];
    const across = Math.ceil(per / 3) > 1 ? Math.ceil(Math.sqrt(per)) : 1, down = Math.ceil(per / across);
    return Array.from({ length: per }, (_, i) => [((i % across) + 0.5) * Net.SQUARE / across - Net.SQUARE / 2, (Math.floor(i / across) + 0.5) * Net.SQUARE / down - Net.SQUARE / 2]);
  }
  /**
   * The crates of a set with their plants, in inches from each crate's own corner: { w, l, gap, wide, at, runsOn, crates: [{ plants: [{ x, y, flower, square }], net }] }.
   * net: { x: [...], y: [...] }, where the strings of the net cross that crate and the gap beside it; none over crates counted by hand.
   */
  function drawing(eng, set) {
    const { bed } = set, [w, l] = sizeOf(eng, bed), all = Net.squares(boxOf(eng, bed, set.n, set.seat)), at = set.seat > 0 ? set.seat : 0, { gap, wide, shift: [sx, sy] } = all, runsOn = Net.standing(bed.potLayout, set.n + at).runsOn;
    const netted = set.flowers.some(f => f.per), places = set.how ? Net.arrange(set.how, set.flowers.length, linesOf(eng, bed)) : null;
    const strings = (shift, from, size) => {
      const out = [];
      for (let k = Math.ceil((from - gap / 2 - shift) / Net.SQUARE - 1e-6); shift + k * Net.SQUARE <= from + size + gap / 2 + 1e-6; k++) out.push(shift + k * Net.SQUARE - from);
      return out;
    };
    const corner = k => [((at + k) % wide) * (w + gap), runsOn ? Math.floor((at + k) / wide) * (l + gap) : 0];
    const crates = Array.from({ length: set.n }, (_, k) => {
      const [x, y] = corner(k);
      return { plants: [], net: netted ? { x: strings(sx, x, w), y: strings(sy, y, l) } : null };
    });
    set.flowers.forEach((f, flower) => {
      if (!f.per) {
        for (const c of crates.slice(0, f.n || set.n)) for (const [x, y] of spread(Math.max(0, Math.round(f.each)), w, l)) c.plants.push({ x, y, flower, square: null });
        return;
      }
      const net = places ? places[flower] : f.p && f.p.net;
      for (const s of Net.planted({ ...boxOf(eng, bed, f.n || set.n, set.seat), per: f.per, net })) {
        const [x, y] = corner(s.crate), mid = [sx + s.i * Net.SQUARE + Net.SQUARE / 2 - x, sy + s.j * Net.SQUARE + Net.SQUARE / 2 - y];
        for (const [dx, dy] of inSquare(f.per)) crates[s.crate].plants.push({ x: mid[0] + dx, y: mid[1] + dy, flower, square: [mid[0] - Net.SQUARE / 2, mid[1] - Net.SQUARE / 2] });
      }
    });
    return { w, l, gap, wide, at, runsOn, crates };
  }
  return { APART, groupsOf, linesOf, byDay, sets, beside, parted, sound, without, changes, most, drawing, together };
});

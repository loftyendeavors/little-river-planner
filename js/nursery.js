/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — the nursery: its benches, the room on each kind of bench, and what a season uses up.
 *
 * Benches are the plan's own records (`plan.nursery.spaces`, with the houses they stand in under `benchAreas`), so the
 * benches that came in with a backup are the ones edited here. Two things are added to a bench: a third kind,
 * `unheated`, and `holds`, the grower's own count of the trays a bench takes, which beats the estimate from its area.
 *
 * Nothing here touches the page or the plan: every edit takes a nursery record and returns a changed copy, or throws
 * an error in words. The season's figures are read from an engine.
 */
(function (root, factory) {
  const api = factory(typeof module === 'object' && module.exports ? require('./seedlib.js') : root.LRFSeedLib);
  if (typeof module === 'object' && module.exports) module.exports = api; else root.LRFNursery = api;
})(typeof self !== 'undefined' ? self : this, function (SL) {
  'use strict';
  const clone = x => JSON.parse(JSON.stringify(x));
  // In the order a seedling meets them.
  const KINDS = [['heated', 'Heated greenhouse'], ['unheated', 'Unheated greenhouse'], ['outside', 'Outside']];
  const KIND_IDS = KINDS.map(k => k[0]);
  const kindName = id => (KINDS.find(k => k[0] === id) || KINDS[0])[1];
  const STANDS = ['live', 'tray', 'rockwool', 'pot', 'crate'];
  const DRY_QT_PER_CUFT = 1728 / 67.200625;   // a US dry quart is 67.2 cubic inches

  // ───────────────────────────── the benches ─────────────────────────────
  const blank = () => ({ packing: 85, spaces: [], benchAreas: [] });
  const open = nursery => { const n = nursery && typeof nursery === 'object' ? clone(nursery) : blank(); if (!Array.isArray(n.spaces)) n.spaces = []; if (!Array.isArray(n.benchAreas)) n.benchAreas = []; return n; };
  const spacesOf = n => n.spaces.filter(x => x && typeof x === 'object');
  const kindOf = sp => (KIND_IDS.includes(sp.kind) ? sp.kind : 'heated');
  function feet(value, what) {
    const n = typeof value === 'string' && !value.trim() ? NaN : Number(value);
    if (!Number.isFinite(n) || n < 0.5 || n > 300) throw Error(`${what}: enter feet, from 0.5 to 300.`);
    return Math.round(n * 100) / 100;
  }
  /** The next free "Bench N". */
  function nextName(n) {
    const used = new Set(spacesOf(n).map(sp => String(sp.name || '').trim().toLowerCase()));
    for (let i = spacesOf(n).length + 1; ; i++) if (!used.has('bench ' + i)) return 'Bench ' + i;
  }
  /**
   * Add a bench. With nothing said it is a copy of the last one in size, kind and house, since benches come in runs;
   * the first bench of a plan is 3 × 6 ft under heat. options: { uid(), after?: bench id }.
   */
  function addBench(nursery, options) {
    const n = open(nursery), list = spacesOf(n), like = (options.after && list.find(sp => sp.id === options.after)) || list[list.length - 1] || null;
    const bench = { id: 'nursery-bench-' + options.uid(), name: nextName(n), w: like ? like.w : 3, l: like ? like.l : 6, kind: like ? kindOf(like) : 'heated', active: true, from: '', to: '' };
    if (like && like.benchLayout && like.benchLayout.areaId) bench.benchLayout = { areaId: like.benchLayout.areaId };
    const at = like ? n.spaces.indexOf(n.spaces.find(sp => sp && sp.id === like.id)) + 1 : n.spaces.length;
    n.spaces.splice(at, 0, bench);
    return { nursery: n, bench };
  }
  /**
   * Change a bench. change may hold name, kind, w, l (feet), holds (a whole number of trays, or '' for the estimate),
   * active, and areaId ('' for no house). What is not named stays as it is, and so does everything else on the record.
   */
  function setBench(nursery, id, change) {
    const n = open(nursery), sp = n.spaces.find(x => x && x.id === id);
    if (!sp) throw Error('That bench is no longer in the plan.');
    if ('name' in change) { const name = String(change.name || '').trim(); if (!name || name.length > 60) throw Error('Give the bench a name of 1 to 60 characters.'); sp.name = name; }
    if ('kind' in change) { if (!KIND_IDS.includes(change.kind)) throw Error('A bench is under heat, under cover without heat, or outside.'); sp.kind = change.kind; }
    if ('w' in change) sp.w = feet(change.w, 'Width');
    if ('l' in change) sp.l = feet(change.l, 'Length');
    if ('holds' in change) {
      if (change.holds == null || String(change.holds).trim() === '') delete sp.holds;
      else { const h = Number(change.holds); if (!Number.isInteger(h) || h < 0 || h > 5000) throw Error('Trays a bench holds: a whole number from 0 to 5,000, or nothing for the estimate.'); sp.holds = h; }
    }
    if ('active' in change) sp.active = !!change.active;
    if ('areaId' in change) {
      if (!change.areaId) { if (sp.benchLayout) { delete sp.benchLayout.areaId; if (!Object.keys(sp.benchLayout).length) delete sp.benchLayout; } }
      else { if (!n.benchAreas.some(a => a && a.id === change.areaId)) throw Error('That house is no longer in the plan.'); sp.benchLayout = { ...(sp.benchLayout || {}), areaId: change.areaId }; }
    }
    return n;
  }
  function removeBench(nursery, id) {
    const n = open(nursery), at = n.spaces.findIndex(x => x && x.id === id);
    if (at < 0) throw Error('That bench is no longer in the plan.');
    n.spaces.splice(at, 1);
    return n;
  }
  /** Move a bench up (-1) or down (+1) the list. The same record comes back when it is already at that end. */
  function moveBench(nursery, id, by) {
    const n = open(nursery), at = n.spaces.findIndex(x => x && x.id === id), to = at + (by < 0 ? -1 : 1);
    if (at < 0) throw Error('That bench is no longer in the plan.');
    if (to < 0 || to >= n.spaces.length) return n;
    [n.spaces[at], n.spaces[to]] = [n.spaces[to], n.spaces[at]];
    return n;
  }
  /** A house to stand benches in. A name already there is that house. */
  function addArea(nursery, name, uid) {
    const n = open(nursery), text = String(name || '').trim();
    if (!text || text.length > 60) throw Error('Give the house a name of 1 to 60 characters.');
    const have = n.benchAreas.find(a => a && String(a.name || '').trim().toLowerCase() === text.toLowerCase());
    if (have) return { nursery: n, id: have.id };
    const area = { id: 'bench-area-' + uid(), name: text };
    n.benchAreas.push(area);
    return { nursery: n, id: area.id };
  }
  /** The share of a bench that takes trays (30 to 100 %), and the days seedlings harden off before planting (0 to 21). */
  function setOptions(nursery, change) {
    const n = open(nursery);
    if ('packing' in change) { const p = Number(change.packing); if (!Number.isFinite(p) || p < 30 || p > 100) throw Error('The share of a bench that takes trays: 30 to 100 %.'); n.packing = Math.round(p); }
    if ('harden' in change) { const d = Number(change.harden); if (!Number.isInteger(d) || d < 0 || d > 21) throw Error('Days of hardening off: a whole number from 0 to 21.'); n.harden = d; }
    return n;
  }
  /**
   * A crop grown on without heat: between two days of the year (month and day; either may be left open) its plug trays and
   * pots stand on the unheated benches once they have had `after` days under heat to come up. One line a crop.
   */
  function setCool(nursery, cropId, change) {
    const n = open(nursery), list = Array.isArray(n.cool) ? n.cool.filter(x => x && x.cropId) : [], at = list.findIndex(x => x.cropId === cropId);
    if (!cropId) throw Error('Choose the crop to put on the unheated benches.');
    const rule = { cropId, from: '', to: '', after: 5, ...(at >= 0 ? list[at] : {}) };
    const md = (value, what) => { const text = String(value || '').trim(), m = /^(?:\d{4}-)?(\d{2})-(\d{2})$/.exec(text); if (!text) return ''; if (!m || +m[1] < 1 || +m[1] > 12 || +m[2] < 1 || +m[2] > new Date(2028, +m[1], 0).getDate()) throw Error(`${what}: choose a day of the year, or leave it open.`); return `${m[1]}-${m[2]}`; };
    if ('from' in change) rule.from = md(change.from, 'From');
    if ('to' in change) rule.to = md(change.to, 'Through');
    if ('after' in change) { const d = typeof change.after === 'string' && !change.after.trim() ? NaN : Number(change.after); if (!Number.isInteger(d) || d < 0 || d > 60) throw Error('Days under heat first: a whole number from 0 to 60.'); rule.after = d; }
    if (at >= 0) list[at] = rule; else list.push(rule);
    n.cool = list;
    return n;
  }
  function removeCool(nursery, cropId) {
    const n = open(nursery), list = (Array.isArray(n.cool) ? n.cool : []).filter(x => x && x.cropId && x.cropId !== cropId);
    if (list.length) n.cool = list; else delete n.cool;
    return n;
  }
  /** Names more than one bench in use goes by: two benches called the same cannot be told apart on a list. */
  function sharedNames(benches) {
    const seen = new Map();
    for (const b of benches) { const k = String(b.name).trim().toLowerCase(); seen.set(k, (seen.get(k) || 0) + 1); }
    return new Set([...seen].filter(([, n]) => n > 1).map(([k]) => k));
  }
  /** Tray spaces by kind of bench, counting the benches in use. */
  function roomOf(benches) {
    const room = { heated: 0, unheated: 0, outside: 0 };
    for (const b of benches) if (b.active) room[b.kind] += b.cap;
    return room;
  }

  // ───────────────────────────── the season on the benches ─────────────────────────────
  const iso = d => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
  const plus = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const mondayOf = d => iso(plus(d, -((d.getDay() + 6) % 7)));
  const whole = n => Math.ceil(n - 1e-9);
  /**
   * A plan year on the benches, day by day and summed by week (Monday).
   *   weeks      every week from the first with anything under cover to the last: { week, row, pools }.
   *              row is the engine's bench day at the week's fullest; pools[kind] is that kind of bench at its own fullest day.
   *   pools      for each kind of bench: its room, its fullest day, the weeks it is over, and whether it is used at all.
   *   hardening  the most hardening off on one day, and the most of it left under heat for want of room elsewhere.
   *   cool       the most standing on the unheated benches by a crop's rule on one day.
   * Then the trays themselves, as before: the most of each kind of plug tray on one day, carriers, live trays.
   */
  function season(eng, year) {
    const weeks = new Map(), plugMost = new Map(), flats = { carriers: 0, carriersOn: null, live: 0, liveOn: null };
    let floorMost = 0, floorUntil = null;
    const hardening = { most: 0, on: null, inside: 0, insideOn: null }, cool = { most: 0, on: null };
    for (let date = new Date(year, 0, 1), i = 0; i < 366 && date.getFullYear() === year; i++, date = plus(date, 1)) {
      const row = eng.benchDay(date);
      if (row.floorCrates > floorMost) floorMost = row.floorCrates;
      if (row.floorCrates) floorUntil = plus(date, 1);
      if (!row.total) continue;
      const use = eng.traysOn(date);
      for (const t of use.plug) { const was = plugMost.get(t.id); if (!was || t.n > was.n) plugMost.set(t.id, { ...t, on: new Date(date) }); }
      if (use.carriers > flats.carriers) { flats.carriers = use.carriers; flats.carriersOn = new Date(date); }
      if (use.live > flats.live) { flats.live = use.live; flats.liveOn = new Date(date); }
      if (row.harden > hardening.most) { hardening.most = row.harden; hardening.on = new Date(date); }
      const inside = row.hardenIn;
      if (row.cool > cool.most) { cool.most = row.cool; cool.on = new Date(date); }
      if (inside > hardening.inside + 1e-9) { hardening.inside = inside; hardening.insideOn = new Date(date); }
      const key = mondayOf(date), week = weeks.get(key) || { row: null, livePeak: 0, pools: {} };
      if (!week.row || row.total > week.row.total) week.row = row;
      week.livePeak = Math.max(week.livePeak, row.live);
      for (const k of KIND_IDS) { const p = row.pools[k], was = week.pools[k]; if (!was || p.used - p.cap > was.used - was.cap || (p.used - p.cap === was.used - was.cap && p.used > was.used)) week.pools[k] = { ...p, date: new Date(date), harden: row.harden }; }
      weeks.set(key, week);
    }
    for (const week of weeks.values()) week.row.livePeak = week.livePeak;
    const keys = [...weeks.keys()].sort(), list = [];
    if (keys.length) for (let w = keys[0]; w <= keys[keys.length - 1]; w = iso(plus(new Date(+w.slice(0, 4), +w.slice(5, 7) - 1, +w.slice(8, 10)), 7))) list.push({ week: w, row: weeks.has(w) ? weeks.get(w).row : null, pools: weeks.has(w) ? weeks.get(w).pools : null });
    const benches = eng.benchList(), room = roomOf(benches), pools = {};
    for (const k of KIND_IDS) {
      const mine = list.filter(w => w.pools && (w.pools[k].used > 1e-9)), tightest = list.reduce((a, w) => !w.pools ? a : !a || w.pools[k].used - w.pools[k].cap > a.used - a.cap ? w.pools[k] : a, null);
      pools[k] = { kind: k, name: kindName(k), cap: room[k], benches: benches.filter(b => b.active && b.kind === k).length, used: mine.length > 0, tightest: tightest && (tightest.used > 1e-9 || room[k]) ? tightest : null,
        over: list.filter(w => w.pools && w.pools[k].cap > 0 && w.pools[k].over > 0.05), stands: STANDS.filter(s => mine.some(w => w.pools[k][s] > 1e-9)) };
    }
    const sold = eng.benchItems().filter(it => it.kind === 'live' && it.r.first.getFullYear() === year).reduce((n, it) => n + it.n, 0);
    return { year, weeks: list, pools, room, benches, hardening, cool, hardenDays: eng.hardenDays(), cap: room.heated,
      // the kinds of bench worth drawing: those with room, and the heated ones whenever anything stands under cover
      shown: KIND_IDS.filter(k => room[k] > 0 || pools[k].used || (k === 'heated' && list.length > 0)),
      tightest: pools.heated.tightest, over: room.heated ? pools.heated.over : [],
      plugMost: [...plugMost.values()].sort((a, b) => b.n - a.n), flats: { ...flats, sold }, onBenches: eng.cratesOnBenches, floorMost, floorUntil };
  }

  // ───────────────────────────── what the season uses ─────────────────────────────
  const BAG_CUFT = 2.8;                        // potting mix is bought by the bag: 2.8 cubic feet, loose fill
  const BAG_NAME = 'Sunshine Mix #5';
  const CASES = { tray: 50, rockwool: 30 };    // plug trays come 50 to a case, rockwool sheets 30
  const POCKETS = [15, 10];                    // pots a carrying tray can be said to hold
  const CRATE_FILL_FT = 0.5;                   // a crate filled to grow a crop: about 6 inches of mix
  // Cubic feet of mix one of them takes: round figures to start from, each of which can be typed over.
  const MIX_EACH = { 'tray-50': 0.2, 'tray-72': 0.15, 'tray-128': 0.11, 'tray-200': 0.1, open: 0.15, 'live-unsaid': 0.15, 'pot-4': 0.015, 'pot-4.5': 0.02 };
  const sig2 = n => { if (!(n > 0)) return null; const p = Math.pow(10, Math.max(0, Math.floor(Math.log10(n)) - 1)); return Math.round(n / p) * p; };
  /** The grower's own figure of cubic feet of mix one of them takes (`plan.lrfNext.supplies`), or null. One typed in quarts in an earlier build is read as the quarts it was. */
  function ownMix(own, id) {
    const cuft = (own && own.cuft) || {}, quarts = (own && own.mix) || {};
    return cuft[id] != null && Number(cuft[id]) >= 0 ? Number(cuft[id]) : Number(quarts[id]) > 0 ? Math.round(Number(quarts[id]) / DRY_QT_PER_CUFT * 1000) / 1000 : null;
  }
  /** Cubic feet of mix one of them takes: the grower's figure, or the round one; null when there is neither. */
  const mixEach = (own, id) => { const mine = ownMix(own, id); return mine != null ? mine : MIX_EACH[id] != null ? MIX_EACH[id] : null; };
  /** The most of something in use on one day, from spans { from, to (the first day it is free again), n }. */
  function mostAtOnce(spans, count = x => x.n) {
    let most = 0, on = null;
    for (const s of spans) { const n = spans.reduce((sum, x) => sum + (x.from <= s.from && s.from < x.to ? count(x) : 0), 0); if (n > most) { most = n; on = new Date(s.from); } }
    return { most, on };
  }
  const ASSUMED_POCKETS = 10;                  // pots a carrying tray holds until the grower says: the same count on the benches (js/engine.js potsPerCarrier) and in Supplies
  /**
   * What Supplies goes by on a farm that has answered it in an earlier build and not chosen since: the size typed there, or 15, which is what a
   * count of trays on hand was read as holding. Null on any other farm. It stands until the grower chooses, so no count on a shelf changes its meaning.
   */
  function heldPockets(own) {
    if (own && POCKETS.includes(+own.pockets)) return +own.pockets;
    const have = own && own.have, size = own && POCKETS.includes(own.legacyCarrierSize) ? own.legacyCarrierSize : null;
    if (!have) return null;
    return have.carrier != null ? size || 15 : size && have['carrier-' + size] != null ? size : null;   // a count put right since stands under its size
  }
  /**
   * A count of trays from before a size was chosen has no size in its key: the size it was counted as is kept beside it. With nothing counted
   * no size is kept, so a count that arrives later from a device on an earlier build is still read as that build's 15.
   */
  function identifyCarriers(own) {
    const size = own && POCKETS.includes(own.legacyCarrierSize) ? own.legacyCarrierSize : heldPockets(own);
    return size ? { ...own, legacyCarrierSize: size } : { ...own };
  }
  /** Physical carrying trays occupied by each potting lot in the supplied set of bench spans. */
  function carrierLots(eng, items, capacity = eng.potsPerCarrier) {
    const groups = new Map();
    for (const it of items) {
      const r = it.r, c = r.c;
      if (it.kind !== 'prop' || r.tw || (c.prop !== 'pot' && c.prop !== 'potup')) continue;
      const from = c.prop === 'pot' ? it.from : eng.potUpDate(r);
      const recorded = c.prop === 'pot' ? !!(it.p.done && it.p.done.sow) : !!(it.p.done && it.p.done.potup);
      if (!from || (from >= it.to && !recorded)) continue;
      const to = it.to > from ? it.to : plus(from, 1);
      const plan = r.sowing, per = capacity(c), key = JSON.stringify([plan && plan.batchId || it.p.id, per]);
      const n = plan && plan.potUpCells != null ? plan.potUpCells : r.cells;
      let group = groups.get(key);
      if (!group) {
        group = { per, cropId: c.id, spans: [] };
        groups.set(key, group);
      }
      group.spans.push({ from, to, n });
    }
    const out = [];
    for (const group of groups.values()) {
      const spans = group.spans;
      const sameSpan = spans.every(s => +s.from === +spans[0].from && +s.to === +spans[0].to);
      if (sameSpan) {
        out.push({ from: spans[0].from, to: spans[0].to, n: spans.reduce((sum, s) => sum + s.n, 0), per: group.per, cropId: group.cropId });
        continue;
      }
      const cuts = [...new Set(spans.flatMap(s => [+s.from, +s.to]))].sort((a, b) => a - b);
      for (let i = 0; i < cuts.length - 1; i++) {
        const a = cuts[i], b = cuts[i + 1];
        const n = spans.reduce((sum, s) => sum + (+s.from <= a && b <= +s.to ? s.n : 0), 0);
        if (n > 0) out.push({ from: new Date(a), to: new Date(b), n, per: group.per, cropId: group.cropId });
      }
    }
    return out;
  }
  /**
   * Trays, rockwool, pots, carrying trays, crates and potting mix for the plantings of a plan year, less what is on the shelf.
   * own: the grower's figures (`plan.lrfNext.supplies`): { have: { id: count, bags }, cuft: { id: cubic feet of mix one takes }, pockets: 10 }.
   * Each row: { id, name, need, how: [words], have, buy, pack, fills, mixEach, mixOwn, mixDefault, perBag, mixCuFt }, and for a carrying tray
   * pockets (pots it holds), assumed (nobody has said how many) and benches ({ per, n }: the benches' own count, where it goes by another size).
   * Nothing comes back unless it is said to: plug trays, live trays, rockwool, pots and mix are counted over the season;
   * carrying trays, the open trays under rockwool and crates come back, and are counted at the most in use on one day.
   * Mix is in cubic feet and bags. A figure of the grower's beats the round one; one typed in quarts in an earlier build is read as the quarts it was.
   * `figures` is the season() of the same engine and year, when the caller already has it.
   */
  function supplies(eng, year, own, figures) {
    const fig = figures || season(eng, year), have = { ...(own && own.have) }, text = String(year);
    const reuseTrays = !!(own && own.reuseTrays === true);
    const bagCuFt = own && +own.bagCuFt > 0 ? +own.bagCuFt : BAG_CUFT;
    const bagName = own && String(own.bagName || '').trim() ? String(own.bagName).trim() : BAG_NAME;
    const held = heldPockets(own), pockets = eng.carrierSize(null, own) || held || ASSUMED_POCKETS;
    const lots = new Map(), pots = new Map(), potSpans = new Map(), pottedItems = [], plug = new Map(), liveCells = new Map(), crates = new Map();
    let liveOpen = 0, liveUnsaid = 0, sheets = 0, woolCells = 0;
    const trayRow = (cells, name) => { const id = 'tray-' + cells; if (!plug.has(id)) plug.set(id, { id, cells, name: name || `${cells}-cell plug tray`, filled: 0, sold: 0, spans: [] }); return plug.get(id); };
    // what a job used stays used: a planting marked failed on the day its sowing was recorded has no bench time left, but its
    // sowing took its tray and mix, so it is counted with no days on the bench
    const items = eng.benchItems().slice(), propped = new Set(items.filter(it => it.kind === 'prop').map(it => it.p));
    for (const p of (eng.plan.plantings || [])) {
      const lost = eng.failedOn && eng.failedOn(p);
      if (!lost || propped.has(p) || !(p.done && p.done.sow)) continue;
      const r = eng.calc(p);
      if (r && r.sow && r.cells && lost <= r.sow && !eng.offGround(p, r)) items.push({ p, r, kind: 'prop', from: r.sow, to: r.sow });
    }
    // the plantings Tasks lists for the year (js/seedlib.js onTasks): its own and its season's, a December tray batch for January among them
    const listed = (p, r) => SL ? SL.onTasks(eng, p, year, r) : String(p.date).slice(0, 4) === text;
    for (const it of items) {
      if (!listed(it.p, it.r)) continue;
      const r = it.r, c = r.c;
      if (it.kind === 'live') {
        const how = eng.liveSow(c);
        if (how.how === 'cells' && how.cells > 0) liveCells.set(how.cells, (liveCells.get(how.cells) || 0) + it.n); else if (how.how === 'cells') liveUnsaid += it.n; else liveOpen += it.n;
        continue;
      }
      if (it.kind !== 'prop') continue;
      // a potting-up planting marked failed before its pot-up day was never potted: no pots, no potting mix
      const plan = r.sowing, lostFirst = c.prop === 'potup' && eng.failedOn && eng.failedOn(it.p) && !(eng.potUpDate(r) && (eng.potUpDate(r) < it.to || (it.p.done && it.p.done.potup)));
      const potted = !r.tw && (c.prop === 'pot' || (c.prop === 'potup' && !lostFirst));
      if (potted) {
        const size = +c.potSize > 0 ? +c.potSize : 4.5, n = plan && plan.potUpCells != null ? plan.potUpCells : r.cells;
        pots.set(size, (pots.get(size) || 0) + n);
        const pFrom = c.prop === 'pot' ? it.from : (eng.potUpDate(r) || it.from), pTo = it.to > pFrom ? it.to : plus(pFrom, 1);
        if (!potSpans.has(size)) potSpans.set(size, []);
        potSpans.get(size).push({ from: pFrom, to: pTo, n });
        pottedItems.push(it);
      }
      if (!r.tw && c.prop === 'pot') continue;   // sown straight into pots: no tray
      const u = eng.propOf(r, r.sow);
      if (!u || u.kind === 'pot') continue;
      const potUp = !r.tw && c.prop === 'potup' ? eng.potUpDate(r) : null;
      const trayTo = potUp && potUp < it.to ? potUp : it.to;
      const end = trayTo > it.from ? trayTo : plus(it.from, 1);
      const tray = plan && plan.tray, key = plan && plan.trayGroup ? plan.trayGroup : plan && plan.batchId ? plan.batchId : it.p.id;
      const cells = tray ? tray.cells : (+c.tray > 0 ? +c.tray : 72);
      const lot = lots.get(key) || { n: 0, wool: u.kind === 'rockwool', cells, name: tray ? tray.name : null, from: it.from, to: end };
      lot.n += u.n;
      if (it.from < lot.from) lot.from = it.from;
      if (end > lot.to) lot.to = end;
      lots.set(key, lot);
    }
    // crates filled this year: every planting in a crate takes fresh mix, and crates several flowers stand in are filled once for them all. Round pots that stand outside are not nursery work and are left out.
    const mixes = new Map();
    for (const p of (eng.plan.plantings || [])) {
      const r = eng.calc(p);
      if (!r || !listed(p, r)) continue;
      if (!r.ct || !(r.len > 0) || eng.offGround(p, r)) continue;
      const t = eng.ctOf(r.b);
      if (!t || t.shape === 'round') continue;
      const [w, l] = eng.ctDims(t), id = 'crate-' + (t.id || 'crate'), row = crates.get(id) || { id, name: t.name || 'Crate', ft2: w * l, filled: 0, plantings: 0, spans: [] };
      // a crate planting marked failed before it went into its crate never filled one; one that failed in it leaves it that day
      const lost = eng.failedOn && eng.failedOn(p);
      if (lost && lost <= r.field && !(p.done && p.done.field)) continue;   // one recorded in its crate that day filled it
      const last = r.out && r.out > r.field ? (r.last && r.last > r.out ? r.last : r.out) : (r.last && r.last > r.field ? r.last : r.field), to = plus(last, 1);
      const till = lost && lost < to ? lost : to, mix = eng.sharedCrates ? eng.sharedCrates(p) : null, key = mix || p;
      row.plantings += 1;
      crates.set(id, row);
      if (!mixes.has(key)) mixes.set(key, { b: r.b, row, list: [] });
      mixes.get(key).list.push({ p, from: r.field, to: till, len: r.len });
    }
    // crates that several flowers share are filled once, and are in use from the first of them that goes in until the last is out
    for (const { b, row, list } of mixes.values()) {
      const spans = list.length > 1 ? eng.cratesInUse(b, list) : list.map(({ from, to, len }) => ({ from, to, n: len }));
      row.filled += Math.max(0, ...spans.map(x => x.n));
      row.spans.push(...spans);
    }
    for (const lot of lots.values()) { const n = whole(lot.n); if (lot.wool) { sheets += n; woolCells = lot.cells; } else { const tr = trayRow(lot.cells, lot.name); tr.filled += n; tr.spans.push({ from: lot.from, to: lot.to, n }); } }
    for (const [cells, n] of liveCells) trayRow(cells).sold += n;
    const rows = [];
    const row = (id, name, need, how, fills, extra = {}) => {
      const h = Number(have[id]) > 0 ? Math.floor(Number(have[id])) : 0, buy = Math.max(0, need - h);
      const mine = ownMix(own, id);
      const round = extra.mixDefault != null ? extra.mixDefault : MIX_EACH[id] != null ? MIX_EACH[id] : null, each = fills > 0 ? (mine != null ? mine : round) : null;
      const size = extra.pack || null;
      rows.push({ id, name, need, how: how.filter(Boolean), have: h, buy, pack: size && buy > 0 ? { size, n: Math.ceil(buy / size) } : null, fills, crates: !!extra.crates, pockets: extra.pockets || null, assumed: !!extra.assumed, benches: extra.benches || null,
        mixEach: each, mixOwn: fills > 0 && mine != null, mixDefault: fills > 0 ? round : null, perBag: each > 0 ? sig2(bagCuFt / each) : null, mixCuFt: each == null ? null : fills * each });
    };
    // a plug tray is used once by default, or counted at peak concurrent use when reuseTrays is enabled (mix still counts every fill)
    for (const t of [...plug.values()].sort((a, b) => (a.cells || 0) - (b.cells || 0))) {
      if (reuseTrays) {
        const at = mostAtOnce(t.spans);
        row(t.id, t.name, at.most + t.sold, [
          t.filled ? { n: t.filled, text: 'filled over the season (reused after washing)' } : null,
          at.most ? { n: at.most, text: 'in use at once, at the most', on: at.on, aside: true } : null,
          t.sold ? { n: t.sold, text: 'go out as live trays' } : null
        ], t.filled + t.sold, { pack: CASES.tray });
      } else {
        row(t.id, t.name, t.filled + t.sold, [t.filled ? { n: t.filled, text: 'filled over the season, and thrown out after' } : null, t.sold ? { n: t.sold, text: 'go out as live trays' } : null], t.filled + t.sold, { pack: CASES.tray });
      }
    }
    if (fig.flats.carriers) row('open-holes', 'Open 10 × 20 tray, with holes', fig.flats.carriers, [{ n: fig.flats.carriers, text: 'in use at once, at the most', on: fig.flats.carriersOn }, { n: 1, text: 'under each rockwool sheet', aside: true }], 0);
    if (liveOpen) row('open', 'Open 10 × 20 tray', liveOpen, [{ n: liveOpen, text: 'go out as live trays' }], liveOpen);
    // sown in cells, but how many cells a tray is not said yet: the kind of tray is not known
    if (liveUnsaid) row('live-unsaid', 'Celled tray, cells a tray not set', liveUnsaid, [{ n: liveUnsaid, text: 'go out as live trays; set the cells a tray under Live trays, in the Sown column' }], liveUnsaid);
    if (sheets) row('rockwool', `Rockwool sheet${woolCells ? `, ${woolCells} cells` : ''}`, sheets, [{ n: sheets, text: 'sown over the season' }], 0, { pack: CASES.rockwool });
    for (const [size, n] of [...pots].sort((a, b) => a[0] - b[0])) {
      if (reuseTrays) {
        const at = mostAtOnce(potSpans.get(size) || []), peak = whole(at.most);
        row('pot-' + size, `${size} in pot`, peak, [{ n: whole(n), text: 'filled over the season (reused)' }, { n: peak, text: 'in use at once, at the most', on: at.on, aside: true }], whole(n));
      } else {
        row('pot-' + size, `${size} in pot`, whole(n), [{ n: whole(n), text: 'filled over the season' }], whole(n));
      }
    }
    // one size for a crop here and on the benches: its own, the farm's, else the one assumed. A farm that counted its trays by another size keeps it until it chooses, and both counts are said
    const unsaid = c => !eng.carrierSize(c, own), capacity = c => (unsaid(c) && held) || eng.potsPerCarrier(c), potLots = carrierLots(eng, pottedItems, capacity);
    const onShelf = Object.keys(have).map(id => +(/^carrier-(\d+)$/.exec(id) || [])[1]).filter(per => per > 0 && +have['carrier-' + per] > 0);
    const plain = held || ASSUMED_POCKETS, sizes = [...new Set([...POCKETS, ...potLots.map(lot => lot.per), ...onShelf])].sort((x, y) => y - x);
    const sizedCarriers = !!(own && own.legacyCarrierSize) || !!eng.carrierSize(null, own) || eng.crops().some(c => POCKETS.includes(c.carrierSize)) || potLots.some(lot => lot.per !== plain) || onShelf.length > 0;
    const stockKey = 'carrier-' + (own && own.legacyCarrierSize || plain);
    if (sizedCarriers && have[stockKey] == null) have[stockKey] = have.carrier;
    const carriersOf = (list, per) => mostAtOnce(list.filter(lot => lot.per === per), lot => Math.ceil(lot.n / per - 1e-9));
    const benchLots = held ? carrierLots(eng, pottedItems.filter(it => unsaid(it.r.c) && eng.potsPerCarrier(it.r.c) !== held)) : [];
    for (const per of sizes) {
      const id = sizedCarriers ? 'carrier-' + per : 'carrier', at = carriersOf(potLots, per), assumed = potLots.some(lot => lot.per === per && unsaid(eng.crop(lot.cropId)));
      const other = per === held && benchLots.length ? benchLots[0].per : 0;
      if (at.most || (sizedCarriers && +have[id] > 0)) row(id, sizedCarriers ? `${per}-pot carrying tray` : 'Carrying tray for pots', at.most, [{ n: at.most, text: 'in use at once, at the most', on: at.on }], 0, { pockets: per, assumed, benches: other ? { per: other, n: carriersOf(benchLots, other).most } : null });
    }
    for (const c of [...crates.values()].sort((a, b) => a.name.localeCompare(b.name))) {
      const at = mostAtOnce(c.spans), round = Math.max(0.05, Math.round(c.ft2 * CRATE_FILL_FT * 20) / 20);
      row(c.id, c.name, at.most, [{ n: c.filled, text: `filled over the season, in ${c.plantings} ${c.plantings === 1 ? 'planting' : 'plantings'}` }, { n: at.most, text: 'in use at once, at the most', on: at.on, aside: true }], c.filled, { mixDefault: round, crates: true });
    }
    // potting mix, in cubic feet and bags: whatever takes mix and has a figure; anything without one is named, never guessed
    const takes = rows.filter(r => r.fills > 0);
    const counted = takes.filter(r => r.mixEach != null);
    const need = counted.reduce((n, r) => n + r.mixCuFt, 0);
    const bags = Math.ceil(need / bagCuFt - 1e-9) || 0;
    const hasMixCuFt = have.mixCuFt != null && Number.isFinite(Number(have.mixCuFt));
    const haveCuFt = hasMixCuFt ? Math.max(0, Number(have.mixCuFt))
      : Number(have.bags) > 0 ? Number(have.bags) * bagCuFt
      : Number(have.mix) > 0 ? Number(have.mix) / DRY_QT_PER_CUFT
      : 0;
    const haveBags = haveCuFt > 0 ? Math.round(haveCuFt / bagCuFt * 100) / 100 : 0;
    const left = Math.max(0, need - haveCuFt);
    const buy = counted.length ? (Math.ceil(left / bagCuFt - 1e-9) || 0) : 0;
    const inCrates = counted.filter(r => r.crates);
    const bagOwn = !!(own && +own.bagCuFt > 0);
    const productOwn = !!(own && String(own.bagName || '').trim());
    const mixRow = { id: 'mix', name: 'Potting mix', unit: 'cu ft', need, bag: bagCuFt, ...(bagOwn ? { bagOwn: true } : {}), product: bagName, ...(productOwn ? { productOwn: true } : {}), bags, have: haveBags, ...(haveCuFt > 0 ? { haveCuFt } : {}), buy, counted: counted.length, of: takes.length,
      own: counted.filter(r => r.mixOwn).length, missing: takes.filter(r => r.mixEach == null).map(r => r.name), crates: { n: inCrates.reduce((n, r) => n + r.fills, 0), cuFt: inCrates.reduce((n, r) => n + r.mixCuFt, 0) } };
    return { year, rows, mix: mixRow, pockets, sheets, liveOpen, liveUnsaid, liveCells: [...liveCells], ...(reuseTrays ? { reuseTrays: true } : {}), any: rows.length > 0 };
  }
  /**
   * One figure of the grower's supplies record, set or (with nothing) cleared; an empty record is no record.
   * kind: 'have' (a count on the shelf; for id 'mix', bags stored as cubic feet in have.mixCuFt), 'mix' (cubic feet of mix one takes; 0 says it takes none, nothing goes back to the round figure),
   * 'pockets' (pots a carrying tray holds), 'reuseTrays' (bool), 'bagCuFt' (cubic feet per bag/bale), 'bagName' (mix name).
   * A figure kept in quarts or legacy bag counts by an earlier build is let go when its place is typed in again.
   */
  function setSupply(own, kind, id, value) {
    const next = own && typeof own === 'object' ? clone(own) : {};
    if (!['have', 'mix', 'pockets', 'reuseTrays', 'bagCuFt', 'bagName'].includes(kind)) throw Error('A supply has an amount on hand and, where it takes mix, the mix one takes.');
    const text = value == null ? '' : String(value).trim(), n = Number(text);
    const drop = (group, key) => { if (!next[group]) return; delete next[group][key]; if (!Object.keys(next[group]).length) delete next[group]; };
    const put = (group, key, v) => { next[group] = { ...(next[group] || {}), [key]: v }; };
    if (kind === 'reuseTrays') {
      if (value) next.reuseTrays = true; else delete next.reuseTrays;
    } else if (kind === 'bagCuFt') {
      const oldBag = +next.bagCuFt > 0 ? +next.bagCuFt : BAG_CUFT;
      let newBag = BAG_CUFT;
      if (text === '') {
        delete next.bagCuFt;
      } else {
        if (!Number.isFinite(n) || n < 0.1 || n > 100) throw Error('Potting mix bag size: cubic feet from 0.1 to 100, or empty for 2.8.');
        newBag = Math.round(n * 100) / 100;
        next.bagCuFt = newBag;
      }
      if (newBag !== oldBag && next.have && next.have.mixCuFt == null && Number(next.have.bags) > 0) {
        const cuft = Math.round(Number(next.have.bags) * oldBag * 100) / 100;
        drop('have', 'bags');
        if (cuft > 0) put('have', 'mixCuFt', cuft);
      }
    } else if (kind === 'bagName') {
      if (text === '') delete next.bagName;
      else {
        if (text.length > 80) throw Error('Potting mix name: up to 80 characters.');
        next.bagName = text;
      }
    } else if (kind === 'pockets') {
      if (text !== '' && !POCKETS.includes(n)) throw Error(`A carrying tray holds ${POCKETS.slice().sort((a, b) => a - b).join(' or ')} pots.`);
      if (text === '') delete next.carrierSize; else Object.assign(next, identifyCarriers(next), { carrierSize: n });
    } else if (kind === 'mix') {
      if (text !== '' && (!Number.isFinite(n) || n < 0 || n > 1000)) throw Error('Mix one takes: cubic feet, 0 or more.');
      drop('mix', id);
      if (text === '') drop('cuft', id); else put('cuft', id, Math.round(n * 1000) / 1000);
    } else {
      const bags = id === 'mix';
      if (text !== '' && (!Number.isFinite(n) || n < 0 || n > 1e6 || (!bags && !Number.isInteger(n)))) throw Error(bags ? 'On hand: bags, 0 or more.' : 'On hand: a whole number, 0 or more.');
      if (bags) {
        drop('have', 'mix');
        drop('have', 'bags');
        const bagCuFt = +next.bagCuFt > 0 ? +next.bagCuFt : BAG_CUFT;
        const cuft = text === '' || n === 0 ? 0 : Math.round(n * bagCuFt * 100) / 100;
        if (cuft > 0) put('have', 'mixCuFt', cuft); else drop('have', 'mixCuFt');
      } else {
        // a size an earlier build kept beside no count describes nothing: the first count typed under a size must not make it say how the farm counts
        if (/^carrier-/.test(id) && !heldPockets(next)) delete next.legacyCarrierSize;
        // After a sized row is edited its canonical count replaces the legacy count for that physical size.
        if (next.legacyCarrierSize && id === 'carrier-' + next.legacyCarrierSize) drop('have', 'carrier');
        // trays counted while no size is chosen are of the size the page counts by, and stay of it whatever is chosen later
        if (id === 'carrier' && text !== '' && n > 0 && !next.legacyCarrierSize && !heldPockets(next)) next.legacyCarrierSize = ASSUMED_POCKETS;
        if (text === '' || n === 0) drop('have', id); else put('have', id, Math.round(n * 100) / 100);
      }
    }
    return Object.keys(next).length ? next : null;
  }

  // ───────────────────────────── the benches on one day ─────────────────────────────
  const TRAY_W = 10 / 12;   // one 10 × 20 tray, in feet
  /**
   * How the tray spaces a bench holds lie on it, for drawing: `along` columns down its length, `across` to a column,
   * each space `sl` by `sw` feet. A space always has a tray's own shape, one by two, turned whichever way lets it be
   * drawn largest; it is a real 10 × 20 tray (`exact`) where the count fits so, and smaller where the bench's count
   * (85% of its area, or the grower's own) is more than whole trays can reach.
   */
  function benchGrid(w, l, cap) {
    const n = Math.max(0, Math.floor(cap));
    if (!n || !(w > 0) || !(l > 0)) return { across: 0, along: 0, sw: 0, sl: 0, exact: false };
    let best = null;
    for (const turned of [false, true]) {
      for (let across = 1; across <= n; across++) {
        // turned: the tray's long side lies across the bench
        const along = Math.ceil(n / across);
        const short = Math.min(TRAY_W, turned ? Math.min(w / across / 2, l / along) : Math.min(w / across, l / along / 2));
        const spare = across * along - n;
        if (!best || short > best.short + 1e-9 || (Math.abs(short - best.short) <= 1e-9 && spare < best.spare)) best = { across, along, short, spare, turned };
      }
    }
    const sw = best.short * (best.turned ? 2 : 1);
    const sl = best.short * (best.turned ? 1 : 2);
    return { across: best.across, along: best.along, sw, sl, exact: best.short >= TRAY_W - 1e-9 };
  }
  /**
   * The scale, in pixels a foot, at which every floor's benches are drawn. `floors` is a list of floors, each a list of
   * benches { feet, min }: a bench stands `feet` × scale + `pad` wide, and never narrower than `min` (its name over it).
   * Benches fill a row of `width` from the left with `gap` between, as the page lays them. One row a floor where that
   * leaves a foot at 18 px or more; else two rows, where a foot keeps 14; else three. Never over 24 or under 6.
   */
  function benchScale(floors, width, pad, gap) {
    const rowsAt = scale => {
      let most = 0;
      for (const benches of floors) {
        let rows = benches.length ? 1 : 0;
        let taken = 0;
        for (const b of benches) {
          const wide = Math.max(b.feet * scale + pad, b.min || 0);
          if (wide > width) return Infinity;   // a bench wider than its floor fits at no count of rows
          if (taken && taken + gap + wide > width) {
            rows++;
            taken = 0;
          }
          taken += (taken ? gap : 0) + wide;
        }
        most = Math.max(most, rows);
      }
      return most;
    };
    const largest = rows => {
      for (let scale = 24; scale >= 6; scale -= 0.5) if (rowsAt(scale) <= rows) return scale;
      return 0;
    };
    const one = largest(1);
    if (one >= 18) return one;
    const two = largest(2);
    if (two >= 14) return two;
    return largest(3) || 6;
  }
  /** Parts that add up to `total` whole spaces, each as near its own share as whole numbers allow. */
  function wholeParts(amounts, total) {
    const sum = amounts.reduce((n, x) => n + x, 0);
    const out = amounts.map(x => (sum > 0 ? Math.floor(x / sum * total + 1e-9) : 0));
    // the spaces left over go to the parts that lost most to rounding down
    const order = amounts.map((x, i) => [sum > 0 ? x / sum * total - out[i] : 0, i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    const left = total - out.reduce((n, x) => n + x, 0);
    for (let i = 0; i < Math.min(left, order.length); i++) out[order[i][1]]++;
    return out;
  }
  /**
   * One day's load set out bench by bench, for the drawing of the benches. The planner counts room by kind of bench and
   * keeps no record of which tray stands on which bench, so this is a way of showing the count and nothing more: the
   * benches of a kind fill in the order of the list, with what stands there in the order of STANDS.
   * `benches` is the engine's benchList(); `pools` is benchDay(date).pools. `loads`, where given, says what a kind of
   * bench's count is made of: { heated: [{ stand, key, n }] … }, n in tray spaces; a stand's lots go largest first.
   * Gives { benches: [{ ...bench, used, free, parts: [[stand, n, key]] }], kinds: { heated: { cap, used, free, over, benches } … } }.
   */
  function floor(benches, pools, loads) {
    const out = [];
    const kinds = {};
    for (const kind of KIND_IDS) {
      const pool = (pools && pools[kind]) || {};
      const mine = benches.filter(b => b.kind === kind && b.active);
      const total = Math.max(0, Math.round(pool.used || 0));   // to the whole space, as the page's own figures say it
      const said = ((loads && loads[kind]) || []).filter(x => x.n > 1e-9 && STANDS.includes(x.stand));
      const lots = said.length ? said.slice().sort((a, b) => STANDS.indexOf(a.stand) - STANDS.indexOf(b.stand) || b.n - a.n || String(a.key).localeCompare(String(b.key)))
        : STANDS.map(stand => ({ stand, key: stand, n: Math.max(0, pool[stand] || 0) }));
      const queue = wholeParts(lots.map(x => x.n), total).map((n, i) => [lots[i].stand, n, lots[i].key]).filter(x => x[1] > 0);
      let placed = 0;
      for (const b of benches.filter(x => x.kind === kind)) {
        const parts = [];
        let room = b.active ? b.cap : 0;
        while (room > 0 && queue.length) {
          const take = Math.min(room, queue[0][1]);
          parts.push([queue[0][0], take, queue[0][2]]);
          room -= take;
          queue[0][1] -= take;
          if (!queue[0][1]) queue.shift();
        }
        const used = parts.reduce((n, x) => n + x[1], 0);
        placed += used;
        out.push({ ...b, used, free: b.active ? b.cap - used : 0, parts });
      }
      const cap = mine.reduce((n, b) => n + b.cap, 0);
      kinds[kind] = { cap, used: total, free: cap - placed, over: total - placed, benches: mine.length };
    }
    // in the order of the list, whatever the kind
    const at = new Map(benches.map((b, i) => [b.id, i]));
    out.sort((a, b) => at.get(a.id) - at.get(b.id));
    return { benches: out, kinds };
  }

  return { KINDS, KIND_IDS, STANDS, kindName, DRY_QT_PER_CUFT, BAG_CUFT, BAG_NAME, CASES, POCKETS, ASSUMED_POCKETS, heldPockets, MIX_EACH, mixEach, mostAtOnce, identifyCarriers, carrierLots, blank, addBench, setBench, removeBench, moveBench, addArea, setOptions, setCool, removeCool, sharedNames, roomOf, season, supplies, setSupply, benchGrid, benchScale, floor };
});

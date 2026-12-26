/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Where gardens and beds stand on the Map (#1389). Carried over from the Map he kept on December 25, 2026.
 *
 * A garden stands where the grower puts it, not in its true place: garden.onMap, { x, y, turned, long, apart, spare, name } in the Map's own
 * units (#1387 says what each is; every part may be missing). Inside it the beds keep their order and their side, as they lie on the ground;
 * only the measure is the Map's: every bed is as thick as any other, wide enough for a photo and a name, and its length is a hint of its true one.
 *
 *   LRFMapLay.read(engine, shows)      { gardens, box, bed(id) }, for what Features shows. Nothing here asks what is planted
 *     garden  { id, ids, name, kind: 'beds' | 'towers' | 'crates', house, thick, sheet: [x, y, w, h], beds }
 *     bed     { id, bed, q: [x, y, w, h], level, number, called, line, flip }
 *             level: it lies west to east. called: a name in place of a number. flip: its first foot is not at the head the drawing starts from
 *
 *   LRFMapLay.open(garden, W, H, { beside, rows })     how it lies once it is opened, in a room of W by H pixels: { w, h, level, boxes: [[bed's id,
 *                                                       [x, y, w, h]], …], order, rim: how far its words reach past it, … }. A bed keeps the way
 *                                                       it lies and its neighbors; only its measure changes, so that every bed has room for its
 *                                                       words. beside: some of its beds hold several crops end to end. rows: the crates' crops
 *   LRFMapLay.openRows(rows, W, H, months, towers)     the same for a garden as rows on one scale, April to December
 *
 * All towers stand on one card and all crates on one; their record is on the first of those gardens in the plan's order. A garden nobody has
 * placed yet stands in rows, in the order of the true farm; the rule that places it well is #1387's.
 */
(function (root) {
  'use strict';
  /** The Map's units: how thick a bed is, the ground round the beds, how far blocks of beds stand apart, and the room for a name over a garden. */
  const THICK = 14.6, PAD = 5, BLOCK = 5, ROOM = { x: 24, y: 26 }, TOWER = { size: 5, apart: 5.52, line: 8, side: 12.6, top: 4.6, most: 16 }, CRATES = [130, 97], WIDE = 2.43;
  const byName = new Intl.Collator('en', { numeric: true }).compare;

  /** Places that are all but the same count as one: gives back which one a place is, from the first. */
  function ranks(values, near) {
    const steps = [];
    for (const v of [...values].sort((a, b) => a - b)) if (!steps.length || v - steps[steps.length - 1] > near) steps.push(v);
    const of = v => steps.reduce((best, s, i) => (v >= s - 1e-6 ? i : best), 0);
    of.count = steps.length;
    return of;
  }
  const half = turn => ((turn % 180) + 270) % 180 - 90;   // a turn as -90 to 90

  /** A garden's beds as they truly lie, in feet, with the garden's own slant taken out. */
  function trueBeds(eng, list, ftPerPx) {
    const slantOf = b => {
      const a = half((+(b.px || {}).rot || 0) - (b.orient === 'EW' ? 90 : 0));
      return Math.abs(a) > 45 ? 0 : a;
    };
    const slant = slantOf(list[0]) * Math.PI / 180, cos = Math.cos(-slant), sin = Math.sin(-slant);
    return list.map((bed, i) => {
      const pots = eng.isCt(bed), placed = bed.px && Number.isFinite(+bed.px.x) && Number.isFinite(+bed.px.y), level = !pots && bed.orient === 'EW';
      const x = placed ? bed.px.x * ftPerPx : level ? 0 : i * 6, y = placed ? bed.px.y * ftPerPx : level ? i * 6 : 0, turn = (((+(bed.px || {}).rot || 0) % 360) + 360) % 360;
      return { bed, pots, level, long: Math.max(1, pots ? +bed.count || 1 : +bed.l || 1), x: x * cos - y * sin, y: x * sin + y * cos, flip: level ? turn > 45 && turn < 135 : turn > 90 && turn < 270 };
    });
  }

  /** The beds of one garden set out from 0,0: [its size, where each bed lies]. */
  function bedsOf(list, on) {
    const level = list.filter(b => b.level).length * 2 > list.length, longest = Math.max(...list.map(b => b.long)), pots = list.every(b => b.pots);
    const long = on.long || Math.round(Math.max(54, Math.min(190, 45 + 1.6 * longest))), apart = on.apart || (level ? 18.1 : 18.6), spare = on.spare ?? (level && Math.min(...list.map(b => b.long)) < longest * 0.45 ? 30 : 0);
    const across = b => (level ? b.y : b.x), block = pots ? () => 0 : ranks(list.map(b => (level ? b.x : b.y)), longest * 0.6), blocks = pots ? 1 : block.count, places = [];
    const spread = key => Math.max(...list.map(b => b[key])) - Math.min(...list.map(b => b[key]));
    // groups of pots stand anyhow on the ground: here they stand side by side, in the order they come along the longer way
    const potsOrder = pots ? list.slice().sort((a, b) => (spread('x') >= spread('y') ? a.x - b.x : a.y - b.y)) : null, step = ranks(list.map(across), level ? 1.8 : 0.5);
    let w = 0, h = 0;
    for (const b of list) {
      const len = blocks > 1 ? long : long * Math.max(0.2, b.long / longest), from = PAD + block(level ? b.x : b.y) * (long + BLOCK), side = PAD + (pots ? potsOrder.indexOf(b) : step(across(b))) * apart;
      // pots stand on one line at their south end, where their photos are
      const q = level ? [from, side, len, THICK] : [side, from + (pots ? long - len : 0), THICK, len];
      places.push(q);
      w = Math.max(w, q[0] + q[2]);
      h = Math.max(h, q[1] + q[3]);
    }
    const size = [w + PAD + spare, h + PAD];
    if (!on.turned) return { size, places, level };
    return { size: [size[1], size[0]], places: places.map(q => [q[1], q[0], q[3], q[2]]), level: !level };
  }
  function towersOf(lists) {
    const lines = lists.flatMap(list => Array.from({ length: Math.ceil(list.length / TOWER.most) }, (_, i) => list.slice(i * TOWER.most, (i + 1) * TOWER.most)));
    const longest = Math.max(...lines.map(l => l.length)), beds = lines.flatMap((l, line) => l.map((bed, i) => ({ bed, line, q: [TOWER.side + line * TOWER.line, TOWER.top + i * TOWER.apart, TOWER.size, TOWER.size] })));
    return { size: [2 * TOWER.side + (lines.length - 1) * TOWER.line + TOWER.size, TOWER.top + (longest - 1) * TOWER.apart + TOWER.size + 5.8], beds };
  }

  const recordOf = garden => (garden && garden.onMap && typeof garden.onMap === 'object' ? garden.onMap : {});
  const placedBy = on => Number.isFinite(on.x) && Number.isFinite(on.y);

  /** Gardens nobody has placed: rows from north to south, each from west to east, under those that are placed. */
  function setInRows(cards) {
    const loose = cards.filter(c => !c.at), set = cards.filter(c => c.at);
    if (!loose.length) return;
    const area = loose.reduce((n, c) => n + (c.size[0] + ROOM.x) * (c.size[1] + ROOM.y), 0), wide = set.length ? Math.max(...set.map(c => c.at[0] + c.size[0])) : Math.max(Math.sqrt(area * WIDE), ...loose.map(c => c.size[0]));
    let y = set.length ? Math.max(...set.map(c => c.at[1] + c.size[1])) + ROOM.y : 0;
    const waiting = loose.sort((a, b) => a.true[1] - b.true[1]);
    while (waiting.length) {
      const row = [waiting.shift()];
      let w = row[0].size[0];
      while (waiting.length && w + ROOM.x + waiting[0].size[0] <= wide) {
        w += ROOM.x + waiting[0].size[0];
        row.push(waiting.shift());
      }
      let x = 0;
      for (const c of row.sort((a, b) => a.true[0] - b.true[0])) {
        c.at = [x, y];
        x += c.size[0] + ROOM.x;
      }
      y += Math.max(...row.map(c => c.size[1])) + ROOM.y;
    }
  }

  function read(eng, shows) {
    const plan = eng.plan, ftPerPx = +(plan.map || {}).ftPerPx || eng.lib?.blankFeetPerPx || 0.25, cards = [], towers = [], crates = [];
    const inUse = b => b.active !== false && !eng.isPool(b) && shows.bed(b), order = (a, b) => byName(String(a.bed), String(b.bed));
    for (const garden of plan.gardens) {
      if (garden.active === false || !shows.garden(garden)) continue;
      const mine = plan.beds.filter(b => b.gardenId === garden.id && inUse(b)).sort(order), isCrates = b => eng.isCt(b) && eng.ctOf(b).shape !== 'round';
      const sites = mine.filter(b => eng.isTower(b)), boxes = mine.filter(isCrates), beds = mine.filter(b => eng.isSoilBed(b) || (eng.isCt(b) && !isCrates(b)));
      if (sites.length) towers.push({ garden, list: sites });
      if (boxes.length) crates.push({ garden, list: boxes });
      if (!beds.length) continue;
      const on = recordOf(garden), list = trueBeds(eng, beds, ftPerPx), set = bedsOf(list, on);
      cards.push({ id: garden.id, ids: [garden.id], name: on.name || garden.name, kind: 'beds', house: /greenhouse|tunnel/.test(garden.type), size: set.size, at: placedBy(on) ? [on.x, on.y] : null,
        true: middle(list), beds: list.map((b, i) => ({ id: b.bed.id, bed: b.bed, q: set.places[i], long: b.long, level: set.level, flip: b.flip, line: 0, ...named(b.bed) })) });
    }
    if (towers.length) {
      const set = towersOf(towers.map(t => t.list)), on = recordOf(towers[0].garden);
      cards.push({ id: 'towers', ids: towers.map(t => t.garden.id), name: on.name || 'Towers', kind: 'towers', house: false, size: set.size, at: placedBy(on) ? [on.x, on.y] : null, true: middle(trueBeds(eng, towers[0].list, ftPerPx)),
        beds: set.beds.map(b => ({ id: b.bed.id, bed: b.bed, q: b.q, level: false, flip: false, line: b.line, ...named(b.bed) })) });
    }
    if (crates.length) {
      const on = recordOf(crates[0].garden), list = crates.flatMap(c => c.list);
      cards.push({ id: 'crates', ids: crates.map(c => c.garden.id), name: on.name || 'Crates', kind: 'crates', house: false, size: CRATES, at: placedBy(on) ? [on.x, on.y] : null, true: middle(trueBeds(eng, list, ftPerPx)), beds: [],
        holds: list });
    }
    setInRows(cards);
    const where = new Map(), gardens = cards.map(({ size, at, true: _, ...card }) => {
      const beds = card.beds.map(b => ({ ...b, q: [at[0] + b.q[0], at[1] + b.q[1], b.q[2], b.q[3]] })), out = { ...card, thick: THICK, sheet: [...at, ...size], beds };
      for (const b of beds) where.set(b.id, { ...b, garden: out });
      return out;
    });
    const ends = i => gardens.map(g => g.sheet[i] + (i > 1 ? g.sheet[i - 2] : 0));
    return { gardens, box: gardens.length ? [Math.min(...ends(0)), Math.min(...ends(1)), Math.max(...ends(2)), Math.max(...ends(3))] : null, bed: id => where.get(id) };
  }
  const middle = list => [list.reduce((n, b) => n + b.x, 0) / list.length, list.reduce((n, b) => n + b.y, 0) / list.length];
  /** A bed's number, or its name where it has one: "Anne (2027)" is Anne in 2027's plan. */
  function named(bed) {
    const name = String(bed.bed || '');
    return /^\d/.test(name) ? { number: name, called: '' } : { number: '', called: name.replace(/\s*\((\d{4})\)$/, (all, year) => (+year === root.LRFApp.planYear() ? '' : all)) };
  }

  // ── a garden opened ──
  const ROOMY = 24;   // the ground round the beds
  const RIM = { crates: [290, 60, 260, 70], towers: [60, 60, 60, 70], level: [290, 60, 260, 70], columns: [40, 60, 40, 70], upright: [70, 60, 70, 150], rows: [180, 60, 40, 40] };
  /** Level rows of a pitch that fits the room: [pitch, how thick a bed is, the card's height]. */
  function pitch(n, H) {
    const p = Math.min(78, (H - 2 * ROOMY + 20) / n), thick = Math.round(p * 0.66);
    return [p, thick, Math.round(n * p - (p - thick) + 2 * ROOMY)];
  }
  function open(g, W, H, { beside, rows } = {}) {
    if (g.kind === 'towers') return openTowers(g, W, H);
    if (g.kind === 'crates') {
      const [p, thick, h] = pitch(rows.length, H), w = Math.min(W - 560, 860) + 2 * ROOMY, most = Math.max(...rows.map(c => c.n));
      return { w, h, p, level: true, columns: 1, rim: RIM.crates, order: rows.map(c => c.id), boxes: rows.map((c, i) => [c.id, [ROOMY, ROOMY + i * p, (w - 2 * ROOMY) * (0.4 + 0.6 * c.n / most), thick]]) };
    }
    return g.beds[0].level ? openLevel(g, W, H) : openUpright(g, W, H, beside);
  }
  function openTowers(g, W, H) {
    const lines = Math.max(...g.beds.map(b => b.line)) + 1, most = Math.max(...Array.from({ length: lines }, (_, i) => g.beds.filter(b => b.line === i).length)), c = Math.min(72, (W - 120) / most, (H - 36) / lines - 44);
    const count = Array.from({ length: lines }, () => 0), boxes = g.beds.map(b => [b.id, [94 + count[b.line]++ * c + 3, 26 + b.line * (c + 44) + 3, c - 6, c - 6]]);
    return { w: most * c + 118, h: lines * (c + 44) + 36, c, lines, level: false, columns: 1, rim: RIM.towers, order: boxes.map(b => b[0]), boxes };
  }
  /** Level beds under each other; where they lie in two or more blocks side by side they stay so, as long as there is room. */
  function openLevel(g, W, H) {
    const block = ranks(g.beds.map(b => b.q[0]), 8), columns = block.count > 1 && (W - 2 * ROOMY - (block.count - 1) * 26) / block.count > 420 ? block.count : 1, column = b => (columns > 1 ? block(b.q[0]) : 0);
    const list = g.beds.slice().sort((a, b) => a.q[1] - b.q[1] || a.q[0] - b.q[0]), n = Math.max(...Array.from({ length: columns }, (_, c) => list.filter(b => column(b) === c).length)), longest = Math.max(...list.map(b => b.long));
    const [p, thick, h] = pitch(n, H), BEFORE = 190, AFTER = 112, bed = columns > 1 ? Math.min(300, (W - 2 * ROOMY - (columns - 1) * 26) / columns - BEFORE - AFTER) : 0;
    const wide = columns > 1 ? BEFORE + bed + AFTER : Math.max(200, Math.min(W - 560, Math.max(560, Math.min(860, 440 + longest * 9)))), count = Array.from({ length: columns }, () => 0);
    const boxes = list.map(b => {
      const c = column(b);
      return [b.id, [ROOMY + c * (wide + 26) + (columns > 1 ? BEFORE : 0), ROOMY + count[c]++ * p, columns > 1 ? bed : wide * Math.max(0.34, b.long / longest), thick]];
    });
    return { w: columns * wide + (columns - 1) * 26 + 2 * ROOMY, h, p, level: true, columns, rim: columns > 1 ? RIM.columns : RIM.level, order: boxes.map(b => b[0]), boxes };
  }
  const BESIDE = 160;   // from one bed to the next: with less, no name has room between them
  /**
   * Upright beds stand in one line, so that each has its words above and below it; blocks that lie behind each other stand side by side, with a gap.
   * parted: some hold several varieties one after the other, whose names stand beside them where there is room.
   */
  function openUpright(g, W, H, parted) {
    const south = b => b.q[1] + b.q[3], pots = new Set(g.beds.map(south)).size === 1, block = pots ? () => 0 : ranks(g.beds.map(b => b.q[1]), 8), blocks = pots ? 1 : block.count, of = b => block(b.q[1]);
    const list = g.beds.slice().sort((a, b) => of(a) - of(b) || a.q[0] - b.q[0]), n = list.length, gap = blocks > 1 ? 34 : 0, longest = Math.max(...list.map(b => b.long)), beside = parted && (W - 2 * ROOMY - gap * (blocks - 1)) / n >= BESIDE;
    const p = Math.min(beside ? 290 : blocks > 1 ? 124 : n < 5 ? 190 : 118, (W - 2 * ROOMY - gap * (blocks - 1)) / n), thick = Math.round(Math.min(74, p * 0.6)), top = beside ? 22 : 0, full = H - 2 * ROOMY - top;
    let x = ROOMY, last = 0;
    const boxes = list.map(b => {
      if (of(b) !== last) x += gap;
      last = of(b);
      const len = full * Math.max(0.7, b.long / longest), q = [x, ROOMY + top + full - len, thick, len];
      x += p;
      return [b.id, q];
    });
    return { w: x - p + thick + ROOMY + (beside ? p - thick - ROOMY : 0), h: H, p, level: false, columns: 1, beside: !!beside, rim: RIM.upright, order: boxes.map(b => b[0]), boxes, blocks: Object.fromEntries(list.map(b => [b.id, blocks > 1 ? `r${of(b)}` : ''])) };
  }
  /** months: [[the day it begins, which], …]; days are counted from January 1. */
  function openRows(rows, W, H, months, towers) {
    const n = rows.length, p = Math.min(62, (H - 28) / n), thick = Math.round(Math.min(46, p * 0.76)), pad = 18, w = Math.min(1560, W - (towers ? 290 : 150));
    return { rows: true, w, h: Math.round(n * p - (p - thick) + 2 * pad), p, thick, pad, level: true, columns: 1, rim: RIM.rows, from: months[0][0], to: months[months.length - 1][0] + 30, months,
      order: rows.map(r => r.id), boxes: rows.map((r, i) => [r.id, [pad, pad + i * p, w - 2 * pad, thick]]) };
  }

  root.LRFMapLay = { read, open, openRows, THICK };
})(window);

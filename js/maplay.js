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
        true: middle(list), beds: list.map((b, i) => ({ id: b.bed.id, bed: b.bed, q: set.places[i], level: set.level, flip: b.flip, line: 0, ...named(b.bed) })) });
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

  root.LRFMapLay = { read, THICK };
})(window);

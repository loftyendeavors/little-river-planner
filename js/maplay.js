/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Where gardens and beds stand on the Map (#1389).
 *
 * A garden stands where the grower puts it, not in its true place, and one the grower has not placed where the placing rule sets it (js/mapplace.js,
 * #1387). Inside it the beds keep their order and their side, as they lie on the ground; only the measure is the Map's: every bed is as thick
 * as any other, wide enough for a photo and a name, and its length is a hint of its true one.
 *
 *   LRFMapLay.read(engine, shows, several, page)      { gardens, box, bed(id), rooms, room(id) }, for what Features shows. several: the ids of the
 *                                               gardens whose beds hold several crops end to end, which stand wider apart (js/mapsay.js says which).
 *                                               page: the room for the farm in pixels, { wide, high }, for a field too big to stand in one row
 *     garden  { id, ids, record, name, kind: 'beds' | 'towers' | 'crates', house, turned, thick, sheet: [x, y, w, h], beds }
 *             record: the garden whose onMap says where it stands (App.setOnMap). fixed: it has none, for its gardens also hold beds
 *             long: how long its longest bed is drawn. turns(long): the ground it takes once it is turned
 *             fold, tens: a big field (js/mapfold.js): how its beds are laid in rows, and each ten of them as a garden of its own, its sheet the ground
 *             it has on the Map
 *     bed     { id, bed, q: [x, y, w, h], level, number, called, line, flip, garden, opens }
 *             level: it lies west to east. called: a name in place of a number. flip: its first foot is not at the head the drawing starts from
 *             opens: the garden that opens at a press on it, which in a big field is its ten
 *     rooms, room(id)     all that opens at a press, the tens in place of their field; one of them by its id, or by the id of the field
 *
 *     says(garden)        its name, then less and less of it for a place with less room: each still tells it from the others
 *
 *   LRFMapLay.whole(gardens, fields)  the same of gardens that have been moved. fields: a big field opens whole too, and not by its tens (js/mapfarm.js)
 *
 *   LRFMapLay.open(garden, W, H, { beside, rows, towers })     how it lies once it is opened, in a room of W by H pixels: { w, h, level, boxes: [[bed's id,
 *                                                       [x, y, w, h]], …], order, rim: how far its words reach past it, … }. A bed keeps the way
 *                                                       it lies and its neighbors; only its measure changes, so that every bed has room for its
 *                                                       words. beside: some of its beds hold several crops end to end. rows: the crates' crops;
 *                                                       towers: those that stand together (js/mapsay.js, together)
 *   LRFMapLay.openRows(rows, W, H, months, towers)     the same for a garden as rows on one scale, April to December
 *   LRFMapLay.ranks(values, near)     which of the places, from the first, each value stands at; count: how many there are
 *
 * All towers stand on one card and all crates on one; their record is on the first of those gardens in the plan's order.
 */
(function (root) {
  'use strict';
  /** The Map's units: how thick a bed is, the ground round the beds, how far blocks of beds stand apart, and the room for a name over a garden. As in js/mapplace.js. */
  const Fold = root.LRFMapFold;
  const THICK = 14.6, PAD = 5, BLOCK = 5, OVER = 26, TOWER = { size: 5, line: 8, side: 12.6, top: 4.6, most: 20 };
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
  function trueBeds(eng, list, ftPerPx, up) {
    const slantOf = b => {
      const a = half((+(b.px || {}).rot || 0) - (b.orient === 'EW' ? 90 : 0));
      return Math.abs(a) > 45 ? 0 : a;
    };
    const slant = slantOf(list[0]) * Math.PI / 180, cos = Math.cos(-slant), sin = Math.sin(-slant);
    return list.map((bed, i) => {
      const pots = eng.isCt(bed), placed = bed.px && Number.isFinite(+bed.px.x) && Number.isFinite(+bed.px.y), level = !pots && !up;
      const x = placed ? bed.px.x * ftPerPx : level ? 0 : i * 6, y = placed ? bed.px.y * ftPerPx : level ? i * 6 : 0, turn = (((+(bed.px || {}).rot || 0) % 360) + 360) % 360;
      return { bed, pots, long: Math.max(1, pots ? +bed.count || 1 : +bed.l || 1), x: x * cos - y * sin, y: x * sin + y * cos, flip: level ? turn > 45 && turn < 135 : turn > 90 && turn < 270 };
    });
  }

  /** The beds of one garden set out from 0,0: [its size, where each bed lies]. card: its measures, as js/mapplace.js gives them. */
  function bedsOf(list, { long, apart, spare, free, lead, turned, fold }, level) {
    const longest = Math.max(...list.map(b => b.long)), pots = list.every(b => b.pots);
    const across = b => (level ? b.y : b.x), block = pots ? () => 0 : ranks(list.map(b => (level ? b.x : b.y)), longest * 0.6), blocks = pots ? 1 : block.count, places = [];
    const spread = key => Math.max(...list.map(b => b[key])) - Math.min(...list.map(b => b[key]));
    // groups of pots stand anyhow on the ground: here they stand side by side, in the order they come along the longer way
    const potsOrder = pots ? list.slice().sort((a, b) => (spread('x') >= spread('y') ? a.x - b.x : a.y - b.y)) : null, step = ranks(list.map(across), level ? 1.8 : 0.5);
    const order = fold ? list.slice().sort((a, b) => across(a) - across(b)) : null;
    let w = 0, h = 0;
    for (const b of list) {
      if (fold) {
        const [side, from] = Fold.place(fold, order.indexOf(b), { long, apart }), len = long * Math.max(0.2, b.long / longest);
        places.push(level ? [from, side, len, THICK] : [side, from, THICK, len]);
        continue;
      }
      const len = blocks > 1 ? long : long * Math.max(0.2, b.long / longest), from = PAD + block(level ? b.x : b.y) * (long + BLOCK), side = PAD + lead + (pots ? potsOrder.indexOf(b) : step(across(b))) * apart;
      // pots stand on one line at their south end, where their photos are
      const q = level ? [from, side, len, THICK] : [side, from + (pots ? long - len : 0), THICK, len];
      places.push(q);
      w = Math.max(w, q[0] + q[2]);
      h = Math.max(h, q[1] + q[3]);
    }
    if (fold) {
      const [sides, ends] = Fold.size(fold, list.length, { long, apart });
      [w, h] = [(level ? ends : sides) - PAD, (level ? sides : ends) - PAD];
    }
    const past = PAD + free - lead, size = level ? [w + PAD + spare, h + past] : [w + past + spare, h + PAD];
    if (!turned) return { size, places, order };
    return { order, size: [size[1], size[0]], places: places.map(q => [q[1], q[0], q[3], q[2]]) };
  }
  function towersOf(lists, apart) {
    const lines = lists.flatMap(list => Array.from({ length: Math.ceil(list.length / TOWER.most) }, (_, i) => list.slice(i * TOWER.most, (i + 1) * TOWER.most)));
    const longest = Math.max(...lines.map(l => l.length)), beds = lines.flatMap((l, line) => l.map((bed, i) => ({ bed, line, q: [TOWER.side + line * TOWER.line, TOWER.top + i * apart, TOWER.size, TOWER.size] })));
    return { size: [2 * TOWER.side + (lines.length - 1) * TOWER.line + TOWER.size, TOWER.top + (longest - 1) * apart + TOWER.size + 5.8], beds };
  }

  /** A big field's tens, each as a garden of its own that opens by itself. */
  function tensOf(g) {
    const order = g.beds.slice().sort((a, b) => a.at - b.at), of = b => b.number || b.called;
    return Array.from({ length: Math.ceil(order.length / Fold.TEN) }, (_, i) => {
      const beds = order.slice(i * Fold.TEN, (i + 1) * Fold.TEN), first = beds[0], last = beds[beds.length - 1], ends = k => Math.max(...beds.map(b => b.q[k] + b.q[k + 2]));
      const says = beds.length > 1 ? `${of(first)} to ${of(last)}` : of(first), x = Math.min(...beds.map(b => b.q[0])) - PAD, y = Math.min(...beds.map(b => b.q[1])) - PAD;
      return { ...g, id: `${g.id}~${i}`, field: g.id, says, name: `${g.name} ${says}`, beds, sheet: [x, y, ends(0) + PAD - x, ends(1) + PAD - y] };
    });
  }

  /** What a garden's roof is: 'glass', 'tunnel' or 'shade'; false for open ground. The plan knows greenhouses and tunnels; a shade house is told by its name. */
  function houseOf(garden) {
    if (!/greenhouse|tunnel/.test(garden.type)) return false;
    return /\bshade/i.test(garden.name || '') ? 'shade' : garden.type === 'tunnel' || /tunnel|caterpillar|hoop/i.test(garden.name || '') ? 'tunnel' : 'glass';
  }
  const FRONT = 26;   // how far a house's front wall stands below its beds, in the Map's units

  /** How large each house is on the ground, in feet, as the grower measured its floor or as its record on Houses has it: { garden's id: [wide, long] }. */
  function floorsOf(eng) {
    const { plan } = eng, out = {}, put = (g, wide, long) => {
      if (g && !out[g.id] && houseOf(g) && wide > 0 && long > 0) out[g.id] = [+wide, +long];
    };
    for (const g of plan.gardens) put(g, g.measuredSize?.widthFt, g.measuredSize?.lengthFt);
    if (root.LRFHousesData && root.LRFHouseControls && root.LRFWaterSeason) {
      for (const r of root.LRFHouseControls.records(root.LRFHousesData, plan.lrfNext?.houses)) put(root.LRFWaterSeason.resolveGarden(eng, r), r.gear?.house?.wide, r.gear?.house?.long);
    }
    return out;
  }

  function read(eng, shows, several, page) {
    const plan = eng.plan, ftPerPx = +(plan.map || {}).ftPerPx || eng.lib?.blankFeetPerPx || 0.25, cards = [], towers = [], crates = [];
    const isCrates = b => eng.isCt(b) && eng.ctOf(b).shape !== 'round', drawn = b => eng.isTower(b) || eng.isSoilBed(b) || eng.isCt(b);
    const inUse = b => b.active !== false && drawn(b) && !eng.isPool(b) && shows.bed(b), order = (a, b) => byName(String(a.bed), String(b.bed));
    const places = root.LRFMapPlace.of(eng, { shows: { garden: shows.garden, bed: inUse }, several, page, floors: floorsOf(eng) }), placeOf = id => places.find(c => c.ids.includes(id));
    for (const garden of plan.gardens) {
      if (garden.active === false || !shows.garden(garden)) continue;
      const mine = plan.beds.filter(b => b.gardenId === garden.id && inUse(b)).sort(order);
      const sites = mine.filter(b => eng.isTower(b)), boxes = mine.filter(isCrates), beds = mine.filter(b => eng.isSoilBed(b) || (eng.isCt(b) && !isCrates(b)));
      if (sites.length) towers.push({ garden, list: sites });
      if (boxes.length) crates.push({ garden, list: boxes });
      if (!beds.length) continue;
      const place = placeOf(garden.id), up = place.up !== place.turned, list = trueBeds(eng, beds, ftPerPx, up), set = bedsOf(list, place, !up);
      cards.push({ id: garden.id, ids: [garden.id], record: garden.id, name: place.name, kind: 'beds', house: houseOf(garden), turned: place.turned, fold: place.fold, long: place.long, turns: place.turns, size: set.size, at: [place.x, place.y],
        beds: list.map((b, i) => ({ id: b.bed.id, bed: b.bed, q: set.places[i], at: set.order ? set.order.indexOf(b) : i, long: b.long, level: !place.up, flip: b.flip, line: 0, ...named(b.bed) })) });
    }
    // crates and towers in a garden that also holds beds have no place of their own there: they stand under the farm
    const own = kind => places.find(c => c.kind === kind), under = () => [Math.min(0, ...cards.map(c => c.at[0])), Math.max(0, ...cards.map(c => c.at[1] + c.size[1])) + OVER];
    const alone = (kind, name, list) => ({ id: kind, ids: list.map(t => t.garden.id), record: (own(kind) || { id: list[0].garden.id }).id, name: (own(kind) || { name }).name, kind, house: false, turned: false, fixed: !own(kind) });
    if (towers.length) {
      const place = own('towers'), set = towersOf(towers.map(t => t.list), place ? place.apart : 5.52);
      cards.push({ ...alone('towers', 'Towers', towers), size: set.size, at: place ? [place.x, place.y] : under(),
        beds: set.beds.map(b => ({ id: b.bed.id, bed: b.bed, q: b.q, level: false, flip: false, line: b.line, ...named(b.bed) })) });
    }
    if (crates.length) {
      const place = own('crates');
      cards.push({ ...alone('crates', 'Crates', crates), size: place ? [place.wide, place.high] : [130, 97], at: place ? [place.x, place.y] : under(), beds: [], holds: crates.flatMap(c => c.list) });
    }
    return whole(cards.map(({ size, at, ...card }) => ({ ...card, thick: THICK, sheet: [...at, ...size], beds: card.beds.map(b => ({ ...b, q: [at[0] + b.q[0], at[1] + b.q[1], b.q[2], b.q[3]] })) })));
  }
  const plain = name => name.split(' ').map(w => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')).filter(Boolean);
  /**
   * What each garden may be called where its whole name has no room, the longest first. Among three glasshouse gardens "Glass" says nothing, so what
   * stays longest is the word that none of the gardens that begin alike has: "Glass GH Front" is "Glass Front", then "Front". A single letter takes the
   * word before it: "House A". What two gardens could both be called, neither is.
   */
  function shorter(names) {
    const words = names.map(plain), lists = names.map((name, k) => {
      const mine = words[k], first = mine[0], alike = words.filter((w, n) => n !== k && w[0] === first), taken = new Set(alike.flat()), i = alike.length ? mine.findIndex((w, n) => n && !taken.has(w)) : -1;
      const own = i < 0 ? '' : mine[i].length > 2 || i < 2 ? mine[i] : `${mine[i - 1]} ${mine[i]}`;
      const all = [own && `${first} ${own}`, mine.length > 1 && `${first} ${mine[mine.length - 1]}`, own, !alike.length && first];
      return [...new Set(all.filter(t => t && t.length > 3 && t.length < name.length))];
    });
    return names.map((name, k) => [name, ...lists[k].filter(t => !names.includes(t) && !lists.some((l, n) => n !== k && l.includes(t)))]);
  }
  /** Gardens where they stand, as the page asks for them: { gardens, box, bed(id), rooms, room(id) }. */
  function whole(gardens, fields) {
    const where = new Map(), ends = i => gardens.map(g => g.sheet[i] + (i > 1 ? g.sheet[i - 2] : 0));
    for (const g of gardens) {
      if (g.fold && !fields) g.tens = tensOf(g);
      for (const opens of g.tens || [g]) for (const b of opens.beds) where.set(b.id, { ...b, garden: g, opens });
    }
    // the free ground over and under each garden, up to the next one: [how far, whether that is a house]. A house's name and front wall stand in it
    const near = (g, side) => {
      const [x, y, w, tall] = g.sheet, far = o => (side > 0 ? o.sheet[1] - y - tall : y - o.sheet[1] - o.sheet[3]);
      const next = gardens.filter(o => o !== g && o.sheet[0] < x + w && o.sheet[0] + o.sheet[2] > x && far(o) >= 0).sort((a, b) => far(a) - far(b))[0];
      return next ? [far(next), !!next.house] : null;
    };
    for (const g of gardens) if (g.house) Object.assign(g, { above: near(g, -1), below: near(g, 1) });
    const rooms = gardens.flatMap(g => g.tens || [g]), forms = shorter(gardens.map(g => g.name)), called = new Map(gardens.map((g, i) => [g.id, forms[i]]));
    return {
      gardens, rooms, says: g => called.get(g.id) || [g.name], box: gardens.length ? [Math.min(...ends(0)), Math.min(...ends(1)), Math.max(...ends(2)), Math.max(...ends(3), ...gardens.filter(g => g.house).map(g => g.sheet[1] + g.sheet[3] + FRONT))] : null, bed: id => where.get(id),
      room: id => rooms.find(g => g.id === id || g.field === id) || gardens.find(g => !g.tens && String(id).startsWith(`${g.id}~`))   // on another page the field may stand in one row
    };
  }
  /** A bed's number, or its name where it has one: "Anne (2027)" is Anne in 2027's plan. */
  function named(bed) {
    const name = String(bed.bed || '');
    return /^\d/.test(name) ? { number: name, called: '' } : { number: '', called: name.replace(/\s*\((\d{4})\)$/, (all, year) => (+year === root.LRFApp.planYear() ? '' : all)) };
  }

  // ── a garden opened ──
  const ROOMY = 24;   // the ground round the beds
  const RIM = { crates: [60, 60, 60, 70], towers: [60, 60, 60, 70], level: [290, 60, 260, 70], columns: [40, 60, 40, 70], upright: [70, 60, 70, 150], rows: [180, 60, 40, 40] };
  /** Level rows of a pitch that fits the room: [pitch, how thick a bed is, the card's height]. */
  function pitch(n, H) {
    const p = Math.min(78, (H - 2 * ROOMY + 20) / n), thick = Math.round(p * 0.66);
    return [p, thick, Math.round(n * p - (p - thick) + 2 * ROOMY)];
  }
  /** beside: some of its beds hold several crops end to end; rows: the crops of the crates; towers: those that stand together, js/mapsay.js's `together`. */
  function open(g, W, H, { beside, rows, towers } = {}) {
    if (g.kind === 'towers') return openTowers(towers, W, H);
    if (g.kind === 'crates') return openCrates(rows, W, H);
    return g.beds[0].level ? openLevel(g, W, H) : openUpright(g, W, H, beside);
  }
  const UNDER = 84, SAID = 122, FREE = 84;   // under a line of towers: two lines of words and the ground to the next; the least width those words take; neither garden has words round it, so it may be so much taller than one of beds
  /**
   * A crop's crates: its photo, and beside that its name, its day and a square for each crate, in rows of `per` where one would be too long for the page.
   * p: from one crop to the next; photo: how large it is; step: from one square to the next.
   */
  function openCrates(rows, W, H) {
    const cols = rows.length > 8 && W > 1100 ? 3 : rows.length > 3 ? 2 : 1, down = Math.ceil(rows.length / cols), p = Math.min(132, (H + FREE - 24) / down), most = Math.max(1, ...rows.map(c => c.n));
    const photo = Math.round(Math.min(84, p * 0.68)), text = photo < 56 ? 22 : 46, room = Math.min(560, (W - 14) / cols) - photo - 56;
    const fold = [1, 2, 3, 4].map(n => ({ per: Math.ceil(most / n), step: Math.min(24, room / Math.ceil(most / n), (photo - text) / n) })).reduce((a, b) => (b.step > a.step + 1 ? b : a));
    const wide = Math.max(Math.min(380, (W - 14) / cols), photo + 56 + fold.per * fold.step);
    return { w: cols * wide + 14, h: down * p + 24, p, photo, ...fold, level: true, columns: 1, rim: RIM.crates, order: rows.map(c => c.id), boxes: rows.map((c, i) => [c.id, [28 + Math.floor(i / down) * wide, 12 + (i % down) * p + (p - photo) / 2, wide - 36, photo]]) };
  }
  /**
   * Towers that stand together keep together, on as many lines as let all of them stand tallest.
   * groups: [{ ids, x, foot, wide }]: the middle of each, its foot, and the room for its words; high: how tall a tower is.
   */
  function openTowers(together, W, H) {
    const all = together.reduce((n, ids) => n + ids.length, 0), takes = (ids, c) => Math.max(SAID, ids.length * c), span = (line, c) => line.reduce((n, ids) => n + takes(ids, c), 0) + (line.length - 1) * c * 0.5;
    const { lines, c } = [1, 2, 3].map(count => {
      const lines = [[]];
      let n = 0;
      for (const ids of together) {
        if (n && lines.length < count && n + ids.length / 2 > all / count * lines.length) lines.push([]);
        lines[lines.length - 1].push(ids);
        n += ids.length;
      }
      let c = Math.min(66, ((H + FREE - 24) / lines.length - UNDER) * 0.295);
      while (c > 12 && Math.max(...lines.map(l => span(l, c))) > W - 90) c -= 1;
      return { lines, c };
    }).reduce((a, b) => (b.c > a.c + 1 ? b : a));
    const high = c / 0.295, w = Math.max(...lines.map(l => span(l, c))) + 90, groups = [], boxes = [];
    lines.forEach((line, i) => {
      const gap = line.length > 1 ? (w - 90 - span(line, c)) / (line.length - 1) + c * 0.5 : 0, foot = 30 + i * (high + UNDER) + high;
      let x = line.length > 1 ? 45 : (w - span(line, c)) / 2;
      for (const ids of line) {
        const own = takes(ids, c), mid = x + own / 2;
        groups.push({ ids, x: mid, foot, wide: own + Math.min(gap, 40) });
        ids.forEach((id, n) => boxes.push([id, [mid + (n - ids.length / 2) * c, foot - high, c, high]]));
        x += own + gap;
      }
    });
    return { w, h: lines.length * (high + UNDER) + 24, high, groups, level: false, columns: 1, rim: RIM.towers, order: boxes.map(b => b[0]), boxes };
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

  root.LRFMapLay = { read, whole, open, openRows, ranks, shorter, THICK };
})(window);

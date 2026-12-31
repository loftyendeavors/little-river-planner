/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* A new farm's first plan: the crops the grower named, shared over the beds that stand empty.
 *
 * Each crop goes in on the engine's own first safe day for it in that ground, from today on, the weeks its plants are raised counted. What
 * needs warm ground and is raised in trays has the houses first; everything else has the field first. The beds are shared evenly and what
 * is left over stays open. No figure is made up here: a crop whose days no source gives is left out, and says so.
 *
 * No DOM and no storage in this file. It runs in the browser and in Node.
 *
 *   LRFFirstPlan.cropFor(plan, lib, id)       { id, record, own }: the crop as the plan would hold it. own: it is there already
 *   LRFFirstPlan.held(plan, lib, id)          why the crop can't be in a first plan, or ''
 *   LRFFirstPlan.draft(plan, lib, { crops, today, counts, again })
 *     crops: ids in the order chosen. counts: beds asked for, by id. again: the second sowing was said yes to
 *     -> { rows: [{ id, name, count, beds: [{ bed, p, r }], first, last, open, frost, more }], left: [{ id, name, why }], total, open,
 *          first, last, offer, records, plantings }
 *     open: no source says how long it is picked, so `last` is not known. more: another open bed takes it
 *     offer: one crop that goes in again where a bed opens: { was: the crop before it, id, name, day, first, last, beds: [{ bed, p, r }] }, or null
 *   LRFFirstPlan.read(lib, text)              the crops named in a list that was typed, pasted or said: { ids, lost: [words no crop has] }
 *   LRFFirstPlan.jobs(rows)                   what is to be done, by day: [{ day, kind: 'tray' | 'bed' | 'set', names, ids }]
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine.js'), require('./rails.js'), require('./succession.js'), require('./commoncrops.js'));
  else root.LRFFirstPlan = factory(root.LRFEngine, root.LRFRails, root.LRFSuccession, root.LRFCommonCrops);
})(typeof self !== 'undefined' ? self : this, function (E, Rails, S, Common) {
  'use strict';
  const LONG = 180;   // days from planting to the first pick past which a crop is not one of this season's: garlic, tulips
  const WHY = {
    years: 'It stays in the ground for years. Put it in on your Map.', days: 'No source gives its days. Set them in Crops first.', long: 'It is planted in fall and picked the next year.',
    late: 'Too late to pick before the season ends.', full: 'No bed is left for it.', tray: 'Trays of microgreens have their own page.', gone: 'Not found.'
  };
  const minDate = list => new Date(Math.min(...list)), maxDate = list => new Date(Math.max(...list));
  const natural = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true });
  /** A crop's name to compare by: a name and its plural are one crop, so a farm's own Shallot is the wall's Shallots. */
  const plainName = text => String(text || '').trim().toLowerCase().replace(/ies$/, 'y').replace(/s$/, '').replace(/e$/, '');

  function cropFor(plan, lib, id) {
    const has = c => c.id === id, mine = plan.crops || [], common = Common.record(id);
    const own = mine.find(has) || (lib.crops || []).find(has) || (common && mine.find(c => plainName(c.name) === plainName(common.name)));
    return own ? { id: own.id, record: null, own: true } : common ? { id, record: common, own: false } : null;
  }
  /** The plan with the records of its new crops in it, worked out. */
  function engineWith(plan, lib, crops, plantings) {
    const records = crops.filter(c => c.record).map(c => c.record);
    return E.create({ ...plan, crops: [...(plan.crops || []), ...records], ...(plantings ? { plantings: [...(plan.plantings || []), ...plantings] } : {}) }, lib);
  }
  const days = crop => (typeof crop.dtm === 'number' && crop.dtm > 0 ? crop.dtm : 0);
  const endless = crop => !(crop.hw > 0) && !(crop.yieldDays > 0);
  function heldBack(crop) {
    if (!crop) return WHY.gone;
    if (crop.micro) return WHY.tray;
    if (crop.perennial) return WHY.years;
    if (!days(crop)) return WHY.days;
    return days(crop) >= LONG ? WHY.long : '';
  }
  function held(plan, lib, id) {
    const c = cropFor(plan, lib, id);
    return heldBack(c && (c.record || { ...(lib.crops || []).find(x => x.id === c.id), ...(plan.crops || []).find(x => x.id === c.id) }));
  }

  /**
   * The empty beds, with the day each opens. The year's last crops may hold their ground some days into January while it is cleared, so an
   * opening runs to the end of that month; what is picked still has to be picked in the plan's year (`day`).
   * Ground under cover with no heat opens as far ahead of the field's cool crops as the plan says its frost lies ahead of the field's.
   */
  function empties(eng, all) {
    const year = +eng.plan.settings.year, to = `${year + 1}-01-31`, cool = `${year}-${eng.plan.settings.firstCoolField || '04-15'}`;
    const out = [];
    for (const garden of eng.plan.gardens || []) {
      if (garden.active === false) continue;
      const ahead = garden.type === 'field' ? 0 : garden.frostOffset || 0;
      out.push(...S.openings(eng, { empty: true, to, gardenIds: [garden.id], unheatedFrom: E.d2s(E.addDays(E.s2d(cool), -ahead)) }).filter(o => o.whole && (all || !eng.plantingsIn(o.bed.id).length)));
    }
    return out;
  }
  /** The first day a crop goes into an opening and is picked in the plan's year; or null. */
  function dayIn(eng, o, crop, today) {
    const t = S.firstDay(eng, o, crop, null, today);
    return t.ok && t.r.harvestDays > 0 && t.r.last.getFullYear() === +eng.plan.settings.year ? t : null;
  }
  /** The planting as the planner itself would put it there; null where its rails refuse the whole bed. */
  function put(eng, bed, cropId, date) {
    const got = Rails.propose(eng, { cropId }, { bedId: bed.id, date });
    return got.state === 'ok' ? { bed, p: got.p, r: got.r } : null;
  }

  /** Whether every crop can have the beds it wants (`want`) in gardens that take it, with `room` beds open in each. A crop may be moved to its other ground to make way. */
  function fits(rows, room) {
    const free = new Map(room), stands = new Map(rows.map(row => [row, new Map()]));
    const step = (row, g, by) => stands.get(row).set(g, (stands.get(row).get(g) || 0) + by);
    const find = (row, seen) => {
      const mine = [...row.at.keys()].filter(g => !seen.has(g)), open = mine.find(g => free.get(g) > 0);
      if (open !== undefined) {
        free.set(open, free.get(open) - 1);
        step(row, open, 1);
        return true;
      }
      for (const g of mine) {
        seen.add(g);
        for (const other of rows) {
          if (other === row || !(stands.get(other).get(g) > 0) || !find(other, seen)) continue;
          step(other, g, -1);
          step(row, g, 1);
          return true;
        }
      }
      return false;
    };
    return rows.every(row => Array.from({ length: row.want }).every(() => find(row, new Set())));
  }
  /**
   * The beds, shared among the crops that can stand in them. The first named have a bed each as far as the ground goes; then each has one more
   * in turn, up to an even share or what the grower asked for. Gives the crops that have a bed, each with its beds in each garden (`ground`).
   */
  function share(rows, beds, gardens, counts) {
    const room = new Map([...gardens.keys()].map(g => [g, beds.filter(o => o.bed.gardenId === g).length])), placed = [];
    for (const row of rows) {
      row.want = 1;
      if (fits([...placed, row], room)) placed.push(row);
    }
    const even = placed.length ? Math.floor(beds.length / placed.length) : 0, most = row => (Object.hasOwn(counts, row.id) ? counts[row.id] : even);
    for (let still = placed; still.length;) {
      still = still.filter(row => {
        if (row.want >= most(row)) return false;
        row.want++;
        if (fits(placed, room)) return true;
        row.want--;
        return false;
      });
    }
    // which ground: the hardest to place first, and of each the ground it does best in, as long as the others still have theirs
    const covered = g => gardens.get(g).type !== 'field', size = row => [...row.at.keys()].reduce((n, g) => n + room.get(g), 0);
    const waiting = [...placed].sort((a, b) => a.turn - b.turn || size(a) - size(b) || rows.indexOf(a) - rows.indexOf(b));
    for (const row of [...waiting]) {
      row.ground = new Map();
      for (const g of [...row.at.keys()].sort((a, b) => (covered(a) === covered(b) ? 0 : covered(a) === row.houses ? -1 : 1))) {
        const open = room.get(g), want = row.want;
        for (let n = Math.min(open, want); n > 0; n--) {
          room.set(g, open - n);
          row.want = want - n;
          if (fits(waiting, room)) {
            row.ground.set(g, n);
            break;
          }
          room.set(g, open);
          row.want = want;
        }
      }
      waiting.shift();
    }
    return placed;
  }

  function draft(plan, lib, { crops: ids, today, counts = {}, again = false }) {
    const asked = ids.map(id => ({ asked: id, ...cropFor(plan, lib, id) })), eng = engineWith(plan, lib, asked);
    const beds = empties(eng), gardens = new Map(beds.map(o => [o.bed.gardenId, eng.gardenOf(o.bed)])), left = [], rows = [];
    const takes = (row, o) => row.at.has(o.bed.gardenId);
    for (const { id, asked: from } of asked) {
      const crop = id && eng.crop(id), name = crop ? crop.name : from, why = heldBack(crop);
      if (why) {
        left.push({ id: from, name, why });
        continue;
      }
      // the days hang on the garden, not on which of its beds
      const at = new Map([...gardens.keys()].map(g => [g, dayIn(eng, beds.find(o => o.bed.gardenId === g), crop, today)]).filter(x => x[1]));
      if (!at.size) {
        left.push({ id: from, name, why: beds.length ? WHY.late : WHY.full });
        continue;
      }
      const warm = crop.fieldSeason === 'warm' || crop.frostTender === true;
      rows.push({ id: from, cropId: id, name, crop, at, first: null, turn: warm ? crop.method === 'TP' ? 0 : 1 : 2, houses: warm && crop.method === 'TP', beds: [], open: endless(crop), frost: '', count: 0 });
    }
    const placed = share(rows, beds, gardens, counts);
    for (const row of rows) if (!placed.includes(row)) left.push({ ...pickOut(row), why: WHY.full });

    // in each garden the crops stand in the order they were named, and what is open stands together at the end
    for (const g of gardens.keys()) {
      const line = beds.filter(o => o.bed.gardenId === g).sort((a, b) => natural(a.bed.bed, b.bed.bed));
      for (const row of placed) for (let n = row.ground.get(g) || 0; n > 0; n--) {
        const got = put(eng, line.shift().bed, row.cropId, E.s2d(row.at.get(g).p.date));
        if (got) row.beds.push({ ...got, frost: row.at.get(g).frost || '' });
      }
    }
    const planted = placed.filter(row => row.beds.length), taken = new Set(planted.flatMap(row => row.beds.map(x => x.bed.id))), open = beds.filter(o => !taken.has(o.bed.id));
    for (const row of placed) if (!row.beds.length) left.push({ ...pickOut(row), why: WHY.full });
    const done = planted.map(row => ({ ...pickOut(row), cropId: row.cropId, count: row.beds.length, beds: row.beds, open: row.open, more: open.some(o => takes(row, o)),
      first: minDate(row.beds.map(x => x.r.first)), last: maxDate(row.beds.map(x => x.r.last)), frost: (row.beds.find(x => x.frost) || {}).frost || '' }));
    const plantings = done.flatMap(row => row.beds.map(x => x.p)), offer = secondSowing(plan, lib, asked, planted, plantings, today);
    const use = new Set([...done.map(r => r.cropId)]);
    return { rows: done, left, full: !beds.length, total: taken.size, open: open.map(o => o.bed), first: done.length ? minDate(done.map(r => r.first)) : null, last: done.length ? maxDate(done.map(r => r.last)) : null, offer,
      records: asked.filter(c => c.record && use.has(c.id)).map(c => c.record), plantings: again && offer ? plantings.concat(offer.beds.map(x => x.p)) : plantings };
  }
  const pickOut = row => ({ id: row.id, name: row.name });

  /**
   * One offer: the first ground to open again behind a crop whose picking has a known end, and the first crop, in the order named, that is
   * picked whole there before the season is over. Not the same crop, nor one of its family while another will do.
   */
  function secondSowing(plan, lib, asked, rows, plantings, today) {
    if (!plantings.length) return null;
    const eng = engineWith(plan, lib, asked, plantings), mine = new Map(rows.map(r => [r.cropId, r]));
    const opens = empties(eng, true).filter(o => o.after && mine.has(o.after.p.cropId) && !mine.get(o.after.p.cropId).open && !o.before).sort((a, b) => a.from - b.from);
    for (const o of opens) {
      const was = mine.get(o.after.p.cropId), same = r => r.crop.family && r.crop.family === was.crop.family;
      for (const row of [...rows].sort((a, b) => same(a) - same(b))) {
        const t = row === was || row.open ? null : dayIn(eng, o, row.crop, today);
        if (!t || t.frost) continue;
        const beds = opens.filter(x => +x.from === +o.from && x.after.p.cropId === was.cropId && x.bed.gardenId === o.bed.gardenId).map(x => put(eng, x.bed, row.cropId, E.s2d(t.p.date))).filter(Boolean);
        if (beds.length) return { was: was.id, id: row.id, name: row.name, day: o.from, first: t.r.first, last: t.r.last, beds };
      }
    }
    return null;
  }

  // ── the names of crops, as a grower writes or says them ──
  const one = w => (/[^aeiou]ies$/.test(w) ? w.replace(/ies$/, 'y') : /(?:sh|ch|x|ss|o)es$/.test(w) ? w.slice(0, -2) : w.length > 3 ? w.replace(/s$/, '') : w);
  const words = text => String(text || '').normalize('NFD').replace(/[\u0300-\u036f’']/g, '').toLowerCase().replace(/\([^)]*\)/g, ' ').split(/[^a-z0-9]+/).filter(Boolean).map(one);
  // one word that growers use for the plainest of its kind
  const SHORT = { lettuce: 'lettuce_head', beans: 'bean_bush', peas: 'pea', corn: 'corn', squash: 'summer_squash', onions: 'onion', cabbage: 'cabbage' };
  const books = new WeakMap();
  function book(lib) {
    if (books.has(lib)) return books.get(lib);
    const out = new Map(), add = (name, id) => {
      const k = words(name).join(' ');
      if (k && !out.has(k)) out.set(k, id);
    };
    const all = Common.wall.flatMap(g => g.crops), known = new Map((lib.crops || []).map(c => [c.id, c]));
    for (const c of all) if (!(known.get(c.id) || {}).micro) add(c.name, c.id);
    for (const c of all) if (!(known.get(c.id) || { micro: true }).micro) add(known.get(c.id).name, c.id);
    for (const [name, id] of Object.entries(SHORT)) add(name, id);
    books.set(lib, out);
    return out;
  }
  function read(lib, text) {
    const names = book(lib), ids = [], lost = [];
    for (const part of String(text || '').split(/[\n,;•·\t]+|&|\band\b/i)) {
      const said = words(part), before = ids.length;
      let any = false;
      for (let i = 0; i < said.length;) {
        const n = [4, 3, 2, 1].find(k => i + k <= said.length && names.has(said.slice(i, i + k).join(' ')));
        if (n) {
          const id = names.get(said.slice(i, i + n).join(' '));
          any = true;
          if (!ids.includes(id)) ids.push(id);
        }
        i += n || 1;
      }
      if (!any && ids.length === before && said.some(w => /[a-z]/.test(w))) lost.push(part.trim());
    }
    return { ids, lost };
  }

  /** What is to be done, a line for each day and kind of work. `beds` as the draft gives them, or plantings read back from the plan with their dates. */
  function jobs(items) {
    const by = new Map();
    const add = (date, kind, crop) => {
      const day = E.d2s(date), k = `${day} ${kind}`;
      if (!by.has(k)) by.set(k, { day, kind, ids: [], names: [] });
      const job = by.get(k);
      if (!job.ids.includes(crop.id)) {
        job.ids.push(crop.id);
        job.names.push(crop.name);
      }
    };
    for (const { r } of items) {
      if (r.sow) add(r.sow, 'tray', r.c);
      add(r.field, r.sow || r.boughtIn || r.bulbs > 0 || r.c.method === 'TP' ? 'set' : 'bed', r.c);   // strawberries come as plants, with no weeks in trays
    }
    const order = ['tray', 'bed', 'set'];
    return [...by.values()].sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : order.indexOf(a.kind) - order.indexOf(b.kind)));
  }

  return { cropFor, held, draft, read, jobs };
});

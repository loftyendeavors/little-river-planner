/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/**
 * The tray map: one day's tray sowings as the physical trays they fill. It reads the lines js/sowview.js works out (one line is
 * one act of sowing, with the rows it takes of the trays it shares) and says which rows of which tray each variety takes, what the
 * day needs of trays, mix and seed, and where a label stands beside a drawn tray. It draws nothing and changes nothing:
 * js/nurseryweek.js draws it on the Nursery's This week, js/nurserysheet.js on paper, js/traymapview.js in small everywhere else.
 */
(function (root) {
  'use strict';
  const whole = n => Math.max(0, Math.ceil(+n - 1e-9));
  const inTrays = l => !!l && (l.kind === 'plugs' || l.kind === 'rockwool');
  const stateOf = l => (l.skipped ? 'skipped' : l.state === 'done' ? 'done' : 'open');
  const nameOf = l => l.name || (l.variety && l.variety.name) || (l.crop && l.crop.name) || '';
  /** Can its rows be drawn: a tray with a grid, sown in whole rows. Pots, a tray with no rows said, and a part row are listed, not drawn. */
  function gridOf(l) {
    const b = l.batch, tray = b && ((l.group && l.group.tray) || b.tray);
    if (!b || b.medium === 'pots' || !tray || !(tray.rows > 0) || !(tray.columns > 0) || !Number.isInteger(b.rowsSown) || !(b.rowsSown > 0)) return null;
    return tray;
  }

  /** The days with a sowing in trays, in order. */
  const days = lines => [...new Set(lines.filter(inTrays).map(l => l.date))].sort();

  /**
   * The trays of one day's lines, in the order the lines are listed: [{ n, at, of, cells, rows, cols, wool, name, crops, parts, emptyFrom }].
   * `n` counts the day's trays from the first. `at` of `of` counts the trays one sowing, or the sowings that share, fill: the number
   * Tasks gives a row ("sheet 1, rows 8–14"), so it is the one said.
   * A part is one variety's rows on one tray: { key, line, name, crop, from, to (rows, counted from 1), cells, amount, unit, state,
   * before, after, first, sown } — `before` and `after` say that the same sowing runs on from the tray before or onto the next; `first` is
   * how many of its rows come before these, and `sown` how many of these are sown where it was stopped part-way.
   * `rest` holds the lines that are sown in trays or pots but cannot be drawn row by row.
   */
  function dayTrays(lines) {
    const sets = new Map(), rest = [];
    for (const l of lines.filter(inTrays)) {
      const tray = gridOf(l);
      if (!tray) { rest.push(l); continue; }
      const g = l.group || null, key = g ? 'g:' + g.id : 'l:' + l.key;
      if (!sets.has(key)) sets.set(key, { tray, n: whole(g ? g.trays : l.batch.trays), off: (g && g.trayOffset) || 0, of: (g && g.of) || 0, wool: l.kind === 'rockwool', parts: [] });
      // a line that shares trays was told its rows (js/sowview.js); one sown by itself starts its own tray at row 1
      sets.get(key).parts.push({ line: l, from: g && Number.isInteger(l.rowsFrom) ? l.rowsFrom : 0, to: g && Number.isInteger(l.rowsTo) ? l.rowsTo : l.batch.rowsSown });
    }
    const maxOf = new Map();
    for (const [key, set] of sets) {
      const per = set.tray.rows, used = Math.max(Math.ceil(Math.max(...set.parts.map(p => p.to)) / per), 1);
      set.used = used;
      const base = key.endsWith('|open') ? key.slice(0, -5) : key;
      maxOf.set(base, Math.max(maxOf.get(base) || 0, used + set.off, set.of));   // a set sown over days says its last tray's number itself (js/engine.js)
    }
    const trays = [];
    for (const [key, set] of sets) {
      const per = set.tray.rows, cols = set.tray.columns, off = set.off, used = set.used;
      const base = key.endsWith('|open') ? key.slice(0, -5) : key;
      const total = maxOf.get(base) || (used + off);
      for (let k = 0; k < used; k++) {
        const a = k * per, b = a + per, parts = [];
        for (const p of set.parts) {
          if (p.to <= a || p.from >= b) continue;
          const from = Math.max(p.from, a) - a + 1, to = Math.min(p.to, b) - a, rows = to - from + 1, l = p.line, all = (p.to - p.from) * cols, first = Math.max(p.from, a) - p.from;
          const share = all > 0 ? rows * cols / all : 0;
          const st = stateOf(l);
          const amt = l.amount > 0 ? l.amount * share : 0;
          const sown = st === 'open' && l.rowsIn > 0 ? Math.min(rows, Math.max(0, l.rowsIn - first)) : 0;
          const openAmt = l.rowsIn > 0 && st === 'open' ? amt * (rows - sown) / rows : l.openAmount != null ? l.openAmount * share : (st === 'open' ? amt : 0);
          const doneAmt = l.rowsIn > 0 && st === 'open' ? amt * sown / rows : l.doneAmount != null ? l.doneAmount * share : (st === 'done' ? amt : 0);
          const skipAmt = l.skippedAmount != null ? l.skippedAmount * share : (st === 'skipped' ? amt : 0);
          parts.push({
            key: l.key,
            line: l,
            name: nameOf(l),
            crop: l.crop ? l.crop.name : '',
            from,
            to,
            cells: rows * cols,
            amount: amt,
            openAmount: openAmt,
            doneAmount: doneAmt,
            skippedAmount: skipAmt,
            partial: l.state === 'part' || !!l.begun,
            first,
            sown,
            unit: l.unit || 'seeds',
            state: sown === rows ? 'done' : st,   // a tray filled before the grower stopped on a later one
            before: p.from < a,
            after: p.to > b,
          });
        }
        if (!parts.length) continue;
        parts.sort((x, y) => x.from - y.from);
        const last = parts[parts.length - 1].to;
        trays.push({ n: trays.length + 1, at: k + 1 + off, of: total, id: set.tray.id || 'tray-' + set.tray.cells, cells: set.tray.cells, rows: per, cols, wool: set.wool, name: set.tray.name || '',
          crops: [...new Set(parts.map(p => p.crop).filter(Boolean))], parts, emptyFrom: last < per ? last + 1 : null });
      }
    }
    return { trays, rest };
  }

  function traySlots(l) {
    const g = l && l.group;
    const tray = g && g.tray;
    const per = tray && tray.rows > 0 ? tray.rows : tray && tray.cells > 0 && tray.columns > 0 ? tray.cells / tray.columns : 0;
    if (!g || !(per > 0) || !Number.isInteger(l.rowsFrom) || l.rowsFrom < 0 || !Number.isInteger(l.rowsTo) || !(l.rowsTo > l.rowsFrom)) return null;
    const out = [];
    const start = Math.floor(l.rowsFrom / per);
    const end = Math.floor((l.rowsTo - 1) / per);
    for (let i = start; i <= end; i++) out.push(i);
    return out;
  }
  /** How many physical trays or sheets a set of lines still occupies in a shared tray group. */
  function groupTrays(g, groupLines) {
    if (!g) return 0;
    const slots = new Set();
    for (const l of groupLines) {
      const part = traySlots(l);
      if (!part) return whole(g.trays);
      for (const s of part) slots.add(s);
    }
    const n = slots.size;
    return g.trays > 0 ? Math.min(whole(g.trays), n) : n;
  }

  /**
   * The trays that hold some plantings, from the sowings that filled them (#783): what a crew carries to harden them off.
   * `lines` are every sowing line, `ids` the plantings. Gives { sowings: [{ line, trays: [{ id, at }], others }], all }:
   * `id` names one physical tray, the same for every job that stands in it (another day's or batch's tray has another id, though
   * it may be numbered alike); `at` is its number as the sowing's row says it, null where its rows are not known; `others` are the
   * sowings that share those trays; `all` says every planting was found in a sowing
   * and its trays could be told; `part` that a sowing holds others too (its rows are then not theirs).
   */
  function standing(lines, ids) {
    const want = new Set(ids), found = new Set(), sets = new Map(), sowings = [];
    let unplaced = false;
    const sown = lines.filter(l => inTrays(l) && l.batch && l.batch.medium !== 'pots');
    const setOf = l => (l.group ? 'g:' + (l.group.set || l.group.id.replace(/\|open$/, '')) : 'l:' + l.key);
    for (const l of sown) {
      const mine = l.members.filter(m => want.has(m.p.id));
      if (!mine.length) continue;
      for (const m of mine) found.add(m.p.id);
      const set = setOf(l);
      if (!sets.has(set)) sets.set(set, sown.filter(x => setOf(x) === set));
      const on = dayTrays(sets.get(set)).trays.filter(t => t.parts.some(p => p.line === l));
      const trays = on.length ? on.map(t => ({ id: `${set}|${t.at}`, at: t.at }))
        : Array.from({ length: whole((l.group || l.batch).trays) }, (_, i) => ({ id: `${set}|${i + 1}`, at: null }));
      const near = on.length ? on.flatMap(t => t.parts.map(p => p.line)) : sets.get(set);
      // only some of a sowing's plantings: which of its several trays are theirs is not recorded, so none are claimed
      const part = mine.length < l.members.length;
      if (part && trays.length > 1) unplaced = true;
      sowings.push({ line: l, part, trays, others: [...new Set(near)].filter(x => x !== l && !x.skipped) });
    }
    return { sowings, all: found.size === want.size && !unplaced };
  }

  /**
   * What the day takes, whatever is already ticked: trays and rockwool sheets by size (those shared by several sowings once, as
   * Tasks' "Trays to fill" counts them), cubic feet and bags of mix, and seed by variety.
   * mixEach(id) is cubic feet for one tray of that id, or null where there is no figure; bagCuFt is the grower's bag.
   */
  function materials(lines, mixEach, bagCuFt) {
    const sizes = new Map(), seen = new Set(), seeds = new Map();
    const byGroup = new Map();
    const active = lines.filter(x => inTrays(x) && !x.skipped);
    for (const l of active) {
      const b = l.batch;
      if (!b || b.medium === 'pots' || !l.group) continue;
      const list = byGroup.get(l.group.id) || [];
      list.push(l);
      byGroup.set(l.group.id, list);
    }
    let mix = 0, unsaid = 0, trays = 0, sheets = 0, pots = 0;
    for (const l of active) {
      const seedAmt = (l.state === 'part' || l.begun) && l.openAmount != null ? l.openAmount
        : l.state === 'done' && l.doneAmount > 0 && l.doneAmount < l.amount ? l.doneAmount
          : l.amount;
      if (seedAmt > 0) {
        const id = (l.variety ? 'v:' + l.variety.id : 'c:' + (l.crop && l.crop.id)) + '|' + (l.unit || 'seeds');
        const row = seeds.get(id) || { name: nameOf(l), crop: l.crop ? l.crop.name : '', amount: 0, unit: l.unit || 'seeds', key: l.key };
        row.amount += seedAmt;
        seeds.set(id, row);
      }
      const b = l.batch;
      if (!b) continue;
      if (b.medium === 'pots') {
        pots += whole(l.state === 'part' && l.openCells != null ? l.openCells : b.cells);
        continue;
      }
      const g = l.group || null, key = g ? 'g:' + g.id : 'l:' + l.key;
      if (seen.has(key)) continue;
      seen.add(key);
      const n = g ? groupTrays(g, byGroup.get(g.id) || []) : whole(b.trays);
      const cells = (g || b).tray.cells;
      const wool = l.kind === 'rockwool';
      const id = (wool ? 'w' : 't') + cells;
      if (!(n > 0)) continue;
      const row = sizes.get(id) || { cells, wool, n: 0 };
      row.n += n; sizes.set(id, row);
      if (wool) { sheets += n; continue; }
      trays += n;
      const each = mixEach ? mixEach('tray-' + cells) : null;
      if (each == null) unsaid += n; else mix += n * each;
    }
    const bag = bagCuFt > 0 ? bagCuFt : 0;
    return { sizes: [...sizes.values()].sort((a, b) => (a.wool ? 1 : 0) - (b.wool ? 1 : 0) || b.n - a.n || b.cells - a.cells), trays, sheets, pots,
      mix, mixUnsaid: unsaid, bag, bags: mix > 0 && bag ? Math.ceil(mix / bag - 1e-9) : 0, seeds: [...seeds.values()] };
  }

  /**
   * Where each label stands beside a drawn tray: level with its rows where there is room, pushed apart where rows are few.
   * items: [{ mid (the middle of its rows), h (the label's height), a (from the label's top to the point the line meets; its
   * middle when not given) }], top to bottom. Sets `top` on each and gives the list back.
   */
  function place(items, height, gap) {
    let y = 0;
    for (const it of items) { if (it.a == null) it.a = it.h / 2; it.top = Math.max(it.mid - it.a, y); y = it.top + it.h + gap; }
    let floor = height;
    for (let i = items.length - 1; i >= 0; i--) { const it = items[i]; if (it.top + it.h > floor) it.top = floor - it.h; floor = it.top - gap; }
    if (items.length && items[0].top < 0) { let y2 = 0; for (const it of items) { it.top = Math.max(it.top, y2); y2 = it.top + it.h + gap; } }
    return items;
  }

  const api = { days, dayTrays, materials, place, inTrays, gridOf, groupTrays, standing };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.LRFTrayMap = api;
})(typeof window !== 'undefined' ? window : globalThis);

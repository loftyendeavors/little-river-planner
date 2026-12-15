/**
 * The tray map: one day's tray sowings as the physical trays they fill. It reads the lines js/sowview.js works out (one line is
 * one act of sowing, with the rows it takes of the trays it shares) and says which rows of which tray each variety takes, what the
 * day needs of trays, mix and seed, and where a label stands beside a drawn tray. It draws nothing and changes nothing:
 * js/traymapview.js draws it on the Nursery's Week page and prints it as the sowing report.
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
   * before, after } — `before` and `after` say that the same sowing runs on from the tray before or onto the next.
   * `rest` holds the lines that are sown in trays or pots but cannot be drawn row by row.
   */
  function dayTrays(lines) {
    const sets = new Map(), rest = [];
    for (const l of lines.filter(inTrays)) {
      const tray = gridOf(l);
      if (!tray) { rest.push(l); continue; }
      const g = l.group || null, key = g ? 'g:' + g.id : 'l:' + l.key;
      if (!sets.has(key)) sets.set(key, { tray, n: whole(g ? g.trays : l.batch.trays), wool: l.kind === 'rockwool', parts: [] });
      // a line that shares trays was told its rows (js/sowview.js); one sown by itself starts its own tray at row 1
      sets.get(key).parts.push({ line: l, from: g && Number.isInteger(l.rowsFrom) ? l.rowsFrom : 0, to: g && Number.isInteger(l.rowsTo) ? l.rowsTo : l.batch.rowsSown });
    }
    const trays = [];
    for (const set of sets.values()) {
      const per = set.tray.rows, cols = set.tray.columns, used = Math.ceil(Math.max(...set.parts.map(p => p.to)) / per);
      for (let k = 0; k < Math.max(used, 1); k++) {
        const a = k * per, b = a + per, parts = [];
        for (const p of set.parts) {
          if (p.to <= a || p.from >= b) continue;
          const from = Math.max(p.from, a) - a + 1, to = Math.min(p.to, b) - a, rows = to - from + 1, l = p.line, all = (p.to - p.from) * cols;
          parts.push({ key: l.key, line: l, name: nameOf(l), crop: l.crop ? l.crop.name : '', from, to, cells: rows * cols,
            amount: all > 0 && l.amount > 0 ? l.amount * rows * cols / all : 0, unit: l.unit || 'seeds', state: stateOf(l), before: p.from < a, after: p.to > b });
        }
        if (!parts.length) continue;
        parts.sort((x, y) => x.from - y.from);
        const last = parts[parts.length - 1].to;
        trays.push({ n: trays.length + 1, at: k + 1, of: Math.max(used, 1), id: set.tray.id || 'tray-' + set.tray.cells, cells: set.tray.cells, rows: per, cols, wool: set.wool, name: set.tray.name || '',
          crops: [...new Set(parts.map(p => p.crop).filter(Boolean))], parts, emptyFrom: last < per ? last + 1 : null });
      }
    }
    return { trays, rest };
  }

  /**
   * What the day takes, whatever is already ticked: trays and rockwool sheets by size (those shared by several sowings once, as
   * Tasks' "Trays to fill" counts them), cubic feet and bags of mix, and seed by variety.
   * mixEach(id) is cubic feet for one tray of that id, or null where there is no figure; bagCuFt is the grower's bag.
   */
  function materials(lines, mixEach, bagCuFt) {
    const sizes = new Map(), seen = new Set(), seeds = new Map();
    let mix = 0, unsaid = 0, trays = 0, sheets = 0, pots = 0;
    for (const l of lines.filter(x => inTrays(x) && !x.skipped)) {
      if (l.amount > 0) {
        const id = (l.variety ? 'v:' + l.variety.id : 'c:' + (l.crop && l.crop.id)) + '|' + (l.unit || 'seeds');
        const row = seeds.get(id) || { name: nameOf(l), crop: l.crop ? l.crop.name : '', amount: 0, unit: l.unit || 'seeds', key: l.key };
        row.amount += l.amount; seeds.set(id, row);
      }
      const b = l.batch;
      if (!b) continue;
      if (b.medium === 'pots') { pots += whole(b.cells); continue; }
      const g = l.group || null, key = g ? 'g:' + g.id : 'l:' + l.key;
      if (seen.has(key)) continue;
      seen.add(key);
      const n = whole(g ? g.trays : b.trays), cells = (g || b).tray.cells, wool = l.kind === 'rockwool', id = (wool ? 'w' : 't') + cells;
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

  const api = { days, dayTrays, materials, place, inTrays };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.LRFTrayMap = api;
})(typeof window !== 'undefined' ? window : globalThis);

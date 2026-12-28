/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — a tower's ports: which kind of tower it is, which ports a crop uses, how varieties share towers.
 *
 * A tower is a column of sections with the same number of ports in each. Ports are numbered from the top section down, and round
 * each section: port 0 to 3 are the top section's, 4 to 7 the next one's. A planting may say which of them it holds:
 *
 *   ports: { v: 1, scheme: 'all' | 'two' | 'twoUp', from, to }   whole sections, the first and the last counted from 1 at the top
 *   ports: { v: 1, scheme: 'own', at: [0, 1, 5] }                the ports themselves
 *
 *   all     every port of its sections
 *   two     two a section, in opposite ports. The pair turns as it goes down, so that no plant stands right over another
 *   twoUp   the same, with the tower's lowest section left empty: big slow roots there reach the tub
 *   own     the grower's own ports
 *
 * A planting that says nothing holds the whole tower. Nothing here touches the page or the plan.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LRFTowers = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const whole = v => typeof v === 'number' && Number.isInteger(v);
  const SOURCE = Object.freeze({ name: 'Agrotonomy', url: 'https://agrotonomy.com', read: '2026-12-23' });

  // The sizes the maker sells. A high density tower has 8 small ports a section and 4 in one of them, so its count is 4 short.
  const kind = (density, sections, per, total) => Object.freeze({ density, sections, per, total });
  const KINDS = Object.freeze([kind('regular', 7, 4, 28), kind('regular', 9, 4, 36), kind('regular', 11, 4, 44), kind('regular', 13, 4, 52),
    kind('high', 13, 8, 100), kind('high', 17, 8, 132), kind('high', 21, 8, 164), kind('high', 25, 8, 196)]);
  /** What a tower of so many ports is: one of the maker's, or the grower's own count, read as 4 a section. */
  function kindOf(total) {
    const n = Math.max(1, Math.floor(+total || 0)), known = KINDS.find(k => k.total === n);
    return known || { density: null, sections: Math.ceil(n / 4), per: 4, total: n };
  }
  /** The words a tower's size is saved in, on its record's `type`. */
  const typeText = total => `${Math.floor(total)} Site`;

  const SCHEMES = Object.freeze(['all', 'two', 'twoUp', 'own']);
  /** The first port of a section's opposite pair. It steps one port round every second section. */
  const pairAt = (section, per) => Math.floor(section / 2) % Math.max(1, per / 2);
  /** The ports a record names on a tower of `total` ports, lowest number first; null where it says nothing that can be read. */
  function portsIn(rec, total) {
    if (!rec || typeof rec !== 'object' || rec.v !== 1 || !SCHEMES.includes(rec.scheme)) return null;
    const k = kindOf(total), out = [];
    if (rec.scheme === 'own') {
      if (!Array.isArray(rec.at)) return null;
      for (const n of new Set(rec.at)) if (whole(n) && n >= 0 && n < k.total) out.push(n);
      return out.length ? out.sort((a, b) => a - b) : null;
    }
    const from = rec.from == null ? 1 : rec.from, to = rec.to == null ? k.sections : rec.to;
    if (!whole(from) || !whole(to) || from < 1 || to < from) return null;
    for (let s = from - 1; s < Math.min(to, k.sections); s++) {
      if (rec.scheme === 'twoUp' && s === k.sections - 1) continue;
      const pair = pairAt(s, k.per);
      for (let i = 0; i < k.per; i++) {
        const n = s * k.per + i;
        if (n < k.total && (rec.scheme === 'all' || i % (k.per / 2) === pair)) out.push(n);
      }
    }
    return out.length ? out : null;
  }
  const countOf = (rec, total) => (portsIn(rec, total) || { length: null }).length;
  /** The sections a record reaches into, from 0 at the top. An opposite pair keeps its whole section: two crops never mix inside one. */
  function groundOf(rec, total) {
    const held = portsIn(rec, total);
    if (!held || rec.scheme === 'own' || rec.scheme === 'all') return held;
    const per = kindOf(total).per, out = [];
    for (const s of new Set(held.map(n => Math.floor(n / per)))) for (let i = 0; i < per; i++) if (s * per + i < total) out.push(s * per + i);
    return out;
  }
  /** Do two plantings want the same port? One that names no ports holds the whole tower, so it meets every other. */
  function meet(a, b, total) {
    const x = groundOf(a, total), y = groundOf(b, total);
    if (!x || !y) return true;
    const taken = new Set(x);
    return y.some(n => taken.has(n));
  }
  /** The ports none of these records holds. */
  function openPorts(records, total) {
    const taken = new Set();
    for (const rec of records) {
      const held = groundOf(rec, total);
      if (!held) return [];
      for (const n of held) taken.add(n);
    }
    return Array.from({ length: kindOf(total).total }, (_, n) => n).filter(n => !taken.has(n));
  }
  /** So many sections of a tower in one scheme. The whole tower is said without its sections, so that it is the whole of a tower of any size. */
  const sectionsOf = (scheme, first, count, total) => (count >= kindOf(total).sections ? { v: 1, scheme } : { v: 1, scheme, from: first + 1, to: first + count });
  /** A run of ports, as the record that says it: whole sections where it is whole sections, else the ports themselves. */
  function recordOf(first, count, total) {
    const { per, sections } = kindOf(total), end = first + count;
    if (first % per === 0 && (end % per === 0 || end === total)) return sectionsOf('all', first / per, (end === total ? sections : end / per) - first / per, total);
    return { v: 1, scheme: 'own', at: Array.from({ length: count }, (_, i) => first + i) };
  }

  // ── several varieties over several towers ──
  /** So many units over so many varieties, as evenly as whole units go, the first ones getting what is over. */
  const evenly = (units, n) => Array.from({ length: n }, (_, i) => Math.floor(units / n) + (i < units % n ? 1 : 0));
  /**
   * Which ports each variety takes. A variety fills whole towers first; only what is left over shares one, in the order given,
   * from the top down.
   *   towers     [{ id, total }], in the order they are filled
   *   varieties  [{ id, scheme?, plants? }]. Without `plants` on any of them the sections are shared out evenly
   *   exact      true shares ports, not whole sections: "14 ports to the basil". Only for varieties that use every port
   * Gives { towers: [{ id, total, parts: [{ id, ports, plants }] }], short: [{ id, plants }], open }: `short` is what found no room,
   * `open` the ports left empty.
   */
  function split(towers, varieties, { exact = false } = {}) {
    const list = varieties.map(v => ({ id: v.id, scheme: v.scheme && v.scheme !== 'own' ? v.scheme : 'all', plants: whole(v.plants) && v.plants >= 0 ? v.plants : null }));
    const byPort = exact && list.every(v => v.scheme === 'all');
    const room = towers.map(t => ({ id: t.id, total: kindOf(t.total).total, units: byPort ? kindOf(t.total).total : kindOf(t.total).sections, next: 0, parts: [] }));
    const unitPlants = (t, v, u) => (byPort ? 1 : countOf({ v: 1, scheme: v.scheme, from: u + 1, to: u + 1 }, t.total) || 0);
    const even = list.every(v => v.plants == null) ? evenly(room.reduce((n, t) => n + t.units, 0), list.length) : null;
    const left = list.map((v, i) => ({ v, units: even ? even[i] : null, plants: v.plants || 0 }));
    const wants = x => (x.units != null ? x.units > 0 : x.plants > 0);
    const give = (t, x) => {
      const start = t.next;
      let units = 0, plants = 0;
      while (t.next < t.units && wants(x)) {
        const n = unitPlants(t, x.v, t.next);
        t.next++;
        units++;
        plants += n;
        if (x.units != null) x.units--;
        else x.plants = Math.max(0, x.plants - n);
      }
      const ports = byPort ? recordOf(start, units, t.total) : sectionsOf(x.v.scheme, start, units, t.total);
      if (plants) t.parts.push({ id: x.v.id, ports, plants });
    };
    const fills = (t, x) => {
      if (x.units != null) return x.units >= t.units;
      let holds = 0;
      for (let u = 0; u < t.units; u++) holds += unitPlants(t, x.v, u);
      return x.plants >= holds;
    };
    for (const x of left) for (const t of room) if (t.next === 0 && wants(x) && fills(t, x)) give(t, x);
    for (const x of left) for (const t of room) if (t.next < t.units && wants(x)) give(t, x);
    const open = room.reduce((n, t) => n + openPorts(t.parts.map(p => p.ports), t.total).length, 0);
    return { towers: room.map(t => ({ id: t.id, total: t.total, parts: t.parts })), short: left.filter(x => x.units == null && x.plants > 0).map(x => ({ id: x.v.id, plants: x.plants })), open };
  }

  // ── rockwool sheets ──
  const SHEET_ROWS = 14;
  /** How sowings of one day stand in sheets, in whole rows: { rows, sheets, over (rows in the last, part-filled sheet), open (rows free in it) }. */
  function sheetsFor(rows, sheetRows = SHEET_ROWS) {
    const n = Math.max(0, Math.ceil(rows)), over = n % sheetRows;
    return { rows: n, sheets: Math.ceil(n / sheetRows), over, open: over ? sheetRows - over : 0 };
  }
  /**
   * The sheets saved by sowing two days' seed on one day: for a sowing whose last sheet is part-filled, the other sowing whose last
   * sheet has room for those rows. `others`: [{ id, day, rows }]. The nearest day first; null where none saves a sheet.
   */
  function saveSheet(lot, others, { days = 3, sheetRows = SHEET_ROWS } = {}) {
    const mine = sheetsFor(lot.rows, sheetRows), at = d => Date.parse(`${d}T00:00:00Z`) / 86400000;
    if (!mine.over) return null;
    const found = others.filter(o => o.id !== lot.id && Math.abs(at(o.day) - at(lot.day)) <= days).map(o => {
      const theirs = sheetsFor(o.rows, sheetRows), both = sheetsFor(mine.rows + theirs.rows, sheetRows);
      return { with: o.id, day: o.day, apart: Math.abs(at(o.day) - at(lot.day)), saves: mine.sheets + theirs.sheets - both.sheets, sheets: both.sheets };
    }).filter(x => x.saves > 0).sort((a, b) => a.apart - b.apart || String(a.with).localeCompare(String(b.with)));
    return found[0] || null;
  }

  // ── what the maker publishes, shown beside the grower's own figures and never put in their place ──
  const says = o => Object.freeze({ scheme: null, plants: null, days: null, seeds: null, ...o });
  const LETTUCE = says({ scheme: 'all', days: [21, 26], seeds: 1 }), HEAD = says({ scheme: 'twoUp', days: [60, 90] }), SLOW_HERB = says({ scheme: 'all', days: [45, 45] });
  const TOMATO = says({ plants: [12, 15] }), EGGPLANT = says({ plants: [15, 18] });
  const MAKER = Object.freeze({
    lettuce_head: LETTUCE, salanova: LETTUCE, little_gem: LETTUCE, arugula: says({ scheme: 'all', days: [21, 26] }),
    kale: says({ scheme: 'all' }), chard: says({ scheme: 'all' }),
    // its pages differ on basil's days (18 to 21, or about 6 weeks), so none is given
    basil: says({ scheme: 'all', seeds: 5 }), cilantro: says({ scheme: 'all', days: [35, 35] }), dill: SLOW_HERB, parsley: SLOW_HERB,
    cabbage: HEAD, cauliflower: says({ scheme: 'twoUp' }),
    tomato: TOMATO, tomato_cherry: TOMATO, cucumber: says({ plants: [15, 20] }), pepper: says({ plants: [20, 20], upTo: true }), eggplant: EGGPLANT, eggplant_asian: EGGPLANT
  });
  /** The maker's figures for a crop, with their source; null where it gives none. */
  const makerSays = cropId => (Object.prototype.hasOwnProperty.call(MAKER, cropId) ? { ...MAKER[cropId], source: SOURCE } : null);

  return { KINDS, SCHEMES, SOURCE, SHEET_ROWS, kindOf, typeText, portsIn, countOf, meet, openPorts, recordOf, split, sheetsFor, saveSheet, makerSays };
});

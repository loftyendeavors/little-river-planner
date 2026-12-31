/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — the Tasks view (view id "sow": it began as the Sowing view, then the Week view).
 *
 * The work of a day, or of a whole week, as the acts the grower performs, in two lists. Nursery is the raising of the
 * plant: a batch of plug trays filled for several beds, rockwool for the towers, the week's live trays, potting up,
 * hardening off. Field is planting, wherever the plant goes (beds, tunnels, greenhouses, towers, crates; bulbs, canes
 * and bought-in plants with the transplants), seed sown in the ground, and crates moved out.
 *
 * The page opens on today. A week of days across the top says what each day holds; a press shows that day, and any
 * date written at the top opens a calendar to go to any other. A tick records the task at once, on today; a task that
 * is late is asked the day it was really done, in a popup calendar that says what each day would move before it is
 * chosen. A recorded day is a fact: seed comes off stock, and a transplant sown or hardened off late goes out as many
 * days later (js/week.js). A task can be put off to another day on purpose, skipped, or given a note. Every change
 * says what it did, with Undo.
 *
 * On a phone the whole week is a card a day (js/today.js). The week prints as a sheet.
 *
 * The Nursery's This week (js/nurseryweek.js) shows the Nursery half of it by the tray that is filled. What stands there, and what a
 * press there records, comes from here (nursery(), record() and the calls beside them), so the two pages say and do the same. They
 * keep one day or week between them.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, SL = root.LRFSeedLib, T = root.LRFTrays, Thumbs = root.LRFThumbs, Bench = root.LRFBench, Week = root.LRFWeek;
  const { h, s, clear, add, num, day } = UI;
  const $ = UI.$;
  const d = iso => E.s2d(iso);
  const dayName = date => UI.dayLong(date).replace(/, \d{4}$/, '');
  const round6 = n => Math.round(n * 1e6) / 1e6;
  const plural = (n, one, many) => `${num(n)} ${n === 1 ? one : many || one + 's'}`;
  /** Seed as it is handled: a count, or a weight in grams up to a pound and pounds beyond. */
  const amountText = (n, unit) => unit === 'g' ? (!n ? '0 g' : n < 453.6 ? `${num(n, n < 10 ? 1 : 0)} g` : `${num(n / 453.592, 1)} lb`) : unit && unit !== 'seeds' ? `${num(n)} ${n === 1 ? unit.replace(/s$/, '') : unit}` : `${num(n)} seed${n === 1 ? '' : 's'}`;
  const seedQtyText = (n, unit) => unit === 'g' ? (!n ? '0 g' : `${num(n, Number.isInteger(n) ? 0 : 1)} g`) : amountText(n, unit);
  const bareQtyText = (n, unit) => (unit === 'g' ? seedQtyText(n, unit) : num(n));

  // In the order the sections are drawn.
  const KINDS = [
    ['plugs', 'Seedling trays', 'Plug trays sown in the greenhouse for transplanting. Plantings of one variety with one schedule are sown as one batch.'],
    ['rockwool', 'Tower seedlings', 'Rockwool sown for the towers.'],
    ['live', 'Live trays', 'Whole trays sown to the weekly demand under Live trays, in the Nursery view.'],
    ['direct', 'Sown in the ground', 'Seed that goes straight into a bed or a container.']
  ];
  // The rest of a planting's jobs, in the order they are drawn after the sowing.
  const JOBS = [
    ['potup', 'Pot up', 'Seedlings moved on from their plug trays into pots.'],
    ['harden', 'Harden off', 'Trays moved out of the greenhouse ahead of planting.'],
    ['plant', 'Plant out', 'Transplants going into beds, towers and containers, and what is planted, not sown: bulbs, canes, bought-in plants.'],
    ['move', 'Move out', 'Sheltered containers going out to where they stand for the season.'],
    ['out', 'Pull out', 'Crops coming out of heated houses and tunnels at the end of picking.']
  ];
  // What is on screen: a day (or, with no day, the whole week), the row that is opened, the list a phone shows, the popup.
  const ui = { day: null, week: null, open: null, adjust: null, shown: {}, tab: 'nursery', scope: 'all', pop: null, said: null, work: null, farm: false, more: null, mapPick: {}, asked: new Set() };
  // The two halves of the list. Nursery is the raising of the plant. Field is planting, wherever the plant goes, and seed sown in place.
  const GROUPS = [
    ['nursery', 'Nursery', 'Raising the plant: sowing in trays and rockwool, live trays, potting up, hardening off.', ['plugs', 'rockwool', 'live'], ['potup', 'harden']],
    ['field', 'Field', 'Planting, wherever the plant goes: beds, tunnels, greenhouses, towers and crates. And seed sown in the ground.', ['direct'], ['plant', 'move', 'out']]
  ];
  const SCOPES = [['all', 'Everything', 'Nursery and field together'], ['nursery', 'Nursery', GROUPS[0][2]], ['field', 'Field', GROUPS[1][2]]];
  const halfOf = id => (GROUPS.find(g => g[3].includes(id) || g[4].includes(id)) || GROUPS[1])[0];
  // what this browser remembers of the list: which half a phone shows
  const PREF_KEY = 'lrf-next:tasks';
  try { const kept = JSON.parse(root.localStorage.getItem(PREF_KEY) || 'null'); if (kept && SCOPES.some(x => x[0] === kept.scope)) { ui.scope = kept.scope; if (kept.scope !== 'all') ui.tab = kept.scope; } } catch (_) { /* nothing remembered */ }
  const keepPrefs = () => { try { root.localStorage.setItem(PREF_KEY, JSON.stringify({ scope: ui.scope })); } catch (_) { /* a browser that keeps nothing still works */ } };
  let dirty = true;
  const isPhone = () => document.body.classList.contains('phone');
  /** A job opens as a card on a day, and on a phone on the whole week too; on a wide screen the week's lists open its row. */
  const carded = () => !!ui.day || isPhone();
  /** Is the Nursery's This week the page on screen? */
  const onNursery = () => App.state.view === 'trays' && root.LRFTraysView.tab() === 'week';
  const listHost = () => $(onNursery() ? 'trWrap' : 'swWrap');
  const days = n => `${num(n)} day${n === 1 ? '' : 's'}`;

  // ── the other jobs of the week: pot up, harden off, plant out, move out (worked out in js/week.js) ──
  const jobCache = new WeakMap();
  function jobs() {
    const eng = App.state.engine;
    if (!jobCache.has(eng)) jobCache.set(eng, Week.lines(eng, App.state.plan, App.planYear()));
    return jobCache.get(eng);
  }

  /**
   * Is a line on the list? With Towers or Crates and containers off (#355), a line whose every planting stands in a hidden space is not
   * drawn; a line shared with a shown planting (a batch of plug trays for beds and crates) is drawn whole, so ticking it records all of
   * it. figures() and jobs() keep every line: only what is drawn asks this.
   */
  const seen = l => { const v = App.shows(); return v.all || l.members.some(m => v.planting(m.p)); };

  /**
   * The engine the seed figures read (what to sow, what is short, the order sheet): the plantings on the pages, and those that share a
   * sowing with one, whose line is drawn and recorded whole. For reading only; with every part of the farm on it is state.engine itself.
   */
  const sowers = new WeakMap();
  function sowingEngine() {
    const eng = App.state.engine, v = App.shows(), now = App.today(), had = sowers.get(eng);
    if (v.all) return eng;
    if (had && had.v === v && had.now === now) return had.out;
    const drawn = new Set(figures().list.filter(seen).flatMap(l => l.members.map(m => m.p.id)));
    const out = { ...eng, plan: { ...eng.plan, plantings: eng.plan.plantings.filter(p => v.planting(p) || drawn.has(p.id)) } };
    sowers.set(eng, { v, now, out });
    return out;
  }

  // ── the lines of the list, worked out once per plan state ──
  const cache = new WeakMap();
  /**
   * One line is one act of sowing: a shared batch of plug trays, a tower sowing, a tray batch, or one variety
   * drilled into one garden on one day. It carries the plantings it is for, and what each of them would record.
   */
  function figures() {
    const eng = App.state.engine;
    const now = App.today();
    const kept = cache.get(eng);
    if (kept && kept.today === now) return kept.out;
    const plan = App.state.plan, year = App.planYear(), lines = new Map(), demand = new Map((plan.liveTrayPlans || []).map(p => [p.id, p]));
    for (const p of plan.plantings || []) {
      if (!SL.onTasks(eng, p, year)) continue;   // the year's own work, and its season's wherever it falls (a Dec 21 sowing for Jan 11 trays)
      const s = SL.sowing(eng, p);
      if (!s || !(s.unit === 'seeds' || s.unit === 'g') || (s.failed && !s.done)) continue;   // a planting marked failed is listed only for what was recorded
      const r = s.r, planned = s.planned;
      if (eng.offGround(p, r) || !E.validDate(planned)) continue;
      const w = eng.sowingAsOf(p, now), kind = r.rack ? 'live' : s.kind !== 'sow' ? 'direct' : r.tw ? 'rockwool' : 'plugs', iso = E.d2s(planned);
      // a batch is known by its first planting, so the line keeps its name when recording it changes the batch's own dates
      const key = kind === 'live' ? 'live:' + p.id : kind === 'direct' ? ['direct', s.key, iso, r.g.id].join('|') : w ? 'batch:' + (w.line || (w.memberIds || [p.id])[0]) + '|' + iso : 'own:' + p.id;
      let line = lines.get(key);
      if (!line) {
        lines.set(key, line = { key, kind, date: iso, week: T.monday(iso), crop: r.c, variety: s.variety, unit: s.unit, stockUnit: s.stockUnit, stockKey: s.key, members: [], amount: 0, openAmount: 0, doneAmount: 0, skippedAmount: 0, openCells: 0, estimate: 0,
          batch: w ? (w.batch || w) : null, garden: r.g, field: r.field, demand: p.liveTray ? demand.get(p.liveTray.planId) : null });
      }
      if (w && !eng.skippedStart(p, r) && line.members.every(m => eng.skippedStart(m.p, m.r))) line.batch = w.batch || w;   // the trays are those of what is sown
      line.members.push({ p, s, r });
      line.amount = round6(line.amount + s.amount);
    }
    const list = [...lines.values()];
    for (const line of list) {
      const skipOn = m => (!m.s.done && !m.s.sown ? Week.skipOf(m.p, m.s.kind) : null);
      const left = line.members.map(skipOn).filter(Boolean);
      const open = line.members.filter(m => !m.s.done && !m.s.sown && !skipOn(m));
      const done = line.members.filter(m => m.s.done);
      const closed = line.members.filter(m => m.s.done || m.s.sown);
      const skipped = line.members.filter(m => !!skipOn(m));
      line.open = open;
      line.state = !open.length ? 'done' : open.length === line.members.length ? 'open' : 'part';
      line.skipped = !open.length && !done.length && left.length ? left.sort().pop() : null;   // the day it was skipped on, when nothing of it was sown
      line.delayedFrom = open.map(m => { const put = Week.delayOf(m.p, m.s.kind); return put && put.to === line.date ? put.from : null; }).filter(Boolean).sort()[0] || null;
      line.doneOn = done.length ? done.map(m => m.s.done).sort().pop() : null;
      // stopped part-way in its trays: the seed that is in, and the rows it fills. In the trays it is a sowing of the day it was begun on.
      line.part = round6(open.reduce((n, m) => n + (m.s.part || 0), 0));
      line.begun = line.part > 0;
      line.partDay = open.flatMap(m => eng.partsSown(m.p).map(x => x.date)).sort().pop() || null;   // the last day some of it went in
      line.trayDay = [...done, ...open].map(m => eng.trayDay(m.p) || m.s.done).filter(Boolean).sort().pop() || null;
      line.openAmount = round6(Math.max(0, open.reduce((n, m) => n + (m.s.amount || 0), 0) - line.part));
      line.doneAmount = round6(closed.reduce((n, m) => n + (m.s.amount || 0), 0) + line.part);
      line.rowsIn = line.begun && line.state === 'open' && line.batch && line.batch.rowsSown > 1 ? Math.min(line.batch.rowsSown - 1, Math.max(1, Math.round(line.batch.rowsSown * line.part / line.amount))) : 0;
      line.skippedAmount = round6(skipped.reduce((n, m) => n + (m.s.amount || 0), 0));
      line.estimate = round6(open.reduce((n, m) => n + (m.s.estimate || 0), 0));
      line.openCells = open.reduce((n, m) => n + (m.r.cells || 0), 0);
      line.name = line.variety ? line.variety.name : T.short(line.crop.name);
      line.sub = line.kind === 'live' ? (line.demand ? line.demand.name : '') : line.variety ? T.short(line.crop.name) : 'no variety chosen';
      const shown = shownMembers(line);
      line.trays = line.kind === 'live' ? shown.reduce((n, m) => n + m.r.len, 0) : line.batch && line.batch.medium !== 'pots' ? line.batch.trays : 0;
    }
    const kindAt = l => KINDS.findIndex(k => k[0] === l.kind), groupOf = l => (l.batch && l.batch.trayGroup) || null;
    // Rockwool sheets are shared by different crops, so those lines keep together by their sheets first; everything else by crop.
    const lead = l => { const g = groupOf(l); return g && g.medium === 'rockwool' ? '\u0000' + g.id : String(l.crop.name); };
    const compareLine = (a, b) => a.date.localeCompare(b.date) || kindAt(a) - kindAt(b) || lead(a).localeCompare(lead(b)) || String(a.crop.name).localeCompare(String(b.crop.name)) || String(groupOf(a) ? groupOf(a).id : '').localeCompare(String(groupOf(b) ? groupOf(b).id : '')) || a.name.localeCompare(b.name) || a.key.localeCompare(b.key);
    list.sort(compareLine);
    // A tray sown on an earlier day is already watered and on the bench: unsown partners left behind on a later day take fresh trays (#678).
    const byG = new Map();
    for (const line of list) {
      const g = groupOf(line);
      if (!g || g.set) continue;   // a kept set is laid out for today already (engine.sowingAsOf)
      if (!byG.has(g)) byG.set(g, []);
      byG.get(g).push(line);
    }
    let splitAny = false;
    for (const [g, gLines] of byG) {
      const doneLines = gLines.filter(l => l.trayDay);
      const openLines = gLines.filter(l => !l.trayDay && (l.state === 'open' || l.state === 'part'));
      if (!doneLines.length || !openLines.length || !now) continue;
      const doneDay = doneLines.map(l => l.trayDay).sort()[0];
      if (!(now > doneDay)) continue;
      splitAny = true;
      if (openLines.length === 1) {
        const solo = openLines[0];
        const ownTrays = solo.batch.ownTrays || Math.ceil(solo.batch.cells / solo.batch.tray.cells);
        solo.batch = { ...solo.batch, trays: ownTrays, trayGroup: null, rowsFrom: 0, rowsTo: solo.batch.rowsSown };
        solo.trays = solo.kind === 'live' ? solo.trays : ownTrays;
      } else {
        const per = g.tray && g.tray.rows > 0 ? g.tray.rows : 0;
        const keptMax = per > 0
          ? doneLines.reduce((m, l) => {
            const to = Number.isInteger(l.batch.rowsTo) && l.batch.rowsTo > 0 ? l.batch.rowsTo : 0;
            return Math.max(m, to > 0 ? Math.ceil(to / per) : Math.ceil(g.trays - 1e-9));
          }, 0)
          : 0;
        const openCells = openLines.reduce((n, l) => n + l.batch.cells, 0);
        const openTrays = Math.ceil(openCells / g.tray.cells);
        const area = g.tray.widthIn * g.tray.lengthIn;
        const stdArea = (root.LRFSowing && root.LRFSowing.STANDARD_AREA_IN2) || 200;
        const openGroup = {
          ...g,
          id: g.id + '|open',
          cells: openCells,
          trays: openTrays,
          eq: openTrays * area / stdArea,
          ft2: openTrays * area / 144,
          carriers: g.medium === 'rockwool' ? openTrays : 0,
          locked: false,
          ...(keptMax > 0 ? { trayOffset: keptMax } : {})
        };
        let at = 0;
        for (const ol of openLines) {
          const share = openCells ? ol.batch.cells / openCells : 0;
          const rows = ol.batch.rowsSown;
          ol.batch = { ...ol.batch, trays: openTrays * share, trayGroup: openGroup, rowsFrom: at, rowsTo: at + rows };
          ol.trays = ol.kind === 'live' ? ol.trays : ol.batch.trays;
          at += rows;
        }
      }
    }
    if (splitAny) list.sort(compareLine);
    // Varieties that share trays keep their recorded or canonical row spans, so each line is told its true tray and rows.
    const fills = new Map();
    for (const line of list) {
      const g = groupOf(line);
      line.set = line.members.some(m => m.p.sowOn && !m.s.done && !m.s.sown);
      if (!g || !Number.isInteger(line.batch.rowsSown) || !(g.tray.rows > 0)) continue;
      const f = fills.get(g) || { at: 0, lines: [] };
      const hasSpan = Number.isInteger(line.batch.rowsFrom) && line.batch.rowsFrom >= 0 && Number.isInteger(line.batch.rowsTo) && line.batch.rowsTo > line.batch.rowsFrom;
      const from = hasSpan ? line.batch.rowsFrom : f.at;
      const to = hasSpan ? line.batch.rowsTo : f.at + line.batch.rowsSown;
      line.group = g;
      line.slot = f.lines.length;
      line.rowsFrom = from;
      line.rowsTo = to;
      line.groupLines = f.lines;
      f.at = Math.max(f.at, to);
      f.lines.push(line);
      fills.set(g, f);
    }
    const weeks = [...new Set(list.map(l => l.week))].sort();
    const out = { list, weeks, total: list.length, done: list.filter(l => l.state === 'done').length };
    cache.set(eng, { today: now, out });
    return out;
  }

  // ── what a line says ──
  /** The members shown for counts, beds, notes, and Map: unfinished open members on a partial line, non-skipped members on a partly-skipped done line, else all members. */
  function shownMembers(line) {
    if (!line || !line.members || !line.members.length) return [];
    if (line.state === 'part' && line.open && line.open.length) return line.open;
    if (line.state === 'done' && !line.skipped) {
      const kept = line.members.filter(m => (m.st ? !m.st.skipped : m.s && (m.s.done || m.s.sown)));
      if (kept.length > 0 && kept.length < line.members.length) return kept;
    }
    return line.members;
  }
  function memberPlace(m) {
    const g = m && m.r && m.r.g ? String(m.r.g.name || '') : '';
    const b = m && m.r && m.r.b && m.r.b.bed != null ? String(m.r.b.bed) : '';
    if (!g) return b || (m && m.p ? m.p.id : '');
    return b ? `${g}${/\d$/.test(g) ? ':' : ''} ${b}` : g;
  }
  function mapTargetsOf(t) {
    const shown = shownMembers(t.line);
    const v = App.shows();
    const visible = shown.filter(m => v.planting(m.p));
    const list = visible.length ? visible : shown;
    return [...list].sort((a, b) =>
      String((a.r.g && a.r.g.name) || '').localeCompare(String((b.r.g && b.r.g.name) || ''), undefined, { numeric: true }) ||
      String((a.r.b && a.r.b.bed) || '').localeCompare(String((b.r.b && b.r.b.bed) || ''), undefined, { numeric: true }) ||
      String(a.p.id).localeCompare(String(b.p.id))
    );
  }
  /** The rows a sowing makes in a bed and how long each is: { rows, ft, beds } where every bed takes the same, null where they differ or nothing is measured. */
  function rowsBy(members) {
    const beds = new Map();
    for (const { p, r } of members) {
      const at = App.state.engine.footprint(p, r);
      if (!at) return null;
      const parts = beds.get(r.b.id) || [], beside = parts.find(x => Math.abs(x.a0 - at.a0) < 0.05 && Math.abs(x.a1 - at.a1) < 0.05);
      if (beside) beside.rows += r.rows;   // in rows of their own on the same stretch
      else parts.push({ a0: at.a0, a1: at.a1, rows: r.rows });
      beds.set(r.b.id, parts);
    }
    const each = [...beds.values()].map(parts => {
      parts.sort((a, b) => a.a0 - b.a0);
      const even = parts.every((x, i) => x.rows === parts[0].rows && (!i || x.a0 > parts[i - 1].a1 - 0.05));
      return even ? { rows: parts[0].rows, ft: parts.reduce((n, x) => n + x.a1 - x.a0, 0) } : null;
    });
    return each[0] && each.every(x => x && x.rows === each[0].rows && Math.abs(x.ft - each[0].ft) < 0.05) ? { ...each[0], beds: each.length } : null;
  }
  const rowsWords = x => `${plural(x.rows, 'row')} × ${num(x.ft, 1)} ft`;
  /** How the sowing is done: rows of a tray, a number of trays, or rows in the ground. */
  function howText(line) {
    const shown = shownMembers(line);
    if (line.kind === 'live') { const how = App.state.engine.liveSow(line.crop), g = !how.set ? '' : how.how === 'cells' ? ` · ${num(how.cells)} cells, ${num(how.perCell, 1)} seed${how.perCell === 1 ? '' : 's'} a cell` : ` · ${num(how.grams, 1)} g a tray`; return `${plural(line.trays, 'tray')}${g}`; }
    if (line.kind === 'direct') {
      const rowFt = shown.reduce((n, m) => n + (m.r.ct ? 0 : m.r.rows * m.r.physicalLength), 0), alike = rowsBy(shown.filter(m => !m.r.ct)), crates = root.LRFCrateJob.together(App.state.engine, shown);
      return [alike ? `${rowsWords(alike)}${alike.beds > 1 ? ` in each of ${num(alike.beds)} beds` : ''}` : rowFt ? `${num(rowFt)} row-ft` : '', crates && App.shows().crates ? plural(crates, 'container') : ''].filter(Boolean).join(' · ') || plural(shown.reduce((n, m) => n + m.r.plants, 0), 'plant');
    }
    const b = line.batch;
    if (!b) return `${num(shown.reduce((n, m) => n + m.r.cells, 0))} cells`;
    if (b.medium === 'pots') return `${plural(line.state === 'part' ? line.openCells : b.cells, 'pot')}`;
    const rows = b.mode === 'row' && Number.isInteger(b.rowsSown) ? `${plural(b.rowsSown, 'row')} of ${num(b.tray.columns)}` : `${num(b.cells)} cells`;
    if (line.group) return rows;                                        // shared trays are counted on the group's own row
    // a rockwool sheet, whole or part, rides in one open 10 × 20 tray
    return line.kind === 'rockwool' ? `${rows} · ${plural(b.trays, 'sheet')} on ${plural(b.trays, 'open 1020 tray')}` : `${rows} · ${plural(b.trays, 'tray')}`;
  }
  /** Where a line sits in the trays it shares: "tray 1, rows 13–16". */
  function slotText(line) {
    const per = line.group.tray.rows, off = line.group.trayOffset || 0, a = line.rowsFrom, b = line.rowsTo - 1, t1 = Math.floor(a / per) + 1 + off, t2 = Math.floor(b / per) + 1 + off, r1 = a % per + 1, r2 = b % per + 1, word = line.group.medium === 'rockwool' ? 'sheet' : 'tray';
    return t1 === t2 ? `${word} ${t1}, ${r1 === r2 ? 'row ' + r1 : `rows ${r1}–${r2}`}` : `${word} ${t1} from row ${r1}, into ${word} ${t2} to row ${r2}`;
  }
  const howNote = line => line.group ? slotText(line) : line.kind === 'plugs' && line.batch && line.batch.medium !== 'pots' ? `${num(line.batch.tray.cells)}-cell tray` : line.kind === 'rockwool' && line.batch ? `${num(line.batch.tray.cells)}-cell sheet` : '';
  /** Where it is going: the beds a transplant is raised for and the day it goes out, or the beds a direct sowing is in. */
  function placesText(members) {
    const byGarden = new Map(), v = App.shows();
    for (const m of members) {
      if (!v.planting(m.p)) continue;   // a space a part switched off hides is not named (#355)
      const list = byGarden.get(m.r.g.name) || [];
      list.push(String(m.r.b.bed));
      byGarden.set(m.r.g.name, list);
    }
    return [...byGarden].map(([garden, beds]) => { const uniq = [...new Set(beds)].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })); return `${garden}${/\d$/.test(garden) ? ':' : ''} ${uniq.length > 6 ? uniq.slice(0, 5).join(', ') + ` +${uniq.length - 5}` : uniq.join(', ')}`; }).join('; ');
  }
  function whereText(line) {
    const shown = shownMembers(line);
    if (line.kind === 'live') {
      const first = shown[0] || line.members[0];
      return `ready ${dayName(first.r.first)}`;
    }
    const places = placesText(shown);
    const outDay = shown.length ? new Date(Math.min(...shown.map(m => +m.r.field))) : line.field;
    return line.kind === 'direct' ? places : `${places} · out ${day(outDay)}`;
  }
  // ── what a job's line says ──
  const whole = n => Math.ceil(n - 1e-9);
  const outPlace = line => line.place || Week.placeText(line.garden ? line.garden.name : '', shownMembers(line).map(m => m.r.b.bed));
  const outNext = line => {
    if (line.next != null) return line.next;
    const m = shownMembers(line)[0] || line.members[0];
    return m ? Week.nextHere(App.state.engine, m.p, m.r) : '';
  };
  /**
   * The plug trays a hardening job's crew carries (#783), from the sowings that filled them: each tray once, shared ones included.
   * { ids, word, text: "trays 1–2 · shared with Flint Dawn", where: a line a sowing, with its rows }; null where no sowing says.
   */
  function carried(line) {
    if (line.section !== 'harden') return null;
    const ids = shownMembers(line).filter(m => !m.potted && m.r.plannedSow && m.r.sowing && !m.r.sowing.error && m.r.sowing.trays).map(m => m.p.id);
    if (!ids.length) return null;
    const { sowings, all } = root.LRFTrayMap.standing(figures().list, ids);
    if (!all) return null;
    const trays = new Map(sowings.flatMap(x => x.trays).map(t => [t.id, t.at])), nums = [...trays.values()];
    const word = sowings[0].line.kind === 'rockwool' ? 'sheet' : 'tray';
    const others = [...new Set(sowings.flatMap(x => x.others.map(o => o.name)))].filter(name => name !== line.name);
    // trays are named by number only where one day's one set of trays is meant: numbers start again with each
    const oneSet = new Set(sowings.map(x => x.line.date + '|' + (x.line.group ? x.line.group.id : x.line.key))).size === 1 && nums.every(n => n != null);
    nums.sort((a, b) => a - b);
    const run = nums.length > 1 && nums.every((n, i) => !i || n === nums[i - 1] + 1);
    const count = others.length && oneSet ? `${word}${nums.length > 1 ? 's' : ''} ${run ? `${nums[0]}–${nums[nums.length - 1]}` : nums.join(', ')}` : plural(trays.size, word);
    const shared = others.length ? `shared with ${others.slice(0, 2).join(', ')}${others.length > 2 ? ` +${others.length - 2}` : ''}` : '';
    const where = sowings.map(x => `${day(d(x.line.date))} sowing: ${x.line.group && !x.part && x.trays.every(t => t.at != null) ? slotText(x.line) : `${plural(x.trays.length, word)}${x.others.length ? '' : ' of its own'}`}`);
    return { ids: [...trays.keys()], word, text: [count, shared].filter(Boolean).join(' · '), where: [...new Set(where)] };
  }
  /** How much there is to handle, and of what: [figure, note]. */
  function jobHow(line) {
    const shown = shownMembers(line);
    const trays = whole(line.trays);
    if (line.section === 'potup') return [plural(line.pots, 'pot'), trays ? `from ${plural(trays, 'tray')}` : ''];
    if (line.section === 'harden') {
      const load = carried(line);
      return [load ? load.text : trays ? plural(trays, 'tray') : plural(line.pots, 'pot'), `${num(line.plants)} plants`];
    }
    if (line.section === 'move') return [plural(line.containers, 'container'), `${num(line.plants)} plants`];
    if (line.section === 'out') {
      const beds = new Set(shown.map(m => m.r.b.id)).size;
      return [beds ? plural(beds, 'bed') : '', ''];
    }
    const beds = new Set(shown.filter(m => !m.r.ct && !m.r.tw).map(m => m.r.b.id)).size, towers = shown.filter(m => m.r.tw).length;
    const v = App.shows();   // a kind of space a part switched off hides is not counted in words (#355); the plants are all there
    return [amountText(whole(line.plants), line.stock ? line.stock.unit : 'plants'), [beds ? plural(beds, 'bed') : '', towers && v.towers ? plural(towers, 'tower') : '', line.containers && v.crates ? plural(line.containers, 'container') : ''].filter(Boolean).join(' · ')];
  }
  /** How much a line is to handle, said as its row says it. */
  const handling = line => (line.section ? jobHow(line) : [howText(line), howNote(line), (line.state === 'part' || line.begun) && line.openAmount > 0 ? `${amountText(line.openAmount, line.unit)} left` : '']).filter(Boolean).join(' · ');
  /** Where the work is, or what it is for. */
  function jobWhere(line) {
    if (line.section === 'out') return [outPlace(line), outNext(line)].filter(Boolean).join(' · ');
    const shown = shownMembers(line);
    const places = placesText(shown);
    if (line.section === 'plant') return places;
    if (line.section === 'move') return `to ${places}`;
    return `${places} · out ${day(new Date(Math.min(...shown.map(m => +m.r.field))))}`;
  }

  // ── one list of everything: a sowing or another job is a task with its day ──
  const ACT = { plugs: 'Sow', rockwool: 'Sow', live: 'Sow', direct: 'Direct sow', potup: 'Pot up', harden: 'Harden off', plant: 'Plant out', move: 'Move out', out: 'Pull out' };
  const PAST = { plugs: 'sown', rockwool: 'sown', live: 'sown', direct: 'sown', potup: 'potted up', harden: 'hardened off', plant: 'planted out', move: 'moved out', out: 'recorded as out' };
  const ORDER = ['plugs', 'rockwool', 'live', 'potup', 'harden', 'direct', 'plant', 'move', 'out'];
  const FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const plus = (iso, n) => E.d2s(E.addDays(d(iso), n));
  const diff = (a, b) => E.dayDiff(d(a), d(b));
  const wd = iso => UI.DAYS[d(iso).getDay()];
  const shortDay = iso => `${wd(iso)} ${day(d(iso))}`;
  const cap = text => text.charAt(0).toUpperCase() + text.slice(1);
  /** A crop as a task names it: without its bracketed kind, and with no capital unless the name has more than one. */
  const cropWord = name => { const w = T.short(name).replace(/\s*\([^)]*\)\s*$/, '').trim() || T.short(name); return /[A-Z]/.test(w.slice(1)) ? w : w.charAt(0).toLowerCase() + w.slice(1); };
  const isOpen = t => t.state === 'open' || t.state === 'part';
  const taskCache = new WeakMap();
  /**
   * Every task of the plan's year, in the order it is listed: { key, line, sow, id, half, state, due, on, title, items() }.
   * `due` is the day the plan has it on. `on` is the day it was done, or skipped. `items()` is what ticking it records.
   */
  function tasks() {
    const eng = App.state.engine;
    if (taskCache.has(eng)) return taskCache.get(eng);
    // `before`: every planting it is for is dated before the plan's year (it came onto Tasks for its season, js/seedlib.js onTasks);
    // `next`: every planting it is for gives its first harvest in a later season, which counts it (its work is still done this year)
    const year = App.planYear(), before = l => l.members.every(m => SL.yearOfDate(m.p) !== null && SL.yearOfDate(m.p) < year);
    // the later seasons it is for, every one of them, and whether some of its plantings are this season's (a batch of one variety)
    const next = l => { const seasons = l.members.map(m => SL.seasonOf(eng, m.p, m.r)), later = [...new Set(seasons.filter(x => x > year))].sort((a, b) => a - b); return later.length ? { later, part: seasons.some(x => !(x > year)) } : null; };
    const make = (l, id, sow) => ({ key: l.key, line: l, sow, id, half: halfOf(id), state: l.skipped ? 'skipped' : l.state, due: !sow && l.state === 'done' && l.planned ? l.planned : l.date, on: l.skipped || (l.state === 'done' ? l.doneOn : null),
      title: id === 'out' ? Week.pullOutTitle(l.crop.name) : `${ACT[id]} ${cropWord(l.crop.name)}`, items: () => l.open.map(m => ({ id: m.p.id, kind: sow ? m.s.kind : l.kind })), before: before(l), next: next(l) });
    const out = [...figures().list.filter(seen).map(l => make(l, l.kind, true)), ...jobs().filter(l => (!l.passed || l.skipped) && seen(l)).map(l => make(l, l.section, false))];
    // by day, then by kind; within a kind the lists' own order stands, which keeps sowings that share trays together
    out.forEach((t, i) => { t.at = i; });
    out.sort((a, b) => a.due.localeCompare(b.due) || (a.half === 'field' && b.half === 'field' ? byGround(a, b) : 0) || ORDER.indexOf(a.id) - ORDER.indexOf(b.id) || a.at - b.at);
    // a bed is pulled out before it is planted again, whatever its place in the area
    const fixed = [];
    for (let i = 0, j = 0; i < out.length; i = j) {
      while (j < out.length && sameArea(out[i], out[j])) j++;
      fixed.push(...(out[i].half === 'field' ? groundFirst(out.slice(i, j)) : out.slice(i, j)));
      if (j === i) fixed.push(out[j++]);
    }
    taskCache.set(eng, fixed);
    return fixed;
  }
  // ── field work, by where it is (#758) ──
  const natural = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true });
  const areaOf = t => t.line.garden || (shownMembers(t.line)[0] || t.line.members[0]).r.g;
  const sameArea = (a, b) => a.half === 'field' && b.half === 'field' && a.due === b.due && areaOf(a).id === areaOf(b).id;
  const firstBed = t => shownMembers(t.line).map(m => String(m.r.b.bed)).sort(natural)[0] || '';
  /** The plan's own order of gardens, then the beds of one in natural order: Tower 9 before Tower 10. */
  function byGround(a, b) {
    const g = areaOf(a), k = areaOf(b);
    return (g.order || 0) - (k.order || 0) || natural(g.name, k.name) || natural(g.id, k.id) || natural(firstBed(a), firstBed(b));
  }
  function groundFirst(list) {
    const out = [], beds = t => shownMembers(t.line).map(m => m.r.b.id);
    for (const t of list) {
      const mine = t.id === 'out' ? new Set(beds(t)) : null;
      const at = mine ? out.findIndex(x => x.id !== 'out' && beds(x).some(b => mine.has(b))) : -1;
      out.splice(at < 0 ? out.length : at, 0, t);
    }
    return out;
  }
  const byKey = key => (String(key).startsWith('set:') ? several(JSON.parse(key.slice(4))) : tasks().find(t => t.key === key) || null);
  /**
   * Several jobs of one kind and one day that are answered as one, because they share a tray: a task made of all of them. Its key
   * names them (setKey), and it stands only while every one of them is still open.
   */
  const setKey = keys => (keys.length === 1 ? keys[0] : 'set:' + JSON.stringify(keys));
  /** How many rows a sowing can be stopped among: those it takes of its trays, where they are sown by the seed and none of it is recorded apart. Else 0. */
  function rowsToStop(t) {
    const l = t.line, rows = t.sow && l.state === 'open' && l.unit === 'seeds' && l.stockUnit === 'seeds' && root.LRFTrayMap.gridOf(l) ? l.batch.rowsSown : 0;
    return !App.crew && root.LRFTrayMap.inTrays(l) && rows > 1 && l.amount >= rows ? rows : 0;
  }
  /** The seed in the first `rows` rows of a sowing, of all it takes. */
  const seedsTo = (l, rows) => Math.round(l.amount * rows / l.batch.rowsSown);
  /**
   * A sowing answered as stopped part-way: `rows` of its rows are sown, counted from its first. The same task, but its items record only
   * the seed not yet in up to there, shared over its plantings by what each still takes; `stopped` says it in words.
   */
  function stoppedAt(t, rows) {
    const l = t.line, all = rowsToStop(t), to = seedsTo(l, rows), quantity = Math.min(to - l.part, l.estimate);
    if (!(rows < all) || !(quantity > 0)) return t;
    const shares = SL.shareAmount(quantity, l.open.map(m => m.s.estimate), l.stockUnit);
    return { ...t, stopped: `${num(to)} of ${amountText(l.amount, l.unit)} sown`, items: () => l.open.map((m, i) => ({ id: m.p.id, kind: m.s.kind, part: true, quantity: shares[i] })) };
  }
  /** The job of a key as it is answered: `part` { key, rows } says that one sowing among them was stopped part-way. */
  const jobOf = (key, part) => {
    const t = part && String(key).startsWith('set:') ? several(JSON.parse(key.slice(4)), part) : byKey(key);
    return t && part && t.key === part.key && isOpen(t) ? stoppedAt(t, part.rows) : t;
  };
  function several(keys, part) {
    const list = keys.map(k => jobOf(k, part));
    if (!list.length || !list.every(t => t && isOpen(t))) return null;
    const [first] = list, open = list.flatMap(t => t.line.open), crops = [...new Set(list.map(t => t.line.crop.name))];
    return { ...first, key: setKey(keys), keys, title: crops.length === 1 ? first.title : `${ACT[first.id]} ${plural(crops.length, 'crop')}`, items: () => list.flatMap(t => t.items()), stopped: (list.find(t => t.stopped) || {}).stopped,
      line: { ...first.line, members: list.flatMap(t => t.line.members), open, name: plural(list.length, 'variety', 'varieties'), openAmount: round6(list.reduce((n, t) => n + (t.line.openAmount || 0), 0)) } };
  }
  /** The plantings a task stands for, with the kind of job each one records. */
  const membersOf = t => t.line.members.map(m => ({ p: m.p, kind: t.sow ? m.s.kind : t.line.kind }));
  const shownOf = t => shownMembers(t.line).map(m => ({ p: m.p, r: m.r, kind: t.sow ? m.s.kind : t.line.kind }));
  /** The notes the crew reads on those of its plantings that are still to do, each once. */
  const sharedOn = t => [...new Set(t.line.open.map(m => (App.crew ? Week.toldOf : Week.sharedOf)(m.p, t.sow ? m.s.kind : t.line.kind)).filter(Boolean))];
  /** A job's note. Where its plantings hold different ones, what the crew reads comes first: it is never left unseen here. */
  const noteOf = t => {
    const m = shownOf(t).find(x => Week.noteOf(x.p, x.kind));
    return sharedOn(t)[0] || (m ? Week.noteOf(m.p, m.kind) : '');
  };
  /** Beside a job's note: the switch that puts it on the crew's sheets. It is there once something is written, and off again as soon as other words are. */
  function shareEl(t, input) {
    let was = input.value.trim();   // what the box holds of the plan: a press may leave another note first among the job's, with the box as it was
    const typed = () => input.value.trim(), shared = () => { const now = byKey(t.key); return !!now && !!typed() && sharedOn(now).includes(typed()); };
    const key = root.LRFParts.toggle('Include on crew sheets', () => {
      const on = !shared();
      kept(() => {
        if (typed() !== was) App.noteWork(t.items(), typed());   // where nothing was typed, a note of its own on another of the job's plantings stays as it is
        was = typed();
        App.noteWork(t.items(), typed(), on);
      });
      read();
    }), el = h('div.np-note-share', { dataset: { hook: 'note-share' } }, h('p', 'Include on crew sheets', h('small', 'On paper and on helpers’ phones')), key);
    function read() {
      el.hidden = !typed();
      key.setAttribute('aria-checked', String(shared()));
    }
    key.id = 'tkShare';
    key.addEventListener('pointerdown', e => e.preventDefault());   // the box is not left by this press, so nothing is drawn afresh under it
    input.addEventListener('input', read);
    input.addEventListener('change', () => setTimeout(read));
    read();
    return el;
  }
  function partNote(t) {
    const l = t.line;
    if (l.begun && l.state === 'open') return `${num(Math.round(l.part))} of ${amountText(l.amount, l.unit)} sown`;
    if (l.state !== 'part') return '';
    const total = l.members.length;
    const skipped = l.members.filter(m => (t.sow ? (!m.s.done && !m.s.sown && Week.skipOf(m.p, m.s.kind)) : m.st && m.st.skipped)).length;
    const recorded = total - l.open.length - skipped;
    if (recorded > 0 && skipped > 0) return `${num(recorded)} of ${num(total)} recorded · ${num(skipped)} skipped`;
    if (skipped > 0) return `${num(skipped)} of ${num(total)} skipped`;
    return `${num(recorded)} of ${num(total)} recorded`;
  }

  // ── what a row says ──
  /**
   * The year, where it is not the plan's: a task on a day of another year says which ("in 2026, the year before": a Dec 21 sowing for
   * January's trays; a year further off is named alone), and the work of a planting whose produce is for a later season says
   * that season ("for 2028").
   */
  function yearText(t) {
    const year = App.planYear(), at = +String(isOpen(t) ? t.due : t.on || t.due).slice(0, 4);
    return at === year - 1 ? `in ${at}, the year before` : at !== year ? `in ${at}` : t.next ? `${t.next.part ? 'partly ' : ''}for ${t.next.later.join(' and ')}` : '';
  }
  /** A place and its day are one piece while they are short, else two, so a date is never broken between lines. */
  const parts = text => (text.length <= 32 ? [text] : text.split(' · '));
  /** The line under a task's name: the variety, how much, where; then anything that sets it apart. It wraps, and is never cut. */
  function detail(t) {
    const l = t.line, bits = [];
    const remainSow = t.sow && l.state === 'part' && l.openAmount > 0 ? `${amountText(l.openAmount, l.unit)} left to sow` : '';
    // where a sowing's trays are drawn beside its words, with their number and size, the words say what, how it is sown in them, and where
    if (t.id === 'out') bits.push(outPlace(l), outNext(l));
    else if (pictured(t)) bits.push(l.kind === 'live' ? [l.variety ? l.name : '', l.sub].filter(Boolean).join(', ') : l.variety ? l.name : 'no variety chosen', filledText(l), remainSow, ...parts(whereText(l)));
    else if (t.sow) bits.push(l.kind === 'live' ? [l.variety ? l.name : '', l.sub].filter(Boolean).join(', ') : l.variety ? l.name : 'no variety chosen', howText(l), howNote(l), remainSow, ...parts(whereText(l)));
    else { const how = jobHow(l); bits.push(l.variety ? l.name : 'no variety chosen', how[0], how[1], ...parts(jobWhere(l))); }
    bits.push(yearText(t));
    if (l.state === 'part' || l.begun) bits.push(partNote(t));
    if (isOpen(t) && l.delayedFrom) bits.push(`${t.id === 'out' ? 'kept from' : 'delayed from'} ${shortDay(l.delayedFrom)}`);
    else if (isOpen(t) && t.sow && l.set) bits.push('its day set by hand');
    if (isOpen(t) && !t.sow && t.id !== 'out' && l.pushed.length) bits.push(`${days(Math.max(...l.pushed.map(f => f.days)))} later than first planned`);
    const note = noteOf(t);
    if (note) bits.push(`“${note}”`);
    // a short piece (a place, a count) is kept on one line, so "Tower Line B 16" never breaks between its name and its number
    // and the dot stays with the piece before it, so no line begins with one
    return bits.filter(Boolean).flatMap((bit, i, all) => {
      const limit = t.id === 'out' ? 22 : 32;
      const cut = bit.length <= limit ? 0 : bit.lastIndexOf(' ') + 1, dot = i < all.length - 1 ? ' ·' : '';
      return [i ? ' ' : null, cut ? bit.slice(0, cut) : null, h('span.tk-bit', bit.slice(cut) + dot)];
    });
  }
  const stockReady = () => !!(App.state.plan && App.state.plan.seedInventory) || App.state.inventoryRead === 'ready';
  let stockWaiting = null;
  function ensureStock() {
    if (stockReady() || App.state.inventoryRead === 'failed' || !App.loadInventory) return;
    const load = App.loadInventory();
    if (load === stockWaiting) return;
    stockWaiting = load;
    load.then(() => {
      if (stockWaiting === load) stockWaiting = null;
      if (stockReady() && (App.state.view === 'sow' || onNursery())) refresh();
    }).catch(() => {
      if (stockWaiting === load) stockWaiting = null;
    });
  }
  /**
   * What stands in a task's way, said only when it is so, in one line that never wraps: on a planting out or a sowing in the
   * ground, a bed that another planting still holds on that day; or seed (or bulbs, or plants) short of what it takes, including
   * when none is on hand or the lot is still on order.
   */
  function flagText(t, stock) {
    return isOpen(t) ? pastJob(t) || bedText(t) || shortText(t, stock) : '';
  }
  /** A potting up put off past the job it has to come before, as a plan can already hold it (#782). */
  function pastJob(t) {
    const m = !t.sow && t.line.open.find(x => x.st.after);
    return m ? `After ${m.st.after === 'harden' ? 'hardening' : 'planting out'}` : '';
  }
  function shortText(t, stock) {
    if (!stockReady()) return '';
    const l = t.line;
    const key = t.sow ? [l.stockKey, l.stockUnit] : l.stock ? [l.stock.key, l.stock.stockUnit] : null;
    if (!key || !(l.estimate > 0)) return '';
    const unit = t.sow ? l.unit : l.stock.unit || l.stock.stockUnit;
    const isSeed = unit === 'seeds' || unit === 'g';
    const entry = stock[key[0] + '|' + key[1]] || {};
    const have = entry.onHand || 0;
    const ordered = entry.onOrder || 0;
    if (!(have + 1e-9 < l.estimate)) return '';
    if (have === 0 && ordered > 0) return isSeed ? 'Seed on order: 0 on hand' : 'On order: 0 on hand';
    const bare = unit === 'g' ? amountText(have, unit) : num(have);
    return `${isSeed ? 'Seed short' : 'Short'}: ${bare} of ${amountText(l.estimate, unit)}`;
  }
  /** Open Seed on a variety or a search. */
  function openStock(target) {
    App.setView('seeds');
    if (root.LRFSeeds && root.LRFSeeds.showFound && target) root.LRFSeeds.showFound(target);
  }
  /** Open Seeds for varieties affected by untracked seed use (#749). */
  function reviewStock(affected) {
    const list = Array.isArray(affected) ? affected : [];
    const firstVar = list.find(x => x && x.varietyId);
    if (firstVar) { openStock({ varietyId: firstVar.varietyId }); return; }
    const firstCrop = list.find(x => x && x.cropId);
    const crop = firstCrop && App.state.engine ? App.state.engine.crop(firstCrop.cropId) : null;
    openStock(crop ? { query: T.short(crop.name) } : null);
  }
  /** Distinct open stock-drawing needs from a set of tasks, for SL.dayShortages (#749). */
  function shortageEntries(list) {
    const out = [];
    for (const t of list || []) {
      const l = t.line;
      const stockKey = t.sow ? l.stockKey : l.stock ? l.stock.key : null;
      const stockUnit = t.sow ? l.stockUnit : l.stock ? l.stock.stockUnit : null;
      const unit = t.sow ? l.unit : l.stock ? (l.stock.unit || l.stock.stockUnit) : null;
      if (!stockKey || !stockUnit) continue;
      for (const m of l.open || []) {
        if (!t.sow && !(m.st && m.st.seed)) continue;
        const est = m.s ? m.s.estimate : 0;
        if (!(est > 1e-9)) continue;
        out.push({ id: m.p.id, kind: t.sow ? m.s.kind : l.kind, taskKey: t.key, half: t.half, due: t.due,
          stockKey, stockUnit, unit, name: l.name, cropId: l.crop ? l.crop.id : null,
          varietyId: l.variety ? l.variety.id : null, amount: est });
      }
    }
    return out;
  }
  /** Single inline warning when multiple open jobs on the working day (or week) draw more than usable stock on hand (#749). */
  function shortages(half, stock, now) {
    if (!stockReady()) return [];
    const cur = T.monday(now);
    let working = [], whenWord = () => 'today';
    if (ui.day) {
      if (ui.day < now) return [];
      working = tasks().filter(t => isOpen(t) && t.due === ui.day);
      whenWord = () => (ui.day === now ? 'today' : shortDay(ui.day));
    } else {
      const a = ui.week;
      if (!a || a < cur) return [];
      const from = a === cur ? now : a, end = plus(a, 6);
      working = tasks().filter(t => isOpen(t) && t.due >= from && t.due <= end);
      whenWord = item => (item.days.length === 1 && item.days[0] === now ? 'today' : a === cur ? 'this week' : `week of ${day(d(a))}`);
    }
    const items = SL.dayShortages(shortageEntries(working), stock);
    const mine = items.filter(item => item.halves.includes(half) && (item.halves.length === 1 || half === 'nursery'));
    return mine.map(item => ({ item, when: whenWord(item), canSwap: !!(item.varietyId && root.LRFSwap && root.LRFSwap.choices(App.state.engine, item.varietyId).length > 0) }));
  }
  function shortBanner(half, stock, now) {
    const mine = shortages(half, stock, now);
    if (!mine.length) return null;
    const rowStyle = { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--space-4) var(--space-12)', padding: 'var(--space-8) var(--space-16)', fontSize: 'var(--type-13)', lineHeight: '1.35' };
    return h('div.tk-fill', { role: 'status', dataset: { hook: 'tasks-seed-short' } }, mine.map(({ item, when, canSwap }) => {
      const text = [item.name, `${seedQtyText(item.short, item.unit)} short`, `${bareQtyText(item.need, item.unit)} needed ${when}`,
        `${bareQtyText(item.onHand, item.unit)} on hand`, item.onOrder > 0 ? `${bareQtyText(item.onOrder, item.unit)} on order` : ''].filter(Boolean).join(' · ');
      return h('div', { style: rowStyle, dataset: { hook: 'tasks-seed-short-line', stockKey: item.stockKey, stockUnit: item.stockUnit } },
        h('span.card-cal-warn', text),
        h('button.link', { type: 'button', dataset: { act: 'short-stock', variety: item.varietyId || '', query: item.name, hook: 'tasks-seed-short-stock' } }, 'Review stock'),
        canSwap ? h('button.link', { type: 'button', dataset: { act: 'short-swap', variety: item.varietyId, hook: 'tasks-seed-short-swap' } }, 'Substitutes') : null);
    }));
  }
  /** Seed usage text for a completion confirmation: short when fully tracked, itemized per unit when untracked use is present (#749). */
  function seedSummaryText(summary, fallbackUnit) {
    const units = summary && Array.isArray(summary.units) ? summary.units : [];
    if (!units.length) return fallbackUnit ? 'nothing off stock' : '';
    return units.map(u => u.untracked > 1e-9
      ? `${seedQtyText(u.total, u.unit)} used, ${u.fromInventory > 1e-9 ? `${bareQtyText(u.untracked, u.unit)} more than you had counted` : 'none of it counted in stock'}`
      : u.fromInventory > 1e-9 ? `${seedQtyText(u.fromInventory, u.unit)} off stock` : '').filter(Boolean).join(' · ') || (fallbackUnit ? 'nothing off stock' : '');
  }
  const withReviewStock = (actions, summary) => (summary && summary.hasUntracked && summary.affected && summary.affected.length
    ? [...actions, { label: 'Review stock', run: () => reviewStock(summary.affected) }] : actions);
  /** The day the ground a planting goes into is free, when another planting still holds it on the day it goes in: '' where none does, 'never' where that one stays all season. */
  function groundFree(p, r) {
    let until = null;
    for (const o of App.state.engine.conflicts(p, r)) {
      if (o.rest || !o.p || !(o.from <= r.field) || !(o.through >= r.field)) continue;   // one going in the same day holds it too
      if (o.through === Infinity) return 'never';
      if (!until || o.through > until) until = o.through;
    }
    return until ? E.d2s(E.addDays(until, 1)) : '';
  }
  const bedFreeOn = t => (t.id === 'plant' || t.id === 'direct' ? t.line.open.map(m => groundFree(m.p, m.r)).sort().pop() || '' : '');   // 'never' comes after every day
  const freeWords = free => (free === 'never' ? 'Bed not free: what is in it stays all season' : free ? `Bed not free until ${shortDay(free)}` : '');
  const bedText = t => freeWords(bedFreeOn(t));
  /**
   * A planting or a sowing of several beds, a part for each day they are free: [{ t, free }], free '' for what can be done on that day (today,
   * for a day gone by). One whose beds are all alike is whole.
   */
  function byBed(t, iso) {
    const now = App.today(), last = iso > now ? iso : now, parts = new Map();
    if (!isOpen(t) || !(t.id === 'plant' || t.id === 'direct')) return [{ t, free: '' }];
    for (const m of t.line.open) {
      const until = groundFree(m.p, m.r), free = until > last ? until : '';
      parts.set(free, [...(parts.get(free) || []), m]);
    }
    if (parts.size < 2) return [{ t, free: [...parts.keys()][0] || '' }];
    return [...parts].sort().map(([free, open]) => ({ free, t: { ...t, items: () => open.map(m => ({ id: m.p.id, kind: t.sow ? m.s.kind : t.line.kind })), line: { ...t.line, open, members: open, plants: open.reduce((n, m) => n + m.r.plants, 0), containers: root.LRFCrateJob.together(App.state.engine, open) } } }));
  }
  /** Early/late planting-date flag for open sowing and planting tasks, kept brief so it stays on one line on a phone. */
  function seasonFlag(t) {
    if (t.id !== 'plant' && t.id !== 'direct' && t.id !== 'plugs' && t.id !== 'rockwool') return null;
    const eng = App.state.engine;
    for (const m of t.line.open || []) {
      for (const w of eng.dateWarnings(m.p, m.r)) {
        if (w.k === 'frost') {
          const hit = /^Goes out .* last-frost planning date (\d{4}-\d{2}-\d{2})/.exec(w.t);
          if (hit) return { text: `Before last frost ${UI.plainDays(hit[1])}`, full: UI.plainDays(w.t) };
        }
        if (w.k === 'field') {
          const endHit = /^Outdoor planting ends (\d{4}-\d{2}-\d{2})/.exec(w.t);
          if (endHit) return { text: `After outdoor end ${UI.plainDays(endHit[1])}`, full: UI.plainDays(w.t) };
          const startHit = /starts (\d{4}-\d{2}-\d{2})/.exec(w.t);
          if (startHit) return { text: `Before field start ${UI.plainDays(startHit[1])}`, full: UI.plainDays(w.t) };
        }
        if (w.k === 'closed') {
          const openHit = /opens (\d{4}-\d{2}-\d{2})/.exec(w.t);
          if (openHit) return { text: `Before garden opens ${UI.plainDays(openHit[1])}`, full: UI.plainDays(w.t) };
        }
      }
    }
    return null;
  }
  const TICK = () => s('svg', { viewBox: '0 0 14 14', 'aria-hidden': 'true' }, s('path', { d: 'M2.5 7.4l3 3 6-6.6' }));
  const CHEV = () => s('svg.tk-chev', { viewBox: '0 0 14 14', 'aria-hidden': 'true' }, s('path', { d: 'M5 2.5l4.5 4.5L5 11.5' }));
  const WARN = () => s('svg', { viewBox: '0 0 16 16', 'aria-hidden': 'true' }, s('path.a', { d: 'M8 1.5c.52 0 1 .28 1.26.73l5.86 10.2c.5.9-.13 2.02-1.26 2.02H2.14c-1.13 0-1.77-1.12-1.26-2.02l5.86-10.2C7 1.78 7.48 1.5 8 1.5z' }), s('path.b', { d: 'M8 6.1v3.5' }), s('circle.c', { cx: 8, cy: 11.9, r: 0.95 }));
  /** A tray with its rows in three bands: the mark of trays that are shared. */
  const TRAY = () => s('svg', { viewBox: '0 0 12 16', 'aria-hidden': 'true' }, s('rect.a', { width: 12, height: 16, rx: 2 }), s('path.b', { d: 'M2.5 4h7M2.5 8h7M2.5 12h7' }));
  const RING = (r, size) => s('svg.tk-ring', { viewBox: `0 0 ${size} ${size}`, 'aria-hidden': 'true' }, s('circle.track', { cx: size / 2, cy: size / 2, r }), s('circle.fill', { cx: size / 2, cy: size / 2, r }));
  /** A ring filled to a share. It is drawn at the share it last showed and moved to the new one, so a tick is seen to fill it. */
  const ringShares = new Map();
  function fillRing(svg, name, share, length) {
    const fill = svg.querySelector('.fill'), was = ringShares.has(name) ? ringShares.get(name) : share, set = x => { fill.style.strokeDasharray = String(length); fill.style.strokeDashoffset = String(length * (1 - x)); fill.style.opacity = x ? 1 : 0; };
    ringShares.set(name, share); set(was);
    if (was !== share) root.requestAnimationFrame(() => root.requestAnimationFrame(() => set(share)));
  }

  function mapWrap(t, btn) {
    if (!btn) return null;
    const targets = mapTargetsOf(t);
    if (targets.length <= 1) return btn;
    const labels = targets.map(memberPlace);
    const dup = new Map();
    for (const x of labels) dup.set(x, (dup.get(x) || 0) + 1);
    const chosen = targets.some(m => m.p.id === ui.mapPick[t.key]) ? ui.mapPick[t.key] : targets[0].p.id;
    const sel = h('select.tk-map-pick', { 'aria-label': 'Location to show on the map', dataset: { mapPick: t.key, hook: 'tasks-map-pick' } },
      targets.map((m, i) => {
        const place = labels[i];
        const extra = m.r.plants ? `${num(m.r.plants)} plants` : `${num(m.r.physicalLength || m.r.len)} ft`;
        const label = dup.get(place) > 1 ? `${place} (${extra})` : place;
        return h('option', { value: m.p.id, selected: m.p.id === chosen }, label);
      }));
    sel.value = chosen;
    return h('span.tk-map-group', sel, btn);
  }
  const rowPlanned = t => {
    const sum = (t.line.open || []).reduce((n, m) => n + (m.s ? m.s.estimate : 0), 0);
    return t.line.stockUnit === 'g' ? round6(sum) : Math.round(sum);
  };
  const rowStock = t => ({ key: t.line.stockKey, stockUnit: t.line.stockUnit, unit: t.line.unit, variety: t.line.variety, crop: t.line.crop, estimate: rowPlanned(t) });
  // the plantings a typed total is for: when they change (one recorded on another device), the box or calendar holding it closes
  const openIds = t => (t.line.open || []).map(m => m.p.id).join(' ');
  /** An amount left in an open box is not passed over: the tick and Mark all done wait for that job's own answer (#777). */
  function seedWaiting(rows) {
    const t = ui.adjust && rows.find(x => x.key === ui.adjust.key), inp = t && listHost().querySelector('[data-seed-adjust-input], [data-plants-input]');
    if (!inp) return false;
    if (!t.sow) {
      const went = wentRead(t, ui.adjust.value);
      if (went.same) return false;
      inp.focus();
      UI.toast(`${num(went.n)} of ${num(went.of)} plants set and not recorded. Press the green key on that job’s card first.`);
      return true;
    }
    const rs = rowStock(t), r = SL.typedAmount(rs, ui.adjust.value);
    if (r.ok && r.value === rs.estimate) return false;
    inp.focus();
    UI.toast(r.ok ? `${seedQtyText(r.value, rs.unit)} typed and not recorded. Press Sown on that job’s card first.` : `${r.why} Then press Sown on that job’s card.`);
    return true;
  }
  // ── the plants that went in, counted planting by planting where fewer or more were set out than planned ──
  const countable = t => (t.id === 'plant' && !t.sow && !App.crew ? (t.line.open || []).filter(m => Week.canCount(App.state.engine, m.p)) : []);
  /** The counts set on a job's card, { planting id: plants }, read: { same, value, n, of, gives }. One left alone is a full stand; `gives` is what they are expected to give, '' where no yield is counted. */
  function wentRead(t, set) {
    const eng = App.state.engine, value = {}, list = countable(t), planned = m => Math.round(m.r.plants), sum = f => list.reduce((k, m) => k + f(m), 0);
    for (const m of list) value[m.p.id] = set?.[m.p.id] ?? planned(m);
    const n = sum(m => value[m.p.id]), gives = root.LRFCardKit.forecastOf(list.filter(m => !n || value[m.p.id]).map(m => ({ p: Week.withCount(eng, m.p, value[m.p.id]), r: m.r })));
    return { same: list.every(m => value[m.p.id] === planned(m)), value, n, of: sum(planned), gives: gives && !n ? 'Nothing to pick' : gives };
  }
  /** What was counted into a finished job, or into the plantings of one press of it; null where every one is a full stand. */
  const wentIn = (t, press) => (t.id === 'plant' && !App.crew ? wentOf(t.line.members.filter(m => m.st && m.st.done && (!press || press.items.some(i => i.id === m.p.id)))) : null);
  function wentOf(done) {
    const eng = App.state.engine, counts = done.map(m => eng.setOut(eng.planting(m.p.id)));
    if (counts.every(n => n == null)) return null;
    const planned = done.map(m => Math.round(m.r.plants));
    return { n: counts.reduce((k, n, i) => k + (n == null ? planned[i] : n), 0), of: planned.reduce((k, n) => k + n, 0) };
  }
  /** A job's plantings with what its card gave for them: the seed used, a number shared over them, or the plants that went in, { id: plants }. */
  function seedItems(t, seedQty) {
    if (seedQty == null) return t.items();
    if (typeof seedQty === 'object') return t.items().map(i => ({ ...i, plants: seedQty[i.id] }));
    const open = t.line.open || [];
    const shares = SL.shareAmount(seedQty, open.map(m => (m.s ? m.s.estimate : 0)), t.line.stockUnit);
    return open.map((m, i) => ({ id: m.p.id, kind: t.sow ? m.s.kind : t.line.kind, quantity: shares[i] }));
  }
  function rowEl(t, stock, now) {
    const l = t.line, open = isOpen(t), late = open && t.due < now ? diff(now, t.due) : 0, shown = open && ui.open === t.key;
    const isOut = t.id === 'out';
    const labelWho = isOut ? outPlace(l) : l.name;
    const note = shown ? h('input.tk-note', { type: 'text', placeholder: 'Add a note', maxLength: 400, value: noteOf(t), 'aria-label': `Note for ${t.title}, ${labelWho}`, dataset: { note: t.key } }) : null;
    const baseFlag = flagText(t, stock);
    const sf = !baseFlag && open ? seasonFlag(t) : null;
    const flag = baseFlag || (sf ? sf.text : '');
    const right = t.state === 'skipped' ? h('span.tk-when.skip', 'Skipped') : !open ? h('span.tk-when', t.on === now ? 'Done' : `Done ${shortDay(t.on)}`)
      : h('button.tk-put' + (late ? '.late' : ''), { type: 'button', dataset: { act: 'delay', hook: 'tasks-delay' }, title: isOut ? 'Keep picking longer' : 'Put it off to another day', 'aria-label': `${late ? `${days(late)} late. ` : ''}${isOut ? 'Keep picking longer: ' : 'Delay '}${t.title}, ${labelWho}` }, late ? `${days(late)} late` : isOut ? 'Keep picking longer…' : 'Delay');
    return h('div.tk-row' + (open ? '' : '.done') + (shown ? '.open' : '') + (ui.pop && ui.pop.key === t.key ? '.pending' : '') + (ui.asked.has(t.key) ? '.asked' : ''), { dataset: { line: t.key, kind: t.id, state: t.state, due: t.due, hook: 'tasks-row' } },
      h('div.tk-main',
        h('button.tk-tick', { type: 'button', role: 'checkbox', 'aria-checked': String(!open), 'aria-label': `${t.title}, ${labelWho}`, dataset: { act: 'tick', hook: 'tasks-tick' } }, h('i', TICK())),
        h('span.tk-pic', Thumbs.el({ varietyId: l.variety && l.variety.id, cropId: l.crop.id, color: App.state.engine.cropColor(l.crop), label: l.name, size: 42, cls: 'tk-thumb' })),
        h('button.tk-words', { type: 'button', 'aria-expanded': String(shown), tabIndex: open ? 0 : -1, dataset: { act: 'open', hook: 'tasks-open' } }, h('span.tk-title', t.title), h('span.tk-sub', detail(t))),
        right,
        trayPics(t),
        flag ? h('span.tk-flag', sf ? { title: sf.full } : null, WARN(), flag) : null,
        ui.said && ui.said.key === t.key ? h('p.tk-said', { role: 'status', dataset: { hook: 'tasks-said' } }, h('i', { 'aria-hidden': 'true' }), h('b', ui.said.word), ` ${ui.said.text}`) : null),
      h('div.tk-drawer', h('div', shown ? h('div.tk-inner',
        ((!t.sow && carried(l)) || { where: [] }).where.map(text => h('p.tk-stand', text)),
        note, shareEl(t, note),
        h('div.tk-acts', h('button.tk-soft', { type: 'button', dataset: { act: 'delay', hook: 'tasks-delay' } }, isOut ? 'Keep picking longer…' : 'Delay…'),
          isOut ? null : h('button.tk-link', { type: 'button', dataset: { act: 'skip' } }, 'Skip this task'),
          mapWrap(t, h('button.tk-link.map', { type: 'button', dataset: { act: 'map' } }, 'Show on the map')))) : null)));
  }
  /**
   * The trays a sowing fills, drawn small at the right of its row with their number and size under them; a button to its tray in the
   * Nursery. Not on a phone, where the Nursery is not shown and the row says it in words.
   */
  const pictured = t => (t.sow ? root.LRFTrayMapView.lineTrays(t.key, { live: true }) : null);
  const trayPics = t => {
    const pics = pictured(t);
    return pics ? h('span.tk-trays', pics, h('small', traysText(t.line))) : null;
  };
  /** How a drawn sowing fills its trays: seeds a cell, its rows, or its place in the trays it shares. */
  function filledText(l) {
    if (l.kind === 'live') return plural(App.state.engine.liveSow(l.crop).perCell, 'seed') + ' a cell';
    if (l.group) return slotText(l);
    const rows = `${plural(l.batch.rowsSown, 'row')} of ${num(l.batch.tray.columns)}`;
    return l.kind === 'rockwool' ? `${rows} · ${plural(l.batch.trays, 'sheet')} on ${plural(l.batch.trays, 'open 1020 tray')}` : rows;
  }
  /** A sowing's trays in two or three words: "2 × 50-cell", and "98-cell" where it shares them. */
  function traysText(l) {
    if (l.kind === 'live') return `${num(whole(l.trays))} × ${num(App.state.engine.liveSow(l.crop).cells)}-cell`;
    const b = l.batch, cells = `${num((l.group || b).tray.cells)}-cell`;
    if (l.group && l.groupLines.length > 1) return cells;
    return `${num(l.group ? groupTrays(l.group, [l]) : whole(b.trays))} × ${cells}`;
  }
  /** How much a group holds: its tasks, and the trays its sowings fill. */
  /** Figures said in a row, each kept whole: "5 rockwool sheets" never breaks inside itself. */
  const wholeFigures = list => list.filter(Boolean).flatMap((x, i) => (i ? [' · ', h('span.tk-fig', x)] : [h('span.tk-fig', x)]));
  // counted as Trays to fill counts them: trays shared by several sowings once, rockwool sheets as sheets (one way everywhere)
  const tally = rows => { const f = fillFigures(rows); return [num(rows.length), f && f.trays ? plural(f.trays, 'tray') : '', f && f.sheets ? plural(f.sheets, 'rockwool sheet') : ''].filter(Boolean).join(' · '); };
  /** "Mark all done" on Late and on Today, once a group has three tasks or more. Late ones are asked one day for all of them. */
  const ALL_FROM = 3;
  // field jobs have no "Mark all done": each work area has a named button of its own (areaRows)
  const allButton = (rows, all) => all && rows.length >= ALL_FROM && rows.every(t => isOpen(t) && t.half !== 'field')
    ? h('button.tk-all', { type: 'button', dataset: { act: 'all', keys: JSON.stringify(rows.map(t => t.key)), hook: 'tasks-mark-all' } }, 'Mark all done') : null;
  function group(label, cls, rows, stock, now, all, bare) {
    if (!rows.length) return null;
    return [label ? h('div.tk-sec' + (cls ? '.' + cls : ''), h('span.tk-sec-name', label), h('span.tk-sec-n', bare ? num(rows.length) : tally(rows)), allButton(rows, all)) : h('div.tk-lead'), all ? listRows(rows, stock, now) : withShares(rows, stock, now)];
  }
  const AREA_VERB = { direct: 'Sow', plant: 'Plant', move: 'Move out', out: 'Pull out' };
  /** What a count of ground is called: towers, containers, beds, or places where it is more than one of them. */
  const groundKind = r => (r.tw ? 'tower' : r.ct ? 'container' : 'bed');
  const groundWord = (kinds, n) => { const one = new Set(kinds).size === 1 ? kinds[0] : 'place'; return `${num(n)} ${one}${n === 1 ? '' : 's'}`; };
  /**
   * Today's and Late's field rows under a line for each day's work area, with a button for the jobs of one kind there that are
   * free to do, two or more of them. A job whose bed is not free is never in it: it keeps its warning and is ticked by itself.
   */
  function areaRuns(rows) {
    const runs = [];
    for (const t of rows) {
      const last = runs[runs.length - 1];
      if (last && sameArea(last[0], t)) last.push(t); else runs.push([t]);
    }
    return runs.map(run => {
      const kinds = [...new Set(run.map(t => t.id))];
      const keys = kinds.map(id => {
        const free = run.filter(t => t.id === id && !bedText(t));
        if (free.length < 2) return null;
        const jobs = free.flatMap(t => t.line.open.map(m => {
          const kind = t.sow ? m.s.kind : t.line.kind, word = groundKind(m.r), bed = String(m.r.b.bed).replace(/^(bed|tower|container)s?\s+/i, '');
          return { id: m.p.id, kind, ground: m.r.b.id, word, name: `${cap(word)} ${bed}`, due: t.due };
        }));
        const grounds = new Map(jobs.map(j => [j.ground, j.word])), words = [...grounds.values()];
        const n = words.every(w => w === 'container') ? root.LRFCrateJob.together(App.state.engine, free.flatMap(t => t.line.open)) : grounds.size;   // a group of crates is one bed of the plan
        return { jobs, words: `${kinds.length > 1 ? AREA_VERB[id] : 'Finish'} ${groundWord(words, n)}` };
      }).filter(Boolean);
      return { name: areaOf(run[0]).name, rows: run, keys };
    });
  }
  function areaRows(rows, stock, now) {
    const runs = areaRuns(rows);
    if (!runs.some(x => x.keys.length)) return withShares(rows, stock, now);
    return runs.map(({ name, rows: run, keys }) => [h('div.tk-area', { dataset: { hook: 'tasks-area' } },
      h('span.tk-area-name', name, run[0].due < now ? h('i', ` · ${shortDay(run[0].due)}`) : null),
      keys.map(k => h('button.tk-all', { type: 'button', dataset: { act: 'area', jobs: JSON.stringify(k.jobs), hook: 'tasks-area-all' } }, k.words))), withShares(run, stock, now)]);
  }
  /** The rows of a group or of Late: field work by its areas, everything else as it was. */
  const listRows = (rows, stock, now) => (rows.length && rows.every(t => t.half === 'field' && isOpen(t)) ? areaRows(rows, stock, now) : withShares(rows, stock, now));
  const andList = list => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`);
  /**
   * The jobs a button named, looked up again as the plan stands now (another device may have changed it): those still open and
   * free are recorded, and each one left out is said with why.
   */
  function stillFree(drawn) {
    const eng = App.state.engine, open = new Map(), keep = [], left = [];
    for (const t of tasks()) if (t.half === 'field' && isOpen(t)) for (const i of t.items()) open.set(`${i.id}|${i.kind}`, t);
    for (const j of drawn) {
      const t = open.get(`${j.id}|${j.kind}`), p = eng.planting(j.id);
      const why = t ? (t.due !== j.due ? ['was put off', 'were put off'] : bedText(t) ? ['has its bed taken now', 'have their beds taken now'] : null)
        : !p ? ['was removed from the plan', 'were removed from the plan']
          : SL.doneDate(p, j.kind) ? ['was already recorded', 'were already recorded']
            : Week.skipOf(p, j.kind) ? ['was skipped', 'were skipped'] : ['is no longer on the list', 'are no longer on the list'];
      if (why) left.push({ ...j, why }); else keep.push({ ...j, key: t.key, plants: t.line.open.find(m => m.p.id === j.id).r.plants || 0 });
    }
    return { keep, left };
  }
  const leftText = left => {
    const by = new Map();
    for (const j of left) { if (!by.has(j.why[0])) by.set(j.why[0], { why: j.why, names: new Set() }); by.get(j.why[0]).names.add(j.name); }
    return [...by.values()].map(x => `${andList([...x.names])} ${x.why[x.names.size === 1 ? 0 : 1]}.`).join(' ');
  };
  /** "8 towers done, 288 plants", or "7 of 8 towers done, 252 plants. Tower 12 was already recorded." */
  function areaHead(drawn, keep, left, done) {
    const normKind = k => (k === 'out' ? 'flip' : k), did = new Set(done.done.map(r => `${r.id}|${normKind(r.kind)}`));
    const not = new Set([...left, ...keep.filter(j => !did.has(`${j.id}|${normKind(j.kind)}`))].map(j => j.ground));
    const all = new Map(drawn.map(j => [j.ground, j.word])), n = all.size - not.size, plants = keep.filter(j => did.has(`${j.id}|${normKind(j.kind)}`)).reduce((sum, j) => sum + j.plants, 0);
    return `${n < all.size ? `${num(n)} of ` : ''}${groundWord([...all.values()], all.size)} done${plants ? `, ${plural(plants, 'plant')}` : ''}${left.length ? `. ${leftText(left)}` : ''}`;
  }
  /** A press on an area's button: recorded at once; late work is asked its day first, as a late tick is. */
  function finishArea(drawn) {
    const { keep, left } = stillFree(drawn), now = App.today();
    if (!keep.length) { UI.toast(`Nothing recorded. ${leftText(left)}`); render(); return; }
    const keys = [...new Set(keep.map(j => j.key))];
    if (seedWaiting(keys.map(byKey))) return;
    if (keep.some(j => j.due < now)) { openPop('all', null, null, keys); ui.pop.area = drawn; return; }
    ui.open = null; ui.adjust = null; finishAll(keys, now, false, drawn);
  }
  const groupTrays = (g, list) => (root.LRFTrayMap ? root.LRFTrayMap.groupTrays(g, list) : whole(g.trays));
  /** The line above sowings that share trays: how many trays remain, and how they are filled. Each row then says its own tray and rows. */
  function shareLine(line, openLines) {
    const g = line.group;
    const list = openLines && openLines.length ? openLines : line.groupLines;
    const wool = g.medium === 'rockwool';
    const crops = [...new Set(list.map(l => T.short(l.crop.name)))];
    const crop = wool && crops.length > 1 ? crops.join(' and ') : crops[0];
    const trays = groupTrays(g, list);
    const carriers = g.carriers > 0 && g.trays > 0 ? Math.ceil(trays * g.carriers / g.trays) : trays;
    const rows = list.every(l => Number.isInteger(l.rowsFrom) && Number.isInteger(l.rowsTo) && l.rowsTo > l.rowsFrom)
      ? list.reduce((n, l) => n + (l.rowsTo - l.rowsFrom), 0)
      : g.cells / g.tray.columns;
    const lead = wool ? `${crop}: ${plural(list.length, 'sowing')} share ${plural(trays, 'sheet')}, on ${plural(carriers, 'open 1020 tray')}`
      : `${crop}: ${plural(list.length, 'variety', 'varieties')} share ${plural(trays, 'tray')}`;
    const how = `${num(rows)} rows of ${num(g.tray.columns)} in ${num(g.tray.cells)}-cell ${wool ? 'sheets' : 'trays'}, filled in the order listed`;
    return h('div.tk-share', { dataset: { group: line.key } },
      h('b', TRAY(), h('span', lead)),
      ' ',
      h('span.tk-share-more', how));   // on a phone each row's own tray and rows say it
  }
  /** The rows, with the line above each set that shares trays; a set's own rows are marked, so a rail can hold them together. */
  const withShares = (rows, stock, now) => {
    const byGroup = new Map();
    for (const t of rows) {
      if (!t.sow || !isOpen(t) || !t.line.group) continue;
      const g = t.line.group;
      const list = byGroup.get(g) || [];
      list.push(t.line);
      byGroup.set(g, list);
    }
    const shareGroup = t => {
      if (!t.sow || !isOpen(t) || !t.line.group) return null;
      const list = byGroup.get(t.line.group);
      return list && list.length > 1 ? t.line.group : null;
    };
    const loads = hardenLoads(rows.filter(t => !t.sow && isOpen(t))), loadOf = t => loads.find(x => x.rows.includes(t));
    return rows.flatMap((t, i) => {
      const group = shareGroup(t), load = loadOf(t);
      const el = rowEl(t, stock, now);
      if (load) {
        el.classList.add('shared');
        return !i || loadOf(rows[i - 1]) !== load ? [loadLine(load), el] : [el];
      }
      if (!group) return [el];
      el.classList.add('shared');
      return !i || shareGroup(rows[i - 1]) !== group ? [shareLine(t.line, byGroup.get(group)), el] : [el];
    });
  };
  /**
   * Hardening jobs that stand in the same trays are one carry for the crew (#783): the trays counted once, the jobs left apart.
   * Only those that stand together in the list get the line; each row names whom it shares with wherever it stands.
   */
  function hardenLoads(rows) {
    const loads = [];
    rows.forEach((t, at) => {
      const c = carried(t.line);
      if (!c) return;
      const hit = loads.filter(x => c.ids.some(id => x.ids.has(id)));
      for (const x of hit) loads.splice(loads.indexOf(x), 1);
      loads.push({ word: c.word, ids: new Set([...hit.flatMap(x => [...x.ids]), ...c.ids]), rows: [...hit.flatMap(x => x.rows), t], at: [...hit.flatMap(x => x.at), at] });
    });
    return loads.filter(x => new Set(x.rows.map(t => t.line.name)).size > 1 && Math.max(...x.at) - Math.min(...x.at) === x.at.length - 1);
  }
  function loadLine(load) {
    const crop = [...new Set(load.rows.map(t => T.short(t.line.crop.name)))].join(' and ');
    const lead = `${crop}: ${plural(new Set(load.rows.map(t => t.line.name)).size, 'variety', 'varieties')} share ${plural(load.ids.size, load.word)}`;
    return h('div.tk-share', { dataset: { group: load.rows[0].key, hook: 'tasks-carry' } }, h('b', TRAY(), h('span', lead)));
  }
  /**
   * What is late stands under today's work as one line that opens: the word Late, how much it holds (as a group's line says it)
   * and how far back it goes. A press opens its rows in place, oldest first, with "Mark all done"; another folds them. Each half
   * stays as the grower left it while the page is open: today's work comes first.
   */
  let lateArrive = null;
  /** The Late line's figures: how many, its trays, since when. On a phone the trays and the weekday are left off, so the line, pinned at the top, is one line. */
  function lateFigures(rows) {
    const f = fillFigures(rows), wd0 = d(rows[0].due);
    return [h('span.tk-fig', num(rows.length)), f && f.trays ? [h('span.tk-late-trays', ' · ', h('span.tk-fig', plural(f.trays, 'tray')))] : null, f && f.sheets ? [h('span.tk-late-trays', ' · ', h('span.tk-fig', plural(f.sheets, 'rockwool sheet')))] : null,
      ' · ', h('span.tk-fig', 'since ', h('span.tk-wd', `${UI.DAYS[wd0.getDay()]} `), day(wd0))];
  }
  function lateLine(id, rows, stock, now) {
    if (!rows.length) return null;
    const open = !!ui.shown[id + ':late'];
    return h('div.tk-late' + (open ? '.open' : ''), { dataset: { half: id, hook: 'tasks-late-group' } },
      h('div.tk-late-head',
        h('button.tk-late-btn', { type: 'button', 'aria-expanded': String(open), dataset: { act: 'late', half: id, hook: 'tasks-late' } },
          h('span.tk-sec-name', 'Late'), h('span.tk-sec-n', lateFigures(rows)), CHEV()),
        open ? allButton(rows, true) : null),
      open ? h('div.tk-late-rows' + (lateArrive === id ? '.arrive' : ''), { dataset: { hook: 'tasks-late-rows' } }, listRows(rows, stock, now)) : null);
  }
  /**
   * What today holds for a half, decided in this one place from every task of it due today, wherever and whenever it was recorded
   * or skipped: some still to do ('due'), all of it done ('done'), or nothing due ('none'). Late work and what was recorded today
   * do not change it, so the day and the week say the same.
   */
  /** Whether some of a half's work due today was skipped: then what is closed is "nothing left", not "done", wherever it is said. */
  const skippedToday = (id, now) => tasks().some(t => (!id || t.half === id) && t.due === now && t.state === 'skipped');
  const todayIs = (id, now) => { const all = standing(now).filter(t => t.half === id && t.due === now); return all.some(isOpen) ? 'due' : all.length ? 'done' : 'none'; };
  /**
   * Today's own rows first, then the Late line. With nothing still due today: one quiet line when late work stands under it; with
   * nothing late, on today's day view (`whole`), the full answer (done for today, or nothing planned), and on the week nothing.
   */
  function todayFirst(id, s, stock, now) {
    const due = s.open.filter(t => t.due === now), late = s.open.filter(t => t.due < now), is = due.length ? 'due' : todayIs(id, now);
    // while Late is folded Today's heading counts its jobs only: Trays to fill, above it, carries the trays (said once)
    const skipped = skippedToday(id, now), head = is === 'due' && due.length ? group('Today', '', due, stock, now, true, !ui.shown[id + ':late'])
      : late.length ? h('p.tk-none', { dataset: { hook: 'tasks-none-today' } }, is === 'done' ? (skipped ? 'Nothing is left for today.' : 'Everything due today is done.') : 'Nothing is due today.')
      : null;
    return [head, lateLine(id, late, stock, now), earlierLine(s.earlier)];
  }
  const dayLabel = (k, now) => k === plus(now, 1) ? ['Tomorrow ', h('i', shortDay(k))] : [`${FULL[d(k).getDay()]} `, h('i', day(d(k)))];

  /**
   * The figures that lead on today's day view and on This week (today first): the half's own work, today's or the
   * rest of this week's, with work done on any day counting as done, as todayIs reads it; and beside it what is late, which is the
   * Late line's own count. Null on any other day or week, which keep their own figures.
   */
  function leadOf(id, now) {
    if (!live()) return null;
    const own = standing(now).filter(t => t.half === id && t.due >= ui.week && t.due <= plus(ui.week, 6) && (!isOpen(t) || t.due >= now));
    const open = own.filter(isOpen).length;
    return { open, done: own.length - open, late: onScreen(id).open.filter(t => t.due < now).length };
  }
  // ── what is on screen: one day, or a whole week ──
  /** Every job but those of sowings never done, more than two weeks late: they stand in one line over the lists (js/todaymissed.js). */
  const standing = now => { const { gone } = root.LRFTodayMissed.split(tasks(), now); return gone.size ? tasks().filter(t => !gone.has(t)) : tasks(); };
  /** What of those jobs a day holds: still to do, and done on it. Today holds whatever is late too. */
  const onDay = (list, k, now) => ({ open: list.filter(t => isOpen(t) && (k === now ? t.due <= now : k > now && t.due === k)), done: list.filter(t => t.on === k) });
  /** The jobs of any one day as Today's page of that day lists them, whichever day is on screen: late, its own, done, and those of the houses and fields (js/farmday.js). */
  function dayJobs(k) {
    const now = App.today(), s = onDay(standing(now).filter(t => !isEarlier(t, now)), k, now);
    return { late: s.open.filter(t => t.due < now), own: s.open.filter(t => t.due >= now), done: s.done, house: houseJobs(now, k) };
  }
  /** The tasks on screen for one half, or for both: still to do, and done. Today, and this week, also hold whatever is late. `whole`: with the sowings never done, for the Nursery, which has no line for them. */
  function onScreen(half, whole) {
    const now = App.today(), every = (whole ? tasks() : standing(now)).filter(t => !half || t.half === half), earlier = every.filter(t => isEarlier(t, now)), all = ui.shown.earlier ? every : every.filter(t => !earlier.includes(t));
    const a = ui.week, end = plus(a, 6), cur = T.monday(now), shown = ui.day ? ui.day === now : a === cur, hid = shown && !ui.shown.earlier ? earlier : [];
    if (ui.day) return { ...onDay(all, ui.day, now), earlier: hid };
    return { open: all.filter(t => isOpen(t) && (a === cur ? t.due <= end : a > cur && t.due >= a && t.due <= end)), done: all.filter(t => t.on && t.on >= a && t.on <= end), earlier: hid };
  }
  /**
   * Work of plantings dated before the plan's year that was due before today and is not recorded (garlic planted last fall, a
   * December tray batch for January): the planner was never told of it, so it is not brought onto the lists as late by itself.
   * It stands as one quiet line, which opens it (earlierLine). What is dated in the plan's year is listed and late as before.
   */
  const isEarlier = (t, now) => isOpen(t) && t.before && t.due < now;
  function earlierLine(list) {
    if (!list.length) return null;
    const years = [...new Set(list.map(t => t.due.slice(0, 4)))].sort().join(' and ');
    return h('button.tk-more', { type: 'button', dataset: { act: 'earlier', hook: 'tasks-earlier' }, title: 'Work of plantings dated before this plan’s year, not recorded here. Open it to record it, skip it or leave it.' },
      `${plural(list.length, 'earlier job')} from ${years}, not recorded`);
  }
  const live = () => { const now = App.today(); return ui.day ? ui.day === now : ui.week === T.monday(now); };
  const later = () => { const now = App.today(); return ui.day ? ui.day > now : ui.week > T.monday(now); };
  const fold = (id, done, label, stock, now) => done.length ? [h('button.tk-fold', { type: 'button', 'aria-expanded': String(!!ui.shown[id]), dataset: { act: 'fold', half: id } }, `${label} `, h('b', num(done.length)), CHEV()),
    h('div.tk-fold-body' + (ui.shown[id] ? '' : '.shut'), h('div', done.map(t => rowEl(t, stock, now))))] : null;
  /** The next task still to do after today, said where a list has nothing left. */
  function nextLine(id, now) {
    const next = standing(now).find(t => t.half === id && isOpen(t) && t.due > now);
    return next ? h('button.tk-next', { type: 'button', dataset: { act: 'go', day: next.due } }, `Next: ${next.title.charAt(0).toLowerCase() + next.title.slice(1)}, ${next.due === plus(now, 1) ? 'tomorrow' : shortDay(next.due)}`) : null;
  }
  const finished = (name, words, id, now, said) => h('div.tk-finished', { dataset: { hook: 'tasks-finished' } }, h('span', TICK()), h('strong', said || `${name} is done for ${words}`), nextLine(id, now));
  /** A whole week, a day at a time: the same rows under a line for each day. */
  function weekBody(id, name, stock, now) {
    const a = ui.week, cur = T.monday(now), s = onScreen(id), out = [];
    if (a < cur) {
      for (let i = 0; i < 7; i++) { const k = plus(a, i); out.push(group(dayLabel(k, now), '', s.done.filter(t => t.on === k), stock, now)); }
      return out.some(Boolean) ? out : h('div.tk-empty', h('p', 'Nothing was recorded.'));
    }
    if (a === cur) out.push(...todayFirst(id, s, stock, now));
    for (let i = 0; i < 7; i++) { const k = plus(a, i); if (k > now) out.push(group(dayLabel(k, now), '', s.open.filter(t => t.due === k), stock, now)); }
    return [out.some(Boolean) ? out : a === cur && s.done.length ? finished(name, 'the week', id, now) : h('div.tk-empty', h('p', 'Nothing is planned.')), a === cur ? fold(id, s.done, 'Completed this week', stock, now) : null];
  }

  // ── "Trays to fill", at the head of Nursery: what the sowings on screen take, falling as they are ticked ──
  /** The trays, rockwool sheets and mix the open sowings in view take, by size, and how many varieties. Null when there is no sowing in trays. */
  function fillFigures(rows) {
    const sizes = new Map(), groups = new Set(), kinds = new Set(), own = (App.state.plan.lrfNext || {}).supplies || null, N = root.LRFNursery;
    const byGroup = new Map();
    for (const t of rows) {
      const l = t.line;
      if (!t.sow || l.kind === 'direct' || l.kind === 'live' || !isOpen(t)) continue;
      const b = l.batch;
      if (!b || b.medium === 'pots' || !l.group) continue;
      const list = byGroup.get(l.group.id) || [];
      list.push(l);
      byGroup.set(l.group.id, list);
    }
    let trays = 0, sheets = 0, mix = 0;
    const take = (label, n, mixId) => { if (!(n > 0)) return; sizes.set(label, (sizes.get(label) || 0) + n); const each = mixId && N ? N.mixEach(own, mixId) : null; if (each != null) mix += n * each; };
    for (const t of rows) {
      const l = t.line;
      if (!t.sow || l.kind === 'direct' || !isOpen(t)) continue;
      kinds.add(l.variety ? l.variety.id : 'c:' + l.crop.id);
      if (l.kind === 'live') { const how = App.state.engine.liveSow(l.crop), n = whole(l.trays); trays += n; take(how.how === 'cells' && how.cells > 0 ? `${num(how.cells)}-cell live tray` : 'live tray', n, how.how === 'cells' && how.cells > 0 ? 'tray-' + how.cells : 'open'); continue; }
      const b = l.batch;
      if (!b || b.medium === 'pots') continue;
      const g = l.group, key = g ? g.id : l.key;
      if (groups.has(key)) continue;   // trays shared by several sowings are counted once
      groups.add(key);
      const n = g ? groupTrays(g, byGroup.get(g.id) || []) : whole(b.trays);
      const cells = (g || b).tray.cells;
      if (l.kind === 'rockwool') { sheets += n; take(`${num(cells)}-cell sheet`, n, null); } else { trays += n; take(`${num(cells)}`, n, 'tray-' + cells); }
    }
    return trays + sheets ? { trays, sheets, mix, kinds: kinds.size, sizes: [...sizes].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]), undefined, { numeric: true })) } : null;
  }
  function fillHead(rows) {
    const f = fillFigures(rows);
    if (!f) return null;
    return h('div.tk-fill', { dataset: { hook: 'tasks-trays-to-fill' } },
      // each figure is kept whole (a span that does not break), and the sizes stand after a break of their own
      h('div.tk-fill-head', h('span.tk-sec-name', 'Trays to fill'), h('span.tk-sec-n', wholeFigures([f.trays ? plural(f.trays, 'tray') : '', f.sheets ? plural(f.sheets, 'rockwool sheet') : '', f.mix > 0 ? `${num(f.mix, f.mix < 10 ? 1 : 0)} cu ft mix` : '', plural(f.kinds, 'variety', 'varieties')]))),
      h('div.tk-fill-sizes', f.sizes.map(([label, n]) => h('span.tk-fig', h('b', num(n)), ` × ${label}`))));
  }

  // ── Upcoming weeks: one card under both lists, a line for each of the next four weeks ──
  const TO = { plugs: 'to sow', rockwool: 'to sow', live: 'to sow', direct: 'to direct sow', potup: 'to pot up', harden: 'to harden off', plant: 'to plant out', move: 'to move out', out: 'to pull out' };
  const TO_ORDER = ['to sow', 'to direct sow', 'to pot up', 'to harden off', 'to plant out', 'to move out', 'to pull out'];
  function upCell(name, list) {
    if (!list.length) return h('span.tk-up-cell.none', h('em', name), h('span.tk-up-fig', 'Nothing planned'));
    // trays as Trays to fill counts them: plug and live trays, those shared by several sowings once
    const fig = fillFigures(list), trays = fig ? fig.trays : 0, by = new Map(), seen = new Set(), pics = [];
    for (const t of list) { by.set(TO[t.id], (by.get(TO[t.id]) || 0) + 1); const k = t.line.variety ? t.line.variety.id : 'c:' + t.line.crop.id; if (!seen.has(k)) { seen.add(k); pics.push(t.line); } }
    return h('span.tk-up-cell', h('em', name),
      h('span.tk-up-fig', h('b', num(list.length)), ` ${list.length === 1 ? 'task' : 'tasks'}${trays ? ` · ${plural(trays, 'tray')}` : ''}`),
      h('span.tk-up-mix', TO_ORDER.filter(w => by.get(w)).map(w => `${num(by.get(w))} ${w}`).join(' · ')),
      h('span.tk-up-stack', pics.slice(0, 4).map(l => Thumbs.el({ varietyId: l.variety && l.variety.id, cropId: l.crop.id, color: App.state.engine.cropColor(l.crop), label: l.name, size: 32, cls: 'tk-up-thumb' })),
        pics.length > 4 ? h('i', `+${num(pics.length - 4)}`) : null));
  }
  /**
   * The four weeks after the week on screen, once that is a later week than this one; otherwise the four after this week (a week
   * gone by has nothing still planned: its open work is late, on today's list). Each says how far it is from this week.
   */
  function upcoming(now) {
    const cur = T.monday(now), from = ui.week && ui.week > cur ? ui.week : cur, all = standing(now).filter(isOpen);
    return h('section.tk-upcoming', { 'aria-label': 'Upcoming weeks', dataset: { hook: 'tasks-upcoming', from } },
      h('header', h('h3', 'Upcoming weeks'), GROUPS.map(([, name]) => h('span', App.nurseryWord(name))), h('i')),
      [1, 2, 3, 4].map(i => {
        const a = plus(from, 7 * i), z = plus(a, 6), w = diff(a, cur) / 7, inWeek = all.filter(t => t.due >= a && t.due <= z);
        return h('button.tk-up-row', { type: 'button', dataset: { act: 'upweek', week: a, hook: 'tasks-upcoming-week' } },
          h('span.tk-up-wk', h('b', w === 1 ? 'Next week' : span(a, UI.MONTHS)), h('small', w === 1 ? span(a, UI.MONTHS) : `in ${w} weeks`)),
          GROUPS.map(([id, name]) => upCell(App.nurseryWord(name), inWeek.filter(t => t.half === id))), CHEV());
      }));
  }

  // ── the message after a change: what was recorded, and what it moved ──
  const where = ids => new Map(ids.map(id => { const eng = App.state.engine, p = eng.planting(id), r = p && eng.calc(p); return [id, r ? { out: r.rack ? null : E.d2s(r.planned), first: E.validDate(r.first) ? E.d2s(r.first) : null } : {}]; }));
  /** What moved between two readings of the same plantings: the day they go out, and their first harvest. */
  function movedText(before, kindIsOut) {
    const after = where([...before.keys()]), pairs = name => { const set = new Set(); for (const [id, was] of before) { const now = after.get(id) || {}; if (was[name] && now[name] && was[name] !== now[name]) set.add(`${was[name]}|${now[name]}`); } return [...set].map(x => x.split('|')); };
    const say = (word, list) => !list.length ? '' : list.length === 1 ? `${word} ${day(d(list[0][0]))} → ${day(d(list[0][1]))}` : `${word} moves for ${plural(list.length, 'planting')}`;
    return [kindIsOut ? '' : say('planting out', pairs('out')), say('first harvest', pairs('first'))].filter(Boolean);
  }
  /**
   * The plantings whose sowing these jobs close without recording it. A planting potted up, hardened off or planted out was
   * sown, so its sowing, never recorded, leaves the list (js/seedlib.js SOWN_KINDS) and no seed comes off stock for it. Nothing
   * about that changes here: it is said, before and after, wherever the jobs are. One sown to a row and then potted up has its record: what went in. Its own sowing in the same step is recorded.
   */
  function sownWith(items) {
    const eng = App.state.engine, year = App.planYear(), asked = new Set(items.map(i => i.id + '|' + i.kind)), out = new Set();
    for (const i of items) {
      const p = eng.planting(i.id), s = p && SL.onTasks(eng, p, year) ? SL.sowing(eng, p) : null;
      if (!s || !(s.unit === 'seeds' || s.unit === 'g') || s.done || s.sown || s.begun || (s.failed && !s.done) || i.kind === s.kind || asked.has(p.id + '|' + s.kind) || Week.skipOf(p, s.kind)) continue;
      out.add(p.id);
    }
    return [...out];
  }
  /**
   * The day each of those sowings is recorded on if the grower takes its seed off stock: the day it was planned, as the plan stood
   * before the step, and never after the day of the step that closed it (a sowing comes before what follows it). Read before the step.
   */
  function sowDays(ids, items) {
    const eng = App.state.engine, out = new Map();
    for (const id of ids) {
      const p = eng.planting(id), s = p && SL.sowing(eng, p), step = items.filter(i => i.id === id).map(i => i.date).filter(Boolean).sort()[0];
      if (!s || !E.validDate(s.planned)) continue;
      const planned = E.d2s(s.planned);
      out.set(id, step && step < planned ? { kind: s.kind, date: step, early: true } : { kind: s.kind, date: planned, early: false });
    }
    return out;
  }
  /**
   * "Take seed off stock", offered in the answer of a step that closed sowings never recorded: those sowings recorded on their days,
   * the plan's own amount drawn from the oldest lots, as a step of its own with its own Undo. Not pressed, nothing changes.
   */
  function takeSeed(ids, sowOn) {
    const eng = App.state.engine, items = ids.map(id => { const p = eng.planting(id), s = p && SL.sowing(eng, p), at = sowOn.get(id); return s && at && !s.done && s.sown && s.kind === at.kind ? { id, kind: at.kind, date: at.date, early: at.early, own: !!at.own, ...(at.quantity != null ? { quantity: at.quantity } : {}) } : null; }).filter(Boolean);
    if (!items.length) { UI.toast('Nothing to take off stock: those sowings are recorded already, or taken back.'); return; }
    const first = items.map(i => i.date).sort()[0], units = new Set(items.map(i => SL.sowing(eng, eng.planting(i.id)).stockUnit)), unit = units.size === 1 ? [...units][0] : null;
    const done = App.recordWork(items.map(({ early, own, ...i }) => i), { date: first, follow: false });
    if (!done) return;
    // the day it was planned, or, where the step that closed it came first, that step's day: said as what it is
    const n = done.done.length, same = new Set(items.map(i => i.date)).size === 1, early = items.filter(i => i.early).length;
    const onDay = iso => shortDay(iso) + (iso.slice(0, 4) !== String(App.planYear()) ? `, ${iso.slice(0, 4)}` : '');   // the year where it is not the plan's
    const when = items.some(i => i.own) ? `on ${onDay(first)}` : !early ? (same ? `on ${onDay(first)}, the day ${n === 1 ? 'it was' : 'they were'} planned` : 'each on the day it was planned')
      : early === items.length && same ? `on ${onDay(first)}, the day of the step that followed, as ${n === 1 ? 'it was' : 'they were'} planned later`
        : 'each on the day it was planned, or on the day of the step that followed where that came first';
    UI.toast([`${plural(n, 'sowing')} recorded ${when}`,
      unit ? (done.used ? `${amountText(done.used, unit)} off stock` : 'nothing off stock: none on hand') + (done.untracked ? ` · ${amountText(done.untracked, unit)} not from a counted lot` : '') : done.used ? 'seed off stock' : 'nothing off stock: none on hand',
      done.failed.length ? `${plural(done.failed.length, 'sowing')} left as ${done.failed.length === 1 ? 'it was' : 'they were'}: ${done.failed[0].why}` : ''].filter(Boolean).join(' · '), { label: 'Undo', run: App.undo });
  }
  /**
   * A sowing closed by later work and never recorded, as its own Sowing row offers it (panel and card, #140): read from the plan as it
   * stands, nothing stored. In seeds or grams, not recorded, counted as sown, not failed. Its day: the day it was planned, or the day
   * of the first later step where that came first; never after that step (`by`).
   */
  function laterSowing(p) {
    const eng = App.state.engine, s = p && SL.sowing(eng, p);
    // seed use already recorded for it, in any unit (a record of an older kind, joined from another device, or from before a live tray
    // was changed between cells and an open tray, which `prior` does not count), or nothing left to sow: not offered
    const used = (s && Array.isArray(s.uses) ? s.uses : []).some(u => u && Number(u.quantity) > 0);
    if (!s || s.done || !s.sown || s.failed || !(s.unit === 'seeds' || s.unit === 'g') || !E.validDate(s.planned) || used || s.prior > 0 || !(s.estimate > 0)) return null;
    const pick = eng.harvestedOn(p), work = [...Object.entries(p.done || {}), ...(pick ? [['harvest', pick]] : [])];   // a harvest closes it as later work does
    const first = work.filter(([k, v]) => k !== s.kind && SL.SOWN_KINDS.includes(k) && E.validDate(E.s2d(String(v)))).map(([k, v]) => [String(v), k]).sort()[0] || null;
    const by = first ? first[0] : null, planned = E.d2s(s.planned), day = by && by < planned ? by : planned, today = App.today();
    return { kind: s.kind, planned, by, byKind: first ? first[1] : null, day, max: by && by < today ? by : today, estimate: s.estimate, stockUnit: s.stockUnit, unit: s.unit };
  }
  /** "Take off stock" on that row: the sowing recorded on the day and with the amount given (empty: the plan's), drawn as Take seed off stock draws it, and said in its words. */
  /** The amount typed on that row as the record will read it: empty is the plan's own; more than 0, in whole seeds or in grams; anything else null. */
  const laterAmount = (l, typed) => { const t = String(typed == null ? '' : typed).trim(), n = Number(t); return t === '' ? l.estimate : Number.isFinite(n) && n > 0 && (l.stockUnit === 'g' || Number.isInteger(n)) ? n : null; };
  /** What the row says, and refuses with, of an amount the record will not take. */
  const laterRefused = l => `Nothing taken off stock: type the seed that was used, ${l.stockUnit === 'g' ? 'in grams' : 'a whole number of seeds'}, more than 0.`;
  function takeSeedOn(id, date, quantity) {
    const p = App.state.engine.planting(id), l = laterSowing(p);
    if (!l) { UI.toast('Nothing to take off stock: that sowing is recorded already, or taken back.'); return; }
    // an empty box is the plan's own amount, as the record reads it, and is said as that amount; nothing is no seed to take off
    quantity = laterAmount(l, quantity);
    if (quantity == null) { UI.toast(laterRefused(l)); return; }
    // never after the later work that closed it: refused here, in the order rule's words, whatever the box allowed (the record's own
    // order rule has no pair for every later kind: moving out, an imported harvest or flip)
    if (l.by && date > l.by) { UI.toast(`That is after the ${SL.DONE_WORD[l.byKind] || 'later work'} already recorded for this planting (${l.by}).`); return; }
    const early = date === l.day && l.day !== l.planned;
    takeSeed([id], new Map([[id, { kind: l.kind, date, early, own: date !== l.planned && !early, quantity }]]));
  }
  /** The answer's buttons: Undo, and where the step closed sowings never recorded, the offer to take their seed off stock. */
  const answerActions = (closed, sowOn) => [{ label: 'Undo', run: App.undo }, closed.length ? { label: 'Take seed off stock', run: () => takeSeed(closed, sowOn) } : null].filter(Boolean);
  /** Of those, the ones whose sowing now reads as done with nothing recorded for it: what the answer after the step says. */
  const closedNow = ids => ids.filter(id => { const eng = App.state.engine, p = eng.planting(id), s = p && SL.sowing(eng, p); return !!s && !s.done && s.sown; });
  const sownText = (n, ahead) => (n ? `${plural(n, 'sowing')} never recorded ${ahead ? 'will count' : n === 1 ? 'now counts' : 'now count'} as done; ${n === 1 ? 'its' : 'their'} seed stays in stock` : '');
  /**
   * The sowings a step of later work closes, wherever it is recorded (Tasks, a planting's panel, its card): one reading, taken
   * before the step, of the items as they will be recorded (each with its day). `ahead` is what the step will do, said before it;
   * `after()`, read once the step is recorded, gives the answer's words and its buttons: Undo, and Take seed off stock where a
   * sowing was closed.
   */
  function closesSowings(items) {
    const quiet = sownWith(items), sowOn = sowDays(quiet, items);
    return { n: quiet.length, ahead: sownText(quiet.length, true),
      after: () => { const closed = closedNow(quiet); return { n: closed.length, text: sownText(closed.length), actions: answerActions(closed, sowOn) }; } };
  }
  /** The pairs of plantings booked into the same ground that hold one of these plantings, by the pair. */
  function groundPairs(ids) {
    const eng = App.state.engine, out = new Map();
    for (const id of ids) { const p = eng.planting(id), r = p && eng.calc(p); if (!r) continue; for (const o of eng.conflicts(p, r)) if (!o.rest && o.p) out.set([p.id, o.p.id].sort().join('|'), { p, other: o.p, bed: eng.bedOf(p.bedId) }); }
    return out;
  }
  /**
   * Ground a record or a delay left booked twice, said in its one answer, next to what was done: what now overlaps what, and that
   * it waits under Loose ends (the header's list). Never a notice of its own.
   */
  function groundText(was, ids, n) {
    if (!n) return '';
    const fresh = [...groundPairs(ids)].filter(([k]) => !was.has(k)).map(([, v]) => v);
    const one = n === 1 && fresh.length === 1 ? fresh[0] : null, a = one && App.cropLabel(one.p), b = one && App.cropLabel(one.other);
    const what = one ? `${a} now overlaps ${a === b ? 'another planting of it' : b} in ${App.bedLabel(one.bed)}` : `${plural(n, 'pair')} of plantings now share ground`;
    return `${what}: ${n === 1 ? 'one thing' : `${num(n)} things`} to settle, under Loose ends`;
  }
  const stockUnitOf = t => t.sow ? t.line.stockUnit : t.line.stock ? t.line.stock.stockUnit : null;
  /** Total expected marketable yield across a set of plantings in one crop unit, or null when mixed or unset. */
  function yieldTotal(eng, ids) {
    const F = root.LRFForecast;
    const ownGroups = (eng && eng.plan && eng.plan.lrfNext && eng.plan.lrfNext.groups) || null;
    let units = 0;
    let unit = null;
    let group = 'produce';
    for (const id of ids || []) {
      const p = eng && eng.planting(id);
      const r = p && eng.calc(p);
      const y = r && eng.yieldOf(p, r);
      if (!y || !y.set) continue;
      if (unit && unit !== y.unit) return null;
      unit = y.unit;
      group = F ? F.groupOf(r.c, y.unit, ownGroups) : 'produce';
      units += y.units;
    }
    return unit ? { units, unit, group } : null;
  }
  /** Forecast drop when recording a Pull out on `date` (without changing the plan), formatted in produce units, or ''. */
  function outDrop(items, date) {
    const eng = App.state.engine;
    const F = root.LRFForecast;
    if (!eng || !F || !items || !items.length) return '';
    const ids = [...new Set(items.map(i => i.id))];
    const before = yieldTotal(eng, ids);
    if (!before) return '';
    const ops = [];
    const ctx = { now: '', uid: () => 'preview', today: App.today() };
    for (const item of items) {
      const p = eng.planting(item.id);
      if (!p) continue;
      try {
        const res = Week.record(eng, null, p, 'out', { date, follow: false }, ctx);
        ops.push({ before: p, after: res.planting });
      } catch (_) {
        return '';
      }
    }
    if (!ops.length) return '';
    const after = yieldTotal(App.engineAfter(ops), ids);
    const drop = after && after.unit === before.unit ? Math.max(0, before.units - after.units) : 0;
    return drop > 0 && F.shown(drop) > 0 ? F.amount(drop, before.unit, before.group) : '';
  }
  /** Toast text for recording a Pull out on `date`, matching the approved grower copy. */
  function outRecordedText(cropNameRaw, date, due, beforeYield, afterYield) {
    const F = root.LRFForecast;
    const off = diff(date, due);
    const drop = beforeYield && afterYield && beforeYield.unit === afterYield.unit ? Math.max(0, beforeYield.units - afterYield.units) : 0;
    const dropText = drop > 0 && F && F.shown(drop) > 0 ? ` The forecast drops by ${F.amount(drop, beforeYield.unit, beforeYield.group)}.` : '';
    const timing = off < 0 ? `, ${days(-off)} early` : off > 0 ? `, ${days(off)} late` : '';
    return `${Week.cropName(cropNameRaw)} recorded as out on ${day(d(date))}${timing}.${dropText}`;
  }
  /** Record a task as done on a day, and say what that did. */
  function finishTick(t, date, seedQty) {
    if (App.crew) return root.LRFCrewToday.done([{ t, items: t.items() }], date);
    const items = seedItems(t, seedQty), now = App.today(), before = where(items.map(i => i.id)), off = diff(date, t.due), unit = stockUnitOf(t), ids = items.map(i => i.id), was = groundPairs(ids), closes = closesSowings(items.map(i => ({ ...i, date })));
    const beforeEngine = App.state.engine;
    const done = App.recordWork(items, { date, follow: true });
    if (!done) return false;
    const went = t.id === 'plant' ? wentOf(t.line.members.filter(m => done.done.some(x => x.id === m.p.id))) : null;
    const moved = movedText(before, t.id === 'plant' || t.id === 'direct'), said = closes.after(), sown = said.n;
    if (t.id === 'out') {
      if (!(done.done && done.done.length)) return false;
      const doneIds = done.done.map(x => x.id);
      const head = outRecordedText(t.line.crop.name, date, t.due, yieldTotal(beforeEngine, doneIds), yieldTotal(App.state.engine, doneIds));
      UI.toast([head, groundText(was, ids, done.overlaps), said.text,
        done.failed.length ? `${plural(done.failed.length, 'planting')} left as it was: ${done.failed[0].why}` : '',
        done.planOfRecord ? 'the plan as it stood is kept under Earlier versions as the plan of record' : ''].filter(Boolean).join(' · '), said.actions);
      return true;
    }
    UI.toast([t.stopped ? `${t.line.name}: ${t.stopped}${date === now ? '' : ` ${shortDay(date)}`}` : `${cap(cropWord(t.line.crop.name))} ${PAST[t.id]}${date === now ? (off ? ' today' : '') : ` ${shortDay(date)}`}${off > 0 ? `, ${days(off)} late` : off < 0 ? `, ${days(-off)} early` : ''}`,
      went ? `${num(went.n)} of ${num(went.of)} plants` : '',
      groundText(was, ids, done.overlaps),
      unit ? seedSummaryText(done.seedSummary, unit) : '',
      said.text, ...moved, off && !t.stopped && !moved.length && !sown ? 'nothing else moves' : '',
      done.held ? `${plural(done.held, 'planting')} would have left ${App.planYear()} and stayed where ${done.held === 1 ? 'it was' : 'they were'}` : '',
      done.failed.length ? `${plural(done.failed.length, 'planting')} left as it was: ${done.failed[0].why}` : '',
      done.planOfRecord ? 'the plan as it stood is kept under Earlier versions as the plan of record' : ''].filter(Boolean).join(' · '), withReviewStock(said.actions, done.seedSummary));
    return true;
  }
  const backText = done => (done.restored ? ` · ${plural(done.restored, 'planting')} back on the day first planned` : '') + (done.failed.length ? ` · ${plural(done.failed.length, 'planting')} left as it was: ${done.failed[0].why}` : '');
  const madeItems = t => t.line.members.filter(m => (t.sow ? m.s : m.st).done).map(m => ({ id: m.p.id, kind: t.sow ? m.s.kind : t.line.kind }));
  /** The presses a finished job was recorded by, the first one first: [{ items, place }]. Null where one press recorded it all. */
  function pressesOf(t) {
    if (App.crew || isOpen(t) || t.state === 'skipped') return null;
    const list = Week.presses(App.state.engine, madeItems(t));
    return list.length < 2 ? null : list.map(({ items }) => ({ items, place: placesText(t.line.members.filter(m => items.some(i => i.id === m.p.id))) }));
  }
  /** Untick a done task: its day is cleared, and what it took or pushed goes back; `items` names some of it. A skipped task comes back onto the list. */
  function takeBack(t, items) {
    if (App.crew) return root.LRFCrewToday.back(t);
    items = items || madeItems(t);
    const unit = stockUnitOf(t), some = items.length < madeItems(t).length ? `, ${placesText(t.line.members.filter(m => items.some(i => i.id === m.p.id)))},` : '';
    if (t.state === 'skipped') { if (App.skipWork(membersOf(t).filter(m => Week.skipOf(m.p, m.kind)).map(m => ({ id: m.p.id, kind: m.kind })), null)) UI.toast(`${t.title} is back on the list`, { label: 'Undo', run: App.undo }); return; }
    const done = t.sow ? App.takeBackSowings(items.map(i => i.id)) : App.takeBackWork(items);
    if (done) UI.toast(`${t.title}${some} taken back${done.returned && unit ? ` · ${amountText(done.returned, unit)} returned to stock` : ''}${done.lost && unit ? ` · ${amountText(done.lost, unit)} could not go back: that lot is gone` : ''}${backText(done)}`, { label: 'Undo', run: App.undo });
  }
  /** Put a task off to a day, on purpose, and say what moved with it. */
  function delayTo(t, date, follow = false) {
    const items = t.items(), before = where(items.map(i => i.id)), off = diff(date, t.due), ids = items.map(i => i.id), was = groundPairs(ids), done = App.delayWork(items, date, { quiet: true, follow });
    if (!done) return;
    // turned down by the plan's guard rails: said on the row it was asked on, once, and nothing changed (so nothing to undo)
    if (done.refused) { ui.said = { key: t.key, word: 'Not delayed', text: `to ${shortDay(date)}: ${done.refused.replace(/\.$/, '')}. Nothing changed.` }; return; }
    if (t.id === 'out') {
      UI.toast([`${Week.cropName(t.line.crop.name)} kept picking until ${day(d(date))}`, `last picking ${day(d(t.due))} → ${day(d(date))}`,
        done.failed.length ? `${plural(done.failed.length, 'planting')} left where it was: ${done.failed[0].why}` : '',
        groundText(was, ids, done.overlaps)].filter(Boolean).join(' · '), { label: 'Undo', run: App.undo });
      return;
    }
    const moved = movedText(before, t.id === 'plant' || t.id === 'direct');
    UI.toast([`${t.title} ${off > 0 ? 'put off to' : 'brought forward to'} ${date === App.today() ? 'today' : shortDay(date)}`, ...moved, moved.length ? '' : 'nothing else moves',
      done.moves.length > 2 ? `${num(done.moves.length)} crops after it move too` : done.moves.map(x => `${Week.cropName(App.state.engine.crop(App.state.engine.planting(x.id).cropId).name)} goes in ${day(d(x.to))}`).join(', '),
      done.failed.length ? `${plural(done.failed.length, 'planting')} left where it was: ${done.failed[0].why}` : '',
      groundText(was, ids, done.overlaps)].filter(Boolean).join(' · '), { label: 'Undo', run: App.undo });
  }
  function skipTask(t) {
    ui.open = null;
    ui.adjust = null;
    const items = t.items();
    if (!App.skipWork(items, App.today())) return;
    const eng = App.state.engine, start = items.length && items.every(i => eng.skippedStart(eng.planting(i.id)));   // nothing was sown (#1361)
    UI.toast(`${t.title} skipped · ${start ? 'its seed, trays and later jobs come off the lists; its bed and harvest stay in the plan' : 'the plan is unchanged'}`, { label: 'Undo', run: App.undo });
  }
  const calm = () => !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  /** A tick: at once when the task is not late, with the row struck through and folded away first; a late task is asked its day. */
  function tick(t, row) {
    if (!isOpen(t)) { if (completion) render(); if (App.crew) takeBack(t); else takeBackLast([t.key]); return; }
    const typed = !ui.adjust || ui.adjust.key !== t.key ? null : t.sow ? SL.typedAmount(rowStock(t), ui.adjust.value) : { ok: true, value: wentRead(t, ui.adjust.value).value };
    if (typed ? !typed.ok : seedWaiting([t])) return;
    const now = App.today(), used = typed ? typed.value : null;
    if (t.due < now) { openPop('done', t, null, null, used); return; }
    if (diff(t.due, now) >= AHEAD_ASK) { openPop('ahead', t, null, null, used); return; }
    strike(t, row, now, used);
  }
  /** A tick this many days or more before a task's day asks first; within a week it records at once. */
  const AHEAD_ASK = 7;
  // #779: what one day for all leaves open, said by the kind of job and the day each is now due
  const OPEN_JOB = { potup: 'potting-up job', harden: 'hardening job', field: 'planting-out job', move: 'moving-out job', out: 'pull-out job' };
  const waitingText = waiting => Object.keys(OPEN_JOB).map(kind => {
    const mine = waiting.filter(w => w.kind === kind), due = mine.map(w => w.due).sort();
    return mine.length ? `${plural(mine.length, OPEN_JOB[kind])} now due ${day(d(due[0]))}${due[due.length - 1] !== due[0] ? ` to ${day(d(due[due.length - 1]))}` : ''}` : '';
  }).filter(Boolean).join(' · ');
  /** The box "The later jobs were done that day too" is offered where a planting in these rows has its sowing and a later job. */
  const sowingAndLater = rows => { const sown = new Set(rows.filter(t => t.sow).flatMap(t => t.items().map(i => i.id))); return rows.some(t => !t.sow && t.items().some(i => sown.has(i.id))); };
  /** "Mark all done": the tasks of one group recorded on one day, as one step with Undo, and what that did said once. `part`: the one stopped part-way (jobOf). */
  function finishAll(keys, date, together, drawn, part) {
    // "each": every task on the day it was due, so that nothing moves; otherwise all of them on the one day chosen
    // `drawn`: an area button's jobs, looked up again; only those still open and free are recorded
    const area = drawn ? stillFree(drawn) : null, wanted = area && new Set(area.keep.map(j => `${j.id}|${j.kind}`));
    const each = date === 'each', list = (area ? [...new Set(area.keep.map(j => j.key))] : keys).map(k => jobOf(k, part)).filter(t => t && isOpen(t));
    const itemsOf = t => t.items().filter(i => !wanted || wanted.has(`${i.id}|${i.kind}`));
    const items = list.flatMap(t => itemsOf(t).map(i => (each ? { ...i, date: t.due } : i)));
    if (each) date = App.today();
    if (!items.length) { if (area) UI.toast(`Nothing recorded. ${leftText(area.left)}`); return; }
    const taskItems = list.map(t => ({ t, items: itemsOf(t) }));
    if (App.crew) {
      // every row goes in as a record of its own, worked after the one before it: the earlier jobs go first, and one they push past the day is not sent
      const waiting = each ? [] : App.previewWork(items, { date, follow: true }, { impact: false }).waiting, open = new Set(waiting.map(w => `${w.id}|${w.kind}`));
      const rows = taskItems.map(x => ({ ...x, ...(each ? { day: x.t.due } : {}), items: x.items.filter(i => !open.has(`${i.id}|${i.kind}`)) })).filter(x => x.items.length), nth = x => Math.min(...x.items.map(i => Week.ORDER.indexOf(i.kind)));
      return root.LRFCrewToday.done(rows.sort((a, b) => nth(a) - nth(b)), date, waitingText(waiting));
    }
    const now = App.today(), before = where(items.map(i => i.id)), ids = [...new Set(items.map(i => i.id))], was = groundPairs(ids), closes = closesSowings(items.map(i => ({ ...i, date: i.date || date })));
    const done = App.recordWork(items, { date, follow: true, together });
    if (!done) return;
    const normKind = k => (k === 'out' ? 'flip' : k);
    const doneSet = new Set(done.done.map(r => `${r.id}|${normKind(r.kind)}`));
    const succeeded = taskItems.filter(x => x.items.some(i => doneSet.has(`${i.id}|${normKind(i.kind)}`)));
    const stopped = succeeded.find(x => x.t.stopped), whole = succeeded.length - (stopped ? 1 : 0), count = whole || done.done.length;
    const allSowings = succeeded.length > 0 && succeeded.every(x => x.t.sow);
    const head = area ? areaHead(drawn, area.keep, area.left, done) : stopped && !whole ? '' : done.waiting.length
      ? `${plural(count, allSowings ? 'sowing' : 'task')} ${date === now ? 'today' : shortDay(date)} · ${waitingText(done.waiting)}`
      : allSowings && !each
        ? `${plural(count, 'sowing')} completed${date === now ? '' : ' ' + shortDay(date)}`
        : `${plural(count, 'task')} recorded ${each ? 'each on the day it was due' : date === now ? 'today' : shortDay(date)}`;
    const moved = movedText(before, list.every(t => t.id === 'plant' || t.id === 'direct')), said = closes.after(), sown = said.n;
    UI.toast([head, stopped ? `${stopped.t.line.name}: ${stopped.t.stopped}` : '', groundText(was, ids, done.overlaps),
      seedSummaryText(done.seedSummary, null),
      said.text, ...moved, !moved.length && !sown && !area ? 'nothing else moves' : '',
      done.held ? `${plural(done.held, 'planting')} would have left ${App.planYear()} and stayed where ${done.held === 1 ? 'it was' : 'they were'}` : '',
      done.failed.length ? `${plural(done.failed.length, 'planting')} left as ${done.failed.length === 1 ? 'it was' : 'they were'}: ${done.failed[0].why}` : '',
      done.planOfRecord ? 'the plan as it stood is kept under Earlier versions as the plan of record' : ''].filter(Boolean).join(' · '), withReviewStock(said.actions, done.seedSummary));
  }
  function markAll(keys, el) {
    const list = keys.map(byKey).filter(t => t && isOpen(t)), now = App.today();
    if (!list.length || seedWaiting(list)) return;
    if (list.some(t => t.due < now)) { openPop('all', null, el && el.id, list.map(t => t.key)); return; }
    ui.open = null; ui.adjust = null; finishAll(list.map(t => t.key), now);
  }
  let completion = null;
  function stopCompletionTimers(fold) {
    root.clearTimeout(fold.waiting);
    root.clearTimeout(fold.collapsing);
  }
  function cancelCompletion() {
    if (!completion) return;
    stopCompletionTimers(completion);
    completion = null;
  }
  function holdCompletion() {
    const previous = completion;
    const fold = { rows: previous ? previous.rows : new Map(), engine: App.state.engine, waiting: null, collapsing: null };
    if (previous) {
      stopCompletionTimers(previous);
      // If the grower starts again during the collapse, hold the rows where they are now.
      if (previous.collapsing !== null) {
        const sizes = Array.from(fold.rows.values(), held => [held, held.getBoundingClientRect().height, root.getComputedStyle(held).opacity]);
        for (const [held, height, opacity] of sizes) {
          held.classList.add('paused');
          held.style.height = height + 'px';
          held.style.opacity = opacity;
        }
      }
    }
    completion = fold;
    return fold;
  }
  function waitToCollapse(fold) {
    if (!fold.rows.size) { render(); return; }
    fold.waiting = root.setTimeout(() => {
      if (completion !== fold) return;
      if (calm()) { render(); return; }
      const rows = [...fold.rows.values()];
      for (const held of rows) held.classList.remove('paused');
      void rows[0].offsetHeight;
      for (const held of rows) { held.style.height = '0px'; held.style.opacity = '0'; }
      fold.collapsing = root.setTimeout(() => { if (completion === fold) render(); }, 300);
    }, 480);
  }
  /** Record each press now. Keep the other targets in place until the grower pauses. */
  function strike(t, row, date, seedQty) {
    const fromCard = carded() && ui.open === t.key;
    if (fromCard || !carded()) { ui.open = null; ui.adjust = null; }   // #777: another job's open card keeps what is typed in it
    if (!row || !row.isConnected || fromCard || onNursery()) { finishTick(t, date, seedQty); render(); return; }
    const fold = holdCompletion();
    fold.engine = null;
    let recorded = false;
    try { recorded = finishTick(t, date, seedQty); }
    catch (error) { if (completion === fold) render(); throw error; }
    if (completion !== fold) return;
    if (!row.isConnected) { render(); return; }
    fold.engine = App.state.engine;
    if (recorded) {
      row.style.height = row.getBoundingClientRect().height + 'px';
      const reduced = calm();
      row.classList.remove('open', 'pending');
      row.classList.add(reduced ? 'done' : 'ticking');
      row.dataset.state = reduced ? 'held' : 'folding';
      row.querySelector('[data-act="tick"]').setAttribute('aria-checked', 'true');
      fold.rows.set(t.key, row);
    }
    waitToCollapse(fold);
  }
  let noting = false;
  /** Something of a card kept, with the card left as it stands. */
  function kept(run) {
    noting = carded() && !onNursery();
    try {
      run();
    } finally {
      noting = false;
    }
  }
  function refresh() {
    // Recording emits a plan update synchronously. Cosmetic refreshes can wait too. A later engine change, such as Undo,
    // needs to show the new list at once.
    if (noting || (completion && (!completion.engine || completion.engine === App.state.engine))) return;
    render();
  }

  // ── the popup calendar: the one place a day is chosen (when it was done, what to put it off to, which day to look at) ──
  const rowOf = key => [...listHost().querySelectorAll('[data-line]')].find(r => r.dataset.line === key) || null;   // its line, before its card
  const cardOf = () => listHost().querySelector('[data-card]');
  function openPop(mode, t, anchor, keys, seedQty, part) {
    const now = App.today(), year = App.planYear(), first = `${year}-01-01`, last = `${year}-12-31`;
    const earliest = keys ? keys.map(byKey).filter(Boolean).map(x => x.due).sort()[0] || now : null;
    const bench = anchor === 'bnDate';   // the calendar of the Nursery's benches: the day picked is the day they are drawn on
    const at = bench ? E.d2s(App.state.date) : mode === 'go' ? (ui.day || ui.week) : mode === 'delay' ? (t.due > now ? t.due : now) : now, view = d(at < first && mode === 'delay' ? first : at);
    const back = focusMark(listHost());   // where the keyboard was, given back when the answer is in
    ui.pop = { mode, back, bench, part: part || null, key: t ? t.key : null, keys: keys || null, due: t ? t.due : null, seedQty: seedQty == null ? null : seedQty, seedIds: seedQty == null ? null : openIds(t), y: view.getFullYear(), m: view.getMonth(), anchor: anchor || null,
      lo: mode === 'go' ? '0000-01-01' : mode === 'delay' ? (now > first ? now : first) : mode === 'all' ? plus(earliest, -120) : t ? plus(t.due, -120) : now, hi: mode === 'go' ? '9999-12-31' : mode === 'delay' ? last : now };
    render(); drawPop(); placePop();
    ui.pop.loose = !!t && !rowOf(t.key);   // asked for a sowing that has no row on the page: it stands among those never done (js/todaymissed.js)
    // where no day works the focus goes to the way on, not to a day whose own hint would take that line's place
    const go = (ui.pop.offer && ui.pop.offer.none && $('tkPop').querySelector('[data-schedule]')) || $('tkPop').querySelector('.tk-quick button, .tk-menu button, .tk-cell:not([disabled])');
    if (go) go.focus({ preventScroll: true });
  }
  function closePop() {
    if (!ui.pop) return;
    const { back } = ui.pop;
    ui.pop = null;
    $('tkPop').hidden = true;
    $('tkScrim').hidden = true;
    render();
    focusBack(listHost(), back);
  }
  /** The job, or the jobs, the open calendar asks about, as they would be recorded. */
  const popJob = p => (p.key ? jobOf(p.key, p.part) : null);
  const popJobs = p => p.keys.map(k => jobOf(k, p.part)).filter(Boolean);
  /** Beside the list, so the row being answered for stays in view; a day to look at opens under the date that was pressed. */
  function placePop() {
    const p = ui.pop, pop = $('tkPop');
    $('tkScrim').hidden = false; pop.hidden = false; pop.style.left = ''; pop.style.top = '';
    if (isPhone()) return;
    const row = p.key ? rowOf(p.key) : p.keys ? rowOf(p.keys[0]) : null, box = row && p.key && ui.day && ui.open === p.key ? cardOf() || row : row, does = box && box.dataset.card ? 'done' : 'tick', anchor = (p.key && box && box.querySelector(`[data-act="${p.mode === 'delay' ? 'delay' : does}"]`)) || (p.anchor && $(p.anchor)) || (box && box.querySelector('[data-act="tick"]')) || $(onNursery() ? 'nuDate' : 'tkDate');
    if (!anchor) return;
    const r = anchor.getBoundingClientRect(), card = ((box && box.closest('.tk-list, .np-day-col')) || anchor).getBoundingClientRect(), w = pop.offsetWidth, ht = pop.offsetHeight, W = root.innerWidth, H = root.innerHeight;
    let left = null, top;
    if (row) { if (card.right + 12 + w <= W - 12) left = card.right + 12; else if (card.left - 12 - w >= 12) left = card.left - 12 - w; }
    if (left != null) top = Math.max(12, Math.min(r.top + r.height / 2 - 100, H - ht - 12));
    else { left = Math.max(12, Math.min(r.left, W - w - 12)); top = r.bottom + 8; if (top + ht > H - 12) top = Math.max(12, r.top - ht - 8); }
    pop.style.left = left + 'px'; pop.style.top = top + 'px';
  }
  /** Keep an open calendar on its job when something else changed, and close it when its job moved or went. */
  function syncPop() {
    const p = ui.pop;
    if (!p || $('tkPop').hidden) return;
    let alive = true;
    if (p.key) {
      const t = byKey(p.key);
      alive = !!(t && isOpen(t) && t.due === p.due && (p.loose || rowOf(p.key)) && (p.seedQty == null || openIds(t) === p.seedIds));
    } else if (p.mode === 'all') {
      const left = (p.keys || []).filter(k => {
        const t = byKey(k);
        return !!(t && isOpen(t) && rowOf(k));
      });
      if (!left.length) alive = false;
      else p.keys = left;
    }
    if (!alive) {
      const pop = $('tkPop');
      const inPop = document.activeElement && pop.contains(document.activeElement);
      const { back } = p;
      ui.pop = null;
      pop.hidden = true;
      $('tkScrim').hidden = true;
      for (const r of listHost().querySelectorAll('.pending')) r.classList.remove('pending');
      if (inPop) focusBack(listHost(), back);
      return;
    }
    const pop = $('tkPop');
    const active = document.activeElement && pop.contains(document.activeElement) ? document.activeElement : null;
    const attrs = ['pick', 'month', 'ahead', 'more', 'close', 'also', 'fit', 'review', 'save', 'schedule'];
    const heldAttr = active && active.dataset ? attrs.find(k => active.dataset[k] != null) : null;
    const heldVal = heldAttr ? active.dataset[heldAttr] : null;
    drawPop();
    if (!ui.pop) return;
    placePop();
    if (heldAttr) {
      const same = pop.querySelector(`[data-${heldAttr}="${CSS.escape(heldVal)}"]`);
      if (same && !same.disabled) same.focus({ preventScroll: true });
    }
  }
  // ── a delay's days, asked of the save before one is pressed (#759) ──
  /** The open calendar, with its answers dropped when the plan has changed under it. */
  function asked() {
    const p = ui.pop;
    if (p.seen !== App.state.engine) { p.seen = App.state.engine; p.fits = new Map(); p.offer = null; }
    return p;
  }
  /** What putting a task off to day k would meet (App.delayCheck: nothing written). Worked out when asked, kept while the plan is the same. */
  function fitOf(t, k) {
    const p = asked();
    let f = p.fits.get(k);
    if (!f) p.fits.set(k, f = App.delayCheck(t.items(), k));
    return f;
  }
  /** Why a day is refused, in one line: the crop in the way and the day it has the ground, else the save's own words. */
  function whyNot(t, f, it) {
    const no = f.no;
    if (!no || no.kind !== 'overlap' || !no.other) return f.why.replace(/\.$/, '');
    const eng = f.engine, o = no.other, r = eng.calc(o), from = eng.occupancyFrom(o, r), through = eng.occupancyThrough(o, r), name = eng.crop(o.cropId).name;
    const s = /[^s]s$/i.test(name), held = eng.bedOf(o.bedId), bed = t.items().length > 1 ? App.bedLabel(held, eng) : it ? 'it' : eng.isTower(held) ? 'this tower' : 'this bed';
    if (from > eng.occupancyFrom(no.p, no.r)) return `${name} ${s ? 'need' : 'needs'} ${bed} ${day(from)}`;
    return `${name} ${s ? 'hold' : 'holds'} ${bed} ${through === Infinity ? 'all season' : `until ${day(through)}`}`;
  }
  /**
   * A day worth offering by name: the save takes it for the whole row, nothing else is booked in that ground then (the save lets
   * a double booking already in the plan stay), a harvest is left, and it raises no new field-day warning.
   */
  function goodDay(t, f) {
    if (!f.ok || f.failed.length) return false;
    const field = (eng, p, r) => eng.warnings(p, r).some(w => w.k === 'field');
    return t.items().every(i => {
      const was = App.state.engine.planting(i.id), a = was && App.state.engine.calc(was), p = f.engine.planting(i.id), r = p && f.engine.calc(p);
      return !a || !r || (!f.engine.conflicts(p, r).length && !(a.harvestDays > 0 && !(r.harvestDays > 0)) && !(field(f.engine, p, r) && !field(App.state.engine, was, a)));
    });
  }
  /**
   * What the Delay calendar offers: `quick` the one press at its head, never one that would be refused; `blocked` the refusal of
   * the usual one, where it is refused; `first` that the offer is the first later day that works; `none` that no day does; `shut`
   * that the save takes no day at all, so no calendar is drawn.
   */
  function offerFor(t, usual) {
    const p = asked();
    if (p.offer) return p.offer;
    const out = { quick: usual || null, blocked: null, first: false, none: false, shut: false };
    const f = usual && fitOf(t, usual[0]);
    if (f && !f.ok) {
      out.blocked = f; out.quick = null;
      const days = [];
      for (let k = p.lo; k <= p.hi; k = plus(k, 1)) if (k !== t.due) days.push(k);
      const k = days.find(x => x > usual[0] && goodDay(t, fitOf(t, x)));
      if (k) { out.quick = [k, 'first day it fits']; out.first = true; }
      else if (f.no && !days.some(x => goodDay(t, fitOf(t, x)))) {
        out.none = true;
        // a day refused for another reason (potting up's order) has its own answer on the calendar, which stays
        out.shut = days.every(x => { const g = fitOf(t, x); return !g.ok && !!g.no; });
      }
    }
    return (p.offer = out);
  }
  /** For a day that fits: what it does to the season, from the forecast's own figures. '' where no amount changes. plain: the amounts alone, without the first pick. */
  function seasonText(t, f, plain) {
    const F = root.LRFForecast, read = eng => {
      const own = (eng.plan.lrfNext && eng.plan.lrfNext.groups) || null, sums = new Map();
      let first = null, none = null;
      for (const i of t.items()) {
        const p = eng.planting(i.id), r = p && eng.calc(p), y = r && eng.yieldOf(p, r);
        if (!y || !y.set) continue;
        const group = F.groupOf(r.c, y.unit, own), key = `${y.unit}|${group}`, sum = sums.get(key) || { units: 0, unit: y.unit, group };
        sum.units += y.units;
        sums.set(key, sum);
        if (!(r.harvestDays > 0)) none = r.frostCut ? `frost ${day(r.frostCut.day)}` : `harvest ends ${day(r.last)}`;
        else if (!first || r.first < first) first = r.first;
      }
      return { sums, first, none };
    };
    const a = read(App.state.engine), b = read(f.engine), said = [];
    for (const [key, was] of a.sums) {
      const now = b.sums.get(key), diff = (now ? now.units : 0) - was.units;
      if (F.shown(Math.abs(diff)) > 0) said.push(`${F.amount(Math.abs(diff), was.unit, was.group)} ${diff < 0 ? 'less' : 'more'}`);
    }
    if (!said.length) return '';
    const head = plain ? '' : !b.first ? `No harvest (${b.none})` : a.first && +a.first !== +b.first ? `First pick ${day(b.first)}` : '';
    const amounts = `about ${said.join(' and ')} this season`;
    return head ? `${head}, ${amounts}` : amounts[0].toUpperCase() + amounts.slice(1);
  }
  /**
   * For a day the save takes only because a double booking already in the plan may stay while it does not grow: what still has
   * the ground, and that saving leaves it so. '' where the moved ground is clear, or the delay moves no ground.
   */
  function twiceText(t, f) {
    const now = App.state.engine, eng = f.engine;
    for (const i of t.items()) {
      const was = now.planting(i.id), a = was && now.calc(was), p = eng.planting(i.id), r = p && eng.calc(p);
      if (!a || !r || +now.occupancyFrom(was, a) === +eng.occupancyFrom(p, r) && +now.occupancyThrough(was, a) === +eng.occupancyThrough(p, r)) continue;
      const o = eng.conflicts(p, r)[0];
      if (!o) continue;
      const held = eng.bedOf(p.bedId), bed = t.items().length > 1 ? App.bedLabel(held, eng) : eng.isTower(held) ? 'this tower' : 'this bed';
      const name = o.rest ? '' : eng.crop(o.p.cropId).name, s = /[^s]s$/i.test(name), till = o.through === Infinity ? 'all season' : `until ${day(o.through)}`;
      const who = o.rest ? `${bed[0].toUpperCase()}${bed.slice(1)} rests ${till}`
        : o.from > eng.occupancyFrom(p, r) ? `${name} ${s ? 'go' : 'goes'} in ${bed} ${day(o.from)}` : `${name} ${s ? 'are' : 'is'} in ${bed} ${till}`;
      return `${who}. Saving leaves it booked twice.`;
    }
    return '';
  }
  /** What is said of a day the save takes before it is saved, with its own button; '' saves on the press. */
  const beforeSave = (t, f) => [twiceText(t, f), seasonText(t, f)].filter(Boolean).join(' ');
  /** The calendar's resting line for a delay: why the day pressed or the usual day cannot be, or what the pressed day does. */
  function delayRest(t) {
    const p = ui.pop;
    if (p.ask) return beforeSave(t, fitOf(t, p.ask));
    if (p.over) return whyNot(t, fitOf(t, p.over));
    const o = p.offer;
    if (!o || !o.blocked) return 'Pick the day you mean to do it.';
    // after "in this bed:" the crop in the way is named mid-sentence and the bed is "it"
    const why = whyNot(t, o.blocked, o.none), ground = o.blocked.no && o.blocked.no.other;
    return o.none ? `No date works in this ${o.blocked.engine && o.blocked.no && o.blocked.engine.isTower(o.blocked.engine.bedOf(o.blocked.no.p.bedId)) ? 'tower' : 'bed'}: ${ground ? why[0].toLowerCase() + why.slice(1) : why}.` : `${why}.`;
  }
  // ── a job put off from its card (js/todayputoff.js): the crops after it move too, once that is said and pressed ──
  let offSeen = null, offAnswers = new Map();
  /** An answer worked out once for as long as the plan is the same. */
  function offOnce(key, make) {
    if (offSeen !== App.state.engine) { offSeen = App.state.engine; offAnswers = new Map(); }
    if (!offAnswers.has(key)) offAnswers.set(key, make());
    return offAnswers.get(key);
  }
  /** Several open jobs put off as one: a job of one is itself. */
  function togetherOf(keys) {
    const all = keys.map(byKey).filter(t => t && isOpen(t));
    return all.length < 2 ? all[0] || null : { key: all[0].key, id: '', title: `${num(all.length)} jobs`, due: all.map(t => t.due).sort()[0], items: () => all.flatMap(t => t.items()) };
  }
  /** How long those jobs can wait with nothing else moving (Week.canWait). */
  const offWait = keys => offOnce(`wait ${keys.join()}`, () => { const t = togetherOf(keys); return t && Week.canWait(App.state.engine, t.items(), plan => E.create(plan, root.LRFLibrary, { sowing: false })); });
  /**
   * What putting them off to a day does (App.delayCheck, the crops after them moved too): { ok, why } or { ok, own, after, amounts, twice } with own
   * and after as Week.effects says them, amounts and twice in words, and `quiet` where nothing but their own days changes.
   */
  function offCheck(keys, date) {
    return offOnce(`${date} ${keys.join()}`, () => {
      const t = togetherOf(keys), f = t ? App.delayCheck(t.items(), date, { follow: true }) : { ok: false, why: '' };
      if (!f.ok) return { ok: false, why: f.why, room: !!f.no };
      const was = App.state.engine, own = Week.effects(was, f.engine, [...new Set(t.items().map(i => i.id))]), after = Week.effects(was, f.engine, f.moves.map(x => x.id));
      const every = { items: () => [...own, ...after] }, amounts = seasonText(every, f, true), twice = twiceText(every, f);
      return { ok: true, engine: f.engine, own, after, amounts, twice, failed: f.failed, quiet: !after.length && !amounts && !twice && !f.failed.length && !own.some(x => x.none || x.frost) };
    });
  }
  /** For a day turned down: the last day before it that can be, and the job in the way when potting up would come after it: { fit, past }. */
  function offInstead(keys, date) {
    const t = togetherOf(keys), now = App.today();
    let fit = null;
    for (let i = 1; t && !fit && i <= 21 && plus(date, -i) > now; i++) if (plus(date, -i) !== t.due && offCheck(keys, plus(date, -i)).ok) fit = plus(date, -i);
    return { fit, past: t && Week.pastPotUp(App.state.engine, t.items(), date) };
  }
  function offSave(keys, date) {
    const t = togetherOf(keys);
    ui.open = null;
    ui.adjust = null;
    if (t) delayTo(t, date, true);
    render();
  }
  /** Close the calendar and show the planting in the way of its delay on the Timeline, at the day asked. */
  function reviewSchedule() {
    const p = ui.pop, t = byKey(p.key), k = p.over || t.due, f = p.over ? fitOf(t, k) : p.offer && p.offer.blocked;
    const id = (f && f.no && f.no.p.id) || t.items()[0].id;
    closePop();
    App.setDate(d(k));
    if (isPhone()) leavePhone();   // what is reviewed is chosen on the full planner's Timeline
    App.setView('timeline');
    App.select({ type: 'planting', id });
    root.LRFTimeline.reveal(id);
    requestAnimationFrame(() => {
      const scroll = $('tlScroll');
      if (scroll) scroll.scrollLeft = Math.max(0, E.dayDiff(d(k), new Date(App.planYear(), 0, 1)) * root.LRFTimeline.scale() - scroll.clientWidth / 3);
    });
  }
  /** What a day would mean, said before it is chosen. */
  function dayHint(k) {
    const p = ui.pop, now = App.today(), t = popJob(p), head = h('b', k === now ? 'Today' : shortDay(k));
    // sowings never recorded that the step will count as done, whatever the day: said beside what moves
    const sown = p.mode === 'all' || p.mode === 'done' ? sownWith(p.keys ? popJobs(p).flatMap(x => x.items()) : t ? t.items() : []).length : 0;
    if (k === 'each') return [h('b', 'Each on the day it was due'), ` · ${sown ? `nothing moves · ${sownText(sown, true)}` : 'nothing moves'}`];
    if (p.bench) return [head, ` · ${Bench.dayWords(k)}`];
    if (p.mode === 'go') {
      const n = k < now ? tasks().filter(x => x.on === k).length : standing(now).filter(x => isOpen(x) && (ui.shown.earlier || !isEarlier(x, now)) && (k === now ? x.due <= now : x.due === k)).length;
      return [head, ` · ${k < now ? `${num(n)} done` : `${num(n)} ${k === now ? 'to do' : 'planned'}`}`];
    }
    if (p.mode === 'all') {
      // what one day for all of them moves: plantings pushed out later by late sowing or hardening off, and harvests counted from a later day in the ground
      const list = popJobs(p), pre = App.previewWork(list.flatMap(x => x.items()), { date: k, follow: true, together: p.together }, { impact: false, firsts: true }), moved = pre.moved || [], firsts = (pre.firsts || []).filter(f => !f.none);
      const said = [moved.length ? `${plural(moved.length, 'planting')} ${moved.length === 1 ? 'goes' : 'go'} out up to ${days(Math.max(...moved.map(m => m.days)))} later` : '', firsts.length ? `${plural(firsts.length, 'first harvest')} ${firsts.length === 1 ? 'moves' : 'move'}` : '', noneText(pre.firsts)].filter(Boolean);
      const rest = [said.length ? said.join(' · ') : 'nothing moves', sownText(sown, true)].filter(Boolean).join(' · ');
      if (!pre.waiting.length) return [head, ` · ${plural(list.length, 'task')} · ${rest}`];
      // some of the list stays open: how many are recorded on the day, and what stays
      const open = new Set(pre.waiting.map(w => `${w.id}|${w.kind}`)), cannot = new Set(pre.failed.map(f => f.id));
      const recorded = list.filter(t => t.items().some(i => !open.has(`${i.id}|${i.kind}`) && !cannot.has(i.id)));
      return [h('b', `${plural(recorded.length, recorded.every(t => t.sow) ? 'sowing' : 'task')} ${k === App.today() ? 'today' : shortDay(k)}`), ` · ${waitingText(pre.waiting)} · ${rest}`];
    }
    const off = diff(k, t.due);
    if (p.mode === 'delay' && t && t.id === 'out') {
      return [head, ` · ${off > 0 ? `${days(off)} longer` : off < 0 ? `${days(-off)} sooner` : 'where it is now'} · last picking moves to ${day(d(k))}`];
    }
    const past = p.mode === 'delay' && t ? Week.pastPotUp(App.state.engine, t.items(), k) : null;
    if (past) return [head, ` · ${Week.pastText(past)}`];
    // the offered first day keeps the reason on screen: it has the focus as the calendar opens
    if (p.mode === 'delay' && p.offer && p.offer.first && p.offer.quick[0] === k) return delayRest(t);
    if (p.mode === 'delay' && t && !fitOf(t, k).ok) return [head, ` · ${whyNot(t, fitOf(t, k))}`];
    if (p.mode === 'delay' && t && twiceText(t, fitOf(t, k))) return [head, ` · ${twiceText(t, fitOf(t, k))}`];
    if (p.mode === 'delay') return [head, ` · ${off ? `${days(Math.abs(off))} ${off > 0 ? 'later' : 'sooner'}` : 'where it is now'} · ${t.line.members.some(m => Week.MOVES.includes(t.sow ? m.s.kind : t.line.kind)) ? 'what follows it moves as many days' : 'nothing else moves'}`];
    if (t && t.id === 'out') {
      const dropText = off < 0 ? outDrop(t.items(), k) : '';
      const effect = off < 0 ? `picking ends ${day(d(k))}${dropText ? `, forecast drops by ${dropText}` : ''}` : 'nothing moves';
      const alsoSown = sown ? ` · ${sownText(sown, true)}` : '';
      return [head, ` · ${off > 0 ? `${days(off)} late` : off < 0 ? `${days(-off)} early` : 'on its day'} · ${effect}${alsoSown}`];
    }
    // the record's own reckoning (App.previewWork, the step recordWork takes): a planting put in its bed late or early is picked from
    // that day, so its first harvest moves though nothing goes out later (#155)
    const pre = App.previewWork(seedItems(t, p.seedQty), { date: k, follow: true }, { impact: false, firsts: true }), moved = pre.moved || [], pairs = [...new Set(moved.map(m => `${m.from}|${m.to}`))].map(x => x.split('|'));
    return [head, ` · ${off > 0 ? `${days(off)} late` : off < 0 ? `${days(-off)} early` : 'on its day'} · ${!moved.length ? firstsText(pre.firsts) || 'nothing moves' : pairs.length === 1 && pairs[0][1] !== 'null' ? `planting out ${day(d(pairs[0][0]))} → ${day(d(pairs[0][1]))}, and the harvest with it` : `${plural(moved.length, 'planting')} ${moved.length === 1 ? 'goes' : 'go'} out ${days(Math.max(...moved.map(m => m.days)))} later`}${moved.length && noneText(pre.firsts) ? ` · ${noneText(pre.firsts)}` : ''}${sown ? ` · ${sownText(sown, true)}` : ''}`];
  }
  function restHint() {
    const p = ui.pop, t = popJob(p);
    if (p.bench) return 'Pick any day to see its benches.';
    if (p.mode === 'go') return ui.day ? 'Pick any day to see what it holds.' : 'Pick any day to see its week.';
    if (p.mode === 'delay' && t && t.id === 'out' && !p.over && !p.ask && !(p.offer && p.offer.blocked)) return 'Pick the new last picking day.';
    const past = pastChosen();
    if (past) return Week.pastText(past);
    if (p.mode === 'delay') return delayRest(t);
    // where Today would leave a job open, that is said as soon as the calendar opens: a phone has no hover
    if (p.mode === 'all' && App.previewWork(popJobs(p).flatMap(x => x.items()), { date: App.today(), follow: true }, { impact: false }).waiting.length) return dayHint(App.today());
    if (p.mode === 'all') { const sown = sownWith(popJobs(p).flatMap(x => x.items())).length; return 'One day for all of them, or each on the day it was due. A sowing or hardening off recorded after its day moves planting out, and the harvest, by as many days.' + (sown ? ` Whichever day: ${sownText(sown, true)}.` : ''); }
    const sown = t ? sownWith(t.items()).length : 0, also = sown ? ` Whichever day: ${sownText(sown, true)}.` : '';
    if (t && t.stopped) return 'The circled day is when it was due. The rest of it stays on the list.';
    return (t && (t.id === 'plugs' || t.id === 'rockwool' || t.id === 'harden') ? 'The circled day is when it was due: nothing moves. A later day moves planting out, and the harvest, by as many days.' : 'The circled day is when it was due.') + also;
  }
  /** The day pressed in the Delay calendar that was too late for potting up: the job it would come after, or null. */
  function pastChosen() {
    const p = ui.pop, t = p.mode === 'delay' && p.over && p.key ? byKey(p.key) : null;
    return t ? Week.pastPotUp(App.state.engine, t.items(), p.over) : null;
  }
  /** Under that line: the last day that fits, saved in one press, and the way to the job in the way. */
  function pastActions() {
    const p = ui.pop, past = pastChosen();
    if (!past) return null;
    const fits = past.date >= p.lo && past.date !== p.due;
    return [fits ? h('div.tk-quick', h('button', { type: 'button', dataset: { fit: past.date, hook: 'tasks-fit' } }, `${day(d(past.date))}, the last day that fits`)) : null,
      h('button.tk-plain', { type: 'button', dataset: { review: '1', hook: 'tasks-review' } }, `Review ${past.kind === 'harden' ? 'hardening' : 'planting out'}`)];
  }
  /** Close the calendar and open the row of the job in the way, on the day it stands on. */
  function review(past) {
    const t = tasks().find(x => !x.sow && x.line.kind === past.kind && x.line.members.some(m => m.p.id === past.id));
    closePop();
    if (!t) return;
    const now = App.today(), day = t.due > now ? t.due : now;
    if (ui.scope !== 'all') ui.scope = t.half;
    ui.tab = t.half;
    keepPrefs();
    if (t.due < now) ui.shown[t.half + ':late'] = true;
    if (onNursery() && t.half !== 'nursery') { App.setView('sow'); }
    if (!rowOf(t.key)) show(day, T.monday(day));
    if (!rowOf(t.key) && t.due < now) ui.work = 'late';   // more late jobs than the day shows of itself
    ui.open = t.key;
    render();
    const row = rowOf(t.key);
    if (row) { row.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' }); row.querySelector('.tk-words, .np-do-open')?.focus({ preventScroll: true }); }
  }
  /**
   * Whose first harvest a record moves (App.previewWork's firsts), in a few words: from and to where they are one pair, else how
   * many; and a planting the record leaves nothing to pick (the frost first) said as the Schedule says it, never with a day. '' for none.
   */
  function firstsText(firsts) {
    const list = (firsts || []).filter(f => !f.none), pairs = [...new Set(list.map(f => `${f.from}|${f.to}`))].map(x => x.split('|'));
    return [!list.length ? '' : pairs.length === 1 ? `first harvest ${day(d(pairs[0][0]))} → ${day(d(pairs[0][1]))}` : `${plural(list.length, 'first harvest')} move`, noneText(firsts)].filter(Boolean).join(' · ');
  }
  /** The plantings a record leaves with no harvest: "no harvest · frost Oct 18" for one (the Schedule's words), else how many. */
  function noneText(firsts) {
    const none = (firsts || []).filter(f => f.none);
    return !none.length ? '' : none.length === 1 ? `no harvest · ${noHarvestWhy(none[0])}` : `${plural(none.length, 'planting')} with no harvest`;
  }
  const noHarvestWhy = f => (f.frost ? `frost ${day(d(f.frost))}` : `harvest ends ${day(d(f.last))}`);
  /** What ticking a task today, before its day, would do: said before it is done. */
  function aheadText(t, now) {
    if (t.id === 'out') {
      const dropText = outDrop(t.items(), now);
      const sown = sownWith(t.items()).length;
      const alsoSown = sown ? `, and ${sownText(sown, true)}` : '';
      return `It is due ${shortDay(t.due)}, in ${days(diff(t.due, now))}. Ticked now, picking ends today${dropText ? ` and the forecast drops by ${dropText}` : ''}${alsoSown}.`;
    }
    if (t.stopped) return `It is due ${shortDay(t.due)}, in ${days(diff(t.due, now))}. Recorded now, what you marked is sown today and the rest stays on the list.`;
    const pre = App.previewWork(t.items(), { date: now, follow: true }, { impact: false, firsts: true }), firsts = pre.firsts || [], pairs = [...new Set(firsts.map(f => `${f.from}|${f.to}`))].map(x => x.split('|')), sown = sownWith(t.items()).length;
    return `It is due ${shortDay(t.due)}, in ${days(diff(t.due, now))}. Ticked now, it is recorded as done today${!firsts.length ? (sown ? '' : ', and nothing else moves') : pairs.length === 1 ? `, and its first harvest moves ${day(d(pairs[0][0]))} → ${day(d(pairs[0][1]))}` : `, and ${plural(firsts.length, 'planting')} ${firsts.length === 1 ? 'is' : 'are'} picked sooner`}${sown ? `, and ${sownText(sown, true)}` : ''}.`;
  }
  function drawPop() {
    const p = ui.pop, pop = $('tkPop'), now = App.today(), t = popJob(p);
    if (p.key && (!t || !isOpen(t))) { closePop(); return; }
    const head = (title, small) => [h('span.tk-grab', { 'aria-hidden': 'true' }), h('div.tk-pophead', h('div', h('strong', title), h('small', small)), h('button.tk-x', { type: 'button', 'aria-label': 'Close', dataset: { close: '1' } }, '×'))];
    const seedNote = t && t.stopped ? ` · ${t.stopped}` : !t || p.seedQty == null ? '' : typeof p.seedQty === 'object' ? ` · ${plural(Object.values(p.seedQty).reduce((k, n) => k + n, 0), 'plant')}` : ` · ${seedQtyText(p.seedQty, t.line.unit)} used`;
    if (p.mode === 'ahead') {
      clear(pop);
      add(pop, head('Done already?', `${t.title} · ${t.id === 'out' ? outPlace(t.line) : t.line.name}${seedNote}`), h('p.tk-ask', { dataset: { hook: 'tasks-ahead-ask' } }, aheadText(t, now)),
        h('div.tk-quick', h('button', { type: 'button', dataset: { ahead: 'yes', hook: 'tasks-ahead-yes' } }, 'Record it today', h('small', shortDay(now)))),
        h('button.tk-plain', { type: 'button', dataset: { close: '1', hook: 'tasks-ahead-no' } }, 'Not yet'));
      return;
    }
    if (p.mode === 'more') {
      const n = App.seasonRecords();
      clear(pop);
      add(pop, head('This season’s records', `${App.planYear()}`),
        h('div.tk-menu', h('button', { type: 'button', disabled: !(n.sowings + n.jobs + n.delays + n.skips), dataset: { more: 'takeback', hook: 'tasks-takeback' } }, 'Take back everything recorded…')));
      return;
    }
    if (p.mode === 'all' && !p.keys.map(byKey).some(x => x && isOpen(x))) { closePop(); return; }
    const inRange = k => k >= p.lo && k <= p.hi && !(p.mode === 'delay' && k === t.due);
    // put off from where the task stands: from today for one due today or late, from its own day for one planned later
    const usual = p.mode === 'delay' ? (t.due > now ? [[plus(t.due, 1), 'A day later'], [plus(t.due, 7), 'A week later']] : [[plus(now, 1), 'Tomorrow'], [plus(T.monday(now), 7), 'Next week']]).find(q => inRange(q[0])) : [now, 'Today'];
    const offer = p.mode === 'delay' ? offerFor(t, usual) : null, quick = offer ? offer.quick : usual;
    const first = new Date(p.y, p.m, 1), blanks = (first.getDay() + 6) % 7, n = new Date(p.y, p.m + 1, 0).getDate(), cells = [];
    const busy = p.mode === 'go' ? new Set(standing(now).flatMap(x => (isOpen(x) ? (ui.shown.earlier || !isEarlier(x, now) ? [x.due < now ? now : x.due] : []) : x.on ? [x.on] : []))) : null;
    for (let b = 0; b < blanks; b++) cells.push(h('i'));
    for (let i = 1; i <= n; i++) {
      const k = E.d2s(new Date(p.y, p.m, i)), ok = inRange(k), due = p.mode === 'done' && !!t && k === t.due, cur = p.mode === 'delay' && k === t.due;
      cells.push(h('button.tk-cell' + (k === now ? '.now' : '') + (due ? '.due' : '') + (cur ? '.cur' : '') + (p.mode === 'go' && k === (p.bench ? E.d2s(App.state.date) : ui.day) || k === p.ask || k === p.over ? '.sel' : '') + (busy && busy.has(k) ? '.has' : ''),
        { type: 'button', disabled: !ok, dataset: ok ? { pick: k } : {}, 'aria-label': `${shortDay(k)}${due ? ', the day it was due' : cur ? ', where it is now' : k === now ? ', today' : ''}` }, String(i)));
    }
    const lastOfPrev = E.d2s(new Date(p.y, p.m, 0)), firstOfNext = E.d2s(new Date(p.y, p.m + 1, 1)), eachSown = p.mode === 'all' ? sownWith(popJobs(p).flatMap(x => x.items())).length : 0;
    const tie = p.mode === 'all' && !App.crew && sowingAndLater(p.keys.map(byKey).filter(x => x && isOpen(x)));
    if (!tie) p.together = false;
    // the plan changed under the calendar: the day pressed fits now, or no longer does
    if (p.over && !pastChosen() && (p.mode !== 'delay' || fitOf(t, p.over).ok)) p.over = null;
    if (p.ask && !(fitOf(t, p.ask).ok && beforeSave(t, fitOf(t, p.ask)))) { p.over = fitOf(t, p.ask).ok ? null : p.ask; p.ask = null; }
    const shut = !!offer && offer.shut;
    // why a day cannot be, with the two ways on: the Timeline at this bed, and nothing moved by itself
    const stuck = !!offer && !pastChosen() && !p.ask && (!!p.over || !!offer.blocked && !!offer.blocked.no);
    const popTitle = p.mode === 'go' ? 'Go to a day' : p.mode === 'delay' ? (t && t.id === 'out' ? 'Keep picking until' : 'Delay it to') : p.mode === 'all' ? 'When were they done?' : 'When was it done?';
    const popSub = t ? `${t.title} · ${t.id === 'out' ? outPlace(t.line) : t.line.name}${seedNote}` : p.mode === 'all' ? `${plural(p.keys.length, 'task')}, all marked done on one day` : 'A dot marks a day with tasks';
    clear(pop);
    add(pop, h('span.tk-grab', { 'aria-hidden': 'true' }),
      h('div.tk-pophead', h('div', h('strong', popTitle), h('small', popSub)),
        h('button.tk-x', { type: 'button', 'aria-label': 'Close', dataset: { close: '1' } }, '×')),
      quick ? h('div.tk-quick', h('button', { type: 'button', dataset: { pick: quick[0], hook: 'tasks-quick' }, 'aria-describedby': offer && offer.first ? 'tkHint' : null },
        offer && offer.first ? [`${shortDay(quick[0])}, ${quick[1]}`] : [quick[1], h('small', shortDay(quick[0]))])) : null,
      p.mode === 'all' ? h('div.tk-quick.each', h('button', { type: 'button', dataset: { pick: 'each', hook: 'tasks-mark-all-each' }, title: 'Each recorded on the day it was due: nothing moves' }, 'Each on the day it was due', h('small', eachSown ? `nothing moves · ${plural(eachSown, 'sowing')} ${eachSown === 1 ? 'counts' : 'count'} as done` : 'nothing moves'))) : null,
      tie ? h('label.tk-also', h('input', { type: 'checkbox', checked: p.together, dataset: { also: '1', hook: 'tasks-mark-all-together' } }), 'The later jobs were done that day too') : null,
      shut ? null : h('div.tk-calhead', h('b', `${MONTH[p.m]} ${p.y}`), h('button', { type: 'button', 'aria-label': 'The month before', disabled: lastOfPrev < p.lo, dataset: { month: '-1' } }, '‹'), h('button', { type: 'button', 'aria-label': 'The month after', disabled: firstOfNext > p.hi, dataset: { month: '1' } }, '›')),
      shut ? null : h('div.tk-cal', ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(x => h('span', { 'aria-hidden': 'true' }, x)), cells),
      h('p.tk-hint', { id: 'tkHint', role: 'status' }, restHint()), pastActions(),
      p.ask ? h('div.tk-quick', h('button', { type: 'button', dataset: { save: p.ask, hook: 'tasks-delay-save' }, 'aria-describedby': 'tkHint' }, `${popTitle} ${shortDay(p.ask)}`)) : null,
      stuck ? h('button.tk-plain', { type: 'button', dataset: { schedule: '1', hook: 'tasks-schedule' }, 'aria-describedby': 'tkHint' }, 'Review schedule') : null);
  }
  function pick(k) {
    const { back } = ui.pop;
    // a day too late for potting up saves nothing: the calendar stays, says why, and offers what does fit
    const t = ui.pop.mode === 'delay' ? byKey(ui.pop.key) : null;
    const stay = (over, ask, on) => { ui.pop.over = over; ui.pop.ask = ask; drawPop(); placePop(); const go = $('tkPop').querySelector(on); if (go) go.focus(); };
    if (t && Week.pastPotUp(App.state.engine, t.items(), k)) { stay(k, null, '[data-fit], [data-review]'); return; }
    if (t) {
      // a day the save would refuse saves nothing and says why; one that stays booked twice or changes the season's amounts is said first
      const f = fitOf(t, k);
      if (!f.ok) { stay(k, null, '[data-schedule]'); return; }
      if (ui.pop.ask !== k && beforeSave(t, f)) { stay(null, k, '[data-save]'); return; }
    }
    answer(k);
    if (!ui.pop) focusBack(listHost(), back);
  }
  function answer(k) {
    const p = ui.pop, t = popJob(p), row = p.key ? rowOf(p.key) : null, weekly = !ui.day;
    ui.pop = null; $('tkPop').hidden = true; $('tkScrim').hidden = true;
    if (p.bench) { root.LRFTraysView.benchesOn(k); return; }
    if (p.mode === 'go') { if (weekly) show(null, T.monday(k)); else viewDay(k); return; }
    if (p.mode === 'all') { ui.open = null; ui.adjust = null; finishAll(p.keys, k, p.together, p.area, p.part); render(); return; }
    if (!t || !isOpen(t)) { render(); return; }
    if (p.mode === 'delay') { ui.open = null; ui.adjust = null; delayTo(t, k); render(); return; }
    if (row) row.classList.remove('pending');
    strike(t, row, k, p.seedQty);
  }

  // ── which day or week is on screen ──
  let swapped = false;
  /** One day on screen, or a whole week (day null). What the lists hold comes in with a small rise when it changes. */
  function show(dayIso, week) {
    swapped = ui.day !== dayIso || ui.week !== week;
    ui.day = dayIso; ui.week = week; ui.open = null; ui.said = null; ui.work = null; ui.farm = ui.done = false;
    root.LRFTodayDone.leave();
    ui.adjust = null;
    if (onNursery()) root.LRFTraysView.dated(ui.day || dayIn(ui.week));
    render();
  }
  /** The day that stands for a whole week: today in this week, else its Monday. */
  const dayIn = week => { const now = App.today(); return T.monday(now) === week ? now : week; };
  /** Set the day or the week without drawing: for a page that is about to show it. */
  let placed = false;
  function place(dayIso, week) {
    swapped = ui.day !== dayIso || ui.week !== week;
    ui.day = dayIso;
    ui.week = week;
    ui.open = null;
    ui.adjust = null;
    ui.said = null;
    placed = App.state.view !== 'trays';
  }
  const viewDay = k => show(k, T.monday(k));
  /** Arriving at another week shows all of it; this week opens on today. */
  const viewWeek = a => { const now = App.today(); show(a === T.monday(now) ? now : null, a); };
  function setScope(scope) { if (!SCOPES.some(x => x[0] === scope)) return false; ui.scope = scope; if (scope !== 'all') ui.tab = scope; keepPrefs(); render(); return true; }
  let arrive = null;
  /** Go to the list on one of its halves: from the Nursery's Week page on the same day or week, from elsewhere on the week the planner's date is in. */
  function open(scope) {
    if (scope && SCOPES.some(x => x[0] === scope)) { ui.scope = scope; if (scope !== 'all') ui.tab = scope; keepPrefs(); }
    const week = T.monday(E.d2s(App.state.date)), now = App.today();
    if (onNursery()) arrive = { day: ui.day, week: ui.week };
    else arrive = { day: week === T.monday(now) ? now : null, week };
    if (App.state.view !== 'sow') { App.setView('sow'); return; }
    const to = arrive;
    arrive = null;
    show(to.day, to.week);
  }
  // the job the Map was opened from, and how its page stood: one key on the Map goes back to it. Gone once the Map is left, whichever way
  let away = null;
  const planIs = () => `${(App.state.plan.settings || {}).farm || ''}|${App.planYear()}`;
  /** A line's place on the map; `key` is its job. */
  function showOnMap(m, key) {
    const t = byKey(key), host = listHost(), list = $('tkRows');
    away = t && { key, words: `Back to ${day(d(t.due))} · ${t.title}`, plan: planIs(), view: App.state.view, date: App.state.date, day: ui.day, week: ui.week, work: ui.work, open: ui.open === key, record: root.LRFTodayDone.on(),
      rows: rowsShown(host).map(r => r.dataset.line), top: host.parentElement.scrollTop, listTop: list ? list.scrollTop : 0 };
    App.setView('map');
    App.setDate(m.r.field);
    App.select({ type: 'planting', id: m.p.id });
  }
  /** What the Map's card offers: { words, go }, or null where it was not opened from a job of this plan. */
  const wayBack = () => (away && away.plan === planIs() ? { words: away.words, go: comeBack } : null);
  /** A day's record again, with the photo that was open: the grower comes back to it from the Map or from Water. */
  function toRecord(k, id) {
    viewDay(k);
    ui.done = k === App.today();
    root.LRFTodayDone.open(id);
  }
  /** The page as it stood. A job done, moved or taken away meanwhile is not opened: the keyboard goes to the open job nearest to where it stood. */
  function comeBack() {
    const to = away;
    if (!to) return;
    App.setDate(to.date);
    if (to.view === 'trays') place(to.day, to.week);
    else arrive = { day: to.day, week: to.week };
    App.setView(to.view, comeBack);
    if (App.state.view !== to.view) {   // the Map asks first about something not saved
      arrive = null;
      return;
    }
    if (to.record) { toRecord(to.day, to.record); return; }
    ui.work = to.work;
    const at = to.rows.indexOf(to.key), key = [...to.rows.slice(at), ...to.rows.slice(0, Math.max(0, at)).reverse()].find(k => isOpen(byKey(k) || {}) && rowOf(k));
    openJob(key === to.key && to.open ? key : null);
    const row = key && rowOf(key), list = $('tkRows');
    listHost().parentElement.scrollTop = to.top;
    if (list) list.scrollTop = to.listTop;
    if (!row) return;
    row.scrollIntoView({ block: 'nearest' });
    const on = (key === to.key && to.open && (cardOf() || row).querySelector('[data-act="map"]')) || row.querySelector('[data-act="open"]') || (row.matches('button') ? row : row.querySelector('button'));
    if (on) on.focus({ preventScroll: true });
  }
  const span = (a, names) => { const x = d(a), y = d(plus(a, 6)); return `${names[x.getMonth()]} ${x.getDate()} – ${y.getMonth() === x.getMonth() ? '' : names[y.getMonth()] + ' '}${y.getDate()}`; };

  /** Record harvest, as Today has it: the harvest sheet on the days at hand, and the window for a day gone by, which the sheet doesn't record. */
  function recordHarvest() {
    const now = App.today();
    if (ui.day ? ui.day < now : ui.week < T.monday(now)) harvestForm();
    else openPage('pick');
  }
  function harvestForm() {
    if (App.crew) return openPage('pick');   // a helper picks from the day's list
    wake();
    if (completion) render();
    if (isPhone()) {
      const t = $('toast');
      if (t) {
        t.classList.remove('show');
        try {
          if ('hidePopover' in t && t.matches(':popover-open')) t.hidePopover();
        } catch (_) {}
      }
    }
    root.LRFHarvestForm.open({ date: ui.day });
  }
  /** One half's list: its name, what of it is late, how much is done, and its rows. */
  function listEl(gi, lead, stock, now) {
    const [id, called] = GROUPS[gi], name = App.nurseryWord(called), isNow = live(), s = onScreen(id);
    const left = lead ? lead.open : s.open.length, n = lead ? lead.done : s.done.length, ring = isNow && left + n ? RING(10, 26) : null;
    if (ring) fillRing(ring, id, n / (left + n), 62.83);
    // beside today's figures, what is late, once: a press opens the Late line and brings it into view
    const jump = lead && lead.late ? h('button.tk-late-jump', { type: 'button', dataset: { act: 'jump', half: id, hook: 'tasks-late-jump' }, title: 'Open what is late' }, `${num(lead.late)} late`) : null;
    const fill = id === 'nursery' ? fillHead(isNow && !ui.shown[id + ':late'] ? s.open.filter(t => t.due >= now) : s.open) : null;
    const shorts = shortBanner(id, stock, now);
    return h('section.tk-list', { dataset: { half: id }, 'aria-label': name },
      h('header', h('h3', name), id === 'nursery' && App.feature('nursery') ? nurseryLink() : null, jump, h('span.tk-count', { dataset: { hook: 'tasks-count' } }, isNow ? (left + n ? `${num(n)} of ${num(left + n)}` : '') : later() ? (left ? `${num(left)} planned` : '') : (n ? `${num(n)} done` : '')), ring),
      h('div.tk-body' + (swapped ? '.swap' : ''), fill, shorts, weekBody(id, name, stock, now)));
  }
  /** From Tasks to the Nursery: the same week, by the tray, each drawn as it is filled. */
  function nurseryLink() {
    return h('button.link', { type: 'button', dataset: { hook: 'tasks-tray-map' }, title: 'The same week in the Nursery: each tray drawn with the rows every variety takes, and what to get ready', onclick: () => root.LRFTraysView.open('week') }, 'Trays');
  }
  // ── the Nursery's This week (js/nurseryweek.js): what stands on it, and what a press there does ──
  /**
   * What the page on screen holds of the Nursery's work: the day or week, its open and its done jobs, the jobs of an earlier year not
   * shown, the stock, the first job after what is on screen, and how many jobs the field has then.
   */
  function nursery() {
    ensureStock();
    const now = App.today(), s = onScreen('nursery', true), end = ui.day || plus(ui.week, 6), stock = App.stockNow();
    const after = tasks().filter(t => t.half === 'nursery' && isOpen(t) && t.due > (end > now ? end : now)), next = after.length ? after.filter(t => t.due === after[0].due) : [];
    return { now, day: ui.day, week: ui.week, live: live(), later: later(), open: s.open, done: s.done, earlier: s.earlier, stock, stockReady: stockReady(),
      shorts: shortages('nursery', stock, now), next, field: live() || later() ? onScreen('field').open.length : 0, said: ui.said };
  }
  /** What the days of the week on screen hold of the Nursery's work: [{ day, open, done, late }], late ones on the day they were due. */
  function nurseryDays() {
    const now = App.today(), every = tasks().filter(t => t.half === 'nursery' && (ui.shown.earlier || !isEarlier(t, now)));
    return [0, 1, 2, 3, 4, 5, 6].map(i => {
      const day = plus(ui.week, i), due = every.filter(t => isOpen(t) && t.due === day);
      return { day, open: due.filter(() => day >= now), late: due.filter(() => day < now), done: every.filter(t => t.on === day && !isOpen(t)) };
    });
  }
  /** What is said of a job beside its name: `flag` what stands in its way, `full` the same at length, `notes` the rest. Seed is said by `seedOf`. */
  function saysOf(t) {
    const l = t.line, notes = [yearText(t), l.state === 'part' || l.begun ? partNote(t) : ''], sf = isOpen(t) ? seasonFlag(t) : null, flag = isOpen(t) ? pastJob(t) || bedText(t) || (sf ? sf.text : '') : '', note = noteOf(t);
    if (isOpen(t) && l.delayedFrom) notes.push(`put off from ${shortDay(l.delayedFrom)}`);
    else if (isOpen(t) && t.sow && l.set) notes.push('its day set by hand');
    if (isOpen(t) && !t.sow && l.pushed.length) notes.push(`${days(Math.max(...l.pushed.map(f => f.days)))} later than first planned`);
    return { flag, full: sf && flag === sf.text ? sf.full : '', notes: notes.filter(Boolean), note };
  }
  /** The seed a sowing takes and what there is of it: null where stock is not read or it draws none; `entered` whether any lot of it is entered. */
  function seedOf(t, stock) {
    const l = t.line;
    if (!t.sow || !l.stockKey || !(l.estimate > 0) || !stockReady()) return null;
    const kept = stock[l.stockKey + '|' + l.stockUnit];
    return { need: l.estimate, have: (kept && kept.onHand) || 0, ordered: (kept && kept.onOrder) || 0, entered: !!kept, unit: l.unit };
  }
  /** Where a job's plants go and when: [place, day]. */
  function goesTo(t) {
    const shown = shownMembers(t.line);
    if (t.line.kind === 'live') {
      const plan = t.line.demand, c = plan && (App.state.plan.customers || []).find(x => x.id === plan.customerId);
      return [(c && c.name) || t.line.sub, `ready ${day((shown[0] || t.line.members[0]).r.first)}`];
    }
    return [placesText(shown), `out ${day(new Date(Math.min(...shown.map(m => +m.r.field))))}`];
  }
  /** The day those jobs would go out if they were recorded today, where that is later than planned; null where nothing moves. */
  function outIfToday(keys) {
    const items = keys.map(byKey).filter(t => t && isOpen(t)).flatMap(t => t.items()), { moved } = App.previewWork(items, { date: App.today(), follow: true }, { impact: false });
    const to = moved.map(m => m.to).filter(Boolean).sort()[0];
    return to ? { to, days: Math.max(...moved.map(m => m.days)) } : null;
  }
  /**
   * Record jobs answered as one. With a day, on that day: asked for by name on the key ("Sown today", "Sown Monday"). With none, today;
   * late ones are asked their day first, and ones a week or more off are asked whether they are done already. `quantity`: the seed one sowing took; `part`
   * { key, rows }: the one of them stopped part-way, with that many of its rows sown.
   */
  function record(keys, { date, quantity, part } = {}) {
    const list = keys.map(k => jobOf(k, part)).filter(t => t && isOpen(t)), now = App.today(), one = list.length === 1 ? list[0] : null;
    if (!list.length) return;
    if (!date && list.some(t => t.due < now)) {
      if (one) openPop('done', one, null, null, quantity, part);
      else openPop('all', null, null, list.map(t => t.key), null, part);
      return;
    }
    if (!date && list.some(t => diff(t.due, now) >= AHEAD_ASK)) { openPop('ahead', one || several(list.map(t => t.key), part), null, null, quantity, part); return; }
    if (one) finishTick(one, date || now, quantity);
    else finishAll(list.map(t => t.key), date || now, false, null, part);
    render();
  }
  /** Has a job a record to take back: it is done, skipped, or a sowing stopped part-way. */
  const recorded = t => !!t && (!isOpen(t) || !!(t.sow && t.line.begun));
  /** The plantings of those jobs whose record was written by the last press of them: one press writes one moment on all it records (js/appwork.js). */
  function lastRecorded(list) {
    const all = list.filter(t => t.state !== 'skipped').flatMap(t => t.line.members.filter(m => (t.sow ? m.s.done || m.s.begun : m.st.done)).map(m => {
      const kind = t.sow ? m.s.kind : t.line.kind, entry = t.sow && !m.s.done ? App.state.engine.partsSown(m.p).pop() : Week.lastRecord(m.p, kind);
      return { t, id: m.p.id, kind, at: String((entry && entry.at) || '') };
    }));
    const last = all.reduce((x, r) => (r.at > x ? r.at : x), '');
    return all.filter(r => (last ? r.at === last : r.t === all[0].t));   // records with no moment are not known to be one press: one job at a time
  }
  /** Take back what the last press of those jobs recorded, as one step: never an earlier press, and never a skip beside it. */
  function takeBackLast(keys) {
    const list = keys.map(byKey).filter(recorded), last = lastRecorded(list), jobs = [...new Set(last.map(r => r.t))];
    if (!last.length) { if (list.length) takeBack(list[0]); return; }
    const done = jobs[0].sow ? App.takeBackSowings(last.map(r => r.id)) : App.takeBackWork(last.map(({ id, kind }) => ({ id, kind })));
    if (!done) return;
    const units = new Set(jobs.map(stockUnitOf)), unit = units.size === 1 ? [...units][0] : null;
    UI.toast(`${jobs.length === 1 ? jobs[0].title : plural(jobs.length, jobs[0].sow ? 'sowing' : 'job')} taken back${done.returned ? ` · ${unit ? amountText(done.returned, unit) : 'seed'} returned to stock` : ''}${done.lost ? ` · ${unit ? amountText(done.lost, unit) : 'some seed'} could not go back: that lot is gone` : ''}${backText(done)}`, { label: 'Undo', run: App.undo });
  }
  /** Put jobs answered as one off to another day, on the calendar; `anchor` is the id of the key pressed. */
  function putOff(keys, anchor) {
    const t = keys.length === 1 ? byKey(keys[0]) : several(keys);
    if (t && isOpen(t)) openPop('delay', t, anchor);
  }
  const onTask = (key, run) => { const t = byKey(key); if (t && isOpen(t)) run(t); };
  const desk = { nursery, days: nurseryDays, says: saysOf, seed: seedOf, goesTo, outIfToday, record, putOff, setKey, takeBack: takeBackLast, lastPress: keys => [...new Set(lastRecorded(keys.map(byKey).filter(recorded)).map(r => r.t))], rowsToStop, seedsTo,
    skip: key => onTask(key, skipTask), note: (key, text) => onTask(key, t => App.noteWork(t.items(), text)), shared: sharedOn, shareEl, byBed,
    /** The seed one sowing takes, as the record will read it: { planned, unit, stockUnit, says(typed) → { ok, value, why, words } }. */
    amount: key => { const t = byKey(key), rs = rowStock(t); return { planned: rs.estimate, unit: rs.unit, stockUnit: rs.stockUnit, can: !!(rs.key && rs.stockUnit), says: typed => { const r = SL.typedAmount(rs, typed); return { ...r, words: r.ok ? root.LRFPanels.onHandSays(rs, r.value) : r.why }; } }; },
    // what Today draws its jobs from (js/today.js)
    page: todayPage, on: dayJobs, tickFarm: t => tickHouse(t, App.today()), mode: setMode, members: t => shownMembers(t.line), verb: t => ACT[t.id], past: t => PAST[t.id], short: shortText, waits: t => !!bedText(t), freeOn: bedFreeOn, areas: areaRuns, slot: t => slotText(t.line).replace(/–/g, ' to '),
    place: t => (t.id === 'out' ? outPlace(t.line) : t.id === 'live' ? goesTo(t)[0] : placesText(shownMembers(t.line))), after: t => outNext(t.line), picked: key => ui.mapPick[key],
    typed: key => (ui.adjust && ui.adjust.key === key ? ui.adjust.value : null), type: (key, value) => { ui.adjust = { key, ids: openIds(byKey(key)), value }; },
    /** The beds a job sets plants out in, for js/bedrow.js. A tower's plants stand all round it, so two rows of them are shown. */
    beds: t => countable(t).map(m => ({ id: m.p.id, place: memberPlace(m), crop: m.r.c, variety: App.state.engine.variety(m.p.varietyId), planned: Math.round(m.r.plants), rows: m.r.tw ? 2 : Math.max(1, m.r.rows || 1) })), wentRead, wentIn, pressesOf,
    markAll: keys => markAll(keys), showEarlier: () => { ui.shown.earlier = true; render(); },
    offWait, offCheck, offInstead, offSave, review, shutJob: () => { ui.open = null; ui.adjust = null; },
    toRecord, calendar: id => openPop('go', null, id), show: (dayIso, week) => show(dayIso, week), openStock, amountText, handling: t => (t.sow ? [howText(t.line), howNote(t.line)] : jobHow(t.line)), carried: t => carried(t.line),
    /** The plantings a job is for, by place, for the way to the Map. */
    places: key => { const t = byKey(key); return t ? mapTargetsOf(t).map(m => ({ id: m.p.id, name: memberPlace(m) })) : []; },
    toMap: (key, id) => { const t = byKey(key), all = t ? mapTargetsOf(t) : [], m = all.find(x => x.p.id === id) || all[0]; if (m) showOnMap(m, key); },
    unsaid: () => { ui.said = null; } };

  // ── the To dos of the houses and fields. They are the plan's, so they stand here signed out or with Climate off ──
  const farmBook = () => App.state.plan.lrfNext?.waterFeed || {};
  /**
   * The jobs that belong to a house or a field and not to a planting: the greenhouse season's, what a farm walk left to do, leaks to
   * mend, and To dos that name a house. Each with `due`, `late` in days, `kind` and `place` ("House A · 3"). A walk's job is its
   * week's, so it is late from the next Monday; one with no day is never late. They stand on today's list until they are done. A job
   * in a part of the farm that is left out waits off the list with it, and so do the season's, which are the greenhouses' own.
   */
  function houseJobs(now, k = ui.day) {
    const here = k ? k === now : live(), from = k || ui.week, end = k || plus(ui.week, 6), K = root.LRFWalkLog, book = farmBook(), eng = App.state.engine, shows = App.shows();
    if (!here && !k && !later()) return [];
    const leaks = new Set(K.walks(book).flatMap(w => Object.keys(w.leaks || {})));
    const one = t => {
      const season = t.id.startsWith('season-'), walked = t.from ? t.from.walk.slice(t.from.walk.lastIndexOf('|') + 1) : null;
      const kept = book.tasks[t.id] || {};
      if (season ? root.LRFClimateSeason.retired(t.id) || !t.due : !walked && !leaks.has(t.id) && !t.gardenId && !kept.rec) return null;   // one a helper added is on the list, also with no place
      const due = t.due || (walked ? plus(T.monday(walked), 6) : null), bed = t.bedId && eng.bedOf(t.bedId), garden = bed ? eng.gardenOf(bed) : App.state.plan.gardens.find(g => g.id === t.gardenId);
      if (season ? !shows.greenhouses : !(bed ? shows.bed(bed) : shows.garden(garden))) return null;
      return { ...t, rec: kept.rec || null, who: kept.rec ? kept.who : '', tick: kept.tick || null, due, late: !t.done && due && due < now ? diff(now, due) : 0, kind: season ? 'season' : leaks.has(t.id) ? 'leak' : 'house', place: bed ? App.bedLabel(bed) : garden ? garden.name : season ? 'Greenhouse' : '' };
    };
    const shown = t => (t.done ? (k ? t.done === k : here && t.done === now) : k && k < now ? false : here ? !t.due || (t.from ? true : t.due <= end) : t.due && !t.from && t.due <= end && t.due >= from);
    return K.tasks(book).map(one).filter(t => t && shown(t)).sort((p, q) => (p.due || '9').localeCompare(q.due || '9') || p.id.localeCompare(q.id)).concat(here ? dampJobs(now) : [], here && App.feature('water') ? lowerJobs(now) : [], here && App.feature('restaurants') && !App.crew ? tellJobs(now) : []);
  }
  /**
   * A house of tomatoes whose nights have been damp long enough for leaf mold, one line, on the day the rule says it (js/houserisk.js). It is worked out and not
   * kept in the plan. Its ring keeps what was done about it as a To do of that house, already done, and taking that back takes the To do away.
   */
  const isDamp = t => t.id.startsWith('damp-');
  const dampJobs = now => root.LRFHouseRisk.spells().filter(s => !farmBook().tasks?.[s.id]).map(s => ({ id: s.id, text: s.text, gardenId: s.garden.id, due: now, late: 0, kind: 'house', done: null, opens: 'leaf-mold', house: s.house, act: s.act, picture: s.pic, place: s.act }));
  /** The kitchens still to be told that a crop they were counting on failed, one line each, from the day it was written down. */
  function tellJobs(now) {
    return root.LRFTellKitchens.waiting(App.state.plan).filter(k => !k.told || k.told === now).map(k => {
      const at = new Date(k.p.failed.at), since = +at ? root.LRFEngine.d2s(at) : k.p.failed.on, bed = App.state.engine.bedOf(k.p.bedId);
      return { id: `tell|${k.p.id}|${k.id}`, text: `Tell ${k.name}`, due: since, late: !k.told && since < now ? diff(now, since) : 0, kind: 'house', icon: 'fork', done: k.told || null, tells: { planting: k.p.id, kitchen: k.id },
        opens: 'tell', place: `${App.cropLabel(k.p)} failed${bed ? `, ${App.bedLabel(bed).replace(' · ', ' ')}` : ''}` };
    });
  }
  /**
   * The rows of tomatoes the last walk left to lean and lower, one line a house. It has no day and is never late: the grower sees how high the
   * vines stand. Its ring opens the question, where the rows that were done are said. Done, it is on the day's list until the day ends.
   */
  function lowerJobs(now) {
    const eng = App.state.engine, { job, words, cover } = root.LRFWalkView.kit.ASK.lowered;
    return App.state.plan.gardens.filter(g => g.active !== false && App.shows().garden(g)).flatMap(g => {
      const { rows, waiting } = root.LRFWalkJobs.lowering(eng, farmBook(), g.id, now), left = waiting.length;
      if (!left && !rows.some(r => r.last === now)) return [];
      return [{ id: `lower|${g.id}`, text: job, gardenId: g.id, due: null, late: 0, kind: 'house', done: left ? null : now, opens: 'lowered', picture: cover(rows.every(r => r.cherry)),
        place: `${g.name}, ${left && left < rows.length ? words.left(left, rows.length).slice(0, -1) : words.all(rows.length).toLowerCase()}` }];
    });
  }
  function tickHouse(t, now) {
    if (App.crew) return root.LRFCrewToday.tick(t);
    if (t.tells) return App.toldKitchen(t.tells.planting, t.tells.kitchen, t.done ? null : now);
    if (isDamp(t)) {
      const K = root.LRFWalkLog, at = new Date().toISOString();
      return App.saveWaterFeed(t.done ? K.removeTask(farmBook(), t.id) : K.tick(K.task(farmBook(), { id: t.id, text: t.act, gardenId: t.gardenId, due: now, date: now, at }), t.id, now, at), `${t.act || t.text}: ${t.done ? 'not done' : 'done'}`);
    }
    App.saveWaterFeed(root.LRFWalkLog.tick(farmBook(), t.id, t.done ? null : now, new Date().toISOString()), `${t.text}: ${t.done ? 'not done' : 'done'}`);
  }
  function houseList(jobs) {
    if (!jobs.length) return null;
    const row = t => {
      const pic = h('span.tk-pic');
      pic.innerHTML = root.LRFClimateSeason.iconOf(t.id, t.kind);
      return h('div.tk-row' + (t.done ? '.done' : ''), { dataset: { line: t.id, kind: 'house', due: t.due, hook: 'tasks-house' } }, h('div.tk-main',
        h('button.tk-tick', { type: 'button', role: 'checkbox', 'aria-checked': String(!!t.done), 'aria-label': t.text, dataset: { act: 'house', hook: 'tasks-house-tick' } }, h('i', TICK())),
        pic, h('span.tk-words', h('span.tk-title', t.text), h('span.tk-sub', [t.place, t.due && !t.from ? `due ${shortDay(t.due)}` : ''].filter(Boolean).join(', '))),
        t.done ? h('span.tk-when', 'Done') : t.late ? h('span.tk-when.late', `${days(t.late)} late`) : null));
    };
    const title = App.shows().greenhouses ? 'Greenhouse jobs' : 'Garden jobs';
    return h('section.tk-list.tk-house', { 'aria-label': title }, h('header', h('h3', title)), h('div.tk-body', jobs.map(row)));
  }

  // ── the keyboard's place: every change draws the list afresh, so what had the focus is found again ──
  const MARKS = ['act', 'day', 'week', 'by', 'mode', 'half'];
  const marksOf = el => MARKS.map(k => el.dataset[k] || '').join('|');
  const rowsShown = host => [...host.querySelectorAll('[data-line]:not([data-card])')].filter(r => !r.closest('.tk-fold-body.shut'));
  /** What has the focus in the list: the control, and the row it is on with that row's place in the list. Null when nothing there has it. */
  function focusMark(host) {
    const el = document.activeElement;
    if (!el || !host.contains(el) || (!el.dataset.act && !el.dataset.note)) return null;
    const box = el.closest('[data-line]'), key = box ? box.dataset.line : null;
    return { key, card: !!box && !!box.dataset.card, at: key ? rowsShown(host).findIndex(r => r.dataset.line === key) : -1, marks: marksOf(el), note: !!el.dataset.note };
  }
  /** The focus put back there. A row that has left the list gives it to the one now in its place. */
  function focusBack(host, mark) {
    if (!mark) return;
    const rows = mark.key ? rowsShown(host) : [];
    const row = rows.find(r => r.dataset.line === mark.key) || rows[Math.min(Math.max(mark.at, 0), rows.length - 1)];
    const alike = box => (mark.note ? box.querySelector('[data-note]') : [...box.querySelectorAll('[data-act]')].find(el => marksOf(el) === mark.marks));
    const card = mark.card && host.querySelector('[data-card]');
    const el = mark.key ? (card && card.dataset.line === mark.key && alike(card)) || (row && ((!mark.card && alike(row)) || row.querySelector('button[data-act="open"]') || row.querySelector('[data-act]'))) : alike(host);
    if (el) el.focus({ preventScroll: true });
  }
  function render() {
    const host = listHost(), mark = focusMark(host);
    draw();
    if (mark && listHost() === host) focusBack(host, mark);
  }
  /** What Today shows of a day (js/today.js): its own jobs, what is late, what is done and what comes next; and the seven days of its week. */
  function todayPage() {
    const now = App.today(), k = ui.day, every = standing(now), { missed } = root.LRFTodayMissed.split(tasks(), now), s = onScreen(), listed = every.filter(t => ui.shown.earlier || !isEarlier(t, now)), stock = App.stockNow(), end = k || plus(ui.week, 6);
    if (ui.adjust && ui.adjust.ids !== openIds(byKey(ui.adjust.key) || { line: {} })) ui.adjust = null;
    const cells = Array.from({ length: 14 }, (_, i) => {   // the week shown and the one after it
      // today counts today's own work, done on any day; a day gone by, what was done on it and what of it is late
      const x = plus(ui.week, i), due = listed.filter(t => t.due === x), rows = due.filter(isOpen), open = rows.length;
      return { day: x, today: x === now, rows, open: x < now ? 0 : open, late: x < now ? open : 0, done: x === now ? due.length - open : every.filter(t => !isOpen(t) && t.on === x).length };
    });
    const late = s.open.filter(t => t.due < now), own = s.open.filter(t => t.due >= now), next = live() || later() ? every.filter(t => isOpen(t) && t.due > end && t.due > now) : [];
    if (k && ui.open && ![...late, ...own, ...next].some(t => t.key === ui.open)) { ui.open = null; ui.adjust = null; }
    return { now, day: k, week: ui.week, farm: ui.farm && k === now, record: !App.crew && !!k && (k < now || (k === now && ui.done)), live: live(), later: later(), cells, late, missed: live() ? missed : [], own, next, done: s.done, earlier: s.earlier, house: houseJobs(now), jobs: every, stock,
      unsown: k && k < now ? [...every, ...missed].filter(t => isOpen(t) && t.due === k && (ui.shown.earlier || !isEarlier(t, now))).length : 0, skipped: k === now && skippedToday(null, now),
      shorts: k ? [...new Map(GROUPS.flatMap(g => shortages(g[0], stock, now)).map(x => [x.item.stockKey + '|' + x.item.stockUnit, x])).values()] : [],
      open: ui.open, more: ui.more, work: ui.work, shown: ui.shown, said: ui.said, asked: ui.asked, framed, fresh: swapped };
  }
  /** The whole week's lists, Nursery and Field, under Today's head on a wide screen. A phone has a card a day (js/today.js). */
  function weekLists(now) {
    const stock = App.stockNow(), isNow = live(), all = onScreen(), leads = GROUPS.map(g => leadOf(g[0], now));
    if (ui.open && !all.open.some(t => t.key === ui.open)) ui.open = null;
    return h('div.as-wrap.tr-wrap.sw-wrap', { id: 'swWeek' },
      h('div.tk-lists', GROUPS.map((g, gi) => listEl(gi, leads[gi], stock, now))),
      houseList(houseJobs(now)),
      isNow ? root.LRFWaterView.tasks() : null,
      upcoming(now),
      App.feature('nursery') ? Bench.line(ui.week) : null);
  }
  function draw() {
    cancelCompletion();
    if (App.state.ready && onNursery()) {
      dirty = true;
      clear($('swWrap'));   // the list is on one page at a time
      root.LRFTraysView.render();
      syncPop();
      return;
    }
    if (!App.state.ready || App.state.view !== 'sow') { dirty = true; return; }
    dirty = false;
    ensureStock();
    if (root.LRFTraysView.tab() === 'week') clear($('trWrap'));
    const host = $('swWrap'), keep = host.parentElement.scrollTop, now = App.today();
    if (!ui.week) { ui.day = now; ui.week = T.monday(now); }
    root.LRFToday.draw(host);
    if (!ui.day && !isPhone()) add(host, weekLists(now));
    swapped = false;
    host.parentElement.scrollTop = keep;
    syncPop();
  }

  // ── what a press does ──
  function onClick(e) {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    if (el.dataset.act === 'shut' && e.target !== el) return;   // the veil round a job's card, not what lies on the card
    const act = el.dataset.act, row = el.closest('[data-line]'), key = row && row.dataset.line, now = App.today();
    if (completion && completion.rows.has(key)) {
      if (act === 'tick') waitToCollapse(holdCompletion());
      return;
    }
    const wasOpen = row && (row.dataset.state === 'open' || row.dataset.state === 'part' || row.dataset.state === 'folding');
    if (completion && act !== 'tick' && act !== 'fold') render();
    if (act === 'house') {
      const job = houseJobs(now).find(x => x.id === key);
      if (job && job.tells && el.matches('.np-do-open')) root.LRFFailPage.tell(job.tells.planting);
      else if (job && job.house && el.matches('.np-do-open')) root.LRFClimateView.openAt(job.house, job.opens);
      else if (job && job.opens && !job.tells && !job.house) root.LRFWalkView.open(job.gardenId, { page: job.opens });
      else if (job) tickHouse(job, now);
      return;
    }
    const t = key ? byKey(key) : null;
    // Keep the action offered by the row. The previous record may already have closed the work on an old open row.
    if (key && (!t || isOpen(t) !== wasOpen)) return;
    if (ui.said) {
      ui.said = null;
      if (act !== 'tick') for (const x of listHost().querySelectorAll('.tk-said, .np-hot[role="status"]')) x.remove();
    }
    if (act === 'tick') { if (t) tick(t, row); }
    else if (act === 'back') {
      // read again at the press: the plan may have changed since the line was drawn
      const ids = new Set(JSON.parse(el.dataset.ids)), items = t ? madeItems(t).filter(i => ids.has(i.id)) : [];
      if (items.length) takeBack(t, items); else render();
    }
    else if (act === 'open') {
      if (t && isOpen(t)) { openJob(ui.open === t.key ? null : t.key); }
    }
    else if (act === 'shut') { root.LRFTodayPutOff.drop(); root.LRFTodayDone.shut(); if (App.crew) root.LRFCrewToday.shut(); openJob(null); }
    else if (act === 'done') { if (t && isOpen(t)) tick(t, rowOf(key)); }
    else if (act === 'card-more') { ui.more = ui.more === key ? null : key; if (t && t.sow) ui.adjust = null; render(); }
    else if (act === 'work') { ui.work = ui.work === el.dataset.work ? null : el.dataset.work; render(); const rows = $('tkRows'); if (rows) rows.scrollTop = 0; }
    else if (act === 'harvest') recordHarvest();
    else if (act === 'step') { if (ui.day) viewDay(plus(ui.day, +el.dataset.by)); else viewWeek(plus(ui.week, 7 * el.dataset.by)); }
    else if (act === 'delay') { if (t && isOpen(t)) openPop('delay', t); }
    else if (act === 'skip') { if (t && isOpen(t) && t.id !== 'out') skipTask(t); }
    else if (act === 'map') {
      if (t) {
        const targets = mapTargetsOf(t);
        const pick = row && row.querySelector('[data-map-pick]');
        const wanted = (pick && pick.value) || ui.mapPick[t.key];
        const target = targets.find(m => m.p.id === wanted) || targets[0] || t.line.members[0];
        if (target) showOnMap(target, key);
      }
    }
    else if (act === 'fold') {
      const on = !ui.shown[el.dataset.half]; ui.shown[el.dataset.half] = on;
      if (completion || el.dataset.half === 'day' || el.dataset.half.startsWith('week')) render();
      else { el.setAttribute('aria-expanded', String(on)); el.nextElementSibling.classList.toggle('shut', !on); }
    }
    else if (act === 'late') toggleLate(el.dataset.half);
    else if (act === 'jump') jumpLate(el.dataset.half);
    else if (act === 'earlier') { ui.shown.earlier = true; render(); }
    else if (act === 'go' || act === 'day') viewDay(el.dataset.day);
    else if (act === 'today') viewDay(now);
    else if (act === 'cal') openPop('go', null, el.id);
    else if (act === 'print') root.LRFPrint.open('week', { week: ui.week });
    else if (act === 'area') { try { finishArea(JSON.parse(el.dataset.jobs)); } catch (_) { /* a list that cannot be read is left alone */ } }
    else if (act === 'all') { try { markAll(JSON.parse(el.dataset.keys), el); } catch (_) { /* a list of keys that cannot be read is left alone */ } }
    else if (act === 'upweek') { viewWeek(el.dataset.week); toTop(calm() ? 'auto' : 'smooth'); }
    else if (act === 'more') openPop('more', null, el.id);
    else if (act === 'short-stock') openStock(el.dataset.variety ? { varietyId: el.dataset.variety } : el.dataset.query ? { query: el.dataset.query } : null);
    else if (act === 'short-swap') { if (el.dataset.variety && root.LRFSwap) root.LRFSwap.open(el.dataset.variety, render); }
    else if (act === 'mode') setMode(el.dataset.mode);
  }
  /** A job's card opened, or its row on a wide screen's week; null closes it. On a phone the card lies over the page and takes the focus. */
  function openJob(key) {
    const back = ui.open;
    if (App.crew) UI.hideToast();   // the card is a helper's whole answer to the job: no message lies over its keys
    ui.open = key; ui.adjust = null; ui.more = null;
    render();
    if (!isPhone()) return;
    const to = key ? cardOf().querySelector('[data-act="open"]') : back && rowOf(back) && rowOf(back).querySelector('[data-act="open"]');
    if (to) to.focus({ preventScroll: true });
  }
  /** A job of any day, opened on that day's page: a late one stands on today's. One the list leaves out is opened where it does stand: with the sowings never done, or in the work of earlier years. */
  function openTask(key) {
    const t = byKey(key), now = App.today();
    if (!t) return;
    const on = t.due < now ? now : t.due;
    show(on, T.monday(on));
    if (!standing(now).includes(t)) { root.LRFTodayMissed.open(); return; }
    if (isEarlier(t, now)) ui.shown.earlier = true;
    openJob(key);
    cardOf()?.scrollIntoView({ block: 'nearest' });
  }
  /** One day, or the whole week it is in; and back to a day of that week that has work. */
  /** The page from its head again: what is drawn is another page, pressed from far down this one. */
  const toTop = behavior => $('swWrap')?.parentElement?.scrollTo({ top: 0, behavior });
  function setMode(mode) {
    if (mode === 'week') { if (ui.day) show(null, ui.week); return; }
    const now = App.today();
    if (mode === 'farm') { show(now, T.monday(now)); ui.farm = true; render(); return; }   // what the farm asks for is true today only
    if (mode === 'done') { show(now, T.monday(now)); ui.done = true; render(); toTop('auto'); return; }
    if (ui.farm || ui.done) { show(now, T.monday(now)); return; }
    if (ui.day) return;
    const on = x => (isOpen(x) ? x.due : x.on);
    if (ui.week === T.monday(now)) { viewDay(now); return; }
    const busy = tasks().find(x => on(x) >= ui.week && on(x) <= plus(ui.week, 6));
    viewDay(busy ? on(busy) : ui.week);
  }
  /** Open or fold the late rows of one half. Folded, the line is brought back into view when the rows that stood under it had scrolled it away. */
  function toggleLate(half) {
    const key = half + ':late', open = !ui.shown[key];
    ui.shown[key] = open;
    if (!open && ui.open && byKey(ui.open) && byKey(ui.open).due < App.today()) { ui.open = null; ui.adjust = null; }
    lateArrive = open && !calm() ? half : null;
    render();
    lateArrive = null;
    // folded from its line held at the top while its rows were read, the line comes back into view with today's rows above it
    const line = listHost().querySelector(`.tk-late[data-half="${half}"]`), box = listHost().parentElement;
    if (!open && line && box && line.getBoundingClientRect().top < box.getBoundingClientRect().top) line.scrollIntoView({ block: 'end', behavior: 'auto' });
  }
  /** The late figure beside today's: opens that half's Late line, and brings it into view. */
  function jumpLate(half) {
    if (!ui.shown[half + ':late']) toggleLate(half);
    const line = listHost().querySelector(`.tk-late[data-half="${half}"]`);
    if (line) line.scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' });
  }
  /** A note is kept when the box is left, and Enter leaves it. */
  function onChange(e) {
    const pick = e.target && e.target.dataset && e.target.dataset.mapPick;
    if (pick) {
      ui.mapPick[pick] = e.target.value;
      return;
    }
    const key = e.target && e.target.dataset && e.target.dataset.note;
    const t = key ? byKey(key) : null;
    if (!t || !isOpen(t)) return;
    // The press that leaves the note is on another control of the card: a card drawn afresh under it would lose that press.
    kept(() => App.noteWork(t.items(), e.target.value));
  }
  function onKey(e) {
    if (App.state.view !== 'sow' && !onNursery()) return;
    if (e.key === 'Enter' && e.target && e.target.dataset && e.target.dataset.note) {
      const back = { key: e.target.dataset.note, at: 0, marks: 'open|||||' };
      e.preventDefault();   // this press is the note's: it must not also press the row it goes back to
      e.target.blur();
      if (carded()) {
        render();
        return;
      }
      ui.open = null;
      ui.adjust = null;
      render();
      focusBack(listHost(), back);
      return;
    }
    if (e.key === 'Tab' && !e.shiftKey && e.target && e.target.dataset && e.target.dataset.note) {
      // leaving the note keeps it, which draws the list afresh: the next control is the one drawn then
      const { note } = e.target.dataset;
      e.preventDefault();
      e.target.blur();
      const card = carded() ? cardOf() : rowOf(note), share = card && card.querySelector('.np-note-share:not([hidden]) button');
      const next = share || (carded() ? cardOf() && cardOf().querySelector('[data-seed-adjust-input], [data-plants-input], [data-act="skip"]') : rowOf(note) && rowOf(note).querySelector('.tk-soft'));
      if (next) next.focus();
      return;
    }
    if (e.key === 'Escape') {
      if (document.querySelector('dialog[open]')) return;
      if (ui.pop) closePop();
      else if (onNursery() && root.LRFNurseryWeek.escape()) return;
      else if (ui.adjust) { ui.adjust = null; render(); }
      else if (App.crew && root.LRFCrewToday.shut()) render();
      else if (ui.open) openJob(null);
      else if (root.LRFTodayDone.shut()) return;
      else if (root.LRFTodayPutOff.on()) { root.LRFTodayPutOff.drop(); render(); }
      return;
    }
    if ((e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || ui.pop || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || document.querySelector('dialog[open]') || (document.activeElement && document.activeElement.closest('.bn-chart')) || /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '')) return;
    const by = e.key === 'ArrowLeft' ? -1 : 1;
    if (ui.day) viewDay(plus(ui.day, by)); else viewWeek(plus(ui.week, 7 * by));
  }
  function onPop(e) {
    const p = ui.pop;
    if (!p) return;
    if (e.target.closest('[data-close]')) { closePop(); return; }
    const m = e.target.closest('[data-month]');
    if (m) { const to = new Date(p.y, p.m + (+m.dataset.month), 1); p.y = to.getFullYear(); p.m = to.getMonth(); drawPop(); return; }
    const also = e.target.closest('[data-also]');
    if (also) { p.together = also.checked; hint(restHint()); return; }
    const cell = e.target.closest('[data-pick]');
    if (cell) { pick(cell.dataset.pick); return; }
    const fit = e.target.closest('[data-fit]');
    if (fit) { pick(fit.dataset.fit); return; }
    const save = e.target.closest('[data-save]');
    if (save) { pick(save.dataset.save); return; }
    if (e.target.closest('[data-schedule]')) { reviewSchedule(); return; }
    if (e.target.closest('[data-review]')) { const past = pastChosen(); if (past) review(past); return; }
    if (e.target.closest('[data-ahead]')) { const t = popJob(p), row = rowOf(p.key); ui.pop = null; $('tkPop').hidden = true; $('tkScrim').hidden = true; if (t && t.keys) { finishAll(t.keys, App.today(), false, null, p.part); render(); } else if (t && isOpen(t)) strike(t, row, App.today(), p.seedQty); else render(); focusBack(listHost(), p.back); return; }
    if (e.target.closest('[data-more="takeback"]')) { closePop(); askTakeBack(); }
  }

  // ── everything recorded this season, taken back at once: under "⋯", with a sheet that counts what goes back ──
  async function askTakeBack() {
    const n = App.seasonRecords(), year = App.planYear();
    if (!(n.sowings + n.jobs + n.delays + n.skips)) { UI.toast(`Nothing is recorded in ${year}.`); return; }
    const moveWord = App.shows().crates ? ', moving out' : '';
    const lines = [n.sowings ? `${plural(n.sowings, 'sowing')} taken back${n.seed ? ', with the seed they took returned to its lots' : ''}` : '', n.jobs ? `${plural(n.jobs, 'other task')} (potting up, hardening off, planting out${moveWord}) taken back` : '',
      n.delays ? `${plural(n.delays, 'task')} put off go${n.delays === 1 ? 'es' : ''} back to ${n.delays === 1 ? 'its' : 'their'} day` : '', n.skips ? `${plural(n.skips, 'skipped task')} back on the list` : ''].filter(Boolean);
    const keep = [n.notes ? `${plural(n.notes, 'note')} on tasks stay` : 'notes on tasks stay', n.failed ? `${plural(n.failed, 'planting')} marked failed stay${n.failed === 1 ? 's' : ''} marked` : ''].filter(Boolean);
    const yes = await new Promise(resolve => {
      const done = value => { dialog.close(); dialog.remove(); resolve(value); };
      const dialog = h('dialog.dialog.tk-sheet', { dataset: { hook: 'tasks-takeback-sheet' }, oncancel: e => { e.preventDefault(); done(false); } },
        h('h2', `Take back everything recorded in ${year}?`),
        h('p', `The plan goes back to what it was before the season was recorded, in ${plural(n.plantings, 'planting')}. The plan as it stands is kept first, under Earlier versions, and Undo puts it all back.`),
        h('ul.tk-sheet-list', { dataset: { hook: 'tasks-takeback-counts' } }, lines.map(x => h('li', x)), keep.map(x => h('li.keep', x))),
        h('div.dialog-actions', h('button.btn', { type: 'button', onclick: () => done(false) }, 'Cancel'),
          h('button.btn.primary', { type: 'button', dataset: { hook: 'tasks-takeback-yes' }, onclick: () => done(true) }, 'Take back everything')));
      document.body.append(dialog); dialog.showModal();
    });
    if (!yes) return;
    const done = await App.takeBackSeason();
    if (!done) return;
    UI.toast([`Everything recorded in ${year} taken back`, done.sowings ? plural(done.sowings, 'sowing') : '', done.jobs ? plural(done.jobs, 'other task') : '', done.delays ? `${plural(done.delays, 'task')} put back on ${done.delays === 1 ? 'its' : 'their'} day` : '',
      done.skips ? `${plural(done.skips, 'skip')} cleared` : '', done.lost ? 'some seed could not go back: its lot is gone' : '', done.failed.length ? `${plural(done.failed.length, 'planting')} left as it was: ${done.failed[0].why}` : '',
      done.overlaps ? `${done.overlaps === 1 ? 'one planting now overlaps another' : done.overlaps + ' plantings now overlap others'}: see Loose ends` : '', done.snapshot ? 'the plan as it stood is under Earlier versions' : ''].filter(Boolean).join(' · '), { label: 'Undo', run: App.undo });
  }
  const hint = nodes => { const el = $('tkHint'); if (el) { clear(el); add(el, nodes); } };

  const framed = (() => { try { return root.self !== root.top; } catch (_) { return true; } })();   // a page shown inside another has no printing of its own

  // ── a phone: one page at a time, over the bar at its foot (js/phonebar.js) ──
  // Narrower than a small tablet, the planner opens on this view and has the Map, Climate, Water and Orders beside it: no library, no
  // other view to stray into. "Full planner" leaves that for the visit; there "Phone", in the bar over the page, comes back.
  const narrow = root.matchMedia ? root.matchMedia('(max-width: 700px)') : null;
  let fullHere = false, phonePage = '', begun = false;   // phonePage: the one other page a phone has been sent to (climate, water, orders). begun: the planner has shown its first page, Today on a phone; from then on any door may open the Map or Seed
  function fitPhone() {
    const small = !!App.crew || !!(narrow && narrow.matches), phone = small && !fullHere, was = isPhone(), list = document.body.classList;
    list.toggle('phone', phone);
    list.toggle('full-here', small && fullHere);
    if (phone !== was) App.emit('phone');
    if (phone && begun && ['map', 'seeds'].includes(App.state.view)) phonePage = App.state.view;
    if (!phone || App.state.view !== phonePage) phonePage = '';
    if (App.state.ready) begun = true;
    if (phone && App.state.ready && !phonePage && App.state.view !== 'sow') { App.setView('sow'); return; }
    if (phone !== was && App.state.ready) render();
  }
  function openPage(view) {
    const was = phonePage;
    phonePage = view;
    App.setView(view, () => openPage(view));
    if (App.state.view !== view) phonePage = was;   // the page being left asks first, and is still the one that is up
  }
  function leavePhone() {
    if (App.crew) return;   // a helper has the phone's pages at any width
    fullHere = true;
    fitPhone();
  }
  function toPhone() {
    fullHere = false;
    fitPhone();
  }

  /**
   * Is a 'date' that of a plan drawn afresh, not of a move by the grower, in the year it was already in? A plan that arrives by sync
   * sets the planner's date to its usual day; the week being worked on stays. Each page that asks keeps its own.
   */
  const samePlanYear = () => {
    let year = null;
    return detail => {
      const was = year;
      year = App.planYear();
      return !(detail && detail.moved) && was === year;
    };
  };
  let lastView = null, dateMoved = false, swipe = null;
  /** Coming to the page from elsewhere: it opens on today, or on the week a link asked for. */
  function onView() {
    const view = App.state.view;
    if (view === 'sow' && lastView !== 'sow' && App.state.ready) {
      // today first; but from the Nursery's Week on another week, that week
      const now = App.today(), kept = lastView === 'trays' && root.LRFTraysView.tab() === 'week' && ui.week !== T.monday(now), to = arrive || (kept ? { day: ui.day, week: ui.week } : { day: now, week: T.monday(now) });
      arrive = null; ui.week = to.week; ui.day = to.day; ui.open = null; ui.said = null; ui.work = null; ui.farm = ui.done = false; swapped = false; root.LRFTodayDone.leave();
    }
    if (view === 'trays' && lastView !== 'trays' && App.state.ready) {
      // it opens on the whole week: Tasks' own when it comes from there, the one it was sent to, or the week the planner's date is in
      if (!placed && (lastView !== 'sow' || dateMoved)) place(null, T.monday(E.d2s(App.state.date)));
      else {
        if (!placed) place(null, ui.week);
        root.LRFTraysView.dated(ui.day || dayIn(ui.week));
      }
      placed = false;
    }
    if (view !== 'map') away = null;
    if (view !== 'sow' && ui.pop) { ui.pop = null; $('tkPop').hidden = true; $('tkScrim').hidden = true; }
    lastView = view;
    render();
  }
  // a page left on Today goes with the day (#742): looked at on coming back, each half minute, and before a pick is entered
  let seenToday = '';
  function wake() {
    const now = App.today(), was = seenToday;
    seenToday = now;
    if (!was || was === now) return;
    // a day or week picked by hand stays; the one that was today, or this week, is today's now
    if (ui.day === was) { ui.day = now; ui.week = T.monday(now); }
    else if (!ui.day && ui.week === T.monday(was)) ui.week = T.monday(now);
    else return;
    if (!App.state.ready) return;
    if (onNursery()) root.LRFTraysView.dated(ui.day || dayIn(ui.week));
    refresh();
  }
  function init() {
    seenToday = App.today();
    for (const [on, name] of [[document, 'visibilitychange'], [root, 'focus'], [root, 'pageshow']]) on.addEventListener(name, wake);
    setInterval(wake, 30000);
    const syncShown = () => `${App.friendsFarm() ? 1 : 0}${root.LRFWaterView && root.LRFWaterView.on() ? 1 : 0}${root.LRFClimateView && root.LRFClimateView.on() ? 1 : 0}`;
    let shownSync = '';
    const onPlan = () => {
      if (App.state.ready) shownSync = syncShown();
      refresh();
    };
    const onSync = () => {
      if (!App.state.ready) return;
      const now = syncShown();
      if (now === shownSync) return;
      shownSync = now;
      refresh();
    };
    App.on('plan', onPlan);
    App.on('view', onView);
    App.on('nursery', refresh);
    App.on('sync', onSync);
    const redrawn = samePlanYear();
    App.on('date', detail => {
      if (!redrawn(detail)) dateMoved = App.state.view === 'sow';   // the planner's date set while Tasks is on screen is the one the Nursery opens on
      if (completion) render();
    });
    Thumbs.on(() => { if (App.state.view === 'sow' || onNursery()) refresh(); });
    if (narrow) { narrow.addEventListener('change', fitPhone); App.on('plan', fitPhone); App.on('view', fitPhone); fitPhone(); }
    const full = $('wkFull'), host = $('swWrap');
    if (full) full.addEventListener('click', leavePhone);
    for (const el of [host, $('trWrap')]) {
      el.addEventListener('click', onClick);
      el.addEventListener('change', onChange);
    }
    document.addEventListener('keydown', onKey);
    // a sideways swipe on the week moves a week
    host.addEventListener('touchstart', e => { swipe = e.target.closest('.np-week') ? e.touches[0].clientX : null; }, { passive: true });
    host.addEventListener('touchend', e => { if (swipe == null) return; const dx = e.changedTouches[0].clientX - swipe; swipe = null; if (Math.abs(dx) > 48) viewWeek(plus(ui.week, dx < 0 ? 7 : -7)); }, { passive: true });
    // A finger points at nothing before it presses: there the line under the days would change under the finger, move the window and lose the press.
    const pointed = e => (root.matchMedia('(hover: none)').matches ? null : e.target.closest('[data-pick]'));
    document.body.append(h('div.tk-scrim', { id: 'tkScrim', hidden: true, onclick: closePop }), h('div.tk-pop', { id: 'tkPop', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Choose a day', hidden: true, onclick: onPop,
      onmouseover: e => { const c = pointed(e); if (c && ui.pop && !ui.pop.over && !ui.pop.ask) hint(dayHint(c.dataset.pick)); }, onfocusin: e => { const c = pointed(e); if (c && ui.pop && !ui.pop.over && !ui.pop.ask) hint(dayHint(c.dataset.pick)); },
      onmouseout: e => { if (pointed(e) && ui.pop && !ui.pop.over && !ui.pop.ask) hint(restHint()); } }));
  }
  /** The jobs Scout is asking about (js/scoutguide.js): they stand large at the top of today (js/todayasked.js), and the page is brought there. With none, every job is one size again. */
  function point(keys) {
    ui.asked = new Set(keys);
    const t = byKey(keys[0]), now = App.today();
    if (!t && !root.LRFScoutPick.up(keys)) return render();
    if (App.state.view !== 'sow') App.setView('sow');
    if (t) {
      if (ui.scope !== 'all') ui.scope = t.half;
      ui.tab = t.half;
    }
    show(now, T.monday(now));
    for (const el of [$('tkRows'), $('swWrap').parentElement]) if (el) el.scrollTop = 0;
  }
  root.LRFSowView = { riverFlag: flagText, areaOf, point, wayBack, init, render, figures, jobs, seen, sowingEngine, tasks, setScope, open, place, samePlanYear, desk, groundFree, freeWords, rowsBy, rowsWords, fillFigures, handling, scope: () => ui.scope, closesSowings, laterSowing, laterAmount, laterRefused, takeSeedOn, yieldTotal, outDrop, outRecordedText, GROUPS: GROUPS.map(g => ({ id: g[0], name: g[1], sow: g[3], jobs: g[4] })),
    show: k => viewDay(k), showWeek: a => show(null, T.monday(a)), where: () => ({ day: ui.day, week: ui.week, tab: ui.tab, open: ui.open || root.LRFTodayDone.on() || null, done: ui.done, record: ui.done || (!!ui.day && ui.day < App.today()), pop: ui.pop ? ui.pop.mode : null }),
    standing: () => standing(App.today()), openTask, fitPhone, leavePhone, toPhone, openPage, harvestForm, openWater: () => openPage('water'), get dirty() { return dirty; } };
})(window);

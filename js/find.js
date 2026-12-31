/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — Find: one card that finds anything in the plan and takes the grower there.
 *
 * Opened by Ctrl+K (⌘K), by "/" where no box has the focus, and by its key in the bar. Type, and the views, gardens,
 * beds, crops, varieties, plantings and suppliers that match stand in groups; ↑ and ↓ move, Enter goes, Esc closes and gives the
 * focus back to where it was. What Find has no answer to is one press from Scout, under the list. It only looks: it writes no field of the plan and adds no step to Undo. Each result is opened by a
 * function its own page already has (a view, a pick on the Map, Crop data at a crop, Seeds at a variety).
 *
 * A planting's days are the days the Map shows it in its bed (the engine's occupancyFrom and shownThrough, the rule cropsAt keeps),
 * so its dates, the months it is found by and the day it is shown on agree with the Map and the Timeline's bar.
 *
 * The index is built when the browser is next idle after the plan changes (or at once, if Find needs it first), and dropped whenever
 * the plan changes. What was picked lately is held in memory only.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, E = root.LRFEngine, UI = root.LRFUI, P = root.LRFParts;
  const { h, num, day } = UI;

  // ── words, folded: case and accents set aside; every typed word must start some word of the thing, in any order ──
  const fold = s => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const nameKey = s => fold(s).trim().replace(/\s+/g, ' ');
  const wordsOf = s => fold(s).split(/[^a-z0-9]+/).filter(Boolean);
  // a question typed whole still finds: these words need not match, unless they stand where a name on the farm has them ("Tower Line A")
  const PASS = ['where', 'which', 'what', 'when', 'how', 'is', 'are', 'do', 'does', 'there', 'any', 'the', 'a', 'an', 'in', 'on', 'of', 'at', 'to', 'for', 'from', 'have', 'has', 'with', 'take', 'me', 'i', 'show', 'find', 'go', 'open', 'get', 'see', 'my', 'and'];
  const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
  // the kinds in the order a tie between groups is settled in; a variety stands above its plantings
  const KINDS = [
    ['action', 'Actions', 'Action'], ['view', 'Pages', 'Page'], ['buyer', 'Buyers', 'Buyer'], ['garden', 'Gardens', 'Garden'], ['bed', 'Beds', 'Bed'], ['crop', 'Crops', 'Crop'],
    ['variety', 'Varieties', 'Variety'], ['planting', 'In your beds', 'Planting'], ['supplier', 'Suppliers', 'Supplier']
  ];
  const ORDER = Object.fromEntries(KINDS.map((k, i) => [k[0], i]));
  const SHOWN = { action: 6, view: 6, buyer: 4, garden: 4, bed: 6, crop: 4, variety: 6, planting: 8, supplier: 3 };   // a group's first rows; the rest are counted
  const ALL = 40;      // the plantings of a variety or a crop named: the first 40, and the row that opens the rest
  const RECENT = 5;
  // the words a view is also found by: what a grower calls what is on it
  const VIEWS = [['map', ['farm']], ['sow', ['week', 'work', 'sowing', 'today']], ['timeline', ['season', 'bars']], ['sowings', ['runs', 'series', 'gaps']], ['harvest', ['harvest', 'revenue', 'picking']], ['trays', ['trays', 'benches', 'bench']], ['seeds', ['varieties', 'lots', 'order', 'library']],
    ['climate', ['greenhouses', 'houses', 'temperature', 'humidity', 'weather']], ['water', ['irrigation', 'fertility', 'feed']],
    ['equipment', ['clocks', 'tanks', 'dosatrons', 'meters', 'offline']], ['pests', ['pests', 'spray', 'disease', 'thrips', 'sachets', 'release', 'scouting']], ['fields', ['outside', 'zones', 'watering']],
    ['pick', ['harvest', 'pick', 'picking', 'sheet']], ['orders', ['restaurant', 'chef', 'picking', 'packing', 'delivery', 'invoices', 'quickbooks']], ['kitchens', ['restaurant', 'chef', 'asks', 'requests', 'inbox']], ['assume', ['crops', 'days', 'yield', 'price', 'figures']]];
  const SIGN = { map: 'map', sow: 'today', timeline: 'season', sowings: 'turn', trays: 'tray', climate: 'house', water: 'drop', fields: 'field', equipment: 'clock', pests: 'apart', pick: 'harvest', orders: 'crate', kitchens: 'crate', harvest: 'harvest', assume: 'field', seeds: 'packet' };
  // what a page was called before: it is still found by that name
  const WAS = { assume: 'Crop data' };
  // inside another page's frame some print controls are omitted (js/sowview.js, js/harvestview.js, js/seeds.js)
  const framed = (() => {
    try {
      return root.self !== root.top;
    } catch (_) {
      return true;
    }
  })();

  let index = null, names = new Set(), pairs = new Set();   // [thing], every word of a name or a place on the farm, and each word with the one before it there
  let card = null, box = null, list = null, none = null, status = null, scout = null;
  let rows = [], at = -1, from = null, recent = [], opened = new Set(), guard = null;
  const timing = { open: 0, last: 0, built: 0 };

  // ── the index ──
  /** A thing: what it is called (`what`, matched first), where it is (`where`, matched after), and what its row shows. */
  function thing(kind, id, what, where, show) {
    return { kind, id, name: show.name || what, detail: show.detail || '', said: show.said || null, place: show.place || null, hold: show.hold || '', nameWords: [...new Set(wordsOf(what))], words: [...new Set(where.flatMap(wordsOf))], pairs: [what, ...where].flatMap(x => { const w = wordsOf(x); return w.slice(1).map((y, i) => w[i] + ' ' + y); }), kinds: (show.kinds || []).map(fold),
      months: show.months || null, folded: fold(what).trim(), thumb: show.thumb || null, go: show.go, rank: show.rank || 0, date: show.date || 0, span: show.span || null, owner: show.owner || '' };
  }
  function viewOpen(id) {
    const tab = document.querySelector(`[data-view-btn="${id}"]`);
    return !!tab && !tab.hidden;
  }
  /** The pages as the bar names them, Water and Climate only while they are switched on; and Openings, which is a list over the Timeline. */
  function views() {
    const out = [];
    for (const [id, also] of VIEWS) {
      const tab = document.querySelector(`[data-view-btn="${id}"]`);
      if (!tab || tab.hidden) continue;
      const word = tab.closest('.np-word').querySelector('[data-word-btn]').textContent.trim(), page = tab.textContent.trim(), name = id === 'sow' ? word : page;   // Tasks is Today on every page the grower sees
      out.push(thing('view', 'view:' + id, WAS[id] || name, [name, page, word, ...also], { name, thumb: { sign: SIGN[id] }, go: () => App.setView(id) }));
    }
    if (root.LRFAutopilotPage.on()) out.push(thing('view', 'view:autopilot', 'Autopilot', ['suggestions', 'approve', 'yes', 'hold', 'asks'], { detail: 'Every suggestion for water, the houses and the feed', thumb: { sign: 'spark' }, go: root.LRFAutopilotPage.open }));
    if (viewOpen('sowings')) out.push(thing('view', 'view:succession', 'Other Ways To Plan', ['successions', 'succession', 'back to back', 'days apart', 'runs'], { detail: 'Successions: a number of days apart, back to back, on benches, and those kept in the plan', thumb: { sign: 'turn' },
      go: () => { if (document.body.classList.contains('phone')) root.LRFSowView.leavePhone(); App.setView('succession'); } }));   // a page of the full planner
    if (root.LRFOpenings) out.push(thing('view', 'view:openings', 'Openings', ['open', 'gaps', 'room'], { detail: 'Every open stretch of bed that can take a crop', thumb: { sign: 'day' },
      go: () => { if (App.state.view !== 'timeline') App.setView('timeline'); root.LRFOpenings.open({ cropId: '' }); } }));
    return out;
  }
  /** Common grower actions whose destinations are accessible now; selecting one opens the destination without writing, sending or printing. */
  function actions() {
    const out = [];
    if (viewOpen('sow')) {
      out.push(thing('action', 'action:record-harvest', 'Record harvest', ['pick', 'picking', 'log', 'tasks'], {
        detail: 'What was picked, on Today',
        thumb: { sign: 'harvest' },
        go: () => goRecordHarvest(),
        rank: 0
      }));
    }
    if (viewOpen('harvest')) {
      out.push(thing('action', 'action:recorded-harvest', 'Recorded harvest', ['pick', 'picking', 'log', 'forecast'], {
        detail: 'What was picked beside what was forecast',
        thumb: { sign: 'harvest' },
        go: () => goForecastDialog('hvRecorded'),
        rank: 1
      }));
      if (App.feature('restaurants')) out.push(thing('action', 'action:buyer-demand', 'Buyer demand', ['weekly', 'buyers', 'restaurant', 'restaurants', 'customer', 'customers', 'account', 'accounts', 'forecast'], {
        detail: 'Each buyer’s week, on Forecast',
        thumb: { sign: 'crate' },
        go: () => goBuyerDemand(null),
        rank: 0
      }));
    }
    if (viewOpen('map')) {
      out.push(thing('action', 'action:print-map', 'Print', ['map', 'farm', 'garden', 'paper'], {
        detail: 'The Map as it is on the screen',
        thumb: { sign: 'file' },
        go: () => {
          toMap();
          root.LRFMapPrint.print();
        },
        rank: 0
      }));
    }
    if (viewOpen('map') && root.LRFFieldSheet) {
      out.push(thing('action', 'action:print-crew', 'Print field sheet', ['crew sheet', 'print for the crew', 'map', 'beds', 'spacing'], {
        detail: 'Today’s beds, their rows and spacing',
        thumb: { sign: 'file' },
        go: goFieldPrint,
        rank: 0
      }));
    }
    if (viewOpen('trays') && root.LRFTraysView && root.LRFNurserySheet) {
      out.push(thing('action', 'action:print-sowing-report', 'Print nursery sheet', ['sowing report', 'crew sheet', 'sow', 'trays', 'tray', 'day', 'week list', 'bench', 'benches'], {
        detail: 'Every tray drawn, or the day on one page',
        thumb: { sign: 'file' },
        go: goNurseryPrint,
        rank: 2
      }));
    }
    if (viewOpen('pick') && root.LRFPickSheet) {
      out.push(thing('action', 'action:print-pick', 'Print pick sheet', ['picking list', 'harvest sheet', 'pick and pack', 'crew sheet', 'crates', 'orders'], {
        detail: App.feature('restaurants') ? 'What to pick, where, and for whom' : 'What to pick, and where',
        thumb: { sign: 'file' },
        go: goPickPrint,
        rank: 0
      }));
    }
    if (viewOpen('sow') && !framed) {
      out.push(thing('action', 'action:print-week', 'Print the week', ['tasks', 'checklist', 'sheet', 'crew'], {
        detail: App.feature('nursery') ? 'A row a day, nursery and field' : 'A row a day',
        thumb: { sign: 'file' },
        go: goTasksPrint,
        rank: 3
      }));
    }
    if (viewOpen('harvest')) {
      const shareAlso = ['chef', 'availability', 'share', 'copy', 'export'];
      if (!framed) shareAlso.push('print');
      out.push(thing('action', 'action:list-to-send', 'A list to send', shareAlso, {
        detail: App.feature('restaurants') ? 'What there is to sell, for a chef' : 'What there is to sell',
        thumb: { sign: 'file' },
        go: () => goListToSend(),
        rank: 4
      }));
    }
    if (viewOpen('seeds') && root.LRFSeeds) {
      out.push(thing('action', 'action:seed-stock', 'Seed stock', ['seeds', 'inventory', 'lots', 'on hand'], {
        detail: 'On hand and on order',
        thumb: { sign: 'packet' },
        go: () => goSeedStock(),
        rank: 0
      }));
      if (root.LRFSeeds.openOrder) {
        const orderAlso = ['seed', 'seeds', 'buy', 'shortfall'];
        if (!framed) orderAlso.push('print');
        out.push(thing('action', 'action:order-sheet', 'Order sheet', orderAlso, {
          detail: 'Seed that is short, by supplier',
          thumb: { sign: 'packet' },
          go: () => goOrderSheet(),
          rank: 5
        }));
      }
    }
    return out;
  }
  /** Active buyers in the open plan: active plan.customers plus any extra buyer named in lrfNext.buyerDemand. None while Restaurants is left out. */
  function activeBuyers(plan) {
    const out = [];
    if (!App.feature('restaurants')) return out;
    const byId = new Map();
    const byName = new Map();
    const inactiveIds = new Set();
    const inactiveNames = new Set();
    for (const c of (plan && plan.customers) || []) {
      if (!c || typeof c !== 'object') continue;
      const id = c.id ? String(c.id) : '';
      const name = String(c.name || '').trim();
      const key = nameKey(name);
      if (c.active === false || c.deleted) {
        if (id) inactiveIds.add(id);
        if (key) inactiveNames.add(key);
        continue;
      }
      if (!name || (id ? byId.has(id) : byName.has(key))) continue;
      const rec = { id: id || 'name/' + key, name, key, kind: String(c.kind || '').trim() };
      out.push(rec);
      byName.set(key, rec);
      if (id) byId.set(id, rec);
    }
    for (const x of (plan && plan.lrfNext && plan.lrfNext.buyerDemand) || []) {
      if (!x || typeof x !== 'object') continue;
      const id = x.buyerId ? String(x.buyerId) : '';
      const name = String(x.buyer || '').trim();
      const key = nameKey(name);
      if (!name || inactiveIds.has(id) || inactiveNames.has(key)) continue;
      if ((id && byId.has(id)) || byName.has(key)) continue;
      const rec = { id: id || 'name/' + key, name, key, kind: '' };
      out.push(rec);
      byName.set(key, rec);
      if (id) byId.set(id, rec);
    }
    return out.sort((a, b) => a.name.localeCompare(b.name));
  }
  /** The days the Map shows a planting in its bed: from its first, through its last (Infinity: it stays planted). */
  const spanOf = (eng, p, r) => ({ from: eng.occupancyFrom(p, r), through: eng.shownThrough(p, r) });
  /** Beds of one garden as a row names them, every one: "Front Field South 1, 2, 3" or "Front Field South 1 to 8, 12". */
  function placed(garden, beds, eng) {
    const name = garden ? garden.name : 'Garden', list = [...new Set(beds.map(b => (eng.isTower(b) && !/^tower/i.test(b.bed) ? `tower ${b.bed}` : String(b.bed))))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })), out = [];
    for (let i = 0, j; i < list.length; i = j) {
      for (j = i + 1; j < list.length && /^\d+$/.test(list[j]) && +list[j] === +list[j - 1] + 1;) j++;
      out.push(...(j - i > 3 ? [`${list[i]} to ${list[j - 1]}`] : list.slice(i, j)));
    }
    return `${name}${/\d$/.test(name) ? ':' : ''} ${out.join(', ')}`;
  }
  /** The forecast says what a crop gives. It is worked out while Find stands open and nothing is typed, and the list then says it. */
  function amounts() {
    const eng = App.state.engine, F = root.LRFForecast;
    if (F.isKept(eng)) return;
    root.setTimeout(() => {
      if (!card.open || App.state.engine !== eng) return;
      F.kept(eng);
      if (box.value.trim()) draw();
    }, 150);
  }
  /** What a crop gives in the season, in the unit most of it is sold by; '' until the forecast of this plan is worked out. */
  function gives(id) {
    const F = root.LRFForecast, eng = App.state.engine;   // the whole plan's, so a crop gives the same here as on Crops and the Forecast
    if (!F.isKept(eng)) return '';
    const by = new Map();
    for (const row of F.kept(eng).rows) if (row.cropId === id) by.set(row.unit, { row, n: (by.get(row.unit)?.n || 0) + row.total });
    const top = [...by.values()].sort((a, b) => b.n - a.n)[0];
    return top && top.n > 0 ? F.amount(top.n, top.row.unit, top.row.group).replace(/^[\d,.]+$/, '$& each') : '';
  }
  const benchOf = (eng, b) => eng.spaceKind(b) === 'bench';   // a bench is seen in the Nursery: the Map does not draw it
  function build() {
    // the plan as drawn (#355): what a part switched off in Features hides is not found either; nothing is opened or changed from here
    const t0 = performance.now(), eng = App.seenEngine(), plan = eng.plan, year = App.planYear(), out = [];
    const lo = new Date(year, 0, 1), hi = new Date(year, 11, 31);
    const used = new Map(), inBeds = new Map(), byVariety = new Map(), bedCount = new Map(), gardenBeds = new Map();
    for (const p of plan.plantings) {
      used.set(p.cropId, (used.get(p.cropId) || 0) + 1);
      bedCount.set(p.bedId, (bedCount.get(p.bedId) || 0) + 1);
      if (p.varietyId) { byVariety.set(p.varietyId, (byVariety.get(p.varietyId) || 0) + 1); if (!inBeds.has(p.varietyId)) inBeds.set(p.varietyId, new Set()); inBeds.get(p.varietyId).add(p.bedId); }
    }
    const plantings = n => `${num(n)} planting${n === 1 ? '' : 's'}`;
    // gardens and beds
    const benched = b => viewOpen('trays') || !benchOf(eng, b);   // with the Nursery left out there is no page to show a bench on
    for (const b of plan.beds) { const g = eng.gardenOf(b); if (g && benched(b)) gardenBeds.set(g.id, (gardenBeds.get(g.id) || 0) + 1); }
    for (const g of plan.gardens || []) {
      const n = gardenBeds.get(g.id) || 0;
      if (!n) continue;
      const planted = plan.beds.reduce((s, b) => s + (b.gardenId === g.id ? bedCount.get(b.id) || 0 : 0), 0);
      out.push(thing('garden', g.id, g.name, [], { detail: `${num(n)} ${n === 1 ? 'bed' : 'beds'}, ${plantings(planted)}`, thumb: { sign: 'field' }, go: () => goGarden(g.id) }));
    }
    for (const b of plan.beds) {
      const g = eng.gardenOf(b);
      if (!g || !benched(b)) continue;
      const kind = { bed: 'Bed', tower: 'Tower', bench: 'Bench', containers: 'Containers' }[eng.spaceKind(b)] || 'Bed', n = bedCount.get(b.id) || 0, bench = benchOf(eng, b);
      const size = eng.isSoilBed(b) ? `${num(b.w, 2)} × ${num(b.l, 2)} ft` : `${num(eng.capOf(b))} ${eng.capUnit(b)}`;
      out.push(thing('bed', b.id, App.bedLabel(b), [], { kinds: [kind, 'bed'], name: placed(g, [b], eng), detail: `${kind === 'Bed' ? '' : `${kind}, `}${size}, ${n ? plantings(n) : 'nothing planted'}${bench ? ', in the Nursery' : ''}`,
        thumb: { letter: String(b.bed), bed: true }, go: () => (bench ? goNursery(null) : goBed(b.id)), rank: -n }));
    }
    // crops: those in the plan or with varieties first; the rest of the library after
    const away = new Set(App.state.plan.plantings.flatMap(p => [p.cropId, p.varietyId]));   // with those planted only in a part now left out, which are in the plan all the same
    for (const c of eng.crops()) {
      const vs = eng.varietiesOf(c.id).length, n = used.get(c.id) || 0;
      out.push(thing('crop', c.id, c.name, [], { detail: `${vs ? `${num(vs)} variet${vs === 1 ? 'y' : 'ies'}, ` : ''}${n ? plantings(n) : away.has(c.id) ? 'in a part now left out' : 'not in the plan'}`, said: () => gives(c.id), thumb: { cropId: c.id, color: eng.cropColor(c) }, go: () => goCrop(c.id), rank: -(n * 10 + vs) }));
    }
    // varieties, and their suppliers
    const suppliers = new Map();
    for (const v of plan.varieties || []) {
      if (!v || v.active === false || v.deleted || !v.name) continue;
      const c = eng.crop(v.cropId), beds = (inBeds.get(v.id) || new Set()).size, supplier = String(v.supplier || (v.source === 'Farm entry' ? '' : v.source) || '').trim();
      const where = beds ? `in ${num(beds)} ${beds === 1 ? 'bed' : 'beds'}` : away.has(v.id) ? 'now left out' : 'not planted';
      out.push(thing('variety', v.id, v.name, [c ? c.name : '', supplier], { detail: [c ? c.name : '', supplier].filter(Boolean).join(', '), said: () => where, thumb: { varietyId: v.id, cropId: v.cropId, color: c ? eng.cropColor(c) : '' }, go: () => goVariety(v.id), rank: -(byVariety.get(v.id) || 0) }));
      if (supplier) { const k = fold(supplier); if (!suppliers.has(k)) suppliers.set(k, { name: supplier, n: 0 }); suppliers.get(k).n++; }
    }
    for (const [k, s] of suppliers) out.push(thing('supplier', 'supplier:' + k, s.name, [], { detail: `${num(s.n)} variet${s.n === 1 ? 'y' : 'ies'}`, thumb: { sign: 'packet' }, go: () => goSupplier(s.name), rank: -s.n }));
    // plantings: where and when lead the row (that is what tells one from another), what it is under them
    for (const p of plan.plantings) {
      const r = eng.calc(p), b = eng.bedOf(p.bedId);
      if (!r || !b || !benched(b)) continue;
      const span = spanOf(eng, p, r), c = eng.crop(p.cropId), v = p.varietyId ? eng.variety(p.varietyId) : null, bench = benchOf(eng, b), stays = span.through === Infinity;
      const months = new Set(), a = span.from < lo ? lo : span.from, z = stays || span.through > hi ? hi : span.through;
      for (let d = new Date(a.getFullYear(), a.getMonth(), 1); d <= z; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) months.add(MONTHS[d.getMonth()]);
      const dated = d => (d.getFullYear() === year ? day(d) : `${day(d)}, ${d.getFullYear()}`);   // a day in another year says its year
      const when = stays ? (span.from <= lo ? 'stays planted' : `from ${dated(span.from)}, stays planted`) : `${dated(span.from)} to ${dated(span.through)}`, picks = r.harvestDays > 0 && !stays;
      out.push(thing('planting', p.id, App.cropLabel(p), [App.bedLabel(b), c ? c.name : '', v ? v.name : ''], { kinds: ['bed'], detail: placed(eng.gardenOf(b), [b], eng), place: { garden: eng.gardenOf(b), bed: b }, hold: when,
        said: () => (stays ? 'stays planted' : span.through < App.state.date ? `out ${dated(span.through)}` : !picks ? `in from ${dated(span.from)}` : App.state.date <= r.first ? `${phone() ? '' : 'picked '}from ${dated(r.first)}` : `${phone() ? '' : 'picked '}until ${dated(r.last)}`),
        months: [...months], thumb: { varietyId: p.varietyId || '', cropId: p.cropId, color: c ? eng.cropColor(c) : '' }, go: () => (bench ? goNursery(p) : goPlanting(p.id)), date: +span.from || 0, span,
        owner: [p.varietyId ? 'variety ' + p.varietyId : '', 'crop ' + p.cropId].join('|') }));
    }
    // active buyers of the open plan only: while Accounts (#713) is unavailable, each opens Weekly buyer demand
    for (const b of activeBuyers(plan)) {
      const detail = b.kind ? `${b.kind.charAt(0).toUpperCase() + b.kind.slice(1)}, weekly demand` : 'Weekly demand';
      out.push(thing('buyer', 'buyer:' + b.id, b.name, [], {
        kinds: ['buyer', 'customer', 'account'],
        detail,
        thumb: { sign: 'crate' },
        go: () => goBuyerDemand(b)
      }));
    }
    names = new Set(out.flatMap(t => [...t.nameWords, ...t.words]));
    pairs = new Set(out.flatMap(t => t.pairs));
    timing.built = performance.now() - t0;
    return out;
  }
  const ensure = () => { if (!index) index = build(); return index; };
  let idle = 0;
  /** After a change to the plan: built when the browser has a moment, so that the next opening and keystroke do not wait for it. */
  function soon() {
    if (idle) return;
    const run = () => { idle = 0; if (!index && App.state.ready) index = build(); };
    idle = root.requestIdleCallback ? root.requestIdleCallback(run, { timeout: 2000 }) : root.setTimeout(run, 200);
  }

  // ── matching and ranking ──
  /** One typed word against one thing: 4 the whole of a word of its name, 3 the start of one, 2 the whole of a word of where it is,
   *  1 the start of one; 0 no match. A plural forgives ("carrots" finds carrot, "strawberries" strawberry); a month (three letters or
   *  more) finds a planting the Map shows in its bed that month. A single letter typed alone starts a word of a name only. */
  function score(t, word, alone, last) {
    const forms = word.length > 3 && /s$/.test(word) ? [word, word.replace(/ies$/, 'y'), word.replace(/es$/, ''), word.slice(0, -1)] : [word];
    let best = 0;
    // among other words, a single figure is a whole number ("south field 5" is not bed 50), and a single letter is a whole word
    // ("Tower Line A 3") unless it is the word still being typed ("Amber B")
    const whole = !alone && word.length === 1 && (/\d/.test(word) || !last);
    for (const f of forms) {
      for (const w of t.nameWords) { if (w === f) return 4; if (!whole && w.startsWith(f)) best = Math.max(best, 3); }
      if (best < 2 && !alone) for (const w of t.words) { if (w === f) { best = 2; break; } if (!whole && w.startsWith(f)) best = Math.max(best, 1); }
      if (!best && t.months && f.length >= 3) for (const m of t.months) if (m.startsWith(f)) { best = 1; break; }
      // what kind of place it is ("bed", "tower"): a whole word only, never the start of the word still being typed ("Amber B")
      if (!best && t.kinds.includes(f)) best = t.kinds[0] === f ? 2 : 1;
    }
    return best;
  }
  /** A question word ("where", "is", "a") is part of the question, and need not match. It is part of a name only where it stands,
   *  as typed, straight after the word it follows in a name on the farm ("Tower Line A 3", "house a"): then it must match as any
   *  other word. So "where is a tomato" lists every tomato, not only House A's (review 3 of #128). */
  function match(query, things) {
    const words = wordsOf(query);
    if (!words.length) return [];
    const loose = words.map((w, i) => PASS.includes(w) && !(names.has(w) && i > 0 && pairs.has(words[i - 1] + ' ' + w)));
    return matchWith(query, words, things, loose);
  }
  function matchWith(query, words, things, loose) {
    const alone = words.length === 1 && words[0].length === 1, all = loose.every(Boolean);   // only question words typed: each must match
    const whole = fold(query).trim(), out = [];
    for (const t of things) {
      let s = 0, named = true;
      for (const [i, w] of words.entries()) {
        // the word still being typed may be the start of a word, unless it is a letter that stands where a name has it ("house b")
        const needed = all || !loose[i], x = score(t, w, alone, i === words.length - 1 && !(i > 0 && pairs.has(words[i - 1] + ' ' + w)));
        if (!x && needed) { s = -1; break; }
        if (needed && x < 3) named = false;
        if (needed) s += x;   // a question word passed over adds nothing: "take me to bed 14" is the bed, not a tower for its "to"
      }
      if (s < 0) continue;
      if (t.folded === whole) s += 100; else if (t.folded.startsWith(whole)) s += 50;
      else if (t.kind === 'view' && !alone && t.words.includes(whole)) s += 3;
      out.push({ t, s, named });
    }
    return out;
  }
  /** Plantings from the day in hand: in the ground now first, then to come (soonest first), then past (latest first). */
  function fromToday(a, b) {
    const d = +App.state.date, place = t => (+t.span.from <= d && d <= +t.span.through ? 0 : +t.span.from > d ? 1 : 2);
    const pa = place(a), pb = place(b);
    if (pa !== pb) return pa - pb;
    return pa === 2 ? +b.span.through - +a.span.through : +a.span.from - +b.span.from;
  }
  /** The variety or crop the words name, if they name one: its whole name typed, or the one variety or crop all of them start. */
  function namedOf(hits) {
    const ones = hits.filter(x => x.t.kind === 'variety' || x.t.kind === 'crop');
    const exact = ones.filter(x => x.s >= 100);
    if (exact.length === 1) return exact[0].t;
    const by = ones.filter(x => x.named);
    return by.length === 1 ? by[0].t : null;
  }
  /** The groups: each kind's rows best first, groups by their best row. Where one variety or crop is named, all its plantings. */
  function grouped(hits) {
    const named = namedOf(hits), owner = named ? named.kind + ' ' + named.id : '';
    const by = new Map();
    for (const x of hits) { if (!by.has(x.t.kind)) by.set(x.t.kind, []); by.get(x.t.kind).push(x); }
    const groups = [...by.entries()].filter(([kind, xs]) => xs.length && !(owner && kind === 'planting' && !xs.some(x => x.t.owner.split('|').includes(owner)))).map(([kind, xs]) => {
      let limit = SHOWN[kind];
      if (kind === 'planting') {
        const mine = x => (owner && x.t.owner.split('|').includes(owner) ? 0 : 1);
        if (owner) xs = xs.filter(x => mine(x) === 0);   // a variety or a crop named: its plantings, and no others
        xs.sort((a, b) => (owner ? 0 : b.s - a.s) || fromToday(a.t, b.t));
        if (owner) limit = ALL;
      } else xs.sort((a, b) => b.s - a.s || a.t.rank - b.t.rank || a.t.date - b.t.date || a.t.name.localeCompare(b.t.name));
      if (opened.has(kind)) limit = Infinity;
      const shown = xs.slice(0, limit).map(x => x.t), more = Math.max(0, xs.length - shown.length);
      return { kind, label: KINDS[ORDER[kind]][1], items: shown, more, best: xs[0].s };
    });
    return groups.sort((a, b) => b.best - a.best || ORDER[a.kind] - ORDER[b.kind]);
  }

  // ── where each thing goes ──
  const toMap = () => { if (!App.onMap()) App.setView('map'); };
  function goGarden(id) {
    if (root.LRFMapEdit && root.LRFMapEdit.on()) {   // the ground is on screen: the garden is framed there
      const beds = App.state.plan.beds.filter(b => b.gardenId === id && b.active !== false).map(b => b.id);
      if (beds.length) root.LRFMap.fitSpaces(beds, true);
      return;
    }
    toMap();
    App.select(null);
    // after the Map has framed the farm on coming into view
    requestAnimationFrame(() => requestAnimationFrame(() => root.LRFMapPage.garden(id)));
  }
  function goBed(id) { toMap(); root.LRFCard.openBedFromMap(id); }
  /** A day the Map shows the planting in its bed: the day in hand if it does, else its first such day in the plan's year. */
  function dayIn(p) {
    const eng = App.state.engine, r = eng.calc(p);
    if (!r) return null;
    const there = d => eng.cropsAt(p.bedId, d).some(x => x.planting.id === p.id), y = App.planYear(), lo = new Date(y, 0, 1), hi = new Date(y, 11, 31);
    if (there(App.state.date)) return App.state.date;
    const { from: first, through } = spanOf(eng, p, r);
    for (let d = first < lo ? lo : first, n = 0; d <= hi && d <= through && n < 400; d = E.addDays(d, 1), n++) if (there(d)) return d;
    return null;
  }
  function goPlanting(id) {
    const p = App.state.engine.planting(id);
    if (!p) return;
    toMap();
    const d = dayIn(p);
    if (d && E.dayDiff(d, App.state.date) !== 0) App.setDate(d);
    App.select({ type: 'planting', id });
  }
  /** A bench, or a planting on one: the Nursery's live trays, on the planting's week. The Map does not draw a bench. */
  function goNursery(p) {
    const d = p ? dayIn(p) : null;
    if (d && E.dayDiff(d, App.state.date) !== 0) App.setDate(d);
    root.LRFTraysView.open('live');
  }
  function goCrop(id) {
    root.LRFCropView.open(id);
  }
  function goVariety(id) { root.LRFSeeds.showFound({ varietyId: id }); if (App.state.view !== 'seeds') App.setView('seeds'); }
  function goSupplier(name) { root.LRFSeeds.showFound({ query: name }); if (App.state.view !== 'seeds') App.setView('seeds'); }
  function goRecordHarvest() {
    if (App.state.view !== 'sow') App.setView('sow');
    else if (root.LRFSowView && root.LRFSowView.dirty) root.LRFSowView.render();
    const btn = document.querySelector('#swWrap [data-act="harvest"]');
    if (!btn) return;
    btn.focus({ preventScroll: true });
    root.LRFSowView.harvestForm();
  }
  function forecastAction(id) {
    if (App.state.view !== 'harvest') App.setView('harvest');
    else if (root.LRFHarvestView && root.LRFHarvestView.dirty) root.LRFHarvestView.render();
    return document.getElementById(id);
  }
  function goForecastDialog(id) {
    const btn = forecastAction(id);
    if (!btn) return;
    (btn.closest('.np-fc-menu')?.querySelector('.np-key') || btn).focus({ preventScroll: true });   // the line itself is out of sight until its key is pressed: the focus comes back to the key
    btn.click();
  }
  function selectBuyerDemand(buyer) {
    const raw = App.state.plan.lrfNext && App.state.plan.lrfNext.buyerDemand;
    const entries = Array.isArray(raw) ? raw : [];
    const key = nameKey(buyer.name), account = x => root.LRFForecast.accountOf(App.state.plan.customers, x.buyerId, x.buyer);
    const mine = entries.filter(x => (account(x) ? account(x).id === buyer.id : x.buyerId === buyer.id || nameKey(x.buyer) === key));
    if (!mine.length) return;
    const dlg = document.querySelector('dialog[open][aria-label="Weekly buyer demand"]');
    if (!dlg) return;
    const prod = dlg.querySelector('select[aria-label="Demand product"]');
    const week = dlg.querySelector('select[aria-label="Demand week"]');
    if (!prod || !week) return;
    const prodVals = new Set([...prod.options].map(o => o.value));
    const weekVals = new Set([...week.options].map(o => o.value));
    const shown = mine.filter(x => prodVals.has(x.product) && weekVals.has(x.week));
    if (!shown.length) return;
    const today = E.d2s(App.state.date);
    const sorted = shown.slice().sort((a, b) => String(a.week).localeCompare(String(b.week)));
    const pick = sorted.find(x => x.week >= today) || sorted[sorted.length - 1];
    if (prod.value !== pick.product || week.value !== pick.week) {
      prod.value = pick.product;
      week.value = pick.week;
      week.dispatchEvent(new Event('change'));
    }
  }
  function goBuyerDemand(buyer) {
    goForecastDialog('hvBuyers');
    if (buyer) selectBuyerDemand(buyer);
  }
  function goListToSend() {
    if (App.state.view !== 'harvest') App.setView('harvest');
    else if (root.LRFHarvestView && root.LRFHarvestView.dirty) root.LRFHarvestView.render();
    const btn = document.getElementById('hvShareBtn');
    if (!btn) return;
    btn.focus({ preventScroll: true });
    btn.click();
  }
  /** For the Map's day, with the Map behind it. A plan changed elsewhere is read first: until then the Map still has the day it had. */
  async function goFieldPrint() {
    toMap();
    const iso = E.d2s(await root.LRFMapPage.whenReady() ? root.LRFMapPage.day() : App.state.date);
    root.LRFPrint.open('field', { day: iso });
  }
  /** The Nursery behind it, on a phone too, where its page has no Print of its own. */
  function goNurseryPrint() {
    if (phone()) root.LRFSowView.openPage('trays');
    else root.LRFTraysView.open('week');
    root.LRFPrint.open('nursery', root.LRFSowView.where());
  }
  function goPickPrint() {
    if (phone()) root.LRFSowView.openPage('pick');
    else App.setView('pick');
    root.LRFHarvestPage.print();
  }
  /** The week that Tasks is on, with Tasks behind it. */
  function goTasksPrint() {
    if (App.state.view !== 'sow') App.setView('sow');
    root.LRFPrint.open('week', { week: root.LRFSowView.where().week });
  }
  function goSeedStock() {
    if (root.LRFSeeds && root.LRFSeeds.showFound) root.LRFSeeds.showFound({ query: '' });
    if (App.state.view !== 'seeds') App.setView('seeds');
    const search = document.getElementById('sdSearch');
    if (search) search.focus({ preventScroll: true });
  }
  function goOrderSheet() {
    if (!root.LRFSeeds || !root.LRFSeeds.openOrder) return;
    if (App.state.view !== 'seeds') App.setView('seeds');
    const btn = document.getElementById('sdOrder');
    if (btn) btn.focus({ preventScroll: true });
    root.LRFSeeds.openOrder();
  }

  // ── the card ──
  const SVG = 'http://www.w3.org/2000/svg';
  function thumbOf(t) {
    const o = t.thumb || {};
    let pic;
    if (o.cropId || o.varietyId) pic = P.tile({ varietyId: o.varietyId || '', cropId: o.varietyId ? '' : o.cropId, color: o.color, label: t.name });
    else pic = h('span.np-tile.np-sign', o.bed ? h('b', String(o.letter).slice(0, 4)) : P.icon(o.sign || 'to'));
    pic.dataset.hook = 'find-pic';
    return pic;
  }

  function make() {
    box = h('input', { type: 'text', enterkeyhint: 'go', role: 'combobox', autocomplete: 'off', spellcheck: false, 'aria-autocomplete': 'list', 'aria-expanded': 'false', 'aria-controls': 'findList',
      'aria-label': 'Find in the plan', dataset: { hook: 'find-box' } });
    list = h('div.np-seek-list', { id: 'findList', role: 'listbox', tabIndex: -1, 'aria-label': 'Found', dataset: { hook: 'find-list' } });
    none = h('p.np-seek-none', { dataset: { hook: 'find-none' }, hidden: true });
    status = h('p.np-seek-said', { role: 'status', 'aria-live': 'polite' });
    const cross = P.key('', () => close(true), { icon: 'close', look: 'white', label: 'Close Find' });
    Object.assign(cross.dataset, { hook: 'find-close' });
    const mark = document.querySelector('#pmark svg');
    scout = h('button.np-seek-scout', { type: 'button', dataset: { hook: 'find-scout' }, hidden: true, onclick: () => { const words = box.value.trim(); close(false); root.LRFRiverBar.open(words); } }, mark ? mark.cloneNode(true) : null, h('span'), P.icon('right'));
    card = h('dialog.np.np-dialog.np-bar-card.np-seek', { 'aria-label': 'Find', dataset: { hook: 'find' } }, h('header', h('label.np-find', P.icon('find'), box), cross), list, none, scout, status);
    box.addEventListener('input', () => { opened = new Set(); draw(); });
    box.addEventListener('keydown', onKey);
    card.addEventListener('cancel', e => { e.preventDefault(); close(true); });
    // a press outside the card (on its backdrop) closes it, as Esc does
    card.addEventListener('pointerdown', e => { if (e.target === card) { const r = card.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) { e.preventDefault(); close(true); } } });
    list.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') e.preventDefault(); });   // the box keeps the keyboard
    list.addEventListener('click', e => { const el = e.target.closest('[role="option"]'); if (el) go(+el.dataset.at); });
    list.addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; const el = e.target.closest('[role="option"]'); if (el && +el.dataset.at !== at) hand(+el.dataset.at, false); });
    document.body.append(card);
  }

  /** What was picked lately, as the plan now has it: drawn afresh from the index where it is built, else as it was kept. */
  function lately() {
    const known = index ? new Map(index.map(t => [t.kind + ' ' + t.id, t])) : null;
    const eng = App.state.engine;
    const live = new Map([...views(), ...actions()].map(t => [t.kind + ' ' + t.id, t]));
    const buyersOpen = viewOpen('harvest');
    const buyersNow = buyersOpen ? new Map(activeBuyers(App.state.plan).map(b => ['buyer:' + b.id, b.name])) : null;
    const alive = t => {
      if (t.kind === 'planting') return !!eng.planting(t.id);
      if (t.kind === 'bed') return !!eng.bedOf(t.id);
      if (t.kind === 'crop') return !!eng.crop(t.id);
      if (t.kind === 'variety') return !!eng.variety(t.id);
      if (t.kind === 'garden') return (App.state.plan.gardens || []).some(g => g.id === t.id);
      return true;
    };
    return recent.map(t => {
      const k = t.kind + ' ' + t.id;
      if (live.has(k)) return live.get(k);
      if (t.kind === 'view' || t.kind === 'action') return null;
      if (t.kind === 'buyer') {
        if (!buyersOpen || !buyersNow || buyersNow.get(t.id) !== t.name) return null;
        return known ? known.get(k) : t;
      }
      return known ? known.get(k) : alive(t) ? t : null;
    }).filter(Boolean);
  }
  /** What the words find, in groups: the card's list, and the Map's own Find under the crops it finds on the farm. */
  function found(q) {
    ensure();
    const indexed = viewOpen('harvest') ? index : index.filter(t => t.kind !== 'buyer');
    return grouped(match(q, [...views(), ...actions(), ...indexed]));
  }
  function search(q) {
    if (!q.trim()) return [];
    return found(q).map(g => ({ label: g.label, items: g.items.map(t => ({ name: t.name, detail: [t.detail, t.kind === 'variety' ? t.said() : t.hold].filter(Boolean).join(', '), thumb: thumbOf(t), go: () => { recall(t); jump(t); } })) }));
  }
  /** Plantings of one variety in one garden with the same days are one row that names their beds; it opens the first of them. */
  function together(items) {
    const by = new Map(), eng = App.seenEngine();
    for (const t of items) {
      const key = [t.owner, t.place.garden && t.place.garden.id, t.hold, t.said()].join('|');
      if (by.has(key)) by.get(key).push(t);
      else by.set(key, [t]);
    }
    return [...by.values()].map(ts => ({ t: ts[0], ids: ts.map(t => t.id), detail: placed(ts[0].place.garden, ts.map(t => t.place.bed), eng) }));
  }
  function draw() {
    const t0 = performance.now(), q = box.value;
    let groups;
    if (!q.trim()) {
      const picked = lately();
      groups = [...(picked.length ? [{ kind: 'recent', label: 'Recent', items: picked, more: 0 }] : []), { kind: 'view', label: 'Pages', items: views().filter(t => t.id !== 'view:succession'), more: 0 }];   // that one is opened from Successions, and is found by its words
    } else groups = found(q);
    rows = [];
    const parts = [];
    groups.forEach((g, gi) => {
      const lines = g.kind === 'planting' ? together(g.items) : g.items.map(t => ({ t })), all = g.items.length + g.more;
      const head = h('h3', { id: 'findG' + gi, dataset: { hook: 'find-group-name' } }, h('span', g.label), g.kind === 'planting' && all > 1 ? h('span', `${num(all)} plantings`) : null);
      const items = lines.map(({ t, ids, detail = t.detail }) => {
        const i = rows.push(t) - 1, said = t.said ? t.said() : '';
        return h('div.np-seek-row', { id: 'findO' + i, role: 'option', 'aria-selected': 'false', title: t.hold ? `${detail}, ${t.hold}` : null, dataset: { hook: 'find-row', at: i, kind: t.kind, id: t.id, ...(ids ? { ids: ids.join(' ') } : {}) } },
          thumbOf(t), h('span.np-seek-name', h('b', { dataset: { hook: 'find-name' } }, t.name), h('small', { dataset: { hook: 'find-detail' } }, detail)), h('span.np-seek-value', { dataset: { hook: 'find-word' } }, said), P.icon('right'));
      });
      let more = null;
      if (g.more) {   // the rest of a group: a row of its own, opened in place, so that nothing says to type more where nothing more can be typed
        const i = rows.push({ kind: 'more', id: g.kind, go: () => { opened.add(g.kind); const keep = at; draw(); hand(keep, true); } }) - 1;
        more = h('div.np-seek-row.np-seek-more', { id: 'findO' + i, role: 'option', 'aria-selected': 'false', dataset: { hook: 'find-all', at: i, kind: g.kind } }, h('span.np-seek-name', `${num(g.more)} more ${(g.more === 1 ? KINDS[ORDER[g.kind]][2] : g.kind === 'planting' ? 'plantings' : g.label).toLowerCase()}`), P.icon('down'));
      }
      parts.push(h('div.np-seek-group', { role: 'group', 'aria-labelledby': 'findG' + gi, dataset: { hook: 'find-group', kind: g.kind } }, head, items, more));
    });
    list.replaceChildren(...parts);
    list.hidden = !rows.length;
    box.setAttribute('aria-expanded', String(!!rows.length));
    none.hidden = !!rows.length;
    none.textContent = rows.length ? '' : `Nothing in the plan matches “${q.trim()}”.`;
    status.textContent = q.trim() ? (rows.length ? `${rows.length} found` : none.textContent) : '';
    scout.hidden = !q.trim();
    scout.querySelector('span').textContent = `Ask Scout about “${q.trim()}”`;
    at = -1;
    hand(rows.length ? 0 : -1, true);
    timing.last = performance.now() - t0;
  }
  /** The row in hand: marked, named to the box for a screen reader, and kept in sight. */
  function hand(i, scroll) {
    const was = at >= 0 && list.querySelector('#findO' + at);
    if (was) { was.setAttribute('aria-selected', 'false'); }
    at = i;
    const el = at >= 0 && list.querySelector('#findO' + at);
    if (el) { el.setAttribute('aria-selected', 'true'); box.setAttribute('aria-activedescendant', el.id); if (scroll) el.scrollIntoView({ block: 'nearest' }); }
    else box.removeAttribute('aria-activedescendant');
  }
  function onKey(e) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!rows.length) return;
      const n = rows.length, step = e.key === 'ArrowDown' ? 1 : -1;
      hand(at < 0 ? (step > 0 ? 0 : n - 1) : (at + step + n) % n, true);
    } else if (e.key === 'Home' && rows.length && !box.value) { e.preventDefault(); hand(0, true); }
    else if (e.key === 'End' && rows.length && !box.value) { e.preventDefault(); hand(rows.length - 1, true); }
    else if (e.key === 'Enter') { e.preventDefault(); if (at >= 0) go(at); }
  }
  const recall = t => { recent = [t, ...recent.filter(x => !(x.kind === t.kind && x.id === t.id))].slice(0, RECENT); };
  /** Go to a row's thing. Remembered first among what was picked lately (in memory only). */
  function go(i) {
    const t = rows[i];
    if (!t) return;
    if (t.kind === 'more') { t.go(); return; }
    recall(t);
    close(false);
    jump(t);
  }
  /** After a jump the keyboard goes to what was opened (the card of what is picked). Where a planting is picked, a Backspace or
   *  Delete typed in the moment after (a slip of the typing just done) removes nothing; the moment ends after a second and a half,
   *  or at another key or the pointer. */
  const GUARD = 1500;   // the moment after a jump in which a Backspace or Delete is taken for a slip of the typing just done
  function settle(t) {
    const keepFocus = t && (t.kind === 'action' || t.kind === 'buyer');
    const held = document.querySelector('.lrf-card:not(.leaving)');
    if (!keepFocus && App.state.sel && root.LRFMapPage.showing() && root.LRFMapPage.acts()) root.LRFMapPage.acts().keys();
    else if (!keepFocus && held && App.state.sel && ['map', 'timeline'].includes(App.state.view)) { if (!held.hasAttribute('tabindex')) held.tabIndex = -1; held.focus({ preventScroll: true }); }
    if (guard) guard();
    if (!App.state.sel || App.state.sel.type !== 'planting') return;   // only a planting picked can be removed by those keys
    let timer = 0;
    const lift = () => { clearTimeout(timer); root.removeEventListener('keydown', key, true); root.removeEventListener('pointerdown', lift, true); guard = null; };
    timer = setTimeout(lift, GUARD);
    const key = e => {
      if (e.key !== 'Backspace' && e.key !== 'Delete') { if (!['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) lift(); return; }
      if (/^(INPUT|SELECT|TEXTAREA)$/.test((e.target && e.target.tagName) || '') || (e.target && e.target.isContentEditable)) return;
      e.preventDefault(); e.stopImmediatePropagation();
    };
    root.addEventListener('keydown', key, true); root.addEventListener('pointerdown', lift, true);
    guard = lift;
  }

  // ── open and close ──
  const able = () => App.state.ready && !App.crew && !document.querySelector('dialog[open]:not(.np-bar-card)');
  /** Esc while Find is open closes Find and nothing under it (a card's calendar, a menu): heard before any other listener. */
  const escape = e => { if (e.key === 'Escape' && card && card.open) { e.preventDefault(); e.stopImmediatePropagation(); close(true); } };
  function open() {
    if (!able()) return false;
    if (card && card.open) { box.select(); return true; }
    root.LRFBarCard.shut();   // one card of the bar at a time
    const t0 = performance.now();
    if (!card) make();
    from = document.activeElement && document.activeElement !== document.body ? document.activeElement : null;
    box.value = '';
    box.placeholder = phone() ? 'A crop, bed or page' : 'A crop, bed, variety, month or page';
    opened = new Set();
    card.showModal();
    root.addEventListener('keydown', escape, true);
    draw();   // the views and what was picked lately: no index is needed for them
    box.focus();
    const button = document.getElementById('findBtn');
    if (button) button.setAttribute('aria-expanded', 'true');
    timing.open = performance.now() - t0;
    if (!index) soon();
    amounts();
    return true;
  }
  /** Closed: by Esc or a press outside, the focus goes back where it was; by a result, it goes where the result took it. */
  function close(back) {
    if (!card || !card.open) return;
    card.close();
    root.removeEventListener('keydown', escape, true);
    const button = document.getElementById('findBtn');
    if (button) button.setAttribute('aria-expanded', 'false');
    const to = from; from = null;
    if (back && to && document.contains(to) && typeof to.focus === 'function') to.focus({ preventScroll: true });
  }

  function init() {
    const button = document.getElementById('findBtn');
    const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '');
    if (button) {
      button.title = `Find  ${mac ? '⌘K' : 'Ctrl K'}`;
      button.addEventListener('click', () => { if (card && card.open) close(true); else if (!root.LRFMapPage.find()) open(); });
    }
    document.addEventListener('keydown', e => {
      const typing = e.target && (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName || '') || e.target.isContentEditable);
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') { if (open()) e.preventDefault(); return; }
      // "/" where no box has the focus; on Seeds it stays the page's own, which puts the keyboard in its search box
      if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey && App.state.view !== 'seeds') { if (open()) e.preventDefault(); }
    });
    App.on('plan', () => {
      index = null;
      if (card && card.open) draw();
      if (!index) soon();
    });
  }

  const phone = () => document.body.classList.contains('phone');
  const PAGES = new Set([...VIEWS.map(([id]) => 'view:' + id), 'view:autopilot']);   // each has a page of its own on a phone; Other Ways To Plan and Openings have not
  const here = id => PAGES.has(id) || /^(tasks|nursery):/.test(String(id)) || ['action:farm', 'action:year-walk', 'action:tour', 'action:seed-stock', 'action:order-sheet', 'action:record-harvest', 'action:print-sowing-report'].includes(id);
  /** Go to a thing, from a phone too: what stands only on a page made for a computer opens in the full planner. */
  function jump(t) {
    root.LRFPhoneBar.close();
    if (phone() && !here(t.id) && !['garden', 'bed', 'planting', 'crop', 'variety', 'supplier'].includes(t.kind)) root.LRFSowView.leavePhone();
    if (phone() && t.kind === 'view') root.LRFSowView.openPage(t.id.slice(5));
    else { t.go(); settle(t); }
  }
  function destinations() {
    const out = [...views(), ...actions()];
    function add(id, name, detail, go) {
      out.push(thing('action', id, name, [], { detail, go, thumb: { sign: 'to' } }));
    }
    const sow = root.LRFSowView;
    if (viewOpen('sow') && sow) {
      for (const [when, title, offset] of [['today', 'Today', 0], ['tomorrow', 'Tomorrow', 1], ['this-week', 'This week', 0], ['next-week', 'Next week', 7]]) {
        for (const [scope, label] of [['all', 'Tasks'], ['field', 'Field tasks'], ['nursery', App.nurseryWord('Nursery tasks')]]) {
          add('tasks:' + when + ':' + scope, title + ' · ' + label, 'Open the work list on Tasks', () => {
            const date = E.d2s(E.addDays(E.s2d(App.today()), offset));
            if (App.state.view !== 'sow') App.setView('sow');
            if (sow.scope() !== scope) sow.setScope(scope);
            if (when.endsWith('week')) sow.showWeek(date);
            else sow.show(date);
          });
        }
      }
    }
    if (viewOpen('trays') && root.LRFTraysView) {
      for (const [id, title] of root.LRFTraysView.TABS) {
        add('nursery:' + id, title, 'Open in Nursery', () => root.LRFTraysView.open(id));
      }
    }
    add('action:year-walk', 'A Season with Scout', 'Walk through the year on your plan', () => root.LRFYearWalk.open());
    if (root.LRFTour.canOpen()) add('action:tour', 'Show me around', 'Scout takes you through the planner, on a practice copy', () => root.LRFTour.open());
    if (!root.LRFPutAway.on) add('action:farm', 'Your farm', 'The season, what the farm does, saving and copies', () => root.LRFFarmPage.open());
    return out;
  }

  const river = root.LRFRiver?.create(() => {
    if (!App.state.ready || App.state.unreadable || !viewOpen('seeds') || App.stockBlock()) return null;
    return { engine: root.LRFSowView.sowingEngine(), today: App.today(), inventory: App.inventoryNow() };
  });
  function riverRoutes(){return destinations().map(({id,name,detail})=>({id,name,detail}))}
  function riverGo(id){
    const t=destinations().find(row=>row.id===id);
    if(!t)return false;
    jump(t);
    return true;
  }
  function ask(text) {
    if (open()) { box.value = text; draw(); }
  }
  root.LRFFind = { search, riverRoutes, riverGo, river, ask, init, open, close, isOpen: () => !!(card && card.open), timing: () => ({ ...timing }), built: () => !!index, recent: () => recent.map(t => t.kind + ' ' + t.id) };
})(window);

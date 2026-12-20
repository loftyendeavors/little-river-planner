/* Little River Farm Planner — Find: one card that finds anything in the plan and takes the grower there.
 *
 * Opened by Ctrl+K (⌘K), by "/" where no box has the focus, and by the round button in the header. Type, and the views, gardens,
 * beds, crops, varieties, plantings and suppliers that match stand in groups; ↑ and ↓ move, Enter goes, Esc closes and gives the
 * focus back to where it was. It only looks: it writes no field of the plan and adds no step to Undo. Each result is opened by a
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
  const App = root.LRFApp, E = root.LRFEngine, UI = root.LRFUI;
  const { h, num, day } = UI;

  // ── words, folded: case and accents set aside; every typed word must start some word of the thing, in any order ──
  const fold = s => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const wordsOf = s => fold(s).split(/[^a-z0-9]+/).filter(Boolean);
  // a question typed whole still finds: these words need not match, unless they stand where a name on the farm has them ("Tower Line A")
  const PASS = ['where', 'which', 'what', 'when', 'how', 'is', 'are', 'do', 'does', 'there', 'any', 'the', 'a', 'an', 'in', 'on', 'of', 'at', 'to', 'for', 'from', 'have', 'has', 'with', 'take', 'me', 'i', 'show', 'find', 'go', 'open', 'get', 'see', 'my', 'and'];
  const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
  // the kinds in the order a tie between groups is settled in; a variety stands above its plantings
  const KINDS = [
    ['action', 'Actions', 'Action'], ['view', 'Views', 'View'], ['buyer', 'Buyers', 'Buyer'], ['garden', 'Gardens', 'Garden'], ['bed', 'Beds', 'Bed'], ['crop', 'Crops', 'Crop'],
    ['variety', 'Varieties', 'Variety'], ['planting', 'Plantings', 'Planting'], ['supplier', 'Suppliers', 'Supplier']
  ];
  const ORDER = Object.fromEntries(KINDS.map((k, i) => [k[0], i]));
  const SHOWN = { action: 6, view: 6, buyer: 4, garden: 4, bed: 6, crop: 4, variety: 6, planting: 8, supplier: 3 };   // a group's first rows; the rest are counted
  const ALL = 40;      // the plantings of a variety or a crop named: the first 40, and the row that opens the rest
  const RECENT = 5;
  // the words a view is also found by: what a grower calls what is on it
  const VIEWS = new Map([['map', ['farm']], ['timeline', ['season', 'bars']], ['succession', ['runs', 'series']], ['harvest', ['harvest', 'revenue', 'picking']], ['sow', ['week', 'work', 'sowing', 'today']],
    ['trays', ['trays', 'benches', 'bench']], ['water', ['irrigation', 'fertility', 'feed']], ['climate', ['greenhouses', 'houses', 'temperature', 'humidity', 'weather']], ['seeds', ['varieties', 'lots', 'order']], ['assume', ['crops', 'days', 'yield', 'price', 'figures']]]);
  // inside another page's frame some print controls are omitted (js/sowview.js, js/harvestview.js, js/seeds.js)
  const framed = (() => {
    try {
      return root.self !== root.top;
    } catch (_) {
      return true;
    }
  })();

  let index = null, names = new Set(), pairs = new Set();   // [thing], every word of a name or a place on the farm, and each word with the one before it there
  let card = null, box = null, list = null, none = null, status = null;
  let rows = [], at = -1, from = null, recent = [], opened = new Set(), guard = null;
  const timing = { open: 0, last: 0, built: 0 };

  // ── the index ──
  /** A thing: what it is called (`what`, matched first), where it is (`where`, matched after), and what its row shows. */
  function thing(kind, id, what, where, show) {
    return { kind, id, name: show.name || what, detail: show.detail || '', word: show.word || KINDS[ORDER[kind]][2], nameWords: [...new Set(wordsOf(what))], words: [...new Set(where.flatMap(wordsOf))], pairs: [what, ...where].flatMap(x => { const w = wordsOf(x); return w.slice(1).map((y, i) => w[i] + ' ' + y); }), kinds: (show.kinds || []).map(fold),
      months: show.months || null, folded: fold(what).trim(), thumb: show.thumb || null, go: show.go, rank: show.rank || 0, date: show.date || 0, span: show.span || null, owner: show.owner || '' };
  }
  function viewOpen(id) {
    const tab = document.querySelector(`[data-view-btn="${id}"]`);
    return !!tab && !tab.hidden;
  }
  /** The views as the header names them, Water and Climate only while their tabs are shown; and Openings, which is a list over the Timeline. */
  function views() {
    const out = [];
    for (const tab of document.querySelectorAll('nav.views [data-view-btn]')) {
      const id = tab.dataset.viewBtn;
      const also = VIEWS.get(id) || [];
      if (!tab || tab.hidden) continue;
      out.push(thing('view', 'view:' + id, tab.textContent.trim(), also, { detail: tab.title || '', thumb: { glyph: true }, go: () => App.setView(id) }));
    }
    if (viewOpen('timeline') && root.LRFOpenings) out.push(thing('view', 'view:openings', 'Openings', ['open', 'gaps', 'room'], { detail: 'Every open stretch of bed where something on your crop list fits', thumb: { glyph: true },
      go: () => { if (App.state.view !== 'timeline') App.setView('timeline'); root.LRFOpenings.open({ cropId: '' }); } }));
    return out;
  }
  /** Common grower actions whose destinations are accessible now; selecting one opens the destination without writing, sending or printing. */
  function actions() {
    const out = [];
    if (viewOpen('sow')) {
      out.push(thing('action', 'action:record-harvest', 'Record harvest', ['pick', 'picking', 'log', 'tasks'], {
        detail: 'On Tasks · open the harvest form',
        thumb: { glyph: true },
        go: () => goRecordHarvest(),
        rank: 0
      }));
    }
    if (viewOpen('harvest')) {
      out.push(thing('action', 'action:recorded-harvest', 'Recorded harvest', ['pick', 'picking', 'log', 'forecast'], {
        detail: 'On Forecast · compare recorded picking with forecast',
        thumb: { glyph: true },
        go: () => goForecastDialog('recorded harvest'),
        rank: 1
      }));
      out.push(thing('action', 'action:buyer-demand', 'Buyer demand', ['weekly', 'buyers', 'restaurant', 'restaurants', 'customer', 'customers', 'account', 'accounts', 'forecast'], {
        detail: 'On Forecast · Weekly buyer demand',
        thumb: { glyph: true },
        go: () => goBuyerDemand(null),
        rank: 0
      }));
    }
    if (viewOpen('map') && document.getElementById('crewPrintMap')) {
      out.push(thing('action', 'action:print-crew', 'Print for the crew', ['crew sheet', 'field', 'map', 'sheet'], {
        detail: 'On Map · field crew sheet for the map’s day',
        thumb: { glyph: true },
        go: () => goMapPrint(),
        rank: 0
      }));
    }
    if (viewOpen('trays') && root.LRFTraysView && root.LRFCrewSheet) {
      out.push(thing('action', 'action:print-week-list', 'Print week list', ['crew sheet', 'nursery', 'bench', 'benches', 'sheet'], {
        detail: 'On Nursery › Week · benches, sowings and trays for the week',
        thumb: { glyph: true },
        go: () => goNurseryPrint('.nu-print .crew-print'),
        rank: 1
      }));
    }
    if (viewOpen('trays') && root.LRFTraysView && root.LRFTrayMapView) {
      out.push(thing('action', 'action:print-sowing-report', 'Print sowing report', ['nursery', 'trays', 'tray', 'sheet'], {
        detail: 'On Nursery › Week · pull list and tray maps on paper',
        thumb: { glyph: true },
        go: () => goNurseryPrint('.nu-print .tm-print'),
        rank: 2
      }));
    }
    if (viewOpen('sow') && !framed) {
      out.push(thing('action', 'action:print-week', 'Print the week', ['tasks', 'checklist', 'sheet', 'crew'], {
        detail: 'On Tasks · this week’s nursery and field checklist',
        thumb: { glyph: true },
        go: () => goTasksPrint(),
        rank: 3
      }));
    }
    if (viewOpen('harvest')) {
      const shareAlso = ['chef', 'availability', 'share', 'copy', 'export'];
      if (!framed) shareAlso.push('print');
      out.push(thing('action', 'action:list-to-send', 'A list to send', shareAlso, {
        detail: 'On Forecast · availability or chef planning sheet',
        thumb: { glyph: true },
        go: () => goListToSend(),
        rank: 4
      }));
    }
    if (viewOpen('seeds') && root.LRFSeeds) {
      out.push(thing('action', 'action:seed-stock', 'Seed stock', ['seeds', 'inventory', 'lots', 'on hand'], {
        detail: 'On Seeds · try “River stock” followed by a variety',
        thumb: { glyph: true },
        go: () => goSeedStock(),
        rank: 0
      }));
      if (root.LRFSeeds.openOrder) {
        const orderAlso = ['seed', 'seeds', 'buy', 'shortfall'];
        if (!framed) orderAlso.push('print');
        out.push(thing('action', 'action:order-sheet', 'Order sheet', orderAlso, {
          detail: 'On Seeds · seed short today by supplier',
          thumb: { glyph: true },
          go: () => goOrderSheet(),
          rank: 5
        }));
      }
    }
    return out;
  }
  /** Active buyers in the open plan: active plan.customers plus any extra buyer named in lrfNext.buyerDemand. */
  function activeBuyers(plan) {
    const out = [];
    const byId = new Map();
    const byName = new Map();
    const inactiveIds = new Set();
    const inactiveNames = new Set();
    for (const c of (plan && plan.customers) || []) {
      if (!c || typeof c !== 'object') continue;
      const id = c.id ? String(c.id) : '';
      const name = String(c.name || '').trim();
      const key = fold(name).trim();
      if (c.active === false || c.deleted) {
        if (id) inactiveIds.add(id);
        if (key) inactiveNames.add(key);
        continue;
      }
      if (!name || byName.has(key) || (id && byId.has(id))) continue;
      const rec = { id: id || 'name/' + key, name, key, kind: String(c.kind || '').trim() };
      out.push(rec);
      byName.set(key, rec);
      if (id) byId.set(id, rec);
    }
    for (const x of (plan && plan.lrfNext && plan.lrfNext.buyerDemand) || []) {
      if (!x || typeof x !== 'object') continue;
      const id = x.buyerId ? String(x.buyerId) : '';
      const name = String(x.buyer || '').trim();
      const key = fold(name).trim();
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
    for (const b of plan.beds) { const g = eng.gardenOf(b); if (g) gardenBeds.set(g.id, (gardenBeds.get(g.id) || 0) + 1); }
    for (const g of plan.gardens || []) {
      const n = gardenBeds.get(g.id) || 0;
      if (!n) continue;
      const planted = plan.beds.reduce((s, b) => s + (b.gardenId === g.id ? bedCount.get(b.id) || 0 : 0), 0);
      out.push(thing('garden', g.id, g.name, [], { detail: `${num(n)} ${n === 1 ? 'space' : 'spaces'} · ${plantings(planted)}`, thumb: { letter: g.name }, go: () => goGarden(g.id) }));
    }
    for (const b of plan.beds) {
      const g = eng.gardenOf(b);
      if (!g) continue;
      const kind = { bed: 'Bed', tower: 'Tower', bench: 'Bench', containers: 'Containers' }[eng.spaceKind(b)] || 'Bed', n = bedCount.get(b.id) || 0, bench = benchOf(eng, b);
      const size = eng.isSoilBed(b) ? `${num(b.w, 2)} × ${num(b.l, 2)} ft` : `${num(eng.capOf(b))} ${eng.capUnit(b)}`;
      out.push(thing('bed', b.id, App.bedLabel(b), [], { kinds: [kind, 'bed'], name: App.bedLabel(b), detail: `${size} · ${n ? plantings(n) : 'nothing planted'}${bench ? ' · in the Nursery' : ''}`, word: kind,
        thumb: { letter: String(b.bed), bed: true }, go: () => (bench ? goNursery(null) : goBed(b.id)), rank: -n }));
    }
    // crops: those in the plan or with varieties first; the rest of the library after
    for (const c of eng.crops()) {
      const vs = eng.varietiesOf(c.id).length, n = used.get(c.id) || 0;
      out.push(thing('crop', c.id, c.name, [], { detail: `${vs ? `${num(vs)} variet${vs === 1 ? 'y' : 'ies'} · ` : ''}${n ? plantings(n) : 'not in the plan'}`, thumb: { cropId: c.id, color: eng.cropColor(c) }, go: () => goCrop(c.id), rank: -(n * 10 + vs) }));
    }
    // varieties, and their suppliers
    const suppliers = new Map();
    for (const v of plan.varieties || []) {
      if (!v || v.active === false || v.deleted || !v.name) continue;
      const c = eng.crop(v.cropId), beds = (inBeds.get(v.id) || new Set()).size, supplier = String(v.supplier || (v.source === 'Farm entry' ? '' : v.source) || '').trim();
      const where = beds ? `in ${num(beds)} ${beds === 1 ? 'bed' : 'beds'}` : 'not planted';
      out.push(thing('variety', v.id, v.name, [c ? c.name : '', supplier], { detail: [c ? c.name : '', supplier, where].filter(Boolean).join(' · '), thumb: { varietyId: v.id, cropId: v.cropId, color: c ? eng.cropColor(c) : '' }, go: () => goVariety(v.id), rank: -(byVariety.get(v.id) || 0) }));
      if (supplier) { const k = fold(supplier); if (!suppliers.has(k)) suppliers.set(k, { name: supplier, n: 0 }); suppliers.get(k).n++; }
    }
    for (const [k, s] of suppliers) out.push(thing('supplier', 'supplier:' + k, s.name, [], { detail: `${num(s.n)} variet${s.n === 1 ? 'y' : 'ies'} on Seeds`, thumb: { letter: s.name }, go: () => goSupplier(s.name), rank: -s.n }));
    // plantings: where and when lead the row (that is what tells one from another), what it is under them
    for (const p of plan.plantings) {
      const r = eng.calc(p), b = eng.bedOf(p.bedId);
      if (!r || !b) continue;
      const span = spanOf(eng, p, r), c = eng.crop(p.cropId), v = p.varietyId ? eng.variety(p.varietyId) : null, bench = benchOf(eng, b), stays = span.through === Infinity;
      const months = new Set(), a = span.from < lo ? lo : span.from, z = stays || span.through > hi ? hi : span.through;
      for (let d = new Date(a.getFullYear(), a.getMonth(), 1); d <= z; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) months.add(MONTHS[d.getMonth()]);
      const dated = d => (d.getFullYear() === year ? day(d) : `${day(d)}, ${d.getFullYear()}`);   // a day in another year says its year
      const when = stays ? (span.from <= lo ? 'Stays planted' : `From ${dated(span.from)} · stays planted`) : `${dated(span.from)} – ${dated(span.through)}`;
      out.push(thing('planting', p.id, App.cropLabel(p), [App.bedLabel(b), c ? c.name : '', v ? v.name : ''], { kinds: ['bed'], name: `${App.bedLabel(b)} · ${when}`, detail: App.cropLabel(p),
        months: [...months], thumb: { varietyId: p.varietyId || '', cropId: p.cropId, color: c ? eng.cropColor(c) : '' }, go: () => (bench ? goNursery(p) : goPlanting(p.id)), date: +span.from || 0, span,
        owner: [p.varietyId ? 'variety ' + p.varietyId : '', 'crop ' + p.cropId].join('|') }));
    }
    // active buyers of the open plan only: while Accounts (#713) is unavailable, each opens Weekly buyer demand
    for (const b of activeBuyers(plan)) {
      const detail = b.kind ? `${b.kind.charAt(0).toUpperCase() + b.kind.slice(1)} · Weekly buyer demand` : 'Weekly buyer demand';
      out.push(thing('buyer', 'buyer:' + b.id, b.name, [], {
        kinds: ['buyer', 'customer', 'account'],
        detail,
        thumb: { letter: b.name },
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
  const toMap = () => { if (App.state.view !== 'map') App.setView('map'); };
  function goGarden(id) {
    toMap();
    App.select(null);
    // after the Map has framed the farm on coming into view
    requestAnimationFrame(() => requestAnimationFrame(() => root.LRFMap.fitGarden(id, true)));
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
    const btn = document.querySelector('#swWrap .tk-pick');
    if (!btn) return;
    btn.focus({ preventScroll: true });
    btn.click();
  }
  function forecastAction(prefix) {
    if (App.state.view !== 'harvest') App.setView('harvest');
    else if (root.LRFHarvestView && root.LRFHarvestView.dirty) root.LRFHarvestView.render();
    return [...document.querySelectorAll('#hvWrap .hv-head-acts button')].find(b => b.textContent.trim().toLowerCase().startsWith(prefix)) || null;
  }
  function goForecastDialog(prefix) {
    const btn = forecastAction(prefix);
    if (!btn) return;
    btn.focus({ preventScroll: true });
    btn.click();
  }
  function selectBuyerDemand(buyer) {
    const raw = App.state.plan.lrfNext && App.state.plan.lrfNext.buyerDemand;
    const entries = Array.isArray(raw) ? raw : [];
    const key = fold(buyer.name).trim();
    const mine = entries.filter(x => (buyer.id && x.buyerId === buyer.id) || fold(x.buyer).trim() === key);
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
    goForecastDialog('buyer demand');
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
  function goMapPrint() {
    toMap();
    const btn = document.getElementById('crewPrintMap');
    if (btn && !btn.hidden) btn.focus({ preventScroll: true });
  }
  function goNurseryPrint(sel) {
    if (!root.LRFTraysView) return;
    root.LRFTraysView.open('week');
    const btn = document.querySelector('#trWrap ' + sel);
    if (btn && !btn.disabled) {
      btn.focus({ preventScroll: true });
      return;
    }
    const fallback = document.querySelector('#trWrap .nu-print button:not(:disabled)');
    if (fallback) fallback.focus({ preventScroll: true });
  }
  function goTasksPrint() {
    if (App.state.view !== 'sow') App.setView('sow');
    else if (root.LRFSowView && root.LRFSowView.dirty) root.LRFSowView.render();
    const btn = document.getElementById('wkPrint');
    if (btn) btn.focus({ preventScroll: true });
  }
  function goSeedStock() {
    const listBtn = document.querySelector('[data-sd-tab="list"]');
    if (listBtn && listBtn.getAttribute('aria-pressed') !== 'true') listBtn.click();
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
  function svg(paths) {
    const el = document.createElementNS(SVG, 'svg');
    el.setAttribute('viewBox', '0 0 16 16'); el.setAttribute('aria-hidden', 'true'); el.setAttribute('focusable', 'false');
    for (const d of paths) { const p = document.createElementNS(SVG, 'path'); p.setAttribute('d', d); el.append(p); }
    return el;
  }
  const lens = () => svg(['M6.75 2.5a4.25 4.25 0 1 0 0 8.5 4.25 4.25 0 0 0 0-8.5Z', 'M10 10l3.5 3.5']);
  const glyph = () => svg(['M3 8h9', 'M8.5 4.5 12 8l-3.5 3.5']);
  function thumbOf(t) {
    const o = t.thumb || {};
    let pic;
    if (o.cropId || o.varietyId) pic = root.LRFThumbs.el({ varietyId: o.varietyId || '', cropId: o.varietyId ? '' : o.cropId, color: o.color, label: t.detail || t.name, size: 40, cls: 'find-pic' });
    else pic = h('span.thumb.none.find-pic.find-tile' + (o.bed ? '.find-bed' : ''), { style: { '--thumb': '40px' } },
      o.glyph ? h('span.find-glyph', { 'aria-hidden': 'true' }, glyph()) : h('span', o.bed ? String(o.letter).slice(0, 4) : String(o.letter || t.name).trim().charAt(0).toUpperCase()));
    pic.dataset.hook = 'find-pic';
    return pic;
  }

  const Recognition = root.SpeechRecognition || root.webkitSpeechRecognition;
  let stopVoice = null;
  let walkAt = null;
  let voiceButton;
  function voiceAnswer(text) {
    if (!card.open || document.hidden) {
      stopVoice?.();
      return '';
    }
    if (/^(?:river[, ]+)?open (?:it|that)[.!]?$/i.test(text)) {
      if (!rows[0]?.walk && (rows.length !== 1 || rows[0].kind === 'river')) return 'Name one destination first.';
      go(0);
      return '';
    }
    box.value = text;
    opened = new Set();
    draw();
    if (rows[0]?.walk) {
      walkAt = rows[0].id;
      return rows[0].name + '. ' + rows[0].detail;
    }
    if (!rows.length) return none.textContent;
    if (rows[0].kind === 'river') return rows[0].name + '. ' + rows[0].detail;
    if (rows.length === 1) return rows[0].name + '. Say open it to go there.';
    return 'Several matches. Please be more specific.';
  }
  function toggleVoice() {
    if (stopVoice) return stopVoice();
    if (rows[0]?.walk) walkAt = rows[0].id;
    voiceButton.textContent = 'Stop';
    voiceButton.setAttribute('aria-pressed', 'true');
    box.placeholder = 'Listening…';
    status.textContent = 'Listening. Say a garden and bed number.';
    stopVoice = root.LRFRiverWalk.listen(Recognition, voiceAnswer, reason => {
      stopVoice = null;
      voiceButton.textContent = 'Talk';
      voiceButton.setAttribute('aria-pressed', 'false');
      box.placeholder = box.dataset.hint;
      if (reason && card.open) {
        status.textContent = reason;
        box.placeholder = reason;
      }
    });
  }
  function walkAnswer(q) {
    if (!viewOpen('map') || App.state.unreadable) return null;
    const spoken = stopVoice || /^(?:(?:hey )?river\b|(?:start )?(?:a |my |the )?(?:farm )?walk\b)/i.test(q.trim());
    if (!spoken && /\bbed\s+\w+/i.test(q)) return null;
    const eng = App.seenEngine();
    const sel = ['map', 'timeline'].includes(App.state.view) && App.state.sel;
    const anchor = sel?.type === 'planting' ? eng.planting(sel.id)?.bedId : sel?.type === 'bed' ? sel.id : null;
    return root.LRFRiverWalk.resolve(q, eng, walkAt || anchor, App.state.date);
  }
  function walkRows(bed) {
    if (!bed.id) return [];
    const items = [{ ...bed, kind: 'bed', word: 'Map', walk: true, go: () => goBed(bed.id) }];
    for (const command of ['Next bed', 'Previous bed']) {
      const step = root.LRFRiverWalk.resolve(command, App.seenEngine(), bed.id, App.state.date);
      if (!step.id) continue;
      items.push({
        kind: 'river', id: 'walk:' + step.id, name: command, detail: step.name, stay: true, word: 'Walk',
        go() {
          if (!viewOpen('map') || !App.seenEngine().bedOf(step.id)) return draw();
          stopVoice?.();
          walkAt = step.id;
          box.value = 'This bed';
          draw();
          box.select();
        }
      });
    }
    return items;
  }

  function make() {
    box = h('input.find-box', { type: 'text', role: 'combobox', autocomplete: 'off', spellcheck: false, 'aria-autocomplete': 'list', 'aria-expanded': 'false', 'aria-controls': 'findList',
      'aria-label': 'Find in the plan', placeholder: 'A bed, crop, variety, planting, month, garden or supplier', dataset: { hook: 'find-box' } });
    list = h('div.find-list', { id: 'findList', role: 'listbox', tabIndex: -1, 'aria-label': 'Found', dataset: { hook: 'find-list' } });
    none = h('p.find-none', { dataset: { hook: 'find-none' }, hidden: true });
    status = h('p.find-status', { role: 'status', 'aria-live': 'polite' });
    const esc = h('button.find-key', { type: 'button', tabIndex: -1, 'aria-label': 'Close Find', title: 'Close (Esc)', dataset: { hook: 'find-close' }, onclick: () => close(true) }, 'Esc');
    box.dataset.hint = box.placeholder;
    voiceButton = h('button.btn.find-talk', {
      type: 'button', hidden: true, 'aria-pressed': 'false', title: 'Listen on this device until Stop or silence',
      dataset: { hook: 'river-talk' }, onclick: toggleVoice
    }, 'Talk');
    root.LRFRiverWalk.supported(Recognition).then(ok => {
      voiceButton.hidden = !ok;
    });
    card = h('dialog.card.float.find', { 'aria-label': 'Find', dataset: { hook: 'find' } },
      h('div.find-head', h('span.find-lens', lens()), h('strong.find-river', 'River'), box, voiceButton, esc),
      list, none,
      h('div.find-foot', { 'aria-hidden': 'true' }, h('span', h('kbd', '↑'), h('kbd', '↓'), ' move'), h('span', h('kbd', '↵'), ' go'), h('span', h('kbd', 'Esc'), ' close'), h('span.find-try', 'Try “What do I need to do today?”')),
      status);
    box.addEventListener('input', () => {
      stopVoice?.();
      opened = new Set();
      draw();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stopVoice?.();
    });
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
    const live = new Map(destinations().map(t => [t.kind + ' ' + t.id, t]));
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
  // Only real, currently enabled destinations are offered. Full planner on a phone is
  // a deliberate choice, identified before the tap, just like the header control.
  const phone = () => document.body.classList.contains('phone');
  const here = id => String(id).startsWith('tasks:') ||
    ['view:sow', 'view:climate', 'view:water', 'action:record-harvest'].includes(id);
  const navGroup = (items, label = 'River · destinations') => ({ kind: 'action', label, items, more: 0 });
  let previous = null;
  function destinations() {
    const out = [...views(), ...actions()];
    function add(id, name, detail, go) {
      out.push(thing('action', id, name, [], { detail, go, thumb: { glyph: true } }));
    }
    const sow = root.LRFSowView;
    if (viewOpen('sow') && sow) {
      for (const [when, title, offset] of [['today', 'Today', 0], ['tomorrow', 'Tomorrow', 1], ['this-week', 'This week', 0], ['next-week', 'Next week', 7]]) {
        for (const [scope, label] of [['all', 'Tasks'], ['field', 'Field tasks'], ['nursery', 'Nursery tasks']]) {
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
    if (root.LRFFeaturesView && document.getElementById('featuresBtn')?.hidden === false) {
      add('action:features', 'Features', 'Parts of the planner available on this farm', () => root.LRFFeaturesView.open());
    }
    return out;
  }

  const home = ['tasks:today:all', 'tasks:tomorrow:field', 'tasks:today:nursery', 'action:record-harvest', 'view:water', 'view:climate'];
  function shortcuts(menu) {
    return home.map(id => menu.find(r => r.id === id)).filter(Boolean);
  }
  function navigation(q) {
    const menu = destinations();
    const { query, id, onMap, crop } = root.LRFRiverNav.request(q);
    if (!query && /^\s*(?:hey )?river[,:]?\s*$/i.test(q)) return [navGroup(shortcuts(menu))];
    const target = id === 'back' ? 'view:' + previous : id;
    if (target) {
      const route = menu.find(t => t.id === target);
      return route ? [navGroup([route])] : [];
    }
    // Use the same index, ranking and month rules as Find for named places and records.
    ensure();
    const indexed = viewOpen('harvest') ? index : index.filter(t => t.kind !== 'buyer');
    const standard = menu.filter(t => t.id.startsWith('view:') || t.id.startsWith('action:'));
    const things = [...standard, ...indexed];
    if (onMap) {
      const places = match(query, indexed.filter(t => ['planting', 'bed', 'garden'].includes(t.kind)));
      return grouped(places);
    }
    if (crop) return grouped(match(query, indexed.filter(t => t.kind === 'crop')));
    const hits = match(query, things);
    if (query !== q.trim()) {
      // A real name can start with "River", "Open" or another request word.
      const exact = indexed.filter(t => t.folded === fold(q).trim());
      if (exact.length) return grouped(match(q, things));
    }
    return grouped(hits);
  }
  function findDestination(query) {
    if (!App.state.ready || App.state.unreadable) return null;
    const bed = walkAnswer(query);
    if (bed) return bed.id ? [{ ...bed, kind: 'bed' }] : [];
    return navigation(query).flatMap(g => g.items);
  }

  // A local model may suggest one listed route for an unfamiliar question. A newer
  // keystroke, closed card or refreshed plan cancels it. Nothing navigates on arrival.
  let pending = null;
  function cancelSuggestion() {
    if (pending) pending.abort();
    pending = null;
  }
  function trySuggestion(q) {
    if (!root.LanguageModel || wordsOf(q).length < 3 || q.length > 300 || App.state.unreadable) return;
    const controller = new AbortController();
    pending = controller;
    const { signal } = controller;
    const timer = setTimeout(async () => {
      if (signal.aborted) return;
      const limit = setTimeout(() => controller.abort(), 8000);
      const id = await root.LRFRiverNav.suggest(root.LanguageModel, q, destinations(), signal);
      clearTimeout(limit);
      if (id && !signal.aborted && card?.open && box.value === q) draw(id);
    }, 450);
    signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
  }

  // River uses the current Seeds records. Fetch a bundled inventory before answering,
  // and never keep a proposed count in Find's recent items.
  const river = root.LRFRiver?.create(() => {
    if (!App.state.ready || App.state.unreadable || !viewOpen('seeds') || App.stockBlock()) return null;
    return { engine: App.state.engine, today: App.today(), inventory: App.inventoryNow() };
  }, findDestination);
  let reading = null;
  function riverGroup(q) {
    if (/^river[,:]?\s+seed stock[?.!]?$/i.test(q.trim())) return null;
    if (!river || !root.LRFSeeds || !viewOpen('seeds') || !/^river[,:]?\s+(?:stock|seed stock|how much|how many|count|i have|i counted)\b/i.test(q.trim())) return null;
    const request = root.LRFRiver.parse(q);
    const pending = !App.state.plan.seedInventory && App.state.inventoryRead !== 'ready';
    let answer;
    if (!request) {
      const packets = /\bpackets?\b/i.test(q);
      answer = [{
        name: packets ? 'How many seeds or grams are in each packet?' : 'Use a variety and a count in seeds or grams',
        detail: 'River stock Genovese · River count 14 g Genovese lot A7'
      }];
    } else if (pending && !App.state.unreadable && App.state.inventoryRead !== 'failed') {
      if (!reading) {
        reading = App.loadInventory().finally(() => {
          reading = null;
          if (card?.open && App.state.inventoryRead !== 'loading') draw();
        });
      }
      answer = [{ name: 'Reading seed inventory…', detail: 'Open Seeds to review' }];
    } else if (pending) {
      answer = root.LRFRiver.results({ status: 'unavailable' });
    } else {
      answer = root.LRFRiver.results(river.call(request.name, request.args));
    }
    const items = answer.map((a, i) => ({
      kind: 'river', id: 'river-' + i, name: a.name, detail: a.detail, word: a.lot ? 'Choose' : 'Seeds', stay: !!a.lot,
      go() {
        if (a.lot) {
          box.value = q.trim().replace(/[?.!]$/, '').replace(/\s+left$/i, '') + ' lot ' + a.lot;
          draw();
          box.focus();
          return;
        }
        if (!viewOpen('seeds')) return draw();
        close(false);
        if (phone()) root.LRFSowView.leavePhone();
        goSeedStock();
        if (a.varietyId && App.state.engine.variety(a.varietyId)) goVariety(a.varietyId);
        settle({ kind: 'action' });
      }
    }));
    return { kind: 'river', label: 'River · seed inventory', items, more: 0 };
  }
  function draw(suggestion) {
    cancelSuggestion();
    const t0 = performance.now(), q = box.value;
    const answer = riverGroup(q);
    const bed = !answer && q.trim() && walkAnswer(q);
    let groups;
    if (answer) {
      groups = [answer];
    } else if (bed) {
      const items = walkRows(bed);
      groups = items.length ? [navGroup(items, 'River · planned crops')] : [];
    } else if (suggestion) {
      const item = destinations().find(t => t.id === suggestion);
      groups = item ? [navGroup([item], 'River · suggested on this device')] : [];
    } else if (!q.trim() && phone()) {
      groups = [navGroup(shortcuts(destinations()), 'River · on this phone'), navGroup(views().filter(t => !here(t.id)), 'Full planner')];
    } else if (!q.trim()) {
      const picked = lately();
      groups = [...(picked.length ? [{ kind: 'recent', label: 'Recent', items: picked, more: 0 }] : []), { kind: 'view', label: 'Views', items: views(), more: 0 }];
    } else {
      groups = navigation(q);
      if (!groups.length && !root.LRFRiverNav.request(q).id) trySuggestion(q);
    }
    rows = [];
    const parts = [];
    groups.forEach((g, gi) => {
      const head = h('div.find-group-name', { id: 'findG' + gi, dataset: { hook: 'find-group-name' } }, g.label);
      const items = g.items.map(t => {
        const i = rows.push(t) - 1;
        const full = phone() && !here(t.id) && !t.stay;
        return h('div.row.find-row', { id: 'findO' + i, role: 'option', 'aria-selected': 'false', dataset: { hook: 'find-row', at: i, kind: t.kind, id: t.id } },
          thumbOf(t),
          h('span.find-text', h('span.row-name', { dataset: { hook: 'find-name' } }, t.name), h('span.row-detail', { dataset: { hook: 'find-detail' } }, t.detail)),
          h('span.row-word', { dataset: { hook: 'find-word' } }, full ? 'Full planner' : t.word));
      });
      let more = null;
      if (g.more) {   // the rest of a group: a row of its own, opened in place (review of #128: never "type more" where nothing more can be typed)
        const i = rows.push({ kind: 'more', id: g.kind, go: () => { opened.add(g.kind); const keep = at; draw(); hand(keep, true); } }) - 1;
        more = h('div.row.find-row.find-all', { id: 'findO' + i, role: 'option', 'aria-selected': 'false', dataset: { hook: 'find-all', at: i, kind: g.kind } },
          h('span.find-pic'), h('span.find-text', h('span.row-name', `${num(g.more)} more ${(g.more === 1 ? KINDS[ORDER[g.kind]][2] : g.label).toLowerCase()}`)), h('span.row-word', 'Show'));
      }
      parts.push(h('div.find-group', { role: 'group', 'aria-labelledby': 'findG' + gi, dataset: { hook: 'find-group', kind: g.kind } }, head, items, more));
    });
    list.replaceChildren(...parts);
    list.hidden = !rows.length;
    box.setAttribute('aria-expanded', String(!!rows.length));
    none.hidden = !!rows.length;
    none.textContent = rows.length ? '' : `Nothing in the plan matches “${q.trim()}”.`;
    if (bed?.message) none.textContent = bed.message;
    status.textContent = q.trim() ? (rows.length ? `${rows.length} found` : none.textContent) : '';
    at = -1;
    hand(rows.length ? 0 : -1, true);
    timing.last = performance.now() - t0;
  }
  /** The row in hand: marked, named to the box for a screen reader, and kept in sight. */
  function hand(i, scroll) {
    const was = at >= 0 && list.querySelector('#findO' + at);
    if (was) { was.setAttribute('aria-selected', 'false'); was.classList.remove('on'); }
    at = i;
    const el = at >= 0 && list.querySelector('#findO' + at);
    if (el) { el.setAttribute('aria-selected', 'true'); el.classList.add('on'); box.setAttribute('aria-activedescendant', el.id); if (scroll) el.scrollIntoView({ block: 'nearest' }); }
    else box.removeAttribute('aria-activedescendant');
  }
  function onKey(e) {
    if (e.key === 'Tab' && !voiceButton.hidden) {
      e.preventDefault();
      voiceButton.focus();
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!rows.length) return;
      const n = rows.length, step = e.key === 'ArrowDown' ? 1 : -1;
      hand(at < 0 ? (step > 0 ? 0 : n - 1) : (at + step + n) % n, true);
    } else if (e.key === 'Home' && rows.length && !box.value) { e.preventDefault(); hand(0, true); }
    else if (e.key === 'End' && rows.length && !box.value) { e.preventDefault(); hand(rows.length - 1, true); }
    else if (e.key === 'Enter') { e.preventDefault(); if (at >= 0) go(at); }
    else if (e.key === 'Tab') e.preventDefault();   // the keyboard stays in the box: the arrows move through the rows
  }
  /** Go to a row's thing. Remembered first among what was picked lately (in memory only). */
  function go(i) {
    const t = rows[i];
    if (!t) return;
    if (t.kind === 'more' || t.kind === 'river') { t.go(); return; }
    if (t.kind === 'view' || t.kind === 'action') {
      if (!destinations().some(row => row.id === t.id)) return draw();
    }
    if (t.walk && (!viewOpen('map') || !App.seenEngine().bedOf(t.id))) return draw();
    if (t.kind === 'buyer' && !viewOpen('harvest')) return draw();
    if (phone() && !here(t.id)) root.LRFSowView.leavePhone();
    recent = [t, ...recent.filter(x => !(x.kind === t.kind && x.id === t.id))].slice(0, RECENT);
    if (phone() && t.kind === 'view') {
      close(false);
      root.LRFSowView.openPage(t.id.slice(5));
      return;
    }
    close(false);
    t.go();
    settle(t);
  }
  /** After a jump the keyboard goes to what was opened (the card of what is picked). Where a planting is picked, a Backspace or
   *  Delete typed in the moment after (a slip of the typing just done) removes nothing; the moment ends after a second and a half,
   *  or at another key or the pointer. */
  const GUARD = 1500;   // the moment after a jump in which a Backspace or Delete is taken for a slip of the typing just done
  function settle(t) {
    const keepFocus = t && (t.kind === 'action' || t.kind === 'buyer');
    const held = document.querySelector('.lrf-card:not(.leaving)');
    if (!keepFocus && held && App.state.sel && ['map', 'timeline'].includes(App.state.view)) { if (!held.hasAttribute('tabindex')) held.tabIndex = -1; held.focus({ preventScroll: true }); }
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
  const able = () => App.state.ready && !document.querySelector('dialog[open]:not(.find)');
  /** Esc while Find is open closes Find and nothing under it (a card's calendar, a menu): heard before any other listener. */
  const escape = e => { if (e.key === 'Escape' && card && card.open) { e.preventDefault(); e.stopImmediatePropagation(); close(true); } };
  function fitKeyboard() {
    if (!card || !root.visualViewport) return;
    card.style.setProperty('--find-room', Math.max(120, root.visualViewport.height - 16) + 'px');
  }
  function open() {
    if (!able()) return false;
    if (card && card.open) { box.select(); return true; }
    const t0 = performance.now();
    if (!card) make();
    from = document.activeElement && document.activeElement !== document.body ? document.activeElement : null;
    box.value = '';
    opened = new Set();
    card.showModal();
    box.placeholder = phone() ? 'Where to?' : box.dataset.hint;
    fitKeyboard();
    root.visualViewport?.addEventListener('resize', fitKeyboard);
    root.addEventListener('keydown', escape, true);
    draw();   // the views and what was picked lately: no index is needed for them
    box.focus();
    const button = document.getElementById('findBtn');
    if (button) button.setAttribute('aria-expanded', 'true');
    timing.open = performance.now() - t0;
    if (!index) soon();
    return true;
  }
  /** Closed: by Esc or a press outside, the focus goes back where it was; by a result, it goes where the result took it. */
  function close(back) {
    if (!card || !card.open) return;
    stopVoice?.();
    walkAt = null;
    cancelSuggestion();
    card.close();
    root.visualViewport?.removeEventListener('resize', fitKeyboard);
    root.removeEventListener('keydown', escape, true);
    const button = document.getElementById('findBtn');
    if (button) button.setAttribute('aria-expanded', 'false');
    const to = from; from = null;
    if (back && to && document.contains(to) && typeof to.focus === 'function') to.focus({ preventScroll: true });
  }

  function init() {
    let last = App.state.view;
    App.on('view', () => {
      if (App.state.view !== last) previous = last;
      last = App.state.view;
    });
    const button = document.getElementById('findBtn');
    const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '');
    if (button) {
      button.replaceChildren(lens(), h('span.find-phone', 'River'));
      const label = () => button.setAttribute('aria-label', phone() ? 'River · Find' : 'Find');
      App.on('view', label);
      root.addEventListener('resize', label);
      label();
      button.title = `Find  ${mac ? '⌘K' : 'Ctrl K'}`;
      button.addEventListener('click', () => { if (card && card.open) close(true); else open(); });
    }
    document.addEventListener('keydown', e => {
      const typing = e.target && (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName || '') || e.target.isContentEditable);
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') { if (open()) e.preventDefault(); return; }
      // "/" where no box has the focus; on Seeds it stays the page's own, which puts the keyboard in its search box
      if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey && App.state.view !== 'seeds') { if (open()) e.preventDefault(); }
    });
    App.on('plan', () => {
      walkAt = null;
      stopVoice?.();
      index = null;
      if (card && card.open) draw();
      if (!index) soon();
    });
  }

  // Text and future voice clients can stage a request. Only a pick in the
  // current dialog can take the grower anywhere.
  function ask(text) {
    if (typeof text !== 'string' || !text.trim() || text.length > 300 || !open()) return false;
    stopVoice?.();
    box.value = text.trim();
    opened = new Set();
    draw();
    return true;
  }
  root.LRFFind = { init, ask, river, open, close, isOpen: () => !!(card && card.open), timing: () => ({ ...timing }), built: () => !!index, recent: () => recent.map(t => t.kind + ' ' + t.id) };
})(window);

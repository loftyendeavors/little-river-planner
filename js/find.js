/* Little River Farm Planner — Find: one card that finds anything in the plan and takes the grower there.
 *
 * Opened by Ctrl+K (⌘K), by "/" where no box has the focus, and by the round button in the header. Type, and the views, gardens,
 * beds, crops, varieties, plantings and suppliers that match stand in groups; ↑ and ↓ move, Enter goes, Esc closes and gives the
 * focus back to where it was. It only looks: it writes no field of the plan and adds no step to Undo. Each result is opened by a
 * function its own page already has (a view, a pick on the Map, the Assumptions list at a crop, Seeds at a variety).
 *
 * The index is built when Find first opens and dropped whenever the plan changes. What was picked lately is held in memory only.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, E = root.LRFEngine, UI = root.LRFUI;
  const { h, num, day } = UI;

  // ── words, folded: case and accents set aside; every typed word must start some word of the thing, in any order ──
  const fold = s => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const wordsOf = s => fold(s).split(/[^a-z0-9]+/).filter(Boolean);
  // a question typed whole still finds: among other words, these need not match anything (and count where they do)
  const PASS = new Set(['where', 'which', 'what', 'is', 'are', 'the', 'a', 'an', 'in', 'on', 'of', 'at', 'to', 'have', 'has', 'with', 'take', 'me', 'show', 'find', 'go', 'my', 'and']);
  const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
  // the kinds in the order a tie between groups is settled in; a variety stands above its plantings
  const KINDS = [
    ['view', 'Views', 'View'], ['garden', 'Gardens', 'Garden'], ['bed', 'Beds', 'Bed'], ['crop', 'Crops', 'Crop'],
    ['variety', 'Varieties', 'Variety'], ['planting', 'Plantings', 'Planting'], ['supplier', 'Suppliers', 'Supplier']
  ];
  const ORDER = Object.fromEntries(KINDS.map((k, i) => [k[0], i]));
  const SHOWN = { view: 6, garden: 4, bed: 6, crop: 4, variety: 6, planting: 8, supplier: 3 };   // a group's first rows; the rest are counted
  const RECENT = 5;

  let index = null;     // [{ kind, id, name, detail, word, nameWords, words, months, thumb, go }]
  let card = null, box = null, list = null, none = null, status = null;
  let rows = [], at = -1, from = null, recent = [], timing = { open: 0, last: 0 };

  // ── the index ──
  const VIEWS = [['map'], ['timeline'], ['succession'], ['harvest'], ['sow'], ['trays'], ['water'], ['seeds'], ['assume']];
  /** The views as the header names them, Water only while its tab is shown; and Openings, which is a list over the Timeline. */
  function views() {
    const out = [];
    for (const [id] of VIEWS) {
      const tab = document.querySelector(`[data-view-btn="${id}"]`);
      if (!tab || tab.hidden) continue;
      out.push(thing('view', 'view:' + id, tab.textContent.trim(), tab.title || '', { go: () => App.setView(id) }));
    }
    if (root.LRFOpenings) out.push(thing('view', 'view:openings', 'Openings', 'Every open stretch of bed where something on your crop list fits', { go: () => { if (App.state.view !== 'timeline') App.setView('timeline'); root.LRFOpenings.open({ cropId: '' }); } }));
    return out;
  }
  function thing(kind, id, name, detail, more) {
    const words = more.words || [];
    // a planting's dates are not words to match: "14" is Bed 14, not the 14th of a month (its months are matched apart)
    const said = more.dates ? '' : detail;
    return { kind, id, name, detail, word: more.word || KINDS[ORDER[kind]][2], nameWords: [...wordsOf(name), ...(more.named || []).flatMap(wordsOf)], words: [...new Set([...wordsOf(said), ...words.flatMap(wordsOf)])], months: more.months || null, folded: fold(name).trim(), thumb: more.thumb || null, go: more.go, rank: more.rank || 0, date: more.date || 0 };
  }
  /** The last day a planting is in its bed, as its bar on the Timeline ends. */
  const lastDay = (p, r) => (r.actualClear && E.validDate(r.actualClear) ? r.actualClear : r.last);
  function build() {
    const t0 = performance.now(), eng = App.state.engine, plan = App.state.plan, out = [];
    const used = new Map(), inBeds = new Map(), byVariety = new Map();
    for (const p of plan.plantings) {
      used.set(p.cropId, (used.get(p.cropId) || 0) + 1);
      if (p.varietyId) { byVariety.set(p.varietyId, (byVariety.get(p.varietyId) || 0) + 1); if (!inBeds.has(p.varietyId)) inBeds.set(p.varietyId, new Set()); inBeds.get(p.varietyId).add(p.bedId); }
    }
    const bedCount = new Map(), gardenBeds = new Map();
    for (const p of plan.plantings) bedCount.set(p.bedId, (bedCount.get(p.bedId) || 0) + 1);
    const plantings = n => `${num(n)} planting${n === 1 ? '' : 's'}`;
    // gardens and beds
    for (const b of plan.beds) { const g = eng.gardenOf(b); if (g) gardenBeds.set(g.id, (gardenBeds.get(g.id) || 0) + 1); }
    for (const g of plan.gardens || []) {
      const n = gardenBeds.get(g.id) || 0;
      if (!n) continue;
      const planted = plan.beds.reduce((s, b) => s + (b.gardenId === g.id ? bedCount.get(b.id) || 0 : 0), 0);
      out.push(thing('garden', g.id, g.name, `${num(n)} ${n === 1 ? 'space' : 'spaces'} · ${plantings(planted)}`, { thumb: { letter: g.name }, go: () => goGarden(g.id) }));
    }
    for (const b of plan.beds) {
      const g = eng.gardenOf(b);
      if (!g) continue;
      const kind = { bed: 'Bed', tower: 'Tower', bench: 'Bench', containers: 'Containers' }[eng.spaceKind(b)] || 'Bed', n = bedCount.get(b.id) || 0;
      const size = eng.isSoilBed(b) ? `${num(b.w, 2)} × ${num(b.l, 2)} ft` : `${num(eng.capOf(b))} ${eng.capUnit(b)}`;
      out.push(thing('bed', b.id, App.bedLabel(b), `${size} · ${n ? plantings(n) : 'nothing planted'}`, { word: kind, named: [kind], words: ['bed', g.name], thumb: { letter: String(b.bed), bed: true }, go: () => goBed(b.id), rank: -n }));
    }
    // crops: those in the plan or with varieties first; the rest of the library after
    for (const c of eng.crops()) {
      const vs = eng.varietiesOf(c.id).length, n = used.get(c.id) || 0;
      out.push(thing('crop', c.id, c.name, `${vs ? `${num(vs)} variet${vs === 1 ? 'y' : 'ies'} · ` : ''}${n ? plantings(n) : 'not in the plan'}`, { thumb: { cropId: c.id, color: eng.cropColor(c) }, go: () => goCrop(c.id), rank: -(n * 10 + vs) }));
    }
    // varieties, and their suppliers
    const suppliers = new Map();
    for (const v of plan.varieties || []) {
      if (!v || v.active === false || v.deleted || !v.name) continue;
      const c = eng.crop(v.cropId), beds = (inBeds.get(v.id) || new Set()).size, supplier = String(v.supplier || (v.source === 'Farm entry' ? '' : v.source) || '').trim();
      const where = beds ? `in ${num(beds)} ${beds === 1 ? 'bed' : 'beds'}` : 'not planted';
      out.push(thing('variety', v.id, v.name, [c ? c.name : '', supplier, where].filter(Boolean).join(' · '), { words: [c ? c.name : ''], thumb: { varietyId: v.id, cropId: v.cropId, color: c ? eng.cropColor(c) : '' }, go: () => goVariety(v.id), rank: -(byVariety.get(v.id) || 0) }));
      if (supplier) { const k = fold(supplier); if (!suppliers.has(k)) suppliers.set(k, { name: supplier, n: 0 }); suppliers.get(k).n++; }
    }
    for (const [k, s] of suppliers) out.push(thing('supplier', 'supplier:' + k, s.name, `${num(s.n)} variet${s.n === 1 ? 'y' : 'ies'} on Seeds`, { thumb: { letter: s.name }, go: () => goSupplier(s.name), rank: -s.n }));
    // plantings: what, where, when
    for (const p of plan.plantings) {
      const r = eng.calc(p), b = eng.bedOf(p.bedId);
      if (!r || !b) continue;
      const end = lastDay(p, r), c = eng.crop(p.cropId), v = p.varietyId ? eng.variety(p.varietyId) : null;
      const months = new Set();
      if (E.validDate(r.field) && E.validDate(end)) for (let d = new Date(r.field.getFullYear(), r.field.getMonth(), 1), i = 0; d <= end && i < 24; d = new Date(d.getFullYear(), d.getMonth() + 1, 1), i++) months.add(MONTHS[d.getMonth()]);
      const when = E.validDate(end) && end.getFullYear() < 3000 ? UI.span(r.field, end) : `from ${day(r.field)}`;
      out.push(thing('planting', p.id, App.cropLabel(p), `${App.bedLabel(b)} · ${when}`, { words: [c ? c.name : '', v ? v.name : '', App.bedLabel(b), 'bed'], dates: true, months: [...months], thumb: { varietyId: p.varietyId || '', cropId: p.cropId, color: c ? eng.cropColor(c) : '' }, go: () => goPlanting(p.id), date: +r.field || 0 }));
    }
    timing.built = performance.now() - t0;
    return out;
  }

  // ── matching and ranking ──
  /** One typed word against one thing: 4 the whole of a word of its name, 3 the start of one, 2 the whole of a word of its detail,
   *  1 the start of one (a single letter starts a word of the name only); 0 no match. A plural forgives ("carrots" finds carrot,
   *  "strawberries" strawberry, Codex on #128); a month (three letters or more) finds a planting
   *  in the ground that month. */
  function score(t, word) {
    const forms = word.length > 3 && /s$/.test(word) ? [word, word.replace(/ies$/, 'y'), word.replace(/es$/, ''), word.slice(0, -1)] : [word];
    let best = 0;
    for (const f of forms) {
      for (const w of t.nameWords) { if (w === f) return 4; if (w.startsWith(f)) best = Math.max(best, 3); }
      if (best < 2 && f.length > 1) for (const w of t.words) { if (w === f) { best = 2; break; } if (w.startsWith(f)) best = Math.max(best, 1); }
      if (!best && t.months && f.length >= 3) for (const m of t.months) if (m.startsWith(f)) { best = 1; break; }
    }
    return best;
  }
  function match(query) {
    const words = wordsOf(query), loose = words.length > 1 && words.some(w => !PASS.has(w));
    if (!words.length) return [];
    const whole = fold(query).trim(), out = [];
    for (const t of [...views(), ...index]) {
      let s = 0;
      for (const w of words) { const x = score(t, w); if (!x && !(loose && PASS.has(w))) { s = -1; break; } s += x; }
      if (s < 0) continue;
      if (t.folded === whole) s += 100; else if (t.folded.startsWith(whole)) s += 50;
      out.push({ t, s });
    }
    return out;
  }
  /** The groups: each kind's rows best first (then the plan's own order: most used, earliest), groups by their best row. */
  function grouped(hits) {
    const by = new Map();
    for (const x of hits) { if (!by.has(x.t.kind)) by.set(x.t.kind, []); by.get(x.t.kind).push(x); }
    const groups = [...by.entries()].map(([kind, xs]) => {
      xs.sort((a, b) => b.s - a.s || a.t.rank - b.t.rank || a.t.date - b.t.date || a.t.name.localeCompare(b.t.name));
      return { kind, label: KINDS[ORDER[kind]][1], items: xs.slice(0, SHOWN[kind]).map(x => x.t), more: Math.max(0, xs.length - SHOWN[kind]), best: xs[0].s };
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
  /** A day the planting is in the ground: the day in hand if it is, else its first day in the bed, else the middle of its time there. */
  function dayIn(p) {
    const eng = App.state.engine, r = eng.calc(p);
    if (!r) return null;
    const there = d => eng.cropsAt(p.bedId, d).some(r => r.planting.id === p.id);
    if (there(App.state.date)) return App.state.date;
    const end = lastDay(p, r), mid = E.validDate(end) && end.getFullYear() < 3000 ? E.addDays(r.field, Math.floor(E.dayDiff(end, r.field) / 2)) : r.field;
    for (const d of [r.field, mid, end]) if (E.validDate(d) && there(d)) return d;
    return r.field;
  }
  function goPlanting(id) {
    const p = App.state.engine.planting(id);
    if (!p) return;
    toMap();
    const d = dayIn(p);
    if (d && E.dayDiff(d, App.state.date) !== 0) App.setDate(d);
    App.select({ type: 'planting', id });
  }
  function goCrop(id) {
    if (App.state.view !== 'assume') App.setView('assume');
    root.LRFAssume.setMode('harvest', 'list', id);
  }
  function goVariety(id) { root.LRFSeeds.showFound({ varietyId: id }); if (App.state.view !== 'seeds') App.setView('seeds'); }
  function goSupplier(name) { root.LRFSeeds.showFound({ query: name }); if (App.state.view !== 'seeds') App.setView('seeds'); }

  // ── the card ──
  function thumbOf(t) {
    const pic = picOf(t);
    pic.dataset.hook = 'find-pic';
    return pic;
  }
  function picOf(t) {
    const o = t.thumb || {};
    if (o.cropId || o.varietyId) return root.LRFThumbs.el({ varietyId: o.varietyId || '', cropId: o.varietyId ? '' : o.cropId, color: o.color, label: t.name, size: 40, cls: 'find-pic' });
    const mark = t.kind === 'view' ? h('span.find-glyph', { 'aria-hidden': 'true' }, glyph()) : h('span', String(o.bed ? o.letter : (o.letter || t.name).trim().charAt(0).toUpperCase()).slice(0, 4));
    return h('span.thumb.none.find-pic.find-tile' + (o.bed ? '.find-bed' : ''), { style: { '--thumb': '40px' } }, mark);
  }
  const SVG = 'http://www.w3.org/2000/svg';
  function svg(paths) {
    const el = document.createElementNS(SVG, 'svg');
    el.setAttribute('viewBox', '0 0 16 16'); el.setAttribute('aria-hidden', 'true'); el.setAttribute('focusable', 'false');
    for (const d of paths) { const p = document.createElementNS(SVG, 'path'); p.setAttribute('d', d); el.append(p); }
    return el;
  }
  const lens = () => svg(['M6.75 2.5a4.25 4.25 0 1 0 0 8.5 4.25 4.25 0 0 0 0-8.5Z', 'M10 10l3.5 3.5']);
  const glyph = () => svg(['M3 8h9', 'M8.5 4.5 12 8l-3.5 3.5']);

  function make() {
    box = h('input.find-box', { type: 'text', role: 'combobox', autocomplete: 'off', spellcheck: false, 'aria-autocomplete': 'list', 'aria-expanded': 'true', 'aria-controls': 'findList',
      'aria-label': 'Find in the plan', placeholder: 'Find a bed, crop, variety, planting or view', dataset: { hook: 'find-box' } });
    list = h('div.find-list', { id: 'findList', role: 'listbox', 'aria-label': 'Found', dataset: { hook: 'find-list' } });
    none = h('p.find-none', { dataset: { hook: 'find-none' }, hidden: true });
    status = h('p.find-status', { role: 'status', 'aria-live': 'polite' });
    card = h('dialog.card.float.find', { 'aria-label': 'Find', dataset: { hook: 'find' } },
      h('div.find-head', h('span.find-lens', lens()), box, h('kbd.find-key', { 'aria-hidden': 'true' }, 'Esc')),
      list, none,
      h('div.find-foot', { 'aria-hidden': 'true' }, h('span', h('kbd', '↑'), h('kbd', '↓'), ' move'), h('span', h('kbd', '↵'), ' go'), h('span', h('kbd', 'Esc'), ' close')),
      status);
    box.addEventListener('input', () => draw());
    box.addEventListener('keydown', onKey);
    card.addEventListener('cancel', e => { e.preventDefault(); close(true); });
    // a press outside the card (on its backdrop) closes it, as Esc does
    card.addEventListener('pointerdown', e => { if (e.target === card) { const r = card.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close(true); } });
    list.addEventListener('pointerdown', e => e.preventDefault());   // the box keeps the keyboard
    list.addEventListener('click', e => { const el = e.target.closest('[role="option"]'); if (el) go(+el.dataset.at); });
    list.addEventListener('pointermove', e => { const el = e.target.closest('[role="option"]'); if (el && +el.dataset.at !== at) hand(+el.dataset.at, false); });
    document.body.append(card);
  }

  function draw() {
    const t0 = performance.now(), q = box.value;
    let groups;
    if (!q.trim()) {
      const known = new Map([...views(), ...index].map(t => [t.kind + ' ' + t.id, t]));
      const lately = recent.map(k => known.get(k)).filter(Boolean);
      groups = [...(lately.length ? [{ kind: 'recent', label: 'Recent', items: lately, more: 0 }] : []), { kind: 'view', label: 'Views', items: views(), more: 0 }];
    } else groups = grouped(match(q));
    rows = [];
    const parts = [];
    groups.forEach((g, gi) => {
      const head = h('div.find-group-name', { id: 'findG' + gi, dataset: { hook: 'find-group-name' } }, g.label);
      const items = g.items.map(t => {
        const i = rows.push(t) - 1;
        return h('div.row.find-row', { id: 'findO' + i, role: 'option', 'aria-selected': 'false', dataset: { hook: 'find-row', at: i, kind: t.kind, id: t.id } },
          thumbOf(t),
          h('span.find-text', h('span.row-name', { dataset: { hook: 'find-name' } }, t.name), h('span.row-detail', { dataset: { hook: 'find-detail' } }, t.detail)),
          h('span.row-word', { dataset: { hook: 'find-word' } }, t.word));
      });
      const more = g.more ? h('p.find-more', { dataset: { hook: 'find-more' } }, `${num(g.more)} more ${(g.more === 1 ? KINDS[ORDER[g.kind]][2] : g.label).toLowerCase()}: type more to narrow`) : null;
      parts.push(h('div.find-group', { role: 'group', 'aria-labelledby': 'findG' + gi, dataset: { hook: 'find-group', kind: g.kind } }, head, items, more));
    });
    list.replaceChildren(...parts);
    list.hidden = !rows.length;
    none.hidden = !!rows.length;
    none.textContent = rows.length ? '' : `Nothing in the plan matches “${q.trim()}”.`;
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
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!rows.length) return;
      const n = rows.length, step = e.key === 'ArrowDown' ? 1 : -1;
      hand(at < 0 ? (step > 0 ? 0 : n - 1) : (at + step + n) % n, true);
    } else if (e.key === 'Home' && rows.length && !box.value) { e.preventDefault(); hand(0, true); }
    else if (e.key === 'End' && rows.length && !box.value) { e.preventDefault(); hand(rows.length - 1, true); }
    else if (e.key === 'Enter') { e.preventDefault(); if (at >= 0) go(at); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); }
  }
  /** Go to a row's thing. Remembered first among what was picked lately (in memory only). */
  function go(i) {
    const t = rows[i];
    if (!t) return;
    const key = t.kind + ' ' + t.id;
    recent = [key, ...recent.filter(k => k !== key)].slice(0, RECENT);
    close(false);
    t.go();
  }

  // ── open and close ──
  const able = () => App.state.ready && !document.body.classList.contains('phone') && !document.querySelector('dialog[open]:not(.find)');
  function open() {
    if (!able()) return false;
    if (card && card.open) { box.select(); return true; }
    const t0 = performance.now();
    if (!card) make();
    if (!index) index = build();
    from = document.activeElement && document.activeElement !== document.body ? document.activeElement : null;
    box.value = '';
    card.showModal();
    draw();
    box.focus();
    const button = document.getElementById('findBtn');
    if (button) button.setAttribute('aria-expanded', 'true');
    timing.open = performance.now() - t0;
    return true;
  }
  /** Closed: by Esc or a press outside, the focus goes back where it was; by a result, it stays where the result took it. */
  function close(back) {
    if (!card || !card.open) return;
    card.close();
    const button = document.getElementById('findBtn');
    if (button) button.setAttribute('aria-expanded', 'false');
    const to = from; from = null;
    if (back && to && document.contains(to) && typeof to.focus === 'function') to.focus({ preventScroll: true });
  }

  function init() {
    const button = document.getElementById('findBtn');
    const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '');
    if (button) {
      button.replaceChildren(lens());
      button.title = `Find  ${mac ? '⌘K' : 'Ctrl K'}`;
      button.addEventListener('click', () => { if (card && card.open) close(true); else open(); });
    }
    document.addEventListener('keydown', e => {
      const typing = e.target && (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName || '') || e.target.isContentEditable);
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') { if (open()) e.preventDefault(); return; }
      // "/" where no box has the focus; on Seeds it stays the page's own, which puts the keyboard in its search box
      if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey && App.state.view !== 'seeds') { if (open()) e.preventDefault(); }
    });
    App.on('plan', () => { index = null; if (card && card.open) { index = build(); draw(); } });
  }

  root.LRFFind = { init, open, close, isOpen: () => !!(card && card.open), timing: () => ({ ...timing }), recent: () => recent.slice() };
})(window);

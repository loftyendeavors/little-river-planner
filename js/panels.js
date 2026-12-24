/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — the crop library (left) and the inspector (right). */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, SL = root.LRFSeedLib;
  /** "Grown for", its two words, for the "?" beside it in a planting's panel and in Edit layout: each term in bold, then its meaning. */
  const USE_WORDS = [['Commercial', 'Counted in revenue and in the list you send.'], ['Personal use', 'Grown and picked like any other planting, but left out of revenue and out of the list you send.']];
  const { h, clear, add, day, span, num, toast } = UI;
  const $ = UI.$;

  // ════════════════════════════ crop library ════════════════════════════
  const lib = { query: '', scope: 'mine', open: new Set() };

  function cropMeta(c) {
    if (c.micro) return `Living tray · ${c.dtm} d`;
    return [c.method === 'TP' ? `Transplant${c.gh ? ' ' + num(c.gh, 1) + ' wk' : ''}` : 'Direct sow', `${c.dtm} d`].join(' · ');
  }
  /** Is this crop one of the farm's own: planted this season, or kept with varieties? */
  function isMine(c, used, varieties, list) {
    const added = list.added || [], removed = list.removed || [];
    return used.has(c.id) || ((varieties.length > 0 || added.includes(c.id)) && !removed.includes(c.id));
  }
  const SHOWN_IN = ['map', 'timeline'];
  let libStale = false;
  const libFolded = () => document.body.hasAttribute('data-lib-shut') && !App.state.armed && !document.body.dataset.layout && !document.body.classList.contains('phone');
  function renderLibrary() {
    if (!App.state.ready) return;
    if (!SHOWN_IN.includes(App.state.view) || libFolded()) {
      libStale = true;
      return;
    }
    libStale = false;
    // the third side of the switch: the plantings that wait for a bed, drawn by the series tool that made them
    if (lib.scope === 'wait' && root.LRFSeries) { root.LRFSeries.fillWaiting(clear($('libList')), lib.query); $('libHint').textContent = 'Drag one onto a bed or a row. It keeps its date.'; $('libDone').hidden = !App.state.armed; return; }
    const eng = App.state.engine, plan = App.state.plan, host = clear($('libList')), q = lib.query.trim().toLowerCase();
    const used = new Map();
    for (const p of plan.plantings) used.set(p.cropId, (used.get(p.cropId) || 0) + 1);
    const list = plan.settings.cropTypeList || {}, crops = eng.crops();
    let shown = 0;
    for (const c of crops) {
      const varieties = eng.varietiesOf(c.id), mine = isMine(c, used, varieties, list);
      if (lib.scope === 'mine' && !mine && !q) continue;
      const nameHit = !q || String(c.name).toLowerCase().includes(q) || String(c.family || '').toLowerCase().includes(q);
      const varietyHits = q ? varieties.filter(v => String(v.name).toLowerCase().includes(q)) : varieties;
      if (!nameHit && !varietyHits.length) continue;
      shown++;
      const open = lib.open.has(c.id) || (q && !nameHit), color = eng.cropColor(c), armed = App.state.armed, n = used.get(c.id) || 0;
      const cropArmed = armed && armed.cropId === c.id && !armed.varietyId;
      // One line per crop. How it is grown shows on hover and when the crop is opened.
      const row = h('div.lib-crop' + (open ? '.open' : ''),
        h('div.lib-row' + (cropArmed ? '.armed' : ''), { dataset: { crop: c.id }, title: `${c.name} · ${cropMeta(c)}${c.inRow && c.rowSp ? ` · ${num(c.inRow, 1)} in apart in rows ${num(c.rowSp, 1)} in apart` : ''}\nDrag onto a bed, or click it and then a bed.` },
          h('button.lib-pick', { type: 'button', 'aria-pressed': String(!!cropArmed), 'aria-label': c.name },
            root.LRFThumbs.el({ cropId: c.id, color, label: c.name, size: 24, cls: 'key' }),
            h('b.lib-name', c.name),
            n ? h('span.lib-count', { title: `${n} planting${n === 1 ? '' : 's'} in this plan` }, n) : null),
          canSeries(eng, c) ? h('button.lib-series', { type: 'button', title: `Plan a succession of ${String(c.name).toLowerCase()}: every so many days, or to an amount a week`, 'aria-label': `Plan a succession of ${c.name}`, dataset: { succession: c.id, hook: 'lib-succession' } }, 'succession') : null,
          varieties.length ? h('button.lib-more', { type: 'button', 'aria-expanded': String(!!open), title: `${varieties.length} variet${varieties.length === 1 ? 'y' : 'ies'}`, 'aria-label': `${open ? 'Hide' : 'Show'} ${varieties.length} varieties of ${c.name}`, dataset: { toggle: c.id } }, open ? '▾' : '▸') : h('span.lib-more')));
      if (open) {
        const box = h('div.lib-vars', h('p.lib-meta', cropMeta(c)));
        for (const v of (nameHit ? varieties : varietyHits)) {
          const on = armed && armed.varietyId === v.id;
          box.append(h('div.lib-row.lib-var' + (on ? '.armed' : ''), { dataset: { crop: c.id, variety: v.id }, title: `${v.name}${v.catalogDtm ? ` · ${v.catalogDtm} days printed${v.catalogMaturityBasis && v.catalogMaturityBasis !== 'unspecified' ? ' from ' + ({ seed: 'sowing', direct: 'direct sowing', transplant: 'transplanting' }[v.catalogMaturityBasis] || v.catalogMaturityBasis) : ''}` : ''}` },
            h('button.lib-pick', { type: 'button', 'aria-pressed': String(!!on), 'aria-label': v.name },
              root.LRFThumbs.el({ varietyId: v.id, color, label: v.name, size: 22 }),
              h('span.lib-name', v.name),
              v.catalogDtm ? h('span.lib-count', `${v.catalogDtm} d`) : null)));
        }
        row.append(box);
      }
      host.append(row);
    }
    if (!shown && !q && lib.scope === 'mine') host.append(h('p.empty', 'No crops in your plan yet. See ', h('button.link', { type: 'button', dataset: { hook: 'lib-to-all' }, onclick: () => setScope('all') }, 'All crops'), ' to add one.'));
    else if (!shown) host.append(h('p.empty', q ? `No crop or variety matches “${lib.query}”.` : 'No crops yet.'));
    // While a crop is carried, Done at the foot puts it down (L3); Esc still does
    $('libHint').textContent = App.state.armed ? (App.state.view === 'timeline' ? 'Click where it fits, or on any row at a date.' : 'Click a bed to plant it. Shift-click to plant more.') : 'Drag a crop onto a bed. Or click it, then a bed.';
    $('libDone').hidden = !App.state.armed;
  }
  /**
   * On the Map, a crop carried from the library is named at the foot of the map, where the pointer is, with Done: until it is
   * planted or put down a click on a bed plants it instead of picking the bed, and the pointer is a cross (the grower, Dec 3).
   * It stands above the mixing pill when a bed is being mixed as well.
   */
  let handPill = null, handStates = null, handOpen = false, handPaint = 0, handDate = 0;
  /** Every bed's own answer for the carried crop on the map's day (LRFDrag.survey); soil beds that take it whole or in part are counted and listed. */
  function handFits(carried) {
    const eng = App.state.engine, rows = root.LRFDrag.survey(carried, App.state.date), fits = [];
    for (const { bed, res } of rows) {
      const b = eng.bedOf(bed.id);
      if (!b || !eng.isSoilBed(b) || (res.state !== 'ok' && res.state !== 'partial')) continue;
      fits.push({ id: b.id, whole: res.state === 'ok', label: App.bedLabel(b), size: res.state === 'ok' ? 'whole bed' : `${UI.num(res.r.physicalLength, 1)} ${eng.capUnit(b)}` });
    }
    return { states: new Map(rows.map(x => [x.bed.id, x.res.state])), fits: fits.filter(f => f.whole).concat(fits.filter(f => !f.whole)) };
  }
  const fitSaid = fits => {
    const whole = fits.filter(f => f.whole).length, part = fits.length - whole;
    if (!fits.length) return 'No bed has room for it on this day';
    return `${whole ? `${whole} whole bed${whole === 1 ? '' : 's'} fit` : 'No whole bed fits'}${part ? ` · ${part} ${part === 1 ? 'has' : 'have'} partial room` : ''}`;
  };
  /** The beds the carried crop fits, marked on the map; drawn a frame later so that a map redrawn by the same change does not wipe the marks. */
  function paintHand() {
    handPaint = 0;
    if (!handStates || !handPill || handPill.hidden || root.LRFDrag.active()) return;
    root.LRFMap.showDrop(handStates, null);
  }
  function clearHand() {
    clearTimeout(handDate);
    if (!handStates) return;
    handStates = null;
    if (!root.LRFDrag.active()) root.LRFMap.showDrop(null);
  }
  function closeHandList(focus) {
    handOpen = false;
    if (!handPill) return;
    const list = handPill.querySelector('.hand-list'), toggle = handPill.querySelector('.hand-beds');
    if (list) list.remove();
    if (toggle) { toggle.setAttribute('aria-expanded', 'false'); if (focus) toggle.focus(); }
  }
  /** Choosing a bed in the list is a click on that bed (Shift keeps the crop carried). */
  function chooseHandBed(id, keep) {
    closeHandList(false);
    if (App.state.armed) App.place(App.state.armed, id, App.state.date, { putDown: !keep });
  }
  function openHandList(fits) {
    handOpen = true;
    const toggle = handPill.querySelector('.hand-beds'), opts = () => [...handPill.querySelectorAll('.hand-opt')];
    toggle.setAttribute('aria-expanded', 'true');
    const list = h('div.hand-list', { role: 'group', 'aria-label': 'Beds that fit', dataset: { hook: 'hand-list' },
      onmousedown: e => e.preventDefault(), // keep focus in the pill so Safari's blur never closes the list before the click lands
      onkeydown: e => {
        const at = opts().indexOf(document.activeElement);
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeHandList(true); }
        else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const all = opts(); all[(at + (e.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length].focus(); }
      } },
      ...fits.map(f => h('button.hand-opt', { type: 'button', dataset: { hook: 'hand-opt', bed: f.id }, onclick: e => chooseHandBed(f.id, e.shiftKey) }, `${f.label} — ${f.size}`)));
    handPill.append(list);
    const first = opts()[0];
    if (first) first.focus();
  }
  function drawHand() {
    const carried = App.state.ready && App.state.armed, on = !!carried && App.state.view === 'map' && !document.body.dataset.layout && !!$('mapView');
    if (!on) { clearHand(); if (handPill) handPill.hidden = true; handOpen = false; return; }
    if (!handPill) {
      handPill = h('div.le-pill.hand-pill', { id: 'handPill', dataset: { hook: 'hand-pill' } });
      handPill.addEventListener('focusout', e => { if (handOpen && !handPill.contains(e.relatedTarget)) closeHandList(false); });
      $('mapView').append(handPill);
    }
    handPill.hidden = false;
    const m = App.mixing && App.mixing();   // read from the plan, not from the mixing pill, which may be drawn after this
    handPill.classList.toggle('over', !!(m && App.state.engine.bedOf(m.bedId)));
    const { states, fits } = handFits(carried);
    handStates = states; handOpen = false;
    cancelAnimationFrame(handPaint); handPaint = requestAnimationFrame(paintHand);
    const toggle = h('button.btn.hand-beds', { type: 'button', hidden: !fits.length, 'aria-haspopup': 'true', 'aria-expanded': 'false', dataset: { hook: 'hand-beds' }, title: 'The beds it fits, to choose from a list',
      onclick: () => { if (handOpen) closeHandList(true); else openHandList(fits); } }, `Beds (${fits.length})`);
    clear(handPill).append(h('b', 'Planting'), h('span', `${App.cropLabel(carried)} · click a bed · Shift-click to plant more`),
      h('span.hand-fit', { dataset: { hook: 'hand-fit' } }, fitSaid(fits)), toggle,
      h('button.btn.primary', { type: 'button', dataset: { hook: 'hand-done' }, title: 'Put it down: a click picks a bed again (Esc)', onclick: () => App.arm(null) }, 'Done'));
    placePills();
  }
  /** After a crop is picked from the library by key, focus goes to the list of beds that fit it, so the keys can carry on from there. */
  function focusHandList() {
    const toggle = handPill && !handPill.hidden && handPill.querySelector('.hand-beds');
    if (toggle && !toggle.hidden) toggle.focus();
  }
  /**
   * The Planting and mixing pills stand in the part of the map that nothing covers: where a card floats over the map (the details
   * panel below 1080 wide, the card below 1200, or over the whole map), they are centred in what is left to its left, so the card
   * never lies over Done (Codex on #151: a click on Done landed on the card, the crop stayed carried and the next bed was planted).
   * Use the opening panel's resting edge, so Done is reachable during the slide too.
   */
  function placePills() {
    const view = $('mapView'), pills = [handPill, $('mixPill')].filter(p => p && !p.hidden);
    if (!view || !pills.length) return;
    const v = view.getBoundingClientRect();
    let right = v.right;
    const details = document.querySelector('.inspector'), card = document.querySelector('.lrf-card:not(.leaving)');
    for (const el of [details, card]) {
      if (!el || !el.getClientRects().length) continue;
      const style = getComputedStyle(el);
      if (style.visibility === 'hidden') continue;
      const r = el.getBoundingClientRect();
      let left = r.left;
      if (el === card && el.offsetParent) left = el.offsetParent.getBoundingClientRect().left + el.offsetLeft;
      if (el === details && style.position === 'fixed' && App.state.sel) left = document.documentElement.clientWidth - el.offsetWidth - (parseFloat(style.right) || 0);
      if (r.width && r.height && left > v.left && left < right && r.bottom > v.top && r.top < v.bottom) right = left;
    }
    const free = right - v.left;
    for (const p of pills) {
      p.style.left = right < v.right ? `${Math.round(free / 2)}px` : '';
      p.style.maxWidth = right < v.right ? `${Math.max(0, Math.round(free - 24))}px` : '';
    }
  }
  let settle = 0;
  const placeSoon = () => { placePills(); requestAnimationFrame(placePills); clearTimeout(settle); settle = setTimeout(placePills, 320); };   // the card slides in over --speed-move
  /** Turn the library's switch: 'mine', 'all', or 'wait' (To place). */
  function setScope(scope) {
    if (!['mine', 'all', 'wait'].includes(scope)) return;
    lib.scope = scope;
    for (const b of document.querySelectorAll('[data-lib-scope]')) b.setAttribute('aria-pressed', String(b.dataset.libScope === scope));
    renderLibrary();
  }
  const SHUT_KEY = 'lrf-next:lib-shut';
  function setLibraryShut(on) {
    document.body.toggleAttribute('data-lib-shut', on);
    const shutBtn = $('libShut');
    const openBtn = $('libOpen');
    if (shutBtn) shutBtn.setAttribute('aria-expanded', String(!on));
    if (openBtn) openBtn.setAttribute('aria-expanded', String(!on));
    try { root.localStorage.setItem(SHUT_KEY, on ? '1' : '0'); } catch (_) { /* a browser that keeps nothing still works */ }
  }
  function openLibrary() {
    if (document.body.hasAttribute('data-lib-shut')) setLibraryShut(false);
    if (libStale) renderLibrary();
  }
  // a crop the Successions page can plan: one with a harvest, grown in beds (js/successions.js says which)
  const canSeries = (eng, c) => !!root.LRFSuccessions && root.LRFSuccessions.plans(eng, c);
  function libraryPayload(row) {
    const c = App.state.engine.crop(row.dataset.crop), v = row.dataset.variety ? App.state.engine.variety(row.dataset.variety) : null;
    return c ? { payload: v ? { cropId: c.id, varietyId: v.id } : { cropId: c.id }, label: v ? `${v.name} · ${c.name}` : c.name, color: App.state.engine.cropColor(c) } : null;
  }
  function initLibrary() {
    const host = $('libList');
    let press = null;
    host.addEventListener('pointerdown', e => {
      const row = e.target.closest('.lib-row');
      press = { x: e.clientX, y: e.clientY };
      if (!row || e.target.closest('.lib-more, .lib-series')) return;
      if (row.dataset.waiting) {
        const w = App.waitingOne(row.dataset.waiting), c = w && App.state.engine.crop(w.cropId);
        if (c) root.LRFDrag.watch(e, { payload: { waitingId: w.id }, label: App.cropLabel(w), color: App.state.engine.cropColor(c) });
        return;
      }
      const spec = libraryPayload(row);
      if (spec) root.LRFDrag.watch(e, spec);
    });
    const activate = e => {
      const series = e.target.closest('[data-succession]');
      if (series) { App.openAhead({ mode: 'succession', cropId: series.dataset.succession }); return; }
      const toggle = e.target.closest('[data-toggle]');
      if (toggle) { const id = toggle.dataset.toggle; lib.open.has(id) ? lib.open.delete(id) : lib.open.add(id); renderLibrary(); return; }
      const row = e.target.closest('.lib-row');
      if (!row) return;
      // a planting that waits: shown in the details panel, with the map or the Timeline turned to its day, so what is free then can be seen
      if (row.dataset.waiting) { const w = App.waitingOne(row.dataset.waiting); if (w) { App.setDate(E.s2d(w.date)); App.select({ type: 'waiting', id: w.id }); } return; }
      const spec = libraryPayload(row), armed = App.state.armed;
      if (!spec) return;
      const same = armed && armed.cropId === spec.payload.cropId && (armed.varietyId || '') === (spec.payload.varietyId || '');
      App.arm(same ? null : spec.payload);
    };
    host.addEventListener('click', e => {
      if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 5) return;
      const pickBtn = e.target.closest('.lib-pick');
      activate(e);
      if (e.detail === 0 && pickBtn) focusHandList();
    });
    host.addEventListener('keydown', e => {
      if ((e.key === 'Enter' || e.key === ' ') && !e.target.closest('button') && e.target.closest('.lib-row')) {
        e.preventDefault();
        activate(e);
        focusHandList();
      }
    });
    $('libSearch').addEventListener('input', e => { lib.query = e.target.value; renderLibrary(); });
    $('libDone').addEventListener('click', () => App.arm(null));
    // the library can be put away for more room on the map; the choice is kept in this browser only
    try { if (root.localStorage.getItem(SHUT_KEY) === '1') setLibraryShut(true); } catch (_) { /* open, the default */ }
    // where the fold is off (the layout edited, a phone) a press would only keep a choice for later: it does nothing (review of #257)
    const foldOff = () => !!document.body.dataset.layout || document.body.classList.contains('phone');
    $('libShut').addEventListener('click', () => {
      if (foldOff()) return;
      if (App.state.armed) App.arm(null);   // a crop in hand is put down: its Done goes with the library
      setLibraryShut(true);
      const strip = $('libOpen');
      if (strip.getClientRects().length) strip.focus();
    });
    $('libOpen').addEventListener('click', () => {
      openLibrary();
      $('libSearch').focus();
    });
    for (const button of document.querySelectorAll('[data-lib-scope]')) {
      button.addEventListener('click', () => setScope(button.dataset.libScope));
    }
    App.on('plan', renderLibrary);
    App.on('armed', renderLibrary);
    App.on('view', () => { if (App.state.armed || libStale) renderLibrary(); });
    for (const kind of ['armed', 'view', 'mixing', 'plan']) App.on(kind, drawHand);
    App.on('date', () => { if (!App.state.armed) return; clearTimeout(handDate); handDate = setTimeout(drawHand, 150); });   // the day moves in a run: ask the beds once it settles
    for (const kind of ['sel', 'mixing', 'view']) App.on(kind, placeSoon);
    root.addEventListener('resize', placeSoon);
  }

  // ═════════════════════════════ inspector ═════════════════════════════
  const Rails = root.LRFRails;
  const field = (label, control, help) => h('label.field', h('span', label), control, help ? h('small', help) : null);
  const stat = (label, value) => h('div.stat', h('span', label), h('b', value));
  const names = list => list.length <= 2 ? list.join(' and ') : `${list[0]} and ${list.length - 1} more`;

  // ── "Saved": the panel's own word that a change was taken ──
  // A change in this panel applies the moment its field is left; there is nothing to press. This line, under the panel's
  // heading, says so, and for a few seconds after a change says that it was taken, when, and offers its Undo. A change that
  // was refused says why in the same place. It speaks for the change (App.commit); whether the plan is stored is the header's to say,
  // but while saving fails no change is called saved here either (#592).
  const SAID_FOR = 8000;
  const clock = t => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const selKey = () => { const sel = App.state.sel; return sel ? `${sel.type}:${sel.id}` : ''; };
  let lastSeen = null, lastSel = '';
  function fillSaved(el) {
    const last = App.lastChange();
    // the change is said in the panel that was open when it was made, not in whichever is opened next
    if (last && last.at !== lastSeen) { lastSeen = last.at; lastSel = selKey(); }
    // a drop is answered by the page's answer, with its Undo: the panel does not say it a second time (L3, DESIGN.md rule 3)
    const fresh = last && !last.page && Date.now() - last.at < SAID_FOR && lastSel === selKey();
    clearTimeout(el.lrfTimer);
    clear(el);
    if (!fresh) { el.dataset.state = 'idle'; if (!el.classList.contains('bed-season-saved')) add(el, 'Changes apply as you make them.'); return el; }
    el.dataset.state = last.kind === 'saved' && !last.stored ? 'unsaved' : last.kind;
    el.style.setProperty('--since', `${last.at - Date.now()}ms`);
    if (last.kind === 'saved') add(el, h('b', last.stored ? 'Saved' : 'Changed, not saved'), h('span', ` · ${last.label} · ${clock(last.at)}`), last.canUndo ? h('button.btn.small', { type: 'button', dataset: { saved: 'undo', hook: 'panel-saved-undo' }, onclick: () => App.undo() }, 'Undo') : null);
    else add(el, h('b', 'Not changed'), h('span', ` · ${last.text}`));
    el.lrfTimer = setTimeout(() => { if (el.isConnected) fillSaved(el); }, SAID_FOR - (Date.now() - last.at) + 30);
    return el;
  }
  const savedLine = (quiet = false) => fillSaved(h(quiet ? 'p.insp-saved.bed-season-saved' : 'p.insp-saved', { role: 'status', dataset: { hook: 'panel-saved' } }));
  // A field is left by clicking somewhere else, and that click can close the panel in the same breath (the map's open ground,
  // another bed). The change was taken and its line was never seen: then, and only then, it is said once in a toast.
  let saidAway = null;
  function sayIfGone() {
    const last = App.lastChange();
    // a drop is answered by the page's answer: not said again in passing as its pick moves to what it planted (Codex on #97)
    if (!last || last.kind !== 'saved' || last.page || last.at !== lastSeen || last.at === saidAway || !lastSel || lastSel === selKey() || Date.now() - last.at > 1500) return;
    saidAway = last.at;
    const host = $('toast');
    if (host && host.classList.contains('show') && host.textContent.includes(last.label)) return;   // it is already being said
    toast(`${last.stored ? 'Saved' : 'Changed, not saved'} · ${last.label}`, last.canUndo ? { label: 'Undo', run: App.undo } : undefined);
  }
  const resaid = () => { for (const el of document.querySelectorAll('.insp-saved')) fillSaved(el); };

  function seasonNotes(eng, p, r, cls = 'insp-warn') {
    const list = eng.dateWarnings(p, r);
    if (!list.length) return null;
    return h(`div.${cls}`, { dataset: { hook: 'planting-warn' } }, list.map(w => h('p', { dataset: { kind: w.k } }, UI.plainDays(w.t))));
  }

  function plantingRow(p, r) {
    const eng = App.state.engine, f = eng.footprint(p, r);
    const warns = eng.dateWarnings(p, r);
    const where = f && r.partial ? ` · ${num(f.a0, 1)}–${num(Math.min(f.a1, r.cap), 1)} ft${f.rows && f.rows.count < f.rows.total ? `, ${f.rows.count} of ${f.rows.total} rows` : ''}` : r.partial ? ` · ${num(r.len, 1)} ${eng.capUnit(r.b)}` : '';
    return h('li.p-row', { dataset: { planting: p.id }, role: 'button', tabindex: 0, title: 'Click to edit. Drag onto another bed to move.' },
      root.LRFThumbs.el({ varietyId: p.varietyId, cropId: p.cropId, color: eng.cropColor(r.c), label: r.c.vname || r.c.name, size: 30, cls: 'key' }),
      h('span.p-text', h('b', r.c.vname ? `${r.c.vname} · ${r.c.name}` : r.c.name), h('small', `In ${day(r.field)} · harvest ${span(r.first, r.last)}${where}`),
        warns.length ? h('small.p-warn', { dataset: { hook: 'bed-planting-warn' } }, UI.plainDays(warns[0].t)) : null));
  }

  // ── cleanup: overlaps that came in with the plan, each with ways to settle it ──
  const cleanups = new WeakMap();
  const cleanupOf = eng => cleanups.get(eng) || cleanups.set(eng, Rails.cleanup(eng)).get(eng);
  /** One over-long set is the plantings of one garden that are one length in beds of another. */
  const longSets = todo => { const sets = new Map(); for (const x of todo.long) { const key = `${x.r.b.gardenId}|${x.want}|${x.cap}`; (sets.get(key) || sets.set(key, []).get(key)).push(x); } return sets; };
  /** How many things wait under To settle: the number its heading says. */
  function settleCount(eng = App.seenEngine()) { const todo = cleanupOf(eng); return todo.count ? longSets(todo).size + todo.groups.length : 0; }
  /** This copy of the page was built from a later full backup than the plan saved in this browser. */
  function renderNewer(host) {
    const n = App.state.newer;
    if (!n) return;
    const when = t => { const d = new Date(t); return Number.isFinite(+d) ? `${UI.MONTHS[d.getMonth()]} ${d.getDate()}` : 'an earlier date'; };
    const switchPlan = async () => {
      const ok = await UI.confirm({ title: 'Switch to the newer plan?', body: `The plan open here is replaced by the plan of ${when(n.backup)} that came with this copy. Anything changed here since the older plan was loaded (stock counts, recorded sowings, plantings moved) is lost; use Backup first if you want a copy.`, confirmLabel: 'Switch plan', danger: true });
      if (ok) App.useBundled();
    };
    add(host, h('section.insp-section.newer', h('h3', 'A newer plan came with this copy'),
      h('p.help', `This copy of the planner came with your plan of ${when(n.backup)}${n.counts && n.counts.plantings ? `, ${num(n.counts.plantings)} plantings` : ''}. The plan open now is the one this browser already held${n.held ? `, from ${when(n.held)}` : ''}.`),
      h('div.newer-actions', h('button.btn.primary', { type: 'button', onclick: switchPlan }, `Use the ${when(n.backup)} plan`), h('button.btn', { type: 'button', onclick: () => App.keepMine() }, 'Keep this one'))));
  }
  /** One over-long set in plain words: "28 plantings are 22 ft long, but the beds in the north field are 20 ft." */
  function tooLong(eng, list) {
    const { r, want, cap } = list[0], garden = (eng.gardenOf(r.b) || {}).name || 'this garden', n = list.length, one = new Set(list.map(x => x.r.b.id)).size === 1;
    const kind = eng.spaceKind(r.b), what = `${num(n)} planting${n === 1 ? '' : 's'}`;
    if (kind === 'bench') return `${what} ${n === 1 ? 'takes' : 'each take'} ${num(want, 1)} tray${want === 1 ? '' : 's'}, but ${one ? `bench ${r.b.bed}` : 'each bench'} in ${garden} holds ${num(cap, 1)}.`;
    if (kind === 'containers') return `${what} ${n === 1 ? 'fills' : 'each fill'} ${num(want, 1)} container${want === 1 ? '' : 's'}, but ${one ? `${r.b.bed}` : 'each group'} in ${garden} has ${num(cap, 1)}.`;
    return `${what} ${n === 1 ? 'is' : 'are'} ${num(want, 1)} ft long, but ${one ? `bed ${r.b.bed} in ${garden} is` : `the beds in ${garden} are`} ${num(cap, 1)} ft.`;
  }
  /** Pictures the plan should have and has not: said once, here, with the one thing to do about it. */
  function renderPhotos(host) {
    const gaps = App.photoGaps();
    if (!gaps.map && !gaps.varieties) return;
    const n = gaps.varieties, lines = [];
    if (gaps.map) lines.push(h('li', h('b', 'The farm photo'), 'A plan file holds the plan only, so the photo did not come with it. The beds keep their places and wait for it.'));
    if (n) lines.push(h('li', h('b', `${num(n)} variety photo${n === 1 ? '' : 's'}`),
      gaps.working ? `Being fetched from where each was first found: ${num(gaps.left)} to go. Each is kept here once it arrives.`
        : gaps.shown ? `${gaps.shown === n ? 'Shown' : `${num(gaps.shown)} shown`} from the supplier’s own site while this computer is online, not kept here yet. ${gaps.service ? 'The fetch service could not get them this time; the planner tries again in a week.' : 'Those suppliers do not hand their pictures to another site. Add them below. With Cloud sync set up, or a fetch service of your own (Seeds, Add from a link), the planner fetches them itself.'}`
          : 'Their records name a photo but not where it came from.'));
    add(host, h('section.insp-section.photos', { id: 'photoGaps' }, h('h3', 'Pictures missing'), h('ul.how', lines),
      h('button.btn', { type: 'button', id: 'photoGapsAdd', onclick: () => $('photosFile').click() }, 'Add photos…'),
      h('p.help', 'A picture file for the farm photo; for varieties, your complete backup (.zip) or the plan folder’s thumbnails.json. Or drop them anywhere on the page. The plan is not replaced.')));
  }
  function renderCleanup(host) {
    const eng = App.seenEngine(), todo = cleanupOf(eng);
    if (!todo.count) return;
    const sets = longSets(todo);
    const total = sets.size + todo.groups.length;
    // what To settle is, behind "?" beside its head (DESIGN.md, rule 1)
    const why = UI.help(null, null, [['To settle', 'Ground booked twice, and plantings longer than their bed. They came with the plan or follow a change on Crop data. Each has a fix in one click; the map will not add to them.']], { label: 'What To settle is', hook: 'settle-help', card: { hook: 'settle-help-card' } });
    const section = h('section.insp-section.cleanup', { id: 'toSettle' }, h('div.sec-head', h('h3', `To settle · ${total}`), why));
    const run = (label, ops) => { if (App.commit(label, ops)) UI.toast(label, { label: 'Undo', run: App.undo }); };
    const action = (label, detail, onclick) => h('button.fix-btn', { type: 'button', onclick }, h('b', label), detail ? h('small', detail) : null);

    // Plantings longer than their bed, a garden at a time.
    const makers = [];
    for (const list of sets.values()) makers.push(() => {
      const { r, want, cap } = list[0], garden = eng.gardenOf(r.b) || {}, unit = eng.capUnit(r.b), n = list.length;
      const mates = App.state.plan.beds.filter(b => b.gardenId === r.b.gardenId && b.active !== false && eng.isSoilBed(b)), uniform = eng.isSoilBed(r.b) && mates.every(b => eng.capOf(b) === cap);
      return h('div.fix',
        h('button.fix-title', { type: 'button', dataset: { hook: 'settle-bed' }, onclick: () => { App.setDate(list[0].r.field); App.select({ type: 'planting', id: list[0].p.id }); } }, garden.name || 'Garden'),
        h('p', tooLong(eng, list)),
        h('div.fix-actions',
          action(`Make ${n === 1 ? 'it' : 'them'} ${num(cap, 1)} ${unit}`, unit === 'ft' ? 'Plant counts follow the shorter length' : '', () => run(`Fit ${n} planting${n === 1 ? '' : 's'} to ${n === 1 ? 'its bed' : 'their beds'}`, Rails.trimOps(eng, list))),
          // A bed's length is a fact about the ground and is changed in one place, the layout, under its guard rail. This fix
          // changes nothing itself: it opens the layout with these beds picked and the length ready to set.
          uniform && root.LRFMapEdit ? h('button.fix-btn', { type: 'button', dataset: { fix: 'layout' }, onclick: () => root.LRFMapEdit.open({ bedIds: mates.map(b => b.id), propose: { l: want, why: `${num(want, 1)} ft is what is planted in ${mates.length === 1 ? 'it' : 'them'}` } }) },
            h('b', `Set ${mates.length === 1 ? 'this bed' : 'these beds'} to ${num(want, 1)} ft in Edit layout…`), h('small', `${mates.length === 1 ? 'The bed' : `All ${mates.length} beds`} in ${garden.name}, picked there with the length ready. Nothing changes until you set it.`)) : null));
    });
    // Two crops booked into the same ground.
    for (const g of todo.groups) makers.push(() => {
      const late = App.cropLabel(g.late), early = names(g.early.map(o => App.cropLabel(o.p))), until = Math.max(...g.early.map(o => +o.through));
      const actions = g.options.map(o => {
        if (o.id === 'later') return action(`Plant ${late} ${day(o.date)}`, `${o.days} day${o.days === 1 ? '' : 's'} later${o.also.length ? ` · also moves ${names(o.also.map(x => App.cropLabel(x.p)))} to ${day(o.also[0].date)}` : ''}`, () => run(`Plant ${late} ${day(o.date)}`, o.ops));
        if (o.id === 'sooner') return action(`Last ${early} harvest ${day(o.date)}`, `${o.days} fewer harvest day${o.days === 1 ? '' : 's'} · turnover days kept`, () => run(`End ${early} harvest ${day(o.date)}`, o.ops));
        return action(`No gap before ${late}`, `${o.days ? `${early} ends ${day(o.date)}, ${o.days} harvest day${o.days === 1 ? '' : 's'} less` : `${early} harvest unchanged`} · skips the ${o.gap}-day turnover`, () => run(`No turnover gap before ${late}`, o.ops));
      });
      return h('div.fix',
        h('button.fix-title', { type: 'button', title: 'Show on the map', dataset: { hook: 'settle-bed' }, onclick: () => { App.setDate(g.from); App.select({ type: 'planting', id: g.late.id }); } }, App.bedLabel(g.bed)),
        h('p', Number.isFinite(until) ? `${late} goes in ${day(g.r.field)}, ${g.days} day${g.days === 1 ? '' : 's'} before the ground is clear of ${early} (${day(E.addDays(new Date(until), 1))}).` : `${late} goes in ${day(g.r.field)} on ground that ${early} never leaves.`),
        h('div.fix-actions', actions),
        h('p.help', 'Or drag either one to other ground on the map.'));
    });
    // A long list is folded after its first three, so the overview stays an overview.
    const FIRST = 3, folds = makers.length > FIRST + 1;
    for (const make of folds && !cleanupOpen ? makers.slice(0, FIRST) : makers) section.append(make());
    if (folds) section.append(h('button.btn.quiet.small.fix-more', { type: 'button', dataset: { hook: 'settle-more' }, 'aria-expanded': String(cleanupOpen), onclick: () => { cleanupOpen = !cleanupOpen; render(); } }, cleanupOpen ? 'Show the first three only' : `Show the other ${makers.length - FIRST}`));
    host.append(section);
  }
  let cleanupOpen = false;
  /** What waits under To settle, one thing at a time and in the list's own order, for the card's walk (js/card.js): the sentence
   *  the list says, the beds it is about, the day and the planting the list shows it on, and the mends the list offers, which
   *  take the same steps. */
  function settleItems(eng = App.seenEngine()) {
    const todo = cleanupOf(eng);
    if (!todo.count) return [];
    const run = (label, ops) => { if (App.commit(label, ops)) toast(label, { label: 'Undo', run: App.undo }); };
    const items = [];
    for (const list of longSets(todo).values()) {
      const { r, want, cap } = list[0], garden = eng.gardenOf(r.b) || {}, unit = eng.capUnit(r.b), n = list.length;
      const mates = App.state.plan.beds.filter(b => b.gardenId === r.b.gardenId && b.active !== false && eng.isSoilBed(b)), uniform = eng.isSoilBed(r.b) && mates.every(b => eng.capOf(b) === cap);
      items.push({ beds: [...new Set(list.map(x => x.r.b.id))], bed: r.b, date: r.field, planting: list[0].p.id, says: tooLong(eng, list), mends: [
        { label: `Make ${n === 1 ? 'it' : 'them'} ${num(cap, 1)} ${unit}`, detail: unit === 'ft' ? 'Plant counts follow the shorter length' : '', run: () => run(`Fit ${n} planting${n === 1 ? '' : 's'} to ${n === 1 ? 'its bed' : 'their beds'}`, Rails.trimOps(eng, list)) },
        uniform && root.LRFMapEdit ? { label: `Set ${mates.length === 1 ? 'this bed' : 'these beds'} to ${num(want, 1)} ft in Edit layout…`, detail: `${mates.length === 1 ? 'The bed' : `All ${mates.length} beds`} in ${garden.name}, picked there with the length ready. Nothing changes until you set it.`, opens: true,
          run: () => root.LRFMapEdit.open({ bedIds: mates.map(b => b.id), propose: { l: want, why: `${num(want, 1)} ft is what is planted in ${mates.length === 1 ? 'it' : 'them'}` } }) } : null].filter(Boolean) });
    }
    for (const g of todo.groups) {
      const late = App.cropLabel(g.late), early = names(g.early.map(o => App.cropLabel(o.p))), until = Math.max(...g.early.map(o => +o.through));
      items.push({ beds: [g.bed.id], bed: g.bed, date: g.from, planting: g.late.id,
        says: Number.isFinite(until) ? `${late} goes in ${day(g.r.field)}, ${g.days} day${g.days === 1 ? '' : 's'} before the ground is clear of ${early} (${day(E.addDays(new Date(until), 1))}).` : `${late} goes in ${day(g.r.field)} on ground that ${early} never leaves.`,
        mends: g.options.map(o => o.id === 'later' ? { label: `Plant ${late} ${day(o.date)}`, detail: `${o.days} day${o.days === 1 ? '' : 's'} later${o.also.length ? ` · also moves ${names(o.also.map(x => App.cropLabel(x.p)))} to ${day(o.also[0].date)}` : ''}`, run: () => run(`Plant ${late} ${day(o.date)}`, o.ops) }
          : o.id === 'sooner' ? { label: `Last ${early} harvest ${day(o.date)}`, detail: `${o.days} fewer harvest day${o.days === 1 ? '' : 's'} · turnover days kept`, run: () => run(`End ${early} harvest ${day(o.date)}`, o.ops) }
            : { label: `No gap before ${late}`, detail: `${o.days ? `${early} ends ${day(o.date)}, ${o.days} harvest day${o.days === 1 ? '' : 's'} less` : `${early} harvest unchanged`} · skips the ${o.gap}-day turnover`, run: () => run(`No turnover gap before ${late}`, o.ops) }) });
    }
    return items;
  }
  /** "Several varieties in this bed…" and the box it opens, for a caller that draws itself again with `again` (the card). */
  function severalPart(eng, p, r, again) {
    const varieties = eng.varietiesOf(p.cropId);
    if (!eng.isSoilBed(r.b) || varieties.length < 2) return null;
    if (several && several.id !== p.id) several = null;
    if (several) return severalBox(eng, p, r, varieties, again);
    return h('button.btn.quiet.small', { type: 'button', dataset: { hook: 'card-several' }, title: 'Grow several varieties in this bed: each becomes a planting of its own beside this one, and the bed is shared equally',
      onclick: () => { several = { id: p.id, picked: new Set(), by: 'length' }; again(); } }, 'Several varieties in this bed…');
  }
  /** With the card tried, the newer plan that came with this copy and the pictures missing are rows of Loose ends, each opening a
   *  sheet that says what the panel's notice says, with its buttons (DESIGN.md, rule 4): never a notice in a panel. */
  function noticeRows() {
    const rows = [], newer = h('div'), photos = h('div');
    renderNewer(newer); renderPhotos(photos);
    if (App.state.newer && newer.firstChild) {
      const use = newer.querySelector('.btn.primary'), says = newer.querySelector('.help').textContent;
      rows.push({ key: 'newer', kind: 'needs', name: 'A newer plan came with this copy', detail: says, word: '1', n: 1, open: async () => {
        const keep = h('button.btn.small', { type: 'button', dataset: { hook: 'newer-keep' }, onclick: ev => { App.keepMine(); laterSettle(); ev.target.closest('dialog').dispatchEvent(new Event('cancel')); } }, 'Keep this one');
        const ok = await UI.confirm({ title: 'A newer plan came with this copy', body: says, confirmLabel: use.textContent, danger: true,
          detail: h('p.help', 'Using it replaces the plan open here: anything changed here since the older plan was loaded (stock counts, recorded sowings, plantings moved) is lost. Use Backup first if you want a copy. Or ', keep) });
        if (ok) App.useBundled();
      } });
    }
    if (photos.firstChild) {
      const list = photos.querySelector('ul.how'), lines = list.children.length, says = photos.querySelector('p.help').textContent;
      rows.push({ key: 'photos', kind: 'minute', name: 'Pictures missing', detail: [...list.querySelectorAll('b')].map(b => b.textContent).join(', '), word: num(lines), n: lines, open: async () => {
        if (await UI.confirm({ title: 'Pictures missing', body: says, confirmLabel: 'Add photos…', detail: list })) $('photosFile').click();
      } });
    }
    return rows;
  }

  const inGround = () => {
    const eng = App.state.engine;
    const shows = App.shows(eng);
    const spaces = App.state.plan.beds.filter(b => b.active !== false && !eng.isPool(b) && shows.bed(b) && (eng.gardenOf(b) || {}).active !== false && shows.garden(eng.gardenOf(b)));
    return `${spaces.filter(b => eng.cropsAt(b.id, App.state.date).length).length} of ${spaces.length}`;
  };
  function renderOverview(host) {
    const plan = App.state.plan, date = App.state.date;
    if (App.isSample() && !App.state.unreadable) {
      add(host, h('section.welcome',
        h('p.eyebrow', 'No plan in this browser'), h('h2', 'Load your plan'),
        h('p', 'This is a sample layout so the page is not empty. A plan stays in the browser it was made in, so one made on another computer or in another browser is not here until you bring it.'),
        h('p', 'Load a backup (.zip or .json), and your gardens, beds, plantings, varieties and map photo appear here.'),
        h('div.welcome-actions',
          h('button.btn.primary', { type: 'button', onclick: () => $('importFile').click() }, 'Load a backup…'),
          App.folder().supported ? h('button.btn', { type: 'button', id: 'welcomeFolder', onclick: () => App.openMyFolder() }, 'Open my plan folder…') : null),
        h('p.help', 'You can also drop the file anywhere on this page. The file itself is not changed.')));
    }
    const ground = stat(`In the ground ${day(date)}`, inGround());
    ground.id = 'statGround';
    add(host, h('header.insp-head', h('p.eyebrow', `${plan.settings.farm || 'Farm'} · ${App.planYear()} season`), h('h2', 'Plan overview')),
      h('div.stats', stat('Plantings', num(plan.plantings.length)), stat('Growing spaces', num(plan.beds.filter(b => b.active !== false && !App.state.engine.isPool(b)).length)), ground));
    const waits = App.waiting().length;
    if (waits) add(host, h('p.wt-note', { id: 'ovWaiting' }, `${num(waits)} more planting${waits === 1 ? ' has' : 's have'} no bed yet and ${waits === 1 ? 'is' : 'are'} counted nowhere: see “To place”, above the crop library.`));
    renderNewer(host);
    renderPhotos(host);
    renderCleanup(host);
  }

  function renderBed(host, bed) {
    const eng = App.state.engine, date = App.state.date, status = eng.bedStatus(bed, date), g = eng.gardenOf(bed) || {}, unit = eng.capUnit(bed), soil = eng.isSoilBed(bed);
    const all = eng.plantingsIn(bed.id).map(p => ({ p, r: eng.calc(p) })).filter(x => x.r).sort((a, b) => a.r.field - b.r.field);
    const kind = { bed: 'Bed', tower: 'Tower', bench: 'Bench', containers: 'Containers' }[eng.spaceKind(bed)];
    // What the space measures is there to be read at a glance, and this panel never changes it. It is a fact about the farm,
    // so it has one home: the layout, edited on the map (mapedit.js). The link under the figures goes there with this space picked.
    const fig = (label, value, id) => { const el = stat(label, value); if (id) el.id = id; return el; };
    // the unit rides in the label, so a figure never wraps in a narrow panel
    const dims = soil ? [fig('Width (ft)', num(bed.w, 2), 'bedWidth'), fig('Length (ft)', num(bed.l, 2), 'bedLength'), fig('Area (sq ft)', num(bed.w * bed.l), 'bedArea')]
      : [fig({ tower: 'Sites', bench: 'Tray spaces', containers: 'Containers' }[eng.spaceKind(bed)] || 'Holds', num(status.cap), 'bedHolds')];
    host.append(h('header.insp-head',
      h('p.eyebrow', `${g.name || 'Garden'} · ${eng.lib.gardenTypeLabels[g.type] || g.type || ''}`),
      h('h2', `${kind} ${bed.bed}`),
      h('button.icon-btn.close', { type: 'button', 'aria-label': 'Close', onclick: () => App.select(null) }, '×')),
      h('div.stats.dims', { id: 'bedDims', 'aria-label': 'Size of this space' }, dims),
      h('div.stats', stat(`On ${day(date)}`, status.crops.length ? `${num(status.used, 1)} of ${num(status.cap, 1)} ${unit} planted` : status.resting ? 'Turning over' : 'Free'),
        stat('This season', `${all.length} planting${all.length === 1 ? '' : 's'}`)));
    if (root.LRFMapLens) host.append(root.LRFMapLens.bedLine(bed));   // the figure the map's colour stands for, in a lens other than Crop
    if (soil) { const lines = bedLinesBox(eng, bed, date, LINES_FIELD); if (lines) host.append(h('section.insp-section.form', lines)); }   // H0: the lines of the planting in the ground on the map's day
    if (root.LRFCard.bedSeasonOn(bed)) { host.append(root.LRFCard.renderBedSeason(bed, all, status)); return; }
    if (root.LRFMapEdit && (soil || !eng.isPool(bed))) host.append(h('p.insp-aside', h('button.btn.small', { type: 'button', id: 'bedLayoutEdit', dataset: { hook: 'bed-layout-edit' },
      title: soil ? 'Sizes are changed in Edit layout: move, turn or resize this bed on the map itself' : 'Move or set out this space on the map itself', onclick: () => root.LRFMapEdit.open({ bedId: bed.id }) }, 'Edit the layout…')));
    if (g.id && App.state.plan.lrfNext?.waterFeed && root.LRFWaterView.on()) host.append(h('button.btn.small', { type: 'button', onclick: () => root.LRFWaterView.gardenCard(g.id) }, 'Water and feed history…'));
    // whom this ground is grown for is a fact about the farm too: shown here, set in the layout (for a bed, or a whole garden)
    if (root.LRFMapEdit && (soil || !eng.isPool(bed))) {
      const use = root.LRFForecast.useOfBed(eng, bed);
      host.append(h('p.insp-aside.bed-use', { id: 'bedUse', dataset: { use: use.use, by: use.by } }, h('span', 'Grown for ', h('b', use.personal ? 'personal use' : 'sale (commercial)'), use.by === 'garden' ? `, as all of ${g.name || 'its garden'} is` : '', '.'),
        h('button.btn.quiet.small', { type: 'button', id: 'bedUseEdit', dataset: { hook: 'bed-use-edit' }, title: 'Personal use or commercial is set in Edit layout, for a bed or a whole garden. A planting can say otherwise in its own panel.', onclick: () => root.LRFMapEdit.open({ bedId: bed.id, field: 'leUse' }) }, 'Change…')));
    }
    const list = h('ul.p-list');
    for (const { p, r } of all) list.append(plantingRow(p, r));
    host.append(h('section.insp-section', h('h3', 'Plantings'), all.length ? list : h('p.note', 'Nothing planned here yet. Drag a crop onto this bed.'),
      !root.LRFSuccessions?.canStartHere(eng, bed) ? null : h('button.btn.small', { type: 'button', id: 'bedSeries', dataset: { hook: 'bed-succession' }, title: 'Plan a succession in this garden from this day', onclick: () => App.openAhead({ mode: 'succession', bedId: bed.id, from: E.d2s(App.state.date) }) }, 'Plan a succession here…')));
    // room before, after and between what is planned here, and what would go in it
    const Ahead = root.LRFSuccession;
    if (soil && Ahead && all.length) {
      const open = Ahead.openings(eng, { bedId: bed.id });
      if (open.length) host.append(h('section.insp-section', { id: 'bedOpenings' }, h('h3', 'Openings'),
        open.map(o => { const n = Ahead.fits(eng, o).length, next = o.before ? `before the ${o.before.r.c.name.toLowerCase()}` : o.after ? `after the ${o.after.r.c.name.toLowerCase()}` : 'open';
          return h('button.p-open', { type: 'button', title: 'See what fits', dataset: { opening: o.id }, onclick: () => App.select({ type: 'opening', id: o.id, bedId: bed.id }) },
            h('b', span(o.from, o.to)), h('span', `${num(o.days)} days ${next}${o.whole ? '' : ` · ${num(o.length, 1)} ft`}`), h('small', n ? `${num(n)} crop${n === 1 ? '' : 's'} fit` : '')); })));
    }
  }

  /**
   * Lines of drip tape (H0): one press, 1 to 6, on a planting in a soil bed, in its panel and on its card. A press sets this planting's
   * own count; the bed's count on a day is resolved from the plantings in it then (LRFWaterFeed.linesOf), and that is what is shown
   * pressed, on the map's day where the planting is in the ground then, else its first day in. Null for a tray, a tower, containers
   * or a bench. wrap: how the caller lays out a labelled box ((label, control, note) → element).
   */
  /** Where a count of lines comes from, `now` being LRFWaterFeed.linesOf's answer: in its box, and on the crop card's figure. */
  function linesFrom(eng, p, now) {
    const mates = root.LRFWaterFeed.lineMates(eng, p).length - 1, by = now.by && now.by.id !== p.id ? App.cropLabel(now.by) : '';
    return now.from === 'planting' ? (mates ? 'Set on this planting. One header: the plantings in the bed at the same time show this count.' : 'Set on this planting.')
      : now.from === 'bed' ? `As set on ${by}, in the bed at the same time.` : now.from === 'crop' ? `The usual count of ${by && by !== App.cropLabel(p) ? by : 'its crop'}.` : App.feature('water') ? 'Not set: the bed’s water is not worked out until it is.' : 'Not set.';
  }
  function linesBox(eng, p, wrap) {
    const W = root.LRFWaterFeed, r = p && eng.calc(p);
    if (!W || !r || !eng.isSoilBed(r.b) || eng.isPool(r.b)) return null;   // core: shown whether or not Water and feed is on (#342)
    const now = W.linesOf(eng, p, App.state.date);
    const seg = h('div.seg.lines-seg', { role: 'group', 'aria-label': 'Lines of drip tape', dataset: { lines: String(now.lines ?? '') } });
    for (let n = 1; n <= 6; n++) seg.append(h('button', { type: 'button', 'aria-pressed': String(now.lines === n), dataset: { lines: String(n) }, onclick: () => {
      const done = App.setLines(p.id, n);
      if (done) UI.toast(done.label, { label: 'Undo', run: App.undo });
    } }, String(n)));
    return h('div', { dataset: { hook: 'card-lines', from: now.from || 'none' } }, wrap('Tape lines', seg, linesFrom(eng, p, now)));
  }
  const LINES_FIELD = (label, control, says) => h('div.field', h('span', label), control, h('small', says));
  /** A bed's lines on the map's day, for the planting in the ground then: on the bed's card and panel. Null with nothing in it. */
  function bedLinesBox(eng, bed, date, wrap) {
    const W = root.LRFWaterFeed;
    if (!W || !eng.isSoilBed(bed) || eng.isPool(bed)) return null;
    const on = W.bedLinesOn(eng, bed, date);
    return on.plantings.length ? linesBox(eng, on.plantings[0], wrap) : null;
  }
  /** Buttons for the rows across a bed; the pressed ones are this planting's. */
  function rowPicker(p, f, total, set) {
    const start = f.rows ? f.rows.start : 0, count = f.rows ? f.rows.count : total, end = start + count - 1, box = h('div.rows', { role: 'group', 'aria-label': 'Rows this planting uses' });
    for (let i = 0; i < total; i++) {
      const on = i >= start && i <= end;
      box.append(h('button', { type: 'button', 'aria-pressed': String(on), title: `Row ${i + 1}`, onclick: () => {
        let a = start, b = end;
        if (!on) { a = Math.min(a, i); b = Math.max(b, i); } else if (count === 1) return; else if (i === a) a++; else if (i === b) b--; else { a = i; b = i; }
        const change = Rails.rowsChange(App.state.engine, p, a, b - a + 1, total);
        if (change) set(change, 'Change rows');
      } }, String(i + 1)));
    }
    return box;
  }

  // ── sowing: the one record that moves seed off the shelf ──
  const qty = (n, unit) => `${num(n, unit === 'g' ? 1 : 0)} ${unit === 'g' ? 'g' : unit}`;
  const dayY = d => day(d) + (E.validDate(d) && d.getFullYear() !== App.planYear() ? `, ${d.getFullYear()}` : '');   // a sowing recorded outside the plan's year says so
  /** A sowing counted as sown by later work, never recorded, whose seed is still in stock (#140): said on its row, panel and card alike. */
  const LATER_SAID = 'Counted as sown: later work is recorded. No seed was taken off stock for it.';
  /** What is on hand for a sowing, and what recording n of it would leave: said under a sowing's form, in the panel and on the card. */
  function onHandSays(s, n) {
    const lots = SL.lotsToUse(App.inventoryNow(), s.key, s.stockUnit), onHand = lots.reduce((k, l) => k + Number(l.quantity), 0), word = s.unit === 'g' ? 'g of seed' : s.unit, name = s.variety ? s.variety.name : s.crop.name;
    return !onHand ? `No ${s.unit === 'g' ? 'seed' : word} on hand ${s.variety ? 'for ' + name : 'with no variety chosen'}, so nothing comes off stock.`
      : n <= onHand ? `${qty(onHand, s.stockUnit)} on hand${lots.length > 1 ? ` in ${lots.length} lots, oldest used first` : ''}: ${qty(Math.round((onHand - n) * 1e6) / 1e6, s.stockUnit)} left after this.`
        : `Only ${qty(onHand, s.stockUnit)} on hand: the other ${qty(Math.round((n - onHand) * 1e6) / 1e6, s.stockUnit)} is recorded as used without a counted lot.`;
  }
  /** What a recorded sowing took, in words, from the planting's own record. */
  function sownText(s) {
    const mine = s.uses.filter(u => u && u.source === 'sowing' && u.unit === s.stockUnit), total = mine.reduce((n, u) => n + (+u.quantity || 0), 0), loose = mine.filter(u => !u.lotId).reduce((n, u) => n + (+u.quantity || 0), 0);
    if (!total) return 'No seed use was recorded with it.';
    const word = s.unit === 'g' ? 'g of seed' : s.unit;
    return loose >= total ? `${num(total, s.unit === 'g' ? 1 : 0)} ${word} used, none of it from a counted lot.` : `${num(total, s.unit === 'g' ? 1 : 0)} ${word} used${loose ? `, ${num(loose, s.unit === 'g' ? 1 : 0)} of them not from a counted lot` : ', all off stock'}.`;
  }
  /**
   * The sowing of one planting: a date and the seed used, recorded in one step, or what was recorded and a way to
   * take it back. Used in the inspector and beside a variety's plantings in the seed library.
   */
  function sowingBox(p) {
    const s = App.sowingOf(p);
    if (!s) return null;
    const seed = s.unit === 'seeds' || s.unit === 'g', act = s.kind === 'sow' || seed ? 'Sown' : 'Planted', word = s.unit === 'g' ? 'g of seed' : s.unit;
    const box = h('div.sow', { dataset: { sowing: p.id, state: s.done ? 'done' : s.sown ? 'later' : 'open' } });
    if (s.done) {
      return add(box, h('p.sow-done', h('b', `✓ ${act} ${dayY(E.s2d(s.done))}`), h('span', sownText(s))),
        h('button.btn.small', { type: 'button', dataset: { sow: 'back', hook: 'sow-back' }, onclick: () => {
          const done = App.takeBackSowing(p.id);
          if (done) toast(`${App.cropLabel(p)}: sowing taken back${done.returned ? ` · ${qty(done.returned, done.stockUnit)} returned to stock` : ''}${done.lost ? ` · ${qty(done.lost, done.stockUnit)} could not go back: that lot is gone` : ''}${done.restored ? ' · back on the day first planned' : ''}`, { label: 'Undo', run: App.undo });
        } }, 'Take it back'));
    }
    if (s.sown) {
      // seed counted in seeds or grams, closed by later work and never recorded: its seed can still be taken off stock here (#140)
      const l = root.LRFSowView.laterSowing(p);
      if (!l) return add(box, h('p.sow-done', h('span', 'Later work is already recorded for this planting, so its seed is no longer counted as still to sow.')));
      const day = h('input', { type: 'date', value: l.day, max: l.max, min: E.d2s(E.addDays(E.s2d(l.planned), 1 - SL.YEAR_DAYS)), 'aria-label': 'Sown on', dataset: { sow: 'date', hook: 'sow-later-date' } });
      const note = h('p.help', { dataset: { hook: 'sow-later-note' } }), tell = () => { const n = root.LRFSowView.laterAmount(l, amount.value); note.textContent = n == null ? root.LRFSowView.laterRefused(l) : onHandSays(s, n); };
      const amount = h('input', { type: 'number', min: 0, step: l.stockUnit === 'g' ? 'any' : 1, value: l.estimate, 'aria-label': `${word} used`, dataset: { sow: 'quantity', hook: 'sow-later-quantity' }, oninput: () => tell() });
      tell();
      return add(box, h('p.sow-done', { dataset: { hook: 'sow-later-said' } }, h('span', LATER_SAID)),
        h('div.sow-row', h('label', h('span', 'Sown on'), day), h('label', h('span', `${s.unit === 'g' ? 'Seed' : word.charAt(0).toUpperCase() + word.slice(1)} used${s.unit === 'g' ? ' (g)' : ''}`), amount),
          h('button.btn', { type: 'button', dataset: { hook: 'sow-later-take' }, onclick: () => root.LRFSowView.takeSeedOn(p.id, day.value, amount.value) }, 'Take off stock')), note);
    }
    const today = App.today();
    // a day a year or more before the plan's is almost always the wrong year typed: the calendar stops short of it, and the record refuses it
    const date = h('input', { type: 'date', value: today, max: today, min: E.validDate(s.planned) ? E.d2s(E.addDays(s.planned, 1 - SL.YEAR_DAYS)) : undefined, 'aria-label': `${act} on`, dataset: { sow: 'date' } });
    const used = h('input', { type: 'number', min: 0, step: s.stockUnit === 'g' ? 'any' : 1, value: s.estimate, 'aria-label': `${word} used`, dataset: { sow: 'quantity' }, oninput: () => says() });
    const note = h('p.help', { dataset: { sow: 'note' } });
    const readUsed = () => SL.typedAmount(s, used.validity && used.validity.badInput ? 'NaN' : used.value);
    const planLabel = s.stockUnit === 'g' ? `${Math.round(s.estimate * 1e6) / 1e6} g` : String(Math.round(s.estimate));
    const planBtn = h('button.btn.quiet.small', { type: 'button', hidden: true, dataset: { sow: 'planned', hook: 'sow-use-planned' }, onclick: () => { used.value = String(s.estimate); says(); used.focus(); } }, `Use planned ${planLabel}`);
    const recBtn = h('button.btn', { type: 'button', dataset: { sow: 'record' }, onclick: () => {
      const r = readUsed();
      if (!r.ok) { says(); return; }
      const done = App.recordSowing(p.id, { date: date.value, quantity: r.value });
      if (!done) return;
      const off = done.used.reduce((n, u) => n + u.quantity, 0);
      toast(`${App.cropLabel(p)} ${act.toLowerCase()} ${dayY(E.s2d(date.value))} · ${off ? `${qty(off, done.stockUnit)} off stock` : 'nothing off stock'}${done.untracked ? ` · ${qty(done.untracked, done.stockUnit)} not from a counted lot` : ''}${done.moved ? ` · ${num(done.moved.days)} day${done.moved.days === 1 ? '' : 's'} late, so it goes out as much later` : ''}${done.overlaps ? ` · it now overlaps ${done.overlaps === 1 ? 'another planting' : done.overlaps + ' plantings'}: see Loose ends` : ''}`, { label: 'Undo', run: App.undo });
    } }, 'Record');
    function says() {
      const r = readUsed();
      recBtn.disabled = !r.ok;
      planBtn.hidden = !r.blank;
      used.setAttribute('aria-invalid', String(!r.ok));
      note.textContent = r.ok ? `Planned for ${day(s.planned)}. ` + onHandSays(s, r.value) : r.why;
    }
    says();
    return add(box,
      h('div.sow-row', h('label', h('span', `${act} on`), date), h('label', h('span', `${s.unit === 'g' ? 'Seed' : s.unit.charAt(0).toUpperCase() + s.unit.slice(1)} used${s.unit === 'g' ? ' (g)' : ''}`), used), recBtn),
      note, planBtn);
  }

  // ── the jobs of one planting, each ticked on the day it was done ──
  let jobOpen = null;   // the job whose day is being typed: { id, kind }
  const JOB_WORDS = { potup: ['Pot up', 'Potted up'], harden: ['Harden off', 'Hardened off'], move: ['Move out', 'Moved out'], out: ['Pull out', 'Pulled out'] };
  /**
   * The schedule's first lines: sow, pot up, harden off, plant out, move out (and Pull out after harvest). A job done shows the day it was done and how
   * that sat against the plan. The job that uses the seed is recorded in the box below, with what was used; the others here.
   */
  function jobItems(p, r, c, sow, onlyOut = null) {
    const Week = root.LRFWeek, eng = App.state.engine, today = App.today(), seedDirect = sow && sow.kind === 'field' && (sow.unit === 'seeds' || sow.unit === 'g');
    const words = st => st.kind === 'sow' ? ['Sow in nursery', 'Sown in nursery'] : st.kind === 'field' ? (c.method === 'TP' ? ['Transplant', 'Transplanted'] : seedDirect ? ['Direct sow', 'Direct sown'] : ['Plant', 'Planted']) : JOB_WORDS[st.kind];
    const list = Week.steps(eng, p).filter(st => (onlyOut === true ? st.kind === 'out' : onlyOut === false ? st.kind !== 'out' : true));
    return list.map(st => {
      const w = words(st);
      const open = jobOpen && jobOpen.id === p.id && jobOpen.kind === st.kind && !st.done;
      const late = st.done ? (st.lateUncertain ? 'planned day unknown' : st.late > 0 ? `${num(st.late)} d late` : st.late < 0 ? `${num(-st.late)} d early` : '') : '';
      const lateTitle = st.done && st.lateUncertain ? 'The original planned sowing day was not recorded for this older entry.' : null;
      const pushed = !st.done && st.kind !== 'sow' && st.kind !== 'potup' && st.kind !== 'out' && (Week.pushed(p, 'sow') || Week.pushed(p, 'harden'));
      const save = input => {
        // a later step closes a sowing never recorded: said, and its seed offered, as Tasks does (one reading: js/sowview.js)
        const closes = root.LRFSowView.closesSowings([{ id: p.id, kind: st.kind, date: input.value }]), done = App.recordWork([{ id: p.id, kind: st.kind }], { date: input.value });
        if (!done) return;
        jobOpen = null;
        const said = closes.after();
        toast(`${App.cropLabel(p)}: ${w[1].toLowerCase()} ${dayY(E.s2d(input.value))}${said.text ? ` · ${said.text}` : ''}${done.moved.length ? ` · it goes out ${num(done.moved[0].days)} day${done.moved[0].days === 1 ? '' : 's'} later` : ''}${done.overlaps ? ` · it now overlaps ${done.overlaps === 1 ? 'another planting' : done.overlaps + ' plantings'}: see Loose ends` : ''}${done.planOfRecord ? ' · the plan as it stood is kept under Snapshots as the plan of record' : ''}`, said.actions);
      };
      const date = open ? h('input', { type: 'date', value: today, max: today, min: E.d2s(E.addDays(st.planned, 1 - root.LRFSeedLib.YEAR_DAYS)), 'aria-label': `${w[1]} on`, dataset: { job: 'date' }, onkeydown: e => { if (e.key === 'Enter') save(e.target); else if (e.key === 'Escape') { e.stopPropagation(); jobOpen = null; render(); } } }) : null;
      return h('li' + (st.done ? '.done' : st.passed ? '.passed' : ''), { dataset: { job: st.kind, state: st.done ? 'done' : st.passed ? 'passed' : 'open' } },
        h('span', st.done ? w[1] : w[0],
          st.kind === 'sow' && r.sowSet && !st.done ? h('button.btn.quiet.small.sow-own', { type: 'button', dataset: { hook: 'job-own-day' }, title: `You set this day. The plan works out ${day(r.sowDefault)}. Click to use the plan’s day.`, onclick: () => App.planSowings([p.id], null) }, 'your day') : null,
          late ? h('small.job-late', lateTitle ? { title: lateTitle } : null, late) : null,
          pushed ? h('small.job-late', { title: 'Its seedlings were sown or hardened off late, so the day moved with them. Edit “Transplant date” to choose another day.' }, `${num(pushed.days)} d later`) : null,
          st.passed ? h('small.job-late', 'no day recorded') : null,
          // the job that uses the seed, the bulbs or the plants is recorded below, with what was used
          !st.done && !st.passed && !st.seed && !open ? h('button.btn.small.job-tick', { type: 'button', dataset: { job: 'tick', hook: 'job-record' }, onclick: () => { jobOpen = { id: p.id, kind: st.kind }; render(); } }, 'record') : null,
          st.done && !st.seed ? h('button.btn.quiet.small.job-tick', { type: 'button', dataset: { job: 'back', hook: 'job-take-back' }, onclick: () => { const done = App.takeBackWork([{ id: p.id, kind: st.kind }]); if (done) toast(`${App.cropLabel(p)}: ${w[0].toLowerCase()} taken back${done.restored ? ' · back on the day first planned' : ''}`, { label: 'Undo', run: App.undo }); } }, 'take back') : null),
        open ? h('span.job-record', date, h('button.btn.small', { type: 'button', dataset: { job: 'save' }, onclick: () => save(date) }, 'Record'), h('button.icon-btn.job-x', { type: 'button', 'aria-label': 'Leave it', title: 'Leave it', onclick: () => { jobOpen = null; render(); } }, '×'))
          : h('b', day(st.done ? E.s2d(st.done) : st.planned)));
    });
  }

  // ── a planting that failed: marked here, on the day it happened. Its bed is free from that day, its harvest comes off the forecast, and it stays on record, greyed ──
  let failOpen = null;   // the planting whose day of failure is being chosen
  const dollars = UI.dollars;
  /** What marking it failed on a day would do, said before it is done. */
  function failSays(p, date) {
    const F = root.LRFForecast, x = App.previewFailed(p.id, date);
    if (x.why) return x.why;
    return [`Its bed is free from ${day(E.s2d(x.freeFrom))}${x.wasFree ? ` (it was held to ${day(E.addDays(E.s2d(x.wasFree), -1))})` : ''}`,
      x.units > 0 ? `${F.amount(x.units, x.unit, 'produce')} comes off the forecast${x.worth >= 0.5 ? `, ${dollars(x.worth)} of projected revenue` : ''}` : 'nothing comes off the forecast',
      x.tasks ? `${num(x.tasks)} task${x.tasks === 1 ? '' : 's'} leave${x.tasks === 1 ? 's' : ''} Tasks` : '',
      'it stays on record, greyed'].filter(Boolean).join(' · ') + '.' + pickBound(p);
  }
  /** Why the days before a recorded pick cannot be chosen (#768). */
  function pickBound(p) {
    const pick = App.failedRange(p)?.pick;
    return pick ? ` Picked on ${day(E.s2d(pick.date))}, so no earlier day can be chosen. If that entry is wrong, take it back in Record harvest.` : '';
  }
  function failWeekSpan(startStr, endStr) {
    const a = E.s2d(startStr);
    const b = E.s2d(endStr);
    if (!E.validDate(a) || !E.validDate(b)) return '—';
    if (a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth()) {
      return `${day(a)}–${b.getDate()}`;
    }
    if (a.getFullYear() === b.getFullYear()) {
      return `${day(a)}–${day(b)}`;
    }
    return `${day(a)}, ${a.getFullYear()}–${day(b)}, ${b.getFullYear()}`;
  }
  function failRiskAmount(n, item) {
    const F = root.LRFForecast;
    const w = F.unitWord(n, item.unit, item.group) || 'each';
    return `${num(n, 3)} ${w}`;
  }
  function failRiskSummaryNodes(item) {
    const lead = `${item.name} · ${failWeekSpan(item.week, item.end)}`;
    const demandParts = [];
    if (item.approved > 0) {
      demandParts.push(`${failRiskAmount(item.approved, item)} approved`);
    }
    if (item.requested > 0 || !demandParts.length) {
      demandParts.push(`${failRiskAmount(item.requested, item)} requested`);
    }
    const forecastText = `${failRiskAmount(item.forecast, item)} forecast`;
    const shortBase = `${failRiskAmount(item.gap, item)} short`;
    let shortSuffix = '';
    if (item.approved > 0 && item.requested > 0 && item.approvedLostCoverage) {
      shortSuffix = ` (${failRiskAmount(item.approvedGap, item)} approved short)`;
    } else if (item.beforeGap > 1e-9) {
      shortSuffix = ` (was ${failRiskAmount(item.beforeGap, item)})`;
    }
    const out = [h('b', lead)];
    for (const part of demandParts) {
      out.push(' · ', h('span.dpart', part));
    }
    out.push(' · ', h('span.dpart', forecastText), ' · ', h('span.fail-risk-short', h('span.dpart', shortBase), shortSuffix || null));
    return out;
  }
  function openRiskBuyers(item, onReview) {
    if (typeof onReview === 'function') onReview();
    if (!root.LRFHarvestView || typeof root.LRFHarvestView.openBuyerDemand !== 'function') return;
    const product = {
      key: item.product,
      cropId: item.cropId,
      name: item.name,
      unit: item.unit,
      group: item.group,
      ...(item.thing ? { thing: item.thing } : {})
    };
    root.LRFHarvestView.openBuyerDemand(product, item.week);
  }
  function failRiskReviewButton(item, provisional, onReview) {
    const title = provisional
      ? 'Preview only: reviewing buyers does not mark this planting failed'
      : 'Review weekly buyer demand for this crop and week';
    return h('button.link.fail-risk-review', {
      type: 'button',
      title,
      dataset: { hook: 'fail-buyer-review', product: item.product, week: item.week },
      onclick: () => openRiskBuyers(item, onReview)
    }, 'Review buyers');
  }
  function failRiskBlock(risks, options = {}) {
    if (!Array.isArray(risks) || !risks.length) return null;
    const provisional = options.provisional !== false;
    const onReview = options.onReview;
    const first = risks[0];
    const rest = risks.slice(1);
    const harvestedNote = item => (item.harvested > 0
      ? h('p.fail-risk-note', { dataset: { hook: 'fail-buyer-harvested' } },
        `${failRiskAmount(item.harvested, item)} marketable harvested this week (separate from forecast).`)
      : null);
    let more = null;
    if (rest.length) {
      const extraWeeks = new Set(rest.map(x => x.week)).size;
      const moreLabel = extraWeeks === rest.length
        ? `+ ${num(rest.length)} more week${rest.length === 1 ? '' : 's'} at risk`
        : `+ ${num(rest.length)} more gap${rest.length === 1 ? '' : 's'} at risk`;
      const items = rest.map(item => h('li.fail-risk-item', {
        dataset: { hook: 'fail-buyer-risk-item', product: item.product, week: item.week }
      },
      h('p.fail-risk-line', h('span', failRiskSummaryNodes(item))),
      harvestedNote(item),
      failRiskReviewButton(item, provisional, onReview)));
      more = h('details.fail-risk-more', { dataset: { hook: 'fail-buyer-more' } },
        h('summary', { dataset: { hook: 'fail-buyer-more-summary' } }, moreLabel),
        h('ul.fail-risk-list', items));
    }
    return h('div.fail-risk', {
      dataset: { hook: 'fail-buyer-risk', provisional: provisional ? 'true' : 'false' }
    },
    h('p.fail-risk-line', { dataset: { hook: 'fail-buyer-risk-first' } },
      h('span.fail-risk-dot', { 'aria-hidden': 'true' }),
      h('span', provisional ? h('span.fail-risk-tag', 'Preview · ') : null, failRiskSummaryNodes(first))),
    harvestedNote(first),
    h('div.fail-risk-acts', failRiskReviewButton(first, provisional, onReview)),
    more);
  }
  /** Provisional buyer-commitment gaps for a failure preview, or null when no commitment falls short. */
  function failBuyerRisk(p, date, options = {}) {
    const x = App.previewFailed(p.id, date);
    if (!x || x.why || !x.buyerRisks || !x.buyerRisks.length) return null;
    return failRiskBlock(x.buyerRisks, { ...options, provisional: true });
  }
  /** Current buyer-commitment gaps on an already-failed planting, or null when covered. */
  function failBuyerRiskNow(p, options = {}) {
    const risks = App.failedBuyerRisks ? App.failedBuyerRisks(p.id) : [];
    if (!risks || !risks.length) return null;
    return failRiskBlock(risks, { ...options, provisional: false });
  }
  function failSection(p) {
    if (p.failed && p.failed.on) {
      return h('section.insp-section.fail', { dataset: { hook: 'panel-failed' } },
        h('p.fail-said', h('b', `Failed ${UI.dayLong(E.s2d(p.failed.on)).replace(/, \d{4}$/, '')}`), ' · its bed is free from that day, nothing after it is picked, and its work is off Tasks.'),
        failBuyerRiskNow(p),
        h('button.btn.small', { type: 'button', dataset: { hook: 'panel-failed-back' }, onclick: () => {
          const done = App.markFailed(p.id, null);
          if (done) toast(`${App.cropLabel(p)} is no longer marked failed${done.overlaps ? ` · it now overlaps ${done.overlaps === 1 ? 'another planting' : done.overlaps + ' plantings'}: see Loose ends` : ''}`, { label: 'Undo', run: App.undo });
        } }, 'Take the mark off'));
    }
    const range = App.failedRange(p);
    if (!range) return null;
    if (failOpen !== p.id) return h('div.insp-actions.fail-way', h('button.btn', { type: 'button', dataset: { hook: 'panel-fail' }, title: 'It failed: its bed is free from the day you choose, and its harvest comes off the forecast. It stays on record.', onclick: () => { failOpen = p.id; render(); } }, 'Mark as failed…'));
    const says = h('p.help', { dataset: { hook: 'panel-fail-says' } });
    const riskHost = h('div.fail-risk-slot');
    const updateFail = value => {
      says.textContent = failSays(p, value);
      clear(riskHost);
      const risk = failBuyerRisk(p, value);
      if (risk) riskHost.append(risk);
    };
    const date = h('input', { type: 'date', value: range.hi, min: range.lo, max: range.hi, 'aria-label': 'Failed on', dataset: { hook: 'panel-fail-date' }, oninput: e => updateFail(e.target.value) });
    updateFail(range.hi);
    return h('section.insp-section.fail', { dataset: { hook: 'panel-fail-box' } },
      h('h3', 'Mark as failed'),
      h('div.sow-row', h('label', h('span', 'Failed on'), date),
        h('button.btn', { type: 'button', dataset: { hook: 'panel-fail-save' }, onclick: () => {
          const done = App.markFailed(p.id, date.value);
          if (!done) return;
          failOpen = null;
          toast(`${App.cropLabel(p)} marked failed ${day(E.s2d(done.date))} · its bed is free from then${done.units > 0 ? ` · ${root.LRFForecast.amount(done.units, done.unit, 'produce')} off the forecast` : ''}`, { label: 'Undo', run: App.undo });
        } }, 'Mark failed'),
        h('button.btn.quiet', { type: 'button', onclick: () => { failOpen = null; render(); } }, 'Cancel')),
      says,
      riskHost);
  }

  /**
   * How a transplanted planting is sown: whole rows of its tray, alone or as its share of a batch sown with others.
   * Set out to be read at a glance: what it is sown in, the batch's figures, this planting's share, then the allowances.
   */
  function sowingNote(r, p) {
    const w = r && r.sowing, Sow = root.LRFSowing;
    if (!w || !Sow || w.error) return null;
    const batch = w.batch || w, members = (w.memberIds || []).length, g = batch.trayGroup, pots = batch.medium === 'pots', wool = batch.medium === 'rockwool';
    const fig = (label, value) => h('div.sow-fig', h('span', label), h('b', value));
    const figs = [fig('Seeds', num(batch.seeds))];
    if (pots) figs.push(fig('Pots', num(batch.cells)));
    else {
      figs.push(Number.isInteger(batch.rowsSown) && (g || batch.mode === 'row') ? fig(`Rows of ${num(batch.tray.columns)}`, num(batch.rowsSown)) : fig('Cells', num(batch.cells)));
      // where trays are shared, the batch's own count is a fraction of the lot's: show the trays the lot stands in
      figs.push(fig(`${wool ? 'Sheets' : 'Trays'}${g ? ' (shared)' : ''}`, num(g ? g.trays : batch.trays)));
    }
    const others = g ? g.parts.length - 1 : 0;
    const trays = p && root.LRFTrayMapView ? root.LRFTrayMapView.plantingTrays(p.id) : null;
    const rounding = batch.mode === 'row' ? 'whole rows' : batch.mode === 'half' ? 'half trays' : batch.mode === 'tray' ? 'whole trays' : '';
    const bench = p && !r.tw && r.sow && !r.established && !p.done?.harden && r.field > r.sow;
    const choice = p?.raisedOutside == null ? 'crop' : p.raisedOutside ? 'outside' : 'cover';
    const location = bench && field('Seedling bench', h('select', { onchange: ev => {
      const v = ev.target.value, outside = v === 'crop' ? null : v === 'outside';
      if (!App.updatePlanting(p.id, { raisedOutside: outside }, v === 'crop' ? 'Use the crop’s seedling bench' : outside ? 'Raise outdoors from sowing' : 'Raise under cover')) ev.target.value = choice;
    } }, [['crop', `Crop · ${r.c.raisedOutside ? 'Outdoor' : 'Under cover'}`], ['cover', 'Under cover'], ['outside', 'Outdoor']].map(([value, label]) => h('option', { value, selected: choice === value }, label))),
    App.state.engine.raisedOutside(r) ? 'Raised outdoors from sowing. No hardening off needed.' : null);
    return h('div.sow-how', { id: 'sowHow' },
      location,
      h('p.sow-head', h('b', pots ? 'Sown in pots' : batch.tray.name), w.shared ? h('span.sow-tag', `one batch · ${num(members)} plantings of this variety`) : null),
      h('div.sow-figs', figs),
      // where its rows stand in the day's trays, as the Nursery's tray map draws them; a button to that tray
      trays ? h('div.sow-trays', { dataset: { hook: 'card-trays' } }, trays) : null,
      w.shared ? h('p.sow-share', h('span', 'This planting’s share'), h('b', `${num(w.cells)} ${pots ? 'pots' : 'cells'}`), h('b', `${num(w.seeds)} seeds`)) : null,
      g ? h('p.sow-with', wool ? `The ${g.trays === 1 ? 'sheet is' : 'sheets are'} shared with ${num(others)} other tower sowing${others === 1 ? '' : 's'} made that day.`
        : `The ${g.trays === 1 ? 'tray is' : 'trays are'} shared with ${num(others)} other ${others === 1 ? 'variety' : 'varieties'} of this crop sown that day.`) : null,
      rounding ? h('p.sow-foot', `${num(batch.buffer)}% extra · ${num(batch.germination * 100)}% germination · rounded up to ${rounding}`) : null);
  }

  /**
   * A batch of live trays. Its trays, days and dates belong to the weekly demand it was made from, so it is shown, not edited:
   * what can be said here is what was sown (the variety, and the day it happened).
   */
  function renderTrayBatch(host, p, r, again = render) {
    const eng = App.state.engine, T = root.LRFTrays, c = r.c, color = eng.cropColor(c), name = T.short(c.name);
    const plan = p.liveTray ? (App.state.plan.liveTrayPlans || []).find(x => x.id === p.liveTray.planId) : null, row = plan ? plan.rows.find(x => x.id === p.liveTray.rowId) : null;
    const v = eng.variety(p.varietyId), price = eng.priceOf(p, c, v), sown = !!(p.done && p.done.sow);
    const mates = plan && row ? App.state.plan.plantings.filter(q => q.liveTray && q.liveTray.planId === plan.id && q.liveTray.rowId === row.id).length : 1;
    const varieties = eng.varietiesOf(p.cropId), variety = h('select', { id: 'fVariety', onchange: async e => {
      const id = e.target.value || null, label = id ? eng.variety(id).name : 'No variety';
      if (plan && row) { const done = await App.saveTrays(`${label} for ${name}`, { ...plan, rows: plan.rows.map(x => x.id === row.id ? { ...x, varietyId: id } : x) }); if (done && !done.unchanged) toast(`${label} for every ${name} batch not yet sown`, { label: 'Undo', run: App.undo }); else again(); }
      else if (!App.updatePlanting(p.id, { varietyId: id, variety: null }, 'Change variety')) again();
    } }, h('option', { value: '' }, 'No variety chosen'));
    if (v && !varieties.includes(v)) variety.append(h('option', { value: v.id, selected: true }, `${v.name} (retired)`));
    for (const x of varieties) variety.append(h('option', { value: x.id, selected: x.id === p.varietyId }, x.name));
    const money = n => Number(n || 0).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: Number.isInteger(+n) ? 0 : 2 });
    add(host,
      h('header.insp-head.planting', { style: { '--crop': color } },
        root.LRFThumbs.el({ varietyId: p.varietyId, cropId: p.cropId, color, label: name, size: 64, cls: 'head' }),
        h('p.eyebrow', 'Live tray batch'), h('h2', name),
        h('button.link', { type: 'button', dataset: { hook: 'panel-live-trays' }, onclick: () => root.LRFTraysView.open('live') }, plan ? plan.name : 'Live trays'),
        h('button.icon-btn.close', { type: 'button', 'aria-label': 'Close', onclick: () => App.select(null) }, '×')),
      h('section.insp-section',
        h('div.stats', stat('Trays', num(r.len)), stat('Days', num(c.dtm)), stat('Expected', money(r.len * price))),
        h('ol.schedule',
          h('li' + (sown ? '.done' : ''), h('span', sown ? 'Sown' : 'Sow'), h('b', UI.dayLong(r.field).replace(/, \d{4}$/, ''))),
          h('li', h('span', 'Ready'), h('b', UI.dayLong(r.first).replace(/, \d{4}$/, '')))),
        h('p.help', plan ? `From the weekly demand in ${plan.name}${sown ? '. It is sown, so it stays as recorded whatever the demand becomes.' : ': trays, days and dates are set there, and this batch follows them.'}` : 'This batch is not tied to a demand plan.'),
        h('button.btn', { type: 'button', id: 'fToLive', onclick: () => root.LRFTraysView.open('live') }, 'Open Live trays, in Nursery')),
      varieties.length || v ? h('section.insp-section.form', field('Variety sown', variety, plan && row && mates > 1 ? `Applies to all ${num(mates)} ${name} batches not yet sown, so their seed comes off that variety’s stock.` : null)) : null,
      App.sowingOf(p) ? h('section.insp-section', h('h3', 'Sowing'), sowingBox(p)) : null,
      plan ? null : h('div.insp-actions', h('button.btn.danger', { type: 'button', onclick: () => App.removePlantings([p.id]) }, 'Remove batch')));
  }
  /** What a planting is expected to give, and whose figure that rests on: its own, or the list's. */
  function yieldLine(eng, p, r) {
    const y = eng.yieldOf(p, r);
    if (!y || r.rack) return null;
    const F = root.LRFForecast, personal = F.useOf(eng, p).personal, unit = y.unit === 'each' ? '' : ' ' + y.unit, parts = eng.soldOf(p, r, y), basis = y.rowsFor ? `a foot of a bed of ${num(y.rowsFor)} row${y.rowsFor === 1 ? '' : 's'}` : eng.perSaid(y.basis);
    // a figure that says its rows, or its spacing (E2d): what holds is the row-foot, and the line says so
    const held = y.rowsFor ? `: ${num(y.perRowFt, 3)}${unit} a row-foot × ${num(r.rows)} row${r.rows === 1 ? '' : 's'} × ${num(r.physicalLength, 1)} ft` : y.inRowFor && y.scale !== 1 ? `: typed for a plant ${num(y.inRowFor, 1)} in apart, and held a row-foot at this planting’s ${num(r.inRow, 1)} in` : '';
    const whose = y.own ? `its own yield, ${num(y.per, 2)}${unit} from ${basis}: “See what differs…” on Crop data, under Check, lets it follow its crop` : y.by === 'default' ? (y.set ? 'the crop’s own yield, not yet set on Crop data' : 'no yield is set for this crop') : `Crop data’s yield for ${y.by === 'variety' ? 'the variety' : 'the crop'}${held}`;
    const how = y.pattern === 'weekly' ? `${num(y.perWeek, 2)}${unit} a week from ${basis}` : y.pattern === 'once' ? 'all at once' : '';
    // a planting that feeds more than one thing its crop sells: each thing in its own unit, at its own price
    if (parts) return h('p.help', { id: 'fYieldLine', dataset: { things: String(parts.length) } }, `Expected: ${parts.map(x => `${x.thing ? x.name + ', ' : parts.length > 1 ? r.c.name + ', ' : ''}${F.amount(x.units, x.unit, 'produce')}${x.age && x.age.season < 3 ? (x.age.season === 0 ? ' (none: before the stand is planted)' : ` (${num(x.age.share, 1)}%, its ${ORD[x.age.season]} season)`) : ''}${!personal && x.price > 0 ? ` at $${num(x.price, 2)}, ${'$' + Math.round(x.units * x.price).toLocaleString('en-US')}` : ''}`).join('; ')}${personal ? ', for personal use: not counted as revenue' : ''}. ${r.c.name} sells more than one thing: each is worked out from its own figures on Crop data.`);
    return h('p.help', { id: 'fYieldLine' }, `Expected: ${F.amount(y.units, y.unit, 'produce')}${personal ? ', for personal use: not counted as revenue' : y.price > 0 ? ` at $${num(y.price, 2)}, ${'$' + Math.round(y.units * y.price).toLocaleString('en-US')}` : ''}. From ${whose}${how ? ` (${how})` : ''}${standSaid(y.age)}.${r.c.harvestBy === 'list' ? ' Harvest days are set on Crop data.' : ''}`);
  }
  /** What a young stand's share does to the Expected line (E2c part 2): nothing for a mature stand or one with no year typed. */
  const standSaid = age => !age || age.season >= 3 ? '' : age.season === 0 ? ': none of it, before the stand is planted' : `: ${num(age.share, 1)}% of it, in the stand’s ${age.season === 1 ? 'first' : 'second'} season`;

  // ── the year a cane stand was planted (E2c part 2): its own block, in a planting's panel and in the bed's season (card.js) ──
  // A box only he can fill, for a planting of a perennial crop. Empty is a mature stand, as before. Typed, a young stand gives the
  // share of a mature stand's yield its crop's card gives for its season; a planting with a yield of its own keeps it as typed.
  const STAND_WORDS = [['Stand planted in', 'The year this stand went into its bed. A stand gives less while it is young: how much, the year it is planted and the year after, is on its crop’s sheet of Crop data. From the third year it gives all of it. Empty: a mature stand, as before.']];
  /** What is so of this stand, in a line under its box: nothing to hide, and nothing said where there is nothing to say. */
  function standSays(eng, p, r) {
    const y = eng.yieldOf(p, r), age = eng.standAge(p, r);
    if (y && y.own) return 'It carries a yield of its own, which stands: no share is taken from it.';
    if (!age) return 'Yours to type. Empty: a mature stand.';
    // each part that is picked in another year than the crop's own line says its own season and share; one picked before the stand
    // is planted says so with its date (the chat that holds the build, on Codex's Zoom Out of #83): the figures and the words agree
    const own = age.season === 0 ? `First picked ${dayYear(r.first)}, before the stand is planted (${age.year}): none counted that year.`
      : age.season >= 3 ? 'A mature stand: all of its yield.' : `Its ${ORD[age.season]} season: ${num(age.share, 1)}% of a mature stand’s yield.`;
    return [own, ...partsSaid(eng, p, r)].join(' ');
  }
  const ORD = ['', 'first', 'second', 'third'];
  /** A day with its year where the year is not the plan's. */
  const dayYear = d => d.getFullYear() === App.planYear() ? day(d) : `${day(d)}, ${d.getFullYear()}`;
  /** What else a stand's crop sells that is picked in another year than its own line, and so takes another share: each said. */
  function partsSaid(eng, p, r) {
    const y = eng.yieldOf(p, r), parts = (eng.soldOf(p, r, y) || []).filter(x => x.thing && x.age && y && y.age && x.age.season !== y.age.season);
    return parts.map(x => x.age.season === 0 ? `${x.name} first picked ${dayYear(x.first)}, before the stand is planted (${x.age.year}): none counted that year.`
      : `${x.name}, first picked ${dayYear(x.first)}: its ${ORD[Math.min(3, x.age.season)]} season, ${x.age.season >= 3 ? 'all of it' : `${num(x.age.share, 1)}%`}.`);
  }
  /** The box itself: a year, sent through App.setPlantedIn. `cls` is the caller's own part (the panel's field, the card's box). */
  function standBox(eng, p, r, { id, name, disabled, onFail } = {}) {
    const input = h('input', { type: 'number', id: id || null, name: name || null, min: 1900, max: Math.max(r.first.getFullYear(), Number.isInteger(p.plantedIn) ? p.plantedIn : 0), step: 1, value: Number.isInteger(p.plantedIn) ? p.plantedIn : '', placeholder: 'year',
      disabled: !!disabled, dataset: { hook: 'stand-year', planting: p.id }, title: 'The year this stand was planted. Empty: a mature stand.',
      onchange: e => { if (!App.setPlantedIn(p.id, e.target.value) && onFail) onFail(); } });
    return input;
  }
  function standField(eng, p, r) {
    if (!eng.isPerennial(r.c) || r.rack) return null;
    return h('div.field', { id: 'fStandField' }, h('div.field-head', h('label', { for: 'fStand', dataset: { hook: 'stand-label' } }, 'Stand planted in'),
      UI.help(null, null, STAND_WORDS, { label: 'What Stand planted in means', hook: 'stand-help', card: { hook: 'stand-help-card' } })),
      standBox(eng, p, r, { id: 'fStand', onFail: () => render() }), h('small', { dataset: { hook: 'stand-said' } }, standSays(eng, p, r)));
  }
  /** Why a planting has no harvest, in a few words: the frost, a failure or a clear before its first day, or a harvest period that ends first. */
  const noHarvestWhy = r => (r.frostCut ? `frost ${day(r.frostCut.day)}` : r.failed ? `failed ${day(E.s2d(r.failed))}` : r.actualClear && r.actualClear < r.first ? `cleared ${day(r.actualClear)}` : `harvest ends ${day(r.last)}`);
  /**
   * The Schedule's lines for its own harvest: its first and last day, or, where the engine gives it no day to pick (harvestDays 0),
   * one line that says so and why, in place of a first harvest after its bed is free (#153; the Timeline says "no harvest" too).
   */
  function harvestItems(eng, p, r) {
    if (!(r.harvestDays > 0)) return h('li', { dataset: { hook: 'schedule-first', none: '1' } }, h('span', 'No harvest'), h('b', noHarvestWhy(r)));
    return [h('li', { dataset: { hook: 'schedule-first' } }, h('span', eng.soldOf(p, r)?.some(x => x.ahead) ? 'Days to harvest' : 'First harvest'), h('b', day(r.first))),
      h('li', h('span', 'Last harvest'), h('b', day(r.last)))];
  }
  /** Lines of the Schedule for what it sells that is first picked before its days to harvest (E2c part 2): before the planting's own
   *  first harvest, which then reads "Days to harvest", so that the Schedule stays in order and names each day for what it is. */
  function earlyPicks(eng, p, r) {
    // in date order, the earliest first; on one day, the one picked more days early first
    // kept whenever days before are asked, even where none can apply, so that the number is never silently lost (Codex on #83)
    return (eng.soldOf(p, r) || []).filter(x => x.asked).sort((a, b) => a.first - b.first || (b.ahead || 0) - (a.ahead || 0)).map(x => h('li', { dataset: { hook: 'early-pick', thing: x.thing } }, h('span', `${x.name} from`), h('b', `${dayYear(x.first)}${early(eng, p, r, x)}`)));
  }
  /** Where a planting goes into its bed fewer days before its days to harvest than the card's days before: said, not hidden. */
  function early(eng, p, r, x) {
    const ahead = x.ahead || 0, said = [];
    if (ahead < x.asked) said.push(ahead ? `${ahead} of ${x.asked} days early: in its bed ${dayYear(r.field)}` : `${x.asked} days early asked; none can apply: in its bed ${dayYear(r.field)}, first picked with ${r.c.name}`);
    if (x.age && x.age.season === 0) said.push(`before the stand is planted (${x.age.year}): none counted that year`);
    return said.length ? ` (${said.join('; ')})` : '';
  }

  // ── several varieties in one bed (stage c of the bed panel build) ──
  // Under Variety, "Several varieties…" opens the crop's varieties to tick. Each one ticked becomes a planting of its own
  // beside this one, same date and same choices, and the bed is shared in equal parts. What that comes to is said first.
  let several = null;   // { id: the planting, picked: Set of variety ids, by: 'length' | 'rows' }
  function severalBox(eng, p, r, varieties, again = render) {
    const mates = Rails.mates(eng, p), inBed = new Set(mates.filter(x => x.p.cropId === p.cropId).map(x => x.p.varietyId || '')), by = several.by;
    // The panel is drawn afresh at every tick. The list of varieties scrolls inside it, and a list drawn afresh starts at its
    // top: so where it stood is read first and given back, and the box that was ticked keeps the keyboard.
    const redraw = () => {
      const was = $('mixPickList'), at = was ? was.scrollTop : 0, on = document.activeElement && was && was.contains(document.activeElement) ? document.activeElement.dataset.variety : null;
      again();
      const now = $('mixPickList');
      if (!now) return;
      now.scrollTop = at;
      const tick = on ? [...now.querySelectorAll('input[data-variety]')].find(i => i.dataset.variety === on) : null;
      if (tick) tick.focus({ preventScroll: true });
    };
    const row = v => {
      const here = v.id === p.varietyId, there = !here && inBed.has(v.id), tick = h('input', { type: 'checkbox', checked: here || there || several.picked.has(v.id), disabled: here || there, dataset: { variety: v.id },
        onchange: e => { if (e.target.checked) several.picked.add(v.id); else several.picked.delete(v.id); redraw(); } });
      return h('label', tick, root.LRFThumbs.el({ varietyId: v.id, cropId: p.cropId, color: eng.cropColor(r.c), label: v.name, size: 26, cls: 'key' }), h('span', v.name, here ? h('small', ' · this planting') : there ? h('small', ' · in the bed') : null));
    };
    const picked = [...several.picked].filter(id => varieties.some(v => v.id === id)), plan = picked.length ? App.planVarieties(p.id, picked, by) : null;
    const says = !picked.length ? 'Tick the varieties to grow beside this one. Nothing changes until you press Divide the bed.'
      : plan.no ? plan.no
        : `${App.bedLabel(plan.bed)}: ${num(plan.n)} plantings, ${by === 'rows' ? `${num(plan.rows.count)} of ${num(plan.rows.total)} rows each` : `${num(plan.len, 1)} ft each of ${num(r.cap, 1)}`}. ${r.c.vname || r.c.name} goes from ${num(plan.plants[0])} plants to ${num(plan.plants[1])}. The same date for all.`;
    const seg = (value, text) => h('button', { type: 'button', 'aria-pressed': String(by === value), dataset: { by: value }, onclick: () => { several.by = value; redraw(); } }, text);
    return h('div.mix-pick', { id: 'mixPick' },
      h('b', 'Several varieties in this bed'),
      h('div.mix-pick-list', { id: 'mixPickList' }, varieties.map(row)),
      r.rows >= 2 && r.rows <= 12 ? h('div.seg', { id: 'mixBy', role: 'group', 'aria-label': 'How the bed is shared' }, seg('length', 'Along the bed'), seg('rows', 'By rows')) : null,
      h('p.mix-pick-says' + (plan && plan.no ? '.bad' : ''), { id: 'mixSays' }, says),
      h('div.mix-pick-acts', h('button.btn.primary', { type: 'button', id: 'mixDivide', disabled: !plan || !!plan.no, onclick: () => { const added = App.addVarieties(p.id, picked, by); if (added) several = null; again(); } }, 'Divide the bed'),
        h('button.btn', { type: 'button', id: 'mixCancel', onclick: () => { several = null; again(); } }, 'Cancel')));
  }
  /** Who a planting shares its bed with, and a way back to equal shares. */
  function matesBox(eng, p) {
    const mates = Rails.mates(eng, p);
    if (mates.length < 2) return null;
    const size = x => x.rect && x.rect.rows && x.rect.rows.count < x.rect.rows.total ? `${num(x.rect.rows.count)} of ${num(x.rect.rows.total)} rows` : `${num(x.r.physicalLength, 1)} ft`;
    // Standing together is not always sharing: where their ground crosses, the bed is booked twice (it waits under To settle).
    // That is said as what it is, and equal shares are offered as one more way to settle it, not as a tidy-up.
    const twice = eng.conflicts(p, eng.calc(p)).some(o => !o.rest);
    if (twice) return h('div.field', { id: 'fMatesField', dataset: { twice: '1' } }, h('span', `Booked into the same ground in ${App.bedLabel(eng.bedOf(p.bedId))}`),
      h('ul.mix-mates', { id: 'fMates' }, mates.map(x => h('li', { dataset: { mate: x.p.id } }, x.p.id === p.id ? h('b', `${App.cropLabel(x.p)} (this one)`) : h('button.link', { type: 'button', dataset: { hook: 'panel-mate' }, onclick: () => App.select({ type: 'planting', id: x.p.id }) }, App.cropLabel(x.p)), h('span', size(x))))),
      h('small', 'They are in the ground on the same days. Share the bed between them, or settle it by date under To settle.'),
      h('button.btn.small', { type: 'button', id: 'fEqual', dataset: { hook: 'panel-equal' }, title: 'Each takes an equal share of the bed, so it is no longer booked twice. Plant counts follow the feet; no date changes.', onclick: () => App.equalShares(p.id) }, 'Share the bed between them'));
    return h('div.field', { id: 'fMatesField' }, h('span', `Shares ${App.bedLabel(eng.bedOf(p.bedId))} with`),
      h('ul.mix-mates', { id: 'fMates' }, mates.map(x => h('li', { dataset: { mate: x.p.id } }, x.p.id === p.id ? h('b', `${App.cropLabel(x.p)} (this one)`) : h('button.link', { type: 'button', dataset: { hook: 'panel-mate' }, onclick: () => App.select({ type: 'planting', id: x.p.id }) }, App.cropLabel(x.p)), h('span', size(x))))),
      h('small', 'On the map, push an end into its neighbour to move the line between them.'),
      h('button.btn.small', { type: 'button', id: 'fEqual', dataset: { hook: 'panel-equal' }, title: 'Each takes an equal share of the bed. Plant counts follow the feet; no date changes.', onclick: () => App.equalShares(p.id) }, 'Make them equal'));
  }

  // ── what a change to a planting's own boxes writes: one function for each, used by this panel and by the card (card.js) ──
  // Each gives [the change, its label] for App.updatePlanting, or null where the value cannot be taken (a date that is no date).
  const edit = {
    date: value => (E.validDate(E.s2d(value)) ? [{ date: value }, 'Change date'] : null),
    variety: id => [{ varietyId: id || null, variety: null }, 'Change variety'],
    /** The share of its bed, from what is typed in the length box: empty or the whole bed's length gives the whole bed back. */
    length(eng, p, raw) {
      const r = eng.calc(p), f = eng.footprint(p, r), n = +raw, lengthKey = r.rack ? 'trays' : 'ft';
      if (!f) return [{ [lengthKey]: n > 0 && n < r.cap ? n : null }, 'Change length'];
      if (r.layout) return [{ ft: Math.min(n > 0 ? n : r.cap, r.cap - r.layout.startFt) }, 'Change length'];
      if (!(n > 0) || n >= r.cap) return [{ ft: null, startFt: null }, 'Change length'];
      return [{ ft: n, startFt: Math.min(f.a0, r.cap - n) > 0 ? Math.min(f.a0, r.cap - n) : null }, 'Change length'];
    },
    dtm(p, raw) { const n = Math.round(+raw); return [n > 0 ? { dtm: n, timingMode: 'manual' } : { dtm: null, timingMode: p.timingMode === 'manual' ? null : p.timingMode }, 'Change days to harvest']; },
    // a last day of its own (harvestEnd) stands over any count of days in the engine, so a count set after it takes it off
    hw: raw => [{ ...(raw === '' ? { hw: null, harvestMode: null } : { hw: Math.max(0, Math.round(+raw)), harvestMode: 'window' }), harvestEnd: null }, 'Change harvest days'],
    /**
     * How many days it is picked, for the crop card's day, pull, figure and sentence. The engine reads a count of days as the whole
     * harvest, so a harvest already cut short (picked to the season's end, a last day of its own, the frost) is given its last day
     * instead: it then gives the share picked, and stands past the frost. A whole one takes the count, and so does a crop cleared in
     * one day, which the frost takes nothing from; the day stands beside the count where the frost would stop it. Emptied: Crop data's.
     */
    picked(eng, p, raw) {
      const r = eng.calc(p), said = 'Change harvest days';
      if (raw === '' || !r) return edit.hw('');
      const days = Math.max(0, Math.round(+raw)), last = { harvestEnd: E.d2s(E.addDays(r.first, days - 1)) };
      const cleared = r.frostCut && !p.harvestEnd && eng.sellRule(p.cropId).pattern === 'once';
      if (!cleared && (r.harvestMode === 'season' || p.harvestEnd || r.frostCut)) return [last, said];
      const [count] = edit.hw(days), tried = eng.evaluate({ ...p, ...count });
      return [tried && tried.frostCut ? { ...count, ...last } : count, said];
    },
  };

  /** Where a planting's days to harvest come from, in a line: the list, the supplier's figure, its own, or the crop's default.
   *  Said in its panel and in its card's row. */
  function daysSaid(eng, p, r) {
    const c = r.c, timing = c.catalogTiming || {}, v = eng.variety(p.varietyId);
    const dtmSource = timing.activeMode === 'catalog' ? `From the supplier's ${timing.printed}-day figure${timing.conversion === 'seed-minus-nursery' ? `, less ${timing.nurseryDays} nursery days` : timing.conversion === 'direct-less' ? `, which is for seed sown in place: ${timing.off} days less as a transplant` : ''}.${timing.basisBy === 'guess' ? ' What those days are counted from is a guess from the wording of the supplier’s page: set it on Crop data.' : ''}`
      : p.dtm > 0 ? 'Its own days. Empty the box to follow Crop data.' : v && v.dtm > 0 ? 'Your figure for this variety.' : 'Crop default. Set your own on Crop data.';
    const fromList = c.assumed ? `From Crop data: ${c.assumed.level === 'variety' ? (c.vname || 'this variety') : c.name}, ${root.LRFCropCheck.LABEL[c.assumed.env].toLowerCase()}${c.assumed.off ? `. ${c.assumed.typed} days from ${c.assumed.basis === 'direct' ? 'direct sowing' : 'sowing'}, less ${c.assumed.off}` : ''}.` : null;
    return fromList || dtmSource;
  }
  /** Which of the crop's things it is grown for: asked only where two things come out of one bed of this crop, and this planting is
   *  shared out. Null where it is not asked. In its panel and in its card's row. */
  function givesPart(eng, p, r) {
    const c = r.c;
    const shared = eng.thingsOf(p.cropId).filter(t => t.counts && t.from === 'bed'), givesNow = p.gives === 'first' || shared.some(t => t.id === p.gives) ? p.gives : 'both';
    const givesBtn = (value, text) => h('button', { type: 'button', 'aria-pressed': String(givesNow === value), dataset: { gives: value }, onclick: () => { if (givesNow !== value) App.setGives(p.id, value === 'both' ? null : value); } }, text);
    return shared.length && (p.gives || eng.soldOf(p, r)) ? h('div.field', { id: 'fGivesField' }, h('span', 'This planting is for'),
      h('div.seg', { id: 'fGives', role: 'group', 'aria-label': 'This planting is for', dataset: { gives: givesNow } }, givesBtn('both', shared.length > 1 ? 'All, by shares' : 'Both, by shares'), givesBtn('first', c.name), ...shared.map(t => givesBtn(t.id, t.name))),
      h('small', givesNow === 'both' ? `${c.name} sells more than one thing out of a bed. This planting gives each its share, as set on Crop data.` : `The whole of this planting is counted as ${givesNow === 'first' ? c.name : shared.find(t => t.id === givesNow).name}, with that product’s yield, price and picking. Dates do not move.`)) : null;
  }

  function renderPlanting(host, p) {
    const eng = App.state.engine, r = eng.calc(p);
    if (!r) { host.append(h('p.note', 'This planting cannot be calculated. Its saved data is kept.'), h('button.btn.danger', { type: 'button', onclick: () => App.removePlantings([p.id]) }, 'Remove planting')); return; }
    if (eng.isPool(r.b)) { renderTrayBatch(host, p, r); return; }
    const bed = r.b, c = r.c, color = eng.cropColor(c), through = eng.occupancyThrough(p, r), f = eng.footprint(p, r);
    const fromBedSeason = App.state.sel?.fromBedSeason;
    const v = eng.variety(p.varietyId), sow = App.sowingOf(p);
    const set = (change, label) => { if (!App.updatePlanting(p.id, change, label)) render(); };

    // Variety
    const varieties = eng.varietiesOf(p.cropId), variety = h('select', { id: 'fVariety', onchange: e => set(...edit.variety(e.target.value)) }, h('option', { value: '' }, 'No variety chosen'));
    if (v && !varieties.includes(v)) variety.append(h('option', { value: v.id, selected: true }, `${v.name} (retired)`));
    for (const x of varieties) variety.append(h('option', { value: x.id, selected: x.id === p.varietyId }, x.name));
    if (several && several.id !== p.id) several = null;
    const canMix = eng.isSoilBed(bed) && varieties.length >= 2;
    // Space
    const space = h('select', { id: 'fSpace', onchange: e => { if (!App.place({ plantingId: p.id }, e.target.value, E.s2d(p.date), { noSwap: true })) render(); } });
    for (const garden of App.state.plan.gardens) {
      const options = App.state.plan.beds.filter(b => b.gardenId === garden.id && b.active !== false && (b.id === bed.id || eng.spaceKind(b) === eng.spaceKind(bed)));
      if (!options.length) continue;
      const group = h('optgroup', { label: garden.name });
      for (const b of options) group.append(h('option', { value: b.id, selected: b.id === bed.id }, `${garden.name} · ${eng.isTower(b) ? 'Tower ' : ''}${b.bed}`));
      space.append(group);
    }
    const lengthKey = r.rack ? 'trays' : 'ft', whole = !(p[lengthKey] > 0) || (!r.layout && r.physicalLength >= r.cap);
    const setLength = raw => set(...edit.length(eng, p, raw));
    const split = f && f.rows && f.rows.count < f.rows.total, totalRows = f ? (f.rows ? f.rows.total : r.rows) : 0;
    const whereText = !f ? null : r.partial || split ? `Feet ${num(f.a0, 1)}–${num(Math.min(f.a1, r.cap), 1)} of ${num(r.cap, 1)}. Drag its ends on the map to change them.` : 'Whole bed. Shorten it here, or drag its ends on the map, to share the bed.';
    // Whom it is grown for: a flag, which follows the bed (and the bed its garden) until it is set here.
    const F = root.LRFForecast, use = F.useOf(eng, p), bedUse = F.useOfBed(eng, bed);
    const useBtn = (value, text) => h('button', { type: 'button', 'aria-pressed': String(use.use === value), dataset: { use: value }, onclick: () => { if (use.use !== value) App.setUse('planting', [p.id], value); } }, text);
    // What the two words mean is behind "?" beside the label (his choice of Nov 18, 09:20); under the switch stands only what is so of
    // this planting, and nothing while it follows the default
    const useHelp = use.by === 'planting' ? `Set on this planting. Its bed is ${bedUse.personal ? 'for personal use' : 'commercial'}.`
      : use.by === 'default' ? null
        : `Follows ${use.by === 'bed' ? 'its bed' : (eng.gardenOf(bed) || {}).name || 'its garden'}, which is ${use.personal ? 'for personal use' : 'commercial'}.`;
    const useField = h('div.field', { id: 'fUseField' }, h('div.field-head', h('span', { dataset: { hook: 'use-label' } }, 'Grown for'), UI.help(null, null, USE_WORDS, { label: 'What Grown for means', hook: 'use-help', card: { hook: 'use-help-card' } })),
      h('div.seg', { id: 'fUse', role: 'group', 'aria-label': 'Grown for', dataset: { use: use.use, by: use.by } }, useBtn('commercial', 'Commercial'), useBtn('personal', 'Personal use')), useHelp ? h('small', { dataset: { hook: 'use-said' } }, useHelp) : null);
    const givesField = givesPart(eng, p, r);
    const mat = r.bulbs ? eng.startedFrom(p, r.c) : null;
    const matLabel = mat === 'piece' ? 'Seed pieces' : mat === 'clove' ? 'Cloves' : 'Bulbs';

    add(host,
      h('header.insp-head.planting', { style: { '--crop': color } },
        root.LRFThumbs.el({ varietyId: p.varietyId, cropId: p.cropId, color, label: c.vname || c.name, size: 64, cls: 'head' }),
        h('p.eyebrow', c.name), h('h2', c.vname || c.name),
        h('button.link', { type: 'button', dataset: fromBedSeason ? { hook: 'bed-planting-back' } : { hook: 'panel-bed' },
          onclick: () => fromBedSeason ? root.LRFCard.backToBed(bed.id) : App.select({ type: 'bed', id: bed.id }) }, App.bedLabel(bed)),
        // what takes the planting out of its bed is in "⋯" at the head, as on its card (L3)
        h('button.icon-btn.insp-more', { type: 'button', 'aria-label': 'More', 'aria-haspopup': 'menu', title: 'More', dataset: { hook: 'panel-more' }, onclick: e => root.LRFCard.menu(plantingMore(p, bed, r), e.currentTarget) }, '⋯'),
        h('button.icon-btn.close', { type: 'button', 'aria-label': 'Close', onclick: () => App.select(null) }, '×')),
      // the schedule and what it is expected to give come first, the boxes after (L3; the card's order)
      h('section.insp-section', { dataset: { hook: 'panel-schedule' } },
        h('h3', 'Schedule'),
        h('ol.schedule', { id: 'jobList' },
          jobItems(p, r, c, sow, false),
          earlyPicks(eng, p, r),
          harvestItems(eng, p, r),
          jobItems(p, r, c, sow, true),
          h('li', h('span', 'Ground free again'), h('b', through === Infinity ? 'Stays planted' : day(E.addDays(through, 1))))),
        yieldLine(eng, p, r),
        seasonNotes(eng, p, r, 'insp-warn')),
      h('section.insp-section.form',
        field(c.method === 'TP' ? 'Transplant date' : sow && sow.kind === 'field' && sow.done ? 'Planned sowing date' : 'Sowing date', UI.dateTyped(h('input', { type: 'date', id: 'fDate', value: p.date }), v => { const ed = edit.date(v); if (ed) set(...ed); else render(); })),
        field('Variety', variety, canMix && !several ? h('button.btn.quiet.small', { type: 'button', id: 'fSeveral', dataset: { hook: 'panel-several' }, title: 'Grow several varieties in this bed: each becomes a planting of its own beside this one, and the bed is shared equally', onclick: () => { several = { id: p.id, picked: new Set(), by: 'length' }; render(); } }, 'Several varieties in this bed…') : null),
        canMix && several ? severalBox(eng, p, r, varieties) : null,
        field('Growing space', space),
        eng.isSoilBed(bed) ? matesBox(eng, p) : null,
        r.tw ? null : field(r.ct ? 'Containers' : r.rack ? 'Trays' : 'Length (ft)',
          h('input', { type: 'number', id: 'fLength', min: 1, max: r.cap, step: r.ct || r.rack ? 1 : 0.5, value: whole ? '' : +(+p[lengthKey]).toFixed(2), placeholder: `Whole ${r.ct ? 'group' : r.rack ? 'bench' : 'bed'} · ${num(r.cap, 1)}`,
            onchange: e => setLength(e.target.value) }), whereText),
        f && totalRows >= 2 && totalRows <= 12 ? field('Rows', rowPicker(p, f, totalRows, set), split ? `Uses ${f.rows.count} of ${f.rows.total} rows. The others are free for another crop.` : 'Uses every row. Release some to grow another crop alongside.') : null,
        linesBox(eng, p, LINES_FIELD),
        h('div.field-pair',
          field('Days to harvest', h('input', { type: 'number', id: 'fDtm', min: 1, max: 730, value: p.dtm > 0 ? p.dtm : '', placeholder: String(c.dtm),
            onchange: e => set(...edit.dtm(p, e.target.value)) })),
          field('Harvest days', h('input', { type: 'number', id: 'fHw', min: 0, max: 400, value: p.hw != null && p.hw !== '' ? p.hw : '', placeholder: r.harvestMode === 'season' ? 'To season end' : String(c.hw),
            onchange: e => set(...edit.hw(e.target.value)) }))),
        h('p.help', { dataset: { hook: 'dtm-said' } }, daysSaid(eng, p, r)),
        standField(eng, p, r),
        useField,
        givesField),
      failSection(p),
      sow && !(sow.failed && !sow.done) ? h('section.insp-section', h('h3', sow.kind === 'sow' || sow.unit === 'seeds' ? 'Sowing' : 'Planting'), sowingBox(p)) : null,
      h('section.insp-section',
        h('h3', 'Quantities'),
        h('div.stats',
          stat(r.tw ? 'Sites' : 'Plants', num(r.plants)),
          r.tw || r.rack || r.ct ? null : stat('Rows', num(r.rows)),
          r.tw || r.rack || r.ct ? null : stat('In-row spacing', `${num(r.inRow, 1)} in`),
          r.cells ? stat(r.sowing && r.sowing.medium === 'pots' ? 'Pots to sow' : 'Cells to sow', num(r.cells)) : r.seeds ? stat('Seeds', num(r.seeds)) : r.bulbs ? stat(matLabel, num(r.bulbs)) : null),
        sowingNote(r, p)),
      root.LRFSuccessions?.plans(eng, eng.crop(p.cropId), p) ? h('section.insp-section',
        h('h3', 'Successions'),
        h('button.btn.quiet.small', { type: 'button', id: 'fSeriesLink', dataset: { hook: 'panel-succession' }, title: 'Plan a succession of this crop and variety after this planting', onclick: () => App.openAhead({ mode: 'succession', sourceId: p.id }) }, 'Plan a succession of this…')) : null);
  }
  /** "⋯" at the head of a planting's panel: what takes it out of its bed, as its card's menu has it (L3). */
  function plantingMore(p, bed, r) {
    const eng = App.state.engine;
    return {
      title: App.cropLabel(p), sub: `${App.bedLabel(bed)} · in ${day(r.field)}`,
      items: [
        ...(eng.spaceKind(bed) !== 'bed' && root.LRFSuccessions?.plans(eng, eng.crop(p.cropId), p) ? [['succession', 'Plan a succession of this…', () => App.openAhead({ mode: 'succession', sourceId: p.id })]] : []),
        ['wait', 'Send to To place', () => App.sendToWait(p.id)],
        ['remove', 'Remove planting', () => App.removePlantings([p.id]), null, 'bad']]
    };
  }

  // Removing a focused field can fire its change handler, which asks for another render: finish this one first.
  let rendering = false, renderAgain = false;
  let stale = false;
  function render() {
    if (!App.state.ready) return;
    if (!SHOWN_IN.includes(App.state.view)) { stale = true; return; }   // nothing to see: draw it when its view comes back
    stale = false;
    if (rendering) { renderAgain = true; return; }
    rendering = true;
    try {
      const host = $('inspectorBody'), keep = host.scrollTop, sel = App.state.sel, eng = App.state.engine;
      if (root.LRFCard && root.LRFCard.standing()) { clear(host); holdSettle = false; return; }   // one card for whatever is picked: no box twice in the page
      const restore = sel?.type === 'bed' ? root.LRFCard.keepBedFocus(host) : null;
      clear(host);
      // an opening that has gone (something was planted in it) gives way to its bed
      const p = sel && sel.type === 'planting' ? eng.planting(sel.id) : null, opening = sel && sel.type === 'opening', bed = sel && sel.type === 'bed' ? eng.bedOf(sel.id) : opening ? eng.bedOf(sel.bedId) : null;
      const Series = root.LRFSeries;
      let overview = false;
      let own = false;   // a planting's or a space's own panel: the ones whose fields change the plan as they are left
      const season = bed && root.LRFCard.bedSeasonOn(bed);
      if (p) { renderPlanting(host, p); own = true; } else if (opening && root.LRFAhead && root.LRFAhead.opening(host, sel, render)) { /* drawn */ } else if (bed) {
        if (!season || !root.LRFCard.standing()) { renderBed(host, bed); own = true; }
      }
      else if (sel && sel.type === 'waiting' && Series && Series.waitingPanel(host, sel, render)) { /* a planting with no bed yet */ }
      else { renderOverview(host); overview = true; }
      const headEl = own && host.querySelector('header.insp-head');
      if (headEl) headEl.after(savedLine(!!season));
      sayIfGone();
      host.scrollTop = keep;
      if (restore) restore(host);
      if (!overview) holdSettle = false; else if (holdSettle) settleInView(host);
    } finally {
      rendering = false;
      if (renderAgain) { renderAgain = false; render(); }
    }
  }
  // ── Loose ends, in the header: the one list for what needs the grower (DESIGN.md, rule 4) ──
  // Two kinds. "Needs you" is counted, and its count alone is in orange on the button; "when you have a minute" is listed and
  // not counted, so the count stays worth looking at. Each row opens where the thing is mended. Ground booked twice is this
  // file's own row; the others are handed over by the pages that own them (LRFSeeds.loose, LRFCropView.loose).
  let looseRows = [], looseBox = null, looseWhole = false, looseNote = null;
  const isPhone = () => document.body.classList.contains('phone');
  // Rows whose fix lives on a desktop-only page: on a phone, pressing one says so in one line rather than bouncing back to Tasks.
  const LOOSE_DESKTOP = { ground: 'the Map', lots: 'Seeds', starts: 'Seeds', differ: 'Crop data', look: 'Crop data', yields: 'Crop data', guide: 'Crop data' };
  function looseDesktop(r) {
    if (r.desktop === true) return 'a computer';
    if (typeof r.desktop === 'string' && r.desktop) return r.desktop;
    return LOOSE_DESKTOP[r.key] || '';
  }
  // After the click, the list is held at the top of the panel until the panel is touched: a box above it can come or go
  // (pictures still being read after a backup is loaded), and the list must not slide out of sight with it.
  let holdSettle = false;
  function settleInView(host) {
    const el = $('toSettle');
    if (!el) { holdSettle = false; return; }
    host.scrollTop += el.getBoundingClientRect().top - host.getBoundingClientRect().top;
  }
  const LOOSE = { newer: -1, ground: 0, lots: 1, differ: 2, look: 3, yields: 4, guide: 5, starts: 6, photos: 7 }, KINDS = [['needs', 'Needs you'], ['minute', 'When you have a minute']];
  /** Ask until when a past-due heated-house or tunnel crop is staying in, through the overlap check. */
  function askStillPicking(item) {
    const Week = root.LRFWeek;
    const today = App.today();
    const year = App.planYear();
    const first = `${year}-01-01`;
    const last = `${year}-12-31`;
    const lo = today > first ? today : first;
    const nextWeek = E.d2s(E.addDays(E.s2d(today), 7));
    const initial = nextWeek <= last ? (nextWeek >= lo ? nextWeek : lo) : last;
    const crop = Week.cropName(item.crop.name);
    const input = h('input', { type: 'date', value: initial, min: lo <= last ? lo : first, max: last, dataset: { hook: 'loose-still-date' } });
    const status = h('p.help', { role: 'status', dataset: { hook: 'loose-pull-status' } }, 'Moves the last picking day and checks the bed for overlaps.');
    const close = () => {
      dialog.close();
      dialog.remove();
    };
    const leftNote = failed => {
      if (!failed || !failed.length) return '';
      const ids = new Set(failed.map(f => f.id));
      const beds = Week.placeText('', item.members.filter(m => ids.has(m.p.id)).map(m => m.r.b.bed));
      const who = beds || `${failed.length} planting${failed.length === 1 ? '' : 's'}`;
      const verb = failed.length === 1 ? 'it was' : 'they were';
      return `${who} left where ${verb}: ${failed[0].why}`;
    };
    const save = () => {
      const value = input.value;
      if (!value || !E.validDate(E.s2d(value))) {
        status.textContent = 'Choose a real calendar date.';
        input.focus();
        return;
      }
      const done = App.delayWork(item.items, value, { quiet: true });
      if (!done || done.refused || !(done.moved && done.moved.length)) {
        const why = done && (done.refused || (done.failed && done.failed[0] && done.failed[0].why));
        status.textContent = why ? (/nothing changed/i.test(why) ? why : `${why}. Nothing changed.`) : 'Nothing moved. Nothing changed.';
        input.focus();
        return;
      }
      close();
      const parts = [
        `${crop} kept picking until ${day(E.s2d(value))}`,
        `last picking ${day(E.s2d(item.due))} → ${day(E.s2d(value))}`,
        leftNote(done.failed)
      ];
      toast(parts.filter(Boolean).join(' · '), { label: 'Undo', run: App.undo });
      laterSettle();
    };
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        save();
      }
    });
    const dialog = h('dialog.dialog.loose-pull-dlg', { dataset: { hook: 'loose-still-dlg' }, oncancel: e => { e.preventDefault(); close(); } },
      h('h2', 'Keep picking until'),
      h('p', `${crop} · ${item.place} (due out ${day(E.s2d(item.due))})`),
      h('label.field', h('span', 'Keep picking until'), input),
      status,
      h('div.dialog-actions',
        h('button.btn', { type: 'button', onclick: close }, 'Cancel'),
        h('button.btn.primary', { type: 'button', dataset: { hook: 'loose-still-save' }, onclick: save }, 'Keep picking')));
    document.body.append(dialog);
    dialog.showModal();
  }
  /** Ask which day a past-due heated-house or tunnel crop came out, recording done.flip with Undo. */
  function askAlreadyOut(item) {
    const Week = root.LRFWeek;
    const V = root.LRFSowView;
    const today = App.today();
    const crop = Week.cropName(item.crop.name);
    const fieldMin = item.members.map(m => (E.validDate(m.r.field) ? E.d2s(m.r.field) : '')).filter(Boolean).sort().pop() || '';
    const yearMin = E.d2s(E.addDays(E.s2d(item.due), 1 - root.LRFSeedLib.YEAR_DAYS));
    const min = fieldMin && fieldMin > yearMin ? fieldMin : yearMin;
    const input = h('input', { type: 'date', value: today, min, max: today, dataset: { hook: 'loose-out-date' } });
    const status = h('p.help', { role: 'status', dataset: { hook: 'loose-pull-status' } });
    const describe = () => {
      const value = input.value;
      if (!value || !E.validDate(E.s2d(value))) {
        status.textContent = 'Choose the day the crop came out.';
        return;
      }
      const off = E.dayDiff(E.s2d(value), E.s2d(item.due));
      if (off < 0) {
        const drop = V && V.outDrop ? V.outDrop(item.items, value) : '';
        const n = -off;
        status.textContent = `${num(n)} day${n === 1 ? '' : 's'} early.${drop ? ` The forecast drops by ${drop}.` : ''}`;
      } else if (off === 0) {
        status.textContent = 'On the day it was due.';
      } else {
        status.textContent = `${num(off)} day${off === 1 ? '' : 's'} after the planned day.`;
      }
    };
    describe();
    input.addEventListener('input', describe);
    input.addEventListener('change', describe);
    const close = () => {
      dialog.close();
      dialog.remove();
    };
    const leftNote = failed => {
      if (!failed || !failed.length) return '';
      const ids = new Set(failed.map(f => f.id));
      const beds = Week.placeText('', item.members.filter(m => ids.has(m.p.id)).map(m => m.r.b.bed));
      const who = beds || `${failed.length} planting${failed.length === 1 ? '' : 's'}`;
      const verb = failed.length === 1 ? 'it was' : 'they were';
      return `${who} left as ${verb}: ${failed[0].why}`;
    };
    const save = () => {
      const value = input.value;
      if (!value || !E.validDate(E.s2d(value))) {
        status.textContent = 'Choose a real calendar date.';
        input.focus();
        return;
      }
      if (value > today) {
        status.textContent = 'A recorded day cannot be in the future.';
        input.focus();
        return;
      }
      if (fieldMin && value < fieldMin) {
        status.textContent = 'Choose a day on or after the day it went into the bed.';
        input.focus();
        return;
      }
      const beforeEngine = App.state.engine;
      const closes = V && V.closesSowings ? V.closesSowings(item.items.map(i => ({ ...i, date: value }))) : null;
      const done = App.recordWork(item.items, { date: value, follow: true });
      if (!done || !(done.done && done.done.length)) {
        const why = done && done.failed && done.failed[0] ? done.failed[0].why : 'That day could not be recorded. Choose another day.';
        status.textContent = why;
        input.focus();
        return;
      }
      const doneIds = done.done.map(x => x.id);
      const beforeYield = V && V.yieldTotal ? V.yieldTotal(beforeEngine, doneIds) : null;
      const afterYield = V && V.yieldTotal ? V.yieldTotal(App.state.engine, doneIds) : null;
      const said = closes ? closes.after() : { text: '', actions: [{ label: 'Undo', run: App.undo }] };
      const head = V && V.outRecordedText
        ? V.outRecordedText(item.crop.name, value, item.due, beforeYield, afterYield)
        : `${crop} recorded as out on ${day(E.s2d(value))}.`;
      close();
      toast([head, leftNote(done.failed), said.text].filter(Boolean).join(' · '), said.actions);
      laterSettle();
    };
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        save();
      }
    });
    const dialog = h('dialog.dialog.loose-pull-dlg', { dataset: { hook: 'loose-out-dlg' }, oncancel: e => { e.preventDefault(); close(); } },
      h('h2', 'Already out on'),
      h('p', `${crop} · ${item.place} (due out ${day(E.s2d(item.due))})`),
      h('label.field', h('span', 'Day it came out'), input),
      status,
      h('div.dialog-actions',
        h('button.btn', { type: 'button', onclick: close }, 'Cancel'),
        h('button.btn.primary', { type: 'button', dataset: { hook: 'loose-out-save' }, onclick: save }, 'Record')));
    document.body.append(dialog);
    dialog.showModal();
  }
  /** Heated-house and tunnel crops left in past their pull-out day, listed once each under "When you have a minute". */
  function pullOutLooseRows() {
    const Week = root.LRFWeek;
    if (!Week || !Week.leftIn || !App.state.engine || !App.state.plan) return [];
    const shows = App.shows();
    return Week.leftIn(App.state.engine, App.state.plan, App.planYear(), App.today())
      .filter(item => shows.all || item.members.some(m => shows.planting(m.p)))
      .map(item => ({
        key: item.key,
        kind: 'minute',
        order: 1.5,
        ask: true,
        name: item.prompt,
        detail: item.place,
        word: day(E.s2d(item.due)),
        n: item.members.length,
        still: () => askStillPicking(item),
        alreadyOut: () => askAlreadyOut(item),
        open: () => askAlreadyOut(item)
      }));
  }
  /**
   * Every loose end of the plan as it stands: { key, kind: 'needs' | 'minute', name, detail, word, n, open }. With `all` false the
   * Crop data page's rows are left out: all of them can wait, so the count does not need them, and they cost the most.
   */
  function looseEnds(all = true) {
    if (App.isSample()) return [];
    const n = settleCount(), rows = n ? [{ key: 'ground', kind: 'needs', name: 'Ground booked twice, or longer than its bed', detail: 'On the Map: each has a fix in one click', word: num(n), n, open: showSettle }] : [];
    const pages = all ? [root.LRFSeeds, root.LRFCropView] : [root.LRFSeeds];
    for (const page of pages) if (page && page.loose) rows.push(...page.loose());
    if (all) rows.push(...pullOutLooseRows());
    if (root.LRFCard && root.LRFCard.on()) rows.push(...noticeRows());
    return rows.sort((a, b) => (a.order ?? LOOSE[a.key] ?? 99) - (b.order ?? LOOSE[b.key] ?? 99));
  }
  const needsYou = rows => rows.reduce((n, r) => n + (r.kind === 'needs' ? r.n : 0), 0);
  function pressLooseRow(r) {
    const page = isPhone() ? looseDesktop(r) : '';
    if (page) {
      looseNote = looseNote === r.key ? null : r.key;
      fillLoose();
      const again = looseBox && looseBox.querySelector(`[data-loose="${r.key}"]`);
      if (again) again.focus();
      return;
    }
    closeLoose();
    r.open();
  }
  function fillLoose() {
    clear(looseBox);
    const phone = isPhone();
    for (const [kind, title] of KINDS) {
      const rows = looseRows.filter(r => r.kind === kind);
      if (!rows.length) continue;
      add(looseBox, h('p.loose-kind', { dataset: { kind } }, h('i', { 'aria-hidden': 'true' }), title));
      for (const r of rows) {
        if (r.ask) {
          add(looseBox, h('div.loose-ask', { dataset: { loose: r.key, hook: 'loose-pullout' } },
            h('p.loose-ask-text', r.name),
            h('div.loose-ask-acts',
              h('button.btn.small', { type: 'button', dataset: { hook: 'loose-still' }, onclick: () => { closeLoose(); r.still(); } }, 'Still picking…'),
              h('button.btn.small', { type: 'button', dataset: { hook: 'loose-out' }, onclick: () => { closeLoose(); r.alreadyOut(); } }, 'Already out…'))));
          continue;
        }
        const page = phone ? looseDesktop(r) : '';
        const said = phone && looseNote === r.key && page;
        add(looseBox, h('button.row.loose-row', { type: 'button', dataset: { loose: r.key }, 'aria-expanded': page ? String(!!said) : null, onclick: () => pressLooseRow(r) },
          h('span', h('span.row-name', r.name), h('span.row-detail', r.detail)), h('span.row-word', r.word, h('i', { 'aria-hidden': 'true' }, '›'))));
        if (said) {
          const msg = page === 'a computer'
            ? 'Open Full planner or a computer to fix this.'
            : `Needs ${page} — open Full planner or a computer.`;
          add(looseBox, h('p.loose-note', { role: 'status', dataset: { looseNote: r.key } }, msg));
        }
      }
    }
  }
  // the list opens under what was pressed: the header's button, or Crop data's quiet link while nothing is counted (L3)
  let looseFrom = null;
  function placeLoose() {
    if (!looseBox || !looseFrom) return;
    const phone = isPhone();
    looseBox.classList.toggle('loose-sheet', phone);
    if (phone) {
      looseBox.style.removeProperty('left');
      looseBox.style.removeProperty('top');
      looseBox.style.removeProperty('max-height');
      return;
    }
    if (looseNote) {
      looseNote = null;
      fillLoose();
    }
    const r = looseFrom.getBoundingClientRect();
    looseBox.style.left = Math.round(Math.max(12, Math.min(r.right - looseBox.offsetWidth, root.innerWidth - looseBox.offsetWidth - 12))) + 'px';
    looseBox.style.top = Math.round(r.bottom + 8) + 'px';
    looseBox.style.maxHeight = Math.round(Math.max(160, root.innerHeight - r.bottom - 24)) + 'px';
  }
  const looseAway = e => { if (looseBox && !looseBox.contains(e.target) && !(looseFrom && looseFrom.contains(e.target))) closeLoose(); };
  const looseKey = e => { if (e.key === 'Escape' && looseBox) { const from = looseFrom; closeLoose(); if (from) from.focus(); } };
  function closeLoose() {
    if (!looseBox) return;
    looseBox.remove(); looseBox = null;
    looseNote = null;
    if (looseFrom) looseFrom.setAttribute('aria-expanded', 'false');
    looseFrom = null;
    root.removeEventListener('resize', placeLoose);
    document.removeEventListener('pointerdown', looseAway, true); document.removeEventListener('keydown', looseKey, true);
  }
  function openLoose(from = $('settleBadge')) {
    if (looseBox) { const again = looseFrom === from; closeLoose(); if (again) return; }
    // the list is worked out before it opens: the count may be a moment behind an edit, the list never is
    if (settleSoon) drawSettle();
    if (!looseWhole) {
      looseRows = looseEnds();
      looseWhole = true;
    }
    if (from === $('settleBadge') ? !needsYou(looseRows) : !looseRows.length) return;
    looseNote = null;
    looseBox = h('div.loose', { id: 'looseList', role: 'group', 'aria-label': 'Loose ends' });
    looseFrom = from;
    fillLoose();
    document.body.append(looseBox);
    placeLoose();
    from.setAttribute('aria-expanded', 'true');
    root.addEventListener('resize', placeLoose);
    document.addEventListener('pointerdown', looseAway, true); document.addEventListener('keydown', looseKey, true);
  }
  function drawSettle() {
    if (settleSoon) settleSoon.cancel();
    settleSoon = null;
    settleDone = settleAsked;
    const badge = $('settleBadge'), link = $('asLoose');
    if (!badge || !App.state.ready) return atRest();
    // What can wait is worked out only where it is shown: in the open list, or on the quiet link while nothing is counted.
    const counted = looseEnds(false), n = needsYou(counted);
    looseWhole = !n || !!looseBox;
    looseRows = looseWhole ? looseEnds() : counted;
    // The button is shown only while something needs the grower (his, Nov 16): with nothing counted it is not in the header. What
    // can wait is then reached from one quiet link on Crop data, where most of it is listed (L3, his to turn back).
    badge.hidden = !n;
    const k = n ? 0 : looseRows.length;
    if (link) { link.hidden = !k; link.textContent = k ? `${num(k)} loose end${k === 1 ? '' : 's'}` : ''; }
    if (!n) {
      if (link && looseFrom === link && k) fillLoose();
      else closeLoose();
      return atRest();
    }
    if (link && looseFrom === link) closeLoose();
    clear(badge); add(badge, 'Loose ends', h('b', num(n)));
    badge.title = `${num(n)} ${n === 1 ? 'thing needs' : 'things need'} you: ground booked twice, plantings longer than their bed, or seed no row can count. What can wait is under it.`;
    if (looseBox) fillLoose();
    atRest();
  }
  // ── when the count is worked out (#256) ──
  // Not inside an edit: when the page is at rest (an idle moment, or SETTLE_LATEST at the most on a page that is never idle), and
  // once for a run of edits, so an edit answers without it. The count may be a moment behind an edit; it is never behind once the
  // page is at rest. `settled()` answers when it is drawn for every change so far: the checks wait on it, not on a fixed time.
  const SETTLE_LATEST = 500;
  let settleSoon = null, settleAsked = 0, settleDone = 0, settleWaiting = [];
  function idle(run) {
    if (root.requestIdleCallback) {
      const id = root.requestIdleCallback(run, { timeout: SETTLE_LATEST });
      return { cancel: () => root.cancelIdleCallback(id) };
    }
    const id = setTimeout(run, 120);
    return { cancel: () => clearTimeout(id) };
  }
  function laterSettle() {
    settleAsked++;
    if (!settleSoon) settleSoon = idle(drawSettle);
  }
  function atRest() {
    if (settleSoon || settleDone !== settleAsked) return;
    const waiting = settleWaiting;
    settleWaiting = [];
    for (const done of waiting) done();
  }
  const settled = () => new Promise(done => {
    settleWaiting.push(done);
    atRest();
  });
  function showSettle() {
    if (!['map', 'timeline'].includes(App.state.view)) App.setView('map');
    if (root.LRFCard && root.LRFCard.on()) { root.LRFCard.walk(0); return; }   // with the card tried, it is walked on the bed's own card
    cleanupOpen = true; holdSettle = true;
    if (App.state.sel) App.select(null); else render();
    requestAnimationFrame(() => { const el = $('toSettle'); if (!el) return; el.scrollIntoView({ block: 'start' }); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); });
  }
  function initInspector() {
    const badge = $('settleBadge');
    if (badge) { badge.setAttribute('aria-haspopup', 'true'); badge.setAttribute('aria-expanded', 'false'); badge.addEventListener('click', () => openLoose(badge)); App.on('plan', laterSettle); App.on('view', closeLoose); }
    const link = $('asLoose');
    if (link) link.addEventListener('click', () => openLoose(link));
    const host = $('inspectorBody');
    for (const kind of ['wheel', 'touchmove', 'keydown']) host.addEventListener(kind, () => { holdSettle = false; }, { passive: true });
    let press = null;
    host.addEventListener('pointerdown', e => {
      holdSettle = false;
      press = { x: e.clientX, y: e.clientY };
      const row = e.target.closest('.p-row');
      if (!row) return;
      const p = App.state.engine.planting(row.dataset.planting), r = p && App.state.engine.calc(p);
      if (r) root.LRFDrag.watch(e, { payload: { plantingId: p.id }, label: App.cropLabel(p), color: App.state.engine.cropColor(r.c) });
    });
    const open = e => {
      const row = e.target.closest('.p-row');
      if (!row) return;
      const p = App.state.engine.planting(row.dataset.planting);
      if (p) App.select({ type: 'planting', id: p.id });
    };
    host.addEventListener('click', e => { if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 5) return; open(e); });
    host.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.closest('.p-row')) open(e); });
    App.on('plan', render);
    App.on('refused', resaid);
    App.on('stored', resaid);
    App.on('sel', render);
    App.on('photos', render);
    App.on('window', () => { if (App.state.sel?.type === 'bed') render(); });
    App.on('view', () => { if (stale) render(); });
    App.on('date', () => {
      const sel = App.state.sel, ground = $('statGround');
      if (sel && sel.type === 'bed') render();
      else if (!sel && ground) { ground.querySelector('span').textContent = `In the ground ${day(App.state.date)}`; ground.querySelector('b').textContent = inGround(); }
    });
  }

  root.LRFPanels = { init() { initLibrary(); initInspector(); }, isMine, setScope, openLibrary, scope: () => lib.scope, renderLibrary, drawHand, sowingBox, LATER_SAID, onHandSays, edit, settleCount, showSettle, savedLine, looseEnds, needsYou, drawLoose: () => laterSettle(), settled, useWords: USE_WORDS,
    // The Map can switch between the details panel and the card without changing the selection.
    redraw() { render(); if (App.state.view === 'map') placeSoon(); }, standBox, standSays, standWords: STAND_WORDS,
    // the parts of a planting's panel its card shows as rows (js/card.js), each the panel's own
    failSays, failBuyerRisk, failBuyerRiskNow, sownText, rowPicker, linesFrom, linesBox, bedLinesBox, matesBox, severalPart, yieldLine, sowingNote, daysSaid, givesPart, seasonNotes, renderTrayBatch, settleItems };
})(window);

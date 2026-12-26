/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — wiring: header controls, shortcuts, start. */
(function (root) {
  'use strict';
  // said to whoever opens the browser's tools to look at the code
  console.info('Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026, all rights reserved. This code is not open source: do not copy, reuse or host it without written permission.');
  const failStart = error => {
    const raw = (error && error.message) || (typeof error === 'string' ? error : error != null ? String(error) : '') || 'unexpected error';
    const body = document.getElementById('inspectorBody');
    if (body) {
      const note = document.createElement('p');
      note.className = 'note';
      note.textContent = `The planner could not start: ${raw.replace(/\.+$/, '')}. Reload the page to try again.`;
      body.replaceChildren(note);
    }
    const save = document.getElementById('saveState');
    if (save) {
      save.textContent = 'Not loaded';
      save.dataset.state = 'error';
      save.hidden = false;
    }
  };
  const dropStartWatch = () => {
    root.removeEventListener('error', onStartError, true);
    root.removeEventListener('unhandledrejection', onStartError);
  };
  function onStartError(event) {
    if (root.LRFApp && root.LRFApp.state && root.LRFApp.state.ready) {
      dropStartWatch();
      return;
    }
    if (event.type === 'error' && event.target && event.target !== root && event.target.tagName !== 'SCRIPT') {
      return;
    }
    const src = event.type === 'error' && event.target && event.target.tagName === 'SCRIPT' ? event.target.getAttribute('src') : '';
    const err = event.type === 'unhandledrejection'
      ? event.reason
      : event.error || event.message || (src ? `${src} did not load` : 'a required file did not load');
    failStart(err);
  }
  root.addEventListener('error', onStartError, true);
  root.addEventListener('unhandledrejection', onStartError);

  const App = root.LRFApp, E = root.LRFEngine;
  const $ = root.LRFUI.$;

  root.LRFWaterView.init();
  root.LRFMap.init();
  root.LRFSeason.init();
  root.LRFTimeline.init();
  root.LRFPanels.init();
  root.LRFCropView.init();
  root.LRFSeeds.init();
  root.LRFSeedCount.init();
  root.LRFTraysView.init();
  root.LRFSowView.init();
  root.LRFHarvestView.init();
  root.LRFOrders.init(App,root.LRFForecast);
  root.LRFAhead.init();
  root.LRFSeries.init();
  root.LRFSuccessions.init();
  root.LRFBackupUI.init();
  root.LRFFeaturesView.init();
  root.LRFFind.init();
  root.LRFRiverBar.init();
  root.LRFScoutGuide.init();
  root.LRFCrewSheet.init();
  root.LRFInvite.init();
  root.LRFClimateView.init();
  // The build's label is written by tools/shared.cjs into js/built.js, with what each build did (the checks read it there too,
  // tests/env.sh). The foot of the Save menu says it, with the plan's own facts beside it.
  root.LRFChanges.init(`Preview ${(root.LRFBuilt && root.LRFBuilt.label) || '?'}`);

  // ── the words, and after them the pages of the open one (#1302) ──
  const nav = document.querySelector('.np-words'), words = [...nav.querySelectorAll('.np-word')];
  const keyOf = word => word.querySelector('[data-word-btn]'), tabsOf = word => [...word.querySelectorAll('[data-view-btn]')];
  const bar = document.querySelector('header.np-bar'), Glide = root.LRFBarGlide;
  // each word keeps the room its bold letters need, so that none moves when another opens
  for (const key of nav.querySelectorAll('.np-tab')) key.lastChild.replaceWith(root.LRFUI.h('span', { dataset: { text: key.textContent } }, key.textContent));
  /** A page whose part of the farm is switched off is `hidden` (Water, Climate and Orders say so themselves), and Find and Scout read that. */
  const pagesOf = word => tabsOf(word).filter(tab => !tab.hidden).map(tab => tab.dataset.viewBtn);
  /** What a word opens: its first page. Harvest opens on Orders while something is to be packed or sent today, else on Forecast. */
  function opens(word) {
    const pages = pagesOf(word);
    return pages[0] === 'orders' && pages[1] && !root.LRFOrders.today() ? pages[1] : pages[0];
  }
  let shown = '';   // the page the bar last showed
  function drawWords() {
    const view = App.state.view, was = shown && nav.querySelector(`[data-view-btn="${shown}"]`);
    for (const word of words) {
      // a page of the new look with a head of its own says its word's pages there (js/parts.js, pagesOf): the bar keeps the word alone
      const pages = pagesOf(word), on = pages.includes(view), own = on && !!word.querySelector(`[data-view-btn="${view}"][data-own-head]`), many = pages.length > 1, open = on && many && !own, key = keyOf(word), waits = word.querySelector('[data-view-btn][data-pending]:not([hidden])');
      word.hidden = !pages.length;   // its pages are switched off: the word goes with them and the bar closes up
      word.toggleAttribute('data-many', many);
      word.toggleAttribute('data-open', open);
      key.toggleAttribute('data-here', on);
      if (on) key.setAttribute('aria-current', open ? 'true' : 'page');
      else key.removeAttribute('aria-current');
      // a count that waits on a page shows on its word while the page itself is not beside it
      if (waits && !open) key.dataset.pending = waits.dataset.pending;
      else delete key.dataset.pending;
      for (const tab of tabsOf(word)) tab.setAttribute('aria-pressed', String(tab.dataset.viewBtn === view));
    }
    const now = nav.querySelector(`[data-view-btn="${view}"]`);
    if (now && now !== was) {
      const from = was && was.closest('.np-word'), to = now.closest('.np-word');
      if (from === to) Glide.slide(was, now);
      else Glide.glide(nav, from && keyOf(from), keyOf(to));
    }
    shown = now ? view : '';
    switched.takeRecords();   // its own marks are not a page switched on or off: without this it would answer itself for ever
  }
  const switched = new MutationObserver(drawWords);
  switched.observe(nav, { subtree: true, attributeFilter: ['hidden', 'data-pending'] });
  for (const word of words) {
    const turn = open => () => {
      const from = App.state.view;
      open();
      if (App.state.view !== from) Glide.play(document.querySelector('.work'), 'data-turns');
    };
    keyOf(word).addEventListener('click', turn(() => App.setView(opens(word))));
    for (const tab of tabsOf(word)) tab.addEventListener('click', turn(() => root.LRFSowView.openPage(tab.dataset.viewBtn)));
  }
  App.on('view', drawWords);
  drawWords();

  // ── saving: while all is well the bar says nothing (#1302). Every other word of the save status stands there and is pressed there, as before ──
  const saved = $('saveState');
  const WELL = /^(Opening plan|Opening from the cloud|Saving|Saving to folder|Sending to the cloud|Taking in changes)…$|^Saved(?!.*cloud waiting$)/;
  function drawSaved() {
    const said = saved.textContent;
    saved.hidden = !['error', 'unsaved'].includes(saved.dataset.state) && WELL.test(said);
    saved.dataset.short = /cloud waiting$/.test(said) ? 'Cloud waiting' : said.split(' · ')[0];   // what is left of it where the bar has no room
  }
  new MutationObserver(drawSaved).observe(saved, { childList: true, characterData: true, subtree: true, attributeFilter: ['data-state'] });

  App.on('plan', () => {
    $('undoBtn').disabled = !App.state.undo.length; $('redoBtn').hidden = !App.state.redo.length;
    $('undoBtn').title = App.state.undo.length ? `Undo: ${App.state.undo[App.state.undo.length - 1].label} (Ctrl+Z)` : 'Nothing to undo';
    $('seasonYear').textContent = App.planYear();
    const plan = App.state.plan, info = plan.lrfNext || {};
    // the header names the farm whose plan is open (0.94 lets a plan be started for any farm); a plan with no name keeps the planner's own
    document.querySelector('.np-farm-name').textContent = String((plan.settings && plan.settings.farm) || '').replace(/\s+/g, ' ').trim() || 'Little River';
    fitHeader();
    const waits = App.waiting().length;
    $('buildFacts').textContent = ` · ${plan.plantings.length} plantings${waits ? `, ${waits} more to place` : ''} · ${info.sample ? 'sample plan' : info.source === 'new' && info.startedAt ? `started here on ${String(info.startedAt).slice(0, 10)}` : info.from ? `loaded from ${info.from} on ${String(info.importedAt).slice(0, 10)}` : info.backup ? `started from your backup of ${String(info.backup).slice(0, 10)}` : ''} · ${info.lastExport ? `last backup downloaded ${String(info.lastExport).slice(0, 10)}` : 'no backup downloaded yet'}`;
  });
  // A browser that holds no plan says so across the page, in every view, with the two ways to bring one in.
  // The same strip speaks for a stored plan that would not open: it is kept as it is until he chooses what to do.
  const firstRun = () => {
    const bad = App.state.unreadable || null, show = App.state.ready && (App.isSample() || !!bad);
    $('firstRun').hidden = !show; $('firstRun').classList.toggle('bad', !!bad); $('firstRun').setAttribute('aria-label', bad ? 'The stored plan could not be opened' : 'No plan in this browser');
    $('firstNone').hidden = !!bad; $('firstBad').hidden = !bad;
    $('firstFolder').hidden = !App.folder().supported; $('firstStored').hidden = !(bad && bad.stored); $('firstUse').hidden = !bad;
    const phone = document.body.classList.contains('phone');
    $('firstNew').textContent = phone ? 'Start your plan at a computer; the phone follows it once it syncs.' : 'New here? Start a plan for your farm.';
    $('firstStart').hidden = !App.canStartPlan() || phone;   // only where no plan is here or to be fetched; and at a desk: the phone is the Tasks page
    if (bad) { $('firstBadWhat').textContent = App.isSample() ? 'a sample' : 'the plan this copy of the planner came with'; $('firstBadWhy').textContent = bad.why ? `(The browser said: ${String(bad.why).slice(0, 140)}.)` : ''; }
  };
  App.on('plan', firstRun); App.on('window', firstRun); App.on('sync', firstRun); firstRun();
  root.addEventListener('resize', () => root.setTimeout(firstRun, 0));   // the phone's page comes and goes with the window's width, and with it “Start a new plan…”
  $('firstLoad').addEventListener('click', () => $('importFile').click());
  /** "Start a new plan…": the farm's name, its year and its two frosts, then an empty plan of the grower's own with the layout open to draw in. */
  function startDialog(over = false, farm = '') {
    const { h } = root.LRFUI, IO = root.LRFPlanIO, FD = root.LRFFarmDates, year0 = IO.seasonYear();
    const farm0 = String(farm || '').replace(/\s+/g, ' ').trim().slice(0, 60);
    const name = h('input', { type: 'text', value: farm0, maxlength: 60, autocomplete: 'organization', 'aria-label': 'Farm name', dataset: { hook: 'start-farm' } });
    const year = h('input', { type: 'number', min: 2000, max: 2100, step: 1, value: year0, 'aria-label': 'Year of the plan', dataset: { hook: 'start-year' } });
    // no day is offered: the grower's own last spring and first fall frost are asked for, and the plan will not start without them
    const frost = (key, label) => h('input', { type: 'date', required: '', 'aria-label': label, dataset: { hook: 'start-' + key } });
    const last = frost('frostLast', 'Last spring frost'), first = frost('frostFirst', 'First fall frost');
    const says = h('p', { role: 'status', dataset: { hook: 'start-says' } }), go = h('button.btn.primary', { type: 'submit', dataset: { hook: 'start-go' } }, 'Start the plan');
    const md = input => String(input.value || '').slice(5), read = () => ({ farm: name.value, year: year.valueAsNumber, frostLast: md(last), frostFirst: md(first) });
    // the day typed for each frost, kept apart from its field: a field shown in a year that lacks the day (Feb 29) is empty until the year has it again
    const typed = new Map([[last, ''], [first, '']]);
    let running = false;
    const form = h('form', { method: 'dialog', novalidate: '' },
      h('label.fld', 'Farm name', name), h('label.fld', 'Year', year),
      h('div.su-pair', h('label.fld', 'Last spring frost', last), h('label.fld', 'First fall frost', first)),
      h('p.dlg-hint', { dataset: { hook: 'start-frost-hint' } }, 'Your last spring and first fall frost; your extension office lists them.'), says,
      h('div.dialog-actions', h('button.btn', { type: 'button', onclick: () => dialog.close() }, 'Cancel'), go));
    const dialog = h('dialog.dialog', { 'aria-label': over === true ? 'Start over' : 'Start a new plan', dataset: { hook: 'start-dialog' } }, h('h2', over === true ? 'Start over' : 'Start a new plan'),
      h('p', over === true ? 'An empty plan in place of this one, kept in this browser. The plan here is kept as a snapshot first, so you can go back to it.' : 'An empty plan for your farm, kept in this browser. The sample goes, with any change made to it.'), form);
    function draw() {
      const c = App.startPlanCheck(read()), touched = name.value.trim() !== '';
      go.disabled = running || !c.ok;
      says.textContent = c.ok ? `Cool-season crops from ${FD.word(c.dates.firstCoolField)}, warm-season from ${FD.word(c.dates.firstWarmField)}, outdoor planting ends ${FD.word(c.dates.lastOutdoorField)}: worked from the two frosts. All five can be changed under Season…`
        : (c.key === 'farm' && !touched) || (c.key === 'frostLast' && !last.value && !first.value) ? '' : c.why;
    }
    // the frosts are days of the plan's year: when the year typed changes they are shown in it, so that Feb 29 is offered only by a year that has one
    for (const el of [last, first]) el.addEventListener('input', () => typed.set(el, md(el)));
    year.addEventListener('input', () => { const y = year.valueAsNumber; if (Number.isInteger(y) && y >= 2000 && y <= 2100) for (const el of [last, first]) { const d = typed.get(el); if (d) el.value = `${y}-${d}`; } });
    for (const el of [name, year, last, first]) el.addEventListener('input', draw);
    form.addEventListener('submit', async e => {   // Enter in a field, or the button
      e.preventDefault();
      if (go.disabled || running) return;
      running = true; draw();
      const started = await (over === true ? App.startOver(read()) : App.startPlan(read()));
      running = false;
      if (started) {
        dialog.close();
        if (root.LRFMapEdit && !document.body.classList.contains('phone')) root.LRFMapEdit.open();
      } else {
        draw();
      }
    });
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    document.body.append(dialog); draw(); dialog.showModal(); name.focus();
  }
  $('firstStart').addEventListener('click', () => startDialog());
  root.LRFStart = { open: (over, farm) => startDialog(!!over, farm) };

  $('firstFolder').addEventListener('click', () => App.openMyFolder());
  $('firstStored').addEventListener('click', () => App.downloadStored());
  $('firstUse').addEventListener('click', () => App.useShown());
  $('undoBtn').addEventListener('click', App.undo);
  $('redoBtn').addEventListener('click', App.redo);
  // The farm's name opens the Save menu, which says the status first. A press on the status, while the bar shows it, does what it always
  // did: with a plan folder it writes the file now; with trouble it retries, or opens Cloud sync when the cloud wants a choice or the
  // passphrase; otherwise it opens the menu.
  $('saveState').addEventListener('click', e => {
    const f = App.folder(), failed = $('saveState').dataset.state === 'error';
    if ($('saveState').dataset.ask === 'cloud') { root.LRFBackupUI.openSync(); return; }
    if (failed) { App.retrySave(); return; }
    if (f.connected && !f.conflict) { App.saveNow(); return; }
    e.stopPropagation(); if (menu.hidden) toggleMenu(e, menuButton);
  });
  // the same act from inside the menu
  $('saveSaid').addEventListener('click', e => { if (!e.target.closest('[data-save-act]')) return; closeMenu(); if ($('saveState').dataset.ask === 'cloud') root.LRFBackupUI.openSync(); else App.retrySave(); });

  /**
   * The bar on one line, whatever the window and the farm's name. Where room is short a whole thing leaves, in this order, until the
   * rest fits: the year, the words Undo and Redo, Scout's word, the word of Loose ends (its count stays), all but the first part
   * of a save's trouble, the microphone (it stands in Scout's own card too). Nothing wraps and no letter shrinks. After that the farm's
   * name ends in "…", and in a window as narrow as a tablet's the words can be pushed sideways.
   */
  const LEAVES = ['year', 'acts', 'scout', 'loose', 'tail', 'mic', 'name', 'snug'];
  function fitHeader() {
    const words = nav;
    delete bar.dataset.gone;
    if (document.body.classList.contains('phone')) return;
    const fits = () => words.scrollWidth <= words.clientWidth && bar.scrollWidth <= bar.clientWidth;
    for (let n = 1; !fits() && n <= LEAVES.length; n++) bar.dataset.gone = LEAVES.slice(0, n).join(' ');
    const here = words.querySelector('[data-here]');
    if (here && words.scrollWidth > words.clientWidth) here.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  // the header's own parts changing size, or changing at all, measure it again (coalesced per animation frame)
  let fitQueued = 0;
  const refit = () => {
    if (!fitQueued) {
      fitQueued = requestAnimationFrame(() => {
        fitQueued = 0;
        fitHeader();
      });
    }
  };
  if (root.ResizeObserver) { const watch = new ResizeObserver(refit); for (const el of [nav, document.querySelector('.np-acts'), document.querySelector('header.np-bar')]) watch.observe(el); }
  root.addEventListener('resize', refit);
  // measure when header content changes (a count shown, a status said), coalesced to one reflow per frame
  new MutationObserver(refit).observe(document.querySelector('header.np-bar'), { subtree: true, childList: true, characterData: true, attributeFilter: ['hidden', 'data-open', 'data-pending', 'data-state'] });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitHeader);

  // Backup menu
  const menu = $('dataMenu'), menuButton = $('dataBtn');
  let menuFrom = menuButton;   // what opened it, and has the keyboard back: the farm's name, or on a phone its line under More
  const closeMenu = restoreFocus => {
    const had = menu.contains(document.activeElement);
    menu.hidden = true;
    menuFrom.setAttribute('aria-expanded', 'false');
    if ((restoreFocus || had) && !document.querySelector('dialog[open]')) menuFrom.focus();
  };
  function toggleMenu(e, from) {
    e.stopPropagation();
    menuFrom = from;
    menu.hidden = !menu.hidden;
    from.setAttribute('aria-expanded', String(!menu.hidden));
  }
  menuButton.addEventListener('click', e => toggleMenu(e, menuButton));
  root.LRFPhoneBar.init(toggleMenu);
  document.addEventListener('click', e => { if (!menu.hidden && !menu.contains(e.target)) closeMenu(); });
  $('exportBtn').addEventListener('click', () => { closeMenu(); App.exportBackup(); });
  $('saveNowBtn').addEventListener('click', () => { closeMenu(); App.saveNow(); });
  // Ctrl+S or Cmd+S saves the plan to its file, as it would in any program that has one.
  document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 's') { e.preventDefault(); if (App.state.ready) App.saveNow(); } });
  /** Where the plan file lives, and the one thing to do about it: choose a folder, reconnect it, settle which plan it holds, or leave it. */
  function folderMenu() {
    const host = $('folderMenu'), f = App.folder(), U = root.LRFUI, h = U.h, when = iso => { const d = new Date(iso); return Number.isFinite(+d) ? `${U.MONTHS[d.getMonth()]} ${d.getDate()}, ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : 'an unknown time'; };
    const item = (title, small, run, id) => h('button', { type: 'button', id, onclick: () => { closeMenu(); run(); } }, h('b', title), small ? h('small', small) : null);
    host.replaceChildren();
    const cloud = App.syncInfo().configured;
    $('saveNowNote').textContent = f.connected && !f.conflict ? `Writes the plan file in “${f.name}”${cloud ? ' and sends it to the cloud' : ''} (Ctrl+S)` : cloud ? 'Sends the plan to the cloud now (Ctrl+S)' : 'Downloads a backup file (Ctrl+S)';
    if (!f.supported) { host.append(h('p.menu-note', App.storage() === 'cloud' ? 'On this page the plan is saved to the page’s own database as you work. Saving to a file by itself needs the site opened in Chrome or Edge on a computer.' : 'This browser cannot write to a folder by itself; Chrome and Edge on a computer can. The plan is kept in this browser: download a backup now and then.')); return; }
    if (f.needsPermission) host.append(item(`Reconnect the folder “${f.name}”`, 'The browser asks before it lets the planner write there again', App.reconnectFolder, 'folderReconnect'));
    else if (f.conflict) host.append(
      h('p.menu-note', f.conflict.broken ? `“${f.name}” holds a plan file that cannot be read.` : `“${f.name}” holds a plan saved ${when(f.conflict.savedAt || f.conflict.modified)}${f.conflict.mine ? ' from this browser' : ' somewhere else'}, with ${f.conflict.plantings} plantings. Nothing is written there until you choose.`),
      f.conflict.broken ? null : item('Open the folder’s plan', 'Replaces the plan open here', App.openFolderPlan, 'folderOpen'),
      item('Keep this plan, and save it over the folder’s', 'The folder’s plan file is replaced', App.overwriteFolder, 'folderOverwrite'));
    else if (f.connected) host.append(
      h('p.menu-note', { id: 'folderNote' }, `Kept in the folder “${f.name}”${f.savedAt ? `, last written ${when(f.savedAt)}` : ''}. Saved there a moment after every change, with a copy of each earlier day in “history”.`),
      item('Stop saving to this folder', 'Its files are left as they are', App.leaveFolder, 'folderLeave'));
    if (!f.connected && !f.needsPermission) host.append(item('Keep the plan in a folder…', 'Saved there by itself as you work. A synced folder keeps a copy off this computer.', App.chooseFolder, 'folderChoose'));
    else if (f.connected) host.append(item('Change folder…', '', App.chooseFolder, 'folderChange'));
  }
  App.on('folder', folderMenu); App.on('plan', folderMenu); App.on('sync', folderMenu);
  $('importBtn').addEventListener('click', () => $('importFile').click());
  $('importFile').addEventListener('change', e => { const file = e.target.files[0]; e.target.value = ''; closeMenu(); if (file) App.importBackup(file); });
  // Photos for the plan that is open: the plan is never replaced by anything chosen here.
  $('photosBtn').addEventListener('click', () => $('photosFile').click());
  $('photosFile').addEventListener('change', e => { const files = [...e.target.files]; e.target.value = ''; closeMenu(); if (files.length) App.addPhotos(files); });

  // Drop a backup file anywhere on the page. A picture or a photo file dropped is added to the open plan.
  const hasFiles = e => e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files');
  document.addEventListener('dragover', e => { if (hasFiles(e)) { e.preventDefault(); document.body.classList.add('file-over'); } });
  document.addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('file-over'); });
  document.addEventListener('drop', e => { if (!hasFiles(e)) return; e.preventDefault(); document.body.classList.remove('file-over'); if (e.dataTransfer.files.length) App.openFiles(e.dataTransfer.files); });

  // The boxes that hold typing the plan has not taken: from a box's first keystroke until its typing is taken (its "change") or
  // the box is left. The undo and redo keys below are read against it.
  const unsent = new WeakSet();
  /** What can stand over the pick and take the removal keys: a sheet, a card's calendar or question (or a seed card's menu), the
   *  share question on the map. */
  const OVER = ['dialog:modal', '.card-cal', '.card-menu', '#shareAsk', '.menu-pop:not([hidden])', '.loose', '.hint', '.year', '.hand-list'].join(', ');
  document.addEventListener('input', e => { if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName || '')) unsent.add(e.target); }, true);
  for (const kind of ['change', 'focusout']) document.addEventListener(kind, e => { if (e.target) unsent.delete(e.target); }, true);
  document.addEventListener('keydown', e => {
    const typing = /^(INPUT|SELECT|TEXTAREA)$/.test((e.target && e.target.tagName) || '') && e.target.type !== 'range';
    const mod = e.ctrlKey || e.metaKey;
    // While a box holds typing the plan has not taken yet, the undo and redo keys are the box's own: they take back that typing,
    // never the plan's last change. Once the typing is taken (or with a list box or a tick in focus, which hold none) the keys
    // are the planner's, as they are anywhere outside a box: a figure just typed and taken is still undone from its own box.
    const writing = typing && unsent.has(e.target);
    if (mod && !writing && (e.key.toLowerCase() === 'z' || e.key.toLowerCase() === 'y') && document.querySelector('dialog[open]')) return;
    if (mod && !writing && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? App.redo() : App.undo(); return; }
    if (mod && !writing && e.key.toLowerCase() === 'y') { e.preventDefault(); App.redo(); return; }
    // Escape with a sheet or dialog open closes that, and nothing behind it
    if (e.key === 'Escape' && document.querySelector('dialog[open]')) return;
    // (the series tool is a form: Escape leaves it from inside its fields too, and nothing is added)
    if (e.key === 'Escape') { if (!menu.hidden) closeMenu(true); else if (App.state.armed) App.arm(null); else if (App.state.sel && !typing) App.select(null); return; }
    if (typing || !App.state.ready) return;
    const removing = e.key === 'Delete' || e.key === 'Backspace';
    // the selected item is behind whatever is open over it: a sheet, a card's calendar or question, a menu, the share question, a
    // Tasks pop-up. Their keys are theirs, and a Delete pressed in one removes nothing (#152: a day focused in the date picker)
    if (removing && (document.querySelector(OVER) || !menu.hidden)) return;
    // and only where the pick is drawn: the Map and the Timeline. On Tasks, Seeds or any other view a Delete removes nothing (#152)
    if (removing && App.state.view !== 'map' && App.state.view !== 'timeline') return;
    if (removing && App.state.sel && App.state.sel.type === 'planting') { e.preventDefault(); App.removePlantings([App.state.sel.id]); return; }
    // a bed's season with a planting's row open: Delete is that row's Remove (one with recorded work asks first)
    if (removing && App.state.sel && App.state.sel.type === 'bed' && root.LRFCard && root.LRFCard.removeOpenRow()) { e.preventDefault(); return; }
    if (removing && App.state.sel && App.state.sel.type === 'waiting') { e.preventDefault(); App.removeWaiting([App.state.sel.id]); return; }
    if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && (App.state.view === 'map' || App.state.view === 'timeline') && !document.querySelector(OVER) && menu.hidden) { e.preventDefault(); App.setDate(E.addDays(App.state.date, (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 7 : 1))); }
  });

  // One rule for every number box on the page, the ones drawn later too: a figure changes only by being typed.
  // The wheel: a box that has been clicked would be stepped by it. For the length of that one wheel event the box cannot be
  // edited, so the browser leaves its figure alone and scrolls the page as it does over anything else; a moment later, or at
  // the next key, it is a box to type in again. The Up and Down arrows: the browser's step is refused, and nothing else is, so
  // a handler that listens for those keys still hears them.
  const numberBox = el => !!el && el.tagName === 'INPUT' && el.type === 'number';
  let heldBox = null;
  const letGo = () => { if (heldBox) { heldBox.readOnly = false; heldBox = null; } };
  document.addEventListener('wheel', e => {
    const box = e.target;
    if (!numberBox(box) || box.readOnly || box !== document.activeElement) return;   // a box that was not clicked is not stepped, and one that cannot be edited already is left as it is
    letGo(); heldBox = box; box.readOnly = true; setTimeout(letGo, 0);
  }, { capture: true, passive: true });
  document.addEventListener('keydown', e => {
    letGo();   // a key pressed in the same moment as the wheel is typed like any other
    if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && numberBox(e.target)) e.preventDefault();
  }, true);

  App.start().then(() => root.LRFPutAway.ready()).then(dropStartWatch, failStart);
})(window);

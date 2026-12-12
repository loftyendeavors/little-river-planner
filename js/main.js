/* Little River Farm Planner — wiring: header controls, shortcuts, start. */
(function (root) {
  'use strict';
  const App = root.LRFApp, E = root.LRFEngine;
  const $ = id => document.getElementById(id);

  root.LRFWaterView.init();
  $('wfAssumptions').addEventListener('click', root.LRFWaterView.library);
  root.LRFMap.init();
  root.LRFSeason.init();
  root.LRFTimeline.init();
  // Repeat the focused bar outside the lanes. This is a readout, never a new selection.
  const laneInfo = root.LRFUI.h('div.lane-readout', { hidden: true });
  $('timelineView').append(laneInfo);
  function hideLaneInfo() {
    laneInfo.hidden = true;
    laneInfo.replaceChildren();
  }
  $('tlScroll').addEventListener('focusin', event => {
    const bar = event.target.closest('.tl-bar[role="button"]');
    if (!bar || App.state.armed || !bar.title) return;
    const space = bar.closest('.tl-row')?.dataset.bed;
    const bed = space && App.state.engine.bedOf(space);
    const where = bed ? App.bedLabel(bed) : '';
    laneInfo.replaceChildren(root.LRFUI.h('b', where), root.LRFUI.h('span', bar.title));
    laneInfo.hidden = false;
  });
  $('tlScroll').addEventListener('focusout', event => {
    if (!event.relatedTarget?.closest?.('.tl-bar')) hideLaneInfo();
  });
  App.on('view', hideLaneInfo);
  App.on('plan', hideLaneInfo);
  new MutationObserver(hideLaneInfo).observe($('tlBody'), { childList: true });
  root.LRFPanels.init();
  root.LRFAssume.init();
  root.LRFSeeds.init();
  root.LRFTraysView.init();
  root.LRFSowView.init();
  root.LRFHarvestView.init();
  root.LRFAhead.init();
  root.LRFSeries.init();
  root.LRFSuccessions.init();
  // The picker retains the original crop IDs and change handler. Search never starts a draft.
  function cropSearch() {
    const picker = $('suWrap').querySelector('.su-ask #suCrop');
    if (!picker || $('suSearch')) return;
    const search = root.LRFUI.h('input', { id: 'suSearch', type: 'search', placeholder: 'Search crops', 'aria-label': 'Search crops' });
    const message = root.LRFUI.h('p.su-note', { role: 'status' });
    const crops = Array.from(picker.options).filter(option => option.value);
    search.addEventListener('input', () => {
      const query = search.value.trim().toLowerCase();
      let visible = 0;
      for (const crop of crops) {
        crop.hidden = !crop.text.toLowerCase().includes(query);
        if (!crop.hidden) visible++;
      }
      message.textContent = !query ? '' : visible ? visible + (visible === 1 ? ' crop' : ' crops') : 'No matches. Clear the search to see all crops.';
    });
    picker.closest('.su-ask').prepend(search, message);
  }
  new MutationObserver(cropSearch).observe($('suWrap'), { childList: true, subtree: true });
  root.LRFBackupUI.init();
  root.LRFFeaturesView.init();
  root.LRFFind.init();
  root.LRFCrewSheet.init();
  root.LRFInvite.init();
  const findKey = /Mac|iPad|iPhone/.test(root.navigator.platform) ? '⌘ K' : 'Ctrl K';
  $('findBtn').append(root.LRFUI.h('span.find-key', { 'aria-hidden': 'true' }, 'Find ', root.LRFUI.h('kbd', findKey)));
  // Keep the keyboard order the same as the visible order of the map tools.
  const editLayout = $('mapEditToggle');
  if (editLayout) {
    editLayout.parentElement.append(editLayout);
    const showLayout = () => {
      editLayout.textContent = editLayout.getAttribute('aria-pressed') === 'true' ? 'Editing layout' : 'Edit layout';
    };
    new MutationObserver(showLayout).observe(editLayout, { attributes: true, attributeFilter: ['aria-pressed'] });
  }
  // The build's label is written by tools/shared.cjs into js/built.js, with what each build did (the checks read it there too,
  // tests/env.sh). The header's chip says it from the first moment; the line at the foot of the Backup menu says it with the
  // plan's own facts.
  const BUILD_NOTE = `Preview ${(root.LRFBuilt && root.LRFBuilt.label) || '?'} · `;
  root.LRFChanges.init(BUILD_NOTE.replace(' · ', ''));

  for (const button of document.querySelectorAll('[data-view-btn]')) button.addEventListener('click', () => App.setView(button.dataset.viewBtn));
  App.on('view', () => { for (const button of document.querySelectorAll('[data-view-btn]')) button.setAttribute('aria-pressed', String(button.dataset.viewBtn === App.state.view)); });
  // Full planner in a phone-sized window uses the same enabled destinations as the desktop tabs.
  const views = document.querySelector('nav.views');
  const viewPicker = root.LRFUI.h('select.compact-views', { 'aria-label': 'Planner view' });
  const compactHeader = root.matchMedia('(max-width: 700px)');
  function placeViewPicker() {
    if (compactHeader.matches) views.append(viewPicker);
    else viewPicker.remove();
  }
  compactHeader.addEventListener('change', placeViewPicker);
  placeViewPicker();
  function syncViews() {
    const tabs = [...views.querySelectorAll('[data-view-btn]')].filter(t => !t.hidden && !t.disabled);
    viewPicker.replaceChildren(...tabs.map(t => new Option(t.textContent, t.dataset.viewBtn)));
    viewPicker.value = App.state.view;
  }
  viewPicker.addEventListener('change', () => {
    const tab = [...views.querySelectorAll('[data-view-btn]')].find(t => t.dataset.viewBtn === viewPicker.value);
    if (tab && !tab.hidden && !tab.disabled) tab.click();
  });
  new MutationObserver(syncViews).observe(views, { subtree: true, attributes: true, attributeFilter: ['hidden', 'disabled'] });
  App.on('view', () => { viewPicker.value = App.state.view; });
  syncViews();
  App.on('plan', () => {
    $('undoBtn').disabled = !App.state.undo.length; $('redoBtn').disabled = !App.state.redo.length;
    $('undoBtn').title = App.state.undo.length ? `Undo: ${App.state.undo[App.state.undo.length - 1].label} (Ctrl+Z)` : 'Nothing to undo';
    $('seasonYear').textContent = App.planYear();
    const plan = App.state.plan, info = plan.lrfNext || {};
    // the header names the farm whose plan is open (0.94 lets a plan be started for any farm); a plan with no name keeps the planner's own
    document.querySelector('.brand-name').textContent = String((plan.settings && plan.settings.farm) || '').replace(/\s+/g, ' ').trim() || 'Little River';
    fitHeader();
    const waits = App.waiting().length;
    $('buildNote').textContent = BUILD_NOTE + `${plan.plantings.length} plantings${waits ? `, ${waits} more to place` : ''} · ${info.sample ? 'sample plan' : info.source === 'new' && info.startedAt ? `started here on ${String(info.startedAt).slice(0, 10)}` : info.from ? `loaded from ${info.from} on ${String(info.importedAt).slice(0, 10)}` : info.backup ? `started from your backup of ${String(info.backup).slice(0, 10)}` : ''} · ${info.lastExport ? `last backup downloaded ${String(info.lastExport).slice(0, 10)}` : 'no backup downloaded yet'}`;
  });
  // A browser that holds no plan says so across the page, in every view, with the two ways to bring one in.
  // The same strip speaks for a stored plan that would not open: it is kept as it is until he chooses what to do.
  const firstRun = () => {
    const bad = App.state.unreadable || null, show = App.state.ready && (App.isSample() || !!bad);
    $('firstRun').hidden = !show; $('firstRun').classList.toggle('bad', !!bad); $('firstRun').setAttribute('aria-label', bad ? 'The stored plan could not be opened' : 'No plan in this browser');
    $('firstNone').hidden = !!bad; $('firstBad').hidden = !bad;
    if (show && !bad) $('firstNone').querySelector('b').textContent = 'Sample · ' + (App.state.plan.settings?.farm || 'Example farm') + ' · ' + App.planYear() + '. No personal plan loaded.';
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
  function startDialog(over = false) {
    const { h } = root.LRFUI, IO = root.LRFPlanIO, FD = root.LRFFarmDates, year0 = IO.seasonYear();
    const name = h('input', { type: 'text', maxlength: 60, autocomplete: 'organization', 'aria-label': 'Farm name', dataset: { hook: 'start-farm' } });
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
      if (started) { dialog.close(); if (root.LRFMapEdit) root.LRFMapEdit.open(); } else draw();
    });
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    document.body.append(dialog); draw(); dialog.showModal(); name.focus();
  }
  $('firstStart').addEventListener('click', () => startDialog());
  root.LRFStart = { open: over => startDialog(!!over) };

  $('firstFolder').addEventListener('click', () => App.openMyFolder());
  $('firstStored').addEventListener('click', () => App.downloadStored());
  $('firstUse').addEventListener('click', () => App.useShown());
  $('undoBtn').addEventListener('click', App.undo);
  $('redoBtn').addEventListener('click', App.redo);
  // The save indicator and ▾ are one control. A click on the status does what it always did: with a plan folder it writes the file
  // now; with trouble it retries, or opens Cloud sync when the cloud wants a choice or the passphrase; otherwise it opens the menu.
  // ▾ always opens the menu (what Backup opened), which says the status first.
  $('saveState').addEventListener('click', e => {
    const f = App.folder(), failed = $('saveState').dataset.state === 'error';
    if ($('saveState').dataset.ask === 'cloud') { root.LRFBackupUI.openSync(); return; }
    if (failed) { App.retrySave(); return; }
    if (f.connected && !f.conflict) { App.saveNow(); return; }
    e.stopPropagation();
    openMenu();
  });
  // the same act from inside the menu, for a keyboard that came in by ▾
  $('saveSaid').addEventListener('click', e => { if (!e.target.closest('[data-save-act]')) return; $('dataMenu').hidden = true; $('dataBtn').setAttribute('aria-expanded', 'false'); if ($('saveState').dataset.ask === 'cloud') root.LRFBackupUI.openSync(); else App.retrySave(); });

  /**
   * The header on one line with every tab whole, for a farm's name of any length: the brand takes the longest form that leaves the
   * row its room (in full; the name and the year; the name cut shorter, with its "…"). Measured again when the window, the row of
   * views or the header's actions change size (a status said in full, Water turned on, a control another build adds).
   */
  function fitHeader() {
    const top = document.querySelector('header.top'), nav = top && top.querySelector('nav.views'), name = top && top.querySelector('.brand-name');
    if (!nav || !name) return;
    delete top.dataset.brand; name.style.removeProperty('--brand-cut');
    if (document.body.classList.contains('phone')) return;
    if (root.innerWidth <= 1150) {
      top.dataset.brand = 'short';
      return;
    }
    const whole = () => {
      const tabs = [...nav.querySelectorAll('[data-view-btn]')].filter(b => !b.hidden), r = nav.getBoundingClientRect(), last = tabs.length ? tabs[tabs.length - 1].getBoundingClientRect() : r;
      const brand = top.querySelector('.brand').getBoundingClientRect(), acts = top.querySelector('.top-actions').getBoundingClientRect();
      // in full and in short the farm's name is shown as far as its own cap allows: squeezed by the row, the next form is tried
      const named = top.dataset.brand === 'cut' || name.clientWidth >= Math.min(name.scrollWidth, 220) - 1;
      return named && nav.scrollWidth <= nav.clientWidth + 0.5 && last.right <= r.right + 1 && brand.right <= r.left + 0.5 && r.right <= acts.left + 0.5 && top.scrollWidth <= top.clientWidth + 0.5;
    };
    if (whole()) return;
    top.dataset.brand = 'short';
    if (whole()) return;
    top.dataset.brand = 'cut';
    for (let w = Math.floor(name.getBoundingClientRect().width) - 8; w >= 40; w -= 8) { name.style.setProperty('--brand-cut', w + 'px'); if (whole()) return; }
    // and where even its last few letters leave a tab cut (the longest failure line on a small laptop), the name gives way altogether
    name.style.setProperty('--brand-cut', '0px');
  }
  // the header's own parts changing size, or changing at all, measure it again (the window's own resize, below, too)
  const refit = () => fitHeader();
  if (root.ResizeObserver) { const watch = new ResizeObserver(refit); for (const el of [document.querySelector('nav.views'), document.querySelector('.top-actions'), document.querySelector('header.top')]) if (el) watch.observe(el); }
  root.addEventListener('resize', fitHeader);
  // and at once when a thing in the header changes (a count shown, a status said), not a frame later as a size is observed
  const head = document.querySelector('header.top');
  if (head && root.MutationObserver) new MutationObserver(refit).observe(head, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'class', 'data-state'] });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitHeader);

  // Backup menu
  const menu = $('dataMenu'), menuButton = $('dataBtn');
  const closeMenu = () => { menu.hidden = true; menuButton.setAttribute('aria-expanded', 'false'); };
  const { h: element } = root.LRFUI;
  menu.prepend(element('div.review-menu', element('b','Saving destinations'), element('button.link',{type:'button',onclick:()=>{closeMenu();menuButton.focus();}},'Close')));
  $('exportBtn').before(element('b.review-group','Keep a copy'));
  $('exportBtn').after($('photosBtn'));
  $('importBtn').before(element('b.review-group','Replace from a backup'));
  $('changesMenuBtn').before(element('b.review-group','Settings and changes'), $('featuresBtn'));

  // The overview is independent of the work date. Only a deliberate day change moves the crop lens.
  const modeButton = (key,label) => element('button',{type:'button',dataset:{overview:key},onclick:()=>{
    if ($('datePlay').getAttribute('aria-pressed')==='true') $('datePlay').click();
    root.LRFMapLens.set(key); syncMapHeading();
  }},label);
  const whole = modeButton('season','Whole season'), daily = modeButton('crop','On date');
  const gardens = element('select',{'aria-label':'Jump to a garden',onchange:()=>{
    App.select(null);
    if (gardens.value) root.LRFMap.fitGarden(gardens.value,true); else root.LRFMap.fitFarm(true);
  }});
  const work = element('button.week-jump',{type:'button',onclick:()=>root.LRFSowView.open('all',root.LRFTrays.monday(E.d2s(App.state.date)))});
  const title = element('strong'), stats = element('small');
  const mapHeading = element('div.farm-heading',element('div.farm-caption',title,stats),gardens,
    element('div.seg',{'aria-label':'Map period',role:'group'},whole,daily), work);
  $('mapView').before(mapHeading);
  let lastWeek;
  function syncMapHeading() {
    if (!App.state.ready || App.state.view!=='map') return;
    const {date,plan}=App.state, lens=root.LRFMapLens.choice();
    whole.setAttribute('aria-pressed',String(lens==='season'));
    daily.setAttribute('aria-pressed',String(lens==='crop'));
    daily.textContent=root.LRFUI.day(date);
    title.textContent=App.state.mapImageUrl ? 'Farm map' : 'Bed layout';
    stats.textContent=plan.plantings.length.toLocaleString()+' plantings · '+$('mapBeds').children.length+' mapped spaces';
    const week=root.LRFTrays.monday(E.d2s(date));
    if (document.body.classList.contains('season-playing')) {
      work.textContent='Week of '+root.LRFUI.day(E.s2d(week))+' ›'; lastWeek=null;
    } else if (lastWeek!==week) {
      lastWeek=week;
      const counts=root.LRFSowView.weekCounts(week);
      work.textContent='Week of '+root.LRFUI.day(E.s2d(week))+' · '+(counts.nursery+counts.field)+' jobs ›';
    }
  }
  function updateGardens(){
    if(!App.state.ready)return;
    const before=gardens.value;
    const ids = new Set(App.state.plan.beds.filter(b=>b.active!==false&&!App.state.engine.isPool(b)).map(b=>b.gardenId));
    gardens.replaceChildren(new Option('All gardens',''), ...App.state.plan.gardens.filter(g=>g.active!==false&&ids.has(g.id)).sort((a,b)=>a.name.localeCompare(b.name)).map(g=>new Option(g.name,g.id)));
    if(ids.has(before))gardens.value=before;
    lastWeek=null;
    syncMapHeading();
  }
  App.on('plan',updateGardens);
  App.on('date',syncMapHeading);
  App.on('view',syncMapHeading);
  $('mapFit').addEventListener('click',()=>{gardens.value='';});
  new MutationObserver(syncMapHeading).observe($('mapLensBtn'),{childList:true});
  new MutationObserver(syncMapHeading).observe($('datePlay'),{attributeFilter:['aria-pressed']});
  const context = element('div.field-context',{hidden:true,role:'status'});
  document.body.append(context);
  document.addEventListener('focusin',e=>{
    const input=e.target;
    const text=input.dataset.explain || (input.matches('.as-cell input, #ycCard input') ? input.title : '');
    if (!text) return;
    context.textContent=text;
    context.hidden=false;
    context.classList.toggle('above',input.getBoundingClientRect().bottom>innerHeight-100);
  });
  document.addEventListener('focusout',()=>{context.hidden=true;});
  function fitSaveMenu() {
    if (menu.hidden) return;
    const anchor = menu.parentElement.getBoundingClientRect();
    menu.style.setProperty('--menu-from', Math.ceil(anchor.bottom + 6) + 'px');
    menu.style.right = Math.min(0, Math.floor(anchor.right - menu.offsetWidth - 8)) + 'px';
  }
  function openMenu() {
    menu.hidden = false;
    menuButton.setAttribute('aria-expanded', 'true');
    menu.scrollTop = 0;
    fitSaveMenu();
  }
  menuButton.addEventListener('click', e => {
    e.stopPropagation();
    if (menu.hidden) openMenu();
    else closeMenu();
  });
  root.addEventListener('resize', fitSaveMenu);
  if (root.ResizeObserver) new ResizeObserver(fitSaveMenu).observe(document.querySelector('header.top'));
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
    const destination = $('saveNowNote');
    if (f.needsPermission) destination.textContent = 'Asks to reconnect the folder (Ctrl+S)';
    else if (f.conflict) destination.textContent = 'Choose which plan to keep before saving';
    else if (f.connected) destination.textContent = `Writes the plan file in “${f.name}”${cloud ? ' and sends it to the cloud' : ''} (Ctrl+S)`;
    else destination.textContent = cloud ? 'Sends the plan to the cloud now (Ctrl+S)' : 'Downloads a backup file (Ctrl+S)';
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
  const OVER = ['dialog:modal', '.card-cal', '.card-menu', '#shareAsk'].join(', ');
  document.addEventListener('input', e => { if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName || '')) unsent.add(e.target); }, true);
  for (const kind of ['change', 'focusout']) document.addEventListener(kind, e => { if (e.target) unsent.delete(e.target); }, true);
  document.addEventListener('keydown', e => {
    const typing = /^(INPUT|SELECT|TEXTAREA)$/.test((e.target && e.target.tagName) || '') && e.target.type !== 'range';
    const mod = e.ctrlKey || e.metaKey;
    // While a box holds typing the plan has not taken yet, the undo and redo keys are the box's own: they take back that typing,
    // never the plan's last change. Once the typing is taken (or with a list box or a tick in focus, which hold none) the keys
    // are the planner's, as they are anywhere outside a box: a figure just typed and taken is still undone from its own box.
    const writing = typing && unsent.has(e.target);
    if (mod && !writing && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? App.redo() : App.undo(); return; }
    if (mod && !writing && e.key.toLowerCase() === 'y') { e.preventDefault(); App.redo(); return; }
    // Escape with a sheet or dialog open closes that, and nothing behind it
    if (e.key === 'Escape' && document.querySelector('dialog[open]')) return;
    // (the series tool is a form: Escape leaves it from inside its fields too, and nothing is added)
    if (e.key === 'Escape') { if (!menu.hidden) closeMenu(); else if (App.state.armed) App.arm(null); else if (App.state.sel && !typing) App.select(null); return; }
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
    if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && (App.state.view === 'map' || App.state.view === 'timeline')) { e.preventDefault(); App.setDate(E.addDays(App.state.date, (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 7 : 1))); }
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

  App.start().catch(error => {
    $('inspectorBody').textContent = `The planner could not start: ${error && error.message ? error.message : error}`;
    $('saveState').textContent = 'Not loaded'; $('saveState').dataset.state = 'error';
  });
})(window);

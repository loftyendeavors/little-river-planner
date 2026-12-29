/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The farm's own page (#1298): its name and dates, the parts of the planner it uses, and where the plan is kept. The farm's name in the bar
 * opens it, and on a phone its line under More. It is built once and says what is true each time it is on screen; what a press opens
 * belongs to the file that is named beside it. The sheet "Take a copy" stands here too: a backup, the plan folder, loading a backup.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, Parts = root.LRFParts, E = root.LRFEngine, F = root.LRFFeatures, FD = root.LRFFarmDates, UI = root.LRFUI, { $, h, num } = UI;
  const isOpen = () => App.state.view === 'farm';
  const clock = d => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const many = (n, one) => `${num(n)} ${one}${n === 1 ? '' : 's'}`;
  /** A moment as short as it can be said: the time on the same day, else the day. */
  const when = iso => {
    const d = new Date(iso);
    return !Number.isFinite(+d) ? '' : d.toDateString() === new Date().toDateString() ? clock(d) : UI.day(d);
  };
  const money = UI.dollars;
  const say = (el, text, strong) => {
    el.textContent = text;
    el.toggleAttribute('data-strong', !!strong);
  };

  // ── the farm: its name, the plan's year and its five dates, each set where it stands ──
  const inputs = {
    farm: h('input.np-set', { type: 'text', maxlength: 60, id: 'farmName', dataset: { hook: 'farm-page-name' }, onchange: () => named({ farm: inputs.farm.value }), onblur: () => drawFarm() }),
    year: h('input.np-set', { type: 'number', min: 2000, max: 2100, step: 1, id: 'farmYear', dataset: { hook: 'farm-page-year' }, onchange: () => named({ year: inputs.year.valueAsNumber }), onblur: () => drawFarm() }),
  };
  const place = h('button.np-set.np-set-door', { type: 'button', id: 'farmPlace', 'aria-haspopup': 'dialog', dataset: { hook: 'farm-place' }, onclick: e => root.LRFFarmPlace.open(e.currentTarget) }, h('span'), Parts.icon('right'));
  const behind = h('button.np-set.np-set-door', { type: 'button', id: 'farmBehind', dataset: { hook: 'farm-behind' }, onclick: () => {
    if (Parts.onPhone()) return root.LRFMapBack.choose(() => drawFarm());
    App.setView('map');
    return root.LRFMapPage.behind();
  } }, h('span'), Parts.icon('right'));
  const gardens = h('button.np-set.np-set-door', { type: 'button', id: 'farmGardens', dataset: { hook: 'farm-gardens' }, onclick: () => root.LRFGardenMaker.open() }, h('span', 'Make a garden'), Parts.icon('right'));
  const days = new Map(), frostFree = h('small');
  /** Only what was typed is sent, beside what the plan has now. A name or a year that is refused goes back to the plan's own. */
  function named(typed) {
    if (!App.setFarmInfo({ farm: (App.state.plan.settings || {}).farm || '', year: App.planYear(), ...typed })) drawFarm(true);
  }
  const plantings = n => many(n, 'planting');
  /** What a date would do to the plan, said on the calendar before it is picked. */
  function moves(f, value) {
    const view = App.farmDatesPreview({ ...App.farmDates().dates, [f.key]: value.slice(5) }), lines = [];
    if (view.errors.length) return view.errors.map(x => h('p', x.text));
    if (!Object.keys(view.changed).length) lines.push('The date the plan has now');
    else if (view.same) lines.push('No planting changes');
    else {
      if (view.harvest.length) lines.push(`${plantings(view.harvest.length)} end harvest on another day`);
      if (view.dates.length + view.out.length) lines.push(`${plantings(view.dates.length + view.out.length)} sown or moved out on another day`);
      if (view.ground.fresh.length) lines.push(many(view.ground.fresh.length, 'new double booking'));
      if (Math.abs(view.worth[1] - view.worth[0]) >= 0.5) lines.push(`Projected revenue ${money(view.worth[0])} to ${money(view.worth[1])}`);
      if (!lines.length) lines.push('No harvest moves');
    }
    return [h('p', h('b', UI.day(E.s2d(value)))), ...lines.map(x => h('p', x))];
  }
  function pick(f, el) {
    const { year, dates } = App.farmDates();
    root.LRFCard.pickDay(el, { title: f.label, value: `${year}-${dates[f.key]}`, min: `${year}-01-01`, max: `${year}-12-31`, hook: 'farm-date-cal', says: value => moves(f, value),
      pick: value => App.setFarmDates({ ...App.farmDates().dates, [f.key]: value.slice(5) }) });
  }
  const setting = (name, control) => h('div.np-farm-row', h('label', { for: control.id }, name), control);
  function farmRows() {
    for (const f of FD.FIELDS) days.set(f.key, h('button.np-set', { type: 'button', id: `farm-${f.key}`, 'aria-haspopup': 'dialog', title: f.does, dataset: { hook: 'farm-date', key: f.key }, onclick: e => pick(f, e.currentTarget) }));
    return [setting('Name', inputs.farm), setting('Where it is', place), setting('Behind the Map', behind), setting('Gardens', gardens), setting('Year', inputs.year), ...FD.FIELDS.map(f => setting(f.label, days.get(f.key)))];
  }
  /** A box being typed in is left alone, unless what it holds was refused; it is drawn again as it is left. */
  function drawFarm(refused) {
    const { year, dates } = App.farmDates(), { last, first } = App.state.engine.frostDates(year);
    const known = E.validDate(last) && E.validDate(first) && last < first;
    frostFree.textContent = known ? `${E.dayDiff(first, last)} days without frost` : 'The frost dates are not set';
    if (refused || document.activeElement !== inputs.farm) inputs.farm.value = (App.state.plan.settings || {}).farm || '';
    if (refused || document.activeElement !== inputs.year) inputs.year.value = App.planYear();
    place.firstChild.textContent = root.LRFFarmPlace.words();
    behind.firstChild.textContent = root.LRFMapBack.word();
    behind.labels[0].textContent = Parts.onPhone() ? 'Background' : 'Behind the Map';
    for (const f of FD.FIELDS) days.get(f.key).textContent = FD.word(dates[f.key]);
  }

  // ── what the farm does: each part of the planner that can be switched (js/features.js) ──
  const SIGNS = { climate: 'houses', water: 'drop', towers: 'tower', crates: 'crate' };
  /** What a part holds in this plan, in one figure; empty where it holds nothing yet. */
  function holds(key) {
    const { plan, engine } = App.state;
    if (key === 'climate') {
      const n = root.LRFHouseControls.records(root.LRFHousesData.filter(r => !r.offController), (plan.lrfNext || {}).houses).length;
      return n ? many(n, 'house') : '';
    }
    if (key === 'water') {
      const n = Object.keys(((plan.lrfNext || {}).waterFeed || {}).zones || {}).length;
      return n ? many(n, 'zone') : '';
    }
    const mine = key === 'towers' ? b => engine.isTower(b) : b => engine.isCt(b);
    const n = plan.plantings.map(p => p.bedId && engine.bedOf(p.bedId)).filter(b => b && mine(b)).length;
    return n ? many(n, 'planting') : '';
  }
  const parts = new Map();
  let partsHost = null, partsCard = null;
  function part(f) {
    const note = h('small'), side = Parts.toggle(f.name, () => turn(f));
    side.dataset.hook = 'feature-switch';
    return { note, side, el: h('div.np-farm-row', { title: f.line, dataset: { hook: 'feature-row', feature: f.key } }, Parts.icon(SIGNS[f.key]), h('b', f.name), note, side) };
  }
  /** On is one press. Off is asked first, because a page or a part of several pages goes with it. */
  async function turn(f) {
    if (!App.feature(f.key)) return App.setFeature(f.key, true);
    const kept = holds(f.key);
    const ok = await UI.confirm({ title: `Turn off ${f.name}?`, confirmLabel: `Turn off ${f.name}`,
      body: `It leaves the planner on every device. ${kept ? `Its ${kept} stay in the plan and come` : 'What it recorded stays in the plan and comes'} back when you turn it on again.` });
    return ok && App.setFeature(f.key, false);
  }
  function drawParts() {
    const rows = F.rows(App.friendsFarm());
    for (const f of rows) if (!parts.has(f.key)) parts.set(f.key, part(f));
    const els = rows.map(f => parts.get(f.key).el);
    if (els.length !== partsHost.children.length || els.some((el, i) => el !== partsHost.children[i])) partsHost.replaceChildren(...els);
    partsCard.hidden = !rows.length;
    for (const f of rows) {
      const p = parts.get(f.key), on = App.feature(f.key), what = holds(f.key);
      p.side.setAttribute('aria-checked', String(on));
      p.el.dataset.on = String(on);
      say(p.note, what ? (on ? what : `${what} kept`) : on ? 'Nothing in it yet' : 'Off');
    }
  }

  // ── the plan: how it is kept, and what can be done with it ──
  function door(name, sign, run, id, dataset) {
    const note = h('small');
    return { note, el: h('button.np-farm-row', { type: 'button', id, dataset, onclick: run }, Parts.icon(sign), h('b', name), note, Parts.icon('right')) };
  }
  let doors = null;
  /** The newest snapshot is read from this browser's own store: nothing is asked of the cloud for a line on a page. */
  async function drawNewest() {
    let list = [];
    try {
      list = await root.LRFSnaps.list();
    } catch (_) { /* no database here: the line says there is none */ }
    say(doors.snaps.note, list.length ? `Newest ${when(list[0].at)}` : 'None yet');
  }
  function drawPlan() {
    const last = (App.state.plan.lrfNext || {}).lastExport, gaps = App.photoGaps(), missing = gaps.varieties + (gaps.map ? 1 : 0);
    say(doors.copy.note, last ? `Last one ${when(last)}` : 'None yet');
    say(doors.photos.note, missing ? `${num(missing)} missing` : 'Farm and varieties', missing);
    const fresh = root.LRFChanges.fresh(), newer = 'newer' in doors.news.el.dataset;
    say(doors.news.note, newer ? 'A newer version is ready' : fresh ? `${many(fresh, 'new thing')}` : `Preview ${root.LRFChanges.running()}`, newer || fresh);
    const day = root.LRFPutAway.practiceDay();
    say(doors.practice.note, day ? `${UI.day(E.s2d(day))}, with Scout` : 'Today, with Scout');
    doors.practice.el.hidden = !root.LRFPutAway.canOpen();
    say(doors.july.note, `${E.s2d(root.LRFPutAway.julyDay()).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}, with Water`);
    doors.july.el.hidden = doors.practice.el.hidden || !Object.keys(App.state.plan.lrfNext?.waterFeed?.zones || {}).length;   // with no zone set up there is nothing to fill in
    doors.snaps.el.hidden = !App.snapshotsKept();
    const sync = App.syncInfo();
    const locked = sync.status === 'signin';
    say(doors.sync.note, locked ? 'Needs the passphrase' : sync.configured ? 'On' : 'Off', locked);
    doors.sync.el.hidden = !sync.supported;
    drawNewest();
  }

  // ── "Take a copy" ──
  let sheet = null, photoSheet = null;
  const line = (id, name, note, run) => h('button.np-door', { type: 'button', id, onclick: run }, h('span', h('b', name), note ? h('small', { id: id.replace(/(Btn)?$/, 'Note') }, note) : null));
  const act = run => () => {
    sheet.close();
    run();
  };
  const at = iso => {
    const d = new Date(iso);
    return Number.isFinite(+d) ? `${UI.day(d)}, ${clock(d)}` : 'an unknown time';
  };
  /** The plan folder and the one thing to do about it: choose it, reconnect it, settle which plan it holds, or leave it. */
  function drawFolder() {
    const f = App.folder(), cloud = App.syncInfo().configured;
    const filed = f.connected && !f.conflict, rows = [];
    $('saveNowBtn').hidden = !filed && !cloud;   // with neither a folder nor a cloud it would download a file, as the first line does
    $('saveNowNote').textContent = (filed ? `Writes the plan file in “${f.name}”${cloud ? ' and sends it to the cloud' : ''}` : 'Sends the plan to the cloud') + (Parts.onPhone() ? '' : ' (Ctrl+S)');
    if (!f.supported) rows.push(h('p', App.storage() === 'cloud' ? 'On this page the plan is saved to the page’s own database as you work. Saving to a file by itself needs the site opened in Chrome or Edge on a computer.' : 'This browser cannot write to a folder by itself; Chrome and Edge on a computer can.'));
    else if (f.needsPermission) rows.push(line('folderReconnect', `Reconnect the folder “${f.name}”`, 'The browser asks before it lets the planner write there again', act(App.reconnectFolder)));
    else if (f.conflict) {
      const c = f.conflict;
      rows.push(h('p', c.broken ? `“${f.name}” holds a plan file that cannot be read.` : `“${f.name}” holds a plan saved ${at(c.savedAt || c.modified)}${c.mine ? ' from this browser' : ' somewhere else'}, with ${c.plantings} plantings. Nothing is written there until you choose.`));
      if (!c.broken) rows.push(line('folderOpen', 'Open the folder’s plan', 'Replaces the plan open here', act(App.openFolderPlan)));
      rows.push(line('folderOverwrite', 'Keep this plan, and save it over the folder’s', 'The folder’s plan file is replaced', act(App.overwriteFolder)));
    } else if (f.connected) {
      rows.push(h('p', { id: 'folderNote' }, `Kept in the folder “${f.name}”${f.savedAt ? `, last written ${at(f.savedAt)}` : ''}. Saved there a moment after every change, with a copy of each earlier day in “history”.`),
        line('folderLeave', 'Stop saving to this folder', 'Its files are left as they are', act(App.leaveFolder)));
    }
    if (f.supported && f.connected) rows.push(line('folderChange', 'Change folder', '', act(App.chooseFolder)));
    else if (f.supported && !f.needsPermission) rows.push(line('folderChoose', 'Keep the plan in a folder', 'Saved there by itself as you work', act(App.chooseFolder)));
    $('folderMenu').replaceChildren(...rows);
  }
  function makeSheet() {
    sheet = Parts.sheet('Take a copy', { id: 'copySheet', hook: 'copy-sheet', close: () => sheet.close() },
      line('exportBtn', 'Download a copy', 'The plan as one file, to keep somewhere safe', act(App.exportBackup)),
      line('saveNowBtn', 'Save now', ' ', act(App.saveNow)), h('div', { id: 'folderMenu' }),
      line('importBtn', 'Load a copy', 'It takes the place of this plan', act(() => $('importFile').click())));
    const choosePhotos = () => {
      photoSheet.close();
      $('photosFile').click();
    };
    photoSheet = Parts.sheet('Photos', { id: 'photosSheet', hook: 'photos-sheet', close: () => photoSheet.close() },
      h('p', 'Add the photo of your farm, or your variety photos: a complete copy (.zip) or the plan folder’s thumbnails.json. Your plan is not replaced.'),
      line('photosChooseBtn', 'Choose files', '', choosePhotos));
    document.body.append(sheet, photoSheet);
    for (const name of ['folder', 'plan', 'sync']) App.on(name, drawFolder);
    drawFolder();
  }

  // ── the page ──
  /** One card: its name over one gray line, and its rows. */
  const card = (head, note, body, hook) => h('section.np-card.np-farm-card', { dataset: { hook } }, h('header', h('h2', head), note), body);
  let name = null;
  function make() {
    name = h('h1');
    const openCopy = () => {
      drawFolder();   // the width may have changed since it was drawn: a phone's line leaves out the keyboard shortcut
      sheet.showModal();
    };
    doors = {
      sync: door('Devices and sync', 'devices', () => root.LRFBackupUI.openSync(), 'syncBtn', { hook: 'sync-open' }),
      snaps: door('Earlier versions', 'clock', () => root.LRFBackupUI.openSnaps(), 'snapBtn', { hook: 'snaps-open' }),
      copy: door('Take a copy', 'file', openCopy, 'copyBtn', { hook: 'copy-open' }),
      photos: door('Photos', 'photo', () => photoSheet.showModal(), 'photosBtn', { hook: 'photos-open' }),
      news: door('What’s new', 'spark', () => root.LRFChanges.open(), 'buildChip', { hook: 'changes-open' }),
      practice: door('Practice day', 'day', () => root.LRFPutAway.open({ day: root.LRFPutAway.practiceDay() }), 'practiceBtn', { hook: 'practice-open' }),
      july: door('Practice week', 'day', () => root.LRFPutAway.open({ day: 'july' }), 'julyBtn', { hook: 'july-open' }),
    };
    partsHost = h('div');
    partsCard = card('What your farm does', h('small', 'Off hides it, nothing is lost'), partsHost, 'farm-parts');
    $('farmView').append(h('header.np-top', Parts.key('', () => root.LRFPhoneBar.open(), { icon: 'left', look: 'white', label: 'Back' }), name, root.LRFScoutGuide.markKey()),
      card('Your farm', frostFree, h('div', farmRows()), 'farm-dates'), partsCard,
      card('Your plan', h('div.np-farm-said', { id: 'saveSaid', dataset: { hook: 'save-said' } }), h('div', Object.values(doors).map(d => d.el), h('div.np-farm-keys', root.LRFInvite.keys())), 'farm-plan'));
    $('saveSaid').addEventListener('click', e => {
      if (!e.target.closest('[data-save-act]')) return;
      if ($('saveState').dataset.ask === 'cloud') root.LRFBackupUI.openSync();
      else App.retrySave();
    });
  }
  function draw() {
    if (!isOpen() || !App.state.ready) return;
    name.textContent = $('dataBtn').querySelector('.np-farm-name').textContent;
    drawFarm();
    drawParts();
    drawPlan();
  }
  const open = () => root.LRFSowView.openPage('farm');
  function init() {
    makeSheet();
    make();
    $('dataBtn').addEventListener('click', open);
    for (const what of ['view', 'plan', 'sync', 'photos', 'snaps']) App.on(what, draw);
    new MutationObserver(draw).observe(doors.news.el, { attributeFilter: ['data-newer'] });
  }
  root.LRFFarmPage = { init, open };
})(window);

/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — the two windows opened from the farm's page: Cloud sync and Earlier versions, the strip that asks which plan to keep, and the strip of a window that only shows the plan. */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, { h } = UI;
  const $ = UI.$;
  const sync = () => App.sync();
  const Parts = root.LRFParts;
  const when = iso => { if (iso == null || iso === '') return 'at an unknown time'; const d = new Date(iso); if (!Number.isFinite(+d)) return 'at an unknown time'; const t = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); return d.toDateString() === new Date().toDateString() ? `today at ${t}` : `${UI.MONTHS[d.getMonth()]} ${d.getDate()} at ${t}`; };
  const plural = (n, word) => `${UI.num(n)} ${word}${n === 1 ? '' : 's'}`;
  const hereCount = () => App.state.plan.plantings.length;
  /** What the cloud's plan says of itself, as a row of labelled figures. */
  function cloudFacts(cloud) {
    const m = (cloud && cloud.meta) || {};
    return h('span.bk-facts', h('span', 'saved ', h('b', when(m.savedAt))), m.label ? h('span', 'on ', h('b', m.label)) : null, Number.isFinite(m.plantings) ? h('span', h('b', UI.num(m.plantings)), ' plantings') : null);
  }
  function deviceGuess() {
    const ua = (root.navigator && root.navigator.userAgent) || '';
    return /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android phone' : /Windows/.test(ua) ? 'Windows computer' : /Mac OS X|Macintosh/.test(ua) ? 'Mac' : /CrOS/.test(ua) ? 'Chromebook' : /Linux/.test(ua) ? 'Linux computer' : '';
  }

  // ───────────────────────── which plan to keep ─────────────────────────
  async function openCloud() {
    const c = App.syncInfo(), dirty = c.status === 'conflict' && !App.isSample();
    if (dirty) {
      const m = (c.cloud && c.cloud.meta) || {};
      const ok = await UI.confirm({ title: 'Open the cloud’s plan here?', body: `The plan in this browser (${plural(hereCount(), 'planting')}) is replaced by the one in the cloud, saved ${when(m.savedAt)}${m.label ? ` on ${m.label}` : ''}${Number.isFinite(m.plantings) ? ` with ${plural(m.plantings, 'planting')}` : ''}. The plan here is kept first, under Earlier versions on the farm’s page.`, confirmLabel: 'Open the cloud’s plan' });
      if (!ok) return false;
    }
    const ok = await sync().openCloud();
    if (ok) UI.toast(`The cloud’s plan is open here${dirty ? '. The plan that was here is under Earlier versions, on the farm’s page' : ''}.`);
    return ok;
  }
  async function keepMine() {
    const c = App.syncInfo(), m = (c.cloud && c.cloud.meta) || {};
    const ok = await UI.confirm({ title: 'Save this plan over the cloud’s?', body: `The plan in the cloud, saved ${when(m.savedAt)}${m.label ? ` on ${m.label}` : ''}${Number.isFinite(m.plantings) ? ` with ${plural(m.plantings, 'planting')}` : ''}, is replaced by the one in this browser (${plural(hereCount(), 'planting')}). The cloud keeps the replaced plan as an earlier version. Other devices are offered this plan the next time they sync.`, confirmLabel: 'Save over the cloud’s', danger: true });
    if (!ok) return false;
    const done = await sync().keepMine();
    if (done) UI.toast('The cloud now holds this plan. The one it held is kept there as an earlier version.');
    return done;
  }
  async function sendHeldPlan() {
    const ok = await UI.confirm({
      title: 'Send this browser’s plan to the invited farm?',
      body: `The invited farm holds no plan yet. Sending copies the plan open in this browser (${plural(hereCount(), 'planting')}) into that farm’s cloud storage so anyone with its invite can open it.`,
      confirmLabel: 'Send this plan',
      danger: true,
    });
    if (!ok) return false;
    const done = await sync().keepMine();
    if (done) UI.toast('The cloud now holds this plan.');
    return done;
  }
  /** The switch: "Keep both, record by record" on this device, or "Ask me which plan to keep". Turned on, the plan is kept first: a named version (it goes to the cloud) and a copy. */
  let switching = false;
  async function setJoin(on) {
    if (switching) return false;
    const c = App.syncInfo();
    if (on === c.join) return true;
    if (on) {
      if (!c.canJoin) { UI.toast('The sync service in your Cloudflare is older than version 3. Plans are joined once it is updated.'); return false; }
      const ok = await UI.confirm({ title: 'Keep both devices’ changes?', body: 'When this device and another have both changed the plan, the two are joined record by record instead of asking which plan to keep: a sowing ticked on one and a bed moved on the other are both kept. Where both changed the same thing, the other device’s stands and yours is shown, to put back with one press. First this plan is kept under Earlier versions and a copy is downloaded. This is set on each device, and can be turned off here at any time.', confirmLabel: 'Keep this plan first, and turn it on' });
      if (!ok) return false;
      switching = true; drawSync();
      let why = '';
      try {
        const snap = await App.snapshot(`Before joining plans from two devices, ${UI.day(new Date())}`);
        if (!snap) why = 'The plan could not be kept first, so nothing was turned on.';
        else if (!(await App.exportBackup())) why = 'The copy was not saved, so nothing was turned on.';
      } finally { switching = false; }
      if (why) { UI.toast(why); drawSync(); return false; }
    }
    await sync().setJoin(!!on);
    UI.toast(on ? 'On this device, plans from two devices are now joined record by record.' : 'On this device, the planner asks which plan to keep again.');
    drawSync();
    return true;
  }
  /** What the last taking-in could not keep as each device left it, one row a thing. */
  let diffDlg = null;
  function openDiffered() {
    const j = App.joined();
    if (diffDlg || !j || !j.rows.length) return;
    const list = h('div', { id: 'joinList', dataset: { hook: 'join-list' } }), lead = h('small', { id: 'joinLead' });
    const close = () => { if (!diffDlg) return; diffDlg = null; el.close(); el.remove(); };
    const el = Parts.sheet('Changed on both devices', { id: 'joinDlg', shut: 'joinClose', note: lead, close: () => close() }, list,
      h('p.np-dialog-foot', 'The plan as it stood here just before is under Earlier versions, on the farm’s page.'),
      App.syncInfo().itself ? h('div.np-sync-keys', h('button.np-key', { type: 'button', id: 'joinDone', onclick: () => App.doneJoined() }, 'Done')) : null);
    diffDlg = { el, list, close };
    document.body.append(el); drawDiffered(); el.showModal();
  }
  function drawDiffered() {
    const d = diffDlg, j = App.joined();
    if (!d) return;
    if (!j || !j.rows.length) { d.close(); return; }
    const at = x => `${x.from} ${when(new Date(x.at).toISOString())}`, one = j.rows.every(r => r.at === j.at);   // `one`: all from the last taking-in
    $('joinLead').textContent = one ? `Taken in from ${at(j)}. Where both devices changed the same thing, ${j.from === 'another device' ? 'the other device’s' : j.from + '’s'} stands.` : 'Where both devices changed the same thing, the other device’s stands.';
    d.list.replaceChildren(...j.rows.map(r => h('div.np-sync-row.np-differs', { dataset: { hook: 'join-row', used: r.used ? '1' : '' } },
      h('span', h('b', r.what), h('small', one ? r.where : `${r.where}, from ${at(r)}`), h('span', r.note || (r.used ? `Yours is back: ${r.mine}` : `Now ${r.theirs}. Yours was ${r.mine}.`))),
      r.item ? h('button.np-key', { type: 'button', 'data-look': 'pale', dataset: { hook: 'join-use' }, onclick: () => App.useMine(r.item) }, 'Use mine') : null,
      r.version ? h('button.np-key', { type: 'button', 'data-look': 'pale', dataset: { hook: 'join-version' }, onclick: () => { d.close(); openSnaps(); } }, 'Earlier versions') : null)));
  }
  function strip() {
    const host = $('syncStrip'), c = App.syncInfo(), j = App.joined(), told = App.state.ready && !c.itself && !!j && j.rows.length > 0 && c.status !== 'conflict' && !c.offer, show = App.state.ready && (c.status === 'conflict' || !!c.offer || told);
    if (App.windowState()) { host.hidden = true; host.replaceChildren(); return; }   // not in a window that only shows the plan: nothing can be chosen there
    host.hidden = !show;
    if (!show) { host.replaceChildren(); return; }
    const busy = !!c.busy, btn = (id, label, run, kind) => h('button.btn' + (kind ? '.' + kind : ''), { type: 'button', id, disabled: busy, onclick: run }, label);
    host.classList.toggle('bad', c.status === 'conflict');
    if (told) {
      host.setAttribute('aria-label', 'Changes from another device were taken in');
      host.replaceChildren(
        h('p', { id: 'syncStripText' }, h('b', `Changes from ${j.from} were taken in.`), ` ${UI.num(j.rows.length)} thing${j.rows.length === 1 ? ' was' : 's were'} changed on both devices.`),
        h('div.first-run-actions', btn('stripDiffered', 'See what differed', openDiffered, 'primary'), btn('stripJoinDone', 'Done', () => App.doneJoined())));
    } else if (c.status === 'conflict') {
      host.setAttribute('aria-label', 'The cloud and this browser hold different plans');
      host.replaceChildren(
        h('p', { id: 'syncStripText' }, h('b', c.first ? 'The cloud already holds a plan, and so does this browser.' : 'The cloud and this browser hold different plans.'), ' Nothing is sent or replaced until you choose. ', c.join && c.joinNote ? h('span', { id: 'syncStripWhy' }, `They were not joined: ${c.joinNote} `) : null,
          h('span.bk-pair', h('span.bk-label', 'In the cloud'), cloudFacts(c.cloud)), h('span.bk-pair', h('span.bk-label', 'Here'), h('span.bk-facts', h('span', h('b', UI.num(hereCount())), ' plantings'), c.first ? null : h('span', 'changed since the last sync')))),
        h('div.first-run-actions', btn('stripOpen', 'Open the cloud’s plan', openCloud), btn('stripKeep', 'Keep this plan, and save it over the cloud’s', keepMine)));
    } else {
      host.setAttribute('aria-label', 'A newer plan is in the cloud');
      host.replaceChildren(
        h('p', { id: 'syncStripText' }, h('b', 'A newer plan is in the cloud.'), ' Nothing has been changed here since the last sync. ', h('span.bk-pair', h('span.bk-label', 'In the cloud'), cloudFacts(c.cloud))),
        h('div.first-run-actions', btn('stripOpen', 'Open it', openCloud, 'primary'), btn('stripLater', 'Not now', () => sync().snooze())));
    }
  }

  // ───────────────────────── a window that only shows the plan ─────────────────────────
  // One window of a browser holds the plan (js/store.js). Any other says so across the page, in every view, with the one thing to do about it.
  let taking = false;
  function windowStrip() {
    const host = $('windowStrip'), why = App.windowState(), show = App.state.ready && !!why && !App.crew;
    if (!host) return;
    host.hidden = !show;
    if (!show) { host.replaceChildren(); return; }
    const reload = () => root.location.reload(), btn = (id, label, run, title) => h('button.btn.primary', { type: 'button', id, title, disabled: taking, onclick: run }, label);
    if (why === 'window') {
      host.setAttribute('aria-label', 'The planner is open in another window');
      host.replaceChildren(
        h('p', { id: 'windowStripText' }, h('b', 'The planner is open in another window of this browser.'), ' Changes are made there.'),
        h('div.first-run-actions', btn('windowUse', taking ? 'Asking the other window…' : 'Use this window instead', async () => {
          taking = true;
          windowStrip();
          try {
            await App.useThisWindow();
          } finally {
            taking = false;
            windowStrip();
          }
        }, 'The other window saves what it has and stops taking changes. This one opens the plan again and carries on.')));
    } else {
      host.setAttribute('aria-label', why === 'moved' ? 'The plan is being worked on in another window' : 'The plan was changed in another window');
      host.replaceChildren(
        h('p', { id: 'windowStripText' }, h('b', why === 'moved' ? 'The plan is now being worked on in another window.' : 'The plan was changed in another window.'), ' Nothing done here is saved.'),
        h('div.first-run-actions', btn('windowReload', 'Reload', reload, 'Opens the plan again as it is stored now')));
    }
  }

  // ───────────────────────── Cloud sync ─────────────────────────
  let syncDlg = null;
  function openSync() {
    if (syncDlg) return;
    const body = h('div.bk-body'), say = h('p.dlg-status', { id: 'syncSay', role: 'status', 'aria-live': 'polite' });
    const note = h('small'), el = Parts.sheet('Devices and sync', { id: 'syncDlg', shut: 'syncClose', note, close: () => close() }, body);
    const close = () => { if (!syncDlg) return; syncDlg = null; el.close(); el.remove(); };
    syncDlg = { el, body, note, status: say, say: (text, kind) => { say.textContent = text || ''; say.dataset.kind = kind || ''; }, close, typed: { url: null, label: null }, working: false };
    document.body.append(el); drawSync(); el.showModal();
    if (!App.syncInfo().configured) el.querySelector('input')?.focus();
  }
  function drawSync() {
    const d = syncDlg; if (!d) return;
    d.note.textContent = '';
    const c = App.syncInfo(), s = sync(), body = d.body, active = document.activeElement && document.activeElement.id;
    if (!c.supported || !s) {
      UI.add(UI.clear(body), h('p', 'Sync works from the planner’s web address. This copy was opened another way (a file on the computer, or inside another page), so its plan stays here only.'));
      return;
    }
    if (!c.configured) {
      // not set up in this browser, or the passphrase is wanted again
      const again = c.status === 'signin';
      const url = h('input.np-input', { id: 'syncUrl', type: 'url', inputMode: 'url', autocomplete: 'off', spellcheck: false, placeholder: 'https://lrf-plan-sync.your-name.workers.dev', value: d.typed.url != null ? d.typed.url : c.url, oninput: e => { d.typed.url = e.target.value; } });
      const key = h('input.np-input', { id: 'syncKey', type: 'password', autocomplete: 'off', value: (body.querySelector('#syncKey') || {}).value || '' });
      const label = h('input.np-input', { id: 'syncLabel', type: 'text', maxLength: 40, autocomplete: 'off', placeholder: 'Work laptop', value: d.typed.label != null ? d.typed.label : c.label || deviceGuess(), oninput: e => { d.typed.label = e.target.value; } });
      const go = h('button.np-key', { type: 'submit', id: 'syncConnect', 'data-look': 'go', 'data-big': true, disabled: d.working }, d.working ? 'Connecting…' : again ? 'Sign in' : 'Connect');
      const connect = async e => {
        e.preventDefault();
        if (d.working) return;
        d.working = true; go.disabled = true; go.textContent = 'Connecting…'; d.say('Asking the service…');
        try {
          const now = await s.connect(url.value, key.value, label.value);
          d.working = false; key.value = '';
          if (!syncDlg) return;
          d.say(now.status === 'in-step' ? (App.isSample() ? '' : 'Connected. This browser and the cloud are in step.') : now.status === 'conflict' ? '' : now.status === 'empty' ? 'Connected. The cloud holds no plan yet; yours is sent once it is open here.' : now.error || '', now.status === 'error' || now.status === 'waiting' ? 'bad' : 'good');
          drawSync();
        } catch (error) {
          d.working = false; go.disabled = false; go.textContent = again ? 'Sign in' : 'Connect';
          d.say(error.kind === 'offline' ? 'That address could not be reached. Check it, and that this computer is online.' : error.message || 'It did not work.', 'bad');
          (error.kind === 'address' || error.kind === 'offline' || error.kind === 'server' ? url : key).focus();
        }
      };
      UI.add(UI.clear(body),
        h('p', again ? 'Type the passphrase once more: it was changed, or this device has not synced for six months. The plan here is safe, and is sent once you are in.' : 'Open your plan on a second computer or a phone, and keep a copy off this one. It is kept in your own Cloudflare storage.'),
        h('form.np-sync-form', { id: 'syncForm', onsubmit: connect, novalidate: true },
          h('label', h('b', 'Sync address'), url, h('small', 'At the top of the Worker’s page in Cloudflare')),
          h('label', h('b', 'Passphrase'), key, h('small', 'Typed once, and not kept')),
          h('label', h('b', 'This device is called'), label),
          d.status, go));
      if (active && $(active)) $(active).focus();
      return;
    }
    // set up: what each side holds, and the one thing to do about it
    const here = App.state.unreadable ? 'the stored plan could not be opened' : App.isSample() ? 'no plan of yours yet (the sample)' : null;
    const stateLine = { 'in-step': 'In step with the cloud', sending: 'Sending the plan…', joining: 'Taking in another device’s changes…', receiving: 'Opening the cloud’s plan…', checking: 'Looking at the cloud…', waiting: 'Changes are waiting for a connection', conflict: 'A different plan from the cloud’s', newer: 'Older than the cloud’s plan', error: 'Not syncing', empty: 'Nothing sent yet', held: 'Not syncing' }[c.status] || '';
    const busy = !!c.busy, act = [];
    let note = null;
    if (c.status === 'conflict') {
      note = h('p.np-sync-note', { id: 'syncNote2' }, h('b', c.first ? 'Both hold a plan.' : 'Both have changed.'),
        c.join ? ` They were not joined${c.joinNote ? ': ' + c.joinNote : '.'} Nothing is sent or replaced until you choose one.` : ' Nothing is sent or replaced until you choose one.',
        !c.join && c.cloudJoined && !c.first ? h('span', { id: 'syncJoinHint' }, ' Another device joins both. Choose Join both below to do the same here.') : null);
      act.push(h('button.np-key', { type: 'button', 'data-big': true, id: 'syncOpen', disabled: busy, onclick: openCloud }, 'Open the cloud’s plan'), h('button.np-key', { type: 'button', 'data-big': true, id: 'syncKeep', disabled: busy, onclick: keepMine }, 'Keep this device’s plan'));
    } else if (c.status === 'newer') {
      note = h('p.np-sync-note', { id: 'syncNote2' }, h('b', 'Another device has saved a newer plan.'), ' Nothing has been changed here since the last sync, so opening it loses nothing.');
      act.push(h('button.np-key', { type: 'button', 'data-look': 'go', 'data-big': true, id: 'syncOpen', disabled: busy, onclick: openCloud }, 'Open it'));
    } else if ((App.isSample() || App.state.unreadable) && c.cloud) {
      act.push(h('button.np-key', { type: 'button', 'data-look': 'go', 'data-big': true, id: 'syncOpen', disabled: busy, onclick: openCloud }, 'Open the plan from the cloud'));
    } else if (c.status === 'waiting') note = h('p.np-sync-note', { id: 'syncNote2' }, h('b', 'The cloud could not be reached.'), ' The plan is saved in this browser and is sent when there is a connection.');
    else if (c.status === 'error') note = h('p.np-sync-note', { id: 'syncNote2' }, h('b', c.paused === null ? 'Cloud sync failed.' : 'This farm is paused.'), ' ', c.error);
    else if (c.status === 'empty' && c.holdFirst) {
      note = h('p.np-sync-note', { id: 'syncNote2' }, h('b', 'Nothing was sent yet.'), ' This browser joined an empty farm while holding a plan of its own. Disconnect to leave it alone, or send this plan if it belongs to this farm.');
      act.push(h('button.np-key', { type: 'button', 'data-big': true, id: 'syncKeep', disabled: busy, onclick: sendHeldPlan }, 'Send this plan to the cloud'));
    }
    const labelActive = active === 'syncLabel';
    const labelEl = labelActive ? $('syncLabel') : null;
    const labelSel = labelEl ? [labelEl.selectionStart, labelEl.selectionEnd] : null;
    const label = h('input.np-input', {
      id: 'syncLabel',
      type: 'text',
      maxLength: 40,
      autocomplete: 'off',
      value: d.editLabel != null ? d.editLabel : c.label,
      placeholder: deviceGuess() || 'Work laptop',
      oninput: e => {
        d.editLabel = e.target.value;
      },
      onchange: e => {
        d.editLabel = null;
        s.rename(e.target.value);
      },
      onblur: e => {
        if (e.target.isConnected) d.editLabel = null;
      }
    });
    const way = (id, on, text) => h('button', { type: 'button', id, disabled: busy || switching, 'aria-pressed': String(c.join === on), dataset: { hook: 'sync-join-way' }, onclick: () => setJoin(on) }, text);
    const j = App.joined(), meta = (c.cloud && c.cloud.meta) || {};
    const plantings = n => (Number.isFinite(n) ? plural(n, 'planting') : null);
    const side = (id, sign, name, line, more) => h('div.np-sync-side', Parts.icon(sign), h('b', name), h('span', { id }, line), more ? h('small', more) : null);
    const SIGN = { 'in-step': 'check', conflict: 'apart', newer: 'left', error: 'apart', waiting: 'apart' };
    d.note.textContent = stateLine || '';
    d.note.id = 'syncState';
    d.note.dataset.state = c.status;
    UI.add(UI.clear(body),
      h('div.np-sync-pair', { dataset: { state: c.status } },
        side('syncHere', 'devices', 'This device', here || plantings(hereCount()), 'Open now'),
        h('i', Parts.icon(SIGN[c.status] || 'right')),
        side('syncCloud', 'cloud', 'In the cloud', c.cloud ? plantings(meta.plantings) || 'A plan' : c.status === 'checking' ? 'Looking…' : 'No plan yet', c.cloud ? [when(meta.savedAt).replace(/^today/, 'Today'), meta.label].filter(Boolean).join(', ') : null)),
      note,
      act.length ? h('div.np-sync-keys', act) : null,
      h('label.np-sync-row', h('b', 'This device is called'), label),
      c.itself ? null : h('div.np-sync-row', h('b', 'When two devices change the plan'),
        h('div.np-seg', { id: 'syncJoin', role: 'group', 'aria-label': 'When two devices change the plan', dataset: { hook: 'sync-join' } }, way('syncJoinOn', true, 'Join both'), way('syncJoinOff', false, 'Ask me'))),
      j ? h('div.np-sync-row', { id: 'syncTaken' }, h('span', h('b', 'Last taken in'), h('small', `From ${j.from}, ${when(new Date(j.at).toISOString())}`)), j.rows.length ? Parts.key(`See what differed (${UI.num(j.rows.length)})`, openDiffered, { look: 'pale' }) : null) : null,
      c.photoNote ? h('p', { id: 'syncPhotoNote' }, `The photos could not be synced this time (${c.photoNote}). The plan itself is not affected.`) : null,
      c.historyNote ? h('p', { id: 'syncHistoryNote' }, `The water records could not be copied to the farm’s history this time (${c.historyNote.replace(/\.$/, '')}). They are still in the plan.`) : null,
      d.status,
      h('footer',
        h('span', h('b', 'Synced through'), h('small', { id: 'syncHost' }, c.url.replace(/^https?:\/\//, ''))),
        h('button.np-key', { type: 'button', id: 'syncLeave', disabled: busy, onclick: leave }, 'Disconnect'),
        h('button.np-key', { type: 'button', id: 'syncNow', 'data-look': 'pale', disabled: busy || c.status === 'conflict', onclick: async () => { d.say('Looking at the cloud…'); const now = await s.run('save'); if (syncDlg) d.say(now.status === 'in-step' ? `In step. The cloud’s plan was saved ${when(now.savedAt)}.` : now.status === 'waiting' ? 'The cloud could not be reached.' : now.error || '', now.status === 'in-step' ? 'good' : 'bad'); } }, 'Sync now')));
    if (active && $(active)) {
      $(active).focus();
      if (labelActive && labelSel && labelSel[0] != null) label.setSelectionRange(labelSel[0], labelSel[1]);
    }
  }
  async function leave() {
    const ok = await UI.confirm({ title: 'Stop syncing in this browser?', body: 'This browser forgets the service’s address and its sign-in. The plan here and the plan in the cloud are both left exactly as they are, and other devices carry on.', confirmLabel: 'Disconnect' });
    if (!ok) return;
    sync().disconnect();
    if (syncDlg) {
      syncDlg.typed = { url: null, label: null };
      syncDlg.editLabel = null;
      syncDlg.say('Disconnected. Nothing was removed.');
      drawSync();
    }
  }

  // ───────────────────────── Snapshots ─────────────────────────
  let snapDlg = null;
  function openSnaps() {
    if (snapDlg) return;
    const list = h('div.np-versions', { id: 'snapList' }), note = h('p.np-dialog-foot', { id: 'snapNote' }), say = h('p.dlg-status', { id: 'snapSay', role: 'status', 'aria-live': 'polite' });
    const name = h('input.np-input', { id: 'snapName', type: 'text', maxLength: 80, autocomplete: 'off', 'aria-label': 'Name for this version', placeholder: 'Before the spring changes' });
    const take = h('button.np-key', { type: 'submit', id: 'snapTake', 'data-look': 'go' }, 'Keep this version');
    const close = () => { if (!snapDlg) return; snapDlg = null; el.close(); el.remove(); };
    const el = Parts.sheet('Earlier versions', { id: 'snapDlg', shut: 'snapClose', note: h('small', 'Your whole plan as it stood. Go back to one if a change was wrong.'), close: () => close() },
      h('form.np-versions-new', { id: 'snapForm', novalidate: true, onsubmit: async e => {
        e.preventDefault();
        if (take.disabled) return;
        take.disabled = true;
        try {
          const made = await App.snapshot(name.value.trim() || `Kept on ${UI.day(new Date())}`);
          if (made && snapDlg) {
            name.value = '';
            snapDlg.say(`Kept: “${made.name}”.`, 'good');
          }
        } finally {
          if (snapDlg) drawSnaps();
        }
      } }, name, take),
      list, note, say,
      h('p.np-dialog-foot', { id: 'snapRules' }));
    snapDlg = { el, list, note, name, take, say: (text, kind) => { say.textContent = text || ''; say.dataset.kind = kind || ''; }, close, turn: 0 };
    document.body.append(el); el.showModal(); drawSnaps();
  }
  async function drawSnaps() {
    const d = snapDlg; if (!d) return;
    const turn = ++d.turn, c = App.syncInfo();
    if (!d.list.childElementCount) d.list.replaceChildren(h('p', 'Looking…'));
    const got = await App.snapshots();
    if (!snapDlg || turn !== d.turn) return;
    d.take.disabled = App.isSample() || !!App.state.unreadable || !got.available; d.name.disabled = d.take.disabled;
    $('snapRules').textContent = c.itself ? 'The planner keeps one by itself for each day of the season you change the plan, for each hour of the last two days, and before you go back to one. One you name stays until you delete it.' : `The planner keeps one by itself on each day you change the plan, and before the whole plan is replaced: the newest 20.${c.configured ? ' It also keeps the plan from before another device’s changes came in: the newest 5, and the first of each hour for a day.' : ''} One you name stays until you delete it.`;
    d.note.textContent = !got.available ? 'This browser gives the page no room to keep versions in (a private window does that). Download a copy instead.' : App.isSample() ? 'This is the sample plan. Earlier versions are of your own plan.' : got.cloudNote;
    d.note.hidden = !d.note.textContent;
    if (!got.rows.length) { d.list.replaceChildren(h('p', { id: 'snapEmpty' }, 'None yet.')); return; }
    const where = r => (r.here && r.cloud ? 'this device and the cloud' : r.here ? 'this device' : 'the cloud');
    const act = (words, name, run, look) => h('button.np-key', { type: 'button', dataset: { act: name }, 'data-look': look, onclick: run }, words);
    const line = r => h('details.np-version', { dataset: { snap: r.id, kind: r.kind, auto: r.auto ? '1' : '', where: where(r) }, name: 'version' },
      h('summary', h('span', h('b', r.name), h('small', [when(r.at).replace(/^today/, 'Today'), Number.isFinite(+r.plantings) && r.plantings !== '' && r.plantings != null ? plural(+r.plantings, 'planting') : null].filter(Boolean).join(', '))), Parts.icon('down')),
      h('p', `On ${where(r)}${!r.here && r.label ? `, from ${r.label}` : ''}`),
      h('div.np-sync-keys',
        act('Go back to it', 'restore', async () => { const ok = await App.restoreSnapshot(r); if (ok && snapDlg) snapDlg.close(); }, 'go'),
        act('Download', 'download', () => App.downloadSnapshot(r)),
        act('Delete', 'delete', async () => {
          const ok = await UI.confirm({ title: `Delete “${r.name}”?`, body: `The version of ${when(r.at)} is removed from ${where(r)}. The plan that is open is not touched.`, confirmLabel: 'Delete', danger: true });
          if (ok) await App.deleteSnapshot(r);
        })));
    const group = (title, rows) => (rows.length ? h('section', h('h3', title), rows.map(line)) : null);
    const own = r => r.auto || /^(back|aside|first-join):/.test(r.why || '');   // named by the planner, and kept like the grower's
    d.list.replaceChildren(...[group('Kept by you', got.rows.filter(r => !own(r))), group('Kept by the planner', got.rows.filter(own))].filter(Boolean));
  }

  // ───────────────────────── wiring ─────────────────────────
  const offer = () => { $('firstCloud').hidden = !App.syncInfo().supported; };
  function init() {
    $('firstCloud').addEventListener('click', openSync);
    App.on('sync', () => { offer(); strip(); drawSync(); if (snapDlg && App.syncInfo().status === 'in-step') drawSnaps(); });
    App.on('plan', () => { offer(); strip(); windowStrip(); if (App.syncInfo().itself) drawDiffered(); if (syncDlg && App.syncInfo().configured) drawSync(); });
    App.on('window', () => { strip(); windowStrip(); });
    App.on('snaps', drawSnaps);
    App.on('joined', () => { strip(); drawDiffered(); if (syncDlg && App.syncInfo().configured) drawSync(); });
    offer();
  }
  root.LRFBackupUI = { init, openSync, openSnaps, openCloud, keepMine, setJoin, openDiffered };
})(window);

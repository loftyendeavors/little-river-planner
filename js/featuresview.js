/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The Features sheet (#342): one row per part of the planner that is switched for this farm, from the plan's menu. Rules: js/features.js. */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, F = root.LRFFeatures;
  const { h } = UI;
  const $ = UI.$;
  let dlg = null;

  /** One row: the part's name over one line of what it adds, and the switch (DESIGN.md: bordered, the chosen side in ink). */
  function row(f) {
    const yes = App.feature(f.key);
    const side = (word, value, hook) => h('button', { type: 'button', 'aria-pressed': String(yes === value), dataset: { hook },
      onclick: () => { if (App.setFeature(f.key, value)) draw(); } }, word);
    return h('div.ft-row', { dataset: { hook: 'feature-row', feature: f.key, on: String(yes) } },
      h('div.ft-text', h('b', f.name), h('small', f.line)),
      h('div.seg', { role: 'group', 'aria-label': f.name }, side('On', true, 'feature-on'), side('Off', false, 'feature-off')));
  }
  function draw() {
    if (!dlg) return;
    const list = dlg.querySelector('.ft-list');
    const active = document.activeElement;
    const rowEl = active && dlg.contains(active) ? active.closest('.ft-row') : null;
    const keep = rowEl && rowEl.dataset.feature ? { feature: rowEl.dataset.feature, idx: [...rowEl.querySelectorAll('button')].indexOf(active) } : null;
    list.replaceChildren(...F.rows(App.friendsFarm()).map(row));
    if (keep && keep.idx >= 0) {
      const targetRow = list.querySelector(`.ft-row[data-feature="${CSS.escape(keep.feature)}"]`);
      const target = targetRow ? targetRow.querySelectorAll('button')[keep.idx] : null;
      if (target) target.focus({ preventScroll: true });
    }
  }
  function open(opener) {
    if (dlg) { dlg.close(); dlg.remove(); }
    const back = opener && opener.isConnected ? opener : document.activeElement;
    dlg = h('dialog.dialog.ft', { id: 'featuresDlg', 'aria-label': 'Features', dataset: { hook: 'features-sheet' },
      onclose: () => {
        dlg.remove();
        dlg = null;
        if (!document.querySelector('dialog[open]') && back && back.isConnected && back.offsetParent !== null) back.focus();
      } },
      h('h2', 'Features'),
      h('p.dlg-lead', 'Parts of the planner, switched on or off for this farm on every device. Off hides a part; nothing it recorded is deleted.'),
      h('div.ft-list'),
      h('div.sheet-foot', h('button.btn.primary', { type: 'button', dataset: { hook: 'features-done' }, onclick: () => dlg.close() }, 'Done')));
    document.body.append(dlg);
    draw();
    dlg.showModal();
  }
  /** The menu's way in: there while this farm has a part to switch. */
  function menu() { $('featuresBtn').hidden = !F.rows(App.friendsFarm()).length; }
  function init() {
    $('featuresBtn').addEventListener('click', () => { $('dataMenu').hidden = true; $('dataBtn').setAttribute('aria-expanded', 'false'); open($('dataBtn')); });
    App.on('plan', () => { menu(); draw(); });
    App.on('sync', () => { menu(); draw(); });
    menu();
  }
  root.LRFFeaturesView = { init, open };
})(window);

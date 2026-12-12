/* The Features sheet (#342): one row per part of the planner that is switched for this farm, from the plan's menu. Rules: js/features.js. */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, F = root.LRFFeatures;
  const { h } = UI;
  const $ = id => document.getElementById(id);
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
    list.replaceChildren(...F.rows(App.friendsFarm()).map(row));
  }
  function open() {
    if (dlg) { dlg.close(); dlg.remove(); }
    dlg = h('dialog.dialog.ft', { id: 'featuresDlg', 'aria-label': 'Features', dataset: { hook: 'features-sheet' }, onclose: () => { dlg.remove(); dlg = null; } },
      h('h2', 'Features · This farm'), h('p.dlg-lead', 'This device: panel layout and display preferences stay here.'),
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
    $('featuresBtn').addEventListener('click', () => { $('dataMenu').hidden = true; $('dataBtn').setAttribute('aria-expanded', 'false'); open(); });
    App.on('plan', () => { menu(); draw(); });
    App.on('sync', () => { menu(); draw(); });
    menu();
  }
  root.LRFFeaturesView = { init, open };
})(window);

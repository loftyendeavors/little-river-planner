/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/**
 * An arrangement of the Map carried by a link: the planner's own address with
 *   #map=<{ v: 1, gardens: { id: onMap }, short: { varietyId: name } } as base64url JSON>
 * for gardens that were placed outside the planner. The part after # never reaches a server, and it is taken out of the address
 * as the page opens. Nothing moves until the grower says so: a snapshot is kept first, and one Undo takes the whole of it back.
 * It says where a garden stands on the Map and the short names of varieties, and can touch nothing else: each part is read by
 * the plan's own rules (js/planshape.js), and what this plan does not have, or what is out of bounds, is left out.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, Shape = root.LRFPlanShape;
  const KEY = '#map=', SNAPSHOT = 'Before the gardens were arranged from a link';
  const unb64 = text => new TextDecoder().decode(Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));

  /** The address as it is, with this after it, or with nothing. */
  const address = hash => root.history.replaceState(null, '', root.location.pathname + root.location.search + hash);
  /** What the link holds; null where it cannot be read. */
  function read(hash) {
    try {
      const got = JSON.parse(unb64(hash.slice(KEY.length)));
      return got && got.v === 1 ? got : null;
    } catch (_) { return null; }
  }
  /** The link's changes to the plan as it stands: records with a value that is allowed and is not there already. */
  function changes(link) {
    const plan = App.state.plan, own = (of, id) => (of && typeof of === 'object' && Object.hasOwn(of, id) ? of[id] : undefined), ops = [];
    for (const before of plan.gardens || []) {
      const given = own(link.gardens, before.id);
      if (!given) continue;
      const { on: onMap, wrong } = Shape.onMap(given);
      if (onMap && !wrong.length && JSON.stringify(before.onMap || null) !== JSON.stringify(onMap)) ops.push({ kind: 'garden', before, after: { ...before, onMap } });
    }
    for (const before of plan.varieties || []) {
      const short = Shape.shortName(own(link.short, before.id));
      if (short && short !== before.short) ops.push({ kind: 'variety', before, after: { ...before, short } });
    }
    return ops;
  }
  const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

  const told = text => {
    UI.toast(text);
    return false;
  };
  let asking = false;
  /** The planner is open in another window too, and only one of them can change the plan: this one takes it, and opens again with the link. */
  async function here(hash) {
    const ok = await UI.confirm({
      title: 'Work in this window?',
      body: 'The planner is open in another window, and the gardens can only be arranged in the window that holds the plan. The other window keeps showing the plan.',
      confirmLabel: 'Work here',
    });
    if (!ok) return false;
    address(hash);
    return App.useThisWindow();
  }
  async function use(link, hash) {
    if (asking) return false;
    if (App.isSample() || App.state.unreadable) return told('Open your plan in this browser first, then the link again.');
    const first = changes(link), gardens = first.filter(o => o.kind === 'garden').length, names = first.length - gardens;
    if (!first.length) return told('Your gardens already stand as the link has them.');
    asking = true;
    try {
      if (App.windowState()) return await here(hash);
      const ok = await UI.confirm({
        title: 'Arrange your gardens?',
        body: `The link has ${[gardens && `places on the Map for ${count(gardens, 'garden', 'gardens')}`, names && `short names for ${count(names, 'variety', 'varieties')}`].filter(Boolean).join(' and ')}. No crop, bed or date changes. The plan is kept first, under Earlier versions, and Undo takes it back.`,
        confirmLabel: 'Arrange them',
      });
      if (!ok) return false;
      if (!(await App.snapshot(SNAPSHOT, { quiet: true }))) return told('The plan could not be kept first, so nothing was moved. Download a copy, then open the link again.');
      const ops = changes(link);   // the plan may have changed on another device while the question stood
      if (!ops.length || !App.commit('Gardens arranged from a link', ops, { unchecked: true })) return false;
      App.setView('map');
      UI.toast('Your gardens stand where the link has them.', { label: 'Undo', run: () => App.undo() });
      return true;
    } finally { asking = false; }
  }

  function arrive() {
    const hash = String(root.location.hash || '');
    if (!hash.startsWith(KEY)) return;
    address('');
    const link = read(hash);
    if (!link) return void told('The link could not be read. Ask for a new one.');
    let tries = 0;
    const timer = setInterval(() => {
      if (!App.state.ready && ++tries <= 120) return;
      clearInterval(timer);
      if (App.state.ready) use(link, hash);
    }, 250);
  }
  arrive();
  root.addEventListener('hashchange', arrive);   // opened in a tab that already shows the planner
})(window);

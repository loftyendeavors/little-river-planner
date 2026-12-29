/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — the build in view, and what each build changed.
 *
 * The farm's page says which build is running, or how much is new. A press there opens "What's new": what has changed since it was last
 * opened, each with the way to its page, and every build before behind one line.
 *
 * The label and the list are not written here, nor by hand: tools/shared.cjs writes them into js/built.js when the site is
 * built. Older builds keep the words written for them ("did" and up to three "steps"); each later build is one
 * merged pull request, and its title is its "did". So a pull request's title is written for a grower who has not read the code,
 * and holds nothing of any grower's plan: no garden, bed, variety or figure.
 *
 * The checks find the sheet's parts by their hooks (data-hook), which say what a thing is and are never styled: a change of
 * look keeps them where they are.
 */
(function (root) {
  'use strict';
  // The list is written by tools/shared.cjs into js/built.js when the site is built.
  const BUILDS = (root.LRFBuilt && root.LRFBuilt.builds) || [];

  const UI = root.LRFUI, h = UI && UI.h;
  const $ = UI.$;
  const SEEN_KEY = 'lrf.changes.seen';
  /** "0.53" as numbers that can be compared part by part. */
  const parts = label => String(label || '').split('.').map(n => parseInt(n, 10) || 0);
  const later = (a, b) => { const x = parts(a), y = parts(b); for (let i = 0; i < Math.max(x.length, y.length); i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };
  // Which builds this browser has opened the list for is how this computer has been used, not part of the plan: it is kept
  // in the browser and nowhere else.
  const seen = () => { try { return root.localStorage.getItem(SEEN_KEY) || ''; } catch (_) { return ''; } };
  const keep = label => { try { root.localStorage.setItem(SEEN_KEY, label); } catch (_) { /* a browser that keeps nothing still works */ } };

  let running = '', newer = false, dlg = null;
  let reloader = null;
  let reloading = false;
  const when = iso => { const [y, m, d] = String(iso).split('-').map(Number); return UI.day(new Date(y, m - 1, d)); };
  function reloadNow(ev) {
    if (reloading) return;
    reloading = true;
    if (ev && ev.currentTarget) ev.currentTarget.disabled = true;
    const run = reloader || (root.LRFPwa && root.LRFPwa.reload);
    if (typeof run === 'function') {
      run();
    } else {
      root.location.reload();
    }
  }
  function isReloading() {
    return reloading || !!(root.LRFPwa && typeof root.LRFPwa.reloading === 'function' && root.LRFPwa.reloading());
  }
  // ── the card ──
  const MOST = 12;   // the new things a card names; with more, they stand in "Everything before" with their mark
  /** The page a build's line is about: the first of the planner's pages it names. */
  const PAGES = { Map: ['map', 'map'], Today: ['sow', 'today'], Tasks: ['sow', 'today'], Timeline: ['timeline', 'season'], Successions: ['succession', 'season'], Nursery: ['trays', 'tray'], Houses: ['climate', 'glasshouse'], Pests: ['pests', 'glasshouse'], Water: ['water', 'field'],
    Harvest: ['pick', 'harvest'], Deliveries: ['orders', 'harvest'], Orders: ['orders', 'harvest'], Kitchens: ['kitchens', 'harvest'], Forecast: ['harvest', 'season'], Crops: ['assume', 'day'], Seed: ['seeds', 'packet'] };
  const NAMED = new RegExp(`\\b(${Object.keys(PAGES).join('|')})\\b`);
  function pageOf(did) {
    const [, name] = did.match(NAMED) || [], [view, icon] = PAGES[name] || [], tab = view && document.querySelector(`[data-view-btn="${view}"]`);
    return tab && !tab.hidden ? { name, view, icon } : null;
  }
  function show(view) {
    close();
    if (document.body.classList.contains('phone')) root.LRFSowView.openPage(view);
    else root.LRFApp.setView(view);
  }
  /** The builds up to the one running that a grower can see the difference of. */
  const told = () => BUILDS.filter(b => !/^Nothing looks different/.test(b.did) && !later(b.label, running));
  /** One new thing: what it is, what more there is to say of it, and the way to its page. */
  function row(b) {
    const page = pageOf(b.did), at = b.did.indexOf(': '), [name, more] = at > 0 ? [b.did.slice(0, at), b.did.slice(at + 2)] : [b.did, ''];
    return h('div.np-end', { dataset: { hook: 'changes-thing', build: b.label } }, h('span.np-end-pic.np-end-none', root.LRFParts.icon(page ? page.icon : 'spark')),
      h('span.np-end-words', h('b', name), h('small', more ? more.charAt(0).toUpperCase() + more.slice(1) : page ? page.name : when(b.on))), page ? root.LRFParts.key('Show me', () => show(page.view), { hook: 'changes-show' }) : null);
  }
  const older = (builds, last) => h('div.np-news-list', { id: 'changesList', tabindex: '-1' }, builds.map(b => h('section.np-news-build', { dataset: { hook: 'changes-build', build: b.label, fresh: last && later(b.label, last) ? '1' : '' } },
    h('h3', { dataset: { hook: 'changes-head' } }, `Preview ${b.label}`, last && later(b.label, last) ? h('span.np-news-mark', { dataset: { hook: 'changes-new' } }, 'New') : null, h('small', { dataset: { hook: 'changes-when' } }, b.label === running ? `${when(b.on)}, the one you have` : when(b.on))),
    h('p', { dataset: { hook: 'changes-did' } }, b.did),
    (b.steps || []).length ? h('ol', b.steps.map(step => h('li', { dataset: { hook: 'changes-step' } }, step))) : null)),
  h('p.np-dialog-foot', { dataset: { hook: 'changes-rights' } }, 'Created by Joshua Schiff. © 2026, all rights reserved. Not to be copied, hosted or sold without written permission.'));
  const close = () => {
    if (dlg) root.LRFBarCard.shut();
  };
  /** What this browser has not been shown yet; in one that never opened the card, the last three. Every build stands behind one line at its foot. It changes nothing. */
  function open() {
    if (dlg || !h) return;
    const last = seen(), all = told(), news = last ? all.filter(b => later(b.label, last)) : all.slice(0, 3), named = news.slice(0, MOST);
    const from = document.activeElement && document.activeElement !== document.body ? document.activeElement : null;
    const rest = h('button.np-end-line', { type: 'button', dataset: { hook: 'changes-all' }, onclick: () => {
      const list = older(BUILDS.filter(b => !named.includes(b)), last);
      rest.replaceWith(list);
      list.focus({ preventScroll: true });
    } }, h('span', named.length ? 'Everything before' : 'Everything so far'), root.LRFParts.icon('down'));
    dlg = root.LRFParts.sheet('What’s new', { id: 'changesDlg', shut: 'changesClose', close: root.LRFBarCard.back,
      note: h('small', { dataset: { hook: 'changes-lead' } }, !news.length ? 'nothing since you last looked' : last ? `${news.length} ${news.length === 1 ? 'thing' : 'things'}` : 'the last three things') },
    newer ? h('p.np-news-ready', { id: 'changesNewer', dataset: { hook: 'changes-newer' } }, h('span', 'A newer build than this one is ready.'), root.LRFParts.key('Reload', reloadNow, { look: 'go', shut: isReloading() })) : null,
    named.map(row), rest);
    root.LRFBarCard.open(dlg, { from, leave: () => {
      dlg = null;
    } });
    // opened: the builds up to the one running are no longer new here
    const known = BUILDS.map(b => b.label).filter(l => !later(l, running)).sort((a, b) => (later(a, b) ? -1 : 1))[0];
    if (known && later(known, last)) keep(known);
  }
  /** The build that is running, by its label ("Preview 0.53"). */
  function init(label) { running = String(label || '').replace(/^Preview\s+/, ''); }
  /** How many new things there are; none in a browser that never opened the card, where every build would count. */
  const fresh = () => (seen() ? told().filter(b => later(b.label, seen())).length : 0);
  /** A newer build has been fetched and waits for a reload: the farm's name in the bar carries a dot, "What's new" on its page says it, and the sheet says so with the one press. */
  function ready(onReload) {
    newer = true;
    if (typeof onReload === 'function') reloader = onReload;
    for (const id of ['dataBtn', 'buildChip']) $(id).dataset.newer = '1';
  }

  root.LRFChanges = { builds: BUILDS, init, open, close, ready, later, fresh, running: () => running };
})(typeof window !== 'undefined' ? window : globalThis);

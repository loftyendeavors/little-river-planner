/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — the build in view, and what each build changed.
 *
 * The header says which build is running. A press on it opens "What changed": every build, latest first, with one line on
 * what it did and three things to try.
 *
  * The label and the list are not written here, nor by hand: tools/shared.cjs writes them into js/built.js when the site is
 * built. Builds up to Dec 10, 2026 keep the words written for them ("did" and up to three "steps"); each later build is one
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

  let running = '', newer = false, dlg = null, opener = null;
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
  /** Focus goes back to whatever opened the sheet if it can still be seen: the chip, or at a width where the chip is hidden, the Save menu's button. */
  function close() {
    if (!dlg) return;
    dlg.close(); dlg.remove(); dlg = null;
    const back = [opener, $('buildChip'), $('dataBtn')].find(el => el && el.isConnected && el.getClientRects().length);
    if (back) back.focus();
    opener = null;
  }
  function isReloading() {
    return reloading || !!(root.LRFPwa && typeof root.LRFPwa.reloading === 'function' && root.LRFPwa.reloading());
  }
  /** The sheet: every build, latest first. Builds this browser has not opened the list for are marked. It changes nothing. */
  function open() {
    if (dlg || !h) return;
    opener = document.activeElement;
    const last = seen();
    dlg = h('dialog.dialog.wc', { id: 'changesDlg', oncancel: e => { e.preventDefault(); close(); } },
      h('h2', 'What changed'),
      h('p.wc-lead', { dataset: { hook: 'changes-lead' } }, 'Every build, latest first: what it did, and for some, things to try on your own plan.'),
      newer ? h('p.wc-newer', { id: 'changesNewer', dataset: { hook: 'changes-newer' } }, h('span', 'A newer build than this one is ready.'), h('button.btn', { type: 'button', disabled: isReloading(), onclick: reloadNow }, 'Reload')) : null,
      h('div.wc-list', { id: 'changesList' }, BUILDS.map(b => h('section.wc-build', { dataset: { hook: 'changes-build', build: b.label, fresh: later(b.label, last) ? '1' : '' } },
        h('h3', { dataset: { hook: 'changes-head' } }, `Preview ${b.label}`, later(b.label, last) ? h('span.wc-new', { dataset: { hook: 'changes-new' } }, 'New') : null, h('small', { dataset: { hook: 'changes-when' } }, b.label === running ? `${when(b.on)} · this build` : when(b.on))),
        h('p', { dataset: { hook: 'changes-did' } }, b.did),
        (b.steps || []).length ? h('ol', b.steps.map(step => h('li', { dataset: { hook: 'changes-step' } }, step))) : null))),
      h('p.wc-lead.wc-rights', { dataset: { hook: 'changes-rights' } }, 'Created by Joshua Schiff. © 2026, all rights reserved. Not to be copied, hosted or sold without written permission.'),
      h('div.sheet-foot', h('button.btn.primary', { type: 'button', id: 'changesDone', onclick: close }, 'Done')));
    document.body.append(dlg);
    dlg.showModal();
    // opened: the builds up to the one running are no longer new here
    const known = BUILDS.map(b => b.label).filter(l => !later(l, running)).sort((a, b) => (later(a, b) ? -1 : 1))[0];
    if (known && later(known, last)) keep(known);
  }
  /** The header's chip says the build that is running ("Preview 0.53"), and opens the sheet. */
  function init(label) {
    running = String(label || '').replace(/^Preview\s+/, '');
    const chip = $('buildChip');
    if (chip && h) {
      chip.replaceChildren(h('span', 'Preview '), h('b', running));
      chip.setAttribute('aria-label', `Preview ${running}: what changed`);
      chip.addEventListener('click', open);
    }
    const menuBtn = $('changesMenuBtn');
    if (menuBtn) {
      menuBtn.addEventListener('click', () => {
        const m = $('dataMenu'), b = $('dataBtn');
        if (m) m.hidden = true;
        if (b) b.setAttribute('aria-expanded', 'false');
        open();
      });
    }
  }
  /** A newer build has been fetched and waits for a reload: the chip carries a dot, and the sheet says so with the one press. */
  function ready(onReload) {
    newer = true;
    if (typeof onReload === 'function') reloader = onReload;
    const chip = $('buildChip');
    if (chip) { chip.dataset.newer = '1'; chip.title = 'A newer build is ready: reload the page to use it. Press for what changed.'; }
    // where the chip is hidden (a tablet, a phone) the Save menu's button and its "What changed" line carry the same dot
    for (const id of ['dataBtn', 'changesMenuBtn']) { const el = $(id); if (el) el.dataset.newer = '1'; }
  }

  root.LRFChanges = { builds: BUILDS, init, open, close, ready, later, running: () => running };
})(typeof window !== 'undefined' ? window : globalThis);

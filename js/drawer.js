/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The drawer: the pages of the open word, in one row that opens under it (DESIGN.md, "The bar"). On a computer the bar over the page grows by the
 * row; on a phone the bar at the foot does, and the row stands over the places. It stays open while its word is open, so that a page is always one
 * press away and never moves. A word with one page has no drawer.
 * What stands in it is the word's pages in index.html (LRFParts.pagesUnder). A page with pages of its own under the same word says them with own().
 * It is a child of the bar it opens from, so that whatever covers, hides or shuts off that bar does the same to it.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, Parts = root.LRFParts, { $, h } = root.LRFUI;
  const FOLLOWS = ['towers', 'crates', 'short', 'succession'];   // opened from the Map or from Successions: part of the plan, with no page of their own in the row
  const PLACES = ['nursery', 'houses', 'field', 'harvest'];   // on a phone. What stands under More has its own way back there
  const owns = {}, steps = {}, seen = { view: '', counts: {} };
  const el = h('nav.np-subs', { id: 'pageDrawer', dataset: { hook: 'page-drawer' } }, h('div.np-subs-row'));
  const row = el.firstChild;
  let word = '', shape = '';
  const tabOf = view => document.querySelector(`.np-words [data-view-btn="${view}"]`);

  /** The word a view stands under. The farm's own page stands under none. */
  const wordOf = view => (FOLLOWS.includes(view) ? 'plan' : view === 'autopilot' ? root.LRFAutopilotPage.wordNow() : tabOf(view) ? Parts.wordOf(view) : '');
  /** The pages of a word: { tabs: [[id, words, { count, hook }?], …], view, open }. */
  function pagesOf(name) {
    const tabs = Parts.pagesUnder(name).map(([id, words]) => {
      const tab = tabOf(id);
      return [id, Parts.onPhone() ? tab.dataset.phone || words : words, { waits: tab.dataset.pending }];
    });
    const base = { tabs, view: App.state.view, open: view => root.LRFSowView.openPage(view) };
    return { ...base, ...(owns[name] && (owns[name].phone || !Parts.onPhone()) ? owns[name](base) : null) };
  }
  function button([id, words, { hook } = {}], open) {
    const key = h('button', { type: 'button', dataset: { page: id, ...(hook ? { hook } : {}) } }, h('span'));
    key.firstChild.append(...[words].flat());
    key.addEventListener('click', () => open(id));
    return key;
  }
  /** The row begins under the left edge of its word, or as far right as it fits. */
  function place() {
    if (!word || Parts.onPhone()) {
      row.style.left = '';
      return;
    }
    const nav = document.querySelector('.np-words'), key = nav.querySelector(`[data-word-btn="${word}"]`);
    row.style.left = `${Math.max(4, Math.min(nav.offsetLeft + key.offsetLeft - nav.scrollLeft, el.clientWidth - row.scrollWidth - 8))}px`;
  }
  /** The pages that stand in it now, or null where it is shut. Its height is given to the bar here. */
  function room() {
    const name = wordOf(App.state.view), now = name && (!Parts.onPhone() || (PLACES.includes(name) && $('morePage').hidden && !steps[App.state.view]?.())) ? pagesOf(name) : null, open = !!now && now.tabs.length > 1;
    document.body.toggleAttribute('data-drawer', open);
    return open ? { name, ...now } : null;
  }
  function draw() {
    const phone = Parts.onPhone(), now = room(), open = !!now, was = word;
    word = open ? now.name : '';
    if (was !== word) el.toggleAttribute('data-open', open);
    if (!open) {
      row.replaceChildren();
      shape = '';
      return;
    }
    // the same row keeps its keys, and with them the keyboard's place
    const next = JSON.stringify([word, phone, now.tabs.map(([id, words]) => [id, [words].flat().map(x => x.textContent ?? x)])]), from = was === word ? row.querySelector('[aria-current]') : null, left = from && [from.offsetLeft, from.offsetWidth, from.dataset.page];
    if (next !== shape) {
      const held = row.contains(document.activeElement) ? document.activeElement.dataset.page : '';
      row.replaceChildren(...now.tabs.map(tab => button(tab, now.open)));
      shape = next;
      if (held) row.querySelector(`[data-page="${held}"]`)?.focus({ preventScroll: true });
    }
    el.setAttribute('aria-label', `Pages of ${document.querySelector(`[data-word-btn="${word}"]`).textContent}`);
    const counts = seen.view === App.state.view ? seen.counts : {};
    for (const [i, [id, , more]] of now.tabs.entries()) {
      const key = row.children[i], waits = more?.waits, count = !waits && counts[id];
      if (id === now.view) key.setAttribute('aria-current', 'page');
      else key.removeAttribute('aria-current');
      if (waits) key.dataset.pending = waits;
      else delete key.dataset.pending;
      if (count) key.dataset.count = count;
      else delete key.dataset.count;
    }
    place();
    const to = row.querySelector('[aria-current]');
    if (was !== word) {
      if (!was) root.LRFBarGlide.play(el.parentElement, 'data-grows');
      root.LRFBarGlide.play(row, 'data-drops');
    } else if (left && to && to.dataset.page !== left[2]) root.LRFBarGlide.slide(left, to);
    if (to && row.scrollWidth > row.clientWidth) row.scrollLeft = to.offsetLeft - (row.clientWidth - to.offsetWidth) / 2;
  }
  let due = false;
  /** Asked for by every page as it is drawn: once, when all of them have spoken. */
  function soon() {
    if (due) return;
    due = true;
    queueMicrotask(() => {
      due = false;
      if (el.isConnected) draw();
    });
  }
  /** What a page knows of the others while it is on screen, beside their names on a phone: how many are left to pick. */
  function count(view, counts) {
    Object.assign(seen, { view, counts });
    soon();
  }
  /** A word whose pages are more than the views under it. phone: they stand in the drawer of a phone too. */
  const own = (name, pages, { phone = false } = {}) => (owns[name] = Object.assign(pages, { phone }));
  /** On a phone a page's job, done step by step with its keys at the foot, has the drawer shut while it lasts: Back is the way out of it. */
  const during = (view, on) => (steps[view] = on);
  /** On a phone it stands in the bar at the foot, everywhere else in the bar over the page. */
  function home() {
    if (Parts.onPhone()) $('phoneBar').prepend(el);
    else document.querySelector('.np-words').after(el);
    soon();
  }
  function init() {
    App.on('phone', home);
    for (const on of ['view', 'plan']) App.on(on, soon);
    new MutationObserver(soon).observe(document.querySelector('.np-words'), { subtree: true, attributeFilter: ['hidden', 'data-pending'] });
    root.addEventListener('resize', place);
    home();
  }
  // heard before any page hears it: a page that is drawn to fit its room, as the Map is, finds the bar at its new height and is drawn once
  App.on('view', room);
  root.LRFDrawer = { init, own, draw: soon, place, count, during, onPress: act => el.addEventListener('click', e => e.target.closest('button') && act()) };
})(window);

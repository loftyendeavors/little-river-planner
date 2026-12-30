/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/**
 * The "?" of a page, a window of the bar: the things a grower comes to the page to do, each in a few words, and "Show me", which rings
 * the key itself on the page. What a single word or figure means stays with LRFUI.help, beside it.
 */
(function (root) {
  'use strict';
  const P = root.LRFParts, h = root.LRFUI.h, SHOWN = 4000;
  let card = null, ring = null;

  /** Scout's questions lie over the top right corner: a key under them can't be pressed, so it counts as not on the page. */
  function covered(el) {
    const over = document.getElementById('pguide'), a = el.getBoundingClientRect(), b = over ? over.getBoundingClientRect() : { width: 0 };
    return b.width > 0 && a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom;
  }
  const seen = el => el.getClientRects().length > 0 && !covered(el);
  const find = selector => [...document.querySelectorAll(selector)].find(seen);
  function unring() {
    if (!ring) return;
    clearTimeout(ring.timer);
    ring.el.classList.remove('np-shown');
    ring = null;
  }
  function show(selector) {
    root.LRFBarCard.shut();
    unring();
    const el = find(selector), key = el && (el.closest('button') || el);
    if (!key) return;
    key.scrollIntoView({ block: 'center', behavior: root.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    key.focus({ preventScroll: true });
    el.classList.add('np-shown');
    ring = { el, timer: setTimeout(unring, SHOWN) };
  }
  /** rows: [icon, what to do, how, the selector of the key that does it]. One whose key can't be pressed now is left out. */
  function open(title, rows) {
    if (card) return;
    const from = document.activeElement && document.activeElement !== document.body ? document.activeElement : null;
    const ask = h('button.np-end-line', { type: 'button', dataset: { hook: 'page-help-ask' }, onclick: () => {
      root.LRFBarCard.shut();
      root.LRFRiverBar.open('How do I');
    } }, h('span', 'Ask Scout how'), P.icon('mic'));
    ask.prepend(document.querySelector('#pmark svg').cloneNode(true));
    card = P.sheet(title, { id: 'pageHelp', shut: 'pageHelpShut', close: root.LRFBarCard.back }, h('div.np-ends.np-page-help', rows.filter(([, , , selector]) => find(selector)).map(([icon, what, how, selector]) =>
      h('div.np-end.np-end-short', { dataset: { hook: 'page-help-row' } }, h('span.np-end-pic.np-end-none', P.icon(icon)), h('span.np-end-words', h('b', what), h('small', how)), P.key('Show me', () => show(selector), { hook: 'page-help-show' }))), ask));
    root.LRFBarCard.open(card, { from, leave: () => {
      card = null;
    } });
  }
  /** The round key that opens it, for a page's head. */
  function key(title, rows) {
    const el = P.key('?', () => open(title, rows), { look: 'white', hook: 'page-help' });
    el.classList.add('np-help-key');
    el.setAttribute('aria-label', `Help ${title.charAt(0).toLowerCase()}${title.slice(1)}`);
    return el;
  }
  root.LRFPageHelp = { key, open };
})(window);

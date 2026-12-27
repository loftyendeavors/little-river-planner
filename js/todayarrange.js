/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Which cards stand beside the day's jobs on Today, and which on Rest of the farm (#1299). There are no sizes: the page fits what is on it,
 * three cards at the most. The choice belongs to the screen it is made on, so it is kept in this browser and not in the plan. With none made,
 * the page chooses for itself (js/today.js). A card is dragged, or moved with its key.
 */
(function (root) {
  'use strict';
  const UI = root.LRFUI, P = root.LRFParts;
  const { h } = UI;
  const KEY = 'lrf-next:today-cards', MOST = 3;
  const IDS = ['houses', 'night', 'picking', 'water', 'soon', 'benches', 'seed', 'beds', 'finds', 'runout', 'revenue', 'zones'];   // 'water' is the tanks to fill and the meters to mark
  let draft = null, held = null;   // the ids on the day while they are being arranged, and the one under the pointer

  /** The ids chosen for the day, in order, or null where nobody has chosen. */
  function chosen() {
    try {
      const kept = JSON.parse(root.localStorage.getItem(KEY) || 'null');
      return Array.isArray(kept) ? kept.filter(id => IDS.includes(id)) : null;
    } catch (_) {
      return null;
    }
  }
  function keep(ids) {
    try {
      if (ids) root.localStorage.setItem(KEY, JSON.stringify(ids));
      else root.localStorage.removeItem(KEY);
    } catch (_) { UI.toast('This browser keeps no settings, so the page will be as before when it is opened again.'); }
  }
  const redraw = () => root.LRFSowView.render();
  function start(ids) {
    draft = ids.slice(0, MOST);
    redraw();
    document.getElementById('tkArrangeSave')?.focus();
  }
  function close() {
    draft = null;
    held = null;
    redraw();
    document.getElementById('tkArrange')?.focus();
  }
  function asBefore() {
    keep(null);
    close();
  }
  function save(shown) {
    // a card that has nothing to show just now keeps its place for the day it does
    keep([...draft, ...(chosen() || []).filter(id => !shown.has(id))]);
    close();
  }
  /** Put a card on the day before another, or last. Full, the day gives up nothing by itself. */
  function bring(id, before) {
    const rest = draft.filter(x => x !== id);
    if (rest.length >= MOST) return;
    const at = before && before !== id ? rest.indexOf(before) : rest.length;
    draft = [...rest.slice(0, at), id, ...rest.slice(at)];
    redraw();
  }
  function putAway(id) {
    draft = draft.filter(x => x !== id);
    redraw();
  }
  /** `el` can be dragged as the card `id`. */
  function drags(el, id) {
    el.draggable = true;
    el.addEventListener('dragstart', e => {
      held = id;
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', id);
    });
    el.addEventListener('dragend', () => (held = null));
    return el;
  }
  /** A card let go over `el` does `then(id)`. can(id): whether it may be put there. */
  function takes(el, can, then) {
    const mark = on => el.toggleAttribute('data-over', on);
    el.addEventListener('dragover', e => {
      if (!held || !can(held)) return;
      e.preventDefault();
      mark(true);
    });
    el.addEventListener('dragleave', e => el.contains(e.relatedTarget) || mark(false));
    el.addEventListener('drop', e => {
      if (!held || !can(held)) return;
      e.preventDefault();
      e.stopPropagation();
      then(held);
    });
    return el;
  }
  const mayStand = id => draft.includes(id) || draft.length < MOST;
  /** A card of the day as it will stand, with only its key to put it away. */
  function placed(card) {
    const own = card.small ? card.small() : card.el, el = own.matches('.np-card') ? own : h('section.np-card', { 'aria-label': card.name }, h('header', h('h3', card.title)), h('div', own));
    for (const part of el.children) part.inert = true;
    el.querySelector('footer')?.remove();
    el.classList.add('np-arr-card');
    el.dataset.card = card.id;
    el.append(h('footer', h('p'), P.key('Put away', () => putAway(card.id), { label: `Put away: ${card.name}` })));
    return takes(drags(el, card.id), id => id !== card.id && mayStand(id), id => bring(id, card.id));
  }
  /** cards: every card with something to say, { id, name, title, icon, el }. The page while it is being arranged: [its head, its body]. */
  function page(cards) {
    const by = new Map(cards.map(c => [c.id, c])), on = draft.map(id => by.get(id)).filter(Boolean), off = cards.filter(c => !draft.includes(c.id)), full = draft.length >= MOST, [first, ...right] = on.map(placed);
    const slot = () => takes(h('div.np-arr-slot', { dataset: { hook: 'arrange-slot' } }, 'Drag a card here'), mayStand, id => bring(id));
    const saveKey = P.key('Save', () => save(new Set(by.keys())), { look: 'go' });
    saveKey.dataset.hook = 'arrange-save';
    saveKey.id = 'tkArrangeSave';
    const list = h('section.np-card.np-arr-list', { 'aria-label': 'Rest of the farm' }, h('header', h('h3', 'Rest of the farm')), h('div', off.map(c => drags(h('div', { dataset: { hook: 'arrange-row', card: c.id } }, h('span.np-tile.np-sign', P.icon(c.icon)), h('p', h('b', c.title), h('small', c.name)),
      P.key('Bring here', () => bring(c.id), { shut: full, label: `Bring to the day: ${c.name}` })), c.id))),
      h('footer', h('p', full ? h('b', 'Three stand on the day') : null, h('small', full ? 'Put one away to bring another.' : '')), chosen() ? P.key('Let the page choose', asBefore) : null));
    return [P.head('Arrange the day', { keys: [P.key('Cancel', close, { look: 'white' }), saveKey] }),
      h('div.np-day.np-arr', { 'data-cols': 3 }, h('div.np-day-col', takes(list, id => draft.includes(id), putAway)), h('div.np-day-col', first || slot()), h('div.np-day-col', right, on.length && on.length < MOST ? slot() : null))];
  }
  root.LRFTodayArrange = { chosen, start, page, on: () => !!draft, stop: () => (draft = null), MOST };
})(window);

/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Loose ends (#1381): the card its key in the bar opens, and on a phone its line under More. What stands on it is worked out by
 * LRFPanels.looseEnds(); this file draws it and opens what is pressed. What needs the grower stands first, each thing by name with the
 * key that goes to where it is mended. What can wait is asked one thing at a time, and long lists are one line with their count.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, P = root.LRFParts, { h, num } = root.LRFUI;
  const MOST = 3;   // more than this at once is a list to work through, and that is walked where it is mended
  let box = null, from = null;
  const phone = () => document.body.classList.contains('phone');
  /** What these two ask is mended on Seed as a computer has it, so on a phone they say where that is and have no key. */
  const away = r => phone() && (r.key === 'lots' || r.key === 'starts');
  const AWAY = 'In Seed library, in the full planner';

  function go(open) {
    close();
    root.LRFPhoneBar.close();   // the Map may already be the page under More
    open();
  }
  /** The things to name: the first of every kind, then the second of each, so that a long kind never hides a short one. */
  function named(rows) {
    const lists = rows.map(r => ({ r, items: r.items ? r.items(MOST) : [r] })), out = [];
    for (let i = 0; i < MOST; i++) for (const { r, items } of lists) if (items[i] && out.length < MOST) out.push({ r, x: items[i] });
    return out.sort((a, b) => rows.indexOf(a.r) - rows.indexOf(b.r));
  }
  function rowEl(r, x, keys) {
    const crop = x.crop && App.state.engine.crop(x.crop);
    return h('div.np-end', h('span.np-end-pic', crop ? P.tile({ varietyId: x.variety, cropId: crop.id, color: App.state.engine.cropColor(crop), label: crop.name }) : h('span.np-tile.np-sign', P.icon(r.sign || 'ends'))),
      h('span.np-end-words', h('b', x.name), h('small', keys ? x.detail : AWAY)), keys);
  }
  function keyOf(words, r, press, main) {
    const el = P.key(words, press, { look: main ? 'go' : null });
    el.dataset.loose = r.key;
    return el;
  }
  /** An answer that asks for its day in a window of its own, over the page the card was opened on. */
  function answerKey(words, ask, name) {
    const el = P.key(words, () => {
      close();
      ask();
    });
    Object.assign(el.dataset, name);
    return el;
  }
  const lineEl = r => (away(r)
    ? h('div.np-end-line', { dataset: { loose: r.key } }, h('span', h('b', r.name), h('small', AWAY)), h('span', num(r.n)))
    : h('button.np-end-line', { type: 'button', dataset: { loose: r.key }, onclick: () => go(r.open) }, h('b', r.name), h('span', num(r.n)), P.icon('right')));
  function body(rows) {
    const needs = rows.filter(r => r.kind === 'needs'), wait = rows.filter(r => r.kind === 'minute'), asks = wait.filter(r => r.ask), first = named(needs), out = [];
    if (needs.length) {
      const main = first.find(({ r }) => !away(r));
      for (const f of first) out.push(rowEl(f.r, f.x, away(f.r) ? null : keyOf(f.r.go, f.r, () => go(f.x.open), f === main)));
      const left = r => {
        const told = first.filter(f => f.r === r).length;
        return r.items ? r.n > told : !told;   // a kind with no things of its own is told by its one row
      };
      out.push(needs.filter(left).map(lineEl));
    } else out.push(h('div.np-end', h('span.np-end-pic', h('span.np-end-none', P.icon('tick'))), h('span.np-end-words', h('b', 'Nothing needs you'))));
    if (wait.length) out.push(h('h3', { dataset: { kind: 'minute' } }, 'When you have a minute'));
    if (asks.length) {
      const [r] = asks, more = asks.length - 1;
      const el = rowEl(r, { ...r, detail: more ? `${r.detail}, and ${num(more)} more to ask` : r.detail }, h('span.np-end-two', answerKey('Still picking', r.still, { hook: 'loose-still' }), answerKey('Already out', r.alreadyOut, { hook: 'loose-out' })));
      Object.assign(el.dataset, { hook: 'loose-pullout', loose: r.key });
      out.push(el);
    }
    out.push(wait.filter(r => !r.ask).map(lineEl));
    return out.flat();
  }
  const noteOf = rows => {
    const n = root.LRFPanels.needsYou(rows);
    return n ? `${num(n)} ${n === 1 ? 'needs' : 'need'} you` : '';
  };
  /** The card as the plan stands now, kept where it was scrolled to and on the key the keyboard was on. */
  function draw(rows) {
    if (!box) return;
    const held = box.contains(document.activeElement) ? document.activeElement.dataset : null, at = box.scrollTop, list = box.querySelector('.np-ends');
    list.replaceChildren(...body(rows));
    box.querySelector('header small').textContent = noteOf(rows);
    box.scrollTop = at;
    if (held && !box.contains(document.activeElement)) ((held.loose && box.querySelector(`[data-loose="${CSS.escape(held.loose)}"]:is(button)`)) || box.querySelector('header button')).focus({ preventScroll: true });
  }
  const outside = e => {
    if (!box) return;
    const r = box.getBoundingClientRect(), on = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (!on && !(from && from.contains(e.target))) close();
  };
  const onKey = e => {
    if (e.key !== 'Escape' || !box || e.defaultPrevented) return;
    e.preventDefault();
    e.stopPropagation();
    back();
  };
  /** Closed by hand: the keyboard is again on what opened the card. */
  function back() {
    const was = from;
    close();
    if (was) was.focus();
  }
  function close() {
    if (!box) return;
    box.close();
    box.remove();
    box = null;
    if (from) from.setAttribute('aria-expanded', 'false');
    from = null;
    document.removeEventListener('pointerdown', outside, true);
    document.removeEventListener('keydown', onKey, true);
  }
  function open(rows, by) {
    close();
    from = by;
    box = P.sheet('Loose ends', { id: 'looseList', note: h('small'), close: back, hook: 'loose-list' }, h('div.np-ends'));
    box.classList.add('np-bar-card');
    document.body.append(box);
    draw(rows);
    if (phone()) box.showModal();
    else box.show();   // the page behind stays in sight and in use
    by.setAttribute('aria-expanded', 'true');
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', onKey, true);
  }
  root.LRFLooseEnds = { open, close, draw, isOpen: () => !!box, from: () => from };
})(window);

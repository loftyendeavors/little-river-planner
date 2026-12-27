/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* What slides in from the right on the Map (#1390): a bed's card, All details, and Find.
 *
 *   const drawer = new LRFMapCard.Drawer()     drawer.el stands in the page
 *   drawer.show(key, parts, { whole, name })   key: another key, another card: the old one goes as the new one comes. whole: as tall as the page
 *   drawer.hide(), drawer.key                  key: null while it is away
 *   LRFMapCard.bed(card, acts)                 a bed's card, from js/mapsay.js (card, crateCard). acts: { close, details(planting), move(planting) }
 *   LRFMapCard.find(acts)                      { parts, input, list, fill(rows) }: Find, and the crops to plant. acts: { title, note, close, type(words) }
 *   LRFMapCard.row({ thumb, name, detail, word, go }), LRFMapCard.WIDE: how much of the page it covers
 *
 * No figure is worked out here. Today's crop card (js/cropcard.js) stands in "All details" as it is, drawn by js/card.js.
 */
(function (root) {
  'use strict';
  const { Spring, LEN, still, move } = root.LRFSpring, { h, clear } = root.LRFUI, Parts = root.LRFParts;
  const WIDE = 412;

  class Drawer {
    constructor() {
      this.el = h('aside.np-drawer', { tabindex: -1, dataset: { hook: 'map-drawer' } });
      this.el.inert = true;
      this.key = null;
      this.deep = 800;   // on a phone it comes up from the foot, from as far down as it is tall
      this.slides = new Spring({ k: 0 }, [[this.el, v => ({ transform: Parts.onPhone() ? move(0, (1 - v.k) * this.deep) : move((1 - v.k) * 430, 0), visibility: v.k > 0.001 || this.key !== null ? 'visible' : 'hidden' })]]);
    }
    show(key, parts, { whole = false, name = '' } = {}) {
      const { el } = this, held = el.contains(document.activeElement), old = [...el.children], next = h('div.np-drawer-card', parts), other = this.key !== null && this.key !== key;
      el.toggleAttribute('data-whole', whole);
      el.setAttribute('aria-label', name);
      if (other && !still()) {
        for (const o of old) {
          o.inert = true;
          o.dataset.goes = '';
          o.animate([{ opacity: 1 }, { opacity: 0 }], { duration: LEN.small * 500, easing: 'ease-out', fill: 'forwards' }).finished.then(() => o.remove(), () => o.remove());
        }
        next.animate([{ opacity: 0 }, { opacity: 1 }], { duration: LEN.small * 1000, easing: 'ease-out' });
        el.append(next);
      } else clear(el).append(next);
      const away = this.key === null;
      this.key = key;
      el.inert = false;
      this.deep = el.offsetHeight + 30;
      if (away) this.slides.go({ k: 1 }, { d: LEN.dusk });
      el.style.visibility = 'visible';   // before it has moved, for the keyboard may come into it now
      if (held) el.focus({ preventScroll: true });   // the key that was pressed is gone, and the keyboard stays here
    }
    hide() {
      if (this.key === null) return;
      this.key = null;
      this.el.inert = true;
      this.slides.go({ k: 0 }, { d: 0.38, done: () => (this.key === null ? clear(this.el) : null) });
    }
  }

  const close = act => Parts.key('', act, { icon: 'close', label: 'Close' });
  // ── a bed's card ──
  /** The bed's year as one bar, March to November: pale grows, deep is picked, gray is what stands there before and after; a line on the day. */
  function year(y) {
    const FROM = 59, TO = 334, at = d => `${(Math.max(0, Math.min(1, (d - FROM) / (TO - FROM))) * 100).toFixed(2)}%`, part = (cls, a, z) => h(`i${cls}`, { style: { left: at(a), right: `calc(100% - ${at(z)})` } });
    return h('div.np-year', { 'aria-hidden': 'true' }, [[59, 'Mar'], [120, 'May'], [181, 'Jul'], [243, 'Sep'], [304, 'Nov']].map(([d, m]) => h('u', { style: { left: at(d) } }, m)),
      h('div', y.others.map(([a, z]) => part('.np-other', a, z + 1)), part('.np-grows', y.from, y.to + 1), y.first == null ? null : part('.np-picked', y.first, y.to + 1), h('s', { style: { left: at(y.day) } })));
  }
  const figures = list => h('dl.np-map-figures', list.map(([name, value]) => h('div', h('dt', name), h('dd', value))));
  function bed(card, acts) {
    const head = h('header.np-drawer-head', card.photo ? Parts.tile(card.photo, true) : null, h('p', h('b', card.name), h('small', card.sub)), close(acts.close));
    const several = card.several && h('div.np-several', card.several.map(p => h('button', { type: 'button', dataset: { planting: p.id }, 'aria-current': p.on ? 'true' : null, onclick: () => acts.details(p.id) }, Parts.tile(p.photo), h('b', p.name), h('small', p.when))));
    return [head, card.led ? h('p.np-led', card.led) : null, card.year ? year(card.year) : null, several, figures(card.figures),
      acts.move && card.planting ? Parts.key('Move to another bed', () => acts.move(card.planting), { look: 'go' }) : null, Parts.key('All details', () => acts.details(card.planting || null), { look: 'pale' })];
  }

  // ── Find ──
  function row({ thumb, name, detail, word, quiet, go }) {
    return h('button.np-map-row', { type: 'button', onclick: go }, thumb, h('span', h('b', name), detail ? h('small', detail) : null), h('em', quiet ? h('small', quiet) : null, word));
  }
  function find(acts) {
    const input = h('input', { type: 'text', placeholder: 'A crop or a variety', spellcheck: false, autocomplete: 'off', 'aria-label': 'Find', oninput: () => acts.type(input.value), onkeydown: e => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const first = list.querySelector('.np-map-row');
      if (first) first.click();
    } });
    const list = h('div.np-map-list');
    return { input, list, parts: [h('header.np-drawer-head', h('p', h('b', acts.title || 'Find'), acts.note ? h('small', acts.note) : null), close(acts.close)), h('label.np-map-input', Parts.icon('find'), input), list], fill: rows => {
      clear(list).append(...rows);
      list.scrollTop = 0;
    } };
  }

  root.LRFMapCard = { Drawer, bed, find, row, WIDE };
})(window);

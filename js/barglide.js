/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* How the top bar moves (DESIGN.md, "The bar"). The words stand still and the green travels between them: a copy of the words, white on
 * green, lies over the bar and is cut to the open word's shape, and the cut slides. The edge in front leaves first and the other follows.
 * At rest there is no copy: the open word carries its own green, so nothing has to be kept in step when the window changes.
 * The speeds are the style sheet's (css/parts.css). With less motion asked for, nothing here runs.
 */
(function (root) {
  'use strict';
  const { h } = root.LRFUI, still = root.matchMedia('(prefers-reduced-motion: reduce)');
  const EDGES = ['--np-left', '--np-right'];
  let layer = null;
  function rest(nav) {
    if (layer) layer.remove();
    layer = null;
    nav.removeAttribute('data-glides');
  }
  /** The green goes from one word to another. Pressed again on the way, it goes on from where it is. Where the words are pushed sideways it does not travel. */
  function glide(nav, from, to) {
    const wide = nav.clientWidth;
    if (still.matches || !from || from === to || !from.offsetWidth || !to.offsetWidth || nav.scrollWidth > wide) return rest(nav);
    const edges = key => [key.offsetLeft, wide - key.offsetLeft - key.offsetWidth].map(n => `${n}px`);
    const cut = at => EDGES.forEach((name, i) => copy.style.setProperty(name, at[i]));
    const start = layer ? EDGES.map(name => getComputedStyle(layer).getPropertyValue(name)) : edges(from);
    const copy = h('div.np-glide', { 'aria-hidden': 'true', dataset: { way: to.offsetLeft > from.offsetLeft ? 'on' : 'back' } },
      [...nav.querySelectorAll('[data-word-btn]')].filter(key => key.offsetWidth).map(key =>
        h('span.np-tab', { dataset: key.dataset.pending ? { pending: key.dataset.pending } : {}, style: { left: `${key.offsetLeft}px`, width: `${key.offsetWidth}px` } }, [...key.childNodes].map(node => node.cloneNode(true)))));
    rest(nav);
    cut(start);
    layer = copy;
    nav.append(copy);
    nav.setAttribute('data-glides', '');
    copy.getBoundingClientRect();   // the start is drawn before the end is set, or there is nothing to slide from
    cut(edges(to));
    const moves = copy.getAnimations();
    Promise.allSettled(moves.map(m => m.finished)).then(() => {
      if (layer === copy) rest(nav);
    });
  }
  /** The line under the open page slides from the page beside it that was open. */
  function slide(from, to) {
    if (still.matches || !from || from === to || !from.offsetWidth || !to.offsetWidth) return;
    to.style.setProperty('--np-shift', `${from.offsetLeft - to.offsetLeft}px`);
    to.style.setProperty('--np-scale', from.offsetWidth / to.offsetWidth);
    play(to, 'data-slides');
  }
  /** Run what the style sheet gives a mark, once, from its start. */
  function play(el, mark) {
    el.removeAttribute(mark);
    if (still.matches) return;
    el.getBoundingClientRect();
    el.setAttribute(mark, '');
    const mine = el.getAnimations({ subtree: true }).filter(m => m.effect.target === el);   // its own and its line's, not those of what stands in it
    Promise.allSettled(mine.map(m => m.finished)).then(() => el.removeAttribute(mark));
  }
  root.LRFBarGlide = { glide, slide, play };
})(window);

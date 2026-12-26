/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The first touch after a rest answers at once (#1393). A laptop's graphics doze when nothing on the screen moves, and the next touch then
 * stands still for up to half a second, on any page. So one dot that nobody sees, two pixels in the color of the page, goes on moving in the
 * corner for a minute after the last touch. The browser moves it by itself: it costs the page's own work nothing. A step now and then does
 * not help, it makes the stops more often. It says nothing, so it moves for somebody who asked for less motion too.
 */
(function (root) {
  'use strict';
  /** How long it goes on after the last touch, in ms. Longer costs a laptop power and heat that nobody has measured. */
  const LASTS = 60000;
  if (root.matchMedia('(pointer: coarse)').matches) return;   // a phone or a tablet has none

  const dot = document.createElement('i');
  dot.className = 'np-awake';
  dot.setAttribute('aria-hidden', 'true');
  document.body.append(dot);
  const moves = dot.animate([{ transform: 'none' }, { transform: 'translateY(-2px)' }], { duration: 300, iterations: Infinity, direction: 'alternate' });
  moves.pause();

  let timer = 0;
  let touched = 0;
  function wake() {
    clearTimeout(timer);
    if (document.hidden) {
      moves.pause();
      return;
    }
    touched = performance.now();
    moves.play();
    timer = setTimeout(() => moves.pause(), LASTS);
  }
  /** A hand on the mouse says so many times a second: it is heard twice a second. */
  function touch() {
    if (moves.playState !== 'running' || performance.now() - touched > 500) wake();
  }
  for (const kind of ['pointermove', 'pointerdown', 'wheel', 'keydown']) root.addEventListener(kind, touch, { passive: true, capture: true });
  for (const kind of ['focus', 'pageshow']) root.addEventListener(kind, wake);
  document.addEventListener('visibilitychange', wake);
  wake();
})(window);

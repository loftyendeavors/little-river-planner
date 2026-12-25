/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The first touch after a rest answers at once (#1393). A laptop's graphics doze when nothing on the screen moves, and the next touch then
 * stands still for up to half a second, on any page. So one dot that nobody sees, two pixels in the color of the page, goes on moving in the
 * corner while a touch may be near. The browser moves it by itself: it costs the page's own work nothing. A step now and then does not
 * help, it makes the stops more often. It says nothing, so it moves for somebody who asked for less motion too.
 */
(function (root) {
  'use strict';
  /** How long it goes on after the last touch, in ms. */
  const PLUGGED_IN = Infinity;   // the planner in front
  const ON_BATTERY = 60000;      // or where the browser doesn't say (Safari, Firefox)
  const BEHIND = 60000;          // another window in front
  const BY_FINGER = 4000;        // a phone or a tablet
  const finger = root.matchMedia('(pointer: coarse)');

  const dot = document.createElement('i');
  dot.className = 'np-awake';
  dot.setAttribute('aria-hidden', 'true');
  document.body.append(dot);
  const moves = dot.animate([{ transform: 'none' }, { transform: 'translateY(-2px)' }], { duration: 300, iterations: Infinity, direction: 'alternate' });
  moves.pause();

  let power = null;
  let timer = 0;
  let touched = 0;
  function lasts() {
    if (finger.matches) return BY_FINGER;
    if (!document.hasFocus()) return BEHIND;
    return power && power.charging ? PLUGGED_IN : ON_BATTERY;
  }
  function wake() {
    clearTimeout(timer);
    if (document.hidden) {
      moves.pause();
      return;
    }
    touched = performance.now();
    moves.play();
    const ms = lasts();
    if (ms < Infinity) timer = setTimeout(() => moves.pause(), ms);
  }
  /** A hand on the mouse says so many times a second: it is heard twice a second. */
  function touch() {
    if (moves.playState !== 'running' || performance.now() - touched > 500) wake();
  }
  for (const kind of ['pointermove', 'pointerdown', 'wheel', 'keydown']) root.addEventListener(kind, touch, { passive: true, capture: true });
  for (const kind of ['focus', 'blur', 'pageshow']) root.addEventListener(kind, wake);
  document.addEventListener('visibilitychange', wake);
  if (navigator.getBattery) {
    navigator.getBattery().then(battery => {
      power = battery;
      battery.addEventListener('chargingchange', wake);
      wake();
    }, () => { /* it doesn't say: as on battery */ });
  }
  wake();
})(window);

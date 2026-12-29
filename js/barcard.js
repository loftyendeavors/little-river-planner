/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/**
 * What every window of the bar shares (#1381): it stands at the top right with the page behind it in sight and in use, on a phone it comes from
 * below, one is open at a time, and Escape, its cross and a press outside close it. js/looseends.js, js/printcard.js, js/changes.js.
 */
(function (root) {
  'use strict';
  let up = null;   // the one that is open: { box, from, leave }

  const outside = e => {
    const { box, from } = up, r = box.getBoundingClientRect(), on = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (!on && !(from && from.contains(e.target))) shut();
  };
  const onKey = e => {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    e.preventDefault();
    e.stopPropagation();
    back();
  };
  function shut() {
    if (!up) return;
    const { box, leave } = up;
    up = null;
    document.removeEventListener('pointerdown', outside, true);
    document.removeEventListener('keydown', onKey, true);
    box.close();
    box.remove();
    leave();
  }
  /** Closed by hand: the keyboard is again on the key that opened it, or on the one drawn in its place since. */
  function back() {
    const was = up && up.from;
    shut();
    const key = was && (was.isConnected ? was : was.id && document.getElementById(was.id));
    if (key) key.focus({ preventScroll: true });
  }
  /** box: made by LRFParts.sheet, its cross on `back`. from: the key pressed. leave(): what its owner lets go of, however it closes. */
  function open(box, { from = null, leave = () => {} } = {}) {
    shut();
    up = { box, from, leave };
    box.classList.add('np-bar-card');
    document.body.append(box);
    if (document.body.classList.contains('phone')) box.showModal();
    else box.show();
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', onKey, true);
  }
  root.LRFBarCard = { open, shut, back };
})(window);

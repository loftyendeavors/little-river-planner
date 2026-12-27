/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — dragging crops and plantings onto the Timeline. (On the Map the hand is js/mapmove.js.)
 *
 * Built on pointer events so one code path serves mouse and pen. Touch uses
 * tap-to-arm instead (tap a crop, then a row at a date), because a finger drag
 * has to stay free for scrolling.
 *
 * A crop from the library, and a planting picked up, take the date they are dropped on. Hold Alt to leave the original and place a copy.
 * A planting that has no bed yet (one of a series, waiting to be placed) keeps its
 * own date wherever it is dropped: the series set its dates, the drop chooses its ground.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine;
  const { h } = UI;
  let pending = null, drag = null;

  function watch(e, spec) {
    if (App.state.view !== 'timeline' || e.pointerType === 'touch' || e.button !== 0) return;
    pending = { spec, x: e.clientX, y: e.clientY };
    root.addEventListener('pointermove', onMove);
    root.addEventListener('pointerup', onUp);
    root.addEventListener('pointercancel', cancel);
    root.addEventListener('keydown', onKey);
    root.addEventListener('keyup', onKey);
  }
  const payloadNow = () => drag.base.plantingId ? { ...drag.base, copy: drag.copy || undefined } : drag.base;
  /** The day a drop there means: the day under the pointer, but for a planting that waits, which keeps its own. */
  function dateFor(target) {
    if (drag.base.waitingId) { const w = App.waitingOne(drag.base.waitingId); return w ? E.s2d(w.date) : App.state.date; }
    return target.date || App.state.date;
  }
  function begin(spec, alt, x, y) {
    const ghost = h('div.drag-ghost', h('i', { style: { background: spec.color } }), h('b', spec.label), h('span.drag-hint', ''));
    document.body.append(ghost);
    document.body.classList.add('dragging');
    drag = { base: spec.payload, label: spec.label, grabDays: spec.grabDays || 0, copy: !!alt && !!spec.payload.plantingId, ghost, target: null, x, y };
  }
  function update(x, y, altKey) {
    if (!drag) return;
    drag.x = x;
    drag.y = y;
    drag.copy = !!altKey && !!drag.base.plantingId;
    drag.ghost.style.transform = `translate(${x + 14}px, ${y + 12}px)`;
    drag.ghost.classList.toggle('copying', drag.copy);
    const spot = root.LRFTimeline.targetAt(x, y, drag.grabDays);
    const hint = drag.ghost.querySelector('.drag-hint');
    if (!spot) {
      drag.target = null;
      drag.ghost.dataset.state = '';
      hint.textContent = drag.base.waitingId ? `Drop on a row · it keeps its date, ${UI.day(dateFor({}))}` : 'Drop on a row at a date';
    } else {
      const target = { ...spot, date: dateFor(spot) };
      const preview = App.preview(payloadNow(), target);
      const bed = App.state.engine.bedOf(target.bedId);
      drag.target = { ...target, preview };
      drag.ghost.dataset.state = preview.state;
      hint.textContent = `${App.bedLabel(bed)} · ${preview.text}`;
    }
    root.LRFTimeline.showDrop(drag.target);
  }
  function onMove(e) {
    if (pending && !drag && Math.hypot(e.clientX - pending.x, e.clientY - pending.y) > 5) {
      begin(pending.spec, e.altKey, e.clientX, e.clientY);
    }
    if (!drag) return;
    e.preventDefault();
    update(e.clientX, e.clientY, e.altKey);
  }
  function onKey(e) {
    if (e.key !== 'Alt' || e.repeat || !drag) return;
    const alt = e.type === 'keydown' ? true : !!e.altKey;
    update(drag.x, drag.y, alt);
  }
  function finish() {
    root.removeEventListener('pointermove', onMove);
    root.removeEventListener('pointerup', onUp);
    root.removeEventListener('pointercancel', cancel);
    root.removeEventListener('keydown', onKey);
    root.removeEventListener('keyup', onKey);
    pending = null;
    if (!drag) return null;
    const done = drag; drag = null;
    done.ghost.remove();
    document.body.classList.remove('dragging');
    root.LRFTimeline.showDrop(null);
    return done;
  }
  function onUp() {
    const done = finish(), t = done && done.target;
    if (t) App.place(done.base.plantingId ? { ...done.base, copy: done.copy || undefined } : done.base, t.bedId, t.date, { along: t.along, across: t.across, putDown: true });   // a drop is one placing: nothing stays carried after it
  }
  function cancel() { finish(); }

  root.addEventListener('keydown', e => { if (e.key === 'Escape' && drag) { e.stopPropagation(); cancel(); } }, true);
  root.LRFDrag = { watch, active: () => !!drag };
})(window);

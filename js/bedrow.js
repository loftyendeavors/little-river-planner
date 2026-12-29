/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* A planting's bed as the control for how many plants went in: the plants stand in their rows, and the grower slides to where they end.
 *
 *   LRFBedRow.control(o)   the element. The figure over the bed can be typed, for a number no finger can hit, and one more and one fewer
 *                          appear once the bed was touched, so that a full stand stays one press with nothing in the way
 *   LRFBedRow.show(o)      { el, stand(n) }: the same bed to look at, where the number is given another way
 *
 * o: { crop, variety, planned, rows, value }. rows: how many the plants stand in. value: what went in, where it is known. Its look is in
 * css/parts.css.
 */
(function (root) {
  'use strict';
  const { h, num } = root.LRFUI, P = root.LRFParts;
  const FACE = 34, TALL = 108, EDGE = 6, GRAB = 28;   // px: the widest a plant is drawn, all rows together, the ground round them, and how near its end a finger holds it
  /**
   * The plants of a full bed, `wide` px across; gives its height. A long bed has more plants than there is room to draw, so one drawn plant
   * stands for as many as it takes to keep it a plant.
   */
  function stand(canvas, wide, { crop, variety, planned, rows }) {
    const face = Math.min(FACE, TALL / rows), cols = Math.max(1, Math.min(Math.ceil(planned / rows), Math.round(wide / face))), step = wide / cols, size = Math.min(step, face), high = Math.round(size * rows + 2 * EDGE), dpr = root.devicePixelRatio || 1;
    canvas.width = Math.round(wide * dpr);
    canvas.height = Math.round(high * dpr);
    canvas.style.width = `${wide}px`;
    canvas.style.height = `${high}px`;
    const g = canvas.getContext('2d'), Plants = root.LRFBedPlants, kind = Plants.kindOf(crop, variety), paint = () => {
      const plant = Plants.plant(kind, paint);
      for (let i = 0; plant && i < cols * rows; i++) {
        const row = i % rows, col = (i - row) / rows;
        g.setTransform(dpr, 0, 0, dpr, (col + 0.5) * step * dpr, (EDGE + (row + 0.5) * size) * dpr);
        plant(g, col * 7 + row * 3, size);   // so that no two beside each other look the same
      }
    };
    paint();
    return high;
  }
  function show(o) {
    const canvas = h('canvas', { 'aria-hidden': 'true' }), el = h('div.np-bedrow-bed', h('i.np-bedrow-in', canvas)), stood = n => el.style.setProperty('--np-stood', `${100 * Math.min(1, n / o.planned)}%`);
    let wide = 0;
    new ResizeObserver(() => {
      if (!el.clientWidth || el.clientWidth === wide) return;
      wide = el.clientWidth;
      el.style.height = `${stand(canvas, wide, o)}px`;
    }).observe(el);
    stood(o.value ?? o.planned);
    return { el, stand: stood };
  }
  /** Besides show's: name, the bed's, where a job has more than one; change(n) is told each new number. A finger goes from rank to rank. */
  function control(o) {
    const { planned, rows, name } = o, label = name ? `, ${name}` : '';
    let n = o.value ?? planned, hold = null;
    const input = h('input', { type: 'text', inputMode: 'numeric', autocomplete: 'off', 'aria-label': `Plants that went in${label}, of ${num(planned)} planned`, dataset: { plantsInput: '1', hook: 'bedrow-input' } });
    const of = h('span'), { el: bed, stand: stood } = show(o);
    for (const [k, v] of Object.entries({ role: 'slider', tabindex: 0, 'aria-label': `Where the plants end${label}`, 'aria-valuemin': 0, 'aria-valuemax': planned })) bed.setAttribute(k, v);
    bed.dataset.hook = 'bedrow-bed';
    bed.append(h('i.np-bedrow-grip'));
    const less = P.key('', () => put(n - 1), { icon: 'minus', label: `One fewer${label}`, hook: 'bedrow-less' }), more = P.key('', () => put(n + 1), { icon: 'plus', label: `One more${label}`, hook: 'bedrow-more' });
    const el = h('div.np-bedrow', { 'data-touched': n !== planned, 'data-named': !!name }, h('div.np-bedrow-top', name ? h('b', name) : null, h('label.np-bedrow-n', input, of), less, more), bed);
    function draw() {
      const said = n === planned ? 'plants' : n > planned ? `plants, ${num(planned)} planned` : `of ${num(planned)} plants`;
      if (document.activeElement !== input) input.value = String(n);
      input.style.setProperty('--np-chars', String(Math.max(1, input.value.length)));
      of.textContent = name ? (n === planned ? '' : `of ${num(planned)}`) : said;
      stood(n);
      bed.setAttribute('aria-valuenow', String(Math.min(n, planned)));
      bed.setAttribute('aria-valuetext', `${num(n)} ${said}`);
      less.disabled = n <= 0;
    }
    function put(to) {
      const next = Math.max(0, Math.min(999999, to));
      if (next === n) return;
      n = next;
      el.dataset.touched = '';
      draw();
      o.change(n);
    }
    /** The number of plants up to a point of the bed, in whole ranks: nobody plants half of one before the next. */
    const upTo = x => {
      const box = bed.getBoundingClientRect(), all = Math.ceil(planned / rows);
      return Math.min(planned, Math.max(0, Math.round((x - box.left) / box.width * all)) * rows);
    };
    bed.addEventListener('pointerdown', e => {
      if (e.button) return;
      const box = bed.getBoundingClientRect(), end = box.left + box.width * Math.min(1, n / planned), off = Math.abs(e.clientX - end) < GRAB ? end - e.clientX : 0;
      hold = { x: e.clientX, off, was: n, slid: false };
      bed.setPointerCapture(e.pointerId);
    });
    bed.addEventListener('pointermove', e => {
      if (!hold || !hold.slid && Math.abs(e.clientX - hold.x) < 4) return;
      hold.slid = true;
      put(upTo(e.clientX + hold.off));
    });
    bed.addEventListener('pointerup', e => {
      el.dataset.touched = '';
      if (hold && !hold.slid && !hold.off) put(upTo(e.clientX));   // a press on the bed: they end there. One on the grip alone moves nothing
      hold = null;
    });
    // the page scrolls under the finger instead: what it touched on the way is not an answer
    bed.addEventListener('pointercancel', () => {
      if (hold) put(hold.was);
      hold = null;
    });
    bed.addEventListener('keydown', e => {
      const to = { ArrowLeft: n - 1, ArrowDown: n - 1, ArrowRight: Math.min(planned, n + 1), ArrowUp: Math.min(planned, n + 1), PageDown: n - rows, PageUp: Math.min(planned, n + rows), Home: 0, End: planned }[e.key];
      if (to == null) return;
      e.preventDefault();
      put(to);
    });
    input.addEventListener('focus', () => input.select());
    input.addEventListener('input', () => {
      input.style.setProperty('--np-chars', String(Math.max(1, input.value.length)));
      if (/^\d{1,6}$/.test(input.value.trim())) put(+input.value);
    });
    input.addEventListener('blur', draw);   // what is no number is not kept: the last one that was stands again
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') input.blur();
    });
    draw();
    return el;
  }
  root.LRFBedRow = { control, show };
})(window);

/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The job Scout is asking about (js/scoutguide.js), large at the top of Today while she asks (#1256): its pictures, its name, how much it is
 * and where. js/today.js says what stands in it and leaves its line out of the list. Here it is drawn, and moved: a new one rises out of the
 * list, one that is done gets a tick and lifts away, one left for later sinks into the list. The motion runs on a copy laid over the page,
 * which nobody can press, so a page drawn again meanwhile loses nothing.
 */
(function (root) {
  'use strict';
  const { h, num } = root.LRFUI;
  const calm = () => root.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const EASE = 'cubic-bezier(.2, .8, .2, 1)';
  const LEAVE = {
    done: { frames: [{ transform: 'none', opacity: 1 }, { transform: 'none', opacity: 1, offset: 0.55 }, { transform: 'translateY(-40px)', opacity: 0 }], time: 620, next: 460 },
    later: { frames: [{ transform: 'none', opacity: 1 }, { transform: 'translateY(240px) scale(.94)', opacity: 0 }], time: 320, next: 180 }
  };

  let bed = null;   // the bed of a planting-out job, and the figure over it
  /**
   * ts: its jobs. title; n and of: "2 trays" "of 128 cells"; where; late: "2 days late"; bed: what LRFBedRow.show takes, for one planting to set out.
   * A picking is no job of the day's list (js/scoutpick.js): there ts are its keys, and it brings its pictures, `pics`, and what stands under its words, `more`.
   */
  function block(ts, { title, n, of, where, late, bed: planting, pics = root.LRFScoutPics.of(ts), more }) {
    const figure = h('b', n);
    bed = planting ? { ...root.LRFBedRow.show(planting), figure, planned: planting.planned } : null;
    if (bed) stand(root.LRFScoutGuide.heardCount());
    return h('section.np-asked', { 'aria-label': 'The job Scout asks about', 'data-one': pics.childElementCount === 1, dataset: { hook: 'today-asked', jobs: JSON.stringify(ts.map(t => t.key || t)) } },
      pics, late ? h('span.np-late-tag', late) : null, h('div', h('h3', { 'data-own': true }, title), n ? h('p', figure, of ? ` ${of}` : '') : null, where ? h('p', where) : null, bed && bed.el, more));
  }
  /** The bed as Scout heard it, "only 40 went in", before it is saved; null: as planned. */
  function stand(count) {
    if (!bed) return;
    const { planned } = bed;
    bed.stand(count ?? planned);
    bed.figure.textContent = count == null || count === planned ? `${num(planned)} plants` : `${num(count)} of ${num(planned)} plants`;
  }

  const upNow = () => document.querySelector('.np-asked:not([data-leaving])');
  let was = null;   // the job that stood there before what is happening now: { el, box, jobs, rows }
  /** Before the page is drawn again: where the job stands, or where the lines of the list do while there is none. */
  function before(host) {
    if (was || calm()) return;
    const el = host.querySelector('.np-asked'), rows = el ? null : new Map([...host.querySelectorAll('#tkRows [data-line]')].map(r => [r.dataset.line, r.getBoundingClientRect().top]));
    was = { el, box: el?.getBoundingClientRect(), jobs: el?.dataset.jobs, rows };
    // an answer draws the page twice, once for what is saved and once for the next question: the motion waits for both
    queueMicrotask(() => {
      const from = was;
      was = null;
      move(from);
    });
  }
  function move(from) {
    const now = upNow();
    if (from.jobs === now?.dataset.jobs) return;
    const way = from.el ? root.LRFScoutGuide.answerOf(JSON.parse(from.jobs)) : null, leave = LEAVE[way];
    if (leave) {
      const { el, box } = from;
      el.dataset.leaving = way;
      el.inert = true;
      el.setAttribute('aria-hidden', 'true');
      for (const x of [el, ...el.querySelectorAll('*')]) x.removeAttribute('data-hook');   // it is a picture now, not the page's block
      Object.assign(el.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
      if (way === 'done') el.firstElementChild.append(h('span.np-asked-tick', root.LRFParts.icon('tick')));
      document.body.append(el);
      el.animate(leave.frames, { duration: leave.time, easing: 'ease-out' }).finished.catch(() => {}).then(() => el.remove());
    }
    if (!now) return;
    const line = from.rows?.get(JSON.parse(now.dataset.jobs)[0]), up = line === undefined ? 56 : Math.min(320, Math.max(0, line - now.getBoundingClientRect().top));
    now.animate([{ transform: `translateY(${up}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 240, delay: leave ? leave.next : 0, fill: 'backwards', easing: EASE });
  }
  root.LRFTodayAsked = { block, before, stand };
})(window);

/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The foot of This week on a computer's Map: the seven days between their two arrows, then a card for each kind of job, in the color its beds have
 * on the farm. A card pressed leaves only its beds forward, pressed again it brings the others back.
 *
 *   const foot = LRFMapWeek.create({ by(days), only(kind), close })     by: the Map goes that many days on; only: 'first', 'last' or 'in', or '' for all
 *   foot.parts                                 what stands at the foot. It stays the same while the weeks go by, so the keyboard keeps its key
 *   foot.say(front, date)                      front: js/mapsay.js, inFront('week'); date: the first of its seven days
 */
(function (root) {
  'use strict';
  const UI = root.LRFUI, Parts = root.LRFParts, Draw = root.LRFMapDraw, E = root.LRFEngine;
  const { h, clear } = UI;
  const PICTURES = 4;
  const WORDS = { first: ['bed starts picking', 'beds start picking'], last: ['bed has its last pick', 'beds have their last pick'], in: ['bed to plant', 'beds to plant'] };
  const TONE = { first: () => Draw.tones.crop({ grown: 1 }), last: () => Draw.tones.crop({ pick: true }), in: () => Draw.tones.open() };
  /** A crop without a picture is a letter: it comes after those the grower knows by sight. */
  const has = photo => Number(!!root.LRFThumbs.pic(photo.varietyId));
  /** How far off the seven days are that begin on this one. */
  function away(date) {
    const days = E.dayDiff(date, new Date());
    if (days > -7 && days <= 0) return 'This week';
    const weeks = days > 0 ? Math.ceil(days / 7) : Math.floor(-days / 7);
    if (weeks === 1) return days > 0 ? 'Next week' : 'Last week';
    return days > 0 ? `In ${weeks} weeks` : `${weeks} weeks ago`;
  }
  function create({ by, only, close }) {
    const title = h('b'), when = h('small'), jobs = h('div.np-week-jobs', { role: 'group', 'aria-label': 'Only these beds' });
    const turn = (icon, label, days) => Parts.key('', () => by(days), { icon, label });
    const parts = [h('div.np-week-when', turn('left', 'Week before', -7), h('p', { 'aria-live': 'polite' }, title, when), turn('right', 'Week after', 7)), jobs, Parts.key('', close, { icon: 'close', look: 'white', label: 'Close' })];
    parts[2].classList.add('np-week-close');
    function say(front, date) {
      const held = jobs.contains(document.activeElement) && document.activeElement.dataset.job;
      title.textContent = front.title;
      when.textContent = away(date);
      clear(jobs).append(...front.jobs.map(x => h('button.np-week-job', { type: 'button', 'aria-pressed': String(front.only === x.what), dataset: { job: x.what }, onclick: () => only(front.only === x.what ? '' : x.what) },
        h('i', { style: { background: Draw.fill(TONE[x.what]()) } }), h('strong', String(x.count)),
        h('span', h('b', WORDS[x.what][x.count === 1 ? 0 : 1]), h('small', x.from === x.to ? x.from : `${x.from} to ${x.to}`)),
        h('span.np-week-pics', { 'aria-hidden': 'true' }, [...x.photos].sort((a, b) => has(b) - has(a)).slice(0, PICTURES).map(p => Parts.tile(p))))));
      if (!front.jobs.length) jobs.append(h('p.np-week-none', 'Nothing starts or ends'));
      if (held) (jobs.querySelector(`[data-job="${held}"]`) || parts[2]).focus({ preventScroll: true });
    }
    return { parts, say };
  }
  root.LRFMapWeek = { create };
})(typeof window !== 'undefined' ? window : globalThis);

/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — the calendar bar that leads Tasks and the Nursery's Week (#1280; kept Dec 23, 2026,
 * docs/design/library/rating-board-3/round-3: cal4.webp on a phone, po-cal.webp on a laptop).
 *
 * The day or week by name (a press opens the month), Whole week, Today between its two arrows, and seven large dates that say
 * what they hold. On a laptop the work on screen stands under them in blocks, a kind of work to a block. On a narrow screen there
 * are no blocks (the list's own headings say it) and the dates stay at the top as the page scrolls, as one slim row.
 *
 * This file draws and nothing else. js/sowview.js counts the work, hands over the model, and answers each press (data-act).
 */
(function (root) {
  'use strict';
  const UI = root.LRFUI, Thumbs = root.LRFThumbs;
  const { h, s, num } = UI;
  const ICONS = {
    tray: ['M7.5 2.5h9A2.5 2.5 0 0 1 19 5v14a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 5 19V5a2.5 2.5 0 0 1 2.5-2.5Z', 'M5 8.8h14M5 15.2h14M12 2.5v19'],
    sheet: ['M6.5 4h11A2.5 2.5 0 0 1 20 6.5v11a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5v-11A2.5 2.5 0 0 1 6.5 4Z', 'M9.3 4v16M14.7 4v16M4 9.3h16M4 14.7h16'],
    pot: ['M5 9h14l-2 12H7Z', 'M3.5 4.5h17V9h-17Z'],
    sun: ['M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z', 'M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1'],
    plant: ['M12 21V11M12 13c-5 0-7.5-3-7.5-7.5C9.5 5.5 12 8.5 12 13ZM12 11c0-4 2.5-7 7.5-7 0 4.5-2.5 7-7.5 7Z'],
    seed: ['M3 20h18M5 15.5h.01M10 15.5h.01M15 15.5h.01M20 15.5h.01M12 3v7M8.5 7 12 10.5 15.5 7'],
    move: ['M4 9h12v10H4Z', 'M4 14h12', 'M13 5h7', 'M17.5 2.5 20 5l-2.5 2.5'],
    out: ['M12 14V4', 'M8 8l4-4 4 4', 'M3.5 14v6h17v-6'],
    calendar: ['M6.5 5h11a3 3 0 0 1 3 3v9.500a3 3 0 0 1-3 3h-11a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3Z', 'M3.5 10h17', 'M8 2.800v4', 'M16 2.800v4'],
    left: ['M15 5l-7 7 7 7'],
    right: ['M9 5l7 7-7 7'],
    down: ['M5 9l7 7 7-7'],
    tick: ['M5 12.500l4.5 4.500L19 7.5'],
  };
  const icon = (name, cls) => s('svg.cal-ic' + (cls ? '.' + cls : ''), { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, ICONS[name].map(p => s('path', { d: p })));
  const ticked = () => h('span.cal-ok', icon('tick'));
  const jobs = n => `${num(n)} job${n === 1 ? '' : 's'}`;
  const narrow = root.matchMedia ? root.matchMedia('(max-width: 700px)') : null;
  /** Is the screen as narrow as a phone's? Then the dates pin, the blocks go, and the work stands in the list as its headings. */
  const small = () => !!(narrow && narrow.matches);

  /** The day or week in hand, by name, and how much it holds. A press opens the month. */
  function head(m) {
    const name = [h('span.cal-day' + (m.title.length > 10 ? '.long' : ''), m.title), icon('down')];
    const count = [m.count, m.late ? [m.count ? (small() ? ', ' : ' ') : '', small() ? h('b.cal-late', `${num(m.late)} late`)
      : h('button.cal-late', { type: 'button', dataset: { act: m.lateAct, half: m.half || '', hook: 'tasks-range-late' }, title: 'Open what is late' }, `${num(m.late)} late`)] : null];
    const long = small() && String(m.count).length + (m.late ? 8 : 0) > 17;
    const figure = h('span.cal-count' + (long ? '.long' : ''), { id: m.ids.count, dataset: { hook: 'tasks-count-line' } }, count);
    const button = kids => h('button.cal-date', { type: 'button', id: m.ids.date, 'aria-haspopup': 'dialog', title: 'Go to another day', dataset: { act: 'cal', hook: 'tasks-week-date' } }, kids);
    return h('div.cal-name', { id: m.ids.name }, h(m.level + '.cal-title', { id: m.ids.title }, button([h('span.cal-line', name), small() ? figure : null])), small() ? null : figure);
  }
  /** Whole week; and one key for moving: a week back, Today, a week on. */
  function keys(m) {
    const step = (by, name, dir) => h('button', { type: 'button', 'aria-label': name, title: name, dataset: { act: 'week', by, hook: 'tasks-week-step' } }, icon(dir));
    return h('div.cal-keys',
      h('button.cal-key', { type: 'button', id: m.ids.whole, 'aria-pressed': String(!m.day), 'aria-label': 'Whole week', dataset: { act: 'mode', mode: m.day ? 'week' : 'day', hook: 'tasks-mode' } }, small() ? 'Week' : [icon('calendar'), 'Whole week']),
      h('div.cal-step', { role: 'group', 'aria-label': 'Move by a week' }, step('-7', 'Back one week', 'left'),
        m.day === m.now || small() ? null : h('button', { type: 'button', id: m.ids.today, dataset: { act: 'today', hook: 'tasks-today' } }, 'Today'),
        step('7', 'Forward one week', 'right')));
  }
  /** What a date says under its number: how much is left, that all of it is done, or what of it is late. */
  function dateSays(c) {
    if (c.missed) return h('small.cal-late', `${num(c.missed)} late`);
    if (!c.open && !c.done) return null;
    if (!c.open) return h('small.cal-fin', ticked(), num(c.done));
    return h('small', c.done && c.today ? `${num(c.open)} left` : jobs(c.open));
  }
  function date(c, m) {
    const on = c.iso === m.day, busy = c.open || c.done || c.missed, part = c.today && c.open && c.done;
    return h('button.cal-cell' + (c.today ? '.now' : '') + (busy ? '' : '.free'), { type: 'button', dataset: { act: 'day', day: c.iso, hook: 'tasks-day' }, 'aria-pressed': String(on), 'aria-label': c.said, title: c.said },
      h('span.cal-wd', c.today ? 'Today' : [h('span.wide', c.long), h('span.slim', c.short)]), h('b', String(c.date)),
      h('span.cal-has', c.open && !part && !c.missed ? h('span.cal-kinds', c.kinds.map(k => icon(k.icon, k.field ? 'field' : ''))) : null,
        part ? h('span.cal-part', h('i', { style: { width: `${Math.round(c.done / (c.done + c.open) * 100)}%` } })) : null, dateSays(c)),
      c.late ? h('i.cal-dot', { dataset: { hook: 'tasks-day-late' }, 'aria-hidden': 'true' }) : null);
  }
  /** One kind of work: how much of it, the crops, and how far along it is. A press goes to its jobs in the list. */
  function block(b, m) {
    const many = m.blocks.length > 3, few = m.blocks.length < 3, most = many ? 2 : 3, done = !b.left;
    const pics = h('span.cal-pics', b.pics.slice(0, most).map(p => Thumbs.el({ ...p, size: many ? 28 : 34, cls: 'cal-pic' })), b.pics.length > most && !many ? h('span.cal-more', `+${num(b.pics.length - most)}`) : null);
    const said = done ? (b.skipped ? 'nothing left' : 'done') : b.left < b.jobs ? `${jobs(b.left)} left` : jobs(b.jobs);
    const words = h('span.cal-words', b.words, many ? null : h('small', said)), mark = h('span.cal-mark' + (b.field && !done ? '.field' : ''), done ? ticked() : icon(b.icon));
    return h('button.cal-block' + (many ? '.many' : '') + (done ? '.done' : ''), { type: 'button', dataset: { act: 'work', work: b.id, hook: 'tasks-work' }, title: `${num(b.n)} ${b.words}, ${said}` },
      many ? [h('span.cal-top-line', mark, h('b', num(b.n)), pics), words] : [mark, h('b', num(b.n)), words, pics, few ? h('span.cal-names', b.pics.map(p => p.label).join(', ')) : null],
      b.left && b.left < b.jobs ? h('i.cal-fill', { style: { width: `${Math.round((1 - b.left / b.jobs) * 100)}%` } }) : null);
  }
  const nextUp = n => h('button.cal-block.next', { type: 'button', dataset: { act: n.week ? 'upweek' : 'go', day: n.day, week: n.week || '', hook: 'tasks-next' } }, h('span', 'Next: ', h('b', n.name), `, ${n.says}`), icon('right'));
  /** The seven dates, and under them the work of the day or week on screen. */
  function bar(m) {
    const off = !m.cells.some(c => c.today);
    return h('section.cal-bar', { id: m.ids.bar, 'aria-label': 'The week' },
      h('div.cal-days', h('div', { id: m.ids.days, role: 'group', 'aria-label': 'Days of the week' }, m.cells.map(c => date(c, m)))),
      small() ? (off ? h('button.cal-back', { type: 'button', id: m.ids.today, dataset: { act: 'today', hook: 'tasks-today' } }, 'Back to today') : null)
        : m.blocks.length || m.next ? h('div.cal-work' + (m.blocks.length < 2 ? '.one' : ''), m.blocks.length ? m.blocks.map(b => block(b, m)) : nextUp(m.next)) : null);
  }
  /** On a narrow screen: once the dates reach the top they stand slim. Asked on every scroll, and after each drawing. */
  function settle(scroller) {
    const days = small() && scroller.querySelector('.cal-days');
    if (days) days.classList.toggle('slim', scroller.scrollTop > 0 && days.getBoundingClientRect().top <= scroller.getBoundingClientRect().top + 1);
  }
  const watch = scroller => scroller.addEventListener('scroll', () => settle(scroller), { passive: true });

  root.LRFCalBar = { head, keys, bar, icon, ticked, jobs, small, settle, watch, onWidth: fn => { if (narrow) narrow.addEventListener('change', fn); } };
})(window);

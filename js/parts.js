/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The shared parts (#1302): what every page of the new look is made from. Their sizes and colors are in css/parts.css, and DESIGN.md
 * says when each is used. A new page puts the class "np" on its own root and builds from these; it draws no key, card or head of its own.
 * Each function gives back an element. A press is a function; a page that has none to give leaves the key out.
 */
(function (root) {
  'use strict';
  const { h, s, num, units } = root.LRFUI;

  /** One line weight, 24 by 24, in the color of the words beside it. */
  const ICONS = {
    find: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM15.5 15.5 20 20',
    undo: 'M9 7 4.5 11.5 9 16M5 11.5h9a5 5 0 0 1 0 10h-2',
    redo: 'M15 7l4.5 4.5L15 16M19 11.5h-9a5 5 0 0 0 0 10h2',
    full: 'M4 10V4h6M14 4h6v6M20 14v6h-6M10 20H4v-6',
    left: 'm15 5-7 7 7 7',
    right: 'm9 5 7 7-7 7',
    devices: 'M4 15V6.5h13V9M2.5 18.5H12M15 11.5h6v8h-6Z',
    up: 'm5 15 7-7 7 7',
    down: 'm5 9 7 7 7-7',
    close: 'm6 6 12 12M18 6 6 18',
    check: 'm5 12.5 4.5 4.5L19 7.5',
    cloud: 'M7 18.5a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 10.6a4 4 0 0 1-.5 7.9Z',
    apart: 'M12 6.5v7M12 17.4v.1',
    tick: 'm5 12.5 4.5 4.5L19 7.5',
    plus: 'M12 5v14M5 12h14',
    tray: 'M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM5 9h14M5 15h14M12 3v18',
    minus: 'M5 12h14',
    rub: 'M21 5H9l-7 7 7 7h12ZM12 9l6 6M18 9l-6 6',
    season: 'M4 7h9M8 12h11M12 17h8',
    today: 'M7 5h10a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3ZM8 3v4M16 3v4M8.5 13.5l2.5 2.5 4.5-5',
    map: 'M9 4 3.5 6.2v13.6L9 17.6l6 2.4 5.5-2.2V4.2L15 6.4 9 4ZM9 4v13.6M15 6.4V20',
    house: 'M4.5 20v-8.5c0-4 3-6 7.5-7.5 4.5 1.5 7.5 3.5 7.5 7.5V20ZM9.5 20v-6.5h5V20',
    glasshouse: 'M4 20V10l8-6 8 6v10ZM4 10h16M9.5 20v-6h5v6M9.5 10V6M14.5 10V6',
    allhouses: 'M2.5 19v-7c0-3 2-4.5 5-5.5 1.2.4 2.3 1 3.2 1.7M2.5 19h19v-8l-5.5-5-5.5 5v8M6 19v-4h2.5v4M14.5 19v-4h3v4',
    houses: 'M3.5 20v-9a8.5 7 0 0 1 17 0v9ZM12 4v16M3.5 12h17',
    field: 'M3.5 20h17M12 20v-8.5M12 11.5C12 7.8 9.5 5.5 5 5.5c0 4 2.6 6 7 6ZM12 14c0-3 2.2-5 6.8-5 0 3.4-2.6 5-6.8 5Z',
    harvest: 'M4 10h16l-1.6 9a1.5 1.5 0 0 1-1.5 1.2H7.1A1.5 1.5 0 0 1 5.6 19L4 10ZM7.5 10a4.5 5.5 0 0 1 9 0',
    more: 'M5 12h.01M12 12h.01M19 12h.01',
    print: 'M7.5 8.5V4h9v4.5M7.5 17H4.5a1 1 0 0 1-1-1v-6.5a1 1 0 0 1 1-1h15a1 1 0 0 1 1 1V16a1 1 0 0 1-1 1h-3M7.5 14h9v6h-9Z',
    ends: 'M10 6h10M10 12h10M10 18h10M4 6l1 1 2-2M4.5 12h1.5M4.5 18h1.5',
    play: 'M8 5.5v13L18.5 12Z',
    pause: 'M8.5 5.5v13M15.5 5.5v13',
    arrange: 'M5.1 3.5h5.8a1.6 1.6 0 0 1 1.6 1.6v2.8a1.6 1.6 0 0 1-1.6 1.6H5.1a1.6 1.6 0 0 1-1.6-1.6V5.1a1.6 1.6 0 0 1 1.6-1.6ZM5.1 13.5h2.3A1.6 1.6 0 0 1 9 15.1v3.8a1.6 1.6 0 0 1-1.6 1.6H5.1a1.6 1.6 0 0 1-1.6-1.6v-3.8a1.6 1.6 0 0 1 1.6-1.6ZM16.5 8.5v12M13 17l3.5 3.5L20 17M13 12l3.5-3.5L20 12',
    packet: 'M5 8 7 4h10l2 4v10a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2ZM5 8h14M12 17v-5M12 14c2 0 3-1 3-2.5M12 13c-2 0-3-1-3-2.5',
    save: 'M4 20V10l3-5h10l3 5v10ZM9 20v-6h6v6M9 10h6',
    to: 'M3 12h17M15 7l5 5-5 5',
    drop: 'M12 3.5c3.5 4.3 5.5 7 5.5 10a5.5 5.5 0 0 1-11 0c0-3 2-5.7 5.5-10Z',
    tower: 'M12 21V4M8 21h8M12 8c-1.5-2.5-3.5-3-5.5-3 0 2.2 2 4 5.5 3ZM12 8c1.5-2.5 3.5-3 5.5-3 0 2.2-2 4-5.5 3ZM12 14.5c-1.5-2.5-3.5-3-5.5-3 0 2.2 2 4 5.5 3ZM12 14.5c1.5-2.5 3.5-3 5.5-3 0 2.2-2 4-5.5 3Z',
    fork: 'M5 3v5a3 3 0 0 0 6 0V3M8 3v18M19 21V3c-2.5 1.5-4 5-4 10h4',
    bug: 'M12 8a4.5 4.5 0 0 1 4.5 4.5V15a4.5 4.5 0 0 1-9 0v-2.5A4.5 4.5 0 0 1 12 8ZM12 8v11.5M9.5 8.5A2.5 2.5 0 0 1 14.5 8.5M9.5 4 10.5 6M14.5 4 13.5 6M7.5 12 4 10.5M7.5 15H3.5M8.3 17.5 5 20M16.5 12 20 10.5M16.5 15H20.5M15.7 17.5 19 20',
    crate: 'M4 8h16v12H4ZM4 12h16M4 16h16M8 8v12M16 8v12',
    clock: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17ZM12 7v5l3.5 2',
    phone: 'M8.5 3h7A1.5 1.5 0 0 1 17 4.5v15a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 7 19.5v-15A1.5 1.5 0 0 1 8.5 3ZM11 18h2',
    file: 'M6 3h8l4.5 4.5V21H6ZM14 3v4.5h4.5M12 11v6M9.5 14.5 12 17l2.5-2.5',
    backdrop: 'M6.5 4.5h11A3.5 3.5 0 0 1 21 8v8a3.5 3.5 0 0 1-3.5 3.5h-11A3.5 3.5 0 0 1 3 16V8a3.5 3.5 0 0 1 3.5-3.5ZM3.4 16.2c3-4.6 5.6-4.8 8.4-1.4 2.6-3.2 5.3-3.6 8.8-.4M16 7.7a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6Z',
    photo: 'M4 8h3.5L9 5.5h6L16.5 8H20v11H4ZM12 9.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z',
    spark: 'M12 4c.8 5 2.5 7 8 8-5.5 1-7.2 3-8 8-.8-5-2.5-7-8-8 5.5-1 7.2-3 8-8Z',
    day: 'M6.5 5h11a3 3 0 0 1 3 3v9.5a3 3 0 0 1-3 3h-11a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3ZM3.5 10h17M8 3v4M16 3v4',
    sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4',
    list: 'M4 6h16M4 12h16M4 18h16',
    here: 'M12 6.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11ZM12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4M12 12h.01',
    sliders: 'M4 8h8M18 8h2M4 16h2M12 16h8M15 5.4a2.6 2.6 0 1 0 0 5.2 2.6 2.6 0 0 0 0-5.2ZM9 13.4a2.6 2.6 0 1 0 0 5.2 2.6 2.6 0 0 0 0-5.2Z',
    pen: 'M5 19l1-4.5L16.5 4a2 2 0 0 1 3 3L9 17.5Z',
    mic: 'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0ZM5 11a7 7 0 0 0 14 0M12 18v4M9 22h6',
    turn: 'M19.5 12a7.5 7.5 0 1 1-2.3-5.4M19.5 3.5v4h-4',
    back: 'M4.5 12a7.5 7.5 0 1 0 2.3-5.4M4.5 3.5v4h4',
    copy: 'M10.5 8.5h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2ZM15.5 5.5V5A1.5 1.5 0 0 0 14 3.5H5A1.5 1.5 0 0 0 3.5 5v9A1.5 1.5 0 0 0 5 15.5h.5',
    ruler: 'M3 15.5 15.5 3 21 8.5 8.5 21ZM7 11.5l2 2M10 8.5l3 3M13 5.5l2 2',
    number: 'M9.5 8 12.5 5.5V19',
    odd: 'M5 6 13 4l6 6-2 9-10 1ZM5 4.4a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2ZM13 2.4a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2ZM19 8.4a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2Z'
  };
  const icon = name => s('svg', { class: 'np-icon', viewBox: '0 0 24 24', 'aria-hidden': 'true', dataset: { icon: name } }, s('path', { d: ICONS[name] }));

  /**
   * A key. look: 'go' the one solid green key of a screen, 'pale' the same act said again elsewhere, 'white' on the page's ground,
   * 'quiet' words alone; none: tinted, on a card. big: 56 high, the main key on a phone. A key with an icon and no words needs `label`.
   */
  function key(words, press, { look, icon: sign, label, big, on, shut, hook } = {}) {
    return h('button.np-key', { type: 'button', 'aria-label': label, 'aria-pressed': on == null ? null : String(!!on), 'data-look': look, 'data-big': !!big,
      'data-bare': !words, disabled: !!shut, dataset: hook ? { hook } : {}, onclick: press }, sign ? icon(sign) : null, units(words));
  }
  /** A window over the page: its name over one gray line, and one way out, the cross at the right. own: its title is a name the grower typed. */
  function sheet(title, { id, note, shut, close, hook, own }, ...body) {
    const cross = key('', close, { icon: 'close', look: 'white', label: 'Close' });
    if (shut) cross.id = shut;
    return h('dialog.np.np-dialog', { id, 'aria-label': title, dataset: hook ? { hook } : {}, oncancel: e => {
      e.preventDefault();
      close();
    } }, h('header', h('div', h('h2', { 'data-own': own }, units(title)), note), cross), body);
  }
  /** A choice of view: its sides lie in one tray, the chosen one in white. sides: [[value, words], …] */
  function segment(name, sides, chosen, choose) {
    return h('div.np-seg', { role: 'group', 'aria-label': name }, sides.map(([value, words]) =>
      h('button', { type: 'button', 'aria-pressed': String(value === chosen), onclick: () => choose(value) }, units(words))));
  }
  const NEAR = 5.5;   // the fewest jobs that make the tallest hill, so that a week of one job a day stays low ground
  /**
   * The ground behind the days: one ridge from the first day to the last, as high over each as that day is busy. counts: how much each day
   * holds. rise: how far the busiest stands over a day with nothing; foot: how high that day's own ground is; shift: what keeps two
   * ridges apart. Gives the path, 100 wide a day and 92 high.
   */
  function ridge(counts, rise, foot, shift) {
    const last = counts.length - 1, most = Math.max(NEAR, ...counts);
    const at = i => [i * 100 + 50 + shift, 92 - foot - 4 * Math.sin(i * 1.9 + shift) - rise * Math.sqrt(counts[Math.min(last, Math.max(0, i))] / most)].map(n => Math.round(n * 10) / 10);
    let d = `M${at(-1)}`;
    for (let i = 0; i <= last + 1; i++) {
      const [x0, y0] = at(i - 1), [x1, y1] = at(i), mid = (x0 + x1) / 2;
      d += `C${mid} ${y0} ${mid} ${y1} ${x1} ${y1}`;
    }
    return `${d}V92H-50z`;
  }
  /**
   * The days of a week, a key each. days: [{ day, name, date, held, brief, busy, pics, late, none, now, on, said, press, id, data }].
   * held: what the day holds, [[figure, words], …]; brief: the same in a word or two, for a key too narrow for it; busy: how much that is, for the
   * ground behind; pics: tiles of its crops. The day on screen is green; with the whole week on screen that is today. A phone has the day
   * and its number alone, and says the rest to a reader (said).
   */
  function week(id, days) {
    const small = onPhone(), counts = days.map(x => x.busy || 0), far = small ? '' : ridge(counts, 50, 14, 22), near = small ? '' : ridge(counts, 34, 7, -6);
    const land = i => s('svg', { viewBox: `${i * 100} 0 100 92`, preserveAspectRatio: 'none', 'aria-hidden': 'true' }, s('path', { d: far }), s('path', { d: near }));
    const inside = (x, i) => (small ? [h('span', x.name.slice(0, 3)), h('b', String(x.date))]
      : [land(i), h('span', h('b', String(x.date)), h('em', x.name.slice(0, 3), h('i', x.name.slice(3)))), x.pics && x.pics.length ? h('span.np-stack', x.pics) : null,
        h('small', h('span', x.held.map(([n, words], k) => [k ? ', ' : '', h('b', num(n)), ` ${words}`]), x.held.length ? null : x.brief), h('span', x.brief))]);
    return h('div.np-week', { id, role: 'group', 'aria-label': 'Days of the week' }, days.map((x, i) =>
      h('button', { type: 'button', id: x.id, 'aria-pressed': String(!!x.on), 'data-lit': !!x.on || (!!x.now && !days.some(y => y.on)), 'aria-current': x.now ? 'date' : null, 'aria-label': x.said, title: x.said, 'data-none': !!x.none, 'data-late': !!x.late, dataset: { day: x.day, ...x.data }, onclick: x.press }, inside(x, i))));
  }
  /**
   * Minus and plus round a figure. by(-1) or by(1) is what a press does. least, most: a side that can go no further is shut.
   * typed: { id, set }: the figure can be typed as well, and set(n) is told the number, or null where none was typed. A value of null reads
   * "mixed", for things that are not all of one size, and has nothing to step from unless `open` says so.
   */
  function stepper(name, value, unit, by, { least, most, typed, open } = {}) {
    const side = (way, sign, words, shut) => key('', () => by(way), { icon: sign, label: `${words}: ${name}`, shut });
    return h('div.np-step', { role: 'group', 'aria-label': name }, side(-1, 'minus', 'Less', value == null ? !open : least != null && value <= least),
      typed ? figure(name, value, unit, typed) : h('output', h('b', String(value)), unit ? h('small', unit) : null), side(1, 'plus', 'More', value == null ? !open : most != null && value >= most));
  }
  /** A figure that is typed: as wide as what stands in it, its unit beside it. hint: what an empty one reads. */
  function figure(name, value, unit, { id, set, hint = 'mixed' }) {
    const fit = el => el.style.setProperty('--np-chars', String(Math.max(1, (el.value || el.placeholder).length)));
    const input = h('input', { type: 'number', id, step: 'any', inputmode: 'decimal', value: value == null ? '' : String(value), placeholder: hint, 'aria-label': unit ? `${name}, ${unit}` : name, oninput: () => fit(input),
      onfocus: () => input.select(), onchange: () => set(input.value === '' || input.validity.badInput ? null : +input.value) });
    fit(input);
    return h('label.np-figure', input, unit ? h('small', unit) : null);
  }
  /** On or off for one thing, said beside it: the words are its name for a reader. Where it stands is `aria-checked`, set by the page. */
  const toggle = (name, press, on) => h('button.np-toggle', { type: 'button', role: 'switch', 'aria-label': name, 'aria-checked': String(!!on), onclick: press });
  /** A card: its name and one gray line, what it holds, and a foot that says what to do beside its key. wide: how many of the page's 12 columns. */
  function card({ title, note, wide = 4, body = [], foot } = {}) {
    return h('section.np-card', { 'aria-label': title, style: { '--np-wide': wide } },
      title ? h('header', h('h3', title), note ? h('span', note) : null) : null, body,
      foot ? h('footer', h('p', h('b', foot.lead), foot.note ? h('small', foot.note) : null), foot.keys || null) : null);
  }
  /** A crop's photo, square with a small corner, 40 or 48. thumb: what LRFThumbs.el takes, so a crop with no photo keeps its letter. */
  function tile(thumb, big) {
    return h('span.np-tile', root.LRFThumbs.el({ ...thumb, size: big ? 48 : 40 }));
  }
  /** The head of a page: its title, its pages as tabs, then its keys. tabs: [[view, words], …]; the page on screen is marked. `name` says the tabs' group where the title is not words alone. */
  function head(title, { tabs = [], view, open, keys, name } = {}) {
    return h('header.np-head', h('h1', title),
      tabs.length > 1 ? h('nav', { 'aria-label': name || title }, tabs.map(([id, words]) =>
        h('button', { type: 'button', 'aria-current': id === view ? 'page' : null, dataset: { page: id }, onclick: () => open(id) }, words))) : null,
      keys ? h('div.np-keys', keys) : null);
  }
  /**
   * The pages of the word a page stands under, as tabs for its head: [[view, words], …], a page switched off left out. The page's own tab in
   * index.html says data-own-head, and while it is on screen the bar leaves these to its head (js/main.js), so they are never said twice.
   */
  const pagesOf = view => pagesUnder(wordOf(view));
  /** The pages of the whole farm, one each, that stand under Houses and under Field (js/waterview.js, wordsNow), after the pages of the word itself. */
  const SHARED = ['water', 'equipment'];
  /** The word a page is open under. */
  const wordOf = view => (SHARED.includes(view) ? root.LRFWaterView.wordNow() : document.querySelector(`.np-words [data-view-btn="${view}"]`).closest('.np-word').dataset.word);
  /** The pages of a word that are switched on: [[view, words], …]. */
  function pagesUnder(word) {
    const both = root.LRFWaterView.wordsNow().includes(word) ? SHARED : [], own = [...document.querySelectorAll(`.np-words [data-word="${word}"] [data-view-btn]`)].filter(tab => !SHARED.includes(tab.dataset.viewBtn));
    const all = [...own.filter(tab => !('last' in tab.dataset)), ...both.map(view => document.querySelector(`.np-words [data-view-btn="${view}"]`)), ...own.filter(tab => 'last' in tab.dataset)];
    return all.filter(tab => !tab.hidden).map(tab => [tab.dataset.viewBtn, tab.textContent]);
  }
  /**
   * The head of a page on a phone: the way back if the page was opened from another, its title over one gray line, its keys, and Scout last at
   * the right edge. scout: a key that stands in place of Scout's mark, or null in a window that is closed there.
   */
  function phoneHead(title, { note, back, keys, scout = root.LRFScoutGuide?.markKey() } = {}) {
    return h('header.np-top', back ? key('', back, { icon: 'left', look: 'white', label: 'Back' }) : null, h('h1', units(title), note ? h('small', note) : null), keys || null, scout || null);
  }
  /** The page's own tabs on a phone: words with a line under the one on screen, as on a computer. */
  const phoneTabs = (name, tabs, view, open) => h('nav.np-tabs', { 'aria-label': name }, tabs.map(([v, words]) => h('button', { type: 'button', 'aria-current': v === view ? 'page' : null, onclick: () => open(v) }, words)));
  /** Under the head on a phone: the pages of the place, where it has more than one, in one switch as wide as the page. */
  function phoneSides(view) {
    const sides = pagesOf(view).map(([id, words]) => [id, document.querySelector(`.np-words [data-view-btn="${id}"]`).dataset.phone || words]);
    if (sides.length < 2) return null;
    const el = segment('Pages', sides, view, to => root.LRFSowView.openPage(to));
    el.classList.add('np-sides');
    for (const [i, side] of sides.entries()) el.children[i].dataset.side = side[0];
    return el;
  }
  /**
   * The row of houses, over every page of Houses. rows: { id, name, figure, note, bad }. The figure is a reading; the note says
   * what is coming or what is dry, and `bad` puts it in orange: it needs the grower now.
   */
  function places(rows, at, open) {
    return h('nav.np-places', { 'aria-label': 'Houses and fields' }, rows.map(r =>
      h('button', { type: 'button', 'aria-current': r.id === at ? 'page' : null, onclick: () => open(r.id) }, h('b', r.name),
        r.note ? h('small', { 'data-bad': !!r.bad }, r.note) : null, r.figure ? h('span', r.figure) : null)));
  }

  /**
   * One question's answers in one bar, the chosen word under a white pill. words: [[value, word], …]. choose(value) on a press or when a drag
   * lets go; slide(place), 0 to the last, while the finger is still down. tint: 'growth', 'heat', 'leak', 'range', 'soil' or none. Nothing chosen: no pill.
   * many: each word is on or off by itself. The element's own set(value) moves the pill, and set(list) marks the words where there are many.
   */
  function scale(name, words, { chosen = null, choose, slide, tint, many } = {}) {
    const pill = many ? null : h('i', { 'aria-hidden': 'true' });
    let at = chosen, from = null, moved = false;
    const keys = words.map(([value, word]) => h('button', { type: 'button', dataset: { word: String(value) }, onclick: () => {
      if (!moved) choose(value);
      moved = false;
    } }, word));
    const el = h('div.np-scale', { role: 'group', 'aria-label': name, 'data-tint': tint, 'data-many': !!many }, pill, keys);
    const middle = i => keys[i].offsetLeft + keys[i].offsetWidth / 2;
    const put = (left, width) => Object.assign(pill.style, { transform: `translateX(${left}px)`, width: width + 'px' });
    function lay() {
      const key = pill && keys[words.findIndex(([value]) => value === at)];
      if (!pill) return;
      pill.hidden = !key;
      if (key) put(key.offsetLeft, key.offsetWidth);
    }
    el.set = value => {
      at = value;
      const on = v => (many ? value.includes(v) : v === value);
      words.forEach(([v], i) => keys[i].setAttribute('aria-pressed', String(on(v))));
      lay();
    };
    /** Where along the words a finger stands: 0 on the first, 1 on the second, and between them between. */
    function place(x) {
      let i = 0;
      while (i < keys.length - 2 && x > middle(i + 1)) i++;
      return Math.max(0, Math.min(keys.length - 1, i + (x - middle(i)) / (middle(i + 1) - middle(i))));
    }
    if (!many && words.length > 1) {
      el.addEventListener('pointerdown', e => {
        if (e.button) return;
        from = e.clientX;
        moved = false;
      });
      el.addEventListener('pointermove', e => {
        if (from == null || (!moved && Math.abs(e.clientX - from) < 12)) return;
        if (!moved) {
          moved = true;
          el.setPointerCapture(e.pointerId);
          el.dataset.held = '';
          pill.hidden = false;
        }
        const u = place(e.clientX - el.getBoundingClientRect().left), i = Math.min(keys.length - 2, Math.floor(u)), mix = u - i;
        const mid = middle(i) + (middle(i + 1) - middle(i)) * mix, width = keys[i].offsetWidth + (keys[i + 1].offsetWidth - keys[i].offsetWidth) * mix;
        put(mid - width / 2, width);
        if (slide) slide(u);
      });
      const drop = e => {
        if (from == null) return;
        from = null;
        delete el.dataset.held;
        if (!moved) return;
        if (e.type === 'pointerup') choose(words[Math.round(place(e.clientX - el.getBoundingClientRect().left))][0]);
        else {
          el.set(at);
          const back = words.findIndex(([value]) => value === at);
          if (slide && back >= 0) slide(back);
        }
        // The click that ends a drag is not a second answer.
        setTimeout(() => {
          moved = false;
        });
      };
      el.addEventListener('pointerup', drop);
      el.addEventListener('pointercancel', drop);
    }
    if (pill && root.ResizeObserver) new ResizeObserver(lay).observe(el);
    el.set(many ? chosen || [] : chosen);
    return el;
  }
  /** A photo to press, its words on a white label in its corner. src: a picture's address; at: where it is held when it is cut; count: a number in its corner. */
  function photo(words, src, press, { on, at, count } = {}) {
    return h('button.np-photo', { type: 'button', 'aria-pressed': on == null ? null : String(!!on), onclick: press }, h('img', { src, alt: '', style: at ? { objectPosition: at } : null }), h('b', words), count ? h('i', String(count)) : null);
  }
  /**
   * A job to tick: a ring at the left, its words, and its picture at the right edge. picture: a picture's address; none: a pencil, for a job in
   * the grower's own words. press(on) says how it stands after the press; a ticked row folds to its name.
   */
  function tickRow(title, note, picture, press, on = false) {
    const row = h('button.np-tick', { type: 'button', 'aria-pressed': String(on), onclick: () => {
      on = !on;
      row.setAttribute('aria-pressed', String(on));
      press(on);
    } }, h('i', icon('tick')), h('p', h('b', title), note ? h('small', note) : null), h('span', picture ? h('img', { src: picture, alt: '' }) : icon('pen')));
    return row;
  }
  const REACH = 0.068;   // a touch lights the plants this near it, of a bed's length of 1: about two rows
  /**
   * The beds of a place side by side, as they lie, to touch where something stands. A touch marks the plants there, a slide along the bed a longer stretch,
   * and a touch on a mark takes it off. rows: { id, bed, name }; parts: [[value, word], …], from the top of a bed to its foot, the first and the last
   * written over and under the beds. change(marks) hears the grower's marks after each touch, each with the parts it lies in. marks: { id, look, words } with
   * from and to (0 to 1 down the bed), or the parts it lies in; look 'hot' (the grower's), 'note' (something else found there) or 'blue' (what a meter says). one: a single
   * spot, which a new touch moves. A mark given or pressed by its part comes back with whole: true, since nobody measured where in it. liesIn(from, to) names the parts a
   * stretch lies in; without it, every part it touches.
   */
  function beds(rows, parts, change, marks = [], { one = false, liesIn } = {}) {
    const n = parts.length;
    const partOf = y => Math.min(n - 1, Math.max(0, Math.floor(y * n)));
    const middleOf = part => (parts.findIndex(([value]) => value === part) + 0.5) / n;
    const placed = m => (m.from === undefined ? { ...m, whole: true, from: middleOf(m.parts[0]) - 0.2 / n, to: middleOf(m.parts.at(-1)) + 0.2 / n } : { ...m });
    const top = m => Math.min(m.from, m.to), foot = m => Math.max(m.from, m.to);
    const covers = (m, i) => (liesIn ? liesIn(top(m), foot(m)).includes(parts[i][0]) : partOf(top(m)) <= i && i <= partOf(foot(m)));
    let list = marks.map(placed), held = null, upAt = -Infinity;
    const mine = id => list.filter(m => m.look === 'hot' && (id === undefined || m.id === id));
    const said = () => change(mine().map(({ parts: _, ...m }) => ({ ...m, parts: parts.filter((_, i) => covers(m, i)).map(([value]) => value) })));

    const all = rows.map(row => {
      // The keyboard and a screen reader press a part; a finger touches the ground under them.
      const keys = parts.map(([part, word], i) => h('button', { type: 'button', dataset: { bed: row.id, spot: part }, 'aria-label': `Bed ${row.bed}, ${word.toLowerCase()}`, onclick: e => {
        if (e.timeStamp - upAt < 500) return;
        const had = mine(row.id).filter(m => covers(m, i));
        if (one) list = list.filter(m => m.look !== 'hot');
        else list = list.filter(m => !had.includes(m));
        if (!had.length) list.push(placed({ id: row.id, parts: [part], look: 'hot' }));
        draw();
        said();
      } }));
      const plants = h('div.np-bed-plants'), ground = h('div.np-bed-ground', plants, keys);
      const bed = { row, keys, plants, ground, el: h('div.np-bed', h('header', h('b', row.bed), h('span', row.name), row.note ? h('small', row.note) : null), ground) };
      ground.addEventListener('pointerdown', e => press(bed, e));
      ground.addEventListener('pointermove', e => slide(bed, e));
      ground.addEventListener('pointerup', e => release(bed, e));
      ground.addEventListener('pointercancel', () => {   // the touch became a roll sideways through the beds
        if (!held) return;
        list = held.before;
        held = null;
        draw();
        said();
      });
      return bed;
    });
    const el = h('div.np-beds', { style: `--np-beds:${rows.length}` }, h('small', parts[0][1]), all.map(b => b.el), h('small', parts[n - 1][1]));

    const heightAt = (bed, e) => {
      const box = bed.ground.getBoundingClientRect();
      return Math.min(0.999, Math.max(0, (e.clientY - box.top) / box.height));
    };
    function press(bed, e) {
      if (e.button) return;
      const y = heightAt(bed, e), before = list;
      const old = mine(bed.row.id).find(m => y >= top(m) - REACH && y <= foot(m) + REACH);
      held = { before, old, mark: old ? { ...old, whole: false, from: Math.abs(y - old.from) < Math.abs(y - old.to) ? old.to : old.from, to: y } : { id: bed.row.id, look: 'hot', from: y, to: y }, start: y, moved: false };
      if (!old) {
        list = [...list.filter(m => !one || m.look !== 'hot'), held.mark];
        draw();
        said();
      }
      bed.ground.setPointerCapture(e.pointerId);
    }
    function slide(bed, e) {
      if (!held) return;
      const y = heightAt(bed, e);
      if (!held.moved && Math.abs(y - held.start) < 0.03) return;
      held.moved = true;
      held.mark.to = y;
      if (one) held.mark.from = y;
      list = [...list.filter(m => m !== held.old && m !== held.mark), held.mark];
      draw();
      said();
    }
    function release(bed, e) {
      if (!held) return;
      upAt = e.timeStamp;
      if (held.old && !held.moved) list = list.filter(m => m !== held.old);
      // Stretches that ran into each other are one.
      const near = mine(bed.row.id).filter(m => m !== held.mark && list.includes(held.mark) && top(m) <= foot(held.mark) + REACH && foot(m) >= top(held.mark) - REACH);
      if (near.length) {
        const both = [held.mark, ...near];
        list = [...list.filter(m => !both.includes(m)), { ...held.mark, from: Math.min(...both.map(top)), to: Math.max(...both.map(foot)) }];
      }
      held = null;
      draw();
      said();
    }

    function draw() {
      for (const bed of all) {
        const tall = bed.plants.clientHeight, wide = bed.plants.clientWidth > 120;
        const here = list.filter(m => m.id === bed.row.id);
        bed.keys.forEach((key, i) => {
          key.setAttribute('aria-pressed', String(here.some(m => m.look === 'hot' && covers(m, i))));
          key.toggleAttribute('data-blue', here.some(m => m.look === 'blue' && covers(m, i)));
        });
        if (!tall) continue;
        const room = wide ? 47 : 35, count = Math.max(n, Math.floor((tall - 8) / room)), pitch = Math.min(room, tall / count), first = (tall - (count - 1) * pitch) / 2;
        if (bed.tall !== tall) {
          bed.tall = tall;
          bed.dots = Array.from({ length: count * 2 }, (_, i) => h('i', { style: `left:${i % 2 ? 70 : 30}%;top:${first + Math.floor(i / 2) * pitch}px` }));
        }
        const under = [], over = [], looks = [];
        for (const m of here) {
          const lit = Array.from({ length: count }, (_, i) => i).filter(i => (first + i * pitch) / tall >= top(m) - REACH && (first + i * pitch) / tall <= foot(m) + REACH);
          if (!lit.length) lit.push(Math.min(count - 1, Math.max(0, Math.round(((m.from + m.to) / 2 * tall - first) / pitch))));   // a short bed has fewer rows than places to touch
          const y = first + (lit[0] - 0.5) * pitch;
          for (const i of lit) looks[i] = m.look === 'hot' || !looks[i] ? m.look : looks[i];
          under.push(h('u', { dataset: { look: m.look }, style: `top:${y}px;height:${lit.length * pitch}px` }));
          if (!m.words) continue;
          const same = over.find(x => x.dataset.at === String(lit[0]));
          if (same) same.append(', ' + m.words.toLowerCase());
          else over.push(h('em', { dataset: { look: m.look, at: lit[0] }, style: y > 40 ? `bottom:${tall - y + 4}px` : 'top:4px' }, m.words));
        }
        bed.dots.forEach((dot, i) => (looks[Math.floor(i / 2)] ? (dot.dataset.look = looks[Math.floor(i / 2)]) : delete dot.dataset.look));
        if (bed.plants.childElementCount && bed.dots[0].parentNode === bed.plants) {
          bed.plants.querySelectorAll('u, em').forEach(x => x.remove());
          bed.plants.prepend(...under);
          bed.plants.append(...over);
        } else bed.plants.replaceChildren(...under, ...bed.dots, ...over);
      }
    }
    if (typeof ResizeObserver === 'function') new ResizeObserver(draw).observe(el);
    draw();
    return el;
  }

  // ── a house's dial ──
  const LOW = 30, HIGH = 110, FROM = 150, SWEEP = 240, MID = 120, RING = 96;   // its scale in °F, and its ring, open at the foot
  const deg = v => `${Math.round(v)}°`;
  const spot = (v, r) => {
    const turn = ((FROM + (SWEEP * (v - LOW)) / (HIGH - LOW)) * Math.PI) / 180;
    return [MID + Math.cos(turn) * r, MID + Math.sin(turn) * r];
  };
  const arc = (a, b, look) => (b > a ? s('path', { d: `M${spot(a, RING)}A${RING},${RING} 0 ${((b - a) * SWEEP) / (HIGH - LOW) > 180 ? 1 : 0} 1 ${spot(b, RING)}`, 'data-look': look }) : null);
  /** Where a house is kept: "held 66° to 80°", or the one end the controller has said. */
  const heldWords = x => (x.heatF !== null && x.openF !== null ? `held ${deg(x.heatF)} to ${deg(x.openF)}` : x.heatF !== null ? `heat from ${deg(x.heatF)}` : x.openF !== null ? `opens at ${deg(x.openF)}` : '');
  /**
   * A house's temperature inside the range it is kept in. x: { name, tempF, heatF, openF }, a figure null where it is not known; with no temperature the ring is
   * drawn without a place on it. ends: each end of the range is named under its own side, and marked on the ring.
   */
  function dial(x, { ends } = {}) {
    const held = v => Math.max(LOW, Math.min(HIGH, v)), read = x.tempF !== null, warm = held(x.heatF ?? LOW), cool = Math.max(warm, held(x.openF ?? HIGH));
    const dot = (v, look) => {
      const [cx, cy] = spot(held(v), RING);
      return s('circle', { cx, cy, r: look ? 6 : 8, 'data-look': look });
    };
    return h('div.np-dial', { role: 'img', 'data-ends': !!ends, 'aria-label': [read ? `${x.name}: ${deg(x.tempF)} inside` : `${x.name}: no reading`, heldWords(x)].filter(Boolean).join(', ') },
      s('svg', { viewBox: '0 0 240 200', 'aria-hidden': 'true' }, arc(LOW, warm, 'heat'), arc(warm, cool, 'held'), arc(cool, HIGH, 'cool'), ends && x.heatF !== null ? dot(x.heatF, 'end') : null, ends && x.openF !== null ? dot(x.openF, 'end') : null, read ? dot(x.tempF) : null),
      h('p.np-dial-now', h('b', read ? deg(x.tempF) : '–'), h('span', read ? 'inside now' : 'no reading')),
      ends ? h('p.np-dial-ends', h('span', x.heatF === null ? '' : `Heat under ${deg(x.heatF)}`), h('span', x.openF === null ? '' : `Cooled over ${deg(x.openF)}`)) : heldWords(x) ? h('p.np-dial-held', heldWords(x)) : null);
  }
  Object.assign(dial, { LOW, HIGH, heldWords });

  /** The bar's own signs, put into the page as it opens: index.html names the sign, and it is drawn here once. */
  for (const el of document.querySelectorAll('[data-sign]')) el.prepend(icon(el.dataset.sign));

  /**
   * A house's picture, for a phone's lines and cards: its shape end on, with a crop standing in it. Two houses of one shape are told apart by
   * the color of the fruit. shape: 'arch' or 'glass'.
   */
  function housePic(shape, fruit) {
    const p = (d, name) => s('path', { d, class: `np-house-${name}` }), glass = shape === 'glass';
    const roof = glass ? 'M4 37V17L26 3L48 17V37Z' : 'M4 37V22C4 11 14 5 26 3C38 5 48 11 48 22V37Z';
    const leaves = side => s('g', { transform: side < 0 ? null : 'translate(52 0) scale(-1 1)' }, p('M6 35V24q2-3 4 0q2-3 4 0V35Z', 'leaf'), ...[[8, 26.5], [12, 29], [8, 31.5]].map(([x, y]) => s('circle', { cx: x, cy: y, r: 1.5, class: 'np-house-fruit' })));
    return s('svg', { class: 'np-house-pic', viewBox: '0 0 52 42', 'aria-hidden': 'true', dataset: { fruit: fruit || (glass ? 'mixed' : 'red') } },
      p(roof, 'skin'), leaves(-1), leaves(1), p(glass ? 'M4 17H48M15 37V10M37 37V10M26 3V17M4 27H48' : 'M7 15C15 11 37 11 45 15M15 37V7M37 37V7M4 24H48', 'rib'),
      p('M4 33.5H18V37H4ZM34 33.5H48V37H34Z', 'base'), p('M19 37V22H33V37ZM26 22V37', 'door'), p(roof, 'edge'));
  }
  /** The picture for a house by its name: glass where the name says so, and House A, B and C (or 1, 2 and 3) each with its own fruit. */
  function houseOf(name) {
    if (/glass/i.test(name)) return housePic('glass');
    const at = parseInt((/\bhouse ([a-z]|\d)\b/i.exec(name) || [])[1], 36);
    return housePic('arch', ['red', 'gold', 'plum'][(at - (at > 9 ? 10 : 1)) % 3]);
  }
  /**
   * A tray's picture, for a line on a phone: its rim, and cells in the color of what is sown. parts, from its first row down: { color, share } of
   * the tray, and the rest is bare. It has fewer cells than the tray, so that each is still seen at this size.
   */
  const TRAY = { cols: 6, rows: 9 };
  function trayPic(parts) {
    const svg = s('svg', { class: 'np-tray-pic', viewBox: '0 0 36 48', width: 36, height: 48, 'aria-hidden': 'true' }, s('rect', { class: 'np-tray-rim', width: 36, height: 48, rx: 5 }));
    let upTo = 0, at = 0;
    const ends = parts.map(x => (upTo += x.share) * TRAY.rows);
    for (let r = 0; r < TRAY.rows; r++) {
      while (at < parts.length && r + 0.5 > ends[at]) at++;
      const row = s('g', { class: at < parts.length ? null : 'np-tray-none' });
      if (at < parts.length) row.style.fill = parts[at].color;
      for (let c = 0; c < TRAY.cols; c++) row.append(s('rect', { x: 3.5 + c * 5, y: 3.5 + r * 4.6, width: 4, height: 3.7, rx: 1 }));
      svg.append(row);
    }
    return svg;
  }
  const onPhone = () => document.body.classList.contains('phone');
  root.LRFParts = { onPhone, houseOf, trayPic, icon, key, segment, sheet, week, stepper, figure, toggle, card, tile, head, SHARED, wordOf, pagesUnder, pagesOf, phoneHead, phoneSides, phoneTabs, places, scale, photo, tickRow, beds, dial };
})(window);

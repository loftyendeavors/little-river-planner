/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The shared parts (#1302): what every page of the new look is made from. Their sizes and colors are in css/parts.css, and DESIGN.md
 * says when each is used. A new page puts the class "np" on its own root and builds from these; it draws no key, card or head of its own.
 * Each function gives back an element. A press is a function; a page that has none to give leaves the key out.
 */
(function (root) {
  'use strict';
  const { h, s } = root.LRFUI;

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
    tick: 'm5 12.5 4.5 4.5L19 7.5',
    plus: 'M12 5v14M5 12h14',
    tray: 'M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM5 9h14M5 15h14M12 3v18',
    minus: 'M5 12h14',
    rub: 'M21 5H9l-7 7 7 7h12ZM12 9l6 6M18 9l-6 6',
    today: 'M7 5h10a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3ZM8 3v4M16 3v4M8.5 13.5l2.5 2.5 4.5-5',
    map: 'M9 4 3.5 6.2v13.6L9 17.6l6 2.4 5.5-2.2V4.2L15 6.4 9 4ZM9 4v13.6M15 6.4V20',
    houses: 'M3.5 20v-9a8.5 7 0 0 1 17 0v9ZM12 4v16M3.5 12h17',
    harvest: 'M4 10h16l-1.6 9a1.5 1.5 0 0 1-1.5 1.2H7.1A1.5 1.5 0 0 1 5.6 19L4 10ZM7.5 10a4.5 5.5 0 0 1 9 0',
    more: 'M5 12h.01M12 12h.01M19 12h.01',
    ends: 'M10 6h10M10 12h10M10 18h10M4 6l1 1 2-2M4.5 12h1.5M4.5 18h1.5',
    packet: 'M5 8 7 4h10l2 4v10a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2ZM5 8h14M12 17v-5M12 14c2 0 3-1 3-2.5M12 13c-2 0-3-1-3-2.5',
    save: 'M4 20V10l3-5h10l3 5v10ZM9 20v-6h6v6M9 10h6',
    drop: 'M12 3.5c3.5 4.3 5.5 7 5.5 10a5.5 5.5 0 0 1-11 0c0-3 2-5.7 5.5-10Z',
    tower: 'M12 21V4M8 21h8M12 8c-1.5-2.5-3.5-3-5.5-3 0 2.2 2 4 5.5 3ZM12 8c1.5-2.5 3.5-3 5.5-3 0 2.2-2 4-5.5 3ZM12 14.5c-1.5-2.5-3.5-3-5.5-3 0 2.2 2 4 5.5 3ZM12 14.5c1.5-2.5 3.5-3 5.5-3 0 2.2-2 4-5.5 3Z',
    crate: 'M4 8h16v12H4ZM4 12h16M4 16h16M8 8v12M16 8v12',
    clock: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17ZM12 7v5l3.5 2',
    file: 'M6 3h8l4.5 4.5V21H6ZM14 3v4.5h4.5M12 11v6M9.5 14.5 12 17l2.5-2.5',
    photo: 'M4 8h3.5L9 5.5h6L16.5 8H20v11H4ZM12 9.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z',
    spark: 'M12 4c.8 5 2.5 7 8 8-5.5 1-7.2 3-8 8-.8-5-2.5-7-8-8 5.5-1 7.2-3 8-8Z',
    day: 'M6.5 5h11a3 3 0 0 1 3 3v9.5a3 3 0 0 1-3 3h-11a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3ZM3.5 10h17M8 3v4M16 3v4'
  };
  const icon = name => s('svg', { class: 'np-icon', viewBox: '0 0 24 24', 'aria-hidden': 'true', dataset: { icon: name } }, s('path', { d: ICONS[name] }));

  /**
   * A key. look: 'go' the one solid green key of a screen, 'pale' the same act said again elsewhere, 'white' on the page's ground,
   * 'quiet' words alone; none: tinted, on a card. big: 56 high, the main key on a phone. A key with an icon and no words needs `label`.
   */
  function key(words, press, { look, icon: sign, label, big, on, shut } = {}) {
    return h('button.np-key', { type: 'button', 'aria-label': label, 'aria-pressed': on == null ? null : String(!!on), 'data-look': look, 'data-big': !!big,
      'data-bare': !words, disabled: !!shut, onclick: press }, sign ? icon(sign) : null, words);
  }
  /** A choice of view: its sides lie in one tray, the chosen one in white. sides: [[value, words], …] */
  function segment(name, sides, chosen, choose) {
    return h('div.np-seg', { role: 'group', 'aria-label': name }, sides.map(([value, words]) =>
      h('button', { type: 'button', 'aria-pressed': String(value === chosen), onclick: () => choose(value) }, words)));
  }
  /** Minus and plus round a figure. by(-1) or by(1) is what a press does. least, most: a side that can go no further is shut. */
  function stepper(name, value, unit, by, { least, most } = {}) {
    const side = (way, sign, words, shut) => key('', () => by(way), { icon: sign, label: `${words}: ${name}`, shut });
    return h('div.np-step', { role: 'group', 'aria-label': name }, side(-1, 'minus', 'Less', least != null && value <= least),
      h('output', h('b', String(value)), unit ? h('small', unit) : null), side(1, 'plus', 'More', most != null && value >= most));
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
  function pagesOf(view) {
    const word = document.querySelector(`.np-words [data-view-btn="${view}"]`).closest('.np-word');
    return [...word.querySelectorAll('[data-view-btn]')].filter(tab => !tab.hidden).map(tab => [tab.dataset.viewBtn, tab.textContent]);
  }
  /** The head of a page on a phone: the way back if the page was opened from another, its title over one gray line, its keys at the right edge. */
  function phoneHead(title, { note, back, keys } = {}) {
    return h('header.np-top', back ? key('', back, { icon: 'left', look: 'white', label: 'Back' }) : null, h('h1', title, note ? h('small', note) : null), keys || null);
  }
  /**
   * The row of houses, over every page of Houses & Fields. rows: { id, name, figure, note, bad }. The figure is a reading; the note says
   * what is coming or what is dry, and `bad` puts it in orange: it needs the grower now.
   */
  function places(rows, at, open) {
    return h('nav.np-places', { 'aria-label': 'Houses and fields' }, rows.map(r =>
      h('button', { type: 'button', 'aria-current': r.id === at ? 'page' : null, onclick: () => open(r.id) }, h('b', r.name),
        r.note ? h('small', { 'data-bad': !!r.bad }, r.note) : null, r.figure ? h('span', r.figure) : null)));
  }

  /**
   * One question's answers in one bar, the chosen word under a white pill. words: [[value, word], …]. choose(value) on a press or when a drag
   * lets go; slide(place), 0 to the last, while the finger is still down. tint: 'growth', 'heat', 'leak' or none. Nothing chosen: no pill.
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
  /** A photo to press, its words on a white label in its corner. src: a picture's address; at: where it is held when it is cut. */
  function photo(words, src, press, { on, at } = {}) {
    return h('button.np-photo', { type: 'button', 'aria-pressed': on == null ? null : String(!!on), onclick: press }, h('img', { src, alt: '', style: at ? { objectPosition: at } : null }), h('b', words));
  }
  /**
   * The beds of a place, to say where something stands. On a phone each bed is a row that opens its three parts; wider, the beds stand side by side
   * as on the Map and a part is one press. rows: { id, bed, name, note, tile }; parts: [[value, word], …], first to last as they are drawn.
   * press(id, part). marks: [{ id, part, words, look }], look 'hot' (the grower's find) or 'blue' (what a meter says). The element's mark(list) draws them again.
   */
  function beds(rows, parts, press, marks = []) {
    let open = marks.find(m => m.look === 'hot')?.id ?? (rows.length === 1 ? rows[0].id : null);
    const wordOf = part => (parts.find(([value]) => value === part) || [])[1] || '';
    const all = rows.map(row => {
      const said = h('span.np-bed-said'), keys = parts.map(([part, word]) => h('button', { type: 'button', dataset: { bed: row.id, spot: part }, 'aria-label': `Bed ${row.bed}, ${word.toLowerCase()}`, onclick: () => press(row.id, part) }, word));
      const head = h('button.np-bed-head', { type: 'button', dataset: { bedRow: row.id }, onclick: () => {
        open = open === row.id ? null : row.id;
        lay();
      } }, h('b', row.bed), row.tile || null, h('span', row.name, row.note ? h('small', row.note) : null), said);
      return { row, keys, said, head, el: h('div.np-bed', head, h('div.np-bed-parts', keys)) };
    });
    const el = h('div.np-beds', all.map(b => b.el));
    function lay() {
      for (const b of all) {
        const mine = marks.filter(m => m.id === b.row.id);
        b.el.dataset.open = String(open === b.row.id);
        b.head.setAttribute('aria-expanded', String(open === b.row.id));
        b.said.replaceChildren(...mine.map(m => h('em', { 'data-look': m.look }, m.words ? `${m.words}, ${wordOf(m.part).toLowerCase()}` : wordOf(m.part))));
        b.keys.forEach((key, i) => {
          const here = mine.filter(m => m.part === parts[i][0]);
          key.setAttribute('aria-pressed', String(here.some(m => m.look === 'hot')));
          key.toggleAttribute('data-blue', here.some(m => m.look === 'blue'));
        });
      }
    }
    el.mark = list => {
      marks = list;
      lay();
    };
    lay();
    return el;
  }

  /** The bar's own signs, put into the page as it opens: index.html names the sign, and it is drawn here once. */
  for (const el of document.querySelectorAll('[data-sign]')) el.prepend(icon(el.dataset.sign));

  root.LRFParts = { icon, key, segment, stepper, toggle, card, tile, head, pagesOf, phoneHead, places, scale, photo, beds };
})(window);

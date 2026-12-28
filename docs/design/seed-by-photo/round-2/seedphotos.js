/* Count seed by photo: the wall of seed bins, each filled in by its own photo. The drawing: docs/design/seed-by-photo/. */
(function (root) {
  'use strict';
  const { $, h, s, clear, num } = root.LRFUI, Parts = root.LRFParts, C = root.LRFSeedCount;
  const wide = root.matchMedia('(min-width: 1000px)'), page = () => $('countPage'), pic = n => `sp/${n}.webp`;
  const LEVELS = [1, 0.75, 0.5, 0.25, 0], SAID = { 1: 'Full', 0.75: 'Three quarters', 0.5: 'Half', 0.25: 'A quarter', 0: 'None' };
  const WALL = [['Winter squash', 0], ['Summer squash', 4], ['Arugula', 3], ['Spicy greens', 2], ['Strawflower', 0], ['Alyssum', 1], ['Lisianthus', 0], ['Kohlrabi', 1], ['Collards', 0], ['Parsley', 0], ['Strawberry', 0], ['Kale', 0], ['Basil', 3], ['Marigold, field', 0], ['Onions', 3], ['Sorrel', 1], ['Turnips', 3], ['Dill', 1], ['Lettuce, pellets', 5], ['Lettuce', 4], ['Pickling cukes', 5], ['Slicing cukes', 6], ['Cherry tomatoes', 4], ['Sweet peppers', 2, 1], ['Big tomatoes', 7, 1], ['Choi', 3], ['Napa cabbage', 1], ['Grape tomatoes', 2], ['Sunflowers', 6], ['Snapdragons', 2], ['Winter radish', 2], ['Cabbage', 2], ['Hot peppers', 8], ['Yarrow', 2], ['Zinnia', 2], ['Marigold', 1]];
  const PACKETS = [['Mocha', 100, 1, 'Lot 116529', 99, 'mocha'], ['Marmango', 15, 1, 'Lot 110790', 98, 'marmango', 'new'], ['Black Angel', 50, 0.75, 'Lot 108246', 86, 'blackangel'], ['Mocha', 50, 0.5, 'Lot 116529', 99, 'mocha'], ['Kardinata', 100, 0.5, 'Batch 65785', 97, 'kardinata'], ['Kardinata', 25, 0.25, 'Batch 53616', 96, 'kardinata'], ['', 0, 0.25, '', 0, '', 'ask']].map(([name, size, level, lot, germ, img, kind], i) => ({ i, name, size, level, lot, germ, img, kind }));
  const ui = { page: 'wall', at: 4, settled: 0 };
  const about = p => { const n = Math.round(p.size * p.level); return p.level === 1 || !n ? num(n) : `About ${num(n)}`; };
  const go = to => () => { Object.assign(ui, to); draw(); };
  const total = () => WALL.reduce((n, b) => n + b[1], 0), shot = () => WALL.filter(b => b[1]).length;

  /** A bin from the front: its packets stand up out of it. Green once its photo is read. */
  function bin([name, n, asks], i) {
    const slips = Array.from({ length: Math.min(n, 7) }, (_, k) => { const m = Math.min(n, 7), w = 30, x = 50 + (k - (m - 1) / 2) * Math.min(9, 44 / Math.max(m, 1)) - w / 2, up = [0, 5, 2, 7, 1, 4, 6][(k + i) % 7]; const y = 4 + up, t = (k + i) % 2 ? 2.4 : -2.4, kind = (k * 5 + i * 3) % 7;
      return s('g', { transform: `rotate(${t} ${x + w / 2} 60)` }, s('rect', { x, y, width: w, height: 56, rx: 0.8, class: 'slip', 'data-kind': kind === 3 ? 'brown' : '' }), kind === 3 ? null : [s('rect', { x, y, width: w, height: 4, class: kind % 3 ? 'top' : 'top leaf' }), s('rect', { x: x + 4, y: y + 9, width: 15, height: 2.6, class: 'word' }), s('rect', { x: x + 4, y: y + 14.5, width: 10, height: 1.5, class: 'word soft' })]); });
    return h('button.np-sw-bin', { type: 'button', dataset: { full: n ? '1' : '', asks: asks && !(ui.settled > (name === 'Big tomatoes' ? 0 : 1)) ? '1' : '' }, 'aria-label': `${name}, ${n} packets`, 'aria-pressed': String(wide.matches && name === 'Big tomatoes'), onclick: go({ page: 'bin' }) },
      s('svg', { viewBox: '0 0 100 74', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, s('path', { class: 'back', d: 'M5 3h90v50H5Z' }), slips, s('path', { class: 'side', d: 'M0 3h5v34l-3 4H0ZM100 3h-5v34l3 4h2Z' }), s('path', { class: 'front', d: 'M0 36h100l-4 34a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4Z' })),
      h('b', name), h('i', n ? String(n) : ''));
  }
  /** A phone has no room for the whole wall: what asks comes first, and empty bins are one line. */
  const wall = () => (wide.matches ? h('div.np-sw-wall', { role: 'group', 'aria-label': 'The seed wall' }, WALL.map(bin))
    : [h('div.np-sw-wall', { role: 'group', 'aria-label': 'The seed wall' }, WALL.filter(b => b[1]).sort((a, b) => (b[2] || 0) - (a[2] || 0)).map(bin)), h('p.np-sw-rest', `${WALL.filter(b => !b[1]).length} bins are empty.`)]);
  /** The bin's own photo. What each packet holds stands on the packet; one is picked by pressing it. */
  function photo(tags = true) {
    return h('div.np-sw-photo', h('img', { src: pic('bin'), alt: '' }), tags ? PACKETS.map(p => {
      const [x, y, w, t] = root.__pos[p.i];
      return h('button', { type: 'button', 'aria-pressed': String(ui.at === p.i), 'aria-label': p.name || 'Not read', dataset: { kind: p.kind || '' }, style: { left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${t * 100}%` }, onclick: go({ at: p.i, page: p.kind === 'ask' ? 'ask' : ui.page }) },
        h('span', p.kind === 'ask' ? 'Which one?' : [C.packet(p.level, 22), num(Math.round(p.size * p.level))]), p.kind === 'new' ? h('em', 'New') : null);
    }) : null);
  }
  function picked() {
    const p = PACKETS[ui.at];
    return h('section.np-sw-card', h('div.np-sw-line', h('img', { src: pic(p.img), alt: '' }), h('div', h('h3', p.name), h('small', wide.matches ? `Packet of ${num(p.size)}. ${p.lot}, ${p.germ}%` : `${p.lot}, ${p.germ}%`)), h('strong', about(p))),
      h('div.np-sw-levels', { role: 'group', 'aria-label': 'What is left' }, LEVELS.map(f => h('button', { type: 'button', 'aria-label': SAID[f], 'aria-pressed': String(f === p.level), onclick: () => { p.level = f; draw(); } }, C.packet(f, 40), h('span', num(Math.round(p.size * f)))))));
  }
  const settleKey = () => (ui.settled < 2 ? Parts.key(`Settle ${2 - ui.settled}`, go({ page: ui.settled ? 'gone' : 'ask' }), { look: 'go', big: !wide.matches }) : Parts.key(`Save ${total()} packets`, go({ page: 'saved' }), { look: 'go', big: !wide.matches }));
  const foot = (...keys) => h('div.np-sw-foot', keys);
  const said = () => `${shot()} bins, ${total()} packets`;
  function choice(img, name, note, press) { return h('button.np-sw-choice', { type: 'button', onclick: press }, img ? h('img', { src: pic(img), alt: '' }) : null, h('span', h('b', name), note ? h('small', note) : null)); }

  const pages = {
    lay: () => [Parts.phoneHead('Lay out a bin', { back: go({ page: 'wall' }) }), h('div.np-sw-body', photo(false), h('ol.np-sw-steps', h('li', h('b', 'Put each packet under a card'), h('small', 'The one for how full it is')), h('li', h('b', 'One photo from a foot above'), h('small', 'Glasses or phone')), h('li', h('b', 'Next bin'), h('small', 'Add all the photos at the end')))), foot(Parts.key('Print the cards', () => {}, { look: 'white', big: true }), Parts.key('Add photos', go({ page: 'wall' }), { look: 'go', big: true }))],
    wall: () => [Parts.phoneHead('Seed wall', { note: said(), back: () => {} }), h('div.np-sw-body', wall()), foot(Parts.key('Add photos', go({ page: 'lay' }), { look: 'white', big: true, icon: 'photo' }), settleKey())],
    bin: () => [Parts.phoneHead('Big tomatoes', { note: '7 packets, 1 new', back: go({ page: 'wall' }) }), h('div.np-sw-body', photo(), picked()), foot(settleKey())],
    ask: () => [Parts.phoneHead('1 of 2', { note: 'Big tomatoes', back: go({ page: 'wall' }), keys: Parts.key('Later', go({ page: 'wall' }), { look: 'white' }) }), h('div.np-sw-body', h('img.np-sw-cut', { src: pic('cut'), alt: 'The packet, cut from the photo' }), h('h2', 'Which tomato is this?'), h('div.np-sw-tiles', [['blackangel', 'Black Angel'], ['mocha', 'Mocha'], ['marmango', 'Marmango'], ['kardinata', 'Kardinata']].map(([img, n]) => h('button', { type: 'button', onclick: go({ settled: 1, page: 'gone' }) }, h('img', { src: pic(img), alt: '' }), h('b', n)))), h('div.np-sw-foot', Parts.key('Another', () => {}, { look: 'white', big: true }), Parts.key('Leave it out', () => {}, { look: 'white', big: true })))],
    gone: () => [Parts.phoneHead('2 of 2', { note: 'Sweet peppers', back: go({ page: 'wall' }), keys: Parts.key('Later', go({ page: 'wall' }), { look: 'white' }) }), h('div.np-sw-body', h('img.np-sw-cut', { src: pic('cornito'), alt: '', 'data-low': '1' }), h('h2', 'No Cornito Rosso in the bin'), h('p', '50 seeds are on your list, from 2026.'), h('div.np-sw-choices', choice('', 'None left', '', go({ settled: 2, page: 'wall' })), choice('', 'I still have it', 'Stays as it is', go({ settled: 2, page: 'wall' })))), null],
    saved: () => [Parts.phoneHead('Seed is counted', { note: said(), back: go({ page: 'wall' }), keys: Parts.key('Undo', go({ page: 'wall' }), { look: 'white' }) }), h('div.np-sw-body', h('section.np-sw-card', h('h2', '3 varieties are short'), h('div.np-sw-short', [['stoxrose', 'StoX Rose Pink', 'Sown January 18', 60, 96], ['butterfly', 'Madame Butterfly', 'Sown January 18', 100, 128], ['amai', 'Amai', 'Sown February 1', 50, 56]].map(([img, n, d, a, b]) => h('div.np-sw-line', h('img', { src: pic(img), alt: '' }), h('div', h('h3', n), h('small', d), h('div.np-level', { dataset: { kind: 'short' } }, h('i', { style: { width: `${a / b * 100}%` } }))), h('strong', { dataset: { kind: 'short' } }, `${b - a} short`))))), h('p.np-sw-rest', 'All the others have enough.')), foot(Parts.key('Order these 3', () => {}, { look: 'go', big: true }))]
  };
  function desk() {
    return [h('header.np-sw-head', h('h1', 'Seed wall'), h('small', said()), Parts.key('Add photos', () => {}, { look: 'white' }), settleKey(), Parts.key('', close, { icon: 'close', look: 'white', label: 'Close' })), h('div.np-sw-desk', wall(), h('section.np-sw-open', h('header', h('h2', 'Big tomatoes'), h('small', '7 packets, 1 new')), photo(), picked()))];
  }
  function draw() {
    const el = page(); el.dataset.sw = '1'; el.dataset.wide = String(wide.matches); el.dataset.page = ui.page;
    clear(el).append(...(wide.matches ? desk() : pages[ui.page]()).filter(Boolean));
  }
  function close() { page().hidden = true; clear(page()); }
  function open(to = {}) { Object.assign(ui, { page: 'wall', at: 4, settled: 0 }, to); page().hidden = false; page().style.top = wide.matches ? `${Math.round(document.querySelector('header.np-bar').getBoundingClientRect().bottom)}px` : '0'; draw(); }
  root.LRFSeedPhotos = { open, close };
})(window);

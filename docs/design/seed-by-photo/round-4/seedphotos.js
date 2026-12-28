/* Count seed by photo: the wall of seed bins, each filled in by its own photo. The drawing: docs/design/seed-by-photo/. */
(function (root) {
  'use strict';
  const { $, h, s, clear, num } = root.LRFUI, Parts = root.LRFParts, C = root.LRFSeedCount;
  const wide = root.matchMedia('(min-width: 1000px)'), page = () => $('countPage'), pic = n => `sp/${n}.webp`;
  const LEVELS = [1, 0.75, 0.5, 0.25, 0], SAID = { 1: 'Full', 0.75: 'Three quarters', 0.5: 'Half', 0.25: 'A quarter', 0: 'None' };
  const WALL = [['Winter squash', 0], ['Summer squash', 4], ['Arugula', 3], ['Spicy greens', 2], ['Strawflower', 0], ['Alyssum', 1], ['Lisianthus', 0], ['Kohlrabi', 1], ['Collards', 0], ['Parsley', 0], ['Strawberry', 0], ['Kale', 0], ['Basil', 3], ['Marigold, field', 0], ['Onions', 3], ['Sorrel', 1], ['Turnips', 3], ['Dill', 1], ['Lettuce, pellets', 5], ['Lettuce', 4], ['Pickling cukes', 5], ['Slicing cukes', 6], ['Cherry tomatoes', 4], ['Sweet peppers', 2, 1], ['Big tomatoes', 10, 1], ['Choi', 3], ['Napa cabbage', 1], ['Grape tomatoes', 2], ['Sunflowers', 6], ['Snapdragons', 2], ['Winter radish', 2], ['Cabbage', 2], ['Hot peppers', 8], ['Yarrow', 2], ['Zinnia', 2], ['Stock', 1]];
  const PACKETS = [['Mocha', 100, 1, 'Lot 116529', 99, 'mocha'], ['Marmango', 15, 1, 'Lot 110790', 98, 'marmango', 'new'], ['Kardinata', 25, 1, 'Batch 65790', 97, 'kardinata'], ['Black Angel', 50, 0.75, 'Lot 108246', 86, 'blackangel'], ['Mocha', 100, 0.75, 'Lot 112080', 94, 'mocha'], ['Mocha', 50, 0.5, 'Lot 116529', 99, 'mocha'], ['Kardinata', 100, 0.5, 'Batch 65785', 97, 'kardinata'], ['Black Angel', 25, 0.5, 'Lot 108246', 86, 'blackangel'], ['Kardinata', 25, 0.25, 'Batch 53616', 96, 'kardinata'], ['', 0, 0.25, '', 0, '', 'ask']].map(([name, size, level, lot, germ, img, kind], i) => ({ i, name, size, level, lot, germ, img, kind }));
  /** The varieties kept in a bin, by their photos: the packet in front is the one the farm sows most. */
  const SEEN = {'Summer squash': ['squash'], 'Arugula': ['nemesis', 'esmee'], 'Spicy greens': ['spicy'], 'Alyssum': [], 'Kohlrabi': ['kohlrabi'], 'Basil': ['basil', 'doron', 'renee'], 'Onions': ['tropea'], 'Sorrel': [], 'Turnips': ['hakurei'], 'Dill': [], 'Lettuce, pellets': ['salanova', 'cook', 'crispyano', 'cecelia', 'gatsbi'], 'Lettuce': ['gatsbi', 'cecelia', 'codex', 'cook'], 'Pickling cukes': ['deltastar', 'bristol'], 'Slicing cukes': ['katrina', 'snack', 'sweet'], 'Cherry tomatoes': ['sunpeach', 'honeybee', 'sparky', 'deco'], 'Sweet peppers': ['oranos', 'mellow'], 'Big tomatoes': ['kardinata', 'mocha', 'marmango', 'blackangel', 'contessa'], 'Choi': ['nabai'], 'Napa cabbage': ['napa'], 'Grape tomatoes': ['amalfi', 'grapeburst'], 'Sunflowers': ['vincent', 'procut', 'whitelite', 'sunny'], 'Snapdragons': ['potomac', 'butterfly'], 'Winter radish': ['purpleheart'], 'Cabbage': ['caraflex', 'cabrose'], 'Hot peppers': ['aji', 'p069'], 'Yarrow': ['yarrow', 'yarrowred'], 'Zinnia': ['zinnia', 'sahara'], 'Stock': ['stoxrose']};
  const SHORT = { Stock: 36, Snapdragons: 28, 'Grape tomatoes': 6 };
  const ui = { page: 'wall', at: 6, settled: 0 };
  const about = p => { const n = Math.round(p.size * p.level); return p.level === 1 || !n ? num(n) : `About ${num(n)}`; };
  const go = to => () => { Object.assign(ui, to); draw(); };
  const total = () => WALL.reduce((n, b) => n + b[1], 0), shot = () => WALL.filter(b => b[1]).length;

  /** The light and the plastic, once for the page: every bin is painted from these. */
  function paints() {
    const run = (id, stops, to = { x2: 0, y2: 1 }) => s('linearGradient', { id, x1: 0, y1: 0, ...to }, stops.map(([offset, tone, o = 1]) => s('stop', { offset, 'stop-opacity': o, class: tone })));
    return s('svg', { width: 0, height: 0, 'aria-hidden': 'true', class: 'np-sw-paints' }, s('defs',
      run('swBack', [[0, 'b0'], [1, 'b1']]), run('swLeft', [[0, 'b2'], [1, 'b1']], { x2: 1, y2: 0 }), run('swRight', [[0, 'b1'], [1, 'b3']], { x2: 1, y2: 0 }), run('swFront', [[0, 'f0'], [0.55, 'f1'], [1, 'f2']]),
      run('swOffBack', [[0, 'e0'], [1, 'e1']]), run('swOffFront', [[0, 'e2'], [1, 'e3']]),
      run('swPaper', [[0, 'p1'], [0.4, 'p0'], [1, 'p2']], { x2: 1, y2: 0.25 }), run('swKraft', [[0, 'k1'], [0.45, 'k0'], [1, 'k2']], { x2: 1, y2: 0.25 }), run('swShade', [[0, 'dark', 0.5], [1, 'dark', 0]]), run('swFoot', [[0, 'dark', 0], [1, 'dark', 0.42]]), run('swSheen', [[0, 'lite', 0.34], [0.32, 'lite', 0], [0.75, 'dark', 0], [1, 'dark', 0.2]], { x2: 1, y2: 0.18 })));
  }
  /** One packet standing in a bin. Its front is the variety's own photo, so a bin is known before its label is read. */
  function slip(img, x, y, lean, k, kind) {
    const jar = kind === 'jar', kraft = kind === 'kraft', w = jar ? 27 : 36;
    return s('g', { transform: `translate(${x} ${y}) rotate(${lean} ${w / 2} 60)` }, s('g', { class: 'slip', style: { '--k': k } },
      s('rect', { x: 1.6, y: jar ? 9 : 1.4, width: w, height: 90, rx: 1.6, class: 'cast' }),
      jar ? s('rect', { x: 3, y: 0, width: w - 6, height: 11, rx: 2.4, fill: 'url(#swPaper)' }) : null,
      s('rect', { x: 0, y: jar ? 9 : 0, width: w, height: 90, rx: jar ? 4 : 1.4, fill: kraft ? 'url(#swKraft)' : 'url(#swPaper)' }),
      jar ? s('path', { d: 'M3 10.6h21', class: 'fold' }) : null,
      kraft ? s('path', { d: 'M0 .8 5 11h26L36 .8', class: 'fold' }) : null,
      img && !kraft ? s('image', { href: pic(img), x: 0, y: jar ? 17 : 8, width: w, height: 36, preserveAspectRatio: 'xMidYMid slice' }) : null,
      jar || kraft ? null : [s('path', { d: 'M0 1.4A1.4 1.4 0 0 1 1.4 0h33.2A1.4 1.4 0 0 1 36 1.4v1.4H0Z', class: 'top' }), s('rect', { x: 3, y: 4.4, width: 15, height: 1.8, rx: 0.9, class: 'word' }), img ? null : [s('rect', { x: 3, y: 12, width: 24, height: 3, rx: 1.5, class: 'word' }), s('rect', { x: 3, y: 18, width: 16, height: 1.8, rx: 0.9, class: 'word soft' }), s('rect', { x: 3, y: 22, width: 19, height: 1.8, rx: 0.9, class: 'word soft' })]],
      s('rect', { x: 0, y: jar ? 9 : 0, width: w, height: 90, rx: jar ? 4 : 1.4, fill: 'url(#swSheen)' })));
  }
  /** A bin as it hangs on the wall: a dark mouth, its packets fanned in it, a lip in front with a paper label. */
  function face(name, n, i, deep = 0) {
    const jars = name === 'Lettuce, pellets', seen = SEEN[name] || [], m = Math.min(n, 5), step = m > 1 ? Math.min(23, 50 / (m - 1)) : 0, lip = 55 + deep, on = n > 0, w = jars ? 13.5 : 18;
    const slips = Array.from({ length: m }, (_, k) => k).map(k => ({ k, d: k - (m - 1) / 2 })).sort((a, b) => Math.abs(b.d) - Math.abs(a.d) || a.k - b.k)
      .map(({ k, d }, at, all) => slip(seen.length ? seen[(all.length - 1 - at) % seen.length] : '', 60 - w + d * step, 9 + deep * 0.45 + Math.abs(d) * 1.8 + (k * 7 + i * 3) % 4, m === 1 ? (i % 2 ? 3 : -3) : jars ? 0 : d * 4.5 + ((k * 5 + i) % 3 - 1), at, jars ? 'jar' : m > 2 && at === 1 && i % 3 === 0 ? 'kraft' : ''));
    return s('svg', { viewBox: `0 0 120 ${112 + deep}`, 'aria-hidden': 'true' },
      s('path', { d: `M5 0h110l5 ${lip}-9 40H9L0 ${lip}Z`, fill: on ? 'url(#swFront)' : 'url(#swOffFront)' }),
      s('path', { d: `M14 4h92v${lip + 1}H14Z`, fill: on ? 'url(#swBack)' : 'url(#swOffBack)' }),
      on ? [s('path', { d: `M8 2 18 7v${lip}H2V${lip}Z`, fill: 'url(#swLeft)' }), s('path', { d: `M112 2l-10 5v${lip}h16V${lip}Z`, fill: 'url(#swRight)' })] : null,
      s('svg', { x: 8, y: 0, width: 104, height: lip + 3, viewBox: `8 0 104 ${lip + 3}` }, slips),
      s('path', { d: 'M8 0h104v16H8Z', fill: 'url(#swShade)', class: 'over' }),
      on ? s('path', { d: `M4 ${lip - 7}h112v8H4Z`, fill: 'url(#swFoot)' }) : null,
      s('path', { d: `M1 ${lip}h118l-8.6 52.6a3.6 3.6 0 0 1-3.6 3.4H13.2a3.6 3.6 0 0 1-3.6-3.4Z`, fill: on ? 'url(#swFront)' : 'url(#swOffFront)' }),
      s('path', { d: `M1 ${lip + 0.6}h118`, class: 'rim' }), s('path', { d: `M5.6 1 1 ${lip}M114.4 1l4.6 ${lip - 1}`, class: 'rim thin' }));
  }
  const asking = (name, asks) => Boolean(asks) && !(ui.settled > (name === 'Big tomatoes' ? 0 : 1));
  function bin([name, n, asks], i) {
    const wait = asking(name, asks);
    return h('button.np-sw-bin', { type: 'button', style: { '--bin': i }, dataset: { full: n ? '1' : '', asks: wait ? '1' : '' }, 'aria-label': `${name}, ${n} packets${wait ? ', asks something' : ''}`, 'aria-pressed': String(wide.matches && name === 'Big tomatoes'), onclick: go({ page: 'bin' }) }, face(name, n, i, wide.matches ? 28 : 0), h('b', h('span', name)), wait ? h('i', '?') : n && SHORT[name] ? h('em', `${SHORT[name]} short`) : null);
  }
  /** A phone has no room for the whole wall: what asks comes first, and empty bins are one line. */
  const wall = () => (wide.matches ? h('div.np-sw-wall', { role: 'group', 'aria-label': 'The seed wall' }, paints(), WALL.map(bin))
    : [paints(), h('div.np-sw-wall', { role: 'group', 'aria-label': 'The seed wall' }, WALL.filter(b => b[1]).sort((a, b) => (b[2] || 0) - (a[2] || 0)).map(bin)), h('p.np-sw-rest', `${WALL.filter(b => !b[1]).length} bins are empty.`)]);
  /** The bin's own photo. What each packet holds stands on the packet; one is picked by pressing it. */
  function photo(tags = true) {
    return h('div.np-sw-photo', h('img', { src: pic('bin'), alt: '' }), tags ? PACKETS.map(p => {
      const [x, y, w, t, tilt] = root.__pos[p.i];
      return h('button', { type: 'button', 'aria-pressed': String(ui.at === p.i), 'aria-label': p.name || 'Not read', dataset: { kind: p.kind || '' }, style: { left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${t * 100}%`, '--tilt': `${tilt}deg` }, onclick: go({ at: p.i, page: p.kind === 'ask' ? 'ask' : ui.page }) },
        h('span', p.kind === 'ask' ? 'Which?' : [C.packet(p.level, 20), num(Math.round(p.size * p.level))]), p.kind === 'new' ? h('em', 'New') : null);
    }) : null);
  }
  const levels = p => h('div.np-sw-levels', { role: 'group', 'aria-label': 'What is left' }, LEVELS.map(f => h('button', { type: 'button', 'aria-label': SAID[f], 'aria-pressed': String(f === p.level), onclick: () => { p.level = f; draw(); } }, C.packet(f, 36), h('span', num(Math.round(p.size * f))))));
  /** What the whole variety comes to against what the season sows of it. */
  const NEEDS = { Kardinata: 72, Mocha: 120, 'Black Angel': 48, Marmango: 12 };
  function enough(p) {
    const have = PACKETS.filter(x => x.name === p.name).reduce((n, x) => n + Math.round(x.size * x.level), 0), need = NEEDS[p.name], ok = have >= need;
    return h('div.np-sw-enough', { dataset: { kind: ok ? '' : 'short' } }, h('h4', ok ? 'Enough for 2027' : `${need - have} short for 2027`), h('div.np-sw-gauge', h('i', { style: { width: `${Math.min(100, have / Math.max(have, need) * 100)}%` } }), h('u', { style: { left: `${need / Math.max(have, need) * 100}%` } })), h('small', `About ${num(have)} left, ${num(need)} to sow`));
  }
  function picked() {
    const p = PACKETS[ui.at];
    if (wide.matches) return h('section.np-sw-side', h('div.np-sw-who', h('img', { src: pic(p.img), alt: '' }), h('div', h('h3', p.name), h('small', p.lot), h('small', `Germination ${p.germ}%`))), h('div', h('h4', 'Left in this packet'), levels(p)), enough(p));
    return h('section.np-sw-card', h('div.np-sw-line', h('img', { src: pic(p.img), alt: '' }), h('div', h('h3', p.name), h('small', `${p.lot}, ${p.germ}%`)), h('strong', about(p))), levels(p));
  }
  const settleKey = () => (ui.settled < 2 ? Parts.key(`Settle ${2 - ui.settled}`, go({ page: ui.settled ? 'gone' : 'ask' }), { look: 'go', big: !wide.matches }) : Parts.key(`Save ${total()} packets`, go({ page: 'saved' }), { look: 'go', big: !wide.matches }));
  const foot = (...keys) => h('div.np-sw-foot', keys);
  const said = () => `${total()} packets in ${shot()} bins`;
  const sums = () => h('p.np-sw-sums', h('b', num(total())), ` packets in ${shot()} bins, `, h('b', '3'), ' varieties short');

  const pages = {
    lay: () => [Parts.phoneHead('Lay out a bin', { back: go({ page: 'wall' }) }), h('div.np-sw-body', photo(false), h('ol.np-sw-steps', h('li', h('b', 'Put each packet under a card'), h('small', 'The one for how full it is')), h('li', h('b', 'One photo from a foot above'), h('small', 'Glasses or phone')), h('li', h('b', 'Next bin'), h('small', 'Add all the photos at the end')))), foot(Parts.key('Print the cards', () => {}, { look: 'white', big: true }), Parts.key('Add photos', go({ page: 'wall' }), { look: 'go', big: true }))],
    wall: () => [Parts.phoneHead('Seed wall', { note: `${said()}, 3 short`, back: () => {} }), h('div.np-sw-body', wall()), foot(Parts.key('Add photos', go({ page: 'lay' }), { look: 'white', big: true, icon: 'photo' }), settleKey())],
    bin: () => [Parts.phoneHead('Big tomatoes', { note: '10 packets, 1 new', back: go({ page: 'wall' }) }), h('div.np-sw-body', photo(), picked()), foot(settleKey())],
    ask: () => [Parts.phoneHead('1 of 2', { note: 'Big tomatoes', back: go({ page: 'wall' }), keys: Parts.key('Later', go({ page: 'wall' }), { look: 'white' }) }), h('div.np-sw-body', h('img.np-sw-cut', { src: pic('cut'), alt: 'The packet, cut from the photo' }), h('h2', 'Which tomato is this?'), h('div.np-sw-tiles', [['blackangel', 'Black Angel'], ['mocha', 'Mocha'], ['marmango', 'Marmango'], ['kardinata', 'Kardinata']].map(([img, n]) => h('button', { type: 'button', onclick: go({ settled: 1, page: 'gone' }) }, h('img', { src: pic(img), alt: '' }), h('b', n)))), h('div.np-sw-foot', Parts.key('Another', () => {}, { look: 'white', big: true }), Parts.key('Leave it out', () => {}, { look: 'white', big: true })))],
    gone: () => [Parts.phoneHead('2 of 2', { note: 'Sweet peppers', back: go({ page: 'wall' }), keys: Parts.key('Later', go({ page: 'wall' }), { look: 'white' }) }), h('div.np-sw-body', h('div.np-sw-big', paints(), h('div.np-sw-bin', { dataset: { full: '1' } }, face('Sweet peppers', 2, 23), h('b', h('span', 'Sweet peppers')))), h('div.np-sw-line.missing', h('img', { src: pic('cornito'), alt: '' }), h('div', h('h2', 'No Cornito Rosso here'), h('small', '50 seeds on your list, from 2026'))), h('div.np-sw-foot', Parts.key('None left', go({ settled: 2, page: 'wall' }), { look: 'white', big: true }), Parts.key('I still have it', go({ settled: 2, page: 'wall' }), { look: 'white', big: true }))), null],
    saved: () => [Parts.phoneHead('Seed is counted', { note: said(), back: go({ page: 'wall' }), keys: Parts.key('Undo', go({ page: 'wall' }), { look: 'white' }) }), h('div.np-sw-body', h('div.np-sw-mini', { 'aria-hidden': 'true' }, paints(), WALL.map(([name, n], i) => face(name, n, i))), h('section.np-sw-card', h('h2', '3 varieties are short'), h('div.np-sw-short', [['stoxrose', 'StoX Rose Pink', 'Sown January 18', 60, 96], ['butterfly', 'Madame Butterfly', 'Sown January 18', 100, 128], ['amalfi', 'Amalfi', 'Sown February 1', 50, 56]].map(([img, n, d, a, b]) => h('div.np-sw-line', h('img', { src: pic(img), alt: '' }), h('div', h('h3', n), h('small', d), h('div.np-level', { dataset: { kind: 'short' } }, h('i', { style: { width: `${a / b * 100}%` } }))), h('strong', { dataset: { kind: 'short' } }, `${b - a} short`))))), h('p.np-sw-rest', 'All the others have enough.')), foot(Parts.key('Order these 3', () => {}, { look: 'go', big: true }))]
  };
  function desk() {
    return [h('header.np-sw-head', h('h1', 'Seed wall'), sums(), Parts.key('Add photos', () => {}, { look: 'white' }), settleKey(), Parts.key('', close, { icon: 'close', look: 'white', label: 'Close' })), h('div.np-sw-desk', wall(), h('section.np-sw-open', photo(), h('div.np-sw-about', h('header', h('h2', 'Big tomatoes'), h('small', '10 packets, 1 new')), picked())))];
  }
  function draw() {
    const el = page(); if (ui.page !== 'wall') el.removeAttribute('data-arrive'); el.dataset.sw = '1'; el.dataset.wide = String(wide.matches); el.dataset.page = ui.page;
    clear(el).append(...(wide.matches ? desk() : pages[ui.page]()).filter(Boolean));
  }
  function close() { page().hidden = true; clear(page()); }
  function open(to = {}) { page().toggleAttribute('data-arrive', Boolean(to.arrive)); Object.assign(ui, { page: 'wall', at: 6, settled: 0 }, to); page().hidden = false; page().style.top = wide.matches ? `${Math.round(document.querySelector('header.np-bar').getBoundingClientRect().bottom)}px` : '0'; draw(); }
  root.LRFSeedPhotos = { open, close };
})(window);

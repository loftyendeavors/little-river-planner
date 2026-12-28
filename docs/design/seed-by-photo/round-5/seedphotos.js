/* Count seed by photo: the wall of seed bins, each filled in by its own photo. The drawing: docs/design/seed-by-photo/. */
(function (root) {
  'use strict';
  const { $, h, s, clear, num } = root.LRFUI, Parts = root.LRFParts;
  const wide = root.matchMedia('(min-width: 1000px)'), page = () => $('countPage'), pic = n => `sp/${n}.webp`;
  const WALL = [['Winter squash', 0], ['Summer squash', 4], ['Arugula', 3], ['Spicy greens', 2], ['Strawflower', 0], ['Alyssum', 1], ['Lisianthus', 0], ['Kohlrabi', 1], ['Collards', 0], ['Parsley', 0], ['Strawberry', 0], ['Kale', 0], ['Basil', 3], ['Marigold, field', 0], ['Onions', 3], ['Sorrel', 1], ['Turnips', 3], ['Dill', 1], ['Lettuce, pellets', 5], ['Lettuce', 4], ['Pickling cukes', 5], ['Slicing cukes', 6], ['Cherry tomatoes', 4], ['Sweet peppers', 2, 1], ['Big tomatoes', 13], ['Choi', 3], ['Napa cabbage', 1], ['Grape tomatoes', 2], ['Sunflowers', 6], ['Snapdragons', 2], ['Winter radish', 2], ['Cabbage', 2], ['Hot peppers', 8], ['Yarrow', 2], ['Zinnia', 2], ['Stock', 1]];
  /** The bin on the table: nine new packets read from their labels, then the old lots tipped out one at a time. */
  const FRESH = [['Mocha', 100], ['Mocha', 50], ['Marmango', 15], ['Kardinata', 25], ['Kardinata', 25], ['Black Angel', 50], ['Kardinata', 100], ['Mocha', 50], ['Marmango', 15]];
  const LOTS = [['kardinata', 'Kardinata', 'Batch 53616', 6], ['blackangel', 'Black Angel', 'Lot 108246', 38], ['blackangel', 'Black Angel', 'Envelope, 2024', 22], ['mocha', 'Mocha', 'Lot 112080', 84]];
  const COUNTED = new Set(['Summer squash', 'Arugula', 'Spicy greens', 'Alyssum', 'Kohlrabi', 'Basil', 'Onions', 'Sorrel', 'Turnips']);
  /** The varieties kept in a bin, by their photos: the packet in front is the one the farm sows most. */
  const SEEN = {'Summer squash': ['squash'], 'Arugula': ['nemesis', 'esmee'], 'Spicy greens': ['spicy'], 'Alyssum': [], 'Kohlrabi': ['kohlrabi'], 'Basil': ['basil', 'doron', 'renee'], 'Onions': ['tropea'], 'Sorrel': [], 'Turnips': ['hakurei'], 'Dill': [], 'Lettuce, pellets': ['salanova', 'cook', 'crispyano', 'cecelia', 'gatsbi'], 'Lettuce': ['gatsbi', 'cecelia', 'codex', 'cook'], 'Pickling cukes': ['deltastar', 'bristol'], 'Slicing cukes': ['katrina', 'snack', 'sweet'], 'Cherry tomatoes': ['sunpeach', 'honeybee', 'sparky', 'deco'], 'Sweet peppers': ['oranos', 'mellow'], 'Big tomatoes': ['kardinata', 'mocha', 'marmango', 'blackangel', 'contessa'], 'Choi': ['nabai'], 'Napa cabbage': ['napa'], 'Grape tomatoes': ['amalfi', 'grapeburst'], 'Sunflowers': ['vincent', 'procut', 'whitelite', 'sunny'], 'Snapdragons': ['potomac', 'butterfly'], 'Winter radish': ['purpleheart'], 'Cabbage': ['caraflex', 'cabrose'], 'Hot peppers': ['aji', 'p069'], 'Yarrow': ['yarrow', 'yarrowred'], 'Zinnia': ['zinnia', 'sahara'], 'Stock': ['stoxrose']};
  const SHORT = { Stock: 36, Snapdragons: 28, 'Grape tomatoes': 6 };
  const ui = { page: 'wall', at: 3, settled: 0, eyes: 'phone', heard: '', open: '' };
  const go = to => () => { Object.assign(ui, to); draw(); };
  const shot = () => WALL.filter(b => b[1]).length;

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
  const asking = (name, asks) => Boolean(asks) && !ui.settled;
  function bin([name, n, asks], i) {
    const wait = asking(name, asks);
    return h('button.np-sw-bin', { type: 'button', style: { '--bin': i }, dataset: { full: n ? '1' : '', asks: wait ? '1' : '' }, 'aria-label': `${name}, ${n} packets${wait ? ', asks something' : ''}`, 'aria-pressed': String(wide.matches && name === 'Big tomatoes'), onclick: go({ page: wait ? 'gone' : 'new' }) }, face(name, n, i, wide.matches ? 28 : 0), h('b', h('span', name)), COUNTED.has(name) ? h('u', { 'aria-label': 'Counted' }, tick()) : null, wait ? h('i', '?') : n && SHORT[name] ? h('em', `${SHORT[name]} short`) : null);
  }
  /** A phone has no room for the whole wall: what asks comes first, and empty bins are one line. */
  const wall = () => (wide.matches ? h('div.np-sw-wall', { role: 'group', 'aria-label': 'The seed wall' }, paints(), WALL.map(bin))
    : [paints(), h('div.np-sw-wall', { role: 'group', 'aria-label': 'The seed wall' }, WALL.filter(b => b[1]).sort((a, b) => (b[2] || 0) - (a[2] || 0)).map(bin)), h('p.np-sw-rest', `${WALL.filter(b => !b[1]).length} bins are empty.`)]);
  const tick = () => s('svg', { viewBox: '0 0 16 16', 'aria-hidden': 'true' }, s('path', { d: 'm3.5 8.4 3 3 6-6.6' }));
  const crest = () => document.querySelector('#pmark svg').cloneNode(true);
  const foot = (...keys) => h('div.np-sw-foot', keys);
  const place = ([x, y, w, t, tilt]) => ({ left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${t * 100}%`, '--tilt': `${tilt || 0}deg` });
  const kept = () => 9 + ui.at;

  /** What the camera sees, with what Scout has made of it standing on the thing itself. */
  function view(what) {
    const P = root.__pos, marks = what === 'new' ? P.new.map((b, i) => h('span.np-sw-box', { style: { ...place(b), '--i': i } }, h('u', tick()), h('b', num(FRESH[i][1]))))
      : what === 'lot' ? [h('span.np-sw-box.one', { style: place(P.packet) }), (s('svg', { viewBox: '0 0 1200 1900', class: 'np-sw-dots', 'aria-hidden': 'true' }, P.seeds.map(([x, y], i) => s('circle', { cx: x * 1200, cy: y * 1900, r: 19, style: { '--i': i } })))), h('button.np-sw-many', { type: 'button', 'aria-label': 'Type another amount' }, h('b', num(ui.heard || LOTS[ui.at][3])), ui.heard ? h('small', `Counted ${LOTS[ui.at][3]}`) : h('small', 'seeds'))]
        : [h('span.np-sw-spot', { style: place(P.packet) }, h('b', 'The packet')), h('span.np-sw-spot.sheet', { style: { left: '10%', top: '33%', width: '80%', height: '43%' } }, h('b', 'Its seed, spread out'))];
    return h('div.np-sw-view', { dataset: { what, heard: String(ui.heard || '') } }, h('div.np-sw-stage', h('img', { src: pic(what === 'wait' ? 'next' : what), alt: '' }), marks), h('div.np-sw-fill', { 'aria-label': `${kept()} packets are in the bin` }, paints(), face('Big tomatoes', what === 'new' ? 0 : 13, 24), h('b', what === 'new' ? '0' : num(kept()))));
  }
  /** Scout's card: her ring fills as the bin does, her question is large enough to read from standing, and both keys say what a word would. */
  function scout(ask, note, share, ...keys) {
    const r = 33, long = 2 * Math.PI * r;
    return h('section.np-sw-scout', { 'aria-label': 'Scout' }, h('div.np-sw-ask', h('span.np-sw-ring', s('svg', { viewBox: '0 0 72 72', class: 'ring', 'aria-hidden': 'true' }, s('circle', { cx: 36, cy: 36, r }), s('circle', { cx: 36, cy: 36, r, class: 'on', 'stroke-dasharray': `${long * share} ${long}` })), crest()), h('div', h('h2', ask), note ? h('p', note) : null), h('button.np-sw-hush', { type: 'button', 'aria-label': 'Pause', onclick: go({ page: 'wall' }) }, s('svg', { viewBox: '0 0 16 16' }, s('path', { d: 'M4.5 3h2.4v10H4.5ZM9.1 3h2.4v10H9.1Z' })))), keys.length ? foot(...keys) : null);
  }
  const key = (words, to, look = 'go') => Parts.key(words, go(to), { look, big: !wide.matches });
  function start(words) {
    const b = Parts.key(words, go(wide.matches ? { open: 'start' } : { page: 'start' }), { look: 'go', big: !wide.matches });
    b.classList.add('np-sw-start'); b.prepend(h('span.np-sw-crest', crest()));
    return b;
  }
  /** Her eyes for this count: a phone that stands over the table and sees each lot as it lands, or the photos taken with the glasses. */
  const eyes = () => h('div.np-sw-eyes', { role: 'group', 'aria-label': 'How Scout sees the table' }, [['phone', 'Phone on a stand', 'She counts as you work'], ['glasses', 'Meta glasses', 'You take the photos, then she goes through them']].map(([id, t, say]) => h('button', { type: 'button', 'aria-pressed': String(ui.eyes === id), onclick: go({ eyes: id }) }, h('span.pic', id === 'phone' ? stand() : specs()), h('b', t), h('small', say))));
  /** A phone held flat over a sheet by an arm, seen from the side. */
  const stand = () => s('svg', { viewBox: '0 0 160 100', 'aria-hidden': 'true' }, s('path', { d: 'M58 26 34 84h84L82 26Z', class: 'beam' }), s('path', { d: 'M22 86h116', class: 'table' }), s('path', { d: 'M40 84h72', class: 'sheet' }), s('path', { d: 'M132 86V24a6 6 0 0 0-6-6H92', class: 'arm' }), s('path', { d: 'M122 86h20', class: 'foot' }), s('rect', { x: 44, y: 15, width: 52, height: 8, rx: 3.5, class: 'body' }), s('circle', { cx: 70, cy: 25, r: 3, class: 'lens' }), [[56, 81], [66, 82], [74, 80.5], [83, 82], [92, 81], [71, 82.4]].map(([cx, cy]) => s('ellipse', { cx, cy, rx: 2.4, ry: 1.6, class: 'seed' })));
  const specs = () => s('svg', { viewBox: '0 0 160 100', 'aria-hidden': 'true' }, s('path', { d: 'M26 34c12-5 34-5 44 0 3 2 4 5 4 9-1 16-9 25-24 25S25 58 23 44c-.5-5 0-8 3-10ZM134 34c-12-5-34-5-44 0-3 2-4 5-4 9 1 16 9 25 24 25s25-10 27-24c.5-5 0-8-3-10Z', class: 'glass' }), s('path', { d: 'M74 42c3-4 9-4 12 0M23 38l-9-3M137 38l9-3', class: 'arm' }), s('circle', { cx: 29, cy: 38, r: 3.4, class: 'lens' }), s('circle', { cx: 131, cy: 38, r: 2.2, class: 'lamp' }));
  const WORDS = [['Yes', 'keeps the count'], ['Make it 90', 'puts it right'], ['Count again', 'after you spread them'], ['Undo', 'takes back the last one'], ['Bin is done', 'reads you the bin']];
  const words = () => h('div.np-sw-words', h('h3', 'What you can say'), h('dl', WORDS.map(([a, b]) => [h('dt', `“${a}”`), h('dd', b)])));

  const HEAD = { back: go({ page: 'wall' }) };
  const short = () => h('div.np-sw-short', [['kardinata', 'Kardinata', 'About 156, 72 to sow', 1], ['mocha', 'Mocha', 'About 290, 120 to sow', 1], ['blackangel', 'Black Angel', 'About 110, 48 to sow', 1], ['marmango', 'Marmango', '30, 42 to sow', 0.71]].map(([img, n, d, a]) => h('div.np-sw-line', h('img', { src: pic(img), alt: '' }), h('div', h('h3', n), h('small', d)), a < 1 ? h('strong', { dataset: { kind: 'short' } }, '12 short') : h('strong.ok', tick()))));
  const pages = {
    wall: () => [Parts.phoneHead('Seed wall', { note: `${COUNTED.size} of ${shot()} bins counted`, back: () => {} }), h('div.np-sw-body', wall()), foot(Parts.key('Add photos', go({ page: 'start', eyes: 'glasses' }), { look: 'white', big: true }), start('Count with Scout'))],
    start: () => [Parts.phoneHead('Count with Scout', { ...HEAD, scout: null }), h('div.np-sw-body', eyes(), h('div.np-sw-hear', s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, s('path', { d: 'M4 14v-2a8 8 0 0 1 16 0v2M4 14.5A1.5 1.5 0 0 1 5.500 13H7v6H5.500A1.500 1.500 0 0 1 4 17.500ZM20 14.500A1.500 1.500 0 0 0 18.500 13H17v6h1.500a1.500 1.500 0 0 0 1.500-1.500Z' })), h('div', h('b', 'You talk through your glasses'), h('small', 'Connected to this phone'))), words()), foot(key('Start', { page: 'new', at: 0 }))],
    new: () => [Parts.phoneHead('Big tomatoes', { ...HEAD, note: 'New packets', scout: null }), view('new'), scout('9 new packets. Add them?', '', 0.02, key('Look again', {}, 'white'), key('Add 9', { page: 'wait', at: 0 }))],
    wait: () => [Parts.phoneHead('Big tomatoes', { ...HEAD, note: 'Old lots', scout: null }), view('wait'), scout('Tip out the next lot', 'Then hands away', kept() / 13, key('Undo', {}, 'white'), key('Bin is done', { page: 'done' }, 'white'))],
    lot: () => { const [, n, lot] = LOTS[ui.at]; return [Parts.phoneHead(n, { ...HEAD, note: `${lot}, old lot ${ui.at + 1} of ${LOTS.length}`, scout: null }), view('lot'), ui.heard ? scout(`${ui.heard} it is`, '', (kept() + 1) / 13, key('Undo', { heard: '' }, 'white')) : scout('Does that look right?', '', kept() / 13, key('Count again', {}, 'white'), key('Yes', { page: 'wait', at: ui.at + 1 }))]; },
    done: () => [Parts.phoneHead('Big tomatoes', { ...HEAD, note: '9 new, 4 old lots', keys: Parts.key('Undo', go({ page: 'wait' }), { look: 'white' }) }), h('div.np-sw-body', h('div.np-sw-big', paints(), h('div.np-sw-bin', { dataset: { full: '1' } }, face('Big tomatoes', 13, 24), h('b', h('span', 'Big tomatoes')))), h('section.np-sw-card', short())), scout('Which bin is next?', '', 1, key('Stop here', { page: 'wall' }, 'white'), key('Next bin', { page: 'new', at: 0 }))],
    gone: () => [Parts.phoneHead('Sweet peppers', HEAD), h('div.np-sw-body', h('div.np-sw-big', paints(), h('div.np-sw-bin', { dataset: { full: '1' } }, face('Sweet peppers', 2, 23), h('b', h('span', 'Sweet peppers')))), h('div.np-sw-line.missing', h('img', { src: pic('cornito'), alt: '' }), h('div', h('h2', 'No Cornito Rosso here'), h('small', '50 seeds on your list, from 2026'))), foot(key('None left', { settled: 2, page: 'wall' }, 'white'), key('I still have it', { settled: 2, page: 'wall' }, 'white')))]
  };
  /** A computer keeps the wall in sight. The bin that is open stands beside it, each lot with the photo it was counted from. */
  function shelf() {
    const rows = [...LOTS.map(([img, n, lot, c], i) => ({ img, n, lot, c: `About ${c}`, i })), ...[['mocha', 'Mocha', 'Lot 116529', '200', 3], ['kardinata', 'Kardinata', 'Batch 65785, 65790', '150', 3], ['blackangel', 'Black Angel', 'Lot 115208', '50', 1], ['marmango', 'Marmango', 'Lot 116290', '30', 2]].map(([img, n, lot, c, k]) => ({ img, n, lot, c, k }))];
    const row = r => h('button.np-sw-row', { type: 'button', 'aria-pressed': String(r.i === ui.at), onclick: r.i === undefined ? () => {} : go({ at: r.i }) }, h('img', { src: pic(r.img), alt: '' }), h('span', h('b', r.n), h('small', r.k ? `${r.lot}` : r.lot)), h('strong', r.c));
    return h('section.np-sw-open', h('div.np-sw-shot', view('lot')), h('div.np-sw-about', h('header', h('h2', 'Big tomatoes'), h('small', '9 new packets, 4 old lots')), h('div', h('h4', 'Old lots'), rows.filter(r => !r.k).map(row)), h('div', h('h4', 'New packets'), rows.filter(r => r.k).map(row))));
  }
  const send = () => h('section.np-sw-open.start', h('div.np-sw-go', h('h2', 'Count with Scout'), eyes()), h('div.np-sw-more', h('div.np-sw-phone', s('svg', { viewBox: '0 0 21 21', class: 'np-sw-qr', 'aria-label': 'A code that opens this page on your phone' }, QR.flatMap((r, y) => [...r].map((c, x) => (c === '#' ? s('rect', { x, y, width: 1.04, height: 1.04 }) : null)))), h('div', h('b', 'Open it on your phone'), h('small', 'Point your phone’s camera here. The wall fills in on this screen as you count.'))), words()));
  /** Drawn, not read: the build makes the page's own code. */
  const QR = Array.from({ length: 21 }, (_, y) => Array.from({ length: 21 }, (_, x) => { const eye = (a, b) => { const p = x - a, q = y - b; if (p < -1 || q < -1 || p > 7 || q > 7) return null; if (p < 0 || q < 0 || p > 6 || q > 6) return false; return p === 0 || q === 0 || p === 6 || q === 6 || (p > 1 && p < 5 && q > 1 && q < 5); }; const e = [eye(0, 0), eye(14, 0), eye(0, 14)].find(v => v !== null); return (e === undefined ? (x * 7 + y * 13 + x * y * 5 + (x ^ y)) % 5 < 2 : e) ? '#' : '.'; }).join(''));
  function desk() {
    return [h('header.np-sw-head', h('h1', 'Seed wall'), h('p.np-sw-sums', h('b', String(COUNTED.size)), ` of ${shot()} bins counted, `, h('b', '3'), ' varieties short'), Parts.key('Add photos', go({ open: 'start', eyes: 'glasses' }), { look: 'white' }), start('Count with Scout'), Parts.key('', close, { icon: 'close', look: 'white', label: 'Close' })), h('div.np-sw-desk', wall(), ui.open === 'start' ? send() : shelf())];
  }
  function draw() {
    const el = page(); if (ui.page !== 'wall') el.removeAttribute('data-arrive'); el.dataset.sw = '1'; el.dataset.wide = String(wide.matches); el.dataset.page = ui.page;
    clear(el).append(...(wide.matches ? desk() : pages[ui.page]()).filter(Boolean));
  }
  function close() { page().hidden = true; clear(page()); }
  function open(to = {}) { page().toggleAttribute('data-arrive', Boolean(to.arrive)); Object.assign(ui, { page: 'wall', at: 3, settled: 0, eyes: 'phone', heard: '', open: '' }, to); page().hidden = false; page().style.top = wide.matches ? `${Math.round(document.querySelector('header.np-bar').getBoundingClientRect().bottom)}px` : '0'; draw(); }
  root.LRFSeedPhotos = { open, close };
})(window);

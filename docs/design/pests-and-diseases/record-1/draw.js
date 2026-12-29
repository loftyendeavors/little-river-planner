/* A drawing for issue #1551, not part of the planner. shots.cjs lays it over the running planner. Nothing here is saved. */
(function (root) {
  'use strict';
  const P = root.LRFParts, { h, s } = root.LRFUI;
  const none = () => {};
  const at = n => `pictures/find-${n}.webp`;
  const sign = {
    spray: 'M9 11h9l1.5 3v14a2.5 2.5 0 0 1-2.5 2.5H9A2.5 2.5 0 0 1 6.500 28V14ZM10.500 11V6.500h9L23 9.500M17 6.500V11M25.500 5.500h.1M28 9h.1M25.500 12h.1M29 4.500h.1M29 13.500h.1',
    release: 'M16 3.500a2.500 2.500 0 0 1 2.500 2.500c0 2-2.500 2-2.500 4M8.500 10h15l1.500 17a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2ZM12.500 18h.1M17 21h.1M19.500 16.500h.1M14 24h.1M20 25h.1',
    look: 'M14 5a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM20.500 20.500 27.500 27.500',
  };
  const draw = k => s('svg', { viewBox: '0 0 32 32', 'aria-hidden': 'true', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, s('path', { d: sign[k] }));
  const pic = (kind, src) => h('span.np-pest-pic', { dataset: { kind } }, src ? h('img', { src, alt: '' }) : draw(kind === 'none' ? 'look' : kind));

  // ── the record, made up ──
  const LOG = [
    ['Today', 'spray', null, 'OSO', 'House A, for leaf mold', 'Keep out until 1:25 pm', 'hot', '4 gal, 8:55 to 9:25 am'],
    ['Sunday, Jun 27', 'spray', null, 'Radiant', 'North Field 6, for thrips', 'Pick from tomorrow', 'hot', '1 gal, 6:00 to 6:20 pm'],
    ['Monday, Jun 21', 'seen', at('t-mold'), 'Leaf mold, a few', 'House A, bed 2, low leaves', 'Look again today', '', 'Photo'],
    ['Monday, Jun 21', 'none', null, 'Nothing there', 'House B and Caterpillar Tunnel', '', 'soft', ''],
    ['Monday, Jun 7', 'release', null, 'Cucumeris', 'House A, 100 sachets', 'Until Jul 5', 'soft', 'Alive when they came'],
    ['Monday, Jun 7', 'release', null, 'Swirskii', 'Caterpillar Tunnel, 60 sachets', 'Until Jul 5', 'soft', 'Alive when they came'],
    ['Monday, May 31', 'release', null, 'Swirskii', 'House B, 100 sachets', 'Until today', 'soft', 'Alive when they came'],
  ];
  const state = (words, tone) => (words ? h('em', tone ? { dataset: { [tone]: '' } } : {}, words) : null);
  const row = (kind, src, name, note, right) => h('div.np-pest-row', pic(kind, src), h('p', h('b', name), h('small', note)), right);
  const due = () => [
    row('release', null, 'Hang swirskii', 'House B, 100 sachets', P.key('Hung', none)),
    row('release', null, 'Order for July 5', 'Cucumeris for House A, swirskii for the tunnel', P.key('Ordered', none)),
  ];
  const keepOut = () => h('section.np-pest-out', { style: { '--at': '6%' } }, h('span', 'House A, sprayed this morning'), h('b', 'Keep Out Until 1:25 pm'), h('i'));

  const host = (attrs, ...body) => {
    document.querySelectorAll('.np-pest, .np-pest-veil, .np-pest-up, .np-pest-win').forEach(x => x.remove());
    const el = h('div.np.np-pest', attrs, body);
    document.body.append(el);
    return el;
  };
  const phone = (bar, ...body) => {
    const el = host({}, ...body);
    el.dataset.phone = '';
    if (bar) {
      el.dataset.bar = '';
      }
    document.querySelector('#phoneBar').style.zIndex = bar ? 60 : 1;
    return el;
  };
  const back = none;

  // ── a phone ──
  function page() {
    const days = [];
    for (const [day, kind, src, name, note, right, tone] of LOG) {
      if (days.at(-1) !== day) days.push(day);
      days[day] = [...(days[day] || []), row(kind, src, name, note, state(right, tone))];
    }
    const sides = P.segment('Pages', [['climate', 'Climate'], ['water', 'Water'], ['equipment', 'Equipment'], ['pests', 'Pests']], 'pests', none);
    sides.classList.add('np-sides');
    phone(true, P.phoneHead('Houses', { keys: P.key('Write Down', none, { icon: 'plus', look: 'go' }) }), sides, keepOut(),
      h('section.np-card', h('header', h('h3', 'Do Today')), due()),
      h('section.np-card', h('header', h('h3', 'What Was Done'), h('span', 'Everywhere')), days.map(d => [h('h4.np-pest-day', d), days[d]])));
  }
  function what() {
    page();
    const one = (kind, src, name, note) => h('button', { type: 'button' }, pic(kind, src), h('p', h('b', name), h('small', note)), P.icon('right'));
    document.body.append(h('div.np-pest-veil'), h('div.np.np-pest-up', h('header', h('h2', 'What Did You Do?'), P.key('', none, { icon: 'close', label: 'Close' })),
      h('div.np-pest-did', one('seen', at('p-thrips'), 'Looked', 'Found something, or nothing'), one('spray', null, 'Sprayed', 'Keep out, and when to pick'), one('release', null, 'Released', 'Sachets or loose, and the next'))));
  }
  const FARM = [['Houses', ['House A', 'Tomato, cherry tomato'], ['House B', 'Cucumber, pepper, basil'], ['Caterpillar Tunnel', 'Cucumber, basil'], ['Shade House', 'Parsley, basil, chard']], ['Field', ['North Field', 'Lettuce, beans, carrots'], ['South Field', 'Kale, cabbage, beets'], ['East Strip', 'Fennel, kale, beans'], ['Long Rows', 'Potato, pepper, onion'], ['Berry Rows', 'Berries, pepper'], ['Kitchen Garden', 'Leek, parsley, lettuce'], ['Flower Block', 'Dahlia, zinnia, cosmos'], ['Crate Yard', 'Flowers, herbs']]];
  function where() {
    phone(false, P.phoneHead('Where Did You Spray?', { note: 'Monday, June 28', back, scout: close() }), h('div.np-pest-farm', FARM.map(([word, ...list]) => [h('h3', word), list.map(([name, holds]) => h('button', { type: 'button' }, h('b', name), h('small', holds)))])));
  }
  const PRODUCTS = [['OSO', 'Leaf mold, gray mold', '4 h', '0 days'], ['Cease', 'Gray mold, mildew', '4 h', '0 days'], ['MilStop', 'Mildew, gray mold', '4 h', '0 days'], ['BotaniGard 22WP', 'Thrips, aphids, whitefly', '4 h', '0 days'], ['AgriPhage', 'Speck and spot', '4 h', '0 days'], ['PyGanic 5.0', 'Most insects, on contact', '12 h', '0 days'], ['Kocide 3000', 'Speck and spot', '48 h', '0 days']];
  function product() {
    phone(false, P.phoneHead('What Did You Spray?', { note: 'House A, tomatoes', back, scout: P.key('', none, { icon: 'close', look: 'white', label: 'Close' }) }),
      h('section.np-card', h('div.np-pest-cols', h('span', 'What you use'), h('span', 'Keep out'), h('span', 'To picking')),
        PRODUCTS.map(([name, use, out, pick]) => h('button.np-pest-prod', { type: 'button' }, h('p', h('b', name), h('small', use)), h('span', parseInt(out) > 4 ? { dataset: { long: '' } } : {}, out), h('span', pick))),
        h('button.np-pest-prod', { type: 'button' }, h('p', h('b', 'Radiant'), h('small', 'Thrips')), h('span', { dataset: { no: '' } }, 'Label not entered')),
        h('p.np-pest-not', 'Conserve and Endeavor aren’t here: their labels rule out food crops in a greenhouse.')));
  }
  const ask = (name, tall, ...x) => h('div.np-pest-ask', tall ? { dataset: { tall: '' } } : {}, h('span', name), h('div', x));
  const val = (words, unit, src) => h('button.np-pest-val', { type: 'button' }, src ? h('img', { src, alt: '' }) : null, words, unit ? h('small', unit) : null);
  const beds = (list, on = list.map(() => true), tall) => h('div.np-pest-beds', { style: tall ? { '--tall': tall + 'px' } : {} }, list.map((b, i) => h('button', { type: 'button', 'aria-pressed': String(on[i]) }, h('b', b[0]), h('small', b[1] || ''), on[i] ? P.icon('tick') : h('i'))));
  const A = [['1', 'Tomato'], ['2', 'Tomato'], ['3', 'Tomato'], ['4', 'Cherry']], B = [['1', 'Cucum\u00adber'], ['2', 'Pepper'], ['3', 'Basil']];
  const then = (...pairs) => h('div.np-pest-then', pairs.map(([small, b]) => h('p', h('small', small), h('b', b))));
  const sprayAsks = tall => [ask('Where', true, beds(A, undefined, tall)), ask('When', false, val('8:55'), h('i', 'to'), val('9:25', 'am')), ask('For', false, val('Leaf mold', 'seen Jun 21', at('t-mold'))), ask('Used', false, val('4', 'gal mixed'), val('1', 'oz OSO')), ask('By', false, val('You', 'backpack sprayer'))];
  const sprayThen = () => [then(['Keep out until', '1:25 pm'], ['Picking', 'No wait'])];
  const close = () => P.key('', none, { icon: 'close', look: 'white', label: 'Close' });
  function spray() {
    phone(false, P.phoneHead('OSO', { note: 'House A, tomatoes', back, scout: close() }), h('section.np-card', sprayAsks(120)), h('div.np-pest-foot', sprayThen(), P.key('Save Spray', none, { look: 'go', big: true })));
  }
  function release() {
    phone(false, P.phoneHead('Swirskii', { note: 'House B, for thrips', back, scout: close() }),
      h('section.np-card', ask('Where', true, beds(B, undefined, 120)), ask('How', false, P.segment('How', [['s', 'Sachets'], ['l', 'Loose']], 's', none)), ask('How many', false, P.stepper('Sachets', 100, '', none)), ask('They came', false, P.segment('They came', [['g', 'Alive'], ['p', 'Weak']], 'g', none)), ask('Again in', false, P.stepper('Weeks', 4, 'weeks', none))),
      h('div.np-pest-foot', then(['Hang the next', 'Mon, Jul 26'], ['Order it by', 'Mon, Jul 19']), P.key('Save Release', none, { look: 'go', big: true })));
  }
  const TILES = [['Thrips', 'p-thrips'], ['Aphids', 'p-aphids'], ['Broad mites', 'p-broad'], ['Leaf spots', 'p-bact'], ['Rotten ends', 'p-ber'], ['Sunburn', 'p-sunscald']];
  function look() {
    phone(false, P.phoneHead('Berry Rows 5', { note: 'Peppers', back, scout: close() }), h('div.np-pest-tiles', TILES.map(([w, f]) => P.photo(w, at(f), none))),
      h('div.np-pest-title', h('small', 'Press what you see'), h('h2', 'Anything Here?')), h('div.np-pest-foot', h('div', P.key('Photo', none, { big: true }), P.key('Nothing There', none, { look: 'go', big: true }))));
  }
  function found() {
    phone(false, P.phoneHead('Berry Rows 5', { note: 'Peppers', back, scout: close() }), h('figure.np-pest-big', h('img', { src: at('p-aphids'), alt: '' }), h('figcaption', 'Aphids')),
      h('section.np-card', ask('How many', false, P.segment('How many', [['a', 'A few'], ['b', 'Many'], ['c', 'All over']], 'a', none)), ask('Which end', false, P.segment('Which end', [['n', 'North'], ['m', 'Middle'], ['s', 'South']], 'n', none))),
      h('div.np-pest-foot', then(['Asked again', 'Mon, Jul 5'], ['On the leaf', 'Under, new growth']), h('div', P.key('Photo', none, { big: true }), P.key('Save Aphids', none, { look: 'go', big: true }))));
  }

  // ── a computer ──
  const DAY = 864e5, from = Date.UTC(2027, 3, 1), to = Date.UTC(2027, 7, 20), pct = (m, d) => (Date.UTC(2027, m - 1, d) - from) / (to - from) * 100;
  const bar = (m, d, m2, d2, words, tone) => h('u', { style: { left: pct(m, d) + 0.2 + '%', width: pct(m2, d2) - pct(m, d) - 0.4 + '%' }, dataset: tone ? { [tone]: '' } : {} }, words);
  const dot = (k, m, d, src) => h('s', { dataset: { k }, style: { left: pct(m, d) + '%' } }, k === 'spray' ? draw('spray') : src ? h('img', { src, alt: '' }) : null);
  const lane = (name, note, ...x) => [h('b', name, h('small', note)), h('div.np-pest-lane', h('div.np-pest-line', { style: { left: pct(6, 28) + '%' } }), x)];
  function wide() {
    document.querySelectorAll('.np-pages').forEach(x => (x.style.display = 'none'));   // a page built again brings its own tabs
    const el = host({}, P.head('Pests', { tabs: [['climate', 'Climate'], ['water', 'Water'], ['equipment', 'Equipment'], ['pests', 'Pests']], view: 'pests', open: none, keys: [P.key('Print The Record', none, { look: 'white', icon: 'print' }), P.key('Write Down', none, { look: 'go', icon: 'plus' })] }),
      h('div.np-pest-cols12',
        h('div.np-pest-side',
          h('section.np-card', h('header', h('h3', 'House B’s Sachets End Today'), h('div.np-pest-key', h('span', h('u'), 'Sachets at work'), h('span', h('s', { dataset: { k: 'spray' } }), 'Sprayed'), h('span', h('img', { src: at('t-mold'), alt: '' }), 'Found'), h('span', h('s', { dataset: { k: 'clean' } }), 'Nothing there'))),
            h('div.np-pest-year',
              lane('House A', 'Tomatoes', bar(4, 12, 5, 10, 'Cucumeris'), bar(5, 10, 6, 7, ''), bar(6, 7, 7, 5, '', 'now'), bar(7, 5, 8, 2, 'Jul 5', 'next'), dot('seen', 6, 21, at('t-mold')), dot('spray', 6, 28)),
              lane('House B', 'Cucumber, pepper, basil', bar(4, 5, 5, 3, 'Swirskii'), bar(5, 3, 5, 31, ''), bar(5, 31, 6, 28, '', 'now'), bar(6, 28, 7, 26, 'Today', 'next'), dot('seen', 5, 17, at('p-thrips')), dot('clean', 6, 21)),
              lane('Caterpillar Tunnel', 'Cucumber, basil', bar(5, 10, 6, 7, 'Swirskii'), bar(6, 7, 7, 5, '', 'now'), bar(7, 5, 8, 2, 'Jul 5', 'next'), dot('clean', 6, 21)),
              lane('Berry Rows', 'Pepper, broccoli', dot('clean', 6, 1), dot('seen', 6, 16, at('p-aphids')), dot('clean', 6, 23)),
              lane('North Field', 'Lettuce, beans', dot('clean', 5, 20), dot('clean', 6, 5), dot('spray', 6, 27)),
              h('div.np-pest-months', [['April', 4], ['May', 5], ['June', 6], ['July', 7], ['August', 8]].map(([w, m]) => h('span', { style: { left: pct(m, 15) + '%' } }, w)), h('b', { style: { left: pct(6, 28) + '%' } }, 'Today')))),
          h('section.np-card', h('header', h('h3', 'What Was Done'), P.segment('Kind', [['all', 'All'], ['l', 'Looked'], ['s', 'Sprayed'], ['r', 'Released']], 'all', none)),
            h('table.np-pest-table', LOG.slice(0, 6).map(([day, kind, src, name, note, right, tone, more], i) => h('tr', h('td', i && LOG[i - 1][0] === day ? '' : day.replace(/^\w+, /, '')), h('td', pic(kind, src)), h('td', h('b', name)), h('td', note), h('td', { dataset: { soft: '' } }, more), h('td', tone ? { dataset: { [tone]: '' } } : {}, right)))))),
        h('div.np-pest-side', keepOut(),
          h('section.np-card', h('header', h('h3', 'Do Today')), due(), row('seen', at('t-mold'), 'Look again', 'Leaf mold, House A, bed 2. After 1:25 pm', null)),
          h('section.np-card', h('header', h('h3', 'Wait To Pick')), row('spray', null, 'Lettuce, North Field 6', 'Radiant, 1 day', state('From tomorrow', 'hot'))))));
    el.dataset.wide = '';
    return el;
  }
  function win() {
    wide();
    document.body.append(h('div.np-pest-veil'), h('div.np.np-pest-win', h('header', h('div', h('h2', 'OSO'), h('small', 'House A, tomatoes')), P.key('', none, { icon: 'close', label: 'Close' })), sprayAsks(96), h('div.np-pest-foot', sprayThen(), P.key('Save Spray', none, { look: 'go' }))));
  }
  /** The Harvest sheet: a bed inside its days before picking keeps its line, and says when. */
  function harvest() {
    clear();
    const line = [...document.querySelectorAll('[data-hook="pick-line"]')].find(x => x.querySelector('b')?.textContent === 'Lettuce'), right = line.lastElementChild;
    right.replaceChildren(h('b', { style: { color: 'var(--np-hot-ink)', font: '600 15px/18px var(--np-face)', display: 'block', textAlign: 'right' } }, 'Pick from', h('br'), 'tomorrow'));
    const pick = [...document.querySelectorAll('.np-sides button')].find(x => /^Pick/.test(x.textContent));
    if (pick) pick.textContent = 'Pick 30';
  }
  function today() {
    clear();
    // the made-up farm has ticked nothing all year: its late jobs are left out of the picture
    document.querySelectorAll('.np-sums').forEach(x => x.remove());
    const top = [...document.querySelectorAll('.np-today *')].filter(x => /^\s*\d+ jobs, \d+ late/.test(x.textContent)).pop();
    if (top) top.textContent = '9 jobs';
    document.querySelector('#tkLists').before(h('div.np-pest-in', keepOut()));
    const due = (name, note, count, unit) => h('div.np-do', h('button.np-ring', { type: 'button', role: 'checkbox', 'aria-checked': 'false', 'aria-label': name }, h('i', P.icon('tick'))), h('button.np-do-open', { type: 'button' }, pic('release'), h('span.np-do-name', h('b', name), h('small', note)), h('span.np-do-count', h('b', count), ' ' + unit)));
    document.querySelector('#tkRows').prepend(due('Hang Swirskii', 'House B', '100', 'sachets'), due('Order Beneficials', 'For July 5, two houses', '160', 'sachets'));
  }
  function bed() {
    clear();
    [...document.querySelectorAll('[data-hook="map-drawer"] button')].find(x => x.textContent.trim() === 'Juniper Rose')?.click();
    const drawer = document.querySelector('[data-hook="map-drawer"]'), head = drawer.querySelector('header');
    head.after(say('Sprayed Yesterday, Radiant', 'For thrips. Pick from tomorrow, June 29'));
  }
  const clear = () => document.querySelectorAll('.np-pest, .np-pest-veil, .np-pest-up, .np-pest-win').forEach(x => x.remove());
  const say = (title, note) => h('div.np-pest-say', draw('spray'), h('p', h('b', title), note));
  root.PEST = { where, bed, harvest, today, page, what, product, spray, release, look, found, wide, win, say, keepOut, row, pic, state, due, h };
})(window);

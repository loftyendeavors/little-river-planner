/* Count seed by photo: a bin is laid out under four cards that say how full, and one picture reads and counts every packet in it. */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, SL = root.LRFSeedLib, T = root.LRFThumbs, Parts = root.LRFParts, C = root.LRFSeedCount;
  const { $, h, s, clear, num } = UI;
  const wide = root.matchMedia('(min-width: 1000px)'), page = () => $('countPage');
  const LEVELS = [1, 0.75, 0.5, 0.25], CARD = { 1: 'Full', 0.75: '3/4', 0.5: '1/2', 0.25: '1/4' };
  const LEFT = { 1: 'Full', 0.75: 'Three quarters left', 0.5: 'Half left', 0.25: 'A quarter left' };
  let ui = null;

  // ── the picture of a table: stands for the grower's photo ──
  const W = 400, PW = 78, PH = 104, colX = i => 16 + i * 97;
  function square(x, y, size, seed) {
    const n = 11, c = size / n, out = [s('rect', { x, y, width: size, height: size, fill: '#fff' })];
    let r = seed * 7919 + 17;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      r = (r * 1103515245 + 12345) % 2147483648;
      const eye = (a, b) => i >= a && i < a + 3 && j >= b && j < b + 3, on = eye(0, 0) || eye(0, n - 3) || eye(n - 3, 0) || r % 5 < 2;
      if (on) out.push(s('rect', { x: x + i * c, y: y + j * c, width: c, height: c, fill: '#1d2320' }));
    }
    return out;
  }
  const text = (x, y, size, t, more = {}) => s('text', { x, y, 'font-size': size, 'font-family': 'inherit', fill: '#26302b', ...more }, t);
  function packetArt(p, i) {
    const x = colX(LEVELS.indexOf(p.level)), y = 78 + p.row * 116, tilt = [-2.4, 1.6, -0.8, 2.2, 0.6][i % 5], hue = { match: '#2f8a57', ask: '#e0a100', fresh: '#1d2320' }[p.kind];
    return s('g', { transform: `rotate(${tilt} ${x + PW / 2} ${y + PH / 2})` },
      s('rect', { x: x + 2, y: y + 3, width: PW, height: PH, rx: 2, fill: '#000', opacity: 0.18 }), s('rect', { x, y, width: PW, height: PH, rx: 2, fill: p.brown ? '#c9a877' : '#fbfaf6' }),
      p.brown ? text(x + 8, y + 46, 13, 'Oak ’25', { 'font-style': 'italic' }) : [s('rect', { x, y, width: PW, height: 13, fill: '#47685a' }), text(x + 6, y + 30, 8.6, p.name, { 'font-weight': 600 }), text(x + 6, y + 41, 5.6, `${num(p.size)} seeds`), text(x + 6, y + 50, 5.6, `Lot ${p.lot}`), text(x + 6, y + 59, 5.6, `Germ ${p.germ}%  ${p.date}`), square(x + PW - 34, y + PH - 34, 28, i + 3)],
      s('rect', { x: x - 3, y: y - 3, width: PW + 6, height: PH + 6, rx: 6, fill: 'none', stroke: hue, 'stroke-width': 3 }),
      s('circle', { cx: x + PW - 1, cy: y + 1, r: 9, fill: hue }), p.kind === 'match' ? s('path', { d: `M${x + PW - 5} ${y + 1}l3 3 5-6`, fill: 'none', stroke: '#fff', 'stroke-width': 2 }) : text(x + PW - 1, y + 5, 12, p.kind === 'ask' ? '?' : '+', { fill: '#fff', 'text-anchor': 'middle', 'font-weight': 600 }));
  }
  function table(packets, H = 78 + 3 * 116 + 6) {
    return s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'np-sp-photo', role: 'img', 'aria-label': 'The photo, with each packet outlined' }, s('rect', { width: W, height: H, fill: '#cdbfa8' }), Array.from({ length: 9 }, (_, i) => s('path', { d: `M0 ${22 + i * 52}q200 ${i % 2 ? 9 : -9} 400 0`, stroke: '#bfae93', fill: 'none' })),
      LEVELS.map((f, i) => [s('rect', { x: colX(i), y: 12, width: PW, height: 48, rx: 4, fill: '#fff' }), square(colX(i) + 6, 18, 36, i + 40), text(colX(i) + 60, 41, f === 1 ? 13 : 15, CARD[f], { 'font-weight': 600, 'text-anchor': 'middle' })]),
      packets.map(packetArt));
  }

  // ── the pages ──
  const left = p => Math.round(p.size * p.level);
  const top = (title, note) => h('header.np-top', Parts.key('', close, { icon: 'close', look: 'white', label: 'Close' }), h('h1', title, note ? h('small', note) : null));
  const thumb = p => T.el({ varietyId: p.id || '', cropId: p.cropId || '', color: p.color, label: p.name, size: 44 });
  function start() {
    const demo = ui.shown.filter(p => !p.brown).map(p => ({ ...p, kind: 'match' }));
    return [top('Seed by photo', 'One bin, one photo'), h('div.np-count-list', h('section.np-count-card.np-sp-how', table(demo.filter(p => p.row < 2 && p.kind).slice(0, 8), 78 + 2 * 116 + 6),
      h('ol', h('li', 'Tip a bin out. Put each packet under the card for how full it is.'), h('li', 'Take one photo from about a foot above.'), h('li', 'Next bin. Choose all the photos here at the end.'))),
      h('div.np-pair', Parts.key('Print the four cards', () => {}, { look: 'white' }))), Parts.key('Choose the photos', () => { ui.page = 'found'; draw(); }, { look: 'go', big: true })];
  }
  function row(p, right, under) {
    return h('div.np-row', { dataset: { row: p.key } }, h('button.np-row-top.np-sp-row', { type: 'button', 'aria-expanded': String(ui.open === p.key), onclick: () => { ui.open = ui.open === p.key ? null : p.key; draw(); } }, thumb(p), h('span.np-row-name', h('b', p.name), h('small', under)), right),
      ui.open === p.key && p.level != null ? C.choices(`What is left of ${p.name}`, [...LEVELS, 0].map(f => [f, [C.packet(f, 36), h('span', num(Math.round(p.size * f)))], CARD[f] || 'None']), p.level, f => { p.level = f; ui.open = null; draw(); }, { pics: true }) : null);
  }
  const amount = p => h('span.np-sp-left', C.packet(p.level, 34), h('b', `${p.level === 1 ? '' : 'About '}${num(left(p))}`));
  function found() {
    const { ask, matched, fresh, gone } = ui, answered = !ask.length || ui.answer, n = matched.length + fresh.length + (ui.answer && ui.answer !== 'out' ? 1 : 0), off = gone.filter(p => p.none).length;
    const card = (title, note, rows, kind) => h('section.np-count-card', { dataset: { kind } }, h('header', h('h3', title), note ? h('small', note) : null), rows);
    const sheet = [
      ask.length && !ui.answer ? card('Which one is this?', 'Written by hand', h('div.np-row.np-sp-ask', h('div.np-sp-cut', s('svg', { viewBox: '0 0 78 60' }, s('rect', { width: 78, height: 60, fill: '#c9a877' }), text(8, 34, 13, 'Oak ’25', { 'font-style': 'italic' }))),
        h('div.np-sp-names', ui.guesses.map(g => Parts.key(g, () => { ui.answer = g; draw(); }, { look: 'white' })), h('div.np-pair', Parts.key('Another', () => {}, { look: 'white' }), Parts.key('Leave it out', () => { ui.answer = 'out'; draw(); }, { look: 'white' })))), 'ask') : null,
      gone.length ? card(`${gone.length} in no photo`, 'Kept as they are', gone.map(p => h('div.np-row', h('div.np-row-top', thumb(p), h('span.np-row-name', h('b', p.name), h('small', p.none ? 'Will be set to none' : `${num(p.quantity)} on your list`)), Parts.key(p.none ? 'Keep it' : 'None left', () => { p.none = !p.none; draw(); }, { look: 'white' })))), 'gone') : null,
      fresh.length ? card(`${fresh.length} new`, 'Not on your list yet', fresh.map(p => row(p, amount(p), `Lot ${p.lot}, ${p.germ}%`)), 'fresh') : null,
      card(`${matched.length} matched`, 'Press one to change it', matched.map(p => row(p, amount(p), p.was === left(p) ? 'As your list has it' : `Was ${num(p.was)}`)), 'match')];
    const pic = h('div.np-sp-side', table(ui.shown.map(p => (p.brown && ui.answer ? { ...p, kind: ui.answer === 'out' ? 'ask' : 'match' } : p))), h('div.np-sp-strip', ui.bins.map((b, i) => h('button', { type: 'button', 'aria-pressed': String(i === 0) }, h('b', b.name), h('small', `${b.n} packet${b.n === 1 ? '' : 's'}`)))));
    const save = Parts.key(answered ? `Save ${num(n)} packets${off ? `, ${off} set to none` : ''}` : `Save ${num(n)}, leave 1 out`, () => { ui.page = 'done'; draw(); }, { look: 'go', big: true });
    return [top('Seed by photo', `${ui.bins.length} photos, ${num(n + (answered ? 0 : 1))} packets`), wide.matches ? h('div.np-sp-wide', pic, h('div.np-sp-right', h('div.np-count-list', sheet), save)) : h('div.np-count-list', pic, sheet), wide.matches ? null : save];
  }
  function done() {
    return [top('Saved', `${ui.matched.length + ui.fresh.length + (ui.answer && ui.answer !== 'out' ? 1 : 0)} packets`), h('div.np-count-list', h('section.np-count-card', h('div.np-count-sum', h('h3', 'Your seed list is up to date'), h('p', 'Amounts from photos are marked “about”.'))), h('div.np-pair', Parts.key('Undo all of it', () => { ui.page = 'found'; draw(); }, { look: 'white' }), Parts.key('What is short now', () => {}, { look: 'white' })))];
  }
  function draw() {
    const el = page(), was = el.querySelector('.np-count-list'), at = was && el.dataset.page === ui.page ? was.scrollTop : 0;
    el.dataset.page = ui.page; el.dataset.wide = String(wide.matches); el.dataset.photos = '1';
    clear(el).append(...{ start, found, done }[ui.page]().filter(Boolean));
    const list = el.querySelector('.np-count-list'); if (list) list.scrollTop = at;
  }
  function close() { page().hidden = true; clear(page()); }
  function open(data) { ui = { page: 'start', open: null, answer: null, ...data }; page().hidden = false; page().style.top = wide.matches ? `${Math.round(document.querySelector('header.np-bar').getBoundingClientRect().bottom)}px` : '0'; draw(); }
  root.LRFSeedPhotos = { open, close };
})(window);

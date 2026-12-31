/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* "Start next year's plan", one question at a time, laid over the running planner in the classes of the kept page for a failed planting (css/page-fail.css). A drawing: nothing is saved. */
window.NYPage = (function () {
  'use strict';
  const D = window.NY, P = window.LRFParts;
  const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.flat(3).filter(k => k != null && k !== false)); return e; };
  const key = (words, press, o = {}) => P.key(words, press, o);
  const crops = s => s.split(' ').filter(Boolean), fam = k => D.crops[k][1], G = Object.fromEntries(D.gardens.map(g => [g[0], g[7].map(crops)]));
  const N = 'Front Field North', S = 'Front Field South', POOL = 'Pool Garden';
  /** A bed repeats when its first crop next year is of the family of its last crop this year. */
  const repeats = (was, to) => !!(was.length && to.length && fam(to[0]) && fam(was[was.length - 1]) === fam(to[0]));
  const count = (was, to) => was.filter((b, i) => repeats(b, to[i])).length, up = beds => beds.map((_, i) => beds[(i + 4) % 12]);
  const ALL = D.gardens.reduce((n, g) => n + count(G[g[0]], G[g[0]]), 0), TOTAL = D.every.reduce((n, c) => n + c[1], 0);
  const st = { at: 0, all: true, front: 'move', pool: 'move', page: 'ask' };
  let box = null;

  const pic = k => { const e = el('span', 'ny2-pic'), f = D.crops[k][2] ?? k; if (window.NYPhotos && f) e.style.backgroundImage = `url(${window.NYPhotos}${f}.jpg)`; else e.textContent = D.crops[k][0][0]; return e; };
  function bed(was, to) {
    const e = el('span', 'ny2-bed', to.map(pic));
    e.dataset.is = !to.length ? 'open' : repeats(was, to) ? 'again' : 'fresh';
    return e;
  }
  function ground(was, to, cols, name) {
    const e = el('span', 'ny2-ground', was.map((b, i) => bed(b, to[i])));
    e.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
    return name ? el('span', 'ny2-named', el('span', '', name), e) : e;
  }
  /** The whole farm from above, planted or empty. */
  function farm(full) {
    const e = el('span', 'ny2-farm');
    for (const [name, x, y, w, h, way, per, , cols = 1, house] of D.gardens) {
      const g = el('span', 'ny2-plot', G[name].map(c => bed([], full || (c[0] && !fam(c[0])) ? c : [])));
      Object.assign(g.style, { left: x / 10.3 + '%', top: (y - 26) / 6.5 + '%', width: w / 10.3 + '%', height: h / 6.5 + '%', [way === 'v' ? 'gridTemplateColumns' : 'gridTemplateRows']: `repeat(${per}, minmax(0, 1fr))` });
      if (cols > 1) g.style.gridAutoFlow = 'column';
      if (house) g.dataset.house = '';
      e.append(g);
    }
    return e;
  }

  function option(set, value, name, right, note, picture) {
    const input = el('input'), o = el('label', 'np-fp-opt', input, el('b', '', name), right ? el('span', 'np-fp-n', right) : null, el('small', '', note), picture ? el('span', 'ny2-shows', picture) : null);
    Object.assign(input, { type: 'radio', name: 'ny2', checked: st[set] === value, onchange: () => { st[set] = value; draw(); } });
    return o;
  }
  const none = n => (n ? `${n} repeats` : 'No repeats');
  const held = beds => beds.reduce((n, b) => n + b.length, 0);
  const PAGES = [
    { ask: 'What comes along to 2028?', say: 'Your gardens, beds and settings always do.', main: () => (st.all ? 'Bring Every Planting' : 'Bring Only the Farm'),
      list: () => [option('all', true, 'Every Planting', String(TOTAL), 'Towers and trays too, on the same weekday', farm(true)), option('all', false, 'Only the Farm', String(D.stay), 'Berries and yarrow stay planted', farm(false))] },
    { ask: 'Do the Front Fields trade places?', say: 'A bed repeats when it gets the same plant family two years running. Repeats are in gold.', main: () => ({ move: 'Trade Them', stay: 'Keep Them', open: 'Leave Them Open' }[st.front]),
      list: () => [option('front', 'move', 'Trade Them', none(count(G[N], G[S]) + count(G[S], G[N])), 'Each has 15 beds of 20 ft', [ground(G[N], G[S], 15, 'North'), ground(G[S], G[N], 15, 'South')]),
        option('front', 'stay', 'Keep Them', none(count(G[N], G[N]) + count(G[S], G[S])), 'Tomatoes follow tomatoes in 12 beds', [ground(G[N], G[N], 15, 'North'), ground(G[S], G[S], 15, 'South')]),
        option('front', 'open', 'Leave Them Open', '', `${held(G[N]) + held(G[S])} plantings stay behind`)] },
    { ask: 'Does Pool Garden move up a row?', say: '12 beds of 20 ft, four to a row.', main: () => 'Start 2028',
      list: () => [option('pool', 'move', 'Move Every Crop Up', none(count(G[POOL], up(G[POOL]))), 'The top row goes to the bottom', ground(G[POOL], up(G[POOL]), 4)),
        option('pool', 'stay', 'Keep It', none(count(G[POOL], G[POOL])), 'Every crop where it was', ground(G[POOL], G[POOL], 4)),
        option('pool', 'open', 'Leave It Open', '', `${held(G[POOL])} plantings stay behind`)] },
  ];
  /** What the answers come to. */
  function sums() {
    if (!st.all) return { along: 0, again: 0 };
    const f = count(G[N], G[N]) + count(G[S], G[S]), p = count(G[POOL], G[POOL]);
    const left = (st.front === 'open' ? held(G[N]) + held(G[S]) : 0) + (st.pool === 'open' ? held(G[POOL]) : 0);
    return { along: TOTAL - D.stay - left, again: ALL - f - p + (st.front === 'stay' ? f : 0) + (st.pool === 'stay' ? p : 0) };
  }

  const phone = () => document.body.classList.contains('phone');
  const go = d => { st.at += d; draw(); box.scrollTop = 0; };
  function next() { if (st.at === PAGES.length - 1 || (st.at === 0 && !st.all)) st.page = 'done'; else st.at++; draw(); box.scrollTop = 0; }
  function asked() {
    const q = PAGES[st.at], dots = el('span', 'np-fp-dots', PAGES.map((_, i) => { const d = el('i'); if (i <= st.at) d.dataset.on = ''; return d; }));
    const list = el('div', 'np-fp-opts', q.list());
    list.dataset.page = st.at;
    return [el('header', '', phone() || st.at ? key('', () => go(-1), { icon: 'left', look: 'white', label: 'Back' }) : null, el('h1', '', 'Next Year', el('small', '', 'From 2027 to 2028')), dots, phone() ? null : key('', () => box.close(), { icon: 'close', look: 'white', label: 'Close' })),
      el('div', 'np-fp-body', el('h2', '', q.ask), el('p', 'np-fp-say', q.say), list), el('footer', '', key(q.main(), next, { look: 'go', big: true }))];
  }
  const HILLS = ['M0 190C70 160 130 165 195 188S320 206 390 170V300H0Z', 'M0 222C70 196 130 198 195 220S320 236 390 206V300H0Z', 'M0 252C70 230 130 232 195 252S320 266 390 240V300H0Z', 'M0 280C70 262 130 262 195 280S320 292 390 270V300H0Z'];
  function done() {
    const n = sums(), hero = el('div', 'np-fp-hero'), row = (a, b) => el('li', '', el('time', '', String(a)), el('b', '', b));
    hero.innerHTML = `<svg viewBox="0 0 390 300" preserveAspectRatio="none" aria-hidden="true">${HILLS.map(d => `<path d="${d}"/>`).join('')}</svg>`;
    hero.append(el('h2', '', '2028 Is Started'), el('p', '', '2027 is kept whole. Year on Your farm opens it'));
    return [hero, el('ul', 'np-fp-steps', st.all ? row(n.along, 'Plantings came along') : null, row(D.stay, 'Berries and yarrow stayed'), st.all ? [row(D.wait, 'Wait a week more for frost'), row(n.again, 'Beds repeat a family')] : null, row(0, 'Harvests, sprays and orders')),
      el('footer', '', key('Undo', () => { st.page = 'ask'; draw(); }, { look: 'white', big: true }), key('Done', () => box.close(), { look: 'go', big: true }))];
  }
  /** Where a year is started and opened: the window behind Year on Your farm. */
  function years(started) {
    const row = (year, note, on) => { const b = el('button', 'ny2-year', el('b', '', year), el('small', '', note), on ? P.icon('tick') : P.icon('right')); b.type = 'button'; if (on) b.setAttribute('aria-current', 'true'); return b; };
    return [el('header', '', phone() ? key('', () => box.close(), { icon: 'left', look: 'white', label: 'Back' }) : null, el('h1', '', 'Years', el('small', '', 'Little River')), phone() ? null : key('', () => box.close(), { icon: 'close', look: 'white', label: 'Close' })),
      el('div', 'np-fp-body', el('div', 'ny2-years', started ? [row('2028', `Next year, ${sums().along + D.stay} plantings`, true), row('2027', 'This year. From January 1 it only opens to look at')] : row('2027', `This year, ${TOTAL} plantings`, true))),
      started ? null : el('footer', '', key('Start 2028', () => { st.page = 'ask'; st.at = 0; draw(); }, { look: 'go', big: true }))];
  }
  function draw() {
    box.dataset.page = st.page;
    box.replaceChildren(...(st.page === 'ask' ? asked() : st.page === 'done' ? done() : years(st.page === 'years-after')).filter(Boolean));
  }
  /** The strip over every page while a finished year is open. */
  function strip() {
    document.querySelector('.ny2-strip')?.remove();
    const s = el('div', 'np ny2-strip', el('span', '', el('b', '', '2027 is finished. '), 'It only opens to look at.'), key('Back to 2028', null, { look: 'white' }));
    document.body.append(s);
  }
  /** The page behind belongs to the made-up farm: its name and its money are not this farm's. */
  function behind() {
    document.querySelectorAll('.np-farm-name, h1').forEach(e => { if (/^(Example Farm|Little River)$/.test(e.textContent)) e.textContent = 'Little River'; });
    const name = document.getElementById('farmName');
    if (name) name.value = 'Little River';
    const now = st.page === 'done' || st.page === 'years-after' ? '2028' : '2027', year = document.getElementById('farmYear');
    document.querySelectorAll('.np-farm-year').forEach(e => { e.textContent = now; });
    if (year) {   // the year is no longer typed: it opens the years
      const door = document.querySelector('.ny2-door') || el('button', 'np-set np-set-door ny2-door', el('span'), P.icon('right'));
      door.firstChild.textContent = now;
      year.style.display = 'none';
      year.after(door);
    }
    if (st.page === 'strip') document.querySelectorAll('button').forEach(b => { if (/^(plant( a crop)?|arrange)$/i.test(b.textContent.trim())) b.style.display = 'none'; });
    document.querySelectorAll('body *').forEach(e => { if (!e.children.length && /^\$[\d,]+$/.test(e.textContent.trim())) e.style.visibility = 'hidden'; });
  }
  return { behind, show(o = {}) {
    Object.assign(st, { at: 0, all: true, front: 'move', pool: 'move', page: 'ask' }, o);
    behind();
    setTimeout(behind, 300);
    if (box) box.remove();
    if (o.page === 'strip') { box = null; strip(); return {}; }
    box = el('dialog', 'np np-fp ny2'); document.body.append(box); draw(); box.showModal(); document.activeElement.blur();
    return { all: ALL, total: TOTAL, ...sums(), tall: box.scrollHeight, room: box.clientHeight };
  } };
})();

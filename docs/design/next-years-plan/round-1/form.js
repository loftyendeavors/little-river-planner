/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Three rough forms of "Start next year's plan", laid over the running planner so that its bar, letters and colors are the real ones. A drawing: nothing is saved. */
window.NYForm = (function () {
  'use strict';
  const D = window.NY, el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.flat().filter(k => k != null && k !== false)); return e; };
  const photos = location.search.includes('photos') || window.NYPhotos;
  const pic = (file, name, cls = 'ny-pic') => { const e = el('span', cls); if (photos && file) e.style.backgroundImage = `url(${window.NYPhotos}${file}.jpg)`; else { e.textContent = name[0]; e.dataset.letter = ''; } return e; };
  const cropPic = k => pic(D.crops[k][2] ?? k, D.crops[k][0]);
  const fam = k => D.crops[k][1], list = s => s.split(' ').filter(Boolean);
  const byName = Object.fromEntries(D.gardens.map(g => [g[0], g])), N = 'Front Field North', S = 'Front Field South';
  let traded = false, picked = '', out = new Set(), step = 0, said = 0;
  /** What a bed holds next year: its own beds' crops, or those of the garden it trades with. */
  const next = (g, i) => list(byName[traded && g[0] === N ? S : traded && g[0] === S ? N : g[0]][7][i]);
  const again = (g, i) => { const was = list(g[7][i]), to = next(g, i); return !!(was.length && to.length && fam(to[0]) && fam(was[was.length - 1]) === fam(to[0])); };
  const gone = g => out.has(g[0]);
  const countOf = g => (gone(g) ? 0 : g[7].filter((_, i) => again(g, i)).length), total = () => D.gardens.reduce((n, g) => n + countOf(g), 0);
  const key = (words, look, press, big) => { const k = el('button', 'np-key', words); k.type = 'button'; if (look) k.dataset.look = look; if (big) k.dataset.big = ''; k.onclick = press || null; return k; };
  const row = (name, note, amount) => el('div', 'ny-row', el('div', '', el('b', '', name), note && el('small', '', note)), amount != null && el('strong', '', String(amount)));

  const chevron = () => window.LRFParts.icon('left');

  function bed(g, i) {
    const crops = gone(g) ? [] : next(g, i), b = el('span', 'ny-bed', crops.map(cropPic));
    b.dataset.is = !crops.length ? 'open' : !fam(crops[0]) ? 'stays' : again(g, i) ? 'again' : 'along';
    return b;
  }
  function garden(g, free) {
    const [name, x, y, w, h, way, per, beds, cols = 1, house] = g, n = countOf(g), b = el('button', 'ny-garden', el('span', 'ny-name', name, n ? el('em', '', String(n)) : null), el('span', 'ny-beds', beds.map((_, i) => bed(g, i))));
    b.type = 'button'; b.dataset.way = way; if (house) b.dataset.house = '';
    b.setAttribute('aria-pressed', String(picked === name));
    const box = b.lastChild; box.style[way === 'v' ? 'gridTemplateColumns' : 'gridTemplateRows'] = `repeat(${per}, 1fr)`;
    if (cols > 1) box.style.gridAutoFlow = 'column';
    if (free) Object.assign(b.style, { left: x + 'px', top: y - 24 + 'px', width: w + 'px', height: h + 24 + 'px' });
    b.onclick = () => { picked = picked === name ? '' : name; draw(); };
    return b;
  }
  const counted = () => D.counted.map(([n, k]) => el('div', 'ny-counted', el('b', '', n), el('small', '', `${k} plantings`)));
  const map = () => el('div', 'ny-map', D.gardens.map(g => garden(g, true)), el('div', 'ny-more', counted()));

  function choice(name, note, right, on, press) {
    const b = el('button', 'ny-choice', el('span', '', el('b', '', name), el('small', '', note)), right != null && el('strong', '', String(right)));
    b.type = 'button'; b.setAttribute('aria-pressed', String(on)); b.onclick = press; return b;
  }
  const answer = () => el('div', 'ny-answer', el('b', '', '593 plantings'), el('span', '', 'come along, each in its own bed'));
  const facts = (short, where = 'Beds in gold') => [row('Dates', `The same weekday, 52 weeks on. ${D.wait} plantings wait one week more for the last frost`), row('Stay planted', 'Berries and yarrow', D.stay), row('Same family again', where, total()),
    !short && row('Starts at zero', 'Harvests, sprays and orders. Seed on hand comes along')];
  const kept = () => el('p', 'ny-kept', '2027 stays as it is. The year in the bar opens it.');
  const start = () => [key('Start 2028', 'go', null, true), kept()];
  /** The card at the side: the whole farm, or the garden that was pressed. */
  function side(short) {
    const g = byName[picked];
    if (!g) return el('section', 'np-card ny-side', answer(), el('div', '', facts(short)), start());
    const pair = g[0] === N || g[0] === S, was = traded; traded = true; const after = countOf(byName[N]) + countOf(byName[S]); traded = was;
    const back = key(chevron(), 'white', () => { picked = ''; draw(); }); back.dataset.bare = ''; back.setAttribute('aria-label', 'Whole farm');
    return el('section', 'np-card ny-side', el('header', 'ny-head', el('h2', '', g[0]), el('small', '', `${g[7].filter(Boolean).length} of ${g[7].length} beds planted`)),
      el('div', 'ny-choices', choice('Keep the Beds', g[0] === S ? 'Tomatoes follow tomatoes in 12' : 'As it was this year', `${g[7].filter((_, i) => { const l = list(g[7][i]); return l.length && fam(l[0]) && fam(l[0]) === fam(l[l.length - 1]); }).length} again`, !traded && !gone(g), () => { traded = false; out.delete(g[0]); draw(); }),
        pair && choice(`Trade With ${g[0] === S ? 'Field North' : 'Field South'}`, `Also 15 beds of 20 ft. In both, ${after || 'no bed'} gets its family again`, `${after} again`, traded, () => { traded = true; out.delete(g[0]); draw(); }),
        choice('Leave It Open', 'Plan it later on the Map', null, gone(g), () => { traded = false; out.add(g[0]); draw(); })),
      el('div', '', row('Same family again', 'On the whole farm', total())), key('Whole Farm', 'pale', () => { picked = ''; draw(); }), );
  }

  const PER = {}; D.gardens.forEach(g => g[7].forEach((_, i) => { if (again(g, i)) { const k = next(g, i)[0]; PER[k] = (PER[k] || 0) + 1; } }));
  function crop([name, n, photo, k]) {
    const stays = ['Raspberries', 'Blackberries', 'Yarrow'].includes(name), t = el('button', 'np-toggle'), off = out.has(name);
    t.type = 'button'; t.setAttribute('role', 'switch'); t.setAttribute('aria-label', `${name} comes along`); t.setAttribute('aria-checked', String(!off)); t.onclick = () => { off ? out.delete(name) : out.add(name); draw(); };
    return el('div', 'ny-crop', pic(photo, name), el('div', '', el('b', '', name), el('small', '', `${n} planting${n === 1 ? '' : 's'}`, stays ? ', stay planted' : '', k && PER[k] ? el('em', '', `, ${PER[k]} bed${PER[k] === 1 ? '' : 's'} again`) : null)), stays ? el('small', 'ny-stay', 'Stays') : t);
  }

  const Q = [
    ['What comes along to 2028?', 'It starts from this year’s 21 gardens and 134 beds.', [['Every Planting', 'Each in its own bed, on the same weekday', 604], ['The Crops Only', 'How many beds of each. You place them on the Map', 47], ['Only the Farm', 'Gardens and beds with nothing planted', 0]], 'Next'],
    ['68 beds get the same family again', 'Tomatoes, peppers or eggplants in 27 of them.', [['Trade Front Field North and South', 'Both have 15 beds of 20 ft. 18 beds change family', '50 left'], ['Keep Every Bed', 'As it was this year', '68 left'], ['Leave Those Beds Open', 'Plan them by hand on the Map', '0 left']], 'Next'],
    ['Ready to start 2028', 'Nothing is written until you press Start.', null, 'Start 2028'],
  ];
  function ask(n, chosen = 0) {
    const [q, note, choices, words] = Q[n], bars = el('span', 'ny-steps', Q.map((_, i) => { const b = el('i'); if (i <= n) b.dataset.on = ''; return b; }));
    bars.setAttribute('aria-label', `Step ${n + 1} of 3`);
    return el('section', 'ny-ask', el('header', '', key(chevron(), 'white', () => { step = Math.max(0, step - 1); said = 0; draw(); }), el('b', '', 'Next Year'), bars), el('h2', '', q), el('p', '', note),
      choices ? el('div', 'ny-choices', choices.map((c, i) => choice(c[0], c[1], c[2], i === chosen, () => { said = i; draw(); })))
        : el('div', 'np-card', row('Come along', 'The same weekday, 52 weeks on', 593), row('Stay planted', 'Berries and yarrow', 11), row('Wait a week more', 'For the last frost', 29), row('Same family again', 'After the trade', 50), row('Starts at zero', 'Harvests, sprays and orders'), row('2027', 'Stays as it is, and opens from the year')),
      key(words, 'go', () => { step = Math.min(2, step + 1); said = 0; draw(); }, true));
  }

  let form = 1, phone = false, root = null;
  const title = () => el('header', 'ny-top', phone && key(chevron(), 'white'), el('h1', '', 'Start 2028'), !phone && el('span', '', 'From this year’s beds'));
  function draw() {
    const top = root.querySelector('.ny-body')?.scrollTop || 0;
    let body;
    if (form === 1 && !phone) body = [title(), el('div', 'ny-two', map(), side())];
    else if (form === 1) body = [title(), el('div', 'ny-body', picked ? side(true) : el('section', 'np-card ny-side', answer(), el('div', '', facts(true).slice(1))),
      D.gardens.filter(g => (picked ? [N, S].includes(g[0]) : true)).sort((a, b) => countOf(b) - countOf(a)).map(g => garden(g))), !picked && el('footer', '', key('Start 2028', 'go', null, true))];
    else if (form === 2) {
      const rows = D.every.map(crop), off = D.every.filter(c => out.has(c[0])).reduce((n, c) => n + c[1], 0);
      const card = el('section', 'np-card ny-side', el('div', 'ny-answer', el('b', '', `${593 - off} plantings`), el('span', '', `of ${44 - out.size} crops come along`)), phone ? null : el('div', '', facts(false, 'Beds that keep their crop')), phone ? null : start());
      body = [title(), phone ? el('div', 'ny-body', card, el('section', 'np-card ny-crops', rows)) : el('div', 'ny-two', el('section', 'np-card ny-crops', rows), card), phone && el('footer', '', key('Start 2028', 'go', null, true))];
    } else body = phone ? [ask(step, said)] : [el('div', 'ny-two', map()), el('div', 'ny-veil'), ask(step, said)];
    root.dataset.form = form; root.toggleAttribute('data-phone', phone);
    root.replaceChildren(...body.filter(Boolean));
    const again = root.querySelector('.ny-body'); if (again) again.scrollTop = top;
  }
  return { show(f, opts = {}) {
    form = f; phone = document.body.classList.contains('phone'); picked = opts.picked || ''; traded = !!opts.traded; step = opts.step || 0; out = new Set(opts.out || []);
    if (!root) { root = el('div', 'np ny'); document.body.append(root); }
    document.querySelectorAll('.np-farm-name').forEach(e => { e.textContent = 'Little River'; });
    draw();
    return { total: total(), sum: D.every.reduce((n, c) => n + c[1], 0), crops: D.every.length };
  } };
})();

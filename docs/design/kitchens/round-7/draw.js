/* A kitchen's own page: what it sees, its share, its link and its notes. Laid over the running planner after ../round-6/draw.js, whose board opens it: a press on a kitchen's name.
   It works, so it can be pressed; it is not the code to build. Kitchens, shares and notes are made up. Crops, amounts, months and prices come from the planner's own sheet (js/cheflinks.js) for the share on screen. */
(() => {
  const App = LRFApp, P = LRFParts, L = LRFChefLinks, { h, clear } = LRFUI, eng = App.state.engine, KIT = window.KIT;
  const model = LRFForecast.kept(eng, { use: 'commercial' }), page = document.querySelector('.np-kit'), host = page.parentElement;
  const small = () => document.body.classList.contains('phone');
  const set = (id, more) => Object.assign(KIT.kitchens.find(k => k.id === id), { hidden: [], kinds: ['veg', 'micro'], notes: [], share: 0, mode: 'planned' }, more);
  set('marsh', { mode: 'library', notes: [['', 'Jan 8', 'We open May 20. Carrots with their tops on, please.']] });
  set('guest', { mode: 'live', share: 30, notes: [['', 'Jan 6', 'Could we have more lettuce in June and July?'], ['you', 'Jan 7', 'Yes. I will plant two more beds for you.'], ['', 'Jan 11', 'Perfect. Any chance of a small eggplant?']] });
  set('harbor', { mode: 'live', share: 20 }); set('dune', { share: 10 }); set('ferry', {});
  const st = KIT.inside = { id: '', draft: null, open: '', pop: '', find: '', tab: 'sees', words: '' };
  const KINDS = [['veg', 'Vegetables'], ['micro', 'Microgreens'], ['flower', 'Flowers']];
  const now = () => KIT.kitchens.find(k => k.id === st.id);
  const copy = k => ({ mode: k.mode, share: k.share, kinds: [...k.kinds], hidden: [...k.hidden] });
  const dollars = n => '$' + LRFUI.num(Math.round(n / 100) * 100);
  const price = n => '$' + (Number.isInteger(n) ? n : n.toFixed(2));
  const ONE = { lb: 'lb', bunch: 'bunches', head: 'heads', each: '', stem: 'stems', tray: 'trays' }, A = { lb: 'a lb', bunch: 'a bunch', head: 'a head', each: 'each', stem: 'a stem', tray: 'a tray' };
  const plain = s => s.replace(/^Micro (-|·) /, '').replace(/ \((perennial stand|trellised|single-stem)\)/, '');

  // ── what the kitchen's page would hold: the planner's own sheet, for the kitchens and shares drawn here ──
  function sheet(d, share = d.share) {
    if (d.mode !== 'live') return new Map();
    const customers = KIT.kitchens.map(k => ({ id: k.id, name: k.name, kind: 'wholesale', prices: {}, share: k.id === st.id ? share : k.mode === 'live' ? k.share : 0 }));
    const out = L.buildSheet({ ...App.state.plan, customers }, eng, st.id, model, { mode: 'live', hidden: d.hidden, kinds: ['veg', 'micro', 'flower'] });
    return new Map([...out.crops, ...(out.trays?.mixes || []).map(m => ({ ...m, unit: 'tray' }))].map(c => [c.id.split('__')[0], { ...c, mondays: out.mondays }]));
  }
  const MON = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
  function season(c) {
    const on = c.weekly.map((n, i) => n ? +c.mondays[i].slice(5, 7) - 1 : -1).filter(m => m >= 0), a = MON[on[0]], b = MON[on.at(-1)];
    return a === b ? a : `${a} to ${b}`;
  }
  // The farm's photo store (js/thumbs.js) stands in where a crop of the made-up farm has no photo: the drawing's own copies, crops/<name>.jpg beside the built app.
  const STORE = 'arugula broccoli brussels_sprouts cauliflower celery cilantro dill eggplant garlic leek little_gem_lettuce scallion spinach swiss_chard m_arugula m_basil m_brassica_mix m_broccoli m_cilantro m_mustard m_pea_shoots m_purple_basil m_radish m_red_vein_sorrel m_spicy_greens m_sunflower_shoots m_thai_basil m_wheatgrass m_marigold'.split(' ');
  const stored = c => { const id = c.photo.replace('m_micro_', 'm_'); return STORE.includes(id) ? id : c.id === 'c_98bd921f-195b-4d3e-8455-7cb7bde87361' ? 'celery' : c.kind === 'micro' ? 'm_brassica_mix' : ''; };
  const photo = c => { const from = stored(c); if (from) return h('span.kit-photo', h('span.thumb', h('img', { src: `crops/${from}.jpg`, alt: '' }))); const crop = eng.crop(c.id), v = eng.varietiesOf(c.id)[0]; return h('span.kit-photo', LRFThumbs.el({ varietyId: v && v.id, cropId: c.id, color: eng.cropColor(crop), label: c.name, size: 72 })); };
  const amount = c => { const n = Math.max(...c.weekly); return `${LRFUI.num(n)} ${n === 1 ? (c.unit === 'each' ? '' : c.unit) : ONE[c.unit] ?? c.unit}`.trim(); };
  const flip = (d, id) => { d.hidden = d.hidden.includes(id) ? d.hidden.filter(x => x !== id) : [...d.hidden, id]; };

  function changes(k, d) {
    const list = L.catalog(App.state.plan, eng, model, d.mode === 'library' ? 'library' : 'planned'), out = [];
    const MODE = { live: 'Live harvest', planned: 'Season planning', library: 'Season planning, all seed' };
    if (d.mode !== k.mode) out.push(['Their page', MODE[k.mode], MODE[d.mode]]);
    if (d.share !== k.share) out.push(['Share', k.share + '%', d.share + '%']);
    for (const [id, name] of KINDS) if (d.kinds.includes(id) !== k.kinds.includes(id)) out.push([name, ...(d.kinds.includes(id) ? ['Hidden', 'Shown'] : ['Shown', 'Hidden'])]);
    for (const c of list) {
      const was = !k.hidden.includes(c.id), is = !d.hidden.includes(c.id), n = x => c.varieties.filter(v => !x.hidden.includes(v.id)).length;
      if (was !== is) out.push([plain(c.name), was ? 'Shown' : 'Hidden', is ? 'Shown' : 'Hidden']);
      else if (is && n(k) !== n(d)) out.push([plain(c.name), `${n(k)} varieties`, String(n(d))]);
    }
    return out;
  }

  // ── the crops, a small card each ──
  function crop(c, d, held) {
    const live = d.mode === 'live', got = held.get(c.id), off = d.hidden.includes(c.id), n = c.varieties.filter(v => !d.hidden.includes(v.id)).length, on = st.open === c.id;
    const words = off ? 'Hidden from them' : live ? got ? `Up to ${amount(got)} a week` : 'Too little to share' : c.kind === 'micro' ? 'Microgreen' : !c.varieties.length ? 'One kind' : n === c.varieties.length ? `${n} ${n === 1 ? 'variety' : 'varieties'}` : `${n} of ${c.varieties.length} varieties`;
    return h('article.kit-crop', { 'data-off': off || (live && !got) ? '' : null, 'data-on': on ? '' : null },
      h('button', { type: 'button', 'aria-expanded': String(on), onclick: () => { st.pop = ''; st.open = on ? '' : c.id; draw(); } }, photo(c), h('span', h('b', plain(c.name)), h('small', words), !off && got ? h('small', `${price(got.price)}, ${season(got)}`) : null)),
      P.toggle(`Show ${plain(c.name)}`, () => { flip(d, c.id); draw(); }, !off),
      on ? kinds(c, d, got) : null);
  }
  /** A crop pressed: its varieties, each shown or not. */
  function kinds(c, d, got) {
    return h('div.kit-open.kit-kinds', { role: 'dialog', 'aria-label': plain(c.name) }, h('header', h('h3', plain(c.name)), close(() => { st.open = ''; })),
      c.varieties.length ? h('ul', c.varieties.map(v => h('li', h('span.kit-photo', LRFThumbs.el({ varietyId: v.id, cropId: c.id, color: eng.cropColor(eng.crop(c.id)), label: v.name, size: 40 })), h('b', v.name), P.toggle(`Show ${v.name}`, () => { flip(d, v.id); draw(); }, !d.hidden.includes(v.id) && !d.hidden.includes(c.id))))) : h('p.kit-mut', 'One kind, with no varieties to choose from.'),
      got ? h('p.kit-mut', `They see up to ${amount(got)} a week, ${season(got)}, at ${price(got.price)} ${A[got.unit] || ''}.`) : null);
  }
  const close = f => P.key('', () => { f(); draw(); }, { icon: 'close', look: 'quiet', label: 'Close' });

  // ── the left column: which page, how much of the harvest, the notes ──
  function which(k, d) {
    const live = d.mode === 'live', side = (is, name, words, to) => h('button.kit-way', { type: 'button', 'aria-pressed': String(is), onclick: () => { d.mode = to; st.open = ''; draw(); } }, h('b', name), h('small', words));
    return h('section.kit-side', h('h3', 'Their page'), h('div.kit-ways', side(live, 'Live harvest', 'Their share each week, priced', 'live'), side(!live, 'Season planning', 'Pictures to pick from, no prices', 'planned')),
      live ? null : P.segment('Crops to pick from', [['planned', 'Planned crops'], ['library', 'All seed']], d.mode, v => { d.mode = v; draw(); }));
  }
  function part(k, d, held) {
    const others = KIT.kitchens.filter(x => x !== k && x.mode === 'live').reduce((n, x) => n + x.share, 0), left = 100 - others - d.share, worth = [...held].filter(([id]) => !d.hidden.includes(id) && d.kinds.includes(kindOf(id))).reduce((n, [, c]) => n + c.price * c.weekly.reduce((a, b) => a + b, 0), 0);
    const to = n => { d.share = Math.max(0, Math.min(100, n)); draw(); };
    return h('section.kit-side', h('h3', 'Share of the harvest'), P.stepper('Share', d.share, '%', by => to(d.share + by * 5), { least: 0, most: 100, typed: { id: 'kitShare', set: n => to(n ?? d.share) } }),
      h('div.kit-bar', { role: 'img', 'aria-label': `${d.share}% theirs, ${others}% other kitchens, ${Math.max(0, left)}% free` }, h('i', { style: { flex: d.share } }), h('i', { style: { flex: others } }), left > 0 ? h('i', { style: { flex: left } }) : null),
      h('p.kit-mut', left < 0 ? 'More than 100% is promised, so every kitchen gets a little less.' : `Others have ${others}%, and ${left}% is free.`),
      worth ? h('p.kit-worth', h('b', dollars(worth)), ' if they take it all') : null);
  }
  function notes(k) {
    const box = h('textarea', { rows: 2, placeholder: 'Write a note', value: st.words, 'aria-label': `Note to ${k.name}`, oninput: e => { st.words = e.target.value; send.disabled = !st.words.trim(); } });
    const send = P.key('Send', () => { k.notes.push(['you', 'Today', st.words.trim()]); st.words = ''; draw(); }, { shut: !st.words.trim() });
    return h('section.kit-side.kit-notes', h('h3', 'Notes'), h('div', { role: 'log' }, k.notes.length ? k.notes.map(([who, at, words]) => h('p', { 'data-you': who ? '' : null }, words, h('small', at))) : h('p.kit-mut', 'No notes yet.')), h('div.kit-write', box, send));
  }
  const all = new Map(), kindOf = id => all.get(id)?.kind;

  // ── the windows over the page ──
  function told(k, d, list) {
    const save = () => { Object.assign(k, copy(d), { page: true }); st.pop = ''; draw(); };
    return h('div.kit-open.kit-pop', { role: 'dialog', 'aria-label': 'What changes' }, h('header', h('h3', 'What changes'), close(() => { st.pop = ''; })), h('ul', list.map(([name, was, is]) => h('li', h('b', name), h('s', was), P.icon('right'), h('strong', is)))),
      list.some(x => x[0] === 'Share') ? h('p.kit-mut', 'The other kitchens’ pages follow the new share.') : null,
      h('footer', P.key('Update their page', save, { look: 'go' }), P.key('Leave it as it was', () => { st.draft = null; st.pop = ''; draw(); })));
  }
  function share(k) {
    return h('div.kit-open.kit-pop', { role: 'dialog', 'aria-label': 'Share their link' }, h('header', h('h3', 'Share their link'), close(() => { st.pop = ''; })),
      h('p.kit-bubble', 'Hi! Here is your page from Example Farm. Pick what you would use and send it to me.', h('em', `${k.name}’s private link`)),
      h('footer', P.key('Text it', () => {}, { look: 'go' }), P.key('Copy', () => {}, { icon: 'copy' })),
      h('button.kit-row', { type: 'button' }, h('span', h('b', 'Copy the short link'), h('small', 'For a phone that has opened it before')), P.icon('copy')),
      h('button.kit-row', { type: 'button' }, h('span', h('b', 'Turn off their page'), h('small', 'Their requests and notes go with it. It asks first')), P.icon('right')));
  }
  function fresh() {
    const box = h('input', { type: 'text', maxLength: 60, placeholder: 'Restaurant or chef', value: st.name || '', 'aria-label': 'Restaurant or chef', oninput: e => { st.name = e.target.value; } });
    return h('div.kit-open.kit-pop', { role: 'dialog', 'aria-label': 'New kitchen' }, h('header', h('h3', 'New kitchen'), close(() => { KIT.fresh = false; })), box,
      h('footer', P.key('Next: what they see', () => { const name = (st.name || '').trim(); if (!name) return; const k = { id: 'n' + KIT.kitchens.length, name, page: false, asks: [] }; KIT.kitchens.push(k); set(k.id, {}); KIT.fresh = false; st.name = ''; KIT.go(k.id); }, { look: 'go' })));
  }

  // ── the page ──
  function inside() {
    const k = now(), d = st.draft ||= copy(k), live = d.mode === 'live', held = sheet(d), list = L.catalog(App.state.plan, eng, model, d.mode === 'library' ? 'library' : 'planned'), diff = k.page ? changes(k, d) : [], tall = host.scrollTop;
    all.clear(); for (const c of list) all.set(c.id, c);
    const back = () => { st.id = ''; st.draft = null; st.pop = st.open = ''; draw(); }, pop = name => () => { st.open = ''; st.pop = st.pop === name ? '' : name; draw(); };
    const main = !k.page ? P.key('Make their page', () => { Object.assign(k, copy(d), { page: true }); st.pop = 'share'; draw(); }, { look: 'go' }) : diff.length ? P.key(`Save ${diff.length} ${diff.length === 1 ? 'change' : 'changes'}`, pop('told'), { look: 'go' }) : P.key('Share their link', pop('share'), { look: 'white' });
    const over = st.pop === 'told' ? told(k, d, diff) : st.pop === 'share' ? share(k) : null;
    const seen = c => (!live && !d.hidden.includes(c.id)) || (live && held.has(c.id) && !d.hidden.includes(c.id));
    const shown = list.filter(c => d.kinds.includes(c.kind) && plain(c.name).toLowerCase().includes(st.find.toLowerCase())).map(c => ({ c, rank: seen(c) ? 0 : 1 })).sort((a, b) => a.rank - b.rank).map(x => x.c);
    const total = list.filter(c => d.kinds.includes(c.kind) && seen(c)).length;
    const tools = h('div.kit-tools', h('h3', `They see ${total} crops`), h('div', KINDS.map(([id, name]) => { const n = list.filter(c => c.kind === id && (!live || held.has(c.id))).length; return h('button.kit-kind', { type: 'button', 'aria-pressed': String(d.kinds.includes(id)), onclick: () => { d.kinds = d.kinds.includes(id) ? d.kinds.filter(x => x !== id) : [...d.kinds, id]; draw(); } }, name, h('small', String(n))); })),
      h('label.kit-find', P.icon('find'), h('input', { type: 'search', placeholder: 'Find a crop', value: st.find, 'aria-label': 'Find a crop', oninput: e => { st.find = e.target.value; draw(); page.querySelector('.kit-find input').focus(); } })));
    const crops = h('section.kit-sees', tools, h('div.kit-crops', shown.map(c => crop(c, d, held))));
    clear(page);
    if (small()) {
      page.append(P.phoneHead(k.name, { back }), P.phoneTabs(k.name, [['sees', 'What they see'], ['notes', 'Notes']], st.tab, v => { st.tab = v; draw(); }));
      page.append(h('div.kit-in', st.tab === 'notes' ? notes(k) : [h('div.kit-main', main), which(k, d), live ? part(k, d, held) : null, crops]));
      if (over) page.append(over);
    } else {
      page.append(h('header.np-head.kit-inhead', P.key('', back, { icon: 'left', look: 'white', label: 'Back to Kitchens' }), h('h1', k.name), h('span', k.page ? 'Their page is on' : 'No page yet'), h('div.np-keys', main, over)));
      page.append(h('div.kit-in', h('aside', which(k, d), live ? part(k, d, held) : null, notes(k)), crops));
    }
    host.scrollTop = tall;
    const box = page.querySelector('.kit-kinds'); if (box && !small()) { const r = box.getBoundingClientRect(); if (r.bottom > innerHeight - 12) box.dataset.up = ''; if (r.right > innerWidth - 24) box.dataset.left = ''; }
  }
  const board = window.kitDraw;
  function draw() {
    if (st.id) return inside();
    board();
    page.querySelectorAll('.kit-name').forEach((b, i) => { b.onclick = () => KIT.go(KIT.kitchens[i].id); });
    page.querySelectorAll('.kit-kitchen').forEach((row, i) => { if (!KIT.kitchens[i].asks.length) row.querySelector(':scope > div .np-key').onclick = () => KIT.go(KIT.kitchens[i].id); });
    const add = page.querySelector('.np-key .np-icon[data-icon="plus"]').parentElement; add.onclick = () => { KIT.fresh = !KIT.fresh; draw(); };
    if (KIT.fresh) (small() ? page : add.parentElement).append(fresh());
  }
  KIT.go = id => { st.id = id; st.draft = null; st.pop = st.open = st.find = ''; st.tab = 'sees'; draw(); host.scrollTop = 0; };
  window.kitDraw = draw; draw();
})();

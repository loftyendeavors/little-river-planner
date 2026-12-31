/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The fertilizer shelf (#1494), a page of Water: a card for each kind with its bags, the pounds left and what to buy by which day, and beside
 * them what was bought, counted or spread. js/gardenwaterview.js opens the page and draws its head; js/fertshelf.js works it out. */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, P = root.LRFParts, W = root.LRFWaterFeed, D = root.LRFDosatrons, G = root.LRFGardenWater, E = root.LRFEquipment, S = root.LRFFertShelf;
  const { h, s, num } = UI, eng = () => App.state.engine;

  const BLANK = { id: '', name: '', bag: '', n: '', p: '', k: '' };
  const NEW = { bags: '', loose: '', reference: '', lb: '', beds: null, picking: false, day: 'today', when: '', wrong: '' };
  /** The page as it opens. mode: 'delivery', 'count' or 'spread', the last with its garden where one asks. face: what stands in place of the card. */
  const fresh = ({ mode = 'delivery', garden = '', face = '' } = {}) => ({ id: '', mode, garden, face, entry: '', draft: face === 'product' ? { ...BLANK } : null, order: { fills: {}, hand: {}, spare: 0 }, per: null, ...NEW });

  // ── words ──
  const lower = text => text[0].toLowerCase() + text.slice(1), DIGITS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
  const inWords = n => DIGITS[n] || String(n), big = text => text[0].toUpperCase() + text.slice(1);
  const dayWords = (iso, how = { month: 'long', day: 'numeric' }) => root.LRFEngine.s2d(iso).toLocaleDateString('en-US', how);
  const pounds = lb => `${num(lb, lb < 10 ? 1 : 0)} lb`, exact = lb => `${num(lb, 2)} lb`;
  const analysis = p => ([p.n, p.p, p.k].every(v => v != null) ? [p.n, p.p, p.k].map(v => num(v, 2)).join('-') : '');
  const listed = names => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
  /** A name inside a line: "17-5-17" and "Poultry Meal" as they are, "Potassium nitrate" without its capital. */
  const inLine = name => (/^[A-Z][a-z]/.test(name) && !/ [A-Z]/.test(name) ? lower(name) : name);
  const picture = path => root.LRF_BUNDLED?.pictures?.[path] || new URL(path, document.baseURI).href;

  // ── the bags ──
  /** One bag: paper and color cut to its shape, its words, and over them the light of the photograph it is made from. */
  function bag(product, open) {
    const words = S.wordsOn(product), size = Math.min(17, 108 / words.length), at = open ? 63 : 50;
    return h('i.np-w-bag', { 'data-open': String(open) }, h('u'), s('svg', { viewBox: '0 0 80 105' }, open ? null : s('text', { x: 40, y: 23, 'font-size': 5, 'data-on': 'paper' }, 'Fertilizer'),
      s('text', { x: 39, y: at, 'font-size': size }, words), product.bag > 0 ? s('text', { x: 40, y: 95, 'font-size': 8, 'data-on': 'paper' }, `${num(product.bag, 1)} lb`) : null), h('b'));
  }
  function bags(x) {
    const { rows, open } = x.bags || { rows: [x.lb ? 1 : 0], open: false };
    return h('span.np-w-bags', { 'aria-hidden': 'true', 'data-rows': String(rows.length), style: { '--np-across': Math.max(...rows, 1) } },
      rows.map((n, i) => h('span', Array.from({ length: n }, (_, j) => bag(x.product, open && i === rows.length - 1 && j === n - 1)))));
  }

  function page(v, t) {
    const { key, choice, dial, slot, typed, count } = t, f = v.shelf, year = App.planYear(), shelf = S.shelf(eng(), v.book, v.day, year, App.shows()), { kinds } = shelf;
    const x = kinds.find(k => k.id === f.id) || (f.mode === 'spread' ? kinds.find(k => k.says === 'hand') : shelf.first) || kinds[0] || null;
    // the plan can change while the page is open. What was typed for one kind, one bag weight or one garden is never kept for another
    const entered = () => f.bags !== '' || f.loose !== '' || f.lb !== '', edits = f.face === 'product' && f.draft?.id;
    if (f.id && x?.id !== f.id && (entered() || edits)) Object.assign(f, NEW, { face: '', draft: null, wrong: 'That fertilizer is no longer on the shelf, so nothing was written down.' });
    else if (x && f.bags !== '' && f.per !== x.product.bag) Object.assign(f, { bags: '', face: f.face === 'more' ? '' : f.face, wrong: x.product.bag > 0 ? `A bag of it weighs ${exact(x.product.bag)} now. Write the bags again.` : 'Its bag weight is no longer said. Write the pounds instead.' });
    f.per = x?.product.bag ?? null;
    const adding = !x && f.face !== 'product';
    if (adding) Object.assign(f, { face: 'product', draft: null });
    if (x && f.id !== x.id) f.id = x.id;
    const set = change => {
      Object.assign(f, { wrong: '' }, change);
      v.ctx.redraw();
      if (v.phone && 'face' in change) document.getElementById('waterView').scrollTop = 0;   // what opens there takes the whole page
    };
    const put = change => {
      Object.assign(f, { wrong: '' }, change);
      typed();
    };
    const attempt = act => () => {
      try {
        act();
      } catch (error) {
        put({ wrong: error.message });
      }
    };
    const face = to => () => set({ face: to, entry: '' });
    const wrong = () => slot(h('div.np-w-wrong', { role: 'alert' }), () => (f.wrong ? h('p', f.wrong) : null));

    // ── the shelf ──
    const buyWords = k => (k.buy === null ? pounds(k.short) : count(k.buy, 'bag'));
    /** What a card says of its kind, and how much it matters: [words, tone]. */
    function says(k) {
      return { count: ['Not counted yet'], again: ['Count it again', 'amber'], hand: ['Spread by hand'], recipe: ['In no recipe yet'], dose: ['No dose yet'], done: ['No fill left this season'], enough: ['Enough for the season', 'good'],
        holds: [`Enough for ${count(k.holds, 'fill')}${k.even ? '' : ' or more'}`], buy: [`Buy ${buyWords(k)} ${k.now ? 'now' : `by ${dayWords(k.out)}`}`, k.soon ? 'hot' : 'amber'] }[k.says];
    }
    function lead() {
      const { first } = shelf, unknown = kinds.filter(k => k.says === 'count' || k.says === 'again'), open = kinds.filter(k => k.says === 'holds');
      const unsaid = shelf.open.map(d => d.name), undosed = shelf.undosed.map(d => d.name), idle = kinds.some(k => k.says === 'recipe');
      if (first) return [`${first.product.name} runs out first`, v.phone ? `${first.covered ? `After ${count(first.covered, 'fill')}. ` : ''}${says(first)[0]}.` : first.covered ? `after ${count(first.covered, 'fill')}, about ${dayWords(first.out)}` : first.now ? 'there isn’t enough for a fill' : `at its next fill, about ${dayWords(first.out)}`];
      if (!kinds.length) return ['No fertilizer yet', 'Add the first kind and its bag weight.'];
      if (unknown.length) return [unknown.length === kinds.length ? 'Count the shelf first' : `${big(inWords(unknown.length))} ${unknown.length === 1 ? 'kind isn’t' : 'kinds aren’t'} counted`, 'Then it says how long each one lasts.'];
      if (open.length) return ['No day to buy by yet', 'It takes two fills of a tank to know how long one lasts.'];
      if (unsaid.length) return ['A recipe is missing', `Choose on Feed what ${listed(unsaid)} ${unsaid.length === 1 ? 'mixes' : 'mix'}, then it says what to buy by when.`];
      if (undosed.length) return ['The acid has no dose yet', `Say on Feed which water ${listed(undosed)} ${undosed.length === 1 ? 'uses' : 'use'} and what its test says, then it says how long the acid lasts.`];
      if (idle) return ['No recipe yet', 'Set up a Dosatron on Feed, then it says what to buy by when.'];
      return kinds.every(k => k.says === 'hand') ? ['All of it is spread by hand', ''] : ['Enough for the season', ''];
    }
    const card = k => h('button.np-w-kind', { type: 'button', 'data-tone': k.tone, 'aria-pressed': String(!!x && k.id === x.id && f.face !== 'order'), dataset: { hook: 'fs-kind', kind: k.id }, onclick: () => set({ ...NEW, id: k.id, face: ['product', 'order'].includes(f.face) ? '' : f.face, draft: null }) },
      h('span', h('b', v.phone ? k.product.name.replace(/^Potassium /, 'Potass. ') : k.product.name), h('small', { 'data-says': says(k)[1] || null, dataset: { hook: 'fs-says' } }, says(k)[0])),
      h('strong', k.lb === null ? '–' : num(k.lb, k.lb < 10 ? 1 : 0), h('small', 'lb'), k.bags && k.bags.rows.length > 1 ? h('em', count(k.bags.all, 'bag')) : null), bags(k));
    function toBuy() {
      const names = shelf.buy.map(k => `${k.buy === null ? pounds(k.short) : num(k.buy)} of ${inLine(k.product.name)}`);
      return h('p', shelf.buy.length ? [h('b', `To buy this season: ${shelf.bags ? count(shelf.bags, 'bag') : pounds(shelf.buy.reduce((sum, k) => sum + k.short, 0))}`), h('small', listed(names))] : [h('b', 'Nothing to buy yet'), h('small', shelf.open.length || shelf.undosed.length || kinds.some(k => ['holds', 'count', 'again', 'recipe'].includes(k.says)) || kinds.every(k => k.says === 'hand') ? 'as far as is known' : 'The season is covered')]);
    }
    const addKey = () => key('Add a fertilizer', () => set({ face: 'product', draft: { ...BLANK } }), { hook: 'fs-add', look: v.phone ? 'white' : 'quiet', shut: v.shut });
    const orderKey = () => key('See the order', face('order'), { hook: 'fs-order', look: v.phone ? 'white' : null });
    function shelfCard() {
      const [title, note] = lead();
      return h('section.np-card.np-w-shelf', { 'aria-label': 'On the shelf', style: { '--np-bag': `url("${picture('pictures/bag-full.webp')}")`, '--np-bag-color': `url("${picture('pictures/bag-full-color.webp')}")`, '--np-bag-open': `url("${picture('pictures/bag-open.webp')}")`, '--np-bag-open-color': `url("${picture('pictures/bag-open-color.webp')}")` } },
        h('header', { dataset: { hook: 'fs-lead' } }, h('h2', title), note ? h('p', note) : null), kinds.length ? h('div.np-w-kinds', kinds.map(card)) : null,
        v.phone ? null : h('footer', kinds.length ? toBuy() : null, h('div', addKey(), kinds.length ? orderKey() : null)));
    }

    // ── the kind in hand ──
    const back = (name, note) => h('header.np-w-back', key('', face(''), { hook: 'fs-back', icon: 'left', label: 'Back' }), h('p', h('b', name), note ? h('small', note) : null));
    const field = (name, value, change, { hook, words, type = 'number', ...more }) => h('label.np-w-field', h('span', UI.units(name), words ? h('small', words) : null), h('input.np-input', { type, inputmode: type === 'number' ? 'decimal' : null, min: type === 'number' ? 0 : null, step: type === 'number' ? 'any' : null, value: value ?? '', disabled: v.shut, ...more, dataset: { hook }, oninput: e => change(e.target.value) }));
    const figure = (value, words) => h('p', h('b', value), h('small', words));
    /** When it was done: at this press, this time yesterday, or as typed. The page can stand open for hours, so the time it was drawn is not it. */
    function stamp() {
      if (f.day === 'today') return new Date().toISOString();
      const at = f.day === 'yesterday' ? new Date(Date.now() - S.DAY) : new Date(f.when);
      if (!Number.isFinite(+at) || +at > Date.now() + 60000) throw Error('Give a day and time up to now.');
      return at.toISOString();
    }
    const local = at => new Date(at - at.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    const when = () => [choice('When', [['today', 'Today'], ['yesterday', 'Yesterday'], ['earlier', 'Earlier']], f.day, day => set({ day, when: day === 'earlier' ? f.when || local(new Date(Date.now() - 2 * S.DAY)) : '' }), 'fs-day'),
      f.day === 'earlier' ? field('When', f.when, value => put({ when: value }), { hook: 'fs-when', type: 'datetime-local' }) : null];
    const byBag = x?.product.bag > 0, amount = () => (byBag ? (Number(f.bags) || 0) * x.product.bag : 0) + (Number(f.loose) || 0);
    /** How far a weight of the kind in hand goes: over the fills still to come, or in fills where no days are known. */
    function lasts(lb) {
      const at = S.reach(x.product, lb, shelf.tanks);
      if (!at.uses.length) return x.product.bag > 0 ? figure(count(S.bagsOf(x.product, lb).all, 'bag'), 'on the shelf') : null;
      if (at.missing.length || !at.fills) return figure(count(at.holds, 'fill'), at.even ? 'it holds' : 'it holds, or more');
      return at.covered === at.fills ? figure(count(at.fills, 'fill'), 'all covered') : figure(`${at.covered} of ${count(at.fills, 'fill')}`, `until ${dayWords(at.out, { month: 'short', day: 'numeric' })}`);
    }
    function boughtOrCounted() {
      const delivery = f.mode === 'delivery', name = delivery ? 'Bags bought' : 'Bags on the shelf';
      const first = delivery && x.buy || undefined;
      const figures = slot(h('div.np-w-three-figs', { dataset: { hook: 'fs-figures' } }), () => {
        const lb = amount(), before = x.lb;
        if (delivery) return [figure(before === null ? '–' : pounds(before), before === null ? 'not counted' : 'now'), figure(before === null ? pounds(lb) : pounds(before + lb), before === null ? 'in these' : 'with these'), before === null ? null : lasts(before + lb)];
        const off = before === null ? null : lb - before, any = f.bags !== '' || f.loose !== '';
        return [figure(before === null ? '–' : pounds(before), before === null ? 'never counted' : 'as worked out'), figure(any ? pounds(lb) : '–', 'counted'), !any ? null : off === null || Math.abs(off) < 0.05 ? lasts(lb) : figure(pounds(Math.abs(off)), off < 0 ? 'less than that' : 'more than that')];
      });
      return [byBag ? [dial(name, f.bags, 1, bagsNow => Object.assign(f, { bags: bagsNow, wrong: '' }), { unit: slot(h('span'), () => (Number(f.bags) === 1 ? 'bag' : 'bags')), big: true, hook: 'fs-bags', none: '0', first }), delivery ? slot(h('p.np-w-comes'), () => (amount() ? pounds(amount()) : `${num(x.product.bag, 2)} lb each`)) : null]
        : dial(delivery ? 'Pounds bought' : 'Pounds on the shelf', f.loose, 5, loose => Object.assign(f, { loose, wrong: '' }), { unit: 'lb', big: true, hook: 'fs-loose', none: '0' }),
      byBag && !delivery ? h('div.np-w-row', h('p', h('b', 'In a started bag'), h('small', 'Weighed, or your best guess')), dial('Pounds in a started bag', f.loose, 1, loose => Object.assign(f, { loose, wrong: '' }), { unit: 'lb', hook: 'fs-loose', none: '0' })) : null,
      byBag && !delivery ? null : h('hr'), figures, delivery ? when() : null];
    }
    function spread() {
      const gardens = v.ctx.gardens();
      if (!gardens.length) return h('p.np-w-said', 'There is no garden yet to spread it on.');
      const last = W.groups(v.book, 'spread').map(g => g.chosen).sort((a, b) => a.at.localeCompare(b.at)).at(-1), id = gardens.some(g => g.id === f.garden) ? f.garden : (gardens.find(g => g.id === last?.gardenId) || gardens[0])?.id || '';
      if (f.garden && f.garden !== id && f.lb !== '') Object.assign(f, { lb: '', beds: null, wrong: 'That garden is no longer on the farm. Choose where it went, then write the pounds again.' });
      f.garden = id;
      const beds = App.state.plan.beds.filter(b => b.gardenId === id && b.active !== false && eng().isSoilBed(b)), on = f.beds || beds.map(b => b.id), all = on.length === beds.length;
      const words = () => (!beds.length ? 'The whole garden' : all ? (beds.length === 1 ? 'Its one bed' : `All ${beds.length} beds`) : on.length ? `Bed${on.length === 1 ? '' : 's'} ${listed(beds.filter(b => on.includes(b.id)).map(b => String(b.bed)))}` : 'No bed chosen');
      const before = v.ctx.fed(id);
      const rings = slot(h('div.np-w-week-feed', { dataset: { hook: 'fs-goal' } }), () => {
        let after = before;
        if (Number(f.lb) > 0) after = v.ctx.fed(id, W.put(v.book, 'reports', S.spreadRow(v.book, x.product, { gardenId: id, beds: [], lb: f.lb }, { id: 'this spreading', at: new Date().toISOString(), now: '' })));
        return [h('b', after.goal ? 'The year’s goal, with this' : 'Fed this year, with this'), t.rings(after, (k, goal) => h('small', h('b', after.soFar[k] === null ? 'Not known' : num(after.soFar[k], after.soFar[k] && after.soFar[k] < 1 ? 1 : 0)), goal > 0 ? ` of ${num(goal)}` : after.soFar[k] === null ? '' : ' lb/acre'), before), after.doubt ? h('p.np-w-said', after.doubt) : null];
      });
      return [dial('Pounds spread', f.lb, 5, lb => Object.assign(f, { lb, wrong: '' }), { unit: 'lb', big: true, hook: 'fs-lb', none: '0' }),
        h('div.np-w-row', h('p', h('b', 'Garden'), beds.length > 1 ? h('button.np-w-link', { type: 'button', 'aria-expanded': String(f.picking), dataset: { hook: 'fs-beds' }, onclick: () => set({ picking: !f.picking }) }, words()) : h('small', words())), h('select.np-input', { 'aria-label': 'Garden', dataset: { hook: 'fs-garden' }, onchange: e => set({ garden: e.target.value, beds: null }) }, gardens.map(g => h('option', { value: g.id, selected: g.id === id }, g.name)))),
        f.picking && beds.length > 1 ? h('div.np-w-bed-tiles', beds.map(b => h('button', { type: 'button', 'aria-pressed': String(on.includes(b.id)), 'aria-label': `Bed ${b.bed}`, dataset: { hook: 'fs-bed', bed: b.id }, onclick: () => set({ beds: on.includes(b.id) ? on.filter(q => q !== b.id) : [...on, b.id] }) }, h('b', String(b.bed))))) : null, rings, when()];
    }
    const save = attempt(() => {
      const id = App.uid(), stampNow = new Date().toISOString();
      if (f.mode === 'spread') {
        const beds = App.state.plan.beds.filter(b => b.gardenId === f.garden && b.active !== false && eng().isSoilBed(b));
        if (f.beds && !f.beds.length) throw Error('Press the beds it went on.');
        const row = S.spreadRow(v.book, x.product, { gardenId: f.garden, beds: f.beds && f.beds.length < beds.length ? f.beds : [], lb: f.lb }, { id, at: stamp(), now: stampNow });
        if (v.ctx.report(row, `Spread ${exact(Number(f.lb))} of ${inLine(x.product.name)} · ${v.ctx.gardens().find(g => g.id === f.garden).name}`)) set({ ...NEW });
        return;
      }
      const delivery = f.mode === 'delivery', row = S.stockRow(v.book, x.product, f.mode, { bags: f.bags, loose: f.loose, reference: f.reference }, { id, at: delivery ? stamp() : stampNow, now: stampNow }), { lb } = row.items[x.id];
      if (v.ctx.report(row, `${delivery ? 'Bought' : 'Counted'} ${exact(lb)} of ${inLine(x.product.name)}`)) set({ ...NEW });
    });

    // ── what was written down ──
    const gardenWords = id => App.state.plan.gardens.find(g => g.id === id)?.name || 'a former garden';
    const lines = x ? x.stock.rows.slice().reverse() : [];
    const amountWords = lb => (lb === null ? 'a weight not known' : exact(lb));
    function lineWords(r) {
      const chosen = r.group?.chosen;
      if (r.group?.unsettled.length) return 'Two entries disagree. Which is right?';
      if (r.kind === 'refill') return `Filled ${D.one(v.book, D.feedOf(chosen.tankId))?.name || chosen.label}, ${amountWords(r.lb)}`;
      if (r.kind === 'spread') return `Spread ${amountWords(r.lb)}, ${gardenWords(chosen.gardenId)}`;
      return `${r.kind === 'count' ? 'Counted' : 'Bought'} ${amountWords(r.lb)}`;
    }
    const dayOf = (r, how) => (W.hasTime(r.at) ? dayWords(E.farmDayOf(r.at, E.farmTimeZone(App.state.plan)), how) : 'No day');
    const reportWords = r => [exact(r.items[x.id]?.lb || 0), r.bagLb ? `${count(r.bags, 'bag')}${r.loose ? ` and ${exact(r.loose)}` : ''}` : '', r.reference || '', r.kind === 'spread' && r.beds.length ? `beds ${listed(r.beds.map(id => String(eng().bedOf(id)?.bed ?? '?')))}` : ''].filter(Boolean).join(', ');
    const dayWordsAt = at => new Date(at).toLocaleString('en-US', { timeZone: E.farmTimeZone(App.state.plan), month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    function entryMore(r) {
      if (!r.group) return h('p', 'Written down before the shelf was kept this way.');
      const { group } = r, { chosen } = group, both = G.apart(v.book, group), keep = (q, words) => key(words, () => v.ctx.save(G.accept(v.book, group, q.id), `Kept: ${reportWords(q)}`), { hook: 'fs-accept', look: 'white', shut: v.shut });
      if (group.unsettled.length) return h('div.np-w-which', group.reports.map(q => keep(q, group.reports.some(o => o !== q && reportWords(o) === reportWords(q)) ? `${reportWords(q)}, ${dayWordsAt(q.at)}` : reportWords(q))), both && r.kind !== 'count' ? key(`Both, two ${{ delivery: 'deliveries', refill: 'fills', spread: 'spreadings' }[r.kind]}`, () => v.ctx.save(both, 'Both kept'), { hook: 'fs-both', look: 'white', shut: v.shut }) : null);
      const facts = [reportWords(chosen), r.balance === null ? '' : `${exact(r.balance)} left after it`];
      return [h('p', facts.filter(Boolean).join('. ')), h('div.np-w-which', group.reports.filter(q => q.id !== chosen.id && v.book.review?.[q.id] === 'same').map(q => keep(q, `Use the other: ${reportWords(q)}`)),
        key('Take it back', () => v.ctx.save(G.without(v.book, group), 'Taken back'), { hook: 'fs-take-back', look: 'white', shut: v.shut }))];
    }
    const entryRow = r => {
      const on = f.entry === r.id;
      return h('div.np-w-entry', { 'data-open': String(on), dataset: { entry: r.id, kind: r.kind } }, h('button', { type: 'button', 'aria-expanded': String(on), dataset: { hook: 'fs-entry' }, onclick: () => set({ entry: on ? '' : r.id }) }, h('b', lineWords(r)), h('span', dayOf(r, { month: 'short', day: 'numeric' })), P.icon(on ? 'up' : 'right')), on ? h('div', entryMore(r)) : null);
    };
    const historyFace = () => [back(x.product.name, x.lb === null ? 'Its balance isn’t known' : `${exact(x.lb)} left`), x.stock.timing ? h('p.np-w-said', 'Something was written down for the minute of the last count. Count it again, or take one of them back.') : x.stock.uncertain ? h('p.np-w-said', 'A fill since the last count has no weight. A new count puts it right.') : x.stock.balance < 0 ? h('p.np-w-said', 'More was used than was ever there. A new count puts it right.') : null,
      lines.length ? h('div.np-w-entries.np-w-kept', { 'aria-label': 'Everything written down' }, lines.map(entryRow)) : h('p.np-w-said', 'Nothing is written down yet.')];
    function lately() {
      const asks = lines.find(r => r.group?.unsettled.length), shown = [...new Set([asks, ...lines].filter(Boolean))].slice(0, 2);
      return h('div.np-w-lately', shown.map(r => h('button', { type: 'button', dataset: { hook: 'fs-line', kind: r.kind }, onclick: () => set({ face: 'history', entry: r.id }) }, h('b', lineWords(r)), h('span', dayOf(r)))), lines.length > 2 ? key(`All ${lines.length} entries`, face('history'), { hook: 'fs-all', look: 'quiet' }) : null);
    }

    // ── a kind's own figures ──
    function productFace() {
      const draft = f.draft || (f.draft = x && !adding ? { id: x.id, was: JSON.stringify(x.product), name: x.product.name, bag: x.product.bag ?? '', n: x.product.n ?? '', p: x.product.p ?? '', k: x.product.k ?? '' } : { ...BLANK }), of = (name, k, more) => field(name, draft[k], value => {
        draft[k] = value;
        put({});
      }, more);
      const keep = attempt(() => {
        const before = v.book.products?.[draft.id];
        if (draft.id && JSON.stringify(before) !== draft.was) throw Error('This fertilizer was changed on another device. Go back and open it again.');
        const row = { ...before, ...W.product(draft.id || App.uid(), draft) };
        if (row.name !== before?.name && kinds.some(k => k.id !== row.id && k.product.name.trim().toLowerCase() === row.name.toLowerCase())) throw Error('Another fertilizer has that name.');
        if (v.ctx.save(W.put(v.book, 'products', row), `${row.name} saved`)) set({ ...NEW, id: row.id, face: '', draft: null });
      });
      return [kinds.length ? back(draft.id ? draft.name || 'Fertilizer' : 'Add a fertilizer', 'As the label says it') : h('header.np-w-named', h('b', 'Add a fertilizer'), h('small', 'As the label says it')),
        h('div.np-w-about', of('Name', 'name', { hook: 'fs-name', type: 'text' }), of('A bag weighs, lb', 'bag', { hook: 'fs-bag', words: 'Empty if it isn’t in bags' }), of('Nitrogen, %', 'n', { hook: 'fs-n' }), of('Phosphate, %', 'p', { hook: 'fs-p' }), of('Potash, %', 'k', { hook: 'fs-k' })),
        h('footer', wrong(), key('Save', keep, { hook: 'fs-product-save', look: 'go', big: true, shut: v.shut }))];
    }

    // ── the order ──
    function orderFace() {
      const plan = f.order, fillsOf = tank => plan.fills[tank.id] ?? (tank.missing ? '' : tank.fills.length);   // only what was typed is kept: the rest follows the shelf
      const list = () => S.order(shelf, { ...plan, fills: Object.fromEntries(shelf.tanks.map(tank => [tank.id, fillsOf(tank)])) }), says = k => (k.bags === null ? (k.short === null ? 'Count it first' : pounds(k.short)) : k.bags ? count(k.bags, 'bag') : 'Enough');
      const bought = slot(h('div.np-w-order', { dataset: { hook: 'fs-order-list' } }), () => {
        const all = list();
        return all.length ? all.map(k => h('p', h('b', k.product.name), h('strong', says(k)), h('small', `${exact(k.need)} to use${k.lb === null ? '' : `, ${exact(k.lb)} here`}`))) : h('p.np-w-said', 'Say how many fills are still to come.');
      });
      const whole = value => (value === '' ? '' : Math.max(0, Math.round(value)));
      const download = () => {
        const all = list(), named = shelf.tanks.filter(tank => fillsOf(tank) > 0), byHand = kinds.filter(k => Number(plan.hand[k.id]) > 0);
        const text = [`Fertilizer order, ${year}`, `Made ${dayWords(v.day, { month: 'long', day: 'numeric', year: 'numeric' })}${plan.spare ? `, with ${num(plan.spare)}% to spare` : ''}`, '', 'To buy', ...(all.length ? all.map(k => `${k.product.name}: ${says(k)}${k.bags && k.product.bag ? ` of ${num(k.product.bag, 2)} lb` : ''} (${exact(k.need)} to use, ${k.lb === null ? 'not counted' : `${exact(k.lb)} on the shelf`})`) : ['Nothing']),
          '', 'Fills still to come', ...(named.length ? named.map(tank => `${tank.tank}: ${fillsOf(tank)}, each ${listed(Object.values(tank.items).map(i => `${exact(i.lb)} of ${i.name}`))}`) : ['None']), '', 'To spread by hand', ...(byHand.length ? byHand.map(k => `${k.product.name}: ${exact(Number(plan.hand[k.id]))}`) : ['None'])].join('\n');
        const url = URL.createObjectURL(new Blob([`${text}\n`], { type: 'text/plain;charset=utf-8' }));
        h('a', { href: url, download: `fertilizer-order-${year}.txt` }).click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      };
      const row = (name, note, ...right) => h('div.np-w-row', h('p', h('b', name), note ? h('small', note) : null), right);
      return [back('The order', `What the rest of ${year} takes`), bought, shelf.tanks.length || shelf.open.length || shelf.undosed.length ? h('h3', 'Fills still to come') : null, shelf.open.map(d => row(d.name, 'No recipe is chosen for it yet')), shelf.undosed.map(d => row(`${d.name}, acid`, 'No dose until its water is tested')),
        shelf.tanks.map(tank => row(tank.tank, tank.missing === 'beds' ? 'Nothing says what it feeds' : tank.missing ? 'How long a fill lasts isn’t known' : tank.days ? `One every ${count(tank.days, 'day')}` : '', dial(`Fills of ${tank.tank}`, fillsOf(tank), 1, n => (plan.fills[tank.id] = whole(n)), { hook: 'fs-fills', none: '–' }))),
        h('h3', 'To spread by hand'), kinds.map(k => row(k.product.name, '', dial(`Pounds of ${k.product.name} to spread`, plan.hand[k.id] ?? '', 5, lb => (plan.hand[k.id] = Math.max(0, lb || 0)), { unit: 'lb', hook: 'fs-hand', none: '0' }))),
        row('To spare', 'On top of what is needed', dial('Percent to spare', plan.spare, 5, spare => (plan.spare = Math.min(100, Math.max(0, spare || 0))), { unit: '%', hook: 'fs-spare', none: '0' })), h('footer', key('Download the list', download, { hook: 'fs-download', look: 'go', big: true }))];
    }

    // ── the page ──
    function handFace() {
      const users = x.uses.map(tank => tank.dosatron).filter((id, i, all) => all.indexOf(id) === i), one = users.length === 1 && D.one(v.book, users[0]).name, facts = [analysis(x.product) === x.product.name ? '' : analysis(x.product), x.product.bag > 0 ? `${num(x.product.bag, 2)} lb bags` : 'Bag weight not said'].filter(Boolean).join(', ');
      const gaps = x.says === 'holds' || (x.says === 'buy' && x.missing.length) ? x.missing : [], why = gaps.length ? `No fills to come are counted for ${listed([...new Set(gaps.map(tank => tank.name))])}: ${gaps.every(tank => tank.missing === 'beds') ? 'nothing says what it feeds' : 'how long a fill lasts isn’t known yet'}.` : '';
      const modes = choice('What to write down', [['delivery', 'Bought'], ['count', 'Counted'], ['spread', 'Spread']], f.mode, mode => set({ ...NEW, mode }), 'fs-mode');
      return [v.phone ? h('header.np-w-named', h('div', h('b', x.product.name), h('small', says(x)[0])), key('Edit', () => set({ face: 'product', draft: null }), { hook: 'fs-edit', look: 'quiet' }))
        : h('header.np-w-named', h('div', h('b', x.product.name), h('small', `${facts}.${users.length ? ` ${one || `${big(inWords(users.length))} Dosatrons`} use${one ? 's' : ''} it.` : ''}`)), key('Edit', () => set({ face: 'product', draft: null }), { hook: 'fs-edit', look: 'quiet' })),
      modes, f.mode === 'spread' ? spread() : boughtOrCounted(), why ? h('p.np-w-said', { dataset: { hook: 'fs-gaps' } }, why) : null, f.mode === 'spread' ? null : lately()];
    }
    const more = () => (f.mode === 'delivery' ? key(byBag ? 'Loose pounds, invoice line' : 'Invoice line', face('more'), { hook: 'fs-more', look: 'quiet' }) : null);
    const moreFace = () => [back('More about it', 'Kept when you save'), h('div.np-w-about', byBag ? field('Loose, lb', f.loose, value => put({ loose: value }), { hook: 'fs-loose', words: 'On top of the full bags' }) : null, field('Invoice line', f.reference, value => put({ reference: value }), { hook: 'fs-reference', type: 'text', words: 'Two reports of one delivery meet by it' })), h('footer', key('Done', face(''), { hook: 'fs-more-done', big: true }))];
    const faces = { more: moreFace, history: historyFace, product: productFace, order: orderFace }, inFace = faces[f.face], saveKey = () => key('Save', save, { hook: 'fs-save', look: 'go', big: true, shut: v.shut });
    const panel = (...inside) => h('section.np-card.np-w-side.np-w-beside', { 'aria-label': x && !['product', 'order'].includes(f.face) ? x.product.name : f.face === 'order' ? 'The order' : 'A fertilizer', dataset: { face: f.face || f.mode } }, inside);
    if (!v.phone) return h('div.np-w-two', shelfCard(), panel(inFace ? inFace() : [handFace(), h('footer', wrong(), saveKey(), more())]));
    if (inFace && kinds.length) return [panel(inFace())];
    return [shelfCard(), panel(inFace ? inFace() : [handFace(), more()]), inFace ? null : h('div.np-w-which', orderKey(), addKey()), inFace ? null : h('footer.np-w-foot', wrong(), saveKey())];
  }
  /** One step back within the page, out of what stands in place of the card. */
  const back = f => Object.assign(f, { face: '', entry: '', draft: null, wrong: '' });
  /** The way here from the Nursery's supplies: what to buy first, and the key that opens the shelf. Nothing where Water is off. */
  function door() {
    if (!root.LRFWaterView.on()) return null;
    const day = E.farmDayOf(Date.now(), E.farmTimeZone(App.state.plan)), { first } = S.shelf(eng(), App.state.plan.lrfNext?.waterFeed || {}, day, App.planYear(), App.shows());
    return h('button.np-card.np-sup-door', { type: 'button', dataset: { hook: 'fs-door' }, onclick: () => root.LRFWaterView.openShelf() },
      h('span', h('b', 'Fertilizer'), h('small', first ? `${first.product.name} runs out first, ${first.now ? 'now' : `about ${dayWords(first.out)}`}` : 'Kept with Water and feed')), root.LRFParts.icon('right'));
  }
  root.LRFFertShelfView = { fresh, page, back, door };
})(window);

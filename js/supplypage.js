/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The Nursery's Supplies (#1301): what the season uses of trays, rockwool, pots, crates and potting mix, less what is on hand. Each supply is
 * drawn as it is, with its own number of cells, and every bag of mix is one mark in the pile beside them. The counts are js/nursery.js's;
 * what the grower types here is kept beside the plan (App.setSupply), each figure one step that can be undone.
 * On a phone it is the list to buy from, and one window for what is on hand.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, P = root.LRFParts, N = root.LRFNursery, Bench = root.LRFBench;
  const { h, s, num, clear, day } = UI;
  const FIRST = 6;      // things to buy on a phone before the rest are asked for
  const CASES = 5;      // cases drawn beside their words
  const PILE = 120;     // marks in the pile at the most: beyond it one mark stands for several bags
  const plural = (n, one) => `${num(n)} ${one}${n === 1 ? '' : 's'}`;
  const cuft = n => num(n, n > 0 && n < 0.1 ? 3 : 2);
  const undo = { label: 'Undo', run: App.undo };
  const phone = () => P.onPhone();

  // whether a phone shows everything there is to buy; the window that is open; a bag size changed while bags are on hand
  let all = false, box = null, bagNotice = null;

  const own = () => (App.state.plan.lrfNext || {}).supplies || null;
  const model = () => N.supplies(App.seenEngine(), App.planYear(), own(), Bench.figures());

  // ── the pictures ──
  const block = (x, y, w, t) => `M${x.toFixed(2)} ${y.toFixed(2)}h${w.toFixed(2)}v${t.toFixed(2)}h${(-w).toFixed(2)}z`;
  /** A 10 by 20 tray lies twice as wide as it is deep, so its cells do too. */
  function cellsPath(cells) {
    const deep = Math.max(1, Math.round(Math.sqrt(cells / 2))), wide = Math.max(1, Math.round(cells / deep)), w = 64 / wide, t = 32 / deep;
    return Array.from({ length: wide * deep }, (_, i) => block(4 + (i % wide) * w + w * 0.12, 4 + Math.floor(i / wide) * t + t * 0.12, w * 0.76, t * 0.76)).join('');
  }
  /** The rims of the pots a carrying tray holds, as rounds. */
  const roundsPath = pots => Array.from({ length: pots }, (_, i) => `M${7 + (i % 5) * 13} ${4 + (Math.floor(i / 5) + 0.5) * (96 / pots * 5 / 3)}a3.6 3.6 0 1 0 7.2 0a3.6 3.6 0 1 0-7.2 0`).join('');
  function picture(r) {
    const part = (name, d) => s('path', { d, 'data-part': name }), body = kind => s('rect', { x: 1, y: 1, width: 70, height: 38, rx: 4, 'data-part': kind });
    const cells = +(/^tray-(\d+)/.exec(r.id) || [])[1] || (r.id === 'rockwool' ? +(/(\d+) cells/.exec(r.name) || [])[1] || 98 : 0);
    let inside;
    if (r.id === 'mix') inside = [part('paper', 'M20 6q16-4 32 0l3 30q-19 4-38 0z'), part('label', 'M25 15h22v11h-22z')];
    else if (r.id === 'rockwool') inside = [body('wool'), part('hole', cellsPath(cells))];
    else if (cells) inside = [body('tray'), part('soil', cellsPath(cells))];
    else if (/^pot-/.test(r.id)) inside = [part('clay', 'M22 12h28l-4 26h-20z'), part('rim', 'M19 5h34v8h-34z')];
    else if (r.pockets) inside = [body('tray'), part('clay', roundsPath(r.pockets))];
    else if (r.crates) inside = [part('soil', 'M6 5h60v8h-60z'), part('slat', 'M3 10h66v8h-66zM3 20h66v8h-66zM3 30h66v8h-66z')];
    else inside = [body('tray'), part(r.id === 'open-holes' ? 'bare' : 'soil', 'M5 5h62v30h-62z'), r.id === 'open-holes' ? part('hole', cellsPath(32)) : null];
    return s('svg', { class: 'np-sup-pic', viewBox: '0 0 72 40', 'aria-hidden': 'true' }, inside);
  }

  // ── the words ──
  const nameOf = r => (r.id === 'live-unsaid' ? 'Live tray' : r.name);
  /** How a supply is counted, in as few words as say it: "25 filled, thrown out after", "2 at once, on Apr 30". */
  function howOf(r) {
    if (r.id === 'live-unsaid') return `${num(r.need)} go out to kitchens, cells not set`;
    const said = r.how.filter(x => !x.aside || x.on).map(x => {
      const words = x.text.replace(' over the season', '').replace(', and thrown out', ', thrown out').replace('in use at once, at the most', 'at once').replace('go out as live trays', 'go out to kitchens');
      return `${num(x.n)} ${words}${x.on ? `, on ${day(x.on)}` : ''}`;
    });
    // the pots a tray holds is said while nobody has said it; where the benches still count by another size, so is their count
    if (r.benches) said.push(`Counted at ${r.pockets} pots a tray; Benches counts ${num(r.benches.n)}, at ${r.benches.per}. Say which yours hold`);
    else if (r.assumed) said.push(`Counted at ${r.pockets} pots a tray until you say`);
    return said.join('. ');
  }
  /** What a supply's name opens, where its count hangs on a figure kept on another page. */
  const opens = r => (r.pockets ? { label: `${nameOf(r)}: set how many pots it holds`, hook: 'supply-carrier-setting', go: () => root.LRFCropView.open('farm', { focus: 'farm|carrier' }) }
    : r.id === 'live-unsaid' ? { label: 'Live tray: say how many cells, on Live trays', hook: 'supply-live-cells', go: () => root.LRFTraysView.open('live') } : null);

  // ── what is typed ──
  /**
   * One figure of the grower's in its box. shown: what was typed before, '' where the box holds a round figure in gray or nothing.
   * save(text) keeps it and says what App.setSupply says; said(text) is the message for it.
   */
  function box_(label, { shown, hint = '0', step, min = 0, max = 1000000, unit, words, field, hook, title, save, said }) {
    const input = h('input', { type: words ? 'text' : 'number', min: words ? null : min, max: words ? null : max, step: words ? null : step, maxLength: words ? 80 : null, value: shown, placeholder: hint, 'aria-label': label, title,
      inputMode: words ? 'text' : step === 1 ? 'numeric' : 'decimal', dataset: { ...(field ? { f: field } : {}), ...(hook ? { hook } : {}) } });
    const back = () => {
      input.value = shown;
    };
    input.addEventListener('focus', () => input.select());
    input.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        e.preventDefault();
        back();
      }
      if (e.key === 'Enter' || e.key === 'Escape') input.blur();
    });
    input.addEventListener('change', () => {
      const text = input.value.trim();
      if (text === shown || (!words && text !== '' && shown !== '' && +text === +shown)) return;
      // kept once the next box has the focus, so the redraw gives it back and nothing typed there is lost
      root.setTimeout(() => {
        const done = save(text);
        if (!done) back();
        else if (done.changed && !box) UI.toast(said(text), undo);   // a message can't be pressed over the phone's window, where the box itself shows what is kept
      });
    });
    return h('label.np-sup-box', { 'data-words': !!words }, input, unit ? h('small', unit) : null);
  }
  const onHand = r => box_(`${nameOf(r)}: on hand`, { shown: r.have ? String(r.have) : '', step: 1, field: 'have', save: text => App.setSupply('have', r.id, text), said: text => `${nameOf(r)}: ${num(+text || 0)} on hand` });
  const mixEach = r => box_(`${nameOf(r)}: cubic feet of mix one takes`, { shown: r.mixOwn ? String(r.mixEach) : '', hint: r.mixDefault != null ? cuft(r.mixDefault) : '—', step: 'any', field: 'mix',
    title: [r.mixOwn ? '' : r.mixDefault != null ? 'A round figure to start from: type your own over it.' : 'Not counted until you type a figure.', r.perBag ? `One bag fills about ${num(r.perBag)}.` : ''].filter(Boolean).join(' '),
    save: text => App.setSupply('mix', r.id, text),
    said: text => `${nameOf(r)}: ${text === '' ? (r.mixDefault != null ? `back to ${cuft(r.mixDefault)} cu ft of mix each` : 'no figure for mix') : +text === 0 ? 'no mix counted' : `${cuft(+text)} cu ft of mix each`}` });
  const bagsOnHand = m => box_('Potting mix: bags on hand', { shown: m.have ? String(m.have) : '', step: 'any', field: 'have', unit: 'bags', save: text => App.setSupply('have', 'mix', text),
    said: text => `Potting mix: ${num(+text || 0, 2)} ${+text === 1 ? 'bag' : 'bags'} on hand` });
  /** A new bag size leaves the mix on hand as it was in cubic feet. The bags may have been the new size all along, so a line under the box offers that. */
  function setBag(m, text) {
    const was = bagNotice, to = text === '' ? N.BAG_CUFT : Math.round(+text * 100) / 100, stock = m.haveCuFt > 0 && m.have > 0;
    bagNotice = stock && to >= 0.1 && to <= 100 && Math.abs(to - m.bag) > 1e-9 ? { bags: m.have, cuFt: m.haveCuFt, to, plan: null } : null;
    const done = App.setSupply('bagCuFt', null, text);
    if (!done || !done.changed) bagNotice = was;
    return done;
  }
  const bagSize = m => box_('Potting mix bag or bale size in cubic feet', { shown: m.bagOwn ? String(m.bag) : '', hint: String(N.BAG_CUFT), step: 'any', min: 0.1, max: 100, unit: 'cu ft', hook: 'supply-bag-size', title: 'Loose cubic feet in a bag or a pressed bale, such as 2.8, 3.8 or 6.5',
    save: text => setBag(m, text), said: text => (text ? `Potting mix bag size set to ${num(+text, 2)} cu ft.` : `Potting mix bag size back to ${N.BAG_CUFT} cu ft.`) });
  const blend = m => box_('Potting mix name', { shown: m.productOwn ? m.product : '', hint: N.BAG_NAME, words: true, hook: 'supply-blend', save: text => App.setSupply('bagName', null, text),
    said: text => (text ? `Potting mix set to ${text}.` : `Potting mix name back to ${N.BAG_NAME}.`) });
  /** The line under the bag size, until the plan changes again. */
  function kept(m) {
    if (bagNotice && !bagNotice.plan) bagNotice.plan = App.state.plan;
    if (bagNotice && (bagNotice.plan !== App.state.plan || Math.abs(m.bag - bagNotice.to) > 1e-9)) bagNotice = null;
    if (!bagNotice) return null;
    const { bags, cuFt, to } = bagNotice, words = num(bags, 2) + (bags === 1 ? ' bag' : ' bags');
    return h('p.np-sup-kept', { role: 'status', dataset: { hook: 'supply-bag-kept' } }, h('span', `${words} on hand kept as ${cuft(cuFt)} cu ft`), P.key(`They are ${num(to, 2)} cu ft bags too`, () => {
      bagNotice = null;
      const done = App.setSupply('have', 'mix', String(bags));
      if (done && done.changed) UI.toast(`Potting mix: ${words} on hand set to ${cuft(Math.round(bags * to * 100) / 100)} cu ft (${num(to, 2)} cu ft each).`, undo);
    }, { hook: 'supply-bag-reinterpret' }));
  }

  // ── the cards ──
  const casesOf = r => (r.pack ? h('span.np-sup-cases', h('span', { 'aria-hidden': 'true' }, Array.from({ length: Math.min(r.pack.n, CASES) }, () => h('i'))), `${plural(r.pack.n, 'case')} of ${r.pack.size}`) : null);
  function table(sup) {
    const cell = (is, ...inside) => h('td', { 'data-is': is }, inside), name = r => [h('b', nameOf(r)), h('small', { 'data-is': 'how' }, howOf(r))];
    const rows = sup.rows.map(r => {
      const to = opens(r);
      return h('tr', { dataset: { supply: r.id } },
        cell('name', h('div', picture(r), to ? h('button', { type: 'button', title: to.label, dataset: { hook: to.hook }, onclick: to.go }, h('span', name(r)), P.icon('right')) : h('p', name(r)))),
        cell('need', num(r.need)), cell('have', onHand(r)), cell('buy', r.buy ? num(r.buy) : h('span', { title: 'Enough on hand' }, '—')), cell('cases', casesOf(r)),
        cell('each', r.fills > 0 ? mixEach(r) : null), cell('mix', r.fills > 0 && r.mixCuFt != null ? (r.mixCuFt > 0 && r.mixCuFt < 10 ? cuft(r.mixCuFt) : num(r.mixCuFt, 1)) : null));
    });
    const th = words => h('th', { scope: 'col' }, UI.units(words));
    return h('section.np-card.np-sup-table', h('table', h('thead', h('tr', th('Supply'), th('Needed'), th('On hand'), th('To buy'), th('In cases'), th('Mix each'), th('Mix, cu ft'))), h('tbody', rows)));
  }
  /** Where the bags of the season go: a mark for each, those on hand pale. */
  function pile(m) {
    const per = Math.ceil(m.bags / PILE), marks = n => Math.round(n / per), total = Math.ceil(m.bags / per), crates = Math.min(total, marks(m.crates.cuFt / m.bag)), here = Math.min(total, Math.floor(m.have / per));
    const key = (kind, words) => h('span', { 'data-kind': kind }, words);
    return [h('div.np-sup-pile', { 'aria-hidden': 'true' }, Array.from({ length: total }, (_, i) => h('i', { 'data-kind': i < here ? 'here' : i < total - crates ? 'trays' : 'crates' }))),
      h('p.np-sup-kinds', here ? key('here', 'On hand') : null, total > crates ? key('trays', 'Trays and pots') : null, crates ? key('crates', 'Crates') : null, per > 1 ? h('small', `One mark is ${num(per)} bags`) : null)];
  }
  function mixCard(m, small) {
    const need = m.need > 0 && m.need < 10 ? cuft(m.need) : num(m.need, 0), crates = m.crates.cuFt > 0 ? num(m.crates.cuFt, m.crates.cuFt < 10 ? 2 : 0) : '';
    const said = !m.of ? 'Nothing in this plan takes mix.' : !m.counted ? 'Type how much mix one of each takes, and it is added up here.'
      : [h('span', { 'data-is': 'need' }, `${need} cu ft`), m.have > 0 ? ` in ${plural(m.bags, 'bag')} for the season` : '', crates ? `. ${crates} of it is for crates` : '', small ? `. A bag is ${num(m.bag, 2)} cu ft of ${m.product}` : ''];
    const line = (words, el) => h('div.np-sup-line', h('span', words), el);
    return h('section.np-card.np-sup-mix', { dataset: { supply: 'mix' } }, h('header', h('h3', 'Potting mix')),
      h('p', m.counted ? h('output', { 'data-is': 'buy' }, m.buy > 0 ? plural(m.buy, 'bag') : 'None to buy') : null, h('small', said)),
      m.counted && m.bags ? pile(m) : null,
      m.missing.length ? h('p.np-sup-missing', `Not counted, for want of a figure: ${m.missing.map(x => (/not set$/.test(x) ? 'Live tray' : x)).join(', ')}`) : null,
      small || !m.of ? null : [line('A bag holds', bagSize(m)), kept(m), line('Blend', blend(m)), line('On hand', bagsOnHand(m))]);
  }
  function washCard(sup) {
    const flip = () => {
      const done = App.setSupply('reuseTrays', null, !sup.reuseTrays);
      if (done && done.changed) UI.toast(sup.reuseTrays ? 'Plug trays and pots are counted once for every filling.' : 'Plug trays and pots are counted at the most in use on one day.', undo);
    };
    return h('section.np-card.np-sup-wash', { dataset: { hook: 'supply-reuse' } }, h('p', h('b', 'Wash and use trays and pots again'), h('small', sup.reuseTrays ? 'Counted at the most in use on one day' : 'Now each is used once and thrown out')), P.toggle('Wash and use trays and pots again', flip, sup.reuseTrays));
  }

  // ── on a phone ──
  function buyCard(sup) {
    const list = sup.rows.filter(r => r.buy > 0), rows = all ? list : list.slice(0, FIRST);
    return h('section.np-card.np-sup-list', h('header', h('h3', 'To buy'), h('span', list.length ? plural(list.length, 'thing') : 'Nothing')),
      h('ul', rows.map(r => h('li', { dataset: { supply: r.id } }, picture(r), h('p', h('b', nameOf(r)), h('small', [r.have ? `${num(r.have)} on hand` : '', r.pack ? `${plural(r.pack.n, 'case')} of ${r.pack.size}` : '', !r.have && !r.pack ? howOf(r) : ''].filter(Boolean).join(', '))), h('b', { 'data-is': 'buy' }, num(r.buy))))),
      list.length > rows.length ? P.key(`${num(list.length - rows.length)} more`, () => {
        all = true;
        root.LRFTraysView.render();
      }) : null);
  }
  function shut() {
    if (!box) return;
    const { el } = box;
    box = null;
    el.close();
    el.remove();
  }
  /** What is on hand, a box for each thing: the one thing a phone is asked to write down here. */
  function haveWindow() {
    shut();
    const body = h('div.np-sup-window'), el = P.sheet('What I have', { note: h('small', 'What you type comes off “To buy”'), close: shut, hook: 'supply-have' }, body);
    box = { el, paint: () => {
      const had = body.contains(document.activeElement) && document.activeElement.getAttribute('aria-label'), sup = model(), line = (r, field) => h('div.np-sup-line', { dataset: { supply: r.id } }, picture(r), h('span', nameOf(r)), field);
      clear(body).append(...sup.rows.map(r => line(r, onHand(r))), ...(sup.mix.of ? [line({ id: 'mix', name: 'Potting mix' }, bagsOnHand(sup.mix))] : []));
      const again = had && [...body.querySelectorAll('input')].find(x => x.getAttribute('aria-label') === had);
      if (again) again.focus({ preventScroll: true });
    } };
    document.body.append(el);
    box.paint();
    el.showModal();
  }

  // ── the page ──
  const head = () => ({ keys: [h('span.np-note', 'for the season')] });
  function draw(host) {
    const sup = model(), small = phone(), page = h('div.np.np-sup', { id: 'bnSupplies', 'data-phone': small }), door = root.LRFFertShelfView.door();
    if (small) page.append(P.phoneHead('Nursery', { note: 'Supplies for the season' }));
    if (!sup.any) page.append(h('section.np-card.np-sup-none', h('h3', 'Nothing to count yet'), h('p', App.shows().towers ? 'Nothing in this plan is raised in a tray, a sheet or a pot.' : 'Nothing in this plan is raised in a tray or a pot.')), ...[door].filter(Boolean));
    else if (small) page.append(buyCard(sup), mixCard(sup.mix, true), washCard(sup), ...[door].filter(Boolean), P.key('I have some', haveWindow, { look: 'white', big: true, hook: 'supply-have-some' }));
    else page.append(table(sup), h('div.np-sup-side', mixCard(sup.mix), washCard(sup), door));
    host.append(page);
    if (box) box.paint();
  }
  root.LRFSupplyPage = { draw, head, forget: () => {
    shut();
    all = false;
  } };
})(window);

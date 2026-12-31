/* "Invoice Names" drawn in full: the invoice first. Laid over the planner's own Invoices page, or alone (alone.py). A drawing: nothing is
   sent anywhere, and every answer of QuickBooks is made up here.
   INV.set({ page: 'bills' | 'names', stage: 'first' | 'making' | 'stopped' | 'settled', side, all, asks, later, open, at }) */
(() => {
  const { kinds, crops, order } = window.NAMES, P = window.LRFParts, h = window.LRFUI.h, base = window.PHOTOS || {};
  const phone = () => P.onPhone(), flagged = crops.filter(c => c.short);
  let n = crops.length;
  const at = { page: 'names', stage: 'first', side: 'new', all: false, asks: false, open: null, where: '', done: 0, later: false };
  const NEW = [{ kind: 'veg', planner: 'Ground cherry', name: 'Ground cherries', unit: 'pint' }, { kind: 'veg', planner: 'Radicchio', name: 'Radicchio', unit: 'head' }];
  const other = { planner: 'Cucumber (trellised)', theirs: 'Cukes' };   // a name somebody typed over in QuickBooks
  const cash = v => '$' + v.toFixed(2), full = c => `${c.name} (${c.unit})`;
  const pic = c => c.photo && base[c.photo] ? h('span.inv-pic', { style: `background-image:url(${base[c.photo]})` }) : h('span.inv-pic', c.name[0]);
  const set = change => { Object.assign(at, change); draw(); };
  const shut = () => ({ open: null, where: '' });

  /* A name typed over where it stands. The invoice beside it follows letter by letter. A colon would make a sub-item in QuickBooks, so none is
     taken; two crops can't share one name and unit. */
  function typing(c) {
    const was = c.name, id = 'inv-why';
    const why = h('small.inv-why', { id, role: 'status' }), save = P.key('Save', () => keep(), { look: 'go' });
    const box = h('input', { value: c.name, maxlength: 90, 'aria-label': `${c.planner} on the invoice`, 'aria-describedby': id, enterkeyhint: 'done' });
    const twin = () => crops.find(x => x !== c && x.unit === c.unit && x.name.toLowerCase() === box.value.trim().toLowerCase());
    const keep = () => { if (save.disabled) return; c.name = box.value.trim(); set(shut()); };
    box.addEventListener('input', () => {
      if (box.value.includes(':')) box.value = box.value.replaceAll(':', '');
      const same = twin(), none = !box.value.trim();
      save.disabled = !!same || none;
      why.textContent = same ? `Another crop, ${same.planner}, already has this name.` : '';
      document.querySelectorAll('.inv [data-says]').forEach(e => { if (e.dataset.says === c.planner) e.textContent = `${box.value.trim() || '…'} (${c.unit})`; });
    });
    box.addEventListener('keydown', e => { if (e.key === 'Enter') keep(); if (e.key === 'Escape') { c.name = was; set(shut()); } });
    return h('div.inv-typing', h('label', box, h('span', `(${c.unit})`)), save, why);
  }

  /* The invoice as a kitchen reads it. old: as it is made today, under the general items. */
  function paper(old, still) {
    return h('section.inv-paper', { 'data-old': !!old, 'aria-label': old ? 'An invoice today' : 'An invoice from now on' },
      h('header', h('b', 'Example Farm'), h('span', 'Harbor Café')),
      h('div.inv-ln.inv-cols', h('span', 'Item'), h('span', 'Qty'), h('span', 'Rate'), h('span', 'Amount')),
      order.map(([crop, said, variety, amount, price], i) => {
        const c = crops.find(x => x.planner === crop), here = at.open === c && at.where === i, on = at.open === c;
        if (!old && here) return h('div.inv-ln', { 'data-here': '' }, typing(c));
        const theirs = still && at.differs && c.planner === other.planner;
        const name = old ? h('b', kinds[c.kind]) : still ? h('b', theirs ? `${other.theirs} (${c.unit})` : full(c)) :
          h('button.inv-name', { type: 'button', onclick: () => set({ open: c, where: i }), 'aria-label': `Change ${full(c)}` }, h('b', { 'data-says': c.planner }, full(c)), P.icon('pen'));
        return h('div.inv-ln', { 'data-on': !old && on || theirs }, h('span', name, old ? h('small', [said, variety, c.unit].filter(Boolean).join(' · ')) : variety ? h('small', variety) : null),
          h('span', amount), h('span', price.toFixed(2)), h('span', cash(amount * price)));
      }),
      h('footer', h('b', 'Total'), h('strong', cash(order.reduce((sum, l) => sum + l[3] * l[4], 0)))));
  }

  const row = c => at.open === c && at.where === 'row' ? h('div.inv-row', { 'data-open': '' }, pic(c), typing(c)) :
    h('button.inv-row', { type: 'button', onclick: () => set({ open: c, where: 'row' }), 'aria-label': `Change ${full(c)}` }, pic(c),
      h('span', h('b', { 'data-says': c.planner }, full(c)), c.short ? h('small', c.planner) : null), P.icon('pen'));
  const still = c => h('div.inv-row', pic(c), h('span', h('b', full(c))));
  const groups = one => h('div.inv-groups', Object.keys(kinds).map(k => { const list = crops.filter(c => c.kind === k); return h('section', h('h3', kinds[k], h('small', list.length)), h('div', list.map(one))); }));

  /* What the page's one key says as the items are made. */
  const LEFT = () => n - at.done;
  function key() {
    if (at.stage === 'making') return h('div.inv-made', { role: 'status' }, h('span', `Making ${at.done} of ${n}`), h('i', { style: `width:${at.done / n * 100}%` }));
    if (at.stage === 'stopped') return P.key(`Make The Other ${LEFT()}`, () => run(), { look: 'go', big: phone() });
    if (at.stage === 'settled') return at.later ? P.key(`Make ${NEW.length} Items In QuickBooks`, () => set({ asks: true }), { look: 'go', big: phone() }) : null;
    return P.key(phone() ? `Make ${n} Items` : `Make ${n} Items In QuickBooks`, () => set({ asks: true }), { look: 'go', big: phone() });
  }
  let clock;
  function run() {
    clearInterval(clock);
    set({ stage: 'making', asks: false, all: false, ...shut() });
    clock = setInterval(() => { if (at.stage !== 'making') return clearInterval(clock); at.done = Math.min(n, at.done + 3); if (at.done === n) { clearInterval(clock); set({ stage: 'settled' }); } else draw(); }, 140);
  }

  /* Asked once, because an item can be put away in QuickBooks and not taken back. */
  function ask() {
    const close = () => { box.close(); set({ asks: false }); };
    const list = at.later ? NEW : crops, count = k => list.filter(c => c.kind === k).length;
    const make = () => { box.close(); if (!at.later) return run(); crops.push(...NEW); n = crops.length; set({ asks: false, later: false }); };
    const box = P.sheet(`Make ${list.length} Items In QuickBooks?`, { close },
      h('div.inv-ask', Object.keys(kinds).filter(count).map(k => h('div', h('b', count(k)), h('span', `Same account and tax as ${kinds[k]}`)))),
      h('p', 'Invoices already made stay as they are.'), h('p', 'If someone else works in these books, tell them first.'),
      h('footer', h('span'), P.key('Not Yet', close, { look: 'quiet' }), P.key(`Make ${list.length} Items`, make, { look: 'go' })));
    return box;
  }

  function names() {
    const wide = !phone();
    if (at.stage === 'settled') {
      const c = crops.find(x => x.planner === other.planner), put = keepTheirs => { if (keepTheirs) c.name = other.theirs; set({ differs: false }); };
      const card = (title, ...rest) => h('section.inv-card', h('h2', title), rest);
      return [h('div.inv-col', wide ? h('h2', 'New Invoices') : null, paper(false, true)),
        h('div.inv-side', at.later ? card(`${NEW.length} New Crops`, h('p', 'Billed as Vegetables until they are made.'), h('div.inv-rows', NEW.map(row))) : null,
          at.differs ? card('1 Name Changed In QuickBooks', h('div.inv-differs', pic(c), h('span', h('b', `${other.theirs} (${c.unit})`), h('small', `${full(c)} in the planner`)),
            h('div', P.key(`Keep ${other.theirs}`, () => put(true)), P.key(`Put Back ${c.name}`, () => put(false))))) : null,
          card(`${n} Names In QuickBooks`, groups(still)))];
    }
    const busy = at.stage === 'making' || at.stage === 'stopped';
    const list = h('section.inv-card', { 'data-all': at.all }, h('div.inv-over', h('h2', at.all ? `All ${n} Names` : `${flagged.length} Names To Look At`),
      busy ? null : h('button.inv-more', { type: 'button', onclick: () => set({ all: !at.all, ...shut() }) }, at.all ? `Only The ${flagged.length}` : `See All ${n}`)),
      at.all ? groups(row) : h('div.inv-rows', flagged.map(busy ? still : row)));
    const late = at.stage === 'stopped' ? h('p.inv-late', { role: 'status' }, `QuickBooks stopped answering. ${at.done} of ${n} are made.`) : null;
    return [late, wide && !at.all ? h('div.inv-col', h('h2', 'Today'), paper(true)) : null,
      h('div.inv-col', wide ? h('h2', 'From Now On') : P.segment('Which invoice', [['old', 'Today'], ['new', 'From Now On']], at.side, side => set({ side, ...shut() })), paper(!wide && at.side === 'old', busy)), list];
  }

  /* Invoices, with the way in above its register while there is something to check. */
  function bills(view) {
    const esc = t => String(t ?? '').replace(/[&<>"]/g, x => `&#${x.charCodeAt()};`), part = (d, o) => new Date(d + 'T12:00').toLocaleDateString('en-US', o);
    const button = (go, html, attrs = '') => `<button type="button" data-go="${go}" ${attrs}>${html}</button>`;
    const nkey = (go, words, look = '', attrs = '') => button(go, words, `class="np-key" data-look="${look}" ${attrs}`);
    const line = (name, variety, unit, final, cents) => ({ name, variety, unit, final, cents });
    const o = (key, name, day, number, state, lines, mail) => ({ key, buyer: key, name, day, state: 'final', lines, invoice: { id: '1', number, state, mail } });
    const orders = [o('a', 'Harbor Café', '2027-07-27', '1082', 'created', [line('Lettuce', 'Meadow Tide', 'head', 24, 275), line('Lettuce', 'Sable Sprite', 'head', 12, 275), line('Cucumbers', '', 'lb', 10, 225)]),
      o('b', 'Guest Kitchen', '2027-07-27', '1081', 'created', [line('Tomatoes', '', 'lb', 30, 400)]), o('c', 'Dune House', '2027-07-20', '1079', 'created', [line('Basil', '', 'lb', 3, 1200)], { state: 'sent', to: 'books@dune.example', at: '2027-07-20T15:00' })];
    const model = window.LRFOrderBills.read({ orders, billing: () => ({ checked: true }), total: x => x.lines.reduce((s, l) => s + l.final * l.cents, 0) });
    const page = window.LRFOrderBills.page(model, { key: phone() ? '' : 'a' }, { esc, part, button, nkey, line: (l, amount) => amount * l.cents, cash: c => '$' + (c / 100).toFixed(2), icon: () => '', farm: 'Example Farm', connected: true,
      units: (l, amount) => `${amount} ${l.unit}${l.unit === 'head' ? 's' : ''}`, billing: () => ({ emails: ['books@harbor.example'], checked: '2027-07-20' }) });
    const box = h('div.inv-bills'); box.innerHTML = page;
    const go = () => set({ page: 'names' }), later = at.later ? `${NEW.length} New Crops Have No Item Yet` : '1 Name Changed In QuickBooks';
    if (at.stage === 'settled' && !at.later && !at.differs) box.append(P.key('Invoice Names', go, { look: 'quiet' }));
    else box.prepend(h('section.np-or-card.inv-in', h('div', h('b', at.stage === 'settled' ? later : 'New Invoices Can Name Each Crop'),
      h('small', at.stage === 'settled' ? 'Invoice names' : `${flagged.length} of ${n} names need a look first`)), P.key('Check Names', go, {})));
    return box;
  }

  function draw() {
    const view = document.getElementById('ordersView') || document.getElementById('alone'), old = view.querySelector(':scope > .inv');
    const lie = document.querySelector('.np-orders .np-or-none, .np-orders .inv-bills');
    document.querySelector('dialog.inv-dialog')?.remove();
    if (at.page === 'bills') {
      old?.remove();
      for (const x of view.children) x.style.display = '';
      const page = bills(view);
      return lie ? lie.replaceWith(page) : view.append(h('div.np.inv.np-orders', phone() ? P.phoneHead('Invoices', { back: () => {} }) : h('header.np-head.inv-head', h('h1', 'Invoices')), page));
    }
    let host = old;
    if (!host || host.classList.contains('np-orders')) { host?.remove(); for (const x of view.children) x.style.display = 'none'; view.append(host = h('div.inv.np')); }
    const back = () => set({ page: 'bills', ...shut() }), main = key();
    Object.assign(host.dataset, { stage: at.stage, all: at.all, asked: !!(at.later || at.differs) });
    host.replaceChildren(...[phone() ? P.phoneHead('Invoice Names', { back }) : h('header.np-head.inv-head', P.key('', back, { icon: 'left', look: 'white', label: 'Back' }), h('h1', 'Invoice Names'), main),
      h('div.inv-body', names()), phone() && main ? h('div.inv-bar', at.stage === 'first' && !at.all ? P.key(`${flagged.length} To Look At`, () => host.querySelector('.inv-body > .inv-card').scrollIntoView({ behavior: 'smooth' }), { big: true }) : null, main) : null].filter(Boolean));
    host.querySelector('.inv-typing input')?.focus({ preventScroll: true });
    if (at.asks) { const box = ask(); box.classList.add('inv-dialog'); document.body.append(box); box.showModal(); }
  }
  window.INV = { set, at, flagged, crops };
})();

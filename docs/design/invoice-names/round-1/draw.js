/* Three rough forms of one page, "Invoice Names", laid over the planner's own Invoices page. A drawing: nothing is sent anywhere.
   INV.show(1 | 2 | 3) */
(() => {
  const { kinds, crops, order } = window.NAMES, P = window.LRFParts, h = window.LRFUI.h, phone = () => P.onPhone();
  const at = { form: 2, side: 'new', open: null, all: false, made: false };
  const cash = n => '$' + n.toFixed(2), full = c => `${c.name} (${c.unit})`, base = window.PHOTOS || {};
  const pic = c => c.photo && base[c.photo] ? h('span.inv-pic', { style: `background-image:url(${base[c.photo]})` }) : h('span.inv-pic', { 'data-letter': '' }, c.name[0]);
  const set = change => { Object.assign(at, change); draw(); };
  const shorter = crops.filter(c => c.short), n = crops.length;

  /* The invoice as a kitchen reads it. old: as it is made today, under the general items. */
  function paper(old, lines = order) {
    const total = order.reduce((sum, l) => sum + l[3] * l[4], 0);
    return h('section.inv-paper', { 'data-old': old, 'aria-label': old ? 'An invoice today' : 'An invoice from now on' },
      h('header', h('b', 'Example Farm'), h('span', 'Harbor Café')),
      h('div.inv-ln.inv-cols', h('span', 'Item'), h('span', 'Qty'), h('span', 'Rate'), h('span', 'Amount')),
      lines.map(([crop, said, variety, amount, price]) => {
        const c = crops.find(x => x.planner === crop);
        return h('div.inv-ln', h('span', h('b', old ? kinds[c.kind] : full(c)), old ? h('small', [said, variety, c.unit].filter(Boolean).join(' · ')) : variety ? h('small', variety) : null),
          h('span', amount), h('span', price.toFixed(2)), h('span', cash(amount * price)));
      }),
      lines === order ? h('footer', h('b', 'Total'), h('strong', cash(total))) : null);
  }
  /* A name in a row. Pressed, it is typed over where it stands, and every place that says it follows. */
  function row(c, wide) {
    if (at.open === c) {
      const box = h('input', { value: c.name, 'aria-label': `${c.planner} on the invoice` });
      const keep = () => { c.name = box.value.trim() || c.name; set({ open: null }); };
      box.addEventListener('keydown', e => { if (e.key === 'Enter') keep(); });
      return h('div.inv-row', { 'data-open': '' }, pic(c), h('label', box, h('span', `(${c.unit})`)), P.key('Save', keep, { look: 'go' }));
    }
    return h('button.inv-row', { type: 'button', 'data-wide': !!wide, onclick: () => set({ open: c }), 'aria-label': `Change ${full(c)}` }, pic(c),
      wide ? [h('b', full(c)), h('span', c.planner === c.name ? '' : c.planner), h('span', kinds[c.kind])] : h('span', h('b', full(c)), c.short ? h('small', c.planner) : null), P.icon('pen'));
  }
  const make = () => at.made ? h('div.inv-made', { role: 'status' }, P.icon('tick'), h('b', `${n} Items Made`)) :
    P.key(`Make ${n} Items In QuickBooks`, () => set({ made: true }), { look: 'go', big: true });
  const past = () => h('p.inv-past', 'Invoices already made stay as they are.');

  const forms = {
    1: () => [
      h('section.inv-card.inv-list', h('div.inv-row.inv-cols', { 'data-wide': '' }, h('span'), h('span', 'On The Invoice'), h('span', 'In The Planner'), h('span', 'Billed Today As'), h('span')),
        crops.map(c => row(c, !phone()))),
      h('div.inv-side', h('section.inv-card.inv-do', h('h2', `${n} New Items`), make(), past()), paper(false, order.slice(1, 4)))],
    2: () => {
      const both = !phone() && innerWidth >= 1400;
      return [both ? h('div.inv-col', h('h2', 'Today'), paper(true)) : null,
        h('div.inv-col', both ? h('h2', 'From Now On') : P.segment('Which invoice', [['old', 'Today'], ['new', 'From Now On']], at.side, side => set({ side })), paper(!both && at.side === 'old')),
        h('div.inv-side', h('section.inv-card.inv-do', h('h2', at.all ? `All ${n} Names` : `${shorter.length} Names To Look At`),
          h('div.inv-rows', { 'data-all': at.all }, (at.all ? crops : shorter).map(c => row(c))),
          h('button.inv-more', { type: 'button', onclick: () => set({ all: !at.all, open: null }) }, at.all ? `Only The ${shorter.length}` : `See All ${n} Names`), make(), past()))];
    },
    3: () => {
      const tile = c => h('button.inv-tile', { type: 'button', onclick: () => set({ open: c }), 'aria-label': `Change ${full(c)}` }, pic(c), h('b', c.name), h('small', c.unit));
      const group = (title, list) => h('section.inv-group', h('h2', title, h('small', list.length)), h('div', list.map(tile)));
      return [h('section.inv-card.inv-strip', paper(false, order.slice(1, 2)), h('div.inv-do', make(), past())),
        at.open ? h('section.inv-card.inv-edit', row(at.open)) : null, group('Look At These', shorter), ...Object.keys(kinds).map(k => group(kinds[k], crops.filter(c => c.kind === k && !c.short)))];
    }
  };
  function draw() {
    const view = document.getElementById('ordersView');
    let host = view.querySelector('.inv');
    if (!host) { for (const x of view.children) x.style.display = 'none'; view.append(host = h('div.inv.np')); }
    const back = () => {};
    host.dataset.form = at.form;
    host.replaceChildren(phone() ? P.phoneHead('Invoice Names', { back }) : h('header.np-head.inv-head', P.key('', back, { icon: 'left', look: 'white', label: 'Back' }), h('h1', 'Invoice Names')),
      h('div.inv-body', forms[at.form]()));
    host.querySelector('.inv-row input')?.focus({ preventScroll: true });
  }
  window.INV = { show: form => set({ form, open: null }), set, at };
})();

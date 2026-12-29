/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Record a harvest in full (#1379): the window for what the harvest sheet has no line for, that is another day, culls, or a planting that is not
 * listed. It also shows what a day has recorded, takes an entry back, and puts one right (#770). Every page opens this one window (Today, Orders, Find, the harvest sheet,
 * a crop's card).
 *
 *   LRFHarvestForm.correct(entry, { saved, closed })   the window that puts one harvest right: entry as LRFApp.harvestEntries() gives it
 *   LRFHarvestForm.open({ date, planting, product, amount, week, saved })
 *      planting: the id of the one it opens on; another can still be chosen
 *      product: { cropId, unit, thing }: only plantings that give it are offered. amount: written in the box to begin with. saved(): after a save
 *      week: the Monday of the orders it is for. They are filled from what is picked in that week and grown for sale, so no other day or planting is
 *      offered, and which of several plantings it came from is asked rather than taken for granted.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, P = root.LRFParts, F = root.LRFForecast, { h, clear, add, num, day } = UI;

  /** The plantings a harvest can come from, as a list names them: [{ p, r, label, sort }]. fits(planting, own): is it one to offer; own: it is for personal use. */
  function plantingsOf(eng, fits) {
    const sh = App.shows(eng);
    const list = eng.plan.plantings.filter(p => sh.planting(p)).map(p => {
      const r = eng.calc(p);
      const own = F.useOf(eng, p).personal;
      if (!r || eng.isCoverCrop(r.c) || !fits(p, own)) return null;
      return { p, r, label: [eng.crop(p.cropId)?.name, eng.variety(p.varietyId)?.name, App.bedLabel(r.b), day(r.field), own ? 'personal use' : ''].filter(Boolean).join(' · ') };
    }).filter(Boolean);
    // two that read the same are told apart by their rows, and by where along the bed, said first so that a narrow box keeps it
    const alike = new Map();
    for (const x of list) alike.set(x.label, (alike.get(x.label) || 0) + 1);
    for (const x of list) {
      const l = x.r.layout;
      x.sort = x.label;
      if (l && alike.get(x.label) > 1) x.label = [l.rowCount > 1 ? `Rows ${l.rowStart + 1}–${l.rowStart + l.rowCount}` : `Row ${l.rowStart + 1}`, l.startFt > 0 ? `from ${num(l.startFt, 1)} ft` : '', x.label].filter(Boolean).join(' · ');
    }
    return list;
  }
  /** Is it being picked on that day, by the plan? */
  const readyOn = (r, date) => {
    const at = date ? E.s2d(date) : null;
    return !!at && r.first <= at && r.last >= at;
  };
  const field = (words, control) => h('label', h('span', words), control);
  const amountBox = label => h('input', { type: 'number', min: 0, inputmode: 'decimal', 'aria-label': label });
  /** "3 lb, 1 lb culls", "12 heads", "2 culls": the amounts of a harvest. */
  function amountsSaid(x) {
    const of = n => [num(n, 3), F.unitWord(n, x.unit)].filter(Boolean).join(' ');
    const culls = F.counted(x.unit) ? `${num(x.culls, 3)} ${x.culls === 1 ? 'cull' : 'culls'}` : `${of(x.culls)} culls`;
    return [x.marketable > 0 ? of(x.marketable) : '', x.culls > 0 ? culls : ''].filter(Boolean).join(', ');
  }
  const placeSaid = x => [x.name, String(x.space || '').replace(' · ', ' ')].filter(Boolean).join(', ');

  /** A harvest on record put right where it stands. The amounts come first, because they are what is mistyped; the day and the planting are a press away. saved(): after a save. closed(): however it closes. */
  function correct(was, { saved, closed } = {}) {
    const eng = App.state.engine, close = () => dialog.close();
    const marketable = amountBox('Marketable quantity'), culls = amountBox('Cull quantity'), units = [h('span'), h('span')];
    const date = h('input', { type: 'date', value: was.date, max: App.today(), 'aria-label': 'Harvest date' });
    const place = h('select', { 'aria-label': 'Harvest planting' }), product = h('select', { 'aria-label': 'Harvest product' });
    const status = h('p.np-hv-why', { role: 'status' }), save = P.key('Save correction', keep, { look: 'go', hook: 'pick-correct' });
    const productField = field('Product and unit', product), rest = h('div.np-hv-form', { hidden: true }, field('Date', date), field('Planting', place), productField);
    const more = P.key('Change the day or planting', () => {
      rest.hidden = false;
      more.hidden = true;
      date.focus();
    }, { look: 'quiet', hook: 'pick-correct-more' });
    const dialog = P.sheet('Correct a harvest', { close, hook: 'pick-correcting', note: h('small', `${placeSaid(was)}, ${day(E.s2d(was.date))}`) },
      h('div.np-hv-form', h('div', h('label', units[0], marketable), h('label', units[1], culls)), rest), more, status, h('footer', P.key('Cancel', close), save));
    dialog.classList.add('pick-sheet', 'np-hv-correct');
    const own = { thing: was.thing || '', unit: was.unit, name: was.name };
    let products = [], shown = own;
    /** What the planting is picked as; its own product is offered for the planting it was recorded on, also where the plan sells it another way by now. */
    function productsOf(id) {
      const list = App.harvestProducts(eng.planting(id));
      return id === was.plantingId && !list.some(x => x.thing === own.thing && x.unit === own.unit) ? [own, ...list] : list;
    }
    function offer() {
      products = productsOf(place.value);
      product.replaceChildren(...products.map(x => h('option', `${x.name} · ${x.unit}`)));
      product.selectedIndex = Math.max(0, products.findIndex(x => x.thing === shown.thing && x.unit === shown.unit));
      productField.hidden = products.length < 2;
      look();
    }
    const asked = () => ({ plantingId: place.value, date: date.value, thing: shown.thing, unit: shown.unit, marketable: marketable.valueAsNumber || 0, culls: culls.valueAsNumber || 0 });
    function look() {
      const item = products[product.selectedIndex], boxes = [marketable, culls];
      let dropped = false;
      if (item) {
        // pounds are never taken for heads: a figure typed in one unit goes when the unit changes
        if (item.unit !== shown.unit) for (const box of boxes) {
          dropped = dropped || !!box.value || !box.validity.valid;
          box.value = '';
        }
        shown = item;
      }
      const counted = F.counted(shown.unit), unit = F.unitWord(2, shown.unit);
      units[0].textContent = ['Marketable', unit].filter(Boolean).join(', ');
      units[1].textContent = ['Culls', unit].filter(Boolean).join(', ');
      for (const box of boxes) box.step = counted ? '1' : 'any';
      date.max = App.today();
      const now = asked(), typed = boxes.every(box => box.validity.valid), fits = date.value && date.validity.valid;
      const changed = ['plantingId', 'date', 'thing', 'unit', 'marketable', 'culls'].some(k => (now[k] || '') !== (was[k] || ''));
      const moved = now.date !== was.date || now.plantingId !== was.plantingId, early = item && fits && moved ? App.pickRefusal(now.plantingId, now.date) : '';
      status.textContent = !typed ? (counted ? 'Enter whole, nonnegative quantities.' : 'Enter nonnegative quantities.') : !fits ? 'Choose a date on or before today.' : early || (dropped ? 'Quantities cleared: they were in another unit.' : !(now.marketable + now.culls > 0) ? 'Nothing was picked? Then take it back instead.' : '');
      save.disabled = !item || !typed || !fits || !!early || !changed || !(now.marketable + now.culls > 0);
    }
    function keep() {
      if (save.disabled) return;
      const now = asked(), no = App.correctHarvest(was, now);
      if (no) {
        status.textContent = no;
        save.disabled = true;
        return;
      }
      close();
      UI.toast(`Harvest corrected · ${shown.name}, ${amountsSaid(now)}`, { label: 'Undo', run: App.undo });
      if (saved) saved();
    }
    const list = plantingsOf(eng, () => true), ready = x => readyOn(x.r, was.date), first = list.find(x => x.p.id === was.plantingId);
    if (!first) place.append(h('option', { value: was.plantingId || '' }, placeSaid(was)));
    for (const x of list.sort((a, b) => Number(b === first) - Number(a === first) || Number(ready(b)) - Number(ready(a)) || a.sort.localeCompare(b.sort))) place.append(h('option', { value: x.p.id }, (ready(x) ? 'Ready · ' : '') + x.label));
    marketable.value = String(was.marketable || '');
    culls.value = String(was.culls || '');
    for (const box of [marketable, culls]) {
      box.onfocus = () => box.select();
      box.onkeydown = e => {
        if (e.key === 'Enter' && !e.repeat) keep();
      };
    }
    marketable.oninput = culls.oninput = date.onchange = product.onchange = look;
    place.onchange = offer;
    dialog.addEventListener('close', () => {
      dialog.remove();
      if (closed) closed();
    }, { once: true });
    document.body.append(dialog);
    offer();
    dialog.showModal();
    (was.marketable > 0 ? marketable : culls).focus();
  }

  function open({ date: from, planting: first, product: wanted, amount: given, week, saved } = {}) {
    const eng = App.state.engine, today = App.today(), end = week ? E.d2s(E.addDays(E.s2d(week), 6)) : '', newest = () => (end && end < App.today() ? end : App.today());
    const date = h('input', { type: 'date', value: from && from <= today ? from : newest() < today ? '' : today, min: week || null, max: newest(), 'aria-label': 'Harvest date' });
    const search = h('input', { type: 'search', placeholder: 'Crop, variety, or bed', 'aria-label': 'Find planting' });
    const place = h('select', { 'aria-label': 'Harvest planting' }), product = h('select', { 'aria-label': 'Harvest product' });
    const marketable = amountBox('Marketable quantity'), culls = amountBox('Cull quantity');
    const history = h('div.np-hv-day-entries'), status = h('p.np-hv-why', { role: 'status' }), id = App.uid(), close = () => dialog.close();
    const save = P.key('Record harvest', record, { look: 'go', hook: 'pick-save' });
    const dialog = P.sheet('Record a harvest', { close }, h('div.np-hv-form', field('Date', date), field('Find planting', search), field('Planting', place), field('Product and unit', product),
      h('div', field('Marketable', marketable), field('Culls', culls))), status, history, h('footer', save));
    dialog.classList.add('pick-sheet');
    const gives = (p, x) => x.unit === wanted.unit && (x.thing || '') === (wanted.thing || '');
    const plantings = plantingsOf(eng, (p, own) => !(week && own) && (!wanted || (p.cropId === wanted.cropId && App.harvestProducts(p).some(x => gives(p, x)))));
    // `shown`: the planting and product last on screen; quantities typed for one never go to another (#742)
    let products = [], shown = null;
    function quantities() {
      const item = products[product.selectedIndex], counted = item && F.counted(item.unit);
      let dropped = false;
      if (item) {
        const now = { id: place.value, thing: item.thing, unit: item.unit };
        if (shown && (shown.id !== now.id || shown.thing !== now.thing || shown.unit !== now.unit)) for (const box of [marketable, culls]) {
          if (box.value || !box.validity.valid) dropped = true;
          box.value = '';
        }
        shown = now;
      }
      for (const box of [marketable, culls]) box.step = counted ? '1' : 'any';
      date.max = newest();   // a form left open over midnight takes the new day
      const early = item && date.value ? App.pickRefusal(place.value, date.value) : '';
      status.textContent = !marketable.validity.valid || !culls.validity.valid ? (counted ? 'Enter whole, nonnegative quantities.' : 'Enter nonnegative quantities.') : !date.validity.valid ? (week ? 'Choose a day of the week it was ordered for, on or before today.' : 'Choose a date on or before today.') : week && !date.value ? 'Choose the day it was picked.'
        : week && !item ? (plantings.length ? 'Choose the planting it came from.' : 'Nothing on the plan is grown for sale that gives it.') : early || (dropped ? 'Quantities cleared: they were typed for another planting or unit.' : '');
      save.disabled = !item || !!early || !date.value || !date.validity.valid || !marketable.validity.valid || !culls.validity.valid || !((marketable.valueAsNumber || 0) + (culls.valueAsNumber || 0) > 0);
    }
    function units() {
      products = App.harvestProducts(eng.planting(place.value));
      clear(product);
      for (const item of products) product.append(h('option', `${item.name} · ${item.unit}`));
      const again = shown && shown.id === place.value ? products.findIndex(x => x.thing === shown.thing && x.unit === shown.unit) : wanted ? products.findIndex(x => gives(null, x)) : -1;
      if (again >= 0) product.selectedIndex = again;
      quantities();
    }
    function list() {
      const old = place.value || (shown && shown.id) || first, q = search.value.trim().toLowerCase(), ready = r => readyOn(r, date.value);
      const choices = plantings.filter(x => x.label.toLowerCase().includes(q)).sort((a, b) => Number(ready(b.r)) - Number(ready(a.r)) || a.sort.localeCompare(b.sort));
      const ripe = choices.filter(x => ready(x.r)), only = ripe.length ? ripe : choices, ask = !!week && only.length > 1;
      clear(place);
      if (ask) place.append(h('option', { value: '' }, 'Choose a planting'));
      for (const x of choices) place.append(h('option', { value: x.p.id }, (ready(x.r) ? 'Ready · ' : '') + x.label));
      if (choices.some(x => x.p.id === old)) place.value = old;
      units();
    }
    function entries() {
      const sh = App.shows(eng), all = App.harvestEntries().filter(x => !x.plantingId || !eng.planting(x.plantingId) || sh.planting(eng.planting(x.plantingId))).filter(x => x.date === date.value);
      clear(history);
      if (all.length) add(history, h('h3', 'Recorded on this day'), all.map(x => h('p', h('span', h('b', placeSaid(x)), h('small', amountsSaid(x))), App.crew ? null : P.key('Edit', () => edit(x), { hook: 'pick-edit' }), P.key('Take back', () => {
        if (!App.takeBackHarvest(x.id)) return;
        entries();
        status.textContent = 'Harvest entry taken back.';
      }))));
    }
    /** What is typed here waits behind the correction, and is there again when that closes with nothing saved. */
    function edit(x) {
      dialog.hidden = true;
      correct(x, { saved: close, closed: () => {
        dialog.hidden = false;
        if (dialog.open) entries();
      } });
    }
    function record() {
      const item = products[product.selectedIndex];
      if (!item || !App.recordHarvest({ id, plantingId: place.value, date: date.value, thing: item.thing, unit: item.unit, marketable: marketable.valueAsNumber || 0, culls: culls.valueAsNumber || 0 })) return;
      close();
      UI.toast(`Harvest recorded · ${item.name}`, { label: 'Undo', run: App.undo });
      if (saved) saved();
    }
    search.oninput = list;
    date.onchange = () => {
      list();
      entries();
    };
    place.onchange = units;
    marketable.oninput = culls.oninput = product.onchange = quantities;
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    document.body.append(dialog);
    list();
    if (given) {
      marketable.value = String(given);
      quantities();
    }
    entries();
    dialog.showModal();
  }
  root.LRFHarvestForm = { open, correct };
})(window);

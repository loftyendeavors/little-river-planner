/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Record a harvest in full (#1379): the window for what the harvest sheet has no line for, that is another day, culls, or a planting that is not
 * listed. It also shows what a day has recorded and takes an entry back. Every page opens this one window (Today, Orders, Find, the harvest sheet,
 * a crop's card).
 *
 *   LRFHarvestForm.open({ date, planting, product, amount, week, saved })
 *      planting: the id of the one it opens on; another can still be chosen
 *      product: { cropId, unit, thing }: only plantings that give it are offered. amount: written in the box to begin with. saved(): after a save
 *      week: the Monday of the orders it is for. They are filled from what is picked in that week and grown for sale, so no other day or planting is
 *      offered, and which of several plantings it came from is asked rather than taken for granted.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, P = root.LRFParts, F = root.LRFForecast, { h, clear, add, num, day } = UI;

  function open({ date: from, planting: first, product: wanted, amount: given, week, saved } = {}) {
    const eng = App.state.engine, today = App.today(), end = week ? E.d2s(E.addDays(E.s2d(week), 6)) : '', newest = () => (end && end < App.today() ? end : App.today());
    const date = h('input', { type: 'date', value: from && from <= today ? from : newest() < today ? '' : today, min: week || null, max: newest(), 'aria-label': 'Harvest date' });
    const search = h('input', { type: 'search', placeholder: 'Crop, variety, or bed', 'aria-label': 'Find planting' });
    const place = h('select', { 'aria-label': 'Harvest planting' }), product = h('select', { 'aria-label': 'Harvest product' });
    const amount = label => h('input', { type: 'number', min: 0, inputmode: 'decimal', 'aria-label': label });
    const marketable = amount('Marketable quantity'), culls = amount('Cull quantity');
    const history = h('div.np-hv-day-entries'), status = h('p.np-hv-why', { role: 'status' }), id = App.uid(), close = () => dialog.close();
    const save = P.key('Record harvest', record, { look: 'go', hook: 'pick-save' }), field = (words, control) => h('label', h('span', words), control);
    const dialog = P.sheet('Record a harvest', { close }, h('div.np-hv-form', field('Date', date), field('Find planting', search), field('Planting', place), field('Product and unit', product),
      h('div', field('Marketable', marketable), field('Culls', culls))), status, history, h('footer', save));
    dialog.classList.add('pick-sheet');
    const sh = App.shows(eng), gives = (p, x) => x.unit === wanted.unit && (x.thing || '') === (wanted.thing || '');
    const plantings = eng.plan.plantings.filter(p => sh.planting(p)).map(p => {
      const r = eng.calc(p);
      const own = F.useOf(eng, p).personal;
      if (!r || eng.isCoverCrop(r.c) || (week && own) || (wanted && (p.cropId !== wanted.cropId || !App.harvestProducts(p).some(x => gives(p, x))))) return null;
      return { p, r, label: [eng.crop(p.cropId)?.name, eng.variety(p.varietyId)?.name, App.bedLabel(r.b), day(r.field), own ? 'personal use' : ''].filter(Boolean).join(' · ') };
    }).filter(Boolean);
    // two that read the same are told apart by their rows, and by where along the bed, said first so that a narrow box keeps it
    const alike = new Map();
    for (const x of plantings) alike.set(x.label, (alike.get(x.label) || 0) + 1);
    for (const x of plantings) {
      const l = x.r.layout;
      x.sort = x.label;
      if (l && alike.get(x.label) > 1) x.label = [l.rowCount > 1 ? `Rows ${l.rowStart + 1}–${l.rowStart + l.rowCount}` : `Row ${l.rowStart + 1}`, l.startFt > 0 ? `from ${num(l.startFt, 1)} ft` : '', x.label].filter(Boolean).join(' · ');
    }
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
      const old = place.value || (shown && shown.id) || first, q = search.value.trim().toLowerCase(), at = date.value ? E.s2d(date.value) : null, ready = r => !!at && r.first <= at && r.last >= at;
      const choices = plantings.filter(x => x.label.toLowerCase().includes(q)).sort((a, b) => Number(ready(b.r)) - Number(ready(a.r)) || a.sort.localeCompare(b.sort));
      const ripe = choices.filter(x => ready(x.r)), only = ripe.length ? ripe : choices, ask = !!week && only.length > 1;
      clear(place);
      if (ask) place.append(h('option', { value: '' }, 'Choose a planting'));
      for (const x of choices) place.append(h('option', { value: x.p.id }, (ready(x.r) ? 'Ready · ' : '') + x.label));
      if (choices.some(x => x.p.id === old)) place.value = old;
      units();
    }
    function entries() {
      const all = App.harvestEntries().filter(x => !x.plantingId || !eng.planting(x.plantingId) || sh.planting(eng.planting(x.plantingId))).filter(x => x.date === date.value);
      clear(history);
      if (all.length) add(history, h('h3', 'Recorded on this day'), all.map(x => h('p', h('span', `${x.name} · ${x.space} · ${num(x.marketable, 3)} marketable, ${num(x.culls, 3)} culls (${x.unit})`), P.key('Take back', () => {
        if (!App.takeBackHarvest(x.id)) return;
        entries();
        status.textContent = 'Harvest entry taken back.';
      }))));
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
  root.LRFHarvestForm = { open };
})(window);

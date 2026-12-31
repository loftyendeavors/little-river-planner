/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Record a harvest in full (#1379): the window for what the harvest sheet has no line for, that is another day, culls, or a planting that is not
 * listed. It also shows what a day has recorded, takes an entry back, and puts one right (#770). Every page opens this one
 * window (Today, Orders, Find, the harvest sheet, a crop's card).
 *
 *   LRFHarvestForm.open({ date, planting, garden, product, amount, week, saved })
 *      planting: the id of the one it opens on; another can still be chosen
 *      garden: the id of the one the last harvest came from: its plantings are listed, and which one is asked, not taken for granted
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
  const placeSaid = x => [x.name, UI.bedSaid(x.space)].filter(Boolean).join(', ');

  /** The photo of what was picked, across the whole of its place. */
  function photoOf(x) {
    const eng = App.state.engine, p = eng.planting(x.plantingId), crop = eng.crop(x.cropId || p?.cropId);
    return root.LRFThumbs.el({ varietyId: p?.varietyId || undefined, cropId: x.cropId, color: crop && eng.cropColor(crop), label: x.name, size: 128, cls: 'fill' });
  }
  /**
   * One harvest on record, in its place among the day's: its photo with its amount is the key, and pressed, that harvest has the window to
   * itself, with its amounts to type over and nothing else to fill in.
   * at: { id, step } of the one that is open (id) or that was just put right (step, the change Undo takes back). again(at): draw the day anew.
   */
  function recorded(x, at, again, say) {
    const place = UI.bedSaid(x.space), unit = F.unitWord(2, x.unit), step = at.step && at.step === App.state.undo.at(-1) ? at.step : null;
    const takeBack = P.key('Take back', () => {
      if (!App.takeBackHarvest(x.id)) return;
      again({});
      say('Harvest entry taken back.');
    }, { look: App.crew ? '' : 'quiet', hook: 'pick-back' });
    // a helper's phone takes back what it recorded, and corrects nothing
    if (App.crew) return h('p', P.tile({ cropId: x.cropId, label: x.name }), h('span', h('b', placeSaid(x)), h('small', amountsSaid(x))), takeBack);
    if (at.id !== x.id || at.step) {
      const mine = at.id === x.id && step;
      return h('div.np-hv-got', { 'data-done': !!mine }, h('button', { type: 'button', 'aria-label': `Correct ${placeSaid(x)}, ${amountsSaid(x)}`, dataset: { hook: 'pick-edit' }, onclick: () => again({ id: x.id }) },
        photoOf(x), h('b', x.marketable > 0 ? amountsSaid({ ...x, culls: 0 }) : amountsSaid(x), P.icon(mine ? 'tick' : 'pen'))),
      h('span', x.name), h('small', mine ? `Was ${at.was}` : place),
      mine ? P.key('Undo', () => {
        App.undo({ forStep: step, quiet: true });
        again({});
      }, { hook: 'pick-undo' }) : null);
    }
    const boxes = [amountBox('Correct amount'), amountBox('Correct culls')], counted = F.counted(x.unit), why = h('p.np-hv-why', { role: 'status' });
    const wide = box => box.style.setProperty('--np-chars', String(Math.max(1, box.value.length)));   // as wide as what stands in it, where the browser can't do it by itself
    const amount = h('label.np-hv-amount', boxes[0], unit ? h('small', unit) : null);
    const save = P.key('Save', keep, { look: 'go', hook: 'pick-correct', shut: true });
    const asked = () => ({ unit: x.unit, marketable: boxes[0].valueAsNumber || 0, culls: boxes[1].valueAsNumber || 0 });
    function look() {
      const now = asked(), typed = boxes.every(box => box.validity.valid), some = now.marketable + now.culls > 0;
      why.textContent = !typed ? (counted ? 'Enter whole, nonnegative quantities.' : 'Enter nonnegative quantities.') : some ? '' : 'Nothing was picked? Then take it back.';
      boxes.forEach(wide);
      amount.dataset.long = boxes[0].value.length > 5 ? 'most' : String(boxes[0].value.length > 3);
      save.replaceChildren(typed && some ? `Save ${amountsSaid(now.marketable > 0 ? { ...now, culls: 0 } : now)}` : 'Save');
      save.disabled = !typed || !some || (now.marketable === (x.marketable || 0) && now.culls === (x.culls || 0));
    }
    function keep() {
      if (save.disabled) return;
      const no = App.correctHarvest(x, asked());
      if (no) {
        why.textContent = no;
        save.disabled = true;
        return;
      }
      again({ id: x.id, step: App.state.undo.at(-1), was: amountsSaid(asked().marketable === x.marketable ? { ...x, marketable: 0 } : { ...x, culls: asked().culls === x.culls ? 0 : x.culls }) || '0' });
    }
    [x.marketable, x.culls].forEach((n, i) => {
      const box = boxes[i];
      box.value = String(n || '');
      box.placeholder = '0';
      wide(box);
      box.step = counted ? '1' : 'any';
      box.oninput = look;
      box.onfocus = () => box.select();
      box.onkeydown = e => {
        if (e.key === 'Enter' && !e.repeat) keep();
        if (e.key !== 'Escape') return;
        e.preventDefault();   // the window stays: only this row closes, with nothing changed
        again({});
      };
    });
    return h('div.np-hv-fix', { dataset: { hook: 'pick-correcting' } }, photoOf(x), amount,
      h('label.np-hv-culls', boxes[1], h('small', [unit, 'culls'].filter(Boolean).join(' '))), save, why, takeBack);
  }

  function open({ date: from, planting: first, garden, product: wanted, amount: given, week, saved } = {}) {
    const eng = App.state.engine, today = App.today(), end = week ? E.d2s(E.addDays(E.s2d(week), 6)) : '', newest = () => (end && end < App.today() ? end : App.today());
    const date = h('input', { type: 'date', value: from && from <= today ? from : newest() < today ? '' : today, min: week || null, max: newest(), 'aria-label': 'Harvest date' });
    const search = h('input', { type: 'search', placeholder: 'Crop, variety, or bed', 'aria-label': 'Find planting' });
    const place = h('select', { 'aria-label': 'Harvest planting' }), product = h('select', { 'aria-label': 'Harvest product' });
    const marketable = amountBox('Marketable quantity'), culls = amountBox('Cull quantity');
    const history = h('div.np-hv-day-entries'), status = h('p.np-hv-why', { role: 'status' }), id = App.uid();
    // a harvest that is open has the window to itself: Close leaves it as it was and goes back to the day
    const close = () => (dialog.hasAttribute('data-one') ? entries() : dialog.close());
    const note = h('small');   // where the one that is open was picked
    const save = P.key('Record harvest', record, { look: 'go', hook: 'pick-save' });
    const dialog = P.sheet('Record a harvest', { close, note }, h('div.np-hv-form', field('Date', date), field('Find planting', search), field('Planting', place), field('Product and unit', product),
      h('div', field('Marketable', marketable), field('Culls', culls))), status, history, h('footer', save));
    dialog.classList.add('pick-sheet');
    const gives = (p, x) => x.unit === wanted.unit && (x.thing || '') === (wanted.thing || '');
    const plantings = plantingsOf(eng, (p, own) => !(week && own) && (!wanted || (p.cropId === wanted.cropId && App.harvestProducts(p).some(x => gives(p, x)))));
    const gardenName = garden && (eng.plan.gardens.find(g => g.id === garden) || {}).name;
    if (gardenName) search.value = gardenName;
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
        : (week || garden) && !item ? (plantings.length ? 'Choose the planting it came from.' : 'Nothing on the plan is grown for sale that gives it.') : early || (dropped ? 'Quantities cleared: they were typed for another planting or unit.' : '');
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
    // `searched`: the words were just typed, and may pass over what was chosen before; a new day never does
    function list(searched) {
      const old = place.value || (shown && shown.id) || first, q = search.value.trim().toLowerCase(), ready = r => readyOn(r, date.value);
      // a garden or bed named whole stands before one that only has those letters in it: "House B" is not "Greenhouse benches"
      const spot = x => ` ${App.bedLabel(x.r.b).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ')} `, named = x => !!q && spot(x).includes(` ${q.replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `);
      const choices = plantings.filter(x => x.label.toLowerCase().includes(q) || named(x)).map(x => ({ ...x, named: named(x) })).sort((a, b) => Number(b.named) - Number(a.named) || Number(ready(b.r)) - Number(ready(a.r)) || a.sort.localeCompare(b.sort));
      const ripe = choices.filter(x => ready(x.r)), only = ripe.length ? ripe : choices, ask = (!!week && only.length > 1) || (!!garden && !old && choices.length > 1);
      clear(place);
      if (ask) place.append(h('option', { value: '' }, 'Choose a planting'));
      for (const x of choices) place.append(h('option', { value: x.p.id }, (ready(x.r) ? 'Ready · ' : '') + x.label));
      if (choices.some(x => x.p.id === old && (!searched || x.named === choices[0].named))) place.value = old;
      units();
    }
    function entries(at = {}) {
      const sh = App.shows(eng), all = App.harvestEntries().filter(x => !x.plantingId || !eng.planting(x.plantingId) || sh.planting(eng.planting(x.plantingId))).filter(x => x.date === date.value);
      clear(history);
      const say = words => {
        status.textContent = words;
      }, one = !at.step && all.find(x => x.id === at.id);
      dialog.toggleAttribute('data-one', !!one);
      dialog.querySelector('h2').textContent = one ? one.name : 'Record a harvest';
      note.textContent = one ? UI.bedSaid(one.space) : '';
      if (one) add(history, recorded(one, at, entries, say));
      else if (all.length) add(history, h('h3', 'Recorded on this day'), h('div', all.map(x => recorded(x, at, entries, say))));
      if (one && dialog.open) history.querySelector('input').focus();
      else if (at.step) history.querySelector('.np-hv-got > .np-key')?.scrollIntoView({ block: 'center' });
    }
    function record() {
      const item = products[product.selectedIndex];
      if (!item || !App.recordHarvest({ id, plantingId: place.value, date: date.value, thing: item.thing, unit: item.unit, marketable: marketable.valueAsNumber || 0, culls: culls.valueAsNumber || 0 })) return;
      close();
      const here = eng.gardenOf(eng.bedOf(eng.planting(place.value)?.bedId)), on = date.value, more = !week && here && plantings.some(x => x.p.id !== place.value && x.r.g.id === here.id && readyOn(x.r, on));
      UI.toast(`Harvest recorded · ${item.name}`, [{ label: 'Undo', run: App.undo }, more && { label: `Another in ${here.name}`, run: () => open({ date: on, garden: here.id, saved }) }]);
      if (saved) saved();
    }
    search.oninput = () => list(true);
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

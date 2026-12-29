/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/**
 * Photos, a window of the bar (#1381): the varieties in the plan that have no picture, each with Add, and behind one line the ones that have.
 * What takes many files at once (the farm's own photo, a copy, the plan folder's thumbnails) is App.addPhotos, on the page's file box.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, { h, num } = UI;
  const P = root.LRFParts, Thumbs = root.LRFThumbs, $ = id => document.getElementById(id);
  let card = null, body = null, lead = null, line = null, all = false;

  /** The varieties the plan has plantings of, by name: the ones with no picture, and the ones with one. */
  function sorted() {
    const plan = App.state.plan, used = new Set(plan.plantings.map(p => p.varietyId));
    const list = plan.varieties.filter(v => used.has(v.id)).sort((a, b) => a.name.localeCompare(b.name));
    return { none: list.filter(v => !Thumbs.get(v.id)), some: list.filter(v => Thumbs.get(v.id)) };
  }
  const missing = () => sorted().none.length;

  function choose(v) {
    const pick = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => {
      const [file] = pick.files;
      pick.remove();
      if (!file) return;
      try {
        const kept = await App.keepThumb(v.id, await Thumbs.make(file));
        UI.toast(kept === false ? 'Photo set for this session. This view has nowhere to keep it.' : `Photo set for ${v.name}.`);
      } catch (_) {
        UI.toast('That file is not a picture this browser can read.');
      }
    } });
    body.append(pick);
    pick.click();
  }
  const many = () => $('photosFile').click();

  function row(v, says) {
    const eng = App.state.engine, crop = eng.crop(v.cropId), key = P.key(says, () => choose(v), { hook: 'photos-add' });
    key.setAttribute('aria-label', `${says} a photo of ${v.name}`);
    return h('div.np-end.np-end-short', { dataset: { hook: 'photos-variety', id: v.id } }, Thumbs.el({ varietyId: v.id, cls: 'np-end-pic', color: eng.cropColor(crop), label: v.name, size: 40 }),
      h('span.np-end-words', h('b', v.name), h('small', !Thumbs.get(v.id) && Thumbs.remoteOf(v.id) ? `${crop.name}, shown from the supplier’s site while you are online` : crop.name)), key);
  }
  const lot = (dataset, icon, name, says, key) => h('div.np-end', { dataset }, h('span.np-end-pic.np-end-none', P.icon(icon)), h('span.np-end-words', h('b', name), h('small', says)), P.key(key, many));

  const away = (href, words) => h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, words);

  function draw() {
    if (!card) return;
    const { none, some } = sorted(), gaps = App.photoGaps(), credits = App.photoCredits(), at = card.scrollTop;
    lead.textContent = none.length ? `${num(none.length)} ${none.length === 1 ? 'variety has' : 'varieties have'} none` : some.length ? 'every variety has one' : 'nothing planted yet';
    line = h('button.np-end-line', { type: 'button', 'aria-expanded': String(all), dataset: { hook: 'photos-others' }, onclick: () => {
      all = !all;
      draw();
      line.focus({ preventScroll: true });
    } }, h('span', 'Your other photos'), h('span', num(some.length)), P.icon(all ? 'up' : 'down'));
    body.replaceChildren(...[
      gaps.working ? h('p.np-end-said', { role: 'status' }, `Fetching pictures from the suppliers: ${num(gaps.left)} to go`) : null,
      gaps.map ? lot({ hook: 'photos-farm' }, 'map', 'The farm from above', 'The Map is drawn over it. It did not come with this copy', 'Add') : null,
      ...none.map(v => row(v, 'Add')),
      some.length ? line : null,
      ...(all ? some.map(v => row(v, 'Change')) : []),
      lot({ hook: 'photos-many' }, 'file', 'Many at once, or the farm from above', 'Pictures, a copy of your farm (.zip) or its thumbnails file. Your plan stays as it is', 'Choose files'),
      h('p.np-end-said', { dataset: { hook: 'photos-credits' } }, 'Crop photos from ', away('https://www.johnnyseeds.com/', 'Johnny’s Selected Seeds'), credits.flatMap(c => ['; ', `${c.crops.join(', ')} by `, away(c.page, c.by), ', ', away(c.terms, c.license), ', cut to fit']))
    ].filter(Boolean));
    card.scrollTop = at;
  }
  function open() {
    if (card || !App.state.ready) return;
    const from = document.activeElement && document.activeElement !== document.body ? document.activeElement : null;
    all = false;
    body = h('div.np-ends');
    lead = h('small', { dataset: { hook: 'photos-lead' } });
    card = P.sheet('Photos', { id: 'photosCard', shut: 'photosShut', close: root.LRFBarCard.back, note: lead }, body);
    draw();
    root.LRFBarCard.open(card, { from, leave: () => {
      card = null;
      body = null;
    } });
  }
  for (const what of ['photos', 'plan']) App.on(what, draw);
  root.LRFPhotos = { open, missing };
})(window);

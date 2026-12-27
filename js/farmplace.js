/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* "Where your farm is": the panel behind the row "Where it is" on the farm's page. A town or an address is found, or this device says
 * where it is, and a photo from above is moved until the farm lies under the pin. "This is my farm" keeps the place with the plan
 * (App.setPlace), and with it the heights read while the panel was open, so the land is there at once.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, Parts = root.LRFParts, Find = root.LRFFarmFind, Photo = root.LRFFarmPhoto, Land = root.LRFLand, Lines = root.LRFLandLines, { h, s } = root.LRFUI;
  const NEAR = 13, FARM = 17, VILLAGE = 14, LISTED = 6;                       // zooms: a pin means something, a farm fills the photo, a village does
  const MAP = [1100, 650], STRIP = 500;                                       // meters of land: what the Map shows, which sets the lines, and what the small picture does

  const saved = () => root.LRFPlanShape.place((App.state.plan.settings || {}).place);
  /** What the row says: the town, or the place in degrees where it has no name, or that there is none. */
  function words() {
    const place = saved();
    return !place ? 'Not set' : place.name || `${place.lat.toFixed(3)}, ${place.lon.toFixed(3)}`;
  }

  let ui = null, photo = null;
  let called = null;                                                          // { name, lat, lon }: the town's name, and where it was found true
  let naming = null, turn = 0;
  // The heights read for the pin are held here until the farm is kept: looking round does not drop the land this device already has.
  const held = {
    text: null,
    loadBlob: async () => held.text,
    saveBlob: async (_, text) => {
      held.text = text;
    },
    clearBlob: async () => {}
  };

  const say = text => {
    ui.said.textContent = text;
    ui.said.hidden = !text;
  };
  const offer = (...rows) => {
    ui.found.replaceChildren(...rows);
    ui.found.hidden = !rows.length;
  };
  function show(place, zoom, name) {
    say('');
    offer();
    called = name ? { name, lat: place.lat, lon: place.lon } : null;
    photo.go(place, zoom);
  }

  async function search() {
    const text = ui.box.value.trim(), mine = ++turn, service = App.linkService && App.linkService();
    if (!text) return;
    offer();
    if (Find.isAddress(text) && !service) {
      say('Street addresses need Devices and sync. Type your town, then move the photo.');
      return;
    }
    say('Looking…');
    let list = [];
    try {
      list = Find.isAddress(text) ? await Find.address(text, service) : await Find.towns(text);
    } catch (error) {
      if (mine === turn) say(`${error.message} Try again, or move the photo to your farm.`);
      return;
    }
    if (mine !== turn) return;
    const zoom = Find.isAddress(text) ? FARM : VILLAGE;
    if (!list.length) say(Find.isAddress(text) ? 'Nothing by that address. Type your town, then move the photo.' : 'No town by that name. Add the state, as in Dover, DE.');
    else if (list.length === 1) show(list[0], zoom, list[0].name);
    else {
      say(list.length > LISTED ? `${list.length} places by that name. Add the state.` : '');
      offer(...list.slice(0, LISTED).map(f => h('button.np-locate-row', { type: 'button', onclick: () => show(f, zoom, f.name) }, h('b', f.name), h('small', f.address || (f.county ? `${f.county} County` : '')))));
    }
  }
  /** Where this device is, asked of the browser, which asks the grower. */
  function here() {
    const mine = ++turn;
    offer();
    say('Asking this device…');
    if (!root.navigator.geolocation) {
      say('This device can’t say where it is.');
      return;
    }
    root.navigator.geolocation.getCurrentPosition(at => mine === turn && show({ lat: at.coords.latitude, lon: at.coords.longitude }, FARM, ''),
      () => mine === turn && say('This device did not say where it is. Type your town.'), { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
  }

  const miles = (a, b) => Math.hypot((a.lon - b.lon) * Math.cos(a.lat * Math.PI / 180), a.lat - b.lat) * 69;
  /** The photo has come to rest: is there a farm to keep, what is its town called, and what does its land look like. */
  function rested(at, zoom) {
    const near = zoom >= NEAR;
    ui.keep.disabled = !near;
    ui.by.textContent = `Photo: ${photo.by()}`;
    ui.land.hidden = !near;
    if (!near) return;
    if (!called || miles(called, at) > 3) {
      called = { name: '', ...at };
      const mine = called;
      naming = Find.near(at).then(name => {
        mine.name = name;
      }, () => {});                                                           // no name is no fault: the row shows the degrees
    }
    drawLand(root.LRFPlanShape.place(at));
  }
  async function drawLand(place) {
    const mine = place;
    ui.asked = mine;
    ui.lines.textContent = 'Reading its heights…';
    let grid = null, line = '';
    try {
      const had = saved(), same = had && had.lat === place.lat && had.lon === place.lon;
      grid = await (same ? App.land() : Land.of(place, held));
      line = grid ? '' : 'No heights are published here';
    } catch (_) {
      line = 'The heights could not be read. The planner tries again later.';
    }
    if (ui.asked !== mine) return;
    const every = grid ? Lines.step(grid, ...MAP) : null;
    if (grid) Lines.paint(ui.picture, grid, STRIP, every);
    ui.picture.hidden = !grid;
    ui.lines.textContent = line || (every ? `A height line every ${every} ft` : 'Flat, with no height lines');
  }
  async function keep() {
    const at = photo.at(), town = called, wait = new Promise(done => setTimeout(done, 3000));
    ui.keep.disabled = true;
    await Promise.race([naming, wait]);
    if (!ui.sheet.open) return;
    if (held.text) await App.keepLand(held.text);
    App.setPlace({ ...at, name: town ? town.name : '' });
    ui.sheet.close();
  }

  function make() {
    const close = Parts.key('', () => ui.sheet.close(), { icon: 'close', look: 'white', label: 'Close' });
    const pin = s('svg', { class: 'np-locate-pin', viewBox: '0 0 38 48', 'aria-hidden': 'true' }, s('path', { d: 'M19 47C19 47 36 29 36 18A17 17 0 0 0 2 18C2 29 19 47 19 47Z' }), s('circle', { cx: 19, cy: 18, r: 6 }));
    ui = {
      box: h('input', { type: 'search', enterKeyHint: 'search', autocomplete: 'off', maxLength: 120, 'aria-label': 'Address or town', dataset: { hook: 'place-box' } }),
      said: h('p.np-locate-said', { role: 'status', hidden: true }), found: h('div.np-locate-found', { hidden: true }),
      by: h('small.np-locate-by'), picture: h('canvas', { width: 224, height: 132, hidden: true, 'aria-hidden': 'true' }), lines: h('small'),
      keep: Parts.key('This is my farm', keep, { look: 'go', big: true })
    };
    ui.keep.dataset.hook = 'place-keep';
    ui.land = h('div.np-locate-land', ui.picture, h('span', h('b', 'Your land, for the Map'), ui.lines));
    ui.photo = h('div.np-locate-photo', { tabIndex: 0, role: 'group', 'aria-label': 'Photo from above. The arrow keys move it under the pin.', dataset: { hook: 'place-photo' } });
    ui.sheet = h('dialog.np.np-locate', { 'aria-label': 'Where your farm is', dataset: { hook: 'place-sheet' }, onclose: () => {
      photo.stop();
      turn++;
      ui.asked = null;
    } }, h('header', h('h2', 'Where your farm is'), close),
      h('form.np-locate-find', { onsubmit: e => {
        e.preventDefault();
        search();
      } }, h('label', Parts.icon('find'), ui.box), Parts.key('', here, { icon: 'here', look: 'pale', label: 'Use where I am' })),
      ui.said, ui.found, ui.photo, ui.by, ui.land, ui.keep);
    document.body.append(ui.sheet);
    photo = Photo.create(ui.photo, () => {
      ui.keep.disabled = true;                                                // until it rests: its town and its land are not known yet
    }, rested);
    ui.photo.append(pin, h('span.np-locate-tip', 'Move the photo under the pin'),
      h('div.np-locate-zoom', Parts.key('', () => photo.nearer(1), { icon: 'plus', look: 'white', label: 'Closer' }), Parts.key('', () => photo.nearer(-1), { icon: 'minus', look: 'white', label: 'Wider' })));
    new ResizeObserver(() => ui.sheet.open && photo.draw()).observe(ui.photo);
  }
  /** @param from  the row's key: on a computer the panel opens beside it */
  function open(from) {
    if (!ui) make();
    const place = saved(), box = from.getBoundingClientRect();
    held.text = null;
    naming = null;
    ui.box.value = '';
    ui.box.placeholder = App.linkService && App.linkService() ? 'Address or town' : 'Town and state';
    ui.keep.disabled = true;
    ui.land.hidden = true;
    ui.sheet.style.setProperty('--beside', `${Math.round(box.right + 40)}px`);
    ui.sheet.showModal();
    if (place) show(place, FARM, place.name);
    else show({ lat: 39.5, lon: -96 }, 4, '');
    if (!document.body.classList.contains('phone')) ui.box.focus();
  }

  root.LRFFarmPlace = { open, words };
})(window);

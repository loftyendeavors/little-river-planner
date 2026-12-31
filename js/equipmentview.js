/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Equipment, under Houses and under Field (#1306): what is looked at when it is filled, set or broken. A clock that is offline comes first, then the
 * clocks as they were last read, the tanks with the one to fill on top, the soil meters by garden, and what each house has. Every line opens the page the
 * thing is worked on: this page changes nothing and sends nothing.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, P = root.LRFParts, H = root.LRFHouses, Q = root.LRFEquipment, Y = root.LRFHydrawise;
  const { h, num } = UI;
  const phone = () => document.body.classList.contains('phone');
  const shown = () => App.state.ready && App.state.view === 'equipment';
  const book = () => App.state.plan.lrfNext?.waterFeed || {};
  const plural = (n, one, many = one + 's') => `${num(n)} ${n === 1 ? one : many}`;
  const list = names => new Intl.ListFormat('en').format(names);
  const named = (el, name, hook) => {
    el.dataset.at = name;
    if (hook) el.dataset.hook = hook;
    return el;
  };
  let page = null;

  /** An hour of today, or the day with it where it was another day. */
  function timeOf(ms) {
    const zone = Q.farmTimeZone(App.state.plan), date = new Date(ms), day = d => Q.farmDayOf(d, zone);
    const hour = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: zone }).toLowerCase();
    return day(ms) === day(Date.now()) ? hour : `${date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: zone })}, ${hour}`;
  }
  const gardenName = id => {
    const g = App.state.plan.gardens.find(x => x.id === id);
    return g ? H.short(g) : '';
  };
  const zones = () => Object.values(book().zones || {}), zoneShown = z => App.shows().inGarden(z.gardenId);
  /** The gardens a clock waters, by the zones that name it. */
  const watered = name => [...new Set(zones().filter(z => z.controller === name && zoneShown(z)).map(z => gardenName(z.gardenId)).filter(Boolean))];
  /** A clock whose name is a number alone says what it is. */
  const clockName = name => (/^\d+$/.test(name) ? `Clock ${name}` : name);
  /** One thing on a line that opens it: its name over what it is, and how it stands at the right. */
  const row = (name, note, state, look, press, id, hook) => named(h('button.np-fl-line', { type: 'button', onclick: press }, h('span', h('b', name), note ? h('small', note) : null), state ? h('span', { 'data-look': look }, state) : null, P.icon('right')), id, hook);

  // ── the clocks ──
  function offlineCard(c) {
    const gardens = watered(c.name);
    return h('section.np-card.np-fl-off', { 'aria-label': `${clockName(c.name)} is offline`, dataset: { hook: 'equipment-offline' } }, h('header', h('h3', { 'data-own': true }, clockName(c.name)), h('i', 'Offline')), h('h2', { 'data-own': true }, c.since ? `Not reached since ${timeOf(c.since)}` : 'Never reached yet'),
      gardens.length ? h('p', `${list(gardens)} ${gardens.length === 1 ? 'runs' : 'run'} on the schedule the clock already holds.`) : null, c.waiting ? h('p', h('b', `${plural(c.waiting, 'change')} ${c.waiting === 1 ? 'waits' : 'wait'} for it.`)) : null,
      h('div.np-fl-keys', named(P.key('Open the clock', () => root.LRFWaterView.openClock(c.name)), 'offline.' + c.name)));
  }
  function clocksCard({ status, error }) {
    const offline = Y.offline(status).map(c => c.name), clocks = (status?.controllers || []).filter(c => !offline.includes(c.name)), told = [...new Set(zones().filter(zoneShown).map(z => z.controller).filter(Boolean))];
    const none = error ? `The clocks could not be read. ${error}` : status?.configured ? '' : told.length ? 'Not read on this device. Their stations are as the plan has them.' : 'No clock is connected yet.';
    return h('section.np-card', { id: 'eqClocks', 'aria-label': 'Clocks', dataset: { hook: 'equipment-clocks' } }, h('header', h('h3', 'Clocks')), none ? h('p', none) : null,
      status?.configured ? clocks.map(c => row(clockName(c.name), list(watered(c.name)), Number(c.at) ? `Read ${timeOf(Number(c.at) * 1000)}` : '', null, () => root.LRFWaterView.openClock(c.name), 'clock.' + c.name)) : told.map(name => row(clockName(name), list(watered(name)), '', null, () => root.LRFWaterView.openClock(name), 'clock.' + name)),
      h('div.np-fl-keys', named(P.key('Stations and longest runs', () => root.LRFWaterView.openPart('Clocks')), 'stations')));
  }

  // ── the tanks and the meters ──
  function tanksCard() {
    const tanks = root.LRFHouseSections.feeds(), [first] = tanks, fill = id => () => root.LRFWaterView.openDosatrons('feed', id);
    return h('section.np-card', { id: 'eqTanks', 'aria-label': 'Tanks and Dosatrons', dataset: { hook: 'equipment-tanks' } }, h('header', h('h3', 'Tanks and Dosatrons')), tanks.length ? null : h('p', 'No Dosatron is set up yet.'),
      tanks.map(f => row(f.d.name, f.more, f.say, f.look, fill(f.d.id), 'tank.' + f.d.id)),
      h('div.np-fl-keys', first?.rank === 0 ? named(P.key('Open the fill', fill(first.d.id), { look: 'go' }), 'fill') : null, named(P.key('All of Feed', () => root.LRFWaterView.openPart('Feed')), 'feed'), named(P.key('Fertilizer on hand', () => root.LRFWaterView.openShelf()), 'shelf')));
  }
  function metersCard() {
    const day = App.today(), all = Q.activePlacements(book()).filter(p => !p.endAt && App.shows().inGarden(p.gardenId || App.state.engine.bedOf(p.bedId)?.gardenId)), bare = new Set(Q.unmarked(book(), day, { plan: App.state.plan }).map(p => p.id)), gardens = new Map(), eng = App.state.engine;
    for (const p of all) {
      const id = p.gardenId || eng.bedOf(p.bedId)?.gardenId, one = gardens.get(id) || { deep: 0, shallow: 0, bare: 0 };
      one[Q.isDeepMeter(p) ? 'deep' : 'shallow']++;
      one.bare += bare.has(p.id);
      gardens.set(id, one);
    }
    const rows = [...gardens].filter(([id]) => gardenName(id)), figures = m => [m.shallow ? `${num(m.shallow)} shallow` : '', m.deep ? `${num(m.deep)} deep` : ''].filter(Boolean).join(', ');
    return h('section.np-card', { id: 'eqMeters', 'aria-label': 'Soil meters', dataset: { hook: 'equipment-meters' } }, h('header', h('h3', 'Soil meters'), rows.length ? h('span', num(all.length)) : null),
      rows.length ? rows.map(([id, m]) => row(gardenName(id), m.bare ? `${num(m.bare)} not marked full and refill yet` : '', figures(m), null, () => root.LRFWaterView.openGarden(id, { show: 'meters' }), 'meter.' + id)) : h('p', 'No soil meter is placed yet. A garden’s own Water page places one.'),
      rows.length ? null : h('div.np-fl-keys', named(P.key('Choose a garden', () => root.LRFWaterView.openPart('Irrigation')), 'place')));
  }

  // ── the houses ──
  function housesCards() {
    const got = root.LRFClimateView.equipment();
    if (!got || !got.houses.length) return [];
    const heat = new Map();
    for (const x of got.houses) if (x.backupF) heat.set(x.backupF, [...(heat.get(x.backupF) || []), x.name]);
    const line = x => (x.bare ? 'No controller' : x.at ? `${x.old ? 'No reading since' : 'Controller read'} ${timeOf(x.at)}` : 'No reading yet');
    return [h('section.np-card', { 'aria-label': 'What each house has', dataset: { hook: 'equipment-houses' } }, h('header', h('h3', 'What each house has')),
      got.houses.map(x => named(h('button.np-fl-line', { type: 'button', onclick: x.setup }, P.houseOf(x.name), h('span', h('b', x.name), h('small', { 'data-look': x.old ? 'hot' : null }, line(x))), P.icon('right')), 'house.' + x.id)), h('small', 'Heat, vents, fans, doors, net, cloth and size, set once.')),
    heat.size ? h('section.np-card', { 'aria-label': 'If the power goes out' }, h('header', h('h3', 'If the power goes out')), h('p', `The generator runs the backup heat: ${[...heat].map(([f, names]) => `${num(f)}° in ${list(names)}`).join('; ')}. The controllers stop.`)) : null];
  }

  // ── the page ──
  function draw() {
    if (!shown() || !page) return;
    const read = root.LRFWaterView.clocksRead(), clocks = { ...read, status: Y.seen(read.status, zones(), zoneShown) }, offline = Y.offline(clocks.status).map(offlineCard), cards = [[...offline, clocksCard(clocks)], [tanksCard()], [metersCard()], housesCards()], stood = page.scrollTop, kept = page.contains(document.activeElement) ? document.activeElement.dataset.at : '';
    const to = id => () => document.getElementById(id).scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    page.toggleAttribute('data-phone', phone());
    const jumps = phone() && h('nav.np-topkeys', { 'aria-label': 'On this page' }, [['Tanks', 'eqTanks'], ['Clocks', 'eqClocks'], ['Meters', 'eqMeters']].map(([words, id]) => named(P.key(words, to(id), { look: 'white', big: true }), 'to.' + id)));
    const body = phone() ? [P.phoneHead('Equipment', { note: 'Clocks, tanks and meters' }), jumps, h('div.np-fl-stack', cards[0].slice(0, -1), cards[1], cards[0].at(-1), cards.slice(2))]
      : [h('div.np-fl-cols', cards.filter(c => c.some(Boolean)).map(c => h('div.np-fl-side', c)))];
    page.replaceChildren(...body.flat(3).filter(Boolean));
    page.scrollTop = stood;
    if (kept) page.querySelector(`[data-at="${CSS.escape(kept)}"]`)?.focus({ preventScroll: true });
  }
  function arrive() {
    if (!shown()) return page?.replaceChildren();
    if (!page) document.getElementById('equipmentView').append(page = h('div.np.np-fl', { tabIndex: -1, dataset: { hook: 'equipment-page' } }));
    root.LRFClimateView.lend({ open: shown, read: draw });
    draw();
    return undefined;
  }
  function init() {
    App.on('view', arrive);
    for (const event of ['plan', 'phone', 'sync']) App.on(event, draw);
  }
  root.LRFEquipmentView = { init, draw };
})(window);

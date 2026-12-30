/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Fields, the first page of Field (#1306): the ground outside. Which zones end the week too dry and the one yes for them, the farm on its map, the zone
 * pressed with its week, and what the farm walk found outside. The zones, their extra run and their charts are This week's (js/waterweekview.js, forFields),
 * the clocks js/waterview.js's. It works nothing out and sends nothing to a clock: a yes is kept in the plan.
 *
 * On a phone the map stands on top, then a card a zone that unfolds, with the two answers at the thumb.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, P = root.LRFParts, F = root.LRFCore, H = root.LRFHouses;
  const { h, s, num } = UI;
  const FINDS = 4, MARK = 36;   // MARK: how near, in pixels, two figures on the map may stand
  const at = { zone: '', lens: 'need', why: false, all: false };   // zone: the one pressed. On a phone it is the card that lies open
  const phone = () => document.body.classList.contains('phone');
  const shown = () => App.state.ready && App.state.view === 'fields';
  const plural = (n, one, many = one + 's') => `${num(n)} ${n === 1 ? one : many}`;
  /** Keeps the keyboard's place when the page is drawn again: the key by the same name takes it. */
  const named = (el, name, hook) => {
    el.dataset.at = name;
    if (hook) el.dataset.hook = hook;
    return el;
  };
  let page = null, paints = [];

  const isDry = z => z.state === 'Too dry' || z.ends === 'Too dry';
  const asks = z => !!z.ask && !z.ask.answer && !z.ask.out;
  const LOOK = { 'Too dry': 'hot', 'Getting dry': 'amb', Ideal: 'go', 'Too wet': 'blu' };
  function press(id) {
    at.zone = phone() && at.zone === id ? '' : id;
    at.why = false;
    draw();
    if (phone()) page.querySelector(`[data-zone="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'nearest' });
  }

  // ── what the zones need ──
  const extraOf = z => (asks(z) ? `+${num(z.ask.minutes)} min` : z.ask?.answer === 'approved' ? 'Approved' : z.ask?.out && !z.ask.answer ? 'Left out' : '');
  /** The one yes of the page: the extra run the fields ask for, or the whole farm's week while that waits. */
  function answers(m) {
    const { extra } = m;
    if (extra) return [named(P.key('Leave it', extra.leave, { shut: m.shut, big: phone(), look: phone() ? 'white' : null }), 'leave', 'fields-leave'), named(P.key(extra.ids.length > 1 ? `Approve all ${num(extra.ids.length)}` : 'Approve', extra.approve, { look: 'go', shut: m.shut, big: phone() }), 'approve', 'fields-approve')];
    return m.waits ? [named(P.key(`Approve the week, ${plural(m.waits, 'zone')}`, m.approveWeek, { look: 'go', shut: m.shut, big: phone() }), 'week', 'fields-week')] : [];
  }
  function says(m) {
    const known = m.zones.filter(z => z.state), dry = known.filter(z => z.ends === 'Too dry').length;
    const title = !known.length ? plural(m.zones.length, 'zone') : dry ? `${plural(dry, 'zone')} ${dry === 1 ? 'ends' : 'end'} the week too dry` : 'No zone ends the week too dry';
    const { extra } = m, why = extra ? `${extra.missed ? 'The rain did not come. ' : ''}One extra run, ${extra.on}.` : m.waits ? 'The week isn’t approved yet. It is the whole farm’s, the houses with it.' : m.approved ? `${m.approved}.` : '';
    return { title, why, dry };
  }
  function needsCard(m) {
    const { title, why } = says(m);
    return h('section.np-card.np-fl-needs', { 'aria-label': 'Water outside', dataset: { hook: 'fields-needs' } }, h('h2', { role: 'status', 'data-own': true }, title), why ? h('p', why) : null,
      m.zones.map(z => named(h('button.np-fl-zone', { type: 'button', 'aria-pressed': String(z.id === at.zone), dataset: { hook: 'fields-zone', zone: z.id }, onclick: () => press(z.id) }, h('b', z.name), z.line(), h('span', { 'data-look': extraOf(z) ? 'go' : null }, extraOf(z) || z.minutes)), 'zone.' + z.id)),
      h('div.np-fl-keys', answers(m).reverse()), m.extra || m.waits ? h('small', 'It is kept in the plan. Nothing is sent to a clock.') : null);
  }
  function handCard(m) {
    if (!m.byHand.length) return null;
    const tanks = root.LRFHouseSections.feeds(m.byHand.map(g => g.id)).filter(f => f.look);
    return h('section.np-card.np-fl-hand', { 'aria-label': 'Watered by hand' }, h('header', h('h3', 'Watered by hand'), h('span', 'no valve')),
      h('div.np-fl-keys', m.byHand.map(g => named(P.key(UI.own(g.name), () => root.LRFWaterView.openGarden(g.id)), 'hand.' + g.id))),
      tanks.map(f => h('div.np-fl-line', h('p', h('b', f.d.name), h('small', { 'data-look': f.look }, f.say)), named(P.key('Open the fill', () => root.LRFWaterView.openDosatrons('feed', f.d.id)), 'fill.' + f.d.id))));
  }

  // ── the map ──
  const LENSES = [['need', 'Needs you'], ['week', 'This week']];
  const SAYS = { need: 'Orange needs water, and its figure is the extra minutes. Striped is watered by hand.', week: 'Against last week: dark blue gets more water, pale blue less, white the same. Striped is watered by hand.' };
  const lookOf = z => (at.lens === 'need' ? (asks(z) || isDry(z) ? 'need' : 'plain') : { more: 'more', less: 'less' }[z.way] || 'plain');
  /** The house a garden is, by its id in Climate; '' for one that has no page there. */
  const houseOf = gardenId => (root.LRFClimateView.on() ? root.LRFHousesData.find(r => root.LRFWaterSeason.resolveGarden(App.state.engine, r)?.id === gardenId)?.id : '') || '';
  function openGarden(id) {
    const house = houseOf(id);
    if (house) root.LRFClimateView.openAt(house);
    else root.LRFWaterView.openGarden(id);
  }
  /** The farm drawn into its box, which on a computer is as high as the beds need and the window has, with every bed in the color of its zone. */
  function drawMap(box, m) {
    const shapes = root.LRFWaterView.bedShapes(), wide = box.clientWidth;
    if (!shapes.length || !wide) return;
    const { plan, mapImageUrl } = App.state, all = root.LRFMapGeo.boxAll(shapes, 0);
    if (!phone()) box.style.height = `${Math.max(360, Math.min(innerHeight - 260, wide * (all.v1 - all.v0) / (all.u1 - all.u0)))}px`;
    const high = box.clientHeight, ratio = wide / high, width = Math.max(all.u1 - all.u0, (all.v1 - all.v0) * ratio) * 1.12, height = width / ratio, x0 = all.u - width / 2, y0 = all.v - height / 2;
    const zoneOf = new Map(m.zones.flatMap(z => z.beds.map(id => [id, z]))), hand = new Set(m.byHand.map(g => g.id)), gardenOf = new Map(plan.beds.map(b => [b.id, b.gardenId])), size = width / wide;
    const el = s('svg', { viewBox: [x0, y0, width, height].join(' '), 'aria-hidden': 'true' },
      s('defs', s('pattern', { id: 'npFlHand', width: 8 * size, height: 8 * size, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, s('rect', { width: 8 * size, height: 8 * size, fill: '#f6f9f6' }), s('rect', { width: 3 * size, height: 8 * size, fill: '#8d9b93' }))),
      mapImageUrl ? s('image', { href: mapImageUrl, width: plan.map?.imgW || 2000, height: plan.map?.imgH || 1200 }) : null);
    for (const q of shapes) {
      const z = zoneOf.get(q.id), gardenId = gardenOf.get(q.id), look = z ? lookOf(z) : hand.has(gardenId) ? 'hand' : 'other', shape = q.round ? { r: q.W / 2 } : { x: -q.W / 2, y: -q.L / 2, width: q.W, height: q.L, rx: q.W / 12 };
      el.append(s(q.round ? 'circle' : 'rect', { ...shape, class: 'np-fl-bed', transform: `translate(${q.x} ${q.y}) rotate(${q.rot})`, 'data-look': look, 'data-on': z && z.id === at.zone ? '' : null, onclick: () => (z ? press(z.id) : openGarden(gardenId)) }));
    }
    // zones that lie side by side would write one figure over the other: the second is left out, and its row beside the map has it
    const marks = [];
    for (const z of m.zones.filter(x => at.lens === 'need' && asks(x))) {
      const own = shapes.filter(q => z.beds.includes(q.id));
      if (!own.length) continue;
      const b = root.LRFMapGeo.boxAll(own, 0), x = (b.u1 - x0) / size, y = (b.v0 - y0) / size;
      if (marks.every(k => Math.hypot(k.x - x, k.y - y) > MARK)) marks.push({ x, y, words: num(z.ask.minutes) });
    }
    box.replaceChildren(el, ...marks.map(k => h('i', { style: { left: `${k.x}px`, top: `${k.y}px` } }, k.words)));
  }
  function mapCard(m) {
    if (!root.LRFWaterView.bedShapes().length) return null;
    const box = h('div.np-fl-map', { role: 'img', 'aria-label': `The farm: ${m.zones.map(z => `${z.name} ${(z.ends || 'not known').toLowerCase()}`).join(', ')}` });
    paints.push(() => drawMap(box, m));
    if (phone()) return box;
    const lens = P.segment('Color the beds by', LENSES, at.lens, to => {
      at.lens = to;
      draw();
    });
    [...lens.children].forEach((b, i) => named(b, 'lens.' + LENSES[i][0]));
    return h('section.np-card.np-fl-farm', { 'aria-label': 'The farm' }, lens, box, h('p', `${SAYS[at.lens]}${App.shows().greenhouses ? ' A house opens its own page.' : ''}`));
  }

  // ── the zone pressed ──
  function cropsIn(z) {
    const eng = App.state.engine, here = z.gardens.flatMap(id => F.units(eng, id, App.today()).climate.occupants).filter(o => z.beds.includes(o.bedId)), names = [...new Set(here.map(o => o.cropId))].map(id => UI.cropName(eng.crop(id).name));
    return `${names.length > 3 ? plural(names.length, 'crop') : names.length ? names.join(', ') : 'Nothing planted now'}, ${plural(z.beds.length, 'bed')}`;
  }
  function zoneBody(z) {
    const why = named(P.key('Why this week', () => {
      at.why = !at.why;
      draw();
    }), 'why');
    why.setAttribute('aria-expanded', String(at.why));
    return [z.says ? z.chart(phone() ? 172 : 196) : h('p', z.none), h('div.np-fl-keys', why, named(P.key('See it in Water', z.open), 'open', 'fields-open'), z.clock ? named(P.key('Open its clock', () => root.LRFWaterView.openClock(z.clock)), 'clock') : null),
      at.why ? h('ul.np-fl-why', z.why.map(x => h('li', x))) : null];
  }
  function zoneCard(m) {
    const z = m.zones.find(x => x.id === at.zone);
    return z ? h('section.np-card.np-fl-pressed', { 'aria-label': z.name, dataset: { zone: z.id } }, h('header', h('h3', { 'data-own': true }, z.name), z.says ? h('span', { 'data-look': LOOK[z.state] }, z.says.words) : null), h('p', `${cropsIn(z)}. ${z.minutes}${/\d min$/.test(z.minutes) ? ' a day' : ''}`), zoneBody(z)) : null;
  }

  // ── what the walk found outside ──
  function healthCard() {
    const houses = F.houseIds(App.state.engine), shows = App.shows(), gardens = App.state.plan.gardens.filter(g => g.active !== false && !houses.includes(g.id) && shows.garden(g));
    const finds = gardens.flatMap(g => root.LRFTodayFarm.findsOf(g.id, App.today()).map(f => ({ ...f, garden: g }))).sort((a, b) => b.worse - a.worse || b.date.localeCompare(a.date)), walk = id => root.LRFWalkView.open(id), list = at.all ? finds : finds.slice(0, FINDS);
    return h('section.np-card.np-fl-health', { 'aria-label': 'Crop health outside', dataset: { hook: 'fields-health' } }, h('header', h('h3', 'Crop health outside')),
      finds.length ? list.map((f, i) => named(h('button.np-fl-line', { type: 'button', onclick: () => walk(f.garden.id) }, h('span', h('b', f.name), h('small', f.place || H.short(f.garden))), h('small', { 'data-look': f.worse ? 'hot' : null }, f.said)), 'find.' + i)) : h('p', 'Nothing found on the farm walk is still open.'),
      h('div.np-fl-keys', finds.length > FINDS ? named(P.key(at.all ? 'Fewer' : `All ${num(finds.length)}`, () => {
        at.all = !at.all;
        draw();
      }), 'finds') : null, named(P.key('Start the walk', () => walk()), 'walk')));
  }

  // ── the page ──
  const bareCard = m => (m.zones.length ? null : h('section.np-card', { 'aria-label': 'Zones' }, h('header', h('h3', 'No zone outside yet')), h('p', 'A zone is the beds one valve waters. With its flow and its beds the planner sizes its minutes each Monday.'), h('footer', named(P.key('Set one up', () => root.LRFWaterView.openPart('Irrigation'), { look: 'pale' }), 'setup'))));
  function phonePage(m) {
    const { title, why, dry } = says(m), keys = m.zones.length ? answers(m) : [];
    return [P.phoneHead('Fields', { note: m.zones.length ? h('span', { 'data-look': dry ? 'hot' : null }, title) : null }), P.phoneSides('fields'), mapCard(m), h('div.np-fl-stack', m.zones.length && why ? h('p.np-fl-said', why) : null, bareCard(m),
      m.zones.map(z => h('section.np-card.np-fl-tile', { 'aria-label': z.name, dataset: { zone: z.id } }, named(h('button', { type: 'button', 'aria-expanded': String(z.id === at.zone), dataset: { hook: 'fields-zone', zone: z.id }, onclick: () => press(z.id) }, h('i', { 'data-look': isDry(z) ? 'hot' : LOOK[z.state] || null }), h('span', h('b', z.name), h('small', z.says ? `${z.says.words}, ${z.says.more[0].toLowerCase()}${z.says.more.slice(1)}` : z.none)), h('b', { 'data-look': extraOf(z) ? 'go' : null }, extraOf(z) || z.minutes)), 'zone.' + z.id),
        z.id === at.zone ? [h('p', cropsIn(z)), zoneBody(z)] : null)), handCard(m), healthCard()), keys.length ? h('div.np-fl-thumb', keys) : null];
  }
  const deskPage = m => h('div.np-fl-page', h('div.np-fl-side', m.zones.length ? needsCard(m) : bareCard(m), handCard(m)), mapCard(m), h('div.np-fl-side', zoneCard(m), healthCard()));
  function draw() {
    if (!shown() || !page) return;
    const m = root.LRFWaterView.forFields(), eng = App.state.engine;
    if (!m) return;
    m.byHand = m.byHand.filter(g => App.state.plan.beds.some(b => b.gardenId === g.id && !eng.isPool(b)));   // the nursery's benches are nobody's field
    if (at.zone && !m.zones.some(z => z.id === at.zone)) at.zone = '';
    if (!at.zone && !phone()) at.zone = m.zones[0]?.id || '';
    const stood = page.scrollTop, kept = page.contains(document.activeElement) ? document.activeElement.dataset.at : '';
    paints = [];
    page.toggleAttribute('data-phone', phone());
    page.replaceChildren(...[phone() ? phonePage(m) : deskPage(m)].flat(3).filter(Boolean));
    paints.forEach(run => run());
    page.scrollTop = stood;
    if (kept) page.querySelector(`[data-at="${CSS.escape(kept)}"]`)?.focus({ preventScroll: true });
  }
  /** The page comes on screen: the forecast is read as Climate has it read, and the clocks as This week has them. */
  function arrive() {
    if (!shown()) return page?.replaceChildren();
    if (!page) document.getElementById('fieldsView').append(page = h('div.np.np-fl', { tabIndex: -1, dataset: { hook: 'fields-page' } }));
    root.LRFClimateView.lend({ open: shown, read: draw });
    draw();
    root.LRFWaterView.clocksRead();
    return undefined;
  }
  function init() {
    App.on('view', arrive);
    for (const event of ['plan', 'phone', 'sync']) App.on(event, draw);
    let width = innerWidth;
    root.addEventListener('resize', () => {
      if (width === innerWidth) return;   // a phone's bars come and go with no change of width
      width = innerWidth;
      draw();
    });
  }
  root.LRFFieldsView = { init, draw };
})(window);

/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The Map, built again (#1389): the whole farm on one light page that stands still. Every bed says what is in it, white beds are open, and the
 * question at the top changes what the beds answer. Its drawings are docs/design/map-look/round-8 on design/all-together.
 *
 * This file is the page: its head, its keys, the strip at its foot, the question's menu and the words over a bed under the pointer. What the
 * beds say is js/mapsay.js (the farm through the year is js/mapyear.js), where they stand js/maplay.js, how they are drawn js/mapdraw.js, the pictures and the camera js/mapview.js. What a
 * press does, a garden opened, a bed's card, This week, Open ground and Find are js/mapacts.js (#1390); planting, moving and arranging by hand are
 * js/mapplant.js, js/mapmove.js and js/maparrange.js (#1391). While the layout is edited the ground itself stands here instead (js/map.js).
 *
 * On a phone (js/mapfarm.js) it is the same page, set out another way: the day, the question and Find over the farm as a tile a garden, a list under
 * it, and the season as a sheet that the day's key brings up. The camera sleeps there, and no picture is painted.
 *
 * It opens on today from the first field date to the first fall frost, else on the fullest day. The day is App.state.date, the Timeline's too;
 * while the season is drawn along or plays, the page goes ahead of it and hands it over when it stands.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, Parts = root.LRFParts, Say = root.LRFMapSay, Care = root.LRFMapCare, Year = root.LRFMapYear, Draw = root.LRFMapDraw;
  const { Spring, LEN, later, drop, clamp, round3, move } = root.LRFSpring;
  const { h, s, clear } = UI;
  const FOOT = 68, REACH = 1.2;
  const page = UI.$('mapPage');
  const own = {};   // the page's parts, once it is made
  let view = null, acts = null, back = null, pointer = null, studio = null, lay = null, say = null, ask = 'name', engine = null, reading = 0, hovered = null, standsOn = null, menuOpen = false, opened = false, touched = false, left = null, away = false, bare = null, fresh = false, photosFrom = null;

  /** While the ground is edited it is js/mapedit.js's, on js/map.js. */
  const showing = () => App.state.view === 'map' && !document.body.dataset.layout;
  /** What is drawn is the plan as it is now. */
  const stands = () => !!say && !!lay && !!lay.gardens.length && standsOn === App.state.engine;
  const today = () => {
    const d = say.dayOf(new Date());
    return { day: clamp(d, 0, say.days - 1), true: d >= 0 && d < say.days };
  };
  const opensOn = () => {
    const t = today();
    return (t.true && t.day >= say.season.from && t.day <= say.season.to) || say.fullest == null ? t.day : say.fullest;
  };

  // ── the page ──
  function make() {
    own.root = page;
    own.whole = Parts.key('Whole farm', () => acts.whole(), { icon: 'left', look: 'white' });
    const turn = (icon, label, by) => {
      const key = Parts.key('', () => acts.next(by), { icon, look: 'white', label });
      key.addEventListener('pointerdown', () => acts.ahead(by));
      return key;
    };
    own.name = h('b', { 'data-own': true });
    own.about = h('small');
    own.words = h('span', own.name);
    own.where = Parts.key(own.words, () => acts.settings(), { look: 'white' });
    if (App.crew) own.where.disabled = true;   // a garden's settings are the grower's: a helper has its name
    else {
      own.where.append(Parts.icon('sliders'));
      own.where.setAttribute('aria-expanded', 'false');
      own.where.title = 'Garden settings';
    }
    own.where.dataset.hook = 'map-garden';
    own.ask = h('button.np-key.np-map-ask', { type: 'button', 'data-look': 'white', 'aria-haspopup': 'menu', 'aria-expanded': 'false', dataset: { hook: 'map-ask' }, onclick: () => menu(!menuOpen) });
    own.week = Parts.key([own.weekName = h('span', 'This week'), ' ', own.weekCount = h('small')], () => acts.week(), { look: 'white', on: false });
    own.open = Parts.key([h('span', 'Open', h('span.np-wide-only', ' ground')), ' ', own.openCount = h('small')], () => acts.open(), { look: 'white', on: false });
    const head = Parts.head('Map', { keys: [own.ask, own.week, own.open, own.plant = Parts.key([h('span', 'Plant', h('span.np-wide-only', ' a crop'))], () => acts.crops(), { icon: 'plus', look: 'go' })] });
    own.keys = head.querySelector('.np-keys');
    own.dayKey = h('button.np-map-daykey', { type: 'button', onclick: () => (Year.is(ask) ? calendar() : season(!page.hasAttribute('data-season'))) }, h('b', own.dayWord = h('span'), Parts.icon('down')), own.dayNote = h('small'));
    own.dayKey.setAttribute('aria-expanded', 'false');
    own.find = Parts.key('', () => find(), { icon: 'find', look: 'white', label: 'Find' });
    own.keys.prepend(own.dayKey);
    own.keys.append(...[own.find, root.LRFScoutGuide.markKey()].filter(Boolean));
    own.three = h('div.np-map-three');
    own.keys.before(h('div.np-way', own.whole), h('div.np-turns', turn('up', 'The garden before', -1), turn('down', 'The next garden', 1)), h('div.np-map-where', { role: 'status' }, own.where, own.about));

    own.date = h('b');
    own.note = h('small');
    own.day = h('button.np-map-day', { type: 'button', id: 'mapDay', 'aria-haspopup': 'dialog', title: 'Pick a day from the calendar', dataset: { hook: 'map-day' }, onclick: calendar }, own.date, own.note);
    own.jump = Parts.key('Today', jump, { look: 'white' });
    own.play = Parts.key('', play, { look: 'white', label: 'Play the season' });
    own.play.classList.add('np-map-play');
    plays('play');
    own.curve = h('div.np-curve', { role: 'slider', tabindex: 0, 'aria-label': 'Day of the season', 'aria-valuemin': 0 });
    const small = (icon, label, act) => Parts.key('', act, { icon, look: 'white', label });
    own.sample = h('p.np-map-sample', { hidden: true }, 'Sample layout');
    own.foot = h('div.np-map-strip', small('left', 'A day back', () => step(-1)), own.day, small('right', 'A day on', () => step(1)), own.jump, own.play, own.curve, own.sample, Parts.key('Close', () => season(false), { look: 'white' }),
      h('div.np-keys', small('minus', 'Farther', () => zoom(-0.6)), small('plus', 'Closer', () => zoom(0.6)), own.back = small('backdrop', 'Background', () => back.near(own.back)), Parts.key('Arrange', () => acts.arrange(), { icon: 'arrange', look: 'white' })));

    own.back.setAttribute('aria-haspopup', 'dialog');
    own.back.setAttribute('aria-expanded', 'false');
    own.doing = h('div.np-map-strip.np-doing', { role: 'group', 'aria-label': 'What comes forward', dataset: { hook: 'map-doing' } });
    own.map = h('div.np-farm-map', { tabindex: 0, role: 'application', 'aria-label': 'The farm. The arrow keys go from bed to bed, up and down from garden to garden, Enter opens.', dataset: { hook: 'new-map' } });
    own.heard = h('p.np-heard', { 'aria-live': 'polite' });
    own.said = h('p.np-said-of', { 'aria-hidden': 'true', dataset: { hook: 'map-said' } });
    own.menu = h('div.np-menu', { role: 'menu', 'aria-label': 'Each bed says' });
    own.none = h('div.np-none', { hidden: true });
    own.scrim = h('div.np-scrim', { onclick: () => (menuOpen ? menu(false) : acts.beside()) });
    own.over = h('div.np-over-map', own.said, own.foot, own.doing, own.scrim, own.menu, own.heard);
    own.stage = h('div.np-stage', own.map, own.over, own.none);
    page.append(head, own.stage);
    own.menuMoves = new Spring({ k: 0 }, [[own.menu, v => ({ transform: move(0, (v.k - 1) * 10), opacity: round3(clamp(v.k)) || '0' })]]);
    slide(own.curve);
    frame();
  }
  /** The keys stand where the hand is: on a phone the three that begin something are over the list under the farm. */
  function frame() {
    if (Parts.onPhone()) {
      own.three.append(own.week, own.open, own.plant);
      own.words.append(own.about);
    } else {
      own.find.before(own.week, own.open, own.plant);
      own.where.after(own.about);
    }
    season(false);
  }
  /** On a phone: the season, up from the foot. */
  function season(on) {
    if (on) {
      menu(false);
      acts.clears();
    } else if (view && view.playing) view.stop();
    if (!on && Parts.onPhone() && own.foot.contains(document.activeElement)) own.dayKey.focus({ preventScroll: true });
    page.toggleAttribute('data-season', on);
    own.dayKey.setAttribute('aria-expanded', String(on));
    if (on) {
      own.wide = own.curve.offsetWidth;
      mark(view.exact);
    }
  }
  const plays = icon => {
    own.play.setAttribute('aria-label', icon === 'play' ? 'Play the season' : 'Pause the season');
    own.play.replaceChildren(Parts.icon(icon), h('span.np-phone-only', icon === 'play' ? 'Play' : 'Pause'));
  };
  function drag(el, act, end) {
    let on = false;
    const stop = () => {
      if (on) end();
      on = false;
    };
    el.addEventListener('pointerdown', p => {
      on = true;
      el.setPointerCapture(p.pointerId);
      act(p);
    });
    el.addEventListener('pointermove', p => {
      if (on) act(p);
    });
    el.addEventListener('pointerup', stop);
    el.addEventListener('pointercancel', stop);
  }
  function slide(el) {
    drag(el, p => {
      const r = el.getBoundingClientRect();
      view.stop();
      view.setDay((p.clientX - r.left) / r.width * (say.days - 1));
    }, () => {
      view.setDay(view.day);
      hand();
    });
  }

  // ── the day ──
  /** Another day, from a key or a door: at once, and the planner's too. */
  function goDay(d) {
    view.stop();
    view.setDay(d);
    hand();
  }
  /** The day the page stands on becomes the planner's, but not the one the page itself opened on: until the grower sets a day or picks something here, Tasks and the Nursery stay on their own week. */
  function hand() {
    drop(own.hands);
    if (!touched && !App.state.sel && say && view.day === opensOn()) {
      left = +App.state.date;
      return;
    }
    if (say && view.day !== opensOn()) touched = true;   // from now on another plan (a sync, an edit) leaves the day alone
    if (say && E.dayDiff(App.state.date, say.dateOf[view.day]) !== 0) App.setDate(say.dateOf[view.day]);
    left = +App.state.date;
  }
  /** The grower picks something, or looks for it, on the day that is drawn: that day is the planner's from now on. */
  function standsHere() {
    touched = true;
    hand();
  }
  const step = days => goDay(view.day + days);
  const jump = () => goDay(view.day === today().day && say.fullest != null ? say.fullest : today().day);
  function play() {
    if (view.playing) {
      view.stop();
      return;
    }
    menu(false);
    acts.plays();
    if (Year.is(ask) && (Year.shows() || Parts.onPhone())) {
      const { from, to, pace } = Year.run(view.day);
      Year.plays(true);
      view.play(from, to, pace);
      return;
    }
    const from = say.season.from - 2, to = Math.min(say.days - 1, say.season.to + 18);
    plays('pause');
    view.play(view.day < from - 3 || view.day > say.season.to - 8 ? from : view.day, to);
  }
  function calendar() {
    view.stop();
    root.LRFSeason.openCalendar(Year.is(ask) ? own.dayKey : own.day);
  }
  function dayIs(day) {
    const t = today();
    if (careFrom && day !== careFrom.day) {   // no day but today has an answer
      careFrom = null;
      root.queueMicrotask(() => {
        if (Care.is(ask) && !careFrom) setAsk('name');
      });
    }
    own.date.textContent = own.dayWord.textContent = say.said(say.dateOf[day]);
    const note = own.note.textContent = day === say.fullest ? 'Fullest day' : day !== t.day ? '' : t.true ? 'Today' : 'First day';
    own.dayNote.replaceChildren('Map', h('span', note && `, ${note.toLowerCase()}`));
    own.jump.textContent = day === t.day && say.fullest != null ? 'Fullest day' : t.true ? 'Today' : say.said(say.dateOf[t.day]);
    const open = say.open(day), from = open ? '' : say.openFrom(day);
    own.openCount.textContent = from ? `from ${from}` : open;
    own.weekName.textContent = t.true && day === t.day ? 'This week' : `${Parts.onPhone() ? 'From' : 'Week of'} ${say.said(say.dateOf[day])}`;
    own.weekCount.textContent = say.week(day);
    own.curve.setAttribute('aria-valuenow', day);
    own.curve.setAttribute('aria-valuetext', own.date.textContent);
    unsay();
    Year.dayIs(day);
    acts.dayIs();
    // while it is drawn along or plays, the rest of the planner hears of the day only when it stands
    drop(own.hands);
    if (!view.playing) own.hands = later(400, hand);
  }
  function mark(exact) {
    Year.mark(exact);
    if (!own.mark) return;
    const share = exact / (say.days - 1);
    own.mark.style.transform = `translateX(${(share * own.wide).toFixed(2)}px)`;
    own.past.style.clipPath = `inset(0 ${(100 - share * 100).toFixed(2)}% 0 0)`;
  }
  /** The season as one line: how many beds are planted, day by day; what is past is stronger. */
  function drawCurve() {
    const H = 44, most = Math.max(1, say.beds.length), last = say.days - 1;
    let line = '';
    for (let d = 0; d <= last; d += 4) line += `L${(d / last * 1000).toFixed(1)} ${(H - 1 - say.planted[d] / most * (H - 6)).toFixed(1)}`;
    const shape = () => s('svg', { viewBox: `0 0 1000 ${H}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' }, s('path.np-area', { d: `M0 ${H}${line}L1000 ${H}Z` }), s('path.np-edge', { d: `M0 ${H}${line}`, 'vector-effect': 'non-scaling-stroke' }));
    own.past = shape();
    own.past.classList.add('np-past');
    own.mark = h('i');
    const months = UI.MONTHS.map((m, i) => h('u', { style: { left: `${(say.dayOf(new Date(App.planYear(), i, 1)) / last * 100).toFixed(2)}%` } }, m));
    clear(own.curve).append(shape(), own.past, ...months, own.mark);
    own.curve.setAttribute('aria-valuemax', last);
    own.wide = own.curve.offsetWidth;
  }

  // ── the question: which word the beds say. Its key names it, and gives the farm's own figure ──
  function asked() {
    const words = { name: ['Variety'], date: ['Next date'], next: ['What follows'], money: ['Revenue ', h('small', ask === 'money' ? say.total() : '')], use: ['In use ', h('small', ask === 'use' ? say.use() : '')], water: ['Water'], fertility: ['Fertility'], health: ['Health'], year: ['The Year'] }[ask];
    own.ask.replaceChildren(h('span', ...words), Parts.icon('down'));
  }
  /** The day the menu's beds are drawn on: the page's; in winter, when too few beds are planted, the fullest. */
  function sampleBeds() {
    const now = { day: view.day, beds: say.sample(view.day) };
    if (now.beds.length === 3 || say.fullest == null) return now;
    const full = { day: say.fullest, beds: say.sample(say.fullest) };
    return full.beds.length > now.beds.length ? full : now;
  }
  const ROW = 108, LOW = 84, BED = 28, ROUND = 12 / 5.4;   // a line of the menu, the lowest that has room for two beds, and one bed in it; how much larger than a unit of the Map it is drawn, for a garden's corner of 12
  /** Its beds, drawn by the Map's own painter, as each question has them. */
  function drawBeds(x, wide) {
    const tall = x.beds.length * BED + 6, dpr = root.devicePixelRatio || 1;
    Draw.dress(studio.ground);
    for (const c of own.menu.querySelectorAll('canvas')) {
      const { ask } = c.closest('button').dataset;
      c.width = wide * dpr;
      c.height = tall * dpr;
      c.style.width = `${wide}px`;
      c.style.height = `${tall}px`;
      const g = c.getContext('2d');
      g.scale(dpr, dpr);
      if (Year.is(ask)) Year.sample(c, x.beds, x.day, wide, tall);
      else Draw.garden(g, say.sampled(x.beds, x.day, ask, [0, 0, wide / ROUND, tall / ROUND]), { S: ROUND, dpr });
    }
  }
  async function drawMenu() {
    const phone = Parts.onPhone(), figure = { money: `${say.total()} this season`, use: `${say.use()} across the farm` };
    // a phone's lines give every bed its next date, whatever is asked
    const list = Say.QUESTIONS.filter(q => (q[0] !== 'date' || !phone) && !(App.crew && Care.is(q[0]))), x = sampleBeds();
    const room = own.over.offsetHeight - 72, low = room < list.length * LOW;
    if (room < list.length * ROW) x.beds = x.beds.slice(0, low ? 1 : 2);   // a low window: fewer beds, and every question is still in sight
    own.menu.toggleAttribute('data-low', low);
    clear(own.menu).append(h('p', 'Each bed says', x.beds.length && x.day !== view.day ? h('span', `, on ${say.said(say.dateOf[x.day])}`) : null), ...list.map(([key, name, what]) => h('button', { type: 'button', role: 'menuitemradio', 'aria-checked': String(key === ask), dataset: { ask: key }, onclick: () => setAsk(key) },
      x.beds.length ? h('canvas', { 'aria-hidden': 'true' }) : null, h('span', h('b', name), h('small', what), figure[key] ? h('small', figure[key]) : null), key === ask ? hill() : null)));
    if (!x.beds.length) return;
    const wide = phone ? 160 : low ? 140 : 210, reader = say;
    drawBeds(x, wide);
    // the page itself may not have these pictures yet: a phone has none, a computer keeps them once its first farm stands
    if (await pictures(x.beds.flatMap(b => reader.partsOf(b, x.day).concat(reader.followOf(b, reader.partsOf(b, x.day), x.day).then || [])).flatMap(p => p.photos || [])) && menuOpen && say === reader) drawBeds(x, wide);
  }
  const hill = () => s('svg', { viewBox: '0 0 240 60', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, s('path', { d: 'M0 44C40 26 78 22 122 34s78 6 118-14v40H0z' }), s('path', { d: 'M0 56C50 40 96 40 140 48s66 0 100-16v28H0z' }));
  function menu(on) {
    if (on === menuOpen || !say) return;
    menuOpen = on;
    if (on) drawMenu();
    if (Parts.onPhone()) own.menu.style.left = '';
    else if (on) {
      const k = own.ask.getBoundingClientRect(), o = own.over.getBoundingClientRect();
      own.menu.style.left = `${Math.round(Math.min(k.left - o.left, o.width - own.menu.offsetWidth - 12))}px`;
    }
    own.menu.toggleAttribute('data-on', on);
    own.menu.inert = !on;
    own.ask.setAttribute('aria-expanded', String(on));
    own.menuMoves.go({ k: on ? 1 : 0 }, { d: LEN.small });
    if (on) own.menu.querySelector('[aria-checked="true"]').focus({ preventScroll: true });
  }
  function setAsk(next) {
    if (menuOpen) own.ask.focus({ preventScroll: true });
    menu(false);
    if (next === ask || (App.crew && Care.is(next))) return;
    if (Year.is(ask)) {
      view.stop();
      Year.leave();
    }
    const back = careFrom;
    careFrom = null;
    if (Care.is(next)) toToday(back);
    ask = next;
    Care.leave();   // the card that is pressed belongs to the question before
    unsay();
    asked();
    view.setAsk(ask);
    acts.asked();
    root.LRFMapLens.asked();
    if (Care.is(ask)) found();
    else if (back && view.day === back.day && back.was !== back.day) goDay(back.was);
  }
  /** Water, Fertility and Health answer for today, so the Map goes there, and back to the day it was on once something else is asked. back: where it came from already. */
  let careFrom = null;
  function toToday(back) {
    const t = today(), was = back ? back.was : view.day;
    if (t.true) {
      touched = true;   // a plan that is read again stays on this day
      if (view.day !== t.day) goDay(t.day);
    }
    careFrom = { was, day: view.day };
  }
  /** The pictures of what was found come after the beds that name them. */
  async function found() {
    if (Parts.onPhone() || !await photos(say)) return;
    view.photos = (view.photos || 0) + 1;
    view.refresh();
  }
  /** The soil dries, a valve shuts and a keep out ends while the page is open. */
  function minute() {
    if (document.hidden || !showing() || !stands() || !Care.is(ask)) return;
    const t = today(), back = careFrom;
    if (t.true && back && t.day !== back.day) {   // midnight has passed
      careFrom = null;
      toToday(back);
    }
    if (!Care.changed(ask)) return;
    acts.careIs();
    found();
  }

  // ── a bed under the pointer: the line and the tray, and what stands in it on the line of the gardens' names. A name in the way steps aside ──
  function point(p) {
    const tool = acts.tool();
    if (tool && tool.hover) {
      tool.hover(p);
      return;
    }
    if (!say || !p || view.mode || !lay.box || acts.garden.now) {
      unsay();
      return;
    }
    const [x, y] = view.at(...p), inside = b => x >= b.q[0] - REACH && x <= b.q[0] + b.q[2] + REACH && y >= b.q[1] - REACH && y <= b.q[1] + b.q[3] + REACH;
    let b = hovered && lay.bed(hovered);
    if (!b || !inside(b)) b = lay.gardens.flatMap(g => g.beds).find(inside);
    if (!b) {
      if (hovered && !own.leaves) own.leaves = later(150, unsay);
      return;
    }
    drop(own.leaves);
    own.leaves = null;
    if (hovered === b.id) return;
    const first = !hovered;
    hovered = b.id;
    sayOf(lay.bed(b.id), first);
    const { opens } = lay.bed(b.id);
    drop(own.makes);
    own.makes = later(60, () => {
      if (hovered && lay.bed(hovered).opens === opens && !acts.garden.now) acts.over(opens);
    });
  }
  function sayOf(b, first) {
    const tool = acts.tool(), { name, rest, label } = (tool && tool.pointed(b.id)) || say.pointed(b.id, view.day, ask), onBed = b.garden.kind === 'beds', kin = onBed && !tool && !Year.shows() ? say.kin(b.id, view.day) : [];
    if (view.front) pointer.to(null);   // what comes forward is what a press means now
    else pointer.to(b.id, kin, false, marked);
    const [what, when] = label || [name, rest];
    own.said.replaceChildren(h('b', what), ...(when ? [h('span', when.charAt(0).toUpperCase() + when.slice(1))] : []));
    own.said.toggleAttribute('data-first', first);
    // beside the bed: after it, or before it where the page ends
    const w = own.said.offsetWidth, tall = own.said.offsetHeight, r = view.place(b.id), after = r[0] + r[2] + 10;
    const x = Math.round(after + w <= view.w - 8 ? after : Math.max(8, r[0] - w - 10)), y = Math.round(clamp(r[1] + (r[3] - tall) / 2, 4, Math.max(4, view.h - view.foot - tall - 8)));
    own.said.style.transform = `translate(${x}px,${y}px)`;
    own.said.dataset.on = '';
    aside([x, y, w, tall]);
  }
  function aside(box) {
    for (const n of view.names.values()) {
      const q = box && n.text && view.screen(n.g.sheet), left = q ? q[0] + 1 + (n.aside || 0) : 0, hit = !!q && left < box[0] + box[2] && left + n.w > box[0] && q[1] - n.up < box[1] + box[3] && q[1] - n.up + 16 > box[1];
      n.el.toggleAttribute('data-aside', hit);
    }
  }
  function unsay() {
    drop(own.leaves);
    own.leaves = null;
    if (!hovered) return;
    hovered = null;
    pointer.to(marked, [], !!marked);
    delete own.said.dataset.on;
    aside(null);
  }
  /** The bed whose card is open on the farm itself; null: none. The others step back. */
  let marked = null;
  function mark1(id) {
    marked = id;
    if (pointer && !hovered && !Parts.onPhone()) pointer.to(id, [], !!id);
  }

  // ── without a mouse: the farm is one stop of the Tab key; the arrows go from bed to bed in it ──
  let stop = null;   // the bed the keyboard is on, or a garden without beds of its own (the crates)
  const stops = () => acts.garden.order().flatMap(g => (g.beds.length ? g.beds.map(b => ({ id: b.id, garden: g })) : [{ id: null, garden: g }]));
  /** A bed in words: its garden, its number, what stands in it and its next date. */
  function words(id, g) {
    if (g.kind === 'crates') {
      const c = id && say.crateCard(id, view.day);
      return c ? `${c.name}, ${c.sub}` : `${g.name}, ${say.headline(g, view.day)}`;
    }
    if (Year.shows()) return Year.words(id, view.day);
    const b = lay.bed(id), { name, rest } = say.pointed(id, view.day, Care.is(ask) ? ask : 'name');
    return `${b.garden.name}, ${g.kind === 'towers' ? `tower ${b.bed.bed}` : b.number ? `bed ${b.number}` : b.called}: ${name}${rest ? `, ${rest}` : ''}`;
  }
  function standAt(at) {
    stop = at;
    const g = at.garden;
    own.heard.textContent = words(at.id, g);
    if (!at.id) {
      unsay();
      return;
    }
    const first = !hovered;
    if (hovered === at.id) return;
    hovered = at.id;
    sayOf(lay.bed(at.id), first);
  }
  function walk(e) {
    const all = stops(), i = Math.max(0, all.findIndex(x => stop && x.id === stop.id && x.garden.id === stop.garden.id)), here = all[i];
    if (e.key === 'Enter' || e.key === ' ') {
      if (here.id) acts.enter(here.id);
      else {
        acts.goGarden(here.garden.ids[0]);
        acts.garden.now.beds.querySelector('button').focus({ preventScroll: true });
      }
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') standAt(all[(i + (e.key === 'ArrowLeft' ? all.length - 1 : 1)) % all.length]);
    else {
      const gardens = [...new Set(all.map(x => x.garden))], g = gardens[(gardens.indexOf(here.garden) + (e.key === 'ArrowUp' ? gardens.length - 1 : 1)) % gardens.length];
      standAt(all.find(x => x.garden === g));
    }
  }
  /** In an opened garden the arrows go from bed to bed too; Enter is the button's own. */
  function walkOpen(e) {
    const all = [...acts.garden.now.beds.querySelectorAll('button')], i = all.indexOf(document.activeElement), to = all[(i + (/Left|Up/.test(e.key) ? all.length - 1 : 1)) % all.length];
    for (const b of all) b.tabIndex = b === to ? 0 : -1;
    to.focus();
  }
  /**
   * The page takes the keyboard back from what has gone (a drawer, a garden). Out of a box the grower typed in, or after a letter that is a key of the
   * page, it does so quietly: the browser would show that as the keyboard having come to the farm, with its outline and a bed's words.
   */
  function takeFocus() {
    own.map.toggleAttribute('data-quiet', !tabbed || (!!document.activeElement && document.activeElement.matches('input, textarea, select')));
    ((Parts.onPhone() && acts.garden.el) || own.map).focus({ preventScroll: true });   // while the page turns to a phone's, the garden is still the computer's
  }
  /**
   * The keys mean the beds only where the keyboard brought the grower: after a press with the mouse the arrows stay the days. The browser alone can't
   * tell: it takes a bed pressed with the mouse for the keyboard's at the first key after it.
   */
  let tabbed = false;   // Tab since the last press
  const walks = el => tabbed && !!el && el.matches(':focus-visible') && !el.hasAttribute('data-quiet') && (el === own.map ? 'farm' : el.closest('.np-map-beds') ? 'garden' : '');

  const zoom = by => view.zoomBy(by, view.w / 2, (view.h - view.foot) / 2);
  /** The page may have another size: the farm and an open garden are fitted to it. */
  function fit() {
    const was = [view.w, view.h, view.dpr].join();
    view.resize();
    if (!stands() || was === [view.w, view.h, view.dpr].join()) return;
    shape();
    acts.resize();
  }
  /** The room for the farm on this screen, in pixels, as js/mapview.js counts it (home). */
  const room = () => (view.w ? { wide: view.w - 56, high: view.h - FOOT - 52 } : undefined);
  const read = eng => {
    const all = root.LRFMapLay.read(eng, App.shows(eng), Say.several(eng, App.shows(eng)), Parts.onPhone() ? undefined : room());
    return Parts.onPhone() ? root.LRFMapFarm.whole(all) : all;
  };
  const looks = l => JSON.stringify([l.box, l.gardens.map(g => g.fold)]);
  /** The farm for the page as it is now. The reader speaks of the tens a big field has here, so with other rows it is another. */
  function laid(eng, was) {
    lay = read(eng);
    if (looks(lay) === looks(was)) return false;
    say = Say.of(eng, lay);
    return true;
  }
  /** A big field has other rows on another page. */
  function shape() {
    if (!lay.gardens.length || !laid(standsOn, lay)) return;
    back.dress();
    view.farm(lay, say, ask);
    view.stand(view.home());
    acts.laid();
    back.farm();
  }
  /** The planner has come to a phone, or has left it: a window made narrow, a phone turned. The plan is read again for the other page. */
  function turned() {
    if (!view) return;
    menu(false);
    view.stop();
    view.sleep(Parts.onPhone());
    view.size();
    frame();
    acts.turned();
    engine = standsOn = null;
    reading++;   // a reading still under way was made for the other page
    page.removeAttribute('data-ready');
    plan();
  }
  const far = () => page.toggleAttribute('data-near', view.near());

  // ── the plan ──
  const colors = () => {
    const css = root.getComputedStyle(page);
    return Object.fromEntries(Draw.COLORS.map(name => [name, css.getPropertyValue(`--np-map-${name}`).trim()]));
  };
  async function start() {
    make();
    studio = new root.LRFMapPaint.Studio();
    if (Parts.onPhone()) Draw.wear(colors());
    else own.painter = studio.open(colors());
    view = new root.LRFMapView.View(own.map, { studio, foot: FOOT, tell: { day: dayIs, mark, far, point, press: p => acts.press(p), take: (...a) => acts.take(...a), rest: () => {
      far();
      if (marked) mark1(marked);
      const tool = acts && acts.tool();
      if (tool && tool.rest) tool.rest();
    }, hand: () => {
      menu(false);
      const tool = acts.tool();
      if (tool && tool.hand) tool.hand();
      if (marked && !hovered) pointer.off();
    }, stop: () => {
      plays('play');
      Year.plays(false);
      hand();
      if (Parts.onPhone()) acts.garden.redraw();   // its list waits while the season plays
    } } });
    view.sleep(Parts.onPhone());
    Year.create({ own, view, idle: () => studio.idle(), go: goDay, play, today: () => goDay(today().day), slides: exact => {
      view.stop();
      view.setDay(exact);
    }, slid: () => {
      view.setDay(view.day);
      hand();
    } });
    acts = root.LRFMapActs.create({ own, view, studio, say: () => say, lay: () => lay, stands: () => showing() && stands(), ask: setAsk, day: goDay, pick: standsHere, unsay, words, takeFocus, season, mark: mark1, stand: id => {
      const b = id && lay.bed(id);
      if (b) stop = { id, garden: b.opens };
    } });
    own.map.addEventListener('pointerdown', e => {
      own.map.setAttribute('data-quiet', '');   // from here on the grower has the mouse in hand
      if (e.button || !hovered || acts.garden.now) return;
      acts.down(lay.bed(hovered).opens);
    });
    own.map.addEventListener('focus', () => {
      if (walks(own.map) && say && !acts.garden.now) standAt(stop || stops()[0]);
    });
    own.map.addEventListener('blur', () => {
      own.map.removeAttribute('data-quiet');
      unsay();
    });
    back = root.LRFMapBack.create({ page, view, studio, changed: () => acts.garden.redraw() });
    pointer = new root.LRFMapPoint.Pointer(own.over, { place: id => view.place(id), garden: id => lay.bed(id).garden.id, bedsOf: id => lay.gardens.find(g => g.id === id).beds.map(b => b.id) });
    new ResizeObserver(() => {
      if (!showing()) return;
      unsay();
      fit();
      own.wide = own.curve.offsetWidth;
      if (say) mark(view.exact);
    }).observe(own.map);
    // the strip is a little narrower while the grower is near
    new ResizeObserver(() => {
      own.wide = own.curve.offsetWidth;
      if (say) mark(view.exact);
    }).observe(own.curve);
    // the letters: waited for a little. When they come later than that (a slow line, the first time), the farm is drawn again with them
    let drawn = false;
    const letters = Promise.all([400, 600].map(weight => document.fonts.load(`${weight} 14px "Instrument Sans"`))).then(() => {
      Draw.forget();
      if (!drawn || !say) return;
      view.photos = (view.photos || 0) + 1;
      view.refresh();
    }, () => {});
    await Promise.race([letters, new Promise(done => root.setTimeout(done, 1500))]);
    drawn = true;
  }
  /** The painter, and the varieties' pictures for it: a computer's farm and paper need them, a phone's page doesn't. */
  async function paints(say) {
    own.painter = own.painter || studio.open(colors());
    await own.painter;
    if (await photos(say)) view.photos = (view.photos || 0) + 1;
  }
  /** The pictures the Map can need, as the planner keeps them. A variety with none is a bed without a picture. */
  async function photos(say) {
    const turn = root.LRFThumbs.turn();
    if (photosFrom && photosFrom.turn === turn && photosFrom.say === say && !Care.is(ask)) return false;
    const list = say.photos().filter(id => root.LRFThumbs.pic(id)), finds = Promise.all(Care.pictures(ask).map(async uri => [uri, await blobOf(uri).catch(() => null)]));
    const [varieties, tower, found] = await Promise.all([blobs(list), say.towers ? towerBlobs() : [], finds]);
    photosFrom = { turn, say };
    return studio.photos(new Map([...varieties, ...tower, ...found.filter(([, blob]) => blob)]));
  }
  const blobOf = async uri => {
    if (!kept.has(uri)) kept.set(uri, await (await fetch(uri)).blob());
    return kept.get(uri);
  };
  const blobs = list => Promise.all(list.map(async id => [id, await blobOf(root.LRFThumbs.pic(id))]));
  /** The pictures a tower is drawn from (js/towerpic.js). Off line before they were ever read there are none, and a tower is a round bed. */
  const towerBlobs = () => Promise.all(Object.entries(root.LRFTowerPic.FILES).map(async ([name, uri]) => [`pictures/${name}`, await blobOf(uri)])).catch(() => []);
  /** These varieties' pictures for what the page draws itself. True: some were not there before. */
  async function pictures(ids) {
    const list = [...new Set(ids)].filter(id => root.LRFThumbs.pic(id) && !(id in studio.here));
    if (list.length) await studio.take(await blobs(list));
    return list.length > 0;
  }
  const kept = new Map();
  /** Another plan: read ahead a little at a time between frames; the last picture stays until the reading is done. */
  function plan() {
    if (!showing() || !App.state.ready) return;
    const eng = App.state.engine;
    if (engine === eng) return;
    engine = eng;
    const turn = ++reading;
    if (!page.childElementCount) own.started = start();
    own.started.then(() => {
      if (turn !== reading) return;
      const next = read(eng), reader = Say.of(eng, next);
      empty(next);
      const more = () => {
        if (turn !== reading) return;
        if (reader.work(4)) stand(next, reader, turn);
        else root.setTimeout(more, 0);
      };
      more();
    });
  }
  async function stand(next, reader, turn) {
    // until its pictures are here the last plan is what the page shows and answers for
    if (next.gardens.length && !Parts.onPhone()) await paints(reader);
    if (turn !== reading) return;
    [say, lay] = [reader, next];
    laid(engine, next);   // the page may have another size since
    unsay();
    bare = lay.gardens.length ? null : engine;
    if (bare) return;
    const stood = view.day, stayed = opened && !fresh && !away;
    view.day = -1;
    own.sample.hidden = !App.isSample();
    drawCurve();
    standsOn = engine;
    // a door that brought the grower here (Find, Tasks, Forecast) or the Timeline has set the day; a change made on the page itself leaves the day that is drawn
    const set = left != null && +App.state.date !== left, chosen = touched || !!App.state.sel;
    const day = clamp(set || (chosen && !stayed) ? E.dayDiff(App.state.date, say.dateOf[0]) : chosen ? stood : opensOn(), 0, say.days - 1);
    away = false;
    view.day = day;
    view.exact = day;
    back.dress();
    view.farm(lay, say, ask);
    if (fresh) view.stand(view.home());
    fresh = false;
    acts.takes();
    dayIs(day);
    mark(day);
    hand();
    asked();
    far();
    acts.farm();
    if (Care.is(ask)) minute();
    back.farm();
    if (!page.hasAttribute('data-ready')) settle();
    opened = true;
  }
  /** Once the first pictures stand: the gardens come, and what the hand will need is used once, unseen. */
  function settle() {
    if (Parts.onPhone()) {
      page.setAttribute('data-ready', '');
      return;
    }
    const turn = reading;   // the plan is read again while this waits (a window made narrow, a change): that reading settles by itself
    const wait = act => (turn !== reading ? null : studio.idle() ? act() : root.setTimeout(() => wait(act), 40));
    wait(() => {
      view.arrive();
      view.ready().then(() => wait(() => {
        page.setAttribute('data-ready', '');
        studio.keep();
      }));
    });
  }
  /** A farm with no bed yet: what to do first, and no empty card. */
  function empty(next) {
    const none = !next.gardens.length;
    own.none.hidden = !none;
    own.over.hidden = none;
    own.map.hidden = none;
    page.toggleAttribute('data-none', none);
    if (none && !own.none.childElementCount) own.none.append(...[h('p', h('b', 'No bed is drawn yet.'), App.crew ? null : h('span', 'Make your first garden, and every crop has a place to go.')), App.crew ? null : Parts.key('Make a garden', () => {
      root.LRFGardenMaker.open();
    }, { look: 'go' })].filter(Boolean));
  }

  // ── keys: a day back and on, / Find, W this week, O open ground, 1 to 8 the question, Esc one step back; from bed to bed where the keyboard is on them ──
  function key(e) {
    if (!showing() || !say || !lay.gardens.length || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open], .card-cal, .card-menu, #shareAsk') || e.target.closest?.('#pocket') || (e.key === 'Escape' && document.querySelector('#pocket:not([hidden])'))) return;   // Scout has its own keys, and Esc closes Scout first
    const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName || '') || e.target.isContentEditable;
    if (typing && !(e.key === 'Escape' && ['find', 'crops', 'garden'].includes(acts.mode()))) return;
    const at = /^Arrow|^Enter$|^ $/.test(e.key) && !menuOpen ? walks(document.activeElement) : '', tool = acts.tool(), rests = !!tool || !!App.crew || acts.waits(), act = !rests && { '/': acts.find, w: acts.week, o: acts.open, p: () => acts.crops(), a: acts.arrange }[e.key.toLowerCase()];
    if (at === 'farm') {
      walk(e);
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (at === 'garden' && /^Arrow/.test(e.key)) {
      walkOpen(e);
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    const n = Say.QUESTIONS[+e.key - 1], inMenu = menuOpen && /^Arrow(Up|Down)$/.test(e.key);
    if (inMenu) {
      const all = [...own.menu.querySelectorAll('button')], at = all.indexOf(document.activeElement);
      all[(at + (e.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length].focus();
    } else if (n) {
      if (!rests) setAsk(n[0]);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') step((e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 7 : 1));
    else if (e.key === 'Escape' && menuOpen) {
      menu(false);
      own.ask.focus();
    } else if (e.key === 'Escape' && page.hasAttribute('data-season')) season(false);
    else if (act) act();
    else if (!(e.key === 'Escape' && acts.esc())) return;
    e.preventDefault();
    e.stopPropagation();   // the planner's own Esc and "/" have been answered here
  }

  /** Where a bed is drawn now, in the window's pixels: for what is asked beside it. Null: this page does not show it. */
  function boxOf(id) {
    if (!showing() || !say || !lay.bed(id)) return null;
    const button = own.stage.querySelector(`${Parts.onPhone() ? '.np-fm:not([hidden])' : '.np-open > .np-map-beds'} [data-bed="${CSS.escape(id)}"]`);
    if (button) return button.getBoundingClientRect();
    if (Parts.onPhone()) return null;
    const r = own.map.getBoundingClientRect(), [x, y, w, tall] = view.place(id);
    return new DOMRect(r.left + x, r.top + y, w, tall);
  }
  /** Once the page is made, which the first door may have to wait for. */
  const started = act => (own.started ? own.started.then(act) : null);
  /** The bed, and the one planting in it, at a point of the window: for the menu of a right click. */
  function under(x, y) {
    if (!showing() || !say || !lay.box) return null;
    const el = document.elementFromPoint(x, y), button = el && el.closest('.np-map-beds button, .np-fm [data-bed]');
    let id = button && button.dataset.bed;
    if (!id && el && own.map.contains(el) && !acts.garden.now) {
      const r = own.map.getBoundingClientRect(), b = view.nearest(view.at(x - r.left, y - r.top), lay.gardens.flatMap(g => g.beds), q => q.q, 3);
      id = b && b.id;
    }
    if (!id || !lay.bed(id)) return null;
    const crops = say.cropsOn(id, view.day);
    return { bed: id, planting: crops.length === 1 ? crops[0].id : null };
  }

  function init() {
    const shown = () => {
      page.hidden = !showing();
      if (!showing()) {
        away = true;
        if (back) back.close();
        if (view) view.stop();
        drop(own.hands);   // the day belongs to the page the grower goes to from here on
        unsay();
        return;
      }
      if (view) {
        fit();
        if (say) back.farm();
        if (own.curve) own.wide = own.curve.offsetWidth;
      }
      plan();
      if (!acts || !say || standsOn !== App.state.engine) return;
      // the Timeline may have gone to another day, and a door may have picked something, while this page was away
      const day = clamp(E.dayDiff(App.state.date, say.dateOf[0]), 0, say.days - 1);
      if (day !== view.day && (touched || App.state.sel || +App.state.date !== left)) view.setDay(day);
      away = false;
      // the door goes on after this: what it picks counts, and no longer what was picked before it
      root.queueMicrotask(() => {
        if (!showing() || standsOn !== App.state.engine) return;
        acts.follow();
        acts.run();
      });
    };
    App.on('view', shown);
    App.on('phone', turned);
    App.on('plan', plan);
    App.on('ghost', () => {
      if (showing() && acts && say && standsOn === App.state.engine) acts.run();
    });
    App.on('sel', () => {
      if (!showing() || !acts) return;
      // picked by a door while the page still stood on the day it opened on: it goes to the door's
      const day = App.state.sel && !touched && say && standsOn === App.state.engine ? E.dayDiff(App.state.date, say.dateOf[0]) : view.day;
      if (App.state.sel) touched = true;
      if (day !== view.day) view.setDay(day);
      acts.follow();
    });
    App.on('date', how => {
      if (how && how.moved && showing() && standsOn !== App.state.engine) touched = true;   // a door's day, before the plan has been read
      if (!(how && how.moved) || !showing() || !say || !lay.gardens.length || engine !== App.state.engine || view.playing) return;
      const day = E.dayDiff(App.state.date, say.dateOf[0]);
      if (day === view.day) return;
      touched = true;
      view.setDay(day);
    });
    root.setInterval(minute, 60000);
    document.addEventListener('visibilitychange', minute);
    App.on('sync', minute);
    App.on('plan', minute);   // a look written down, a part switched off
    root.LRFThumbs.on(async () => {
      if (!showing() || !opened) return;
      if (Parts.onPhone()) acts.garden.redraw();
      else if (await photos(say)) {
        view.photos = (view.photos || 0) + 1;
        view.refresh();
      }
    });
    root.addEventListener('keydown', e => {
      if (e.key === 'Tab') tabbed = true;
      key(e);
    }, true);
    document.addEventListener('pointerdown', e => {
      tabbed = false;
      if (menuOpen && !own.menu.contains(e.target) && !own.ask.contains(e.target)) menu(false);
    }, true);
  }
  // ── doors ──
  /** A bed picked elsewhere, brought forward: its garden opens, or the one open changes. */
  function reveal(id) {
    if (showing() && acts) acts.reveal(id);
  }
  /** Another farm, another year or a file was opened: the whole farm again on its usual day, with nothing picked or in hand. */
  function anew() {
    touched = false;
    fresh = true;
    if (opened) acts.anew();
  }
  /** What the rest of the planner has to say of the beds has changed, though the plan has not: they are read again. */
  function redraw() {
    if (showing() && acts && say) acts.redraw();
  }
  /** The plan has been read and every garden stands. False: the farm has no bed to draw, or the page was left before it stood. */
  async function whenReady() {
    while (!(page.hasAttribute('data-ready') && standsOn === App.state.engine)) {
      if (!showing() || bare === App.state.engine) return false;
      await new Promise(done => root.setTimeout(done, 60));
    }
    await studio.keep();
    return true;
  }
  /** The same, and the painter has every picture: for paper. */
  async function forPaper() {
    if (!await whenReady()) return false;
    await paints(say);
    await studio.keep();
    return true;
  }
  /** Loose ends, for the plantings that wait: the crops, with those first. */
  const crops = bed => whenReady().then(ok => ok && acts.crops(bed));
  const garden = id => started(() => acts.goGarden(id));
  /** A garden's own settings, open on the Map. */
  const settings = id => started(() => {
    acts.goGarden(id);
    acts.settings();
  });
  /** The bar's Find, while this page is on screen: its own drawer, with what the planner finds elsewhere under it. */
  function find() {
    if (!showing() || !acts || !say || !lay.gardens.length) return false;
    standsHere();
    acts.find();
    return true;
  }
  root.LRFMapPage = { init, showing, day: () => (say && view ? say.dateOf[view.day] : App.state.date), view: () => view, say: () => say, lay: () => lay, acts: () => acts, ask: () => ask, setAsk, careNow: minute, point, under, boxOf, find, crops, garden, settings, behind: () => whenReady().then(ok => ok && back.open()), reveal, redraw, anew, whenReady, forPaper,
    /** Where js/card.js draws today's crop card: in All details while that is open. */
    details: () => (showing() && acts ? acts.details() : null), full: id => acts.full(id), studio: () => studio };
})(window);

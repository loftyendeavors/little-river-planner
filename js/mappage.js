/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The Map, built again (#1389): the whole farm on one light page that stands still. Every bed says what is in it, white beds are open, and five
 * questions change what the beds answer. Kept by the owner as drawn, December 25, 2026 (docs/design/map-look/round-8 on design/all-together).
 *
 * This file is the page: its head, its keys, the strip at its foot, the question's menu and the words over a bed under the pointer. What the
 * beds say is js/mapsay.js, where they stand js/maplay.js, how they are drawn js/mapdraw.js, the pictures and the camera js/mapview.js.
 *
 * Until step 3 (#1391) brings it to main it opens at an address of its own, …/#new-map, as the view "newmap", and today's Map stays whole. This
 * week, Open ground, Plant a crop and Arrange stand on it with their figures and answer in steps 2 and 3.
 *
 * It opens on today from the first field date to the first fall frost, else on the fullest day. The day is App.state.date, the Timeline's too;
 * while the season is drawn along or plays, the page goes ahead of it and hands it over when it stands.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, Parts = root.LRFParts, Say = root.LRFMapSay, Draw = root.LRFMapDraw;
  const { Spring, LEN, later, drop, clamp, round3, move } = root.LRFSpring;
  const { h, s, clear } = UI;
  const VIEW = 'newmap', FOOT = 68, REACH = 1.2;
  const page = UI.$('mapPage'), wanted = () => /(^|#|,)new-map\b/.test(root.location.hash);
  const own = {};   // the page's parts, once it is made
  let view = null, pointer = null, studio = null, lay = null, say = null, ask = 'name', engine = null, reading = 0, hovered = null, menuOpen = false, opened = false, touched = false, photosFrom = null;

  const showing = () => App.state.view === VIEW;
  const today = () => {
    const d = say.dayOf(new Date());
    return { day: clamp(d, 0, say.days - 1), true: d >= 0 && d < say.days };
  };
  const opensOn = () => {
    const t = today();
    return (t.true && t.day >= say.season.from && t.day <= say.season.to) || say.fullest == null ? t.day : say.fullest;
  };

  // ── the page ──
  const pages = () => [['map', 'Map'], ['timeline', 'Timeline'], ['succession', 'Successions']];
  /** A key that stands here and answers in a later step. */
  const waits = el => {
    el.setAttribute('aria-disabled', 'true');
    return el;
  };
  function make() {
    own.whole = Parts.key('Whole farm', () => view.fly(view.home()), { icon: 'left', look: 'white' });
    own.ask = h('button.np-key.np-ask', { type: 'button', 'data-look': 'white', 'aria-haspopup': 'menu', 'aria-expanded': 'false', dataset: { hook: 'map-ask' }, onclick: () => menu(!menuOpen) });
    own.week = waits(Parts.key(['This week ', own.weekCount = h('small')], null, { look: 'white' }));
    own.open = waits(Parts.key(['Open ground ', own.openCount = h('small')], null, { look: 'white' }));
    const head = Parts.head('Plan', { tabs: pages(), view: 'map', open: id => (id === 'map' ? null : root.LRFSowView.openPage(id)), keys: [own.ask, own.week, own.open, waits(Parts.key('Plant a crop', null, { look: 'go' }))] });
    head.querySelector('.np-keys').before(h('div.np-way', own.whole));

    own.date = h('b');
    own.note = h('small');
    own.day = h('button.np-day', { type: 'button', id: 'mapDay', 'aria-haspopup': 'dialog', title: 'Pick a day from the calendar', dataset: { hook: 'map-day' }, onclick: calendar }, own.date, own.note);
    own.jump = Parts.key('Today', jump, { look: 'white' });
    own.play = Parts.key('', play, { icon: 'play', look: 'white', label: 'Play the season' });
    own.curve = h('div.np-curve', { role: 'slider', tabindex: 0, 'aria-label': 'Day of the season', 'aria-valuemin': 0 });
    const small = (icon, label, act) => Parts.key('', act, { icon, look: 'white', label });
    const foot = h('div.np-strip', small('left', 'A day back', () => step(-1)), own.day, small('right', 'A day on', () => step(1)), own.jump, own.play, own.curve,
      h('div.np-keys', small('minus', 'Farther', () => zoom(-0.6)), small('plus', 'Closer', () => zoom(0.6)), waits(Parts.key('Arrange', null, { icon: 'arrange', look: 'white' }))));

    own.map = h('div.np-farm-map', { dataset: { hook: 'new-map' } });
    own.said = h('p.np-said-of', { 'aria-hidden': 'true', dataset: { hook: 'map-said' } });
    own.menu = h('div.np-menu', { role: 'menu', 'aria-label': 'Each bed says' });
    own.none = h('div.np-none', { hidden: true });
    own.over = h('div.np-over-map', own.said, foot, own.menu);
    page.append(head, h('div.np-stage', own.map, own.over, own.none));
    own.menuMoves = new Spring({ k: 0 }, [[own.menu, v => ({ transform: move(0, (v.k - 1) * 10), opacity: round3(clamp(v.k)) || '0' })]]);
    slide(own.curve);
  }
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
  /** The day the page stands on becomes the planner's. */
  function hand() {
    drop(own.hands);
    if (say && view.day !== opensOn()) touched = true;   // from now on another plan (a sync, an edit) leaves him on his day
    if (say && E.dayDiff(App.state.date, say.dateOf[view.day]) !== 0) App.setDate(say.dateOf[view.day]);
  }
  function step(days) {
    view.stop();
    view.setDay(view.day + days);
    hand();
  }
  function jump() {
    view.stop();
    view.setDay(view.day === today().day && say.fullest != null ? say.fullest : today().day);
    hand();
  }
  function play() {
    if (view.playing) {
      view.stop();
      return;
    }
    menu(false);
    const from = say.season.from - 2, to = Math.min(say.days - 1, say.season.to + 18);
    own.play.replaceChildren(Parts.icon('pause'));
    view.play(view.day < from - 3 || view.day > say.season.to - 8 ? from : view.day, to);
  }
  function calendar() {
    view.stop();
    root.LRFSeason.openCalendar(own.day);
  }
  function dayIs(day) {
    const t = today();
    own.date.textContent = say.said(say.dateOf[day]);
    own.note.textContent = day === say.fullest ? 'Fullest day' : day !== t.day ? '' : t.true ? 'Today' : 'First day';
    own.jump.textContent = day === t.day && say.fullest != null ? 'Fullest day' : t.true ? 'Today' : say.said(say.dateOf[t.day]);
    own.openCount.textContent = say.open(day);
    own.weekCount.textContent = say.week(day);
    own.curve.setAttribute('aria-valuenow', day);
    own.curve.setAttribute('aria-valuetext', own.date.textContent);
    unsay();
    // while it is drawn along or plays, the rest of the planner hears of the day only when it stands
    drop(own.hands);
    if (!view.playing) own.hands = later(400, hand);
  }
  function mark(exact) {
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
    const words = { name: ['Variety'], date: ['Next date'], next: ['What follows'], money: ['Revenue ', h('small', ask === 'money' ? say.total() : '')], use: ['In use ', h('small', ask === 'use' ? say.use() : '')] }[ask];
    own.ask.replaceChildren(...words, Parts.icon('down'));
  }
  /** One real bed answers each question in the menu: growing, with a crop or open ground after it; in winter, the fullest day's. */
  function sampleBed(day) {
    const fits = say.beds.filter(b => !lay.bed(b.id).garden.house).map(b => ({ b, parts: say.partsOf(b, day) })).filter(({ parts }) => parts.length === 1 && !parts[0].pick && parts[0].next && root.LRFThumbs.get(parts[0].photos[0]) && parts[0].name.length <= 8);
    const worth = x => (say.followOf(x.b, x.parts, day).then ? 1 : 0) + (say.followOf(x.b, x.parts, day).then?.open ? 1 : 0);
    return fits.map(x => ({ ...x, n: worth(x), day })).sort((a, b) => b.n - a.n)[0];
  }
  function sample(key, x) {
    if (!x) return null;
    const { parts: [part], b, day } = x, photo = root.LRFThumbs.get(part.photos[0]), chip = (words, tone) => h('span.np-sample', { style: { background: Draw.fill(tone), color: tone.ink || '' } }, h('img', { src: photo, alt: '' }), words);
    const crop = Draw.tones.crop(part);
    if (key === 'name') return chip(part.name, crop);
    if (key === 'date') return chip(`Pick ${say.said(part.next.on)}`, crop);
    if (key === 'next') {
      const then = say.followOf(b, x.parts, day).then;
      return then ? h('span.np-sample', { 'data-two': '', style: { '--np-first': Draw.fill(crop) } }, h('i', h('img', { src: photo, alt: '' })), then.open ? `Open ${then.day}` : then.day) : chip(part.name, crop);
    }
    const f = say.figured(b, key);
    return chip(f.word[0], Draw.tones.more(f.more));
  }
  function drawMenu() {
    const x = sampleBed(view.day) || (say.fullest == null ? null : sampleBed(say.fullest));
    clear(own.menu).append(h('p', 'Each bed says'), ...Say.QUESTIONS.map(([key, name, what]) => h('button', { type: 'button', role: 'menuitemradio', 'aria-checked': String(key === ask), dataset: { ask: key }, onclick: () => setAsk(key) }, sample(key, x), h('span', h('b', name), h('small', what)))));
  }
  function menu(on) {
    if (on === menuOpen || !say) return;
    menuOpen = on;
    if (on) {
      drawMenu();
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
    if (next === ask) return;
    ask = next;
    unsay();
    asked();
    view.setAsk(ask);
  }

  // ── a bed under the pointer: the line and the tray, and what stands in it on the line of the gardens' names. A name in the way steps aside ──
  function point(p) {
    if (!say || !p || view.mode || !lay.box) {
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
  }
  function sayOf(b, first) {
    const { number, name, rest } = say.pointed(b.id, view.day, ask), onBed = b.garden.kind === 'beds', kin = onBed ? say.kin(b.id, view.day) : [];
    pointer.to(b.id, kin);
    const mine = onBed ? pointer.group(b.id, kin).ids : [b.id], others = kin.filter(id => !mine.includes(id)), gardens = [...new Set(others.map(id => lay.bed(id).garden.name))];
    const more = [mine.length > 1 ? `${mine.length} beds` : '', others.length ? `${others.length} more in ${gardens.length === 1 ? gardens[0] : `${gardens.length} gardens`}` : ''].filter(Boolean).join(', ');
    own.said.replaceChildren(...(number ? [h('i', number)] : []), h('b', name), ...(rest ? [h('span', rest)] : []), ...(more ? [h('em', more)] : []));
    own.said.toggleAttribute('data-first', first);
    const w = own.said.offsetWidth, q = view.screen(b.garden.sheet), r = view.place(b.id), line = q[1] - 32, x = Math.round(clamp(q[0] + 1, 12, Math.max(12, view.w - w - 12)));
    const y = Math.round(line > -3 && line < view.h - FOOT - 40 ? line : r[1] > 56 ? r[1] - 34 : r[1] + r[3] + 8);
    own.said.style.transform = `translate(${x}px,${y}px)`;
    own.said.dataset.on = '';
    aside([x - 8, y, w + 16, 30]);
  }
  function aside(box) {
    for (const n of view.names.values()) {
      const q = box && n.text && view.screen(n.g.sheet), hit = !!q && q[0] + 1 < box[0] + box[2] && q[0] + 1 + n.w > box[0] && q[1] - 23 < box[1] + box[3] && q[1] - 7 > box[1];
      n.el.toggleAttribute('data-aside', hit);
    }
  }
  function unsay() {
    drop(own.leaves);
    own.leaves = null;
    if (!hovered) return;
    hovered = null;
    pointer.off();
    delete own.said.dataset.on;
    aside(null);
  }
  const zoom = by => view.zoomBy(by, view.w / 2, (view.h - FOOT) / 2);
  const far = () => page.toggleAttribute('data-near', view.near());

  // ── the plan ──
  const colors = () => {
    const css = root.getComputedStyle(page);
    return Object.fromEntries(Draw.COLORS.map(name => [name, css.getPropertyValue(`--np-map-${name}`).trim()]));
  };
  async function start() {
    make();
    studio = new root.LRFMapPaint.Studio();
    const ready = studio.open(colors());
    view = new root.LRFMapView.View(own.map, { studio, foot: FOOT, tell: { day: dayIs, mark, rest: far, far, point, hand: () => menu(false), stop: () => {
      own.play.replaceChildren(Parts.icon('play'));
      hand();
    } } });
    for (const el of [view.gds, view.labels]) el.setAttribute('data-waits', '');
    pointer = new root.LRFMapPoint.Pointer(own.over, { place: id => view.place(id), garden: id => lay.bed(id).garden.id, bedsOf: id => lay.gardens.find(g => g.id === id).beds.map(b => b.id) });
    new ResizeObserver(() => {
      if (!showing()) return;
      unsay();
      view.resize();
      own.wide = own.curve.offsetWidth;
      if (say) mark(view.exact);
    }).observe(own.map);
    // the strip is a little narrower while he is near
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
    await ready;
  }
  /** The pictures the Map can need, as the planner keeps them. A variety with none is a bed without a picture. */
  async function photos() {
    const all = root.LRFThumbs.all();
    if (photosFrom && photosFrom.all === all && photosFrom.say === say) return false;
    const list = say.photos().filter(id => root.LRFThumbs.get(id));
    photosFrom = { all, say };
    const blobs = await Promise.all(list.map(async id => {
      const uri = root.LRFThumbs.get(id);
      if (!kept.has(uri)) kept.set(uri, await (await fetch(uri)).blob());
      return [id, kept.get(uri)];
    }));
    return studio.photos(new Map(blobs));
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
      const next = root.LRFMapLay.read(eng, App.shows(eng)), reader = Say.of(eng, next);
      empty(next);
      const read = () => {
        if (turn !== reading) return;
        if (reader.work(4)) stand(next, reader, turn);
        else root.setTimeout(read, 0);
      };
      read();
    });
  }
  async function stand(next, reader, turn) {
    say = reader;
    lay = next;
    unsay();
    if (!lay.gardens.length) return;
    if (await photos()) view.photos = (view.photos || 0) + 1;
    if (turn !== reading) return;
    view.day = -1;
    drawCurve();
    const day = touched ? clamp(E.dayDiff(App.state.date, say.dateOf[0]), 0, say.days - 1) : opensOn();
    view.day = day;
    view.exact = day;
    view.farm(lay, say, ask);
    dayIs(day);
    mark(day);
    hand();
    asked();
    far();
    if (!opened) settle();
    opened = true;
  }
  /** Once the first pictures stand: the gardens come, and what the hand will need is used once, unseen. */
  function settle() {
    const wait = act => (studio.idle() ? act() : root.setTimeout(() => wait(act), 40));
    wait(() => {
      view.arrive();
      view.ready().then(() => wait(() => page.setAttribute('data-ready', '')));
    });
  }
  /** A farm with no bed yet: what to do first, and no empty card. */
  function empty(next) {
    const none = !next.gardens.length;
    own.none.hidden = !none;
    own.over.hidden = none;
    own.map.hidden = none;
    page.toggleAttribute('data-none', none);
    if (none && !own.none.childElementCount) own.none.append(h('p', h('b', 'No bed is drawn yet.'), h('span', 'Draw your gardens and beds, and every crop has a place to go.')), Parts.key('Edit layout', () => {
      App.setView('map');
      root.LRFMapEdit.open();
    }, { look: 'go' }));
  }

  // ── keys: a day back and on, 1 to 5 the question, Esc one step back ──
  function key(e) {
    if (!showing() || !say || !lay.gardens.length || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open], .card-cal') || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName || '')) return;
    const n = Say.QUESTIONS[+e.key - 1], inMenu = menuOpen && /^Arrow(Up|Down)$/.test(e.key);
    if (inMenu) {
      const all = [...own.menu.querySelectorAll('button')], at = all.indexOf(document.activeElement);
      all[(at + (e.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length].focus();
    } else if (n) setAsk(n[0]);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') step((e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 7 : 1));
    else if (e.key === 'Escape' && menuOpen) {
      menu(false);
      own.ask.focus();
    } else if (e.key === 'Escape' && view.near()) view.fly(view.home());
    else return;
    e.preventDefault();
  }

  function init() {
    const shown = () => {
      page.hidden = !showing();
      if (!showing()) {
        if (view) view.stop();
        unsay();
        return;
      }
      if (view) {
        view.resize();
        if (own.curve) own.wide = own.curve.offsetWidth;
      }
      plan();
    };
    App.on('view', shown);
    App.on('plan', plan);
    App.on('date', how => {
      if (!(how && how.moved) || !showing() || !say || !lay.gardens.length || engine !== App.state.engine || view.playing) return;
      const day = E.dayDiff(App.state.date, say.dateOf[0]);
      if (day === view.day) return;
      touched = true;
      view.setDay(day);
    });
    root.LRFThumbs.on(async () => {
      if (showing() && opened && await photos()) {
        view.photos = (view.photos || 0) + 1;
        view.refresh();
      }
    });
    document.addEventListener('keydown', key);
    document.addEventListener('pointerdown', e => {
      if (menuOpen && !own.menu.contains(e.target) && !own.ask.contains(e.target)) menu(false);
    }, true);
  }
  /** The Map a press on "Map" opens: the new one at its own address, on a computer. */
  const viewName = () => (wanted() && !document.body.classList.contains('phone') ? VIEW : 'map');
  root.LRFMapPage = { VIEW, init, viewName, showing, view: () => view, say: () => say, lay: () => lay, setAsk, point, studio: () => studio };
})(window);

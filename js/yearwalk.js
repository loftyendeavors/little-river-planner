/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* A Season with Scout (#1770): the plan's year as one long walk. The page is scrolled, the year goes by, and Scout walks through it, standing still at
 * the days worth a stop. Which days, and what a week holds, is js/yearstops.js; how it is painted, js/yearpaint.js. It changes nothing in the plan.
 *
 * It lies over the whole planner as a window of its own, so Escape and the browser's Back close it as they close any other. The way through it is
 * kept as one number, `at`: 0 is the opening, 1 the first stop, 2 the next. Every stop has the same room, whether a week or two months go by between
 * them, and near each one the year stands still, so that its line can be read.
 *
 *   LRFYearWalk.open(day)     day: a day of the year to begin at (0 is January 1); left out, today, or the beginning
 *   LRFYearWalk.where()       { at, day, stop, walks, painted }: where the walk stands (for the checks)
 *   LRFYearWalk.words()       what its door says under its name
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, E = root.LRFEngine, Parts = root.LRFParts, Stops = root.LRFYearStops, Paint = root.LRFYearPaint, UI = root.LRFUI, { h, s, num } = UI, { still, clamp, smooth, lerp } = root.LRFSpring;
  const NAME = 'A Season with Scout';
  const ROOM = 0.9;                // of the window's height, to scroll from one stop to the next
  const STAND = 0.22;              // of that, on either side of a stop, the year stands still
  const PACE = 0.5, REST = 2.4;    // by itself: stops a second while it walks, and seconds at each
  const QUICKEST = 2.6;            // whole steps a second: scrolled faster than that, the ground goes by quicker than the feet
  const NARROW = 0.85, WIDE = 1.35;   // width to height: narrower, the picture follows Scout; wider, it shows the whole land
  const LANDS = ['winter', 'spring', 'summer', 'fall', 'winter'];
  /** Between where and where Scout walks in each, across the painting, and how far from one stop to the next. */
  const GROUND = { winter: [760, 2080], spring: [1000, 2080], summer: [1180, 2060], fall: [1000, 2080] }, LEG = 400;
  const WORK = { sow: 'Sow', potup: 'Pot up', harden: 'Harden off', field: 'Plant', move: 'Move out', out: 'Clear' };
  const VISITS = { osprey: { wait: 0.4, lasts: 9, every: 15 }, bass: { wait: 0.8, lasts: 1.9, every: 7 }, tuna: { wait: 0.8, lasts: 2.6, every: 7 } };   // seconds
  let win = null, parts = null, paint = null, year = null, nodes = [], turns = [], stands = [], stale = true;
  let at = 0, seen = 0, x = 0, face = 1, looks = 1, step = 0, go = 0, clock = 0, last = 0, frame = 0, plays = false, rested = 0, told = -1, weekOf = null, fine = 1, slow = 0, fits = true;
  let guest = { kind: '', time: 0 };

  // ── the way: from a place in the scroll to a day, a land and a place on the ground ──
  /** How far of the way between two stops is walked: nothing near either of them. */
  const walked = f => smooth((f - STAND) / (1 - 2 * STAND));
  const legOf = v => Math.min(nodes.length - 2, Math.max(0, Math.floor(v)));
  const moved = v => {
    const i = legOf(v);
    return i + walked(v - i);
  };
  const dayAt = v => {
    const i = legOf(v);
    return lerp(nodes[i].i, nodes[i + 1].i, walked(v - i));
  };
  /** The place in the scroll where a day is. */
  function placeOf(day) {
    const i = nodes.findLastIndex(n => n.i <= day), a = nodes[Math.max(0, i)], b = nodes[i + 1];
    if (!b || day <= a.i) return Math.max(0, i);
    const k = (day - a.i) / (b.i - a.i);
    let lo = 0, hi = 1;
    for (let n = 0; n < 18; n++) {
      const f = (lo + hi) / 2;
      if (walked(f) < k) lo = f;
      else hi = f;
    }
    return i + lo;
  }
  /** The land at a place, the next one washing in halfway between the two stops round its first day, and where Scout is on the ground. */
  function sceneAt(v) {
    const m = moved(v), edges = [0, ...turns.map(t => t + 0.5), nodes.length - 1];
    let k = 0;
    while (k < 4 && m >= edges[k + 1]) k += 1;
    const share = clamp((m - edges[k]) / (edges[k + 1] - edges[k])), i = legOf(v), scene = { from: LANDS[k], to: '', wash: 0, land: LANDS[k], x: lerp(stands[i], stands[i + 1], walked(v - i)), rain: 0 };
    const turn = turns.findIndex(t => v > t && v < t + 1);
    if (turn >= 0) Object.assign(scene, { from: LANDS[turn], to: LANDS[turn + 1], wash: smooth((v - turns[turn] - 0.2) / 0.6) });
    scene.rain = k === 0 ? 1 : k === 1 ? 1 - smooth(share * 1.6) : 0;
    return scene;
  }

  function read() {
    if (!stale) return;
    stale = false;
    const eng = App.seenEngine(), place = root.LRFPlanShape.place((App.state.plan.settings || {}).place);
    year = Stops.read(eng, place);
    const farm = (App.state.plan.settings || {}).farm || '';
    nodes = [{ i: 0, kind: 'open', when: farm ? `${farm}, ${year.year}` : String(year.year), title: NAME, say: '' }, ...year.stops.filter(x => x.i > 0)];
    // two seasons may not wash into each other between the same two stops: where the plan has no day of its own there, the month is one
    for (let k = 1; k < 4; k++) {
      const [a, b] = [year.turns[k], year.turns[k + 1]];
      if (!nodes.some(n => n.i > a && n.i <= b)) nodes.push({ i: Math.round((a + b) / 2), kind: 'month', when: '', title: year.date(Math.round((a + b) / 2)).toLocaleDateString('en-US', { month: 'long' }), say: '' });
    }
    if (!nodes.some(n => n.i > year.turns[4])) nodes.push({ i: year.days - 1, kind: 'month', when: '', title: 'December', say: '' });
    nodes.sort((a, b) => a.i - b.i);
    turns = year.turns.slice(1).map(day => nodes.findLastIndex(n => n.i <= day));
    // where Scout stands at each stop: on in the same direction, and round again where the ground ends, so that every way is a real walk
    let way = 1;
    stands = [GROUND.winter[0]];
    for (let i = 1; i < nodes.length; i++) {
      const [low, high] = GROUND[LANDS[turns.filter(t => t < i).length]], from = stands[i - 1];
      if (from + way * LEG < low || from + way * LEG > high) way = -way;
      stands.push(clamp(from + way * LEG, low, high));
    }
  }

  // ── the hill of the harvest at the foot, which is also the way to any day ──
  const TALL = 100;
  function hillPath(share = 1) {
    const most = Math.max(...year.hill, 1e-9), w = year.days - 1;
    let d = `M0 ${TALL}`;
    for (let i = 0; i < year.days; i += 2) d += `L${i} ${(TALL - year.hill[i] / most * (TALL - 6) * share).toFixed(1)}`;
    return `${d}L${w} ${(TALL - year.hill[w] / most * (TALL - 6) * share).toFixed(1)}L${w} ${TALL}Z`;
  }
  function drawHill() {
    const w = year.days - 1, layers = [1, 0.8, 0.6, 0.4, 0.2];
    parts.hill.setAttribute('viewBox', `0 0 ${w} ${TALL}`);
    parts.hill.replaceChildren(s('defs', s('linearGradient', { id: 'ywHill', x1: 0, y1: 0, x2: 0, y2: 1 }, s('stop', { offset: 0, 'stop-color': 'var(--np-hill-2)' }), s('stop', { offset: 1, 'stop-color': 'var(--np-hill-3)' })),
      s('clipPath', { id: 'ywGone' }, parts.gone = s('rect', { x: 0, y: 0, width: 0, height: TALL }))),
      s('path', { class: 'np-yearwalk-ahead', d: hillPath() }),
      s('g', { 'clip-path': 'url(#ywGone)' }, s('path', { d: hillPath(), fill: 'url(#ywHill)' }), layers.slice(1).map(k => s('path', { class: 'np-yearwalk-line', d: hillPath(k) }))));
    parts.months.replaceChildren(...Array.from({ length: 12 }, (_, m) => h('span', { style: { left: `${year.index(new Date(year.year, m, 1)) / w * 100}%` } }, new Date(year.year, m, 1).toLocaleDateString('en-US', { month: 'short' }))));
    const today = year.index(E.s2d(App.today())), here = today >= 0 && today < year.days;
    parts.today.hidden = !here;
    parts.today.style.left = `${today / w * 100}%`;
  }
  const HIGHEST = () => (year.total > 0 ? 'What each week’s harvest sells for' : 'What is picked each week');

  // ── the words ──
  function drawWords() {
    parts.says.replaceChildren(...nodes.map((n, i) => (n.kind === 'open'
      ? h('div.np-yearwalk-say', { dataset: { i } }, h('h2', n.title), h('small', n.when))
      : h('button.np-yearwalk-say', { type: 'button', dataset: { i, hook: 'year-stop', kind: n.kind }, onclick: () => showWeek(n.i) }, n.when ? h('small', n.when) : null, h('b', n.title), h('span', 'See this week', Parts.icon('right'))))));
    told = -1;
  }
  const span = w => {
    const a = year.date(w.from), b = year.date(w.to), month = d => d.toLocaleDateString('en-US', { month: 'long' });
    return `${month(a)} ${a.getDate()} to ${a.getMonth() === b.getMonth() ? '' : `${month(b)} `}${b.getDate()}`;
  };
  function drawWeek() {
    const w = year.week(weekOf), stop = nodes.find(n => n.say && n.i >= w.from && n.i <= w.to), most = Parts.onPhone() ? 4 : 6, more = w.crops.length - most;
    const go = act => () => {
      close();
      act();
    };
    parts.week.replaceChildren(...[h('header', h('div', h('h2', span(w)), stop ? h('p', stop.say) : null), Parts.key('', () => showWeek(null), { icon: 'close', look: 'white', label: 'Close the week', hook: 'year-week-close' })),
      w.crops.length ? h('section', h('h3', 'To sell'), w.worth > 0 ? h('p.np-yearwalk-worth', { dataset: { hook: 'year-week-worth' } }, UI.dollars(w.worth)) : null,
        h('ul', w.crops.slice(0, most).map(c => h('li', { dataset: { hook: 'year-week-crop', key: c.key } }, Parts.tile({ cropId: c.cropId, label: c.name }), h('b', c.name), h('span', c.amount), c.worth > 0 ? h('small', UI.dollars(c.worth)) : null))),
        more > 0 ? h('p', `and ${num(more)} more`) : null) : null,
      w.jobs.length ? h('section', h('h3', 'To do'), h('ul.np-yearwalk-work', w.jobs.map(j => h('li', { dataset: { hook: 'year-week-job', kind: j.kind } }, h('b', WORK[j.kind]), h('small', `${num(j.n)} ${j.n === 1 ? 'job' : 'jobs'}`), h('span', j.names))))) : null,
      w.crops.length || w.jobs.length ? null : h('p', 'Nothing to pick and nothing to do.'),
      h('footer', Parts.key('Open in Tasks', go(() => {
        root.LRFSowView.openPage('sow');
        root.LRFSowView.showWeek(E.d2s(year.date(Math.max(0, w.from))));
      }), { look: 'pale', hook: 'year-to-tasks' }), Parts.key('Open Forecast', go(() => root.LRFSowView.openPage('harvest')), { hook: 'year-to-forecast' }))].filter(Boolean));
  }
  /** The week of a day beside the picture, or none. It goes on with the walk while it is open. */
  function showWeek(day) {
    weekOf = day === null ? null : Math.round(day);
    win.toggleAttribute('data-week', weekOf !== null);
    parts.week.inert = weekOf === null;
    if (weekOf === null) return;
    drawWeek();
    parts.week.scrollTop = 0;
  }

  // ── each frame ──
  const room = () => parts.road.clientHeight * ROOM;
  function fit() {
    fits = true;
    const w = parts.road.clientWidth, tall = parts.road.clientHeight, sharp = Math.min(root.devicePixelRatio || 1, 2) * fine;
    parts.road.firstChild.style.height = `${tall + (nodes.length - 1) * room()}px`;
    parts.stage.style.height = `${tall}px`;
    [parts.canvas.width, parts.canvas.height] = [Math.max(1, Math.round(w * sharp)), Math.max(1, Math.round(tall * sharp))];
  }
  function visitor(dt, stop) {
    const kind = nodes[stop] && VISITS[nodes[stop].kind] ? nodes[stop].kind : '', near = kind && Math.abs(at - stop) < 0.42;
    if (!near) guest = { kind: '', time: 0 };
    else guest = guest.kind === kind ? { kind, time: guest.time + dt } : { kind, time: 0 };
    if (!guest.kind) return null;
    const v = VISITS[kind], t = (guest.time - v.wait) % v.every;
    return { kind, k: still() ? 0.42 : t < 0 ? 0 : Math.min(1, t / v.lasts) };
  }
  /** Without WebGL, or where it is lost: the plain painting, and Scout standing in it. */
  function plain(scene) {
    const name = scene.wash > 0.5 ? scene.to : scene.wash > 0 ? scene.from : scene.land;
    parts.flat.hidden = false;
    parts.canvas.hidden = true;
    if (parts.flat.dataset.land !== name) {
      parts.flat.dataset.land = name;
      parts.flat.firstChild.src = Paint.file(name);
      parts.flat.lastChild.src = Paint.file('scout-stands');
    }
  }
  function show(now) {
    frame = root.requestAnimationFrame(show);
    if (!fits) fit();   // just before it is painted again: a canvas is empty once its size changes
    const real = last ? (now - last) / 1000 : 0, dt = Math.min(0.05, real), calm = still();
    last = now;
    if (plays) {
      const next = Math.floor(seen + 1e-6), f = seen - next, comes = VISITS[nodes[next].kind], stands = f < 0.02 && rested < (comes ? comes.wait + comes.lasts : REST);   // whoever comes by is seen through
      rested = stands ? rested + dt : f < 0.02 ? rested : 0;
      if (!stands) seen = Math.min(nodes.length - 1, f + dt * PACE >= 1 ? next + 1 : seen + dt * PACE);
      if (seen >= nodes.length - 1) play(false);
      parts.road.scrollTop = seen * room();
    } else seen = clamp(parts.road.scrollTop / room(), 0, nodes.length - 1);
    at = calm || Math.abs(seen - at) > 3 ? (calm ? Math.round(seen) : seen) : at + (seen - at) * (1 - Math.exp(-dt * 9));
    const scene = sceneAt(at), day = dayAt(at), by = scene.x - x, stop = Math.round(at);
    x = scene.x;
    const narrow = 1 - smooth((parts.canvas.width / parts.canvas.height - NARROW) / (WIDE - NARROW));
    // the feet go as far as the ground does; Scout looks where Scout goes, also when the year is scrolled back
    const gone = Math.abs(by), quick = dt > 0 ? gone / dt : 0;
    if (gone > 0.4) looks = Math.sign(by);
    face = calm ? looks : clamp(face + looks * dt * 9, -1, 1);
    const walks = !calm && quick > 12;
    go = clamp(go + (walks ? dt : -dt) * 5);
    if (!calm && paint) {
      step += Math.min(gone / paint.stride(scene.land, narrow), QUICKEST * dt);
      clock += dt;
    }
    let painted = false;
    if (paint && !paint.lost()) painted = paint.draw({ ...scene, x, face: Math.abs(face) < 0.12 ? 0.12 * looks : face, step, go, t: clock, dt, tall: narrow, guest: visitor(dt, stop) });
    else plain(scene);
    // the first picture is in: now the rest of the year may come
    if (painted && !win.hasAttribute('data-painted')) for (const name of new Set(LANDS)) [name, `${name}-moves`].forEach(paint.ask);
    win.toggleAttribute('data-painted', painted || !paint || paint.lost());
    // a machine that can't keep up is given fewer points to paint rather than fewer pictures a second
    if (painted && real > 0.034 && real < 0.5) slow += 1;
    else slow = Math.max(0, slow - 0.5);
    if (slow > 20 && fine > 0.5) {
      fine *= 0.75;
      slow = 0;
      fits = false;
    }
    tell(day, stop);
  }
  function tell(day, stop) {
    const near = Math.abs(at - stop) < 0.36 ? stop : -1, whole = Math.round(day), across = `${day / (year.days - 1) * 100}%`;
    parts.hand.style.left = across;
    parts.gone.setAttribute('width', day);
    if (parts.hand.dataset.day !== String(whole)) {
      parts.hand.dataset.day = whole;
      parts.day.textContent = year.date(whole).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      parts.bar.setAttribute('aria-valuenow', whole);
      parts.bar.setAttribute('aria-valuetext', year.day(whole));
      if (weekOf !== null && (whole < year.week(weekOf).from || whole > year.week(weekOf).to)) {
        weekOf = whole;
        drawWeek();
      }
    }
    if (near === told) return;
    told = near;
    for (const el of parts.says.children) {
      const on = +el.dataset.i === near;
      el.toggleAttribute('data-on', on);
      el.inert = !on;
    }
  }

  // ── going there ──
  function to(v, smoothly) {
    if (plays) play(false);
    parts.road.scrollTo({ top: clamp(v, 0, nodes.length - 1) * room(), behavior: smoothly && !still() ? 'smooth' : 'instant' });
  }
  function play(on) {
    plays = on && !still();
    rested = REST;
    if (plays && seen >= nodes.length - 1.01) seen = at = 0;
    parts.play.replaceChildren(Parts.icon(plays ? 'pause' : 'play'));
    parts.play.setAttribute('aria-label', plays ? 'Stand still' : 'Walk the year');
    parts.play.title = plays ? 'Stand still' : 'Walk the year';
  }
  function keys(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const by = { ArrowRight: 1, ArrowDown: 1, PageDown: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1 }[e.key], ends = { Home: 0, End: nodes.length - 1 }[e.key];
    if ((by === undefined && ends === undefined) || parts.week.contains(e.target)) return;
    e.preventDefault();
    to(ends ?? (by > 0 ? Math.floor(seen + 0.05) + 1 : Math.ceil(seen - 0.05) - 1), true);
  }
  function drag(e) {
    const box = parts.bar.getBoundingClientRect(), day = clamp((e.clientX - box.left) / box.width) * (year.days - 1);
    to(placeOf(day));
  }

  function make() {
    parts = { canvas: h('canvas', { 'aria-hidden': 'true' }), flat: h('div.np-yearwalk-flat', { hidden: true, 'aria-hidden': 'true' }, h('img', { alt: '' }), h('img', { alt: '' })), says: h('div.np-yearwalk-says', { 'aria-live': 'polite' }), week: h('aside.np-yearwalk-week', { 'aria-label': 'The week', dataset: { hook: 'year-week' } }),
      hill: s('svg', { preserveAspectRatio: 'none', 'aria-hidden': 'true' }), months: h('div.np-yearwalk-months', { 'aria-hidden': 'true' }), day: h('b'), today: h('i.np-yearwalk-today', { title: 'Today' }) };
    parts.hand = h('div.np-yearwalk-hand', { 'aria-hidden': 'true' }, parts.day);
    parts.stage = h('div.np-yearwalk-stage', parts.flat, parts.canvas, parts.says);
    parts.road = h('div.np-yearwalk-road', { tabindex: -1, dataset: { hook: 'year-road' } }, h('div', parts.stage));
    parts.bar = h('div.np-yearwalk-bar', { role: 'slider', tabindex: 0, 'aria-label': 'Day of the year', 'aria-valuemin': 0, dataset: { hook: 'year-bar' } }, parts.hill, parts.months, parts.today, parts.hand);
    parts.play = Parts.key('', () => play(!plays), { icon: 'play', look: 'white', label: 'Walk the year', hook: 'year-play' });
    win = h('dialog.np.np-yearwalk', { 'aria-label': NAME, dataset: { hook: 'year-walk' }, oncancel: e => {
      e.preventDefault();
      if (weekOf === null) close();
      else showWeek(null);
    }, onkeydown: keys }, parts.road, h('footer.np-yearwalk-foot', parts.play, parts.bar), parts.week, Parts.key('', close, { icon: 'close', look: 'white', label: 'Close', hook: 'year-close' }));
    win.lastChild.classList.add('np-yearwalk-shut');
    parts.week.inert = true;
    parts.bar.addEventListener('pointerdown', e => {
      parts.bar.setPointerCapture(e.pointerId);
      drag(e);
    });
    parts.bar.addEventListener('pointermove', e => {
      if (parts.bar.hasPointerCapture(e.pointerId)) drag(e);
    });
    // a hand on the page takes over from the walk that goes by itself
    for (const what of ['wheel', 'touchstart']) parts.road.addEventListener(what, () => plays && play(false), { passive: true });
    new ResizeObserver(() => {
      if (!win.open) return;
      const was = seen;
      fit();
      parts.road.scrollTop = was * room();
    }).observe(parts.road);
    paint = Paint.create(parts.canvas);
    document.body.append(win);
  }
  function fill() {
    read();
    parts.bar.setAttribute('aria-valuemax', year.days - 1);
    parts.bar.title = HIGHEST();
    drawHill();
    drawWords();
    parts.hand.dataset.day = '';
  }
  function open(day) {
    if (!App.state.ready) return;
    if (!win) make();
    fill();
    const today = year.index(E.s2d(App.today())), begin = Number.isFinite(day) ? day : today > 0 && today < year.days ? today : 0;
    showWeek(null);
    parts.play.hidden = still();
    win.showModal();
    parts.road.focus({ preventScroll: true });
    fit();
    seen = at = placeOf(begin);
    ({ x } = sceneAt(at));
    const i = legOf(at);
    looks = face = Math.sign(stands[i + 1] - stands[i]);
    parts.road.scrollTop = seen * room();
    play(false);
    last = 0;
    root.cancelAnimationFrame(frame);
    frame = root.requestAnimationFrame(show);
  }
  function close() {
    root.cancelAnimationFrame(frame);
    plays = false;
    win.close();
  }
  function init() {
    App.on('plan', () => {
      stale = true;
      if (!win?.open) return;
      const day = dayAt(at);   // the same day of the changed plan
      fill();
      fit();
      to(placeOf(day));
      if (weekOf !== null) drawWeek();
    });
  }
  const words = () => `Walk through ${App.planYear()} on your plan`;
  root.LRFYearWalk = { init, open, words, where: () => ({ at, day: win?.open ? dayAt(at) : null, stop: told < 0 ? null : nodes[told], walks: go > 0.5, painted: !!win?.hasAttribute('data-painted') }), nodes: () => nodes };
})(window);

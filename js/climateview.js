/* The Climate page: the greenhouses as they stand, read through the farm's sync service (#505). It is the owner's Houses page moved
 * into the planner, its look kept as far as the planner's scale allows (his word, Dec 16, 2026): the flat scene, the dials, the charts.
 * READ ONLY. It asks the service five things (/houses/status, /now, /hours, /night, /weather), writes nothing to the plan, and has no
 * control that changes a house. What it shows comes from js/houses.js (the rules) and js/climatekit.js (the hour the page stands at).
 * It asks every 5 minutes while the page is on screen and not at all when it is hidden, behind another tab, or switched off.
 * It stands on the planner's own parts and scale (DESIGN.md); what is its own is under "Climate" in css/app.css.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, Service = root.LRFService, H = root.LRFHouses, K = root.LRFClimateKit, C = root.LRFClimateCharts;
  const { WX, HOUR, P1, RM, ago, clamp, clockOf, clr, dayLabel, dayStats, el, hasHum, headline, heatTonight, hourText, lerp,
    money, num, otherHeat, outAge, outAt, readingAgeMin, setAt, setText, shortName, sortedHouses, sun, sv,
    valuesAt, viewName, whenWords, wxFlags, wxSunTimes } = K;
  const { COLD, COLDD, DAMP, INK, MUTED, ReadAgo, chipRow, drawGas, drawRh, drawSpark, drawTemp, drawWeek, eqNow, ico, nearNow, oldRead, outNow, readAgo, ring, tempRing } = C;
  const WHAT = 'the greenhouses', EVERY = 5 * 60000, STATUS_EVERY = 15 * 60000, WEATHER_EVERY = 30 * 60000;

  // ── the switch, and where the page stands ──
  // Climate is a part of the planner switched for the farm, in the plan (js/features.js): off, its tab is not drawn, nothing is built
  // and nothing is asked of the service.
  const on = () => App.feature('climate');
  const shown = () => App.state.ready && App.state.view === 'climate' && on();
  const watched = () => shown() && !document.hidden;
  const phone = () => document.body.classList.contains('phone');
  let R = null;             // the page's own root element, null until it is first opened
  const $ = selector => R.querySelector(selector);

  // ── what was read ──
  const blank = () => ({ status: null, statusAt: 0, now: null, hours: {}, hoursAt: {}, night: {}, weather: null, weatherAt: 0, error: null, at: 0 });
  let live = blank(), asked = 0, busy = false, signIn = '', timer = 0, tick = 0;
  const records = () => (live.status && live.status.configured === true ? root.LRFHousesData : null);
  const get = path => Service.ask(path, { what: WHAT });
  /** A day's hours are asked for again only while they can still change: today's when a house has been read since, and a past day's until it was asked for after that day was over. */
  function hoursWanted(id, date, today) {
    const at = (live.hoursAt[id] || {})[date];
    if (!at) return true;
    if (date === today) return Date.parse((live.now[id] || {}).readAt || 0) > at || Date.now() - at > STATUS_EVERY;
    const over = new Date(date + 'T00:00:00');
    over.setDate(over.getDate() + 1);
    return at < over.getTime() + STATUS_EVERY;
  }
  async function readDays(gen) {
    const now = Date.now(), days = H.dates(now), today = days[days.length - 1], jobs = [];
    const part = (path, take) => jobs.push(get(path).then(answer => { if (gen === asked) take(answer); }, () => null));   // one that fails costs only itself, and is asked again
    for (const id of Object.keys(live.now)) {
      const q = `?house=${encodeURIComponent(id)}&date=`;
      for (const date of days) {
        if (!hoursWanted(id, date, today)) continue;
        part(`/houses/hours${q}${date}`, answer => {
          (live.hours[id] = live.hours[id] || {})[date] = answer;
          (live.hoursAt[id] = live.hoursAt[id] || {})[date] = now;
        });
      }
      const night = live.night[id];
      if (!night || night.date !== today || night.complete === false) part(`/houses/night${q}${today}`, answer => { live.night[id] = answer; });
    }
    if (now - live.weatherAt > WEATHER_EVERY) part('/houses/weather', answer => { live.weather = answer; live.weatherAt = now; });
    await Promise.all(jobs);
  }
  /** Read the houses, at most every 5 minutes unless asked to (the "Read" pill); and again in 5 minutes while the page is watched. */
  async function load(force) {
    clearTimeout(timer);
    if (!watched()) return;
    const key = Service.signIn();
    if (key !== signIn) {
      signIn = key;
      live = blank();
      asked += 1;
      busy = false;
    }
    if (!key) {
      render();
      return;
    }
    const wait = live.at + EVERY - Date.now();
    if (busy) return;
    if (!force && live.at && wait > 0) {
      timer = setTimeout(load, wait);
      render();
      return;
    }
    const gen = ++asked;
    busy = true;
    try {
      if (!live.status || Date.now() - live.statusAt > STATUS_EVERY) {
        const status = await get('/houses/status');
        if (gen !== asked) return;
        live.status = status;
        live.statusAt = Date.now();
      }
      if (live.status.configured === true) {
        const now = await get('/houses/now');
        if (gen !== asked) return;
        live.now = now;
        render();
        await readDays(gen);
        if (gen !== asked) return;
      }
      live.error = null;
    } catch (error) {
      if (gen !== asked) return;
      live.error = error;
      live.status = live.status && live.now ? live.status : null;
    } finally {
      if (gen === asked) {
        busy = false;
        live.at = Date.now();
      }
    }
    render();
    if (watched()) timer = setTimeout(load, EVERY);
  }
  /** Why there is nothing to show, or why what is shown is not new: { text, act }, or null. */
  function note() {
    const e = live.error, kept = live.now ? ' What is shown was read before.' : '';
    if (!Service.service()) return { text: 'Sign in to Cloud sync to see the greenhouses. The readings come through the farm’s sync service.', act: 'signin' };
    if (e && e.signin) return { text: e.message + kept, act: 'signin' };
    if (e && e.status === 404) return { text: 'This farm’s sync service has no greenhouse readings to give.', act: '' };
    if (e) return { text: e.message + kept, act: 'again' };
    if (live.status && live.status.configured !== true) return { text: 'The greenhouse service is not joined to this farm’s sync service yet, so there is nothing to read.', act: '' };
    return live.now ? null : { text: 'Reading the greenhouses…', act: '' };
  }

  // ── the page's frame, built once ──
  const ARROW = { back: 'M10 3L5 8l5 5', on: 'M6 3l5 5-5 5' };
  const arrow = (id, way, label) => `<button type="button" class="icon-btn" id="${id}" aria-label="${label}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="${ARROW[way]}"/></svg></button>`;
  const FRAME = `
    <header class="cl-head" id="clHead">
      <div class="cl-title"><button type="button" class="btn" id="clBack" data-hook="climate-back" hidden>Back to Tasks</button><h2>Climate</h2><span id="clHelp"></span><div class="seg" id="clViews" role="group" aria-label="Greenhouse"></div></div>
      <button type="button" class="btn quiet cl-read" id="clRead" data-hook="climate-read" title="When the greenhouses were last read. Press to look again."><i class="cl-dot" id="clReadDot"></i><span id="clReadT" role="status"></span></button>
      <div class="frame-figs"><span class="cl-figs" id="clFigs"></span><button type="button" class="cl-link" id="clWx" data-hook="climate-weather" hidden>Weather in full…</button></div>
    </header>
    <div class="cl-desk" id="clDesk">
      <div class="card cl-note" id="clNote" role="status" data-hook="climate-note" hidden><span id="clNoteT"></span><button type="button" class="btn" id="clNoteB" hidden></button></div>
      <div class="cl-all" id="clAll" hidden>
        <div class="cl-slot" id="clSlot">
          <div class="scene" id="clScene" role="group" aria-label="The greenhouses, drawn at the hour the page stands at">
            <div class="labs" id="clLabs"></div>
            <p class="scene-cap" id="clCap"></p>
            <nav class="flow-nav" aria-label="House in the middle">${arrow('clPrev', 'back', 'Previous house')}<span class="flow-dots" id="clDots"></span>${arrow('clNext', 'on', 'Next house')}</nav>
          </div>
        </div>
        <section class="card cl-panel" id="clNeed" aria-labelledby="clNeedH">
          <header class="cl-panel-h"><h3 id="clNeedH">Needs you</h3><b class="cl-count" id="clNeedN"></b></header>
          <div id="clNeeds"></div>
        </section>
        <section class="cl-cards" id="clCards" aria-label="The greenhouses"></section>
      </div>
    </div>
    <footer class="card cl-time" id="clTime" aria-label="The hour the page stands at" hidden>
      <div class="cl-when">
        <svg class="cl-sun" id="clSun" role="img"></svg>
        <div class="cl-date"><b id="clBig"></b><span id="clSub"></span><span id="clSky"></span></div>
        ${arrow('clEarlier', 'back', 'An hour earlier')}${arrow('clLater', 'on', 'An hour later')}
        <button type="button" class="btn" id="clNow">Now</button>
      </div>
      <div class="cl-hours" id="clHours" role="group" aria-label="Weather every three hours. Choose an hour to see the greenhouses at that hour." hidden></div>
    </footer>`;
  const HELP = [
    ['The picture', 'The greenhouses at the hour the page stands at. Press one to open it; its covering lifts when it is pressed again.'],
    ['Set point', 'What the controller heats to. A backup heater or a thermostat of its own can hold a house warmer than that.'],
    ['Tonight', 'An estimate from the forecast, not yet checked against the houses’ own readings.'],
    ['The hours', 'Press one to move the whole page to that hour, up to a day back and two days ahead.']
  ];
  function build() {
    R = el('div', 'cl');
    R.innerHTML = FRAME;
    document.getElementById('climateView').append(R);
    $('#clHelp').replaceWith(UI.help('The greenhouses as their controllers were last read, every 15 minutes. Nothing here changes a house.', null, HELP, { label: 'What this page shows' }));
    $('#clPrev').addEventListener('click', () => stepFocus(-1));
    $('#clNext').addEventListener('click', () => stepFocus(1));
    $('#clBack').addEventListener('click', () => App.setView('sow'));
    $('#clRead').addEventListener('click', () => load(true));
    $('#clNoteB').addEventListener('click', () => (note() && note().act === 'signin' ? root.LRFBackupUI.openSync() : load(true)));
    WEATHER = root.LRFClimateWeather.start({ $, FOCUS, T, setOff, sceneMs, observe });
    $('#clWx').addEventListener('click', WEATHER.open);
    $('#clEarlier').addEventListener('click', () => setOff(Math.round(T.off - 1), true));
    $('#clLater').addEventListener('click', () => setOff(Math.round(T.off + 1), true));
    $('#clNow').addEventListener('click', () => glideTo(0));
    const again = () => {
      if (CD.id) placeStage(CD.card);
    };
    root.addEventListener('resize', again);
    if (RO) for (const id of ['#clTime', '#clHead']) observe($(id), again);
  }

  // ── drawing everything again: after a reading, and each minute while the page is watched (ages, "now") ──
  let WEATHER = null;       // the weather's tiles, bar and sheet, once the frame stands (js/climateweather.js)
  let SCN = null;           // the scene, once there is a house to draw
  const MN = {}, LB = {};   // each house's card, and its label in the scene
  const houseOf = id => K.S.houses[id];
  function render() {
    if (!shown()) return;
    if (!R) build();
    const said = note(), any = !!live.now && live.status && live.status.configured === true;
    $('#clBack').hidden = !phone();
    $('#clViews').hidden = !any;
    $('#clNote').hidden = !said;
    if (said) {
      setText($('#clNoteT'), said.text);
      $('#clNoteB').hidden = !said.act;
      setText($('#clNoteB'), said.act === 'signin' ? 'Cloud sync…' : 'Try again');
    }
    for (const id of ['#clAll', '#clTime']) $(id).hidden = !any;
    $('#clRead').hidden = !any;
    if (!any) {
      closeHouse(true);
      clr($('#clViews'));
      clr($('#clFigs'));
      $('#clWx').hidden = true;
      return;
    }
    K.set(H.shape(records(), live, Date.now()), live.weather);
    const hs = sortedHouses();
    for (const id of Object.keys(MN)) {
      if (houseOf(id)) continue;
      if (CD.id === id) closeHouse(true);
      MN[id].card.remove();
      LB[id].lab.remove();
      delete MN[id];
      delete LB[id];
    }
    if (!houseOf(FOCUS.id)) FOCUS.id = (hs.find(h => stateOf(h).level !== 'ok') || hs[(hs.length - 1) >> 1]).id;
    for (const h of hs) {
      if (!MN[h.id]) MN[h.id] = buildCard(h);
      if (!LB[h.id]) LB[h.id] = buildLabel(h);
    }
    NEEDS.list = weatherNeeds().concat(H.needs(K.S.houses, live.status.notices, Date.now()));
    fillRead();
    fillViews();
    fillNeeds();
    fillTop();
    placeCards();
    renderFocusNav();
    for (const h of hs) {
      fillCard(MN[h.id], h);
      fillLabel(LB[h.id], h);
    }
    WEATHER.bar();
    if (!SCN) {
      SCN = root.LRFClimateScene.start({ host: $('#clScene'), slot: $('#clSlot'), cap: $('#clCap'), LB, MN, FOCUS, kick, setFocus, openHouse, closeHouse });
      placeCards();
    } else SCN.sync();
    if (CD.id) fillHouse(houseOf(CD.id));
    dirty = true;
    kick();
  }
  const stateOf = h => H.state(h, Date.now());
  function fillRead() {
    const ages = sortedHouses().map(readingAgeMin).filter(a => a !== null), age = ages.length ? Math.min(...ages) : null;
    const quiet = age === null || age > H.SILENT;
    $('#clReadDot').className = 'cl-dot ' + (quiet ? 'silent' : age > H.OLD ? 'watch' : 'ok');
    setText($('#clReadT'), quiet ? 'No signal' : 'Read ' + ago(age));
  }
  /** The switch of houses: all of them, or the one that is open. One that needs something says so with a dot. */
  function fillViews() {
    const nav = $('#clViews'), want = ['all', ...sortedHouses().map(h => h.id)];
    if ([...nav.children].map(b => b.dataset.id).join() !== want.join()) {
      clr(nav);
      for (const id of want) {
        const b = nav.appendChild(el('button'));
        b.type = 'button';
        b.dataset.id = id;
        b.dataset.hook = 'climate-house';
        b.append(el('span'), el('i', 'cl-dot'));
        b.addEventListener('click', () => (id === 'all' ? closeHouse() : openHouse(id)));
      }
    }
    for (const b of nav.children) {
      const id = b.dataset.id, all = id === 'all', h = houseOf(id), [word, dot] = b.children, n = all ? [] : openOf(h), name = all ? 'All houses' : viewName(h);
      setText(word, name);
      dot.hidden = !n.length;
      dot.className = 'cl-dot ' + (n.some(i => i.level === 'alert') ? 'alert' : 'watch');
      b.setAttribute('aria-label', name + (n.length ? `, ${n.length === 1 ? 'one thing needs' : n.length + ' things need'} you` : ''));
      b.setAttribute('aria-pressed', String(all ? !CD.id : CD.id === id));
    }
  }

  // ── what needs the grower: what failed and what is out of line, with the weather service's own warnings ──
  const NEEDS = { list: [], open: new Set(), doneOpen: false, key: 'lrf-next:climate-needs', mem: {} };
  const closeThings = 'Check that the vents are shut and the doors are latched.';
  function weatherNeeds() {
    if (!K.W) return [];
    const now = Date.now(), flags = wxFlags(K.W, WX.rows, now);
    const out = flags.filter(f => f.k === 'alert').map((f, i) => ({ id: 'wx-alert-' + i, level: 'alert', house: null, wx: true, title: f.text, text: [f.sub, closeThings].filter(Boolean).join(' ') }));
    const frost = flags.find(f => f.k === 'frost' && f.a < now + 24 * HOUR);
    if (frost) out.push({ id: 'frost', level: 'watch', house: null, wx: true, title: frost.text, text: 'By the forecast for outside.' });
    return out;
  }
  /** What was ticked or put away today: kept in this browser for the day, and back if what an item says changes. */
  function needState() {
    let kept = NEEDS.mem;
    try {
      kept = JSON.parse(localStorage.getItem(NEEDS.key) || '{}') || {};
    } catch {
      kept = NEEDS.mem;
    }
    const today = H.dateKey(Date.now());
    return Object.fromEntries(Object.entries(kept).filter(([, v]) => v && v.d === today));
  }
  function needSet(item, how) {
    const kept = needState();
    if (how) kept[item.id] = { s: how, d: H.dateKey(Date.now()), t: item.title };
    else delete kept[item.id];
    NEEDS.mem = kept;
    try {
      localStorage.setItem(NEEDS.key, JSON.stringify(kept));
    } catch {
      /* a browser that keeps nothing: ticked until the page is closed */
    }
    NEEDS.open.delete(item.id);
  }
  function sorted() {
    const kept = needState(), as = item => (kept[item.id] && kept[item.id].t === item.title ? kept[item.id].s : '');
    return { open: NEEDS.list.filter(i => !as(i)), done: NEEDS.list.filter(i => as(i) === 'done') };
  }
  const openOf = h => sorted().open.filter(i => i.house === h.id);
  const TICK = 'M6.5 12.5l3.6 3.6 7.4-8.2';
  function tickMark(host, d) {
    sv('path', { d }, sv('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, host));
  }
  const later = (ms, run) => setTimeout(run, RM.matches ? 0 : ms);
  function settle(item, how) {
    needSet(item, how);
    render();
  }
  /** One thing that needs the grower: a tick, what it is over what to do, and a way to put it away for today. Pressed, it goes to where it is. */
  function needRow(item, done) {
    const r = el('div', 'cl-need ' + item.level + (done ? ' done' : '')), house = item.house && houseOf(item.house);
    r.dataset.hook = 'climate-need';
    const c = r.appendChild(el('button', 'tick round'));
    c.type = 'button';
    c.setAttribute('aria-label', (done ? 'Mark not done: ' : 'Done: ') + item.title);
    c.setAttribute('aria-pressed', String(done));
    tickMark(c, TICK);
    const go = (how, cls) => {
      r.classList.add(cls);
      later(240, () => settle(item, how));
    };
    c.addEventListener('click', () => (done ? settle(item, '') : go('done', 'done')));
    const m = r.appendChild(el('button', 'cl-need-m'));
    m.type = 'button';
    const name = m.appendChild(el('b', 'row-name'));
    name.append(el('i', 'cl-dot ' + item.level), (item.wx ? 'Weather' : house ? shortName(house) : 'Farm') + ': ' + item.title);
    if (!done) m.appendChild(el('span', 'row-detail', item.text));
    m.disabled = done || (house && CD.id === item.house) || (!item.wx && !house);
    m.addEventListener('click', () => (item.wx ? WEATHER.open() : openHouse(item.house)));
    if (done) return r;
    const x = r.appendChild(el('button', 'icon-btn', '×'));
    x.type = 'button';
    x.title = 'Put away for today';
    x.setAttribute('aria-label', 'Put away for today: ' + item.title);
    x.addEventListener('click', () => go('gone', 'gone'));
    return r;
  }
  function fillNeeds() {
    const { open, done } = sorted(), box = clr($('#clNeeds'));
    setText($('#clNeedN'), open.length ? String(open.length) : '');
    for (const item of open) box.appendChild(needRow(item, false));
    $('#clNeed').hidden = !open.length && !done.length;
    if (!open.length) box.appendChild(el('p', 'cl-clear', 'Nothing else today.'));
    if (!done.length) return;
    const fold = box.appendChild(el('details', 'cl-done'));
    fold.open = NEEDS.doneOpen;
    fold.addEventListener('toggle', () => { NEEDS.doneOpen = fold.open; });
    fold.appendChild(el('summary', null, 'Done today · ' + done.length));
    for (const item of done) fold.appendChild(needRow(item, true));
  }

  // ── tonight: how cold it gets, and where each house's heat will come from ──
  /** The lowest outside before the morning: one night for the whole farm, from sunset (or now) to an hour past sunrise. */
  function lowTonight() {
    const now = Date.now(), rise = [0, 24].map(h => wxSunTimes(now + h * HOUR).rise).find(t => t && t + HOUR > now);
    if (!rise) return null;
    const from = Math.max(now, wxSunTimes(rise - 24 * HOUR).set || 0), pts = K.OUT.filter(p => p.ms >= from && p.ms <= rise + HOUR);
    if (pts.length < 3) return null;
    const low = pts.reduce((x, p) => (p.v < x.v ? p : x));
    return { v: Math.round(low.v), when: whenWords(low.ms).replace(/^tonight /, '') };
  }
  /** Where a house's heat will come from, in a few words; empty when no forecast covers the night. */
  function heatWord(h) {
    const heat = heatTonight(h);
    if (!heat) return '';
    if (heat.by === 'controller') return 'heat from ' + whenWords(heat.ms).replace(/^around /, 'about ');
    if (!heat.other) return 'no heat expected';
    return (h.ownThermostatF !== null ? 'its own thermostat, at ' : 'backup heater, at ') + heat.other.atF + '°F';
  }
  function fillLow(box) {
    const low = lowTonight();
    clr(box);
    box.append(ico('moon', 24), el('b', null, low ? low.v + '°F' : '–'), el('span', null, low ? `lowest outside, ${low.when}` : 'no forecast covers tonight'));
  }
  /** The line of figures under the title. */
  function fillTop() {
    const figs = clr($('#clFigs')), hs = sortedHouses(), fig = (word, value, after) => {
      const s = figs.appendChild(el('span'));
      s.append(word + ' ', el('b', null, value), after ? ' ' + after : '');
    };
    const out = outNow(), low = lowTonight(), rows = WX.rows.filter(r => r.ms >= Date.now() - HOUR && r.ms < Date.now() + 24 * HOUR), gust = Math.max(0, ...rows.map(r => r.gustMph || 0)), known = hs.map(heatTonight).filter(Boolean), n = known.filter(x => x.by).length;
    if (out) fig(out.fc ? 'Outside, forecast' : 'Outside', Math.round(out.v) + '°F', out.fc ? '' : out.tag);
    if (low) fig('Low tonight', low.v + '°F');
    if (gust >= 25) fig('Gusts to', Math.round(gust) + ' mph', 'in the next day');
    if (known.length) fig('Heat likely tonight in', n ? `${n} of ${known.length}` : 'none', known.length < hs.length ? 'houses with a reading' : 'houses');
    $('#clWx').hidden = !K.W;
  }

  // ── a house's card, and its label in the scene ──
  function buildCard(h) {
    const c = { id: h.id }, a = (c.card = el('article', 'card cl-card'));
    a.dataset.id = h.id;
    a.dataset.hook = 'climate-card';
    const top = a.appendChild(el('header', 'cl-card-h'));
    c.name = top.appendChild(el('button', 'cl-name'));
    c.name.type = 'button';
    const state = top.appendChild(el('span', 'cl-state'));
    c.dot = state.appendChild(el('i', 'cl-dot'));
    c.word = state.appendChild(el('span'));
    const row = a.appendChild(el('div', 'cl-card-row'));
    c.ring = ring(128);
    row.appendChild(c.ring.el);
    const tx = row.appendChild(el('div', 'cl-card-tx'));
    c.v = tx.appendChild(el('b'));
    c.hl = tx.appendChild(el('span'));
    c.rh = tx.appendChild(el('span'));
    c.line = tx.appendChild(el('span'));
    c.spark = a.appendChild(el('div', 'cl-spark'));
    const ends = a.appendChild(el('div', 'cl-ends'));
    ends.append(el('span', null, '24 hours ago'), el('span', null, 'now'));
    c.chips = a.appendChild(el('div', 'cl-eqs'));
    c.ton = a.appendChild(el('p', 'cl-card-ton'));
    a.addEventListener('click', () => openHouse(h.id));
    a.addEventListener('pointerenter', () => { if (SCN) SCN.hover(h.id, 'dom'); });
    a.addEventListener('pointerleave', () => { if (SCN) SCN.hover(null, 'dom'); });
    observe(c.spark, () => { if (houseOf(c.id)) drawSpark(c.spark, houseOf(c.id)); });
    return c;
  }
  function fillCard(c, h) {
    const st = stateOf(h);
    setText(c.name, h.name);
    c.name.setAttribute('aria-label', 'Open ' + h.name + ', ' + st.word);
    c.dot.className = 'cl-dot ' + st.level;
    setText(c.word, st.word);
    setText(c.line, headline(h).text);
    const heat = heatWord(h);
    c.ton.hidden = !heat;
    clr(c.ton).append(ico('moon', 18), 'Tonight ', el('b', null, heat));
    drawSpark(c.spark, h);
  }
  const boldPair = (host, pairs) => {
    clr(host);
    pairs.forEach(([word, figure], i) => {
      host.append((i ? ' · ' : '') + word + ' ');
      host.appendChild(el('b', null, figure));
    });
  };
  function cardAt(c, h, ms) {
    const v = valuesAt(h, ms) || {}, near = nearNow(ms), old = near && oldRead(h), none = v.temp == null;
    const vd = tempRing(c.ring, h, v.temp, ms, none);
    setText(c.v, none ? 'No reading' : old ? ReadAgo(h) : vd.w);
    c.card.classList.toggle('old', old || none);
    const day = dayStats(h, Date.now());
    if (!near) setText(c.hl, clockOf(ms) + (v.fc ? ', estimate' : ''));
    else if (day.min === null) setText(c.hl, '');
    else boldPair(c.hl, [['High', Math.round(day.max) + '°'], ['Low', Math.round(day.min) + '°']]);
    setText(c.rh, !h.now ? 'Humidity –' : !hasHum(h) ? 'No humidity sensor' : v.rh == null ? 'Humidity –' : (old ? 'Last humidity ' : 'Humidity ') + Math.round(v.rh) + '%');
    c.line.hidden = !near;   // it is about now
    chipRow(c.chips, h, ms);
  }
  function placeCards() {
    const box = $('#clCards'), hs = sortedHouses();
    hs.forEach((h, i) => {
      const card = MN[h.id].card;
      if (box.children[i] !== card) box.insertBefore(card, box.children[i] || null);
      card.classList.toggle('on', !!SCN && hs.length > 1 && h.id === FOCUS.id);
    });
  }
  function buildLabel(h) {
    const L = { id: h.id }, lab = (L.lab = el('button', 'lab'));
    lab.type = 'button';
    lab.dataset.id = h.id;
    L.nm = lab.appendChild(el('span', 'lab-n'));
    L.t = lab.appendChild(el('span', 'lab-t'));
    L.tn = L.t.appendChild(el('span'));
    L.t.appendChild(el('small', null, '°F'));
    L.st = lab.appendChild(el('span', 'cl-state'));
    L.dot = L.st.appendChild(el('i', 'cl-dot'));
    L.wd = L.st.appendChild(el('span'));
    $('#clLabs').appendChild(lab);
    lab.addEventListener('click', () => (FOCUS.id === h.id || CD.id ? openHouse(h.id) : setFocus(h.id)));
    lab.addEventListener('pointerenter', () => { if (SCN) SCN.hover(h.id, 'dom'); });
    lab.addEventListener('pointerleave', () => { if (SCN) SCN.hover(null, 'dom'); });
    return L;
  }
  function fillLabel(L, h) {
    const st = stateOf(h);
    setText(L.nm, shortName(h));
    L.dot.className = 'cl-dot ' + st.level;
    setText(L.wd, st.word);
    L.dirty = true;
    L.lab.setAttribute('aria-label', (FOCUS.id === h.id ? 'Open ' : 'Show ') + h.name + ', ' + st.word);
  }
  function labelAt(L, h, ms) {
    const v = valuesAt(h, ms) || {}, text = v.temp == null ? '–' : String(Math.round(v.temp));
    L.t.classList.toggle('fcv', !!v.fc);
    if (L.tn.textContent === text) return;
    L.tn.textContent = text;
    L.dirty = true;
  }

  // ── one house, opened: the picture at the left, its page beside it ──
  const CD = { id: null };
  function placeStage(card) {
    const gap = parseFloat(getComputedStyle(R).getPropertyValue('--gap-plate')) || 12, top = $('#clHead').getBoundingClientRect(), page = $('#clHead').getBoundingClientRect(), time = $('#clTime').getBoundingClientRect();
    const set = (name, px) => card.style.setProperty(name, Math.round(px) + 'px');
    /* on a phone the house takes the whole page, under the planner's own header */
    const full = matchMedia('(max-width: 720px)').matches;
    set('--stage-t', full ? R.getBoundingClientRect().top : top.bottom + gap);
    set('--stage-l', page.left);
    set('--stage-w', page.width);
    set('--time-h', innerHeight - time.top);
  }
  const behind = yes => { for (const id of ['#clCards', '#clNeed']) $(id).inert = yes; };
  function openHouse(id) {
    const h = houseOf(id);
    if (!h) return;
    if (FOCUS.id !== id) setFocus(id);
    if (CD.id === id) return;
    const stage = !!SCN && SCN.ok(), keep = stage && !!CD.id;
    if (CD.id) closeHouse(true, keep);
    CD.id = id;
    const scrim = (CD.scrim = R.appendChild(el('div', 'cl-scrim')));
    const card = (CD.card = el('section', 'card cl-house' + (stage ? ' pic' : '') + (keep ? '' : ' arrive')));
    card.setAttribute('aria-labelledby', 'clHouseT');
    card.tabIndex = -1;
    placeStage(card);
    if (stage) {
      CD.pic = card.appendChild(el('div', 'cl-pic'));
      R.classList.add('opened');
    }
    R.classList.add('house-open');
    behind(true);
    const head = card.appendChild(el('header', 'cl-house-h')), title = head.appendChild(el('div'));
    CD.title = title.appendChild(el('h3'));
    CD.title.id = 'clHouseT';
    CD.sub = title.appendChild(el('p'));
    const x = head.appendChild(el('button', 'icon-btn'));
    x.type = 'button';
    x.dataset.hook = 'climate-close';
    x.setAttribute('aria-label', 'Close, back to all houses');
    sv('path', { d: 'M4 4l8 8M12 4l-8 8' }, sv('svg', { viewBox: '0 0 16 16' }, x));
    x.addEventListener('click', () => closeHouse());
    const grid = card.appendChild(el('div', 'cl-scroll')).appendChild(el('div', 'cl-grid'));
    buildHouse(grid, id);
    R.appendChild(card);
    if (keep) scrim.classList.add('on');
    else requestAnimationFrame(() => scrim.classList.add('on'));
    if (stage) SCN.open(id, CD.pic, keep);
    fillHouse(h);
    fillViews();
    placeCards();
    dirty = true;
    kick();
    card.focus({ preventScroll: true });
  }
  function closeHouse(instant, keepScene) {
    if (!CD.id) return;
    const { id, card, scrim, pic } = CD;
    for (const box of CD.boxes) unobserve(box);
    for (const key of Object.keys(CD)) delete CD[key];
    CD.id = null;
    if (!keepScene) {
      R.classList.remove('opened', 'house-open');
      if (pic) SCN.close(!!instant);
    }
    behind(false);
    const gone = () => {
      card.remove();
      scrim.remove();
    };
    if (instant || RM.matches) gone();
    else {
      card.classList.remove('arrive');
      card.classList.add('leaving');
      scrim.classList.remove('on');
      setTimeout(gone, 240);
    }
    if (instant) return;
    fillViews();
    MN[id].name.focus({ preventScroll: true });
  }
  /** The blocks of a house's page, empty: fillHouse() gives them their figures, houseAt() those that follow the hour. */
  function buildHouse(grid, id) {
    const B = CD, house = () => houseOf(id);
    B.boxes = [];
    const block = (cls, title, note) => {
      const p = grid.appendChild(el('section', 'cl-blk ' + cls));
      if (!title) return { p };
      const head = p.appendChild(el('header', 'cl-panel-h')), name = head.appendChild(el('h4', null, title));
      return { p, head, name, note: head.appendChild(el('small', null, note || '')) };
    };
    const chart = (host, draw) => {
      const box = host.appendChild(el('div', 'cl-box'));
      B.boxes.push(box);
      observe(box, () => { if (house()) draw(box, house()); });
      return box;
    };
    {
      const { p } = block('cl-lead'), main = p.appendChild(el('div', 'cl-lead-row')), l = main.appendChild(el('div', 'cl-lead-tx'));
      B.cap = l.appendChild(el('span', 'cl-cap'));
      B.say = l.appendChild(el('p', 'cl-say'));
      B.more = l.appendChild(el('p', 'cl-cap'));
      B.stats = l.appendChild(el('div', 'frame-figs'));
      const rings = main.appendChild(el('div', 'cl-dials'));
      const dial = name => {
        const d = rings.appendChild(el('div', 'cl-dial')), g = ring(170);
        d.append(el('span', 'cl-cap', name), g.el);
        return { d, g, v: d.appendChild(el('b')), s: d.appendChild(el('span', 'cl-cap')) };
      };
      B.gT = dial('Temperature');
      B.gH = dial('Humidity');
      B.gO = dial('Outside');
      B.tcap = p.appendChild(el('p', 'cl-cap'));
      B.tiles = p.appendChild(el('div', 'cl-eqs'));
    }
    B.todo = block('cl-todo', 'Needs you').p.appendChild(el('div'));
    {
      const { p, note: key } = block('cl-day', 'Last 24 hours');
      key.className = 'cl-key';
      for (const [cls, name] of [['in', 'Inside'], ['out', 'Outside'], ['set', 'Set point']]) key.appendChild(el('span', cls, name));
      B.tBox = chart(p, drawTemp);
    }
    {
      const { p } = block('cl-set', 'Set point');
      B.setRows = p.appendChild(el('div'));
      B.setNote = p.appendChild(el('p', 'cl-cap'));
    }
    {
      const { p } = block('cl-ton', 'Tonight', 'estimate');
      B.low = p.appendChild(el('div', 'cl-low'));
      B.tonSay = p.appendChild(el('p'));
      B.tonWx = p.appendChild(el('button', 'cl-link'));
      B.tonWx.type = 'button';
      B.tonWx.addEventListener('click', WEATHER.open);
    }
    {
      const { p, note } = block('cl-third', 'Humidity');
      B.rh = { cap: note, box: chart(p, drawHumidity) };
      B.wk = { box: chart(block('cl-third', 'Highs and lows', 'last 7 days').p, drawWeek) };
    }
    {
      const { p, name, note } = block('cl-third', 'Gas');
      B.gasT = name;
      B.gasCap = note;
      B.gasBox = chart(p, drawGas);
      B.gasFoot = p.appendChild(el('p', 'cl-cap'));
    }
  }
  function drawHumidity(box, h) {
    if (hasHum(h)) {
      drawRh(box, h);
      return;
    }
    clr(box);
    box.appendChild(el('p', 'sv-none', h.now ? 'The controller sends no humidity for this house.' : 'No reading from this house.'));
  }
  function fillHouse(h) {
    const B = CD, st = stateOf(h), hl = headline(h), n = h.now, old = oldRead(h), hum = hasHum(h), day = dayStats(h, Date.now());
    setText(B.title, h.name);
    clr(B.sub);
    const state = B.sub.appendChild(el('span', 'cl-state'));
    state.append(el('i', 'cl-dot ' + st.level), el('span', null, st.word));
    if (h.structure) B.sub.appendChild(el('span', null, h.structure));
    B.now = hl;   // the sentence about now: houseAt() says it only while the page stands at now
    clr(B.stats);
    const stat = (word, figure) => {
      const s = B.stats.appendChild(el('span'));
      s.append(word + ' ', el('b', null, figure));
    };
    if (day.max !== null) stat('High today', Math.round(day.max) + '°');
    if (day.min !== null) stat('Low today', Math.round(day.min) + '°');
    if (n && n.vpdKpa !== null) stat(old ? 'Last VPD' : 'VPD', num(n.vpdKpa, n.vpdKpa < 0.2 ? 2 : 1) + ' kPa');
    drawTemp(B.tBox, h);
    setText(B.rh.cap, !n ? '' : !hum ? 'no sensor' : n.rh === null ? '' : old ? Math.round(n.rh) + '%, ' + readAgo(h) : 'now ' + Math.round(n.rh) + '%');
    drawHumidity(B.rh.box, h);
    drawWeek(B.wk.box, h);
    fillSets(h);
    fillGas(h);
    fillTonight(h);
    fillTodo(h);
  }
  const clockWord = s => {
    const m = /^(\d{1,2}):(\d{2})/.exec(String(s || ''));
    return m ? hourText(new Date(2000, 0, 1, +m[1], +m[2])) : '';
  };
  /** What the controller is set to, as it was read. Said, not offered: nothing here can be pressed. */
  function fillSets(h) {
    const B = CD, f = h.controller.set, s = h.controller.stageStart, rows = clr(B.setRows);
    const row = (name, when, value) => {
      const r = rows.appendChild(el('div', 'cl-set-r')), x = r.appendChild(el('span'));
      x.append(el('b', 'row-name', name), el('span', 'row-detail', when));
      r.appendChild(el('b', null, value + '°F'));
    };
    const span = (from, to) => (clockWord(from) && clockWord(to) ? clockWord(from) + ' to ' + clockWord(to) : '');
    const stages = [['Day', f.day, span(s.day, s.nite)], ['Night', f.nite, span(s.nite, s.dif)], ['Before day', f.dif, span(s.dif, s.day)]].filter(q => q[1] != null);
    if (stages.length && stages.every(q => q[1] === stages[0][1])) row('Day and night', '', stages[0][1]);
    else for (const [name, value, when] of stages) row(name, when, value);
    if (!stages.length && h.now && h.now.setF !== null) row('At the last reading', '', h.now.setF);
    const said = [];
    if (h.temporary) said.push(`Running now: ${h.now.setF}°F, a temporary set point${clockWord(h.temporary.until) ? `, until ${clockWord(h.temporary.until)}` : ''}.`);
    if (h.hold) said.push('Hold is on: nothing is sent to this house.');
    if (h.stopped) said.push('Changes to this house are stopped until you allow them on the Houses page.');
    said.push(h.now ? `As read from the controller ${ago(readingAgeMin(h))}. Set points are changed on the Houses page or in HeadGrower.` : 'No reading from this house.');
    setText(B.setNote, said.join(' '));
  }
  function fillGas(h) {
    const B = CD, days = H.dates(Date.now()).map(d => (K.S.days[h.id] || {})[d] || null), key = h.gas ? 'usd' : 'heaterHours', today = days[days.length - 1];
    const read = days.filter(Boolean), sum = read.reduce((x, d) => x + d[key], 0), say = v => (h.gas ? money(v) : num(v, 1) + ' h');
    setText(B.gasT, h.gas ? 'Gas' : 'Heater hours');
    setText(B.gasCap, !today ? 'none read today' : `${say(today[key])} ${oldRead(h) && h.now ? 'today, up to ' + hourText(new Date(h.now.at)) : 'today so far'}`);
    drawGas(B.gasBox, h);
    clr(B.gasFoot);
    if (read.length) B.gasFoot.append(el('b', null, say(sum)), read.length < days.length ? ` over the ${read.length === 1 ? 'one day' : read.length + ' days'} with readings. ` : ' over 7 days. ');
    B.gasFoot.append(h.gas ? 'The controller’s first heater only, at ' + h.gas.thermsPerHour + ' therms an hour.' : 'The controller’s heat only. No dollars: what this house’s heat burns is not known.');
  }
  function fillTonight(h) {
    const B = CD, heat = heatTonight(h);
    fillLow(B.low);
    const other = heat && heat.other;
    setText(B.tonSay, !heat ? '' : heat.by === 'controller' ? 'Heat expected from ' + whenWords(heat.ms).replace(/^around /, 'about ') + '.'
      : !other ? 'No heat expected.'
        : h.ownThermostatF !== null ? `Heat likely. A thermostat of its own was last measured holding this house at ${other.atF}°F.`
          : `Heat likely. The backup heater starts at ${other.atF}°F, over the controller’s set point, and its gas is not counted.`);
    B.tonSay.hidden = !heat;
    const warned = NEEDS.list.find(i => i.id.startsWith('wx-alert'));
    B.tonWx.hidden = !warned;
    clr(B.tonWx);
    if (warned) B.tonWx.append(el('i', 'cl-dot watch'), warned.title);
  }
  function fillTodo(h) {
    const B = CD, items = openOf(h);
    clr(B.todo);
    B.todo.parentElement.hidden = !items.length;
    for (const item of items) B.todo.appendChild(needRow(item, false));
  }
  /** The head of a house's page follows the hour, like every other figure on screen. */
  function houseAt(h, ms) {
    const B = CD, v = valuesAt(h, ms) || {}, near = nearNow(ms), old = near && oldRead(h), none = v.temp == null, hum = hasHum(h), vd = tempRing(B.gT.g, h, v.temp, ms, none), set = setAt(h, ms);
    const word = none ? 'No reading' : old ? ReadAgo(h) : vd.w;
    setText(B.cap, !near ? 'Inside, ' + clockOf(ms) + (v.fc ? ', estimate' : '') : none ? 'Inside, no reading' : old ? 'Inside, ' + readAgo(h) : 'Inside now');
    const said = (dial, text, under) => {
      setText(dial.v, text);
      setText(dial.s, under);
    };
    said(B.gT, word, set === null ? '' : 'set to ' + Math.round(set) + '°');
    setText(B.say, near ? B.now.text : none ? 'No figure for this hour.' : `${v.fc ? 'About ' : ''}${Math.round(v.temp)}°F at ${hourText(new Date(ms))}.`);
    setText(B.more, near ? B.now.sub : '');
    B.more.hidden = !near || !B.now.sub;
    for (const dial of [B.gT, B.gH]) dial.d.classList.toggle('old', old || none);
    const rh = hum ? v.rh : null, air = rh == null ? '' : rh > DAMP ? 'Damp' : rh < 35 ? 'Dry air' : 'Fine', noSensor = h.now && !hum;
    B.gH.g.set({ v: rh, lo: 0, hi: 100, zone: hum ? [0, DAMP] : null, zc: COLD, kc: COLDD, big: rh == null ? '–' : Math.round(rh) + '%', label: rh == null ? (noSensor ? 'No humidity sensor' : 'Humidity, no reading') : 'Humidity ' + Math.round(rh) + ' percent, damp over ' + DAMP });
    said(B.gH, noSensor ? 'No sensor' : rh == null ? (v.fc ? 'Not estimated' : 'No reading') : old ? ReadAgo(h) : air, noSensor ? 'none in this house' : 'damp over ' + DAMP + '%');
    const read = near ? outNow() : null, isRead = !!read && !read.fc, o = read ? read.v : outAt(ms), frost = o !== null && o <= 32, lo = Math.min(0, o === null ? 0 : Math.floor(o / 10) * 10);
    B.gO.g.set({ v: o, lo, hi: 90, zone: [lo, 32], zc: COLD, kc: near && !isRead ? MUTED : frost ? COLDD : INK, big: o === null ? '–' : Math.round(o) + '°', label: o === null ? 'Outside, no reading' : 'Outside ' + Math.round(o) + ' degrees, frost under 32' });
    const calc = near && o !== null && !isRead;
    said(B.gO, o === null ? 'No reading' : calc ? 'Forecast, not read' : frost ? 'Frost' : 'No frost', !near && ms > Date.now() ? 'forecast for this hour' : isRead && read.tag ? 'read ' + read.tag : '');
    B.gO.d.classList.toggle('old', calc);
    const e = eqNow(h, ms), other = e.unk ? null : otherHeat(h);
    setText(B.tcap, e.unk ? 'No reading from this house, so its equipment is not known.' : e.stale ? 'Equipment ' + e.asOf + ', the last reading. It may have changed since.' : e.past ? 'Equipment as read during this hour.' : e.est ? 'The heat is an estimate for this hour. Vents and fans are not estimated.' : '');
    B.tcap.hidden = !B.tcap.textContent;
    const key = JSON.stringify([e, other]);
    if (B.tilesKey === key) return;
    B.tilesKey = key;
    clr(B.tiles);
    B.tiles.classList.toggle('est', e.stale || e.est);
    const part = (name, ic, state, isOn, bad) => {
      const d = B.tiles.appendChild(el('span', 'cl-eq' + (isOn ? ' on' : '')));
      d.append(bad ? el('i', 'cl-dot alert') : ico(ic, 18), name + ' ', el('b', null, state));
    };
    if (e.unk) return;
    part(other ? 'Controller’s heat' : 'Heat', 'flame', (e.heat ? 'on' : 'off') + (e.est ? ', estimate' : ''), e.heat);
    if (other) part(other.name, 'flame', other.says.toLowerCase().replace('°f', '°F'));
    if (e.vent !== null) part('Vents', 'vent', e.vent > 0 ? e.vent + '% asked' : 'closed', e.vent > 0);
    if (!e.est) part('Fans', 'fan', e.fans === null ? 'not known' : e.fans ? 'on' : 'off', e.fans);
    if (near) part('Alarm', 'bell', e.alarm || (e.stale || e.alarmUnk ? 'not known' : 'none'), !!e.alarm, !!e.alarm);
  }

  // ── the hour the page stands at: now, or one picked on the weather bar or a chart, from a day back to two ahead ──
  const T = { off: 0, glide: null, drag: false, idle: 0 };
  let dirty = true, raf = 0, lastTs = 0;
  const kick = () => { if (!raf && watched()) raf = requestAnimationFrame(loop); };
  const sceneMs = () => Date.now() + T.off * HOUR;
  const atNow = () => Math.abs(T.off) < 0.05;
  function setOff(hours, user) {
    T.off = clamp(hours, -24, 48);
    dirty = true;
    if (user) {
      T.glide = null;
      armIdle();
    }
    kick();
  }
  function glideTo(target) {
    if (RM.matches) {
      T.glide = null;
      setOff(target);
      return;
    }
    T.glide = { from: T.off, to: target, t0: performance.now(), d: 240 };
    kick();
  }
  /* left alone, the page goes back to now */
  function armIdle() {
    clearTimeout(T.idle);
    T.idle = setTimeout(() => { if (!T.drag && !atNow()) glideTo(0); }, 20000);
  }
  function loop(ts) {
    raf = 0;
    if (!watched() || !K.S || !SCN) return;
    const dt = lastTs ? Math.min(100, ts - lastTs) : 16;
    lastTs = ts;
    if (T.glide) {
      const g = T.glide, p = clamp((ts - g.t0) / g.d, 0, 1), e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
      T.off = lerp(g.from, g.to, e);
      dirty = true;
      if (p >= 1) {
        T.glide = null;
        T.off = g.to;
      }
    }
    if (dirty) {
      dirty = false;
      applyHour(sceneMs());
    }
    const moving = SCN.frame(ts, dt);
    if (T.glide || dirty || moving) raf = raf || requestAnimationFrame(loop);
    else if (!raf) lastTs = 0;
  }
  function applyHour(ms) {
    renderDate();
    for (const h of sortedHouses()) {
      cardAt(MN[h.id], h, ms);
      labelAt(LB[h.id], h, ms);
    }
    if (CD.id) houseAt(houseOf(CD.id), ms);
    if (WX.strip) WX.strip.setPlayhead(ms);
    WEATHER.barAt(ms);
    SCN.setTime(ms);
  }
  function renderDate() {
    const ms = sceneMs(), o = outAt(ms), at = new Date(Math.round(ms / 9e5) * 9e5), big = clr($('#clBig'));
    big.append(atNow() ? 'Now · ' + hourText(new Date()) : dayLabel(at.getTime()) + ' ' + hourText(at));
    if (!atNow()) big.append(T.off > 0 ? ', forecast' : ', measured');
    const age = outAge(ms), out = o === null || atNow() ? '' : ' · ' + Math.round(o) + '°F outside' + (age ? ' (read' + age + ')' : T.off > 0.05 ? ', forecast' : '');
    setText($('#clSub'), new Date(ms).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' }) + out);
    drawSun();
    $('#clNow').disabled = atNow() && !T.glide;
    $('#clTime').classList.toggle('at-now', atNow() && !T.glide);
  }
  function drawSun() {
    const s = clr($('#clSun')),
      ms = sceneMs(),
      p = sun(ms);
    s.setAttribute('viewBox', '0 0 30 30');
    sv('path', { d: 'M3,21A12,12 0 0 1 27,21', fill: 'none', stroke: 'var(--line)', 'stroke-width': 1.5, 'stroke-linecap': 'round' }, s);
    sv('line', { x1: 1, x2: 29, y1: 21, y2: 21, stroke: 'rgb(19 36 28 / 0.3)', 'stroke-width': 1, 'stroke-linecap': 'round' }, s);
    const a = clamp((p.az - 90) / 180, 0, 1) * Math.PI,
      up = p.alt > -0.8;
    const cx = 15 - 12 * Math.cos(a),
      cy = 21 - 12 * Math.sin(a) * (up ? 1 : -0.35);
    if (up) sv('circle', { cx: P1(cx), cy: P1(cy), r: 3.5, fill: 'var(--warn)' }, s);
    else sv('circle', { cx: 15, cy: 26, r: 2.5, fill: 'none', stroke: 'var(--ink-2)', 'stroke-width': 1.2 }, s);
    s.setAttribute('aria-label', up ? 'The sun is up' : 'The sun is down');
  }
  /* the dots under the picture */
  function renderFocusNav() {
    const hs = sortedHouses(),
      dots = $('#clDots');
    if (dots.children.length !== hs.length || Array.from(dots.children).some((b, i) => b.dataset.id !== hs[i].id)) {
      clr(dots);
      hs.forEach(h => {
        const b = dots.appendChild(el('button'));
        b.dataset.id = h.id;
        b.appendChild(el('i'));
        b.addEventListener('click', () => setFocus(h.id));
      });
    }
    Array.from(dots.children).forEach(b => {
      const h = houseOf(b.dataset.id);
      b.setAttribute('aria-label', 'Show ' + (h ? h.name : b.dataset.id));
      b.setAttribute('aria-current', String(b.dataset.id === FOCUS.id));
    });
  }

  // ── the house in the middle of the picture ──
  const FOCUS = { id: null };
  function setFocus(id, opt = {}) {
    if (!houseOf(id)) return;
    const was = FOCUS.id;
    if (SCN) SCN.focus(id, opt.idx, opt.instant);
    if (was === id) return;
    FOCUS.id = id;
    placeCards();
    renderFocusNav();
    WEATHER.bar();
    for (const h of sortedHouses()) fillLabel(LB[h.id], h);
    dirty = true;
    kick();
    if (SCN) SCN.hover(null);
  }
  function stepFocus(dir) {
    const hs = sortedHouses(), n = hs.length;
    if (n < 2 || !SCN) return;
    const to = SCN.index() + dir;
    setFocus(hs[((to % n) + n) % n].id, { idx: to, dir });
  }

  // ── a size that changes draws its chart again ──
  const RO = root.ResizeObserver ? new ResizeObserver(entries => {
    for (const { target } of entries) {
      if (!target._ro || target._busy) continue;
      target._busy = true;
      requestAnimationFrame(() => {
        target._busy = false;
        if (target._ro && watched()) target._ro();
      });
    }
  }) : null;
  function observe(node, run) {
    node._ro = run;
    if (RO) RO.observe(node);
  }
  function unobserve(node) {
    node._ro = null;
    if (RO) RO.unobserve(node);
  }

  // ── coming and going ──
  /** On a phone the planner is the Tasks page: the way here is a line on it, and the way back is at the head of this one. */
  function phoneLine() {
    if (!on() || !phone()) return null;
    const { h } = UI;
    return h('section.wf-block', { dataset: { hook: 'climate-phone' } }, h('h3', 'Greenhouses'), h('button.btn', { type: 'button', dataset: { hook: 'climate-phone-open' }, onclick: () => root.LRFSowView.openPage('climate') }, 'Climate in the greenhouses'));
  }
  function stop() {
    clearTimeout(timer);
    clearInterval(tick);
    tick = 0;
    cancelAnimationFrame(raf);
    raf = 0;
    lastTs = 0;
  }
  /** Where the page stands after the view, the plan, the sign-in or the window has changed. */
  function follow() {
    const yes = on(), tab = document.querySelector('[data-view-btn="climate"]');
    if (tab) tab.hidden = !yes;
    if (!yes && App.state.view === 'climate') {
      App.setView(phone() ? 'sow' : 'map');
      return;
    }
    if (!watched()) {
      stop();
      return;
    }
    if (!R) build();
    if (!tick) {
      tick = setInterval(() => { if (!T.drag) render(); }, 60000);
      load();
    } else if (Service.signIn() !== signIn) load();
  }
  function keys(e) {
    if (!shown() || !R || document.querySelector('dialog[open]') || R.querySelector('dialog[open]')) return;
    const path = e.composedPath(), here = path.includes(R) || path[0] === document.body;
    if (!here || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'Escape' && CD.id) closeHouse();
    else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !CD.id) stepFocus(e.key === 'ArrowLeft' ? -1 : 1);
    else return;
    e.preventDefault();
  }
  function init() {
    for (const event of ['view', 'plan', 'sync']) App.on(event, follow);
    document.addEventListener('visibilitychange', follow);
    document.addEventListener('keydown', keys);
    follow();
  }
  root.LRFClimateView = { init, on, phoneLine };
})(window);

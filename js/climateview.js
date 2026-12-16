/* The Climate page: the greenhouses as they stand, read through the farm's sync service (#505). It is the owner's Houses page moved
 * into the planner with its look kept (his word, Dec 15, 2026): the flat scene, the dials, the charts, the gas, the weather bar.
 * READ ONLY. It asks the service five things (/houses/status, /now, /hours, /night, /weather), writes nothing to the plan, and has no
 * control that changes a house. What it shows comes from js/houses.js (the rules) and js/climatekit.js (the hour the page stands at).
 * It asks every 5 minutes while the page is on screen and not at all when it is hidden, behind another tab, or switched off.
 * The page stands in a shadow root, so that its styles (js/climatecss.js) and the planner's cannot touch each other.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, Service = root.LRFService, H = root.LRFHouses, K = root.LRFClimateKit, C = root.LRFClimateCharts;
  const { WX, HOUR, P1, RM, ago, clamp, clockOf, clr, dayLabel, dayStats, el, hasHum, headline, heatTonight, hourText, lerp,
    money, num, otherHeat, outAge, outAt, readingAgeMin, setAt, setText, shortName, sortedHouses, sun, sv, tonight,
    valuesAt, viewName, whenWords, wxFlags } = K;
  const { COLD, COLDD, DAMP, INK, MUTED, ReadAgo, chipRow, drawGas, drawRh, drawSpark, drawTemp, drawWeek, eqNow, ico, nearNow, oldRead, outNow, readAgo, ring, tempRing } = C;
  const WHAT = 'the greenhouses', EVERY = 5 * 60000, STATUS_EVERY = 15 * 60000, WEATHER_EVERY = 30 * 60000;

  // ── the switch, and where the page stands ──
  // Climate is a part of the planner switched for the farm, in the plan (js/features.js): off, its tab is not drawn, nothing is built
  // and nothing is asked of the service.
  const on = () => App.feature('climate');
  const shown = () => App.state.ready && App.state.view === 'climate' && on();
  const watched = () => shown() && !document.hidden;
  const phone = () => document.body.classList.contains('phone');
  let R = null;             // the page's own root element, inside the shadow root; null until it is first opened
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
  const FRAME = `
    <header class="top">
      <button type="button" class="btn ring" id="back" hidden>Back to Tasks</button>
      <nav class="views" id="views" aria-label="Greenhouses"></nav>
      <div class="top-actions">
        <button type="button" class="pill need-pill" id="needBtn" hidden><span class="n" id="needN"></span><span>need you</span></button>
        <button type="button" class="pill pill-btn" id="read" title="When the greenhouses were last read. Press to look again."><i class="dot" id="readDot"></i><span id="readT" role="status"></span><svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 8a5 5 0 1 1-1.5-3.6M13 2.5v2.4h-2.4"/></svg></button>
      </div>
    </header>
    <div class="desk" id="desk">
      <div class="cl-note" id="note" role="status" hidden><span id="noteT"></span><button type="button" class="btn ring" id="noteB" hidden></button></div>
      <div class="ov sv1" id="ov" hidden>
        <div class="ov-main">
          <div class="scene-slot" id="sceneSlot">
            <div class="scene" id="scene" role="group" aria-label="The greenhouses, drawn at the hour the page stands at">
              <div class="labs" id="labs"></div>
              <p class="scene-cap" id="sceneCap">Tap the house to lift or replace its covering</p>
              <nav class="flow-nav" aria-label="House in the middle">
                <button type="button" class="icon-btn" id="flowPrev" aria-label="Previous house"><svg viewBox="0 0 16 16"><path d="M10 3L5 8l5 5"/></svg></button>
                <span class="flow-dots" id="flowDots"></span>
                <button type="button" class="icon-btn" id="flowNext" aria-label="Next house"><svg viewBox="0 0 16 16"><path d="M6 3l5 5-5 5"/></svg></button>
              </nav>
            </div>
          </div>
          <div class="sv-row2" id="row2">
            <section class="card rc rc-need" id="tNeed" aria-labelledby="needTitle">
              <div class="rc-h"><h2 id="needTitle">Needs you</h2><b class="rc-n" id="needCount"></b></div>
              <div class="nrows" id="needs"></div>
            </section>
            <section class="card sv-wx" id="wx" aria-label="Weather" hidden>
              <div class="sv-wxg" id="wxTiles"></div>
              <button type="button" class="sv-wxm" id="wxMore"><span>Weather in full</span></button>
            </section>
          </div>
          <section class="hcs" id="others" aria-label="The greenhouses"></section>
        </div>
      </div>
    </div>
    <footer class="time" id="time" aria-label="The hour the page stands at" hidden>
      <div class="t-date">
        <div class="date-read"><svg class="sun" id="sun" role="img"></svg><span class="date-big" id="dateBig"></span><span class="date-sub" id="dateSub"></span><span class="date-wx" id="dateWx"></span></div>
        <button type="button" class="icon-btn" id="stepB" aria-label="An hour earlier"><svg viewBox="0 0 16 16"><path d="M10 3L5 8l5 5"/></svg></button>
        <button type="button" class="icon-btn" id="stepF" aria-label="An hour later"><svg viewBox="0 0 16 16"><path d="M6 3l5 5-5 5"/></svg></button>
        <button type="button" class="btn" id="nowBtn">Now</button>
      </div>
      <div class="tiles" id="tiles" role="group" aria-label="Weather every three hours. Choose an hour to see the greenhouses at that hour." hidden></div>
    </footer>`;
  function build() {
    const shadow = document.getElementById('climateView').attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = root.LRFClimateCss;
    R = el('div', 'cl has3d sv entering');
    R.innerHTML = FRAME;
    shadow.append(style, R);
    $('#wxMore').appendChild(ico('fwd', 18));
    $('#flowPrev').addEventListener('click', () => stepFocus(-1));
    $('#flowNext').addEventListener('click', () => stepFocus(1));
    $('#back').addEventListener('click', () => App.setView('sow'));
    $('#read').addEventListener('click', () => load(true));
    $('#noteB').addEventListener('click', () => (note() && note().act === 'signin' ? root.LRFBackupUI.openSync() : load(true)));
    WEATHER = root.LRFClimateWeather.start({ R, $, FOCUS, T, setOff, sceneMs, observe });
    $('#wxMore').addEventListener('click', WEATHER.open);
    $('#stepB').addEventListener('click', () => setOff(Math.round(T.off - 1), true));
    $('#stepF').addEventListener('click', () => setOff(Math.round(T.off + 1), true));
    $('#nowBtn').addEventListener('click', () => glideTo(0));
    $('#needBtn').addEventListener('click', () => {
      closeHouse();
      $('#tNeed').scrollIntoView({ block: 'nearest', behavior: RM.matches ? 'auto' : 'smooth' });
    });
    const again = () => {
      if (CD.id) placeStage(CD.card);
    };
    root.addEventListener('resize', again);
    if (RO) for (const id of ['#time', '.top']) observe($(id), again);
    setTimeout(() => R.classList.remove('entering'), 1200);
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
    $('#back').hidden = !phone();
    $('.top').hidden = !any && !phone();
    $('#views').hidden = !any;
    $('#note').hidden = !said;
    if (said) {
      setText($('#noteT'), said.text);
      $('#noteB').hidden = !said.act;
      setText($('#noteB'), said.act === 'signin' ? 'Cloud sync…' : 'Try again');
    }
    for (const id of ['#ov', '#time']) $(id).hidden = !any;
    $('#read').hidden = !any;
    if (!any) {
      closeHouse(true);
      clr($('#views'));
      $('#needBtn').hidden = true;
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
    WEATHER.fill();
    placeCards();
    renderFocusNav();
    for (const h of hs) {
      fillCard(MN[h.id], h);
      fillLabel(LB[h.id], h);
    }
    WEATHER.bar();
    if (!SCN) {
      SCN = root.LRFClimateScene.start({ host: $('#scene'), slot: $('#sceneSlot'), cap: $('#sceneCap'), LB, MN, FOCUS, kick, setFocus, openHouse, closeHouse });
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
    $('#readDot').className = 'dot ' + (quiet ? 'silent' : age > H.OLD ? 'watch' : 'ok');
    setText($('#readT'), quiet ? 'No signal' : 'Read ' + ago(age));
  }
  /** The row of houses: all of them, or the one that is open. */
  function fillViews() {
    const nav = $('#views'), want = ['all', ...sortedHouses().map(h => h.id)];
    if ([...nav.querySelectorAll('button')].map(b => b.dataset.id).join() !== want.join()) {
      clr(nav);
      want.forEach((id, i) => {
        if (i === 1) nav.appendChild(el('i', 'views-sep')).setAttribute('aria-hidden', 'true');
        const b = nav.appendChild(el('button'));
        b.type = 'button';
        b.dataset.id = id;
        b.addEventListener('click', () => (id === 'all' ? closeHouse() : openHouse(id)));
      });
    }
    for (const b of nav.querySelectorAll('button')) {
      const id = b.dataset.id;
      setText(b, id === 'all' ? 'All houses' : viewName(houseOf(id)));
      b.setAttribute('aria-pressed', String(id === 'all' ? !CD.id : CD.id === id));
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
  function needRow(item, done) {
    const r = el('div', 'ni ' + item.level + (done ? ' done' : '') + (!done && NEEDS.open.has(item.id) ? ' open' : '')), head = r.appendChild(el('div', 'ni-h'));
    const c = head.appendChild(el('button', 'ni-c'));
    c.type = 'button';
    c.setAttribute('aria-label', (done ? 'Mark not done: ' : 'Done: ') + item.title);
    c.setAttribute('aria-pressed', String(done));
    tickMark(c, TICK);
    c.addEventListener('click', () => {
      if (done) {
        settle(item, '');
        return;
      }
      r.classList.add('ticking');
      later(520, () => r.classList.add('leaving'));
      later(800, () => settle(item, 'done'));
    });
    const m = head.appendChild(el('button', 'ni-m')), house = item.house && houseOf(item.house);
    m.type = 'button';
    m.appendChild(el('b', null, item.wx ? 'Weather' : house ? shortName(house) : 'Farm'));
    m.appendChild(el('span', null, item.title));
    if (done) {
      m.disabled = true;
      return r;
    }
    m.setAttribute('aria-expanded', String(r.classList.contains('open')));
    m.appendChild(el('i', 'ni-chev')).setAttribute('aria-hidden', 'true');
    m.addEventListener('click', () => {
      const open = r.classList.toggle('open');
      m.setAttribute('aria-expanded', String(open));
      if (open) NEEDS.open.add(item.id);
      else NEEDS.open.delete(item.id);
    });
    const away = () => {
      r.classList.add('leaving');
      later(260, () => settle(item, 'gone'));
    };
    const x = head.appendChild(el('button', 'ni-x', '×'));
    x.type = 'button';
    x.setAttribute('aria-label', 'Put away for today: ' + item.title);
    x.addEventListener('click', away);
    const body = r.appendChild(el('div', 'ni-d')).appendChild(el('div'));
    body.appendChild(el('p', null, item.text));
    const acts = body.appendChild(el('div', 'ni-a'));
    const button = (text, run) => {
      const b = acts.appendChild(el('button', 'btn quiet', text));
      b.type = 'button';
      b.addEventListener('click', run);
    };
    if (item.wx) button('Show the weather', WEATHER.open);
    else if (house) button('Show the house', () => openHouse(item.house));
    button('Not today', away);
    return r;
  }
  function fillNeeds() {
    const { open, done } = sorted(), box = clr($('#needs')), pill = $('#needBtn');
    pill.hidden = !open.length;
    pill.classList.toggle('hot', open.some(i => i.level === 'alert'));
    setText($('#needN'), String(open.length));
    pill.setAttribute('aria-label', open.length + (open.length === 1 ? ' thing needs you' : ' things need you'));
    setText($('#needCount'), open.length ? String(open.length) : '');
    for (const item of open) box.appendChild(needRow(item, false));
    if (!open.length) box.appendChild(el('p', 'ni-clear', done.length ? 'All clear. Nothing else needs you today.' : 'All clear. Nothing needs you.'));
    if (!done.length) return;
    const fold = box.appendChild(el('details', 'ni-done'));
    fold.open = NEEDS.doneOpen;
    fold.addEventListener('toggle', () => { NEEDS.doneOpen = fold.open; });
    fold.appendChild(el('summary', null, 'Done today · ' + done.length));
    for (const item of done) fold.appendChild(needRow(item, true));
  }

  // ── a house's card, and its label in the scene ──
  function buildCard(h) {
    const c = { id: h.id }, a = (c.card = el('article', 'card hc svc'));
    a.dataset.id = h.id;
    const top = a.appendChild(el('header', 'hc-top'));
    c.name = top.appendChild(el('div', 'hc-id')).appendChild(el('button', 'hc-name'));
    c.name.type = 'button';
    const state = top.appendChild(el('span', 'state'));
    c.dot = state.appendChild(el('i', 'dot'));
    c.word = state.appendChild(el('span'));
    const row = a.appendChild(el('div', 'svc-row'));
    c.ring = ring(128);
    row.appendChild(c.ring.el);
    const tx = row.appendChild(el('div', 'svc-tx'));
    c.v = tx.appendChild(el('b', 'svc-v'));
    c.hl = tx.appendChild(el('span', 'svc-hl'));
    const rh = tx.appendChild(el('span', 'svc-rh'));
    rh.appendChild(ico('drop', 18));
    c.rh = rh.appendChild(el('span'));
    c.chips = a.appendChild(el('div', 'sv-chips'));
    c.spark = a.appendChild(el('div', 'svc-spark'));
    const ends = a.appendChild(el('div', 'svc-cap'));
    ends.append(el('span', null, '24 hours ago'), el('span', null, 'now'));
    c.line = a.appendChild(el('p', 'svc-line'));
    const foot = a.appendChild(el('footer', 'hc-foot')), open = el('button', 'btn ring', 'Open');
    open.type = 'button';
    c.todo = foot.appendChild(el('span', 'svc-todo'));
    foot.append(el('span', 'sp'), open);
    a.addEventListener('click', () => openHouse(h.id));
    a.addEventListener('pointerenter', () => { if (SCN) SCN.hover(h.id, 'dom'); });
    a.addEventListener('pointerleave', () => { if (SCN) SCN.hover(null, 'dom'); });
    observe(c.spark, () => { if (houseOf(c.id)) drawSpark(c.spark, houseOf(c.id)); });
    return c;
  }
  function fillCard(c, h) {
    const st = stateOf(h), hl = headline(h), n = openOf(h).length;
    setText(c.name, h.name);
    c.name.setAttribute('aria-label', 'Open ' + h.name + ', ' + st.word);
    c.dot.className = 'dot ' + st.level;
    setText(c.word, st.word);
    setText(c.line, hl.text);
    c.todo.hidden = !n;
    setText(c.todo, n + (n === 1 ? ' thing to look at' : ' things to look at'));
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
    c.v.className = 'svc-v ' + (none ? 'na' : old ? 'old' : vd.k);
    c.card.classList.toggle('sv-old', old || none);
    const day = dayStats(h, Date.now());
    if (!near) setText(c.hl, clockOf(ms) + (v.fc ? ', estimate' : ''));
    else if (day.min === null) setText(c.hl, '');
    else boldPair(c.hl, [['High', Math.round(day.max) + '°'], ['Low', Math.round(day.min) + '°']]);
    setText(c.rh, !h.now ? 'Humidity –' : !hasHum(h) ? 'No humidity sensor' : v.rh == null ? 'Humidity –' : (old ? 'Last humidity ' : 'Humidity ') + Math.round(v.rh) + '%');
    chipRow(c.chips, h, ms);
  }
  function placeCards() {
    const box = $('#others'), hs = sortedHouses();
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
    L.st = lab.appendChild(el('span', 'state'));
    L.dot = L.st.appendChild(el('i', 'dot'));
    L.wd = L.st.appendChild(el('span'));
    $('#labs').appendChild(lab);
    lab.addEventListener('click', () => (FOCUS.id === h.id || CD.id ? openHouse(h.id) : setFocus(h.id)));
    lab.addEventListener('pointerenter', () => { if (SCN) SCN.hover(h.id, 'dom'); });
    lab.addEventListener('pointerleave', () => { if (SCN) SCN.hover(null, 'dom'); });
    return L;
  }
  function fillLabel(L, h) {
    const st = stateOf(h);
    setText(L.nm, shortName(h));
    L.dot.className = 'dot ' + st.level;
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
    const gap = innerWidth <= 520 ? 8 : 12, top = $('.top').getBoundingClientRect(), desk = $('#desk').getBoundingClientRect(), time = $('#time').getBoundingClientRect();
    const set = (name, px) => card.style.setProperty(name, Math.round(px) + 'px');
    /* on a phone the house takes the whole page, under the planner's own header */
    const full = matchMedia('(max-width: 720px)').matches;
    set('--stage-t', full ? $('#desk').getRootNode().host.getBoundingClientRect().top : top.bottom + gap);
    set('--stage-l', desk.left + gap);
    set('--stage-w', desk.width - 2 * gap);
    set('--time-h', innerHeight - time.top);
  }
  const behind = yes => { for (const id of ['#others', '#row2']) $(id).inert = yes; };
  function openHouse(id) {
    const h = houseOf(id);
    if (!h) return;
    if (FOCUS.id !== id) setFocus(id);
    if (CD.id === id) return;
    const stage = !!SCN && SCN.ok(), keep = stage && !!CD.id;
    if (CD.id) closeHouse(true, keep);
    CD.id = id;
    const scrim = (CD.scrim = R.appendChild(el('div', 'scrim' + (stage ? ' st' : ''))));
    const card = (CD.card = el('section', 'lrf-card svh' + (stage ? ' stage' : '') + (keep ? '' : ' arrive')));
    card.setAttribute('aria-labelledby', 'cardTitle');
    card.tabIndex = -1;
    placeStage(card);
    if (stage) {
      CD.pic = card.appendChild(el('div', 'stage-pic'));
      R.classList.add('opened');
    }
    R.classList.add('house-open');
    behind(true);
    const head = card.appendChild(el('div', 'card-head')), title = head.appendChild(el('div', 'card-title'));
    CD.title = title.appendChild(el('h2'));
    CD.title.id = 'cardTitle';
    CD.sub = title.appendChild(el('p'));
    const x = head.appendChild(el('div', 'card-tools')).appendChild(el('button', 'icon-btn hv-close'));
    x.type = 'button';
    x.setAttribute('aria-label', 'Close, back to all houses');
    sv('path', { d: 'M4 4l8 8M12 4l-8 8' }, sv('svg', { viewBox: '0 0 16 16' }, x));
    x.addEventListener('click', () => closeHouse());
    const grid = card.appendChild(el('div', 'card-scroll')).appendChild(el('div', 'hv-grid'));
    grid.dataset.tab = 'now';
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
      setTimeout(gone, pic ? 540 : 200);
    }
    if (instant) return;
    fillViews();
    MN[id].name.focus({ preventScroll: true });
  }
  /** The blocks of a house's page, empty: fillHouse() gives them their figures, houseAt() those that follow the hour. */
  function buildHouse(grid, id) {
    const B = CD, house = () => houseOf(id);
    B.boxes = [];
    let order = 0;
    const block = (cls, title) => {
      const p = grid.appendChild(el('section', 'blk svb ' + cls));
      p.dataset.tab = 'now';
      p.style.setProperty('--i', order++);
      if (!title) return { p };
      const head = p.appendChild(el('div', 'svb-h'));
      return { p, head, title: head.appendChild(el('h4', null, title)) };
    };
    const chart = (host, draw) => {
      const box = host.appendChild(el('div', 'sv-box'));
      B.boxes.push(box);
      observe(box, () => { if (house()) draw(box, house()); });
      return box;
    };
    {
      const { p } = block('svb-hero'), main = p.appendChild(el('div', 'svh-main')), l = main.appendChild(el('div', 'svh-l'));
      B.cap = l.appendChild(el('span', 'svh-cap'));
      const big = l.appendChild(el('div', 'svh-big'));
      B.n = big.appendChild(el('b', 'svh-n'));
      B.chip = big.appendChild(el('span', 'sv-vchip'));
      B.chip.appendChild(el('i'));
      B.chipT = B.chip.appendChild(el('span'));
      B.say = l.appendChild(el('p', 'svh-say'));
      B.more = l.appendChild(el('p', 'svh-sub'));
      B.stats = l.appendChild(el('div', 'svh-stats'));
      const rings = main.appendChild(el('div', 'svh-rings'));
      const dial = name => {
        const d = rings.appendChild(el('div', 'svg-b')), g = ring(160);
        d.appendChild(el('span', 'svg-t', name));
        d.appendChild(g.el);
        return { d, g, v: d.appendChild(el('b', 'svg-v')), s: d.appendChild(el('span', 'svg-s')) };
      };
      B.gT = dial('Temperature');
      B.gH = dial('Humidity');
      B.gO = dial('Outside');
      B.tcap = p.appendChild(el('p', 'svh-tcap'));
      B.tiles = p.appendChild(el('div', 'svh-tiles'));
    }
    {
      const { p, head } = block('svb-chart', 'Last 24 hours'), key = head.appendChild(el('div', 'sv-leg'));
      for (const [cls, name] of [['l i', 'Inside'], ['l o', 'Outside'], ['l s', 'Set point']]) {
        const s = key.appendChild(el('span'));
        s.append(el('i', cls), name);
      }
      B.tBox = chart(p, drawTemp);
      const minis = p.appendChild(el('div', 'sv-minis'));
      const mini = (name, draw) => {
        const m = minis.appendChild(el('div', 'sv-mini')), mh = m.appendChild(el('div', 'sv-mini-h'));
        mh.appendChild(el('b', null, name));
        return { m, cap: mh.appendChild(el('span')), box: chart(m, draw) };
      };
      B.rh = mini('Humidity', drawHumidity);
      B.wk = mini('Highs and lows', drawWeek);
      setText(B.wk.cap, 'last 7 days');
    }
    {
      const { p } = block('svb-set', 'Set points');
      B.setRows = p.appendChild(el('div', 'sv-sets'));
      B.setNote = p.appendChild(el('p', 'sv-set-n'));
    }
    {
      const { p, head, title } = block('svb-gas', 'Gas'), r = p.appendChild(el('div', 'svgas-r'));
      B.gasT = title;
      head.appendChild(el('span', 'svb-when', 'last 7 days'));
      B.gasBig = r.appendChild(el('b'));
      B.gasCap = r.appendChild(el('span'));
      B.gasBox = chart(p, drawGas);
      B.gasFoot = p.appendChild(el('p', 'svgas-f'));
    }
    {
      const { p } = block('svb-ton', 'Tonight'), r = p.appendChild(el('div', 'svt-r')), x = el('div');
      r.appendChild(el('span', 'sv-wxi dark')).appendChild(ico('moon', 26));
      r.appendChild(x);
      B.tonBig = x.appendChild(el('b', 'svt-big'));
      B.tonCap = x.appendChild(el('span', 'svt-cap'));
      B.tonSay = p.appendChild(el('p', 'svt-say'));
      B.tonWx = p.appendChild(el('button', 'svt-wx'));
      B.tonWx.type = 'button';
      B.tonWx.appendChild(ico('wind', 20));
      B.tonWxT = B.tonWx.appendChild(el('span'));
      B.tonWx.addEventListener('click', WEATHER.open);
    }
    {
      const { p, head } = block('svb-todo', 'Needs you');
      B.todoN = head.appendChild(el('span', 'sv-count'));
      B.todo = p.appendChild(el('div', 'sv-todo'));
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
    const state = B.sub.appendChild(el('span', 'state'));
    state.append(el('i', 'dot ' + st.level), el('span', null, st.word));
    if (h.structure) B.sub.appendChild(el('span', null, h.structure));
    setText(B.say, hl.text);
    setText(B.more, hl.sub);
    B.more.hidden = !hl.sub;
    clr(B.stats);
    const stat = (word, figure, cls) => {
      const s = B.stats.appendChild(el('span', cls || null));
      s.append(word + ' ', el('b', null, figure));
    };
    if (day.max !== null) stat('High today', Math.round(day.max) + '°');
    if (day.min !== null) stat('Low today', Math.round(day.min) + '°');
    if (n && n.vpdKpa !== null) stat(old ? 'Last VPD' : 'VPD', num(n.vpdKpa, n.vpdKpa < 0.2 ? 2 : 1) + ' kPa');
    if (n) stat('Humidity', hum && n.rh !== null ? Math.round(n.rh) + '%' : 'no sensor', 'ph');
    const out = outNow();
    if (out) stat(out.fc ? 'Outside, forecast' : 'Outside', Math.round(out.v) + '°' + (!out.fc && out.tag ? ' ' + out.tag : ''), 'ph');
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
    const row = (ic, name, when, value) => {
      const r = rows.appendChild(el('div', 'sv-stp')), l = r.appendChild(el('div', 'sv-stp-l')), x = el('div');
      l.append(ico(ic, 24), x);
      x.append(el('b', null, name), el('span', null, when));
      r.appendChild(el('b', 'sv-stp-v', value + '°F'));
    };
    const span = (from, to) => (clockWord(from) && clockWord(to) ? clockWord(from) + ' to ' + clockWord(to) : '');
    const stages = [['sun', 'Day', f.day, span(s.day, s.nite)], ['moon', 'Night', f.nite, span(s.nite, s.dif)], ['moon', 'Before day', f.dif, span(s.dif, s.day)]].filter(q => q[2] != null);
    if (stages.length && stages.every(q => q[2] === stages[0][2])) row('sun', 'Set point', 'day and night', stages[0][2]);
    else for (const [ic, name, value, when] of stages) row(ic, name, when, value);
    if (!stages.length && h.now && h.now.setF !== null) row('sun', 'Set point', 'at the last reading', h.now.setF);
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
    setText(B.gasBig, today ? say(today[key]) : '–');
    setText(B.gasCap, !today ? 'no hours read today' : oldRead(h) && h.now ? 'today, up to ' + hourText(new Date(h.now.at)) : 'today so far');
    drawGas(B.gasBox, h);
    clr(B.gasFoot);
    if (read.length) B.gasFoot.append(el('b', null, say(sum)), read.length < days.length ? ` over the ${read.length === 1 ? 'one day' : read.length + ' days'} with readings. ` : ' over 7 days. ');
    B.gasFoot.append(h.gas ? 'The controller’s first heater only, at ' + h.gas.thermsPerHour + ' therms an hour.' : 'The controller’s heat only. No dollars: what this house’s heat burns is not known.');
  }
  function fillTonight(h) {
    const B = CD, [a, b] = tonight(h), pts = K.OUT.filter(p => p.ms >= a && p.ms <= b), low = pts.length >= 3 ? pts.reduce((x, p) => (p.v < x.v ? p : x)) : null, heat = heatTonight(h);
    setText(B.tonBig, low ? Math.round(low.v) + '°F' : '–');
    setText(B.tonCap, low ? 'lowest outside, ' + (pts.some(p => p.fc) ? 'forecast, ' : '') + whenWords(low.ms).replace(/^tonight /, '') : 'no forecast covers tonight');
    const other = heat && heat.other;
    setText(B.tonSay, !heat ? '' : heat.by === 'controller' ? 'Heat expected from ' + whenWords(heat.ms).replace(/^around /, 'about ') + ', estimate.'
      : !other ? 'No heat expected, estimate.'
        : h.ownThermostatF !== null ? `Heat likely, estimate. A thermostat of its own was last measured holding this house at ${other.atF}°F.`
          : `Heat likely, estimate. The backup heater starts at ${other.atF}°F, over the controller’s set point, and its gas is not counted.`);
    B.tonSay.hidden = !heat;
    const warned = NEEDS.list.find(i => i.id.startsWith('wx-alert'));
    B.tonWx.hidden = !warned;
    if (warned) setText(B.tonWxT, warned.title);
  }
  function fillTodo(h) {
    const B = CD, items = openOf(h);
    clr(B.todo);
    B.todoN.hidden = !items.length;
    setText(B.todoN, String(items.length));
    if (!items.length) B.todo.appendChild(el('p', 'sv-clear', 'Nothing needs you in this house.'));
    for (const item of items) {
      const r = B.todo.appendChild(el('div', 'sv-td ' + item.level)), c = r.appendChild(el('button', 'sv-tick')), x = r.appendChild(el('div', 'sv-td-m'));
      c.type = 'button';
      c.setAttribute('aria-label', 'Done: ' + item.title);
      tickMark(c, 'M5 12.5l4.5 4.5L19 7');
      x.append(el('b', null, item.title), el('p', null, item.text));
      c.addEventListener('click', () => {
        r.classList.add('ticked');
        later(620, () => r.classList.add('folding'));
        later(1040, () => settle(item, 'done'));
      });
    }
  }
  /** The head of a house's page follows the hour, like every other figure on screen. */
  function houseAt(h, ms) {
    const B = CD, v = valuesAt(h, ms) || {}, near = nearNow(ms), old = near && oldRead(h), none = v.temp == null, hum = hasHum(h), vd = tempRing(B.gT.g, h, v.temp, ms, none), set = setAt(h, ms);
    const word = none ? 'No reading' : old ? ReadAgo(h) : vd.w, kind = none || old ? 'na' : vd.k;
    setText(B.cap, !near ? 'Inside, ' + clockOf(ms) + (v.fc ? ', estimate' : '') : none ? 'Inside, no reading' : old ? 'Inside, ' + readAgo(h) : 'Inside now');
    setText(B.n, none ? '–' : Math.round(v.temp) + '°F');
    B.n.classList.toggle('old', none || old || !!v.fc);
    B.chip.className = 'sv-vchip ' + kind;
    setText(B.chipT, word);
    B.chip.hidden = !word;
    const said = (dial, text, cls, under) => {
      setText(dial.v, text);
      dial.v.className = 'svg-v ' + cls;
      setText(dial.s, under);
    };
    said(B.gT, word, kind, set === null ? '' : 'set to ' + Math.round(set) + '°');
    for (const dial of [B.gT, B.gH]) dial.d.classList.toggle('old', old || none);
    const rh = hum ? v.rh : null, air = rh == null ? '' : rh > DAMP ? 'Damp' : rh < 35 ? 'Dry air' : 'Fine', noSensor = h.now && !hum;
    B.gH.g.set({ v: rh, lo: 0, hi: 100, zone: hum ? [0, DAMP] : null, zc: COLD, kc: COLDD, big: rh == null ? '–' : Math.round(rh) + '%', label: rh == null ? (noSensor ? 'No humidity sensor' : 'Humidity, no reading') : 'Humidity ' + Math.round(rh) + ' percent, damp over ' + DAMP });
    said(B.gH, noSensor ? 'No sensor' : rh == null ? (v.fc ? 'Not estimated' : 'No reading') : old ? ReadAgo(h) : air, rh == null || old ? 'na' : { Fine: 'in', Damp: 'cold', 'Dry air': 'warm' }[air], noSensor ? 'none in this house' : 'damp over ' + DAMP + '%');
    const read = near ? outNow() : null, isRead = !!read && !read.fc, o = read ? read.v : outAt(ms), frost = o !== null && o <= 32, lo = Math.min(0, o === null ? 0 : Math.floor(o / 10) * 10);
    B.gO.g.set({ v: o, lo, hi: 90, zone: [lo, 32], zc: COLD, kc: near && !isRead ? MUTED : frost ? COLDD : INK, big: o === null ? '–' : Math.round(o) + '°', label: o === null ? 'Outside, no reading' : 'Outside ' + Math.round(o) + ' degrees, frost under 32' });
    const calc = near && o !== null && !isRead;
    said(B.gO, o === null ? 'No reading' : calc ? 'Forecast, not read' : frost ? 'Frost' : 'No frost', o === null || calc ? 'na' : frost ? 'cold' : 'in', !near && ms > Date.now() ? 'forecast for this hour' : isRead && read.tag ? 'read ' + read.tag : '');
    B.gO.d.classList.toggle('old', calc);
    const e = eqNow(h, ms), other = near && !e.unk ? otherHeat(h) : null;
    setText(B.tcap, e.unk ? 'No reading from this house, so its equipment is not known.' : e.stale ? 'Equipment ' + e.asOf + ', the last reading. It may have changed since.' : e.past ? 'Equipment as read during this hour.' : e.est ? 'The heat is an estimate for this hour. Vents and fans are not estimated.' : '');
    B.tcap.hidden = !B.tcap.textContent;
    B.tiles.classList.toggle('dim', e.stale || e.est);
    const key = JSON.stringify([e, other]);
    if (B.tilesKey === key) return;
    B.tilesKey = key;
    clr(B.tiles);
    const tile = (name, ic, state, tone) => {
      const d = B.tiles.appendChild(el('div', 'sv-eq' + (tone ? ' on ' + tone : ''))), x = el('div');
      d.appendChild(el('span', 'sv-eqi')).appendChild(ico(ic, 22));
      d.appendChild(x);
      x.append(el('small', null, name), el('b', null, state));
    };
    if (e.unk) return;
    tile(other ? 'Heat, on the controller' : 'Heat', 'flame', (e.heat ? 'On' : 'Off') + (e.est ? ', estimate' : ''), e.heat ? 'heat' : '');
    if (other) tile(other.name, 'flame', other.says, '');
    if (e.vent !== null) tile('Vents', 'vent', e.vent > 0 ? e.vent + '% asked' : 'Closed', e.vent > 0 ? 'air' : '');
    if (!e.est) tile('Fans', 'fan', e.fans === null ? 'Not known' : e.fans ? 'On' : 'Off', e.fans ? 'air' : '');
    if (near) tile('Alarm', 'bell', e.alarm || (e.stale || e.alarmUnk ? 'Not known' : 'None'), e.alarm ? 'bad' : '');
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
    T.glide = { from: T.off, to: target, t0: performance.now(), d: clamp(500 + Math.abs(T.off - target) * 12, 500, 1100) };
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
    R.classList.toggle('scrub', !atNow());
  }
  function renderDate() {
    const ms = sceneMs(), o = outAt(ms), at = new Date(Math.round(ms / 9e5) * 9e5), big = clr($('#dateBig'));
    big.append(atNow() ? 'Now · ' + hourText(new Date()) : dayLabel(at.getTime()) + ' ' + hourText(at));
    if (!atNow()) big.appendChild(el('span', 'tag', T.off > 0 ? 'forecast' : 'measured'));
    const age = outAge(ms), out = o === null ? '' : ' · ' + Math.round(o) + '°F outside' + (age ? ' (read' + age + ')' : T.off > 0.05 ? ', forecast' : '');
    setText($('#dateSub'), new Date(ms).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' }) + out);
    drawSun();
    $('#nowBtn').disabled = atNow() && !T.glide;
    $('#time').classList.toggle('at-now', atNow() && !T.glide);
  }
  function drawSun() {
    const s = clr($('#sun')),
      ms = sceneMs(),
      p = sun(ms);
    s.setAttribute('viewBox', '0 0 30 30');
    sv('path', { d: 'M3,21A12,12 0 0 1 27,21', fill: 'none', stroke: 'var(--line)', 'stroke-width': 1.5, 'stroke-linecap': 'round' }, s);
    sv('line', { x1: 1, x2: 29, y1: 21, y2: 21, stroke: 'rgb(19 36 28 / 0.3)', 'stroke-width': 1, 'stroke-linecap': 'round' }, s);
    const a = clamp((p.az - 90) / 180, 0, 1) * Math.PI,
      up = p.alt > -0.8;
    const cx = 15 - 12 * Math.cos(a),
      cy = 21 - 12 * Math.sin(a) * (up ? 1 : -0.35);
    if (up) sv('circle', { cx: P1(cx), cy: P1(cy), r: 3.5, fill: 'var(--heat)' }, s);
    else sv('circle', { cx: 15, cy: 26, r: 2.5, fill: 'none', stroke: 'var(--ink-2)', 'stroke-width': 1.2 }, s);
    s.setAttribute('aria-label', up ? 'The sun is up' : 'The sun is down');
  }
  /* the dots under the picture */
  function renderFocusNav() {
    const hs = sortedHouses(),
      dots = $('#flowDots');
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

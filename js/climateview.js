/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The Climate page: the greenhouses as they stand, read through the farm's sync service (#505): all of them side by side, and what opens from there.
 * A house opened is a page of its own (js/housepage.js).
 * It asks the service five things (/houses/status, /now, /hours, /night, /weather), and a sixth, /settings, where the service says it takes
 * changes; until then what a controller is set to comes with its reading (/now, `set`) and is only shown; it writes nothing to the plan. What changes a house is in js/climateset.js (the set points, one-press sends, and two-press Autopilot suggestions) and
 * js/climateboard.js (Autopilot on the main page and each open house's controls); what stands in a house is set up on js/climatesetup.js. What it shows comes from js/houses.js (the rules) and js/climatekit.js (the hour the page stands at).
 * It asks every 5 minutes while the page is on screen and not at all when it is hidden, behind another tab, or switched off.
 * It stands on the planner's own parts and scale (DESIGN.md); what is its own is under "Climate" in css/app.css.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, Service = root.LRFService, H = root.LRFHouses, K = root.LRFClimateKit, C = root.LRFClimateCharts, SAY = root.LRFClimateSay;
  const { WX, HOUR, P1, RM, ago, clamp, clockOf, clr, dayLabel, dayStats, el, hasHum, headline, heatTonight, hourText, lastDay, lerp,
    money, num, outAge, outAt, readingAgeMin, setText, shortName, sortedHouses, sun, sv,
    valuesAt, viewName, whenWords, wxFlags, wxIsNight, wxSunTimes } = K;
  const { DAMP, ReadAgo, chipRow, drawNight, drawSpark, ico, nearNow, oldRead, outNow, verdict } = C;
  const WHAT = 'the greenhouses', EVERY = 5 * 60000, STATUS_EVERY = 15 * 60000, WEATHER_EVERY = 30 * 60000;

  // ── the switch, and where the page stands ──
  // Climate is a part of the planner switched for the farm, in the plan (js/features.js): off, its tab is not drawn, nothing is built
  // and nothing is asked of the service.
  const on = () => App.feature('climate');
  const shown = () => App.state.ready && App.state.view === 'climate' && on();
  const beside = () => App.state.ready && App.state.view === 'sow' && on();   // Today shows the houses in a card
  /* another page that rests on the houses' days and the forecast while it is open, as Water's week does */
  let borrower = null;      // { open(): is it on screen, read(): there is something new }
  const lent = () => !!(App.state.ready && on() && borrower?.open());
  let once = 0;             // look-ups that wait for one reading of everything and draw nothing (readNow)
  const drawing = () => shown() || lent();
  const whole = () => drawing() || once > 0;   // the days are read, not only what a card stands on
  const watched = () => (whole() || beside()) && !document.hidden;
  const phone = () => document.body.classList.contains('phone');
  let R = null;             // the page's own root element, null until it is first opened
  const $ = selector => R.querySelector(selector);

  // ── what was read ──
  const blank = () => ({ status: null, statusAt: 0, now: null, hours: {}, hoursAt: {}, night: {}, backup: {}, backupAt: {}, settings: {}, weather: null, weatherAt: 0, error: null, at: 0, lookedAt: 0 });
  let live = blank(), asked = 0, busy = false, signIn = '', timer = 0, tick = 0;
  /** What the plan has of the houses' equipment (#1046). */
  const saved = () => (App.state.plan.lrfNext || {}).houses;
  /** The houses the controller has, each as its record stands: the start with what the plan has over it. */
  function records() {
    if (!live.status || live.status.configured !== true) return null;
    return root.LRFHouseControls.records(root.LRFHousesData.filter(r => !r.offController), saved());
  }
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
  /** After a change has gone out. With the window hidden it waits, and is then the first thing done. */
  function rereadAfter() {
    live.at = 0;
    load(true);
  }

  /** What Today's card stands on, and no more: each house's settings, for where its heat and its vents start, and the forecast. */
  async function readLook(gen) {
    const now = Date.now(), jobs = [];
    const part = (path, take) => jobs.push(get(path).then(answer => { if (gen === asked) take(answer); }, () => null));
    if (live.status.changes === true) for (const id of Object.keys(live.now)) part(`/houses/settings?house=${encodeURIComponent(id)}`, answer => { live.settings[id] = { ...answer, askedAt: now }; });
    if (now - live.weatherAt > WEATHER_EVERY) part('/houses/weather', answer => { live.weather = answer; live.weatherAt = now; });
    await Promise.all(jobs);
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
      if (live.status.changes === true) part(`/houses/settings?house=${encodeURIComponent(id)}`, answer => { live.settings[id] = { ...answer, askedAt: now }; });
      const night = live.night[id];
      if (!night || night.date !== today || night.complete === false) part(`/houses/night${q}${today}`, answer => { live.night[id] = answer; });
      /* #1133: the backup's finished days, asked only of a service that counts them, which its reading of the house says */
      const asked = live.backupAt[id];
      if (live.now[id].backup && (!asked || asked.date !== today || now - asked.at > STATUS_EVERY)) {
        part(`/houses/season${q.slice(0, -6)}&from=${days[0]}&to=${today}`, answer => {
          live.backup[id] = Object.fromEntries((answer.days || []).map(d => [d.date, (d.reference || []).find(r => r.source === 'backup-day-v1')?.metrics]).filter(x => x[1]));
          live.backupAt[id] = { date: today, at: now };
        });
      }
    }
    if (now - live.weatherAt > WEATHER_EVERY) part('/houses/weather', answer => { live.weather = answer; live.weatherAt = now; });
    await Promise.all(jobs);
  }
  let under = null;         // the reading under way, for who waits for it
  /** Read the houses, at most every 5 minutes unless asked to (the "Read" pill); and again in 5 minutes while the page is watched. */
  const load = force => (under = readAll(force));
  async function readAll(force) {
    clearTimeout(timer);
    if (!watched()) return;
    const key = Service.signIn();
    if (key !== signIn) {
      signIn = key;
      live = blank();
      if (SEASON) SEASON.forget();
      if (WEEK) WEEK.forget();
      asked += 1;
      busy = false;
    }
    if (!key) {
      render();
      return;
    }
    const full = whole(), last = full ? live.at : live.lookedAt, wait = last + EVERY - Date.now();
    if (busy && !force) return under;   // one asked for outright begins anew: the one under way may have been answered before a change that has just gone out
    if (!force && last && wait > 0) {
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
        await (full ? readDays(gen) : readLook(gen));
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
        live.lookedAt = Date.now();
        if (full) live.at = live.lookedAt;
      }
    }
    render();
    if (lent()) borrower.read();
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
    <div class="np np-cl-top" id="clTop" hidden></div>
    <header class="cl-head" id="clHead">
      <div class="cl-title"><h2>Climate</h2><span id="clHelp"></span><div class="seg" id="clViews" role="group" aria-label="Open a greenhouse"></div><div class="seg" id="clPages" role="group" aria-label="What to show"><button type="button" data-page="now" data-hook="climate-page-now">Now</button><button type="button" data-page="season" data-hook="climate-page-season">Season</button><button type="button" data-page="setup" data-hook="climate-page-setup">Setup</button></div></div>
      <button type="button" class="btn quiet cl-read" id="clRead" data-hook="climate-read" title="When the greenhouses were last read. Press to look again."><i class="cl-dot" id="clReadDot"></i><span id="clReadT" role="status"></span></button>
    </header>
    <div class="cl-desk" id="clDesk">
      <div class="card cl-note" id="clNote" role="status" data-hook="climate-note" hidden><span id="clNoteT"></span><button type="button" class="btn" id="clNoteB" hidden></button></div>
      <div class="cs" id="clSeason" aria-label="Last season, and the next" hidden></div>
      <div class="cs cset" id="clSetup" aria-label="What each greenhouse has" hidden></div>
      <div class="cl-all" id="clAll" hidden>
        <section class="card cl-brief" id="clBrief" aria-label="What matters most now" data-hook="climate-headline"></section>
        <div class="card cl-figs" id="clFigs" role="group" aria-label="The farm’s figures"></div>
        <div class="cl-slot" id="clSlot">
          <div class="scene" id="clScene" role="group" aria-label="The greenhouses, drawn at the hour the page stands at">
            <div class="labs" id="clLabs"></div>
            <p class="scene-cap" id="clCap"></p>
            <nav class="flow-nav prev">${arrow('clPrev', 'back', 'Previous house')}</nav><nav class="flow-nav next">${arrow('clNext', 'on', 'Next house')}</nav>
          </div>
        </div>
        <div class="cl-aside" id="clAside">
          <section class="card cl-panel" id="clNeed" aria-labelledby="clNeedH">
            <header class="cl-panel-h"><h3 id="clNeedH">Needs you</h3><b class="cl-count" id="clNeedN"></b></header>
            <div id="clNeeds"></div>
          </section>
          <section class="card cl-panel cl-night" id="clNight" aria-labelledby="clNightH">
            <header class="cl-panel-h"><h3 id="clNightH">Lowest tonight</h3><small>estimated</small></header>
            <div class="cl-lows" id="clNights"></div>
          </section>
        </div>
        <section class="card cl-autopilot" id="clPilot" aria-label="Autopilot" data-hook="climate-autopilot" hidden></section>
        <section class="cl-cards" id="clCards" aria-label="The greenhouses"></section>
      </div>
    </div>
    <section class="card cl-set-act cl-ask" id="clAsk" aria-label="Changed and not sent" hidden></section>
    <footer class="card cl-time" id="clTime" aria-label="The hour the page stands at" hidden>
      <div class="cl-when">
        <svg class="cl-sun" id="clSun" role="img"></svg>
        <div class="cl-date"><b id="clBig"></b><span id="clSub"></span><span id="clSky"></span><span id="clSky2"></span></div>
        <div class="cl-steps">${arrow('clEarlier', 'back', 'An hour earlier')}<button type="button" class="icon-btn" id="clPlay" aria-label="Play the next 24 hours" title="Play the next 24 hours"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3.2v9.6L12.5 8z"/></svg></button>${arrow('clLater', 'on', 'An hour later')}
        <button type="button" class="btn small" id="clNow">Back to now</button></div>
      </div>
      <div class="cl-hours" id="clHours" role="group" aria-label="Weather every three hours. Choose an hour to see the greenhouses at that hour." hidden></div>
    </footer>`;
  const HELP = [
    ['The picture', 'The greenhouses at the time shown at the foot of the page. Press one to open it, and press it again to see inside.'],
    ['Set point', 'The controller’s heat keeps the house from falling below this temperature. A backup heater, or the boiler’s own thermostat, can keep it warmer.'],
    ['Switches', 'Auto: the controller starts and stops it by temperature. Off stays off until you turn it back on. Open a house to reach its switches and set point.'],
    ['Close up the house', 'For wind: vents, louvers and fans off in one press, and a drying cycle with them. The heat is not touched. It stays closed until you open it up again.'],
    ['Autopilot', 'Suggest: what the rules would set, for you to use or leave. Autopilot: the set points follow the light by themselves, inside limits; everything else still asks you.'],
    ['Choose switches', 'Puts the ones you do not use out of sight. A hidden one still works, and shows itself while it runs or if something is wrong.'],
    ['Setup', 'What each house has: heat, air, doors, cloth and size. Change it there. The controls follow it.'],
    ['Lock settings', 'Blocks every change sent from here to that house. The house keeps running on the settings it has.'],
    ['Dew point', 'Water condenses on anything at or below this temperature: leaves, fruit, the covering. The closer the air is to it, the wetter the house. Over 85% humidity is marked in blue.'],
    ['The headline', 'What matters most now and what to do, by a fixed order: a house in trouble, wind, the night, the day. The × puts it away until something else matters more, or until tomorrow; a short line of it stays beside the figures.'],
    ['Lowest tonight', 'Each bar stands on the lowest temperature outside and reaches the lowest inside: what the house keeps over the cold. Orange-yellow: a heater has to hold it there. Estimated from the forecast, the set points and the heaters, not yet checked against the houses’ own readings.'],
    ['The last 24 hours', 'In each house’s card. The thick line is the air inside, the thin one outside, the steps are the set point. One scale for all the houses. A blue square under it is an hour over 85% humidity.'],
    ['The hours', 'Press one to move the whole page to that hour, up to a day back and two days ahead. The play button runs through the next 24.']
  ];
  function build() {
    R = el('div', 'cl np-climate');
    R.innerHTML = FRAME;
    document.getElementById('climateView').append(R);
    $('#clHelp').replaceWith(UI.help('The greenhouses as their controllers were last read, every 15 minutes. Times ahead of now are estimated from the forecast.', null, HELP, { label: 'What this page shows' }));
    $('#clPrev').addEventListener('click', () => stepFocus(-1));
    $('#clNext').addEventListener('click', () => stepFocus(1));
    $('#clRead').addEventListener('click', () => load(true));
    $('#clNoteB').addEventListener('click', () => (note() && note().act === 'signin' ? root.LRFBackupUI.openSync() : load(true)));
    WEATHER = root.LRFClimateWeather.start({ $, FOCUS, T, setOff, sceneMs, observe });
    SET = root.LRFClimateSet.start({
      status: () => live.status,
      ask: (path, more) => Service.ask(path, { ...more, what: WHAT }),
      reload: rereadAfter,
      words: (h, key, was, is) => BOARD.words(h, key, was, is),
      alsoShut: h => BOARD.alsoShut(h),
      caution: h => BOARD.caution(h),
      piloted: h => BOARD.piloted(h)
    });
    SEASON = root.LRFClimateSeason.start({
      host: $('#clSeason'),
      ask: get,
      App,
      names: () => Object.fromEntries(records().map(h => [h.id, viewName(h)])),
      tomatoes: day => records().filter(h => growsTomatoes(viewName(h), day)).map(h => h.id),
      today: () => H.dates(Date.now()).at(-1),
      stamp,
      onShow() {
        HOUSE.close(true);
        render();
      }
    });
    WEEK = root.LRFClimateWeek ? root.LRFClimateWeek.start({ ask: get, weather: () => K.W, weatherRows: () => K.WX.long, weatherAt: () => live.weatherAt, saved }) : null;
    SETUP = root.LRFClimateSetup.start({
      host: $('#clSetup'),
      App,
      saved,
      write,
      stamp,
      mail: key => (live.status || {})[key],
      async setMail(key, to) {
        const from = live;
        const now = await Service.ask('/houses/approve', { body: { id: key, confirm: to }, what: WHAT });
        if (from.status) from.status[key] = now[key];
      },
      names: () => Object.fromEntries(sortedHouses().map(h => [h.id, viewName(h)])),
      onShow() {
        HOUSE.close(true);
        render();
      }
    });
    for (const b of $('#clPages').children) b.addEventListener('click', () => turnPage(b.dataset.page));
    HAND = root.LRFClimateHand.start({
      App,
      saved,
      write,
      record: id => (records() || []).find(r => r.id === id),
      name: id => (houseOf(id) ? viewName(houseOf(id)) : id),
      wind: windAhead,
      low: () => lowTonight(Date.now(), true),
      high: highToday,
      // for one time: that day's high, the low of the night ahead of it and the strongest gust of its next day, by the page's own rules
      ahead: ms => ({ high: highToday(ms), low: (lowTonight(ms, true) || {}).v, gust: (windAhead(ms) || {}).gust }),
      // the house as read, and the outside as read or forecast for this hour; null for what is not known
      live: id => {
        const h = houseOf(id), n = (h && h.now) || {}, fresh = !!h && !!h.now && !oldRead(h);
        return { inF: fresh ? n.tempF : null, inRh: fresh ? n.rh : null, setF: fresh ? n.setF : null, heatOn: fresh && !!n.heatOn, night: wxIsNight(Date.now()) };
      },
      outside: () => {
        const read = outNow(), now = Date.now(), r = WX.rows.filter(x => Math.abs(x.ms - now) <= 45 * 60000).sort((a, b) => Math.abs(a.ms - now) - Math.abs(b.ms - now))[0] || {};
        return { tempF: read && !read.fc ? read.v : null, rh: r.rh ?? null, dewF: r.dewF ?? null, windMph: r.windMph ?? null, windDir: r.windDir ?? null };
      },
      ask: get,
      redraw: render
    });
    K.doorsAt = HAND.doorsAt;
    BOARD = root.LRFClimateBoard.start({
      set: SET,
      hand: HAND,
      pilot: $('#clPilot'),
      ask: $('#clAsk'),
      houseOf,
      houses: sortedHouses,
      focus: id => setFocus(id),
      opened: () => HOUSE.at(),
      reload: rereadAfter,
      open: openHouse,
      gear: h => h.gear,
      equipment(id, port, kind) {
        turnPage('setup', id, kind || (port ? (port[0] === 'h' ? (houseOf(id).gear.boiler ? 'boiler' : 'heater') : port[0] === 'c' ? 'louvers' : 'ridge') : ''));
      },
      wind: windAhead,
      hidden: id => HIDDEN.at(id),
      hide: (id, thing, yes) => HIDDEN.put(id, thing, yes),
      kept: id => LEFT.at(id),
      keep: (id, output, at) => {
        LEFT.put(id, output, at);
        setTimeout(render);   // what needs the grower may be one fewer
      }
    });
    $('#clEarlier').addEventListener('click', () => setOff(Math.round(T.off - 1), true));
    $('#clLater').addEventListener('click', () => setOff(Math.round(T.off + 1), true));
    $('#clNow').addEventListener('click', () => glideTo(0));
    $('#clPlay').addEventListener('click', play);
    $('#clPlay').hidden = RM.matches;
    HOUSE = root.LRFHousePage.start({
      host: document.getElementById('climateView'),
      SET,
      BOARD,
      HAND,
      WEEK,
      houses: () => (K.S ? sortedHouses() : []),
      houseOf: id => (K.S ? houseOf(id) : null),
      stands,
      needs: openOf,
      settle,
      weather: () => WEATHER.open(),
      tonight: tonightOf,
      gas: gasOf,
      read: () => load(true),
      season(id) {
        turnPage('season');
        seasonOf(id);
      },
      setup: (id, thing) => turnPage('setup', id, thing),
      opened(id) {
        R.hidden = true;
        setOff(0);
        if (houseOf(id)) setFocus(id);
      },
      closed(id, quiet) {
        R.hidden = false;
        drawAutopilot();
        render();
        if (!quiet && MN[id]) MN[id].name.focus({ preventScroll: true });
      }
    });
  }

  // ── drawing everything again: after a reading, and each minute while the page is watched (ages, "now") ──
  let WEATHER = null;       // the weather's tiles, bar and sheet, once the frame stands (js/climateweather.js)
  let SET = null;           // what is changed and not yet sent, and a house's set points in their block (js/climateset.js)
  let HOUSE = null;         // a house's own page (js/housepage.js)
  let BOARD = null;         // the panel of switches, and an open house's controls (js/climateboard.js)
  let SETUP = null;         // what each house has, set up and changed (js/climatesetup.js)
  let HAND = null;          // what is worked by hand: the doors and the cloth (js/climatehand.js)
  const paged = () => SEASON.isOn() || SETUP.isOn();   // a page of its own stands where the houses do
  /** Now, Season or Setup; for Setup, the house and the thing to open. */
  function turnPage(page, id, kind) {
    const from = id || HOUSE.at() || (SEASON.isOn() && SEASON.house() !== 'all' ? SEASON.house() : FOCUS.id);
    if (page !== 'setup') SETUP.show(false);
    if (page !== 'season') SEASON.show(false);
    if (page === 'setup') SETUP.show(true, from, kind);
    if (page === 'season') SEASON.show(true);
  }
  /* small notes by house, kept in this browser: the day to be reminded of an output left off, and the switches put away. What stands in a house
   * and what is joined to nothing were kept here too until the plan had a place for them: takeIn() moves them there. */
  const notes = key => {
    let mem = {};
    try {
      mem = JSON.parse(localStorage.getItem(key) || '{}') || {};
    } catch {
      mem = {};
    }
    return {
      at: id => mem[id] || {},
      all: () => mem,
      put(id, output, what) {
        mem = { ...mem, [id]: { ...mem[id], [output]: what } };
        try {
          localStorage.setItem(key, JSON.stringify(mem));
        } catch {
          /* a browser that keeps nothing: known until the page is closed */
        }
      },
      drop() {
        mem = {};
        try {
          localStorage.removeItem(key);
        } catch {
          /* kept: the plan holds it now, and what the plan holds is not written over */
        }
      }
    };
  };
  const OWNED = notes('lrf-next:climate-equipment'), FREED = notes('lrf-next:climate-free-outputs'), LEFT = notes('lrf-next:climate-left-off'), HIDDEN = notes('lrf-next:climate-hidden');
  const stamp = () => new Date().toISOString();
  /** The record written by the ordinary change path, so it can be undone and two devices see it. The map is never taken away, only emptied (js/merge.js). */
  const write = (houses, label) => App.commit(label, [{ kind: 'own', key: 'houses', before: saved() || {}, after: houses }], { unchecked: true });
  /** What this browser held of the houses goes into the plan, once. Its own copy goes only after the plan has been saved. */
  let took = false;
  function takeIn() {
    if (took || !records() || !App.state.ready || App.isSample() || App.windowState()) return;
    took = true;
    const owned = OWNED.all(), freed = FREED.all();
    if (!Object.keys(owned).length && !Object.keys(freed).length) return;
    const houses = root.LRFHouseControls.takeIn(root.LRFHousesData, saved(), owned, freed, stamp());
    if (houses && !write(houses, 'Greenhouse equipment moved into the plan')) return;
    App.kept().then(ok => {
      if (!ok) return;
      OWNED.drop();
      FREED.drop();
    });
  }
  let drawn;   // the plan's record the page was last drawn from
  let planned;   // the plan as the page last followed it
  /** The strongest gust of the next day, and the hour the wind has dropped for good after it; null with no forecast. */
  function windAhead(at) {
    const now = at ?? Date.now(), rows = ((at !== undefined && WX.long) || WX.rows).filter(r => r.ms >= now - HOUR && r.gustMph != null), day = rows.filter(r => r.ms < now + 24 * HOUR);
    if (!day.length) return null;
    const top = day.reduce((a, r) => (r.gustMph > a.gustMph ? r : a)), i = rows.findIndex((r, n) => r.ms > top.ms && rows.slice(n, n + 3).every(q => q.gustMph < 25));
    return { gust: Math.max(Math.round(top.gustMph), ...warned(now).filter(a => a.gust).map(a => a.gust)), at: top.ms, calm: i < 0 ? 0 : rows[i].ms };   // one figure for one wind: the advisory's, where it is the stronger
  }
  /** The weather service's warnings that stand now or begin in the next day: { name, title, gust, from, to, item }. */
  const warned = (now = Date.now()) => weatherNeeds().filter(i => i.alert).map(i => ({ ...i.alert, title: i.title, item: i.id })).filter(a => a.from < now + 24 * HOUR && !(a.to && a.to <= now));
  let SEASON = null;        // last season's settings, moved (js/climateseason.js)
  let WEEK = null;          // a house's coming week (js/climateweek.js)
  let SCN = null;           // the scene, once there is a house to draw
  const MN = {}, LB = {};   // each house's card, and its label in the scene
  const houseOf = id => K.S.houses[id];
  /** A phone's head: the key that looks again is the line under the title, and stands in the page's own head everywhere else. */
  function drawTop() {
    const top = $('#clTop'), sides = phone() && root.LRFParts.phoneSides('climate'), now = phone() ? `phone ${!!sides}` : 'wide';
    if (top.dataset.for === now) return;
    top.dataset.for = now; top.hidden = !phone();
    const again = $('#clRead');
    if (!phone()) $('#clHead').append(again);
    top.replaceChildren(...(phone() ? [root.LRFParts.phoneHead('Climate', { note: again }), sides].filter(Boolean) : []));
  }
  function render() {
    if (beside()) root.LRFToday.refresh();
    if (!shown()) return;
    if (!R) build();
    const said = note(), any = !!live.now && live.status && live.status.configured === true;
    drawTop();
    $('#clViews').hidden = $('#clPages').hidden = !any;
    if (!any) {
      SEASON.show(false);
      SETUP.show(false);
    }
    $('#clNote').hidden = !said;
    if (said) {
      setText($('#clNoteT'), said.text);
      $('#clNoteB').hidden = !said.act;
      setText($('#clNoteB'), said.act === 'signin' ? 'Cloud sync…' : 'Try again');
    }
    for (const id of ['#clAll', '#clTime']) $(id).hidden = !any || paged();
    for (const b of $('#clPages').children) b.setAttribute('aria-pressed', String(b.dataset.page === (SETUP.isOn() ? 'setup' : SEASON.isOn() ? 'season' : 'now')));
    $('#clRead').hidden = !any;
    if (!any) {
      HOUSE.close(true);
      clr($('#clViews'));
      return;
    }
    drawn = saved();
    const shaped = H.shape(records(), live, Date.now());
    K.set(shaped, live.weather);
    const hs = sortedHouses();
    for (const h of hs) {
      const w = live.now[h.id], s = live.settings[h.id];
      const kept = !SET.offered() && w && root.LRFHouseControls.whole(w.set) ? { set: w.set, can: [], runs: {}, kept: {}, at: w.readAt } : null;   // as it stood at the reading: to look at, not to change
      h.settings = !h.now ? null : s && root.LRFHouseControls.whole(s.set) ? s : kept;
      const rAt = w ? Date.parse(w.readAt) : NaN;
      const readAt = Number.isFinite(rAt) ? rAt : Date.parse(w && w.at);
      if (h.settings === s && s.prog1 && Number.isFinite(s.askedAt) && !(s.askedAt < readAt)) h.controller = H.programme(s.prog1) || h.controller;   // asked of the controller since this reading; older settings never overwrite a newer reading
      h.crop = (s && s.crop) || null;   // { key, name, sun, sky }: what grows there and the light ahead. The farm model gives it once it is joined (js/farmcore.js)
      // under the shade cloth the crop gets less of that light, on a day it is on (#1118)
      const cut = h.crop ? root.LRFCore.clothCut(h.id, saved(), H.dateKey(Date.now())) : 0;
      if (cut) h.crop = { ...h.crop, sun: root.LRFClimate.underCloth(h.crop.sun, cut) };
      h.outputs = w ? { h1: !!w.heat1, h2: !!w.heat2, ...Object.fromEntries((w.cool || []).map((on, i) => ['c' + (i + 1), !!on])) } : {};
      SET.read(h);
      h.backup = backupOf(h);
      h.backupCounted = !!h.backup;
    }
    for (const id of Object.keys(MN)) {
      if (houseOf(id)) continue;
      if (HOUSE.at() === id) HOUSE.close(true);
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
    NEEDS.list = weatherNeeds().concat(H.needs(K.S.houses, live.status.notices, Date.now()), offNeeds());
    fillRead();
    fillViews();
    fillBrief();
    fillNeeds();
    fillFigs();
    fillNight();
    placeCards();
    for (const h of hs) {
      fillCard(MN[h.id], h);
      HAND.lines(h.id, MN[h.id].card, () => openHouse(h.id));
      fillLabel(LB[h.id], h);
    }
    WEATHER.bar();
    if (!SCN) {
      SCN = root.LRFClimateScene.start({ host: $('#clScene'), slot: $('#clSlot'), cap: $('#clCap'), LB, MN, FOCUS, kick, setFocus, openHouse, closeHouse: () => HOUSE.close() });
      placeCards();
    } else SCN.sync();
    HOUSE.draw();
    drawAutopilot();
    SETUP.draw();
    dirty = true;
    kick();
    setTimeout(takeIn);   // not in the middle of a drawing: a change redraws the page
  }
  /* #1133: what the backup heater of a house burned, estimated, each day of the last week; null where the service counts none or the
   * house has no backup on a thermostat of its own. The rules are js/farmcore.js's; a past day goes by what the thermostat was set to then. */
  function backupOf(h) {
    const F = root.LRFCore, gear = (h.gear || {}).backup, mine = (live.now[h.id] || {}).backup, rate = F.backupRate(gear, h.gas);
    const dates = H.dates(Date.now()), today = dates[dates.length - 1];
    if (!mine || !rate || F.backupSetting(gear, today) === null) return null;
    const days = {}, week = [];
    let per = null;
    for (const date of dates) {
      const rec = (live.backup[h.id] || {})[date] || (mine.days || {})[date];
      if (!rec) continue;
      const night = ((live.hours[h.id] || {})[date] || []).filter(p => (p.hour >= 20 || p.hour < 5) && typeof p.outF === 'number');
      const setting = F.backupSetting(gear, date);
      days[date] = F.backupDay(rec, setting, night.length ? night.reduce((a, p) => a + p.outF, 0) / night.length : null, date < today ? date : null);
      week.push({ rec, setting });
      per = rec.lossPerF;
    }
    const unknown = dates.filter(date => !days[date] || days[date].kind === 'cant');   // days with no count: they may have burned gas, so they are never read as none
    return { rate, days, unknown, per, setting: F.backupSetting(gear, today), lighting: F.backupLighting(week), yesterday: days[dates[dates.length - 2]] || null };
  }
  /** Burner hours of the backup in the words of the card: dollars where the price is known, else hours. */
  const backupCost = (b, hours) => (b.rate.dollars === null ? num(hours, 1) + ' h' : hours * b.rate.dollars < 0.5 ? 'under $1' : money(hours * b.rate.dollars));
  function backupAbout(b, hours) {
    const say = backupCost(b, hours);
    return say.startsWith('under') ? say : 'about ' + say;
  }
  function backupSays(b) {
    const v = b.yesterday;
    if (!v) return 'No estimate for the backup heater yesterday.';
    if (v.kind === 'cant') return v.gaps ? 'Yesterday: too little was read to count the backup heater.' : v.unread ? 'Yesterday: Heat 1 was not read, so the backup heater can’t be counted.' : 'Yesterday: another heater is running and can’t be counted.';
    if (v.kind === 'none') return 'Backup heater, estimated: it did not light yesterday.';
    let cost = v.kind === 'about' ? backupAbout(b, v.hours) : '';
    if (v.kind === 'range') {
      const low = backupCost(b, v.low), high = backupCost(b, v.high);
      cost = low === high ? backupAbout(b, v.high) : low.startsWith('under') || /^\$?0( h)?$/.test(low) ? 'up to about ' + high : low + ' to ' + high;
    }
    return `Backup heater, estimated: ${cost}${v.lit ? `, lit ${v.lit === 1 ? 'once' : v.lit + ' times'}` : ''} yesterday.`;
  }
  const drawAutopilot = () => {
    if (houseOf(FOCUS.id)) BOARD.autopilot(houseOf(FOCUS.id));
  };
  const stateOf = h => H.state(h, Date.now());
  function fillRead() {
    const ages = sortedHouses().map(readingAgeMin).filter(a => a !== null), age = ages.length ? Math.min(...ages) : null;
    const quiet = age === null || age > H.SILENT;
    $('#clReadDot').className = 'cl-dot ' + (quiet ? 'silent' : age > H.OLD ? 'watch' : 'ok');
    setText($('#clReadT'), quiet ? 'No signal' : 'Updated ' + ago(age));
  }
  function setupOf(id) {
    SETUP.turn(id);
    fillViews();
  }
  function seasonOf(id) {
    SEASON.turn(id);
    fillViews();
  }
  /** Whether a house, by its name in the plan, holds tomatoes on a day. */
  function growsTomatoes(name, day) {
    const eng = App.state.engine, plain = s => String(s).toLowerCase().replace('production ', '').trim();
    const garden = (App.state.plan.gardens || []).find(g => plain(g.name) === plain(name));
    return !!garden && root.LRFCore.units(eng, garden.id, day).climate.occupants.some(o => o.crop === 'tomato');
  }
  /** The switch of houses: all of them, or the one that is open. One that needs something says so with a dot. */
  function fillViews() {
    const nav = $('#clViews'), setup = SETUP.isOn(), want = setup ? SETUP.houses() : ['all', ...sortedHouses().map(h => h.id)];
    if ([...nav.children].map(b => b.dataset.id).join() !== want.join()) {
      clr(nav);
      for (const id of want) {
        const b = nav.appendChild(el('button'));
        b.type = 'button';
        b.dataset.id = id;
        b.dataset.hook = 'climate-house';
        b.append(el('span'), el('i', 'cl-dot'));
        if (phone()) b.prepend(root.LRFParts.icon(id === 'all' ? 'allhouses' : /glass/i.test(setup ? SETUP.name(id) : viewName(houseOf(id))) ? 'glasshouse' : 'house'));
        b.addEventListener('click', () => (SETUP.isOn() ? setupOf(id) : SEASON.isOn() ? seasonOf(id) : id === 'all' ? HOUSE.close() : openHouse(id)));
      }
    }
    for (const b of nav.children) {
      const id = b.dataset.id, all = id === 'all', h = houseOf(id), word = b.querySelector('span'), dot = b.querySelector('i'), n = all || setup ? [] : openOf(h), name = all ? (phone() ? 'All' : 'All houses') : setup ? SETUP.name(id) : viewName(h);
      setText(word, name);
      dot.hidden = !n.length;
      dot.className = 'cl-dot ' + (n.some(i => i.level === 'alert') ? 'alert' : 'watch');
      b.setAttribute('aria-label', name + (n.length ? `, ${n.length === 1 ? 'one thing needs' : n.length + ' things need'} you` : ''));
      b.setAttribute('aria-pressed', String(setup ? SETUP.house() === id : SEASON.isOn() ? SEASON.house() === id : all ? !HOUSE.at() : HOUSE.at() === id));
    }
  }

  // ── what needs the grower: what failed and what is out of line, with the weather service's own warnings ──
  const NEEDS = { list: [], open: new Set(), doneOpen: false, key: 'lrf-next:climate-needs', mem: {} };
  const listed = names => names.join(', ').replace(/, ([^,]*)$/, ' and $1');
  /** What to check before a wind, by what the controllers last said of the vents. */
  function ventWords() {
    const hs = sortedHouses().filter(h => h.now && h.now.ventPct !== null && !oldRead(h)), open = hs.filter(h => h.now.ventPct > 0);
    if (!hs.length) return 'Check that the vents are shut and the doors are latched.';
    const left = hs.length < sortedHouses().length ? ' The other vents are not known.' : '';
    if (open.length) return `Vents are open in ${open.length > 1 && open.length === sortedHouses().length ? 'every house' : listed(open.map(viewName))}. ${SET.offered() ? (open.length > 1 ? 'Close each one up' : 'Close it up') : 'Shut them'}, and latch the doors.${left}`;
    return `The controllers have the vents shut${left ? ' in ' + listed(hs.map(viewName)) : ''}.${left} Check that the doors are latched.`;
  }
  function weatherNeeds() {
    if (!K.W) return [];
    const now = Date.now(), flags = wxFlags(K.W, WX.rows, now);
    const out = flags.filter(f => f.k === 'alert').map((f, i) => ({ id: 'wx-alert-' + i, level: 'alert', house: null, wx: true, alert: { name: f.name, gust: f.gust, from: f.a || now, to: f.b || null }, title: f.b && f.b < now + 24 * HOUR ? f.text.replace(' today', '').replace(/ \w+day$/, '') : f.text, text: [f.gust ? `Gusts to ${f.gust} mph.` : f.sub, ventWords()].filter(Boolean).join(' ') }));
    const frost = flags.find(f => f.k === 'frost' && f.a < now + 24 * HOUR);
    if (frost) out.push({ id: 'frost', level: 'watch', house: null, wx: true, title: frost.text, text: 'By the forecast for outside.' });
    return out;
  }
  /** What has been left off with nobody to be reminded, or past the day of the reminder: the controller never ends an Off. */
  function offNeeds() {
    return sortedHouses().filter(h => h.settings && !SET.look(h)).flatMap(h => BOARD.things(h).map(t => ({ t, s: BOARD.standing(h, t) })).filter(({ s }) => s.look === 'off' || s.look === 'stray').map(({ t, s }) => {
      if (s.look === 'stray') return { id: `stray-${h.id}-${t.id}`, level: 'alert', house: h.id, controls: true, title: `${t.name} did not switch off again`, text: 'The run ended, and the switching off after it did not go through. The controller has it in Auto, so it can come on by itself.' };
      return { id: `off-${h.id}-${t.id}`, level: 'watch', house: h.id, title: `${t.name} still switched off`, text: 'Off does not end by itself. Turn it back to Auto, or open it and pick a day to be reminded.' };
    }));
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
    name.append(el('i', 'cl-dot ' + item.level), (item.wx ? '' : (house ? shortName(house) : 'Farm') + ': ') + item.title);
    if (!done) m.appendChild(el('span', 'row-detail', item.text));
    m.disabled = done || (!item.wx && !house);
    m.addEventListener('click', () => (item.wx ? WEATHER.open() : openHouse(item.house, item.controls && 'controls')));
    if (done) return r;
    const x = r.appendChild(el('button', 'icon-btn', '×'));
    x.type = 'button';
    x.title = 'Hide until tomorrow';
    x.setAttribute('aria-label', 'Hide until tomorrow: ' + item.title);
    x.addEventListener('click', () => go('gone', 'gone'));
    return r;
  }
  function fillNeeds() {
    /* what the headline says is not said again here */
    const { open, done } = sorted(), led = BRIEF.said ? BRIEF.said.takes : [], rest = open.filter(i => !led.includes(i.id)), box = clr($('#clNeeds'));
    setText($('#clNeedH'), rest.length < open.length ? 'Also needs you' : 'Needs you');
    setText($('#clNeedN'), rest.length ? String(rest.length) : '');
    for (const item of rest) box.appendChild(needRow(item, false));
    $('#clNeedH').parentElement.hidden = !rest.length;
    $('#clNeed').hidden = !rest.length && !(done.length && NEEDS.doneOpen);   // what is ticked off has a line under the headline, and a card only once it is asked for
    if (!done.length) return;
    const fold = box.appendChild(el('details', 'cl-done'));
    fold.open = NEEDS.doneOpen;
    fold.addEventListener('toggle', () => { NEEDS.doneOpen = fold.open; });
    fold.appendChild(el('summary', null, 'Done today · ' + done.length));
    for (const item of done) fold.appendChild(needRow(item, true));
  }

  // ── tonight: how cold it gets, and where each house's heat will come from ──
  /** The lowest outside before the morning: one night for the whole farm, from sunset (or now; `whole`: always from sunset) to an hour
   * past sunrise. The rule is js/climatehand.js's nightLow(). */
  function lowTonight(now = Date.now(), whole = false) {
    const rise = [0, 24].map(h => wxSunTimes(now + h * HOUR).rise).find(t => t && t + HOUR > now);
    if (!rise) return null;
    const low = root.LRFClimateHand.nightLow(K.OUT, { now, set: wxSunTimes(rise - 24 * HOUR).set, rise, whole });
    if (!low) return null;
    return { v: Math.round(low.v), ms: low.ms, when: whenWords(low.ms).replace(/^tonight /, '') };
  }
  /** The warmest it is outside today, by what has been read and what is forecast; null where neither says. */
  function highToday(now = Date.now()) {
    const today = H.dateKey(now), pts = K.OUT.filter(p => H.dateKey(p.ms) === today);
    return pts.length ? Math.max(...pts.map(p => p.v)) : null;
  }
  /** The houses' nights side by side: how far each stays over the cold outside, and what holds it there. */
  function fillNight() {
    const low = lowTonight(), rows = sortedHouses().map(h => {
      const heat = h.now ? heatTonight(h) : null;
      return { name: viewName(h), v: heat ? heat.lowF : null, held: !!heat && !!heat.by, by: !h.now ? 'No reading' : heat ? nightBy(h, heat) : 'No forecast', from: heat && heat.by === 'controller' ? 'from ' + SAY.hour(heat.ms) : heat && heat.by && h.ownThermostatF === null ? 'from ' + heat.other.atF + '°' : '', press: () => openHouse(h.id) };
    });
    $('#clNight').hidden = !low;
    if (low) drawNight($('#clNights'), { v: low.v, at: SAY.hour(low.ms) }, rows);
  }
  const nightBy = (h, heat) => (heat.by === 'controller' ? 'Main heat' : !heat.by ? 'No heat needed' : h.ownThermostatF !== null ? 'Boiler' : 'Backup heater');

  // ── the head of the page: one sentence, and the farm's figures ──
  const BRIEF = { said: null, key: '', away: false, kept: 'lrf-next:climate-headline', mem: {} };
  /** The headlines put away today, by what they were about: one comes back when something else leads, and tomorrow. A short line of it stays with the figures. */
  function putAway() {
    try {
      BRIEF.mem = JSON.parse(localStorage.getItem(BRIEF.kept) || '{}') || {};
    } catch {
      /* a browser that keeps nothing: put away until the page is closed */
    }
    return BRIEF.mem.d === H.dateKey(Date.now()) && Array.isArray(BRIEF.mem.ids) ? BRIEF.mem.ids : [];
  }
  function dismiss(id, yes) {
    const ids = putAway().filter(x => x !== id);
    BRIEF.mem = { d: H.dateKey(Date.now()), ids: yes ? [...ids, id] : ids };
    try {
      localStorage.setItem(BRIEF.kept, JSON.stringify(BRIEF.mem));
    } catch {
      /* as above */
    }
    render();
    const next = $(yes ? '[data-at=climate-headline-back]' : '[data-at=climate-headline-away]');
    if (next) next.focus({ preventScroll: true });
  }
  const aboutOf = said => [said.key, ...said.takes].join(' ');
  /** What the sentence is made from (js/climatesay.js): the readings, the estimate of the night, the wind and the day. */
  function facts() {
    const now = Date.now(), { open } = sorted(), isOpen = id => open.some(i => i.id === id), low = lowTonight(), sunset = wxSunTimes(now).set, warn = warned().filter(a => isOpen(a.item)), gale = warn.filter(a => a.gust).sort((a, b) => b.gust - a.gust)[0];
    const ticked = warned().some(a => a.gust && !isOpen(a.item)), blow = WX.rows.filter(r => r.ms >= now - HOUR / 2 && r.ms < now + 24 * HOUR && r.gustMph >= SAY.GUST), ahead = windAhead(), light = WX.rows.filter(r => r.ms >= now - HOUR / 2 && r.ms <= sunset && r.tempF != null);
    const mean = list => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);
    return {
      now,
      sunset,
      houses: sortedHouses().map(h => {
        const n = h.now || {}, heat = h.now ? heatTonight(h) : null, today = (WX.fc[h.id] || []).filter(p => p.ms > now && p.ms <= sunset), top = today.length ? today.reduce((a, p) => (p.tempF > a.tempF ? p : a)) : null;
        return {
          id: h.id, name: viewName(h), tempF: n.tempF, setF: n.setF, heatOn: !!n.heatOn, ventPct: n.ventPct, fansOn: n.coolOn === true, ageMin: readingAgeMin(h), silent: H.isSilent(h, now), old: oldRead(h), under: h.now && n.setF !== null ? n.setF - n.tempF : 0, alarm: n.alarm || null, stopped: !!h.stopped,
          check: HAND.heater(h.id), sealed: !!h.settings && BOARD.sealed(h), peak: top && { v: top.tempF, ms: top.ms }, night: heat && { by: heat.by, ms: heat.ms, lowF: heat.lowF, boiler: h.ownThermostatF !== null }
        };
      }),
      wind: gale || (!ticked && blow.length && ahead ? { name: 'High wind', gust: ahead.gust, from: blow[0].ms, to: blow[blow.length - 1].ms + HOUR, item: '' } : null),
      warnings: warn.filter(a => a !== gale),
      strays: open.filter(i => i.id.startsWith('stray-')).map(i => ({ what: i.title.replace(/ did not.*$/, ''), house: viewName(houseOf(i.house)), item: i.id })),
      low: low && { v: low.v, ms: low.ms },
      day: light.length ? { highF: Math.max(...light.map(r => r.tempF)), skyPct: mean(light.map(r => r.skyPct).filter(v => v !== null)) } : null
    };
  }
  /** The headline: a sentence, what follows from it, and a tick where it is a thing to do that only the grower can say is done. */
  function fillBrief() {
    const said = (BRIEF.said = SAY.say(facts())), box = $('#clBrief'), { open, done } = sorted(), key = JSON.stringify([said, !!K.W, done.length, open.length, NEEDS.doneOpen]);
    BRIEF.away = putAway().includes(aboutOf(said));
    box.hidden = BRIEF.away;
    if (BRIEF.key === key) return;
    BRIEF.key = key;
    clr(box);
    box.className = 'card cl-brief ' + said.level;
    const item = open.find(i => i.id === said.item), tx = el('div');
    /* one place at the left for how it stands: a tick where it is the grower's to say it is done, else a dot */
    if (!item || !item.wx) box.appendChild(el('i', 'cl-dot ' + said.level));
    else {
      const c = box.appendChild(el('button', 'tick round'));
      c.type = 'button';
      c.setAttribute('aria-label', 'Done: ' + item.title);
      c.title = 'Done';
      tickMark(c, TICK);
      c.addEventListener('click', () => {
        box.classList.add('done');
        later(240, () => settle(item, 'done'));
      });
    }
    const whole = s => s.replace(/(\d) (mph|am|pm)\b/g, '$1\u00a0$2');   // a figure stays on one line with its unit
    box.appendChild(tx);
    tx.appendChild(el('p', 'cl-lede', whole(said.text))).setAttribute('role', 'status');
    const more = tx.appendChild(el('p', 'cl-lede-m'));
    if (said.more) more.append(whole(said.more) + ' ');
    const link = (word, hook, press) => {
      const b = more.appendChild(el('button', 'cl-link', word));
      b.type = 'button';
      b.dataset.hook = hook;
      b.addEventListener('click', press);
      more.append(' ');
      return b;
    };
    if (K.W) link('Full forecast', 'climate-weather', WEATHER.open);
    if (done.length && open.every(i => said.takes.includes(i.id))) link(`Done today: ${done.length}`, 'climate-done', () => {
      NEEDS.doneOpen = !NEEDS.doneOpen;
      render();
    }).setAttribute('aria-expanded', String(NEEDS.doneOpen));
    const x = box.appendChild(el('button', 'icon-btn', '×'));
    x.type = 'button';
    x.dataset.hook = 'climate-headline-away';
    x.dataset.at = 'climate-headline-away';
    x.title = 'Put the headline away';
    x.setAttribute('aria-label', 'Put the headline away. It comes back when something else matters more, or tomorrow.');
    x.addEventListener('click', () => dismiss(aboutOf(BRIEF.said), true));
  }
  /** The farm's figures, each in a place of its own: what it is, how much, and when or where. */
  function fillFigs() {
    const figs = clr($('#clFigs')), hs = sortedHouses(), out = outNow(), low = lowTonight(), wind = windAhead(), ran = hs.filter(h => dayStats(h, Date.now()).usd !== null), sum = ran.reduce((a, h) => a + dayStats(h, Date.now()).usd, 0);
    const fig = (icon, word, value, unit, note, cls) => {
      const d = figs.appendChild(el('div', 'cl-fig' + (cls ? ' ' + cls : ''))), v = el('b', null, value);
      v.appendChild(el('small', null, unit));
      const name = el('span', 'cl-fig-n');
      name.append(ico(icon, 15), word);
      d.append(name, v, el('span', 'cl-fig-w', note));
    };
    if (out) fig('sun', 'Outside', Math.round(out.v), '°F', out.fc ? 'forecast' : out.tag || 'now', out.v <= 32 ? 'frost' : '');
    if (low) fig('moon', 'Low tonight', low.v, '°F', 'about ' + SAY.hour(low.ms), low.v <= 32 ? 'frost' : '');
    if (wind) {
      const gale = warned().find(a => a.gust === wind.gust);
      fig('wind', 'Gusts', wind.gust, ' mph', gale && gale.from > Date.now() ? 'from ' + SAY.hour(gale.from) : gale && gale.to ? 'until ' + SAY.hour(gale.to) : 'about ' + SAY.hour(wind.at), wind.gust >= SAY.GUST ? 'warn' : '');
    }
    const gas = () => fig('flame', 'Gas today', money(sum), '', ran.length < hs.length ? SAY.named(ran.map(h => ({ name: viewName(h) }))) : 'main heat');
    if (ran.length) gas();
    else if (hs.some(h => h.gas && !h.gas.dollarsPerTherm)) fig('flame', 'Gas today', 'Not said', '', 'the fuel’s price is not known');
    /* with the headline put away the figures have the line to themselves, and hold the ways to the forecast and back */
    figs.classList.toggle('alone', BRIEF.away);
    if (!BRIEF.away) return;
    const ways = figs.appendChild(el('div', 'cl-fig-go'));
    if (BRIEF.said.short) ways.appendChild(el('span', 'cl-fig-s')).append(el('i', 'cl-dot ' + BRIEF.said.level), BRIEF.said.short);
    for (const [word, hook, press] of [...(K.W ? [['Full forecast', 'climate-weather', WEATHER.open]] : []), ['Show headline', 'climate-headline-back', () => dismiss(aboutOf(BRIEF.said), false)]]) {
      const b = ways.appendChild(el('button', 'cl-link', word));
      b.type = 'button';
      b.dataset.hook = hook;
      b.dataset.at = hook;
      b.addEventListener('click', press);
    }
  }

  // ── a house's card, and its label in the scene ──
  function buildCard(h) {
    const c = { id: h.id }, a = (c.card = el('article', 'card cl-card'));
    a.dataset.id = h.id;
    a.dataset.hook = 'climate-card';
    const top = a.appendChild(el('header', 'cl-card-h'));
    if (phone()) top.append(root.LRFParts.houseOf(viewName(h)));
    c.name = top.appendChild(el('button', 'cl-name'));
    c.name.type = 'button';
    const state = top.appendChild(el('span', 'cl-state'));
    c.dot = state.appendChild(el('i', 'cl-dot'));
    c.word = state.appendChild(el('span'));
    const row = a.appendChild(el('div', 'cl-card-row'));
    const big = row.appendChild(el('p', 'cl-card-t'));
    c.t = big.appendChild(el('b'));
    big.appendChild(el('span', null, 'inside'));
    const tx = row.appendChild(el('div', 'cl-card-tx'));
    c.v = tx.appendChild(el('b'));
    c.hl = tx.appendChild(el('span'));
    c.dew = tx.appendChild(el('span', 'cl-dew'));
    const air = a.appendChild(el('dl', 'cl-air')), fig = word => {
      const d = air.appendChild(el('div'));
      d.appendChild(el('dt', null, word));
      return d.appendChild(el('dd'));
    };
    c.rh = fig('Humidity');
    c.dp = fig('Dew point');
    c.dpBox = c.dp.parentElement;
    c.avg = fig('24-hour average');
    c.spark = a.appendChild(el('div', 'cl-spark'));
    c.ends = a.appendChild(el('div', 'cl-ends'));
    c.ends.append((c.damp = el('span', 'cl-damp')));
    c.chips = a.appendChild(el('div', 'cl-eqs'));
    a.addEventListener('click', () => openHouse(h.id));
    a.addEventListener('pointerenter', () => { if (SCN) SCN.hover(h.id, 'dom'); });
    a.addEventListener('pointerleave', () => { if (SCN) SCN.hover(null, 'dom'); });
    observe(c.spark, () => { if (houseOf(c.id)) drawSpark(c.spark, houseOf(c.id)); });
    return c;
  }
  function fillCard(c, h) {
    const st = stateOf(h);
    setText(c.name, phone() ? viewName(h) : h.name);
    c.name.setAttribute('aria-label', 'Open ' + h.name + ', ' + st.word);
    c.dot.className = 'cl-dot ' + st.level;
    setText(c.word, st.word);
    c.now = headline(h).text;
    const day = h.now ? lastDay(h, DAMP) : null;
    setText(c.avg, day ? Math.round(day.meanF) + '°' : '–');
    const some = !!day && !!day.hours;
    c.ends.hidden = !some;
    c.damp.classList.toggle('dry', some && !day.damp);
    setText(c.damp, !some ? '' : day.damp ? `Over 85% humidity for ${day.damp} of ${day.hours} hours` : 'Never over 85% humidity');
    drawSpark(c.spark, h);
  }
  const boldPair = (host, pairs) => {
    clr(host);
    pairs.forEach(([word, figure], i) => {
      host.append((i ? ' · ' : '') + word + ' ');
      host.appendChild(el('b', null, figure));
    });
  };
  /** How near the air is to dew: it forms on whatever is colder than the air by this much. Empty when that is more than 5°F. */
  function dewWords(v) {
    if (v.temp == null || v.dew == null) return '';
    const gap = Math.max(1, Math.ceil(v.temp - v.dew));
    return gap > 5 ? '' : `Air ${gap}° above dew point`;
  }
  function cardAt(c, h, ms) {
    const v = valuesAt(h, ms) || {}, near = nearNow(ms), old = near && oldRead(h), none = v.temp == null;
    const vd = verdict(h, v.temp, ms);
    setText(c.t, none ? '–' : Math.round(v.temp) + '°');
    setText(c.v, none ? 'No reading' : old ? ReadAgo(h) : near ? c.now : vd.w);
    c.card.classList.toggle('old', old || none);
    const day = dayStats(h, Date.now());
    if (!near) setText(c.hl, clockOf(ms) + (v.fc ? ', estimated' : ''));
    else if (day.min === null) setText(c.hl, '');
    else boldPair(c.hl, [['High', Math.round(day.max) + '°'], ['Low', Math.round(day.min) + '°']]);
    const blind = h.now && !hasHum(h);   // no sensor: there is no dew point to say either
    c.dpBox.hidden = blind;
    setText(c.rh, blind ? 'No sensor' : v.rh == null ? '–' : Math.round(v.rh) + '%');
    setText(c.dp, v.dew == null ? '–' : Math.round(v.dew) + '°');
    c.card.classList.toggle('damp', v.rh != null && v.rh > DAMP && !old);
    const dew = dewWords(v);
    c.dew.hidden = !dew || old;
    if (dew) clr(c.dew).append(ico('drop', 18), dew);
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
    lab.addEventListener('click', () => (FOCUS.id === h.id ? openHouse(h.id) : setFocus(h.id)));
    lab.addEventListener('pointerenter', () => { if (SCN) SCN.hover(h.id, 'dom'); });
    lab.addEventListener('pointerleave', () => { if (SCN) SCN.hover(null, 'dom'); });
    return L;
  }
  function fillLabel(L, h) {
    const st = stateOf(h);
    setText(L.nm, shortName(h));
    L.dot.className = 'cl-dot ' + st.level;
    setText(L.wd, st.word);
    L.st.hidden = st.level === 'ok';   // in order: the panel has its set point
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

  // ── one house, opened: its own page (js/housepage.js) ──
  /** page: 'controls' for the switches and what is set once a season; else the house as it stands. */
  function openHouse(id, page) {
    HOUSE.open(id, page);
  }
  /** A house's gas in words: { title, today, says }, the week's main heat and the backup's estimate. */
  function gasOf(h) {
    const days = H.dates(Date.now()).map(d => (K.S.days[h.id] || {})[d] || null), priced = !!(h.gas && h.gas.dollarsPerTherm), key = priced ? 'usd' : 'heaterHours', today = days[days.length - 1], b = h.backup;
    const read = days.filter(Boolean), dates = H.dates(Date.now()), blind = !!b && days.some((d, i) => d && b.unknown.includes(dates[i])), sum = read.reduce((x, d) => x + d[key], 0), say = v => (priced ? money(v) : num(v, 1) + ' h');
    const week = sum ? `${say(sum)}${read.length < days.length ? ` over the ${read.length === 1 ? 'one day' : read.length + ' days'} with readings.` : ' over 7 days.'}` : '';
    const about = b ? `Solid bar: main heater${priced ? ', at ' + h.gas.thermsPerHour + ' therms an hour' : ''}. Light part: backup, estimated.${blind ? ' Dashed: no count of the backup that day, so its gas is not known.' : ''} ${backupSays(b)}${b.lighting === null ? '' : ` The backup is lighting near ${b.lighting}°F. Is it still set at ${b.setting}?`}`
      : priced ? 'Main heater only, at ' + h.gas.thermsPerHour + ' therms an hour. The backup heater is not counted.' : h.gas ? 'Cost: Not said. The price of this heater’s fuel is not known.' : 'The controller’s heat only. Its gas use is not known, so there is no cost.';
    return { title: priced ? 'Gas' : 'Heater hours', today: !today ? 'none read today' : `${say(today[key])} ${oldRead(h) && h.now ? 'today, up to ' + hourText(new Date(h.now.at)) : 'today so far'}${b ? ', main heater' : ''}`, says: [b && week ? 'Main heater: ' + week : b && read.length ? 'The main heater did not run on the days with readings.' : week, about].filter(Boolean).join(' ') };
  }
  /** What tonight's open doors let out of a house, by the forecast; '' with none marked open. */
  function doorsTonight(h) {
    const doors = K.doorNight(h), rate = h.gas && h.gas.dollarsPerTherm;
    if (!doors) return '';
    if (doors.therms === null) return { one: 'One open door has no through-draft: what it costs tonight is not worked out.', size: 'The door’s size is not said, so what the doors cost tonight is not known.', wind: 'The wind is not known, so what the open doors cost tonight is not known.' }[doors.why];
    return doors.therms < 0.05 ? 'With the doors as marked, no more main heat is expected tonight.' : `With the doors as marked, about ${doors.therms.toFixed(1)} therms${rate ? ` (${money(doors.therms * rate)})` : ''} go out of them tonight, estimated.`;
  }
  /** The night ahead of a house: { low, says, warned }: the lowest outside, how low it gets inside and where its heat comes from, and the title of a warning that stands. */
  function tonightOf(h) {
    const heat = h.now ? heatTonight(h) : null, other = heat && heat.other, warning = NEEDS.list.find(i => i.id.startsWith('wx-alert'));
    const from = !heat ? '' : heat.by === 'controller' ? 'Heat expected from ' + whenWords(heat.ms).replace(/^around /, 'about ') + '.'
      : !other ? 'No heat expected.'
        : h.ownThermostatF !== null ? `The boiler’s own thermostat should keep the house at about ${other.atF}°F.`
          : `The backup heater will probably run. It starts at ${other.atF}°F, before the controller’s heat does.${backupNight(h)}`;
    return { low: lowTonight(), says: heat ? [`About ${Math.round(heat.lowF)}° at its lowest inside, estimated.`, from, doorsTonight(h)].filter(Boolean).join(' ') : '', warned: warning ? warning.title : '' };
  }
  /** Tonight's gas for the backup, estimated from the night's forecast; nothing without a count from the service or a forecast. */
  function backupNight(h) {
    const b = h.backup;
    if (!b) return '';
    const from = new Date();
    if (from.getHours() < 5) from.setDate(from.getDate() - 1);   // before dawn it is still last evening's night
    from.setHours(20, 0, 0, 0);
    const out = Array.from({ length: 9 }, (_, i) => outAt(from.getTime() + i * 3600000)).filter(x => x !== null);
    const hours = out.length ? root.LRFCore.backupTonight(b.setting, out.reduce((a, x) => a + x, 0) / out.length, b.per) : null;
    return hours === null ? '' : ` Its gas tonight, estimated: ${backupAbout(b, hours)}.`;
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
  /** The next 24 hours in 16 seconds: dusk, the night, the heaters, the morning. Pressed again, or any hour chosen, it stops. */
  function play() {
    if (T.glide && T.glide.play) {
      T.glide = null;
      armIdle();
    } else T.glide = { from: atNow() || T.off > 23 ? 0 : T.off, to: 24, t0: performance.now(), d: 16000, play: true };
    dirty = true;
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
      const g = T.glide, p = clamp((ts - g.t0) / g.d, 0, 1), e = g.play ? p : p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
      T.off = lerp(g.from, g.to, e);
      dirty = true;
      if (p >= 1) {
        T.glide = null;
        T.off = g.to;
        if (g.play) armIdle();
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
    if (WX.strip) WX.strip.setPlayhead(ms);
    WEATHER.barAt(ms);
    SCN.setTime(ms);
  }
  function renderDate() {
    const ms = sceneMs(), o = outAt(ms), at = new Date(Math.round(ms / 9e5) * 9e5), playing = !!T.glide && !!T.glide.play;
    setText($('#clBig'), atNow() ? 'Now, ' + hourText(new Date()) : dayLabel(at.getTime()) + ' ' + hourText(at));
    const age = outAge(ms), out = o === null ? '' : Math.round(o) + '°F outside' + (atNow() ? '' : age ? ', read' + age : T.off > 0.05 ? ', forecast' : ', as read');
    setText($('#clSub'), atNow() ? new Date(ms).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' }) : out);
    drawSun();
    $('#clNow').classList.toggle('off', atNow() && !T.glide);
    $('#clNow').disabled = atNow() && !T.glide;
    $('#clPlay').setAttribute('aria-pressed', String(playing));
    $('#clPlay').setAttribute('aria-label', playing ? 'Stop' : 'Play the next 24 hours');
    $('#clPlay').querySelector('path').setAttribute('d', playing ? 'M5 3.5v9M11 3.5v9' : 'M5 3.2v9.6L12.5 8z');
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
  // ── the house in the middle of the picture ──
  const FOCUS = { id: null };
  function setFocus(id, opt = {}) {
    if (!houseOf(id)) return;
    const was = FOCUS.id;
    if (SCN) SCN.focus(id, opt.idx, opt.instant);
    if (was === id) return;
    FOCUS.id = id;
    placeCards();
    drawAutopilot();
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

  // ── coming and going ──
  function stop() {
    clearTimeout(timer);
    clearInterval(tick);
    tick = 0;
    cancelAnimationFrame(raf);
    raf = 0;
    lastTs = 0;
    if (!busy || once > 0) return;   // a look-up still waits for the one under way
    /* a reading under way asks for nothing more, and is begun anew when the page is looked at again */
    asked += 1;
    busy = false;
    live.at = 0;
  }
  /** The daily email opens the planner at #climate: taken out of the address at once, and followed when the plan is open. */
  let linked = root.location.hash === '#climate';
  if (linked) root.history.replaceState(null, '', root.location.pathname + root.location.search);
  let full = false;         // the days were being read, for Climate or a page that stands on them, not only what Today's card needs
  /** Where the page stands after the view, the plan, the sign-in or the window has changed. */
  function follow() {
    if (linked && App.state.ready) {
      linked = false;
      if (on()) return phone() ? root.LRFSowView.openPage('climate') : App.setView('climate');
    }
    const yes = on(), tab = document.querySelector('[data-view-btn="climate"]');
    if (tab) tab.hidden = !yes;
    if (!yes && App.state.view === 'climate') {
      App.setView(phone() ? 'sow' : 'map');
      return;
    }
    // from one page to the other what is under way was asked for the page that is left
    const open = (drawing() || beside()) && !document.hidden;   // a look-up is no page: it starts no clock, and what it reads is not counted as read for one
    if (!open || full !== drawing()) stop();
    full = drawing();
    if (!open) return;
    if (shown() && !R) build();
    if (!tick) {
      tick = setInterval(() => { if (!T.drag) render(); }, 60000);
      load();
    } else if (Service.signIn() !== signIn) load();
    else if (shown()) {
      if (SEASON) SEASON.follow();
      // a moment later: the box being typed in keeps the keyboard, and the record is read at once by everything that draws it
      if (saved() !== drawn) setTimeout(render);
      else if (HOUSE.at() && App.state.engine !== planned) setTimeout(HOUSE.draw);   // its water, its crop and which pictures it has come from the plan
      planned = App.state.engine;
    }
  }
  function keys(e) {
    if (!shown() || !R || document.querySelector('dialog[open]') || R.querySelector('dialog[open]')) return;
    const path = e.composedPath(), here = path.includes(R.parentElement) || path[0] === document.body;
    if (!here || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'Escape' && HOUSE.back()) e.preventDefault();
    else if (e.key === 'Escape' && SETUP.isOn() && SETUP.close()) e.preventDefault();
    else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !HOUSE.at() && !paged()) stepFocus(e.key === 'ArrowLeft' ? -1 : 1);
    else return;
    e.preventDefault();
  }
  function init() {
    for (const event of ['view', 'plan', 'sync']) App.on(event, follow);
    document.addEventListener('visibilitychange', follow);
    document.addEventListener('keydown', keys);
    follow();
  }
  // What was read on this account, never on the one signed in before. The walk uses what is there and asks for nothing.
  function walkDays() {
    if (!on() || !signIn || signIn !== Service.signIn() || !live.now || !live.status?.configured) return null;
    return H.shape(records(), live, Date.now());
  }
  /** Where a house's main heat starts, and its first vent, louver or fan: { heatF, openF }, null where the controller has not said or its reading is old. */
  function stands(h) {
    const HC = root.LRFHouseControls, { set } = live.settings[h.id] || live.now[h.id] || {}, sp = h.now && !H.isOld(h, Date.now()) ? h.now.setF : null;
    const things = sp !== null && HC.whole(set) ? HC.things(set, h.drives).things.filter(t => !HC.isOff(t, set)) : [];
    const starts = heat => things.filter(t => (t.kind === 'heat') === heat).map(t => HC.startsAt(t, set, sp)).filter(Number.isFinite), warm = starts(true), cool = starts(false);
    return { heatF: warm.length ? Math.max(...warm) : null, openF: cool.length ? Math.min(...cool) : null };
  }
  /**
   * The houses for Today's card, worst first: { houses: [{ id, name, level, word, old, tempF, heatF, openF, opens, says }], needs, outside }, or null
   * with nothing read on this sign-in. heatF is where the main heat starts and openF where the first vent, louver or fan does; null where the
   * controller has not said. opens: the hour today the forecast takes the air to openF. How warm a house gets after that is not said: the
   * estimate of the air inside counts no vent.
   */
  function forToday() {
    if (!on() || !signIn || signIn !== Service.signIn() || !live.now || !live.status?.configured) return null;
    const now = Date.now(), today = H.dateKey(now);
    K.set(H.shape(records(), live, now), live.weather);
    const kept = needState(), needs = H.needs(K.S.houses, live.status.notices, now).filter(i => !(kept[i.id] && kept[i.id].t === i.title));
    const houses = sortedHouses().map(h => {
      const fresh = !!h.now && !H.isOld(h, now), state = H.state(h, now), { heatF, openF } = stands(h);
      const ahead = fresh ? (K.TL[h.id] || { pts: [] }).pts.filter(p => p.src === 'f' && H.dateKey(p.ms) === today) : [];
      const first = openF !== null && h.now.tempF < openF ? ahead.find(p => p.tempF >= openF) : null;
      return { id: h.id, name: viewName(h), level: state.level, word: state.word, old: !fresh, tempF: h.now ? Math.round(h.now.tempF) : null, heatF, openF,
        opens: first ? first.ms : null, says: !fresh ? '' : openF !== null && h.now.tempF >= openF ? openWords(h) : K.headline(h).text };
    });
    const out = K.outAt(now), high = highToday(now), low = lowTonight(now);
    return { houses, needs, night: nightAhead(now), outside: { now: Number.isFinite(out) ? Math.round(out) : null, high: high === null ? null : Math.round(high), low } };
  }
  const FREEZE = 32;
  /**
   * What is left of the night ahead, hour by hour from sunset to sunrise, by the forecast and the estimate of the air inside: { set, rise, low, hours, houses }.
   * hours: { ms, out }; a house: { id, name, low, holds, temps, heat }: its lowest, whether that is where its heat keeps it, and the hour its heater is first expected. Null unless it freezes outside and a house needs heat.
   */
  function nightAhead(now) {
    const low = lowTonight(now, true), rise = [0, 24].map(x => wxSunTimes(now + x * HOUR).rise).find(t => t && t + HOUR > now);
    if (!low || low.v > FREEZE) return null;
    const { set } = wxSunTimes(rise - 24 * HOUR), first = Math.max(Math.ceil(set / HOUR), Math.ceil(now / HOUR)) * HOUR, hours = [];
    for (let ms = first; ms <= rise + HOUR / 2; ms += HOUR) hours.push({ ms, out: K.outAt(ms) });
    const houses = sortedHouses().filter(h => h.now && !H.isOld(h, now)).map(h => {
      const heat = heatTonight(h);
      return heat && { id: h.id, name: viewName(h), low: heat.lowF, holds: heat.lowF >= (K.heatPointAt(h, heat.lowMs) ?? -Infinity) - 2, heat: heat.by ? heat.ms : null, temps: hours.map(({ ms }) => K.valuesAt(h, ms)?.temp ?? null) };
    }).filter(h => h && h.temps.some(t => t !== null));
    return houses.some(h => h.heat) && hours.length > 2 ? { set, rise, low, hours, houses } : null;
  }
  /** What is open in a house warm enough to open, as the controller last said it. */
  const openWords = h => [h.now.ventPct === null ? '' : h.now.ventPct > 0 ? `Its vents are ${Math.round(h.now.ventPct)}% open.` : 'Its vents are shut.', h.now.coolOn ? 'Its louvers or fans are on.' : ''].filter(Boolean).join(' ');
  /** Climate, at one house's own page. */
  function openAt(id) {
    if (phone()) root.LRFSowView.openPage('climate');
    else App.setView('climate');
    if (!R || !live.now) return;
    render();
    if (K.S && K.S.houses[id]) openHouse(id);
  }
  /**
   * The houses, their last seven days and the forecast, read now unless that was done in the last 5 minutes, for a look-up that draws nothing:
   * { houses, weather } as this page has them, or { gap } with why there is nothing. weather: { made, old, out, tonight, days, flags },
   * null with no forecast ahead. Today's high and low are the whole day's, read and forecast; a later day's are its hours'.
   */
  async function readNow() {
    if (!on()) return { gap: 'Climate is off on this farm.' };
    once += 1;
    try {
      await load();
      if (Date.now() - live.at >= EVERY) await load();   // the one under way read only what Today's card stands on, so the days are still as they were last read, or not read at all
    } finally {
      once -= 1;
    }
    if (live.status && live.status.configured !== true) return { gap: 'The greenhouse service is not joined to this farm yet.' };
    if (!live.now) return { gap: 'The greenhouse readings can’t be read right now.' };
    const now = Date.now(), today = H.dateKey(now), byDay = new Map();
    if (!shown() || !K.S) {   // an open Climate page has just drawn them, with each house's settings on it: its keys stop working on houses without
      K.set(H.shape(records(), live, now), live.weather);
      drawn = NaN;   // no record equals it, so Climate draws them anew when it is opened
    }
    const source = K.wxSource();
    for (const r of WX.long) if (r.tempF !== null && r.ms >= now - HOUR / 2) byDay.set(H.dateKey(r.ms), [...(byDay.get(H.dateKey(r.ms)) || []), r]);
    const most = (rows, key) => rows.reduce((top, r) => (r[key] === null ? top : Math.max(top ?? r[key], r[key])), null), round = v => (v === null ? null : Math.round(v));
    const days = [...byDay].filter(([date, rows]) => date === today || rows.length >= 23).map(([date, rows]) => {
      const temps = date === today ? K.OUT.filter(p => H.dateKey(p.ms) === today).map(p => p.v) : rows.map(r => r.tempF);
      return { date, highF: round(Math.max(...temps)), lowF: round(Math.min(...temps)), rainPct: round(most(rows, 'popPct')), gustMph: round(most(rows, 'gustMph')) };
    });
    return { houses: sortedHouses(), weather: !source?.ahead || !days.length ? null
      : { made: Date.parse(live.weather.madeAt) || null, old: source.old, out: round(K.outAt(now)), tonight: lowTonight(now, true), days, flags: wxFlags(live.weather, WX.rows, now).map(f => f.text) } };
  }
  /**
   * One house's day and the night that ended on its morning (5 pm to 7 am, as the greenhouse service counts a night): { day, low, high, night, nightLow },
   * each null where the service has none. low, high and nightLow are the hours it was coldest and warmest, in ms. The last seven days are what this page
   * holds; an earlier one is asked for.
   */
  async function houseDay(id, date) {
    const noon = new Date(date + 'T12:00:00'), before = H.dateKey(noon.setDate(noon.getDate() - 1)), q = `?house=${encodeURIComponent(id)}&date=`;
    const hoursOf = async d => (live.hours[id] || {})[d] || get('/houses/hours' + q + d);
    const [hours, eve, night] = await Promise.all([hoursOf(date), hoursOf(before), (live.night[id] || {}).date === date ? live.night[id] : get('/houses/night' + q + date)]);
    const inDay = (list, day, from, to) => (Array.isArray(list) ? list : []).filter(p => p && p.date === day && p.hour >= from && p.hour < to && Number.isFinite(p.t));
    const at = (list, value, most) => list.length ? K.pointMs(...(p => [p.date, p.hour + ':00'])(list.reduce((a, b) => (most ? value(b) > value(a) : value(b) < value(a)) ? b : a))) : null;
    const low = p => Math.min(p.t, p.tmin ?? p.t), high = p => Math.max(p.t, p.tmax ?? p.t), whole = inDay(hours, date, 0, 24), cold = night && Number.isFinite(night.lowF) ? night : null;
    return { day: H.day(hours, date, null, Date.now()), low: at(whole, low), high: at(whole, high, true), night: cold, nightLow: cold && at([...inDay(eve, before, 17, 24), ...inDay(hours, date, 0, 7)], low) };
  }
  /** Have the houses and the forecast read while another page is open, as Climate has them read: at most every 5 minutes. */
  function lend(page) {
    borrower = page;
    follow();
  }
  /** Are the houses' days still being read for the first time? */
  const reading = () => busy && !live.at;
  root.LRFClimateView = { init, on, walkDays, forToday, openAt, lend, reading, readNow, houseDay };
})(window);

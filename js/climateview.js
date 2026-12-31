/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The Climate page: the greenhouses as they stand, read through the farm's sync service (#505). It reads them, says what needs the grower and what
 * matters most, and hands that to the pages drawn from it: every house side by side (js/housesview.js) and one house by itself (js/housepage.js).
 * It asks the service five things (/houses/status, /now, /hours, /night, /weather), and a sixth, /settings, where the service says it takes
 * changes; until then what a controller is set to comes with its reading (/now, `set`) and is only shown; it writes nothing to the plan. What changes a house is in js/climateset.js (the set points, one-press sends, and two-press Autopilot suggestions) and
 * js/climateboard.js (each open house's controls, and what the rules would set); what stands in a house is set up on js/climatesetup.js. What it shows comes from js/houses.js (the rules) and js/climatekit.js (the lines of time).
 * It asks every 5 minutes while the page is on screen and not at all when it is hidden, behind another tab, or switched off.
 * Season and Setup stand in a frame of their own, whose styles are under "Climate" in css/app.css.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, Service = root.LRFService, H = root.LRFHouses, K = root.LRFClimateKit, C = root.LRFClimateCharts, SAY = root.LRFClimateSay;
  const { WX, HOUR, clr, el, heatTonight, hourText, money, num, outAt, readingAgeMin, setText, sortedHouses, viewName, whenWords, wxFlags, wxIsNight, wxSunTimes } = K;
  const { oldRead, outNow } = C;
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
  const has = () => !!live.now && !!live.status && live.status.configured === true;   // the houses have been read on this sign-in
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
  /** After a change has gone out. With the window hidden it waits, and is then the first thing done: one under way, asked for before the change, is not taken. */
  function rereadAfter() {
    asked += 1;
    busy = false;
    live.at = 0;
    load(true);
  }

  /** A house's hours of the days given, each where they are wanted. part: how the reading under way asks. */
  function readHours(part, id, days, now) {
    for (const date of days) {
      if (!hoursWanted(id, date, H.dateKey(now))) continue;
      part(`/houses/hours?house=${encodeURIComponent(id)}&date=${date}`, answer => {
        (live.hours[id] = live.hours[id] || {})[date] = answer;
        (live.hoursAt[id] = live.hoursAt[id] || {})[date] = now;
      });
    }
  }
  /** What Today's card stands on, and no more: each house's settings, for where its heat and its vents start, the forecast, and on a computer, where the card draws them, the last 24 hours. */
  async function readLook(gen) {
    const now = Date.now(), jobs = [];
    const part = (path, take) => jobs.push(get(path).then(answer => { if (gen === asked) take(answer); }, () => null));
    if (live.status.changes === true) for (const id of Object.keys(live.now)) part(`/houses/settings?house=${encodeURIComponent(id)}`, answer => { live.settings[id] = { ...answer, askedAt: now }; });
    if (!phone()) for (const id of Object.keys(live.now)) readHours(part, id, H.dates(now).slice(-2), now);
    if (now - live.weatherAt > WEATHER_EVERY) part('/houses/weather', answer => { live.weather = answer; live.weatherAt = now; });
    await Promise.all(jobs);
  }
  async function readDays(gen) {
    const now = Date.now(), days = H.dates(now), today = days[days.length - 1], jobs = [], slow = [];
    const part = (path, take, list = jobs) => list.push(get(path).then(answer => { if (gen === asked) take(answer); }, () => null));   // one that fails costs only itself, and is asked again
    for (const id of Object.keys(live.now)) {
      const q = `?house=${encodeURIComponent(id)}&date=`;
      readHours(part, id, days, now);
      if (live.status.changes === true) part(`/houses/settings?house=${encodeURIComponent(id)}`, answer => { live.settings[id] = { ...answer, askedAt: now }; }, slow);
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
    // the settings are asked of HeadGrower itself and can take seconds: the days are drawn without waiting for them
    if (slow.length && gen === asked) render();
    await Promise.all(slow);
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
      root.LRFPanels.drawLoose();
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
    if (shown()) render();   // before anything has answered: what was read before, by Today's card too, or that it reads
    try {
      const due = !live.status || Date.now() - live.statusAt > STATUS_EVERY, reading = due || live.status.configured === true ? get('/houses/now') : null;
      reading?.catch(() => {});   // asked beside the status, so the page waits for one answer and not two in a row; what became of it is looked at only once the status says that the houses are joined
      if (due) {
        const status = await get('/houses/status');
        if (gen !== asked) return;
        live.status = status;
        live.statusAt = Date.now();
      }
      if (live.status.configured === true) {
        const now = await reading;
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
    if (has() && !shown()) {
      if (!R) build();
      readIn();
    }
    if (lent()) borrower.read();
    root.LRFPanels.drawLoose();   // what needs the grower here is counted in the bar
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
    <div class="np np-cl-top" id="clTop"></div>
    <header class="cl-head" id="clHead">
      <div class="cl-title"><h2>Houses</h2><div class="seg" id="clViews" role="group" aria-label="Open a greenhouse"></div><div class="seg" id="clPages" role="group" aria-label="What to show"><button type="button" data-page="now" data-hook="climate-page-now">Now</button><button type="button" data-page="season" data-hook="climate-page-season">Season</button><button type="button" data-page="setup" data-hook="climate-page-setup">Setup</button></div></div>
    </header>
    <div class="cl-desk" id="clDesk">
      <div class="cs" id="clSeason" aria-label="Last season, and the next" hidden></div>
      <div class="cs cset" id="clSetup" aria-label="What each greenhouse has" hidden></div>
    </div>`;
  function build() {
    R = el('div', 'cl np-climate');
    R.innerHTML = FRAME;
    document.getElementById('climateView').append(R);
    WEATHER = root.LRFClimateWeather.start({ observe });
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
      houseOf,
      houses: sortedHouses,
      planted: h => {
        const garden = App.state.engine && root.LRFWaterSeason.resolveGarden(App.state.engine, root.LRFHousesData.find(r => r.id === h.id));
        return !!garden && root.LRFCore.units(App.state.engine, garden.id, H.dateKey(Date.now())).climate.occupants.length > 0;
      },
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
    HOUSE = root.LRFHousePage.start({
      host: document.getElementById('climateView'),
      SET,
      BOARD,
      HAND,
      WEEK,
      houses: () => (has() ? sortedHouses() : []),
      houseOf: id => (has() ? houseOf(id) : null),
      stands,
      needs: openOf,
      settle,
      weather: () => WEATHER.open(),
      tonight: tonightOf,
      gas: gasOf,
      read: () => load(true),
      season: seasonAt,
      setup: (id, thing) => turnPage('setup', id, thing),
      opened: place,
      closed(id, quiet) {
        render();
        if (!quiet) ALL.focus(id);
      }
    });
    ALL = root.LRFHousesView.start({
      host: document.getElementById('climateView'),
      HOUSE,
      SET,
      BOARD,
      HAND,
      houses: () => (has() ? sortedHouses() : []),
      stands,
      said: () => ({ said: BRIEF.said, away: BRIEF.away }),
      dismiss: yes => dismiss(aboutOf(BRIEF.said), yes),
      needs: sorted,
      settle,
      press: item => (item.wx ? WEATHER.open() : item.house && openHouse(item.house, item.controls && 'controls')),
      night: nightRows,
      high: highToday,
      wind: windAhead,
      out: outNow,
      read: () => load(true),
      readWords,
      note,
      signIn: root.LRFBackupUI.openSync,
      open: openHouse,
      page: turnPage,
      weather: () => WEATHER.open()
    });
  }

  // ── drawing everything again: after a reading, and each minute while the page is watched (ages, "now") ──
  let WEATHER = null;       // the sheet with all of the forecast, once the frame stands (js/climateweather.js)
  let ALL = null;           // every house side by side (js/housesview.js)
  let SET = null;           // what is changed and not yet sent, and a house's set points in their block (js/climateset.js)
  let HOUSE = null;         // a house's own page (js/housepage.js)
  let BOARD = null;         // an open house's controls, and what the rules would set in each (js/climateboard.js)
  let SETUP = null;         // what each house has, set up and changed (js/climatesetup.js)
  let HAND = null;          // what is worked by hand: the doors and the cloth (js/climatehand.js)
  const paged = () => SEASON.isOn() || SETUP.isOn();
  /** One page at a time stands on the screen: a house's own, Season or Setup in their frame, or every house side by side. */
  function place() {
    R.hidden = !!HOUSE.at() || !paged();
    if (HOUSE.at() || paged()) ALL.rest();
    else ALL.draw();
  }
  /** Now, Season or Setup; for Setup, the house and the thing to open. */
  function turnPage(page, id, kind) {
    const from = id || HOUSE.at() || (SEASON.isOn() && SEASON.house() !== 'all' ? SEASON.house() : (sortedHouses()[0] || {}).id);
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
  const warned = (now = Date.now()) => weatherNeeds().flatMap(i => (i.alerts || []).map(a => ({ ...a, item: i.id }))).filter(a => a.from < now + 24 * HOUR && !(a.to && a.to <= now));
  let SEASON = null;        // last season's settings, moved (js/climateseason.js)
  let WEEK = null;          // a house's coming week (js/climateweek.js)
  const houseOf = id => K.S.houses[id];
  /** The head of Season and Setup: on a phone the way back to the houses, else the line that every page of Houses has. */
  function drawTop() {
    const top = $('#clTop'), setup = SETUP.isOn(), kept = top.contains(document.activeElement) ? document.activeElement.dataset.at : '';
    $('#clHead').hidden = !phone();
    if (phone()) {
      top.replaceChildren(root.LRFParts.phoneHead('Houses', { back: () => turnPage('now') }));
      return;
    }
    if (!paged()) return;
    const which = (setup ? SETUP : SEASON).house(), now = id => {
      turnPage('now');
      if (id !== 'all') openHouse(id);
    };
    top.replaceChildren(HOUSE.bar(which, setup ? 'setup' : 'season', id => {
      if (setup ? SETUP.houses().includes(id) : id === 'all' || houseOf(id)) (setup ? setupOf : seasonOf)(id);
      else now(id);
    }, part => {
      if (part === 'now') now(which);
      else if (part === 'setup') turnPage('setup', which === 'all' ? '' : which);
      else seasonAt(which);
    }));
    if (kept) top.querySelector(`[data-at="${kept}"]`)?.focus({ preventScroll: true });
  }
  function render() {
    if (beside()) root.LRFToday.refresh();
    if (!shown()) return;
    if (!R) build();
    if (!has()) {
      SEASON.show(false);
      SETUP.show(false);
      HOUSE.close(true);
      place();
      return;
    }
    for (const b of $('#clPages').children) b.setAttribute('aria-pressed', String(b.dataset.page === (SETUP.isOn() ? 'setup' : SEASON.isOn() ? 'season' : 'now')));
    drawn = saved();
    readIn();
    fillViews();
    HOUSE.draw();
    SETUP.draw();
    place();
    setTimeout(takeIn);   // not in the middle of a drawing: a change redraws the page
  }
  /** What was read, put on the houses, with what needs the grower and the headline worked out from it: for this page, and for Today's line. */
  function readIn() {
    K.set(H.shape(records(), live, Date.now()), live.weather);
    const hs = sortedHouses();
    for (const h of hs) {
      const w = live.now[h.id], s = live.settings[h.id];
      const kept = !SET.offered() && w && root.LRFHouseControls.whole(w.set) ? { set: w.set, can: [], runs: {}, kept: {}, at: w.readAt } : null;   // as it stood at the reading: to look at, not to change
      h.settings = !h.now ? null : s && root.LRFHouseControls.whole(s.set) ? s : kept;
      const rAt = w ? Date.parse(w.readAt) : NaN;
      const readAt = Number.isFinite(rAt) ? rAt : Date.parse(w && w.at);
      if (h.settings === s && s.prog1 && Number.isFinite(s.askedAt) && !(s.askedAt < readAt)) h.controller = H.programme(s.prog1) || h.controller;   // asked of the controller since this reading; older settings never overwrite a newer reading
      h.crop = (s && s.crop) || null;   // { key, name, sun, sky }: what the greenhouse service was told grows there and the light ahead, for the grower's own lever and its limits
      // under the shade cloth the crop gets less of that light, on a day it is on (#1118)
      const cut = h.crop ? root.LRFCore.clothCut(h.id, saved(), H.dateKey(Date.now())) : 0;
      if (cut) h.crop = { ...h.crop, sun: root.LRFClimate.underCloth(h.crop.sun, cut) };
      h.outputs = w ? { h1: w.heat1 ?? null, h2: w.heat2 ?? null, ...Object.fromEntries((w.cool || []).map((on, i) => ['c' + (i + 1), on ?? null])), vent3: w.ventC ?? w.vent, vent4: w.ventD } : {};   // true or false, and a vent in percent open; null is not read, never off
      SET.read(h);
      h.backup = backupOf(h);
      h.backupCounted = !!h.backup;
    }
    NEEDS.list = weatherNeeds().concat(H.needs(K.S.houses, live.status.notices, Date.now()), offNeeds());
    BRIEF.said = SAY.say(facts());
    BRIEF.away = !!BRIEF.said && putAway().includes(aboutOf(BRIEF.said));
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
  /** When the houses were last read, for the key that reads them again: { words, look }. */
  function readWords() {
    const ages = sortedHouses().map(readingAgeMin), known = ages.filter(a => a !== null), last = Math.min(...known), at = age => hourText(new Date(Date.now() - age * 60000));
    if (!known.length || last > H.SILENT) return { words: 'No signal', look: 'hot' };
    const all = ages.every(a => a !== null && a <= H.OLD);
    return { words: all && ages.length > 1 ? `All read at ${at(Math.max(...ages))}` : `Read at ${at(last)}`, look: last > H.OLD ? 'hot' : null };
  }
  function setupOf(id) {
    SETUP.turn(id);
    fillViews();
  }
  function seasonOf(id) {
    SEASON.turn(id);
    fillViews();
  }
  /** Season, at one house or at all of them. */
  function seasonAt(id) {
    turnPage('season');
    seasonOf(id);
  }
  /** Whether a house, by its name in the plan, holds tomatoes on a day. */
  function growsTomatoes(name, day) {
    const eng = App.state.engine, plain = s => String(s).toLowerCase().replace('production ', '').trim();
    const garden = (App.state.plan.gardens || []).find(g => plain(g.name) === plain(name));
    return !!garden && root.LRFCore.units(eng, garden.id, day).climate.occupants.some(o => o.crop === 'tomato');
  }
  /** The switch of houses over Season and Setup. Under Season one that needs something says so with a dot. */
  function fillViews() {
    if (!paged()) return;
    drawTop();
    if (!phone()) return;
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
        b.addEventListener('click', () => (SETUP.isOn() ? setupOf(id) : seasonOf(id)));
      }
    }
    for (const b of nav.children) {
      const id = b.dataset.id, all = id === 'all', h = houseOf(id), word = b.querySelector('span'), dot = b.querySelector('i'), n = all || setup ? [] : openOf(h), name = all ? (phone() ? 'All' : 'All houses') : setup ? SETUP.name(id) : viewName(h);
      setText(word, name);
      dot.hidden = !n.length;
      dot.className = 'cl-dot ' + (n.some(i => i.level === 'alert') ? 'alert' : 'watch');
      b.setAttribute('aria-label', name + (n.length ? `, ${n.length === 1 ? 'one thing needs' : n.length + ' things need'} you` : ''));
      b.setAttribute('aria-pressed', String((setup ? SETUP : SEASON).house() === id));
    }
  }

  // ── what needs the grower: what failed and what is out of line, with the weather service's own warnings ──
  const NEEDS = { list: [], key: 'lrf-next:climate-needs', mem: {} };
  const listed = names => names.join(', ').replace(/, ([^,]*)$/, ' and $1');
  /** What to check before a wind, by what the controllers last said of the vents. */
  function ventWords() {
    const hs = sortedHouses().filter(h => h.now && h.now.ventPct !== null && !oldRead(h)), open = hs.filter(h => h.now.ventPct > 0);
    if (!hs.length) return 'Check that the vents are shut and the doors are latched.';
    const left = hs.length < sortedHouses().length ? ' The other vents are not known.' : '';
    if (open.length) return `Vents are open in ${open.length > 1 && open.length === sortedHouses().length ? 'every house' : listed(open.map(viewName))}. ${SET.offered() ? (open.length > 1 ? 'Close each one up' : 'Close it up') : 'Shut them'}, and latch the doors.${left}`;
    return `The controllers have the vents shut${left ? ' in ' + listed(hs.map(viewName)) : ''}.${left} Check that the doors are latched.`;
  }
  /**
   * What the weather asks of the grower. Every notice of the weather service that stands is one line, because one storm brings several of
   * them and they ask for the same thing once: the strongest leads, the others are named, and their texts are in the forecast (WEATHER.open).
   * The line is ticked for the notices it held, so another one, or a longer one, brings it back.
   */
  function weatherNeeds() {
    if (!K.W) return [];
    const now = Date.now(), flags = wxFlags(K.W, WX.rows, now), out = [];
    const alerts = flags.filter(f => f.k === 'alert').sort((a, b) => (b.gust || 0) - (a.gust || 0)).map(f => ({ name: f.name, gust: f.gust, from: f.a || now, to: f.b || null, title: f.b && f.b < now + 24 * HOUR ? f.text.replace(' today', '').replace(/ \w+day$/, '') : f.text }));
    if (alerts.length) {
      const [{ gust, title }, ...rest] = alerts, also = listed([...new Set(rest.map(a => a.name))]);
      out.push({ id: 'wx-alerts', level: 'alert', house: null, wx: true, alerts, title, mark: alerts.map(a => [a.name, a.gust, a.to].join(' ')).sort().join(', '),
        text: [gust ? `Gusts to ${gust} mph${also ? `, with ${also}` : ''}.` : also ? `With ${also}.` : 'From the weather service.', ventWords()].join(' ') });
    }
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
    if (how) kept[item.id] = { s: how, d: H.dateKey(Date.now()), t: item.mark || item.title };
    else delete kept[item.id];
    NEEDS.mem = kept;
    try {
      localStorage.setItem(NEEDS.key, JSON.stringify(kept));
    } catch {
      /* a browser that keeps nothing: ticked until the page is closed */
    }
  }
  function sorted() {
    const kept = needState(), as = item => (kept[item.id] && kept[item.id].t === (item.mark || item.title) ? kept[item.id].s : '');
    return { open: NEEDS.list.filter(i => !as(i)), done: NEEDS.list.filter(i => as(i) === 'done') };
  }
  const openOf = h => sorted().open.filter(i => i.house === h.id);
  function settle(item, how) {
    needSet(item, how);
    render();
    root.LRFPanels.drawLoose();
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
  /** The night ahead, house by house: { low, rows }; a row is { name, v, held, by, from }: how low it gets inside and what holds it there. */
  const nightRows = () => ({ low: lowTonight(), rows: sortedHouses().map(h => {
    const heat = h.now ? heatTonight(h) : null;
    return { name: viewName(h), v: heat ? heat.lowF : null, held: !!heat && !!heat.by, by: !h.now ? 'No reading' : heat ? nightBy(h, heat) : 'No forecast', from: heat && heat.by === 'controller' ? 'from ' + SAY.hour(heat.ms) : heat && heat.by && h.ownThermostatF === null ? 'from ' + heat.other.atF + '°' : '' };
  }) });
  const nightBy = (h, heat) => (heat.by === 'controller' ? 'Main heat' : !heat.by ? 'No heat needed' : h.ownThermostatF !== null ? 'Boiler' : 'Backup heater');

  // ── the headline: one sentence, by a fixed order of what matters ──
  const BRIEF = { said: null, away: false, kept: 'lrf-next:climate-headline', mem: {} };
  /** The headlines put away today, by what they were about: one comes back when something else leads, and tomorrow. */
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
    const heat = h.now ? heatTonight(h) : null, other = heat && heat.other, warning = NEEDS.list.find(i => i.id === 'wx-alerts');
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
      tick = setInterval(render, 60000);
      load();
    } else if (Service.signIn() !== signIn) load();
    else if (shown()) {
      if (SEASON) SEASON.follow();
      // a moment later: the box being typed in keeps the keyboard, and the record is read at once by everything that draws it
      if (saved() !== drawn) setTimeout(render);
      else if (App.state.engine !== planned) setTimeout(() => (HOUSE.at() ? HOUSE.draw() : paged() || ALL.draw()));   // the water, the crops and what the walk found come from the plan
      planned = App.state.engine;
    }
  }
  function keys(e) {
    if (!shown() || !R || document.querySelector('dialog[open]') || R.querySelector('dialog[open]')) return;
    const path = e.composedPath(), here = path.includes(R.parentElement) || path[0] === document.body;
    if (!here || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'Escape' && HOUSE.back()) e.preventDefault();
    else if (e.key === 'Escape' && ((SETUP.isOn() && SETUP.close()) || ALL.back())) e.preventDefault();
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
  /** The grower's own lever on a house, as its controller has it: { lean, speed }, or null where it is not read. */
  const steerOf = id => (live.settings[id] || live.now?.[id])?.set?.steer || null;
  /** When a house's hours of a day were last fetched, in ms, 0 for never. */
  const askedAt = (id, date) => (live.hoursAt[id] || {})[date] || 0;
  /** Where a house's main heat starts, and its first vent, louver or fan: { heatF, openF }, null where the controller has not said or its reading is old. */
  function stands(h) {
    const HC = root.LRFHouseControls, { set } = live.settings[h.id] || live.now[h.id] || {}, sp = h.now && !H.isOld(h, Date.now()) ? h.now.setF : null;
    const things = sp !== null && HC.whole(set) ? HC.things(set, h.drives).things.filter(t => !HC.isOff(t, set)) : [];
    const starts = heat => things.filter(t => (t.kind === 'heat') === heat).map(t => HC.startsAt(t, set, sp)).filter(Number.isFinite), warm = starts(true), cool = starts(false);
    return { heatF: warm.length ? Math.max(...warm) : null, openF: cool.length ? Math.min(...cool) : null };
  }
  /**
   * The houses for Today's card, worst first: { houses: [{ id, name, level, word, old, tempF, heatF, openF, opens, says, day }], needs, outside }, or null
   * with nothing read on this sign-in. heatF is where the main heat starts and openF where the first vent, louver or fan does; null where the
   * controller has not said. opens: the hour today the forecast takes the air to openF. How warm a house gets after that is not said: the
   * estimate of the air inside counts no vent. day, of a house and of outside: what was read in the last 24 hours, [{ ms, v }], empty where fewer
   * than 12 hours were.
   */
  function forToday() {
    if (!on() || !signIn || signIn !== Service.signIn() || !live.now || !live.status?.configured) return null;
    const now = Date.now(), today = H.dateKey(now), day = read => {
      const last = read.filter(p => Number.isFinite(p.v) && p.ms > now - 24 * HOUR && p.ms <= now);
      return new Set(last.map(p => Math.floor(p.ms / HOUR))).size < 12 ? [] : last;
    };
    K.set(H.shape(records(), live, now), live.weather);
    const kept = needState(), needs = H.needs(K.S.houses, live.status.notices, now).filter(i => !(kept[i.id] && kept[i.id].t === i.title));
    const houses = sortedHouses().map(h => {
      const fresh = !!h.now && !H.isOld(h, now), state = H.state(h, now), { heatF, openF } = stands(h);
      const ahead = fresh ? (K.TL[h.id] || { pts: [] }).pts.filter(p => p.src === 'f' && H.dateKey(p.ms) === today) : [];
      const first = openF !== null && h.now.tempF < openF ? ahead.find(p => p.tempF >= openF) : null;
      return { id: h.id, name: viewName(h), level: state.level, word: state.word, old: !fresh, tempF: h.now ? Math.round(h.now.tempF) : null, heatF, openF,
        opens: first ? first.ms : null, says: !fresh ? '' : openF !== null && h.now.tempF >= openF ? openWords(h) : K.headline(h).text,
        day: fresh ? day((K.TL[h.id] || { pts: [] }).pts.filter(p => p.src !== 'f').map(p => ({ ms: p.ms, v: p.tempF }))) : [] };
    });
    const out = K.outAt(now), high = highToday(now), low = lowTonight(now);
    return { houses, needs, night: nightAhead(now), outside: { now: Number.isFinite(out) ? Math.round(out) : null, high: high === null ? null : Math.round(high), low, day: day(K.OUT.filter(p => !p.fc)) } };
  }
  /** Climate's headline for the head of Today, where it calls for the grower now: { text, more, away() }; null where it does not, or was put away. */
  function leadToday() {
    if (!on() || !signIn || signIn !== Service.signIn() || !has()) return null;
    if (!R) build();
    readIn();
    const { said, away } = BRIEF;
    return said && said.level === 'alert' && !away ? { text: said.text, more: said.more, away: () => dismiss(aboutOf(said), true) } : null;
  }
  /**
   * What waits for the grower on Climate, for the count in the bar: what is theirs to do, a storm and what else is urgent first, then each house whose
   * changes wait for a yes. As last read on this sign-in, on whichever page read it.
   */
  function needsYou() {
    if (!R || !on() || !signIn || signIn !== Service.signIn() || !has()) return [];
    const { open } = sorted(), hs = sortedHouses(), names = new Map(hs.map(h => [h.id, viewName(h)]));
    const rows = [...open.filter(i => i.level === 'alert'), ...open.filter(i => i.level !== 'alert')].map(i => ({ name: i.title, detail: names.get(i.house) || i.text.replace(/\.( .*)?$/, ''), at: i.house }));
    for (const h of hs) {
      const asked = h.now && !H.isOld(h, Date.now()) ? HOUSE.of.asks(h) : null;
      if (asked) rows.push({ name: names.get(h.id), detail: asked.list.length > 1 ? `${asked.list.length} changes wait for a yes` : `${asked.list[0].title}, waits for a yes`, at: h.id });
    }
    return rows.map(({ name, detail, at }) => ({ name, detail, open: () => openAt(at) }));
  }
  /**
   * Each house on a controller for Autopilot (js/autopilotpage.js): { id, key, name, old, ask, open, limits, log }. key is its garden in the plan, or its own id;
   * ask is what the rules would set (js/housepage.js, askOf). limits and log open what Autopilot keeps to and what it changed by itself, and are null where the
   * greenhouse service gives neither. Null with Climate off, [] until the houses are read.
   */
  function forAutopilot() {
    if (!on() || !App.state.ready) return null;
    if (!signIn || signIn !== Service.signIn() || !has()) return [];
    if (!R) build();
    readIn();
    return sortedHouses().map(h => {
      const old = !h.now || H.isOld(h, Date.now()), { pilot } = h.settings || {}, controls = part => () => {
        openAt(h.id);
        Object.assign(SET.state(h.id), part);
        openHouse(h.id, 'controls');
      };
      return { id: h.id, key: HOUSE.of.holdKey(h.id), name: viewName(h), old, ask: old ? null : HOUSE.of.askOf(h), open: () => openAt(h.id),
        limits: h.crop && SET.sendable(h, 'steer') ? controls({ steer: true, limits: true }) : null, log: pilot && pilot.mode === 'auto' && pilot.log.length ? controls({ why: true }) : null };
    });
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
  function openAt(id, page) {
    if (phone()) root.LRFSowView.openPage('climate');
    else App.setView('climate');
    if (!R || !live.now) return;
    render();
    if (K.S) openHouse(id, page);
  }
  /**
   * The houses for Equipment (js/equipmentview.js), or null with Climate off: { id, name, at, old, bare, backupF, setup }. at is when the controller was last
   * read, bare a house that has none, backupF where the heat begins that needs no controller, and setup opens what the house has.
   */
  function equipment() {
    if (!on() || !App.state.ready) return null;
    const read = has() && !!signIn && signIn === Service.signIn(), eng = App.state.engine;
    if (read) K.set(H.shape(records(), live, Date.now()), live.weather);
    const setup = id => () => {
      if (phone()) root.LRFSowView.openPage('climate');
      else App.setView('climate');
      if (R) turnPage('setup', id);
    };
    const houses = (read ? sortedHouses() : []).map(h => ({ id: h.id, name: viewName(h), at: h.now ? Date.parse(h.now.at) : null, old: !h.now || H.isOld(h, Date.now()), backupF: K.otherHeat(h)?.atF ?? null, setup: setup(h.id) }));
    const bare = root.LRFHousesData.filter(r => r.offController).map(r => [r, root.LRFWaterSeason.resolveGarden(eng, r)]).filter(([, g]) => g).map(([r, g]) => ({ id: r.id, name: H.short(g), bare: true, setup: setup(r.id) }));
    return { houses: [...houses, ...bare] };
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
    if (!live.now || Date.now() - live.at >= EVERY) return { gap: 'The greenhouse readings can’t be read right now.' };   // the days stay old where the window was hidden while they were asked for
    const now = Date.now(), today = H.dateKey(now), byDay = new Map();
    if (!shown() || !K.S) {   // an open Climate page has just drawn them
      if (!R) build();
      readIn();   // with each house's settings on it: what waits for a yes is counted from these same houses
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
      : { made: Date.parse(live.weather.madeAt) || null, old: source.old, out: round(K.outAt(now)), tonight: lowTonight(now), days, flags: wxFlags(live.weather, WX.rows, now).map(f => f.text) } };
  }
  /**
   * One house's day and the night that ended on its morning (5 pm to 7 am, as the greenhouse service counts a night): { day, low, high, night, nightLow },
   * each null where the service has none. low, high and nightLow are the hours it was coldest and warmest, in ms. The last seven days are what this page
   * holds; an earlier one is asked for, and so is one last read before it was over.
   */
  async function houseDay(id, date) {
    const noon = new Date(date + 'T12:00:00'), before = H.dateKey(noon.setDate(noon.getDate() - 1)), q = `?house=${encodeURIComponent(id)}&date=`, today = H.dateKey(Date.now());
    const hoursOf = async d => (!hoursWanted(id, d, today) && (live.hours[id] || {})[d]) || get('/houses/hours' + q + d);
    const [hours, eve, night] = await Promise.all([hoursOf(date), hoursOf(before).catch(() => null), (live.night[id] || {}).date === date ? live.night[id] : get('/houses/night' + q + date)]);   // without the evening's hours the night's low has no hour
    const inDay = (list, day, from, to) => (Array.isArray(list) ? list : []).filter(p => p && p.date === day && p.hour >= from && p.hour < to && Number.isFinite(p.t));
    const at = (list, value, most) => list.length ? K.pointMs(...(p => [p.date, p.hour + ':00'])(list.reduce((a, b) => (most ? value(b) > value(a) : value(b) < value(a)) ? b : a))) : null;
    const low = p => Math.min(p.t, p.tmin ?? p.t), high = p => Math.max(p.t, p.tmax ?? p.t), whole = inDay(hours, date, 0, 24), cold = night && Number.isFinite(night.lowF) ? night : null;
    return { day: H.day(hours, date, null, Date.now()), low: at(whole, low), high: at(whole, high, true), night: cold, nightLow: cold && eve && at([...inDay(eve, before, 17, 24), ...inDay(hours, date, 0, 7)], low) };
  }
  root.LRFClimateReads = { readNow, houseDay };   // for a look-up
  /** Have the houses and the forecast read while another page is open, as Climate has them read: at most every 5 minutes. */
  function lend(page) {
    borrower = page;
    follow();
  }
  /** Are the houses' days still being read for the first time? */
  const reading = () => busy && !live.at;
  root.LRFClimateView = { init, on, walkDays, forToday, leadToday, needsYou, forAutopilot, openAt, steerOf, askedAt, houseAt: () => (HOUSE ? HOUSE.at() : null), closeHouse: () => HOUSE.close(), equipment, lend, reading };
})(window);

/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* A new farm set up with Scout: where it is, its frosts, its first garden, its crops and their first plan, one question to a page.
 *
 * It opens by itself in a browser that holds no plan, and from "Start a new plan…". The plan starts with the grower's yes to the farm
 * (App.startPlan), and a garden is in it once it is saved; nothing before that. So whatever is left part way is kept as far as it was
 * agreed to, and the setup goes on from there: the step it opens at is read from the plan, never stored.
 *
 *   LRFFarmSetup.begin(from)  opened with the planner, where no plan is here or in the cloud
 *   LRFFarmSetup.open(farm)   opened by a press; farm: its name, where an invite gave one
 *   LRFFarmSetup.card()       Today's line for a setup left part way, or null
 *   LRFFarmSetup.step()       the step it stands at, as the bar names it ('farm', 'garden', 'crops', 'plan' or 'job'), or '' while it is shut
 *
 * The garden is made by js/gardenmaker.js on the ground of Edit layout, or on its own page on a phone; this page stands over it. The crops,
 * the first plan and the first job are js/farmcrops.js.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, Parts = root.LRFParts, Find = root.LRFFarmFind, Photo = root.LRFFarmPhoto, Frost = root.LRFFrostDays, FD = root.LRFFarmDates, Lib = root.LRFLibrary;
  const Edit = root.LRFMapEdit, Maker = root.LRFGardenMaker, Crops = root.LRFFarmCrops, Voice = root.LRFRiverWalk, { refill } = root.LRFLayoutPanel, { h, s, num, $ } = UI, { key } = Parts;
  const NEAR = 13, FARM = 17, VILLAGE = 14, LISTED = 6;   // zooms: a pin means something, a farm fills the photo, a village does
  const HAD = 'lrf-next:setup-had', SILENT = 'lrf-next:setup-silent', AWAY = 'lrf-next:setup-away';
  const MONTHS = 'JFMAMJJASOND', ORDER = ['farm', 'garden', 'crops', 'plan', 'job'];

  // ── what this browser remembers: that the grower has a plan elsewhere, that Scout is silent, and the day the line on Today was put away ──
  const recall = name => {
    try {
      return root.localStorage.getItem(name);
    } catch (_) {
      return null;
    }
  };
  const remember = (name, value) => {
    try {
      if (value) root.localStorage.setItem(name, value);
      else root.localStorage.removeItem(name);
    } catch (_) { /* it is asked again the next time */ }
  };

  // el: the page over the planner. step: 'where' | 'is' | 'garden' | 'gardens' | 'crops' | 'plan' | 'job'. then: what waits until the ground is let go
  // base: the plan's steps when the setup opened, which its Undo leaves alone. asking: the plan is not started yet
  let el = null, step = '', parts = {}, photo = null, then = null, base = 0, asking = false, busy = false, turn = 0, stopEar = null, hears = false, savedLine = '';
  // what has been answered. own: a frost the grower set, which no weather station changes
  let told = null;
  const fresh = farm => ({ farm: farm || '', named: !!farm, year: root.LRFPlanIO.seasonYear(), last: '', first: '', own: { last: false, first: false }, place: null, town: '', townAt: null, street: '', exact: true, station: null, reading: false, moving: false });
  const started = () => !App.isSample();
  const settings = () => App.state.plan.settings || {};
  const gardens = () => App.state.plan.gardens;
  const silent = () => recall(SILENT) === 'yes';
  const cleaned = text => String(text || '').replace(/\s+/g, ' ').trim();

  // ── the frame: the bar with the steps, Scout's line, and the page's own ground ──
  const crest = () => document.querySelector('#pmark svg').cloneNode(true);
  function hush(on) {
    remember(SILENT, on ? 'yes' : '');
    draw();
  }
  const wordOf = () => ({ where: 'farm', is: 'farm', gardens: 'garden' })[step] || step;
  function bar() {
    const on = wordOf(), undo = ['garden', 'gardens', 'job'].includes(step), planted = step === 'job';
    parts.ahead = [];   // what leaves the farm's page by a yes to it: hold() shuts them while the farm is being read
    const word = (id, name, open, press, past = open && ORDER.indexOf(id) < ORDER.indexOf(on)) => {
      const button = h('button', { type: 'button', 'aria-current': id === on ? 'step' : null, disabled: id !== on && (!open || waiting()), onclick: id === on ? null : press }, past && id !== on ? Parts.icon('check') : null, name);
      if (open && id !== on) parts.ahead.push(button);
      return h('li', button);
    };
    const laid = started() && gardens().length > 0;   // the sample shown before a farm is started has gardens too
    const onto = next => () => (step === 'is' ? yes(next) : leave(next));
    return [h('b.np-setup-name', { 'data-own': true }, (started() ? settings().farm : cleaned(told.farm)) || 'Your farm'),
      h('ol', { 'aria-label': 'Steps' }, word('farm', 'Farm', started(), () => leave(() => go('is'))), word('garden', 'Garden', started(), onto(toGarden)),
        word('crops', 'Crops', laid && !planted, onto(() => go('crops')), planted || undefined), word('plan', 'First plan', laid && Crops.chosen() > 0, onto(() => go('plan')), planted || undefined), word('job', 'First job', false)),
      undo ? key('Undo', () => $('undoBtn').click(), { icon: 'undo', look: 'quiet', shut: !canUndo(), hook: 'setup-undo' }) : null, key('Go on later', later, { look: 'quiet', hook: 'setup-later' }),
      silent() ? h('button.np-key.np-setup-scout', { type: 'button', 'data-look': 'quiet', dataset: { hook: 'setup-scout' }, onclick: () => hush(false) }, crest(), 'Scout, silent') : null];
  }
  const canUndo = () => Maker.steps().undo.length > 0 || App.state.undo.length > base;
  /** The phone's keys over the page, and how far along it is. */
  function top(back) {
    return h('header.np-setup-top', back ? key('Back', back, { icon: 'left', look: 'white', hook: 'setup-back' }) : step === 'job' ? key('Undo', () => App.undo(), { icon: 'undo', look: 'white', hook: 'setup-undo' }) : null,
      h('button.np-key.np-setup-hush', { type: 'button', 'data-look': 'white', dataset: { hook: 'setup-scout' }, onclick: () => hush(!silent()) }, crest(), silent() ? 'Scout' : 'Silence'), key('Later', later, { look: 'white', hook: 'setup-later' }),
      h('i', { 'aria-hidden': 'true', style: { '--np-along': { is: 1, garden: 2, gardens: 3, crops: 4, plan: 5, job: 6 }[step] / 6 } }));
  }
  /** What Scout says on a page, with what can be done about it. Null where he has nothing to add. */
  function scout() {
    if (step === 'is') return [h('p', started() ? 'Moved? Press your field on the picture.' : told.street && !told.exact ? 'This is the town. Move the picture to your farm, and press your field.' : 'Not here? Press your field on the picture, or look again.'), key('Look again', () => go('where'), { look: 'pale', icon: 'find' })];
    if (step === 'garden') return Maker.line('Say or write it: twelve beds, 30 inches by 50 feet');
    if (step === 'gardens') return h('p', 'A tunnel or another field goes 20 feet beside the last one.');
    return Crops.line(step);
  }
  function line() {
    const words = silent() ? null : scout();
    if (!words) return null;
    const quiet = key('Silence', () => hush(true), { look: 'quiet', hook: 'setup-silence' });
    if (step === 'plan') words.firstChild.after(quiet);   // its own yes stands last
    return h('div.np-setup-line', { dataset: { hook: 'setup-line' } }, crest(), words, step === 'plan' ? null : quiet);
  }
  function draw() {
    if (!el) return;
    const phone = Parts.onPhone(), page = step === 'plan' || step === 'job' ? Crops.page(step) : null;   // worked out first: what Scout says over it is of this plan
    document.body.dataset.setup = step;
    el.dataset.step = step;
    el.hidden = phone && step === 'garden';   // there the garden's own page has these keys
    const back = { is: () => (started() ? toGarden() : go('where')), gardens: () => go('is'), crops: toGarden, plan: () => go('crops') }[step];
    refill(parts.head, phone ? (step === 'where' ? [] : [top(back)]) : [h('div.np-setup-bar', bar()), line()]);
    if (phone && step === 'garden') {
      document.querySelector('.np-maker .np-setup-top')?.replaceWith(guide.top());
      Maker.redraw();
    }
    if (step === 'gardens') refill(parts.main, [list()]);
    if (page) refill(parts.main, page);
    document.body.style.setProperty('--np-setup-top', `${parts.head.offsetHeight + 12}px`);   // the ground begins under it
  }

  // ── 1. where it is ──
  const say = text => {
    parts.said.textContent = text;
    parts.said.hidden = !text;
  };
  const offer = rows => {
    parts.found.replaceChildren(...rows);
    parts.found.hidden = !rows.length;
  };
  function found(place, zoom, town) {
    Object.assign(told, { place: { lat: place.lat, lon: place.lon }, town: town || '', townAt: town ? { lat: place.lat, lon: place.lon } : null });
    go('is', () => photo.go(place, zoom));
  }
  async function search() {
    const text = cleaned(parts.box.value), mine = ++turn;
    if (!text) {
      parts.box.focus();
      return;
    }
    offer([]);
    say('Looking…');
    let got = null;
    try {
      got = await Find.look(text, App.linkService && App.linkService());
    } catch (error) {
      if (mine === turn) say(`${error.message} Try again, or go on without it.`);
      App.emit('setup-trouble', 'The address could not be looked up');
      return;
    }
    if (mine !== turn) return;
    const { list: places, why, street } = got;
    if (why) {
      say(why);
      App.emit('setup-trouble', 'Address not found');
      return;
    }
    Object.assign(told, { street: Find.isAddress(text) ? text : '', exact: street });   // exact: the pin is put on the address, and not on its town
    if (!told.named) told.farm = Find.farmOf(text);
    if (places.length === 1) {
      found(places[0], street ? FARM : VILLAGE, places[0].name);
      return;
    }
    say(places.length > LISTED ? `${places.length} places by that name. Add the state.` : 'Which one?');
    offer(places.slice(0, LISTED).map(p => h('button.np-locate-row', { type: 'button', onclick: () => found(p, street ? FARM : VILLAGE, p.name) }, h('b', p.name), h('small', p.address || (p.county ? `${p.county} County` : '')))));
  }
  /** Where this device is, asked of the browser, which asks the grower. */
  function here() {
    const mine = ++turn;
    offer([]);
    if (!root.navigator.geolocation) {
      say('This device can’t say where it is. Type your town.');
      return;
    }
    say('Asking this device…');
    root.navigator.geolocation.getCurrentPosition(at => mine === turn && found({ lat: at.coords.latitude, lon: at.coords.longitude }, FARM, ''),
      () => mine === turn && say('This device did not say where it is. Type your town.'), { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
  }
  const Speech = () => root.SpeechRecognition || root.webkitSpeechRecognition;
  function listen() {
    if (stopEar) {
      stopEar();
      return;
    }
    const over = () => {
      stopEar = null;
      parts.mic.setAttribute('aria-pressed', 'false');
      parts.box.placeholder = hint();
    };
    stopEar = Voice.listen(Speech(), text => {
      parts.box.value = text;
      search();
    }, over);
    if (stopEar) {
      parts.mic.setAttribute('aria-pressed', 'true');
      parts.box.placeholder = 'Listening…';
    }
  }
  const hint = () => (App.linkService && App.linkService() ? 'Address or town' : 'Street, town and state');
  /** A garden of twelve open beds: what the grower is about to have. */
  function picture() {
    const beds = 12, rect = (x, y, width, height, rx, look) => s('rect', { x, y, width, height, rx, 'data-look': look });
    return h('div.np-setup-picture', { 'aria-hidden': 'true' }, s('svg', { viewBox: '0 0 490 430' }, rect(4, 4, 482, 422, 16, 'floor'),
      Array.from({ length: beds }, (_, i) => [rect(20 + i * 38, 20, 32, 390, 14, 'bed'), s('text', { x: 36 + i * 38, y: 396, 'text-anchor': 'middle' }, String(i + 1))])));
  }
  function where() {
    parts.said = h('p.np-setup-said', { role: 'status', hidden: true });
    parts.found = h('div.np-setup-found', { hidden: true });
    parts.box = h('input', { type: 'search', enterKeyHint: 'search', autocomplete: 'off', maxLength: 120, 'aria-label': 'Address or town', placeholder: hint(), value: told.street || told.town, dataset: { hook: 'setup-box' } });
    parts.mic = key('', listen, { icon: 'mic', label: 'Say it', on: false, hook: 'setup-mic' });
    parts.mic.hidden = !hears;
    return [h('div.np-setup-card', h('div.np-setup-ask', crest(), h('h1', 'Where is your farm?'),
      h('form', { onsubmit: e => {
        e.preventDefault();
        search();
      } }, h('label.np-setup-box', parts.box, parts.mic), key('Use where I am', here, { icon: 'here', hook: 'setup-here' }), h('button.np-key', { type: 'submit', 'data-look': 'go', dataset: { hook: 'setup-find' } }, 'Find it')),
      parts.said, parts.found, key('Go on without it', () => go('is', () => photo.go({ lat: 39.5, lon: -96 }, 4)), { look: 'quiet', hook: 'setup-without' })),
    h('footer', h('p', 'Your farm, its beds, and what grows in them.'), silent() ? null : key('Set up without Scout', () => {
      remember(SILENT, 'yes');
      parts.box.focus();
      go('where');
    }, { hook: 'setup-alone' }), key('I have a plan already', () => {
      remember(HAD, 'yes');
      shut();
      $('firstLoad').focus();
      root.LRFSignIn.begin().then(way => way && begin(way));   // where the service didn't answer as the page opened, it may now
    }, { hook: 'setup-had' }))), picture()];
  }

  // ── 2. is this it: the photo under a pin, its name and its frosts ──
  const daysIn = () => Math.round((FDday(told.first) - FDday(told.last)) / 864e5);
  const FDday = md => new Date(`${told.year}-${md}T12:00:00`);
  const real = md => FD.word(md) !== '—' && FDday(md).getDate() === +md.slice(3);
  const miles = (a, b) => Math.hypot((a.lon - b.lon) * Math.cos(a.lat * Math.PI / 180), a.lat - b.lat) * 69;
  /** No place under the pin: nothing is left standing that was read for the last one. What the plan has stays, since it is not changed here. */
  function nowhere() {
    const place = started() ? settings().place : null, kept = { last: started() ? settings().frostLast : '', first: started() ? settings().frostFirst : '' };
    Object.assign(told, { place: null, station: null, town: (place && place.name) || '', townAt: null, street: '', exact: true });
    for (const which of ['last', 'first']) if (!told.own[which]) told[which] = kept[which] || '';
  }
  function rested(at, zoom) {
    parts.by.textContent = `Photo: ${photo.by()}`;
    const mine = ++turn;
    told.moving = false;
    if (step !== 'is') return;
    if (zoom < NEAR) {
      nowhere();
      tell();
      return;
    }
    told.place = at;
    if (!told.townAt || miles(told.townAt, at) > 3) {
      Object.assign(told, { town: '', townAt: at });
      Find.near(at).then(town => {
        if (told.townAt !== at) return;
        told.town = town;
        tell();
      }, () => {});   // no name is no fault
    }
    told.reading = true;
    Promise.all([Frost.near(at).then(got => got || { none: true }, () => ({ lost: true })), told.whose]).then(([got]) => {
      if (mine !== turn) return;
      Object.assign(told, { station: got, reading: false });
      for (const which of ['last', 'first']) if (!told.own[which] && !got.lost) told[which] = got[which] || '';
      tell();
    });
    tell();
  }
  const OFFICE = 'Your extension office lists the two days for your town.';
  function stationWords() {
    const got = told.station;
    if (told.reading) return 'Reading the nearest weather station…';
    if (!got) return OFFICE;
    if (got.lost) return `The weather stations could not be reached. ${OFFICE}`;
    if (got.none) return `No weather station near here. ${OFFICE}`;
    const at = `${got.name} weather station, ${got.miles < 1 ? 'less than a mile' : got.miles === 1 ? '1 mile' : `${got.miles} miles`} away`;
    if (got.mild) return `${at}: it hardly ever freezes there.`;
    if (got.always) return `${at}: it can freeze there in any month. Set the two days yourself.`;
    return `${at}. Half of all years freeze after the one day or before the other, and low ground more often.`;
  }
  const answer = () => ({ farm: told.farm, year: told.year, frostLast: told.last, frostFirst: told.first });
  /** The photo is moving, or the frosts of the place it came to rest on are being read: there is nothing to say yes to yet. */
  const waiting = () => step === 'is' && (told.moving || told.reading);
  /** The keys that say yes to the farm, those in the bar among them: pressed only when what they would save is all read. */
  function hold(ok = App.startPlanCheck(answer()).ok) {
    if (!parts.go) return;
    parts.go.disabled = busy || waiting() || !ok;
    for (const button of parts.ahead || []) button.disabled = waiting();
  }
  /** The panel, brought up to what is answered. Its boxes stay the same ones, so nothing typed is lost. */
  function tell() {
    if (step !== 'is' || !parts.go) return;
    const check = App.startPlanCheck(answer()), both = real(told.last) && real(told.first) && told.last < told.first;
    const street = told.exact ? told.street : '';
    parts.at.textContent = [street, street.toLowerCase().includes(told.town.toLowerCase().replace(/,.*/, '')) ? '' : told.town].filter(Boolean).join(', ') + (told.street && !told.exact && told.town ? '. Move the picture to your farm.' : '') || 'Move the picture until the pin stands on your farm';
    if (document.activeElement !== parts.name) parts.name.value = told.farm;
    parts.year.replaceWith(parts.year = Parts.stepper('Year of the plan', told.year, '', by => {
      told.year += by;
      tell();
    }, { least: 2000, most: 2100 }));
    for (const which of ['last', 'first']) {
      const { words, box, less, more } = parts[which], md = told[which];
      words.textContent = real(md) ? FD.word(md) : 'Pick a day';
      Object.assign(box, { min: `${told.year}-01-01`, max: `${told.year}-12-31` });
      if (document.activeElement !== box) box.value = real(md) ? `${told.year}-${md}` : '';
      less.disabled = !real(md) || md === '01-01';
      more.disabled = !real(md) || md === '12-31';
    }
    parts.season.hidden = !both;
    if (both) {
      const year = (FDday('12-31') - FDday('01-01')) / 864e5, from = (FDday(told.last) - FDday('01-01')) / 864e5 / year, wide = daysIn() / year;
      parts.days.textContent = `${num(daysIn())} days without frost`;
      Object.assign(parts.run.style, { left: `${from * 100}%`, width: `${wide * 100}%` });
      parts.days.style.left = `${Math.min(80, Math.max(20, (from + wide / 2) * 100))}%`;
    }
    parts.station.textContent = stationWords();
    parts.why.textContent = check.ok || (told.reading && check.key !== 'farm') ? '' : check.why;
    parts.why.hidden = !parts.why.textContent;
    hold(!!check.ok);
    parts.tip.textContent = told.place ? 'Press your field to put the pin there' : 'Move the picture to your farm, or leave it';
  }
  function dayRow(which, name, dataset) {
    const set = md => {
      told[which] = md;
      told.own[which] = true;
      tell();
    };
    const by = n => {
      const at = FDday(told[which]);
      at.setDate(at.getDate() + n);
      set(`${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`);
    };
    const words = h('b'), box = h('input', { type: 'date', 'aria-label': name, dataset, onclick: () => {
      try {
        box.showPicker();
      } catch (_) { /* a browser with no calendar of its own: the day is typed */ }
    }, onchange: () => set(box.value.slice(5)), onblur: () => tell() });
    const less = key('', () => by(-1), { icon: 'minus', label: `A day earlier: ${name}` }), more = key('', () => by(1), { icon: 'plus', label: `A day later: ${name}` });
    parts[which] = { words, box, less, more };
    return h('div.np-setup-row', h('span', name), h('div.np-step', { role: 'group', 'aria-label': name }, less, h('label.np-setup-day', words, box), more));
  }
  function ground() {
    if (photo) return;
    const pin = s('svg', { class: 'np-locate-pin', viewBox: '0 0 38 48', 'aria-hidden': 'true' }, s('path', { d: 'M19 47C19 47 36 29 36 18A17 17 0 0 0 2 18C2 29 19 47 19 47Z' }), s('circle', { cx: 19, cy: 18, r: 6 }));
    parts.photo = h('div.np-locate-photo', { tabIndex: 0, role: 'group', 'aria-label': 'Photo from above. The arrow keys move it under the pin.', dataset: { hook: 'setup-photo' } });
    parts.by = h('small.np-setup-by');
    parts.tip = h('span.np-locate-tip');
    photo = Photo.create(parts.photo, () => {
      turn++;
      Object.assign(told, { reading: false, moving: true });   // the place under the pin is known once the photo rests
      hold();
    }, rested);
    parts.photo.append(pin, parts.tip, parts.by, h('div.np-locate-zoom', key('', () => photo.nearer(1), { icon: 'plus', look: 'white', label: 'Closer' }), key('', () => photo.nearer(-1), { icon: 'minus', look: 'white', label: 'Wider' })));
    // a press that is no drag puts the pin on the place pressed
    let from = null;
    parts.photo.addEventListener('pointerdown', e => {
      from = e.isPrimary && !e.target.closest('button') ? [e.clientX, e.clientY] : null;
    });
    parts.photo.addEventListener('pointerup', e => {
      if (!from || Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 6) return;
      const box = parts.photo.getBoundingClientRect();
      photo.to(e.clientX - box.left - box.width / 2, e.clientY - box.top - box.height / 2);
    });
    new ResizeObserver(() => step === 'is' && photo.draw()).observe(parts.photo);
  }
  function is() {
    ground();
    parts.at = h('small');
    parts.name = h('input', { type: 'text', maxlength: 60, autocomplete: 'organization', 'aria-label': 'Farm name', placeholder: 'Its name', dataset: { hook: 'setup-farm' }, oninput: () => {
      Object.assign(told, { farm: parts.name.value, named: !!cleaned(parts.name.value) });
      tell();
    } });
    parts.year = h('div');
    parts.days = h('b');
    parts.run = h('i');
    parts.season = h('div.np-setup-season', parts.days, h('div', parts.run), h('p', { 'aria-hidden': 'true' }, [...MONTHS].map(m => h('span', m))));
    parts.station = h('p.np-setup-station', { role: 'status', dataset: { hook: 'setup-station' } });
    parts.why = h('p.np-setup-why', { role: 'status', dataset: { hook: 'setup-why' } });
    parts.go = key('Yes, this is my farm', () => yes(toGarden), { look: 'go', hook: 'setup-yes' });
    const last = dayRow('last', 'Last spring frost', { hook: 'setup-last' }), first = dayRow('first', 'First fall frost', { hook: 'setup-first' });
    return [parts.photo, h('div.np-setup-card', h('div.np-setup-body', h('h1', 'Is this your farm?'), parts.at,
      h('div.np-setup-rows', h('div.np-setup-row', h('span', 'Name'), h('label.np-setup-box', parts.name)), h('div.np-setup-row', h('span', 'Plan for'), parts.year), last, first), parts.season, parts.station),
    h('footer', parts.why, Parts.onPhone() ? null : key('Back', () => (started() ? toGarden() : go('where')), { hook: 'setup-back' }), parts.go))];
  }
  /** The answers of a plan that has started, read back from it. */
  function reread() {
    const place = root.LRFPlanShape.place(settings().place);
    const mine = told = { ...fresh(settings().farm), year: App.planYear(), last: settings().frostLast || '', first: settings().frostFirst || '', own: { last: true, first: true }, place, town: (place && place.name) || '', townAt: place, street: '' };
    // a day that is the weather station's by the plan's own place was not set by the grower, and gives way to another place's
    mine.whose = place ? Frost.near(place).then(got => {
      for (const which of ['last', 'first']) if (got && got[which] === mine[which]) mine.own[which] = false;
    }, () => {}) : null;
    mine.was = { farm: mine.farm, year: mine.year, last: mine.last, first: mine.first, place };
  }
  const near = (a, b) => (a && b ? miles(a, b) < 0.01 : !a && !b);
  /** The plan changed while its farm stands on the page, by another device perhaps: what the grower has not touched here follows it. */
  function catchUp() {
    const had = told, { was } = had, place = root.LRFPlanShape.place(settings().place), now = [settings().farm || '', App.planYear(), settings().frostLast || '', settings().frostFirst || ''];
    if (near(place, was.place) && ['farm', 'year', 'last', 'first'].every((k, i) => was[k] === now[i])) return;
    reread();
    if (had.farm !== was.farm) Object.assign(told, { farm: had.farm, named: had.named });
    if (had.year !== was.year) told.year = had.year;
    for (const which of ['last', 'first']) if (had[which] !== was[which]) {
      told[which] = had[which];
      told.own[which] = had.own[which];
    }
    if (near(had.place, was.place) && !near(place, was.place)) photo.go(place || { lat: 39.5, lon: -96 }, place ? FARM : 4);
    else {
      const { town, townAt, street, exact, station, moving } = had;
      Object.assign(told, { place: had.place, town, townAt, street, exact, station, moving });
      if (had.reading) rested(had.place, photo.zoom());                       // read again, for the answers as they are now
    }
    tell();
  }
  /** The farm's dates with other frosts. The three field dates worked from the old ones follow; one the grower has set stays. */
  function frosts({ frostLast, frostFirst, year }) {
    const was = FD.fromFrosts(Lib, settings().frostLast, settings().frostFirst, year), now = FD.fromFrosts(Lib, frostLast, frostFirst, year);
    const follow = FD.KEYS.filter(k => was && was[k] === settings()[k]).map(k => [k, now[k]]);
    return { ...App.farmDates().dates, ...Object.fromEntries(follow), frostLast, frostFirst };
  }
  /** The yes: the plan starts, or takes what was changed. Then what comes next. */
  async function yes(next) {
    const input = answer(), check = App.startPlanCheck(input), new_ = !started();
    if (busy || !check.ok || waiting()) return;
    busy = true;
    tell();
    let ok = true;
    if (new_) ok = await App.startPlan(input, { quiet: true });
    else {
      if (check.farm !== settings().farm || check.year !== App.planYear()) ok = !!App.setFarmInfo(input);
      if (ok && (input.frostLast !== settings().frostLast || input.frostFirst !== settings().frostFirst)) ok = !!App.setFarmDates(frosts(input));
    }
    if (ok && told.place) App.setPlace({ ...told.place, name: told.town });
    busy = false;
    if (!ok) {
      tell();
      return;
    }
    asking = false;
    if (new_) {
      base = App.state.undo.length;
      Crops.forget();
    }
    next();
  }

  // ── 3. its gardens ──
  const sizeOf = garden => {
    const beds = App.state.plan.beds.filter(b => b.gardenId === garden.id), sqft = beds.reduce((sum, b) => sum + (b.w || 0) * (b.l || 0), 0);
    return `${num(beds.length)} bed${beds.length === 1 ? '' : 's'}, ${num(sqft)} sq ft`;
  };
  const toGarden = () => go(gardens().length ? 'gardens' : 'garden');
  function list() {
    const all = [...gardens()].sort((a, b) => a.order - b.order), phone = Parts.onPhone(), behind = root.LRFMapBack.photo();
    return h('div.np-setup-card', h('div.np-setup-body', h('h1', all.length === 1 ? [h('span', { 'data-own': true }, all[0].name), ' is laid out'] : 'Your gardens'),
      h('div.np-setup-rows', all.map(g => h('div.np-setup-row', { dataset: { hook: 'setup-garden' } }, h('span', { 'data-own': true }, g.name), h('small', sizeOf(g))))), phone && all.length === 1 ? h('small', 'To move it on the ground, use Edit Layout on a computer.') : null, key('Another garden', () => go('garden'), { icon: 'plus', hook: 'setup-another' }),
      phone ? null : key('Change the layout', toLayout, { look: 'quiet', icon: 'ruler', hook: 'setup-layout' }),
      phone ? null : key(behind ? 'Your photo is behind the Map' : 'Put your own photo behind the Map', () => root.LRFMapBack.add(draw), { look: 'quiet', icon: behind ? 'check' : 'photo', hook: 'setup-behind' })),   // a phone's Map shows no photo
    h('footer', phone ? null : key('Back', () => leave(() => go('is')), { hook: 'setup-back' }), key('Choose your crops', () => leave(() => go('crops')), { look: 'go', hook: 'setup-crops' })));
  }
  function toLayout() {
    shut();
    Edit.refresh();
  }
  const guide = {
    get title() {
      return gardens().length ? 'How big is this one?' : 'How big is your first garden?';
    },
    small: 'How big is it?',
    get line() {
      return !silent();
    },
    back: () => leave(() => go(gardens().length ? 'gardens' : 'is')),
    top: () => top(guide.back),
    stay: () => {
      then = null;
    },
    kept: garden => {
      const next = then;
      go('gardens');
      then = next;   // kept on the way to another page: on to it, once the ground is let go
      if (Parts.onPhone()) UI.toast(savedLine = `${garden.name} is saved.`, { label: 'Undo', run: App.undo });   // a computer has Undo in the bar
    }
  };
  /** What comes next once the ground is let go: asked first where a garden is half made. */
  function leave(next) {
    const phone = document.querySelector('#gardenMaker');
    if (!Edit.on() && !phone) {
      next();
      return;
    }
    then = next;
    if (phone) Maker.leave();
    else Edit.close();
  }
  /** Edit layout changed: closed for what comes next, closed by a key of its own, or a block let go. Looked at once the press is over. */
  function settle() {
    if (!el) return;
    if (!Edit.on() && then) {
      const next = then;
      then = null;
      next();
    } else if (Parts.onPhone()) return;
    else if (!Edit.on() && (step === 'garden' || step === 'gardens')) shut();
    else if (Edit.on() && step === 'garden' && Edit.tool() !== 'make') go(gardens().length ? 'gardens' : 'garden');
    else if (step === 'garden') draw();
  }

  // ── from page to page ──
  function go(next, ready) {
    if (stopEar) stopEar();
    turn++;
    const ground = next === 'garden' || next === 'gardens', phone = Parts.onPhone();
    asking = !started();
    if (next === 'is' && started()) reread();
    step = next;
    then = null;
    parts.go = null;
    Maker.guide(guide);
    if (next === 'where' || next === 'is' || next === 'crops') refill(parts.main, next === 'where' ? where() : next === 'is' ? is() : Crops.page('crops'));
    else if (next === 'garden') refill(parts.main, []);
    if (ground && !phone) {
      if (!Edit.on()) Edit.open({ make: next === 'garden' });
      else if ((Edit.tool() === 'make') !== (next === 'garden')) Edit.setTool('make');
      if (next === 'gardens') Edit.pick([]);
    }
    if (phone && next === 'garden') Maker.phone(() => {
      const after = then || (() => go(gardens().length ? 'gardens' : 'is'));
      then = null;
      after();
    });
    // "Field 1 is saved" would lie over the next page's keys; a message that the plan could not be saved stays.
    if (next !== 'gardens' && next !== 'is' && savedLine && $('toast').textContent.startsWith(savedLine)) UI.hideToast(true);
    savedLine = '';
    draw();
    if (next === 'gardens' && !phone) root.LRFMap.fitSpaces(App.state.plan.beds.map(b => b.id), true, 0.28);   // in the page as it is drawn now
    if (next === 'is') {
      if (ready) ready();
      else photo.go(told.place || { lat: 39.5, lon: -96 }, told.place ? FARM : 4);
      tell();
    }
    if (next === 'where' && !phone) parts.box.focus();
  }
  /** A plan started here that has nothing planted yet. */
  const unplanned = () => started() && (App.state.plan.lrfNext || {}).source === 'new' && !App.state.plan.plantings.length;
  function later() {
    leave(() => {
      const left = unplanned();
      shut();
      if (left) App.setView('sow');   // where the way back stands
    });
  }
  function shut() {
    if (!el) return;
    if (stopEar) stopEar();
    if (photo) photo.stop();
    turn++;
    Crops.shut();
    el.remove();
    [el, photo, then, step, parts] = [null, null, null, '', {}];
    Maker.guide(null);
    delete document.body.dataset.setup;
    document.body.style.removeProperty('--np-setup-top');
    App.emit('setup');
  }
  async function hearing() {
    hears = !!Speech() && (await Voice.state(Speech())) === 'available';
    if (el && step === 'where') parts.mic.hidden = !hears;
  }
  function open(farm) {
    const name = cleaned(farm).slice(0, 60);
    if (el && name && asking) shut();   // the invite's name goes in, where the setup stood open behind it
    if (el || App.crew || !(App.canStartPlan() || (started() && !App.windowState()))) return;
    told = name || !told ? fresh(name) : told;
    parts = { head: h('div.np-setup-head'), main: h('div.np-setup-main') };
    el = h('section.np.np-setup', { id: 'farmSetup', 'aria-label': 'Set up your farm' }, parts.head, parts.main);
    document.body.append(el);
    base = App.state.undo.length;
    hearing();
    Crops.open({ go, draw, out: view => {
      shut();
      App.setView(view);
    } });
    if (started() && gardens().length) go('crops');
    else if (started()) toGarden();
    else go('where');
  }
  /** from: where the farm is, as it was answered on the way in (js/signin.js): { look: an address } or { here: true } */
  function begin(from) {
    if (root.LRFPutAway.on || !App.canStartPlan() || (recall(HAD) && !from)) return;
    open();
    if (!from || step !== 'where') return;
    if (from.here) here();
    else {
      parts.box.value = from.look;
      search();
    }
  }
  function card() {
    const day = root.LRFEngine.d2s(new Date());
    if (el || App.isSample() || App.crew || App.windowState() || (gardens().length && !unplanned()) || recall(AWAY) === day) return null;
    return h('section.np-card.np-setup-left', { 'aria-label': 'Your farm’s setup', dataset: { hook: 'setup-card' } }, h('p', h('b', gardens().length ? 'Your crops are next' : 'Your first garden is next'), h('small', 'Everything so far is saved.')),
      key('Not today', () => {
        remember(AWAY, day);
        root.LRFSowView.render();
      }, { look: 'quiet' }), key('Go on', () => open(), { look: 'go', hook: 'setup-on' }));
  }

  App.on('layout', () => el && root.setTimeout(settle));
  /** The plan is being fetched from the cloud, or another window has it: no farm is started here. */
  const elsewhere = () => el && !busy && asking && !App.canStartPlan() && shut();
  App.on('sync', elsewhere);
  App.on('window', elsewhere);
  App.on('plan', () => {
    if (!el || busy) return;
    // a plan came from elsewhere, a copy or the cloud, while the farm was being asked for
    if (started() && (step === 'where' || (step === 'is' && asking))) shut();
    else if (step === 'is' && started()) catchUp();
    else if (step === 'gardens' && !gardens().length) go('garden');
    else if (step === 'job' && Crops.undone()) {   // its Undo
      Crops.back();
      go(Crops.chosen() ? 'plan' : 'crops');
    }
    else if (step === 'garden' || step === 'gardens' || step === 'plan' || step === 'job') draw();
  });
  App.on('phone', () => {
    if (!el) return;
    const at = step, hand = Maker.take();   // turned, a phone may have the other layout: the garden in hand goes along
    leave(() => {
      go(at);
      if (hand) Maker.give(hand);
    });
  });

  root.LRFFarmSetup = { begin, open, card, step: () => (el ? wordOf() : '') };
})(window);

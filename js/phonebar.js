/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The phone's own frame (#1302): the bar at the foot with Today, Map, Nursery, Houses, Field, Harvest and More, the page More, and the line over the bar where
 * trouble with saving stands on every page. Which pages a phone has is PLACES.
 * js/sowview.js decides when the planner is on a phone and which page is on screen there; css/parts.css draws all of it.
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, Parts = root.LRFParts, { $, h } = root.LRFUI;
  const PLACES = { today: ['sow'], map: ['map'], nursery: ['trays', 'seeds'], houses: ['climate', 'water', 'equipment', 'pests'], field: ['fields', 'water', 'equipment', 'pests'], harvest: ['pick', 'orders', 'kitchens'] }, UNDER_MORE = ['timeline', 'sowings', 'harvest', 'assume', 'farm'];
  const NARROW = root.matchMedia('(max-width: 343px)');   // seven keys would be under 48 wide there: the Nursery stands under More
  const onPhone = () => document.body.classList.contains('phone');
  const tab = view => document.querySelector(`[data-view-btn="${view}"]`);
  /** The pages of a place that are switched on: a page whose part of the farm is off is hidden in the bar over the page too. */
  const pagesOf = place => PLACES[place].filter(view => !tab(view).hidden && (!Parts.SHARED.includes(view) || root.LRFWaterView.wordsNow().includes(place)) && (!['pests', 'seeds'].includes(view) || Parts.wordOf(view) === place));   // Pests stands under one of the two, and Seeds under Crops where the Nursery is left out
  const isAt = place => (App.state.view === 'autopilot' && place === root.LRFAutopilotPage.wordNow()) || (place === 'map' && ['towers', 'crates', 'short'].includes(App.state.view)) || pagesOf(place).includes(App.state.view) && (!Parts.SHARED.includes(App.state.view) || Parts.wordOf(App.state.view) === place);
  const keys = () => $('phoneBar').querySelectorAll(':scope > [data-place]');   // the drawer stands in the bar with them
  const underMore = () => UNDER_MORE.includes(App.state.view) || (App.state.view === 'seeds' && Parts.wordOf('seeds') !== 'nursery') || (NARROW.matches && isAt('nursery'));
  const isOpen = () => !$('morePage').hidden;
  let doors = {};

  // ── the bar ──
  function draw() {
    if (!onPhone()) return;
    const more = isOpen(), ends = $('settleBadge');
    for (const key of keys()) {
      const place = key.dataset.place, pages = place === 'more' ? null : pagesOf(place);
      const waits = pages ? pages.map(view => tab(view).dataset.pending).find(Boolean) : ends.hidden ? '' : ends.querySelector('b').textContent;
      key.hidden = !!pages && !pages.length || (place === 'nursery' && NARROW.matches);   // its part of the farm is off: the bar closes up
      if (pages ? !more && isAt(place) : more || underMore()) key.setAttribute('aria-current', 'page');
      else key.removeAttribute('aria-current');
      if (waits) key.dataset.pending = waits;
      else delete key.dataset.pending;
      key.toggleAttribute('data-newer', !pages && !!$('dataBtn').dataset.newer);
    }
    if (more) fill();
    root.LRFDrawer.draw();
  }
  function press(place) {
    if (place === 'more') return open();
    const from = isOpen(), pages = pagesOf(place), here = isAt(place);
    if (pages.includes('water')) App.state.waterWord = place;
    close();
    if (from && here) return;   // back from More to the page that was left
    root.LRFSowView.openPage(root.LRFHarvestPage.opensOn(pages));
  }

  // ── More ──
  function door(name, sign, run, dataset) {
    const note = h('small');
    return { note, el: h('button.np-door', { type: 'button', dataset, onclick: run }, sign, h('span', h('b', name), note), Parts.icon('right')) };
  }
  function step(way) {
    App[way]();
    fill();
  }
  function make() {
    doors = {
      undo: door('Undo', Parts.icon('undo'), () => step('undo'), { hook: 'more-undo' }),
      redo: door('Redo', Parts.icon('redo'), () => step('redo'), { hook: 'more-redo' }),
      nursery: door('Nursery', Parts.trayPic([{ color: 'var(--np-fruit-9)', share: 0.34 }, { color: 'var(--np-fruit-1)', share: 0.33 }, { color: 'var(--np-fruit-10)', share: 0.33 }]), () => root.LRFSowView.openPage('trays'), { hook: 'more-nursery' }),
      timeline: door('Timeline', Parts.icon('season'), () => root.LRFSowView.openPage('timeline'), { hook: 'more-timeline' }),
      sowings: door('Successions', Parts.icon('turn'), () => root.LRFSowView.openPage('sowings'), { hook: 'more-sowings' }),
      forecast: door('Forecast', Parts.icon('harvest'), () => root.LRFSowView.openPage('harvest'), { hook: 'more-forecast' }),
      crops: door('Crops', Parts.icon('packet'), () => root.LRFSowView.openPage('assume'), { hook: 'more-crops' }),
      year: door('A Season with Scout', Parts.icon('spark'), () => root.LRFYearWalk.open(), { hook: 'more-year' }),
      ends: door('Loose ends', Parts.icon('ends'), () => root.LRFPanels.openLoose(doors.ends.el), { hook: 'more-loose' }),
      seed: door('Seeds', Parts.icon('packet'), () => root.LRFSowView.openPage('seeds'), { hook: 'more-seed' }),
      farm: door('Your farm', Parts.icon('save'), () => root.LRFFarmPage.open(), { hook: 'more-farm' }),
      full: door('Full planner', Parts.icon('full'), () => root.LRFSowView.leavePhone(), { hook: 'full-planner' }),
    };
    doors.farm.el.hidden = document.body.classList.contains('practice');   // nothing in a practice copy is saved
    doors.crops.note.textContent = 'Prices, days and yields of every crop';
    doors.seed.note.textContent = 'What to order, and what came';
    doors.full.el.id = 'wkFull';
    doors.full.el.title = 'The whole planner. It is made for a computer screen: on a phone its tables do not fit.';
    doors.forecast.note.textContent = 'What the plan gives and earns, week by week';
    doors.timeline.note.textContent = 'Each bed through the season';
    doors.sowings.note.textContent = 'Which crops run out, and what to sow';
    doors.year.note.textContent = 'Walk through the year on your plan';
    doors.full.note.textContent = 'Every page, for a computer screen';
    const out = Parts.key('Sign Out', () => root.LRFSignIn.signOut(), { look: 'white', hook: 'more-sign-out' });
    out.dataset.signout = '';
    out.hidden = true;   // js/signin.js shows it while somebody is signed in
    $('morePage').append(Parts.phoneHead('More', { keys: out }),
      h('button.np-door.np-look', { type: 'button', dataset: { hook: 'more-find' }, onclick: () => root.LRFFind.open() }, Parts.icon('find'), h('span', 'Find a crop, bed or page')),
      ...Object.values(doors).map(d => d.el));
  }
  /** What each line of More says now. */
  function fill() {
    // what can wait is worked out only while nothing needs the grower, as for the button in the bar over the page (js/panels.js, drawSettle)
    const ends = $('settleBadge'), n = ends.hidden ? '' : ends.querySelector('b').textContent, k = n || !App.state.ready ? 0 : root.LRFPanels.looseEnds().length;
    const jobs = App.state.ready ? root.LRFSowView.tasks().filter(t => t.half === 'nursery' && (t.state === 'open' || t.state === 'part') && t.due === App.today()).length : 0;
    doors.nursery.el.hidden = tab('trays').hidden || !NARROW.matches;
    doors.seed.el.hidden = Parts.wordOf('seeds') === 'nursery';
    for (const way of ['undo', 'redo']) {
      const last = App.state[way].at(-1);
      doors[way].el.hidden = !last;
      if (last) doors[way].note.textContent = last.label;
    }
    doors.nursery.note.textContent = jobs ? `${jobs} ${jobs === 1 ? 'job' : 'jobs'} today` : 'Sowing, potting up and hardening off';
    doors.ends.note.textContent = n ? `${n} need${n === '1' ? 's' : ''} you` : k ? `${k} when you have a minute` : 'Nothing waits for you';
    doors.ends.note.toggleAttribute('data-bad', !!n);
    doors.ends.el.disabled = !n && !k;
    // while the line over the bar speaks, it isn't said here a second time
    doors.farm.note.textContent = $('dataBtn').dataset.newer ? 'A newer build is ready' : $('saveState').hidden ? $('saveState').textContent : 'Season, parts, saving and copies';
    $('morePage').querySelector('.np-crest')?.classList.toggle('scout-hot', $('pmark').classList.contains('scout-hot'));
  }
  function open() {
    $('morePage').hidden = false;
    draw();
  }
  function close() {
    if (!isOpen()) return;
    $('morePage').hidden = true;
    draw();
  }

  /** On a phone the save's words stand over the bar at the foot; everywhere else they are in the bar over the page. */
  function home() {
    const phone = onPhone(), top = document.querySelector('header.np-bar');
    if (phone) $('saveLine').append($('saveState'));
    else top.querySelector('.np-acts').prepend($('saveState'));
    $('dataBtn').disabled = phone || document.body.classList.contains('practice');   // a phone only reads the farm's name there
    if (phone) draw();
    else close();
  }
  function init() {
    make();
    for (const key of keys()) key.addEventListener('click', () => press(key.dataset.place));
    $('phoneBack').addEventListener('click', () => root.LRFSowView.toPhone());
    App.on('phone', home);
    App.on('view', () => {
      close();
      draw();
    });
    App.on('plan', draw);
    NARROW.addEventListener('change', draw);
    const watch = new MutationObserver(draw);
    watch.observe($('settleBadge'), { childList: true, attributeFilter: ['hidden'] });
    watch.observe($('dataBtn'), { attributeFilter: ['data-newer'] });
    watch.observe($('saveState'), { childList: true, attributeFilter: ['data-state'] });
    watch.observe(document.querySelector('.np-words'), { subtree: true, attributeFilter: ['hidden', 'data-pending'] });
    home();
  }
  root.LRFPhoneBar = { init, open, close };
})(window);

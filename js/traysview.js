/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — the Nursery view (view id "trays": it began as the view of live trays alone).
 *
 * Everything raised on a bench, under one head, its pages in the drawer (js/drawer.js). This week: the week's nursery work by the tray that is filled
 * (js/nurseryweek.js). Benches: how full they are through the season, and what stands on them on a day. Live trays: what
 * the kitchens take each week and the sowing it asks for (js/livetrays.js). Supplies: what the season uses (js/supplypage.js). Set-up, which opens from Benches: the benches themselves and the rules for what stands where (js/bench.js).
 */
(function (root) {
  'use strict';
  const App = root.LRFApp, UI = root.LRFUI, E = root.LRFEngine, T = root.LRFTrays, Thumbs = root.LRFThumbs, Bench = root.LRFBench;
  const { h, clear, add, num, day } = UI;
  const $ = UI.$;
  const d = iso => E.s2d(iso);
  let dirty = true;

  // ── the parts of the nursery. A visit starts on This week; the tab is kept while the page is open ──
  const TABS = [['week', 'This week'], ['benches', 'Benches'], ['live', 'Live trays'], ['supplies', 'Supplies'], ['setup', 'Change benches']];
  const SETUP = 'The benches themselves, and the rules for what stands where. Changing any of it moves no sowing, planting or harvest day.';
  // what asks for a page by the name it had before is shown the page that holds it
  const asked = id => ({ room: 'benches', sow: 'week' })[id] || id;
  const PHONE = ['week', 'benches', 'live', 'supplies'];   // the pages that fit a phone
  let tab = 'week', drawn = null;
  function setTab(next) {
    const to = asked(next);
    if (!TABS.some(t => t[0] === to)) return false;
    if (to !== tab) { root.LRFNurseryWeek.forget(); root.LRFLiveTrays.forget(); root.LRFBenchPage.forget(); root.LRFSupplyPage.forget(); }
    tab = to;
    render();
    return true;
  }
  /** Go to the Nursery, on one of its tabs: the way in from the other views. */
  function open(next) {
    const to = asked(next);
    if (TABS.some(t => t[0] === to)) tab = to;
    if (App.state.view !== 'trays') App.setView('trays'); else render();
  }
  // ── the day in hand. The list keeps the day or week on screen (js/sowview.js); the planner's date follows it, and is the day the benches are drawn on ──
  let telling = false, benchDay = null;
  function dated(iso) {
    benchDay = iso;
    telling = true;
    App.setDate(d(iso));
    telling = false;
  }
  /** The day the benches are drawn on: the planner's date; in a week outside the plan's year, where that date does not go, the day last asked for. */
  function benchesDay() {
    const { day: k, week } = root.LRFSowView.where(), inWeek = iso => !!iso && T.monday(iso) === week;
    return [E.d2s(App.state.date), benchDay, k].find(inWeek) || week;
  }
  /**
   * The benches on a day. The page keeps one date, so the jobs go with it: to that day while they show a day, and to its week
   * once the day leaves the week on screen. A week's list stays as it is while the day moves inside it.
   */
  function benchesOn(iso) {
    const Sow = root.LRFSowView, at = Sow.where(), week = T.monday(iso), one = at.day ? iso : null;
    if (at.week !== week || at.day !== one) Sow.place(one, week);
    dated(iso);
    render();
  }
  /** This week, on one week: from Live trays. Or Benches on it, from a chart's column. */
  function openWeek(week, page = 'week') {
    const now = App.today();
    root.LRFSowView.place(null, week);
    dated(T.monday(now) === week ? now : week);
    open(page);
  }

  // ── the tabs ──
  /** Benches' head is the day they are drawn on: its title opens the calendar, the arrows go a day. */
  function benchHead() {
    const P = root.LRFParts, { title, note } = root.LRFBenchPage.head(), step = (by, icon, label) => {
      const key = P.key('', () => benchesOn(E.d2s(E.addDays(d(benchesDay()), by))), { icon, label, look: 'white', hook: 'bench-day-step' });
      key.dataset.by = String(by);
      key.id = by < 0 ? 'bnBack' : 'bnOn';
      return key;
    };
    const print = root.LRFNurseryWeek.printKey(root.LRFSowView.where());
    return { title: [h('button.np-title-key', { type: 'button', id: 'bnDate', 'aria-haspopup': 'dialog', title: 'Go to another day', dataset: { hook: 'bench-date' }, onclick: () => root.LRFSowView.desk.calendar('bnDate') }, h('span', title), P.icon('down'))],
      keys: [h('span.np-note', { id: 'bnSaid' }, note), P.key('Change benches', () => setTab('setup'), { look: 'white' }), print,
        h('div.np-trio', step(-1, 'left', 'The day before'), P.key('Today', () => benchesOn(App.today()), { look: 'white' }), step(1, 'right', 'The next day'))] };
  }
  /** The day while it is slid along the season, before it is let go. */
  function benchTitle(title, note) {
    if ($('bnDate')) $('bnDate').firstChild.textContent = title;
    if ($('bnSaid')) $('bnSaid').textContent = note;
  }
  /** The head over every page of the Nursery: its title, its keys. On a phone This week brings its own, and the other pages are for a computer. */
  function drawHead() {
    const host = clear($('nuHead'));
    host.hidden = document.body.classList.contains('phone');
    if (host.hidden) return;
    root.LRFDrawer.draw();
    const own = tab === 'week' ? root.LRFNurseryWeek.head() : tab === 'live' ? root.LRFLiveTrays.head() : tab === 'benches' ? benchHead() : tab === 'supplies' ? root.LRFSupplyPage.head() : null, name = TABS.find(x => x[0] === tab)[1];
    const go = (id, words) => root.LRFParts.key(words, () => setTab(id), { look: 'white' });
    const el = root.LRFParts.head((own && own.title) || name, { keys: own ? own.keys : [UI.help(SETUP, () => $('trWrap')), go('benches', 'Done')] });
    el.querySelector('h1').id = 'nuTitle';
    host.append(el);
  }

  function render() {
    if (!App.state.ready || App.state.view !== 'trays') { dirty = true; return; }
    dirty = false;
    const phone = document.body.classList.contains('phone');
    if (phone && !PHONE.includes(tab)) tab = 'week';   // the others are for a computer
    const host = $('trWrap'), scroller = host.parentElement, keep = drawn === tab ? scroller.scrollTop : 0;
    const had = document.activeElement && (scroller.contains(document.activeElement) || $('nuHead').contains(document.activeElement)) ? document.activeElement.id : '';
    const active = document.activeElement && host.contains(document.activeElement) ? document.activeElement : null;
    const focus = active ? [active.getAttribute('aria-label'), active.closest('[data-plan]') && active.closest('[data-plan]').dataset.plan, active.dataset && active.dataset.key] : null;
    clear(host);
    host.dataset.tab = tab;
    const week = tab === 'week';
    document.body.toggleAttribute('data-nursery-full', false);
    if ((week || tab === 'benches') && !root.LRFSowView.where().week) root.LRFSowView.place(null, T.monday(E.d2s(App.state.date)));
    drawHead();
    if (week) root.LRFNurseryWeek.draw(host, had);
    else if (tab === 'live') root.LRFLiveTrays.draw(host);
    else if (tab === 'benches') root.LRFBenchPage.draw(host);
    else if (tab === 'supplies') root.LRFSupplyPage.draw(host);
    else add(host, Bench.setup());
    if (had && !week && $(had)) $(had).focus({ preventScroll: true });
    if (phone) root.LRFDrawer.draw();   // a job's window, with its own keys at the foot, shuts it
    drawn = tab;
    scroller.scrollTop = keep;
    if (!week && focus && (focus[0] || focus[2])) {
      const again = [...host.querySelectorAll('input, select, button')].find(el => (focus[2] && el.dataset && el.dataset.key === focus[2])
        || (focus[0] && el.getAttribute('aria-label') === focus[0] && (!focus[1] || (el.closest('[data-plan]') && el.closest('[data-plan]').dataset.plan === focus[1]))));
      if (again) again.focus({ preventScroll: true });
    }
  }

  /** Its tab stands while Nursery is one of the farm's parts (js/features.js); the page is left when it is switched off. */
  function follow() {
    const yes = App.feature('nursery');
    const seeds = document.querySelector('[data-view-btn="seeds"]'), under = document.querySelector(`.np-words [data-word="${yes ? 'nursery' : 'crops'}"] .np-pages`);
    if (seeds.parentElement !== under) under.append(seeds);   // a farm without the Nursery still has its seed
    document.querySelector('[data-view-btn="trays"]').hidden = !yes;
    if (yes) return;
    clear($('trWrap'));
    clear($('nuHead'));
    if (App.state.view === 'trays') App.setView(document.body.classList.contains('phone') ? 'sow' : 'map');
  }

  function init() {
    root.LRFDrawer.own('nursery', ({ tabs, view }) => ({
      tabs: tabs.flatMap(t => (t[0] === 'trays' ? TABS.filter(x => x[0] !== 'setup' && (!document.body.classList.contains('phone') || PHONE.includes(x[0]))) : [t])),
      view: view !== 'trays' ? view : tab === 'setup' ? 'benches' : tab,
      open: id => {
        if (id === 'seeds') return view === 'seeds' ? root.LRFSeedPage.leaveOrders() : root.LRFSowView.openPage('seeds');
        if (App.state.view !== 'trays') root.LRFSowView.openPage('trays');
        if (App.state.view === 'trays') setTab(id);   // the page being left may ask first
      }
    }), { phone: true });
    root.LRFDrawer.during('trays', () => !!$('trWrap').querySelector('.np-full'));
    // on This week the list draws the page (js/sowview.js)
    const own = () => {
      if (App.state.view !== 'trays') document.body.toggleAttribute('data-nursery-full', false);
      if (App.state.view !== 'trays' || tab !== 'week') render();
    };
    for (const on of ['plan', 'view']) App.on(on, () => App.state.ready && follow());
    App.on('plan', own);
    App.on('view', () => {
      if (App.state.view !== 'trays') root.LRFNurseryWeek.forget();
      own();
    });
    App.on('nursery', own);
    const redrawn = root.LRFSowView.samePlanYear();
    App.on('date', detail => {
      const again = redrawn(detail);
      if (telling || App.state.view !== 'trays') return;
      if (again) {
        benchesOn(benchesDay());
        return;
      }
      root.LRFSowView.place(null, T.monday(E.d2s(App.state.date)));
      render();
    });
    Thumbs.on(() => { if (App.state.view === 'trays') own(); });
  }
  root.LRFTraysView = { init, render, figures: () => root.LRFLiveTrays.figures(), setTab, open, openWeek, dated, benchesOn, benchesDay, benchTitle, tab: () => tab, TABS, get dirty() { return dirty; } };
})(window);
